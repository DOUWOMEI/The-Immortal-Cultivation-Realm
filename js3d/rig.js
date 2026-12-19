/* ============================================================
   主角骨骼模型（程序化建模 + 骨骼绑定）
   依据参考图的造型：深蓝道袍、金色镶边、宽袖、玉簪、高髻、玉光长剑。
   说明：这是按参考图的配色与服饰比例程序化搭建的风格化模型，
        并非从单张图片做三维重建（重建需要神经网络推理，本环境不可用）。
   骨骼层级：hips → spine → chest → (head | armR → foreR → sword | armL → foreL)
                     hips → legR → shinR ; hips → legL → shinL
   ============================================================ */
(function () {
'use strict';
const THREE = window.THREE;

function mat(color, o) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide }, o || {}));
}

function capsule(r, len, m) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m);
  mesh.castShadow = true;
  return mesh;
}

function lathe(points, m, seg = 28) {
  const pts = points.map(([r, y]) => new THREE.Vector2(r, y));
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, seg), m);
  mesh.castShadow = true;
  return mesh;
}

function buildHero() {
  const M = {
    robe: mat(0x23356e, { roughness: 0.5, metalness: 0.08 }),
    robeDark: mat(0x141f40, { roughness: 0.6 }),
    gold: mat(0xd9b24a, { roughness: 0.28, metalness: 0.9 }),
    skin: mat(0xe9c3a1, { roughness: 0.5 }),
    hair: mat(0x0b0b11, { roughness: 0.35 }),
    jade: mat(0x7fe8c8, { roughness: 0.2, metalness: 0.1, emissive: 0x1f9a7c, emissiveIntensity: 0.7 }),
    boot: mat(0x1b1b24, { roughness: 0.7 }),
    steel: mat(0xdfe8f2, { roughness: 0.18, metalness: 0.95, emissive: 0x2a5a7a, emissiveIntensity: 0.35 }),
    eye: mat(0x101010, { roughness: 0.3 }),
  };

  const root = new THREE.Group();

  // 骨盆与道袍下摆（下摆不遮住腿，保证步伐可见）
  const hips = new THREE.Group();
  hips.position.set(0, 0.95, 0);
  root.add(hips);
  hips.add(lathe([[0.2, 0.04], [0.23, -0.02], [0.3, -0.25], [0.36, -0.5]], M.robe));
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.024, 8, 36), M.gold);
  belt.rotation.x = Math.PI / 2; belt.position.y = 0.02;
  hips.add(belt);
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.02), M.jade);
  sash.position.set(0.0, -0.1, 0.21);
  hips.add(sash);

  // 腿（大腿 → 膝 → 小腿 → 靴）
  function leg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, -0.02, 0);
    hips.add(hip);
    hip.add(capsule(0.085, 0.36, M.robeDark).translateY(-0.23));
    const knee = new THREE.Group();
    knee.position.set(0, -0.46, 0);
    hip.add(knee);
    knee.add(capsule(0.07, 0.34, M.robeDark).translateY(-0.2));
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.26), M.boot);
    boot.position.set(0, -0.42, 0.05);
    boot.castShadow = true;
    knee.add(boot);
    return { hip, knee };
  }
  const legR = leg(-1), legL = leg(1);

  // 躯干（道袍上衣，腰部收窄、肩部宽阔）
  const spine = new THREE.Group();
  spine.position.set(0, 0.05, 0);
  hips.add(spine);
  spine.add(lathe([[0.19, 0.0], [0.18, 0.18], [0.21, 0.36], [0.23, 0.46]], M.robe));
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 8, 30), M.gold);
  collar.rotation.x = Math.PI / 2; collar.position.y = 0.44;
  spine.add(collar);
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.02), M.robeDark);
  front.position.set(0, 0.22, 0.2);
  spine.add(front);

  const chest = new THREE.Group();
  chest.position.set(0, 0.42, 0);
  spine.add(chest);

  // 颈、头、发髻、玉簪
  const head = new THREE.Group();
  head.position.set(0, 0.2, 0);
  chest.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.125, 28, 20), M.skin);
  face.position.y = 0.09; face.castShadow = true;
  head.add(face);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 14), M.skin);
  neck.position.y = -0.02;
  head.add(neck);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.135, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), M.hair);
  cap.position.y = 0.11; cap.scale.set(1, 0.9, 1.05);
  head.add(cap);
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 14), M.hair);
  bun.position.set(0, 0.25, -0.03);
  head.add(bun);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.34, 8), M.jade);
  pin.rotation.z = Math.PI / 2.6; pin.position.set(0.02, 0.26, -0.02);
  head.add(pin);
  for (const sx of [-0.045, 0.045]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), M.eye);
    eye.position.set(sx, 0.1, 0.115);
    head.add(eye);
  }
  // 长发与披风飘带（两侧）
  for (const sx of [-1, 1]) {
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.5), mat(0x3d5fb0, { side: THREE.DoubleSide, roughness: 0.5 }));
    ribbon.position.set(sx * 0.2, -0.2, -0.12);
    ribbon.rotation.set(0.1, sx * 0.25, sx * 0.15);
    chest.add(ribbon);
  }

  // 手臂：肩 → 肘 → 腕（宽袖）
  function arm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.25, -0.04, 0);
    chest.add(shoulder);
    shoulder.add(capsule(0.065, 0.2, M.robe).translateY(-0.14));
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);
    shoulder.add(elbow);
    elbow.add(capsule(0.055, 0.2, M.robe).translateY(-0.13));
    elbow.add(lathe([[0.07, -0.02], [0.13, -0.2], [0.16, -0.33]], M.robe, 20).translateY(0.0));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), M.skin);
    hand.position.y = -0.37;
    elbow.add(hand);
    return { shoulder, elbow, hand };
  }
  const armR = arm(-1), armL = arm(1);

  // 长剑（右手）：护手、剑身（玉光）、剑柄与玉饰
  const sword = new THREE.Group();
  sword.position.set(0, -0.37, 0.0);
  armR.elbow.add(sword);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 10), mat(0x2a1d14, { roughness: 0.8 }));
  grip.position.y = -0.1;
  sword.add(grip);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.05), M.gold);
  guard.position.y = 0.01;
  sword.add(guard);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.95, 0.008), M.steel);
  blade.position.y = -0.5;
  blade.castShadow = true;
  sword.add(blade);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), M.jade);
  pommel.position.y = 0.12;
  sword.add(pommel);

  const rig = {
    root, hips, spine, chest, head,
    armR: armR.shoulder, foreR: armR.elbow,
    armL: armL.shoulder, foreL: armL.elbow,
    legR: legR.hip, shinR: legR.knee, legL: legL.hip, shinL: legL.knee,
    sword,
  };
  applyPose(rig, IDLE);
  return rig;
}

// 姿态：所有角度单位为弧度；数组为 [x, y, z]
const IDLE = {
  bob: 0, lean: 0, spine: 0.02, head: -0.03,
  armR: [-0.12, 0, -0.14], foreR: -0.45,
  armL: [0.1, 0, 0.16], foreL: -0.25,
  legR: 0, shinR: 0, legL: 0, shinL: 0,
};

function applyPose(rig, p) {
  rig.hips.position.y = 0.95 + (p.bob || 0);
  rig.spine.rotation.x = p.lean || 0;
  rig.spine.rotation.z = (p.sideZ || 0);
  rig.spine.rotation.x += p.spine || 0;
  rig.head.rotation.x = p.head || 0;
  rig.head.rotation.y = p.headY || 0;
  rig.armR.rotation.set(...p.armR);
  rig.foreR.rotation.x = p.foreR;
  rig.armL.rotation.set(...p.armL);
  rig.foreL.rotation.x = p.foreL;
  rig.legR.rotation.x = p.legR;
  rig.shinR.rotation.x = p.shinR;
  rig.legL.rotation.x = p.legL;
  rig.shinL.rotation.x = p.shinL;
}

window.RIG = { buildHero, applyPose, IDLE };
})();
