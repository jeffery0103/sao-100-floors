/**
 * Old Drain (舊排水道): the smugglers' way from the far arch of the black market to the Twin-Crest Sanctum. A room of interiors.js.
 * South to north: brick drain, abandoned cistern with the hidden cell, brick drain, control room with the sluice, and beyond it
 * the citadel's own masonry with steps up to the sanctum. After quests/quest-blackmarket-smuggle-tunnel.md; there is no picture of it.
 * What F does here is in drain-quest.js. Units: metres, floor at y = 0, one walks from z = +20 to z = -50.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hangBanner, sheet } from './interiors.js';
import { archDoor, archPanel, bars, chain, drum, move, rib, torch, voussoirs } from '../assets/architecture/stonework.js';

const FROM = 20; const TO = -50; const CHANNEL = 0.8;          // half width of the water
const GATE = { z: -35.35, w: 5.2, h: 4.5, up: 3.5 };
const LANDING = 1.6;                                           // height of the door to the sanctum
// Stretches of the tunnel: half width, height of the walls, rise of the vault above them.
const PARTS = [
  { id: 'drain', from: 20, to: -2, half: 3.6, spring: 1.9, rise: 2.3 }, { id: 'cistern', from: -2, to: -16, half: 8, spring: 3.2, rise: 3 },
  { id: 'drain', from: -16, to: -24, half: 3.6, spring: 1.9, rise: 2.3 }, { id: 'control', from: -24, to: -36, half: 6, spring: 3, rise: 3.2 },
  { id: 'citadel', from: -36, to: TO, half: 3.9, spring: 2.7, rise: 2.5 },
];

// Walls and barrel vault of one stretch, along z. The masonry keeps its real size.
export function tube(kit, { from, to, half, spring, rise }, material) {
  const n = 22; const points = [[-half, 0], [-half, spring]]; for (let i = 1; i < n; i++) { const a = Math.PI - (i / n) * Math.PI; points.push([Math.cos(a) * half, spring + Math.sin(a) * rise]); } points.push([half, spring], [half, 0]);
  const run = [0]; for (let i = 1; i < points.length; i++) run.push(run[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const last = points.length - 1; const tile = material === 'brick' ? 2 : 2.6;
  sheet(kit, material, last, 1, (u, v) => { const [x, y] = points[Math.round(u * last)]; return [x, y, from + (to - from) * v]; }, (u, v) => [((from - to) * v) / tile, run[Math.round(u * last)] / tile]);
}
export function hoop(kit, { half, spring, rise }, z, width = 0.4) {
  const r = half - 0.1; rib(kit, Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI; return new THREE.Vector3(Math.cos(a) * r, spring + Math.sin(a) * (rise - 0.1), z); }), width, width);
  for (const s of [-1, 1]) { kit.box('stone', [0.45, spring, width + 0.1], [s * (half - 0.15), spring / 2, z]); kit.box('stone', [0.6, 0.24, width + 0.25], [s * (half - 0.2), spring, z]); }
}
function bulkhead(kit, z, w, h, hole) {
  kit.within(move(0, 0, z), () => { archPanel(kit, 'stone', w, h, 0.7, [hole]); for (const side of [-1, 1]) voussoirs(kit, 0, hole.h - hole.w / 2, side * 0.38, hole.w / 2, { thick: 0.45, depth: 0.3, count: 15, jambs: hole.h - hole.w / 2 }); });
}
export const moss = (kit, x, z, size) => kit.push('leaf', new THREE.IcosahedronGeometry(size, 1).scale(1, 0.18, 1.5), [x, 0.02, z], [0, kit.rng() * 3, 0]);

function draw(kit) {
  const [first, cistern, second, control, citadel] = PARTS;
  for (const part of PARTS) tube(kit, part, part === citadel ? 'stone' : 'brick');
  for (let z = 17.8; z > -1; z -= 4.4) hoop(kit, first, z); for (const z of [-20]) hoop(kit, second, z); for (const z of [-30]) hoop(kit, control, z, 0.55); for (const z of [-40.5, -45.5]) hoop(kit, citadel, z);
  // ends of the stretches
  bulkhead(kit, FROM - 0.3, 9, 5.5, { w: 4.6, h: 4.1 }); kit.box('soot', [6, 5, 0.1], [0, 2.5, FROM + 0.8]);
  bulkhead(kit, -2, 17, 7, { w: 5, h: 3.9 }); bulkhead(kit, -16, 17, 7, { w: 5, h: 3.9 }); bulkhead(kit, -24, 13, 7, { w: 5, h: 3.9 }); bulkhead(kit, -36, 13, 7, { w: 4.8, h: 4.4 });
  // floor, kerbs and channel; the channel ends in the wall below the citadel's steps
  const end = -42; const length = FROM - end; const mid = (FROM + end) / 2;
  for (const { from, to, half } of PARTS) for (const s of [-1, 1]) { const stop = Math.max(to, end); sheet(kit, 'paving', 1, 1, (u, v) => [s * (CHANNEL + u * (half + 0.2 - CHANNEL)), 0, from + (stop - from) * v], (u, v) => [(u * (half - CHANNEL)) / 4, (from + (stop - from) * v) / 4], s > 0); }
  for (const s of [-1, 1]) { kit.box('stone', [0.3, 1.1, length], [s * (CHANNEL + 0.12), -0.5, mid]); const n = Math.round(length / 0.95); for (let i = 0; i < n; i++) kit.box('stone', [0.4, 0.12, 0.88], [s * (CHANNEL + 0.17), 0.04, end + (i + 0.5) * (length / n)]); }
  kit.box('soot', [1.8, 0.1, length], [0, -0.95, mid]); kit.box('stone', [2.4, 1.2, 0.5], [0, -0.55, end]); kit.within(move(0, -0.95, end + 0.28), () => bars(kit, 1.2, 0.8, { step: 0.2 }));
  for (const [z, d] of [[17, 3], [6, 2.4], [-4.4, 2.2], [-19.5, 2.4], [-25.6, 1.8], [-32.6, 3.2], [-38.4, 2.6]]) { for (let i = 0; i <= 8; i++) kit.box('iron', [0.05, 0.07, d], [-CHANNEL + (i * 2 * CHANNEL) / 8, 0.06, z]); for (let i = 0; i <= d * 4; i++) kit.box('iron', [2 * CHANNEL, 0.05, 0.05], [0, 0.05, z - d / 2 + i * 0.25]); }
  for (const z of [11.4, 1, -9, -14]) { for (let i = 0; i < 5; i++) kit.box('crate', [2.8, 0.08, 0.28], [(kit.rng() - 0.5) * 0.12, 0.17, z - 0.62 + i * 0.31], [0, (kit.rng() - 0.5) * 0.04, 0]); for (const x of [-1.1, 1.1]) kit.box('timber', [0.14, 0.12, 1.6], [x, 0.09, z]); }
  // rusty pipes along the drain, a leaking outlet in each stretch
  for (const { from, to, half } of [first, second]) { const l = from - to; kit.push('copper', new THREE.CylinderGeometry(0.17, 0.17, l, 10, 1, true).rotateX(Math.PI / 2), [-half + 0.45, 2.15, (from + to) / 2]); for (let z = from - 1.4; z > to; z -= 3) kit.push('copper', new THREE.CylinderGeometry(0.23, 0.23, 0.14, 10).rotateX(Math.PI / 2), [-half + 0.45, 2.15, z]); }
  for (const z of [8.9, 13.5, -21.8]) { kit.push('iron', new THREE.TorusGeometry(0.36, 0.09, 6, 14).rotateY(Math.PI / 2), [3.52, 0.95, z]); kit.push('soot', new THREE.CircleGeometry(0.34, 14).rotateY(-Math.PI / 2), [3.5, 0.95, z]); moss(kit, 3.2, z, 0.4); }
  for (let i = 0; i < 26; i++) { const z = 18 - i * 1.55; const part = PARTS.find((p) => z <= p.from && z > p.to); moss(kit, (i % 2 ? 1 : -1) * (part.half - 0.15), z, 0.18 + kit.rng() * 0.26); }
  for (const [x, z, yaw] of [[3.45, 15.6, -1], [-3.45, 6.8, 1], [3.45, 2.4, -1], [-3.45, -18, 1], [7.85, -4.2, -1], [5.85, -27, -1], [-5.85, -27, 1], [5.85, -33, -1], [-5.85, -33, 1], [3.75, -43, -1], [-3.75, -43, 1]]) kit.within(move(x, 2.1, z, (yaw * Math.PI) / 2), () => torch(kit));
  // smuggled goods on the way
  for (const [x, z, size, yaw] of [[2.9, 12.2, 0.8, 0.2], [2.95, 11.2, 0.65, -0.2], [-2.8, -0.2 + 3.2, 0.7, 0.3], [-5.2, -3.2, 0.9, 0.1], [-6.2, -3.3, 0.8, 0.4]]) kit.crate(x, 0, z, size, yaw);
  kit.crate(2.9, 0.8, 12.15, 0.5, 0.5); kit.barrel(-2.9, 14.6, 1); kit.barrel(-2.85, 13.7, 0.9); kit.barrel(-4.1, -3.4, 1); kit.barrel(2.9, -22.6, 0.95);

  // ---- cistern: pillars, a basin on the west side, the cell behind the east wall
  for (const x of [-3.7, 3.7]) for (const z of [-5.6, -12.4]) {
    drum(kit, 0.42, 0.46, 3.6, [x, 1.8, z], { segments: 14 }); kit.box('stone', [1.25, 0.4, 1.25], [x, 0.2, z]); kit.box('stone', [1.15, 0.35, 1.15], [x, 3.7, z]);
    kit.beam([x, 3.8, z], [x, 5.9, z], 0.5, 0.5, 'stone');
  }
  for (const x of [-3.7, 3.7]) rib(kit, Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return new THREE.Vector3(x, 3.85 + Math.sin(a) * 1.55, -9 + Math.cos(a) * 3.4); }), 0.45, 0.45);
  kit.box('stone', [0.45, 0.85, 7.4], [-4.75, 0.42, -9]); for (const z of [-5.3, -12.7]) kit.box('stone', [3.4, 0.85, 0.45], [-6.4, 0.42, z]); kit.box('stone', [0.62, 0.12, 7.6], [-4.75, 0.9, -9]);
  kit.within(move(-7.7, 1.7, -9, Math.PI / 2), () => { kit.box('stone', [1.5, 1.5, 0.5], [0, 0, 0]); kit.push('iron', new THREE.TorusGeometry(0.42, 0.1, 6, 16), [0, 0, 0.27]); kit.push('soot', new THREE.CircleGeometry(0.4, 16), [0, 0, 0.27]); });
  kit.within(move(6.5, 0, -9, -Math.PI / 2), () => {   // local +z looks into the cistern
    archPanel(kit, 'stone', 13, 5, 0.6, [{ w: 1.5, h: 2.6 }]); voussoirs(kit, 0, 1.85, 0.3, 0.75, { thick: 0.34, depth: 0.25, count: 9, jambs: 1.85 }); kit.box('soot', [2, 3, 0.1], [0, 1.4, -1.2]);
    kit.box('iron', [1.46, 1.42, 0.1], [0, 0.72, 0]); kit.box('iron', [1.46, 0.75, 0.1], [0, 2.18, 0]); for (const s of [-1, 1]) kit.box('iron', [0.45, 0.4, 0.1], [s * 0.5, 1.62, 0]);
    for (let i = 0; i < 4; i++) kit.box('steel', [0.035, 0.4, 0.035], [-0.2 + i * 0.133, 1.62, 0.02]);
    for (const y of [0.3, 1.15, 2.15]) { kit.box('iron', [1.46, 0.11, 0.07], [0, y, 0.07]); if (kit.detail) for (let i = 0; i < 6; i++) kit.push('steel', new THREE.IcosahedronGeometry(0.03, 0), [-0.6 + i * 0.24, y, 0.115]); }
    kit.box('iron', [0.5, 0.1, 0.1], [0.45, 0.92, 0.12]); kit.box('brass', [0.2, 0.24, 0.09], [0.48, 0.78, 0.14]);
  });
  // where the two guards were sitting a moment ago
  kit.within(move(4.9, 0, -6.1, 0.4), () => { kit.box('plank', [0.95, 0.07, 0.75], [0, 0.72, 0]); for (const x of [-0.38, 0.38]) for (const z of [-0.28, 0.28]) kit.box('timber', [0.08, 0.7, 0.08], [x, 0.35, z]); kit.within(move(0.2, 0.94, 0.1), () => kit.lantern(0, 0, 0)); for (const x of [-0.25, -0.12]) kit.box('canvas', [0.05, 0.05, 0.05], [x, 0.78, 0.12], [0, x * 9, 0]); drum(kit, 0.05, 0.045, 0.12, [-0.3, 0.82, -0.18], { segments: 8, material: 'barrel' }); });
  for (const [x, z] of [[4.2, -5.6], [5.6, -6.9]]) { drum(kit, 0.22, 0.2, 0.08, [x, 0.46, z], { segments: 10, material: 'barrel' }); for (let i = 0; i < 3; i++) kit.beam([x + Math.cos(i * 2.1) * 0.12, 0.43, z + Math.sin(i * 2.1) * 0.12], [x + Math.cos(i * 2.1) * 0.2, 0, z + Math.sin(i * 2.1) * 0.2], 0.05, 0.05); }

  // ---- control room: guides and headframe of the sluice, housings of the wheel and of the gears
  for (const s of [-1, 1]) { kit.box('iron', [0.34, 5.9, 0.5], [s * (GATE.w / 2 + 0.18), 2.95, GATE.z]); for (let y = 0.4; y < 5.6; y += 0.8) kit.box('steel', [0.4, 0.07, 0.54], [s * (GATE.w / 2 + 0.18), y, GATE.z]); }
  kit.box('timber', [7.4, 0.42, 0.6], [0, 5.35, GATE.z + 0.45]); for (const s of [-1, 1]) { kit.beam([s * 3.5, 5.2, GATE.z + 0.45], [s * 4.8, 3.7, GATE.z + 0.45], 0.26, 0.26); chain(kit, [s * 1.9, 5.2, GATE.z + 0.2], [s * 4.1, 2.6, GATE.z + 0.35], 0.15, 0.17); }
  kit.within(move(4.2, 0, -35.2), () => { kit.box('stone', [1.7, 0.4, 1], [0, 0.2, 0]); kit.box('iron', [1.1, 1.5, 0.45], [0, 1.1, -0.05]); kit.box('brass', [0.5, 0.2, 0.05], [0, 2.02, 0.12]); });
  kit.within(move(-4.2, 0, -35.2), () => { kit.box('stone', [2.6, 0.4, 0.9], [0, 0.2, 0]); for (const x of [-1.15, 1.15]) kit.box('iron', [0.2, 2.9, 0.3], [x, 1.7, 0]); kit.box('iron', [2.5, 0.2, 0.3], [0, 3.1, 0]); });
  kit.box('plank', [2.2, 0.08, 0.7], [4.6, 0.82, -25.4]); for (const x of [3.7, 5.5]) kit.box('timber', [0.1, 0.8, 0.6], [x, 0.4, -25.4]); kit.push('canvas', new THREE.PlaneGeometry(1.2, 0.5).rotateX(-Math.PI / 2), [4.4, 0.875, -25.4]); kit.within(move(5.3, 1.05, -25.4), () => kit.lantern(0, 0, 0));
  kit.barrel(-5.1, -25.4, 1); kit.barrel(-4.2, -25.2, 0.9); kit.crate(-5.2, 0, -26.7, 0.8, 0.2);

  // ---- below the citadel: the end of the drain, steps, the door to the sanctum
  const { half } = citadel; const foot = -43; const n = 8;
  kit.box('stone', [2 * half, 0.2, 1.4], [0, -0.1, -42.5]);
  for (let i = 0; i < n; i++) kit.box('stone', [2 * half, (LANDING * (i + 1)) / n, 0.36], [0, (LANDING * (i + 1)) / n / 2, foot - 0.18 - i * 0.36]);
  const top = foot - n * 0.36; kit.box('stone', [2 * half, LANDING, top - TO + 0.4], [0, LANDING / 2, (top + TO) / 2 - 0.2]);
  kit.within(move(0, LANDING, TO + 0.4), () => { kit.box('stone', [2 * half, 4, 0.5], [0, 2, -0.35]); archDoor(kit, 1.7, 2.8); voussoirs(kit, 0, 1.95, 0.02, 0.85, { thick: 0.36, depth: 0.32, count: 11, jambs: 1.95 }); for (const s of [-1, 1]) kit.within(move(s * 1.75, 1.75, -0.05), () => torch(kit)); });
  for (const s of [-1, 1]) kit.within(move(s * (half - 0.12), 3.1, -47.6, (-s * Math.PI) / 2), () => hangBanner(kit, 0.95, 2, s > 0 ? 1 : 0));
  kit.beam([3.4, 4.3, -38.1], [3.4, 1.0, -38.1], 0.04, 0.04, 'iron'); kit.push('iron', new THREE.TorusGeometry(0.16, 0.03, 6, 14), [3.4, 0.86, -38.1], [0, Math.PI / 2, 0]);
}

/** A toothed wheel in the XY plane. */
function gear(radius, teeth, thick) {
  const parts = [new THREE.TorusGeometry(radius * 0.8, radius * 0.13, 6, 28).scale(1, 1, thick / (radius * 0.26)), new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, thick * 1.4, 12).rotateX(Math.PI / 2)];
  for (let i = 0; i < 5; i++) parts.push(new THREE.BoxGeometry(radius * 0.13, radius * 1.6, thick * 0.6).rotateZ((i * Math.PI) / 5));
  for (let i = 0; i < teeth; i++) parts.push(new THREE.BoxGeometry(radius * 0.16, radius * 0.18, thick).translate(0, radius * 0.97, 0).rotateZ((i / teeth) * Math.PI * 2));
  const g = mergeGeometries(parts.map((part) => part.toNonIndexed())); parts.forEach((part) => part.dispose()); return g;
}
function gateGeometry() {
  const { w, h } = GATE; const parts = [new THREE.BoxGeometry(w, h * 0.56, 0.14).translate(0, h * 0.28, 0)];
  for (const y of [0.1, 0.9, 1.7, 2.5, h - 0.1]) parts.push(new THREE.BoxGeometry(w, 0.16, 0.26).translate(0, y, 0));
  for (let i = 0; i <= 14; i++) parts.push(new THREE.BoxGeometry(0.1, h * 0.46, 0.1).translate(-w / 2 + 0.05 + (i * (w - 0.1)) / 14, h * 0.77, 0));
  for (let i = 0; i <= 12; i++) for (const y of [0.5, 1.3, 2.1]) parts.push(new THREE.IcosahedronGeometry(0.05, 0).translate(-w / 2 + 0.2 + (i * (w - 0.4)) / 12, y, 0.08));
  const g = mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part))); parts.forEach((part) => part.dispose()); return g;
}

/** Sluice, wheel, gears, hammer and running water of one visit. It stands open until the game says otherwise. */
function start(scene) {
  const own = []; const keep = (thing) => { own.push(thing); return thing; };
  const metal = (color, roughness = 0.6) => keep(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.55 }));
  const rust = metal(0x40352c, 0.75); const dark = metal(0x2b2c2e); const worn = metal(0x4d4234);
  const add = (name, geometry, material, x, y, z) => { const mesh = new THREE.Mesh(keep(geometry), material); mesh.name = name; mesh.position.set(x, y, z); scene.add(mesh); return mesh; };
  const gate = add('drain_sluice', gateGeometry(), rust, 0, 0, GATE.z);
  const wheel = add('drain_wheel', gear(0.72, 8, 0.12), worn, 4.2, 1.45, -34.78);
  const big = add('drain_gear', gear(0.95, 20, 0.2), dark, -4.55, 1.75, -34.95); const small = add('drain_pinion', gear(0.5, 11, 0.2), worn, -3.42, 2.58, -34.95);
  const hammer = add('drain_hammer', mergeGeometries([new THREE.BoxGeometry(0.2, 0.22, 0.46).translate(0, 1.1, 0), new THREE.CylinderGeometry(0.03, 0.035, 1.15, 7).toNonIndexed().translate(0, 0.55, 0)].map((g) => (g.index ? g.toNonIndexed() : g))), dark, -5.7, 0.02, -34.4); hammer.rotation.set(-0.2, 0.3, 0.12);
  const paper = add('drain_map', new THREE.PlaneGeometry(0.34, 0.24).rotateX(-Math.PI / 2), keep(new THREE.MeshStandardMaterial({ color: 0xcfc2a0, roughness: 1 })), 5.95, 0.03, -9.1); paper.rotation.y = 0.5; paper.visible = false;
  const flow = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { clock: { value: 0 }, force: { value: 1 } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vAt; uniform float clock; uniform float force;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() { vec2 p = vec2(vAt.x * 5.0, vAt.y * 0.9 - clock * (0.5 + 2.2 * force)); float n = noise(p) * 0.65 + noise(p * 2.3 + 7.0) * 0.35; float edge = smoothstep(0.45, 0.8, abs(vAt.x));
        float near = exp(-abs(vAt.y + 35.5) * 0.35) * force; float a = smoothstep(0.62, 0.86, n + edge * 0.12 + near * 0.3) * (0.1 + 0.24 * force + 0.4 * near); gl_FragColor = vec4(vec3(0.5, 0.58, 0.6), a); }`,
  }));
  const strip = new THREE.PlaneGeometry(CHANNEL * 2, FROM + 42).rotateX(-Math.PI / 2).translate(0, -0.31, (FROM - 42) / 2); add('drain_flow', strip, flow, 0, 0, 0).renderOrder = 1;
  const blocks = Array.from({ length: 12 }, (_, i) => ({ x: -2.75 + i * 0.5, y: 0, z: GATE.z, radius: 0.42 }));
  let raised = 1; let wanted = 1; let clock = 0; let wrecked = false;
  const clear = () => raised * GATE.up > 2.1;
  function pose() {
    const eased = raised * raised * (3 - 2 * raised);
    gate.position.y = eased * GATE.up; wheel.rotation.z = -eased * 9; big.rotation.z = eased * 5; small.rotation.z = -eased * 9.5;
    if (wrecked) { big.rotation.set(0.32, 0.12, 0.6); big.position.set(-4.5, 1.42, -34.8); small.position.set(-3.1, 0.62, -34.2); small.rotation.set(-1.25, 0.2, 0); hammer.position.set(-3.95, 1.55, -34.55); hammer.rotation.set(0.35, 0.2, 2.2); }
    flow.uniforms.clock.value = clock; flow.uniforms.force.value += ((eased > 0.05 ? 1 : 0) - flow.uniforms.force.value) * 0.03;
  }
  pose();
  const machine = {
    things: [], track: () => null, setIntel() {}, onClear: null,
    /** Raise or drop the sluice; `now`: without the winding. */
    setSluice(open, now = false) { wanted = open ? 1 : 0; if (now) { raised = wanted; flow.uniforms.force.value = wanted; pose(); } },
    setStage(stage) { wrecked = stage === 'breached'; paper.visible = stage === 'leaked'; pose(); },
    /** What keeps a walking player from passing under the closed sluice. */
    blockers: () => (clear() ? [] : blocks),
    update(dt) {
      clock += dt; const before = clear();
      if (raised !== wanted) raised = wanted > raised ? Math.min(1, raised + dt / 2.6) : Math.max(0, raised - dt / 0.8);
      pose(); if (clear() !== before) machine.onClear?.();
    },
    dispose() { for (const thing of own) thing.dispose(); },
  };
  return machine;
}

const between = (v, a, b) => Math.min(b, Math.max(a, v));
export const DRAIN_TUNNEL = {
  door: { x: 1.9, y: 0, z: 17.6 }, closed: true,   // no way outdoors from here: only through the rooms at both ends
  ways: [{ x: 1.7, y: 0, z: 18.4, yaw: Math.PI, to: 'black-market' }, { x: 0, y: LANDING, z: TO + 1.6, yaw: 0, to: 'boss-sanctum' }],
  steps: [{ step: 'cell', x: 5.4, z: -9 }, { step: 'wheel', x: 4.2, z: -33.6 }, { step: 'gears', x: -4.2, z: -33.6 }, { step: 'chain', x: 3, z: -38.1 }],
  water: [{ x: 0, y: -0.34, half: 0.85, from: FROM, to: -42 }, { x: -6.4, y: 0.62, half: 1.6, from: -5.4, to: -12.6 }],
  seed: 31136, draw, start, stone: 0x8d8b84, wet: 0.85, fog: [0x0d1316, 0.02], sky: [0x8fa6b6, 0x4a453d, 2.5], environment: 0.06,
  view: { position: [1.9, 1.9, 16.5], target: [0, 1.7, 6] },
  clamp(p) { p.z = between(p.z, TO + 1, FROM - 1); const part = PARTS.find(({ from, to }) => p.z <= from && p.z >= to); p.x = between(p.x, 0.5 - part.half, (part.id === 'cistern' ? 6.3 : part.half) - 0.5); p.y = between(p.y, p.z < -43 ? 2.2 : 0.4, part.spring + part.rise * 0.6); },
  lamps: () => [[2.4, 2.4, 15.6, 13], [-2.4, 2.4, 6.8, 13], [2.6, 2.4, 1.6, 12], [5, 1.8, -6.4, 26], [-5.6, 3.2, -9, 24], [0, 3.6, -12.6, 20], [-2.4, 2.4, -18.4, 12], [4.4, 2.6, -27, 24], [-4.4, 2.6, -32.4, 26], [4.4, 2.6, -32.4, 26], [0, 3.2, -42, 20], [0, 3.8, -47.6, 20]].map(([x, y, z, k]) => ({ at: [x, y, z], intensity: k * 1.7, distance: 13, colour: 0xffcda0 })),
};
