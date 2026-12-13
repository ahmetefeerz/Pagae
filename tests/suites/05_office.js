/* Faz 4: Word / Excel / PowerPoint viewing, search, Efai, export; PDF conversions. */
const { test, assert } = require('../run');

test('DOCX opens as a readable document with headings, list, picture, table and safe links', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('rapor.docx');
  assert(await p.evaluate(() => Lumen.app.mode) === 'doc', 'doc mode'); assert(await p.isVisible('#docview'), 'doc screen');
  const r = await p.evaluate(() => ({ h: document.querySelectorAll('.dv-doc h1,.dv-doc h2').length, li: document.querySelectorAll('.dv-doc li').length, img: document.querySelectorAll('.dv-doc img').length, td: document.querySelectorAll('.dv-doc td').length, secs: Lumen.app.active().count, txt: document.querySelector('.dv-doc').textContent }));
  assert(r.h >= 2 && r.li === 2 && r.img === 1 && r.td === 4, JSON.stringify(r)); assert(r.secs >= 2, 'split into sections'); assert(/güneş enerjisi/i.test(r.txt), 'Turkish text');
  const rec = await p.evaluate(async () => (await Lumen.app.db.all())[0]); assert(rec.type === 'docx' && rec.title === 'rapor', 'library record ' + rec.type + ' ' + rec.title);
  await p.click('#dv-find'); await p.fill('#dv-q', 'enerji'); await p.press('#dv-q', 'Enter'); assert(/\/ [2-9]/.test(await p.textContent('#dv-n')), 'search marks: ' + await p.textContent('#dv-n'));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('DOCX: selected text goes to the Efai panel; save as PDF makes a real PDF', async ({ boot }) => {
  const { ctx, p, open } = await boot(); await open('rapor.docx');
  await p.evaluate(() => { const el = [...document.querySelectorAll('.dv-doc p')].find((x) => /Panellerin/.test(x.textContent)); const r = document.createRange(); r.selectNodeContents(el); getSelection().removeAllRanges(); getSelection().addRange(r); });
  await p.waitForSelector('#dv-selask:not(.hidden)'); await p.click('#dv-selask'); await p.waitForTimeout(300);
  const c = await p.evaluate(() => ({ k: Lumen.app.chat.state.ctx.kind, t: Lumen.app.chat.state.sel && Lumen.app.chat.state.sel.text })); assert(c.k === 'sel' && /Panellerin/.test(c.t), 'selection context');
  await p.evaluate(() => document.getElementById('chat-sheet').classList.add('hidden'));
  await p.evaluate(() => Lumen.docview.exportPdf()); await p.waitForFunction(async () => (await Lumen.app.db.all()).some((b) => b.type === 'pdf'), null, { timeout: 20000 });
  const pdf = await p.evaluate(async () => { const b = (await Lumen.app.db.all()).find((x) => x.type === 'pdf'); return { n: b.count, t: b.title }; }); assert(pdf.n >= 1 && /\(PDF\)/.test(pdf.t), 'pdf in library'); await ctx.close();
});

test('XLSX: sheets as tabs, values, dates, cell search, CSV', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('tablo.xlsx');
  const r = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#dv-tabs button')].map((b) => b.textContent), cells: [...document.querySelectorAll('.dv-xl td')].map((t) => t.textContent) }));
  assert(r.tabs.join() === 'Satışlar,Notlar', 'tabs ' + r.tabs); assert(r.cells.includes('Kalem') && r.cells.includes('12') && r.cells.includes('2026-03-05') && r.cells.includes('4.5'), 'values ' + r.cells.slice(0, 12));
  await p.click('#dv-tabs button[data-s="1"]'); assert(/Gizli not/.test(await p.textContent('.dv-xl')), 'second sheet');
  const t = await p.evaluate(() => Lumen.app.active().src.text(0)); assert(/Kalem\t12/.test(t), 'text for Efai');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('PPTX: slides with titles, bullets and picture; present mode; export keeps slide size', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('sunum.pptx');
  const r = await p.evaluate(() => ({ n: document.querySelectorAll('.dv-slide').length, t: document.querySelector('.dv-slide').textContent, img: document.querySelectorAll('.dv-slide img').length, box: (() => { const b = [...document.querySelectorAll('.dv-tx')].find((x) => /Yapay/.test(x.textContent)); return b ? b.style.top : ''; })() }));
  assert(r.n === 3 && /Yapay Zekâ Sunumu/.test(r.t) && r.img === 1 && r.box && r.box !== '0%', JSON.stringify(r));
  await p.evaluate(() => Lumen.docview.present(0)); assert(await p.isVisible('#dv-present'), 'present'); await p.mouse.click(300, 320); await p.waitForTimeout(200);
  assert(/2 \/ 3/.test(await p.textContent('.dv-pn')), 'next slide by tap'); await p.click('.dv-px'); assert(!(await p.isVisible('#dv-present')), 'exit');
  await p.evaluate(() => Lumen.docview.exportPdf()); await p.waitForFunction(async () => (await Lumen.app.db.all()).some((b) => b.type === 'pdf'), null, { timeout: 20000 });
  assert((await p.evaluate(async () => (await Lumen.app.db.all()).find((x) => x.type === 'pdf').count)) === 3, '3 pages'); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('old .doc files get a clear message', async ({ boot }) => {
  const { ctx, p } = await boot();
  const msg = await p.evaluate(async () => { try { await Lumen.openBook(new Blob([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3])]), 'eski.doc'); return 'opened'; } catch (e) { return e.message; } });
  assert(/old Office file/.test(msg), msg); await ctx.close();
});

test('PDF conversions: smaller PDF keeps text, to text, to pictures', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('photo.pdf');
  const before = await p.evaluate(async () => (await Lumen.app.db.get(Lumen.app.current.id)).blob.size);
  await p.evaluate(() => Lumen.pdftools.openTab('compress')); await p.waitForTimeout(400); await p.evaluate(() => document.getElementById('pt-go').click());
  await p.waitForFunction(() => /smaller/.test(Lumen.app.current.title), null, { timeout: 40000 });
  const after = await p.evaluate(async () => (await Lumen.app.db.get(Lumen.app.current.id)).blob.size); assert(after < before * 0.7, `smaller: ${before} -> ${after}`);
  assert(/selectable text/.test(await p.evaluate(() => Lumen.app.active().src.text(0))), 'text still there');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.evaluate(() => { Lumen.pdftools.openTab('totext'); setTimeout(() => document.getElementById('pt-go').click(), 300); })]);
  const txt = require('fs').readFileSync(await dl.path(), 'utf8'); assert(/Sayfa 2/.test(txt) && /Photo page 2/.test(txt), 'text file');
  const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 40000 }), p.evaluate(() => { Lumen.pdftools.openTab('toimg'); setTimeout(() => document.getElementById('pt-go').click(), 300); })]);
  const JSZip = require(require('path').join(__dirname, '..', '..', 'web', 'vendor', 'jszip.min.js')); const z = await JSZip.loadAsync(require('fs').readFileSync(await dl2.path())); assert(Object.keys(z.files).length === 2, 'two pictures');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('native Office viewer: the door appears with the app, the file goes over in pieces and opens; Efai comes back', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('tablo.xlsx');
  await p.evaluate(() => { const st = window.__of = { chunks: [], bytes: 0 };
    window.LumenNative = Object.assign(window.LumenNative || {}, { officeBegin: (t) => { st.type = t; return 'OF1'; }, officeChunk: (id, b) => { st.chunks.push(id); st.bytes += atob(b).length; return id === 'OF1'; },
      officeEnd: (id, n) => { st.end = n; return n === st.bytes ? '/cache/office/OF1.xlsx' : ''; }, nativeOffice: (path, title, lang) => { st.open = [path, title, lang]; return true; } });
    Lumen.nativeShell.wire(); });
  assert(await p.evaluate(() => !document.getElementById('dvm-native').classList.contains('hidden')), 'the door is offered');
  assert(await p.evaluate(() => Lumen.nativeShell.openOffice()) === true, 'opens');
  const st = await p.evaluate(() => window.__of); const size = await p.evaluate(async () => (await Lumen.app.db.get(Lumen.app.current.id)).blob.size);
  assert(st.type === 'xlsx' && st.bytes === size && st.end === size && st.open[0] === '/cache/office/OF1.xlsx' && st.open[1] === 'tablo', 'the whole file went over ' + JSON.stringify(st));
  assert(await p.evaluate(() => { let opened = 0; const o = Lumen.app.chat.open; Lumen.app.chat.open = () => { opened++; }; const n = Lumen.nativeOfficeBack('efai') + Lumen.nativeOfficeBack('nonsense'); Lumen.app.chat.open = o; return n === 1 && opened === 1; }), 'Efai opens on request, nothing else');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
