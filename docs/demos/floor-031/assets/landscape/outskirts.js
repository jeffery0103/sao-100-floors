/**
 * What lies around the town: the forecourt of the south gate, roofs and buttresses for the town wall that is baked into the
 * model, the palisade of the slum with its watch-post, the landing on the lake, the woodcutters' camp, and the groves in
 * the meadows. Every draw function takes a builder from building-kit.js. Units: metres; the grass is at y = -0.1.
 */
import * as THREE from 'three';
import { inLake, shore } from './citadel-island.js';
import { hangBanner } from '../../rooms/interiors.js';
import { inMine } from './mithril-mine.js';
import { CAMP, lumps, roadGap, workGap } from '../materials/mud-ground.js';
import { outerLine } from '../architecture/slum-houses.js';
import { brazier, cart, drum, move } from '../architecture/stonework.js';

const GRASS = -0.1;
const V = (...p) => new THREE.Vector3(...p);

// ---------- groves ----------

/** Pines in groves with open meadow between them, none within 45 m of the town wall, as forest.pines entries. `standing`: pines there already. */
export function meadowPines(standing, { citadel }, river) {
  const taken = standing.map(([, x, , z, s]) => [x, z, s]); const pines = [];
  for (let i = 0; i < 9000 && pines.length < 430; i++) {
    const a = lumps(i * 1.31, 2.7, 111) * 7; const r = 128 + Math.sqrt(lumps(i * 1.93, 6.1, 112)) * 200; const x = Math.cos(a) * r; const z = Math.sin(a) * r;
    if (r > 326 || (x > 82 && z > -210 && z < 155) || (z < -80 && Math.abs(x) < 60 && z > -110)) continue;
    const grove = lumps(x * 0.022 + 40, z * 0.022 + 40, 113) * 0.7 + lumps(x * 0.07, z * 0.07, 114) * 0.3;
    const least = z > 100 && Math.abs(x) < 150 ? 0.47 : 0.54;      // the south meadow was the barest
    if (grove < least || (x < -70 && x > -168 && z < 22 && z > -128)) continue;
    const size = (0.5 + (grove - least) * 3.2) * (0.6 + lumps(i * 2.9, 4.4, 115) * 0.85);     // small at the edge of a grove, tall in the middle
    const gap = 2.2 + size * 1.5;
    if (roadGap(x, z) < 5 || workGap(x, z) < 2 + size || river.gap(x, z) < 5 || inLake(citadel.lake, x, z, 9) || inMine(x, z, 6) || taken.some(([px, pz, s]) => Math.hypot(px - x, pz - z) < gap + s * 0.6)) continue;
    pines.push(['meadow', x, GRASS - 0.05, z, Math.min(2.1, size)]); taken.push([x, z, size]);
  }
  return pines;
}
/** Is there room for a tree here? Camp, palisade and landing stay clear. */
const FENCE = { d: 60, from: -4, to: 102, gap: [26.5, 33] };
const fenceLine = outerLine(FENCE.d, FENCE.from, FENCE.to, 3);
export const openGround = (x, z, scale) => Math.hypot(x - CAMP.x, z - CAMP.z) > CAMP.r + scale && workGap(x, z) > scale * 0.8 - lumps(x * 0.21, z * 0.21, 116) * 2.5 && (x > -90 || fenceLine.every(([a, b]) => Math.hypot(a - x, b - z) > 2 + scale));

// ---------- town wall ----------

const DECK = 15.7;      // top of the baked corner towers
/** Conical roof over a timber gallery. */
function towerRoof(kit) {
  const n = 12; const r = 4.9; const seg = kit.detail ? 24 : 12;
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; kit.box('timber', [0.26, 3.1, 0.26], [Math.sin(a) * r, DECK + 1.55, Math.cos(a) * r]); }
  drum(kit, r + 0.05, r + 0.05, 1.5, [0, DECK + 0.75, 0], { segments: n, material: 'plank', open: true });
  drum(kit, r + 0.16, r + 0.16, 0.24, [0, DECK + 1.5, 0], { segments: n, material: 'timber' }); drum(kit, r + 0.2, r + 0.2, 0.3, [0, DECK + 3, 0], { segments: n, material: 'timber' });
  drum(kit, 3.2, 3.2, 3, [0, DECK + 1.5, 0], { segments: 10, material: 'soot', open: true });
  drum(kit, 2.2, r + 1.5, 4.2, [0, DECK + 4.9, 0], { segments: seg, material: 'slate', open: true }); drum(kit, 0.04, 2.22, 4.6, [0, DECK + 9.3, 0], { segments: seg, material: 'slate', open: true });
  kit.cylinder('iron', 0.05, 0.08, 2.4, [0, DECK + 12.4, 0], 5); kit.push('brass', new THREE.IcosahedronGeometry(0.26, 0), [0, DECK + 11.8, 0]);
  if (kit.detail) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; kit.beam([Math.sin(a) * r, DECK + 2.5, Math.cos(a) * r], [Math.sin(a) * (r + 1.2), DECK + 3, Math.cos(a) * (r + 1.2)], 0.14, 0.14); }
}
/** Stair turret, beacon and flag. */
function towerBeacon(kit) {
  kit.within(move(-2.6, 0, -1.4), () => {
    drum(kit, 1.75, 1.75, 4.2, [0, DECK + 2.1, 0], { segments: 10 }); drum(kit, 2.05, 1.8, 0.4, [0, DECK + 4.2, 0], { segments: 10 });
    drum(kit, 0.03, 2.3, 3.4, [0, DECK + 6.1, 0], { segments: 12, material: 'slate' }); kit.box('plank', [0.9, 1.9, 0.12], [0.2, DECK + 0.95, 1.72]); kit.box('soot', [0.2, 1, 0.06], [-1.1, DECK + 2.6, 1.38], [0, -0.7, 0]);
  });
  brazier(kit, 2.4, DECK, 1.2, { stone: true, size: 1.2 });
  kit.cylinder('timber', 0.07, 0.1, 7, [1.6, DECK + 3.5, -2.8], 6); kit.box('timber', [2.2, 0.09, 0.09], [2.6, DECK + 6.7, -2.8]);
  kit.within(move(2.7, DECK + 6.6, -2.74), () => hangBanner(kit, 1.7, 4.2, 1));
}
// One of the four walls without a gate: x along it, +z outward, 0 = its middle line.
function buttress(kit, x) {
  kit.box('stone', [1.5, 5.4, 1.7], [x, 2.5, 1.9]); kit.box('stone', [1.3, 2, 1], [x, 6.1, 1.6]);
  kit.slates([x - 0.85, 6.1, 1.6], [x + 0.85, 6.1, 1.6], [x - 0.85, 5.1, 2.95], [x + 0.85, 5.1, 2.95], 0.4); kit.slates([x - 0.75, 7.7, 1.2], [x + 0.75, 7.7, 1.2], [x - 0.75, 7, 2.25], [x + 0.75, 7, 2.25], 0.4);
}
/** Roofed wall walk between x0 and x1. */
function wallWalk(kit, x0, x1) {
  const n = Math.round((x1 - x0) / 2.6);
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; for (const z of [-1.15, 1.75]) kit.box('timber', [0.2, 2.7, 0.2], [x, 10.3, z]); kit.beam([x, 8.3, 1.3], [x, 9.4, 2.3], 0.16, 0.16); if (kit.detail) kit.beam([x, 11.6, 1.75], [x, 12.7, 0.3], 0.12, 0.12); }
  kit.box('plank', [x1 - x0 + 0.3, 1.15, 0.1], [(x0 + x1) / 2, 9.9, 1.9]); kit.box('timber', [x1 - x0 + 0.4, 0.2, 0.24], [(x0 + x1) / 2, 11.6, 1.75]); kit.box('timber', [x1 - x0 + 0.4, 0.2, 0.24], [(x0 + x1) / 2, 11.6, -1.15]);
  kit.slates([x0 - 0.5, 13.1, 0.3], [x1 + 0.5, 13.1, 0.3], [x0 - 0.5, 11.45, 2.5], [x1 + 0.5, 11.45, 2.5], 0.45); kit.slates([x1 + 0.5, 13.1, 0.3], [x0 - 0.5, 13.1, 0.3], [x1 + 0.5, 11.45, -1.9], [x0 - 0.5, 11.45, -1.9], 0.45);
  kit.box('timber', [x1 - x0 + 1, 0.16, 0.2], [(x0 + x1) / 2, 13.1, 0.3]);
}
const dressA = (kit) => { for (const x of [-21, -14, 14, 21]) buttress(kit, x); wallWalk(kit, -8.5, 8.5); };
const dressB = (kit) => { for (const x of [-19, -6.5, 6, 20]) buttress(kit, x); wallWalk(kit, -23, -11.5); wallWalk(kit, 11, 17); };

// ---------- before the south gate, and the avenues ----------

const COURT = { z: 80.2, r: 15 };       // as in blockout.json town.gates
/** Half round of flagstones with a kerb. */
function forecourt(kit) {
  const { r } = COURT; const g = new THREE.CircleGeometry(r, kit.detail ? 40 : 20, Math.PI, Math.PI).rotateX(-Math.PI / 2);
  const { position, uv } = g.attributes; for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 5.2, position.getZ(i) / 5.2); kit.push('stone', g);
  const n = kit.detail ? 26 : 12;
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI; if (Math.abs(a - 0.95) < 0.17 || Math.abs(a - 2.68) < 0.12 || Math.abs(a - 1.83) < 0.13) continue; kit.box('stone', [(Math.PI * r) / n - 0.05, 0.3, 0.42], [Math.cos(a) * r, -0.05, Math.sin(a) * r], [0, Math.PI / 2 - a, 0]); }
  kit.within(move(9.4, 0, 3.4, -0.5), () => cart(kit)); kit.barrel(-9.5, 2.6, 1); kit.barrel(-10.3, 3.2, 0.95); kit.crate(-8.6, 0, 3.2, 0.75, 0.4);
  // the gaps in the kerb are for the roads; signpost where the loggers' road leaves
  kit.box('timber', [0.2, 3, 0.2], [4.4, 1.4, 15.9]); kit.box('plank', [1.6, 0.3, 0.08], [5.1, 2.4, 15.96], [0, -0.35, 0.03]); kit.box('plank', [1.3, 0.28, 0.08], [3.9, 2, 16], [0, 0.6, -0.04]);
}
/** Banner of the two crests on a pole, or a fire on a pedestal. */
function crestPole(kit, half) {
  kit.box('stone', [0.8, 0.34, 0.8], [0, 0.17, 0]); kit.cylinder('iron', 0.055, 0.08, 5.2, [0, 2.8, 0], 7); kit.box('iron', [1.25, 0.07, 0.07], [0, 5.1, 0.04]); kit.push('brass', new THREE.ConeGeometry(0.09, 0.3, 6), [0, 5.55, 0]);
  kit.within(move(0, 5.05, 0.1), () => hangBanner(kit, 1.1, 2.9, half));
}
const AVENUES = [[-3.7, -60, 0], [3.7, -60, 0], [-3.7, -46.5, 0], [3.7, -46.5, 0], [50, -3.5, 1], [50, 3.5, 1], [66, -3.5, 1], [66, 3.5, 1], [-50, -3.5, 1], [-50, 3.4, 1], [-68, -3.5, 1], [-68, 3.3, 1]];

// ---------- edge of the slum ----------

const mid = fenceLine[Math.floor(fenceLine.length / 2)];
/** Round timber standing up, its grain along it. */
export function stake(top, bottom, h, sides) {
  const g = new THREE.CylinderGeometry(top, bottom, h, sides, 1, true); const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * h * 0.5, uv.getX(i) * bottom * 5);
  return g;
}
/** Stakes of all lengths along the outer line, open where the track comes in. */
function palisade(kit) {
  const [from, to] = FENCE.gap; const points = outerLine(FENCE.d, FENCE.from, FENCE.to, kit.detail ? 0.36 : 1.08);
  points.forEach(([x, z], i) => {
    const u = FENCE.from + i * (kit.detail ? 0.36 : 1.08); const roll = lumps(i * 1.7, 3, 121); if ((u > from && u < to) || lumps(u * 0.21, 9, 122) < 0.13) return;
    const h = 2.1 + lumps(u * 0.3, 2, 123) * 0.9 + roll * 0.35; const [ox, oz] = [(lumps(i * 2.1, 5, 124) - 0.5) * 0.16, (lumps(i * 2.7, 8, 125) - 0.5) * 0.16]; const lean = [(roll - 0.5) * 0.12, 0, (lumps(i * 3.3, 1, 126) - 0.5) * 0.12];
    if (!kit.detail) { const next = points[i + 1]; if (next) kit.box('timber', [1.1, h, 0.2], [x, h / 2 - 0.3, z], [0, -Math.atan2(next[1] - z, next[0] - x), 0]); return; }
    kit.push('timber', stake(0.15, 0.17, h, 5), [x + ox, h / 2 - 0.3, z + oz], lean); kit.push('plank', new THREE.CylinderGeometry(0.02, 0.15, 0.42, 5, 1, true), [x + ox - lean[2] * h * 0.5, h - 0.09, z + oz + lean[0] * h * 0.5], lean);
  });
  for (let i = 0; i + 1 < fenceLine.length; i++) { // rails on the inside
    const u = FENCE.from + i * 3; if ((u + 3 > from && u < to) || lumps(u * 0.21, 9, 122) < 0.13) continue; const [[ax, az], [bx, bz]] = [fenceLine[i], fenceLine[i + 1]]; const l = Math.hypot(bx - ax, bz - az); const [nx, nz] = [(bz - az) / l * 0.2, -(bx - ax) / l * 0.2]; const s = nx > 0 ? 1 : -1;
    kit.beam([ax + nx * s, 1.3, az + nz * s], [bx + nx * s, 1.38, bz + nz * s], 0.12, 0.1);
  }
}
const [entryA, entryB] = outerLine(FENCE.d, FENCE.gap[0], FENCE.gap[1], FENCE.gap[1] - FENCE.gap[0]);
/** Watch-post of old timber beside the opening, goods waiting on both sides. +z looks out over the meadow. */
function slumPost(kit) {
  const h = 5.4; const leg = (sx, sz, t) => [sx * (1.45 - 0.35 * t), h * t - 0.1, sz * (1.45 - 0.35 * t)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { kit.beam(leg(sx, sz, 0), leg(sx, sz, 1), 0.24); kit.box('timber', [0.15, 2.3, 0.15], [sx * 1.4, h + 1.15, sz * 1.4]); }
  for (const s of [-1, 1]) for (const t of [0.05, 0.5]) { kit.beam(leg(-1, s, t), leg(1, s, t + 0.45), 0.13); kit.beam(leg(s, 1, t), leg(s, -1, t + 0.45), 0.13); }
  kit.box('plank', [3.2, 0.16, 3.2], [0, h, 0]); for (const s of [-1, 1]) { kit.box('plank', [3.1, 0.75, 0.07], [0, h + 0.5, s * 1.5], [0, 0, s * 0.02]); if (s > 0) kit.box('plank', [0.07, 0.75, 3.1], [s * 1.5, h + 0.5, 0]); }
  kit.slates([-1.95, h + 2.6, -1.9], [1.95, h + 2.6, -1.9], [-1.95, h + 2.15, 1.9], [1.95, h + 2.15, 1.9], 0.5);
  for (const s of [-0.28, 0.28]) kit.beam([-2.5, -0.1, s], [-1.55, h + 0.5, s], 0.08, 0.08); for (let i = 1; i < (kit.detail ? 13 : 5); i++) { const t = i / (kit.detail ? 13 : 5); kit.box('plank', [0.07, 0.06, 0.62], [-2.5 + 0.95 * t, h * t, 0]); }
  kit.lantern(1.2, h + 1.8, 1.5);
}
export function cargo(kit) {
  kit.crate(0, -0.05, 0, 1, 0.1); kit.crate(1.1, -0.05, 0.15, 0.9, -0.2); kit.crate(0.5, 0.92, 0.1, 0.8, 0.5); kit.crate(-1.05, -0.05, 0.3, 0.7, 0.6); kit.within(move(0, -0.06, 0), () => { kit.barrel(1.95, 0.7, 1.05); kit.barrel(2.55, 0.1, 1); kit.barrel(0.5, 1.15, 0.95); });
  if (kit.detail) for (const [x, z, y] of [[-1.7, 0.9, 0.13], [-1.2, 1.2, 0.13], [-1.45, 1.05, 0.45]]) { const sack = new THREE.SphereGeometry(0.36, 8, 6); sack.scale(1.1, 0.7, 0.8); kit.push('canvas', sack, [x, y, z], [0, x * 3, 0]); }
}

// ---------- landing on the lake ----------

export function boat(kit, long = 5.2) {
  const n = kit.detail ? 9 : 5; const rows = Array.from({ length: n }, (_, i) => { const t = i / (n - 1); const w = Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.5) * (t > 0.6 ? 1 - ((t - 0.6) / 0.4) ** 2 : 1) * 0.85 + 0.03; const z = (t - 0.5) * long; const up = 0.55 + 0.3 * (2 * t - 1) ** 2; return [[-w, up], [-w * 0.72, 0.12], [0, -0.12], [w * 0.72, 0.12], [w, up]].map(([x, y]) => [x, y, z]); });
  const position = []; const uv = []; const quad = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) { position.push(...p); uv.push(p[2] / 1.6, (p[0] + p[1]) / 1.6); } };
  for (let i = 1; i < n; i++) for (let k = 1; k < 5; k++) { const q = [rows[i - 1][k - 1], rows[i][k - 1], rows[i][k], rows[i - 1][k]]; quad(...q); const inner = q.map(([x, y, z]) => [x * 0.93, y + 0.03, z]); quad(...inner.reverse()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); kit.push('plank', g);
  for (const s of [0, 4]) for (let i = 1; i < n; i++) kit.beam(rows[i - 1][s], rows[i][s], 0.09, 0.07); for (const z of [-0.9, 0.5]) kit.box('plank', [1.5, 0.06, 0.28], [0, 0.4, z]);
  for (const s of [-1, 1]) kit.beam([s * 0.25, 0.5, -1.7], [s * 0.4, 0.55, 1.4], 0.05, 0.05);
}
/** Pier, hoist and two boats. -z points out over the water, 0 = the edge of the grass. */
function landing(kit) {
  const [from, to] = [2.2, -9.5]; const n = kit.detail ? 28 : 7;
  for (let i = 0; i < n; i++) { const step = (from - to) / n; kit.box('plank', [2.7 + (lumps(i * 1.9, 2, 131) - 0.5) * 0.2, 0.1, step - (kit.detail ? 0.04 : 0)], [0, -0.02, from - (i + 0.5) * step], [0, (lumps(i * 2.3, 7, 132) - 0.5) * 0.02, 0]); }
  for (const s of [-1, 1]) { kit.beam([s * 1.1, -0.2, from], [s * 1.1, -0.2, to], 0.2, 0.22); for (let z = -0.6; z >= to; z -= 2.9) { const up = lumps(z * 3, s, 133) > 0.45 || z - 2.9 < to; kit.cylinder('timber', 0.15, 0.18, up ? 5.4 : 4.2, [s * 1.42, up ? -1.9 : -2.35, z], 7); if (kit.detail && up) kit.push('rope', new THREE.TorusGeometry(0.19, 0.04, 4, 9).rotateX(Math.PI / 2), [s * 1.42, 0.45, z]); } }
  // hoist on the bank
  kit.within(move(3.2, GRASS, 0.9), () => {
    kit.box('stone', [1.5, 0.3, 1.5], [0, 0.1, 0]); kit.box('timber', [0.34, 5.2, 0.34], [0, 2.7, 0]); kit.beam([0, 5, 0.6], [-0.6, 5.5, -3.9], 0.26); kit.beam([0, 2.9, 0], [-0.32, 5.2, -2.1], 0.2);
    for (const s of [-1, 1]) kit.beam([s * 1.1, 0.1, 0.9], [0, 2.6, 0], 0.16); kit.push('timber', new THREE.CylinderGeometry(0.2, 0.2, 0.9, 8).rotateZ(Math.PI / 2), [0, 1.2, 0.36]); kit.push('iron', new THREE.TorusGeometry(0.4, 0.035, 4, 12).rotateY(Math.PI / 2), [0.5, 1.2, 0.36]);
    kit.beam([-0.6, 5.45, -3.8], [-0.6, 2.6, -3.8], 0.04, 0.04, 'rope'); kit.beam([0, 5.2, 0.4], [0, 1.4, 0.4], 0.04, 0.04, 'rope'); kit.crate(-0.6, 1.6, -3.8, 0.95, 0.3);
  });
  kit.within(move(-2.9, GRASS, 2.2, 0.4), () => cargo(kit)); kit.within(move(4.6, GRASS, 4, 2.3), () => cart(kit));
  kit.within(move(-2.7, -2, -5.6, 0.12), () => boat(kit)); kit.within(move(2.6, -2, -7.4, Math.PI - 0.2), () => boat(kit, 4.6));
  kit.box('timber', [0.16, 2.6, 0.16], [-1.3, 1.1, 2]); kit.lantern(-1.3, 2.3, 1.75);
}

// ---------- woodcutters' camp ----------

/** Felled trunk with sawn ends, along z before it is turned. */
export function log(kit, r, long, [x, y, z], yaw = 0) {
  kit.within(move(x, y, z, yaw), () => {
    kit.push('timber', stake(r * 0.92, r, long, kit.detail ? 9 : 6), [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) kit.push('plank', new THREE.CircleGeometry(r * (s > 0 ? 0.92 : 1), kit.detail ? 9 : 6), [0, 0, (s * long) / 2], [0, s > 0 ? 0 : Math.PI, 0]);
  });
}
export function logPile(kit, long, base) {
  for (let row = 0; row < base; row++) for (let i = 0; i < base - row; i++) log(kit, 0.29 + lumps(row * 3 + i, 4, 141) * 0.07, long * (0.94 + lumps(i * 2.2, row, 142) * 0.1), [(i - (base - row - 1) / 2) * 0.68, 0.3 + row * 0.57, (lumps(i, row * 3, 143) - 0.5) * 0.4]);
  for (const s of [-1, 1]) for (const z of [-long * 0.3, long * 0.3]) kit.box('timber', [0.12, 1.3, 0.12], [s * (base * 0.34 + 0.16), 0.6, z], [0, 0, -s * 0.1]);
}
/** Open shed, log piles, saw trestle, chopping blocks, tent and fire. +z = towards the road. */
function camp(kit) {
  kit.within(move(0, GRASS, -5.6), () => {
    for (const x of [-3, 0, 3]) { kit.box('timber', [0.24, 2.7, 0.24], [x, 1.3, 1.8]); kit.box('timber', [0.24, 3.8, 0.24], [x, 1.85, -1.8]); kit.beam([x, 2.1, 1.8], [x + (x > 1 ? -0.8 : 0.8), 2.6, 1.8], 0.13); }
    kit.box('timber', [6.6, 0.22, 0.24], [0, 2.65, 1.8]); kit.slates([-3.6, 3.95, -2.2], [3.6, 3.95, -2.2], [-3.6, 2.6, 2.5], [3.6, 2.6, 2.5], 0.55);
    for (let i = 0, n = kit.detail ? 20 : 5; i < n; i++) kit.box('plank', [6.2 / n - 0.02, 3.4, 0.06], [-3.1 + ((i + 0.5) * 6.2) / n, 1.65, -1.92]);
    for (const s of [-1, 1]) kit.box('plank', [0.06, 1.5, 3.5], [s * 3.1, 0.75, 0]);
    for (let row = 0; row < 4; row++) for (let i = 0; i < (kit.detail ? 10 : 4); i++) kit.push('timber', new THREE.CylinderGeometry(0.13, 0.13, 0.5, 6).rotateX(Math.PI / 2), [-2.7 + i * (kit.detail ? 0.26 : 0.65), 0.16 + row * 0.25, -1.5]);
    kit.box('plank', [2, 0.1, 0.8], [1.7, 0.9, -1.2]); for (const s of [-0.85, 0.85]) kit.box('timber', [0.1, 0.85, 0.7], [1.7 + s, 0.43, -1.2]); kit.barrel(2.5, 0.6, 1); kit.lantern(0, 2.25, 1.6);
  });
  kit.within(move(-7.4, GRASS, 0.6, 0.35), () => logPile(kit, 6, 4)); kit.within(move(6.9, GRASS, -2.2, -0.2), () => logPile(kit, 5, 3)); 
  kit.within(move(4.6, GRASS, 3.6, 1.2), () => { // log on the saw trestle, with the big saw in it
    for (const z of [-1.3, 1.3]) for (const s of [-1, 1]) kit.beam([s * 0.6, 0, z], [-s * 0.25, 1.25, z], 0.13); log(kit, 0.26, 4, [0, 1.15, 0]);
    kit.box('steel', [1.7, 0.2, 0.025], [0, 1.38, 0.4], [0, 0, 0.12]); for (const s of [-1, 1]) kit.box('timber', [0.06, 0.4, 0.06], [s * 0.85, 1.5 + s * 0.1, 0.4]);
  });
  for (const [x, z, r, axe] of [[-1.6, 1.8, 0.4, 1], [-2.9, 3.6, 0.34, 0], [8.4, 4.4, 0.45, 0], [-9.6, -5.4, 0.42, 0], [2.4, 7.6, 0.36, 0]]) { // stumps and a chopping block
    kit.cylinder('timber', r, r * 1.2, 0.55, [x, 0.15, z], 9); kit.push('plank', new THREE.CircleGeometry(r * 0.98, 9).rotateX(-Math.PI / 2), [x, 0.43, z]);
    if (axe) { kit.beam([x, 0.5, z], [x + 0.55, 1.15, z + 0.1], 0.05, 0.05); kit.box('steel', [0.06, 0.22, 0.26], [x + 0.02, 0.5, z], [0, 0, 0.7]); }
  }
  kit.within(move(-3.4, GRASS, -1.6), () => { for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; kit.push('plaster', new THREE.IcosahedronGeometry(0.17, 0), [Math.cos(a) * 0.62, 0.08, Math.sin(a) * 0.62]); } brazier(kit, 0, -0.1, 0, { size: 0.7 }); });
  kit.within(move(-5.6, GRASS, -5.8, 0.7), () => { // ridge tent
    const [w, h, d] = [1.5, 2.1, 3.2]; const at = (s) => [[0, h, -d / 2], [0, h, d / 2], [s * w, 0, d / 2], [s * w, 0, -d / 2]]; const position = []; const uv = [];
    for (const s of [-1, 1]) { const [a, b, c, e] = at(s); for (const [p, u] of (s > 0 ? [[a, [0, 1]], [b, [1, 1]], [c, [1, 0]], [a, [0, 1]], [c, [1, 0]], [e, [0, 0]]] : [[a, [0, 1]], [c, [1, 0]], [b, [1, 1]], [a, [0, 1]], [e, [0, 0]], [c, [1, 0]]])) { position.push(...p); uv.push(...u); } }
    position.push(0, h, -d / 2, w, 0, -d / 2, -w, 0, -d / 2); uv.push(0.5, 1, 1, 0, 0, 0);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); kit.push('canvas', g);
    for (const z of [-d / 2, d / 2]) kit.box('timber', [0.08, h + 0.25, 0.08], [0, h / 2 + 0.1, z]);
  });
  kit.within(move(1.2, GRASS, 6, 1.9), () => { cart(kit); for (const [x, y] of [[-0.25, 1.05], [0.25, 1.05], [0, 1.45]]) log(kit, 0.2, 2.6, [x, y, 0]); });
  if (kit.detail) for (let i = 0; i < 60; i++) { const a = kit.rng() * 6.28; const r = kit.rng() * 9; kit.box('plank', [0.12 + kit.rng() * 0.2, 0.02, 0.06], [Math.cos(a) * r, GRASS + 0.06, Math.sin(a) * r], [0, kit.rng() * 3, 0]); }
}

// ---------- the whole ----------

/** [name, draw(kit), matrix, centre, distance of the detailed version, tint name]. */
export function outskirtWorks({ town: { wall }, citadel: { lake } }) {
  const works = []; const add = (name, draw, matrix, near, tint = 'granite') => { const { elements: e } = matrix; works.push([name, draw, matrix, V(e[12], e[13] + 2, e[14]), near, tint]); };
  wall.towers.forEach(([x, z], i) => { const kind = 'ABACABAC'[i]; if (kind !== 'C') add(kind === 'A' ? 'tower-roof' : 'tower-beacon', kind === 'A' ? towerRoof : towerBeacon, move(x, 0, z, Math.atan2(x, z)), 36, 'dark'); });
  [Math.PI / 4, (3 * Math.PI) / 4, -(3 * Math.PI) / 4, -Math.PI / 4].forEach((yaw, i) => add(`wall-dress-${i % 2}`, i % 2 ? dressB : dressA, move(Math.sin(yaw) * wall.apothem, 0, Math.cos(yaw) * wall.apothem, yaw), 40, 'dark'));
  add('south-forecourt', forecourt, move(0, 0.02, COURT.z), 34, 'paving');
  AVENUES.forEach(([x, z, along], i) => add(i % 4 < 2 ? `avenue-crest-${i % 2}` : 'avenue-fire', i % 4 < 2 ? (kit) => crestPole(kit, i % 2) : (kit) => brazier(kit, 0, 0, 0, { stone: true }), move(x, 0, z, along ? -Math.sign(x) * Math.PI / 2 : 0), 40));
  works.push(['slum-palisade', palisade, new THREE.Matrix4(), V(mid[0], 1, mid[1]), 62, 'granite']);
  const out = Math.atan2(entryA[0] + 79, entryA[1] + 0) ; const post = [entryA[0] + 2.4, entryA[1] + 3.4];
  add('slum-post', slumPost, move(post[0], 0, post[1], out), 45); add('slum-cargo', cargo, move(entryB[0] + 3.2, 0, entryB[1] - 3.2, 1.2), 36); add('slum-cargo', cargo, move(entryA[0] - 3.6, 0, entryA[1] + 6, 2.6), 36);
  const a = Math.atan2(0.81, -0.62); const [sx, sz] = shore(lake, a); add('lake-landing', landing, move(sx, 0, sz, Math.atan2(sx - lake.center[0], sz - lake.center[1])), 55);
  add('woodcutters-camp', camp, move(CAMP.x, 0, CAMP.z, Math.PI + 0.1), 55);
  return works;
}
export const FORECOURT = COURT;
