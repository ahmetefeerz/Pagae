/* Welcome guide: on the very first launch a short illustrated PDF opens in the user's language (13 languages are bundled).
   It lives in the library like any book; the profile sheet has a "Welcome guide" row to open it again. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), KEY = 'lumen.guide';
  const get = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const set = (v) => { try { localStorage.setItem(KEY, v); } catch (e) { /* private mode */ } };
  async function open(force) {
    const code = L.i18n.code(), title = 'Pagae - ' + L.i18n.t('Welcome guide');
    const id = get();
    if (id && id !== '1') { try { const rec = await A.db.get(id); if (rec && !force) { await A.openFromLibrary(id); return; } } catch (e) { /* fall through and import again */ } }
    let blob = null;
    for (const c of [code, 'en']) { try { const r = await fetch('guide/guide_' + c + '.pdf'); if (r.ok) { blob = await r.blob(); break; } } catch (e) { /* try next */ } }
    if (!blob) return;
    const nid = await A.importBlob(blob, title + '.pdf'); if (nid) set(nid);
  }
  const row = $('pf-guide'); if (row) row.onclick = () => { $('prof-sheet').classList.add('hidden'); open(false); };
  // first launch only: nothing stored yet and an empty library
  setTimeout(async () => {
    if (get() !== null || (L.onboard && L.onboard.willRun())) return;
    try { const all = await A.db.all(); if (all && all.length) { set('1'); return; } } catch (e) { return; }
    set('1'); open(true);
  }, 700);
  L.guide = { open };
})();
