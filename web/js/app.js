/* Lumen app shell: library (IndexedDB), reader chrome, settings, page sound. */
(function () {
  'use strict';
  const L = window.Lumen, $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('lumen.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('lumen.' + k, JSON.stringify(v)); } catch (e) { if (!store._warned) { store._warned = true; setTimeout(() => toast(L.i18n.t('Settings could not be saved: storage is full.', 'Ayarlar kaydedilemedi: depolama dolu.'), 4200), 0); } } },
  };

  // ---- IndexedDB library ----------------------------------------------------------------------
  // Two stores since 2.1: "books" holds the small record (title, page, size...), "files" holds the bytes under the same id.
  // Saving the reading position therefore no longer rewrites the whole PDF. Older books keep their bytes inside the record
  // until they are next saved; nothing is moved in one big step, so a full disk cannot break the library.
  const db = (() => {
    let p = null, split = false; const seen = new Map(); // id -> the Blob object last read from / written to "files"
    const open = () => p || (p = new Promise((res, rej) => {
      const ok = (r) => { split = r.result.objectStoreNames.contains('files'); res(r.result); };
      const r = indexedDB.open('lumen', 2);
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('books')) d.createObjectStore('books', { keyPath: 'id' }); if (!d.objectStoreNames.contains('files')) d.createObjectStore('files'); };
      r.onsuccess = () => ok(r);
      r.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); const r1 = indexedDB.open('lumen'); r1.onsuccess = () => ok(r1); r1.onerror = () => rej(r1.error); }; // could not upgrade: keep working the old way
    }));
    const run = async (mode, fn) => { const d = await open(), names = split ? ['books', 'files'] : ['books']; return new Promise((res, rej) => { const t = mode === 'readwrite' ? d.transaction(names, mode, { durability: 'strict' }) : d.transaction(names, mode), out = {}; /* strict: on the disk before it counts as saved, so a phone that dies a second later keeps it */ fn(t.objectStore('books'), split ? t.objectStore('files') : null, out); t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Storage is full.')); }); };
    const req = (q, cb) => { q.onsuccess = () => cb(q.result); };
    // 4.1: a phone that dies while it saves can leave one record that cannot be read, and then getAll() fails for the whole library.
    // The records are read one by one instead, and the hurt one is made again from its file and the small facts remembered beside it.
    const MEM = 'pagae.shelfmem', tried = new Set(); let memT = 0;
    const facts = () => { try { return JSON.parse(localStorage.getItem(MEM)) || {}; } catch (e) { return {}; } };
    const remember = (books) => { clearTimeout(memT); memT = setTimeout(() => { const m = {}; for (const r of books) { const o = m[r.id] = {}; for (const k in r) { if (/^(blob|design|dThumb|dThumbHi|thumb|thumbHi|coverMode|coverPick|coverOf|ownDesign|ownCover)$/.test(k)) continue; const v = r[k]; if (v != null && JSON.stringify(v).length < 300) o[k] = v; } } try { localStorage.setItem(MEM, JSON.stringify(m)); } catch (e) { /* only a help */ } }, 1500); };
    async function oneByOne() {
      const k = await run('readonly', (b, f, out) => { req(b.getAllKeys(), (v) => { out.ids = v; }); if (f) req(f.getAllKeys(), (v) => { out.keys = v; }); }), have = new Set(k.keys || []), known = facts(), books = [], hurt = [];
      for (const id of k.ids || []) {
        try { books.push((await run('readonly', (b, f, out) => { req(b.get(id), (v) => { out.rec = v; }); })).rec); }
        catch (e) { console.warn('book record', id); if (have.has(id)) { books.push(Object.assign({ title: T('Untitled', 'Adsız'), type: 'pdf', count: 1, last: 0, thumb: '', thumbHi: '' }, known[id], { id, hurt: true })); if (!tried.has(id)) { tried.add(id); hurt.push(id); } } }
      }
      if (hurt.length) setTimeout(async () => { let n = 0; for (const id of hurt) if (await mend(id, known[id]).catch((e) => { console.warn('book record', e); return false; })) n++; if (n && !current) { await renderShelf(); if (L.hub && L.hub.tab === 'home') L.hub.home(); } }, 300);
      return { books, keys: k.keys, hurt: true };
    }
    const mending = new Map(), mend = (id, was) => { if (!mending.has(id)) mending.set(id, make(id, was)); return mending.get(id); };
    async function make(id, was) {
      const kept = L.vault && L.vault.record(id); if (kept) { await run('readwrite', (b) => { b.put(kept); }); return true; }   // 5.1: the phone's own copy of the record is whole
      const blob = (await run('readonly', (b, f, out) => { req(f.get(id), (v) => { out.blob = v; }); })).blob; if (!blob) return false;
      const h = new Uint8Array(await blob.slice(0, 5).arrayBuffer()), type = (was && was.type) || (String.fromCharCode(...h) === '%PDF-' ? 'pdf' : 'epub'), src = await L.openBook(blob, ((was && was.title) || 'x') + '.' + type);
      const rec = Object.assign({ title: String(src.title || '').trim().slice(0, 200) || T('Untitled', 'Adsız'), last: 0, opened: Date.now(), added: Date.now(), modified: 0 }, was, { id, type: src.type, count: src.count, size: blob.size, locked: !!src.locked, thumb: src.locked ? '' : await thumbnail(src), thumbHi: src.locked ? '' : await thumbnail(src, 600) });
      if (src.type === 'notebook') { rec.thumb = L.nb.cover(src.nb, 360); rec.thumbHi = L.nb.cover(src.nb, 600); } else if (L.studio && src.type !== 'pagae' && src.type !== 'album' && !src.comic && !rec.locked) await L.studio.prepare(rec, src).catch(() => false);
      if (src.close) src.close(); await run('readwrite', (b) => { b.put(rec); }); return true;
    }
    return {
      /** every record without its bytes; hasFile tells whether the bytes are stored */
      all: async () => { const o = await run('readonly', (b, f, out) => { req(b.getAll(), (v) => { out.books = v; }); if (f) req(f.getAllKeys(), (k) => { out.keys = k; }); }).catch(() => oneByOne()); if (!o.hurt) remember(o.books || []); const keys = new Set(o.keys || []); return (o.books || []).map((r) => { const m = Object.assign({}, r); m.hasFile = !!r.blob || keys.has(r.id); delete m.blob; return m; }); },
      /** one record with its bytes as .blob */
      get: async (id) => { const read = () => run('readonly', (b, f, out) => { req(b.get(id), (v) => { out.rec = v; }); if (f) req(f.get(id), (v) => { out.blob = v; }); }), o = await read().catch(async (e) => { if (!split || mending.has(id) && !(await mending.get(id).catch(() => false))) throw e || new Error('not readable'); await mend(id, facts()[id]); return read(); }); const r = o.rec; if (!r) return r; if (o.blob) { r.blob = o.blob; seen.set(id, o.blob); } return r; },
      /** saves the record; the bytes are written only when they are new or have changed */
      put: async (rec) => {
        if (!split) { await run('readwrite', (b) => { b.put(rec); }); return; }
        const meta = Object.assign({}, rec), blob = meta.blob; delete meta.blob; delete meta.hasFile; delete meta.hurt; const write = !!blob && seen.get(rec.id) !== blob;
        await run('readwrite', (b, f) => { if (write) f.put(blob, rec.id); b.put(meta); });
        if (write) seen.set(rec.id, blob); if (L.vault) L.vault.book(meta, write ? blob : null);
      },
      del: async (id) => { seen.delete(id); await run('readwrite', (b, f) => { b.delete(id); if (f) f.delete(id); }); if (L.vault) L.vault.gone('rec:' + id); },
    };
  })();

  // ---- page-turn sound (procedural, see sound.js); ON by default on first launch ----------------
  const soundCfg = () => ({ on: store.get('sound', true), style: store.get('soundStyle', 'auto'), volume: store.get('soundVol', 0.7) });
  const pageSound = new L.PageSound(soundCfg);
  $('gl').addEventListener('pointerdown', () => pageSound.warm(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pageSound.sleep(); }); addEventListener('pagehide', () => pageSound.sleep());
  // ---- 5.2: the phone is short of memory (MainActivity.onTrimMemory): what is not on the screen gives its pictures back
  L.trim = () => { if (L.efaiSky) L.efaiSky.trim(); if (L.homeStage) L.homeStage.trim(); if (document.hidden && reader && reader.src) reader.trim(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden || !reader || !reader.src) return; if (reader.trimmed) { reader.trimmed = false; reader.ensureTextures(); } reader.requestFrame(); /* a fresh picture after a long time away */ });

  // ---- toast ------------------------------------------------------------------------------------
  let toastT = 0;
  const T = (en, tr) => (L.i18n && L.i18n.t ? L.i18n.t(en, tr) : en);
  /** a short message; [action] = { label, run } adds one button (2.0: "Undo" after a delete) */
  function toast(msg, ms = 2600, action) { const t = $('toast'); t.textContent = msg; t.classList.toggle('has-act', !!action);
    if (action) { const b = document.createElement('button'); b.className = 'toast-act'; b.type = 'button'; b.textContent = L.i18n.t(action.label); b.onclick = () => { t.classList.add('hidden'); clearTimeout(toastT); action.run(); }; t.appendChild(b); }
    t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), action ? Math.max(ms, 5000) : ms); }

  // ---- state ------------------------------------------------------------------------------------
  const hooks = {};
  let reader = null, viewer = null, annots = null, mode = null, ro = false, current = null, chromeT = 0, saveT = 0;
  const QDESC = { low: 'Faster rendering with simplified page deformation and shadows.', normal: 'Enhanced page curvature, lighting and dynamic shadows.', high: 'Maximum page realism with advanced curvature, lighting, shadows and paper effects.', ultra: 'Everything in High, drawn at a higher resolution on top of 4x MSAA for the smoothest edges. Uses more battery; steps down by itself if the phone is slow.' };
  function defaultQuality() {
    const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
    return cores >= 8 && mem >= 6 ? 'high' : 'normal';
  }
  let quality = store.get('quality', null) || (L.gfx ? 'auto' : defaultQuality());

  // ---- library UI -------------------------------------------------------------------------------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  async function renderShelf() {
    if (hooks.shelf) return hooks.shelf(await db.all());
    const books = (await db.all()).sort((a, b) => (b.opened || 0) - (a.opened || 0));
    $('empty').classList.toggle('hidden', books.length > 0);
    $('shelf').innerHTML = books.map((b) => {
      const pct = b.count > 1 ? Math.round(100 * (b.last || 0) / (b.count - 1)) : 0;
      return `<div class="card" data-id="${b.id}"><div class="cover" style="background-image:url(${L.app && L.app.coverUrl ? L.app.coverUrl(b) : b.thumbHi || b.thumb || ''})"></div>
        <button class="del" data-del="${b.id}" aria-label="Remove ${esc(b.title)}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        <div class="meta"><b>${esc(b.title)}</b><span>${b.type.toUpperCase()} · ${b.count} pages${pct ? ' · ' + pct + '%' : ''}</span><div class="bar-prog"><i style="width:${pct}%"></i></div></div></div>`;
    }).join('');
  }
  $('shelf').addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del) { e.stopPropagation(); if (confirm('Remove this book from Pagae?')) { await db.del(del.dataset.del); L.Annots.drop(del.dataset.del); renderShelf(); } return; }
    const card = e.target.closest('.card'); if (card) openFromLibrary(card.dataset.id);
  });
  // 1.6: what to add - a file, a new photo album or a scan - instead of going straight to the file picker
  $('btn-add').onclick = () => {
    if (!L.album) return $('picker').click();
    const H = L.hub, G = L.pgd && L.pgd.app, thing = { file: 'file', notebook: 'notebook', quick: 'quick', scan: 'scan', album: 'album', sample: 'book', samples: 'sample' }, row = (k, t, d) => `<button class="opt${L.ob ? ' has-ob' : ''}" data-add="${k}">${L.ob ? L.ob(thing[k] || 'doc') : ''}<b>${esc(t)}</b><span>${esc(d)}</span></button>`;
    $('ls-title').textContent = T('Add or create', 'Ekle ya da oluştur');
    $('ls-body').innerHTML = row('file', T('A book or document', 'Kitap veya belge'), T('PDF, EPUB, comic (CBZ), Word, Excel, PowerPoint or Pagae document from your phone.', 'Telefonundan PDF, EPUB, çizgi roman (CBZ), Word, Excel, PowerPoint ya da Pagae belgesi.'))
      + (G && H && H.KINDS ? `<h3 class="add-h">${esc(T('New document', 'Yeni belge'))}</h3><div class="add-kinds">${H.KINDS().filter((k) => k[0] !== 'import').map(([k, n]) => `<button data-add="doc:${k}">${H.kindIcon(k)}<span>${esc(n)}</span></button>`).join('')}<button data-add="doc:efai">${L.ob ? L.ob('efai') : '<svg class="ef-mk" viewBox="0 0 100 100" aria-hidden="true"><use href="#efai-mark"/></svg>'}<span>${esc(T('With Efai', 'Efai ile'))}</span></button></div>` : '')
      + (L.nbhub ? row('notebook', T('New notebook', 'Yeni not defteri'), T('Typed notes, to-dos, pictures and voice recordings; write by hand in the 3D book.', 'Yazılı notlar, yapılacaklar, resimler ve ses kayıtları; 3B kitapta elle yaz.')) : '')
      + (L.nbedit ? row('quick', T('Quick note', 'Hızlı not'), T('Opens straight to an empty page; saved as you type.', 'Doğrudan boş bir sayfa açar; yazdıkça kaydedilir.')) : '')
      + ($('btn-scan') ? row('scan', T('Scan a document', 'Belge tara'), T('Use the camera to make a clean PDF.', 'Kamerayla temiz bir PDF yap.')) : '')
      + row('album', T('3D photo album', '3D fotoğraf albümü'), T('From photos, slides or a sentence to Efai: a real book with a cover, chapters and turning pages.', 'Fotoğraflardan, sunumdan ya da Efai’ye bir cümleden: kapağı, bölümleri ve çevrilen sayfalarıyla gerçek bir kitap.'))
      + (L.sampleBook ? row('sample', T('Sample book: Black Holes', 'Örnek kitap: Kara Delikler'), T('An illustrated book with moving pictures and questions for Efai. Works offline.', 'Hareketli resimleri ve Efai soruları olan resimli bir kitap. İnternetsiz okunur.')) : '')
      + (G && G.samples ? row('samples', T('Sample documents', 'Örnek belgeler'), T('See what a Pagae document can do, then change it.', 'Bir Pagae belgesinin neler yapabildiğini gör, sonra değiştir.')) : '');
    $('lib-sheet').classList.remove('hidden');
    $('ls-body').querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => { $('lib-sheet').classList.add('hidden'); const a = b.dataset.add; if (a === 'file') $('picker').click(); else if (a.startsWith('doc:')) H.newDoc(a.slice(4)); else if (a === 'samples') G.samples(); else if (a === 'sample') L.sampleBook.open(); else if (a === 'album') H.setTab('albums'); else if (a === 'notebook') L.nbhub.createSheet(); else if (a === 'quick') H.quickNote(); else $('btn-scan').click(); }; });
  };
  $('picker').onchange = async () => {
    const fs = Array.from($('picker').files); $('picker').value = ''; if (!fs.length) return;
    if (fs.length === 1) { await importBlob(fs[0], fs[0].name); return; }
    if (L.album && (await Promise.all(fs.map((f) => L.album.isPhoto(f).catch(() => false)))).every(Boolean)) { L.album.create(fs); return; }   // several photos: one album
    let n = 0; for (const f of fs) if (await importBlob(f, f.name, { open: false }).catch(() => null)) n++;   // several files go to the shelf, one after the other
    if (n) toast(T('Added to the library: {0}', 'Kitaplığa eklendi: {0}').replace('{0}', n), 3600);
  };

  /** the first page as a small JPEG: [h] 360 for lists, 600 for the shelf cards (1.8: sharp on big and sideways screens) */
  async function thumbnail(source, h = 360) {
    try {
      const c = await source.render(0, h), o = document.createElement('canvas'); o.width = c.width; o.height = c.height;
      o.getContext('2d').drawImage(c, 0, 0); return o.toDataURL('image/jpeg', h > 400 ? 0.82 : 0.8);
    } catch (e) { return ''; }
  }
  // ---- bringing a file in -------------------------------------------------------------------------
  // The size shown is the number of bytes that were really read, never what a provider claims. A file is kept only after it
  // has been read, recognised, stored and read back; a half-copied file is never left in the library.
  const IMPORT_MSG = () => ({
    empty: T('This file is empty (0 bytes), so there is nothing to open. If it is in a cloud drive or a chat app, download it to the phone first, then add it again.', 'Bu dosya boş (0 bayt), açılacak bir şey yok. Bulut sürücüsünde ya da bir sohbet uygulamasındaysa önce telefona indir, sonra yeniden ekle.'),
    unreadable: T('The file could not be read. The app it comes from may still be downloading it. Try again in a moment.', 'Dosya okunamadı. Geldiği uygulama onu hâlâ indiriyor olabilir. Birazdan yeniden dene.'),
    unavailable: T('The file is not available right now. Open it in the app it comes from, wait for the download, then share it with Pagae again.', 'Dosya şu an kullanılamıyor. Geldiği uygulamada aç, indirilmesini bekle, sonra yeniden Pagae ile paylaş.'),
    denied: T('Pagae was not allowed to read this file. Add it with the + button instead.', 'Pagae\'nın bu dosyayı okumasına izin verilmedi. Bunun yerine + düğmesiyle ekle.'),
    incomplete: T('The file was not copied completely, so it was not added. Check free storage and try again.', 'Dosya tam kopyalanamadığı için eklenmedi. Boş depolama alanını kontrol edip yeniden dene.'),
    damaged: T('This PDF is damaged and cannot be read.', 'Bu PDF bozuk, okunamıyor.'),
    lost: T('This book\'s file is missing or empty - it was not saved completely when it was added. Remove it from the library and add it again.', 'Bu kitabın dosyası eksik ya da boş; eklenirken tam kaydedilmemiş. Kitaplıktan kaldırıp yeniden ekle.'),
  });
  const importErr = (kind) => { const e = new Error(IMPORT_MSG()[kind] || kind); e.kind = kind; return e; };
  const BIG = 48 * 1048576;
  /** bytes that are known to be readable: small files are read whole, big ones are probed at both ends */
  async function readable(blob) {
    const size = blob.size;
    if (!size) throw importErr('empty');
    if (size <= BIG) { let buf; try { buf = await blob.arrayBuffer(); } catch (e) { throw importErr('unreadable'); } if (!buf.byteLength) throw importErr('empty'); if (buf.byteLength !== size) throw importErr('incomplete'); return { blob: new Blob([buf], { type: blob.type || '' }), size: buf.byteLength }; }
    try { const n = 4096, a = await blob.slice(0, n).arrayBuffer(), z = await blob.slice(size - n, size).arrayBuffer(); if (a.byteLength !== n || z.byteLength !== n) throw importErr('incomplete'); } catch (e) { throw e.kind ? e : importErr('unreadable'); }
    return { blob, size };
  }
  /** the bytes of book [id] replaced by an edited copy (the Office editor saved over it). The new bytes are opened first (a file
   *  that does not open never replaces a good one), its page count and cover are made again, the pages made from the old bytes are
   *  dropped (rev is also part of their cache key) and the stored record is read back: if it did not keep, the old one is put back. */
  async function replaceBlob(id, blob) {
    const rec = await db.get(id); if (!rec || !blob || !blob.size) return false;
    const old = Object.assign({}, rec), type = (rec.blob && rec.blob.type) || blob.type;
    let count = rec.count, thumb = rec.thumb, thumbHi = rec.thumbHi || '';
    try { const src = await L.openBook(blob, rec.title + '.' + rec.type); count = src.count || count; if (!src.locked) { thumb = (await thumbnail(src).catch(() => '')) || thumb; thumbHi = (await thumbnail(src, 600).catch(() => '')) || ''; } if (src.close) src.close(); }
    catch (e) { console.error(e); return false; }
    rec.blob = new Blob([blob], { type }); rec.rev = (rec.rev || 0) + 1; rec.size = blob.size; rec.count = count; rec.thumb = thumb; rec.thumbHi = thumbHi; rec.modified = Date.now();
    officePdf.delete(id);
    try { await db.put(rec); const back = await db.get(id); if (!back || !back.blob || back.blob.size !== blob.size) throw new Error('not kept'); }
    catch (e) { console.error(e); await db.put(old).catch(() => {}); renderShelf(); return false; }
    if (current && current.id === id) { current.rev = rec.rev; current.size = rec.size; current.count = rec.count; current.blob = rec.blob; }
    renderShelf(); return true;
  }
  /** the book on the shelf that is this very file: the same size, the same beginning, middle and end */
  async function sameFile(ok, name) {
    const type = (/\.(pdf|epub|cbz|docx|xlsx|pptx|pagae)$/i.exec(name || '') || [])[1]; if (!type || !ok.size) return null;
    const cut = (b) => { const s = b.size, k = 32768; return new Blob([b.slice(0, k), b.slice(Math.max(0, (s >> 1) - k), (s >> 1) + k), b.slice(Math.max(0, s - k))]).arrayBuffer(); }; let mine = null;
    for (const r of await db.all()) {
      if (r.deleted || r.size !== ok.size || r.type !== type.toLowerCase()) continue; const f = await db.get(r.id).catch(() => null); if (!f || !f.blob || f.blob.size !== ok.size) continue;
      mine = mine || new Uint8Array(await cut(ok.blob)); const b = new Uint8Array(await cut(f.blob)); if (b.length === mine.length && b.every((v, i) => v === mine[i])) return r;
    }
    return null;
  }
  async function importBlob(blob, name, o = {}) {
    if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));   // a file from another app can come while the later scripts are still being read
    if (L.album && o.open !== false && await L.album.isPhoto(blob).catch(() => false)) { L.album.create([blob instanceof File ? blob : new File([blob], name || 'photo.jpg', { type: blob.type })]); return null; }   // 1.6: a photo starts a photo album
    showLoading(true); let id = null;
    try {
      let ok = await readable(blob), src; const twin = o.copy ? null : await sameFile(ok, name);
      if (twin) { toast(T('This file is already in your library.', 'Bu dosya zaten kitaplığında.'), 2600); if (o.open !== false) await openFromLibrary(twin.id); return twin.id; }   // 3.1: no silent second copy
      if (L.nb && /\.(md|markdown|txt)$/i.test(name || '')) ok = await textNotebook(ok, name);   // 2.1: Markdown and text files become notebooks
      try { src = await L.openBook(ok.blob, name); } catch (e) { if (e && (e.name === 'InvalidPDFException' || e.name === 'FormatError')) throw importErr('damaged'); throw e; }
      const title = src.type === 'notebook' && src.nb && src.nb.title ? src.nb.title : (src.type === 'epub' || src.type === 'pagae') && String(src.title || '').trim() ? String(src.title).trim().slice(0, 200) : name.replace(/\.(pdf|epub|cbz|zip|docx|xlsx|pptx|pagae|pagae-album|pagae-notebook|md|markdown|txt)$/i, '');
      id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const rec = { id, title, type: src.type, count: src.count, last: 0, opened: Date.now(), added: Date.now(), size: ok.size, modified: blob.lastModified || 0, locked: !!src.locked, thumb: src.locked ? '' : await thumbnail(src), thumbHi: src.locked ? '' : await thumbnail(src, 600), blob: ok.blob };
      if (src.type === 'notebook') { rec.nbPages = L.nb.live(src.nb).length; rec.thumb = L.nb.cover(src.nb, 360); rec.thumbHi = L.nb.cover(src.nb, 600); if (o.folder) rec.nbFolder = o.folder; }
      if (L.studio && src.type !== 'pagae' && src.type !== 'notebook' && src.type !== 'album' && !src.comic && !rec.locked) await L.studio.prepare(rec, src).catch(() => false);   // 2.2: a Pagae design beside the original cover
      if (src.comic) rec.comic = true;
      let stored = false;
      try { await db.put(rec); const back = await db.get(id); stored = !!(back && back.blob && back.blob.size === ok.size); if (!stored) await db.del(id).catch(() => {}); }
      catch (e) { await db.del(id).catch(() => {}); }
      if (!stored) toast(T('Not enough storage to keep this book; opening it once.', 'Bu kitabı saklamak için yeterli depolama yok; bir kereliğine açılıyor.'), 3600);
      if (src.cut) toast(T('This file seems to be cut short; Pagae opened the part that is there. If pages are missing, download it again.', 'Bu dosya yarım inmiş görünüyor; Pagae var olan bölümünü açtı. Sayfa eksikse dosyayı yeniden indir.'), 7000);
      if (src.type === 'notebook' && stored) L.nb.index(rec, src.nb);
      if (!(stored && L.covers && L.covers.take(rec, src)) && src.close) src.close();   // 4.1: the cover maker reads a few pages of it first, then closes it
      if (o.open !== false) await openBook(rec, rec.type === 'pagae' && !stored ? { src: await L.openBook(ok.blob, name), mode: 'book' } : {});
      return stored ? rec.id : null;
    } catch (e) { if (!e.cancelled) { console.error(e); toast(e.kind ? e.message : T('Could not open this file: ', 'Bu dosya açılamadı: ') + e.message, e.kind ? 6500 : 4200); } } finally { showLoading(false); }
  }
  /** a .md / .txt file as a packed notebook; binary or undecodable bytes are refused with a plain message */
  async function textNotebook(ok, name) {
    const buf = new Uint8Array(await ok.blob.arrayBuffer()); let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { throw Object.assign(new Error(T('This file is not readable text (it is not UTF-8). Save it as UTF-8 text and try again.', 'Bu dosya okunabilir metin değil (UTF-8 değil). UTF-8 metin olarak kaydedip yeniden dene.')), { kind: 'text' }); }
    if (/\u0000/.test(text.slice(0, 4096))) throw Object.assign(new Error(T('This file is not a text file.', 'Bu dosya bir metin dosyası değil.')), { kind: 'text' });
    if (!text.trim()) throw importErr('empty');
    const title = name.replace(/\.(md|markdown|txt)$/i, ''), nb = /\.txt$/i.test(name) ? L.nb.fromText(text, title) : L.nb.fromMarkdown(text, title);
    const packed = await L.nb.pack(nb); return { blob: packed, size: packed.size };
  }
  /** changes a few fields of a stored book and nothing else */
  async function patchRec(id, o) { const r = await db.get(id); if (!r) return null; Object.assign(r, o); await db.put(r).catch(() => {}); return r; }
  const AT = 'lumen.at';
  /** the page a book was left at when the app ended before its record was written */
  async function applyPlace() { let v = null; try { v = JSON.parse(localStorage.getItem(AT) || 'null'); localStorage.removeItem(AT); } catch (e) { /* unreadable */ } if (!Array.isArray(v) || !(v[1] >= 0)) return; const r = await db.get(v[0]).catch(() => null); if (r && r.last !== v[1]) { r.last = v[1]; await db.put(r).catch(() => {}); } }
  async function openFromLibrary(id) {
    showLoading(true);
    try {
      if (!current) await applyPlace(); const rec = await db.get(id); if (!rec) return;
      if (!rec.blob || !rec.blob.size) { toast(IMPORT_MSG().lost, 7000); return; }
      if (rec.size !== rec.blob.size) rec.size = rec.blob.size;   // records from older versions may carry a size the provider made up
      rec.opened = Date.now(); db.put(rec).catch(() => {}); await openBook(rec);
    } catch (e) { if (!e.cancelled) toast(e && (e.name === 'InvalidPDFException' || e.name === 'FormatError') ? IMPORT_MSG().damaged : 'Could not open this book.', 4200); } finally { showLoading(false); }
  }
  const showLoading = (on) => $('loading').classList.toggle('hidden', !on);

  // ---- reading screens: book (3D) and PDF viewer ---------------------------------------------------
  const active = () => (mode === 'doc' ? (L.docview && L.docview.view) : mode === 'viewer' ? viewer : mode === 'comic' ? comic : reader);
  let comic = null;   // 3.0: the comic reader; it answers to the same calls as the 3D reader, so the other modules see it as L.app.reader
  const chromeEls = () => (mode === 'viewer' ? ['v-top', 'v-bottom'] : ['top', 'bottom']);
  function ensureReader() {
    if (reader) return reader;
    reader = new L.Reader($('gl'), {
      change: updateUi,
      turnSound: () => {},   // told once for every page change (reader._commitTurn); what is heard follows the paper itself:
      leaf: (c, ev, slot) => { const n = reader.count || 1, i = slot.done ? slot.from : reader.cur, t = reader.src && reader.src.type; pageSound.follow(c, ev, { paper: t === 'pagae' || t === 'pgd' ? 'glossy' : t === 'cbz' ? 'thin' : 'page', under: 1 - Math.exp(-(slot.forward ? i + 2 : n - i) / 90), vary: Math.sin((i + (slot.forward ? 1 : 0)) * 12.9898) }); },
      turned: () => { if (navigator.vibrate && store.get('sound', true) && store.get('touchFeel', true)) navigator.vibrate(6); },
      toggleChrome: () => { if (!ro) setChrome($('top').classList.contains('off')); },
      zoomChange: showZoom,
      select: (info) => { selInfo = info; showBar('new'); clearTimeout(chromeT); },
      selClear: () => { if (barMode === 'new') hideBar(); },
      hint: (m) => toast(m, 3200),
      noteAt: (p, x, y) => hooks.noteAt && hooks.noteAt(p, x, y),
      error: (m) => toast(m),
      drawn: (r, moving) => { if (L.live && mode === 'book') L.live.frame(r, moving); }, liveTap: (i, x, y) => !!(L.live && reader.src && L.live.tap(reader.src, i, x, y)),
      regained: () => { applyTheme(themeId, false); },
    });
    reader.decorate = (i, canvas) => { if (annots) annots.paint(i, canvas); };
    reader.getAnnots = () => annots;
    applyTheme(themeId, false);
    return reader;
  }
  function ensureViewer() {
    if (viewer) return viewer;
    viewer = new L.PdfViewer($('viewer'), {
      change: updateUi,
      toggleChrome: () => { if (!ro) setChrome($('v-top').classList.contains('off')); },
      zoomChange: showZoom,
      fullscreen: () => { if (L.vview) L.vview.toggle(); },
      scrolled: (v) => { if (L.live && mode === 'viewer') L.live.scrolled(v); }, liveTap: (i, x, y) => !!(L.live && L.live.tap(viewer.src, i, x, y)),
      hlTap: (a) => { if (a.type === 'note') hooks.noteOpen && hooks.noteOpen(a); else showBar('edit', a); },
      noteAt: (p, x, y) => hooks.noteAt && hooks.noteAt(p, x, y),
      error: (m) => toast(m),
    });
    return viewer;
  }
  function ensureComic() {
    if (!comic) comic = new L.Comic($('comic'), { change: updateUi, zoomChange: showZoom, toggleChrome: () => { if (!ro) setChrome($('cx-top').classList.contains('off')); }, end: () => toast(T('This is the last page.', 'Son sayfadasın.'), 1400) });
    return comic;
  }
  function vtheme() { return store.get('vtheme', 'paper'); }

  /** Ask "Book or PDF viewer?" with example pictures. Resolves to 'book' | 'viewer' | null (dismissed). */
  function chooseMode(rec, withEdit) {
    return new Promise((resolve) => {
      const sheet = $('mode-sheet'); $('mode-title').textContent = rec.title; $('mode-remember').checked = true; $('mode-edit').classList.toggle('hidden', !withEdit); sheet.classList.remove('hidden');
      const done = (m) => {
        sheet.classList.add('hidden'); sheet.onclick = null; $('mode-close').onclick = null; for (const b of sheet.querySelectorAll('.mode')) b.onclick = null;
        if (m && $('mode-remember').checked) store.set(withEdit ? 'officeMode' : 'pdfMode', m);
        window.__modeDismiss = null; resolve(m);
      };
      window.__modeDismiss = () => done(null);
      for (const b of sheet.querySelectorAll('.mode')) b.onclick = () => done(b.dataset.m);
      $('mode-close').onclick = () => done(null);
      sheet.onclick = (e) => { if (e.target === sheet) done(null); };
    });
  }
  /** Word, Excel and PowerPoint books; on the phone they open as Pagae pages (a PDF laid out natively, kept per book and size) */
  const canStudio = () => !!(L.nativeShell && L.nativeShell.canStudio && L.nativeShell.canStudio());
  const isOffice = (rec) => !!(rec && L.officeFormats && L.officeFormats.TYPES.includes(rec.type));
  const officePdf = new Map();
  const pagesOf = (rec) => { const o = rec && officePdf.get(rec.id); return o && (!rec.size || o.size === rec.size) ? o.blob : null; };
  /** what PDF tools, signing and the native engine work on: the PDF itself, or the pages of an Office book */
  async function pdfBlob(rec) { const p = pagesOf(rec); if (p) return p; const full = rec && await db.get(rec.id); return full && full.blob; }
  async function officePages(rec) {
    const have = pagesOf(rec); if (have) return have;
    const make = L.nativeShell && L.nativeShell.officePages; if (!make) return null;
    // 3.1: a small table is drawn as large as its page allows. A file that already has marks keeps the old layout, or they would move off their cells
    if (rec.type === 'xlsx' && rec.fit === undefined) { let n = 0; try { n = JSON.parse(L.kv.getItem('lumen.hl.' + rec.id) || '[]').length; } catch (e) { /* none */ } rec.fit = !n; const full = await db.get(rec.id); if (full) { full.fit = rec.fit; await db.put(full).catch(() => {}); } }
    const slow = setTimeout(() => toast(L.i18n ? L.i18n.t('Preparing the pages…') : 'Preparing the pages…', 4000), 600);
    try { const b = await make(rec, rec.blob); if (b && b.size) { officePdf.set(rec.id, { size: rec.size, blob: b }); while (officePdf.size > 3) officePdf.delete(officePdf.keys().next().value); } return b; }
    finally { clearTimeout(slow); }
  }
  /** a book that can be read in the book and in the viewer (1.8: EPUB too, set into pages) */
  const pdfLike = (rec) => !!rec && (rec.type === 'pdf' || rec.type === 'epub' || rec.type === 'pagae');
  async function decideMode(rec) {
    if (rec.comic) return rec.comicMode || 'comic';   // a comic opens as one, until the reader picks another view for it
    if (!pdfLike(rec) && !pagesOf(rec)) return 'book';
    const dm = L.prefs && L.prefs.docValue('mode', rec.id); if (dm === 'book' || dm === 'viewer') return dm;
    const pref = store.get('pdfMode', 'ask'); if (pref === 'book' || pref === 'viewer') return pref;
    return L.app.noAsk ? 'viewer' : chooseMode(rec);   // 4.0: someone who came to study or to ask Efai is not asked how to read
  }

  /** opts: { mode, page } - mode omitted: use the setting / ask */
  async function openBook(rec, opts = {}) {
    if (L.kv) await L.kv.ready; // notes, recognised text and decks are read from IndexedDB
    if (rec.type === 'notebook' && !opts.src && L.nbedit) return L.nbedit.open(rec, opts); // 2.1: a notebook opens in its editor (or as its book from there)
    if (rec.type === 'pagae' && !opts.src && !opts.mode && !L.app.noAsk && L.pgd) return L.pgd.app.open(rec, opts);   // 4.0: a Pagae document plays in its own reader; the 3D book and the viewer show its still pages
    if (isOffice(rec) && !opts.doc && !opts.mode && opts.page == null && canStudio()) { // Pagae 1.7: edit, read as a book or in the viewer
      const pref = store.get('officeMode', 'ask'); const m = ['edit', 'book', 'viewer'].includes(pref) ? pref : await chooseMode(rec, true); if (!m) return;
      if (m === 'edit') { if (!(await L.nativeShell.officeStudio(rec).catch(() => false))) toast(L.i18n ? L.i18n.t('The editor could not open this file.') : 'The editor could not open this file.'); return; }
      opts = Object.assign({}, opts, { mode: m });
    }
    let pages = null;
    if (isOffice(rec) && !opts.doc) { // Pagae 1.1: Word / Excel / PowerPoint as real pages - zoom, the 3D book, highlights and search
      showLoading(true);
      try { pages = await officePages(rec); } catch (e) { console.error(e); pages = null; }
      finally { showLoading(false); }
      if (!pages && L.nativeShell && L.nativeShell.officePages) toast(L.i18n ? L.i18n.t('Could not prepare the pages. Opening the simple view.') : 'Could not prepare the pages. Opening the simple view.', 4200);
    }
    if (!pages && L.docview && isOffice(rec)) { // the simple document view (browsers, and phones that could not lay the pages out)
      showLoading(true);
      try { const src = await L.openBook(rec.blob, rec.title + '.' + rec.type); mode = 'doc'; current = rec; annots = null; $('library').classList.add('hidden'); hideBar(); await L.docview.open(rec, src); }
      catch (e) { toast('Could not open this file: ' + e.message, 4200); if (current === rec) closeReader(); }
      finally { showLoading(false); }
      return;
    }
    if (!opts.mode && !opts.src && (rec.type === 'epub' || rec.type === 'cbz')) { // 3.0: what is inside decides how it opens (a comic, or a book to read)
      showLoading(true); try { opts = Object.assign({}, opts, { src: await L.openBook(rec.blob, rec.title) }); } catch (e) { console.error(e); toast(T('Could not open this file: ', 'Bu dosya açılamadı: ') + e.message, 5200); return; } finally { showLoading(false); }
      if (!!rec.comic !== !!opts.src.comic) { rec.comic = !!opts.src.comic; db.put(rec).catch(() => {}); }
    }
    const m = opts.mode || await decideMode(rec); if (!m) { if (opts.src && opts.src.close) opts.src.close(); return; }
    mode = m; current = rec; annots = new L.Annots(rec.id, onAnnotChange); updateBadges();
    $('library').classList.add('hidden'); $('reader').classList.toggle('hidden', m !== 'book'); $('viewer').classList.toggle('hidden', m !== 'viewer'); $('comic').classList.toggle('hidden', m !== 'comic');
    hideBar(); showZoom(1); showLoading(true);
    const page = opts.page !== undefined ? opts.page : (rec.last || 0);
    try {
      const src = opts.src || await L.openBook(pages || rec.blob, pages ? rec.title + '.pdf' : rec.title);
      // EPUB: highlights belong to the layout they were made in (another text size moves the words to other pages)
      if (src.type === 'epub' && src.layoutKey) { const k = src.layoutKey(); if (k) { annots = new L.Annots(rec.id + k, onAnnotChange); updateBadges(); } if (src.count && rec.count !== src.count) { rec.count = src.count; db.put(rec).catch(() => {}); } }
      if (pages && src.count && rec.count !== src.count) { rec.count = src.count; db.put(rec).catch(() => {}); }
      if (m === 'book') {
        const r = ensureReader(); r.setQuality(quality); r.setReadonly(ro); r.annots = annots; r.setTool(null); await r.open(src, page);
        $('book-title').textContent = rec.title; $('scrub').max = String(Math.max(1, src.count)); $('scrub').dir = src.rtl ? 'rtl' : 'ltr';
      } else if (m === 'comic') {
        const c = ensureComic(); c.setReadonly(ro); $('cx-title').textContent = rec.title; $('cx-scrub').max = String(Math.max(1, src.count)); await c.open(src, page, rec.id); $('cx-scrub').dir = c.rtl ? 'rtl' : 'ltr';
      } else {
        const v = ensureViewer(); v.setTheme(vtheme(), true); v.setReadonly(ro); await v.open(src, page, annots);
        $('v-title').textContent = rec.title; $('v-scrub').max = String(Math.max(1, src.count));
      }
      if (src.broken && src.broken.length) toast(T('{0} pictures are missing or damaged in this file. The rest can be read.', 'Bu dosyada {0} resim eksik ya da bozuk. Kalanı okunabilir.').replace('{0}', src.broken.length), 5200);
      rec.mode = m; if (L.live && m === 'viewer') L.live.scrolled(viewer); setChrome(!ro); applyRo(); hooks.opened && hooks.opened(src, rec, m);
    } catch (e) { if (!e.cancelled) { console.error(e); toast('Could not open this book: ' + e.message, 4200); } closeReader(); }
    finally { showLoading(false); }
  }
  async function switchMode(to) {
    if (!current || (!pdfLike(current) && !pagesOf(current) && !current.comic) || !['book', 'viewer', 'comic'].includes(mode)) return;
    const page = active().visiblePages()[0] || 0, next = typeof to === 'string' ? to : mode === 'book' ? (pdfLike(current) || pagesOf(current) ? 'viewer' : 'comic') : 'book';
    if (current.comic) current.comicMode = next;
    current.last = page; await db.put(current).catch(() => {});
    if (mode === 'viewer') viewer.close(); else active()._reset();
    await openBook(current, { mode: next, page });
  }
  function updateUi(s) { if (hooks.pageChanged) setTimeout(hooks.pageChanged, 0);
    if (!current || !s.count) return;
    const page = Math.min(s.page + 1, s.count), pct = Math.round(100 * (page - 1) / Math.max(1, s.count - 1));
    if (mode === 'viewer') {
      $('v-scrub').value = String(page); $('v-label').textContent = `Page ${page} of ${s.count}`; $('v-sub').textContent = `${pct}% read`;
    } else if (mode === 'comic') {
      const ps = s.pages || [s.page]; $('cx-scrub').value = String(page); $('cx-sub').textContent = `${pct}% read`; $('cx-label').textContent = ps.length > 1 ? `Pages ${ps[0] + 1}–${ps[1] + 1} of ${s.count}` : `Page ${page} of ${s.count}`;
    } else {
      $('scrub').value = String(page);
      $('page-label').textContent = s.mode === 'spread' && page < s.count ? `Pages ${page}–${page + 1} of ${s.count}` : `Page ${page} of ${s.count}`;
      $('book-sub').textContent = `${pct}% read`;
    }
    { const rp = document.querySelector('#read-prog i'); document.getElementById('read-prog').classList.add('on'); if (rp) rp.style.transform = `scaleX(${(page - 1) / Math.max(1, s.count - 1)})`; }
    current.last = page - 1; clearTimeout(saveT);
    // the place is written down at once in a small note and in the book's record a moment later; should the app be ended in between, the note counts (3.1)
    const at = JSON.stringify([current.id, current.last]); try { localStorage.setItem(AT, at); } catch (e) { /* full */ }
    saveT = setTimeout(() => { const c = current; if (c) db.put(c).then(() => { if (localStorage.getItem(AT) === at) localStorage.removeItem(AT); }).catch(() => {}); }, 600);
  }
  function setChrome(on) {
    if (ro) on = false;
    for (const id of ['top', 'bottom', 'v-top', 'v-bottom', 'cx-top', 'cx-bottom']) $(id).classList.toggle('off', !on);
    clearTimeout(zoomT); zoomChip(on); if (L.app && L.app.restFabs) L.app.restFabs();
    if (on) armChromeHide(); else hideBar(true);
  }
  function armChromeHide() { clearTimeout(chromeT); chromeT = setTimeout(() => { if (!barVisible()) setChrome(false); }, 3600); }
  function closeReader() {
    if (L.live) L.live.clear(); hooks.closed && hooks.closed(); document.getElementById('read-prog').classList.remove('on');
    if (reader) reader._reset(); if (viewer) viewer.close(); if (comic) comic.close(); if (mode === 'doc' && L.docview) L.docview.close();
    setReadonly(false, true); hideBar(); showZoom(1);
    clearTimeout(saveT); if (current) db.put(current).catch(() => {}); current = null; annots = null; mode = null;
    $('reader').classList.add('hidden'); $('viewer').classList.add('hidden'); $('comic').classList.add('hidden'); $('library').classList.remove('hidden'); renderShelf();
  }
  $('btn-back').onclick = closeReader; $('v-back').onclick = closeReader; $('cx-back').onclick = closeReader;
  $('cx-scrub').oninput = (e) => { comic && comic.goTo(parseInt(e.target.value, 10) - 1, false); armChromeHide(); };
  $('btn-prev').onclick = () => { reader && reader._go(false); armChromeHide(); };
  $('btn-next').onclick = () => { reader && reader._go(true); armChromeHide(); };
  $('scrub').oninput = (e) => { reader && reader.goTo(parseInt(e.target.value, 10) - 1); armChromeHide(); };
  $('v-scrub').oninput = (e) => { viewer && viewer.goTo(parseInt(e.target.value, 10) - 1, false); armChromeHide(); };

  // ---- zoom chip ----------------------------------------------------------------------------------
  // 1.6: the percentage is feedback while the zoom changes, not a fixture on the page. It shows at the top edge while the
  // zoom moves, fades 1.2 s after the last change, and comes back (as the "back to 100%" button) only with the reader's bars.
  let zoomNow = 1, zoomT = 0;
  function zoomChip(on) { const chip = $('zoom-chip'); chip.classList.toggle('show', on && Math.abs(zoomNow - 1) >= 0.05); }
  function showZoom(z) {
    const chip = $('zoom-chip'), was = zoomNow; zoomNow = z; const off = Math.abs(z - 1) < 0.05;
    chip.textContent = Math.round(z * 100) + '%'; chip.setAttribute('aria-label', T('Zoom {0}%. Tap to go back to 100%.').replace('{0}', Math.round(z * 100)));
    // 2.0: while zoomed in, the floating buttons (Ask, pen, rotate) step aside so they never sit on the text; the top bar still has them
    document.documentElement.classList.toggle('zoomed', !off);
    chip.classList.toggle('hidden', off); clearTimeout(zoomT); if (off) { chip.classList.remove('show'); return; }
    if (Math.abs(z - was) > 0.004) { zoomChip(true); zoomT = setTimeout(() => zoomChip(chromeOn()), 1200); }
  }
  const chromeOn = () => !$((mode === 'viewer' ? 'v-' : mode === 'comic' ? 'cx-' : '') + 'top').classList.contains('off');
  $('zoom-chip').onclick = () => { if (mode === 'viewer') viewer.setZoom(1); else if (mode === 'comic') comic.resetZoom(); else if (reader) reader.resetZoom(false); armChromeHide(); };

  // ---- read-only mode: nothing but page changes ---------------------------------------------------
  let lockHeld = false, lockHide = false;
  function applyRo() {
    if (!ro && lockHeld) lockHide = true; // finger still on the lock: keep it until release so the tap can't fall through to a button beneath
    else $('ro-exit').classList.toggle('hidden', !ro);
    $('o-readonly').classList.toggle('on', ro);
  }
  function setReadonly(on, silent) {
    ro = !!on; if (comic) comic.setReadonly(ro); if (reader) reader.setReadonly(ro); if (viewer) viewer.setReadonly(ro);
    if (ro) { hideBar(true); setChrome(false); showZoom(1); } else if (current && !silent) setChrome(true);
    applyRo(); if (ro && !silent) toast('Read-only: tap or swipe to change pages. Hold the lock to leave.', 3600);
  }
  (() => {
    const b = $('ro-exit'); let t = 0, quiet = false;
    const stop = () => { clearTimeout(t); b.classList.remove('holding'); lockHeld = false; if (lockHide) { lockHide = false; quiet = true; setTimeout(() => { quiet = false; }, 450); b.classList.add('hidden'); } };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); lockHeld = true; b.classList.add('holding'); clearTimeout(t); t = setTimeout(() => { setReadonly(false); }, 700); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, stop);
    b.addEventListener('click', (e) => { e.stopPropagation(); if (!quiet && ro) toast('Hold the lock to leave read-only mode.'); });
    document.addEventListener('click', (e) => { if (quiet) { e.stopPropagation(); e.preventDefault(); } }, true); // swallow the release tap after leaving
  })();

  // ---- highlights ---------------------------------------------------------------------------------
  let selInfo = null, barMode = null, barAnnot = null, hlType = 'hl', selT = 0;
  const barVisible = () => !$('hl-bar').classList.contains('hidden');
  function showBar(m, a) {
    barMode = m; barAnnot = a || null; const bar = $('hl-bar');
    $('hl-del').classList.toggle('hidden', m !== 'edit'); $('hl-ul').classList.toggle('hidden', m === 'edit'); $('hl-st').classList.toggle('hidden', m === 'edit');
    $('hl-copy').classList.toggle('hidden', m === 'edit' && !(a && a.text));
    for (const d of bar.querySelectorAll('.dot')) d.classList.toggle('on', m === 'edit' && a && d.dataset.c === a.color);
    $('hl-ul').setAttribute('aria-pressed', String(hlType === 'ul')); $('hl-st').setAttribute('aria-pressed', String(hlType === 'st')); bar.classList.remove('hidden');
  }
  function hideBar(clearSel) { barMode = null; barAnnot = null; selInfo = null; $('hl-bar').classList.add('hidden'); if (reader && mode === 'book') reader.clearSel(); if (clearSel) { try { getSelection().removeAllRanges(); } catch (e) { /* ignore */ } } }
  document.addEventListener('selectionchange', () => {
    if (mode !== 'viewer' || !viewer || ro || viewer.rot) return; clearTimeout(selT);
    selT = setTimeout(() => { const info = viewer.selectionInfo(); if (info) { selInfo = info; showBar('new'); clearTimeout(chromeT); } else if (barMode === 'new') hideBar(); }, 160);
  });
  for (const el of document.querySelectorAll('#hl-bar button')) el.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the text selected
  $('hl-bar').addEventListener('click', (e) => {
    const dot = e.target.closest('.dot');
    if (dot) {
      if (barMode === 'edit' && barAnnot) { annots.update(barAnnot.id, { color: dot.dataset.c }); hideBar(); return; }
      if (barMode === 'new' && selInfo) {
        selInfo.pages.forEach((p, k) => annots.add({ page: p.page, type: hlType, color: dot.dataset.c, rects: p.rects, text: k === 0 ? selInfo.text.slice(0, 400) : '' }));
        hideBar(true); toast(hlType === 'ul' ? 'Underlined' : hlType === 'st' ? 'Struck through' : 'Highlighted', 1200);
      }
      return;
    }
    if (e.target.closest('#hl-ul')) { hlType = hlType === 'ul' ? 'hl' : 'ul'; $('hl-ul').setAttribute('aria-pressed', String(hlType === 'ul')); $('hl-st').setAttribute('aria-pressed', 'false'); return; }
    if (e.target.closest('#hl-st')) { hlType = hlType === 'st' ? 'hl' : 'st'; $('hl-st').setAttribute('aria-pressed', String(hlType === 'st')); $('hl-ul').setAttribute('aria-pressed', 'false'); return; }
    if (e.target.closest('#hl-copy')) { const t = barMode === 'edit' && barAnnot ? barAnnot.text : (selInfo && selInfo.text) || ''; if (navigator.clipboard && t) navigator.clipboard.writeText(t).then(() => toast('Copied', 1200)).catch(() => toast('Copy is not available here.')); hideBar(true); return; }
    if (e.target.closest('#hl-del')) { if (barAnnot) annots.remove(barAnnot.id); hideBar(); toast('Highlight removed', 1200); return; }
    if (e.target.closest('#hl-x')) hideBar(true);
  });
  function onAnnotChange(pages) {
    updateBadges(); hooks.annotChange && hooks.annotChange(pages);
    if (mode === 'viewer' && viewer) viewer.refreshHighlights(pages);
    else if (mode === 'book' && reader) for (const p of pages || []) reader.refreshPage(p);
    if (!$('hl-sheet').classList.contains('hidden')) renderHlList();
  }
  function updateBadges() { const n = annots ? annots.all().length : 0; for (const b of document.querySelectorAll('.js-hl .badge, .js-tools .badge')) b.classList.toggle('hidden', n === 0); }
  function renderHlList() {
    const list = annots ? annots.all() : []; $('hl-empty').textContent = list.length ? '' : (mode === 'viewer' ? 'Nothing highlighted yet. Press and hold a word, drag to select, then pick a colour.' : 'No highlights yet. Switch to the PDF viewer (Reading options) to select text and highlight it; highlights show up here and on the book pages.');
    $('hl-list').innerHTML = list.map((a) => `<div class="hl-item" data-id="${a.id}" data-p="${a.page}" style="--c:${L.HL_COLORS[a.color] || L.HL_COLORS.yellow}"><i></i><div><small>Page ${a.page + 1} · ${a.type === 'ul' ? 'Underline' : 'Highlight'}</small><p>${esc(a.text || '(no text)')}</p></div><button data-del="${a.id}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button></div>`).join('');
  }
  $('hl-list').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]'); if (del) { e.stopPropagation(); annots.remove(del.dataset.del); return; }
    const it = e.target.closest('.hl-item'); if (!it) return; $('hl-sheet').classList.add('hidden');
    const p = parseInt(it.dataset.p, 10); if (A.jumpTo) A.jumpTo(p, true); else if (mode === 'viewer') viewer.goTo(p, true); else active().goTo(p);
  });
  function openHlSheet() { renderHlList(); $('hl-sheet').classList.remove('hidden'); }
  $('hl-close').onclick = () => $('hl-sheet').classList.add('hidden');
  $('hl-sheet').addEventListener('click', (e) => { if (e.target === $('hl-sheet')) $('hl-sheet').classList.add('hidden'); });
  for (const b of document.querySelectorAll('.js-hl')) b.onclick = openHlSheet;
  for (const b of document.querySelectorAll('.js-efai')) b.onclick = () => (A_chatOk() ? L.app.chat.open() : runEfai('summary')); // Pagae 1.2: the Efai panel (page / selection / pages / document)
  const A_chatOk = () => !!(L.app.chat && efaiCfg().mode !== 'device');

  // ---- reading options sheet ---------------------------------------------------------------------
  function openOpts() {
    const pdf = current && (pdfLike(current) || (mode !== 'doc' && !!pagesOf(current))), toViewer = mode !== 'viewer', off = isOffice(current) && mode !== 'doc';
    $('o-oedit').classList.toggle('hidden', !(off && L.nativeShell && L.nativeShell.canEditOffice && L.nativeShell.canEditOffice()));
    $('o-ostudio').classList.toggle('hidden', !(off && L.nativeShell && L.nativeShell.canStudio && L.nativeShell.canStudio()));
    $('o-odoc').classList.toggle('hidden', !(off && L.docview));
    $('o-epub').classList.toggle('hidden', !(current && current.type === 'epub' && (mode === 'book' || mode === 'viewer')));
    $('o-switch').classList.toggle('hidden', !pdf || mode === 'comic'); $('o-comic').classList.toggle('hidden', !(current && current.comic && mode !== 'comic')); $('o-comicset').classList.toggle('hidden', mode !== 'comic'); $('o-book3d').classList.toggle('hidden', mode !== 'comic');
    $('o-switch-t').textContent = toViewer ? (current && current.type === 'epub' ? 'Switch to scrolling view' : 'Switch to PDF viewer') : 'Switch to book view';
    $('o-switch-d').textContent = toViewer ? 'Scroll the pages, pinch to zoom, use the night theme and make highlights.' : 'An open book with real page turns, shadows and sound.';
    if ($('o-vt')) $('o-vt').classList.toggle('hidden', !pdf); $('o-rotate').classList.toggle('hidden', mode !== 'viewer');
    document.querySelectorAll('#o-vtheme button').forEach((b) => b.classList.toggle('on', b.dataset.v === vtheme()));
    $('o-hint').textContent = mode === 'viewer' ? 'Tip: double-tap to zoom, pinch with two fingers, press and hold text to highlight.' : 'Tip: press and hold a word to select text, pinch with two fingers to zoom, double-tap the middle of a page. Page turns work again at 100%.';
    $('opts-sheet').classList.remove('hidden');
  }
  // ---- EPUB: text & page (1.8) ---------------------------------------------------------------------
  const epSrc = () => { const a = active(); return a && a.src && a.src.type === 'epub' ? a.src : null; };
  function epSync() {
    const l = L.epub ? L.epub.look() : null; if (!l) return;
    $('ep-size-v').textContent = Math.round(l.size * 100) + '%';
    for (const [id, k] of [['ep-lh', 'lh'], ['ep-margin', 'margin'], ['ep-font', 'font'], ['ep-theme', 'theme']]) document.querySelectorAll('#' + id + ' button').forEach((b) => b.classList.toggle('on', String(l[k]) === b.dataset.v));
  }
  function openEp() { $('opts-sheet').classList.add('hidden'); epSync(); $('ep-sheet').classList.remove('hidden'); }
  /** the pages set again with [patch]; taps that come while that runs are joined into the next round, none is lost */
  async function epApply(patch) {
    if (epApply.busy) { epApply.next = Object.assign(epApply.next || {}, patch); return; }
    const src = epSrc(), rec = current; if (!src || !rec) { if (L.epub) L.epub.setLook(patch); epSync(); return; }
    epApply.busy = true;
    try {
      const from = mode === 'viewer' ? viewer.current : reader.pageNumber - 1;
      showLoading(true); const page = src.relayout(patch, from); epSync();
      rec.last = page; rec.count = src.count; await db.put(rec).catch(() => {});
      const m = mode; if (m === 'viewer') viewer.close(); else reader._reset();
      await openBook(rec, { mode: m, page, src });
    } catch (e) { console.error(e); } finally { showLoading(false); epApply.busy = false; }
    if (epApply.next) { const n = epApply.next; epApply.next = null; await epApply(n); }
  }
  $('o-epub').onclick = openEp;
  $('ep-close').onclick = () => $('ep-sheet').classList.add('hidden');
  $('ep-sheet').addEventListener('click', (e) => { if (e.target === $('ep-sheet')) $('ep-sheet').classList.add('hidden'); });
  $('ep-size').addEventListener('click', (e) => { const b = e.target.closest('button[data-d]'); if (!b || !L.epub) return; const s = Math.round((L.epub.look().size + 0.1 * +b.dataset.d) * 100) / 100; epApply({ size: Math.max(0.75, Math.min(1.8, s)) }); });
  for (const [id, k, num] of [['ep-lh', 'lh', true], ['ep-margin', 'margin', true], ['ep-font', 'font', false], ['ep-theme', 'theme', false]])
    $(id).addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) epApply({ [k]: num ? +b.dataset.v : b.dataset.v }); });
  for (const b of document.querySelectorAll('.js-opts')) b.onclick = () => (mode === 'comic' && L.comicUi ? L.comicUi.open() : L.qs ? L.qs.open() : openOpts()); // Pagae 1.2: quick settings first, all options one tap away
  // 2.4: the top bar keeps search, Efai, Tools and Reading options; drawing, highlights and study moved into the Tools sheet
  for (const b of document.querySelectorAll('.js-tools')) b.onclick = () => { document.body.classList.toggle('viewer-on', mode === 'viewer'); openOpts(); };
  const fromTools = (sel) => () => { $('opts-sheet').classList.add('hidden'); const t = document.querySelector(sel); if (t) t.click(); };
  $('o-draw').onclick = fromTools('.js-draw'); $('o-hls').onclick = fromTools('.js-hl');
  $('opts-close').onclick = () => $('opts-sheet').classList.add('hidden');
  $('opts-sheet').addEventListener('click', (e) => { if (e.target === $('opts-sheet')) $('opts-sheet').classList.add('hidden'); });
  $('o-comic').onclick = () => { $('opts-sheet').classList.add('hidden'); switchMode('comic'); }; $('o-book3d').onclick = () => { $('opts-sheet').classList.add('hidden'); switchMode('book'); };
  $('o-comicset').onclick = () => { $('opts-sheet').classList.add('hidden'); L.comicUi.open(); };
  $('o-switch').onclick = () => { $('opts-sheet').classList.add('hidden'); switchMode(); };
  // 3.1: a pencil in the reading bar of a Word, Excel or PowerPoint file; editing was only offered in the question on opening it
  { const po = hooks.opened; hooks.opened = (...a) => { if (po) po(...a); const N = L.nativeShell, on = isOffice(current) && !!N && ((N.canStudio && N.canStudio()) || (N.canEditOffice && N.canEditOffice())); for (const b of document.querySelectorAll('.js-oedit')) b.classList.toggle('hidden', !on); }; }
  for (const b of document.querySelectorAll('.js-oedit')) b.onclick = () => $(L.nativeShell.canStudio && L.nativeShell.canStudio() ? 'o-ostudio' : 'o-oedit').click();
  $('o-ostudio').onclick = async () => { $('opts-sheet').classList.add('hidden'); if (!current || !(await L.nativeShell.officeStudio(current).catch(() => false))) toast(L.i18n ? L.i18n.t('The editor could not open this file.') : 'The editor could not open this file.'); };
  $('o-oedit').onclick = async () => { $('opts-sheet').classList.add('hidden'); if (!current || !(await L.nativeShell.officeEdit(current).catch(() => false))) toast(L.i18n ? L.i18n.t('The text correction screen could not open this file.') : 'The text correction screen could not open this file.'); };
  /** the same Office book in the simple document view (slide show, sheet tabs, CSV), and back to its pages */
  async function officeView(doc) { const rec = current; if (!rec || !isOffice(rec)) return; const page = mode === 'viewer' ? viewer.current : mode === 'book' ? (reader.visiblePages()[0] || 0) : (rec.last || 0);
    rec.last = page; await db.put(rec).catch(() => {}); if (mode === 'viewer') viewer.close(); else if (mode === 'book') reader._reset(); else if (mode === 'doc' && L.docview) L.docview.close();
    $('reader').classList.add('hidden'); $('viewer').classList.add('hidden'); await openBook(rec, doc ? { doc: true } : { page }); }
  $('o-odoc').onclick = () => { $('opts-sheet').classList.add('hidden'); officeView(true); };
  $('o-readonly').onclick = () => { $('opts-sheet').classList.add('hidden'); setReadonly(true); };
  $('o-more').onclick = () => { $('opts-sheet').classList.add('hidden'); openSheet(); };
  function setVTheme(v) { store.set('vtheme', v); if (viewer) viewer.setTheme(v); syncSeg(); document.querySelectorAll('#o-vtheme button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); }
  const pickTheme = (v) => { if (L.paper) L.paper.set({ paper: v === 'paper' ? 'classic' : v }); else setVTheme(v); }; // one theme system: the paper choice
  if ($('o-vtheme')) $('o-vtheme').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pickTheme(b.dataset.v); });

  // ---- themes -------------------------------------------------------------------------------------
  let customThemes = [], themeId = store.get('theme', 'walnut'), editing = null;
  const urls = new Map();
  const imgUrl = (rec) => { if (!rec.image) return ''; if (!urls.has(rec.id)) urls.set(rec.id, URL.createObjectURL(rec.image)); return urls.get(rec.id); };
  const css = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
  async function loadCustom() { customThemes = (await L.customThemes.all()).sort((a, b) => (a.created || 0) - (b.created || 0)); }
  async function applyTheme(id, save = true) {
    themeId = id; if (save) store.set('theme', id);
    if (reader) {
      const rec = customThemes.find((t) => t.id === id), builtin = L.THEMES.find((t) => t.id === id);
      const r = rec ? await L.resolveTheme(rec) : { theme: builtin || L.THEME_DEFAULT, bg: builtin && builtin.desk ? await L.deskPicture(builtin) : null };
      if (themeId !== id) { if (r.bg && r.bg.close) r.bg.close(); return; }   // another swatch was tapped while the picture loaded
      reader.engine.setTheme(r.theme, r.bg); reader.requestFrame(); if (r.bg && r.bg.close) r.bg.close();
    }
    renderThemes();
  }
  function renderThemes() {
    const all = [...L.THEMES, ...customThemes];
    $('themes').innerHTML = all.map((t) => {
      const bg = t.image ? `background-image:url(${imgUrl(t)})` : t.desk ? `background-image:url(${t.desk})` : `background:radial-gradient(ellipse at 50% 45%,${css(t.env.inner)},${css(t.env.outer)} 85%)`;
      return `<button class="swatch ${t.id === themeId ? 'on' : ''}" role="option" aria-selected="${t.id === themeId}" data-theme="${t.id}" style="--paper:${css(t.paper)};--cloth:${css(t.cloth)}"><div class="pv" style="${bg}"></div><span>${esc(t.name)}</span>${t.builtin ? '' : `<span class="rm" role="button" data-rm="${t.id}" aria-label="Delete ${esc(t.name)}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></span>`}</button>`;
    }).join('') + '<button class="swatch add" data-add="1"><div class="pv"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></div><span>Custom</span></button>';
  }
  $('themes').addEventListener('click', async (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { e.stopPropagation(); const id = rm.dataset.rm; if (await L.confirmSheet('Delete this theme?', 'Delete')) { await L.customThemes.del(id); urls.delete(id); await loadCustom(); if (themeId === id) await applyTheme('walnut'); else renderThemes(); } return; }
    if (e.target.closest('[data-add]')) { openEditor(); return; }
    const sw = e.target.closest('[data-theme]'); if (sw) applyTheme(sw.dataset.theme);
  });

  // theme editor
  const { rgb, hex } = L.themeColors;
  function paperKey(p) { for (const [k, v] of Object.entries(L.PAPER_TONES)) if (v.every((x, i) => Math.abs(x - p[i]) < 0.01)) return k; return 'white'; }
  function openEditor() {
    editing = { id: 't' + Date.now().toString(36), image: null, paper: 'white', created: Date.now() };
    $('te-title').textContent = 'New theme'; $('te-name').value = ''; $('te-dim').value = 30; $('te-blur').checked = false;
    $('te-inner').value = '#30261c'; $('te-outer').value = '#050405'; $('te-cloth').value = '#3b2619'; setPaperSeg('white'); updatePreview();
    $('theme-sheet').classList.remove('hidden');
  }
  function setPaperSeg(k) { editing.paper = k; document.querySelectorAll('#te-paper button').forEach((b) => b.classList.toggle('on', b.dataset.p === k)); updatePreview(); }
  function updatePreview() {
    if (!editing) return; const p = $('te-preview'), paper = L.PAPER_TONES[editing.paper];
    p.style.setProperty('--paper', css(paper)); p.style.setProperty('--cloth', $('te-cloth').value);
    if (editing.image) { if (editing.preview) URL.revokeObjectURL(editing.preview); editing.preview = editing.preview || URL.createObjectURL(editing.image); p.style.background = `linear-gradient(rgba(0,0,0,${$('te-dim').value / 100}),rgba(0,0,0,${$('te-dim').value / 100})),url(${editing.preview}) center/cover`; }
    else p.style.background = `radial-gradient(ellipse at 50% 45%,${$('te-inner').value},${$('te-outer').value} 85%)`;
  }
  ['te-inner', 'te-outer', 'te-cloth', 'te-dim'].forEach((id) => $(id).addEventListener('input', updatePreview));
  $('te-paper').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setPaperSeg(b.dataset.p); });
  $('te-pick').onclick = () => $('te-file').click();
  $('te-file').onchange = async () => {
    const f = $('te-file').files[0]; $('te-file').value = ''; if (!f) return;
    try { const prep = await L.prepareBackground(f, $('te-blur').checked); editing.raw = f; editing.image = prep.blob; if (editing.preview) { URL.revokeObjectURL(editing.preview); editing.preview = null; } updatePreview(); if (!$('te-name').value) $('te-name').value = f.name.replace(/\.[^.]+$/, '').slice(0, 28); }
    catch (e) { toast('Could not read that image.'); }
  };
  $('te-blur').onchange = async () => { if (editing && editing.raw) { try { const prep = await L.prepareBackground(editing.raw, $('te-blur').checked); editing.image = prep.blob; editing.preview = null; updatePreview(); } catch (e) { /* keep */ } } };
  $('te-clear').onclick = () => { if (editing) { editing.image = null; editing.raw = null; editing.preview = null; updatePreview(); } };
  $('te-close').onclick = () => $('theme-sheet').classList.add('hidden');
  $('te-save').onclick = async () => {
    const rec = { id: editing.id, name: ($('te-name').value || 'My theme').trim(), created: editing.created, image: editing.image || null, dim: $('te-dim').value / 100,
      env: { inner: rgb($('te-inner').value), outer: rgb($('te-outer').value), glow: rgb($('te-inner').value).map((v) => v * 0.1) }, cloth: rgb($('te-cloth').value), paper: L.PAPER_TONES[editing.paper] };
    try { await L.customThemes.put(rec); } catch (e) { toast('Could not save the theme (storage full?).'); return; }
    await loadCustom(); $('theme-sheet').classList.add('hidden'); await applyTheme(rec.id); toast('Theme saved');
  };

  // ---- Efai ---------------------------------------------------------------------------------------
  const efaiCfg = () => ({ mode: store.get('efaiMode', 'groq'), key: store.get('efaiKey', ''), model: store.get('efaiModel', 'claude-haiku-5-5'), groqKey: 'proxy', groqModel: (['openai/gpt-oss-20b', 'openai/gpt-oss-120b'].includes(store.get('efaiGroqModel', '')) ? store.get('efaiGroqModel') : 'openai/gpt-oss-20b'), lang: store.get('efaiLang', 'auto') });
  let efaiText = '', efaiAbort = null, efaiKind = 'summary';
  const SIMPLE_SYS = 'You are Efai, a patient tutor inside a book reader. Explain what is on this page to a complete beginner, in simple everyday words. Write 3 to 5 short bullet points (start each with "• "), then one line starting with "Example:" giving a concrete everyday example. Be faithful to the page; do not invent facts.';
  async function runEfai(kind) {
    efaiKind = typeof kind === 'string' ? kind : 'summary';
    const ctx = active(); if (!ctx || !ctx.src) return;
    $('efai-sheet').classList.remove('hidden');
    const body = $('efai-body'), pages = ctx.visiblePages(), label = pages.length > 1 ? `Pages ${pages[0] + 1}–${pages[1] + 1}` : `Page ${pages[0] + 1}`;
    $('efai-sub').textContent = label; body.innerHTML = '<div class="efai-think"><div class="spinner"></div><span>Reading the page…</span></div>'; efaiText = '';
    if (efaiAbort) efaiAbort.abort(); efaiAbort = new AbortController(); const cfg = efaiCfg();
    try {
      const text = (await Promise.all(pages.map((i) => ctx.src.text(i)))).join('\n\n').trim();
      let html = '', foot = '', warn = '';
      if (cfg.mode === 'groq' && cfg.groqKey && text.length >= 40) {
        try {
          body.querySelector('span').textContent = 'Asking Efai…';
          const lang = cfg.lang !== 'auto' ? 'Reply in ' + (cfg.lang === 'tr' ? 'Turkish' : 'English') + '.\n' : '';
          const out = await L.Efai.groqChat({ key: cfg.groqKey, model: cfg.groqModel, system: efaiKind === 'simple' ? SIMPLE_SYS : L.EFAI_SYSTEM, messages: [{ role: 'user', content: lang + 'Pages: ' + label + '\n\nPage text:\n\"\"\"\n' + text.slice(0, 9000) + '\n\"\"\"' }], signal: efaiAbort.signal, maxTokens: 450 });
          const lines = out.split('\n').map((l) => l.trim()).filter(Boolean), keys = lines.find((l) => /^key terms:/i.test(l)), ex = lines.find((l) => /^example:/i.test(l)), bullets = lines.filter((l) => l !== keys && l !== ex).map((l) => l.replace(/^[•\-*]\s*/, ''));
          html = '<ul>' + bullets.map((b) => `<li>${esc(b)}</li>`).join('') + (ex ? `<li class="ex">${esc(ex)}</li>` : '') + '</ul>' + (keys ? '<div class="chips">' + keys.replace(/^key terms:\s*/i, '').split(/[,;]/).map((k) => `<span class="chip">${esc(k.trim())}</span>`).join('') + '</div>' : '');
          foot = `${efaiKind === 'simple' ? 'Simple explanation' : 'Summary'} by Groq Cloud (${esc(cfg.groqModel)}). The text of this page was sent to Groq.`; efaiText = label + '\n' + bullets.map((b) => '• ' + b).join('\n') + (ex ? '\n' + ex : '');
        } catch (e) { if (e.name === 'AbortError') return; warn = e.message; }
      } else if (cfg.mode === 'groq' && !cfg.groqKey) warn = 'Add your free Groq key in Settings → Efai for smarter summaries.';
      else if (cfg.mode === 'groq') warn = 'This page has too little text for the cloud model (it may be an image).';
      if (!html && cfg.mode === 'claude' && cfg.key) {
        try {
          body.querySelector('span').textContent = 'Asking Claude…';
          let img = null; if (text.length < 40) { const c = await ctx.src.render(pages[0], 1100); img = c.toDataURL('image/jpeg', 0.82); }
          const out = await L.Efai.summarizeClaude({ key: cfg.key, model: cfg.model, text, imageDataUrl: img, language: cfg.lang, pages: label, signal: efaiAbort.signal });
          const lines = out.split('\n').map((l) => l.trim()).filter(Boolean), keys = lines.find((l) => /^key terms:/i.test(l)), bullets = lines.filter((l) => l !== keys).map((l) => l.replace(/^[•\-*]\s*/, ''));
          html = '<ul>' + bullets.map((b) => `<li>${esc(b)}</li>`).join('') + '</ul>' + (keys ? '<div class="chips">' + keys.replace(/^key terms:\s*/i, '').split(/[,;]/).map((k) => `<span class="chip">${esc(k.trim())}</span>`).join('') + '</div>' : '');
          foot = `Summarized by Claude (${esc(cfg.model)})`; efaiText = label + '\n' + bullets.map((b) => '• ' + b).join('\n');
        } catch (e) { if (e.name === 'AbortError') return; warn = e.message; }
      } else if (!html && cfg.mode === 'claude') warn = 'Add your Anthropic API key in Settings → Efai to use Claude.';
      if (!html) {
        const r = text.length >= 40 ? L.Efai.summarizeLocal(text) : null;
        if (!r) html = `<div class="efai-err">${esc(text ? 'There is too little text on this page to summarize.' : 'This page has no readable text (it may be an image or a scan). Switch Efai to “With Claude” in Settings to describe image pages.')}</div>`;
        else { html = '<ul>' + r.bullets.map((b) => `<li>${esc(b)}</li>`).join('') + '</ul><div class="chips">' + r.keywords.map((k) => `<span class="chip">${esc(k)}</span>`).join('') + '</div>'; foot = 'On-device summary (key sentences) · nothing leaves your phone'; efaiText = label + '\n' + r.bullets.map((b) => '• ' + b).join('\n'); }
      }
      body.innerHTML = (warn ? `<div class="efai-err">${esc(warn)}${html.includes('<ul>') ? ' Showing the on-device summary instead.' : ''}</div>` : '') + html + (foot ? `<div class="efai-foot">${foot}</div>` : '');
    } catch (e) { body.innerHTML = `<div class="efai-err">Efai could not read this page: ${esc(e.message)}</div>`; }
  }
  $('efai-again').onclick = () => runEfai('summary');
  $('efai-simple').onclick = () => runEfai('simple');
  $('efai-copy').onclick = async () => { try { await navigator.clipboard.writeText(efaiText || $('efai-body').innerText); toast('Copied'); } catch (e) { toast('Copy is not available here.'); } };
  $('efai-close').onclick = () => { if (efaiAbort) efaiAbort.abort(); $('efai-sheet').classList.add('hidden'); };
  $('efai-sheet').addEventListener('click', (e) => { if (e.target === $('efai-sheet')) $('efai-close').click(); });

  // ---- settings sheet ---------------------------------------------------------------------------
  function syncSeg() {
    document.querySelectorAll('#q-seg button').forEach((b) => b.classList.toggle('on', b.dataset.q === quality));
    if (L.gfx) { $('q-desc').textContent = L.gfx.descs()[quality] || ''; $('q-note').textContent = L.gfx.summary(); $('q-note').style.whiteSpace = 'pre-line'; }
    else { $('q-desc').textContent = QDESC[quality]; $('q-note').textContent = ''; }
    document.querySelectorAll('#qs-q button').forEach((b) => b.classList.toggle('on', b.dataset.q === quality));
    document.querySelectorAll('#m-seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === store.get('pdfMode', 'ask')));
    document.querySelectorAll('#om-seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === store.get('officeMode', 'ask'))); $('om-wrap').classList.toggle('hidden', !canStudio());
    document.querySelectorAll('#vt-seg button').forEach((b) => b.classList.toggle('on', b.dataset.v === vtheme()));
    const sc = soundCfg(); $('sound').checked = sc.on; $('s-vol').value = Math.round(sc.volume * 100);
    document.querySelectorAll('#s-seg button').forEach((b) => b.classList.toggle('on', b.dataset.s === sc.style));
    const ec = efaiCfg(); document.querySelectorAll('#e-seg button').forEach((b) => b.classList.toggle('on', b.dataset.e === ec.mode));
    $('e-claude').classList.toggle('hidden', ec.mode !== 'claude'); $('e-groq').classList.toggle('hidden', ec.mode !== 'groq'); $('e-shared').classList.toggle('hidden', ec.mode === 'device');
    $('e-key').value = ec.key; $('e-model').value = ec.model; $('e-lang').value = ec.lang; $('g-model').value = ec.groqModel;
    renderEfaiUsage();
    $('e-note').textContent = ec.mode === 'groq' ? 'Works out of the box - no key needed. The model runs on Groq\'s servers, so it will not slow your phone. The text of the page - or the passages needed for a question - is sent to Groq when you tap Efai.' : ec.mode === 'claude' ? 'Uses your own Anthropic API key (stored only on this phone). The page text - or the page image for comics and scans - is sent to Anthropic when you tap Efai.' : 'Picks the key sentences and terms from the page, fully offline. Nothing leaves your phone.';
  }
  /** 2.5: Efai speed on this phone, from the last calls kept on the device only (L.Efai.usage) */
  function renderEfaiUsage() {
    const u = L.Efai && L.Efai.usage ? L.Efai.usage.summary() : null, box = $('e-usage'); if (!box) return;
    box.classList.toggle('hidden', !u || !u.calls); if (!u || !u.calls) return;
    const sec = (ms) => (ms / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 });
    $('e-usage-t').textContent = L.i18n.t('On this phone: {0} answers, usually {1} s (slowest {2} s), first words after {3} s. Kept only on this phone.', 'Bu telefonda: {0} yanıt, genelde {1} sn (en yavaş {2} sn), ilk kelimeler {3} sn sonra. Yalnızca bu telefonda tutulur.')
      .replace('{0}', u.ok).replace('{1}', sec(u.p50)).replace('{2}', sec(u.p95)).replace('{3}', sec(u.first || u.p50));
  }
  $('e-usage-clear').onclick = () => { L.Efai.usage.clear(); renderEfaiUsage(); };
  function openSheet() { syncSeg(); renderThemes(); $('sheet').classList.remove('hidden'); }
  $('btn-settings').onclick = openSheet;
  $('sheet-close').onclick = () => $('sheet').classList.add('hidden');
  $('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) $('sheet').classList.add('hidden'); });
  $('m-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { store.set('pdfMode', b.dataset.m); syncSeg(); } });
  $('om-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { store.set('officeMode', b.dataset.m); syncSeg(); } });
  $('vt-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pickTheme(b.dataset.v); });
  $('q-seg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; quality = b.dataset.q; store.set('quality', quality);
    if (L.gfx) L.gfx.forget();   // a choice made by hand starts at full resolution again
    if (reader) reader.setQuality(quality); syncSeg();
  });
  $('sound').onchange = (e) => { store.set('sound', e.target.checked); if (e.target.checked) pageSound.play({ dur: 0.42, forward: true, speed: 0.6 }); };
  $('s-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; store.set('soundStyle', b.dataset.s); syncSeg(); pageSound.play({ dur: 0.42, forward: true, speed: 0.6 }); });
  $('s-vol').onchange = (e) => { store.set('soundVol', e.target.value / 100); pageSound.play({ dur: 0.42, forward: true, speed: 0.6 }); };
  $('s-test').onclick = () => pageSound.play({ dur: 0.38 + Math.random() * 0.16, forward: Math.random() > 0.4, speed: 0.4 + Math.random() * 0.6 });
  $('e-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; store.set('efaiMode', b.dataset.e); syncSeg(); });
  $('e-key').onchange = (e) => store.set('efaiKey', e.target.value.trim());
  $('g-model').onchange = (e) => store.set('efaiGroqModel', e.target.value);
  $('e-model').onchange = (e) => store.set('efaiModel', e.target.value);
  $('e-lang').onchange = (e) => store.set('efaiLang', e.target.value);

  // Android back button
  // 3.1: a pull from the page's edge is how a leaf is taken, but outside the 200 dp Android leaves to an app (notes.js edge()) the system reads it
  // as "back". Such a swipe asks once more before the book closes; the back button and swipes beside the page close it at once.
  let edgeAt = 0; const onPageEdge = (e) => { const r = reader; if (!e || mode !== 'book' || !r || !r.src || !r.layout) return false; const l = r.layout(), k = r.dpr || 1; return e.y >= l.y / k && e.y <= (l.y + l.ph) / k; };
  window.__lumenBack = () => {
    const edge = window.__backEdge; window.__backEdge = null;   // set by the Android side: where a back swipe began (other files wrap this function without arguments)
    if (window.__modeDismiss) { window.__modeDismiss(); return true; }
    if (L.vview && L.vview.onBack()) return true;
    if (L.study && L.study.onBack()) return true;
    if (L.translate && L.translate.onBack()) return true;
    if (L.ocr && L.ocr.onBack()) return true;
    if (L.pdftools && L.pdftools.onBack()) return true;
    if (L.extras && L.extras.onBack()) return true;
    if (L.cmap && L.cmap.onBack()) return true;
    if (L.scan && L.scan.onBack()) return true;
    if (L.compare && L.compare.onBack()) return true;
    for (const id of ['fc-sheet', 'st-sheet', 'rf-set', 'chat-sheet', 'pw-sheet', 'lib-sheet', 'note-sheet', 'an-sheet', 'search-sheet', 'nav-sheet', 'cx-sheet', 'hl-sheet', 'opts-sheet', 'theme-sheet', 'efai-sheet', 'sheet']) if (!$(id).classList.contains('hidden')) { $(id).classList.add('hidden'); return true; }
    { const s = [...document.querySelectorAll('.sheet:not(.hidden)')].pop(); if (s) { const x = s.querySelector('[id$="-close"],[id$="-no"]'); if (x) x.click(); if (!x || !s.classList.contains('hidden')) s.classList.add('hidden'); return true; } }   // any other sheet: Back closes it, never what lies underneath
    if (L.docview && mode === 'doc' && L.docview.onBack()) return true;
    if (L.focus && L.focus.onBack()) return true;
    if (L.reflow && L.reflow.isOpen()) { L.reflow.close(); return true; }
    if (barVisible()) { hideBar(true); return true; }
    if (ro) { toast('Hold the lock to leave read-only mode.'); return true; }
    if (current && onPageEdge(edge) && Date.now() - edgeAt > 3000) { edgeAt = Date.now(); toast(T('Swipe again to close the book.', 'Kitabı kapatmak için bir kez daha kaydır.')); return true; }
    if (current) { edgeAt = 0; closeReader(); return true; }
    return false;
  };
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // opened from a file manager / "Open with Pagae"
  (async function boot() {
    await loadCustom(); renderThemes(); if (L.kv) await L.kv.ready; renderShelf();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { if (!current) renderShelf(); }, { once: true });   // a fast start drew the shelf before the covers' and the strip's own scripts were there
    const q = new URLSearchParams(location.search), open = q.get('open');
    if (open) {
      showLoading(true);
      try { const res = await fetch(open), blob = await res.blob(); history.replaceState(null, '', location.pathname); await importBlob(blob, q.get('name') || 'book'); }
      catch (e) { toast('Could not open the shared file.'); showLoading(false); }
    }
  })();
  /** called by the Android shell once an "Open with" / "Share" file has been copied (on a worker thread) */
  window.__lumenOpen = async (path, name) => { showLoading(true); try { if (L.kv) await L.kv.ready; const res = await fetch(path), blob = await res.blob(); await importBlob(blob, name || 'book'); } catch (e) { toast(L.i18n.t('Could not open the shared file.', 'Paylaşılan dosya açılamadı.')); showLoading(false); } };
  // 5.1: started by a file from another app: the empty shelf is not shown while that file is on its way
  try { if (window.LumenNative && window.LumenNative.openedWithFile && window.LumenNative.openedWithFile()) { showLoading(true); setTimeout(() => { if (!current) showLoading(false); }, 20000); } } catch (e) { /* an older app */ }
  L.app = { importFail: (kind) => { showLoading(false); toast(IMPORT_MSG()[kind] || IMPORT_MSG().unreadable, 7000); }, closeReader: () => closeReader(), openOpts: () => openOpts(), applyTheme: (id) => applyTheme(id), hlSelectionId: () => (barMode === 'edit' && barAnnot ? barAnnot.id : null), hlSelectionPage: () => { const p = barMode === 'edit' && barAnnot ? barAnnot.page : (selInfo && selInfo.pages && selInfo.pages[0] ? selInfo.pages[0].page : null); return p == null ? null : p; }, selection: () => (barMode === 'new' ? selInfo : null), hlSelectionText: () => (barMode === 'edit' && barAnnot ? barAnnot.text : (selInfo && selInfo.text) || ''), hooks, toast, renderShelf, esc, efaiCfg, active, setChrome, get current() { return current; }, get reader() { return mode === 'comic' ? comic : reader; }, get viewer() { return viewer; }, get annots() { return annots; }, get mode() { return mode; }, openBook, openSheet: () => openSheet(), switchMode, officeView, patchRec, pdfBlob, officePages, isOffice, setReadonly, setVTheme, importBlob, replaceBlob, openFromLibrary, db, thumbnail, applyTheme, runEfai, pageSound, store };
})();
