(function () {
'use strict';
/* ============================================================
   3D 版主程序：星球视角、降落、本地三维地图、动作战斗、任务与对话
   依赖（经典脚本，全局可见）：js/data.js、js/engine.js、
   vendor/three/three.js、js3d/scene3d.js、js3d/art.js、js3d/planet3d.js、js3d/rig.js
   ============================================================ */
const THREE = window.THREE;
const SC = window.SC;
const RIG = window.RIG;
const PLANET = window.PLANET;

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const angleLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const clonePose = p => {
  const o = {};
  for (const k in p) o[k] = Array.isArray(p[k]) ? p[k].slice() : p[k];
  return o;
};

/* ---------- 提示 ---------- */
window.toast = function toast(msg) {
  const box = $('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  while (box.children.length > 5) box.removeChild(box.firstChild);
  setTimeout(() => el.remove(), 2600);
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

/* ---------- 地震（由 js3d/geo.js 的断层模型驱动；仅云岚星有断层） ---------- */
let moonFault = GEO.createFault({ loadRate: 4e6 / 180, strength: 5e6, residual: 1e6, area: 1e8 });
const QUAKE_EPICENTRE = { x: 3000, z: 0 };
let quakeT = 0, quakeAmp = 0;
function updateQuakes(dt) {
  const r = GEO.stepFault(moonFault, dt);
  moonFault = r.fault;
  if (r.quake) {
    const d = pl ? Math.hypot(pl.x - QUAKE_EPICENTRE.x, pl.z - QUAKE_EPICENTRE.z) : 3000;
    quakeAmp = 0.15 * Math.max(0, r.quake.Mw - 4) * Math.exp(-d / 20000);
    quakeT = 2 + 0.5 * r.quake.Mw;
    toast(`地震 M${r.quake.Mw.toFixed(1)} · 震中距 ${(d / 1000).toFixed(1)} km`);
  }
  if (quakeT > 0) quakeT = Math.max(0, quakeT - dt);
}
function applyQuakeShake() {
  if (quakeT <= 0) return;
  const k = Math.min(1, quakeT) * quakeAmp;
  camera.position.x += (Math.random() - 0.5) * 2 * k;
  camera.position.y += (Math.random() - 0.5) * k;
}

/* ---------- 天气（由 js3d/weather.js 的因果模型驱动，仅本地场景可见） ---------- */
let weatherState = WEATHER.initialState(0, 0);
const FOG_BASE = { color: localFog.color.clone(), near: localFog.near, far: localFog.far };
const DUST = new THREE.Color(0xb8925c);
const rainGeo = new THREE.BufferGeometry();
const RAIN_N = 1400, RAIN_BOX = 30;
const rainPos = new Float32Array(RAIN_N * 3);
{
  const r = SC.rng(77);
  for (let i = 0; i < RAIN_N; i++) { rainPos[i * 3] = (r() - 0.5) * RAIN_BOX * 2; rainPos[i * 3 + 1] = r() * 25; rainPos[i * 3 + 2] = (r() - 0.5) * RAIN_BOX * 2; }
}
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainPts = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbfd6ea, size: 0.06, transparent: true, opacity: 0, depthWrite: false }));
rainPts.frustumCulled = false;
rainPts.visible = false;
scene.add(rainPts);
function updateWeather(dt) {
  const A = AREAS[currentArea];
  const sunElev = Math.sin(timeOfDay * Math.PI * 2 - Math.PI / 2);
  weatherState = WEATHER.step(weatherState, { sunElev, water: A && A.water !== undefined ? A.water : 0.5, altitude: 0 }, dt);
  // 降雨：雨滴围绕英雄下落
  const wet = clamp(weatherState.rain / 8, 0, 1);
  rainPts.visible = wet > 0.02;
  rainPts.material.opacity = 0.7 * wet;
  if (pl) rainPts.position.set(pl.x, 0, pl.z);
  if (rainPts.visible) {
    for (let i = 0; i < RAIN_N; i++) {
      rainPos[i * 3 + 1] -= dt * 14;
      if (rainPos[i * 3 + 1] < 0) rainPos[i * 3 + 1] += 25;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  // 沙尘暴：雾气变为尘黄色并收紧能见度
  if (weatherState.sandstorm) { localFog.color.copy(DUST); localFog.near = 8; localFog.far = 60; }
  else { localFog.color.copy(FOG_BASE.color); localFog.near = FOG_BASE.near; localFog.far = FOG_BASE.far; }
  // 雷暴：天空闪光（短促脉冲）
  if (weatherState.thunder) {
    const flash = Math.pow(Math.max(0, Math.sin(now_s() * 7.3)), 14);
    hemi.intensity += 1.2 * flash;
  }
}
function now_s() { return performance.now() / 1000; }

/* ---------- 昼夜循环（仅本地场景）：太阳高度由时间决定，影响光照与天空 ---------- */
const BASE_SUN_DIR = SUN_DIR.clone();
const BASE_SUN_INTENSITY = sun.intensity, BASE_HEMI_INTENSITY = hemi.intensity;
const DAY_SECONDS = 600;              // 游戏内一昼夜的真实秒数
let timeOfDay = 0.3;                  // 0 = 午夜，0.5 = 正午
let sunIsLocal = false;
function applySunForTime() {
  const a = timeOfDay * Math.PI * 2 - Math.PI / 2;   // 0→-90°(午夜)，0.5→+90°(正午)
  const elev = Math.sin(a);
  const horiz = Math.cos(a);
  SUN_DIR.set(0.55 * horiz, elev, 0.36 * horiz).normalize();
  sun.intensity = BASE_SUN_INTENSITY * clamp(elev * 4, 0, 1);
  hemi.intensity = BASE_HEMI_INTENSITY * (0.25 + 0.75 * clamp(0.5 + elev, 0, 1));
  sky.material.uniforms.sunDir.value.copy(SUN_DIR);
  sunIsLocal = true;
}
function restoreBaseSun() {
  if (!sunIsLocal) return;
  SUN_DIR.copy(BASE_SUN_DIR);
  sun.intensity = BASE_SUN_INTENSITY;
  hemi.intensity = BASE_HEMI_INTENSITY;
  sky.material.uniforms.sunDir.value.copy(SUN_DIR);
  sunIsLocal = false;
}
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

/* ---------- 视角模式：星球 ⇄ 本地 ---------- */
let mode = 'planet';                          // 'planet' | 'local'
let planetYaw = 0, planetPitch = 1.1, planetDist = 2.2 * PLANET.R;
let trans = null;                             // 镜头过渡 { t0, dur, step, done }
// 太空航行状态：牛顿力学（无阻力），地球与云岚星各自提供引力，表面为硬碰撞
const SPACE = { active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0.25, dist: 42, warp: false };
const MOON = { name: '云岚星', R: 2.5e6, dist: 3.0e7, g: 1.6, group: null, center: new THREE.Vector3(), announced: false };
const THRUST = 60, V_MAX = 3000, WARP = 40, EARTH_ATMO = 3e5;
const fadeEl = $('fade');
function fadeThen(fn) {
  fadeEl.style.opacity = '1';
  setTimeout(() => { fn(); setTimeout(() => { fadeEl.style.opacity = '0'; }, 60); }, 380);
}
function setLocal() {
  mode = 'local';
  SPACE.active = false;
  if (MOON.group) MOON.group.visible = false;
  if (pl) pl.root.visible = true;
  worldRoot.visible = true;
  PLANET.group.visible = false;
  sky.visible = true;
  scene.fog = localFog;
  camera.near = 0.1; camera.far = 900; camera.updateProjectionMatrix();
  $('skillbar').style.display = '';
}
function setPlanet() {
  mode = 'planet';
  SPACE.active = false;
  if (pl) pl.root.visible = false;
  worldRoot.visible = false;
  PLANET.group.visible = true;
  sky.visible = false;
  scene.fog = null;
  camera.near = 1000; camera.far = 4e8; camera.updateProjectionMatrix();
}
function ensureMoon() {
  if (MOON.group) return;
  const geo = new THREE.SphereGeometry(MOON.R, 192, 128);   // 共享顶点，法线平滑
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const rnd = SC.rng(4242);
  const craters = [];
  for (let i = 0; i < 70; i++) {
    const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
    craters.push({ v, r: 0.05 + rnd() * 0.22, depth: 0.02 + rnd() * 0.03 });
  }
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.copy(v).normalize();
    let h = 0.012 * Math.sin(n.x * 3.1 + n.y * 1.7) * Math.cos(n.z * 2.3 - n.x * 0.9) + 0.006 * Math.sin(n.y * 9 + n.z * 5) + 0.003 * Math.sin(n.x * 23 + n.z * 17);
    for (const c of craters) {
      const d2 = n.distanceToSquared(c.v), rr = c.r * c.r * 4;
      if (d2 < rr) { const t = d2 / rr; h -= c.depth * (1 - t) * (1 - t); }
    }
    v.copy(n).multiplyScalar(MOON.R * (1 + h));
    pos.setXYZ(i, v.x, v.y, v.z);
    const sh = clamp(0.5 + h * 8, 0.3, 0.9);
    col[i * 3] = sh * 0.8; col[i * 3 + 1] = sh * 0.84; col[i * 3 + 2] = sh * 0.9;
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 })));
  MOON.group = g;
  g.position.copy(PLANET.center).add(new THREE.Vector3(MOON.dist, 0, 0));
  MOON.center = g.position;
  g.visible = false;
  scene.add(g);
}
function setSpace() {
  mode = 'space';
  SPACE.active = true;
  worldRoot.visible = false;
  PLANET.group.visible = true;
  ensureMoon();
  MOON.group.visible = true;
  sky.visible = false;
  scene.fog = null;
  camera.near = 0.5; camera.far = 4e8; camera.updateProjectionMatrix();
  $('skillbar').style.display = 'none';
  if (pl) { scene.add(pl.root); pl.root.visible = true; pl.prone = false; pl.flying = false; pl.lock = null; }
}
function launchSpace() {
  if (mode !== 'planet' || trans) return;
  if (!pl) pl = createPlayerEntity();
  fadeThen(() => {
    setSpace();
    const dir = orbitDir();
    SPACE.pos.copy(PLANET.center).addScaledVector(dir, PLANET.landRadius + 2000);
    SPACE.vel.set(0, 0, 0);
    SPACE.yaw = planetYaw; SPACE.pitch = 0.25; SPACE.dist = 42; SPACE.warp = false;
    MOON.announced = false;
    toast('升空 · WASD 航行 · 空格 / Ctrl 升降 · Shift 加速 · X 制动 · T 曲速 · G 返回星球');
  });
}
function landOnMoon() {
  if (SPACE.vel.length() > 80) { toast('速度过快，无法着陆（需低于 80 m/s，可按 X 制动）'); return; }
  MOON.landDir = SPACE.pos.clone().sub(MOON.center).normalize();
  fadeThen(() => { enterScene('moon'); toast('着陆云岚星 · 荒原 · 按 R 升空'); });
}
function liftoffFromMoon() {
  fadeThen(() => {
    const dir = (MOON.landDir || new THREE.Vector3(1, 0, 0)).clone();
    setSpace();
    SPACE.pos.copy(MOON.center).addScaledVector(dir, MOON.R + 800);
    SPACE.vel.copy(dir).multiplyScalar(30);
    SPACE.pitch = 0.25;
    toast('离开云岚星 · 返回太空');
  });
}
function returnFromSpace() {
  if (mode !== 'space' || trans) return;
  if (MOON.group && SPACE.pos.distanceTo(MOON.center) - MOON.R < 5000) { landOnMoon(); return; }
  const d = SPACE.pos.distanceTo(PLANET.center) - PLANET.R;
  if (d > EARTH_ATMO) { toast('距离地表过远，需进入大气层（约 300 公里内）才能返回'); return; }
  fadeThen(() => { enterPlanet(); });
}
function toggleWarp() {
  if (mode !== 'space') return;
  SPACE.warp = !SPACE.warp;
  toast(SPACE.warp ? '曲速航行开启（40 倍）' : '曲速航行关闭');
}
function spaceViewDir() {
  return new THREE.Vector3(Math.sin(SPACE.yaw) * Math.cos(SPACE.pitch), Math.sin(SPACE.pitch), Math.cos(SPACE.yaw) * Math.cos(SPACE.pitch));
}
const _g = new THREE.Vector3(), _d = new THREE.Vector3();
function gravityAt(p, out) {
  out.set(0, 0, 0);
  const bodies = [[PLANET.center, PLANET.R, 9.81], [MOON.center, MOON.R, MOON.g]];
  for (const [c, R, g0] of bodies) {
    _d.copy(c).sub(p);
    const r = _d.length();
    if (r < 1) continue;
    const GM = g0 * R * R;
    out.addScaledVector(_d, GM / (r * r * r));
  }
  return out;
}
function collideBody(p, v, c, R) {
  _d.copy(p).sub(c);
  const r = _d.length(), minR = R + 30;
  if (r >= minR) return;
  _d.divideScalar(r || 1);
  p.copy(c).addScaledVector(_d, minR);
  const vn = v.dot(_d);
  if (vn < 0) v.addScaledVector(_d, -vn);   // 去掉朝向星体的速度分量，不反弹
}
function updateSpace(dtRaw) {
  if (!SPACE.active) return;
  const ts = SPACE.warp ? WARP : 1;
  const total = dtRaw * ts;
  const steps = Math.max(1, Math.ceil(total / 0.05));
  const h = total / steps;
  const fwd = spaceViewDir().negate();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  const up = SPACE.pos.clone().sub(PLANET.center).normalize();
  const boost = keys['shift'] ? 4 : 1;
  const a = new THREE.Vector3();
  if (keys['w']) a.addScaledVector(fwd, 1);
  if (keys['s']) a.addScaledVector(fwd, -1);
  if (keys['d']) a.addScaledVector(right, 1);
  if (keys['a']) a.addScaledVector(right, -1);
  if (keys[' ']) a.addScaledVector(up, 1);
  if (keys['control']) a.addScaledVector(up, -1);
  if (a.lengthSq() > 0) a.normalize().multiplyScalar(THRUST * boost);
  const brake = keys['x'] ? Math.exp(-1.6 * h) : 1;
  const g = new THREE.Vector3();
  for (let i = 0; i < steps; i++) {
    gravityAt(SPACE.pos, g);
    SPACE.vel.addScaledVector(a, h).addScaledVector(g, h);
    SPACE.vel.multiplyScalar(brake);
    const sp = SPACE.vel.length();
    if (sp > V_MAX) SPACE.vel.multiplyScalar(V_MAX / sp);
    SPACE.pos.addScaledVector(SPACE.vel, h);
    collideBody(SPACE.pos, SPACE.vel, PLANET.center, PLANET.R);
    collideBody(SPACE.pos, SPACE.vel, MOON.center, MOON.R);
  }
  const dMoon = SPACE.pos.distanceTo(MOON.center) - MOON.R;
  if (!MOON.announced && dMoon < MOON.R * 1.5) { MOON.announced = true; toast(`抵达${MOON.name} · 地表尚未开放（即将推出）`); }
  // 渲染：英雄作为飞剑侠，镜头在其后方
  if (pl) {
    pl.root.position.copy(SPACE.pos);
    pl.root.rotation.set(0, Math.atan2(fwd.x, fwd.z), 0);
    const p = clonePose(RIG.IDLE);
    Object.assign(p, { bob: -0.1, lean: 0.55, legR: -0.5, shinR: 0.3, legL: -0.3, shinL: 0.4, armR: [-0.35, 0, 0.5], foreR: -0.15, armL: [-0.6, 0, -0.5], foreL: -0.9 });
    RIG.applyPose(pl.rig, p);
  }
  const vd = spaceViewDir();
  camera.position.copy(SPACE.pos).addScaledVector(vd, SPACE.dist);
  camera.lookAt(SPACE.pos);
  sun.target.position.copy(PLANET.center);
  sun.position.copy(PLANET.center).addScaledVector(SUN_DIR, 1e6);
  PLANET.update(dtRaw);
  MOON.group.rotation.y = timeOfDay * Math.PI * 2;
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
function startTrans(dur, step, done) { trans = { t0: performance.now(), dur: dur * 1000, step, done }; }
function stepTrans() {
  const k = Math.min(1, (performance.now() - trans.t0) / trans.dur);
  trans.step(k * k * (3 - 2 * k));
  if (k >= 1) { const d = trans.done; trans = null; if (d) d(); }
}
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
function ascend() {
  if (mode !== 'local' || trans || dialogOpen || panelOpen) return;
  if (currentArea === 'moon') { liftoffFromMoon(); return; }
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
  sun.target.position.copy(center);
  sun.position.copy(center).addScaledVector(SUN_DIR, 1e6);
  PLANET.update(dt);
}

/* ---------- 区域 ---------- */
// 云岚星地表：陨石坑（碗状坑底 + 环形坑壁）叠加缓坡起伏，单位米
function makeMoonHeight() {
  // 云岚星：陨石坑由每个 25 m 格子的哈希决定（无需全局列表，可延伸到任意大小）
  // + 起伏 + 球面下垂（真实半径 MOON.R，凸起星球表面）
  const CELL = 25;
  const hash = (ix, iz, salt) => {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(salt, 2147483629);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  // 每格约 0.45 个陨石坑；半径最大 15 m < 格宽，因此只需检查相邻 3×3 格
  const craterIn = (gx, gz, x, z) => {
    if (hash(gx, gz, 1) >= 0.45) return 0;
    const cx = (gx + hash(gx, gz, 2)) * CELL, cz = (gz + hash(gx, gz, 3)) * CELL;
    const R = 3 + hash(gx, gz, 4) * 12, depth = 0.6 + hash(gx, gz, 5) * 1.8;
    const d = Math.hypot(x - cx, z - cz) / R;
    if (d < 1) return -depth * (1 - d * d);
    if (d < 1.25) return depth * 0.22 * (1 - (d - 1) / 0.25);
    return 0;
  };
  return (x, z) => {
    let h = 0.5 * Math.sin(0.09 * x + 1.3) * Math.cos(0.07 * z) + 0.3 * Math.sin(0.21 * x - 0.17 * z) + 0.2 * Math.sin(0.45 * z + 0.7 * x);
    const gx0 = Math.floor(x / CELL), gz0 = Math.floor(z / CELL);
    for (let gx = gx0 - 1; gx <= gx0 + 1; gx++) for (let gz = gz0 - 1; gz <= gz0 + 1; gz++) h += craterIn(gx, gz, x, z);
    // 球面下垂：离出发点越远，地面按 x²+z² / 2R 下降（凸面星球）
    h -= (x * x + z * z) / (2 * MOON.R);
    return h;
  };
}
// 流式地形：云岚星大地图分块加载，只保留英雄附近的块
const CHUNK = { size: 50, seg: 12, radius: 4 };
let chunkMap = new Map();          // "i,j" -> { i, j, mesh }
function streamChunks() {
  const A = AREAS[currentArea];
  if (!A || !A.chunked || !pl) return;
  const nx = Math.ceil(A.W / CHUNK.size), nz = Math.ceil(A.H / CHUNK.size);
  const ci = clamp(Math.floor((pl.x + A.W / 2) / CHUNK.size), 0, nx - 1);
  const cj = clamp(Math.floor((pl.z + A.H / 2) / CHUNK.size), 0, nz - 1);
  const R = CHUNK.radius;
  for (let i = Math.max(0, ci - R); i <= Math.min(nx - 1, ci + R); i++) {
    for (let j = Math.max(0, cj - R); j <= Math.min(nz - 1, cj + R); j++) {
      const key = i + ',' + j;
      if (chunkMap.has(key)) continue;
      const x0 = -A.W / 2 + i * CHUNK.size, z0 = -A.H / 2 + j * CHUNK.size;
      const mesh = SC.makeGroundChunk(x0, z0, CHUNK.size, CHUNK.seg, A.colors);
      worldRoot.add(mesh);
      // 本块的岩石：由块坐标决定的确定性随机，离开视野后随块卸载
      const group = new THREE.Group();
      const before = W3.colliders.length;
      const proxy = { root: group, addCollider: (...args) => W3.addCollider(...args) };
      if (A.rocksPerChunk) {
        const r = SC.rng(i * 7919 + j * 104729 + 1000);
        const n = Math.floor(r() * (2 * A.rocksPerChunk + 1));   // 均值为 rocksPerChunk
        for (let k = 0; k < n; k++) {
          const x = x0 + r() * CHUNK.size, z = z0 + r() * CHUNK.size;
          if (Math.hypot(x, z) < 12) continue;
          SC.addRock(proxy, x, z, 0.8 + r() * 1.6, (i * 131 + j) * 16 + k + 300);
        }
      }
      worldRoot.add(group);
      chunkMap.set(key, { i, j, mesh, group, colliders: W3.colliders.slice(before) });
    }
  }
  for (const [key, c] of chunkMap) {
    if (Math.abs(c.i - ci) > R + 1 || Math.abs(c.j - cj) > R + 1) {
      worldRoot.remove(c.mesh);
      c.mesh.geometry.dispose();
      worldRoot.remove(c.group);
      c.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      const gone = new Set(c.colliders);
      W3.colliders = W3.colliders.filter(o => !gone.has(o));
      chunkMap.delete(key);
    }
  }
}
const AREAS = {
  moon: {
    name: '云岚星', sub: '荒原 · 陨石坑地带',
    chunked: true,
    water: 0,            // 无水：不降雨，干燥地表在风大时起沙尘
    monsters: ['wolf', 'boar', 'snake'],
    W: 20000, H: 20000, spawn: [0, 0],
    colors: { grassA: 0x7d8790, grassB: 0x9aa3aa, road: 0x6d737a, plaza: 0x8c949c },
    grass: 0,
    height: makeMoonHeight(),
    rocksPerChunk: 1,   // 每块平均岩石数（流式加载）
    build() {},
  },
  village: {
    name: '新手村', sub: '出生地 · 此处安全',
    W: 140, H: 100, spawn: [0, 14],
    colors: { grassA: 0x3f6b34, grassB: 0x6f8f3e, road: 0x8a7450, plaza: 0xb7a07a },
    grass: 2600,
    build(w) {
      [[9, 9], [-9, 9], [9, -9], [-9, -9]].forEach(([x, z]) => SC.addLantern(w, x, z));
      [
        [-22, -12, { w: 6, d: 5, h: 3.2, wall: 0xd9c9a3, roof: 0x3b4a5e, rot: 0.3 }],
        [-26, 10, { w: 7, d: 5.5, h: 3.4, wall: 0xc9b58f, roof: 0x5a2f2a, rot: -0.2 }],
        [22, -14, { w: 6, d: 6, h: 3.0, wall: 0xdccbaa, roof: 0x2e4a3c, rot: 2.6 }],
        [26, 8, { w: 6.5, d: 5, h: 3.6, wall: 0xbfae88, roof: 0x3b4a5e, rot: 2.9 }],
        [-6, -30, { w: 5, d: 5, h: 3.0, wall: 0xd6c4a0, roof: 0x5a2f2a, rot: 3.1 }],
        [10, -31, { w: 6, d: 5, h: 3.2, wall: 0xcfbb94, roof: 0x2e4a3c, rot: -2.9 }],
      ].forEach(([x, z, o]) => SC.addHouse(w, x, z, o));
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
      [
        { x: 3, z: -6, robe: 0x8b5e3c, work: { x: 9, z: -6 } }, { x: -3, z: 8, robe: 0x3c7a5e, work: { x: -9, z: 8 } }, { x: 12, z: 3, robe: 0x7a3c5e, work: { x: 12, z: 9 } },
      ].forEach(v => spawnVillager(v.x, v.z, v.robe, '村民', v.work));
      const chief = NPCS.find(n => n.id === 'village_chief');
      if (chief) spawnNpcFigure(-7, 5, { robe: 0x2f6b3a, name: chief.name, def: chief });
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
let pl = null;
let mons = [];
let projectiles = [];
let vfx = [];
let npcs = [];
let hitstop = 0;
const keys = {};
const cam = { yaw: Math.PI, pitch: 0.34, dist: 7.5, look: new THREE.Vector3(), dragging: false, shake: 0, lastDragT: -9 };
let press = null;

/* ---------- NPC（人形以参考图配色的精灵呈现） ---------- */
function spawnNpcFigure(x, z, o) {
  const fig = SC.makeSpriteHero();
  fig.body.material = fig.body.material.clone();
  fig.body.material.color.set(o.robe || 0xffffff);
  fig.group.position.set(x, SC.groundHeight(x, z), z);
  worldRoot.add(fig.group);
  const label = SC.makeLabel(o.name, { color: '#ffe9a8', size: 2.4 });
  label.position.set(x, 2.5, z);
  worldRoot.add(label);
  W3.addCollider(x, z, 0.5);
  if (o.interactive !== false && o.def) npcs.push({ def: o.def, x, z, group: fig.group });
  return fig;
}

/* ---------- 村民作息（js3d/npc.js 效用决策）：白天去工作地，夜里回家睡觉，遇妖兽则躲避 ---------- */
let villagers = [];
function spawnVillager(x, z, robe, name, work) {
  const fig = SC.makeSpriteHero();
  fig.body.material = fig.body.material.clone();
  fig.body.material.color.set(robe);
  fig.group.position.set(x, SC.groundHeight(x, z), z);
  worldRoot.add(fig.group);
  const label = SC.makeLabel(name, { color: '#ffe9a8', size: 2.4 });
  label.position.set(x, 2.5, z);
  worldRoot.add(label);
  const col = { x, z, r: 0.5, h: 0, rect: null };   // 碰撞体随村民移动
  W3.colliders.push(col);
  villagers.push({ home: { x, z }, work, x, z, group: fig.group, label, col, action: 'idle' });
}
function updateVillagers(dt) {
  const sunElev = Math.sin(timeOfDay * Math.PI * 2 - Math.PI / 2);
  for (const v of villagers) {
    let predator = null, pd = Infinity;
    for (const m of mons) {
      if (m.dead) continue;
      const dd = Math.hypot(m.x - v.x, m.z - v.z);
      if (dd < pd) { pd = dd; predator = m; }
    }
    const act = NPCAI.chooseVillagerAction({
      sunElev,
      atHome: Math.hypot(v.x - v.home.x, v.z - v.home.z) < 0.8,
      atWork: Math.hypot(v.x - v.work.x, v.z - v.work.z) < 0.8,
      predatorNear: !!predator && pd < 6,
    });
    v.action = act;
    let tx = v.x, tz = v.z, sp = 0;
    if (act === 'walk_home') { tx = v.home.x; tz = v.home.z; sp = 1.4; }
    else if (act === 'walk_work') { tx = v.work.x; tz = v.work.z; sp = 1.4; }
    else if (act === 'flee' && predator) { tx = v.x + (v.x - predator.x); tz = v.z + (v.z - predator.z); sp = 3; }
    const dx = tx - v.x, dz = tz - v.z, L = Math.hypot(dx, dz);
    if (L > 0.05 && sp > 0) { const st = Math.min(L, sp * dt); v.x += (dx / L) * st; v.z += (dz / L) * st; }
    v.group.position.set(v.x, SC.groundHeight(v.x, v.z), v.z);
    v.label.position.set(v.x, 2.5, v.z);
    v.col.x = v.x; v.col.z = v.z;
  }
}

/* ---------- 场景切换 ---------- */
function clearWorld() {
  villagers = [];
  worldRoot.traverse(obj => { if (obj.geometry) obj.geometry.dispose(); });
  while (worldRoot.children.length) worldRoot.remove(worldRoot.children[0]);
  chunkMap = new Map();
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
  SC.setHeightOverride(area.height || null);
  if (!area.chunked) worldRoot.add(SC.makeGround(area.W, area.H, area.colors));
  if (area.grass) worldRoot.add(SC.makeGrass(area.grass, area.W, area.H, 7 + key.length));
  area.build(W3);
  if (!pl) pl = createPlayerEntity();
  pl.x = area.spawn[0]; pl.z = area.spawn[1];
  streamChunks();
  pl.vx = 0; pl.vz = 0; pl.rot = 0;
  pl.action = null; pl.dodge = null; pl.lock = null; pl.buffered = false;
  pl.y = 0; pl.vy = 0; pl.crouch = false; pl.held = null; pl.holdT = 0; pl.skipRelease = false; pl.throwT = 0;
  loose = [];
  worldRoot.add(pl.root);
  spawnLooseFor(key);
  cam.look.set(pl.x, 1.5, pl.z);
  const list = area.monsters || (SCENES[key] && SCENES[key].monsters) || [];
  const ring = [];
  for (let i = 0; i < 6 && list.length; i++) ring.push(list[i % list.length]);
  ring.forEach((id, i) => {
    const def = MONSTERS.find(m => m.id === id);
    if (!def) return;
    const a = (i / ring.length) * Math.PI * 2;
    spawnMonster(def, 6 + Math.cos(a) * 11, Math.sin(a) * 11);
  });
  toast(`进入${area.name} · ${area.sub}`);
  $('hudScene').textContent = `${area.name} · ${area.sub}`;
}

/* ---------- 玩家实体 ---------- */
function createPlayerEntity() {
  const rig = RIG.buildHero();
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';   // 先后仰（本地），再转向
  root.add(rig.root);
  const aura = SC.makeAura(0x7dd3fc, 0.95);
  root.add(aura);
  const label = SC.makeLabel(P.name, { color: '#ffe9a8', size: 2.4 });
  label.position.set(0, 2.25, 0);
  root.add(label);
  return {
    root, rig, aura,
    x: 0, z: 0, rot: 0, vx: 0, vz: 0, speed: 0, phase: 0, moving: 0,
    action: null, combo: 0, comboT: 0, buffered: false,
    dodge: null, dodgeCd: 0, iframes: 0, hurtT: 0, castCd: 0,
    down: false, lock: null,
    y: 0, vy: 0, crouch: false, held: null, holdT: 0, skipRelease: false, punchSide: 1, throwT: 0,
    prone: false, proneK: 0, shakeT: 0, flying: false, mantle: null,
    pose: clonePose(RIG.IDLE),
  };
}

/* ---------- 连击定义（三段：斩、反手斩、终结劈砍） ---------- */
const COMBOS = [
  { dur: 0.5, active: [0.16, 0.28], range: 2.7, arc: 120, mult: 1.0, kb: 2.2, stun: 0.3, lunge: 1.6, keys: [
    [0, { armR: [-1.5, 0, 0.7], foreR: -0.5, lean: -0.05, spine: -0.05 }],
    [0.4, { armR: [-0.9, 0, -0.2], foreR: -0.8, lean: 0.15, spine: 0.15 }],
    [0.56, { armR: [0.4, 0.2, -1.3], foreR: -0.2, lean: 0.25, spine: 0.2 }],
    [1, { armR: [0.1, 0, -0.8], foreR: -0.3, lean: 0, spine: 0.02 }]] },
  { dur: 0.46, active: [0.14, 0.26], range: 2.8, arc: 130, mult: 1.1, kb: 2.6, stun: 0.32, lunge: 1.4, keys: [
    [0, { armR: [0.3, 0, -1.2], foreR: -0.4, lean: 0.05 }],
    [0.4, { armR: [-0.3, -0.4, 0.9], foreR: -0.6, lean: -0.1 }],
    [0.6, { armR: [-0.5, 0.5, 1.4], foreR: -0.2, lean: -0.12 }],
    [1, { armR: [-0.25, 0, 0.5], foreR: -0.4, lean: 0 }]] },
  { dur: 0.72, active: [0.3, 0.4], range: 3.1, arc: 90, mult: 1.8, kb: 4.8, stun: 0.6, lunge: 3.0, keys: [
    [0, { armR: [-2.9, 0, 0], foreR: -0.3, lean: -0.12 }],
    [0.45, { armR: [-2.9, 0, 0], foreR: -0.3, lean: -0.12 }],
    [0.62, { armR: [1.1, 0, 0], foreR: -0.1, lean: 0.35, spine: 0.3 }],
    [1, { armR: [0.2, 0, 0], foreR: -0.4, lean: 0 }]] },
];

function sampleKeys(keysArr, k) {
  let i = 0;
  while (i < keysArr.length - 2 && k > keysArr[i + 1][0]) i++;
  const [t0, a] = keysArr[i], [t1, b] = keysArr[i + 1];
  const f = t1 > t0 ? clamp((k - t0) / (t1 - t0), 0, 1) : 1;
  const s = f * f * (3 - 2 * f);
  const out = {};
  for (const key of Object.keys(a)) {
    const va = a[key], vb = b[key];
    if (vb === undefined) { out[key] = va; continue; }
    out[key] = Array.isArray(va) ? va.map((x, j) => x + (vb[j] - x) * s) : va + (vb - va) * s;
  }
  return out;
}

/* ---------- 输入（相对镜头的移动方向） ---------- */
function inputDir() {
  const yaw = cam.yaw;
  const f = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  const r = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const ix = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0);
  const iz = (keys['w'] ? 1 : 0) - (keys['s'] ? 1 : 0);
  let dx = r.x * ix + f.x * iz, dz = r.z * ix + f.z * iz;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return { x: 0, z: 0, mag: 0 };
  return { x: dx / len, z: dz / len, mag: Math.min(1, len) };
}
function fwd() { return { x: Math.sin(pl.rot), z: Math.cos(pl.rot) }; }

/* ---------- 特效 ---------- */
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
function spark(x, y, z, color) {
  const n = 12, pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel.push([rand(-1, 1) * 3.2, rand(0.6, 1.6) * 2.6, rand(-1, 1) * 3.2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.14, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
  worldRoot.add(m);
  vfx.push({ kind: 'spark', obj: m, t: 0, life: 0.35, vel, pos });
}
function swingTrail(c) {
  const arc = c.arc * Math.PI / 180;
  const geo = new THREE.RingGeometry(c.range * 0.55, c.range, 28, 1, -arc / 2, arc);
  geo.rotateX(-Math.PI / 2);
  const f = fwd();
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xbff7ff, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.rotation.y = Math.atan2(-f.z, f.x);
  m.position.set(pl.x, 1.1, pl.z);
  worldRoot.add(m);
  vfx.push({ kind: 'fade', obj: m, t: 0, life: 0.2 });
}

/* ---------- 妖兽 ---------- */
function spawnMonster(def, x, z) {
  const beast = SC.makeSpriteBeast(def);
  beast.body.material = beast.body.material.clone();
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
  const tell = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
  tell.rotation.x = -Math.PI / 2; tell.position.y = 0.04; tell.visible = false;
  beast.group.add(tell);
  const m = {
    def, beast, root: beast.group, holder, bar, tell, x, z, sx: x, sz: z,
    hp: maxHp, maxHp, radius: 0.9 * beast.scale, state: 'idle', energy: 1,
    wa: Math.random() * 6.28, wT: 2 + Math.random() * 3, timer: 0, cd: rand(0.5, 2),
    flash: 0, kbv: null, dead: false, respawn: 0, dying: 0, rot: 0, hitDone: false, lungeDir: { x: 0, z: 0 }, circleDir: 1, circleT: 0,
  };
  mons.push(m);
  return m;
}
function reviveMonster(m) {
  m.dead = false; m.dying = 0; m.hp = m.maxHp; m.energy = 1;
  m.x = m.sx; m.z = m.sz; m.state = 'idle'; m.kbv = null; m.flash = 0;
  m.root.visible = true; m.bar.scale.x = 1.4;
}

function monsterDefender(m) {
  return { atk: m.def.atk, def: m.def.atk * 6, el: m.def.el, realm: m.def.realm, stage: m.def.stage };
}
function playerAttacker(el, mult = 1) {
  return { atk: P.atk * mult, el, realm: P.realm, stage: P.stage, isPlayer: true };
}
function monsterDamage(m) {
  return Math.max(1, Math.round(m.def.atk * (5 + m.def.realm * 7) * (1 + m.def.stage * 0.08) - (P.def || 0) * 0.2));
}

/* ---------- 伤害与击杀 ---------- */
function damageMonster(m, res, opt) {
  m.hp -= res.dmg;
  m.state = 'stagger';
  m.timer = opt.stun || 0.25;
  {
    // 精灵分区受击：妖兽是二维立绘，无法做肢体动画，按攻击方向做正面/侧面/背面三种反应
    const fx = Math.sin(m.rot), fz = Math.cos(m.rot);
    const ax = -(opt.dirX || 0), az = -(opt.dirZ || 0);   // 攻击者方向
    const len = Math.hypot(ax, az) || 1;
    const front = (fx * ax + fz * az) / len;
    const side = (fx * az - fz * ax) / len;               // 正 = 攻击来自妖兽的左侧
    if (Math.abs(side) > 0.5) m.tilt = clamp(side, -1, 1) * 0.28;   // 侧面：立绘向受击方向倾斜
    else if (front < -0.5) m.tilt = 0.12;                           // 背面：向前扑倒
    else m.tilt = -0.08 * Math.sign(front || 1);                    // 正面：后仰
  }
  m.hitDone = false;
  m.tell.visible = false;
  m.flash = 0.14;
  m.kbv = { x: opt.dirX * opt.kb, z: opt.dirZ * opt.kb };
  shockwave(m.x, m.z, 0.8, 0xffe2a0);
  floatText(String(res.dmg) + (res.crit ? '!' : ''), m.x, m.beast.height + 0.4, m.z, opt.finisher || res.crit ? '#ff7a59' : '#ffe9a8');
  m.bar.scale.x = 1.4 * clamp(m.hp / m.maxHp, 0, 1);
  if (m.hp <= 0) killMonster(m);
}
function killMonster(m) {
  m.dead = true; m.dying = 0.5; m.respawn = 25; m.tell.visible = false;
  if (pl.lock === m) pl.lock = null;
  P.kills = (P.kills || 0) + 1;
  gainExp(m.def.exp, '妖兽');
  const stones = Math.round(rand(m.def.stones[0], m.def.stones[1]));
  addStones(stones);
  for (const [id, p] of m.def.drops || []) if (Math.random() < p) addItem(id, 1);
  questProgress('kill', 1, m.def.id);
  toast(`击杀 ${m.def.name} · 灵石 +${stones}`);
}

/* ---------- 玩家动作：连击 / 闪避 / 锁定 ---------- */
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
  if (mode !== 'local' || !pl || pl.down || dialogOpen || panelOpen || pl.dodge) return;
  if (pl.action) {
    if (pl.action.t > pl.action.dur * 0.45) pl.buffered = true;   // 出招中可预输入下一招
    return;
  }
  const idx = pl.comboT > 0 ? pl.combo : 0;
  const c = COMBOS[idx];
  if (pl.lock && !pl.lock.dead) {
    pl.rot = Math.atan2(pl.lock.x - pl.x, pl.lock.z - pl.z);
  } else {
    faceNearestTarget(3.4);
  }
  pl.action = { idx, dur: c.dur, active: c.active, range: c.range, arc: c.arc, mult: c.mult, kb: c.kb, stun: c.stun, lunge: c.lunge, t: 0, hit: new Set() };
  pl.combo = (idx + 1) % 3;
  pl.comboT = idx === 2 ? 0 : c.dur + 0.55;
  swingTrail(c);
}
function resolveSwing(a) {
  const f = fwd();
  const half = a.arc * Math.PI / 360;
  for (const m of mons) {
    if (m.dead || a.hit.has(m)) continue;
    const dx = m.x - pl.x, dz = m.z - pl.z, d = Math.hypot(dx, dz);
    if (d > a.range + m.radius) continue;
    const ang = Math.acos(clamp((dx * f.x + dz * f.z) / (d || 1), -1, 1));
    if (ang > half + 0.25) continue;
    a.hit.add(m);
    const finisher = a.idx === 2;
    const res = calcDamage(playerAttacker('金', a.mult), monsterDefender(m), '金');
    damageMonster(m, res, { kb: a.kb, dirX: dx / (d || 1), dirZ: dz / (d || 1), stun: a.stun, finisher });
    hitstop = Math.max(hitstop, finisher ? 0.09 : 0.05);
    cam.shake = Math.max(cam.shake, finisher ? 0.25 : 0.08);
    spark(m.x, 1.2 * m.beast.scale, m.z, finisher ? 0xffd27a : 0xfff1c0);
  }
}
const MOVES = {
  kick: { dur: 0.55, active: [0.22, 0.4], range: 2.3, arc: 90, mult: 0.9, kb: 3.4, stun: 0.32, lunge: 2.2, keys: [
    [0, { lean: -0.05, spine: -0.05, legR: 0.2, shinR: 0.5, armR: [-0.2, 0, -0.4], armL: [0.4, 0, 0.2] }],
    [0.5, { lean: 0.22, spine: 0.1, legR: -1.5, shinR: 0.15, armR: [-0.5, 0, -0.5], armL: [0.7, 0, 0.3] }],
    [1, { lean: 0.05, legR: 0.1, shinR: 0.8 }],
  ] },
  punchR: { dur: 0.38, active: [0.1, 0.22], range: 1.9, arc: 100, mult: 0.6, kb: 1.8, stun: 0.18, lunge: 1.2, keys: [
    [0, { armR: [-0.4, 0, -0.6], foreR: -1.2, lean: -0.05 }],
    [0.5, { armR: [-1.45, 0, 0.2], foreR: -0.1, lean: 0.2 }],
    [1, { armR: [-0.12, 0, -0.14], foreR: -0.45 }],
  ] },
  punchL: { dur: 0.38, active: [0.1, 0.22], range: 1.9, arc: 100, mult: 0.6, kb: 1.8, stun: 0.18, lunge: 1.2, keys: [
    [0, { armL: [-0.4, 0, 0.6], foreL: -1.2, lean: 0.05 }],
    [0.5, { armL: [-1.45, 0, -0.2], foreL: -0.1, lean: -0.2 }],
    [1, { armL: [0.1, 0, 0.16], foreL: -0.25 }],
  ] },
};
function startMove(name) {
  if (mode !== 'local' || !pl || pl.down || pl.dodge || pl.action || pl.prone || pl.mantle || dialogOpen || panelOpen) return false;
  const d = MOVES[name];
  if (pl.lock && !pl.lock.dead) pl.rot = Math.atan2(pl.lock.x - pl.x, pl.lock.z - pl.z);
  else faceNearestTarget(3.0);
  pl.action = { idx: -1, name, dur: d.dur, active: d.active, range: d.range, arc: d.arc, mult: d.mult, kb: d.kb, stun: d.stun, lunge: d.lunge, keys: d.keys, t: 0, hit: new Set() };
  return true;
}
function punch() {
  if (startMove(pl && pl.punchSide > 0 ? 'punchR' : 'punchL')) pl.punchSide = -pl.punchSide;
}
const FLY_CEILING = 80, FLY_CLIMB = 7.5, FLY_SINK = 7.5;
// 矩形体块（房屋）的几何工具：rect.rot 为绕 Y 轴的旋转角，与 three.js 一致
const BODY_R = 0.4;
function rectLocal(c, x, z) {
  const dx = x - c.x, dz = z - c.z, co = Math.cos(c.rect.rot), si = Math.sin(c.rect.rot);
  return { lx: dx * co - dz * si, lz: dx * si + dz * co };
}
function rectWorld(c, lx, lz) {
  const co = Math.cos(c.rect.rot), si = Math.sin(c.rect.rot);
  return { x: c.x + lx * co + lz * si, z: c.z - lx * si + lz * co };
}
function insideRect(c, x, z) {
  const { lx, lz } = rectLocal(c, x, z);
  return Math.abs(lx) < c.rect.hw && Math.abs(lz) < c.rect.hd;
}
// 身体不能穿过墙体：把角色沿最小穿透轴推出矩形（含身体半径）
function pushOutRect(p, c) {
  const { lx, lz } = rectLocal(c, p.x, p.z);
  const hw = c.rect.hw + BODY_R, hd = c.rect.hd + BODY_R;
  if (Math.abs(lx) >= hw || Math.abs(lz) >= hd) return;
  const penX = hw - Math.abs(lx), penZ = hd - Math.abs(lz);
  let ax = 0, az = 0;
  if (penX < penZ) ax = (lx >= 0 ? 1 : -1) * penX; else az = (lz >= 0 ? 1 : -1) * penZ;
  const co = Math.cos(c.rect.rot), si = Math.sin(c.rect.rot);
  p.x += ax * co + az * si;
  p.z += -ax * si + az * co;
}
// 攀上平台的落点：矩形内侧 0.5 m 处、离角色最近的点
function rectTopTarget(c, x, z) {
  const { lx, lz } = rectLocal(c, x, z);
  const inset = 0.5;
  return rectWorld(c,
    clamp(lx, -(c.rect.hw - inset), c.rect.hw - inset),
    clamp(lz, -(c.rect.hd - inset), c.rect.hd - inset));
}
// 支撑面：站在平台或岩石顶面上时返回顶面高度，否则为 0（地面）
function floorAt(x, z, y) {
  let f = 0;
  for (const c of W3.colliders) {
    if (c.rect) {
      if (y >= c.h - 0.25 && c.h > f && insideRect(c, x, z)) f = c.h;
      continue;
    }
    if (!(c.h > 0)) continue;
    if (Math.hypot(x - c.x, z - c.z) > c.r * 0.95) continue;
    if (y >= c.h - 0.25 && c.h > f) f = c.h;
  }
  return f;
}
function startMantle() {
  if (mode !== 'local' || !pl || pl.down || pl.flying || pl.prone || pl.dodge || pl.action || pl.mantle || pl.y > 0.001 || dialogOpen || panelOpen) return;
  let best = null, bd = Infinity;
  for (const c of W3.colliders) {
    if (!(c.h > 0.4 && c.h <= (c.rect ? 4.2 : 2.6))) continue;
    let d;
    if (c.rect) {
      const { lx, lz } = rectLocal(c, pl.x, pl.z);
      d = Math.hypot(Math.max(0, Math.abs(lx) - c.rect.hw), Math.max(0, Math.abs(lz) - c.rect.hd));
    } else d = Math.hypot(c.x - pl.x, c.z - pl.z) - c.r;
    if (d < 1.0 && d < bd) { bd = d; best = c; }
  }
  if (!best) { toast('附近没有可攀爬的岩石或平台'); return; }
  const tgt = best.rect ? rectTopTarget(best, pl.x, pl.z) : { x: best.x, z: best.z };
  pl.mantle = { c: best, t: 0, dur: 1.2, x0: pl.x, z0: pl.z, tx: tgt.x, tz: tgt.z };
  pl.rot = Math.atan2(tgt.x - pl.x, tgt.z - pl.z);
  pl.vx = pl.vz = 0;
  toast('攀爬');
}
function updateMantle(dt) {
  const m = pl.mantle;
  m.t += dt;
  const k = clamp(m.t / m.dur, 0, 1);
  // 前半段：贴着墙面或岩石升高；后半段：水平移到顶面落点
  const up = clamp(k * 2, 0, 1), across = clamp((k - 0.5) * 2, 0, 1);
  const e1 = up * up * (3 - 2 * up), e2 = across * across * (3 - 2 * across);
  pl.y = m.c.h * e1;
  pl.x = m.x0 + (m.tx - m.x0) * e2;
  pl.z = m.z0 + (m.tz - m.z0) * e2;
  pl.vy = 0;
  if (k >= 1) {
    pl.y = m.c.h; pl.mantle = null;
    toast(m.c.rect ? '攀上平台 · 走出边缘会落下' : '攀上岩石 · 可行走，走出边缘会落下');
  }
}
function toggleFlight() {
  if (mode !== 'local' || !pl || pl.down || pl.prone || pl.action || pl.dodge || dialogOpen || panelOpen) return;
  if (pl.flying) {
    pl.flying = false;
    toast('收剑落地');
  } else {
    pl.flying = true; pl.vy = 3; pl.crouch = false;
    toast('御剑飞行 · Space 升 · Ctrl 降 · V 收剑');
  }
}
function updateFlight(dt) {
  const up = keys[' '] ? FLY_CLIMB : 0, down = keys['control'] ? FLY_SINK : 0;
  const target = up - down;
  pl.vy += (target - pl.vy) * Math.min(1, dt * 4);
  pl.y = clamp(pl.y + pl.vy * dt, 0, FLY_CEILING);
  if (pl.y <= 0 && pl.vy <= 0.05 && !keys[' ']) { pl.y = 0; pl.vy = 0; pl.flying = false; toast('落地'); }
  if (pl.y >= FLY_CEILING) pl.vy = Math.min(pl.vy, 0);
}
function toggleProne() {
  if (mode !== 'local' || !pl || pl.down || pl.y > 0.001 || pl.action || pl.dodge || dialogOpen || panelOpen) return;
  pl.prone = !pl.prone;
  if (pl.prone) { pl.crouch = false; pl.lock = null; toast('躺下 · 再按 Z 起身'); }
  else toast('起身');
}
function headShake() {
  if (mode !== 'local' || !pl || pl.down || dialogOpen || panelOpen) return;
  pl.shakeT = 0.9;
}
function jump() {
  if (mode !== 'local' || !pl || pl.down || pl.dodge || dialogOpen || panelOpen) return;
  if (pl.y > 0.001 || pl.crouch || pl.prone || pl.flying) return;
  pl.vy = 8.5;
  pl.action = null; pl.buffered = false;
}
function dodge() {
  if (mode !== 'local' || !pl || pl.down || pl.dodge || pl.dodgeCd > 0 || dialogOpen || panelOpen) return;
  let dir = inputDir();
  let dx = dir.x, dz = dir.z;
  if (dir.mag < 0.1) { const f = fwd(); dx = -f.x; dz = -f.z; }
  pl.action = null; pl.buffered = false;
  pl.dodge = { t: 0, dur: 0.34, dx, dz };
  pl.iframes = 0.3;
  pl.dodgeCd = 0.75;
}
function toggleLock() {
  if (mode !== 'local' || !pl) return;
  if (pl.lock) { pl.lock = null; toast('已取消锁定'); return; }
  let best = null, bd = 22;
  for (const m of mons) {
    if (m.dead) continue;
    const d = Math.hypot(m.x - pl.x, m.z - pl.z);
    if (d < bd) { bd = d; best = m; }
  }
  if (best) { pl.lock = best; toast(`锁定 ${best.def.name}`); } else toast('附近没有可锁定的妖兽');
}

function castFireball() {
  if (mode !== 'local' || !pl || pl.down || dialogOpen || panelOpen || pl.castCd > 0) return;
  if (P.mp < 8) { toast('灵力不足'); return; }
  P.mp -= 8; pl.castCd = 2.2;
  if (pl.lock && !pl.lock.dead) pl.rot = Math.atan2(pl.lock.x - pl.x, pl.lock.z - pl.z);
  else faceNearestTarget(12);
  const f = fwd();
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff6a1a, emissiveIntensity: 3 }));
  orb.position.set(pl.x + f.x * 0.9, 1.4, pl.z + f.z * 0.9);
  worldRoot.add(orb);
  projectiles.push({ mesh: orb, x: orb.position.x, z: orb.position.z, dx: f.x, dz: f.z, life: 1.4 });
}
function explodeFireball(p) {
  shockwave(p.x, p.z, 2.6, 0xff8a3a);
  for (const m of mons) {
    if (m.dead) continue;
    if (Math.hypot(m.x - p.x, m.z - p.z) > 2.6) continue;
    damageMonster(m, calcDamage(playerAttacker('火', 1.4), monsterDefender(m), '火'), { kb: 1.5, dirX: 0, dirZ: 0, stun: 0.3 });
  }
  worldRoot.remove(p.mesh);
}

/* ---------- 玩家受击 ---------- */
function hurtPlayer(dmg, fromX, fromZ) {
  if (pl.down) return;
  if (pl.iframes > 0) { floatText('闪', pl.x, 2.2, pl.z, '#c4f1ff'); return; }
  P.hp = Math.max(0, P.hp - dmg);
  {
    // 分部受击：按攻击相对朝向判定部位，重击时部位反应更明显
    const f = fwd(), rx = f.z, rz = -f.x;
    const ox = pl.x - fromX, oz = pl.z - fromZ;   // 攻击者 → 角色
    pl.hurtSide = (ox * rx + oz * rz) >= 0 ? 1 : -1;
    const tx = -ox, tz = -oz, len = Math.hypot(tx, tz) || 1;
    const front = (tx * f.x + tz * f.z) / len;   // 1 = 正面（攻击者在前方）
    const side = (tx * rx + tz * rz) / len;      // 正 = 攻击者在角色左侧（朝向 +z 时为 +x 方向）
    const heavy = dmg >= P.maxHp * 0.2;
    let type;
    if (heavy && front > -0.3 && Math.abs(side) > 0.35) type = 'leg';        // 重击下盘：膝盖弯曲
    else if (Math.abs(side) > 0.6 && Math.abs(front) < 0.6) type = 'arm';   // 侧面：该侧手臂格挡
    else if (front > 0.5) type = (dmg >= P.maxHp * 0.35) ? 'head' : 'torso'; // 正面：躯干或重击头部
    else if (front < -0.5) type = 'back';                                    // 背后：脊背后仰
    else type = 'torso';
    pl.hurtZone = { type, side: side >= 0 ? 1 : -1 };
    pl.hurtT = type === 'leg' ? 0.45 : 0.28;
  }
  pl.action = null; pl.buffered = false;
  const dx = pl.x - fromX, dz = pl.z - fromZ, d = Math.hypot(dx, dz) || 1;
  pl.vx += (dx / d) * 3.5; pl.vz += (dz / d) * 3.5;
  hitstop = Math.max(hitstop, 0.04);
  cam.shake = Math.min(0.35, cam.shake + 0.14);
  floatText(String(dmg), pl.x, 2.4, pl.z, '#ff6b6b');
  if (P.hp <= 0) {
    pl.down = true;
    toast('你重伤濒死，被人救回！修为受损…');
    setTimeout(() => {
      P.hp = Math.max(1, Math.round(P.maxHp * 0.3));
      const a = AREAS.village;
      pl.x = a.spawn[0]; pl.z = a.spawn[1];
      pl.vx = 0; pl.vz = 0; pl.lock = null; pl.action = null; pl.dodge = null;
      pl.down = false;
      fadeThen(() => enterScene('village'));
    }, 900);
  }
}

/* ---------- 妖兽 AI：警觉 → 追击 → 环绕 → 预警（红圈）→ 突进 → 恢复 ---------- */
const AGGRO = 10, LEASH = 20;
function startWindup(m) {
  m.state = 'windup'; m.timer = 0.8; m.tell.visible = true;
}
function updateMonsters(dt) {
  let engaged = mons.reduce((n, m) => n + (!m.dead && (m.state === 'windup' || m.state === 'strike') ? 1 : 0), 0);
  const A = AREAS[currentArea];
  for (const m of mons) {
    if (m.dead) {
      if (m.dying > 0) {
        m.dying -= dt;
        m.root.scale.y = Math.max(0.05, clamp(m.dying / 0.5, 0, 1));
        if (m.dying <= 0) m.root.visible = false;
      } else {
        m.respawn -= dt;
        if (m.respawn <= 0) { m.root.scale.y = 1; reviveMonster(m); }
      }
      continue;
    }
    m.flash = Math.max(0, m.flash - dt);
    m.beast.body.material.color.setRGB(1, m.flash > 0 ? 0.42 : 1, m.flash > 0 ? 0.42 : 1);
    if (m.kbv) {
      m.x += m.kbv.x * dt; m.z += m.kbv.z * dt;
      m.kbv.x *= Math.exp(-dt * 9); m.kbv.z *= Math.exp(-dt * 9);
      if (Math.hypot(m.kbv.x, m.kbv.z) < 0.05) m.kbv = null;
    }
    m.cd = Math.max(0, m.cd - dt);
    const dx = pl.x - m.x, dz = pl.z - m.z, d = Math.hypot(dx, dz);
    const nx = dx / (d || 1), nz = dz / (d || 1);
    const R = 2.0 * m.beast.scale;
    let mx = 0, mz = 0, sp = 0;
    switch (m.state) {
      case 'idle': {
        // 效用决策（js3d/npc.js）：逃跑 / 返回领地 / 捕猎 / 休息 / 游荡
        m.wT -= dt;
        if (m.wT <= 0) { m.wa = rand(0, Math.PI * 2); m.wT = 2 + rand(0, 3); }
        const homeD = Math.hypot(m.x - m.sx, m.z - m.sz);
        const act = NPCAI.chooseMonsterAction({ hpFrac: m.hp / m.maxHp, energy: m.energy, heroDist: d, aggro: AGGRO, distHome: homeD, territory: 6 });
        mx = Math.cos(m.wa); mz = Math.sin(m.wa); sp = 1.0;
        if (act === 'flee') { mx = -nx; mz = -nz; sp = 2.6; }
        else if (act === 'return' || homeD > 6) { mx = m.sx - m.x; mz = m.sz - m.z; sp = 2; }
        else if (act === 'hunt') { mx = nx; mz = nz; sp = m.def.spd * 1.6; }
        else if (act === 'rest') { mx = 0; mz = 0; sp = 0; }
        if (act === 'rest') m.energy = Math.min(1, m.energy + dt * 0.05);
        else m.energy = Math.max(0, m.energy - dt * 0.01);
        if (act !== 'flee' && act !== 'rest' && d < AGGRO && !pl.down && pl.iframes <= 0) { m.state = 'alert'; m.timer = 0.45; }
        break;
      }
      case 'alert':
        m.timer -= dt;
        if (m.timer <= 0) m.state = 'chase';
        break;
      case 'chase':
        if (d > LEASH || pl.down) { m.state = 'return'; break; }
        if (d <= R && m.cd <= 0 && engaged < 2) { startWindup(m); engaged++; break; }
        if (d <= R * 1.6) { m.state = 'circle'; m.circleDir = Math.random() < 0.5 ? 1 : -1; m.circleT = 1.2 + rand(0, 1.2); break; }
        mx = nx; mz = nz; sp = m.def.spd * 2.8;
        break;
      case 'circle':
        m.circleT -= dt;
        if (d > R * 2.4) { m.state = 'chase'; break; }
        if (d <= R && m.cd <= 0 && engaged < 2) { startWindup(m); engaged++; break; }
        if (m.circleT <= 0) { m.state = 'chase'; break; }
        {
          const inward = d > R * 1.4 ? 0.5 : -0.25;
          mx = -nz * m.circleDir + nx * inward;
          mz = nx * m.circleDir + nz * inward;
          sp = m.def.spd * 1.7;
        }
        break;
      case 'windup':
        m.timer -= dt;
        m.tell.scale.setScalar(R * (1 + 0.05 * Math.sin(performance.now() / 60)));
        m.tell.material.opacity = 0.35 + 0.4 * (1 - m.timer / 0.8);
        if (m.timer <= 0) {
          m.state = 'strike'; m.timer = 0.22; m.hitDone = false;
          m.lungeDir = { x: nx, z: nz };
        }
        break;
      case 'strike':
        m.timer -= dt;
        mx = m.lungeDir.x; mz = m.lungeDir.z; sp = 9;
        if (!m.hitDone && d <= R * 1.15) { m.hitDone = true; hurtPlayer(monsterDamage(m), m.x, m.z); }
        if (m.timer <= 0) { m.state = 'recover'; m.timer = 0.9; m.tell.visible = false; m.cd = 0.7 + rand(0, 0.6); }
        break;
      case 'recover':
        m.timer -= dt;
        if (m.timer <= 0) m.state = 'chase';
        break;
      case 'stagger':
        m.timer -= dt;
        if (m.timer <= 0) m.state = 'chase';
        break;
      case 'return': {
        const rx = m.sx - m.x, rz = m.sz - m.z, rd = Math.hypot(rx, rz);
        if (rd < 0.6) m.state = 'idle';
        else { mx = rx / rd; mz = rz / rd; sp = m.def.spd * 3; }
        break;
      }
    }
    const len = Math.hypot(mx, mz);
    if (len > 1e-4 && sp > 0) {
      m.x += (mx / len) * sp * dt; m.z += (mz / len) * sp * dt;
      m.rot = angleLerp(m.rot, Math.atan2(mx, mz), Math.min(1, dt * 8));
    }
    m.x = clamp(m.x, -A.W / 2 + 2, A.W / 2 - 2);
    m.z = clamp(m.z, -A.H / 2 + 2, A.H / 2 - 2);
    m.root.position.set(m.x, SC.groundHeight(m.x, m.z), m.z);
    // 精灵动画：待机起伏；预警时蓄力下沉；突进时前倾拉伸
    const t = performance.now() / 1000;
    const body = m.beast.body;
    const squash = m.state === 'windup' ? 0.1 * (1 - m.timer / 0.8) : m.state === 'strike' ? -0.06 : 0;
    body.position.y = Math.sin(t * 3 + m.sx) * 0.03 - squash * 0.5;
    body.scale.y = (body.userData.baseY || m.beast.height) * (1 - squash);
    const tl = m.tilt || 0;
    body.material.rotation += (tl - body.material.rotation) * Math.min(1, dt * 10);
    m.tilt = tl * Math.exp(-dt * 6);
    m.bar.material.color.set(m.hp / m.maxHp < 0.3 ? 0xff5a5a : 0xe5484d);
  }
}

/* ---------- 玩家运动 ---------- */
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
  if (!pl) return;
  pl.iframes = Math.max(0, pl.iframes - dt);
  pl.dodgeCd = Math.max(0, pl.dodgeCd - dt);
  pl.hurtT = Math.max(0, pl.hurtT - dt);
  pl.castCd = Math.max(0, pl.castCd - dt);
  if (pl.comboT > 0) { pl.comboT -= dt; if (pl.comboT <= 0) pl.combo = 0; }
  if (pl.down) return;
  if (pl.mantle) { updateMantle(dt); return; }
  if (pl.lock && (pl.lock.dead || Math.hypot(pl.lock.x - pl.x, pl.lock.z - pl.z) > 30)) pl.lock = null;
  pl.crouch = !!keys['control'] && pl.y <= 0.001 && !pl.action && !pl.prone;
  pl.proneK += ((pl.prone ? 1 : 0) - pl.proneK) * Math.min(1, dt * 6);
  pl.shakeT = Math.max(0, pl.shakeT - dt);

  if (pl.dodge) {
    pl.dodge.t += dt;
    const k = pl.dodge.t / pl.dodge.dur;
    const sp = 9.5 * (1 - 0.45 * k);
    pl.vx = pl.dodge.dx * sp; pl.vz = pl.dodge.dz * sp;
    if (k >= 1) pl.dodge = null;
  } else {
    const inp = inputDir();
    const grounded = pl.y <= 0.001;
    let cap = pl.prone ? 1.0 : pl.crouch ? 2.6 : (keys['shift'] ? 8.4 : 5.2);
    if (!grounded) cap = Math.max(cap, 4.5);
    let tx = inp.x * cap * inp.mag, tz = inp.z * cap * inp.mag;
    if (pl.action) {
      const a = pl.action;
      tx = 0; tz = 0;
      if (a.t >= a.active[0] && a.t <= a.active[1]) {
        const f = fwd();
        const k = (a.t - a.active[0]) / (a.active[1] - a.active[0]);
        const lv = a.lunge * (1 - 0.6 * k);
        tx = f.x * lv; tz = f.z * lv;
      } else {
        tx = inp.x * 1.4 * inp.mag; tz = inp.z * 1.4 * inp.mag;   // 出招中可微调站位
      }
    }
    const accel = Math.hypot(tx, tz) > Math.hypot(pl.vx, pl.vz) ? 26 : 18;
    const step = Math.min(1, dt * accel);
    pl.vx += (tx - pl.vx) * step;
    pl.vz += (tz - pl.vz) * step;
  }
  pl.x += pl.vx * dt; pl.z += pl.vz * dt;
  if (pl.flying) updateFlight(dt); else PHYS.stepVertical(pl, dt, undefined, floorAt(pl.x, pl.z, pl.y));
  if (pl.throwT > 0) pl.throwT -= dt;

  // 碰撞：障碍、NPC、妖兽
  for (const c of W3.colliders) {
    if (c.rect) {
      if (pl.y >= c.h - 0.2 && insideRect(c, pl.x, pl.z)) continue;   // 站在平台上
      pushOutRect(pl, c);
      continue;
    }
    if (c.h > 0 && pl.y >= c.h - 0.2) continue;   // 站在岩石顶上或从上方越过
    const cx = pl.x - c.x, cz = pl.z - c.z, cd = Math.hypot(cx, cz), min = c.r + 0.4;
    if (cd < min && cd > 1e-4) { pl.x += (cx / cd) * (min - cd); pl.z += (cz / cd) * (min - cd); }
  }
  for (const o of loose) {
    if (!o.held && o.y < 1.2) PHYS.pushOutCircle(pl, o.x, o.z, o.def.r + 0.4);
  }
  for (const m of mons) {
    if (m.dead) continue;
    const mx = pl.x - m.x, mz = pl.z - m.z, md = Math.hypot(mx, mz), min = 0.9 * m.beast.scale;
    if (md < min && md > 1e-4) { pl.x += (mx / md) * (min - md) * 0.5; pl.z += (mz / md) * (min - md) * 0.5; }
  }
  const A = AREAS[currentArea];
  pl.x = clamp(pl.x, -A.W / 2 + 1.5, A.W / 2 - 1.5);
  pl.z = clamp(pl.z, -A.H / 2 + 1.5, A.H / 2 - 1.5);

  // 朝向：锁定时面向目标；否则面向移动方向
  const spd = Math.hypot(pl.vx, pl.vz);
  pl.speed = spd;
  if (pl.lock && !pl.dodge) {
    pl.rot = angleLerp(pl.rot, Math.atan2(pl.lock.x - pl.x, pl.lock.z - pl.z), Math.min(1, dt * 14));
  } else if (spd > 0.4 && !pl.action) {
    pl.rot = angleLerp(pl.rot, Math.atan2(pl.vx, pl.vz), Math.min(1, dt * 12));
  }
  if (spd > 0.3 && !pl.action) pl.phase += dt * (4.2 + spd * 0.7);
  pl.moving = clamp(spd / 8.4, 0, 1);

  if (pl.action) {
    const a = pl.action;
    a.t += dt;
    if (a.t >= a.active[0] && a.t <= a.active[1]) resolveSwing(a);
    if (a.t >= a.dur) {
      pl.action = null;
      if (pl.buffered) { pl.buffered = false; startAttack(); }
    }
  }
  P.mp = Math.min(P.maxMp, P.mp + dt * 1.5);
}

/* ---------- 姿态：待机 / 跑步 / 连击 / 闪避 / 受击，平滑混合 ---------- */
function targetPose(now) {
  const p = clonePose(RIG.IDLE);
  const m = clamp(pl.speed / 8.4, 0, 1);
  if (pl.dodge) {
    const k = pl.dodge.t / pl.dodge.dur;
    Object.assign(p, { lean: 0.32 * (1 - k * 0.4), bob: -0.14, legR: -0.75, shinR: 1.0, legL: 0.5, shinL: 0.3, armR: [-0.6, 0, -0.3], foreR: -0.9, armL: [0.4, 0, 0.4] });
  } else if (pl.hurtT > 0) {
    const z = pl.hurtZone || { type: 'torso', side: 1 };
    const k = clamp(pl.hurtT / (z.type === 'leg' ? 0.45 : 0.28), 0, 1);
    switch (z.type) {
      case 'torso':
        Object.assign(p, { lean: -0.25 - 0.1 * k, head: -0.45, armR: [-0.5, 0, -0.5], foreR: -0.7, armL: [-0.5, 0, 0.5], foreL: -0.7 });
        break;
      case 'back':
        Object.assign(p, { lean: 0.35, head: -0.2, armR: [-0.3, 0, -0.4], foreR: -0.6, armL: [-0.3, 0, 0.4], foreL: -0.6 });
        break;
      case 'arm':
        if (z.side > 0) Object.assign(p, { armL: [-1.0, 0, 0.6], foreL: -0.3, lean: -0.1 });
        else Object.assign(p, { armR: [-1.0, 0, -0.6], foreR: -0.3, lean: -0.1 });
        p.sideZ = z.side * 0.12;
        break;
      case 'leg':
        Object.assign(p, { bob: -0.2 * k - 0.05, lean: 0.1 });
        if (z.side > 0) Object.assign(p, { legL: -0.9, shinL: 1.2, legR: 0.25 });
        else Object.assign(p, { legR: -0.9, shinR: 1.2, legL: 0.25 });
        p.sideZ = -z.side * 0.15;
        break;
      case 'head':
        Object.assign(p, { head: -0.6, headY: z.side * 0.5, lean: -0.2, armR: [-0.4, 0, -0.4], foreR: -0.6, armL: [-0.4, 0, 0.4], foreL: -0.6 });
        break;
    }
  } else if (pl.action) {
    const a = pl.action;
    Object.assign(p, sampleKeys(a.keys || COMBOS[a.idx].keys, clamp(a.t / a.dur, 0, 1)));
    p.bob = -0.02;
  } else {
    const s = Math.sin(pl.phase), c = Math.cos(pl.phase);
    p.legR = s * 0.7 * m; p.legL = -s * 0.7 * m;
    p.shinR = Math.max(0, -c) * 0.9 * m; p.shinL = Math.max(0, c) * 0.9 * m;
    p.armR = [-0.12 - p.legR * 0.25, 0, -0.14];
    p.armL = [0.1 - p.legL * 0.45, 0, 0.16];
    p.bob = Math.abs(s) * 0.035 * m + Math.sin(now / 1000 * 2) * 0.008;
    p.lean = 0.07 * m;
    p.head = -0.03 + (pl.lock ? 0.08 : 0);
    if (pl.shakeT > 0) p.headY = Math.sin(pl.shakeT * 14) * 0.55 * Math.min(1, pl.shakeT / 0.3);
    if (pl.crouch) Object.assign(p, { bob: -0.36, lean: 0.4, legR: -0.95, shinR: 1.5, legL: -0.95, shinL: 1.5, armR: [-0.3, 0, -0.2], armL: [-0.3, 0, 0.2] });
    if (pl.held) Object.assign(p, { armR: [-1.05, 0, 0.25], foreR: -0.9, armL: [-1.05, 0, -0.25], foreL: -0.9 });
    if (pl.throwT > 0) Object.assign(p, { armR: [-1.6, 0, 0.1], foreR: -0.1, armL: [-1.2, 0, -0.3], foreL: -0.4 });
    if (pl.flying) Object.assign(p, { bob: -0.1, lean: 0.55, legR: -0.5, shinR: 0.3, legL: -0.3, shinL: 0.4, armR: [-0.35, 0, 0.5], foreR: -0.15, armL: [-0.6, 0, -0.5], foreL: -0.9 });
    if (pl.mantle) Object.assign(p, { bob: -0.2, lean: 0.25, legR: 0.9, shinR: 1.4, legL: 0.5, shinL: 1.0, armR: [-2.7, 0, 0.15], foreR: -0.2, armL: [-2.7, 0, -0.15], foreL: -0.2 });
    if (pl.y > 0.05) Object.assign(p, { bob: -0.02 + pl.y * 0.05, legR: 0.6, shinR: 0.9, legL: 0.3, shinL: 0.5, armR: [-1.1, 0, 0.3], foreR: -0.6, armL: [-0.9, 0, -0.3], foreL: -0.6 });
  }
  return p;
}
function updatePose(dt) {
  const tgt = targetPose(performance.now());
  const k = Math.min(1, dt * (pl.action || pl.dodge ? 26 : 12));
  const cur = pl.pose;
  for (const key of Object.keys(tgt)) {
    const tv = tgt[key];
    if (Array.isArray(tv)) {
      if (!Array.isArray(cur[key])) cur[key] = tv.slice();
      for (let j = 0; j < tv.length; j++) cur[key][j] += (tv[j] - cur[key][j]) * k;
    } else {
      cur[key] = (cur[key] || 0) + (tv - (cur[key] || 0)) * k;
    }
  }
  RIG.applyPose(pl.rig, cur);
  pl.root.position.set(pl.x, SC.groundHeight(pl.x, pl.z) + pl.y + 0.22 * pl.proneK, pl.z);
  pl.root.rotation.x = -(Math.PI / 2) * 0.96 * pl.proneK;   // 躺下：绕本地 X 轴后仰
  pl.root.rotation.y = pl.rot;
  pl.aura.material.opacity = 0.35 + Math.sin(performance.now() / 300) * 0.12;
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
    } else if (v.kind === 'fade') {
      v.obj.material.opacity = 0.6 * (1 - k);
    } else if (v.kind === 'spark') {
      const arr = v.obj.geometry.attributes.position;
      for (let j = 0; j < v.vel.length; j++) {
        v.vel[j][1] -= 9 * dt;
        arr.array[j * 3] += v.vel[j][0] * dt;
        arr.array[j * 3 + 1] += v.vel[j][1] * dt;
        arr.array[j * 3 + 2] += v.vel[j][2] * dt;
      }
      arr.needsUpdate = true;
      v.obj.material.opacity = 1 - k;
    }
    if (k >= 1) {
      worldRoot.remove(v.obj);
      if (v.obj.material) v.obj.material.dispose();
      if (v.obj.geometry) v.obj.geometry.dispose();
      vfx.splice(i, 1);
    }
  }
}

/* ---------- 镜头 ---------- */
function updateCamera(dt) {
  const t = pl.lock && !pl.lock.dead ? pl.lock : null;
  if (t) {
    const want = Math.atan2(-(t.x - pl.x), -(t.z - pl.z));
    cam.yaw = angleLerp(cam.yaw, want, Math.min(1, dt * 2.4));
    cam.pitch += (0.26 - cam.pitch) * Math.min(1, dt * 2);
  } else if (!cam.dragging && performance.now() / 1000 - cam.lastDragT > 1.2 && pl.speed > 1) {
    cam.yaw = angleLerp(cam.yaw, pl.rot + Math.PI, Math.min(1, dt * 1.4));
  }
  const lx = t ? (pl.x + t.x) / 2 : pl.x;
  const lz = t ? (pl.z + t.z) / 2 : pl.z;
  const lk = Math.min(1, dt * 9);
  cam.look.x += (lx - cam.look.x) * lk;
  cam.look.y += ((1.5 + pl.y) - cam.look.y) * lk;
  cam.look.z += (lz - cam.look.z) * lk;
  const dist = cam.dist + (t ? 1.2 : 0);
  const off = new THREE.Vector3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(dist);
  camera.position.copy(cam.look).add(off);
  camera.position.y = Math.max(camera.position.y, SC.groundHeight(camera.position.x, camera.position.z) + 0.8);
  if (cam.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * cam.shake;
    camera.position.y += (Math.random() - 0.5) * cam.shake;
    cam.shake = Math.max(0, cam.shake - dt * 1.4);
  }
  camera.lookAt(cam.look);
  sky.position.copy(camera.position);
  sun.target.position.set(pl.x, 0, pl.z);
  sun.position.set(pl.x + SUN_DIR.x * 60, SUN_DIR.y * 60, pl.z + SUN_DIR.z * 60);
  embers.position.set(pl.x, 0, pl.z);
  const seed = embers.userData.seed;
  for (let i = 0; i < seed.length; i += 3) {
    seed[i + 1] += dt * 0.25;
    if (seed[i + 1] > 8) seed[i + 1] = 0;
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
  if (mode === 'space') {
    $('hudScene').textContent = '太空航行 · 星际';
    $('hudQuest').textContent = SPACE.warp ? '曲速中' : '';
    $('skillbar').style.display = 'none';
    const nearMoon = MOON.group && SPACE.pos.distanceTo(MOON.center) - MOON.R < 5000;
    $('prompt').textContent = nearMoon
      ? `G 着陆云岚星（需低于 80 m/s）· 当前速度 ${SPACE.vel.length().toFixed(0)} m/s`
      : `G 返回大地（近地 300 公里内）· T 曲速 · 当前速度 ${SPACE.vel.length().toFixed(0)} m/s`;
    $('prompt').style.display = 'block';
    return;
  }
  if (mode === 'planet') {
    $('hudScene').textContent = '星球视角 · 以真实地球为蓝本的修仙大陆';
    $('hudQuest').textContent = '';
    $('skillbar').style.display = 'none';
    $('prompt').textContent = `按 G 降落至「${PLANET.LAND.name}」 · 拖动旋转 · 滚轮缩放`;
    $('prompt').style.display = 'block';
    return;
  }
  $('skillbar').style.display = '';
  const n = nearestNpc(), p = nearestPortal();
  const tip = p ? `按 E 前往${p.label.replace('前往', '')}` : n ? `按 E 与${n.def.name}交谈` : (pl.lock && !pl.lock.dead ? `已锁定 ${pl.lock.def.name}` : '');
  $('prompt').textContent = tip;
  $('prompt').style.display = tip ? 'block' : 'none';
  const cd = pl.castCd;
  $('skill1').classList.toggle('cd', cd > 0);
  $('skill1cd').textContent = cd > 0 ? cd.toFixed(1) : '';
  const dd = pl.dodgeCd;
  $('skill2').classList.toggle('cd', dd > 0);
  $('skill2cd').textContent = dd > 0 ? dd.toFixed(1) : '';
}

/* ---------- 可拾取物体：拾起、蓄力投掷、冲击伤害 ---------- */
const LOOSE_KINDS = {
  crate: { name: '木箱', mass: 5, hp: 40, r: 0.5 },
  boulder: { name: '灵石巨岩', mass: 30, hp: 160, r: 0.7 },
};
let loose = [];
function makeLooseMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'crate') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.85 }));
    box.position.y = 0.4; box.castShadow = true; g.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.84), new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.6, roughness: 0.4 }));
    band.position.y = 0.4; g.add(band);
  } else {
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), new THREE.MeshStandardMaterial({ color: 0x6b6f72, roughness: 0.95, flatShading: true }));
    rock.position.y = 0.6; rock.castShadow = true; g.add(rock);
  }
  return g;
}
function spawnLoose(kind, x, z) {
  const def = LOOSE_KINDS[kind];
  const mesh = makeLooseMesh(kind);
  worldRoot.add(mesh);
  const o = { kind, def, mesh, x, z, y: 0, vx: 0, vy: 0, vz: 0, hp: def.hp, held: false, dead: false };
  loose.push(o);
  return o;
}
function spawnLooseFor(key) {
  const A = AREAS[key];
  const [sx, sz] = A.spawn;
  spawnLoose('crate', sx + 3, sz + 2.5);
  spawnLoose('crate', sx + 4.2, sz + 3.1);
  spawnLoose('boulder', sx - 3.5, sz + 2.8);
}
function damageLoose(o, dmg, colour) {
  o.hp -= dmg;
  floatText(String(dmg), o.x, o.y + 1.2, o.z, colour || '#e8c77a');
  if (o.hp <= 0 && !o.dead) {
    o.dead = true;
    worldRoot.remove(o.mesh);
    shockwave(o.x, o.z, 1.0, 0x8a5a2b);
    toast(`${o.def.name}破碎`);
  }
}
function tryGrab() {
  if (mode !== 'local' || !pl || pl.down || pl.held || dialogOpen || panelOpen) return false;
  let best = null, bd = 2.2;
  for (const o of loose) {
    if (o.held || o.dead) continue;
    const d = Math.hypot(o.x - pl.x, o.z - pl.z);
    if (d < bd && o.y < 0.6) { bd = d; best = o; }
  }
  if (!best) return false;
  best.held = true; best.vx = best.vy = best.vz = 0;
  pl.held = best; pl.holdT = 0; pl.skipRelease = true;
  toast(`拾起${best.def.name} · 再按 F 蓄力投掷`);
  return true;
}
function throwHeld() {
  if (!pl || !pl.held) return;
  const o = pl.held, f = fwd();
  const charge = clamp(pl.holdT / PHYS.CHARGE_TIME, 0, 1);
  const sp = PHYS.throwSpeed(pl.holdT);
  o.held = false; pl.held = null;
  o.vx = f.x * sp; o.vz = f.z * sp; o.vy = 2.5 + 3 * charge;
  o.y = pl.y + 1.1;
  pl.holdT = 0; pl.throwT = 0.28;
  toast(`投出${o.def.name} · ${sp.toFixed(1)} m/s`);
}
function updateLoose(dt) {
  if (pl && pl.held) {
    const o = pl.held, f = fwd();
    if (keys['f'] && !pl.skipRelease) pl.holdT += dt;
    o.x = pl.x + f.x * 0.95; o.z = pl.z + f.z * 0.95; o.y = pl.y + 1.1;
  }
  for (const o of loose) {
    if (o.dead || o.held) continue;
    const grounded = o.y <= 0.001;
    PHYS.applyFriction(o, dt, grounded);
    o.x += o.vx * dt; o.z += o.vz * dt;
    const landed = PHYS.stepVertical(o, dt);
    if (landed) {
      const sp = -landed;
      if (sp > 3) damageLoose(o, PHYS.impactDamage(o.def.mass, sp) * 0.15 | 0 || 1, '#c8c0b0');
      if (sp > 2) cam.shake = Math.max(cam.shake, Math.min(0.12, sp * 0.01));
    }
    const sp = Math.hypot(o.vx, o.vz);
    if (grounded && sp < 0.05) { o.vx = 0; o.vz = 0; }
    // 与障碍碰撞：反弹并受损
    for (const c of W3.colliders) {
      if (PHYS.pushOutCircle(o, c.x, c.z, c.r + o.def.r) && sp > 3) {
        damageLoose(o, PHYS.impactDamage(o.def.mass, sp) * 0.5 | 0 || 1);
        o.vx *= -0.3; o.vz *= -0.3;
      }
    }
    // 与妖兽碰撞：动能转为伤害，物体自身也受损
    if (sp > 4 && o.y < 1.6) {
      for (const m of mons) {
        if (m.dead) continue;
        const d = Math.hypot(m.x - o.x, m.z - o.z);
        if (d > m.beast.scale * 0.9 + o.def.r) continue;
        const dmg = PHYS.impactDamage(o.def.mass, sp);
        const ux = o.vx / sp, uz = o.vz / sp;
        damageMonster(m, { dmg, crit: dmg >= 60 }, { kb: sp * 0.25, dirX: ux, dirZ: uz, stun: 0.4 });
        spark(m.x, 1.2 * m.beast.scale, m.z, 0xffd27a);
        hitstop = Math.max(hitstop, 0.06);
        cam.shake = Math.max(cam.shake, 0.18);
        o.vx *= 0.3; o.vz *= 0.3;
        damageLoose(o, Math.max(1, dmg >> 1), '#ffb36b');
        break;
      }
    }
    o.mesh.position.set(o.x, SC.groundHeight(o.x, o.z) + o.y, o.z);
    if (o.y > 0.01 || sp > 0.1) o.mesh.rotation.y += (sp + Math.abs(o.vy)) * dt * 0.6;
  }
  loose = loose.filter(o => !o.dead);
  if (pl && pl.held && pl.held.dead) pl.held = null;
}

/* ---------- 输入 ---------- */
const ALLOWED = new Set(['w', 'a', 's', 'd', ' ', 'shift', 'control', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (!started) return;
  if (ALLOWED.has(k)) e.preventDefault();
  if (e.repeat) { keys[k] = true; return; }
  keys[k] = true;
  if (k === 'j') startAttack();
  else if (k === ' ') jump();
  else if (k === 'x') dodge();
  else if (k === 'z') toggleProne();
  else if (k === 'v') toggleFlight();
  else if (k === 'b') startMantle();
  else if (k === 'q') headShake();
  else if (k === 'k') startMove('kick');
  else if (k === 'i') punch();
  else if (k === 'f') { if (!tryGrab() && pl && pl.held) pl.holdT = 0; }
  else if (k === 'tab') toggleLock();
  else if (k === '1') castFireball();
  else if (k === 'e') interact();
  else if (k === 'c') togglePanel();
  else if (k === 'g') { if (mode === 'space') returnFromSpace(); else descend(); }
  else if (k === 'l') launchSpace();
  else if (k === 't') toggleWarp();
  else if (k === 'r') ascend();
  else if (k === 'escape') {
    if (dialogOpen) closeDialog();
    else if (panelOpen) togglePanel();
  }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  keys[k] = false;
  if (k === 'f' && pl) {
    if (pl.skipRelease) pl.skipRelease = false;
    else if (pl.held) throwHeld();
  }
});
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

canvas.addEventListener('mousedown', e => {
  cam.dragging = true;
  cam.lastDragT = performance.now() / 1000;
  press = { t: performance.now(), moved: 0, button: e.button };
});
window.addEventListener('mouseup', e => {
  cam.dragging = false;
  if (press && press.button === 0 && press.moved < 5 && performance.now() - press.t < 300) startAttack();
  press = null;
});
window.addEventListener('mousemove', e => {
  if (!cam.dragging) return;
  if (press) press.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
  if (mode === 'space') {
    SPACE.yaw -= e.movementX * 0.005;
    SPACE.pitch = clamp(SPACE.pitch + e.movementY * 0.004, -1.2, 1.2);
  } else if (mode === 'planet') {
    planetYaw -= e.movementX * 0.005;
    planetPitch = clamp(planetPitch + e.movementY * 0.004, 0.05, 1.5);
  } else {
    cam.yaw -= e.movementX * 0.0045;
    cam.pitch = clamp(cam.pitch + e.movementY * 0.0035, 0.08, 1.1);
  }
  cam.lastDragT = performance.now() / 1000;
});
canvas.addEventListener('wheel', e => {
  if (mode === 'space') SPACE.dist = clamp(SPACE.dist * (1 + e.deltaY * 0.001), 6, 2000);
  else if (mode === 'planet') planetDist = clamp(planetDist * (1 + e.deltaY * 0.001), PLANET.landRadius * 1.01, 6e7);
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

/* ---------- 主循环 ---------- */
let lastT = performance.now();
function frame(now) {
  const raw = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  let dt = raw;
  if (hitstop > 0) { hitstop -= raw; dt = 0; }   // 命中停顿：世界冻结片刻，增强打击感
  if (started) {
    timeOfDay = (timeOfDay + raw / DAY_SECONDS) % 1;   // 全局时钟：本地太阳、云岚星自转、星球自转共用
    PLANET.setSpin(timeOfDay * Math.PI * 2);
    if (mode === 'local' && !trans) { applySunForTime(); updateWeather(raw); if (currentArea === 'moon') updateQuakes(raw); updateVillagers(raw); }
    else { restoreBaseSun(); rainPts.visible = false; localFog.color.copy(FOG_BASE.color); localFog.near = FOG_BASE.near; localFog.far = FOG_BASE.far; }
    if (trans) stepTrans();
    else if (mode === 'planet') updatePlanetCamera(raw);
    else if (mode === 'space') updateSpace(raw);
    else if (pl) {
      updatePlayer(dt);
      streamChunks();
      updateLoose(dt);
      updateMonsters(dt);
      updateProjectiles(dt);
      updateVfx(dt);
      updatePose(raw);
      updateCamera(raw);
    }
    updateHud(now);
  }
  if (mode === 'local') applyQuakeShake();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 供自动化测试与调试使用
window.__xiu3d = {
  get mode() { return mode; }, get trans() { return !!trans; }, descend, ascend,
  get P() { return P; }, get pl() { return pl; }, get mons() { return mons; },
  enterScene, keys, cam, camera, interact, hurtPlayer, damageMonster, groundAt: (x, z) => SC.groundHeight(x, z), castFireball, startAttack, dodge, toggleLock,
  jump, startMove, toggleProne, headShake, toggleFlight, startMantle, launchSpace, returnFromSpace, SPACE, MOON, PLANET, get colliders() { return W3.colliders; }, tryGrab, throwHeld, spawnLoose, get loose() { return loose; }, LOOSE_KINDS,
  get villagers() { return villagers; },
  get weather() { return Object.assign({}, weatherState); },
  get quake() { return { t: quakeT, amp: quakeAmp, events: moonFault.events }; }, forceStress(v) { moonFault.stress = v; },
  get sunDir() { return SUN_DIR.clone(); }, get planetSpin() { return PLANET.spinAngle; },
  get timeOfDay() { return timeOfDay; }, setTimeOfDay(t) { timeOfDay = ((t % 1) + 1) % 1; }, get sunIntensity() { return sun.intensity; }, get hemiIntensity() { return hemi.intensity; },
  beginNewGame, AREAS, get chunkCount() { return chunkMap.size; }, streamChunks,
  get area() { return currentArea; }, renderer,
};
})();
