/* Viewer view controls: page layout (continuous / one page / two pages + cover), fit width / fit page / real size / custom zoom,
   and full-screen reading (double-tap a page, or Esc / Back to leave). Everything is remembered. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en) => L.i18n.t(en);
  const sheet = $('view-sheet'); let fs = false;
  const nativeImm = (on) => { try { if (window.LumenNative && LumenNative.setImmersive) LumenNative.setImmersive(!!on); } catch (e) { /* not in the app */ } };
  const prefImm = () => A.store.get('immersive', false);
  const inViewer = () => A.mode === 'viewer' && A.viewer;
  function setFull(on) {
    on = !!on; if (on === fs || (on && !inViewer())) return;
    fs = on; const v = A.viewer, root = $('viewer'), d = on ? -62 : 62;
    root.classList.toggle('fs', on);
    if (v) { v._topsCache = null; v.scroll.scrollTop += d; v._plan(); }
    nativeImm(on || prefImm());
    if (on) A.toast(T('Full screen. Double-tap to leave.'), 1800);
  }
  const toggle = () => setFull(!fs);
  function syncSheet() {
    const v = A.viewer; if (!v) return;
    for (const b of document.querySelectorAll('#vw-layout button')) b.classList.toggle('on', b.dataset.l === v.layout);
    $('vw-cover').checked = !!v.cover; $('vw-cover').disabled = v.layout !== 'two';
    const pc = Math.max(25, Math.min(400, v.zoomPct())); $('vw-zoom').value = pc; $('vw-pct').textContent = v.zoomPct() + '%';
  }
  const openSheet = () => { $('opts-sheet').classList.add('hidden'); syncSheet(); sheet.classList.remove('hidden'); };
  const closeSheet = () => sheet.classList.add('hidden');
  $('o-view').onclick = openSheet; $('vw-close').onclick = closeSheet;
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
  $('vw-layout').onclick = (e) => {
    const b = e.target.closest('button'); if (!b || !inViewer()) return;
    L.prefs.set('vlayout', b.dataset.l); A.viewer.setLayout(b.dataset.l, L.prefs.get('vcover', false)); syncSheet();
  };
  $('vw-cover').onchange = (e) => { L.prefs.set('vcover', e.target.checked); if (inViewer()) A.viewer.setLayout(A.viewer.layout, e.target.checked); };
  $('vw-fit').onclick = (e) => { const b = e.target.closest('button'); if (!b || !inViewer()) return; A.viewer.fit(b.dataset.f); setTimeout(syncSheet, 60); };
  $('vw-zoom').oninput = (e) => { if (!inViewer()) return; A.viewer.setPct(+e.target.value); $('vw-pct').textContent = A.viewer.zoomPct() + '%'; };
  $('vw-full').onclick = () => { closeSheet(); setFull(true); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fs) { setFull(false); e.preventDefault(); } });
  for (const b of document.querySelectorAll('.js-opts')) b.addEventListener('click', () => { document.body.classList.toggle('viewer-on', A.mode === 'viewer'); });
  const po = A.hooks.opened, pc = A.hooks.closed;
  A.hooks.opened = (...a) => {
    if (po) po(...a);
    if (A.mode === 'viewer' && A.viewer) { A.viewer.setLayout(L.prefs.get('vlayout', 'cont'), L.prefs.get('vcover', false)); }
  };
  A.hooks.closed = (...a) => { if (pc) pc(...a); if (fs) { fs = false; $('viewer').classList.remove('fs'); nativeImm(prefImm()); } closeSheet(); };
  L.vview = { toggle, set: setFull, sync: syncSheet, get on() { return fs; }, onBack() { if (!sheet.classList.contains('hidden')) { closeSheet(); return true; } if (fs) { setFull(false); return true; } return false; } };
})();
