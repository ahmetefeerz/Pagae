#!/usr/bin/env node
/* Pagae regression suite (headless Chromium via Playwright).  Run:  node tests/run.js  [name-filter]
 *   PAGAE_LOG=file writes results as they come, PAGAE_DONE=file skips what passed there; it stops itself under PAGAE_MIN_FREE_MB (5000)
 *   node tests/run.js --jobs 4 [name-filter]   the same tests dealt out to four processes, each with its own browser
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
  await p.route(/efeerzurum\.com\.tr/, (r) => r.fulfill({ status: 503, body: '{}' }));   // never the live site; a suite with its own server routes over this
  await p.route(/vercel\.app|api\.anthropic\.com|groq\.com/, (r) => (o.ai ? o.ai(r) : r.fulfill({ status: 503, body: '{"error":{"message":"blocked in tests"}}' })));
  await p.addInitScript((pre) => { if (sessionStorage.getItem('pg-init')) return; sessionStorage.setItem('pg-init', '1'); localStorage.setItem('lumen.lang', pre.lang || 'tr'); localStorage.setItem('lumen.onboard', '{"v":1,"done":true}'); localStorage.setItem('lumen.defpdf', '1'); localStorage.setItem('lumen.guide', '1'); localStorage.setItem('lumen.efaiTold', '1'); /* the first opening of Efai has its own tests (53) */ localStorage.setItem('lumen.tips', '{"all":1}'); localStorage.setItem('lumen.pdfMode', JSON.stringify(pre.mode || 'viewer')); for (const [k, v] of Object.entries(pre.ls || {})) localStorage.setItem(k, v); }, o);
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForFunction(() => window.Lumen && Lumen.app && Lumen.kv); await p.evaluate(() => Lumen.kv.ready);
  const open = async (file) => { const MT = { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.cbz': 'application/zip' }; await p.setInputFiles('#picker', { name: path.basename(file), mimeType: MT[path.extname(file)] || 'application/octet-stream', buffer: fs.readFileSync(path.join(FX, file)) }); await p.waitForFunction(() => Lumen.app.current && Lumen.app.active() && Lumen.app.active().count > 0, null, { timeout: 30000 }); await p.waitForTimeout(800); };
  return { ctx, p, errors, open };
}
exports.boot = boot;

// ---- the suites live in tests/suites/*.js; each calls test(name, async ({ browser, port, boot }) => ...) ----
const jobs = process.argv.indexOf('--jobs'), part = (process.env.PAGAE_PART || '').split('/').map(Number);
if (jobs > 0) { // the parent only starts the parts and adds up the results
  const { spawn } = require('child_process'), t0 = Date.now(), n = Math.max(1, +process.argv[jobs + 1] || 4); let pass = 0, fail = 0, live = n;
  for (let k = 0; k < n; k++) {
    let out = ''; const c = spawn(process.execPath, [__filename].concat(process.argv.slice(2).filter((x, i) => i !== jobs - 2 && i !== jobs - 1)), { env: Object.assign({}, process.env, { PAGAE_PART: `${k}/${n}` }) }); c.stdout.on('data', (d) => { out += d; if (process.env.PAGAE_LOG) fs.appendFileSync(process.env.PAGAE_LOG, d); }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', () => { const m = /(\d+) passed, (\d+) failed in ([\d.]+)/.exec(out); if (m) { pass += +m[1]; fail += +m[2]; } else fail++; console.log(`# part ${k + 1}: ${m ? m[3] + ' s' : 'did not finish'}\n` + out.replace(/\n*\d+ passed, .*\s*$/, '')); if (!--live) { console.log(`\n${pass} passed, ${fail} failed in ${((Date.now() - t0) / 1000).toFixed(1)} s`); process.exit(fail ? 1 : 0); } });
  }
} else for (const f of fs.readdirSync(path.join(__dirname, 'suites')).filter((x) => x.endsWith('.js')).sort()) require(path.join(__dirname, 'suites', f));

if (jobs < 0) (async () => {
  const filter = process.argv[2] || ''; await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
  const launch = () => chromium.launch({ args: process.env.PAGAE_GPU ? ['--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })   /* PAGAE_GPU=1: the real graphics card */; let browser = await launch();
  const FREE = (+process.env.PAGAE_MIN_FREE_MB || 5000) * 1048576, done = process.env.PAGAE_DONE && fs.existsSync(process.env.PAGAE_DONE) ? fs.readFileSync(process.env.PAGAE_DONE, 'utf8') : '', say = (l) => { console.log(l); if (process.env.PAGAE_LOG && part.length < 2) fs.appendFileSync(process.env.PAGAE_LOG, l + '\n'); }; let n = 0, low = false;
  const LIMIT = 180000;   // one stuck test must not hold the others
  let pass = 0, fail = 0; const t0 = Date.now();
  for (const t of tests.filter((x) => x.name.includes(filter)).filter((x, i) => part.length < 2 || i % part[1] === part[0])) {
    if (done.includes(`  ok   ${t.name} (`)) continue;   // PAGAE_DONE: an earlier log, to go on from
    if (n++ && n % 25 === 0) { await browser.close(); browser = await launch(); }
    if (require('os').freemem() < FREE) { low = true; say('STOPPED: too little free memory is left for the rest of the computer'); break; }
    const s = Date.now();
    let timer; const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('the test did not end in ' + LIMIT / 1000 + ' s')), LIMIT); });
    try { await Promise.race([t.fn({ browser, port, boot: (o) => boot(browser, port, o) }), late]); pass++; say(`  ok   ${t.name} (${Date.now() - s} ms)`); }
    catch (e) { fail++; const at = (e.stack || '').split('\n').find((l) => /suites/.test(l)) || '', what = e.message.split('\n').slice(1).map((l) => l.trim()).filter((l) => /waiting for|intercepts|not (visible|enabled|stable)/.test(l)); say(`  FAIL ${t.name}: ${e.message.split('\n')[0]} ${what[0] || ''} ${what[what.length - 1] || ''} ${at.trim()}`); }
    clearTimeout(timer); for (const c of browser.contexts()) await Promise.race([c.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);   // a failed test leaves its pages drawing
  }
  console.log(`\n${pass} passed, ${fail} failed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await browser.close(); server.close(); process.exit(fail || low ? 1 : 0);
})();
