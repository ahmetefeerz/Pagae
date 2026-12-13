/* Pagae 2.1 - the classic notebook editor: pages of blocks you type into (headings, lists, to-dos, quotes, code, tables, pictures,
 * files, links, voice recordings, subpages), a page list with subpages and Recently deleted, tags, pin and favorite, links between
 * pages with backlinks, undo / redo and autosave with a visible status. "Book" opens the very same pages as a 3D book (or the light
 * page view) where the pens, highlighter, eraser and shapes write on them; Back returns here. Nothing leaves the phone. */
(() => {
  const L = window.Lumen, A = L.app, N = L.nb, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  const scr = $('nbed'), body = $('nb-body'), pageEl = $('nb-page'), drawer = $('nb-drawer'), pop = $('nb-pop');
  const st = { rec: null, nb: null, pid: null, dirty: false, saving: null, saveT: 0, undo: [], redo: [], lastSnap: 0, urls: [], book: null, rec0: null, recd: null, lastFocus: null, coverKey: '' };
  const isOpen = () => !!st.nb && !scr.classList.contains('hidden');
  const cur = () => N.pageById(st.nb, st.pid);
  const TXT = N.TEXT_TYPES;
  const PH = () => ({ p: T('Type, or / for blocks', 'Yaz ya da blok için /'), h1: T('Heading 1', 'Başlık 1'), h2: T('Heading 2', 'Başlık 2'), h3: T('Heading 3', 'Başlık 3'), ul: T('List', 'Liste'), ol: T('List', 'Liste'), todo: T('To do', 'Yapılacak'), quote: T('Quote', 'Alıntı'), code: T('Code', 'Kod'), callout: T('Note, tip or warning', 'Not, ipucu ya da uyarı') });
  const KINDS = () => [
    ['p', T('Text', 'Metin'), '¶'], ['h1', T('Heading 1', 'Başlık 1'), 'H1'], ['h2', T('Heading 2', 'Başlık 2'), 'H2'], ['h3', T('Heading 3', 'Başlık 3'), 'H3'],
    ['ul', T('Bulleted list', 'Madde listesi'), '•'], ['ol', T('Numbered list', 'Numaralı liste'), '1.'], ['todo', T('To-do', 'Yapılacak'), '☐'], ['quote', T('Quote', 'Alıntı'), '❝'], ['callout', T('Callout', 'Bilgi kutusu'), '💡'], ['code', T('Code', 'Kod'), '</>'],
    ['hr', T('Divider', 'Ayırıcı'), '—'], ['table', T('Table', 'Tablo'), '▦'], ['img', T('Picture', 'Resim'), '🖼'], ['file', T('File', 'Dosya'), '📎'], ['link', T('Web link', 'Web bağlantısı'), '🔗'],
    ['audio', T('Voice recording', 'Ses kaydı'), '🎙'], ['page', T('Subpage', 'Alt sayfa'), '📄'], ['pdf', T('PDF or pictures as pages', 'Sayfa olarak PDF veya resim'), '📑'],
  ];

  // ---- opening and saving -------------------------------------------------------------------------------------------
  /** opens a stored notebook: the classic editor, or straight into the book when the notebook is set to the 3D view */
  async function open(rec, opts = {}) {
    if (st.rec && st.rec.id !== rec.id) await close(true);
    A.toast && 0; let full = rec;
    if (!st.nb || !st.rec || st.rec.id !== rec.id) {
      full = await A.db.get(rec.id).catch(() => null) || rec;
      if (!full.blob || !full.blob.size) { A.toast(T('This notebook\'s file is missing or empty.', 'Bu not defterinin dosyası eksik ya da boş.'), 4200); return; }
      let nb = null; try { nb = await N.unpack(full.blob); } catch (e) { A.toast(e.message, 4200); return; }
      if (!nb) { A.toast(T('This notebook file is damaged.', 'Bu not defteri dosyası bozuk.'), 4200); return; }
      if (full.title && full.title !== nb.title) nb.title = full.title; // renamed in the library
      const rescued = recover(full, nb);
      st.rec = full; st.nb = nb; st.undo = []; st.redo = []; st.dirty = false; st.coverKey = coverKey(); baseline();
      if (rescued) { setTimeout(() => { markDirty(); A.toast(T('Changes that were not saved when the app closed have been restored.', 'Uygulama kapanırken kaydedilmemiş değişiklikler geri getirildi.'), 4200); }, 0); }
      st.pid = (opts.pid && N.pageById(nb, opts.pid)) ? opts.pid : (full.nbPage && N.pageById(nb, full.nbPage) && !N.pageById(nb, full.nbPage).deleted ? full.nbPage : (N.ordered(nb)[0] || {}).p.id);
      N.index(full, nb);
    } else if (opts.pid) st.pid = opts.pid;
    full.opened = Date.now(); A.db.put(full).catch(() => {}); st.rec = full;
    if (opts.view || (!opts.classic && st.nb.view === '3d' && !opts.pid)) { show(); render(); return openAs(opts.view || 'book'); }
    show(); render();
  }
  function show() { $('library').classList.add('hidden'); scr.classList.remove('hidden'); drawer.classList.toggle('open', innerWidth >= 900 && A.store.get('nbDrawer', true)); paintDrawer(); }
  /** leaves the editor; everything is saved first (a failed save keeps the editor open and says so) */
  async function close(quiet) {
    if (!st.nb) return true; if (st.recd) await stopRec();
    const ok = await flush(); if (!ok && !quiet && !(await L.confirmSheet(T('The last changes could not be saved. Leave anyway?', 'Son değişiklikler kaydedilemedi. Yine de çıkılsın mı?'), T('Leave', 'Çık')))) return false;
    if (st.rec) { st.rec.nbPage = st.pid; await A.db.put(st.rec).catch(() => {}); }
    revoke(); pop.classList.add('hidden'); scr.classList.add('hidden'); st.nb = null; st.rec = null; st.pid = null; pageEl.innerHTML = '';
    $('library').classList.remove('hidden'); A.renderShelf(); if (L.nbhub && L.hub && L.hub.tab === 'notes') L.nbhub.render(); return true;
  }
  const coverKey = () => st.nb ? [st.nb.title, st.nb.color, N.live(st.nb).length].join('|') : '';
  function markDirty() { st.dirty = true; status('dirty'); clearTimeout(st.saveT); st.saveT = setTimeout(save, 1200); const p = cur(); if (p) p.updated = Date.now(); clearTimeout(st.jT); st.jT = setTimeout(journal, 250); }
  /** 2.2 crash journal: between an edit and its save (about a second) the pages are also kept in a small journal; if the app is
   *  killed in that moment, the next open restores them. Removed after every good save; skipped when the pages are very large. */
  const JK = (id) => 'lumen.nbj.' + id;
  function journal() { if (!st.nb || !st.rec || !st.dirty) return; try { const v = JSON.stringify({ t: Date.now(), title: st.nb.title, pages: st.nb.pages.map((p) => (p.hist ? Object.assign({}, p, { hist: undefined }) : p)) }); if (v.length < 1500000) localStorage.setItem(JK(st.rec.id), v); } catch (e) { /* full: the normal save still runs */ } }
  const unjournal = (id) => { try { localStorage.removeItem(JK(id)); } catch (e) { /* ignore */ } };
  function recover(full, nb) {
    let j = null; try { j = JSON.parse(localStorage.getItem(JK(full.id)) || 'null'); } catch (e) { j = null; }
    if (!j || !Array.isArray(j.pages) || !j.pages.length || !(j.t > (full.modified || 0))) { if (j) unjournal(full.id); return false; }
    for (const p of j.pages) { if (!p || !p.id || !Array.isArray(p.blocks)) return false; p.blocks = p.blocks.length ? p.blocks : [N.blk('p')]; p.tags = p.tags || []; p.audio = p.audio || []; }
    const hist = new Map(nb.pages.filter((p) => p.hist).map((p) => [p.id, p.hist])); for (const p of j.pages) if (hist.has(p.id)) p.hist = hist.get(p.id);
    nb.pages = j.pages; if (j.title) nb.title = String(j.title).slice(0, 80); return true;
  }
  function status(s) {
    const el = $('nb-stat'); if (!el) return; el.dataset.s = s;
    el.textContent = s === 'dirty' ? T('Editing…', 'Düzenleniyor…') : s === 'saving' ? T('Saving…', 'Kaydediliyor…') : s === 'error' ? T('Not saved - tap to retry', 'Kaydedilmedi - yeniden dene') : T('Saved', 'Kaydedildi');
  }
  // ---- 2.3 page history ------------------------------------------------------------------------------------------------
  /** Every page keeps earlier versions of itself in the notebook file (p.hist: [{t, title, blocks}], oldest first). When a save
   *  finds a page changed, the page as it was before (its last saved state) becomes a version, at most one per HIST_GAP, so a
   *  long session leaves a few useful points instead of hundreds. Bounded per page by count and size; pictures, files and
   *  recordings that a version used and the page no longer has are dropped on restore (the notebook file does not keep them). */
  const HIST_GAP = 10 * 60000, HIST_MAX = 20, HIST_CHARS = 200000;
  const pageState = (p) => JSON.stringify({ title: p.title || '', blocks: p.blocks });
  function baseline() { st.base = new Map(); st.baseT = new Map(); if (st.nb) for (const p of st.nb.pages) { st.base.set(p.id, pageState(p)); st.baseT.set(p.id, p.updated || Date.now()); } }
  function trimHist(p) {
    const h = p.hist; while (h.length > HIST_MAX) h.shift();
    while (h.length > 1 && JSON.stringify(h).length > HIST_CHARS) h.shift();
    if (h.length === 1 && JSON.stringify(h).length > HIST_CHARS) h.length = 0;
  }
  function keepVersions(nb) {
    if (!st.base || nb !== st.nb) return; const now = Date.now();
    for (const p of nb.pages) {
      const curS = pageState(p), was = st.base.get(p.id);
      if (was === undefined) { st.base.set(p.id, curS); st.baseT.set(p.id, now); continue; }
      if (was === curS) continue;
      const h = Array.isArray(p.hist) ? p.hist : (p.hist = []), last = h[h.length - 1];
      if (!last || now - last.k >= HIST_GAP) {
        const o = JSON.parse(was); if (!last || pageState(last) !== was) { h.push({ t: st.baseT.get(p.id) || now, k: now, title: o.title, blocks: o.blocks }); trimHist(p); }
      }
      st.base.set(p.id, curS); st.baseT.set(p.id, now);
    }
  }
  const whenOf = (t) => { try { return new Date(t).toLocaleString(L.i18n.code ? L.i18n.code() : undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return new Date(t).toISOString(); } };
  const firstLine = (v) => { for (const b of v.blocks || []) { const t = N.plain(b.x || '').trim(); if (t) return t.slice(0, 90); } return T('(empty page)', '(boş sayfa)'); };
  function historySheet(pid) {
    const p = N.pageById(st.nb, pid); if (!p) return; const h = (p.hist || []).slice().reverse();
    if (!h.length) { A.toast(T('No earlier versions yet. Pagae keeps one when you change a page, at most every 10 minutes.', 'Henüz önceki sürüm yok. Bir sayfayı değiştirdiğinde Pagae en fazla 10 dakikada bir sürüm saklar.'), 4200); return; }
    setTimeout(() => sheet(T('Page history', 'Sayfa geçmişi'), h.map((v, i) => opt('v' + i, whenOf(v.t), (v.title ? v.title + ' · ' : '') + firstLine(v))).join('')
      + `<p class="note">${esc(T('Restoring keeps the current page as a version too, and Undo brings it back.', 'Geri yüklemek mevcut sayfayı da bir sürüm olarak saklar; Geri al ile de geri gelir.'))}</p>`, (a) => restoreVersion(p, h[+a.slice(1)])), 0);
  }
  function restoreVersion(p, v) {
    if (!v) return; snap(true); const now = Date.now(), h = p.hist || (p.hist = []);
    h.push({ t: p.updated || now, k: now, title: p.title || '', blocks: JSON.parse(JSON.stringify(p.blocks)) }); trimHist(p);
    let lost = 0; const blocks = [];
    for (const b0 of JSON.parse(JSON.stringify(v.blocks || []))) {
      if (!b0 || typeof b0.t !== 'string') continue; if (b0.att && !st.nb._blobs.has(b0.att)) { lost++; continue; }
      if (b0.t === 'page' && !N.pageById(st.nb, b0.pid)) continue;
      if (b0.x) b0.x = b0.t === 'code' ? N.escH(N.plain(b0.x)) : N.sanitize(b0.x); if (b0.rows) b0.rows = b0.rows.map((r) => r.map((c) => N.sanitize(c))); b0.id = b0.id || N.uid('k'); blocks.push(b0);
    }
    p.title = String(v.title || '').slice(0, 140); p.blocks = blocks.length ? blocks : [N.blk('p')]; st.pid = p.id;
    st.base.set(p.id, pageState(p)); st.baseT.set(p.id, now); markDirty(); render();
    A.toast(lost ? T('Version restored. {0} picture(s) or file(s) from it are no longer in the notebook.', 'Sürüm geri yüklendi. İçindeki {0} resim ya da dosya artık not defterinde yok.').replace('{0}', lost) : T('Version restored.', 'Sürüm geri yüklendi.'), 3600);
  }
  /** writes the notebook into the library record and reads it back; a write that did not keep leaves the old file in place */
  async function save() {
    clearTimeout(st.saveT); if (!st.nb || !st.rec) return true;
    if (st.saving) { await st.saving; if (!st.dirty) return true; }
    const rec = st.rec, nb = st.nb; st.dirty = false; status('saving');
    st.saving = (async () => {
      try {
        keepVersions(nb); const blob = await N.pack(nb), old = { blob: rec.blob, size: rec.size };
        rec.blob = blob; rec.size = blob.size; rec.modified = Date.now(); rec.nbPages = N.live(nb).length; rec.title = nb.title; if (!rec.count) rec.count = rec.nbPages;
        const ck = coverKey(); if (ck !== st.coverKey || !rec.thumb) { rec.thumb = N.cover(nb, 360); rec.thumbHi = N.cover(nb, 600); st.coverKey = ck; }
        await A.db.put(rec); const back = await A.db.get(rec.id);
        if (!back || !back.blob || back.blob.size !== blob.size) { rec.blob = old.blob; rec.size = old.size; if (old.blob) await A.db.put(rec).catch(() => {}); throw new Error('not kept'); }
        N.index(rec, nb); if (!st.dirty) { status('saved'); unjournal(rec.id); } return true;
      } catch (e) { console.error(e); st.dirty = true; status('error'); A.toast(T('Could not save the notebook. Free some storage and try again.', 'Not defteri kaydedilemedi. Biraz yer açıp yeniden dene.'), 4200); return false; }
    })();
    const r = await st.saving; st.saving = null; return r;
  }
  async function flush() { if (st.saving) await st.saving; return st.dirty ? save() : true; }
  addEventListener('pagehide', () => { if (st.dirty) save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.dirty) save(); });
  $('nb-stat').onclick = () => { if ($('nb-stat').dataset.s === 'error') save(); };

  /** a new notebook from the create sheet; stored first, then opened */
  async function createNew(o, nbIn) {
    const nb = nbIn || N.create(o); nb._blobs = nb._blobs || new Map(); nb._crc = nb._crc || new Map();
    const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), blob = await N.pack(nb);
    const rec = { id, title: nb.title, type: 'notebook', count: N.live(nb).length, nbPages: N.live(nb).length, last: 0, opened: Date.now(), added: Date.now(), size: blob.size, modified: Date.now(), locked: false, thumb: N.cover(nb, 360), thumbHi: N.cover(nb, 600), blob };
    if (o && o.folder) rec.nbFolder = o.folder;
    try { await A.db.put(rec); const back = await A.db.get(id); if (!back || !back.blob || back.blob.size !== blob.size) throw new Error('not kept'); }
    catch (e) { await A.db.del(id).catch(() => {}); A.toast(T('Not enough storage to keep this notebook.', 'Bu not defterini saklamak için yeterli depolama yok.'), 4200); return null; }
    N.index(rec, nb); st.rec = rec; st.nb = nb; st.undo = []; st.redo = []; st.dirty = false; st.coverKey = coverKey(); baseline(); st.pid = (N.ordered(nb)[0] || {}).p.id;
    if (A.hooks.notebookCreated) A.hooks.notebookCreated(rec);
    if (o && o.noOpen) { st.nb = null; st.rec = null; return rec; }
    if (nb.view === '3d') { show(); render(); await openAs('book'); } else { show(); render(); setTimeout(() => focusTitle(), 60); }
    return rec;
  }

  // ---- the book and the page view (handwriting) ----------------------------------------------------------------------
  /** the same pages as a 3D book ('book') or the light page view ('viewer'); the ink is moved to its pages first */
  async function openAs(mode) {
    if (!st.nb) return; if (st.recd) await stopRec(); await flush();
    const src = N.source(st.nb), oldMap = JSON.stringify(st.nb.bookMap || []);
    N.remapInk(st.rec.id, st.nb, src.map); if (JSON.stringify(st.nb.bookMap) !== oldMap) { st.dirty = true; await save(); }
    st.rec.count = src.count; const page = src.pageOf(st.pid); st.book = src;
    scr.classList.add('hidden'); pop.classList.add('hidden');
    await A.openBook(st.rec, { mode, src, page });
    if (!A.current || A.current.id !== st.rec.id) { st.book = null; scr.classList.remove('hidden'); $('library').classList.add('hidden'); }
  }
  // back from the book: the editor comes back on the page that was open in the book
  const pc = A.hooks.closed; A.hooks.closed = (...a) => {
    if (pc) pc(...a); if (!st.book || !st.nb) return;
    let i = 0; try { i = A.mode === 'viewer' ? (A.viewer ? A.viewer.current : 0) : ((A.reader && A.reader.visiblePages()[0]) || 0); } catch (e) { i = 0; }
    const pid = st.book.pidAt(i); st.book = null; if (pid && N.pageById(st.nb, pid) && !N.pageById(st.nb, pid).deleted) st.pid = pid;
    setTimeout(() => { if (!st.nb) return; $('library').classList.add('hidden'); scr.classList.remove('hidden'); render(); }, 0);
  };

  // ---- undo / redo -----------------------------------------------------------------------------------------------------
  const snapOf = () => { const p = cur(); return p ? { pid: p.id, title: p.title, tags: p.tags.slice(), blocks: JSON.parse(JSON.stringify(p.blocks)) } : null; };
  /** remembers the page as it is before a change; typing is grouped (one step per pause) */
  function snap(force) { const now = Date.now(); if (!force && now - st.lastSnap < 900) { st.lastSnap = now; return; } st.lastSnap = now; const s = snapOf(); if (!s) return; st.undo.push(s); if (st.undo.length > 120) st.undo.shift(); st.redo = []; tbState(); }
  function restore(from, to) {
    const s = from.pop(); if (!s) return; const p = N.pageById(st.nb, s.pid); if (!p) return;
    const was = st.pid; st.pid = s.pid; to.push(snapOf()); st.pid = was;
    Object.assign(p, { title: s.title, tags: s.tags, blocks: s.blocks }); st.pid = s.pid; st.lastSnap = 0; render(); markDirty(); tbState();
  }
  const undo = () => restore(st.undo, st.redo), redo = () => restore(st.redo, st.undo);
  function tbState() { $('nb-undo').disabled = !st.undo.length; $('nb-redo').disabled = !st.redo.length; }

  // ---- drawing the page -------------------------------------------------------------------------------------------------
  function revoke() { for (const u of st.urls) URL.revokeObjectURL(u); st.urls = []; }
  const url = (att) => { const b = st.nb._blobs.get(att); if (!b) return ''; const u = URL.createObjectURL(b); st.urls.push(u); return u; };
  function render() {
    if (!st.nb) return; let p = cur();
    if (!p || p.deleted) { const first = N.ordered(st.nb)[0]; if (!first) { const np = N.newPage(T('Untitled page', 'Adsız sayfa')); st.nb.pages.push(np); first && 0; st.pid = np.id; } else st.pid = first.p.id; p = cur(); }
    revoke(); $('nb-ttl').textContent = st.nb.title; status(st.dirty ? 'dirty' : 'saved'); tbState();
    const path = []; for (let q = p; q && q.parent; q = N.pageById(st.nb, q.parent)) { const par = N.pageById(st.nb, q.parent); if (!par || par.deleted || path.length > 6) break; path.unshift(par); }
    const ink = N.inkCount(st.rec.id, st.nb)[p.id] || 0, bl = backlinks(p.id), aud = p.audio || [];
    let h = path.length ? `<nav class="nb-crumb">${path.map((q) => `<button data-go="${q.id}">${esc(q.title || T('Untitled page', 'Adsız sayfa'))}</button>`).join('<span>›</span>')}</nav>` : '';
    if (p.bg && st.nb._blobs.has(p.bg)) h += `<div class="nb-bgpage"><img alt="" src="${url(p.bg)}"><button class="btn small" data-act="book">${esc(T('Write on this page', 'Bu sayfaya yaz'))}</button></div>`;
    h += `<input class="nb-ptitle" id="nb-ptitle" maxlength="140" placeholder="${esc(T('Untitled page', 'Adsız sayfa'))}" value="${esc(p.title)}" aria-label="${esc(T('Page title', 'Sayfa başlığı'))}">`;
    h += `<div class="nb-meta">${p.tags.map((t) => `<button class="nb-tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}<button class="nb-tag add" data-act="tag">+ ${esc(T('Tag', 'Etiket'))}</button>`
      + `<button class="nb-flag${p.pin ? ' on' : ''}" data-act="pin" aria-pressed="${!!p.pin}" aria-label="${esc(T('Pin', 'Sabitle'))}">📌</button><button class="nb-flag${p.fav ? ' on' : ''}" data-act="fav" aria-pressed="${!!p.fav}" aria-label="${esc(T('Favorite', 'Favori'))}">★</button></div>`;
    if (ink) h += `<button class="nb-ink" data-act="book"><b>✍ ${esc(T('{0} handwritten marks on this page', 'Bu sayfada {0} el yazısı işareti').replace('{0}', ink))}</b><span>${esc(T('Open the book to see and edit them', 'Görmek ve düzenlemek için kitabı aç'))}</span></button>`;
    h += `<div class="nb-blocks" id="nb-blocks">${p.blocks.map((b, i) => blockHtml(b, p, i)).join('')}</div><button class="nb-addb" data-act="add">+ ${esc(T('Add a block', 'Blok ekle'))}</button>`;
    if (bl.length) h += `<section class="nb-bl"><h3>${esc(T('Linked from', 'Bu sayfaya bağlananlar'))}</h3>${bl.map((q) => `<button data-go="${q.id}">↩ ${esc(q.title || T('Untitled page', 'Adsız sayfa'))}</button>`).join('')}</section>`;
    pageEl.innerHTML = h; pageEl.dataset.paper = p.paper || st.nb.paper; pageEl.dataset.font = N.FONTS.includes(st.nb.font) ? st.nb.font : 'sans';
    if (aud.length) markChips(); paintDrawer();
  }
  function olNum(p, i) { let n = 0; for (let k = i; k >= 0 && p.blocks[k].t === 'ol' && (p.blocks[k].ind || 0) >= (p.blocks[i].ind || 0); k--) if ((p.blocks[k].ind || 0) === (p.blocks[i].ind || 0)) n++; return n; }
  function blockHtml(b, p, i) {
    const ind = b.ind ? ` style="--ind:${b.ind}"` : '', hd = `<button class="nb-h" data-menu="${b.id}" aria-label="${esc(T('Block options', 'Blok seçenekleri'))}">⋮⋮</button>`;
    if (TXT.has(b.t)) {
      const pre = b.t === 'todo' ? `<button class="nb-ck${b.ck ? ' on' : ''}" data-ck="${b.id}" role="checkbox" aria-checked="${!!b.ck}" aria-label="${esc(T('Done', 'Tamamlandı'))}">${b.ck ? '✓' : ''}</button>` : b.t === 'callout' ? `<button class="nb-ci" data-ci="${b.id}" aria-label="${esc(T('Change the icon', 'Simgeyi değiştir'))}">${N.calloutIcon(b)}</button>` : b.t === 'ol' ? `<span class="nb-num">${olNum(p, i)}.</span>` : b.t === 'ul' ? '<span class="nb-dot">•</span>' : '';
      return `<div class="nb-b t-${b.t}${b.ck ? ' done' : ''}" data-id="${b.id}"${ind}${b.t === 'callout' ? ` data-ic="${N.CALLOUT_ICONS.indexOf(N.calloutIcon(b))}"` : ''}>${hd}${pre}<div class="nb-x" contenteditable="true" spellcheck="true" data-ph="${esc(PH()[b.t] || '')}" ${b.t === 'code' ? 'data-code="1"' : ''}>${b.t === 'code' ? esc(N.plain(b.x)) : (b.x || '')}</div></div>`;
    }
    let inner = '';
    if (b.t === 'hr') inner = '<hr>';
    else if (b.t === 'img') inner = st.nb._blobs.has(b.att) ? `<figure><img alt="${esc(b.cap || '')}" src="${url(b.att)}"><figcaption contenteditable="true" data-cap="${b.id}" data-ph="${esc(T('Add a caption', 'Açıklama ekle'))}">${esc(b.cap || '')}</figcaption></figure>` : `<p class="nb-miss">${esc(T('Picture missing', 'Resim yok'))}</p>`;
    else if (b.t === 'file') { const a = st.nb.atts[b.att] || {}; inner = `<button class="nb-card" data-file="${b.id}"><span class="ic">📎</span><span><b>${esc(a.name || T('File', 'Dosya'))}</b><em>${esc(N.fmtSize(a.size))} · ${esc(T('Tap to open or share', 'Açmak ya da paylaşmak için dokun'))}</em></span></button>`; }
    else if (b.t === 'link') inner = `<button class="nb-card" data-url="${esc(b.url || '')}"><span class="ic">🔗</span><span><b>${esc(N.plain(b.x) || b.url || '')}</b><em>${esc(b.url || '')}</em></span></button>`;
    else if (b.t === 'page') { const q = N.pageById(st.nb, b.pid); inner = q && !q.deleted ? `<button class="nb-card" data-go="${q.id}"><span class="ic">📄</span><span><b>${esc(q.title || T('Untitled page', 'Adsız sayfa'))}</b><em>${esc(T('Subpage', 'Alt sayfa'))}</em></span></button>` : `<p class="nb-miss">${esc(T('This subpage is in Recently deleted.', 'Bu alt sayfa Son silinenlerde.'))}</p>`; }
    else if (b.t === 'audio') { const r = (p.audio || []).find((x) => x.att === b.att) || {}; inner = st.nb._blobs.has(b.att) ? `<div class="nb-audio" data-aud="${b.att}"><div class="nb-ahd"><b>🎙 ${esc(T('Voice recording', 'Ses kaydı'))}</b><em>${esc(N.fmtDur(r.dur))}${r.at ? ' · ' + esc(new Date(r.at).toLocaleString()) : ''}</em></div><audio controls preload="metadata" src="${url(b.att)}"></audio>${timeline(r)}</div>` : `<p class="nb-miss">${esc(T('Recording missing', 'Kayıt yok'))}</p>`; }
    else if (b.t === 'table') inner = tableHtml(b);
    return `<div class="nb-b t-${b.t}" data-id="${b.id}">${hd}<div class="nb-obj">${inner}</div></div>`;
  }
  /** the recording's timeline: one tick per block that was written while recording; a tick plays from that moment */
  function timeline(r) {
    if (!r || !r.dur || !(r.marks || []).length) return '';
    return `<div class="nb-tl" role="group" aria-label="${esc(T('Notes taken during the recording', 'Kayıt sırasında alınan notlar'))}">${r.marks.map((m) => `<button style="left:${Math.min(100, 100 * m.t / r.dur).toFixed(2)}%" data-seek="${r.att}" data-t="${m.t}" data-b="${m.b}" aria-label="${esc(N.fmtDur(m.t))}"></button>`).join('')}</div>`;
  }
  function markChips() {
    const p = cur(); if (!p) return;
    for (const r of p.audio || []) for (const m of r.marks || []) { const el = pageEl.querySelector(`.nb-b[data-id="${m.b}"]`); if (el && !el.querySelector('.nb-seek')) el.insertAdjacentHTML('beforeend', `<button class="nb-seek" data-seek="${r.att}" data-t="${m.t}" aria-label="${esc(T('Play the recording from here', 'Kaydı buradan çal'))}">▶ ${esc(N.fmtDur(m.t))}</button>`); }
  }
  function tableHtml(b) {
    const rows = b.rows && b.rows.length ? b.rows : [['', ''], ['', '']];
    return `<div class="nb-tw"><table><tbody>${rows.map((r, ri) => `<tr>${r.map((c, ci) => `<${ri === 0 ? 'th' : 'td'} contenteditable="true" data-r="${ri}" data-c="${ci}">${c || ''}</${ri === 0 ? 'th' : 'td'}>`).join('')}</tr>`).join('')}</tbody></table></div>`
      + `<div class="nb-tact"><button data-tb="r+">+ ${esc(T('Row', 'Satır'))}</button><button data-tb="c+">+ ${esc(T('Column', 'Sütun'))}</button><button data-tb="r-">− ${esc(T('Row', 'Satır'))}</button><button data-tb="c-">− ${esc(T('Column', 'Sütun'))}</button></div>`;
  }
  function backlinks(pid) { const out = []; for (const q of N.live(st.nb)) { if (q.id === pid) continue; if (q.blocks.some((b) => (b.t === 'page' && b.pid === pid) || (b.x && b.x.includes('#page:' + pid)))) out.push(q); } return out; }

  // ---- the page list (drawer) -------------------------------------------------------------------------------------------
  function paintDrawer() {
    if (!st.nb) return; const gone = st.nb.pages.filter((p) => p.deleted);
    drawer.innerHTML = `<div class="nb-dh"><b>${esc(T('Pages', 'Sayfalar'))}</b><button class="sbtn" data-act="newpage">+ ${esc(T('Page', 'Sayfa'))}</button></div>`
      + `<div class="nb-tree" role="tree">${N.ordered(st.nb).map(({ p, d }) => `<div class="nb-row${p.id === st.pid ? ' on' : ''}" role="treeitem" aria-selected="${p.id === st.pid}" style="--d:${d}"><button class="nb-rt" data-go="${p.id}">${p.pin ? '📌 ' : ''}${esc(p.title || T('Untitled page', 'Adsız sayfa'))}${p.fav ? ' ★' : ''}</button><button class="nb-rm" data-pmenu="${p.id}" aria-label="${esc(T('Page options', 'Sayfa seçenekleri'))}">⋮</button></div>`).join('')}</div>`
      + (gone.length ? `<details class="nb-trash"><summary>${esc(T('Recently deleted', 'Son silinenler'))} · ${gone.length}</summary>${gone.map((p) => `<div class="nb-row"><span class="nb-rt">${esc(p.title || T('Untitled page', 'Adsız sayfa'))}</span><button class="sbtn" data-restore="${p.id}">${esc(T('Restore', 'Geri al'))}</button><button class="sbtn danger" data-purge="${p.id}">✕</button></div>`).join('')}</details>` : '');
  }
  function go(pid) { const p = N.pageById(st.nb, pid); if (!p) return; if (p.deleted) { A.toast(T('This page is in Recently deleted.', 'Bu sayfa Son silinenlerde.')); return; } st.pid = pid; st.lastSnap = 0; render(); body.scrollTop = 0; if (innerWidth < 900) drawer.classList.remove('open'); }
  function addPage(parent, title) {
    snap(true); const p = N.newPage(title || '', null, { parent: parent || null }); const at = parent ? st.nb.pages.indexOf(N.pageById(st.nb, parent)) + 1 : st.nb.pages.length;
    st.nb.pages.splice(at, 0, p); if (parent) { const par = N.pageById(st.nb, parent); if (par) par.blocks.push(N.blk('page', '', { pid: p.id })); }
    st.pid = p.id; markDirty(); render(); setTimeout(focusTitle, 30); return p;
  }
  /** a page goes to Recently deleted with its subpages; restore brings them back with their handwriting */
  function delPage(pid) {
    const ids = new Set([pid]); let grew = true; while (grew) { grew = false; for (const q of st.nb.pages) if (q.parent && ids.has(q.parent) && !ids.has(q.id)) { ids.add(q.id); grew = true; } }
    if (N.live(st.nb).filter((q) => !ids.has(q.id)).length === 0) { A.toast(T('A notebook needs at least one page.', 'Bir not defterinin en az bir sayfası olmalı.')); return; }
    const now = Date.now(); for (const q of st.nb.pages) if (ids.has(q.id) && !q.deleted) q.deleted = now;
    if (ids.has(st.pid)) st.pid = (N.ordered(st.nb)[0] || {}).p.id; markDirty(); render();
    A.toast(T('Moved to Recently deleted. Open the page list to restore it.', 'Son silinenlere taşındı. Geri almak için sayfa listesini aç.'), 3600);
  }
  function restorePage(pid) { const p = N.pageById(st.nb, pid); if (!p) return; const t = p.deleted; for (const q of st.nb.pages) if (q.deleted && q.deleted === t) q.deleted = 0; p.deleted = 0; if (p.parent && (!N.pageById(st.nb, p.parent) || N.pageById(st.nb, p.parent).deleted)) p.parent = null; st.pid = p.id; markDirty(); render(); }
  async function purgePage(pid) {
    if (!(await L.confirmSheet(T('Delete this page forever? This cannot be undone.', 'Bu sayfa kalıcı olarak silinsin mi? Geri alınamaz.'), T('Delete', 'Sil')))) return;
    st.nb.pages = st.nb.pages.filter((q) => q.id !== pid); for (const q of st.nb.pages) if (q.parent === pid) q.parent = null; if (st.nb.stash) delete st.nb.stash[pid];
    for (const id of [...st.nb._blobs.keys()]) if (!N.usedAtts(st.nb).has(id)) { st.nb._blobs.delete(id); delete st.nb.atts[id]; }
    markDirty(); render();
  }
  function dupPage(pid) {
    const p = N.pageById(st.nb, pid); if (!p) return; const c = JSON.parse(JSON.stringify(p)); delete c.hist; c.id = N.uid('p'); c.title = (p.title || T('Untitled page', 'Adsız sayfa')) + ' ' + T('(copy)', '(kopya)'); c.blocks.forEach((b) => { b.id = N.uid('k'); }); c.audio = []; c.blocks = c.blocks.filter((b) => b.t !== 'audio'); if (!c.blocks.length) c.blocks.push(N.blk('p')); c.created = c.updated = Date.now(); c.pin = false;
    st.nb.pages.splice(st.nb.pages.indexOf(p) + 1, 0, c); st.pid = c.id; markDirty(); render();
  }
  function movePage(pid, dir) {
    const p = N.pageById(st.nb, pid); const sib = N.live(st.nb).filter((q) => (q.parent || null) === (p.parent || null)), i = sib.indexOf(p), j = i + dir; if (j < 0 || j >= sib.length) return;
    const a = st.nb.pages.indexOf(p), b = st.nb.pages.indexOf(sib[j]); st.nb.pages.splice(a, 1); st.nb.pages.splice(dir > 0 ? st.nb.pages.indexOf(sib[j]) + 1 : st.nb.pages.indexOf(sib[j]), 0, p); b && 0; markDirty(); render();
  }
  function sheet(title, html, onClick) {
    $('ls-title').textContent = title; $('ls-body').innerHTML = html; $('lib-sheet').classList.remove('hidden');
    $('ls-body').querySelectorAll('[data-nb]').forEach((b) => { b.onclick = () => { if (b.dataset.keep == null) $('lib-sheet').classList.add('hidden'); onClick(b.dataset.nb, b); }; });
  }
  const hideSheet = () => $('lib-sheet').classList.add('hidden');
  const opt = (id, t, sub, extra = '') => `<button class="opt" data-nb="${id}" ${extra}><b>${esc(t)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</button>`;
  function pageMenu(pid) {
    const p = N.pageById(st.nb, pid); if (!p) return;
    sheet(p.title || T('Untitled page', 'Adsız sayfa'),
      opt('ren', T('Rename', 'Yeniden adlandır')) + opt('sub', T('Add a subpage', 'Alt sayfa ekle')) + opt('dup', T('Duplicate', 'Çoğalt')) + opt('up', T('Move up', 'Yukarı taşı')) + opt('down', T('Move down', 'Aşağı taşı'))
      + opt('move', T('Move into another page', 'Başka bir sayfanın altına taşı'), T('Or to the top level.', 'Ya da en üst düzeye.')) + opt('paper', T('Paper', 'Kâğıt'), paperName(p.paper || st.nb.paper)) + opt('hist', T('Page history', 'Sayfa geçmişi'), (p.hist && p.hist.length ? T('{0} earlier versions', '{0} önceki sürüm').replace('{0}', p.hist.length) : T('No earlier versions yet', 'Henüz önceki sürüm yok'))) + opt('exp', T('Export this page', 'Bu sayfayı dışa aktar'), 'PDF · PNG · Markdown · HTML · DOCX · TXT') + opt('del', T('Delete', 'Sil'), T('Moves it to Recently deleted.', 'Son silinenlere taşır.')),
      async (a) => {
        if (a === 'ren') { const v = await L.promptSheet(T('Page title', 'Sayfa başlığı'), p.title, T('Save', 'Kaydet')); if (v != null) { snap(true); p.title = v.slice(0, 140); markDirty(); render(); } }
        else if (a === 'sub') addPage(pid); else if (a === 'dup') dupPage(pid); else if (a === 'up') movePage(pid, -1); else if (a === 'down') movePage(pid, 1); else if (a === 'del') delPage(pid);
        else if (a === 'paper') paperSheet((k) => { p.paper = k; markDirty(); render(); });
        else if (a === 'exp') L.nbhub.exportSheet(st.rec, [pid], st.nb);
        else if (a === 'hist') historySheet(pid);
        else if (a === 'move') {
          const bad = new Set([pid]); let grew = true; while (grew) { grew = false; for (const q of st.nb.pages) if (q.parent && bad.has(q.parent) && !bad.has(q.id)) { bad.add(q.id); grew = true; } }
          const cands = N.ordered(st.nb).filter(({ p: q }) => !bad.has(q.id));
          setTimeout(() => sheet(T('Move into', 'Şunun altına taşı'), opt('__top', T('Top level', 'En üst düzey')) + cands.map(({ p: q, d }) => opt(q.id, ' '.repeat(d) + (q.title || T('Untitled page', 'Adsız sayfa')))).join(''), (to) => { p.parent = to === '__top' ? null : to; markDirty(); render(); }), 0);
        }
      });
  }
  const paperName = (k) => ({ lined: T('Lined', 'Çizgili'), grid: T('Grid', 'Kareli'), dot: T('Dotted', 'Noktalı'), blank: T('Blank', 'Düz') }[k] || k);
  function paperSheet(done) { setTimeout(() => sheet(T('Paper', 'Kâğıt'), N.PAPERS.map((k) => opt(k, paperName(k))).join('') + `<p class="note">${esc(T('The paper shows in the book and the page view, where you write by hand.', 'Kâğıt, elle yazdığın kitap ve sayfa görünümünde görünür.'))}</p>`, done), 0); }

  // ---- editing blocks -------------------------------------------------------------------------------------------------
  const blockOf = (el) => { const d = el && el.closest && el.closest('.nb-b'); if (!d) return null; const p = cur(); const i = p.blocks.findIndex((b) => b.id === d.dataset.id); return i < 0 ? null : { p, i, b: p.blocks[i], el: d }; };
  const xOf = (id) => pageEl.querySelector(`.nb-b[data-id="${id}"] .nb-x`);
  function caretTo(el, atEnd = true) { if (!el) return; el.focus(); const s = getSelection(), r = document.createRange(); r.selectNodeContents(el); r.collapse(!atEnd); s.removeAllRanges(); s.addRange(r); }
  function atStart(el) { const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return false; const r = s.getRangeAt(0), pre = document.createRange(); pre.selectNodeContents(el); pre.setEnd(r.startContainer, r.startOffset); return pre.toString() === '' && !pre.cloneContents().querySelector('img,br'); }
  function readX(b, el) { if (b.t === 'code') return N.escH(el.innerText.replace(/\n$/, '')); return N.sanitize(el.innerHTML); }
  function insertBlock(at, b, focus = true) { const p = cur(); p.blocks.splice(at, 0, b); markDirty(); render(); if (focus && TXT.has(b.t)) caretTo(xOf(b.id), false); return b; }
  function setType(ctx, t) {
    snap(true); const { b } = ctx; if (TXT.has(t)) { if (!TXT.has(b.t)) return; b.t = t; if (t !== 'todo') delete b.ck; if (t === 'code') b.x = N.escH(N.plain(b.x)); markDirty(); render(); caretTo(xOf(b.id)); }
  }
  pageEl.addEventListener('beforeinput', (e) => { if (e.target.closest('.nb-x,th,td,figcaption')) snap(); });
  pageEl.addEventListener('input', (e) => {
    const t = e.target; if (t.id === 'nb-ptitle') { const p = cur(); snap(); p.title = t.value.slice(0, 140); markDirty(); $('nb-ttl').textContent = st.nb.title; clearTimeout(st.dT); st.dT = setTimeout(paintDrawer, 400); return; }
    if (t.dataset.cap) { const c = blockOf(t); if (c) { c.b.cap = t.textContent.slice(0, 300); markDirty(); } return; }
    if (t.closest('th,td')) { const c = blockOf(t), cell = t.closest('th,td'); if (c) { c.b.rows = c.b.rows || [['', ''], ['', '']]; c.b.rows[+cell.dataset.r][+cell.dataset.c] = N.sanitize(cell.innerHTML); markDirty(); } return; }
    const x = t.closest('.nb-x'); if (!x) return; const c = blockOf(x); if (!c) return;
    if (st.recd) mark(c.b.id);
    const txt = x.textContent;
    if (c.b.t === 'p' || c.b.t === 'ul' || c.b.t === 'ol') { // markdown shortcuts at the start of a line
      const m = /^(#{1,3}|[-*]|1[.)]|\[ ?\]|>|```) ?\s/.exec(txt.replace(/ /g, ' ')) || (txt === '```' ? ['```', '```'] : null);
      if (m && x.innerHTML.indexOf('<') < 0 || (m && m[1] === '```')) {
        const k = m[1], t2 = k === '#' ? 'h1' : k === '##' ? 'h2' : k === '###' ? 'h3' : (k === '-' || k === '*') ? 'ul' : /^1/.test(k) ? 'ol' : k[0] === '[' ? 'todo' : k === '>' ? 'quote' : 'code';
        if (t2 !== c.b.t) { snap(true); c.b.t = t2; c.b.x = N.escH(txt.slice(m[0].length)); markDirty(); render(); caretTo(xOf(c.b.id)); return; }
      }
    }
    c.b.x = readX(c.b, x); x.classList.toggle('empty', !txt); markDirty();
    if (txt === '/' && c.b.t === 'p') slashMenu(c, x); else if (pop.dataset.k === 'slash' && !txt.startsWith('/')) hidePop(); else if (pop.dataset.k === 'slash') filterSlash(txt.slice(1));
  });
  pageEl.addEventListener('keydown', (e) => {
    const x = e.target.closest && e.target.closest('.nb-x'); const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); return; }
    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); linkPrompt(); return; }
    if (e.target.id === 'nb-ptitle' && e.key === 'Enter') { e.preventDefault(); const p = cur(); const f = p.blocks.find((b) => TXT.has(b.t)); if (f) caretTo(xOf(f.id), false); else insertBlock(0, N.blk('p')); return; }
    if (!x) return; const c = blockOf(x); if (!c) return;
    if (pop.dataset.k === 'slash' && !pop.classList.contains('hidden')) {
      if (e.key === 'Enter') { e.preventDefault(); const f = pop.querySelector('button:not(.hidden)'); if (f) f.click(); return; }
      if (e.key === 'Escape') { hidePop(); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey && c.b.t !== 'code') { e.preventDefault(); splitBlock(c, x); return; }
    if (e.key === 'Enter' && e.shiftKey && c.b.t !== 'code') { e.preventDefault(); document.execCommand('insertLineBreak'); return; }
    if (e.key === 'Backspace' && atStart(x)) { e.preventDefault(); joinBack(c, x); return; }
    if (e.key === 'Tab' && ['ul', 'ol', 'todo'].includes(c.b.t)) { e.preventDefault(); snap(true); c.b.ind = Math.max(0, Math.min(3, (c.b.ind || 0) + (e.shiftKey ? -1 : 1))); markDirty(); render(); caretTo(xOf(c.b.id)); }
    if (e.key === 'ArrowUp' && atStart(x)) { const prev = prevText(c); if (prev) { e.preventDefault(); caretTo(xOf(prev.id)); } }
  });
  const prevText = (c) => { for (let k = c.i - 1; k >= 0; k--) if (TXT.has(c.p.blocks[k].t)) return c.p.blocks[k]; return null; };
  function splitBlock(c, x) {
    snap(true); const s = getSelection(); let after = '';
    if (s.rangeCount) { const r = s.getRangeAt(0); r.deleteContents(); const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEnd(x, x.childNodes.length); const frag = tail.extractContents(), d = document.createElement('div'); d.appendChild(frag); after = N.sanitize(d.innerHTML); }
    c.b.x = N.sanitize(x.innerHTML);
    if (['ul', 'ol', 'todo', 'quote'].includes(c.b.t) && !N.plain(c.b.x).trim() && !after) { c.b.t = 'p'; delete c.b.ck; c.b.ind = 0; markDirty(); render(); caretTo(xOf(c.b.id)); return; }
    const t = ['ul', 'ol', 'todo'].includes(c.b.t) ? c.b.t : 'p', nb = N.blk(t, after, c.b.ind ? { ind: c.b.ind } : null);
    insertBlock(c.i + 1, nb, false); caretTo(xOf(nb.id), false);
  }
  function joinBack(c, x) {
    if (c.b.t !== 'p') { setType(c, 'p'); c.b.ind = 0; render(); caretTo(xOf(c.b.id), false); return; }
    const prev = c.i > 0 ? c.p.blocks[c.i - 1] : null; if (!prev) return;
    snap(true);
    if (!TXT.has(prev.t)) { if (!N.plain(c.b.x).trim()) { c.p.blocks.splice(c.i, 1); markDirty(); render(); } return; }
    const keep = prev.x || '', mk = 'nb-join-' + Date.now(); prev.x = (prev.t === 'code' ? keep : keep) + `<span id="${mk}"></span>` + (prev.t === 'code' ? N.escH(N.plain(c.b.x)) : (c.b.x || ''));
    c.p.blocks.splice(c.i, 1); const html = prev.x; prev.x = N.sanitize(html); render();
    const el = xOf(prev.id); if (!el) return; el.innerHTML = html; const m = document.getElementById(mk); el.focus(); const r = document.createRange(); r.setStartBefore(m); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); m.remove(); prev.x = readX(prev, el); markDirty();
  }
  function delBlock(c) {
    snap(true); c.p.blocks.splice(c.i, 1); if (!c.p.blocks.length) c.p.blocks.push(N.blk('p'));
    if (c.b.t === 'audio') c.p.audio = (c.p.audio || []).filter((r) => r.att !== c.b.att);
    markDirty(); render(); A.toast(T('Block deleted. Undo brings it back.', 'Blok silindi. Geri al ile geri gelir.'), 2600);
  }
  function moveBlock(c, d) { const j = c.i + d; if (j < 0 || j >= c.p.blocks.length) return; snap(true); const [b] = c.p.blocks.splice(c.i, 1); c.p.blocks.splice(j, 0, b); markDirty(); render(); const el = pageEl.querySelector(`.nb-b[data-id="${b.id}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); }
  function dupBlock(c) { snap(true); const b = JSON.parse(JSON.stringify(c.b)); b.id = N.uid('k'); c.p.blocks.splice(c.i + 1, 0, b); markDirty(); render(); }
  function blockMenu(c) {
    const isT = TXT.has(c.b.t);
    sheet(T('Block', 'Blok'), opt('up', T('Move up', 'Yukarı taşı')) + opt('down', T('Move down', 'Aşağı taşı')) + opt('dup', T('Duplicate', 'Çoğalt')) + (isT ? opt('turn', T('Turn into', 'Dönüştür'), T('Text, heading, list, to-do, quote or code.', 'Metin, başlık, liste, yapılacak, alıntı ya da kod.')) : '') + opt('below', T('Insert a block below', 'Altına blok ekle')) + opt('del', T('Delete', 'Sil')), (a) => {
      if (a === 'up') moveBlock(c, -1); else if (a === 'down') moveBlock(c, 1); else if (a === 'dup') dupBlock(c); else if (a === 'del') delBlock(c);
      else if (a === 'below') { st.lastFocus = c.b.id; setTimeout(() => insertSheet(c.i + 1), 0); }
      else if (a === 'turn') setTimeout(() => sheet(T('Turn into', 'Dönüştür'), KINDS().filter(([k]) => TXT.has(k)).map(([k, n, ic]) => opt(k, ic + '  ' + n)).join(''), (k) => setType(c, k)), 0);
    });
  }

  // ---- inserting ----------------------------------------------------------------------------------------------------------
  function hidePop() { pop.classList.add('hidden'); pop.dataset.k = ''; }
  function slashMenu(c, x) {
    pop.dataset.k = 'slash'; pop.dataset.b = c.b.id; const r = x.getBoundingClientRect();
    pop.innerHTML = KINDS().map(([k, n, ic]) => `<button data-kind="${k}" data-n="${esc(N.fold(n))}"><span class="ic">${ic}</span>${esc(n)}</button>`).join('');
    pop.style.top = Math.min(innerHeight - 260, r.bottom + 6) + 'px'; pop.style.left = Math.max(8, Math.min(innerWidth - 268, r.left)) + 'px'; pop.classList.remove('hidden');
  }
  function filterSlash(q) { const f = N.fold(q); pop.querySelectorAll('button').forEach((b) => b.classList.toggle('hidden', !!f && !b.dataset.n.includes(f))); }
  pop.addEventListener('mousedown', (e) => e.preventDefault());
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-kind]'); if (!b) return; const p = cur(), i = p.blocks.findIndex((x) => x.id === pop.dataset.b); hidePop();
    if (i < 0) return; const blk = p.blocks[i]; blk.x = ''; const k = b.dataset.kind;
    if (TXT.has(k)) { snap(true); blk.t = k; markDirty(); render(); caretTo(xOf(blk.id)); } else { p.blocks.splice(i, 1); insertKind(k, i); }
  });
  /** where a new block goes: under the block the caret is in (or was in last), else at the end of the page */
  function insertAt() { const p = cur(); const id = st.lastFocus; const i = id ? p.blocks.findIndex((b) => b.id === id) : -1; return i < 0 ? p.blocks.length : i + 1; }
  function insertSheet(at) { sheet(T('Insert', 'Ekle'), KINDS().map(([k, n, ic]) => opt(k, ic + '  ' + n)).join(''), (k) => insertKind(k, at == null ? insertAt() : at)); }
  async function insertKind(k, at) {
    if (TXT.has(k)) { snap(true); insertBlock(at, N.blk(k)); return; }
    if (k === 'hr') { snap(true); insertBlock(at, N.blk('hr')); insertBlock(at + 1, N.blk('p')); return; }
    if (k === 'table') { snap(true); insertBlock(at, N.blk('table', '', { rows: [['', '', ''], ['', '', ''], ['', '', '']] })); return; }
    if (k === 'img') return pick('image/*', true, (fs) => addImages(fs, at));
    if (k === 'file') return pick('*/*', true, (fs) => addFiles(fs, at));
    if (k === 'pdf') return pick('application/pdf,image/*', true, (fs) => importPages(fs));
    if (k === 'audio') return startRec(at);
    if (k === 'page') { const p = cur(); const q = N.newPage('', null, { parent: p.id }); st.nb.pages.splice(st.nb.pages.indexOf(p) + 1, 0, q); snap(true); p.blocks.splice(at, 0, N.blk('page', '', { pid: q.id })); st.pid = q.id; markDirty(); render(); setTimeout(focusTitle, 30); return; }
    if (k === 'link') { const u = await L.promptSheet(T('Web address', 'Web adresi'), 'https://', T('Add', 'Ekle')); if (!u) return; const href = /^[a-z]+:/i.test(u) ? u : 'https://' + u; if (!/^(https?:|mailto:)/i.test(href)) { A.toast(T('Only web and e-mail links can be added.', 'Yalnızca web ve e-posta bağlantıları eklenebilir.')); return; } snap(true); insertBlock(at, N.blk('link', N.escH(href.replace(/^https?:\/\//, '').slice(0, 80)), { url: href })); }
  }
  let pickCb = null; const picker = $('nb-file');
  function pick(accept, multi, cb) { picker.accept = accept; picker.multiple = !!multi; pickCb = cb; picker.click(); }
  picker.onchange = () => { const fs = Array.from(picker.files || []); picker.value = ''; const cb = pickCb; pickCb = null; if (fs.length && cb) cb(fs); };
  const MAX_FILE = 25 * 1048576;
  /** a picture is kept at up to 2400 px and about 1.5 MB (a phone photo of 6 MB would make the notebook slow to save) */
  async function shrink(file) {
    let bm; try { bm = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { try { bm = await createImageBitmap(file); } catch (x) { return null; } }
    const w = bm.width, h = bm.height, k = Math.min(1, 2400 / Math.max(w, h));
    if (k === 1 && file.size <= 1.5 * 1048576 && /jpe?g|png|webp/.test(file.type)) { bm.close && bm.close(); return { blob: file, w, h }; }
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height); bm.close && bm.close();
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86)); const out = { blob, w: c.width, h: c.height }; c.width = c.height = 0; return blob ? out : null;
  }
  async function addImages(files, at) {
    snap(true); let n = 0;
    for (const f of files) { const s = await shrink(f); if (!s) { A.toast(T('This picture could not be read: ', 'Bu resim okunamadı: ') + f.name, 3200); continue; } const id = N.attach(st.nb, s.blob, f.name.replace(/\.\w+$/, '') + (s.blob === f ? f.name.match(/\.\w+$/)?.[0] || '' : '.jpg'), { w: s.w, h: s.h }); cur().blocks.splice(at + n, 0, N.blk('img', '', { att: id })); n++; }
    if (n) { markDirty(); render(); }
  }
  async function addFiles(files, at) {
    snap(true); let n = 0;
    for (const f of files) { if (!f.size) { A.toast(T('This file is empty: ', 'Bu dosya boş: ') + f.name, 3200); continue; } if (f.size > MAX_FILE) { A.toast(T('Files up to 25 MB can be attached: ', 'En çok 25 MB dosya eklenebilir: ') + f.name, 3600); continue; }
      let blob; try { blob = new Blob([await f.arrayBuffer()], { type: f.type || '' }); } catch (e) { A.toast(T('The file could not be read: ', 'Dosya okunamadı: ') + f.name, 3200); continue; }
      cur().blocks.splice(at + n, 0, N.blk('file', '', { att: N.attach(st.nb, blob, f.name) })); n++; }
    if (n) { markDirty(); render(); }
  }
  /** a PDF or pictures become pages to write on: each page is the picture, the text you add flows onto the next page */
  async function importPages(files) {
    const LIMIT = 200; let made = 0, first = null; A.toast(T('Preparing the pages…', 'Sayfalar hazırlanıyor…'), 1800);
    for (const f of files) {
      try {
        if (/pdf/.test(f.type) || /\.pdf$/i.test(f.name)) {
          const src = await L.openBook(f, f.name); if (src.locked) { A.toast(T('Password-protected PDFs cannot be added as pages.', 'Parolalı PDF\'ler sayfa olarak eklenemez.'), 3600); if (src.close) src.close(); continue; }
          const n = Math.min(src.count, LIMIT - made); if (src.count > n) A.toast(T('Only the first {0} pages were added.', 'Yalnızca ilk {0} sayfa eklendi.').replace('{0}', n), 4200);
          for (let i = 0; i < n; i++) {
            const c = await src.render(i, 1700), blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85)); const w = c.width, h = c.height; c.width = c.height = 0; if (!blob) continue;
            const p = N.newPage(f.name.replace(/\.pdf$/i, '') + ' · ' + (i + 1), null, { paper: 'blank', bg: N.attach(st.nb, blob, 'page-' + (i + 1) + '.jpg', { w, h }) }); st.nb.pages.push(p); first = first || p; made++;
            if (i % 5 === 4) { A.toast(T('Adding pages… {0}', 'Sayfalar ekleniyor… {0}').replace('{0}', i + 1), 1200); await new Promise((r) => setTimeout(r, 0)); }
          }
          if (src.close) src.close();
        } else { const s = await shrink(f); if (!s) throw new Error(f.name); const p = N.newPage(f.name.replace(/\.\w+$/, ''), null, { paper: 'blank', bg: N.attach(st.nb, s.blob, f.name, { w: s.w, h: s.h }) }); st.nb.pages.push(p); first = first || p; made++; }
      } catch (e) { console.error(e); A.toast(T('Could not add this file as pages: ', 'Bu dosya sayfa olarak eklenemedi: ') + f.name, 4200); }
      if (made >= LIMIT) break;
    }
    if (first) { st.pid = first.id; markDirty(); render(); A.toast(T('{0} pages added. Open the book to write on them.', '{0} sayfa eklendi. Üzerine yazmak için kitabı aç.').replace('{0}', made), 3600); }
  }

  // ---- links --------------------------------------------------------------------------------------------------------------
  let savedRange = null;
  const keepRange = () => { const s = getSelection(); savedRange = s.rangeCount && pageEl.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null; };
  const putRange = () => { if (!savedRange) return false; const s = getSelection(); s.removeAllRanges(); s.addRange(savedRange); const x = savedRange.startContainer.parentElement && savedRange.startContainer.parentElement.closest('.nb-x'); if (x) x.focus(); return !!x; };
  async function linkPrompt() {
    keepRange(); if (!savedRange) { A.toast(T('Put the cursor in the text first.', 'Önce imleci metne koy.')); return; }
    const u = await L.promptSheet(T('Link address', 'Bağlantı adresi'), 'https://', T('Add', 'Ekle')); if (!u) return; const href = /^[a-z]+:/i.test(u) ? u : 'https://' + u; if (!/^(https?:|mailto:)/i.test(href)) return;
    if (!putRange()) return; snap(true); const s = getSelection(); if (s.isCollapsed) document.execCommand('insertHTML', false, `<a href="${N.escH(href)}">${N.escH(href.replace(/^https?:\/\//, ''))}</a>&nbsp;`); else document.execCommand('createLink', false, href); syncFocused();
  }
  function pageLinkPrompt() {
    keepRange(); if (!savedRange) { A.toast(T('Put the cursor in the text first.', 'Önce imleci metne koy.')); return; }
    const cands = N.ordered(st.nb).filter(({ p }) => p.id !== st.pid);
    sheet(T('Link to a page', 'Bir sayfaya bağla'), opt('__new', '+ ' + T('A new page', 'Yeni bir sayfa')) + cands.map(({ p, d }) => opt(p.id, ' '.repeat(d) + (p.title || T('Untitled page', 'Adsız sayfa')))).join(''), async (id) => {
      let q; if (id === '__new') { const t = await L.promptSheet(T('Page title', 'Sayfa başlığı'), '', T('Create', 'Oluştur')); if (!t) return; q = N.newPage(t); st.nb.pages.push(q); } else q = N.pageById(st.nb, id);
      if (!q || !putRange()) return; snap(true); const s = getSelection();
      if (s.isCollapsed) document.execCommand('insertHTML', false, `<a href="#page:${q.id}">${N.escH(q.title || T('Untitled page', 'Adsız sayfa'))}</a>&nbsp;`); else document.execCommand('createLink', false, '#page:' + q.id);
      syncFocused(); paintDrawer();
    });
  }
  function syncFocused() { const x = document.activeElement && document.activeElement.closest && document.activeElement.closest('.nb-x'); const c = x && blockOf(x); if (c) { c.b.x = readX(c.b, x); markDirty(); } }
  /** a link from a reading clip: the book opens at its page (the notebook is saved and closed first) */
  async function openBookAt(id, page) {
    const rec = await A.db.get(id).catch(() => null); if (!rec || rec.deleted) { A.toast(T('That book is no longer in your library.', 'O kitap artık kitaplığında değil.'), 3600); return; }
    if (!(await close())) return; rec.last = Math.max(0, Math.min(page, (rec.count || 1) - 1)); await A.db.put(rec).catch(() => {}); A.openFromLibrary(id);
  }
  function linkTap(a) {
    const h = a.getAttribute('href') || '';
    const bk = /^#book:([\w-]+):(\d+)$/.exec(h);
    sheet(a.textContent.slice(0, 40), opt('open', bk ? T('Open the book at page {0}', 'Kitabı {0}. sayfada aç').replace('{0}', +bk[2] + 1) : h.startsWith('#page:') ? T('Open the page', 'Sayfayı aç') : T('Open the link', 'Bağlantıyı aç'), h.startsWith('#page:') || bk ? '' : h) + opt('unlink', T('Remove the link', 'Bağlantıyı kaldır')), (k) => {
      if (k === 'open') { if (bk) openBookAt(bk[1], +bk[2]); else if (h.startsWith('#page:')) go(h.slice(6)); else L.native.openUrl(h); }
      else { const x = a.closest('.nb-x'); snap(true); a.replaceWith(document.createTextNode(a.textContent)); const c = blockOf(x); if (c) { c.b.x = readX(c.b, x); markDirty(); } }
    });
  }

  // ---- clicks -------------------------------------------------------------------------------------------------------------
  pageEl.addEventListener('focusin', (e) => { const c = blockOf(e.target); if (c) st.lastFocus = c.b.id; });
  // 2.4: drag a block by its ⋮⋮ handle to reorder it. A tap still opens the block menu, which keeps Move up / Move down for TalkBack.
  (() => {
    let d = null;
    const blocks = () => Array.from(pageEl.querySelectorAll('.nb-b[data-id]')).filter((x) => x.parentElement && !x.parentElement.closest('.nb-b'));
    const clear = () => { for (const x of pageEl.querySelectorAll('.nb-drop-before, .nb-drop-after')) x.classList.remove('nb-drop-before', 'nb-drop-after'); };
    pageEl.addEventListener('pointerdown', (e) => {
      const h = e.target.closest('.nb-h'); if (!h || e.button > 0) return; const c = blockOf(h); if (!c) return;
      d = { id: c.b.id, y0: e.clientY, s0: body.scrollTop, on: false, el: c.el, h, pid: e.pointerId, to: null };
    });
    pageEl.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.pid) return;
      if (!d.on) { if (Math.abs(e.clientY - d.y0) < 8) return; d.on = true; try { d.h.setPointerCapture(d.pid); } catch (_) { /* fine without */ } d.el.classList.add('nb-drag'); }
      e.preventDefault();
      const br = body.getBoundingClientRect(); if (e.clientY < br.top + 48) body.scrollTop -= 12; else if (e.clientY > br.bottom - 48) body.scrollTop += 12;
      d.el.style.transform = `translateY(${e.clientY - d.y0 + body.scrollTop - d.s0}px)`;
      const others = blocks().filter((x) => x !== d.el); let to = 0;
      for (const x of others) { const r = x.getBoundingClientRect(); if (e.clientY > r.top + r.height / 2) to++; }
      d.to = to; clear(); if (to < others.length) others[to].classList.add('nb-drop-before'); else if (others.length) others[others.length - 1].classList.add('nb-drop-after');
    });
    const end = (e) => {
      if (!d || (e && e.pointerId !== d.pid)) return; const x = d; d = null; if (!x.on) return;
      clear(); x.el.classList.remove('nb-drag'); x.el.style.transform = '';
      const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; pageEl.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => pageEl.removeEventListener('click', stop, { capture: true }), 80);
      const c = blockOf(x.el); if (!c || x.to == null || x.to === c.i || e.type === 'pointercancel') return;
      snap(true); const [b] = c.p.blocks.splice(c.i, 1); c.p.blocks.splice(x.to, 0, b); markDirty(); render();
      const el = pageEl.querySelector(`.nb-b[data-id="${b.id}"]`); if (el) el.scrollIntoView({ block: 'nearest' });
    };
    pageEl.addEventListener('pointerup', end); pageEl.addEventListener('pointercancel', end);
  })();
  pageEl.addEventListener('click', async (e) => {
    const t = e.target;
    const a = t.closest('.nb-x a, th a, td a'); if (a) { e.preventDefault(); linkTap(a); return; }
    const g = t.closest('[data-go]'); if (g) return go(g.dataset.go);
    const ci = t.closest('[data-ci]'); if (ci) { const c = blockOf(ci); if (!c) return; snap(true); const I = N.CALLOUT_ICONS; c.b.ic = I[(I.indexOf(N.calloutIcon(c.b)) + 1) % I.length]; markDirty(); render(); return; }
    const ck = t.closest('[data-ck]'); if (ck) { const c = blockOf(ck); snap(true); c.b.ck = !c.b.ck; markDirty(); render(); return; }
    const m = t.closest('[data-menu]'); if (m) { const c = blockOf(m); if (c) blockMenu(c); return; }
    const sk = t.closest('[data-seek]'); if (sk) { const au = pageEl.querySelector(`.nb-audio[data-aud="${sk.dataset.seek}"] audio`); if (au) { au.currentTime = +sk.dataset.t; au.play().catch(() => {}); au.closest('.nb-b').scrollIntoView({ block: 'nearest' }); } if (sk.dataset.b) { const el = pageEl.querySelector(`.nb-b[data-id="${sk.dataset.b}"]`); if (el) { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); } } return; }
    const f = t.closest('[data-file]'); if (f) { const c = blockOf(f); const at = st.nb.atts[c.b.att] || {}, b = st.nb._blobs.get(c.b.att); if (b) L.native.sendFile(b, at.name || 'file', at.mime || 'application/octet-stream', L.native.android ? 'open' : 'download').catch(() => A.toast(T('No app can open this file.', 'Bu dosyayı açabilecek uygulama yok.'))); return; }
    const u = t.closest('[data-url]'); if (u) { L.native.openUrl(u.dataset.url); return; }
    const tb = t.closest('[data-tb]'); if (tb) { const c = blockOf(tb); snap(true); const rows = c.b.rows, op = tb.dataset.tb; if (op === 'r+') rows.push(rows[0].map(() => '')); else if (op === 'c+') rows.forEach((r) => r.push('')); else if (op === 'r-' && rows.length > 1) rows.pop(); else if (op === 'c-' && rows[0].length > 1) rows.forEach((r) => r.pop()); markDirty(); render(); return; }
    const tg = t.closest('[data-tag]'); if (tg) { const tag = tg.dataset.tag; sheet('#' + tag, opt('find', T('Pages with this tag', 'Bu etiketli sayfalar')) + opt('rm', T('Remove from this page', 'Bu sayfadan kaldır')), (k) => { if (k === 'rm') { snap(true); cur().tags = cur().tags.filter((x) => x !== tag); markDirty(); render(); } else close().then((ok) => { if (ok && L.nbhub) L.nbhub.openTag(tag); }); }); return; }
    const act = t.closest('[data-act]'); if (!act) return; const p = cur(), k = act.dataset.act;
    if (k === 'add') insertSheet(p.blocks.length);
    else if (k === 'tag') { const v = await L.promptSheet(T('New tag', 'Yeni etiket'), '', T('Add', 'Ekle')); if (v) { const tag = v.replace(/^#/, '').trim().slice(0, 32); if (tag && !p.tags.includes(tag)) { snap(true); p.tags.push(tag); markDirty(); render(); } } }
    else if (k === 'pin' || k === 'fav') { p[k] = !p[k]; markDirty(); render(); }
    else if (k === 'book') openAs(st.nb.view === 'classic' && A.store.get('nbInk', 'book') === 'viewer' ? 'viewer' : 'book');
  });
  pageEl.addEventListener('paste', (e) => {
    const x = e.target.closest && e.target.closest('.nb-x,th,td,figcaption'); if (!x) return;
    const files = Array.from(e.clipboardData && e.clipboardData.files || []).filter((f) => /^image\//.test(f.type));
    if (files.length && x.classList.contains('nb-x')) { e.preventDefault(); const c = blockOf(x); addImages(files, c ? c.i + 1 : insertAt()); return; }
    const html = e.clipboardData && e.clipboardData.getData('text/html'), text = e.clipboardData && e.clipboardData.getData('text/plain');
    e.preventDefault(); snap(true);
    if (x.dataset.code || x.dataset.cap) document.execCommand('insertText', false, text || '');
    else if (html) document.execCommand('insertHTML', false, N.sanitize(html)); else document.execCommand('insertText', false, text || '');
  });
  function focusTitle() { const t = $('nb-ptitle'); if (t) { t.focus(); t.select(); } }

  // ---- top bar, toolbar, drawer -----------------------------------------------------------------------------------------
  $('nb-back').onclick = () => close();
  $('nb-pages').onclick = () => { const o = !drawer.classList.contains('open'); drawer.classList.toggle('open', o); if (innerWidth >= 900) A.store.set('nbDrawer', o); };
  $('nb-undo').onclick = undo; $('nb-redo').onclick = redo;
  $('nb-book').onclick = () => openAs('book');
  $('nb-more').onclick = () => {
    const nb = st.nb; if (!nb) return;
    sheet(nb.title, opt('book', T('Open as a 3D book', '3B kitap olarak aç'), T('Turn the pages and write by hand.', 'Sayfaları çevir ve elle yaz.')) + opt('viewer', T('Open in the page view', 'Sayfa görünümünde aç'), T('Lighter: pages scroll, same pens and marks.', 'Daha hafif: sayfalar kayar, aynı kalemler ve işaretler.')) + opt('pdf', T('PDF or pictures as pages', 'Sayfa olarak PDF veya resim'), T('Write on a worksheet, slides or a photo.', 'Bir çalışma kâğıdına, slayta ya da fotoğrafa yaz.'))
      + opt('set', T('Notebook settings', 'Not defteri ayarları'), T('Name, colour, paper and the view it opens in.', 'Ad, renk, kâğıt ve açılış görünümü.')) + opt('exp', T('Save & export', 'Kaydet ve dışa aktar'), 'PDF · PNG · JPG · Markdown · TXT · Pagae') + opt('find', T('Search notes', 'Notlarda ara')) + opt('ai', T('Efai: study this page', 'Efai: bu sayfayı çalış'), T('Summary, questions, flashcards… you see it before anything is added.', 'Özet, sorular, kartlar… eklemeden önce görürsün.')), (a) => {
      if (a === 'ai') { if (L.nbai) setTimeout(() => L.nbai.open(''), 0); return; }
      if (a === 'book' || a === 'viewer') openAs(a); else if (a === 'pdf') pick('application/pdf,image/*', true, importPages); else if (a === 'set') setTimeout(settings, 0);
      else if (a === 'exp') flush().then(() => L.nbhub.exportSheet(st.rec, null, st.nb)); else if (a === 'find') close().then((ok) => { if (ok && L.nbhub) L.nbhub.openSearch(); });
    });
  };
  function settings() {
    const nb = st.nb, s = { title: nb.title, color: nb.color, paper: nb.paper, view: nb.view, font: nb.font || 'sans' };
    const draw = () => {
      $('ls-title').textContent = T('Notebook settings', 'Not defteri ayarları');
      $('ls-body').innerHTML = `<label class="nb-lbl">${esc(T('Name', 'Ad'))}<input id="nbs-t" class="pt-in" maxlength="80" value="${esc(s.title)}"></label>`
        + `<div class="nb-lbl">${esc(T('Cover colour', 'Kapak rengi'))}<div class="nb-colors">${N.COLORS.map((c) => `<button data-c="${c}" class="${c === s.color ? 'on' : ''}" style="background:${c}" aria-label="${c}" aria-pressed="${c === s.color}"></button>`).join('')}</div></div>`
        + `<div class="nb-lbl">${esc(T('Paper for new pages', 'Yeni sayfaların kâğıdı'))}<div class="seg">${N.PAPERS.map((k) => `<button data-p="${k}" class="${k === s.paper ? 'on' : ''}">${esc(paperName(k))}</button>`).join('')}</div></div>`
        + `<div class="nb-lbl">${esc(T('Typeface', 'Yazı tipi'))}<div class="seg">${[['sans', T('Sans', 'Tırnaksız')], ['serif', T('Serif', 'Tırnaklı')], ['mono', T('Typewriter', 'Daktilo')]].map(([k, n]) => `<button data-fo="${k}" class="${k === s.font ? 'on' : ''}">${esc(n)}</button>`).join('')}</div></div>`
        + `<div class="nb-lbl">${esc(T('Opens in', 'Açılış görünümü'))}<div class="seg two">${[['classic', T('Classic', 'Klasik')], ['3d', T('3D book', '3B kitap')]].map(([k, n]) => `<button data-v="${k}" class="${k === s.view ? 'on' : ''}">${esc(n)}</button>`).join('')}</div><span class="note">${esc(T('You can switch any time; Back from the book always returns to the classic editor. On slower phones the book uses the light graphics setting.', 'İstediğin zaman değiştirebilirsin; kitaptan Geri her zaman klasik düzenleyiciye döner. Yavaş telefonlarda kitap hafif grafik ayarını kullanır.'))}</span></div>`
        + `<div class="nt-actions"><button class="btn ghost" id="nbs-no" style="margin-top:0">${esc(T('Cancel', 'Vazgeç'))}</button><button class="btn primary" id="nbs-ok" style="margin-top:0">${esc(T('Save', 'Kaydet'))}</button></div>`;
      const q = (sel) => $('ls-body').querySelectorAll(sel);
      $('nbs-t').oninput = (e) => { s.title = e.target.value; };
      q('[data-c]').forEach((b) => { b.onclick = () => { s.color = b.dataset.c; draw(); }; }); q('[data-p]').forEach((b) => { b.onclick = () => { s.paper = b.dataset.p; draw(); }; }); q('[data-v]').forEach((b) => { b.onclick = () => { s.view = b.dataset.v; draw(); }; }); q('[data-fo]').forEach((b) => { b.onclick = () => { s.font = b.dataset.fo; draw(); }; });
      $('nbs-no').onclick = hideSheet; $('nbs-ok').onclick = () => { hideSheet(); nb.title = s.title.trim().slice(0, 80) || nb.title; nb.color = s.color; nb.paper = s.paper; nb.view = s.view; nb.font = s.font; markDirty(); render(); };
    };
    draw(); $('lib-sheet').classList.remove('hidden');
  }
  drawer.addEventListener('click', (e) => {
    const t = e.target; const g = t.closest('[data-go]'); if (g) return go(g.dataset.go);
    const m = t.closest('[data-pmenu]'); if (m) return pageMenu(m.dataset.pmenu);
    const r = t.closest('[data-restore]'); if (r) return restorePage(r.dataset.restore);
    const pg = t.closest('[data-purge]'); if (pg) return purgePage(pg.dataset.purge);
    if (t.closest('[data-act="newpage"]')) addPage(null);
  });
  // the format bar: it keeps the selection (mousedown does not take the focus away from the text)
  $('nb-tb').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  $('nb-tb').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) fmt(b.dataset.f, b); });
  function fmt(f, b) {
    const x = document.activeElement && document.activeElement.closest && document.activeElement.closest('.nb-x'), c = x && blockOf(x);
    if (['bold', 'italic', 'underline', 'strikeThrough'].includes(f)) { if (!x) { A.toast(T('Select some text first.', 'Önce biraz metin seç.')); return; } snap(true); document.execCommand(f); syncFocused(); }
    else if (f === 'mark') { if (!x) return; snap(true); const s = getSelection(); if (!s.isCollapsed) { const r = s.getRangeAt(0), m = document.createElement('mark'); try { r.surroundContents(m); } catch (err) { document.execCommand('hiliteColor', false, '#fde047'); } syncFocused(); } }
    else if (f === 'link') linkPrompt(); else if (f === 'plink') pageLinkPrompt();
    else if (['h1', 'h2', 'ul', 'todo', 'p'].includes(f)) { if (c) setType(c, c.b.t === f ? 'p' : f); else insertKind(f, insertAt()); }
    else if (f === 'img') insertKind('img', insertAt()); else if (f === 'rec') (st.recd ? stopRec() : startRec(insertAt())); else if (f === 'ins') insertSheet();
    else if (f === 'color') colorPop(b); else if (/^tc[0-6]$/.test(f)) { if (x) color(+f.slice(2)); hideBub(true); }
  }
  /** text colour on the selection (span.tc1..tc6, 0 removes it) */
  function color(n) {
    const s = getSelection(); if (!s.rangeCount || s.isCollapsed) { A.toast(T('Select some text first.', 'Önce biraz metin seç.')); return; }
    const r = s.getRangeAt(0), x = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer.closest('.nb-x') : r.commonAncestorContainer.parentElement.closest('.nb-x'); if (!x) return;
    snap(true);
    // inside an existing coloured span: split it into before / selection / after so the selection can change on its own
    const an = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement, outer = an.closest('span[class^="tc"]');
    if (outer && x.contains(outer)) {
      const pre = document.createRange(), post = document.createRange(); pre.setStart(outer, 0); pre.setEnd(r.startContainer, r.startOffset); post.setStart(r.endContainer, r.endOffset); post.setEnd(outer, outer.childNodes.length);
      const wrap = (f, cls) => { if (!f.textContent) return null; const e = document.createElement('span'); e.className = cls; e.appendChild(f); return e; };
      const a = wrap(pre.cloneContents(), outer.className), z = wrap(post.cloneContents(), outer.className), mid = r.cloneContents(); mid.querySelectorAll('span[class^="tc"]').forEach((sp) => sp.replaceWith(...sp.childNodes));
      const m = n ? wrap(mid, 'tc' + n) : mid, last = n ? m : mid.lastChild, nodes = [a, m, z].filter(Boolean);
      outer.replaceWith(...nodes); s.removeAllRanges(); const nr = document.createRange(); if (n && m) nr.selectNodeContents(m); else if (last) nr.setStartAfter(last); s.addRange(nr);
      const cc = blockOf(x); if (cc) { cc.b.x = readX(cc.b, x); markDirty(); } return;
    }
    const frag = r.extractContents(); frag.querySelectorAll('span[class^="tc"]').forEach((sp) => sp.replaceWith(...sp.childNodes));
    if (n) { const sp = document.createElement('span'); sp.className = 'tc' + n; sp.appendChild(frag); r.insertNode(sp); s.removeAllRanges(); const nr = document.createRange(); nr.selectNodeContents(sp); s.addRange(nr); }
    else { const last = frag.lastChild; r.insertNode(frag); if (last) { s.removeAllRanges(); const nr = document.createRange(); nr.setStartAfter(last); s.addRange(nr); } }
    const c = blockOf(x); if (c) { c.b.x = readX(c.b, x); markDirty(); }
  }
  function colorPop(btn) {
    const host = $('nb-bub'); if (!host) return; host.querySelector('.nb-cols').classList.toggle('hidden');
  }
  // ---- the selection bubble: the main formats right next to the selected text (the bar at the bottom stays for everything else)
  const bub = document.createElement('div'); bub.id = 'nb-bub'; bub.className = 'nb-bub hidden'; bub.setAttribute('role', 'toolbar'); bub.setAttribute('aria-label', 'Selection');
  bub.innerHTML = `<div class="nb-bubr"><button data-f="bold" aria-label="Bold"><b>B</b></button><button data-f="italic" aria-label="Italic"><i>I</i></button><button data-f="underline" aria-label="Underline"><u>U</u></button><button data-f="strikeThrough" aria-label="Strikethrough"><s>S</s></button><button data-f="mark" aria-label="Highlight"><mark>H</mark></button><button data-f="color" aria-label="Text colour" class="nb-ca">A</button><button data-f="link" aria-label="Link">🔗</button><button data-f="plink" aria-label="Link to a page">↪</button><button data-f="aiq" aria-label="Efai">✦</button></div>`
    + `<div class="nb-cols hidden">${['', ...N.TEXT_COLORS].map((c, i) => `<button data-f="tc${i}" aria-label="${i ? c : 'Default'}" style="${i ? 'background:' + c : ''}">${i ? '' : '⦸'}</button>`).join('')}</div>`;
  scr.appendChild(bub);
  bub.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  bub.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  bub.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const f = b.dataset.f; if (f === 'aiq') { const t = String(getSelection()).trim(); hideBub(true); if (L.nbai) L.nbai.open(t); return; } fmt(f, b); if (f !== 'color') placeBub(); });
  function hideBub(all) { bub.classList.add('hidden'); if (all) bub.querySelector('.nb-cols').classList.add('hidden'); }
  function placeBub() {
    const s = getSelection(); if (!isOpen() || !s.rangeCount || s.isCollapsed) { hideBub(true); return; }
    const r = s.getRangeAt(0), host = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement;
    if (!host || !host.closest || !host.closest('#nb-page .nb-x') || host.closest('[data-code]')) { hideBub(true); return; }
    const rc = r.getBoundingClientRect(); if (!rc.width && !rc.height) { hideBub(true); return; }
    bub.classList.remove('hidden'); const w = bub.offsetWidth, h = bub.offsetHeight, top = rc.top - h - 10 > 56 ? rc.top - h - 10 : rc.bottom + 10;
    bub.style.left = Math.max(6, Math.min(innerWidth - w - 6, rc.left + rc.width / 2 - w / 2)) + 'px'; bub.style.top = Math.max(6, Math.min(innerHeight - h - 6, top)) + 'px';
  }
  let bubT = 0; document.addEventListener('selectionchange', () => { if (!isOpen()) return; clearTimeout(bubT); bubT = setTimeout(placeBub, 120); });
  pageEl.addEventListener('scroll', () => hideBub(true), { passive: true }); body && body.addEventListener && body.addEventListener('scroll', () => { if (!bub.classList.contains('hidden')) placeBub(); }, { passive: true });

  // ---- voice recording -------------------------------------------------------------------------------------------------
  /** records from the microphone while you write; every block you type into gets the moment it was written (marks), so the
   *  recording can be played from any line. Nothing is uploaded and nothing is transcribed. */
  async function startRec(at) {
    if (st.recd) return; if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { A.toast(T('Voice recording is not supported on this device.', 'Bu cihazda ses kaydı desteklenmiyor.'), 3600); return; }
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { A.toast(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? T('Pagae may not use the microphone. Allow it in the phone\'s settings: Apps > Pagae > Permissions > Microphone.', 'Pagae mikrofonu kullanamıyor. Telefon ayarlarından izin ver: Uygulamalar > Pagae > İzinler > Mikrofon.') : T('The microphone could not be started.', 'Mikrofon başlatılamadı.'), 6000); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
    let mr; try { mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 }); } catch (e) { stream.getTracks().forEach((t) => t.stop()); A.toast(T('The microphone could not be started.', 'Mikrofon başlatılamadı.')); return; }
    const r = { mr, stream, chunks: [], at, pid: st.pid, marks: [], seen: new Set(), acc: 0, t0: performance.now(), paused: false, timer: 0 };
    mr.ondataavailable = (e) => { if (e.data && e.data.size) r.chunks.push(e.data); };
    mr.start(1000); st.recd = r; recBar(); r.timer = setInterval(recBar, 500); $('nb-tb').querySelector('[data-f="rec"]').classList.add('on');
  }
  const elapsed = (r) => (r.acc + (r.paused ? 0 : performance.now() - r.t0)) / 1000;
  function mark(bid) { const r = st.recd; if (!r || r.paused || r.pid !== st.pid || r.seen.has(bid)) return; r.seen.add(bid); r.marks.push({ b: bid, t: Math.round(elapsed(r) * 10) / 10 }); }
  function recBar() {
    const r = st.recd, bar = $('nb-rec'); if (!r) { bar.classList.add('hidden'); return; } bar.classList.remove('hidden');
    bar.innerHTML = `<span class="dot${r.paused ? ' p' : ''}"></span><b>${esc(N.fmtDur(elapsed(r)))}</b><span class="nb-rnote">${esc(r.paused ? T('Paused', 'Duraklatıldı') : T('Recording - what you type is linked to this moment', 'Kaydediliyor - yazdıkların bu ana bağlanır'))}</span><button class="sbtn" data-r="pause">${esc(r.paused ? T('Resume', 'Sürdür') : T('Pause', 'Duraklat'))}</button><button class="sbtn danger" data-r="stop">${esc(T('Stop', 'Durdur'))}</button>`;
  }
  $('nb-rec').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b || !st.recd) return; const r = st.recd;
    if (b.dataset.r === 'stop') stopRec(); else if (r.paused) { r.mr.resume(); r.t0 = performance.now(); r.paused = false; recBar(); } else { r.mr.pause(); r.acc += performance.now() - r.t0; r.paused = true; recBar(); } });
  /** stops the recording and puts it on the page it started on, with its marks */
  async function stopRec() {
    const r = st.recd; if (!r) return; st.recd = null; clearInterval(r.timer); const dur = elapsed(r);
    await new Promise((res) => { r.mr.onstop = res; try { r.mr.stop(); } catch (e) { res(); } }); r.stream.getTracks().forEach((t) => t.stop());
    recBar(); const btn = $('nb-tb').querySelector('[data-f="rec"]'); if (btn) btn.classList.remove('on');
    const blob = new Blob(r.chunks, { type: (r.mr.mimeType || 'audio/webm').split(';')[0] }); if (!blob.size || !st.nb) { A.toast(T('Nothing was recorded.', 'Hiçbir şey kaydedilmedi.')); return; }
    const p = N.pageById(st.nb, r.pid) || cur(), ext = /mp4/.test(blob.type) ? '.m4a' : /ogg/.test(blob.type) ? '.ogg' : '.webm';
    const att = N.attach(st.nb, blob, T('Recording', 'Kayıt') + ' ' + new Date().toLocaleString().replace(/[/:]/g, '-') + ext);
    p.audio = p.audio || []; p.audio.push({ id: N.uid('r'), att, dur: Math.round(dur * 10) / 10, at: Date.now(), marks: r.marks });
    const at = Math.min(r.at == null ? p.blocks.length : r.at, p.blocks.length); if (st.pid === p.id) snap(true); p.blocks.splice(at, 0, N.blk('audio', '', { att }));
    markDirty(); if (st.pid === p.id) render(); A.toast(T('Recording saved on the page.', 'Kayıt sayfaya eklendi.'), 2200);
  }

  // ---- back button ------------------------------------------------------------------------------------------------------
  const ob = window.__lumenBack; window.__lumenBack = () => {
    if (isOpen() && !pop.classList.contains('hidden')) { hidePop(); return true; }
    if (ob && ob()) return true;
    if (isOpen()) { if (innerWidth < 900 && drawer.classList.contains('open')) { drawer.classList.remove('open'); return true; } close(); return true; }
    return false;
  };
  document.addEventListener('keydown', (e) => { if (!isOpen() || e.target.closest && e.target.closest('input,textarea,[contenteditable]')) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } });
  document.addEventListener('mousedown', (e) => { if (!pop.classList.contains('hidden') && !pop.contains(e.target)) hidePop(); });

  /** blocks from outside (Efai's note assistant): below the focused block, or as a new page; one undo step */
  function insertBlocks(blocks, o = {}) {
    if (!st.nb || !blocks || !blocks.length) return false;
    if (o.asPage) { const p = addPage(null, o.title || T('Efai notes', 'Efai notları')); p.blocks = blocks; markDirty(); render(); return true; }
    snap(true); const p = cur(), at = insertAt(); p.blocks.splice(at, 0, ...blocks); markDirty(); render(); return true;
  }
  L.nbedit = { insertBlocks, cur: () => (st.nb ? cur() : null), open, close, createNew, openAs, save, flush, get state() { return st; }, get isOpen() { return isOpen(); }, render, go, addPage, delPage, restorePage, undo, redo, importPages, addImages, addFiles, insertKind, startRec, stopRec };
})();
