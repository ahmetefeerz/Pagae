/* Pagae 3.0 - Efai conversations on all of one's own devices. Off until the member switches it on; the server keeps the copies
 * encrypted and only for them. What stays on this phone: the books and files that were attached, and their names.
 * Each conversation has a revision on the server. If another device was first, the server returns its version and the two are
 * joined here (every message once, in order of time). A conversation deleted elsewhere goes here too, unless it was continued here. */
(() => {
  'use strict';
  const L = window.Lumen, K = 'pagae.efai.sync', C = () => L.efaiWeb.convs; let timer = 0, busy = null, again = false;
  const hash = (s) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length; };
  const on = () => { const m = L.account && L.account.me; return !!(m && m.prefs && m.prefs.sync); };
  const load = () => { try { const s = JSON.parse(L.kv.getItem(K) || 'null'); if (s && s.rev && s.sum) return s; } catch (e) { /* start again */ } return { ep: null, since: 0, rev: {}, sum: {} }; };
  const save = (s) => L.kv.setItem(K, JSON.stringify(s));
  /** what leaves the phone: text, times, title; not the attached file and not its name */
  const pack = (c) => ({ title: c.title || '', created: c.created || 0, updated: c.updated || 0, pinned: !!c.pinned, messages: c.messages.map((m) => { const o = { role: m.role === 'user' ? 'user' : 'assistant', content: String(m.content || ''), at: m.at || 0 }; if (m.mode) o.mode = m.mode; if (m.cut) o.cut = true; return o; }) });
  const sum = (c) => hash(JSON.stringify(pack(c)));
  const key = (m) => m.role + '|' + (m.at || 0) + '|' + hash(m.content || '');
  /** an answer that is not one of ours is not taken over */
  const sane = (d) => d && Array.isArray(d.messages) && d.messages.every((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string');
  function put(id, d, mine) { const own = new Map(((mine && mine.messages) || []).map((m) => [key(m), m])); C().put(Object.assign({}, mine, { id, title: String(d.title || '').slice(0, 120), created: +d.created || Date.now(), updated: +d.updated || Date.now(), pinned: !!d.pinned, messages: d.messages.map((m) => own.get(key(m)) || m) })); }
  function join(a, b) {
    const all = new Map(); for (const m of a.messages.concat(b.messages)) if (!all.has(key(m))) all.set(key(m), m);
    const n = a.updated >= b.updated ? a : b; return Object.assign({}, n, { messages: [...all.values()].map((m, i) => [m, i]).sort((x, y) => (x[0].at || 0) - (y[0].at || 0) || x[1] - y[1]).map((x) => x[0]) });
  }
  /** one item from the server; true when this phone now holds something the server does not */
  function take(s, x) {
    const mine = C().get(x.cid), changed = mine && sum(mine) !== s.sum[x.cid]; s.rev[x.cid] = x.rev;
    if (x.gone) { if (mine && !changed) C().remove(x.cid); if (!mine || !changed) { delete s.sum[x.cid]; delete s.rev[x.cid]; return false; } s.sum[x.cid] = ''; return true; }
    if (!sane(x.data)) return false; const d = mine && changed ? join(pack(mine), x.data) : x.data; put(x.cid, d, mine); const now = sum(C().get(x.cid) || { messages: [] }), theirs = hash(JSON.stringify(pack(x.data)));
    s.sum[x.cid] = theirs; return now !== theirs;
  }
  async function round() {
    const s = load(); let r;
    do { r = await L.account.call('chats/pull', { since: s.since }); if (s.ep !== null && s.ep !== r.ep) { Object.assign(s, { since: 0, rev: {}, sum: {}, ep: r.ep }); r.more = true; continue; } s.ep = r.ep; for (const x of r.chats) { take(s, x); s.since = Math.max(s.since, x.rev); } save(s); } while (r.more);
    for (let turn = 0; turn < 4; turn++) {
      const all = C().all(), have = new Set(all.map((c) => c.id)), out = all.filter((c) => c.messages.length && sum(c) !== s.sum[c.id]).slice(0, 10).map((c) => ({ cid: c.id, base: s.rev[c.id] || 0, data: pack(c) }));
      for (const id of Object.keys(s.rev)) if (!have.has(id) && out.length < 40) out.push({ cid: id, base: s.rev[id], gone: 1 }); if (!out.length) return true;
      const sent = new Map(out.map((o) => [o.cid, o.gone ? null : hash(JSON.stringify(o.data))])); r = await L.account.call('chats/push', { chats: out }); let more = out.length >= 10;
      for (const x of r.chats) { if (x.newer) { if (take(s, x)) more = true; } else if (x.big || x.full) s.sum[x.cid] = sent.get(x.cid); else if (sent.get(x.cid) === null) { delete s.rev[x.cid]; delete s.sum[x.cid]; } else { s.rev[x.cid] = x.rev; s.sum[x.cid] = sent.get(x.cid); } }
      save(s); if (!more) return true;
    }
    again = true; return true;
  }
  /** resolves to true when both sides hold the same */
  function sync() {
    if (!on()) return Promise.resolve(false); if (busy) { again = true; return busy; }
    busy = L.kv.ready.then(round).catch((e) => { if (e.id !== 'offline') console.info('Efai sync: ' + e.message); return false; }).then((v) => { busy = null; if (v && L.efaiTab && L.efaiTab.refresh) L.efaiTab.refresh(); if (again) { again = false; soon(); } return v; }); return busy;
  }
  function soon(ms = 4000) { if (!on()) return; clearTimeout(timer); timer = setTimeout(sync, ms); }
  // after every change of the conversations
  for (const k of ['put', 'remove', 'clear']) { const f = C()[k]; C()[k] = (...a) => { const r = f(...a); if (!busy) soon(); else again = true; return r; }; }
  let last = on(); L.account.on((m) => { const now = on(); if (now && !last) sync(); if (!now && last) { clearTimeout(timer); L.kv.setItem(K, ''); } last = now; if (!m) L.kv.setItem(K, ''); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer && on() && !busy) { clearTimeout(timer); sync(); } });
  L.chatSync = { sync, soon, join, on };
})();
