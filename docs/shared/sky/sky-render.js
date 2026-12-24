/**
 * SAO 100 Floors — Aincrad Shared Sky · Render module（全塔共用天空：渲染）
 *
 * three.js WebGLRenderer (WebGL2), plain GLSL ShaderMaterials — works with or without
 * docs/demos/floor-001/aincrad-lighting.js (that pipeline renders linear HDR then grades).
 *
 *   await loadStarData();                                                // once (real catalogue)
 *   const sky = new AincradSky({ renderer, scene, camera, preset });     // preset = JSON object
 *   const clock = new AincradClock();                                    // real time, JST
 *   // every frame:  sky.update(clock.tick(dt), dt);  sky.applyLighting({ sun, hemi, fog });
 *
 * One sky for the whole tower (RFC #305): the dome and the open sky past the rim show the
 * SAME sun, moon and stars. A floor's preset only adds its own tone, weather and special
 * phenomena inside its projection areas, and those fade out toward the open sky
 * (dome.edgeFeatherM, and dome.edgeFadeDeg when dome and rim show the same moment).
 *
 * What the sky module does NOT draw: the physical underside of the floor above, other
 * floors, the rim. A floor declares where its overhead is projection and where it is
 * blocked by structure (dome.areas); the floor draws that structure itself.
 * createBlockedProxy() gives a plain placeholder for prototypes.
 *
 * Image-based light (v0.3, the way #301 lights Floor 15 with an HDRI): the live sky is
 * captured into a small cube map now and then, prefiltered with PMREM, and installed as
 * scene.environment by applyLighting({ scene }), so floors get the real sky's light.
 *
 * No magic: the dome is the system's projection; aurora and a blood moon are things the
 * projection shows. Past the rim is the real sky. Eclipses are real ones (NASA's tables).
 */

import * as THREE from 'three';
import {
  getStarCatalog, resolvePreset, skyState, skyRadiance, sunTransmittance, validatePreset,
  loadStarCatalog, skyTransformFor, raDecToVec, mul3, meteorsBetween, celestialMatrix,
  loadEclipseTable, loadFloorHeights, eclipseCircumstances, floorStack, obliquityDeg, fogFade,
  windAt, windDisplacementM, floorWindLayer, WIND_LAYERS, POLE_STAR, CLOUD_LAYER, cloudVisibilityM,
  GALACTIC_POLE, GALACTIC_CENTER, refractionScale, fogDensityAt, fogVisibilityM, FOG_DENSITY_MAX,
  planetsState, PLANETS, PLANET_FACTS, bvToKelvin, kelvinToLinearRGB, apparentBody, hasStarCatalog, hasFloorHeights, isSleighDay, isFireworksTime
} from './sky-core.js';

const D2R = Math.PI / 180;
const MAX_AREAS = 8;
const MAX_METEORS = 24;
// The player's "reduce motion" wishes the sky can see by itself (reduceFlicker 'auto'): the system
// setting, and the shared menu's 減少動態效果 (docs/shared/aincrad-ui: floors put class `still` on
// <body> while it is on, see that README).
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
function prefersStillSky() {
  const sys = typeof matchMedia === 'function' && matchMedia(REDUCED_MOTION).matches;
  const menu = typeof document !== 'undefined' && !!document.body?.classList.contains('still');
  return !!(sys || menu);
}
const ENV_LAYER = 29;   // only the environment's sky mesh is on it: the capture sees only the sky
const TAU_JS = Math.PI * 2;
const _lowSize = new THREE.Vector2();
const LIGHT_JUMP_MS = 5 * 60000;   // a tower-clock jump bigger than this recomputes the floor lighting at once

export const SKY_QUALITY = {
  // steps/lightSteps run only in the small sky-view LUT, so they are cheap on every tier
  // envSize/envEvery: the sky's image-based light (cube face px, refresh seconds); 0 = off
  // twinkle: star scintillation, 2 = full (4 noise bands, colour), 1 = simple (2 bands, white), 0 = off
  // optics: thin-cloud optics, 2 = halo + sun/moon dogs + corona over a droplet spread, 1 = halo + simple corona, 0 = off
  // nightGlow: 2 = airglow (van Rhijn) + zodiacal light + gegenschein, 1 = airglow only, 0 = v0.2 night base
  // aurora: 2 = full (3 noises a slice, ray shimmer), 1 = cheap (2 noises, no shimmer), 0 = none
  //   (AURORA_STEPS slices, jittered per pixel so they do not band)
  // clouds: 2 = sculpted clouds with fine edges, on the projection and on the main layer's base, 1 = coarse edges
  //   and only on the projection (about the price of 0), 0 = the soft clouds of v0.3 (what preset clouds.style
  //   'soft' draws on every tier)
  // skyScale: the sky (gradient, clouds, aurora, sun and moon) is drawn at this fraction of the screen's
  //   width and height into a small render target and scaled up (1 = full resolution, the default).
  //   Stars, planets, meteors and rain stay sharp. The sky shader runs per pixel, so on slow phone GPUs
  //   (fill rate) this is the step that counts: 0.5 draws a quarter of the pixels.
  high: { steps: 20, lightSteps: 8, lut: [256, 128], octaves: 5, clouds: 2, auroraSteps: 24, starMag: 99, weather: 9000, pixelRatioCap: 2, post: true, envSize: 128, envEvery: 1, twinkle: 2, optics: 2, nightGlow: 2 },
  medium: { steps: 16, lightSteps: 6, lut: [256, 128], octaves: 4, clouds: 2, auroraSteps: 16, starMag: 99, weather: 5000, pixelRatioCap: 1.5, post: true, envSize: 64, envEvery: 2, twinkle: 2, optics: 2, nightGlow: 2 },
  low: { steps: 12, lightSteps: 5, lut: [192, 96], octaves: 3, clouds: 1, auroraSteps: 10, starMag: 5.8, weather: 2500, pixelRatioCap: 1, post: false, envSize: 32, envEvery: 4, twinkle: 1, optics: 1, nightGlow: 2 },
  mobile: { steps: 10, lightSteps: 4, lut: [128, 64], octaves: 3, clouds: 1, auroraSteps: 8, starMag: 5.0, weather: 1200, pixelRatioCap: 1, post: false, envSize: 0, envEvery: 0, twinkle: 1, optics: 1, nightGlow: 1 },
  // the lowest step, for low-end phones (fill rate): mobile with the sky at half resolution and a
  // cheap aurora (a floor whose aurora is not the point can set SKY_QUALITY.minimal.aurora = 0)
  minimal: { steps: 10, lightSteps: 4, lut: [128, 64], octaves: 3, clouds: 1, auroraSteps: 5, aurora: 1, starMag: 5.0, weather: 1200, pixelRatioCap: 1, post: false, envSize: 0, envEvery: 0, twinkle: 1, optics: 1, nightGlow: 1, skyScale: 0.5 }
};

/** Tiers from the most to the least expensive (setAutoQuality steps along this list). */
export const SKY_QUALITY_ORDER = Object.freeze(['high', 'medium', 'low', 'mobile', 'minimal']);

// GPUs of low-end phones, where the sky starts at 'minimal' (fill rate). Measured on a Mali-G52
// (1280×720): 'mobile' 70–80 ms a frame (aurora 184), 'minimal' 30–35 ms (aurora 56).
// Mali-4xx/T/G31/G51/G52, Adreno 3xx/4xx/50x/610/612/613, PowerVR SGX/GE8xxx. A phone that is
// slow anyway is caught by setAutoQuality.
const WEAK_PHONE_GPU = /Mali-(4\d\d|T\d+|G31|G51|G52)\b|Adreno \(TM\) (3\d\d|4\d\d|50\d|61[023])\b|PowerVR (SGX|Rogue GE8)/i;

/**
 * What detectQuality() goes by: { tier, reason, mobile, gpu, memoryGB }. reason: 'weak-gpu' or
 * 'low-memory' (phones started at 'minimal': a low-end GPU, or navigator.deviceMemory 2 GB or less),
 * 'mobile', 'integrated-gpu' ('medium'), 'default' ('high'). gpu is '' when the browser hides it,
 * memoryGB null where the browser does not tell (Safari, Firefox).
 */
export function deviceProfile(renderer) {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const ua = nav.userAgent || '';
  const mobile = /Android|iPhone|iPad|Mobile/i.test(ua) || (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  let gpu = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  } catch { /* privacy-restricted browsers */ }
  const memoryGB = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const pick = (tier, reason) => ({ tier, reason, mobile, gpu, memoryGB });
  if (mobile) {
    if (WEAK_PHONE_GPU.test(gpu)) return pick('minimal', 'weak-gpu');
    if (memoryGB != null && memoryGB <= 2) return pick('minimal', 'low-memory');
    return pick('mobile', 'mobile');
  }
  if (/Intel|UHD|Iris|Mali|Adreno|PowerVR|Apple GPU|SwiftShader|llvmpipe/i.test(gpu)) return pick('medium', 'integrated-gpu');
  return pick('high', 'default');
}

/** Pick a quality tier from the device (deviceProfile(renderer).tier). Floors may override. */
export function detectQuality(renderer) {
  return deviceProfile(renderer).tier;
}

// ─── Loading (v0.3): which shared data is on its way, and how long it took ───
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
// the next animation frame (or 100 ms, for a hidden page that draws none)
const nextFrame = () => new Promise((res) => {
  const t = setTimeout(res, 100);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { clearTimeout(t); res(); });
});
const DATA_LOAD = { stars: null, eclipses: null, heights: null };   // { promise, ms (null while loading) }
// the skies not yet disposed (weakly held: a sky dropped without dispose() is not kept alive), so
// shared data that arrives later, even from a retry after a failure, reaches every one of them
const LIVE_SKIES = new Set();
function eachLiveSky(fn) {
  for (const ref of LIVE_SKIES) {
    const sky = typeof ref.deref === 'function' ? ref.deref() : ref;
    if (!sky || sky._disposed) LIVE_SKIES.delete(ref);
    else try { fn(sky); } catch (e) { console.error('[sky]', e); }   // one sky's error does not stop the others
  }
}
/**
 * Once per page. A load that fails, or ends with `failed(result)` true (the star catalogue resolves
 * null and keeps the procedural stand-in), is forgotten, so the next call (perhaps with another URL)
 * tries again; calls made while it is on its way share it. A load that succeeds is kept and handed
 * to every live sky.
 */
function trackLoad(key, start, failed = () => false) {
  if (DATA_LOAD[key]) return DATA_LOAD[key].promise;
  const t0 = now(), rec = { promise: null, ms: null };
  const forget = () => { if (DATA_LOAD[key] === rec) DATA_LOAD[key] = null; };
  rec.promise = Promise.resolve().then(start).finally(() => { rec.ms = now() - t0; });
  rec.promise.then((v) => { if (failed(v)) forget(); else eachLiveSky((sky) => sky._sharedDataArrived(key)); }, forget);
  DATA_LOAD[key] = rec;
  return rec.promise;
}
const dataLoading = (key) => !!DATA_LOAD[key] && DATA_LOAD[key].ms == null;

/**
 * Load the real star catalogue that ships with the module (once per page). A sky created while it
 * is still on its way shows no stars and fades them in when it arrives (see AincradSky.precompile).
 */
export function loadStarData(url = new URL('./data/bsc5.bin', import.meta.url).href) {
  return trackLoad('stars', () => loadStarCatalog(url), (raw) => !raw);
}

/** Load NASA's eclipse table that ships with the module (call once; without it there are no eclipses). */
export function loadEclipseData(url = new URL('./data/eclipses.json', import.meta.url).href) {
  return trackLoad('eclipses', () => loadEclipseTable(url));
}
/** Load every floor's dome height for the floor stack (call once; else a fallback height is used). */
export function loadFloorHeightData(url = new URL('./data/dome-heights.json', import.meta.url).href) {
  return trackLoad('heights', () => loadFloorHeights(url));
}
/**
 * All shared data at once: star catalogue, eclipse table, floor heights. It need not be awaited
 * before creating the sky: start it, create the sky, and the sky picks the data up as it arrives.
 */
export function loadSkyData() {
  return Promise.all([loadStarData(), loadEclipseData(), loadFloorHeightData()]);
}

/** Fetch a preset JSON; warns (never throws) on schema problems so a floor still loads. */
export async function loadPreset(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`sky preset ${url}: HTTP ${res.status}`);
  const json = await res.json();
  const errs = validatePreset(json);
  if (errs.length) console.warn(`[sky] ${url}:`, errs.join('; '));
  return json;
}

// ─── GLSL ─────────────────────────────────────────────────────────────────────
// atmospheric refraction, the same formulas as sky-core.js (refractionDeg / unrefractionDeg)
const REFRACT_GLSL = /* glsl */ `
uniform float uRefrK;   // (P / 1010 hPa)·(283 K / T) at the atmosphere altitude; 0 = no refraction
// d turned toward the zenith by e radians (|e| < 0.012). Built without trig so that |d| stays 1 to
// float precision: the disc tests take acos(dot) of nearly parallel vectors, where an error of 1e-5
// in length would already change a disc's size several times over (seen on SwiftShader).
vec3 tiltUp(vec3 d, float e) {
  float l = length(d.xz);
  vec3 t = vec3(-d.x * d.y / l, l, -d.z * d.y / l);   // unit, ⟂ d, toward the zenith
  float e2 = e * e;
  return d * (1.0 - 0.5 * e2) + t * (e * (1.0 - e2 / 6.0));
}
// true → apparent (Sæmundsson): stars and constellation lines
vec3 refrLift(vec3 d) {
  if (uRefrK <= 0.0 || d.y > 0.995) return d;
  float c = max(degrees(asin(clamp(d.y, -1.0, 1.0))), -1.0);
  return tiltUp(d, max(0.0, 1.02 / tan(radians(c + 10.3 / (c + 5.11)))) * 2.908882e-4 * uRefrK);   // arcmin → rad
}
// apparent → true (Bennett): a view ray to where it points among the true places
vec3 refrDrop(vec3 d) {
  if (uRefrK <= 0.0 || d.y > 0.995) return d;
  float c = max(degrees(asin(clamp(d.y, -1.0, 1.0))), -1.0);
  return tiltUp(d, -max(0.0, 1.0 / tan(radians(c + 7.31 / (c + 4.4)))) * 2.908882e-4 * uRefrK);
}
`;
// the floor's own fog, when it is a layer fog.heightM deep (v0.3): what of the sky, stars and meteors
// still shows through it, for a FogExp2 density over the slant path through the layer
const FLOORFOG_GLSL = /* glsl */ `
uniform float uFFogK;      // floor fog density; 0 = the floor fog does not reach the sky (no fog.heightM)
uniform float uFFogAbove;  // metres of the fog layer above the eye
uniform vec3 uFFogCol;     // the floor fog's colour (lighting.fogColor)
float floorFogT(vec3 d) {
  if (uFFogK <= 0.0) return 1.0;
  float x = uFFogK * (d.y > 1e-3 ? uFFogAbove / d.y : 1e5);
  return exp(-x * x);
}
`;
const COMMON_GLSL = /* glsl */ `
#define PI 3.14159265359
// always 0: loop bounds a compiler cannot see. D3D's compiler (fxc, under ANGLE: Chrome and Edge on
// Windows) unrolls every loop it can count and inlines every call, which made the sky shader take
// 30 s to compile on Intel UHD Graphics the first time; with these it keeps the loops.
uniform int uZeroI;
#define KEEP_LOOP(n) ((n) + uZeroI)
${REFRACT_GLSL}
${FLOORFOG_GLSL}
uniform vec3 uCam;
uniform float uTime;
// the one sky (real) and this floor's projection of it (dome; same unless the hour is locked)
uniform vec3 uSunDome, uMoonDome, uSunReal, uMoonReal;
uniform float uMoonIllumDome, uMoonIllumReal;
uniform mat3 uCelDome, uCelReal;
uniform vec3 uSunLightDome, uSunLightReal;   // sunlight after the atmosphere (0..1)
uniform vec3 uAmbDome, uAmbReal;             // sky ambient (zenith radiance)
uniform float uNightDome, uNightReal;        // 0 day … 1 full night
uniform float uStarFadeDome, uStarFadeReal;
// sun and moon discs (real angular radii, rad) and eclipses (NASA tables, see sky-core.js)
uniform float uSunRadDome, uSunRadReal, uMoonRadDome, uMoonRadReal;
uniform float uSunVisDome, uSunVisReal;         // light the moon leaves of the sun, as shown (1 = no eclipse)
uniform float uOccDome, uOccReal;               // 1 = a solar eclipse is on: the moon's disc hides the sun's
uniform vec4 uShadowDome, uShadowReal;          // apparent centre of Earth's shadow; w = 1 during a lunar eclipse
uniform vec2 uShadowRDome, uShadowRReal;        // umbra, penumbra radius (rad, apparent)
uniform float uMoonBrightDome, uMoonBrightReal; // disc-average brightness of the (eclipsed) moon
uniform float uEnvPass;                         // 1 while the environment map is captured
uniform vec3 uEnvGround;
// viewer comfort and night vision (player settings, not presets)
uniform float uCalm;                            // 1 = reduce flicker: slower aurora shimmer, still dither
uniform float uScotopic;                        // 0 day … 1 fully dark-adapted (Purkinje shift; 0 when off)
uniform vec3 uEclPoleDome, uEclPoleReal;        // ecliptic north pole (world), for the zodiacal light
// where the floor's projection is (areas on the plane y = uDomeH)
uniform float uDomeH, uFeather, uAreaCount;
uniform float uFadeK;                // dome.edgeFadeDeg in radians while the dome shows the rim's moment, else 0
uniform vec4 uAreaA[${MAX_AREAS}];   // kind (1 disk, 2 ring, 3 rect), cx, cz, target (1 projection, 0 blocked)
uniform vec4 uAreaB[${MAX_AREAS}];   // disk: r · ring: rin, rout · rect: half w, half d, rotation; w: widest inner fade (m)
// shared edge view
uniform float uDeckY, uSeaY, uAlt;                // main cloud layer TOP, low clouds under Floor 1, atmosphere altitude
uniform float uLayerBaseY, uLayerTau;            // main cloud layer BASE (rel. to the floor), mean column optical depth
uniform float uCloudSigma;                       // extinction (1/m) at the camera when inside the layer (0 outside)
uniform float uStarExt;                          // star extinction scale (thinner, cleaner air above the layer)
// floor overrides (projection only)
uniform float uExposure, uGradMix, uHaze, uSeams;
uniform vec3 uTint, uGradZen, uGradHor, uFogDome, uFogReal;
uniform float uCloudCov, uCloudDen, uCloudAlt;
// wind: per-layer, per-octave noise offsets (CPU, from the tower clock; wrapped by the noise period)
// layers: 0 floor clouds (/1900 m), 1 deck seen from below (/6000, ×(1, 0.35)), 2 deck from above
// (/2600), 3 cloud sea (/9000), 4 cloud sea large scale (×0.23), 5 and 6 the finer edges of 0 and 1
uniform vec2 uOct[35];
uniform vec3 uCloudColor;
uniform float uStarBright, uMilky;
uniform vec3 uSunTint, uMoonTint;
uniform float uSunScale, uSunInt, uMoonScale, uMoonGlow;
uniform float uAurora, uAuroraSpeed;
uniform vec3 uAuroraA, uAuroraB;
// tower-equatorial galactic frame (turned with the star field)
uniform vec3 uGalPole, uGalE1, uGalE2;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < KEEP_LOOP(SKY_OCTAVES); i++) { s += a * vnoise(p); p = r * p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
// periodic value noise (period NOISE_PERIOD cells) for the moving cloud layers: a wind offset of
// any size reduces exactly modulo the period, octave by octave, so there is no float drift in years
#define NOISE_PERIOD 289.0
float vnoiseP(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, NOISE_PERIOD), b = mod(i + 1.0, NOISE_PERIOD);
  return mix(mix(hash12(a), hash12(vec2(b.x, a.y)), u.x), mix(hash12(vec2(a.x, b.y)), hash12(b), u.x), u.y);
}
float fbmL(vec2 p, int L) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < KEEP_LOOP(SKY_OCTAVES); i++) { s += a * vnoiseP(p + uOct[L * 5 + i]); p = r * p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
float fbm3L(vec2 p, int L) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < KEEP_LOOP(3); i++) { s += a * vnoiseP(p + uOct[L * 5 + i]); p = r * p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
float fbm3(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < KEEP_LOOP(3); i++) { s += a * vnoise(p); p = r * p * 2.03 + 17.1; a *= 0.5; }
  return s;
}

// signed distance (m, negative inside) from a point on the dome plane to area i
float areaSd(int i, vec2 q) {
  vec4 a = uAreaA[i], b = uAreaB[i];
  vec2 d = q - a.yz;
  if (a.x < 1.5) return length(d) - b.x;
  if (a.x < 2.5) { float r = length(d); return max(b.x - r, r - b.y); }
  float c = cos(b.z), s = sin(b.z);
  vec2 l = abs(vec2(c * d.x + s * d.y, -s * d.x + c * d.y)) - b.xy;
  return length(max(l, 0.0)) + min(max(l.x, l.y), 0.0);
}
// how much of the floor's projection a view ray sees: 0 = open sky, 1 = projection
float domeWeight(vec3 ro, vec3 rd, out vec2 q) {
  q = vec2(0.0);
  if (uAreaCount < 0.5 || rd.y <= 1e-4 || ro.y >= uDomeH) return 0.0;
  float h = uDomeH - ro.y;
  q = ro.xz + rd.xz * (h / rd.y);
  // inside a projection area the dome also fades in over the angle uFadeK as seen from here (a low
  // dome's edge is near the horizon, where a fixed width in metres is a thin line on screen): moving
  // dd metres toward the viewer on the plane turns the view by about dd·h/L²
  vec2 dq = q - ro.xz;
  float fadeM = uFadeK * (dot(dq, dq) + h * h) / h;
  float w = 0.0;
  for (int i = 0; i < KEEP_LOOP(${MAX_AREAS}); i++) {
    if (float(i) >= uAreaCount) break;
    float inner = uAreaA[i].w > 0.5 ? min(fadeM, uAreaB[i].w) : 0.0;
    float cov = 1.0 - smoothstep(-0.5 * uFeather - inner, 0.5 * uFeather, areaSd(i, q));
    w = mix(w, uAreaA[i].w, cov);
  }
  return w;
}

#if SKY_CLOUDS > 0
// Sculpted clouds, after the sky of Floor 43 (docs/demos/floor-043/sky.js, @waterdolphinkiller, MIT; see
// CREDITS.md): a coarse noise says where the clouds are, a finer one bent by it tears their edges, and how the
// coarse one rises toward the light tells the lit side from the shaded one. Floor 43 looks at the coarse noise a
// second time for that; here its slope comes with the first look (same corners, no further noise).
#if SKY_CLOUDS >= 2
#define CLOUD_EDGE_OCTAVES 5
#else
#define CLOUD_EDGE_OCTAVES 2
#endif
// fbm3L, and how much it rises over the small step h
float fbm3Rise(vec2 p, vec2 h, int L, out float rise) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8) * 2.03;
  rise = 0.0;
  for (int k = 0; k < KEEP_LOOP(3); k++) {
    vec2 x = p + uOct[L * 5 + k], i = floor(x), f = x - i, u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
    vec2 m = mod(i, NOISE_PERIOD), n = mod(i + 1.0, NOISE_PERIOD);
    float A = hash12(m), B = hash12(vec2(n.x, m.y)) - A, C = hash12(vec2(m.x, n.y)) - A, D = hash12(n) - A - B - C;
    s += a * (A + B * u.x + C * u.y + D * u.x * u.y);
    rise += a * dot(du * vec2(B + D * u.y, C + D * u.x), h);
    p = r * p + 17.1; h = r * h; a *= 0.5;
  }
  return s;
}
// the edge noise, layer L of uOct, zero mean. px: how many cells of the first octave a pixel covers; an octave
// finer than the pixels fades out (far away and near the horizon), so the clouds do not break into grain
float cloudEdge(vec2 p, int L, float px) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < KEEP_LOOP(CLOUD_EDGE_OCTAVES); i++) {
    s += a * (vnoiseP(p + uOct[L * 5 + i]) - 0.5) * (1.0 - smoothstep(0.3, 0.9, px));
    p = r * p * 2.03 + 17.1; a *= 0.5; px *= 2.03;
  }
  return s;
}
uniform float uPixelRad;                   // one pixel of the sky as drawn, in radians
// the projection's clouds in direction rd: x = the field (spread like fbmL's), y = the edge, z = the coarse
// noise's rise over the step h (toward the light)
vec3 domeCloudField(vec3 rd, vec2 h) {
  float t = uCloudAlt / (rd.y + 0.08), rise;   // a little nearer than a flat layer's at the horizon: puffs, not streaks
  vec2 p = (uCam.xz + rd.xz * t) / 1900.0;
  float b = fbm3Rise(p, h, 0, rise);
  float e = cloudEdge(p * 4.3 + b * 2.13, 5, 4.3 / 1900.0 * uPixelRad * t / (rd.y + 0.08));
  return vec3(0.482 + 1.37 * (0.64 * (b - 0.436) + 0.36 * e), e, rise);
}
// how deep into a cloud the field is, 0 at its edge … 1 and more inside (about the cover of the soft clouds)
float domeCloudDepth(float f) { return (f - (0.94 - uCloudCov)) / 0.22; }
float domeCloudAlpha(vec3 rd) {
  if (rd.y < 0.01 || uCloudCov <= 0.001) return 0.0;
  float d = smoothstep(0.0, 1.0, domeCloudDepth(domeCloudField(rd, vec2(0.0)).x)) * uCloudDen;
  return (1.0 - exp(-d * 2.4)) * smoothstep(0.01, 0.1, rd.y);
}
#if SKY_CLOUDS >= 2
// the main cloud layer's base as seen from below it: layerTau with torn edges, still ~35% gaps.
// px: metres a pixel covers there; e, rise: as domeCloudField's y and z
float layerTauBase(vec2 xz, vec2 h, float px, out float n, out float e, out float rise) {
  vec2 p = xz / 6000.0 * vec2(1.0, 0.35);
  float b = fbm3Rise(p, h, 1, rise);
  e = cloudEdge(p * vec2(3.5, 7.0) + b * 2.13, 6, 3.5 / 6000.0 * px);
  n = 0.436 + 1.3 * (0.68 * (b - 0.436) + 0.32 * e);
  return uLayerTau * smoothstep(0.38, 0.58, n) * (0.6 + 0.8 * n);
}
#endif
#else
// cloud cover of the floor's projected cloud layer for a direction — shared with the stars
float domeCloudAlpha(vec3 rd) {
  if (rd.y < 0.01 || uCloudCov <= 0.001) return 0.0;
  vec2 p = (uCam.xz + rd.xz * (uCloudAlt / rd.y)) / 1900.0;
  float d = smoothstep(1.0 - uCloudCov - 0.12, 1.0 - uCloudCov + 0.3, fbm3L(p, 0)) * uCloudDen;
  return (1.0 - exp(-d * 2.4)) * smoothstep(0.01, 0.1, rd.y);
}
#endif
// the main cloud layer (Strata Acts VI–VII): column optical depth at a point, gaps where the noise is low
float layerTau(vec2 xz, out float n) {
  n = fbm3L(xz / 6000.0 * vec2(1.0, 0.35), 1);              // n ≈ N(0.44, 0.14): gaps (n < 0.38) cover ~35%
  return uLayerTau * smoothstep(0.38, 0.58, n) * (0.6 + 0.8 * n);
}
float layerTDiff(float tau) { return 1.0 / (1.0 + 0.1125 * tau); }   // diffuse transmission (two-stream, g ≈ 0.85)
// direct transmittance from the camera along rd through the main layer (stars, meteors, sun)
float layerTransmit(vec3 rd) {
  float T = 1.0, n = 0.0;   // one return: D3D's compiler warns about early ones around a loop
  if (uCam.y < uLayerBaseY) {
#if SKY_CLOUDS >= 2
    float t = (uLayerBaseY - uCam.y) / max(rd.y, 1e-4), e, rise;
    if (rd.y > 0.0) T = exp(-layerTauBase(uCam.xz + rd.xz * t, vec2(0.0), uPixelRad * t / max(rd.y, 0.02), n, e, rise) / max(rd.y, 0.02));
#else
    if (rd.y > 0.0) T = exp(-layerTau(uCam.xz + rd.xz * ((uLayerBaseY - uCam.y) / rd.y), n) / max(rd.y, 0.02));
#endif
  } else if (uCam.y < uDeckY) T = exp(-(rd.y > 0.0005 ? (uDeckY - uCam.y) / rd.y : 1e7) * uCloudSigma);
  return T;
}
`;

// SKY_QUICK = 1 is the quick sky shown while the full one compiles (progressive loading): gradient,
// sun, moon and night base only; no cloud layers, aurora, Milky Way or optics
const SKY_FRAG = /* glsl */ `
varying vec3 vDir;
uniform sampler2D uLutDome, uLutReal;
#if SKY_PASS == 2
uniform sampler2D uLowSky;   // the sky drawn at skyScale (linear, before tone mapping)
uniform vec2 uLowInv;        // 1 / the size of the target being drawn (full resolution)
#endif
uniform float uIntro;   // 0..1 while the full sky takes over from the quick one (the quick sky fades out on top)
#if SKY_QUICK == 1
vec3 gQuickDiscs;       // the quick sky's sun and moon, worked out once in main
#endif

vec3 skyLut(vec3 rd, bool dome) {
  float el = asin(clamp(rd.y, 0.0, 1.0));
  float v = sqrt(el / (0.5 * PI));
  float u = fract(atan(rd.x, -rd.z) / (2.0 * PI));
  vec2 uv = vec2(u, v * (126.0 / 128.0) + 1.0 / 128.0);
  return dome ? texture2D(uLutDome, uv).rgb : texture2D(uLutReal, uv).rgb;
}

vec3 milkyWay(vec3 rd, mat3 cel) {
  vec3 e = transpose(cel) * rd;
  float b = asin(clamp(dot(e, uGalPole), -1.0, 1.0));
  float l = atan(dot(e, uGalE2), dot(e, uGalE1));
  float sig = 0.105 * (1.0 + 0.7 * max(0.0, cos(l)));
  float band = exp(-b * b / (2.0 * sig * sig));
  float bulge = 1.0 + 1.8 * pow(max(0.0, cos(l)), 3.0);
  vec2 uv = vec2(l * 9.0, b * 16.0);
  float tex = 0.35 + 1.1 * fbm3(uv * 2.1) * fbm3(uv * 0.7 + 3.0) * 2.0;
  float dust = smoothstep(0.4, 0.7, fbm3(uv * 1.9 + 7.0)) * exp(-b * b / (2.0 * 0.035 * 0.035));
  vec3 col = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.9, 0.75), clamp(bulge - 1.0, 0.0, 1.0));
  return col * band * bulge * tex * (1.0 - 0.85 * dust) * 0.0075;
}

vec3 aurora(vec3 rd) {
#if AURORA_MODE == 0
  return vec3(0.0);                          // the tier has no aurora (quality.aurora = 0)
#else
  if (uAurora <= 0.0 || rd.y < 0.02) return vec3(0.0);
  vec3 acc = vec3(0.0);
  float tt = uTime * 0.02 * uAuroraSpeed;
  // each pixel starts its slices at its own offset (still in time, like the dither when reducing
  // flicker): unjittered, every slice drew its own copy of a curtain a little further out, and a
  // bright curtain showed as parallel ripples (seen on Floor 94 at 00:30). Interleaved gradient noise
  // (Jimenez 2014) spreads the offsets evenly over neighbouring pixels, a finer grain than white
  // noise; the low-resolution sky (skyScale) keeps white noise, as an ordered pattern scaled up
  // would show as a grid.
#if SKY_PASS == 1
  float jit = hash12(gl_FragCoord.xy + 0.37);
#else
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
#endif
  for (int i = 0; i < KEEP_LOOP(AURORA_STEPS); i++) {
    float fi = (float(i) + jit) / float(AURORA_STEPS);
    float h = 1.0 + fi * 1.6;
    vec2 p = rd.xz / rd.y * h + uCam.xz * 0.0002;
    vec2 w = p * vec2(0.55, 0.9) + vec2(tt, -tt * 0.6);
    float warp = vnoise(w * 0.7) * 3.0;
    float v = vnoise(vec2(p.x * 0.9 + warp, p.y * 0.35 + warp * 0.5 + tt));
    float curtain = pow(1.0 - abs(v * 2.0 - 1.0), 9.0);
#if AURORA_MODE >= 2
    float rays = 0.55 + 0.45 * vnoise(vec2(p.x * 9.0 + warp * 2.0, tt * 30.0 * (1.0 - 0.85 * uCalm)));   // ray shimmer (slowed when reducing flicker)
#else
    float rays = 0.775;                      // the cheap aurora: the shimmer's mean, one noise less a slice
#endif
    acc += mix(uAuroraA, uAuroraB, smoothstep(0.25, 1.0, fi)) * curtain * rays * exp(-fi * 2.2);
  }
  return acc / float(AURORA_STEPS) * uAurora * 0.55 * smoothstep(0.02, 0.2, rd.y);
#endif
}

vec3 sunDisc(vec3 rd, vec3 sd, vec3 light, vec3 tint, float scale, float intensity, float rad, float vis, float occ, vec3 md, float mrad) {
  float r = rad * scale;
  float ang = acos(clamp(dot(rd, sd), -1.0, 1.0));
  float disc = 1.0 - smoothstep(r * 0.92, r * 1.06, ang);
  float limb = sqrt(max(0.0, 1.0 - pow(ang / r, 2.0)));
  // a solar eclipse: the moon's disc hides the sun's (both at their real sizes)
  float hide = occ > 0.5 ? 1.0 - smoothstep(mrad * scale * 0.99, mrad * scale * 1.01, acos(clamp(dot(rd, md), -1.0, 1.0))) : 0.0;
  vec3 c = light * tint * intensity;
  vec3 col = c * disc * (0.55 + 0.45 * limb) * 60.0 * (1.0 - hide) * (1.0 - uEnvPass);
  col += c * vis * (exp(-ang / (r * 2.2)) * 1.2 + exp(-ang / 0.04) * 0.35 + exp(-ang / 0.25) * 0.06);
#if SKY_QUICK != 1   // (the quick sky has no corona: it is on screen a few seconds while the rest compiles)
  // totality: the corona comes out around the black disc
  float tot = occ * (1.0 - smoothstep(0.0005, 0.012, vis));
  if (tot > 0.0 && ang > r * 0.97) {
    vec3 right = normalize(cross(sd, abs(sd.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(right, sd);
    vec3 dv = rd - sd * dot(rd, sd);
    float a = atan(dot(dv, up), dot(dv, right));
    float streak = 0.5 + 0.5 * vnoise(vec2(a * 4.0 + 11.0, 2.3)) + 0.35 * pow(vnoise(vec2(a * 11.0 + 3.0, 7.1)), 3.0);
    float x = max(ang / r, 1.0);
    col += vec3(0.92, 0.95, 1.0) * max(light, vec3(0.25)) * tot * 1.4 * pow(1.0 / x, 3.2 + 1.6 * (1.0 - streak)) * streak * (1.0 - hide) * (1.0 - uEnvPass);
  }
#endif
  return col;
}

// brightness of a point on the moon d (rad) from the centre of Earth's shadow (umbra R.x, penumbra R.y)
float lunarShadow(float d, vec2 R) {
  if (d >= R.y) return 1.0;
  if (d > R.x) {
    float h = 2.0 * (d - R.x) / (R.y - R.x) - 1.0;        // share of the sun still seen from there
    float seen = (acos(-h) + h * sqrt(max(0.0, 1.0 - h * h))) / PI;
    return seen + 0.04 * (1.0 - seen);                       // plus the light Earth's atmosphere bends in
  }
  return 0.04 * (0.2 + 0.8 * (d / R.x) * (d / R.x));   // the umbra: a dim copper disc (UMBRA_BRIGHTNESS in sky-core.js)
}

vec3 moonDisc(vec3 rd, vec3 md, vec3 sd, float illum, float night, vec3 tint, float scale, float glowK, float rad, vec4 shadow, vec2 shR, float bright) {
  float r = rad * scale;
  if (uEnvPass > 0.5 || dot(rd, md) < 0.0) return vec3(0.0);   // (first: half the sky needs nothing below)
  vec3 right = normalize(cross(md, abs(md.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, md);
  vec3 dv = rd - md * dot(rd, md);
  vec2 uv = vec2(dot(dv, right), dot(dv, up)) / r;
  float ang = acos(clamp(dot(rd, md), -1.0, 1.0));
  float halo = exp(-ang / (r * 3.5)) * 0.05 + exp(-ang / 0.12) * 0.012;
  vec3 glow = tint * (0.15 + illum) * halo * glowK * (0.3 + 0.7 * night) * bright;
  float d = length(uv);
  float mask = 1.0 - smoothstep(0.96, 1.04, d);
  if (mask <= 0.0) return glow;
  float z = sqrt(max(0.0, 1.0 - d * d));
  vec3 n = normalize(right * uv.x + up * uv.y - md * z);
  float lit = smoothstep(-0.04, 0.12, dot(n, sd)) * smoothstep(0.0, 0.02, illum);   // a hair-thin crescent near new moon (or in a solar eclipse) is invisible
  vec3 ecl = vec3(1.0);
#if SKY_QUICK == 1
  // the quick sky (a few seconds while the rest compiles): no surface detail, a plain umbra
  float maria = 0.8, crater = 1.0;
  if (shadow.w > 0.5) {
    vec2 so = vec2(dot(shadow.xyz - md, right), dot(shadow.xyz - md, up));
    ecl = mix(vec3(0.04, 0.012, 0.004), vec3(1.0), smoothstep(shR.x, shR.y, length(uv * rad - so)));
  }
#else
  float maria = 0.62 + 0.38 * smoothstep(0.35, 0.65, vnoise(uv * 2.2 + 3.0) * 0.7 + vnoise(uv * 6.0) * 0.3);
  float crater = 1.0 - 0.18 * smoothstep(0.75, 0.95, vnoise(uv * 14.0));
  if (shadow.w > 0.5) {   // a lunar eclipse: Earth's shadow on the disc (geometry from sky-core.js)
    vec2 so = vec2(dot(shadow.xyz - md, right), dot(shadow.xyz - md, up));
    float d = length(uv * rad - so);
    float b = lunarShadow(d, shR);
    vec3 copper = mix(vec3(1.0, 0.30, 0.10), vec3(1.0), smoothstep(shR.x * 0.9, shR.x * 1.08, d));
    copper += vec3(-0.15, 0.10, 0.22) * exp(-pow((d - shR.x * 0.985) / (shR.x * 0.04), 2.0)) * 0.6;   // faint turquoise rim
    ecl = copper * b;
  }
#endif
  // earthshine lights the dark side at night; it fades toward full moon (so it never brightens an eclipse)
  return tint * maria * crater * (lit * 2.4 * ecl * (0.45 + 0.55 * night) + 0.035 * (1.0 - illum) * night) * mask + glow;
}

// ── the natural night sky (v0.3) ──
// Components after Leinert et al. 1998 (A&AS 127, 1, "The 1997 reference of diffuse night sky
// brightness") and Jensen et al. 2001 (SIGGRAPH, "A Physically-Based Night Sky Model"):
//   airglow: emission ~90 km up, brighter toward the horizon by the van Rhijn factor
//            1/sqrt(1 − (R/(R+h))² sin²z), dimmed again by extinction right at the horizon;
//   zodiacal light: sunlight scattered by interplanetary dust, a cone along the ecliptic,
//            brightest near the sun (seen after dusk / before dawn), plus the gegenschein
//            opposite the sun. Brightness in S10 units, shaped after Leinert's tables.
float nightAirmass(float y) { return min(1.0 / (max(y, 0.0) + 0.025), 12.0); }
// V-band extinction per airmass (~0.23 at sea level), less in the thinner air higher up the tower
float nightExtinction(float y) { return exp(-0.23 * exp(-uAlt / 8000.0) * (nightAirmass(y) - 1.0)); }
float vanRhijn(float y) { return 1.0 / sqrt(1.0 - 0.97234 * (1.0 - y * y)); }   // (R/(R+90 km))² = 0.97234
vec3 zodiacal(vec3 rd, vec3 sd, vec3 pole) {
  float sb = dot(rd, pole);
  vec3 rp = rd - pole * sb, sp = sd - pole * dot(sd, pole);
  float lam = degrees(acos(clamp(dot(normalize(rp), normalize(sp)), -1.0, 1.0)));   // elongation along the ecliptic
  float b = asin(clamp(sb, -1.0, 1.0));                                                  // ecliptic latitude
  float f = 140.0 + 4500.0 * pow(30.0 / max(lam, 20.0), 2.2) + 90.0 * exp(-pow((180.0 - lam) / 9.0, 2.0));
  float s10 = f * exp(-abs(b) / radians(9.0 + 0.16 * lam)) + 60.0;
  float dark = 1.0 - smoothstep(-0.31, -0.2, sd.y);                                     // sun below ~−18°
  return vec3(1.0, 0.93, 0.82) * s10 * 9.0e-6 * nightExtinction(rd.y) * dark;
}
vec3 nightBase(vec3 rd, vec3 md, float illum, float night) {
  float y = clamp(rd.y, 0.0, 1.0);
#if SKY_NIGHTGLOW > 0
  // a bluish rest (integrated starlight, light scattered in the troposphere: brighter low down)
  // + airglow (greenish OI 557.7 nm, van Rhijn); the zenith total is v0.2's
  vec3 base = vec3(0.0020, 0.0043, 0.0160) * (1.0 + 1.1 * (1.0 - y))
            + vec3(0.0030, 0.0042, 0.0030) * vanRhijn(y) * nightExtinction(y);
#else
  vec3 base = vec3(0.0050, 0.0085, 0.019) * (1.0 + 1.1 * (1.0 - y));
#endif
  base += vec3(0.010, 0.020, 0.042) * smoothstep(-0.1, 0.3, md.y) * illum * (0.45 + 0.55 * pow(max(dot(rd, md), 0.0), 3.0));
  return base * night;
}

vec4 shadeClouds(float n, float n2, vec3 rd, vec3 sd, vec3 sunL, vec3 amb, float density, float cov) {
  float d = smoothstep(1.0 - cov - 0.12, 1.0 - cov + 0.3, n) * density;
  float a = 1.0 - exp(-d * 2.4);
  float shade = clamp(0.55 + (n - n2) * 3.0, 0.15, 1.0);
  float silver = pow(max(dot(rd, sd), 0.0), 10.0) * 2.5 * (1.0 - a * 0.6);
  return vec4(sunL * (shade * 1.25 + silver) * smoothstep(-0.12, 0.08, sd.y) + amb * (0.75 - 0.25 * d), a);
}
#if SKY_CLOUDS > 0
// which way the light comes from across the cloud layer: the sun's, or by night the moon's
vec2 cloudLightStep(vec3 sd, vec3 md) {
  vec2 h = mix(md.xz, sd.xz, smoothstep(-0.16, -0.08, sd.y));
  return h * 0.115 / max(length(h), 0.35);
}
// a cloud's rim, where it is thin enough for the light behind it to come through (x: domeCloudDepth)
float cloudRim(float x) { return smoothstep(0.0, 0.65, x) * (1.0 - smoothstep(0.65, 1.45, x)); }
#endif
// cloud decks seen from above (the sea under the rim): lit tops, blue shadowed valleys
vec4 shadeTop(float n, float n2, vec3 rd, vec3 sd, vec3 sunL, vec3 amb, float density, float cov) {
  float d = smoothstep(1.0 - cov - 0.12, 1.0 - cov + 0.3, n) * density;
  float a = 1.0 - exp(-d * 2.4);
  float relief = clamp(0.5 + (n - n2) * 4.0, 0.0, 1.0);
  float direct = (0.18 + 1.5 * max(sd.y, 0.0)) * (0.35 + 0.9 * relief) * smoothstep(-0.06, 0.03, sd.y);
  return vec4(sunL * direct * (1.0 + pow(max(dot(rd, sd), 0.0), 6.0) * 1.5) + amb * (1.6 + 0.6 * relief) + vec3(0.004, 0.006, 0.012), a);
}

vec4 hexCell(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 hC = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hC.xy * s, p - (hC.zw + 0.5) * s);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hC.xy) : vec4(h.zw, hC.zw + 0.5);
}
float hexEdgeDist(vec2 h) {
  const vec2 s = vec2(1.0, 1.7320508);
  h = abs(h);
  return 0.5 - max(dot(h, s * 0.5), h.x);
}

// ── optics of thin clouds (v0.3) ──
// 22° halo: sunlight / moonlight refracted through 60° prisms of hexagonal ice crystals in thin
// cirrostratus (here: where the main layer thins out). Minimum deviation 2·asin(n·sin30°) − 60°: 21.54° red (n_ice 1.306) … 22.37° blue
// (n 1.317), so a sharp red inner edge, a bluish diffuse outside, darker sky inside (Greenler 1980,
// "Rainbows, Halos, and Glories"; Tape 1994, "Atmospheric Halos"). Parhelia (sun / moon dogs):
// plate crystals, Bravais' law — skew rays see n' = sqrt(n² − sin²e)/cos e, so the dogs move out
// from 22° as the source climbs and vanish above ~60°.
vec3 iceHalo(vec3 rd, vec3 src) {
  float cs = dot(rd, src);
  if (cs < 0.5) return vec3(0.0);                          // more than 60° away (before the acos)
  float th = degrees(acos(min(cs, 1.0)));
  const vec3 D = vec3(21.54, 21.84, 22.37);
  vec3 h = smoothstep(D - 0.3, D + 0.15, vec3(th)) * exp(-max(vec3(th) - D, 0.0) / 3.0);
#if SKY_OPTICS >= 2
  float e = asin(clamp(src.y, -1.0, 1.0));
  if (abs(e) < 1.06) {
    vec3 n = vec3(1.306, 1.310, 1.317);
    float se = sin(e), ce = cos(e);
    vec3 np = sqrt(n * n - se * se) / ce;
    vec3 Dp = degrees(2.0 * asin(min(np * 0.5, vec3(1.0)))) - 60.0;            // azimuth offset of the dog
    float dAz = atan(rd.x, -rd.z) - atan(src.x, -src.z);
    dAz = degrees(abs(mod(dAz + PI, 2.0 * PI) - PI));
    float dEl = degrees(asin(clamp(rd.y, -1.0, 1.0)) - e);
    vec3 off = vec3(dAz) - Dp;
    vec3 dog = smoothstep(-0.4, 0.1, off) * (exp(-max(off, 0.0) / 1.2) + 0.15 * exp(-max(off, 0.0) / 10.0));
    h += 1.6 * dog * exp(-dEl * dEl / 0.72) * (1.0 - smoothstep(0.75, 1.05, abs(e)));
  }
#endif
  return h;
}
// Corona: diffraction by the water droplets of thin water clouds (the projection's clouds), the
// Airy pattern [2·J1(x)/x]², x = π·d·sinθ/λ, smeared over a spread of droplet sizes: a bluish-white
// aureole with a red-brown rim and fainter rings (Laven 2003, Appl. Opt. 42, 436; Gedzelman & Lock
// 2003, Appl. Opt. 42, "Simulating coronas in color").
float airy(float x) {
  if (x < 1e-3) return 1.0;
  float j1;
  if (x < 4.0) { float y = x * x; j1 = x * (0.5 - y * (0.0625 - y * (0.0026041667 - y * (0.0000542535 - y * 6.7817e-7)))); }
  else j1 = sqrt(0.636619772 / x) * cos(x - 2.35619449);
  float a = 2.0 * j1 / x;
  return a * a;
}
vec3 corona(vec3 rd, vec3 src, float dUm) {
  float cs = dot(rd, src);
  if (cs < 0.98723) return vec3(0.0);                      // more than 0.16 rad away: cos 0.16 (before the acos)
  float th = acos(min(cs, 1.0));
  float s = sin(th) * PI * dUm;
  const vec3 lam = vec3(0.65, 0.55, 0.45);
  vec3 c = vec3(0.0);
#if SKY_OPTICS >= 2
  for (int i = 0; i < KEEP_LOOP(3); i++) { float k = 0.85 + 0.15 * float(i); c += vec3(airy(s * k / lam.r), airy(s * k / lam.g), airy(s * k / lam.b)); }
  c /= 3.0;
#else
  c = vec3(airy(s / lam.r), airy(s / lam.g), airy(s / lam.b));
#endif
  return c * (0.55 / lam) * (0.55 / lam);
}

// the open sky above everything: what a gap in the clouds shows
vec3 openSky(vec3 r) {
  vec3 sd = uSunReal, md = uMoonReal;
  vec3 col = skyLut(r, false) * max(uSunVisReal, 0.0006);   // a solar eclipse dims the sky
  // totality: twilight colours all round the horizon (sunlight from outside the moon's shadow)
#if SKY_QUICK != 1   // (not in the quick sky: the twilight ring of a total eclipse)
  if (uOccReal > 0.0) col += skyLut(normalize(vec3(r.x, 0.04, r.z)), false) * vec3(1.0, 0.72, 0.5) * 0.035 * uOccReal * (1.0 - smoothstep(0.0, 0.03, uSunVisReal)) * exp(-r.y * 7.0);
#endif
  col += nightBase(r, md, uMoonIllumReal * uMoonBrightReal, uNightReal);
#if SKY_NIGHTGLOW >= 2 && SKY_QUICK != 1
  if (sd.y < -0.2) col += zodiacal(r, sd, uEclPoleReal);   // (zero while the sun is above about −11.5°)
#endif
  // discs and the Milky Way are drawn among the true places: refraction lifts the lower limb more
  // than the upper one, so a disc low on the horizon comes out flattened
  vec3 rT = refrDrop(r), sT = refrDrop(sd), mT = refrDrop(md);
#if !SKY_QUICK
  if (uStarFadeReal > 0.0) col += milkyWay(rT, uCelReal) * uStarFadeReal;
#endif
#if SKY_QUICK == 1
  col += gQuickDiscs;                        // the quick sky draws its discs once (see main)
#else
  col += sunDisc(rT, sT, uSunLightReal, vec3(1.0), 1.0, 1.0, uSunRadReal, uSunVisReal, uOccReal, mT, uMoonRadReal);
  col += moonDisc(rT, mT, sT, uMoonIllumReal, uNightReal, vec3(1.0), 1.0, 1.0, uMoonRadReal, uShadowReal, uShadowRReal, uMoonBrightReal);
#endif
  return col;
}
// light falling on the main layer from above (sun + sky), leaden tint
vec3 layerLightAbove() {
  return (uSunLightReal * uSunVisReal * max(uSunReal.y, 0.0) * 0.9 + uAmbReal * 1.5) * vec3(0.86, 0.89, 0.95);
}
// below the horizon from under the main layer: the void and the sea of clouds under Floor 1
// (canon: Aincrad floats above a sea of clouds; see README). The sea is sunlit, dappled by the
// shadows the main layer's thicker patches cast on it along the sun's direction.
vec3 underWorld(vec3 ro, vec3 rd, vec3 Lo) {
  vec3 sd = uSunReal;
  float depth = smoothstep(0.0, -0.55, rd.y);
  vec3 col = mix(uFogReal, vec3(0.006, 0.010, 0.022) + uAmbReal * 0.15, depth);
  float tS = (uSeaY - ro.y) / min(rd.y, -1e-4);
  vec2 xz = ro.xz + rd.xz * tS;
  vec2 sp = xz / 9000.0;
  float big = fbm3L(sp * 0.23 + 5.0, 4);
  float sunT = 1.0;
  if (sd.y > 0.02) {                       // the main layer between the sea and the sun
    float nS;
    float tauS = layerTau(xz + sd.xz * ((uLayerBaseY - uSeaY) / sd.y), nS);
    sunT = mix(0.6, 1.0, exp(-tauS / sd.y));   // shadowed parts still get skylight and light through the cloud
  }
  vec4 sea = shadeTop(fbmL(sp, 3) * 0.75 + big * 0.35, fbmL(sp + sd.xz * 0.06, 3) * 0.75 + big * 0.35, rd, sd,
                      uSunLightReal * uSunVisReal * sunT, uAmbReal, 1.8, 0.82);
  return mix(col, sea.rgb, sea.a * exp(-tS / 260000.0));
}
// inside the layer (Floors 51–75): fog all round, the sun a diffuse bright spot, clearer near the top
// (beyond: the open sky above, or the world under the layer)
vec3 inCloud(vec3 ro, vec3 rd, vec3 beyond) {
  vec3 sd = uSunReal;
  float d = rd.y > 0.0005 ? (uDeckY - ro.y) / rd.y : (rd.y < -0.0005 ? (uLayerBaseY - ro.y) / rd.y : 1e7);
  float T = exp(-d * uCloudSigma);
  // denser and thinner cloud a little way off, drifting with the tower clock
  float vis = 3.912 / max(uCloudSigma, 1e-5);
  vec2 wp = (ro.xz + rd.xz * min(vis, 3000.0) * 0.6) / 6000.0 * vec2(1.0, 0.35) * 6.0 + vec2(rd.y * 3.0, 0.0);
  float wisp = fbm3L(wp, 1);
  vec3 fogc = uFogReal * (0.86 + 0.32 * wisp);
  vec3 col = mix(fogc, beyond, T);
  float tauSun = uCloudSigma * max(uDeckY - ro.y, 0.0) / max(sd.y, 0.05);
  float c = max(dot(rd, sd), 0.0);
  col += uSunLightReal * uSunVisReal * exp(-tauSun * 0.35) * (pow(c, 48.0) * 1.2 + pow(c, 6.0) * 0.18) * smoothstep(-0.05, 0.02, sd.y);
  return col;
}

// ── the one sky of the tower (also what the rim shows) ──
vec3 realSky(vec3 ro, vec3 rd) {
  vec3 sd = uSunReal, md = uMoonReal;
  vec3 Lo = layerLightAbove();
  vec3 col;
#if SKY_QUICK
  // the quick sky: flat stand-ins for the main layer (no noise): ~35% gaps, the rest at its mean depth
  if (ro.y >= uLayerBaseY && ro.y < uDeckY) col = uFogReal;          // inside the main layer: its cloud
  else if (rd.y < 0.0) col = mix(uFogReal, vec3(0.006, 0.010, 0.022) + uAmbReal * 0.15, 0.6);
  else {
    col = openSky(rd);
    if (ro.y < uLayerBaseY) {
      float tauM = uLayerTau * 0.65, t = (uLayerBaseY - ro.y) / max(rd.y, 0.02);
      col = mix(col, mix(Lo * layerTDiff(tauM), col, exp(-tauM / max(rd.y, 0.02))), 0.65);
      col = mix(col, uFogReal, 1.0 - exp(-t / 120000.0));
    }
  }
#else
  // each big piece once: a compiler that inlines every call (D3D) would copy openSky four times
  bool below = ro.y < uLayerBaseY, above = ro.y >= uDeckY;
  vec3 up = rd.y > 0.0 || (above && rd.y >= 0.0) ? openSky(rd) : vec3(0.0);
  vec3 down = !above && rd.y <= 0.0 ? underWorld(ro, rd, Lo) : vec3(0.0);
  // the main layer where the view crosses it: its base from below, its top from above
  float t = 0.0, n = 0.0, tau = 0.0;
#if SKY_CLOUDS >= 2
  float ne = 0.0, rise = 0.0;
#endif
  vec2 xz = vec2(0.0);
  if ((below && rd.y > 0.0) || (above && rd.y < 0.0)) {
    t = ((below ? uLayerBaseY : uDeckY) - ro.y) / rd.y;
    xz = ro.xz + rd.xz * t;
#if SKY_CLOUDS >= 2
    if (below) tau = layerTauBase(xz, cloudLightStep(sd, md) * 0.7, uPixelRad * t / max(rd.y, 0.02), n, ne, rise);
    else
#endif
    tau = layerTau(xz, n);
  }
  if (below) {
    // under the main layer (Floors 1–50): a high broken cloud layer, blue sky and sun in its gaps
    if (rd.y > 0.0) {
#if SKY_CLOUDS >= 2
      // the light side of each swell, and light through the thin rims of the gaps
      float lit = clamp(0.5 - 2.6 * rise + 1.6 * ne, 0.0, 1.0);
      float x = (n - 0.38) / 0.2, rim = cloudRim(x * 2.0);
      vec3 base = Lo * (layerTDiff(tau) * (0.62 + 0.76 * lit) + 0.07 * rim);
#else
#if SKY_OCTAVES >= 4
      float nd = fbmL(xz / 6000.0 * vec2(1.0, 0.35), 1);              // finer detail of the base
#else
      float nd = n;
#endif
      vec3 base = Lo * layerTDiff(tau) * (0.8 + 0.4 * smoothstep(0.25, 0.75, nd));
#endif
      float T = exp(-tau / max(rd.y, 0.02));
      col = mix(base, up, T);
#if SKY_OPTICS > 0
      // halos where the layer thins out (τ·e^−τ): none under the thick deck, none in a clear gap
      float thinL = tau * exp(-tau);
      col += iceHalo(rd, sd) * uSunLightReal * uSunVisReal * thinL * 1.5 * smoothstep(-0.03, 0.02, sd.y);
      col += iceHalo(rd, md) * vec3(0.8, 0.88, 1.0) * thinL * 0.12 * uMoonIllumReal * uMoonBrightReal * smoothstep(-0.03, 0.02, md.y) * (0.3 + 0.7 * uNightReal);
#endif
      col = mix(col, uFogReal, 1.0 - exp(-t / 120000.0));
    } else col = down;
  } else if (!above) {
    col = inCloud(ro, rd, rd.y > 0.0 ? up : down);
  } else {
    // above the layer (Floors 76+): clear sky, a sea of cloud tops below the rim
    if (rd.y >= 0.0) col = up;
    else {
      vec2 pD = xz / 2600.0;
      vec4 top = shadeTop(fbmL(pD, 2), fbmL(pD + sd.xz * 0.1, 2), rd, sd, uSunLightReal * uSunVisReal, uAmbReal, 1.6, 0.84);
      vec3 gap = Lo * 0.2 + vec3(0.004, 0.006, 0.012);                 // a gap: down into the darker layer
      col = mix(gap, top.rgb, max(top.a, 1.0 - exp(-tau * 0.5)));
      col = mix(col, uFogReal, 1.0 - exp(-t / 140000.0));
    }
  }
#endif
  float hz = 0.35 * exp(-abs(rd.y) * 14.0);
  return mix(col, uFogReal, hz * 0.85);
}

// ── the same sky as this floor's projection shows it (tone, weather, specials) ──
vec3 domeSky(vec3 ro, vec3 rd, vec2 q, vec2 fw) {
  vec3 sd = uSunDome, md = uMoonDome;
  vec3 r = normalize(vec3(rd.x, max(rd.y, 0.0), rd.z));
  vec3 col = skyLut(r, true) * uExposure * max(uSunVisDome, 0.0006);
#if SKY_QUICK != 1   // (not in the quick sky: the twilight ring of a total eclipse)
  if (uOccDome > 0.0) col += skyLut(normalize(vec3(r.x, 0.04, r.z)), true) * vec3(1.0, 0.72, 0.5) * 0.035 * uOccDome * (1.0 - smoothstep(0.0, 0.03, uSunVisDome)) * exp(-r.y * 7.0);
#endif
  col += nightBase(r, md, uMoonIllumDome * uMoonBrightDome, uNightDome);
#if SKY_NIGHTGLOW >= 2 && SKY_QUICK != 1
  if (sd.y < -0.2) col += zodiacal(r, sd, uEclPoleDome);
#endif
  col = mix(col, mix(uGradHor, uGradZen, pow(clamp(r.y, 0.0, 1.0), 0.45)), uGradMix);
  vec3 rT = refrDrop(r), sT = refrDrop(sd), mT = refrDrop(md);   // see openSky
#if !SKY_QUICK
  if (uMilky * uStarFadeDome > 0.0) col += milkyWay(rT, uCelDome) * uMilky * uStarFadeDome;
  col += aurora(r);
#endif
#if SKY_QUICK == 1
  col += gQuickDiscs;
#else
  col += sunDisc(rT, sT, uSunLightDome, uSunTint, uSunScale, uSunInt, uSunRadDome, uSunVisDome, uOccDome, mT, uMoonRadDome);
  col += moonDisc(rT, mT, sT, uMoonIllumDome, uNightDome, uMoonTint, uMoonScale, uMoonGlow, uMoonRadDome, uShadowDome, uShadowRDome, uMoonBrightDome);
#endif
#if !SKY_QUICK
  if (r.y > 0.01 && uCloudCov > 0.001) {
    vec3 moonL = uMoonTint * uMoonIllumDome * uMoonBrightDome * uNightDome * smoothstep(-0.05, 0.2, md.y);
#if SKY_CLOUDS > 0
    vec3 f = domeCloudField(r, cloudLightStep(sd, md));
    float x = domeCloudDepth(f.x), d = smoothstep(0.0, 1.0, x) * uCloudDen;
    // thick parts are darker from below; how thick is measured against this sky's usual depth, so an overcast stays as light as it was
    float thick = clamp(x - 0.9 * max(uCloudCov - 0.46, 0.0) / 0.22, -0.6, 1.1);
    float grey = smoothstep(0.5, 0.85, uCloudCov);
    // thin cloud lets the light through whichever way it faces: only depth can be in shade
    float lit = smoothstep(0.0, 1.0, 0.7 + (2.2 * f.y - 3.0 * f.z) * smoothstep(0.1, 1.1, x) * (1.0 - 0.3 * grey) - 0.6 * thick * (1.0 - 0.65 * grey));
    float rim = cloudRim(x), toSun = max(dot(r, sd), 0.0), toMoon = max(dot(r, md), 0.0);
    vec4 cl = vec4(0.0, 0.0, 0.0, 1.0 - exp(-d * 2.4));
    cl.rgb = uSunLightDome * uSunVisDome * smoothstep(-0.12, 0.08, sd.y)
               * (0.12 + 1.0 * lit + rim * (0.15 + 0.8 * pow(toSun, 6.0)) + pow(toSun, 10.0) * 2.2 * (1.0 - cl.a * 0.92))
           + uAmbDome * (0.5 + 0.4 * lit - 0.12 * min(d, 1.0));
    cl.rgb *= uCloudColor;
    cl.rgb += moonL * (0.004 + 0.018 * lit + 0.012 * rim + (0.05 + 0.06 * rim) * pow(toMoon, 6.0));
#else
    vec2 p = (uCam.xz + r.xz * (uCloudAlt / r.y)) / 1900.0;
    vec4 cl = shadeClouds(fbmL(p, 0), fbmL(p + sd.xz * 0.12, 0), r, sd, uSunLightDome * uSunVisDome, uAmbDome, uCloudDen, uCloudCov);
    cl.rgb *= uCloudColor;
    cl.rgb += moonL * (0.012 + 0.08 * pow(max(dot(r, md), 0.0), 6.0));
#endif
    float aC = cl.a * smoothstep(0.01, 0.1, r.y);
    col = mix(col, cl.rgb, aC);
#if SKY_OPTICS > 0
    // thin water cloud in front of the moon / sun: a corona (droplets ~18 µm: first red ring ~2.5°)
    float tauC = -log(max(1.0 - aC, 1e-3));
    float thinC = tauC * exp(-tauC);
    col += corona(r, md, 18.0) * uMoonTint * uMoonIllumDome * uMoonBrightDome * 0.6 * smoothstep(-0.02, 0.05, md.y) * thinC;   // aureole brighter than the moonlit cloud
    col += corona(r, sd, 18.0) * uSunLightDome * uSunVisDome * 1.2 * smoothstep(-0.02, 0.05, sd.y) * thinC;
#endif
  }
#else
  // the quick sky: a flat stand-in for the projection's clouds (about their mean colour and cover),
  // so an overcast floor does not flash blue before the full sky takes over
  if (uCloudCov > 0.001) {
    vec3 cm = (uSunLightDome * uSunVisDome * 0.69 * smoothstep(-0.12, 0.08, sd.y) + uAmbDome * 0.65) * uCloudColor;
    col = mix(col, cm, clamp(uCloudCov, 0.0, 1.0) * (1.0 - exp(-uCloudDen * 1.6)) * smoothstep(0.01, 0.1, r.y));
  }
#endif
  col = mix(col, uFogDome, uHaze * exp(-r.y * 9.0));
  // projector panels (a look, e.g. Act VI 天穹人工光盤; not in the quick sky)
#if SKY_QUICK != 1
  if (uSeams > 0.001) {
    vec4 hx = hexCell(q / 42.0);
    float ed = hexEdgeDist(hx.xy) * 42.0;
    float pw = max(fw.x, fw.y);
    float seam = (1.0 - smoothstep(0.15, 0.15 + 1.5 * pw, ed)) * (1.0 - smoothstep(2.0, 7.0, pw));
    col *= (1.0 + (hash12(hx.zw) - 0.5) * 0.06 * uSeams) * (1.0 - seam * uSeams * 0.28);
  }
#endif
  return col * uTint;
}

void main() {
  vec3 rd = normalize(vDir);
#if SKY_PASS == 2
  // the low-resolution sky (skyScale), scaled up; tone mapping, the fog veil and dither stay per pixel
  vec3 col = texture2D(uLowSky, gl_FragCoord.xy * uLowInv).rgb;
#else
  vec3 ro = uCam;
  // derivatives in uniform control flow
  vec2 qAll = ro.xz + rd.xz * ((uDomeH - ro.y) / max(abs(rd.y), 1e-4));
  vec2 fw = fwidth(qAll);
  vec2 q;
  float w = domeWeight(ro, rd, q);
#if SKY_PART == 1
  // the projection covers this pixel (it is drawn over it next): nothing of the real sky shows, so
  // stop here. Under a dome that is most of the screen; without this the whole pass (tone mapping,
  // dither, the write) ran for pixels no one sees (README, "跟 v0.2 比").
  if (w >= 0.999) discard;
#endif
  vec3 col = vec3(0.0);
#if SKY_QUICK == 1
  // the quick sky draws the sun and moon once, as the part that covers this pixel most shows them
  // (the projection's where w > 0.5): a compiler inlines a function at every call, and the four
  // disc calls of the real sky and the projection were half of this shader's compile time
  bool dq = w > 0.5;
  vec3 rq = dq ? normalize(vec3(rd.x, max(rd.y, 0.0), rd.z)) : rd;
  vec3 rT = refrDrop(rq), sT = refrDrop(dq ? uSunDome : uSunReal), mT = refrDrop(dq ? uMoonDome : uMoonReal);
  gQuickDiscs = sunDisc(rT, sT, dq ? uSunLightDome : uSunLightReal, dq ? uSunTint : vec3(1.0), dq ? uSunScale : 1.0,
                        dq ? uSunInt : 1.0, dq ? uSunRadDome : uSunRadReal, dq ? uSunVisDome : uSunVisReal,
                        dq ? uOccDome : uOccReal, mT, dq ? uMoonRadDome : uMoonRadReal)
              + moonDisc(rT, mT, sT, dq ? uMoonIllumDome : uMoonIllumReal, dq ? uNightDome : uNightReal,
                         dq ? uMoonTint : vec3(1.0), dq ? uMoonScale : 1.0, dq ? uMoonGlow : 1.0, dq ? uMoonRadDome : uMoonRadReal,
                         dq ? uShadowDome : uShadowReal, dq ? uShadowRDome : uShadowRReal, dq ? uMoonBrightDome : uMoonBrightReal);
#endif
  // SKY_PART: 0 both in one shader (the small quick sky), 1 the real sky, 2 this floor's projection
  // drawn over it with alpha w. Two halves compile in a fraction of the time of the whole (and in
  // parallel): a compiler that inlines everything (D3D) slows down much faster than the code grows.
#if SKY_PART == 2
  if (w <= 0.001) discard;
  col = domeSky(ro, rd, q, fw);
#else
  if (w < 0.999) col = realSky(ro, rd);
#if SKY_PART == 0
  if (w > 0.001) col = mix(col, domeSky(ro, rd, q, fw), w);
#endif
#endif
  if (uEnvPass > 0.5) col = mix(col, uEnvGround, smoothstep(0.0, -0.12, rd.y));   // the floor's own ground, not the void
  // night vision (Purkinje shift): in the dark the rods take over, colour fades and dim light turns
  // blue-grey (rods peak near 507 nm). Bright things (the moon, bright stars) stay photopic.
  // Jensen et al. 2001; Thompson, Shirley & Ferwerda 2002 (J. Graphics Tools 7(1), 1).
  if (uScotopic > 0.0 && uEnvPass < 0.5) {   // perception: on screen only, not in the floor's image-based light
    float Y = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float sc = uScotopic * (1.0 - smoothstep(0.03, 0.3, Y));
    float V = dot(col, vec3(0.04, 0.44, 0.52));
    col = mix(col, V * vec3(0.85, 0.95, 1.2), sc * 0.85);
  }
#endif
#if SKY_QUICK == 1
  gl_FragColor = vec4(max(col, 0.0), 1.0 - uIntro);
#elif SKY_PART == 2
  gl_FragColor = vec4(max(col, 0.0), w);
#else
  gl_FragColor = vec4(max(col, 0.0), 1.0);
#endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
#if SKY_PASS != 1
  // a floor fog layer (fog.heightM) veils the sky above it, mixed where three.js mixes its own fog
  // (fog_fragment, after tone mapping and colour space), so the sky and the floor fade to one colour
  if (uFFogK > 0.0) gl_FragColor.rgb = mix(uFFogCol, gl_FragColor.rgb, floorFogT(rd));
  // triangular dither: dark gradients must not band on 8-bit outputs
  vec2 dp = gl_FragCoord.xy + fract(uTime * 7.31) * 61.0 * (1.0 - uCalm);   // a still pattern when reducing flicker
  gl_FragColor.rgb += (1.0 - uEnvPass) * (hash12(dp) + hash12(dp + 13.7) - 1.0) / 255.0;
#endif
}
`;

const LUT_FRAG = /* glsl */ `
varying vec2 vUv;
uniform vec3 uLutSun;
uniform float uAlt, uLutTurb, uLutRayl;
#define PI 3.14159265359
const float RE = 6360e3;
const float RA = 6420e3;
const vec3 BR = vec3(5.802e-6, 13.558e-6, 33.1e-6);
const float BM = 3.996e-6;
const float BME = 4.4e-6;
const vec3 BO = vec3(0.650e-6, 1.881e-6, 0.085e-6);
vec2 raySphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
// single scattering (twin of skyRadiance() in sky-core.js)
vec3 atmosphere(vec3 rd, vec3 sd) {
  vec3 ro = vec3(0.0, RE + uAlt, 0.0);
  float tMax = raySphere(ro, rd, RA).y;
  vec2 g = raySphere(ro, rd, RE);
  if (g.x > 0.0) tMax = g.x;
  float ds = tMax / float(SKY_STEPS);
  float mu = dot(rd, sd);
  float phR = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
  float gg = 0.76;
  float phM = 3.0 / (8.0 * PI) * ((1.0 - gg * gg) * (1.0 + mu * mu)) / ((2.0 + gg * gg) * pow(1.0 + gg * gg - 2.0 * gg * mu, 1.5));
  vec3 br = BR * uLutRayl;
  float bm = BM * uLutTurb, bme = BME * uLutTurb;
  float odR = 0.0, odM = 0.0, odO = 0.0;
  vec3 sR = vec3(0.0), sM = vec3(0.0);
  for (int i = 0; i < SKY_STEPS; i++) {
    vec3 p = ro + rd * ((float(i) + 0.5) * ds);
    float hgt = length(p) - RE;
    float hr = exp(-hgt / 8000.0) * ds;
    float hm = exp(-hgt / 1200.0) * ds;
    odR += hr; odM += hm; odO += max(0.0, 1.0 - abs(hgt - 25000.0) / 15000.0) * ds;
    if (raySphere(p, sd, RE).x > 0.0) continue;
    float dl = raySphere(p, sd, RA).y / float(SKY_LIGHT_STEPS);
    float lR = 0.0, lM = 0.0, lO = 0.0;
    for (int j = 0; j < SKY_LIGHT_STEPS; j++) {
      vec3 q = p + sd * ((float(j) + 0.5) * dl);
      float hl = length(q) - RE;
      lR += exp(-hl / 8000.0) * dl;
      lM += exp(-hl / 1200.0) * dl;
      lO += max(0.0, 1.0 - abs(hl - 25000.0) / 15000.0) * dl;
    }
    vec3 att = exp(-(br * (odR + lR) + bme * (odM + lM) + BO * (odO + lO)));
    sR += hr * att;
    sM += hm * att;
  }
  return 20.0 * (sR * br * phR + sM * bm * phM);
}
void main() {
  float v = clamp((vUv.y - 1.0 / 128.0) * (128.0 / 126.0), 0.0, 1.0);
  float el = v * v * 0.5 * PI;
  float az = vUv.x * 2.0 * PI;
  vec3 rd = vec3(cos(el) * sin(az), sin(el), -cos(el) * cos(az));
  gl_FragColor = vec4(atmosphere(rd, normalize(uLutSun)), 1.0);
}
`;

const LUT_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0);
  p.z = p.w * 0.999999;
  gl_Position = p;
}
`;

// stars: drawn twice — the projection's (weight w) and the open sky's (weight 1 − w).
// Unless a floor locks its hour, both land on the same pixels and add up: no seam.
//
// Scintillation (twinkling) of the open sky's stars — the atmosphere's turbulence, so the
// projection (the floor above's underside, no air in the way) never twinkles:
//   - strength: for small apertures like the eye the scintillation index grows as σ_I² ∝ X³
//     (X = airmass; Reiger 1963, AJ 68, 395, confirmed by Young 1967, AJ 72, 747, whose
//     approximation also gives the exp(−h / 8000 m) drop with the observer's altitude). So the
//     zenith barely twinkles and the horizon a lot; past σ_I ≈ 1 it saturates (strong scintillation).
//   - statistics: intensity is log-normal (Dravins, Lindegren, Mezey & Young 1997, PASP 109, 173):
//     I = exp(σ_ln·n − σ_ln²/2), σ_ln² = ln(1 + σ_I²), n ≈ unit Gaussian.
//   - waveform: n is noise in several bands (~4–27 Hz, the flicker the eye follows), a different
//     phase for every star — not a sine.
//   - colour: atmospheric dispersion pulls the red and blue paths apart near the horizon and their
//     flicker decorrelates (Dravins et al. 1997, PASP 109, 725), so low bright stars flash colours.
//   - every visible star twinkles; faint ones near the threshold come and go.
// TWINKLE_MODE (quality tier): 2 = full (4 bands, colour), 1 = simple (2 bands, white), 0 = off.
// uTwinkle = the player's twinkle setting (setTwinkle 0..1; 0 while reduceFlicker). Airmass: Kasten & Young 1989.
const STAR_VERT = /* glsl */ `
attribute vec3 aCol;
attribute vec2 aInfo;   // x: magnitude, y: disc diameter in arcsec (planets; 0 = a point, a star)
attribute vec2 aTw;     // per-star seeds
uniform float uMode;    // 0 = projection, 1 = open sky
uniform float uPxScale;
uniform float uTwinkle;
uniform float uStarIntro;   // 0..1: stars (and planets) fade in once the catalogue and shaders are ready
varying vec3 vCol;
varying float vK;       // share of the star's light still in its core (1 = clear sky)
varying float vScale;   // sprite growth for the aureole
float twNoise(float t, float seed) {   // 1D value noise in [-1, 1]
  float i = floor(t), f = fract(t);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(hash12(vec2(i, seed)), hash12(vec2(i + 1.0, seed)), u) * 2.0 - 1.0;
}
// unit-variance band-limited noise (value noise of uniform [-1,1] has σ ≈ 0.498)
float twBands(float t, float seed) {
#if TWINKLE_MODE >= 2
  return (twNoise(t * 3.7, seed) + 0.8 * twNoise(t * 7.9, seed + 17.0) + 0.55 * twNoise(t * 15.3, seed + 31.0) + 0.35 * twNoise(t * 27.1, seed + 47.0)) / (0.498 * 1.437);
#else
  return (twNoise(t * 4.3, seed) + 0.8 * twNoise(t * 11.0, seed + 17.0)) / (0.498 * 1.281);
#endif
}
void main() {
  mat3 cel = uMode < 0.5 ? uCelDome : uCelReal;
  vec3 dir = refrLift(normalize(cel * position));
  vec2 q;
  float w = domeWeight(uCam, dir, q);
  float vis;
  float cloudA = uMode < 0.5 ? domeCloudAlpha(dir) : 1.0 - layerTransmit(dir);
  if (uMode < 0.5) vis = w * uStarFadeDome * uStarBright;
  else vis = (1.0 - w) * uStarFadeReal;
  vis *= smoothstep(-0.04, 0.03, dir.y) * floorFogT(dir) * uStarIntro;
  // the moon's disc hides what is behind it (occultations of stars and planets)
  if (dot(dir, uMode < 0.5 ? uMoonDome : uMoonReal) > cos(uMode < 0.5 ? uMoonRadDome * uMoonScale : uMoonRadReal)) vis = 0.0;
  // thin cloud: the star fades by its transmittance and spreads into a soft aureole of
  // small-angle forward-scattered light, instead of switching off
  // (aureole share 0.6·τ·e^−τ: none in clear sky, most in thin cloud, gone again in thick cloud)
  float vT = 1.0 - cloudA;
  float tauC = -log(max(vT, 1e-3));
  float aureole = 0.6 * tauC * vT;
  vK = vT / max(vT + aureole, 1e-4);
  vScale = 1.0 + 2.5 * clamp(tauC / 1.5, 0.0, 1.0);
  vis *= vT + aureole;
  float m = aInfo.x;
  float el = max(dir.y, 0.03);
  m += min(1.5, 0.25 * (1.0 / el - 1.0)) * (uMode > 0.5 ? uStarExt : 1.0);   // atmospheric extinction (less above the clouds)
  float L = 0.05 * pow(10.0, -0.3 * (m - 6.5));
  vec3 tw = vec3(1.0);
#if TWINKLE_MODE > 0
  if (uMode > 0.5 && uTwinkle > 0.0) {
    float hDeg = degrees(asin(clamp(dir.y, 0.0, 1.0)));
    float X = 1.0 / (max(dir.y, 0.0) + 0.50572 * pow(hDeg + 6.07995, -1.6364));   // airmass
    float sI = min(0.07 * pow(X, 1.5) * exp(-uAlt / 8000.0), 1.0) * uTwinkle;    // σ_I: 0.07 at the zenith, sea level
    // a planet's disc averages the twinkle out: beyond ~2″ (a Fresnel zone, ~7 cm, seen from the
    // turbulence ~10 km up) σ_I falls as (2″/θ)^(7/6), so planets shine steadily except low down
    if (aInfo.y > 2.0) sI *= pow(2.0 / aInfo.y, 7.0 / 6.0);
    float sL = sqrt(log(1.0 + sI * sI));
    float seed = aTw.y * 13.17 + aTw.x * 3.1;
    float t = uTime + aTw.y;
    float n = twBands(t, seed);
#if TWINKLE_MODE >= 2
    // colour: channels share n at the zenith and drift apart toward the horizon
    float rho = exp(-pow(max(X - 1.0, 0.0) / 2.6, 1.2));
    float k = sqrt(max(0.0, 1.0 - rho * rho));
    vec3 nc = rho * vec3(n) + k * vec3(twBands(t, seed + 101.0), twBands(t, seed + 211.0), twBands(t, seed + 307.0));
    tw = exp(sL * nc - 0.5 * sL * sL);
#else
    tw = vec3(exp(sL * n - 0.5 * sL * sL));
#endif
  }
#endif
  L *= vis;
  vec3 Lc = L * tw;
  float Ly = dot(Lc, vec3(0.2126, 0.7152, 0.0722));
  // keep colour in bright stars: cap the core, spend the rest on a wider glow
  vCol = aCol * min(Lc, vec3(1.3));
  float size = clamp(1.6 + 0.55 * (4.5 - aInfo.x), 1.6, 5.2) * (1.0 + 0.45 * max(0.0, log2(max(Ly, 1.0)))) * uPxScale * vScale;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * dir * 100.0, 1.0);
  p.z = p.w * 0.99999;
  bool on = vis > 0.0005;
  gl_Position = on ? p : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = on ? size : 0.0;
}
`;

const STAR_FRAG = /* glsl */ `
varying vec3 vCol;
varying float vK;
varying float vScale;
void main() {
  vec2 pc = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(pc, pc);
  float c2 = r2 * vScale * vScale;                       // the core keeps its size inside a grown sprite
  float core = exp(-c2 * 6.0) * 2.0 + exp(-c2 * 2.0) * 0.35;
  float aure = exp(-r2 * 2.5) * 0.45;                    // the aureole fills the grown sprite
  gl_FragColor = vec4(vCol * (core * vK + aure * (1.0 - vK)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// overlay lines (constellations) and meteors: directions on the sky, drawn at infinity
const SKYLINE_VERT = REFRACT_GLSL + /* glsl */ `
attribute float aAlpha;
uniform mat3 uLineCel;
uniform float uUseCel;
varying float vA;
void main() {
  vec3 dir = uUseCel > 0.5 ? refrLift(normalize(uLineCel * position)) : normalize(position);
  vA = aAlpha;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * dir * 100.0, 1.0);
  p.z = p.w * 0.99998;
  gl_Position = p;
  gl_PointSize = 3.0;
}
`;
const SKYLINE_FRAG = /* glsl */ `
uniform vec3 uLineColor;
uniform float uLineOpacity;
varying float vA;
void main() {
  gl_FragColor = vec4(uLineColor * vA, vA * uLineOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// meteors: a screen-space quad along the trail — a bright core with a soft glow, fading to the tail
const METEOR_VERT = FLOORFOG_GLSL + /* glsl */ `
attribute vec3 aOther;   // the trail's other end (direction)
attribute vec2 aInfo;    // x: side −1/+1, y: 0 tail … 1 head
attribute float aAlpha;
uniform vec2 uViewport;
uniform float uPxScale;
varying vec2 vQ;
varying float vA;
void main() {
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * normalize(position) * 100.0, 1.0);
  vec4 o = projectionMatrix * vec4(mat3(viewMatrix) * normalize(aOther) * 100.0, 1.0);
  vQ = aInfo; vA = aAlpha * floorFogT(normalize(position));
  if (p.w <= 0.0 || o.w <= 0.0 || aAlpha <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 a = p.xy / p.w * uViewport, b = o.xy / o.w * uViewport;
  float head = step(0.5, aInfo.y);
  vec2 t = normalize(mix(b - a, a - b, head) + 1e-5);       // always tail → head, so both ends agree
  vec2 n = vec2(-t.y, t.x);
  float halfW = (0.9 + 1.5 * clamp(aAlpha, 0.0, 2.0)) * uPxScale;
  vec2 pix = a + n * aInfo.x * halfW + t * (head * 2.0 - 1.0) * halfW * 0.8;   // a little past each end, for the round glow
  gl_Position = vec4(pix / uViewport * p.w, p.w * 0.99998, p.w);
}
`;
const METEOR_FRAG = /* glsl */ `
varying vec2 vQ;
varying float vA;
void main() {
  float x = vQ.x;
  float along = clamp(vQ.y, 0.0, 1.0);
  float core = exp(-x * x * 14.0) * 1.8 + exp(-x * x * 3.0) * 0.3;
  float body = pow(along, 1.6) * (0.35 + 0.65 * smoothstep(0.75, 1.0, along));
  vec3 col = mix(vec3(1.0, 0.86, 0.66), vec3(0.85, 1.0, 0.92), smoothstep(1.2, 3.0, vA));   // bright ones turn green-white
  gl_FragColor = vec4(col * core * body * vA, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const WEATHER_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uCam;
uniform float uDomeH;
uniform float uBox, uKind, uSpeed, uPxScale;
uniform float uWTime;
varying float vA;
void main() {
  vec3 vel = uKind < 1.5 ? vec3(0.6, -9.0, 0.3) : vec3(0.35, -1.1, 0.15);
  vec3 p = position + vel * uWTime * uSpeed;
  if (uKind > 1.5) {
    p.x += sin(uWTime * 0.7 + aSeed.x * 6.28) * 0.6;
    p.z += cos(uWTime * 0.6 + aSeed.y * 6.28) * 0.6;
  }
  p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
  if (uKind < 1.5 && aSeed.w > 0.5) p -= vel * 0.045;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vA = smoothstep(uBox * 0.5, uBox * 0.25, length(p - uCam)) * (0.5 + 0.5 * aSeed.z);
  vA *= step(p.y, uDomeH) * step(0.0, p.y + 2.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uKind > 1.5 ? clamp((2.0 + aSeed.z * 3.0) * uPxScale * 18.0 / max(-mv.z, 1.0), 1.0, 9.0) : 1.0;
}
`;

const WEATHER_FRAG = /* glsl */ `
uniform float uKind;
uniform vec3 uWColor;
uniform float uWIntensity;
varying float vA;
void main() {
  float a = vA * uWIntensity;
  if (uKind > 1.5) {
    a *= smoothstep(1.0, 0.2, length(gl_PointCoord * 2.0 - 1.0));
    a = a * (2.0 - a);   // one point per flake now: as opaque as the two coincident points it replaces
  } else a *= 0.35;
  gl_FragColor = vec4(uWColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ─── helpers ──────────────────────────────────────────────────────────────────
const tmpColor = new THREE.Color();
function hexToLinear(hex, fallback = '#ffffff') {
  tmpColor.set(hex || fallback); // three converts sRGB hex → linear working space
  return new THREE.Vector3(tmpColor.r, tmpColor.g, tmpColor.b);
}
function v3(a) { return new THREE.Vector3(a[0], a[1], a[2]); }
function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function slerpDir(a, b, t) {
  const d = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const om = Math.acos(d);
  if (om < 1e-6) return a;
  const s = Math.sin(om), k0 = Math.sin((1 - t) * om) / s, k1 = Math.sin(t * om) / s;
  return [a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1];
}

// The seasonal extras: each has a file of its own, imported only while it is due by the real time.
// `due` may change only on a whole minute (see _updateSeasonal).
const SEASONAL = {
  sleigh: { what: 'the Christmas sleigh is', due: isSleighDay, load: async () => (await import('./sky-sleigh.js')).createSleigh },
  // both of its files at once: left to the first one, the second would be asked for only when that has come, perhaps no longer in time
  fireworks: { what: 'the New Year fireworks are', due: isFireworksTime, load: async () => (await Promise.all([import('./sky-fireworks.js'), import('./sky-fireworks-words.js')]))[0].createFireworks }
};

/**
 * Plain placeholder meshes for a preset's 'blocked' areas (e.g. Floor 81's underside over
 * Floor 80). Floors replace this with their real structure; the sky never needs it.
 */
export function createBlockedProxy(preset, { color = 0x6a6d72 } = {}) {
  const p = preset.act ? preset : resolvePreset(preset);
  const group = new THREE.Group();
  group.name = 'SkyBlockedProxy';
  // lit from below only by bounce light, so give the placeholder a faint emissive floor
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.1, emissive: 0x24272c, side: THREE.DoubleSide });
  for (const a of p.dome.areas.filter((x) => x.show === 'blocked')) {
    let geo;
    if (a.shape === 'disk') geo = new THREE.CircleGeometry(a.radiusM, 128);
    else if (a.shape === 'ring') geo = new THREE.RingGeometry(a.innerM, a.outerM, 128);
    else geo = new THREE.PlaneGeometry(a.size[0], a.size[1]);
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = Math.PI / 2;
    if (a.shape === 'rect') m.rotation.z = -(a.rotationDeg || 0) * D2R;
    m.position.set(a.center[0], p.dome.heightM, a.center[1]);
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

function describeEclipse(e) {
  if (!e) return null;
  const x = e.entry, c = eclipseCircumstances(x);
  const base = { kind: e.kind, date: x.date, type: x.type, visibleFromTower: c.visible, startMs: c.start, maxMs: c.max, endMs: c.end };
  if (e.kind === 'solar') return { ...base, local: e.solar.local, magnitude: e.solar.magnitude, obscuration: e.solar.obscuration };
  return { ...base, phase: e.lunar.phase, umbralMagnitude: e.lunar.umbralMagnitude, totalStartMs: c.totalStart, totalEndMs: c.totalEnd };
}

// Horizontal illuminance (lux) from the sun (twilight curve), the moon and the night sky.
function horizontalLux(s) {
  const h = s.sun.el;
  const pts = [[-18, -3.15], [-12, -2.1], [-6, 0.5], [0, 2.6], [10, 4.0], [30, 4.7], [90, 5.0]];   // log10 lux
  let lg;
  if (h <= pts[0][0]) lg = -5;
  else {
    let i = 1;
    while (i < pts.length - 1 && h > pts[i][0]) i++;
    const [h0, l0] = pts[i - 1], [h1, l1] = pts[i];
    lg = l0 + (l1 - l0) * Math.min(1, (h - h0) / (h1 - h0));
  }
  const sun = Math.pow(10, lg) * (s.eclipse?.solar ? s.eclipse.solar.sunVisible : 1);
  const m = s.moon, mEl = Math.max(0, Math.sin(m.el * D2R));
  const moon = 0.25 * Math.pow(m.illumination, 3) * mEl * (s.eclipse?.lunar ? s.eclipse.lunar.moonBrightness : 1);
  return sun + moon + 0.0007;
}

// eclipse factors of one sky state (see sky-core.js eclipseState)
// Light left by a solar eclipse, as shown: sunVisible^0.6 (partly eye-adapted; 8% of the sun looks like
// an overcast late afternoon, not night). Totality (0) stays dark. Used for sky, clouds and the floor alike.
function eclipseSun(s) { return s.eclipse?.solar ? Math.pow(s.eclipse.solar.sunVisible, 0.6) : 1; }
function eclipseSkyScale(s) { return Math.max(eclipseSun(s), 0.0006); }
function eclipseDark(s) { return s.eclipse?.solar ? 1 - smoothstep(0.0005, 0.03, s.eclipse.solar.sunVisible) : 0; }
function eclipseMoon(s) { return s.eclipse?.lunar ? s.eclipse.lunar.moonBrightness : 1; }

// ─── The sky ──────────────────────────────────────────────────────────────────
export class AincradSky {
  /**
   * @param {object} o
   * @param {THREE.WebGLRenderer} o.renderer
   * @param {THREE.Scene} o.scene
   * @param {THREE.Camera} o.camera
   * @param {object} o.preset   floor preset JSON (see sky-preset.schema.json)
   * @param {'auto'|'high'|'medium'|'low'|'mobile'|'minimal'} [o.quality]
   * @param {'aincrad'|'earth'} [o.starMode]  'earth' = untouched real sky, for comparison only
   * Player display settings (a floor wires these into its own settings menu; see README):
   * @param {number}  [o.twinkle=1]          star twinkle 0..1 (1 = realistic)
   * @param {boolean|'auto'} [o.reduceFlicker='auto'] reduce flicker: no twinkle, slow aurora shimmer, soft meteors, slow
   *                                   rain and snow, still dither. 'auto' follows the system's reduce-motion setting
   *                                   and <body class="still">
   * @param {boolean} [o.nightVision=true]   Purkinje shift in the dark (blue-grey, colour fades)
   * @param {number}  [o.northDeg=0]  where true north is in this floor's world: degrees from −Z toward +X
   *                                   (0 = the shared convention, −Z north; 90 = north at +X)
   * @param {boolean|object} [o.autoQuality=false]  true or setAutoQuality() options: step the tier
   *                                   down on slow devices (see setAutoQuality)
   * @param {boolean} [o.sleigh=true]  the Christmas sleigh, 12-24 to 12-26 only (see setSleigh)
   * @param {boolean} [o.fireworks=true]  the New Year fireworks, the first ten minutes of 1 January only (see setFireworks)
   */
  constructor({ renderer, scene, camera, preset, quality = 'auto', starMode = 'aincrad', twinkle = 1, reduceFlicker = 'auto', nightVision = true, northDeg = 0, autoQuality = false, refraction = true, planets = true, progressive = true, sleigh = true, fireworks = true }) {
    this._t0 = now();
    this._timing = {};
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.group = new THREE.Group();
    this.group.name = 'AincradSky';
    scene.add(this.group);
    // what only shows once the full sky is compiled: stars, planets, constellation lines, meteors, rain and snow
    this.lateGroup = new THREE.Group();
    this.lateGroup.name = 'AincradSkyLate';
    this.group.add(this.lateGroup);
    this.elapsed = 0;
    this._frozenElapsed = null;
    this._refraction = !!refraction;
    this._planetsOn = !!planets;
    this._planetMs = null;      // the moment the planet points were last placed for
    this._seasonal = { sleigh: {}, fireworks: {} };   // see SEASONAL; each only ever made while it is due
    this.setSleigh(sleigh);
    this.setFireworks(fireworks);
    this._softClouds = preset?.clouds?.style === 'soft';   // before the materials are built, so setPreset() below has nothing to rebuild
    this._fogOverride = null;   // setFogOverride(): { from, to (null = back to the preset), fadeS, t }
    this._fogScale = null;      // setFogScale(): { from, to (1 = back to the preset), fadeS, t, now }; null = 1
    this._fogScaleNow = 1;      // the scale applied last (part way through a fade, or 1)
    this._fogBase = null;       // the floor fog density last applied (curve or override), before weather
    this._fogFloor = null;      // inside the main cloud layer: the cloud's own fog, a lower bound
    this.starMode = starMode;
    this.meteorRateScale = 1;
    // image-based light from the live sky (applyLighting({ scene }) installs it)
    this.environmentEnabled = true;
    this.envIntensity = 1.0;      // scene.environmentIntensity while it is on
    this.envHemiShare = 0.3;      // what is left of the hemisphere light beside it
    this.envTexture = null;
    this._envTimer = 0;
    // only built once a floor asks for it (applyLighting({ scene }) or setEnvironment(true)):
    // a floor that keeps its own light pays nothing for it
    this._envWanted = false;
    this._envCompiling = null;
    this._mainCompiled = false;
    // floor lighting is recomputed every lightingInterval real seconds (setLightingInterval),
    // at once when the tower time jumps, or on refreshLighting()
    this.lightingInterval = 0.1;
    this._lightTimer = -1;
    this._lightMs = null;
    this.lighting = {
      sunDir: new THREE.Vector3(0, 1, 0), keyDir: new THREE.Vector3(0, 1, 0),
      keyColor: new THREE.Color(), keyIntensity: 1, isMoon: false,
      hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), hemiIntensity: 1,
      fogColor: new THREE.Color(), fogDensity: 0.0004, night: 0, scotopic: 0
    };
    this.uniforms = this._makeUniforms();
    this.setNorth(northDeg);
    this._comfort = { twinkle: 1, reduceFlicker: false, reduceFlickerAuto: false, nightVision: true };
    this.setTwinkle(twinkle); this.setReduceFlicker(reduceFlicker); this.setNightVision(nightVision);
    this.qualityName = quality === 'auto' ? detectQuality(renderer) : quality;
    this.quality = SKY_QUALITY[this.qualityName];
    this._buildLut();
    this._buildSky();
    this._buildStars();
    this._buildWeather();
    this._buildOverlays();
    this.setPreset(preset || { floor: 1 });
    this._auto = null;
    if (autoQuality) this.setAutoQuality(true, typeof autoQuality === 'object' ? autoQuality : {});
    // shared data that arrives later (still on its way, or a retry after a failure) reaches this sky
    // until dispose(): see _sharedDataArrived
    this._liveRef = typeof WeakRef === 'function' ? new WeakRef(this) : this;
    LIVE_SKIES.add(this._liveRef);
    this._progressive = !!progressive;
    this._beginLoading();
    this._timing.buildMs = now() - this._t0;
  }

  // ── loading (v0.3) ─────────────────────────────────────────────────────────
  _starsWaiting() { return !hasStarCatalog() && dataLoading('stars'); }
  _starsStale() { return hasStarCatalog() && this.starSource !== getStarCatalog({ mode: this.starMode }).source; }
  /** Shared data arrived: the real stars replace the stand-in (and fade in), the floor heights re-place the preset. */
  _sharedDataArrived(key) {
    if (this._disposed) return;
    if (key === 'stars' && this._starsStale()) this._buildStars();
    if (key === 'heights') this.setPreset(this._presetJson);
  }

  // progressive: the quick sky now, every full shader compiled in parallel (compileAsync), then the
  // full sky cross-fades in; otherwise everything compiles on the first frame as in v0.2
  _beginLoading() {
    this._ready = false;
    this._intro = 0;
    this._starIntro = 0;
    this._quickDrawn = false;
    this._drawSeen = { screen: false, target: null };
    this._drawnTo = { screen: false, target: false };   // the full sky, all along: a floor may change where it draws once it has loaded
    this._envReady = true;                     // without progressive loading: compiled on first use (v0.2)
    if (!this._progressive || !this.renderer.compileAsync) { this._markReady(true); return; }
    this.lateGroup.visible = false;
    this._showFullSky(false);
    this.skyQuickMesh.visible = true;
    this.uniforms.uIntro.value = 0;
    this.uniforms.uStarIntro.value = 0;
    this._envReady = false;
    // the big shaders after the quick sky's first frame, so it does not wait behind them
    this._compileKick = () => { this._compileKick = null; this._startCompile().then(() => this._markReady(false)); };
    // (a page that draws nothing yet: in the compile threads meanwhile, where the browser has them)
    if (this._parallelCompile()) setTimeout(() => this._compileKick?.(), 300);
    this._earlyCompile();
  }

  // The first frame's two shaders (the sky-view LUT and the quick sky) are handed to the browser
  // now: its GPU process compiles them while the floor goes on building its scene, and the first
  // frame waits only for what is left (on phones without parallel compiling it blocks on them).
  // The quick sky as the screen shows it, with the floor's lights and shadow settings as they are
  // now: a floor that sets up its lights and renderer.shadowMap before creating the sky gets the
  // very shader its first frame uses (loadTimings.earlyCompile 'hit'). Tiers with post-processing
  // are left out (such a floor draws into a render target of its own: other shaders).
  _earlyCompile() {
    const r = this.renderer;
    this._early = null;
    if (!r.compile || !r.getContext) return;
    try {
      const prev = r.getRenderTarget();
      r.setRenderTarget(this.lutReal);
      r.compile(this.lutScene, this.lutCamera);
      r.setRenderTarget(null);
      if (!this.quality.post) {
        r.compile(this.skyQuickMesh, this.camera, this.scene);
        this._early = new Set(r.properties.get(this.skyQuickMaterial).programs?.values() ?? []);
      }
      r.setRenderTarget(prev);
      r.getContext().flush();                  // to the GPU process now, not at the next frame
    } catch { /* not a WebGLRenderer: nothing to gain */ }
  }

  // like renderer.compileAsync, but a material disposed meanwhile (a quality change) just drops out
  _whenCompiled(mats) {
    const r = this.renderer;
    return new Promise((resolve, reject) => {
      const check = () => {
        try {
          for (const m of mats) {
            const progs = r.properties?.get(m).programs;              // every variant (screen and render target)
            if (!progs || [...progs.values()].every((prog) => prog.isReady())) mats.delete(m);
          }
        } catch (err) { reject(err); return; }                       // in a timer: whoever waits has to hear of it
        if (mats.size) setTimeout(check, 10); else resolve();
      };
      check();
    });
  }

  _parallelCompile() {
    try { return this.renderer.extensions.has('KHR_parallel_shader_compile'); } catch { return false; }
  }

  // every program of these materials linked now (what three.js does on their first draw)
  _linkNow(mats) {
    for (const m of mats) for (const prog of this.renderer.properties?.get(m).programs?.values() ?? []) prog.getUniforms?.();
  }

  // where the quick sky has been drawn: the screen and/or a render target of the floor's own (its
  // post-processing; any one stands for all, three.js builds the same shaders for them). Nothing
  // drawn yet: the screen.
  _drawTargets() {
    const t = [];
    if (this._drawSeen.screen) t.push(null);
    if (this._drawSeen.target) t.push(this._drawSeen.target);
    return t.length ? t : [null];
  }

  // targets: where the floor draws its scene (null = the screen). three.js builds other shaders for
  // a render target (no tone mapping, linear output), so the ones compiled must be those.
  _startCompile(targets = this._drawTargets()) {
    if (this._compiling) return this._compiling;
    this._compiledFor = targets;
    const r = this.renderer, t0 = now();
    const under = (target, fn) => () => {
      if (this._disposed) return [];
      const prev = r.getRenderTarget();
      r.setRenderTarget(target);
      try { return fn(); } finally { r.setRenderTarget(prev); }
    };
    this._compiling = (async () => {
      if (r.compile) {
        // one step per object the floor draws (hidden ones included) and place, then the small image
        // of the sky (skyScale), drawn into a render target. Never drawn there: the light's sky, the
        // quick sky (drawn already, or not needed once precompile has the full sky ready), and the
        // projection while the low-resolution image stands in for it. What is skipped is decided
        // when the step runs: the quality may change meanwhile.
        const steps = [];
        this.group.traverse((o) => {
          if (!o.material || o === this.skyEnvMesh || o === this.skyQuickMesh) return;
          for (const target of targets) steps.push(under(target, () => {
            for (let p = o; p !== this.group; p = p.parent) if (!p) return [];   // rebuilt meanwhile (the stars)
            if (o === this.skyProjMesh && this.skyScale < 1) return [];
            return r.compile(o, this.camera, this.scene);
          }));
        });
        steps.push(() => {
          if (this._disposed || this.skyScale >= 1) return [];
          const prev = r.getRenderTarget(), size = r.getDrawingBufferSize(_lowSize);
          r.setRenderTarget(this._lowTarget(Math.max(1, Math.round(size.x * this.skyScale)), Math.max(1, Math.round(size.y * this.skyScale))));
          const mats = r.compile(this._lowScene, this.camera);
          r.setRenderTarget(prev);
          return mats;
        });
        if (this._parallelCompile()) {
          // all at once, in the browser's compile threads
          const mats = new Set();
          for (const step of steps) for (const m of step()) mats.add(m);
          await this._whenCompiled(mats);
        } else {
          // no parallel compiling (the Android phones measured): a shader blocks the page while it
          // compiles, whenever that happens. One at a time, a frame between the slow ones, so the
          // quick sky keeps moving instead of one long freeze.
          for (const step of steps) {
            if (this._disposed) break;
            const t = now();
            this._linkNow(step());
            if (now() - t > 30) await nextFrame();
          }
        }
      }
      this._timing.compileMs = now() - t0;
      this._mainCompiled = true;
      if (this._envWanted) this._compileEnv();
    })();
    return this._compiling;
  }

  // The image-based light's sky (into a render target: its own variant), once a floor wants the
  // light and the full sky is compiled. Until it is built the floor keeps the light it had; the
  // full sky does not wait for it.
  _compileEnv() {
    if (this._envCompiling) return this._envCompiling;
    const r = this.renderer;
    this._envCompiling = (async () => {
      if (r.compile && this.quality.envSize && !this._disposed) {
        // seen as the capture sees it: ENV_LAYER only, so none of the floor's lights (they are part
        // of a shader's identity: compiled with them it would be a shader the capture never uses)
        const envCam = new THREE.PerspectiveCamera();
        envCam.layers.set(ENV_LAYER);
        const prev = r.getRenderTarget();
        r.setRenderTarget(this.lutReal);
        const envMats = r.compile(this.skyEnvMesh, envCam, this.scene);
        r.setRenderTarget(prev);
        if (this._parallelCompile()) await this._whenCompiled(envMats);
        else { await nextFrame(); if (!this._disposed) this._linkNow(envMats); }
      }
      this._envReady = true;
    })();
    return this._envCompiling;
  }

  _wantEnvironment() {
    if (this._envWanted) return;
    this._envWanted = true;
    this._envTimer = 0;
    if (this._mainCompiled) this._compileEnv();
  }

  _markReady(instant) {
    if (this._disposed) return;
    if (!this._ready) this._timing.readyMs = now() - this._t0;
    this._ready = true;
    this.lateGroup.visible = true;
    this._showFullSky(true);
    if (instant || !this._quickDrawn) this._finishIntro(true);         // nothing shown yet: no fade
    // else update() fades the quick sky out over the full one
  }

  _finishIntro(stars) {
    this._intro = 1;
    this.uniforms.uIntro.value = 1;
    this.skyQuickMesh.visible = false;
    if (stars && !this._starsWaiting()) this._setStarIntro(1);
  }

  _setStarIntro(x) {
    if (this._starIntro === 0 && x > 0) this._timing.starsMs = now() - this._t0;
    this._starIntro = x;
    this.uniforms.uStarIntro.value = x * x * (3 - 2 * x);
  }

  _introTick(dt) {
    if (!this._ready) return;
    if (this._intro < 1) {
      this._intro = Math.min(1, this._intro + dt / 1.0);                 // 1 s cross-fade
      this.uniforms.uIntro.value = this._intro * this._intro * (3 - 2 * this._intro);
      if (this._intro >= 1) this._finishIntro(false);
    }
    if (this._starIntro < 1 && !this._starsWaiting()) this._setStarIntro(Math.min(1, this._starIntro + dt / 1.5));
  }

  /** True once the full sky is compiled and showing (stars may still be fading in). */
  get ready() { return this._ready; }

  /**
   * Compile every shader of the sky now, in parallel where the browser can (three.js compileAsync,
   * KHR_parallel_shader_compile), and wait for the shared data already on its way (loadSkyData).
   * Await it behind the floor's loading screen: the first frame then has the full sky, with no
   * fade. Without it the sky still works: the quick sky first, the rest fades in when ready.
   * A floor that draws its scene into a render target of its own (post-processing) passes it as
   * `renderTarget`: three.js builds other shaders there (no tone mapping). Without it: where the
   * sky was first drawn, else the screen. Resolves with loadTimings.
   */
  async precompile({ renderTarget } = {}) {
    this._compileKick = null;
    await this._startCompile(renderTarget !== undefined ? [renderTarget] : this._drawTargets());
    await this._envCompiling;
    await Promise.all(Object.values(DATA_LOAD).filter(Boolean).map((d) => d.promise.catch(() => {})));
    if (!this._disposed && this._starsStale()) this._buildStars();
    this._markReady(true);
    return this.loadTimings;
  }

  /**
   * How long loading took, in ms (performance.now(): `createdAt` is since the page started, the rest
   * since the sky was created). `data`: each shared file's download (null = still loading, absent =
   * never asked for). `compileMs`: compiling every shader (in parallel when `parallelCompile`).
   * `firstFrameMs`: the first sky drawn (the quick one, when progressive); `readyMs`: the full sky
   * ready; `fullFrameMs`: the full sky first drawn; `starsMs`: the stars start fading in.
   */
  get loadTimings() {
    const r = (x) => (x == null ? null : Math.round(x)), t = this._timing, data = {};
    for (const [k, d] of Object.entries(DATA_LOAD)) if (d) data[k] = r(d.ms);
    let parallelCompile = null;
    try { parallelCompile = this.renderer.extensions.has('KHR_parallel_shader_compile'); } catch { /* not WebGL */ }
    return {
      data, createdAt: r(this._t0), buildMs: r(t.buildMs), compileMs: r(t.compileMs), firstFrameMs: r(t.firstFrameMs),
      readyMs: r(t.readyMs), fullFrameMs: r(t.fullFrameMs), starsMs: r(t.starsMs), parallelCompile, progressive: this._progressive,
      earlyCompile: t.earlyCompile ?? null
    };
  }

  _makeUniforms() {
    const V = () => ({ value: new THREE.Vector3() });
    const F = (x = 0) => ({ value: x });
    const u = {
      uCam: V(), uTime: F(),
      uSunDome: V(), uMoonDome: V(), uSunReal: V(), uMoonReal: V(),
      uMoonIllumDome: F(), uMoonIllumReal: F(),
      uCelDome: { value: new THREE.Matrix3() }, uCelReal: { value: new THREE.Matrix3() },
      uSunLightDome: V(), uSunLightReal: V(), uAmbDome: V(), uAmbReal: V(),
      uNightDome: F(), uNightReal: F(), uStarFadeDome: F(), uStarFadeReal: F(),
      uDomeH: F(380), uFeather: F(250), uAreaCount: F(0), uFadeK: F(0),
      uAreaA: { value: Array.from({ length: MAX_AREAS }, () => new THREE.Vector4()) },
      uAreaB: { value: Array.from({ length: MAX_AREAS }, () => new THREE.Vector4()) },
      uDeckY: F(), uSeaY: F(), uAlt: F(2000), uRefrK: F(0), uLayerBaseY: F(-1e6), uLayerTau: F(30), uCloudSigma: F(0), uStarExt: F(1),
      uExposure: F(1), uGradMix: F(0), uHaze: F(0.3), uSeams: F(0),
      uTint: V(), uGradZen: V(), uGradHor: V(), uFogDome: V(), uFogReal: V(),
      uCloudCov: F(0.3), uCloudDen: F(0.8), uCloudAlt: F(1800),
      uOct: { value: Array.from({ length: 35 }, () => new THREE.Vector2()) }, uCloudColor: V(),
      uStarBright: F(1), uMilky: F(1), uTwinkle: F(1),
      uSunTint: V(), uMoonTint: V(), uSunScale: F(1), uSunInt: F(1), uMoonScale: F(1), uMoonGlow: F(1),
      uAurora: F(0), uAuroraSpeed: F(1), uAuroraA: V(), uAuroraB: V(),
      uGalPole: V(), uGalE1: V(), uGalE2: V(),
      uPxScale: F(1), uPixelRad: F(0.0014),
      uLutDome: { value: null }, uLutReal: { value: null },
      uSunRadDome: F(0.00465), uSunRadReal: F(0.00465), uMoonRadDome: F(0.0045), uMoonRadReal: F(0.0045),
      uSunVisDome: F(1), uSunVisReal: F(1), uOccDome: F(0), uOccReal: F(0),
      uShadowDome: { value: new THREE.Vector4() }, uShadowReal: { value: new THREE.Vector4() },
      uShadowRDome: { value: new THREE.Vector2(0.012, 0.021) }, uShadowRReal: { value: new THREE.Vector2(0.012, 0.021) },
      uMoonBrightDome: F(1), uMoonBrightReal: F(1),
      uEnvPass: F(0), uEnvGround: V(),
      uCalm: F(0), uScotopic: F(0), uEclPoleDome: V(), uEclPoleReal: V(),
      uFFogK: F(0), uFFogAbove: F(0), uFFogCol: V(),
      uIntro: F(1), uStarIntro: F(1), uLowSky: F(null), uLowInv: { value: new THREE.Vector2(1, 1) }, uZeroI: F(0)
    };
    return u;
  }

  _setGalacticFrame() {
    const T = skyTransformFor(this.starMode);
    const pole = v3(mul3(T, raDecToVec(GALACTIC_POLE.raDeg, GALACTIC_POLE.decDeg)));
    const gc = v3(mul3(T, raDecToVec(GALACTIC_CENTER.raDeg, GALACTIC_CENTER.decDeg)));
    this.uniforms.uGalPole.value.copy(pole);
    this.uniforms.uGalE1.value.copy(gc);
    // keep the band's handedness with the transform (a mirror flips it)
    this.uniforms.uGalE2.value.crossVectors(pole, gc).normalize();
  }

  _defines() {
    const q = this.quality;
    return { SKY_QUICK: 0, SKY_PASS: 0, SKY_PART: 0, SKY_STEPS: q.steps, SKY_LIGHT_STEPS: q.lightSteps, SKY_OCTAVES: q.octaves, SKY_CLOUDS: this._softClouds ? 0 : q.clouds ?? 2, AURORA_STEPS: q.auroraSteps, AURORA_MODE: q.aurora ?? 2, TWINKLE_MODE: q.twinkle ?? 2, SKY_OPTICS: q.optics ?? 2, SKY_NIGHTGLOW: q.nightGlow ?? 2 };
  }

  _buildLut() {
    const [w, h] = this.quality.lut;
    const mk = () => new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping
    });
    this.lutDome?.dispose(); this.lutReal?.dispose();
    this.lutDome = mk();
    this.lutReal = mk();
    this.uniforms.uLutReal.value = this.lutReal.texture;
    this.uniforms.uLutDome.value = this.lutDome.texture;
    if (!this.lutMaterial) {
      this.lutMaterial = new THREE.ShaderMaterial({
        name: 'AincradSkyViewLut',
        uniforms: { uLutSun: { value: new THREE.Vector3(0, 1, 0) }, uAlt: this.uniforms.uAlt, uLutTurb: { value: 1 }, uLutRayl: { value: 1 } },
        vertexShader: LUT_VERT, fragmentShader: LUT_FRAG,
        depthTest: false, depthWrite: false, toneMapped: false
      });
      this.lutScene = new THREE.Scene();
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.lutMaterial);
      quad.frustumCulled = false;
      this.lutScene.add(quad);
      this.lutCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    this.lutMaterial.defines = this._defines();
    this.lutMaterial.needsUpdate = true;
    this._lutKeys = new WeakMap();   // what each LUT target last showed (none yet: draw them)
  }

  _renderLut(target, sunDir, turb, rayl) {
    // the same sun, air and altitude draw the same picture: skip it. The sun moves ~0.004°/s on the
    // tower clock, so with the clock running it is redrawn about every 1.4 s instead of every frame
    // (1e-4 rad of sun is far below what the LUT resolves).
    const k = this._lutKeys?.get(target), alt = this.uniforms.uAlt.value;
    if (k && k.turb === turb && k.rayl === rayl && k.alt === alt &&
        Math.abs(k.x - sunDir[0]) < 1e-4 && Math.abs(k.y - sunDir[1]) < 1e-4 && Math.abs(k.z - sunDir[2]) < 1e-4) return;
    (this._lutKeys ||= new WeakMap()).set(target, { x: sunDir[0], y: sunDir[1], z: sunDir[2], turb, rayl, alt });
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const lu = this.lutMaterial.uniforms;
    lu.uLutSun.value.set(sunDir[0], sunDir[1], sunDir[2]);
    lu.uLutTurb.value = turb;
    lu.uLutRayl.value = rayl;
    r.setRenderTarget(target);
    r.render(this.lutScene, this.lutCamera);
    r.setRenderTarget(prev);
  }

  _buildSky() {
    const mat = (name, o = {}) => new THREE.ShaderMaterial({
      name, uniforms: this.uniforms, defines: this._defines(),
      vertexShader: SKY_VERT, fragmentShader: COMMON_GLSL + SKY_FRAG,
      side: THREE.BackSide, depthWrite: false, fog: false, ...o
    });
    // the full sky in two draws (SKY_PART): the real sky, then this floor's projection over it
    this.skyMaterial = mat('AincradSkyDome');
    this.skyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.skyMaterial);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -100;
    this.group.add(this.skyMesh);
    // blended over it (alpha w) but drawn with the opaque objects, right after the real sky and before
    // the floor's own: three.js's transmission pass (glass, water) sees only opaque objects
    this.skyProjMaterial = mat('AincradSkyProjection', {
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
    });
    this.skyProjMesh = new THREE.Mesh(this.skyMesh.geometry, this.skyProjMaterial);
    this.skyProjMesh.frustumCulled = false;
    this.skyProjMesh.renderOrder = -99;         // the quick sky (-101, transparent) fades out over both
    this.group.add(this.skyProjMesh);
    // what the image-based light captures (ENV_LAYER only): the quick sky's shader (SKY_QUICK 2,
    // opaque). Blurred into a small cube it is the same light, and the full shader, the costly one to
    // compile, is built once instead of twice (its render-target variant took as long as itself).
    this.skyEnvMaterial = mat('AincradSkyEnv');
    this.skyEnvMesh = new THREE.Mesh(this.skyMesh.geometry, this.skyEnvMaterial);
    this.skyEnvMesh.frustumCulled = false;
    this.skyEnvMesh.renderOrder = -100;
    this.skyEnvMesh.layers.set(ENV_LAYER);
    this.group.add(this.skyEnvMesh);
    this.skyQuickMaterial = mat('AincradSkyQuick', { transparent: true });   // fades out over the full sky
    this.skyQuickMesh = new THREE.Mesh(this.skyMesh.geometry, this.skyQuickMaterial);
    this.skyQuickMesh.frustumCulled = false;
    this.skyQuickMesh.renderOrder = -101;
    this.skyQuickMesh.visible = false;
    this.group.add(this.skyQuickMesh);
    // drawn where the floor draws its scene: the screen, or a render target of its own (its
    // post-processing). The sky's own targets (light, low-resolution image) use other meshes.
    this.skyQuickMesh.onAfterRender = (r) => {
      if (this._early && this._timing.earlyCompile == null) {   // did the first frame use the early shader?
        this._timing.earlyCompile = this._early.has(r.properties.get(this.skyQuickMaterial).currentProgram) ? 'hit' : 'miss';
        this._early = null;
      }
      const t = r.getRenderTarget();                    // the shaders to compile are for there
      if (t) this._drawSeen.target ??= t; else this._drawSeen.screen = true;
      // the compiling starts two frames later: the quick sky's frame is on the screen by then (a
      // compile in the browser's GPU process can hold up the frame before it)
      if (this._compileKick && !this._kickQueued) {
        this._kickQueued = true;
        nextFrame().then(nextFrame).then(() => { this._kickQueued = false; this._compileKick?.(); });
      }
      this._quickDrawn = true;
      this._timing.firstFrameMs ??= now() - this._t0;
    };
    this.skyMesh.onAfterRender = (r) => {
      this._drawnTo[r.getRenderTarget() ? 'target' : 'screen'] = true;
      this._timing.firstFrameMs ??= now() - this._t0;
      this._timing.fullFrameMs ??= now() - this._t0;
    };
    // skyScale < 1: the sky mesh only scales up a small image of the sky (SKY_PASS 2), drawn just
    // before it by the same shader (SKY_PASS 1) into a half-float target, once per frame and camera
    this.skyUpMaterial = mat('AincradSkyUpscale');
    this.skyLowMaterial = mat('AincradSkyLowRes', { depthTest: false });
    this.skyLowProjMaterial = mat('AincradSkyLowResProjection', { depthTest: false, transparent: true });
    this._lowScene = new THREE.Scene();
    for (const [m, order] of [[this.skyLowMaterial, 0], [this.skyLowProjMaterial, 1]]) {
      const mesh = new THREE.Mesh(this.skyMesh.geometry, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this._lowScene.add(mesh);
    }
    this._setSkyDefines();
    this.skyMesh.onBeforeRender = (r, scene, camera) => {
      if (this.skyMesh.material === this.skyUpMaterial) this._drawLowSky(r, camera);
    };
    this._applySkyScale();
  }

  // every sky material's defines: the tier's, plus what the material is
  _setSkyDefines() {
    const d = this._defines();
    for (const [m, extra] of [
      [this.skyMaterial, { SKY_PART: 1 }], [this.skyProjMaterial, { SKY_PART: 2 }],
      [this.skyQuickMaterial, { SKY_QUICK: 1 }], [this.skyEnvMaterial, { SKY_QUICK: 2 }],
      [this.skyUpMaterial, { SKY_PASS: 2 }],
      [this.skyLowMaterial, { SKY_PASS: 1, SKY_PART: 1 }], [this.skyLowProjMaterial, { SKY_PASS: 1, SKY_PART: 2 }]
    ]) { m.defines = { ...d, ...extra }; m.needsUpdate = true; }
  }

  // the full sky's meshes on or off (the projection's is off while the low-resolution image stands in)
  _showFullSky(on) {
    this.skyMesh.visible = on;
    // a projection that shows the real sky adds nothing: the real sky is drawn over the whole view
    this.skyProjMesh.visible = on && this.skyScale === 1 && !this.preset?.domeShowsReal;
  }

  /** Half-float colour targets can be drawn to (EXT_color_buffer_float / _half_float). */
  _halfFloatTargets() {
    const ext = this.renderer.extensions;
    return !!ext && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
  }

  /** The tier's skyScale: below 1 the sky mesh scales up a small image of the sky. */
  _applySkyScale() {
    const s = this.quality.skyScale ?? 1;
    this.skyScale = s < 1 && s > 0 && this._halfFloatTargets() ? s : 1;   // no half-float target: full resolution
    this.skyMesh.material = this.skyScale < 1 ? this.skyUpMaterial : this.skyMaterial;
    this._showFullSky(this.skyMesh.visible);
    if (this.skyScale === 1) { this._lowRT?.dispose(); this._lowRT = null; }
    this._lowKey = null;
  }

  _lowTarget(w, h) {
    if (!this._lowRT) {
      this._lowRT = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false
      });
    } else if (this._lowRT.width !== w || this._lowRT.height !== h) this._lowRT.setSize(w, h);
    return this._lowRT;
  }

  // inside the floor's render, just before the sky mesh draws (three.js keeps its render state
  // across a nested render, as for Reflector)
  _drawLowSky(r, camera) {
    const target = r.getRenderTarget();
    if (target?.isWebGLCubeRenderTarget) return;
    const size = target ? _lowSize.set(target.width, target.height) : r.getDrawingBufferSize(_lowSize);
    this.uniforms.uLowInv.value.set(1 / size.x, 1 / size.y);
    // once per renderer.render() and camera: a second pass of the same render (e.g. three.js'
    // transmission pass) reuses the image, its gl_FragCoord / size lands on the same spot
    if (this._lowRT && this._lowKey === r.info.render.frame + ':' + camera.uuid) return;
    const w = Math.max(1, Math.round(size.x * this.skyScale)), h = Math.max(1, Math.round(size.y * this.skyScale));
    const rt = this._lowTarget(w, h);
    this.uniforms.uLowSky.value = rt.texture;
    const autoClear = r.autoClear, autoReset = r.info.autoReset, xr = r.xr.enabled;
    r.autoClear = false;              // the sky covers every pixel
    r.info.autoReset = false;         // the floor's draw-call counts stay the frame's
    r.xr.enabled = false;
    r.setRenderTarget(rt);
    r.render(this._lowScene, camera);
    r.setRenderTarget(target);
    r.autoClear = autoClear; r.info.autoReset = autoReset; r.xr.enabled = xr;
    this._lowKey = r.info.render.frame + ':' + camera.uuid;   // render() counts frames, the nested one too
  }

  _buildStars() {
    // the materials stay while the quality tier (the defines) stays: a new catalogue only changes the
    // points, and a material in the middle of compiling is not thrown away
    const defKey = JSON.stringify(this._defines());
    if (this.starMeshes && this._starDefKey !== defKey) {
      for (const s of this.starMeshes) { this.lateGroup.remove(s); s.material.dispose(); }
      this.starMeshes = null;
    }
    this._starDefKey = defKey;
    const oldGeometry = this.starGeometry;
    const cat = getStarCatalog({ mode: this.starMode });
    this.catalog = cat;
    this._setGalacticFrame();
    const keep = [];
    for (let i = 0; i < cat.count; i++) if (cat.mag[i] <= this.quality.starMag) keep.push(i);
    const n = keep.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), info = new Float32Array(n * 2), tw = new Float32Array(n * 2);
    keep.forEach((i, j) => {
      for (let k = 0; k < 3; k++) { pos[j * 3 + k] = cat.pos[i * 3 + k]; col[j * 3 + k] = cat.rgb[i * 3 + k]; }
      info[j * 2] = cat.mag[i];
      tw[j * 2] = cat.twinkle[i * 2]; tw[j * 2 + 1] = cat.twinkle[i * 2 + 1];
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
    geo.setAttribute('aTw', new THREE.BufferAttribute(tw, 2));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.starGeometry = geo;
    if (this.starMeshes) for (const s of this.starMeshes) s.geometry = geo;
    oldGeometry?.dispose();
    this.starMeshes ||= [0, 1].map((mode) => {
      const mat = new THREE.ShaderMaterial({
        name: mode ? 'AincradStarsOpen' : 'AincradStarsProjection',
        uniforms: { ...this.uniforms, uMode: { value: mode } }, defines: this._defines(),
        vertexShader: COMMON_GLSL + STAR_VERT, fragmentShader: STAR_FRAG,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      pts.renderOrder = -90;
      this.lateGroup.add(pts);
      return pts;
    });
    this.starCount = n;
    this.starSource = cat.source;
    this._buildPlanets();
    if (this._lineSets) for (const [key, v] of this._lineSets) this.setConstellations(v.defs, { ...v.opts, key });
  }

  // the planets: the star shader on a few points of their own, placed from the tower clock
  _buildPlanets() {
    if (this.planetMeshes) for (const m of this.planetMeshes) this.lateGroup.remove(m);   // the materials are the stars'
    this.planetGeometry?.dispose();
    const n = PLANETS.length;
    const col = new Float32Array(n * 3), tw = new Float32Array(n * 2);
    PLANETS.forEach((name, i) => {
      const c = kelvinToLinearRGB(bvToKelvin(PLANET_FACTS[name].bv));
      for (let k = 0; k < 3; k++) col[i * 3 + k] = 1 + (c[k] - 1) * 0.7;
      tw[i * 2] = 2.0 + 0.5 * i; tw[i * 2 + 1] = 0.9 * i + 0.3;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aInfo', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    geo.setAttribute('aTw', new THREE.BufferAttribute(tw, 2));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.planetGeometry = geo;
    this.planetMeshes = this.starMeshes.map((stars) => {
      const pts = new THREE.Points(geo, stars.material);
      pts.name = 'AincradPlanets';
      pts.frustumCulled = false;
      pts.renderOrder = -89;
      this.lateGroup.add(pts);
      return pts;
    });
    this._planetMs = null;
  }

  _updatePlanets(ms) {
    if (this._planetMs != null && Math.abs(ms - this._planetMs) < 60000) return;   // ≤ 0.002° a minute
    this._planetMs = ms;
    const list = planetsState(ms);
    this.planetState = list;
    const pos = this.planetGeometry.attributes.position, info = this.planetGeometry.attributes.aInfo;
    list.forEach((pl, i) => {
      pos.setXYZ(i, pl.eq[0], pl.eq[1], pl.eq[2]);
      // the same magnitude limit as the stars of this quality tier (Neptune, ~7.8, only on high / medium)
      const shown = this._planetsOn && pl.mag <= this.quality.starMag;
      info.setXY(i, shown ? pl.mag : 99, pl.diameterArcsec);
    });
    pos.needsUpdate = true;
    info.needsUpdate = true;
  }

  /** Show or hide the planets (on by default). */
  setPlanets(on) {
    this._planetsOn = !!on;
    this._planetMs = null;
    if (this.ms != null) this._updatePlanets(this.ms);
  }
  get planetsOn() { return this._planetsOn; }

  _buildWeather() {
    const n = this.quality.weather, box = 70;
    let s = 0x5eed;
    const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    // rain: a streak per drop (two ends); snow: one point per flake (the same flakes, first ends only:
    // drawing both ends put every flake on screen twice)
    const pos = new Float32Array(n * 6), seed = new Float32Array(n * 8);
    const fPos = new Float32Array(n * 3), fSeed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = (rng() - 0.5) * box, y = (rng() - 0.5) * box, z = (rng() - 0.5) * box, sd = [rng(), rng(), rng()];
      for (let e = 0; e < 2; e++) { pos.set([x, y, z], (i * 2 + e) * 3); seed.set([sd[0], sd[1], sd[2], e], (i * 2 + e) * 4); }
      fPos.set([x, y, z], i * 3); fSeed.set([sd[0], sd[1], sd[2], 0], i * 4);
    }
    const mkGeo = (p, sd) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      return g;
    };
    const wu = {
      uCam: this.uniforms.uCam, uDomeH: this.uniforms.uDomeH, uPxScale: this.uniforms.uPxScale,
      uBox: { value: box }, uKind: { value: 0 }, uSpeed: { value: 1 }, uWTime: { value: 0 },
      uWColor: { value: new THREE.Vector3(1, 1, 1) }, uWIntensity: { value: 0 }
    };
    this.weatherUniforms = wu;
    const mat = new THREE.ShaderMaterial({ name: 'AincradWeather', uniforms: wu, vertexShader: WEATHER_VERT, fragmentShader: WEATHER_FRAG, transparent: true, depthWrite: false, fog: false });
    this.rain = new THREE.LineSegments(mkGeo(pos, seed), mat);
    this.snow = new THREE.Points(mkGeo(fPos, fSeed), mat);
    for (const o of [this.rain, this.snow]) { o.frustumCulled = false; o.visible = false; o.renderOrder = 10; this.lateGroup.add(o); }
  }

  _lineMaterial(color, opacity, useCel) {
    return new THREE.ShaderMaterial({
      uniforms: { uLineCel: this.uniforms.uCelReal, uRefrK: this.uniforms.uRefrK, uUseCel: { value: useCel ? 1 : 0 }, uLineColor: { value: new THREE.Color(color) }, uLineOpacity: { value: opacity } },
      vertexShader: SKYLINE_VERT, fragmentShader: SKYLINE_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    });
  }

  _buildOverlays() {
    // meteors: CPU-updated trail directions (world space), drawn as quads at infinity
    const n = MAX_METEORS, geo = new THREE.BufferGeometry();
    const info = new Float32Array(n * 4 * 2), idx = [];
    for (let i = 0; i < n; i++) {
      [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach(([side, end], v) => info.set([side, end], (i * 4 + v) * 2));
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3));
    geo.setAttribute('aOther', new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3));
    geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n * 4), 1));
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.meteorUniforms = { uViewport: { value: new THREE.Vector2(1, 1) }, uPxScale: this.uniforms.uPxScale,
      uFFogK: this.uniforms.uFFogK, uFFogAbove: this.uniforms.uFFogAbove, uFFogCol: this.uniforms.uFFogCol };
    const mat = new THREE.ShaderMaterial({
      name: 'AincradMeteors', uniforms: this.meteorUniforms, vertexShader: METEOR_VERT, fragmentShader: METEOR_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide
    });
    this.meteorMesh = new THREE.Mesh(geo, mat);
    this.meteorMesh.frustumCulled = false;
    this.meteorMesh.renderOrder = -80;
    this.lateGroup.add(this.meteorMesh);
    this.activeMeteors = [];
  }

  /**
   * Constellation lines: an optional aid. The sky never draws lines or names on its own;
   * a floor decides when to show them (a star-chart UI, a story scene) and calls
   * showConstellations(key, true). Names/labels are the floor's UI, not the sky's.
   * @param {Array} defs  constellation defs with stars[].hr and lines (see sky-core resolveConstellation)
   */
  setConstellations(defs, { key = 'default', visible = false, color = 0x7fe3ff, opacity = 0.55 } = {}) {
    this._lineSets = this._lineSets || new Map();
    this.constellationLines = this.constellationLines || new Map();
    this._lineSets.set(key, { defs, opts: { visible, color, opacity } });
    const old = this.constellationLines.get(key);
    if (old) { this.lateGroup.remove(old); old.geometry.dispose(); old.material.dispose(); }
    const cat = this.catalog;
    const pts = [], alpha = [];
    for (const d of defs) {
      const idx = d.stars.map((s) => cat.byHr.get(s.ref === 'POLE_STAR' ? POLE_STAR.hr : s.hr));
      for (const [a, b] of d.lines) {
        const ia = idx[a], ib = idx[b];
        if (ia == null || ib == null) continue;
        const A = [cat.pos[ia * 3], cat.pos[ia * 3 + 1], cat.pos[ia * 3 + 2]], B = [cat.pos[ib * 3], cat.pos[ib * 3 + 1], cat.pos[ib * 3 + 2]];
        // shorten each segment a little so the stars stay clean
        pts.push(...slerpDir(A, B, 0.06), ...slerpDir(A, B, 0.94));
        alpha.push(1, 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alpha, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const lines = new THREE.LineSegments(geo, this._lineMaterial(color, opacity, true));
    lines.frustumCulled = false;
    lines.renderOrder = -85;
    lines.visible = visible;
    this.lateGroup.add(lines);
    this.constellationLines.set(key, lines);
    return lines;
  }

  /** Show or hide a line set added with setConstellations(). */
  showConstellations(key, on = true) {
    const lines = this.constellationLines?.get(key);
    if (lines) lines.visible = on;
    const set = this._lineSets?.get(key);
    if (set) set.opts.visible = on;
  }

  /** 'aincrad' (the tower's sky) or 'earth' (the untouched real catalogue, to compare). */
  setStarMode(mode) {
    if (mode === this.starMode) return;
    this.starMode = mode;
    this._buildStars();
  }

  /** Switch floor preset (JSON object). Time keeps running. */
  setPreset(json) {
    const errs = validatePreset(json);
    if (errs.length) console.warn('[sky] preset', json?.id, errs.join('; '));
    // resolvePreset leaves out what it cannot use (a section that is not an object, an area without a
    // size), so nothing below reads a missing field; nothing is changed before it has returned
    const p = resolvePreset(json);
    this._presetJson = json;
    this.preset = p;
    const soft = p.clouds.style === 'soft';
    if (soft !== !!this._softClouds) {      // another shader (a compile, as with setQuality)
      this._softClouds = soft;
      if (this.skyMaterial) { this._setSkyDefines(); this._buildStars(); }
    }
    const u = this.uniforms;
    u.uDomeH.value = p.dome.heightM;
    u.uFeather.value = Math.max(1, p.dome.edgeFeatherM);
    // resolvePreset limits each centre coordinate and size. As a final check, only read values
    // this shape uses in its shader uniforms and leave it out if one cannot fit in a 32-bit float.
    const fitsFloat = (v) => typeof v === 'number' && Number.isFinite(Math.fround(v));
    const fitsGpu = (a) => {
      if (!fitsFloat(a.center?.[0]) || !fitsFloat(a.center?.[1])) return false;
      if (a.shape === 'disk') return fitsFloat(a.radiusM);
      if (a.shape === 'ring') return fitsFloat(a.innerM) && fitsFloat(a.outerM);
      return fitsFloat(a.size?.[0]) && fitsFloat(a.size?.[1]) && fitsFloat((a.rotationDeg ?? 0) * D2R);
    };
    const areas = p.dome.areas.filter(fitsGpu).slice(0, MAX_AREAS);
    // no look of its own: the projection is the real sky above, so the shaders see no dome at all
    // (no seam at its edge; blocked areas are the floor's own structure either way)
    u.uAreaCount.value = p.domeShowsReal ? 0 : areas.length;
    if (this.skyProjMesh && this.skyMesh.visible) this._showFullSky(true);
    areas.forEach((a, i) => {
      const kind = a.shape === 'disk' ? 1 : a.shape === 'ring' ? 2 : 3;
      u.uAreaA.value[i].set(kind, a.center[0], a.center[1], a.show === 'projection' ? 1 : 0);
      // the inner fade stays within half of the area's own half-width: a narrow ring or a skylight keeps
      // its full look along its middle (blocked areas get none: their edge is the floor's structure)
      if (kind === 1) u.uAreaB.value[i].set(a.radiusM, 0, 0, 0.5 * a.radiusM);
      else if (kind === 2) u.uAreaB.value[i].set(a.innerM, a.outerM, 0, 0.25 * (a.outerM - a.innerM));
      else u.uAreaB.value[i].set(a.size[0] / 2, a.size[1] / 2, (a.rotationDeg ?? 0) * D2R, 0.25 * Math.min(a.size[0], a.size[1]));
    });
    u.uDeckY.value = p.edge.layerTopY;
    u.uLayerBaseY.value = p.edge.layerBaseY;
    u.uLayerTau.value = CLOUD_LAYER.tau;
    u.uSeaY.value = p.edge.lowSeaY;
    u.uAlt.value = p.edge.altitudeM;
    u.uRefrK.value = this._refraction ? refractionScale(p.edge.altitudeM) : 0;
    u.uSeams.value = p.dome.seams;
    u.uExposure.value = p.atmosphere.exposure;
    u.uTint.value.copy(hexToLinear(p.atmosphere.tint));
    u.uHaze.value = p.fog.horizonHaze;
    u.uCloudCov.value = p.clouds.coverage;
    u.uCloudDen.value = p.clouds.density;
    u.uCloudAlt.value = p.clouds.altitudeM;
    u.uCloudColor.value.copy(hexToLinear(p.clouds.color));
    u.uStarBright.value = p.stars.brightness;
    u.uMilky.value = p.stars.milkyWay;
    u.uSunTint.value.copy(hexToLinear(p.sun.tint));
    u.uSunScale.value = p.sun.scale;
    u.uSunInt.value = p.sun.intensity;
    u.uMoonTint.value.copy(hexToLinear(p.moon.tint));
    u.uMoonScale.value = p.moon.scale;
    u.uMoonGlow.value = p.moon.glow;
    const au = p.specials.aurora;
    this._auroraBase = au ? au.intensity ?? 1 : 0;
    this._auroraNightOnly = au ? au.nightOnly !== false : true;
    u.uAuroraSpeed.value = au?.speed ?? 1;
    u.uAuroraA.value.copy(hexToLinear(au?.colorA || '#2dff9a'));
    u.uAuroraB.value.copy(hexToLinear(au?.colorB || '#b04dff'));
    // resolvePreset keeps a gradient only with a colour set that has a colour; checked again here, as
    // the lighting reads one every frame (a gradient of {} or only mix used to stop the frame loop, and
    // an empty set was drawn white). A set with one colour uses it for zenith and horizon.
    const g = p.atmosphere.gradient;
    const set = (c) => (c && (c.zenith || c.horizon) ? [hexToLinear(c.zenith || c.horizon), hexToLinear(c.horizon || c.zenith)] : null);
    const sets = g ? { day: set(g.day), dusk: set(g.dusk), night: set(g.night) } : null;
    const gradOn = !!(sets && (sets.day || sets.dusk || sets.night));
    u.uGradMix.value = gradOn ? g.mix ?? 0.4 : 0;
    this._grad = gradOn ? sets : null;
    // above the main layer the air is clean (aerosols stay under the cloud tops): deeper blue, less extinction
    this._turbReal = 1 - 0.7 * smoothstep(0, 4000, p.edge.aboveLayerM);
    u.uStarExt.value = 0.5 + 0.5 * this._turbReal;
    // the projection's air: a preset that leaves out atmosphere.turbidity gets the open sky's air at
    // this floor (cleaner above the layer), so a projection with no air of its own is the rim's colour.
    // (Before, 1 was filled in, which above the layer is hazier than the rim's ~0.3.)
    this._turbDome = json?.atmosphere?.turbidity == null ? this._turbReal : p.atmosphere.turbidity;
    this._domeAtmosphereDiffers = this._turbDome !== this._turbReal || p.atmosphere.rayleigh !== 1;
    const w = p.weather;
    this.rain.visible = w.type === 'rain' && w.intensity > 0 && p.hasProjection;
    this.snow.visible = w.type === 'snow' && w.intensity > 0 && p.hasProjection;
    this.weatherUniforms.uKind.value = w.type === 'rain' ? 1 : 2;
    this.weatherUniforms.uWIntensity.value = w.intensity;
    this._lightTimer = -1;
    this._envTimer = 0;
    this._floorWind = floorWindLayer(p);
    return p;
  }

  /**
   * Automatic quality for slow devices (off by default). Watches the real time between update()
   * calls (performance.now(), so the dt a floor passes does not matter) from the moment the full
   * sky is ready (not while it loads), in windows of 1.5 s (at least 8 frames), and steps the tier
   * down one at a time when the median frame is over the target for two windows in a row, or for
   * one when it is over twice the target (a phone at 10 FPS steps down 2.5 s after loading). After
   * 20 s of headroom it tries one tier up again, never above `maxTier` (default: the tier it starts
   * from, so it never upgrades past what detectQuality picked). A step up that turns slow again
   * within a minute ends the step-ups for this page. Frames over a second (a tab switch) and hidden
   * pages are ignored, single hitches do not move the median; after a change it waits 2 s (shader
   * compile). onChange(name, quality) lets the floor follow the tier, e.g.
   * renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatioCap)), shadows, post.
   * The frame time covers the whole floor, not just the sky: a floor whose own scene is the slow
   * part gains less. When the player picks a tier in the settings menu, call setAutoQuality(false).
   * @param {boolean} on
   * @param {{targetFps?: number, maxTier?: string, minTier?: string, onChange?: Function}} [o]
   */
  setAutoQuality(on = true, { targetFps = 50, maxTier = this.qualityName, minTier = 'minimal', onChange = null } = {}) {
    if (!on) { this._auto = null; return this.autoQuality; }
    const idx = (n) => Math.max(0, SKY_QUALITY_ORDER.indexOf(n));
    const maxIdx = idx(maxTier);
    this._auto = {
      budgetMs: 1000 / Math.max(1, targetFps), maxIdx, minIdx: Math.max(maxIdx, idx(minTier)), onChange,
      win: [], winS: 0, slow: 0, calmS: 0, settleS: 1, last: null, clockS: 0, upAtS: -Infinity, noMoreUp: false, log: []
    };
    return this.autoQuality;
  }
  /** Automatic quality state: { on, tier, budgetMs, maxTier, minTier, stepUpBlocked, log: [{ atS, from, to, medianMs }] }. */
  get autoQuality() {
    const a = this._auto;
    if (!a) return { on: false, tier: this.qualityName };
    return { on: true, tier: this.qualityName, budgetMs: a.budgetMs, maxTier: SKY_QUALITY_ORDER[a.maxIdx],
      minTier: SKY_QUALITY_ORDER[a.minIdx], stepUpBlocked: a.noMoreUp, log: a.log.map((e) => ({ ...e })) };
  }
  _autoQualityTick(now = performance.now()) {
    const a = this._auto;
    const ms = a.last == null ? null : now - a.last;
    a.last = now;
    if (!this._ready || ms == null || ms <= 0 || ms > 1000 || (typeof document !== 'undefined' && document.hidden)) return;
    a.clockS += ms / 1000;
    if (a.settleS > 0) { a.settleS -= ms / 1000; return; }
    a.win.push(ms);
    a.winS += ms / 1000;
    if (a.winS < 1.5 || a.win.length < 8) return;
    const winS = a.winS, n = a.win.length;
    const sorted = a.win.sort((x, y) => x - y), median = sorted[n >> 1], p90 = sorted[Math.floor(n * 0.9)];
    a.win = []; a.winS = 0;
    const cur = Math.max(0, SKY_QUALITY_ORDER.indexOf(this.qualityName));
    a.slow = median > a.budgetMs * 1.1 ? a.slow + 1 : 0;
    a.calmS = p90 < a.budgetMs * 0.9 ? a.calmS + winS : 0;
    let to = -1;
    if ((a.slow >= 2 || median > a.budgetMs * 2) && cur < a.minIdx) {
      to = cur + 1;
      if (a.clockS - a.upAtS < 60) a.noMoreUp = true;   // the last step up was one too many
    } else if (a.calmS >= 20 && cur > a.maxIdx && !a.noMoreUp) {
      to = cur - 1;
      a.upAtS = a.clockS;
    }
    if (to < 0) return;
    const from = this.qualityName, name = SKY_QUALITY_ORDER[to];
    a.log.push({ atS: +a.clockS.toFixed(1), from, to: name, medianMs: +median.toFixed(1) });
    a.slow = 0; a.calmS = 0; a.settleS = 2;
    this.setQuality(name);
    a.onChange?.(name, this.quality);
  }

  setQuality(name) {
    if (!SKY_QUALITY[name] || name === this.qualityName) return;
    this.qualityName = name;
    this.quality = SKY_QUALITY[name];
    this._buildLut();
    this._setSkyDefines();
    this._applySkyScale();
    this._buildStars();
    for (const o of [this.rain, this.snow]) this.lateGroup.remove(o);
    this.rain.geometry.dispose(); this.snow.geometry.dispose(); this.rain.material.dispose();
    this._buildWeather();
    this.setPreset(this._presetJson);
  }

  /**
   * Per-frame update.
   * @param {number} ms   tower clock (AincradClock.tick()), real epoch milliseconds
   * @param {number} dt   real seconds since last frame
   * @param {{previewSpeed?: number}} [o]  meteors are only drawn near real-time speed
   */
  update(ms, dt = 0.016, { previewSpeed = 1 } = {}) {
    if (this._auto) this._autoQualityTick();
    dt = Math.min(dt, 0.05);
    this._introTick(dt);
    this.elapsed = this._frozenElapsed ?? this.elapsed + dt;
    const u = this.uniforms;
    const p = this.preset;
    const st = skyState(ms, p, { refraction: this._refraction });
    this.state = st;
    this.ms = ms;
    u.uTime.value = this.elapsed;
    u.uCam.value.copy(this.camera.position);
    u.uFFogAbove.value = this.preset.fog.heightM != null ? Math.max(this.preset.fog.heightM - this.camera.position.y, 0) : 0;
    const db = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    u.uPxScale.value = db.y / 720;
    const lens = this.camera.isPerspectiveCamera ? this.camera.projectionMatrix.elements[5] : 1.73;      // 1 / tan(fov / 2); 1.73 = 60°
    u.uPixelRad.value = Math.min(Math.max(2 / (lens * db.y * this.skyScale), 1e-4), 0.02) || 0.0014;
    this.meteorUniforms.uViewport.value.set(db.x / 2, db.y / 2);

    // sky-frame directions (−Z north) → this floor's world (setNorth)
    u.uSunDome.value.copy(v3(this._w(st.dome.sun.dir)));
    u.uMoonDome.value.copy(v3(this._w(st.dome.moon.dir)));
    u.uSunReal.value.copy(v3(this._w(st.real.sun.dir)));
    u.uMoonReal.value.copy(v3(this._w(st.real.moon.dir)));
    u.uMoonIllumDome.value = st.dome.moon.illumination;
    u.uMoonIllumReal.value = st.real.moon.illumination;
    u.uCelDome.value.fromArray(this._wm(st.dome.celestial));
    u.uCelReal.value.fromArray(this._wm(st.real.celestial));
    const eclPole = (t, C) => { const e = obliquityDeg(t) * D2R; return v3(this._w(mul3(C, [0, -Math.sin(e), Math.cos(e)]))); };
    u.uEclPoleReal.value.copy(eclPole(ms, st.real.celestial));
    u.uEclPoleDome.value.copy(st.sameMoment ? u.uEclPoleReal.value : eclPole(st.dome.time.ms, st.dome.celestial));
    // the angular edge fade only where dome and rim show one moment: a locked or shifted hour is a
    // different sky on purpose, and its edge keeps edgeFeatherM alone
    u.uFadeK.value = st.sameMoment ? p.dome.edgeFadeDeg * D2R : 0;
    this._setEclipseUniforms(st.real, 'Real');
    this._setEclipseUniforms(st.dome, 'Dome');
    const nightOf = (s) => Math.max(1 - smoothstep(-0.16, 0.06, s.sun.dir[1]), eclipseDark(s));
    const fadeOf = (s) => Math.max(1 - smoothstep(-0.2, 0.02, s.sun.dir[1]), eclipseDark(s));
    u.uNightDome.value = nightOf(st.dome);
    u.uNightReal.value = nightOf(st.real);
    u.uStarFadeDome.value = fadeOf(st.dome);
    u.uStarFadeReal.value = fadeOf(st.real);
    u.uAurora.value = this._auroraBase * (this._auroraNightOnly ? u.uNightDome.value : 1);

    // clouds move with the wind of the tower clock (same clouds on every floor at the same moment)
    this._updateWind(ms);
    this._updateCloudFog();
    // the sky's own rain and snow: reducing flicker slows them to 0.3, like the near-weather module's
    // reduceMotion. A frozen animation keeps them still, so screenshots repeat.
    const wRate = this._comfort.reduceFlicker ? 0.3 : 1;
    this._wTime = this._frozenElapsed != null ? this._frozenElapsed * wRate : (this._wTime ?? 0) + dt * wRate;
    this.weatherUniforms.uWTime.value = this._wTime;

    // sky-view LUTs: the real sky always; the projection's only when there is one and it differs
    this._renderLut(this.lutReal, this._w(st.real.sun.dir), this._turbReal, 1);
    const shareLut = !p.hasProjection || p.domeShowsReal || (st.sameMoment && !this._domeAtmosphereDiffers);
    if (!shareLut) this._renderLut(this.lutDome, this._w(st.dome.sun.dir), this._turbDome, p.atmosphere.rayleigh);
    u.uLutDome.value = shareLut ? this.lutReal.texture : this.lutDome.texture;

    this._updatePlanets(ms);
    this._updateMeteors(ms, previewSpeed);
    for (const kind in this._seasonal) if (this._seasonal[kind].on) this._updateSeasonal(kind);

    this._lightTimer -= dt;
    const jumped = this._lightMs == null || Math.abs(ms - this._lightMs) > LIGHT_JUMP_MS;
    if (this._lightTimer <= 0 || jumped) {
      this._lightTimer = this.lightingInterval;
      this._lightMs = ms;
      this._updateLight(st);
      if (jumped) this._envTimer = 0;
    }

    if (this._fogOverride || this._fogScale) this._updateFog(dt);   // a fade runs every frame; otherwise the lighting tick is enough

    this._envTimer -= dt;
    if (this._envTimer <= 0 && this._envWanted && this.environmentEnabled && this.quality.envSize && this._ready && this._envReady) {
      this._envTimer = this.quality.envEvery;
      this._updateEnvironment();
    }
  }

  /**
   * Recompute the floor lighting (sky.lighting, used by applyLighting) for the current moment
   * right now, instead of at the next lighting tick; the environment map too, unless
   * { environment: false }. Call it after update() when you set the clock and need the light
   * of that exact moment in the same frame (e.g. a fixed reference time for a test shot).
   * Before the first update() it just makes the next update() compute the lighting.
   */
  refreshLighting({ environment = true } = {}) {
    this._lightTimer = this.lightingInterval;
    if (!this.state) { this._lightTimer = -1; return this.lighting; }
    this._lightMs = this.ms;
    this._updateLight(this.state);
    if (environment && this._envWanted && this.environmentEnabled && this.quality.envSize && this._ready && this._envReady) {
      this._envTimer = this.quality.envEvery;
      this._updateEnvironment();
    }
    return this.lighting;
  }

  /**
   * How often update() recomputes the floor lighting, in real seconds (default 0.1;
   * 0 = every frame). A jump of the tower clock of more than 5 minutes always recomputes it.
   */
  setLightingInterval(seconds) {
    this.lightingInterval = Math.max(0, Number(seconds) || 0);
    this._lightTimer = Math.min(this._lightTimer, this.lightingInterval);
  }

  /**
   * Capture the live sky (projection and open sky as seen from the camera, the floor's ground
   * below) into a small cube map and prefilter it with PMREM: the floor's image-based light.
   */
  _updateEnvironment() {
    const size = this.quality.envSize, r = this.renderer, u = this.uniforms;
    if (!size) return null;   // this tier has no image-based light
    if (!this.envCube || this.envCube.width !== size) {
      this.envCube?.dispose();
      this.envCube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
      this.cubeCamera = new THREE.CubeCamera(0.5, 1000, this.envCube);
      this.cubeCamera.layers.set(ENV_LAYER);
      this.pmrem = this.pmrem || new THREE.PMREMGenerator(r);
      // PMREMGenerator sizes its output (and its blur passes) only when it allocates one: reusing the
      // old target at another cube size drew a 32 cube into a 64 layout. A new size gets a new target.
      this.envRT?.dispose(); this.envRT = null;
    }
    const g = this.lighting.hemiGround;
    u.uEnvGround.value.set(g.r * 0.5, g.g * 0.5, g.b * 0.5);
    u.uEnvPass.value = 1;
    this.cubeCamera.position.copy(this.camera.position);
    const bg = this.scene.background;
    this.scene.background = null;
    this.cubeCamera.update(r, this.scene);
    this.scene.background = bg;
    u.uEnvPass.value = 0;
    this.envRT = this.pmrem.fromCubemap(this.envCube.texture, this.envRT);
    this.envTexture = this.envRT.texture;
    (this._ownEnv ||= new WeakSet()).add(this.envTexture);
    return this.envTexture;
  }

  // ── this floor's north ───────────────────────────────────────────────────
  /**
   * Tell the sky where true north is in this floor's world, if the floor was built with another
   * north than the shared one (−Z). Degrees from −Z toward +X, seen from above: 0 = −Z north
   * (default), 90 = +X north, 180 = +Z north. Sun, moon, stars, wind and the floor light all turn
   * with it. (Rotating sky.group does nothing: the sky is drawn from directions, not a mesh pose.)
   */
  setNorth(deg) {
    this.northDeg = Number(deg) || 0;
    const t = this.northDeg * D2R, c = Math.cos(t), s = Math.sin(t);
    this._R = this.northDeg ? [c, 0, s, 0, 1, 0, -s, 0, c] : null;   // column-major: x→(c,0,s), z→(−s,0,c)
    this._lightTimer = -1;
    this._envTimer = 0;
  }
  _w(v) { return this._R ? mul3(this._R, v) : v; }
  _wm(C) {
    if (!this._R) return C;
    const R = this._R, o = new Array(9);
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = R[r] * C[c * 3] + R[3 + r] * C[c * 3 + 1] + R[6 + r] * C[c * 3 + 2];
    return o;
  }

  // ── player display settings (comfort / accessibility) ─────────────────────
  /**
   * Star twinkle strength, 0..1 (1 = realistic scintillation, 0 = steady stars). A player
   * setting: floors expose it in their settings menu. Ignored while reduceFlicker is on.
   */
  setTwinkle(x) {
    this._comfort.twinkle = Math.min(1, Math.max(0, Number(x) || 0));
    this._applyComfort();
  }
  /**
   * One switch for photosensitive / motion-sensitive players: no star twinkle (brightness or
   * colour), slow aurora shimmer, soft meteors that fade in and out (at most two in any second), rain
   * and snow at 0.3 of their speed, a still dither pattern. true / false is the player's choice. 'auto' (the default) turns it on while the
   * system asks for reduced motion (prefers-reduced-motion) or <body> has class `still` (the shared
   * menu's 減少動態效果, docs/shared/aincrad-ui), and keeps following both as they change.
   */
  setReduceFlicker(on) {
    const auto = on === 'auto';
    this._comfort.reduceFlickerAuto = auto;
    this._comfort.reduceFlicker = auto ? prefersStillSky() : !!on;
    if (auto) this._watchMotionPrefs();
    this._applyComfort();
  }
  /** For reduceFlicker 'auto': follow the system setting and <body class="still"> as they change. */
  _watchMotionPrefs() {
    if (this._motionWatch) return;
    const sync = () => {
      if (this._disposed || !this._comfort.reduceFlickerAuto) return;
      const on = prefersStillSky();
      if (on !== this._comfort.reduceFlicker) { this._comfort.reduceFlicker = on; this._applyComfort(); }
    };
    const mq = typeof matchMedia === 'function' ? matchMedia(REDUCED_MOTION) : null;
    mq?.addEventListener?.('change', sync);
    const body = typeof document !== 'undefined' ? document.body : null;
    const mo = body && typeof MutationObserver === 'function' ? new MutationObserver(sync) : null;
    mo?.observe(body, { attributes: true, attributeFilter: ['class'] });
    this._motionWatch = () => { mq?.removeEventListener?.('change', sync); mo?.disconnect(); };
  }
  /** Purkinje night-vision shift (default on). */
  setNightVision(on) {
    this._comfort.nightVision = !!on;
    this._applyComfort();
  }
  /** Current player display settings. */
  get comfort() { return { ...this._comfort }; }
  _applyComfort() {
    const c = this._comfort, u = this.uniforms;
    u.uTwinkle.value = c.reduceFlicker ? 0 : c.twinkle;
    u.uCalm.value = c.reduceFlicker ? 1 : 0;
    if (!c.nightVision) u.uScotopic.value = 0;
    else if (this.lighting.scotopic != null) u.uScotopic.value = this.lighting.scotopic;
  }

  /**
   * Hold the sky's animation time (star twinkle, aurora shimmer, dither, rain and snow) at
   * `seconds`, or resume it with null. Everything else already follows the tower clock (sun,
   * moon, stars, clouds and wind, meteors), so with the clock held too every frame is the same:
   * for screenshots and regression tests. Floors should not need it in play.
   */
  freezeAnimation(seconds = 0) {
    this._frozenElapsed = seconds == null ? null : Number(seconds) || 0;
    if (this._frozenElapsed != null) this.elapsed = this._frozenElapsed;
  }

  /**
   * Turn the sky's image-based light on or off (applyLighting then sets or clears scene.environment).
   * It is built only for a floor that uses it: the first applyLighting({ scene }) or
   * setEnvironment(true) starts it. Call setEnvironment(true) before precompile() to have it
   * compiled behind the loading screen too.
   */
  setEnvironment(on) {
    this.environmentEnabled = !!on;
    this._envTimer = 0;
    if (on) this._wantEnvironment();
  }

  /**
   * Atmospheric refraction on (default) or off: the sun, moon, stars and constellation lines stand
   * up to ~½° higher near the horizon (less on higher floors, whose air is thinner), the sun rises
   * a few minutes earlier and a disc on the horizon looks flattened. The floor lighting follows.
   */
  setRefraction(on) {
    this._refraction = !!on;
    this.uniforms.uRefrK.value = this._refraction ? refractionScale(this.preset.edge.altitudeM) : 0;
    this._lightMs = null;   // the next update() recomputes the floor light
  }
  get refraction() { return this._refraction; }

  /**
   * Take over the floor's fog for a story or weather event: `density` (FogExp2, as fog.density;
   * fogDensityForVisibility() converts from metres) replaces the preset's fog.density or
   * fog.densityCurve, fading over `fadeS` seconds (in log density, so visibility changes evenly).
   * null hands the fog back to the preset, fading the same way. Weather fog still adds on top, and
   * inside the main cloud layer the cloud's own fog stays the lower bound.
   */
  setFogOverride(density, { fadeS = 0 } = {}) {
    const to = density == null ? null : Math.min(Math.max(Number(density) || 0, 0), FOG_DENSITY_MAX);
    if (to == null && !this._fogOverride) return;
    const from = this._fogBase ?? (this.state ? fogDensityAt(this.preset, this.ms, { scale: this._fogScaleNow ?? 1 }) : to ?? 0);
    this._fogOverride = { from, to, fadeS: Math.max(0, Number(fadeS) || 0), t: 0 };
    if (this.state) this._updateFog(0);
  }
  /** The fog density a setFogOverride() is heading for, or null when the preset sets the fog. */
  get fogOverride() { return this._fogOverride ? this._fogOverride.to : null; }

  /**
   * Keep the shape of the floor's fog (fog.densityCurve: its rise and fall through the day, or the
   * static fog.density) and scale its strength: density × `scale` (0 = no floor fog, 2 = twice as
   * dense, visibility halved), fading over `fadeS` seconds (in log terms, as setFogOverride). null
   * (or 1) goes back to the preset's strength, fading the same way. A setFogOverride() density wins
   * while it is set, and hands the fog back to the scaled curve. Weather fog and the main cloud
   * layer's own fog are not scaled. For a floor whose fog comes in levels (light, medium, dense) that
   * should keep the curve's daily rhythm.
   */
  setFogScale(scale, { fadeS = 0 } = {}) {
    const n = Number(scale);
    const to = scale == null || !Number.isFinite(n) ? 1 : Math.min(Math.max(n, 0), 1000);
    if (to === 1 && !this._fogScale) return;
    const from = this._fogScaleNow ?? 1;
    this._fogScale = { from, to, fadeS: Math.max(0, Number(fadeS) || 0), t: 0, now: from };
    if (this.state) this._updateFog(0);
  }
  /** The fog strength a setFogScale() is heading for (1 = the preset's own). */
  get fogScale() { return this._fogScale ? this._fogScale.to : 1; }

  _updateFog(dt) {
    const p = this.preset;
    const s = this._fogScale;
    if (s) {
      s.t += dt;
      s.now = fogFade(s.from, s.to, s.t, s.fadeS);
      if (s.t >= s.fadeS && s.to === 1) this._fogScale = null;
    }
    this._fogScaleNow = s ? s.now : 1;
    const preset = fogDensityAt(p, this.ms, { scale: this._fogScaleNow });
    let base = preset;
    const o = this._fogOverride;
    if (o) {
      o.t += dt;
      base = fogFade(o.from, o.to ?? preset, o.t, o.fadeS);
      if (o.t >= o.fadeS && o.to == null) this._fogOverride = null;
    }
    this._fogBase = base;
    let density = base;
    if (p.weather.type === 'fog') density += 0.004 * p.weather.intensity;
    if (p.weather.type === 'snow') density += 0.0012 * p.weather.intensity;
    if (p.weather.type === 'rain') density += 0.0008 * p.weather.intensity;
    this.lighting.fogDensity = this._fogFloor != null ? Math.max(density, this._fogFloor) : density;
    // a fog layer fog.heightM deep also veils the sky, stars and meteors above the floor
    const u = this.uniforms;
    u.uFFogK.value = p.fog.heightM != null ? density : 0;
    const fc = this.lighting.fogColor;
    u.uFFogCol.value.set(fc.r, fc.g, fc.b);
  }

  /**
   * Wind offsets for the cloud layers at tower moment `ms`. Features move WITH the wind, so the
   * noise is sampled at position − displacement; each octave's offset is reduced modulo the
   * noise period here, in double precision.
   */
  _updateWind(ms) {
    const fl = this._floorWind || (this._floorWind = floorWindLayer(this.preset));
    const toWorld = (d) => { const w = this._w([d[0], 0, d[1]]); return [w[0], w[2]]; };
    const dF = toWorld(windDisplacementM(ms, fl)), dD = toWorld(windDisplacementM(ms, WIND_LAYERS.deck)), dS = toWorld(windDisplacementM(ms, WIND_LAYERS.sea));
    this._deckDisp = dD;
    const oct = this.uniforms.uOct.value, P = 289;
    const wrap = (v) => ((v % P) + P) % P;
    const layer = (L, x, z) => {
      for (let k = 0; k < 5; k++) {
        oct[L * 5 + k].set(wrap(x), wrap(z));
        const nx = 2.03 * (0.8 * x - 0.6 * z), nz = 2.03 * (0.6 * x + 0.8 * z);   // the fbm octave transform (GLSL mat2 is column-major)
        x = nx; z = nz;
      }
    };
    layer(0, -dF[0] / 1900, -dF[1] / 1900);
    layer(1, -dD[0] / 6000, -dD[1] / 6000 * 0.35);
    layer(2, -dD[0] / 2600, -dD[1] / 2600);
    layer(3, -dS[0] / 9000, -dS[1] / 9000);
    layer(4, -dS[0] / 9000 * 0.23, -dS[1] / 9000 * 0.23);
    layer(5, -dF[0] / 1900 * 4.3, -dF[1] / 1900 * 4.3);          // the finer edges move with the shapes they tear
    layer(6, -dD[0] / 6000 * 3.5, -dD[1] / 6000 * 0.35 * 7);
    this.wind = { floor: windAt(ms, fl), deck: windAt(ms, WIND_LAYERS.deck), sea: windAt(ms, WIND_LAYERS.sea) };
  }

  /**
   * Inside the main cloud layer: visibility at the camera from its depth in the layer, with
   * occasional clearings as the air mass drifts by (deterministic in the tower clock).
   */
  _updateCloudFog() {
    const e = this.preset.edge, y = this.camera.position.y;
    const depth = Math.min(y - e.layerBaseY, e.layerTopY - y);
    if (depth <= 0) { this.uniforms.uCloudSigma.value = 0; this._cloudVisM = Infinity; return; }
    const x = this._deckDisp ? this._deckDisp[0] : 0;
    const ph = 0.5 + 0.5 * Math.sin(TAU_JS * x / 9100) * Math.sin(TAU_JS * x / 3700 + 1.3);
    const clearing = 1 + 5 * smoothstep(0.8, 0.97, ph);
    this._cloudVisM = cloudVisibilityM(depth) * clearing;
    this.uniforms.uCloudSigma.value = 3.912 / this._cloudVisM;
  }

  /** Sun/moon sizes and eclipse geometry of one sky ('Real' or 'Dome') into the shader. */
  _setEclipseUniforms(s, k) {
    const u = this.uniforms, sol = s.eclipse?.solar, lun = s.eclipse?.lunar;
    u['uSunRad' + k].value = s.sun.radiusRad;
    u['uMoonRad' + k].value = s.moon.radiusRad;
    u['uSunVis' + k].value = eclipseSun(s);
    u['uOcc' + k].value = sol ? 1 : 0;
    if (lun) {
      const d = this._w(mul3(s.celestial, lun.shadowEq));
      u['uShadow' + k].value.set(d[0], d[1], d[2], 1);
      u['uShadowR' + k].value.set(lun.umbraRad, lun.penumbraRad);
      u['uMoonBright' + k].value = lun.moonBrightness;
    } else {
      u['uShadow' + k].value.w = 0;
      u['uMoonBright' + k].value = 1;
    }
  }

  _updateMeteors(ms, previewSpeed) {
    const geo = this.meteorMesh.geometry;
    const pos = geo.attributes.position.array, oth = geo.attributes.aOther.array, al = geo.attributes.aAlpha.array;
    al.fill(0);
    const night = this.uniforms.uStarFadeReal.value;
    if (Math.abs(previewSpeed) <= 4 && night > 0.05) {
      const calm = this._comfort.reduceFlicker;
      let list = meteorsBetween(ms, ms, { rateScale: this.meteorRateScale });
      // reducing flicker: only the first meteor of each slot of one REAL second (tower seconds × the
      // preview speed: at 4× a slot is 4 tower seconds), so even sped up no more than two brighten in
      // any second of the player's time
      if (calm) {
        const slotMs = 1000 * Math.max(1, Math.ceil(Math.abs(previewSpeed)));
        list = list.filter((m) => m.id === this._firstMeteorIn(Math.floor(m.startMs / slotMs), slotMs));
      }
      list = list.slice(0, MAX_METEORS);
      const C = this._wm(this.state.real.celestial);
      list.forEach((m, i) => {
        const t = (ms - m.startMs) / m.durationMs;
        if (t < 0 || t > 1) return;
        const head = mul3(C, slerpDir(m.from, m.to, t));
        const tail = mul3(C, slerpDir(m.from, m.to, Math.max(0, t - 0.35)));
        // a quick flare-up; when reducing flicker a smooth fade in and out (no sudden start)
        const env = calm ? Math.sin(Math.PI * t) ** 2 : Math.sin(Math.PI * Math.min(1, t * 1.2));
        const b = Math.pow(10, -0.4 * (m.mag - 1)) * env * night;
        for (let v = 0; v < 4; v++) {
          const isHead = v >= 2, k = i * 4 + v;
          pos.set(isHead ? head : tail, k * 3);
          oth.set(isHead ? tail : head, k * 3);
          al[k] = Math.min(calm ? 0.6 : 3, b * 1.6) * (this._meteorT ?? 1);   // softer, no bright flashes when reducing flicker; × behind the cloud layer
        }
      });
      this.activeMeteors = list;
    } else this.activeMeteors = [];
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aOther.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
  }

  /**
   * The Christmas sleigh: from 12-24 00:00 to 12-26 24:00 tower time (UTC+9) a small silhouette crosses
   * the far sky every few minutes, behind the floor's terrain and buildings. On by default; false leaves
   * it out. It goes by the real time, not the clock given to update(), and does not appear while
   * reduceFlicker is on or the animation is frozen. `now` is for tests: a function that returns the
   * moment to use instead (ms), e.g. setSleigh(true, () => jstToMs(2026, 12, 24, 20)); with it the sleigh
   * shows on a frozen animation too, for screenshots.
   */
  setSleigh(on, now = Date.now) { this._setSeasonal('sleigh', on, now); }

  /**
   * The New Year fireworks: ten minutes all round the far sky from midnight tower time (UTC+9) on 1 January,
   * behind the floor's terrain and buildings, the same show on every floor. On by default; false leaves them
   * out. The real time, reduceFlicker, a frozen animation and `now` work as in setSleigh(), e.g.
   * setFireworks(true, () => jstToMs(2027, 1, 1) + 5000).
   */
  setFireworks(on, now = Date.now) { this._setSeasonal('fireworks', on, now); }

  _setSeasonal(kind, on, now) {
    const x = this._seasonal[kind];
    x.on = !!on; x.now = now; x.minute = null;
    if (!on) this._dropSeasonal(x);
  }
  _dropSeasonal(x) { x.shown?.dispose(); x.shown = null; }
  // out of season this is one look at the time and, whenever the minute is another one (also after a
  // sleep or a clock set back), at the date: so `due` always holds for this very moment
  _updateSeasonal(kind) {
    const x = this._seasonal[kind], { due, load } = SEASONAL[kind];
    try {
      const now = x.now(), minute = Math.floor(now / 60000);
      if (minute !== x.minute) {
        x.minute = minute;
        x.due = due(now);
        if (!x.due) this._dropSeasonal(x);
      }
      if (this._comfort.reduceFlicker || (this._frozenElapsed != null && x.now === Date.now)) { x.shown?.hide(); return; }
      if (x.due && !x.shown && !x.loading) {
        const over = () => this._disposed || !x.on || !due(x.now());   // turned off, or past, meanwhile
        x.loading = load().then(async (create) => {
          if (over()) return;
          const made = create(THREE, this);
          try {
            await this._compileExtra(made.mesh);
            if (over()) return;
            this.lateGroup.add(made.mesh);
            x.shown = made;
          } finally { if (x.shown !== made) made.dispose(); }
        }).catch((err) => this._seasonalFailed(kind, err)).finally(() => { x.loading = null; });
      }
      x.shown?.update(now);
    } catch (err) { this._seasonalFailed(kind, err); }
  }
  // An extra comes while the floor is being played: its shader is built in the browser's compile
  // threads before it is first drawn, so no frame waits for it (without them: on its first draw).
  async _compileExtra(mesh) {
    const r = this.renderer, mats = new Set();
    if (!r.compile || !this._parallelCompile()) return;
    const prev = r.getRenderTarget(), { screen, target: other } = this._drawnTo ?? {};
    // for where the sky is drawn by now; not drawn yet: where the loading took it to be
    const targets = screen || other ? [screen && null, other && this.lutReal].filter((t) => t !== false) : this._compiledFor ?? this._drawTargets();
    try {
      for (const target of targets) {
        r.setRenderTarget(target && this.lutReal);                      // any render target stands for the floor's own
        for (const m of r.compile(mesh, this.camera, this.scene)) mats.add(m);
      }
    } finally { r.setRenderTarget(prev); }
    await this._whenCompiled(mats);
  }
  // an extra: whatever goes wrong with it, the sky goes on without it
  _seasonalFailed(kind, err) {
    const x = this._seasonal[kind];
    x.on = false;
    try { this._dropSeasonal(x); } catch { x.shown = null; }
    console.warn(`[sky] ${SEASONAL[kind].what} left out:`, err);
  }

  /** Id of the earliest meteor starting in slot `slot` of `slotMs` (shown alone when reducing flicker). */
  _firstMeteorIn(slot, slotMs = 1000) {
    const key = slot + ':' + slotMs + ':' + this.meteorRateScale, memo = (this._meteorSlots ??= new Map());
    if (!memo.has(key)) {
      let first = null;
      for (const m of meteorsBetween(slot * slotMs, slot * slotMs + slotMs, { rateScale: this.meteorRateScale })) {
        if (Math.floor(m.startMs / slotMs) === slot && (!first || m.startMs < first.startMs)) first = m;
      }
      if (memo.size > 16) memo.clear();
      memo.set(key, first?.id);
    }
    return memo.get(key);
  }

  _sunLightFor(s, turb, rayl) {
    const T = sunTransmittance(s.sun.dir, { altitude: this.preset.edge.altitudeM, turbidity: turb, rayleigh: rayl });
    const h = smoothstep(-0.03, 0.04, s.sun.dir[1]);
    return new THREE.Vector3(T[0] * h, T[1] * h, T[2] * h);
  }
  _ambientFor(s, turb, rayl, exposure) {
    const z = skyRadiance([0, 1, 0], s.sun.dir, { altitude: this.preset.edge.altitudeM, turbidity: turb, rayleigh: rayl, steps: 8, lightSteps: 4 });
    const k = eclipseSkyScale(s);
    z[0] *= k; z[1] *= k; z[2] *= k;
    const night = Math.max(1 - smoothstep(-0.16, 0.06, s.sun.dir[1]), eclipseDark(s));
    const moon = Math.max(0, smoothstep(-0.1, 0.3, s.moon.dir[1])) * s.moon.illumination * eclipseMoon(s);
    return new THREE.Vector3(z[0] * exposure + (0.006 + 0.012 * moon) * night, z[1] * exposure + (0.010 + 0.022 * moon) * night, z[2] * exposure + (0.020 + 0.045 * moon) * night);
  }
  _horizonFor(s, turb, rayl, exposure) {
    const opt = { altitude: this.preset.edge.altitudeM, turbidity: turb, rayleigh: rayl, steps: 8, lightSteps: 4 };
    const acc = [0, 0, 0];
    for (const da of [0, 90, 180, 270]) {
      const el = 4 * D2R, az = (s.sun.az + da) * D2R;
      const r = skyRadiance([Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)], s.sun.dir, opt);
      for (let k = 0; k < 3; k++) acc[k] += r[k] / 4;
    }
    const night = Math.max(1 - smoothstep(-0.16, 0.06, s.sun.dir[1]), eclipseDark(s));
    const k = eclipseSkyScale(s) * exposure;
    return new THREE.Vector3(acc[0] * k + 0.011 * night, acc[1] * k + 0.018 * night, acc[2] * k + 0.04 * night);
  }

  _updateLight(st) {
    const u = this.uniforms, p = this.preset, at = p.atmosphere;
    const tr = this._turbReal;
    u.uSunLightReal.value.copy(this._sunLightFor(st.real, tr, 1));
    u.uSunLightDome.value.copy(this._sunLightFor(st.dome, this._turbDome, at.rayleigh));
    u.uAmbReal.value.copy(this._ambientFor(st.real, tr, 1, 1));
    u.uAmbDome.value.copy(this._ambientFor(st.dome, this._turbDome, at.rayleigh, at.exposure));

    if (this._grad) {
      const g = this._grad, y = st.dome.sun.dir[1];
      const day = g.day || g.dusk || g.night, dusk = g.dusk || day, night = g.night || dusk;
      const tDusk = 1 - smoothstep(0.05, 0.3, y), tNight = 1 - smoothstep(-0.16, 0.02, y);
      u.uGradZen.value.copy(day[0]).lerp(dusk[0], tDusk).lerp(night[0], tNight);
      u.uGradHor.value.copy(day[1]).lerp(dusk[1], tDusk).lerp(night[1], tNight);
    }

    let fogReal = this._horizonFor(st.real, tr, 1, 1);
    // the main cloud layer: what the real sky's light becomes on this floor (Strata Acts VI–VIII)
    const e = p.edge, sunA = u.uSunLightReal.value, ambA = u.uAmbReal.value;
    const sy = Math.max(st.real.sun.dir[1], 0) * eclipseSun(st.real);
    const Lo = new THREE.Vector3(sunA.x * sy * 0.9 + ambA.x * 1.5, sunA.y * sy * 0.9 + ambA.y * 1.5, sunA.z * sy * 0.9 + ambA.z * 1.5).multiply(new THREE.Vector3(0.86, 0.89, 0.95));
    const tdiff = (tau) => 1 / (1 + 0.1125 * tau);
    let realKey = 1, realAmb = ambA, realDensity = null;
    if (e.regime === 'below') {
      // a high, broken layer (~35% gaps): mostly fair with partial cloud, not an overcast
      const gap = CLOUD_LAYER.gapShare;
      const under = Lo.clone().multiplyScalar(tdiff(CLOUD_LAYER.tau));
      fogReal = fogReal.clone().lerp(under.clone().multiplyScalar(1.05), 0.3);
      realKey = gap + (1 - gap) * 0.15;                                        // sun through gaps and thin cloud, on average
      realAmb = ambA.clone().multiplyScalar(gap).add(under.clone().multiplyScalar(0.7 * (1 - gap)));
    } else if (e.regime === 'inside') {
      const tauAbove = CLOUD_LAYER.tau * e.layerTopY / (e.layerTopY - e.layerBaseY);
      fogReal = Lo.clone().multiplyScalar(tdiff(tauAbove));                  // the cloud's own light, brighter near the top
      realKey = Math.exp(-tauAbove / Math.max(sy, 0.1));
      realAmb = fogReal.clone().multiplyScalar(0.8);
      realDensity = 1.73 / Math.max(this._cloudVisM || 1500, 1);             // FogExp2: ~5% contrast at the visibility
    }
    this._meteorT = e.regime === 'below' ? CLOUD_LAYER.gapShare : e.regime === 'inside' ? Math.exp(-3.912 * e.layerTopY / Math.max(this._cloudVisM || 1500, 1)) : 1;
    u.uFogReal.value.copy(fogReal);
    let fogDome = this._horizonFor(st.dome, this._turbDome, at.rayleigh, at.exposure);
    if (this._grad) fogDome.lerp(u.uGradHor.value, u.uGradMix.value);
    if (p.fog.color) fogDome = hexToLinear(p.fog.color).multiplyScalar(st.dome.sun.dir[1] > -0.1 ? 1 : 0.6);
    fogDome.multiply(u.uTint.value);
    u.uFogDome.value.copy(fogDome);

    // lighting hand-off for floor geometry
    const litDome = st.lit === st.dome && p.hasProjection;
    const lit = st.lit;
    const sunL = litDome ? u.uSunLightDome.value : u.uSunLightReal.value.clone().multiplyScalar(realKey);
    const amb = litDome ? u.uAmbDome.value : realAmb;
    const fog = litDome ? fogDome : fogReal;
    const sunUp = Math.max(0, lit.sun.dir[1]) * eclipseSun(lit);
    const night = Math.max(1 - smoothstep(-0.16, 0.06, lit.sun.dir[1]), eclipseDark(lit));
    const L = this.lighting;
    L.sunDir.copy(v3(this._w(lit.sun.dir)));
    L.night = night;
    const moonUp = smoothstep(-0.02, 0.1, lit.moon.dir[1]) * (0.25 + 0.75 * lit.moon.illumination) * eclipseMoon(lit);
    const tint = litDome ? hexToLinear(p.sun.tint) : new THREE.Vector3(1, 1, 1);
    const cloudDim = litDome ? 1 - 0.75 * Math.min(1, p.clouds.coverage * p.clouds.density) : 1;
    if ((lit.sun.dir[1] > -0.02 && eclipseDark(lit) < 0.5) || moonUp < 0.01) {
      L.isMoon = false;
      const sd = v3(this._w(lit.sun.dir));
      L.keyDir.copy(sd.y < 0.02 ? sd.setY(0.02).normalize() : sd);
      L.keyColor.setRGB(sunL.x * tint.x, sunL.y * tint.y, sunL.z * tint.z);
      L.keyIntensity = 3.2 * smoothstep(-0.02, 0.06, lit.sun.dir[1]) * cloudDim * (litDome ? p.sun.intensity : 1) * eclipseSun(lit);
    } else {
      L.isMoon = true;
      L.keyDir.copy(v3(this._w(lit.moon.dir)));
      const mt = litDome ? hexToLinear(p.moon.tint) : new THREE.Vector3(1, 1, 1);
      L.keyColor.setRGB(0.55 * mt.x, 0.65 * mt.y, 0.95 * mt.z);
      L.keyIntensity = 0.35 * moonUp * night * (0.5 + 0.5 * cloudDim) * Math.min(2, litDome ? p.moon.glow : 1);
    }
    L.hemiSky.setRGB(amb.x * 3.0 + 0.03, amb.y * 3.0 + 0.035, amb.z * 3.0 + 0.05);
    L.hemiGround.setRGB(sunL.x * sunUp * 0.25 + amb.x * 0.6 + 0.01, sunL.y * sunUp * 0.22 + amb.y * 0.6 + 0.01, sunL.z * sunUp * 0.18 + amb.z * 0.6 + 0.012);
    if (!litDome && e.regime === 'above') {   // the white sea of cloud below throws light back up
      const k = 0.3 * Math.exp(-e.aboveLayerM / 6000);
      L.hemiGround.r += sunA.x * sy * k; L.hemiGround.g += sunA.y * sy * k; L.hemiGround.b += sunA.z * sy * k;
    }
    L.hemiIntensity = 1.0;
    L.fogColor.setRGB(fog.x, fog.y, fog.z);
    this._fogFloor = !litDome ? realDensity : null;
    this._updateFog(0);
    // dark adaptation: 1 = scotopic (rods only). From the real horizontal illuminance (lux):
    // twilight sun ~400 lx at sunset, ~3 at −6°, ~0.008 at −12°, ~0.0007 at −18°; full moon
    // ~0.25 lx, quarter ~0.03; starlight + airglow ~0.0007. Photopic above ~3 lx, scotopic below ~0.01.
    L.illuminanceLux = horizontalLux(lit);
    L.scotopic = 1 - smoothstep(-2.0, 0.5, Math.log10(L.illuminanceLux));
    u.uScotopic.value = this._comfort.nightVision ? L.scotopic : 0;
    this.weatherUniforms.uWColor.value.set(
      L.hemiSky.r * 0.8 + L.keyColor.r * L.keyIntensity * 0.2,
      L.hemiSky.g * 0.8 + L.keyColor.g * L.keyIntensity * 0.2,
      L.hemiSky.b * 0.8 + L.keyColor.b * L.keyIntensity * 0.2
    );
  }

  /**
   * Push the current sky light into a floor's lights and fog. Pass `scene` to also get the
   * sky's image-based light (scene.environment, refreshed every quality.envEvery seconds);
   * the hemisphere light then only keeps envHemiShare of its strength.
   */
  applyLighting({ sun, hemi, fog, scene, distance = 300, target } = {}) {
    const L = this.lighting;
    if (scene && this.environmentEnabled) this._wantEnvironment();
    const env = scene && this.environmentEnabled && this.quality.envSize ? this.envTexture : null;
    if (scene) {
      if (env) {
        // remember what the floor had (an HDRI, or nothing) the first time the sky takes over
        if (!this._isOwnEnv(scene.environment)) (this._envPrev ||= new Map()).set(scene, { env: scene.environment, intensity: scene.environmentIntensity });
        scene.environment = env; scene.environmentIntensity = this.envIntensity;
      } else if (this._isOwnEnv(scene.environment)) this._restoreEnv(scene);
    }
    if (sun) {
      const t = target || sun.target.position;
      sun.position.copy(t).addScaledVector(L.keyDir, distance);
      sun.color.copy(L.keyColor);
      sun.intensity = L.keyIntensity;
      sun.target.updateMatrixWorld();
    }
    if (hemi) { hemi.color.copy(L.hemiSky); hemi.groundColor.copy(L.hemiGround); hemi.intensity = L.hemiIntensity * (env ? this.envHemiShare : 1); }
    if (fog) { fog.color.copy(L.fogColor); if ('density' in fog) fog.density = L.fogDensity; }
  }

  /** Screen position (NDC) of a tower-equatorial direction, for labels. null if behind. */
  projectEq(eq) {
    const d = v3(this._w(mul3(celestialMatrix(this.ms), eq)));
    const p = d.multiplyScalar(1000).add(this.camera.position).project(this.camera);
    return p.z < 1 ? p : null;
  }

  /** Short human-readable summary of the moment (for HUDs). */
  describe() {
    const s = this.state;
    if (!s) return {};
    const hhmm = (t) => `${String(t.hh).padStart(2, '0')}:${String(t.mm).padStart(2, '0')}`;
    return {
      floor: this.preset.floor, act: this.preset.act,
      iso: s.real.time.iso, realTime: hhmm(s.real.time), domeTime: hhmm(s.dome.time),
      locked: this.preset.time.lock != null, offsetHours: this.preset.time.offsetHours || 0,
      domeDayShift: Math.round((Date.UTC(s.dome.time.year, s.dome.time.month - 1, s.dome.time.day) - Date.UTC(s.real.time.year, s.real.time.month - 1, s.real.time.day)) / 86400000),
      hasProjection: !!this.preset.hasProjection, aincradDay: s.real.time.aincradDay,
      sunAz: s.lit.sun.az, sunEl: s.lit.sun.el, sunTrueEl: s.lit.sun.trueEl ?? s.lit.sun.el,
      moonPhase: s.real.moon.phase, moonIllum: s.real.moon.illumination,
      meteors: s.meteors.map((m) => `${m.zh} ${Math.round(m.rate)}/h`), meteorsNow: this.activeMeteors.length,
      eclipse: describeEclipse(s.real.eclipse),
      floorAltitudeM: this.preset.edge.floorAltitudeM, atmosphereAltitudeM: this.preset.edge.altitudeM,
      fogDensity: this.lighting.fogDensity, fogVisibilityM: fogVisibilityM(this.lighting.fogDensity),
      fogFrom: this._fogOverride ? 'override' : this.preset.fog.densityCurve?.length ? 'curve' : 'density',
      fogScale: this._fogScaleNow ?? 1,
      planets: !this._planetsOn || !this.planetState ? [] : this.planetState
        .map((pl) => (this._refraction ? apparentBody(pl, this.preset.edge.altitudeM) : pl))
        .filter((pl) => pl.el > 0)
        .map((pl) => ({ name: pl.name, zh: pl.zh, az: pl.az, el: pl.el, mag: pl.mag })),
      deckY: this.preset.edge.highDeckY, slabThicknessM: floorStack().slabThicknessM
    };
  }

  _isOwnEnv(t) { return !!t && !!this._ownEnv?.has(t); }
  // give a scene back the environment it had before the sky's (only while it still shows the sky's)
  _restoreEnv(scene) {
    const prev = this._envPrev?.get(scene);
    scene.environment = prev ? prev.env : null;
    if (prev) scene.environmentIntensity = prev.intensity;
    this._envPrev?.delete(scene);
  }

  dispose() {
    this._disposed = true;                     // loading stops: nothing compiles or allocates any more
    LIVE_SKIES.delete(this._liveRef);          // and data that arrives later is not handed to it
    for (const s of new Set([this.scene, ...(this._envPrev?.keys() || [])])) if (this._isOwnEnv(s.environment)) this._restoreEnv(s);
    this._motionWatch?.(); this._motionWatch = null;
    this.setSleigh(false); this.setFireworks(false);
    this._compileKick = null;
    this.lutDome.dispose(); this.lutReal.dispose(); this.lutMaterial.dispose();
    this.envCube?.dispose(); this.envRT?.dispose(); this.pmrem?.dispose();
    this._lowRT?.dispose();
    for (const m of [this.skyMaterial, this.skyUpMaterial, this.skyLowMaterial, this.skyLowProjMaterial]) m.dispose();
    this.scene.remove(this.group);
    this.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
  }
}
