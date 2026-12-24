#version 300 es
precision highp float; precision highp sampler2D;
uniform int u_mode;            // 0 cover outside, 1 page on the inside, 2 table reflection, 3 plain board, 4 soft shadow
uniform sampler2D u_tex; uniform sampler2D u_mask; uniform sampler2D u_bg;
uniform int u_use_bg; uniform float u_flip; uniform float u_alpha; uniform float u_sweep; uniform float u_k;
uniform vec3 u_rr; uniform vec4 u_mat; uniform float u_matp; uniform vec3 u_n; uniform vec3 u_t; uniform vec3 u_eye; uniform vec3 u_light; uniform vec3 u_color; uniform vec2 u_px;
in vec2 v_uv; in vec3 v_pos; out vec4 f_color;
vec3 envMap(vec3 r) {                    // what the cover "sees": the room picture if there is one, else soft studio lights
  vec3 e = vec3(0.0);
  float win = smoothstep(0.55, 0.9, r.z) * (0.55 + 0.45 * smoothstep(-0.2, 0.5, -r.y));
  float strip = exp(-pow((r.x * 1.6 + r.y * 0.6 - 0.25 + u_sweep) / 0.22, 2.0));
  e += vec3(1.0, 0.96, 0.9) * (0.35 * win + 0.9 * strip);
  if (u_use_bg == 1) e += 0.9 * textureLod(u_bg, clamp(vec2(0.5) + r.xy * vec2(0.5, 0.5), 0.0, 1.0), 4.0).rgb;
  return e;
}
void main() {
  vec2 uv = vec2(mix(v_uv.x, 1.0 - v_uv.x, u_flip), v_uv.y);
  vec3 V = normalize(u_eye - v_pos), Lv = normalize(u_light - v_pos), N = normalize(u_n);
  if (u_mode == 4) { float e = max(u_k, 0.02); float a = u_alpha * (1.0 - smoothstep(0.0, e, v_uv.x)) * (0.6 + 0.4 * sin(3.14159 * v_uv.y)); f_color = vec4(0.0, 0.0, 0.0, a); return; }
  if (u_mode == 2) { vec3 c = textureLod(u_tex, vec2(v_uv.x, 1.0 - v_uv.y * u_k), 2.5).rgb; float a = u_alpha * pow(1.0 - v_uv.y, 2.2) * smoothstep(0.0, 0.06, v_uv.x) * smoothstep(1.0, 0.94, v_uv.x); f_color = vec4(c, a); return; }
  float dif = max(dot(N, Lv), 0.0);
  if (u_mode == 3) { f_color = vec4(u_color * (0.42 + 0.7 * dif), u_alpha); return; }
  if (u_mode == 1) { vec3 c = texture(u_tex, uv).rgb; f_color = vec4(c * (0.5 + 0.62 * dif), u_alpha); return; }
  // ---- leather + gold foil
  vec4 m = texture(u_mask, uv);
  float hx = texture(u_mask, uv + vec2(u_px.x, 0.0)).g - texture(u_mask, uv - vec2(u_px.x, 0.0)).g;
  float hy = texture(u_mask, uv + vec2(0.0, u_px.y)).g - texture(u_mask, uv - vec2(0.0, u_px.y)).g;
  float fx = texture(u_mask, uv + vec2(u_px.x * 2.0, 0.0)).r - texture(u_mask, uv - vec2(u_px.x * 2.0, 0.0)).r;
  float fy = texture(u_mask, uv + vec2(0.0, u_px.y * 2.0)).r - texture(u_mask, uv - vec2(0.0, u_px.y * 2.0)).r;
  float sx = mix(1.0, -1.0, u_flip);
  vec3 B = vec3(0.0, 1.0, 0.0);
  vec3 Nl = normalize(N - (hx * sx * u_t + hy * B) * 1.6 - (fx * sx * u_t + fy * B) * 1.1);
  vec3 H = normalize(Lv + V);
  float d2 = max(dot(Nl, Lv), 0.0), nh = max(dot(Nl, H), 0.0), nv = max(dot(Nl, V), 0.0);
  float fres = pow(1.0 - nv, 4.0);
  vec3 env = envMap(reflect(-V, Nl));
  vec3 alb = texture(u_tex, uv).rgb;
  // the shine lies over the printed cover like a varnish: strong on dark cloth, faint on a pale cover, so that a light design never washes out
  float pale = dot(textureLod(u_tex, uv, 7.0).rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 body = alb * (0.34 + 0.86 * d2), shine = vec3(1.0, 0.97, 0.92) * (u_mat.x * pow(nh, u_matp) + u_mat.y * pow(nh, 6.0)) + env * (u_mat.z + u_mat.w * fres);
  vec3 leather = body + shine * (0.12 + 0.88 * smoothstep(0.25, 1.1, dot(shine, vec3(0.3333)))) * mix(1.0, 0.10, smoothstep(0.10, 0.55, pale));
  vec3 gold = vec3(1.0, 0.78, 0.36);
  vec3 foil = gold * (0.22 + 0.5 * d2) + gold * env * 1.15 + vec3(1.0, 0.95, 0.8) * 0.9 * pow(nh, 90.0);
  vec3 c = mix(leather, foil, smoothstep(0.35, 0.75, m.r));
  float vig = smoothstep(1.25, 0.35, length((uv - 0.5) * vec2(1.0, 1.25)));
  // rounded outer corners, the same radius as the board under the pages (the hinge side stays square)
  vec2 cp = vec2((1.0 - v_uv.x) * u_rr.x, min(v_uv.y, 1.0 - v_uv.y) * u_rr.y); float ca = 1.0;
  if (u_rr.z > 0.0 && cp.x < u_rr.z && cp.y < u_rr.z) { float d = length(vec2(u_rr.z) - cp) - u_rr.z; float aa = max(fwidth(d), 1e-4); ca = 1.0 - smoothstep(-aa, aa, d); }
  f_color = vec4(c * (0.82 + 0.18 * vig), u_alpha * ca);
}