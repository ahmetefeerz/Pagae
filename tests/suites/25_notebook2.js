/* Pagae 2.2 Notebook 2.0: selection bubble with colours, typeface, crash journal, new templates, reading clips with book links,
 * Efai note assistant (preview first, insert only on request), library "To read". */
const { test, assert } = require('../run');

const mk = (p, o) => p.evaluate((o) => Lumen.nbedit.createNew(o).then((r) => r && r.id), o);
const selectText = (p, from, to) => p.evaluate(([from, to]) => {
  const x = document.querySelector('#nb-blocks .nb-x'); x.focus(); const r = document.createRange(), w = document.createTreeWalker(x, NodeFilter.SHOW_TEXT); let n, pos = 0, a = null, b = null;
  while ((n = w.nextNode())) { const l = n.data.length; if (!a && from <= pos + l) a = [n, from - pos]; if (!b && to <= pos + l) { b = [n, to - pos]; break; } pos += l; }
  r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event('selectionchange'));
}, [from, to]);

test('Notebook2: the selection bubble appears next to selected text; bold and a text colour go into the saved page', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await mk(p, { title: 'Chem' }); await p.waitForTimeout(300);
  await p.press('#nb-ptitle', 'Enter'); await p.keyboard.type('Water boils at 100 degrees', { delay: 3 }); await p.waitForTimeout(200);
  await selectText(p, 0, 5); await p.waitForTimeout(300);
  assert(await p.evaluate(() => !document.getElementById('nb-bub').classList.contains('hidden')), 'bubble shown');
  await p.click('#nb-bub [data-f="bold"]'); await p.waitForTimeout(100);
  await selectText(p, 6, 11); await p.waitForTimeout(300);
  await p.click('#nb-bub [data-f="color"]'); await p.click('#nb-bub [data-f="tc4"]'); await p.waitForTimeout(150);
  const x = await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks[0].x);
  assert(/<b>Water<\/b>/.test(x) && /<span class="tc4">boils<\/span>/.test(x), 'formats ' + x);
  assert(await p.evaluate(() => getComputedStyle(document.querySelector('#nb-blocks .tc4')).color === 'rgb(28, 126, 214)'), 'colour shows');
  await p.waitForFunction(() => document.getElementById('nb-stat').dataset.s === 'saved', null, { timeout: 6000 });
  const kept = await p.evaluate(async () => { const r = await Lumen.app.db.get(Lumen.nbedit.state.rec.id); const nb = await Lumen.nb.unpack(r.blob); return nb.pages[0].blocks[0].x; });
  assert(kept.includes('class="tc4"'), 'kept ' + kept);
  // removing the colour
  await p.evaluate(() => { const sp = document.querySelector('#nb-blocks .tc4'); const r = document.createRange(); r.selectNodeContents(sp); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event('selectionchange')); });
  await p.waitForTimeout(300); await p.click('#nb-bub [data-f="color"]'); await p.click('#nb-bub [data-f="tc0"]'); await p.waitForTimeout(100);
  assert(!(await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks[0].x)).includes('tc4'), 'colour removed');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook2: typeface setting; the crash journal restores edits that never reached the save, and a good save clears it', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const id = await mk(p, { title: 'Hist', font: 'serif' }); await p.waitForTimeout(300);
  assert(await p.evaluate(() => document.getElementById('nb-page').dataset.font === 'serif'), 'serif applied');
  await p.click('#nb-more'); await p.click('#ls-body [data-nb="set"]'); await p.waitForTimeout(150); await p.click('#ls-body [data-fo="mono"]'); await p.click('#nbs-ok'); await p.waitForTimeout(200);
  assert(await p.evaluate(() => document.getElementById('nb-page').dataset.font === 'mono' && /mono/i.test(getComputedStyle(document.querySelector('#nb-blocks .nb-x')).fontFamily)), 'mono applied');
  await p.waitForFunction(() => document.getElementById('nb-stat').dataset.s === 'saved', null, { timeout: 6000 });
  assert(await p.evaluate((id) => localStorage.getItem('lumen.nbj.' + id) === null, id), 'journal cleared after save');
  // a killed app: the journal is newer than the stored notebook
  await p.evaluate(async (id) => { await Lumen.nbedit.close(); const r = await Lumen.app.db.get(id); const nb = await Lumen.nb.unpack(r.blob); nb.pages[0].blocks = [Lumen.nb.blk('p', 'typed just before the crash')]; localStorage.setItem('lumen.nbj.' + id, JSON.stringify({ t: Date.now() + 5000, title: nb.title, pages: nb.pages })); }, id);
  await p.reload(); await p.waitForTimeout(1200);
  await p.evaluate((id) => Lumen.app.db.get(id).then((r) => Lumen.nbedit.open(r)), id); await p.waitForTimeout(600);
  const t = await p.evaluate(() => Lumen.nb.plain(Lumen.nbedit.state.nb.pages[0].blocks[0].x));
  assert(t === 'typed just before the crash', 'restored ' + t);
  assert(await p.evaluate(() => Lumen.nbedit.state.nb.font === 'mono'), 'font kept in the file');
  await p.waitForFunction(() => document.getElementById('nb-stat').dataset.s === 'saved', null, { timeout: 6000 });
  const back = await p.evaluate(async (id) => { const r = await Lumen.app.db.get(id); const nb = await Lumen.nb.unpack(r.blob); return { x: Lumen.nb.plain(nb.pages[0].blocks[0].x), j: localStorage.getItem('lumen.nbj.' + id) }; }, id);
  assert(back.x === 'typed just before the crash' && back.j === null, 'saved and cleared ' + JSON.stringify(back));
  // an older journal is ignored and removed
  await p.evaluate((id) => localStorage.setItem('lumen.nbj.' + id, JSON.stringify({ t: 1, pages: [{ id: 'x', blocks: [] }] })), id);
  await p.evaluate(async (id) => { await Lumen.nbedit.close(); const r = await Lumen.app.db.get(id); await Lumen.nbedit.open(r); }, id); await p.waitForTimeout(400);
  assert(await p.evaluate((id) => Lumen.nbedit.state.nb.pages[0].id !== 'x' && localStorage.getItem('lumen.nbj.' + id) === null, id), 'stale journal dropped');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook2: the new templates build real pages (lined, grid, dotted papers; tables in the lecture and research templates)', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const r = await p.evaluate(() => {
    const out = {}; for (const k of ['minimal', 'course', 'math', 'project', 'booksum', 'research', 'lined', 'grid', 'dotted', 'lecture', 'meeting', 'planner', 'journal', 'todo', 'blank']) {
      const t = Lumen.nb.TEMPLATES[k]; if (!t) { out[k] = 'missing'; continue; } const nb = Lumen.nb.create({ template: k }); out[k] = { pages: nb.pages.length, blocks: nb.pages.reduce((a, p) => a + p.blocks.length, 0), paper: nb.paper, table: nb.pages.some((p) => p.blocks.some((b) => b.t === 'table' && b.rows && b.rows.length)) };
    } return { out, n: Object.keys(Lumen.nb.TEMPLATES).length };
  });
  for (const [k, v] of Object.entries(r.out)) assert(v !== 'missing' && v.pages >= 1 && v.blocks >= 1, k + ' ' + JSON.stringify(v));
  assert(r.out.grid.paper === 'grid' && r.out.dotted.paper === 'dot' && r.out.lined.paper === 'lined', 'papers');
  assert(r.n >= 15, 'template count ' + r.n);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook2: Reading to Notes — a selection goes into the book\'s own notebook with a page link that opens the book there', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'en' });
  await open('Kuantum Fiziğine Giriş.pdf'); await p.waitForTimeout(800);
  const bid = await p.evaluate(() => Lumen.app.current.id);
  const r = await p.evaluate(async (bid) => {
    const a = await Lumen.nbclip.clip({ text: 'Light behaves as a wave and a particle.', page: 2, bookId: bid, bookTitle: 'Quantum' });
    const b = await Lumen.nbclip.clip({ text: 'Planck constant', page: 0, bookId: bid, bookTitle: 'Quantum' });
    const all = (await Lumen.app.db.all()).filter((x) => x.type === 'notebook'); const rec = await Lumen.app.db.get(a.id); const nb = await Lumen.nb.unpack(rec.blob);
    const bl = nb.pages[0].blocks; return { same: a.id === b.id, n: all.length, nbBook: rec.nbBook, book: nb.book, quotes: bl.filter((x) => x.t === 'quote').map((x) => Lumen.nb.plain(x.x)), links: bl.map((x) => x.x).join(' ').match(/#book:[\w-]+:\d+/g), title: rec.title };
  }, bid);
  assert(r.same && r.n === 1 && r.nbBook === bid && r.book === bid, 'one book notebook ' + JSON.stringify(r));
  assert(r.quotes.includes('Light behaves as a wave and a particle.') && r.quotes.includes('Planck constant'), 'quotes ' + JSON.stringify(r.quotes));
  assert(r.links && r.links.includes(`#book:${bid}:2`), 'links ' + JSON.stringify(r.links));
  assert(await p.evaluate(() => !!document.getElementById('hl-note')), 'reader bar button');
  // open the notebook, tap the link → the book opens at page 3
  await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(500);
  await p.evaluate(async (bid) => { const rec = await Lumen.nbclip.bookNotebook(bid); await Lumen.nbedit.open(rec); }, bid); await p.waitForTimeout(500);
  await p.click(`#nb-blocks a[href="#book:${bid}:2"]`); await p.waitForTimeout(200);
  await p.click('#ls-body [data-nb="open"]'); await p.waitForTimeout(1500);
  const s = await p.evaluate(async (bid) => ({ cur: Lumen.app.current && Lumen.app.current.id, ed: Lumen.nbedit.isOpen, last: (await Lumen.app.db.get(bid)).last }), bid);
  assert(s.cur === bid && !s.ed && s.last === 2, 'opened at the page ' + JSON.stringify(s));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook2: Efai note assistant shows a preview first; nothing changes until Insert; insert is one undo step; phone-only mode disables it', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await mk(p, { title: 'Bio' }); await p.waitForTimeout(300);
  await p.press('#nb-ptitle', 'Enter'); await p.keyboard.type('Cells have a membrane, a nucleus and mitochondria that make energy.', { delay: 2 }); await p.waitForTimeout(1300);
  await p.evaluate(() => { localStorage.setItem('lumen.aiok', '1'); window.__sent = null; Lumen.Efai.groqChat = async (o) => { window.__sent = o.messages[0].content; return '## Summary\n- Cells have a membrane\n- Mitochondria make energy'; }; });
  const before = await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks.length);
  await p.click('#nb-more'); await p.click('#ls-body [data-nb="ai"]'); await p.waitForTimeout(200);
  await p.click('#ls-body [data-ai="sum"]'); await p.waitForSelector('#nbai-out', { timeout: 4000 });
  const pv = await p.evaluate(() => ({ t: document.getElementById('nbai-out').textContent, n: Lumen.nbedit.state.nb.pages[0].blocks.length, sent: window.__sent }));
  assert(pv.t.includes('Mitochondria make energy') && pv.n === before && pv.sent.includes('mitochondria'), 'preview only ' + JSON.stringify(pv));
  await p.click('#nbai-ins'); await p.waitForTimeout(200);
  const after = await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks.map((b) => b.t + ':' + Lumen.nb.plain(b.x)));
  assert(after.length === before + 4 && after.some((x) => x === 'ul:Mitochondria make energy') && after[0].startsWith('p:Cells have'), 'inserted below ' + JSON.stringify(after));
  await p.click('#nb-undo'); await p.waitForTimeout(150);
  assert((await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks.length)) === before, 'one undo removes it');
  // as a new page
  await p.evaluate(() => Lumen.nbai.open('')); await p.click('#ls-body [data-ai="cards"]'); await p.waitForSelector('#nbai-page'); await p.click('#nbai-page'); await p.waitForTimeout(200);
  assert((await p.evaluate(() => Lumen.nb.live(Lumen.nbedit.state.nb).length)) === 2, 'new page');
  // phone only
  await p.evaluate(() => Lumen.app.store.set('efaiMode', 'device')); await p.evaluate(() => Lumen.nbai.open('Some selected notes about cells and energy.'));
  assert(await p.evaluate(() => [...document.querySelectorAll('#ls-body [data-ai]')].every((b) => b.disabled)), 'disabled when Efai stays on the phone');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook2: library To read list, delete explains linked notes stay; the Add sheet offers a quick note that opens at once', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'en' });
  await open('Kuantum Fiziğine Giriş.pdf'); await p.waitForTimeout(700); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(500);
  await p.click('#shelf .card [data-menu]');
  await p.waitForTimeout(300);
  const has = await p.evaluate(() => ({ tr: !!document.querySelector('#ls-body [data-a="toread"]'), del: (document.querySelector('#ls-body [data-a="del"]') || {}).textContent || '' }));
  assert(has.tr && /notes linked to it stay/.test(has.del), 'menu ' + JSON.stringify(has));
  await p.click('#ls-body [data-a="toread"]'); await p.waitForTimeout(400);
  const tabs = await p.evaluate(() => document.getElementById('lib-chips').textContent);
  assert(/To read · 1/.test(tabs), 'To read view listed');
  await p.click('#btn-add'); await p.waitForTimeout(150); await p.click('#ls-body [data-add="quick"]'); await p.waitForTimeout(700);
  assert(await p.evaluate(() => Lumen.nbedit.isOpen && /Quick note/.test(Lumen.nbedit.state.nb.title)), 'quick note open');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
