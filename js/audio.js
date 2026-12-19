/* ============================================================
   Audio: every sound is synthesised with WebAudio at runtime. No sample files are used,
   so there is no licence to track. One-shot effects are sfx(kind, arg). Ambience (wind,
   rain, snow, thunder) follows the weather through audioAmbience(t).
   Browsers only allow audio after a user gesture: audioUnlock() is called on input.
   ============================================================ */
'use strict';

const AUDIO = { ctx: null, master: null, noise: null, amb: null, muted: false };

function audioCtx(){
  if(AUDIO.ctx) return AUDIO.ctx;
  try{
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    const ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    AUDIO.master = ctx.createGain(); AUDIO.master.gain.value = AUDIO.muted ? 0 : 0.7;
    AUDIO.master.connect(comp); comp.connect(ctx.destination);
    // Two seconds of white noise, shared by every noise-based effect and ambience loop.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for(let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    AUDIO.noise = buf;
    AUDIO.ctx = ctx;
  }catch(e){ AUDIO.ctx = null; }
  return AUDIO.ctx;
}

/* Call on the first user gesture: resumes the context and starts ambience. */
function audioUnlock(){
  const ctx = audioCtx();
  if(!ctx) return;
  if(ctx.state === 'suspended') ctx.resume();
  if(!AUDIO.amb) audioStartAmbience();
}

function audioToggleMute(){
  AUDIO.muted = !AUDIO.muted;
  if(AUDIO.master) AUDIO.master.gain.value = AUDIO.muted ? 0 : 0.7;
  return AUDIO.muted;
}

/* ---- Building blocks ---- */
function _tone(ctx, dest, o){
  const t0 = o.t0 ?? ctx.currentTime, dur = o.dur;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f0, t0);
  if(o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + dur);
  if(o.vib){                                          // vibrato: a slow LFO on pitch
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = o.vib; depth.gain.value = o.vibDepth || 10;
    lfo.connect(depth).connect(osc.frequency); lfo.start(t0); lfo.stop(t0 + dur);
  }
  const a = o.attack ?? 0.005, peak = o.gain ?? 0.1;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(dest);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function _noise(ctx, dest, o){
  const t0 = o.t0 ?? ctx.currentTime, dur = o.dur;
  const src = ctx.createBufferSource(); src.buffer = AUDIO.noise;
  src.loop = true;
  const f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = o.type || 'bandpass'; f.Q.value = o.q ?? 0.8;
  f.frequency.setValueAtTime(o.f0 || 1000, t0);
  if(o.f1 && o.f1 !== o.f0) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + dur);
  const a = o.attack ?? 0.005, peak = o.gain ?? 0.2;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.02);
}

/* ---- Recipes ---- */
const SFX_RECIPES = {
  swing:   (c, d, t) => { _noise(c, d, { t0: t, dur: 0.16, type: 'highpass', f0: 1800, f1: 4200, gain: 0.25 });
                          _tone(c, d, { t0: t, dur: 0.12, f0: 700, f1: 350, type: 'triangle', gain: 0.05 }); },
  hit:     (c, d, t) => { _noise(c, d, { t0: t, dur: 0.07, f0: 900, q: 1.2, gain: 0.35 });
                          _tone(c, d, { t0: t, dur: 0.09, f0: 180, f1: 90, type: 'square', gain: 0.12 }); },
  crit:    (c, d, t) => { SFX_RECIPES.hit(c, d, t);
                          _tone(c, d, { t0: t, dur: 0.2, f0: 1500, f1: 600, type: 'sine', gain: 0.08 });
                          _noise(c, d, { t0: t, dur: 0.05, type: 'highpass', f0: 3000, gain: 0.2 }); },
  clang:   (c, d, t) => { [1320, 2093, 2790].forEach((f, i) => _tone(c, d, { t0: t, dur: 0.6 - i * 0.1, f0: f, type: 'sine', gain: 0.1 / (i + 1) }));
                          _noise(c, d, { t0: t, dur: 0.03, type: 'highpass', f0: 4000, gain: 0.3 }); },
  kill:    (c, d, t) => { _tone(c, d, { t0: t, dur: 0.35, f0: 220, f1: 55, type: 'sawtooth', gain: 0.1 });
                          _noise(c, d, { t0: t, dur: 0.25, type: 'lowpass', f0: 600, gain: 0.15 }); },
  dash:    (c, d, t) => { _noise(c, d, { t0: t, dur: 0.18, type: 'highpass', f0: 800, f1: 2400, gain: 0.12 }); },
  pickup:  (c, d, t) => { _tone(c, d, { t0: t, dur: 0.08, f0: 880, type: 'sine', gain: 0.1 });
                          _tone(c, d, { t0: t + 0.07, dur: 0.1, f0: 1320, type: 'sine', gain: 0.1 }); },
  craft:   (c, d, t) => { _tone(c, d, { t0: t, dur: 0.18, f0: 330, f1: 660, type: 'triangle', gain: 0.08 });
                          _noise(c, d, { t0: t, dur: 0.1, f0: 1600, gain: 0.15 }); },
  fail:    (c, d, t) => { _tone(c, d, { t0: t, dur: 0.4, f0: 180, f1: 70, type: 'sawtooth', gain: 0.08 }); },
  levelup: (c, d, t) => { [523, 659, 784, 1046].forEach((f, i) => _tone(c, d, { t0: t + i * 0.12, dur: 0.3, f0: f, type: 'sine', gain: 0.1 })); },
  thunder: (c, d, t) => { _noise(c, d, { t0: t, dur: 1.4, type: 'lowpass', f0: 160, gain: 0.5, attack: 0.02 });
                          _noise(c, d, { t0: t, dur: 0.12, type: 'highpass', f0: 2500, gain: 0.25 });
                          _tone(c, d, { t0: t, dur: 1.2, f0: 60, f1: 30, type: 'sine', gain: 0.25 }); },
  bite:    (c, d, t) => { _noise(c, d, { t0: t, dur: 0.06, f0: 1400, q: 2, gain: 0.3 });
                          _tone(c, d, { t0: t, dur: 0.08, f0: 150, f1: 90, type: 'square', gain: 0.1 }); },
  hurt:    (c, d, t) => { _tone(c, d, { t0: t, dur: 0.22, f0: 320, f1: 140, type: 'sawtooth', gain: 0.08 });
                          _noise(c, d, { t0: t, dur: 0.12, type: 'lowpass', f0: 700, gain: 0.15 }); },
  use:     (c, d, t) => { [500, 700, 900].forEach((f, i) => _tone(c, d, { t0: t + i * 0.06, dur: 0.08, f0: f, type: 'sine', gain: 0.08 }));
                          _noise(c, d, { t0: t, dur: 0.06, type: 'highpass', f0: 3000, gain: 0.06 }); },
  heal:    (c, d, t) => { [659, 784, 988].forEach((f, i) => _tone(c, d, { t0: t + i * 0.08, dur: 0.25, f0: f, type: 'sine', gain: 0.09, vib: 5, vibDepth: 4 })); },
  impact_wood:  (c, d, t) => { _noise(c, d, { t0: t, dur: 0.15, type: 'bandpass', f0: 700, q: 1.5, gain: 0.3 });
                               _tone(c, d, { t0: t, dur: 0.12, f0: 160, f1: 110, type: 'triangle', gain: 0.1 }); },
  impact_stone: (c, d, t) => { _noise(c, d, { t0: t, dur: 0.2, type: 'lowpass', f0: 900, gain: 0.35 });
                               _tone(c, d, { t0: t, dur: 0.25, f0: 120, f1: 60, type: 'sine', gain: 0.15 }); },
};

/* Element-specific spell casts. Element names match ELEMENT_COLOR in data.js. */
const SFX_CAST = {
  '火': (c, d, t) => { _noise(c, d, { t0: t, dur: 0.45, f0: 500, f1: 2200, q: 0.8, gain: 0.45 });
                       _tone(c, d, { t0: t, dur: 0.4, f0: 260, f1: 860, type: 'sawtooth', gain: 0.05 }); },
  '水': (c, d, t) => { _tone(c, d, { t0: t, dur: 0.45, f0: 420, f1: 1100, type: 'sine', gain: 0.12, vib: 6, vibDepth: 18 });
                       for(let i = 0; i < 5; i++) _tone(c, d, { t0: t + 0.05 + i * 0.07, dur: 0.06, f0: 900 + i * 120, f1: 1500 + i * 120, type: 'sine', gain: 0.05 }); },
  '木': (c, d, t) => { _noise(c, d, { t0: t, dur: 0.4, f0: 800, f1: 1400, q: 1.1, gain: 0.3 });
                       _tone(c, d, { t0: t, dur: 0.4, f0: 330, f1: 495, type: 'triangle', gain: 0.08 }); },
  '金': (c, d, t) => { _tone(c, d, { t0: t, dur: 0.3, f0: 1200, f1: 1800, type: 'triangle', gain: 0.1 });
                       _tone(c, d, { t0: t + 0.05, dur: 0.2, f0: 2400, type: 'sine', gain: 0.06 }); },
  '土': (c, d, t) => { _noise(c, d, { t0: t, dur: 0.5, type: 'lowpass', f0: 300, f1: 120, gain: 0.4 });
                       _tone(c, d, { t0: t, dur: 0.4, f0: 90, f1: 140, type: 'sawtooth', gain: 0.07 }); },
};

/* Species roars. Each profile is a short synthesised call. */
const SFX_ROAR = {
  wolf:  (c, d, t) => { _tone(c, d, { t0: t, dur: 0.9, f0: 380, f1: 620, type: 'sine', gain: 0.12, attack: 0.1, vib: 5.5, vibDepth: 25 });
                        _noise(c, d, { t0: t, dur: 0.9, f0: 500, q: 2, gain: 0.05, attack: 0.15 }); },
  boar:  (c, d, t) => { _tone(c, d, { t0: t, dur: 0.4, f0: 110, f1: 70, type: 'square', gain: 0.08 });
                        _noise(c, d, { t0: t, dur: 0.4, f0: 300, q: 3, gain: 0.15 }); },
  snake: (c, d, t) => { _noise(c, d, { t0: t, dur: 0.9, type: 'highpass', f0: 5000, gain: 0.12, attack: 0.1 });
                        _noise(c, d, { t0: t + 0.1, dur: 0.6, type: 'highpass', f0: 8000, gain: 0.06 }); },
  tiger: (c, d, t) => { _tone(c, d, { t0: t, dur: 1.1, f0: 120, f1: 60, type: 'sawtooth', gain: 0.1, attack: 0.1, vib: 7, vibDepth: 10 });
                        _noise(c, d, { t0: t, dur: 1.0, type: 'lowpass', f0: 500, gain: 0.12, attack: 0.1 }); },
  fox:   (c, d, t) => { _tone(c, d, { t0: t, dur: 0.22, f0: 900, f1: 1400, type: 'triangle', gain: 0.08 });
                        _tone(c, d, { t0: t + 0.2, dur: 0.25, f0: 1400, f1: 700, type: 'triangle', gain: 0.08 }); },
  dragon:(c, d, t) => { _tone(c, d, { t0: t, dur: 2.0, f0: 60, f1: 35, type: 'sawtooth', gain: 0.14, attack: 0.2, vib: 3, vibDepth: 6 });
                        _tone(c, d, { t0: t, dur: 2.0, f0: 90, f1: 50, type: 'sine', gain: 0.1, attack: 0.2 });
                        _noise(c, d, { t0: t, dur: 1.8, type: 'lowpass', f0: 300, gain: 0.15, attack: 0.2 }); },
  hare:  (c, d, t) => { _tone(c, d, { t0: t, dur: 0.12, f0: 1200, f1: 1800, type: 'sine', gain: 0.08 }); },
};
const SFX_ROAR_DEFAULT = (c, d, t) => _tone(c, d, { t0: t, dur: 0.6, f0: 200, f1: 120, type: 'sawtooth', gain: 0.1 });

/* Public entry point. Unknown kinds fall back to a short blip, never an error. */
function sfx(kind, arg){
  try{
    const ctx = audioCtx();
    if(!ctx || !AUDIO.master || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005, d = AUDIO.master;
    if(kind === 'cast'){ (SFX_CAST[arg] || SFX_CAST['金'])(ctx, d, t); return; }
    if(kind === 'roar'){ (SFX_ROAR[arg] || SFX_ROAR_DEFAULT)(ctx, d, t); return; }
    const r = SFX_RECIPES[kind];
    if(r){ r(ctx, d, t); return; }
    _tone(ctx, d, { t0: t, dur: 0.1, f0: 440, type: 'sine', gain: 0.05 });
  }catch(e){ /* audio must never break gameplay */ }
}

/* ---- Ambience: a looped noise bed per weather type, shaped by wind ---- */
function audioStartAmbience(){
  const ctx = audioCtx(); if(!ctx || AUDIO.amb) return;
  const bed = (type, f, q) => {
    const src = ctx.createBufferSource(); src.buffer = AUDIO.noise; src.loop = true;
    const filt = ctx.createBiquadFilter(); filt.type = type; filt.frequency.value = f; filt.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(filt).connect(g).connect(AUDIO.master); src.start(ctx.currentTime, Math.random());
    return { filt, g };
  };
  AUDIO.amb = { wind: bed('lowpass', 500, 0.7), rain: bed('bandpass', 2600, 0.4), snow: bed('lowpass', 380, 0.5) };
  AUDIO.ambLast = 0;
}

/* Called every frame. Targets change smoothly, so there are no clicks at weather changes. */
function audioAmbience(t){
  if(!AUDIO.amb || !AUDIO.ctx) return;
  const ctx = AUDIO.ctx, now = ctx.currentTime, tc = 0.8;
  const w = skyWeather(t), wind = skyWind(t);
  const speed = Math.min(1, wind.speed);
  AUDIO.amb.wind.g.gain.setTargetAtTime(0.02 + 0.13 * speed, now, tc);
  AUDIO.amb.wind.filt.frequency.setTargetAtTime(350 + 900 * speed, now, tc);
  const rain = w === 'storm' ? 0.24 : w === 'rain' ? 0.12 : 0;
  AUDIO.amb.rain.g.gain.setTargetAtTime(rain, now, tc);
  AUDIO.amb.snow.g.gain.setTargetAtTime(w === 'snow' ? 0.07 : 0, now, tc);
  // Sparse rain drips, only while it is raining.
  if(rain > 0 && now - AUDIO.ambLast > 0.12 && Math.random() < 0.5){
    AUDIO.ambLast = now;
    _tone(ctx, AUDIO.master, { dur: 0.05, f0: 2200 + Math.random() * 1400, f1: 1200, type: 'sine', gain: 0.02 });
  }
  // Thunder: a storm's lightning flash also brings a delayed rumble.
  if(w === 'storm' && AUDIO.ambThunderT !== Math.floor(t * 2) && skyLightning(t) > 0.9){
    AUDIO.ambThunderT = Math.floor(t * 2);
    sfx('thunder');
  }
}
