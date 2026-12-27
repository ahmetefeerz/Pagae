/* Pagae 3.0 - the book that comes with the app: "Black Holes" (Turkish, or English for every other language). Its files are in
 * web/books/blackholes; they are packed into a real EPUB on the phone the first time it is opened, without the internet, and from
 * then on it is a book like any other: it can be deleted, shared and opened again from here. Nothing is added to the library
 * unasked: a small card offers it (on Home until it is opened or dismissed, on the empty shelf, and always under Add). */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), DIR = 'books/blackholes/', VER = 1;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lang = () => ((L.i18n.lang || document.documentElement.lang || 'en').slice(0, 2) === 'tr' ? 'tr' : 'en');
  const bytes = async (f) => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.blob(); };
  /** the whole EPUB of one language, from the files of the app */
  async function pack(lg) {
    const list = (await (await fetch(DIR + 'books.json')).json())[lg], items = [{ path: 'mimetype', blob: new Blob(['application/epub+zip']) }, { path: 'META-INF/container.xml', blob: new Blob([`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="${lg}/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`]) }];
    const got = await Promise.all(list.files.map(bytes)); list.files.forEach((f, i) => items.push({ path: f, blob: got[i] }));
    return { blob: await L.album._zip.zipStore(items, null, 'application/epub+zip'), title: list.full };
  }
  const mine = async () => (await A.db.all()).find((b) => b.sample === lang() + VER);
  let busy = null;
  async function open() {
    if (busy) return busy;
    busy = (async () => {
      const have = await mine(); if (have) { if (have.deleted) { const r = await A.db.get(have.id); r.deleted = 0; delete r.deleted; await A.db.put(r); } await A.openFromLibrary(have.id); done(); return have.id; }
      const lg = lang(), { blob, title } = await pack(lg), id = await A.importBlob(blob, title + '.epub', { open: false }); if (!id) return null;
      const rec = await A.db.get(id); rec.sample = lg + VER; rec.title = title; await A.db.put(rec); done(); await A.openFromLibrary(id); return id;
    })().catch((e) => { console.error(e); A.toast(T('The sample book could not be opened.', 'Örnek kitap açılamadı.')); return null; }).finally(() => { busy = null; });
    return busy;
  }
  const done = () => { A.store.set('sampleSeen', VER); for (const c of document.querySelectorAll('.sb-card:not(.sb-empty)')) c.remove(); };
  const card = (x) => `<div class="sb-card"><button class="sb-open" type="button" data-sb="open"><img src="${DIR}img/cover.webp" alt="" loading="lazy"><span><em>${esc(T('Comes with Pagae', 'Pagae ile geliyor'))}</em><b>${esc(T('Black Holes', 'Kara Delikler'))}</b><i>${esc(T('An illustrated book with moving pictures and questions for Efai. Works offline.', 'Hareketli resimleri ve Efai soruları olan resimli bir kitap. İnternetsiz okunur.'))}</i></span></button>${x ? `<button class="sb-x" type="button" data-sb="x" aria-label="${esc(T('Hide this suggestion', 'Bu öneriyi gizle'))}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>` : ''}</div>`;
  /** the card for Home: only until the book has been opened or the card closed */
  const home = () => (A.store.get('sampleSeen', 0) >= VER ? '' : card(true));
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-sb]'); if (!b) return; if (b.dataset.sb === 'x') done(); else open(); });
  { const at = $('empty') && $('empty').querySelector('.empty-acts'); if (at) { const d = document.createElement('div'); d.id = 'empty-sample'; at.after(d); const draw = () => { d.innerHTML = (L.pgd && L.pgd.app ? `<h3>${esc(T('Sample documents', 'Örnek belgeler'))}</h3>${L.pgd.app.shelf()}` : '') + card(false).replace('sb-card', 'sb-card sb-empty'); }; draw(); addEventListener('DOMContentLoaded', draw); document.addEventListener('lumen-lang', draw); const p = L.onShelf; L.onShelf = (all) => { if (p) p(all); if (!all.some((b) => !b.deleted)) draw(); }; } }
  L.sampleBook = { open, pack, home, mine };
})();
