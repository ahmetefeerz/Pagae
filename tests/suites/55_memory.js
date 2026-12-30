/* 5.1: the second copy of the library, the sentence an answer stands on, a card from a highlight. */
const { test, assert } = require('../run');
const fs = require('fs'), path = require('path');
const PDF = path.join(__dirname, '..', 'fixtures', 'Kuantum Fiziğine Giriş.pdf');
/** a phone that keeps what it is given over a reload (in window.name), with the calls of data/Vault.kt */
const phone = () => {
  const st = window.name ? JSON.parse(window.name) : { t: {}, h: {}, f: {}, free: 1e12 }; window.__vt = st; let buf = '', key = ''; const save = () => { window.name = JSON.stringify(st); };
  window.LumenNative = Object.assign(window.LumenNative || {}, {
    vtState: () => JSON.stringify({ ok: true, at: 1, have: st.h, files: Object.fromEntries(Object.entries(st.f).filter(([, f]) => f.done).map(([k, f]) => [k, f.n])) }),
    vtText: (k, p, first, h) => { if (first) { buf = ''; key = k; } else if (k !== key) return false; buf += p; if (h == null) return true; st.t[k] = buf; st.h[k] = h; save(); return true; },
    vtDel: (k) => { delete st.t[k]; delete st.h[k]; if (k.startsWith('rec:')) delete st.f[k.slice(4)]; save(); },
    vtGet: (k) => (k in st.t ? st.t[k] : null), vtSha: (id) => st.f[id].sha,
    vtPiece: (id, b, o, n) => { if (st.free - n < 3e8) return -1; if (o === 0) st.f[id] = { b: '', n }; const f = st.f[id], raw = atob(b); if (atob(f.b).length !== o) return 0; f.b = btoa(atob(f.b) + raw); if (o + raw.length < n) return 1; f.done = true; save();
      const u = Uint8Array.from(atob(f.b), (c) => c.charCodeAt(0)); crypto.subtle.digest('SHA-256', u).then((d) => { f.sha = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join(''); save(); }); return 2; },
    hbFile: (id, o, n) => { const s = atob(st.f[id].b).slice(o, o + n); return s ? btoa(s) : null; } });
};
const add = async (p, name) => { await p.setInputFiles('#picker', { name, mimeType: 'application/pdf', buffer: fs.readFileSync(PDF) }); await p.waitForFunction(() => Lumen.app.current, null, { timeout: 20000 }); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(300); };
const wipe = (p) => p.evaluate(async () => { const all = await new Promise((r) => { const q = indexedDB.open('lumen'); q.onsuccess = () => r(q.result); }), t = all.transaction([...all.objectStoreNames], 'readwrite'); for (const n of all.objectStoreNames) t.objectStore(n).clear(); await new Promise((r) => { t.oncomplete = r; });
  const kv = await new Promise((r) => { const q = indexedDB.open('pagae-kv'); q.onsuccess = () => r(q.result); }), k = kv.transaction('kv', 'readwrite'); k.objectStore('kv').clear(); await new Promise((r) => { k.oncomplete = r; }); all.close(); kv.close(); });

test('second copy: a wiped browser database gets its books, notes and place back; what the reader deleted stays deleted', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode: 'viewer' }); await p.evaluate(phone); await p.evaluate(() => Lumen.vault.start());
  await add(p, 'Bir.pdf'); const id = await p.evaluate(async () => { const b = (await Lumen.app.db.all())[0], r = await Lumen.app.db.get(b.id); r.last = 2; await Lumen.app.db.put(r); Lumen.kv.setItem('lumen.hl.' + b.id, '{"v":1,"items":[{"id":"n1","page":0,"type":"note","x":0.2,"y":0.2,"text":"Benim notum"}]}'); Lumen.kv.setItem('lumen.chat.gone', '[]'); return b.id; });
  await p.evaluate(() => { Lumen.vault.flush(); return Lumen.vault.fill(); }); await p.waitForFunction((i) => window.__vt.f[i] && window.__vt.f[i].sha, id, { timeout: 15000 });
  await p.evaluate(() => Lumen.kv.removeItem('lumen.chat.gone'));
  const st = await p.evaluate(async () => { const s = await Lumen.vault.status(); return { s, line: Lumen.vault.line(s) }; }); assert(st.s.safe === 1 && /güvende/.test(st.line), 'says it is safe ' + JSON.stringify(st));
  await wipe(p); await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.app && Lumen.vault); await p.evaluate(() => Lumen.kv.ready);
  assert((await p.evaluate(async () => (await Lumen.app.db.all()).length)) === 0, 'the browser lost it'); await p.evaluate(phone);
  const got = await p.evaluate(() => Lumen.vault.start());
  const r = await p.evaluate(async (i) => { const b = await Lumen.app.db.get(i); return { n: (await Lumen.app.db.all()).length, last: b && b.last, size: b && b.blob && b.blob.size, note: Lumen.kv.getItem('lumen.hl.' + i), gone: Lumen.kv.getItem('lumen.chat.gone') }; }, id);
  assert(got.books === 1 && r.n === 1 && r.last === 2 && r.size === fs.statSync(PDF).size && /Benim notum/.test(r.note) && r.gone === null, 'all of it is back ' + JSON.stringify([got, r]));
  await p.evaluate((i) => Lumen.app.openFromLibrary(i), id); await p.waitForFunction(() => Lumen.app.current, null, { timeout: 20000 }); await p.evaluate(() => Lumen.app.closeReader());
  // deleted by the reader: gone from both, and it does not come back
  await p.evaluate(async (i) => { await Lumen.app.db.del(i); Lumen.vault.flush(); }, id); assert(await p.evaluate((i) => !window.__vt.h['rec:' + i] && !window.__vt.f[i], id), 'the copy is deleted too');
  assert(!errors.length, errors.join('|')); await ctx.close();
});
test('second copy: a damaged copy is not put back, a full phone says so, secrets are never copied', async ({ boot }) => {
  const { ctx, p } = await boot({ mode: 'viewer' }); await p.evaluate(phone); await p.evaluate(() => { localStorage.setItem('pagae.session', 'secret'); localStorage.setItem('pagae.efai.token', 'secret'); localStorage.setItem('lumen.credits', '9'); return Lumen.vault.start(); });
  await add(p, 'Bir.pdf'); await p.evaluate(() => Lumen.vault.fill()); await p.waitForFunction(() => Object.values(window.__vt.f).some((f) => f.sha), null, { timeout: 15000 });
  assert(await p.evaluate(() => !Object.keys(window.__vt.t).some((k) => /session|token|credits/.test(k)) && !JSON.stringify(window.__vt.t).includes('secret')), 'no secrets');
  await p.evaluate(() => { const f = Object.values(window.__vt.f)[0]; f.sha = 'x'; window.name = JSON.stringify(window.__vt); }); await wipe(p); await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.vault); await p.evaluate(phone);
  const got = await p.evaluate(() => Lumen.vault.start()); assert(got.books === 0 && got.failed === 1 && (await p.evaluate(async () => (await Lumen.app.db.all()).length)) === 0, 'a wrong checksum adds nothing ' + JSON.stringify(got));
  await p.evaluate(() => { window.__vt.free = 1e6; }); await add(p, 'İki.pdf'); await p.waitForTimeout(2500); const line = await p.evaluate(async () => Lumen.vault.line(await Lumen.vault.status())); assert(/yer yetmiyor/.test(line), 'a full phone says so: ' + line); await ctx.close();
});
test('second copy: a record the browser cannot read is never written over the good copy, and is made whole from it', async ({ boot }) => {
  const { ctx, p } = await boot({ mode: 'viewer' }); await p.evaluate(phone); await p.evaluate(() => Lumen.vault.start()); await add(p, 'Bir.pdf');
  const id = await p.evaluate(async () => { const b = (await Lumen.app.db.all())[0], r = await Lumen.app.db.get(b.id); r.title = 'Benim adım'; r.colls = ['Fizik']; await Lumen.app.db.put(r); await Lumen.vault.fill(); return b.id; });
  await p.evaluate(async (i) => { const get = IDBObjectStore.prototype.get, all = IDBObjectStore.prototype.getAll; let bad = true; const boom = (s) => { s.transaction.abort(); throw new DOMException('hurt'); };
    IDBObjectStore.prototype.getAll = function (...a) { return bad && this.name === 'books' ? boom(this) : all.apply(this, a); }; IDBObjectStore.prototype.get = function (...a) { return bad && this.name === 'books' && a[0] === i ? boom(this) : get.apply(this, a); };
    const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'books') { window.__put = a[0]; bad = false; } return put.apply(this, a); }; await Lumen.vault.fill(); window.__title = JSON.parse(window.__vt.t['rec:' + i]).title; }, id);
  assert((await p.evaluate(() => window.__title)) === 'Benim adım', 'the good copy stays'); await p.waitForFunction(() => window.__put, null, { timeout: 8000 });
  const r = await p.evaluate(async (i) => { const b = await Lumen.app.db.get(i); return { t: b.title, c: b.colls, s: b.blob && b.blob.size }; }, id); assert(r.t === 'Benim adım' && r.c[0] === 'Fizik' && r.s === fs.statSync(PDF).size, 'whole again ' + JSON.stringify(r)); await ctx.close();
});
test('evidence: the right sentence is found, a claim the page does not make is not', async ({ boot }) => {
  const { ctx, p } = await boot({});
  const r = await p.evaluate(() => { const F = Lumen.evidence.find;
    const tr = 'Hücre bölünmesi canlılığın temelidir. Mitoz sonunda birbirinin aynısı iki hücre oluşur. Mayoz ise üreme ana hücrelerinde görülür ve dört farklı hücre verir. Bitkiler ışıkla besin üretir.';
    const en = 'The treaty was signed in 1648. It ended thirty years of war in central Europe. Trade recovered slowly in the following decades.';
    const zh = '光合作用发生在叶绿体中。线粒体负责细胞呼吸并产生能量。植物需要水。';
    return { a: F(tr, 'Mayoz, üreme ana hücrelerinde gerçekleşir ve sonunda dört farklı hücre oluşur'), b: F(tr, 'Osmanlı Devleti 1299 yılında kuruldu'), c: F(en, 'A war of thirty years in Europe ended'), d: F(zh, '线粒体产生能量，负责呼吸'), e: F(tr, ''), f: F('', 'x y z') }; });
  assert(r.a && /^Mayoz/.test(r.a.text) && r.b === null && r.c && /^It ended/.test(r.c.text) && r.d && /^线粒体/.test(r.d.text) && r.e === null && r.f === null, JSON.stringify(r)); await ctx.close();
});
for (const mode of ['viewer', 'book']) test('evidence: a page button in an answer turns there and lights the sentence (' + mode + ')', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode }); await p.setInputFiles('#picker', { name: 'Bir.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(PDF) }); await p.waitForFunction(() => Lumen.app.current && Lumen.app.active(), null, { timeout: 20000 }); await p.waitForTimeout(900);
  const s = await p.evaluate(async () => { const t = await Lumen.app.active().src.text(2), l = Lumen.evidence.sentences(t).filter((x) => x.len > 40 && x.len < 220)[0]; return l && t.substr(l.start, l.len).replace(/\s+/g, ' '); }); assert(s, 'a sentence on page 3');
  await p.evaluate((x) => { const b = document.getElementById('ch-msgs'); b.innerHTML = '<div class="msg bot"><div class="md"><p>' + x.replace(/[<&]/g, '') + ' <button class="cite" data-p="2">p.3</button></p></div></div>'; b.querySelector('.cite').click(); }, s);
  await p.waitForFunction((m) => (m === 'viewer' ? document.querySelector('.sh.ev .sr') : Lumen.app.reader.sel && Lumen.app.reader.sel.evidence), mode, { timeout: 12000 });
  const seen = await p.evaluate((m) => (m === 'viewer' ? { page: Lumen.app.viewer.cur, n: document.querySelectorAll('.sh.ev .sr').length } : { page: Lumen.app.reader.visiblePages().includes(2) ? 2 : -1, t: Lumen.app.reader.sel.text() }), mode);
  assert(seen.page === 2 && (mode === 'viewer' ? seen.n > 0 : s.slice(0, 200).split(' ').filter((w) => seen.t.includes(w)).length > s.slice(0, 200).split(' ').length * 0.7), 'lit on page 3 ' + JSON.stringify([s, seen]));
  await p.evaluate(() => Lumen.evidence.clear()); assert(await p.evaluate((m) => (m === 'viewer' ? !document.querySelector('.sr') : !Lumen.app.reader.sel), mode), 'the light goes out'); assert(!errors.length, errors.join('|')); await ctx.close();
});
test('remember: a marked sentence or word becomes a gap card that leads back; two taps', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode: 'viewer' });
  const c = await p.evaluate(() => { const C = Lumen.remember.card, pg = 'Işık hızı boşlukta sabittir. Planck sabiti 1900 yılında ortaya atıldı. Enerji kesiklidir.'; return { a: C('Planck sabiti 1900 yılında ortaya atıldı.', pg), b: C('Planck', pg), c: C('ve', pg), d: C('', pg) }; });
  assert(c.a.b === '1900' && c.a.f.includes('_____') && !c.a.f.includes('1900') && c.b.b === 'Planck' && /^_____ sabiti/.test(c.b.f) && !c.c && !c.d, JSON.stringify(c));
  await p.setInputFiles('#picker', { name: 'Bir.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(PDF) }); await p.waitForFunction(() => Lumen.app.current && document.querySelector('.textLayer span'), null, { timeout: 20000 }); await p.waitForTimeout(600);
  await p.evaluate(() => { const w = [...document.querySelectorAll('.textLayer')][0], n = [...w.querySelectorAll('span')].sort((a, b) => b.textContent.length - a.textContent.length)[0]; const r = document.createRange(); r.selectNodeContents(n); getSelection().removeAllRanges(); getSelection().addRange(r); });
  await p.waitForSelector('#hl-bar:not(.hidden)'); const fit = await p.evaluate(() => { const b = document.getElementById('hl-mem').getBoundingClientRect(); return { l: b.left, r: b.right, w: innerWidth }; });
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); await p.evaluate(() => document.getElementById('hl-mem').click()); await p.waitForFunction(() => /Kart kaydedildi/.test(document.getElementById('toast').textContent), null, { timeout: 5000 });
  const d = await p.evaluate(() => { const k = Lumen.kv.keys('lumen.study.').find((x) => !/cfg/.test(x)), it = JSON.parse(Lumen.kv.getItem(k)).items; return { it, marks: Lumen.app.annots.items.length }; });
  assert(d.it.length === 1 && d.it[0].src === 'hl' && d.it[0].qt && d.it[0].p === 0 && d.marks === 1, 'the card and the mark ' + JSON.stringify([d, fit])); assert(!errors.length, errors.join('|')); await ctx.close();
});
