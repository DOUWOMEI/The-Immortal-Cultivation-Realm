/* ============================================================
   界面层：HUD / 面板 / 对话 / 商店 / 任务 / 渡劫演出 / 音效
   对应 UE5：UMG + Common UI · WBP_HUD · WBP_Dialogue · 字符串表
   ============================================================ */
'use strict';

const $ = id => document.getElementById(id);

/* ---------- 音效（WebAudio 程序化合成，无外部素材） ---------- */
let AC = null;
function sfx(kind){
  try{
    AC = AC || new (window.AudioContext||window.webkitAudioContext)();
    const t = AC.currentTime;
    const map = {
      swing:[520,0.06,'triangle'], hit:[260,0.08,'square'], skill:[780,0.18,'sawtooth'],
      kill:[140,0.25,'square'], dash:[900,0.08,'sine'], pickup:[1100,0.1,'sine'],
      craft:[660,0.2,'triangle'], fail:[120,0.3,'sawtooth'], levelup:[1200,0.5,'sine'],
    };
    const [f,d,type] = map[kind]||[440,0.1,'sine'];
    const o = AC.createOscillator(), g = AC.createGain();
    o.type=type; o.frequency.setValueAtTime(f,t);
    o.frequency.exponentialRampToValueAtTime(f*0.5,t+d);
    g.gain.setValueAtTime(0.05,t); g.gain.exponentialRampToValueAtTime(0.0001,t+d);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t+d);
  }catch(e){}
}

/* ---------- 提示 ---------- */
function toast(msg){
  const box = $('toasts');
  const el = document.createElement('div');
  el.className='toast'; el.textContent=msg;
  box.appendChild(el);
  while(box.children.length>5) box.removeChild(box.firstChild);
  setTimeout(()=>el.classList.add('out'), 2600);
  setTimeout(()=>el.remove(), 3200);
}

/* ---------- HUD ---------- */
function updateHUD(){
  if(!P) return;
  const need = expNeed(P.realm,P.stage);
  const pct = (v,m)=> Math.max(0,Math.min(100,(v/m)*100))+'%';
  $('bar-hp').style.width = pct(P.hp,P.maxHp);
  $('bar-mp').style.width = pct(P.mp,P.maxMp);
  $('bar-exp').style.width = pct(P.exp,need);
  $('hud-name').textContent = P.name;
  $('hud-realm').textContent = realmLabel(P.realm,P.stage);
  $('hud-cp').textContent = `战力 ${P.cp}`;
  $('hud-stones').textContent = `💎 ${P.stones}`;
  $('hud-stance').textContent = `${P.stance>=60?'正道':P.stance<=-60?'魔道':'中立'} · 业力 ${P.karma}`;
  $('hud-hp-txt').textContent = `${Math.round(P.hp)}/${P.maxHp}`;
  $('hud-mp-txt').textContent = `${Math.round(P.mp)}/${P.maxMp}`;
  $('hud-exp-txt').textContent = `${P.exp}/${need}`;
  const q = QUESTS.find(x=>x.id===P.quests.active);
  $('hud-quest').textContent = q ? `【${q.act}】${q.name}：${q.desc}（${P.quests.progress[q.id]||0}/${q.count}）` : '主线完成';
  // 技能栏
  const bar = $('skillbar'); bar.innerHTML='';
  P.skills.forEach((sid,i)=>{
    const sk = SKILLS.find(s=>s.id===sid);
    const d = document.createElement('div'); d.className='skill';
    d.innerHTML = `<div class="k">${i+1}</div><div class="ic">${sk.icon}</div><div class="nm">${sk.name}</div>`+
      ((sk._cd||0)>0?`<div class="cd">${sk._cd.toFixed(1)}</div>`:'');
    d.onclick=()=>useSkill(i);
    bar.appendChild(d);
  });
}
function updateSceneLabel(){
  const s = sceneDef();
  $('scene-label').textContent = `${s.name} · ${s.sub}`;
}
setInterval(()=>{ if(P && !isPanelOpen()) updateHUD(); }, 250);

/* ---------- 面板系统 ---------- */
let openPanel = null;
function isPanelOpen(){ return !!openPanel || !!dialogOpen || !!$('title').style.display.match(/flex|block/); }
function togglePanel(name){
  if(!P) return;
  if(openPanel===name){ closePanel(); return; }
  if(name==='pause'){ openPanelHTML('pause', '<h2>暂停</h2><div class="btns"><button onclick="closePanel()">继续修行</button><button onclick="saveGame();toast(\'已存档\');">保存</button><button onclick="backToTitle()">返回主界面</button></div>'); return; }
  const r = {
    inventory: renderInventory,
    character: renderCharacter,
    alchemy: renderAlchemy,
    map: renderMap,
    shop: renderShop,
  }[name];
  if(!r) return;
  openPanel = name;
  $('panel').style.display='flex';
  $('panel-body').innerHTML = r();
  sfx('pickup');
}
function openPanelHTML(name, html){
  openPanel = name; $('panel').style.display='flex'; $('panel-body').innerHTML=html;
}
function closePanel(){ openPanel=null; $('panel').style.display='none'; updateHUD(); }
function backToTitle(){ saveGame(); closePanel(); $('title').style.display='flex'; }

function renderInventory(){
  const rows = Object.entries(P.inventory).map(([id,n])=>{
    const it = ITEMS[id]; if(!it) return '';
    const useable = ['丹药','法器','防具'].includes(it.type);
    return `<div class="row" style="border-color:${QUALITY[it.q||0].color}">
      <span class="ic">${it.icon}</span><span class="nm" style="color:${QUALITY[it.q||0].color}">${it.name} ×${n}</span>
      <span class="ds">${it.desc}</span>
      ${useable? `<button onclick="useItem('${id}')">${it.type==='丹药'?'服用':'装备'}</button>`:''}
      ${it.type==='货币'?'':`<button onclick="sellItem('${id}')">出售 ${Math.round(itemPrice(id)*0.5)}</button>`}
    </div>`;
  }).join('');
  return `<h2>储物袋 · 灵石 💎${P.stones}</h2><div class="list">${rows||'<p>空空如也</p>'}</div>
  <p class="hint">装备：武器 ${ITEMS[P.equipped.weapon].name} · 护甲 ${ITEMS[P.equipped.armor].name}</p>`;
}
function useItem(id){
  const it = ITEMS[id];
  if(it.type==='丹药'){
    if(id==='pill_exp'){ removeItem(id); gainExp(150,'聚气丹'); }
    else if(id==='pill_heal'){ removeItem(id); P.hp=Math.min(P.maxHp,P.hp+Math.round(P.maxHp*0.5)); toast('回复 50% 气血'); }
    else if(id==='wine'){ removeItem(id); P.mp=Math.min(P.maxMp,P.mp+Math.round(P.maxMp*0.5)); toast('回复 50% 灵力'); }
    else if(id==='food'){ removeItem(id); P.hp=Math.min(P.maxHp,P.hp+Math.round(P.maxHp*0.25)); toast('灵膳入腹，回复 25% 气血'); }
    else if(id==='pill_break'){ toast('破境丹需在渡劫台使用（已存入）'); return togglePanel('inventory'); }
  } else if(it.type==='法器'){
    removeItem(id); const old=P.equipped.weapon; addItem(old,1); P.equipped.weapon=id; recalcAttrs(); toast(`装备【${it.name}】`);
  } else if(it.type==='防具'){
    removeItem(id); const old=P.equipped.armor; addItem(old,1); P.equipped.armor=id; recalcAttrs(); toast(`装备【${it.name}】`);
  }
  updateHUD(); saveGame(); $('panel-body').innerHTML = renderInventory();
}
function sellItem(id){
  if(!removeItem(id)) return;
  const price = Math.round(itemPrice(id)*0.5); addStones(price); toast(`出售获得 ${price} 灵石`);
  updateHUD(); saveGame(); $('panel-body').innerHTML = renderInventory();
}

function renderCharacter(){
  const r = ROOT_QUALITY[P.root.qualityIdx];
  const roots = P.root.elements.map((e,i)=>`<span class="tag" style="color:${ELEMENT_COLOR[e]}">${e}·${P.root.strengths[i]}</span>`).join(' ');
  const f = P.finger;
  const profs = PROFESSIONS.map(p=>`<div class="kv"><span>${p.icon} ${p.name}</span><span>${PROF_TITLES[profLevel(P.prof[p.id])-1]} (${P.prof[p.id]})</span></div>`).join('');
  const skills = P.skills.map(id=>{const s=SKILLS.find(x=>x.id===id);return `<span class="tag">${s.icon}${s.name}</span>`}).join(' ');
  return `<h2>${P.name} · ${realmLabel(P.realm,P.stage)}</h2>
  <div class="grid2">
    <div>
      <div class="kv"><span>出身</span><span>${P.origin}</span></div>
      <div class="kv"><span>灵根</span><span>${r.name}（${r.desc}）</span></div>
      <div class="kv"><span>五行</span><span>${roots}</span></div>
      <div class="kv"><span>金手指</span><span>${f.icon} ${f.name}：${f.desc}</span></div>
      <div class="kv"><span>立场</span><span>${P.stance>=60?'正道':P.stance<=-60?'魔道':'中立'}（${P.stance}）</span></div>
      <div class="kv"><span>业力</span><span>${P.karma}</span></div>
      <div class="kv"><span>宗门</span><span>${P.sect.joined? SECT_RANKS[P.sect.rank]+' · 贡献 '+P.sect.contrib : '未入宗'}</span></div>
      <div class="kv"><span>击杀 / 炼丹 / 演武</span><span>${P.kills} / ${P.alchemyCount} / ${P.tournamentWins}</span></div>
    </div>
    <div>
      <div class="kv"><span>战力</span><span>${P.cp}</span></div>
      <div class="kv"><span>气血</span><span>${P.maxHp}</span></div>
      <div class="kv"><span>灵力</span><span>${P.maxMp}</span></div>
      <div class="kv"><span>攻击 / 防御</span><span>${P.atk} / ${P.def}</span></div>
      <div class="kv"><span>速度 / 神识</span><span>${P.spd} / ${P.spi}</span></div>
      <div class="kv"><span>功法</span><span>${skills}</span></div>
      <h3>副职业</h3>${profs}
    </div>
  </div>
  <p class="hint">可在储物袋中切换装备；功法搭配在后续版本开放。</p>`;
}

function renderAlchemy(){
  const herbs = P.inventory.herb_low||0;
  const ores = P.inventory.ore_low||0;
  const lv = profLevel(P.prof.alchemy);
  return `<h2>炼丹房 · 炼丹师 ${PROF_TITLES[lv-1]}</h2>
  <div class="list">
    <div class="row"><span class="ic">💊</span><span class="nm">聚气丹</span><span class="ds">消耗 2 株青芽草 · 成功率 ${Math.round((0.6+(P.finger.id==='danfire'?0.25:0)+(lv-1)*0.05)*100)}% · 库存青芽草 ${herbs}</span><button ${herbs<2?'disabled':''} onclick="doAlchemy();renderAlchemyRefresh()">炼制</button></div>
    <div class="row"><span class="ic">⚔️</span><span class="nm">玄铁剑</span><span class="ds">消耗 2 块玄铁 · 成功率 70% · 库存玄铁 ${ores}</span><button ${ores<2?'disabled':''} onclick="doForge();renderAlchemyRefresh()">炼器</button></div>
  </div>
  <p class="hint">炼丹经验 ${P.prof.alchemy}。采集青芽草与玄铁以供炼制。</p>`;
}
function renderAlchemyRefresh(){ $('panel-body').innerHTML = renderAlchemy(); updateHUD(); if(P.alchemyCount>=3) questProgress('alchemy',0); }

function renderMap(){
  const rows = Object.entries(SCENES).map(([id,s])=>`<div class="row"><span class="nm">${s.name}</span><span class="ds">${s.desc}</span>${id===sceneId?'<span class="tag">当前</span>':`<button onclick="travel('${id}')">前往</button>`}</div>`).join('');
  return `<h2>地图 · 主线</h2><div class="list">${rows}</div><p class="hint">快速传送仅限已解锁区域（MVP 全部开放）。</p>`;
}
function travel(id){ closePanel(); buildScene(id); toast(`抵达【${sceneDef().name}】`); saveGame(); }

function renderShop(){
  const buy = ['herb_low','ore_low','pill_exp','pill_heal','wine','food','sword_iron','armor_iron','pill_break','herb_mid','ore_mid','talisman'];
  const rows = buy.map(id=>{const it=ITEMS[id]; const p=itemPrice(id); return `<div class="row" style="border-color:${QUALITY[it.q||0].color}"><span class="ic">${it.icon}</span><span class="nm">${it.name}</span><span class="ds">${it.desc}</span><button onclick="buyItem('${id}')">购买 ${p}💎</button></div>`}).join('');
  return `<h2>万宝楼 · 灵石 💎${P.stones}</h2><div class="list">${rows}</div>`;
}
function buyItem(id){
  const p = itemPrice(id);
  if(!spendStones(p)){ toast('灵石不足'); return; }
  addItem(id,1); toast(`购得【${ITEMS[id].name}】`); sfx('pickup');
  updateHUD(); saveGame(); $('panel-body').innerHTML = renderShop();
}

/* ---------- 对话 ---------- */
let dialogOpen = null;
function openDialogue(npc){
  dialogOpen = npc;
  $('dlg-name').textContent = `${npc.icon} ${npc.name} · ${npc.role}`;
  $('dlg-text').textContent = npc.dialog;
  const ch = $('dlg-choices'); ch.innerHTML='';
  npc.choices.forEach(c=>{
    const b = document.createElement('button'); b.textContent=c.t;
    b.onclick=()=>{ runFx(npc,c.fx); };
    ch.appendChild(b);
  });
  $('dialog').style.display='block';
}
function closeDialogue(){ dialogOpen=null; $('dialog').style.display='none'; }
function runFx(npc, fx){
  closeDialogue();
  if(fx==='none') return;
  if(fx==='join_sect'){
    if(P.sect.joined){ toast('你已是青云宗弟子'); return; }
    P.sect.joined=true; P.sect.rank=1; addFavor('elder',20);
    addKarma(5,'拜入正道宗门');
    addStones(20); toast('拜入青云宗！成为外门弟子 +20 灵石');
    if(P.quests.active==='q2') questProgress('talk',1);
    saveGame(); updateHUD();
  }
  if(fx==='open_shop') togglePanel('shop');
  if(fx==='open_alchemy') togglePanel('alchemy');
  if(fx==='open_tasks') openTasks();
  if(fx==='rest'){ if(spendStones(10)){ P.hp=P.maxHp; P.mp=P.maxMp; toast('一夜好眠，气血灵力全满'); } else toast('灵石不足'); updateHUD(); }
  if(fx.startsWith('accept_quest')){ toast('接受任务：击败 3 只青狼'); updateHUD(); }
}

/* ---------- 宗门任务板 ---------- */
const TASKS = [
  { id:'t1', name:'捉拿青狼', need:'kill_wolf', count:3, reward:{contrib:10, stones:40} },
  { id:'t2', name:'采集灵草', need:'herb', count:5, reward:{contrib:8, stones:25} },
  { id:'t3', name:'巡视练武场', need:'kill_any', count:6, reward:{contrib:15, stones:60} },
];
function openTasks(){
  if(!P.sect.joined){ toast('需先拜入青云宗'); return; }
  const rows = TASKS.map(t=>`<div class="row"><span class="nm">${t.name}</span><span class="ds">奖励：贡献 +${t.reward.contrib} · 灵石 +${t.reward.stones}</span><button onclick="claimTask('${t.id}')">领取完成</button></div>`).join('');
  openPanelHTML('tasks', `<h2>宗门任务板 · 贡献 ${P.sect.contrib}</h2><div class="list">${rows}</div><p class="hint">任务需在练武场完成对应击杀/采集，此处结算。</p>`);
}
function claimTask(id){
  const t = TASKS.find(x=>x.id===id);
  if(!t) return;
  // 简化结算：以击杀与采集记录为准
  let ok = false;
  if(t.need==='kill_wolf') ok = (P.flags.kill_wolf||0) >= t.count;
  else if(t.need==='kill_any') ok = (P.kills||0) >= t.count;
  else if(t.need==='herb'){ ok = (P.inventory.herb_low||0)>=t.count; if(ok) removeItem('herb_low',t.count); }
  if(!ok){ toast('任务条件未达成'); return; }
  if(P.flags['task_'+id]){ toast('任务已领取'); return; }
  P.flags['task_'+id]=true;
  P.sect.contrib+=t.reward.contrib; P.sect.tasksDone++; addStones(t.reward.stones);
  questProgress('sect_task',1);
  if(P.sect.contrib>=50 && P.sect.rank<2){ P.sect.rank=2; toast('晋升内门弟子！'); }
  toast(`任务完成：${t.name}`); saveGame(); updateHUD();
  openTasks();
}

/* ---------- 渡劫演出 ---------- */
function showTribulation(done){
  const o = $('tribulation'); o.style.display='flex';
  const txt = $('trib-text'); txt.textContent='天劫将至……';
  let n=0;
  const iv = setInterval(()=>{
    n++; sfx('skill'); shake=8;
    o.classList.add('flash'); setTimeout(()=>o.classList.remove('flash'),120);
    txt.textContent = ['雷云聚集…','第一道天雷！','第二道天雷！','第三道天雷！','天劫将散…'][Math.min(4,n-1)];
    if(n>=5){ clearInterval(iv); setTimeout(()=>{ o.style.display='none'; done(); }, 600); }
  }, 700);
}
function showBreakthroughCinematic(){
  // 大境界提示（结构体 Event.Realm.Broken 已广播）
  const s = realmLabel(P.realm,P.stage);
  const o = $('cinema');
  $('cinema-text').innerHTML = `<div class="big">突破成功</div><div class="sub">${s}</div><div class="sub2">${REALMS[P.realm].unlock}</div>`;
  o.style.display='flex';
  setTimeout(()=>{ o.style.display='none'; }, 2600);
  // 主线第七幕：统计大境界
  if(P.quests.active==='q7'){
    P.quests.progress.q7 = P.realm;
    if(P.realm>=8){ P.quests.done.push('q7'); P.quests.active=null; toast('🎉 飞升仙界！主线完成'); }
  }
  updateHUD(); saveGame();
}
