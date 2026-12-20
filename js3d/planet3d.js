/* ============================================================
   星球：以真实地球为蓝本的三维修仙大陆（经典脚本，依赖 window.THREE）
   - 半径取地球平均半径 6,371 km（单位：米）
   - 大陆轮廓：按地球各大陆的真实经纬度中心与范围布置（近似，非测绘精度）
   - 地形：大陆/海洋分界 + 三维分形噪声 + 山脉带（喜马拉雅、安第斯、落基等）
   - 垂直夸张 ×15，便于在轨道视角看清地形（地表真实起伏远小于半径）
   - 海洋、云层、大气辉光（菲涅耳光晕）、星空
   ============================================================ */
(function () {
'use strict';
const THREE = window.THREE;

const R = 6371000;          // 地球平均半径（米）
const EXAG = 15;            // 垂直夸张
const SEA_T = 0.43;         // 海陆分界阈值（场强）
const LAND = { lat: 34.75, lon: 113.6, name: '新手村' };   // 郑州一带，对应真实位置

// 大陆场：[纬度, 经度, 半径(度), 权重]
const BLOBS = [
  // 欧亚大陆
  [58, 60, 26, 1.0], [48, 98, 26, 1.0], [36, 116, 14, 0.9], [62, 100, 20, 0.8],
  [30, 42, 12, 0.85], [60, 18, 11, 0.8], [52, 5, 6, 0.7], [44, 20, 8, 0.8],
  [22, 45, 9, 0.8],   // 阿拉伯半岛
  [22, 78, 9, 0.9],   // 印度次大陆
  [5, 104, 8, 0.8], [-3, 118, 8, 0.85], [14, 121, 4, 0.6], // 东南亚、印尼、菲律宾
  [36, 138, 4.5, 0.7], [44, 142, 3, 0.6],                   // 日本
  [54, -2, 3.8, 0.6], [65, -18, 3, 0.55],                   // 不列颠、冰岛
  // 非洲
  [5, 20, 20, 1.0], [-15, 25, 14, 1.0], [26, 14, 11, 0.9], [-30, 25, 9, 0.9],
  [-19, 47, 4, 0.7],  // 马达加斯加
  // 大洋洲
  [-25, 134, 13, 1.0], [-42, 172, 4, 0.6],
  // 北美
  [52, -100, 20, 1.0], [34, -100, 12, 1.0], [64, -108, 11, 0.8], [56, -130, 6, 0.6],
  [72, -40, 9, 0.9],  // 格陵兰
  [15, -88, 6, 0.6],  // 中美
  // 南美
  [-4, -62, 15, 1.0], [-25, -62, 11, 1.0], [-45, -70, 7, 0.8],
  // 南极
  [-82, 0, 20, 1.0],
];
// 山脉带：[纬度, 经度, 半径(度), 高度(0..1)]
const RIDGES = [
  [28, 86, 7, 1.0], [33, 90, 8, 0.6],        // 喜马拉雅、青藏高原
  [-10, -77, 3.5, 0.8], [-20, -69, 3.5, 0.9], [-33, -70, 3.5, 0.8], [-45, -72, 3, 0.7], // 安第斯
  [45, -112, 4, 0.7], [38, -119, 3, 0.5],     // 落基山脉
  [46, 10, 3, 0.6], [42, 14, 3, 0.4],         // 阿尔卑斯
  [9, 39, 4, 0.5],                            // 埃塞俄比亚高原
  [36, 70, 5, 0.5],                           // 兴都库什
];

const BL = BLOBS.map(([la, lo, r, w]) => ({ c: dirFromLatLon(la, lo), r: r * Math.PI / 180, w }));
const RG = RIDGES.map(([la, lo, r, h]) => ({ c: dirFromLatLon(la, lo), r: r * Math.PI / 180, h }));

function dirFromLatLon(lat, lon) {
  const p = lat * Math.PI / 180, l = lon * Math.PI / 180;
  return new THREE.Vector3(Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l));
}
function latLonFromDir(d) {
  return { lat: Math.asin(d.y) * 180 / Math.PI, lon: Math.atan2(d.x, d.z) * 180 / Math.PI };
}

/* ---- 三维值噪声与分形（确定性，无随机） ---- */
function hash3(i, j, k) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c000 = hash3(xi, yi, zi), c100 = hash3(xi + 1, yi, zi), c010 = hash3(xi, yi + 1, zi), c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1), c101 = hash3(xi + 1, yi, zi + 1), c011 = hash3(xi, yi + 1, zi + 1), c111 = hash3(xi + 1, yi + 1, zi + 1);
  return l(l(l(c000, c100, u), l(c010, c110, u), v), l(l(c001, c101, u), l(c011, c111, u), v), w);
}
function fbm(x, y, z, oct) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

/* ---- 地形场：返回 { elev(米), field } ---- */
function fieldAt(d) {
  let s = 0;
  for (const b of BL) {
    const ang = Math.acos(Math.max(-1, Math.min(1, d.dot(b.c))));
    if (ang < b.r * 2.2) s += b.w * Math.exp(-0.92 * (ang / b.r) * (ang / b.r));
  }
  const n = fbm(d.x * 2.6 + 11.3, d.y * 2.6 - 4.1, d.z * 2.6 + 7.7, 5);
  return s + (n - 0.5) * 0.4;
}
function elevAt(d) {
  const f = fieldAt(d);
  const detail = fbm(d.x * 9 + 3, d.y * 9 - 2, d.z * 9 + 5, 4) - 0.5;
  if (f > SEA_T) {
    const e = Math.min(1, (f - SEA_T) / (1 - SEA_T));
    let h = 60 + Math.pow(e, 1.4) * 1400 + detail * 500;
    for (const r of RG) {
      const ang = Math.acos(Math.max(-1, Math.min(1, d.dot(r.c))));
      if (ang < r.r * 2.5) h += r.h * 5200 * Math.exp(-2.4 * (ang / r.r) * (ang / r.r)) * (0.6 + 0.4 * vnoise(d.x * 30, d.y * 30, d.z * 30));
    }
    if (d.y < -0.93 || d.y > 0.93) h = Math.max(h, 2200);   // 南北极冰盖高地
    return h;
  }
  const e = Math.min(1, (SEA_T - f) / SEA_T);
  return -(40 + Math.pow(e, 0.9) * 5200) + detail * 200;
}

function landSurfaceR(d) { return R + EXAG * elevAt(d); }

/* ---- 颜色 ---- */
function lerpC(out, a, b, t) { out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t; return out; }
function colorFor(d, h, lat) {
  const c = [0, 0, 0];
  const absLat = Math.abs(lat);
  if (h < 0) {
    const t = Math.min(1, -h / 2600);
    if (h > -120) return lerpC(c, [0.36, 0.72, 0.78], [0.2, 0.5, 0.66], Math.min(1, -h / 120));
    return lerpC(c, [0.1, 0.36, 0.52], [0.02, 0.1, 0.3], t);
  }
  const n = vnoise(d.x * 14, d.y * 14, d.z * 14);
  if (absLat > 68 || h > 3600) return lerpC(c, [0.9, 0.93, 0.96], [0.98, 0.99, 1], Math.min(1, (h - 3000) / 800 + 0.2));
  if (h < 25) return lerpC(c, [0.8, 0.74, 0.52], [0.76, 0.7, 0.5], n);            // 海滩
  const desert = (lat > 14 && lat < 32 && (lon2(d) > -20 && lon2(d) < 70)) && n > 0.45;
  if (desert) return lerpC(c, [0.82, 0.72, 0.48], [0.9, 0.8, 0.56], n);             // 沙漠
  if (h < 700) return lerpC(c, [0.42, 0.6, 0.24], [0.3, 0.52, 0.2], n);            // 草原
  if (h < 1800) return lerpC(c, [0.16, 0.38, 0.16], [0.1, 0.3, 0.12], n);          // 森林
  if (h < 3000) return lerpC(c, [0.44, 0.4, 0.36], [0.36, 0.33, 0.3], n);          // 岩地
  return lerpC(c, [0.66, 0.62, 0.6], [0.8, 0.78, 0.76], n);                         // 高山
}
function lon2(d) { return Math.atan2(d.x, d.z) * 180 / Math.PI; }

/* ---- 构建 ---- */
const group = new THREE.Group();
// 自转：地表（地形、海洋、云、大气、标注）绕本地 Y 轴（原始极轴）旋转；星空不随之转动
const PLANET_DAY_SECONDS = 600;
const SPIN_RATE = 2 * Math.PI / PLANET_DAY_SECONDS;
const spin = new THREE.Group();
group.add(spin);
let spinAngle = 0;
let built = false;
let clouds = null, atmos = null;
const landDir = dirFromLatLon(LAND.lat, LAND.lon);
const landElev = elevAt(landDir);
const landRadius = R + EXAG * Math.max(0, landElev);   // 降落点的地表半径

function buildTerrain() {
  const seg = { w: 540, h: 270 };
  const geo = new THREE.SphereGeometry(1, seg.w, seg.h);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const h = elevAt(d);
    const r = R + EXAG * h;
    pos.setXYZ(i, d.x * r, d.y * r, d.z * r);
    const c = colorFor(d, h, latLonFromDir(d).lat);
    cols[i * 3] = c[0]; cols[i * 3 + 1] = c[1]; cols[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
  terrain.receiveShadow = false;
  spin.add(terrain);

  // 海洋（海平面球面，半透明，可见浅滩）
  const ocean = new THREE.Mesh(new THREE.SphereGeometry(R, 256, 128),
    new THREE.MeshStandardMaterial({ color: 0x1b5f86, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.8, depthWrite: true }));
  spin.add(ocean);
}

function buildClouds() {
  const geo = new THREE.SphereGeometry(1, 360, 180);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 4);
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const r = R + 9000;
    pos.setXYZ(i, d.x * r, d.y * r, d.z * r);
    const n = fbm(d.x * 3.4 + 21, d.y * 3.4 + 9, d.z * 3.4 - 6, 5);
    const a = Math.max(0, Math.min(0.9, (n - 0.5) * 3.2));
    cols[i * 4] = 1; cols[i * 4 + 1] = 1; cols[i * 4 + 2] = 1; cols[i * 4 + 3] = a;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 4));
  clouds = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, color: 0xffffff }));
  clouds.renderOrder = 2;
  spin.add(clouds);
}

function buildAtmosphere() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {},
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV;
      void main(){ float k = pow(clamp(0.78 - dot(vN, vV), 0.0, 1.0), 3.2);
        vec3 c = mix(vec3(0.25,0.55,1.0), vec3(0.6,0.85,1.0), k);
        gl_FragColor = vec4(c * k * 1.35, k); }`,
  });
  atmos = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 160, 80), mat);
  spin.add(atmos);
}

function buildStars(scene) {
  const n = 2600, pos = new Float32Array(n * 3);
  let s = 12345;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, r = 2.5e8 * Math.sqrt(1 - u * u);
    pos[i * 3] = r * Math.cos(t); pos[i * 3 + 1] = 2.5e8 * u; pos[i * 3 + 2] = r * Math.sin(t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6e5, sizeAttenuation: true, fog: false }));
  group.add(stars);
  return stars;
}

function label(text, lat, lon, size) {
  const d = dirFromLatLon(lat, lon);
  const sp = window.SC.makeLabel(text, { color: '#ffe9a8', size });
  sp.position.copy(d).multiplyScalar(R + 3e5);
  sp.material.depthTest = false;
  spin.add(sp);
  return sp;
}

function build(scene) {
  if (built) return group;
  built = true;
  buildTerrain();
  buildClouds();
  buildAtmosphere();
  // 大洲与地理标注（中文，修仙式命名）
  label('中州', 42, 95, 1.6e6);
  label('南荒', 1, 21, 1.4e6);
  label('西陆', 14, -78, 1.4e6);
  label('东海', 18, 160, 1.4e6);
  label('北冥', 84, 10, 1.2e6);
  label('南溟', -80, 20, 1.2e6);
  // 降落点（新手村）标注与标记
  const land = label(LAND.name, LAND.lat, LAND.lon, 9e5);
  // 将降落点旋转到 +Y，地表位于原点，便于从星球平滑降落到本地地图
  const q = new THREE.Quaternion().setFromUnitVectors(landDir, new THREE.Vector3(0, 1, 0));
  group.quaternion.copy(q);
  group.position.set(0, -landRadius, 0);
  group.visible = false;
  scene.add(group);
  buildStarsOnce(scene);
  return group;
}
let starsBuilt = false;
function buildStarsOnce(scene) { if (!starsBuilt) { starsBuilt = true; buildStars(scene); } }

function update(dt) {
  spinAngle = (spinAngle + dt * SPIN_RATE) % (Math.PI * 2);
  spin.rotation.y = spinAngle;
  if (clouds) clouds.rotation.y += dt * 0.004;
}
// 降落点在世界坐标中的表面法线（用于计算该点的太阳高度）
function landNormal() {
  const v = landDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spinAngle);
  return v.applyQuaternion(group.quaternion);
}

window.PLANET = {
  get spinAngle() { return spinAngle; }, setSpin(a) { spinAngle = a; spin.rotation.y = a; }, landNormal, PLANET_DAY_SECONDS,
  R, EXAG, LAND, landRadius,
  build, update,
  get group() { return group; },
  get center() { return group.position; },
  elevAt, fieldAt, dirFromLatLon, latLonFromDir, landElev,
};
})();
