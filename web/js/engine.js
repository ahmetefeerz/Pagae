/* Lumen WebGL2 engine: the same passes as the desktop PageRenderer
 * (environment -> shadows -> cover board -> page stacks -> pages -> curl). */
(function () {
  'use strict';
  const L = window.Lumen, M4 = L.M4, SH = window.LUMEN_SHADERS;

  /** true when the vector differs from the one sent last, which it then remembers */
  function fresh(u, v, n) { const a = u.at || (u.at = new Array(n)); let d = false; for (let i = 0; i < n; i++) if (a[i] !== v[i]) { a[i] = v[i]; d = true; } return d; }

  class Prog {
    constructor(gl, vs, fs, attribs, name) {
      this.gl = gl;
      const mk = (type, src) => {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ' shader: ' + gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
      attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ' link: ' + gl.getProgramInfoLog(p));
      this.p = p; this.u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); this.u[info.name.replace(/\[0\]$/, '')] = { loc: gl.getUniformLocation(p, info.name), type: info.type }; }
    }
    use() { this.gl.useProgram(this.p); return this; }
    /** A uniform keeps its value in its program, so one that has not changed is not sent again (5.2). [at] remembers what was sent. */
    set(name, v) {
      const u = this.u[name]; if (!u) return; const gl = this.gl, at = u.at;
      switch (u.type) {
        case gl.FLOAT: if (at !== v) { u.at = v; gl.uniform1f(u.loc, v); } break;
        case gl.INT: case gl.SAMPLER_2D: case gl.BOOL: v |= 0; if (at !== v) { u.at = v; gl.uniform1i(u.loc, v); } break;
        case gl.FLOAT_VEC2: if (fresh(u, v, 2)) gl.uniform2f(u.loc, v[0], v[1]); break;
        case gl.FLOAT_VEC4: if (fresh(u, v, 4)) gl.uniform4f(u.loc, v[0], v[1], v[2], v[3]); break;
        case gl.FLOAT_VEC3: if (fresh(u, v, 3)) gl.uniform3f(u.loc, v[0], v[1], v[2]); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
      }
    }
    mvp(m) { const u = this.u.u_mvp; if (!u) return; const o = this.mx || (this.mx = new Float32Array(16)); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j * 4 + i] = m[i * 4 + j]; this.gl.uniformMatrix4fv(u.loc, false, o); }
  }

  class Mesh { // indexed [x y u v] grid in the unit square (page_mesh.py)
    constructor(gl, nu, nv) {
      this.gl = gl; const stride = nu + 1, verts = new Float32Array((nu + 1) * (nv + 1) * 4), idx = new Uint32Array(nu * nv * 6);
      let k = 0; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const x = i / nu, y = j / nv; verts[k++] = x; verts[k++] = y; verts[k++] = x; verts[k++] = y; }
      k = 0; for (let r = 0; r < nv; r++) for (let c = 0; c < nu; c++) { const tl = r * stride + c, tr = tl + 1, bl = tl + stride, br = bl + 1; idx[k++] = tl; idx[k++] = bl; idx[k++] = tr; idx[k++] = tr; idx[k++] = bl; idx[k++] = br; }
      this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
      this.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
      this.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      this.count = idx.length; gl.bindVertexArray(null);
    }
    draw() { const gl = this.gl; gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0); }
  }

  class Engine {
    constructor(canvas) {
      // 1.8: Lite asks for no MSAA (its edges are smoothed by one FXAA pass); the choice is read before the first book opens
      const gl = canvas.getContext('webgl2', { antialias: L.glAA !== false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      if (!gl) throw new Error('WebGL2 is not available on this device.');
      this.ctxAA = !!(gl.getContextAttributes() || {}).antialias; this.lite = false;
      this.gl = gl; this.canvas = canvas; this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE); this.camera = new L.BookCamera(); this.vw = 1; this.vh = 1; this.ref = [0, 0, 1, 1];
      this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      // asked once: getParameter waits for the GPU to finish everything queued, so asking it per page stalled every texture upload
      this.anisoMax = this.aniso ? Math.min(8, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;
      this.flat = new Prog(gl, SH.flat_v, SH.flat_f, ['in_pos', 'in_uv'], 'flat');
      this.decor = new Prog(gl, SH.decor_v, SH.decor_f, ['in_pos', 'in_uv'], 'decor');
      this.stackProg = new Prog(gl, SH.stack_v, SH.stack_f, ['in_pos', 'in_normal', 'in_attr', 'in_grow'], 'stack');
      this.flatMesh = new Mesh(gl, 64, 40); this.quad = new Mesh(gl, 1, 1);
      this.curlProgs = {};   // the turning leaf: leaf.js adds setQuality, leafLight and drawCurl
       this.quality = null; this.effective = null;
      this.stacks = {}; this.stackKey = '';
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      this.blank = this.makeColorTexture(252, 250, 246);
      this.theme = L.THEME_DEFAULT; this.bgTex = null; this.bgAspect = 1;
    }
    /** theme: { env:{inner,outer,glow}, cloth, paper, dim }, bg: canvas/ImageBitmap or null */
    setTheme(theme, bg) {
      this.theme = theme || L.THEME_DEFAULT;
      if (this.bgTex) { this.gl.deleteTexture(this.bgTex); this.bgTex = null; }
      if (bg) { this.bgTex = this.upload(bg); this.bgAspect = bg.width / Math.max(bg.height, 1); }
      this.stackKey = ''; this.onTheme && this.onTheme();
    }
    /** Setting the size of a canvas empties it, even to the size it already has. So it is touched only for a new size, and whoever gets
     *  true back has to draw a whole picture before the browser shows the next one (5.2: this was the black flash). */
    resize(w, h) {
      w = Math.max(1, w | 0); h = Math.max(1, h | 0); const c = this.canvas, gl = this.gl, was = this.asked; if (was && w === was[0] && h === was[1] && c.width === this.vw && c.height === this.vh) return false;
      this.asked = [w, h]; c.width = w; c.height = h;
      // short of memory the browser may give a smaller surface than it was asked for: then that is the size, or the book is cut off
      const bw = gl.drawingBufferWidth, bh = gl.drawingBufferHeight; if (bw > 1 && bh > 1 && (bw !== w || bh !== h) && !gl.isContextLost()) { w = c.width = bw; h = c.height = bh; }
      this.vw = w; this.vh = h; gl.viewport(0, 0, w, h); return true;
    }
    projection() { return this.camera.update(this.vw, this.vh, this.ref); }

    // -- textures --
    _setup(tex) {
      const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, this.anisoMax);
      return tex;
    }
    makeColorTexture(r, g, b) {
      const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    }
    upload(source) { // canvas / ImageBitmap
      const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      return this._setup(t);
    }
    free(tex) { if (tex && tex !== this.blank) this.gl.deleteTexture(tex); }
    bind(tex, unit = 0) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex || this.blank); }

    clear() { const gl = this.gl; gl.clearColor(0.043, 0.047, 0.063, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    get bend() { return 0.062 * (this.bendMul == null ? 1 : this.bendMul); } // bendMul: 0 in a closed book (flat block) .. 1 open

    /** height (px) of a lying page at (u, v): the same surface as rest_h in the page shader. [spine] is the u of its bound edge */
    restHeight(u, v, w, h, spine) {
      const b = this.bend; if (!b) return 0; const d = Math.abs(u - spine) * w / h, o = Math.abs(u - 1 + spine) * w / h, s = 2 * v - 1;
      return b * h * ((1 - Math.exp(-d / 0.07)) - 0.9 * d * d - 0.04 * s * s - 0.42 * (Math.exp(-o / 0.04) + Math.exp(-v / 0.04) + Math.exp(-(1 - v) / 0.04)));
    }
    get keyLight() { return this._key || [-0.3244, -0.4867, 0.8111]; }
    drawPage(d) {
      const p = this.flat.use(), prof = L.PROFILES[this.effective || 'normal'];
      p.mvp(M4.mul(this.projection(), d.model || M4.mul(M4.translation(d.x, d.y), M4.scale(d.w, d.h))));
      p.set('u_alpha', d.alpha ?? 1); p.set('u_brightness', d.brightness ?? 1); p.set('u_texture', 0);
      p.set('u_spine', d.spine ?? -1); p.set('u_spine_strength', d.spineStrength ?? 0); p.set('u_stack', d.stack ?? 0); p.set('u_seed', d.seed ?? 0);
      p.set('u_page_aspect', d.w / Math.max(d.h, 1e-6)); p.set('u_page_h', d.h); p.set('u_bend', (d.spine ?? -1) >= 0 ? this.bend : 0);
      p.set('u_ambient', prof.ambient); p.set('u_grain', prof.grain * (this.grainMul == null ? 1 : this.grainMul)); p.set('u_diffuse', prof.diffuse); p.set('u_paper', this.photoPaper || this.edgeTone || this.theme.paper);
      if (this.leafLight) this.leafLight(p, d.cast);   // the leaf turning above shades this page (leaf.js)
      this.bind(d.tex, 0); this.flatMesh.draw();
    }

    /** the part of the spread that the two opaque pages always cover, in px (inset, so that the bend and rounded corners stay clear) */
    _covered(left, top, width, height) { const i = height * 0.03; return [left + i, top + i, left + width - i, top + height - i]; }
    /** a quad without its covered middle: nobody sees those pixels, so the GPU does not shade them (3.0). Same picture, less work. */
    _ring(p, x, y, w, h, z, proj, hole) {
      const f = Math.fround, c = (v) => Math.min(1, Math.max(0, v)), a = [f(1 - f(1 - c((hole[0] - x) / w))), f(1 - f(1 - c((hole[1] - y) / h))), f(1 - f(1 - c((hole[2] - x) / w))), f(1 - f(1 - c((hole[3] - y) / h)))];
      if (a[2] - a[0] < 0.05 || a[3] - a[1] < 0.05) return this._quad(p, x, y, w, h, z, proj);
      p.mvp(M4.mul(proj || this.projection(), M4.mul(M4.translation(x, y, z || 0), M4.scale(w, h)))); p.set('u_size', [w, h]);
      for (const q of [[0, 0, 1, a[1]], [0, a[3], 1, 1], [0, a[1], a[0], a[3]], [a[2], a[1], 1, a[3]]]) if (q[2] > q[0] && q[3] > q[1]) { p.set('u_part', [q[0], q[1], 1 - q[2], 1 - q[3]]); this.quad.draw(); }
      p.set('u_part', [0, 0, 0, 0]);
    }

    _quad(p, x, y, w, h, z, proj) {
      p.mvp(M4.mul(proj || this.projection(), M4.mul(M4.translation(x, y, z || 0), M4.scale(w, h)))); p.set('u_size', [w, h]); this.quad.draw();
    }

    drawBookDecor(rects, readFraction, pageCount) {
      if (!rects.length) return;
      const p = this.decor.use();
      const left = Math.min(...rects.map(r => r[0])), right = Math.max(...rects.map(r => r[0] + r[2])), top = Math.min(...rects.map(r => r[1]));
      const height = rects[0][3], width = right - left;
      const ortho = M4.ortho(0, this.vw, this.vh, 0, -4000, 4000);
      const th = this.theme, hasBg = !!this.bgTex;
      p.set('u_env_inner', th.env.inner); p.set('u_env_outer', th.env.outer); p.set('u_env_glow', th.env.glow); p.set('u_cloth', this.board || th.cloth);
      p.set('u_use_bg', hasBg ? 1 : 0); p.set('u_bg_aspect', this.bgAspect); p.set('u_bg_dim', th.dim ?? 0.3); p.set('u_bg', 2);
      if (hasBg) this.bind(this.bgTex, 2);
      const hole = this._covered(left, top, width, height), P = this.projection(), toPx = (x, y) => { const w = P[3] * x + P[7] * y + P[15]; return [((P[0] * x + P[4] * y + P[12]) / w * 0.5 + 0.5) * this.vw, (0.5 - (P[1] * x + P[5] * y + P[13]) / w * 0.5) * this.vh]; };
      p.set('u_mode', 3); this._ring(p, 0, 0, this.vw, this.vh, 0, ortho, [...toPx(hole[0], hole[1]), ...toPx(hole[2], hole[3])]);   // the table does not zoom with the book: ask the camera where the pages are
      const off = height * (0.014 + 0.012 * (1 - Math.abs(2 * readFraction - 1)));
      p.set('u_mode', 0); p.set('u_rect_half', [width / 2, height / 2]);
      const shadows = [[Math.max(height * 0.110, 14), 0.40, height * 0.016, off * 1.9], [Math.max(height * 0.070, 10), 0.55, height * 0.010, off * 1.25], [Math.max(height * 0.012, 3), 0.80, height * 0.003, height * 0.006], [Math.max(height * 0.004, 1.5), 0.55, height * 0.001, height * 0.0025]];
      for (const [blur, strength, dx, dy] of (this.lite ? shadows.slice(1, 3) : shadows)) {   // Lite: the two that shape the book, not the widest and the finest
        const margin = blur * 2.2; p.set('u_blur', blur); p.set('u_strength', strength);
        this._ring(p, left - margin + dx, top - margin + dy, width + 2 * margin, height + 2 * margin, 0, null, hole);
      }
      const pr = Math.min(Math.max(readFraction, 0), 1), thick = L.Stack.thickness(pr, pageCount, height);
      const spineX = rects.length > 1 ? rects[0][0] + rects[0][2] : (left + right) / 2;
      const sb = this.softBoard ? 0.3 : 1;   // a soft cover is cut almost flush with its pages
      const mSide = height * 0.030 * sb + 0.5 * thick.left, mSideR = height * 0.030 * sb + 0.5 * thick.right;
      const mTop = height * 0.012 * sb, mBot = height * 0.020 * sb + 0.26 * Math.max(thick.left, thick.right); // top and bottom: only a sliver of board and page edges, as on a real book seen from above
      const cw = width + mSide + mSideR, ch = height + mTop + mBot;
      p.set('u_mode', 2); p.set('u_rect_half', [cw / 2, ch / 2]); p.set('u_blur', height * 0.022 * sb);
      this._ring(p, left - mSide, top - mTop, cw, ch, -height * 0.012 * sb - 0.9 * Math.max(thick.left, thick.right), null, hole);
      this._drawStacks(left, top, right, height, spineX, thick, rects[0][2] / Math.max(rects[0][3], 1e-6));
    }

    _upStack(name, mesh) {
      const gl = this.gl; if (!mesh) return;
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
      const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
      let gbo = null; if (mesh.grow) { gbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gbo); gl.bufferData(gl.ARRAY_BUFFER, mesh.grow, gl.STATIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, 0); }
      gl.bindVertexArray(null); this.stacks[name] = { vao, vbo, ibo, gbo, n: mesh.indices.length };
    }
    _dropStacks() { const gl = this.gl; for (const s of Object.values(this.stacks)) { gl.deleteVertexArray(s.vao); gl.deleteBuffer(s.vbo); gl.deleteBuffer(s.ibo); if (s.gbo) gl.deleteBuffer(s.gbo); } this.stacks = {}; }
    _drawStacks(left, top, right, height, spineX, thick, aspect) {
      // The mesh stays while pages turn; u_ratio moves it to the thickness of this moment, so a landing sheet thickens its block
      // smoothly. It is built anew when the book moves, on a jump, and when the next turn starts (reader: engine.restack).
      const was = this.stackThick; if (this.restack && was && (was.left !== thick.left || was.right !== thick.right)) this.stackKey = ''; this.restack = false;
      // On a phone the view walks over with the falling leaf: the blocks are the same, only somewhere else. They are moved, not built
      // again for every frame (5.2). The shader works with places relative to the spine, so the paper keeps its fibres as well.
      const key = [right - left, height, spineX - left, this.bend * 4000].map(v => Math.round(v * 10) / 10).join('|');
      if (key !== this.stackKey) {
        this.stackKey = key; this.stackAt = [left, top, spineX]; this.stackThick = { left: thick.left, right: thick.right }; this._dropStacks(); const S = L.Stack, bend = this.bend;
        this._upStack('left', S.buildSide(left, top, height, thick.left, -1, height, bend, aspect, 7));
        this._upStack('right', S.buildSide(right, top, height, thick.right, 1, height, bend, aspect, 12));
        this._upStack('front', S.buildFront(left, right, top + height, spineX, thick.left, thick.right, height, bend, aspect, 7));
      }
      const gl = this.gl, p = this.stackProg.use();
      const at = this.stackAt, dx = left - at[0], dy = top - at[1];
      p.mvp(dx || dy ? M4.mul(this.projection(), M4.translation(dx, dy)) : this.projection()); p.set('u_thick', Math.max(thick.left, thick.right)); p.set('u_spine_x', at[2]); p.set('u_page_h', height); p.set('u_ratio', [thick.left / this.stackThick.left, thick.right / this.stackThick.right]);
      for (const name of ['front', 'left', 'right']) { const s = this.stacks[name]; if (s) { gl.bindVertexArray(s.vao); gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_INT, 0); } }
    }
  }
  /** Moving pictures on the pages of the open book (live.js): a second, small canvas that draws parts of a page on the same curved
   *  surface, with the same camera and light as this engine, which it inherits from. The book itself is not drawn again for them. */
  Engine.prototype.patcher = function (canvas) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false, powerPreference: 'low-power' }); if (!gl) throw new Error('no second WebGL2 context');
    const swap = (s, list) => list.reduce((t, [a, b]) => { if (!t.includes(a)) throw new Error('patcher: the page shader has changed: ' + a); return t.replace(a, b); }, s), e = Object.create(this), tex = new Map();
    e.gl = gl; e.canvas = canvas; e.flatMesh = new Mesh(gl, 40, 24);
    e.flat = new Prog(gl, swap(SH.flat_v, [['in vec2 in_uv;', 'in vec2 in_uv;\nuniform vec4 u_part;\nout vec2 v_part;'], ['v_uv = in_uv;', 'vec2 uv = u_part.xy + in_uv * u_part.zw; v_part = in_uv; v_uv = uv;'], ['bend_surface(in_uv)', 'bend_surface(uv)'], ['vec4(in_pos,', 'vec4(uv,']]),
      swap(SH.flat_f, [['in vec2 v_uv;', 'in vec2 v_uv;\nin vec2 v_part;'], ['texture(u_texture, v_uv)', 'texture(u_texture, v_part)']]), ['in_pos', 'in_uv'], 'patch');
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); let box = [0, 0, 1, 1];
    return {
      /** the part of the screen (px of this engine) that the canvas covers */
      area(x, y, w, h) { box = [x, y, w, h]; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } },
      frame(key, source) { let t = tex.get(key); gl.activeTexture(gl.TEXTURE0); if (!t) { t = gl.createTexture(); tex.set(key, t); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]); } gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); },
      /** list of { key, page (what drawPage takes), part: [x, y, w, h] of the page } */
      draw(list) { gl.viewport(-box[0], box[1] + box[3] - e.vh, e.vw, e.vh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); for (const o of list) { const t = tex.get(o.key); if (!t) continue; e.flat.use().set('u_part', o.part); e.drawPage(Object.assign({}, o.page, { tex: t, cast: null })); } },
      drop(key) { const t = tex.get(key); if (t) { gl.deleteTexture(t); tex.delete(key); } },
      get lost() { return gl.isContextLost(); }, close() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); },
    };
  };
  L.Engine = Engine;
})();
