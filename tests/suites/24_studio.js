/* Pagae 2.2 Book Studio: automatic covers keep the original, analysis, every style draws, assistant changes only what it names,
 * pictures, history, undo/redo, restore original, 3D boards, fallback when generation fails. */
const { test, assert } = require('../run');

const PDF = 'Kuantum Fiziğine Giriş.pdf', TXT = 'biology.pdf';   // the first starts with a cover, the second with a page of text

test('Studio: a book without a cover gets a Pagae design, a book with one keeps it; the original can be shown again', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'en' }); await open(PDF); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(600);
  const own = await p.evaluate(async () => { const b = (await Lumen.app.db.all())[0]; const o = { id: b.id, mode: b.coverMode, genre: b.design && b.design.genre }; await Lumen.app.db.del(b.id); return o; }); assert(own.mode === 'original' && own.genre === 'science', 'a real cover stays, the design waits: ' + JSON.stringify(own));
  await open(TXT); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(600);
  const r = await p.evaluate(async () => { const b = (await Lumen.app.db.all())[0]; return { mode: b.coverMode, d: !!b.design, genre: b.design && b.design.genre, dt: (b.dThumbHi || '').slice(0, 15), orig: (b.thumbHi || '').slice(0, 15), shown: document.querySelector('#shelf .card .cover').style.backgroundImage.includes(b.dThumbHi.slice(30, 60)), badge: !!document.querySelector('#shelf .card .dsgb') }; });
  assert(r.mode === 'design' && r.d && r.dt.startsWith('data:image/jpeg') && r.orig.startsWith('data:image/jpeg'), 'design beside original ' + JSON.stringify(r));
  assert(r.shown && r.badge, 'shelf shows the design with its mark ' + JSON.stringify(r));
  const id = await p.evaluate(async () => (await Lumen.app.db.all())[0].id);
  await p.evaluate((id) => Lumen.studio.open(id), id); await p.waitForTimeout(400);
  assert(await p.evaluate(() => /not the original/i.test(document.getElementById('bs-badge').textContent)), 'studio says it is not the original');
  await p.click('#bs-orig'); await p.waitForTimeout(500);
  const o = await p.evaluate(async (id) => { const b = await Lumen.app.db.get(id); return { mode: b.coverMode, d: !!b.design, url: Lumen.app.coverUrl(b) === b.thumbHi }; }, id);
  assert(o.mode === 'original' && o.d && o.url, 'original shown, design kept ' + JSON.stringify(o));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio: automatic covers can be turned off; analysis picks genres; every style draws front, back and spine', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const g = await p.evaluate(() => ['Calculus I Lecture Notes', 'Osmanlı İmparatorluğu Tarihi', 'Gece Yarısı Cinayeti', 'Ejderhanın Kılıcı', 'Clean Code in Java', 'Çocuklar için Masallar', 'Annual report 2024'].map((t) => Lumen.studio.genreOf({ title: t })));
  assert(g.join() === 'math,history,mystery,fantasy,tech,kids,general', 'genres ' + g.join());
  const d = await p.evaluate(() => { const a = Lumen.studio.design({ title: 'Clean Code in Java' }), b = Lumen.studio.design({ title: 'Clean Code in Java' }), c = Lumen.studio.design({ title: 'Gece Yarısı Cinayeti' }); return { same: JSON.stringify(a.pal) === JSON.stringify(b.pal) && a.style === b.style, diff: a.style !== c.style }; });
  assert(d.same && d.diff, 'stable per book, different across genres ' + JSON.stringify(d));
  const drawn = await p.evaluate(() => Lumen.studio.STYLES.map((st) => { const s = Object.assign(Lumen.studio.design({ title: 'A very long title that has to wrap over several lines nicely', author: 'Ayşe Yılmaz' }), { style: st }); return ['front', 'back', 'spine'].map((side) => { const c = Lumen.studio.render(s, side, side === 'spine' ? 60 : 350, 500); const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let v = 0; for (let i = 0; i < px.length; i += 400) v += px[i]; return c.width > 0 && v > 0; }).every(Boolean); }));
  assert(drawn.every(Boolean), 'all styles draw ' + drawn.join());
  // contrast: ink is always readable on the background
  const ok = await p.evaluate(() => Object.values(Lumen.studio.PALS).flat().every((q) => Lumen.studio.contrast(Lumen.studio.readable(q[2], q[0]), q[0]) >= 3));
  assert(ok, 'readable ink on every palette');
  await p.evaluate(() => Lumen.app.store.set('autoCover', false));
  assert(await p.evaluate(async () => { const rec = { id: 'x1', title: 'Test', type: 'pdf' }; return (await Lumen.studio.prepare(rec, null)) === false && !rec.design; }), 'off: no design');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio: if generation fails the import still works with the original cover (never blank)', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'en' });
  await p.evaluate(() => { Lumen.studio.design = () => { throw new Error('generator failed'); }; });
  await open(PDF); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(600);
  const b = await p.evaluate(async () => { const b = await Lumen.app.db.get((await Lumen.app.db.all())[0].id); return { mode: b.coverMode || '', cover: Lumen.app.coverUrl(b).slice(0, 15), same: Lumen.app.coverUrl(b) === b.thumbHi, blob: !!b.blob }; });
  assert(b.mode !== 'design' && b.same && b.blob && b.cover.startsWith('data:image/'), 'fallback to the original cover ' + JSON.stringify(b));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio: assistant changes only what it names; undo, redo, compare; Efai answers are checked', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const r = await p.evaluate(() => { const S = Lumen.studio, s0 = S.design({ title: 'Gece Yarısı Cinayeti', author: 'X' });
    const a = S.assist(s0, 'arka kapak daha sade'), b = S.assist(s0, 'başlık daha küçük'), c = S.assist(s0, 'daha koyu ve gizemli'), d = S.assist(s0, 'back cover darker'), e = S.assist(s0, 'blah blah');
    return { a: a.spec.backMinimal === true && JSON.stringify(a.spec.pal) === JSON.stringify(s0.pal) && a.spec.titleScale === s0.titleScale,
      b: b.spec.titleScale < 1 && JSON.stringify(b.spec.pal) === JSON.stringify(s0.pal),
      c: S.contrast(c.spec.pal.bg, '#000000') < S.contrast(s0.pal.bg, '#000000') + 0.001 && c.spec.style === 'noir',
      d: !!d.spec.backPal && JSON.stringify(d.spec.pal) === JSON.stringify(s0.pal), e: e.did.length === 0 && e.spec === s0 }; });
  assert(r.a && r.b && r.c && r.d && r.e, 'targeted changes ' + JSON.stringify(r));
  // the cloud answer is sanitized: bad keys, colours and styles are dropped
  const z = await p.evaluate(async () => { const S = Lumen.studio, s0 = S.design({ title: 'T' }); Lumen.Efai = Lumen.Efai || {}; const old = Lumen.Efai.groqChat; Lumen.Efai.groqChat = async () => 'Sure! {"style":"hacker","pal":{"bg":"red","accent":"#123456"},"titleScale":9,"evil":"<script>","img":{"front":"x"}}';
    const s = await S.assistCloud(s0, 'make it cool'); Lumen.Efai.groqChat = async () => 'no json here'; let failed = false; try { await S.assistCloud(s0, 'x'); } catch (e) { failed = true; } Lumen.Efai.groqChat = old;
    return { style: s.style === s0.style, bg: s.pal.bg === s0.pal.bg, acc: s.pal.accent === '#123456', ts: s.titleScale === 1.6, evil: !('evil' in s), img: s.img.front === null, failed }; });
  assert(Object.values(z).every(Boolean), 'sanitized ' + JSON.stringify(z));
  // UI: apply, undo, redo
  await p.evaluate(async () => { const rec = { id: 'bs1', title: 'Gece Yarısı Cinayeti', type: 'pdf', count: 1, added: 1, opened: 1, last: 0, thumb: '', thumbHi: '', blob: new Blob(['x']) }; await Lumen.app.db.put(rec); await Lumen.studio.open('bs1'); });
  await p.waitForTimeout(300); await p.click('.bs-tabs [data-tb="ai"]'); await p.fill('#bs-q', 'title smaller'); await p.click('#bs-go'); await p.waitForTimeout(200);
  const t1 = await p.evaluate(() => Lumen.studio.state.s.titleScale); assert(t1 < 1, 'applied ' + t1);
  await p.click('#bs-undo'); await p.waitForTimeout(100); assert((await p.evaluate(() => Lumen.studio.state.s.titleScale)) === 1, 'undo');
  await p.click('#bs-redo'); await p.waitForTimeout(100); assert((await p.evaluate(() => Lumen.studio.state.s.titleScale)) < 1, 'redo');
  await p.click('#bs-save'); await p.waitForTimeout(700);
  const sv = await p.evaluate(async () => { const b = await Lumen.app.db.get('bs1'); return { ts: b.design.titleScale, mode: b.coverMode, src: b.design.source, closed: !Lumen.studio.isOpen }; });
  assert(sv.ts < 1 && sv.mode === 'design' && sv.src === 'user' && sv.closed, 'saved ' + JSON.stringify(sv));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio: front and back pictures from the gallery, kept with the book, history brings an earlier design back', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await p.evaluate(async () => { const rec = { id: 'bs2', title: 'Travel Notes', type: 'pdf', count: 1, added: 1, opened: 1, last: 0, thumb: '', thumbHi: '', blob: new Blob(['x']) }; await Lumen.app.db.put(rec); await Lumen.studio.open('bs2'); });
  await p.waitForTimeout(300); await p.click('.bs-tabs [data-tb="image"]');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAIAAADkharWAAAAG0lEQVR4XmM8YaPBQApgIkUxCIxqIAYMh1ACAM1SAURMQS0QAAAAAElFTkSuQmCC', 'base64');
  await p.evaluate(() => { document.querySelector('[data-ig="front"]').click(); });
  await p.setInputFiles('#bs-file', { name: 'a.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(700);
  await p.evaluate(() => { document.querySelector('[data-ig="back"]').click(); });
  await p.setInputFiles('#bs-file', { name: 'b.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(700);
  const im = await p.evaluate(() => ({ f: !!Lumen.studio.state.s.img.front, b: !!Lumen.studio.state.s.img.back, diff: Lumen.studio.state.s.img.front !== Lumen.studio.state.s.img.back }));
  assert(im.f && im.b && im.diff, 'front and back pictures ' + JSON.stringify(im));
  await p.click('#bs-save'); await p.waitForTimeout(800);
  const keys = await p.evaluate(async () => (await Lumen.kv.big.keys()).filter((k) => String(k).startsWith('lumen.cov.bs2.')).length); assert(keys === 2, 'two pictures stored ' + keys);
  // a second design, then history
  await p.evaluate(() => Lumen.studio.open('bs2')); await p.waitForTimeout(300);
  await p.click('.bs-tabs [data-tb="style"]'); await p.click('[data-st="noir"]'); await p.click('#bs-save'); await p.waitForTimeout(800);
  await p.evaluate(() => Lumen.studio.open('bs2')); await p.waitForTimeout(300); await p.click('.bs-tabs [data-tb="hist"]'); await p.waitForTimeout(200);
  assert((await p.evaluate(() => document.querySelectorAll('[data-h]').length)) >= 1, 'history entry');
  await p.click('[data-h="0"]'); await p.waitForTimeout(200);
  assert((await p.evaluate(() => Lumen.studio.state.s.style)) !== 'noir', 'earlier design back');
  // deleting the book forever removes its pictures
  await p.evaluate(() => Lumen.studio.close(true)); await p.evaluate(async () => { await Lumen.app.db.del('bs2'); await Lumen.kv.dropBook('bs2'); });
  assert((await p.evaluate(async () => (await Lumen.kv.big.keys()).filter((k) => String(k).startsWith('lumen.cov.bs2.')).length)) === 0, 'pictures removed with the book');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio: the 3D book uses the design for its boards; library menu opens Book Studio', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'en' }); await open(TXT);
  const a = await p.evaluate(async () => { const art = await Lumen.studio.art3d(Lumen.app.current, 0.7); return art && { d: art.designed, W: art.W, H: art.H, fw: art.front.alb.width, mw: art.front.mask.width, col: /^#[0-9a-f]{6}$/.test(art.color[0]) }; });
  assert(a && a.d && a.H === 1280 && a.fw === a.W && a.mw === a.W && Math.abs(a.W / a.H - 0.7) < 0.01 && a.col, '3D boards ' + JSON.stringify(a));
  await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(600);
  const id = await p.evaluate(async () => (await Lumen.app.db.all())[0].id);
  await p.click(`#shelf .card[data-id="${id}"] [data-menu]`); await p.waitForTimeout(300);
  const has = await p.evaluate(() => !!document.querySelector('#ls-body [data-a="studio"]'));
  assert(has, 'Edit cover in the book menu');
  await p.click('#ls-body [data-a="studio"]'); await p.waitForTimeout(400);
  assert(await p.evaluate(() => Lumen.studio.isOpen), 'Book Studio open');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
