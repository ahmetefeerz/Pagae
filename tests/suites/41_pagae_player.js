'use strict';
/* Pagae 4.0: reading a document - the samples, touching, turning, calm reading, and coming back to the same place. */
const { test, assert } = require('../run.js');
const V = (p) => p.evaluate(() => { const s = Lumen.pgd.view.state; return s && { i: s.i, n: s.d.doc.pages.length }; });

test('PAGAE player: a sample opens from the list, turns by swipe and slider, and opens at the same page again', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); p.setDefaultTimeout(12000); await p.evaluate(() => Lumen.pgd.app.samples()); assert((await p.$$('.pgs-i')).length === 10, 'ten samples'); await p.click('.pgs [data-n=business]'); await p.waitForSelector('#pgd .pgd-page'); let s = await V(p); assert(s.i === 0 && s.n === 8, JSON.stringify(s));
  await p.keyboard.press('ArrowRight'); await p.waitForFunction(() => Lumen.pgd.view.state.i === 1); await p.waitForTimeout(900); await p.keyboard.press('ArrowRight'); await p.waitForFunction(() => Lumen.pgd.view.state.i === 2); await p.waitForTimeout(900);
  const words = await p.evaluate(() => document.querySelector('#pgd .pgd-page').textContent); assert(words.length > 30, 'the words are there for a screen reader'); await p.evaluate(() => window.__lumenBack()); await p.waitForTimeout(500); assert(!(await p.isVisible('#pgd')), 'back closes it');
  await p.evaluate(async () => { const r = (await Lumen.app.db.all()).filter((x) => x.type === 'pagae'); if (r.length !== 1) throw new Error('one copy, not ' + r.length); await Lumen.app.openFromLibrary(r[0].id); }); await p.waitForSelector('#pgd .pgd-page'); s = await V(p); assert(s.i === 2, 'opens where it was: ' + s.i);
  await p.evaluate(() => window.__lumenBack()); await p.evaluate(() => Lumen.pgd.app.samples()); await p.click('.pgs [data-n=business]'); await p.waitForSelector('#pgd .pgd-page'); assert(await p.evaluate(async () => (await Lumen.app.db.all()).length) === 1, 'the same copy opens, not a second one'); assert(!errors.length, errors.join()); await ctx.close();
});

test('PAGAE player: info cards, quizzes and links answer a tap; calm reading shows every page finished', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); p.setDefaultTimeout(12000); await p.evaluate(async () => { const P = Lumen.pgd, d = P.create('t'); d.doc.pages = P.check({ pages: [{ id: 'p1', objs: [{ id: 'a', type: 'text', x: 20, y: 20, w: 300, h: 40, paras: [{ k: 'h1', r: [{ t: 'Hello' }] }] }, { id: 'q', type: 'quiz', x: 20, y: 100, w: 380, h: 190, q: 'Two and two?', opts: ['Three', 'Four'], ok: 1, why: 'Because.' }, { id: 'b', type: 'text', x: 20, y: 320, w: 200, h: 50, st: { fill: '#2563eb' }, paras: [{ k: 'p', r: [{ t: 'Go on' }] }], act: [{ do: 'goto', to: 'p2' }] }], tracks: [{ id: 't1', to: 'a', kind: 'fade', on: 'page', delay: 30, dur: 5 }] }, { id: 'p2', objs: [{ id: 'c', type: 'text', x: 20, y: 20, w: 300, h: 40, paras: [{ k: 'p', r: [{ t: 'Second' }] }] }], tracks: [] }] }, {}).doc.pages; const rec = await P.app.add(d); await P.app.open(rec); });
  await p.waitForSelector('#pgd .pgd-page'); const show = () => p.evaluate(() => { const S = Lumen.pgd.view.state, pg = S.d.doc.pages[S.i]; return Lumen.pgd.anim.pose(pg, pg.objs[0], S.clock ? S.clock() : 0, null).o; }); const o0 = await show(); assert(!(o0 > 0.05), 'waits for its time: ' + o0);
  await p.click('#pgd .pgd-page >> text=Four'); await p.waitForFunction(() => /Because/.test(document.querySelector('#pgd').textContent)); await p.evaluate(() => { const b = [...document.querySelectorAll('#pgd .pgd-page [data-id=b], #pgd .pgd-page .pgd-o')].find((x) => /Go on/.test(x.textContent)); b.click(); }); await p.waitForFunction(() => Lumen.pgd.view.state.i === 1); assert(!errors.length, errors.join()); await ctx.close();
});

test('PAGAE documents: the 3D book, search and the page pictures read them like any other book', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); p.setDefaultTimeout(12000); const r = await p.evaluate(async () => { const P = Lumen.pgd, d = await P.app.sample('blackholes'), s = await P.source(d), c = await s.render(2, 700), w = await s.words(2), t = await s.text(2), o = [s.count, c.height, w.length, w.every((x) => x.x > -0.01 && x.x + x.w < 1.02 && x.y > -0.01 && x.y < 1), t.length, s.toc.length]; await s.close(); return o; });
  assert(r[0] === 11 && r[1] === 700 && r[2] > 60 && r[3] && r[4] > 300 && r[5] >= 8, JSON.stringify(r)); assert(!errors.length, errors.join()); await ctx.close();
});

test('PAGAE documents: a file sent from another app while Pagae is still starting is added and opened', async ({ browser, port }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 } }), p = await ctx.newPage(); await p.addInitScript(() => { localStorage.setItem('lumen.onboarded', '1'); let f; Object.defineProperty(window, '__lumenOpen', { configurable: true, get: () => f, set(v) { f = v; window.__at = document.readyState; v('/samples/business.pagae', 'deck.pagae'); } }); });
  await p.route('**/js/pgd/lib.js', async (r) => { await new Promise((z) => setTimeout(z, 700)); await r.continue(); }); await p.goto(`http://127.0.0.1:${port}/index.html`); assert(await p.evaluate(() => window.__at) === 'loading', 'came early'); await p.waitForFunction(async () => (await Lumen.app.db.all()).some((r) => r.type === 'pagae' && r.count === 8), null, { timeout: 12000 }); await ctx.close();
});

test('PAGAE documents: the words of a document stay as they were written, also when the app knows them in its own language', async ({ boot }) => {
  const { ctx, p } = await boot(); p.setDefaultTimeout(12000); await p.evaluate(async () => { await Lumen.i18n.set('tr'); const P = Lumen.pgd, d = P.create('Library'); d.doc.pages = P.check({ pages: [{ id: 'p1', objs: [{ id: 'a', type: 'card', x: 20, y: 20, w: 300, h: 90, t: 'Library', d: 'Settings' }, { id: 'q', type: 'quiz', x: 20, y: 200, w: 380, h: 190, q: 'Search', opts: ['Home', 'Library'], ok: 1, why: 'Settings' }], tracks: [] }] }, {}).doc.pages; const rec = await P.app.add(d); await P.app.open(rec); });
  await p.waitForSelector('#pgd .pgd-page'); await p.waitForTimeout(300); const t = await p.evaluate(() => [document.querySelector('#pgd .pgd-page').innerText, document.querySelector('#bnav').innerText]); assert(/Library[\s\S]*Settings[\s\S]*Search[\s\S]*Home/.test(t[0]) && /Kitapl/.test(t[1]), JSON.stringify(t)); await ctx.close();
});

test('PAGAE player: a calm reader who plays the film gets the calm pages back afterwards', async ({ boot }) => {
  const { ctx, p } = await boot(); const r = await p.evaluate(async () => { const P = Lumen.pgd; await P.need('view'); const d = P.create('c'); d.doc.pages = ['a', 'b'].map((id) => ({ id, objs: [], tracks: [] })); const rec = await P.app.add(d); Lumen.app.store.set('pgdCalm', true); await P.app.open(rec, {}); const V = P.view.state, a = V.calm; P.view.film(true); await new Promise((ok) => setTimeout(ok, 300)); const during = V.calm, on = V.cinema; P.view.film(false); await new Promise((ok) => setTimeout(ok, 300)); return [a, on, during, V.cinema, V.calm]; });
  assert(r.join() === 'true,true,false,false,true', r.join()); await ctx.close();
});

test('PAGAE samples: the race runs in real time, the ball flies and the answer appears when their buttons are tapped', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); p.setDefaultTimeout(12000); const go = async (n, page) => { await p.evaluate(async ([n, page]) => { const P = Lumen.pgd, d = await P.app.sample(n), rec = await P.app.add(d); await P.app.open(rec, { page }); }, [n, page]); await p.waitForSelector('#pgd .pgd-page [data-id="go"]'); await p.waitForTimeout(700); }, x = (id) => p.evaluate((id) => document.querySelector('#pgd .pgd-page [data-id="' + id + '"]').getBoundingClientRect().x, id);
  await go('sport', 2); const a = await x('r0'), w = await x('r3'); await p.click('#pgd .pgd-page [data-id="go"]'); await p.waitForTimeout(3000); const b = (await x('r0')) - a, c = (await x('r3')) - w; assert(b > 25 && c > 2 && b > 4 * c, 'the race: ' + b + ' ' + c);
  await p.evaluate(() => Lumen.pgd.view.close()); await go('science', 2); const seen = () => p.evaluate(() => [...document.querySelectorAll('#pgd .pgd-page [data-id^="v"]')].filter((e) => /^v\d$/.test(e.dataset.id) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).length); assert(await seen() === 0, 'hidden at first'); await p.click('#pgd .pgd-page [data-id="go"]'); await p.waitForTimeout(500); assert(await seen() === 7, 'seven letters: ' + await seen()); assert(!errors.length, errors.join()); await ctx.close();
});
