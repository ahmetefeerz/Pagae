#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D u_texture;
uniform float u_alpha;
uniform float u_brightness;
uniform float u_ambient;
uniform float u_diffuse;

uniform float u_spine;            // uv.x of the spine edge (0 or 1); < 0 == none
uniform float u_spine_strength;
uniform float u_page_aspect;
uniform vec2 u_stacks;
float u_stack;            // 0..1 page-stack thickness on the outer side
uniform vec2 u_seeds;
float u_seed;             // per-page variation seed
uniform float u_grain;            // fine paper-fibre amplitude (0 == off)

float pg_hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pg_noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(pg_hash(i), pg_hash(i + vec2(1, 0)), f.x),
               mix(pg_hash(i + vec2(0, 1)), pg_hash(i + vec2(1, 1)), f.x), f.y);
}
// Paper fibres: two octaves, stretched along the page so it reads as grain
// rather than noise. Applied multiplicatively to the page tone, so black text
// stays black and glyph edges are untouched.
float paper_grain(vec2 uv) {
    vec2 p = uv * vec2(u_page_aspect, 1.0);
    float a = pg_noise(p * vec2(120.0, 260.0) + u_seed * 7.0);
    float b = pg_noise(p * vec2(300.0, 210.0) - u_seed * 3.0);
    return (a - 0.5) * 0.6 + (b - 0.5) * 0.4;
}

uniform vec3 u_paper;
uniform vec2 u_tl;
uniform float u_tla;
vec3 book_tone_s0(vec2 uv, float spine) {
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
    float pgv = paper_grain(uv); light *= 1.0 + 2.0 * u_grain * pgv;
    // lamp that follows the phone
    float sx = (spine < 0.5) ? 1.0 : -1.0;                                   // +1: this page lies right of the spine
    vec2 lp = vec2(-0.16, -0.20) + u_tl * vec2(0.46, 0.44);                  // lamp centre over the sheet (rest: upper left)
    float pool = exp(-dot(pv - lp, pv - lp) / 0.30);
    light *= 1.0 + u_tla * (0.160 * pool - 0.070 + 0.110 * dot(pv, u_tl));
    light *= 1.0 - u_tla * u_spine_strength * 0.17 * sx * u_tl.x * (mid + 0.6 * falloff);
    // satin sheen: a broad soft band where the sheet mirrors the lamp, sliding across the page as the phone leans
    float sb = dot(pv - lp * 0.55, normalize(vec2(0.80, 0.60)));
    light *= 1.0 + u_tla * 0.075 * exp(-sb * sb / 0.016) * (0.45 + 0.55 * length(u_tl));
    // the far corner of the sheet falls into shade
    light *= 1.0 - u_tla * 0.055 * smoothstep(0.35, 0.95, length(pv - lp));
    light *= 1.0 + u_tla * 7.0 * u_grain * dot(vec2(dFdx(pgv), dFdy(pgv)), u_tl);      // relief: the slope of the grain already looked up above
    vec3 tone = vec3(0.945, 0.915, 0.850);
    tone *= mix(vec3(1.0), vec3(1.035, 1.004, 0.940), u_tla * pool);          // low golden light
    // shadows pick up warmth bounced from the cover and the neighbouring pages
    tone = mix(tone, tone * vec3(1.0, 0.945, 0.865), clamp((1.0 - light) * 2.4, 0.0, 1.0));
    return light * tone;
}
vec3 book_tone_s(vec2 uv, float spine) { return book_tone_s0(uv, spine) * u_paper; }
vec3 book_tone(vec2 uv) { return book_tone_s(uv, u_spine); }

// Rounded outer corners (spine-side corners stay square). 1 inside, 0 outside.
float corner_alpha(vec2 uv) {
    const float R = 0.022;
    float ox = (u_spine < -0.5) ? min(uv.x, 1.0 - uv.x) : ((u_spine < 0.5) ? 1.0 - uv.x : uv.x);
    float ex = ox * u_page_aspect;
    float dy = min(uv.y, 1.0 - uv.y);
    vec2 c = vec2(max(R - ex, 0.0), max(R - dy, 0.0));
    if (c.x <= 0.0 || c.y <= 0.0) return 1.0;
    float d = length(c) - R;
    float aa = max(fwidth(d), 1e-4);
    return 1.0 - smoothstep(-aa, aa, d);
}

in vec2 v_uv;
in vec3 v_normal;
out vec4 f_color;

uniform vec3 u_key;
#define KEY_LIGHT u_key

uniform vec2 u_lf[9];
uniform float u_lf_k;           // strength, 0: no leaf is turning
vec2 leaf_edge(float v) { float t = clamp(v, 0.0, 1.0) * 8.0; int i = int(min(t, 7.0)); return mix(u_lf[i], u_lf[i + 1], t - float(i)); }
float leaf_light(vec2 uv) {
    if (u_lf_k <= 0.0) return 1.0;
    float g = u_spine < 0.5 ? 1.0 : -1.0, a = abs(uv.x - u_spine) * u_page_aspect; vec2 e = leaf_edge(uv.y);
    float d = a - g * e.x, vis = 0.5 + 0.5 * d / max(length(vec2(d, e.y)), 1e-4);
    vec2 s = leaf_edge(uv.y - 0.6 * e.y); float w = 0.012 + 0.30 * s.y, sh = (1.0 - smoothstep(-w, w, a - g * s.x - g * 0.4 * s.y)) * smoothstep(0.0, 0.05, s.y);
    float lamp = u_diffuse * 0.8111, all = u_ambient + lamp;
    return 1.0 - u_lf_k * (lamp / all * 0.85 * sh + u_ambient / all * 0.72 * (1.0 - vis));
}

uniform sampler2D u_back;
uniform float u_has_back;
uniform float u_on;               // 0 at rest .. 1 in the air
uniform float u_specular;
uniform vec3 u_grip;
in float v_hollow;
void main() {
    bool front = gl_FrontFacing; vec3 n = normalize(v_normal); if (!front) n = -n;
    vec2 uv = front ? v_uv : vec2(1.0 - v_uv.x, v_uv.y); float spine = front ? u_spine : 1.0 - u_spine; u_seed = front ? u_seeds.x : u_seeds.y; u_stack = front ? u_stacks.x : u_stacks.y;
    vec3 a = texture(u_texture, v_uv).rgb, b = u_has_back > 0.5 ? texture(u_back, vec2(1.0 - v_uv.x, v_uv.y)).rgb : vec3(0.985, 0.972, 0.945);
    vec3 page = front ? a : b, other = front ? b : a; float full = u_ambient + u_diffuse * KEY_LIGHT.z, nl = dot(n, KEY_LIGHT), rest = (u_ambient + u_diffuse * max(nl, 0.0)) / full;
    float sky = 0.5 + 0.5 * n.z, air = (u_ambient * (sky + (1.0 - sky) * 0.82) + u_diffuse * max(nl, 0.0)) / full;      // the open sky, and light thrown back by the pages below
    float hollow = front ? v_hollow : -v_hollow; air *= 1.0 - u_on * clamp(hollow * 0.016, -0.03, 0.20);                    // a fold keeps the light of the room out of its hollow side
    { vec2 d = (v_uv - u_grip.xy) * vec2(u_page_aspect, 1.0); air *= 1.0 - 0.16 * u_grip.z * u_on * exp(-dot(d, d) / 0.0011); }   // the finger that rests on it
    vec3 through = other * vec3(1.0, 0.93, 0.80) * (u_diffuse / full * 0.42 * max(-nl, 0.0));                            // the lamp behind the paper
    vec3 c = page * book_tone_s(uv, spine) * (mix(rest, air, u_on) + through * u_on);
    vec3 h = normalize(KEY_LIGHT + vec3(0.0, 0.0, 1.0)); c += u_on * u_specular * 0.35 * max(pow(max(dot(n, h), 0.0), 40.0) - pow(h.z, 40.0), 0.0);
    float e = min(min(uv.y, 1.0 - uv.y), (u_spine < 0.5 ? 1.0 - v_uv.x : v_uv.x) * u_page_aspect); c = mix(c, vec3(0.97, 0.945, 0.885) * mix(rest, air, 0.6), 0.55 * u_on * (1.0 - smoothstep(0.0006, 0.0030, e)));   // the cut edge
    float al = corner_alpha(v_uv) * u_alpha; if (al < 0.02) discard; f_color = vec4(clamp(c, 0.0, 1.0), al);
}
