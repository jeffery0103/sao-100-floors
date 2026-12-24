/**
 * Twin-Crest Citadel (雙徽要塞): a castle in three wards that climb the island in the lake. A bridge with a drawbridge leads to
 * the gate; houses and the two garrison buildings stand behind the wall; stairs climb to the middle and the upper ward; on top stand
 * the pool court and the keep of the sanctum with its two towers. Our own design in the spirit of island abbeys, not a copy of one.
 * Positions come from blockout.json citadel and cliff.ramp; the rock and the water are in citadel-island.js.
 * Units: metres, world space. Every function draws with a builder from building-kit.js.
 */
import * as THREE from 'three';
import { drawbridgeWorks } from './drawbridge.js';
import { archDoor, archPanel, bars, battlement, brazier, chain, drum, move, steps, torch, voussoirs } from './stonework.js';

const KEEP = { front: -198, half: 10, towers: 14.4, towerZ: -202.2, centre: -216, radius: 17, y: 31 };
const STAIR = { wide: 4, lower: { from: 7.8, to: 29.6 }, upper: { from: -5.2, to: -25.4 } };   // along the walls of the middle and the upper ward
const LANDING = 3.4;
const UP = new THREE.Vector3(0, 1, 0);

// ---------- parts ----------

/** Upright prism with `n` flat sides, one of them facing +z; the texture keeps its size. */
function prism(kit, n, top, bottom, h, [x, y, z], material = 'stone', { cap = true, tile = 2.6 } = {}) {
  const position = []; const uv = []; const turn = Math.PI / n;
  const at = (k, r, v) => { const a = (k / n) * Math.PI * 2 + turn; return [x + Math.sin(a) * r, y + v, z + Math.cos(a) * r]; };
  const wide = 2 * Math.sin(Math.PI / n);
  const add = (points, uvs) => { position.push(...points.flat()); uv.push(...uvs.flat()); };
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [at(k, bottom, 0), at(k + 1, bottom, 0), at(k + 1, top, h), at(k, top, h)]; const m = (wide * bottom) / tile; const t = (wide * top) / tile; const u = k * m; const v = Math.hypot(h, bottom - top) / tile;
    add([a, b, c], [[u, 0], [u + m, 0], [u + (m + t) / 2, v]]);
    if (top > 0.02) add([a, c, d], [[u, 0], [u + (m + t) / 2, v], [u + (m - t) / 2, v]]);
    if (cap && top > 0.4) add([d, c, [x, y + h, z]], [[d[0] / tile, d[2] / tile], [c[0] / tile, c[2] / tile], [x / tile, z / tile]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  kit.push(material, g);
}

function finial(kit, x, y, z, size = 1) {
  kit.cylinder('iron', 0.05 * size, 0.09 * size, 2.6 * size, [x, y + 1.1 * size, z], 5);
  kit.push('brass', new THREE.IcosahedronGeometry(0.3 * size, kit.detail ? 1 : 0), [x, y + 0.5 * size, z]);
}

/** Tall pointed window, lit from inside, foot at (x, y) on a wall facing +z at z = 0. */
function lancet(kit, x, y, w, h) {
  const spring = h - w * 0.95; const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, spring); shape.quadraticCurveTo(w / 2, h - w * 0.32, 0, h); shape.quadraticCurveTo(-w / 2, h - w * 0.32, -w / 2, spring);
  const g = new THREE.ShapeGeometry(shape, kit.detail ? 4 : 1); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h);
  kit.push('glow', g, [x, y, 0.05]);
  kit.box('stone', [w + 0.7, 0.24, 0.42], [x, y - 0.12, 0.1]);
  for (const s of [-1, 1]) {
    kit.box('stone', [0.24, spring, 0.3], [x + s * (w / 2 + 0.1), y + spring / 2, 0.08]);
    kit.beam([x + s * (w / 2 + 0.12), y + spring - 0.05, 0.09], [x + s * w * 0.31, y + h - w * 0.33, 0.09], 0.24, 0.3, 'stone');
    kit.beam([x + s * w * 0.33, y + h - w * 0.37, 0.09], [x, y + h + 0.1, 0.09], 0.24, 0.3, 'stone');
  }
  if (!kit.detail) return;
  kit.box('stone', [0.11, h - 0.15, 0.12], [x, y + h / 2 - 0.05, 0.1]);
  for (let v = 1.3; v < spring; v += 1.5) kit.box('iron', [w, 0.05, 0.06], [x, y + v, 0.08]);
}

function slit(kit, x, y, h = 1.4) { kit.box('soot', [0.17, h, 0.05], [x, y, 0.01]); if (kit.detail) kit.box('stone', [0.6, 0.16, 0.14], [x, y - h / 2 - 0.1, 0.03]); }

/** Buttress on a wall facing +z: two stages with sloping caps. */
function buttress(kit, x, y, h, deep = 1.3, wide = 1.1) {
  kit.box('stone', [wide, h * 0.62, deep], [x, y + h * 0.31, deep / 2]);
  kit.box('stone', [wide * 0.84, h * 0.38, deep * 0.6], [x, y + h * 0.8, deep * 0.3]);
  for (const [v, d, k] of [[0.62, deep, 1], [0.99, deep * 0.6, 0.84]]) {
    const shape = new THREE.Shape([[0, 0], [d + 0.06, 0], [d + 0.06, 0.12], [0, d * 0.95]].map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: wide * k + 0.12, bevelEnabled: false }); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.6, uv.getY(i) / 2.6);
    kit.push('stone', g.translate(0, 0, -(wide * k + 0.12) / 2).rotateY(-Math.PI / 2), [x, y + h * v - 0.02, 0]);
  }
}

/** Pointed stone needle on a little block. */
function pinnacle(kit, x, y, z, size = 1) {
  prism(kit, 4, 0.42 * size, 0.42 * size, 1.5 * size, [x, y, z]); prism(kit, 4, 0.02, 0.56 * size, 2.7 * size, [x, y + 1.5 * size, z], 'slate');
}

/** Round tower from y0 to y1 with a crown of battlements, or a cone roof on top of it. */
function roundTower(kit, x, z, r, y0, y1, { cone = false, out = [0, 1] } = {}) {
  drum(kit, r, r * 1.07, y1 - y0, [x, (y0 + y1) / 2, z], { segments: 18 });
  drum(kit, r + 0.5, r + 0.08, 0.9, [x, y1 - 0.1, z], { segments: 18 });
  if (kit.detail) drum(kit, r * 1.08 + 0.12, r * 1.08 + 0.2, 0.35, [x, y1 - (y1 - y0) * 0.42, z], { segments: 18, open: true });
  drum(kit, r + 0.5, r + 0.5, 0.6, [x, y1 + 0.6, z], { segments: 18 });
  const n = Math.round(((kit.detail ? 1 : 0.55) * Math.PI * 2 * r) / 1.9);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; kit.box('stone', [1, 0.95, 0.45], [x + Math.sin(a) * (r + 0.28), y1 + 1.35, z + Math.cos(a) * (r + 0.28)], [0, a, 0]); }
  if (cone) {
    drum(kit, r * 0.78, r * 0.78, 2.6, [x, y1 + 2.1, z], { segments: 14 });
    drum(kit, 0.04, r * 1.02, r * 2.3, [x, y1 + 3.4 + r * 1.15, z], { segments: 16, material: 'slate' });
    finial(kit, x, y1 + 3.3 + r * 2.3, z, 0.7);
  }
  const face = Math.atan2(...out);
  for (const [k, turn] of [[0.35, -0.5], [0.55, 0.45], [0.75, 0]]) kit.within(move(x, 0, z, face + turn).multiply(move(0, 0, r * 1.05)), () => slit(kit, 0, y0 + (y1 - y0) * k));
}

/** Frame of a wall from a to b ([x, z]): x runs along it, +z looks away from the citadel. `draw` gets the length. */
function along(kit, a, b, draw) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]]; const length = Math.hypot(dx, dz); const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let yaw = Math.atan2(-dz, dx); if (Math.sin(yaw) * mx + Math.cos(yaw) * (mz + 195) < 0) yaw += Math.PI;
  kit.within(move(mx, 0, mz, yaw), () => draw(length));
}

/** Wall between two points. y0..y1, crowned with battlements outside `gaps` ([[x0, x1], ...] along the wall). */
function rampart(kit, a, b, y0, y1, { thick = 2.2, each = 7.5, gaps = [], deep = 1.2, crown = true } = {}) {
  along(kit, a, b, (length) => {
    kit.box('stone', [length + 0.3, y1 - y0, thick], [0, (y0 + y1) / 2, 0.35 - thick / 2]);
    kit.box('stone', [length + 0.4, 1.7, thick + 0.5], [0, y0 + 0.85, 0.6 - thick / 2]);
    kit.box('stone', [length + 0.4, 0.3, 0.4], [0, y1 - 0.75, 0.42]);
    const n = Math.max(1, Math.round(length / each));
    for (let i = 0; i <= n; i++) { const x = -length / 2 + (length * i) / n; if (deep && i && i < n && !gaps.some(([g0, g1]) => x > g0 - 1 && x < g1 + 1)) kit.within(move(0, 0, 0.3), () => buttress(kit, x, y0, (y1 - y0) * 0.86, deep)); }
    if (kit.detail || y1 - y0 > 9) for (let i = 0; i < n; i++) kit.within(move(0, 0, 0.36), () => slit(kit, -length / 2 + (length * (i + 0.5)) / n, y0 + (y1 - y0) * 0.66));
    if (!crown) return;
    let from = -length / 2;
    for (const [g0, g1] of [...gaps, [length / 2, length / 2]]) { if (g0 - from > 0.6) kit.within(move((from + g0) / 2, 0, 0), () => battlement(kit, g0 - from, y1, 0.1)); from = g1; }
  });
}

/** Slabs on the ground, w x d, with a wide joint pattern. */
function paving(kit, x, y, z, w, d) {
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 4.2, (uv.getY(i) * d) / 4.2);
  kit.push('stone', g, [x, y, z]);
}

/** Buttressed hall, ridge along x, door in the middle of +z. */
function hall(kit, { w, d, h }, { tall = false, chimneys = 1 } = {}) {
  const rise = d * 0.62;
  kit.box('stone', [w, h + 0.6, d], [0, h / 2 - 0.3, 0]); kit.box('stone', [w + 0.5, 0.9, d + 0.5], [0, 0.2, 0]); kit.box('stone', [w + 0.3, 0.32, d + 0.36], [0, h - 0.18, 0]);
  kit.gableRoof({ w, d, eaveY: h, rise, overhang: 0.35, plain: true });
  for (const s of [-1, 1]) kit.gable((s * w) / 2, h, 0, d, rise, s, 'stone');
  const bays = Math.max(3, Math.round(w / 4.4) | 1); const bay = w / bays;
  for (const back of [0, 1]) kit.within(move(0, 0, 0, back * Math.PI).multiply(move(0, 0, d / 2)), () => {
    for (let i = 0; i <= bays; i++) if (back || Math.abs(-w / 2 + i * bay) > 1.9) buttress(kit, -w / 2 + i * bay, 0, h * 0.92, 0.95, 0.8);
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (i + 0.5) * bay; const door = !back && Math.abs(x) < 0.1;
      if (tall && !back) { lancet(kit, x, door ? h * 0.52 : 2.2, 1.3, door ? h * 0.38 : h * 0.62); if (!door) continue; }
      if (!door) { lancet(kit, x, 1.7, 1, 2.6); if (h > 7) lancet(kit, x, h - 3, 0.9, 2); } else if (!tall) lancet(kit, x, h - 3, 0.9, 2);
    }
  });
  for (const s of [-1, 1]) kit.within(move((s * w) / 2, 0, 0, (s * Math.PI) / 2), () => { lancet(kit, 0, h * 0.62, 1.5, h * 0.34 + 1.4); for (const k of [-1, 1]) lancet(kit, k * d * 0.27, 1.7, 0.9, 2.5); });
  kit.within(move(0, 0, d / 2 + 0.12), () => {
    kit.box('stone', [3.1, 3.7, 0.3], [0, 1.85, 0]); archDoorway(kit, 1.9, 2.95);
    for (const s of [-1, 1]) kit.within(move(s * 1.95, 2.5, 0.05), () => torch(kit));
  });
  for (let i = 0; i < chimneys; i++) { const x = w * (0.32 - i * 0.6); kit.box('stone', [1.1, rise + 1.2, 0.9], [x, h + rise * 0.55 + 0.6, -d * 0.22]); kit.box('slate', [1.35, 0.16, 1.15], [x, h + rise * 1.05 + 1.3, -d * 0.22]); }
}
function archDoorway(kit, w, h) {
  const r = w / 2; kit.within(move(0, 0, 0.22), () => archDoor(kit, w, h));
  voussoirs(kit, 0, h - r, 0.2, r, { thick: 0.34, depth: 0.42, count: 11, jambs: h - r });
}

// ---------- bridge and gate ----------

/** The fixed part, up to the drawbridge, which is in drawbridge.js. */
function drawBridge(kit, { from: [, y0, z0], to: [, y1, z1], halfWidth: half, drawbridge: { from: leaf } }) {
  const y = (z) => y0 + ((y1 - y0) * (z0 - z)) / (z0 - z1); const slope = Math.atan2(y1 - y0, z0 - z1);
  // side view: x = metres north of the first stone; arches are notches in the outline
  const length = z0 - leaf; const top = (x) => y(z0 - x) - 0.02; const shape = new THREE.Shape();
  shape.moveTo(-1.6, -0.09); shape.lineTo(-1.6, -5); const spans = [[5.4, 5.6], [12.4, 5.6], [19.4, 5.2]];
  for (const [x, w] of spans) { shape.lineTo(x - w / 2, -5); shape.lineTo(x - w / 2, -2.2); shape.absellipse(x, -2.2, w / 2, top(x) + 1.35, Math.PI, 0, true); shape.lineTo(x + w / 2, -5); }
  shape.lineTo(length, -5); shape.lineTo(length, top(length)); shape.lineTo(0, top(0)); shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: half * 2 + 0.7, bevelEnabled: false, curveSegments: kit.detail ? 14 : 6 });
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.6, uv.getY(i) / 2.6);
  g.rotateY(Math.PI / 2); g.translate(-half - 0.35, 0, z0); kit.push('stone', g);
  for (const s of [-1, 1]) {
    const x = s * (half + 0.12);
    kit.beam([x, y(z0 + 1) + 0.42, z0 + 1], [x, y(leaf) + 0.42, leaf], 0.95, 0.42, 'stone'); kit.beam([x, y(z0 + 1) + 0.96, z0 + 1.1], [x, y(leaf) + 0.96, leaf - 0.05], 0.16, 0.62, 'stone');
    for (const [px] of [[1.9], [8.9], [15.9], [23.2]]) { // cutwaters carry a little turret with a lamp
      const z = z0 - px; prism(kit, 6, 1.15, 1.5, y(z) + 5.9, [s * (half + 0.75), -5, z]); prism(kit, 6, 1.3, 1.3, 0.22, [s * (half + 0.75), y(z) + 0.85, z]);
      kit.box('stone', [0.36, 1.5, 0.36], [s * (half + 0.75), y(z) + 1.8, z]); kit.lantern(s * (half + 0.75), y(z) + 2.85, z);
    }
  }
}

function drawGate(kit, { gate: { center: [, z], towerOffsetX }, baseY: y }) {
  for (const s of [-1, 1]) roundTower(kit, s * towerOffsetX, z, 4.5, -1.5, y + 17.5);
  kit.within(move(0, y, z), () => {
    kit.box('stone', [8, 4, 9.6], [0, -1.97, 0.2]);   // the road through the arch
    kit.within(move(0, 0, -0.6), () => archPanel(kit, 'stone', 8.4, 13.4, 5.6, [{ w: 5.4, h: 6.9 }]));
    kit.within(move(0, 0, 2.25), () => { voussoirs(kit, 0, 4.2, 0, 2.7, { thick: 0.62, depth: 0.5, count: 17, jambs: 4.2 }); bars(kit, 5.3, 6.8, { y: 5.0, spikes: true, step: 0.5 }); });
    kit.within(move(0, 0, -3.35), () => voussoirs(kit, 0, 4.2, 0, 2.7, { thick: 0.55, depth: 0.3, count: 15, jambs: 4.2 }));
    kit.within(move(0, 0, 2.2), () => { for (const s of [-1, 1]) lancet(kit, s * 1.6, 8.7, 1, 2.7); kit.box('stone', [8.4, 0.4, 0.5], [0, 7.9, 0.1]); battlement(kit, 8.4, 13.2, 0); });
    kit.within(move(0, 0, -3.3), () => battlement(kit, 8.4, 13.2, 0));
    for (const s of [-1, 1]) { kit.within(move(s * 3.35, 3.4, 2.24), () => torch(kit)); kit.within(move(s * 2.66, 2.9, -0.4, -s * Math.PI / 2), () => torch(kit)); }
    // the gatehouse behind the towers
    kit.box('stone', [15, 8, 5], [0, 12.4, -4]); kit.within(move(0, 12.4, -4), () => { kit.gableRoof({ w: 15, d: 5, eaveY: 4, rise: 3.6, overhang: 0.35, plain: true }); for (const s of [-1, 1]) kit.gable(s * 7.5, 4, 0, 5, 3.6, s, 'stone'); });
    for (const s of [-1, 1]) kit.box('stone', [4.6, 9, 4.4], [s * 5.2, 4.3, -4.2]);
    kit.within(move(0, 0, -6.5, Math.PI), () => { for (const x of [-4.5, 0, 4.5]) lancet(kit, x, 10.4, 1, 3); });
  });
}

function drawWall(kit, { outline, towers, wallHeight, baseY: y }, side) {
  for (let i = 1; i < outline.length; i++) {
    const [a, b] = [outline[i - 1], outline[i]]; const middle = (a[0] + b[0]) / 2;
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.5 || Math.sign(Math.round(middle)) !== side) continue;
    if (a[1] === b[1]) continue;
    rampart(kit, a, b, y - 3.6, y + wallHeight, { deep: 1 });
  }
  const front = outline.find(([x, z]) => z === -127 && Math.sign(x) === side); rampart(kit, [side * 11, -127], front, y - 3.6, y + wallHeight, { deep: 0 });
  roundTower(kit, front[0], front[1], 3.1, y - 4, y + 11.5, { out: [side * 0.4, 1] });
  towers.filter(([x]) => Math.sign(x) === side).forEach(([x, z], i) => { const tall = [14, 17, 12.5, 16, 13][i % 5]; roundTower(kit, x, z, 3.5, y - 5, y + tall, { cone: i % 2 === 1, out: [x, z + 195] }); });
  if (side < 0) roundTower(kit, 0, outline[0][1], 3.6, y - 5, y + 15, { cone: true, out: [0, -1] });
}

// ---------- middle and upper ward ----------

/** Steps along the foot of a wall that looks south; `x0` is the bottom, `x1` the top. */
function wallStair(kit, x0, x1, y0, y1, wallZ) {
  const s = Math.sign(x1 - x0); const count = Math.round((y1 - y0) / 0.3); const run = Math.abs(x1 - x0) / count; const z = wallZ + 0.7 + STAIR.wide / 2;
  kit.within(new THREE.Matrix4().makeScale(1, 1, 1).setPosition(0, y0, z), () => {
    kit.within(move(x0, 0, 0, s < 0 ? Math.PI : 0), () => {
      steps(kit, count, run, (y1 - y0) / count, STAIR.wide, -0.3);
      const L = Math.abs(x1 - x0); const out = (s < 0 ? -1 : 1) * (STAIR.wide / 2 + 0.15);
      kit.beam([0.6, 0.75, out], [L, y1 - y0 + 0.55, out], 1.25, 0.4, 'stone'); kit.beam([0.3, 1.3, out], [L + 0.1, y1 - y0 + 1.17, out], 0.15, 0.6, 'stone');
      kit.box('stone', [LANDING, y1 - y0 + 0.3, STAIR.wide], [L + LANDING / 2 - 0.05, (y1 - y0) / 2 - 0.15, 0]);
      kit.within(move(L + LANDING / 2, 0, out), () => { kit.box('stone', [LANDING + 0.2, 1, 0.4], [0, y1 - y0 + 0.5, 0]); kit.box('stone', [LANDING + 0.4, 0.13, 0.6], [0, y1 - y0 + 1.06, 0]); });
      kit.box('stone', [0.4, 1, STAIR.wide + 0.4], [L + LANDING, y1 - y0 + 0.5, 0]);
      for (const [x, y] of [[-0.1, 0], [L + LANDING, y1 - y0]]) { kit.box('stone', [0.8, 2.1, 0.8], [x, y + 0.85, out]); pinnacle(kit, x, y + 1.9, out, 0.55); }
    });
  });
}

function drawMiddle(kit, { wards: [lower, middle, upper], naturalFrom }) {
  const { outline, y } = middle; const landing = [STAIR.lower.to + 0.1, STAIR.lower.to + LANDING - 0.3];
  for (let i = 1; i < outline.length; i++) {
    const [a, b] = [outline[i - 1], outline[i]]; if ((a[1] + b[1]) / 2 < naturalFrom + 2) continue;
    rampart(kit, a, b, lower.y - 0.6, y, { gaps: a[1] === b[1] ? [landing] : [], deep: 1.3 });
  }
  for (const [x, z] of outline) if (z > naturalFrom) roundTower(kit, x, z, z === -154 ? 2.3 : 2.7, lower.y - 1, y + (z === -154 ? 3.2 : 6), { cone: z !== -154, out: [x, z + 195] });
  wallStair(kit, STAIR.lower.from, STAIR.lower.to, lower.y, y, -154);
  // the raised grille of the trap corridor, in the wall of the upper ward
  kit.within(move(0, y, upper.outline.find(([x, z]) => z === -172)[1] + 0.45), () => {
    kit.box('stone', [7, 7.6, 1.1], [0, 3.8, -0.2]); kit.box('soot', [3.8, 3.4, 0.05], [0, 1.7, 0.38]); kit.push('soot', new THREE.CircleGeometry(1.9, 16, 0, Math.PI), [0, 3.4, 0.4]);
    kit.within(move(0, 0, 0.5), () => bars(kit, 3.8, 5.2, { step: 0.42, y: 3.3, spikes: true })); voussoirs(kit, 0, 3.3, 0.42, 1.95, { thick: 0.6, depth: 0.5, count: 15, jambs: 3.3 });
    kit.box('stone', [7.4, 0.3, 1.5], [0, 7.65, 0]); for (const s of [-1, 1]) { pinnacle(kit, s * 3.2, 7.7, 0.1, 0.8); kit.within(move(s * 3, 3.4, 0.36), () => torch(kit)); }
  });
  for (const s of [-1, 1]) brazier(kit, s * 6.5, y, -157.5, { stone: true });
  // two gardens with hedges round a flower bed, benches along them, and a well between
  for (const s of [-1, 1]) kit.within(move(s * 18.5, y, -159.4), () => {
    for (const k of [-1, 1]) { kit.box('stone', [15, 0.5, 0.4], [0, 0.2, k * 2.7]); kit.box('stone', [0.4, 0.5, 5], [k * 7.3, 0.2, 0]); }
    kit.box('soot', [14.4, 0.3, 5.2], [0, 0.15, 0]);
    for (const k of [-1, 1]) { kit.box('leaf', [13.4, 0.8, 0.7], [0, 0.62, k * 1.9]); kit.box('leaf', [0.7, 0.8, 3.2], [k * 6.4, 0.62, 0]); }
    for (let i = 0; i < 9; i++) kit.push('leaf', new THREE.IcosahedronGeometry(0.5 + (i % 3) * 0.09, kit.detail ? 1 : 0), [-5 + i * 1.25, 0.5, i % 2 ? 0.55 : -0.5]);
    for (const x of [-3.6, 3.6]) { kit.box('stone', [2.4, 0.16, 0.6], [x, 0.5, -3.5]); for (const k of [-1, 1]) kit.box('stone', [0.24, 0.45, 0.5], [x + k * 0.9, 0.2, -3.5]); }
  });
  kit.within(move(0, y, -160.5), () => {
    prism(kit, 8, 1.35, 1.45, 0.95, [0, 0, 0]); prism(kit, 8, 1, 1, 0.03, [0, 0.94, 0], 'soot');
    for (const s of [-1, 1]) kit.box('timber', [0.2, 2.7, 0.2], [s * 1.2, 1.9, 0]);
    kit.beam([-1.2, 2.5, 0], [1.2, 2.5, 0], 0.16, 0.16, 'timber'); prism(kit, 4, 0.05, 1.9, 1.2, [0, 3.2, 0], 'slate');
  });
}

function drawUpper(kit, { wards: [, middle, upper], pool }) {
  const { outline, y } = upper; const front = -172; const landing = [STAIR.upper.to - LANDING + 0.3, STAIR.upper.to - 0.1];
  for (let i = 1; i < outline.length; i++) rampart(kit, outline[i - 1], outline[i], middle.y - 0.6, y, { gaps: outline[i - 1][1] === front && outline[i][1] === front ? [landing] : [], deep: 1.4 });
  rampart(kit, outline.at(-1), outline[0], middle.y - 0.6, y, { deep: 1.4 });
  for (const [x, z] of outline) roundTower(kit, x, z, z === front ? 2.7 : 2.2, middle.y - 1, y + (z === front ? 11 : 4.5), { cone: z === front || z < -230, out: [x, z + 205] });
  wallStair(kit, STAIR.upper.from, STAIR.upper.to, middle.y, y, front);
  // pool with a fountain
  const [px, pz] = pool.center; const { halfWidth: w, halfDepth: d } = pool;
  for (const s of [-1, 1]) { kit.box('stone', [w * 2 + 1.2, 0.62, 0.6], [px, y + 0.21, pz + s * (d + 0.3)]); kit.box('stone', [0.6, 0.62, d * 2 + 0.6], [px + s * (w + 0.3), y + 0.21, pz]); }
  for (const s of [-1, 1]) for (const k of [-1, 1]) { kit.box('stone', [1, 0.95, 1], [px + s * (w + 0.3), y + 0.4, pz + k * (d + 0.3)]); prism(kit, 4, 0.05, 0.5, 1.5, [px + s * (w + 0.3), y + 0.88, pz + k * (d + 0.3)]); }
  prism(kit, 8, 1.7, 1.9, 1, [px, y, pz]); drum(kit, 0.42, 0.6, 1.9, [px, y + 1.9, pz], { segments: 10 }); drum(kit, 1.5, 0.45, 0.6, [px, y + 3, pz], { segments: 16 });
  for (const s of [-1, 1]) { prism(kit, 4, 0.1, 0.34, 3.4, [px + s * 0.42, y + 3.2, pz]); }     // the twin crest: two blades
  // cloister walks on both sides of the court
  for (const s of [-1, 1]) kit.within(move(s * 21, y, -183.6, s < 0 ? Math.PI / 2 : -Math.PI / 2), () => {
    archPanel(kit, 'stone', 17, 4.3, 0.5, [-6.4, -3.2, 0, 3.2, 6.4].map((x) => ({ x, w: 2.3, h: 3.5 })));
    kit.box('slate', [17.6, 0.16, 4.4], [0, 4.75, -1.8], [0.2, 0, 0]); kit.box('stone', [17.3, 0.3, 0.7], [0, 4.4, 0]);
    for (let i = -2; i <= 2; i++) kit.box('stone', [0.45, 4, 0.45], [i * 4, 2, -3.6]);
    if (kit.detail) for (const x of [-8, -4.8, -1.6, 1.6, 4.8, 8]) kit.box('stone', [0.7, 0.3, 0.8], [x, 2.2, 0]);
  });
}

// ---------- the keep ----------

function spire(kit, x, y, z, r, h, n = 8) { prism(kit, n, 0.03, r, h, [x, y, z], 'slate', { tile: 2.4 }); finial(kit, x, y + h - 0.4, z, 1.1); }

function keepTower(kit, s) {
  const { towers: x, towerZ: z, y } = KEEP;
  kit.within(move(s * x, y, z), () => {
    kit.box('stone', [8.4, 33, 8.4], [0, 13.5, 0]); kit.box('stone', [9.4, 2, 9.4], [0, 0.2, 0]);
    for (const v of [9, 19.5, 29.4]) kit.box('stone', [8.9, 0.4, 8.9], [0, v, 0]);
    for (let k = 0; k < 4; k++) kit.within(move(0, 0, 0, (k * Math.PI) / 2).multiply(move(0, 0, 4.2)), () => {
      for (const e of [-1, 1]) buttress(kit, e * 3.6, -0.5, 29, 1.3, 1.2);
      if (k !== (s > 0 ? 3 : 1)) { lancet(kit, 0, 3, 1.7, 5); lancet(kit, 0, 11, 1.8, 7); }
      for (const e of [-1, 1]) lancet(kit, e * 1.35, 21, 1.4, 7.4);
      battlement(kit, 8.8, 30, 0.1, { high: 0.8 });
    });
    prism(kit, 8, 3.5, 3.5, 5, [0, 30, 0]); for (let k = 0; k < 8; k += 1) kit.within(move(0, 0, 0, (k * Math.PI) / 4).multiply(move(0, 0, 3.24)), () => lancet(kit, 0, 31, 1.1, 3.4));
    prism(kit, 8, 3.9, 3.6, 0.4, [0, 34.9, 0]); spire(kit, 0, 35.2, 0, 3.8, 21);
    for (const a of [-1, 1]) for (const b of [-1, 1]) pinnacle(kit, a * 4, 30.4, b * 4, 1.5);
  });
}

function drawKeep(kit) {
  const { front, half, centre, radius: r, y } = KEEP; const flat = r * Math.cos(Math.PI / 8);
  // terrace and its wide steps
  kit.box('stone', [50, 3.4, 39.9], [0, y - 1.7, -214.1]);
  for (let i = 0, n = kit.detail ? 10 : 5; i < n; i++) { const high = (3 * (i + 1)) / n; const deep = 6 * (1 - i / n) + 0.2; kit.box('stone', [17, high, deep], [0, y - 3 + high / 2, -194.1 + deep / 2]); }
  for (const s of [-1, 1]) { kit.box('stone', [1.3, 3.9, 6.6], [s * 9.1, y - 1.2, -191]); brazier(kit, s * 9.1, y + 0.7, -189, { stone: true, size: 1 }); kit.within(move(s * 17.3, 0, -194.2), () => battlement(kit, 15, y - 0.4, 0, { high: 0.7 })); }
  for (const s of [-1, 1]) kit.within(move(s * 24.8, 0, -214, (s * Math.PI) / 2), () => battlement(kit, 39.4, y - 0.4, 0, { high: 0.7 }));
  // nave: tall front between the towers
  kit.within(move(0, y, front - 6), () => {
    kit.box('stone', [half * 2, 23, 12], [0, 11, 0]);
    kit.within(move(0, 0, 0, Math.PI / 2), () => { kit.gableRoof({ w: 12.6, d: half * 2, eaveY: 22.5, rise: 11, overhang: 0.3, plain: true }); });
    kit.gable(0, 22.5, 6, half * 2, 11, 0, 'stone');
  });
  kit.within(move(0, y, front), () => {
    kit.box('stone', [9.6, 8.6, 1.3], [0, 4.3, 0.3]); kit.within(move(0, 8.6, 0.3), () => { kit.gable(0, 0, 0.66, 9.6, 5, 0, 'stone'); for (const s of [-1, 1]) kit.beam([s * 5.1, -0.35, 0.2], [0, 5.25, 0.2], 0.34, 1.7, 'slate'); });
    kit.box('soot', [4.1, 4.1, 0.05], [0, 2.05, 0.96]); kit.push('soot', new THREE.CircleGeometry(2.05, 16, 0, Math.PI), [0, 4.1, 0.965]);
    kit.within(move(0, 0, 1.02), () => { archDoor(kit, 3.9, 6); kit.box('iron', [0.06, 5.9, 0.06], [0, 2.95, 0.08]); });
    for (const [k, out] of [[2.05, 1.0], [2.65, 0.8]]) voussoirs(kit, 0, 4.1, out, k, { thick: 0.55, depth: 0.55, count: 17, jambs: 4.1 });
    for (const s of [-1, 1]) kit.within(move(s * 3.95, 3.6, 0.98), () => torch(kit));
    // rose window
    kit.push('glow', new THREE.CircleGeometry(3, kit.detail ? 28 : 12), [0, 18, 0.06]);
    const ring = (R, n, thick) => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; kit.box('stone', [thick, (Math.PI * 2 * R) / n + 0.05, 0.4], [Math.cos(a) * R, 18 + Math.sin(a) * R, 0.12], [0, 0, a]); } };
    ring(3.15, kit.detail ? 24 : 12, 0.5); ring(1.05, 10, 0.2);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; kit.box('stone', [2.1, 0.15, 0.2], [Math.cos(a) * 2, 18 + Math.sin(a) * 2, 0.12], [0, 0, a]); }
    for (const s of [-1, 1]) lancet(kit, s * 6.6, 11, 1.7, 8);
    for (const x of [-1.9, 0, 1.9]) lancet(kit, x, 24, 1, x ? 3 : 4.4);
    finial(kit, 0, 33.2, -0.5, 1.3);
  });
  for (const s of [-1, 1]) keepTower(kit, s);
  // the round hall of the sanctum, eight-sided outside
  prism(kit, 8, r, r, 25, [0, y - 0.5, centre]); prism(kit, 8, r + 0.5, r + 0.3, 0.6, [0, y + 24, centre]); prism(kit, 8, r + 1.2, r + 1.2, 1.2, [0, y - 0.3, centre]);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    if (k) kit.within(move(0, y, centre, a).multiply(move(0, 0, flat)), () => { for (const x of [-3.6, 0, 3.6]) lancet(kit, x, 11, 2, x ? 9.5 : 11); battlement(kit, 13.4, 24.4, 0.5, { high: 0.8 }); });
    if (k && k !== 1 && k !== 7) kit.within(move(0, y, centre, a).multiply(move(0, 0, flat)), () => { // chapels round the foot
      kit.box('stone', [7.4, 7.2, 5.4], [0, 3.4, 1.6]); prism(kit, 8, 0.1, 5.4, 4.4, [0, 7, 1.4], 'slate', { tile: 2.4 });
      kit.within(move(0, 0, 4.3), () => { lancet(kit, 0, 1.8, 1.5, 4.2); for (const s of [-1, 1]) buttress(kit, s * 3.3, 0, 6.6, 0.9, 0.8); });
    });
    const c = a + Math.PI / 8; const out = new THREE.Vector3(Math.sin(c), 0, Math.cos(c));
    if (out.z > 0.85) continue;
    kit.within(move(0, y, centre, c), () => { // flying buttresses
      kit.box('stone', [1.3, 21, 2.2], [0, 10.2, r + 4.9]); kit.box('stone', [1.7, 1.6, 2.8], [0, 0.6, r + 4.9]); pinnacle(kit, 0, 20.6, r + 4.9, 1.5);
      kit.beam([0, 17.8, r + 4.4], [0, 22.4, r - 0.4], 0.8, 0.9, 'stone'); kit.beam([0, 11.6, r + 4.4], [0, 15, r - 0.4], 0.6, 0.8, 'stone');
    });
  }
  // steep roof, lantern and the tall spire
  prism(kit, 8, 5.4, r - 0.2, 13, [0, y + 24.6, centre], 'slate', { tile: 2.4 });
  if (kit.detail) for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4 + Math.PI / 8; const p = (R, v) => [Math.sin(a) * R, y + v, centre + Math.cos(a) * R]; kit.beam(p(r - 0.2, 24.7), p(5.4, 37.7), 0.3, 0.45, 'stone'); }
  prism(kit, 8, 5, 5.2, 10, [0, y + 37, centre]); prism(kit, 8, 5.7, 5.2, 0.6, [0, y + 46.6, centre]);
  for (let k = 0; k < 8; k++) { kit.within(move(0, y, centre, (k * Math.PI) / 4).multiply(move(0, 0, 4.7)), () => lancet(kit, 0, 39, 1.9, 6.6)); const a = (k * Math.PI) / 4 + Math.PI / 8; pinnacle(kit, Math.sin(a) * 5.3, y + 47, centre + Math.cos(a) * 5.3, 1.1); }
  spire(kit, 0, y + 47.1, centre, 4.9, 22.5);
}

function drawPaving(kit, { wards: [lower, middle, upper], pool }) {
  paving(kit, 0, lower.y + 0.06, -140.4, 21, 24); paving(kit, 23.5, lower.y + 0.05, -148.2, 26, 3.4);
  paving(kit, 0, middle.y + 0.06, -162.6, 66, 13.6);
  const [px, pz] = pool.center; const [w, d] = [pool.halfWidth, pool.halfDepth]; const y = upper.y + 0.06; const [n, s] = [-194, -174];
  paving(kit, 0, y, (s + pz + d) / 2, 60, s - pz - d); paving(kit, 0, y, (n + pz - d) / 2, 60, pz - d - n);
  for (const k of [-1, 1]) paving(kit, k * (w + 30) / 2, y, pz, 30 - w, d * 2);
  paving(kit, px, upper.y - 0.02, pz, w * 2, d * 2);
}

// ---------- the whole ----------

/** Everything to draw: [name, draw(kit), centre, distance within which the detailed version is shown, matrix?]. */
export function citadelWorks({ citadel, cliff: { ramp } }) {
  const V = (...p) => new THREE.Vector3(...p);
  return [
    ['citadel-bridge', (kit) => drawBridge(kit, ramp), V(0, 2, -106), 50],
    ...drawbridgeWorks(ramp),
    ['citadel-gate', (kit) => drawGate(kit, citadel), V(0, 12, -127), 60],
    ['citadel-wall-east', (kit) => drawWall(kit, citadel, 1), V(50, 8, -170), 62],
    ['citadel-wall-west', (kit) => drawWall(kit, citadel, -1), V(-50, 8, -170), 62],
    ['citadel-middle', (kit) => drawMiddle(kit, citadel), V(0, 14, -160), 58],
    ['citadel-upper', (kit) => drawUpper(kit, citadel), V(0, 28, -184), 58],
    ['citadel-keep', drawKeep, V(0, 40, -206), 66],
    ['citadel-paving', (kit) => drawPaving(kit, citadel), V(0, 12, -170), 60],
    ...citadel.halls.map(({ x, y, z, yaw, w, d, h }, i) => [`citadel-hall-${i}`, (kit) => hall(kit, { w, d, h }, { tall: i === 2, chimneys: i === 2 ? 2 : 1 }), V(x, y + 4, z), 48, move(x, y, z, yaw)]),
  ];
}

/** Doors as [position, outward direction, room, variant]. */
export function citadelDoors({ halls, wards }) {
  const doors = halls.map(({ x, y, z, yaw, d, room }, i) => {
    const out = new THREE.Vector3(0, 0, 1).applyAxisAngle(UP, yaw);
    return [new THREE.Vector3(x, y, z).addScaledVector(out, d / 2 + 0.35), out, room, i];
  });
  doors.push([new THREE.Vector3(0, KEEP.y, KEEP.front + 1.15), new THREE.Vector3(0, 0, 1), 'boss-sanctum', 0]);
  doors.push([new THREE.Vector3(0, wards[1].y, -171.1), new THREE.Vector3(0, 0, 1), 'trap-corridor', 0]);
  return doors;
}
