/* Lumen 0.6 - library management: favourites, collections, sorting, search, file info, rename, share, multi-select,
 * a recoverable trash and the password prompt for protected PDFs. Replaces the plain shelf of app.js (hooks.shelf). */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), esc = A.esc;
  const show = (id) => $(id).classList.remove('hidden'), hide = (id) => $(id).classList.add('hidden');
  const DAY = 864e5, TRASH_DAYS = 30;
  const S = { q: '', sort: A.store.get('libSort', 'opened'), view: 'all', sel: new Set(), selecting: false, books: [] };
  const colls = () => A.store.get('collections', []);
  const setColls = (c) => A.store.set('collections', c);
  const fmtSize = (n) => (!n ? (L.i18n ? L.i18n.t('Unknown', 'Bilinmiyor') : 'Unknown') : n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB');
  const fmtDate = (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '-');

  // ---- confirm / password sheets (the Android WebView does not show JS confirm() dialogs) ------------
  L.confirmSheet = (msg, ok = 'OK') => new Promise((res) => {
    const prev = $('ls-body').innerHTML, t = $('ls-title').textContent; $('ls-title').textContent = 'Please confirm';
    $('ls-body').innerHTML = `<p style="margin:10px 2px 16px;font-size:16px;line-height:1.45">${esc(msg)}</p><div class="nt-actions"><button class="btn ghost" id="cf-no" style="margin-top:0">Cancel</button><button class="btn primary" id="cf-yes" style="margin-top:0">${esc(ok)}</button></div>`;
    show('lib-sheet'); const done = (v) => { S.cancelConfirm = null; hide('lib-sheet'); $('ls-title').textContent = t; $('ls-body').innerHTML = prev; res(v); };
    $('cf-yes').onclick = () => done(true); $('cf-no').onclick = () => done(false); S.cancelConfirm = () => done(false);
  });
  L.promptSheet = (title, value = '', ok = 'OK', max = 60) => new Promise((res) => {
    const prev = $('ls-body').innerHTML, t = $('ls-title').textContent; $('ls-title').textContent = title;
    $('ls-body').innerHTML = `${max > 400 ? `<textarea id="pr-in" class="pt-in" rows="4" maxlength="${max}" style="margin:8px 0 14px;height:auto;resize:vertical">${esc(value)}</textarea>` : `<input id="pr-in" class="pt-in" type="text" maxlength="${max}" autocomplete="off" value="${esc(value)}" style="margin:8px 0 14px">`}<div class="nt-actions"><button class="btn ghost" id="pr-no" style="margin-top:0">Cancel</button><button class="btn primary" id="pr-yes" style="margin-top:0">${esc(ok)}</button></div>`;
    show('lib-sheet'); const done = (v) => { S.cancelConfirm = null; hide('lib-sheet'); $('ls-title').textContent = t; $('ls-body').innerHTML = prev; res(v); };
    $('pr-yes').onclick = () => done($('pr-in').value.trim() || null); $('pr-no').onclick = () => done(null); $('pr-in').addEventListener('keydown', (e) => { if (e.key === 'Enter' && max <= 400) $('pr-yes').click(); }); S.cancelConfirm = () => done(null); setTimeout(() => { const pi = $('pr-in'); if (pi) { pi.focus(); pi.select(); } }, 120);
  });
  let pwRes = null;
  L.askPassword = (wrong) => new Promise((res) => { pwRes = res; $('pw-note').textContent = wrong ? 'That password did not work. Try again.' : 'This PDF is protected. Lumen does not store the password; you will be asked each time you open it.'; $('pw-in').value = ''; show('pw-sheet'); setTimeout(() => $('pw-in').focus(), 150); });
  $('pw-form').addEventListener('submit', (e) => { e.preventDefault(); const v = $('pw-in').value; if (!v) return; hide('pw-sheet'); const r = pwRes; pwRes = null; r && r(v); });
  $('pw-cancel').onclick = () => { hide('pw-sheet'); const r = pwRes; pwRes = null; r && r(null); };

  // ---- shelf -------------------------------------------------------------------------------------
  const typeLabel = (b) => (b.type === 'album' || b.album ? L.i18n.t('Album', 'Albüm').toLocaleUpperCase(L.i18n.code()) : b.type === 'notebook' ? L.i18n.t('Notebook', 'Not defteri').toLocaleUpperCase(L.i18n.code()) : b.type === 'pagae' ? 'PAGAE' : b.type.toUpperCase());
  const inView = (b) => (S.view === 'trash' ? !!b.deleted : !b.deleted && (S.view === 'all' || (S.view === 'fav' ? b.fav : S.view === '__toread' ? b.toRead : S.view === '__albums' ? b.type === 'album' || !!b.album : (b.colls || []).includes(S.view))));
  const sorters = { opened: (a, b) => (b.opened || 0) - (a.opened || 0), name: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }), added: (a, b) => (b.added || b.opened || 0) - (a.added || a.opened || 0), size: (a, b) => (b.size || (b.blob && b.blob.size) || 0) - (a.size || (a.blob && a.blob.size) || 0) };
  function chips(all) {
    const live = all.filter((b) => !b.deleted), nTrash = all.length - live.length, cs = colls(), favN = live.filter((b) => b.fav).length;
    const albN = live.filter((b) => b.type === 'album' || b.album).length, items = [['all', `${L.i18n.t('All')} · ${live.length}`], ['fav', `★ ${L.i18n.t('Favorites')} · ${favN}`], ...(live.some((b) => b.toRead) ? [['__toread', `${L.i18n.t('To read', 'Okunacaklar')} · ${live.filter((b) => b.toRead).length}`]] : []), ...(albN ? [['__albums', `${L.i18n.t('Photo albums', 'Fotoğraf albümleri')} · ${albN}`]] : []), ...cs.map((c) => [c, `${c} · ${live.filter((b) => (b.colls || []).includes(c)).length}`])];
    if (nTrash) items.push(['trash', `${L.i18n.t('Recently deleted')} · ${nTrash}`]);
    if (!items.some(([k]) => k === S.view)) S.view = 'all';
    $('lib-chips').innerHTML = items.map(([k, n]) => `<button data-v="${esc(k)}" class="${S.view === k ? 'on' : ''}">${esc(n)}</button>`).join('') + '<button data-v="__new" class="add" aria-label="New collection">+ Collection</button>';
  }
  /** does the title have every word of the search? Capital letters and accents do not matter, the Turkish İ/ı included (3.1) */
  const fold = (s) => L.Efai.fold(String(s || '')), hit = (b) => { const w = fold(S.q).split(/\s+/).filter(Boolean); if (!w.length) return true; const t = fold(b.title); return w.every((x) => t.includes(x)); };
  const foot = document.querySelector('.lib-foot');
  function render(all) {
    S.books = all; $('shelf').after(foot); chips(all); $('lib-sort').value = S.sort;
    const list = all.filter((b) => inView(b) && hit(b)).sort(sorters[S.sort] || sorters.opened);
    const live = all.filter((b) => !b.deleted).length;
    $('empty').classList.toggle('hidden', live > 0 || S.view === 'trash'); $('lib-tools').classList.toggle('hidden', all.length === 0); $('library').classList.toggle('no-books', !live);
    // every book is in Recently deleted: the empty shelf says so and offers the way back, instead of a second message underneath it
    { const nT = all.length - live, eb = $('empty-trash'); if (eb) { eb.classList.toggle('hidden', !(nT && !live)); eb.textContent = L.i18n.t('Recently deleted') + ' · ' + nT; eb.onclick = () => { S.view = 'trash'; render(S.books); }; } }
    if (!live && all.length && S.view !== 'trash') { $('shelf').innerHTML = ''; if (L.onShelf) L.onShelf(all); return; }
    if (!list.length && all.length) { $('shelf').innerHTML = `<p class="lib-none">${S.view === 'trash' ? 'Nothing deleted.' : S.q ? 'No books match your search.' : S.view === 'fav' ? 'Tap the ⋮ on a book to add it to your favorites.' : 'This collection is empty. Use ⋮ > Collections to add books.'}</p>`; if (L.onShelf) L.onShelf(all); return; }
    const trash = S.view === 'trash';
    $('shelf').innerHTML = (trash ? `<div class="trash-note"><span>Deleted books stay here for ${TRASH_DAYS} days.</span><button id="trash-empty" class="sbtn danger">Empty</button></div>` : '') + list.map((b) => {
      const pct = b.count > 1 ? Math.round(100 * (b.last || 0) / (b.count - 1)) : 0, on = S.sel.has(b.id);
      return `<div class="card${on ? ' sel' : ''}" data-id="${b.id}"><div class="cover" style="background-image:url(${A.coverUrl ? A.coverUrl(b) : b.thumbHi || b.thumb || ''})">${b.coverMode === 'design' ? `<span class="dsgb" title="${esc(L.i18n.t('Pagae design', 'Pagae tasarımı'))}" aria-label="${esc(L.i18n.t('Pagae design', 'Pagae tasarımı'))}">✦</span>` : ''}${b.locked ? '<span class="lockb" aria-label="Password protected"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>' : ''}${b.fav ? '<span class="starb" aria-label="Favorite">★</span>' : ''}${L.covers && !trash ? L.covers.badge(b) : ''}<span class="chk">${on ? '✓' : ''}</span></div>
        <button class="kebab" data-menu="${b.id}" aria-label="Options for ${esc(b.title)}"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg></button>
        <div class="meta"><b>${esc(b.title)}</b><span>${typeLabel(b)} · ${b.type === 'notebook' ? L.i18n.t('{0} pages', '{0} sayfa').replace('{0}', b.nbPages || b.count || 1) : b.type === 'xlsx' ? L.i18n.t('{0} sheets', '{0} sayfa (tablo)').replace('{0}', b.count) : b.type === 'pptx' ? L.i18n.t('{0} slides', '{0} slayt').replace('{0}', b.count) : b.type === 'docx' ? L.i18n.t('{0} sections', '{0} bölüm').replace('{0}', b.count) : b.type === 'album' ? L.i18n.t('{0} photos', '{0} fotoğraf').replace('{0}', b.count) : L.i18n.t('{0} pages').replace('{0}', b.count)}${pct ? ' · ' + pct + '%' : ''}</span><div class="bar-prog"><i style="width:${pct}%"></i></div></div></div>`;
    }).join('');
    $('shelf').appendChild(foot); updateSelBar(); if (L.onShelf) L.onShelf(all); sharpen(all);   // the support link closes the shelf instead of lying over it
  }
  /** 1.8: books from before 1.8 get their sharp cover too - one at a time, when the phone is idle, the library is in front, no
   *  book is open and the shelf is not being scrolled; at most 60 per visit */
  let sharpT = 0, scrolled = 0;
  $('shelf').addEventListener('scroll', () => { scrolled = Date.now(); }, { passive: true });
  function sharpen(all) {
    clearTimeout(sharpT); const todo = all.filter((b) => !b.deleted && !b.locked && b.thumb && !b.thumbHi).slice(0, 60).map((b) => b.id); if (!todo.length) return;
    const idle = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 2000 }) : (f) => setTimeout(f, 60);
    const step = () => {
      if (!todo.length) return;
      if (A.current || $('library').classList.contains('hidden') || Date.now() - scrolled < 1200) { sharpT = setTimeout(step, 1200); return; }
      idle(async () => {
        const id = todo.shift();
        try { const rec = await A.db.get(id); if (rec && rec.blob && !rec.thumbHi) { const src = await L.openBook(rec.blob, rec.title + '.' + rec.type); const hi = src.locked ? '' : await A.thumbnail(src, 600); if (src.close) src.close();
          if (hi && !A.current) { rec.thumbHi = hi; await A.db.put(rec); const b = S.books.find((x) => x.id === id); if (b) b.thumbHi = hi; const el = document.querySelector(`#shelf .card[data-id="${id}"] .cover`); if (el) el.style.backgroundImage = `url(${hi})`; } } }
        catch (e) { /* the small cover stays */ }
        sharpT = setTimeout(step, 250);
      });
    };
    sharpT = setTimeout(step, 2500);
  }
  A.hooks.shelf = render;
  L.library = { typeLabel, get view() { return S.view; }, setView(v) { S.view = v || 'all'; exitSelect(); render(S.books); }, colls, get books() { return S.books; } };
  const reload = () => A.renderShelf();

  // ---- toolbar -----------------------------------------------------------------------------------
  let qT = 0; $('lib-q').addEventListener('input', (e) => { clearTimeout(qT); qT = setTimeout(() => { S.q = e.target.value.trim(); render(S.books); }, 120); });
  $('lib-sort').onchange = (e) => { S.sort = e.target.value; A.store.set('libSort', S.sort); render(S.books); };
  $('lib-chips').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.v === '__new') return newCollection(null);
    S.view = b.dataset.v; exitSelect(); render(S.books);
  });

  // ---- selection ---------------------------------------------------------------------------------
  function enterSelect(id) { S.selecting = true; if (id) S.sel.add(id); render(S.books); }
  function exitSelect() { S.selecting = false; S.sel.clear(); updateSelBar(); }
  /** 2.0: a delete can be taken back from the message itself (the book also stays in Recently deleted) */
  const undoDel = (ids) => ({ label: 'Undo', run: async () => { await patch(ids, (b) => { delete b.deleted; }); A.toast('Restored', 1300); reload(); } });
  function updateSelBar() { $('sel-bar').classList.toggle('hidden', !S.selecting); $('library').classList.toggle('selecting', S.selecting); $('bnav').classList.toggle('away', S.selecting); $('sel-n').textContent = String(S.sel.size); $('sel-n').setAttribute('aria-label', S.sel.size + ' selected'); $('sel-del').textContent = S.view === 'trash' ? 'Restore' : 'Delete'; }
  let pressT = 0, pressed = false;
  $('shelf').addEventListener('pointerdown', (e) => { const c = e.target.closest('.card'); pressed = false; clearTimeout(pressT); if (!c || e.target.closest('.kebab') || S.view === 'trash') return; pressT = setTimeout(() => { pressed = true; if (navigator.vibrate) navigator.vibrate(12); enterSelect(c.dataset.id); }, 480); });
  for (const ev of ['pointerup', 'pointercancel', 'pointermove']) $('shelf').addEventListener(ev, (e) => { if (ev !== 'pointermove' || Math.hypot(e.movementX, e.movementY) > 3) clearTimeout(pressT); });
  // capture phase: runs before app.js's click handler, which opens the book
  $('shelf').addEventListener('click', (e) => {
    if (pressed) { pressed = false; e.stopPropagation(); e.preventDefault(); return; }
    const k = e.target.closest('[data-menu]'); if (k) { e.stopPropagation(); openMenu(k.dataset.menu); return; }
    if (e.target.closest('#trash-empty')) { e.stopPropagation(); emptyTrash(); return; }
    const c = e.target.closest('.card'); if (!c) return;
    if (S.selecting) { e.stopPropagation(); const id = c.dataset.id; if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id); if (!S.sel.size) exitSelect(); render(S.books); return; }
    if (S.view === 'trash') { e.stopPropagation(); openMenu(c.dataset.id); return; }
  }, true);
  $('sel-x').onclick = () => { exitSelect(); render(S.books); };
  $('sel-all').onclick = () => { const vis = S.books.filter((b) => inView(b) && hit(b)); if (S.sel.size === vis.length) S.sel.clear(); else vis.forEach((b) => S.sel.add(b.id)); if (!S.sel.size) exitSelect(); render(S.books); };
  async function patch(ids, fn) { for (const id of ids) { const b = await A.db.get(id); if (b) { fn(b); await A.db.put(b); } } }
  $('sel-fav').onclick = async () => { const ids = [...S.sel], all = ids.every((id) => (S.books.find((b) => b.id === id) || {}).fav); await patch(ids, (b) => { b.fav = !all; }); A.toast(all ? 'Removed from favorites' : 'Added to favorites', 1300); exitSelect(); reload(); };
  $('sel-col').onclick = () => collectSheet([...S.sel]);
  $('sel-del').onclick = async () => { const ids = [...S.sel]; if (!ids.length) return; if (S.view === 'trash') { await patch(ids, (b) => { delete b.deleted; }); A.toast('Restored', 1300); } else { await patch(ids, (b) => { b.deleted = Date.now(); }); A.toast(L.i18n.t('Moved to Recently deleted: {0}', 'Son Silinenlere taşındı: {0} kitap').replace('{0}', ids.length), 5000, undoDel(ids)); } exitSelect(); reload(); };

  // ---- per-book menu ---------------------------------------------------------------------------------
  let cur = null;
  const closeSheet = () => { if (S.cancelConfirm) { const f = S.cancelConfirm; S.cancelConfirm = null; f(); return; } hide('lib-sheet'); };
  $('ls-close').onclick = closeSheet; $('lib-sheet').addEventListener('click', (e) => { if (e.target === $('lib-sheet')) closeSheet(); });
  /** 3.1: a Word, Excel or PowerPoint file can be edited from where files are managed, not only from the question on opening it */
  const officeOpts = (b) => { const N = L.nativeShell; if (!N || !/^(docx|xlsx|pptx)$/.test(b.type)) return ''; const O = (a, t, d) => `<button class="opt" data-a="${a}"><b>${t}</b><span>${d}</span></button>`;
    return (N.canStudio && N.canStudio() ? O('ostudio', 'Edit document', 'Edit this Word, Excel or PowerPoint file for real: formatting, formulas, slides. Saved over this book.') : '') + (N.canEditOffice && N.canEditOffice() ? O('oedit', 'Correct text', 'Correct words in this Word, PowerPoint or Excel file. Saved as a new copy; the original stays as it is.') : ''); };
  function openMenu(id) {
    const b = S.books.find((x) => x.id === id); if (!b) return; cur = b; $('ls-title').textContent = b.title.length > 28 ? b.title.slice(0, 27) + '…' : b.title;
    if (b.deleted) $('ls-body').innerHTML = `<button class="opt" data-a="restore"><b>Restore</b><span>Put it back on your shelf.</span></button><button class="opt" data-a="forever"><b>Delete forever</b><span>Removes the file and its annotations from this phone.</span></button>`;
    else $('ls-body').innerHTML = `<button class="opt" data-a="open"><b>Open</b><span>Continue from page ${(b.last || 0) + 1} of ${b.count}.</span></button>
      <button class="opt" data-a="fav"><b>${b.fav ? 'Remove from favorites' : 'Add to favorites'}</b></button>
      ${b.type !== 'notebook' && b.type !== 'album' ? `<button class="opt" data-a="toread"><b>${esc(b.toRead ? L.i18n.t('Remove from To read', 'Okunacaklardan çıkar') : L.i18n.t('Add to To read', 'Okunacaklara ekle'))}</b></button>` : ''}
      <button class="opt" data-a="coll"><b>Collections</b><span>${(b.colls || []).length ? esc(b.colls.join(', ')) : 'Group books in your own folders.'}</span></button>
      ${b.type === 'album' ? `<button class="opt" data-a="aedit"><b>${esc(L.i18n.t('Edit album', 'Albümü düzenle'))}</b><span>${esc(L.i18n.t('Add or remove photos, change the order, the cover and captions.', 'Fotoğraf ekle veya çıkar; sırayı, kapağı ve açıklamaları değiştir.'))}</span></button>` : ''}
      ${b.type !== 'notebook' && b.type !== 'album' && !b.locked && L.covers ? `<button class="opt" data-a="cover"><b>${esc(L.i18n.t('Cover', 'Kapak'))}</b><span>${esc(L.i18n.t('The original, the one Efai designed, other designs, save as picture.', 'Orijinali, Efai’nin tasarladığı, diğer tasarımlar, resim olarak kaydet.'))}</span></button>` : ''}
      ${b.type !== 'notebook' && b.type !== 'album' && !b.locked && L.studio ? `<button class="opt" data-a="studio"><b>${esc(L.i18n.t('Edit cover (Book Studio)', 'Kapağı düzenle (Kitap Stüdyosu)'))}</b><span>${esc(b.coverMode === 'design' ? L.i18n.t('Pagae design on the shelf. The original cover is kept.', 'Rafta Pagae tasarımı var. Orijinal kapak saklanıyor.') : L.i18n.t('Front, back, spine, colours, pictures and the design assistant.', 'Ön, arka, sırt, renkler, resimler ve tasarım asistanı.'))}</span></button>` : ''}
      ${officeOpts(b)}<button class="opt" data-a="rename"><b>Rename</b></button>
      <button class="opt" data-a="info"><b>File information</b><span>Size, pages, dates, document details.</span></button>
      <button class="opt" data-a="export"><b>Save &amp; export</b><span>${esc(L.i18n.t('Save to phone, Save as, open in another app.'))}</span></button>
      <button class="opt" data-a="share"><b>Share file</b><span>${esc(b.type === 'album' ? L.i18n.t('The photos, or the album as a PDF.', 'Fotoğraflar ya da albümün PDF hâli.') : L.i18n.t('In its own format: {0}', 'Kendi biçiminde: {0}').replace('{0}', L.share ? L.share.kind(b).label : b.type.toUpperCase()))}</span></button>${b.type === 'pdf' && !b.locked ? '<button class="opt" data-a="print"><b>Print</b></button>' : ''}
      <button class="opt" data-a="del"><b>Delete</b><span>${esc(L.i18n.t('Moves it to Recently deleted for {0} days.', '{0} gün boyunca Son silinenler’de durur.').replace('{0}', TRASH_DAYS))}${b.type !== 'notebook' ? ' ' + esc(L.i18n.t('Your notebooks and the notes linked to it stay; their links say the book is gone.', 'Not defterlerin ve ona bağlı notlar kalır; bağlantıları kitabın artık olmadığını söyler.')) : ''}</span></button>`;
    show('lib-sheet');
  }
  $('ls-body').addEventListener('click', async (e) => {
    const o = e.target.closest('[data-a]'); if (!o || !cur) return; const b = cur, a = o.dataset.a;
    if (a === 'open') { hide('lib-sheet'); A.openFromLibrary(b.id); }
    else if (a === 'toread') { await patch([b.id], (x) => { x.toRead = !x.toRead; }); hide('lib-sheet'); reload(); }
    else if (a === 'fav') { await patch([b.id], (x) => { x.fav = !x.fav; }); hide('lib-sheet'); reload(); }
    else if (a === 'coll') collectSheet([b.id]);
    else if (a === 'rename') renameSheet(b);
    else if (a === 'cover') L.covers.openSheet(b.id);
    else if (a === 'studio') { hide('lib-sheet'); L.studio.open(b.id); }
    else if (a === 'aedit') { hide('lib-sheet'); L.album.edit(b); }
    else if (a === 'ostudio' || a === 'oedit') { hide('lib-sheet'); const N = L.nativeShell, ok = await (a === 'oedit' ? N.officeEdit(b) : N.officeStudio(b)).catch(() => false); if (!ok) A.toast(L.i18n.t(a === 'oedit' ? 'The text correction screen could not open this file.' : 'The editor could not open this file.')); }
    else if (a === 'info') infoSheet(b);
    else if (a === 'share') shareFile(b);
    else if (a === 'export') { hide('lib-sheet'); setTimeout(() => L.share.exportSheet(b), 0); }
    else if (a === 'print') shareFile(b, 'print');
    else if (a === 'del') { await patch([b.id], (x) => { x.deleted = Date.now(); }); hide('lib-sheet'); A.toast('Moved to Recently deleted', 5000, undoDel([b.id])); reload(); }
    else if (a === 'restore') { await patch([b.id], (x) => { delete x.deleted; }); hide('lib-sheet'); reload(); }
    else if (a === 'forever') { if (await L.confirmSheet(`Delete “${b.title}” forever? Its highlights and notes are removed too.`, 'Delete forever')) { await purge(b.id); reload(); } }
  });
  async function purge(id) { await A.db.del(id); L.Annots.drop(id); if (L.nb) L.nb.unindex(id); if (L.kv) await L.kv.dropBook(id); try { localStorage.removeItem('lumen.bm.' + id); localStorage.removeItem('lumen.rot.' + id); } catch (e) { /* ignore */ } }
  async function emptyTrash() { const n = S.books.filter((b) => b.deleted).length; if (n && await L.confirmSheet(L.i18n.t('Delete the books in Recently deleted forever? ({0})', 'Son Silinenlerdeki kitaplar kalıcı olarak silinsin mi? ({0})').replace('{0}', n), 'Delete forever')) { for (const b of S.books.filter((x) => x.deleted)) await purge(b.id); reload(); } }

  function renameSheet(b) {
    $('ls-title').textContent = 'Rename'; $('ls-body').innerHTML = `<form id="rn-form" class="sr-form"><input id="rn-in" value="${esc(b.title)}" maxlength="120" aria-label="Book title"><button class="btn small" type="submit">Save</button></form>`;
    setTimeout(() => { const i = $('rn-in'); if (i) { i.focus(); i.select(); } }, 150);
    $('rn-form').onsubmit = async (e) => { e.preventDefault(); const t = $('rn-in').value.trim(); if (!t) return; await patch([b.id], (x) => { x.title = t; }); hide('lib-sheet'); reload(); };
  }
  async function infoSheet(b) {
    $('ls-title').textContent = 'File information'; const full = await A.db.get(b.id), ann = (() => { try { return JSON.parse(L.kv.getItem('lumen.hl.' + b.id) || '[]').length; } catch (e) { return 0; } })();
    const rows = [['Name', b.title], ['Type', typeLabel(b)], ['Pages', String(b.count)], ['Size', fmtSize(b.size || (full && full.blob && full.blob.size))], ['Added', fmtDate(b.added || b.opened)], ['Last opened', fmtDate(b.opened)], ['File modified', fmtDate(b.modified)], ['Progress', b.count > 1 ? Math.round(100 * (b.last || 0) / (b.count - 1)) + '%' : '-'], ['Annotations', String(ann)], ['Protected', b.locked ? 'Yes (password)' : 'No']];
    const draw = (extra) => { $('ls-body').innerHTML = '<dl class="info">' + rows.concat(extra || []).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('') + '</dl>'; };
    draw();
    if (b.type === 'pdf' && !b.locked && full) {
      try {
        const src = await L.openBook(full.blob, b.title), m = await src.meta(); if (src.close) src.close();
        const pd = (s) => { const x = /D:(\d{4})(\d\d)?(\d\d)?/.exec(s || ''); return x ? fmtDate(new Date(+x[1], (+x[2] || 1) - 1, +x[3] || 1).getTime()) : ''; };
        const ex = [['Title', m.Title], ['Author', m.Author], ['Subject', m.Subject], ['Creator', m.Creator], ['Producer', m.Producer], ['Created', pd(m.CreationDate)], ['Modified in file', pd(m.ModDate)], ['PDF version', m.PDFFormatVersion ? 'PDF ' + m.PDFFormatVersion : '']].filter(([, v]) => v);
        if (ex.length) draw(ex);
      } catch (e) { /* metadata is optional */ }
    }
  }
  /** 1.6: in the book's own format, with converted copies offered beside the original (share.js) */
  function shareFile(b, action = 'share') { hide('lib-sheet'); if (action === 'print') L.share.print(b); else setTimeout(() => L.share.share(b), 0); }

  // ---- collections ---------------------------------------------------------------------------------
  function newCollection(then) {
    $('ls-title').textContent = 'New collection'; $('ls-body').innerHTML = '<form id="nc-form" class="sr-form"><input id="nc-in" maxlength="30" placeholder="e.g. Exam notes" aria-label="Collection name"><button class="btn small" type="submit">Create</button></form>'; show('lib-sheet'); setTimeout(() => { const i = $('nc-in'); if (i) i.focus(); }, 150);
    $('nc-form').onsubmit = (e) => { e.preventDefault(); const n = $('nc-in').value.trim(); if (!n || ['all', 'fav', 'trash', '__new', '__albums', '__toread'].includes(n)) return; const c = colls(); if (!c.includes(n)) { c.push(n); setColls(c); } hide('lib-sheet'); if (then) then(n); else { S.view = n; render(S.books); } };
  }
  function collectSheet(ids) {
    $('ls-title').textContent = 'Collections'; const cs = colls(), recs = ids.map((id) => S.books.find((b) => b.id === id)).filter(Boolean);
    const has = (c) => recs.length && recs.every((b) => (b.colls || []).includes(c)), some = (c) => recs.some((b) => (b.colls || []).includes(c));
    $('ls-body').innerHTML = (cs.length ? cs.map((c) => `<label class="row switch"><div><strong>${esc(c)}</strong><p>${has(c) ? 'In this collection' : some(c) ? 'Some of the selected books' : ''}</p></div><input type="checkbox" data-c="${esc(c)}" ${has(c) ? 'checked' : ''}></label>`).join('') : '<p class="note">No collections yet.</p>') + '<button class="btn ghost" id="cl-new">+ New collection</button>';
    show('lib-sheet');
    $('ls-body').onchange = async (e) => { const i = e.target.closest('input[data-c]'); if (!i) return; const c = i.dataset.c, on = i.checked; await patch(ids, (b) => { const s = new Set(b.colls || []); if (on) s.add(c); else s.delete(c); b.colls = [...s]; }); const all = await A.db.all(); S.books = all; render(all); };
    $('cl-new').onclick = () => newCollection((n) => { collectSheet(ids); });
    S.afterClose = () => { exitSelect(); reload(); };
  }
  const closeAfter = () => { if (S.afterClose) { const f = S.afterClose; S.afterClose = null; f(); } };
  $('ls-close').addEventListener('click', closeAfter); $('lib-sheet').addEventListener('click', (e) => { if (e.target === $('lib-sheet')) closeAfter(); });

  // ---- housekeeping ----------------------------------------------------------------------------------
  (async function purgeOld() { try { const all = await A.db.all(); for (const b of all) if (b.deleted && Date.now() - b.deleted > TRASH_DAYS * DAY) await purge(b.id); } catch (e) { /* ignore */ } reload(); })();
  const oldBack = window.__lumenBack;
  window.__lumenBack = () => { if (!$('pw-sheet').classList.contains('hidden')) { $('pw-cancel').click(); return true; } if (S.selecting && !$('library').classList.contains('hidden')) { $('sel-x').click(); return true; } return oldBack ? oldBack() : false; };
  A.library = { state: S, render, reload, openMenu };
})();
