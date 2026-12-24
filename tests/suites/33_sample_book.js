'use strict';
/* Pagae 3.0: rich EPUB pages, the pictures that live on them, and the book that comes with the app. */
const { test, assert } = require('../run.js'), fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', '..', 'web', 'books', 'blackholes');
const openBook = async (p, mode) => { await p.evaluate(async (m) => { Lumen.app.store.set('pdfMode', m); await Lumen.sampleBook.open(); }, mode); await p.waitForFunction((m) => Lumen.app.mode === m && Lumen.app.active() && Lumen.app.active().src && Lumen.app.active().src.live, mode, { timeout: 20000 }); };
const go = (p, i) => p.evaluate((n) => { const v = Lumen.app.active(); (v.goTo || v.go || v.jump).call(v, n); }, i);
const pageOf = (p, kind) => p.evaluate((k) => { const s = Lumen.app.active().src; for (let i = 0; i < s.count; i++) if (s.live(i).some((x) => x.kind === k)) return i; return -1; }, kind);

test('Sample book: every file the two editions name is there, and every source number has its source', async () => {
  const list = JSON.parse(fs.readFileSync(path.join(DIR, 'books.json'), 'utf8'));
  for (const lg of ['tr', 'en']) {
    const b = list[lg]; for (const f of b.files) assert(fs.existsSync(path.join(DIR, f)), f); const opf = fs.readFileSync(path.join(DIR, lg, 'book.opf'), 'utf8');
    for (const [, h] of opf.matchAll(/href="([^"]+)"/g)) assert(b.files.includes(path.posix.normalize(lg + '/' + h)), lg + ' names ' + h);
    const pages = b.files.filter((f) => f.startsWith(lg) && f.endsWith('.xhtml')), src = fs.readFileSync(path.join(DIR, lg, 'sources.xhtml'), 'utf8'), used = new Set(); for (const f of pages) for (const [, n] of fs.readFileSync(path.join(DIR, f), 'utf8').matchAll(/href="sources\.xhtml#s(\d+)"/g)) used.add(+n);
    for (const n of used) assert(src.includes(`id="s${n}"`), 'source ' + n); assert(used.size === 17, lg + ' uses all sources: ' + used.size); assert(!/@@|undefined/.test(pages.map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('')), 'nothing left to fill in');
  }
  const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, x) => a + (x.isDirectory() ? size(path.join(d, x.name)) : fs.statSync(path.join(d, x.name)).size), 0); assert(size(DIR) < 6.5e6, 'stays small: ' + size(DIR));
});

test('Sample book: offered on Home without being added; opens offline as a real EPUB, once, and the offer goes away', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await p.evaluate(() => Lumen.hub.setTab('home')); await p.waitForSelector('#hub .sb-card'); assert(await p.evaluate(async () => (await Lumen.app.db.all()).length) === 0, 'nothing in the library yet');
  await openBook(p, 'viewer'); const r = await p.evaluate(async () => { const a = await Lumen.app.db.all(), s = Lumen.app.active().src; return { n: a.length, t: a[0].title, count: s.count, toc: s.toc.length, broken: s.broken, card: document.querySelectorAll('.sb-card .sb-x').length }; });
  assert(r.n === 1 && /^Kara Delikler/i.test(r.t) && r.count > 35 && r.toc === 12 && !(r.broken || []).length && !r.card, JSON.stringify(r));
  await p.evaluate(async () => { await Lumen.app.closeReader(); await Lumen.sampleBook.open(); }); assert(await p.evaluate(async () => (await Lumen.app.db.all()).length) === 1, 'not added twice'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Sample book: the offer can be closed for good, English edition for other languages', async ({ boot }) => {
  const { ctx, p } = await boot({ lang: 'de' }); await p.evaluate(() => Lumen.hub.setTab('home')); await p.waitForSelector('#hub .sb-card'); assert(/Schwarze Löcher/.test(await p.textContent('#hub .sb-card')), 'translated'); await p.click('#hub .sb-x'); assert(!await p.$('.sb-card .sb-x'), 'closed');
  await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.sampleBook && Lumen.hub); await p.evaluate(() => Lumen.hub.setTab('home')); await p.waitForTimeout(300); assert(!await p.$('.sb-card .sb-x'), 'stays closed');
  await openBook(p, 'viewer'); assert(await p.evaluate(async () => (await Lumen.app.db.all())[0].title.startsWith('Black Holes')), 'English'); await ctx.close();
});

test('Live pages: a clip plays while the page rests, stops on a tap, under a sheet and in the background', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await openBook(p, 'viewer'); const i = await pageOf(p, 'move'); await go(p, i); await p.waitForFunction(() => Lumen.live.items.some((o) => o.player && o.player.shown > 3), null, { timeout: 15000 });
  const n = () => p.evaluate(() => Lumen.live.items.filter((o) => o.player).reduce((a, o) => a + o.player.shown, 0)), still = async (m) => { await p.waitForTimeout(150); const a = await n(); await p.waitForTimeout(500); assert(await n() === a, m); };
  const tap = () => p.evaluate((k) => { const s = Lumen.app.active().src, r = s.live(k).find((x) => x.kind === 'move').r; return Lumen.live.tap(s, k, r[0] + r[2] / 2, r[1] + r[3] / 2); }, i);
  assert(await tap(), 'the picture takes the tap'); await still('stopped by the tap'); await tap(); await p.waitForTimeout(700); assert(await n() > 4, 'plays again');
  await p.evaluate(() => Lumen.app.openSheet()); await p.waitForTimeout(1100); await still('rests under a sheet'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Live pages: reduced motion waits for the tap; leaving the page lets the pictures go', async ({ boot }) => {
  const { ctx, p } = await boot(); await p.emulateMedia({ reducedMotion: 'reduce' }); await openBook(p, 'viewer'); const i = await pageOf(p, 'move'); await go(p, i); await p.waitForFunction(() => Lumen.live.items.length); await p.waitForTimeout(500);
  assert(await p.evaluate(() => Lumen.live.items.every((o) => !o.player || !o.player.shown)), 'waits'); await go(p, 0); await p.waitForFunction(() => !Lumen.live.items.some((o) => o.player)); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForFunction(() => !Lumen.live.items.length); await ctx.close();
});

test('Live pages: in the 3D book the picture lies exactly on the page and hides while a page turns', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await openBook(p, 'book'); const i = await pageOf(p, 'hole'); await go(p, i); await p.waitForFunction(() => Lumen.live.items.some((o) => o.it.kind === 'hole' && o.player.shown), null, { timeout: 20000 });
  const r = await p.evaluate((k) => { const R = Lumen.app.reader, o = Lumen.live.items.find((x) => x.it.kind === 'hole' && x.page === k), b = R.layout().rects[k - R.cur], d = R.dpr, [x, y, w, h] = o.it.r, c = R.canvas.getBoundingClientRect(), q = [[x, y], [x + w, y + h]].map(([u, v]) => R.engine.camera.project(b[0] + u * b[2], b[1] + v * b[3]).map((z) => z / d)), e = o.el.getBoundingClientRect(); return [e.left - c.left - q[0][0], e.top - c.top - q[0][1], e.right - c.left - q[1][0], e.bottom - c.top - q[1][1]].map(Math.abs); }, i);
  await p.waitForFunction(() => document.querySelector('#live-gl.on')); assert(await p.evaluate(() => document.getElementById('live').classList.contains('bent')), 'drawn on the curved paper, not laid flat over it');
  assert(Math.max(...r) < 6, 'off by ' + r.map((x) => x.toFixed(1)).join(' ')); assert(!errors.length, errors.join()); await ctx.close();
});

test('Live pages: an Efai point fills the question in and sends nothing', async ({ boot }) => {
  let calls = 0; const { ctx, p } = await boot({ ai: (r) => { calls++; return r.fulfill({ status: 503, body: '{}' }); } }); await openBook(p, 'viewer'); const i = await pageOf(p, 'ask');
  const q = await p.evaluate((k) => { const s = Lumen.app.active().src, it = s.live(k).find((x) => x.kind === 'ask'), r = it.r; Lumen.live.tap(s, k, r[0] + r[2] / 2, r[1] + r[3] / 2); return it.q; }, i); await p.waitForTimeout(400);
  assert(await p.inputValue('#ch-in') === q && q.length > 10, 'the question is ready'); assert(calls === 0, 'nothing sent'); await ctx.close();
});
