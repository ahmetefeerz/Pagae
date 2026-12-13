/* Pagae 1.2 - L.prefs: reading preferences with an optional per-document layer.
 *  get(key, def)  -> this document's value if it has one, else the global default (A.store), else def
 *  set(key, val)  -> written to this document when "Only this document" is on, else to the global default
 * Per-document values live in L.kv under 'lumen.dp.<bookId>' (removed with the book). Keys used: mode, vlayout, vcover,
 * paper (object), dbltap. */
(() => {
  const L = window.Lumen, A = L.app;
  const K = (id) => 'lumen.dp.' + id;
  const read = (id) => { try { return JSON.parse(L.kv.getItem(K(id)) || '{}'); } catch (e) { return {}; } };
  const write = (id, o) => { if (Object.keys(o).length) L.kv.setItem(K(id), JSON.stringify(o)); else L.kv.removeItem(K(id)); };
  const cur = () => (A.current ? A.current.id : null);
  const subs = [];
  L.prefs = {
    get(k, d, id) { id = id || cur(); if (id) { const o = read(id); if (Object.prototype.hasOwnProperty.call(o, k)) return o[k]; } return A.store.get(k, d); },
    docValue(k, id) { id = id || cur(); return id ? read(id)[k] : undefined; },
    set(k, v, scope) {
      const id = cur(); scope = scope || (this.docScope() ? 'doc' : 'global');
      if (scope === 'doc' && id) { const o = read(id); o[k] = v; o._scope = true; write(id, o); }
      else { A.store.set(k, v); if (id) { const o = read(id); if (k in o) { delete o[k]; write(id, o); } } }
      subs.forEach((f) => { try { f(k, v); } catch (e) { /* ignore */ } });
    },
    clearDoc(k) { const id = cur(); if (!id) return; const o = read(id); if (k in o) { delete o[k]; write(id, o); } },
    /** is "Only this document" switched on for the open book? */
    docScope(id) { id = id || cur(); return !!(id && read(id)._scope); },
    setDocScope(on) { const id = cur(); if (!id) return; if (on) { const o = read(id); o._scope = true; write(id, o); } else write(id, {}); subs.forEach((f) => { try { f('_scope', on); } catch (e) { /* ignore */ } }); },
    onChange(f) { subs.push(f); },
  };
})();
