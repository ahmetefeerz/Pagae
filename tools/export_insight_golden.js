#!/usr/bin/env node
/* Runs the web reader's PDF comparison (web/js/compare.js: sentences, diff) and concept map (web/js/conceptmap.js: build,
 * assemble) on fixed texts, for insight/CompareCore.kt and insight/ConceptCore.kt
 * (android/app/src/test/resources/insight_golden.json). The functions are cut out of the files as they are. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
global.window = { Lumen: {} }; global.document = { getElementById: () => null }; global.localStorage = { getItem: () => null, setItem() {} };
require(path.join(root, 'web/js/efai.js')); const E = global.window.Lumen.Efai;
const src = (f) => fs.readFileSync(path.join(root, 'web/js', f), 'utf8');
const cut = (s, from, to) => { const a = s.indexOf(from); const b = s.indexOf(to, a + from.length); if (a < 0 || b < 0) throw new Error('not found: ' + from); return s.slice(a, b); };
const cp = src('compare.js'), cmS = src('conceptmap.js');
const C = new Function(cut(cp, 'const sentences =', '/** LCS') + cut(cp, 'function diff(', 'const head =') + 'return { sentences, diff };')();
const M = new Function('L', 'A', 'T', 'tick', cut(cmS, 'const XSTOP =', 'const cm =') + 'const cm = { epoch: 0, ov: null, auto: null, sel: null };' + cut(cmS, 'async function build(', '// ---- manual edits') + cut(cmS, 'const ekey =', 'function draw(') + 'return { build, assemble, cm };')(
  { Efai: E }, {}, (en) => en, () => Promise.resolve());

let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const TR = 'Kuantum fiziği maddenin ve enerjinin en küçük ölçeklerdeki davranışını inceler. Dalga fonksiyonu bir parçacığın olasılık dağılımını tanımlar. Ölçüm yapıldığında dalga fonksiyonu çöker ve parçacık belirli bir konumda bulunur. Belirsizlik ilkesine göre konum ve momentum aynı anda kesin olarak bilinemez. Süperpozisyon ilkesi bir sistemin birden çok durumda aynı anda bulunabileceğini söyler. Dolanıklık iki parçacığın uzaktayken bile bağlı kalmasıdır. Enerji seviyeleri atomlarda kesiklidir ve fotonlar bu seviyeler arasında geçişlerde salınır. İstanbul Üniversitesi öğrencileri ışığın çift yarık deneyini tekrarladı. Işık hem dalga hem parçacık gibi davranır. Elektronlar da girişim deseni oluşturur. Schrödinger denklemi dalga fonksiyonunun zamanla nasıl değiştiğini anlatır. Atom çekirdeği proton ve nötronlardan oluşur. 1925 yılında Heisenberg matris mekaniğini geliştirdi. “Gözlem” kavramı kuantum kuramında merkezi bir yer tutar.';
const EN = 'Photosynthesis converts light energy into chemical energy inside chloroplasts. Chlorophyll absorbs mostly blue and red light. The light reactions produce oxygen, ATP and NADPH. The Calvin cycle uses ATP and NADPH to fix carbon dioxide into sugars. Stomata control the exchange of gases between leaves and air. Water moves from the roots to the leaves through the xylem. Plants growing in shade have larger leaves and more chlorophyll. Temperature changes the speed of enzyme reactions in the cycle. In 1771 Joseph Priestley showed that plants restore air. Leaves are arranged to catch as much light as possible. Roots absorb water and minerals from the soil. Sugars travel through the phloem to growing tissues.';
const split = (t) => t.split(/(?<=\.)\s+/);
function pagesOf(text, n, mix) { const s = split(text); const out = []; for (let p = 0; p < n; p++) { let page = ''; for (let k = 0; k < 6; k++) page += s[Math.floor(rnd() * s.length)] + (rnd() < 0.15 ? '\n\n' : ' '); if (mix) page += ' ' + mix[p % mix.length]; out.push(page); } return out; }
const out = { compare: [], cmap: [] };
for (const [txt, n] of [[TR, 6], [EN, 5], [TR + ' ' + EN, 8]]) {
  const a = pagesOf(txt, n), b = a.map((p, i) => (i % 3 === 1 ? p.replace(/\. /, '. Yeni eklenen bir cümle burada duruyor. ') : i % 4 === 2 ? p.slice(p.indexOf('. ') + 2) : p));
  const sa = C.sentences(a), sb = C.sentences(b), d = C.diff(sa, sb);
  out.compare.push({ a, b, sa: sa.map((s) => [s.t, s.k, s.p]), sb: sb.length, onlyA: d.onlyA.map((s) => [s.t, s.p]), onlyB: d.onlyB.map((s) => [s.t, s.p]), same: d.same });
}
(async () => {
  for (const [txt, n] of [[TR, 12], [EN, 9], [TR, 3], [EN + ' ' + TR, 20]]) {
    const pages = pagesOf(txt, n); const srcO = { count: pages.length, text: async (i) => pages[i] };
    const r = await M.build(srcO, 0, () => {}); const cm = M.cm; cm.auto = r;
    const k0 = r.nodes.length ? 'k:' + r.nodes[0].c.k : '', k1 = r.nodes.length > 1 ? 'k:' + r.nodes[1].c.k : '', k2 = r.nodes.length > 2 ? 'k:' + r.nodes[2].c.k : '';
    const ov = { add: [{ id: 'm:1', label: 'Benim fikrim', x: 500, y: 700 }], links: [['m:1', k0]], unlink: r.edges.length ? [M_ekey(r)] : [], del: [k2], ren: { [k1]: 'Yeni ad' }, pos: { [k0]: [300, 400] } };
    cm.ov = ov; M.assemble();
    out.cmap.push({ pages, nodes: r.nodes.map((nd) => ({ k: nd.c.k, label: nd.c.label, x: nd.x, y: nd.y, r: nd.r, score: nd.c.score })), edges: r.edges.map((e) => [e.a, e.b, e.w]), ov,
      assembled: { nodes: cm.nodes.map((nd) => [nd.id, nd.c.label, nd.x, nd.y, nd.r, !!nd.manual]), edges: cm.edges.map((e) => [e.a, e.b, e.w, !!e.manual]) } });
  }
  fs.writeFileSync(path.join(root, 'android/app/src/test/resources/insight_golden.json'), JSON.stringify(out));
  console.log('ok compare', out.compare.map((c) => c.onlyA.length + '/' + c.onlyB.length + '/' + c.same).join(' '), 'cmap', out.cmap.map((c) => c.nodes.length + 'n' + c.edges.length + 'e').join(' '));
})();
function M_ekey(r) { const a = 'k:' + r.nodes[r.edges[0].a].c.k, b = 'k:' + r.nodes[r.edges[0].b].c.k; return a < b ? a + '|' + b : b + '|' + a; }
