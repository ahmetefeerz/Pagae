/* Pagae 4.0 - .pagae documents in the app: opening, the library record, safe saving, earlier versions, and pages for the 3D book and the viewer.
 * Small on purpose, because it is loaded at every start; everything else comes with the first document. */
(() => {
  'use strict';
  const L = window.Lumen, P = L.pgd, T = (en, tr) => L.i18n.t(en, tr), app = () => L.app, KEEP = 12;
  /** a page source for the 3D book, the viewer, search, study and the thumbnails: every page as its still picture, with real words */
  P.source = async (d, o = {}) => {
    const al = o.book && d.doc.album; await P.need(...(al ? ['album', 'albumtpl'] : [])); await P.text.fonts(d.doc); const bound = al && L.bookcover && L.bookcover.cfg.on;   // the 3D book of an album: its cover is on the boards, so inside there is an endpaper
    const D = P.draw, res = new D.Res(d), pg = d.doc.page, aspect = pg.w / pg.h, n = d.doc.pages.length;
    const fit = (i) => { const [w, h] = D.sizeOf(d.doc, d.doc.pages[i]), k = Math.min(pg.w / w, pg.h / h); return { k, x: (pg.w - w * k) / 2 / pg.w, y: (pg.h - h * k) / 2 / pg.h, fx: w * k / pg.w, fy: h * k / pg.h }; }, toc = [];
    d.doc.pages.forEach((p, i) => { let any = false; for (const o of p.objs) if (o.type === 'text') { const f = res.frame(o), ps = o.flow ? d.doc.stories[o.flow] || [] : o.paras || []; const seen = new Set((f ? f.runs : []).filter((r) => r.pi >= 0 && !r.mark).map((r) => r.pi)); for (const k of seen) { const a = ps[k]; if (a && /^(title|h[1-3])$/.test(a.k)) { const s = P.text.textOf([a]).trim(); if (s && !toc.some((t) => t.src === a)) { toc.push({ title: s.slice(0, 200), page: i, depth: a.k === 'h2' ? 1 : a.k === 'h3' ? 2 : 0, src: a }); any = true; } } } } if (!any && p.name) toc.push({ title: p.name, page: i, depth: 0 }); });
    return { photoPaper: al ? [1.03, 1.056, 1.115] : null, binding: bound ? al.cover : null, board: bound ? (side, w, h) => P.album.board(d, side, w, h) : null, type: 'pagae', aspect, count: n, title: d.title, pgd: d, toc: toc.map(({ title, page, depth }) => ({ title, page, depth })),
      async render(i, targetH) { const h = Math.max(32, Math.round(targetH)), w = Math.max(1, Math.round(h * aspect)), f = fit(i), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { alpha: false }); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); if (bound && P.album.isEnd(d.doc, i)) { P.album.endpaper(g, d, i, w, h); return c; } const im = await D.page(res, i, { k: h / pg.h * f.k, still: true, print: true }); g.drawImage(im, f.x * w, f.y * h, f.fx * w, f.fy * h); return c; },
      /** the films of page [i], for the layer that plays them on the paper (live.js); a turned one stays a picture */
      live(i) { const p = d.doc.pages[i], f = p && fit(i), [w, h] = p ? D.sizeOf(d.doc, p) : [1, 1]; return !p || (bound && P.album.isEnd(d.doc, i)) ? [] : p.objs.filter((o) => o.type === 'video' && !o.hidden && !o.rot && o.a && (res.asset(o.a) || {}).blob).map((o) => ({ kind: 'film', id: o.id, o, blob: res.asset(o.a).blob, r: [f.x + o.x / w * f.fx, f.y + o.y / h * f.fy, o.w / w * f.fx, o.h / h * f.fy] })); },
      async text(i) { if (bound && P.album.isEnd(d.doc, i)) return ''; return D.pageText(res, i); }, async words(i) { if (bound && P.album.isEnd(d.doc, i)) return []; const f = fit(i); return D.words(res, i).map((w) => Object.assign(w, { x: f.x + w.x * f.fx, y: f.y + w.y * f.fy, w: w.w * f.fx, h: w.h * f.fy })); }, async close() { res.close(); } };
  };
  /** the cover of a document: its first page */
  const cover = async (d, h) => {
    const s = await P.source(d); try {
      const p = d.doc.pages[0]; if ((p.w || d.doc.page.w) <= (p.h || d.doc.page.h) * 1.05) return await app().thumbnail(s, h);
      // a wide page stands whole in the middle of an upright cover, on its own colours, out of focus
      const w = Math.round(h * 0.72), c = document.createElement('canvas'), g = c.getContext('2d'), pic = await s.render(0, Math.round(w * (p.h || d.doc.page.h) / (p.w || d.doc.page.w))), ph = Math.round(w * pic.height / pic.width), y = Math.round((h - ph) / 2); c.width = w; c.height = h;
      const t = document.createElement('canvas'), k = t.getContext('2d'); t.width = 10; t.height = 8; k.imageSmoothingQuality = 'high'; k.drawImage(pic, 0, 0, 10, 8); g.imageSmoothingQuality = 'high'; g.drawImage(t, 1, 1, 8, 6, 0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, w, h); g.drawImage(pic, 0, y, w, ph); return c.toDataURL('image/jpeg', 0.84);
    } finally { s.close(); }
  };

  /** what the shelf says about an album, without opening it */
  const albumOf = (doc) => { if (!doc.album) return null; const ph = new Set(), fi = new Set(); let from = 0, to = 0, geo = false; for (const p of doc.pages) for (const o of p.objs) { if (o.role === 'link') continue; if (o.type === 'image' && o.a) ph.add(o.a); else if (o.type === 'video' && o.a) fi.add(o.a); if (o.when) { if (!from || o.when < from) from = o.when; if (o.when > to) to = o.when; } if (o.geo || (o.type === 'map' && o.pts && o.pts.length)) geo = true; } return { tpl: doc.album.tpl, photos: ph.size, films: fi.size, from, to, geo, ar: doc.page.w / doc.page.h }; };
  /** the cover of an album in its own shape */
  const albumCover = async (d) => { const s = await P.source(d); try { return (await s.render(0, 440)).toDataURL('image/jpeg', 0.84); } finally { s.close(); } };

  /** writes document [d] over library record [rec]: the new file is read back before the old one is let go. Returns true when it is kept. */
  async function store(rec, d, o = {}) {
    const A = app(); d.modified = Date.now(); if (rec.title && !o.keepTitle) rec.title = d.title || rec.title; const old = await A.db.get(rec.id); if (!old) return false; const blob = await P.save(d, null, { keep: await kept(rec.id) }), held = Object.keys(d.assets);
    const next = Object.assign({}, old, { title: d.title || old.title, blob, size: blob.size, count: d.doc.pages.length, modified: d.modified, rev: (old.rev || 0) + 1 }); if (o.cover) { next.thumb = await cover(d, 360).catch(() => old.thumb) || old.thumb; next.thumbHi = await cover(d, 600).catch(() => '') || old.thumbHi; if (d.doc.album) next.thumbA = await albumCover(d).catch(() => old.thumbA || ''); } next.album = albumOf(d.doc) || undefined;
    try { await A.db.put(next); const back = await A.db.get(rec.id); if (!back || !back.blob || back.blob.size !== blob.size) throw new Error('not kept'); await P._zip.zipRead(back.blob); Object.assign(rec, next); d.inFile = new Set(held); return true; } catch (e) { console.error(e); await A.db.put(old).catch(() => {}); return false; }
  }
  /** a new library record for document [d] */
  async function add(d, o = {}) {
    const A = app(), blob = await P.save(d), id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), rec = { id, title: d.title || T('New document', 'Yeni belge'), type: 'pagae', count: d.doc.pages.length, last: 0, opened: Date.now(), added: Date.now(), size: blob.size, modified: Date.now(), locked: false, thumb: await cover(d, 360).catch(() => ''), thumbHi: await cover(d, 600).catch(() => ''), blob }; if (d.doc.album) { rec.album = albumOf(d.doc); rec.thumbA = await albumCover(d).catch(() => ''); } Object.assign(rec, o.rec);
    try { await A.db.put(rec); const back = await A.db.get(id); if (!back || !back.blob || back.blob.size !== blob.size) throw new Error('not kept'); } catch (e) { await A.db.del(id).catch(() => {}); A.toast(T('Not enough storage to keep this document.', 'Bu belgeyi saklamak için yeterli depolama yok.'), 4200); return null; }
    if (!o.quiet) A.renderShelf(); return rec;
  }

  // ---- earlier versions: the text and layout of the last saves; the media they need stays in the library's copy -----------------------------
  const VK = (id) => 'pgv.' + id, versions = async (id) => (await L.kv.big.get(VK(id))) || [];
  async function kept(id) { const s = new Set(); for (const v of await versions(id)) for (const a of v.uses || []) s.add(a); return s; }
  async function snapshot(id, d, label) { const list = await versions(id), json = JSON.stringify(d.doc); if (json.length > 6e6 || (list[0] && list[0].json === json)) return; list.unshift({ t: Date.now(), label: label || '', title: d.title, pages: d.doc.pages.length, json, uses: [...P.used(d.doc)] }); await L.kv.big.put(VK(id), list.slice(0, KEEP)); }

  /** what was typed after the last save when the app was ended: kept as a journal, given back at the next opening */
  const JK = (id) => 'pgj.' + id;
  const journal = {
    /** the words and layout each time; a picture, film or sound that the file does not hold yet is written once beside them */
    async put(id, d) {
      const inFile = d.inFile || new Set(), out = [...P.used(d.doc)].filter((k) => d.assets[k] && d.assets[k].blob && !inFile.has(k)), had = d.inJournal || (d.inJournal = new Set());
      for (const k of out) if (!had.has(k) && await L.kv.big.put(JK(id) + '/' + k, Object.assign({}, d.assets[k]))) had.add(k);
      return L.kv.big.put(JK(id), { t: Date.now(), title: d.title, json: JSON.stringify(d.doc), media: out });
    },
    async drop(id, d) { const j = await journal.get(id); await L.kv.big.del(JK(id)); for (const k of new Set([...((j && j.media) || []), ...((d && d.inJournal) || [])])) await L.kv.big.del(JK(id) + '/' + k); if (d) d.inJournal = new Set(); },
    get: (id) => L.kv.big.get(JK(id)),
    media: (id, k) => L.kv.big.get(JK(id) + '/' + k)
  };

  async function load(rec) {
    const A = app(), full = await A.db.get(rec.id); if (!full || !full.blob || !full.blob.size) throw P.fail('lost', T('This document’s file is missing or empty.', 'Bu belgenin dosyası eksik ya da boş.')); await P.need(); let d = null;
    try { d = await P.open(full.blob); } catch (e) {   // the text part cannot be read: the newest earlier version that opens takes its place, the file itself is not touched
      if (e.pgd === 'damaged') for (const v of await versions(rec.id)) { try { d = await P.open(full.blob, JSON.parse(v.json)); d.fellBack = v.t; break; } catch (e2) { /* the next one */ } } if (!d) throw e;
    }
    if (full.title) d.title = full.title; Object.assign(rec, full); d.inFile = new Set(Object.keys(d.assets));
    const j = await journal.get(rec.id).catch(() => null); if (j && j.t > (full.modified || 0)) { try { for (const k of j.media || []) if (!d.assets[k]) { const m = await journal.media(rec.id, k); if (m && m.blob) d.assets[k] = m; } const c = P.check(JSON.parse(j.json), d.assets); d.doc = c.doc; d.title = j.title || d.title; d.rescued = true; d.fellBack = 0; d.missing = c.dropped; } catch (e) { /* the saved file counts */ } } return d;
  }
  /** opens a library record: in the player, or in the editor with opts.edit */
  async function open(rec, opts = {}) {
    if (rec.sharedIn) { const s = await shared(); if (!(await s.check(rec)) || (opts.edit && !s.may(rec, 'edit'))) return null; }   // somebody else's album: is it still shared, and may it be changed?
    const A = app(), slow = setTimeout(() => document.getElementById('loading') && document.getElementById('loading').classList.remove('hidden'), 250);
    try { const d = await load(rec); if (d.rescued) {
        if (await store(rec, d, { cover: true })) { await journal.drop(rec.id, d); A.toast(T('Changes that were not saved when the app closed have been restored.', 'Uygulama kapanırken kaydedilmemiş değişiklikler geri getirildi.') + (d.missing ? ' ' + T('{0} pictures could not be read and were left out.', '{0} resim okunamadı ve alınmadı.').replace('{0}', d.missing) : ''), 4200); }
        else A.toast(T('Changes from last time are shown but could not be saved yet. Free some storage and open the document again.', 'Geçen seferki değişiklikler gösteriliyor ama henüz kaydedilemedi. Biraz yer açıp belgeyi yeniden aç.'), 6000);
      } else if (d.fellBack) A.toast(T('This document was damaged. Its last good version was opened.', 'Bu belge hasar görmüş. Son sağlam sürümü açıldı.'), 6000);
      else if (d.report.warn.includes('hash')) A.toast(T('This file is not as Pagae saved it. If something is missing, look under “Earlier versions”.', 'Bu dosya Pagae’nin kaydettiği gibi değil. Eksik bir şey varsa “Önceki sürümler”e bak.'), 6000); if (opts.edit) return await edit(rec, d, opts.page || 0); if (d.doc.album && opts.view !== 'flat' && A.store.get('albumView', 'book') === 'book') return await asBook(rec, d, 'book', opts.page !== undefined ? opts.page : rec.last || 0); await P.need('view'); await P.view.open(rec, d, { page: opts.page !== undefined ? opts.page : rec.last || 0 }); }
    catch (e) { console.error(e); A.toast(e.pgd || e.kind ? e.message : T('Could not open this file: ', 'Bu dosya açılamadı: ') + e.message, 5200); document.getElementById('library').classList.remove('hidden'); }
    finally { clearTimeout(slow); const l = document.getElementById('loading'); if (l) l.classList.add('hidden'); }
  }
  async function asBook(rec, d, mode, page) { const src = await P.source(d, { book: mode === 'book' }); await app().openBook(rec, { src, mode, page }); }
  const shared = async () => { await P.need('view', 'album', 'albumtpl', 'albumui', 'albumshare'); return P.albumshare; };
  async function edit(rec, d, page) { if (rec && rec.sharedIn && !(await shared()).may(rec, 'edit')) return null; await P.need('view', 'edit'); return P.edit.open(rec, d || await load(rec), page || 0); }
  /** the first step of making a document */
  async function create(o = {}) { await P.need('view', 'edit'); return P.edit.start(o); }
  async function ask(rec, text, q) { await P.need('ai'); return P.ai.ask(rec, text, q); }
  /** share and export of a library record, or of one that is open */
  async function exportSheet(rec, d, page) { if (rec.sharedIn && !(await shared()).may(rec, 'file')) return null; await P.need('view', 'export'); return P.exportSheet(d || await load(rec), { rec, page: page || 0 }); }

  // ---- the documents that come with the app ------------------------------------------------------------------------------------------------------
  const SAMPLES = () => [
    ['blackholes', T('Black Holes', 'Kara Delikler'), T('Science book: a black hole you can turn, light paths, charts and a quiz', 'Bilim kitabı: çevrilebilen kara delik, ışık yolları, grafikler ve test')],
    ['anatomy', T('The Human Body', 'İnsan Vücudu'), T('A 3D body in layers, a beating heart, info points and a quiz', 'Katman katman 3D vücut, atan kalp, bilgi noktaları ve test')],
    ['space', T('Riding the Light', 'Işığın Yolculuğu'), T('Documentary that plays by itself: camera, sound and Saturn', 'Kendi oynayan belgesel: kamera, ses ve Satürn')],
    ['business', T('Solmera One', 'Solmera One'), T('Company presentation with a product you can open (made-up company)', 'Açılabilen ürünüyle şirket sunumu (kurgusal şirket)')],
    ['lesson', T('Photosynthesis', 'Fotosentez'), T('Lesson written by Efai, checked by hand', 'Efai’nin yazdığı, elle denetlenmiş ders')],
    ['engineering', T('How Bridges Stand', 'Köprüler Nasıl Ayakta Durur?'), T('Engineering: a 3D bridge you can turn, forces, a bending beam and a quiz', 'Mühendislik: çevrilebilen 3D köprü, kuvvetler, eğilen kiriş ve test')],
    ['medicine', T('The Heart’s Electricity', 'Kalbin Elektriği'), T('Medicine: how an ECG comes about, four rhythms and first aid', 'Tıp: EKG nasıl doğar, dört ritim ve ilk yardım')],
    ['science', T('DNA: The Writing of Life', 'DNA: Yaşamın Yazısı'), T('Science: a 3D double helix, the genetic code and 150 years of discovery', 'Bilim: 3D çift sarmal, genetik şifre ve keşfin 150 yılı')],
    ['nature', T('States of Matter', 'Maddenin Halleri'), T('School science: moving particles, the heating curve and an experiment', 'Fen: hareketli tanecikler, ısınma eğrisi ve bir deney')],
    ['sport', T('The Science of Sport', 'Sporun Bilimi'), T('Sport: a race in real time, flying balls, energy and heart rate', 'Spor: gerçek zamanlı yarış, uçan toplar, enerji ve nabız')]];
  /** one of them in the language of the app; both languages share the media of one file */
  async function sample(name) {
    const get = async (f) => { const r = await fetch(P.file('samples/' + f)); if (!r.ok) throw new Error(f + ' ' + r.status); return r; }, d = await P.open(await (await get(name + '.pagae')).blob()); if ((document.documentElement.lang || '').slice(0, 2) !== 'tr') return d;
    const t = await (await get(name + '.tr.json')).json(); d.doc = P.check(t.doc, d.assets).doc; d.title = t.title; d.author = t.author; d.lang = t.lang; return d;
  }
  const slang = () => ((document.documentElement.lang || '').slice(0, 2) === 'tr' ? 'tr' : 'en');
  /** opens a sample: the copy on the shelf if there is one (also out of the bin), else a new one, which can be changed like any other document */
  async function openSample(n) {
    const A = app(), key = 'pgs.' + n + '.' + slang(), id = L.kv.getItem(key); let rec = id && await A.db.get(id);
    if (rec && rec.deleted) { delete rec.deleted; await A.db.put(rec); } if (!rec) { rec = await add(await sample(n)); if (rec) L.kv.setItem(key, rec.id); } if (rec) await open(rec); return rec;
  }
  /** all samples as covers for the Home page; wide: every one in view, else a row to swipe */
  /** the samples as covers for the shelf of Home */
  const covers = () => SAMPLES().map(([name, title, about]) => ({ name, title, about, art: P.file(`samples/${name}.${slang()}.webp`) }));
  const shelf = (wide) => { const A = app(), l = slang(); return `<div class="hb-smp${wide ? ' all' : ''}" role="group" aria-label="${A.esc(T('Sample documents', 'Örnek belgeler'))}">${SAMPLES().map(([n, t, d]) => `<button type="button" data-smp="${n}" title="${A.esc(d)}"><span${n === 'space' || n === 'business' ? ` class="wide" style="--c:url('${A.esc(P.file(`samples/${n}.${l}.webp`))}')"` : ''}><img alt="" loading="lazy" src="${A.esc(P.file(`samples/${n}.${l}.webp`))}"></span><b>${A.esc(t)}</b></button>`).join('')}</div>`; };
  /** the list of samples, with what is in them */
  function samples() {
    const A = app(), l = slang(), s = document.createElement('div'); s.className = 'pgs'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', T('Sample documents', 'Örnek belgeler'));
    s.innerHTML = `<div class="pgs-c"><header><h2>${A.esc(T('Sample documents', 'Örnek belgeler'))}</h2><button class="icon-btn" type="button" data-x aria-label="${A.esc(T('Close', 'Kapat'))}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header><p>${A.esc(T('Tap, turn and play them, or change them as your own.', 'Dokun, çevir, oynat; istersen kendi belgen gibi değiştir.'))}</p>${SAMPLES().map(([n, t, d]) => `<button class="pgs-i" type="button" data-n="${n}"><img alt="" loading="lazy" src="${A.esc(P.file(`samples/${n}.${l}.webp`))}"><span><b>${A.esc(t)}</b><small>${A.esc(d)}</small></span></button>`).join('')}</div>`;
    const old = window.__lumenBack, close = () => { s.remove(); if (window.__lumenBack === back) window.__lumenBack = old; }, back = () => { close(); return true; }; window.__lumenBack = back; s.onclick = async (e) => {
      if (e.target === s || e.target.closest('[data-x]')) { close(); return; } const b = e.target.closest('[data-n]'); if (!b || s.dataset.busy) return; s.dataset.busy = '1'; b.classList.add('wait');
      try { if (await openSample(b.dataset.n)) close(); } catch (x) { console.error(x); A.toast(T('This sample could not be opened.', 'Bu örnek açılamadı.'), 3600); } finally { delete s.dataset.busy; b.classList.remove('wait'); }
    }; document.body.append(s); s.querySelector('[data-n]').focus({ preventScroll: true });
  }
  P.app = { albumOf, albumCover, shared, samples, sample, openSample, shelf, covers, exportSheet, open, asBook, edit, create, ask, add, store, load, cover, versions, snapshot, journal, kept };
})();
