// Optional browser smoke test: loads index-2d.html in jsdom and plays a short scripted session.
// Setup (outside the repo):  mkdir /tmp/smoke && cd /tmp/smoke && npm i jsdom@24
// Run:  node /path/to/tests/smoke-jsdom.js   (set ROOT env to the repo path, default cwd)
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const fs = require('fs');
const root = (process.env.ROOT || process.cwd()).replace(/\/?$/, '') + '/';
let html = fs.readFileSync(root + 'index-2d.html', 'utf8');
// inline the scripts so jsdom runs them directly
html = html.replace(/<link[^>]*style.css[^>]*>/, '<style>' + fs.readFileSync(root + 'css/style.css', 'utf8') + '</style>');
html = html.replace(/<script src="(js\/[^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(root + f, 'utf8') + '</script>');
const errors = [];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) {
    w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
      get: (t, k) => (k in t ? t[k] : (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'createImageData' ? (w2, h2) => ({ width: w2, height: h2, data: new Uint8ClampedArray(w2 * h2 * 4) }) : (typeof k === 'string' && /^(fillText|fillRect|beginPath|arc|fill|stroke|moveTo|lineTo|save|restore|translate|strokeRect|clearRect|putImageData|drawImage|closePath|rect|clip|quadraticCurveTo|bezierCurveTo|scale|rotate|setTransform|setLineDash)$/.test(k) ? () => {} : undefined))),
      set: (t, k, v) => { t[k] = v; return true; }
    });

    w.AudioContext = undefined;
    w.onerror = (msg) => errors.push(String(msg));
  }
});
const w = dom.window;
w.eval('window.__errs = []; window.addEventListener("error", e => window.__errs.push(e.message));');
w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
setTimeout(() => {
  const r = w.eval(`(() => {
    const out = {};
    out.titleVisible = document.getElementById('title').style.display;
    startNewGame();
    out.scene = sceneId; out.hud = document.getElementById('hud-realm').textContent;
    // walk to portal to sect and back, exercise panels
    buildScene('sect'); out.sectNpcs = entities.filter(e=>e.kind==='npc').length;
    togglePanel('inventory'); out.panelInv = openPanel; closePanel();
    togglePanel('character'); out.panelChar = document.getElementById('panel-body').innerHTML.length>100; closePanel();
    togglePanel('map'); closePanel();
    togglePanel('shop'); closePanel();
    buildScene('training'); out.monsters = entities.filter(e=>e.kind==='monster').length;
    for (let i=0;i<120;i++) update(0.05);
    for (let i=0;i<3;i++) useSkill(i);
    // sect: join, accept a task, duel
    buildScene('sect'); runFx({id:'elder'}, 'join_sect'); out.joined = P.sect.joined;
    openTasks(); doAcceptTask('t2'); out.taskActive = P.sect.active && P.sect.active.id;
    closePanel(); buildScene('tournament'); tryTournament(); tryTournament(); out.duelCount = entities.filter(e=>e.duel).length;
    const opp = entities.find(e=>e.duel); if(opp){ player.x = opp.x-40; player.y = opp.y; for(let i=0;i<40 && opp.hp>0;i++){ tryAttack(); update(0.4); } }
    out.duelWins = P.tournamentWins;
    // movement + combat frames in the training ground
    closePanel(); buildScene('training'); keys['d']=true; for(let i=0;i<60;i++){ update(0.05); draw(); } keys['d']=false;
    for(let i=0;i<60;i++){ tryAttack(); update(0.05); draw(); }
    out.kills = P.kills; out.exp = P.exp;
    togglePanel('inventory'); out.invIcons = document.querySelectorAll('#panel-body .ico').length; closePanel();
    out.skillIcons = document.querySelectorAll('#skillbar .ico').length;
    showEnding(); out.endingShown = document.getElementById('ending').style.display; closeEnding();
    // planet: walk, stream chunks, flight gating, orbit, star map, travel
    buildScene('planet'); out.planetScene = sceneId;
    for (let i=0;i<120;i++){ keys['d']=(i%40<30); keys['s']=(i%40>=30); planetPrepare(); update(0.05); draw(); updateSceneLabel(); }
    keys['d']=false; keys['s']=false;
    out.planetChunks = PLANET.chunks.size; out.planetLabel = document.getElementById('scene-label').textContent.slice(0,40);
    P.realm = 0; planetToggleFlight(); out.flyAtZero = PLANET.flying;
    P.realm = 1; planetToggleFlight(); out.flyAtFound = PLANET.flying; planetToggleFlight();
    P.realm = 1; planetAscend(); out.orbitAtFound = COSMOS.mode;
    P.realm = 2; planetAscend(); out.orbitMode = COSMOS.mode; cosFrame(); out.orbitDrawn = true;
    cosKey('e'); out.backOnPlanet = [COSMOS.mode, sceneId];
    P.realm = 3; planetAscend(); cosKey('n'); out.mapMode = COSMOS.mode; cosFrame();
    cosKey('d'); cosKey('tab'); cosFrame(); out.mapFrameOk = true;
    // travel to the nearest system with a neighbour sector
    let target = null;
    for (let r=1; r<12 && !target; r++) for (let dx=-r; dx<=r && !target; dx++) for (let dy=-r; dy<=r && !target; dy++){
      const sx = COSMOS.cx+dx, sy = COSMOS.cy+dy; const list = cosSector(sx,sy);
      if (list.length && list.some(x=>!x.home)) target = {sx,sy};
    }
    if (target){ COSMOS.cx=target.sx; COSMOS.cy=target.sy; COSMOS.sel=0; P.stones=500; cosKey('e'); }
    out.travelled = P.location.sysId !== 'HOME'; out.stonesLeft = P.stones; cosFrame();
    cosKey('escape'); out.afterMap = COSMOS.mode;
    cosKey('escape');
    out.cpAfter = P.cp; out.errs = window.__errs.slice();
    saveGame(); out.saved = !!loadGame();
    return JSON.stringify(out);
  })()`);
  console.log(r);
  console.log('uncaught:', errors.length ? errors : 'none');
  process.exit(0);
}, 800);
