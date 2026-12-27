'use strict';
/* Pagae 3.1: what the stress tests found, one test for each finding (QA-01 .. QA-11). */
const { test, assert } = require('../run'), fs = require('fs'), path = require('path'), fx = (n) => fs.readFileSync(path.join(__dirname, '..', 'fixtures', n));
const shelf = (p, titles) => p.evaluate(async (l) => { for (const [i, t] of l.entries()) await Lumen.app.db.put({ id: 'q' + i, type: 'pdf', title: t, count: 3, size: 9, blob: new Blob([new Uint8Array(9)]), added: i + 1, opened: i + 1 }); await Lumen.app.library.reload(); }, titles);

test('Library: while books are being picked, every button of their bar can be reached (QA-01)', async ({ boot }) => {
  const { ctx, p } = await boot(); await shelf(p, ['A', 'B']); for (const [w, h] of [[360, 640], [412, 915], [800, 360]]) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => { const c = document.querySelector('[data-id=q0]'); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); }); if (await p.evaluate(() => document.getElementById('sel-bar').classList.contains('hidden'))) { const b = await p.locator('[data-id=q0]').first().boundingBox(); await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up(); }
    await p.waitForSelector('#sel-bar:not(.hidden)'); const covered = await p.evaluate(() => [...document.querySelectorAll('#sel-bar button')].filter((b) => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(e && b.contains(e)); }).map((b) => b.id)); assert(!covered.length, w + 'x' + h + ' covered: ' + covered); await p.evaluate(() => document.getElementById('sel-x').click()); assert(await p.isVisible('#bnav'), 'the menu comes back');
  } await ctx.close();
});

test('Search does not care about capital letters in Turkish, on the shelf and in a book (QA-02, QA-03)', async ({ boot }) => {
  const { ctx, p } = await boot(); await shelf(p, ['Türkçe İŞIK ğüşöç çalışması', 'Modern Mimarlık', 'Other']); const find = (q) => p.evaluate(async (x) => { const i = document.getElementById('lib-q'); i.value = x; i.dispatchEvent(new Event('input')); await new Promise((d) => setTimeout(d, 450)); return [...document.querySelectorAll('#library .card[data-id], #library [data-id]')].map((c) => c.dataset.id).filter((v, k, a) => a.indexOf(v) === k).join(); }, q);
  for (const q of ['ÇALIŞMASI', 'IŞIK', 'işık', 'calismasi', 'çalışması türkçe']) assert(await find(q) === 'q0', q + ' -> ' + await find(q)); assert(await find('MİMARLIK') === 'q1', 'MİMARLIK'); assert(await find('zzz') === '', 'nothing');
  const r = await p.evaluate(() => { const S = Lumen.PdfSearch, t = 'İnşaat ışık İstanbul çalışması', f = (q, o) => { const re = S.regex(q, o || {}); const m = re.exec(t); return m ? m[0] : ''; }; return [f('inşaat'), f('INŞAAT'), f('istanbul'), f('IŞIK'), f('ÇALIŞMASI'), f('istanbul', { cs: true }), f('ışık', { word: true })]; });
  assert(r.join() === 'İnşaat,İnşaat,İstanbul,ışık,çalışması,,ışık', r.join()); await ctx.close();
});

test('3D book: dragging the slider does not draw the pages passed over (QA-06)', async ({ boot }) => {
  const { ctx, p, open } = await boot({ mode: 'book' }); await open('pages40.pdf'); await p.waitForFunction(() => { const r = Lumen.app.reader; return r && r.src && !r.cv && !r.busy && !r.queue.length; }, null, { timeout: 20000 });
  const r = await p.evaluate(async () => { const R = Lumen.app.reader, drawn = [], o = R.src.render; R.src.render = async (i, h) => { drawn.push(i); await new Promise((d) => setTimeout(d, 25)); return o.call(R.src, i, h); }; for (let i = 8; i < 38; i += 1) { R.goTo(i); await new Promise((d) => setTimeout(d, 4)); } const q = R.queue.length; await new Promise((d) => { const t = setInterval(() => { if (!R.busy && !R.queue.length) { clearInterval(t); d(); } }, 20); }); return { q, n: drawn.length, tex: R.tex.size, sharp: R.visiblePages().every((i) => R.tex.get(i)), pend: R.pending.size }; });
  assert(r.q <= 14 && r.tex <= 10 && r.sharp && r.pend === 0 && r.n < 40, JSON.stringify(r)); await ctx.close();
});

test('3D book: when the phone takes the drawing surface away, the book comes back where it was (QA-07)', async ({ boot }) => {
  const { ctx, p, open, errors } = await boot({ mode: 'book' }); await open('pages40.pdf'); const calm = () => p.waitForFunction(() => { const r = Lumen.app.reader; return r && r.src && !r.lost && !r.cv && !r.busy && !r.queue.length; }, null, { timeout: 20000 }); await calm();
  const light = () => p.evaluate(() => { const R = Lumen.app.reader, gl = R.engine.gl; R.frame(); const a = new Uint8Array(4); gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, a); return a[0] + a[1] + a[2]; });
  await p.evaluate(() => Lumen.app.reader.goTo(12)); await calm(); await p.waitForTimeout(300); const before = await light(), pg = await p.evaluate(() => Lumen.app.reader.pageNumber); assert(before > 300, 'paper in the middle ' + before);
  await p.evaluate(() => { window.__x = Lumen.app.reader.engine.gl.getExtension('WEBGL_lose_context'); window.__x.loseContext(); }); await p.waitForFunction(() => Lumen.app.reader.lost); await p.evaluate(() => window.__x.restoreContext()); await calm(); await p.waitForTimeout(300);
  const after = await light(); assert(Math.abs(after - before) < 60, `drawn again: ${before} -> ${after}`); assert(await p.evaluate(() => Lumen.app.reader.pageNumber) === pg, 'the same page'); const cur = await p.evaluate(() => { const R = Lumen.app.reader, c = R.cur; R.go(true); return c; }); await p.waitForFunction((c) => Lumen.app.reader.cur !== c || Lumen.app.reader.focus, cur); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('The page is kept even when the app ends right after a turn (QA-08); a second copy of the same file is not made', async ({ boot }) => {
  const { ctx, p, open } = await boot({ mode: 'viewer' }); await open('pages40.pdf'); await p.waitForTimeout(900); await p.evaluate(() => Lumen.app.viewer.goTo(17)); await p.waitForFunction(() => Lumen.app.current.last === 17); await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.app && Lumen.kv);
  const id = await p.evaluate(async () => (await Lumen.app.db.all())[0].id); await p.evaluate((i) => Lumen.app.openFromLibrary(i), id); await p.waitForFunction(() => Lumen.app.current && Lumen.app.viewer.current === 17, null, { timeout: 9000 }); await p.waitForFunction(() => localStorage.getItem('lumen.at') === null, null, { timeout: 6000 });   // the note is gone once the record is written
 
  await p.evaluate(() => Lumen.app.closeReader()); await open('pages40.pdf'); await p.waitForTimeout(500); assert(await p.evaluate(async () => (await Lumen.app.db.all()).length) === 1, 'one copy'); await ctx.close();
});

test('A file cut short says so; a silent server does not keep one waiting (QA-09, QA-11)', async ({ boot }) => {
  const { ctx, p } = await boot({ mode: 'viewer' }), E = require('../epub_cases.js'), whole = await E.pack(E.large(20, 30)), half = whole.subarray(0, Math.floor(whole.length * 0.6)); await p.setInputFiles('#picker', { name: 'yarim.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(half) }); await p.waitForFunction(() => /yarım inmiş/.test(document.getElementById('toast').textContent), null, { timeout: 15000 });
  const r = await p.evaluate(async () => { const o = window.fetch; window.fetch = (u, x) => new Promise((_, no) => x.signal.addEventListener('abort', () => { const e = new Error('a'); e.name = 'AbortError'; no(e); })); Lumen.net.patience = 150; const t = performance.now(); let e1 = null, e2 = null; try { await Lumen.net.json({ base: 'hub', path: '/x' }); } catch (e) { e1 = !!e.offline; } const took = performance.now() - t; const c = new AbortController(); setTimeout(() => c.abort(), 30); try { await Lumen.net.json({ base: 'hub', path: '/x', signal: c.signal }); } catch (e) { e2 = e.name; } window.fetch = o; return { e1, took, e2 }; });
  assert(r.e1 === true && r.took < 900 && r.e2 === 'AbortError', JSON.stringify(r)); await ctx.close();
});

test('findings: a part of a file that unpacks without end is stopped, a normal one is read', async ({ boot }) => {
  const { ctx, p, errors } = await boot({}); const r = await p.evaluate(async () => {
    const pack = async (mb) => { let left = mb; const z = new Uint8Array(1048576), s = new ReadableStream({ pull(c) { if (left-- > 0) c.enqueue(z); else c.close(); } }).pipeThrough(new CompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); };
    const zip = (name, data, size) => { const n = new TextEncoder().encode(name), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), e = new DataView(new ArrayBuffer(22)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 8, true); h.setUint32(18, data.length, true); h.setUint32(22, size, true); h.setUint16(26, n.length, true);
      c.setUint32(0, 0x02014b50, true); c.setUint16(6, 20, true); c.setUint16(10, 8, true); c.setUint32(20, data.length, true); c.setUint32(24, size, true); c.setUint16(28, n.length, true); const at = 30 + n.length + data.length; e.setUint32(0, 0x06054b50, true); e.setUint16(8, 1, true); e.setUint16(10, 1, true); e.setUint32(12, 46 + n.length, true); e.setUint32(16, at, true); return new Blob([h, n, data, c, n, e]); };
    const open = Lumen.openZip || (Lumen.zipfs && Lumen.zipfs.open) || (Lumen.ZipFs && Lumen.ZipFs.open), out = {}; for (const mb of [2, 300]) { const z = await open(zip('a.bin', await pack(mb), mb * 1048576)); try { out[mb] = (await z.bytes('a.bin')).length; } catch (e) { out[mb] = e.message; } } return out;
  });
  assert(r[2] === 2 * 1048576 && typeof r[300] === 'string' && /büyük|too large/.test(r[300]), JSON.stringify(r)); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('findings: a back swipe on the page of the 3D book asks once more before the book closes; the back button does not', async ({ boot }) => {
  const { ctx, p, open, errors } = await boot({ mode: 'book' }); await open('pages40.pdf'); await p.waitForFunction(() => Lumen.app.reader && Lumen.app.reader.count === 40 && !Lumen.app.reader.cv, null, { timeout: 25000 });
  const r = await p.evaluate(async () => { const A = Lumen.app, l = A.reader.layout(), k = A.reader.dpr || 1, y = (l.y + l.ph * 0.3) / k, clear = () => { for (let i = 0; i < 4 && document.querySelector('.sheet:not(.hidden)'); i++) window.__lumenBack(); };
    clear(); const back = (e) => { window.__backEdge = e; window.__lumenBack(); return !!A.current; }; const first = back({ y }), text = document.getElementById('toast') ? document.getElementById('toast').textContent : '', second = back({ y }); return { first, text, second }; });
  assert(r.first && /bir kez daha/.test(r.text) && !r.second, JSON.stringify(r));
  await open('pages40.pdf'); await p.waitForFunction(() => Lumen.app.current && Lumen.app.reader && !Lumen.app.reader.cv, null, { timeout: 25000 }); await p.waitForTimeout(1500);
  if (await p.evaluate(() => !!document.querySelector('.tip'))) { await p.evaluate(() => window.__lumenBack()); await p.waitForFunction(() => !document.querySelector('.tip')); }   // a first-time tip is closed first
  const left = await p.evaluate(() => { for (let i = 0; i < 4 && document.querySelector('.sheet:not(.hidden)'); i++) window.__lumenBack(); window.__lumenBack(); return !Lumen.app.current; }); assert(left, 'the back button closes at once'); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('findings: the first shelf is already in the reader\'s language, whatever the phone speaks', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'tr' }); await p.addInitScript(() => { window.__seen = []; document.addEventListener('DOMContentLoaded', () => { window.__seen.push(Lumen.i18n.t('All')); }, { capture: true }); });
  await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.app); await p.waitForTimeout(600);
  const early = await p.evaluate(() => window.__seen[0]); assert(early === 'Tümü', 'before the page is ready: ' + early); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('findings: an Office book shows the editor\'s pen in the reading bars, a PDF does not', async ({ boot }) => {
  const { ctx, p, open } = await boot({ mode: 'viewer' }); await p.evaluate(() => { const N = Lumen.nativeShell; N.canStudio = () => true; N.canEditOffice = () => true; });
  const pens = () => p.evaluate(() => [...document.querySelectorAll('.js-oedit')].map((b) => !b.classList.contains('hidden')).join());
  await open('pages40.pdf'); await p.waitForFunction(() => Lumen.app.current && Lumen.app.mode); assert(await pens() === 'false,false', 'pdf ' + await pens());
  await p.evaluate(() => { const A = Lumen.app; A.current.type = 'docx'; A.hooks.opened(A.viewer.src || A.current, A.current, 'viewer'); }).catch(() => {}); assert(await pens() === 'true,true', 'docx ' + await pens()); await ctx.close();
});

test('findings: closing and opening a book under the page overview does not run in circles, and the next overview fills', async ({ boot }) => {
  const { ctx, p, open, errors } = await boot({ mode: 'viewer' }); await open('pages40.pdf'); await p.waitForFunction(() => Lumen.app.current && Lumen.app.mode === 'viewer');
  const show = () => p.evaluate(() => { document.querySelector('.js-nav').click(); document.querySelector('#nv-tabs [data-t=pages]').click(); }); await show(); await p.waitForTimeout(120);
  await p.evaluate(() => { Lumen.app.closeReader ? Lumen.app.closeReader() : document.querySelector('.js-back').click(); document.getElementById('nav-sheet').classList.remove('hidden'); });
  await p.evaluate(async () => { const b = (await Lumen.app.db.all())[0]; await Lumen.app.openFromLibrary(b.id, 'viewer'); }).catch((e) => { throw new Error('reopen: ' + e.message.split('\n')[0]); });
  await p.waitForFunction(() => Lumen.app.current); await p.waitForTimeout(900); assert(!errors.length, errors.join(' | '));
  await p.evaluate(() => document.getElementById('nav-sheet').classList.add('hidden')); await show(); await p.waitForFunction(() => document.querySelectorAll('#nv-pages .box canvas, #nv-pages .box img').length > 3, null, { timeout: 15000 }); assert(!errors.length, errors.join(' | ')); await ctx.close();
});
