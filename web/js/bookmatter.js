/* Pagae 4.5 - what the 3D book is made of: paper with real fibres, a leather board, cut page edges.
 *
 * Two small grey relief maps (web/assets/book, made by tools/book_matter/make.py) are heights, not pictures. The shaders ask how
 * steep they are towards the lamp and change the light by that much, so the print on a page keeps its colour and its sharp edge:
 *   paper   relief on resting and turning pages, and the clouds of the pulp in a leaf with the lamp behind it
 *   leather the board around the pages: grain, a rounded edge, a tooled line pressed into it, a soft shine
 *   edges   the same fibres, seen along the cut of the page block
 * It replaces the noise that was worked out for every pixel. Lite and Battery saver keep their plain paper and take
 * the board and the edges only. Where the maps are missing (a file that did not load, the small canvas of moving pictures) u_matter
 * is 0 and the book looks as it did before. */
(() => {
  'use strict';
  const L = window.Lumen, SH = window.LUMEN_SHADERS, EP = L.Engine.prototype, DIR = 'assets/book/', FIBRE = 3, HIDE = 4;
  const applied = []; const patch = (key, list) => {   // all or nothing: a shader that has changed keeps its old look
    let s = SH[key]; for (const [a, b] of list) { if (s.split(a).length !== 2) { console.warn('bookmatter: patch skipped for', key, a.slice(0, 40)); return; } s = s.replace(a, () => b); }
    SH[key] = s; applied.push(key);
  };
  const HEAD = 'uniform float u_matter;             // 0: no relief maps, 1: on\nuniform sampler2D u_fibre;\n';

  patch('flat_f', [
    ['float paper_grain(vec2 uv) {\n', `float paper_grain(vec2 uv) {
    if (u_matter > 0.5) {
        // how much a fibre faces the lamp at the upper left: the height a little nearer to it, less the height here. The second,
        // larger and turned copy keeps the tile from showing
        vec2 q = uv * vec2(u_page_aspect, 1.0) + u_seed * vec2(0.37, 0.61);
        vec2 r = mat2(0.80, 0.60, -0.60, 0.80) * q * 1.31;
        float a = texture(u_fibre, q * 3.4).r - texture(u_fibre, q * 3.4 + vec2(0.0042, 0.0063)).r;
        float b = texture(u_fibre, r).r - 0.5;
        return a * 1.15 + b * 0.55;
    }
`],
    ['* leaf_light(v_uv) * book_tone', '* under_leaf(leaf_light(v_uv)) * book_tone'],
    ['float leaf_light(vec2 uv) {', '// light that has come through the leaf above is warmer than light from the lamp\nvec3 under_leaf(float k) { return k * mix(vec3(1.0), vec3(1.055, 0.995, 0.885), u_matter * (1.0 - k)); }\nfloat leaf_light(vec2 uv) {'],
    ['uniform float u_grain; ', HEAD + 'uniform float u_grain; '],
  ]);

  // the board. It keeps its colour (theme or the reader's choice); the light on it is new
  patch('decor_f', [
    ['uniform float u_blur;', HEAD.replace('u_fibre', 'u_hide') + 'uniform float u_unit;               // px of one page height\nuniform float u_mir;                // -1: this half of the board is drawn turned over (the opening cover)\nuniform float u_blur;'],
    ['        f_color = vec4(cloth, cover);', `        if (u_matter > 0.5) {
            p.x *= u_mir;
            vec2 g = p / u_unit * 5.2, tx = vec2(0.0, 1.6 / 512.0);
            float h0 = texture(u_hide, g).r;
            vec2 slope = vec2(texture(u_hide, g + tx.yx).r - h0, texture(u_hide, g + tx.xy).r - h0);
            vec2 out2 = normalize(p / max(u_rect_half, vec2(1.0)) + vec2(1e-4)); vec2 qq = max(q, vec2(0.0)); if (qq.x + qq.y > 0.0) out2 = normalize(qq * sign(p) + vec2(1e-4)); else out2 = q.x > q.y ? vec2(sign(p.x), 0.0) : vec2(0.0, sign(p.y));
            float e = u_unit * 0.0085, turn = smoothstep(-e, 0.0, sd);                       // the leather goes round the edge of the board
            float groove = (sd + u_unit * 0.0155) / (u_unit * 0.0016), press = exp(-groove * groove);   // the line pressed in with a hot tool
            vec3 n = normalize(vec3(-slope * 1.5 * (1.0 - 0.7 * press) + out2 * (turn * turn * 1.5 - 1.1 * groove * press), 1.0));
            vec3 key = normalize(vec3(-0.42 + 0.5 * u_tla * u_tl.x, -0.60 + 0.5 * u_tla * u_tl.y, 0.72)), hv = normalize(key + vec3(0.0, 0.0, 1.0));
            float nl = max(dot(n, key), 0.0), sp = pow(max(dot(n, hv), 0.0), 26.0);
            vec2 far = (p / (2.0 * u_rect_half) + vec2(0.26, 0.38)) * vec2(1.0, 0.9);
            vec3 hide = u_cloth * (0.60 + 0.34 * h0) * (0.40 + 1.75 * nl) * (0.78 + 0.62 * exp(-dot(far, far) * 1.7)) * (1.0 - 0.42 * press);
            hide += (u_cloth * 0.90 + vec3(0.10, 0.092, 0.078)) * sp * (0.35 + 0.65 * h0) * 0.85;
            cloth = hide * (1.0 - 0.45 * smoothstep(-e * 0.35, 0.8, sd));
        }
        f_color = vec4(cloth, cover);`],
  ]);

  // the cut edges of the page block: fibres torn by the knife run along each sheet, and no two sheets end quite alike
  patch('stack_f', [
    ['uniform float u_thick;', HEAD + 'uniform float u_thick;'],
    ['    paper *= groove * lit;', `    if (u_matter > 0.5) {
        vec2 at = (v_pos.xy + v_pos.z) / u_page_h;
        float cut = texture(u_fibre, vec2(at.y * 2.3 + h * 7.0, at.x * 9.0 + h * 3.0)).r - 0.5, old = texture(u_fibre, at * 0.7).r - 0.5;
        paper *= 1.0 + 0.085 * cut + 0.05 * old; paper = mix(paper, paper * vec3(1.0, 0.955, 0.86), clamp(0.30 - old * 0.9, 0.0, 0.5) * 0.6);
    }
    paper *= groove * lit;`],
  ]);

  /** the turning leaf (leaf.js builds its shader from flat_f when the first quality is set): with the lamp behind it paper glows,
   *  thick places of the pulp darker than thin ones, and the print of the other side shows through */
  L.leafPatch = (s) => {
    const a = '* (u_diffuse / full * 0.42 * max(-nl, 0.0));'; if (s.frag.split(a).length !== 2) { console.warn('bookmatter: leaf patch skipped'); return s; }
    const cloud = 'u_matter > 0.5 ? 1.25 + 0.75 * (0.5 - texture(u_fibre, uv * vec2(u_page_aspect, 1.0) * 1.7 + u_seed * 0.31).r) : 0.42';
    applied.push('leaf'); return { vert: s.vert, frag: s.frag.replace(a, () => `* (u_diffuse / full * (${cloud}) * max(-nl, 0.0));`) };
  };

  // ---- the maps: loaded once for the page, put on the GPU once per engine (a lost context gets a new engine and with it new textures)
  let files = null;
  const picture = async (name) => { const r = await fetch(DIR + name); if (!r.ok) throw new Error(name + ' ' + r.status); return createImageBitmap(new Blob([await r.blob()], { type: 'image/webp' })); };
  const load = () => files || (files = Promise.all([picture('paper.webp'), picture('leather.webp')]).catch((e) => { console.warn('bookmatter: ' + e.message); files = null; return null; }));
  const fibres = (e) => { const p = L.PROFILES[e.effective || 'normal']; return !!p && p.grain > 0; };
  function put(e, im) {
    const gl = e.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    if (e.aniso) gl.texParameterf(gl.TEXTURE_2D, e.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, e.anisoMax)); return t;
  }
  function ready(e) {
    if (e._matter) return true; if (e._matterAsked) return false; e._matterAsked = true;
    load().then((im) => { if (!im) { e._matterAsked = false; e._matterFail = (e._matterFail || 0) + 1; if (e._matterFail > 2) e._matterAsked = true; return; } if (e.gl.isContextLost()) return; e.gl.activeTexture(e.gl.TEXTURE0); e._matter = [put(e, im[0]), put(e, im[1])]; const r = L.app && L.app.reader; if (r && r.engine === e) r.requestFrame(); });
    return false;
  }
  function lay(e, unit) {
    const on = ready(e) ? 1 : 0; if (on) { e.bind(e._matter[0], FIBRE); e.bind(e._matter[1], HIDE); e.gl.activeTexture(e.gl.TEXTURE0); }
    const paper = on && fibres(e) ? 1 : 0, f = e.flat.use(); f.set('u_matter', paper); f.set('u_fibre', FIBRE);
    const s = e.stackProg.use(); s.set('u_matter', on); s.set('u_fibre', FIBRE);
    const c = e.curlProgs.leaf; if (c) { c.use(); c.set('u_matter', paper); c.set('u_fibre', FIBRE); }
    const d = e.decor.use(); d.set('u_matter', on); d.set('u_hide', HIDE); d.set('u_unit', unit); d.set('u_mir', 1);
  }
  // the opening cover ends in the reading frame, so both are made of the same things
  const oDecor = EP.drawBookDecor, oOpening = EP.drawOpening;
  EP.drawBookDecor = function (rects, ...a) { lay(this, rects.length ? rects[0][3] : 1); return oDecor.call(this, rects, ...a); };
  EP.drawOpening = function (g) { lay(this, g.h); return oOpening.call(this, g); };
  L.bookMatter = { applied, load, on: (e) => !!e._matter, fibres };
})();
