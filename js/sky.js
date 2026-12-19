/* ============================================================
   Sky: day and night, seasons, sun and moon, tides, temperature, weather, wind, clouds.
   The state is a pure function of world time P.flags.skyT (seconds) and SKY.SEED.
   Only the drawn particles (rain, snow) are stateful, and they are purely visual.
   Geometry uses real formulas (solar declination, hour angle, lunar phase, semidiurnal tide).
   Observer latitude is 35°N; the year starts at the spring equinox. See docs/ECOLOGY.md.
   ============================================================ */
'use strict';

const SKY = Object.freeze({
  DAY_SEC: 240,                    // one in-game day, in real seconds (4 minutes)
  DAYS_PER_YEAR: 360,              // four seasons of 90 days
  LAT: 35 * Math.PI / 180,         // observer latitude
  OBLIQUITY: 23.44 * Math.PI / 180,
  SYNODIC_DAYS: 29.53,             // lunar phase cycle, in days
  WEATHER_BLOCK_SEC: 30,           // weather holds for 30 s (three in-game hours)
  SEED: 4242,
});
const SKY_SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const SKY_SEASON_NAME = { spring:'春', summer:'夏', autumn:'秋', winter:'冬' };
const SKY_WEATHER_NAME = { clear:'晴', cloudy:'多云', rain:'小雨', storm:'暴雨雷电', snow:'降雪' };

/* Weather probabilities by season. 'rain' becomes 'snow' when the air is at or below freezing. */
const SKY_WEATHER_TABLE = {
  spring: [['clear', 0.45], ['cloudy', 0.25], ['rain', 0.22], ['storm', 0.08]],
  summer: [['clear', 0.50], ['cloudy', 0.20], ['rain', 0.18], ['storm', 0.12]],
  autumn: [['clear', 0.35], ['cloudy', 0.35], ['rain', 0.25], ['storm', 0.05]],
  winter: [['clear', 0.40], ['cloudy', 0.30], ['rain', 0.30]],
};
const SKY_COVER = { clear: 0.08, cloudy: 0.55, rain: 0.85, storm: 1.0, snow: 0.8 };
const SKY_TEMP_DELTA = { clear: 0, cloudy: -1, rain: -3, storm: -4, snow: -2 };
const SKY_WIND_SEASON = { spring: 0.35, summer: 0.3, autumn: 0.5, winter: 0.6 };
const SKY_WIND_WEATHER = { clear: 0, cloudy: 0.05, rain: 0.15, storm: 0.5, snow: 0.2 };
/* Biome temperature offsets in °C: altitude and exposure. */
const SKY_BIOME_TEMP = { grassland: 0, forest: -1, beach: 1, wasteland: 4, mountain: -8, snow: -12, ocean: 0, deep: 0 };

const _clamp01 = x => Math.max(0, Math.min(1, x));
const _smooth = t => t * t * (3 - 2 * t);

/* ---- Clock ---- */
function skyT(){ return (P && P.flags) ? (P.flags.skyT || 0) : 0; }
function skyDays(t){ return t / SKY.DAY_SEC; }
function skyDayIndex(t){ return Math.floor(skyDays(t)); }
/* 0 = midnight, 0.25 = sunrise (06:00), 0.5 = noon, 0.75 = sunset. Time 0 is dawn. */
function skyDayFrac(t){ const f = skyDays(t) + 0.25; return f - Math.floor(f); }
function skyHourText(t){
  const h = skyDayFrac(t) * 24, hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}
function skyYearFrac(t){ const y = skyDays(t) / SKY.DAYS_PER_YEAR; return y - Math.floor(y); }
function skySeason(t){ return SKY_SEASONS[Math.floor(skyYearFrac(t) * 4)]; }
function skyDeclination(t){ return SKY.OBLIQUITY * Math.sin(2 * Math.PI * skyYearFrac(t)); }

/* ---- Celestial bodies ---- */
/* Sun: hour angle H, altitude from the standard spherical-astronomy relation. */
function skySun(t){
  const H = (skyDayFrac(t) - 0.5) * 2 * Math.PI;
  const d = skyDeclination(t), f = SKY.LAT;
  const sinAlt = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H);
  return { H, sinAlt, alt: Math.asin(Math.max(-1, Math.min(1, sinAlt))),
           daylight: _smooth(_clamp01((sinAlt + 0.05) / 0.15)) };
}
/* Moon: phase 0 = new, 0.5 = full. Its hour angle leads the sun's by the phase.
   Declination is taken as 0 (a simplification: the Moon's ±5° orbit tilt is ignored). */
function skyMoonPhase(t){ const p = skyDays(t) / SKY.SYNODIC_DAYS; return p - Math.floor(p); }
function skyMoon(t){
  const phase = skyMoonPhase(t);
  const sun = skySun(t);
  const H = sun.H + 2 * Math.PI * phase;
  const sinAlt = Math.cos(SKY.LAT) * Math.cos(H);
  return { phase, H, sinAlt, alt: Math.asin(Math.max(-1, Math.min(1, sinAlt))),
           illum: (1 - Math.cos(2 * Math.PI * phase)) / 2 };
}
/* Tide in [-1, 1]. Spring tides at new and full Moon; the bulge follows the Moon's hour angle. */
function skyTide(t){
  const phase = skyMoonPhase(t);
  const springness = 0.5 + 0.5 * Math.cos(4 * Math.PI * phase);
  return springness * Math.cos(2 * skyMoon(t).H);
}

/* ---- Temperature ---- */
/* Seasonal term follows the declination, diurnal term follows the sun's altitude. No weather. */
function skyBaseTemp(t, biome){
  const sun = skySun(t), d = skyDeclination(t);
  return 12 + 16 * (d / SKY.OBLIQUITY) + 7 * sun.sinAlt + (SKY_BIOME_TEMP[biome] || 0);
}

/* ---- Weather (pure function of time) ---- */
function skyWeatherRaw(t){
  const block = Math.floor(t / SKY.WEATHER_BLOCK_SEC);
  const blockT = block * SKY.WEATHER_BLOCK_SEC;
  const season = skySeason(blockT);
  const r = wgHash(block, 17, SKY.SEED);
  let acc = 0;
  for(const [kind, p] of SKY_WEATHER_TABLE[season]){
    acc += p;
    if(r < acc) return kind;
  }
  return 'clear';
}
function skyWeather(t){
  const kind = skyWeatherRaw(t);
  if(kind === 'rain' && skyBaseTemp(t, 'grassland') <= 1) return 'snow';
  return kind;
}
function skyCover(t){ return SKY_COVER[skyWeather(t)]; }
function skyIsPrecip(kind){ return kind === 'rain' || kind === 'storm' || kind === 'snow'; }

function skyTemperature(t, biome){
  return skyBaseTemp(t, biome) + SKY_TEMP_DELTA[skyWeather(t)];
}

/* ---- Wind: direction drifts slowly, speed gusts ---- */
function skyWind(t){
  const season = skySeason(t);
  const angle = 2 * Math.PI * wgValueNoise(t / 600, 0, SKY.SEED + 3);
  const gust = 0.8 + 0.4 * wgValueNoise(t / 40, 0, SKY.SEED + 5);
  const speed = (SKY_WIND_SEASON[season] + SKY_WIND_WEATHER[skyWeather(t)]) * gust;
  return { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed, speed };
}

/* ---- Effects on living beings and on the player ----
   One place holds every weather and season rule, so beasts and the player read the same numbers.
   beast:  multiplier on beast movement speed (prey flees and predators chase at this rate).
   player: multiplier on the player's walking speed.
   Rules: storms and precipitation slow everything; cold (below 0 °C) slows both further,
   deep cold (below -5 °C) more; strong wind slows the player.
   There is no cold HP drain: the game has no out-of-combat HP regeneration (only pills, food,
   inn rest and some skills), so a drain would be permanent. Cold costs movement instead. */
function skyEffects(t, biome){
  const kind = skyWeather(t);
  const temp = skyTemperature(t, biome || 'grassland');
  let beast = kind === 'storm' ? 0.7 : (skyIsPrecip(kind) ? 0.85 : 1);
  let player = kind === 'storm' ? 0.8 : kind === 'snow' ? 0.85 : kind === 'rain' ? 0.92 : 1;
  if(temp < 0){ beast *= 0.85; player *= 0.9; }
  if(temp < -5){ player *= 0.9; }
  if(skyWind(t).speed > 0.9) player *= 0.95;
  return { kind, temp, beast, player };
}

/* Lightning flash in [0, 1]: storms only, one candidate every half second. */
function skyLightning(t){
  if(skyWeather(t) !== 'storm') return 0;
  const slot = Math.floor(t * 2);
  if(wgHash(slot, 0, SKY.SEED + 9) >= 0.04) return 0;
  const age = t * 2 - slot;
  return Math.max(0, 1 - age * 5);
}

/* Daily summary used by the ecosystem: sampled at six points across the day. */
function skyDaySummary(day, biome){
  let tSum = 0, tMin = Infinity, tMax = -Infinity, precip = 0, cover = 0, daylight = 0, snow = 0;
  const N = 6;
  for(let i = 0; i < N; i++){
    const t = (day + (i + 0.5) / N) * SKY.DAY_SEC;
    const T = skyTemperature(t, biome);
    tSum += T; tMin = Math.min(tMin, T); tMax = Math.max(tMax, T);
    const w = skyWeather(t);
    if(skyIsPrecip(w)) precip++;
    if(w === 'snow') snow++;
    cover += SKY_COVER[w];
    daylight += skySun(t).daylight;
  }
  return {
    season: skySeason(day * SKY.DAY_SEC),
    tempMean: tSum / N, tempMin: tMin, tempMax: tMax,
    precipFrac: precip / N, snowFrac: snow / N, cover: cover / N, daylight: daylight / N,
  };
}

/* ---- Visual state (purely presentational) ---- */
const SKY_PARTS = [];   // rain drops and snowflakes in screen space
let skyLastWeather = null;

let skyPartKind = null;
function skyUpdate(dt){
  if(!P || !P.flags) return;
  P.flags.skyT = (P.flags.skyT || 0) + dt;
  const t = P.flags.skyT;
  const w = skyWeather(t);
  if(w !== skyLastWeather){ skyLastWeather = w; if(typeof Bus !== 'undefined') Bus.emit('Event.Sky.Weather', { weather: w }); }
  const wind = skyWind(t);
  const kind = w === 'snow' ? 'snow' : (skyIsPrecip(w) ? 'rain' : null);
  const target = kind === 'rain' ? (w === 'storm' ? 260 : 140) : kind === 'snow' ? 120 : 0;
  // A change of precipitation type clears the particles; the count then eases toward the target.
  if(kind !== skyPartKind){ SKY_PARTS.length = 0; skyPartKind = kind; }
  if(SKY_PARTS.length > target) SKY_PARTS.length = target;
  while(SKY_PARTS.length < target){
    SKY_PARTS.push({ x: Math.random() * (W + 200) - 100, y: Math.random() * (H + 200) - 100,
                     vy: kind === 'rain' ? 720 + Math.random() * 260 : 50 + Math.random() * 40,
                     phase: Math.random() * 6.28 });
  }
  for(const p of SKY_PARTS){
    p.x += (kind === 'rain' ? wind.x * 90 : wind.x * 30 + Math.sin(p.phase + t * 1.5) * 22) * dt;
    p.y += p.vy * dt;
    if(p.y > H + 20 || p.x < -120 || p.x > W + 120){ p.y = -20; p.x = Math.random() * (W + 200) - 100; }
  }
}

/* Draw the sky over the planet. Called in screen space (camera offset removed). */
function skyDraw(ctx){
  const t = skyT();
  const sun = skySun(t), moon = skyMoon(t), w = skyWeather(t), cover = SKY_COVER[w];
  const wind = skyWind(t);
  const night = 1 - sun.daylight;

  // 1. Stars, fading in as the sun sets and clouds thin out.
  const starAlpha = night * (1 - cover * 0.9);
  if(starAlpha > 0.02){
    for(let i = 0; i < 140; i++){
      const x = wgHash(i, 1, SKY.SEED + 51) * W, y = wgHash(i, 2, SKY.SEED + 52) * H * 0.7;
      const tw = 0.6 + 0.4 * Math.sin(t * (1 + wgHash(i, 3, SKY.SEED)) + i);
      ctx.fillStyle = `rgba(230,240,255,${(starAlpha * tw * (0.4 + 0.6 * wgHash(i, 4, SKY.SEED))).toFixed(3)})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // 2. Sun and moon discs (drawn before the darkening, so the disc is seen through the dusk).
  const sx = W * 0.5 + Math.sin(sun.H) * W * 0.42, sy = H * 0.85 - Math.max(0, sun.sinAlt) * H * 0.7;
  if(sun.alt > -0.02){
    const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, 90);
    g.addColorStop(0, 'rgba(255,240,190,0.9)'); g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 90, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#fff4d0'; ctx.beginPath(); ctx.arc(sx, sy, 14, 0, 6.283); ctx.fill();
  }
  if(moon.alt > -0.02){
    const mx = W * 0.5 + Math.sin(moon.H) * W * 0.42, my = H * 0.85 - Math.max(0, moon.sinAlt) * H * 0.7;
    const r = 11;
    ctx.globalAlpha = 0.5 + 0.5 * night;
    ctx.fillStyle = '#e8ecf4'; ctx.beginPath(); ctx.arc(mx, my, r, 0, 6.283); ctx.fill();
    // Phase: a dark disc covers the unlit part. Waxing is lit on the right, waning on the left.
    const off = r * 2 * moon.illum, waxing = moon.phase < 0.5;
    const dx = waxing ? -off : off;
    ctx.fillStyle = '#0b1224'; ctx.beginPath(); ctx.arc(mx + dx, my, r * 1.02, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 3. Darkness: night and storms darken the scene. The moon adds a faint blue wash.
  const dark = 0.62 * night * (1 - 0.3 * moon.illum * (moon.alt > 0 ? 1 : 0)) + (w === 'storm' ? 0.12 : 0) + (w === 'cloudy' ? 0.04 : 0);
  if(dark > 0.01){
    ctx.fillStyle = `rgba(4,8,30,${Math.min(0.85, dark).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // 4. Clouds: soft puffs in world-anchored noise, drifting with the wind.
  if(cover > 0.1){
    const thr = 0.72 - cover * 0.4;
    const lit = 0.35 + 0.65 * sun.daylight;
    const col = Math.round(150 + 105 * lit);
    const cell = 96;
    const ox = (typeof cam !== 'undefined' ? cam.x : 0) * 0.35;
    const oy = (typeof cam !== 'undefined' ? cam.y : 0) * 0.35;
    for(let j = -1; j * cell < H + cell; j++) for(let i = -1; i * cell < W + cell; i++){
      const nx = (i * cell + ox) / 700 - t * 0.012 * wind.x;
      const ny = (j * cell + oy) / 700 - t * 0.012 * wind.y;
      const v = wgFbm(nx, ny, SKY.SEED + 21, 3);
      if(v <= thr) continue;
      const a = _clamp01((v - thr) / 0.18) * (0.35 + 0.4 * cover);
      ctx.fillStyle = `rgba(${col},${col},${Math.min(255, col + 12)},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(i * cell + cell / 2, j * cell + cell / 2, cell * 0.72, 0, 6.283); ctx.fill();
    }
  }

  // 5. Precipitation.
  for(const p of SKY_PARTS){
    if(skyPartKind === 'rain'){
      ctx.strokeStyle = 'rgba(190,215,240,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - wind.x * 2.2 - 3, p.y - 14); ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(245,250,255,0.9)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, 6.283); ctx.fill();
    }
  }

  // 6. Lightning.
  const flash = skyLightning(t);
  if(flash > 0){
    ctx.fillStyle = `rgba(220,235,255,${(flash * 0.45).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

/* Clock and weather summary for the HUD. */
function skyStatusText(){
  const t = skyT();
  return `${SKY_SEASON_NAME[skySeason(t)]}季 · ${skyHourText(t)} · ${SKY_WEATHER_NAME[skyWeather(t)]}`;
}
