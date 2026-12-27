/* Pagae 3.0 - L.net: requests to Pagae's own servers. In the app they go through the Android side (net/Net.kt), because the
 * servers answer only their own site's origin; in a browser (tests, development) plain fetch is used.
 *   L.net.request({ base: 'efai' | 'hub', path, method, headers, body, signal, onText }) -> { status, text }
 * onText(piece) gets the answer as it arrives. A request that cannot reach the server throws an error with .offline = true. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), BASE = { efai: 'https://efai-proxy.vercel.app', hub: 'https://efeerzurum.com.tr/api/pagae', album: 'https://efeerzurum.com.tr/pagae-album/' }, live = new Map(); let seq = 0;
  const native = () => { const n = window.LumenNative; return n && typeof n.netOpen === 'function' ? n : null; };
  const abortError = () => { const e = new Error('Aborted'); e.name = 'AbortError'; return e; };
  const offline = () => { const e = new Error(L.i18n ? L.i18n.t('Could not reach Efai. Check your internet connection.') : 'offline'); e.offline = true; return e; };
  L._net = (id, kind, data) => { const c = live.get(id); if (c) c(kind, data); };
  function viaNative(n, o) {
    return new Promise((res, rej) => {
      const id = 'n' + (++seq) + Date.now().toString(36); let status = 0, text = '';
      const stop = () => { try { n.netCancel(id); } catch (e) { /* activity gone */ } done(); rej(abortError()); };
      const done = () => { live.delete(id); if (o.signal) o.signal.removeEventListener('abort', stop); };
      live.set(id, (kind, data) => {
        if (kind === 'head') { status = +data; return; }
        if (kind === 'data') { text += data; if (o.onText && status >= 200 && status < 300) o.onText(data); return; }
        done(); if (kind === 'end') res({ status, text }); else rej(data === 'cancelled' ? abortError() : offline());
      });
      if (o.signal) o.signal.addEventListener('abort', stop);
      if (!n.netOpen(id, o.base, o.path, o.method || 'GET', JSON.stringify(o.headers || {}), o.body || '')) { done(); rej(offline()); }
    });
  }
  async function viaFetch(o) {
    let r; try { r = await fetch((L.net.base[o.base] || '') + o.path, { method: o.method || 'GET', headers: o.headers, body: o.body, signal: o.signal, cache: 'no-store' }); } catch (e) { if (e.name === 'AbortError') throw e; throw offline(); }
    if (!o.onText || !r.ok || !r.body) return { status: r.status, text: await r.text() };
    const rd = r.body.getReader(), dec = new TextDecoder(); let text = '';
    try { for (;;) { const { done, value } = await rd.read(); if (done) break; const t = dec.decode(value, { stream: true }); text += t; o.onText(t); } } catch (e) { if (e.name === 'AbortError') throw e; throw offline(); }
    return { status: r.status, text };
  }
  /** a short request that a silent server cannot keep waiting: after 40 s (more for a large upload) it counts as not reached (3.1) */
  function within(o, q) {
    const ctl = new AbortController(), stop = () => ctl.abort(); let late = false; if (o.signal) { if (o.signal.aborted) stop(); else o.signal.addEventListener('abort', stop); }
    const t = setTimeout(() => { late = true; stop(); }, L.net.patience + String(q.body || '').length / 10); return L.net.request(Object.assign(q, { signal: ctl.signal })).catch((e) => { throw late ? offline() : e; }).finally(() => { clearTimeout(t); if (o.signal) o.signal.removeEventListener('abort', stop); });
  }
  L.net = {
    patience: 40000,
    base: BASE,
    request(o) { if (o.signal && o.signal.aborted) return Promise.reject(abortError()); const n = native(); return n ? viaNative(n, o) : viaFetch(o); },
    /** JSON in, JSON out: { status, data } */
    async json(o) { const r = await within(o, Object.assign({}, o, { headers: Object.assign({ 'content-type': 'application/json' }, o.headers), body: o.data === undefined ? o.body : JSON.stringify(o.data) })); let data = null; try { data = JSON.parse(r.text); } catch (e) { /* not JSON */ } return { status: r.status, data }; },
  };
})();
