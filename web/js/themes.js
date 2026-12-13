/* Lumen themes: the room/table behind the book, the cover cloth and the paper tone.
 * Built-ins + user themes (custom colours and/or an imported background image), kept in IndexedDB. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const rgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
  const T = (id, name, inner, outer, glow, cloth, paper) => ({ id, name, builtin: true, env: { inner, outer, glow }, cloth, paper: paper || [1, 1, 1], dim: 0.3 });
  /** a desk theme: a baked desk picture (web/assets/desk/<name>.webp) plus colours for the swatch and the fallback */
  const D = (id, name, inner, outer, cloth, paper) => ({ id, name, builtin: true, desk: 'assets/desk/' + id.slice(5) + '.webp', env: { inner, outer, glow: inner.map((v) => v * 0.08) }, cloth, paper: paper || [1, 1, 1], dim: 0.12 });
  /** the desk picture of a built-in desk theme as an ImageBitmap, or null (no picture, offline asset missing, old WebView) */
  L.deskPicture = async function (t) {
    if (!t || !t.desk) return null;
    try { const r = await fetch(t.desk); if (!r.ok) return null; return await createImageBitmap(await r.blob()); } catch (e) { return null; }
  };
  L.THEMES = [
    T('walnut', 'Walnut Study', [0.190, 0.150, 0.112], [0.016, 0.014, 0.015], [0.020, 0.015, 0.010], [0.230, 0.150, 0.098]),
    T('midnight', 'Midnight', [0.075, 0.095, 0.200], [0.008, 0.010, 0.030], [0.020, 0.030, 0.085], [0.100, 0.130, 0.290], [0.965, 0.975, 1.0]),
    T('forest', 'Forest Library', [0.085, 0.165, 0.105], [0.008, 0.025, 0.014], [0.010, 0.030, 0.015], [0.065, 0.200, 0.120], [1.0, 1.0, 0.965]),
    T('rosewood', 'Rosewood', [0.260, 0.100, 0.115], [0.030, 0.010, 0.014], [0.040, 0.010, 0.015], [0.380, 0.100, 0.150], [1.0, 0.975, 0.965]),
    T('slate', 'Slate Studio', [0.205, 0.215, 0.235], [0.028, 0.030, 0.036], [0.015, 0.016, 0.020], [0.160, 0.170, 0.195]),
    T('parchment', 'Sepia Parchment', [0.300, 0.215, 0.115], [0.040, 0.025, 0.012], [0.030, 0.020, 0.008], [0.350, 0.215, 0.100], [1.0, 0.925, 0.790]),
    T('ocean', 'Ocean Dusk', [0.050, 0.200, 0.260], [0.005, 0.020, 0.035], [0.010, 0.035, 0.055], [0.050, 0.280, 0.340], [0.965, 0.99, 1.0]),
    T('neon', 'Neon Night', [0.220, 0.060, 0.300], [0.010, 0.005, 0.030], [0.100, 0.020, 0.160], [0.300, 0.050, 0.350], [0.98, 0.96, 1.0]),
    // 2.5: real desk surfaces, baked from the Blender scene in experimental/blender-pipeline (procedural materials, Cycles).
    // The picture is the room behind the book; the colours stay as the fallback when it cannot be loaded and for the swatch.
    D('desk-walnut', 'Walnut Desk', [0.150, 0.092, 0.058], [0.020, 0.012, 0.008], [0.230, 0.150, 0.098]),
    D('desk-oak', 'Oak Desk', [0.420, 0.290, 0.160], [0.080, 0.050, 0.025], [0.200, 0.120, 0.070], [1, 0.975, 0.93]),
    D('desk-espresso', 'Espresso Desk', [0.070, 0.045, 0.032], [0.010, 0.006, 0.005], [0.300, 0.090, 0.080]),
    D('desk-matte', 'Black Matte Desk', [0.060, 0.058, 0.060], [0.008, 0.008, 0.009], [0.140, 0.140, 0.150]),
    D('desk-marble', 'White Marble', [0.700, 0.690, 0.670], [0.200, 0.195, 0.190], [0.100, 0.130, 0.290]),
    D('desk-neutral', 'Linen Desk', [0.360, 0.335, 0.300], [0.070, 0.065, 0.058], [0.250, 0.220, 0.180], [1, 0.975, 0.93]),
  ];
  L.THEME_DEFAULT = L.THEMES[0];
  L.PAPER_TONES = { white: [1, 1, 1], ivory: [1, 0.975, 0.93], sepia: [1, 0.925, 0.79], cool: [0.96, 0.98, 1.0] };
  L.themeColors = { rgb, hex };

  // custom themes in their own IndexedDB
  const open = (() => { let p; return () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('lumen-themes', 1); r.onupgradeneeded = () => r.result.createObjectStore('themes', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); })();
  const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction('themes', mode), q = fn(t.objectStore('themes')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
  L.customThemes = { all: () => tx('readonly', (s) => s.getAll()).catch(() => []), put: (t) => tx('readwrite', (s) => s.put(t)), del: (id) => tx('readwrite', (s) => s.delete(id)) };

  /** Prepare an uploaded image: downscale (keeps memory low on phones) and optionally blur. */
  L.prepareBackground = async function (blob, blur) {
    const bmp = await createImageBitmap(blob), max = 1600, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(bmp.width * k)); c.height = Math.max(2, Math.round(bmp.height * k));
    const g = c.getContext('2d'); if (blur) g.filter = 'blur(' + Math.round(c.width / 90) + 'px)';
    g.drawImage(bmp, -c.width * 0.02, -c.height * 0.02, c.width * 1.04, c.height * 1.04); bmp.close && bmp.close();
    const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88)); return { blob: out, canvas: c };
  };
  /** Turn a stored custom theme into {theme, bg} for the engine. */
  L.resolveTheme = async function (rec) {
    if (!rec) return { theme: L.THEME_DEFAULT, bg: null };
    const theme = { id: rec.id, name: rec.name, env: rec.env, cloth: rec.cloth, paper: rec.paper, dim: rec.dim };
    let bg = null; if (rec.image) { try { bg = await createImageBitmap(rec.image); } catch (e) { bg = null; } }
    return { theme, bg };
  };
})();
