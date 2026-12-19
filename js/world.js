/* ============================================================
   世界层：场景 / 实体 / 渲染 / 输入 / 碰撞（无穿模铁律）
   对应 UE5：L_Main + World Partition + PCG + Chaos 碰撞
   ============================================================ */
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

let sceneId = 'village';
let entities = []; // {kind:'npc'|'monster'|'portal'|'pickup'|'prop', ...}
let particles = [];
let floaters = []; // 伤害飘字
let cam = {x:0,y:0};
let player = { x:600, y:400, r:16, vx:0, vy:0, face:1, atkCd:0, hurtT:0, dashT:0, dead:false };
let keys = {};
let mouse = {x:0,y:0,down:false};
let lockTarget = null;
let gameTime = 0;
let shake = 0;
let hitStop = 0;        // seconds of frozen enemies on heavy impacts
const castRings = [];   // spell-cast rings: {x,y,color,t,life}

function sceneDef(){ return SCENES[sceneId]; }

function buildScene(id){
  if(id === 'planet'){ enterPlanet(); return; }
  sceneId = id; duelOpp = null;
  const s = sceneDef();
  entities = [];
  // 传送门
  s.portals.forEach(p=> entities.push({kind:'portal', x:p.x, y:p.y, r:26, to:p.to, label:p.label}));
  // NPC
  NPCS.filter(n=>n.scene===id).forEach(n=> entities.push({kind:'npc', ...n, r:18, hp:9999, maxHp:9999}));
  // 怪物（按场景生成）
  (s.monsters||[]).forEach((mid,i)=>{
    const m = MONSTERS.find(x=>x.id===mid);
    for(let k=0;k<3;k++){
      const x = 200 + Math.random()*(s.w-400), y = 150 + Math.random()*(s.h-300);
      entities.push(makeMonster(m, x, y));
    }
  });
  // 采集物
  for(let i=0;i<6;i++){
    const kinds = ['herb_low','ore_low','herb_mid'];
    const kid = kinds[Math.floor(Math.random()*kinds.length)];
    entities.push({kind:'pickup', id:kid, x:80+Math.random()*(s.w-160), y:80+Math.random()*(s.h-160), r:12, respawn:0});
  }
  // 装饰（有碰撞！铁律：可见即有碰撞）
  const decor = [
    {x:120,y:120,w:60,h:40,label:'ui_house'}, {x:s.w-180,y:120,w:60,h:40,label:'ui_tree'},
    {x:120,y:s.h-160,w:60,h:40,label:'ui_tree'}, {x:s.w-180,y:s.h-160,w:60,h:40,label:'ui_house'},
    {x:s.w/2-30,y:100,w:60,h:36,label:'ui_gate'}, {x:s.w/2-30,y:s.h-136,w:60,h:36,label:'ui_rock'},
  ];
  decor.forEach(d=> entities.push({kind:'prop', ...d, r:30}));
  // 洞府灵泉 / 炼丹炉等交互点
  if(id==='cave') entities.push({kind:'interact', id:'meditate', x:s.w/2, y:s.h/2, r:30, label:'打坐修炼（按住 E）', icon:'ui_meditate'});
  if(id==='alchemy') entities.push({kind:'interact', id:'furnace', x:s.w/2, y:s.h/2, r:30, label:'炼丹炉（按 E）', icon:'ui_furnace'});
  if(id==='breakthrough') entities.push({kind:'interact', id:'tribulation', x:s.w/2, y:s.h/2, r:34, label:'渡劫台（按 E 突破）', icon:'ui_tribulation'});
  if(id==='tournament') entities.push({kind:'interact', id:'arena', x:s.w/2, y:s.h/2, r:34, label:'演武场（按 E 挑战）', icon:'ui_arena'});
  if(id==='sect') entities.push({kind:'interact', id:'tasks', x:s.w/2+150, y:s.h/2, r:26, label:'任务板（按 E）', icon:'ui_tasks'});
  player.x = s.w/2; player.y = s.h/2 + 80;
  cam.x = player.x - W/2; cam.y = player.y - H/2;
  Bus.emit('Event.Scene.Changed', {scene:id});
  updateSceneLabel();
}

function makeMonster(def, x, y){
  const cp = combatPower(def.realm, def.stage);
  const a = attrsFromCP(cp);
  return {
    kind:'monster', def, id:def.id, name:def.name, icon:def.icon, el:def.el,
    x, y, r:16, realm:def.realm, stage:def.stage,
    hp:Math.round(a.hp*def.hp), maxHp:Math.round(a.hp*def.hp),
    atk:Math.round(a.atk*def.atk), def:Math.round(a.def*0.8), spd:def.spd,
    exp:def.exp, stones:def.stones, drops:def.drops, boss:!!def.boss,
    state:'idle', atkCd:0, hurtT:0, slowT:0, stunT:0, home:{x,y},
  };
}

/* ---------- 碰撞：圆形 vs 墙 / 圆形 vs 圆形（铁律：无穿模） ---------- */
function collide(e){
  const s = sceneDef();
  if(isFinite(s.w)){ // bounded scenes clamp to their walls; the planet is unbounded
    e.x = Math.max(e.r, Math.min(s.w-e.r, e.x));
    e.y = Math.max(e.r, Math.min(s.h-e.r, e.y));
  }
  for(const o of entities){
    if(o===e) continue;
    if(o.kind==='prop'){
      // 矩形碰撞
      const nx = Math.max(o.x, Math.min(o.x+o.w, e.x));
      const ny = Math.max(o.y, Math.min(o.y+o.h, e.y));
      const dx = e.x-nx, dy = e.y-ny, d2 = dx*dx+dy*dy;
      if(d2 < e.r*e.r){
        const d = Math.sqrt(d2)||0.01;
        e.x = nx + dx/d*e.r; e.y = ny + dy/d*e.r;
      }
    } else if(o.kind==='monster' || o.kind==='npc'){
      const dx=e.x-o.x, dy=e.y-o.y, d=Math.hypot(dx,dy), min=e.r+o.r;
      if(d>0 && d<min){ e.x=o.x+dx/d*min; e.y=o.y+dy/d*min; }
    }
  }
}

/* ---------- 输入 ---------- */
window.addEventListener('keydown', e=>{
  audioUnlock();
  if(e.key === 'F9'){ e.preventDefault(); toast(audioToggleMute() ? '已静音' : '已开启音效'); return; }
  keys[e.key.toLowerCase()] = true;
  if([' ','arrowup','arrowdown'].includes(e.key.toLowerCase())) e.preventDefault();
  handleKey(e.key.toLowerCase());
});
window.addEventListener('keyup', e=>{ keys[e.key.toLowerCase()]=false; });
canvas.addEventListener('mousemove', e=>{
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX-r.left)*(W/r.width); mouse.y=(e.clientY-r.top)*(H/r.height);
});
canvas.addEventListener('mousedown', ()=>{ audioUnlock(); mouse.down=true; tryAttack(); });
window.addEventListener('mouseup', ()=>{ mouse.down=false; });

function handleKey(k){
  if(COSMOS.mode){ cosKey(k); return; }
  if(sceneId === 'planet' && k === 'g') return planetToggleFlight();
  if(sceneId === 'planet' && k === 'r') return planetAscend();
  if(k==='e') tryInteract();
  if(k==='j') tryAttack();
  if(k===' '){ tryDodge(); }
  if(k==='tab') cycleLock();
  if(k==='1') useSkill(0);
  if(k==='2') useSkill(1);
  if(k==='3') useSkill(2);
  if(k==='4') useSkill(3);
  if(k==='i') togglePanel('inventory');
  if(k==='c') togglePanel('character');
  if(k==='m') togglePanel('map');
  if(k==='escape') togglePanel('pause');
  if(k==='f') togglePanel('alchemy');
}
function cycleLock(){
  const ms = entities.filter(e=>e.kind==='monster' && e.hp>0);
  if(!ms.length){ lockTarget=null; return; }
  let best=null, bd=1e9;
  ms.forEach(m=>{ const d=Math.hypot(m.x-player.x,m.y-player.y); if(d<bd){bd=d;best=m;} });
  lockTarget = best;
  toast(`锁定：${best.name}`);
}

/* ---------- 战斗 ---------- */
function nearestMonster(range){
  let best=null, bd=range;
  entities.filter(e=>e.kind==='monster'&&e.hp>0).forEach(m=>{
    const d=Math.hypot(m.x-player.x,m.y-player.y);
    if(d<bd){bd=d;best=m;}
  });
  return best;
}
function tryAttack(){
  if(player.atkCd>0 || player.dead || isPanelOpen()) return;
  player.atkCd = 0.35;
  const t = lockTarget && lockTarget.hp>0 ? lockTarget : nearestMonster(140);
  if(t){
    player.face = t.x>=player.x?1:-1;
    const res = calcDamage({atk:P.atk, realm:P.realm, stage:P.stage, el:P.root.elements[0], isPlayer:true}, t, t.el);
    hurtMonster(t, res.dmg, res.crit);
    spawnSlash(player.x+player.face*30, player.y-10);
  } else {
    spawnSlash(player.x+player.face*30, player.y-10);
  }
  sfx('swing');
}
function useSkill(idx){
  const sid = P.skills[idx]; if(!sid) return;
  const sk = SKILLS.find(s=>s.id===sid); if(!sk) return;
  if(P.mp < sk.mp){ toast('灵力不足！'); return; }
  if((sk._cd||0)>0) return;
  sk._cd = sk.cd; P.mp -= sk.mp;
  if(sid==='heal'){
    const h = Math.round(P.maxHp*sk.heal); P.hp=Math.min(P.maxHp,P.hp+h);
    floater(player.x, player.y-30, `+${h}`, '#4ade80'); toast(`回春术 +${h} 气血`);
    burst(player.x, player.y, '#4ade80', 16);
    castRings.push({x:player.x, y:player.y, color:'#4ade80', t:0, life:0.6}); sfx('heal');
  } else if(sid==='dodge'){ tryDodge(); return; }
  else {
    const t = lockTarget && lockTarget.hp>0 ? lockTarget : nearestMonster(sk.range+60);
    if(!t){ toast('无目标'); P.mp+=sk.mp; return; }
    const res = calcDamage({atk:P.atk, realm:P.realm, stage:P.stage, el:sk.el, isPlayer:true}, t, t.el);
    const dmg = Math.round(res.dmg * sk.dmg);
    hurtMonster(t, dmg, res.crit);
    if(sk.aoe){ entities.filter(e=>e.kind==='monster'&&e.hp>0&&e!==t&&Math.hypot(e.x-t.x,e.y-t.y)<sk.aoe).forEach(e=>hurtMonster(e, Math.round(dmg*0.6), false)); burst(t.x,t.y, ELEMENT_COLOR[sk.el]||'#fff', 22); shake=6; }
    if(sk.slow) t.slowT = sk.slow;
    if(sid==='thunder') t.stunT = 1.2;
    burst(t.x, t.y, ELEMENT_COLOR[sk.el]||'#fff', 14);
    castRings.push({x:player.x, y:player.y, color:ELEMENT_COLOR[sk.el]||'#fff', t:0, life:0.5});
    sfx('cast', sk.el);
  }
  updateHUD();
}
function tryDodge(){
  if(player.dashT>0) return;
  player.dashT = 0.25;
  const dx = (keys['d']?1:0)-(keys['a']?1:0), dy=(keys['s']?1:0)-(keys['w']?1:0);
  const len = Math.hypot(dx,dy)||1;
  const ox = player.x, oy = player.y;
  player.x += dx/len*90; player.y += dy/len*90;
  if(sceneId === 'planet' && !PLANET.flying && !wgWalkable(player.x, player.y)){ player.x = ox; player.y = oy; }
  collide(player);
  burst(player.x, player.y, '#a78bfa', 8);
  sfx('dash');
}
/* A beast notices the player: it roars once per fight. */
function startFight(m){
  m.engaged = true;
  sfx('roar', m.id);
}
function hurtMonster(m, dmg, crit){
  if(m.duel){ // 演武对手：不计入击杀、不掉落
    m.hp -= dmg; m.hurtT=0.15;
    floater(m.x, m.y-28, (crit?'暴击 ':'')+dmg, crit?'#facc15':'#fff');
    if(m.hp<=0) duelWon(m);
    return;
  }
  m.hp -= dmg; m.hurtT=0.15;
  if(m.state!=='chase' && !m.engaged) startFight(m);
  m.state='chase';
  floater(m.x, m.y-28, (crit?'暴击 ':'')+dmg, crit?'#facc15':'#fff');
  burst(m.x, m.y, '#ef4444', crit?12:6);
  if(m.hp<=0) killMonster(m);
  else {
    // Metal on armour rings; flesh thuds. Crits add a hit-stop so the blow lands.
    if(m.eco && m.eco.armored) sfx('clang'); else sfx(crit ? 'crit' : 'hit');
    if(crit){ hitStop = Math.max(hitStop, 0.05); shake = Math.max(shake, 5); }
  }
}
function killMonster(m){
  m.hp=0; m.dead=true;
  P.kills++;
  ecoRecordDeath(m.eco);
  hitStop = Math.max(hitStop, 0.07);
  gainExp(m.exp, `击败${m.name}`);
  const st = m.stones[0]+Math.floor(Math.random()*(m.stones[1]-m.stones[0]));
  addStones(st); toast(`+${st} 灵石`);
  m.drops.forEach(([id,ch])=>{ if(Math.random()<ch) addItem(id,1); });
  if(P.finger.id==='devour'){ const h=Math.round(P.maxHp*0.08); P.hp=Math.min(P.maxHp,P.hp+h); }
  // 击杀计数（按 id）— 任务按目标 id 结算，避免重复计数
  P.flags['kill_'+m.id]=(P.flags['kill_'+m.id]||0)+1;
  questProgress('kill',1,m.id);
  recordTaskKill(m.id);
  burst(m.x,m.y,'#facc15',26); shake=4;
  Bus.emit('Event.Combat.Ended',{monster:m.id});
  sfx('kill');
  updateHUD();
}
function hurtPlayer(dmg, from){
  if(player.dashT>0) return; // 无敌帧
  dmg = Math.max(1, Math.round(dmg - P.def*0.3));
  P.hp -= dmg; player.hurtT=0.2; shake=3;
  hitStop = Math.max(hitStop, dmg > P.maxHp*0.08 ? 0.06 : 0.03);
  sfx(from && from.kind==='monster' ? 'bite' : 'hurt');
  floater(player.x, player.y-30, `-${dmg}`, '#ef4444');
  burst(player.x, player.y, '#ef4444', 6);
  if(P.hp<=0){
    P.hp=1; // 爽文：不死，跌境惩罚
    addKarma(-5,'重伤濒死');
    toast('你重伤濒死，被人救回！修为受损…');
    P.exp = Math.max(0, P.exp-50);
    if(sceneId === 'planet'){ PLANET.flying = false; toast('你被救回青云宗养伤'); buildScene('village'); }
    else { player.x = sceneDef().w/2; player.y = sceneDef().h/2; }
    Bus.emit('Event.Player.Died',{});
    sfx('fail');
  }
  updateHUD();
}

/* ---------- 交互 ---------- */
function nearestInteract(){
  let best=null, bd=90;
  entities.forEach(e=>{
    if(e.kind==='portal'||e.kind==='npc'||e.kind==='interact'||e.kind==='pickup'){
      const d=Math.hypot(e.x-player.x,e.y-player.y);
      if(d<bd){bd=d;best=e;}
    }
  });
  return best;
}
function tryInteract(){
  const e = nearestInteract(); if(!e) return;
  if(e.kind==='portal'){ buildScene(e.to); toast(`前往【${sceneDef().name}】`); saveGame(); return; }
  if(e.kind==='pickup'){
    if(e.respawn>0) return;
    addItem(e.id,1); toast(`获得【${ITEMS[e.id].name}】`);
    e.respawn=8; sfx('pickup'); return;
  }
  if(e.kind==='npc'){ openDialogue(e); return; }
  if(e.kind==='interact'){
    if(e.id==='meditate'){ gainExp(8,'打坐修炼'); burst(player.x,player.y,'#38bdf8',10); }
    if(e.id==='furnace'){ togglePanel('alchemy'); }
    if(e.id==='tribulation'){ tryTribulation(); }
    if(e.id==='arena'){ tryTournament(); }
    if(e.id==='tasks'){ openTasks(); }
  }
}
function tryTribulation(){
  if(atMaxRealm()){ toast('已至渡劫大圆满，无需再渡'); return; }
  if(!P.flags.breakReady){ toast(`修为未满（${P.exp}/${expNeed(P.realm,P.stage)}），继续修炼！`); return; }
  showTribulation(()=>{
    const r = attemptBreakthrough();
    if(r.ok) showBreakthroughCinematic(r);
    else showTribulationFailure(r);
  });
}
let duelOpp = null; // 同一时间只允许一场演武
function tryTournament(){
  if(duelOpp && duelOpp.hp>0){ toast('演武对手仍在场上！'); return; }
  // Rival scaled to the player's own power (90%), so a duel is winnable at any stage.
  const opp = makeMonster(MONSTERS[3], player.x+120, player.y);
  const a = attrsFromCP(Math.max(10, Math.round(P.cp*0.9)));
  opp.name='演武对手'; opp.duel=true; opp.realm=P.realm; opp.stage=P.stage;
  opp.hp=a.hp; opp.maxHp=a.hp; opp.atk=a.atk; opp.def=Math.round(a.def*0.8);
  opp.stunT=0; opp.spd=0.8;
  entities.push(opp); duelOpp = opp;
  toast('演武挑战开始！击败对手！');
}
function duelWon(m){
  m.dead = true; duelOpp = null;
  P.tournamentWins++; questProgress('tournament',1); addStones(80);
  burst(m.x,m.y,'#facc15',20);
  toast(`演武胜利！+80 灵石（累计 ${P.tournamentWins} 胜）`);
  sfx('kill'); updateHUD();
}

/* ---------- 粒子 / 飘字 ---------- */
function burst(x,y,color,n){ for(let i=0;i<n;i++) particles.push({x,y,vx:(Math.random()-0.5)*220,vy:(Math.random()-0.5)*220,life:0.5+Math.random()*0.4,color,r:2+Math.random()*3}); }
function spawnSlash(x,y){ particles.push({x,y,vx:0,vy:0,life:0.15,color:'#fff',r:14,slash:true}); }
function floater(x,y,text,color){ floaters.push({x,y,text,color,life:1}); }

/* ---------- 更新 ---------- */
let lastT = 0;
/* Biome under the player on the planet; 'grassland' elsewhere. */
function playerBiome(){
  if(sceneId !== 'planet') return 'grassland';
  return wgBiome(Math.floor(player.x / TILE_PX), Math.floor(player.y / TILE_PX));
}
function update(dt){
  gameTime += dt;
  // 移动
  let dx=(keys['d']?1:0)-(keys['a']?1:0), dy=(keys['s']?1:0)-(keys['w']?1:0);
  const len=Math.hypot(dx,dy);
  if(len>0 && !player.dead){
    const spd = (150 + P.spd*0.15) * skyEffects(skyT(), playerBiome()).player;
    const ox = player.x, oy = player.y;
    player.x += dx/len*spd*dt; player.y += dy/len*spd*dt;
    if(sceneId === 'planet' && !PLANET.flying){ // on foot: slide along the coast, never into water or peaks
      const nx = player.x, ny = player.y;
      player.x = ox; player.y = oy;
      if(wgWalkable(nx, oy)) player.x = nx;
      if(wgWalkable(player.x, ny)) player.y = ny;
    }
    if(dx!==0) player.face = dx>0?1:-1;
  }
  collide(player);
  player.atkCd=Math.max(0,player.atkCd-dt);
  player.hurtT=Math.max(0,player.hurtT-dt);
  player.dashT=Math.max(0,player.dashT-dt);
  // 技能冷却
  SKILLS.forEach(s=>{ if(s._cd) s._cd=Math.max(0,s._cd-dt); });
  // 灵力回复
  P.mp = Math.min(P.maxMp, P.mp + P.maxMp*0.02*dt);
  // 怪物 AI
  entities.forEach(e=>{
    if(e.kind==='pickup' && e.respawn>0) e.respawn-=dt;
    if(e.kind!=='monster'||e.hp<=0) return;
    e.atkCd=Math.max(0,e.atkCd-dt); e.hurtT=Math.max(0,e.hurtT-dt);
    if(e.slowT>0) e.slowT-=dt; if(e.stunT>0) e.stunT-=dt;
    if(hitStop>0) return;   // enemies freeze during impact frames
    const ox = e.x, oy = e.y;
    const d = Math.hypot(player.x-e.x, player.y-e.y);
    const aggro = P.finger.id==='shadow'? 180: 320;
    const now = skyT();
    const fx = skyEffects(now, playerBiome());
    const active = !e.eco || ecoIsActive(e.eco.species, now);   // dens at night or in storms
    const weatherSpeed = fx.beast;
    if(e.eco && e.eco.flees && d < 200 && e.stunT<=0){          // prey runs from the player
      const sp = 90*e.spd*1.4*weatherSpeed;
      if(d>0){ e.x += (e.x-player.x)/d*sp*dt; e.y += (e.y-player.y)/d*sp*dt; }
    } else if(e.stunT<=0 && d<aggro && active){
      if(!e.engaged) startFight(e);
      const sp = 90*e.spd*(e.slowT>0?0.5:1)*weatherSpeed;
      if(d>50){ e.x += (player.x-e.x)/d*sp*dt; e.y += (player.y-e.y)/d*sp*dt; }
      else if(e.atkCd<=0){ e.atkCd=1.0; hurtPlayer(Math.round(e.atk*0.8), e); }
    } else if(e.engaged && d > aggro*1.5){ e.engaged = false;
    } else if(d>500){
      // 回巢
      e.x += (e.home.x-e.x)*0.5*dt; e.y += (e.home.y-e.y)*0.5*dt;
    }
    if(sceneId === 'planet' && !wgWalkable(e.x, e.y)){ e.x = ox; e.y = oy; } // beasts do not enter water
    collide(e);
  });
  // 清理死亡怪物（保留掉落提示）
  entities = entities.filter(e=>!(e.kind==='monster'&&e.dead));
  // 粒子
  particles.forEach(p=>{ p.x+=p.vx*dt; p.y+=p.vy*dt; p.life-=dt; });
  castRings.forEach(r=>{ r.t+=dt; });
  for(let i=castRings.length-1;i>=0;i--) if(castRings[i].t>=castRings[i].life) castRings.splice(i,1);
  if(hitStop>0) hitStop=Math.max(0,hitStop-dt);
  particles = particles.filter(p=>p.life>0);
  floaters.forEach(f=>{ f.y-=30*dt; f.life-=dt; });
  floaters = floaters.filter(f=>f.life>0);
  // 相机
  cam.x += (player.x-W/2 - cam.x)*0.12;
  cam.y += (player.y-H/2 - cam.y)*0.12;
  if(isFinite(sceneDef().w)){
    cam.x = Math.max(0, Math.min(sceneDef().w-W, cam.x));
    cam.y = Math.max(0, Math.min(sceneDef().h-H, cam.y));
  }
  if(shake>0) shake=Math.max(0,shake-dt*20);
  // 交互提示
  const near = nearestInteract();
  document.getElementById('interact-tip').textContent = near ? (near.label || (near.kind==='npc'?`与 ${near.name} 对话（E）`: near.kind==='portal'? near.label+'（E）': near.kind==='pickup'? `采集 ${ITEMS[near.id].name}（E）`:'')) : '';
  // 锁定目标失效
  if(lockTarget && (lockTarget.hp<=0 || !entities.includes(lockTarget))) lockTarget=null;
}

/* ---------- 渲染 ---------- */
function draw(){
  const s = sceneDef();
  ctx.save();
  if(shake>0) ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);
  ctx.fillStyle = s.bg; ctx.fillRect(0,0,W,H);
  ctx.save(); ctx.translate(-cam.x,-cam.y);
  // 地面网格
  ctx.strokeStyle='rgba(255,255,255,0.04)'; ctx.lineWidth=1;
  if(sceneId === 'planet'){ drawPlanetTerrain(); }
  else {
    for(let x=0;x<s.w;x+=60){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,s.h); ctx.stroke(); }
    for(let y=0;y<s.h;y+=60){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(s.w,y); ctx.stroke(); }
  }
  // 实体
  entities.forEach(e=>{
    if(e.kind==='prop'){ drawIcon(ctx, e.label, e.x+e.w/2, e.y+e.h/2, 30, '#cbd5e1'); }
    else if(e.kind==='portal'){
      ctx.fillStyle='rgba(56,189,248,0.25)'; ctx.beginPath(); ctx.arc(e.x,e.y,e.r,0,7); ctx.fill();
      ctx.strokeStyle='#38bdf8'; ctx.lineWidth=2; ctx.stroke();
      drawIcon(ctx, 'ui_portal', e.x, e.y, 30, '#7dd3fc');
      ctx.font='12px sans-serif'; ctx.fillStyle='#bae6fd'; ctx.fillText(e.label, e.x, e.y-34);
    }
    else if(e.kind==='pickup'){
      if(e.respawn>0) return;
      drawIcon(ctx, ITEMS[e.id].icon, e.x, e.y, 22, QUALITY[ITEMS[e.id].q||0].color);
    }
    else if(e.kind==='npc'){
      ctx.fillStyle=e.color; ctx.beginPath(); ctx.arc(e.x,e.y,e.r,0,7); ctx.fill();
      drawIcon(ctx, e.icon, e.x, e.y, 26, '#f5f5f4');
      ctx.font='11px sans-serif'; ctx.fillStyle='#fff'; ctx.fillText(e.name, e.x, e.y-26);
      const fav = P.favors[e.id]||0;
      if(fav!==0){ ctx.fillStyle = fav>0?'#4ade80':'#ef4444'; ctx.fillText(fav>0?`好感+${fav}`:`好感${fav}`, e.x, e.y-38); }
    }
    else if(e.kind==='interact'){
      ctx.fillStyle='rgba(250,204,21,0.18)'; ctx.beginPath(); ctx.arc(e.x,e.y,e.r,0,7); ctx.fill();
      drawIcon(ctx, e.icon, e.x, e.y, 30, '#fde68a');
    }
    else if(e.kind==='monster'){
      ctx.fillStyle = e.hurtT>0? '#ef4444' : (e.boss?'#7c2d12':'#3f3f46');
      ctx.beginPath(); ctx.arc(e.x,e.y,e.r,0,7); ctx.fill();
      drawIcon(ctx, e.icon, e.x, e.y, 26, '#f5f5f4');
      // 血条
      ctx.fillStyle='#000'; ctx.fillRect(e.x-20,e.y-30,40,5);
      ctx.fillStyle='#ef4444'; ctx.fillRect(e.x-20,e.y-30,40*Math.max(0,e.hp/e.maxHp),5);
      ctx.font='10px sans-serif'; ctx.fillStyle='#fff'; ctx.fillText(`${e.name} ${realmLabel(e.realm,e.stage)}`, e.x, e.y-36);
      if(lockTarget===e){ ctx.strokeStyle='#facc15'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(e.x,e.y,e.r+6,0,7); ctx.stroke(); }
    }
  });
  // 玩家
  if(!player.dead){
    ctx.fillStyle = player.hurtT>0? '#ef4444' : '#2563eb';
    ctx.beginPath(); ctx.arc(player.x,player.y,player.r,0,7); ctx.fill();
    drawIcon(ctx, 'npc_player', player.x, player.y, 22, '#e0f2fe');
    ctx.font='11px sans-serif'; ctx.fillStyle='#fff'; ctx.fillText(P.name, player.x, player.y-26);
    if(player.dashT>0){ ctx.strokeStyle='#a78bfa'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(player.x,player.y,player.r+8,0,7); ctx.stroke(); }
  }
  // 施法光环
  castRings.forEach(r=>{ const k=r.t/r.life; ctx.strokeStyle=r.color; ctx.globalAlpha=1-k; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(r.x,r.y,18+k*70,0,7); ctx.stroke(); });
  ctx.globalAlpha=1;
  // 粒子
  particles.forEach(p=>{
    ctx.globalAlpha = Math.max(0,p.life*2);
    ctx.fillStyle=p.color; ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,7); ctx.fill();
  });
  ctx.globalAlpha=1;
  // 飘字
  ctx.font='bold 14px sans-serif'; ctx.textAlign='center';
  floaters.forEach(f=>{ ctx.globalAlpha=Math.max(0,f.life); ctx.fillStyle=f.color; ctx.fillText(f.text,f.x,f.y); });
  ctx.globalAlpha=1;
  ctx.restore();
  // Screen space: sky, weather, and the hurt vignette.
  if(sceneId === 'planet') skyDraw(ctx);
  if(player.hurtT>0){
    const a = Math.min(1, player.hurtT/0.2)*0.45;
    const g = ctx.createRadialGradient(W/2,H/2,H*0.35,W/2,H/2,H*0.85);
    g.addColorStop(0,'rgba(180,0,0,0)'); g.addColorStop(1,`rgba(180,0,0,${a.toFixed(3)})`);
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  }
  ctx.restore();
}

function loop(t){
  requestAnimationFrame(loop); // always reschedule, even if this frame throws
  const dt = Math.min(0.05, (t-lastT)/1000||0.016); lastT=t;
  if(!P) return; // title screen: nothing to simulate or draw yet
  try{
    skyUpdate(dt);          // the clock runs in every scene
    audioAmbience(skyT());
    if(COSMOS.mode){ cosFrame(); return; }
    if(sceneId === 'planet'){
      planetPrepare();
      if(!isPanelOpen()) update(dt);
      draw(); updateSceneLabel(); return;
    }
    if(!isPanelOpen()) update(dt);
    draw();
  }catch(e){ console.error('frame error', e); }
}
