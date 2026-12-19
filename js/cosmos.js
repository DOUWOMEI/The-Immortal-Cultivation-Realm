/* ============================================================
   宇宙层：九天星河（程序化星系）· 轨道视图 · 星图航行
   1 扇区 = 星图上的一格；星河直径 64×64 扇区（示意，非比例）
   观测宇宙数值仅用于展示（见 docs/WORLD_SCALE.md 的来源）
   ============================================================ */
'use strict';

const GAL = { N:64, C:32, RING:3.6, RIM:30, CELL:32, COLS:40, ROWS:19 };
const HOME = { sx:56, sy:32, name:'青云星', star:'G', planets:8, dongtian:false, home:true };
const STAR_CLASSES = [
  { c:'O', w:0.00003, color:'#9bb0ff' }, { c:'B', w:0.13, color:'#aabfff' }, { c:'A', w:0.6, color:'#cad7ff' },
  { c:'F', w:3.0, color:'#f8f7ff' },     { c:'G', w:7.6, color:'#fff4ea' }, { c:'K', w:12.1, color:'#ffd2a1' },
  { c:'M', w:76.5, color:'#ffcc6f' },
];
const SYS_PREFIX = ['玄','天','云','星','辰','霄','尘','渊','岚','澜','墨','烬','泽','瑶','琉','穹'];
const OBSERVABLE = {
  diameterLy: 93e9,            // about 93 billion light-years (comoving), from standard cosmology
  diameterM: 8.8e26,           // same, in metres (1 ly = 9.461e15 m)
  galaxiesEst: 2e12,           // Conselice et al. 2016: about 2 trillion, ±0.7 trillion
  galaxiesErr: 0.7e12,
  eventHorizonLy: 16e9,        // cosmic event horizon, about 16 billion light-years
};

/* Radial ring -> realm index: centre = 渡劫(8), rim = 练气(0). */
function cosRingRealm(r){ return 8 - Math.min(8, Math.floor(r / GAL.RING)); }
function cosSpiritMult(realmIdx){ return +(1 + 0.15 * realmIdx).toFixed(2); }
function cosRingName(realmIdx){ return REALMS[realmIdx].name + '界'; }

function cosPickStarClass(u){
  const total = STAR_CLASSES.reduce((s,k)=>s+k.w,0);
  let acc = 0;
  for(const k of STAR_CLASSES){ acc += k.w / total; if(u <= acc) return k; }
  return STAR_CLASSES[STAR_CLASSES.length-1];
}

/* Deterministic star systems for one sector. */
function cosSector(sx, sy){
  if(sx < 0 || sy < 0 || sx >= GAL.N || sy >= GAL.N) return [];
  const r = Math.hypot(sx - GAL.C, sy - GAL.C);
  const out = [];
  if(sx === HOME.sx && sy === HOME.sy){
    out.push({ id:'HOME', sx, sy, fx:0.5, fy:0.5, name:HOME.name, star:'G', planets:HOME.planets, dongtian:false, home:true, ring:cosRingRealm(r) });
  }
  if(r > GAL.RIM) return out;
  const expected = 2.6 * Math.exp(-r / 16);
  const count = Math.floor(wgHash(sx, sy, 4401) * expected * 2);
  for(let i = 0; i < count; i++){
    const seed = 4410 + i * 17;
    const star = cosPickStarClass(wgHash(sx, sy, seed));
    const pre = SYS_PREFIX[Math.floor(wgHash(sx, sy, seed + 1) * SYS_PREFIX.length)];
    const num = 100 + Math.floor(wgHash(sx, sy, seed + 2) * 899);
    const ring = cosRingRealm(r);
    out.push({
      id: `S${sx}-${sy}-${i}`, sx, sy,
      fx: wgHash(sx, sy, seed + 3), fy: wgHash(sx, sy, seed + 4),
      name: `${pre}${num}`, star: star.c, planets: 1 + Math.floor(wgHash(sx, sy, seed + 5) * 8),
      dongtian: wgHash(sx, sy, seed + 6) < 0.04, home: false, ring,
    });
  }
  return out;
}
/* Spirit multiplier for a system: ring density, ×1.3 inside a 洞天 (cultivation paradise). */
function cosSystemSpirit(sys){
  return +(cosSpiritMult(sys.ring) * (sys.dongtian ? 1.3 : 1)).toFixed(2);
}
function cosSystemsInView(cx, cy){
  const out = [];
  for(let dy = -Math.floor(GAL.ROWS/2); dy <= Math.floor(GAL.ROWS/2); dy++)
    for(let dx = -Math.floor(GAL.COLS/2); dx <= Math.floor(GAL.COLS/2); dx++)
      cosSector(cx+dx, cy+dy).forEach(s => out.push(s));
  return out;
}
function cosTravelCost(from, to){
  const d = Math.hypot(to.sx - from.sx, to.sy - from.sy);
  return 5 + Math.round(d * 4);
}

/* ---------- state ---------- */
const COSMOS = { mode:null, cx:HOME.sx, cy:HOME.sy, sel:0, stars:null, globe:null };

function cosCanOrbit(){ return P && P.realm >= 2; }     // 金丹
function cosCanMap(){ return P && P.realm >= 3; }       // 元婴

function cosSetHud(visible){
  ['hud','skillbar','interact-tip','help'].forEach(id => { const el = document.getElementById(id); if(el) el.style.display = visible ? '' : 'none'; });
}
function cosEnterOrbit(){
  COSMOS.mode = 'orbit'; cosSetHud(false);
  if(!COSMOS.stars) COSMOS.stars = cosMakeStars();
  if(!COSMOS.globe) COSMOS.globe = cosMakeGlobe();
  toast('升空！你已脱离大地，俯瞰这颗星球');
  saveGame();
}
function cosExitOrbit(){ COSMOS.mode = null; cosSetHud(true); closePanel(); toast('重返大地'); enterPlanet(); }
function cosEnterMap(){
  if(!cosCanMap()){ toast('修为未至元婴，无法星图航行'); return; }
  COSMOS.mode = 'map';
  COSMOS.cx = P.location.sx; COSMOS.cy = P.location.sy; COSMOS.sel = 0;
  toast('星图已展开。WASD 移动光标，Tab 切换星系，E 航行');
}
function cosKey(k){
  if(openPanel){ if(k==='escape'){ closePanel(); } return; }
  if(COSMOS.mode === 'orbit'){
    if(k==='e' || k==='escape') return cosExitOrbit();
    if(k==='n') return cosEnterMap();
    return;
  }
  if(COSMOS.mode === 'map'){
    const moves = { w:[0,-1], arrowup:[0,-1], s:[0,1], arrowdown:[0,1], a:[-1,0], arrowleft:[-1,0], d:[1,0], arrowright:[1,0] };
    if(moves[k]){
      COSMOS.cx = Math.max(0, Math.min(GAL.N-1, COSMOS.cx + moves[k][0]));
      COSMOS.cy = Math.max(0, Math.min(GAL.N-1, COSMOS.cy + moves[k][1]));
      COSMOS.sel = 0; return;
    }
    if(k === 'tab'){
      const list = cosSector(COSMOS.cx, COSMOS.cy);
      if(list.length) COSMOS.sel = (COSMOS.sel + 1) % list.length;
      return;
    }
    if(k === 'e' || k === 'enter'){
      const list = cosSector(COSMOS.cx, COSMOS.cy);
      if(!list.length){ toast('此扇区没有星系'); return; }
      return cosTravelTo(list[COSMOS.sel % list.length]);
    }
    if(k === 'b') return (COSMOS.mode = 'orbit');
    if(k === 'escape') return (COSMOS.mode = 'orbit');
  }
}

function cosTravelTo(sys){
  const from = P.location;
  if(from.sysId === sys.id){ toast('你已在此星系'); return; }
  const cost = cosTravelCost(from, sys);
  if(!spendStones(cost)){ toast(`灵石不足：星际航行需 ${cost} 灵石（燃料）`); return; }
  const spirit = cosSystemSpirit(sys);
  P.location = { sysId:sys.id, sx:sys.sx, sy:sys.sy, name:sys.name, spiritMult:spirit, ring:sys.ring, dongtian:!!sys.dongtian };
  Bus.emit('Event.Space.Arrived', {system:sys.id});
  toast(`抵达【${sys.name}】，消耗 ${cost} 灵石`);
  cosShowSystem(sys, spirit);
  updateHUD(); saveGame();
}
function cosShowSystem(sys, spirit){
  const cls = STAR_CLASSES.find(k=>k.c===sys.star) || STAR_CLASSES[4];
  openPanelHTML('system', `<h2>${sys.name}${sys.home?'（家园）':''}</h2>
    <div class="kv"><span>恒星</span><span>${sys.star} 型（${cls.c}）</span></div>
    <div class="kv"><span>行星数</span><span>${sys.planets}</span></div>
    <div class="kv"><span>所在界域</span><span>${cosRingName(sys.ring)}</span></div>
    <div class="kv"><span>灵气浓度</span><span>×${spirit}</span></div>
    <div class="kv"><span>洞天</span><span>${sys.dongtian?'有（灵气 ×1.3 额外加成）':'无'}</span></div>
    <p class="hint">修炼经验将按灵气浓度乘算。</p>`);
}

/* ---------- drawing ---------- */
function cosMakeStars(){
  const s = [];
  for(let i = 0; i < 260; i++) s.push({ x: wgHash(i,1,9001), y: wgHash(i,2,9001), r: 0.4 + wgHash(i,3,9001)*1.4, a: 0.3 + wgHash(i,4,9001)*0.7 });
  return s;
}
function cosMakeGlobe(){
  const R = 200, size = R*2 + 4;
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const L = [-0.5, 0.6, 0.62]; const ln = Math.hypot(...L); // light direction
  for(let py = 0; py < size; py++) for(let px = 0; px < size; px++){
    const nx = (px - size/2) / R, ny = -(py - size/2) / R;
    const d2 = nx*nx + ny*ny;
    if(d2 > 1) continue;
    const nz = Math.sqrt(1 - d2);
    const lat = Math.asin(ny), lon = Math.atan2(nx, nz);
    const tx = Math.floor((lon / (2*Math.PI) + 0.5) * 4000);
    const ty = Math.floor((lat / Math.PI + 0.5) * 2000);
    const b = wgBiome(tx, ty);
    const hex = WG_COLORS[b] || '#000';
    const shade = Math.max(0.15, (nx*L[0] + ny*L[1] + nz*L[2]) / ln);
    const i = (py*size + px) * 4;
    img.data[i]   = parseInt(hex.slice(1,3),16) * shade;
    img.data[i+1] = parseInt(hex.slice(3,5),16) * shade;
    img.data[i+2] = parseInt(hex.slice(5,7),16) * shade;
    img.data[i+3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
function cosFrame(){
  ctx.fillStyle = '#02040a'; ctx.fillRect(0, 0, W, H);
  COSMOS.stars.forEach(s => { ctx.globalAlpha = s.a; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x*W, s.y*H, s.r, 0, 7); ctx.fill(); });
  ctx.globalAlpha = 1;
  if(COSMOS.mode === 'orbit') cosDrawOrbit(); else cosDrawMap();
}
function cosDrawOrbit(){
  const R = 200, cx = W/2, cy = H*0.62;
  ctx.save();
  ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 40;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
  ctx.drawImage(COSMOS.globe, cx - R - 2, cy - R - 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(125,211,252,.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, R+2, 0, 7); ctx.stroke();
  ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'center';
  ctx.font = 'bold 22px sans-serif'; ctx.fillText(`${P.location.name||'青云星'} · 轨道`, cx, 60);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#94a3b8';
  ctx.fillText('示意图：星球表面地形采样投影，非比例', cx, 84);
  cosDrawObservable(18, H-150);
  ctx.textAlign = 'center'; ctx.fillStyle = '#cbd5e1'; ctx.font = '14px sans-serif';
  ctx.fillText(`E 返回大地${cosCanMap()?'　·　N 星图航行':'　·　（元婴后可星图航行）'}`, cx, H-30);
}
function cosDrawObservable(x, y){
  ctx.textAlign = 'left'; ctx.fillStyle = '#94a3b8'; ctx.font = '13px sans-serif';
  const lines = [
    '观测宇宙（已知部分）',
    `直径 ≈ ${(OBSERVABLE.diameterLy/1e9).toFixed(0)} 十亿光年（≈ ${OBSERVABLE.diameterM.toExponential(1)} 米）`,
    `星系数估计 ≈ ${(OBSERVABLE.galaxiesEst/1e12).toFixed(0)} 万亿（±${(OBSERVABLE.galaxiesErr/1e12).toFixed(1)} 万亿）`,
    '来源：Conselice 等 2016；标准宇宙学模型',
  ];
  lines.forEach((t,i) => ctx.fillText(t, x, y + i*19));
}
function cosDrawMap(){
  const cols = GAL.COLS, rows = GAL.ROWS, cell = GAL.CELL;
  const ox = W/2 - cols*cell/2, oy = 76;
  const originX = COSMOS.cx - cols/2, originY = COSMOS.cy - rows/2;
  ctx.save();
  ctx.beginPath(); ctx.rect(ox, oy, cols*cell, rows*cell); ctx.clip();
  // ring boundaries of the cultivation galaxy
  for(let k = 1; k <= 9; k++){
    const rr = k * GAL.RING;
    const gx = ox + (GAL.C - originX) * cell + cell/2 , gy = oy + (GAL.C - originY) * cell + cell/2;
    ctx.strokeStyle = `rgba(167,139,250,${0.12 + 0.02*k})`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(gx, gy, rr*cell, 0, 7); ctx.stroke();
  }
  const systems = cosSystemsInView(COSMOS.cx, COSMOS.cy);
  systems.forEach(s => {
    const px = ox + (s.sx - originX + s.fx) * cell, py = oy + (s.sy - originY + s.fy) * cell;
    const cls = STAR_CLASSES.find(k=>k.c===s.star) || STAR_CLASSES[4];
    ctx.fillStyle = cls.color;
    ctx.beginPath(); ctx.arc(px, py, s.home ? 6 : (s.dongtian ? 5 : 3), 0, 7); ctx.fill();
    if(s.dongtian){ ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, 8, 0, 7); ctx.stroke(); }
    if(s.home || (P.location && P.location.sysId === s.id)){
      ctx.strokeStyle = s.home ? '#4ade80' : '#38bdf8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 11, 0, 7); ctx.stroke();
    }
  });
  ctx.restore();
  // cursor
  const cxp = ox + (COSMOS.cx - originX) * cell, cyp = oy + (COSMOS.cy - originY) * cell;
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.strokeRect(cxp+1, cyp+1, cell-2, cell-2);
  // header
  ctx.textAlign = 'center'; ctx.fillStyle = '#e2e8f0'; ctx.font = 'bold 20px sans-serif';
  ctx.fillText('九天星河 · 星图', W/2, 40);
  ctx.font = '13px sans-serif'; ctx.fillStyle = '#94a3b8';
  ctx.fillText('紫环为界域分界：中心渡劫界 · 外缘练气界。示意图，非比例', W/2, 60);
  // sector detail
  const list = cosSector(COSMOS.cx, COSMOS.cy);
  const sel = list.length ? list[COSMOS.sel % list.length] : null;
  ctx.textAlign = 'left'; ctx.font = '14px sans-serif'; ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`光标扇区 (${COSMOS.cx}, ${COSMOS.cy}) · ${cosRingName(cosRingRealm(Math.hypot(COSMOS.cx-GAL.C, COSMOS.cy-GAL.C)))}`, ox, oy + rows*cell + 20);
  if(sel){
    const cost = cosTravelCost(P.location, sel);
    ctx.fillStyle = '#facc15';
    ctx.fillText(`选中：${sel.name}　${sel.star} 型　行星 ${sel.planets}　灵气 ×${cosSystemSpirit(sel)}${sel.dongtian?'　洞天':''}　航行 ${cost} 灵石`, ox, oy + rows*cell + 40);
  } else {
    ctx.fillStyle = '#64748b'; ctx.fillText('此扇区没有星系', ox, oy + rows*cell + 40);
  }
  ctx.textAlign = 'center'; ctx.fillStyle = '#cbd5e1';
  ctx.fillText('WASD 移动光标 · Tab 切换星系 · E 航行 · B 返回轨道 · Esc 退出', W/2, H-18);
}
