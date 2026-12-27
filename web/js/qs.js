/* Pagae 1.2 - reading settings, inside the reader. The options button now opens this compact panel: quick actions, the look of
 * the page, navigation behaviour and a way to everything else. Changes show at once. "Only this document" keeps the page
 * look, layout, double-tap and book/viewer mode for this book alone (L.prefs); otherwise they become the defaults. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  const sheet = $('qs-sheet');
  const hide = () => sheet.classList.add('hidden');
  const isViewer = () => A.mode === 'viewer' && !!A.viewer;
  const mirror = (srcId, on) => { const s = $(srcId); if (!s) return; s.checked = on; s.dispatchEvent(new Event('change', { bubbles: true })); };
  function paint() {
    const pdf = !!(A.current && A.current.type === 'pdf');
    sheet.classList.toggle('is-viewer', isViewer()); sheet.classList.toggle('is-pdf', pdf); sheet.classList.toggle('is-book', A.mode === 'book');
    album(); const doc = L.prefs.docScope();
    for (const b of document.querySelectorAll('#qs-scope button')) { const on = (b.dataset.s === 'doc') === doc; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
    $('qs-mode-t').textContent = A.mode === 'viewer' ? T('Book view', 'Kitap görünümü') : T('PDF viewer', 'PDF görüntüleyici');
    const fsTile = sheet.querySelector('[data-q="full"]'); if (fsTile) fsTile.classList.toggle('on', !!(L.vview && L.vview.on));
    const cfg = L.paper ? L.paper.config : { paper: 'classic', bright: 100, set: false };
    $('qs-papers').innerHTML = (L.paper ? L.paper.PAPERS : []).map((p) => `<button data-p="${p.id}" style="--c:${p.c}" role="radio" aria-checked="${cfg.paper === p.id}" aria-label="${A.esc(T(p.n))}" class="${(cfg.set || p.id === 'classic') && cfg.paper === p.id ? 'on' : ''}"></button>`).join('');
    $('qs-bright').value = cfg.bright; $('qs-bv').textContent = cfg.bright + '%';
    if (isViewer()) {
      const v = A.viewer; for (const b of document.querySelectorAll('#qs-layout button')) b.classList.toggle('on', b.dataset.l === v.layout);
      for (const b of document.querySelectorAll('#qs-fit button')) b.classList.remove('on');
      const d = L.prefs.get('dbltap', 'full'); for (const b of document.querySelectorAll('#qs-dbl button')) b.classList.toggle('on', b.dataset.d === d);
    }
    $('qs-awake').checked = !!($('o-awake') && $('o-awake').checked) || A.store.get('awake', false);
    $('qs-vol').checked = !!($('s-volkeys') && $('s-volkeys').checked);
    $('qs-sound').checked = A.store.get('sound', true);
    if (L.gfx) { const q = A.store.get('quality', null) || 'auto'; for (const b of document.querySelectorAll('#qs-q button')) b.classList.toggle('on', b.dataset.q === q); $('qs-qnote').textContent = L.gfx.summary(); }
    if (L.bookcover) { for (const b of document.querySelectorAll('#qs-mat button')) b.classList.toggle('on', b.dataset.m === L.bookcover.cfg.material); const sv = Math.round(L.bookcover.cfg.reflectK * 100); $('qs-shine').value = sv; $('qs-shv').textContent = sv + '%'; }
    if (L.bookcover) { const c = L.bookcover.cfg, v = Math.round((c.shaftK == null ? 0.5 : c.shaftK) * 100); $('qs-shafts').checked = c.shafts !== false; $('qs-shaftk').value = v; $('qs-shaftv').textContent = v + '%'; $('qs-shaft-row').classList.toggle('dim', c.shafts === false || !c.tilt); $('qs-shaftk').disabled = c.shafts === false || !c.tilt; }
    if (L.bookcover) { $('qs-cover').checked = L.bookcover.cfg.on; $('qs-refl').checked = L.bookcover.cfg.reflect; $('qs-tilt').checked = L.bookcover.cfg.tilt; }
  }
  /** 4.3: what can be done with a photo album while it lies open */
  function album() {
    const r = A.current, el = $('qs-alb'), on = !!(r && r.album && L.pgd); el.classList.toggle('hidden', !on); sheet.classList.toggle('is-album', on); if (!on) return; const row = (k, t, s) => `<button class="opt" data-al="${k}"><b>${A.esc(t)}</b>${s ? `<span>${A.esc(s)}</span>` : ''}</button>`;
    el.innerHTML = `<h3 class="qs-h">${A.esc(T('Album', 'Albüm'))}</h3>` + row('views', T('How to look at it', 'Nasıl bakmak istersin'), T('3D, flat, presentation, cinematic, small pages', '3D, düz, sunum, sinematik, küçük sayfalar')) + row('jump', T('Chapters and dates', 'Bölümler ve tarihler')) + row('edit', T('Edit', 'Düzenle'), T('Photos, words, pages and cover', 'Fotoğraflar, yazılar, sayfalar ve kapak')) + row('design', T('Design and cover', 'Tasarım ve kapak'), T('Leather, cloth, matte, glossy or premium; hard or soft', 'Deri, kumaş, mat, parlak ya da premium; sert ya da yumuşak'));
    el.onclick = async (e) => { const b = e.target.closest('[data-al]'); if (!b) return; hide(); await L.pgd.need('view', 'album', 'albumtpl', 'albumui'); L.pgd.albumui.fromBook(r, b.dataset.al); };
  }
  function open() {
    if (!A.current) return; for (const id of ['opts-sheet', 'view-sheet', 'paper-sheet']) { const s = $(id); if (s) s.classList.add('hidden'); }
    // keep the existing toggles in step (they are read by other modules)
    for (const b of document.querySelectorAll('.js-opts')) b.dispatchEvent(new CustomEvent('qs-sync'));
    paint(); sheet.classList.remove('hidden');
  }
  $('qs-close').onclick = hide; sheet.addEventListener('click', (e) => { if (e.target === sheet) hide(); });
  $('qs-scope').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; const doc = b.dataset.s === 'doc';
    if (doc === L.prefs.docScope()) return;
    if (doc) { L.prefs.setDocScope(true); A.toast(T('Changes now apply to this document only.', 'Değişiklikler artık yalnızca bu belgeye uygulanır.'), 2600); }
    else { L.prefs.setDocScope(false); A.toast(T('This document follows your defaults again.', 'Bu belge yeniden varsayılan ayarlarını kullanıyor.'), 2600); if (L.paper) L.paper.refresh(); if (isViewer()) A.viewer.setLayout(L.prefs.get('vlayout', 'cont'), L.prefs.get('vcover', false)); }
    paint();
  };
  $('qs-tiles').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset.q;
    if (q === 'full') { hide(); if (L.vview) L.vview.set(true); }
    else if (q === 'mode') { const next = A.mode === 'viewer' ? 'book' : 'viewer'; hide(); if (L.prefs.docScope()) L.prefs.set('mode', next, 'doc'); A.switchMode(); }
    else if (q === 'search') { hide(); const s = document.querySelector((A.mode === 'viewer' ? '#v-top' : '#top') + ' .js-search'); if (s) s.click(); }
    else if (q === 'nav') { hide(); $('o-nav').click(); }
    else if (q === 'reflow') { hide(); $('o-reflow').click(); }
    else if (q === 'rotate') { hide(); $('o-rotate').click(); }
    else if (q === 'closebook') { hide(); if (A.reader && A.reader.closeCover) { if (!L.bookcover.cfg.on) L.bookcover.set({ on: true }); A.reader.closeCover(A.reader.more ? 'front' : 'back'); } }
    else if (q === 'share' && A.current.album) { hide(); L.pgd.need('view', 'album', 'albumtpl', 'albumui').then(() => L.pgd.albumui.fromBook(A.current, 'share')); }
    else if (q === 'share') { hide(); L.share.share(A.current); }   // in the book's own format (1.6: no longer always .cbz)
    else if (q === 'post') { hide(); L.social.fromPage(); }
    else if (q === 'print') { hide(); L.share.print(A.current); }
    else if (q === 'export') { hide(); if (A.current.album) L.pgd.app.exportSheet(A.current); else L.share.exportSheet(A.current); }   // 2.0: save to phone / save as / open in another app
  };
  $('qs-papers').onclick = (e) => { const b = e.target.closest('button'); if (b && L.paper) { L.paper.set({ paper: b.dataset.p }); paint(); } };
  $('qs-bright').oninput = (e) => { $('qs-bv').textContent = e.target.value + '%'; if (L.paper) L.paper.bright(+e.target.value); };
  $('qs-layout').onclick = (e) => { const b = e.target.closest('button'); if (!b || !isViewer()) return; L.prefs.set('vlayout', b.dataset.l); A.viewer.setLayout(b.dataset.l, L.prefs.get('vcover', false)); paint(); };
  $('qs-fit').onclick = (e) => { const b = e.target.closest('button'); if (!b || !isViewer()) return; A.viewer.fit(b.dataset.f); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 500); };
  $('qs-dbl').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; L.prefs.set('dbltap', b.dataset.d); paint(); };
  $('qs-awake').onchange = (e) => mirror('o-awake', e.target.checked);
  $('qs-vol').onchange = (e) => mirror('s-volkeys', e.target.checked);
  $('qs-sound').onchange = (e) => mirror('sound', e.target.checked);
  $('qs-q').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const t = document.querySelector('#q-seg button[data-q="' + b.dataset.q + '"]'); if (t) t.click(); paint(); };
  $('qs-mat').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; L.bookcover.set({ material: b.dataset.m }); paint(); };
  $('qs-shine').oninput = (e) => { $('qs-shv').textContent = e.target.value + '%'; L.bookcover.set({ reflectK: +e.target.value / 100 }); };
  if (L.gfx) L.gfx.onChange = () => { if (!sheet.classList.contains('hidden')) paint(); };
  $('qs-cover').onchange = (e) => L.bookcover.set({ on: e.target.checked });
  $('qs-refl').onchange = (e) => L.bookcover.set({ reflect: e.target.checked });
  $('qs-tilt').onchange = (e) => { L.bookcover.set({ tilt: e.target.checked }); paint(); };
  $('qs-shafts').onchange = (e) => { L.bookcover.set({ shafts: e.target.checked }); paint(); };
  $('qs-shaftk').oninput = (e) => { $('qs-shaftv').textContent = e.target.value + '%'; L.bookcover.set({ shaftK: +e.target.value / 100 }); };
  $('qs-paper').onclick = () => { hide(); $('o-paper').click(); };
  $('qs-view').onclick = () => { hide(); $('o-view').click(); };
  $('qs-all').onclick = () => { hide(); A.openOpts(); };
  const pc = A.hooks.closed; A.hooks.closed = (...a) => { if (pc) pc(...a); hide(); };
  const ob = window.__lumenBack; window.__lumenBack = () => { if (!sheet.classList.contains('hidden')) { hide(); return true; } return ob ? ob() : false; };
  L.qs = { open, close: hide, paint };
})();
