/* The opening of the app, filmed from the app's own renderer (web/js/efspace.js, efpages.js): the old book opens, its pages rise and become
 * the orbit of the black hole, the camera falls through the shadow, and out of that darkness comes the first screen of the app.
 *
 *   node tools/efai_universe/opening.js FRAMES_DIR [W H FPS SUB] [theme]     pictures FRAMES_DIR/0001.png ...
 *   node tools/efai_universe/opening.js FRAMES_DIR sheet                     a few small ones to look at
 *   blender -b --factory-startup -P tools/efai_universe/opening.py -- FRAMES_DIR OUT.mp4 FPS KBITS
 *
 * Every picture is the mean of SUB moments (more where the camera is fast) within half the time of a picture: motion blur, as a film camera has it. A quick movement
 * without it is a row of sharp pictures, which the eye reads as stuttering even when none is late. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const A = process.argv, SHEET = A[3] === 'sheet', WEB = path.join(__dirname, '..', '..', 'web'), OUT = path.resolve(A[2] || 'opening');
const W = SHEET ? 360 : +(A[3] || 896), H = SHEET ? 780 : +(A[4] || 1936), FPS = SHEET ? 60 : +(A[5] || 60), SUB = SHEET ? 1 : +(A[6] || 6), THEME = A[7] || 'cinema', TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const PAGE = `<!doctype html><meta charset=utf-8><style>html,body{margin:0;background:#000}</style><canvas id=c width=${W} height=${H}></canvas>${['efkerr', 'efpages', 'eftale', 'efspace'].map((f) => `<script src=js/${f}.js></script>`).join('')}`;

/** runs in the page. LONG seconds; the scene at t is a function of t alone, only the pages have a past */
function setup([theme, W, H]) {
  const L = window.Lumen, LONG = 3.1, BACK = [11, 12, 16], clamp = (v) => Math.min(1, Math.max(0, v)), ease = (a, b, t) => { const k = clamp((t - a) / (b - a)); return k * k * k * (k * (6 * k - 15) + 10); }, mix = (a, b, k) => a + (b - a) * k, go = (a, b, k) => { const o = {}; for (const n of ['incl', 'fov', 'cx', 'cy', 'az']) o[n] = mix(a[n] || 0, b[n] || 0, k); o.r = Math.exp(mix(Math.log(a.r), Math.log(b.r), k)); return o; };
  const S = new L.EfaiSpace(document.getElementById('c'), { level: 'ultra', theme, spin: 0.9 });
  const X = (window.X = { S, LONG, t: 0 });
  X.at = (t) => {
    const s = L.EfaiTale.shots(W > H), book = Object.assign({}, s.book, { az: -0.16 }), all = Object.assign({}, s.all, { az: 0 }), fall = { r: 6.4, incl: 38, fov: 9, cx: 0.44, cy: 0.62, az: 0.5 };
    let c = go(book, all, ease(0.7, 1.95, t)); const d = clamp((t - 1.6) / (LONG - 0.06 - 1.6)); c = go(c, fall, d * d * d * (0.55 + 0.45 * d)); c.incl += 0.9 * Math.sin(t * 1.3); c.cx += 0.17 * (1 - ease(0.12, 1.05, t));
    return { cam: c, open: ease(0.12, 1.05, t), fill: 0.001 + 0.999 * ease(0.95, 2.35, t), pace: 0.4 + 7 * ease(0.55, 1.0, t) * (1 - 0.5 * ease(1.8, 2.6, t)), light: ease(-0.12, 0.42, t) * (1 - ease(LONG - 0.20, LONG - 0.03, t)) };
  };
  X.move = (dt) => { X.t += dt; const v = X.at(X.t), G = S.pages; S.t += dt * 1.6; G.open = v.open; G.fill = v.fill; G.set.pace = v.pace; G.set.lamp = 1 + 2.6 * (1 - v.open); G.step(dt, 0); S.pose = Object.assign({}, X.base, v.cam); return v; };
  X.start = async () => { if (!await S.ready || !await S.addPages()) return false; const G = S.pages, q = G.q; X.base = Object.assign({}, L.EfaiSpace.POSE, { yaw: 0, pitch: 0, roll: 0 }); G.head = q.fan * 0.35; G.first = q.fan - Math.floor(G.head); G.hold = 'camera'; G.open = 0; G.fill = 0.001; S.pose = Object.assign({}, X.base, X.at(0).cam); G.settle(); S.still(24); return true; };
  /** one picture: the mean of n moments, a little noise against steps in the dark */
  X.shot = (dt, n) => {
    const c = S.canvas, g = (X.g = X.g || Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true })), sum = (X.sum = X.sum || new Float32Array(W * H * 3)); sum.fill(0); const step = dt / 2 / n;
    for (let i = 0; i < n; i++) { const v = X.move(step); S.draw(); g.drawImage(c, 0, 0); const p = g.getImageData(0, 0, W, H).data; for (let a = 0, b = 0; a < sum.length; a += 3, b += 4) for (let k = 0; k < 3; k++) sum[a + k] += BACK[k] + (Math.max(p[b + k], BACK[k] * 0.4) - BACK[k]) * v.light; } X.move(dt / 2); S.draw();
    const im = g.createImageData(W, H), d = im.data; let r = 1234567 + Math.round(X.t * 1000); const rnd = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff; };
    for (let a = 0, b = 0; a < sum.length; a += 3, b += 4) { const e = rnd() + rnd() - 1; for (let k = 0; k < 3; k++) d[b + k] = sum[a + k] / n + 0.5 + e * 0.9; d[b + 3] = 255; } g.putImageData(im, 0, 0); return g.canvas.toDataURL('image/png');
  };
}
(async () => {
  const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); } fs.readFile(path.join(WEB, u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(u)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
  await new Promise((r) => s.once('listening', r)); const b = await chromium.launch({ args: ['--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('http://127.0.0.1:' + s.address().port + '/');
  await p.evaluate(setup, [THEME, W, H]); if (!await p.evaluate(() => X.start())) throw new Error('the scene did not start'); fs.mkdirSync(OUT, { recursive: true });
  const n = Math.round(await p.evaluate(() => X.LONG) * FPS), sub = (t) => Math.round(SUB * (t < 1.75 ? 1 : t < 2.2 ? 2 : 4)), keep = SHEET ? 11 : 1;
  for (let i = 0; i < n; i++) { const png = await p.evaluate(([dt, k]) => X.shot(dt, k), [1 / FPS, SHEET ? 1 : sub(i / FPS)]); if (i % keep === 0) fs.writeFileSync(path.join(OUT, String(i / keep + 1).padStart(4, '0') + '.png'), Buffer.from(png.slice(22), 'base64')); }
  console.log(n, 'pictures'); await b.close(); s.close();
})();
