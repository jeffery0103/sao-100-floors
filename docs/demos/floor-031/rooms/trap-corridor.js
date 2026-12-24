/**
 * Trap Corridor (雙徽要塞：機關走廊): the gate passage from the middle ward to the Twin-Crest Sanctum. A room of interiors.js.
 * Nine vaulted bays with raised grilles under the arches, winches in the niches, arrow slits, vents and iron plates in the floor.
 * README of the floor, act 3: hidden crossbows and mixed poison smoke (route 1), the barricade of the frenzied guard (route 2).
 * The traps run on a fixed clock. Whoever is hit goes back to the last safe bay; there is no damage here, because the page has no
 * hit points yet. The red marks on the floor are Shen Shuang's intelligence: the walking player sees them only on the side of Order.
 * Units: metres. One walks from z = +28 to z = -34.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../assets/architecture/building-kit.js';
import { armourStand, hangBanner, sheet, shieldPart } from './interiors.js';
import { archDoor, archPanel, bars, brazier, chain, drum, move, torch, voussoirs, weaponRack } from '../assets/architecture/stonework.js';

const HALF = 3.9; const BAY = 7; const BAYS = 9; const FROM = 28; const TO = FROM - BAY * BAYS;
const PIER = 0.7; const SPRING = 4.3; const WALL = 6.6; const RISE = 2.2;       // depth of the pillars; feet of arches and vault
const SLIT = 2.15;                                                               // arrow slits, metres from the middle of a bay
const RAISED = 4.95;                                                             // lower edge of a raised grille
const middle = (bay) => FROM - BAY * (bay + 0.5);

/** `at`: seconds this trap is ahead of the first of its kind. side: the wall the bolts leave. */
const TRAPS = [
  { kind: 'bolts', z: middle(1) + SLIT, side: -1, at: 0 }, { kind: 'spikes', x: 0, z: middle(1), at: 0 }, { kind: 'bolts', z: middle(1) - SLIT, side: 1, at: 1.6 }, { kind: 'gate', z: 14, at: 0 },
  { kind: 'gate', z: 7, at: 2.6 }, { kind: 'gas', x: -2.5, z: middle(3) + SLIT, at: 0 }, { kind: 'spikes', x: 0, z: middle(3), at: 1.4 }, { kind: 'gas', x: 2.5, z: middle(3) - SLIT, at: 2.6 },
  { kind: 'gate', z: -7, at: 1.2 }, { kind: 'bolts', z: middle(5) + SLIT, side: 1, at: 0.8 }, { kind: 'spikes', x: 0, z: middle(5), at: 2.6 }, { kind: 'bolts', z: middle(5) - SLIT, side: -1, at: 2.4 }, { kind: 'gate', z: -14, at: 3.8 },
  { kind: 'gate', z: -21, at: 0.6 }, { kind: 'gas', x: 2.5, z: middle(7) + SLIT, at: 1.3 }, { kind: 'spikes', x: 0, z: middle(7), at: 0.7 }, { kind: 'gas', x: -2.5, z: middle(7) - SLIT, at: 3.9 }, { kind: 'gate', z: -28, at: 3.2 },
];
const CLOCK = { bolts: { period: 4.2, warn: 1.2, hit: 0.35 }, gas: { period: 5.2, warn: 1, hit: 2.1 }, gate: { period: 5.4, warn: 1.1, hit: 0.8 }, spikes: { period: 4.4, warn: 0.9, hit: 1 } };
const BAND = 0.55; const CLOUD = 1.75; const PLATE = { x: 1.15, z: 0.85 };
const BOLT_HEIGHTS = [1.35, 1.75, 2.15, 2.55];
/** Bays where nothing can hit; `z` of the spot to go back to. */
const SAFE = [0, 2, 4, 6, 8].map((bay) => ({ from: middle(bay) + 2.6 + (bay ? 0 : 9), to: middle(bay) - 2.6 - (bay === 8 ? 9 : 0), z: middle(bay) }));
const LEVER = { x: HALF - 1, z: middle(8) };

/** What a trap does at time t: warn 0..1 before it goes off, hit 0..1 while it is dangerous (otherwise 0). */
export function trapPhase({ kind, at }, t) {
  const { period, warn, hit } = CLOCK[kind]; const left = period - ((t + at) % period);
  if (left <= hit) return { warn: 1, hit: 1 - left / hit || 1e-6 };
  return { warn: left <= hit + warn ? 1 - (left - hit) / warn : 0, hit: 0 };
}
export function caught(trap, { x, z }) {
  if (trap.kind === 'gas') return Math.hypot(x - trap.x, z - trap.z) < CLOUD;
  if (trap.kind === 'spikes') return Math.abs(x - trap.x) < PLATE.x + 0.1 && Math.abs(z - trap.z) < PLATE.z + 0.1;
  return Math.abs(z - trap.z) < BAND;
}

function stakes(kit, x0, x1, z, seed) {   // cheval de frise with shields tied to it
  const y = 0; const rng = mulberry32(seed);
  kit.beam([x0, y + 0.75, z], [x1, y + 0.75, z], 0.2, 0.2);
  for (let x = x0 + 0.2; x < x1; x += 0.42) for (const s of [-1, 1]) kit.beam([x, y - 0.02, z - s * 0.55], [x + (rng() - 0.5) * 0.2, y + 1.55 + rng() * 0.25, z + s * 0.6], 0.09, 0.09);
  for (let x = x0 + 0.6; x < x1 - 0.3; x += 1.15) shieldPart(kit, [x, y + 0.75, z + 0.62], [-0.15, 0, (rng() - 0.5) * 0.3], 1.05);
}

/** Hand winch for a grille, in a niche: seen from +z, standing at y = 0. */
function winch(kit) {
  for (const s of [-1, 1]) { kit.box('iron', [0.1, 0.95, 0.5], [s * 0.56, 0.47, 0]); kit.push('iron', new THREE.CylinderGeometry(0.4, 0.4, 0.07, 16).rotateZ(Math.PI / 2), [s * 0.44, 0.62, 0.02]); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; kit.box('iron', [0.08, 0.1, 0.09], [0.44, 0.62 + Math.cos(a) * 0.43, 0.02 + Math.sin(a) * 0.43], [a, 0, 0]); }
  kit.push('timber', new THREE.CylinderGeometry(0.2, 0.2, 0.8, 12).rotateZ(Math.PI / 2), [0, 0.62, 0.02]);
  for (let i = 0; i < 5; i++) kit.push('iron', new THREE.TorusGeometry(0.215, 0.03, 4, 12).rotateY(Math.PI / 2), [-0.2 + i * 0.1, 0.62, 0.02]);
  chain(kit, [0.05, 0.8, 0.05], [0.05, 2.1, -0.12], 0.02, 0.12); chain(kit, [-0.42, 0.95, -0.2], [-0.42, 2.1, -0.2], 0.02, 0.1);
}

function draw(kit) {
  sheet(kit, 'paving', 1, 1, (u, v) => [(u - 0.5) * 2 * HALF, 0, FROM + (TO - FROM) * v], (u, v) => [(u * 2 * HALF) / 4, ((TO - FROM) * v) / 4]);
  sheet(kit, 'vault', 18, 1, (u, v) => { const x = u * 2 - 1; return [x * (HALF + 0.1), WALL - 0.05 + RISE * Math.sqrt(Math.max(0, 1 - x * x)), FROM + (TO - FROM) * v]; }, (u, v) => [((TO - FROM) * v) / 2.6, (u * 10.4) / 2.6]);
  const dark = (w, h, x, y, z) => kit.box('soot', [w, h, 0.06], [x, y, z]);
  for (let bay = 0; bay < BAYS; bay++) for (const side of [-1, 1]) kit.within(move(side * HALF, 0, middle(bay), (-side * Math.PI) / 2), () => {
    // the wall: a window high up, a niche with a winch, an arrow slit on either side of it
    kit.within(move(0, 0, -0.4), () => archPanel(kit, 'stone', BAY, WALL, 0.8, [{ x: 0, y: 4.45, w: 1.15, h: 1.95 }, { x: 0, y: 0.85, w: 1.7, h: 2.25 }, { x: -SLIT, y: 1.15, w: 0.34, h: 1.75 }, { x: SLIT, y: 1.15, w: 0.34, h: 1.75 }]));
    kit.box('daylight', [1.3, 2.1, 0.04], [0, 5.45, -0.42]); for (const x of [-0.19, 0.19]) kit.box('iron', [0.045, 1.9, 0.045], [x, 5.4, -0.3]);
    kit.box('stone', [1.75, 0.18, 0.34], [0, 4.4, 0.05]);
    // niche
    dark(2, 2.6, 0, 1.95, -1.3); for (const s of [-1, 1]) kit.box('stone', [0.2, 2.6, 0.6], [s * 0.95, 1.95, -1.05]); kit.box('stone', [2, 0.2, 1.3], [0, 0.76, -0.66]); kit.box('stone', [2, 0.2, 0.6], [0, 3.15, -1.05]);
    kit.box('stone', [2.15, 0.5, 0.14], [0, 3.22, 0.05]); kit.box('stone', [2.1, 0.22, 0.3], [0, 0.82, 0.1]); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) kit.box('stone', [0.2 + (i % 2) * 0.1, 0.5, 0.1], [s * 0.98, 1.2 + i * 0.52, 0.03]);
    kit.within(move(0.05 * side, 0.86, -0.62), () => winch(kit));
    // slits between iron plates
    for (const s of [-1, 1]) {
      dark(0.5, 1.9, s * SLIT, 2, -0.55);
      for (const y of [1.0, 3.0]) { kit.box('copper', [0.92, 0.26, 0.07], [s * SLIT, y, 0.04]); for (const x of [-0.36, 0.36]) kit.push('iron', new THREE.IcosahedronGeometry(0.035, 0), [s * SLIT + x, y, 0.09]); }
      for (const x of [-0.32, 0.32]) kit.box('stone', [0.26, 1.75, 0.09], [s * SLIT + x, 2, 0.03]);
      kit.beam([s * 2.75, 4.55, 0], [s * 2.75, 4.6, 0.5], 0.07, 0.07, 'iron'); kit.beam([s * 2.75, 4.2, 0.02], [s * 2.75, 4.58, 0.42], 0.05, 0.05, 'iron'); kit.push('iron', new THREE.TorusGeometry(0.09, 0.02, 5, 10), [s * 2.75, 4.48, 0.48]);
    }
    // battered foot, mouldings
    for (let i = 0; i < 5; i++) kit.box('stone', [BAY / 5 - 0.015, 0.62, 0.42], [-BAY / 2 + ((i + 0.5) * BAY) / 5, 0.3, 0.13 + (kit.rng() - 0.5) * 0.03]);
    kit.box('stone', [BAY, 0.14, 0.26], [0, 0.66, 0.09], [0.25, 0, 0]);
    kit.box('stone', [BAY, 0.2, 0.24], [0, 3.98, 0.1]); kit.box('stone', [BAY, 0.1, 0.16], [0, 3.84, 0.06]); kit.box('stone', [BAY, 0.2, 0.3], [0, WALL - 0.05, 0.1]);
    // vent in the foot of the wall and the grate before it, under the slit further in
    const v = -side * -SLIT * (bay % 2 ? 1 : -1);
    dark(1.5, 0.46, v, 0.33, 0.335); for (const y of [0.09, 0.57]) kit.box('copper', [1.62, 0.08, 0.1], [v, y, 0.37]); for (const s of [-1, 1]) kit.box('copper', [0.08, 0.56, 0.1], [v + s * 0.78, 0.33, 0.37]);
    for (let i = 0; i < 11; i++) kit.box('iron', [0.035, 0.44, 0.04], [v - 0.68 + i * 0.136, 0.33, 0.37]);
    kit.box('soot', [1.5, 0.02, 0.7], [v, 0.012, 0.78]); for (let i = 0; i < 11; i++) kit.box('iron', [0.04, 0.04, 0.7], [v - 0.68 + i * 0.136, 0.025, 0.78]); for (const e of [0.43, 1.13]) kit.box('copper', [1.62, 0.045, 0.07], [v, 0.025, e]);
    if (bay % 2 || bay === 8) kit.within(move(-1.42 * side * -1, 3.0, 0), () => torch(kit));
  });
  // pillars and arches between the bays; the first and the last stand against the end walls
  for (let i = 0; i <= BAYS; i++) {
    const z = FROM - BAY * i; const r = HALF - PIER;
    for (const s of [-1, 1]) {
      kit.box('stone', [PIER + 0.2, 0.75, 1.5], [s * (HALF - PIER / 2 + 0.0), 0.37, z]); kit.box('stone', [PIER + 0.1, 0.18, 1.34], [s * (HALF - PIER / 2), 0.83, z]);
      kit.box('stone', [PIER, SPRING - 0.6, 1.1], [s * (HALF - PIER / 2), SPRING / 2 + 0.2, z]);
      kit.box('stone', [PIER + 0.12, 0.16, 1.24], [s * (HALF - PIER / 2), SPRING - 0.36, z]); kit.box('stone', [PIER + 0.26, 0.24, 1.42], [s * (HALF - PIER / 2), SPRING - 0.14, z]);
    }
    const shape = new THREE.Shape(); shape.moveTo(-r, SPRING); shape.absarc(0, SPRING, r, Math.PI, 0, true); for (const [x, y] of [[HALF + 0.2, SPRING], [HALF + 0.2, WALL], [HALF * 0.8, WALL + RISE * 0.75], [0, WALL + RISE + 0.1], [-HALF * 0.8, WALL + RISE * 0.75], [-HALF - 0.2, WALL], [-HALF - 0.2, SPRING]]) shape.lineTo(x, y);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, z - 0.45); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / 2.6, uv.getY(k) / 2.6); kit.push('stone', g);
    voussoirs(kit, 0, SPRING, z, r - 0.02, { thick: 0.5, depth: 1.02, count: 19 });
    if (i === 0 || i === BAYS) continue;
    for (const [x, y, k] of i % 3 === 1 ? [[2.05, 4.1, 1], [-1.7, 5, 0]] : i % 3 === 2 ? [[-2.2, 4.4, 0]] : [[1.4, 4.6, 1]]) { // chains of the grilles
      chain(kit, [x, SPRING + Math.sqrt(r * r - x * x), z + 0.62], [x, y, z + 0.62], 0, 0.15); if (k) { kit.box('iron', [0.24, 0.3, 0.24], [x, y - 0.2, z + 0.62]); kit.box('iron', [0.14, 0.1, 0.14], [x, y - 0.02, z + 0.62]); }
    }
  }
  // floor: a gutter down the middle, an iron plate in every bay
  for (let bay = 0; bay < BAYS; bay++) {
    const z = middle(bay); const [x0, z0] = [PLATE.x, PLATE.z];
    for (const s of [-1, 1]) { const at = z + s * (BAY / 4 + z0 / 2); const l = BAY / 2 - z0; kit.box('soot', [0.16, 0.012, l], [0, 0.008, at]); for (const e of [-1, 1]) kit.box('stone', [0.13, 0.04, l], [e * 0.16, 0.005, at]); }
    kit.box('copper', [x0 * 2, 0.03, z0 * 2], [0, 0.012, z]); kit.box('copper', [x0 * 1.3, 0.03, z0 * 1.25], [0, 0.026, z]);
    for (const s of [-1, 1]) { kit.box('iron', [x0 * 2 + 0.16, 0.05, 0.09], [0, 0.018, z + s * z0]); kit.box('iron', [0.09, 0.05, z0 * 2], [s * x0, 0.018, z]); for (const e of [-1, 1]) kit.push('iron', new THREE.IcosahedronGeometry(0.05, 0), [s * (x0 - 0.16), 0.03, z + e * (z0 - 0.16)]); }
  }
  for (const trap of TRAPS) if (trap.kind === 'spikes') for (let i = 0; i < 24; i++) kit.push('soot', new THREE.CircleGeometry(0.06, 6).rotateX(-Math.PI / 2), [trap.x - 0.9 + (i % 6) * 0.36, 0.045, trap.z - 0.6 + Math.floor(i / 6) * 0.4]);
  for (let i = 0; i < 26; i++) { const g = new THREE.IcosahedronGeometry(0.05 + kit.rng() ** 2 * 0.13, 0); g.scale(1.3, 0.6, 1); kit.push('stone', g, [(kit.rng() < 0.5 ? -1 : 1) * (2 + kit.rng() * 1.2), 0.03, FROM - 2 - kit.rng() * 60], [0, kit.rng() * 6, 0]); }
  for (const [x, z, a] of [[1.6, 20.2, 0.4], [-1.9, 14.8, 1.9], [2.1, 12.2, 2.6], [-1.2, -7.9, 0.9], [1.8, -15.2, 2.2]]) { kit.beam([x, 0.03, z], [x + Math.cos(a) * 0.7, 0.03, z + Math.sin(a) * 0.7], 0.025, 0.025); kit.box('cloth', [0.08, 0.05, 0.08], [x, 0.03, z]); }

  // entrance: the grille one came in under, gear of a patrol that did not make it
  kit.within(move(0, 0, FROM - 0.1, Math.PI), () => { archPanel(kit, 'stone', 2 * HALF + 0.4, WALL + RISE + 0.2, 0.5, [{ w: 3.6, h: 4.6 }]); dark(4.4, 5, 0, 2.4, -0.32); voussoirs(kit, 0, 2.8, 0.28, 1.8, { thick: 0.42, depth: 0.24, count: 13, jambs: 2.8 }); bars(kit, 3.6, 4.6, { y: 3.1, spikes: true }); });
  kit.within(move(-2.9, 0, 26.2, Math.PI / 2), () => weaponRack(kit, 'poles', 1.5)); kit.within(move(2.8, 0, 26.2, -Math.PI / 2), () => armourStand(kit));
  shieldPart(kit, [2.4, 0.12, 21.6], [-1.45, 0.5, 0], 1.1); shieldPart(kit, [-2.3, 0.12, 9.2], [-1.45, -0.8, 0], 1.1);
  // the guard's last line: a barricade one has to go round
  stakes(kit, -3.4, 0.5, -18.6, 5); kit.crate(-2.8, 0, -17.2, 0.8, 0.2); kit.crate(-1.9, 0, -17.3, 0.65, 0.5); kit.barrel(-2.9, -16.2, 0.95);
  // the doors of the sanctum, with their own grille
  kit.within(move(0, 0, TO + 0.1), () => {
    archPanel(kit, 'stone', 2 * HALF + 0.4, WALL + RISE + 0.2, 0.5, [{ w: 3.6, h: 5 }]); archDoor(kit, 3.6, 5); kit.box('plank', [3.9, 5.2, 0.06], [0, 2.55, -0.2]); voussoirs(kit, 0, 3.2, 0.3, 1.8, { thick: 0.5, depth: 0.3, count: 15 }); voussoirs(kit, 0, 3.2, 0.36, 2.35, { thick: 0.22, depth: 0.5, count: 17 });
    for (const s of [-1, 1]) { for (const [x, r] of [[2.05, 0.16], [2.5, 0.2]]) { drum(kit, r, r, 2.9, [s * x, 1.65, 0.42], { segments: 12, open: true }); kit.box('stone', [r * 2.8, 0.3, 0.5], [s * x, 0.15, 0.4]); kit.box('stone', [r * 2.9, 0.22, 0.5], [s * x, 3.15, 0.4]); } kit.within(move(s * 2.75, 5.9, 0.36), () => hangBanner(kit, 0.95, 2.3, s < 0 ? 0 : 1)); }
    kit.within(move(0, 0, 0.3), () => bars(kit, 3.4, 4.9, { y: 3.3, spikes: true }));
  });
  for (const s of [-1, 1]) brazier(kit, s * 2.75, 0, TO + 1.35, { size: 0.9 });
}

// ---------- the moving parts ----------

/** Daylight from the windows on the right: beams in the dusty air and bright patches on the floor. */
function daylight() {
  const beam = []; const at = []; const patch = []; const soft = []; const [dx, dz] = [-5.4, 1.5]; const drop = 5.4;
  const quad = (list, uv, a, b, c, d) => { list.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
  const to = (y, z) => [HALF - 0.2 + (dx * y) / drop, 0, z + (dz * y) / drop];
  for (let bay = 0; bay < BAYS; bay++) {
    const z = middle(bay); const [low, high] = [4.55, 6.3];
    for (let i = 0; i < 6; i++) { const e = z - 0.5 + i * 0.2; quad(beam, at, [HALF - 0.2, low, e], [HALF - 0.2, high, e], to(high, e), to(low, e)); }
    for (let twice = 0; twice < 2; twice++) quad(patch, soft, ...[[low, z - 0.55], [high, z - 0.55], [high, z + 0.55], [low, z + 0.55]].map(([y, e]) => { const p = to(y, e); p[1] = 0.055 + twice * 0.002; return p; }));
  }
  const mesh = (name, list, uv, options, fragment) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const made = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `varying vec2 vAt; varying vec3 vPlace; void main() { vAt = uv; vPlace = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: `varying vec2 vAt; varying vec3 vPlace; void main() { ${fragment} }`, ...options }));
    made.name = name; made.renderOrder = 2; return made;
  };
  return [
    mesh('trap_beams', beam, at, { blending: THREE.AdditiveBlending }, 'float a = smoothstep(0.0, 0.3, vAt.x) * smoothstep(1.0, 0.7, vAt.x) * (1.0 - 0.75 * vAt.y); gl_FragColor = vec4(vec3(0.78, 0.88, 1.0) * a * 0.035, 1.0);'),
    mesh('trap_sun', patch, soft, { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor }, 'vec2 e = smoothstep(0.0, 0.12, vAt) * smoothstep(1.0, 0.88, vAt); float bar = 0.65 + 0.35 * smoothstep(0.03, 0.06, abs(abs(vAt.y - 0.5) - 0.17)); gl_FragColor = vec4(vec3(0.85, 0.93, 1.0) * e.x * e.y * bar, 1.0);'),
  ];
}

const PUFFS = 16;
function gasClouds(vents) {
  const rng = mulberry32(3177); const corner = []; const seed = []; const home = []; const index = [];
  vents.forEach(({ x, z }, v) => { for (let i = 0; i < PUFFS; i++) {
    const n = corner.length / 2; const s = [rng(), rng(), rng()];
    for (const c of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { corner.push(...c); seed.push(...s); home.push(x, 0, z, v); }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  } });
  const g = new THREE.BufferGeometry(); const put = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  put('position', new Array((corner.length / 2) * 3).fill(0), 3); put('corner', corner, 2); put('seed', seed, 3); put('home', home, 4); g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, -10), 30);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { clock: { value: 0 }, force: { value: vents.map(() => 0) } },
    vertexShader: `attribute vec2 corner; attribute vec3 seed; attribute vec4 home; uniform float clock; uniform float force[${vents.length}]; varying vec2 vAt; varying float vThick; varying float vSeed;
      void main() { float k = force[int(home.w + 0.5)]; float life = fract(clock * (0.32 + 0.2 * seed.z) + seed.x); float a = seed.y * 6.283 + life * 1.4; float r = (0.25 + 1.05 * life) * (0.35 + 0.65 * k);
        vec4 e = modelViewMatrix * vec4(home.xyz + vec3(cos(a) * r, 0.15 + life * (0.5 + 1.7 * k), sin(a) * r), 1.0); float turn = seed.x * 6.283 + life * (seed.y - 0.5) * 2.0;
        e.xy += mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * corner * (0.3 + 0.75 * life) * (0.5 + 0.5 * k); vAt = corner; vSeed = seed.x * 17.0; vThick = k * smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.55, 1.0, life)); gl_Position = vThick < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * e; }`,
    fragmentShader: `varying vec2 vAt; varying float vThick; varying float vSeed;
      void main() { float d = length(vAt); float swirl = 0.5 + 0.25 * sin(vAt.x * 5.0 + vSeed + 2.0 * sin(vAt.y * 4.0 + vSeed)) + 0.25 * sin(vAt.y * 6.0 - vSeed); float a = vThick * smoothstep(1.0, 0.25, d) * (0.35 + 0.65 * swirl) * 0.5;
        gl_FragColor = vec4(mix(vec3(0.12, 0.16, 0.05), vec3(0.42, 0.5, 0.17), swirl), a); }`,
  }));
  mesh.name = 'trap_gas'; mesh.renderOrder = 3;
  return mesh;
}

/** One grille, its lower edge at y = 0. */
function grilleGeometry() {
  const parts = []; const w = 2 * (HALF - PIER) - 0.1; const h = 4.6; const n = 15;
  for (let i = 0; i <= n; i++) { const x = -w / 2 + (w * i) / n; parts.push(new THREE.BoxGeometry(0.09, h, 0.09).translate(x, h / 2 + 0.25, 0), new THREE.ConeGeometry(0.075, 0.34, 4).rotateX(Math.PI).translate(x, 0.12, 0)); }
  for (let y = 0.55; y < h; y += 0.44) parts.push(new THREE.BoxGeometry(w, 0.075, 0.12).translate(0, y, 0));
  const g = mergeGeometries(parts); parts.forEach((part) => part.dispose()); return g;
}
/** Height of a grille above the floor: rattles, falls, is wound up again. */
function grilleHeight(trap, { warn, hit }, t) {
  if (hit > 0) return RAISED * Math.max(0, 1 - (hit * 3.2) ** 2);
  if (warn > 0) return RAISED - 0.05 * Math.abs(Math.sin(t * 38)) - 0.12 * warn;
  const { period } = CLOCK.gate; return RAISED * Math.min(1, ((t + trap.at) % period) / 2.2);
}

/** Traps of one visit. `track(position)` returns null or { kind, spot } when the visitor is hit; `things` can be used with F. */
function start(scene) {
  const own = []; const keep = (thing) => { own.push(thing); return thing; };
  const of = (kind) => TRAPS.filter((t) => t.kind === kind); const bolts = of('bolts'); const vents = of('gas'); const plates = of('spikes');
  const pool = (name, geometry, material, count) => { const mesh = new THREE.InstancedMesh(keep(geometry), keep(material), count); mesh.name = name; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 40); scene.add(mesh); own.push(mesh); return mesh; };
  const metal = (colour) => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55, metalness: 0.6 });
  const shafts = pool('trap_bolts', new THREE.CylinderGeometry(0.018, 0.018, 0.75, 5).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a7350, roughness: 0.6 }), bolts.length * BOLT_HEIGHTS.length * 2);
  const grilles = pool('trap_grilles', grilleGeometry(), metal(0x33291f), BAYS - 1);
  const spikes = pool('trap_spikes', new THREE.ConeGeometry(0.05, 0.95, 6).translate(0, 0.475, 0), metal(0x8d9196), plates.length * 24);
  const glow = (colour) => new THREE.MeshBasicMaterial({ color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const eyes = pool('trap_eyes', new THREE.BoxGeometry(0.04, 1.7, 0.3), glow(new THREE.Color(1.5, 0.16, 0.05)), bolts.length);
  const marks = pool('trap_marks', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glow(0xffffff), TRAPS.length); marks.setColorAt(0, new THREE.Color(0, 0, 0)); marks.renderOrder = 2;
  const gas = gasClouds(vents); own.push(gas.geometry, gas.material); scene.add(gas);
  for (const mesh of daylight()) { own.push(mesh.geometry, mesh.material); scene.add(mesh); }
  const handle = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.035, 0.045, 1.05, 8).translate(0, 0.5, 0)), keep(metal(0x4a4038))); handle.position.set(HALF + 0.35, 1.45, LEVER.z + 0.3); scene.add(handle);

  const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const p = new THREE.Vector3(); const size = new THREE.Vector3(); const red = new THREE.Color();
  const place = (mesh, i, x, y, z, sx = 1, sy = sx, sz = sx) => mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q, size.set(sx, sy, sz)));
  const force = vents.map(() => 0);
  let clock = 0; let armed = true; let intel = true; let last = SAFE[0]; let swing = 0;
  const phase = (trap) => (armed ? trapPhase(trap, clock) : { warn: 0, hit: 0 });

  function pose(dt) {
    let bolt = 0; let vent = 0; let plate = 0;
    TRAPS.forEach((trap, t) => {
      const now = phase(trap); const { warn, hit } = now; let area;
      if (trap.kind === 'bolts') {
        place(eyes, bolt, trap.side * (HALF + 0.3), 2, trap.z, warn > 0 ? 1 : 0);
        BOLT_HEIGHTS.forEach((h, i) => { for (const e of [0, 1]) { const run = Math.min(1, hit * 1.15 + e * 0.08); place(shafts, (bolt * BOLT_HEIGHTS.length + i) * 2 + e, trap.side * HALF * (1 - 2 * run), h - 0.45 * e * run, trap.z + (e - 0.5) * 0.2, hit > 0 && run < 1 ? 1 : 0); } });
        bolt += 1; area = [0, trap.z, 2 * HALF - 1, BAND * 2];
      } else if (trap.kind === 'gas') {
        const aim = hit > 0 ? 1 : warn > 0 ? 0.22 : 0;
        force[vent] += (aim - force[vent]) * Math.min(1, dt * (aim > force[vent] ? 7 : 2.4)); vent += 1; area = [trap.x, trap.z, CLOUD * 1.6, CLOUD * 1.8];
      } else if (trap.kind === 'spikes') {
        const rise = hit > 0 ? Math.min(1, hit * 8, (1 - hit) * 5) : warn > 0 ? 0.09 : 0;
        for (let i = 0; i < 24; i++) place(spikes, plate * 24 + i, trap.x - 0.9 + (i % 6) * 0.36, -0.96 + rise * 0.98, trap.z - 0.6 + Math.floor(i / 6) * 0.4, rise > 0 ? 1 : 0);
        plate += 1; area = [trap.x, trap.z, PLATE.x * 2, PLATE.z * 2];
      } else { const y = armed ? grilleHeight(trap, now, clock) : RAISED; place(grilles, (FROM - trap.z) / BAY - 1, 0, y, trap.z); area = [0, trap.z, 2 * (HALF - PIER), BAND * 2]; }
      place(marks, t, area[0], 0.07, area[1], area[2], 1, area[3]);
      marks.setColorAt(t, red.setRGB(0.75, 0.07, 0.03).multiplyScalar(intel ? (hit > 0 ? 0.17 : warn * 0.1) : 0));
    });
    for (let i = 0; i < BAYS - 1; i++) { const z = FROM - BAY * (i + 1); if (!TRAPS.some((trap) => trap.kind === 'gate' && trap.z === z)) place(grilles, i, 0, RAISED, z); }
    gas.material.uniforms.clock.value = clock; gas.material.uniforms.force.value = force;
    swing += ((armed ? -0.6 : 0.6) - swing) * Math.min(1, dt * 9); handle.rotation.x = swing;
    for (const mesh of [shafts, eyes, marks, grilles, spikes]) mesh.instanceMatrix.needsUpdate = true;
    marks.instanceColor.needsUpdate = true;
  }
  pose(1);
  return {
    update(dt) { clock += dt; pose(dt); },
    track(position) {
      const zone = SAFE.find(({ from, to }) => position.z <= from && position.z >= to);
      if (zone) { last = zone; return null; }
      const trap = TRAPS.find((t) => phase(t).hit > 0 && caught(t, position));
      return trap ? { kind: trap.kind, spot: { x: 1.8, y: 0, z: last.z } } : null;
    },
    /** Shen Shuang's marks on the floor. */
    setIntel(on) { intel = on; pose(0); },
    things: [{ ...LEVER, use: () => { armed = !armed; }, label: () => (armed ? { zh: '拉下拉桿：停止機關', en: 'Pull the lever: stop the traps' } : { zh: '推回拉桿：啟動機關', en: 'Push the lever back: start the traps' }) }],
    dispose() { for (const thing of own) thing.dispose(); },
  };
}

const between = (v, a, b) => Math.min(b, Math.max(a, v));
export const TRAP_CORRIDOR = {
  door: { x: 0, y: 0, z: 25.9 },
  ways: [{ x: 0, y: 0, z: TO + 1.7, yaw: 0, to: 'boss-sanctum' }],   // yaw: the way one faces on arriving here
  seed: 31134, draw, start, stone: 0x9b9fa3, fog: [0x1a2026, 0.015], sky: [0xb4c6d6, 0x57544f, 2.9], environment: 0.1,
  view: { position: [0.6, 2.3, 25], target: [0, 2.7, 8] },
  clamp(p) { p.set(between(p.x, -3, 3), between(p.y, 0.5, 6.8), between(p.z, TO + 1.2, 26.5)); },
  lamps: () => [1, 3, 5, 7, 8].flatMap((bay) => (bay === 8 ? [[0, 3.2, middle(8), 26]] : [[-2.7, 3.2, middle(bay) - 1.4, 12], [2.7, 3.2, middle(bay) + 1.4, 12]])).map(([x, y, z, k]) => ({ at: [x, y, z], intensity: k, distance: 13, colour: 0xffbd86 })),
};
export { SAFE, TRAPS };
