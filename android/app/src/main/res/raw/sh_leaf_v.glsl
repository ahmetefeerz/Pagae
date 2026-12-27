#version 300 es
precision highp float;
precision highp int;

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
uniform mat4 u_mvp;               // origin at the spine, page heights
uniform vec2 u_dist;              // nearest and farthest distance to the eye, px
uniform vec3 u_c[169];
uniform vec3 u_grip;              // where the page is held (uv) and how firmly
uniform vec4 u_leaf;              // dir (1: the right page turns), weight of the page it was, of the page it becomes, height scale
out vec2 v_uv;
out vec3 v_normal;
out float v_hollow;               // curvature of the sheet towards its front, 1 / page heights
void bs(float t, float n, out int i, out vec4 b, out vec4 d, out vec4 e) {
    float m = n - 3.0, x = clamp(t, 0.0, 1.0) * m, k = min(floor(x), m - 1.0), f = x - k, g = 1.0 - f; i = int(k);
    b = vec4(g * g * g, 3.0 * f * f * f - 6.0 * f * f + 4.0, -3.0 * f * f * f + 3.0 * f * f + 3.0 * f + 1.0, f * f * f) / 6.0;
    d = vec4(-g * g, 3.0 * f * f - 4.0 * f, -3.0 * f * f + 2.0 * f + 1.0, f * f) * 0.5 * m; e = vec4(g, 3.0 * f - 2.0, 1.0 - 3.0 * f, f) * m * m;
}
// the same number of vertices, but closer together where the page is held
float near(float t, float c, float k) { float d = t - c, s = d < 0.0 ? c : 1.0 - c; if (s < 1e-4) return t; float q = abs(d) / s; return c + sign(d) * s * mix(q, q * q, 0.45 * k); }
void main() {
    vec2 at = vec2(near(in_uv.x, u_grip.x, u_grip.z), near(in_uv.y, u_grip.y, u_grip.z)); v_uv = at; float dir = u_leaf.x, u = dir > 0.0 ? at.x : 1.0 - at.x, A = u_page_aspect; int iu, iv; vec4 bu, du, eu, bv, dv, ev;
    bs(u, 13.0, iu, bu, du, eu); bs(at.y, 13.0, iv, bv, dv, ev); vec3 P = vec3(0.0), Pu = vec3(0.0), Pv = vec3(0.0), Cu = vec3(0.0), Cv = vec3(0.0);
    for (int a = 0; a < 4; a++) { vec3 r = vec3(0.0), s = vec3(0.0), t = vec3(0.0); for (int b = 0; b < 4; b++) { vec3 c = u_c[(iu + a) * 13 + iv + b]; r += bv[b] * c; s += dv[b] * c; t += ev[b] * c; } P += bu[a] * r; Pu += du[a] * r; Pv += bu[a] * s; Cu += eu[a] * r; Cv += bu[a] * t; }
    vec3 k = vec3(A, 1.0, A), rest = bend_surface(at); P *= k; Pu *= k; Pv *= k;   // the simulation is in page widths across and up, page heights along
    float w = u_leaf.y + u_leaf.z, dw = u_leaf.y - u_leaf.z;
    P += vec3(dw * u * A, at.y, w * rest.x); Pu += vec3(dw * A, 0.0, w * rest.y * A * dir); Pv += vec3(0.0, 1.0, w * rest.z);
    v_normal = normalize(cross(vec3(Pu.x, Pu.y * dir, Pu.z * dir), vec3(Pv.x * dir, Pv.y, Pv.z)));
    vec3 bent = (Cu / (A * A) + Cv) * k; v_hollow = dot(vec3(bent.x * dir, bent.yz), v_normal);
    gl_Position = u_mvp * vec4(P.x * dir, P.y, P.z * mix(u_leaf.w, 1.0, min(w, 1.0)), 1.0);
    gl_Position.z = ((u_dist.x + u_dist.y) * gl_Position.w - 2.0 * u_dist.x * u_dist.y) / (u_dist.y - u_dist.x);   // the book camera has no depth of its own
}
