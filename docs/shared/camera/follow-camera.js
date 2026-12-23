// Shared third-person follow camera: spring arm that stays out of walls and out of large bodies (bosses).
// Pure vector math on {x,y,z}; no three.js import. A THREE.Vector3 / PerspectiveCamera works wherever {x,y,z} is read or written.

const EPS = 1e-9;
const v = (x = 0, y = 0, z = 0) => ({ x, y, z });
const sub = (a, b) => v(a.x - b.x, a.y - b.y, a.z - b.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a) => Math.hypot(a.x, a.y, a.z);
const P = (p) => (Array.isArray(p) ? v(p[0], p[1], p[2]) : p);

// Ray vs axis-aligned box {min,max}, grown by `pad`. Distance of entry, or Infinity. Starting inside returns Infinity (left alone).
export function rayBox(origin, dir, far, box, pad = 0) {
  const mn = P(box.min), mx = P(box.max);
  let t0 = -Infinity, t1 = Infinity, inside = true;
  for (const k of ['x', 'y', 'z']) {
    const lo = mn[k] - pad, hi = mx[k] + pad, o = origin[k], d = dir[k];
    if (o < lo || o > hi) inside = false;
    if (Math.abs(d) < EPS) { if (o < lo || o > hi) return Infinity; continue; }
    let a = (lo - o) / d, b = (hi - o) / d;
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return Infinity;
  }
  if (inside || t1 < 0 || t0 < 0 || t0 > far) return Infinity;
  return t0;
}

// Ray vs sphere. Same conventions as rayBox.
export function raySphere(origin, dir, far, c, r) {
  const oc = sub(origin, c), b = dot(oc, dir), cc = dot(oc, oc) - r * r;
  if (cc < 0) return Infinity;
  const disc = b * b - cc;
  if (disc < 0 || b > 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t >= 0 && t <= far ? t : Infinity;
}

// Ray vs capsule {a,b,radius} (segment a-b swept by radius), grown by `pad`.
export function rayCapsule(origin, dir, far, cap, pad = 0) {
  const a = P(cap.a), b = cap.b ? P(cap.b) : a, r = cap.radius + pad;
  const ab = sub(b, a), ao = sub(origin, a), abab = dot(ab, ab);
  if (abab < EPS) return raySphere(origin, dir, far, a, r);
  // Inside test: distance from origin to segment.
  const s = Math.max(0, Math.min(1, dot(ao, ab) / abab));
  const near = v(a.x + ab.x * s - origin.x, a.y + ab.y * s - origin.y, a.z + ab.z * s - origin.z);
  if (dot(near, near) < r * r) return Infinity;
  let best = Infinity;
  // Infinite cylinder part.
  const abd = dot(ab, dir), abo = dot(ab, ao);
  const A = abab - abd * abd, B = abab * dot(ao, dir) - abo * abd, C = abab * dot(ao, ao) - abo * abo - r * r * abab;
  if (A > EPS) {
    const disc = B * B - A * C;
    if (disc >= 0) {
      const t = (-B - Math.sqrt(disc)) / A, y = abo + t * abd;
      if (t >= 0 && t <= far && y > 0 && y < abab) best = t;
    }
  }
  return Math.min(best, raySphere(origin, dir, far, a, r), raySphere(origin, dir, far, b, r));
}

// Nearest hit over simple shapes: {boxes:[{min,max}], capsules:[{a,b,radius}], bodies:[{capsules:[...]}]}.
export function castShapes(origin, dir, far, shapes = {}, pad = 0) {
  let best = Infinity;
  for (const box of shapes.boxes ?? []) best = Math.min(best, rayBox(origin, dir, far, box, pad));
  for (const cap of shapes.capsules ?? []) best = Math.min(best, rayCapsule(origin, dir, far, cap, pad));
  for (const body of shapes.bodies ?? []) for (const cap of body.capsules ?? []) best = Math.min(best, rayCapsule(origin, dir, far, cap, pad));
  return best;
}

export const DEFAULTS = Object.freeze({
  distance: 4.5,      // wanted arm length (m)
  height: 1.6,        // pivot height above the player's feet
  minDistance: 0.35,  // never closer than this
  wallGap: 0.25,      // stay this far in front of a wall hit
  bodyMargin: 0.3,    // extra radius around registered bodies
  probeRadius: 0.2,   // fake sphere-cast: rays are also fired from offsets of this size
  easeOut: 4,         // 1/s, how fast it grows back when clear
  follow: 12,         // 1/s, pivot smoothing; 0 = snap
  fadeStart: 1.2,     // player opacity starts dropping below this arm length
  fadeEnd: 0.5,       // and is 0 at this length
});

// Wanted arm length along unit `dir` from `pivot`, given an optional mesh caster `cast(origin,dir,far)` and simple shapes.
export function clearDistance(pivot, dir, want, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const hit = (from) => Math.min(
    o.cast ? o.cast(from, dir, want) : Infinity,
    castShapes(from, dir, want, { boxes: o.boxes, capsules: o.capsules }),
    castShapes(from, dir, want, { bodies: o.bodies }, o.bodyMargin),
  );
  let wall = hit(pivot);
  if (o.probeRadius > 0) {
    // Cheap sphere-cast: four parallel rays offset perpendicular to dir.
    const up = Math.abs(dir.y) > 0.95 ? v(1, 0, 0) : v(0, 1, 0);
    let s = v(dir.y * up.z - dir.z * up.y, dir.z * up.x - dir.x * up.z, dir.x * up.y - dir.y * up.x);
    const sl = len(s) || 1; s = v(s.x / sl, s.y / sl, s.z / sl);
    const u = v(s.y * dir.z - s.z * dir.y, s.z * dir.x - s.x * dir.z, s.x * dir.y - s.y * dir.x);
    for (const [ax, k] of [[s, 1], [s, -1], [u, 1], [u, -1]]) {
      const r = o.probeRadius * k;
      wall = Math.min(wall, hit(v(pivot.x + ax.x * r, pivot.y + ax.y * r, pivot.z + ax.z * r)));
    }
  }
  if (wall === Infinity) return want;
  return Math.max(o.minDistance, Math.min(want, wall - o.wallGap));
}

// Player opacity for a given arm length (1 = fully visible).
export function fadeFor(armLength, opts = {}) {
  const { fadeStart, fadeEnd } = { ...DEFAULTS, ...opts };
  if (armLength >= fadeStart) return 1;
  if (armLength <= fadeEnd) return 0;
  return (armLength - fadeEnd) / (fadeStart - fadeEnd);
}

const damp = (rate, dt) => (rate > 0 ? 1 - Math.exp(-rate * dt) : 1);

// Stateful follow camera. Call update() once per frame, then copy position/lookAt to the render camera.
export function createFollowCamera(options = {}) {
  const o = { ...DEFAULTS, ...options, boxes: [...(options.boxes ?? [])], capsules: [...(options.capsules ?? [])], bodies: [...(options.bodies ?? [])] };
  const state = { pivot: null, arm: o.distance, position: v(), lookAt: v(), opacity: 1, blocked: false };
  return {
    state,
    options: o,
    setOptions(patch) { Object.assign(o, patch); },
    addBlocker(shape) { (shape.min ? o.boxes : o.capsules).push(shape); return shape; },
    addBody(body) { o.bodies.push(body); return body; },
    removeBody(body) { const i = o.bodies.indexOf(body); if (i >= 0) o.bodies.splice(i, 1); },
    clearBlockers() { o.boxes.length = 0; o.capsules.length = 0; },
    // target: player feet {x,y,z}; yaw/pitch in radians (yaw 0 = camera behind on +z, pitch>0 looks down).
    update(target, yaw, pitch, dt, out) {
      const goal = v(target.x, target.y + o.height, target.z);
      if (!state.pivot) state.pivot = { ...goal };
      const f = damp(o.follow, dt);
      state.pivot.x += (goal.x - state.pivot.x) * f; state.pivot.y += (goal.y - state.pivot.y) * f; state.pivot.z += (goal.z - state.pivot.z) * f;
      const cp = Math.cos(pitch);
      const dir = v(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
      const want = clearDistance(state.pivot, dir, o.distance, o);
      state.blocked = want < o.distance - 1e-6;
      // Pulling in is immediate (a smoothed pull-in shows a frame inside the wall); growing back is eased.
      state.arm = want < state.arm ? want : state.arm + (want - state.arm) * damp(o.easeOut, dt);
      const p = state.pivot, a = state.arm;
      state.position = v(p.x + dir.x * a, p.y + dir.y * a, p.z + dir.z * a);
      state.lookAt = { ...p };
      state.opacity = fadeFor(a, o);
      if (out) { out.x = state.position.x; out.y = state.position.y; out.z = state.position.z; }
      return state;
    },
    // Convenience for three.js: camera.position + lookAt, optional player material fade.
    apply(camera, player) {
      camera.position.set(state.position.x, state.position.y, state.position.z);
      camera.lookAt(state.lookAt.x, state.lookAt.y, state.lookAt.z);
      if (player) player.visible = state.opacity > 0.02;
      return camera;
    },
    reset() { state.pivot = null; state.arm = o.distance; },
  };
}
