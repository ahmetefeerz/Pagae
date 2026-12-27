/* The two languages of a sample use the same pictures, films and models: only the English file ships with them, the Turkish one as its text and layout.
 * node tools/samples/share.js   after build.js: web/samples/<name>.{en,tr}.pagae -> <name>.pagae + <name>.tr.json + <name>.<language>.webp (covers) */
'use strict';
const fs = require('fs'), path = require('path'), JSZip = require('../../web/vendor/jszip.min.js'), DIR = path.join(__dirname, '../../web/samples');
(async () => {
  const names = fs.readdirSync(DIR).filter((f) => /\.en\.pagae$/.test(f)).map((f) => f.slice(0, -9)); let total = 0;
  for (const n of names) {
    const read = async (l) => { const z = await JSZip.loadAsync(fs.readFileSync(path.join(DIR, `${n}.${l}.pagae`))); const c = z.file('thumbnails/cover.webp'); if (c) fs.writeFileSync(path.join(DIR, `${n}.${l}.webp`), await c.async('nodebuffer')); return { man: JSON.parse(await z.file('manifest.json').async('string')), doc: await z.file('document.json').async('string') }; };
    const en = await read('en'), tr = await read('tr'), by = new Map(Object.entries(en.man.assets).map(([k, a]) => [a.sha256, k])); let doc = tr.doc;
    for (const [k, a] of Object.entries(tr.man.assets)) { const to = by.get(a.sha256); if (!to) throw new Error(`${n}: ${a.name} is not the same in both languages`); doc = doc.split(`"${k}"`).join(`"${to}"`); }
    fs.writeFileSync(path.join(DIR, `${n}.tr.json`), JSON.stringify({ title: tr.man.title, author: tr.man.author, lang: 'tr', doc: JSON.parse(doc) })); fs.renameSync(path.join(DIR, `${n}.en.pagae`), path.join(DIR, `${n}.pagae`)); fs.unlinkSync(path.join(DIR, `${n}.tr.pagae`));
  }
  for (const f of fs.readdirSync(DIR)) total += fs.statSync(path.join(DIR, f)).size; console.log(`${names.join(', ')}: ${(total / 1048576).toFixed(2)} MB in all`);
})().catch((e) => { console.error(e); process.exit(1); });
