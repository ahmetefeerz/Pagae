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

uniform mat4 u_mvp;
uniform float u_page_h;           // page height in px

out vec2 v_uv;
out vec3 v_normal;

void main() {
    v_uv = in_uv;
    vec3 b = bend_surface(in_uv);
    v_normal = normalize(vec3(-b.y, -b.z, 1.0));
    gl_Position = u_mvp * vec4(in_pos, b.x * u_page_h, 1.0);
}
