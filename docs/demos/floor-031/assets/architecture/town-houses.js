/**
 * The ordinary houses of Greystone, built with the same kit and materials as the inn, smithy and store.
 * Look: floors/floor-031/assets/greystone-village-arena.jpeg (stone below, dark timber and plaster above,
 * slate roofs with dormers, a few awnings).
 *
 * Six designs, each in a narrow and a wide (mirrored) version. Plots come from blockout.json town.houses:
 * a house is stretched a little to fit its plot and gets its own wall, roof, timber and paint tint.
 * Local frame: metres, +Y up, ground at y = 0, front = +Z. Doors are 1.3 x 2.3 m (ART_DIRECTION_BIBLE.md).
 *
 * Walls are written as one letter per bay, left to right as seen from outside:
 *   w lit window   v dark window   D door   S wide lit shop window   / \ brace   X crossed braces   - plain
 */
import * as THREE from 'three';
import { createBuilder, mulberry32 } from './building-kit.js';

const SIDES = ['front', 'right', 'back', 'left'];
const TURN = new THREE.Matrix4().makeRotationY(-Math.PI / 2); // block space +X becomes the house front
const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

const mirrorBays = (bays) => [...bays].reverse().map((c) => ({ '/': '\\', '\\': '/' })[c] ?? c).join('');
const mirrorWalls = (walls) => Object.fromEntries(Object.entries({ ...walls, left: walls.right, right: walls.left })
  .filter(([, bays]) => bays).map(([side, bays]) => [side, mirrorBays(bays)]));

// ---------- wall pieces ----------

function eachBay(length, bays, draw) {
  const size = length / bays.length;
  [...bays].forEach((kind, i) => draw(kind, -length / 2 + (i + 0.5) * size, size));
}

function shutters(kit, wall, x, y, w, h) {
  for (const s of [-1, 1]) {
    const cx = x + s * (w * 0.75 + 0.14);
    wall.box('plank', [w * 0.46, h + 0.1, 0.05], cx, y, 0.12);
    if (kit.detail) for (const e of [-1, 1]) wall.box('plank', [w * 0.42, 0.09, 0.04], cx, y + e * h * 0.32, 0.16);
  }
}

function flowerBox(kit, wall, x, y, w) {
  wall.box('plank', [w, 0.22, 0.26], x, y, 0.26);
  if (!kit.detail) { wall.box('leaf', [w * 0.94, 0.2, 0.26], x, y + 0.17, 0.3); return; }
  for (let i = 0; i < 9; i++) {
    const size = 0.17 + kit.rng() * 0.12;
    wall.box('leaf', [size, size, size], x + ((i + 0.5) / 9 - 0.5) * w, y + 0.14 + kit.rng() * 0.08 - (i % 3 === 0 ? 0.16 : 0), 0.3 + kit.rng() * 0.1, kit.rng() * 3);
  }
}

// Plank door under a stone or timber lintel, with iron straps and a step.
function houseDoor(kit, wall, x, w = 1.3, h = 2.3) {
  wall.door(x);
  for (const s of [-1, 1]) wall.box('timber', [0.17, h, 0.24], x + s * (w / 2 + 0.085), h / 2, 0.09);
  wall.box('timber', [w + 0.5, 0.24, 0.28], x, h + 0.12, 0.1);
  wall.box('stone', [w + 0.6, 0.16, 0.6], x, 0.08, 0.3);
  if (!kit.detail) { wall.box('plank', [w, h, 0.08], x, h / 2, 0.03); return; }
  for (let i = 0; i < 5; i++) wall.box('plank', [w / 5 - 0.014, h, 0.08], x + ((i + 0.5) / 5 - 0.5) * w, h / 2, 0.03);
  for (const y of [0.5, 1.85]) wall.box('iron', [w * 0.82, 0.07, 0.02], x - w * 0.06, y, 0.085);
  wall.box('iron', [0.05, 0.2, 0.06], x + w * 0.38, 1.1, 0.11);
}

// Lantern on an iron bracket beside a door.
function doorLantern(kit, wallZ, x, y = 2.35) {
  kit.beam([x, y + 0.52, wallZ], [x, y + 0.52, wallZ + 0.55], 0.04, 0.04, 'iron');
  kit.lantern(x, y, wallZ + 0.5);
}

function groundWall(kit, wall, length, height, bays, options) {
  eachBay(length, bays, (kind, x, size) => {
    if (kind === 'D') houseDoor(kit, wall, x);
    if (kind === 'w' || kind === 'v') {
      const w = Math.min(0.95, size - 0.5);
      wall.box('stone', [w + 0.55, 0.2, 0.2], x, 2.43, 0.05);
      wall.box('stone', [w + 0.5, 0.13, 0.3], x, 0.97, 0.1);
      kit.casement(wall, x, 1.7, w, 1.15, 2, 3, kind === 'w' ? 'glow' : 'glass');
      if (options.shutters && size > 1.75) shutters(kit, wall, x, 1.7, w, 1.15);
    }
    if (kind === 'S') {
      kit.casement(wall, x, 1.68, size - 0.45, 1.35, 4, 3);
      wall.box('plank', [size - 0.1, 0.78, 0.08], x, 0.45, 0.04);
    }
  });
  if (options.posts) for (let i = 0; i <= bays.length; i++) {
    wall.box('timber', [0.22, height, 0.14], Math.max(-length / 2 + 0.11, Math.min(length / 2 - 0.11, -length / 2 + (i * length) / bays.length)), height / 2, 0.06);
  }
}

function timberWall(kit, wall, length, y0, y1, bays, options) {
  const low = y1 - y0 < 1.6;                    // knee wall under a big roof
  const rail = low ? y0 : y0 + (y1 - y0) * 0.33;
  const n = bays.length;
  for (let i = 0; i <= n; i++) wall.box('timber', [0.2, y1 - y0, 0.13], Math.max(-length / 2 + 0.1, Math.min(length / 2 - 0.1, -length / 2 + (i * length) / n)), (y0 + y1) / 2, 0.07);
  wall.box('timber', [length + 0.2, 0.24, 0.17], 0, y1 - 0.12, 0.09);
  wall.box('timber', [length + 0.24, 0.26, 0.2], 0, y0 + 0.13, 0.09);
  if (!low) wall.box('timber', [length, 0.13, 0.12], 0, rail, 0.062);
  eachBay(length, bays, (kind, x, size) => {
    const e = size / 2 - 0.12; const a = y0 + 0.28; const b = y1 - 0.26;
    if (kind === '/' || kind === 'X') wall.brace(x - e, a, x + e, b, 0.068);
    if (kind === '\\' || kind === 'X') wall.brace(x + e, a, x - e, b, 0.074);
    if (kind === 'w' || kind === 'v') {
      const w = Math.min(0.92, size - 0.55); const y = rail + 0.83; const h = 1.12;
      kit.casement(wall, x, y, w, h, 2, 3, kind === 'w' ? 'glow' : 'glass');
      if (options.shutters && size > 1.5) shutters(kit, wall, x, y, w, h);
      if (options.flowers === wall.side) flowerBox(kit, wall, x, y - h / 2 - 0.24, w + 0.35);
    }
  });
}

function gableWall(kit, wall, d, eaveY, rise, attic) {
  const halfAt = (y) => (d / 2) * (1 - (y - eaveY) / rise);
  const collar = eaveY + rise * 0.36;
  wall.box('timber', [halfAt(collar) * 2 - 0.1, 0.18, 0.14], 0, collar, 0.08);
  wall.box('timber', [0.18, rise * 0.5, 0.13], 0, eaveY + rise * 0.7, 0.066);
  for (const s of [-1, 1]) {
    wall.box('timber', [0.17, rise * 0.36, 0.13], s * d * 0.17, eaveY + rise * 0.18, 0.066);
    wall.brace(s * d * 0.4, eaveY + 0.06, s * d * 0.19, collar - 0.08, 0.072);
  }
  if (attic) kit.casement(wall, 0, collar + 0.66, 0.68, 0.92, 2, 3, attic === 'w' ? 'glow' : 'glass');
  else for (const s of [-1, 1]) wall.brace(s * halfAt(collar) * 0.72, collar + 0.05, 0, collar + rise * 0.33, 0.076);
}

// ---------- a whole volume: ground storey, upper storey, gables and roof (ridge along x) ----------

function block(kit, { w, d, ground, upper, gh = 3.05, eave = 5.75, rise = 3.5, jetty = [0, 0], stoneUpper = false, attic = {}, overhang = 0.42, ...options }) {
  kit.box('stone', [w + 0.2, 0.32, d + 0.2], [0, 0.16, 0]);
  kit.box('stone', [w, gh, d], [0, gh / 2, 0]);
  for (const side of SIDES) {
    const length = side === 'front' || side === 'back' ? w : d;
    if (ground[side]) kit.onWall({ w, d }, side, (wall) => groundWall(kit, wall, length, gh, ground[side], options));
  }
  const W = w + 0.04 + jetty[0]; const D = d + 0.04 + jetty[1];
  kit.within(at(jetty[0] / 2, 0, jetty[1] / 2), () => {
    kit.box(stoneUpper ? 'stone' : 'plaster', [W, eave - gh, D], [0, (gh + eave) / 2, 0]);
    for (const s of [-1, 1]) kit.gable((s * W) / 2, eave, 0, D, rise, s, stoneUpper ? 'stone' : 'plaster');
    // joist ends carrying the overhanging storey
    if (kit.detail && jetty[1]) for (let x = -w / 2 + 0.25; x <= w / 2 - 0.2; x += 0.83) kit.box('timber', [0.17, 0.2, jetty[1] + 0.2], [x, gh - 0.11, D / 2 - jetty[1] / 2 - 0.02]);
    if (kit.detail && jetty[0]) for (let z = -d / 2 + 0.25; z <= d / 2 - 0.2; z += 0.83) kit.box('timber', [jetty[0] + 0.2, 0.2, 0.17], [W / 2 - jetty[0] / 2 - 0.02, gh - 0.11, z]);
    for (const side of SIDES) kit.onWall({ w: W, d: D }, side, (wall) => {
      const alongX = side === 'front' || side === 'back';
      wall.side = side;
      if (!stoneUpper) {
        timberWall(kit, wall, alongX ? W : D, gh, eave, upper[side] ?? '/--\\', options);
        if (!alongX) gableWall(kit, wall, D, eave, rise, attic[side]);
        return;
      }
      wall.box('stone', [(alongX ? W : D) + 0.16, 0.2, 0.16], 0, gh + 0.02, 0.04);
      eachBay(alongX ? W : D, upper[side] ?? '--', (kind, x) => {
        if (kind !== 'w' && kind !== 'v') return;
        wall.box('stone', [1.3, 0.2, 0.2], x, gh + 2.13, 0.05);
        wall.box('stone', [1.25, 0.13, 0.28], x, gh + 0.75, 0.1);
        kit.casement(wall, x, gh + 1.43, 0.8, 1.1, 2, 3, kind === 'w' ? 'glow' : 'glass');
        if (options.shutters) shutters(kit, wall, x, gh + 1.43, 0.8, 1.1);
        if (options.flowers === side) flowerBox(kit, wall, x, gh + 0.7, 1.2);
      });
      if (!alongX && attic[side]) kit.casement(wall, 0, eave + rise * 0.36, 0.62, 0.9, 2, 3, attic[side] === 'w' ? 'glow' : 'glass');
    });
    kit.gableRoof({ w: W, d: D, eaveY: eave, rise, overhang });
  });
  return { W, D, eave, rise, z: jetty[1] / 2 };
}

// Dormer on the front slope of a block whose ridge runs along x.
function dormer(kit, { D, eave, rise, z }, x, kind = 'v', { w = 1.45, h = 1.35, back = 0.3 } = {}) {
  const front = D / 2 - back;
  const base = eave + rise * (1 - front / (D / 2));
  const length = (h + w * 0.45) * (D / 2 / rise) + 0.3;         // runs back until it is inside the roof
  kit.within(at(x, 0, z + front - length / 2).multiply(TURN), () => {
    kit.box('plaster', [length, h + 0.5, w], [0, base + h / 2 - 0.25, 0]);
    kit.gable(length / 2, base + h, 0, w, w * 0.45, 1);
    kit.onWall({ w: length, d: w }, 'right', (wall) => {
      for (const s of [-1, 1]) wall.box('timber', [0.14, h, 0.12], s * (w / 2 - 0.07), base + h / 2, 0.04);
      wall.box('timber', [w + 0.1, 0.15, 0.14], 0, base + h - 0.04, 0.05);
      kit.casement(wall, 0, base + h * 0.5, w - 0.72, h - 0.5, 2, 2, kind === 'w' ? 'glow' : 'glass');
    });
    kit.gableRoof({ w: length, d: w, eaveY: base + h, rise: w * 0.45, overhang: 0.2, plain: true });
  });
}

// Chimney through the roof (`from` = where it starts). Returns the mouth, for smoke.
function chimney(kit, x, z, from, top, size = 0.8) {
  kit.box('stone', [size, top - from, size], [x, (top + from) / 2, z]);
  kit.box('stone', [size + 0.2, 0.17, size + 0.2], [x, top - 0.05, z]);
  kit.box('stone', [size + 0.1, 0.12, size + 0.1], [x, top - 0.55, z]);
  for (const s of [-1, 1]) kit.cylinder('barrel', 0.11, 0.14, 0.36, [x + s * size * 0.22, top + 0.2, z], kit.detail ? 9 : 5);
  return [x, top + 0.4, z];
}

export function awning(kit, x, z, w, topY, depth = 1.5, drop = 0.62) {
  const cols = kit.detail ? 12 : 4; const rows = kit.detail ? 4 : 1;
  const g = new THREE.PlaneGeometry(1, 1, cols, rows + 1);
  const p = g.attributes.position; const uv = g.attributes.uv;
  for (let r = 0; r <= rows + 1; r++) for (let c = 0; c <= cols; c++) {
    const u = c / cols; const t = Math.min(r / rows, 1);
    const valance = r > rows ? 0.2 + (c % 2) * 0.06 : 0;
    const y = topY - drop * t - Math.sin(t * Math.PI) * 0.07 - valance;
    p.setXYZ(r * (cols + 1) + c, x + (u - 0.5) * w, y, z + 0.06 + (depth - 0.06) * t);
    uv.setXY(r * (cols + 1) + c, (u * w) / 2, (t * depth + valance) / 2);
  }
  g.computeVertexNormals();
  kit.push('canvas', g);
  for (const s of [-1, 1]) {
    const px = x + s * (w / 2 - 0.12);
    kit.beam([px, topY - 0.12, z], [px, topY - drop - 0.06, z + depth - 0.08], 0.07, 0.07);
    kit.beam([px, topY - drop - 0.75, z], [px, topY - drop * 0.8 - 0.1, z + depth * 0.75], 0.07, 0.07);
  }
  kit.beam([x - w / 2, topY - drop - 0.07, z + depth - 0.08], [x + w / 2, topY - drop - 0.07, z + depth - 0.08], 0.08, 0.08);
}

function firewood(kit, x, z, length = 1.5) {
  if (!kit.detail) { kit.box('timber', [length, 0.75, 0.42], [x, 0.38, z]); return; }
  for (let row = 0; row < 5; row++) for (let i = 0; i < Math.floor(length / 0.17) - (row % 2); i++) {
    kit.push('barrel', new THREE.CylinderGeometry(0.075, 0.08, 0.42, 6), [x - length / 2 + 0.09 + i * 0.17 + (row % 2) * 0.085, 0.08 + row * 0.145, z], [Math.PI / 2, 0, 0]);
  }
}

// ---------- the six designs. `m` = 1 or -1 mirrors left and right; mirrored geometry is built, never scaled ----------

const wallsFor = (m, walls) => (m > 0 ? walls : mirrorWalls(walls));

const DESIGNS = {
  // Overhanging upper floor along the street, flower boxes, one dormer.
  townhouse(kit, w, d, m) {
    const wide = w > 8.5;
    const roof = block(kit, {
      w, d, jetty: [0, 0.38], rise: 3.5, flowers: 'front', attic: { right: 'v', left: 'v' },
      ground: wallsFor(m, { front: wide ? 'wD-wv' : 'wD-w', right: '-v-', back: 'v-w', left: '--' }),
      upper: wallsFor(m, { front: wide ? '/wvwv\\' : '/wvw\\', right: '/v-\\', back: '/v-v\\', left: '/-w\\' }),
    });
    dormer(kit, roof, m * w * 0.02, 'v', { back: 0.85 });
    doorLantern(kit, d / 2, m * w * (wide ? -0.03 : 0.02), 2.1);
    kit.barrel(-m * (w / 2 - 0.5), d / 2 + 0.6);
    return chimney(kit, m * w * 0.3, -0.75, 7.2, 10.3);
  },

  // Tall gable to the street with crossed braces and an attic window.
  gablefront(kit, w, d, m) {
    const wide = w > 8.5;
    const side = wallsFor(m, { front: '-v-', back: 'v--' });
    const upperSide = wallsFor(m, { front: '/v-\\', back: '/-v\\' });
    kit.within(TURN, () => block(kit, {
      w: d, d: w, jetty: [0.38, 0], eave: 5.7, rise: w * 0.5, attic: { right: 'w', left: 'v' },
      ground: { right: m > 0 ? 'w-Dv' : 'vD-w', left: '-v-', front: side.front, back: side.back },
      upper: { right: wide ? 'XwvvwX' : 'XwvwX', left: '/v-v\\', front: upperSide.front, back: upperSide.back },
    }));
    doorLantern(kit, d / 2, m * w * -0.01, 2.1);
    kit.crate(m * (w / 2 - 0.6), 0, d / 2 + 0.55, 0.62, 0.15);
    kit.crate(m * (w / 2 - 0.55), 0.62, d / 2 + 0.52, 0.44, -0.2);
    return chimney(kit, m * w * 0.24, -d * 0.2, 6.5, 6.0 + w * 0.5 + 0.7);
  },

  // Shop below, home above: wide lit window, canvas awning, goods at the door.
  workshop(kit, w, d, m) {
    const roof = block(kit, {
      w, d, posts: true, gh: 3.15, eave: 5.85, rise: 3.3, attic: { left: 'v' },
      ground: wallsFor(m, { front: 'SSD-', right: '--v', back: 'v-v', left: '-v-' }),
      upper: wallsFor(m, { front: w > 8.5 ? 'wXvwXv' : 'wXvXw', right: '/-v\\', back: '/v-v\\', left: '/v-\\' }),
    });
    dormer(kit, roof, -m * w * 0.24, 'w', { back: 0.75, w: 1.35 });
    dormer(kit, roof, m * w * 0.24, 'v', { back: 0.75, w: 1.35 });
    awning(kit, -m * w * 0.25, d / 2, w * 0.5, 3.02);
    kit.box('plank', [w * 0.4, 0.08, 0.6], [-m * w * 0.25, 0.86, d / 2 + 0.5]);
    for (const s of [-1, 1]) kit.box('timber', [0.1, 0.84, 0.5], [-m * w * 0.25 + s * w * 0.18, 0.42, d / 2 + 0.5]);
    kit.crate(-m * w * 0.33, 0.9, d / 2 + 0.5, 0.36, 0.1); kit.crate(-m * w * 0.2, 0.9, d / 2 + 0.5, 0.32, -0.15);
    kit.barrel(m * (w / 2 - 0.45), d / 2 + 0.5); kit.barrel(m * (w / 2 - 0.95), d / 2 + 0.95, 0.85);
    doorLantern(kit, d / 2, m * w * 0.28, 2.2);
    return chimney(kit, m * w * 0.36, -0.9, 7, 10.1);
  },

  // All masonry, painted shutters, chimney stack up the gable end.
  stonehouse(kit, w, d, m) {
    const roof = block(kit, {
      w, d, stoneUpper: true, shutters: true, gh: 3.0, eave: 5.6, rise: 3.2, attic: { left: 'v', right: 'v' }, overhang: 0.36,
      ground: wallsFor(m, { front: w > 8.5 ? 'wDwv' : 'wDv', right: '-', back: '-v-', left: '-w' }),
      upper: wallsFor(m, { front: w > 8.5 ? 'vwvw' : 'vwv', right: 'v-', back: 'v-v', left: '-v-' }),
    });
    if (kit.detail) for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 9; i++) { // dressed corner stones
      const long = i % 2 ? 0.62 : 0.4;
      kit.box('stone', [long, 0.5, 1.02 - long], [sx * (w / 2 - long / 2 + 0.07), 0.55 + i * 0.59, sz * (d / 2 - (1.02 - long) / 2 + 0.07)]);
    }
    dormer(kit, roof, 0, 'v', { back: 0.8, w: 1.3 });
    firewood(kit, -m * (w / 2 - 1.05), d / 2 + 0.32, 1.4);
    return chimney(kit, m * (w / 2 + 0.02), -d * 0.16, 0, 9.9, 1.0);
  },

  // Low walls under a great roof, two dormers and a timber porch.
  cottage(kit, w, d, m) {
    const roof = block(kit, {
      w, d, gh: 2.95, eave: 3.95, rise: 4.3, overhang: 0.5, attic: { left: 'w', right: 'v' },
      ground: wallsFor(m, { front: 'wDwv', right: 'v-', back: 'v-v', left: '-v' }),
      upper: wallsFor(m, { front: '/--\\', right: '/-\\', back: '/--\\', left: '/-\\' }),
    });
    for (const [s, kind] of [[-m, 'w'], [m, 'v']]) dormer(kit, roof, s * w * 0.25, kind, { back: 1.15, w: 1.6, h: 1.4 });
    const px = -m * w * 0.125; const pw = 2.9; const pz = d / 2 + 1.35; // porch
    kit.slates([px - pw / 2 - 0.15, 3.35, d / 2 + 0.05], [px + pw / 2 + 0.15, 3.35, d / 2 + 0.05], [px - pw / 2 - 0.15, 2.72, pz + 0.25], [px + pw / 2 + 0.15, 2.72, pz + 0.25]);
    kit.box('timber', [pw + 0.2, 0.07, 1.68], [px, 2.96, d / 2 + 0.82], [Math.atan2(0.63, 1.55), 0, 0]);
    kit.beam([px - pw / 2, 2.62, pz], [px + pw / 2, 2.62, pz], 0.18, 0.18);
    kit.box('stone', [pw + 0.3, 0.14, 1.55], [px, 0.07, d / 2 + 0.78]);
    kit.post(px - pw / 2 + 0.1, pz, [[1, 0]], 2.72); kit.post(px + pw / 2 - 0.1, pz, [[-1, 0]], 2.72);
    kit.box('plank', [1.1, 0.07, 0.36], [m * w * 0.3, 0.46, d / 2 + 0.35]);
    for (const s of [-1, 1]) kit.box('timber', [0.08, 0.44, 0.32], [m * w * 0.3 + s * 0.45, 0.22, d / 2 + 0.35]);
    kit.lantern(px - 0.95, 2.15, pz - 0.1);
    return chimney(kit, m * w * 0.36, -0.7, 5.5, 9.3, 0.85);
  },

  // Long range with a gabled wing towards the street.
  wing(kit, w, d, m) {
    const wingW = w * 0.44; const deep = d - 1.3;
    kit.within(at(0, 0, -0.65), () => {
      const roof = block(kit, {
        w, d: deep, eave: 5.6, rise: 3.1, attic: { left: 'v', right: 'v' },
        ground: wallsFor(m, { front: '--Dw', right: '-v', back: 'v-w-', left: 'v-' }),
        upper: wallsFor(m, { front: '--vwX', right: '/v\\', back: '/v-v\\', left: '/-\\' }),
      });
      dormer(kit, roof, m * w * 0.26, 'v', { back: 0.75, w: 1.3 });
    });
    const front = d / 2; const length = front + 0.15;        // ends under the ridge of the long range
    kit.within(at(-m * (w / 2 - wingW / 2 - 0.02), 0, front - length / 2).multiply(TURN), () => block(kit, {
      w: length, d: wingW, eave: 5.75, rise: wingW * 0.66, jetty: [0.3, 0], attic: { right: 'w' }, flowers: 'right',
      ground: { right: 'wv', front: '', back: '' }, upper: { right: '/ww\\', left: '--', front: '/--', back: '--\\' },
    }));
    doorLantern(kit, d / 2 - 1.3, m * w * 0.01, 2.1);
    kit.barrel(m * (w / 2 - 0.5), d / 2 - 0.75);
    return chimney(kit, m * w * 0.12, -1.4, 7, 9.9);
  },
};

const SIZES = [[7.8, 7.1, 1], [9.5, 7.2, -1]];   // narrow, and wide + mirrored
const WIDE_FROM = 8.7;

// Muted, after the picture: warm grey plaster, blue-grey and brown-grey slate. Multiplied with the shared textures.
const TINTS = {
  plaster: ['#ffffff', '#f3e3c8', '#e6dccb', '#dfe3dd', '#edd6c4', '#d9d2c6'],
  slate: ['#ffffff', '#e2ecf6', '#f0dccb', '#d6ded6', '#c9d2de', '#e6cdbb'],
  timber: ['#ffffff', '#d8c8b8', '#ffeedd', '#bfb4aa', '#e8d2bc'],
  plank: ['#ffffff', '#9fb0b8', '#a8b59a', '#c99a86', '#d8c49a', '#8f9cae'],   // doors, shutters, boxes
  canvas: ['#ffffff', '#d9a08c', '#a9b79a', '#e0c896', '#9fb0c4'],
  stone: ['#ffffff', '#f2ece2', '#e4e8ea', '#f6eddc'],
};

// The shared plaster and wood were tuned for walls lit by shop lanterns; plain daylight needs them lighter.
const LIFT = { plaster: 1.35, plank: 2, stone: 1.15 };

/** Which design stands on each plot, never the same as either of the two before it. */
function assignDesigns(houses, taken) {
  const rng = mulberry32(31040);
  const names = Object.keys(DESIGNS);
  // Shops and tall fronts face the plaza, cottages and stone houses sit in the back lanes.
  const weights = [
    { townhouse: 3, gablefront: 3, workshop: 3, stonehouse: 1, cottage: 0, wing: 2 },
    { townhouse: 2, gablefront: 2, workshop: 1, stonehouse: 2, cottage: 1, wing: 2 },
    { townhouse: 1, gablefront: 2, workshop: 0, stonehouse: 2, cottage: 3, wing: 2 },
  ];
  const recent = [];
  return houses.map((house, index) => {
    if (taken.has(index)) return null;
    const pool = names.filter((name) => !recent.includes(name)).flatMap((name) => Array(weights[house.ring]?.[name] ?? 1).fill(name));
    const name = pool[Math.floor(rng() * pool.length)];
    recent.push(name);
    if (recent.length > 2) recent.shift();
    const wide = house.w >= WIDE_FROM ? 1 : 0;
    const tint = Object.fromEntries(Object.entries(TINTS).map(([key, colours]) => [key, new THREE.Color(colours[Math.floor(rng() * colours.length)]).multiplyScalar(LIFT[key] ?? 1)]));
    return { house, index, model: `${name}_${wide}`, tint, lift: 0.97 + rng() * 0.07, smokes: rng() < 0.4 };
  }).filter(Boolean);
}

/**
 * Models and placements for every plot not in `taken` (indices of town.houses with a hand-built landmark).
 * models: Map name -> { near, far } (each Map material name -> geometry); placements: [{ model, matrix, tint, centre }].
 */
export function createTownHouses(houses, taken) {
  const models = new Map();
  const mouths = new Map();
  const placements = [];
  const smoke = [];
  const doors = [];   // [position, outward direction, house index]
  for (const { house, index, model, tint, lift, smokes } of assignDesigns(houses, taken)) {
    const [name, size] = model.split('_');
    const [w, d, m] = SIZES[size];
    if (!models.has(model)) {
      const make = (detail) => {
        const kit = createBuilder(31040 + models.size, { detail });
        mouths.set(model, DESIGNS[name](kit, w, d, m));
        return kit.collect();
      };
      models.set(model, { near: make(true), far: make(false) });
    }
    const scale = new THREE.Vector3(THREE.MathUtils.clamp(house.w / w, 0.9, 1.1), lift, THREE.MathUtils.clamp(house.d / d, 0.88, 1.1));
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(house.x, house.y ?? 0, house.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), house.yaw), scale);
    placements.push({ index, model, matrix, tint, centre: new THREE.Vector3(house.x, (house.y ?? 0) + 3, house.z) });
    for (const [spot, out] of models.get(model).near.doors) doors.push([spot.clone().applyMatrix4(matrix), out.clone().transformDirection(matrix), index]);
    if (smokes) smoke.push(new THREE.Vector3(...mouths.get(model)).applyMatrix4(matrix));
  }
  return { models, placements, smoke, doors };
}
