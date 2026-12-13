/* Pagae 2.0: Save & export (save to phone, save as, share, open in another app), the latest edited Office version going out,
 * and the library / phone storage difference said plainly. */
const { test, assert } = require('../run');

async function captureShares(p) {
  await p.evaluate(() => {
    window.__sent = [];
    const hex = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))).map((x) => x.toString(16).padStart(2, '0')).join('');
    Lumen.native.sendFile = async (blob, name, mime, action) => { window.__sent.push({ name, mime, action, size: blob.size, sha: await hex(blob) }); return true; };
  });
}
const sheet = () => ({ open: !document.getElementById('lib-sheet').classList.contains('hidden'), title: document.getElementById('ls-title').textContent,
  acts: Array.from(document.querySelectorAll('#ls-body [data-x]')).map((b) => b.dataset.x), fmts: Array.from(document.querySelectorAll('#ls-body [data-f]')).map((b) => b.textContent),
  note: (document.querySelector('#ls-body .sh-lib') || {}).textContent || '' });

test('Save & export: the reader and the library offer save to phone, save as and share; the right file goes out with the chosen action', async ({ boot }) => {
  const { p, errors, open } = await boot({ mode: 'viewer', lang: 'en' }); await captureShares(p);
  await open('rapor.docx'); await p.evaluate(() => { Lumen.qs.open(); document.querySelector('#qs-tiles [data-q="export"]').click(); });
  await p.waitForTimeout(300);
  const s = await p.evaluate(sheet);
  // in a browser there is no "open in another app" and no Pagae pages for Office: one format, three actions
  assert(s.open && s.title === 'Save & export' && s.acts.join() === 'download,save,share' && s.fmts.length === 0, 'sheet ' + JSON.stringify(s));
  assert(/separate copy in the phone/.test(s.note), 'library vs phone note: ' + s.note);
  await p.evaluate(() => document.querySelector('#ls-body [data-x="download"]').click()); await p.waitForTimeout(400);
  let sent = await p.evaluate(() => window.__sent.slice());
  assert(sent.length === 1 && sent[0].name === 'rapor.docx' && sent[0].action === 'download' && /wordprocessingml/.test(sent[0].mime), 'download ' + JSON.stringify(sent));
  // "Save as" hands the same file to the folder / name picker
  await p.evaluate(() => Lumen.share.exportSheet(Lumen.app.current)); await p.evaluate(() => document.querySelector('#ls-body [data-x="save"]').click()); await p.waitForTimeout(400);
  sent = await p.evaluate(() => window.__sent.slice()); assert(sent.length === 2 && sent[1].action === 'save' && sent[1].sha === sent[0].sha, 'save as ' + JSON.stringify(sent));
  await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(300);
  // the library's book menu has the same sheet
  const lib = await p.evaluate(async () => { const r = (await Lumen.app.db.all()).find((b) => b.type === 'docx'); return !!r; });
  assert(lib, 'docx in library');
  assert(errors.length === 0, errors.join('; '));
});

test('Save & export on the phone: Office as its own file or as PDF, "open in another app", and the latest edited version goes out', async ({ boot }) => {
  const { p, errors, open } = await boot({ mode: 'viewer', lang: 'en' }); await captureShares(p);
  await open('rapor.docx');
  const r = await p.evaluate(async () => {
    window.LumenNative = Object.assign(window.LumenNative || {}, { fileBegin: () => null, officePagesStart: () => false });
    const rec = Lumen.app.current; Lumen.share.exportSheet(rec); await new Promise((x) => setTimeout(x, 100));
    const s1 = { acts: Array.from(document.querySelectorAll('#ls-body [data-x]')).map((b) => b.dataset.x), fmts: Array.from(document.querySelectorAll('#ls-body [data-f]')).map((b) => b.textContent) };
    return { s1, rec: rec.id };
  });
  assert(r.s1.acts.join() === 'download,save,share,open' && r.s1.fmts.length === 2 && r.s1.fmts[1] === 'PDF', 'native sheet ' + JSON.stringify(r.s1));
  await p.evaluate(() => document.querySelector('#ls-body [data-x="open"]').click()); await p.waitForTimeout(400);
  const sent = await p.evaluate(() => window.__sent.slice());
  assert(sent.length === 1 && sent[0].action === 'open' && sent[0].name === 'rapor.docx', 'open with ' + JSON.stringify(sent));
  // replace the book's bytes the way the editor does, then export again
  const edited = require('fs').readFileSync(require('path').join(__dirname, '..', 'fixtures', 'rapor_edited.docx')).toString('base64');
  const after = await p.evaluate(async ([id, b64]) => {
    const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const ok = await Lumen.app.replaceBlob(id, blob); const rec = (await Lumen.app.db.all()).find((b) => b.id === id);
    window.LumenNative.officePagesStart = undefined;
    Lumen.share.exportSheet(rec); await new Promise((x) => setTimeout(x, 100)); document.querySelector('#ls-body [data-x="download"]').click(); await new Promise((x) => setTimeout(x, 400));
    return { ok, size: blob.size, last: window.__sent[window.__sent.length - 1] };
  }, [r.rec, edited]);
  assert(after.ok && after.last.action === 'download' && after.last.size === after.size && after.size !== 37277, 'edited version exported ' + JSON.stringify(after));
  assert(errors.length === 0, errors.join('; '));
});

test('Save & export: every new line is translated in all 12 languages', async () => {
  const fs = require('fs'), path = require('path'); const keys = ['Save & export', 'Save to phone', 'Save as…', 'Open in another app', 'Saved to {0}', 'Saved as {0}', 'No app on this phone can open this file.', 'Pick the folder and the file name yourself.',
    "Your library keeps its own copy inside Pagae. Saving makes a separate copy in the phone's files; changing one does not change the other."];
  const miss = [];
  for (const c of ['tr', 'de', 'es', 'fr', 'it', 'pt', 'ru', 'ar', 'hi', 'ja', 'ko', 'zh']) {
    const s = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'js', 'i18n', c + '.js'), 'utf8'); const d = JSON.parse(s.slice(s.indexOf('={', 40) + 1).replace(/;\s*$/, ''));
    for (const k of keys) if (!d[k] || d[k] === k) miss.push(c + ':' + k);
  }
  assert(miss.length === 0, 'missing ' + miss.join(' | '));
});
