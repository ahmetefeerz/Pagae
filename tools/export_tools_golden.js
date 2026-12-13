#!/usr/bin/env node
/* Runs the web tools' pure helpers (pdftools.js ranges, textbox.js wrap) on fixed inputs and writes what they answer, so the
 * Kotlin ports (tools/ToolCore.kt) can be compared value by value (android/app/src/test/resources/tools_golden.json). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const grab = (file, start) => { const s = fs.readFileSync(path.join(root, file), 'utf8'), a = s.indexOf(start); let d = 0, i = s.indexOf('{', a); for (; i < s.length; i++) { if (s[i] === '{') d++; else if (s[i] === '}' && --d === 0) break; } return s.slice(a, i + 1); };
const ranges = new Function('T', grab('web/js/pdftools.js', 'function ranges(s, n)') + '\nreturn ranges;')((en) => en);
const wrap = new Function(grab('web/js/textbox.js', 'function wrap(txt, measure, maxW)') + '\nreturn wrap;')();
const out = { ranges: [], wrap: [] };
for (const [s, n] of [['1-3, 7', 10], ['10-', 12], ['-3', 9], ['5-2', 8], ['odd', 7], ['EVEN', 6], ['tek', 5], ['çift', 5], ['3;3, 3 4', 6], ['  ', 4], ['1-20', 10], ['0', 5], ['2–4', 6], ['x', 5], ['1--2', 5], ['7', 7], ['8', 7], ['1, 2-', 3]]) {
  try { out.ranges.push({ s, n, ok: ranges(s, n) }); } catch (e) { out.ranges.push({ s, n, err: /Cannot read/.test(e.message) ? 'UNREADABLE' : 'RANGE' }); }
}
const mono = (str) => str.length * 10;                                           // every character 10 wide: easy to reason about
const prop = (str) => [...str].reduce((w, c) => w + (/[ilI.,']/.test(c) ? 4 : /[mwMW]/.test(c) ? 15 : c === ' ' ? 5 : 9), 0);
for (const [t, w] of [['Merhaba dünya bu bir deneme metnidir', 100], ['Kısa', 100], ['Süperkalifrajilistikekspialidos çok uzun', 80], ['iki\nsatır  burada', 60], ['', 50], ['   baştaki boşluk', 70], ['a b c d e f g h i j k', 30], ['Mimar Sinan ile İlim', 90]]) {
  out.wrap.push({ t, w, mono: wrap(t, mono, w), prop: wrap(t, prop, w) });
}
const dst = path.join(root, 'android/app/src/test/resources/tools_golden.json'); fs.writeFileSync(dst, JSON.stringify(out)); console.log('wrote', dst, out.ranges.length, 'ranges,', out.wrap.length, 'wraps'); process.exit(0);
