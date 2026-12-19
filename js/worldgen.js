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
/* Tuned to measured quantiles: ~55% water, narrow beaches, ~15% mountain, ~4% snow, ~30% forest of land. */
const WG = { waterLevel:0.64, beachTop:0.655, mountainLevel:0.745, snowLevel:0.80, forestMoisture:0.555, dryMoisture:0.42 };
function wgElevation(tx, ty){ return wgFbm(tx/180, ty/180, PLANET_SEED, 5); }
function wgMoisture(tx, ty){ return wgFbm(tx/140 + 500, ty/140 + 500, PLANET_SEED + 7, 4); }

/* Biome of a tile: 'deep' | 'ocean' | 'beach' | 'grassland' | 'forest' | 'wasteland' | 'mountain' | 'snow' */
function wgBiome(tx, ty){
  const e = wgElevation(tx, ty);
  if(e < WG.waterLevel) return e < WG.waterLevel - 0.03 ? 'deep' : 'ocean';
  if(e < WG.beachTop) return 'beach';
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
const WG_NAMES = { deep:'深海', ocean:'海洋', beach:'海滩', grassland:'草原', forest:'密林', wasteland:'荒原', mountain:'山地', snow:'雪峰' };

/* World coordinates are in pixels; a pixel maps to a tile via TILE_PX. */
function wgTileAt(px, py){ return [Math.floor(px / TILE_PX), Math.floor(py / TILE_PX)]; }
function wgWalkable(px, py){ const [tx,ty] = wgTileAt(px,py); return !WG_IMPASSABLE_ON_FOOT.has(wgBiome(tx,ty)); }
function wgWalkableOnFoot(px, py){ return wgWalkable(px, py); }
