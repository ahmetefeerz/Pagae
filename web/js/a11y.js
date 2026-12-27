/* Accessibility: reduce motion, large text and high contrast (saved), plus keyboard shortcuts in the PDF viewer.
   Shortcuts: + / - zoom, 0 fit width, F full screen, Esc leaves it, [ and ] previous / next page. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), KEY = 'lumen.a11y', root = document.documentElement;
  let c = { rm: null, big: false, hc: false };
  try { Object.assign(c, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* defaults */ }
  const sysRm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const rm = () => (c.rm === null ? sysRm() : !!c.rm);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* ignore */ } };
  function apply() {
    root.classList.toggle('rm', rm()); root.classList.toggle('bigtext', !!c.big); root.classList.toggle('hc', !!c.hc);
    $('s-rm').checked = rm(); $('s-big').checked = !!c.big; $('s-hc').checked = !!c.hc;
  }
  $('s-rm').onchange = (e) => { c.rm = e.target.checked; save(); apply(); };
  $('s-big').onchange = (e) => { c.big = e.target.checked; save(); apply(); };
  $('s-hc').onchange = (e) => { c.hc = e.target.checked; save(); apply(); };
  apply();
  // the phone's own text size (Android zooms the text of the page): from about 1.6 the narrow bars need another layout
  { const t = document.createElement('i'); t.style.cssText = 'position:absolute;visibility:hidden;font-size:20px'; document.body.appendChild(t); const k = parseFloat(getComputedStyle(t).fontSize) / 20; t.remove(); root.classList.toggle('hugetext', k > 1.55); L.textZoom = k; }
  L.a11y = { get reduceMotion() { return rm(); } };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const v = A.mode === 'viewer' ? A.viewer : null; if (!v || $('viewer').classList.contains('hidden') || document.querySelector('.sheet:not(.hidden)')) return;
    const k = e.key;
    if (k === '+' || k === '=') { v.setZoom(v.zoom * 1.15); e.preventDefault(); }
    else if (k === '-' || k === '_') { v.setZoom(v.zoom / 1.15); e.preventDefault(); }
    else if (k === '0') { v.fit('width'); e.preventDefault(); }
    else if (k === 'f' || k === 'F') { if (L.vview) L.vview.toggle(); e.preventDefault(); }
    else if (k === ']') { v.step(1); e.preventDefault(); } else if (k === '[') { v.step(-1); e.preventDefault(); }
  });
})();
