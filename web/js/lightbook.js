/* The opening film (native, see lightbook/ in the Android app). The page tells the app when its first screen can be shown, so the film hands
 * over to a ready screen, and the app tells the page when the film lets go (Lumen.onOpened): then the books come out of the dark.
 * Settings → Sound holds its on/off switch (it plays no sound). */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  const nat = () => window.LumenNative || null, has = (fn) => { try { return !!(nat() && typeof nat()[fn] === 'function'); } catch (e) { return false; } };
  // ready: the library has drawn once (two frames after, so it is on screen when the light lifts)
  let told = false; const tell = () => { if (told || !has('appReady')) return; told = true; const loaded = document.readyState === 'loading' ? new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true })) : Promise.resolve();
    Promise.race([loaded.then(() => L.hub && L.hub.first).catch(() => 0), new Promise((r) => setTimeout(r, 2200))]).then(() => requestAnimationFrame(() => requestAnimationFrame(() => { try { nat().appReady(); } catch (e) { /* gone */ } }))); };
  try { if (has('openingShows') && nat().openingShows() && L.homeStage) L.homeStage.wait(true); } catch (e) { /* an older app */ }
  L.onOpened = () => { if (L.homeStage) L.homeStage.arrive(); const s = $('shelf'); if (s && s.offsetParent) { s.classList.add('arrive'); setTimeout(() => s.classList.remove('arrive'), 1500); } };
  const prev = A.hooks.shelf; A.hooks.shelf = (b) => { if (prev) prev(b); tell(); };
  setTimeout(tell, 2500);   // whatever happens, the light does not wait for the library longer than this
  if (!has('introPrefs')) return;
  let cur = { anim: true }; try { cur = Object.assign(cur, JSON.parse(nat().introPrefs(-1, -1) || '{}')); } catch (e) { /* defaults */ }
  const at = $('s-test'); if (!at) return;
  const box = document.createElement('div');
  box.innerHTML = `<label class="row switch"><div><strong>${T('Opening film', 'Açılış filmi')}</strong><p>${T('When Pagae starts, a book opens and its pages fly to the black hole. A tap skips it.', 'Pagae açılırken bir kitap açılır ve sayfaları kara deliğe uçar. Dokununca geçilir.')}</p></div><input id="lb-anim" type="checkbox"></label>`;
  at.after(box);
  const a = $('lb-anim'); a.checked = !!cur.anim;
  a.onchange = () => { try { nat().introPrefs(a.checked ? 1 : 0, 0); } catch (e) { /* gone */ } };
})();
