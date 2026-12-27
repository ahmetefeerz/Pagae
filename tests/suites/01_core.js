/* Core flows + Faz 0 (storage, native helpers, backup). */
const { test, assert } = require('../run');
const PDF = 'Kuantum Fiziğine Giriş.pdf';

test('viewer opens a PDF, pages navigate, no page errors', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open(PDF);
  const n = await p.evaluate(() => Lumen.app.active().count); assert(n > 1, 'page count ' + n);
  await p.evaluate(() => Lumen.app.viewer.goTo(2, false)); await p.waitForTimeout(600);
  assert(await p.evaluate(() => Lumen.app.viewer.cur) === 2, 'goTo page 3');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('3D book mode opens without errors', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open(PDF);
  assert(await p.evaluate(() => Lumen.app.mode) === 'book', 'mode book'); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('old localStorage notes migrate to IndexedDB and the quota is freed', async ({ boot }) => {
  const ls = { 'lumen.hl.bOLD': JSON.stringify([{ id: 'x', type: 'note', page: 0, x: .5, y: .5, text: 'eski not' }]), 'lumen.ocr.bOLD': '{"v":1,"pages":{"0":"metin"}}', 'lumen.study.cfg': '{"n":10}' };
  const { ctx, p } = await boot({ ls });
  const r = await p.evaluate(() => ({ kv: Lumen.kv.getItem('lumen.hl.bOLD'), ocr: Lumen.kv.getItem('lumen.ocr.bOLD'), lsHl: localStorage.getItem('lumen.hl.bOLD'), cfg: localStorage.getItem('lumen.study.cfg') }));
  assert(r.kv && r.kv.includes('eski not'), 'notes in kv'); assert(r.ocr, 'ocr in kv'); assert(r.lsHl === null, 'removed from localStorage'); assert(r.cfg === '{"n":10}', 'settings stay in localStorage');
  const bak = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('pagae-kv'); q.onsuccess = () => { const g = q.result.transaction('backup').objectStore('backup').get('lumen.hl.bOLD'); g.onsuccess = () => res(!!g.result); }; }));
  assert(bak, 'backup copy kept'); await ctx.close();
});

test('a note survives a restart (IndexedDB write-through)', async ({ boot }) => {
  const { ctx, p, open } = await boot(); await open(PDF);
  const id = await p.evaluate(() => { Lumen.app.annots.add({ type: 'note', page: 0, x: 0.3, y: 0.3, text: 'kalıcı not', color: 'yellow' }); return Lumen.app.current.id; });
  await p.waitForTimeout(400); await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.kv); await p.evaluate(() => Lumen.kv.ready);
  const v = await p.evaluate((id) => Lumen.kv.getItem('lumen.hl.' + id), id); assert(v && v.includes('kalıcı not'), 'note after reload'); await ctx.close();
});

test('window.open goes through the native bridge on Android', async ({ boot }) => {
  const { ctx, p } = await boot();
  const r = await p.evaluate(() => { const got = []; window.LumenNative = { openUrl: (u) => got.push(u), fileBegin: () => '' }; window.open('https://example.com/x', '_blank'); const bad = Lumen.native.openUrl('javascript:alert(1)'); delete window.LumenNative; return { got, bad }; });
  assert(r.got.length === 1 && r.got[0] === 'https://example.com/x', 'openUrl called'); assert(r.bad === false, 'javascript: refused'); await ctx.close();
});

test('sendFile streams a file in chunks to the bridge', async ({ boot }) => {
  const { ctx, p } = await boot();
  const r = await p.evaluate(async () => { const parts = []; let end = null; window.LumenNative = { fileBegin: (n) => 'f-' + n, fileChunk: (id, b) => { parts.push(b.length); return true; }, fileEnd: (id, m, a) => { end = [id, m, a]; } };
    const blob = new Blob([new Uint8Array(2 * 1024 * 1024 + 7)]); await Lumen.native.sendFile(blob, 'a.pdf', 'application/pdf', 'print'); delete window.LumenNative; return { parts, end }; });
  assert(r.parts.length === 3, 'three chunks, got ' + r.parts.length); assert(r.end && r.end[2] === 'print' && r.end[0] === 'f-a.pdf', 'fileEnd'); await ctx.close();
});

test('library export and import round trip', async ({ boot }) => {
  const { ctx, p, open } = await boot(); await open(PDF);
  await p.evaluate(() => Lumen.app.annots.add({ type: 'note', page: 1, x: 0.2, y: 0.2, text: 'yedek notu', color: 'blue' })); await p.waitForTimeout(300);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => Lumen.backup.exportLib())]);
  const file = await dl.path(); const buf = require('fs').readFileSync(file); assert(buf.length > 50000, 'zip has the book');
  const ctx2 = await p.context().browser().newContext({ viewport: { width: 360, height: 640 } }); const q = await ctx2.newPage();
  await q.addInitScript(() => { localStorage.setItem('lumen.onboard', '{"v":1,"done":true}'); localStorage.setItem('lumen.defpdf', '1'); localStorage.setItem('lumen.guide', '1'); });
  await q.goto(p.url()); await q.waitForFunction(() => window.Lumen && Lumen.backup); await q.evaluate(() => Lumen.kv.ready);
  await q.setInputFiles('#bk-file', { name: 'b.zip', mimeType: 'application/zip', buffer: buf }); await q.waitForTimeout(3500); await q.waitForFunction(() => window.Lumen && Lumen.app && Lumen.app.db && Lumen.kv); await q.evaluate(() => Lumen.kv.ready);
  const r = await q.evaluate(async () => { const all = await Lumen.app.db.all(); const id = all[0] && all[0].id; const full = id ? await Lumen.app.db.get(id) : null; return { n: all.length, blob: !!(all[0] && all[0].hasFile && full && full.blob && full.blob.size > 50000), note: id ? Lumen.kv.getItem('lumen.hl.' + id) : null }; });
  assert(r.n === 1 && r.blob, 'book restored'); assert(r.note && r.note.includes('yedek notu'), 'note restored'); await ctx2.close(); await ctx.close();
});

test('PDF tools: properties are saved into a new book', async ({ boot }) => {
  const { ctx, p, open } = await boot(); await open(PDF);
  await p.evaluate(() => Lumen.pdftools.openTab('props')); await p.waitForSelector('#pp-title', { timeout: 15000 });
  await p.fill('#pp-title', 'Test Başlık'); await p.evaluate(() => document.getElementById('pt-go').click());
  await p.waitForFunction(() => Lumen.app.current && /properties/.test(Lumen.app.current.title), null, { timeout: 20000 }); await ctx.close();
});
