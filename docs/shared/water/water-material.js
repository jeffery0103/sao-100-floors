// One-draw water surface material. three.js is passed in (T), never imported, so the floor's copy is used.
// Needs a `depth` float attribute (fillDepth in water-core.js): metres below the surface, negative on dry ground. Without it, every vertex reads 0 (shore foam everywhere).
import { resolveWater, createWaterClock } from './water-core.js';

const VERT = /* glsl */`
attribute float depth;
uniform float uTime, uWaveHeight, uWaveScale;
varying float vDepth;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main(){
  vDepth = depth;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec2 q = w.xz / uWaveScale;
  // swell fades out toward the shore so the edge stays on the bank
  w.y += uWaveHeight * clamp(depth, 0.0, 1.0) * (0.67*sin(0.65*(q.x+q.y) - 1.85*uTime) + 0.33*sin(-0.38*q.x + 1.64*q.y - 2.35*uTime));
  vWorld = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
uniform float uTime, uWaveScale, uRipple, uFresnel, uGlint, uDepthFull, uFoamDepth, uNight;
uniform vec3 uDeep, uShallow, uFoam, uSky, uSun;
uniform vec2 uAlpha;
varying float vDepth;
varying vec3 vWorld;
#include <fog_pars_fragment>
float hashW(vec2 c){ vec3 q = fract(vec3(c.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
float noiseW(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f);
  return mix(mix(hashW(i), hashW(i+vec2(1,0)), u.x), mix(hashW(i+vec2(0,1)), hashW(i+1.), u.x), u.y); }
void main(){
  vec2 p = vWorld.xz / uWaveScale;
  float t = uTime;
  vec2 g = vec2(sin(p.x*0.35 + t*1.1) + 0.7*sin(p.y*0.52 - t*0.8), cos(p.y*0.31 + t*0.9) + 0.7*cos(p.x*0.47 + t*1.3));
  #if !PHONE_DETAIL
  // fine layer, faded by screen footprint so it does not shimmer far away
  float foot = max(length(dFdx(p)), length(dFdy(p)));
  g += (0.35*vec2(sin((p.x+p.y)*0.9 + t*1.9), cos((p.x-p.y)*0.8 - t*1.6))) * (1.0 - smoothstep(0.08, 0.6, foot));
  #endif
  vec3 n = normalize(vec3(g.x*uRipple, 1.0, g.y*uRipple));
  vec3 v = normalize(cameraPosition - vWorld);
  float dep = max(vDepth, 0.0);
  float k = smoothstep(0.0, uDepthFull, dep);
  vec3 c = mix(uShallow, uDeep, k);
  float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  c = mix(c, uSky * mix(1.0, 0.15, uNight), 0.04 + fr * uFresnel);
  c += pow(max(dot(reflect(-uSun, n), v), 0.0), uGlint) * mix(vec3(1.0,0.93,0.78), vec3(0.5,0.7,0.95), uNight);
  float scum = noiseW(p*1.9 + vec2(t*0.16, 0.0));
  float foam = (1.0 - smoothstep(0.0, uFoamDepth, dep + 0.25*uFoamDepth*(scum - 0.5))) * mix(0.6, 1.0, scum);
  c = mix(c, uFoam * mix(1.0, 0.25, uNight), foam);
  gl_FragColor = vec4(c, mix(uAlpha.x, uAlpha.y, k) * smoothstep(-0.05, 0.02, vDepth));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// options: preset name or object, overrides, scene (fog colour is read from scene.fog by three).
// Returns { material, uniforms, config, update(dt, {sun, night, sky, paused}) }. update allocates nothing.
export function createWaterMaterial(T, { preset = 'harbor', phone = undefined, ...overrides } = {}) {
  const cfg = resolveWater(preset, phone === undefined ? overrides : { ...overrides, phone });
  const col = c => new T.Color(c[0], c[1], c[2]);
  const uniforms = T.UniformsUtils.merge([T.UniformsLib.fog, {
    uTime: { value: 0 }, uNight: { value: 0 },
    uWaveScale: { value: cfg.waveScale }, uWaveHeight: { value: cfg.waveHeight }, uRipple: { value: cfg.ripple },
    uFresnel: { value: cfg.fresnel }, uGlint: { value: cfg.glint }, uDepthFull: { value: cfg.depthFull }, uFoamDepth: { value: cfg.foamDepth },
    uDeep: { value: col(cfg.deep) }, uShallow: { value: col(cfg.shallow) }, uFoam: { value: col(cfg.foam) }, uSky: { value: col(cfg.sky) },
    uSun: { value: new T.Vector3(-0.45, 0.75, -0.3).normalize() }, uAlpha: { value: new T.Vector2(cfg.alpha[0], cfg.alpha[1]) },
  }]);
  const material = new T.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    defines: { PHONE_DETAIL: cfg.phone ? 1 : 0 }, transparent: true, depthWrite: false, fog: true,
  });
  material.name = 'shared-water';
  const clock = createWaterClock({ speed: cfg.waveSpeed });
  return {
    material, uniforms, config: cfg, clock,
    // sun: THREE.Vector3 direction toward the sun (copied). night: 0..1. sky: THREE.Color (copied).
    update(dt, { sun, night, sky, paused = false } = {}) {
      uniforms.uTime.value = clock.step(dt, paused);
      if (sun) uniforms.uSun.value.copy(sun).normalize();
      if (night !== undefined) uniforms.uNight.value = night;
      if (sky) uniforms.uSky.value.copy(sky);
    },
    dispose() { material.dispose(); },
  };
}
