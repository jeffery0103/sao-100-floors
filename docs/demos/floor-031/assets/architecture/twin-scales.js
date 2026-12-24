/**
 * Twin-Scales Sundries (雙秤雜貨鋪), built in code from the right half of
 * floors/floor-031/assets/general-store-black-iron-forge.jpeg.
 *
 * Local frame: metres, +Y up, ground at y = 0. +Z is the shopfront, facing the plaza.
 * Visible in the picture: the stall, awning and part of the upper front wall.
 * The roof, the sides, the back and the door are inferred. The name board and price board are added.
 */
import * as THREE from 'three';
import { createBuilder, signMaterial, warmLight, SERIF } from './building-kit.js';

const BODY = { w: 6.9, d: 5.9, z: 0 };
const FRONT = BODY.d / 2;
const SHOP_WALL = 1.55;            // recessed ground-floor wall behind the counter
const GROUND_H = 3.3;
const EAVE_Y = 6.15;
const AWNING = { topY: 3.42, edgeY: 2.62, z: 4.75 };
const FLOOR = 0.12;

export function createTwinScales(material) {
  const kit = createBuilder(31033);
  const { rng, push, box, beam, cylinder, casement, doubleDoor, post, lantern, barrel, crate, bottle, banner, gable, gableRoof, frame } = kit;
  const back = -BODY.d / 2;
  const half = BODY.w / 2;

  // --- masses ---
  const groundD = SHOP_WALL - back;
  box('stone', [BODY.w, GROUND_H, groundD], [0, GROUND_H / 2, back + groundD / 2]);
  box('plaster', [BODY.w + 0.06, EAVE_Y - GROUND_H, BODY.d + 0.06], [0, (EAVE_Y + GROUND_H) / 2, 0]);
  box('timber', [BODY.w, 0.22, FRONT - SHOP_WALL], [0, GROUND_H - 0.12, (FRONT + SHOP_WALL) / 2]);
  box('stone', [BODY.w + 0.2, FLOOR, AWNING.z - SHOP_WALL + 0.1], [0, FLOOR / 2, (AWNING.z + SHOP_WALL + 0.1) / 2]);
  for (const side of [-1, 1]) gable(side * (half + 0.03), EAVE_Y, 0, BODY.d, 3.5, side);
  gableRoof({ w: BODY.w, d: BODY.d, eaveY: EAVE_Y, rise: 3.6, overhang: 0.5 });
  box('stone', [0.85, 3.2, 0.8], [2.3, EAVE_Y + 2.7, -0.7]);
  box('stone', [1.05, 0.18, 1.0], [2.3, EAVE_Y + 4.35, -0.7]);

  // --- upper storey: a wide lit window with a flower box, as in the picture ---
  const winY = 5.2;
  kit.onWall(BODY, 'front', (wall) => {
    frame(wall, BODY.w, GROUND_H, EAVE_Y, [-3.35, -2.3, -1.25, -0.6, 2.0, 3.35], { rail: 4.32, braces: [[2.1, 3.7, 3.25, 5.95]] });
    for (const x of [-0.07, 0.7, 1.47]) casement(wall, x, winY, 0.68, 1.15, 2, 3);
    casement(wall, -1.78, winY, 0.7, 1.05, 2, 3);
    wall.box('plank', [2.5, 0.28, 0.36], 0.7, 4.4, 0.3);
    for (let i = 0; i < 62; i++) {
      const x = 0.7 + (rng() - 0.5) * 2.5; const drop = rng();
      push('leaf', new THREE.IcosahedronGeometry(0.075 + rng() * 0.08, 0), [x, 4.62 - drop * drop * 0.62, FRONT + 0.32 + rng() * 0.22], [rng() * 3, rng() * 3, 0]);
    }
  });
  for (const side of ['left', 'right']) {
    kit.onWall(BODY, side, (wall) => {
      frame(wall, BODY.d, GROUND_H, EAVE_Y, [-2.85, -1, 1, 2.85], { braces: [[-2.75, 3.5, -1.1, 5.95], [2.75, 3.5, 1.1, 5.95]] });
      casement(wall, 0, winY - 0.1, 0.8, 1.15);
      wall.box('timber', [BODY.d * 0.6, 0.18, 0.14], 0, EAVE_Y + 1.35, 0.08);
      wall.box('timber', [0.19, 3.1, 0.13], 0, EAVE_Y + 1.55, 0.07);
    });
  }
  kit.onWall(BODY, 'back', (wall) => {
    frame(wall, BODY.w, GROUND_H, EAVE_Y, [-3.35, -1.1, 1.1, 3.35], { braces: [[-3.25, 3.5, -1.2, 5.95], [3.25, 3.5, 1.2, 5.95]] });
    casement(wall, 0, winY - 0.1, 0.8, 1.15);
    casement(wall, 1.7, 1.75, 1.0, 1.1);
  });

  // --- recessed shop wall: door on the left, stocked shelves behind the counter ---
  const shopWall = { w: BODY.w, d: groundD, z: back + groundD / 2 };
  kit.onWall(shopWall, 'front', (wall) => {
    for (const x of [-3.3, -1.35, 2.75, 3.3]) wall.box('timber', [0.2, GROUND_H, 0.15], x, GROUND_H / 2, 0.07);
    wall.box('timber', [BODY.w, 0.2, 0.16], 0, 2.78, 0.08);
    doubleDoor(wall, -2.35);
    wall.box('plank', [3.9, 2.55, 0.05], 0.7, 1.4, 0.03);
  });
  const shelfX = 0.75; const shelfW = 2.9; const shelfZ = SHOP_WALL + 0.24;
  for (const s of [-1, 1]) box('timber', [0.09, 1.75, 0.36], [shelfX + s * shelfW * 0.5, 1.85, shelfZ]);
  for (let row = 0; row < 3; row++) {
    const y = 1.22 + row * 0.5;
    box('plank', [shelfW, 0.05, 0.36], [shelfX, y, shelfZ]);
    for (let i = 0; i < 9; i++) bottle(shelfX - 1.25 + i * 0.31 + (rng() - 0.5) * 0.06, y + 0.025, shelfZ + (rng() - 0.5) * 0.1, 1.1 + rng() * 0.35, Math.floor(rng() * 5));
  }

  // --- counter ---
  const cz = 3.55;
  box('plank', [3.7, 0.09, 0.78], [0.85, 0.98, cz]);
  box('timber', [3.6, 0.12, 0.08], [0.85, 0.86, cz + 0.32]);
  for (const x of [-0.85, 0.85, 2.55]) for (const s of [-1, 1]) box('timber', [0.12, 0.82, 0.12], [x, FLOOR + 0.41, cz + s * 0.3]);
  box('plank', [3.4, 0.05, 0.6], [0.85, 0.34, cz]);
  for (let i = 0; i < 9; i++) bottle(-0.7 + i * 0.27, 1.025, cz + 0.12 + (i % 2) * 0.13, 1.25 + rng() * 0.4, [0, 4, 1, 4, 2, 3, 1, 0, 2][i]);
  for (let i = 0; i < 4; i++) box('plank', [0.36, 0.1, 0.28], [2.0 + (i % 2) * 0.4, 1.075, cz - 0.16 + Math.floor(i / 2) * 0.32]);
  for (let i = 0; i < 14; i++) push(i % 3 ? 'rope' : 'leaf', new THREE.IcosahedronGeometry(0.05, 0), [1.9 + rng() * 0.6, 1.14, cz - 0.24 + rng() * 0.5]);
  for (const x of [-0.45, 0.3, 1.1, 1.85]) crate(x, 0.365, cz, 0.42, rng() * 0.2 - 0.1);

  // --- canvas awning: sags between the rafters, with a short hanging valance ---
  {
    const cols = 24; const rows = 8; const width = BODY.w + 0.5;
    const g = new THREE.PlaneGeometry(1, 1, cols, rows + 1);
    const p = g.attributes.position; const uv = g.attributes.uv;
    for (let r = 0; r <= rows + 1; r++) for (let c = 0; c <= cols; c++) {
      const i = r * (cols + 1) + c;
      const u = c / cols; const t = Math.min(r / rows, 1);
      const x = (u - 0.5) * width;
      const sag = Math.sin(t * Math.PI) * 0.1 + Math.abs(Math.sin(u * Math.PI * 4)) * 0.07 * t;
      const valance = r > rows ? 0.2 + Math.abs(Math.sin(u * Math.PI * 12)) * 0.07 : 0;
      p.setXYZ(i, x, AWNING.topY + (AWNING.edgeY - AWNING.topY) * t - sag - valance, FRONT + 0.1 + (AWNING.z - FRONT - 0.1) * t);
      uv.setXY(i, x / 2, (t * 2 + valance) / 2);
    }
    g.computeVertexNormals();
    push('canvas', g);
  }
  const postZ = AWNING.z - 0.18;
  beam([-half - 0.2, AWNING.edgeY - 0.2, postZ], [half + 0.2, AWNING.edgeY - 0.2, postZ], 0.16, 0.16);
  for (const x of [-3.35, -1.2, 1.1, 3.35]) beam([x, AWNING.topY - 0.26, FRONT], [x, AWNING.edgeY - 0.2, postZ], 0.1, 0.09);
  for (const [x, dirs] of [[-3.35, [[1, 0]]], [3.35, [[-1, 0]]]]) {
    post(x, postZ, dirs, AWNING.edgeY - 0.1);
    box('timber', [0.26, GROUND_H, 0.26], [x, GROUND_H / 2, FRONT - 0.14]);
  }

  // --- twin scales: the shop's emblem, hung at the near corner ---
  const sx = 2.55; const sy = 2.12; const sz = postZ;
  box('iron', [0.03, 0.3, 0.03], [sx, sy + 0.12, sz]);
  box('brass', [0.86, 0.04, 0.04], [sx, sy, sz], [0, 0, 0.05]);
  push('brass', new THREE.IcosahedronGeometry(0.055, 1), [sx, sy, sz]);
  for (const s of [-1, 1]) {
    const px = sx + s * 0.4; const py = sy + s * 0.02;
    for (const [dx, dz] of [[-0.15, 0], [0.15, 0], [0, 0.15]]) beam([px, py, sz], [px + dx, py - 0.42, sz + dz], 0.012, 0.012, 'iron');
    push('brass', new THREE.LatheGeometry([[0, 0], [0.1, 0.012], [0.18, 0.06]].map((q) => new THREE.Vector2(...q)), 14), [px, py - 0.47, sz]);
  }
  bottle(sx - 0.4, sy - 0.48, sz, 0.9, 2);

  // --- crates, barrels, rope and bags in front ---
  crate(1.75, 0, 5.2, 0.72, 0.08);
  crate(3.45, 0, 5.3, 0.62, -0.12); barrel(3.45, 4.98 - 1.1, 0.95);
  crate(-2.6, 0, 5.15, 0.6, 0.1); crate(-2.6, 0.6, 5.12, 0.46, -0.2); crate(-1.9, 0, 5.2, 0.5, -0.1);
  barrel(-3.35, 5.25); barrel(-4.0, 4.85, 0.9); barrel(-3.7, 4.1, 0.85);
  for (let i = 0; i < 6; i++) push('rope', new THREE.TorusGeometry(0.27 - (i % 2) * 0.015, 0.026, 5, 20), [3.45, 0.66 + i * 0.045, 5.3], [Math.PI / 2, 0, i]);
  for (const [x, y] of [[-1.0, 2.35], [-1.0, 1.75], [2.5, 2.3]]) {
    box('barrel', [0.3, 0.36, 0.14], [x, y, SHOP_WALL + 0.16]);
    box('barrel', [0.32, 0.14, 0.17], [x, y + 0.13, SHOP_WALL + 0.17]);
  }
  for (let i = 0; i < 5; i++) cylinder('leaf', 0.03, 0.09, 0.32, [-0.55 + i * 0.62, 2.62, FRONT - 0.5], 6); // drying herbs
  lantern(2.0, 2.0, postZ - 0.55); lantern(-1.9, 2.05, postZ - 0.55);

  // --- banner, name board and price board ---
  banner(3.2, 5.75, FRONT + 0.75, 0.8, 1.55);
  box('plank', [3.0, 0.6, 0.08], [-0.6, 3.76, FRONT + 0.2]);
  push('sign', new THREE.PlaneGeometry(2.92, 0.53), [-0.6, 3.76, FRONT + 0.245]);
  const boardAt = [0.35, 0.62, 5.0];
  box('timber', [0.74, 1.0, 0.05], boardAt, [-0.18, 0, 0]);
  push('prices', new THREE.PlaneGeometry(0.64, 0.88), [boardAt[0], boardAt[1] + 0.006, boardAt[2] + 0.032], [-0.18, 0, 0]);
  beam([0.35, 0.95, 4.92], [0.35, 0.1, 4.68], 0.05, 0.05);

  const sign = signMaterial([['雙秤雜貨鋪', `700 78px ${SERIF}`, 58], ['TWIN-SCALES SUNDRIES', `600 26px ${SERIF}`, 114]],
    { background: '#3b2f22', ink: '#e4cf9a', border: '#9a7c46', width: 720, height: 134 });
  const prices = signMaterial(
    [['回復結晶 1,600', `500 42px ${SERIF}`, 90], ['淨化結晶 1,400', `500 42px ${SERIF}`, 180], ['轉移結晶 5,000', `500 42px ${SERIF}`, 270], ['解毒藥水 400', `500 42px ${SERIF}`, 360], ['磨刀石 250', `500 42px ${SERIF}`, 445]],
    { background: '#1d2321', ink: '#d9ddd6', border: '#2c3431', width: 372, height: 512 });

  const root = kit.build('twin_scales', material, { sign, prices });
  root.add(warmLight([1.0, 2.15, 3.3], { intensity: 9, distance: 7 }));
  return root;
}
