/* Pagae 3.0: the EPUB regression set (tests/epub_cases.js). Each book is opened through the same door as a user's file, every
 * page is drawn, and the test asks three things: is any page blank, does any structural text show, is each picture there. */
'use strict';
const { test, assert } = require('../run');
const E = require('../epub_cases');

/** opens the bytes and draws every page small: { type, count, text, pages: [{ink, px}] } or { error } */
const probe = async (b64) => {
  const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  let s; try { s = await Lumen.openBook(new Blob([u]), 'x.epub'); } catch (e) { return { error: String(e && e.message) }; }
  const out = { type: s.type, comic: !!s.comic, count: s.count, title: s.title, broken: s.broken ? s.broken.length : 0, text: '', pages: [] };
  for (let i = 0; i < Math.min(s.count, 40); i++) {
    out.text += (await s.text(i)) + '\n';
    const c = await s.render(i, 300), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let ink = 0; const r0 = d[4 * (2 * c.width + 2)], g0 = d[4 * (2 * c.width + 2) + 1], b0 = d[4 * (2 * c.width + 2) + 2];
    for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - r0) + Math.abs(d[k + 1] - g0) + Math.abs(d[k + 2] - b0) > 60) ink++;
    const m = 4 * (Math.floor(c.height * 0.5) * c.width + Math.floor(c.width * 0.5)); out.pages.push({ ink, px: [d[m], d[m + 1], d[m + 2]], a: c.width / c.height });
  }
  if (s.close) s.close(); return out;
};
const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 60;

let shared = null;
for (const [name, k] of Object.entries(E.CASES)) test('EPUB set · ' + name, async ({ boot }) => {
  shared = shared || await boot(); const r = await shared.p.evaluate(probe, (await E.pack(k.files)).toString('base64'));
  if (k.error) { assert(r.error && k.error.test(r.error), 'a clear error is expected, got ' + JSON.stringify(r).slice(0, 200)); return; }
  assert(!r.error, 'opens, got: ' + r.error);
  const blank = r.pages.map((p, i) => (p.ink < 8 ? i + 1 : 0)).filter(Boolean); assert(!blank.length, `blank pages ${blank} of ${r.count}`);
  for (const w of k.has || []) assert(r.text.includes(w), 'has "' + w + '": ' + r.text.slice(0, 160));
  for (const w of k.not || []) assert(!r.text.includes(w), 'must not show "' + w + '": ' + r.text.slice(0, 160));
  if (k.colors) { const want = k.colors === 4 ? E.COLORS : k.colors; assert(r.count === want.length, `${want.length} pages, got ${r.count}`); want.forEach((c, i) => c && assert(near(r.pages[i].px, c), `page ${i + 1} colour ${r.pages[i].px} is not ${c}`)); }
  if (k.pages) assert(r.count === k.pages, `${k.pages} pages, got ${r.count}`);
  if (k.broken) assert(r.broken === k.broken, `reports ${k.broken} missing pictures, got ${r.broken}`);
});

test('EPUB: a long book opens, keeps its chapters and its page numbers', async ({ boot }) => {
  shared = shared || await boot(); const b64 = (await E.pack(E.large(60, 60))).toString('base64');
  const r = await shared.p.evaluate(async (b) => { const u = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), t0 = performance.now(), s = await Lumen.openBook(new Blob([u]), 'x.epub'), ms = performance.now() - t0; let t = ''; for (let i = 0; i < s.count; i++) t += await s.text(i); return { ms: Math.round(ms), count: s.count, ends: [1, 30, 60].every((n) => t.includes('bolumsonu' + n)) }; }, b64);
  console.log('       ' + r.count + ' pages set in ' + r.ms + ' ms (this computer)'); assert(r.ends && r.count > 300, JSON.stringify(r));
});

test('Comic files: a download that stopped early keeps its whole pages; a RAR and a cut EPUB say what is wrong', async ({ boot }) => {
  shared = shared || await boot(); const JSZip = require('../../web/vendor/jszip.min.js'), z = new JSZip(); for (let n = 1; n <= 12; n++) z.file(`s/${n}.png`, E.page(E.COLORS[n % 4], 300, 450)); z.file('__MACOSX/._1.png', 'x');
  const full = await z.generateAsync({ type: 'nodebuffer', compression: 'STORE' }), open = (b) => shared.p.evaluate(async (x) => { try { const s = await Lumen.openBook(new Blob([Uint8Array.from(atob(x), (c) => c.charCodeAt(0))]), 'x.cbz'); await s.render(s.count - 1, 200); return { type: s.type, count: s.count, comic: s.comic, rec: s.recovered, a: s.aspect }; } catch (e) { return { error: e.message }; } }, b.toString('base64'));
  const a = await open(full); assert(a.count === 12 && a.comic && Math.abs(a.a - 2 / 3) < 0.01, JSON.stringify(a));
  const b = await open(full.subarray(0, Math.floor(full.length * 0.6))); assert(b.rec && b.count >= 4 && b.count < 12, 'cut file ' + JSON.stringify(b));
  const c = await open(Buffer.from('Rar!\x1a\x07\x01\x00aaaaaaaa')); assert(/RAR|CBR/.test(c.error || ''), JSON.stringify(c));
  const d = await open((await E.pack(E.CASES['comic: plain img pages'].files)).subarray(0, 120)); assert(d.error && d.error.length > 20, JSON.stringify(d));
});
