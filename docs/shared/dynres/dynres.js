// Dynamic resolution: lowers render scale only while frames stay slow, then restores it.
// Pure ES module: no DOM, no three.js. The floor applies the scale (e.g. renderer.setPixelRatio).

// window: sample window (ms); high/low: p90 frame-time thresholds (ms);
// recover: calm time before stepping back up (ms); step: scale change; floor/max: scale bounds.
// rates: common display refresh rates (Hz); a window running at one of them counts as calm,
// so vsync-capped screens (frames never under ~16.7 ms at 60 Hz) can still step back up.
// pause: a single frame longer than this (ms) is a stall (load, tab switch), not slowness.
// backoff: max multiplier on recover after a step up is undone quickly (stops see-sawing).
export const DEFAULTS = Object.freeze({
  window: 1000, high: 18, low: 12, recover: 3000, step: .1, floor: .6, max: 1,
  rates: Object.freeze([30, 60, 90, 120, 144, 165, 240]), pause: 500, backoff: 8,
});

// URL switch helper: `?dynres=0` turns it off, anything else (or absent) keeps it on.
export function enabled(param) {
  return param !== '0';
}

const p90 = times => {
  const sorted = [...times].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * .9)] ?? 0;
};

// Refresh interval (ms) the window is pinned to, or 0. The fastest frames sit on vsync,
// so the minimum is matched (within 5%) against the known refresh rates.
export function refreshInterval(times, rates = DEFAULTS.rates) {
  const fastest = Math.min(...times);
  for (const hz of rates ?? []) if (Math.abs(fastest - 1000 / hz) <= 1000 / hz * .05) return 1000 / hz;
  return 0;
}

const isCalm = (value, times, cfg) => {
  if (value < cfg.low) return true;
  const frame = refreshInterval(times, cfg.rates);
  return frame > 0 && value < cfg.high && value <= frame * 1.1;
};

export function createState(now = 0, cfg = DEFAULTS) {
  return { scale: cfg.max, samples: [], since: now, calm: null, raised: null, backoff: 1 };
}

// state: {scale, samples:[[t,ms]], since, calm}; returns the same object with updated scale.
export function step(state, now, ms, cfg = DEFAULTS) {
  cfg = { ...DEFAULTS, ...cfg };
  if (cfg.pause && ms > cfg.pause) {
    state.samples.length = 0; state.since = now; state.calm = null;
    return state;
  }
  state.samples.push([now, ms]);
  while (state.samples.length && now - state.samples[0][0] > cfg.window) state.samples.shift();
  if (now - state.since < cfg.window) return state;
  const times = state.samples.map(s => s[1]);
  const value = p90(times);
  if (value > cfg.high) {
    state.calm = null;
    if (state.scale > cfg.floor) {
      // Undoing a fresh step up: wait longer before the next try.
      const quick = state.raised != null && now - state.raised <= cfg.recover;
      state.backoff = quick ? Math.min(cfg.backoff || 1, (state.backoff ?? 1) * 2) : 1;
      state.raised = null;
      state.scale = Math.max(cfg.floor, +(state.scale - cfg.step).toFixed(2));
      state.since = now;
      state.samples.length = 0;
    }
  } else if (isCalm(value, times, cfg)) {
    state.calm ??= now;
    if (state.scale < cfg.max && now - state.calm >= cfg.recover * (state.backoff ?? 1)) {
      state.scale = Math.min(cfg.max, +(state.scale + cfg.step).toFixed(2));
      state.since = now;
      state.calm = now;
      state.raised = now;
      state.samples.length = 0;
    }
  } else state.calm = null;
  return state;
}

// apply(scale) is called only when the scale changes. Pass `now` to start from a known clock.
export function createDynres({ on = true, apply = () => {}, now, ...options } = {}) {
  const cfg = { ...DEFAULTS, ...options };
  const start = now ?? globalThis.performance?.now?.() ?? 0;
  const state = createState(start, cfg);
  return {
    get scale() { return state.scale; },
    on,
    config: cfg,
    sample(t, ms) {
      if (!on) return;
      const before = state.scale;
      step(state, t, ms, cfg);
      if (state.scale !== before) apply(state.scale);
    },
    // Call after pause, tab switch or loading so the stall is not counted as slow frames.
    reset(t) { state.samples.length = 0; state.since = t; state.calm = null; },
  };
}
