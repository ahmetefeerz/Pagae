#!/usr/bin/env node
/* Runs the web app's study logic (study_core.js) on a fixed deck and writes what it answers, so the Kotlin port can be compared
 * value by value (android/app/src/test/resources/study_golden.json). Random choices use the same small generator on both sides. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const efai = fs.readFileSync(path.join(root, 'web/js/efai.js'), 'utf8'), m = /const fold = (\(s\) => [^\n]+;)/.exec(efai); if (!m) throw new Error('fold not found in efai.js');
global.window = { Lumen: { Efai: { fold: eval(m[1].replace(/;$/, '')) } } };
require(path.join(root, 'web/js/study_core.js')); const C = global.window.Lumen.StudyCore;
let seed = 0; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; Math.random = rnd;
const NOW = 1790000000000, DAY = 864e5;
const mk = (id, t, x = {}) => Object.assign({ id, t, q: 'Soru ' + id, o: t === 'q' ? ['bir', 'iki', 'üç', 'dört'] : [], a: t === 'q' ? 1 : -1, e: 'Cevap ' + id, tp: '' }, x);
const deck = () => [
  mk('q1', 'q', { tp: 'Dalga', n: 3, ok: 2, bad: 1, box: 2, due: NOW - 2 * DAY }), mk('q2', 'q', { tp: 'Dalga' }), mk('q3', 'q', { tp: 'Dalga', n: 4, ok: 1, bad: 3, box: 1, due: NOW + DAY }),
  mk('q4', 'q', { tp: 'Parçacık', n: 2, ok: 2, bad: 0, box: 4, due: NOW + 9 * DAY }), mk('q5', 'q', { tp: 'Parçacık', a: -1 }), mk('q6', 'q', { o: ['doğru', 'yanlış'], a: 0, kind: 'tf' }), mk('q7', 'q', { o: ['a', 'b'], a: 0 }),
  mk('c1', 'c', { tp: 'Dalga', n: 1, ok: 0, bad: 1, box: 0, due: NOW - 1000 }), mk('c2', 'c', { tp: 'Parçacık' }), mk('c3', 'c', {}), mk('c4', 'c', { n: 5, ok: 5, bad: 0, box: 6, due: NOW + 70 * DAY }),
  mk('s1', 's', { e: 'Belirsizlik ilkesi konum ve momentumun aynı anda bilinemeyeceğini söyler', k: ['belirsizlik ilkesi', 'konum ve momentum'] }), mk('s2', 's', { tp: 'Dalga', n: 2, ok: 1, bad: 1, box: 1, due: NOW - 5 * DAY }),
  mk('q8', 'q', { tp: 'Optik' }), mk('q9', 'q', { tp: 'Optik' }), mk('q10', 'q', { tp: 'Optik', n: 1, ok: 0, bad: 1, box: 0, due: NOW - 10 }), mk('q11', 'q', { tp: 'Optik', n: 6, ok: 2, bad: 4, box: 2, due: NOW + 2 * DAY }),
];
const pickState = (it) => ({ id: it.id, box: it.box || 0, n: it.n || 0, ok: it.ok || 0, bad: it.bad || 0, due: it.due || 0, last: it.last || 0 });
const out = { now: NOW, deck: deck(), fold: [], grades: [], sessions: [], shorts: [] };
for (const s of ['İstanbul’da ÇIĞ düştü', 'Ölçüm: 3,5 m/s²!', 'ŞİİR ığdır', 'Schrödinger   Denklemi', '', 'ÀÉÎõü ß']) out.fold.push({ s, fold: global.window.Lumen.Efai.fold(s), norm: C.norm(s) });
{ const it = mk('g', 'c'); let t = NOW; for (const g of [2, 2, 3, 1, 0, 2, 3, 3, 3, 3, 1, 1, 0, 3, 2]) { C.grade(it, g, t); out.grades.push({ g, now: t, state: pickState(it) }); t += 3 * DAY + 1234; } }
out.counts = C.counts(deck(), NOW); out.usable = deck().map((x) => C.usable(x));
out.topics = C.topicStats(deck().filter(C.usable)).map((r) => ({ topic: r.topic, n: r.n, seen: r.seen, ok: r.ok, bad: r.bad, box: r.box, acc: r.acc, mastery: r.mastery }));
for (const o of [{ mode: 'study', n: 10 }, { mode: 'study', n: 5 }, { mode: 'study', n: 40 }, { mode: 'exam', n: 4 }, { mode: 'exam', n: 30 }, { mode: 'study', n: 6, topic: 'Dalga' }, { mode: 'study', n: 6, only: 'c' }, { mode: 'study', n: 8, topic: 'Optik' }, { mode: 'study', n: 3, topic: 'Yok' }])
  for (const sd of [1, 7, 12345]) { seed = sd; out.sessions.push(Object.assign({ seed: sd }, o, { ids: C.buildSession(deck(), Object.assign({ now: NOW }, o)).map((x) => x.id) })); }
const s1 = deck().find((x) => x.id === 's1'), s2 = deck().find((x) => x.id === 's2');
for (const [u, it] of [['Belirsizlik ilkesi: konum ile momentum birlikte bilinemez', s1], ['belirsizlik ilkesidir', s1], ['enerji korunur', s1], ['', s1], ['KONUMU ve MOMENTUMU', s1], ['Cevap s2', s2], ['cevabi bilmiyorum', s2], ['   ', s2]]) out.shorts.push({ user: u, id: it.id, score: C.checkShort(u, it) });
const dst = path.join(root, 'android/app/src/test/resources/study_golden.json'); fs.writeFileSync(dst, JSON.stringify(out));
console.log('wrote', dst, '-', out.sessions.length, 'sessions,', out.grades.length, 'grades,', out.shorts.length, 'short answers'); process.exit(0);
