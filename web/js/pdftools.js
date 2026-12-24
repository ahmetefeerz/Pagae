/* Lumen 0.11 - PDF tools on the phone (pdf-lib): extract pages, delete pages, split, merge, rotate. The original book is never
 * changed: every result is saved as a new book in the library. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id);
  const uiTr = () => L.i18n.code() === 'tr';
  const T = (en, tr) => L.i18n.t(en, tr);
  const st = { act: 'extract', busy: false, rec: null, n: 0 };
  let libPromise = null;
  const loadLib = () => window.PDFLib ? Promise.resolve(window.PDFLib) : (libPromise || (libPromise = new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL('vendor/pdf-lib.min.js', document.baseURI).href; s.onload = () => res(window.PDFLib); s.onerror = () => rej(new Error('PDF library missing')); document.head.appendChild(s); })));

  /** "1-3, 7, 10-" / "odd" / "even" -> sorted unique 0-based page numbers inside 1..n */
  function ranges(s, n) {
    const set = new Set(), t = s.trim().toLowerCase(); if (!t) return [];
    if (/^(odd|tek)$/.test(t)) { for (let i = 0; i < n; i += 2) set.add(i); return [...set]; } if (/^(even|çift|cift)$/.test(t)) { for (let i = 1; i < n; i += 2) set.add(i); return [...set]; }
    for (const part of t.split(/[,;\s]+/).filter(Boolean)) { const m = /^(\d+)?\s*[-–]\s*(\d+)?$/.exec(part); let a, b; if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : n; } else if (/^\d+$/.test(part)) a = b = +part; else throw new Error(T('Cannot read “' + part + '”. Use something like 1-3, 7, 10-', '“' + part + '” anlaşılamadı. Şöyle yaz: 1-3, 7, 10-')); if (a > b) [a, b] = [b, a]; if (a < 1 || b > n) throw new Error(T(`Pages go from 1 to ${n}.`, `Sayfalar 1 ile ${n} arasında.`)); for (let i = a; i <= b; i++) set.add(i - 1); }
    return [...set].sort((x, y) => x - y);
  }
  async function srcBytes() { const rec = A.current, full = { blob: await A.pdfBlob(rec) }; if (!full.blob) throw new Error(T('This book is not stored on the phone.', 'Bu kitap telefonda saklı değil.')); if (rec.locked) throw new Error(T('Password-protected PDFs cannot be edited here.', 'Şifreli PDF’ler burada düzenlenemez.')); return new Uint8Array(await full.blob.arrayBuffer()); }
  const toBlob = (bytes) => new Blob([bytes], { type: 'application/pdf' });
  const base = () => A.current.title.replace(/\.pdf$/i, '');

  async function pick(doc, lib, idx) { const out = await lib.PDFDocument.create(), pages = await out.copyPages(doc, idx); pages.forEach((p) => out.addPage(p)); return out; }
  async function go() {
    if (st.busy) return; const lib = await loadLib().catch((e) => { A.toast(e.message); return null; }); if (!lib) return; st.busy = true; paint(); const msg = (t) => { $('pt-msg').textContent = t; };
    try {
      const bytes = await srcBytes(), doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: false }), n = doc.getPageCount(), v = $('pt-in').value; let made = 0;
      if (st.act === 'extract' || st.act === 'delete') {
        const sel = ranges(v, n); if (!sel.length) throw new Error(T('Type the pages first.', 'Önce sayfaları yaz.')); const idx = st.act === 'extract' ? sel : [...Array(n).keys()].filter((i) => !sel.includes(i));
        if (!idx.length) throw new Error(T('That would remove every page.', 'Bu işlem tüm sayfaları silerdi.')); msg(T('Working…', 'İşleniyor…')); const out = await pick(doc, lib, idx); await A.importBlob(toBlob(await out.save()), base() + (st.act === 'extract' ? ' (pages ' : ' (without ') + v.trim() + ').pdf'); made = 1;
      } else if (st.act === 'rotate') {
        const sel = v.trim() ? ranges(v, n) : [...Array(n).keys()]; for (const i of sel) { const p = doc.getPage(i); p.setRotation(lib.degrees((p.getRotation().angle + 90) % 360)); } msg(T('Working…', 'İşleniyor…')); await A.importBlob(toBlob(await doc.save()), base() + ' (rotated).pdf'); made = 1;
      } else if (st.act === 'flatten') {
        const items = A.annots ? A.annots.all() : []; if (!items.length) throw new Error(T('Nothing to export yet. Add a highlight, drawing, text or picture first.', 'Henüz dışa aktarılacak bir şey yok. Önce vurgu, çizim, metin ya da resim ekle.')); msg(T('Burning annotations into the pages…', 'İşaretler sayfalara işleniyor…'));
        const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h) || [0, 'fde047']; const n = parseInt(m[1], 16); return lib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); }; let skipped = 0, drawn = 0; const An = L.Annots;
        const fonts = L.TB ? await L.TB.pdfFonts(doc, lib, items) : {};
        for (const a of items) {
          if (a.page >= n) continue; const pg = doc.getPage(a.page); if (pg.getRotation().angle % 360) { skipped++; continue; } const box = pg.getCropBox ? pg.getCropBox() : pg.getSize(), W = box.width, H = box.height, X0 = box.x || 0, Y0 = box.y || 0, c = hex(L.HL_COLORS[a.color] || L.HL_COLORS.yellow);
          try {
            if (a.rects) { for (const [x, y, w, h] of a.rects) { if (a.type === 'ul') pg.drawRectangle({ x: X0 + x * W, y: Y0 + H - (y + h) * H, width: w * W, height: Math.max(1, H * 0.0025), color: c }); else if (a.type === 'st') pg.drawRectangle({ x: X0 + x * W, y: Y0 + H - (y + h * 0.55) * H, width: w * W, height: Math.max(1, H * 0.0025), color: c }); else pg.drawRectangle({ x: X0 + x * W, y: Y0 + H - (y + h) * H, width: w * W, height: h * H, color: c, opacity: 0.38 }); } drawn++; }
            else if (a.type === 'ink' || a.type === 'shape') { const sk = An.strokeOf(a), sc = W / 1000; pg.drawSvgPath(An.dOf(a, H / W), { x: X0, y: Y0 + H, scale: sc, borderColor: c, borderWidth: sk.w * sc, borderOpacity: sk.op, borderLineCap: sk.cap === 'butt' ? lib.LineCapStyle.Butt : lib.LineCapStyle.Round }); drawn++; }
            else if ((a.type === 'text' || a.type === 'img') && L.TB) { await L.TB.toPdf(doc, lib, pg, a, W, H, X0, Y0, fonts); drawn++; }
            else if (a.type === 'note') { pg.drawCircle({ x: X0 + a.x * W, y: Y0 + H - a.y * H, size: W * 0.017, color: c, borderColor: lib.rgb(0.1, 0.1, 0.1), borderWidth: 1, opacity: 0.95 }); drawn++; }
          } catch (e) { skipped++; }
        }
        const out = await doc.save(); await A.importBlob(toBlob(out), base() + ' (annotated).pdf'); made = 1; if (skipped) A.toast(T(`${skipped} marks were skipped (rotated pages or unsupported).`, `${skipped} işaret atlandı (döndürülmüş sayfa ya da desteklenmeyen).`), 4200);
      } else if (st.act === 'blank') {
        const k = v.trim() ? Math.min(n, Math.max(0, parseInt(v, 10) || 0)) : n, ref = doc.getPage(Math.max(0, Math.min(n - 1, k - 1))), sz = ref.getSize(); doc.insertPage(k, [sz.width, sz.height]); msg(T('Working…', 'İşleniyor…'));
        await A.importBlob(toBlob(await doc.save()), base() + ' (blank page).pdf'); made = 1;
      } else if (st.act === 'move') {
        const m = /^\s*(\d+)\s*(?:to|->|→|-|,|\s)\s*(\d+)\s*$/i.exec(v); if (!m) throw new Error(T('Type two numbers: the page to move and where it goes, like 5 2.', 'İki sayı yaz: taşınacak sayfa ve gideceği yer, örneğin 5 2.')); const from = +m[1], to = +m[2];
        if (from < 1 || from > n || to < 1 || to > n) throw new Error(T(`Pages go from 1 to ${n}.`, `Sayfalar 1 ile ${n} arasında.`)); const order = [...Array(n).keys()]; order.splice(from - 1, 1); order.splice(to - 1, 0, from - 1); msg(T('Working…', 'İşleniyor…'));
        const out = await pick(doc, lib, order); await A.importBlob(toBlob(await out.save()), base() + ' (reordered).pdf'); made = 1;
      } else if (st.act === 'split') {
        const k = Math.max(1, parseInt(v, 10) || 0); if (!k || k >= n) throw new Error(T(`Type how many pages each part has (less than ${n}).`, `Her parçanın kaç sayfa olacağını yaz (${n}’den az).`));
        let id = null; for (let s = 0, part = 1; s < n; s += k, part++) { msg(T(`Writing part ${part} of ${Math.ceil(n / k)}…`, `Parça ${part} / ${Math.ceil(n / k)} yazılıyor…`)); const idx = []; for (let i = s; i < Math.min(n, s + k); i++) idx.push(i); const out = await pick(doc, lib, idx); id = await A.importBlob(toBlob(await out.save()), `${base()} - part ${part}.pdf`, { open: false }); made++; }
        A.toast(T(`${made} parts saved to your library.`, `${made} parça kitaplığına kaydedildi.`), 3600);
        // importBlob(open:false) leaves the current book open
      }
      if (made) { $('pt-sheet').classList.add('hidden'); if (st.act !== 'split') A.toast(T('Saved as a new book in your library.', 'Kitaplığına yeni kitap olarak kaydedildi.'), 3200); }
    } catch (e) { A.toast(e.message, 4200); }
    st.busy = false; paint(); msg('');
  }
  async function merge(file) {
    if (st.busy || !file) return; const lib = await loadLib().catch((e) => { A.toast(e.message); return null; }); if (!lib) return; st.busy = true; paint();
    try {
      const a = await lib.PDFDocument.load(await srcBytes()), b = await lib.PDFDocument.load(new Uint8Array(await file.arrayBuffer())), pages = await a.copyPages(b, b.getPageIndices()); pages.forEach((p) => a.addPage(p));
      if (L.pdftools && L.pdftools.addOutline) L.pdftools.addOutline(a, lib, [{ title: base(), page: 0 }, { title: file.name.replace(/\.pdf$/i, ''), page: a.getPageCount() - pages.length }]);
      $('pt-msg').textContent = T('Working…', 'İşleniyor…'); await A.importBlob(toBlob(await a.save()), base() + ' + ' + file.name.replace(/\.pdf$/i, '') + '.pdf'); $('pt-sheet').classList.add('hidden'); A.toast(T('Merged into a new book.', 'Birleştirilip yeni kitap olarak kaydedildi.'), 3200);
    } catch (e) { A.toast(T('Could not merge: {0}', 'Birleştirilemedi: {0}').replace('{0}', () => e.message), 4200); }
    st.busy = false; paint(); $('pt-msg').textContent = '';
  }
  const HINT = () => ({ flatten: [T('Nothing to type', 'Yazmana gerek yok'), '', T('Burns your highlights, drawings, text boxes, pictures, signatures and notes into a new PDF that opens in any app.', 'Vurguları, çizimleri, metin kutularını, resimleri, imzaları ve notları her uygulamada açılan yeni bir PDF’e işler.')], extract: [T('Pages to keep', 'Alınacak sayfalar'), '1-3, 7', T('Creates a new PDF with only these pages.', 'Yalnızca bu sayfalardan yeni bir PDF oluşturur.')], delete: [T('Pages to remove', 'Silinecek sayfalar'), '2, 5-6', T('Creates a new PDF without these pages.', 'Bu sayfalar olmadan yeni bir PDF oluşturur.')], split: [T('Pages per part', 'Parça başına sayfa'), '20', T('Cuts the book into equal parts and saves each one.', 'Kitabı eşit parçalara böler ve her birini kaydeder.')], rotate: [T('Pages to turn 90° (empty = all)', '90° döndürülecek sayfalar (boş = hepsi)'), '', T('Turns pages clockwise and saves a new PDF.', 'Sayfaları saat yönünde çevirir ve yeni PDF kaydeder.')], blank: [T('Insert after page (empty = at the end)', 'Hangi sayfadan sonra eklensin (boş = en sona)'), '3', T('Adds an empty page the same size and saves a new PDF.', 'Aynı boyutta boş bir sayfa ekler ve yeni PDF kaydeder.')], move: [T('Move page → position', 'Sayfa → yeni yeri'), '5 2', T('Moves one page to a new place and saves a new PDF. Example: 5 2 puts page 5 in second place.', 'Bir sayfayı yeni yerine taşır ve yeni PDF kaydeder. Örnek: 5 2, 5. sayfayı 2. sıraya koyar.')], merge: ['', '', T('Choose another PDF: its pages are added after this book.', 'Başka bir PDF seç: sayfaları bu kitabın sonuna eklenir.')] });
  function paint() {
    const X = (L.ptx || {})[st.act], h = X ? ['', '', X.hint ? X.hint() : ''] : HINT()[st.act], rec = A.current; $('pt-title').textContent = T('PDF tools', 'PDF araçları'); $('pt-sub').textContent = rec ? rec.title + ' · ' + T('{0} pages', '{0} sayfa').replace('{0}', rec.count) : '';
    const xn = {}; Object.keys(L.ptx || {}).forEach((k) => { xn[k] = L.ptx[k].name(); }); const names = Object.assign({ extract: T('Extract', 'Sayfa al'), delete: T('Delete', 'Sayfa sil'), split: T('Split', 'Böl'), merge: T('Merge', 'Birleştir'), flatten: T('Export PDF', 'PDF dışa aktar'), rotate: T('Rotate', 'Döndür'), blank: T('Blank page', 'Boş sayfa'), move: T('Move page', 'Sayfa taşı') }, xn);
    $('pt-tabs').innerHTML = Object.keys(names).map((k) => `<button data-k="${k}" class="${k === st.act ? 'on' : ''}">${names[k]}</button>`).join('');
    $('pt-lab').textContent = h[0]; $('pt-lab').classList.toggle('hidden', !!X || st.act === 'merge' || st.act === 'flatten'); $('pt-in').classList.toggle('hidden', !!X || st.act === 'merge' || st.act === 'flatten'); const xp = $('pt-x'); if (xp) { xp.classList.toggle('hidden', !X); if (X) { if (xp.dataset.k !== st.act) { xp.dataset.k = ''; xp.innerHTML = ''; } X.render(xp); } else { xp.dataset.k = ''; } } $('pt-go').classList.toggle('hidden', !!X && !X.go); $('pt-in').placeholder = h[1]; $('pt-hint').textContent = h[2];
    $('pt-go').textContent = X && X.go ? X.go() : st.act === 'merge' ? T('Choose a PDF…', 'PDF seç…') : T('Create', 'Oluştur'); $('pt-go').disabled = st.busy; $('pt-note').textContent = T('The original book is never changed. Results are saved as new books.', 'Orijinal kitap asla değişmez. Sonuçlar yeni kitap olarak kaydedilir.');
  }
  function open() { const c = A.active(); if (!c || !c.src || c.src.type !== 'pdf') { A.toast(T('PDF tools work on PDFs.', 'PDF araçları PDF’lerde çalışır.')); return; } $('opts-sheet').classList.add('hidden'); $('pt-sheet').classList.remove('hidden'); paint(); }
  $('o-pdftools').onclick = open;
  const openTab = (k) => { st.act = k; open(); }; { const pg = $('ed-page'), ex = $('ed-export'); if (pg) pg.onclick = () => openTab('blank'); if (ex) ex.onclick = () => { if (L.TB) L.TB.commit(); openTab('flatten'); }; }
  $('pt-close').onclick = () => $('pt-sheet').classList.add('hidden'); $('pt-sheet').addEventListener('click', (e) => { if (e.target === $('pt-sheet')) $('pt-close').click(); });
  $('pt-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { st.act = b.dataset.k; paint(); } });
  $('pt-go').onclick = () => { const X = (L.ptx || {})[st.act]; if (X && X.run) X.run(); else if (st.act === 'merge') $('pt-file').click(); else go(); };
  $('pt-file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; merge(f); };
  L.pdftools = { st, loadLib, srcBytes, toBlob, base, pick, paint, T, h: { msg: (t) => { $('pt-msg').textContent = t; }, close: () => $('pt-sheet').classList.add('hidden') }, open, openTab, ranges, onBack() { if ($('pt-sheet').classList.contains('hidden')) return false; $('pt-close').click(); return true; } };
})();
