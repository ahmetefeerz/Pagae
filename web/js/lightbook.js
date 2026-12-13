/* Pagae 1.3: the opening light (native, see lightbook/ in the Android app). The page tells the app when the library can be
 * shown, so the light hands over to a ready screen; Settings → Sound holds its on/off switch (it plays no sound). */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  const nat = () => window.LumenNative || null, has = (fn) => { try { return !!(nat() && typeof nat()[fn] === 'function'); } catch (e) { return false; } };
  // ready: the library has drawn once (two frames after, so it is on screen when the light lifts)
  let told = false; const tell = () => { if (told || !has('appReady')) return; told = true; requestAnimationFrame(() => requestAnimationFrame(() => { try { nat().appReady(); } catch (e) { /* gone */ } })); };
  const prev = A.hooks.shelf; A.hooks.shelf = (b) => { if (prev) prev(b); tell(); };
  setTimeout(tell, 2500);   // whatever happens, the light does not wait for the library longer than this
  if (!has('introPrefs')) return;
  let cur = { anim: true }; try { cur = Object.assign(cur, JSON.parse(nat().introPrefs(-1, -1) || '{}')); } catch (e) { /* defaults */ }
  const at = $('s-test'); if (!at) return;
  const box = document.createElement('div');
  box.innerHTML = `<label class="row switch"><div><strong>${T('Opening light', 'Açılış ışığı')}</strong><p>${T('A little book opens and light rises from its pages when Pagae starts. A tap skips it.', 'Pagae açılırken küçük bir kitap açılır ve sayfalarından ışık yükselir. Dokununca geçilir.')}</p></div><input id="lb-anim" type="checkbox"></label>`;
  at.after(box);
  const a = $('lb-anim'); a.checked = !!cur.anim;
  a.onchange = () => { try { nat().introPrefs(a.checked ? 1 : 0, 0); } catch (e) { /* gone */ } };
})();
