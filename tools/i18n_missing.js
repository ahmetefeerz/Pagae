#!/usr/bin/env node
/* Lists the texts of web/js that some language does not have yet:  node tools/i18n_missing.js [file.js ...]
 * Reads T('English', 'Türkçe') and i18n.t('English') calls with plain string arguments, and the names of the album designs. Prints JSON: { "English": { tr, missing: [codes] } } */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), JS = path.join(__dirname, '..', 'web', 'js');
const win = { Lumen: {} }; win.window = win; const ctx = vm.createContext(win), codes = fs.readdirSync(path.join(JS, 'i18n')).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)), dict = {};
for (const c of codes) { const s = fs.readFileSync(path.join(JS, 'i18n', c + '.js'), 'utf8'); dict[c] = JSON.parse(s.slice(s.indexOf('.' + c + '=') + c.length + 2).trim().replace(/;$/, '')); }
const files = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(JS).filter((f) => f.endsWith('.js')).concat(fs.readdirSync(path.join(JS, 'pgd')).map((f) => 'pgd/' + f), '../../webalbum/page.js'), out = {}, STR = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"`;
for (const f of files) { const s = fs.readFileSync(path.join(JS, f.replace(/^.*web[\\/]js[\\/]/, '')), 'utf8'), re = new RegExp(`(?:\\bT|i18n\\.t)\\(\\s*(${STR})\\s*(?:,\\s*(${STR}))?\\s*\\)`, 'g'), pair = new RegExp(`\\b[ns]: \\[(${STR}), (${STR})\\]`, 'g'); let m;   // names kept as { n: ['English', 'Türkçe'] }
  while ((m = re.exec(s) || (/^pgd.albumtpl/.test(f) && pair.exec(s)))) { const en = vm.runInContext(m[1], ctx), tr = m[2] ? vm.runInContext(m[2], ctx) : ''; const missing = codes.filter((c) => !(en in dict[c]) && !(c === 'tr' && tr)); if (missing.length) out[en] = { tr, missing: missing.length >= codes.length - 1 ? 'all' : missing }; } }
console.log(JSON.stringify(out, null, 1));
