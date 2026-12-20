/* 物理核心（纯函数，无渲染依赖，可在 Node 中单元测试）
 * 单位：米、秒、千克。重力取 22 m/s²，兼顾手感与可读性。
 * 冲击伤害 = 0.5 · 质量 · 速度² · 系数（动能换算），再按目标硬度折减。 */
(function (root) {
  'use strict';

  const GRAVITY = 22;
  const KE_TO_DAMAGE = 0.06;      // 动能到伤害的换算系数
  const THROW_MIN = 6, THROW_MAX = 20; // 投掷初速 m/s
  const CHARGE_TIME = 1.2;        // 蓄力满所需秒数

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // 竖直方向：y 为离地高度，floor 为支撑面高度（默认地面）。落地时返回落地速度（负值），否则返回 0
  function stepVertical(b, dt, gravity = GRAVITY, floor = 0) {
    b.vy -= gravity * dt;
    b.y += b.vy * dt;
    if (b.y <= floor) {
      b.y = floor;
      const landed = b.vy;
      b.vy = 0;
      return landed < -0.01 ? landed : 0;
    }
    return 0;
  }

  // 冲击伤害：动能 × 系数，至少 1 点
  function impactDamage(mass, speed) {
    return Math.max(1, Math.round(0.5 * mass * speed * speed * KE_TO_DAMAGE));
  }

  // 投掷初速：蓄力越久越快（线性插值，封顶）
  function throwSpeed(chargeSeconds) {
    return THROW_MIN + (THROW_MAX - THROW_MIN) * clamp(chargeSeconds / CHARGE_TIME, 0, 1);
  }

  // 水平摩擦：指数衰减，地面更粗糙、空中更滑
  function applyFriction(b, dt, grounded) {
    const k = Math.exp(-dt * (grounded ? 4.0 : 0.6));
    b.vx *= k; b.vz *= k;
  }

  // 圆形碰撞推出：返回是否发生了接触
  function pushOutCircle(p, cx, cz, r) {
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d >= r || d < 1e-4) return false;
    const push = r - d;
    p.x += (dx / d) * push;
    p.z += (dz / d) * push;
    return true;
  }

  const api = { GRAVITY, THROW_MIN, THROW_MAX, CHARGE_TIME, stepVertical, impactDamage, throwSpeed, applyFriction, pushOutCircle };
  root.PHYS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
