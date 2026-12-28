/* Efai's scene for a phone that cannot draw it live: a film without a seam, made by the same renderer (tools/efai_universe/film.js).
 *
 * It takes the place of the canvas when WebGL 2 is missing or the lowest level still stutters. On the welcome screen it moves
 * behind the text; "Explore SPACE" shows it full screen with the same facts to read, and says plainly that it is a film. It
 * only runs while it is seen; with reduced motion, or when it cannot be played, the still picture (its first picture) stays. */
(() => {
  'use strict';
  const L = window.Lumen, T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>', SEND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';

  class Film {
    /** box: the element of the canvas; o.theme(), o.bare() (without pages), o.visible(), o.calm() */
    constructor(box, o) { this.box = box; this.o = o; this.v = null; this.src = ''; this.bad = false; this.turn = () => this.run(); document.addEventListener('visibilitychange', this.turn); }
    run() {
      const go = this.o.visible() && !document.hidden && !this.o.calm() && !this.bad; if (!go) { if (this.v) this.v.pause(); return; }
      if (!this.v) { const v = this.v = document.createElement('video'); v.className = 'ef-film'; v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.setAttribute('aria-hidden', 'true'); v.disablePictureInPicture = true; v.onplaying = () => v.classList.add('on'); v.onerror = () => { this.bad = true; v.remove(); this.v = null; }; this.box.append(v); }
      const src = 'assets/efai/film-' + this.o.theme() + (this.o.bare && this.o.bare() ? '-bare' : '') + '.webm'; if (src !== this.src) { this.src = src; this.v.classList.remove('on'); this.v.src = src; }
      const p = this.v.play(); if (p) p.catch(() => { /* the still picture stays */ });
    }
    destroy() { document.removeEventListener('visibilitychange', this.turn); if (this.v) { this.v.pause(); this.v.removeAttribute('src'); this.v.load(); this.v.remove(); this.v = null; } }
  }

  // ---- "Explore SPACE" with the film
  let box = null, api = null;
  function open(host) {
    if (box) return; api = host; const U = L.efaiSpaceUi, basis = { gr: T('From the equations of general relativity', 'Genel görelilik denklemlerinden'), sim: T('Modelled on scientific simulations', 'Bilimsel simülasyonlardan esinlenen'), simple: T('Simplified', 'Basitleştirilmiş'), art: T('Artistic', 'Sanatsal') };
    box = document.createElement('div'); box.className = 'ef-reel'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Efai SPACE');
    box.innerHTML = `<div class="er-top"><button type="button" class="er-x" data-e="x" aria-label="${esc(T('Close', 'Kapat'))}">${X}</button><p>${esc(T('A film of the scene: this phone cannot draw it live.', 'Sahnenin filmi: bu telefon onu canlı çizemiyor.'))}</p></div><div class="er-cards" tabindex="0">${U.TOPICS().map((t, i) => `<article><h3>${esc(t[1])}</h3><p>${esc(t[2])}</p><small>${esc(basis[t[3]] || '')}</small><button type="button" data-e="ask" data-i="${i}">${SEND}${esc(T('Ask Efai', 'Efai’ye sor'))}</button></article>`).join('')}</div>`;
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (!b) return; if (b.dataset.e === 'x') return close(); const q = U.TOPICS()[+b.dataset.i][5], s = api.send; close(); s(q); });
    host.el.append(box); host.el.classList.add('reel'); box.querySelector('.er-x').focus({ preventScroll: true });
  }
  function close() { if (!box) return false; box.remove(); box = null; api.el.classList.remove('reel'); return true; }
  L.EfaiFilm = Film; L.efaiFilm = { open, close, get on() { return !!box; } };
})();
