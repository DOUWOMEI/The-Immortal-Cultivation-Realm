// Headless logic tests for the 3D build's data and engine (no browser needed).
// Run: node tests/run.js
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const load = f => fs.readFileSync(path.join(root, f), 'utf8');

// Minimal browser shims so the pure-logic files can load in Node.
global.window = {};
const store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; },
};
const toasts = [];
global.toast = m => toasts.push(m);
global.document = { getElementById: () => ({ getContext: () => ({}), width: 1280, height: 720, style: {}, addEventListener(){}, getBoundingClientRect: () => ({left:0,top:0,width:1280,height:720}) }) };
global.addEventListener = () => {};
global.canvas = null;

// Load data + engine in one scope so `let P` is shared.
const code = load('js/data.js') + '\n' + load('js/engine.js') + `
;globalThis.__api = { REALMS, SCENES, QUESTS, NPCS, MONSTERS, SKILLS, ITEMS, ROOT_QUALITY, GOLDEN_FINGERS,
  combatPower, attrsFromCP, expNeed, wuxingMult, calcDamage, realmLabel, profLevel,
  newPlayer, recalcAttrs, gainExp, doBreakthrough, questProgress, addItem, removeItem,
  saveGame, loadGame, clearSave, setP: v => { P = v; }, getP: () => P, rollRoot,
  SECT_TASKS, acceptTask, claimTask, recordTaskKill, taskProgress, PROFESSIONS,
  attemptBreakthrough, breakthroughChance, migrateSave, atMaxRealm, MAX_REALM };
`;
new Function(code)();
const A = globalThis.__api;

let pass = 0, fail = 0;
function ok(cond, name){ if(cond){ pass++; } else { fail++; console.log('FAIL:', name); } }
function eq(a, b, name){ ok(JSON.stringify(a) === JSON.stringify(b), `${name} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }

// --- Data against the archive numbers ---
eq(A.REALMS.map(r => r.peak), [30,150,800,4000,20000,100000,500000,2500000,12000000], 'major realm peak combat power');
eq(A.combatPower(0,0), 10, 'Qi Refining layer 1 power');
eq(A.combatPower(0,8), 30, 'Qi Refining layer 9 power');
eq(A.combatPower(2,1), 440, 'Core Formation mid power (800*0.55)');
eq(A.attrsFromCP(100), {hp:800,mp:400,atk:150,def:100,spd:40,spi:50}, 'attribute conversion');
eq(A.wuxingMult('火','金'), 1.45, 'fire overcomes metal');
eq(A.wuxingMult('金','水'), 1.3, 'metal generates water');
eq(A.wuxingMult('水','金'), 1, 'water vs metal neutral');

// --- Scene graph ---
const seen = new Set(['village']); const q = ['village'];
while(q.length){ const s = q.shift(); A.SCENES[s].portals.forEach(p=>{
  ok(!!A.SCENES[p.to], `portal target exists: ${s} -> ${p.to}`);
  if(!seen.has(p.to)){ seen.add(p.to); q.push(p.to); } }); }
eq(Object.keys(A.SCENES).filter(k=>!seen.has(k)), [], 'every scene reachable from village');
Object.entries(A.SCENES).forEach(([k,s])=>{
  const pos = new Set(); s.portals.forEach(p=>{ const key=p.x+','+p.y; ok(!pos.has(key), `no overlapping portals in ${k}`); pos.add(key); });
});

// --- Quests ---
A.QUESTS.forEach(qq => { if(qq.target) ok(A.MONSTERS.some(m=>m.id===qq.target) || qq.target==='elder', `quest target valid: ${qq.id}`); });
A.setP(A.newPlayer('测试','山村孤儿',{qualityIdx:1,elements:['火'],strengths:[5]},A.GOLDEN_FINGERS[0]));
A.recalcAttrs();
A.getP().quests.active = 'q4';
A.questProgress('kill', 1, 'wolf');
eq(A.getP().quests.progress.q4 || 0, 0, 'dragon quest ignores wolf kills');
A.questProgress('kill', 1, 'dragon');
eq(A.getP().quests.done.includes('q4'), true, 'dragon quest completes on dragon kill');
eq(A.getP().quests.active, 'q5', 'quest advances to next act');

// --- Breakthrough progression ---
A.setP(A.newPlayer('测试','山村孤儿',{qualityIdx:5,elements:[],strengths:[]},A.GOLDEN_FINGERS[0]));
A.recalcAttrs();
let steps = 0;
while(A.getP().realm === 0 && steps < 50){ A.doBreakthrough(); steps++; }
eq([A.getP().realm, A.getP().stage], [1,0], 'Qi Refining 9 breaks into Foundation Establishment');
A.doBreakthrough(); A.doBreakthrough(); A.doBreakthrough();
eq([A.getP().realm, A.getP().stage], [1,3], 'stage counter advances within a realm');
eq(A.realmLabel(1,3), '筑基大圆满', 'realm label');
eq(A.expNeed(0,0), 90, 'first-stage experience need');

ok(/\p{Extended_Pictographic}/u.test(fs.readFileSync(path.join(root,'js/data.js'),'utf8')) === false, 'no emoji left in data.js');

// --- Damage: no attack collapses to 1 against a tough defender ---
const weak = A.calcDamage({atk:23,realm:0,stage:0,el:'火'}, {atk:0,def:500,realm:1,stage:0,el:'金'}, '金');
ok(weak.dmg > 1, 'heavy defense still lets a normal attack deal damage (got '+weak.dmg+')');
const strong = A.calcDamage({atk:100,realm:0,stage:0,el:'火'}, {atk:0,def:0,realm:0,stage:0,el:'土'}, '土');
ok(strong.dmg >= 100, 'undefended hit deals full attack');

// --- Sect tasks ---
A.setP(A.newPlayer('测试','山村孤儿',{qualityIdx:1,elements:['火'],strengths:[5]},A.GOLDEN_FINGERS[0]));
A.recalcAttrs();
eq(A.acceptTask('t1').ok, false, 'cannot accept task before joining sect');
A.getP().sect.joined = true; A.getP().sect.rank = 1;
A.recordTaskKill('wolf'); // kill before accepting must not count
eq(A.acceptTask('t1').ok, true, 'accept wolf task');
eq(A.acceptTask('t2').ok, false, 'second task blocked while one is active');
eq(A.taskProgress(), 0, 'pre-acceptance kills do not count');
A.recordTaskKill('boar');
eq(A.taskProgress(), 0, 'wrong monster does not count');
A.recordTaskKill('wolf'); A.recordTaskKill('wolf'); A.recordTaskKill('wolf');
eq(A.taskProgress(), 3, 'three wolf kills complete progress');
const stonesBefore = A.getP().stones;
eq(A.claimTask().ok, true, 'claim completed task');
eq([A.getP().sect.contrib, A.getP().stones - stonesBefore], [10, 40], 'task reward applied');
eq(A.getP().sect.active, null, 'task cleared after claim');
A.acceptTask('t3');
eq(A.claimTask().ok, false, 'herb task needs herbs');
A.addItem('herb_low', 5);
eq(A.claimTask().ok, true, 'herb task completes with 5 herbs');
eq(A.getP().inventory.herb_low || 0, 2, 'herbs consumed by herb task (starting 2 kept)');

// --- Tribulation: success, failure, pill, max-realm guard ---
const realRandom = Math.random;
function withRandom(v, fn){ Math.random = () => v; try { return fn(); } finally { Math.random = realRandom; } }
A.setP(A.newPlayer('测试','山村孤儿',{qualityIdx:1,elements:['火'],strengths:[5]},A.GOLDEN_FINGERS[0]));
A.recalcAttrs();
A.getP().exp = A.expNeed(0,0); A.getP().flags.breakReady = true;
const need0 = A.expNeed(0,0);
let r = withRandom(0.0, () => A.attemptBreakthrough());
eq([r.ok, A.getP().stage], [true, 1], 'tribulation success advances the stage');
A.getP().exp = A.expNeed(0,1); A.getP().flags.breakReady = true;
r = withRandom(0.999, () => A.attemptBreakthrough());
eq([r.ok, A.getP().stage, A.getP().exp, A.getP().flags.breakReady], [false, 1, Math.floor(A.expNeed(0,1)*0.6), false], 'failed tribulation keeps stage and drops experience to 60%');
A.getP().inventory.pill_break = 1;
A.getP().realm = 8; // high realm, below the 95% cap
eq(Math.round((A.breakthroughChance(true) - A.breakthroughChance(false))*100)/100, 0.2, 'break pill adds 20% chance');
A.getP().realm = 0;
A.getP().exp = A.expNeed(0,1); A.getP().flags.breakReady = true;
r = withRandom(0.0, () => A.attemptBreakthrough());
eq([r.pillUsed, A.getP().inventory.pill_break || 0], [true, 0], 'break pill is consumed automatically');
A.setP(A.newPlayer('测试','山村孤儿',{qualityIdx:1,elements:['火'],strengths:[5]},A.GOLDEN_FINGERS[0]));
A.getP().realm = A.MAX_REALM; A.getP().stage = 3;
eq(A.atMaxRealm(), true, 'final realm detected');
eq(A.attemptBreakthrough().maxed, true, 'cannot tribulate past the final realm');
ok(A.breakthroughChance(false) >= 0.5 && A.breakthroughChance(false) <= 0.95, 'chance stays within 50–95%');

// --- Old saves load with defaults filled in ---
const old = {name:'旧档', realm:2, stage:1, exp:10, sect:{joined:true, rank:2, contrib:30, tasksDone:1}, quests:{active:'q3', progress:{}, done:['q1','q2']}};
const migrated = A.migrateSave(old);
eq([migrated.name, migrated.realm, migrated.sect.contrib, migrated.sect.active === undefined ? 'missing' : 'present'], ['旧档', 2, 30, 'present'], 'old save keeps progress and gains new fields');
ok(Array.isArray(migrated.unlocked) && typeof migrated.inventory === 'object', 'missing top-level fields are filled');

// --- Player-facing labels never show internal asset keys ---
{
  let leaked = 0;
  Object.values(A.SCENES).forEach(s => { const tag = (s.desc||'').split(' · ').pop(); if(/^[A-Za-z_]+$/.test(tag)) leaked++; });
  eq(leaked, 0, 'every scene label uses Chinese descriptive text, not asset keys');
}

// --- Experience scales with the current system's spirit density ---
{
  A.setP(A.newPlayer('测试','山村孤儿',{qualityIdx:1,elements:['火'],strengths:[5]},A.GOLDEN_FINGERS[0]));
  A.recalcAttrs();
  A.getP().location.spiritMult = 1; A.getP().exp = 0; A.gainExp(100,'测试');
  const base = A.getP().exp;
  A.getP().location.spiritMult = 2; A.getP().exp = 0; A.gainExp(100,'测试');
  eq(A.getP().exp, base*2, 'a dense spiritual system doubles experience');
}

// --- Save / load roundtrip ---
A.saveGame();
const loaded = A.loadGame();
eq([loaded.name, loaded.realm, loaded.stage, loaded.sect.tasksDone], [A.getP().name, A.getP().realm, A.getP().stage, A.getP().sect.tasksDone], 'save roundtrip keeps progress');
A.clearSave(); eq(A.loadGame(), null, 'clearSave removes save');

// --- Root roll sanity ---
for(let i=0;i<200;i++){ const r=A.rollRoot(); if(r.elements.length<1||r.elements.length>5){ ok(false,'root element count'); break; } }
ok(true, 'root roll stays within 1–5 elements');

// --- UE5 scaffold: structure, UHT placement, include closure, no stray Chinese in code ---
{
  const ue = path.join(root, 'UE5');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  let proj = null;
  try { proj = JSON.parse(fs.readFileSync(path.join(ue, 'XiuXian.uproject'), 'utf8')); } catch (e) {}
  ok(!!proj, 'XiuXian.uproject is valid JSON');
  ok(!!proj && proj.Modules.some(m => m.Name === 'XiuXian'), 'project declares the XiuXian module');
  ok(!!proj && proj.Plugins.find(p => p.Name === 'GameplayAbilities') && proj.Plugins.find(p => p.Name === 'GameplayAbilities').Enabled === false, 'GameplayAbilities is disabled (archive C.5)');

  const src = path.join(ue, 'Source', 'XiuXian');
  const headers = walk(src).filter(f => f.endsWith('.h'));
  const sources = walk(src).filter(f => f.endsWith('.cpp'));
  const known = new Set(headers.map(f => path.relative(src, f).split(path.sep).join('/')));
  const byName = new Map(); known.forEach(k => { const n = k.split('/').pop(); byName.set(n, (byName.get(n) || []).concat(k)); });
  const BASE = { FTableRowBase: 'DataTable.h', UGameInstanceSubsystem: 'GameInstanceSubsystem.h',
    UWorldSubsystem: 'WorldSubsystem.h', UDeveloperSettings: 'DeveloperSettings.h',
    UPrimaryDataAsset: 'DataAsset.h', USaveGame: 'SaveGame.h', UBlueprintFunctionLibrary: 'BlueprintFunctionLibrary.h' };
  const badUHT = [], badBase = [], unresolved = [];
  const SYSTEM = /^(CoreMinimal|Engine\/|Kismet\/|Subsystems\/|Containers\/|GameFramework\/|Modules\/|Gameplay|Components\/|Engine)/;
  headers.concat(sources).forEach(f => {
    const text = fs.readFileSync(f, 'utf8');
    const incs = [...text.matchAll(/^#include "([^"]+)"/gm)].map(m => m[1]);
    const rel = path.relative(src, f).split(path.sep).join('/');
    if (f.endsWith('.h') && /^(UCLASS|USTRUCT|UENUM|UINTERFACE)\b/m.test(text)) {
      const gen = path.basename(f, '.h') + '.generated.h';
      if (incs[incs.length - 1] !== gen) badUHT.push(rel);
    }
    for (const [base, inc] of Object.entries(BASE)) {
      if (new RegExp(':\\s*public\\s+' + base + '\\b').test(text) && !incs.some(i => i.endsWith(inc))) badBase.push(rel + ' needs ' + inc);
    }
    incs.forEach(i => {
      const projectInclude = /^(XiuXian|Core\/|Data\/|Systems\/|World\/|Combat\/|UI\/|Characters\/|AssetPipeline\/)/.test(i);
      if (!projectInclude || i.endsWith('.generated.h') || SYSTEM.test(i) || i.endsWith('.cpp')) return;
      if (known.has(i) || byName.has(i.split('/').pop()) || headers.length === 0) return;
      unresolved.push(rel + ' -> ' + i);
    });
  });
  eq(badUHT, [], 'every UHT header includes its .generated.h last');
  eq(badBase, [], 'every class includes the header for its base class');
  eq(unresolved, [], 'every project include resolves to a file in the scaffold');
  const han = [...headers, ...sources].filter(f => /[\u4e00-\u9fff]/.test(fs.readFileSync(f, 'utf8')))
    .map(f => path.relative(src, f));
  eq(han.filter(f => !/XiuXianTypes\.h$/.test(f)), [], 'no Chinese text in scaffold code except game data (element names in XiuXianTypes.h)');
  ok(!fs.existsSync(path.join(ue, '.git')), 'no nested git repository inside UE5/');
}

// ---- 物理核心（js3d/physics.js，纯函数） ----
{
  const PHYS = require(path.join(root, 'js3d/physics.js'));
  // 跳跃：竖直初速 8.5 m/s，重力 22 m/s²，顶点高度 ≈ v²/2g
  const j = { y: 0, vy: 8.5 };
  let apex = 0;
  for (let i = 0; i < 600; i++) { PHYS.stepVertical(j, 1 / 60); apex = Math.max(apex, j.y); }
  // 半隐式欧拉积分有约 4% 的离散误差（dt=1/60），容差取 0.1 m
  ok(Math.abs(apex - (8.5 * 8.5) / (2 * PHYS.GRAVITY)) < 0.1, 'jump apex matches v^2/2g within integration error');
  eq(j.y, 0, 'body rests on the ground after landing');
  // 落地：从 2 m 落下应返回负的落地速度
  const f = { y: 2, vy: 0 };
  let landed = 0;
  for (let i = 0; i < 600 && !landed; i++) landed = PHYS.stepVertical(f, 1 / 60);
  ok(landed < -8 && landed > -10, 'fall from 2 m lands near -9.4 m/s');
  // 冲击伤害：动能成比例，且至少 1 点
  ok(PHYS.impactDamage(5, 20) > PHYS.impactDamage(5, 10) * 3.9, 'impact damage scales with speed squared');
  ok(PHYS.impactDamage(30, 12) > PHYS.impactDamage(5, 12) * 5.9, 'impact damage scales with mass');
  eq(PHYS.impactDamage(0.01, 0.01), 1, 'impact damage has a minimum of 1');
  // 投掷初速：蓄力越久越快，封顶
  ok(PHYS.throwSpeed(0) === PHYS.THROW_MIN && PHYS.throwSpeed(99) === PHYS.THROW_MAX, 'throw speed is clamped to the charge range');
  ok(PHYS.throwSpeed(0.6) > PHYS.throwSpeed(0.2), 'longer charge throws faster');
  // 支撑面：从 3 m 落到 1.1 m 高的岩石顶面，而不是地面
  const h = { y: 3, vy: 0 };
  for (let i = 0; i < 600; i++) PHYS.stepVertical(h, 1 / 60, undefined, 1.1);
  ok(Math.abs(h.y - 1.1) < 1e-9, 'a body falling onto a rock top stops at the top, not the ground');
  // 圆形碰撞推出
  const q = { x: 0.2, z: 0 };
  ok(PHYS.pushOutCircle(q, 0, 0, 1) && Math.abs(Math.hypot(q.x, q.z) - 1) < 1e-9, 'circle collision pushes the body to the surface');
}

// ---- 天气因果模型（js3d/weather.js，纯函数） ----
{
  const W = require(path.join(root, 'js3d/weather.js'));
  const simulate = (water, days, check) => {
    let s = W.initialState(0, 0), rainSteps = 0, total = 0;
    for (let t = 0; t < days * 86400; t += 10) {
      const a = ((t / 600) % 1) * Math.PI * 2 - Math.PI / 2;
      const env = { sunElev: Math.sin(a), water, altitude: 0 };
      const prev = s;
      s = W.step(s, env, 10);
      total++;
      if (s.rain >= 0.5) rainSteps++;
      if (check) check(prev, s, env);
    }
    return { rainFrac: rainSteps / total };
  };

  // 干燥地表（无水）：不下雨，沙尘暴只在白天出现
  let dryRain = 0, sandAtNight = 0;
  const dry = simulate(0, 3, (p, s, env) => {
    if (s.rain > 0) dryRain++;
    if (s.sandstorm && env.sunElev <= 0) sandAtNight++;
  });
  ok(dryRain === 0 && dry.rainFrac === 0, 'dry ground produces no rain');
  ok(sandAtNight === 0, 'sandstorm only in daylight');

  // 雷暴的条件：降雨 ≥ 3 mm/h、温度 ≥ 20 °C、白天加热
  let badThunder = 0;
  simulate(1, 3, (p, s, env) => {
    if (s.thunder && !(s.rain >= 3 && s.T >= 20 && env.sunElev > 0.1)) badThunder++;
  });
  ok(badThunder === 0, 'thunder only with heavy rain, warmth and daytime heating');

  // 降雨必须有云：原有云水，或本步由超饱和水汽凝结出的云水
  let rainWithoutCloud = 0;
  simulate(1, 2, (p, s) => { if (s.rain > 0 && !(p.cloud > 0 || p.q > W.saturation(s.T))) rainWithoutCloud++; });
  ok(rainWithoutCloud === 0, 'rain only falls from cloud that exists or condenses this step');

  // 有水的世界比部分湿润的世界更容易下雨
  const wet = simulate(1, 3, null).rainFrac, part = simulate(0.3, 3, null).rainFrac;
  ok(wet > part && part > 0, 'more surface water gives more rain');

  // 降温使水汽凝结（夜间成云），升温时水汽不凝结
  const humid = { T: 25, q: W.saturation(25) * 0.9, cloud: 0, rain: 0, wind: 2, thunder: false, sandstorm: false };
  let cold = humid, hot = humid;
  for (let i = 0; i < 60; i++) {
    cold = W.step(cold, { sunElev: -1, water: 0, altitude: 0 }, 10);
    hot = W.step(hot, { sunElev: 1, water: 0, altitude: 0 }, 10);
  }
  ok(cold.cloud > 0 && cold.T < 25, 'cooling at night condenses humidity into cloud');
  ok(hot.cloud === 0 && hot.T > 25, 'daytime heating does not condense the same air');

  // 无加热时风速为基础值
  const calm = W.step(W.initialState(-0.5, 0), { sunElev: -0.5, water: 0, altitude: 0 }, 10);
  ok(Math.abs(calm.wind - 2) < 1e-9, 'no daytime heating gives only base wind');
}

// ---- 地质事件模型（js3d/geo.js，纯函数） ----
{
  const GEO = require(path.join(root, 'js3d/geo.js'));
  // 矩震级：4 MPa 应力降、100 km² 断层面 ≈ M6.2；面积扩大 10 倍，震级增加 1.0
  const m1 = GEO.magnitudeFromStressDrop(4e6, 1e8);
  const m2 = GEO.magnitudeFromStressDrop(4e6, 1e9);
  ok(Math.abs(m1 - 6.24) < 0.05, 'moment magnitude from stress drop and fault area');
  ok(Math.abs((m2 - m1) - 1.0) < 0.01, 'tenfold fault area adds one magnitude unit');
  ok(GEO.magnitudeFromStressDrop(0, 1e8) === 0, 'no stress drop means no earthquake');

  // 断层：应力累积，达到强度前不破裂，破裂后应力回到残余值
  let f = GEO.createFault({ loadRate: 4e6 / 180, strength: 5e6, residual: 1e6, area: 1e8 });
  let early = null, t = 0;
  for (let i = 0; i < 2000 && !early; i++) { const r = GEO.stepFault(f, 0.1); f = r.fault; t += 0.1; if (r.quake) early = r.quake; }
  ok(early !== null && t >= 179 && t <= 181, 'fault ruptures when stress reaches strength (about 180 s here)');
  ok(Math.abs(f.stress - 1e6) < 1e-6 && f.events === 1, 'stress returns to residual after rupture');

  // 海啸只由水下且矩震级 ≥ 7 的地震产生
  ok(GEO.tsunamiGenerated({ Mw: 7.5 }, true) === true, 'undersea M7.5 generates a tsunami');
  ok(GEO.tsunamiGenerated({ Mw: 7.5 }, false) === false, 'land earthquake generates no tsunami');
  ok(GEO.tsunamiGenerated({ Mw: 6.5 }, true) === false, 'undersea M6.5 is below the tsunami threshold');

  // 浅水波速 c = √(g h)；到达时间 = 距离 / c
  ok(Math.abs(GEO.waveSpeed(4000) - Math.sqrt(9.81 * 4000)) < 1e-9, 'shallow-water wave speed');
  ok(Math.abs(GEO.arrivalTime(1e6, 4000) - 1e6 / Math.sqrt(9.81 * 4000)) < 1e-6, 'arrival time is distance over speed');

  // 波高随距离衰减；进入浅滩按格林定律增大
  const near = GEO.tsunamiHeight(2, 5e4, 2e5, 4000, 4000), far = GEO.tsunamiHeight(2, 5e4, 1e6, 4000, 4000);
  ok(far < near && far > 0, 'tsunami height decays with distance');
  const shore = GEO.tsunamiHeight(2, 5e4, 1e6, 4000, 10), deep = GEO.tsunamiHeight(2, 5e4, 1e6, 4000, 4000);
  ok(shore > deep, 'tsunami grows over shallow water (Green\'s law)');
  ok(Math.abs(shore / deep - Math.pow(4000 / 10, 0.25)) < 1e-9, 'shoaling factor is (h_deep / h)^(1/4)');
}

// ---- NPC 决策（js3d/npc.js，效用函数） ----
{
  const AI = require(path.join(root, 'js3d/npc.js'));
  const base = { hpFrac: 1, energy: 0.8, heroDist: 50, aggro: 10, distHome: 2, territory: 12 };
  ok(AI.chooseMonsterAction(base) === 'wander', 'healthy and fed monster wanders');
  ok(AI.chooseMonsterAction({ ...base, hpFrac: 0.1, heroDist: 4 }) === 'flee', 'badly hurt monster flees');
  ok(AI.chooseMonsterAction({ ...base, energy: 0.1, heroDist: 15 }) === 'hunt', 'hungry monster hunts a hero within reach');
  ok(AI.chooseMonsterAction({ ...base, energy: 0.1, heroDist: 40 }) === 'rest', 'hungry monster with no prey nearby rests');
  ok(AI.chooseMonsterAction({ ...base, energy: 0.1, heroDist: 4 }) !== 'rest', 'monster does not rest next to a hero');
  ok(AI.chooseMonsterAction({ ...base, distHome: 30 }) === 'return', 'monster far from its territory returns');
  ok(AI.chooseVillagerAction({ sunElev: 0.6, atWork: false, atHome: false, predatorNear: false }) === 'walk_work', 'villager goes to work by day');
  ok(AI.chooseVillagerAction({ sunElev: 0.6, atWork: true, atHome: false, predatorNear: false }) === 'work', 'villager works at the workplace by day');
  ok(AI.chooseVillagerAction({ sunElev: -0.8, atWork: false, atHome: true, predatorNear: false }) === 'sleep', 'villager sleeps at home at night');
  ok(AI.chooseVillagerAction({ sunElev: -0.8, atWork: true, atHome: false, predatorNear: false }) === 'walk_home', 'villager heads home at night');
  ok(AI.chooseVillagerAction({ sunElev: 0.6, atWork: true, atHome: false, predatorNear: true }) === 'flee', 'villager flees a predator');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
