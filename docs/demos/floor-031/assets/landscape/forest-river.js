/**
 * The river of the Black Mist Forest: it leaves the lake of the citadel, crosses the wood and falls over the edge of the floor.
 * Course, width and bridges come from blockout.json (forest.river, forest.bridges). The banks and the water are drawn by
 * citadel-island.js together with the lake; the bridges are drawn here. Units: metres; grass is at y = -0.1.
 */
import * as THREE from 'three';
import { lumps } from '../materials/mud-ground.js';

/** From blockout.json forest: { points: [{ x, z, half, along, nx, nz }], bridges, gap(x, z) }; gap = metres to the nearest bank, negative in the water. */
export function riverCourse({ river: { points, halfWidth }, bridges }) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const length = curve.getLength(); const n = Math.round(length / 3); const line = curve.getSpacedPoints(n);
  const course = line.map(({ x, z }, i) => {
    const a = line[Math.max(0, i - 1)]; const b = line[Math.min(n, i + 1)]; const l = Math.hypot(b.x - a.x, b.z - a.z);
    return { x, z, half: halfWidth * (0.82 + 0.42 * lumps(i * 0.21, 4.4, 81)), along: (i / n) * length, nx: -(b.z - a.z) / l, nz: (b.x - a.x) / l };
  });
  return {
    points: course, bridges,
    gap(x, z) {
      let best = Infinity;
      for (const p of course) { const d = Math.hypot(p.x - x, p.z - z) - p.half; if (d < best) best = d; }
      return best;
    },
  };
}

/** Bridge along z over the origin, its road at both ends level with the ground. */
export function drawBridge(kit, { kind, length: l }) {
  const n = kit.detail ? 16 : 8; const half = l / 2;
  if (kind === 'stone') {
    const wide = 5.8; const top = (z) => -0.06 + 1.15 * (1 - (z / half) ** 2); const span = 5.3;
    const shape = new THREE.Shape(); shape.moveTo(-half, -1.6);
    for (let i = 0; i <= n; i++) { const z = -half + (l * i) / n; shape.lineTo(z, top(z)); }
    shape.lineTo(half, -1.6); shape.lineTo(span + 0.6, -3.6); shape.lineTo(span, -3.6);
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; shape.lineTo(Math.cos(a) * span, -2.6 + Math.sin(a) * 2.75); }
    shape.lineTo(-span, -3.6); shape.lineTo(-span - 0.6, -3.6); shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: wide, bevelEnabled: false }).translate(0, 0, -wide / 2).rotateY(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.6, uv.getY(i) / 2.6);
    kit.push('stone', g);
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) { const [a, b] = [-half + (l * i) / n, -half + (l * (i + 1)) / n]; kit.beam([s * 2.72, top(a) + 0.38, a], [s * 2.72, top(b) + 0.38, b], 0.8, 0.4, 'stone'); kit.beam([s * 2.72, top(a) + 0.83, a], [s * 2.72, top(b) + 0.83, b], 0.14, 0.54, 'stone'); }
      for (const z of [-half, half]) { kit.box('stone', [0.75, 1.75, 0.75], [s * 2.72, 0.55, z]); kit.box('stone', [0.95, 0.18, 0.95], [s * 2.72, 1.5, z]); }
      const stones = kit.detail ? 17 : 7; // ring of the arch
      for (let i = 0; i < stones; i++) { const a = ((i + 0.5) / stones) * Math.PI; kit.box('stone', [0.24, 0.62, (Math.PI * 4.1) / stones], [s * (wide / 2 + 0.02), -2.6 + Math.sin(a) * 3.0, Math.cos(a) * (span + 0.25)], [Math.atan2(3 * Math.cos(a), 5.55 * Math.sin(a)), 0, 0]); }
    }
    return;
  }
  const top = (z) => -0.02 + 0.5 * (1 - (z / half) ** 2);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) { const [a, b] = [-half + (l * i) / 6, -half + (l * (i + 1)) / 6]; kit.beam([s * 0.8, top(a) - 0.24, a], [s * 0.8, top(b) - 0.24, b], 0.3, 0.26); kit.beam([s * 1.12, top(a) + 1.0, a], [s * 1.12, top(b) + 1.0, b], 0.1, 0.12); if (kit.detail) kit.beam([s * 1.12, top(a) + 0.55, a], [s * 1.12, top(b) + 0.55, b], 0.07, 0.07); }
    for (let i = 0; i <= 6; i++) { const z = -half + (l * i) / 6; kit.box('timber', [0.15, 1.35, 0.15], [s * 1.12, top(z) + 0.42, z]); }
    for (const z of [-2.2, 2.2]) kit.box('timber', [0.28, 4, 0.28], [s * 0.85, -1.9, z]);   // piles
  }
  for (const z of [-2.2, 2.2]) kit.box('timber', [2.3, 0.26, 0.26], [0, top(z) - 0.42, z]);
  const planks = kit.detail ? Math.round(l / 0.3) : 12;
  for (let i = 0; i < planks; i++) { const z = -half + (l * (i + 0.5)) / planks; kit.box('plank', [2.3 + (kit.rng() - 0.5) * 0.18, 0.09, l / planks - 0.02], [0, top(z) - 0.045, z], [Math.atan(z / half / half), 0, 0]); }
}
