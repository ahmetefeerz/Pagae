#!/usr/bin/env node
/* Screens of the web 3D book (headless Chromium, SwiftShader) with the original walnut theme and every new desk theme.
 *   node experimental/blender-pipeline/scripts/app_desk_shots.js   -> experimental/blender-pipeline/renders/app/<theme>.png */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..', '..'), WEB = path.join(ROOT, 'web'), BOOK = path.join(ROOT, 'store', 'sample_books', 'Kuantum Fiziğine Giriş.pdf');
const OUT = path.join(__dirname, '..', 'renders', 'app');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream' };
const server = http.createServer((q, r) => { const f = path.join(WEB, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const THEMES = ['walnut', 'desk-walnut', 'desk-oak', 'desk-espresso', 'desk-matte', 'desk-marble', 'desk-neutral'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port; fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 392, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('page error:', e.message));
  await p.route(/vercel\.app|api\.anthropic\.com|groq\.com/, (r) => r.fulfill({ status: 503, body: '{}' }));
  await p.addInitScript(() => { if (sessionStorage.getItem('i')) return; sessionStorage.setItem('i', '1'); localStorage.setItem('lumen.lang', 'tr'); localStorage.setItem('lumen.onboard', '{"v":1,"done":true}'); localStorage.setItem('lumen.defpdf', '1'); localStorage.setItem('lumen.guide', '1'); localStorage.setItem('lumen.tips', '{"off":1}'); localStorage.setItem('lumen.pdfMode', JSON.stringify('book')); localStorage.setItem('lumen.quality', JSON.stringify('high')); });
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForFunction(() => window.Lumen && Lumen.app && Lumen.kv); await p.evaluate(() => Lumen.kv.ready);
  await p.setInputFiles('#picker', { name: path.basename(BOOK), mimeType: 'application/pdf', buffer: fs.readFileSync(BOOK) });
  await p.waitForFunction(() => Lumen.app.current && Lumen.app.active() && Lumen.app.active().count > 0, null, { timeout: 30000 }); await sleep(800);
  await p.evaluate(async () => { const A = Lumen.app; await A.openBook(A.current, { mode: 'book', page: 2 }); });
  await p.waitForFunction(() => Lumen.app.reader && Lumen.app.reader.engine, null, { timeout: 30000 }); await sleep(1500);
  for (const id of THEMES) {
    const t0 = Date.now(); await p.evaluate((id) => Lumen.app.applyTheme(id), id);
    await p.waitForFunction((id) => Lumen.app.reader.engine.theme.id === id, id); const ms = Date.now() - t0; await sleep(900);
    await p.screenshot({ path: path.join(OUT, id + '.png') }); console.log(id, 'applied in', ms, 'ms');
  }
  await browser.close(); server.close();
})();
