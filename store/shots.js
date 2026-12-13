#!/usr/bin/env node
/* Pagae store screenshots: the web app in headless Chromium (like tests/run.js), one raw screen per scene and language,
 * then framed with a caption (store/captions.json) into 1080x1920 PNGs under store/shots/<lang>/.
 *   NODE_PATH=/opt/npm-tools/node_modules node store/shots.js [lang ...]      (default: all 13) */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), WEB = path.join(ROOT, 'web'), BOOKS = path.join(__dirname, 'sample_books'), FX = path.join(ROOT, 'tests', 'fixtures');
const OUT = path.join(__dirname, 'shots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => { const f = path.join(WEB, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const CAP = JSON.parse(fs.readFileSync(path.join(__dirname, 'captions.json'), 'utf8'));
const LANGS = ['tr', 'en', 'de', 'fr', 'es', 'it', 'pt', 'ru', 'ar', 'hi', 'ja', 'ko', 'zh'];
const PHONE = { width: 392, height: 760 }, DPR = 2.5;
const LIB = ['Kuantum Fiziğine Giriş.pdf', 'Yapay Zekâ Notları.pdf', 'Modern Mimarlık.pdf', 'Hücre Biyolojisi.pdf', 'Anadolu Tarihi.pdf', 'Davranışsal Ekonomi.pdf'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function app(browser, port, lang, o = {}) {
  const ctx = await browser.newContext({ viewport: o.viewport || PHONE, deviceScaleFactor: DPR, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('  page error:', e.message));
  await p.route(/vercel\.app|api\.anthropic\.com|groq\.com/, (r) => r.fulfill({ status: 503, body: '{}' }));
  await p.addInitScript((pre) => { if (sessionStorage.getItem('pg-init')) return; sessionStorage.setItem('pg-init', '1'); localStorage.setItem('lumen.lang', pre.lang); localStorage.setItem('lumen.onboard', '{"v":1,"done":true}'); localStorage.setItem('lumen.defpdf', '1'); localStorage.setItem('lumen.guide', '1'); localStorage.setItem('lumen.tips', '{"off":1}'); localStorage.setItem('lumen.pdfMode', JSON.stringify(pre.mode || 'book')); localStorage.setItem('lumen.quality', JSON.stringify('high')); }, { lang, mode: o.mode });
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForFunction(() => window.Lumen && Lumen.app && Lumen.kv); await p.evaluate(() => Lumen.kv.ready);
  const add = async (file, dir = BOOKS) => {
    const MT = { '.pdf': 'application/pdf', '.epub': 'application/epub+zip' };
    await p.setInputFiles('#picker', { name: path.basename(file), mimeType: MT[path.extname(file)] || 'application/octet-stream', buffer: fs.readFileSync(path.join(dir, file)) });
    await p.waitForFunction(() => Lumen.app.current && Lumen.app.active() && Lumen.app.active().count > 0, null, { timeout: 30000 }); await sleep(600);
  };
  const settle = async () => { await p.waitForFunction(() => { const r = Lumen.app.reader; return !r || (!r.cv && !(r.curl && r.curl.busy)); }, null, { timeout: 30000 }).catch(() => {}); await sleep(900); };
  return { ctx, p, add, settle };
}
const shot = async (p, file) => { fs.mkdirSync(path.dirname(file), { recursive: true }); await p.screenshot({ path: file }); };

// ---- the scenes: each leaves raw/<scene>.png for one language ----
const SCENES = {
  async library(b, port, lang, raw) {
    const { ctx, p, add } = await app(b, port, lang);
    for (const f of LIB) { await add(f); await p.evaluate(() => Lumen.app.closeReader()); await sleep(300); }
    await add('Işığın Kitabı.epub'); await p.evaluate(() => Lumen.app.closeReader());
    await p.evaluate(() => Lumen.app.renderShelf()); await sleep(1500); await shot(p, raw('library')); await ctx.close();
  },
  async curl(b, port, lang, raw) {
    const { ctx, p, add, settle } = await app(b, port, lang); await add(LIB[0]); await settle();
    await p.evaluate(async () => { const A = Lumen.app; await A.openBook(A.current, { mode: 'book', page: 2 }); }); await settle();
    const W = PHONE.width, H = PHONE.height, right = await p.evaluate(() => Lumen.app.reader.focus === 1);
    const x0 = right ? W - 10 : 10, dir = right ? -1 : 1; await p.mouse.move(x0, H * 0.70); await p.mouse.down();
    for (let i = 1; i <= 16; i++) { await p.mouse.move(x0 + dir * i * W * 0.036, H * 0.70 - i * 7); await sleep(40); }
    await sleep(400); await shot(p, raw('curl')); await p.mouse.up(); await ctx.close();
  },
  async highlight(b, port, lang, raw) {
    const { ctx, p, add } = await app(b, port, lang, { mode: 'viewer' }); await add(LIB[1]);
    await p.evaluate(async () => { const A = Lumen.app; await A.openBook(A.current, { mode: 'viewer', page: 1 }); }); await sleep(2500);
    await p.evaluate(async () => {   // three highlights on real lines of page 2, as a reader would make them
      const A = Lumen.app, src = A.active().src, w = await src.words(1), lines = [];
      for (const x of w) { const l = lines.find((q) => Math.abs(q.y - x.y) < x.h * 0.5); if (l) l.ws.push(x); else lines.push({ y: x.y, ws: [x] }); }
      const body = lines.filter((l) => l.ws.length > 4); const colors = ['yellow', 'green', 'pink'];
      [1, 2, 5].forEach((k, n) => { const l = body[k]; if (!l) return; const x0 = Math.min(...l.ws.map((x) => x.x)), x1 = Math.max(...l.ws.map((x) => x.x + x.w)), h = Math.max(...l.ws.map((x) => x.h));
        A.annots.add({ type: 'hl', page: 1, rects: [[x0, l.y, x1 - x0, h]], text: l.ws.map((x) => x.t).join(' '), color: colors[n] }); });
      A.viewer.refreshAnnots ? A.viewer.refreshAnnots() : null;
    });
    await sleep(800); await p.evaluate(() => { const v = Lumen.app.viewer; v.pages[1] && v.pages[1].el.scrollIntoView({ block: 'start' }); }); await sleep(2500);
    await shot(p, raw('highlight')); await ctx.close();
  },
  async epub(b, port, lang, raw) {
    const { ctx, p, add, settle } = await app(b, port, lang); await add('Işığın Kitabı.epub'); await settle();
    await p.evaluate(async () => { const A = Lumen.app; await A.openBook(A.current, { mode: 'book', page: 2 }); }); await settle();
    await p.evaluate(() => { document.getElementById('o-epub').click(); }); await sleep(700); await shot(p, raw('epub')); await ctx.close();
  },
  async landscape(b, port, lang, raw) {
    const { ctx, p, add, settle } = await app(b, port, lang, { viewport: { width: PHONE.height, height: PHONE.width } }); await add(LIB[2]); await settle();
    await p.evaluate(async () => { const A = Lumen.app; await A.openBook(A.current, { mode: 'book', page: 1 }); }); await settle(); await sleep(800);
    await shot(p, raw('landscape')); await ctx.close();
  },
};

// ---- framing: caption on top, the screen in a rounded device frame, 1080x1920 (landscape 1920x1080) ----
const BG = { library: ['#1d2b64', '#3a2f7a'], curl: ['#3a1f5c', '#6b2f6e'], highlight: ['#0f4c45', '#1f6f5c'], epub: ['#2b2350', '#14496b'], landscape: ['#3b2a14', '#6b3f1f'] };
async function frame(browser, lang, scene, rawFile, outFile) {
  const wide = scene === 'landscape', W = wide ? 1920 : 1080, H = wide ? 1080 : 1920, c = CAP[lang][scene], [g1, g2] = BG[scene];
  const img = 'data:image/png;base64,' + fs.readFileSync(rawFile).toString('base64'), rtl = lang === 'ar';
  const fh = wide ? 790 : 1500, fw = Math.round(fh * (wide ? PHONE.height / PHONE.width : PHONE.width / PHONE.height));
  const html = `<!doctype html><html dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>
    *{margin:0;box-sizing:border-box} body{width:${W}px;height:${H}px;overflow:hidden;background:linear-gradient(160deg,${g1},${g2});font-family:'Noto Sans','Noto Sans CJK SC','Noto Sans Arabic','Noto Sans Devanagari','DejaVu Sans',sans-serif;color:#fff;display:flex;flex-direction:column;align-items:center}
    h1{font-size:${wide ? 64 : 70}px;font-weight:800;text-align:center;margin-top:${wide ? 56 : 120}px;padding:0 60px;line-height:1.15;letter-spacing:-.5px}
    p{font-size:${wide ? 34 : 38}px;opacity:.86;text-align:center;margin-top:18px;padding:0 70px}
    .f{margin-top:${wide ? 42 : 70}px;width:${fw + 28}px;height:${fh + 28}px;border-radius:${wide ? 44 : 64}px;background:#0b0c10;padding:14px;box-shadow:0 30px 80px rgba(0,0,0,.45),0 0 0 2px rgba(255,255,255,.18)}
    .f img{width:${fw}px;height:${fh}px;border-radius:${wide ? 32 : 52}px;display:block}
  </style></head><body><h1>${c.t}</h1><p>${c.s}</p><div class="f"><img src="${img}"></div></body></html>`;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  await p.setContent(html); await p.waitForTimeout(300); fs.mkdirSync(path.dirname(outFile), { recursive: true }); await p.screenshot({ path: outFile }); await ctx.close();
}

const ORDER = ["library", "curl", "highlight", "epub", "landscape"];
async function main() {
  const want = process.argv.slice(2).filter((x) => LANGS.includes(x)); const langs = want.length ? want : LANGS;
  const only = process.argv.slice(2).filter((x) => SCENES[x]); const scenes = only.length ? ORDER.filter((x) => only.includes(x)) : ORDER;
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const lang of langs) {
    const raw = (s) => path.join(OUT, 'raw', lang, s + '.png');
    const frameOnly = process.argv.includes('--frame');
    for (const [k, s] of scenes.entries()) { const t = Date.now(); try { if (!frameOnly) await SCENES[s](browser, port, lang, raw);
      await frame(browser, lang, s, raw(s), path.join(OUT, lang, `${String(ORDER.indexOf(s) + 1).padStart(2, "0")}_${s}.png`)); console.log(`${lang} ${s} ${Date.now() - t} ms`); } catch (e) { console.log(`${lang} ${s} FAILED: ${e.message.split('\n')[0]}`); } }
  }
  await browser.close(); server.close();
}
main();
