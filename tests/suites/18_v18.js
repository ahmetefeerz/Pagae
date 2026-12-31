/* Pagae 1.8: EPUB books, the text & page look, Lite / Auto graphics, ads off without the app's ad units, a sharper library. */
const { test, assert } = require('../run');

const epubState = () => { const a = Lumen.app.active(), s = a && a.src; return s ? { type: s.type, count: s.count, title: Lumen.app.current.title, toc: (s.toc || []).map((t) => [t.title, t.page, t.depth]), mode: Lumen.app.mode } : null; };

test('EPUB 3: opens as real pages with its title, cover, contents, pictures and text; search finds a word in every chapter', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('isik.epub');
  const s = await p.evaluate(epubState);
  assert(s && s.type === 'epub' && s.count >= 4 && s.title === 'Işığın Kitabı', JSON.stringify(s));
  assert(s.toc.length === 4 && s.toc[0][0] === 'Birinci Bölüm' && s.toc[3][2] === 1 && s.toc.every((t) => t[1] >= 0), 'contents ' + JSON.stringify(s.toc));
  const r = await p.evaluate(async () => {
    const src = Lumen.app.active().src, all = []; for (let i = 0; i < src.count; i++) all.push(await src.text(i));
    const c = await src.render(0, 600), px = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data;   // the cover page: blue
    const rec = await Lumen.app.db.get(Lumen.app.current.id);
    return { text: all.join('\n'), px: [...px], thumb: !!rec.thumb, hi: !!rec.thumbHi, type: rec.type, words: (await src.words(1)).length };
  });
  assert(r.type === 'epub' && r.thumb && r.hi, 'stored with covers ' + JSON.stringify({ t: r.thumb, h: r.hi }));
  assert(r.px[2] > 150 && r.px[0] < 90, 'cover first ' + r.px);
  for (const w of ['benzersizkelime1', 'benzersizkelime2', 'benzersizkelime3', '中文字符测试', 'Kalın', 'kod satırı 2']) assert(r.text.includes(w), 'text has ' + w);
  assert(!/document\.title|color:red/.test(r.text), 'scripts and styles are not text');
  assert(r.words > 20, 'words for selection ' + r.words);
  const hits = await p.evaluate(async () => { await Lumen.app.search.run('benzersizkelime'); await new Promise((res) => setTimeout(res, 600)); return Lumen.app.search.matches.length; });
  assert(hits >= 3, 'search hits ' + hits);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('EPUB: text & page look sets the pages again and keeps the place; highlights belong to their look', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('isik.epub');
  const r = await p.evaluate(async () => {
    const A = Lumen.app, src0 = A.active().src, n0 = src0.count, want = 'benzersizkelime3';
    let at = 0; for (let i = 0; i < n0; i++) if ((await src0.text(i)).includes(want)) at = i;
    await A.openBook(A.current, { mode: A.mode, page: at, src: src0 }); await new Promise((res) => setTimeout(res, 300));
    A.annots.add && A.annots.add({ type: 'hl', page: at, rects: [[0.1, 0.1, 0.3, 0.02]], text: 'x', color: 'yellow' });
    const before = A.annots.forPage(at).length;
    document.getElementById('o-epub').click();
    document.querySelector('#ep-size button[data-d="1"]').click(); document.querySelector('#ep-size button[data-d="1"]').click(); document.querySelector('#ep-lh button[data-v="1.75"]').click();
    for (let k = 0; k < 60 && !(Lumen.epub.look().size > 1.15 && Lumen.epub.look().lh === 1.75 && A.active() && A.active().src && A.active().src.count > n0); k++) await new Promise((res) => setTimeout(res, 100));
    await new Promise((res) => setTimeout(res, 500));
    const src = A.active().src, cur = A.mode === 'viewer' ? A.viewer.current : A.reader.visiblePages()[0];
    let near = ''; for (let i = Math.max(0, cur - 2); i <= Math.min(src.count - 1, cur + 3); i++) near += await src.text(i);
    return { n0, n1: src.count, look: Lumen.epub.look(), near: near.includes(want), key: src.layoutKey(), hlNow: A.annots.forPage(at).length, before, last: A.current.last, count: A.current.count };
  });
  assert(r.n1 > r.n0 && r.look.size >= 1.19 && r.look.lh === 1.75, JSON.stringify(r));
  assert(r.near, 'the place is kept ' + JSON.stringify(r));
  assert(r.key && r.before >= 1 && r.hlNow === 0, 'highlights stay with their look ' + JSON.stringify(r));
  assert(r.count === r.n1, 'count stored');
  // back to the default look: the highlight is there again
  const back = await p.evaluate(async () => { Lumen.epub.setLook({ size: 1, lh: 1.5 }); const A = Lumen.app; const src = A.active().src; const pg = src.relayout({ size: 1, lh: 1.5 }, 0); await A.openBook(A.current, { mode: A.mode, page: pg, src }); let n = 0; for (let i = 0; i < src.count; i++) n += A.annots.forPage(i).length; return n; });
  assert(back >= 1, 'default look shows its highlight again ' + back);
  await p.evaluate(() => Lumen.epub.setLook({ size: 1, lh: 1.5, margin: 1, font: 'serif', theme: 'paper' }));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('EPUB: the scrolling viewer draws the pages and gives them selectable text', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('isik.epub');
  const r = await p.evaluate(async () => {
    const A = Lumen.app; await A.openBook(A.current, { mode: 'viewer', page: 1 }); await new Promise((res) => setTimeout(res, 1500));
    const v = A.viewer, pg = v.pages[1]; return { mode: A.mode, canvas: !!(pg && pg.canvas && pg.canvas.width > 100), spans: pg ? pg.el.querySelectorAll('.textLayer span').length : 0 };
  });
  assert(r.mode === 'viewer' && r.canvas && r.spans > 20, JSON.stringify(r));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('EPUB 2 (NCX, cover by name, anchors) opens; a broken EPUB says so; a CBZ is still a comic', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('old.epub');
  const s = await p.evaluate(epubState);
  assert(s.type === 'epub' && s.toc.length === 2 && s.toc[1][0] === 'Part B anchor' && s.toc[1][1] >= s.toc[0][1], JSON.stringify(s));
  const z = await p.evaluate(async () => { const src = Lumen.app.active().src; let t = ''; for (let i = 0; i < src.count; i++) t += await src.text(i); return t.includes('zebracorn'); });
  assert(z, 'EPUB 2 text');
  const fs = require('fs'), path = require('path');
  const bad = await p.evaluate(async (b64) => { const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); try { await Lumen.openBook(new Blob([u]), 'broken.epub'); return 'opened'; } catch (e) { return e.message; } }, fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'broken.epub')).toString('base64'));
  assert(/EPUB/.test(bad) && bad !== 'opened', bad);
  const cbz = await p.evaluate(async () => {   // a comic made here: two pictures in a zip, no EPUB files
    const pic = async (c) => { const cv = document.createElement('canvas'); cv.width = 60; cv.height = 90; const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 60, 90); return new Promise((r) => cv.toBlob(r, 'image/png')); };
    const z = new (await Lumen.zip())(); z.file('01.png', await pic('#f00')); z.file('02.png', await pic('#0f0')); const b = await z.generateAsync({ type: 'blob' });
    const s = await Lumen.openBook(b, 'c.cbz'); return [s.type, s.count]; });
  assert(cbz[0] === 'cbz' && cbz[1] === 2, 'CBZ ' + cbz);
  const un = await p.evaluate(async () => { try { await Lumen.openBook(new Blob(['hello there']), 'x.txt'); return ''; } catch (e) { return e.message; } });
  assert(/EPUB/.test(un), 'unsupported message names EPUB: ' + un);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

const PDF = 'Kuantum Fiziğine Giriş.pdf';
test('Lite: the lightest page turn, FXAA instead of MSAA after a restart, no reflection or moving light, no blur behind bars', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open(PDF);
  await p.waitForFunction(() => !Lumen.app.reader.cv && !Lumen.app.reader.curl.busy, null, { timeout: 25000 });
  await p.evaluate(() => Lumen.qs.open()); assert(await p.isVisible('#qs-q [data-q="lite"]'), 'Lite is in the reading settings');
  await p.click('#qs-q [data-q="lite"]');
  const a = await p.evaluate(() => { const r = Lumen.app.reader; const n = { normal: 0, lite: 0 }; r.setQuality('normal'); n.normal = Lumen.gfx.active().width * Lumen.gfx.active().height; r.setQuality('lite'); const g = Lumen.gfx.active(); n.lite = g.width * g.height;
    r.frame(); const P = Lumen.gfx.PRESETS; return { caps: { mp: P.lite.mp, normalMp: P.normal.mp, dpr: P.lite.dprCap }, stored: JSON.parse(localStorage.getItem('lumen.quality')), g, n, lite: r.engine.lite, refl: Lumen.gfx.feature('reflection'), tilt: Lumen.gfx.feature('tilt'), cls: document.documentElement.classList.contains('gfx-lite'), fx: r.engine._fx && !r.engine._fx.broken, desc: document.getElementById('q-desc').textContent, glErr: r.engine.gl.getError() }; });
  assert(a.stored === 'lite' && a.g.preset === 'lite' && a.g.profile === 'lite' && a.lite, 'Lite applied ' + JSON.stringify(a.g));
  assert(a.n.lite <= a.n.normal && a.caps.mp < a.caps.normalMp && a.caps.dpr < 2 && !a.refl && !a.tilt && a.cls, 'lighter ' + JSON.stringify(a));
  assert(a.fx && a.g.fxaa && a.glErr === 0, 'FXAA pass runs ' + JSON.stringify(a));
  assert(/FXAA/.test(a.desc), 'Lite says FXAA');
  await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.app, null, { timeout: 20000 });
  assert(await p.evaluate(() => Lumen.glAA === false), 'after a restart the canvas is made without MSAA');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Auto: starts at Balanced, measures real page turns, moves one step at a calm moment, quietly, with a fade', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open(PDF);
  await p.waitForFunction(() => !Lumen.app.reader.cv && !Lumen.app.reader.curl.busy, null, { timeout: 25000 });
  const r = await p.evaluate(async () => {
    const g = Lumen.gfx, r = Lumen.app.reader, st = g.state; localStorage.removeItem('lumen.gfxAuto3');
    st.caps = Object.assign({}, g.caps(), { software: false, webgl2: true, fromReader: true });   // pretend: a real GPU
    let toasts = 0; const ot = Lumen.app.toast; Lumen.app.toast = (...x) => { toasts++; return ot(...x); };
    r.setQuality('auto'); const start = st.preset;
    st.frames.length = 0; for (let i = 0; i < 60; i++) st.frames.push(16.7);   // the screen's own rhythm
    const slow = () => { st.aframes = []; for (let i = 0; i < 90; i++) st.aframes.push(i % 3 ? 40 : 16.7); g.analyze(); };
    slow(); slow(); const early = st.pend;   // slow turns, but the level has only just come on
    st.since = -1e9; st.bad = 0; slow(); const once = st.pend; slow();   // one slow stretch is not enough, two in a row are
    const pend = st.pend, saved = g.autoGet();
    // not while a page is turning
    const cu = r.curl; Object.defineProperty(cu, 'active', { get: () => true, configurable: true }); r._tick(performance.now()); const during = st.preset; delete cu.active;
    r._tick(performance.now() + 16); const after = st.preset, fxRefl = g.fx.refl;
    for (let i = 0; i < 60; i++) r._tick(performance.now() + 32 + i * 16);
    Lumen.app.toast = ot;
    return { early, once, start, pend, saved, during, after, fxRefl, fxEnd: g.fx.refl, sel: st.selected, toasts, prof: g.active().profile };
  });
  assert(r.start === 'normal' && r.sel === 'auto', 'starts at Balanced ' + JSON.stringify(r));
  assert(!r.early && !r.once, 'neither at once nor after one slow stretch ' + JSON.stringify(r));
  assert(r.pend === 'low' && r.saved && r.saved.p === 'low', 'one step down, remembered ' + JSON.stringify(r));
  assert(r.during === 'normal' && r.after === 'low' && r.prof === 'low', 'waits for a calm moment ' + JSON.stringify(r));
  assert(r.fxRefl > 0.5 && r.fxEnd === 0, 'reflection fades out instead of vanishing ' + JSON.stringify(r));
  assert(r.toasts === 0, 'no message');
  const up = await p.evaluate(() => { const g = Lumen.gfx, st = g.state; st.since = -1e9; for (let k = 0; k < 3; k++) { st.aframes = Array(90).fill(16.7); g.analyze(); } return st.pend; });
  assert(up === 'normal' || up === null, 'smooth turns may go back up (not above what the phone can do) ' + up);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Ads: a build without its own ad units shows no ad lines; the browser keeps the Play Store note', async ({ boot }) => {
  const { ctx, p, errors } = await boot();
  const r = await p.evaluate(() => {
    window.LumenNative = Object.assign(window.LumenNative || {}, { adsOn: () => false, adsRewarded: () => true, adsPersonal: () => false, adsBanner: () => {} });
    return { banner: Lumen.adPolicy.banner(), rewarded: Lumen.adPolicy.rewarded(), avail: Lumen.ads.available() };
  });
  assert(!r.banner && !r.rewarded && !r.avail, JSON.stringify(r));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Library: covers are made sharp (600 px) for new books and, quietly, for books from before', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('rapor.docx');
  const r = await p.evaluate(async () => {
    const A = Lumen.app, id = A.current.id; A.closeReader(); const rec = await A.db.get(id); const hi0 = rec.thumbHi; delete rec.thumbHi; await A.db.put(rec); A.renderShelf();
    for (let k = 0; k < 80; k++) { const b = await A.db.get(id); if (b.thumbHi) break; await new Promise((res) => setTimeout(res, 100)); }
    const b = await A.db.get(id), img = new Image(); img.src = b.thumbHi || ''; await new Promise((res) => { img.onload = res; img.onerror = res; });
    const card = document.querySelector('#shelf .card[data-id="' + id + '"] .cover'), grid = getComputedStyle(document.getElementById('shelf')).gridTemplateColumns;
    return { first: !!hi0, again: !!b.thumbHi, h: img.naturalHeight, uses: card ? card.style.backgroundImage.length > 1000 && card.style.backgroundImage.includes(b.thumbHi.slice(30, 80)) : false, grid };
  });
  assert(r.first && r.again && r.h >= 590 && r.uses, JSON.stringify(r));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
