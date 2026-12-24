/**
 * The guards of the iron storeroom (iron-store.js): their rounds and what they see. They walk by the clock, so every round can be learnt.
 * No three.js and no DOM; store-guards.test.mjs proves that there is always a way to the ledger and back. Metres; yaw 0 looks towards +z.
 */
export const ROOM = { half: 4.5, end: 7.5 };
/** Things one can hide behind: two stacks, the covered bars of the pen. */
export const STACKS = [{ x0: -1.2, x1: 1.2, z0: 0.6, z1: 1.4 }, { x0: 0.6, x1: 2.2, z0: -3.5, z1: -2.7 }];
export const COVER = [...STACKS, { x0: -4.5, x1: -2.05, z0: -3.68, z1: -3.52 }, { x0: -0.78, x1: -0.62, z0: -7.5, z1: -3.6 }];
/** Rounds: 0 = the first watch, 1 = the second, 2 = the one the lookout sends for. `wait`: seconds at each corner, turning. */
export const ROUNDS = [
  { path: [[-2.2, 2.7], [2.2, 2.7], [2.2, -0.6], [-2.2, -0.6]], speed: 1.15, wait: 0.9 },
  { path: [[2.5, -1.9], [-2.4, -1.9]], speed: 1, wait: 1.8 },
  { path: [[2.7, -4.4], [0.1, -4.4]], speed: 0.9, wait: 2 },
];
export const SIGHT = { range: 5.2, half: 0.55, touch: 0.8 };
export const SHADE = 4.4;        // beyond this z, at the foot of the shaft, it is too dark to be seen
export const PATIENCE = 0.45;    // seconds in the light before a guard raises the alarm

const plan = ROUNDS.map(({ path, speed, wait }) => {
  const legs = path.map((a, i) => { const b = path[(i + 1) % path.length]; const long = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, walk: long / speed, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }; });
  return { legs, wait, period: legs.reduce((sum, { walk }) => sum + walk + wait, 0) };
});
/** { x, z, yaw, walking } of guard `n` after `t` seconds. */
export function guardAt(n, t) {
  const { legs, wait, period } = plan[n]; let left = t % period;
  for (let i = 0; i < legs.length; i++) {
    const { a, b, walk, yaw } = legs[i];
    if (left < walk) { const k = left / walk; return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw, walking: true }; }
    left -= walk;
    if (left < wait) { const turn = legs[(i + 1) % legs.length].yaw - yaw; const k = left / wait; return { x: b[0], z: b[1], yaw: yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * k * k * (3 - 2 * k), walking: false }; }
    left -= wait;
  }
  return { x: legs[0].a[0], z: legs[0].a[1], yaw: legs[0].yaw, walking: true };
}
/** How far one sees from (x, z) in a direction before a stack or wall is in the way, at most `range`. */
export function reach(x, z, yaw, range = SIGHT.range) {
  const dx = Math.sin(yaw); const dz = Math.cos(yaw); let far = range;
  const wall = (d, p, half) => { if (Math.abs(d) > 1e-6) far = Math.min(far, (Math.sign(d) * half - p) / d); }; wall(dx, x, ROOM.half); wall(dz, z, ROOM.end);
  for (const { x0, x1, z0, z1 } of COVER) {
    let from = 0; let to = far;
    for (const [d, p, lo, hi] of [[dx, x, x0, x1], [dz, z, z0, z1]]) {
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) to = -1; continue; }
      const a = (lo - p) / d; const b = (hi - p) / d; from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b));
    }
    if (from <= to) far = Math.min(far, from);
  }
  return Math.max(0, far);
}
/** Does a guard in this pose see somebody at `p`? */
export function sees(guard, p) {
  if (p.z > SHADE) return false;
  const dx = p.x - guard.x; const dz = p.z - guard.z; const away = Math.hypot(dx, dz);
  if (away > SIGHT.range) return false;
  const yaw = Math.atan2(dx, dz); const off = yaw - guard.yaw;
  if (away > SIGHT.touch && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > SIGHT.half) return false;
  return reach(guard.x, guard.z, yaw, away) >= away - 1e-6;
}
