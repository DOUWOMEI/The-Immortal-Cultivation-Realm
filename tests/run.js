// Headless logic tests for 仙途 (no browser needed).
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
global.sfx = () => {};
global.document = { getElementById: () => ({ getContext: () => ({}), width: 1280, height: 720, style: {}, addEventListener(){}, getBoundingClientRect: () => ({left:0,top:0,width:1280,height:720}) }) };
global.addEventListener = () => {};
global.canvas = null;

// Load data + engine in one scope so `let P` is shared.
const code = load('js/data.js') + '\n' + load('js/icons.js') + '\n' + load('js/worldscale.js') + '\n' + load('js/worldgen.js') + '\n' + load('js/sky.js') + '\n' + load('js/ecosystem.js') + '\n' + load('js/cosmos.js') + '\n' + load('js/engine.js') + `
;globalThis.__api = { REALMS, SCENES, QUESTS, NPCS, MONSTERS, SKILLS, ITEMS, ROOT_QUALITY, GOLDEN_FINGERS,
  combatPower, attrsFromCP, expNeed, wuxingMult, calcDamage, realmLabel, profLevel,
  newPlayer, recalcAttrs, gainExp, doBreakthrough, questProgress, addItem, removeItem,
  saveGame, loadGame, clearSave, setP: v => { P = v; }, getP: () => P, rollRoot,
  SECT_TASKS, acceptTask, claimTask, recordTaskKill, taskProgress, ICON_PATHS, PROFESSIONS,
  attemptBreakthrough, breakthroughChance, migrateSave, atMaxRealm, MAX_REALM,
  wgBiome, wgWalkable, wgHash, WG_WATER, TILE_PX, wgProvince, WG_MAINLAND, SCALE, SCALE_DERIVED, SKY, skyEffects, skyWeather, skyTemperature, skyWind, cosSector, cosRingRealm, cosSpiritMult, cosSystemSpirit, cosTravelCost, GAL, HOME, OBSERVABLE, STAR_CLASSES, SCENES };`;
new Function(code)();
const A = globalThis.__api;
const SCALE = A.SCALE;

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

// --- Icons: every icon key used by the data exists in the icon set ---
const used = new Set();
[A.ITEMS, A.SKILLS, A.GOLDEN_FINGERS, A.PROFESSIONS, A.MONSTERS, A.NPCS].forEach(list => {
  (Array.isArray(list) ? list : Object.values(list)).forEach(x => used.add(x.icon));
});
used.delete(undefined);
const iconFiles = new Set(fs.readdirSync(path.join(root,'assets/art/icons')).map(f => f.replace(/\.png$/,'')));
const missingIcons = [...used].filter(k => !iconFiles.has(k));
ok(missingIcons.length === 0, 'all data icon keys have AI art files (missing: ' + missingIcons.join(',') + ')');
ok(!/game-icons|CC BY/.test(fs.readFileSync(path.join(root,'js/icons.js'),'utf8')), 'no CC BY icon source remains in js/icons.js');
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

// --- Planet: one bounded mainland in an endless Sea ---
{
  // The mainland area matches the scale target (measured by sampling the biome function).
  const R = A.WG_MAINLAND.R, step = 6, half = Math.ceil(R * 1.3);
  let land = 0, samples = 0;
  for(let ty=-half; ty<=half; ty+=step) for(let tx=-half; tx<=half; tx+=step){ samples++; if(A.wgProvince(tx,ty)) land++; }
  const landKm2 = land * (step*SCALE.TILE_M) * (step*SCALE.TILE_M) / 1e6;
  ok(Math.abs(landKm2 / SCALE.MAINLAND_LAND_KM2 - 1) < 0.03, 'mainland area matches the scale target ('+landKm2.toFixed(1)+' km² vs '+SCALE.MAINLAND_LAND_KM2+')');
  // Everything just outside the coast is water, all the way around.
  let ringLand = 0, ringN = 0;
  for(let a=0; a<360; a+=2){ const r = R*1.5; ringN++; const tx = Math.round(Math.cos(a*Math.PI/180)*r), ty = Math.round(Math.sin(a*Math.PI/180)*r); if(!['ocean','deep'].includes(A.wgBiome(tx,ty))) ringLand++; }
  ok(ringLand === 0, 'the sea surrounds the mainland on every bearing');
  // The sea extends beyond the mainland and does not end (checked far from the origin).
  ok(A.wgBiome(4000, 4000) === 'deep' || A.wgBiome(4000, 4000) === 'ocean', 'the Endless Sea continues far from the mainland');
  // Coast, shelf and deep water are ordered outward from the mainland.
  ok(A.wgBiome(0,0) !== 'deep' && A.wgBiome(0,0) !== 'ocean', 'the mainland centre is land');
  const landShare = (()=>{ let l=0,n=0; for(let ty=0; ty<600; ty+=3) for(let tx=0; tx<600; tx+=3){ n++; if(A.wgProvince(tx,ty)) l++; } return l/n; })();
  ok(landShare > 0.5, 'the inner 6 km square is mostly mainland ('+(landShare*100).toFixed(0)+'%)');
  // Six provinces, as in the archive's Mortal Realm table.
  const seen = new Set();
  for(let ty=-half; ty<=half; ty+=step) for(let tx=-half; tx<=half; tx+=step){ const p = A.wgProvince(tx,ty); if(p) seen.add(p); }
  ok(seen.size === 6, 'the mainland has six provinces (got '+seen.size+')');
  let landWalk = 0, sample = 0;
  for(let ty=0; ty<300; ty+=5) for(let tx=0; tx<300; tx+=5){ sample++; if(A.wgWalkable(tx*A.TILE_PX+1, ty*A.TILE_PX+1)) landWalk++; }
  ok(landWalk/sample > 0.2, 'a substantial share of the mainland core is walkable land');
  const far = A.wgBiome(5000000, -7000000);
  ok(typeof far === 'string' && far.length > 0, 'terrain is defined far from the origin (endless)');
  ok(A.wgWalkable(0,0) === A.wgWalkable(0,0), 'walkability is stable');
  ok(!A.wgWalkable(...(()=>{ for(let tx=0;tx<4000;tx++) if(A.wgBiome(tx,0)==='deep') return [tx*A.TILE_PX+1, 1]; return [-1,-1]; })()), 'deep water is never walkable');
}

// --- Universe: deterministic systems, rings, spirit bonuses, real scale figures ---
{
  const a = A.cosSector(40, 30), b = A.cosSector(40, 30);
  eq(JSON.stringify(a), JSON.stringify(b), 'star systems are deterministic per sector');
  eq(A.cosSector(-1, 0), [], 'no systems outside the galaxy');
  const home = A.cosSector(A.HOME.sx, A.HOME.sy).find(x => x.home);
  ok(!!home && home.name === A.HOME.name, 'home system exists at the home sector');
  eq([A.cosRingRealm(0), A.cosRingRealm(29)], [8, 0], 'centre is 渡劫 (8), rim is 练气 (0)');
  eq(A.cosSpiritMult(8), 2.2, 'centre spiritual density multiplier');
  eq(A.cosSpiritMult(0), 1, 'rim spiritual density multiplier');
  let mClass = 0, all = 0;
  for(let sx=0; sx<64; sx++) for(let sy=0; sy<64; sy++) A.cosSector(sx,sy).forEach(x => { all++; if(x.star==='M') mClass++; });
  ok(all > 50, 'galaxy has a meaningful number of systems ('+all+')');
  ok(mClass/all > 0.6, 'most stars are red dwarfs (M), as in the real galaxy');
  ok(Math.abs(A.OBSERVABLE.diameterM - A.OBSERVABLE.diameterLy * 9.461e15) / A.OBSERVABLE.diameterM < 0.02, 'observable diameter: light-years and metres agree');
  eq(A.OBSERVABLE.diameterLy, 93e9, 'observable diameter is about 93 billion light-years');
  ok(A.cosTravelCost({sx:0,sy:0},{sx:10,sy:0}) > A.cosTravelCost({sx:0,sy:0},{sx:2,sy:0}), 'farther systems cost more fuel');
  ok(A.cosSystemSpirit({ring:8, dongtian:true}) > A.cosSystemSpirit({ring:8, dongtian:false}), 'cultivation paradise boosts spirit density');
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

// ---- Weather effects on beings and the player (sky.js skyEffects) ----
{
  // Scan one simulated year (sampled every 2 in-game hours) for the invariants.
  const SKY = A.SKY, DAY = SKY.DAY_SEC, STEP = DAY / 12;
  let bad = [], minBeast = 9, maxBeast = 0, minPlayer = 9, maxPlayer = 0, coldSeen = false, storms = 0, rainy = 0, snowy = 0;
  for (let t = 0; t < DAY * SKY.DAYS_PER_YEAR; t += STEP) {
    const fx = A.skyEffects(t, 'grassland');
    if (!(fx.beast > 0 && fx.beast <= 1)) bad.push('beast@' + t);
    if (!(fx.player > 0 && fx.player <= 1)) bad.push('player@' + t);
    minBeast = Math.min(minBeast, fx.beast); maxBeast = Math.max(maxBeast, fx.beast);
    minPlayer = Math.min(minPlayer, fx.player); maxPlayer = Math.max(maxPlayer, fx.player);
    if (fx.temp < 0) coldSeen = true;
    if (fx.kind === 'storm') storms++;
    if (fx.kind === 'rain') rainy++;
    if (fx.kind === 'snow') snowy++;
  }
  ok(bad.length === 0, 'weather effects stay within bounds (' + bad.slice(0, 3).join(', ') + ')');
  ok(coldSeen, 'the year includes sub-zero days');
  ok(storms > 0 && rainy > 0 && snowy > 0, 'the year includes storms, rain and snow');
}

// ---- AI-generated raster icons: every referenced file exists and is logged ----
{
  const src = load('js/icons.js');
  const m = src.match(/const ICON_RASTER = \{([\s\S]*?)\};/);
  const entries = m ? [...m[1].matchAll(/(\w+):\s*'([^']+)'/g)].map(x => [x[1], x[2]]) : [];
  ok(entries.length >= 6, 'ICON_RASTER lists the monster portraits');
  const log = load('docs/AIGeneration/ASSET_LOG.md');
  for (const [key, file] of entries) {
    ok(fs.existsSync(path.join(root, file)), 'raster icon file exists: ' + file);
    ok(log.includes(key), 'raster icon is logged: ' + key);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
