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
  $('hud-stones').innerHTML = `${iconSVG('ui_coins','#67e8f9',14)} ${P.stones}`;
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
    d.innerHTML = `<div class="k">${i+1}</div><div class="ic">${iconSVG(sk.icon,'#fde68a',34)}</div><div class="nm">${sk.name}</div>`+
      ((sk._cd||0)>0?`<div class="cd">${sk._cd.toFixed(1)}</div>`:'');
    d.onclick=()=>useSkill(i);
    bar.appendChild(d);
  });
}
let _sceneLabelLast = '';
function updateSceneLabel(){
  const s = sceneDef();
  const txt = sceneId === 'planet' ? planetStatusText() : `${s.name} · ${(s.desc || '').split(' · ').pop()}`;
  if(txt !== _sceneLabelLast){ _sceneLabelLast = txt; $('scene-label').textContent = txt; }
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
      <span class="ic">${iconSVG(it.icon,QUALITY[it.q||0].color,26)}</span><span class="nm" style="color:${QUALITY[it.q||0].color}">${it.name} ×${n}</span>
      <span class="ds">${it.desc}</span>
      ${useable? `<button onclick="useItem('${id}')">${it.type==='丹药'?'服用':'装备'}</button>`:''}
      ${it.type==='货币'?'':`<button onclick="sellItem('${id}')">出售 ${Math.round(itemPrice(id)*0.5)}</button>`}
    </div>`;
  }).join('');
  return `<h2>储物袋 · 灵石 ${iconSVG('ui_coins','#67e8f9',18)}${P.stones}</h2><div class="list">${rows||'<p>空空如也</p>'}</div>
  <p class="hint">装备：武器 ${ITEMS[P.equipped.weapon].name} · 护甲 ${ITEMS[P.equipped.armor].name}</p>`;
}
function useItem(id){
  const it = ITEMS[id];
  if(it.type==='丹药'){
    if(id==='pill_exp'){ removeItem(id); gainExp(150,'聚气丹'); }
    else if(id==='pill_heal'){ removeItem(id); P.hp=Math.min(P.maxHp,P.hp+Math.round(P.maxHp*0.5)); toast('回复 50% 气血'); }
    else if(id==='wine'){ removeItem(id); P.mp=Math.min(P.maxMp,P.mp+Math.round(P.maxMp*0.5)); toast('回复 50% 灵力'); }
    else if(id==='food'){ removeItem(id); P.hp=Math.min(P.maxHp,P.hp+Math.round(P.maxHp*0.25)); toast('灵膳入腹，回复 25% 气血'); }
    else if(id==='pill_break'){ toast('破境丹会在渡劫时自动生效（+20% 成功率）'); return togglePanel('inventory'); }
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
  const profs = PROFESSIONS.map(p=>`<div class="kv"><span>${iconSVG(p.icon,'#fde68a',16)} ${p.name}</span><span>${PROF_TITLES[profLevel(P.prof[p.id])-1]} (${P.prof[p.id]})</span></div>`).join('');
  const skills = P.skills.map(id=>{const s=SKILLS.find(x=>x.id===id);return `<span class="tag">${iconSVG(s.icon,'#fde68a',14)}${s.name}</span>`}).join(' ');
  return `<h2>${P.name} · ${realmLabel(P.realm,P.stage)}</h2>
  <div class="grid2">
    <div>
      <div class="kv"><span>出身</span><span>${P.origin}</span></div>
      <div class="kv"><span>灵根</span><span>${r.name}（${r.desc}）</span></div>
      <div class="kv"><span>五行</span><span>${roots}</span></div>
      <div class="kv"><span>金手指</span><span>${iconSVG(f.icon,'#fde68a',16)} ${f.name}：${f.desc}</span></div>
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
    <div class="row"><span class="ic">${iconSVG('pill_exp','#fde68a',26)}</span><span class="nm">聚气丹</span><span class="ds">消耗 2 株青芽草 · 成功率 ${Math.round((0.6+(P.finger.id==='danfire'?0.25:0)+(lv-1)*0.05)*100)}% · 库存青芽草 ${herbs}</span><button ${herbs<2?'disabled':''} onclick="doAlchemy();renderAlchemyRefresh()">炼制</button></div>
    <div class="row"><span class="ic">${iconSVG('sword_iron','#fde68a',26)}</span><span class="nm">玄铁剑</span><span class="ds">消耗 2 块玄铁 · 成功率 70% · 库存玄铁 ${ores}</span><button ${ores<2?'disabled':''} onclick="doForge();renderAlchemyRefresh()">炼器</button></div>
  </div>
  <p class="hint">炼丹经验 ${P.prof.alchemy}。采集青芽草与玄铁以供炼制。</p>`;
}
function renderAlchemyRefresh(){ $('panel-body').innerHTML = renderAlchemy(); updateHUD(); }

function renderMap(){
  const rows = Object.entries(SCENES).map(([id,s])=>`<div class="row"><span class="nm">${s.name}</span><span class="ds">${s.desc}</span>${id===sceneId?'<span class="tag">当前</span>':`<button onclick="travel('${id}')">前往</button>`}</div>`).join('');
  return `<h2>地图 · 主线</h2><div class="list">${rows}</div><p class="hint">快速传送仅限已解锁区域（MVP 全部开放）。</p>`;
}
function travel(id){ closePanel(); buildScene(id); toast(`抵达【${sceneDef().name}】`); saveGame(); }

function renderShop(){
  const buy = ['herb_low','ore_low','pill_exp','pill_heal','wine','food','sword_iron','armor_iron','pill_break','herb_mid','ore_mid','talisman'];
  const rows = buy.map(id=>{const it=ITEMS[id]; const p=itemPrice(id); return `<div class="row" style="border-color:${QUALITY[it.q||0].color}"><span class="ic">${iconSVG(it.icon,QUALITY[it.q||0].color,26)}</span><span class="nm">${it.name}</span><span class="ds">${it.desc}</span><button onclick="buyItem('${id}')">购买 ${p} ${iconSVG('ui_coins','#67e8f9',13)}</button></div>`}).join('');
  return `<h2>万宝楼 · 灵石 ${iconSVG('ui_coins','#67e8f9',18)}${P.stones}</h2><div class="list">${rows}</div>`;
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
  $('dlg-name').innerHTML = `${iconSVG(npc.icon,'#7dd3fc',18)} ${npc.name} · ${npc.role}`;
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

/* ---------- 宗门任务板（界面层） ---------- */
function openTasks(){
  if(!P.sect.joined){ toast('需先拜入青云宗'); return; }
  const a = P.sect.active;
  const rows = SECT_TASKS.map(t=>{
    const mine = a && a.id===t.id;
    const prog = mine ? `${taskProgress()}/${t.count}` : '';
    const btn = mine
      ? `<button onclick="doClaimTask()">交付 ${prog}</button>`
      : `<button ${a?'disabled':''} onclick="doAcceptTask('${t.id}')">接取</button>`;
    return `<div class="row"><span class="nm">${t.name}</span><span class="ds">奖励：贡献 +${t.reward.contrib} · 灵石 +${t.reward.stones}</span>${btn}</div>`;
  }).join('');
  openPanelHTML('tasks', `<h2>宗门任务板 · 贡献 ${P.sect.contrib}</h2><div class="list">${rows}</div>
    <p class="hint">接取一项任务后方可接取其他任务。击杀或采集计入接取之后的进度。</p>`);
}
function doAcceptTask(id){ const r=acceptTask(id); toast(r.msg); openTasks(); }
function doClaimTask(){ const r=claimTask(); toast(r.msg); updateHUD(); openTasks(); }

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
function showTribulationFailure(r){
  sfx('fail'); shake=10;
  const pct = Math.round(r.chance*100);
  toast(`天劫反噬！突破失败（成功率 ${pct}%），修为受损，继续修炼再来`);
  updateHUD();
}
function showBreakthroughCinematic(r){
  const s = realmLabel(P.realm,P.stage);
  const o = $('cinema');
  $('cinema-text').innerHTML = `<div class="big">突破成功</div><div class="sub">${s}</div><div class="sub2">${REALMS[P.realm].unlock}</div>`;
  o.style.display='flex';
  setTimeout(()=>{ o.style.display='none'; }, 2600);
  // 主线第七幕：渡劫飞升
  if(P.quests.active==='q7'){
    P.quests.progress.q7 = P.realm;
    if(P.realm>=MAX_REALM){ P.quests.done.push('q7'); P.quests.active=null; setTimeout(showEnding, 2800); }
  }
  updateHUD(); saveGame();
}
function showEnding(){
  $('ending-stats').innerHTML = `
    <div class="kv"><span>道号</span><span>${P.name}（${P.origin}）</span></div>
    <div class="kv"><span>最终境界</span><span>${realmLabel(P.realm,P.stage)}</span></div>
    <div class="kv"><span>击杀妖兽</span><span>${P.kills}</span></div>
    <div class="kv"><span>炼丹次数</span><span>${P.alchemyCount}</span></div>
    <div class="kv"><span>演武胜场</span><span>${P.tournamentWins}</span></div>
    <div class="kv"><span>立场</span><span>${P.stance>=60?'正道':P.stance<=-60?'魔道':'中立'}（业力 ${P.karma}）</span></div>`;
  $('ending').style.display='flex';
}
function closeEnding(){ $('ending').style.display='none'; }
