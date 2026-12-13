/* Pagae v60 - gives back to this web app what the native home screen of v58/v59 changed after the library was handed over to it:
 * books added there (bytes checked by SHA-256), book records (last page, title, opened...), and the data and settings written
 * there (marks, notes, cards, reading positions...). Nothing here is deleted. Runs once; the phone remembers that it happened. */
(() => {
  const L = window.Lumen, N = () => window.LumenNative;
  const has = (f) => { try { return !!(N() && typeof N()[f] === 'function'); } catch (e) { return false; } };
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const bytes = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const same = (a, b) => { const x = Object.assign({}, a), y = Object.assign({}, b); for (const o of [x, y]) { delete o.blob; delete o.hasFile; } return JSON.stringify(x, Object.keys(x).sort()) === JSON.stringify(y, Object.keys(y).sort()); };

  /** resolves to {ok, added, updated, data} or {ok:false, error} */
  async function run(progress = () => {}) {
    const A = L.app; if (L.kv && L.kv.ready) await L.kv.ready;
    let m; try { m = JSON.parse(N().hbManifest() || ''); } catch (e) { return { ok: false, error: 'manifest' }; }
    const recs = m.records || [], files = m.files || {}, keys = m.keys || [], themes = m.themes || []; let added = 0, updated = 0, data = 0, done = 0; const total = recs.length + keys.length + themes.length;
    for (const r of recs) {
      const id = r.id; if (id == null) continue; const mine = await A.db.get(id);
      if (mine) { if (!same(mine, r)) { const o = Object.assign({}, mine, r); o.blob = mine.blob; delete o.hasFile; await A.db.put(o); updated++; } }
      else {
        const f = files[String(id)]; if (!f) { progress(++done, total); continue; }   // a record whose file is gone: nothing to give back
        const parts = []; for (let o = 0; o < f.size; o += 1 << 20) { const c = N().hbFile(String(id), o, 1 << 20); if (!c) return { ok: false, error: 'file ' + id }; parts.push(bytes(c)); }
        const blob = new Blob(parts, { type: r.type === 'pdf' ? 'application/pdf' : 'application/octet-stream' });
        if (blob.size !== f.size || hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())) !== f.sha) return { ok: false, error: 'checksum ' + id };
        const o = Object.assign({}, r, { blob }); delete o.hasFile; await A.db.put(o); added++;
      }
      progress(++done, total);
    }
    for (const k of keys) {
      const v = N().hbKv(k); if (v == null) { progress(++done, total); continue; }
      if (k.startsWith('kv:')) { if (L.kv.getItem(k.slice(3)) !== v) { L.kv.setItem(k.slice(3), v); data++; } }
      else if (k.startsWith('ls:')) { try { if (localStorage.getItem(k.slice(3)) !== v) { localStorage.setItem(k.slice(3), v); data++; } } catch (e) { /* full */ } }
      progress(++done, total);
    }
    try { if (L.customThemes && L.customThemes.put) { const have = new Set(((await L.customThemes.all()) || []).map((t) => String(t.id))); for (const t0 of themes) if (!have.has(String(t0.id))) { const t = Object.assign({}, t0); if (t.imageData && !t.image) { try { t.image = await (await fetch(t.imageData)).blob(); } catch (e) { /* no picture */ } delete t.imageData; } await L.customThemes.put(t); } } } catch (e) { /* themes are optional */ }
    try { localStorage.removeItem('lumen.migrated'); } catch (e) { /* none */ }
    return { ok: true, added, updated, data };
  }
  const wanted = () => { try { return has('hbWanted') && N().hbWanted() === true; } catch (e) { return false; } };
  L.handback = { run, wanted };
  setTimeout(async () => {
    if (!wanted()) return; const A = L.app; const T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en);
    if (A && A.toast) A.toast(T('Bringing back your latest changes…', 'Son değişikliklerin geri getiriliyor…'));
    let r; try { r = await run(); } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
    try { N().hbDone(!!r.ok); } catch (e) { /* older app */ }
    if (r.ok && (r.added || r.updated || r.data)) setTimeout(() => location.reload(), 600);
  }, 1200);
})();
