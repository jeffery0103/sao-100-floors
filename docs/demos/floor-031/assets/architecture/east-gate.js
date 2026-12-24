/**
 * The town gates (灰石鎮東、西、南、北門), after floors/floor-031/assets/eastgate.webp: twin piers bound with iron, a half-raised portcullis on chains,
 * a timbered watch room with an open gallery on top, and battlemented wall wings that replace the baked wall between two towers.
 * All four gates share one model; only the forecourt differs.
 * Local frame: metres, x along the wall, +z = outside. The gate stands on the wall line; ground at y = 0, wall top at 9.
 */
import * as THREE from 'three';
import { archPanel, battlement, brazier, bars, cart, chain, move, voussoirs, weaponRack } from './stonework.js';

export const WING = 27.6;       // half the length between the corner towers
const PIER = { in: 2.7, out: 6.5, front: 3.5, back: -3.1 };
const TOP = 11.4;
const ARCH = { r: 2.7, spring: 3.9 };

function slit(kit, x, y, z, side = 1) {
  kit.box('soot', [0.2, 1.4, 0.06], [x, y, z + side * 0.01]);
  if (kit.detail) for (const s of [-1, 1]) { kit.box('stone', [0.16, 1.7, 0.1], [x + s * 0.2, y, z + side * 0.02]); kit.box('stone', [0.62, 0.18, 0.12], [x, y + s * 0.86, z + side * 0.02]); }
}

function wing(kit, s) {
  const from = PIER.out - 0.3; const length = WING - from; const x = s * (from + length / 2);
  kit.box('stone', [length, 9.5, 2.6], [x, 4.25, 0]);
  kit.box('stone', [length, 0.7, 3.0], [x, -0.1, 0]);
  for (const side of [-1, 1]) {
    kit.box('stone', [length, 0.3, 0.45], [x, 8.55, side * 1.45]);
    if (kit.detail) for (let i = 0; i < 16; i++) kit.box('stone', [0.38, 0.5, 0.36], [x - length / 2 + 0.7 + i * 1.28, 8.2, side * 1.42]);
    kit.within(move(x, 0, 0), () => battlement(kit, length, 9, side * 1.4, side > 0 ? {} : { parapet: 0.9, high: 0.01, wide: 1 }));
  }
  for (const at of [11.5, 19.5]) { // buttresses with sloping caps
    kit.box('stone', [1.35, 5.2, 1.5], [s * at, 2.4, 1.9]); kit.box('stone', [1.2, 1.6, 0.9], [s * at, 5.7, 1.6]);
    kit.slates([s * at - 0.75, 5.75, 1.6], [s * at + 0.75, 5.75, 1.6], [s * at - 0.75, 4.95, 2.8], [s * at + 0.75, 4.95, 2.8], 0.4);
    kit.slates([s * at - 0.68, 7.1, 1.2], [s * at + 0.68, 7.1, 1.2], [s * at - 0.68, 6.45, 2.15], [s * at + 0.68, 6.45, 2.15], 0.4);
  }
  for (const at of [9, 15.5, 23.5]) slit(kit, s * at, 5, 1.3);
}

function gatehouse(kit) {
  const depth = PIER.front - PIER.back; const mid = (PIER.front + PIER.back) / 2; const wide = PIER.out - PIER.in;
  for (const s of [-1, 1]) {
    const x = s * (PIER.in + wide / 2);
    kit.box('stone', [wide, TOP + 0.5, depth], [x, (TOP - 0.5) / 2, mid]);
    kit.box('stone', [wide + 0.35, 0.9, depth + 0.35], [x, 0.2, mid]);
    for (const y of [1.9, 4.6, 7.6]) kit.box('iron', [wide + 0.1, 0.3, depth + 0.1], [x, y, mid]);
    if (kit.detail) for (const y of [1.9, 4.6, 7.6]) for (let i = 0; i < 5; i++) kit.push('steel', new THREE.IcosahedronGeometry(0.06, 0), [x - 1.5 + i * 0.75, y, PIER.front + 0.07]);
    slit(kit, x, 9.4, PIER.front); slit(kit, x, 6.1, PIER.front);
    kit.box('iron', [0.3, 0.3, 0.12], [x - s * 0.3, 3.2, PIER.front + 0.08]);
    kit.push('iron', new THREE.TorusGeometry(0.2, 0.045, 5, 12), [x - s * 0.3, 3.05, PIER.front + 0.18]);
  }
  kit.box('stone', [PIER.in * 2, 0.24, 3.4], [0, -0.112, 2.1]);   // threshold, from the paving to the road
  // vaulted passage, wall above it, dressed arch on both faces
  kit.within(move(0, ARCH.spring, mid), () => archPanel(kit, 'stone', PIER.in * 2 + 0.02, TOP - ARCH.spring, depth - 0.9, [{ w: ARCH.r * 2 - 0.02, h: ARCH.r }]));
  for (const z of [PIER.front - 0.5, PIER.back + 0.5]) voussoirs(kit, 0, ARCH.spring, z, ARCH.r - 0.1, { thick: 0.62, depth: 0.5, count: 15, jambs: ARCH.spring });
  kit.within(move(0, 0, 1.3), () => bars(kit, ARCH.r * 2 - 0.1, ARCH.spring + ARCH.r, { y: 3.1, spikes: true, step: 0.5 }));
  for (const s of [-1, 1]) { // leaves of the inner door, thrown open
    kit.box('plank', [0.16, 5, 2.4], [s * 2.5, 2.5, PIER.back + 1.4]);
    if (kit.detail) for (const y of [1, 2.6, 4.2]) kit.box('iron', [0.05, 0.16, 2.3], [s * 2.4, y, PIER.back + 1.4]);
  }
  // windlass and chains
  kit.push('iron', new THREE.CylinderGeometry(0.09, 0.09, 6.2, 8).rotateZ(Math.PI / 2), [0, 8.35, PIER.front + 0.1]);
  for (const s of [-1, 1]) {
    for (const z of [-0.14, 0.14]) kit.push('iron', new THREE.TorusGeometry(0.42, 0.07, 6, kit.detail ? 18 : 8).rotateY(Math.PI / 2), [s * 2.55 + z, 8.35, PIER.front + 0.32]);
    kit.push('timber', new THREE.CylinderGeometry(0.3, 0.3, 0.4, 10).rotateZ(Math.PI / 2), [s * 2.55, 8.35, PIER.front + 0.32]);
    chain(kit, [s * 2.55, 8.0, PIER.front + 0.6], [s * 4.3, 3.0, PIER.front + 0.25], 1.1, 0.2);
    chain(kit, [s * 2.45, 8.0, PIER.front + 0.3], [s * 2.0, 5.7, 1.4], 0.1, 0.17);
  }
}

// Watch room: stone ends, open timber gallery between them, slate roof.
function watchRoom(kit) {
  const W = 14.2; const D = 7.8; const z = 0.2; const y = TOP;
  kit.box('timber', [W, 0.36, D], [0, y + 0.18, z]);
  for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) { const x = -W / 2 + 0.4 + (i * (W - 0.8)) / 8; kit.beam([x, y + 0.02, z + s * (D / 2 - 0.05)], [x, y - 0.95, z + s * (D / 2 - 0.85)], 0.22, 0.22); }
  const floor = y + 0.36; const wall = 3.1;
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 1.75); const w = 3.2;
    kit.box('stone', [w, wall, D - 0.5], [x, floor + wall / 2, z]);
    for (const zz of [-1, 1]) {
      const face = z + zz * (D / 2 - 0.22);
      for (const e of [-1, 1]) { kit.box('timber', [0.24, wall, 0.2], [x + e * (w / 2 - 0.05), floor + wall / 2, face]); if (kit.detail) kit.beam([x + e * (w / 2 - 0.1), floor + 1, face], [x + e * 0.6, floor + 0.1, face], 0.16, 0.12); }
      slit(kit, x, floor + 1.7, z + zz * (D / 2 - 0.25), zz);
    }
    for (const zz of [-2.2, 0, 2.2]) kit.box('timber', [0.18, wall, 0.24], [s * (W / 2 - 0.12), floor + wall / 2, z + zz]);
    if (kit.detail) for (const zz of [-1.1, 1.1]) { kit.box('soot', [0.06, 1.1, 0.35], [s * (W / 2 - 0.14), floor + 1.7, z + zz]); kit.beam([s * (W / 2 - 0.1), floor + 0.1, z + zz * 0.3], [s * (W / 2 - 0.1), floor + 1, z + zz * 1.9], 0.12, 0.14); }
  }
  for (const zz of [-1, 1]) {
    const face = z + zz * (D / 2 - 0.25); const half = W / 2 - 3.4;
    for (let i = 0; i <= 3; i++) { const x = -half + (i * half * 2) / 3; kit.box('timber', [0.24, wall, 0.24], [x, floor + wall / 2, face]); for (const e of [-1, 1]) if (x + e * 0.8 > -half - 0.1 && x + e * 0.8 < half + 0.1) kit.beam([x, floor + wall - 0.85, face], [x + e * 0.75, floor + wall - 0.1, face], 0.13, 0.13); }
    const planks = kit.detail ? 24 : 6;
    for (let i = 0; i < planks; i++) kit.box('plank', [(half * 2) / planks - 0.03, 1.05, 0.06], [-half + ((i + 0.5) * half * 2) / planks, floor + 0.55, face]);
    kit.box('timber', [half * 2, 0.14, 0.22], [0, floor + 1.12, face]);
    kit.box('timber', [W, 0.28, 0.26], [0, floor + wall - 0.05, face]);
  }
  kit.within(move(0, 0, z), () => {
    kit.gableRoof({ w: W, d: D - 0.3, eaveY: floor + wall, rise: 4.0, overhang: 0.7 });
    for (const s of [-1, 1]) {
      kit.gable(s * (W / 2 - 0.1), floor + wall, 0, D - 0.3, 4.0, s, 'plank');
      kit.within(move(s * (W / 2 - 0.06), floor + wall, 0), () => { kit.box('timber', [0.16, 3.8, 0.2], [0, 1.9, 0]); kit.box('timber', [0.16, 0.2, 4], [0, 1.7, 0]); for (const e of [-1, 1]) kit.beam([0, 0.1, e * 0.4], [0, 1.6, e * 1.7], 0.14, 0.14); });
    }
  });
}

function watchPost(kit) {
  for (const s of [-1, 1]) brazier(kit, s * 7.6, -0.05, 4.9, { size: 1.15 });
  kit.within(move(-10, -0.05, 2.6), () => weaponRack(kit, 'poles', 2.2));
}

/** What stands on the forecourt of the east gate only. */
export function drawRoadside(kit) {
  kit.within(move(9.6, -0.05, 2.6), () => weaponRack(kit, 'poles', 1.8));
  kit.within(move(14.5, -0.1, 5.4, 1.9), () => cart(kit));
  // signpost at the fork
  kit.box('timber', [0.2, 3.1, 0.2], [6.2, 1.4, 11]);
  kit.box('plank', [1.7, 0.32, 0.08], [7.0, 2.5, 11.05], [0, 0.25, 0.03]); kit.box('plank', [1.4, 0.28, 0.08], [5.6, 2.05, 11.08], [0, -0.5, -0.04]);
  kit.barrel(9.4, 10.6, 1); kit.barrel(10.3, 11.1, 0.95); kit.crate(8.4, -0.05, 11.7, 0.75, 0.3); kit.crate(11.4, -0.05, 10.2, 0.6, -0.4);
  if (kit.detail) for (let i = 0; i < 46; i++) { const r = 0.07 + kit.rng() ** 3 * 0.5; kit.push('plaster', new THREE.IcosahedronGeometry(r, 0), [(kit.rng() - 0.5) * 40, -0.1 + r * 0.2, 4 + kit.rng() * 9], [kit.rng() * 3, kit.rng() * 3, 0]); }
}

/** One building for batchBuildings(): draw it with a builder. */
export function drawTownGate(kit) {
  for (const s of [-1, 1]) wing(kit, s);
  gatehouse(kit);
  watchRoom(kit);
  watchPost(kit);
}
