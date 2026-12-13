/* Pagae 2.4: a calmer reader (Tools sheet in categories), DOCX export of notebooks, no tip cards over an empty shelf. */
const { test, assert } = require('../run');

const mk = (p, o) => p.evaluate((o) => Lumen.nbedit.createNew(o).then((r) => r && r.id), o);

test('V24: the reader top bar keeps four actions; Tools opens a sheet in categories that still reaches drawing, highlights and study', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'en' });
  await open('biology.pdf');
  const bar = await p.evaluate(() => Array.from(document.querySelectorAll('#v-top button')).filter((b) => b.offsetParent).map((b) => b.getAttribute('aria-label')));
  assert(bar.length === 5 && bar.includes('Tools') && bar.includes('Reading options') && bar.includes('Search in document'), 'visible top bar ' + JSON.stringify(bar));
  const titleW = await p.evaluate(() => document.getElementById('v-title').getBoundingClientRect().width);
  assert(titleW > 60, 'the title has room to be read: ' + titleW);
  await p.click('#v-top .js-tools'); await p.waitForTimeout(200);
  const cats = await p.evaluate(() => Array.from(document.querySelectorAll('#opts-sheet .opt-group')).filter((g) => g.offsetParent).map((g) => g.querySelector('.opt-cat').textContent));
  assert(await p.isVisible('#opts-sheet') && JSON.stringify(cats) === JSON.stringify(['Mark up & study', 'Reading & view', 'Document & PDF tools', 'Your reading', 'Settings']), 'categories ' + JSON.stringify(cats));
  assert(await p.isVisible('#o-draw') && await p.isVisible('#o-study') && await p.isVisible('#o-more'), 'draw, study and all settings are in the sheet');
  await p.click('#o-hls', { timeout: 3000 }); await p.waitForTimeout(200);
  assert(!(await p.isVisible('#opts-sheet')) && await p.evaluate(() => !document.getElementById('an-sheet').classList.contains('hidden') || !document.getElementById('hl-sheet').classList.contains('hidden')), 'highlights list opens from Tools');
  await p.evaluate(() => { for (const id of ['an-sheet', 'hl-sheet']) { const s = document.getElementById(id); if (s) s.classList.add('hidden'); } });
  await p.click('#v-top .js-tools', { timeout: 3000 }); await p.click('#o-draw', { timeout: 3000 }); await p.waitForTimeout(300);
  assert(await p.isVisible('#draw-bar'), 'drawing opens from Tools');
  await p.evaluate(() => document.getElementById('dr-done').click()); await p.waitForTimeout(200);
  // the reading options panel is unchanged and still leads to the full sheet
  await p.click('#v-top .js-opts'); await p.waitForTimeout(150); assert(await p.isVisible('#qs-sheet'), 'reading options');
  await p.click('#qs-all'); assert(await p.isVisible('#opts-sheet'), 'all options reachable from reading options');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('V24: an empty shelf shows its own guide without tip cards on top of it', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await p.waitForTimeout(400);
  const s = await p.evaluate(() => ({ tips: document.querySelectorAll('#lib-sugg .sg').length, hidden: document.getElementById('lib-sugg').classList.contains('hidden') }));
  assert(s.tips === 0 && s.hidden, 'no tips over the empty state ' + JSON.stringify(s));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('V24: DOCX export is a valid Word file that Pagae itself (mammoth) reads back with headings, lists, table, callout, link and picture', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await mk(p, { title: 'Word <me>' }); await p.waitForTimeout(300);
  await p.evaluate(async () => {
    const s = Lumen.nbedit.state, pg = s.nb.pages[0], cv = document.createElement('canvas'); cv.width = 40; cv.height = 30; cv.getContext('2d').fillRect(0, 0, 40, 30);
    const img = await new Promise((r) => cv.toBlob(r, 'image/webp')); const att = Lumen.nb.attach(s.nb, img, 'dot.webp', { w: 40, h: 30 });
    pg.title = 'Intro & more'; pg.blocks = [Lumen.nb.blk('h1', 'Big idea'), Lumen.nb.blk('p', 'Plain <b>bold</b> <i>it</i> <span class="tc1">red</span> &lt;tag&gt;'), Lumen.nb.blk('ul', 'First point'), Lumen.nb.blk('ol', 'Step one'), Lumen.nb.blk('ol', 'Step two'), Lumen.nb.blk('todo', 'Done thing', { ck: true }),
      Lumen.nb.blk('callout', 'Remember <b>this</b>', { ic: '✅' }), Lumen.nb.blk('quote', 'A quote'), Lumen.nb.blk('code', 'let x = 1 < 2'), Lumen.nb.blk('hr'), Lumen.nb.blk('table', '', { rows: [['A', 'B'], ['1', '<script>x</script>2']] }),
      Lumen.nb.blk('img', '', { att, cap: 'A dot' }), Lumen.nb.blk('link', 'Pagae site', { url: 'https://example.com/?a=1&b=2' }), Lumen.nb.blk('p', 'See <a href="#page:zz">there</a>')];
    Lumen.nbedit.render();
  });
  const out = await p.evaluate(async () => {
    const sent = []; const orig = Lumen.native.sendFile; Lumen.native.sendFile = async (b, name, mime) => { sent.push({ name, mime, blob: b }); return true; };
    const s = Lumen.nbedit.state; Lumen.nbhub.exportSheet(s.rec, null, s.nb); await new Promise((r) => setTimeout(r, 150));
    const btn = Array.from(document.querySelectorAll('#ls-body [data-f]')).find((b) => b.textContent === 'Word (DOCX)'); btn.click(); document.querySelector('#ls-body [data-x="download"]').click(); await new Promise((r) => setTimeout(r, 1500));
    Lumen.native.sendFile = orig; const f = sent[0]; if (!f) return null;
    const z = Lumen.album._zip, list = await z.zipList(f.blob), parts = {};
    for (const n of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels', 'docProps/core.xml']) { const e = list.get(n); const t = e ? await (await z.entry(f.blob, e)).text() : null; parts[n] = t == null ? 'missing' : (new DOMParser().parseFromString(t, 'application/xml').querySelector('parsererror') ? 'bad xml' : 'ok'); }
    const media = Array.from(list.keys()).filter((k) => k.startsWith('word/media/'));
    if (!window.mammoth) await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'vendor/mammoth.browser.min.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
    const r = await window.mammoth.convertToHtml({ arrayBuffer: await f.blob.arrayBuffer() });
    return { name: f.name, mime: f.mime, parts, media, html: r.value };
  });
  assert(out && /\.docx$/.test(out.name) && out.mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'file ' + JSON.stringify(out && { name: out.name, mime: out.mime }));
  assert(Object.values(out.parts).every((v) => v === 'ok'), 'every part is well-formed XML ' + JSON.stringify(out.parts));
  assert(out.media.length === 1 && /\.png$/.test(out.media[0]), 'the WebP picture became one PNG ' + JSON.stringify(out.media));
  const h = out.html;
  assert(h.includes('<h1>Intro &amp; more</h1>') && h.includes('<h2>Big idea</h2>'), 'headings ' + h.slice(0, 300));
  assert(h.includes('<strong>bold</strong>') && h.includes('<em>it</em>') && h.includes('red') && h.includes('&lt;tag&gt;'), 'inline marks and escaped text');
  assert(h.includes('First point') && h.includes('1.') && h.includes('Step two') && h.includes('☑'), 'lists and to-dos');
  assert(h.includes('✅') && h.includes('Remember') && h.includes('A quote') && h.includes('let x = 1 &lt; 2'), 'callout, quote, code');
  assert(/<table>[\s\S]*A[\s\S]*B[\s\S]*1[\s\S]*2[\s\S]*<\/table>/.test(h) && !h.includes('<script'), 'table, sanitized');
  assert(/<img [^>]*src="data:image\/png;base64,/.test(h) && h.includes('A dot'), 'picture and caption ' + h.replace(/base64,[^"]+/g, 'B64').slice(0, 1500));
  assert(h.includes('href="https://example.com/?a=1&amp;b=2"') && !h.includes('#page:zz'), 'web link kept, in-app link dropped');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('V24: every new line is translated in all 12 languages', async () => {
  const fs = require('fs'), path = require('path');
  const keys = ['Tools', 'Mark up & study', 'Reading & view', 'Document & PDF tools', 'Your reading', 'Draw & annotate', 'Pen, shapes, text boxes, pictures, signatures and extra pages on the PDF.', 'Highlights & notes', 'Everything you marked in this book, in one list. Tap one to go to its page.', 'Open a book, tap Tools and choose Study mode.', 'Tools → Paper & page look. PDFs open in their original colours by default.', 'No annotations yet. In the PDF viewer, select text to highlight it, or open Tools → Draw & annotate for pens, shapes and sticky notes.', 'A Word document with headings, lists, tables and pictures. Edit it in Word, Google Docs or LibreOffice.'];
  const miss = [];
  for (const c of ['tr', 'de', 'es', 'fr', 'it', 'pt', 'ru', 'ar', 'hi', 'ja', 'ko', 'zh']) {
    const s = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'js', 'i18n', c + '.js'), 'utf8'); const d = JSON.parse(s.slice(s.indexOf('={', 40) + 1).replace(/;\s*$/, ''));
    for (const k of keys) if (!d[k] || d[k] === k) miss.push(c + ':' + k);
  }
  assert(miss.length === 0, 'missing ' + miss.join(' | '));
});

test('V24: a notebook block can be dragged by its handle to a new place; the move is one undo step and a tap still opens the menu', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  await mk(p, { title: 'Drag' }); await p.waitForTimeout(300);
  await p.evaluate(() => { const s = Lumen.nbedit.state; s.nb.pages[0].blocks = ['One', 'Two', 'Three', 'Four'].map((t) => Lumen.nb.blk('p', t)); Lumen.nbedit.render(); });
  const order = () => p.evaluate(() => Lumen.nbedit.state.nb.pages[0].blocks.map((b) => Lumen.nb.plain(b.x)).join(','));
  const h = await p.evaluate(() => { const hs = document.querySelectorAll('#nb-page .nb-b .nb-h'), a = hs[0].getBoundingClientRect(), z = document.querySelectorAll('#nb-page .nb-b')[2].getBoundingClientRect(); return { x: a.x + a.width / 2, y: a.y + a.height / 2, ty: z.y + z.height * 0.75 }; });
  await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x, h.y + 12, { steps: 3 }); await p.mouse.move(h.x, h.ty, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(250);
  assert(await order() === 'Two,Three,One,Four', 'dragged below the third block: ' + await order());
  assert(!(await p.isVisible('#ls-sheet')) && await p.evaluate(() => !document.querySelector('#nb-page .nb-drag, #nb-page .nb-drop-before, #nb-page .nb-drop-after')), 'no menu opened by the drag and no leftovers');
  await p.evaluate(() => Lumen.nbedit.undo()); await p.waitForTimeout(100);
  assert(await order() === 'One,Two,Three,Four', 'one undo step: ' + await order());
  await p.click('#nb-page .nb-b .nb-h'); await p.waitForTimeout(200);
  const menu = await p.evaluate(() => Array.from(document.querySelectorAll('#ls-body [data-x], #ls-body [data-o], #ls-body button')).map((b) => b.textContent.trim()).join('|'));
  assert(/Move up/.test(menu) && /Move down/.test(menu), 'a tap opens the block menu with Move up / Move down: ' + menu.slice(0, 200));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
