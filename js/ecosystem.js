/* ============================================================
   Ecosystem: a food chain of wild beasts on the planet.
   Each 24×24-tile chunk is an ecological cell with a plant supply and per-species
   populations split by life stage (juvenile, adult, elder). Once per in-game day the
   cell advances: plants regrow, herbivores graze, predators hunt, animals breed when
   the season allows, age, starve, and die of weather stress. Design and rates are in
   docs/ECOLOGY.md. Cells catch up lazily when a chunk is visited again.
   Ecology state lives in memory: it is not saved, so a reload re-seeds the cells.
   ============================================================ */
'use strict';

/* Species. diet: prey weights ('plant' is grazing). habitat: carrying capacity per cell by biome.
   tol: survivable temperature range in °C. activity: when the species is out and about. */
const ECO_SPECIES = {
  hare:  { trophic: 1, diet: { plant: 1 },                     habitat: { grassland: 8, forest: 5, beach: 2, wasteland: 2 },
           tol: [-18, 38], breed: 0.5, activity: 'day',   flees: true,  armored: false },
  boar:  { trophic: 1, diet: { plant: 1 },                     habitat: { grassland: 4, forest: 4, wasteland: 1.5 },
           tol: [-10, 38], breed: 0.3, activity: 'day',   flees: false, armored: true },
  fox:   { trophic: 2, diet: { hare: 0.7, plant: 0.1 },        habitat: { grassland: 2.5, forest: 3, wasteland: 1.5, beach: 1 },
           tol: [-20, 38], breed: 0.15, activity: 'night', flees: false, armored: false },
  wolf:  { trophic: 2, diet: { hare: 0.45, boar: 0.35 },       habitat: { grassland: 2.5, forest: 2, beach: 1 },
           tol: [-25, 36], breed: 0.1, activity: 'both',  flees: false, armored: false },
  snake: { trophic: 2, diet: { hare: 0.6, fox: 0.2 },          habitat: { forest: 2, wasteland: 1.5 },
           tol: [5, 40],   breed: 0.12, activity: 'day',   flees: false, armored: false },
  tiger: { trophic: 3, diet: { boar: 0.35, wolf: 0.3, fox: 0.2 }, habitat: { grassland: 0.8, wasteland: 1.2 },
           tol: [-15, 38], breed: 0.06, activity: 'night', flees: false, armored: true },
};
const ECO_ORDER = Object.keys(ECO_SPECIES).sort((a, b) => ECO_SPECIES[a].trophic - ECO_SPECIES[b].trophic);

/* Plant productivity by biome (1 = grassland). Water and bare rock support no grazers. */
const ECO_PLANT = { grassland: 1, forest: 1.2, beach: 0.45, wasteland: 0.35, mountain: 0.1, snow: 0.02 };
const ECO_PLANT_SEASON = { spring: 1.1, summer: 1.0, autumn: 0.8, winter: 0.25 };
const ECO_BREED_SEASON = { spring: 1.0, summer: 1.0, autumn: 0.35, winter: 0.05 };
const ECO_SUPPLY = 40;          // plant food units per cell at full productivity
const ECO_REGROW = 0.3;         // logistic regrowth rate of plants per day
const ECO_FOOD_PER_DAY = 0.15;  // food units an adult needs per day (one prey animal = one unit)
const ECO_HALF_SAT = 3;         // prey count per cell at which hunting succeeds half the time
const ECO_CATCHUP_MAX = 3650;   // longest absence simulated day by day (10 years)
const ECO_STAGE = { juvLen: 30, adultLen: 300, eldLife: 125 }; // days
const ECO_MAX_PER_CHUNK = 8;     // beasts shown per species in one chunk (the rest are abstract)

const ECO = { cells: new Map() };

/* Stat multipliers by life stage, applied to a spawned beast. */
const ECO_GROWTH = {
  juvenile: { hp: 0.5, atk: 0.5, spd: 1.15, prefix: '幼' },
  adult:    { hp: 1.0, atk: 1.0, spd: 1.0,  prefix: '' },
  elder:    { hp: 1.3, atk: 1.15, spd: 0.85, prefix: '老' },
};

function ecoCellKey(cx, cy){ return cx + ',' + cy; }

/* Dominant biome of a chunk, from its centre tile. */
function ecoChunkBiome(cx, cy){
  return wgBiome(cx * CHUNK_T + Math.floor(CHUNK_T / 2), cy * CHUNK_T + Math.floor(CHUNK_T / 2));
}

/* Create a cell in equilibrium-ish starting state, deterministic from its coordinates. */
function ecoNewCell(cx, cy, day){
  const biome = ecoChunkBiome(cx, cy);
  const cell = { cx, cy, biome, day, plant: 0, pop: {}, version: 0 };
  cell.plant = ECO_SUPPLY * (ECO_PLANT[biome] || 0);
  for(const id of ECO_ORDER){
    const sp = ECO_SPECIES[id];
    const K = sp.habitat[biome] || 0;
    if(K <= 0){ cell.pop[id] = { juv: 0, adu: 0, eld: 0 }; continue; }
    const total = K * (0.3 + 0.7 * wgHash(cx, cy, 700 + ECO_ORDER.indexOf(id)));
    cell.pop[id] = { juv: total * 0.3, adu: total * 0.6, eld: total * 0.1 };
  }
  return cell;
}

function ecoCount(p){ return p.juv + p.adu + p.eld; }

/* Advance one cell by one in-game day. env comes from skyDaySummary(day, biome). */
function ecoTickCell(cell, env){
  const season = env.season;
  const plantFactor = ECO_PLANT_SEASON[season] * (1 - 0.5 * env.snowFrac);
  const cap = ECO_SUPPLY * (ECO_PLANT[cell.biome] || 0) * plantFactor;
  // Plants regrow toward the seasonal capacity.
  cell.plant = Math.max(0, cell.plant + ECO_REGROW * cell.plant * (1 - cell.plant / Math.max(1e-9, cap)) + ECO_REGROW * 0.1 * (cap - cell.plant));

  // Intake. Herbivores first (they share the plant pool), then predators in trophic order.
  const sat = {};
  let plantDemand = 0;
  for(const id of ECO_ORDER){
    if(ECO_SPECIES[id].diet.plant) plantDemand += ecoDemand(cell.pop[id]) * ECO_SPECIES[id].diet.plant;
  }
  const plantEaten = Math.min(cell.plant, plantDemand);
  cell.plant -= plantEaten;
  for(const id of ECO_ORDER){
    const sp = ECO_SPECIES[id], p = cell.pop[id];
    const demand = ecoDemand(p);
    if(demand <= 1e-9){ sat[id] = 1; continue; }
    let food = 0;
    if(sp.diet.plant){
      food += plantDemand > 0 ? plantEaten * (ecoDemand(p) * sp.diet.plant / plantDemand) : 0;
    }
    // Hunting: predators kill prey in proportion to diet weights. Prey taken is removed.
    let preyWanted = 0;
    for(const prey of Object.keys(sp.diet)){
      if(prey === 'plant') continue;
      preyWanted += sp.diet[prey];
    }
    if(preyWanted > 0){
      // Holling type II: hunting success saturates with prey density, so predators slow down
      // when prey is scarce instead of stripping the last animals.
      let preyTotal = 0;
      for(const prey of Object.keys(sp.diet)){ if(prey !== 'plant' && cell.pop[prey]) preyTotal += ecoCount(cell.pop[prey]); }
      const success = preyTotal / (preyTotal + ECO_HALF_SAT);
      const killsWanted = demand * 1.5 * success;   // capacity above need: a full stomach is possible when prey is plentiful
      let killed = 0;
      for(const prey of Object.keys(sp.diet)){
        if(prey === 'plant') continue;
        const pp = cell.pop[prey]; if(!pp) continue;
        const available = ecoCount(pp) * 0.5;                     // half the prey is catchable
        const share = sp.diet[prey] / preyWanted;
        const take = Math.min(available, killsWanted * share);
        const n = ecoCount(pp);
        if(n > 0){ const k = take / n; pp.juv *= (1 - k); pp.adu *= (1 - k); pp.eld *= (1 - k); }
        killed += take;
      }
      food += killed;
    }
    sat[id] = Math.min(1, food / demand);
  }

  // Vital rates, applied per species.
  for(const id of ECO_ORDER){
    const sp = ECO_SPECIES[id], p = cell.pop[id];
    const K = sp.habitat[cell.biome] || 0;
    const s = sat[id];
    const T = env.tempMean;
    const tempStress = Math.max(0, sp.tol[0] - T) * 0.01 + Math.max(0, T - sp.tol[1]) * 0.01;
    const total = ecoCount(p);
    const crowd = K > 0 ? Math.max(0, 1 - total / K) : 0;      // logistic brake on breeding
    const breeding = (ECO_BREED_SEASON[season] || 0) * s * s * crowd;
    const births = p.adu * sp.breed * breeding;
    const mJuv = 0.03 + 0.12 * (1 - s) + tempStress * 1.5;
    const mAdu = 0.01 + 0.08 * (1 - s) + tempStress;
    const mEld = 1 / ECO_STAGE.eldLife + 0.1 * (1 - s) + tempStress * 0.5;
    const toAdu = p.juv / ECO_STAGE.juvLen;
    const toEld = p.adu / ECO_STAGE.adultLen;
    p.juv = Math.max(0, p.juv + births - toAdu - p.juv * mJuv);
    p.adu = Math.max(0, p.adu + toAdu - toEld - p.adu * mAdu);
    p.eld = Math.max(0, p.eld + toEld - p.eld * mEld);
    // Recolonisation keeps an empty habitat from staying empty forever.
    if(K > 0 && total < 0.05) p.juv += 0.01 * K;
  }
  cell.version++;
}

/* Food units needed per day: juveniles eat less, elders a little less than adults. */
function ecoDemand(p){ return (p.juv * 0.5 + p.adu * 1 + p.eld * 0.8) * ECO_FOOD_PER_DAY; }

/* Get a cell and bring it up to the current day. Unvisited cells do not run. */
function ecoCell(cx, cy, day){
  const key = ecoCellKey(cx, cy);
  let cell = ECO.cells.get(key);
  if(!cell){ cell = ecoNewCell(cx, cy, day); ECO.cells.set(key, cell); }
  // Catch up day by day. Absences longer than ECO_CATCHUP_MAX run only their final part.
  const gap = day - cell.day;
  if(gap > 0){
    const from = cell.day + Math.max(0, gap - ECO_CATCHUP_MAX);
    for(let d = from; d < day; d++) ecoTickCell(cell, skyDaySummary(d, cell.biome));
    cell.day = day;
  }
  return cell;
}

/* Current population summary for a cell (used by tests and debugging). */
function ecoSummary(cell){
  const out = {};
  for(const id of ECO_ORDER){ const p = cell.pop[id]; out[id] = { juv: +p.juv.toFixed(2), adu: +p.adu.toFixed(2), eld: +p.eld.toFixed(2) }; }
  return out;
}

/* Is a species out and about right now? Storms keep most beasts in their dens. */
function ecoIsActive(id, t){
  const sp = ECO_SPECIES[id]; if(!sp) return true;
  const daylight = skySun(t).daylight;
  const w = skyWeather(t);
  if(w === 'storm' && sp.trophic < 3) return false;
  if(sp.activity === 'day') return daylight > 0.25;
  if(sp.activity === 'night') return daylight < 0.5;
  return true;
}

/* Chunk beasts from the cell. Sync adds or removes living beasts to match the population. */
function ecoSyncBeasts(chunk, cell){
  for(const id of ECO_ORDER){
    const sp = ECO_SPECIES[id], p = cell.pop[id];
    if(!sp || !p) continue;
    const want = Math.min(ECO_MAX_PER_CHUNK, Math.round(ecoCount(p)));
    const have = chunk.beasts.filter(b => !b.dead && b.eco && b.eco.species === id);
    if(have.length > want){
      // Remove the surplus, sparing beasts already fighting the player.
      const idle = have.filter(b => !b.engaged);
      for(const b of idle.slice(0, have.length - want)) b.dead = true;
    }
    for(let i = have.length; i < want; i++){
      const b = ecoSpawnBeast(chunk, cell, id, i, p);
      if(b) chunk.beasts.push(b);
    }
  }
}

/* Spawn one beast at a habitat tile inside the chunk. */
function ecoSpawnBeast(chunk, cell, id, slot, p){
  const sp = ECO_SPECIES[id];
  let tx = -1, ty = -1;
  for(let t = 0; t < 10; t++){
    const x = chunk.cx * CHUNK_T + Math.floor(wgHash(chunk.cx, chunk.cy, 1100 + slot * 17 + t * 3 + ECO_ORDER.indexOf(id)) * CHUNK_T);
    const y = chunk.cy * CHUNK_T + Math.floor(wgHash(chunk.cx, chunk.cy, 1200 + slot * 17 + t * 3 + ECO_ORDER.indexOf(id)) * CHUNK_T);
    if(sp.habitat[wgBiome(x, y)]){ tx = x; ty = y; break; }
  }
  if(tx < 0) return null;
  const stage = wgHash(tx, ty, 1300 + slot) < p.juv / Math.max(1e-6, ecoCount(p)) ? 'juvenile'
              : wgHash(tx, ty, 1300 + slot) < (p.juv + p.adu) / Math.max(1e-6, ecoCount(p)) ? 'adult' : 'elder';
  const def = MONSTERS.find(m => m.id === id);
  if(!def) return null;
  const m = makeMonster(def, tx * TILE_PX + TILE_PX / 2, ty * TILE_PX + TILE_PX / 2);
  const g = ECO_GROWTH[stage];
  m.hp = Math.max(1, Math.round(m.hp * g.hp)); m.maxHp = m.hp;
  m.atk = Math.max(1, Math.round(m.atk * g.atk));
  m.spd = def.spd * g.spd;
  if(g.prefix) m.name = g.prefix + def.name;
  m.eco = { cell, species: id, stage, armored: sp.armored, flees: sp.flees };
  return m;
}

/* A beast was killed by the player: remove it from the population. */
function ecoRecordDeath(eco){
  if(!eco || !eco.cell) return;
  const p = eco.cell.pop[eco.species]; if(!p) return;
  const k = eco.stage === 'juvenile' ? 'juv' : eco.stage === 'adult' ? 'adu' : 'eld';
  p[k] = Math.max(0, p[k] - 1);
  eco.cell.version++;
}
