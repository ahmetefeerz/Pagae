/* 2.1: reliable import (real size, empty / damaged files refused with a clear message), bytes stored apart from the record,
 * older records still work, cover titles of any length fit. */
const { test, assert } = require('../run');
const fs = require('fs'), path = require('path');
const PDF = path.join(__dirname, '..', 'fixtures', 'Kuantum Fiziğine Giriş.pdf');
const stores = (p) => p.evaluate(() => new Promise((res) => { const r = indexedDB.open('lumen'); r.onsuccess = () => { const d = r.result, t = d.transaction(['books', 'files']), out = {}; t.objectStore('books').getAll().onsuccess = (e) => { out.books = e.target.result.map((b) => ({ id: b.id, title: b.title, size: b.size, inline: !!b.blob, last: b.last })); }; t.objectStore('files').getAllKeys().onsuccess = (e) => { out.files = e.target.result; }; t.oncomplete = () => { d.close(); res(out); }; }; }));
test('import: empty and damaged files are refused with a reason; a good file keeps its real size', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode: 'viewer' });
  await p.setInputFiles('#picker', { name: 'bos.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) });
  await p.waitForFunction(() => /0 bayt/.test(document.getElementById('toast').textContent), null, { timeout: 8000 });
  await p.setInputFiles('#picker', { name: 'bozuk.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nthis is not really a pdf at all, just some text that goes on for a while........') });
  await p.waitForFunction(() => /bozuk/i.test(document.getElementById('toast').textContent), null, { timeout: 15000 });
  let s = await stores(p); assert(s.books.length === 0 && s.files.length === 0, 'nothing was added for bad files ' + JSON.stringify(s));
  const bytes = fs.readFileSync(PDF); await p.setInputFiles('#picker', { name: 'Kuantum Fiziğine Giriş.pdf', mimeType: 'application/pdf', buffer: bytes });
  await p.waitForFunction(() => Lumen.app.current && Lumen.app.viewer, null, { timeout: 20000 });
  s = await stores(p); assert(s.books.length === 1 && s.books[0].size === bytes.length && !s.books[0].inline && s.files.includes(s.books[0].id), 'real size, bytes in their own store ' + JSON.stringify(s));
  const io = await p.evaluate(async () => { const id = Lumen.app.current.id; let writes = 0; const o = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'files') writes++; return o.apply(this, a); }; const full = await Lumen.app.db.get(id); full.last = 2; await Lumen.app.db.put(full); await Lumen.app.db.put(full); IDBObjectStore.prototype.put = o; const all = await Lumen.app.db.all(); return { writes, hasFile: all[0].hasFile, noBlob: !('blob' in all[0]), size: full.blob.size }; });
  assert(io.writes === 0 && io.hasFile && io.noBlob && io.size === bytes.length, 'saving the position does not rewrite the file ' + JSON.stringify(io));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('import: a record from an older version (bytes inside the record) opens and moves on its next save; a lost file says so', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode: 'viewer' }); const b64 = fs.readFileSync(PDF).toString('base64');
  await p.evaluate((b64) => new Promise((res) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const r = indexedDB.open('lumen'); r.onsuccess = () => { const d = r.result, t = d.transaction('books', 'readwrite'); t.objectStore('books').put({ id: 'old1', title: 'Eski kitap', type: 'pdf', count: 4, last: 0, opened: 1, added: 1, size: 0, blob: new Blob([u], { type: 'application/pdf' }) }); t.objectStore('books').put({ id: 'lost1', title: 'Kayıp', type: 'pdf', count: 3, last: 0, opened: 1, added: 1, size: 0 }); t.oncomplete = () => { d.close(); res(); }; }; }), b64);
  const all = await p.evaluate(async () => (await Lumen.app.db.all()).map((b) => ({ id: b.id, hasFile: b.hasFile })));
  assert(all.find((b) => b.id === 'old1').hasFile && !all.find((b) => b.id === 'lost1').hasFile, 'hasFile ' + JSON.stringify(all));
  await p.evaluate(() => Lumen.app.openFromLibrary('lost1')); await p.waitForFunction(() => /eksik ya da boş/.test(document.getElementById('toast').textContent), null, { timeout: 8000 });
  await p.evaluate(() => Lumen.app.openFromLibrary('old1')); await p.waitForFunction(() => Lumen.app.current && Lumen.app.current.id === 'old1' && Lumen.app.viewer, null, { timeout: 20000 }); await p.waitForTimeout(600);
  const s = await stores(p), o = s.books.find((b) => b.id === 'old1');
  assert(o && !o.inline && o.size > 1000 && s.files.includes('old1'), 'moved to the files store with its true size ' + JSON.stringify(s));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('cover titles: any length and script fits its box without squeezing', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode: 'viewer' });
  const r = await p.evaluate(() => { const g = document.createElement('canvas').getContext('2d'), o = { font: (s) => `700 ${s}px Georgia, serif`, max: 77, min: 31, lh: 1.24, w: 560, h: 512 };
    const T = ['Dune', 'Yapay Zekâ ve Makine Öğrenmesinde Güncel Yaklaşımlar: Derin Sinir Ağları, Büyük Dil Modelleri ve Uygulamaları Üzerine Kapsamlı Bir İnceleme (2. Baskı, 2026)', 'Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz', '量子力学入門：基礎から応用までの完全ガイド（第二版）学生と研究者のために', 'مقدمة في الفيزياء الكمومية والميكانيكا الإحصائية للطلاب المبتدئين', 'x'.repeat(900)];
    return T.map((t) => { const f = Lumen.bookcover.fitText(g, t, o); g.font = o.font(f.size); return { size: f.size, n: f.lines.length, wide: Math.max(...f.lines.map((l) => g.measureText(l).width)), tall: f.lines.length * f.lineH, last: f.lines[f.lines.length - 1].slice(-1) }; }); });
  for (const x of r) assert(x.wide <= 561 && x.tall <= 513 && x.size >= 31 && x.size <= 77, 'fits ' + JSON.stringify(x));
  assert(r[0].size === 77 && r[0].n === 1 && r[1].size < 77 && r[1].n > 2 && r[2].n >= 2 && r[3].n >= 2 && r[5].last === '…', 'short stays large, long wraps then shrinks, endless is cut with an ellipsis ' + JSON.stringify(r));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('1.0: page-block edges follow the paper colour; Efai look changes the mark; a scanned page is read as a picture', async ({ boot }) => {
  const seen = []; const ai = async (route) => { const r = route.request(), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H }); const body = JSON.parse(r.postData() || '{}'); seen.push(body); const text = 'Sayfada bir tablo var.';
    if (body.stream) return route.fulfill({ status: 200, headers: { ...H, 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n` }); return route.fulfill({ status: 200, headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ choices: [{ message: { content: text } }] }) }); };
  const { ctx, p, errors, open } = await boot({ mode: 'book', ai }); await p.evaluate(() => localStorage.setItem('lumen.aiok', '1')); await open('Kuantum Fiziğine Giriş.pdf');
  await p.waitForFunction(() => !Lumen.app.reader.cv && !Lumen.app.reader.curl.busy, null, { timeout: 25000 });
  const tint = await p.evaluate(() => { const a = Lumen.gfx.paperTint().join(); Lumen.paper.set({ paper: 'sepia' }); const b = Lumen.gfx.paperTint().join(); Lumen.paper.set({ paper: 'night' }); const c = Lumen.gfx.paperTint(); Lumen.app.reader.frame(); return { a, b, c }; });
  assert(tint.a === '1,1,1' && tint.b !== tint.a && tint.c[0] < 0.3, 'edge tint follows the paper ' + JSON.stringify(tint));
  const look = await p.evaluate(() => { const before = getComputedStyle(document.documentElement).getPropertyValue('--ef1').trim(); document.querySelector('#e-av [data-l="sunset"]').click(); return { before, after: getComputedStyle(document.documentElement).getPropertyValue('--ef1').trim(), saved: localStorage.getItem('lumen.efailook'), n: document.querySelectorAll('#e-av button').length }; });
  assert(look.n === 5 && look.before !== look.after && look.saved === 'sunset', 'Efai look ' + JSON.stringify(look));
  // make the current page look like a scan: no text layer
  await p.evaluate(() => { const c = Lumen.app.chat; c.open(); });
  await p.evaluate(() => { const s = Lumen.app.reader.src; s.text = async () => ''; }); await p.click('#ch-ctx [data-c="page"]').catch(() => {});
  await p.fill('#ch-in', 'Bu sayfada ne var?'); await p.click('#ch-send');
  await p.waitForFunction(() => /tablo var/.test(document.getElementById('ch-msgs').textContent), null, { timeout: 20000 });
  const v = seen.find((b) => Array.isArray(b.messages && b.messages[b.messages.length - 1].content));
  assert(v && v.messages[v.messages.length - 1].content.some((x) => x.type === 'image_url'), 'the page went as a picture');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
