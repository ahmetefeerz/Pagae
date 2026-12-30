/* Pagae 1.2 - L.kv: storage for the large per-book data (annotations, recognised text, study decks, chat history, translation
 * cache, signatures, page text). It used to live in localStorage, whose ~5 MB quota could fill up and silently lose notes.
 *  - L.kv.getItem / setItem / removeItem: same synchronous shape as localStorage, served from memory, written to IndexedDB
 *    in the background. A failed write is reported to the user once (never silent).
 *  - L.kv.big.get / put / del: async, not kept in memory (page text of whole books).
 *  - First start after the update: the old localStorage keys are copied into IndexedDB together with a backup copy, and only
 *    then removed from localStorage (that frees the quota for settings).
 * L.kv.ready must be awaited before a book is opened (app.js does this). */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const DB = 'pagae-kv', MOVE = ['lumen.hl.', 'lumen.ocr.', 'lumen.study.', 'lumen.chat.', 'lumen.tr.', 'lumen.sig'], KEEP = new Set(['lumen.study.cfg', 'lumen.tr.cfg']);
  const mem = new Map(); let db = null, warned = false, failed = 0;
  const tr = () => { try { return (localStorage.getItem('lumen.lang') || navigator.language || '').toLowerCase().startsWith('tr'); } catch (e) { return false; } };
  function warn(e) {
    failed++; if (warned) return; warned = true; setTimeout(() => { warned = false; }, 20000);
    const msg = tr() ? 'Telefonda yer kalmadı: son değişiklik kaydedilemedi. Biraz yer açıp tekrar dene.' : 'Your phone is out of space: the last change could not be saved. Free some space and try again.';
    try { if (L.app && L.app.toast) L.app.toast(msg, 5200); else console.warn(msg, e); } catch (x) { /* ignore */ }
  }
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('big'); d.createObjectStore('backup'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = (store, mode, fn) => new Promise((res, rej) => { const t = mode === 'readwrite' && store === 'kv' ? db.transaction(store, mode, { durability: 'strict' }) : db.transaction(store, mode), s = t.objectStore(store), out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('aborted')); });
  const isBig = (k) => !KEEP.has(k) && MOVE.some((p) => k.startsWith(p));
  async function migrate() {
    let keys = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && isBig(k)) keys.push(k); } } catch (e) { return 0; }
    if (!keys.length) return 0;
    const vals = keys.map((k) => [k, localStorage.getItem(k)]).filter((x) => x[1] != null);
    await new Promise((res, rej) => {
      const t = db.transaction(['kv', 'backup'], 'readwrite'), kv = t.objectStore('kv'), bak = t.objectStore('backup');
      for (const [k, v] of vals) { if (!mem.has(k)) { kv.put(v, k); mem.set(k, v); } bak.put({ v, at: Date.now() }, k); }
      t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
    for (const [k] of vals) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } } // only after IndexedDB confirmed the copy
    return vals.length;
  }
  const ready = (async () => {
    try {
      db = await open();
      await new Promise((res) => { const t = db.transaction('kv'), r = t.objectStore('kv').openCursor(); r.onsuccess = () => { const c = r.result; if (c) { mem.set(c.key, c.value); c.continue(); } else res(true); }; r.onerror = (e) => { e.preventDefault(); res(false); }; t.onabort = () => res(false); }).then(async (whole) => {   // one value that cannot be read must not hide the notes that come after it
        if (whole) return; const keys = await tx('kv', 'readonly', (s) => s.getAllKeys()).catch(() => []); for (const k of keys) if (!mem.has(k)) { try { const v = await tx('kv', 'readonly', (s) => s.get(k)); if (v !== undefined) mem.set(k, v); } catch (e) { console.warn('kv value', k); } }
      });
      const n = await migrate().catch((e) => { console.warn('kv migration', e); return 0; }); if (n) console.info('Pagae: moved ' + n + ' items to IndexedDB');
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* optional */ }
    } catch (e) { console.warn('kv unavailable, falling back to localStorage', e); db = null; }
  })();
  const write = (k, v) => { if (!db) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { warn(e); return false; } return true; }
    tx('kv', 'readwrite', (s) => (v == null ? s.delete(k) : s.put(v, k))).catch(warn); return true; };
  L.kv = {
    ready,
    getItem(k) { if (mem.has(k)) return mem.get(k); if (!db) { try { return localStorage.getItem(k); } catch (e) { return null; } } return null; },
    setItem(k, v) { v = String(v); mem.set(k, v); if (L.vault) L.vault.value(k, v); return write(k, v); },
    removeItem(k) { mem.delete(k); if (L.vault) L.vault.gone('kv:' + k); return write(k, null); },
    keys(prefix) { return [...mem.keys()].filter((k) => !prefix || k.startsWith(prefix)); },
    get failed() { return failed; },
    /** the database answered; without it nothing can be said about what is missing */
    get ok() { return !!db; },
    big: {
      get: async (k) => { await ready; if (!db) return null; try { return (await tx('big', 'readonly', (s) => s.get(k))) || null; } catch (e) { return null; } },
      put: async (k, v) => { await ready; if (!db) return false; try { await tx('big', 'readwrite', (s) => s.put(v, k)); return true; } catch (e) { warn(e); return false; } },
      del: async (k) => { await ready; if (!db) return; try { await tx('big', 'readwrite', (s) => s.delete(k)); } catch (e) { /* ignore */ } },
      keys: async () => { await ready; if (!db) return []; try { return await tx('big', 'readonly', (s) => s.getAllKeys()); } catch (e) { return []; } },
    },
    /** everything for a library backup */
    dump() { const o = {}; for (const [k, v] of mem) o[k] = v; return o; },
    async restore(obj) { for (const k of Object.keys(obj || {})) if (typeof obj[k] === 'string') this.setItem(k, obj[k]); },
    /** remove every per-book key of a deleted book */
    async dropBook(id) { for (const k of [...mem.keys()]) if (k.endsWith('.' + id) || k.includes('.' + id + '.')) this.removeItem(k); for (const k of await this.big.keys()) if (String(k).includes(id)) await this.big.del(k); },
  };
})();
