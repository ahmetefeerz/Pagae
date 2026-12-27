/* Opens the web app from web/ in Playwright's Chromium, so that the sample and test files are made by the same code that reads them.
 * use(async (page, base) => …, { gpu }); the folder tools/samples/media is served at /__media/. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '../..'), { chromium } = require(path.join(ROOT, 'node_modules/playwright'));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.wav': 'audio/wav' };
exports.ROOT = ROOT; exports.MEDIA = path.join(__dirname, 'media');
exports.use = async (fn, o = {}) => {
  const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), dir = u.startsWith('/__media/') ? exports.MEDIA : path.join(ROOT, 'web'), f = path.join(dir, u.replace('/__media/', '/')); if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: o.gpu ? ['--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const c = await browser.newContext({ viewport: { width: 412, height: 870 }, bypassCSP: true }), p = await c.newPage(); p.on('pageerror', (e) => console.log('page error:', e.message)); await p.route((u) => !String(u).startsWith(base) && !/^(blob|data):/.test(String(u)), (r) => r.abort());
    await p.addInitScript((l) => { localStorage.setItem('lumen.lang', l); for (const [k, v] of [['onboard', '{"v":99,"done":true}'], ['tips', '{"all":1}'], ['guide', '1'], ['defpdf', '1'], ['pdfMode', '"viewer"']]) localStorage.setItem('lumen.' + k, v); }, o.lang || 'en');
    await p.goto(base + '/index.html'); await p.waitForFunction(() => window.Lumen && Lumen.app && Lumen.kv); await p.evaluate(async () => { await Lumen.kv.ready; if (!Lumen.pgd) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/pgd/format.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); await Lumen.pgd.need('model'); window.b64 = async (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.slice(f.result.indexOf(',') + 1)); f.readAsDataURL(b); }); window.media = async (n) => { const r = await fetch('/__media/' + n); if (!r.ok) throw new Error('no media ' + n); return r.blob(); }; });
    return await fn(p, base);
  } finally { await browser.close(); server.close(); }
};
exports.put = (file, b64) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(b64, 'base64')); return fs.statSync(file).size; };
