/* Lumen WebGL2 engine: the same passes as the desktop PageRenderer
 * (environment -> shadows -> cover board -> page stacks -> pages -> curl). */
(function () {
  'use strict';
  const L = window.Lumen, M4 = L.M4, SH = window.LUMEN_SHADERS;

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
    set(name, v) {
      const u = this.u[name]; if (!u) return; const gl = this.gl;
      switch (u.type) {
        case gl.FLOAT: gl.uniform1f(u.loc, v); break;
        case gl.INT: case gl.SAMPLER_2D: case gl.BOOL: gl.uniform1i(u.loc, v | 0); break;
        case gl.FLOAT_VEC2: gl.uniform2f(u.loc, v[0], v[1]); break;
        case gl.FLOAT_VEC3: gl.uniform3f(u.loc, v[0], v[1], v[2]); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
      }
    }
    mvp(m) { this.set('u_mvp', M4.gl(m)); }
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
      this.stackProg = new Prog(gl, SH.stack_v, SH.stack_f, ['in_pos', 'in_normal', 'in_attr'], 'stack');
      this.flatMesh = new Mesh(gl, 64, 40); this.quad = new Mesh(gl, 1, 1);
      this.curlProgs = {}; this.curlMeshes = {}; this.quality = null; this.effective = null;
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
    /** Walks high -> normal -> low like PageRenderer._resolve. */
    setQuality(q) {
      this.quality = q; const order = ['ultra', 'high', 'normal', 'low', 'lite'], start = Math.max(0, order.indexOf(q));
      for (const cand of order.slice(start)) {
        try {
          if (!this.curlProgs[cand]) this.curlProgs[cand] = new Prog(this.gl, SH['curl_' + cand + '_v'], SH['curl_' + cand + '_f'], ['in_pos', 'in_uv'], 'curl-' + cand);
          if (!this.curlMeshes[cand]) { const p = L.PROFILES[cand]; this.curlMeshes[cand] = new Mesh(this.gl, p.mesh_u, p.mesh_v); }
          this.effective = cand; return cand;
        } catch (e) { console.warn('curl quality ' + cand + ' unavailable: ' + e.message); }
      }
      this.effective = null; return null;
    }
    resize(w, h) { this.vw = Math.max(1, w | 0); this.vh = Math.max(1, h | 0); this.canvas.width = this.vw; this.canvas.height = this.vh; this.gl.viewport(0, 0, this.vw, this.vh); }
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

    drawPage(d) {
      const p = this.flat.use(), prof = L.PROFILES[this.effective || 'normal'];
      p.mvp(M4.mul(this.projection(), d.model || M4.mul(M4.translation(d.x, d.y), M4.scale(d.w, d.h))));
      p.set('u_alpha', d.alpha ?? 1); p.set('u_brightness', d.brightness ?? 1); p.set('u_texture', 0);
      p.set('u_spine', d.spine ?? -1); p.set('u_spine_strength', d.spineStrength ?? 0); p.set('u_stack', d.stack ?? 0); p.set('u_seed', d.seed ?? 0);
      p.set('u_page_aspect', d.w / Math.max(d.h, 1e-6)); p.set('u_page_h', d.h); p.set('u_bend', (d.spine ?? -1) >= 0 ? this.bend : 0);
      p.set('u_ambient', prof.ambient); p.set('u_grain', prof.grain * (this.grainMul == null ? 1 : this.grainMul)); p.set('u_diffuse', prof.diffuse); p.set('u_paper', this.edgeTone || this.theme.paper);
      this.bind(d.tex, 0); this.flatMesh.draw();
    }

    drawCurl(c) {
      const q = this.effective; if (!q) { this.drawPage(c.page); return false; }
      const prof = L.PROFILES[q], p = this.curlProgs[q].use(), mesh = this.curlMeshes[q], page = c.page, par = c.params;
      p.mvp(M4.mul(this.projection(), M4.translation(page.x, page.y)));
      p.set('u_scale', page.h); p.set('u_aspect', par.aspect); p.set('u_M', [par.mid_x, par.mid_y]); p.set('u_U', [par.dir_x, par.dir_y]);
      p.set('u_R', par.radius); p.set('u_xmax', par.x_max); p.set('u_progress', par.progress); p.set('u_lift', par.lift); p.set('u_cavity', par.cavity);
      p.set('u_bow', par.bow); p.set('u_twist', par.twist); p.set('u_conic', par.conic); p.set('u_alpha', par.alpha * (page.alpha ?? 1));
      p.set('u_tip', prof.tip); p.set('u_bend', page.spine >= 0 ? this.bend : 0); p.set('u_persp', 0);
      p.set('u_vc', [(this.vw * 0.5 - page.x) / Math.max(page.h, 1e-6), (this.vh * 0.5 - page.y) / Math.max(page.h, 1e-6)]);
      p.set('u_ambient', prof.ambient); p.set('u_grain', prof.grain * (this.grainMul == null ? 1 : this.grainMul)); p.set('u_diffuse', prof.diffuse); p.set('u_specular', prof.specular);
      p.set('u_fresnel', prof.fresnel); p.set('u_shadow', prof.shadow); p.set('u_variation', 0); p.set('u_self_shadow', prof.self_shadow ? 0.12 : 0);
      p.set('u_texture', 0); p.set('u_page_aspect', par.aspect); p.set('u_paper', this.edgeTone || this.theme.paper);
      const spine = (d) => { p.set('u_spine', d.spine); p.set('u_spine_strength', d.spineStrength); p.set('u_stack', d.stack); p.set('u_seed', d.seed); };
      const u = c.underlay;
      if (u) {
        if (Math.abs(u.w - page.w) <= 0.03 * page.w && Math.abs(u.h - page.h) <= 0.03 * page.h) {
          p.set('u_pass', 0); spine(u); this.bind(u.tex, 0); mesh.draw();
        } else { this.drawPage(u); this.curlProgs[q].use(); }
      }
      this.bind(page.tex, 0); spine(page); p.set('u_pass', 1); mesh.draw();
      p.set('u_pass', 2); p.set('u_has_back', c.back ? 1 : 0);
      if (c.back) { spine(c.back); this.bind(c.back.tex, 1); p.set('u_back_texture', 1); }
      mesh.draw(); p.set('u_has_back', 0);
      return true;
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
      p.set('u_env_inner', th.env.inner); p.set('u_env_outer', th.env.outer); p.set('u_env_glow', th.env.glow); p.set('u_cloth', th.cloth);
      p.set('u_use_bg', hasBg ? 1 : 0); p.set('u_bg_aspect', this.bgAspect); p.set('u_bg_dim', th.dim ?? 0.3); p.set('u_bg', 2);
      if (hasBg) this.bind(this.bgTex, 2);
      p.set('u_mode', 3); this._quad(p, 0, 0, this.vw, this.vh, 0, ortho);
      const off = height * (0.014 + 0.012 * (1 - Math.abs(2 * readFraction - 1)));
      p.set('u_mode', 0); p.set('u_rect_half', [width / 2, height / 2]);
      const shadows = [[Math.max(height * 0.110, 14), 0.40, height * 0.016, off * 1.9], [Math.max(height * 0.070, 10), 0.55, height * 0.010, off * 1.25], [Math.max(height * 0.012, 3), 0.80, height * 0.003, height * 0.006], [Math.max(height * 0.004, 1.5), 0.55, height * 0.001, height * 0.0025]];
      for (const [blur, strength, dx, dy] of (this.lite ? shadows.slice(1, 3) : shadows)) {   // Lite: the two that shape the book, not the widest and the finest
        const margin = blur * 2.2; p.set('u_blur', blur); p.set('u_strength', strength);
        this._quad(p, left - margin + dx, top - margin + dy, width + 2 * margin, height + 2 * margin);
      }
      const pr = Math.min(Math.max(readFraction, 0), 1), thick = L.Stack.thickness(pr, pageCount, height);
      const spineX = rects.length > 1 ? rects[0][0] + rects[0][2] : (left + right) / 2;
      const mSide = height * 0.030 + 0.5 * thick.left, mSideR = height * 0.030 + 0.5 * thick.right;
      const mTop = height * 0.012, mBot = height * 0.020 + 0.26 * Math.max(thick.left, thick.right); // top and bottom: only a sliver of board and page edges, as on a real book seen from above
      const cw = width + mSide + mSideR, ch = height + mTop + mBot;
      p.set('u_mode', 2); p.set('u_rect_half', [cw / 2, ch / 2]); p.set('u_blur', height * 0.022);
      this._quad(p, left - mSide, top - mTop, cw, ch, -height * 0.012 - 0.9 * Math.max(thick.left, thick.right));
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
      gl.bindVertexArray(null); this.stacks[name] = { vao, vbo, ibo, n: mesh.indices.length };
    }
    _dropStacks() { const gl = this.gl; for (const s of Object.values(this.stacks)) { gl.deleteVertexArray(s.vao); gl.deleteBuffer(s.vbo); gl.deleteBuffer(s.ibo); } this.stacks = {}; }
    _drawStacks(left, top, right, height, spineX, thick, aspect) {
      const key = [left, top, right, height, spineX, thick.left, thick.right, this.bend * 4000].map(v => Math.round(v * 10) / 10).join('|');
      if (key !== this.stackKey) {
        this.stackKey = key; this._dropStacks(); const S = L.Stack, bend = this.bend;
        this._upStack('left', S.buildSide(left, top, height, thick.left, -1, height, bend, aspect, 7));
        this._upStack('right', S.buildSide(right, top, height, thick.right, 1, height, bend, aspect, 12));
        this._upStack('front', S.buildFront(left, right, top + height, spineX, thick.left, thick.right, height, bend, aspect, 7));
      }
      const gl = this.gl, p = this.stackProg.use();
      p.mvp(this.projection()); p.set('u_thick', Math.max(thick.left, thick.right)); p.set('u_spine_x', spineX); p.set('u_page_h', height);
      for (const name of ['front', 'left', 'right']) { const s = this.stacks[name]; if (s) { gl.bindVertexArray(s.vao); gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_INT, 0); } }
    }
  }
  L.Engine = Engine;
})();
