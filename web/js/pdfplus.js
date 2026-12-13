/* Pagae 1.1 - more PDF tools (re-implemented from the pdfcraft feature list, MIT OR Apache-2.0, using pdf-lib + pdf.js):
 * insert pages from another PDF, split at chosen pages, document properties, clean/sanitize, redaction, form filling, attachments.
 * Every result is saved as a NEW book; the original is never changed. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, P = L.pdftools, T = P.T, st = P.st;
  const esc = (s) => A.esc(String(s == null ? '' : s));
  const X = (L.ptx = L.ptx || {});
  const msg = (t) => P.h.msg(t);
  const fail = (e) => A.toast(e && e.message ? e.message : String(e), 4600);
  const pdfjsDoc = () => { const c = A.active(); return c && c.src && c.src.pdf ? c.src.pdf : null; };
  const nameOf = (n) => String(n).replace(/^[A-Z]{6}\+/, '');
  const LOAD = { updateMetadata: false };
  const pickFile = (accept) => new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.style.display = 'none'; document.body.appendChild(i); i.onchange = () => { const f = i.files[0]; i.remove(); res(f || null); }; i.addEventListener('cancel', () => { i.remove(); res(null); }); i.click(); });
  const field = (id, lab, ph, val, type) => `<label class="note" for="${id}" style="margin-top:12px;display:block">${lab}</label><input id="${id}" class="pt-in" type="${type || 'text'}" autocomplete="off" placeholder="${esc(ph || '')}" value="${esc(val || '')}">`;
  const check = (id, lab, on) => `<label class="switch" style="margin-top:10px"><span>${lab}</span><input type="checkbox" id="${id}"${on ? ' checked' : ''}></label>`;
  const btn = (id, lab) => `<button id="${id}" class="btn primary" style="margin-top:14px;width:100%">${lab}</button>`;
  const busy = async (fn) => { if (st.busy) return; st.busy = true; try { await fn(); } catch (e) { fail(e); } st.busy = false; msg(''); P.paint(); };
  const done = (t) => { P.h.close(); A.toast(t || T('Saved as a new book in your library.', 'Kitaplığına yeni kitap olarak kaydedildi.'), 3400); };

  /* ---- 1. insert pages from another PDF ---- */
  X.insert = {
    name: () => T('Insert pages', 'Sayfa ekle'),
    hint: () => T('Takes pages from another PDF and puts them inside this book at the place you choose.', 'Başka bir PDF’den sayfalar alıp bu kitabın içinde seçtiğin yere koyar.'),
    render(el) { if (el.dataset.k === 'insert') return; el.dataset.k = 'insert'; el.innerHTML = field('px-pos', T('Insert after page (0 = at the start, empty = at the end)', 'Hangi sayfadan sonra (0 = en başa, boş = en sona)'), '3', '', 'text') + field('px-rng', T('Pages of the other PDF (empty = all)', 'Diğer PDF’in sayfaları (boş = hepsi)'), '1-3, 7', '') + btn('px-go', T('Choose PDF and insert…', 'PDF seç ve ekle…')); el.querySelector('#px-go').onclick = () => X.insert.run(); },
    async run() {
      const f = await pickFile('application/pdf,.pdf'); if (!f) return;
      await busy(async () => {
        const lib = await P.loadLib(), a = await lib.PDFDocument.load(await P.srcBytes(), LOAD), b = await lib.PDFDocument.load(new Uint8Array(await f.arrayBuffer()), LOAD), n = a.getPageCount();
        const pv = $v('px-pos').trim(), pos = pv === '' ? n : Math.max(0, Math.min(n, parseInt(pv, 10) || 0)), rv = $v('px-rng'), idx = rv.trim() ? P.ranges(rv, b.getPageCount()) : b.getPageIndices();
        msg(T('Working…', 'İşleniyor…')); const pages = await a.copyPages(b, idx); pages.forEach((p, i) => a.insertPage(pos + i, p));
        await A.importBlob(P.toBlob(await a.save()), P.base() + ' (+' + idx.length + ' pages).pdf'); done();
      });
    },
  };
  const $v = (id) => { const e = document.getElementById(id); return e ? e.value : ''; };
  const $c = (id) => { const e = document.getElementById(id); return !!(e && e.checked); };

  /* ---- 2. split at chosen pages ---- */
  X.splitat = {
    name: () => T('Split at…', 'Şuradan böl'),
    hint: () => T('Cuts the book after the pages you type. Example: 5, 12 makes pages 1-5, 6-12 and the rest.', 'Kitabı yazdığın sayfalardan sonra keser. Örnek: 5, 12 → 1-5, 6-12 ve kalanı.'),
    render(el) { if (el.dataset.k === 'splitat') return; el.dataset.k = 'splitat'; el.innerHTML = field('sa-at', T('Cut after pages', 'Şu sayfalardan sonra kes'), '5, 12', '') + btn('sa-go', T('Split', 'Böl')); el.querySelector('#sa-go').onclick = () => X.splitat.run(); },
    run() {
      return busy(async () => {
        const lib = await P.loadLib(), doc = await lib.PDFDocument.load(await P.srcBytes(), LOAD), n = doc.getPageCount();
        const cuts = P.ranges($v('sa-at'), n).map((i) => i + 1).filter((p) => p < n); if (!cuts.length) throw new Error(T(`Type page numbers between 1 and ${n - 1}.`, `1 ile ${n - 1} arasında sayfa numaraları yaz.`));
        const bounds = [0, ...cuts, n]; let made = 0;
        for (let k = 0; k < bounds.length - 1; k++) { msg(T(`Writing part ${k + 1} of ${bounds.length - 1}…`, `Parça ${k + 1} / ${bounds.length - 1} yazılıyor…`)); const idx = []; for (let i = bounds[k]; i < bounds[k + 1]; i++) idx.push(i); const out = await P.pick(doc, lib, idx); await A.importBlob(P.toBlob(await out.save()), `${P.base()} - ${bounds[k] + 1}-${bounds[k + 1]}.pdf`, { open: false }); made++; }
        P.h.close(); A.toast(T(`${made} parts saved to your library.`, `${made} parça kitaplığına kaydedildi.`), 3600);
      });
    },
  };

  /* ---- 3. document properties ---- */
  const fontsOf = (doc, lib) => {
    const set = new Set(), N = lib.PDFName; const pages = doc.getPages().slice(0, 60);
    for (const p of pages) { try { const res = p.node.Resources(); const fd = res && res.lookup(N.of('Font'), lib.PDFDict); if (!fd) continue; for (const [, ref] of fd.entries()) { const f = doc.context.lookup(ref); const bf = f && f.get && f.get(N.of('BaseFont')); if (bf) set.add(nameOf(bf.decodeText ? bf.decodeText() : String(bf).replace(/^\//, ''))); } } catch (e) { /* skip */ } }
    return [...set];
  };
  X.props = {
    name: () => T('Properties', 'Özellikler'),
    hint: () => T('Edit the title, author, subject and keywords stored inside the PDF, and see its fonts.', 'PDF’in içindeki başlık, yazar, konu ve anahtar kelimeleri düzenle, yazı tiplerini gör.'),
    go: () => T('Save properties', 'Özellikleri kaydet'),
    render(el) {
      if (el.dataset.k === 'props') return; el.dataset.k = 'props'; el.innerHTML = '<p class="note">' + T('Reading…', 'Okunuyor…') + '</p>';
      (async () => {
        try {
          const lib = await P.loadLib(), doc = await lib.PDFDocument.load(await P.srcBytes(), LOAD), fonts = fontsOf(doc, lib), pj = pdfjsDoc(); let att = 0; try { att = Object.keys((await pj.doc.getAttachments()) || {}).length; } catch (e) { /* none */ }
          const g = (f) => { try { return doc[f]() || ''; } catch (e) { return ''; } };
          el.innerHTML = field('pp-title', T('Title', 'Başlık'), '', g('getTitle')) + field('pp-author', T('Author', 'Yazar'), '', g('getAuthor')) + field('pp-subject', T('Subject', 'Konu'), '', g('getSubject')) + field('pp-keys', T('Keywords (comma separated)', 'Anahtar kelimeler (virgülle)'), '', (doc.getKeywords && doc.getKeywords()) || '')
            + `<p class="note" style="margin-top:14px"><b>${T('Pages', 'Sayfa')}:</b> ${doc.getPageCount()} · <b>${T('Attachments', 'Ekler')}:</b> ${att}<br><b>${T('Fonts', 'Yazı tipleri')}:</b> ${fonts.length ? esc(fonts.join(', ')) : T('none found (scanned or image-only)', 'bulunamadı (taranmış ya da yalnızca resim)')}<br><b>${T('Created with', 'Oluşturan')}:</b> ${esc(g('getCreator') || '—')} / ${esc(g('getProducer') || '—')}</p>`;
        } catch (e) { el.innerHTML = '<p class="note">' + esc(e.message) + '</p>'; }
      })();
    },
    run() {
      return busy(async () => {
        if (!document.getElementById('pp-title')) return; const lib = await P.loadLib(), doc = await lib.PDFDocument.load(await P.srcBytes(), LOAD);
        doc.setTitle($v('pp-title')); doc.setAuthor($v('pp-author')); doc.setSubject($v('pp-subject')); doc.setKeywords($v('pp-keys').split(/[,;]/).map((s) => s.trim()).filter(Boolean)); doc.setModificationDate(new Date());
        await A.importBlob(P.toBlob(await doc.save()), P.base() + ' (properties).pdf'); done();
      });
    },
  };

  /* ---- 4. clean / sanitize ---- */
  X.clean = {
    name: () => T('Clean', 'Temizle'),
    hint: () => T('Removes hidden data before you share a PDF. Saved as a new PDF.', 'PDF’i paylaşmadan önce gizli verileri siler. Yeni PDF olarak kaydedilir.'),
    go: () => T('Clean', 'Temizle'),
    render(el) { if (el.dataset.k === 'clean') return; el.dataset.k = 'clean'; el.innerHTML = check('cl-meta', T('Document info and XMP metadata (author, title, tools…)', 'Belge bilgisi ve XMP üstverisi (yazar, başlık, araçlar…)'), true) + check('cl-att', T('Embedded files and file attachments', 'Gömülü dosyalar ve dosya ekleri'), true) + check('cl-js', T('Scripts and automatic actions', 'Betikler ve otomatik eylemler'), true) + check('cl-com', T('Comments and markups (notes, highlights, drawings)', 'Yorumlar ve işaretler (not, vurgu, çizim)'), false) + check('cl-link', T('Links', 'Bağlantılar'), false) + check('cl-bm', T('Bookmarks (outline)', 'Yer imleri (içindekiler)'), false); },
    run() {
      return busy(async () => {
        const lib = await P.loadLib(), doc = await lib.PDFDocument.load(await P.srcBytes(), LOAD), N = lib.PDFName, cat = doc.catalog, ctx = doc.context; msg(T('Working…', 'İşleniyor…')); const r = sanitize(doc, lib, { meta: $c('cl-meta'), att: $c('cl-att'), js: $c('cl-js'), com: $c('cl-com'), link: $c('cl-link'), bm: $c('cl-bm') });
        await A.importBlob(P.toBlob(await doc.save()), P.base() + ' (clean).pdf'); done(T(`Cleaned (${r} items removed). Saved as a new book.`, `Temizlendi (${r} öğe silindi). Yeni kitap olarak kaydedildi.`));
      });
    },
  };
  function sanitize(doc, lib, o) {
    const N = lib.PDFName, cat = doc.catalog, ctx = doc.context; let n = 0;
    if (o.meta) { try { const ir = ctx.trailerInfo.Info, info = ir && ctx.lookup(ir); if (info && info.keys) for (const k of [...info.keys()]) { info.delete(k); n++; } } catch (e) { /* none */ } if (cat.has(N.of('Metadata'))) { cat.delete(N.of('Metadata')); n++; } }
    if (o.js) { for (const k of ['OpenAction', 'AA']) if (cat.has(N.of(k))) { cat.delete(N.of(k)); n++; } }
    try { const names = cat.lookup(N.of('Names')); if (names && names.has) { if (o.att && names.has(N.of('EmbeddedFiles'))) { names.delete(N.of('EmbeddedFiles')); n++; } if (o.js && names.has(N.of('JavaScript'))) { names.delete(N.of('JavaScript')); n++; } } } catch (e) { /* none */ }
    if (o.bm && cat.has(N.of('Outlines'))) { cat.delete(N.of('Outlines')); n++; }
    if (o.att || o.com || o.link || o.js) for (const p of doc.getPages()) {
      const an = p.node.lookup(N.of('Annots')); if (!an || !an.size) continue; const keep = [];
      for (let i = 0; i < an.size(); i++) { const ref = an.get(i), a = ctx.lookup(ref), t = a && a.get && a.get(N.of('Subtype')), s = t ? String(t).replace('/', '') : ''; let drop = false;
        if (s === 'FileAttachment' && o.att) drop = true; else if (s === 'Link' && o.link) drop = true; else if (s === 'Widget') drop = false; else if (s !== 'Link' && s !== 'FileAttachment' && s !== 'Popup' && o.com) drop = true; else if (s === 'Popup' && o.com) drop = true;
        if (o.js && a && a.has && a.has(N.of('AA'))) { a.delete(N.of('AA')); n++; } if (drop) n++; else keep.push(ref); }
      if (keep.length !== an.size()) { if (keep.length) p.node.set(N.of('Annots'), ctx.obj(keep)); else p.node.delete(N.of('Annots')); }
    }
    return n;
  }

  /* ---- 5. redaction ---- */
  const PATTERNS = { mail: ['[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+', 'E-mail', 'E-posta'], phone: ['\\+?\\d[\\d\\s().-]{8,}\\d', 'Phone', 'Telefon'], tc: ['\\b\\d{11}\\b', '11-digit ID', '11 haneli no'], iban: ['\\b[A-Z]{2}\\d{2}(?:\\s?[A-Z0-9]{4}){3,7}(?:\\s?[A-Z0-9]{1,4})?\\b', 'IBAN', 'IBAN'] };
  const sel = new Set();
  X.redact = {
    name: () => T('Redact', 'Karart'),
    hint: () => T('Finds the words you type and blacks them out. Every page with a match is turned into a picture, so the hidden text is truly gone (it cannot be selected or copied any more).', 'Yazdığın kelimeleri bulup kara kutuyla kapatır. Eşleşen her sayfa resme çevrilir; gizlenen metin gerçekten silinir (seçilemez, kopyalanamaz).'),
    go: () => T('Redact', 'Karart'),
    render(el) {
      if (el.dataset.k === 'redact') return; el.dataset.k = 'redact';
      el.innerHTML = field('rd-terms', T('Words to black out (comma separated)', 'Karartılacak kelimeler (virgülle)'), 'Ahmet, 12345', '') + field('rd-pages', T('Only these pages (empty = all)', 'Yalnızca bu sayfalar (boş = hepsi)'), '1-10', '')
        + '<div class="rd-chips" style="margin-top:12px;display:flex;flex-wrap:wrap;gap:8px">' + Object.keys(PATTERNS).map((k) => `<button class="chip${sel.has(k) ? ' on' : ''}" data-p="${k}" style="border:0;border-radius:16px;padding:8px 12px;background:var(--panel2);color:var(--text);font:13px system-ui">${T(PATTERNS[k][1], PATTERNS[k][2])}</button>`).join('') + '</div>'
        + check('rd-clean', T('Also clear metadata and bookmarks', 'Üstveriyi ve yer imlerini de temizle'), true) + '<p class="note" style="margin-top:10px">' + T('Works on PDFs that have a text layer. Scanned pages have no text to find. Words split across two lines may be missed: always check the result.', 'Metin katmanı olan PDF’lerde çalışır. Taranmış sayfalarda aranacak metin yoktur. İki satıra bölünmüş kelimeler kaçabilir: sonucu mutlaka kontrol et.') + '</p>';
      el.querySelectorAll('.chip').forEach((b) => { b.onclick = () => { const k = b.dataset.p; if (sel.has(k)) sel.delete(k); else sel.add(k); b.classList.toggle('on'); b.style.background = sel.has(k) ? 'var(--accent)' : 'var(--panel2)'; b.style.color = sel.has(k) ? '#fff' : 'var(--text)'; }; b.style.background = sel.has(b.dataset.p) ? 'var(--accent)' : 'var(--panel2)'; });
    },
    run() {
      return busy(async () => {
        const pj = pdfjsDoc(); if (!pj) throw new Error(T('Open a PDF first.', 'Önce bir PDF aç.'));
        const terms = $v('rd-terms').split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean), res = terms.map((t) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')); for (const k of sel) res.push(new RegExp(PATTERNS[k][0], 'gi'));
        if (!res.length) throw new Error(T('Type a word or pick a pattern first.', 'Önce bir kelime yaz ya da bir kalıp seç.'));
        const lib = await P.loadLib(), doc = await lib.PDFDocument.load(await P.srcBytes(), LOAD), n = doc.getPageCount(), scope = $v('rd-pages').trim() ? P.ranges($v('rd-pages'), n) : [...Array(n).keys()], SC = 2, hits = new Map(), mctx = document.createElement('canvas').getContext('2d'); let total = 0;
        for (const i of scope) {
          msg(T(`Searching page ${i + 1} of ${n}…`, `Sayfa ${i + 1} / ${n} aranıyor…`)); const page = await pj.doc.getPage(i + 1), vp = page.getViewport({ scale: SC }), tc = await page.getTextContent(), rects = [];
          for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const m = pj.pdfjs.Util.transform(vp.transform, it.transform), w = it.width * SC, fh = Math.hypot(m[2], m[3]) || 10; mctx.font = (/mono|courier/i.test(tc.styles[it.fontName] && tc.styles[it.fontName].fontFamily || '') ? 'monospace' : /serif/i.test(tc.styles[it.fontName] && tc.styles[it.fontName].fontFamily || '') && !/sans/i.test(tc.styles[it.fontName].fontFamily) ? 'serif' : 'sans-serif').replace(/^/, '100px ');
            for (const re of res) { re.lastIndex = 0; let r; while ((r = re.exec(it.str))) { if (!r[0].length) { re.lastIndex++; continue; } const tot = mctx.measureText(it.str).width || 1, a0 = mctx.measureText(it.str.slice(0, r.index)).width / tot, a1 = mctx.measureText(it.str.slice(0, r.index + r[0].length)).width / tot, x0 = m[4] + w * a0, x1 = m[4] + w * a1; rects.push([x0 - 2, m[5] - fh * 0.95, x1 - x0 + 4, fh * 1.25]); total++; } } }
          if (rects.length) hits.set(i, rects);
        }
        if (!hits.size) throw new Error(T('Nothing found to redact.', 'Karartılacak bir şey bulunamadı.'));
        let k = 0; for (const [i, rects] of hits) {
          k++; msg(T(`Blacking out page ${i + 1} (${k}/${hits.size})…`, `Sayfa ${i + 1} karartılıyor (${k}/${hits.size})…`)); const page = await pj.doc.getPage(i + 1), vp = page.getViewport({ scale: SC }), cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height); const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
          await page.render({ canvasContext: cx, viewport: vp }).promise; cx.fillStyle = '#000'; for (const r of rects) cx.fillRect(r[0], r[1], r[2], r[3]);
          const jpg = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.88)), img = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer())), v1 = page.getViewport({ scale: 1 }); const np = doc.insertPage(i, [v1.width, v1.height]); np.drawImage(img, { x: 0, y: 0, width: v1.width, height: v1.height }); doc.removePage(i + 1); cv.width = cv.height = 0;
        }
        sanitize(doc, lib, { meta: $c('rd-clean'), bm: $c('rd-clean'), att: true, js: true });
        await A.importBlob(P.toBlob(await doc.save()), P.base() + ' (redacted).pdf'); done(T(`${total} places blacked out on ${hits.size} pages. Saved as a new book.`, `${hits.size} sayfada ${total} yer karartıldı. Yeni kitap olarak kaydedildi.`));
      });
    },
  };

  /* ---- 6. form filling ---- */
  const kind = (lib, f) => { for (const k of ['PDFTextField', 'PDFCheckBox', 'PDFDropdown', 'PDFRadioGroup', 'PDFOptionList']) if (f instanceof lib[k]) return k; return 'other'; };
  let formDoc = null;
  X.form = {
    name: () => T('Fill form', 'Form doldur'),
    hint: () => T('Fills the form fields of this PDF (text, checkboxes, lists, options).', 'Bu PDF’in form alanlarını doldurur (metin, onay kutusu, liste, seçenek).'),
    go: () => T('Save filled form', 'Doldurulmuş formu kaydet'),
    render(el) {
      if (el.dataset.k === 'form') return; el.dataset.k = 'form'; formDoc = null; el.innerHTML = '<p class="note">' + T('Reading…', 'Okunuyor…') + '</p>';
      (async () => {
        try {
          const lib = await P.loadLib(), doc = await lib.PDFDocument.load(await P.srcBytes(), LOAD), fields = doc.getForm().getFields(); formDoc = { lib, doc, fields };
          if (!fields.length) { el.innerHTML = '<p class="note">' + T('This PDF has no fillable form fields.', 'Bu PDF’te doldurulabilir form alanı yok.') + '</p>'; formDoc = null; return; }
          el.innerHTML = fields.map((f, i) => { const nm = esc(f.getName()), t = kind(lib, f);
            if (t === 'PDFTextField') return field('fm' + i, nm, '', f.getText() || '');
            if (t === 'PDFCheckBox') return check('fm' + i, nm, f.isChecked());
            if (t === 'PDFDropdown' || t === 'PDFRadioGroup' || t === 'PDFOptionList') { const cur = (t === 'PDFRadioGroup' ? f.getSelected() : (f.getSelected() || [])[0]) || ''; return `<label class="note" for="fm${i}" style="margin-top:12px;display:block">${nm}</label><select id="fm${i}" class="pt-in"><option value=""></option>${f.getOptions().map((o) => `<option${o === cur ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`; }
            return `<p class="note" style="margin-top:12px">${nm}: ${T('(not supported here: signature or button)', '(burada desteklenmiyor: imza veya düğme)')}</p>`; }).join('') + check('fm-flat', T('Flatten (lock the answers into the page)', 'Düzleştir (cevapları sayfaya işle)'), false);
        } catch (e) { el.innerHTML = '<p class="note">' + esc(e.message) + '</p>'; }
      })();
    },
    run() {
      return busy(async () => {
        if (!formDoc) throw new Error(T('No form to save.', 'Kaydedilecek form yok.')); const { lib, doc, fields } = formDoc; msg(T('Working…', 'İşleniyor…'));
        if (!window.fontkit) await new Promise((r, j) => { const s = document.createElement('script'); s.src = new URL('vendor/fontkit.umd.min.js', document.baseURI).href; s.onload = r; s.onerror = j; document.head.appendChild(s); }); doc.registerFontkit(window.fontkit);
        const font = await doc.embedFont(await (await fetch(new URL('vendor/fonts/LiberationSans-Regular.ttf', document.baseURI).href)).arrayBuffer(), { subset: true }), form = doc.getForm();
        fields.forEach((f, i) => { const t = kind(lib, f), v = document.getElementById('fm' + i); if (!v) return;
          if (t === 'PDFTextField') f.setText(v.value || undefined); else if (t === 'PDFCheckBox') { if (v.checked) f.check(); else f.uncheck(); } else if (t === 'PDFDropdown' || t === 'PDFOptionList') { if (v.value) f.select(v.value); else f.clear(); } else if (t === 'PDFRadioGroup') { if (v.value) f.select(v.value); } });
        form.updateFieldAppearances(font); if ($c('fm-flat')) form.flatten();
        await A.importBlob(P.toBlob(await doc.save()), P.base() + ' (filled).pdf'); done();
      });
    },
  };

  /* ---- 7. attachments ---- */
  async function saveFile(name, bytes) {
    if (L.native) { try { await L.native.sendFile(new Blob([bytes]), name, 'application/octet-stream', 'share'); return; } catch (e) { /* fall back */ } }
    const blob = new Blob([bytes], { type: 'application/octet-stream' });
    if (window.LumenNative && window.LumenNative.shareFile) { const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); }); try { window.LumenNative.shareFile(name, 'application/octet-stream', b64); return; } catch (e) { /* fall back */ } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  X.files = {
    name: () => T('Attachments', 'Ekler'),
    hint: () => T('Files hidden inside this PDF. Tap one to save or share it.', 'Bu PDF’in içine gömülü dosyalar. Kaydetmek ya da paylaşmak için dokun.'),
    render(el) {
      if (el.dataset.k === 'files') return; el.dataset.k = 'files'; el.innerHTML = '<p class="note">' + T('Reading…', 'Okunuyor…') + '</p>';
      (async () => {
        try {
          const pj = pdfjsDoc(), at = (await pj.doc.getAttachments()) || {}, list = Object.values(at);
          if (!list.length) { el.innerHTML = '<p class="note">' + T('This PDF has no attachments.', 'Bu PDF’te ek yok.') + '</p>'; return; }
          el.innerHTML = list.map((f, i) => `<button class="btn" data-i="${i}" style="margin-top:10px;width:100%;text-align:left">${esc(f.filename)} · ${Math.max(1, Math.round(f.content.length / 1024))} KB</button>`).join('');
          el.querySelectorAll('button').forEach((b) => { b.onclick = () => { const f = list[+b.dataset.i]; saveFile(f.filename, f.content); }; });
        } catch (e) { el.innerHTML = '<p class="note">' + esc(e.message) + '</p>'; }
      })();
    },
  };

  /* ---- bookmarks when merging: one entry per source PDF ---- */
  P.addOutline = function (doc, lib, items) {
    const N = lib.PDFName, H = lib.PDFHexString, ctx = doc.context; if (doc.catalog.has(N.of('Outlines')) || !items.length) return false;
    const root = ctx.nextRef(), refs = items.map(() => ctx.nextRef());
    items.forEach((it, i) => { const d = ctx.obj({ Title: H.fromText(it.title), Parent: root, Dest: [doc.getPage(it.page).ref, N.of('XYZ'), null, null, null] }); if (i > 0) d.set(N.of('Prev'), refs[i - 1]); if (i < items.length - 1) d.set(N.of('Next'), refs[i + 1]); ctx.assign(refs[i], d); });
    ctx.assign(root, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: items.length })); doc.catalog.set(N.of('Outlines'), root); return true;
  };


  /* ---- 8. conversions (Pagae 1.3): PDF -> pictures, PDF -> text, smaller PDF ---- */
  X.toimg = {
    name: () => T('To pictures', 'Resme çevir'),
    hint: () => T('Saves the pages as JPEG pictures in one zip file.', 'Sayfaları tek bir zip dosyasında JPEG resim olarak kaydeder.'),
    go: () => T('Make pictures', 'Resimleri yap'),
    render(el) { if (el.dataset.k === 'toimg') return; el.dataset.k = 'toimg'; el.innerHTML = field('ti-pages', T('Pages (empty = all)', 'Sayfalar (boş = hepsi)'), '1-5', '') + `<p class="note" style="margin-top:12px">${T('Quality', 'Kalite')}</p><div class="seg" id="ti-q"><button data-v="1.5">${T('Normal', 'Normal')}</button><button data-v="2.5" class="on">${T('High', 'Yüksek')}</button></div>`; el.querySelector('#ti-q').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; el.querySelectorAll('#ti-q button').forEach((x) => x.classList.toggle('on', x === b)); }; },
    run() {
      return busy(async () => {
        const pj = pdfjsDoc(); if (!pj) throw new Error(T('Open a PDF first.', 'Önce bir PDF aç.')); const n = pj.doc.numPages, idx = $v('ti-pages').trim() ? P.ranges($v('ti-pages'), n) : [...Array(n).keys()];
        const sc = +((document.querySelector('#ti-q .on') || {}).dataset || {}).v || 2.5, zip = new (await L.zip())();
        for (let k = 0; k < idx.length; k++) { const i = idx[k]; msg(T(`Page ${i + 1} (${k + 1}/${idx.length})…`, `Sayfa ${i + 1} (${k + 1}/${idx.length})…`)); const page = await pj.doc.getPage(i + 1), vp = page.getViewport({ scale: sc }), cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height); const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); await page.render({ canvasContext: cx, viewport: vp }).promise; zip.file(`${P.base()}-${String(i + 1).padStart(3, '0')}.jpg`, await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9))); cv.width = cv.height = 0; }
        msg(T('Packing…', 'Paketleniyor…')); const z = await zip.generateAsync({ type: 'blob', compression: 'STORE' }); P.h.close();
        await L.native.sendFile(z, P.base() + ' (pictures).zip', 'application/zip', 'save'); A.toast(T(`${idx.length} pictures ready.`, `${idx.length} resim hazır.`), 3000);
      });
    },
  };
  X.totext = {
    name: () => T('To text', 'Metne çevir'),
    hint: () => T('Saves all the text of the PDF as a .txt file, page by page. Scanned pages need text recognition (OCR) first.', 'PDF’in tüm metnini sayfa sayfa .txt dosyası olarak kaydeder. Taranmış sayfalar için önce metin tanıma (OCR) gerekir.'),
    go: () => T('Make text file', 'Metin dosyası yap'),
    render(el) { if (el.dataset.k === 'totext') return; el.dataset.k = 'totext'; el.innerHTML = check('tt-marks', T('Mark where each page starts', 'Her sayfanın başını işaretle'), true); },
    run() {
      return busy(async () => {
        const c = A.active(), src = c && c.src; if (!src) throw new Error(T('Open a PDF first.', 'Önce bir PDF aç.')); const out = []; let chars = 0;
        for (let i = 0; i < src.count; i++) { if (i % 10 === 0) msg(T(`Reading page ${i + 1} of ${src.count}…`, `Sayfa ${i + 1} / ${src.count} okunuyor…`)); let t = ''; try { t = await src.text(i); } catch (e) { /* skip */ } chars += t.trim().length; out.push(($c('tt-marks') ? `--- ${T('Page', 'Sayfa')} ${i + 1} ---\n` : '') + t.trim()); }
        if (!chars) throw new Error(T('This PDF has no text layer. Use text recognition (OCR) first.', 'Bu PDF’te metin katmanı yok. Önce metin tanıma (OCR) kullan.'));
        P.h.close(); await L.native.sendFile(new Blob(['﻿' + out.join('\n\n')], { type: 'text/plain' }), P.base() + '.txt', 'text/plain', 'save'); A.toast(T('Text file ready.', 'Metin dosyası hazır.'));
      });
    },
  };
  X.compress = {
    name: () => T('Make smaller', 'Küçült'),
    hint: () => T('Re-saves the photos inside the PDF at a lower quality. Text stays sharp and selectable. PDFs without photos shrink little.', 'PDF içindeki fotoğrafları daha düşük kalitede yeniden kaydeder. Metin net ve seçilebilir kalır. Fotoğrafsız PDF’ler az küçülür.'),
    go: () => T('Make smaller', 'Küçült'),
    render(el) { if (el.dataset.k === 'compress') return; el.dataset.k = 'compress'; el.innerHTML = `<p class="note" style="margin-top:12px">${T('Strength', 'Güç')}</p><div class="seg" id="cp-q"><button data-v="1">${T('Light', 'Hafif')}</button><button data-v="2" class="on">${T('Balanced', 'Dengeli')}</button><button data-v="3">${T('Strong', 'Güçlü')}</button></div>`; el.querySelector('#cp-q').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; el.querySelectorAll('#cp-q button').forEach((x) => x.classList.toggle('on', x === b)); }; },
    run() {
      return busy(async () => {
        const lvl = +((document.querySelector('#cp-q .on') || {}).dataset || {}).v || 2, maxSide = [0, 2400, 1600, 1100][lvl], q = [0, 0.82, 0.7, 0.55][lvl];
        const bytes = await P.srcBytes(), lib = await P.loadLib(), doc = await lib.PDFDocument.load(bytes, LOAD), N = lib.PDFName, ctx = doc.context; let n = 0, saved = 0, seen = 0;
        const objs = ctx.enumerateIndirectObjects();
        for (const [ref, obj] of objs) {
          if (!(obj instanceof lib.PDFRawStream)) continue; const d = obj.dict; if (String(d.get(N.of('Subtype'))) !== '/Image') continue;
          const f = d.get(N.of('Filter')); if (String(f) !== '/DCTDecode' || d.get(N.of('SMask')) || d.get(N.of('Mask'))) continue; // only plain JPEG photos
          const cs = String(d.get(N.of('ColorSpace')) || ''); if (cs && cs !== '/DeviceRGB' && cs !== '/DeviceGray') continue; seen++;
          if (seen % 3 === 0) msg(T(`Photo ${seen}…`, `Fotoğraf ${seen}…`));
          try {
            const old = obj.contents, bm = await createImageBitmap(new Blob([old], { type: 'image/jpeg' })), s = Math.min(1, maxSide / Math.max(bm.width, bm.height)), w = Math.max(1, Math.round(bm.width * s)), h = Math.max(1, Math.round(bm.height * s));
            const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bm, 0, 0, w, h); bm.close && bm.close();
            const nb = new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/jpeg', q))).arrayBuffer()); cv.width = cv.height = 0;
            if (nb.length >= old.length * 0.95) continue; // not worth it
            const nd = ctx.obj({ Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: cs === '/DeviceGray' ? 'DeviceRGB' : 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode', Length: nb.length });
            ctx.assign(ref, lib.PDFRawStream.of(nd, nb)); saved += old.length - nb.length; n++;
          } catch (e) { /* keep the original picture */ }
        }
        if (!n) throw new Error(T('No photos could be made smaller in this PDF.', 'Bu PDF’te küçültülebilecek fotoğraf bulunamadı.'));
        const out = await doc.save({ useObjectStreams: true }), mb = (x) => (x / 1048576).toFixed(1) + ' MB';
        await A.importBlob(P.toBlob(out), P.base() + ' (smaller).pdf'); done(T(`${n} photos re-saved: ${mb(bytes.length)} → ${mb(out.length)}. Saved as a new book.`, `${n} fotoğraf yeniden kaydedildi: ${mb(bytes.length)} → ${mb(out.length)}. Yeni kitap olarak kaydedildi.`));
      });
    },
  };

  const sheet = document.getElementById('pt-sheet'); if (sheet) new MutationObserver(() => { if (sheet.classList.contains('hidden')) { const x = document.getElementById('pt-x'); if (x) { x.dataset.k = ''; x.innerHTML = ''; } } }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
})();
