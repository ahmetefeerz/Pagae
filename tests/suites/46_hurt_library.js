/* Pagae 4.1: a phone that dies while it saves can leave a record of zero bytes. One such record must not empty the shelf or hide notes.
 * The damage is real: the browser is closed and its stored files are cut to nothing on the disk. */
const fs = require('fs'), os = require('os'), path = require('path'), { chromium } = require('playwright'), { test, assert } = require('../run');
const FX = path.join(__dirname, '..', 'fixtures'), files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]));

test('library: records lost in a sudden power cut are made again from their files; the other books and notes stay', async ({ port }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pagae-hurt-')), names = ['Kuantum Fiziğine Giriş.pdf', 'biology.pdf'], errors = [];
  const start = async () => {
    const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 360, height: 640 }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = ctx.pages()[0] || await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e && e.message)));
    await p.route(/vercel\.app|efeerzurum\.com\.tr/, (r) => r.fulfill({ status: 503, body: '{}' })); await p.addInitScript(() => { for (const [k, v] of Object.entries({ 'lumen.lang': 'tr', 'lumen.onboard': '{"v":1,"done":true}', 'lumen.defpdf': '1', 'lumen.guide': '1', 'lumen.tips': '{"all":1}', 'lumen.pdfMode': '"viewer"' })) localStorage.setItem(k, v); });
    await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForFunction(() => window.Lumen && Lumen.app && Lumen.kv && Lumen.studio); await p.evaluate(() => Lumen.kv.ready); return { ctx, p };
  };
  let ctx, p; try {
    ({ ctx, p } = await start()); const sizes = new Set(names.map((n) => fs.statSync(path.join(FX, n)).size));
    for (const n of names) { const b64 = fs.readFileSync(path.join(FX, n)).toString('base64'); await p.evaluate(async ([b64, n]) => { const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); await Lumen.app.importBlob(new Blob([u], { type: 'application/pdf' }), n, { open: false }); }, [b64, n]); }
    const before = await p.evaluate(async () => { const rnd = () => Array.from({ length: 200000 }, () => String.fromCharCode(33 + Math.random() * 90)).join(''); Lumen.kv.setItem('lumen.hl.a', '[1]'); Lumen.kv.setItem('lumen.hl.big', rnd()); Lumen.kv.setItem('lumen.hl.z', '[3]'); for (const b of await Lumen.app.db.all()) { const r = await Lumen.app.db.get(b.id); r.title = 'Benim ' + r.title; r.last = 1; r.pad = rnd(); await Lumen.app.db.put(r); } const l = await Lumen.app.db.all(); await new Promise((r) => setTimeout(r, 2200)); return l.map((r) => [r.id, r.title, r.type, r.count, r.last]).sort(); });
    await ctx.close(); let cut = 0; for (const f of files(path.join(dir, 'Default', 'IndexedDB')).filter((f) => /\.blob[\\/]/.test(f))) if (!sizes.has(fs.statSync(f).size)) { fs.truncateSync(f, 0); cut++; }
    assert(before.length === 2 && cut >= 3, 'damage done: ' + cut);
    ({ ctx, p } = await start()); await p.waitForFunction(() => document.querySelectorAll('#shelf .card').length === 2, null, { timeout: 15000 });
    await p.evaluate(async () => { for (let i = 0; i < 80 && !(await Lumen.app.db.all()).every((r) => r.thumb && r.thumbHi); i++) await new Promise((r) => setTimeout(r, 200)); }); const after = await p.evaluate(async () => { const l = await Lumen.app.db.all(), f = await Promise.all(l.map((r) => Lumen.app.db.get(r.id))); return { l: l.map((r) => [r.id, r.title, r.type, r.count, r.last]).sort(), bytes: f.map((r) => r.blob && r.blob.size), a: Lumen.kv.getItem('lumen.hl.a'), z: Lumen.kv.getItem('lumen.hl.z') }; });
    assert(JSON.stringify(after.l) === JSON.stringify(before), 'title, page and type are back: ' + JSON.stringify(after.l) + ' / ' + JSON.stringify(before)); assert(after.bytes.every((n) => sizes.has(n)), 'the files are untouched'); assert(after.a === '[1]' && after.z === '[3]', 'notes before and after the lost one are there: ' + after.a + after.z);
    await p.evaluate((id) => Lumen.app.openFromLibrary(id), before[0][0]); await p.waitForFunction(() => Lumen.app.current, null, { timeout: 20000 }); await ctx.close(); assert(!errors.length, errors.join(' | '));
  } finally { await ctx.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});
