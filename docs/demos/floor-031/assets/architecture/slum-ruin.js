/**
 * What is left of the ironmonger's stall of the Zhou family, west of the slum and inside its palisade (quest-f031-sq-ironworks.md, act 1),
 * and where the people of that quest stand outdoors. The place is a proposal: it moves with RUIN. Units: metres; +z of the ruin = its front.
 */
import * as THREE from 'three';
import { rock } from '../landscape/farm-models.js';
import { move } from './stonework.js';

export const RUIN = { x: -130.5, z: 3, yaw: Math.PI / 2 };   // the front looks east, to the slum
const out = (x, z, yaw = 0) => ({ x: RUIN.x + x * Math.cos(RUIN.yaw) + z * Math.sin(RUIN.yaw), y: 0, z: RUIN.z - x * Math.sin(RUIN.yaw) + z * Math.cos(RUIN.yaw), yaw: RUIN.yaw + yaw });
const ARENA = { x: 6.9, y: -1.4, z: 5, yaw: -2.2 };
/** Zhou Yi is at one of two places outdoors; world-engine.js shows the one the quest asks for. */
export const RUIN_PEOPLE = [
  { kind: 'traveller', zone: 'zhou-arena', ...ARENA }, { kind: 'traveller', zone: 'zhou-ruin', ...out(-1.7, 4.2, 2.6) },
  { kind: 'townswoman', zone: 'ruin', ...out(4.9, 4.4, -0.5) },
];
/** Steps of the quest outdoors, see iron-quest.js. */
export const RUIN_STEPS = [{ step: 'zhou', ...ARENA }, { step: 'friend', ...out(-1.7, 4.2) }, { step: 'neighbour', ...out(4.9, 4.4) }, { step: 'rubble', ...out(-1.4, 0.6) }, { step: 'lock', ...out(1.5, 3) }, { step: 'manifest', ...out(1.5, -1) }];

export function ruin(kit) {
  // footings and what still stands of the walls: x along, broken tops
  const wall = (x0, z0, x1, z1, tall) => {
    const long = Math.hypot(x1 - x0, z1 - z0); const n = Math.max(1, Math.round(long / 0.7)); const yaw = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const h = tall * (0.45 + 0.55 * kit.rng()) * (1 - 0.5 * Math.abs(t - 0.2)); kit.box('brick', [long / n + 0.01, h + 0.3, 0.32], [x0 + (x1 - x0) * t, h / 2 - 0.15, z0 + (z1 - z0) * t], [0, yaw, 0]); }
  };
  wall(-3.3, -2.7, 3.3, -2.7, 2); wall(-3.3, -2.7, -3.3, 2.5, 1.5); wall(3.3, -2.7, 3.3, 2.5, 0.9); wall(-3.3, 2.5, 0.4, 2.5, 0.75); wall(2.5, 2.5, 3.3, 2.5, 1.1);
  kit.box('soot', [6.2, 0.05, 4.9], [0, -0.005, -0.1]);
  // charred posts and the roof that came down
  for (const [x, z, h, lean] of [[-3, -2.4, 2.6, 0.05], [0, -2.4, 1.9, -0.08], [3, -2.4, 2.3, 0.1], [-3, 2.2, 1.7, -0.06]]) { kit.box('timber', [0.2, h, 0.2], [x, h / 2, z], [0, 0.2, lean]); kit.box('soot', [0.22, h * 0.45, 0.22], [x - lean * h * 0.27, h * 0.79, z], [0, 0.2, lean]); }
  for (const [a, b] of [[[-3, 1.9, -2.2], [-0.6, 0.1, -0.9]], [[0.1, 1.7, -2.3], [-2.4, 0.12, 0.1]], [[3, 1.7, -2.3], [2.6, 0.1, 0.7]]]) { kit.beam(a, b, 0.17); const m = a.map((v, i) => (v + b[i]) / 2); kit.beam(m, b, 0.185, 0.185, 'soot'); }
  // the door: frame, half a leaf on the ground, the melted lock on its hasp outside
  for (const x of [0.5, 2.4]) kit.box('timber', [0.18, 2.1, 0.2], [x, 1.05, 2.5]); kit.box('soot', [2.2, 0.2, 0.22], [1.45, 2.15, 2.5], [0, 0, -0.05]);
  kit.within(move(0.62, 0, 2.66, 0.35), () => { for (let i = 0; i < 3; i++) kit.box('plank', [0.26, 1.7 - i * 0.35, 0.06], [0.15 + i * 0.27, 0.86 - i * 0.17, 0]); kit.box('iron', [0.85, 0.09, 0.03], [0.42, 1.0, 0.05]); kit.box('iron', [0.2, 0.26, 0.1], [0.75, 0.86, 0.09], [0, 0, 0.25]); });
  // the trade: forge, anvil on its block, bent bars, hoops, a sign
  kit.box('brick', [1.5, 0.8, 1], [-2.3, 0.4, -1.9]); kit.box('soot', [1.1, 0.06, 0.7], [-2.3, 0.82, -1.9]); kit.box('timber', [0.5, 0.5, 0.5], [-0.1, 0.25, -1.5]); kit.box('iron', [0.62, 0.16, 0.2], [-0.1, 0.66, -1.5], [0, 0.4, 0]); kit.box('iron', [0.24, 0.16, 0.16], [-0.1, 0.54, -1.5], [0, 0.4, 0]);
  for (let i = 0; i < (kit.detail ? 16 : 6); i++) { const x = -2.6 + kit.rng() * 1.9; const z = -0.6 + kit.rng() * 0.9; kit.beam([x, 0.08 + kit.rng() * 0.2, z], [x + (kit.rng() - 0.5) * 1.6, 0.06 + kit.rng() * 0.35, z + (kit.rng() - 0.5) * 0.9], 0.04, 0.04, 'iron'); }
  for (let i = 0; i < (kit.detail ? 34 : 9); i++) { const s = 0.08 + kit.rng() * 0.16; const back = i % 2; rock(kit, s, back ? [1 + kit.rng() * 1.9, s * 0.4, -2.2 + kit.rng() * 0.9] : [-2.9 + kit.rng() * 2.2, s * 0.4, -0.5 + kit.rng() * 0.8]); }
  kit.within(move(2.95, 0, 3.3, 0.5), () => { kit.box('plank', [1.1, 0.42, 0.06], [0, 0.32, 0], [-0.35, 0, 0.12]); kit.box('soot', [0.5, 0.05, 0.02], [0.05, 0.36, 0.05], [-0.35, 0, 0.12]); });
  // weeds, tufts of narrow blades
  if (kit.detail) for (let i = 0; i < 22; i++) { const x = -3.9 + kit.rng() * 7.8; const z = (i % 2 ? -3.3 : 1.6) + kit.rng() * 0.7; for (let k = 0; k < 5; k++) { const a = kit.rng() * 6.28; const h = 0.22 + kit.rng() * 0.3; kit.push('leaf', new THREE.ConeGeometry(0.022, h, 3).translate(0, h / 2, 0), [x + Math.cos(a) * 0.07, 0, z + Math.sin(a) * 0.07], [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]); } }
}
