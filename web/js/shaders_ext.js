// Lumen 0.9 - Android/web-only refinements of the book's look. Loaded after shaders.js (which is generated from the desktop
// GLSL and is left untouched): richer paper lighting, a real-looking page block and a lamp-lit table. Each patch checks that
// the text it replaces exists; if a patch cannot be applied the original shader is kept and a warning is logged.
(function () {
  'use strict';
  const S = window.LUMEN_SHADERS; if (!S) return; const applied = [];

  // ---- 1. paper lighting (shared by resting pages and turning pages, so a flip starts without a visible jump) ---------------
  const TONE = `vec3 book_tone_s0(vec2 uv, float spine) {
    if (spine < -0.5) return vec3(1.0);
    float dn = abs(uv.x - spine);                      // 0 at the gutter .. 1 at the outer edge
    float d = dn * u_page_aspect;                        // page-height units
    float crease = exp(-d / 0.014);                      // contact line deep in the gutter
    float mid = exp(-d / 0.060);                         // paper curving down into the valley
    float falloff = exp(-d / 0.17);                      // broad shade of the opened book
    float light = 1.0 - u_spine_strength * (0.36 * crease + 0.16 * mid + 0.15 * falloff);
    // the sheet rises out of the gutter and catches the lamp: a thin hinge highlight, then a wide sheen on the crest
    float hinge = exp(-pow((d - 0.050) / 0.020, 2.0));
    light *= 1.0 + 0.040 * hinge * u_spine_strength;
    float ridge = exp(-pow((d - 0.32) / 0.24, 2.0));
    light *= 1.0 + 0.070 * ridge;
    light *= 1.0 - (0.04 + 0.10 * u_stack) * smoothstep(0.55, 1.0, dn);   // the page lifts away from the block
    vec2 pv = (uv - 0.5) * vec2(u_page_aspect, 1.0);
    light *= 1.0 - 0.075 * smoothstep(0.28, 0.80, length(pv));            // light falls off over a large sheet
    // lamp at the upper left: a soft glow near the top and a gentle diagonal gradient
    light *= 1.0 + 0.030 * (1.0 - uv.y) * (1.0 - 0.6 * dn) - 0.030 * (uv.x * 0.5 + uv.y * 0.5);
    // free edges: a little darker where the paper bends away, with a hairline of light on the very edge
    float ox = (spine < 0.5) ? 1.0 - uv.x : uv.x;
    float ed = min(ox * u_page_aspect, min(uv.y, 1.0 - uv.y));
    light *= 1.0 - 0.050 * exp(-ed / 0.010);
    light *= 1.0 + 0.020 * exp(-pow((ed - 0.0035) / 0.0018, 2.0));
    // slow undulation of an imperfect sheet
    float wave = sin(uv.y * 5.3 + u_seed * 3.1 + dn * 2.2) * sin(uv.x * 3.7 - u_seed * 1.7 + uv.y * 1.9);
    light *= 1.0 + 0.012 * wave;
    light *= 1.0 + 2.0 * u_grain * paper_grain(uv);
    vec3 tone = vec3(0.945, 0.915, 0.850);
    // shadows pick up warmth bounced from the cover and the neighbouring pages
    tone = mix(tone, tone * vec3(1.0, 0.945, 0.865), clamp((1.0 - light) * 2.4, 0.0, 1.0));
    return light * tone;
}
`;
  function patchTone(name) {
    const s = S[name], a = s && s.indexOf('vec3 book_tone_s0(vec2 uv, float spine) {'), b = s && s.indexOf('vec3 book_tone_s(vec2 uv, float spine)');
    if (!s || a < 0 || b < a) { console.warn('shaders_ext: tone patch skipped for', name); return; }
    S[name] = s.slice(0, a) + TONE + s.slice(b); applied.push(name + ':tone');
  }
  patchTone('flat_f');

  // ---- 2. the page block: continuous sheet lines, depth, warm bounce light, a lit cut edge -------------------------------
  S.stack_f = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

uniform float u_thick;       // block thickness (px) for depth shading
uniform float u_spine_x;
uniform float u_page_h;
in vec3 v_normal;
in vec2 v_attr;              // x: 0..1 across one sheet's edge, y: per-sheet hash
in vec3 v_pos;
out vec4 f_color;

const vec3 KEY = vec3(-0.3244, -0.4867, 0.8111);

void main() {
    vec3 n = normalize(v_normal);
    float ndl = max(dot(n, KEY), 0.0);
    float lit = 0.80 + 0.36 * ndl;
    // each sheet edge: a bright lip and a soft groove between neighbours
    float lip = smoothstep(0.0, 0.26, v_attr.x) * (1.0 - smoothstep(0.50, 1.0, v_attr.x));
    float groove = 0.915 + 0.085 * lip;                 // fixed, gentle contrast: resolved and unresolved lines look alike, so no dashes

    // sheets differ a little in tone, slightly older/yellower for some
    float h = v_attr.y;
    vec3 paper = mix(vec3(0.950, 0.922, 0.842), vec3(0.925, 0.890, 0.800), h * 0.20);   // sheets differ only slightly: bigger steps would show as dashes where the lines wobble
    paper *= 0.994 + 0.012 * h;
    // depth toward the cover: darker, with warm light bounced from the cloth
    float depth = clamp(-v_pos.z / max(u_thick, 1.0), 0.0, 1.3);
    float dsh = smoothstep(0.0, 1.0, depth);
    paper *= 1.0 - 0.30 * dsh;
    paper = mix(paper, paper * vec3(1.0, 0.92, 0.80), 0.45 * dsh);
    // the cut tips of the top sheets catch the lamp
    paper += vec3(1.0, 0.965, 0.89) * 0.07 * (1.0 - dsh) * (1.0 - dsh) * ndl;
    paper *= groove * lit;
    // soft occlusion where the two blocks meet at the binding
    float ao = smoothstep(0.0, 0.12 * u_page_h, abs(v_pos.x - u_spine_x));
    paper *= 0.74 + 0.26 * ao;
    f_color = vec4(paper, 1.0);
}
`;
  applied.push('stack_f');
  // the block grows and shrinks with the turn: in_grow is the part of a point that follows the thickness (w: share of the right
  // block), u_ratio the thickness now / when the mesh was built, left and right
  { const a = 'in vec2 in_attr;', b = '    v_pos = in_pos;\n    gl_Position = u_mvp * vec4(in_pos, 1.0);'; let v = S.stack_v;
    if (v && v.split(a).length === 2 && v.split(b).length === 2) { S.stack_v = v.replace(a, 'in vec4 in_grow;\nuniform vec2 u_ratio;\n' + a).replace(b, '    v_pos = in_pos + in_grow.xyz * (mix(u_ratio.x, u_ratio.y, in_grow.w) - 1.0);\n    gl_Position = u_mvp * vec4(v_pos, 1.0);'); applied.push('stack_v:grow'); } else console.warn('shaders_ext: stack growth patch skipped'); }

  // ---- 3. table and cover board ----------------------------------------------------------------------------------------
  let d = S.decor_f, ok = true;
  const rep = (from, to) => { if (d.indexOf(from) < 0) { ok = false; console.warn('shaders_ext: decor patch skipped:', from.slice(0, 40)); return; } d = d.replace(from, to); };
  rep('        // dither: dark gradients band badly on 8-bit displays', `        // a warm pool of lamplight on the table from the upper left, fading into the dark room
        vec2 lq = (v_uv - vec2(0.30, 0.16)) * vec2(1.0, 1.15);
        col += u_env_glow * (0.60 - 0.42 * float(u_use_bg)) * exp(-dot(lq, lq) * 5.0);
        col *= 1.0 - 0.22 * smoothstep(0.55, 1.05, r);
        // dither: dark gradients band badly on 8-bit displays`);
  rep('        vec3 cloth = u_cloth * (0.72 + 0.45 * v_uv.y);', `        vec3 cloth = u_cloth * (0.72 + 0.45 * v_uv.y);
        // bevelled board edge lit by the lamp at the upper left, in shade at the lower right
        vec2 gdir = normalize(p + vec2(0.001));
        float bevel = smoothstep(-8.0, -0.5, sd) * (1.0 - smoothstep(-0.5, 0.8, sd));
        cloth *= 1.0 + bevel * 0.60 * dot(gdir, vec2(-0.55, -0.83));
        // fine leather grain
        cloth *= 0.968 + 0.064 * fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453);`);
  if (ok) { S.decor_f = d; applied.push('decor_f'); }
  // a part of the quad: left, top and what is cut off at the right and bottom (0..1); all zero = the whole quad
  S.decor_v = `#version 300 es
precision highp float;
precision highp int;

in vec2 in_pos;
in vec2 in_uv;
uniform mat4 u_mvp;
uniform vec4 u_part;
out vec2 v_uv;
void main() {
    vec2 k = mix(u_part.xy, 1.0 - u_part.zw, in_pos);
    v_uv = k;
    gl_Position = u_mvp * vec4(k, 0.0, 1.0);
}
`;
  // ---- 4. the same picture for less GPU work (3.0, measured on a 120 Hz phone where Ultra missed one frame in seven) ----------
  // The paper grain's hash does without sin().
  { const slow = 'float pg_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }', fast = 'float pg_hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }';
    if (S.flat_f.includes(slow)) { S.flat_f = S.flat_f.replace(slow, fast); applied.push('grain:fast'); } else console.warn('shaders_ext: fast grain patch skipped'); }
  S.__ext = applied;
})();
