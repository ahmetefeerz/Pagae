/* Pagae 5.1 - the second copy of the library (android: data/Vault.kt). The browser's database is one file for everything, and a
 * browser that finds it damaged deletes it whole: books, notes, cards. So each record, note and setting is also handed to the
 * phone's own database, and each book's file is copied beside it, in small pieces while nothing else is going on. At every start
 * the two are compared: what only the phone still has is put back, what only the browser has is copied. Nothing leaves the phone. */
(() => {
  'use strict';
  const L = window.Lumen, N = () => window.LumenNative, PART = 400000, PIECE = 3 << 17, FLAG = 'lumen.vt', NEWS = 'pagae.vt.news';
  const has = () => { try { return !!(N() && typeof N().vtState === 'function'); } catch (e) { return false; } };
  const T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** settings that are not copied: secrets, credits, and what only speaks of this moment */
  const SKIP = /^(lumen\.(vt|at|iid|credits.*|migrated)|pagae\.(session|shelfmem|vt.*|efai\.(token|sync)))$/;
  const hash = (s) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) + c | 0; } return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36) + '.' + s.length; };
  const recJson = (r) => { const o = Object.assign({}, r); delete o.blob; delete o.hasFile; delete o.hurt; return JSON.stringify(o); };
  const S = { on: false, off: !has(), quiet: false, have: {}, files: {}, at: 0, full: false, books: 0 }, texts = new Map(), queue = []; let timer = 0, pumping = false;

  const dead = new Set(), removed = new Set(); S.live = (id) => !dead.has(id);

  function send(key, v) {
    if (key.startsWith('rec:') && dead.has(key.slice(4))) return true; const h = hash(v); if (S.have[key] === h) return true;
    try { for (let o = 0, first = true; first || o < v.length; o += PART, first = false) if (!N().vtText(key, v.slice(o, o + PART), first, o + PART >= v.length ? h : null)) return false; } catch (e) { return false; }
    S.have[key] = h; S.at = Date.now(); return true;
  }
  function flush() { clearTimeout(timer); timer = 0; if (!S.on) return; const l = [...texts]; texts.clear(); for (const [k, f] of l) send(k, f()); }
  const later = (key, f) => { if (S.off) return; texts.set(key, f); if (S.on && !timer) timer = setTimeout(flush, 1200); };

  const b64 = (u) => { let x = ''; for (let i = 0; i < u.length; i += 0x8000) x += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(x); };
  async function copy(id, blob, raw) {
    if (!blob) { const r = await L.app.db.get(raw).catch(() => null); blob = r && r.blob; } if (!blob || !blob.size) return;
    for (let o = 0; o < blob.size; o += PIECE) {
      if (queue.some((q) => q.id === id) || !S.live(id)) return;   // changed or deleted meanwhile
      const u = new Uint8Array(await blob.slice(o, o + PIECE).arrayBuffer()), r = N().vtPiece(id, b64(u), o, blob.size);
      if (r === -1) { S.full = true; return; } if (r === 2) { S.files[id] = blob.size; S.at = Date.now(); } if (!r) return;
      for (let k = 0; k < 40; k++) { const r = L.app.current && L.app.reader; if (document.hidden || !r || !r.curl || !r.curl.active) break; await wait(90); }   // never in the middle of a turn (5.2)
      await wait(document.hidden ? 0 : L.app.current ? 70 : 12);   // a page being turned comes first
    }
  }
  async function pump() { if (pumping || !S.on) return; pumping = true; try { while (queue.length) { const q = queue.shift(); await copy(q.id, q.blob, q.raw).catch((e) => console.warn('vault file', e)); } } finally { pumping = false; } }
  const file = (id, blob, raw) => { if (S.off) return; for (let i = queue.length; i--;) if (queue[i].id === id) queue.splice(i, 1); queue.push({ id, blob, raw }); setTimeout(pump, 1500); };

  async function bytesOf(id, size, type) {
    if (N().vtUrl) { const u = N().vtUrl(id); if (!u) return null; const b = await (await fetch(u)).blob(); return b.size === size ? b.slice(0, size, type === 'pdf' ? 'application/pdf' : 'application/octet-stream') : null; }   // checked by the phone, read by the browser from the file: never whole in memory
    const parts = []; for (let o = 0; o < size; o += 1 << 20) { const c = N().hbFile(id, o, 1 << 20); if (!c) return null; const s = atob(c), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); parts.push(u); if (parts.length % 4 === 0) await wait(0); }
    const blob = new Blob(parts, { type: type === 'pdf' ? 'application/pdf' : 'application/octet-stream' }); if (blob.size !== size) return null;
    if (size <= 64 << 20 && window.crypto && crypto.subtle) { const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map((x) => x.toString(16).padStart(2, '0')).join(''); if (h !== N().vtSha(id)) return null; }
    return blob;
  }
  /** compares both copies; resolves to {books, data, settings, failed} put back, or null when nothing can be said */
  async function check() {
    if (!has() || (L.handback && L.handback.wanted())) return null; await L.kv.ready;
    let m; try { m = JSON.parse(N().vtState()); } catch (e) { return null; } if (!m || !m.ok) return null;
    let mine; try { mine = await L.app.db.all(); } catch (e) { return null; }   // unreadable is not the same as empty
    S.have = m.have || {}; S.files = m.files || {}; S.at = m.at || 0; const got = { books: 0, data: 0, settings: 0, failed: 0 }, keys = Object.keys(S.have).filter((k) => !removed.has(k)), ids = new Set(mine.map((b) => String(b.id)));
    S.quiet = true;
    try {
      let flag = null; try { flag = localStorage.getItem(FLAG); } catch (e) { flag = '1'; }
      if (!flag) for (const k of keys) if (k.startsWith('ls:') && !SKIP.test(k.slice(3)) && localStorage.getItem(k.slice(3)) == null) { const v = N().vtGet(k); if (v != null) try { localStorage.setItem(k.slice(3), v); got.settings++; } catch (e) { /* full */ } }
      if (L.kv.ok) for (const k of keys) if (k.startsWith('kv:') && L.kv.getItem(k.slice(3)) == null) { const v = N().vtGet(k); if (v != null) { L.kv.setItem(k.slice(3), v); got.data++; } }
      const lost = keys.filter((k) => k.startsWith('rec:') && !ids.has(k.slice(4)) && S.files[k.slice(4)]);
      for (let i = 0; i < lost.length; i++) {
        const id = lost[i].slice(4); let r = null; try { r = JSON.parse(N().vtGet(lost[i])); } catch (e) { /* unreadable */ } if (!r) { got.failed++; continue; }
        L.app.toast(T('Bringing your library back…', 'Kitaplığın geri getiriliyor…') + ' ' + (i + 1) + '/' + lost.length, 4000);
        const blob = await bytesOf(id, S.files[id], r.type).catch(() => null); if (!blob) { got.failed++; continue; }
        try { await L.app.db.put(Object.assign(r, { blob })); got.books++; } catch (e) { got.failed++; }
      }
    } finally { S.quiet = false; }
    try { localStorage.setItem(FLAG, '1'); } catch (e) { /* private mode */ }
    return got;
  }
  /** hands over everything the phone does not have yet, or has an older copy of */
  async function fill() {
    const all = await L.app.db.all().catch(() => null); if (!all) return; S.books = all.length;
    for (const b of all) { if (b.hurt || String(b.id).includes('~')) continue; send('rec:' + b.id, recJson(b)); if (b.hasFile && S.files[b.id] !== b.size) file(String(b.id), null, b.id); await wait(0); }
    if (L.kv.ok) for (const k of L.kv.keys()) { const v = L.kv.getItem(k); if (v != null) send('kv:' + k, v); await wait(0); }
    settings();
  }
  function settings() {
    if (!S.on) return; const seen = new Set();
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!/^(lumen|pagae)\./.test(k) || SKIP.test(k)) continue; seen.add('ls:' + k); send('ls:' + k, localStorage.getItem(k)); } } catch (e) { return; }
    for (const k of Object.keys(S.have)) if (k.startsWith('ls:') && !seen.has(k)) V.gone(k);
  }

  const V = L.vault = {
    has, check, fill, flush,
    /** the phone's copy of one record, or null */
    record(id) { try { return has() && !removed.has('rec:' + id) ? JSON.parse(N().vtGet('rec:' + id)) : null; } catch (e) { return null; } },
    book(meta, blob) { if (S.quiet || String(meta.id).includes('~')) return; const o = Object.assign({}, meta); dead.delete(String(o.id)); removed.delete('rec:' + o.id); later('rec:' + o.id, () => recJson(o)); if (blob) file(String(o.id), blob); },
    value(k, v) { removed.delete('kv:' + k); if (!S.quiet) later('kv:' + k, () => v); },
    gone(key) { removed.add(key); texts.delete(key); if (key.startsWith('rec:')) { const id = key.slice(4); dead.add(id); delete S.files[id]; } delete S.have[key]; try { if (has()) N().vtDel(key); } catch (e) { /* older app */ } },
    /** for Settings: how many books have their second copy */
    async status() { try { if (S.on) S.files = JSON.parse(N().vtState()).files || S.files; } catch (e) { /* what is known */ } const all = (await L.app.db.all().catch(() => [])).filter((b) => b.hasFile && !String(b.id).includes('~')); return { on: S.on, books: all.length, safe: all.filter((b) => S.files[b.id]).length, at: S.at, full: S.full }; },
    line(s) {
      if (!s.on || !s.books) return ''; if (s.full && s.safe < s.books) return T('Not enough free space for the second copy: {0} of {1} books are safe', 'İkinci kopya için yer yetmiyor: {1} kitaptan {0} tanesi güvende').replace('{0}', s.safe).replace('{1}', s.books);
      return s.safe < s.books ? T('Making the second copy: {0} of {1} books', 'İkinci kopya hazırlanıyor: {0} / {1} kitap').replace('{0}', s.safe).replace('{1}', s.books) : T('Your library is safe: {0} books have a second copy on this phone', 'Kitaplığın güvende: {0} kitabın telefonda ikinci kopyası var').replace('{0}', s.books);
    },
    async start() {
      if (S.on) return null; const got = await check().catch(() => null); if (!got) { S.off = true; queue.length = 0; texts.clear(); return null; } S.on = true; S.off = false; flush(); const n = got.books + got.data + got.settings;
      const say = () => L.app.toast(got.books ? T('Your library was damaged on this phone. Pagae brought back {0} books and your notes.', 'Kitaplığın bu telefonda zarar görmüştü. Pagae {0} kitabını ve notlarını geri getirdi.').replace('{0}', got.books) : T('Pagae brought back your notes and settings.', 'Pagae notlarını ve ayarlarını geri getirdi.'), 9000);
      if (n && got.settings && !L.app.current) { try { sessionStorage.setItem(NEWS, JSON.stringify(got)); } catch (e) { /* no news */ } location.reload(); return got; }
      if (n) { if (!L.app.current) { await L.app.renderShelf(); if (L.hub && L.hub.tab === 'home') L.hub.home(); } say(); }
      else try { const w = JSON.parse(sessionStorage.getItem(NEWS) || 'null'); if (w) { sessionStorage.removeItem(NEWS); Object.assign(got, w); say(); } } catch (e) { /* no news */ }
      setTimeout(() => fill().catch((e) => console.warn('vault', e)), n ? 500 : 6000); return got;
    },
  };
  const rest = () => { if (document.hidden) { settings(); flush(); } }; document.addEventListener('visibilitychange', rest); addEventListener('pagehide', () => { settings(); flush(); });
  if (has()) setTimeout(() => V.start().catch((e) => console.warn('vault', e)), 250);
})();
