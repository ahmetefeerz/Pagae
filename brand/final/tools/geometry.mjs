// The Pagae mark and wordmark as geometry. Everything that ships is computed from this file.
import { outline } from './path.mjs';
/**
 * The mark: two pages; the star is only the space between them.
 * g: half the spine gap, sy: height of the star's arms, arm: their reach from the spine axis, u / d: length of the star above / below its arms,
 * w: how far the star's side hugs the spine (small = fuller star), q: opening of the arm tips, ri: softness of the inner top corner,
 * ly / ty: left page's outer / spine top, rty / ry: right page's outer / spine top, lift: controls of the right page's top curve.
 */
const page = (o) => { const i = 50 - o.g, j = 50 + o.g, a = o.arm - o.g; return {
  left: [{ p: [3, o.ly], r: 4.5, c: [[16, o.ly - 4], [34, o.ly - 0.5]] }, { p: [i, o.ty], r: o.ri }, { p: [i, o.sy - o.u], c: [[i, o.sy - o.u * (1 - o.w)], [i - a * (1 - o.w) * 0.9, o.sy - o.u * o.q]] },
    { p: [50 - o.arm, o.sy], r: 1, c: [[i - a * (1 - o.w) * 0.9, o.sy + o.d * o.q], [i, o.sy + o.d * (1 - o.w)]] }, { p: [i, o.sy + o.d] }, { p: [i, 91], r: 1.2, c: [[i - 10, 82.5], [21, 80]] }, { p: [3, 83], r: 4.5 }],
  right: [{ p: [j, o.ry], r: o.ri, c: o.lift }, { p: [92, o.rty], r: 4.5 }, { p: [99, 81], r: 4.5, c: [[81, 79], [j + 10, 82.5]] }, { p: [j, 91], r: 1.2 }, { p: [j, o.sy + o.d], c: [[j, o.sy + o.d * (1 - o.w)], [j + a * (1 - o.w) * 0.9, o.sy + o.d * o.q]] },
    { p: [50 + o.arm, o.sy], r: 1, c: [[j + a * (1 - o.w) * 0.9, o.sy - o.u * o.q], [j, o.sy - o.u * (1 - o.w)]] }, { p: [j, o.sy - o.u] }] }; };
const M1 = { g: 4, sy: 53.5, arm: 26, u: 26, d: 25, w: 0.6, q: 0.21, ri: 4, ly: 11, ty: 21.5, rty: 4, ry: 22, lift: [[58, 11], [73, 4.8]] };
export const VARIANTS = { A: M1, B: { ...M1, w: 0.54, q: 0.2, arm: 27, u: 27, d: 26 }, C: { ...M1, rty: 8.5, ly: 10, ty: 21, lift: [[59, 13], [74, 9]] }, D: { ...M1, sy: 52.5, arm: 25, w: 0.5, q: 0.26, u: 26, d: 26 } };
export const MARK = page(VARIANTS.B);
/** both pages as path data, scaled by k and then moved */
export const mark = (k = 1, dx = 0, dy = 0, m = MARK) => [outline(m.left, k, dx, dy), outline(m.right, k, dx, dy)];
export const variant = (v) => mark(1, 0, 0, page(VARIANTS[v]));

// ---- small drawings, on their own pixel grids: wider gap, shorter and thicker star
const smallPages = ({ l, i, j, ty, ly, ry, rty, rx, bx, by, sp, cy, a, u, d, w, q, r, tr, ri, s }) => [
  [{ p: [l, ly], r, c: [[l + 3.5 * s, ly - 0.6 * s], [i - 3 * s, ly + 0.4 * s]] }, { p: [i, ty], r: ri }, { p: [i, cy - u], c: [[i, cy - u * (1 - w)], [i - a * 0.45, cy - u * q]] }, { p: [i - a, cy], r: tr, c: [[i - a * 0.45, cy + d * q], [i, cy + d * (1 - w)]] }, { p: [i, cy + d] }, { p: [i, sp], r: 0.3 * s, c: [[i - 2.4 * s, sp - 1.9 * s], [l + 4 * s, by - 0.4 * s]] }, { p: [l, by], r }],
  [{ p: [j, ry], r: ri, c: [[j + s, ry - 2 * s], [rx - 4 * s, rty + 0.3 * s]] }, { p: [rx, rty], r }, { p: [bx, by], r, c: [[bx - 4 * s, by - 0.4 * s], [j + 2.4 * s, sp - 1.9 * s]] }, { p: [j, sp], r: 0.3 * s }, { p: [j, cy + d], c: [[j, cy + d * (1 - w)], [j + a * 0.45, cy + d * q]] }, { p: [j + a, cy], r: tr, c: [[j + a * 0.45, cy - u * q], [j, cy - u * (1 - w)]] }, { p: [j, cy - u] }]];
const S24 = smallPages({ s: 1, l: 2, i: 11, j: 13, ty: 6, ly: 3.5, ry: 6, rty: 2, rx: 21, bx: 22, by: 18.5, sp: 21, cy: 12.5, a: 4, u: 5, d: 5, w: 0.5, q: 0.22, r: 0.8, tr: 0.35, ri: 0.6 });
const S16 = smallPages({ s: 0.67, l: 1, i: 7, j: 9, ty: 4.2, ly: 2.6, ry: 4.2, rty: 1.6, rx: 14.4, bx: 15, by: 12.8, sp: 14.4, cy: 8.5, a: 2.4, u: 3.4, d: 3.4, w: 0.45, q: 0.3, r: 0.6, tr: 0.25, ri: 0.4 });
export const small24 = (k = 1, dx = 0, dy = 0) => S24.map((n) => outline(n, k, dx, dy));
export const small16 = (k = 1, dx = 0, dy = 0) => S16.map((n) => outline(n, k, dx, dy));

// ---- wordmark: one circle module (R 50, stroke 24); cap top at y = 0, baseline at y = 142, descender to 196
const c30 = Math.cos(Math.PI / 6), t = 34 * Math.PI / 180, b = 10, H = Math.sqrt(2500 - b * b), h = Math.sqrt(676 - b * b), v = Math.sqrt(2500 - 26 * 26);
const LETTERS = {
  P: [['M', 0, 0], ['L', 50, 0], ['A', 46, 1, 50, 92], ['L', 24, 92], ['L', 24, 142], ['L', 0, 142], ['Z'], ['M', 24, 24], ['L', 24, 68], ['L', 50, 68], ['A', 22, 0, 50, 24], ['Z']],
  a: [['M', 76, 42], ['L', 100, 42], ['L', 100, 142], ['L', 76, 142], ['L', 76, 92 + v], ['A', 50, 1, 76, 92 - v, 1], ['Z'], ['M', 76, 92], ['A', 26, 0, 24, 92], ['A', 26, 0, 76, 92], ['Z']],
  g: [['M', 76, 42], ['L', 100, 42], ['L', 100, 146], ['A', 50, 1, 50 - 50 * c30, 171], ['L', 50 - 26 * c30, 159], ['A', 26, 0, 76, 146], ['L', 76, 92 + v], ['A', 50, 1, 76, 92 - v, 1], ['Z'], ['M', 76, 92], ['A', 26, 0, 24, 92], ['A', 26, 0, 76, 92], ['Z']],
  e: [['M', 50 + H, 92 + b], ['L', 50 - h, 92 + b], ['A', 26, 0, 50 + 26 * Math.cos(t), 92 + 26 * Math.sin(t)], ['L', 50 + 50 * Math.cos(t), 92 + 50 * Math.sin(t)], ['A', 50, 1, 50 + H, 92 + b, 1], ['Z'], ['M', 50 + h, 92 - b], ['A', 26, 0, 50 - h, 92 - b], ['Z']],
};
const n2 = (x) => String(+x.toFixed(2));
const GAPS = [4, 11, 11, 11], WIDTH = { P: 96, a: 100, g: 100, e: 100 };
export const WORD_W = 96 + 400 + GAPS.reduce((p, q) => p + q);
/** "Pagae" as five paths */
export const wordmark = (k = 1, dx = 0, dy = 0) => { let x = 0; return [...'Pagae'].map((ch, i) => { const X = (p) => n2((p + x) * k + dx), Y = (p) => n2(p * k + dy);
  const d = LETTERS[ch].map((c) => (c[0] === 'Z' ? 'Z' : c[0] === 'A' ? `A${n2(c[1] * k)} ${n2(c[1] * k)} 0 ${c[5] || 0} ${c[2]} ${X(c[3])} ${Y(c[4])}` : `${c[0]}${X(c[1])} ${Y(c[2])}`)).join(''); x += WIDTH[ch] + (GAPS[i] || 0); return d; }); };
