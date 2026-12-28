/* The film and the still pictures of Efai's scene for phones that cannot draw it live: filmed from the app's own renderer
 * (web/js/efspace.js, efpages.js), so they show the same scene.
 *
 *   node tools/efai_universe/film.js FRAMES_DIR [mono,cinema,blue,mono-bare,cinema-bare,blue-bare]     pictures FRAMES_DIR/<theme>/0001.png ...
 *   blender -b --factory-startup -P tools/efai_universe/film.py -- FRAMES_DIR      -> web/assets/efai/film-*.webm, still-*.webp
 *
 * 24 pictures a second. SEC seconds are the loop; EXTRA more are filmed and faded over its beginning, so that it has no seam. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WEB = path.join(__dirname, '..', '..', 'web'), OUT = path.resolve(process.argv[2] || 'film'), THEMES = (process.argv[3] || 'mono,cinema,blue').split(',');
const W = 540, H = 960, FPS = 24, SEC = 10, EXTRA = 2, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const PAGE = `<!doctype html><meta charset=utf-8><style>html,body{margin:0;background:#000}</style><canvas id=c width=${W} height=${H}></canvas>${['efkerr', 'efpages', 'efspace'].map((f) => `<script src=js/${f}.js></script>`).join('')}`;
(async () => {
  const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); } const f = path.join(WEB, u); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
  await new Promise((r) => s.once('listening', r)); const b = await chromium.launch({ args: ['--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist'] });
  await Promise.all(THEMES.map(async (theme) => {
    const dir = path.join(OUT, theme); fs.mkdirSync(dir, { recursive: true }); const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('http://127.0.0.1:' + s.address().port + '/');
    const ok = await p.evaluate(async (theme) => { window.Lumen = window.Lumen || {}; const S = window.S = new Lumen.EfaiSpace(document.getElementById('c'), { level: 'ultra', theme: theme.replace('-bare', ''), spin: 0.9 }); if (!await S.ready || !await S.addPages()) return false; const G = S.pages; if (theme.endsWith('-bare')) G.setPaper(false, true); /* <theme>-bare: the same scene for readers who switched the pages off */ const g = Lumen.EfaiPages.STAGE.tall; S.base = Object.assign({}, Lumen.EfaiSpace.POSE, { r: g.r, incl: g.incl, fov: g.fov, cx: g.cx, cy: g.cy, az: 0, yaw: 0, pitch: 0, roll: 0 }); S.pose = Object.assign({}, S.base); G.settle(); S.still(30); return true; }, theme);
    if (!ok) throw new Error(theme + ': the scene did not start');
    const n = (SEC + EXTRA) * FPS; for (let i = 0; i < n; i++) {
      const png = await p.evaluate(([i, fps, sec]) => { const S = window.S, a = 2 * Math.PI * i / (fps * sec), P = S.base; S.pose = Object.assign({}, P, { incl: P.incl + 1.1 * Math.sin(a), r: P.r - 1.6 * (1 - Math.cos(a)) / 2 }); for (let k = 0; k < 2; k++) { S.t += 0.5 / fps; S.pages.step(0.5 / fps, 0); S.draw(); } return S.canvas.toDataURL('image/png'); }, [i, FPS, SEC]);
      fs.writeFileSync(path.join(dir, String(i + 1).padStart(4, '0') + '.png'), Buffer.from(png.slice(22), 'base64'));
    } console.log(theme, n, 'pictures'); await p.close();
  })); await b.close(); s.close();
})();
