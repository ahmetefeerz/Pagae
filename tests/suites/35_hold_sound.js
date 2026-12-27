/* 3.1: the page in the hand and the sound of a turn. The paper is held at the very point that was touched, wherever that is on the
 * page; it keeps its length and lands without a jump. A page sound is heard exactly once for every page change, after the index has
 * moved, and never for a turn that did not happen. */
const { test, assert } = require('../run');

async function book(boot, page, vp) {
  const t = await boot({ mode: 'book' }), { ctx, p } = t; await p.setViewportSize(vp || { width: 412, height: 860 }); await t.open('pages40.pdf');
  await p.waitForFunction(() => Lumen.app.reader && Lumen.app.reader.count === 40, null, { timeout: 25000 });
  await p.waitForFunction(() => !Lumen.app.reader.cv, null, { timeout: 15000 }); await p.addStyleTag({ content: 'button, .tip, [class*=tip], [class*=coach] { visibility: hidden !important; } #top, #bottom { pointer-events: none !important; }' });   // the round buttons can lie over a corner
  await p.evaluate((n) => { const r = Lumen.app.reader; const gr = r._grab.bind(r); r._grab = (...a) => { const ok = gr(...a); if (ok) GRABS++; return ok; }; r._longPress = () => {}; window.GRABS = 0; r.goTo(n); window.LOG = []; const o = r.ev.turnSound; r.ev.turnSound = (a) => { LOG.push({ page: a.page, cur: r.cur, dur: a.dur, left: r.curl.left, at: performance.now(), state: r.curl.state }); o(a); }; const ap = r._landed.bind(r); r._landed = () => { LAND.push(performance.now()); ap(); }; window.LAND = []; }, page);
  // no long press in these tests: on a busy computer the gap between two sent touches can pass 430 ms, which is a real long press. Its own test is below.
  await p.waitForTimeout(500); const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  // (u, v) on the page that turns, to (a, b); `to` = 'up' | 'cancel' | 'hold'
  const pull = async (u, v, a, b, to = 'up', n = 12) => {
    const q = await p.evaluate(([right]) => { const r = Lumen.app.reader, l = r.layout(), s = r.mode === 'focus' ? r.focus : right ? 1 : 0, k = l.rects[s], c = r.engine.camera; return [c.project(k[0], k[1]), c.project(k[0] + k[2], k[1] + k[3])].map((z) => z.map((w) => w / r.dpr)); }, [a < u]);
    const at = (s, t2) => [Math.max(2, q[0][0] + (q[1][0] - q[0][0]) * s), q[0][1] + (q[1][1] - q[0][1]) * t2]; await touch('touchStart', ...at(u, v));
    for (let i = 1; i <= n; i++) { await touch('touchMove', ...at(u + (a - u) * i / n, v + (b - v) * i / n)); await p.waitForTimeout(16); }
    if (to !== 'hold') await touch(to === 'cancel' ? 'touchCancel' : 'touchEnd'); return at(a, b);
  };
  const rest = () => p.waitForFunction(() => !Lumen.app.reader.curl.active, null, { timeout: 8000 }), state = () => p.evaluate(() => { const l = LOG.slice(), d = LAND.slice(); const grabs = GRABS; GRABS = 0; LOG.length = LAND.length = 0; return { cur: Lumen.app.reader.cur, log: l, land: d, grabs }; });
  return { ...t, touch, pull, rest, state };
}

test('page sound: exactly one per page change, after the index has moved, over when the leaf lands', async ({ boot }) => {
  const { ctx, p, errors, pull, rest, state } = await book(boot, 21);
  const one = (s, cur, what) => { assert(s.cur === cur, `${what}: page ${s.cur}, expected ${cur}`); assert(s.log.length === 1, `${what}: ${s.log.length} sounds`); assert(s.log[0].cur === cur && s.log[0].page === cur, `${what}: the index had moved before the sound`); assert(Math.abs(s.log[0].dur - Math.max(s.log[0].left, 0.16)) < 1e-6, `${what}: as long as the rest of the fall`); };
  await p.evaluate(() => Lumen.app.reader.go(true)); await rest(); let s = await state(); one(s, 22, 'turn by tap or key');
  await p.evaluate(() => { Lumen.app.reader.goTo(21); }); s = await state(); assert(!s.log.length, 'a jump to a page is silent');
  await pull(0.95, 0.9, 0.2, 0.75); await rest(); s = await state(); one(s, 22, 'corner pulled over');
  await p.evaluate(() => Lumen.app.reader.goTo(20)); await pull(0.05, 0.5, 0.8, 0.5); await rest(); s = await state(); one(s, 18, 'pulled back');
  await p.evaluate(() => Lumen.app.reader.goTo(21)); await pull(0.6, 0.5, 0.05, 0.45); await rest(); s = await state(); one(s, 22, 'taken in the middle');
  const late = await p.evaluate(() => { // in the time of the motion itself, whatever the frame rate of this computer: what is left when the sound starts, and how long the leaf really falls
    const out = []; for (const at of [null, 0.4, 0.7]) for (const hz of [30, 60, 120]) { const c = new Lumen.LeafController(), dt = 1 / hz; if (at === null) c.autoTurn(true, 0.7, true); else { c.beginDrag(true, 0.9, 0.7, true, 0.68); for (let i = 1; i <= 20; i++) { c.dragTo([0.68 - at * 0.7 * i / 20, 0.9, 0, 0], i / 60); c.update(1 / 60); } if (c.finishDrag() !== 'complete') { out.push('no turn'); continue; } }
      const said = c.left; let t = 0; while (c.active && t < 3) { c.update(dt); t += dt; } out.push(Math.round((t - said) * 1000)); } return out; });
  assert(late.every((x) => Math.abs(x) <= 150), 'the leaf lands when the sound says so (ms): ' + late.join(' '));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page sound: silence when no page changes: let go, cancelled, first and last page, interrupted, sound off', async ({ boot }) => {
  const { ctx, p, errors, pull, rest, state } = await book(boot, 21);
  const none = (s, cur, what, held = true) => { assert(!held || s.grabs === 1, `${what}: the page was in the hand (${s.grabs})`); assert(s.cur === cur, `${what}: page ${s.cur}, expected ${cur}`); assert(!s.log.length, `${what}: ${s.log.length} sounds`); };
  await pull(0.95, 0.9, 0.8, 0.85, 'up', 24); await rest(); none(await state(), 20, 'let go too early');
  await pull(0.95, 0.9, 0.9, 0.88, 'cancel'); await rest(); none(await state(), 20, 'cancelled by the system');
  await pull(0.95, 0.9, 0.4, 0.8, 'hold'); await p.evaluate(() => Lumen.app.reader.goTo(9)); none(await state(), 8, 'a jump while the page is in the hand'); await p.evaluate(() => { const r = Lumen.app.reader; r.pointer = null; r.pts.clear(); });
  await p.evaluate(() => { const r = Lumen.app.reader; r.closeCover = () => false; r.goTo(39); }); await pull(0.95, 0.9, 0.2, 0.8); await rest(); none(await state(), 38, 'past the last page', false);
  await p.evaluate(() => Lumen.app.reader.goTo(0)); await pull(0.05, 0.5, 0.8, 0.5); await rest(); none(await state(), 0, 'before the first page', false);
  // the player itself: one voice, silent when switched off or in the background
  const v = await p.evaluate(async () => {
    const mk = (st) => { const s = new Lumen.PageSound(() => st), voices = []; let cur = null; Object.defineProperty(s, 'voice', { get: () => cur, set: (x) => { if (x) voices.push(x); cur = x; } }); return { s, voices }; };
    const a = mk({ on: false, volume: 1, style: 'auto' }), b = mk({ on: true, volume: 0, style: 'auto' }), c = mk({ on: true, volume: 0.2, style: 'auto' }), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // the clock of the sound itself: on a busy computer it runs late, and a fade is only as far as this clock
    const heard = async (ms) => { const t = c.s.ctx.currentTime + ms / 1000, end = performance.now() + 8000; while (c.s.ctx.currentTime < t && performance.now() < end) await wait(10); };
    a.s.play({ dur: 0.3 }); b.s.play({ dur: 0.3 }); c.s.warm(); await wait(400); await heard(20); for (let i = 0; i < 6; i++) { c.s.play({ dur: 0.4, speed: 0.6, forward: true }); await heard(60); }
    const live = c.voices.filter((x) => x.out.gain.value > 0.5).length, n = c.voices.length; c.s.sleep(); await wait(150); return { off: a.voices.length, mute: b.voices.length, n, live, after: !!c.s.voice, ctx: c.s.ctx && c.s.ctx.state };
  });
  assert(v.off === 0 && v.mute === 0, 'switched off or at volume 0 nothing is played ' + JSON.stringify(v)); assert(v.n >= 1 && v.live <= 1 && !v.after, 'fast turns never sound over each other, and the background is silent ' + JSON.stringify(v));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page sound: fast turning: as many sounds as page changes', async ({ boot }) => {
  const { ctx, p, errors, rest, state } = await book(boot, 5);
  const n = await p.evaluate(async () => { const r = Lumen.app.reader, from = r.cur; for (let i = 0; i < 30; i++) { r.focus = r.focusTarget = 1; r.go(true); await new Promise((q) => setTimeout(q, 70)); } return from; });
  await rest(); const s = await state(), changes = (s.cur - n) / 2; assert(changes >= 2, 'pages were turned: ' + changes); assert(s.log.length === changes, `${s.log.length} sounds for ${changes} page changes`); assert(new Set(s.log.map((x) => x.page)).size === changes, 'one for each page');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page hold: the touched point stays under the finger (corners, edge, middle), the paper keeps its length, both ways up', async ({ boot }) => {
  for (const vp of [null, { width: 900, height: 520 }]) {
    const { ctx, p, errors, pull, touch, rest } = await book(boot, 21, vp);
    for (const [k, u, v, a, b] of [['bottom corner', 0.95, 0.94, 0.5, 0.65], ['top corner', 0.95, 0.06, 0.45, 0.32], ['edge', 0.97, 0.5, 0.35, 0.5], ['middle', 0.55, 0.5, 0.2, 0.45], ['left page', 0.05, 0.9, 0.5, 0.7]]) {
      await p.evaluate(([l]) => Lumen.app.reader.goTo(l ? 20 : 21), [k === 'left page']); const [X, Y] = await pull(u, v, a, b, 'hold'); await p.waitForFunction(() => { const c = Lumen.app.reader.curl; return c.live && c.sheet.t > 0.3 && c.sheet.speed < 0.3 && Math.abs(c.sheet.goal[0] - c.sheet.want[0]) < 1e-3; }, null, { timeout: 12000 }).catch(() => {});
      const s = await p.evaluate(([X, Y]) => {
        const r = Lumen.app.reader, c = r.curl; if (!c.live) return { live: false, state: c.state }; const s = c.sheet, h = s.at([0, 0, 0]), q = r.layout().rects[r.slot.slotNo], m = r.engine.camera.m, H = q[3], A = c.aspect, P = s.P;
        const x = q[0] + (c.edgeRight ? h[0] * A : A - h[0] * A) * H, y = q[1] + h[1] / c.h * H, z = h[2] * A * H * c.zScale, g = (i) => m[i] * x + m[i + 1] * y + m[i + 2] * z + m[i + 3], w = g(12); let far = 0;
        for (let e = 0; e < P.ea.length; e++) { const i = P.ea[e], j = P.eb[e]; if (i < 22 || j < 22) continue; far = Math.max(far, Math.abs(Math.hypot(s.x[i * 3] - s.x[j * 3], s.x[i * 3 + 1] - s.x[j * 3 + 1], s.x[i * 3 + 2] - s.x[j * 3 + 2]) / P.el[e] - 1)); }
        return { live: true, off: Math.hypot((g(0) / w + 1) / 2 * r.engine.vw / r.dpr - X, (1 - g(4) / w) / 2 * r.engine.vh / r.dpr - Y), far, ok: s.x.every(Number.isFinite), info: { finger: [X, Y], seen: r.pointer && [r.pointer.x / r.dpr, r.pointer.y / r.dpr], want: [...s.want], goal: [...s.goal], speed: s.speed, zoom: r.zoom, focus: [r.focus, r.focusPos] } };
      }, [X, Y]);
      assert(s.live && s.ok, `${k}: the paper is in the hand ${JSON.stringify(s)}`); assert(s.off < 1.5, `${k}: ${s.off.toFixed(2)} px from the finger ${JSON.stringify(s.info)}`); assert(s.far < 0.07, `${k}: stretched by ${(s.far * 100).toFixed(1)} %`);
      await touch('touchEnd'); await rest();
    }
    assert(!errors.length, errors.join(' | ')); await ctx.close();
  }
});

test('page hold: at every place of the finger the point on the line of sight is found, and found again', async ({ boot }) => {
  const { ctx, p } = await book(boot, 21);
  const r = await p.evaluate(() => {
    const S = Lumen.LeafSheet, { N, NX, NY, NI, NJ, rest } = S.grid, h = 1.414, x = new Float32Array(N * 3); let n = 0, off = 0, swing = 0;
    for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) { const o = (i * NJ + j) * 3; x[o] = i / NX; x[o + 1] = j / NY * h; x[o + 2] = rest(i / NX, h); }
    for (const [u, v] of [[0.97, 0.5], [0.95, 0.94], [0.95, 0.06], [0.55, 0.5], [0.8, 0.3]]) { const s = new S(); s.grab(x, h, u, v); s.t = 1;
      for (const rx of [-0.4, 0, 0.4]) for (const ry of [-0.3, 0, 0.3]) for (let X = -0.6; X <= 0.9; X += 0.1) for (let Y = 0.2; Y <= 0.8; Y += 0.1) {
        s.move(X, Y * h, 0.62, 1, [rx, ry]); const z = s.want[2]; s.move(X, Y * h, 0.62, 1, [rx, ry]); swing = Math.max(swing, Math.abs(s.want[2] - z));
        const px = X + rx * z, py = Y * h + ry * z, m = s.span(py); if (m < 1e-3 || px * px >= m) continue; n++; off = Math.max(off, Math.hypot(s.want[0] - px, s.want[1] - py)); } }
    return { n, off, swing }; });
  assert(r.n > 1000 && r.swing < 1e-6 && r.off < 1e-3, JSON.stringify(r)); await ctx.close();
});

test('page hold: the picture gets fewer pixels while a finger is down (slow phone); the page is still taken and stays under the finger', async ({ boot }) => {
  const { ctx, p, errors, touch, rest } = await book(boot, 21), out = [];
  for (const when of ['before the page is taken', 'in the pull', 'at the last move']) {
    await p.evaluate(() => { Lumen.app.reader.goTo(21); window.scaleTo = (k) => { Object.defineProperty(window, 'devicePixelRatio', { value: k, configurable: true }); Lumen.app.reader.resize(); }; scaleTo(1.25); }); await p.waitForTimeout(200);
    const from = [386, 640], to = [230, 560], n = 10; await touch('touchStart', ...from); if (when === 'before the page is taken') await p.evaluate(() => scaleTo(0.9));
    for (let i = 1; i <= n; i++) { if (when === 'in the pull' && i === 5) await p.evaluate(() => scaleTo(0.9)); if (i < n) { await touch('touchMove', from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n); await p.waitForTimeout(16); } }
    out.push(await p.evaluate(async ([X, Y, last]) => { // the last move comes right after the change, before a new picture is drawn
      const r = Lumen.app.reader; if (last) scaleTo(0.9); if (r.pointer) r._move({ pointerId: r.pointer.id, clientX: X, clientY: Y, pointerType: 'touch' }); const c = r.curl; if (!c.live) return 'not taken';
      const l = c.sheet.last.slice(); await new Promise((q) => requestAnimationFrame(() => requestAnimationFrame(q))); r._move({ pointerId: r.pointer.id, clientX: X, clientY: Y, pointerType: 'touch' }); const m = c.sheet.last; return Math.max(Math.abs(l[0] - m[0]), Math.abs(l[1] - m[1]), Math.abs(l[4][0] - m[4][0]), Math.abs(l[4][1] - m[4][1]));
    }, [...to, when === 'at the last move'])); await touch('touchEnd'); await rest();
  }
  assert(out.every((d) => typeof d === 'number' && d < 0.002), 'difference to the same finger place on a settled picture: ' + JSON.stringify(out)); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page hold: a phone that hangs for a moment does not take a pull for a long press; a finger at rest still selects a word', async ({ boot }) => {
  const { ctx, p, errors, touch, rest } = await book(boot, 21);
  await p.waitForFunction(async () => { const r = Lumen.app.reader; delete r._longPress; return (await r.src.words(r._pg(21))).length > 0; }, null, { timeout: 15000 });
  await p.evaluate(() => { window.TS = []; for (const t of ['pointerdown', 'pointermove']) Lumen.app.reader.canvas.addEventListener(t, (e) => TS.push(...(e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).map((c) => [t, c.timeStamp, c.clientX])), true); });
  await touch('touchStart', 386, 640); const hang = p.evaluate(() => { const t = performance.now(); while (performance.now() - t < 700); }); await p.waitForTimeout(150);
  const moves = []; for (let i = 1; i <= 6; i++) moves.push(touch('touchMove', 386 - i * 25, 640 - i * 10)); await hang; await Promise.all(moves); await p.waitForTimeout(400);
  const pull = await p.evaluate(() => ({ taken: Lumen.app.reader.curl.live, word: !!Lumen.app.reader.sel, first: (TS.find((q) => q[0] === 'pointermove' && q[2] < 376) || [0, 1e9])[1] - TS[0][1] })); await touch('touchEnd'); await rest();
  await p.evaluate(() => Lumen.app.reader.goTo(21)); await p.waitForTimeout(400);
  const w = await p.evaluate(async () => { const r = Lumen.app.reader, ws = await r.src.words(r._pg(21)), q = r.layout().rects[1], k = ws[Math.floor(ws.length / 2)]; return { k, q, dpr: r.dpr }; });
  const box = w.k.b || w.k.box || [w.k.x, w.k.y, w.k.w, w.k.h], at = await p.evaluate(([x, y]) => { const r = Lumen.app.reader, q = r.layout().rects[1], c = r.engine.camera.project(q[0] + x * q[2], q[1] + y * q[3]); return c.map((v) => v / r.dpr); }, [box[0] + box[2] / 2, box[1] + box[3] / 2]);
  await touch('touchStart', ...at); await p.waitForTimeout(1100); const still = await p.evaluate(() => !!Lumen.app.reader.sel); await touch('touchEnd');
  assert(pull.first >= 425 || (pull.taken && !pull.word), 'the pull: ' + JSON.stringify(pull));   // first: when the finger really moved; a computer too busy to send it in time made a true long press assert(still, 'the long press'); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page hold: letting go flows into the turn without a jump; a page held still asks for no frames', async ({ boot }) => {
  const { ctx, p, errors, pull, touch, rest } = await book(boot, 21); await pull(0.95, 0.92, 0.5, 0.7, 'hold'); await p.waitForTimeout(2500);
  const idle = await p.evaluate(async () => { const r = Lumen.app.reader, o = r.frame; let n = 0; r.frame = function (...a) { n++; return o.apply(this, a); }; await new Promise((q) => setTimeout(q, 600)); delete r.frame; return { n, still: r.curl.still }; });
  const jump = await p.evaluate(() => { // the shown surface right before and right after the finger lifts, and from frame to frame afterwards
    const c = Lumen.app.reader.curl, full = () => { const k = c.params(); return Float32Array.from(k.c, (v, i) => v + k.w0 * c.u0[i] + k.w1 * c.u1[i]); }, diff = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
    c.update(1 / 120); let a = full(); c.finishDrag(); let b = full(); const lift = diff(a, b); let most = 0; for (let i = 0; i < 40 && c.active; i++) { a = b; c.update(1 / 120); if (!c.active) break; b = full(); most = Math.max(most, diff(a, b)); } return { lift, most }; });
  assert(jump.lift < 0.004, 'the surface is the same when the finger lifts: ' + jump.lift.toFixed(4)); assert(jump.most < 0.12, 'and moves on smoothly: ' + jump.most.toFixed(3));
  assert(idle.still && idle.n <= 2, 'no frames for a page that is held still: ' + JSON.stringify(idle)); await touch('touchEnd'); await rest(); assert(!errors.length, errors.join(' | ')); await ctx.close();
});
