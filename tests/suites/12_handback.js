/* v60: what the native home screen of v58/v59 changed goes back to the web app. The phone is simulated with the data the
 * real handover produced plus changes made "natively" afterwards; the test checks the web app has them all, checked. */
const { test, assert } = require('../run');
const fs = require('fs'), path = require('path');
const PDF = path.join(__dirname, '..', 'fixtures', 'Kuantum Fiziğine Giriş.pdf');
test('give-back: books added natively arrive checked, records and data changed natively win, nothing is deleted; a bad checksum stops it', async ({ boot }) => {
  const bytes = fs.readFileSync(PDF);
  const { ctx, p, errors } = await boot({ mode: 'viewer' });
  await p.setInputFiles('#picker', { name: 'Bir.pdf', mimeType: 'application/pdf', buffer: bytes }); await p.waitForFunction(() => Lumen.app.current, null, { timeout: 20000 }); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(300);
  await p.evaluate(async () => { const all = await Lumen.app.db.all(); Lumen.kv.setItem('lumen.hl.' + all[0].id, '{"v":1,"items":[]}'); localStorage.setItem('lumen.sound', 'true'); await new Promise((r) => setTimeout(r, 300)); });
  // the phone: the web's own book (read on to page 2 natively), one book added natively, a note and a setting written natively
  const b64 = bytes.toString('base64');
  await p.evaluate(async (b64) => {
    const all = await Lumen.app.db.all(), mine = Object.assign({}, all[0]); delete mine.hasFile; mine.last = 2; mine.opened = Date.now();
    const u8 = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', u8))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const added = { id: 'nat-1', title: 'Telefonda eklenen', type: 'pdf', count: 4, last: 1, added: Date.now(), opened: Date.now() };
    const st = { recs: [mine, added], files: { [String(mine.id)]: { size: u8.length, sha }, 'nat-1': { size: u8.length, sha } }, kv: { ['kv:lumen.hl.' + mine.id]: JSON.stringify({ v: 1, items: [{ id: 'n1', page: 0, type: 'note', x: 0.2, y: 0.2, text: 'Telefonda yazıldı' }] }), 'ls:lumen.sound': 'false', 'kv:evil.key': 'x' }, u8, done: null, asked: [] };
    window.__hb = st;
    window.LumenNative = Object.assign(window.LumenNative || {}, {
      hbWanted: () => false,
      hbManifest: () => JSON.stringify({ records: st.recs, files: st.files, keys: Object.keys(st.kv), themes: [{ id: 'th-n', name: 'Telefon teması', env: {} }] }),
      hbKv: (k) => { st.asked.push(k); return k.startsWith('kv:lumen.') || k.startsWith('ls:lumen.') ? st.kv[k] : null; },
      hbFile: (id, o, n) => { if (!st.files[id]) return null; let part = st.u8.subarray(o, Math.min(st.u8.length, o + n)); if (st.corrupt) { part = part.slice(); part[0] ^= 1; } let x = ''; for (let i = 0; i < part.length; i += 0x8000) x += String.fromCharCode.apply(null, part.subarray(i, i + 0x8000)); return btoa(x); },
      hbDone: (ok) => { st.done = ok; } });
  }, b64);
  // a corrupted book file first: nothing may change
  const bad = await p.evaluate(async () => { window.__hb.corrupt = true; const r = await Lumen.handback.run(); window.__hb.corrupt = false; return { r, n: (await Lumen.app.db.all()).length }; });
  assert(!bad.r.ok && /checksum/.test(bad.r.error) && bad.n === 1, 'a bad checksum adds no book ' + JSON.stringify(bad));
  const r = await p.evaluate(async () => { const rep = await Lumen.handback.run(); const all = await Lumen.app.db.all(); const nat = await Lumen.app.db.get('nat-1'); const mine = all.find((x) => x.id !== 'nat-1');
    return { rep, n: all.length, natSize: nat && nat.blob && nat.blob.size, natTitle: nat && nat.title, last: mine.last, note: Lumen.kv.getItem('lumen.hl.' + mine.id), sound: localStorage.getItem('lumen.sound'), evil: Lumen.kv.getItem('evil.key'), themes: (await Lumen.customThemes.all()).map((t) => t.name) }; });
  assert(r.rep.ok && r.rep.added === 1 && r.n === 2 && r.natSize === bytes.length && r.natTitle === 'Telefonda eklenen', 'the book added natively arrives with every byte ' + JSON.stringify(r));
  assert(r.last === 2, 'the reading position from the phone wins');
  assert(/Telefonda yazıldı/.test(r.note) && r.sound === 'false' && r.evil == null, 'notes and settings written natively arrive; keys outside lumen.* do not');
  assert(r.themes.includes('Telefon teması'), 'a theme made natively arrives');
  // run again: nothing new
  const again = await p.evaluate(async () => Lumen.handback.run());
  assert(again.ok && again.added === 0 && again.updated === 0 && again.data === 0, 'a second run changes nothing ' + JSON.stringify(again));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
