/* NPC 决策（效用函数，纯函数，无渲染依赖，可在 Node 中单元测试）
 * 每个行为按当前需求打分，取分数最高者执行。分数相同时按优先级（先列出者优先）。
 *
 * 妖兽：
 *   逃跑：生命低于 25% 时强烈逃离（优先）
 *   返回领地：离开领地过远
 *   捕猎：饥饿（精力低）且英雄在警戒范围内、自身状态良好
 *   休息：精力低；英雄靠近时无法安心休息
 *   游荡：默认
 * 村民（按太阳高度作息）：
 *   躲避：妖兽在身边
 *   夜间回家睡觉；夜里不在家则回家
 *   白天去工作地点；已在工作地点则工作
 */
(function (root) {
  'use strict';

  // 取分数最高的行为；同分时取列表中靠前者
  function pick(scores) {
    let best = null, bestU = -Infinity;
    for (const [name, u] of scores) {
      if (u > bestU + 1e-9) { best = name; bestU = u; }
    }
    return { action: best, utility: bestU };
  }

  function chooseMonsterAction(s) {
    // s: { hpFrac 0..1, energy 0..1, heroDist, aggro, distHome, territory }
    const hungry = 1 - s.energy;
    const heroNear = s.heroDist < s.aggro;
    const scores = [
      ['flee', s.hpFrac < 0.25 ? 0.95 : (s.hpFrac < 0.4 && heroNear ? 0.3 : 0)],
      ['return', s.distHome > s.territory ? 0.85 : 0],
      ['hunt', (s.heroDist < s.aggro * 2 && s.hpFrac >= 0.5) ? 0.6 + 0.3 * hungry : 0],
      ['rest', s.energy < 0.3 ? (heroNear ? 0.1 : 0.7) : 0],
      ['wander', 0.3 + 0.3 * s.energy],
    ];
    return pick(scores).action;
  }

  function chooseVillagerAction(s) {
    // s: { sunElev -1..1, distHome, distWork, atHome(bool), atWork(bool), predatorNear(bool) }
    const night = s.sunElev < -0.2;
    const day = s.sunElev > 0.05;
    const scores = [
      ['flee', s.predatorNear ? 0.95 : 0],
      ['sleep', night && s.atHome ? 0.9 : 0],
      ['walk_home', night && !s.atHome ? 0.8 : 0],
      ['work', day && s.atWork ? 0.7 : 0],
      ['walk_work', day && !s.atWork ? 0.7 : 0],
      ['idle', 0.1],
    ];
    return pick(scores).action;
  }

  const api = { chooseMonsterAction, chooseVillagerAction };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NPCAI = api;
})(typeof window !== 'undefined' ? window : globalThis);
