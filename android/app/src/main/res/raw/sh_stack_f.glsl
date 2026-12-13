#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

uniform vec3 u_tint;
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
    paper *= 0.994 + 0.012 * h; paper *= u_tint;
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
