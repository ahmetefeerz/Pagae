#version 300 es
precision highp float;
precision highp int;

in vec3 in_pos;
in vec3 in_normal;
in vec4 in_grow;
uniform vec2 u_ratio;
in vec2 in_attr;           // local (0 top edge .. 1 bottom edge of the sheet), per-sheet hash
uniform mat4 u_mvp;
out vec3 v_normal;
out vec2 v_attr;
out vec3 v_pos;
void main() {
    v_normal = in_normal;
    v_attr = in_attr;
    v_pos = in_pos + in_grow.xyz * (mix(u_ratio.x, u_ratio.y, in_grow.w) - 1.0);
    gl_Position = u_mvp * vec4(v_pos, 1.0);
}
