/* ============================================================
   大地层：无尽地表 · 区块流送 · 野兽刷新 · 御剑飞行 · 升空
   依赖 worldgen.js（地形）、world.js（战斗与实体）、cosmos.js（轨道）
   ============================================================ */
'use strict';

const PLANET = { flying:false, chunks:new Map(), loadRadius:2, unloadRadius:4 };
const BEAST_POOL = {
  grassland:['wolf','boar'], beach:['wolf'], forest:['snake','fox'], wasteland:['tiger'],
};

/* Start or resume on the planet. Keeps the last position if we have one. */
function enterPlanet(){
  const first = sceneId !== 'planet';
  sceneId = 'planet'; duelOpp = null;
  if(first){
    const saved = P.flags.planetPos;
    // Saves from before the mainland existed may store a position now in the sea: re-anchor them.
    if(saved && wgWalkable(saved[0], saved[1])){ player.x = saved[0]; player.y = saved[1]; }
    else { const s = planetFindLand(0, 0); player.x = s[0]; player.y = s[1]; }
    cam.x = player.x - W/2; cam.y = player.y - H/2;
    PLANET.chunks.clear(); PLANET.flying = false;
    Bus.emit('Event.Scene.Changed', {scene:'planet'});
  }
  entities = [];
  updateSceneLabel(); updateHUD();
}
/* Nearest walkable grassland tile to a tile position, returned in pixels. */
function planetFindLand(tx0, ty0){
  for(let r = 0; r < 400; r++){
    for(let dy = -r; dy <= r; dy++) for(let dx = -r; dx <= r; dx++){
      if(Math.max(Math.abs(dx),Math.abs(dy)) !== r) continue;
      const tx = tx0+dx, ty = ty0+dy;
      const b = wgBiome(tx, ty);
      if(b === 'grassland' || b === 'forest') return [tx*TILE_PX + TILE_PX/2, ty*TILE_PX + TILE_PX/2];
    }
  }
  return [tx0*TILE_PX, ty0*TILE_PX];
}

/* Build a chunk's beasts. Deterministic from the chunk coordinates. */
function planetSpawnChunk(cx, cy){
  const c = { cx, cy, beasts:[] };
  const n = Math.floor(wgHash(cx, cy, 901) * 3);
  for(let i = 0; i < n; i++){
    for(let t = 0; t < 8; t++){
      const tx = cx*CHUNK_T + Math.floor(wgHash(cx, cy, 910 + i*7 + t) * CHUNK_T);
      const ty = cy*CHUNK_T + Math.floor(wgHash(cx, cy, 920 + i*7 + t) * CHUNK_T);
      const pool = BEAST_POOL[wgBiome(tx, ty)];
      if(!pool) continue;
      const id = pool[Math.floor(wgHash(tx, ty, 930) * pool.length)];
      const def = MONSTERS.find(m => m.id === id);
      c.beasts.push(makeMonster(def, tx*TILE_PX + TILE_PX/2, ty*TILE_PX + TILE_PX/2));
      break;
    }
  }
  // Rare dragon, only once the player is at 金丹 or above.
  if(P.realm >= 2 && wgHash(cx, cy, 955) < 0.03){
    for(let t = 0; t < 12; t++){
      const tx = cx*CHUNK_T + Math.floor(wgHash(cx, cy, 960 + t) * CHUNK_T);
      const ty = cy*CHUNK_T + Math.floor(wgHash(cx, cy, 980 + t) * CHUNK_T);
      if(wgBiome(tx, ty) === 'grassland'){
        c.beasts.push(makeMonster(MONSTERS.find(m=>m.id==='dragon'), tx*TILE_PX + TILE_PX/2, ty*TILE_PX + TILE_PX/2));
        break;
      }
    }
  }
  return c;
}

/* Called every frame on the planet: stream chunks and rebuild the active entity list. */
function planetPrepare(){
  const span = TILE_PX * CHUNK_T;
  const pcx = Math.floor(player.x / span), pcy = Math.floor(player.y / span);
  for(let dy = -PLANET.loadRadius; dy <= PLANET.loadRadius; dy++)
    for(let dx = -PLANET.loadRadius; dx <= PLANET.loadRadius; dx++){
      const key = (pcx+dx) + ',' + (pcy+dy);
      if(!PLANET.chunks.has(key)) PLANET.chunks.set(key, planetSpawnChunk(pcx+dx, pcy+dy));
    }
  for(const [k, c] of PLANET.chunks){
    if(Math.abs(c.cx - pcx) > PLANET.unloadRadius || Math.abs(c.cy - pcy) > PLANET.unloadRadius) PLANET.chunks.delete(k);
  }
  const live = [];
  PLANET.chunks.forEach(c => {
    c.beasts = c.beasts.filter(b => !b.dead);
    c.beasts.forEach(b => live.push(b));
  });
  entities = live;
  P.flags.planetPos = [player.x, player.y];
}

/* Biome underfoot and a readable position, shown in the HUD. */
function planetStatusText(){
  const [tx, ty] = wgTileAt(player.x, player.y);
  const b = wgBiome(tx, ty);
  const km = v => (v * TILE_M / TILE_PX / 1000).toFixed(1);
  const prov = wgProvince(tx, ty);
  const where = prov ? WG_PROVINCE_NAMES[prov] : '无尽之海';
  return `${P.location && P.location.sysId==='HOME' ? '青云星' : '大地'} · ${where} · ${WG_NAMES[b]} · 东 ${km(player.x)} km / 南 ${km(player.y)} km · ${PLANET.flying ? '御剑飞行' : '步行'}`;
}

function planetToggleFlight(){
  if(P.realm < 1){ toast('修为未至筑基，无法御器飞行'); return; }
  PLANET.flying = !PLANET.flying;
  toast(PLANET.flying ? '御剑飞行：可越过海洋与山峰（再按 G 落地）' : '落地步行');
  updateSceneLabel();
}
function planetAscend(){
  if(!cosCanOrbit()){ toast('修为未至金丹，无法升空'); return; }
  PLANET.flying = false;
  cosEnterOrbit();
}

/* Terrain, drawn in world coordinates (world.js applies the camera offset). */
function drawPlanetTerrain(){
  const x0 = Math.floor(cam.x / TILE_PX) - 1, y0 = Math.floor(cam.y / TILE_PX) - 1;
  const x1 = Math.ceil((cam.x + W) / TILE_PX) + 1, y1 = Math.ceil((cam.y + H) / TILE_PX) + 1;
  for(let ty = y0; ty <= y1; ty++) for(let tx = x0; tx <= x1; tx++){
    const b = wgBiome(tx, ty);
    const px = tx * TILE_PX, py = ty * TILE_PX;
    ctx.fillStyle = WG_COLORS[b];
    ctx.fillRect(px, py, TILE_PX + 1, TILE_PX + 1);
    const h = wgHash(tx, ty, 611);
    if(b === 'forest' && h < 0.35){
      ctx.fillStyle = '#1d4a22'; ctx.beginPath(); ctx.arc(px + TILE_PX/2, py + TILE_PX/2, 7, 0, 7); ctx.fill();
    } else if(b === 'mountain' && h < 0.5){
      ctx.fillStyle = '#4b4653'; ctx.beginPath();
      ctx.moveTo(px + 2, py + TILE_PX - 2); ctx.lineTo(px + TILE_PX/2, py + 3); ctx.lineTo(px + TILE_PX - 2, py + TILE_PX - 2); ctx.fill();
    } else if((b === 'deep' || b === 'ocean') && h < 0.03){
      ctx.strokeStyle = 'rgba(186,230,253,.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px + 4, py + 12); ctx.lineTo(px + 14, py + 12); ctx.stroke();
    }
  }
}
