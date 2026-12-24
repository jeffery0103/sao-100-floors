/**
 * The central arena (中央演武場), after floors/floor-031/assets/greystone-village-arena.jpeg: a sunken sand floor, a horseshoe of
 * stone seats open to the plaza in the south, a gatehouse with a raised portcullis in the north, iron railings between stone posts.
 * The sizes are those of blockout.json `arena` (floor -1.4 m, podium 10.9-11.6 m, six tiers, outer wall 20.6-21.3 m), so the
 * spectators and the trial need no other numbers. World space: metres, arena centre at the origin, +z = south.
 * Angles: 0 = south, counter-clockwise toward east.
 */
import * as THREE from 'three';
import { clearBakedColumns, mulberry32 } from './building-kit.js';
import { makeCanvas, makeTexture, reliefMaps } from '../vegetation/forest.js';
import { archDoor, archPanel, balustrade, bars, bell, brazier, move, steps, voussoirs, weaponRack } from './stonework.js';
import { lumps } from '../materials/mud-ground.js';
import { bannerCloth, hangBanner } from '../../rooms/interiors.js';

const FLOOR = -1.4;
const PODIUM = [10.9, 11.6];
const TIER = { count: 6, rise: 0.36, depth: 1.5 };
const OUTER = [20.6, 21.3];
const OPEN = 0.64;                 // half of the southern opening
const STAIR = 1.3;                 // half width of the steps down to the sand
const NORTH = { half: 2.9, arch: 1.9, high: 3.9, top: 4.9, from: -10.8, to: -21.5 };
const TILE = 2.6; const FLAG = 5.2;     // flat stones are twice as large as those of a wall
const at = (r, a, y = 0) => [r * Math.sin(a), y, r * Math.cos(a)];
const on = (r, a, y = 0, turn = 0) => new THREE.Matrix4().makeRotationY(a + turn).setPosition(...at(r, a, y));   // local +z points outward

/** Part of a ring from angle a0 to a1. `faces`: t top, i inner side, o outer side, e both ends. */
function ring(kit, r0, r1, a0, a1, y0, y1, faces = 'tio', material = 'stone') {
  const n = Math.max(1, Math.ceil((a1 - a0) / (kit.detail ? 0.088 : 0.2)));
  const position = []; const normal = []; const uv = [];
  const quad = (corners, normals, uvs, tile = TILE) => {
    for (const k of [0, 1, 2, 0, 2, 3]) { position.push(...corners[k]); normal.push(...normals[k]); uv.push(uvs[k][0] / tile, uvs[k][1] / tile); }
  };
  const middle = (r0 + r1) / 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n; const b = a0 + ((a1 - a0) * (i + 1)) / n;
    const out = (t, s) => [Math.sin(t) * s, 0, Math.cos(t) * s]; const up = [0, 1, 0];
    if (faces.includes('t')) quad([at(r0, a, y1), at(r1, a, y1), at(r1, b, y1), at(r0, b, y1)], [up, up, up, up], [[a * middle, r0], [a * middle, r1], [b * middle, r1], [b * middle, r0]], FLAG);
    if (faces.includes('i')) quad([at(r0, b, y0), at(r0, a, y0), at(r0, a, y1), at(r0, b, y1)], [out(b, -1), out(a, -1), out(a, -1), out(b, -1)], [[b * r0, y0], [a * r0, y0], [a * r0, y1], [b * r0, y1]]);
    if (faces.includes('o')) quad([at(r1, a, y0), at(r1, b, y0), at(r1, b, y1), at(r1, a, y1)], [out(a, 1), out(b, 1), out(b, 1), out(a, 1)], [[a * r1, y0], [b * r1, y0], [b * r1, y1], [a * r1, y1]]);
  }
  if (faces.includes('e')) for (const [a, s] of [[a0, -1], [a1, 1]]) {
    const side = [Math.cos(a) * s, 0, -Math.sin(a) * s]; const p = [at(r0, a, y0), at(r1, a, y0), at(r1, a, y1), at(r0, a, y1)]; const t = [[r0, y0], [r1, y0], [r1, y1], [r0, y1]];
    if (s > 0) { p.reverse(); t.reverse(); }
    quad(p, [side, side, side, side], t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  kit.push(material, g);
}

// Stone post with a cap; the same shape everywhere, as in the picture.
function pier(kit, r, a, y0, y1, w = 0.6, deep = w) {
  kit.within(on(r, a), () => {
    kit.box('stone', [w, y1 - y0, deep], [0, (y0 + y1) / 2, 0]);
    kit.box('stone', [w + 0.16, 0.16, deep + 0.16], [0, y1 + 0.06, 0]);
    if (kit.detail) kit.push('stone', new THREE.ConeGeometry((w + 0.1) * 0.7, 0.2, 4).rotateY(Math.PI / 4), [0, y1 + 0.23, 0]);
  });
}

// Iron railing on the podium between the angles a and b.
function railing(kit, r, a, b, y, h = 1.0) {
  const step = kit.detail ? 0.0195 : 0.09; const n = Math.max(2, Math.round((b - a) / step)); const parts = Math.max(1, Math.round((b - a) / 0.11));
  for (let i = 1; i < n; i++) { const t = a + ((b - a) * i) / n; kit.push('iron', new THREE.CylinderGeometry(0.024, 0.024, h, 3, 1, true), at(r, t, y + h / 2), [0, t, 0]); }
  for (let i = 0; i < parts; i++) for (const v of [0.12, h - 0.06]) kit.beam(at(r, a + ((b - a) * i) / parts, y + v), at(r, a + ((b - a) * (i + 1)) / parts, y + v), 0.055, 0.055, 'iron');
}

function podium(kit) {
  const north = Math.asin((NORTH.half - 0.1) / PODIUM[0]); const south = Math.asin(STAIR / PODIUM[0]);
  const step = Math.PI / 12;
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [south, Math.PI - north] : [-Math.PI + north, -south];
    ring(kit, PODIUM[0], PODIUM[1], a, b, FLOOR - 0.15, 0.36, 'tio');
    ring(kit, PODIUM[0] - 0.1, PODIUM[0], a, b, FLOOR - 0.15, FLOOR + 0.3, 'ti');            // foot of the wall
    ring(kit, PODIUM[0] - 0.12, PODIUM[1] + 0.02, a, b, 0.32, 0.48, 'tio');                   // coping
    const posts = [south + 0.03];
    for (let t = step; t < Math.PI - north - 0.1; t += step) posts.push(t);
    posts.push(Math.PI - north);
    posts.forEach((t, i) => {
      if (i && i < posts.length - 1) pier(kit, 11.2, s * t, FLOOR - 0.1, 1.4, 0.55, 0.72);
      if (i) railing(kit, 11.25, Math.min(s * posts[i - 1], s * t) + 0.025, Math.max(s * posts[i - 1], s * t) - 0.025, 0.48);
    });
  }
}

const AISLES = [0.98, 1.57, 2.16];     // steps between the seats, both sides
function seats(kit) {
  for (const s of [-1, 1]) {
    for (let t = 0; t < TIER.count; t++) {
      const r0 = PODIUM[1] + TIER.depth * t; const r1 = r0 + TIER.depth; const y = TIER.rise * (t + 1);
      const end = Math.PI - Math.asin((NORTH.half - 0.15) / (r0 + 0.7));
      const [a, b] = s > 0 ? [OPEN, end] : [-end, -OPEN];
      ring(kit, r0, r1, a, b, 0, y, 'ti');
      ring(kit, r0 - 0.07, r0 + (kit.detail ? 0.62 : 0.4), a, b, y - 0.03, y + 0.055, 'tio');    // the seat stone: a little proud, with a shadow under it
      for (const aisle of AISLES) kit.within(on(r0 - 0.2, s * aisle), () => {
        kit.box('stone', [1.3, TIER.rise / 2, 0.42], [0, y - TIER.rise * 0.75, 0]);
        kit.box('stone', [1.34, 0.05, 1.55], [0, y + 0.05, 0.95]);
      });
    }
    // The end of the seats stands on a stepped wall beside the opening.
    for (let t = 0; t < TIER.count; t++) kit.within(on(PODIUM[1] + TIER.depth * (t + 0.5), s * (OPEN - 0.006)), () => {
      const y = TIER.rise * (t + 1) + 0.62;
      kit.box('stone', [0.42, y, TIER.depth + 0.02], [0, y / 2, 0]); kit.box('stone', [0.56, 0.12, TIER.depth + 0.04], [0, y + 0.05, 0]);
    });
    pier(kit, PODIUM[1] + 0.1, s * OPEN, -0.05, 1.75, 0.8);
    pier(kit, PODIUM[1] + TIER.depth * 3, s * OPEN, 0, 2.45, 0.75);
    pier(kit, OUTER[0] + 0.3, s * OPEN, 0, 3.5, 1);
  }
}

function outerWall(kit) {
  const north = Math.asin((NORTH.half - 0.1) / OUTER[1]); const step = Math.PI / 12;
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [OPEN, Math.PI - north] : [-Math.PI + north, -OPEN];
    ring(kit, OUTER[0], OUTER[1], a, b, 0, 2.95, 'tio');
    ring(kit, OUTER[0] - 0.1, OUTER[1] + 0.12, a, b, 2.9, 3.08, 'tio');
    ring(kit, OUTER[1], OUTER[1] + 0.28, a, b, 0, 0.42, 'to');
    if (kit.detail) ring(kit, OUTER[1], OUTER[1] + 0.09, a, b, 2.1, 2.24, 'to');
    for (let t = OPEN + step * 0.9; t < Math.PI - north - 0.1; t += step) {
      if (Math.abs(t - Math.PI / 2) < 0.1) continue;
      pier(kit, OUTER[0] + 0.45, s * t, 0, 3.4, 0.85, 1.1);
    }
    // Way in from the street, under the seats.
    kit.within(on(OUTER[1], s * (Math.PI / 2)), () => {
      kit.box('stone', [2.9, 3.3, 0.5], [0, 1.65, 0.1]); kit.box('stone', [3.15, 0.16, 0.7], [0, 3.36, 0.1]);
      kit.push('soot', new THREE.CircleGeometry(0.85, 12, 0, Math.PI), [0, 1.55, 0.36]); kit.box('soot', [1.7, 1.55, 0.02], [0, 0.78, 0.355]);
      kit.within(move(0, 0, 0.4), () => archDoor(kit, 1.6, 2.35));
      voussoirs(kit, 0, 1.55, 0.4, 0.82, { thick: 0.34, depth: 0.26, count: 9, jambs: 1.55 });
      kit.box('stone', [2.3, 0.14, 0.7], [0, 0.05, 0.7]);
    });
  }
}

// The way from the plaza: paving, steps down to the sand between two fire bowls.
function southSteps(kit) {
  ring(kit, 13.7, 22, -0.131, 0.131, -0.2, 0.004, 't');
  kit.within(new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(0, FLOOR, 10.98), () => steps(kit, 8, 0.34, 0.175, STAIR * 2, -0.2));
  for (const s of [-1, 1]) {
    kit.box('stone', [0.62, 1.6, 2.9], [s * (STAIR + 0.31), -0.79, 12.4]);
    kit.box('stone', [0.34, 0.5, 2.5], [s * (STAIR + 0.2), 0.24, 12.5]); kit.box('stone', [0.46, 0.1, 2.6], [s * (STAIR + 0.2), 0.52, 12.5]);
    kit.box('stone', [1.05, 1.9, 0.95], [s * (STAIR + 0.52), -0.5, 11.2]);
    brazier(kit, s * (STAIR + 0.52), 0.45, 11.2, { stone: true });
    pier(kit, 13.95, s * Math.asin((STAIR + 0.2) / 13.95), 0, 1.15, 0.55);
  }
}

// The fighters' gate: a vaulted passage that slopes down from the street to the sand.
function northGate(kit) {
  const { half, arch, high, top, from, to } = NORTH; const mid = (from + to) / 2; const long = from - to; const spring = FLOOR + high - arch;
  kit.within(move(0, FLOOR, mid), () => archPanel(kit, 'stone', half * 2, top, long, [{ w: arch * 2, h: high }]));
  const slope = Math.hypot(long, -FLOOR); kit.box('stone', [arch * 2 + 0.1, 0.4, slope], [0, FLOOR / 2 - 0.19, mid], [Math.atan2(-FLOOR, long), 0, 0]);
  kit.box('stone', [half * 2, 0.3, 1.2], [0, -0.14, to - 0.55]);
  voussoirs(kit, 0, spring, from + 0.06, arch - 0.06, { thick: 0.5, depth: 0.36, count: 13, jambs: high - arch });
  voussoirs(kit, 0, spring, to - 0.06, arch - 0.06, { thick: 0.5, depth: 0.36, count: 13, jambs: spring });
  kit.within(move(0, FLOOR, from - 0.45), () => bars(kit, arch * 2 - 0.1, high - 0.05, { y: 2.6, spikes: true, step: 0.38 }));   // raised: one walks through
  const y = FLOOR + top;
  kit.box('stone', [half * 2 + 0.3, 0.22, long + 0.3], [0, y + 0.05, mid]);
  for (const s of [-1, 1]) {
    balustrade(kit, [s * (half - 0.2), y + 0.12, from - 0.3], [s * (half - 0.2), y + 0.12, to + 0.3], { height: 0.9, spacing: 0.5 });
    kit.box('stone', [0.95, top + 0.3, 0.8], [s * (half - 0.1), FLOOR + (top + 0.3) / 2, from + 0.02]);
    kit.box('stone', [1.15, 0.2, 1], [s * (half - 0.1), y + 0.4, from + 0.02]);
    if (kit.detail) kit.push('stone', new THREE.ConeGeometry(0.62, 0.42, 4).rotateY(Math.PI / 4), [s * (half - 0.1), y + 0.7, from + 0.02]);
    kit.box('iron', [0.14, 0.9, 0.05], [s * (half - 0.1), 0.9, from + 0.44]); brazier(kit, s * (half + 0.9), FLOOR, from + 1.3, { size: 1.1 });
  }
  balustrade(kit, [-half + 0.4, y + 0.12, from - 0.12], [half - 0.4, y + 0.12, from - 0.12], { height: 0.9, spacing: 0.4, posts: false });
  kit.within(move(0, y + 0.16, mid + 2.4), () => { // the judges' bench
    kit.box('timber', [3.2, 0.12, 0.5], [0, 0.5, 0]); kit.box('timber', [3.2, 0.7, 0.1], [0, 0.95, -0.28]);
    for (const x of [-1.4, 0, 1.4]) kit.box('timber', [0.14, 0.5, 0.44], [x, 0.25, 0]);
  });
}

// Straw man on a post: sacking body, crossbar, round shield on some.
function strawMan(kit, shield) {
  for (const turn of [0, Math.PI / 2]) kit.box('timber', [1, 0.12, 0.14], [0, 0.06, 0], [0, turn, 0]);
  kit.cylinder('timber', 0.06, 0.08, 1.9, [0, 0.95, 0], 6);
  kit.beam([-0.62, 1.36, 0], [0.62, 1.4, 0], 0.08, 0.08);
  const body = [[0, 0.72], [0.2, 0.74], [0.26, 0.95], [0.24, 1.2], [0.29, 1.4], [0.16, 1.52], [0, 1.53]].map(([r, y]) => new THREE.Vector2(r, y));
  kit.push('canvas', new THREE.LatheGeometry(body, kit.detail ? 10 : 5));
  kit.push('canvas', new THREE.SphereGeometry(0.16, kit.detail ? 9 : 5, kit.detail ? 7 : 4), [0, 1.72, 0]);
  if (!kit.detail) return;
  for (const [y, r] of [[0.9, 0.262], [1.2, 0.252], [1.55, 0.12]]) kit.push('rope', new THREE.TorusGeometry(r, 0.022, 3, 9).rotateX(Math.PI / 2), [0, y, 0]);
  for (const s of [-1, 1]) { kit.push('canvas', new THREE.CylinderGeometry(0.07, 0.09, 0.42, 7).rotateZ(Math.PI / 2), [s * 0.4, 1.39, 0]); for (let i = 0; i < 3; i++) kit.beam([s * 0.62, 1.39, 0], [s * 0.78, 1.33 + i * 0.04, (i - 1.5) * 0.05], 0.015, 0.015, 'rope'); }
  if (shield) { kit.push('plank', new THREE.CylinderGeometry(0.3, 0.3, 0.05, 14).rotateX(Math.PI / 2), [0.5, 1.28, 0.14]); kit.push('iron', new THREE.TorusGeometry(0.3, 0.025, 4, 14), [0.5, 1.28, 0.15]); kit.push('iron', new THREE.SphereGeometry(0.08, 7, 5), [0.5, 1.28, 0.18]); }
}

// Everything on the sand stands near the wall, so that the middle is free for the trial.
function training(kit) {
  [1.28, 1.74, 2.05, 2.52].forEach((a, i) => { for (const s of [-1, 1]) kit.within(on(9.75, s * a, FLOOR, Math.PI + (i - 1.5) * 0.15), () => strawMan(kit, (i + s) % 2)); });
  for (const [a, kind, w] of [[0.95, 'swords', 2.2], [-0.95, 'poles', 2.4], [2.29, 'poles', 2.4], [-2.29, 'swords', 2.2], [-1.5, 'swords', 1.9], [1.5, 'poles', 2]]) kit.within(on(10.35, a, FLOOR, Math.PI), () => weaponRack(kit, kind, w));
  for (const [x, z, half] of [[-8.2, 5.2, 0], [6.4, 7.6, 1]]) { // the two crests on their poles
    kit.cylinder('iron', 0.055, 0.08, 6.5, [x, FLOOR + 3.25, z - 0.06], 7); kit.box('iron', [1.7, 0.07, 0.07], [x, FLOOR + 6.2, z - 0.02]);
    kit.box('stone', [0.7, 0.3, 0.7], [x, FLOOR + 0.13, z - 0.06]); kit.push('brass', new THREE.ConeGeometry(0.09, 0.3, 6), [x, FLOOR + 6.62, z - 0.06]);
    kit.within(move(x, FLOOR + 6.15, z + 0.06, 0.15 - half * 0.3), () => hangBanner(kit, 1.45, 3.9, half));
  }
  // The judge's stand with the bell that opens and ends a round.
  kit.within(on(9.3, -0.56, FLOOR, Math.PI), () => {
    kit.box('plank', [2, 0.14, 1.5], [0, 0.78, 0]); for (const x of [-0.9, 0.9]) for (const z of [-0.65, 0.65]) kit.box('timber', [0.16, z > 0 ? 0.8 : 1.75, 0.16], [x, z > 0 ? 0.4 : 0.87, z]);
    kit.box('timber', [2, 0.1, 0.1], [0, 1.7, -0.65]); for (const [y, z] of [[0.26, 1.15], [0.52, 0.95]]) kit.box('plank', [0.9, 0.09, 0.3], [-0.3, y, z]); kit.box('plank', [1.8, 0.5, 0.05], [0, 1.25, -0.68]);
    kit.box('timber', [0.16, 3.4, 0.16], [0.9, 1.7, 0]); kit.box('timber', [0.95, 0.13, 0.13], [0.55, 3.35, 0]); kit.beam([0.9, 2.8, 0], [0.45, 3.3, 0], 0.09, 0.09);
    bell(kit, 0.25, 2.72, 0, 0.95);
  });
  // Left by the plaza side of the opening.
  for (const s of [-1, 1]) {
    const [x, , z] = at(17.6, s * 0.52);
    kit.barrel(x, z, 1); kit.crate(x + s * 0.9, 0, z + 0.3, 0.7, 0.3 * s); if (s > 0) kit.crate(x + 0.95, 0.7, z + 0.32, 0.5, -0.2); else kit.barrel(x - 0.2, z + 0.95, 0.9);
    kit.within(on(16, s * 0.545, 0, -s * Math.PI / 2), () => weaponRack(kit, 'swords', 1.8));
  }
}

/** One building for batchBuildings(): draw it with a builder. */
export function drawArena(kit) {
  podium(kit);
  seats(kit);
  outerWall(kit);
  southSteps(kit);
  northGate(kit);
  training(kit);
}

/** The two doors in the outer wall, as [position, outward direction]. */
export const arenaDoors = () => [1, -1].map((s) => [new THREE.Vector3(s * (OUTER[1] + 0.45), 0, 0), new THREE.Vector3(s, 0, 0)]);

/** Both crests of the citadel on the two towers of its gate (blockout.json citadel.gate), in place of the plain ones in the town model. */
export function drawCitadelBanners(kit) {
  for (const s of [-1, 1]) kit.within(move(s * 8, 36.6, -109.75), () => hangBanner(kit, 3.5, 11, s < 0 ? 0 : 1));
}
export const crestCloth = () => new THREE.MeshStandardMaterial({ map: bannerCloth(), roughness: 0.95, side: THREE.DoubleSide });

/** Take away the arena baked into the town model. */
export function clearBakedArena(townRoot) {
  const whole = [{ x: 0, y: -2, z: 0, radius: 21.95, height: 9 }];
  for (const name of ['limestone', 'stone_dark', 'iron', 'wood', 'timber', 'steel', 'void', 'emissive', 'fabric', 'sand']) clearBakedColumns(townRoot, name, whole);
  // the slices of paving where the southern steps go down
  clearBakedColumns(townRoot, 'cobble', [[11, 1.7], [14.7, 1.9], [18.33, 2.4]].map(([z, radius]) => ({ x: 0, y: -0.8, z, radius, height: 1 })));
}

/** Spectators whose place is now the southern opening or the gatehouse move along their own row. */
export function seatSpectator(person) {
  if (person.zone !== 'stands') return person;
  const r = Math.hypot(person.x, person.z); const a = Math.atan2(person.x, person.z); const s = a < 0 ? -1 : 1; const size = Math.abs(a);
  const wanted = size < OPEN + 0.06 ? OPEN + 0.14 + size * 1.1 : Math.PI - size < 0.32 ? Math.PI - 0.45 - (Math.PI - size) : size;
  if (wanted === size) return person;
  return { ...person, x: r * Math.sin(s * wanted), z: r * Math.cos(s * wanted), yaw: s * wanted + Math.PI };
}

// Raked sand, trodden: seamless, 3.6 m across.
function sandTextures(rng) {
  const size = 512; const colour = makeCanvas(size); const height = makeCanvas(size);
  const c = colour.getContext('2d'); const h = height.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#b79d74'; c.fillRect(0, 0, size, size); h.fillStyle = '#808080'; h.fillRect(0, 0, size, size);
  const blob = (ctx, x, y, r, fill, alpha, squash = 1, turn = 0) => {
    ctx.globalAlpha = alpha; ctx.fillStyle = fill;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) if (x + dx > -r * 1.3 && x + dx < size + r * 1.3 && y + dy > -r * 1.3 && y + dy < size + r * 1.3) { ctx.beginPath(); ctx.ellipse(x + dx, y + dy, r, r * squash, turn, 0, 7); ctx.fill(); }
  };
  const any = () => rng() * size;
  for (let i = 0; i < 220; i++) { const x = any(); const y = any(); const r = 18 + rng() * 50; const dark = rng() < 0.5; const turn = rng() * 3; blob(c, x, y, r, dark ? '#8f7750' : '#d0b88d', 0.1, 0.6, turn); blob(h, x, y, r, dark ? '#000' : '#fff', 0.05, 0.6, turn); }
  for (let i = 0; i < 5200; i++) { const x = any(); const y = any(); const l = rng(); blob(c, x, y, 0.6 + rng() * 1.5, l < 0.5 ? '#7d6846' : '#e0cda6', 0.3); blob(h, x, y, 0.8 + rng() * 1.8, l < 0.5 ? '#303030' : '#e0e0e0', 0.25); }
  for (let i = 0; i < 95; i++) { // boot marks: a dent with a raised rim
    const x = any(); const y = any(); const turn = rng() * 6.3;
    for (const [d, r] of [[0, 10], [17, 7]]) { const q = [x + Math.cos(turn) * d, y + Math.sin(turn) * d]; blob(h, ...q, r + 3, '#e8e8e8', 0.3, 0.55, turn); blob(h, ...q, r, '#202020', 0.45, 0.5, turn); blob(c, ...q, r, '#86704c', 0.3, 0.5, turn); }
  }
  for (let i = 0; i < 26; i++) { // scuffs from turning feet
    const x = any(); const y = any(); const r = 16 + rng() * 34; const from = rng() * 6.3;
    for (const [ctx, stroke, w, alpha] of [[h, '#282828', 6, 0.3], [h, '#f0f0f0', 2, 0.3], [c, '#8d7650', 6, 0.22]]) for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { ctx.globalAlpha = alpha; ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x + dx, y + dy, r + (w === 2 ? 4 : 0), from, from + 1.1); ctx.stroke(); }
  }
  for (let i = 0; i < 60; i++) { const x = any(); const y = any(); const r = 1.5 + rng() * 3.5; blob(c, x + 1, y + 1.5, r + 1, '#5e4d34', 0.5); blob(c, x, y, r, '#a8a08f', 0.9, 0.75, i); blob(h, x, y, r, '#fff', 0.7, 0.75, i); }
  c.globalAlpha = h.globalAlpha = 1;
  return { map: makeTexture(colour, THREE.SRGBColorSpace, true), ...reliefMaps(height, 512, 2.2, () => 242, true) };
}

/** The sand: one mesh, darker and heaped against the wall, trodden pale in the middle. */
export function createArenaFloor() {
  const g = new THREE.RingGeometry(0.01, 11.05, 64, 12).rotateX(-Math.PI / 2);
  const p = g.attributes.position; const uv = g.attributes.uv; const colour = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); const z = p.getZ(i); const r = Math.hypot(x, z);
    const edge = THREE.MathUtils.smoothstep(r, 8.4, 11); const patch = lumps(x * 0.45, z * 0.45, 7) - 0.5;
    const l = 1.04 - edge * 0.3 + patch * 0.3 + (r < 5.5 ? 0.06 : 0);
    p.setY(i, FLOOR + 0.004 + edge * (0.05 + patch * 0.06)); uv.setXY(i, x / 3.6, -z / 3.6); colour.push(l, l * (0.99 - edge * 0.02), l * (0.97 - edge * 0.05));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  g.computeVertexNormals();
  const { map, normalMap, orm } = sandTextures(mulberry32(31097));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalness: 0, vertexColors: true, color: 0xd6cdbd }));
  mesh.name = 'arena_sand';
  mesh.receiveShadow = true;
  return mesh;
}
