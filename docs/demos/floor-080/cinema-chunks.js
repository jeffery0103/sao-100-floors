// 改寫自 floor-041 lighting.js（michaelthwan）與 floor-001 aincrad-lighting.js（LICENSE-CODE / MIT）
export const AINCRAD_CINEMA_GLSL = {
  linearDepthDefault: `#ifndef AINCRAD_LINEAR_Z
#define AINCRAD_LINEAR_Z(uv) ((uFrustum.x * uFrustum.y) / (uFrustum.y + texture2D(uDepthTex, uv).r * (uFrustum.x - uFrustum.y)))
#endif`,

  contactAO: `vec3 aincradEyePos(vec2 uv) {
  return vec3((uv - 0.5) * uStretch, -1.0) * AINCRAD_LINEAR_Z(uv);
}
vec3 aincradSlope(vec3 p, vec2 delta) {
  vec3 a = aincradEyePos(vUv + delta) - p;
  vec3 b = p - aincradEyePos(vUv - delta);
  return abs(a.z) < abs(b.z) ? a : b;
}
float aincradContactAO(vec2 uv, int taps, float maxDist, float maxOcc) {
  float dCenter = texture2D(uDepthTex, uv).r;
  if (dCenter >= 0.999999) return 1.0;
  vec3 p = aincradEyePos(uv);
  float vz = -p.z;
  if (vz > maxDist) return 1.0;
  vec3 n = normalize(cross(aincradSlope(p, vec2(uTexel.x, 0.0)), aincradSlope(p, vec2(0.0, uTexel.y))));
  float r = clamp(vz * 0.079, 0.21, 1.96);
  float occ = 0.0;
  float initial = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00583)))) * 3.0;
  vec2 dir = vec2(cos(initial), sin(initial));
  float fTaps = float(taps);
  for (int i = 0; i < 16; i++) {
    if (i >= taps) break;
    float s = (float(i) + 1.0) / fTaps;
    vec2 xy = uv + dir * (0.057 + s * s * 0.943) * r / (vz * uStretch);
    vec3 d = aincradEyePos(xy) - p;
    float dist = max(0.00001, length(d));
    occ += max(0.0, dot(n, d) / dist - 0.106) * (1.0 - smoothstep(0.0, r, dist));
    dir = mat2(-0.73739, 0.67549, -0.67549, -0.73739) * dir;
  }
  return 1.0 - min(maxOcc, occ * 0.154) * (1.0 - smoothstep(41.0, maxDist, vz));
}`,

  // 改寫自 Jimenez, "Next Generation Post Processing in Call of Duty: Advanced Warfare"（SIGGRAPH 2014）的 13-tap 降取樣與 tent 升取樣
  bloomDown13: `precision highp float;
varying vec2 vUv;
uniform sampler2D uSrcTex;
uniform vec2 uTexel;
uniform float uBloomLo, uBloomHi, uBloomClamp;
vec3 tdBloomTap(vec2 uv) {
  vec3 c = texture2D(uSrcTex, uv).rgb;
#ifdef THRESHOLD
  c = min(c, vec3(uBloomClamp));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= smoothstep(uBloomLo, uBloomHi, l);
#endif
  return c;
}
void main() {
  vec3 a = tdBloomTap(vUv + uTexel * vec2(-2.0,  2.0));
  vec3 b = tdBloomTap(vUv + uTexel * vec2( 0.0,  2.0));
  vec3 c = tdBloomTap(vUv + uTexel * vec2( 2.0,  2.0));
  vec3 d = tdBloomTap(vUv + uTexel * vec2(-1.0,  1.0));
  vec3 e = tdBloomTap(vUv + uTexel * vec2( 1.0,  1.0));
  vec3 f = tdBloomTap(vUv + uTexel * vec2(-2.0,  0.0));
  vec3 g = tdBloomTap(vUv);
  vec3 h = tdBloomTap(vUv + uTexel * vec2( 2.0,  0.0));
  vec3 i = tdBloomTap(vUv + uTexel * vec2(-1.0, -1.0));
  vec3 j = tdBloomTap(vUv + uTexel * vec2( 1.0, -1.0));
  vec3 k = tdBloomTap(vUv + uTexel * vec2(-2.0, -2.0));
  vec3 l = tdBloomTap(vUv + uTexel * vec2( 0.0, -2.0));
  vec3 m = tdBloomTap(vUv + uTexel * vec2( 2.0, -2.0));

  vec3 g0 = (d + e + i + j) * 0.25;
  vec3 g1 = (a + b + f + g) * 0.25;
  vec3 g2 = (b + c + g + h) * 0.25;
  vec3 g3 = (f + g + k + l) * 0.25;
  vec3 g4 = (g + h + l + m) * 0.25;

#ifdef KARIS
  const vec3 L = vec3(0.2126, 0.7152, 0.0722);
  float w0 = 0.500 / (1.0 + dot(g0, L));
  float w1 = 0.125 / (1.0 + dot(g1, L));
  float w2 = 0.125 / (1.0 + dot(g2, L));
  float w3 = 0.125 / (1.0 + dot(g3, L));
  float w4 = 0.125 / (1.0 + dot(g4, L));
  vec3 outCol = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / max(w0 + w1 + w2 + w3 + w4, 1e-5);
#else
  vec3 outCol = g0 * 0.500 + (g1 + g2 + g3 + g4) * 0.125;
#endif
  gl_FragColor = vec4(outCol, 1.0);
}`,

  bloomUpTent: `precision highp float;
varying vec2 vUv;
uniform sampler2D uSrcTex;
uniform sampler2D uBaseTex;
uniform vec2 uTexel;
uniform float uSrcWeight, uBaseWeight;
void main() {
  vec2 d = uTexel;
  vec3 t = (
    texture2D(uSrcTex, vUv + vec2(-d.x,  d.y)).rgb * 1.0 +
    texture2D(uSrcTex, vUv + vec2( 0.0,  d.y)).rgb * 2.0 +
    texture2D(uSrcTex, vUv + vec2( d.x,  d.y)).rgb * 1.0 +
    texture2D(uSrcTex, vUv + vec2(-d.x,  0.0)).rgb * 2.0 +
    texture2D(uSrcTex, vUv                    ).rgb * 4.0 +
    texture2D(uSrcTex, vUv + vec2( d.x,  0.0)).rgb * 2.0 +
    texture2D(uSrcTex, vUv + vec2(-d.x, -d.y)).rgb * 1.0 +
    texture2D(uSrcTex, vUv + vec2( 0.0, -d.y)).rgb * 2.0 +
    texture2D(uSrcTex, vUv + vec2( d.x, -d.y)).rgb * 1.0
  ) * (1.0 / 16.0);
  vec3 b = texture2D(uBaseTex, vUv).rgb;
  gl_FragColor = vec4(t * uSrcWeight + b * uBaseWeight, 1.0);
}`,

  grade: `vec3 aincradGrade(vec3 srgb, vec2 uv) {
  vec3 g = mix(srgb, srgb * srgb * (3.0 - 2.0 * srgb), uSCurve);
  float lg = dot(g, vec3(0.2126, 0.7152, 0.0722));
  g = mix(vec3(lg), g, mix(uSat, 1.0, uWarning));
  g += vec3(0.004, 0.006, 0.012) * (1.0 - g) * (1.0 - 0.5 * uDusk) * (1.0 - uWarning);
  g *= mix(vec3(1.0), vec3(1.020, 1.0, 0.965), smoothstep(0.55, 0.95, dot(g, vec3(0.333))));
  g = mix(g, g * vec3(1.06, 0.92, 0.90), uWarning);
  vec2 rr = uv - 0.5;
  float vig = mix(uVignette, 0.44, uWarning);
  g *= (1.03 - vig * dot(rr, rr));
  return g;
}`,
};

export function createAincradMoodUniforms() {
  return {
    uDusk: { value: 0.0 },
    uDawn: { value: 0.0 },
    uWarning: { value: 0.0 },
    uSCurve: { value: 0.18 },
    uSat: { value: 0.78 },
    uVignette: { value: 0.30 },
  };
}

export function setMoodWeights(u, { dusk = 0, dawn = 0, warning = 0 } = {}) {
  if (u.uDusk) u.uDusk.value = dusk;
  if (u.uDawn) u.uDawn.value = dawn;
  if (u.uWarning) u.uWarning.value = warning;
}
