/* 地质事件模型（纯函数，无渲染依赖，可在 Node 中单元测试）
 * 地震因果链：
 *   板块运动使断层应力持续累积（加载速率）
 *   应力达到断层强度 → 破裂，应力降至残余值
 *   应力降 Δσ 与断层面积 A 决定滑移量 D，再得地震矩 M0 = μ·A·D
 *   矩震级 Mw = (2/3)·(log10 M0 − 9.1)（Hanks & Kanamori）
 * 海啸因果链：
 *   海底（水下）大地震 Mw ≥ 7 使海底竖向位移，带动海面（初始波高 ≈ 位移的一半，取为简化假设）
 *   浅水波速 c = √(g·h)；到达时间 = 距离 / c
 *   波高随距离按 1/√r 衰减；进入浅滩时按格林定律增大：A ∝ h^(−1/4)
 * 单位：Pa、m、s、kg。μ 取 30 GPa（岩石剪切模量），g 取 9.81 m/s²。
 */
(function (root) {
  'use strict';

  const MU = 3e10;             // 剪切模量 Pa
  const G = 9.81;              // 重力加速度 m/s²
  const ECCENTRIC_C = 7 * Math.PI / 16;   // 圆形破裂面的应力降系数（Eshelby）
  const TSUNAMI_MW = 7.0;      // 产生海啸的最小矩震级（经验阈值）

  // 断层：加载速率（Pa/s）、强度（Pa）、残余应力（Pa）、破裂面积（m²）
  function createFault({ loadRate, strength, residual, area }) {
    return { loadRate, strength, residual, area, stress: residual, events: 0 };
  }

  // 由应力降求滑移量 D 与地震矩 M0，再求矩震级
  function magnitudeFromStressDrop(stressDrop, area) {
    if (stressDrop <= 0) return 0;
    const D = stressDrop * Math.sqrt(area) / (ECCENTRIC_C * MU);
    const M0 = MU * area * D;
    return (2 / 3) * (Math.log10(M0) - 9.1);
  }

  // 推进断层：应力累积，超过强度则破裂。返回 { fault, quake }，quake 为 null 或 { Mw, slip, time }
  function stepFault(fault, dt) {
    const f = Object.assign({}, fault);
    f.stress += f.loadRate * dt;
    if (f.stress < f.strength) return { fault: f, quake: null };
    const drop = f.stress - f.residual;
    const Mw = magnitudeFromStressDrop(drop, f.area);
    const slip = drop * Math.sqrt(f.area) / (ECCENTRIC_C * MU);
    f.stress = f.residual;
    f.events += 1;
    return { fault: f, quake: { Mw, slip } };
  }

  // 海啸：是否产生（水下且 Mw ≥ 7）
  function tsunamiGenerated(quake, underwater) {
    return !!(quake && underwater && quake.Mw >= TSUNAMI_MW);
  }

  // 浅水波速
  function waveSpeed(depth) { return Math.sqrt(G * Math.max(depth, 0)); }

  // 到达时间（取沿途水深一致的近似）
  function arrivalTime(distance, depth) {
    const c = waveSpeed(depth);
    return c > 0 ? distance / c : Infinity;
  }

  // 海啸在深水中传播到距离 d 处的波高（1/√r 衰减），再按格林定律在浅滩放大
  //   eta0：源区初始波高（m），r0：源区尺度（m），d：传播距离（m）
  //   hDeep：深水水深（m），hHere：当地水深（m）
  function tsunamiHeight(eta0, r0, d, hDeep, hHere) {
    const offshore = eta0 * Math.sqrt(r0 / Math.max(d, r0));
    const hd = Math.max(hDeep, 1), hh = Math.max(hHere, 0.5);
    return offshore * Math.pow(hd / hh, 0.25);
  }

  // 初始海面波高：取海底竖向位移的一半（简化假设）
  function initialWaveFromSlip(slip) { return 0.5 * slip; }

  const api = { MU, G, TSUNAMI_MW, createFault, magnitudeFromStressDrop, stepFault, tsunamiGenerated, waveSpeed, arrivalTime, tsunamiHeight, initialWaveFromSlip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GEO = api;
})(typeof window !== 'undefined' ? window : globalThis);
