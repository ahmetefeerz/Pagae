#!/usr/bin/env node
/* Page-turn timing on a phone-like page (393x851 CSS px, DPR 2.75, CPU slowed 4x): how long a page stays empty after a page
 * change, and how long until it is at full sharpness. Usage: node tests/bench/pageturn.js heavy.pdf [viewer|single|book] [gapMs] [turns] [theme]
 * A textbook-like PDF can be made with tests/bench/make_heavy_pdf.py. Numbers are for comparing builds, not a phone's real ms. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const WEB = process.env.WEB || path.join(__dirname, '..', '..', 'web');   // WEB=<folder>: time another build of the web app
const [file, how = 'single', gap = '700', turns = '12', theme = 'paper', cpu = '4'] = process.argv.slice(2);
const server = http.createServer((q, r) => { const f = path.join(WEB, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': /\.m?js$/.test(f) ? 'text/javascript' : /\.html$/.test(f) ? 'text/html' : /\.css$/.test(f) ? 'text/css' : 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 393, height: 851 }, deviceScaleFactor: 2.75, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message));
  const book = how === 'book';
  await p.addInitScript((o) => { localStorage.setItem('lumen.lang', 'tr'); localStorage.setItem('lumen.onboard', '{"v":1,"done":true}'); localStorage.setItem('lumen.defpdf', '1'); localStorage.setItem('lumen.guide', '1'); localStorage.setItem('lumen.tips', '{"all":1}'); localStorage.setItem('lumen.pdfMode', JSON.stringify(o.book ? 'book' : 'viewer')); }, { book });
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForFunction(() => window.Lumen && Lumen.app && Lumen.kv); await p.evaluate(() => Lumen.kv.ready);
  const cdp = await ctx.newCDPSession(p);
  await p.setInputFiles('#picker', { name: path.basename(file), mimeType: 'application/pdf', buffer: fs.readFileSync(file) });
  await p.waitForFunction((b) => Lumen.app.current && (b ? Lumen.app.mode === 'book' : Lumen.app.viewer && Lumen.app.viewer.pages && Lumen.app.viewer.pages.length), book, { timeout: 180000 });
  if (process.env.EXP) await p.evaluate(process.env.EXP);   // an experiment: code run in the page before the turns
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: +cpu });
  if (!book) await p.evaluate((o) => { const v = Lumen.app.viewer; if (o.how === 'single') v.setLayout('single'); if (o.theme !== 'paper') v.setTheme(o.theme); }, { how, theme });
  await p.waitForTimeout(6000);   // first pages drawn, things settle
  if (process.env.PROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const res = await p.evaluate(async (o) => {
    const A = Lumen.app, out = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    if (o.book) {
      const r = A.active(); await sleep(400);
      const cost = { render: [], upload: [] }; const sr = r.src.render.bind(r.src), up = r.engine.upload.bind(r.engine);
      r.src.render = async (...a) => { const t = performance.now(), c = await sr(...a); cost.render.push(Math.round(performance.now() - t)); return c; };
      r.engine.upload = (c) => { const t = performance.now(), x = up(c); cost.upload.push(Math.round(performance.now() - t)); return x; };
      for (let k = 0; k < o.turns; k++) {
        const focus = r.mode === 'focus', pg = r.cur + (focus ? r.focus : 0), t0 = performance.now();
        const vis = (focus ? [pg + 1] : [pg + 2, pg + 3]).filter((i) => i < r.count); if (!vis.length) break;
        const rec = { blank: -1, sharp: -1, jank: 0, emptyAtStart: vis.filter((i) => !r.tex.get(i)).length };
        r.go(true); const end = t0 + o.gap; let last = performance.now();
        while (performance.now() < end) {
          await frame(); const now = performance.now(); rec.jank = Math.max(rec.jank, now - last); last = now;
          if (rec.blank < 0 && vis.every((i) => r.tex.get(i))) rec.blank = now - t0;
          if (rec.sharp < 0 && vis.every((i) => { const t = r.tex.get(i); return t && t.h >= r.targetH(r.layout().ph) * 0.8; })) rec.sharp = now - t0;
        }
        if (rec.blank < 0) rec.blank = o.gap; out.push(rec); const left = end - performance.now(); if (left > 0) await sleep(left);
      }
      out.cost = cost; return { out, cost };
    }
    const v = A.viewer;
    for (let k = 0; k < o.turns; k++) {
      const i = Math.min(v.count - 1, v.cur + 1), p = v.pages[i], t0 = performance.now(); const had = !!p.canvas; v.goTo(i, false);
      const rec = { page: i, had, blank: had ? 0 : -1, sharp: -1, jank: 0 }; const end = t0 + o.gap; let last = performance.now();
      while (performance.now() < end) { await frame(); const n2 = performance.now(), now = n2 - t0; rec.jank = Math.max(rec.jank, n2 - last); last = n2; if (rec.blank < 0 && p.canvas) rec.blank = now; if (rec.sharp < 0 && !v._needs(i) && p.canvas) rec.sharp = now; }
      if (rec.blank < 0) rec.blank = o.gap; out.push(rec); const left = end - performance.now(); if (left > 0) await sleep(left);
    }
    return { out, cost: null };
  }, { book, turns: +turns, gap: +gap });
  const cost = res.cost; const runs = res.out;
  if (process.env.PROF) {   // where the main thread spent its time during the turns (self time, top 25)
    const { profile } = await cdp.send('Profiler.stop'), self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map((n) => [n.id, n]));
    profile.samples.forEach((id, k) => { const n = byId.get(id), f = n.callFrame, key = (f.functionName || '(anon)') + ' ' + (f.url || '').split('/').pop() + ':' + f.lineNumber + ':' + f.columnNumber; self.set(key, (self.get(key) || 0) + (dt[k] || 0)); });
    console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => (v / 1000).toFixed(0).padStart(7) + ' ms  ' + k).join('\n'));
  }
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  const blank = runs.map((r) => r.blank), sharp = runs.map((r) => r.sharp), jank = runs.map((r) => r.jank);
  console.log(JSON.stringify({ how, theme, gap: +gap, turns: runs.length,
    emptyTurns: blank.filter((b) => b > 17).length, blankMedianMs: Math.round(med(blank)), blankMaxMs: Math.round(Math.max(...blank)),
    notSharpInTime: sharp.filter((s) => s < 0).length, sharpMedianMs: Math.round(med(sharp.filter((s) => s >= 0))), worstFrameMedianMs: Math.round(med(jank)), worstFrameMaxMs: Math.round(Math.max(...jank)) }));
  if (process.env.V) console.log(JSON.stringify(runs.map((r) => [Math.round(r.blank), Math.round(r.sharp), Math.round(r.jank), r.emptyAtStart])), cost ? JSON.stringify(cost) : '');
  if (process.env.MEM) {   // memory of the browser and all its processes after the turns (MB, resident)
    const { execSync } = require('child_process'), root = browser.process && browser.process() ? browser.process().pid : 0;
    const all = execSync('ps -eo pid=,ppid=,rss=').toString().trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
    const mine = new Set([root]); let grew = true; while (grew) { grew = false; for (const [pid, pp] of all) if (mine.has(pp) && !mine.has(pid)) { mine.add(pid); grew = true; } }
    console.log('memMB', Math.round(all.filter(([pid]) => mine.has(pid)).reduce((a, [, , r]) => a + r, 0) / 1024));
  }
  await browser.close(); server.close();
})();
