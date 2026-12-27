/* Pagae 1.6 - sharing a book in its own format. A PDF goes out as .pdf, a comic as .cbz, a Word file as .docx, and so on: the
 * bytes the user added, under the right name and type. Before 1.6 the reader's Share sent every non-PDF book as ".cbz".
 * Converted copies (an Office file as PDF, an album as PDF or as its photos) are offered next to the original, never instead
 * of it, and only where they make sense for that kind of book. Nothing here changes the stored book. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  const KINDS = {
    pdf: { ext: 'pdf', mime: 'application/pdf', label: 'PDF' },
    cbz: { ext: 'cbz', mime: 'application/vnd.comicbook+zip', label: 'CBZ' },
    epub: { ext: 'epub', mime: 'application/epub+zip', label: 'EPUB' },
    docx: { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Word' },
    xlsx: { ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', label: 'Excel' },
    pagae: { ext: 'pagae', mime: 'application/vnd.pagae.document', label: 'Pagae' },
    notebook: { ext: 'pagae-notebook', mime: 'application/x-pagae-notebook', label: 'Pagae' },
    pptx: { ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', label: 'PowerPoint' },
  };
  /** the format a stored book is shared in; unknown types keep their bytes and go out as a plain file */
  const kind = (rec) => KINDS[rec && rec.type] || { ext: (rec && rec.type) || 'bin', mime: 'application/octet-stream', label: String((rec && rec.type) || 'file').toUpperCase() };
  /** a file name without characters that file systems or chat apps reject, ending in the right extension once */
  function fileName(title, ext) {
    let t = String(title || 'Pagae').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 120) || 'Pagae';
    const re = new RegExp('\\.' + ext + '$', 'i'); if (!re.test(t)) t += '.' + ext; return t;
  }
  const busy = () => A.toast(T('Preparing…', 'Hazırlanıyor…'), 1400);
  async function full(rec) { const f = rec && await A.db.get(rec.id); if (!f || !f.blob || !f.blob.size) throw new Error(T('Could not read the file.', 'Dosya okunamadı.')); return f; }

  /** the book exactly as it was added */
  async function original(rec, action = 'share') {
    const f = await full(rec), k = kind(rec); busy();
    return L.native.sendFile(f.blob, fileName(rec.title, k.ext), k.mime, action);
  }
  /** an Office book as the PDF Pagae lays out for reading (the original file is not touched) */
  async function officeAsPdf(rec, action = 'share') {
    const f = await full(rec); busy();
    const pages = A.officePages ? await A.officePages(f) : null;
    if (!pages || !pages.size) throw new Error(T('Could not prepare the pages.', 'Sayfalar hazırlanamadı.'));
    return L.native.sendFile(pages, fileName(rec.title, 'pdf'), 'application/pdf', action);
  }

  /** what can be shared for this book, most useful first; each entry: { id, title, sub, run(action) } */
  function options(rec) {
    const k = kind(rec), out = [];
    if (rec.type === 'album' && L.album) {
      out.push({ id: 'photos', title: T('Share the photos', 'Fotoğrafları paylaş'), sub: T('Each photo as it was added, in album order.', 'Her fotoğraf eklendiği gibi, albüm sırasıyla.'), run: () => L.album.sharePhotos(rec) });
      out.push({ id: 'pdf', title: T('Share as PDF', 'PDF olarak paylaş'), sub: T('One page per photo, with captions. The album stays as it is.', 'Her fotoğraf bir sayfa, açıklamalarıyla. Albüm olduğu gibi kalır.'), run: (a) => L.album.sharePdf(rec, a) });
      return out;
    }
    out.push({ id: 'orig', title: T('Original file ({0})').replace('{0}', '.' + k.ext), sub: T('Exactly the file you added, in its own format.', 'Eklediğin dosyanın kendisi, kendi biçiminde.'), run: (a) => original(rec, a) });
    if (A.isOffice && A.isOffice(rec) && A.officePages && window.LumenNative && window.LumenNative.officePagesStart) out.push({ id: 'pdf', title: T('As PDF', 'PDF olarak'), sub: T('The pages as Pagae shows them. Opens anywhere; the original stays as it is.', 'Sayfalar Pagae’de göründüğü gibi. Her yerde açılır; asıl dosya olduğu gibi kalır.'), run: (a) => officeAsPdf(rec, a) });
    if (rec.type === 'pdf' && !rec.locked && A.current && A.current.id === rec.id && A.annots && A.annots.items && A.annots.items.length && $('o-pdftools'))
      out.push({ id: 'marked', title: T('With my highlights and notes', 'Vurgularım ve notlarımla'), sub: T('Makes a new PDF with your marks drawn in, then you can share it.', 'İşaretlerin işlenmiş yeni bir PDF yapar, sonra paylaşabilirsin.'), run: () => { if (L.pdftools && L.pdftools.openTab) L.pdftools.openTab('flatten'); else $('o-pdftools').click(); } });
    return out;
  }

  /** a Pagae document has its own export (PDF, Word, web page, video); without it, it goes out as the file it is */
  const docSheet = (rec) => { const g = rec.type === 'pagae' && L.pgd && L.pgd.app; if (!g || !g.exportSheet) return false; Promise.resolve(g.exportSheet(rec)).catch(fail); return true; };
  const fail = (e) => { if (e && e.message) A.toast(e.message, 3600); };
  /** Share: the original right away when that is the only sensible choice, otherwise a short list that says what each choice sends */
  function share(rec) {
    if (!rec) return; if (rec.type === 'notebook' && L.nbhub) { L.nbhub.exportSheet(rec); return; } if (docSheet(rec)) return; const opts = options(rec);
    if (opts.length === 1) { Promise.resolve().then(() => opts[0].run('share')).catch(fail); return; }
    $('ls-title').textContent = T('Share', 'Paylaş');
    $('ls-body').innerHTML = `<p class="note sh-what">${A.esc(rec.title)}</p>` + opts.map((o, i) => `<button class="opt" data-sh="${i}"><b>${A.esc(o.title)}</b><span>${A.esc(o.sub)}</span></button>`).join('');
    $('lib-sheet').classList.remove('hidden');
    $('ls-body').querySelectorAll('[data-sh]').forEach((b) => { b.onclick = () => { $('lib-sheet').classList.add('hidden'); Promise.resolve().then(() => opts[+b.dataset.sh].run('share')).catch(fail); }; });
  }
  /** printing goes through Android's print service, which reads PDFs */
  function print(rec) { if (rec.type === 'pdf') return original(rec, 'print').catch(fail); if (A.isOffice && A.isOffice(rec) && window.LumenNative && window.LumenNative.officePagesStart) return officeAsPdf(rec, 'print').catch(fail); if (rec.type === 'album' && L.album) return L.album.sharePdf(rec, 'print').catch(fail); return null; }
  /** 2.0 - Save & export: one sheet for every way a book leaves Pagae. The library keeps its own copy inside the app; these make
   *  a separate copy in the phone's files (Downloads, or a folder and name the user picks), share it, or open it in another app.
   *  An Office book can go out as its own file or as PDF; what goes out is always the latest saved version of the book. */
  const saveable = (rec) => {
    if (rec.type === 'album') return L.album && L.album.sharePdf ? [{ id: 'pdf', label: 'PDF', run: (a) => L.album.sharePdf(rec, a) }] : [];
    const k = kind(rec), out = [{ id: 'orig', label: T('Original file ({0})').replace('{0}', '.' + k.ext), run: (a) => original(rec, a) }];
    if (A.isOffice && A.isOffice(rec) && A.officePages && window.LumenNative && window.LumenNative.officePagesStart) out.push({ id: 'pdf', label: 'PDF', run: (a) => officeAsPdf(rec, a) });
    return out;
  };
  function exportSheet(rec) {
    if (!rec) return; if (rec.type === 'notebook' && L.nbhub) { L.nbhub.exportSheet(rec); return; } if (docSheet(rec)) return; const fmts = saveable(rec); if (!fmts.length) { share(rec); return; }
    let fmt = 0; const nat = L.native && L.native.android;
    const acts = [
      ['download', T('Save to phone'), nat ? T('Into Download/Pagae. You will see where it went.') : T('Downloads it in this browser.')],
      ['save', T('Save as…'), T('Pick the folder and the file name yourself.')],
      ['share', T('Share', 'Paylaş'), T('Send it with another app.')],
    ];
    if (nat) acts.push(['open', T('Open in another app'), T('Opens a copy in an app of your choice.')]);
    const draw = () => {
      $('ls-title').textContent = T('Save & export');
      $('ls-body').innerHTML = `<p class="note sh-what">${A.esc(rec.title)}</p>` +
        (fmts.length > 1 ? `<div class="seg two sh-fmt" role="radiogroup" aria-label="${A.esc(T('Format'))}">` + fmts.map((f, i) => `<button role="radio" aria-checked="${i === fmt}" class="${i === fmt ? 'on' : ''}" data-f="${i}">${A.esc(f.label)}</button>`).join('') + '</div>' : '') +
        acts.map(([id, t, sub]) => `<button class="opt" data-x="${id}"><b>${A.esc(t)}</b><span>${A.esc(sub)}</span></button>`).join('') +
        `<p class="note sh-lib">${A.esc(T('Your library keeps its own copy inside Pagae. Saving makes a separate copy in the phone\'s files; changing one does not change the other.'))}</p>`;
      $('ls-body').querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { fmt = +b.dataset.f; draw(); }; });
      $('ls-body').querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { $('lib-sheet').classList.add('hidden'); const x = b.dataset.x;
        if (x === 'share' && fmts.length === 1 && rec.type !== 'album') { share(rec); return; }
        Promise.resolve().then(() => fmts[fmt].run(x)).catch(fail); }; });
    };
    draw(); $('lib-sheet').classList.remove('hidden');
  }
  L.share = { kind, fileName, options, share, print, original, exportSheet };
})();
