/**
 * Masonry and furnishings shared by the east gate, the mine and the interiors: arches, stairs, torches, racks, banners.
 * Every function draws with a builder from building-kit.js, in the builder's current frame.
 */
import * as THREE from 'three';

const TILE = { stone: 2.6, slate: 2.4, plank: 1.1, timber: 1.1, brick: 2 };
export const move = (x = 0, y = 0, z = 0, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);

/** Wall w x h, d thick, centred on x and z, standing at y = 0, with arched openings [{ x, y, w, h }] (h includes the arch; no y = a doorway). */
export function archPanel(kit, material, w, h, d, holes = []) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  for (const { x = 0, w: wide, h: high } of holes.filter((hole) => !hole.y).sort((a, b) => (a.x ?? 0) - (b.x ?? 0))) { // doorways are notches in the outline
    const r = wide / 2;
    shape.lineTo(x - r, 0); if (high > r) shape.lineTo(x - r, high - r);
    shape.absarc(x, high - r, r, Math.PI, 0, true); if (high > r) shape.lineTo(x + r, 0);
  }
  shape.lineTo(w / 2, 0); shape.lineTo(w / 2, h); shape.lineTo(-w / 2, h); shape.closePath();
  for (const { x = 0, y, w: wide, h: high } of holes.filter((hole) => hole.y)) {
    const r = wide / 2; const hole = new THREE.Path();
    hole.moveTo(x - r, y); hole.lineTo(x - r, y + high - r); hole.absarc(x, y + high - r, r, Math.PI, 0, true); hole.lineTo(x + r, y); hole.closePath();
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: kit.detail ? 10 : 5 });
  g.translate(0, 0, -d / 2);
  const uv = g.attributes.uv; const k = 1 / (TILE[material] ?? 1);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
  kit.push(material, g);
}

/** Round masonry with stones of the right size. */
export function drum(kit, top, bottom, h, position, { segments = 16, material = 'stone', open = false } = {}) {
  const g = new THREE.CylinderGeometry(top, bottom, h, kit.detail ? segments : Math.max(6, Math.round(segments / 2)), 1, open);
  const uv = g.attributes.uv; const tile = TILE[material] ?? 1; const round = Math.max(1, Math.round((Math.PI * 2 * bottom) / tile));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, (uv.getY(i) * h) / tile);
  kit.push(material, g, position);
}

/** Ring of wedge stones round an arch of radius r whose centre is (x, y, z), in the XY plane. */
export function voussoirs(kit, x, y, z, r, { thick = 0.5, depth = 0.5, count = 13, material = 'stone', jambs = 0 } = {}) {
  const n = kit.detail ? count : 7;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI;
    kit.box(material, [thick, (Math.PI * (r + thick / 2)) / n - 0.03, depth + (i % 2) * 0.05], [x + Math.cos(a) * (r + thick / 2), y + Math.sin(a) * (r + thick / 2), z], [0, 0, a]);
  }
  if (jambs) for (const s of [-1, 1]) kit.box(material, [thick, jambs, depth], [x + s * (r + thick / 2), y - jambs / 2, z]);
}

/** A rib along `points` (Vector3), square section. */
export function rib(kit, points, width, depth = width, material = 'stone') {
  for (let i = 1; i < points.length; i++) kit.beam(points[i - 1].toArray(), points[i].clone().add(points[i].clone().sub(points[i - 1]).setLength(0.06)).toArray(), width, depth, material);
}

/** Solid steps climbing along +x from (0, 0): `count` steps, `run` and `rise` each, `wide` along z. */
export function steps(kit, count, run, rise, wide, base = 0, material = 'stone') {
  const n = kit.detail ? count : Math.ceil(count / 3); const k = count / n;
  for (let i = 0; i < n; i++) { const top = rise * k * (i + 1); kit.box(material, [run * k, top - base, wide], [run * k * (i + 0.5), (top + base) / 2, 0]); }
}

/** Stone balustrade from a to b ([x, y, z]), following the slope between them. */
export function balustrade(kit, a, b, { height = 1, spacing = 0.42, posts = true, skip = null } = {}) {
  const A = new THREE.Vector3(...a); const B = new THREE.Vector3(...b); const length = A.distanceTo(B);
  const up = (v, y) => [v.x, v.y + y, v.z];
  kit.beam(up(A, height), up(B, height), 0.16, 0.3, 'stone');
  kit.beam(up(A, 0.1), up(B, 0.1), 0.18, 0.28, 'stone');
  const n = Math.max(2, Math.round(length / (kit.detail ? spacing : spacing * 3)));
  for (let i = 0; i < n; i++) {
    const p = A.clone().lerp(B, (i + 0.5) / n);
    if (skip?.(p)) continue;
    kit.push('stone', new THREE.CylinderGeometry(0.06, 0.11, height - 0.2, kit.detail ? 6 : 4, 1, true), [p.x, p.y + height / 2 + 0.02, p.z]);
  }
  if (posts) for (const p of [A, B]) { kit.box('stone', [0.42, height + 0.22, 0.42], [p.x, p.y + height / 2 + 0.05, p.z]); kit.box('stone', [0.54, 0.12, 0.54], [p.x, p.y + height + 0.22, p.z]); }
}

function flame(kit, x, y, z, size = 1) {
  for (const [dx, r, h] of kit.detail ? [[0, 0.13, 0.5], [0.07, 0.08, 0.34], [-0.07, 0.07, 0.3]] : [[0, 0.13, 0.5]]) {
    const g = new THREE.LatheGeometry([[0, 0], [0.8, 0.08], [1, 0.25], [0.6, 0.6], [0.2, 0.85], [0, 1]].map(([a, b]) => new THREE.Vector2(a * r * size, b * h * size)), 7);
    kit.push('flame', g, [x + dx * size, y, z]);
  }
}

/** Wall torch at (0, 0, 0) on a wall facing +z: iron arm, cage and fire. */
export function torch(kit) {
  kit.box('iron', [0.14, 0.5, 0.04], [0, -0.25, 0.02]);
  kit.beam([0, -0.35, 0.02], [0, -0.1, 0.32], 0.05, 0.05, 'iron');
  kit.push('iron', new THREE.CylinderGeometry(0.17, 0.09, 0.26, 7, 1, true), [0, 0.03, 0.34]);
  kit.push('ember', new THREE.IcosahedronGeometry(0.12, 0), [0, 0.1, 0.34]);
  flame(kit, 0, 0.1, 0.34);
}

/** Standing fire basket; `stone` puts a bowl on a pedestal instead. */
export function brazier(kit, x, y, z, { stone = false, lit = true, size = 1 } = {}) {
  if (stone) {
    kit.box('stone', [1, 0.2, 1], [x, y + 0.1, z]); kit.box('stone', [0.72, 1.1, 0.72], [x, y + 0.75, z]); kit.box('stone', [0.95, 0.16, 0.95], [x, y + 1.34, z]);
    kit.push('iron', new THREE.CylinderGeometry(0.48, 0.24, 0.26, 12), [x, y + 1.55, z]);
    if (lit) { kit.push('ember', new THREE.IcosahedronGeometry(0.24, 0), [x, y + 1.66, z]); flame(kit, x, y + 1.66, z, 1.3); }
    return;
  }
  const ribs = kit.detail ? 9 : 5;
  for (let i = 0; i < ribs; i++) { const a = (i / ribs) * Math.PI * 2; kit.beam([x + Math.cos(a) * 0.22 * size, y + 0.25 * size, z + Math.sin(a) * 0.22 * size], [x + Math.cos(a) * 0.36 * size, y + 0.95 * size, z + Math.sin(a) * 0.36 * size], 0.035, 0.035, 'iron'); }
  for (const [h, r] of [[0.3, 0.24], [0.62, 0.31], [0.92, 0.37]]) kit.push('iron', new THREE.CylinderGeometry(r * size, r * size, 0.05, 10, 1, true), [x, y + h * size, z]);
  for (let i = 0; i < 3; i++) { const a = i * 2.1; kit.beam([x + Math.cos(a) * 0.15, y + 0.3 * size, z + Math.sin(a) * 0.15], [x + Math.cos(a) * 0.34 * size, y, z + Math.sin(a) * 0.34 * size], 0.05, 0.05, 'iron'); }
  if (!lit) return;
  for (let i = 0; i < (kit.detail ? 5 : 2); i++) kit.push('ember', new THREE.IcosahedronGeometry(0.13 * size, 0), [x + Math.cos(i * 1.3) * 0.13 * size, y + (0.5 + i * 0.04) * size, z + Math.sin(i * 1.3) * 0.13 * size]);
  flame(kit, x, y + 0.6 * size, z, 1.4 * size);
}

/** Wooden rack along x with swords or pole arms leaning in it. */
export function weaponRack(kit, kind = 'swords', w = 1.7) {
  const tall = kind === 'poles';
  for (const s of [-1, 1]) { kit.box('timber', [0.12, 0.95, 0.12], [s * w / 2, 0.47, 0]); kit.box('timber', [0.14, 0.1, 0.75], [s * w / 2, 0.05, 0]); }
  for (const y of [0.35, 0.85]) kit.box('timber', [w, 0.08, 0.1], [0, y, 0]);
  const n = kit.detail ? Math.round(w / 0.24) : 3;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.16 + (i * (w - 0.32)) / (n - 1); const lean = -0.12 + kit.rng() * 0.05;
    kit.within(new THREE.Matrix4().makeRotationX(lean).setPosition(x, 0.05, 0.12), () => {
      if (tall) {
        const h = 2.1 + kit.rng() * 0.3;
        kit.box('timber', [0.045, h, 0.045], [0, h / 2, 0]);
        kit.push('steel', new THREE.ConeGeometry(0.055, 0.42, 4), [0, h + 0.2, 0]);
        if (i % 2) kit.box('steel', [0.26, 0.34, 0.02], [0.12, h - 0.12, 0]);
      } else {
        kit.box('steel', [0.065, 0.95, 0.016], [0, 0.5, 0]);
        kit.box('iron', [0.26, 0.045, 0.045], [0, 0.99, 0]); kit.box('timber', [0.045, 0.2, 0.045], [0, 1.1, 0]); kit.push('steel', new THREE.IcosahedronGeometry(0.045, 0), [0, 1.22, 0]);
      }
    });
  }
}

/** Bronze bell, its mouth at y, with a clapper and a cord. */
export function bell(kit, x, y, z, size = 1) {
  const profile = [[0, 0.5], [0.1, 0.49], [0.17, 0.38], [0.2, 0.16], [0.31, 0], [0.26, 0.01], [0.15, 0.16]].map(([r, h]) => new THREE.Vector2(r * size, h * size));
  kit.push('brass', new THREE.LatheGeometry(profile, kit.detail ? 16 : 8), [x, y, z]);
  kit.push('iron', new THREE.IcosahedronGeometry(0.07 * size, 0), [x, y - 0.02, z]); kit.box('rope', [0.035, 0.75, 0.035], [x, y - 0.4, z]);
}

/** Sagging chain from a to b. */
export function chain(kit, a, b, sag = 0.4, size = 0.13) {
  const A = new THREE.Vector3(...a); const B = new THREE.Vector3(...b); const at = (t) => { const p = A.clone().lerp(B, t); p.y -= sag * 4 * t * (1 - t); return p; };
  const n = kit.detail ? Math.max(4, Math.round((A.distanceTo(B) + sag) / (size * 1.25))) : 5;
  for (let i = 0; i < n; i++) {
    const p = at(i / n); const q = at((i + 1) / n);
    if (!kit.detail) { kit.beam(p.toArray(), q.toArray(), 0.07, 0.07, 'iron'); continue; }
    const g = new THREE.TorusGeometry(size * 0.55, size * 0.16, 3, 7); g.scale(1.35, 1, 1); if (i % 2) g.rotateX(Math.PI / 2);
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), q.clone().sub(p).normalize()));
    kit.push('iron', g, p.lerp(q, 0.5).toArray(), [turn.x, turn.y, turn.z]);
  }
}

/** Spoked wheel standing across x: wooden rim with an iron tyre, spokes, hub. `at`: its middle. */
export function wheel(kit, r, [x, y, z]) {
  const deep = r * 0.17; const thick = 0.075; const n = kit.detail ? 20 : 9; const turned = (g) => g.rotateZ(Math.PI / 2);
  if (kit.detail) kit.push('iron', turned(new THREE.CylinderGeometry(r, r, thick * 1.05, n, 1, true)), [x, y, z]);
  else { kit.push('timber', new THREE.TorusGeometry(r - 0.05, 0.05, 3, n), [x, y, z], [0, Math.PI / 2, 0]); for (let i = 0; i < 2; i++) kit.box('timber', [0.05, r * 1.9, 0.08], [x, y, z], [(i * Math.PI) / 2, 0, 0]); return; }
  const ring = [[r - deep, -thick / 2], [r - 0.012, -thick / 2], [r - 0.012, thick / 2], [r - deep, thick / 2], [r - deep, -thick / 2]].map((p) => new THREE.Vector2(...p));
  kit.push('timber', turned(new THREE.LatheGeometry(ring, n).toNonIndexed()), [x, y, z]);
  const spokes = r > 0.6 ? 6 : 5; for (let i = 0; i < spokes; i++) kit.box('timber', [0.045, (r - deep) * 2.04, 0.06], [x, y, z], [(i * Math.PI) / spokes, 0, 0]);
  kit.push('timber', turned(new THREE.CylinderGeometry(r * 0.17, r * 0.17, 0.24, 9)), [x, y, z]); for (const s of [-1, 1]) kit.push('iron', turned(new THREE.CylinderGeometry(r * 0.18, r * 0.18, 0.035, 9)), [x + s * 0.1, y, z]);
}

/** Two-wheeled cart, shafts towards +z; `ore` fills it. */
export function cart(kit, { ore = false, rail = false } = {}) {
  kit.box('plank', [1.1, 0.08, 1.7], [0, 0.66, 0]);
  for (const s of [-1, 1]) { kit.box('plank', [0.07, 0.5, 1.7], [s * 0.55, 0.94, 0]); kit.box('plank', [1.1, 0.5, 0.07], [0, 0.94, s * 0.85]); }
  if (kit.detail) for (const s of [-1, 1]) for (const z of [-0.7, 0, 0.7]) kit.box('timber', [0.08, 0.6, 0.09], [s * 0.6, 0.94, z]);
  if (rail) for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) kit.push('iron', new THREE.CylinderGeometry(0.24, 0.24, 0.09, 10).rotateZ(Math.PI / 2), [s * 0.45, 0.34, z]);
  else {
    for (const s of [-1, 1]) {
      wheel(kit, 0.52, [s * 0.74, 0.52, 0]);
      kit.beam([s * 0.48, 0.62, 0.8], [s * 0.42, 0.12, 2.5], 0.08, 0.08);
    }
  }
  if (ore) for (let i = 0; i < (kit.detail ? 16 : 5); i++) kit.push(i % 4 ? 'plaster' : 'mithril', new THREE.IcosahedronGeometry(0.16 + kit.rng() * 0.1, 0), [(kit.rng() - 0.5) * 0.8, 1.05 + kit.rng() * 0.18, (kit.rng() - 0.5) * 1.3], [kit.rng() * 3, kit.rng() * 3, 0]);
}

export function chest(kit) {
  kit.box('plank', [1.05, 0.42, 0.6], [0, 0.24, 0]);
  kit.push('plank', new THREE.CylinderGeometry(0.3, 0.3, 1.05, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).rotateX(Math.PI / 2), [0, 0.45, 0]);
  for (const x of [-0.42, 0, 0.42]) { kit.box('iron', [0.07, 0.46, 0.63], [x, 0.24, 0]); kit.push('iron', new THREE.CylinderGeometry(0.315, 0.315, 0.07, 10).rotateZ(Math.PI / 2), [x, 0.45, 0]); }
  kit.box('brass', [0.14, 0.16, 0.05], [0, 0.42, 0.32]);
}

/** Iron bars filling an arch w x h. */
export function bars(kit, w, h, { y = 0, spikes = false, step = 0.36 } = {}) {
  const r = w / 2; const n = Math.max(3, Math.round(w / (kit.detail ? step : step * 2)));
  for (let i = 0; i <= n; i++) {
    const x = -r + (w * i) / n; const top = h - r + Math.sqrt(Math.max(0, r * r - x * x));
    if (top <= y) continue;
    kit.box('iron', [0.08, top - y, 0.08], [x, (top + y) / 2, 0]);
    if (spikes) kit.push('iron', new THREE.ConeGeometry(0.07, 0.3, 4).rotateX(Math.PI), [x, y - 0.14, 0]);
  }
  for (let v = y + 0.4; v < h - 0.3; v += kit.detail ? 0.62 : 1.24) { const half = v > h - r ? Math.sqrt(Math.max(0, r * r - (v - h + r) ** 2)) : r; kit.box('iron', [half * 2, 0.07, 0.1], [0, v, 0]); }
}

/** Arched plank door w x h with iron straps, facing +z. */
export function archDoor(kit, w, h) {
  const r = w / 2; const n = kit.detail ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const x = -r + ((i + 0.5) * w) / n; const top = h - r + Math.sqrt(Math.max(0, r * r - (Math.abs(x) + w / n / 2) ** 2));
    kit.box('plank', [w / n - 0.02, top, 0.1], [x, top / 2, 0]);
  }
  for (const y of [0.5, h * 0.42, h - r]) { kit.box('iron', [w - 0.06, 0.1, 0.04], [0, y, 0.07]); if (kit.detail) for (let i = 0; i < 7; i++) kit.push('iron', new THREE.IcosahedronGeometry(0.035, 0), [-w * 0.42 + i * w * 0.14, y, 0.1]); }
  kit.push('iron', new THREE.TorusGeometry(0.1, 0.018, 5, 12), [w * 0.32, h * 0.42 + 0.2, 0.1]);
}

/** Merlons along x, `length` long, on a parapet whose foot is at y. */
export function battlement(kit, length, y, z = 0, { parapet = 0.6, high = 0.95, wide = 1.25, gap = 0.85, thick = 0.5 } = {}) {
  kit.box('stone', [length, parapet, thick], [0, y + parapet / 2, z]);
  const n = Math.max(1, Math.floor((length + gap) / (wide + gap)));
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (length / n);
    kit.box('stone', [wide, high, thick], [x, y + parapet + high / 2, z]);
    if (kit.detail) kit.box('slate', [wide + 0.12, 0.09, thick + 0.14], [x, y + parapet + high + 0.04, z]);
  }
}
