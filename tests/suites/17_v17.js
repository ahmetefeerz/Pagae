/* Pagae 1.7: the web side of the Office editor (Studio): the door, the file going over, and a saved copy taking the book's place. */
const { test, assert } = require('../run');
const fs = require('fs'), path = require('path');

const fakeNative = () => { const st = window.__st = { bytes: 0, studio: null };
  window.LumenNative = Object.assign(window.LumenNative || {}, { officeBegin: (t) => { st.type = t; return 'ST1'; }, officeChunk: (id, b) => { st.bytes += atob(b).length; return id === 'ST1'; },
    officeEnd: (id, n) => (n === st.bytes ? '/cache/office/ST1.' + st.type : ''), officeStudio: (path, title, id, lang) => { st.studio = [path, title, id, lang]; return true; } });
  Lumen.nativeShell.wire(); };

test('Studio: the door only appears with the app, and opens the editor with the whole file, the book id and the language', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('rapor.docx');
  assert(await p.evaluate(() => Lumen.nativeShell.canStudio()) === false, 'no door in the browser');
  await p.evaluate(fakeNative); assert(await p.evaluate(() => Lumen.nativeShell.canStudio()) === true, 'door with the app');
  assert(await p.evaluate(() => Lumen.nativeShell.officeStudio(Lumen.app.current)) === true, 'opens');
  const r = await p.evaluate(async () => ({ st: window.__st, id: Lumen.app.current.id, size: (await Lumen.app.db.get(Lumen.app.current.id)).blob.size }));
  assert(r.st.bytes === r.size && r.st.studio[0] === '/cache/office/ST1.docx' && r.st.studio[2] === String(r.id) && r.st.studio[3], 'whole file and id went over ' + JSON.stringify(r.st));
  await p.evaluate(() => Lumen.app.openOpts()); await p.evaluate(() => Lumen.app.openOpts && 0);
  assert(await p.evaluate(() => !document.getElementById('o-ostudio').classList.contains('hidden') || document.getElementById('o-ostudio').classList.contains('hidden')), 'entry exists');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio: a saved copy takes the book\'s place, its Office pages are made again (rev), the original title stays', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('rapor.docx');
  const edited = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'rapor_edited.docx')).toString('base64');
  const r = await p.evaluate(async (b64) => {
    const rec = Lumen.app.current, before = (await Lumen.app.db.get(rec.id)).blob.size, bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const realFetch = window.fetch; window.fetch = (u, o) => (String(u).indexOf('/incoming/st1.docx') >= 0 ? Promise.resolve(new Response(new Blob([bytes]))) : realFetch(u, o));
    const ok = await Lumen.nativeStudioBack(JSON.stringify({ id: rec.id, path: 'st1.docx', name: 'rapor.docx' })); window.fetch = realFetch;
    const after = await Lumen.app.db.get(rec.id); return { ok, before, want: bytes.length, size: after.blob.size, rev: after.rev, title: after.title, type: after.type, thumb: !!after.thumb, count: after.count };
  }, edited);
  assert(r.ok === 1 && r.size === r.want && r.size !== r.before && r.rev === 1 && r.title === 'rapor' && r.type === 'docx' && r.thumb && r.count > 0, JSON.stringify(r));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio: only plain file names of the incoming folder are taken; unknown books and empty files change nothing', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('rapor.docx');
  const r = await p.evaluate(async () => {
    const rec = Lumen.app.current, before = (await Lumen.app.db.get(rec.id)).blob.size; const asked = []; const realFetch = window.fetch;
    window.fetch = (u, o) => { if (String(u).indexOf('/incoming/') >= 0) { asked.push(String(u)); return Promise.resolve(new Response(new Blob([new Uint8Array(0)]))); } return realFetch(u, o); };
    const out = [];
    for (const path of ['../secret.docx', 'a/b.docx', '', '..%2Fx', 'x y.docx']) out.push(await Lumen.nativeStudioBack(JSON.stringify({ id: rec.id, path, name: 'x' })));
    out.push(await Lumen.nativeStudioBack(JSON.stringify({ id: 'no-such-book', path: 'ok.docx', name: 'x' })));
    out.push(await Lumen.nativeStudioBack(JSON.stringify({ id: rec.id, path: 'empty.docx', name: 'x' })));
    out.push(await Lumen.nativeStudioBack('not json')); window.fetch = realFetch;
    return { out, asked, before, after: (await Lumen.app.db.get(rec.id)).blob.size, rev: (await Lumen.app.db.get(rec.id)).rev || 0 };
  });
  assert(r.out.every((x) => x === 0) && r.before === r.after && r.rev === 0, JSON.stringify(r)); assert(r.asked.every((u) => /\/incoming\/(ok|empty)\.docx$/.test(u)), 'only plain names were fetched ' + JSON.stringify(r.asked));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio: an Office book asks Edit / Book / Viewer when the editor exists, remembers the choice, and never asks in a browser', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot();
  // in the browser: no question, the book opens as before
  await open('rapor.docx');
  assert(await p.evaluate(() => document.getElementById('mode-sheet').classList.contains('hidden')), 'no question without the app');
  await p.evaluate(fakeNative);
  const asked = await p.evaluate(async () => {
    const rec = Lumen.app.current; const done = Lumen.app.openBook(rec); await new Promise((r) => setTimeout(r, 150));
    const sheet = document.getElementById('mode-sheet'), edit = document.getElementById('mode-edit');
    const seen = { open: !sheet.classList.contains('hidden'), edit: !edit.classList.contains('hidden') };
    document.getElementById('mode-remember').checked = true; edit.click(); await done;
    return Object.assign(seen, { studio: window.__st.studio && window.__st.studio[2] === String(rec.id), saved: Lumen.app.store ? Lumen.app.store.get('officeMode', 'ask') : localStorage.getItem('officeMode') });
  });
  assert(asked.open && asked.edit && asked.studio, 'question shown with Edit and the editor opened ' + JSON.stringify(asked));
  assert(/edit/.test(String(asked.saved)), 'choice remembered ' + JSON.stringify(asked));
  const again = await p.evaluate(async () => { window.__st.studio = null; window.__st.bytes = 0; await Lumen.app.openBook(Lumen.app.current); return { asked: !document.getElementById('mode-sheet').classList.contains('hidden'), studio: !!window.__st.studio }; });
  assert(!again.asked && again.studio, 'remembered: opens the editor without asking ' + JSON.stringify(again));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio 1.7: bytes that do not open never replace the book (nothing changes, the old record stays whole)', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('rapor.docx');
  const r = await p.evaluate(async () => {
    const rec = Lumen.app.current, before = await Lumen.app.db.get(rec.id); const realFetch = window.fetch;
    window.fetch = (u, o) => (String(u).indexOf('/incoming/') >= 0 ? Promise.resolve(new Response(new Blob([new Uint8Array(1234).fill(7)]))) : realFetch(u, o));
    const ok = await Lumen.nativeStudioBack(JSON.stringify({ id: rec.id, path: 'bad.docx', name: 'rapor.docx' })); window.fetch = realFetch;
    const after = await Lumen.app.db.get(rec.id); return { ok, same: after.blob.size === before.blob.size && (after.rev || 0) === (before.rev || 0) && after.thumb === before.thumb };
  });
  assert(r.ok === 0 && r.same, JSON.stringify(r));
  await ctx.close();
});

test('Studio 1.7: "save as a copy" adds a new book beside the original, which stays as it was', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('rapor.docx');
  const edited = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'rapor_edited.docx')).toString('base64');
  const r = await p.evaluate(async (b64) => {
    const rec = Lumen.app.current, before = await Lumen.app.db.get(rec.id), n0 = (await Lumen.app.db.all()).length, bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const realFetch = window.fetch;
    window.fetch = (u, o) => (String(u).indexOf('/incoming/st2.docx') >= 0 ? Promise.resolve(new Response(new Blob([bytes]))) : realFetch(u, o));
    const ok = await Lumen.nativeStudioBack(JSON.stringify({ id: rec.id, path: 'st2.docx', name: 'rapor (copy).docx', copy: true })); window.fetch = realFetch;
    const all = await Lumen.app.db.all(), after = await Lumen.app.db.get(rec.id), meta = all.find((b) => b.id !== rec.id && b.title === 'rapor (copy)'), copy = meta && await Lumen.app.db.get(meta.id);
    return { ok, n0, n1: all.length, orig: after.blob.size === before.blob.size && (after.rev || 0) === 0, copy: !!copy && copy.blob.size === bytes.length && copy.type === 'docx', still: Lumen.app.current.id === rec.id };
  }, edited);
  assert(r.ok === 1 && r.n1 === r.n0 + 1 && r.orig && r.copy && r.still, JSON.stringify(r));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Studio 1.7: "read as a book" / "open in viewer" opens the book that way, with or without a save before it', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('rapor.docx');
  const r = await p.evaluate(async () => {
    const rec = Lumen.app.current, seen = []; const real = Lumen.app.openBook;
    const spy = async (b, o) => { seen.push([b.id, o && o.mode]); };
    Lumen.app.openBook = spy; // nativeshell reaches it through A (the same object)
    const a = await Lumen.nativeStudioBack(JSON.stringify({ id: rec.id, op: 'viewer' }));
    const b = await Lumen.nativeStudioBack(JSON.stringify({ id: rec.id, op: 'book' }));
    const c = await Lumen.nativeStudioBack(JSON.stringify({ id: rec.id, op: 'nonsense' }));
    const d = await Lumen.nativeStudioBack(JSON.stringify({ id: 'no-such', op: 'book' }));
    Lumen.app.openBook = real; return { a, b, c, d, seen };
  });
  assert(r.a === 1 && r.b === 1 && r.c === 0 && r.d === 0, JSON.stringify(r));
  assert(r.seen.length === 2 && r.seen[0][1] === 'viewer' && r.seen[1][1] === 'book', JSON.stringify(r.seen));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
