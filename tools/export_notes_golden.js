#!/usr/bin/env node
/* Runs the web app's on-device summary (Efai.summarizeLocal in efai.js) on fixed texts and writes what it answers, so the
 * Kotlin port (notes/NotesCore.kt, Summary) can be compared value by value (android/app/src/test/resources/notes_golden.json). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
global.window = { Lumen: {} }; require(path.join(root, 'web/js/efai.js')); const E = global.window.Lumen.Efai;
const texts = [
  'Kuantum mekaniği, atom altı parçacıkların davranışını açıklar. Belirsizlik ilkesi, konum ve momentumun aynı anda kesin bilinemeyeceğini söyler. Işık hem dalga hem parçacık gibi davranır; buna dalga-parçacık ikiliği denir. Schrödinger denklemi dalga fonksiyonunun zamanla nasıl değiştiğini anlatır. Ölçüm yapıldığında dalga fonksiyonu çöker ve tek bir sonuç gözlenir. Süperpozisyon bir sistemin aynı anda birden çok durumda bulunabilmesidir.',
  'Photosynthesis converts light energy into chemical energy. Plants capture sunlight with chlorophyll in their leaves. The light reactions split water and release oxygen as a by-product. The Calvin cycle then fixes carbon dioxide into sugars. Without photosynthesis, most life on Earth would not have the energy it needs. Scientists study photosynthesis to design better solar cells and crops.',
  'Short. Too short. Nope.',
  'A single sentence that is long enough to count as one on its own without any full stop at the end',
  'İSTANBUL Boğazı iki kıtayı ayırır ve İstanbul tarihi boyunca önemli bir ticaret merkezi olmuştur. Ç harfi ile başlayan Çanakkale de stratejik bir boğazdır.\n\nBoğazlar ticaret ve savunma açısından önemlidir. 1453 yılında şehir fethedildi ve yeni bir dönem başladı. "Tarih" kelimesi burada geçer.',
  'Mitochondria are the powerhouse of the cell! Do they have their own DNA? Yes, mitochondria carry a small circular genome… Researchers think they were once free-living bacteria. (This idea is called endosymbiosis.) The theory explains many features of mitochondria and chloroplasts alike. 2024 studies confirmed several predictions of the theory in new species.',
  '',
];
const out = { cases: [] };
for (const t of texts) for (const n of [1, 4, 5]) { const r = E.summarizeLocal(t, n); out.cases.push({ text: t, n, result: r ? { bullets: r.bullets, keywords: r.keywords, lang: r.lang } : null, sentences: E.sentences(t) }); }
const dst = path.join(root, 'android/app/src/test/resources/notes_golden.json'); fs.writeFileSync(dst, JSON.stringify(out));
console.log('wrote', dst, '-', out.cases.length, 'cases'); process.exit(0);
