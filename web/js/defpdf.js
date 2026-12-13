/* Default PDF app: Android never lets an app make itself the default, so we explain it once after the first PDF
   and offer a button that opens the phone's default-apps screen. Also reachable from Settings. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), KEY = 'lumen.defpdf';
  const get = () => { try { return localStorage.getItem(KEY); } catch (e) { return '1'; } };
  const set = () => { try { localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ } };
  const show = () => $('def-sheet').classList.remove('hidden');
  const hide = () => $('def-sheet').classList.add('hidden');
  const go = () => {
    hide(); set();
    try { if (window.LumenNative && LumenNative.openDefaultApps) { LumenNative.openDefaultApps(); return; } } catch (e) { /* fall through */ }
    A.toast(L.i18n.t('Open any PDF from Files, pick Pagae and tap Always.'));
  };
  $('def-go').onclick = go; $('def-close').onclick = () => { hide(); set(); }; $('def-later').onclick = () => { hide(); set(); };
  const sb = $('s-defpdf'); if (sb) sb.onclick = () => { $('sheet').classList.add('hidden'); show(); };
  const po = A.hooks.opened;
  A.hooks.opened = (...a) => {
    if (po) po(...a);
    if (get()) return;
    setTimeout(() => {
      const c = A.current; if (!c || c.type !== 'pdf' || get()) return;
      let g = null; try { g = localStorage.getItem('lumen.guide'); } catch (e) { /* ignore */ }
      if (g && String(c.id) === g) return;
      const ms = $('mode-sheet'); if (ms && !ms.classList.contains('hidden')) return;
      show();
    }, 2500);
  };
})();
