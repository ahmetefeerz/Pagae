/* Pagae 2.1 notebooks: create, type, save, find, export, import, open as a book and as pages, handwriting follows its page. */
const { test, assert } = require('../run');

const mk = (p, o) => p.evaluate((o) => Lumen.nbedit.createNew(o).then((r) => r && r.id), o);
const typeIn = async (p, sel, text) => { await p.click(sel); await p.keyboard.type(text, { delay: 5 }); };

test('Notebook: Notes tab empty state, create from the sheet with a template, classic editor opens', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await p.click('#bnav [data-t="create"]'); await p.click('#hub [data-tab="notes"]'); await p.waitForTimeout(300);
  assert(await p.evaluate(() => !!document.querySelector('#hub .nh-empty [data-nh="sample"]')), 'empty state with sample');
  await p.click('#hub .nh-quick [data-nh="new"]'); await p.waitForTimeout(200);
  await p.fill('#nc-t', 'Biology'); await p.click('#ls-body [data-tp="meeting"]'); await p.click('#nc-ok'); await p.waitForTimeout(700);
  const s = await p.evaluate(() => ({ ed: !document.getElementById('nbed').classList.contains('hidden'), ttl: document.getElementById('nb-ttl').textContent, blocks: document.querySelectorAll('#nb-blocks .nb-b').length, lib: document.getElementById('library').classList.contains('hidden') }));
  assert(s.ed && s.lib && s.ttl === 'Biology' && s.blocks >= 8, 'editor ' + JSON.stringify(s));
  await p.evaluate(() => Lumen.nbedit.close()); await p.waitForTimeout(500);
  const cards = await p.evaluate(() => document.querySelectorAll('#hub .nh-card').length); assert(cards === 1, 'one notebook card ' + cards);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook: typing, markdown shortcuts, Enter splits, undo/redo, autosave survives a reload', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const id = await mk(p, { title: 'Physics' }); await p.waitForTimeout(300);
  await p.fill('#nb-ptitle', 'Waves'); await p.press('#nb-ptitle', 'Enter');
  await p.keyboard.type('# Light', { delay: 5 }); await p.keyboard.press('Enter'); await p.keyboard.type('- red', { delay: 5 }); await p.keyboard.press('Enter'); await p.keyboard.type('blue', { delay: 5 });
  const types = await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks.map((b) => b.t + ':' + Lumen.nb.plain(b.x)));
  assert(types[0] === 'h1:Light' && types[1] === 'ul:red' && types[2] === 'ul:blue', 'blocks ' + JSON.stringify(types));
  await p.waitForTimeout(1100); await p.click('#nb-undo'); await p.waitForTimeout(100);
  const u = await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks.map((b) => Lumen.nb.plain(b.x)).join('|'));
  assert(!u.includes('blue'), 'undo removed the last typing ' + u);
  await p.click('#nb-redo'); await p.waitForTimeout(100);
  assert((await p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks.map((b) => Lumen.nb.plain(b.x)).join('|'))).includes('blue'), 'redo');
  await p.waitForFunction(() => document.getElementById('nb-stat').dataset.s === 'saved', null, { timeout: 6000 });
  await p.reload(); await p.waitForTimeout(1200);
  const back = await p.evaluate(async (id) => { const r = await Lumen.app.db.get(id); const nb = await Lumen.nb.unpack(r.blob); return { t: nb.pages[0].title, x: nb.pages[0].blocks.map((b) => Lumen.nb.plain(b.x)).join('|'), n: r.nbPages }; }, id);
  assert(back.t === 'Waves' && back.x.includes('Light') && back.x.includes('blue') && back.n === 1, 'kept ' + JSON.stringify(back));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook: subpages, internal link with backlink, tags, delete to Recently deleted and restore', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await mk(p, { title: 'Course' }); await p.waitForTimeout(300);
  await p.fill('#nb-ptitle', 'Main');
  const r = await p.evaluate(() => { const E = Lumen.nbedit, s = E.state, main = s.pid; const sub = E.addPage(main, 'Chapter 1'); E.go(main); const pg = s.nb.pages.find((x) => x.id === main); pg.blocks[0].x = `See <a href="#page:${sub.id}">Chapter 1</a>`; pg.tags.push('exam'); E.render(); E.go(sub.id); return { main, sub: sub.id, bl: [...document.querySelectorAll('.nb-bl button')].map((b) => b.textContent), tree: [...document.querySelectorAll('#nb-drawer .nb-row')].map((r) => r.style.getPropertyValue('--d')) }; });
  assert(r.bl.some((t) => t.includes('Main')), 'backlink shown ' + JSON.stringify(r)); assert(r.tree.includes('1'), 'subpage indented ' + JSON.stringify(r.tree));
  await p.evaluate((m) => Lumen.nbedit.go(m), r.main);
  assert(await p.evaluate(() => [...document.querySelectorAll('.nb-blocks .t-page, .nb-tag')].length >= 2), 'subpage block and tag');
  await p.evaluate((sub) => Lumen.nbedit.delPage(sub), r.sub);
  const d = await p.evaluate(() => ({ live: Lumen.nb.live(Lumen.nbedit.state.nb).length, trash: document.querySelectorAll('.nb-trash .nb-row').length }));
  assert(d.live === 1 && d.trash === 1, 'deleted ' + JSON.stringify(d));
  await p.evaluate((sub) => Lumen.nbedit.restorePage(sub), r.sub);
  assert(await p.evaluate(() => Lumen.nb.live(Lumen.nbedit.state.nb).length) === 2, 'restored');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook: search finds title, text, tag and file name and jumps to the page', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await mk(p, { title: 'Chemistry' }); await p.waitForTimeout(300);
  await p.evaluate(async () => { const E = Lumen.nbedit, s = E.state, pg = s.nb.pages[0]; pg.title = 'Atoms'; pg.blocks[0].x = 'Electrons orbit the nucleus'; pg.tags = ['quiz']; const q = E.addPage(null, 'Bonds'); q.blocks[0].x = 'Covalent'; E.addFiles([new File(['hello'], 'periodic-table.txt', { type: 'text/plain' })], 0); await new Promise((r) => setTimeout(r, 100)); await E.save(); await E.close(); });
  await p.click('#bnav [data-t="create"]'); await p.click('#hub [data-tab="notes"]'); await p.waitForTimeout(300);
  for (const [q, want] of [['nucleus', 'text'], ['#quiz', 'tag'], ['bonds', 'title'], ['periodic', 'file']]) {
    await p.fill('#nh-q', q); await p.waitForTimeout(350);
    const res = await p.evaluate(() => [...document.querySelectorAll('#hub .nh-page em')].map((e) => e.textContent));
    assert(res.length && res[0].includes('Chemistry') && res[0].includes({ text: 'in the text', tag: 'tag', title: 'in the title', file: 'attached file' }[want]), q + ' ' + JSON.stringify(res));
  }
  await p.fill('#nh-q', 'nucleus'); await p.waitForTimeout(350); await p.click('#hub .nh-page'); await p.waitForTimeout(600);
  assert(await p.evaluate(() => document.getElementById('nb-ptitle').value) === 'Atoms', 'jumped to the page');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook: export Markdown / TXT / PDF / PNG produce real files; Markdown imports back as a notebook', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await mk(p, { title: 'Export me' }); await p.waitForTimeout(300);
  await p.evaluate(() => { const s = Lumen.nbedit.state, pg = s.nb.pages[0]; pg.title = 'First'; pg.blocks = [Lumen.nb.blk('h2', 'Heading'), Lumen.nb.blk('todo', 'Task', { ck: true }), Lumen.nb.blk('p', 'Some <b>bold</b> text')]; Lumen.nbedit.render(); });
  const out = await p.evaluate(async () => {
    const sent = []; const orig = Lumen.native.sendFile; Lumen.native.sendFile = async (b, name, mime) => { sent.push({ name, mime, size: b.size, head: (await b.slice(0, 200).text()) }); return true; };
    const s = Lumen.nbedit.state; for (const f of ['md', 'txt', 'pdf', 'png']) { Lumen.nbhub.exportSheet(s.rec, null, s.nb); await new Promise((r) => setTimeout(r, 150)); const i = ['pdf', 'png', 'jpg', 'md', 'txt', 'nb'].indexOf(f); document.querySelector(`#ls-body [data-f="${i}"]`).click(); document.querySelector('#ls-body [data-x="download"]').click(); await new Promise((r) => setTimeout(r, 2500)); }
    Lumen.native.sendFile = orig; return sent;
  });
  const by = Object.fromEntries(out.map((o) => [o.name.split('.').pop(), o]));
  assert(by.md && by.md.name === 'Export me.md' && by.md.head.includes('## Heading') && by.md.head.includes('- [x] Task') && by.md.head.includes('**bold**'), 'md ' + JSON.stringify(by.md));
  assert(by.txt && by.txt.head.includes('Heading') && !by.txt.head.includes('<b>'), 'txt ' + JSON.stringify(by.txt));
  assert(by.pdf && by.pdf.head.startsWith('%PDF') && by.pdf.size > 5000, 'pdf ' + JSON.stringify(by.pdf && by.pdf.size));
  assert(by.png && by.png.mime === 'image/png' && by.png.size > 5000, 'png');
  await p.evaluate(() => Lumen.nbedit.close()); await p.waitForTimeout(400);
  const md = '# Plan\n\nIntro **strong** and a [link](https://example.com)\n\n- [ ] one\n- [x] two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n# Second\n\nSee [[Plan]]\n';
  await p.setInputFiles('#picker', { name: 'plan.md', mimeType: 'text/markdown', buffer: Buffer.from(md) }); await p.waitForTimeout(1500);
  const imp = await p.evaluate(() => { const s = Lumen.nbedit.state; return s.nb && { title: s.rec.title, type: s.rec.type, pages: Lumen.nb.live(s.nb).map((x) => x.title), kinds: s.nb.pages[0].blocks.map((b) => b.t) }; });
  assert(imp && imp.type === 'notebook' && imp.pages.join() === 'Plan,Second' && imp.kinds.includes('todo') && imp.kinds.includes('table'), 'import ' + JSON.stringify(imp));
  await p.evaluate(() => Lumen.nbedit.close()); await p.waitForTimeout(300);
  await p.setInputFiles('#picker', { name: 'bin.txt', mimeType: 'text/plain', buffer: Buffer.from([0xff, 0xfe, 0x00, 0xd8, 0x00]) }); await p.waitForTimeout(900);
  const t = await p.evaluate(() => document.getElementById('toast').textContent); assert(/UTF-8|not a text/.test(t), 'honest error for binary text ' + t);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook: opens as a 3D book and as pages with the same content; Back returns to the classic editor on that page; ink follows its page', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const id = await mk(p, { title: 'Book view' }); await p.waitForTimeout(300);
  await p.evaluate(() => { const E = Lumen.nbedit, s = E.state; s.nb.pages[0].title = 'One'; E.addPage(null, 'Two'); E.addPage(null, 'Three'); });
  await p.evaluate(() => Lumen.nbedit.openAs('book')); await p.waitForFunction(() => Lumen.app.current && Lumen.app.mode === 'book', null, { timeout: 15000 }); await p.waitForTimeout(800);
  const b = await p.evaluate(() => ({ count: Lumen.app.active().count, type: Lumen.app.active().src.type, ed: document.getElementById('nbed').classList.contains('hidden') }));
  assert(b.type === 'notebook' && b.count === 3 && b.ed, 'book ' + JSON.stringify(b));
  await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(500);
  const c = await p.evaluate(() => ({ ed: !document.getElementById('nbed').classList.contains('hidden'), t: document.getElementById('nb-ptitle').value }));
  assert(c.ed && c.t === 'Three', 'back to the classic editor on the open page ' + JSON.stringify(c));
  await p.evaluate(() => Lumen.nbedit.openAs('viewer')); await p.waitForFunction(() => Lumen.app.current && Lumen.app.mode === 'viewer', null, { timeout: 15000 }); await p.waitForTimeout(500);
  // a pen stroke on page "Two" (book page 1), then a page is inserted before it: the stroke must move with "Two"
  await p.evaluate(() => { Lumen.app.annots.add({ type: 'ink', page: 1, color: 'red', w: 2, pts: [[0.2, 0.2], [0.5, 0.5]] }); }); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(500);
  await p.evaluate(() => { const E = Lumen.nbedit, s = E.state; const np = Lumen.nb.newPage('Zero'); s.nb.pages.unshift(np); E.render(); });
  await p.evaluate(() => Lumen.nbedit.openAs('viewer')); await p.waitForFunction(() => Lumen.app.current && Lumen.app.mode === 'viewer', null, { timeout: 15000 }); await p.waitForTimeout(400);
  const ink = await p.evaluate(() => Lumen.app.annots.items.filter((a) => a.type === 'ink').map((a) => a.page)); assert(ink.length === 1 && ink[0] === 2, 'ink moved with its page ' + JSON.stringify(ink));
  await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(400);
  assert(await p.evaluate((id) => Lumen.nb.inkCount(id, Lumen.nbedit.state.nb)[Lumen.nbedit.state.nb.pages.find((x) => x.title === 'Two').id] === 1, id), 'ink count on the page');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook: 3D default view opens the book directly; settings switch back to classic; library shelf shows it with its label', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'tr' });
  const id = await mk(p, { title: 'Defter', view: '3d' }); await p.waitForFunction(() => Lumen.app.current && Lumen.app.mode === 'book', null, { timeout: 15000 });
  await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(500);
  await p.evaluate(() => { Lumen.nbedit.state.nb.view = 'classic'; return Lumen.nbedit.save(); }); await p.evaluate(() => Lumen.nbedit.close()); await p.waitForTimeout(400);
  await p.evaluate((id) => Lumen.app.openFromLibrary(id), id); await p.waitForTimeout(700);
  assert(await p.evaluate(() => !document.getElementById('nbed').classList.contains('hidden') && !Lumen.app.current), 'classic now');
  await p.evaluate(() => Lumen.nbedit.close()); await p.click('#bnav [data-t="library"]'); await p.waitForTimeout(500);
  const lab = await p.evaluate(() => [...document.querySelectorAll('#shelf .card .meta span')].map((s) => s.textContent).join('|'));
  assert(/NOT DEFTERİ · 1 sayfa/.test(lab), 'label ' + lab);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Notebook: voice recording without a microphone fails honestly; quick note adds a page', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await p.click('#bnav [data-t="create"]'); await p.click('#hub [data-tab="notes"]'); await p.click('#hub [data-nh="quick"]'); await p.waitForFunction(() => Lumen.nbedit.state && Lumen.nbedit.state.rec && Lumen.nbedit.state.nb); await p.waitForTimeout(300);
  const q = await p.evaluate(() => ({ t: Lumen.nbedit.state.rec.title, n: Lumen.nb.live(Lumen.nbedit.state.nb).length, quick: Lumen.nbedit.state.rec.nbQuick }));
  assert(q.t === 'Quick notes' && q.n === 2 && q.quick, 'quick ' + JSON.stringify(q));
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })); });
  await p.click('#nb-tb [data-f="rec"]'); await p.waitForTimeout(300);
  const t = await p.evaluate(() => document.getElementById('toast').textContent); assert(/microphone/i.test(t), 'mic message ' + t);
  assert(await p.evaluate(() => document.getElementById('nb-rec').classList.contains('hidden')), 'no recording bar');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
