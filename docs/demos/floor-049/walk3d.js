// Free walking for the valley (WASD / arrows, Shift to run, + the camera's heading). x is player.metres, z is player.z.
// The collision and walking-speed rules are the pure functions in render/terrain.js and world-engine.js.
import {walkSpeed} from './world-engine.js';

const RUN = 8;         // Shift. The road is 3 km: at a real 1.4 m/s it is a 36-minute walk, so the sprint is a game speed, not a human one (the boss arena already moves at 6.5).
const STEP_M = 0.16;   // as floor 041: no single sub-step may be longer than the thinnest obstacle

/** Pure. Move p={x,z} by (dx,dz) metres in sub-steps; X and Z are tested separately so a wall is slid along, not stuck on. */
export function moveBy(T, spec, p, dx, dz, xMax){
  const dist = Math.hypot(dx, dz), steps = Math.max(1, Math.ceil(dist / STEP_M));
  const vx = dx / steps, vz = dz / steps;
  for (let i = 0; i < steps; i++){
    const nx = Math.min(p.x + vx, xMax), nz = p.z + vz;   // the last sub-step lands on xMax itself, so a walk to the end really reaches it
    const x0 = p.x, z0 = p.z;   // "moved" means a coordinate really changed: a zero component must not count as a move
    if (nx >= 0 && nx <= xMax && !T.walkBlocked(nx, p.z, spec)) p.x = nx;
    if (!T.walkBlocked(p.x, nz, spec)) p.z = nz;
    if (p.x === x0 && p.z === z0) slide(T, spec, p, vx, vz, xMax);
  }
}

// Both axes are blocked (a wall running diagonally to x and z): try the step turned 15, 30 ... 90 degrees either way and
// take the first free direction, so the player runs along the wall instead of freezing. A turned step is shortened by cos(angle):
// a shallow graze barely slows, and pushing straight into a wall (only 90 degrees is free) stops instead of running sideways.
const TURNS = [15, 30, 45, 60, 75, 90].flatMap(d => [d, -d]).map(d => d * Math.PI / 180);
function slide(T, spec, p, vx, vz, xMax){
  for (const a of TURNS){
    const c = Math.cos(a), s = Math.sin(a), tx = p.x + (vx * c - vz * s) * c, tz = p.z + (vx * s + vz * c) * c;
    if (tx >= 0 && tx <= xMax && !T.walkBlocked(tx, tz, spec)){ p.x = tx; p.z = tz; return; }
  }
}

/** Pure. The avatar rig's 0..1 speed (walk .3 / run .6 / sprint 1) from real metres per second. */
export const rigSpeed = v => v < 0.1 ? 0 : v < 3 ? 0.3 : v < 7 ? 0.6 : 1;

/** Pure. The nearest unblocked z at this x (a save from before a collision box grew, a wall nudged): stay in the same place, not on the valley road. */
export function freeNear(T, spec, x, z){
  for (let d = 0.25; d <= 8; d += 0.25) for (const q of [z + d, z - d]) if (!T.walkBlocked(x, q, spec)) return q;
  return T.roadZ(x);   // shortcut: only looks 8 m either side; a bigger blocker falls back to the valley road
}

/** Pure. Letting go of the keys ends the key walk first, so the frame of release does not read the old `moving` as the Go/Stop auto-walk (which runs on the world clock and always goes forward). */
export function walkMode(keys, wasKeys, moving){
  if (!keys && wasKeys){ moving = false; wasKeys = false; }
  return {auto: !keys && moving, moving, wasKeys};
}

const KEYS = {KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r'};

/** Analog input from the touch stick (touch3d.js): f forward, s right, both -1..1; run = pushed to the rim. */
export const pad = {f: 0, s: 0, run: false};

let lastX = null, placed = null;   // lastX: where the walker left player.metres; placed: a position a scene chose on purpose

/** Put the player at (x, z) and have the walker accept it as it is (no snap back to the road). For scene teleports. */
export function place(G, x, z){
  const pl = G.state.player;
  pl.metres = x; pl.z = z; lastX = x; placed = {x, z};
}

export function createWalker(G, cam, T){
  const held = new Set();
  let shift = false;
  let wasKeys = false;
  addEventListener('keydown', e => { shift = e.shiftKey; if (KEYS[e.code] && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey) held.add(KEYS[e.code]); });
  addEventListener('keyup', e => { shift = e.shiftKey; held.delete(KEYS[e.code]); });
  addEventListener('blur', () => { held.clear(); shift = false; pad.f = pad.s = 0; pad.run = false; });

  /** Once per frame, before G.tick, only while the active 3D scene allows free walking. */
  return function walk(dtReal){
    const spec = G.spec, pl = G.state.player, end = T.walkEnd(spec);
    // z is unset (new game, old save) or the logic moved us (truss spider, restart): stand on the road at x
    const onPurpose = placed && placed.x === pl.metres && placed.z === pl.z;
    if (!onPurpose){
      if (pl.z == null || (lastX !== null && pl.metres !== lastX)) pl.z = T.roadZ(pl.metres);
      else if (T.walkBlocked(pl.metres, pl.z, spec)) pl.z = freeNear(T, spec, pl.metres, pl.z);
    }
    const kf = (held.has('f') ? 1 : 0) - (held.has('b') ? 1 : 0), ks = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0);
    const f = kf + pad.f, s = ks + pad.s, len = Math.hypot(f, s), mag = Math.min(1, len);   // keys are full strength, the stick is analog
    const keys = mag > 0.05, m = walkMode(keys, wasKeys, pl.moving), auto = m.auto;   // the Go/Stop toggle still walks straight ahead
    pl.moving = m.moving; wasKeys = m.wasKeys;
    const df = auto ? 1 : f, n = Math.hypot(df, s) || 1;
    // Two clocks: legs run on real time (Shift or the stick's rim = x8); only the Go/Stop auto-walk, a hurry-along tool, runs on the world clock.
    const dist = keys ? walkSpeed(pl.lamp) * dtReal * (shift || pad.run ? RUN : 1) * mag : auto ? walkSpeed(pl.lamp) * dtReal * G.state.clock.speed : 0, h = cam.heading;
    const p = {x: pl.metres, z: pl.z};
    if (dist){
      const ux = (df * Math.cos(h) - s * Math.sin(h)) / n, uz = (df * Math.sin(h) + s * Math.cos(h)) / n;
      moveBy(T, spec, p, ux * dist, uz * dist, end);
    }
    const moved = Math.hypot(p.x - pl.metres, p.z - pl.z) > 1e-6;
    pl.metres = p.x; pl.z = p.z; lastX = p.x; if (placed && (p.x !== placed.x || p.z !== placed.z)) placed = null;
    if (keys){ pl.moving = moved; wasKeys = true; }
  };
}
