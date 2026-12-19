/* ============================================================
   程序化世界生成：地形 / 生态 / 海洋 / 确定性随机（无存档占用）
   1 格 = 10 米；区块 = 24×24 格；全部由种子决定，同种子同世界
   ============================================================ */
'use strict';

const PLANET_SEED = 20261219;
const TILE_PX = 24;     // one tile on screen
const TILE_M = 10;      // one tile is 10 metres in-world
const CHUNK_T = 24;     // tiles per chunk side

/* Integer hash -> [0,1). Pure function of (ix, iy, seed). */
function wgHash(ix, iy, seed){
  let h = Math.imul(ix|0, 374761393) ^ Math.imul(iy|0, 668265263) ^ Math.imul((seed|0), 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function wgSmooth(t){ return t*t*(3-2*t); }
/* Smooth 2D value noise, in [0,1). */
function wgValueNoise(x, y, seed){
  const ix = Math.floor(x), iy = Math.floor(y), fx = x-ix, fy = y-iy;
  const a = wgHash(ix,iy,seed), b = wgHash(ix+1,iy,seed), c = wgHash(ix,iy+1,seed), d = wgHash(ix+1,iy+1,seed);
  const u = wgSmooth(fx), v = wgSmooth(fy);
  return a + (b-a)*u + (c-a)*v + (a-b-c+d)*u*v;
}
/* Fractal (octave) noise, normalised to about [0,1]. */
function wgFbm(x, y, seed, octaves){
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for(let i=0;i<octaves;i++){
    sum += amp * wgValueNoise(x*freq, y*freq, seed + i*131);
    norm += amp; amp *= 0.5; freq *= 2;
  }
  return sum / norm;
}

/* Elevation and moisture. Thresholds were tuned against the measured land/ocean split (see tests). */
/* Inland thresholds, tuned to measured quantiles of inland noise (see docs/WORLD_SCALE.md section 7).
   Water and beaches are not set here: they come from the coastline (wgCoastRatio). */
const WG = { mountainLevel:0.745, snowLevel:0.80, forestMoisture:0.555, dryMoisture:0.42 };
function wgElevation(tx, ty){ return wgFbm(tx/180, ty/180, PLANET_SEED, 5); }
function wgMoisture(tx, ty){ return wgFbm(tx/140 + 500, ty/140 + 500, PLANET_SEED + 7, 4); }

/* ---- Mainland and the Endless Sea ----
   One continent sits at the world origin. Its land area is SCALE.MAINLAND_LAND_KM2.
   Its coastline is an irregular closed curve: radius(θ) = R · shape(θ), with a few
   deterministic harmonics. R is solved once at load time so the enclosed area matches
   the target exactly (up to sampling). Everything outside the coast is the Endless Sea. */
const WG_COAST_HARMONICS = [[3, 0.14, 1.1], [5, 0.08, 2.3], [9, 0.05, 0.4]]; // [order, amplitude, phase]
function wgCoastShape(theta){
  let f = 1;
  for(const [k, a, ph] of WG_COAST_HARMONICS) f += a * Math.sin(k * theta + ph);
  return f;
}
const WG_MAINLAND = (function(){
  const N = 4096;
  let integral = 0; // area of the unit-radius shape: ∫ ½ f(θ)² dθ
  for(let i = 0; i < N; i++){
    const f = wgCoastShape(i / N * 2 * Math.PI);
    integral += 0.5 * f * f * (2 * Math.PI / N);
  }
  const targetTiles2 = SCALE.MAINLAND_LAND_KM2 * 1e6 / (SCALE.TILE_M * SCALE.TILE_M);
  return { R: Math.sqrt(targetTiles2 / integral) }; // radius in tiles
})();
const WG_LAKE_LEVEL = 0.25; // inland lakes: lowest ~2 % of inland noise (measured, see docs/WORLD_SCALE.md)
const WG_SHELF = 0.02;   // shallow water band beyond the coast, as a fraction of the coastal radius
const WG_SHORE = 0.03;   // beach band inside the coast

/* Coastline jitter (about ±3 %) so the coast is not a perfect curve. */
function wgCoastRadius(theta, tx, ty){
  const jitter = (wgValueNoise(tx / 22, ty / 22, PLANET_SEED + 41) - 0.5) * 0.06;
  return WG_MAINLAND.R * wgCoastShape(theta) * (1 + jitter);
}
/* Ratio of distance from the continent centre to the coastline at that bearing.
   < 1 inside the mainland, = 1 at the coast, > 1 at sea. */
function wgCoastRatio(tx, ty){
  const dx = tx + 0.5, dy = ty + 0.5;
  return Math.hypot(dx, dy) / wgCoastRadius(Math.atan2(dy, dx), tx, ty);
}
/* Signed distance to the coast in metres. Positive at sea, negative inland. */
function wgCoastDistanceM(tx, ty){
  const dx = tx + 0.5, dy = ty + 0.5;
  const r = Math.hypot(dx, dy);
  return (r - wgCoastRadius(Math.atan2(dy, dx), tx, ty)) * SCALE.TILE_M;
}
/* Province on the mainland, or null at sea. Centre disc is the Central Province;
   the five outer provinces are bearing sectors, as in the archive's Mortal Realm table. */
const WG_PROVINCES = ['qingzhou', 'southern', 'northern', 'eastern', 'western'];
function wgProvince(tx, ty){
  const dx = tx + 0.5, dy = ty + 0.5;
  const r = Math.hypot(dx, dy);
  if(r > wgCoastRadius(Math.atan2(dy, dx), tx, ty)) return null;
  if(r < WG_MAINLAND.R * 0.3) return 'central';
  const k = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * WG_PROVINCES.length) % WG_PROVINCES.length;
  return WG_PROVINCES[k];
}

/* Biome of a tile: 'deep' | 'ocean' | 'beach' | 'grassland' | 'forest' | 'wasteland' | 'mountain' | 'snow' */
function wgBiome(tx, ty){
  const d = wgCoastRatio(tx, ty);
  if(d >= 1) return d < 1 + WG_SHELF ? 'ocean' : 'deep';        // the Endless Sea
  if(d > 1 - WG_SHORE) return 'beach';                           // shoreline inside the coast
  const e = wgElevation(tx, ty);
  // Inland: lakes are the lowest ~2 % of noise basins (measured quantile, WG_LAKE_LEVEL).
  // Beaches come only from the coastline band above, never from inland noise.
  if(e < WG_LAKE_LEVEL) return 'ocean';
  if(e > WG.snowLevel) return 'snow';
  if(e > WG.mountainLevel) return 'mountain';
  const m = wgMoisture(tx, ty);
  return m > WG.forestMoisture ? 'forest' : (m < WG.dryMoisture ? 'wasteland' : 'grassland');
}
const WG_WATER = new Set(['deep','ocean']);
const WG_IMPASSABLE_ON_FOOT = new Set(['deep','ocean','mountain','snow']); // fly (G) to cross these
const WG_COLORS = {
  deep:'#0b3a5b', ocean:'#14608f', beach:'#d8c48a', grassland:'#4d8a3c', forest:'#2b5e2e',
  wasteland:'#a68a54', mountain:'#6b6470', snow:'#e8eef4',
};
const WG_PROVINCE_NAMES = { central:'中州', qingzhou:'青州', southern:'南疆', northern:'北漠', eastern:'东海', western:'西域' };
const WG_NAMES = { deep:'深海', ocean:'海洋', beach:'海滩', grassland:'草原', forest:'密林', wasteland:'荒原', mountain:'山地', snow:'雪峰' };

/* World coordinates are in pixels; a pixel maps to a tile via TILE_PX. */
function wgTileAt(px, py){ return [Math.floor(px / TILE_PX), Math.floor(py / TILE_PX)]; }
function wgWalkable(px, py){ const [tx,ty] = wgTileAt(px,py); return !WG_IMPASSABLE_ON_FOOT.has(wgBiome(tx,ty)); }
function wgWalkableOnFoot(px, py){ return wgWalkable(px, py); }
