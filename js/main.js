/* ============================================================
   入口：标题界面 / 随机开局 / 存档续玩 / 游戏循环启动
   对应 UE5：BP_GameMode · L_Main 持久关卡 · 随机角色生成
   ============================================================ */
'use strict';

let selectedRoot = null, selectedFinger = null, rolledName = '', rolledOrigin = '';

function rollNewCharacter(){
  rolledName = randomName();
  rolledOrigin = ORIGINS[Math.floor(Math.random()*ORIGINS.length)];
  selectedRoot = rollRoot();
  selectedFinger = GOLDEN_FINGERS[Math.floor(Math.random()*GOLDEN_FINGERS.length)];
  renderPreview();
}
function renderPreview(){
  const r = ROOT_QUALITY[selectedRoot.qualityIdx];
  const roots = selectedRoot.elements.map((e,i)=>`<span class="tag" style="color:${ELEMENT_COLOR[e]}">${e}·${selectedRoot.strengths[i]}</span>`).join(' ');
  $('preview').innerHTML = `
    <div class="kv"><span>姓名</span><span>${rolledName}</span></div>
    <div class="kv"><span>出身</span><span>${rolledOrigin}</span></div>
    <div class="kv"><span>灵根</span><span>${r.name}　${r.desc}</span></div>
    <div class="kv"><span>五行</span><span>${roots}</span></div>
    <div class="kv"><span>金手指</span><span>${iconSVG(selectedFinger.icon,'#fde68a',16)} ${selectedFinger.name}：${selectedFinger.desc}</span></div>`;
}
function startNewGame(){
  clearSave();
  P = newPlayer(rolledName, rolledOrigin, selectedRoot, selectedFinger);
  recalcAttrs(); P.hp=P.maxHp; P.mp=P.maxMp;
  Bus.emit('Event.Player.Spawned',{name:P.name});
  enterGame(true);
}
function continueGame(){
  const s = loadGame(); if(!s) return;
  P = s; recalcAttrs();
  enterGame(false);
}
function enterGame(fresh){
  $('title').style.display='none';
  buildScene(P.flags.lastScene || 'village');
  updateHUD();
  toast(fresh? `${P.name}，你的修仙之路从【${sceneDef().name}】开始` : '欢迎回来，道友');
  if(fresh) toast('按 WASD 移动 · J 攻击 · 1-4 功法 · E 互动 · I 储物 · C 角色 · M 地图 · Esc 暂停');
}

/* 每 2 秒自动存档 + 记录场景 */
setInterval(()=>{ if(P){ P.flags.lastScene=sceneId; saveGame(); } }, 2000);

/* 启动 */
window.addEventListener('DOMContentLoaded', ()=>{
  rollNewCharacter();
  const hasSave = !!loadGame();
  $('btn-continue').style.display = hasSave? 'inline-block':'none';
  $('btn-continue').onclick = continueGame;
  $('btn-new').onclick = startNewGame;
  $('btn-reroll').onclick = rollNewCharacter;
  $('title').style.display='flex';
  requestAnimationFrame(loop); // loop() reschedules itself; guarded until P exists
});
