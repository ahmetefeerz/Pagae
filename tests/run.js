#!/usr/bin/env node
/* Pagae regression suite (headless Chromium via Playwright).  Run:  node tests/run.js  [name-filter]
 * Starts its own static server on web/, opens the app like a phone (360x640, touch), and checks the main flows.
 * Network calls to the Efai proxy are blocked (tests never spend AI quota); AI flows are checked with a stub. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const WEB = path.join(__dirname, '..', 'web'), FX = path.join(__dirname, 'fixtures');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm', '.pdf': 'application/pdf', '.ttf': 'font/ttf', '.traineddata': 'application/octet-stream' };
const server = http.createServer((q, r) => { const f = path.join(WEB, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const assert = (c, m) => { if (!c) throw new Error('assert: ' + m); };
exports.test = test; exports.assert = assert;

async function boot(browser, port, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.route(/vercel\.app|api\.anthropic\.com|groq\.com/, (r) => (o.ai ? o.ai(r) : r.fulfill({ status: 503, body: '{"error":{"message":"blocked in tests"}}' })));
  await p.addInitScript((pre) => { if (sessionStorage.getItem('pg-init')) return; sessionStorage.setItem('pg-init', '1'); localStorage.setItem('lumen.lang', pre.lang || 'tr'); localStorage.setItem('lumen.onboard', '{"v":1,"done":true}'); localStorage.setItem('lumen.defpdf', '1'); localStorage.setItem('lumen.guide', '1'); localStorage.setItem('lumen.tips', '{"all":1}'); localStorage.setItem('lumen.pdfMode', JSON.stringify(pre.mode || 'viewer')); for (const [k, v] of Object.entries(pre.ls || {})) localStorage.setItem(k, v); }, o);
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForFunction(() => window.Lumen && Lumen.app && Lumen.kv); await p.evaluate(() => Lumen.kv.ready);
  const open = async (file) => { const MT = { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.cbz': 'application/zip' }; await p.setInputFiles('#picker', { name: path.basename(file), mimeType: MT[path.extname(file)] || 'application/octet-stream', buffer: fs.readFileSync(path.join(FX, file)) }); await p.waitForFunction(() => Lumen.app.current && Lumen.app.active() && Lumen.app.active().count > 0, null, { timeout: 30000 }); await p.waitForTimeout(800); };
  return { ctx, p, errors, open };
}
exports.boot = boot;

// ---- the suites live in tests/suites/*.js; each calls test(name, async ({ browser, port, boot }) => ...) ----
for (const f of fs.readdirSync(path.join(__dirname, 'suites')).filter((x) => x.endsWith('.js')).sort()) require(path.join(__dirname, 'suites', f));

(async () => {
  const filter = process.argv[2] || ''; await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let pass = 0, fail = 0; const t0 = Date.now();
  for (const t of tests.filter((x) => x.name.includes(filter))) {
    const s = Date.now();
    try { await t.fn({ browser, port, boot: (o) => boot(browser, port, o) }); pass++; console.log(`  ok   ${t.name} (${Date.now() - s} ms)`); }
    catch (e) { fail++; console.log(`  FAIL ${t.name}: ${e.message.split('\n')[0]}`); }
  }
  console.log(`\n${pass} passed, ${fail} failed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await browser.close(); server.close(); process.exit(fail ? 1 : 0);
})();
