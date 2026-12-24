// The concepts as data: one source for every SVG. Shapes are drawn on a 100-unit field; [d, role] (role = colour name in the palettes).
import { readFileSync } from 'node:fs';
import { geo, con, word } from './letters.mjs';
const GL = JSON.parse(readFileSync(new URL('./glyphs.json', import.meta.url)));
export const NIGHT = '#141833', PAPER = '#F6E9D7', GOLD = '#F2BE73', INDIGO = '#5562D9', AMBER = '#B87318', INK = '#1B2145';
export const DARK = { page: PAPER, gold: GOLD, indigo: INDIGO, night: NIGHT };          // on dark grounds
export const LIGHT = { page: INK, gold: AMBER, indigo: INDIGO, night: NIGHT };           // on light grounds
const f = (n) => +n.toFixed(2);

// ---- wordmarks: return [[d, transform, role]], plus metrics (x-height = 100 units, top of x-height at y = 0)
const fromGeo = (L, s, gap, roles = {}) => { const w = word(L, s, gap); return { w: w.width, parts: w.parts.flatMap(([d, x, c]) => [[d, x, 'page']].concat(roles[c] ? [[L[roles[c]], x, 'gold']] : [])) }; };
const fromFont = (key, s, track, xh, top = 0) => { const k = 100 / xh, G = GL[key]; let x = 0; const parts = []; [...s].forEach((c, i) => { parts.push([G[c][0], f(x * k), 'page', f(k), 100 + top]); x += G[c][1] + (i < s.length - 1 ? track : 0); }); return { w: x * k, parts }; };
const E1 = 'M49 24.500V36.500A6.500 6.500 0 0 1 42.500 43H13V48.500A11.500 11.500 0 0 0 35.310 52.430L47.520 56.880A24.500 24.500 0 0 1 0 48.500V24.500A24.500 24.500 0 0 1 49 24.500ZM36 24.500A11.500 11.500 0 0 0 13 24.500V30H36Z';
const P1 = 'M0 24.500A24.500 24.500 0 0 1 49 24.500V48.500A24.500 24.500 0 0 1 13 70.130V105H0ZM36 24.500A11.500 11.500 0 0 0 13 24.500V48.500A11.500 11.500 0 0 0 36 48.500Z';
const G1 = 'M49 24.500A24.500 24.500 0 0 0 0 24.500V48.500A24.500 24.500 0 0 0 36 70.130V80.500A11.500 11.500 0 0 1 13.690 84.430L1.480 88.880A24.500 24.500 0 0 0 49 80.500ZM13 24.500A11.500 11.500 0 0 1 36 24.500V48.500A11.500 11.500 0 0 1 13 48.500Z';
const K73 = f(100 / 73);
const module4 = { w: (49 * 5 + 9 * 4) * K73, parts: [P1, 'a', G1, 'a', E1].map((d, i) => { const x = i * 58; return d === 'a' ? [E1, 0, 'page', 0, 0, `matrix(${-K73} 0 0 ${-K73} ${f((x + 49) * K73)} 100)`] : [d, 0, 'page', 0, 0, `matrix(${K73} 0 0 ${K73} ${f(x * K73)} 0)`]; }) };

// ---- shape helpers
const star = (x, y, a, b = a, k = 0.15) => `M${f(x)} ${f(y - a)}Q${f(x + k * b)} ${f(y - k * a)} ${f(x + b)} ${f(y)}Q${f(x + k * b)} ${f(y + k * a)} ${f(x)} ${f(y + a)}Q${f(x - k * b)} ${f(y + k * a)} ${f(x - b)} ${f(y)}Q${f(x - k * b)} ${f(y - k * a)} ${f(x)} ${f(y - a)}Z`;
const rot = (x, y, deg, cx = 50, cy = 50) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return `${f(cx + (x - cx) * c - (y - cy) * s)} ${f(cy + (x - cx) * s + (y - cy) * c)}`; };
/** a rounded page (square of side n, corner r) turned by [deg] around the field's centre */
const page = (n, r, deg) => { const a = 50 - n / 2, b = 50 + n / 2, p = (x, y) => rot(x, y, deg), A = `A${f(r)} ${f(r)} 0 0 1 `; return `M${p(a + r, a)}L${p(b - r, a)}${A}${p(b, a + r)}L${p(b, b - r)}${A}${p(b - r, b)}L${p(a + r, b)}${A}${p(a, b - r)}L${p(a, a + r)}${A}${p(a + r, a)}Z`; };
const whirl = (deg, n0, count, k = 1) => { const s = k / (Math.cos(deg * Math.PI / 180) + Math.sin(deg * Math.PI / 180)); return Array.from({ length: count }, (_, i) => page(n0 * s ** i, n0 * s ** i * 0.17, deg * i)); };
const [w1, w2, w3, w4] = whirl(20, 92, 4, 1), [m1, m2, m3] = whirl(22, 92, 3, 0.94);
/** right half of a disc of radius r, hinged at (hx, hy) and opened by [deg] */
const openHalf = (r, hx, hy, deg) => { const e = rot(hx, hy - 2 * r, deg, hx, hy); return `M${hx} ${hy}A${r} ${r} 0 0 0 ${e}Z`; };
const EB = 'M92.500 38V50A6.500 6.500 0 0 1 86 56.500H56.500V62A11.500 11.500 0 0 0 78.810 65.930L91.020 70.380A24.500 24.500 0 0 1 43.500 62V38A24.500 24.500 0 0 1 92.500 38ZM79.500 38A11.500 11.500 0 0 0 56.500 38V43.500H79.500Z';
const AB = 'M7.500 62V50A6.500 6.500 0 0 1 14 43.500H43.500V38A11.500 11.500 0 0 0 21.190 34.070L8.980 29.620A24.500 24.500 0 0 1 56.500 38V62A24.500 24.500 0 0 1 7.500 62ZM20.500 62A11.500 11.500 0 0 0 43.500 62V56.500H20.500Z';
const K = con(), pj = K.p[0] + 'M-24 0H1V24L-6 17Z', lens = 'M26.010 57.170A26 43 -16 1 1 75.990 42.830A26 43 -16 1 1 26.010 57.170Z';
const half = (s, e, g) => { const y = f(52 - e / 2), z = f(52 + e / 2), x = 50 + s * g; const X = (d) => f(x + s * d); return `M${x} 0C${X(3)} ${f(y * 0.62)} ${X(14)} ${f(y - 3)} ${50 + s * 48} ${y}V${z}C${X(24)} ${f(z - 2)} ${X(8)} ${f(z + (98 - z) * 0.35)} ${x} 98Z`; };

export const CONCEPTS = [
  { id: '01', slug: 'kalkan-sayfa', name: 'Kalkan Sayfa', dir: 'Mevcut logonun evrimi', R: 32,
    shapes: [['M3 46C17 37 35 38 47.500 49V90C36 78 18 76 3 83Z', 'page'], ['M52.500 47C56 27 70 12 91 5L97 47C76 49 60 62 52.500 88Z', 'page'], ['M59 87C66 70 80 59 97 54V83C83 77 70 78 59 87Z', 'gold'], [star(26, 18, 18, 16, 0.16), 'gold']],
    word: fromFont('inter', 'Pagae', -8, 546), font: 'Inter SemiBold (SIL OFL 1.1), konturlara çevrildi' },
  { id: '02', slug: 'aralanan-disk', name: 'Aralanan Disk', dir: 'Minimal geometrik sembol', R: 29.5,
    shapes: [['M43 14A36 36 0 0 0 43 86Z', 'page'], [openHalf(36, 49, 86, 20), 'gold']],
    word: fromGeo(geo(20), 'pagae', 14), font: 'Özel çizim (tek çember modülü, çizgi 20/100)' },
  { id: '03', slug: 'yaprak-p', name: 'Yaprak P', dir: 'Kitap ve dönen sayfa', R: 32,
    shapes: [['M17 4H50A37 37 0 0 1 86.800 37C58 35 41 48 41 74V96H17Z', 'page'], ['M86.800 43A37 37 0 0 1 50 78H47V74C47 54 60 42 86.800 43Z', 'gold']],
    word: fromGeo(geo(24), 'pagae', 12), font: 'Özel çizim (tek çember modülü, çizgi 24/100)' },
  { id: '04', slug: 'ae-bitisik', name: 'Æ Bitişiği', dir: 'Harflerden özgün monogram', R: 32, xh: 54,
    shapes: [[EB, 'gold'], [AB, 'page']],
    word: module4, font: 'Özel çizim (sembolün kendi modülünden: r 24,5 / 11,5)' },
  { id: '05', slug: 'isik-araligi', name: 'Işık Aralığı', dir: 'Dijital okuma ve teknoloji', R: 32,
    shapes: [['M3 19A9 9 0 0 1 12 10H36C43 10 47 14 47 20C47 37 38 46 21 48C38 50 47 59 47 76V91C42 86 36 84 29 84H12A9 9 0 0 1 3 75Z', 'page'], ['M97 19A9 9 0 0 0 88 10H64C57 10 53 14 53 20C53 37 62 46 79 48C62 50 53 59 53 76V91C58 86 64 84 71 84H88A9 9 0 0 0 97 75Z', 'gold']],
    word: fromGeo(geo(22), 'Pagae', 13), font: 'Özel çizim (tek çember modülü, çizgi 22/100)' },
  { id: '06', slug: 'girdap', name: 'Girdap', dir: 'Derinlik ve katman', R: 32.5,
    shapes: [[w1, 'indigo'], [w2, 'gold'], [w3, 'cream'], [w4, 'night']], mono: [m1 + m2 + m3], evenodd: true,
    word: fromGeo(geo(22), 'pagae', 13), font: 'Özel çizim (tek çember modülü, çizgi 22/100)' },
  { id: '07', slug: 'jenson-p', name: 'Jenson p', dir: 'Zamansız tipografik logo', R: 32.5, bg: 'paper', dark: { gold: '#D08A2E' },
    shapes: [[pj, 'page'], [lens, 'gold']], mono: [pj],
    word: fromGeo(K, 'pagae', 10, { e: 'bar' }), font: 'Özel çizim (hümanist kontrast, eğik eksen −16°)' },
  { id: '08', slug: 'aralik', name: 'Aralık', dir: 'Premium, sessiz, ikonik sembol', R: 29.5, xh: 46,
    shapes: [['M46 4.170A46 46 0 0 0 46 95.830A67 67 0 0 1 46 4.170Z', 'page'], ['M54 4.170A46 46 0 0 1 54 95.830A67 67 0 0 0 54 4.170Z', 'page'], [star(50, 50, 38, 13, 0.16), 'gold']],
    word: fromFont('libertine', 'PAGAE', 90, 650), font: 'Linux Libertine G Display (SIL OFL 1.1 seçeneğiyle), konturlara çevrildi' },
  { id: '09', slug: 'sayfa-yildizi', name: 'Sayfa Yıldızı', dir: 'Ek yön: tek gövdede yıldız ve kitap', R: 32,
    shapes: [[half(-1, 18, 0), 'page'], [half(1, 18, 0), 'gold']], mono: [half(-1, 18, 3) + half(1, 18, 3)],
    word: fromFont('libertine', 'Pagae', 0, 430), font: 'Linux Libertine G Display (SIL OFL 1.1 seçeneğiyle), konturlara çevrildi' },
];
DARK.cream = LIGHT.cream = PAPER;
