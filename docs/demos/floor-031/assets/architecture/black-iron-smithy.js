/**
 * Black-Iron Smithy (黑鐵鑄兵坊), built in code from the left half of
 * floors/floor-031/assets/general-store-black-iron-forge.jpeg.
 *
 * Local frame: metres, +Y up, ground at y = 0. +Z is the open forge front, facing the plaza.
 * Visible in the picture: the forge bay, lean-to and part of the upper front wall.
 * The main roof, the sides and the back are inferred. The name board is added; the picture has none.
 */
import * as THREE from 'three';
import { createBuilder, signMaterial, warmLight, SERIF } from './building-kit.js';

const BODY = { w: 7.6, d: 4.9, z: -1.25 };          // upper storey
const FRONT = BODY.z + BODY.d / 2;                  // upper front wall
const WORK_WALL = 0.35;                             // ground-floor wall behind the forge
const GROUND_H = 3.4;
const EAVE_Y = 6.3;
const LEAN = { topY: 4.3, edgeY: 3.05, z: 4.5 };
const FLOOR = 0.1;

export function createBlackIronSmithy(material) {
  const kit = createBuilder(31032);
  const { rng, push, box, beam, cylinder, casement, doubleDoor, slates, post, lantern, barrel, banner, gable, gableRoof, frame } = kit;
  const back = BODY.z - BODY.d / 2;
  const half = BODY.w / 2;

  // --- masses ---
  const groundD = WORK_WALL - back;
  box('stone', [BODY.w, GROUND_H, groundD], [0, GROUND_H / 2, back + groundD / 2]);
  box('plaster', [BODY.w + 0.06, EAVE_Y - GROUND_H, BODY.d + 0.06], [0, (EAVE_Y + GROUND_H) / 2, BODY.z]);
  box('stone', [BODY.w + 0.3, FLOOR, LEAN.z - WORK_WALL + 0.35], [0, FLOOR / 2, (LEAN.z + WORK_WALL + 0.35) / 2]);
  for (const side of [-1, 1]) gable(side * (half + 0.03), EAVE_Y, BODY.z, BODY.d, 3.2, side);
  gableRoof({ w: BODY.w, d: BODY.d, z: BODY.z, eaveY: EAVE_Y, rise: 3.3, overhang: 0.5 });

  // --- upper storey ---
  const y0 = GROUND_H;
  const winY = 5.35;
  kit.onWall(BODY, 'front', (wall) => {
    frame(wall, BODY.w, LEAN.topY - 0.05, EAVE_Y, [-3.7, -2.5, -1.4, -0.3, 0.8, 2.1, 3.7], { rail: 4.72, braces: [[2.2, 4.5, 3.6, 6.1], [-3.6, 6.1, -2.6, 4.5]] });
    for (const x of [-1.95, -0.85, 0.25]) casement(wall, x, winY, 0.72, 1.0, 2, 3);
  });
  for (const side of ['left', 'right']) {
    kit.onWall(BODY, side, (wall) => {
      frame(wall, BODY.d, y0, EAVE_Y, [-2.35, -0.85, 0.85, 2.35], { braces: [[-2.25, y0 + 0.2, -0.95, 6.1], [2.25, y0 + 0.2, 0.95, 6.1]] });
      casement(wall, 0, winY - 0.1, 0.8, 1.1);
      wall.box('timber', [BODY.d * 0.6, 0.18, 0.14], 0, EAVE_Y + 1.2, 0.08);
      wall.box('timber', [0.19, 2.8, 0.13], 0, EAVE_Y + 1.4, 0.07);
    });
  }
  kit.onWall(BODY, 'back', (wall) => {
    frame(wall, BODY.w, y0, EAVE_Y, [-3.7, -1.9, 0, 1.9, 3.7], { braces: [[-3.6, y0 + 0.2, -2, 6.1], [3.6, y0 + 0.2, 2, 6.1]] });
    casement(wall, 0.95, winY - 0.1, 0.76, 1.1);
    doubleDoor(wall, -1.6);
  });

  // --- lean-to over the forge ---
  const wide = half + 0.35;
  slates([-wide, LEAN.topY, FRONT + 0.05], [wide, LEAN.topY, FRONT + 0.05], [-wide, LEAN.edgeY, LEAN.z], [wide, LEAN.edgeY, LEAN.z], 0.3);
  beam([-wide, LEAN.edgeY - 0.12, LEAN.z - 0.14], [wide, LEAN.edgeY - 0.12, LEAN.z - 0.14], 0.26, 0.24);
  beam([-half, 3.2, 2.7], [half, 3.2, 2.7], 0.22, 0.2);
  for (let x = -wide + 0.2; x <= wide; x += 0.68) beam([x, LEAN.topY - 0.12, FRONT], [x, LEAN.edgeY - 0.06, LEAN.z], 0.12, 0.1);
  const postZ = LEAN.z - 0.16;
  const posts = [[-3.65, [[1, 0]]], [0.95, [[1, 0], [-1, 0]]], [3.65, [[-1, 0]]]];
  for (const [x, dirs] of posts) {
    box('stone', [0.6, 0.5, 0.6], [x, 0.3, postZ]);
    post(x, postZ, dirs, LEAN.edgeY);
    beam([x, 2.86, WORK_WALL], [x, 2.86, postZ], 0.2, 0.18);
  }
  for (const x of [-3.65, 3.65]) post(x, 2.0, [[0, 1]], LEAN.edgeY + 0.2);
  for (const y of [1.3, 2.86]) box('timber', [BODY.w, 0.2, 0.12], [0, y, WORK_WALL + 0.07]);

  // --- hearth: stone bench, firebox and stepped hood; the flue rises through the house ---
  const hx = -1.75;
  const hz = WORK_WALL + 0.8;
  box('stone', [2.5, 0.85, 1.6], [hx, FLOOR + 0.42, hz]);
  for (const s of [-1, 1]) box('stone', [0.38, 1.05, 1.3], [hx + s * 1.02, 1.45, hz - 0.1]);
  box('soot', [1.7, 1.05, 0.08], [hx, 1.47, WORK_WALL + 0.16]);
  box('timber', [2.62, 0.2, 1.62], [hx, 2.06, hz - 0.02]);
  for (let i = 0; i < 6; i++) box('stone', [2.4 - i * 0.24, 0.3, 1.45 - i * 0.13], [hx, 2.3 + i * 0.29, hz - 0.06 - i * 0.055]);
  box('stone', [0.95, 6.4, 0.9], [hx, 6.9, 0.55]);
  box('stone', [1.15, 0.2, 1.1], [hx, 10.05, 0.55]);
  for (let i = 0; i < 34; i++) {
    const a = rng() * Math.PI * 2; const r = Math.sqrt(rng());
    push(i % 3 ? 'ember' : 'soot', new THREE.IcosahedronGeometry(0.06 + rng() * 0.05, 0), [hx + Math.cos(a) * r * 0.6, 1.0 + (1 - r) * 0.13, hz + Math.sin(a) * r * 0.36], [rng() * 3, rng() * 3, 0]);
  }
  for (const [dx, dz, r, h] of [[0, 0, 0.17, 0.72], [-0.2, 0.06, 0.12, 0.5], [0.21, 0.02, 0.13, 0.54], [-0.36, -0.03, 0.08, 0.3], [0.38, 0.06, 0.08, 0.32], [0.07, 0.13, 0.1, 0.42]]) {
    const flame = new THREE.LatheGeometry([[0, 0], [0.75, 0.06], [1, 0.2], [0.86, 0.38], [0.5, 0.62], [0.2, 0.84], [0, 1]].map(([x, y]) => new THREE.Vector2(x * r, y * h)), 9);
    const p = flame.attributes.position;
    for (let i = 0; i < p.count; i++) { // tongues lean and curl toward the tip
      const t = p.getY(i) / h;
      p.setX(i, p.getX(i) * 1.35 + Math.sin(t * 4.2 + dx * 9) * 0.1 * t);
    }
    flame.computeVertexNormals();
    push('flame', flame, [hx + dx, 1.02, hz + dz], [rng() * 0.16 - 0.08, rng() * 3, rng() * 0.2 - 0.1]);
  }

  // --- anvil on its block ---
  const ax = -0.45; const az = 3.15;
  box('stone', [0.95, 0.62, 0.7], [ax, FLOOR + 0.31, az], [0, 0.12, 0]);
  const top = FLOOR + 0.62;
  box('iron', [0.5, 0.1, 0.34], [ax, top + 0.05, az]);
  box('iron', [0.26, 0.16, 0.2], [ax, top + 0.17, az]);
  box('steel', [0.68, 0.17, 0.26], [ax, top + 0.33, az]);
  push('steel', new THREE.ConeGeometry(0.115, 0.42, 10), [ax + 0.55, top + 0.34, az], [0, 0, -Math.PI / 2]);
  box('timber', [0.42, 0.035, 0.035], [ax - 0.06, top + 0.44, az + 0.05], [0, 0.5, 0]);
  box('iron', [0.09, 0.09, 0.19], [ax + 0.12, top + 0.46, az - 0.05], [0, 0.5, 0]);

  // --- swords: point down, leaning on a rack ---
  function sword(x, y, z, lean, length = 1.15) {
    const at = (h, off = 0) => [x, y + Math.cos(lean) * h - Math.sin(lean) * off, z - Math.sin(lean) * h - Math.cos(lean) * off];
    box('steel', [0.062, length, 0.014], at(length / 2), [-lean, 0, 0]);
    box('iron', [0.25, 0.035, 0.045], at(length + 0.02), [-lean, 0, 0]);
    box('timber', [0.034, 0.2, 0.034], at(length + 0.14), [-lean, 0, 0]);
    push('brass', new THREE.IcosahedronGeometry(0.032, 1), at(length + 0.26));
  }
  const rackZ = 3.55;
  for (const x of [1.4, 3.2]) {
    beam([x, FLOOR, rackZ + 0.2], [x, 1.62, rackZ - 0.18], 0.1, 0.1);
    beam([x, FLOOR, rackZ - 0.5], [x, 1.3, rackZ - 0.12], 0.08, 0.08);
  }
  box('timber', [2.0, 0.09, 0.09], [2.3, 1.18, rackZ - 0.13]);
  box('timber', [2.0, 0.12, 0.22], [2.3, 0.3, rackZ + 0.16]);
  for (let i = 0; i < 8; i++) sword(1.58 + i * 0.205, 0.36, rackZ + 0.17, 0.235, 1.05 + rng() * 0.14);

  // --- tools, chains and stock along the back wall ---
  for (let i = 0; i < 9; i++) {
    const x = -0.1 + i * 0.36; const h = 0.5 + rng() * 0.45;
    box('iron', [0.03, h, 0.03], [x, 2.72 - h / 2, WORK_WALL + 0.22]);
    if (i % 3 === 0) box('iron', [0.16, 0.1, 0.07], [x, 2.7 - h, WORK_WALL + 0.22]);
    else if (i % 3 === 1) push('iron', new THREE.TorusGeometry(0.07, 0.014, 5, 10), [x, 2.66 - h, WORK_WALL + 0.22]);
    else beam([x - 0.05, 2.72 - h, WORK_WALL + 0.22], [x + 0.06, 2.5 - h, WORK_WALL + 0.22], 0.025, 0.025, 'iron');
  }
  box('plank', [2.6, 0.08, 0.6], [2.1, 0.92, WORK_WALL + 0.42]);
  for (const x of [0.95, 3.25]) box('timber', [0.12, 0.82, 0.5], [x, 0.5, WORK_WALL + 0.42]);
  for (let i = 0; i < 5; i++) box('steel', [0.42, 0.06, 0.12], [1.5 + (i % 3) * 0.14, 1.0 + Math.floor(i / 3) * 0.065, WORK_WALL + 0.35 + (i % 2) * 0.16], [0, 0.1 * i, 0]);
  for (let i = 0; i < 5; i++) beam([-3.45, FLOOR, 1.2 + i * 0.17], [-3.7, 2.05 + (i % 2) * 0.12, 1.3 + i * 0.17], 0.035, 0.035, i % 2 ? 'iron' : 'timber');

  // --- tubs, barrels and lanterns ---
  function tub(x, z, r, h, rods = 0) {
    cylinder('barrel', r, r * 0.86, h, [x, FLOOR + h / 2, z], 14);
    for (const t of [0.2, 0.8]) push('iron', new THREE.CylinderGeometry(r * (0.875 + t * 0.14), r * (0.87 + t * 0.14), 0.04, 14, 1, true), [x, FLOOR + h * t, z]);
    cylinder('soot', r * 0.9, r * 0.9, 0.01, [x, FLOOR + h + 0.006, z], 14);
    for (let i = 0; i < rods; i++) {
      const a = (i / rods) * Math.PI * 2;
      beam([x + Math.cos(a) * r * 0.4, FLOOR + h * 0.5, z + Math.sin(a) * r * 0.4], [x + Math.cos(a) * r * 0.85, FLOOR + h + 0.35 + rng() * 0.25, z + Math.sin(a) * r * 0.85], 0.03, 0.03, 'iron');
    }
  }
  tub(-1.45, 3.35, 0.32, 0.5);
  tub(-2.75, 2.75, 0.3, 0.72, 8);
  tub(0.75, 3.35, 0.17, 0.3);
  barrel(3.55, 5.05); barrel(4.1, 4.55, 0.8);
  for (const [x, z] of [[-3.05, postZ - 0.1], [0.3, 2.75], [3.0, postZ - 0.1]]) lantern(x, LEAN.edgeY - 0.72, z);

  // --- coal cart at the left end ---
  const cx = -4.35; const cz = 5.5;
  box('plank', [1.5, 0.07, 0.85], [cx, 0.62, cz]);
  for (const s of [-1, 1]) {
    box('plank', [1.5, 0.36, 0.06], [cx, 0.8, cz + s * 0.42]);
    box('plank', [0.06, 0.36, 0.85], [cx + s * 0.73, 0.8, cz]);
    beam([cx + 0.7, 0.62, cz + s * 0.3], [cx + 1.75, 0.34, cz + s * 0.26], 0.07, 0.07);
    const wz = cz + s * 0.53;
    push('timber', new THREE.TorusGeometry(0.44, 0.05, 6, 22), [cx, 0.48, wz]);
    push('iron', new THREE.TorusGeometry(0.485, 0.018, 5, 22), [cx, 0.48, wz]);
    for (let i = 0; i < 4; i++) box('timber', [0.86, 0.045, 0.045], [cx, 0.48, wz], [0, 0, (i * Math.PI) / 4]);
    push('timber', new THREE.CylinderGeometry(0.09, 0.09, 0.14, 10), [cx, 0.48, wz], [Math.PI / 2, 0, 0]);
  }
  box('iron', [0.06, 0.06, 1.1], [cx, 0.48, cz]);
  for (let i = 0; i < 46; i++) push('soot', new THREE.IcosahedronGeometry(0.08 + rng() * 0.07, 0), [cx + (rng() - 0.5) * 1.28, 0.88 + rng() * 0.16, cz + (rng() - 0.5) * 0.68], [rng() * 3, rng() * 3, 0]);

  // --- banner and name board ---
  banner(3.3, 6.0, FRONT + 0.8, 0.85, 1.6);
  const signZ = postZ + 0.24; // in front of the knee braces
  box('plank', [2.3, 0.58, 0.08], [2.3, 2.6, signZ]);
  for (const x of [1.4, 3.2]) box('iron', [0.025, 0.2, 0.025], [x, 2.94, signZ]);
  push('sign', new THREE.PlaneGeometry(2.22, 0.51), [2.3, 2.6, signZ + 0.045]);
  const sign = signMaterial([['黑鐵鑄兵坊', `700 78px ${SERIF}`, 64], ['BLACK-IRON SMITHY', `600 27px ${SERIF}`, 121]],
    { background: '#24211f', ink: '#d9c7a0', border: '#6d6255', width: 640, height: 146 });

  const root = kit.build('black_iron_smithy', material, { sign });
  root.add(warmLight([hx, 1.75, hz + 0.9], { intensity: 13, distance: 9, colour: 0xff8038 }));
  return root;
}
