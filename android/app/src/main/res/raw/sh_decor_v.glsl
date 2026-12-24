#version 300 es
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
