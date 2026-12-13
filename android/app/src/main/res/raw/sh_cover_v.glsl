#version 300 es
precision highp float;
in vec2 in_pos; in vec2 in_uv;
uniform mat4 u_mvp; uniform mat4 u_model;
out vec2 v_uv; out vec3 v_pos;
void main() { v_uv = in_uv; vec4 w = u_model * vec4(in_pos, 0.0, 1.0); v_pos = w.xyz; gl_Position = u_mvp * vec4(in_pos, 0.0, 1.0); }