#!/usr/bin/env node
/* Runs the web app's reading-aloud text work (web/js/tts.js: chunks, guess) on fixed texts, for reading/Speech.kt
 * (android/app/src/test/resources/speech_golden.json). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
global.window = { Lumen: {} }; require(path.join(root, 'web/js/tts.js')); const T = global.window.Lumen.tts;
const long = 'Kuantum mekaniği atom altı parçacıkların davranışını açıklar ve bu cümle bilerek çok uzun tutuldu ki hiçbir nokta olmadan bölünmesi gereksin '.repeat(6);
const texts = ['Işık hem dalga hem parçacıktır. Ölçüm sistemi etkiler! Peki neden? Çünkü… belirsizlik vardır.', long, 'Short one.', '  spaced  out   text  .  Next  ', 'The cat and the dog went to the park with the ball, and it was fun for all of them as it was sunny and warm.',
  'Привет как дела это русский текст для проверки языка', 'これは日本語のテキストです。言語の確認のため。', '这是一个中文文本用于检测语言的功能是否正常', 'مرحبا هذا نص عربي لاختبار اللغة', 'Bonjour le monde', '"Quoted." (Paren.) [Bracket.] Done', ''];
const out = texts.map((t) => ({ t, c: T.chunks(t), c80: T.chunks(t, 80), g: T.guess(t) }));
const dst = path.join(root, 'android/app/src/test/resources/speech_golden.json'); fs.writeFileSync(dst, JSON.stringify(out)); console.log('wrote', dst, out.length);
