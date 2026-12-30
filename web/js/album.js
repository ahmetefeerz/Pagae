/* Pagae 1.6 - photo albums that open as books.
 *
 * An album is its own kind of book (type "album"), not a PDF or a comic. It is stored as one file: a ZIP with no compression
 * that holds the photos byte for byte, as they were added, plus "pagae-album.json" (title, order, cover, captions, sizes).
 * The ZIP is written and read here without JSZip, so nothing is ever loaded whole: writing puts the original photo Blobs
 * next to small headers (a CRC is computed in 4 MB slices), reading takes each photo as a slice of the stored Blob, and a
 * page decodes only its own photo, at about the size it is drawn. EXIF rotation is applied by the decoder.
 *
 * Pages are drawn like a printed photo book: warm paper, the photo with a thin white print border and a soft shadow, the
 * caption under it. The 3D book, page turns, zoom, sound, reading progress and the cover come from the existing reader.
 * Photos never leave the phone unless the user shares them; removing a photo from an album never touches the gallery. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  const MANIFEST = 'pagae-album.json', ASPECT = 0.75, TYPE = 'application/x-pagae-album', MAX_BYTES = 0xF0000000, MAX_PHOTOS = 1000;
  const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif' };
  function extOf(name, type) {
    const m = /\.([a-z0-9]{2,5})$/i.exec(name || ''); let e = m ? m[1].toLowerCase() : ''; if (e === 'jpeg' || e === 'jfif') e = 'jpg';
    if (!MIME[e]) e = Object.keys(MIME).find((k) => MIME[k] === type) || 'jpg'; return e;
  }

  // ---- a ZIP without compression, built from Blobs ------------------------------------------------------------------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  async function crc32(blob) {
    let c = 0xFFFFFFFF; const STEP = 4 * 1048576;
    for (let o = 0; o < blob.size; o += STEP) { const u = new Uint8Array(await blob.slice(o, o + STEP).arrayBuffer()); for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function dosTime(d) { return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() }; }
  /** items: [{ path, blob }] -> one Blob (the photo Blobs are referenced, not copied) */
  async function zipStore(items, onProgress, type) { // 2.1: items may carry a known crc; type is the Blob type (the notebook uses its own)
    const enc = new TextEncoder(), parts = [], cd = [], t = dosTime(new Date()); let off = 0;
    for (let k = 0; k < items.length; k++) {
      const it = items[k], name = enc.encode(it.path), size = it.blob.size, crc = it.crc != null ? it.crc : await crc32(it.blob);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, t.time, true); h.setUint16(12, t.date, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(h.buffer, name, it.blob); cd.push({ name, crc, size, off }); off += 30 + name.length + size;
      if (off > MAX_BYTES) throw new Error(T('This album is too big. Make two smaller albums.', 'Bu albüm çok büyük. İki küçük albüm yap.'));
      if (onProgress) onProgress((k + 1) / items.length);
    }
    let cdSize = 0;
    for (const e of cd) {
      const h = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x02014b50, true); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x0800, true); h.setUint16(10, 0, true); h.setUint16(12, t.time, true); h.setUint16(14, t.date, true);
      h.setUint32(16, e.crc, true); h.setUint32(20, e.size, true); h.setUint32(24, e.size, true); h.setUint16(28, e.name.length, true); h.setUint32(42, e.off, true);
      parts.push(h.buffer, e.name); cdSize += 46 + e.name.length;
    }
    const z = new DataView(new ArrayBuffer(22)); z.setUint32(0, 0x06054b50, true); z.setUint16(8, cd.length, true); z.setUint16(10, cd.length, true); z.setUint32(12, cdSize, true); z.setUint32(16, off, true);
    parts.push(z.buffer); return new Blob(parts, { type: type || TYPE });
  }
  /** the entries of a ZIP whose central directory is at its end: name -> { off (of the local header), size, method } */
  async function zipList(blob) {
    if (blob.size < 22) return null; const tailLen = Math.min(blob.size, 65557), tail = new DataView(await blob.slice(blob.size - tailLen).arrayBuffer());
    let e = -1; for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) return null; const n = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true);
    if (at + size > blob.size || size > 64 * 1048576) return null;
    const d = new DataView(await blob.slice(at, at + size).arrayBuffer()), dec = new TextDecoder(), out = new Map(); let p = 0;
    for (let k = 0; k < n && p + 46 <= d.byteLength; k++) {
      if (d.getUint32(p, true) !== 0x02014b50) return null;
      const method = d.getUint16(p + 10, true), csize = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), off = d.getUint32(p + 42, true);
      out.set(dec.decode(new Uint8Array(d.buffer, d.byteOffset + p + 46, nl)), { off, size: csize, method }); p += 46 + nl + xl + cl;
    }
    return out;
  }
  /** the bytes of one stored (uncompressed) entry, as a slice of the album Blob */
  async function entry(blob, ent, type) {
    if (!ent || ent.method !== 0) return null; const h = new DataView(await blob.slice(ent.off, ent.off + 30).arrayBuffer());
    if (h.getUint32(0, true) !== 0x04034b50) return null; const start = ent.off + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    return blob.slice(start, start + ent.size, type || '');
  }

  // ---- decoding: upright, and no bigger than needed ------------------------------------------------------------------
  /** fit = { w, h } of the box the picture is drawn in, or null for full size */
  async function bitmap(blob, fit, natural) {
    const o = {}; if (fit && natural && natural.w && natural.h) { const s = Math.min(fit.w / natural.w, fit.h / natural.h); if (s < 1) { if (fit.w / natural.w < fit.h / natural.h) o.resizeWidth = Math.max(1, Math.round(natural.w * s)); else o.resizeHeight = Math.max(1, Math.round(natural.h * s)); o.resizeQuality = 'high'; } }
    try { return await createImageBitmap(blob, Object.assign({ imageOrientation: 'from-image' }, o)); } catch (e) { /* older WebView: no imageOrientation option */ }
    try { return await createImageBitmap(blob, o); } catch (e) { /* resize options unsupported */ }
    return createImageBitmap(blob);
  }
  /** what a photo the user picked is: its upright size and a small preview, or null if this phone cannot read it (e.g. HEIC) */
  async function probe(blob) {
    let b; try { b = await bitmap(blob); } catch (e) { return null; }
    const w = b.width, h = b.height, s = Math.min(1, 220 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close && b.close();
    const prev = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8)); return { w, h, prev: prev ? URL.createObjectURL(prev) : '' };
  }

  // ---- one page of the photo book --------------------------------------------------------------------------------------
  const PAPER = '#f6f2ea', INK = '#4a4238';
  function frame(H, cap) { const W = Math.max(1, Math.round(H * ASPECT)), mx = W * 0.08, top = H * 0.075, bottom = cap ? H * 0.165 : H * 0.075; return { W, H, box: { x: mx, y: top, w: W - 2 * mx, h: H - top - bottom }, capTop: H - bottom }; }
  async function drawPage(p, blob, targetH) {
    const H = Math.max(1, Math.round(targetH)), cap = String(p.cap || '').trim(), f = frame(H, cap), c = document.createElement('canvas'); c.width = f.W; c.height = H;
    const g = c.getContext('2d', { alpha: false }); g.fillStyle = PAPER; g.fillRect(0, 0, f.W, H);
    let b = null; try { b = await bitmap(blob, f.box, p); } catch (e) { b = null; }
    if (b) {
      const s = Math.min(f.box.w / b.width, f.box.h / b.height), dw = b.width * s, dh = b.height * s, x = f.box.x + (f.box.w - dw) / 2, y = f.box.y + (f.box.h - dh) / 2, bd = Math.max(1, H * 0.006);
      g.save(); g.shadowColor = 'rgba(40,30,20,.32)'; g.shadowBlur = H * 0.014; g.shadowOffsetY = H * 0.004; g.fillStyle = '#fff'; g.fillRect(x - bd, y - bd, dw + 2 * bd, dh + 2 * bd); g.restore();
      g.imageSmoothingQuality = 'high'; g.drawImage(b, x, y, dw, dh); b.close && b.close();
    } else { g.fillStyle = '#e4ddd0'; g.fillRect(f.box.x, f.box.y, f.box.w, f.box.h); g.fillStyle = INK; g.textAlign = 'center'; g.font = `${Math.round(H * 0.026)}px system-ui`; g.fillText(T('This photo could not be shown.', 'Bu fotoğraf gösterilemedi.'), f.W / 2, f.box.y + f.box.h / 2); }
    if (cap) {
      g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; const serif = 'Georgia, "Times New Roman", serif';
      const fit = L.bookcover && L.bookcover.fitText ? L.bookcover.fitText(g, cap, { font: (sz) => `italic ${sz}px ${serif}`, max: Math.round(H * 0.032), min: Math.round(H * 0.02), lh: 1.25, w: f.box.w, h: H - f.capTop - H * 0.04 }) : (g.font = `italic ${Math.round(H * 0.026)}px ${serif}`, { lines: [cap], lineH: H * 0.03 });
      let y = f.capTop + (H - f.capTop) / 2 - (fit.lines.length - 1) * fit.lineH / 2 - H * 0.008; for (const ln of fit.lines) { g.fillText(ln, f.W / 2, y); y += fit.lineH; }
    }
    return c;
  }

  // ---- opening a stored album (called by L.openBook) -----------------------------------------------------------------
  async function detect(blob) {
    let list; try { list = await zipList(blob); } catch (e) { return null; } if (!list || !list.has(MANIFEST)) return null;
    let m; try { m = JSON.parse(await (await entry(blob, list.get(MANIFEST), 'application/json')).text()); } catch (e) { throw new Error(T('This album could not be read.', 'Bu albüm okunamadı.')); }
    const ph = (Array.isArray(m.photos) ? m.photos : []).filter((p) => p && list.has(p.f));
    if (!ph.length) throw new Error(T('This album has no photos.', 'Bu albümde fotoğraf yok.'));
    const blobOf = (p) => entry(blob, list.get(p.f), MIME[extOf(p.f)]);
    const cover = Math.min(ph.length - 1, Math.max(0, m.cover | 0));
    return {
      type: 'album', count: ph.length, aspect: ASPECT, album: { title: m.title || '', cover, photos: ph },
      async render(i, targetH) { const p = ph[i]; return drawPage(p, await blobOf(p), targetH); },
      async text(i) { return ph[i] ? String(ph[i].cap || '') : ''; },
      async words() { return []; },
      /** the cover photo, for the 3D cover and the shelf */
      async coverPhoto(h) { const p = ph[cover]; return bitmap(await blobOf(p), { w: h * 2, h }, p); },
      photo: (i) => blobOf(ph[i]),
      async close() {},
    };
  }

  // ---- making and changing albums -------------------------------------------------------------------------------------
  const S = { items: [], sel: -1, cover: 0, editing: null, busy: false };   // items: { blob, name, w, h, cap, t, prev }
  const stamp = () => new Date().toLocaleDateString(L.i18n.code ? L.i18n.code() : undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  function paint() {
    const n = S.items.length; $('al-count').textContent = n ? T('{0} photos', '{0} fotoğraf').replace('{0}', n) + ' · ' + T('Tap a photo to move it, caption it or make it the cover.', 'Taşımak, açıklama yazmak ya da kapak yapmak için bir fotoğrafa dokun.') : T('Add photos from your gallery to begin.', 'Başlamak için galeriden fotoğraf ekle.');
    $('al-grid').innerHTML = S.items.map((it, i) => `<button class="al-ph${i === S.sel ? ' on' : ''}" data-i="${i}" role="option" aria-selected="${i === S.sel}" aria-label="${esc(T('Photo {0}').replace('{0}', i + 1) + (it.cap ? ': ' + it.cap : ''))}"><img src="${it.prev}" alt=""><span class="al-n">${i + 1}</span>${i === S.cover ? `<span class="al-star" aria-label="${esc(T('Cover', 'Kapak'))}">★</span>` : ''}${it.cap ? '<span class="al-cap">✎</span>' : ''}</button>`).join('');
    const on = S.sel >= 0 && S.sel < n; $('al-acts').classList.toggle('hidden', !on);
    if (on) { $('al-cap').value = S.items[S.sel].cap || ''; $('al-acts').querySelector('[data-a="prev"]').disabled = S.sel === 0; $('al-acts').querySelector('[data-a="next"]').disabled = S.sel === n - 1; }
    $('al-save').disabled = !n || S.busy; $('al-sort').classList.toggle('hidden', n < 2);
  }
  async function addFiles(files) {
    const list = Array.from(files || []).filter((f) => f && f.size); if (!list.length) return;
    let bad = 0, k = 0; S.busy = true; paint();
    for (const f of list) {
      if (S.items.length >= MAX_PHOTOS) { A.toast(T('An album can hold up to {0} photos.').replace('{0}', MAX_PHOTOS), 3600); break; }
      k++; $('al-count').textContent = T('Reading photos… {0}/{1}').replace('{0}', k).replace('{1}', list.length);
      const pr = await probe(f); if (!pr) { bad++; continue; }
      S.items.push({ blob: f, name: f.name || 'photo.' + extOf('', f.type), w: pr.w, h: pr.h, cap: '', t: f.lastModified || 0, prev: pr.prev });
    }
    S.busy = false; paint();
    if (bad) A.toast(T('{0} files could not be read as photos and were skipped (for example HEIC pictures).').replace('{0}', bad), 5200);
  }
  function show(title, edit) {
    S.editing = edit || null; $('al-head').textContent = edit ? T('Edit album', 'Albümü düzenle') : T('New photo album', 'Yeni fotoğraf albümü');
    $('al-save').textContent = edit ? T('Save album', 'Albümü kaydet') : T('Create album', 'Albümü oluştur'); $('al-title').value = title || '';
    S.sel = -1; paint(); $('al-sheet').classList.remove('hidden');
  }
  function reset() { for (const it of S.items) if (it.prev) URL.revokeObjectURL(it.prev); S.items = []; S.sel = -1; S.cover = 0; S.editing = null; }
  /** a new album; files: photos to start with (from the gallery share, or a picture opened with "Add file") */
  async function create(files) {
    if (S.busy) return; reset(); show(T('Album') + ' · ' + stamp(), null);
    if (files && files.length) await addFiles(files); else setTimeout(() => $('al-file').click(), 60);
  }
  /** the photos of a stored album, ready to change; the album is replaced only when the user saves */
  async function edit(rec) {
    const full = await A.db.get(rec.id); if (!full || !full.blob) return A.toast(T('Could not read the file.', 'Dosya okunamadı.'));
    const src = await detect(full.blob); if (!src) return A.toast(T('This album could not be read.', 'Bu albüm okunamadı.'));
    reset(); show(rec.title, rec); S.busy = true; paint();
    for (let i = 0; i < src.count; i++) {
      const p = src.album.photos[i], b = await src.photo(i); $('al-count').textContent = T('Reading photos… {0}/{1}').replace('{0}', i + 1).replace('{1}', src.count);
      const pr = await probe(b); S.items.push({ blob: b, name: p.name || p.f, w: p.w || (pr && pr.w) || 1, h: p.h || (pr && pr.h) || 1, cap: p.cap || '', t: p.t || 0, prev: pr ? pr.prev : '' });
    }
    S.cover = src.album.cover; S.busy = false; paint();
  }
  /** a picture of the cover photo for the shelf (cropped to the page shape) */
  async function shelfThumb(it) {
    try {
      const H = 360, W = Math.round(H * ASPECT), b = await bitmap(it.blob, { w: W * 2, h: H * 2 }, it), c = document.createElement('canvas'); c.width = W; c.height = H;
      const s = Math.max(W / b.width, H / b.height), g = c.getContext('2d'); g.drawImage(b, (W - b.width * s) / 2, (H - b.height * s) / 2, b.width * s, b.height * s); b.close && b.close();
      return c.toDataURL('image/jpeg', 0.82);
    } catch (e) { return ''; }
  }
  async function save() {
    if (S.busy || !S.items.length) return; const title = $('al-title').value.trim() || T('Album') + ' · ' + stamp();
    S.busy = true; paint(); const msg = (t) => { $('al-count').textContent = t; };
    try {
      const photos = S.items.map((it, i) => ({ f: 'p/' + String(i + 1).padStart(4, '0') + '.' + extOf(it.name, it.blob.type), name: it.name, w: it.w, h: it.h, cap: (it.cap || '').trim().slice(0, 300), t: it.t || 0 }));
      const man = { v: 1, kind: 'pagae-album', title, cover: Math.min(photos.length - 1, S.cover | 0), created: (S.editing && S.editing.added) || Date.now(), photos };
      const items = [{ path: MANIFEST, blob: new Blob([JSON.stringify(man)], { type: 'application/json' }) }].concat(S.items.map((it, i) => ({ path: photos[i].f, blob: it.blob })));
      const blob = await zipStore(items, (q) => msg(T('Saving the album… {0}%').replace('{0}', Math.round(q * 100))));
      const old = S.editing, id = old ? old.id : 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const prev = old ? await A.db.get(old.id) : null;
      const rec = Object.assign({}, prev || {}, { id, title, type: 'album', count: photos.length, last: prev ? Math.min(prev.last || 0, photos.length - 1) : 0, opened: Date.now(), added: (prev && prev.added) || Date.now(), size: blob.size, modified: Date.now(), locked: false, thumb: await shelfThumb(S.items[man.cover]), blob });
      // A changed album is first stored under a spare key: its photos are slices of the old file, which must stay readable
      // until the new file exists on its own. Only then does the album's own record take it over; if anything fails, the old
      // album is left exactly as it was.
      const keep = async (r) => { await A.db.put(r); const back = await A.db.get(r.id); return back && back.blob && back.blob.size === blob.size ? back : null; };
      let stored = null;
      try {
        if (prev) { const tmp = await keep(Object.assign({}, rec, { id: id + '~album', deleted: Date.now() })); if (tmp) { stored = await keep(Object.assign({}, rec, { blob: tmp.blob })); await A.db.del(id + '~album').catch(() => {}); } }
        else stored = await keep(rec);
      } catch (e) { stored = null; }
      if (!stored) { if (prev) await A.db.del(id + '~album').catch(() => {}); else await A.db.del(id).catch(() => {}); throw new Error(T('Not enough storage to keep this album.', 'Bu albümü saklamak için yeterli depolama yok.')); }
      rec.blob = stored.blob;
      $('al-sheet').classList.add('hidden'); reset(); S.busy = false;
      A.toast(old ? T('Album saved', 'Albüm kaydedildi') : T('Album created', 'Albüm oluşturuldu'), 1800); A.renderShelf();
      if (A.current && A.current.id === id) A.closeReader();
      await A.openBook(rec, { mode: 'book', page: rec.last || 0 });
    } catch (e) { S.busy = false; paint(); A.toast(e.message || String(e), 4200); }
  }

  // ---- sharing --------------------------------------------------------------------------------------------------------
  async function source(rec) { const full = await A.db.get(rec.id); if (!full || !full.blob) throw new Error(T('Could not read the file.', 'Dosya okunamadı.')); const s = await detect(full.blob); if (!s) throw new Error(T('This album could not be read.', 'Bu albüm okunamadı.')); return s; }
  /** every photo as it was added (original bytes), in album order; names start with their place so the order survives */
  async function sharePhotos(rec) {
    const s = await source(rec), pad = String(s.count).length, files = [];
    A.toast(T('Preparing…', 'Hazırlanıyor…'), 1600);
    for (let i = 0; i < s.count; i++) { const p = s.album.photos[i], b = await s.photo(i), base = String(p.name || 'photo').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\.[a-z0-9]{2,5}$/i, ''); files.push({ blob: b, name: String(i + 1).padStart(pad, '0') + ' ' + base + '.' + extOf(p.f) }); }
    return L.native.sendFiles(files, files.every((f) => f.blob.type === files[0].blob.type) ? files[0].blob.type : 'image/*');
  }
  /** a PDF made from the album's pages (one page per photo, captions included); built page by page */
  async function toPdf(rec, onProgress) {
    const s = await source(rec); if (!window.PDFLib) await L.pdftools.loadLib(); const doc = await PDFLib.PDFDocument.create(), PW = 432, PH = 576, PX = 1800;
    doc.setTitle(rec.title); doc.setCreator('Pagae'); doc.setProducer('Pagae');
    for (let i = 0; i < s.count; i++) {
      const c = await s.render(i, PX), jpg = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88)); c.width = c.height = 0;
      const img = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer())); doc.addPage([PW, PH]).drawImage(img, { x: 0, y: 0, width: PW, height: PH });
      if (onProgress) onProgress((i + 1) / s.count); await new Promise((r) => setTimeout(r, 0));
    }
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }
  async function sharePdf(rec, action = 'share') {
    const pdf = await toPdf(rec, (q) => A.toast(T('Making the PDF… {0}%').replace('{0}', Math.round(q * 100)), 1500));
    return L.native.sendFile(pdf, L.share.fileName(rec.title, 'pdf'), 'application/pdf', action);
  }

  // ---- wiring -----------------------------------------------------------------------------------------------------------
  const sel = () => S.items[S.sel];
  $('al-grid').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b || S.busy) return; const i = +b.dataset.i; S.sel = S.sel === i ? -1 : i; paint(); if (S.sel >= 0) $('al-acts').scrollIntoView({ block: 'nearest' }); };
  $('al-acts').onclick = (e) => {
    const b = e.target.closest('[data-a]'); if (!b || S.sel < 0) return; const a = b.dataset.a, i = S.sel, it = S.items;
    const fixCover = (from, to) => { if (S.cover === from) S.cover = to; else if (S.cover === to) S.cover = from; };
    if (a === 'prev' && i > 0) { [it[i - 1], it[i]] = [it[i], it[i - 1]]; fixCover(i, i - 1); S.sel = i - 1; }
    else if (a === 'next' && i < it.length - 1) { [it[i + 1], it[i]] = [it[i], it[i + 1]]; fixCover(i, i + 1); S.sel = i + 1; }
    else if (a === 'cover') { S.cover = i; A.toast(T('This photo is the cover now.', 'Bu fotoğraf artık kapak.'), 1600); }
    else if (a === 'del') { const [gone] = it.splice(i, 1); if (gone && gone.prev) URL.revokeObjectURL(gone.prev); if (S.cover > i) S.cover--; else if (S.cover === i) S.cover = 0; S.sel = Math.min(i, it.length - 1); A.toast(T('Removed from the album. The photo is still in your gallery.', 'Albümden çıkarıldı. Fotoğraf galerinde duruyor.'), 2400); }
    paint();
  };
  $('al-cap').oninput = (e) => { const it = sel(); if (it) it.cap = e.target.value; };
  $('al-cap').onchange = () => paint();
  $('al-sort').onclick = () => { if (S.busy) return; const c = S.items[S.cover]; S.items.sort((a, b) => (a.t || 0) - (b.t || 0) || a.name.localeCompare(b.name, undefined, { numeric: true })); S.cover = Math.max(0, S.items.indexOf(c)); S.sel = -1; paint(); A.toast(T('Sorted by date', 'Tarihe göre sıralandı'), 1400); };
  $('al-add').onclick = () => { if (!S.busy) $('al-file').click(); };
  $('al-file').onchange = async () => { const fs = Array.from($('al-file').files || []); $('al-file').value = ''; await addFiles(fs); };
  $('al-save').onclick = save;
  const close = async () => { if (S.busy) return; if (S.items.length && !S.editing && !(await L.confirmSheet(T('Discard this album? Your photos stay in your gallery.', 'Bu albümden vazgeçilsin mi? Fotoğrafların galerinde kalır.'), T('Discard', 'Vazgeç')))) return; $('al-sheet').classList.add('hidden'); reset(); };
  $('al-close').onclick = close; $('al-sheet').addEventListener('click', (e) => { if (e.target === $('al-sheet')) close(); });
  const ob = window.__lumenBack; window.__lumenBack = () => { if (!$('al-sheet').classList.contains('hidden')) { close(); return true; } return ob ? ob() : false; };
  /** photos shared to Pagae from the gallery (copied by the Android shell into /incoming/): a new album starts with them */
  window.__lumenPhotos = async (list) => { $('loading').classList.add('hidden');
    try { if (L.kv) await L.kv.ready; const files = []; for (const x of list || []) { try { const r = await fetch(x.u), b = await r.blob(); if (b.size) files.push(new File([b], x.n || 'photo.jpg', { type: b.type || MIME[extOf(x.n)] || 'image/jpeg', lastModified: x.t || Date.now() })); } catch (e) { /* skip this one */ } }
      if (!files.length) return A.toast(T('Could not open the shared file.', 'Paylaşılan dosya açılamadı.')); if (A.current) A.closeReader(); await create(files);
    } catch (e) { A.toast(e.message || String(e), 4000); }
  };
  /** is this a picture rather than a book? (a photo opened with "Add file" starts an album) */
  async function isPhoto(blob) { const h = new Uint8Array(await blob.slice(0, 12).arrayBuffer()); return (h[0] === 0xff && h[1] === 0xd8) || (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) || (h[0] === 0x52 && h[1] === 0x49 && h[8] === 0x57 && h[9] === 0x45) || (h[0] === 0x47 && h[1] === 0x49 && h[2] === 0x46) || (h[4] === 0x66 && h[5] === 0x74 && h[6] === 0x79 && h[7] === 0x70 && /^(avif|heic|heix|mif1|hevc)$/.test(String.fromCharCode(h[8], h[9], h[10], h[11]))); }
  L.album = { detect, create, edit, sharePhotos, sharePdf, toPdf, isPhoto, ASPECT, _zip: { zipStore, zipList, entry, crc32 }, get open() { return !$('al-sheet').classList.contains('hidden'); } };
})();
