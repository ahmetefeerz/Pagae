/* Pagae 2.0 reader: zooming in must not leave floating buttons on top of the text. */
const { test, assert } = require('../run');
const PDF = 'Kuantum Fiziğine Giriş.pdf';

test('Reader 2.0: while zoomed in, the Ask / pen / rotate buttons step aside; back at 100% they return', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'viewer' }); await open(PDF); await p.waitForTimeout(300);
  const st = () => p.evaluate(() => { const a = document.getElementById('ask-fab'), cs = getComputedStyle(a); return { zoomed: document.documentElement.classList.contains('zoomed'), hidden: a.classList.contains('hidden'), op: cs.opacity, pe: cs.pointerEvents }; });
  const before = await st(); assert(!before.zoomed && !before.hidden, 'ask visible at 100% ' + JSON.stringify(before));
  await p.evaluate(() => Lumen.app.viewer.setZoom(2.5, 200, 300)); await p.waitForTimeout(400);
  const z = await st(); assert(z.zoomed && z.op === '0' && z.pe === 'none', 'stepped aside when zoomed ' + JSON.stringify(z));
  await p.evaluate(() => Lumen.app.viewer.setZoom(1, 200, 300)); await p.waitForTimeout(400);
  const back = await st(); assert(!back.zoomed && back.op !== '0', 'back at 100% ' + JSON.stringify(back));
  await p.evaluate(() => Lumen.app.viewer.setZoom(3, 200, 300)); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(300);
  assert(!(await p.evaluate(() => document.documentElement.classList.contains('zoomed'))), 'closing the book clears it');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Library 2.0: a deleted book can be taken back from the message (Undo)', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'en' }); await open(PDF); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(600);
  const n0 = await p.evaluate(() => document.querySelectorAll('#shelf .card').length); assert(n0 > 0, 'books on the shelf');
  const id = await p.evaluate(() => document.querySelector('#shelf .card').dataset.id);
  await p.evaluate(() => document.querySelector('#shelf .card .kebab').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ls-body [data-a="del"]').click()); await p.waitForTimeout(500);
  const t = await p.evaluate(() => ({ shown: !document.getElementById('toast').classList.contains('hidden'), act: (document.querySelector('#toast .toast-act') || {}).textContent }));
  assert(t.shown && t.act === 'Undo', 'undo offered ' + JSON.stringify(t));
  assert(await p.evaluate((i) => Lumen.app.db.get(i).then((b) => !!b.deleted), id), 'moved to Recently deleted');
  await p.click('#toast .toast-act'); await p.waitForTimeout(600);
  assert(await p.evaluate((i) => Lumen.app.db.get(i).then((b) => !b.deleted), id), 'restored by Undo');
  assert(await p.evaluate(() => document.querySelectorAll('#shelf .card').length) === n0, 'back on the shelf');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

// the one place that knows the version is native.js; build.gradle must say the same
const VERSION = /L\.VERSION = '([\d.]+)'/.exec(require('fs').readFileSync(require('path').join(__dirname, '../../web/js/native.js'), 'utf8'))[1];
test('About shows the real version, not the old 1.0 placeholder', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const v = await p.evaluate(() => [document.getElementById('about-ver').textContent, Lumen.VERSION]);
  assert(v[0] === 'Pagae · v' + v[1] && v[1] === VERSION, 'about ' + JSON.stringify(v));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
