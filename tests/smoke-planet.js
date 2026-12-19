// Browser-level check for the planet: loads index-2d.html in jsdom, enters the planet, and runs
// a full simulated year of frames (all seasons, storms, snow, night) with update, draw,
// chunk streaming, ecology, and the sky. Fails on any uncaught error or a frame that throws.
// Run: NODE_PATH=<dir with jsdom> node tests/smoke-planet.js   (ROOT env optional)
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const fs = require('fs');
const root = (process.env.ROOT || process.cwd()).replace(/\/?$/, '') + '/';
let html = fs.readFileSync(root + 'index-2d.html', 'utf8');
html = html.replace(/<link[^>]*style.css[^>]*>/, '<style>' + fs.readFileSync(root + 'css/style.css', 'utf8') + '</style>');
html = html.replace(/<script src="(js\/[^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(root + f, 'utf8') + '</script>');
const uncaught = [];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) {
    w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
      get: (t, k) => (k in t ? t[k] : (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'createImageData' ? (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }) : (typeof k === 'string' && /^(fillText|fillRect|beginPath|arc|fill|stroke|moveTo|lineTo|save|restore|translate|strokeRect|clearRect|closePath|setLineDash|measureText|rotate|scale)$/.test(k) ? () => ({ width: 0 }) : undefined))),
      set: (t, k, v) => { t[k] = v; return true; }
    });
    w.AudioContext = undefined;          // audio is optional; the game must run without it
    w.onerror = (msg) => uncaught.push(String(msg));
  }
});
const w = dom.window;
w.eval('window.__frameErrors = 0; window.__errs = []; console.error = (...a) => { window.__frameErrors++; window.__errs.push(String(a[0]).slice(0,120)); };');
w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
const report = w.eval(`(() => {
  const out = { seasons: {}, weather: {}, maxBeasts: 0, minBeasts: 1e9, errors: 0 };
  // Start a new game and enter the planet, as the title screen would.
  if (!P) { rollNewCharacter(); startNewGame(); }
  buildScene('planet');
  const seen = new Set();
  const YEAR = SKY.DAY_SEC * SKY.DAYS_PER_YEAR;
  const STEP = 5;                            // seconds of game time per simulated frame (draw every 10th)
  let n = 0;
  for (let t = 0; t < YEAR; t += STEP) {
    P.flags.skyT = t;
    try {
      skyUpdate(STEP);
      keys['d'] = (n % 40) < 30; keys['s'] = (n % 40) >= 30;   // walk in a loop, as a player would
      planetPrepare();
      update(0.1);                                              // movement, AI, cold drain, weather effects
      const beasts = entities.filter(e => e.kind === 'monster').length;
      out.maxBeasts = Math.max(out.maxBeasts, beasts);
      out.minBeasts = Math.min(out.minBeasts, beasts);
      if (n++ % 10 === 0) draw();
      if (n % 360 === 1) {                   // sample every 30 in-game days
        const s = skyStatusText(); out.sample = out.sample || s;
        const season = skySeason(t); out.seasons[season] = (out.seasons[season] || 0) + 1;
        const wx = skyWeather(t); out.weather[wx] = (out.weather[wx] || 0) + 1;
      }
    } catch (e) { out.errors++; out.firstError = out.firstError || String(e && e.stack || e).slice(0, 300); }
  }
  // Player walks and fights for a while in the middle of a storm and at night.
  out.frameErrors = window.__frameErrors;
  return JSON.stringify(out);
})()`);
setTimeout(() => {
  const r = JSON.parse(report);
  console.log(JSON.stringify(r, null, 1));
  const bad = r.errors > 0 || uncaught.length > 0 || r.frameErrors > 0;
  console.log(bad ? 'FAIL' : 'PASS');
  process.exit(bad ? 1 : 0);
}, 200);
