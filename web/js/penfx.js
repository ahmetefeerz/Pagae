/* Lumen pen animation: a lifelike pen / pencil / marker / eraser that glides over the 3D book while you draw. Drawn on the overlay canvas
 * with gradients and soft shadows. It lies in the plane of the page (its direction and its shadow follow the book's perspective), lifts
 * when the pen leaves the paper, and drops a little ripple of ink where it lands. Can be switched off (Settings or the draw bar). */
(function () {
  'use strict';
  const L = window.Lumen, KEY = 'lumen.penfx';
  const get = () => { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } };
  let on = get();
  const hex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); const v = m ? parseInt(m[1], 16) : 0x26262b; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const mix = (c, t, k) => { const a = hex(c), r = a.map((x) => Math.round(x + (t - x) * k)); return `rgb(${r[0]},${r[1]},${r[2]})`; };
  const lighter = (c, k) => mix(c, 255, k), darker = (c, k) => mix(c, 0, k);
  const colorOf = (name) => (L.HL_COLORS && L.HL_COLORS[name]) || '#26262b';
  const lin = (g, x0, x1, stops) => { const gr = g.createLinearGradient(x0, 0, x1, 0); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };

  // ---- sprites: tip at the origin, the instrument rises along -y ----------------------------------------------
  function fountain(g, col, pulse) {
    const base = col === '#26262b' ? '#1b2540' : col;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-5.6, -21); g.quadraticCurveTo(-6.8, -27, -5, -29); g.lineTo(5, -29); g.quadraticCurveTo(6.8, -27, 5.6, -21); g.closePath();
    g.fillStyle = lin(g, -6, 6, [[0, '#9aa3b3'], [0.35, '#fbfcfe'], [0.7, '#b5bdca'], [1, '#6e7788']]); g.fill();
    g.strokeStyle = 'rgba(40,48,66,.8)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(0, -0.5); g.lineTo(0, -17); g.stroke(); g.beginPath(); g.arc(0, -19.5, 1.7, 0, 7); g.fillStyle = '#39415a'; g.fill();
    g.beginPath(); g.moveTo(-5, -29); g.lineTo(-7.8, -50); g.lineTo(7.8, -50); g.lineTo(5, -29); g.closePath(); g.fillStyle = lin(g, -8, 8, [[0, darker(base, 0.45)], [0.4, lighter(base, 0.18)], [1, darker(base, 0.55)]]); g.fill();
    rr(g, -9.2, -53.5, 18.4, 4, 1.6); g.fillStyle = lin(g, -9.2, 9.2, [[0, '#8a6a22'], [0.3, '#f6e6a8'], [0.65, '#c9a24a'], [1, '#6f5218']]); g.fill();
    rr(g, -9.8, -128, 19.6, 75, 7); g.fillStyle = lin(g, -9.8, 9.8, [[0, darker(base, 0.55)], [0.22, lighter(base, 0.25)], [0.5, base], [0.85, darker(base, 0.45)], [1, darker(base, 0.7)]]); g.fill();
    g.save(); rr(g, -9.8, -128, 19.6, 75, 7); g.clip(); rr(g, -6.6, -122, 2.6, 64, 1.3); g.fillStyle = 'rgba(255,255,255,.5)'; g.fill(); rr(g, 5.2, -112, 1.4, 50, 0.7); g.fillStyle = 'rgba(255,255,255,.16)'; g.fill(); g.restore();
    rr(g, 5.6, -122, 3.4, 38, 1.5); g.fillStyle = lin(g, 5.6, 9, [[0, '#b9c0cc'], [0.5, '#fff'], [1, '#8a93a3']]); g.fill();
    rr(g, -9.8, -131, 19.6, 4.5, 2); g.fillStyle = lin(g, -9.8, 9.8, [[0, '#8a6a22'], [0.35, '#f6e6a8'], [0.7, '#c9a24a'], [1, '#6f5218']]); g.fill();
    // wet ink at the tip
    const r = 5 + 3.2 * pulse, gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, col + 'ee'); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  }
  function pencil(g, col, pulse) {
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-9.5, -36); g.lineTo(9.5, -36); g.closePath(); g.fillStyle = lin(g, -9.5, 9.5, [[0, '#b98a52'], [0.4, '#f0cf9c'], [1, '#a9783f']]); g.fill();
    g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(-3.3, -11); g.lineTo(3.3, -11); g.closePath(); g.fillStyle = lin(g, -3.3, 3.3, [[0, '#23262d'], [0.45, '#5b606b'], [1, '#1c1e24']]); g.fill(); g.restore();
    const x = [-9.5, -3.2, 3.2, 9.5], cs = ['#c28f1b', '#f8d558', '#dfa922']; for (let i = 0; i < 3; i++) { g.fillStyle = cs[i]; g.fillRect(x[i], -120, x[i + 1] - x[i], 84); }
    g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(-6.5, -118, 1.8, 80);
    rr(g, -9.7, -131, 19.4, 11, 2); g.fillStyle = lin(g, -9.7, 9.7, [[0, '#7c8491'], [0.3, '#f1f3f7'], [0.65, '#a9b0bc'], [1, '#6a7280']]); g.fill(); g.strokeStyle = 'rgba(60,66,80,.55)'; g.lineWidth = 0.8; for (const yy of [-127, -124]) { g.beginPath(); g.moveTo(-9.5, yy); g.lineTo(9.5, yy); g.stroke(); }
    rr(g, -9.7, -145, 19.4, 15, 5); g.fillStyle = lin(g, -9.7, 9.7, [[0, '#c4546d'], [0.35, '#f7a1b3'], [1, '#bd4963']]); g.fill();
    const r = 3.5 + 1.8 * pulse, gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(70,74,84,.7)'); gr.addColorStop(1, 'rgba(70,74,84,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  }
  function marker(g, col) {
    const c = col === '#26262b' ? '#fde047' : col;
    g.beginPath(); g.moveTo(-5, 0); g.lineTo(-9, -22); g.lineTo(9, -22); g.lineTo(7, -2); g.quadraticCurveTo(2, 1.5, -5, 0); g.closePath(); g.fillStyle = lin(g, -9, 9, [[0, darker(c, 0.25)], [0.5, lighter(c, 0.2)], [1, darker(c, 0.35)]]); g.globalAlpha = 0.95; g.fill(); g.globalAlpha = 1;
    rr(g, -12, -30, 24, 10, 3); g.fillStyle = lin(g, -12, 12, [[0, '#cfd5df'], [0.4, '#fff'], [1, '#98a1b0']]); g.fill();
    rr(g, -12.5, -118, 25, 90, 7); g.fillStyle = lin(g, -12.5, 12.5, [[0, darker(c, 0.5)], [0.25, lighter(c, 0.1)], [0.55, c], [1, darker(c, 0.55)]]); g.fill();
    g.save(); rr(g, -12.5, -118, 25, 90, 7); g.clip(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-8.5, -112, 3, 78); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(-12.5, -86, 25, 22); g.fillStyle = 'rgba(0,0,0,.65)'; g.font = '700 7px system-ui'; g.textAlign = 'center'; g.save(); g.translate(0, -75); g.rotate(-Math.PI / 2); g.fillText('LUMEN', 0, 2.5); g.restore(); g.restore();
    rr(g, -12.5, -124, 25, 8, 3); g.fillStyle = lin(g, -12.5, 12.5, [[0, '#cfd5df'], [0.4, '#fff'], [1, '#98a1b0']]); g.fill();
  }
  function eraser(g) {
    g.save(); g.rotate(0.0); rr(g, -14, -20, 28, 20, 5); g.fillStyle = lin(g, -14, 14, [[0, '#d9dde6'], [0.4, '#ffffff'], [1, '#aeb6c4']]); g.fill();
    rr(g, -14, -46, 28, 28, 5); g.fillStyle = lin(g, -14, 14, [[0, '#2a5cc9'], [0.4, '#5b8cf3'], [1, '#22489c']]); g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(-14, -36, 28, 6); g.restore();
  }

  /** draw the instrument. o: { x, y, dx, dy (screen direction from tip to top, unit), len (0.5..1 foreshortening), tool, color, lift 0..1, pulse 0..1, s (px per unit),
   *  shx, shy (screen direction of the shadow on the page) } */
  function draw(g, o) {
    const col = colorOf(o.color), s = o.s, th = Math.atan2(o.dx, -o.dy), lift = o.lift;
    // contact shadow, lying on the page plane
    g.save(); g.translate(o.x, o.y); g.globalAlpha = 0.34 * (1 - 0.55 * lift); g.filter = `blur(${(2.2 + 7 * lift) * s}px)`; g.fillStyle = '#000';
    g.rotate(Math.atan2(o.shx, -o.shy)); g.translate(lift * 12 * s, lift * 5 * s); g.beginPath(); g.ellipse(0, -34 * s * o.len, 5.2 * s, 36 * s * o.len, 0, 0, 7); g.fill(); g.filter = 'none'; g.restore();
    g.save(); g.translate(o.x, o.y - lift * 10 * s); g.rotate(th); g.scale(s, s * o.len);
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6 * s; g.shadowOffsetX = 2 * s; g.shadowOffsetY = 2 * s;
    const t = o.tool; if (t === 'pencil') pencil(g, col, o.pulse); else if (t === 'hi') marker(g, col); else if (t === 'eraser') eraser(g); else fountain(g, col, o.pulse);
    g.restore();
  }
  /** a ring of ink that spreads where the pen lands */
  function ripple(g, r, color, dpr) { const age = (performance.now() - r.t) / 420; if (age >= 1) return false; g.save(); g.globalAlpha = 0.5 * (1 - age); g.strokeStyle = colorOf(color); g.lineWidth = (2.4 - 1.6 * age) * dpr; g.beginPath(); g.arc(r.x, r.y, (4 + 22 * age) * dpr, 0, 7); g.stroke(); g.restore(); return true; }

  L.PenFx = { get on() { return on; }, set(v) { on = !!v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* ignore */ } document.querySelectorAll('#dr-fx').forEach((b) => b.setAttribute('aria-pressed', String(on))); const s = document.getElementById('s-penfx'); if (s) s.checked = on; if (L.app && L.app.reader) L.app.reader.requestFrame(); }, draw, ripple };
  document.addEventListener('DOMContentLoaded', () => { const s = document.getElementById('s-penfx'); if (s) { s.checked = on; s.onchange = () => L.PenFx.set(s.checked); } });
})();
