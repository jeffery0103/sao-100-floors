// Water surface settings and timing. No three.js, no DOM: runs in node.
// Colours are [r,g,b] in 0..1 (linear). Distances are metres.

// deep/shallow: body colour by depth. foam: foam colour. sky: reflected sky tint.
// depthFull: depth where the colour is fully deep. foamDepth: foam band width at the shore.
// waveScale: ripple size (bigger = longer ripples). waveSpeed: ripple speed. waveHeight: vertex swell (0 = flat).
// ripple: normal strength. fresnel: sky reflection at grazing angles. glint: sun highlight power.
// alpha: [shallow, deep] opacity. phone: true drops the fine ripple layer.
export const DEFAULTS = Object.freeze({
  deep: [0.008, 0.057, 0.069], shallow: [0.035, 0.22, 0.16], foam: [0.16, 0.24, 0.21], sky: [0.56, 0.7, 0.78],
  depthFull: 4.5, foamDepth: 0.5, waveScale: 1, waveSpeed: 1, waveHeight: 0,
  ripple: 0.06, fresnel: 0.6, glint: 180, alpha: [0.82, 0.96], phone: false,
});

// Starting points. Floors override any field.
export const PRESETS = Object.freeze({
  // Floor 24 harbour lake: dark green-teal, wide foam line, small swell.
  harbor: Object.freeze({ deep: [0.008, 0.057, 0.069], shallow: [0.035, 0.22, 0.16], foam: [0.16, 0.24, 0.21],
    sky: [0.56, 0.7, 0.78], depthFull: 2.2, foamDepth: 0.6, waveScale: 1, waveSpeed: 1, waveHeight: 0.08,
    ripple: 0.07, fresnel: 0.69, glint: 180, alpha: [0.85, 0.97] }),
  // Still reed shallows: lighter, almost no swell.
  reed: Object.freeze({ deep: [0.02, 0.09, 0.08], shallow: [0.08, 0.24, 0.17], foam: [0.2, 0.26, 0.2],
    sky: [0.6, 0.72, 0.76], depthFull: 1.2, foamDepth: 0.3, waveScale: 0.6, waveSpeed: 0.5, waveHeight: 0,
    ripple: 0.035, fresnel: 0.6, glint: 220, alpha: [0.7, 0.92] }),
  // Floor 85 grotto lake: clear blue, gentle ripples.
  grotto: Object.freeze({ deep: [0.006, 0.06, 0.13], shallow: [0.03, 0.16, 0.18], foam: [0.85, 0.95, 0.92],
    sky: [0.75, 0.88, 0.95], depthFull: 4.5, foamDepth: 0.6, waveScale: 1.4, waveSpeed: 1.2, waveHeight: 0,
    ripple: 0.06, fresnel: 0.4, glint: 120, alpha: [0.82, 0.96] }),
});

const COLOURS = ['deep', 'shallow', 'foam', 'sky'];

// Merge DEFAULTS < preset < overrides and check every field. Throws on bad input.
export function resolveWater(preset, overrides = {}) {
  let base = {};
  if (typeof preset === 'string') {
    if (!PRESETS[preset]) throw new Error(`unknown water preset: ${preset}`);
    base = PRESETS[preset];
  } else if (preset) base = preset;
  const out = { ...DEFAULTS, ...base, ...overrides };
  for (const k of COLOURS) {
    const c = out[k];
    if (!Array.isArray(c) || c.length !== 3 || c.some(v => !(v >= 0 && v <= 1))) throw new Error(`water ${k} must be [r,g,b] in 0..1`);
    out[k] = [...c];
  }
  for (const k of ['depthFull', 'foamDepth', 'waveScale', 'glint'])
    if (!(out[k] > 0)) throw new Error(`water ${k} must be > 0`);
  for (const k of ['waveSpeed', 'waveHeight', 'ripple', 'fresnel'])
    if (!(out[k] >= 0)) throw new Error(`water ${k} must be >= 0`);
  if (!Array.isArray(out.alpha) || out.alpha.length !== 2 || out.alpha.some(v => !(v >= 0 && v <= 1))) throw new Error('water alpha must be [shallow, deep] in 0..1');
  out.alpha = [...out.alpha];
  out.phone = Boolean(out.phone);
  return out;
}

// Shader time. Wraps so float32 sines stay smooth in long sessions; the wrap is a multiple of 2*PI
// scaled by every frequency used in the shader (all are multiples of 0.01), so it is seamless.
export const TIME_WRAP = 200 * Math.PI * 100;
export const MAX_STEP = 0.1;

// paused frames keep the surface still; long frames (tab switch) are capped at MAX_STEP.
export function createWaterClock({ speed = 1, start = 0 } = {}) {
  let t = start;
  return {
    get time() { return t; },
    step(dt, paused = false) {
      if (paused || !(dt > 0)) return t;
      t = (t + Math.min(dt, MAX_STEP) * speed) % TIME_WRAP;
      return t;
    },
    reset(v = 0) { t = v; },
  };
}

// Per-vertex water depth for the `depth` attribute. positions: flat xyz array; level: water height;
// groundAt(x,z): ground height. out: optional Float32Array to reuse.
// Negative depth means dry ground: the shader hides it, so the waterline follows the bank.
export function fillDepth(positions, level, groundAt, out) {
  const n = Math.floor(positions.length / 3);
  const d = out && out.length >= n ? out : new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = (level - groundAt(positions[i * 3], positions[i * 3 + 2]));
  return d;
}

// How shallow/deep/foam mix at one depth; mirrors the shader so floors can test or reuse it (e.g. wading).
export function shoreMix(depth, cfg) {
  depth = Math.max(0, depth);
  const s = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  return { deep: s(0, cfg.depthFull, depth), foam: 1 - s(0, cfg.foamDepth, depth) };
}
