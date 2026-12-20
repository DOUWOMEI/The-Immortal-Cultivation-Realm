(function () {
'use strict';
/* ============================================================
   3D 场景构建（Three.js）：地形、天空、建筑、植被、角色与妖兽
   全部为程序化生成，不依赖外部模型或贴图文件。
   1 单位 = 1 米。
   ============================================================ */
const THREE = window.THREE;

/* ---------- 随机数与噪声 ---------- */
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// 2D 梯度噪声（Perlin 风格），输出约 [-1, 1]
function makeNoise(seed) {
  const r = rng(seed);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const P = new Uint8Array(512);
  for (let i = 0; i < 512; i++) P[i] = perm[i & 255];
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y) => ((h & 1) ? x : -x) + ((h & 2) ? y : -y);
  return (x, y) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = fade(xf), v = fade(yf);
    const aa = P[P[X] + Y], ab = P[P[X] + Y + 1], ba = P[P[X + 1] + Y], bb = P[P[X + 1] + Y + 1];
    return lerp(
      lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u),
      lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u), v);
  };
}

const noise = makeNoise(20261219);

/* 地面高度：中央广场平整，外围起伏 */
// 区域可替换的地形高度函数（如云岚星的陨石坑地形）；为空时使用默认山丘地形
let heightOverride = null;
function setHeightOverride(fn) { heightOverride = fn || null; }
function groundHeight(x, z, flatRadius = 18) {
  if (heightOverride) return heightOverride(x, z);
  const d = Math.hypot(x, z);
  const flat = Math.min(1, Math.max(0, (d - flatRadius) / 30));
  const hills = (noise(x * 0.025, z * 0.025) * 2.2 + noise(x * 0.07, z * 0.07) * 0.5);
  return hills * flat;
}

/* ---------- 材质缓存 ---------- */
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.02, ...opts }));
  return matCache.get(key);
}

/* ---------- 天空穹顶（渐变 + 太阳光晕） ---------- */
function makeSky(sunDir) {
  const geo = new THREE.SphereGeometry(500, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenith: { value: new THREE.Color(0x2f6291) },
      horizon: { value: new THREE.Color(0xe9d7ae) },
      sunDir: { value: sunDir.clone().normalize() },
      sunColor: { value: new THREE.Color(0xfff1d0) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 zenith; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor;
      varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(horizon, zenith, pow(h, 0.55));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        col += sunColor * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.25);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  return new THREE.Mesh(geo, material);
}

/* ---------- 地面分块（流式加载用）：覆盖 [x0, x0+size] × [z0, z0+size] ---------- */
function makeGroundChunk(x0, z0, size, seg, colors) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(x0 + size / 2, 0, z0 + size / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c1 = new THREE.Color(colors.grassA), c2 = new THREE.Color(colors.grassB);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, groundHeight(x, z));
    const n = noise(x * 0.06 + 31, z * 0.06 - 17) * 0.5 + 0.5;
    tmp.copy(c1).lerp(c2, n);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  m.receiveShadow = true;
  return m;
}

/* ---------- 地面（顶点着色 + 起伏） ---------- */
function makeGround(W, H, colors) {
  const seg = 140;
  const geo = new THREE.PlaneGeometry(W, H, seg, Math.round(seg * H / W));
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c1 = new THREE.Color(colors.grassA), c2 = new THREE.Color(colors.grassB), road = new THREE.Color(colors.road), plaza = new THREE.Color(colors.plaza);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, groundHeight(x, z));
    const n = noise(x * 0.06 + 31, z * 0.06 - 17) * 0.5 + 0.5;
    tmp.copy(c1).lerp(c2, n);
    const dPlaza = Math.hypot(x, z);
    if (dPlaza < 13) tmp.lerp(plaza, 1 - Math.max(0, (dPlaza - 10) / 3));
    if (Math.abs(z) < 2.6 && x > 14) tmp.lerp(road, 0.85);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  m.receiveShadow = true;
  return m;
}

/* ---------- 草丛（实例化，性能友好） ---------- */
function makeGrass(count, W, H, seed = 7) {
  const r = rng(seed);
  const geo = new THREE.ConeGeometry(0.09, 0.55, 3, 1);
  geo.translate(0, 0.27, 0);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x5f9a45, roughness: 0.9 }), count);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = (r() - 0.5) * W, z = (r() - 0.5) * H;
    if (Math.hypot(x, z) < 12) { dummy.scale.setScalar(0); }
    else dummy.scale.set(0.6 + r() * 0.8, 0.7 + r() * 0.9, 0.6 + r() * 0.8);
    dummy.position.set(x, groundHeight(x, z), z);
    dummy.rotation.set(0, r() * Math.PI * 2, 0);
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    c.setHSL(0.22 + r() * 0.05, 0.45, 0.28 + r() * 0.12);
    m.setColorAt(i, c);
  }
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.receiveShadow = true;
  return m;
}

/* ---------- 碰撞体登记 ---------- */
class World3D {
  constructor(root) { this.root = root; this.colliders = []; }
  // h > 0 表示可攀爬的顶面高度（岩石）；h = 0 表示不可站立的实体障碍
  // rect（可选）：{ hw, hd, rot } 矩形体块，用于房屋的精确墙体与平顶碰撞
  addCollider(x, z, r, h = 0, rect = null) { this.colliders.push({ x, z, r, h, rect }); }
}

/* ---------- 房屋（墙体 + 金字塔屋顶 + 发光窗户） ---------- */
function addHouse(world, x, z, { w = 6, d = 5, h = 3.2, wall = 0xd9c9a3, roof = 0x3b4a5e, rot = 0, lit = true } = {}) {
  const g = new THREE.Group();
  const base = groundHeight(x, z);
  g.position.set(x, base, z);
  g.rotation.y = rot;
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(wall, { roughness: 0.9 }));
  walls.position.y = h / 2; walls.castShadow = true; walls.receiveShadow = true;
  g.add(walls);
  // 平顶露台：屋顶是可站立的平台，四周矮栏（可攀爬）
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.25, d + 0.2), mat(roof, { roughness: 0.6 }));
  slab.position.y = h + 0.125; slab.castShadow = true; slab.receiveShadow = true;
  g.add(slab);
  const railMat = mat(roof, { roughness: 0.6 });
  const rail = (bw, bd, px, pz) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.5, bd), railMat);
    m.position.set(px, h + 0.5, pz); m.castShadow = true;
    g.add(m);
  };
  rail(w + 0.2, 0.16, 0, d / 2 + 0.02); rail(w + 0.2, 0.16, 0, -d / 2 - 0.02);
  rail(0.16, d + 0.2, w / 2 + 0.02, 0); rail(0.16, d + 0.2, -w / 2 - 0.02, 0);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.9, 0.1), mat(0x4a2f1c, { roughness: 0.8 }));
  door.position.set(0, 0.95, d / 2 + 0.03);
  g.add(door);
  if (lit) {
    const winMat = new THREE.MeshStandardMaterial({ color: 0x2a2014, emissive: 0xffb45c, emissiveIntensity: 1.6, roughness: 0.4 });
    for (const sx of [-w * 0.28, w * 0.28]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.08), winMat);
      win.position.set(sx, h * 0.6, d / 2 + 0.04);
      g.add(win);
    }
  }
  world.root.add(g);
  world.addCollider(x, z, Math.max(w, d) * 0.55, h, { hw: w / 2, hd: d / 2, rot });
  return g;
}

/* ---------- 树（低多边形球冠 + 树干） ---------- */
function addTree(world, x, z, s = 1, seed = 0) {
  const r = rng(seed + 1);
  const g = new THREE.Group();
  g.position.set(x, groundHeight(x, z), z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.25 * s, 2.6 * s, 8), mat(0x5a3b22, { roughness: 1 }));
  trunk.position.y = 1.3 * s; trunk.castShadow = true;
  g.add(trunk);
  const leaf = [0x2f6b35, 0x3d7d3e, 0x2a5c33][Math.floor(r() * 3)];
  for (let i = 0; i < 2; i++) {
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry((1.7 - i * 0.45) * s, 1), mat(leaf, { flatShading: true, roughness: 0.85 }));
    c.position.y = (2.8 + i * 1.1) * s;
    c.position.x = (r() - 0.5) * 0.4 * s;
    c.castShadow = true; c.receiveShadow = true;
    g.add(c);
  }
  world.root.add(g);
  world.addCollider(x, z, 0.5 * s);
}

/* ---------- 岩石 ---------- */
function addRock(world, x, z, s = 1, seed = 0) {
  const r = rng(seed + 9);
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 * s, 0), mat(0x6e6a64, { flatShading: true, roughness: 0.95 }));
  m.position.set(x, groundHeight(x, z) + 0.35 * s, z);
  m.rotation.set(r() * 3, r() * 3, r() * 3);
  m.scale.set(1, 0.7 + r() * 0.4, 1);
  m.castShadow = true; m.receiveShadow = true;
  world.root.add(m);
  world.addCollider(x, z, 0.8 * s, 1.1 * s);
}

/* ---------- 石灯（发光 + 点光源） ---------- */
function addLantern(world, x, z, pointLights = true) {
  const g = new THREE.Group();
  g.position.set(x, groundHeight(x, z), z);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.6, 10), mat(0x4b4a48, { roughness: 0.7 }));
  post.position.y = 1.3; post.castShadow = true;
  g.add(post);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa640, emissiveIntensity: 2.4 }));
  glow.position.y = 2.8;
  g.add(glow);
  if (pointLights) {
    const pl = new THREE.PointLight(0xffa955, 14, 16, 1.6);
    pl.position.y = 2.8; pl.castShadow = false;
    g.add(pl);
  }
  world.root.add(g);
  world.addCollider(x, z, 0.3);
}

/* ---------- 传送阵（发光环 + 竖光柱） ---------- */
function addPortal(world, x, z, color = 0x38bdf8) {
  const g = new THREE.Group();
  g.position.set(x, groundHeight(x, z) + 0.05, z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.12, 12, 48), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.15;
  g.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.06;
  g.add(disc);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 9, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.position.y = 4.5;
  g.add(beam);
  g.userData.ring = ring;
  world.root.add(g);
  return g;
}

/* ---------- 木桩 / 练功假人 ---------- */
function addDummy(world, x, z) {
  const g = new THREE.Group();
  g.position.set(x, groundHeight(x, z), z);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 2.2, 10), mat(0x6b4a2b, { roughness: 0.9 }));
  post.position.y = 1.1; post.castShadow = true;
  g.add(post);
  const bodyM = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.1, 12), mat(0xb08a4e, { roughness: 0.9 }));
  bodyM.position.y = 1.5; bodyM.castShadow = true;
  g.add(bodyM);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), mat(0xb08a4e, { roughness: 0.9 }));
  head.position.y = 2.5; head.castShadow = true;
  g.add(head);
  world.root.add(g);
  world.addCollider(x, z, 0.5);
}

/* ---------- 木栅栏（练武场围栏） ---------- */
function addFenceRing(world, cx, cz, radius, segments = 56, gaps = []) {
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius, z = cz + Math.sin(a) * radius;
    const skip = gaps.some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.12);
    if (skip) continue;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.5, 8), mat(0x6b4a2b, { roughness: 0.9 }));
    post.position.set(x, groundHeight(x, z) + 0.75, z);
    post.castShadow = true;
    world.root.add(post);
    world.addCollider(x, z, 0.25);
  }
  // 横梁（简化为一圈细环）
  const rail = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.06, 6, 96), mat(0x5a3c22, { roughness: 0.9 }));
  rail.rotation.x = Math.PI / 2; rail.position.y = 1.2;
  world.root.add(rail);
}

/* ---------- 草地光尘（上升的萤火） ---------- */
function makeEmbers(count, color = 0xffd27a) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const r = rng(99);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (r() - 0.5) * 80; pos[i * 3 + 1] = r() * 8; pos[i * 3 + 2] = (r() - 0.5) * 80;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.12, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  m.userData.seed = pos;
  return m;
}

/* ---------- 文字标签（精灵，始终面向相机） ---------- */
function makeLabel(text, { color = '#f5f5f5', bg = 'rgba(8,10,16,0.62)', size = 2.2 } = {}) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.beginPath(); x.roundRect(8, 24, 496, 80, 18); x.fill();
  x.fillStyle = color;
  x.font = '600 52px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(size, size / 4, 1);
  return s;
}

/* ---------- 伤害数字（短暂显示后消失） ---------- */
function makeDamageText(text, color = '#ffd27a') {
  const s = makeLabel(text, { color, bg: 'rgba(0,0,0,0)', size: 1.4 });
  s.material.depthTest = false;
  return s;
}

/* ---------- 角色（程序化人形，原点在脚底） ---------- */
function makeFigure({ robe = 0x2b3a67, accent = 0xd4af37, hair = 0x101014, skin = 0xe6bf98, scale = 1, sword = false } = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const robeM = mat(robe, { roughness: 0.7, metalness: 0.05 });
  const skinM = mat(skin, { roughness: 0.55 });
  const hairM = mat(hair, { roughness: 0.4, metalness: 0.1 });
  const accM = mat(accent, { roughness: 0.3, metalness: 0.85 });

  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.05, 24, 1, true), robeM);
  skirt.position.y = 0.52; skirt.castShadow = true;
  body.add(skirt);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.52, 6, 14), robeM);
  torso.position.y = 1.25; torso.castShadow = true;
  body.add(torso);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.028, 8, 28), accM);
  sash.rotation.x = Math.PI / 2; sash.position.y = 1.02;
  body.add(sash);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 8, 24), accM);
  collar.rotation.x = Math.PI / 2; collar.position.y = 1.62;
  body.add(collar);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 18), skinM);
  head.position.y = 1.9; head.castShadow = true;
  body.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM);
  cap.position.y = 1.93; cap.castShadow = true;
  body.add(cap);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), hairM);
  knot.position.set(0, 2.14, -0.06);
  body.add(knot);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), accM);
  pin.rotation.z = Math.PI / 2.4; pin.position.set(0, 2.16, -0.06);
  body.add(pin);

  const arms = {};
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.28, 1.5, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.42, 4, 10), robeM);
    arm.position.y = -0.27; arm.castShadow = true;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), skinM);
    hand.position.y = -0.56;
    pivot.add(hand);
    body.add(pivot);
    arms[side < 0 ? 'L' : 'R'] = pivot;
    if (side > 0 && sword) {
      const hilt = new THREE.Group();
      hilt.position.set(0, -0.58, 0.02);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8), mat(0x2a1d14, { roughness: 0.8 }));
      grip.position.y = -0.05;
      hilt.add(grip);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.04), accM);
      guard.position.y = 0.06;
      hilt.add(guard);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.95, 0.008), new THREE.MeshStandardMaterial({ color: 0xdfe8f2, metalness: 0.95, roughness: 0.18, emissive: 0x2a4a6a, emissiveIntensity: 0.25 }));
      blade.position.y = 0.55;
      hilt.add(blade);
      pivot.add(hilt);
      pivot.userData.sword = hilt;
    }
  }
  root.scale.setScalar(scale);
  return { group: root, body, arms, head };
}

/* ---------- 妖兽（按属性着色，按境界放大） ---------- */
const ELEMENT_COLOR = { '木': 0x4caf50, '土': 0x9c7a4a, '水': 0x3fa9d6, '火': 0xe65a3a, '金': 0xe0c060 };
function makeBeast(monster) {
  const col = ELEMENT_COLOR[monster.el] || 0x888888;
  const scale = 0.75 + monster.realm * 0.35 + (monster.boss ? 0.5 : 0);
  const root = new THREE.Group();
  const bodyM = mat(col, { roughness: 0.7, metalness: 0.05 });
  const darkM = mat(0x1d1a18, { roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.6, 22, 16), bodyM);
  body.scale.set(1.0, 0.75, 1.5);
  body.position.y = 0.6; body.castShadow = true;
  root.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), bodyM);
  head.position.set(0, 0.95, 0.95); head.castShadow = true;
  root.add(head);
  for (const sx of [-0.12, 0.12]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff7a5a, emissiveIntensity: 2.5 }));
    eye.position.set(sx, 1.05, 1.24);
    root.add(eye);
  }
  for (const [x, z] of [[-0.42, 0.55], [0.42, 0.55], [-0.42, -0.55], [0.42, -0.55]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.55, 8), darkM);
    leg.position.set(x, 0.27, z); leg.castShadow = true;
    root.add(leg);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 8), bodyM);
  tail.position.set(0, 0.9, -1.05); tail.rotation.x = -Math.PI / 3;
  root.add(tail);
  if (monster.boss) {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 6), mat(0xf5d76e, { metalness: 0.7, roughness: 0.3 }));
    crest.position.set(0, 1.45, 0.8);
    root.add(crest);
  }
  root.scale.setScalar(scale);
  return { group: root, scale, body, head };
}

/* ---------- 引导光环（脚下，随属性着色） ---------- */
function makeAura(color, radius = 0.9) {
  const m = new THREE.Mesh(new THREE.RingGeometry(radius * 0.82, radius, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.04;
  return m;
}

/* ---------- AI 美术精灵（三维空间中的公告牌 / 剪影贴图） ---------- */
const _texCache = {};
const _spriteWaiters = {};
function artTexture(key) {
  if (_texCache[key]) return _texCache[key];
  const t = new THREE.Texture();
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  _texCache[key] = t;
  const img = new Image();
  img.onload = () => {
    t.image = img; t.needsUpdate = true;
    (_spriteWaiters[key] || []).forEach(fn => fn(img.naturalWidth / img.naturalHeight));
  };
  img.src = (window.ART && window.ART[key]) || '';
  return t;
}
const _matCache = {};
function artMaterial(key) {
  if (_matCache[key]) return _matCache[key];
  const m = new THREE.SpriteMaterial({ map: artTexture(key), alphaTest: 0.45, transparent: false, depthWrite: true });
  _matCache[key] = m;
  return m;
}
// 精灵：底部中心为锚点，高度 h（米），宽度按贴图比例自适应
function artSprite(key, h) {
  const sp = new THREE.Sprite(artMaterial(key));
  sp.center.set(0.5, 0);
  sp.userData.baseY = h;
  const apply = aspect => sp.scale.set(h * aspect, h, 1);
  const tex = _texCache[key];
  const known = tex && tex.image && tex.image.naturalWidth ? tex.image.naturalWidth / tex.image.naturalHeight : null;
  if (known) apply(known); else { apply(0.7); (_spriteWaiters[key] = _spriteWaiters[key] || []).push(apply); }
  return sp;
}
function groundDisc(r, opacity = 0.35) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02;
  return m;
}

// 精灵树（松柏类灵树）
function addSpriteTree(world, x, z, s = 1, key = 'tree_spirit_pine') {
  const g = new THREE.Group();
  g.position.set(x, groundHeight(x, z), z);
  const sp = artSprite(key, 7.5 * s);
  g.add(sp);
  g.add(groundDisc(1.2 * s, 0.28));
  world.root.add(g);
  return g;
}

// 妖兽精灵：带阴影与朝向感，返回值结构与 makeBeast 一致
function makeSpriteBeast(monster) {
  const scale = 0.85 + monster.realm * 0.35 + (monster.boss ? 0.45 : 0);
  const h = 2.4 * scale;
  const root = new THREE.Group();
  const sp = artSprite('mon_' + monster.id, h);
  root.add(sp);
  root.add(groundDisc(0.9 * scale, 0.4));
  return { group: root, scale, body: sp, head: sp, baseY: 0, height: h };
}

// 主角精灵：返回结构兼容原 makeFigure（arms 为占位，无骨骼动画）
function makeSpriteHero() {
  const root = new THREE.Group();
  const sp = artSprite('hero_xianxia', 1.95);
  root.add(sp);
  root.add(groundDisc(0.5, 0.4));
  const dummy = () => ({ rotation: { x: 0 } });
  return { group: root, body: sp, head: sp, arms: { L: dummy(), R: dummy() }, sprite: sp };
}

window.SC = { makeGroundChunk, setHeightOverride, addSpriteTree, makeSpriteBeast, makeSpriteHero, rng, makeNoise, groundHeight, mat, makeSky, makeGround, makeGrass, World3D, addHouse, addTree, addRock, addLantern, addPortal, addDummy, addFenceRing, makeEmbers, makeLabel, makeDamageText, makeFigure, makeBeast, makeAura };
})();
