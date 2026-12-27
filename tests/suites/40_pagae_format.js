'use strict';
/* Pagae 4.0: the .pagae file itself - what opens, what is refused, and that nothing inside it can run. */
const { test, assert } = require('../run.js'), fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '../fixtures/pagae'), WANT = JSON.parse(fs.readFileSync(path.join(DIR, 'expected.json'), 'utf8'));
const openIn = (p, name) => p.evaluate(async (b) => {
  const P = Lumen.pgd, f = new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))]); await P.need(); try {
    const d = await P.open(f), acts = d.doc.pages.reduce((n, q) => n + q.objs.reduce((m, o) => m + (o.act || []).length, 0), 0), links = JSON.stringify(d.doc).match(/"(javascript|data|file|intent|content):[^"]*"/gi);
    const res = new P.draw.Res(d); await P.text.fonts(d.doc); const c = await P.draw.page(res, 0, { k: 1, still: true }); res.close && res.close(); const svg = await Promise.all(Object.values(d.assets).filter((a) => a.type === 'image/svg+xml').map((a) => a.blob.text()));
    const one = P.check(d.doc, d.assets).doc, again = await P.open(await P.save(d)); return { opens: true, pages: d.doc.pages.length, lost: d.report.lost.length, unknown: d.report.unknown, tracks: d.doc.pages.reduce((n, q) => n + q.tracks.length, 0), acts, links, drawn: c.width > 10, svg: svg.join(''), same: JSON.stringify(again.doc) === JSON.stringify(one) };
  } catch (e) { return { opens: false, kind: e.pgd, text: e.message }; }
}, fs.readFileSync(path.join(DIR, name)).toString('base64'));

test('PAGAE files: every test file opens or is refused as it should, and is drawn; saving and opening again changes nothing', async ({ boot }) => {
  const { ctx, p, errors } = await boot(), out = []; p.on('request', (r) => { if (/example|evil|attacker/i.test(r.url())) out.push(r.url()); });
  for (const [name, w] of Object.entries(WANT)) {
    const r = await openIn(p, name); assert(r.opens === w.opens, `${name}: ${JSON.stringify(r).slice(0, 300)}`); if (!w.opens) { assert(r.kind === w.kind && r.text.length > 10, `${name} says ${r.kind}, not ${w.kind}`); continue; }
    assert(r.pages === w.pages && r.drawn && r.same, `${name}: ${JSON.stringify(Object.assign(r, { svg: '' }))}`); for (const k of ['lost', 'tracks', 'acts']) if (w[k] !== undefined) assert(r[k] === w[k], `${name} ${k} ${r[k]}, not ${w[k]}`); if (w.unknown) assert(r.unknown.join() === w.unknown.join(), name + ' ' + r.unknown);
    assert(!r.links, `${name} keeps an unsafe address: ${r.links}`); assert(!/<script|onload|foreignObject|https?:\/\/(?!www\.w3\.org)/i.test(r.svg), name + ' keeps code in a picture');
  }
  assert(await p.evaluate(() => window.__owned === undefined), 'nothing ran'); assert(!out.length, 'nothing was asked from outside: ' + out); assert(!errors.length, errors.join()); await ctx.close();
});

test('PAGAE files: a picture with code in it is cleaned when it is added; a file cut short during saving never replaces the good one', async ({ boot }) => {
  const { ctx, p } = await boot(); const r = await p.evaluate(async () => {
    const P = Lumen.pgd, d = P.create('x'), a = await P.addAsset(d, new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" onload="window.__owned=1"><script>window.__owned=1</script><a href="javascript:1"><path d="M0 0"/></a><rect width="9" height="9" fill="red" onclick="1"/><image href="https://example.com/a.png"/></svg>'], { type: 'image/svg+xml' }), 'a.svg'), t = await d.assets[a].blob.text();
    d.doc.pages = [{ id: 'p1', objs: [{ id: 'o1', type: 'text', x: 10, y: 10, w: 200, h: 50, paras: [{ k: 'p', r: [{ t: 'good' }] }] }], tracks: [] }]; const rec = await P.app.add(d), put = Lumen.app.db.put; d.doc.pages[0].objs[0].paras[0].r[0].t = 'new';
    // the storage keeps only half of the file, as when it runs full
    let n = 0; Lumen.app.db.put = function (x) { return n++ ? put.call(this, x) : put.call(this, Object.assign({}, x, { blob: x.blob.slice(0, x.blob.size >> 1) })); }; const ok = await P.app.store(rec, d); Lumen.app.db.put = put; const back = await P.app.load(rec); return { t, ok, text: back.doc.pages[0].objs[0].paras[0].r[0].t };
  }); assert(!/script|onload|onclick|javascript|https:\/\/example/i.test(r.t) && /<rect/.test(r.t), r.t); assert(r.ok === false && r.text === 'good', JSON.stringify(r)); await ctx.close();
});

test('PAGAE samples: both languages open with all their media, and nothing in them is left out', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); const r = await p.evaluate(async () => { const P = Lumen.pgd, out = []; await P.need(); for (const l of ['en', 'tr']) { document.documentElement.lang = l; for (const n of ['blackholes', 'anatomy', 'space', 'business', 'lesson', 'engineering', 'medicine', 'science', 'nature', 'sport']) { const d = await P.app.sample(n); const c = P.check(d.doc, d.assets); out.push([n, l, d.lang, d.doc.pages.length, d.report.lost.length + c.dropped + c.unknown.length, d.title]); } } return out; });
  for (const x of r) assert(x[1] === x[2] && x[3] >= 6 && x[4] === 0, JSON.stringify(x)); for (let i = 0; i < 10; i++) assert(r[i][3] === r[i + 10][3] || r[i][0] === 'lesson', 'same number of pages'); assert(!errors.length, errors.join()); await ctx.close();
});

const DOC = `(P) => { const d = P.create('k'); d.doc.pages = [{ id: 'p1', objs: [{ id: 'o1', type: 'text', x: 10, y: 10, w: 200, h: 50, paras: [{ k: 'p', r: [{ t: 'first' }] }] }], tracks: [] }, { id: 'p2', objs: [], tracks: [] }]; return d; }`;
test('PAGAE files: a picture added just before the app was ended comes back with the words; when the storage is full nothing kept is thrown away', async ({ boot }) => {
  const { ctx, p } = await boot(); const r = await p.evaluate(async (mk) => {
    const P = Lumen.pgd, A = Lumen.app, KV = Lumen.kv.big; await P.need(); const rec = await P.app.add(eval(mk)(P)), d = await P.app.load(rec), c = document.createElement('canvas'); c.width = c.height = 8; c.getContext('2d').fillRect(0, 0, 8, 8); const a = await P.addAsset(d, await new Promise((ok) => c.toBlob(ok, 'image/png')), 'x.png', { w: 8, h: 8 });
    d.doc.pages[0].objs.push({ id: 'o2', type: 'image', a, x: 0, y: 0, w: 50, h: 50 }); d.doc.pages[0].objs[0].paras[0].r[0].t = 'later'; await new Promise((ok) => setTimeout(ok, 20)); await P.app.journal.put(rec.id, d);
    const put = A.db.put; A.db.put = async () => { throw new Error('full'); }; await P.app.open(rec, {}); const kept = !!(await P.app.journal.get(rec.id)); await P.view.close(true); A.db.put = put;
    await P.app.open(rec, {}); const gone = !(await P.app.journal.get(rec.id)), left = (await KV.keys()).filter((k) => String(k).startsWith('pgj.' + rec.id)).length, back = await P.app.load(rec), o = back.doc.pages[0].objs; await P.view.close(true);
    return { kept, gone, left, text: o[0].paras[0].r[0].t, pic: !!(o[1] && o[1].a && back.assets[o[1].a] && back.assets[o[1].a].blob.size) };
  }, DOC); assert(JSON.stringify(r) === '{"kept":true,"gone":true,"left":0,"text":"later","pic":true}', JSON.stringify(r)); await ctx.close();
});

test('PAGAE files: a damaged text part opens as the last good version, and the file is not written over', async ({ boot }) => {
  const { ctx, p } = await boot(); const r = await p.evaluate(async (mk) => {
    const P = Lumen.pgd, A = Lumen.app; await P.need(); const d = eval(mk)(P), rec = await P.app.add(d); await P.app.snapshot(rec.id, d, ''); const full = await A.db.get(rec.id), dir = await P._zip.zipRead(full.blob), x = dir.get('document.json'), u = new Uint8Array(await full.blob.arrayBuffer()); for (let i = 0; i < x.csize; i++) u[x.off + 43 + i] = 0xff;
    full.blob = new Blob([u]); await A.db.put(full); const b = await P.app.load(rec), still = (await A.db.get(rec.id)).blob.size === u.length; let none = ''; await Lumen.kv.big.del('pgv.' + rec.id); try { await P.app.load(rec); } catch (e) { none = e.pgd || e.name; } return [b.fellBack > 0, b.doc.pages[0].objs[0].paras[0].r[0].t, still, none];
  }, DOC); assert(r[0] === true && r[1] === 'first' && r[2] === true && r[3], JSON.stringify(r)); await ctx.close();
});

test('PAGAE files: sizes a ZIP claims are not believed, a text of endless lines is cut, a link with a lone % and a far date do not stop an export', async ({ boot }) => {
  const { ctx, p } = await boot(); const r = await p.evaluate(async (mk) => {
    const P = Lumen.pgd; await P.need('view', 'export', 'ooxml'); const big = await P._zip.zipWrite([{ name: 'a', data: new Uint8Array(3e6), pack: true }]), x = (await P._zip.zipRead(big)).get('a'); x.size = 10; let bomb = ''; try { await P._zip.weigh(big, x, 1e6); } catch (e) { bomb = e.pgd; }
    const d = eval(mk)(P); d.doc.pages[0].objs[0].paras[0].r[0].a = 'https://example.com/50%'; const dd = P.check(d.doc, d.assets).doc; d.doc = dd; const pdf = await P.exp.pdf(d); d.created = 9e15; const again = await P.open(await P.save(d)), docx = await P.ooxml.docx(again);
    const long = P.check({ pages: [{ id: 'p', objs: [{ id: 'o', type: 'text', x: 0, y: 0, w: 9, h: 9, paras: '\n'.repeat(3e6) }] }] }, {}).doc.pages[0].objs[0].paras.length; return [bomb, await P._zip.weigh(big, x, 4e6), pdf.size > 500, docx.size > 500, long <= 20000];
  }, DOC); assert(r.join() === 'unsafe,3000000,true,true,true', r.join()); await ctx.close();
});
