/**
 * Floor 31 arrivals market, round the teleport gate and up to the south gate: covered stalls in lanes, a roofed well, a
 * notice board, a cart, tables and lamps. It stands where the town model has a white stone terrace and bare paving.
 * Local origin = town.market.center in blockout.json, +z = south. The avenue to the south gate stays open.
 * Drawn from the lore of a busy arrivals square; there is no picture of it. Same kit and materials as the town.
 */
import * as THREE from 'three';
import { SWATCHES } from './building-kit.js';
import { brazier, cart, drum, move, weaponRack } from './stonework.js';

const STALL = { w: 4.4, d: 2.8, eave: 2.35, ridge: 3.35 };

/** A cloth sheet through four corners (top left, top right, bottom left, bottom right) in one dye of the cloth texture. */
function sheet(kit, swatch, [a, b, c, d], { sag = 0, cols = 8, rows = 3 } = {}) {
  const [nx, ny] = kit.detail ? [cols, rows] : [1, 1];
  const g = new THREE.PlaneGeometry(1, 1, nx, ny);
  const p = g.attributes.position; const uv = g.attributes.uv;
  const [A, B, C, D] = [a, b, c, d].map((v) => new THREE.Vector3(...v));
  const top = new THREE.Vector3(); const low = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i); const v = 1 - uv.getY(i);
    top.lerpVectors(A, B, u).lerp(low.lerpVectors(C, D, u), v);
    p.setXYZ(i, top.x, top.y - Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * sag, top.z);
    uv.setXY(i, ((swatch % SWATCHES) + 0.06 + u * 0.88) / SWATCHES, (SWATCHES - 1 - Math.floor(swatch / SWATCHES) + 0.06 + (1 - v) * 0.88) / SWATCHES);
  }
  g.computeVertexNormals();
  kit.push('cloth', g);
}

const lump = (kit, material, r, at, squash = 1) => kit.push(material, new THREE.IcosahedronGeometry(r, kit.detail ? 1 : 0).scale(1, squash, 1), at, [0, kit.rng() * 3, 0]);

// Open boxes tilted towards the buyer, heaped with one kind of thing.
function trays(kit, material, r, squash, xs) {
  for (const x of xs) {
    kit.within(new THREE.Matrix4().makeRotationX(0.3).setPosition(x, 1.02, 0.95), () => {
      kit.box('crate', [0.8, 0.14, 0.62], [0, 0, 0]);
      const n = kit.detail ? 12 : 3;
      for (let i = 0; i < n; i++) lump(kit, material, kit.detail ? r : r * 1.7, [((i % 4) - 1.5) * (kit.detail ? 0.18 : 0.3), 0.1 + (i % 3) * 0.015, (Math.floor(i / 4) - 1) * (kit.detail ? 0.18 : 0)], squash);
    });
  }
}

/** Paint a part in one dye of the cloth texture. */
function dyed(kit, swatch, g, at, turn) {
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, ((swatch % SWATCHES) + 0.1 + uv.getX(k) * 0.8) / SWATCHES, (SWATCHES - 1 - Math.floor(swatch / SWATCHES) + 0.1 + uv.getY(k) * 0.8) / SWATCHES);
  kit.push('cloth', g, at, turn);
}

function pot(kit, x, y, z, size, swatch) {
  const profile = [[0, 0], [0.11, 0], [0.19, 0.14], [0.17, 0.27], [0.08, 0.35], [0.12, 0.42]].map(([r, h]) => new THREE.Vector2(r * size, h * size));
  dyed(kit, swatch, new THREE.LatheGeometry(kit.detail ? profile : [profile[0], profile[1], profile[2], profile[5]], kit.detail ? 10 : 5), [x, y, z]);
}

const GOODS = {
  bread(kit) {
    for (const x of [-1.5, -0.5, 0.5, 1.5]) kit.within(new THREE.Matrix4().makeRotationX(0.25).setPosition(x, 1.03, 0.9), () => {
      kit.box('crate', [0.86, 0.08, 0.62], [0, 0, 0]);
      for (let i = 0; i < (kit.detail ? 6 : 2); i++) kit.push('rope', new THREE.IcosahedronGeometry(0.12, kit.detail ? 1 : 0).scale(x > 0 ? 1 : 0.75, 0.6, x > 0 ? 1 : 2), [((i % 3) - 1) * 0.26, 0.09, x > 0 ? (i < 3 ? -0.15 : 0.15) : (i < 3 ? -0.02 : 0.02)]);
    });
    kit.crate(-1.5, 0, -0.8, 0.6, 0.15); dyed(kit, 1, new THREE.SphereGeometry(0.34, 8, 6).scale(1, 1.25, 0.9), [1.5, 0.4, -0.75]); dyed(kit, 3, new THREE.SphereGeometry(0.32, 8, 6).scale(1, 1.2, 0.9), [0.85, 0.37, -0.85]);
  },
  fish(kit) {
    for (const x of [-1.35, 0, 1.35]) kit.within(new THREE.Matrix4().makeRotationX(0.28).setPosition(x, 1.04, 0.92), () => {
      kit.box('crate', [1.15, 0.12, 0.66], [0, 0, 0]);
      for (let i = 0; i < (kit.detail ? 6 : 3); i++) {
        const at = kit.detail ? -0.45 + i * 0.18 : -0.35 + i * 0.35;
        kit.push('steel', new THREE.OctahedronGeometry(0.1, kit.detail ? 1 : 0).scale(0.55, 0.45, 2.2), [at, 0.1, 0], [0, 0.12, 0]);
        if (kit.detail) kit.push('steel', new THREE.ConeGeometry(0.07, 0.12, 4).rotateX(-Math.PI / 2).scale(1, 0.3, 1), [at - 0.03, 0.1, -0.24]);
      }
    });
    kit.beam([-1.9, 2.05, 0.2], [1.9, 2.05, 0.2], 0.05);
    for (let i = 0; i < (kit.detail ? 7 : 3); i++) kit.push('steel', new THREE.OctahedronGeometry(0.1, 0).scale(0.5, 2.1, 0.8), [-1.4 + i * (kit.detail ? 0.45 : 1.2), 1.82, 0.2]);
    kit.barrel(1.7, -0.75, 0.9); kit.barrel(1.0, -0.9, 0.8);
  },
  pots(kit) {
    const n = kit.detail ? 9 : 5;
    for (let i = 0; i < n; i++) pot(kit, -1.7 + (i * 3.4) / (n - 1), 0.98, 0.72 + (i % 2) * 0.26, 0.85 + ((i * 7) % 4) * 0.12, [14, 11, 6, 7][i % 4]);
    kit.box('plank', [3.8, 0.06, 0.34], [0, 1.55, -1.1]); kit.box('plank', [3.8, 0.06, 0.34], [0, 0.75, -1.1]);
    for (let i = 0; i < (kit.detail ? 7 : 3); i++) { const x = -1.6 + i * (kit.detail ? 0.53 : 1.6); pot(kit, x, 1.58, -1.1, 0.85, [11, 14, 7][i % 3]); pot(kit, x + 0.1, 0.78, -1.1, 1.05, [14, 6, 11][i % 3]); }
    for (const [x, s] of [[-1.7, 1.9], [1.75, 1.6]]) pot(kit, x * 1.4, 0, 1.3, s, 14);
  },
  flowers(kit) {
    const bunch = (x, y, z, colour, size = 1) => {
      kit.push('barrel', new THREE.CylinderGeometry(0.19 * size, 0.14 * size, 0.28 * size, kit.detail ? 9 : 5), [x, y + 0.14 * size, z]); lump(kit, 'leaf', 0.24 * size, [x, y + 0.4 * size, z], 0.8);
      for (let i = 0; i < (kit.detail ? 9 : 4); i++) {
        const a = i * 2.4; const r = (0.06 + (i / 9) * 0.17) * size; const g = new THREE.OctahedronGeometry(0.06 * size, 0); const uv = g.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, (colour + 0.5) / 5, 0.5);
        kit.push('potion', g, [x + Math.cos(a) * r, y + (0.62 - r * 0.5) * size, z + Math.sin(a) * r]);
      }
    };
    for (let i = 0; i < 6; i++) bunch(-1.6 + i * 0.64, 0.98, 0.8 + (i % 2) * 0.12, [0, 3, 4, 1][i % 4]);
    for (const [x, c] of [[-1.9, 3], [-1.1, 0], [1.2, 4], [1.95, 0]]) bunch(x, 0, 1.75, c, 1.5);
  },
  leather(kit) {
    kit.beam([-1.9, 2.1, -0.5], [1.9, 2.1, -0.5], 0.06);
    for (const [x, s] of [[-1.4, 9], [-0.5, 7], [0.4, 14], [1.35, 9]]) sheet(kit, s, [[x - 0.36, 2.1, -0.47], [x + 0.36, 2.1, -0.47], [x - 0.24, 0.95, -0.42], [x + 0.2, 0.85, -0.44]], { cols: 4 });
    for (let i = 0; i < 5; i++) { const x = -1.6 + i * 0.8; dyed(kit, i % 2 ? 7 : 9, new THREE.BoxGeometry(0.42, 0.3, 0.2), [x, 1.13, 0.85], [-0.15, 0.1, 0]); if (kit.detail) { dyed(kit, 9, new THREE.BoxGeometry(0.44, 0.14, 0.23), [x, 1.23, 0.87], [-0.15, 0.1, 0]); kit.box('brass', [0.07, 0.05, 0.03], [x, 1.16, 0.99]); } }
    kit.crate(1.6, 0, -0.95, 0.6, 0.3);
  },
  food(kit) {
    trays(kit, 'leaf', 0.115, 0.85, [-1.55, -0.65]); trays(kit, 'rope', 0.12, 0.6, [0.3, 1.25]);
    kit.barrel(1.75, -0.7, 0.85); kit.crate(-1.6, 0, -0.75, 0.65, 0.2);
  },
  cloth(kit) {
    for (let i = 0; i < 7; i++) { // bolts of cloth lying on the counter
      const s = [5, 6, 13, 8, 7, 14, 4][i];
      const g = new THREE.CylinderGeometry(0.1, 0.1, 0.85, kit.detail ? 9 : 5).rotateX(Math.PI / 2); const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, ((s % SWATCHES) + 0.1 + uv.getX(k) * 0.8) / SWATCHES, (SWATCHES - 1 - Math.floor(s / SWATCHES) + 0.1 + uv.getY(k) * 0.8) / SWATCHES);
      kit.push('cloth', g, [-1.75 + i * 0.55, 1.12, 0.75]);
    }
    kit.beam([-1.9, 2.1, -0.9], [1.9, 2.1, -0.9], 0.06);
    for (const [x, s] of [[-1.3, 9], [-0.3, 5], [0.8, 14]]) sheet(kit, s, [[x - 0.4, 2.1, -0.88], [x + 0.4, 2.1, -0.88], [x - 0.42, 0.7, -0.82], [x + 0.42, 0.75, -0.84]], { cols: 4 });
  },
  potions(kit) {
    const n = kit.detail ? 14 : 0;
    for (let i = 0; i < n; i++) kit.bottle(-1.8 + i * 0.27, 1.0 + (i % 2) * 0.12, 0.62 + (i % 2) * 0.28, 1.05, i % 5);
    if (!n) kit.box('potion', [3.4, 0.2, 0.3], [0, 1.1, 0.75]);
    kit.box('plank', [3.9, 0.12, 0.3], [0, 1.03, 0.5]);
    kit.crate(1.5, 0, -0.7, 0.7, 0.1); kit.crate(1.45, 0.7, -0.72, 0.5, 0.5);
  },
  arms(kit) {
    for (let i = 0; i < 6; i++) kit.within(move(-1.6 + i * 0.6, 1.02, 0.75, 0.1), () => { kit.box('steel', [0.07, 0.02, 0.8], [0, 0, 0.05]); kit.box('iron', [0.24, 0.05, 0.05], [0, 0, -0.36]); kit.box('timber', [0.045, 0.045, 0.2], [0, 0, -0.48]); });
    kit.within(move(0, 0, -0.85), () => weaponRack(kit, 'swords', 2.6));
    kit.barrel(-1.8, -0.6, 0.8);
  },
};

// Counter towards +z, open at the back, under a ridge tent of two dyes.
function stall(kit, goods, dye) {
  const { w, d, eave, ridge } = STALL;
  for (const x of [-1, 1]) for (const z of [-1, 1]) kit.box('timber', [0.12, eave, 0.12], [x * (w / 2 - 0.1), eave / 2, z * (d / 2 - 0.1)]);
  for (const z of [-1, 1]) kit.box('timber', [w, 0.1, 0.1], [0, eave, z * (d / 2 - 0.1)]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) kit.beam([x * (w / 2 - 0.1), eave, z * (d / 2 - 0.1)], [x * (w / 2 - 0.1), ridge, 0], 0.09);
  kit.box('timber', [w, 0.1, 0.1], [0, ridge - 0.03, 0]);
  const e = w / 2 + 0.18; const o = d / 2 + 0.35; const low = eave - 0.12;
  for (const z of [-1, 1]) {
    sheet(kit, dye, [[-e, ridge + 0.06, 0], [e, ridge + 0.06, 0], [-e, low, z * o], [e, low, z * o]], { sag: 0.12, rows: 4 });
    // hanging edge, cut in points
    if (kit.detail) for (let i = 0; i < 8; i++) { const x0 = -e + (i * e) / 4; const x1 = x0 + e / 4; sheet(kit, i % 2 ? dye : 0, [[x0, low, z * o], [x1, low, z * o], [x0 + 0.1, low - 0.3, z * o], [x1 - 0.1, low - 0.3, z * o]], { cols: 1, rows: 1 }); }
    else sheet(kit, dye, [[-e, low, z * o], [e, low, z * o], [-e, low - 0.24, z * o], [e, low - 0.24, z * o]]);
  }
  kit.box('plank', [w - 0.3, 0.08, 0.95], [0, 0.94, 0.8]);
  for (let i = 0; i < 6; i++) kit.box('plank', [(w - 0.34) / 6 - 0.02, 0.86, 0.06], [-(w - 0.34) / 2 + ((i + 0.5) * (w - 0.34)) / 6, 0.45, 1.22]);
  GOODS[goods](kit);
  kit.lantern(w / 2 - 0.35, 1.95, d / 2 - 0.1);
}

// A table with two benches, for those who bought something to eat.
function table(kit) {
  kit.box('plank', [2.2, 0.09, 0.85], [0, 0.78, 0]); for (const s of [-1, 1]) { kit.box('timber', [0.12, 0.74, 0.7], [s * 0.85, 0.37, 0]); kit.within(move(0, 0, s * 0.85), () => bench(kit)); }
  if (!kit.detail) return;
  for (const [x, z] of [[-0.6, 0.15], [0.5, -0.2]]) { kit.push('barrel', new THREE.CylinderGeometry(0.07, 0.06, 0.16, 8), [x, 0.9, z]); kit.push('rope', new THREE.IcosahedronGeometry(0.11, 1).scale(1.4, 0.6, 1), [x + 0.35, 0.88, z]); }
}

function well(kit) {
  drum(kit, 1.25, 1.32, 0.9, [0, 0.45, 0], { segments: 18, open: true });
  drum(kit, 0.92, 0.92, 0.9, [0, 0.45, 0], { segments: 14, open: true });
  kit.push('stone', new THREE.RingGeometry(0.9, 1.36, kit.detail ? 18 : 9).rotateX(-Math.PI / 2), [0, 0.91, 0]);
  kit.push('glass', new THREE.CircleGeometry(0.93, 14).rotateX(-Math.PI / 2), [0, 0.35, 0]);
  drum(kit, 1.75, 1.8, 0.14, [0, 0.07, 0], { segments: 18 });
  for (const s of [-1, 1]) { kit.box('timber', [0.17, 2.6, 0.17], [s * 1.12, 1.35, 0]); kit.beam([s * 1.12, 1.95, 0], [s * 0.6, 2.55, 0], 0.1); }
  kit.within(move(0, 0, 0), () => kit.gableRoof({ w: 2.3, d: 1.5, eaveY: 2.55, rise: 0.75, overhang: 0.32, plain: true }));
  kit.push('timber', new THREE.CylinderGeometry(0.1, 0.1, 2.3, 8).rotateZ(Math.PI / 2), [0, 1.85, 0]);
  kit.beam([1.25, 1.85, 0], [1.25, 1.55, 0.2], 0.05, 0.05, 'iron');
  kit.box('rope', [0.035, 0.62, 0.035], [0.1, 1.5, 0]);
  kit.push('barrel', new THREE.CylinderGeometry(0.17, 0.13, 0.3, 9), [0.1, 1.08, 0]);
}

// Commissions for the players who come through the gate.
function noticeBoard(kit) {
  for (const s of [-1, 1]) kit.box('timber', [0.16, 2.7, 0.16], [s * 1.45, 1.35, 0]);
  kit.box('plank', [2.8, 1.35, 0.08], [0, 1.65, 0]);
  for (const y of [0.95, 2.36]) kit.box('timber', [2.9, 0.11, 0.15], [0, y, 0]);
  kit.slates([-1.75, 2.98, 0], [1.75, 2.98, 0], [-1.75, 2.66, 0.42], [1.75, 2.66, 0.42], 0.25);
  kit.slates([-1.75, 2.98, 0], [1.75, 2.98, 0], [-1.75, 2.66, -0.42], [1.75, 2.66, -0.42], 0.25);
  const n = kit.detail ? 9 : 4;
  for (let i = 0; i < n; i++) {
    const x = -1.1 + (i % 5) * 0.55 + kit.rng() * 0.08; const y = i < 5 ? 2.0 : 1.38; const h = 0.42 + kit.rng() * 0.12; const t = (kit.rng() - 0.5) * 0.06;
    sheet(kit, [0, 1, 3, 12][i % 4], [[x - 0.17, y + h / 2 + t, 0.055], [x + 0.17, y + h / 2 - t, 0.055], [x - 0.17, y - h / 2 + t, 0.075], [x + 0.17, y - h / 2 - t, 0.075]], { cols: 1, rows: 1 });
    if (kit.detail) kit.box('iron', [0.03, 0.03, 0.03], [x, y + h / 2 - 0.05, 0.07]);
  }
}

function lampPost(kit) {
  drum(kit, 0.2, 0.28, 0.4, [0, 0.2, 0], { segments: 8 });
  kit.box('iron', [0.09, 3, 0.09], [0, 1.8, 0]); kit.beam([0, 3.2, 0], [0.55, 3.2, 0], 0.06, 0.06, 'iron');
  kit.lantern(0.5, 2.68, 0);
}

function bench(kit) {
  kit.box('plank', [1.9, 0.08, 0.42], [0, 0.46, 0]);
  for (const s of [-1, 1]) kit.box('stone', [0.24, 0.42, 0.38], [s * 0.7, 0.21, 0]);
}

// [x, z, turn, goods, dye]; they face the teleport gate in the north
const STALLS = [[-9.4, -2.6, 0.1, 'potions', 5], [-16.6, -1.4, 0.24, 'cloth', 8], [9.4, -2.6, -0.1, 'food', 6], [16.6, -1.4, -0.24, 'arms', 7]];

// The lanes beside the teleport gate, in world metres: [x, z, yaw, goods, dye]; a stall faces (sin yaw, cos yaw), so 0 = south.
// Clear of them: the avenue to the south gate, the paved circle of the teleport gate and the street to the south-east tower.
const [N, E, W] = [Math.PI, Math.PI / 2, -Math.PI / 2];
const QUARTERS = {
  east: { centre: [24, 55], stalls: [
    [13.6, 50.2, N + 0.04, 'bread', 7], [19.7, 49.9, N - 0.05, 'flowers', 8], [25.8, 50.3, N + 0.03, 'pots', 14], [31.9, 50, N - 0.03, 'food', 5],
    [13.4, 54, 0.03, 'leather', 5], [19.5, 53.7, -0.04, 'fish', 13], [25.6, 54.1, 0.04, 'potions', 6], [31.7, 53.8, -0.05, 'cloth', 7],
    [16.4, 42.6, W + 0.05, 'pots', 6], [27.4, 41.8, W - 0.12, 'bread', 5],
    [25, 65.6, N - 0.42, 'leather', 8], [32, 69.6, N - 0.7, 'fish', 5], [38.8, 58.2, W - 0.06, 'flowers', 14], [9.9, 72.1, W, 'potions', 7]] },
  west: { centre: [-18, 57], stalls: [
    [-13.6, 50.2, N - 0.04, 'fish', 5], [-19.6, 49.9, N + 0.05, 'pots', 7], [-13.4, 54, -0.03, 'flowers', 14], [-19.4, 53.7, 0.05, 'bread', 6],
    [-16.4, 42.6, E - 0.05, 'leather', 8], [-24.6, 66.4, N + 0.42, 'food', 6], [-31.4, 70.6, N + 0.7, 'cloth', 5], [-9.9, 72.1, E, 'flowers', 13]] },
};

/** The lanes on both sides of the teleport gate: [name, draw(kit) in world space, centre [x, z]]. */
export const marketQuarters = () => Object.entries(QUARTERS).map(([side, { centre, stalls }]) => [`town-market-${side}`, (kit) => {
  for (const [x, z, yaw, goods, dye] of stalls) kit.within(move(x, 0, z, yaw), () => stall(kit, goods, dye));
  const s = side === 'east' ? 1 : -1;
  kit.within(move(s * 9.8, 0, 52, s > 0 ? 0 : N), () => lampPost(kit)); kit.within(move(s * 22.7, 0, 47, s > 0 ? N : 0), () => lampPost(kit));
  if (s < 0) { kit.within(move(-20.6, 0, 45.8, 0.2), () => table(kit)); kit.barrel(-22.6, 52, 1); kit.crate(-22.4, 0, 54.4, 0.7, 0.3); return; }
  for (const [x, z, turn] of [[33, 44.4, 0.3], [36.8, 47.2, -0.5]]) kit.within(move(x, 0, z, turn), () => table(kit));
  brazier(kit, 36.6, 0, 43.6);
  kit.within(move(37.6, 0, 52.6, 0.7), () => cart(kit)); kit.barrel(29.1, 65.8, 1); kit.barrel(29.9, 66.4, 0.9); kit.crate(34.9, 0, 52.1, 0.7, 0.2); kit.crate(28.8, 0, 52, 0.6, 0.5);
}, centre]);

/** Sellers behind the counters and a few buyers, in world space. `center`: town.market.center of the contract. */
export function marketPeople([cx, cz]) {
  const at = (kind, x, z, yaw) => ({ kind, zone: 'market', x: cx + x, y: 0, z: cz + z, yaw });
  return [
    ...STALLS.map(([x, z, turn], i) => at(['merchant', 'townswoman'][i % 2], x + 0.3, z + 0.1, Math.PI + turn)),
    ...Object.values(QUARTERS).flatMap(({ stalls }) => stalls.map(([x, z, yaw], i) => ({ kind: ['townswoman', 'merchant', 'merchant', 'townswoman', 'smith'][i % 5], zone: 'market', x, y: 0, z, yaw }))),
    ...[['traveller', 14.2, 47.6, 0.1], ['townswoman', 20.6, 47.2, -0.2], ['ranger', 25.1, 56.8, N], ['townswoman', 18.9, 56.5, N + 0.2], ['traveller', 31, 47.4, 0.2], ['townswoman', 36, 58.6, E], ['merchant', 29.6, 57.9, 2.3],
      ['ranger', -14.4, 47.5, 0], ['townswoman', -18.7, 56.6, N], ['traveller', -13.7, 43.4, W], ['townswoman', -24.2, 63.4, 0.4]].map(([kind, x, z, yaw]) => ({ kind, zone: 'market', x, y: 0, z, yaw })),
    at('townswoman', 8.6, -5.1, 0.1), at('ranger', 7.0, 1.6, 0.25), at('townswoman', -13.6, 1.9, 0.7),
  ];
}

/** The first row, before the south gate, for batchBuildings(). */
export function drawMarket(kit) {
  for (const [x, z, turn, goods, dye] of STALLS) kit.within(move(x, 0, z, Math.PI + turn), () => stall(kit, goods, dye));
  kit.within(move(-12.4, 0, 3.9, 0.3), () => well(kit));
  kit.within(move(7.4, 0, 3.4, Math.PI + 0.35), () => noticeBoard(kit));
  kit.within(move(15.2, 0, 4.2, -1.1), () => cart(kit));
  for (const s of [-1, 1]) kit.within(move(s * 5.9, 0, -4.4, s > 0 ? Math.PI : 0), () => lampPost(kit));
  kit.within(move(-7.6, 0, 4.4, Math.PI / 2 + 0.2), () => bench(kit)); kit.within(move(11.2, 0, 4.6, 0.1), () => bench(kit));
  kit.barrel(18.6, 3.2, 1); kit.barrel(19.4, 3.9, 0.9); kit.crate(17.8, 0, 4.4, 0.7, 0.4); kit.crate(-19.4, 0, 2.2, 0.8, 0.2); kit.crate(-18.5, 0, 2.7, 0.6, -0.4);
}
