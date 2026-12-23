// Pure rules for the shared character outline: no DOM, no three.js.

// width: line width in screen pixels at `near`; near/far: metres where the width starts and ends fading;
// minScale: width share left at `far`; beyond `cull` the hull is hidden; rate: fade speed per second;
// maxMeshes: hull meshes per character (each costs one extra draw call).
export const DEFAULTS = Object.freeze({ width: 2.5, near: 6, far: 30, minScale: .35, cull: 45, rate: 7, maxMeshes: 4 });

// Device levels. Phone keeps fewer hulls and stops earlier; off draws nothing.
export const LEVELS = Object.freeze({
  desktop: Object.freeze({}),
  phone: Object.freeze({ maxMeshes: 1, far: 18, cull: 24, minScale: .5 }),
  off: Object.freeze({ maxMeshes: 0, cull: 0 }),
});

export function levelConfig(level = 'desktop', overrides = {}) {
  const base = LEVELS[level];
  if (!base) throw new Error(`unknown outline level: ${level}`);
  return Object.freeze({ ...DEFAULTS, ...base, ...overrides });
}

// Pixel width at a camera distance; 0 means hidden.
export function widthAt(distance, width, cfg = DEFAULTS) {
  if (!(width > 0) || !(distance < cfg.cull)) return 0;
  if (distance <= cfg.near) return width;
  if (distance >= cfg.far) return width * cfg.minScale;
  const t = (distance - cfg.near) / (cfg.far - cfg.near);
  return width * (1 - t * (1 - cfg.minScale));
}

// Clip-space step for a screen-pixel width. Normalized device coordinates span 2 units across the view,
// so one CSS pixel is 2 / viewW (not 1 / viewW). Using CSS size keeps the width the same on any devicePixelRatio.
export function clipStep(px, viewW, viewH) {
  if (!(viewW > 0) || !(viewH > 0)) return [0, 0];
  return [2 * px / viewW, 2 * px / viewH];
}

// Moves alpha toward 1 when on, toward 0 when off.
export function approach(alpha, on, dt, rate = DEFAULTS.rate) {
  const next = alpha + (on ? 1 : -1) * dt * rate;
  return next < 0 ? 0 : next > 1 ? 1 : next;
}

// Picks up to `limit` meshes, largest vertex count first, so phone keeps the body rather than an accessory.
export function pickMeshes(meshes, limit, size = m => m.geometry?.attributes?.position?.count ?? 0) {
  if (limit <= 0) return [];
  return meshes.map((m, i) => [m, size(m), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, limit).map(e => e[0]);
}
