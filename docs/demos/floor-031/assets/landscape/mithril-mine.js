/**
 * Mithril Mine Valley (秘銀礦谷), after floors/floor-031/assets/mithril-ore-valley.webp: a quarry north-east of the town with two
 * terraces, silver seams in the rock, a rail line over a timber viaduct, a headframe, cranes, sheds and a watch post on the rim.
 * World metres. The quarry floor is at ground level; round it stands one mountain: sheer cliffs towards town and lake, crags behind.
 */
import * as THREE from 'three';
import { lumps } from '../materials/mud-ground.js';
import { createRockMaterial } from '../materials/rock.js';
import { battlement, cart, drum, move } from '../architecture/stonework.js';

export const MINE = { x: 188, z: -160 };
const FLOOR = 0.02;
const LEVELS = { rim: 27, upper: 15, lower: 7.5 };
export const MOUTH = Math.atan2(48, -44);     // the way in points to the town
const RAIL = 0.71;                     // the line runs round the upper terrace
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const PIT = 0.86;                      // up to here `s` counts parts of reach(); from here to 1 it runs down the outside to foot()
// Size of the quarry by direction: long towards the forest, with spurs.
const reach = (a) => 43 + 6 * Math.cos(a - 0.55) + 4 * Math.sin(3 * a + 0.6) + (lumps(Math.cos(a) * 2.6 + 5, Math.sin(a) * 2.6 + 5, 7) - 0.5) * 8;
// 1 at the back, north and east, where the mountain is highest; 0 towards the town.
const back = (a) => smooth(-0.45, 0.8, Math.cos(a + 0.75));
/** Foot of the mountain by direction. Stays inside the edge of the floor. */
export const foot = (a) => {
  const along = MINE.x * Math.cos(a) + MINE.z * Math.sin(a);
  return Math.min(reach(a) * PIT + 15 + 26 * back(a) + (lumps(Math.cos(a) * 6 + 5, Math.sin(a) * 6 + 5, 8) - 0.5) * 9, Math.sqrt(along * along + 325 * 325 - MINE.x ** 2 - MINE.z ** 2) - along);
};

function shape(x, z) {
  const dx = x - MINE.x; const dz = z - MINE.z; const r = Math.hypot(dx, dz); const a = Math.atan2(dz, dx);
  const rough = (lumps(x * 0.33, z * 0.33, 11) - 0.5) * 0.05 + (lumps(x * 0.11, z * 0.11, 12) - 0.5) * 0.05;
  const pit = reach(a) * PIT; const s = r < pit ? (r / pit) * PIT : PIT + (1 - PIT) * ((r - pit) / (foot(a) - pit)); const t = s + rough;
  const ahead = Math.cos(a - MOUTH) * r; const side = Math.abs(Math.sin(a - MOUTH) * r + Math.sin(r * 0.16) * 2);
  const cut = ahead > 0 ? smooth(4.4, 6.6, side + rough * 24) : 1;
  return { s, t, cut, a };
}
// A quarry face in two lifts with a broken ledge between them.
const wall = (s, t, x, z) => { const split = 0.3 + lumps(x * 0.3, z * 0.3, 19) * 0.45; return split * smooth(s, s + 0.012, t) + (1 - split) * smooth(s + 0.03, s + 0.045, t); };
/** Height of the rock at a point; -0.5 outside the valley. */
export function mineHeight(x, z) {
  const { s, t, cut, a } = shape(x, z);
  if (s >= 1) return -0.5;
  const tall = back(a); const high = LEVELS.rim - 1 + 6 * tall;
  const wild = high + (lumps(x * 0.055, z * 0.055, 14) - 0.45) * 9 + (lumps(x * 0.17, z * 0.17, 16) - 0.5) * 2.4;
  const crest = Math.max(LEVELS.upper + 0.8, wild * 0.7 + 0.3 * Math.round(wild / 2.6) * 2.6);
  let h = LEVELS.lower * wall(0.4, t, x, z) + (LEVELS.upper - LEVELS.lower) * wall(0.585, t, x, z) + (crest - LEVELS.upper) * wall(0.785, t, x, z);
  // outside, the rock runs out in broken steps and spurs
  const spur = (lumps(x * 0.14, z * 0.14, 17) - 0.5) * 0.09;
  const fall = smooth(1, 0.9 + spur * 0.6, s);
  const ledges = 4 + Math.floor(lumps(x * 0.1, z * 0.1, 18) * 3);
  h *= fall * 0.35 + 0.65 * Math.floor(fall * ledges + 0.01) / ledges;
  // the crags behind the quarry
  const q = (s - PIT) / (1 - PIT);
  if (q > 0 && tall > 0) {
    const crags = 1 - Math.abs(lumps(x * 0.045, z * 0.045, 25) * 2 - 1); const teeth = 1 - Math.abs(lumps(x * 0.13, z * 0.13, 26) * 2 - 1);
    const peak = tall * (9 + 34 * crags + 13 * teeth) * smooth(0, 0.3, q) * smooth(1, 0.42, q); h += peak * 0.45 + 0.55 * Math.round(peak / 4.5) * 4.5;
  }
  h += (lumps(x * 0.8, z * 0.8, 15) - 0.5) * (t > 0.82 ? 1.5 : 0.22) * smooth(1, 0.9, s);
  return FLOOR + Math.max(0, h) * cut - (s > 0.97 ? 0.5 * smooth(0.97, 1, s) : 0);
}
/** Is this spot part of the valley (no forest trees there)? */
export const inMine = (x, z, margin = 0) => Math.hypot(x - MINE.x, z - MINE.z) < foot(Math.atan2(z - MINE.z, x - MINE.x)) + margin;
const spot = (a, s) => { const pit = reach(a) * PIT; const r = s < PIT ? reach(a) * s : pit + ((s - PIT) / (1 - PIT)) * (foot(a) - pit); return [MINE.x + Math.cos(a) * r, MINE.z + Math.sin(a) * r]; };

/** Trees on the rim and on the ledges outside, as pines entries. */
export function minePines() {
  const pines = [];
  for (let i = 0; i < 46; i++) {
    const a = MOUTH + 0.35 + (i / 46) * (Math.PI * 2 - 0.7) + lumps(i, 3, 2) * 0.1; const [x, z] = spot(a, 0.865 + lumps(i * 2.3, 1, 5) * 0.075);
    if (Math.abs(a - WATCH) > 0.32) pines.push(['rim', x, mineHeight(x, z) - 0.35, z, 0.6 + lumps(i * 1.7, 8, 3) * 0.6]);
  }
  for (let i = 0; i < 260 && pines.length < 120; i++) {
    const a = MOUTH + 0.3 + lumps(i * 1.37, 6, 27) * (Math.PI * 2 - 0.6); const [x, z] = spot(a, 0.9 + lumps(i * 2.1, 7, 28) * 0.09); const y = mineHeight(x, z);
    const steep = Math.max(...[[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].map(([i2, j2]) => Math.abs(mineHeight(x + i2, z + j2) - y)));
    if (y > 1 && y < 46 && steep < 2.2 && Math.abs(a - WATCH) > 0.2) pines.push(['rim', x, y - 0.6, z, 0.7 + lumps(i * 1.7, 2, 29) * 0.9]);
  }
  return pines;
}
const WATCH = MOUTH + 0.85;
const CRANES = [MOUTH + 3.6, MOUTH + 5.2];

export function createMineGround() {
  const cell = 1; const position = []; const rock = []; const index = []; const ids = new Map();
  const R = 86;
  const vertex = (i, j) => {
    const key = i * 1000 + j;
    if (!ids.has(key)) {
      const gx = MINE.x + i * cell; const gz = MINE.z + j * cell; const { s, t } = shape(gx, gz);
      // shift the points about, so that the cliffs do not show the grid
      const x = gx + (lumps(gx * 0.9, gz * 0.9, 21) - 0.5) * 1.1; const z = gz + (lumps(gx * 0.9, gz * 0.9, 22) - 0.5) * 1.1;
      ids.set(key, position.length / 3);
      position.push(x, mineHeight(gx, gz), z);
      rock.push(t < 0.8 ? 1 : 0.35, smooth(0.8, 0.88, t), t < 0.86 ? 0.8 : 0.2);
    }
    return ids.get(key);
  };
  for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) {
    if (![[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => shape(MINE.x + (i + a) * cell, MINE.z + (j + b) * cell).s < 1)) continue;
    const [a, b, c, d] = [vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1)];
    if ((i + j) % 2) index.push(a, d, c, a, c, b); else index.push(a, d, b, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('rock', new THREE.Float32BufferAttribute(rock, 3));
  g.setIndex(index); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, createRockMaterial());
  mesh.name = 'mithril_valley_rock';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const up = (v, y) => [v[0], v[1] + y, v[2]];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Timber tower: four legs from `foot` to `head` half widths, cross-braced.
function tower(kit, h, foot, head, levels, leg = 0.28) {
  const corner = (sx, sz, t) => { const w = foot + (head - foot) * t; return [sx * w, h * t, sz * w]; };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.beam(corner(sx, sz, 0), corner(sx, sz, 1), leg);
  for (let i = 0; i < levels; i++) for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
    const [t0, t1] = [i / levels, (i + 1) / levels];
    kit.beam(corner(...a, t1), corner(...b, t1), leg * 0.75);
    if (kit.detail) { kit.beam(corner(...a, t0), corner(...b, t1), leg * 0.6, leg * 0.4); kit.beam(corner(...b, t0), corner(...a, t1), leg * 0.6, leg * 0.4); }
  }
}

function headframe(kit) {
  const h = 10;
  tower(kit, h, 1.9, 0.95, 4);
  kit.box('timber', [2.9, 0.25, 2.9], [0, h + 0.1, 0]);
  for (const s of [-0.45, 0.45]) {
    kit.push('iron', new THREE.TorusGeometry(0.95, 0.09, 6, kit.detail ? 24 : 12), [s, h + 1.2, 0], [0, Math.PI / 2, 0]);
    for (let i = 0; i < 4; i++) kit.box('iron', [0.05, 1.85, 0.06], [s, h + 1.2, 0], [(i * Math.PI) / 4, 0, 0]);
  }
  kit.push('iron', new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6).rotateZ(Math.PI / 2), [0, h + 1.2, 0]);
  for (const s of [-1, 1]) kit.beam([s * 0.8, h + 0.1, 0], [s * 0.8, h + 1.3, 0], 0.18);
  for (const s of [-1, 1]) kit.beam([s * 1.7, 0, 4.6], [s * 0.8, h - 0.4, 0.8], 0.26);
  // shaft with a stone collar, the bucket and the winding drum
  kit.box('soot', [2.1, 0.06, 2.1], [0, 0.06, 0]);
  for (const s of [-1, 1]) { kit.box('stone', [2.9, 0.55, 0.4], [0, 0.25, s * 1.25]); kit.box('stone', [0.4, 0.55, 2.1], [s * 1.25, 0.25, 0]); }
  for (const s of [-0.45, 0.45]) kit.beam([s, h + 1.2, -0.95], [s, 1.4, 0], 0.035, 0.035, 'rope');
  kit.push('barrel', new THREE.CylinderGeometry(0.5, 0.42, 0.85, 10), [-0.4, 1.1, 0]);
  kit.push('timber', new THREE.CylinderGeometry(0.55, 0.55, 1.7, 12).rotateZ(Math.PI / 2), [0, 0.95, 6.2]);
  for (const s of [-1, 1]) { kit.push('iron', new THREE.CylinderGeometry(0.8, 0.8, 0.1, 14).rotateZ(Math.PI / 2), [s * 0.9, 0.95, 6.2]); kit.box('timber', [0.25, 1.1, 1.5], [s * 1.15, 0.5, 6.2]); }
  for (const s of [-0.45, 0.45]) kit.beam([s, h + 1.2, 0.95], [s, 1.4, 6.0], 0.035, 0.035, 'rope');
}

// Derrick: turntable, cabin and lattice jib towards +x.
function crane(kit, length = 13) {
  drum(kit, 2, 2.2, 0.7, [0, 0.1, 0]);
  kit.push('iron', new THREE.CylinderGeometry(1.4, 1.4, 0.25, 14), [0, 0.55, 0]);
  kit.box('plank', [3.4, 0.25, 2.2], [-0.4, 0.8, 0]); kit.box('plank', [1.5, 1.3, 1.9], [-1.4, 1.5, 0]);
  for (const s of [-1, 1]) { kit.beam([0.9, 0.9, s * 0.85], [-0.2, 4.6, s * 0.2], 0.22); kit.beam([-2, 0.9, s * 0.85], [-0.2, 4.6, s * 0.2], 0.18); }
  const tip = [length * 0.72, length * 0.72, 0]; const foot = [1.1, 1.0, 0];
  const at = (t, y, z) => { const p = mix(foot, tip, t); const w = 1 - Math.abs(t - 0.35) * 0.85; return [p[0] - y * 0.7 * w, p[1] + y * 0.7 * w, z * w]; };
  const n = kit.detail ? 9 : 3;
  for (const [y, z] of [[-0.4, -0.45], [-0.4, 0.45], [0.45, -0.45], [0.45, 0.45]]) for (let i = 0; i < 3; i++) kit.beam(at(i / 3, y, z), at((i + 1) / 3, y, z), 0.13);
  for (let i = 0; i < n; i++) for (const z of [-0.45, 0.45]) kit.beam(at(i / n, i % 2 ? -0.4 : 0.45, z), at((i + 1) / n, i % 2 ? 0.45 : -0.4, z), 0.08);
  for (const z of [-0.2, 0.2]) kit.beam([-0.2, 4.6, z], [tip[0], tip[1], z * 0.5], 0.05, 0.05, 'rope');
  const drop = length * 0.5;
  kit.beam(tip, [tip[0], tip[1] - drop, 0], 0.05, 0.05, 'rope');
  kit.box('iron', [0.35, 0.5, 0.25], [tip[0], tip[1] - drop, 0]);
  kit.push('iron', new THREE.TorusGeometry(0.24, 0.06, 5, 10, 4.4), [tip[0], tip[1] - drop - 0.45, 0]);
}

// Open shed 5 x 3, front +z.
function shed(kit) {
  for (const x of [-2.4, 0, 2.4]) { kit.box('timber', [0.2, 2.7, 0.2], [x, 1.25, 1.4]); kit.box('timber', [0.2, 3.3, 0.2], [x, 1.5, -1.4]); kit.beam([x, 2.2, 1.4], [x + (x > 1 ? -0.7 : 0.7), 2.6, 1.4], 0.12); }
  kit.slates([-2.9, 3.35, -1.8], [2.9, 3.35, -1.8], [-2.9, 2.55, 2.1], [2.9, 2.55, 2.1], 0.55);
  for (let i = 0; i < (kit.detail ? 16 : 4); i++) kit.box('plank', [4.9 / (kit.detail ? 16 : 4) - 0.02, 2.9, 0.06], [-2.4 + ((i + 0.5) * 4.8) / (kit.detail ? 16 : 4), 1.4, -1.45]);
  for (const [x, z, k] of [[-1.7, -0.6, 1], [-0.9, -0.8, 1.05], [1.6, -0.6, 0.95]]) kit.barrel(x, z, k);
  kit.crate(0.5, 0, -0.5, 0.75, 0.2); kit.crate(0.55, 0.75, -0.5, 0.55, 0.7); kit.lantern(0, 2.2, 1.2);
}

function track(kit, points) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]; const d = new THREE.Vector3(b[0] - a[0], 0, b[2] - a[2]).normalize(); const n = [-d.z, d.x];
    for (const s of [-0.5, 0.5]) kit.beam([a[0] + n[0] * s, a[1] + 0.2, a[2] + n[1] * s], [b[0] + n[0] * s, b[1] + 0.2, b[2] + n[1] * s], 0.09, 0.08, 'iron');
    if (!kit.detail) continue;
    const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.75));
    for (let k = 0; k < count; k++) { const p = mix(a, b, (k + 0.5) / count); kit.box('timber', [1.65, 0.13, 0.24], [p[0], p[1] + 0.1, p[2]], [0, Math.atan2(-n[1], n[0]), 0]); }
  }
}

function fenceAlong(kit, points) {
  for (let i = 0; i < points.length; i++) {
    const p = points[i]; kit.box('timber', [0.13, 1.25, 0.13], up(p, 0.55), [0, i, 0]);
    if (i) for (const y of [0.55, 1.0]) kit.beam(up(points[i - 1], y), up(p, y), 0.08, 0.07, 'plank');
  }
}

/** Everything that stands in the valley, in world metres. */
export function drawMine(kit) {
  const ground = (a, s, y = 0) => { const [x, z] = spot(a, s); return [x, mineHeight(x, z) + y, z]; };
  const stand = (a, s, turn, draw, sink = 0) => { const [x, y, z] = ground(a, s); kit.within(move(x, y - sink, z, turn), draw); };
  const inward = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));     // local +z towards the middle
  const jib = (a) => Math.PI - a;                                   // local +x towards the middle

  // Rail line round the upper terrace; the viaduct carries it over the way in.
  const line = []; const n = 72;
  for (let i = 0; i <= n; i++) { const a = MOUTH + (i / n) * Math.PI * 2; const [x, z] = spot(a, RAIL); line.push([x, LEVELS.upper + 0.12, z]); }
  track(kit, line);
  const gap = 0.42;
  const bents = []; for (let i = -4; i <= 4; i++) { const [x, z] = spot(MOUTH + (i / 4) * gap, RAIL); bents.push([x, LEVELS.upper, z]); }
  bents.forEach((p, i) => {
    const a = MOUTH + ((i - 4) / 4) * gap; const out = [Math.cos(a), Math.sin(a)]; const foot = mineHeight(p[0], p[2]);
    const at = (s, y) => [p[0] + out[0] * s, y, p[2] + out[1] * s];
    if (i > 0) { const q = bents[i - 1]; for (const s of [-1.1, 1.1]) kit.beam([q[0] + out[0] * s, LEVELS.upper - 0.2, q[2] + out[1] * s], at(s, LEVELS.upper - 0.2), 0.34, 0.26); }
    kit.beam(at(-1.7, LEVELS.upper - 0.45), at(1.7, LEVELS.upper - 0.45), 0.3);
    if (LEVELS.upper - foot < 1.5 || i === 4) return;                // solid ground, or the middle of the way in
    for (const s of [-1, 1]) kit.beam(at(s * 2.3, foot - 0.3), at(s * 1.1, LEVELS.upper - 0.4), 0.32);
    for (const [y0, y1] of [[0.4, 4.6], [4.6, 8.8], [8.8, 13]]) { kit.beam(at(-1.9, y1), at(1.9, y1), 0.22); if (kit.detail) { kit.beam(at(-2, y0), at(1.7, y1), 0.16, 0.12); kit.beam(at(2, y0), at(-1.7, y1), 0.16, 0.12); } }
  });
  for (let i = 0; i < (kit.detail ? 64 : 12); i++) { // deck
    const m = kit.detail ? 64 : 12; const a = MOUTH - gap + ((i + 0.5) / m) * gap * 2; const [x, z] = spot(a, RAIL);
    kit.box('plank', [3.4, 0.09, (gap * 2 * RAIL * reach(a)) / m - 0.02], [x, LEVELS.upper + 0.03, z], [0, -a, 0]);
  }
  for (const s of [-1, 1]) fenceAlong(kit, Array.from({ length: 9 }, (_, i) => { const a = MOUTH - gap + (i / 8) * gap * 2; const [x, z] = spot(a, RAIL + s * 0.046); return [x, LEVELS.upper + 0.1, z]; }));
  for (const [i, ore] of [[9, true], [10, true], [24, false], [38, true], [39, true], [40, true]]) { const [p, q] = [line[i], line[i + 1]]; kit.within(move(p[0], p[1] + 0.12, p[2], Math.atan2(q[0] - p[0], q[2] - p[2])), () => cart(kit, { ore, rail: true })); }

  // Quarry floor
  kit.within(move(MINE.x + 4, FLOOR, MINE.z - 3, 0.5), () => headframe(kit));
  stand(MOUTH + 1.1, 0.33, inward(MOUTH + 1.1), () => shed(kit));
  stand(MOUTH + 0.4, 0.2, 2.2, () => cart(kit, { ore: true }));
  const heap = (a, s, size, count) => stand(a, s, 0, () => { for (let i = 0; i < (kit.detail ? count : 5); i++) { const r = kit.rng() * size; const t = kit.rng() * 7; kit.push(i % 5 ? 'plaster' : 'mithril', new THREE.IcosahedronGeometry(0.2 + kit.rng() * 0.25, 0), [Math.cos(t) * r, (size - r) * 0.6, Math.sin(t) * r], [t, r, 0]); } });
  heap(MOUTH - 1.3, 0.27, 1.6, 44); heap(MOUTH + 2.5, 0.52, 1.1, 26); heap(MOUTH - 1.9, 0.64, 1, 24);
  const boxes = (a, s) => stand(a, s, a, () => { kit.crate(0, 0, 0, 0.8); kit.crate(0.95, 0, 0.1, 0.75, 0.2); kit.crate(0.4, 0.78, 0, 0.7, 0.4); kit.crate(-0.2, 0, 1, 0.65, 0.7); });
  boxes(MOUTH + 0.75, 0.33); boxes(MOUTH - 0.9, 0.5); boxes(MOUTH + 2.9, 0.7); boxes(MOUTH - 2.5, 0.72);

  // Tunnel into the seam at the far end
  stand(MOUTH + Math.PI, 0.385, inward(MOUTH + Math.PI), () => {
    kit.box('soot', [2.9, 3, 0.5], [0, 1.5, -0.3]);
    for (const s of [-1, 1]) kit.box('timber', [0.4, 3.2, 0.5], [s * 1.6, 1.6, 0.1]);
    kit.box('timber', [4.3, 0.45, 0.6], [0, 3.3, 0.1]); kit.lantern(1.2, 2.5, 0.4);
  });

  // Stone stairs: floor to lower terrace, lower to upper
  for (const [a, s, y0] of [[MOUTH + 1.75, 0.44, 0], [MOUTH - 1.05, 0.625, LEVELS.lower]]) {
    const r = reach(a) * s; const count = 28; const run = 0.3; const start = r + 0.9 - count * run;
    kit.within(move(MINE.x + Math.cos(a) * start, FLOOR + y0, MINE.z + Math.sin(a) * start, -a), () => {
      const m = kit.detail ? count : 7; const k = count / m;
      for (let i = 0; i < m; i++) { const top = (LEVELS.lower / count) * k * (i + 1); kit.box('stone', [run * k, top, 2.6], [run * k * (i + 0.5), top / 2, 0]); }
      for (const e of [-1, 1]) for (let i = 0; i < 8; i++) kit.box('stone', [1.08, (i + 1) * (LEVELS.lower / 8) + 0.2, 0.55], [i * 1.05 + 0.5, ((i + 1) * (LEVELS.lower / 8) + 0.2) / 2, e * 1.5]);
    });
  }

  // Terraces: sheds, fences at the edges, a timber platform
  for (const [a, s] of [[MOUTH + 1.0, 0.765], [MOUTH + 4.4, 0.765], [MOUTH + 2.6, 0.55]]) stand(a, s, inward(a), () => shed(kit));
  for (const [from, to, s] of [[0.5, 1.6, 0.652], [2.2, 3.4, 0.652], [4.6, 5.6, 0.652], [2.1, 3.0, 0.465], [3.6, 4.9, 0.465]]) fenceAlong(kit, Array.from({ length: Math.round((to - from) * 9) }, (_, i) => { const p = ground(MOUTH + from + i / 9, s); return p; }));
  stand(MOUTH + 3.55, 0.41, inward(MOUTH + 3.55), () => { tower(kit, LEVELS.lower, 1.5, 1.5, 2, 0.26); for (let i = 0; i < 8; i++) kit.box('plank', [0.44, 0.1, 3.6], [-1.6 + i * 0.46, LEVELS.lower + 0.15, 0]); });

  // Cranes on the rim and the cable line between them
  const tips = CRANES.map((a, i) => { const length = [14, 11][i]; stand(a, 0.835, jib(a), () => crane(kit, length)); const [x, y, z] = ground(a, 0.835); return [x - Math.cos(a) * length * 0.72, y + length * 0.72, z - Math.sin(a) * length * 0.72]; });
  const high = [MINE.x + 4, 11.2, MINE.z - 3];
  for (const tip of tips) for (let i = 0; i < 12; i++) { const at = (t) => { const p = mix(tip, high, t); p[1] -= 7 * t * (1 - t); return p; }; kit.beam(at(i / 12), at((i + 1) / 12), 0.05, 0.05, 'rope'); }

  // Watch post on the rim
  stand(WATCH, 0.86, inward(WATCH), () => {
    kit.box('stone', [5, 9, 5], [0, 2.5, 0]); kit.box('stone', [5.5, 0.4, 5.5], [0, 7, 0]);
    for (let i = 0; i < 4; i++) kit.within(move(0, 0, 0, (i * Math.PI) / 2), () => kit.within(move(0, 0, 2.5), () => battlement(kit, 5.4, 7.1, 0, { parapet: 0.4, high: 0.7, wide: 0.9, gap: 0.6, thick: 0.4 })));
    for (const x of [-2, 2]) for (const z of [-2, 2]) kit.box('timber', [0.22, 3.2, 0.22], [x, 8.6, z]);
    kit.gableRoof({ w: 4.6, d: 4.6, eaveY: 10.1, rise: 1.3, overhang: 0.5, plain: true });
    for (const x of [-1.2, 1.2]) kit.box('soot', [0.3, 1.2, 0.06], [x, 4.6, 2.51]);
    for (const s of [-1, 1]) { kit.box('stone', [4, 9, 1.6], [s * 4.3, -0.9, -0.4]); kit.within(move(s * 4.3, 0, -0.4), () => battlement(kit, 4, 3.6, 0.55, { parapet: 0.4, high: 0.7, wide: 1, gap: 0.7, thick: 0.4 })); }
    drum(kit, 2, 2.3, 14, [-7.6, -2.2, -0.4]); kit.within(move(-7.6, 0, -0.4), () => { for (let i = 0; i < 8; i++) kit.within(move(0, 4.8, 0, (i * Math.PI) / 4), () => kit.box('stone', [0.9, 0.9, 0.4], [0, 0.4, 1.8])); });
  });

  // Loose rock
  for (let i = 0; i < (kit.detail ? 90 : 24); i++) {
    const a = MOUTH + 0.4 + kit.rng() * 5.5; const s = [0.37, 0.56, 0.755][i % 3] - kit.rng() * 0.05; const size = 0.25 + kit.rng() ** 2 * 0.95;
    const g = new THREE.IcosahedronGeometry(size, 0); g.scale(1.2, 0.8, 1); kit.push('plaster', g, ground(a, s, size * 0.25), [kit.rng() * 3, kit.rng() * 3, 0]);
  }
}
