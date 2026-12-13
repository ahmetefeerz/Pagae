#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

uniform int   u_mode;
uniform vec2  u_size;        // quad size in px
uniform vec2  u_rect_half;   // half-size of the spread in px (mode 0)
uniform float u_blur;
uniform vec2 u_tl;
uniform float u_tla;
uniform float u_shift;
uniform float u_strength;
uniform float u_side;        // +1: stack sits right of the page, -1: left
uniform vec3 u_env_inner;
uniform vec3 u_env_outer;
uniform vec3 u_env_glow;
uniform vec3 u_cloth;
uniform int u_use_bg;
uniform sampler2D u_bg;
uniform float u_bg_aspect;
uniform float u_bg_dim;
in vec2 v_uv;
out vec4 f_color;

float sh_hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
    if (u_mode == 5) {
        vec2 asp = vec2(u_size.x / max(u_size.y, 1.0), 1.0);
        vec2 src = (vec2(0.08, -0.20) + u_tl * vec2(0.62, 0.16)) * asp;
        vec2 dv = v_uv * asp - src; float r = length(dv); float a = atan(dv.x, dv.y);
        float b1 = 0.5 + 0.5 * sin(a * 8.0 + u_tl.x * 2.1 + 1.3);
        float b2 = 0.5 + 0.5 * sin(a * 21.0 - u_tl.x * 3.4 + u_tl.y * 1.7);
        float b3 = 0.5 + 0.5 * sin(a * 47.0 + u_tl.y * 3.9 + 0.7);
        float beams = b1 * b1 * 0.52 + b2 * b2 * b2 * 0.32 + b3 * b3 * b3 * b3 * 0.16;
        float reach = exp(-r * 1.25) * smoothstep(0.0, 0.30, dv.y + 0.22);
        float halo = exp(-r * r * 2.6);
        vec2 mp = v_uv * asp * 46.0 + u_tl * vec2(3.0, 2.0); vec2 cell = floor(mp); float hsh = sh_hash(cell);
        vec2 mo = fract(mp) - 0.5 - (vec2(sh_hash(cell + 3.1), sh_hash(cell + 7.7)) - 0.5) * 0.6;
        float mote = step(0.972, hsh) * smoothstep(0.10, 0.0, length(mo)) * (0.5 + 0.5 * beams);
        float amt = u_strength * (beams * reach * 0.62 + halo * 0.42 + mote * reach * 1.6);
        vec3 gold = mix(vec3(1.0, 0.80, 0.50), vec3(1.0, 0.93, 0.76), halo);
        f_color = vec4(gold * amt, 0.0);
        return;
    }
    if (u_mode == 3) {
        // environment: a dark room, a warm pool of lamplight on the table behind the book
        vec2 q = (v_uv - vec2(0.5, 0.50)) * vec2(1.0, 0.86);
        float r = length(q);
        vec3 col = mix(u_env_inner, u_env_outer, smoothstep(0.10, 0.95, r));
        if (u_use_bg == 1) {
            float sa = u_size.x / max(u_size.y, 1.0);
            vec2 sc = (sa > u_bg_aspect) ? vec2(1.0, u_bg_aspect / sa) : vec2(sa / u_bg_aspect, 1.0);
            vec3 img = texture(u_bg, (v_uv - 0.5) * sc + 0.5).rgb * (1.0 - u_bg_dim);
            col = img * mix(1.0, 0.50, smoothstep(0.25, 0.95, r));     // vignette keeps the book readable
        }
        col += u_env_glow * (1.0 - float(u_use_bg)) * exp(-pow((v_uv.y - 0.95) / 0.10, 2.0)) * (1.0 - smoothstep(0.1, 0.6, abs(v_uv.x - 0.5)));  // table edge glow
        // a warm pool of lamplight on the table from the upper left, fading into the dark room
        vec2 lq = (v_uv - vec2(0.30, 0.16) - u_tla * u_tl * vec2(0.34, 0.30)) * vec2(1.0, 1.15);
        col += u_env_glow * (0.60 + 0.30 * u_tla - 0.42 * float(u_use_bg)) * exp(-dot(lq, lq) * 5.0);
        col += (u_env_inner * 0.50 + u_env_glow * 0.25) * u_tla * (1.0 - float(u_use_bg)) * exp(-dot(lq, lq) * 2.2);     // the wide spill of the lamp on the desk
        col *= 1.0 - 0.22 * smoothstep(0.55, 1.05, r);
        // dither: dark gradients band badly on 8-bit displays
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        col += n * (1.6 / 255.0);
        f_color = vec4(col, 1.0);
        return;
    }
    if (u_mode == 2) {
        // hard cover board seen beyond the page block: dark cloth, rounded corners,
        // a thin lit rim along the lower/outer edge
        vec2 p = (v_uv - 0.5) * u_size;
        p.x += u_shift; vec2 q = abs(p) - (u_rect_half - vec2(u_blur));
        float sd = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - u_blur;
        float cover = 1.0 - smoothstep(-0.8, 0.8, sd);
        float rim = smoothstep(-5.0, -1.0, sd) * (1.0 - smoothstep(-1.0, 0.5, sd));
        float low = smoothstep(-0.2, 0.9, v_uv.y);                 // bottom catches light
        vec3 cloth = u_cloth * (0.72 + 0.45 * v_uv.y);
        // bevelled board edge lit by the lamp at the upper left, in shade at the lower right
        vec2 gdir = normalize(p + vec2(0.001));
        float bevel = smoothstep(-8.0, -0.5, sd) * (1.0 - smoothstep(-0.5, 0.8, sd));
        cloth *= 1.0 + bevel * 0.60 * dot(gdir, normalize(vec2(-0.55, -0.83) + u_tla * u_tl * vec2(0.95, 0.95)));
        // fine leather grain
        cloth *= 0.968 + 0.064 * fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
        cloth *= 0.93 + 0.07 * sin(gl_FragCoord.x * 1.7) * sin(gl_FragCoord.y * 1.9);   // faint cloth weave
        cloth = mix(cloth, (u_cloth * 2.4 + 0.02), rim * (0.35 + 0.60 * low));
        // board thickness: the lower band is the front edge of the cover, catching light
        float band = smoothstep(0.90, 0.955, v_uv.y) * (1.0 - smoothstep(0.985, 1.0, v_uv.y));
        cloth = mix(cloth, (u_cloth * 1.5), band * 0.8);
        // tooled inner border line (blind-stamped) a little inside the rim
        float tool = exp(-pow((sd + 9.0) / 0.9, 2.0));
        cloth = mix(cloth, (u_cloth * 1.65), tool * 0.35);
        f_color = vec4(cloth, cover);
        return;
    }
    if (u_mode == 0) {
        vec2 p = (v_uv - 0.5) * u_size + u_tla * u_tl * vec2(1.35, 1.10) * u_blur;      // shadows fall away from the lamp
        vec2 q = abs(p) - u_rect_half;
        float sd = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0);
        float a = u_strength * (1.0 - smoothstep(-u_blur * 0.4, u_blur, sd));
        f_color = vec4(0.0, 0.0, 0.0, a);
    } else {
        float x = (u_side > 0.0) ? v_uv.x : 1.0 - v_uv.x;     // 0 at the page, 1 outermost
        // Pages fan out slightly: each sheet edge is a slightly curved,
        // slightly irregular line; the count grows with the thickness.
        float lines = max(u_size.x * 0.55, 2.0);
        float yy = v_uv.y;
        float xs = x * lines + 0.9 * sin(yy * 2.6 + x * 5.0) + 0.35 * sin(yy * 9.0 + x * 13.0);
        float id = floor(xs);
        float f = fract(xs);
        float jitter = fract(sin(id * 12.9898) * 43758.5453);
        float edge_line = smoothstep(0.0, 0.18, f) * (1.0 - smoothstep(0.82, 1.0, f));
        vec3 paper = mix(vec3(0.95, 0.93, 0.87), vec3(0.58, 0.55, 0.48), pow(x, 0.7));
        paper *= 0.62 + 0.38 * edge_line;
        paper *= 0.93 + 0.07 * jitter;
        // soft shadow where the sheets meet the page / the table
        paper *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.22, x));
        float inset = 0.004 + 0.016 * x;
        float ends = smoothstep(0.0, inset, yy) * smoothstep(0.0, inset, 1.0 - yy);
        f_color = vec4(paper, ends);
    }
}
