/* EPUB regression set: small books built in memory, each with one defect or feature seen in real files.
 * Every page picture is a solid colour with a black frame, so a test can tell which picture a page shows. */
'use strict';
const zlib = require('zlib'), path = require('path');
const JSZip = require(path.join(__dirname, '..', 'web', 'vendor', 'jszip.min.js'));

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (b) => { let c = 0xFFFFFFFF; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
/** a w x h PNG filled with [r,g,b] (left half) and [r2,g2,b2] (right half), black 4 px frame */
function png(w, h, a, b) {
  b = b || a; const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3, edge = x < 4 || y < 4 || x >= w - 4 || y >= h - 4, c = edge ? [0, 0, 0] : x < w / 2 ? a : b; raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; }
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const RED = [220, 30, 30], GREEN = [30, 180, 60], BLUE = [40, 70, 220], GOLD = [230, 170, 20];
const COLORS = [RED, GREEN, BLUE, GOLD];
const page = (c, w = 600, h = 900) => png(w, h, c);

const CONTAINER = (opf = 'OEBPS/content.opf') => `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="${opf}" media-type="application/oebps-package+xml"/></rootfiles></container>`;
const XHTML = (body, head = '<title>t</title>') => `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head>${head}</head><body>${body}</body></html>`;
/** items: [[id, href, type, props?]]; spine: [id | [id, attrs]] */
function OPF({ version = '3.0', items, spine, meta = '', title = 'Test', spineAttrs = '' }) {
  return `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="${version}" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="i">x</dc:identifier><dc:title>${title}</dc:title><dc:language>tr</dc:language>${meta}</metadata><manifest>${items.map(([id, href, type, props]) => `<item id="${id}" href="${href}" media-type="${type}"${props ? ` properties="${props}"` : ''}/>`).join('')}</manifest><spine${spineAttrs}>${spine.map((s) => Array.isArray(s) ? `<itemref idref="${s[0]}" ${s[1]}/>` : `<itemref idref="${s}"/>`).join('')}</spine></package>`;
}
const FIXED = '<meta property="rendition:layout">pre-paginated</meta>';
const H = 'application/xhtml+xml', P = 'image/png';
const four = (ext = 'png') => COLORS.map((c, i) => [`img/p${i + 1}.${ext}`, page(c)]);

async function pack(files) { const z = new JSZip(); for (const [n, d] of Object.entries(files)) z.file(n, d, n === 'mimetype' ? { compression: 'STORE' } : {}); return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }); }
const book = (files, opf = 'OEBPS/content.opf') => Object.assign({ mimetype: 'application/epub+zip', 'META-INF/container.xml': CONTAINER(opf) }, files);
/** a four-page picture book whose pages are made by [body](n); extra options as for OPF */
function comic(body, o = {}) {
  const f = {}, items = [], spine = [];
  COLORS.forEach((c, i) => { const n = i + 1; f[`OEBPS/${o.imgAt ? o.imgAt(n) : `img/p${n}.png`}`] = page(c); f[`OEBPS/p${n}.xhtml`] = typeof body === 'function' ? body(n) : body; items.push(['p' + n, `p${n}.xhtml`, H], ['i' + n, o.imgHref ? o.imgHref(n) : `img/p${n}.png`, P]); spine.push('p' + n); });
  f['OEBPS/content.opf'] = OPF(Object.assign({ items: items.concat(o.items || []), spine: o.spine ? o.spine(spine) : spine, meta: o.meta === undefined ? FIXED : o.meta }, o.opf || {}));
  return book(Object.assign(f, o.files || {}));
}
const LOREM = 'Bu bölümde ışığın uzayda nasıl büküldüğü anlatılıyor. Ağır bir yıldızın yakınından geçen ışın düz gitmez. ';
const cp1254 = (s) => Buffer.from([...s].map((ch) => ({ 'ğ': 0xF0, 'Ğ': 0xD0, 'ı': 0xFD, 'İ': 0xDD, 'ş': 0xFE, 'Ş': 0xDE }[ch] || ch.charCodeAt(0) & 255)));

/** name -> { files, colors: the picture colours in reading order | has: texts | not: texts that must not show | error: /re/ } */
const CASES = {
  'comic: plain img pages': { files: comic((n) => XHTML(`<img src="img/p${n}.png" alt=""/>`)), colors: 4 },
  'comic: pictures as CSS backgrounds (inline style)': { files: comic((n) => XHTML(`<div style="width:600px;height:900px;background-image:url('img/p${n}.png')"></div>`)), colors: 4 },
  'comic: pictures as CSS backgrounds (stylesheet)': { files: comic((n) => XHTML(`<div class="page" id="pg${n}"></div>`, '<title>t</title><link rel="stylesheet" href="css/s.css"/>'), { files: { 'OEBPS/css/s.css': [1, 2, 3, 4].map((n) => `#pg${n}{background:url(../img/p${n}.png) no-repeat}`).join('\n') }, items: [['css', 'css/s.css', 'text/css']] }), colors: 4 },
  'comic: letter case of the paths differs': { files: comic((n) => XHTML(`<img src="Images/P${n}.PNG"/>`), { imgAt: (n) => `images/p${n}.png`, imgHref: (n) => `Images/p${n}.PNG` }), colors: 4 },
  'comic: absolute and backslash paths': { files: comic((n) => XHTML(n % 2 ? `<img src="/OEBPS/img/p${n}.png"/>` : `<img src="img\\p${n}.png"/>`)), colors: 4 },
  'comic: spaces, Turkish letters and % in names': { files: comic((n) => XHTML(`<img src="img/${encodeURIComponent('çizgi roman ' + n)}.png"/>`), { imgAt: (n) => `img/çizgi roman ${n}.png`, imgHref: (n) => `img/%C3%A7izgi%20roman%20${n}.png` }), colors: 4 },
  'comic: SVG wrapper with title and desc': { files: comic((n) => XHTML(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 600 900"><title>GARIPBASLIK</title><desc>GARIPMETIN</desc><metadata>GARIPVERI</metadata><image width="600" height="900" xlink:href="img/p${n}.png"/></svg>`)), colors: 4, not: ['GARIP'] },
  'comic: panel-view zoom layers (Kindle converters)': { files: comic((n) => XHTML(`<div style="text-align:center"><img src="img/p${n}.png"/></div><div id="PV"><div id="PV-TL"><a class="app-amzn-magnify" data-app-amzn-magnify='{"targetId":"PV-TL-P"}'></a></div></div><div class="PV-P" id="PV-TL-P" style="display:none"><img src="img/p${n}.png"/></div>`)), colors: 4 },
  'comic: reflowable package, pictures only': { files: comic((n) => XHTML(`<p>\n <img src="img/p${n}.png" alt="Sayfa ${n}"/> \n</p>`), { meta: '' }), colors: 4 },
  'comic: EPUB 2 fixed by the Apple options file': { files: comic((n) => XHTML(`<div><img src="img/p${n}.png"/></div><p>${n}</p>`), { meta: '<meta name="cover" content="i1"/>', opf: { version: '2.0' }, files: { 'META-INF/com.apple.ibooks.display-options.xml': '<display_options><platform name="*"><option name="fixed-layout">true</option></platform></display_options>' } }), colors: 4 },
  'comic: contents page and NCX in the spine': { files: comic((n) => XHTML(`<img src="img/p${n}.png"/>`), { items: [['nav', 'nav.xhtml', H, 'nav'], ['ncx', 'toc.ncx', 'application/x-dtbncx+xml']], spine: (s) => ['nav', 'ncx', ...s], files: { 'OEBPS/nav.xhtml': XHTML('<nav epub:type="toc"><ol><li><a href="p1.xhtml">GARIPLISTE 1</a></li><li><a href="p2.xhtml">GARIPLISTE 2</a></li></ol></nav>'), 'OEBPS/toc.ncx': '<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><head><meta name="dtb:uid" content="GARIPUID"/></head><docTitle><text>GARIPNCX</text></docTitle><navMap><navPoint id="a"><navLabel><text>GARIPNAV</text></navLabel><content src="p1.xhtml"/></navPoint></navMap></ncx>' } }), colors: 4, not: ['GARIP'] },
  'comic: spine names the pictures themselves': { files: comic((n) => XHTML(''), { spine: () => ['i1', 'i2', 'i3', 'i4'] }), colors: 4 },
  'comic: every spine item is linear="no"': { files: comic((n) => XHTML(`<img src="img/p${n}.png"/>`), { spine: (s) => s.map((x) => [x, 'linear="no"']) }), colors: 4 },
  'comic: empty spine, pictures in the manifest': { files: comic(() => XHTML(''), { spine: () => [] }), colors: 4 },
  'comic: srcset, object and data pictures': { files: comic((n) => XHTML(n === 1 ? '<picture><source srcset="img/p1.png 1x"/><img alt=""/></picture>' : n === 2 ? '<object data="img/p2.png" type="image/png"></object>' : n === 3 ? `<img src="data:image/png;base64,${page(BLUE).toString('base64')}"/>` : '<img srcset="img/p4.png 600w"/>')), colors: 4 },
  'comic: base href and an SVG page': { files: comic((n) => n === 4 ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900"><rect width="600" height="900" fill="rgb(230,170,20)" stroke="black" stroke-width="16"/></svg>' : XHTML(`<img src="p${n}.png"/>`, '<title>t</title><base href="img/"/>')), colors: 4 },
  'comic: some pictures are missing': { files: (() => { const f = comic((n) => XHTML(`<img src="img/p${n}.png"/>`)); delete f['OEBPS/img/p2.png']; return f; })(), colors: [RED, null, BLUE, GOLD], broken: 1 },
  'comic: every picture is missing': { files: (() => { const f = comic((n) => XHTML(`<img src="img/p${n}.png"/>`)); for (const n of [1, 2, 3, 4]) delete f[`OEBPS/img/p${n}.png`]; return f; })(), error: /./ },
  'comic: fixed page with words over the picture': { files: comic((n) => XHTML(`<div class="w"><img src="img/p${n}.png"/><p class="t">Uzaylı kaptan ${n}. sayfada uzun uzun konuşuyor ve herkes onu dinliyor.</p></div>`, '<title>t</title><meta name="viewport" content="width=600, height=900"/><style>.w{position:relative;width:600px;height:900px}img{position:absolute;left:0;top:0;width:600px;height:900px}.t{position:absolute;left:40px;top:60px;width:500px;font-size:40px;color:white}</style>')), colors: 4, has: ['Uzaylı kaptan 3'] },
  'text: undefined entity and self-closing title / script / a': { files: book({ 'OEBPS/content.opf': OPF({ items: [['c', 'c.xhtml', H]], spine: ['c'] }), 'OEBPS/c.xhtml': XHTML(`<h1>Başlık</h1><a id="x"/><p>${LOREM}kelimebir&nbsp;son</p><p>kelimeiki</p>`, '<title/><script src="a.js"/>') }), has: ['Başlık', 'kelimebir', 'kelimeiki'], not: ['<p>', '</', 'script'] },
  'text: windows-1254 chapter': { files: book({ 'OEBPS/content.opf': OPF({ version: '2.0', items: [['c', 'c.html', H]], spine: ['c'] }), 'OEBPS/c.html': cp1254(`<?xml version="1.0" encoding="windows-1254"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body><p>Işık şöyle büküldü: ağır yıldız İstanbul</p></body></html>`) }), has: ['Işık şöyle büküldü: ağır yıldız İstanbul'], not: ['\uFFFD'] },
  'text: UTF-16 chapter': { files: book({ 'OEBPS/content.opf': OPF({ items: [['c', 'c.xhtml', H]], spine: ['c'] }), 'OEBPS/c.xhtml': Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(XHTML('<p>Işık şöyle büküldü</p>').replace('utf-8', 'utf-16'), 'utf16le')]) }), has: ['Işık şöyle büküldü'], not: ['\uFFFD', '\u0000'] },
  'text: malformed HTML': { files: book({ 'OEBPS/content.opf': OPF({ items: [['c', 'c.html', 'text/html']], spine: ['c'] }), 'OEBPS/c.html': `<html><body><h1>Bir<p>ilkparagraf <b>kalın<p>ikinciparagraf & devam<br>sonsatır</body>` }), has: ['ilkparagraf', 'ikinciparagraf', 'sonsatır'], not: ['<'] },
  'text: escaped page source is a code sample, structural files are not text': { files: book({ 'OEBPS/content.opf': OPF({ items: [['c', 'c.xhtml', H], ['s', 's.css', 'text/css'], ['x', 'page-map.xml', 'application/oebps-page-map+xml']], spine: ['c', 's', 'x'] }), 'OEBPS/c.xhtml': XHTML('<p>gerçekmetin</p>'), 'OEBPS/s.css': 'p{color:GARIPRENK}', 'OEBPS/page-map.xml': '<page-map xmlns="http://www.idpf.org/2007/opf"><page name="GARIP" href="c.xhtml"/>GARIPSAYFA</page-map>' }), has: ['gerçekmetin'], not: ['GARIP'] },
  'text: manifest types are wrong or missing': { files: book({ 'OEBPS/content.opf': OPF({ items: [['c', 'c.xhtml', 'application/octet-stream'], ['d', 'd.htm', '']], spine: ['c', 'd'] }), 'OEBPS/c.xhtml': XHTML('<p>birincimetin</p>'), 'OEBPS/d.htm': XHTML('<p>ikincimetin</p>') }), has: ['birincimetin', 'ikincimetin'] },
  'text: hidden and empty chapters make no blank pages': { files: book({ 'OEBPS/content.opf': OPF({ items: [['a', 'a.xhtml', H], ['b', 'b.xhtml', H], ['c', 'c.xhtml', H]], spine: ['a', 'b', 'c'] }), 'OEBPS/a.xhtml': XHTML('<p>birinci</p>'), 'OEBPS/b.xhtml': XHTML('<p> &#160; </p><div style="display:none">GARIPGIZLI</div><p hidden="hidden">GARIPSAKLI</p>'), 'OEBPS/c.xhtml': XHTML('<p>ucuncu</p>') }), has: ['birinci', 'ucuncu'], not: ['GARIP'], pages: 2 },
  'package: container file missing': { files: (() => { const f = book({ 'OEBPS/content.opf': OPF({ items: [['c', 'c.xhtml', H]], spine: ['c'] }), 'OEBPS/c.xhtml': XHTML('<p>kurtarılanmetin</p>') }); delete f['META-INF/container.xml']; return f; })(), has: ['kurtarılanmetin'] },
  'package: zipped with its folder': { files: Object.fromEntries(Object.entries(book({ 'OEBPS/content.opf': OPF({ items: [['c', 'c.xhtml', H]], spine: ['c'] }), 'OEBPS/c.xhtml': XHTML('<p>klasörlümetin</p>') })).map(([k, v]) => ['Kitabım/' + k, v])), has: ['klasörlümetin'] },
  'package: damaged OPF XML': { files: book({ 'OEBPS/content.opf': OPF({ items: [['c', 'c.xhtml', H]], spine: ['c'], title: 'Tom & Jerry &nbsp; <' }), 'OEBPS/c.xhtml': XHTML('<p>bozukpaketmetni</p>') }), has: ['bozukpaketmetni'] },
  'package: DRM is named, not shown as garbage': { files: comic((n) => require('crypto').createHash('sha512').update('k' + n).digest(), { files: { 'META-INF/encryption.xml': `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">${[1, 2, 3, 4].map((n) => `<enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/><enc:CipherData><enc:CipherReference URI="OEBPS/p${n}.xhtml"/></enc:CipherData></enc:EncryptedData>`).join('')}</encryption>` } }), error: /DRM/ },
  'package: scrambled fonts are not DRM': { files: book({ 'META-INF/encryption.xml': '<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/><enc:CipherData><enc:CipherReference URI="OEBPS/f.otf"/></enc:CipherData></enc:EncryptedData></encryption>', 'OEBPS/content.opf': OPF({ items: [['c', 'c.xhtml', H], ['f', 'f.otf', 'font/otf']], spine: ['c'] }), 'OEBPS/c.xhtml': XHTML('<p>yazıtipimetni</p>'), 'OEBPS/f.otf': Buffer.from('zz') }), has: ['yazıtipimetni'] },
};
/** a long text book: [chapters] chapters of about [paras] paragraphs */
const large = (chapters, paras) => { const f = {}, items = [], spine = []; for (let i = 1; i <= chapters; i++) { f[`OEBPS/c${i}.xhtml`] = XHTML(`<h1>Bölüm ${i}</h1>` + `<p>${LOREM.repeat(4)}</p>`.repeat(paras) + `<p>bolumsonu${i}</p>`); items.push(['c' + i, `c${i}.xhtml`, H]); spine.push('c' + i); } f['OEBPS/content.opf'] = OPF({ items, spine }); return book(f); };

module.exports = { CASES, COLORS, RED, GREEN, BLUE, GOLD, pack, png, page, comic, book, OPF, XHTML, H, P, FIXED, large };
