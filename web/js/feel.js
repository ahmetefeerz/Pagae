/* Pagae 4.6 - objects and touch (see css/feel.css). Nothing here runs by itself: a film plays once when its tab is chosen, a tick is given
 * when a finger asks for something. */
(() => {
  'use strict';
  const L = window.Lumen, root = document.documentElement;
  const calm = () => root.classList.contains('rm') || root.dataset.gfx === 'lite', get = (k, d) => (L.app && L.app.store ? L.app.store.get(k, d) : d);
  /** the picture of a thing; the words next to it say what it is, so it is hidden from screen readers */
  const ob = (name, film) => `<x-ob class="${film ? `om om-${name}` : 'ob-' + name}" aria-hidden="true"></x-ob>`;

  // ---- the short films -------------------------------------------------------------------------------------------------------------
  const END = 11, running = new WeakMap();
  const put = (el, k) => el.style.setProperty('--of', k);
  /** plays the film of an object to its end, or back to rest. ms is the length of the whole film */
  function film(el, on, ms = 360) {
    const was = running.get(el); if (was) cancelAnimationFrame(was.raf);
    const to = on ? END : 0, from = +(el.style.getPropertyValue('--of') || 0); if (from === to) return; if (calm()) { put(el, to); running.delete(el); return; }
    const st = { raf: 0 }, t0 = performance.now(), len = ms * Math.abs(to - from) / END; running.set(el, st);
    const step = (t) => { const u = Math.min(1, Math.max(0, (t - t0) / len)), e = 1 - (1 - u) * (1 - u); put(el, Math.round(from + (to - from) * e)); if (u < 1 && el.isConnected) st.raf = requestAnimationFrame(step); else running.delete(el); };
    st.raf = requestAnimationFrame(step);
  }
  const nav = document.getElementById('bnav');
  if (nav) {
    for (const b of nav.querySelectorAll('button[data-t]')) { const s = b.querySelector('svg'), n = b.dataset.t; if (s && ['home', 'library', 'efai', 'create', 'social'].includes(n)) s.outerHTML = ob(n, true); }
    const see = () => { for (const b of nav.querySelectorAll('button[data-t]')) { const o = b.querySelector('x-ob'); if (o) film(o, b.classList.contains('on'), b.dataset.t === 'efai' ? 620 : 360); } };
    for (const o of nav.querySelectorAll('button.on x-ob')) put(o, END);
    new MutationObserver(see).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  const SG = { basic: 'sliders', look: 'palette', read: 'doc', book: 'book', efai: 'efai', a11y: 'access', privacy: 'shield', lib: 'library' };
  for (const [k, n] of Object.entries(SG)) { const s = document.querySelector(`#sg-${k}>summary>.sg-ico`); if (s) s.outerHTML = ob(n); }

  const PF = { 'pf-account': 'social', 'pf-tour': 'film', 'pf-guide': 'info', 'btn-stats': 'chart', 'btn-lang': 'globe', 'pf-settings': 'settings', 'pf-support': 'heart' };
  for (const [k, n] of Object.entries(PF)) { const s = document.querySelector(`#${k}>svg`); if (s) s.outerHTML = ob(n); }

  // ---- touch -----------------------------------------------------------------------------------------------------------------------
  let last = 0;
  /** 0: a tick, 1: a thud. The app gives it without a permission and follows the touch setting of the phone; a browser may know vibrate() */
  function tick(kind = 0) {
    const now = performance.now(); if (!get('touchFeel', true) || now - last < 60) return; last = now;
    try { const n = window.PagaeNative || window.LumenNative; if (n && n.tick) n.tick(kind); else if (navigator.vibrate) navigator.vibrate(kind ? 14 : 6); } catch (e) { /* a phone without it */ }
  }
  const FIRM = '.bnav button,.btn.primary,.fab,.switch input,.seg button,.hb-acts button,.cr-kinds button';
  addEventListener('click', (e) => { if (e.isTrusted && e.target.closest) { const b = e.target.closest(FIRM); if (b && !b.disabled) tick(0); } }, { capture: true, passive: true });
  /** says on the button itself that it is done: a tick in the place of its picture */
  function done(b) { if (!b) return; b.classList.add('did'); clearTimeout(b._did); b._did = setTimeout(() => b.classList.remove('did'), 1300); }
  /** something was switched on: its picture answers once */
  function pop(b) { if (!b || calm()) return; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 420); }
  const sw = document.getElementById('s-touch'); if (sw) { const show = () => { sw.checked = get('touchFeel', true); }; show(); sw.addEventListener('change', () => { L.app.store.set('touchFeel', sw.checked); if (sw.checked) tick(0); }); }
  L.ob = ob; L.feel = { film, tick, done, pop };
})();
