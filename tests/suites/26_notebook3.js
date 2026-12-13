/* Pagae 2.3 notebook: callout blocks, page history (versions on save, restore is undoable), HTML export. */
const { test, assert } = require('../run');

const mk = (p, o) => p.evaluate((o) => Lumen.nbedit.createNew(o).then((r) => r && r.id), o);
const saved = (p) => p.waitForFunction(() => document.getElementById('nb-stat').dataset.s === 'saved', null, { timeout: 8000 });
const stored = (p) => p.evaluate(async () => { const r = await Lumen.app.db.get(Lumen.nbedit.state.rec.id); return Lumen.nb.unpack(r.blob).then((nb) => JSON.parse(JSON.stringify(nb.pages))); });

test('Notebook3: a callout from the slash menu; its icon cycles with a tint; it is saved, drawn in the book and goes to and from Markdown', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await mk(p, { title: 'Callouts' }); await p.waitForTimeout(300);
  await p.press('#nb-ptitle', 'Enter'); await p.keyboard.type('/call', { delay: 5 }); await p.waitForTimeout(250);
  const shown = await p.evaluate(() => Array.from(document.querySelectorAll('#nb-pop button')).filter((b) => !b.classList.contains('hidden')).map((b) => b.dataset.kind));
  assert(shown.includes('callout'), 'slash filter finds callout ' + shown);
  await p.click('#nb-pop [data-kind="callout"]'); await p.waitForTimeout(200);
  await p.keyboard.type('Exam on Friday', { delay: 3 }); await p.waitForTimeout(100);
  const b0 = await p.evaluate(() => { const b = Lumen.nbedit.state.nb.pages[0].blocks[0]; return { t: b.t, ic: Lumen.nb.calloutIcon(b) }; });
  assert(b0.t === 'callout' && b0.ic === '💡', 'callout block ' + JSON.stringify(b0));
  const bg0 = await p.evaluate(() => getComputedStyle(document.querySelector('#nb-blocks .t-callout')).backgroundColor);
  await p.click('#nb-blocks .nb-ci'); await p.waitForTimeout(150);
  const after = await p.evaluate(() => ({ ic: Lumen.nbedit.state.nb.pages[0].blocks[0].ic, di: document.querySelector('#nb-blocks .t-callout').dataset.ic, bg: getComputedStyle(document.querySelector('#nb-blocks .t-callout')).backgroundColor, txt: document.querySelector('#nb-blocks .t-callout .nb-x').textContent }));
  assert(after.ic === '⚠️' && after.di === '1' && after.bg !== bg0 && after.txt === 'Exam on Friday', 'icon cycles, tint changes, text kept ' + JSON.stringify(after));
  await p.evaluate(() => Lumen.nbedit.undo()); await p.waitForTimeout(100);
  assert(await p.evaluate(() => Lumen.nb.calloutIcon(Lumen.nbedit.state.nb.pages[0].blocks[0]) === '💡'), 'icon change is undoable');
  await p.click('#nb-blocks .nb-ci'); await saved(p);
  const pages = await stored(p);
  assert(pages[0].blocks[0].t === 'callout' && pages[0].blocks[0].ic === '⚠️', 'stored ' + JSON.stringify(pages[0].blocks[0]));
  const lay = await p.evaluate(() => { const nb = Lumen.nbedit.state.nb, L0 = Lumen.nb.layout(nb), pg = (L0.pages || L0)[0]; return { box: pg.ops.some((o) => o.k === 'box' && o.c === Lumen.nb.CALLOUT_TINT['⚠️'] && o.h > 0), icon: pg.ops.some((o) => o.k === 't' && o.s === '⚠️'), text: String(pg.text) }; });
  assert(lay.box && lay.icon && lay.text.includes('Exam on Friday'), 'book layout ' + JSON.stringify(lay));
  const md = await p.evaluate(() => Lumen.nb.toMarkdown(Lumen.nbedit.state.nb));
  assert(md.includes('> ⚠️ Exam on Friday'), 'markdown ' + md);
  const back = await p.evaluate((md) => { const nb = Lumen.nb.fromMarkdown(md, 'x'); return nb.pages[0].blocks.map((b) => [b.t, b.ic || '', Lumen.nb.plain(b.x)]); }, md);
  assert(back.some(([t, ic, x]) => t === 'callout' && ic === '⚠️' && x === 'Exam on Friday'), 'markdown back ' + JSON.stringify(back));
  const txt = await p.evaluate(() => Lumen.nb.toText(Lumen.nbedit.state.nb));
  assert(txt.includes('⚠️ Exam on Friday'), 'text ' + txt);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook3: page history keeps the page as it was before a change (at most one version per 10 minutes) and restores it, undoably', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const id = await mk(p, { title: 'Hist' }); await p.waitForTimeout(300);
  const setText = (t) => p.evaluate((t) => { const s = Lumen.nbedit.state, pg = s.nb.pages[0]; pg.blocks = [Lumen.nb.blk('p', t)]; Lumen.nbedit.render(); return Lumen.nbedit.save(); }, t);
  await setText('version one'); await setText('version one and more');
  let h = (await stored(p))[0].hist || [];
  assert(h.length === 1, 'first change keeps the page as created, later saves within 10 minutes add nothing: ' + h.length);
  // ten minutes later
  await p.evaluate(() => { const pg = Lumen.nbedit.state.nb.pages[0]; pg.hist[pg.hist.length - 1].k -= 11 * 60000; });
  await setText('everything deleted');
  h = (await stored(p))[0].hist || [];
  const plainOf = (v) => v.blocks.map((b) => b.x).join(' ');
  assert(h.length === 2 && /version one and more/.test(plainOf(h[1])), 'the state before the change is a version ' + JSON.stringify(h.map(plainOf)));
  assert(typeof h[1].t === 'number' && h[1].t <= Date.now(), 'version has a time');
  // the journal never carries the history
  await p.evaluate(() => { const s = Lumen.nbedit.state; s.nb.pages[0].blocks.push(Lumen.nb.blk('p', 'x')); Lumen.nbedit.render(); });
  await p.evaluate(() => { const ev = new Event('input', { bubbles: true }); document.querySelector('#nb-blocks .nb-x').dispatchEvent(ev); });
  await p.waitForTimeout(400);
  const j = await p.evaluate((id) => localStorage.getItem('lumen.nbj.' + id), id);
  assert(!j || !j.includes('"hist"'), 'journal without history');
  await saved(p);
  // restore from the page menu
  await p.evaluate(() => document.querySelector('#nb-drawer [data-pmenu], [data-pmenu]').click()); await p.waitForTimeout(200);
  const label = await p.evaluate(() => { const b = document.querySelector('#ls-body [data-nb="hist"]'); return b && b.textContent; });
  assert(label && /2 earlier versions/.test(label), 'menu shows the count ' + label);
  await p.click('#ls-body [data-nb="hist"]'); await p.waitForTimeout(300);
  const rows = await p.evaluate(() => Array.from(document.querySelectorAll('#ls-body [data-nb^="v"]')).map((b) => b.textContent));
  assert(rows.length === 2 && /version one and more/.test(rows[0]), 'newest first ' + JSON.stringify(rows));
  await p.click('#ls-body [data-nb="v0"]'); await p.waitForTimeout(300);
  const now = await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks.map((b) => Lumen.nb.plain(b.x)).join('|'));
  assert(now === 'version one and more', 'restored ' + now);
  await saved(p);
  h = (await stored(p))[0].hist || [];
  assert(h.length === 3 && /everything deleted/.test(plainOf(h[2])), 'the replaced page became a version ' + JSON.stringify(h.map(plainOf)));
  await p.evaluate(() => Lumen.nbedit.undo()); await p.waitForTimeout(150);
  assert(/everything deleted/.test(await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks.map((b) => b.x).join(' '))), 'undo brings the replaced text back');
  // a duplicated page starts without history; a notebook from before 2.3 (no hist) opens and saves
  await p.evaluate(() => Lumen.nbedit.close()); await p.waitForTimeout(300);
  const old = await p.evaluate(async () => { const nb = Lumen.nb.create({ title: 'Old' }); nb.pages.forEach((x) => delete x.hist); const r = await Lumen.nbedit.createNew({ title: 'Old' }, nb); Lumen.nbedit.state.nb.pages[0].blocks = [Lumen.nb.blk('p', 'edit')]; return Lumen.nbedit.save().then((ok) => ok && !!r); });
  assert(old, 'old notebook saves');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook3: HTML export is one self-contained page with headings, callout, table and the picture embedded', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await mk(p, { title: 'Web <me>' }); await p.waitForTimeout(300);
  await p.evaluate(async () => {
    const s = Lumen.nbedit.state, pg = s.nb.pages[0], cv = document.createElement('canvas'); cv.width = 40; cv.height = 30; cv.getContext('2d').fillRect(0, 0, 40, 30);
    const img = await new Promise((r) => cv.toBlob(r, 'image/png')); const att = Lumen.nb.attach(s.nb, img, 'dot.png', { w: 40, h: 30 });
    pg.title = 'Intro'; pg.blocks = [Lumen.nb.blk('h1', 'Big idea'), Lumen.nb.blk('callout', 'Remember <b>this</b>', { ic: '✅' }), Lumen.nb.blk('table', '', { rows: [['A', 'B'], ['1', '<script>x</script>2']] }), Lumen.nb.blk('img', '', { att, cap: 'A dot' }), Lumen.nb.blk('p', 'See <a href="#page:zz">there</a>')];
    Lumen.nbedit.render();
  });
  const out = await p.evaluate(async () => {
    const sent = []; const orig = Lumen.native.sendFile; Lumen.native.sendFile = async (b, name, mime) => { sent.push({ name, mime, text: await b.text() }); return true; };
    const s = Lumen.nbedit.state; Lumen.nbhub.exportSheet(s.rec, null, s.nb); await new Promise((r) => setTimeout(r, 150));
    const btn = Array.from(document.querySelectorAll('#ls-body [data-f]')).find((b) => b.textContent === 'HTML'); btn.click(); document.querySelector('#ls-body [data-x="download"]').click(); await new Promise((r) => setTimeout(r, 1500));
    Lumen.native.sendFile = orig; return sent[0];
  });
  assert(out && out.mime === 'text/html' && /\.html$/.test(out.name), 'file ' + JSON.stringify(out && { name: out.name, mime: out.mime }));
  const h = out.text;
  assert(h.startsWith('<!DOCTYPE html>') && h.includes('<title>Web &lt;me&gt;</title>'), 'document head');
  assert(h.includes('<h2>Big idea</h2>') && h.includes('class="callout"') && h.includes('✅') && h.includes('<b>this</b>'), 'blocks');
  assert(h.includes('<th>A</th>') && !h.includes('<script>x'), 'table, sanitized');
  assert(/<img src="data:image\/png;base64,[A-Za-z0-9+/=]{20,}"/.test(h) && h.includes('<figcaption>A dot</figcaption>'), 'picture embedded');
  assert(!h.includes('#page:zz'), 'in-app links are not left dangling');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
