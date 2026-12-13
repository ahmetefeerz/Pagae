#version 300 es
precision highp float;
precision highp int;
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

uniform float u_bend;             // 0 disables; else height of the page crest in page heights
uniform float u_spine;
uniform float u_page_aspect;

// Height (page-height units) of an open book page at distance d (page heights)
// from the gutter: a valley at the binding, a crest about a fifth of the way
// out, then a slow droop toward the outer edge.
float bend_h(float d) { return u_bend * ((1.0 - exp(-d / 0.07)) - 0.9 * d * d); }
float bend_dh(float d) { return u_bend * (exp(-d / 0.07) / 0.07 - 1.8 * d); }

// distance (page heights) from uv to the three free edges of the page
// (outer side, top, bottom); the spine side is bound and does not roll off.
vec3 edge_dist(vec2 uv) {
    float ox = (u_spine < -0.5) ? min(uv.x, 1.0 - uv.x) : ((u_spine < 0.5) ? 1.0 - uv.x : uv.x);
    return vec3(ox * u_page_aspect, uv.y, 1.0 - uv.y);
}

// rest height of the page surface (page heights): gutter valley, crest,
// droop, plus the soft roll-off of the free edges and corners.
float rest_h(vec2 uv) {
    float d = abs(uv.x - u_spine) * u_page_aspect;
    float sag = 2.0 * uv.y - 1.0;
    float h = bend_h(d) - 0.5 * u_bend * 0.08 * sag * sag;
    vec3 e = edge_dist(uv);
    h -= u_bend * 0.42 * (exp(-e.x / 0.04) + exp(-e.y / 0.04) + exp(-e.z / 0.04));
    return h;
}

// (height, slope d/dx, slope d/dy) in page-height units
vec3 bend_surface(vec2 uv) {
    if (u_spine < -0.5 || u_bend <= 0.0) return vec3(0.0);
    float ex = 0.004 / u_page_aspect;
    float ey = 0.004;
    float h = rest_h(uv);
    float sx = (rest_h(uv + vec2(ex, 0.0)) - rest_h(uv - vec2(ex, 0.0))) / (2.0 * 0.004);
    float sy = (rest_h(uv + vec2(0.0, ey)) - rest_h(uv - vec2(0.0, ey))) / (2.0 * ey);
    return vec3(h, sx, sy);
}


in vec2 in_pos;
in vec2 in_uv;

uniform mat4  u_mvp;      // projection * translate(page origin, px)
uniform float u_scale;    // page height in px (iso units -> px)
uniform float u_aspect;
uniform vec2  u_M;        // crease midpoint (iso space)
uniform vec2  u_U;        // unit vector from drag point toward anchor
uniform float u_R;
uniform float u_xmax;
uniform float u_tip;      // R_tip / R_start (taper)
uniform float u_persp;    // (unused: the BookCamera supplies true perspective)
uniform float u_lift;     // free sheet height above the page block
uniform float u_progress;
uniform float u_cavity;   // depth of the air gap under it
uniform float u_bow;      // crease curvature
uniform float u_twist;    // axis twist
uniform float u_conic;    // radius gradient across the crease
uniform vec2  u_vc;       // view centre in page space
uniform int   u_pass;     // 0 underlay (flat), 1 front faces, 2 back faces

out vec2  v_uv;
out vec3  v_normal;
out float v_x;
out float v_theta;

const float PI = 3.14159265;

float radius_at(float x, float y) {
    float r = u_R;
#ifdef FEAT_TAPER
    // Tapered cylinder: wider at the root, tighter toward the tip.
    float t = smoothstep(0.0, max(u_xmax, 1e-3), x);
    r = mix(u_R, u_R * u_tip, t);
#endif
    // Conical curl: the radius changes across the crease (asymmetric grab).
    r *= 1.0 + (0.10 + u_conic) * clamp(y, -0.6, 0.6);
    return max(r, 1e-3);
}

// How free the sheet is at this point: 0 at the binding, 1 beyond ATTACH range.
float sheet_attachment(vec2 uv) {
    if (u_spine < -0.5) return 1.0;
    return smoothstep(0.0, 0.45, abs(uv.x - u_spine) * u_page_aspect);
}
// distance (page heights) over which the flat sheet rises toward the crease
float sheet_ramp() {
    // A hover peek only lifts a small area near the corner; a real turn lifts
    // the whole free part of the sheet.
    return mix(0.10, max(0.30, 2.2 * u_R), smoothstep(0.02, 0.20, u_progress));
}
// hover lifts only the part of the sheet near the grabbed corner
float sheet_locality(float y) {
    return mix(exp(-(y * y) / 0.045), 1.0, smoothstep(0.02, 0.20, u_progress));
}

// (position along u, height z, theta) of the folded surface at rest coord (x, y)
vec3 fold(float x, float y) {
    if (x <= 0.0) return vec3(x, 0.0, 0.0);
    float R = radius_at(x, y);
    float th = min(x / R, PI);
    float pu = R * sin(th);
    float z = R * (1.0 - cos(th));
    float over = x - PI * R;
    if (over > 0.0) { pu -= over; z = 2.0 * R; }
    return vec3(pu, z, th);
}

// 3D position of the folded sheet at fold coordinates (x, y): the page is
// displaced from its flat position along u, bowed at the crease, and twisted.
vec3 fold_surface(float x, float y, float lift, float restz) {
    vec2 V = vec2(-u_U.y, u_U.x);
    vec3 f = fold(x, y);
    vec2 p = u_M + (f.x - u_bow * y * y) * u_U + y * V;
    float R = radius_at(max(x, 0.0), y);
    float z = f.y + lift + restz * (1.0 - smoothstep(0.0, 1.4, f.z));
    z += u_twist * y * R * smoothstep(0.0, PI, f.z);
    // A sheet standing on edge must not leave the frame: soft-cap its height.
    z = 0.5 * tanh(z / 0.5);
    return vec3(p, z);
}

void main() {
    v_uv = in_uv;
    vec2 iso = vec2(in_pos.x * u_aspect, in_pos.y);
    vec2 rel = iso - u_M;
    vec2 V = vec2(-u_U.y, u_U.x);
    float y = dot(rel, V);
    float x = dot(rel, u_U) + u_bow * y * y;      // bowed crease
    v_x = x;

    vec2 p2 = iso;
    vec3 rest = bend_surface(in_uv);                  // (height, slope x, slope y)
    float z = rest.x;
    vec3 n = normalize(vec3(-rest.y, -rest.z, 1.0));
    v_theta = 0.0;

    // Separation: the sheet is bound at the spine (att == 0) and its free part
    // rises off the block, leaving a real air gap. Only the sheet itself
    // (passes 1 and 2) lifts; the page beneath (pass 0) stays on the block.
    float att = sheet_attachment(in_uv);
    float ramp = sheet_ramp();
    float lift = (u_pass != 0) ? u_lift * att * sheet_locality(y) : 0.0;

    if (u_pass != 0 && x <= 0.0 && lift > 0.0) {
        // flat zone leaving the block: smooth ramp that meets the cylinder tangentially
        float s = clamp((x + ramp) / ramp, 0.0, 1.0);
        z += lift * s * s * (3.0 - 2.0 * s);
        float slope = lift * 6.0 * s * (1.0 - s) / ramp;
        n = normalize(vec3(-rest.y - slope * u_U.x, -rest.z - slope * u_U.y, 1.0));
    }
    if (u_pass != 0 && x > 0.0) {
        vec3 f = fold(x, y);
        vec3 S = fold_surface(x, y, lift, rest.x);
        p2 = S.xy;
        z = S.z;
        v_theta = f.z;
        p2 = u_vc + (p2 - u_vc) * (1.0 + u_persp * z);
#ifdef FEAT_SMOOTH_NORMAL
        float h = 0.002;
        vec3 dx = fold_surface(x + h, y, lift, rest.x) - fold_surface(x - h, y, lift, rest.x);
        vec3 dy = fold_surface(x, y + h, lift, rest.x) - fold_surface(x, y - h, lift, rest.x);
        n = normalize(cross(dx, dy));
#else
        n = vec3(-sin(f.z) * u_U, cos(f.z));
#endif
    }
    v_normal = n;
    gl_Position = u_mvp * vec4(p2 * u_scale, z * u_scale, 1.0);
}
