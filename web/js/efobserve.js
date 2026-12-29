/* Pagae 5.0 - Cosmic Collection: the observatory, where the ten black holes are looked at and chosen.
 *
 * One of them fills the screen; a swipe or the row of small pictures below leads to the next. At first only its name and what kind it is are to be read. What is known about
 * it, what is made up for the picture, the sources and the text of the guide wait in a sheet that opens on a tap. The moving picture is a film of our own engine
 * (tools/efai_universe/film.js); only the one that is looked at is loaded, and none with reduced motion. The scene behind Efai rests meanwhile. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, K = L.efaiSky, G = L.efaiGuide, AT = L.EfaiAtlas, T = (en, tr) => L.i18n.t(en, tr), e = (s) => A.esc(s), DIR = 'assets/efai/', IDS = AT.IDS, C = L.EfaiCosmos;
  let box = null, rail = null, on = false, cur = '', deep = false, back = null, watch = 0;
  const I = { x: 'M6 6l12 12M18 6L6 18', go: 'M5 12h13M12.500 6.500L18 12l-5.500 5.500', eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5z', wave: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 10.500v3', voice: 'M5 5h14v10.500H11L7 19v-3.500H5zM9 9.200h6M9 12h4', info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 11v5.500M12 7.500v.1', down: 'M6 9l6 6 6-6', stop: 'M7 7h10v10H7z', pause: 'M8.500 6v12M15.500 6v12' };
  const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`, $q = (s) => box.querySelector(s), pane = (id) => box.querySelector(`.obsy-p[data-id="${id}"]`);
  const act = (x, k, name, cls) => `<button type="button" data-o="${x}" class="${cls || ''}">${svg(k)}<span>${e(name)}</span></button>`;
  const LEN = () => [['q', T('Short', 'Kısa')], ['s', T('Normal', 'Normal')], ['d', T('Long', 'Uzun')]];

  function draw() {
    box.innerHTML = `<header class="obsy-top"><button type="button" class="obsy-ic" data-o="close" aria-label="${e(T('Close', 'Kapat'))}">${svg('x')}</button><h1>${e(T('Observatory', 'Gözlemevi'))}</h1><div class="obsy-look" role="radiogroup" aria-label="${e(T('How the scene is shown', 'Sahnenin gösterimi'))}"><button type="button" role="radio" data-truth="">${e(T('Cinematic', 'Sinematik'))}</button><button type="button" role="radio" data-truth="1">${e(T('Scientific', 'Bilimsel'))}</button></div></header>
<div class="obsy-stage" tabindex="-1">${IDS.map((id) => { const d = AT.get(id), [a, b, t] = AT.accent(id).dark; return `<section class="obsy-p" data-id="${id}" style="--a:${a};--b:${b};--t:${t}" aria-label="${e(d.name)}"><i class="obsy-pic" style="background-image:url(${DIR}still-${id}.webp)"></i><div class="obsy-w"><h2 dir="ltr">${e(d.name)}</h2><p class="obsy-s">${e(d.sub)}</p><p class="obsy-k">${e(d.kind)}${d.mass ? `<br>${e(d.mass)}` : ''}</p></div></section>`; }).join('')}</div>
<div class="obsy-low"><div class="obsy-acts"><button type="button" class="obsy-go" data-o="go"></button>${act('sound', 'wave', T('Sound', 'Ses'))}${act('guide', 'voice', T('Guide', 'Rehber'))}${act('more', 'info', T('Details', 'Ayrıntı'))}</div>
<div class="obsy-rail" role="tablist" aria-label="${e(T('Black holes', 'Kara delikler'))}">${IDS.map((id) => `<button type="button" role="tab" data-id="${id}" aria-label="${e(AT.get(id).name)}"><i style="background-image:url(${DIR}still-${id}.webp)"></i></button>`).join('')}</div></div>
<section class="obsy-sheet hidden" aria-live="polite"></section>`;
    rail = $q('.obsy-stage'); let t = 0; rail.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(settle, 90); }, { passive: true });
  }
  const wide = () => rail.clientWidth || 1, at = () => { const r = rail.getBoundingClientRect(); let b = IDS[0], n = 1e9; for (const id of IDS) { const d = Math.abs(pane(id).getBoundingClientRect().left - r.left); if (d < n) { n = d; b = id; } } return b; };
  function settle() { if (on) pick(at()); }
  function to(id, jump) { const p = pane(id), r = rail.getBoundingClientRect(), d = p.getBoundingClientRect().left - r.left; if (Math.abs(d) > 2) rail.scrollTo({ left: rail.scrollLeft + d, behavior: jump || K.calm() || Math.abs(d) > 1.5 * wide() ? 'instant' : 'smooth' }); if (jump || Math.abs(d) <= 2 || Math.abs(d) > 1.5 * wide()) pick(id); }
  /** this one is looked at: its film is loaded, every other film is given back */
  function pick(id) {
    const same = cur === id; cur = id; for (const p of box.querySelectorAll('.obsy-p')) { const own = p.dataset.id === id, v = p.querySelector('video'); p.inert = !own; if (!own && v) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); p.classList.remove('live'); } }
    if (!same) { K.sound.sample(''); if (G.active && G.id !== id) G.stop(); } const p = pane(id); box.style.cssText = p.style.cssText;
    if (!K.calm() && !p.querySelector('video')) { const v = document.createElement('video'); Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', disablePictureInPicture: true, src: `${DIR}film-${id}.webm` }); v.setAttribute('aria-hidden', 'true'); v.addEventListener('playing', () => p.classList.add('live'), { once: true }); p.querySelector('.obsy-pic').after(v); const r = v.play(); if (r) r.catch(() => { /* the still picture stays */ }); }
    for (const b of box.querySelectorAll('.obsy-rail button')) { const y = b.dataset.id === id; b.setAttribute('aria-selected', y); b.tabIndex = y ? 0 : -1; if (y && !same) { const r = b.parentElement; r.scrollTo({ left: b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2, behavior: K.calm() ? 'instant' : 'smooth' }); } }
    marks(); if (deep && !same) sheet();
  }
  function marks() {
    if (!on) return; for (const b of box.querySelectorAll('[data-truth]')) b.setAttribute('aria-checked', !!b.dataset.truth === K.truth); for (const b of box.querySelectorAll('.obsy-rail button')) b.classList.toggle('in', b.dataset.id === K.theme);
    const g = $q('.obsy-go'), here = K.theme === cur; g.innerHTML = svg(here ? 'eye' : 'go') + `<span>${e(here ? T('Explore', 'Keşfet') : T('Travel there', 'Oraya git'))}</span>`;
    const d = K.sound.demo, s = $q('[data-o=sound]'), mine = !!(d && d.id === cur); s.setAttribute('aria-pressed', mine); s.innerHTML = svg(mine ? 'stop' : 'wave') + `<span>${e(T('Sound', 'Ses'))}</span>`; const q = $q('.obsy-acts [data-o=guide]'), p = G.playing && G.id === cur; q.setAttribute('aria-pressed', p); q.innerHTML = svg(p ? 'pause' : 'voice') + `<span>${e(T('Guide', 'Rehber'))}</span>`; $q('[data-o=more]').setAttribute('aria-expanded', deep);
  }

  // ---- all that is known ----------------------------------------------------------------------------------------------------------------------------
  const flag = (k, n, note) => `<label class="efp-f"><span><b>${e(n)}</b>${note ? `<em>${e(note)}</em>` : ''}</span><input type="checkbox" role="switch" data-gs="${k}"${G.set[k] ? ' checked' : ''}></label>`;
  function guideBox() { const own = G.FILES_OWN(); return `<div class="obsy-g"><div class="efp-q" role="radiogroup" aria-label="${e(T('Length', 'Uzunluk'))}">${LEN().map(([k, n]) => `<button type="button" role="radio" data-len="${k}" aria-checked="${G.set.len === k}" class="${G.set.len === k ? 'on' : ''}">${e(n)}</button>`).join('')}</div>${act('guide', 'voice', T('Listen', 'Dinle'), 'obsy-b')}<details class="obsy-tx"><summary>${e(T('Read the text', 'Metni oku'))}${svg('down')}</summary><div dir="ltr"></div></details>
<label class="efp-r"><span><b>${e(T('Volume of the guide', 'Rehberin ses düzeyi'))}</b><output>${Math.round(G.set.vol * 100)}%</output></span><input type="range" data-gs="vol" min="0.1" max="1" step="0.05" value="${G.set.vol}" aria-label="${e(T('Volume of the guide', 'Rehberin ses düzeyi'))}"></label>${flag('silent', T('Text only, no voice', 'Ses yok, yalnızca metin'))}${flag('on', T('Introduce new places by itself', 'Yeni yerleri kendiliğinden tanıt'), T('Off at first. When it is on, the short text plays once, the first time you travel somewhere.', 'Başlangıçta kapalıdır. Açıkken, bir yere ilk gidişinde kısa metin bir kez okunur.'))}${own ? '' : `<p class="obsy-n">${e(T('The guide speaks Turkish and English so far. In your language you hear English.', 'Rehber şimdilik Türkçe ve İngilizce konuşur. Diğer dillerde İngilizce duyulur.'))}</p>`}</div>`; }
  function sheet() {
    const s = $q('.obsy-sheet'), d = AT.get(cur), p = C.get(cur), v = C.viewOf(p, K.truth); deep = true; box.classList.add('deep'); s.classList.remove('hidden');
    const rows = [[T('Kind', 'Tür'), d.kind], [T('Mass', 'Kütle'), d.mass || T('Disputed, see below', 'Tartışmalı, aşağıya bak')], [T('Distance', 'Uzaklık'), d.far || T('Its light travelled for more than ten billion years', 'Işığı on milyar yıldan uzun süre yol aldı')]];
    if (!d.far && cur !== 'ton') rows.pop(); rows.push([T('Rotation in this scene', 'Bu sahnedeki dönüş'), new Intl.NumberFormat(L.i18n.code()).format(p.spin) + ' / 1'], [T('Seen from', 'Bakış açısı'), T('{0}° above the disk', 'Diskin {0}° üstünden').replace('{0}', Math.round(v.incl))]);
    s.innerHTML = `<header><h2><bdi>${e(d.name)}</bdi></h2><button type="button" class="obsy-ic" data-o="less" aria-label="${e(T('Close details', 'Ayrıntıları kapat'))}">${svg('down')}</button></header>
<p class="obsy-about">${e(d.about)}</p><dl>${rows.map(([a, b]) => `<div><dt>${e(a)}</dt><dd>${e(b)}</dd></div>`).join('')}</dl>
<h3>${e(T('How to recognise it', 'Onu nasıl tanırsın'))}</h3><p>${e(d.look)}</p><div class="obsy-c" role="img" aria-label="${e(T('Colours of the scene', 'Sahnenin renkleri'))}">${d.swatch.map((c) => `<i style="background:${c}"></i>`).join('')}</div>
<h3>${e(T('What is not certain', 'Kesin olmayanlar'))}</h3><p>${e(d.open)}</p>
<h3>${e(T('The guide', 'Rehber'))}</h3>${guideBox()}
<h3>${e(T('Knowledge and picture', 'Bilgi ve görüntü'))}</h3>${AT.RULES().map((r) => `<p>${e(r)}</p>`).join('')}<p>${e(K.truth ? T('Scientific: calmer light and less glow, and the camera stands where the Earth would be, as far as that is known.', 'Bilimsel: ışık daha sakin, parıltı daha az. Kamera, bilindiği ölçüde Dünya’nın bulunduğu yönde durur.') : T('Cinematic: stronger colours and a camera position chosen for the picture.', 'Sinematik: renkler daha güçlü, kameranın yeri görüntü için seçilmiştir.'))}</p>
<h3>${e(T('Sources', 'Kaynaklar'))}</h3><ul>${d.src.map(([n, u]) => `<li><a href="${e(u)}" target="_blank" rel="noopener">${e(n)}</a></li>`).join('')}</ul><p class="obsy-n">${e(T('Checked on {0}', '{0} tarihinde kontrol edildi').replace('{0}', new Date(d.checked + 'T12:00').toLocaleDateString(L.i18n.code(), { day: 'numeric', month: 'long', year: 'numeric' })))}</p>`;
    s.scrollTop = 0; text(); marks();
  }
  async function text() { const id = cur, b = $q('.obsy-tx div'); if (!b) return; try { const p = await G.script(id, G.set.len); if (id === cur && b.isConnected) { b.lang = G.lang; b.innerHTML = p.map((x) => `<p>${e(x)}</p>`).join(''); } } catch (x) { b.textContent = T('The text could not be read.', 'Metin okunamadı.'); } }
  function less() { deep = false; box.classList.remove('deep'); $q('.obsy-sheet').classList.add('hidden'); marks(); const m = $q('[data-o=more]'); if (m) m.focus({ preventScroll: true }); }

  // ---- what is done here ------------------------------------------------------------------------------------------------------------------------------
  /** the journey: the reader leaves for the scene. With a book open nothing is taken away from the page; the scene waits behind Efai */
  function travel(explore) {
    const id = cur, was = K.theme, reading = !!A.current; close(); if (reading) { K.setTheme(id); A.toast(T('{0} is chosen. Your page stays open.', '{0} seçildi. Sayfan açık kalıyor.').replace('{0}', AT.get(id).name), 2600); return; }
    for (const s of document.querySelectorAll('.sheet:not(.hidden)')) s.classList.add('hidden'); L.efaiTab.menus(); if (L.efaiSpaceUi && L.efaiSpaceUi.on) L.efaiSpaceUi.show(''); if (L.hub) L.hub.setTab('efai'); const go = () => { if (id !== was) K.setTheme(id); }; if (!explore) { setTimeout(go, 120); return; } const t0 = performance.now(), wait = () => { const s = L.efaiTab.sky; if (s && s.bh && s.bh.buf || (s && s.failed)) { if (L.efaiSpaceUi && !L.efaiSpaceUi.on) L.efaiTab.space({ quiet: true }); go(); } else if (performance.now() - t0 < 12000) setTimeout(wait, 120); else go(); }; wait();
  }
  function click(ev) {
    const b = ev.target.closest('button'); if (!b) return; const { o, id, truth, len } = b.dataset;
    if (id) to(id); else if (truth !== undefined) { K.setTruth(!!truth); if (deep) sheet(); else marks(); } else if (len) { G.change('len', len); sheet2(); } else if (o === 'close') close(); else if (o === 'less') less(); else if (o === 'more') { if (deep) less(); else sheet(); }
    else if (o === 'go') travel(K.theme === cur); else if (o === 'sound') { if (G.playing) G.pause(); const d = K.sound.demo; if (!K.sound.sample(d && d.id === cur ? '' : cur) && !(d && d.id === cur)) A.toast(T('Another sound has the speaker right now.', 'Şu an hoparlörü başka bir ses kullanıyor.'), 2000); marks(); }
    else if (o === 'guide') { K.sound.sample(''); if (G.id === cur && G.playing) G.pause(); else if (G.id === cur && G.state === 'paused' && G.len === G.set.len) G.resume(); else G.play(cur, G.set.len); }
  }
  /** only the box of the guide is drawn again */
  function sheet2() { const g = $q('.obsy-g'), y = $q('.obsy-sheet').scrollTop, op = $q('.obsy-tx').open; g.outerHTML = guideBox(); $q('.obsy-tx').open = op; $q('.obsy-sheet').scrollTop = y; text(); }
  function input(ev) { const i = ev.target, k = i.dataset.gs; if (!k) return; if (k === 'vol') { G.set.vol = +i.value; i.closest('.efp-r').querySelector('output').textContent = Math.round(i.value * 100) + '%'; clearTimeout(watch); watch = setTimeout(() => G.change('vol', G.set.vol), 300); } else G.change(k, i.checked); }
  function open(id) {
    if (on) return; on = true; back = document.activeElement; ob = window.__lumenBack; window.__lumenBack = mine; if (!box) { box = document.createElement('div'); box.className = 'obsy ef-theme-scope'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', T('Observatory', 'Gözlemevi')); draw(); box.addEventListener('click', click); box.addEventListener('input', input); box.addEventListener('keydown', key); document.body.append(box); } box.classList.remove('hidden'); document.body.classList.add('obsy-on'); if (L.efaiTab && L.efaiTab.sky) L.efaiTab.sky.run(); /* it sees that it is covered and rests */ deep = false; cur = '';
    to(IDS.includes(id) ? id : K.scene() ? K.theme : IDS[0], true); $q('.obsy-top [data-o=close]').focus({ preventScroll: true });
  }
  function close() { if (!on) return false; K.sound.sample(''); if (G.active) G.stop(); on = false; if (window.__lumenBack === mine) window.__lumenBack = ob; for (const v of box.querySelectorAll('video')) { v.pause(); v.removeAttribute('src'); v.load(); } box.remove(); box = rail = null; document.body.classList.remove('obsy-on'); if (back && back.isConnected) back.focus({ preventScroll: true }); if (L.efaiTab && L.efaiTab.sky) L.efaiTab.sky.run(); document.dispatchEvent(new CustomEvent('efai-observe')); return true; }
  function key(ev) {
    if (ev.key === 'Escape') { ev.stopPropagation(); if (deep) less(); else close(); return; } if (ev.key === 'Tab') { const f = [...box.querySelectorAll('button,a,input,summary')].filter((x) => x.offsetParent && x.tabIndex >= 0 && !x.closest('[inert]')), a = f[0], z = f[f.length - 1]; if (ev.shiftKey && document.activeElement === a) { ev.preventDefault(); z.focus(); } else if (!ev.shiftKey && document.activeElement === z) { ev.preventDefault(); a.focus(); } return; }
    if (deep || ev.target.matches('input') || !/^Arrow(Left|Right)$/.test(ev.key)) return; const s = (ev.key === 'ArrowRight' ? 1 : -1) * (document.documentElement.dir === 'rtl' ? -1 : 1), n = IDS[IDS.indexOf(cur) + s]; if (n) { ev.preventDefault(); const r = ev.target.closest('.obsy-rail'); to(n, true); if (r) r.querySelector(`[data-id="${n}"]`).focus({ preventScroll: true }); }
  }
  G.FILES_OWN = () => L.EfaiGuide.FILES.includes(L.i18n.code()); G.on(() => { if (on) marks(); }); K.sound.onsample = () => { if (on) marks(); };
  document.addEventListener('visibilitychange', () => { if (!on) return; const v = box.querySelector('video'); if (document.hidden) { if (v) v.pause(); K.sound.sample(''); } else if (v) v.play().catch(() => {}); });
  document.addEventListener('lumen-lang', () => { if (on) { const id = cur; close(); open(id); } }); addEventListener('resize', () => { if (on) to(cur, true); });
  /** while it is open the back key belongs to it, whatever lies open below (a menu, SPACE, a sheet) */
  let ob = null; const mine = () => { if (on) { if (deep) less(); else close(); return true; } return ob ? ob() : false; };
  L.efaiObserve = { open, close, get on() { return on; }, get id() { return cur; }, pick: to };
})();
