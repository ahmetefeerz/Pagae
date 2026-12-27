/* Default PDF app: Android never lets an app make itself the default, so we explain it once, back in the library after the second PDF (3.1; it used to come up over the first book while it opened)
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
  const po = A.hooks.opened, pc = A.hooks.closed, NK = 'lumen.defpdf.n'; let n = 0; try { n = +localStorage.getItem(NK) || 0; } catch (e) { /* ignore */ }
  A.hooks.opened = (...a) => {
    if (po) po(...a); const c = A.current; if (get() || !c || c.type !== 'pdf') return;
    let g = null; try { g = localStorage.getItem('lumen.guide'); } catch (e) { /* ignore */ }
    if (g && String(c.id) === g) return; n++; try { localStorage.setItem(NK, n); } catch (e) { /* ignore */ }
  };
  A.hooks.closed = (...a) => {
    if (pc) pc(...a); if (get() || n < 2) return;
    setTimeout(() => { if (!get() && !A.current && !document.querySelector('.sheet:not(.hidden)') && (!L.hub || !L.hub.tab || L.hub.tab === 'home' || L.hub.tab === 'library')) show(); }, 900);
  };
})();
