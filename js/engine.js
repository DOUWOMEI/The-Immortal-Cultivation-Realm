/* ============================================================
   引擎层：存档 / 事件总线 / 因果业力 / 战斗 / 修炼 / 经济
   对应 UE5：UXiuXianGameManagerSubsystem / EventBus / KarmaLedger
   ============================================================ */
'use strict';

const SAVE_KEY = 'xiuxian_save_v1';

/* ---------- 事件总线（对应 Gameplay Message Router 149 通道） ---------- */
const Bus = {
  listeners: {},
  on(ch, fn){ (this.listeners[ch] = this.listeners[ch]||[]).push(fn); },
  emit(ch, payload){
    (this.listeners[ch]||[]).forEach(fn=>{ try{fn(payload);}catch(e){console.error(e);} });
    if(window.__logEvents) console.log('[事件]', ch, payload);
  }
};

/* ---------- 玩家状态 ---------- */
function newPlayer(name, origin, root, finger){
  const cp = combatPower(0,0);
  const a = attrsFromCP(cp);
  return {
    name, origin, root, finger,
    realm:0, stage:0, exp:0,
    hp:a.hp, mp:a.mp, maxHp:a.hp, maxMp:a.mp,
    atk:a.atk, def:a.def, spd:a.spd, spi:a.spi, cp,
    stones:100, karma:0, stance:0, // 业力 / 立场 -100~100
    location:{ sysId:'HOME', sx:56, sy:32, name:'青云星', spiritMult:1, ring:2, dongtian:false }, // 星河位置
    inventory:{ spirit_stone:0, herb_low:2, pill_exp:1, sword_wood:1, armor_cloth:1 },
    equipped:{ weapon:'sword_wood', armor:'armor_cloth' },
    skills:['fireball','sword','heal','thunder'],
    prof:{ alchemy:0, forge:0, talisman:0, brewer:0, chef:0 },
    sect:{ joined:false, rank:0, contrib:0, tasksDone:0, active:null },
    quests:{ active:'q1', progress:{}, done:[] },
    favors:{}, // NPC 好感 -100~100
    flags:{}, unlocked:['move','attack','inventory'],
    kills:0, alchemyCount:0, tournamentWins:0,
    createdAt:Date.now(),
  };
}

let P = null; // 玩家

function recalcAttrs(){
  const cp = combatPower(P.realm, P.stage);
  const a = attrsFromCP(cp);
  let atk = a.atk, def = a.def, spi = a.spi;
  // 金手指
  if(P.finger.id==='swordbone') atk = Math.round(atk*1.3);
  if(P.finger.id==='stone_body') def = Math.round(def*1.4);
  if(P.finger.id==='spirit_eye') spi = Math.round(spi*1.5);
  // 装备
  const w = ITEMS[P.equipped.weapon], ar = ITEMS[P.equipped.armor];
  if(w) atk += w.atk||0;
  if(ar) def += ar.def||0;
  const ratioHp = P.maxHp? P.hp/P.maxHp : 1, ratioMp = P.maxMp? P.mp/P.maxMp : 1;
  P.cp = cp; P.atk=atk; P.def=def; P.spi=spi; P.spd=a.spd;
  P.maxHp=a.hp; P.maxMp=a.mp;
  P.hp = Math.min(P.maxHp, Math.max(1, Math.round(P.maxHp*ratioHp)));
  P.mp = Math.min(P.maxMp, Math.max(0, Math.round(P.maxMp*ratioMp)));
}

/* ---------- 业力引擎（档案 Part Two 因果系统） ---------- */
function addKarma(delta, reason){
  P.karma += delta;
  P.stance = Math.max(-100, Math.min(100, P.stance + Math.round(delta*0.6)));
  Bus.emit('Event.Karma.Recorded', {delta, reason, karma:P.karma, stance:P.stance});
  Bus.emit('Event.Karma.Changed', {karma:P.karma});
  if(P.stance>=60) Bus.emit('Event.Alignment.Changed', {stance:'正道'});
  if(P.stance<=-60) Bus.emit('Event.Alignment.Changed', {stance:'魔道'});
  toast(`业力 ${delta>0?'+':''}${delta} · ${reason} · 立场 ${P.stance>0?'正道':P.stance<0?'魔道':'中立'}(${P.stance})`);
}
function addFavor(npcId, delta){
  P.favors[npcId] = Math.max(-100, Math.min(100, (P.favors[npcId]||0)+delta));
  Bus.emit('Event.Npc.FavorChanged', {npc:npcId, favor:P.favors[npcId]});
}

/* ---------- 修炼 ---------- */
function gainExp(amount, source){
  const rootMult = ROOT_QUALITY[P.root.qualityIdx].mult;
  const fingerMult = P.finger.fx.exp||1;
  const spirit = (P.location && P.location.spiritMult) || 1; // 灵气浓度（星系）
  const total = Math.round(amount * rootMult * fingerMult * spirit);
  P.exp += total;
  Bus.emit('Event.Player.LevelUp', {exp:total, source});
  toast(`+${total} 修炼经验（${source}）`);
  checkBreakthroughReady();
  saveGame();
}
function checkBreakthroughReady(){
  const need = expNeed(P.realm, P.stage);
  if(P.exp >= need){
    if(!P.flags.breakReady){
      P.flags.breakReady = true;
      Bus.emit('Event.Realm.BreakthroughReady', {realm:P.realm, stage:P.stage});
      toast('修炼经验已满！前往【渡劫台】突破！');
      sfx('levelup');
    }
  }
}
const MAX_REALM = REALMS.length-1, MAX_STAGE = REALMS[REALMS.length-1].stages.length-1;
function atMaxRealm(){ return P.realm===MAX_REALM && P.stage===MAX_STAGE; }
/* Success chance: higher realms are harder; a 破境丹 adds +20% and is consumed automatically. */
function breakthroughChance(usePill){
  return Math.min(0.95, Math.max(0.5, 0.9 - P.realm*0.03 + (usePill?0.2:0)));
}
/* Full tribulation attempt. Returns {ok, chance, pillUsed}. */
function attemptBreakthrough(){
  if(atMaxRealm()) return {ok:false, chance:0, pillUsed:false, maxed:true};
  const pillUsed = (P.inventory.pill_break||0) > 0;
  if(pillUsed) removeItem('pill_break',1);
  const chance = breakthroughChance(pillUsed);
  if(Math.random() < chance){
    doBreakthrough();
    return {ok:true, chance, pillUsed};
  }
  // Failure: the tribulation backlashes, the player keeps 60% of the required experience.
  P.exp = Math.floor(expNeed(P.realm,P.stage)*0.6);
  P.flags.breakReady = false;
  Bus.emit('Event.Realm.BreakthroughFailed', {realm:P.realm, stage:P.stage});
  saveGame();
  return {ok:false, chance, pillUsed};
}
function doBreakthrough(){
  // 小阶段 or 大境界
  let isMajor = false;
  if(P.stage < REALMS[P.realm].stages.length-1){ P.stage++; }
  else if(P.realm < REALMS.length-1){ P.realm++; P.stage=0; isMajor=true; }
  else { toast('已至渡劫大圆满！'); return false; }
  P.exp = 0; P.flags.breakReady=false;
  recalcAttrs(); P.hp=P.maxHp; P.mp=P.maxMp;
  // 大境界解锁
  if(isMajor){
    const unlocks = {1:['flight','第二法宝'],2:['本命法宝','遁术'],3:['元婴出窍','神识探查'],4:['领域','化形'],5:['虚空穿梭'],6:['融合之术'],7:['法则领域'],8:['飞升']};
    (unlocks[P.realm]||[]).forEach(u=>P.unlocked.push(u));
  }
  Bus.emit('Event.Realm.Broken', {realm:P.realm, stage:P.stage, major:isMajor});
  Bus.emit('Event.Scene.Changed', {scene:'breakthrough'});
  saveGame();
  return true;
}

/* ---------- 战斗伤害（档案 Part Three 战斗经济） ---------- */
function calcDamage(attacker, defender, skillEl){
  // attacker/defender: {atk, def, el, realm, stage}
  const cpA = combatPower(attacker.realm||0, attacker.stage||0);
  const cpD = combatPower(defender.realm||0, defender.stage||0);
  const realmSuppression = cpA>=cpD ? 1.3 : 0.7; // 境界压制
  const wux = wuxingMult(skillEl||attacker.el, defender.el);
  const raw = attacker.atk * realmSuppression * wux;
  // Defense can absorb at most 60% of a hit, so no attack collapses to 1 damage.
  const absorbed = Math.min(raw*0.6, defender.def*0.4);
  let dmg = Math.max(1, raw - absorbed);
  let crit = false;
  const critRate = (attacker.isPlayer && P.finger.id==='thunder' ? 0.15 : 0.05);
  if(Math.random()<critRate){ dmg*=2; crit=true; }
  return { dmg:Math.round(dmg), crit, wux };
}

/* ---------- 经济 ---------- */
function addItem(id, n=1){
  P.inventory[id] = (P.inventory[id]||0)+n;
  Bus.emit('Event.Inventory.Changed', {item:id, count:P.inventory[id]});
  Bus.emit('Event.Item.PickedUp', {item:id});
}
function removeItem(id, n=1){
  if((P.inventory[id]||0)<n) return false;
  P.inventory[id]-=n; if(P.inventory[id]<=0) delete P.inventory[id];
  Bus.emit('Event.Inventory.Changed', {item:id});
  return true;
}
function addStones(n){ P.stones+=n; Bus.emit('Event.Economy.ItemSold',{stones:n}); }
function spendStones(n){ if(P.stones<n) return false; P.stones-=n; return true; }
function itemPrice(id){ const it=ITEMS[id]; return Math.round((10 + (it.q||0)*40) * (it.atk?1.5:1)); }

/* ---------- 炼丹 / 炼器（档案 Part Three） ---------- */
function canAlchemy(){
  return (P.inventory.herb_low||0)>=2;
}
function doAlchemy(){
  if(!canAlchemy()){ toast('灵草不足（需 2 株青芽草）'); return null; }
  removeItem('herb_low',2);
  let rate = 0.6 + (P.finger.id==='danfire'?0.25:0) + (profLevel(P.prof.alchemy)-1)*0.05;
  const ok = Math.random()<rate;
  if(ok){
    addItem('pill_exp',1); P.prof.alchemy+=20; P.alchemyCount++;
    Bus.emit('Event.Alchemy.Finished',{pill:'pill_exp'});
    questProgress('alchemy',1);
    toast('炼丹成功！获得【聚气丹】');
    sfx('craft');
  } else {
    Bus.emit('Event.Alchemy.Failed',{});
    toast('炼丹失败，灵草化为灰烬…');
    sfx('fail');
  }
  saveGame(); return ok;
}
function doForge(){
  if((P.inventory.ore_low||0)<2){ toast('灵矿不足（需 2 块玄铁）'); return null; }
  removeItem('ore_low',2);
  const ok = Math.random()<0.7;
  if(ok){ addItem('sword_iron',1); P.prof.forge+=20; toast('炼器成功！获得【玄铁剑】'); sfx('craft'); }
  else { toast('炼器失败…'); sfx('fail'); }
  saveGame(); return ok;
}

/* ---------- 任务 ---------- */
function questProgress(type, n=1, targetId=null){
  const q = QUESTS.find(x=>x.id===P.quests.active);
  if(!q) return;
  if(q.type===type && (!q.target || q.target===targetId)){
    P.quests.progress[q.id]=(P.quests.progress[q.id]||0)+n;
    if(P.quests.progress[q.id]>=q.count){
      P.quests.done.push(q.id);
      toast(`任务完成：${q.name}！`);
      if(q.reward.exp) gainExp(q.reward.exp,'任务奖励');
      if(q.reward.stones) addStones(q.reward.stones);
      const idx = QUESTS.findIndex(x=>x.id===q.id);
      P.quests.active = QUESTS[idx+1]? QUESTS[idx+1].id : null;
      Bus.emit('Event.Quest.Completed',{quest:q.id});
      saveGame();
    }
  }
}

/* ---------- 宗门任务（引擎层，可测试） ---------- */
function sectTaskDef(id){ return SECT_TASKS.find(t=>t.id===id); }
function acceptTask(id){
  if(!P.sect.joined) return {ok:false, msg:'需先拜入青云宗'};
  if(P.sect.active) return {ok:false, msg:'已有进行中的任务'};
  const t = sectTaskDef(id); if(!t) return {ok:false, msg:'任务不存在'};
  P.sect.active = { id, progress:0 };
  Bus.emit('Event.Quest.Accepted', {task:id});
  saveGame();
  return {ok:true, msg:`接取任务：${t.name}`};
}
function taskProgress(){
  const a = P.sect.active; if(!a) return 0;
  const t = sectTaskDef(a.id);
  if(t.herb) return Math.min(t.count, P.inventory[t.herb]||0);
  return Math.min(t.count, a.progress);
}
function recordTaskKill(monsterId){
  const a = P.sect.active; if(!a) return;
  const t = sectTaskDef(a.id);
  if(t.kill && (t.kill==='any' || t.kill===monsterId)) a.progress++;
}
function claimTask(){
  const a = P.sect.active; if(!a) return {ok:false, msg:'没有进行中的任务'};
  const t = sectTaskDef(a.id);
  const prog = taskProgress();
  if(prog < t.count) return {ok:false, msg:`进度 ${prog}/${t.count}`};
  if(t.herb) removeItem(t.herb, t.count);
  P.sect.contrib += t.reward.contrib;
  P.sect.tasksDone++;
  P.sect.active = null;
  addStones(t.reward.stones);
  if(P.sect.contrib>=50 && P.sect.rank<2){ P.sect.rank=2; Bus.emit('Event.Sect.RankChanged',{rank:2}); }
  questProgress('sect_task',1);
  saveGame();
  return {ok:true, msg:`任务完成：${t.name}（贡献 +${t.reward.contrib}，灵石 +${t.reward.stones}）`};
}

/* ---------- 存档 ---------- */
function saveGame(){
  if(!P) return;
  try{ localStorage.setItem(SAVE_KEY, JSON.stringify(P)); }catch(e){}
}
/* Fill in any fields missing from older saves, so new versions can always load old progress. */
function fillDefaults(target, defaults){
  Object.keys(defaults).forEach(k=>{
    const d = defaults[k];
    if(target[k] === undefined) target[k] = (d && typeof d === 'object') ? JSON.parse(JSON.stringify(d)) : d;
    else if(d && typeof d === 'object' && !Array.isArray(d) && typeof target[k]==='object' && target[k]!==null) fillDefaults(target[k], d);
  });
  return target;
}
function migrateSave(p){
  const template = newPlayer('', '', {qualityIdx:0,elements:[],strengths:[]}, GOLDEN_FINGERS[0]);
  return fillDefaults(p, template);
}
function loadGame(){
  try{ const s=localStorage.getItem(SAVE_KEY); if(!s) return null; return migrateSave(JSON.parse(s)); }catch(e){ return null; }
}
function clearSave(){ localStorage.removeItem(SAVE_KEY); }
