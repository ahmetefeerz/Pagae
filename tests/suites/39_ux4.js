/* Pagae 4.0 redesign: five tabs, a home that never dead-ends, the Create page, one "+" sheet, the tools grid, the Efai panel, the short welcome. */
const fs = require('fs'), path = require('path');
const { test, assert } = require('../run');
const ROOT = path.join(__dirname, '../..');
const tab = (p, t) => p.evaluate((x) => Lumen.hub.setTab(x), t);
const sample = async (p) => { await p.evaluate(() => { Lumen.sampleBook.open(); }); await p.waitForFunction(() => Lumen.app.current && Lumen.app.active() && Lumen.app.active().src, null, { timeout: 25000 }); };

test('4.0 tabs: five places, and Notes, Study and Profile keep working under them with a way back', async ({ boot }) => {
  const { ctx, p, errors } = await boot();
  assert(await p.evaluate(() => [...document.querySelectorAll('#bnav [data-t]')].map((b) => b.dataset.t).join()) === 'home,library,efai,create,social', 'the five tabs');
  const lit = () => p.evaluate(() => [...document.querySelectorAll('#bnav [data-t]')].filter((b) => b.classList.contains('on') || b.getAttribute('aria-selected') === 'true').map((b) => b.dataset.t).join());
  await tab(p, 'notes'); await p.waitForSelector('.nh-acts, #hub h1'); assert(await lit() === 'create', 'notes light Create: ' + await lit()); await p.click('#hub .hb-back'); await p.waitForSelector('.cr-kinds');
  await tab(p, 'study'); assert(await lit() === 'home', 'study lights Home'); await p.click('#hub .hb-back'); await p.waitForSelector('.hb-acts');
  await tab(p, 'profile'); await p.waitForSelector('#prof-sheet:not(.hidden)'); assert(await p.isVisible('#pf-tour'), 'with the full tour');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('4.0 home and study with an empty shelf: every card leads somewhere, study starts from the sample book without asking how to read', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode: 'ask' }); await tab(p, 'home'); await p.waitForSelector('.hb-acts');
  assert(await p.locator('#hub .hb-acts button').count() === 4, 'four quick actions'); assert(await p.isHidden('#add'), 'no second add button while the shelf is empty');
  await p.click('#hub .hb-due'); await p.waitForSelector('#hub [data-go="studysample"]'); assert(await p.isVisible('#hub [data-go="file"]'), 'or a file of their own');
  await p.click('#hub [data-go="studysample"]'); await p.waitForFunction(() => Lumen.app.current && !document.getElementById('study-sheet').classList.contains('hidden'), null, { timeout: 25000 });
  assert(/bu kitap/i.test(await p.textContent('#study-sheet')) || !/PDF/.test(await p.textContent('#study-sheet h2')), 'speaks of a book'); assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('4.0 Create page: every kind goes to the document editor, a failure is said, own documents are listed', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await tab(p, 'create'); await p.waitForSelector('.cr-kinds');
  const kinds = await p.evaluate(async () => { window.__k = []; Lumen.pgd = Lumen.pgd || {}; const was = Lumen.pgd.app; Lumen.pgd.app = Object.assign({}, was, { create: async (o) => { window.__k.push(o.kind); } }); for (const b of [...document.querySelectorAll('#hub [data-new]')]) { b.click(); await new Promise((r) => setTimeout(r, 30)); } return window.__k; });
  for (const k of ['efai', 'blank', 'book', 'slides', 'lesson', 'film', 'import']) assert(kinds.includes(k), k + ' missing: ' + kinds);
  await p.evaluate(() => { Lumen.pgd.app.create = async () => { throw new Error('x'); }; console.error = () => {}; document.querySelector('#hub [data-new="blank"]').click(); }); await p.waitForFunction(() => /açılamadı/.test(document.querySelector('.toast') ? document.querySelector('.toast').textContent : ''));
  await p.evaluate(async () => { await Lumen.app.db.put({ id: 'd1', type: 'pagae', title: 'Yaz defterim', count: 3, last: 0, added: 1, opened: 2, data: new Blob(['x']) }); await Lumen.hub.create(); }); await p.waitForFunction(() => /Yaz defterim/.test(document.getElementById('hub').textContent));
  assert(await p.evaluate(() => Lumen.library.typeLabel({ type: 'pagae' })) === 'PAGAE', 'label'); assert(await p.evaluate(() => /\.pagae/.test(document.getElementById('picker').accept)), 'the picker takes .pagae');
  assert(await p.evaluate(() => Lumen.share.fileName('Yaz', Lumen.share.kind({ type: 'pagae' }).ext)) === 'Yaz.pagae', 'file name');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('4.0 "+" sheet: files, new documents, notebooks, scan and album in one list', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await p.click('#empty-add'); await p.waitForSelector('.add-kinds');
  const ids = await p.evaluate(() => [...document.querySelectorAll('#ls-body [data-add]')].map((b) => b.dataset.add));
  for (const k of ['file', 'doc:blank', 'doc:book', 'doc:slides', 'doc:lesson', 'doc:film', 'doc:efai', 'scan', 'album', 'quick']) assert(ids.includes(k), k + ' missing: ' + ids);
  assert(ids.includes('samples') === await p.evaluate(() => !!(Lumen.pgd && Lumen.pgd.app && Lumen.pgd.app.samples)), 'samples only when they exist'); assert(new Set(ids).size === ids.length, 'nothing twice');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('4.0 reading question: asked once, remembered by default', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ ls: { 'lumen.pdfMode': '' } }); assert(await p.evaluate(() => document.getElementById('mode-remember').checked), 'the switch is on'); assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('4.0 tools: a grid with a picture for each tool, the last used first, search kept', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await sample(p); await p.evaluate(() => Lumen.app.openOpts()); await p.waitForTimeout(250);
  const g = await p.evaluate(() => { const v = [...document.querySelectorAll('#opts-sheet .opt[id]')].filter((e) => e.checkVisibility()); const a = v[0].getBoundingClientRect(), b = v[1].getBoundingClientRect(); return { n: v.length, no: v.filter((e) => !e.querySelector('.ot-i, x-ob')).map((e) => e.id), row: Math.abs(a.top - b.top) < 2, small: v.filter((e) => e.getBoundingClientRect().height < 48).map((e) => e.id) }; });
  assert(g.n > 8 && !g.no.length && g.row && !g.small.length, JSON.stringify(g));
  await p.evaluate(() => localStorage.setItem('pagae.toollast', '[]')); await p.fill('#ot-q', 'odak'); await p.waitForTimeout(150); assert(await p.evaluate(() => [...document.querySelectorAll('#opts-sheet .opt[id]')].filter((e) => e.checkVisibility()).length) <= 2, 'search narrows');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('4.0 Efai in the book: the black hole look, plain words, Report only under answers', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await sample(p); await p.evaluate(() => { Lumen.app.chat.open({ kind: 'page', sel: '' }); }); await p.waitForTimeout(700);
  assert(await p.isVisible('#ch-bh') && /EFAI/i.test(await p.textContent('#chat-sheet h2')), 'the hole behind the panel');
  const t = await p.innerText('#chat-sheet'); assert(!/Groq|token|model/i.test(t), 'no machinery in the text: ' + t.slice(0, 300)); assert(await p.locator('#ch-log .hello [class*=rep]').count() === 0, 'no Report under the greeting'); assert(await p.locator('#chat-sheet #ch-native').count() === 0, 'the trial switch lives in Settings');
  assert(await p.evaluate(() => { const c = document.querySelector('.chat-card').getBoundingClientRect(), s = document.getElementById('ch-send').getBoundingClientRect(); return s.width >= 44 && s.height >= 44 && s.bottom <= innerHeight && c.height > innerHeight * .8; }), 'fits the screen');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('4.0 welcome: four short pages with the language, the full tour only when asked for', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await p.evaluate(() => Lumen.onboard.welcome()); await p.waitForSelector('#tour [data-lang]'); assert(await p.locator('#tour .tr-dots button').count() === 4, 'four pages');
  for (let i = 0; i < 3; i++) { await p.click('#tour [data-n=next]'); await p.waitForTimeout(380); assert(await p.evaluate(() => { const r = document.querySelector('#tour .tr-art').getBoundingClientRect(); return r.width > 180 && r.height > 120; }), 'drawing ' + i); }
  await p.click('#tour [data-go=done]'); await p.waitForSelector('#tour', { state: 'detached' }); await p.evaluate(() => Lumen.onboard.start()); await p.waitForSelector('#tour'); assert(await p.locator('#tour .tr-dots button').count() > 8, 'the full tour is still whole');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('4.0 native tour drawings are the web ones, and the welcome strings exist in every language', async () => {
  const lf = (s) => s.replace(/\r\n/g, '\n'), res = path.join(ROOT, 'android/app/src/main/res');
  assert(lf(fs.readFileSync(path.join(ROOT, 'android/app/src/main/kotlin/com/ahmetefe/lumen/ui/TourArt.kt'), 'utf8')) === lf(require('../../tools/export_tour_art.js')), 'run node tools/export_tour_art.js');
  for (const d of fs.readdirSync(res).filter((x) => fs.existsSync(path.join(res, x, 'strings_native.xml')))) { const x = fs.readFileSync(path.join(res, d, 'strings_native.xml'), 'utf8'); for (const k of ['read', 'efai', 'create']) for (const e of ['t', 'd']) assert(x.includes(`name="tw_${k}_${e}"`), d + ' tw_' + k + '_' + e); }
});
test('4.0 right to left and large text: the new pages stay inside the screen', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'ar' }); await p.evaluate(() => document.documentElement.classList.add('bigtext'));
  for (const t of ['home', 'create', 'notes', 'study']) { await tab(p, t); await p.waitForTimeout(200); const bad = await p.evaluate(() => [...document.querySelectorAll('#hub button')].filter((e) => !e.closest('.hs-rail')).filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1); }).length); assert(!bad && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), t + ' overflows'); }
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('4.0 a language chosen anywhere arrives whole: the native tour, the short welcome and Settings', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' }); await tab(p, 'create'); await p.waitForSelector('.cr-kinds');
  await p.evaluate(() => Lumen.nativeTourBack('{"how":"done","lang":"ar","features":[]}')); await p.waitForFunction(() => document.documentElement.dir === 'rtl' && /مستند جديد/.test(document.getElementById('hub').textContent));
  await p.evaluate(() => Lumen.onboard.welcome()); await p.selectOption('#tour [data-lang]', 'de'); await p.waitForFunction(() => /Weiter/.test(document.querySelector('#tour [data-n=next]').textContent) && document.documentElement.dir === 'ltr');
  await p.evaluate(() => { const s = document.getElementById('lang-sel'); s.value = 'en'; s.onchange(); }); await p.waitForFunction(() => /New document/.test(document.getElementById('hub').textContent) && document.documentElement.lang === 'en');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('4.0 counts: a sentence with a number is whole in every language, for one and for many', async ({ boot }) => {
  const { ctx, p } = await boot(); const bad = await p.evaluate(async () => { const L = Lumen, out = [], KEYS = ['Moved to Recently deleted: {0}', 'Items: {0}', 'Pages: {0}', 'Visits: {0}', 'Notes and highlights imported: {0}']; for (const [c] of L.i18n.LANGS) { await L.i18n.set(c); const d = (L.i18nData || {})[c] || {}; for (const k of Object.keys(d)) if (/[a-z]\{\d\}/.test(k)) out.push(c + ' glued: ' + k); if (c !== 'en') for (const k of KEYS) if (!d[k] || !d[k].includes('{0}')) out.push(c + ' ' + k); } return out; });
  assert(!bad.length, bad.join('; ')); await ctx.close();
});
