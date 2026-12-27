/* Native PDF pages (Kotlin PdfEngine), with the Android side simulated: the page must use native pixels when offered,
 * copy the right number of bytes, and quietly fall back to pdf.js when the native side fails or disagrees about a page's shape. */
const { test, assert } = require('../run');
const fs = require('fs'), path = require('path');
const PDF = path.join(__dirname, '..', 'fixtures', 'Kuantum Fiziğine Giriş.pdf');
test('native PDF engine: used when available, real byte count copied, pdf.js fallback on failure and on shape mismatch', async ({ boot }) => {
  const bytes = fs.readFileSync(PDF); let mode = 'ok', served = 0;
  const { ctx, p, errors } = await boot({ mode: 'viewer' });
  await ctx.route('**/__pdf/**', async (route) => { const u = new URL(route.request().url()), w = +u.searchParams.get('w'), h = +u.searchParams.get('h'); if (mode !== 'ok') return route.fulfill({ status: 500, body: 'render' }); served++; const b = Buffer.alloc(w * h * 4); for (let i = 0; i < b.length; i += 4) { b[i] = 255; b[i + 1] = 0; b[i + 2] = 0; b[i + 3] = 255; } return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: b }); });
  const open = async () => { await p.setInputFiles('#picker', { name: 'Kuantum Fiziğine Giriş.pdf', mimeType: 'application/pdf', buffer: bytes }); await p.waitForFunction(() => Lumen.app.current && Lumen.app.viewer && Lumen.app.viewer.pages && Lumen.app.viewer.pages[0] && Lumen.app.viewer.pages[0].rendered, null, { timeout: 25000 }); };
  const close = async () => { await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(500); };
  const px = () => p.evaluate(() => { const c = Lumen.app.viewer.pages[0].canvas, d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data; return [d[0], d[1], d[2]]; });
  await open(); assert(await p.evaluate(() => !Lumen.nativePdf.supported() && !Lumen.nativePdf.enabled()), 'no native side in a plain browser'); 
  const shape = await p.evaluate(async () => { const v = (await Lumen.app.viewer.api.doc.getPage(1)).getViewport({ scale: 1 }); return [v.width, v.height, Lumen.app.viewer.api.doc.numPages]; }); await close();
  // simulate the Kotlin bridge
  await p.evaluate(([w, h, n]) => { const up = { bytes: 0 }; window.__up = up; window.__sizes = Array.from({ length: n }, () => [w, h]);
    window.PagaePdf = { available: () => true, begin: () => { up.bytes = 0; return 'u1'; }, chunk: (id, b64) => { up.bytes += atob(b64).length; return true; }, abort() {}, end: (id, size) => JSON.stringify(up.bytes === size ? { ok: true, doc: 'd1', pages: n, sizes: window.__sizes } : { ok: false, error: 'incomplete' }), close: () => { window.__closed = (window.__closed || 0) + 1; }, stats: () => '{"renders":0,"avgMs":0,"failures":0,"open":1}' };
    Lumen.nativePdf.set(true); }, shape);
  await open(); await p.waitForFunction(() => Lumen.app.viewer.api.nat.h, null, { timeout: 10000 });
  await p.evaluate(() => { const v = Lumen.app.viewer; v.pages[0].scale = 0; v.pages[0].rendered = false; v.queue.push(0); v._pump(); }); await p.waitForFunction(() => Lumen.nativePdf.stats().nat.n > 0, null, { timeout: 10000 }); await p.waitForTimeout(400);
  let c = await px(); assert(c[0] > 240 && c[1] < 20 && served > 0, 'the page shows native pixels ' + c);
  assert(await p.evaluate((n) => window.__up.bytes === n, bytes.length), 'every byte was copied to the native side');
  mode = 'fail'; await p.evaluate(() => { const v = Lumen.app.viewer; v.pages[0].scale = 0; v.pages[0].rendered = false; v.queue.push(0); v._pump(); }); await p.waitForFunction(() => Lumen.nativePdf.stats().fallbacks > 0 && Lumen.app.viewer.pages[0].rendered, null, { timeout: 15000 }); await p.waitForTimeout(400);
  c = await px(); assert(!(c[0] > 240 && c[1] < 20), 'a failed native render falls back to pdf.js ' + c);
  await close(); assert(await p.evaluate(() => window.__closed >= 1), 'the native document is closed with the book');
  mode = 'ok'; served = 0; await p.evaluate(() => { window.__up.bytes = 0; window.__sizes = window.__sizes.map(([w, h]) => [w, h * 1.2]); }); await open(); await p.waitForFunction(() => Lumen.app.viewer.api.nat.h, null, { timeout: 10000 });
  await p.evaluate(() => { const v = Lumen.app.viewer; v.pages[0].scale = 0; v.pages[0].rendered = false; v.queue.push(0); v._pump(); }); await p.waitForTimeout(2500);
  c = await px(); assert(served === 0 && !(c[0] > 240 && c[1] < 20), 'a page whose native shape differs is left to pdf.js');
  const diag = await p.evaluate(() => { Lumen.gfx.openDiag(); return document.getElementById('diag-body').textContent; }); assert(/PDF engine/.test(diag) && /native/.test(diag), 'diagnostics show the PDF engine');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('zoomed-in pages stay sharp: the visible part is redrawn at screen resolution over the capped page picture', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'viewer' }); await open('Kuantum Fiziğine Giriş.pdf');
  await p.waitForFunction(() => Lumen.app.viewer.pages[0] && Lumen.app.viewer.pages[0].rendered, null, { timeout: 25000 });
  const at = (z) => p.evaluate(async (z) => { const v = Lumen.app.viewer; v.setZoom(z); await new Promise((r) => setTimeout(r, 2600)); const pg = v.pages[v.cur], dpr = devicePixelRatio, r = pg.el.getBoundingClientRect(), sr = v.scroll.getBoundingClientRect();
    const base = pg.canvas.width / r.width, d = pg.dt, dr = d && d.getBoundingClientRect();
    return { zoom: v.zoom, dpr, base, detail: d ? d.width / dr.width : 0, px: d ? d.width * d.height : 0, covers: !!d && dr.left <= Math.max(r.left, sr.left) + 1 && dr.top <= Math.max(r.top, sr.top) + 1 && dr.right >= Math.min(r.right, sr.right) - 1 && dr.bottom >= Math.min(r.bottom, sr.bottom) - 1, after: d ? d.previousElementSibling === pg.canvas : false }; }, z);
  await p.evaluate(() => { Object.defineProperty(window, 'devicePixelRatio', { get: () => 3, configurable: true }); const v = Lumen.app.viewer; for (const pg of v.pages) { pg.scale = 0; } v._plan(); }); await p.waitForTimeout(2500);
  const one = await at(1); assert(one.detail === 0 && one.base >= one.dpr * 0.95, 'at fit width the page picture itself is sharp, no overlay ' + JSON.stringify(one));
  const five = await at(5); assert(five.base < five.dpr * 0.9, 'the whole-page picture is capped at this zoom ' + JSON.stringify(five));
  assert(five.detail >= five.dpr * 0.95 && five.covers && five.after && five.px <= 8.1e6, 'the visible part is drawn at full screen resolution, covers the screen, within the memory budget ' + JSON.stringify(five));
  const ink = await p.evaluate(async () => { const v = Lumen.app.viewer, d = v.pages[v.cur].dt, g = d.getContext('2d').getImageData(0, 0, d.width, d.height).data; let dark = 0; for (let i = 0; i < g.length; i += 16) if (g[i] + g[i + 1] + g[i + 2] < 240) dark++; return dark; });
  assert(ink > 20, 'the overlay really contains page content (dark pixels: ' + ink + ')');
  await p.evaluate(() => { const v = Lumen.app.viewer; v.scroll.scrollLeft += 200; v.scroll.scrollTop += 300; v.scroll.dispatchEvent(new Event('scroll')); }); await p.waitForTimeout(2200);
  const moved = await at(5); assert(moved.covers && moved.detail >= moved.dpr * 0.95, 'follows panning ' + JSON.stringify(moved));
  const back = await at(1); assert(back.detail === 0, 'the overlay is removed when it is no longer needed');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('native screens (previews): hidden in a browser; with the Android side present the library list is handed over and a native pick opens the book', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'viewer' }); await open('Kuantum Fiziğine Giriş.pdf'); await p.waitForFunction(() => Lumen.app.current, null, { timeout: 25000 });
  assert(await p.evaluate(() => document.getElementById('s-nbook').classList.contains('hidden') && document.getElementById('s-nlib').classList.contains('hidden')), 'no native doors without the app shell');
  const id = await p.evaluate(() => Lumen.app.current.id);
  await p.evaluate(() => { const st = { parts: [], book: null, lib: null }; window.__ns = st;
    window.LumenNative = Object.assign(window.LumenNative || {}, { nativeBook: (doc, page, q) => { st.book = [doc, page, q]; return true; }, libBegin: () => { st.parts = []; return 'L1'; }, libChunk: (i, s) => { if (i !== 'L1') return false; st.parts.push(s); return true; }, libEnd: (i) => { st.list = JSON.parse(st.parts.join('')); return st.list.length; }, nativeLibrary: (lang) => { st.lib = lang; return true; } });
    Lumen.nativeShell.wire(); });
  assert(await p.evaluate(() => !document.getElementById('s-nbook').classList.contains('hidden') && !document.getElementById('s-nlib').classList.contains('hidden')), 'both doors appear in the app');
  // the native book needs a document the native PDF engine has open
  assert(await p.evaluate(() => Lumen.nativeShell.openBook()) === false && await p.evaluate(() => window.__ns.book) === null, 'no native book without a native document');
  await p.evaluate(() => { Lumen.app.active().src.pdf.nat.h = { doc: 'd7', pages: 3 }; });
  assert(await p.evaluate(() => Lumen.nativeShell.openBook()) === true, 'opens when the document is native');
  const bk = await p.evaluate(() => window.__ns.book), lk = JSON.parse(bk[2]); assert(bk[0] === 'd7' && bk[1] >= 0 && ['low', 'normal', 'high', 'ultra'].includes(lk.quality) && /Kuantum/.test(lk.title) && lk.env && lk.env.inner.length === 3 && lk.cloth.length === 3 && !lk.tone && lk.cover && lk.cover.on === true && lk.cover.material === 'leather' && lk.cover.reflectK === 1 && lk.id, 'document, page and the default look are handed over ' + bk[2]);
  await p.evaluate(() => Lumen.paper.set({ paper: 'night', bright: 80, grain: 'rough', anim: 'calm' }));
  const nl = await p.evaluate(() => Lumen.nativeShell.look(Lumen.app.current)); assert(nl.tone && nl.tone.inv === true && nl.tone.bg[0] === 11 && nl.tone.fg[0] === 231 && Math.abs(nl.bright - 0.8) < 1e-9 && nl.grain === 2.2 && nl.anim === 1.6 && nl.edge[0] === 0.16, 'a night paper, its brightness, grain and pace are handed over ' + JSON.stringify(nl));
  await p.evaluate(() => Lumen.paper.set({ paper: 'classic', ink: '#1d3b8a', bright: 100, grain: 'normal', anim: 'normal' }));
  const il = await p.evaluate(() => Lumen.nativeShell.look(Lumen.app.current)); assert(il.tone && !il.tone.inv && il.tone.bg[0] === 255 && il.tone.fg[2] === 0x8a, 'an ink colour on white paper is handed over ' + JSON.stringify(il.tone));
  await p.evaluate(() => document.getElementById('pp-reset').click());
  // the reader's marks travel with the book: a highlight, an underline, a pen stroke and a note pin
  const mk = await p.evaluate(() => { const an = Lumen.app.annots; an.add({ page: 1, type: 'hl', color: 'green', rects: [[0.1, 0.2, 0.5, 0.03]], text: 'x' }); an.add({ page: 1, type: 'ul', color: 'red', rects: [[0.2, 0.5, 0.4, 0.03]], text: '' });
    an.add({ page: 2, type: 'ink', tool: 'pen', color: 'blue', w: 0.004, pts: [[0.1, 0.1], [0.2, 0.25], [0.35, 0.2]], dash: false, text: '' }); an.add({ page: 0, type: 'note', color: 'yellow', x: 0.5, y: 0.25, text: 'not' });
    return Lumen.nativeShell.marks(Lumen.app.active().src); });
  assert(mk.length === 4 && mk[0].k === 'hl' && mk[0].c === '#86efac' && mk[0].r[0][2] === 0.5 && mk[1].k === 'ul' && mk[2].k === 'path' && /^M/.test(mk[2].d) && mk[2].w > 0 && mk[2].c === '#93c5fd' && mk[3].k === 'pin' && mk[3].x === 0.5, 'marks in the short form the native book draws ' + JSON.stringify(mk).slice(0, 300));
  // a custom theme with a room picture: the picture (downscaled JPEG) goes along before the book opens
  const rp = await p.evaluate(async () => {
    const st = window.__ns; st.bg = null; st.book = null; window.LumenNative.nativeBookBg = (u, d) => { if (u) st.bg = [u.length, u.slice(0, 23), d]; return true; };
    const c = document.createElement('canvas'); c.width = 2400; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#365'; g.fillRect(0, 0, 2400, 1200);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)); await Lumen.customThemes.put({ id: 'room1', name: 'Oda', env: { inner: [0.1, 0.1, 0.1], outer: [0, 0, 0], glow: [0, 0, 0] }, cloth: [0.2, 0.1, 0.1], paper: [1, 1, 1], dim: 0.45, image: blob });
    const was = Lumen.app.store.get('theme', 'walnut'); Lumen.app.store.set('theme', 'room1');          // the book is open in the viewer here: the stored choice counts
    const ok = Lumen.nativeShell.openBook(); for (let i = 0; i < 50 && !st.book; i++) await new Promise((r) => setTimeout(r, 40));
    const r = await Lumen.nativeShell.roomPicture('room1'); const im = new Image(); await new Promise((res) => { im.onload = res; im.src = r.url; });
    Lumen.app.store.set('theme', was); await Lumen.customThemes.del('room1'); return { ok, bg: st.bg, book: !!st.book, w: im.width, h: im.height };
  });
  assert(rp.ok && rp.book && rp.bg && rp.bg[1] === 'data:image/jpeg;base64,' && rp.bg[2] === 0.45 && rp.w === 1600 && rp.h === 800, 'the room picture goes along, at most 1600 px ' + JSON.stringify(rp));
  await p.evaluate(() => { Lumen.app.active().src.pdf.nat.h = null; });
  assert(await p.evaluate(() => Lumen.nativeShell.openLibrary()) === true, 'library opens');
  const st = await p.evaluate(() => ({ list: window.__ns.list, lib: window.__ns.lib })); const row = st.list.find((b) => b.id === String(id));
  assert(row && /Kuantum/.test(row.title) && row.pages >= 3 && row.type === 'pdf' && typeof row.thumb === 'string' && !('blob' in row), 'the list holds titles and progress, never the book itself ' + JSON.stringify(Object.keys(row || {})));
  assert(st.lib && st.lib.length >= 2, 'the app language is passed on');
  assert(row.fav === false && row.deleted === 0 && Array.isArray(row.colls), 'favourite, trash and collection state travel too');
  await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(500);
  // what was done on the native shelf comes back as states and is applied to the real library; applying it again changes nothing
  const ops = [{ op: 'rename', id: String(id), title: '  Yeni   Ad ' }, { op: 'fav', id: String(id), value: true }, { op: 'trash', id: String(id), at: 4242 }, { op: 'restore', id: String(id) }, { op: 'rename', id: 'no-such-book', title: 'x' }, { op: 'explode', id: String(id) }, null];
  const n1 = await p.evaluate((o) => Lumen.nativeLibraryOps(JSON.stringify(o)), ops), b1 = await p.evaluate((i) => Lumen.app.db.get(i).then((b) => ({ title: b.title, fav: b.fav, deleted: b.deleted || 0, blob: !!b.blob })), id);
  assert(n1 === 4 && b1.title === 'Yeni Ad' && b1.fav === true && b1.deleted === 0 && b1.blob, 'rename, favourite, trash and restore reach the library and the book file is untouched ' + JSON.stringify([n1, b1]));
  assert(await p.evaluate((o) => Lumen.nativeLibraryOps(JSON.stringify(o)), [ops[0], ops[1]]) === 0, 'the same operations again change nothing');
  assert(await p.evaluate(() => Lumen.nativeLibraryOps('not json')) === 0, 'nonsense is ignored');
  await p.evaluate((i) => Lumen.nativeLibraryOps([{ op: 'rename', id: i, title: 'Kuantum Fiziğine Giriş' }, { op: 'fav', id: i, value: false }]), String(id));
  // deleting the only book on the native shelf: the real shelf shows ONE empty state (no second message under it), a bar with Undo, and a button to Recently deleted
  await p.evaluate((i) => Lumen.nativeLibraryOps([{ op: 'trash', id: i, at: Date.now() }]), String(id)); await p.waitForTimeout(600);
  const gone = await p.evaluate(() => ({ empty: !document.getElementById('empty').classList.contains('hidden'), second: !!document.querySelector('#shelf .lib-none'), btn: !document.getElementById('empty-trash').classList.contains('hidden') && document.getElementById('empty-trash').textContent, bar: document.getElementById('nl-undo') && !document.getElementById('nl-undo').classList.contains('hidden') }));
  assert(gone.empty && !gone.second && /1/.test(gone.btn || '') && gone.bar, 'one empty state, the way to Recently deleted and an undo bar ' + JSON.stringify(gone));
  await p.click('#empty-trash'); await p.waitForTimeout(400); assert(await p.evaluate(() => document.querySelectorAll('#shelf .card').length === 1 && document.getElementById('empty').classList.contains('hidden')), 'the button opens Recently deleted with the book in it');
  await p.click('#nl-undo button'); await p.waitForTimeout(700);
  const backAgain = await p.evaluate((i) => Lumen.app.db.get(i).then((b) => ({ deleted: b.deleted || 0, bar: document.getElementById('nl-undo').classList.contains('hidden'), cards: document.querySelectorAll('#shelf .card').length })), id);
  assert(backAgain.deleted === 0 && backAgain.bar && backAgain.cards === 1, 'Undo puts the book back on the shelf ' + JSON.stringify(backAgain));
  await p.evaluate((i) => Lumen.nativeLibraryPick(i), String(id)); await p.waitForFunction((i) => Lumen.app.current && String(Lumen.app.current.id) === i, String(id), { timeout: 20000 });
  // native study mode: decks go over with the book's title; what a session changed comes back as values and lands in the deck
  const NOW = Date.now();
  await p.evaluate(([i, now]) => { Lumen.kv.setItem('lumen.study.' + i, JSON.stringify({ v: 1, kind: 'text', items: [{ id: 'a1', t: 'q', q: 'S1', o: ['x', 'y', 'z'], a: 1, e: 'e', tp: 'Dalga' }, { id: 'a2', t: 'c', q: 'K', e: 'arka', n: 2, ok: 1, bad: 1, box: 1, due: now - 5, last: now - 1000 }], hist: [] })); Lumen.kv.setItem('lumen.study.ghost', JSON.stringify({ v: 1, items: [{ id: 'g', t: 'c', q: 'q', e: 'e' }] })); }, [String(id), NOW]);
  const dk = await p.evaluate(() => Lumen.nativeShell.decks()); assert(dk.length === 1 && dk[0].book === String(id) && /Kuantum/.test(dk[0].title) && dk[0].items.length === 2, 'decks of books on the shelf go over, with their titles ' + JSON.stringify(dk.map((d) => [d.book, d.title, d.items.length])));
  const sOps = [{ op: 'item', book: String(id), id: 'a1', box: 1, n: 1, ok: 1, bad: 0, due: NOW + 864e5, last: NOW }, { op: 'item', book: String(id), id: 'a2', box: 0, n: 3, ok: 1, bad: 2, due: NOW - 2000, last: NOW - 2000 }, { op: 'item', book: String(id), id: 'nope', box: 1, n: 1, ok: 1, bad: 0, due: 1, last: 1 },
    { op: 'item', book: 'ghost-book', id: 'a1', box: 1, n: 1, ok: 1, bad: 0, due: 1, last: 1 }, { op: 'item', book: String(id), id: 'a1', box: 'x', n: 1, ok: 1, bad: 0, due: 1, last: 1 }, { op: 'hist', book: String(id), t: NOW, m: 'study', n: 2, ok: 1, secs: 30 }, { op: 'hist', book: String(id), t: NOW, m: 'study', n: 2, ok: 1, secs: 30 }, null];
  const nSt = await p.evaluate((o) => Lumen.nativeStudyOps(JSON.stringify(o)), sOps), dAfter = await p.evaluate((i) => JSON.parse(Lumen.kv.getItem('lumen.study.' + i)), String(id));
  assert(nSt === 2 && dAfter.items[0].box === 1 && dAfter.items[0].n === 1 && dAfter.items[0].due === NOW + 864e5 && dAfter.items[1].n === 2 && dAfter.hist.length === 1 && dAfter.hist[0].ok === 1, 'new answers land in the deck; an item answered more recently in the web app is kept; one history line ' + JSON.stringify([nSt, dAfter.items.map((x) => [x.box, x.n]), dAfter.hist.length]));
  assert(await p.evaluate((o) => Lumen.nativeStudyOps(JSON.stringify(o)), sOps) === 0, 'the same session result again changes nothing');
  await p.evaluate((i) => { Lumen.kv.removeItem('lumen.study.' + i); Lumen.kv.removeItem('lumen.study.ghost'); }, String(id));
  // native settings: the current values go over, and what comes back is applied through the web app's own doors
  await p.evaluate(() => { window.LumenNative.nativeSettings = (st, lang) => { window.__ns.set = [JSON.parse(st), lang]; return true; }; Lumen.nativeShell.wire(); });
  assert(await p.evaluate(() => !document.getElementById('s-nset').classList.contains('hidden') && Lumen.nativeShell.openSettings()), 'the settings door appears and opens');
  const sent = await p.evaluate(() => window.__ns.set[0]); assert(sent.languages.length === 13 && ['auto', 'low', 'normal', 'high', 'ultra'].includes(sent.preset) && sent.shaftK === 0.5 && sent.cover === true && typeof sent.nativePdfAvailable === 'boolean', 'current settings are handed over ' + JSON.stringify(sent).slice(0, 200));
  const nS = await p.evaluate(() => Lumen.nativeSettingsOps(JSON.stringify([{ k: 'lang', v: 'de' }, { k: 'tilt', v: false }, { k: 'shaftK', v: 1.2 }, { k: 'reflect', v: false }, { k: 'preset', v: 'low' }, { k: 'lang', v: 'klingon' }, { k: 'shaftK', v: 99 }, { k: 'cover', v: 'yes' }, { k: 'evil', v: 1 }, null])));
  await p.waitForFunction(() => document.documentElement.lang === 'de');   // 4.0: the dictionary is fetched first
  const after = await p.evaluate(() => ({ lang: Lumen.i18n.pref(), doc: document.documentElement.lang, c: Lumen.bookcover.cfg, q: Lumen.nativeShell.chosenPreset() }));
  assert(nS === 5 && after.lang === 'de' && after.doc === 'de' && after.c.tilt === false && after.c.shaftK === 1.2 && after.c.reflect === false && after.c.on === true && after.q === 'low', 'valid changes are applied, invalid ones ignored ' + JSON.stringify([nS, after]));
  await p.evaluate(() => Lumen.nativeSettingsOps([{ k: 'lang', v: 'auto' }, { k: 'tilt', v: true }, { k: 'shaftK', v: 0.5 }, { k: 'reflect', v: true }, { k: 'preset', v: 'auto' }]));
  // native annotation list: the open book's marks go over without pen points; deletions and note edits come back and land as one undo step
  await p.evaluate(() => { window.LumenNative.nativeNotes = (d, lang) => { window.__ns.notes = [JSON.parse(d), lang]; return true; }; Lumen.nativeShell.wire(); document.querySelector('.js-hl').click(); });
  assert(await p.evaluate(() => !document.getElementById('an-native').classList.contains('hidden')), 'the door appears in the annotation list');
  await p.waitForFunction(() => { const A = Lumen.app; return ((A.mode === 'viewer' ? A.viewer && A.viewer.count : A.reader && A.reader.count) || 0) >= 3; });   // the page count is known once the book is open
  await p.click('#an-native'); await p.waitForTimeout(200);
  const nd = await p.evaluate(() => ({ d: window.__ns.notes && window.__ns.notes[0], closed: document.getElementById('an-sheet').classList.contains('hidden') }));
  const ink = nd.d && nd.d.items.find((a) => a.type === 'ink'), pin = nd.d && nd.d.items.find((a) => a.type === 'note'), hl = nd.d && nd.d.items.find((a) => a.type === 'hl');
  assert(nd.closed && nd.d.book === String(id) && /Kuantum/.test(nd.d.title) && nd.d.pages >= 3 && nd.d.items.length === 4 && ink && !('pts' in ink) && ink.tool === 'pen' && pin.text === 'not' && nd.d.hex.yellow === '#fde047' && nd.d.meanings.yellow && JSON.stringify(nd.d).length < 4000, 'marks, colours and meanings go over, without pen points ' + JSON.stringify(nd.d).slice(0, 300));
  const nOps = [{ op: 'upd', id: pin.id, text: '  sınavda çıkar ', color: 'blue' }, { op: 'del', id: ink.id }, { op: 'upd', id: hl.id, text: 'hack', color: 'red' }, { op: 'upd', id: pin.id, text: 'x', color: 'black' }, { op: 'upd', id: pin.id, text: '   ', color: 'green' }, { op: 'del', id: 'nope' }, { op: 'boom', id: pin.id }, null];
  const nN = await p.evaluate((o) => Lumen.nativeNotesBack(JSON.stringify(o), 2), nOps);
  const na = await p.evaluate(([pi, ii, hi]) => { const an = Lumen.app.annots, f = (i) => an.items.find((a) => a.id === i); return { pin: f(pi) && [f(pi).text, f(pi).color], ink: !!f(ii), hl: f(hi) && [f(hi).text, f(hi).color], n: an.items.length, undo: an.undoS.length }; }, [pin.id, ink.id, hl.id]);
  assert(nN === 2 && na.pin[0] === 'sınavda çıkar' && na.pin[1] === 'blue' && !na.ink && na.hl[0] === 'x' && na.hl[1] === 'green' && na.n === 3, 'a note edit and a deletion land; edits of non-notes, bad colours and empty texts are ignored ' + JSON.stringify([nN, na]));
  assert(await p.evaluate((o) => Lumen.nativeNotesOps(JSON.stringify(o)), nOps) === 0, 'the same changes again do nothing');
  await p.evaluate(() => Lumen.app.annots.undo()); assert(await p.evaluate(([pi]) => { const a = Lumen.app.annots.items.find((x) => x.id === pi); return Lumen.app.annots.items.length === 4 && a.text === 'not' && a.color === 'yellow'; }, [pin.id]), 'one Undo in the reader takes the whole native session back');
  assert(await p.evaluate(() => Lumen.nativeNotesOps('nonsense')) === 0, 'nonsense is ignored');
  // native Efai: the book's text (the same cache "Ask Efai" keeps), the conversation and the settings go over - and never a Groq key
  await p.evaluate((i) => { const st = window.__ns; st.efai = []; Lumen.kv.setItem('lumen.chat.' + i, JSON.stringify([{ role: 'user', text: 'eski soru' }, { role: 'bot', text: 'eski yanıt [p.1]', pages: [1], cited: [1] }]));
    Object.assign(window.LumenNative, { efaiBegin: () => { st.efai = []; return 'E1'; }, efaiChunk: (id, s) => { if (id !== 'E1') return false; st.efai.push(s); return true; }, nativeEfai: (id, lang) => { st.efaiLang = lang; return id === 'E1'; }, efaiTake: () => st.take || '' });
    Lumen.nativeShell.wire(); }, String(id));
  assert(await p.evaluate(() => !document.getElementById('ch-native').classList.contains('hidden')), 'the door appears in Settings (4.0)');
  assert(await p.evaluate(() => Lumen.nativeShell.openEfai()) === true, 'native Efai opens');
  const ed = await p.evaluate(() => { const raw = window.__ns.efai.join(''); return { raw: raw.length, d: JSON.parse(raw), gsk: /gsk_/.test(raw) }; });
  const cnt = await p.evaluate(() => Lumen.app.active().src.count);
  assert(ed.d.pages.length === cnt && ed.d.pages.some((t) => t.length > 50) && ed.d.book === String(id) && ed.d.hist.length === 2 && ed.d.mode === 'groq' && /^[A-Za-z0-9-]{16,64}$/.test(ed.d.installId) && ed.d.claudeKey === '' && !ed.gsk && typeof ed.d.consent === 'boolean' && ed.d.page >= 0,
    'book text, conversation and settings go over; no key ' + JSON.stringify(Object.assign({}, ed.d, { pages: ed.d.pages.length })).slice(0, 300));
  assert(await p.evaluate((i) => Lumen.kv.big.get('txt.' + i).then((x) => !!(x && x.p && x.p.length)), String(id)), 'the page text is cached for the next time');
  const back = { book: String(id), hist: [{ role: 'user', text: 'Işık nedir?' }, { role: 'bot', text: 'Işık ikilidir [p.2]', pages: [2, -4, 'x'], cited: [2], tokens: 812 }, { role: 'evil', text: 'x' }, { role: 'bot', text: '' }], consent: 'yes', page: 1 };
  await p.evaluate((b) => { try { localStorage.removeItem('lumen.aiok'); } catch (e) { /* none */ } window.__ns.take = JSON.stringify(b); }, back);
  assert(await p.evaluate(() => Lumen.nativeEfaiBack()) === 2, 'the conversation and the consent come back');
  const eb = await p.evaluate((i) => ({ h: JSON.parse(Lumen.kv.getItem('lumen.chat.' + i)), ok: localStorage.getItem('lumen.aiok') }), String(id));
  assert(eb.h.length === 2 && eb.h[1].pages.length === 1 && eb.h[1].tokens === 812 && eb.ok === '1', 'stored where Ask Efai keeps it, cleaned; consent remembered ' + JSON.stringify(eb));
  assert(await p.evaluate(() => Lumen.nativeEfaiOps('nonsense')) === 0, 'nonsense is ignored');
  await p.evaluate((i) => Lumen.kv.removeItem('lumen.chat.' + i), String(id));
  // marks made in the native book come back with the page: added as one undo step, checked, never twice
  const before = await p.evaluate(() => Lumen.app.annots.items.length);
  const bm = [{ op: 'add', page: 1, type: 'hl', color: 'green', rects: [[0.1, 0.2, 0.5, 0.02], [0.1, 0.23, 0.3, 0.02]], text: 'dalga-parçacık ikiliği' }, { op: 'add', page: 0, type: 'ul', color: 'blue', rects: [[0.2, 0.3, 0.4, 0.02]], text: '' },
    { op: 'add', page: 0, type: 'ink', color: 'green', rects: [[0, 0, 1, 1]] }, { op: 'add', page: 0, type: 'hl', color: 'black', rects: [[0, 0, 1, 1]] }, { op: 'add', page: 0, type: 'hl', color: 'red', rects: [[0, 0, 2, 1], 'x'] }, { op: 'add', page: 999, type: 'hl', color: 'red', rects: [[0, 0, 1, 1]] }, { op: 'del', id: 'x' }, null];
  assert(await p.evaluate((o) => Lumen.nativeBookBack(1, JSON.stringify(o)), bm) === 2, 'two sound marks are added, the rest skipped');
  const nb = await p.evaluate((n) => { const it = Lumen.app.annots.items.slice(n); return { n: it.length, hl: it.find((a) => a.type === 'hl'), ul: it.find((a) => a.type === 'ul') }; }, before);
  assert(nb.n === 2 && nb.hl.page === 1 && nb.hl.rects.length === 2 && nb.hl.text === 'dalga-parçacık ikiliği' && nb.ul.color === 'blue', 'stored as the web reader stores its own ' + JSON.stringify(nb));
  assert(await p.evaluate((o) => Lumen.nativeShell.applyBookMarks(o), bm) === 0, 'the same list again adds nothing');
  await p.evaluate(() => Lumen.app.annots.undo()); assert(await p.evaluate((n) => Lumen.app.annots.items.length === n, before), 'one Undo takes them all back');
  // open PDFs in the native book: a switch in Settings; a PDF opened in book mode hands over to the native book
  assert(await p.evaluate(() => !document.getElementById('s-nbook-auto').classList.contains('hidden')), 'the switch is offered');
  await p.evaluate(() => { document.getElementById('s-nbook-auto').click(); });
  assert(await p.evaluate(() => localStorage.getItem('pagae.nbookAuto') === '1' && document.getElementById('s-nbook-auto').getAttribute('aria-checked') === 'true'), 'the switch is remembered');
  const auto = await p.evaluate(() => { const S = Lumen.nativeShell, src = { pdf: { nat: { h: { doc: 'D9' } } } }, rec = { type: 'pdf' }; return [S.autoOpen(src, rec, 'book'), S.autoOpen(src, rec, 'viewer'), S.autoOpen({ pdf: {} }, rec, 'book'), S.autoOpen(src, { type: 'epub' }, 'book')]; });
  assert(JSON.stringify(auto) === '[true,false,false,false]', 'only a PDF in book mode with the native engine hands over ' + JSON.stringify(auto));
  await p.evaluate(() => { document.getElementById('s-nbook-auto').click(); }); assert(await p.evaluate(() => localStorage.getItem('pagae.nbookAuto') === '0'), 'and switched off again');
  // native PDF tools: the book goes over in chunks (or as the engine's own document), with the reader's text boxes; new books come back
  await p.evaluate(() => { const st = window.__ns; st.chunks = []; st.closed = [];
    window.PagaePdf = { available: () => true, begin: () => 'T1', chunk: (id, b) => { st.chunks.push([id, b.length]); return id === 'T1'; }, end: (id, n) => JSON.stringify({ ok: id === 'T1', doc: 'TD', size: n }), abort: () => {}, close: (d) => { st.closed.push(d); } };
    window.LumenNative.nativeTools = (d, lang) => { st.tools = [JSON.parse(d), lang]; return true; };
    Lumen.app.annots.items.push({ id: 'tb1', type: 'text', page: 0, x: 0.1, y: 0.2, w: 0.4, txt: 'Çok önemli', size: 20 }); Lumen.nativeShell.wire(); });
  assert(await p.evaluate(() => !document.getElementById('pt-native').classList.contains('hidden')), 'the door appears in PDF tools');
  assert(await p.evaluate(() => Lumen.nativeShell.openTools('redact')) === true, 'native tools open');
  const td = await p.evaluate(() => ({ t: window.__ns.tools, ch: window.__ns.chunks.length }));
  assert(td.ch >= 1 && td.t[0].doc === 'TD' && td.t[0].tool === 'redact' && /Kuantum/.test(td.t[0].title) && td.t[0].marks.some((m) => m.k === 'text' && m.txt === 'Çok önemli') && typeof td.t[1] === 'string', 'the book, the tool and the marks go over ' + JSON.stringify(td).slice(0, 300));
  await p.evaluate(() => Lumen.nativeToolsBack()); assert(await p.evaluate(() => window.__ns.closed.join() === 'TD'), 'the temporary copy is let go');
  await p.evaluate(() => Lumen.nativeToolsBack()); assert(await p.evaluate(() => window.__ns.closed.length === 1), 'and only once');
  await p.evaluate(() => { Lumen.app.annots.items = Lumen.app.annots.items.filter((a) => a.id !== 'tb1'); });
  const nBooks = await p.evaluate(() => Lumen.app.db.all().then((l) => l.length));
  await p.evaluate(async (i) => { const full = await Lumen.app.db.get(Number(i) || i); const u = URL.createObjectURL(full.blob); await window.__lumenAdd(u, 'Kuantum (sayfa 1).pdf', false); }, String(id));
  const added = await p.evaluate(() => Lumen.app.db.all().then((l) => l.map((b) => b.title)));
  assert(added.length === nBooks + 1 && added.some((t) => /sayfa 1/.test(t)), 'a book made by the tools joins the library ' + JSON.stringify(added));
  // native scanner: the scan button opens it (with the saved signature); text recognition of a scanned book runs on the phone
  await p.evaluate(() => { const st = window.__ns; window.LumenNative.nativeScan = (d, lang) => { st.scan = [JSON.parse(d), lang]; return true; }; Lumen.kv.setItem('lumen.sig', 'data:image/png;base64,iVBORw0KGgo='); });
  await p.evaluate(() => { const b = document.getElementById('btn-scan'); if (b) b.click(); else Lumen.nativeShell.openScan(); });
  const sc = await p.evaluate(() => ({ s: window.__ns.scan, webOpen: !document.getElementById('sc-sheet').classList.contains('hidden') }));
  assert(sc.s && sc.s[0].sig === 'data:image/png;base64,iVBORw0KGgo=' && sc.s[0].ocrLang === 'tur+eng' && !sc.webOpen, 'the native scanner opens instead of the web one, with the signature ' + JSON.stringify(sc));
  await p.evaluate(() => { delete window.LumenNative.nativeScan; Lumen.kv.removeItem('lumen.sig'); });
  await p.evaluate(() => { document.getElementById('btn-scan') && document.getElementById('btn-scan').click(); });
  assert(await p.evaluate(() => !document.getElementById('sc-sheet').classList.contains('hidden')), 'without it the web scanner opens'); await p.evaluate(() => Lumen.scan.onBack());
  await p.evaluate(() => { const st = window.__ns; st.closed = []; st.ocr = null;
    window.LumenNative.ocrPages = (doc, pages, lang) => { st.ocr = [doc, JSON.parse(pages), lang]; setTimeout(() => { Lumen.nativeOcrPage('J1', 0, 'Birinci   sayfa\n\n\n\nmetni'); Lumen.nativeOcrPage('J1', -1, 'kötü'); Lumen.nativeOcrPage('nope', 1, 'başka iş'); Lumen.nativeOcrDone('J1', 1, ''); }, 30); return 'J1'; };
    window.LumenNative.ocrStop = (id) => { st.stopped = id; }; });
  const got = await p.evaluate(async () => { const pages = {}; const n = await Lumen.nativeShell.ocrNative([0, 1], 'tur', null, (i, t) => { pages[i] = t; }); return { n, pages, call: window.__ns.ocr, closed: window.__ns.closed }; });
  assert(got.n === 1 && got.pages[0] === 'Birinci   sayfa\n\n\n\nmetni' && !(1 in got.pages) && got.call[0] === 'TD' && JSON.stringify(got.call[1]) === '[0,1]' && got.call[2] === 'tur' && got.closed.join() === 'TD', 'pages come back for the right job only; the copy is let go ' + JSON.stringify(got));
  await p.evaluate(() => { window.LumenNative.ocrPages = () => 'J2'; });
  const stopped = await p.evaluate(async () => { const c = new AbortController(); let begun; const on = new Promise((r) => { begun = r; }); window.LumenNative.ocrPages = () => { setTimeout(begun, 0); return 'J2'; }; const pr = Lumen.nativeShell.ocrNative([0], 'eng', c.signal, () => {}); await on; c.abort(); setTimeout(() => Lumen.nativeOcrDone('J2', 0, ''), 10); return [await pr, window.__ns.stopped]; });
  assert(stopped[0] === 0 && stopped[1] === 'J2', 'Stop reaches the phone ' + JSON.stringify(stopped));
  const early = await p.evaluate(async () => { let started = 0; window.LumenNative.ocrPages = () => { started++; setTimeout(() => Lumen.nativeOcrDone('J3', 1, ''), 10); return 'J3'; }; const c = new AbortController(), pr = Lumen.nativeShell.ocrNative([0], 'eng', c.signal, () => {}); c.abort(); return [await pr, started]; });
  assert(early[0] === 0 && early[1] === 0, 'Stop tapped while the book is handed over: nothing is started ' + JSON.stringify(early));
  await p.evaluate(() => { delete window.LumenNative.ocrPages; delete window.LumenNative.ocrStop; });
  // native reading mode: the reading-mode button opens it with settings, position, recognised text; what it hands back lands (settings checked)
  await p.evaluate((i) => { const st = window.__ns; st.closed = []; window.LumenNative.nativeReading = (d, lang) => { st.read = [JSON.parse(d), lang]; return true; };
    Lumen.app.store.set('rf.cfg', { size: 22, theme: 'dark' }); Lumen.app.store.set('rf.pos.' + i, { i: 3, n: 9 }); Lumen.kv.setItem('lumen.ocr.' + i, JSON.stringify({ v: 1, pages: { 0: 'tanınan metin' } })); }, String(id));
  assert(await p.evaluate(() => Lumen.nativeShell.openReading()) === true, 'native reading mode opens');
  const rd = await p.evaluate(() => window.__ns.read);
  assert(rd[0].doc === 'TD' && rd[0].book === String(id) && rd[0].cfg.size === 22 && rd[0].pos.i === 3 && rd[0].ocr['0'] === 'tanınan metin' && rd[0].efai && typeof rd[0].efai.installId === 'string' && !/gsk_/.test(JSON.stringify(rd[0])) && rd[0].focus.focusMin > 0, 'settings, position, recognised text go over; no key ' + JSON.stringify(rd[0]).slice(0, 300));
  const rb = await p.evaluate((i) => { const before = (Lumen.focus.data().days || {}); const n = Lumen.nativeReadingBack(JSON.stringify({ book: String(i), cfg: { size: 25, theme: 'black', font: 'evil', lh: 99, voice: 'v1', follow: false }, pos: { i: 5, n: 9 }, page: 1, sec: 30, pg: { 1: 20, 0: 10, x: 5 }, tr: { to: 'de', model: 'openai/gpt-oss-120b' } }));
    return { n, cfg: Lumen.app.store.get('rf.cfg', {}), pos: Lumen.app.store.get('rf.pos.' + i, null), tr: JSON.parse(localStorage.getItem('lumen.tr.cfg') || '{}'), closed: window.__ns.closed }; }, String(id));
  assert(rb.n >= 3 && rb.cfg.size === 25 && rb.cfg.theme === 'black' && rb.cfg.font !== 'evil' && rb.cfg.lh !== 99 && rb.cfg.follow === false && rb.pos.i === 5 && rb.tr.to === 'de' && rb.tr.model.endsWith('120b') && rb.closed.join() === 'TD', 'valid settings land, bad ones are dropped ' + JSON.stringify(rb));
  assert(await p.evaluate(() => Lumen.nativeReadingBack(JSON.stringify({ book: 'other', cfg: { size: 30 } }))) === 0, 'another book\'s result is ignored');
  assert(await p.evaluate(() => Lumen.nativeReadingBack('nonsense')) === 0, 'nonsense is ignored');
  await p.evaluate((i) => { delete window.LumenNative.nativeReading; Lumen.app.store.set('rf.cfg', {}); Lumen.kv.removeItem('lumen.ocr.' + i); }, String(id));
  // native viewer: the book's marks go over (hidden ones stay behind); marks made or changed there are checked and land as one undo step
  await p.evaluate(() => { const st = window.__ns; st.closed = []; window.LumenNative.nativeViewer = (d) => { st.view = JSON.parse(d); return true; };
    const an = Lumen.app.annots; an.items = an.items.filter((a) => !/^vt/.test(a.id)); an.undoS = []; an.redoS = [];
    an.items.push({ id: 'vt1', page: 0, type: 'hl', color: 'yellow', rects: [[0.1, 0.1, 0.2, 0.02]], text: 'eski' }, { id: 'vt2', page: 0, type: 'note', x: 0.5, y: 0.5, color: 'green', text: 'eski not' }, { id: 'vt3', page: 0, type: 'ink', tool: 'pen', w: 0.003, color: 'black', pts: [[0.1, 0.1], [0.2, 0.2]], _hide: true }); });
  assert(await p.evaluate(() => Lumen.nativeShell.openViewer()) === true, 'the native viewer opens');
  const vw = await p.evaluate(() => window.__ns.view);
  assert(vw.doc === 'TD' && typeof vw.page === 'number' && vw.items.some((a) => a.id === 'vt1') && vw.items.some((a) => a.id === 'vt2') && !vw.items.some((a) => a.id === 'vt3'), 'the marks go over, hidden ones stay behind ' + JSON.stringify(vw).slice(0, 300));
  const vb = await p.evaluate(() => { const an = Lumen.app.annots, n0 = an.items.length, u0 = an.undoS.length;
    const n = Lumen.nativeViewerBack(JSON.stringify({ page: 0, ops: [
      { do: 'add', page: 0, type: 'ink', tool: 'hi', w: 0.01, color: 'yellow', op: 0.5, dash: false, pts: [[0.1, 0.2], [0.3, 0.4], [2, 2]] },
      { do: 'add', page: 0, type: 'shape', shape: 'arrow', a: [0.1, 0.1], b: [0.5, 0.5], w: 0.004, color: 'red', op: 1 },
      { do: 'add', page: 0, type: 'shape', shape: 'tpl:star', a: [0.2, 0.2], b: [0.4, 0.3], w: 0.004, color: 'blue', op: 1 }, { do: 'add', page: 0, type: 'shape', shape: 'tpl:evil', a: [0.2, 0.2], b: [0.4, 0.3], w: 0.004, color: 'blue' },
      { do: 'add', page: 0, type: 'img', x: 0.3, y: 0.3, w: 0.4, asp: 0.5, src: 'data:image/png;base64,iVBORw0KGgo=' }, { do: 'add', page: 0, type: 'img', x: 0.3, y: 0.3, w: 0.4, asp: 0.5, src: 'javascript:alert(1)' },
      { do: 'add', page: 0, type: 'text', x: 0.2, y: 0.3, w: 0.38, txt: 'Merhaba', size: 22, color: '#111111', font: 'evil', onclick: 'x' },
      { do: 'add', page: 0, type: 'ul', color: 'purple', rects: [[0.1, 0.1, 0.1, 0.1]] },
      { do: 'add', page: 999, type: 'note', x: 0.1, y: 0.1, color: 'red', text: 'yok' },
      { do: 'add', page: 0, type: 'script', x: 0 }, { do: 'add', page: 0, type: 'ink', tool: 'pen', w: 9, color: 'black', pts: [[0.1, 0.1]] },
      { do: 'upd', id: 'vt2', patch: { text: 'yeni not', color: 'blue', x: 0.6, y: 0.7, evil: 1 } }, { do: 'upd', id: 'vt2', patch: { color: 'violet' } },
      { do: 'del', id: 'vt1' }, { do: 'del', id: 'missing' }, { op: 'del', id: 'vt2' } ] }));
    const f = (fn) => an.items.find(fn);
    return { n, grew: an.items.length - n0, steps: an.undoS.length - u0, ink: f((a) => a.type === 'ink' && a.tool === 'hi'), sh: f((a) => a.type === 'shape' && a.shape === 'arrow'), star: !!f((a) => a.shape === 'tpl:star'), img: !!f((a) => a.type === 'img' && a.src.startsWith('data:image/png')), tx: f((a) => a.type === 'text' && a.txt === 'Merhaba'), note: f((a) => a.id === 'vt2'), hl: an.items.some((a) => a.id === 'vt1'), bad: an.items.some((a) => a.color === 'purple' || a.type === 'script' || a.page === 999 || a.w === 9), closed: window.__ns.closed }; });
  assert(vb.n >= 7 && vb.grew === 4 && vb.star && vb.img && vb.steps === 1 && !vb.hl && !vb.bad && vb.closed.join() === 'TD', 'good changes land as one undo step, bad ones are dropped ' + JSON.stringify(vb).slice(0, 400));
  assert(vb.ink.pts.length === 2 && vb.ink.op === 0.5 && vb.sh.b[0] === 0.5 && vb.tx.font === 'sans' && !('onclick' in vb.tx) && vb.note.text === 'yeni not' && vb.note.color === 'blue' && vb.note.x === 0.6 && !('evil' in vb.note), 'each mark is rebuilt from known fields only ' + JSON.stringify(vb).slice(0, 500));
  const vu = await p.evaluate(() => { const an = Lumen.app.annots; an.undo(); return { hl: an.items.some((a) => a.id === 'vt1'), note: an.items.find((a) => a.id === 'vt2').text, ink: an.items.some((a) => a.type === 'ink' && a.tool === 'hi') }; });
  assert(vu.hl && vu.note === 'eski not' && !vu.ink, 'one Undo takes the whole visit back ' + JSON.stringify(vu));
  assert(await p.evaluate(() => Lumen.nativeViewerBack('nonsense')) === 0 && await p.evaluate(() => Lumen.nativeViewerBack(JSON.stringify({ page: -4 }))) === 0, 'nonsense and bad pages are ignored');
  await p.evaluate(() => { delete window.LumenNative.nativeViewer; const an = Lumen.app.annots; an.items = an.items.filter((a) => !/^vt/.test(a.id) && !['Merhaba'].includes(a.txt) && !(a.type === 'ink' && a.tool === 'hi') && !(a.type === 'shape' && (a.shape === 'arrow' || a.shape === 'tpl:star')) && a.type !== 'img'); });
  // native compare and concept map: the right books go over; edits come back checked and stored for this book; a picked idea is searched
  await p.evaluate(() => { const st = window.__ns; st.closed = []; window.LumenNative.nativeInsight = (d, lang) => { st.ins = [JSON.parse(d), lang]; return true; }; });
  const otherId = await p.evaluate(async () => { const all = await Lumen.app.db.all(); const o = all.find((b) => b.id !== Lumen.app.current.id && b.type === 'pdf' && !b.deleted); return o ? o.id : null; });
  if (otherId != null) {
    assert(await p.evaluate((o) => Lumen.nativeShell.openCompare(o), otherId) === true, 'native compare opens');
    const ci = await p.evaluate(() => window.__ns.ins[0]);
    assert(ci.mode === 'compare' && ci.a.doc === 'TD' && ci.b.doc && ci.b.title, 'both books go over ' + JSON.stringify(ci));
    await p.evaluate(() => Lumen.nativeInsightBack(JSON.stringify({ mode: 'compare' }))); assert(await p.evaluate(() => window.__ns.closed.length >= 1), 'the copies are let go');
  }
  await p.evaluate(() => localStorage.setItem('lumen.cmap.' + Lumen.app.current.id, JSON.stringify({ add: [{ id: 'm:old', label: 'Eski', x: 1, y: 2 }], links: [], unlink: [], del: [], ren: {}, pos: {} })));
  assert(await p.evaluate(() => Lumen.nativeShell.openMap()) === true, 'native concept map opens');
  const mi = await p.evaluate(() => window.__ns.ins[0]); assert(mi.mode === 'cmap' && mi.a.doc === 'TD' && mi.ov.add[0].id === 'm:old', 'the stored edits go over ' + JSON.stringify(mi));
  const mb = await p.evaluate(() => { window.__found = null; const s0 = Lumen.app.search; const prev = s0 && s0.run; if (s0) s0.run = (q) => { window.__found = q; }; 
    const n = Lumen.nativeInsightBack(JSON.stringify({ mode: 'cmap', find: 'Dalga', ov: { add: [{ id: 'm:1', label: 'Yeni fikir', x: 500, y: 700 }, { id: 'bad id', label: 'x', x: 1, y: 1 }, { id: 'm:2', label: '', x: 1, y: 1 }], links: [['m:1', 'k:dalga'], ['m:1', '<script>']], unlink: ['k:a|k:b', 'zz'], del: ['k:kuant'], ren: { 'k:dalga': 'Dalga fonksiyonu uzun bir ad olsun burada', 'x': 'y' }, pos: { 'k:dalga': [300.4, 9999], 'k:z': ['a', 1] }, evil: 1 } }));
    if (s0) s0.run = prev; return { n, ov: JSON.parse(localStorage.getItem('lumen.cmap.' + Lumen.app.current.id)), found: window.__found }; });
  assert(mb.n === 2 && mb.found === 'Dalga' && mb.ov.add.length === 1 && mb.ov.add[0].label === 'Yeni fikir' && mb.ov.links.length === 1 && mb.ov.unlink.join() === 'k:a|k:b' && mb.ov.del.join() === 'k:kuant' && mb.ov.ren['k:dalga'].length === 28 && !('x' in mb.ov.ren) && mb.ov.pos['k:dalga'][0] === 300 && mb.ov.pos['k:dalga'][1] === 1400 && !('k:z' in mb.ov.pos) && !('evil' in mb.ov), 'map edits are checked and kept; the idea is searched ' + JSON.stringify(mb));
  assert(await p.evaluate(() => Lumen.nativeInsightBack(JSON.stringify({ mode: 'cmap', find: 'x' }))) === 0, 'a result nobody asked for is ignored');
  await p.evaluate(() => { delete window.LumenNative.nativeInsight; localStorage.removeItem('lumen.cmap.' + Lumen.app.current.id); });
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
