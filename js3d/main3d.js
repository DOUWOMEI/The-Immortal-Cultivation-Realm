(function () {
'use strict';
/* ============================================================
   3D 版主程序：实时渲染、第三人称操作、战斗与任务
   依赖（经典脚本，全局可见）：js/data.js、js/engine.js
   渲染与场景构建见 js3d/scene3d.js
   ============================================================ */
const THREE = window.THREE;
const SC = window.SC;

/* ---------- 全局量（来自 data.js / engine.js） ---------- */
// NPCS, MONSTERS, SCENES, QUESTS, REALMS, ORIGINS, GOLDEN_FINGERS, randomName, rollRoot,
// newPlayer, recalcAttrs, calcDamage, gainExp, addItem, addStones, spendStones, questProgress, P

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const angleLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/* ---------- 提示（引擎层会调用 toast） ---------- */
window.toast = function toast(msg) {
  const box = $('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  while (box.children.length > 5) box.removeChild(box.firstChild);
  setTimeout(() => el.remove(), 2800);
};

/* ---------- 渲染器与场景 ---------- */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd8c8a2, 70, 260);
const localFog = scene.fog;
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 900);

const SUN_DIR = new THREE.Vector3(0.55, 0.62, 0.36).normalize();
const sky = SC.makeSky(SUN_DIR);
scene.add(sky);
const hemi = new THREE.HemisphereLight(0xbcd7ff, 0x3a3024, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -42; sun.shadow.camera.right = 42;
sun.shadow.camera.top = 42; sun.shadow.camera.bottom = -42;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);

const embers = SC.makeEmbers(260);
scene.add(embers);
PLANET.build(scene);

const worldRoot = new THREE.Group();
scene.add(worldRoot);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

/* ---------- 区域（3D 版：新手村、练武场） ---------- */
const AREAS = {
  village: {
    name: '新手村', sub: '出生地 · 此处安全',
    W: 140, H: 100, spawn: [0, 14],
    colors: { grassA: 0x3f6b34, grassB: 0x6f8f3e, road: 0x8a7450, plaza: 0xb7a07a },
    grass: 2600,
    build(w) {
      const lanterns = [[9, 9], [-9, 9], [9, -9], [-9, -9]];
      lanterns.forEach(([x, z]) => SC.addLantern(w, x, z));
      const houses = [
        [-22, -12, { w: 6, d: 5, h: 3.2, wall: 0xd9c9a3, roof: 0x3b4a5e, rot: 0.3 }],
        [-26, 10, { w: 7, d: 5.5, h: 3.4, wall: 0xc9b58f, roof: 0x5a2f2a, rot: -0.2 }],
        [22, -14, { w: 6, d: 6, h: 3.0, wall: 0xdccbaa, roof: 0x2e4a3c, rot: 2.6 }],
        [26, 8, { w: 6.5, d: 5, h: 3.6, wall: 0xbfae88, roof: 0x3b4a5e, rot: 2.9 }],
        [-6, -30, { w: 5, d: 5, h: 3.0, wall: 0xd6c4a0, roof: 0x5a2f2a, rot: 3.1 }],
        [10, -31, { w: 6, d: 5, h: 3.2, wall: 0xcfbb94, roof: 0x2e4a3c, rot: -2.9 }],
      ];
      houses.forEach(([x, z, o]) => SC.addHouse(w, x, z, o));
      // 树木（避开中央广场与东侧道路）
      const r = SC.rng(42);
      for (let i = 0; i < 70; i++) {
        const x = (r() - 0.5) * 128, z = (r() - 0.5) * 92;
        if (Math.hypot(x, z) < 30 || (Math.abs(z) < 4 && x > 12)) continue;
        SC.addSpriteTree(w, x, z, 0.8 + r() * 0.5, 'tree_spirit_pine');
      }
      for (let i = 0; i < 14; i++) {
        const x = (r() - 0.5) * 120, z = (r() - 0.5) * 90;
        if (Math.hypot(x, z) < 26) continue;
        SC.addRock(w, x, z, 0.7 + r() * 1.2, i);
      }
      // 村民（装饰）与村长（可互动，数据来自 NPCS）
      const villagers = [
        { x: 3, z: -6, robe: 0x8b5e3c, name: '村民' },
        { x: -3, z: 8, robe: 0x3c7a5e, name: '村妇' },
        { x: 12, z: 3, robe: 0x7a3c5e, name: '孩童' },
      ];
      villagers.forEach(v => spawnNpcFigure(v.x, v.z, { robe: v.robe, name: v.name, interactive: false }));
      const chief = NPCS.find(n => n.id === 'village_chief');
      if (chief) spawnNpcFigure(-7, 5, { robe: 0x2f6b3a, accent: 0xd4af37, name: chief.name, def: chief });
      // 去练武场的传送阵
      w.portals.push({ to: 'training', x: 52, z: 0, label: '前往练武场', obj: SC.addPortal(w, 52, 0, 0xc084fc) });
    },
  },
  training: {
    name: '练武场', sub: '妖兽横行 · 战斗区域',
    W: 110, H: 80, spawn: [-38, 0],
    colors: { grassA: 0x5a4a3a, grassB: 0x7d6548, road: 0x6b5a48, plaza: 0x8c7a5c },
    grass: 1400,
    build(w) {
      SC.addFenceRing(w, 6, 0, 20, 56, [Math.PI]);
      [[-14, -12], [-14, 12], [-2, -18], [18, 16]].forEach(([x, z]) => SC.addDummy(w, x, z));
      [[-14, 0], [26, 0]].forEach(([x, z]) => SC.addLantern(w, x, z, false));
      const r = SC.rng(7);
      for (let i = 0; i < 16; i++) {
        const x = (r() - 0.5) * 100, z = (r() - 0.5) * 72;
        if (Math.hypot(x - 6, z) < 24) continue;
        SC.addRock(w, x, z, 0.6 + r());
      }
      w.portals.push({ to: 'village', x: -46, z: 0, label: '返回新手村', obj: SC.addPortal(w, -46, 0, 0x38bdf8) });
    },
  },
};

/* ---------- 世界状态 ---------- */
const W3 = new SC.World3D(worldRoot);
W3.portals = [];
let currentArea = null;
let dialogOpen = null;
let panelOpen = false;
let started = false;
// 视角模式：'planet'（星球轨道视角） | 'local'（本地三维地图）
let mode = 'planet';
let planetYaw = 0, planetPitch = 1.1, planetDist = 2.2 * PLANET.R;
let trans = null;   // 镜头过渡 { t, dur, step, done }
let pl = null;            // 玩家实体（渲染 + 运动）
let mons = [];            // 妖兽
let projectiles = [];     // 火球
let vfx = [];             // 特效（伤害数字、冲击环）
let npcs = [];            // 可互动 NPC（场景内）
const keys = {};
const cam = { yaw: Math.PI, pitch: 0.36, dist: 7.5, look: new THREE.Vector3(), dragging: false, shake: 0, lastDragT: -9 };

/* ---------- NPC ---------- */
function spawnNpcFigure(x, z, o) {
  const fig = SC.makeSpriteHero();
  fig.body.material = fig.body.material.clone();
  fig.body.material.color.set(o.robe || 0xffffff);
  fig.group.position.set(x, SC.groundHeight(x, z), z);
  worldRoot.add(fig.group);
  const label = SC.makeLabel(o.name, { color: '#ffe9a8', size: 2.4 });
  label.position.set(x, 2.55, z);
  worldRoot.add(label);
  W3.addCollider(x, z, 0.5);
  if (o.interactive !== false && o.def) npcs.push({ def: o.def, x, z, group: fig.group });
  return fig;
}

/* ---------- 场景切换 ---------- */
function clearWorld() {
  worldRoot.traverse(obj => {
    if (obj.geometry) obj.geometry.dispose();
  });
  while (worldRoot.children.length) worldRoot.remove(worldRoot.children[0]);
  W3.colliders = [];
  W3.portals = [];
  npcs = [];
  mons = [];
  projectiles = [];
  vfx = [];
}

function enterScene(key) {
  const area = AREAS[key];
  if (!area) return;
  clearWorld();
  currentArea = key;
  setLocal();
  worldRoot.add(SC.makeGround(area.W, area.H, area.colors));
  worldRoot.add(SC.makeGrass(area.grass, area.W, area.H, 7 + key.length));
  area.build(W3);
  // 玩家放置到出生点
  if (!pl) pl = createPlayerEntity();
  pl.x = area.spawn[0]; pl.z = area.spawn[1];
  pl.rot = 0;
  worldRoot.add(pl.root);
  // 妖兽（练武场）
  const list = (SCENES[key] && SCENES[key].monsters) || [];
  const ring = [];
  for (let i = 0; i < 6 && list.length; i++) ring.push(list[i % list.length]);
  ring.forEach((id, i) => {
    const def = MONSTERS.find(m => m.id === id);
    if (!def) return;
    const a = (i / ring.length) * Math.PI * 2;
    spawnMonster(def, 6 + Math.cos(a) * 11, Math.sin(a) * 11);
  });
  // 场景名提示
  toast(`进入${area.name} · ${area.sub}`);
  $('hudScene').textContent = `${area.name} · ${area.sub}`;
}

/* ---------- 玩家实体 ---------- */
function createPlayerEntity() {
  const fig = SC.makeSpriteHero();
  const aura = SC.makeAura(0x7dd3fc, 0.95);
  fig.group.add(aura);
  const label = SC.makeLabel(P.name, { color: '#ffe9a8', size: 2.4 });
  label.position.set(0, 2.25, 0);
  fig.group.add(label);
  return {
    root: fig.group, body: fig.body, arms: fig.arms, aura,
    x: 0, z: 0, rot: 0, phase: 0, moving: 0,
    attack: null, attackCd: 0, castCd: 0, down: false,
  };
}

/* ---------- 妖兽 ---------- */
function spawnMonster(def, x, z) {
  const beast = SC.makeSpriteBeast(def);
  beast.group.position.set(x, SC.groundHeight(x, z), z);
  worldRoot.add(beast.group);
  const maxHp = Math.round(40 * def.hp * (1 + def.realm * 1.8) * (1 + def.stage * 0.12));
  const label = SC.makeLabel(def.name, { color: def.boss ? '#ffd27a' : '#e8f0ff', size: 2.0 });
  label.position.set(0, beast.height + 0.6, 0);
  const bar = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xe5484d }));
  bar.scale.set(1.4, 0.16, 1);
  bar.position.set(0, beast.height + 0.25, 0);
  const holder = new THREE.Group();
  holder.add(label); holder.add(bar);
  beast.group.add(holder);
  const m = {
    def, beast, root: beast.group, holder, bar, x, z,
    sx: x, sz: z, hp: maxHp, maxHp,
    state: 'idle', wa: Math.random() * 6.28, wT: 2 + Math.random() * 3,
    cd: 0, dead: false, respawn: 0, dying: 0, rot: 0,
  };
  mons.push(m);
  return m;
}

function reviveMonster(m) {
  m.dead = false; m.dying = 0; m.hp = m.maxHp;
  m.x = m.sx; m.z = m.sz; m.state = 'idle';
  m.root.visible = true;
}

/* ---------- 飘字与冲击环 ---------- */
function floatText(text, x, y, z, color) {
  const s = SC.makeDamageText(text, color);
  s.position.set(x, y, z);
  worldRoot.add(s);
  vfx.push({ kind: 'text', obj: s, t: 0, life: 0.9, y0: y });
}

function shockwave(x, z, radius, color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, SC.groundHeight(x, z) + 0.1, z);
  worldRoot.add(m);
  vfx.push({ kind: 'ring', obj: m, t: 0, life: 0.45, radius });
}

/* ---------- 玩家战斗 ---------- */
function playerForward() { return { x: Math.sin(pl.rot), z: Math.cos(pl.rot) }; }

// 自动转向最近的妖兽（攻击范围内），与主流动作游戏的“锁定朝向”一致
function faceNearestTarget(range) {
  let best = null, bd = range;
  for (const m of mons) {
    if (m.dead) continue;
    const d = Math.hypot(m.x - pl.x, m.z - pl.z);
    if (d < bd) { bd = d; best = m; }
  }
  if (best) pl.rot = Math.atan2(best.x - pl.x, best.z - pl.z);
}

function startAttack() {
  if (mode !== 'local' || pl.down || pl.attack || panelOpen || dialogOpen) return;
  faceNearestTarget(3.0);
  pl.attack = { t: 0, hit: false };
}

function resolveMeleeHits() {
  const f = playerForward();
  for (const m of mons) {
    if (m.dead) continue;
    const dx = m.x - pl.x, dz = m.z - pl.z, d = Math.hypot(dx, dz);
    if (d > 2.3 || d < 1e-3) continue;
    if ((dx * f.x + dz * f.z) / d < 0.25) continue;
    damageMonster(m, calcDamage(playerAttacker('金'), monsterDefender(m), '金'));
  }
}

function playerAttacker(el, mult = 1) {
  return { atk: P.atk * mult, el, realm: P.realm, stage: P.stage, isPlayer: true };
}

function monsterDefender(m) {
  return { atk: m.def.atk, def: m.def.atk * 6, el: m.def.el, realm: m.def.realm, stage: m.def.stage };
}

function damageMonster(m, res) {
  m.hp -= res.dmg;
  m.state = 'chase';
  shockwave(m.x, m.z, 0.8, 0xffe2a0);
  floatText(String(res.dmg) + (res.crit ? '!' : ''), m.x, m.beast.height + 0.4, m.z, res.crit ? '#ff7a59' : '#ffe9a8');
  m.bar.scale.x = 1.4 * clamp(m.hp / m.maxHp, 0, 1);
  if (m.hp <= 0) killMonster(m);
}

function killMonster(m) {
  m.dead = true; m.dying = 0.5; m.respawn = 25;
  P.kills = (P.kills || 0) + 1;
  gainExp(m.def.exp, '妖兽');
  const stones = Math.round(rand(m.def.stones[0], m.def.stones[1]));
  addStones(stones);
  for (const [id, p] of m.def.drops || []) if (Math.random() < p) addItem(id, 1);
  questProgress('kill', 1, m.def.id);
  toast(`击杀 ${m.def.name} · 灵石 +${stones}`);
}

function castFireball() {
  if (mode !== 'local' || pl.down || dialogOpen || panelOpen || pl.castCd > 0) return;
  if (P.mp < 8) { toast('灵力不足'); return; }
  P.mp -= 8; pl.castCd = 2.2;
  faceNearestTarget(12);
  const f = playerForward();
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff6a1a, emissiveIntensity: 3 }));
  orb.position.set(pl.x + f.x * 0.9, 1.4, pl.z + f.z * 0.9);
  worldRoot.add(orb);
  projectiles.push({ mesh: orb, x: orb.position.x, z: orb.position.z, dx: f.x, dz: f.z, life: 1.4 });
}

function explodeFireball(p) {
  shockwave(p.x, p.z, 2.6, 0xff8a3a);
  for (const m of mons) {
    if (m.dead) continue;
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (d > 2.6) continue;
    damageMonster(m, calcDamage(playerAttacker('火', 1.4), monsterDefender(m), '火'));
  }
  worldRoot.remove(p.mesh);
}

/* ---------- 玩家受击 ---------- */
function hurtPlayer(dmg) {
  if (pl.down) return;
  P.hp = Math.max(0, P.hp - dmg);
  cam.shake = Math.min(0.35, cam.shake + 0.12);
  floatText(String(dmg), pl.x, 2.4, pl.z, '#ff6b6b');
  if (P.hp <= 0) {
    pl.down = true;
    toast('你重伤濒死，被人救回！修为受损…');
    setTimeout(() => {
      P.hp = Math.max(1, Math.round(P.maxHp * 0.3));
      const a = AREAS.village;
      pl.x = a.spawn[0]; pl.z = a.spawn[1];
      pl.down = false;
      enterScene('village');
    }, 900);
  }
}

/* ---------- 妖兽 AI ---------- */
const AGGRO = 9, LEASH = 17, MELEE = 1.7;
function updateMonsters(dt) {
  for (const m of mons) {
    if (m.dead) {
      if (m.dying > 0) {
        m.dying -= dt;
        const k = clamp(m.dying / 0.5, 0, 1);
        m.root.scale.y = Math.max(0.05, k);
        if (m.dying <= 0) m.root.visible = false;
      } else {
        m.respawn -= dt;
        if (m.respawn <= 0) { m.root.scale.y = 1; reviveMonster(m); }
      }
      continue;
    }
    m.cd = Math.max(0, m.cd - dt);
    const dx = pl.x - m.x, dz = pl.z - m.z, d = Math.hypot(dx, dz);
    let mx = 0, mz = 0, speed = 0;
    if (m.state === 'idle') {
      m.wT -= dt;
      if (m.wT <= 0) { m.wa = Math.random() * Math.PI * 2; m.wT = 2 + Math.random() * 3; }
      if (Math.hypot(m.x - m.sx, m.z - m.sz) < 6) { mx = Math.cos(m.wa); mz = Math.sin(m.wa); speed = 1.1; }
      else { mx = m.sx - m.x; mz = m.sz - m.z; speed = 2; }
      if (d < AGGRO && !pl.down) m.state = 'chase';
    } else if (m.state === 'chase') {
      if (d > LEASH || pl.down) m.state = 'return';
      else if (d > MELEE) { mx = dx / d; mz = dz / d; speed = m.def.spd * 2.8; }
      else if (m.cd <= 0) {
        m.cd = 1.4;
        const dmg = Math.max(1, Math.round(m.def.atk * (5 + m.def.realm * 7) * (1 + m.def.stage * 0.08) - (P.def || 0) * 0.2));
        hurtPlayer(dmg);
        m.root.scale.setScalar(1.06); setTimeout(() => { if (!m.dead) m.root.scale.setScalar(1); }, 140);
      }
    } else if (m.state === 'return') {
      const rx = m.sx - m.x, rz = m.sz - m.z, rd = Math.hypot(rx, rz);
      if (rd < 0.6) m.state = 'idle';
      else { mx = rx / rd; mz = rz / rd; speed = m.def.spd * 3; }
    }
    const len = Math.hypot(mx, mz);
    if (len > 1e-4 && speed > 0) {
      m.x += (mx / len) * speed * dt; m.z += (mz / len) * speed * dt;
      m.rot = angleLerp(m.rot, Math.atan2(mx, mz), Math.min(1, dt * 8));
      m.root.rotation.y = m.rot;
    }
    m.x = clamp(m.x, -AREAS[currentArea].W / 2 + 2, AREAS[currentArea].W / 2 - 2);
    m.z = clamp(m.z, -AREAS[currentArea].H / 2 + 2, AREAS[currentArea].H / 2 - 2);
    m.root.position.set(m.x, SC.groundHeight(m.x, m.z), m.z);
    const t = performance.now() / 1000;
    m.beast.body.position.y = (m.beast.baseY || 0) + Math.sin(t * 3 + m.sx) * 0.03 * (m.state === 'chase' ? 2 : 1);
    m.bar.material.color.set(m.hp / m.maxHp < 0.3 ? 0xff5a5a : 0xe5484d);
    }
}

/* ---------- 玩家运动与输入 ---------- */
function nearestNpc() {
  let best = null, bd = 3.2;
  for (const n of npcs) {
    const d = Math.hypot(n.x - pl.x, n.z - pl.z);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
function nearestPortal() {
  let best = null, bd = 3.0;
  for (const p of W3.portals) {
    const d = Math.hypot(p.x - pl.x, p.z - pl.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function updatePlayer(dt) {
  if (pl.down) return;
  const yaw = cam.yaw;
  const f = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  const r = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const ix = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0);
  const iz = (keys['w'] ? 1 : 0) - (keys['s'] ? 1 : 0);
  let dx = r.x * ix + f.x * iz, dz = r.z * ix + f.z * iz;
  const len = Math.hypot(dx, dz);
  const busy = dialogOpen || panelOpen;
  if (len > 0 && !busy) {
    dx /= len; dz /= len;
    const speed = (keys['shift'] ? 8.5 : 5.2) * (pl.attack ? 0.4 : 1);
    pl.x += dx * speed * dt; pl.z += dz * speed * dt;
    pl.rot = angleLerp(pl.rot, Math.atan2(dx, dz), Math.min(1, dt * 12));
    pl.moving = Math.min(1, pl.moving + dt * 6);
  } else pl.moving = Math.max(0, pl.moving - dt * 6);
  // 碰撞推离
  for (const c of W3.colliders) {
    const cx = pl.x - c.x, cz = pl.z - c.z, cd = Math.hypot(cx, cz), min = c.r + 0.4;
    if (cd < min && cd > 1e-4) { pl.x += (cx / cd) * (min - cd); pl.z += (cz / cd) * (min - cd); }
  }
  for (const m of mons) {
    if (m.dead) continue;
    const mx = pl.x - m.x, mz = pl.z - m.z, md = Math.hypot(mx, mz), min = 0.9 * m.beast.scale;
    if (md < min && md > 1e-4) { pl.x += (mx / md) * (min - md) * 0.5; pl.z += (mz / md) * (min - md) * 0.5; }
  }
  const A = AREAS[currentArea];
  pl.x = clamp(pl.x, -A.W / 2 + 1.5, A.W / 2 - 1.5);
  pl.z = clamp(pl.z, -A.H / 2 + 1.5, A.H / 2 - 1.5);
  // 动画：步行摆臂、攻击挥剑
  pl.phase += dt * (4 + pl.moving * 5);
  const swing = Math.sin(pl.phase) * 0.7 * pl.moving;
  pl.arms.L.rotation.x = swing;
  pl.arms.R.rotation.x = pl.attack ? pl.attack.armX : -swing;
  pl.body.position.y = Math.abs(Math.sin(pl.phase)) * 0.035 * pl.moving + Math.sin(performance.now() / 900) * 0.01;
  pl.root.position.set(pl.x, SC.groundHeight(pl.x, pl.z), pl.z);
  pl.root.rotation.y = pl.rot;
  pl.aura.material.opacity = 0.35 + Math.sin(performance.now() / 300) * 0.15;
  if (pl.attack) {
    pl.attack.t += dt;
    const k = clamp(pl.attack.t / 0.42, 0, 1);
    // 挥剑：从上举到前劈
    pl.attack.armX = -1.9 + 3.2 * (1 - Math.pow(1 - k, 3));
    pl.body.rotation.x = -0.12 * Math.sin(k * Math.PI);
    if (!pl.attack.hit && pl.attack.t >= 0.16) { pl.attack.hit = true; resolveMeleeHits(); }
    if (pl.attack.t >= 0.42) { pl.attack = null; pl.body.rotation.x = 0; }
  }
  pl.attackCd = Math.max(0, pl.attackCd - dt);
  pl.castCd = Math.max(0, pl.castCd - dt);
  P.mp = Math.min(P.maxMp, P.mp + dt * 1.5);
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.x += p.dx * 16 * dt; p.z += p.dz * 16 * dt;
    p.mesh.position.set(p.x, 1.4 + Math.sin(p.life * 20) * 0.05, p.z);
    let hit = p.life <= 0;
    for (const m of mons) {
      if (!m.dead && Math.hypot(m.x - p.x, m.z - p.z) < 1.0) { hit = true; break; }
    }
    if (hit) { explodeFireball(p); projectiles.splice(i, 1); }
  }
}

function updateVfx(dt) {
  for (let i = vfx.length - 1; i >= 0; i--) {
    const v = vfx[i];
    v.t += dt;
    const k = clamp(v.t / v.life, 0, 1);
    if (v.kind === 'text') {
      v.obj.position.y = v.y0 + k * 1.1;
      v.obj.material.opacity = 1 - k;
    } else if (v.kind === 'ring') {
      const s = 1 + k * v.radius;
      v.obj.scale.set(s, s, 1);
      v.obj.material.opacity = 0.9 * (1 - k);
    }
    if (k >= 1) {
      worldRoot.remove(v.obj);
      if (v.obj.material) v.obj.material.dispose();
      if (v.obj.geometry) v.obj.geometry.dispose();
      vfx.splice(i, 1);
    }
  }
}

/* ---------- 摄像机与光照 ---------- */
function updateCamera(dt) {
  if (!cam.dragging && performance.now() / 1000 - cam.lastDragT > 1.2 && pl.moving > 0.2) {
    cam.yaw = angleLerp(cam.yaw, pl.rot + Math.PI, Math.min(1, dt * 1.6));
  }
  cam.look.set(pl.x, 1.6, pl.z);
  const off = new THREE.Vector3(
    Math.sin(cam.yaw) * Math.cos(cam.pitch),
    Math.sin(cam.pitch),
    Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist);
  camera.position.copy(cam.look).add(off);
  camera.position.y = Math.max(camera.position.y, SC.groundHeight(camera.position.x, camera.position.z) + 0.8);
  if (cam.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * cam.shake;
    camera.position.y += (Math.random() - 0.5) * cam.shake;
    cam.shake = Math.max(0, cam.shake - dt * 1.2);
  }
  camera.lookAt(cam.look);
  sky.position.copy(camera.position);
  // 太阳跟随玩家（阴影覆盖范围）
  sun.target.position.set(pl.x, 0, pl.z);
  sun.position.set(pl.x + SUN_DIR.x * 60, SUN_DIR.y * 60, pl.z + SUN_DIR.z * 60);
  embers.position.set(pl.x, 0, pl.z);
  const pos = embers.userData.seed;
  for (let i = 0; i < pos.length; i += 3) {
    pos[i + 1] += dt * 0.25;
    if (pos[i + 1] > 8) pos[i + 1] = 0;
  }
  embers.geometry.attributes.position.needsUpdate = true;
}

/* ---------- 交互 ---------- */
function interact() {
  if (mode !== 'local' || dialogOpen || panelOpen || pl.down) return;
  const portal = nearestPortal();
  if (portal) { enterScene(portal.to); return; }
  const n = nearestNpc();
  if (n) openDialog(n.def);
}

function openDialog(def) {
  dialogOpen = def;
  $('dlgName').textContent = def.name;
  $('dlgText').textContent = def.dialog;
  const box = $('dlgChoices');
  box.innerHTML = '';
  def.choices.forEach(ch => {
    const b = document.createElement('button');
    b.textContent = ch.t;
    b.onclick = () => applyChoice(ch.fx);
    box.appendChild(b);
  });
  $('dialog').style.display = 'block';
}

function closeDialog() {
  dialogOpen = null;
  $('dialog').style.display = 'none';
}

function applyChoice(fx) {
  if (fx === 'none') { closeDialog(); return; }
  if (fx === 'rest') {
    if (spendStones(10)) { P.hp = P.maxHp; P.mp = P.maxMp; toast('调息完毕，气血灵力已恢复'); }
    else toast('灵石不足（需 10 灵石）');
    closeDialog(); return;
  }
  if (fx.startsWith('accept_quest')) { toast(`任务已接取：${QUESTS[0].name}（击败 ${QUESTS[0].count} 只青狼）`); closeDialog(); return; }
  toast('此功能尚未移植到 3D 版，请使用 2D 版体验');
  closeDialog();
}

function togglePanel() {
  if (dialogOpen) return;
  panelOpen = !panelOpen;
  if (panelOpen) renderPanel();
  $('panel').style.display = panelOpen ? 'block' : 'none';
}

function renderPanel() {
  const rootName = P.root ? `${ROOT_QUALITY[P.root.qualityIdx].name}（${P.root.elements.join('、')}）` : '—';
  const fingerName = (P.finger && P.finger.name) || '—';
  const inv = Object.entries(P.inventory || {}).filter(([, n]) => n > 0)
    .map(([id, n]) => `<li>${(ITEMS[id] && ITEMS[id].name) || id} ×${n}</li>`).join('');
  $('panelBody').innerHTML = `
    <h3>${P.name} · ${P.origin || ''}</h3>
    <p>灵根：${rootName} ｜ 金手指：${fingerName}</p>
    <p>战力 ${P.cp} ｜ 攻击 ${Math.round(P.atk)} ｜ 防御 ${Math.round(P.def)} ｜ 速度 ${Math.round(P.spd)}</p>
    <p>境界：${REALMS[P.realm].name}${REALMS[P.realm].stages[P.stage]} ｜ 修为 ${P.exp} ｜ 击杀 ${P.kills || 0} ｜ 灵石 ${P.stones}</p>
    <p>业力 ${P.karma} ｜ 立场 ${P.stance > 0 ? '正道' : P.stance < 0 ? '魔道' : '中立'}（${P.stance}）</p>
    <h4>储物</h4><ul>${inv || '<li>空</li>'}</ul>`;
}

/* ---------- HUD ---------- */
let hudT = 0;
function updateHud(now) {
  if (now - hudT < 100) return;
  hudT = now;
  $('hudName').textContent = P.name;
  $('hudRealm').textContent = `${REALMS[P.realm].name}${REALMS[P.realm].stages[P.stage]}`;
  $('barHp').style.width = `${clamp(P.hp / P.maxHp, 0, 1) * 100}%`;
  $('barMp').style.width = `${clamp(P.mp / P.maxMp, 0, 1) * 100}%`;
  $('hpTxt').textContent = `${Math.round(P.hp)}/${P.maxHp}`;
  $('mpTxt').textContent = `${Math.round(P.mp)}/${P.maxMp}`;
  $('expTxt').textContent = `修为 ${P.exp}`;
  $('hudStones').textContent = `灵石 ${P.stones}`;
  const q = QUESTS.find(x => x.id === P.quests.active);
  const prog = q ? (P.quests.progress && P.quests.progress[q.id]) || 0 : 0;
  $('hudQuest').textContent = q ? `${q.act}：${q.name}（${Math.min(prog, q.count)}/${q.count}）` : '';
  if (mode === 'planet') {
    $('hudScene').textContent = '星球视角 · 以真实地球为蓝本的修仙大陆';
    $('hudQuest').textContent = '';
    $('skillbar').style.display = 'none';
    $('prompt').textContent = `按 G 降落至「${PLANET.LAND.name}」 · 拖动旋转 · 滚轮缩放`;
    $('prompt').style.display = 'block';
    return;
  }
  const n = nearestNpc(), p = nearestPortal();
  const tip = p ? `按 E 前往${p.label.replace('前往', '')}` : n ? `按 E 与${n.def.name}交谈` : '';
  $('prompt').textContent = tip;
  $('prompt').style.display = tip ? 'block' : 'none';
  const cd = pl.castCd;
  $('skill1').classList.toggle('cd', cd > 0);
  $('skill1cd').textContent = cd > 0 ? cd.toFixed(1) : '';
}

/* ---------- 输入 ---------- */
const ALLOWED = new Set(['w', 'a', 's', 'd', ' ', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (!started) return;
  if (ALLOWED.has(k)) e.preventDefault();
  if (e.repeat) return;
  keys[k] = true;
  if (k === 'j') startAttack();
  else if (k === '1') castFireball();
  else if (k === 'e') interact();
  else if (k === 'c') togglePanel();
  else if (k === 'g') descend();
  else if (k === 'r') ascend();
  else if (k === 'escape') {
    if (dialogOpen) closeDialog();
    else if (panelOpen) togglePanel();
  }
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

canvas.addEventListener('mousedown', e => { cam.dragging = true; cam.lastDragT = performance.now() / 1000; });
window.addEventListener('mouseup', () => { cam.dragging = false; });
window.addEventListener('mousemove', e => {
  if (!cam.dragging) return;
  if (mode === 'planet') {
    planetYaw -= e.movementX * 0.005;
    planetPitch = clamp(planetPitch + e.movementY * 0.004, 0.05, 1.5);
  } else {
    cam.yaw -= e.movementX * 0.0045;
    cam.pitch = clamp(cam.pitch + e.movementY * 0.0035, 0.08, 1.1);
  }
  cam.lastDragT = performance.now() / 1000;
});
canvas.addEventListener('wheel', e => {
  if (mode === 'planet') planetDist = clamp(planetDist * (1 + e.deltaY * 0.001), PLANET.landRadius * 1.01, 6e7);
  else cam.dist = clamp(cam.dist + e.deltaY * 0.006, 3, 14);
  e.preventDefault();
}, { passive: false });

/* ---------- 开始新游戏 ---------- */
function beginNewGame() {
  const origin = ORIGINS[Math.floor(Math.random() * ORIGINS.length)];
  const root = rollRoot();
  const finger = GOLDEN_FINGERS[Math.floor(Math.random() * GOLDEN_FINGERS.length)];
  P = newPlayer(randomName(), origin, root, finger);
  recalcAttrs(); P.hp = P.maxHp; P.mp = P.maxMp;
  started = true;
  $('start').style.display = 'none';
  enterPlanet();
}
$('btnStart').onclick = beginNewGame;
$('dlgClose').onclick = closeDialog;
$('panelClose').onclick = togglePanel;


/* ---------- 视角模式：星球 ⇄ 本地 ---------- */
const fadeEl = $('fade');
function fadeThen(fn) {
  fadeEl.style.opacity = '1';
  setTimeout(() => {
    fn();
    setTimeout(() => { fadeEl.style.opacity = '0'; }, 60);
  }, 380);
}
function setLocal() {
  mode = 'local';
  worldRoot.visible = true;
  PLANET.group.visible = false;
  sky.visible = true;
  scene.fog = localFog;
  camera.near = 0.1; camera.far = 900; camera.updateProjectionMatrix();
  $('skillbar').style.display = '';
}
function setPlanet() {
  mode = 'planet';
  worldRoot.visible = false;
  PLANET.group.visible = true;
  sky.visible = false;
  scene.fog = null;
  camera.near = 1000; camera.far = 4e8; camera.updateProjectionMatrix();
}
function orbitDir() {
  return new THREE.Vector3(Math.sin(planetYaw) * Math.cos(planetPitch), Math.sin(planetPitch), Math.cos(planetYaw) * Math.cos(planetPitch));
}
function enterPlanet() {
  setPlanet();
  trans = null;
  planetDist = 2.2 * PLANET.R;
  toast('已从星海俯瞰大地 · 按 G 降落至新手村');
}
// 过渡使用墙钟时间，不受帧率影响（低帧率设备也能按时完成降落/升空）
function startTrans(dur, step, done) { trans = { t0: performance.now(), dur: dur * 1000, step, done }; }
function stepTrans() {
  const k = Math.min(1, (performance.now() - trans.t0) / trans.dur);
  trans.step(k * k * (3 - 2 * k));
  if (k >= 1) { const d = trans.done; trans = null; if (d) d(); }
}
// 降落：沿星球表面法线方向下降到降落点（新手村），然后切换到三维本地地图
function descend() {
  if (mode !== 'planet' || trans) return;
  const center = PLANET.center.clone();
  const p0 = camera.position.clone();
  const dir0 = p0.clone().sub(center).normalize();
  const dist0 = p0.distanceTo(center);
  const up = new THREE.Vector3(0, 1, 0);
  const distT = PLANET.landRadius + 6;
  const look0 = center.clone();
  const origin = new THREE.Vector3(0, 0, 0);
  startTrans(4.2, e => {
    const dir = dir0.clone().lerp(up, e).normalize();
    const dist = dist0 + (distT - dist0) * Math.pow(e, 1.4);
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.lookAt(look0.clone().lerp(origin, e));
  }, () => {
    fadeThen(() => { enterScene('village'); toast(`降落于${PLANET.LAND.name}`); });
  });
}
// 升空：返回星球轨道视角（只在新手村可用）
function ascend() {
  if (mode !== 'local' || trans || dialogOpen || panelOpen) return;
  if (currentArea !== 'village') { toast('请先返回新手村再升空'); return; }
  fadeThen(() => {
    setPlanet();
    const center = PLANET.center.clone();
    const up = new THREE.Vector3(0, 1, 0);
    const distS = PLANET.landRadius + 6;
    const oDir = orbitDir();
    const distE = planetDist;
    camera.position.copy(center).addScaledVector(up, distS);
    startTrans(3.6, e => {
      const dir = up.clone().lerp(oDir, e).normalize();
      const dist = distS + (distE - distS) * Math.pow(e, 0.8);
      camera.position.copy(center).addScaledVector(dir, dist);
      camera.lookAt(center);
    }, null);
  });
}
function updatePlanetCamera(dt) {
  const center = PLANET.center;
  camera.position.copy(center).addScaledVector(orbitDir(), planetDist);
  camera.lookAt(center);
  // 太阳方向：从星球中心射向光照面
  sun.target.position.copy(center);
  sun.position.copy(center).addScaledVector(SUN_DIR, 1e6);
  PLANET.update(dt);
}

/* ---------- 主循环 ---------- */
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (started) {
    if (trans) stepTrans();
    else if (mode === 'planet') updatePlanetCamera(dt);
    else if (pl) {
      updatePlayer(dt);
      updateMonsters(dt);
      updateProjectiles(dt);
      updateVfx(dt);
      updateCamera(dt);
    }
    updateHud(now);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 供自动化测试与调试使用
window.__xiu3d = {
  get mode() { return mode; }, get trans() { return !!trans; }, descend, ascend,
  get P() { return P; }, get pl() { return pl; }, get mons() { return mons; },
  enterScene, keys, cam, camera, interact, castFireball, startAttack, beginNewGame, AREAS,
  get area() { return currentArea; }, renderer,
};

})();
