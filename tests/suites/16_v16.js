/* v1.6 (68): user feedback - sharing in the book's own format, the zoom percentage that no longer sits on the text, Settings in
 * sections with a search box (nothing removed), and photo albums that open as books. */
const { test, assert } = require('../run');

/** records every file the app hands to Android instead of sharing it */
async function captureShares(p) {
  await p.evaluate(() => {
    window.__sent = [];
    const hex = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))).map((x) => x.toString(16).padStart(2, '0')).join('');
    Lumen.native.sendFile = async (blob, name, mime, action) => { window.__sent.push({ name, mime, action, size: blob.size, sha: await hex(blob), head: Array.from(new Uint8Array(await blob.slice(0, 4).arrayBuffer())) }); return true; };
    Lumen.native.sendFiles = async (files, mime) => { const out = []; for (const f of files) out.push({ name: f.name, size: f.blob.size, type: f.blob.type, sha: await hex(f.blob) }); window.__sent.push({ multi: out, mime }); return true; };
  });
}
/** photos made in the page: [w, h, colour, type] -> Files with lastModified dates */
const MAKE_PHOTOS = async (specs) => {
  const out = [];
  for (const [w, h, col, type, t] of specs) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(w * 0.1, h * 0.1, w * 0.2, h * 0.2);
    const b = await new Promise((r) => c.toBlob(r, type, 0.9)); out.push(new File([b], `IMG_${out.length + 1}.${type === 'image/png' ? 'png' : 'jpg'}`, { type, lastModified: t }));
  }
  return out;
};

test('Share: the reader and the library send each book in its own format (DOCX stays .docx, CBZ .cbz, PDF .pdf)', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'viewer' }); await captureShares(p);
  // Word from the reader's quick settings (the 1.5 bug: it went out as "rapor.cbz")
  await open('rapor.docx'); await p.evaluate(() => { Lumen.qs.open(); document.querySelector('#qs-tiles [data-q="share"]').click(); });
  await p.waitForTimeout(400);
  const sheet = await p.evaluate(() => ({ open: !document.getElementById('lib-sheet').classList.contains('hidden'), n: document.querySelectorAll('#ls-body [data-sh]').length, first: (document.querySelector('#ls-body [data-sh] b') || {}).textContent }));
  // in the browser there are no Pagae pages for Office, so the original is the only choice and goes out at once
  const s1 = await p.evaluate(() => window.__sent.slice());
  assert(!sheet.open && s1.length === 1 && s1[0].name === 'rapor.docx' && /wordprocessingml/.test(s1[0].mime) && s1[0].head[0] === 0x50, 'docx shared as docx: ' + JSON.stringify({ sheet, s1 }));
  await p.evaluate(() => Lumen.app.closeReader());
  // a comic made here, shared from the library menu
  await p.evaluate(async () => {
    const z = new (await Lumen.zip())(); for (let i = 0; i < 3; i++) { const c = document.createElement('canvas'); c.width = 60; c.height = 90; c.getContext('2d').fillRect(0, 0, 10 * i, 10); z.file(`p${i}.png`, await new Promise((r) => c.toBlob(r, 'image/png'))); }
    await Lumen.app.importBlob(await z.generateAsync({ type: 'blob' }), 'Çizgi Roman.cbz', { open: false });
  });
  await p.evaluate(() => Lumen.app.renderShelf()); await p.waitForTimeout(300);
  await p.evaluate(() => { const card = Array.from(document.querySelectorAll('#shelf .card')).find((c) => /Çizgi/.test(c.textContent)); card.querySelector('[data-menu]').click(); });
  const sub = await p.evaluate(() => document.querySelector('#ls-body [data-a="share"] span').textContent);
  await p.evaluate(() => document.querySelector('#ls-body [data-a="share"]').click()); await p.waitForTimeout(400);
  const s2 = await p.evaluate(() => window.__sent[window.__sent.length - 1]);
  assert(s2.name === 'Çizgi Roman.cbz' && s2.mime === 'application/vnd.comicbook+zip' && /CBZ/.test(sub), 'cbz as cbz: ' + JSON.stringify({ s2, sub }));
  // a PDF keeps its bytes exactly
  const pdfSha = await p.evaluate(async () => { const r = (await Lumen.app.db.all()).find((b) => b.type === 'pdf') || null; return r; });
  if (!pdfSha) { await open('Kuantum Fiziğine Giriş.pdf'); await p.evaluate(() => Lumen.app.closeReader()); }
  const res = await p.evaluate(async () => { const r = (await Lumen.app.db.all()).find((b) => b.type === 'pdf'); const full = await Lumen.app.db.get(r.id); await Lumen.share.share(r); await new Promise((x) => setTimeout(x, 300)); const last = window.__sent[window.__sent.length - 1];
    const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await full.blob.arrayBuffer()))).map((x) => x.toString(16).padStart(2, '0')).join(''); return { last, sha }; });
  assert(res.last.name === 'Kuantum Fiziğine Giriş.pdf' && res.last.mime === 'application/pdf' && res.last.sha === res.sha, 'pdf original bytes: ' + JSON.stringify(res));
  // an Office book with Pagae pages offers both, and says which is which
  const opts = await p.evaluate(async () => { const all = await Lumen.app.db.all(), d = all.find((b) => b.type === 'docx'); window.LumenNative = Object.assign(window.LumenNative || {}, { officePagesStart: () => false }); const ids = Lumen.share.options(d).map((o) => o.id); delete window.LumenNative.officePagesStart; return ids; });
  assert(opts[0] === 'orig' && opts.includes('pdf'), 'office options: ' + JSON.stringify(opts));
  assert(!errors.length, 'no page errors: ' + errors.join(' | '));
  await ctx.close();
});

test('Zoom percentage: shows while zooming at the top, then fades; back with the bars, reset still works', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'viewer' }); await open('Kuantum Fiziğine Giriş.pdf');
  await p.evaluate(() => Lumen.app.setChrome(false)); await p.waitForTimeout(200);
  await p.evaluate(() => Lumen.app.viewer.setZoom(1.8)); await p.waitForTimeout(150);
  const during = await p.evaluate(() => { const c = document.getElementById('zoom-chip'), r = c.getBoundingClientRect(); return { show: c.classList.contains('show'), op: +getComputedStyle(c).opacity, text: c.textContent, top: r.top, bottom: r.bottom, h: innerHeight }; });
  await p.waitForTimeout(1700);
  const after = await p.evaluate(() => { const c = document.getElementById('zoom-chip'); return { show: c.classList.contains('show'), op: +getComputedStyle(c).opacity, pe: getComputedStyle(c).pointerEvents }; });
  assert(during.show && /180%/.test(during.text) && during.top < during.h * 0.2, 'visible at the top while zooming: ' + JSON.stringify(during));
  assert(!after.show && after.op === 0 && after.pe === 'none', 'gone from the page after zooming: ' + JSON.stringify(after));
  await p.evaluate(() => Lumen.app.setChrome(true)); await p.waitForTimeout(300);
  const bars = await p.evaluate(() => document.getElementById('zoom-chip').classList.contains('show'));
  await p.evaluate(() => document.getElementById('zoom-chip').click()); await p.waitForTimeout(300);
  const reset = await p.evaluate(() => ({ z: Lumen.app.viewer.zoom, hidden: document.getElementById('zoom-chip').classList.contains('hidden') }));
  assert(bars && Math.abs(reset.z - 1) < 0.02 && reset.hidden, 'with the bars it is the reset button: ' + JSON.stringify({ bars, reset }));
  assert(!errors.length, 'no page errors: ' + errors.join(' | '));
  await ctx.close();
});

test('Settings: sections and search, every setting still there, Accessibility reachable from the reading options', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'tr' });
  const ids = ['lang-sel', 's-full', 'themes', 'skin-box', 'm-seg', 'vt-seg', 'meanings', 'q-seg', 'sound', 's-seg', 's-vol', 's-test', 'av-grid', 'av-fab', 'av-side', 'e-seg', 'g-model', 'e-lang', 'bk-files', 'bk-export', 'bk-import', 's-rm', 's-big', 's-hc', 's-tour', 's-defpdf', 's-fabreset', 's-cam', 's-penfx', 's-camx', 'o-awake', 's-volkeys'];
  const missing = await p.evaluate((ids) => ids.filter((id) => !document.getElementById(id)), ids);
  assert(!missing.length, 'all settings exist: ' + missing.join(','));
  await p.evaluate(() => document.getElementById('btn-settings').click()); await p.waitForTimeout(300);
  const st = await p.evaluate(() => ({ groups: Lumen.settings.groups, open: Array.from(document.querySelectorAll('#sheet details.sg')).filter((g) => g.open).map((g) => g.dataset.g), langVisible: document.getElementById('lang-sel').closest('details').open, rmVisible: document.getElementById('s-rm').closest('details').open }));
  assert(st.groups.join() === 'basic,look,read,book,efai,a11y,privacy,lib' && st.open.join() === 'basic' && st.langVisible && !st.rmVisible, 'sections, Essentials open: ' + JSON.stringify(st));
  // the search works in the app's language (Turkish here) and opens the section it finds
  await p.fill('#set-q', 'kontrast'); await p.waitForTimeout(150);
  const r1 = await p.evaluate(() => ({ visible: Array.from(document.querySelectorAll('#sheet details.sg')).filter((g) => !g.classList.contains('hidden')).map((g) => g.dataset.g), hc: document.getElementById('s-hc').closest('details').open && !document.getElementById('s-hc').closest('.ss').classList.contains('hidden'), none: !document.getElementById('set-none').classList.contains('hidden') }));
  await p.fill('#set-q', 'zzqx'); await p.waitForTimeout(150); const none = await p.evaluate(() => !document.getElementById('set-none').classList.contains('hidden'));
  await p.fill('#set-q', ''); await p.waitForTimeout(150); const back = await p.evaluate(() => Array.from(document.querySelectorAll('#sheet details.sg')).filter((g) => g.open && !g.classList.contains('hidden')).map((g) => g.dataset.g).join());
  assert(r1.visible.join() === 'a11y' && r1.hc && !r1.none && none && back === 'basic', 'search: ' + JSON.stringify({ r1, none, back }));
  // a setting changed in its new place is stored as before
  await p.evaluate(() => { Lumen.settings.open('a11y'); const c = document.getElementById('s-hc'); c.click(); });
  const hc = await p.evaluate(() => document.documentElement.classList.contains('hc'));
  await p.evaluate(() => document.getElementById('s-hc').click());
  assert(hc, 'high contrast still works from Settings');
  await p.evaluate(() => document.getElementById('sheet').classList.add('hidden'));
  await open('Kuantum Fiziğine Giriş.pdf'); await p.evaluate(() => { Lumen.app.openOpts(); document.getElementById('o-a11y').click(); }); await p.waitForTimeout(300);
  const fromOpts = await p.evaluate(() => ({ sheet: !document.getElementById('sheet').classList.contains('hidden'), a11y: document.getElementById('sg-a11y').open }));
  assert(fromOpts.sheet && fromOpts.a11y, 'reading options open Settings at Accessibility: ' + JSON.stringify(fromOpts));
  assert(!errors.length, 'no page errors: ' + errors.join(' | '));
  await ctx.close();
});

test('Photo album: made from photos, opens as a 3D book with its cover, keeps the original bytes, shares photos or a PDF, edits in place', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode: 'book' }); await captureShares(p);
  const made = await p.evaluate(async (src) => {
    const MAKE = eval('(' + src + ')'); const files = await MAKE([[1200, 800, '#c0392b', 'image/jpeg', 3000], [600, 900, '#2980b9', 'image/png', 1000], [800, 800, '#27ae60', 'image/jpeg', 2000]]);
    const hex = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))).map((x) => x.toString(16).padStart(2, '0')).join('');
    window.__orig = []; for (const f of files) window.__orig.push(await hex(f));
    await Lumen.album.create(files); return { open: Lumen.album.open, n: document.querySelectorAll('#al-grid .al-ph').length };
  }, MAKE_PHOTOS.toString());
  assert(made.open && made.n === 3, 'creator shows the photos: ' + JSON.stringify(made));
  // sort by date (3000, 1000, 2000 -> blue, green, red), make the red one the cover, caption the first
  await p.click('#al-sort'); await p.click('#al-grid [data-i="2"]'); await p.click('#al-acts [data-a="cover"]');
  await p.click('#al-grid [data-i="0"]'); await p.fill('#al-cap', 'Deniz kıyısı, yaz 2026'); await p.fill('#al-title', 'Tatil Albümü');
  await p.click('#al-save');
  await p.waitForFunction(() => Lumen.app.current && Lumen.app.current.type === 'album' && Lumen.app.mode === 'book' && Lumen.app.reader && Lumen.app.reader.src, null, { timeout: 20000 });
  await p.waitForTimeout(1500);
  const rec = await p.evaluate(async () => { const r = Lumen.app.current, src = Lumen.app.reader.src, c = await src.render(0, 400), g = c.getContext('2d');
    const px = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data.slice(0, 3)); const zl = await Lumen.album._zip.zipList((await Lumen.app.db.get(r.id)).blob);
    return { type: r.type, count: r.count, title: r.title, thumb: (r.thumb || '').slice(0, 15), aspect: c.width / c.height, paper: px(4, 4), mid: px(Math.round(c.width / 2), Math.round(c.height * 0.4)), caption: await src.text(0), cover: src.album.cover, art: !!Lumen.app.reader.cvArt, entries: [...zl.keys()] }; });
  assert(rec.type === 'album' && rec.count === 3 && rec.title === 'Tatil Albümü' && rec.thumb.startsWith('data:image/jpeg'), 'album record: ' + JSON.stringify(rec));
  assert(Math.abs(rec.aspect - 0.75) < 0.01 && rec.paper[0] > 230 && rec.mid[2] > 150 && rec.mid[0] < 90, 'page: paper around a blue photo first: ' + JSON.stringify(rec));
  assert(rec.caption === 'Deniz kıyısı, yaz 2026' && rec.cover === 2 && rec.art && rec.entries.includes('pagae-album.json') && rec.entries.length === 4, 'caption, cover, 3D cover art, container: ' + JSON.stringify(rec));
  // the stored container is a valid ZIP for other tools (CRCs checked by JSZip), and the photos are byte for byte the originals
  const zipOk = await p.evaluate(async () => { const full = await Lumen.app.db.get(Lumen.app.current.id); const z = await (await Lumen.zip()).loadAsync(full.blob, { checkCRC32: true }); return Object.keys(z.files).length; });
  assert(zipOk === 4, 'zip readable with CRC check: ' + zipOk);
  await p.evaluate(async () => { await Lumen.share.share(Lumen.app.current); }); await p.waitForTimeout(300);
  const sheetN = await p.evaluate(() => document.querySelectorAll('#ls-body [data-sh]').length);
  await p.evaluate(() => document.querySelector('#ls-body [data-sh="0"]').click()); await p.waitForTimeout(800);
  const photos = await p.evaluate(() => ({ sent: window.__sent[window.__sent.length - 1], orig: window.__orig }));
  const names = photos.sent.multi.map((f) => f.name), shas = photos.sent.multi.map((f) => f.sha);
  assert(sheetN === 2 && names.join('|') === '1 IMG_2.png|2 IMG_3.jpg|3 IMG_1.jpg' && shas.join() === [photos.orig[1], photos.orig[2], photos.orig[0]].join(), 'photos shared as originals, in order: ' + JSON.stringify(photos.sent));
  const pdf = await p.evaluate(async () => { const b = await Lumen.album.toPdf(Lumen.app.current); await Lumen.pdftools.loadLib(); const d = await PDFLib.PDFDocument.load(new Uint8Array(await b.arrayBuffer())); return { pages: d.getPageCount(), head: new TextDecoder().decode(new Uint8Array(await b.slice(0, 5).arrayBuffer())) }; });
  assert(pdf.pages === 3 && pdf.head === '%PDF-', 'album as PDF: ' + JSON.stringify(pdf));
  // edit: remove one photo; same book (id and place on the shelf), one photo fewer
  const id = await p.evaluate(() => Lumen.app.current.id);
  await p.evaluate(() => Lumen.app.closeReader());
  await p.evaluate(async (id) => { await Lumen.album.edit(await Lumen.app.db.get(id)); }, id);
  await p.waitForFunction(() => document.querySelectorAll('#al-grid .al-ph').length === 3);
  await p.click('#al-grid [data-i="1"]'); await p.click('#al-acts [data-a="del"]'); await p.click('#al-save');
  await p.waitForFunction((id) => Lumen.app.current && Lumen.app.current.id === id && Lumen.app.current.count === 2 && Lumen.app.reader && Lumen.app.reader.src && Lumen.app.reader.src.count === 2, id, { timeout: 20000 });   // the record first, then the book on screen
  const after = await p.evaluate(async (id) => { const all = await Lumen.app.db.all(); const r = all.find((b) => b.id === id); return { n: all.filter((b) => b.type === 'album').length, tmp: all.some((b) => /~album$/.test(b.id)), count: r.count, cap: await Lumen.app.reader.src.text(0) }; }, id);
  assert(after.n === 1 && !after.tmp && after.count === 2 && after.cap === 'Deniz kıyısı, yaz 2026', 'edited in place: ' + JSON.stringify(after));
  // the library shows it as an album and offers to edit it
  await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(300);
  const lib = await p.evaluate(() => { const card = Array.from(document.querySelectorAll('#shelf .card')).find((c) => /Tatil/.test(c.textContent)); const meta = card.querySelector('.meta span').textContent; card.querySelector('[data-menu]').click(); return { meta, edit: !!document.querySelector('#ls-body [data-a="aedit"]'), chip: Array.from(document.querySelectorAll('#lib-chips button')).map((b) => b.textContent).join('|') }; });
  assert(/ALBÜM/.test(lib.meta) && /2 fotoğraf/.test(lib.meta) && lib.edit && /Fotoğraf albümleri · 1/.test(lib.chip), 'library: ' + JSON.stringify(lib));
  assert(!errors.length, 'no page errors: ' + errors.join(' | '));
  await ctx.close();
});

test('Photo album: a photo opened with Add file starts an album; the Add button offers files, albums and scanning', async ({ boot }) => {
  const { ctx, p, errors } = await boot();
  await p.click('#empty-add'); await p.waitForTimeout(200);
  const add = await p.evaluate(() => Array.from(document.querySelectorAll('#ls-body [data-add]')).map((b) => b.dataset.add));
  await p.evaluate(() => document.getElementById('lib-sheet').classList.add('hidden'));
  const jpg = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0, 0, 300, 200); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg')); return Array.from(new Uint8Array(await b.arrayBuffer())); });
  await p.setInputFiles('#picker', { name: 'tatil.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg) });
  await p.waitForFunction(() => Lumen.album.open && document.querySelectorAll('#al-grid .al-ph').length === 1, null, { timeout: 10000 });
  assert(['file', 'album', 'notebook', 'quick', 'scan', 'sample'].every((k) => add.includes(k)) && add[0] === 'file', 'add choices: ' + add.join());
  assert(!errors.length, 'no page errors: ' + errors.join(' | '));
  await ctx.close();
});
