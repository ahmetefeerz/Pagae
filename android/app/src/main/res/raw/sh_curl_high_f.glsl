#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
#define QUALITY_HIGH
#define FEAT_SMOOTH_NORMAL
#define FEAT_SPEC
#define FEAT_FRESNEL
#define FEAT_EDGE
#define FEAT_ADV_SHADOW
#define FEAT_TAPER
#define FEAT_SELF_SHADOW
#define FEAT_VARIATION
#define FEAT_BLEED

uniform float u_spine;            // uv.x of the spine edge (0 or 1); < 0 == none
uniform float u_spine_strength;
uniform float u_page_aspect;
uniform float u_stack;            // 0..1 page-stack thickness on the outer side
uniform float u_seed;             // per-page variation seed
uniform float u_grain;            // fine paper-fibre amplitude (0 == off)

float pg_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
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

uniform sampler2D u_texture;
uniform sampler2D u_back_texture;
uniform int   u_has_back;
uniform int   u_pass;
uniform float u_alpha;
uniform float u_aspect;
uniform float u_R;
uniform float u_xmax;
uniform float u_progress;
uniform vec2  u_U;
uniform float u_ambient;
uniform float u_diffuse;
uniform float u_specular;
uniform float u_fresnel;
uniform float u_shadow;
uniform float u_variation;
uniform float u_self_shadow;
uniform float u_lift;
uniform float u_cavity;

in vec2  v_uv;
in vec3  v_normal;
in float v_x;
in float v_theta;
out vec4 f_color;

const float PI = 3.14159265;
const vec3 L = vec3(-0.3244, -0.4867, 0.8111);   // key light, upper-left
const vec3 V = vec3(0.0, 0.0, 1.0);
const vec3 PAPER = vec3(0.965, 0.945, 0.895);    // warm matte paper

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// Lighting is normalised so an un-curled (flat) fragment comes out exactly
// as the source texture: the curl must blend seamlessly into the flat page.
vec3 shade(vec3 base, vec3 N) {
    float flat_lit = u_ambient + u_diffuse * L.z;
    float d = max(dot(N, L), 0.0);
    vec3 c = base * ((u_ambient + u_diffuse * d) / flat_lit);
#ifdef FEAT_SPEC
    vec3 H = normalize(L + V);
    float s = pow(max(dot(N, H), 0.0), 48.0) - pow(max(H.z, 0.0), 48.0);
    c += max(s, 0.0) * u_specular;   // only fold-induced highlight; matte paper
#endif
#ifdef FEAT_FRESNEL
    float f = pow(1.0 - max(dot(N, V), 0.0), 5.0);
    c += f * u_fresnel;
#endif
    return c;
}

// Soft contact shadow cast on a flat surface at rest coordinate x.
float contact_shadow(float x, bool on_page) {
    float gate = 1.0 - exp(-7.0 * u_progress);
    float R = max(u_R, 0.02);
#ifdef FEAT_ADV_SHADOW
    float soft = (0.5 / R);                       // tighter as the curl tightens
    float depthf = mix(0.6, 1.0, smoothstep(0.0, 0.9, 2.0 * R));
    x -= dot(vec2(0.4, 0.6), u_U) * 0.25 * R;     // light is upper-left
#else
    float soft = 4.0;
    float depthf = 1.0;
#endif
    float base = u_shadow * gate * depthf;
    if (!on_page) {                               // underlay, beyond the crease
        return x > 0.0 ? base * exp(-x * soft) : 0.0;
    }
    if (x >= 0.0) return 0.0;
    float edge = -(u_xmax - PI * R);              // far edge of the flipped sheet
    float d = (edge < 0.0) ? max(edge - x, 0.0) : -x;
    float k = (edge < 0.0) ? 0.42 : 0.22;
    return base * k * exp(-d * soft * 1.1);
}

// Shadow inside the air gap: the page beneath a lifted sheet gets darker the
// higher the sheet floats (a thin gap is dark but tight; a deep gap is
// softer and wider), and is lit again toward the binding where it is attached.
float gap_shadow(float x, vec2 uv) {
    if (u_lift <= 0.0 || x > 0.0) return 0.0;
    float att = (u_spine < -0.5) ? 1.0 : smoothstep(0.0, 0.45, abs(uv.x - u_spine) * u_page_aspect);
    float ramp = max(0.30, 2.2 * u_R);
    float s = clamp((x + ramp) / ramp, 0.0, 1.0);
    float h = u_lift * att * s * s * (3.0 - 2.0 * s);
    float depth = 1.0 - exp(-h * 38.0);
    // dark cavity wall: along the borders of the page below, right where the
    // floating edge of the sheet leaves the block
    float outer = (u_spine < 0.5) ? (1.0 - uv.x) : uv.x;
    float edge = min(min(uv.y, 1.0 - uv.y), outer * u_page_aspect);
    float rim = exp(-edge / 0.028) * (1.0 - exp(-h * 40.0));
    return min(u_shadow * (1.15 * depth + 0.65 * rim), 0.88);
}

void main() {
    vec3 N = normalize(v_normal);
    bool back = N.z < 0.0;
    if (u_pass == 1 && back) discard;
    if (u_pass == 2 && !back) discard;

    vec3 rgb;
    if (u_pass == 2) {
        // Back of the sheet: paper material only -- never mirrored page text.
        vec3 base = PAPER;
        if (u_has_back == 1) {
            // Reverse side: the page that lands on the other slot. The sheet
            // is turned over about its spine, so x is mirrored and the text
            // reads correctly once it lands.
            base = texture(u_back_texture, vec2(1.0 - v_uv.x, v_uv.y)).rgb * book_tone_s(vec2(1.0 - v_uv.x, v_uv.y), (u_spine < -0.5) ? u_spine : 1.0 - u_spine);
        }
        rgb = shade(base, -N);
#ifdef FEAT_BLEED
        float bl = dot(textureLod(u_texture, v_uv, 6.0).rgb, vec3(0.3333));
        rgb *= (u_has_back == 1) ? (0.97 + 0.03 * bl) : (0.93 + 0.07 * bl);
#endif
    } else {
        rgb = shade(texture(u_texture, v_uv).rgb * book_tone(v_uv), N);
        if (u_pass == 0) rgb *= (1.0 - contact_shadow(v_x, false)) * (1.0 - gap_shadow(v_x, v_uv));
        else if (v_x <= 0.0) rgb *= 1.0 - contact_shadow(v_x, true);
#ifdef FEAT_SELF_SHADOW
        float s = sin(min(v_theta, PI * 0.5));
        rgb *= 1.0 - u_self_shadow * s * s * smoothstep(0.0, 0.3, u_progress);
#endif
    }

    // Curvature-dependent occlusion: the tighter the sheet rolls over, the
    // less ambient light reaches the inside of the roll.
    float rolled = 1.0 - smoothstep(2.85, PI - 0.001, v_theta);   // a fully landed (flat) sheet is not curved
    if (u_pass == 2) rgb *= 1.0 - 0.18 * smoothstep(1.0, 2.2, v_theta) * rolled * smoothstep(0.0, 0.3, u_progress);
    else if (u_pass == 1) rgb *= 1.0 - 0.08 * smoothstep(0.4, 1.5, v_theta);

#ifdef FEAT_EDGE
    if (u_pass != 0) {
        // Paper edge: a thin lit rim (the cut edge catches light) over a faint
        // thickness shadow just inside it. Only once the edge has lifted.
        float e = min(min(v_uv.x * u_aspect, (1.0 - v_uv.x) * u_aspect), min(v_uv.y, 1.0 - v_uv.y));
        float gate = smoothstep(0.1, 0.7, v_theta) * rolled;
        float band = 1.0 - smoothstep(0.0, 0.014, e);
        float rim = 1.0 - smoothstep(0.0, 0.0035, e);
        rgb *= 1.0 - 0.20 * band * gate;
        vec3 edge_col = shade(vec3(0.975, 0.945, 0.875), (u_pass == 2) ? -N : N);
        rgb = mix(rgb, edge_col, 0.60 * rim * gate);
    }
#endif
#ifdef FEAT_VARIATION
    rgb *= 1.0 + (vnoise(v_uv * vec2(u_aspect, 1.0) * 14.0) - 0.5) * 2.0 * u_variation;
#endif

    f_color = vec4(clamp(rgb, 0.0, 1.0), u_alpha * corner_alpha(v_uv));
}
