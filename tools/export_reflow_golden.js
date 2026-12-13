#!/usr/bin/env node
/* Runs the web reading mode's own text rebuilding (web/js/reflow.js: extractAll and profileOf - columns, lines, paragraphs,
 * headings, running headers/footers and page numbers, paragraphs joined over page breaks, the document kind) on synthetic
 * documents given to it as pdf.js would, and writes what it produces, so the Kotlin port (reading/ReflowCore.kt) can be
 * compared value by value (android/app/src/test/resources/reflow_golden.json). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const el = () => ({ classList: { add() {}, remove() {}, toggle() {}, contains: () => true }, style: { setProperty() {} }, addEventListener() {}, setAttribute() {}, querySelector: () => el(), appendChild() {}, replaceChildren() {} });
global.document = { getElementById: () => el(), createElement: () => el(), addEventListener() {}, createDocumentFragment: () => el() };
global.window = { Lumen: { app: { hooks: {}, store: { get: (k, d) => d, set() {} }, toast() {} }, tts: { stop() {}, voices: async () => [] }, i18n: { t: (e) => e, code: () => 'en' } }, addEventListener() {} };
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
require(path.join(root, 'web/js/reflow.js')); const R = global.window.Lumen.reflow;

// ---- synthetic documents ---------------------------------------------------------------------------------------------
const CW = 0.5;                                                   // character width as a fraction of the font size
const words = 'kuantum mekaniği atom altı parçacıkların davranışını açıklar belirsizlik ilkesi konum ve momentumun aynı anda kesin bilinemeyeceğini söyler ışık hem dalga hem parçacık gibi davranır ölçüm yapıldığında dalga fonksiyonu çöker süperpozisyon bir sistemin aynı anda birden çok durumda bulunabilmesidir'.split(' ');
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
function sentence(n) { const w = []; for (let i = 0; i < n; i++) w.push(words[Math.floor(rnd() * words.length)]); const s = w.join(' '); return s[0].toUpperCase() + s.slice(1) + '.'; }
/** lays a paragraph into lines of at most [width] points; items are words (as pdf.js often gives runs) */
function lay(page, text, x0, width, y, fsz, opt = {}) {
  const ws = text.split(' '), lines = []; let cur = [], len = 0, first = true;
  for (const w of ws) { const add = (cur.length ? 1 : 0) + w.length; const lim = (width - (first && opt.indent ? fsz * 2 : 0)) / (fsz * CW); if (len + add > lim && cur.length) { lines.push({ ws: cur, first }); first = false; cur = []; len = 0; } cur.push(w); len += (cur.length > 1 ? 1 : 0) + w.length; }
  if (cur.length) lines.push({ ws: cur, first });
  for (const [li, l] of lines.entries()) {
    let x = x0 + (l.first && opt.indent ? fsz * 2 : 0);
    if (opt.hyphen && li < lines.length - 1 && l.ws.length > 3) { const last = l.ws[l.ws.length - 1]; if (last.length > 6) { const cut = Math.floor(last.length / 2); l.ws[l.ws.length - 1] = last.slice(0, cut) + '-'; lines[li + 1].ws.unshift(last.slice(cut)); } }
    for (const w of l.ws) { const wd = w.length * fsz * CW; page.items.push({ str: w, transform: [fsz, 0, 0, fsz, x, y], width: wd, height: fsz }); x += wd + fsz * CW; }
    y -= fsz * (opt.lh || 1.45);
  }
  return y;
}
function newPage(W, H) { return { W, H, items: [] }; }
function chrome(pg, n, title) { // running header and page number
  pg.items.push({ str: title, transform: [9, 0, 0, 9, 60, pg.H - 24], width: title.length * 4.5, height: 9 });
  pg.items.push({ str: String(n), transform: [9, 0, 0, 9, pg.W / 2, 22], width: 9, height: 9 });
}
function book() { // a book: headings, indented paragraphs, hyphens, a paragraph running over the page break, header/footer
  const pages = []; let carry = null;
  for (let n = 1; n <= 6; n++) {
    const pg = newPage(595, 842); chrome(pg, n, 'Kuantum Fiziğine Giriş — Bölüm ' + Math.ceil(n / 3)); let y = 780;
    if (n % 3 === 1) { pg.items.push({ str: n + '. Bölüm: Dalga ve Parçacık', transform: [22, 0, 0, 22, 60, y], width: 22 * 14, height: 22 }); y -= 50; pg.items.push({ str: 'Giriş', transform: [15, 0, 0, 15, 60, y], width: 15 * 3, height: 15 }); y -= 30; }
    if (carry) { y = lay(pg, carry, 60, 475, y, 11, { hyphen: true }) - 8; carry = null; }
    while (y > 140) { y = lay(pg, sentence(14) + ' ' + sentence(18) + ' ' + sentence(9), 60, 475, y, 11, { indent: true, hyphen: true }) - 8; }
    if (n === 2 || n === 4) { const t = sentence(16); const half = t.split(' '); const a = half.slice(0, 9).join(' '), b = half.slice(9).join(' '); lay(pg, a.replace(/\.$/, ''), 60, 475, y, 11, {}); carry = b.toLowerCase(); }
    pages.push(pg);
  }
  return pages;
}
function paper() { // two columns, a title across the top
  const pages = [];
  for (let n = 1; n <= 3; n++) {
    const pg = newPage(612, 792); chrome(pg, n, 'Journal of Light, Vol. 3');
    let y = 730; if (n === 1) { pg.items.push({ str: 'Interference of single photons', transform: [18, 0, 0, 18, 140, y], width: 18 * 15, height: 18 }); y -= 40; }
    for (const x0 of [54, 320]) { let yy = y; while (yy > 90) yy = lay(pg, sentence(12) + ' ' + sentence(10), x0, 238, yy, 9.5, { lh: 1.3 }) - 9; }
    pages.push(pg);
  }
  return pages;
}
function slides() { const pages = []; for (let n = 1; n <= 5; n++) { const pg = newPage(960, 540); pg.items.push({ str: 'Slayt ' + n + ': Işık', transform: [32, 0, 0, 32, 60, 460], width: 32 * 5, height: 32 }); lay(pg, '• ' + sentence(5), 80, 800, 380, 20, {}); lay(pg, '• ' + sentence(4), 80, 800, 330, 20, {}); pages.push(pg); } return pages; }
function contract() { const pages = []; for (let n = 1; n <= 3; n++) { const pg = newPage(595, 842); let y = 780; for (let k = 1; k <= 7; k++) { y = lay(pg, 'Madde ' + (n * 10 + k) + '. ' + sentence(10), 60, 475, y, 10.5, {}) - 10; } pg.items.push({ str: 'watermark', transform: [0, 40, -40, 0, 300, 300], width: 200, height: 40 }); pages.push(pg); } return pages; }
function scanned() { return [newPage(595, 842), newPage(595, 842), newPage(595, 842)]; }

function fakeDoc(pages) {
  return { numPages: pages.length, getPage: async (n) => { const p = pages[n - 1]; return { getViewport: () => ({ width: p.W, height: p.H }), getTextContent: async () => ({ items: p.items }) }; } };
}
(async () => {
  const out = { docs: [] };
  for (const [name, make] of [['book', book], ['paper', paper], ['slides', slides], ['contract', contract], ['scanned', scanned]]) {
    seed = 11 + name.length; const pages = make(); const doc = fakeDoc(pages);
    const all = await R.extractAll(doc, () => {}, () => false); const prof = await R.profileOf(doc);
    out.docs.push({ name, pages: pages.map((p) => ({ W: p.W, H: p.H, items: p.items.map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, fs: Math.hypot(i.transform[0], i.transform[1]) || i.height || 10, v: Math.abs(i.transform[1]) > Math.abs(i.transform[0]) * 0.5 })) })),
      paras: all.paras, cols: all.pages.map((p) => p.cols), words: all.pages.map((p) => p.words), kind: prof.kind });
  }
  const dst = path.join(root, 'android/app/src/test/resources/reflow_golden.json'); fs.writeFileSync(dst, JSON.stringify(out));
  console.log('wrote', dst, out.docs.map((d) => `${d.name}: ${d.paras.length} paragraphs, ${d.kind}, cols ${d.cols.join('')}`).join(' | '));
  console.log(out.docs[0].paras.slice(0, 6).map((p) => `[p${p.p} h${p.h}] ${p.t.slice(0, 70)}`).join('\n'));
})();
