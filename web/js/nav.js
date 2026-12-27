/* Lumen 0.4 - search, contents, thumbnails, bookmarks, rotation, keep-awake. Works on top of L.app. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let src = null, rec = null, mode = null, search = null, hasText = true, outline = null, labels = null, epoch = 0;
  let matches = [], cur = -1, lastQuery = '', sopts = { cs: false, word: false };
  const label = (i) => (labels && labels[i]) || String(i + 1);
  const show = (id) => $(id).classList.remove('hidden'), hide = (id) => $(id).classList.add('hidden');
  const rawGo = (i, smooth = true) => { if (A.mode === 'viewer') A.viewer.goTo(i, smooth); else if (A.reader) A.reader.goTo(i); };
  // "back to where you were": after a big jump (contents, search, bookmark, highlight) a small pill takes you back to the page you left
  let pillT = 0; const pill = () => document.getElementById('back-pill');
  function hidePill() { const e = pill(); if (e) e.classList.add('hidden'); clearTimeout(pillT); }
  function jump(i, smooth = true) {
    const from = curPage(); rawGo(i, smooth); if (from == null || Math.abs(i - from) < 2) return; const e = pill(); if (!e) return;
    e.dataset.p = from; e.querySelector('span').textContent = window.Lumen.i18n.t('Back to page') + ' ' + (label ? label(from) : from + 1); e.classList.remove('hidden'); clearTimeout(pillT); pillT = setTimeout(hidePill, 9000);
  }
  const goPage = jump;
  const curPage = () => (A.mode === 'viewer' ? A.viewer.current : (A.reader && A.reader.visiblePages()[0]) || 0);

  const po0 = A.hooks.opened, pc0 = A.hooks.closed;   // those set before this file (the editor's pen in the reading bars) stay
  A.hooks.opened = (s, r, m) => {
    if (po0) po0(s, r, m);
    src = s; rec = r; mode = m; epoch++; matches = []; cur = -1; lastQuery = ''; outline = null; labels = null; hide('find-bar');
    // 1.8: an EPUB is searched like a PDF, through the same page-text interface (its searchDoc)
    const pdf = s.type === 'pdf', sdoc = pdf ? s.pdf.doc : s.searchDoc, can = !!sdoc; search = can ? new L.PdfSearch(sdoc) : null; hasText = true;
    for (const b of document.querySelectorAll('.js-search')) b.classList.toggle('hidden', !can);
    if (can) search.hasText().then((t) => { if (search && src === s) hasText = t; });
    if (pdf) L.loadLabels(s.pdf.doc).then((l) => { if (src === s) labels = l; });
    if (m === 'viewer') { const rot = A.store.get('rot.' + r.id, 0); if (rot) A.viewer.setRotation(rot); }
  };
  A.hooks.closed = (...a) => { if (pc0) pc0(...a); epoch++; if (search) search.cancel(); if (A.viewer) A.viewer.setSearch(null, null); src = rec = search = null; hide('find-bar'); matches = []; cur = -1; };

  // ---- search ----------------------------------------------------------------------------------
  const hist = () => A.store.get('srHist', []);
  function renderHist() {
    const h = hist(); $('sr-hist').innerHTML = h.length && !matches.length ? h.map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('') : '';
  }
  function openSearch() {
    if (!search) return A.toast('This book has no text to search.');
    $('sr-status').textContent = hasText ? '' : 'These pages are pictures, so there is no text to search. Tools → Text recognition (OCR) can read a scanned PDF.';
    renderHist(); show('search-sheet'); setTimeout(() => $('sr-q').focus(), 120);
  }
  for (const b of document.querySelectorAll('.js-search')) b.onclick = openSearch;
  $('sr-close').onclick = () => { hide('search-sheet'); if (matches.length) updateBar(); };
  $('search-sheet').addEventListener('click', (e) => { if (e.target === $('search-sheet')) $('sr-close').onclick(); });
  for (const [id, k] of [['sr-cs', 'cs'], ['sr-word', 'word']]) $(id).onclick = () => { sopts[k] = !sopts[k]; $(id).setAttribute('aria-pressed', String(sopts[k])); if (lastQuery) runSearch(lastQuery); };
  $('sr-hist').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) { $('sr-q').value = b.dataset.q; runSearch(b.dataset.q); } });
  $('sr-form').addEventListener('submit', (e) => { e.preventDefault(); const q = $('sr-q').value.trim(); if (q) { $('sr-q').blur(); runSearch(q); } });
  async function runSearch(q) {
    if (!search) return; lastQuery = q; const my = epoch; $('sr-list').innerHTML = ''; $('sr-hist').innerHTML = ''; matches = []; cur = -1;
    if (A.viewer) A.viewer.setSearch(null, null);
    $('sr-status').textContent = 'Searching…';
    const res = await search.run(q, sopts, (p) => { if (my === epoch) $('sr-status').textContent = `Searching… page ${p.done} of ${p.total} · ${p.found} found`; });
    if (res === null || my !== epoch) return; matches = res;
    const pages = new Set(res.map((m) => m.page)).size;
    if (!res.length) { $('sr-status').textContent = hasText ? `No results for “${q}”.` : 'No text to search in this PDF.'; hide('find-bar'); return; }
    $('sr-status').textContent = L.i18n.t('Results: {0} · pages: {1}', '{0} sonuç · {1} sayfada').replace('{0}', res.length >= 600 ? '600+' : res.length).replace('{1}', pages);
    const h = [q, ...hist().filter((x) => x !== q)].slice(0, 8); A.store.set('srHist', h);
    $('sr-list').innerHTML = res.slice(0, 250).map((m, i) => `<button class="sr-item" data-i="${i}"><small>${esc(L.i18n.t('Page {0}', 'Sayfa {0}').replace('{0}', label(m.page)))}</small>${esc(m.snippet.pre)}<mark>${esc(m.snippet.hit)}</mark>${esc(m.snippet.post)}</button>`).join('') + (res.length > 250 ? '<p class="note">Showing the first 250. Use next / previous to move through all of them.</p>' : '');
    if (A.viewer && A.mode === 'viewer') A.viewer.setSearch(search, matches, -1);
  }
  $('sr-list').addEventListener('click', (e) => { const b = e.target.closest('.sr-item'); if (!b) return; hide('search-sheet'); focusMatch(parseInt(b.dataset.i, 10)); });
  function focusMatch(i) {
    if (!matches.length) return; cur = ((i % matches.length) + matches.length) % matches.length; const m = matches[cur];
    if (A.mode === 'viewer') A.viewer.setSearch(search, matches, cur), A.viewer.reveal(cur, m.page); else goPage(m.page);
    updateBar();
  }
  function updateBar() { $('fb-count').textContent = `${cur >= 0 ? cur + 1 : '–'} / ${matches.length >= 600 ? '600+' : matches.length}`; show('find-bar'); }
  $('fb-next').onclick = () => focusMatch(cur + 1); $('fb-prev').onclick = () => focusMatch(cur < 0 ? matches.length - 1 : cur - 1);
  $('fb-count').onclick = openSearch;
  $('fb-x').onclick = () => { matches = []; cur = -1; lastQuery = ''; hide('find-bar'); $('sr-list').innerHTML = ''; $('sr-status').textContent = ''; $('sr-q').value = ''; if (A.viewer) A.viewer.setSearch(null, null); };

  // ---- navigate: contents / thumbnails / bookmarks / jump ------------------------------------------
  const bms = () => A.store.get('bm.' + (rec && rec.id), []);
  function openNav(tab) {
    if (!src) return; hide('opts-sheet'); $('nv-page').value = ''; $('nv-page').max = String(src.count); $('nv-page').placeholder = `Go to page (1–${src.count})`;
    show('nav-sheet'); setTab(tab || 'toc', !tab);
  }
  async function loadToc(auto) {
    if (src && (src.type === 'epub' || src.type === 'pagae') && outline === null) outline = (src.toc || []).filter((o) => o.page >= 0);
    if (!src || (src.type !== 'pdf' && src.type !== 'epub' && src.type !== 'pagae')) { if (auto) return setTab('pages'); $('nv-toc').innerHTML = '<p class="note">Comics have no table of contents. Use Pages.</p>'; return; }
    if (outline === null) { $('nv-toc').innerHTML = '<p class="note">Loading…</p>'; const s = src; const o = await L.loadOutline(s.pdf.doc); if (src !== s) return; outline = o; }
    if (!outline.length && auto) return setTab('pages');
    if (!outline.length) { $('nv-toc').innerHTML = '<p class="note">This book has no table of contents. Use Pages or Bookmarks.</p>'; return; }
    const p = curPage(); let on = -1; outline.forEach((o, i) => { if (o.page >= 0 && o.page <= p) on = i; });
    $('nv-toc').innerHTML = outline.map((o, i) => `<button class="nv-toc-item${i === on ? ' on' : ''}" style="padding-left:${8 + o.depth * 18}px" data-p="${o.page}" data-u="${esc(o.url || '')}">${esc(o.title)}<span>${o.page >= 0 ? esc(label(o.page)) : ''}</span></button>`).join('');
  }
  $('nv-toc').addEventListener('click', (e) => {
    const b = e.target.closest('.nv-toc-item'); if (!b) return; const p = parseInt(b.dataset.p, 10);
    if (p >= 0) { hide('nav-sheet'); goPage(p); } else if (/^https?:/i.test(b.dataset.u)) window.open(b.dataset.u, '_blank', 'noopener'); else A.toast('This entry has no page.');
  });
  function setTab(t, auto) {
    for (const b of document.querySelectorAll('#nv-tabs button')) b.classList.toggle('on', b.dataset.t === t);
    $('nv-toc').classList.toggle('hidden', t !== 'toc'); $('nv-pages').classList.toggle('hidden', t !== 'pages'); $('nv-bm').classList.toggle('hidden', t !== 'bm');
    if (t === 'toc') loadToc(auto); else if (t === 'pages') buildThumbs(); else renderBm();
  }
  $('nv-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setTab(b.dataset.t); });
  $('nv-close').onclick = () => hide('nav-sheet');
  $('nav-sheet').addEventListener('click', (e) => { if (e.target === $('nav-sheet')) hide('nav-sheet'); });
  $('nv-jump').addEventListener('submit', (e) => { e.preventDefault(); const n = parseInt($('nv-page').value, 10); if (!(n >= 1 && n <= src.count)) return A.toast(`Enter a page from 1 to ${src.count}.`); hide('nav-sheet'); goPage(n - 1); });

  let thumbEpoch = 0, thumbQ = [], thumbBusy = false, thumbSrc = null;
  function buildThumbs() {
    const box = $('nv-pages'), my = ++thumbEpoch, s = src, p0 = curPage(); thumbQ = []; thumbSrc = s; box.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < s.count; i++) { const b = document.createElement('button'); b.className = 'th' + (i === p0 ? ' on' : ''); b.dataset.i = String(i); b.innerHTML = `<div class="box"></div>${esc(label(i))}`; frag.appendChild(b); }
    box.appendChild(frag);
    const io = new IntersectionObserver((es) => { for (const en of es) if (en.isIntersecting) { io.unobserve(en.target); thumbQ.push(en.target); } pumpThumbs(my, s); }, { root: $('nav-sheet').querySelector('.sheet-card'), rootMargin: '300px' });
    for (const b of box.children) io.observe(b);
    const on = box.children[p0]; if (on) setTimeout(() => on.scrollIntoView({ block: 'center' }), 60);
  }
  async function pumpThumbs(my, s) {
    if (thumbBusy) return; thumbBusy = true;
    try {
      while (thumbQ.length && my === thumbEpoch && src === s) {
        const b = thumbQ.shift(), i = parseInt(b.dataset.i, 10);
        try {
          const c = await s.render(i, 220); if (my !== thumbEpoch || src !== s) break;
          if (A.mode === 'viewer' && A.viewer.theme === 'night') c.style.filter = 'invert(.9) hue-rotate(180deg)';
          b.querySelector('.box').replaceChildren(c);
        } catch (e) { /* skip */ }
      }
    } finally { thumbBusy = false; if (thumbQ.length && src && src === thumbSrc) pumpThumbs(thumbEpoch, src); else if (src !== thumbSrc) thumbQ = []; }   // the pictures of a closed book are dropped; without this the queue called itself without end
  }
  $('nv-pages').addEventListener('click', (e) => { const b = e.target.closest('.th'); if (b) { hide('nav-sheet'); goPage(parseInt(b.dataset.i, 10)); } });

  function renderBm() {
    const list = bms().sort((a, b) => a.page - b.page);
    $('nv-bmlist').innerHTML = list.length ? list.map((b) => `<div class="hl-item" data-p="${b.page}" style="--c:#7482f5"><i></i><div><small>Page ${esc(label(b.page))}</small><p>${esc(b.note || 'Bookmark')}</p></div><button data-del="${b.page}" aria-label="Delete bookmark"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button></div>`).join('') : '<p class="note">No bookmarks yet. Open the page you want to keep and press the button above.</p>';
  }
  $('nv-addbm').onclick = () => {
    const p = curPage(), list = bms(); if (list.some((b) => b.page === p)) return A.toast('This page is already bookmarked.', 1600);
    list.push({ page: p, note: 'Bookmark · ' + new Date().toLocaleDateString(), t: Date.now() }); A.store.set('bm.' + rec.id, list); renderBm(); A.toast('Bookmarked page ' + label(p), 1400);
  };
  $('nv-bmlist').addEventListener('click', (e) => {
    const d = e.target.closest('[data-del]'); if (d) { e.stopPropagation(); A.store.set('bm.' + rec.id, bms().filter((b) => b.page !== parseInt(d.dataset.del, 10))); renderBm(); return; }
    const it = e.target.closest('.hl-item'); if (it) { hide('nav-sheet'); goPage(parseInt(it.dataset.p, 10)); }
  });
  $('o-nav').onclick = () => openNav();

  // ---- rotate / keep awake -------------------------------------------------------------------------
  $('o-rotate').onclick = () => {
    if (A.mode !== 'viewer' || !rec) return; hide('opts-sheet'); const r = ((A.viewer.rot || 0) + 90) % 360; A.viewer.setRotation(r); A.store.set('rot.' + rec.id, r);
    $('o-rot-d').textContent = r ? `Rotated ${r}°. Tap again to keep turning. Highlighting is paused while rotated.` : 'Turn the whole document by 90°. Highlighting is paused while rotated.';
    A.toast(r ? `Rotated ${r}°` : 'Back to the original orientation', 1200);
  };
  const awake = () => A.store.get('awake', true);
  const applyAwake = () => { try { window.LumenNative && window.LumenNative.keepAwake(!!A.current && awake()); } catch (e) { /* not in the app */ } };
  applyAwake(); L.applyAwake = applyAwake;   // only a book keeps the screen on, not the library
  { const po = A.hooks.opened, pc = A.hooks.closed; A.hooks.opened = (...a) => { if (po) po(...a); applyAwake(); }; A.hooks.closed = (...a) => { if (pc) pc(...a); setTimeout(applyAwake, 0); }; }
  const full = () => A.store.get('immersive', false);
  const applyFull = () => { try { window.LumenNative && window.LumenNative.setImmersive && window.LumenNative.setImmersive(full()); } catch (e) { /* not in the app */ } };
  applyFull();
  const syncFull = () => { if ($('o-full')) $('o-full').checked = full(); if ($('s-full')) $('s-full').checked = full(); };
  if ($('o-full')) $('o-full').onchange = (e) => { A.store.set('immersive', e.target.checked); applyFull(); syncFull(); };
  if ($('s-full')) $('s-full').onchange = (e) => { A.store.set('immersive', e.target.checked); applyFull(); syncFull(); };
  syncFull();
  $('o-awake').onchange = (e) => { A.store.set('awake', e.target.checked); applyAwake(); };
  for (const b of document.querySelectorAll('.js-opts')) b.addEventListener('click', () => { $('o-awake').checked = awake(); if ($('o-full')) $('o-full').checked = full(); const r = A.viewer ? A.viewer.rot : 0; $('o-rot-d').textContent = r ? `Rotated ${r}°. Tap again to keep turning. Highlighting is paused while rotated.` : 'Turn the whole document by 90°. Highlighting is paused while rotated.'; });
  A.jumpTo = jump; document.addEventListener('click', (e) => { const b = e.target.closest('#back-pill'); if (!b) return; const p = +b.dataset.p; hidePill(); jump(p); });
  { const pc = A.hooks.closed; A.hooks.closed = () => { if (pc) pc(); hidePill(); }; }
  A.search = { run: (q, o) => { sopts = Object.assign({ cs: false, word: false }, o); $('sr-q').value = q; return runSearch(q); }, focus: focusMatch, get matches() { return matches; }, openNav, setTab, get outline() { return outline; } };
})();
