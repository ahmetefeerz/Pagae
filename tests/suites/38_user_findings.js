'use strict';
/* Pagae 3.1: what a first-time user ran into, one test for each finding (U-02 .. U-15). */
const { test, assert } = require('../run'), E = require('../epub_cases.js'), JSZip = require('../../web/vendor/jszip.min.js');
const cbz = async (sizes, extra) => { const z = new JSZip(); sizes.forEach(([w, h], n) => z.file(`c/${n + 1}.png`, E.page(E.COLORS[n % 4], w, h))); for (const [k, v] of Object.entries(extra || {})) z.file(k, v); return z.generateAsync({ type: 'nodebuffer', compression: 'STORE' }); };
const add = (p, buf, name, o) => p.evaluate(async ([b, n, x]) => Lumen.app.importBlob(new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))]), n, x || {}), [buf.toString('base64'), name, o]);
const book = (p, n) => p.waitForFunction((k) => { const r = Lumen.app.mode === 'book' && Lumen.app.reader; return !!(r && r.src && r.pages === k && !r.cv && !r.busy && !r.queue.length); }, n, { timeout: 25000 });

test('3D book: a point of the page is found where the bent paper is really drawn', async ({ boot }) => {
  const { ctx, p, open } = await boot({ mode: 'book' }); await open('pages40.pdf'); await p.setViewportSize({ width: 900, height: 620 }); await book(p, 40);
  const r = await p.evaluate(async () => {
    const R = Lumen.app.reader, gl = R.engine.gl, spots = [[0.12, 0.2], [0.3, 0.5], [0.55, 0.1], [0.8, 0.85], [0.9, 0.45]], out = []; R.goTo(20); const old = R.decorate;
    for (const [u, v] of spots) for (const slot of [0, 1]) {
      R.decorate = (i, c) => { if (i !== R.cur + slot) return; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#f0f'; g.fillRect(u * c.width - 6, v * c.height - 6, 12, 12); };
      R.rerender(); await new Promise((d) => { const t = setInterval(() => { if (!R.busy && !R.queue.length && !R.held.length) { clearInterval(t); d(); } }, 30); }); R.frame();
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); const xs = [], ys = [], mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];   // the middle one, so a stray pixel of the ribbon does not count
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; if (px[o] > 120 && px[o + 2] > 110 && px[o + 1] < 90) { xs.push(x + 0.5); ys.push(H - y - 0.5); } } const n = xs.length, X = n ? mid(xs) : 0, Y = n ? mid(ys) : 0;
      const rect = R.layout().rects[slot], at = R._onGlass(rect, u, v), flat = R.engine.camera.project(rect[0] + u * rect[2], rect[1] + v * rect[3]), back = R._onPaper(at[0], at[1], rect);
      out.push({ n, off: n > 60 ? Math.hypot(X - at[0], Y - at[1]) : 99, flat: Math.hypot(X - flat[0], Y - flat[1]), back: Math.hypot(back[0] - u, back[1] - v), hit: (R._pageHit(at[0], at[1], 0) || {}).i === R.cur + slot });
    }
    R.decorate = old; return out;
  });
  const worst = Math.max(...r.map((x) => x.off)); assert(worst < 1.6, 'at most a pixel and a half off: ' + JSON.stringify(r)); assert(Math.max(...r.map((x) => x.flat)) > worst + 2, 'taken as flat it was further off'); assert(r.every((x) => x.back < 0.004 && x.hit), 'and back again ' + JSON.stringify(r)); await ctx.close();
});

test('Selecting text: a word box starts at the first letter of the word', async ({ boot }) => {
  const { ctx, p, open } = await boot({ mode: 'viewer' }); await open('pages40.pdf'); const r = await p.evaluate(async () => {
    const s = Lumen.app.viewer.src, out = []; let n = 0, bad = 0;
    for (let i = 0; i < Math.min(3, s.count); i++) {
      const w = await s.words(i), c = await s.render(i, 2400), g = c.getContext('2d', { willReadFrequently: true });
      for (const b of w) {   // the start of ink nearest to the start of the box: a letter begins within a tenth of the line height after it
        const h = b.h * c.height, W = Math.round(2 * h), H = Math.round(h * 0.95), x = b.x * c.width; if (h < 12 || x < h) continue; const d = g.getImageData(Math.round(x - h), Math.round(b.y * c.height), W, H).data, ink = [];
        for (let q = 0; q < W; q++) { let k = 0; for (let y = 0; y < H; y++) { const z = (y * W + q) * 4; if (d[z] + d[z + 1] + d[z + 2] < 330) k++; } ink.push(k); }
        let at = 9; for (let q = 1; q < W; q++) if (ink[q] && !ink[q - 1]) { const e = (q - W / 2) / h; if (Math.abs(e - 0.06) < Math.abs(at - 0.06)) at = e; } n++; if (at < -0.05 || at > 0.17) { bad++; out.push(b.t + ' ' + at.toFixed(2)); }
      }
    } return { n, bad, out: out.slice(0, 20) };
  });
  assert(r.n > 30 && r.bad / r.n < 0.02, JSON.stringify(r)); await ctx.close();
});

test('Efai in a book: a ready task is answered in the language of the app, a typed question in its own', async ({ boot }) => {
  const { ctx, p, open } = await boot({ mode: 'viewer' }); await open('biology.pdf'); await p.evaluate(() => { window.__q = []; const c = Lumen.app.efaiCfg; Lumen.app.efaiCfg = () => Object.assign({}, c(), { mode: 'groq', groqKey: 'x', lang: 'auto' }); Lumen.Efai.groqChat = async (o) => { window.__q.push(o.messages[o.messages.length - 1].content); return 'Tamam.'; }; Lumen.app.chat.open(); });
  await p.waitForSelector('#ch-quick button[data-a]'); await p.locator('#ch-quick button').first().click(); await p.waitForFunction(() => window.__q.length === 1); await p.waitForTimeout(300);
  await p.fill('#ch-in', 'What is the main idea of this page and why is it important?'); await p.press('#ch-in', 'Enter'); await p.waitForFunction(() => window.__q.length === 2);
  const q = await p.evaluate(() => window.__q.map((x) => x.slice(-60))); assert(/Turkish/.test(q[0]), 'ready task: ' + q[0]); assert(/Answer in English/.test(q[1]), 'typed question: ' + q[1]); await ctx.close();
});

test('Night paper: comic pages and pictures are dimmed, never turned into negatives', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await p.evaluate(() => { Lumen.app.store.set('pdfMode', 'book'); Lumen.paper.set({ paper: 'night' }); });
  const r = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 100; c.height = 100; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#ffd000'; g.fillRect(50, 0, 50, 100); Lumen.paper.processBook(c, [[0.5, 0, 1, 1]]); return [...g.getImageData(20, 50, 1, 1).data.slice(0, 3), ...g.getImageData(75, 50, 1, 1).data.slice(0, 3)]; });
  assert(r[0] < 40 && r[1] < 40, 'the paper is dark ' + r); assert(r[3] > 200 && r[4] > 160 && r[5] < 30, 'the picture keeps its colours ' + r);
  await add(p, await cbz([[300, 450], [300, 450], [300, 450], [300, 450]]), 'a.cbz'); await p.waitForFunction(() => Lumen.app.mode === 'comic'); const ph = await p.evaluate(async () => [await Lumen.paper.photos(Lumen.app.reader.src, 1), await Lumen.pagePhotos({ type: 'epub', photos: () => [[0, 0, 0.5, 0.5]] }, 0)]); assert(ph[0].length === 1 && ph[0][0].join() === '0,0,1,1' && ph[1].length === 1, JSON.stringify(ph));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('3D book: a book read from right to left opens from the other side, goes on to the left and keeps its page numbers', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await p.evaluate(() => { Lumen.app.store.set('pdfMode', 'book'); }); await add(p, await cbz(Array.from({ length: 5 }, () => [300, 450]), { 'ComicInfo.xml': '<ComicInfo><Manga>YesAndRightToLeft</Manga></ComicInfo>' }), 'm.cbz'); await p.waitForFunction(() => Lumen.app.mode === 'comic');
  await p.evaluate(() => document.getElementById('o-book3d').click()); await book(p, 5); const st = () => p.evaluate(() => { const r = Lumen.app.reader; return { pg: r.pageNumber, seen: r.visiblePages(), label: document.getElementById('scrub').value, read: r.readNow(), n: r.pages }; });
  const wait = () => p.waitForFunction(() => !Lumen.app.reader.curl.busy && !Lumen.app.reader.slot).then(() => p.waitForTimeout(350)); await p.evaluate(() => Lumen.app.reader.goTo(0)); let s = await st(); assert(s.pg === 1 && s.seen.join() === '0' && s.read === 1, 'first page on the right side of the last leaf ' + JSON.stringify(s));
  await p.touchscreen.tap(20, 300); await wait(); s = await st(); assert(s.pg === 2 && s.label === '2', 'the left side goes on ' + JSON.stringify(s)); await p.touchscreen.tap(20, 300); await wait(); s = await st(); assert(s.pg === 3, 'and turns the leaf ' + JSON.stringify(s)); await p.touchscreen.tap(340, 300); await wait(); s = await st(); assert(s.pg === 2, 'the right side goes back ' + JSON.stringify(s));
  await p.evaluate(() => Lumen.app.reader.go(true)); await wait(); s = await st(); assert(s.pg === 3, '“next” means the next page');
  await p.setViewportSize({ width: 800, height: 420 }); await p.waitForTimeout(400); s = await st(); assert(s.seen.join() === '2,3', 'a pair keeps its order ' + s.seen);
  const mark = await p.evaluate(() => { const r = Lumen.app.reader; r.setTool('pen', { width: 3, color: 'red' }); const a = r._onGlass(r.layout().rects[1], 0.4, 0.4), b = r._onGlass(r.layout().rects[1], 0.6, 0.45), d = r.dpr, bx = r.canvas.getBoundingClientRect(), ev = (t, q) => r.canvas.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: bx.left + q[0] / d, clientY: bx.top + q[1] / d })); ev('pointerdown', a); for (let k = 1; k < 6; k++) ev('pointermove', [a[0] + (b[0] - a[0]) * k / 5, a[1] + (b[1] - a[1]) * k / 5]); ev('pointerup', b); const m = r.annots.items[r.annots.items.length - 1]; r.setTool(null); return m && [m.page, m.pts[0], m.pts[m.pts.length - 1]]; });
  assert(mark && mark[0] === 2, 'a line drawn on the right page belongs to the earlier page ' + JSON.stringify(mark)); assert(Math.hypot(mark[1][0] - 0.4, mark[1][1] - 0.4) < 0.01 && Math.hypot(mark[2][0] - 0.6, mark[2][1] - 0.45) < 0.01, 'and lies under the finger ' + JSON.stringify(mark));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Office files can be edited from the shelf and from the reading bar', async ({ boot }) => {
  const { ctx, p } = await boot({ mode: 'viewer' }); const r = await p.evaluate(async () => {
    const N = Lumen.nativeShell, went = []; N.canStudio = () => true; N.canEditOffice = () => true; N.officeStudio = async (b) => { went.push('studio ' + b.title); return true; }; N.officeEdit = async (b) => { went.push('edit ' + b.title); return true; };
    const blob = new Blob([new Uint8Array(20)]); for (const [id, type] of [['x1', 'xlsx'], ['x2', 'pdf']]) await Lumen.app.db.put({ id, type, title: id, count: 1, size: 20, blob, added: 1, opened: 1 }); await Lumen.app.library.reload();
    const menu = async (id) => { Lumen.app.library.openMenu(id); return [...document.querySelectorAll('#ls-body [data-a]')].map((b) => b.dataset.a); }; const pdf = await menu('x2'), x = await menu('x1'); document.querySelector('#ls-body [data-a=ostudio]').click(); await new Promise((d) => setTimeout(d, 60));
    return { pdf, x, went, bar: document.querySelectorAll('.js-oedit').length };
  });
  assert(r.x.includes('ostudio') && r.x.includes('oedit') && !r.pdf.includes('ostudio'), JSON.stringify(r)); assert(r.went.join() === 'studio x1' && r.bar === 2, JSON.stringify(r)); await ctx.close();
});

test('Notes tab lists the books that have marks and opens them there; several files are added at once', async ({ boot }) => {
  const { ctx, p } = await boot({ mode: 'viewer' }); const fs = require('fs'), path = require('path'), F = (n) => ({ name: n, mimeType: 'application/pdf', buffer: fs.readFileSync(path.join(__dirname, '..', 'fixtures', n)) });
  await p.setInputFiles('#picker', [F('pages40.pdf'), F('links.pdf')]); for (let k = 0; k < 60 && await p.evaluate(async () => (await Lumen.app.db.all()).length) < 2; k++) await p.waitForTimeout(150); assert(await p.evaluate(() => !Lumen.app.current), 'two files go to the shelf, none is thrown open');
  await p.evaluate(async () => { const b = (await Lumen.app.db.all()).find((x) => x.count === 40); const a = new Lumen.Annots(b.id); a.add({ page: 3, type: 'note', color: 'yellow', x: 0.4, y: 0.4, text: 'mitokondri burada' }); a.add({ page: 4, type: 'hl', color: 'green', rects: [[0.1, 0.1, 0.2, 0.02]], text: 'enerji' }); Lumen.hub.setTab('notes'); });
  await p.waitForSelector('[data-nhb]'); const t = await p.locator('[data-nhb]').allInnerTexts(); assert(t.length === 1 && /2 işaret · 1 not/.test(t[0]), JSON.stringify(t)); await p.click('[data-nhb]'); await p.waitForSelector('#an-list .hl-item', { timeout: 15000 }); assert(await p.locator('#an-list .hl-item').count() === 2, 'both marks'); await ctx.close();
});

test('The question about the default PDF app never comes over a book; it waits for the second one, back on the shelf', async ({ boot }) => {
  const { ctx, p, open } = await boot({ mode: 'viewer' }); await p.evaluate(() => { localStorage.removeItem('lumen.defpdf'); }); const up = () => p.evaluate(() => !document.getElementById('def-sheet').classList.contains('hidden'));
  await open('links.pdf'); await p.waitForTimeout(2700); assert(!await up(), 'not over the first book'); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(1100); assert(!await up(), 'not after the first'); await open('biology.pdf'); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(1200); assert(await up(), 'after the second'); await ctx.close();
});
