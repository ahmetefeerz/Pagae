#!/usr/bin/env node
/* Runs the web app's Efai retrieval (efai.js: fold, detectLang, terms, DocIndex; chat.js: gather) on fixed books and questions
 * and writes what it answers, so the Kotlin port (efai/EfaiCore.kt) can be compared value by value
 * (android/app/src/test/resources/efai_golden.json). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
global.window = { Lumen: {} }; require(path.join(root, 'web/js/efai.js')); const E = global.window.Lumen.Efai;
const chat = fs.readFileSync(path.join(root, 'web/js/chat.js'), 'utf8'), at = chat.indexOf('  function gather(q, idx, extra) {'), end = chat.indexOf('\n  }\n', at);
if (at < 0 || end < 0) throw new Error('gather not found in chat.js');
const makeGather = (cur) => new Function('curPage', 'BUDGET', chat.slice(at, end + 4) + '\nreturn gather;')(() => cur, 8500);

const tr = [
  'Kuantum Fiziğine Giriş\n\nBu kitap, kuantum mekaniğinin temel kavramlarını sade bir dille anlatır. Atom altı parçacıkların davranışı klasik fizikle açıklanamaz.',
  'Birinci Bölüm: Işığın doğası\n\nIşık hem dalga hem parçacık gibi davranır; buna dalga-parçacık ikiliği denir.  Young’ın çift yarık deneyi girişim desenini gösterir. Fotoelektrik olay ise ışığın enerji paketlerinden, yani fotonlardan oluştuğunu kanıtlar.',
  'İkinci Bölüm: Belirsizlik ilkesi\n\nHeisenberg belirsizlik ilkesi, bir parçacığın konumu ve momentumunun aynı anda kesin olarak bilinemeyeceğini söyler. Ölçüm sistemi etkiler.\n\nBu ilke ölçüm aletlerinin kusurundan değil, doğanın kendisinden kaynaklanır.',
  '',
  'Üçüncü Bölüm: Schrödinger denklemi\n\nSchrödinger denklemi, dalga fonksiyonunun zamanla nasıl değiştiğini anlatır. Dalga fonksiyonunun karesi, parçacığı belirli bir yerde bulma olasılığını verir. ' + 'Süperpozisyon ilkesine göre bir sistem aynı anda birden çok durumda bulunabilir. '.repeat(30),
  'Sonuç\n\nKuantum mekaniği bugün yarı iletkenlerden lazerlere kadar pek çok teknolojinin temelidir. Kuantum bilgisayarlar süperpozisyon ve dolanıklıktan yararlanır.',
];
const en = [
  'Photosynthesis\n\nPhotosynthesis converts light energy into chemical energy. Plants capture sunlight with chlorophyll in the leaves of the plant.',
  'Chapter 1. The light reactions\n\nThe light reactions split water and release oxygen. Electrons move along the thylakoid membrane, pumping protons and making ATP.',
  'Chapter 2. The Calvin cycle\n\nThe Calvin cycle fixes carbon dioxide into sugars using ATP and NADPH. The enzyme RuBisCO is the most abundant protein on Earth.   It works slowly, so plants make a lot of it.',
  'Conclusion\n\nWithout photosynthesis most life on Earth would not have the energy it needs. Scientists study it to design better solar cells and crops.',
];
const out = { fold: [], lang: [], terms: [], books: [] };
for (const s of ['İstanbul’da ÇIĞ düştü', 'Fırtına FIRTINA firtina', 'Ölçüm: 3,5 m/s²!', 'Schrödinger   Denklemi', 'ÀÉÎõü ß', '']) out.fold.push({ s, fold: E.fold(s) });
for (const s of [tr.join(' '), en.join(' '), 'merhaba', 'the cat sat on the mat and it was happy', 'ışık ve ses nasıl yayılır?', 'What is the Calvin cycle?', '12345 67']) out.lang.push({ s: s.slice(0, 300), full: s, lang: E.detectLang(s) });
for (const [s, t] of [['Işığın doğası ve fotonların enerjisi nedir?', true], ['The leaves of the plants are capturing sunlight', false], ['kitapta belirsizlik ilkesi nerede anlatılıyor', true], ['a an the 123 xy', false]]) out.terms.push({ s, tr: t, terms: E.terms(s, t) });
const questions = ['Belirsizlik ilkesi nedir?', 'Bu kitabı kısaca özetle.', 'sayfa 3 ne anlatıyor', '5. sayfada ne var?', 'Bu sayfayı özetle.', 'Bu sayfayı yeni başlayan biri gibi sade anlat.', 'Dalga fonksiyonu ve olasılık', 'What is the Calvin cycle?', 'Give a short summary of this book.', 'Explain this page like I am a beginner.', 'page 2', 'p. 99 please', 'RuBisCO protein', 'zzz qqq', 'Kuantum bilgisayarlar neden önemli? Kitap ne diyor?'];
for (const [name, pages] of [['tr', tr], ['en', en]]) {
  const idx = new E.DocIndex(); pages.forEach((t, i) => { if (t.trim()) idx.addPage(i, t); }); idx.finish();
  const book = { name, pages, lang: idx.lang, chunks: idx.chunks.map((c) => ({ page: c.page, text: c.text, len: c.len })), searches: [], spread: [], gather: [] };
  for (const q of questions) book.searches.push({ q, k: 5, hits: idx.search(q, 5).map((c) => idx.chunks.indexOf(c)) });
  for (const b of [8500, 1200, -50]) book.spread.push({ budget: b, parts: idx.spread(b) });
  for (const cur of [0, 2]) for (const q of questions) for (const extra of ['', 'foton enerji']) { const g = makeGather(cur)(q, idx, extra); book.gather.push({ q, cur, extra, hits: g.hits, parts: g.map((p) => ({ page: p.page, text: p.text })) }); }
  out.books.push(book);
}
const dst = path.join(root, 'android/app/src/test/resources/efai_golden.json'); fs.writeFileSync(dst, JSON.stringify(out));
console.log('wrote', dst, '-', out.books.map((b) => b.name + ': ' + b.chunks.length + ' passages, ' + b.gather.length + ' gathers').join('; ')); process.exit(0);
