/**
 * The leaf of the drawbridge before the citadel gate (正門吊橋), its chains, the winch behind the gate and the bell on the
 * town side. Leaf and winch wheel are parts of the batched buildings that get a new matrix while they move; only the
 * chains are a mesh of their own.
 */
import * as THREE from 'three';
import { bell, chain, move } from './stonework.js';
import { bridgeZone, createLift } from './drawbridge-lift.js';

const WINCH = { x: 5, y: 4, z: -134.2 };        // behind the gatehouse, on the right as one leaves the castle
const BELL = { x: 4.12, z: -109.7 };            // on the parapet, before the leaf
const CHAIN = { pitch: 0.4, most: 44, seen: 150 };   // metres per link, links per chain, metres
const measures = ({ from: [, y0, z0], to: [, hingeY, hinge], drawbridge: { from: tip } }) => {
  const y = (z) => y0 + ((hingeY - y0) * (z0 - z)) / (z0 - hinge);
  return { y, hinge, hingeY, tip, slope: Math.atan2(hingeY - y(tip), tip - hinge) };
};

/** The leaf, lowered. Timber deck on an iron frame, which shows when it is raised. */
function drawLeaf(kit, ramp) {
  const { y, hinge, tip, slope } = measures(ramp); const mid = (tip + hinge) / 2; const long = (tip - hinge + 0.6) / Math.cos(slope);
  for (let i = 0, n = kit.detail ? 11 : 4; i < n; i++) { const w = 7.4 / n; kit.box('plank', [w - 0.03, 0.2, long], [-3.7 + (i + 0.5) * w, y(mid) - 0.1, mid], [slope, 0, 0]); }
  const under = (x0, za, x1, zb, w, h, drop, material = 'iron') => kit.beam([x0, y(za) - drop, za], [x1, y(zb) - drop, zb], w, h, material);
  const rows = [tip - 0.1, tip - 3.3, tip - 6.5, hinge + 0.4];
  for (const z of rows) kit.box('timber', [7.5, 0.34, 0.42], [0, y(z) - 0.36, z], [slope, 0, 0]);
  for (const x of [-3.55, 0, 3.55]) under(x, tip, x, hinge + 0.2, 0.2, 0.3, 0.46);
  if (kit.detail) for (let i = 1; i < rows.length; i++) for (const s of [-1, 1]) { under(s * 3.45, rows[i - 1] - 0.2, s * 0.1, rows[i] + 0.2, 0.13, 0.08, 0.5); under(s * 0.1, rows[i - 1] - 0.2, s * 3.45, rows[i] + 0.2, 0.13, 0.08, 0.44); }
  kit.box('iron', [7.5, 0.3, 0.1], [0, y(tip) - 0.1, tip + 0.3], [slope, 0, 0]);
  for (const s of [-1, 1]) {
    under(s * 3.62, tip, s * 3.62, hinge, 0.28, 0.24, -0.12, 'timber'); under(s * 3.62, tip, s * 3.62, hinge, 0.12, 0.14, -1.05, 'timber');
    for (let i = 0; i < 6; i++) { const z = tip - 0.4 - i * 1.85; kit.box('timber', [0.16, 1.1, 0.16], [s * 3.62, y(z) + 0.55, z]); }
    kit.push('iron', new THREE.TorusGeometry(0.2, 0.05, 6, 12).rotateY(Math.PI / 2), [s * 3.55, y(tip) + 0.32, tip - 0.8]);
  }
}

/** Frame of the winch with its drum, and the chains that climb the back of the gatehouse. */
function drawWinch(kit) {
  kit.within(move(WINCH.x, WINCH.y, WINCH.z), () => {
    kit.box('stone', [2.5, 0.3, 1.5], [0, 0.13, 0]);
    for (const s of [-1, 1]) {
      kit.box('timber', [0.2, 1.7, 0.26], [s * 0.85, 1.1, 0]); kit.beam([s * 0.85, 0.3, -0.62], [s * 0.85, 1.35, -0.05], 0.16, 0.16, 'timber'); kit.box('iron', [0.24, 0.16, 0.32], [s * 0.85, 1.42, 0]);
    }
    kit.push('timber', new THREE.CylinderGeometry(0.24, 0.24, 1.5, 12).rotateZ(Math.PI / 2), [0, 1.4, 0]);
    for (const x of [-0.45, 0.45]) {
      kit.push('iron', new THREE.CylinderGeometry(0.29, 0.29, 0.42, 10).rotateZ(Math.PI / 2), [x, 1.4, 0]);
      chain(kit, [x, 1.6, 0.2], [x, 8.3, 0.72], 0.05, 0.2); kit.push('iron', new THREE.TorusGeometry(0.26, 0.07, 6, 14).rotateY(Math.PI / 2), [x, 8.4, 0.62]);
    }
  });
}
/** The hand wheel, at the side towards the road. */
const HUB = new THREE.Vector3(WINCH.x - 1.12, WINCH.y + 1.4, WINCH.z);
function drawWheel(kit) {
  kit.within(new THREE.Matrix4().makeTranslation(HUB), () => {
    kit.push('timber', new THREE.TorusGeometry(0.72, 0.06, 6, kit.detail ? 20 : 10).rotateY(Math.PI / 2)); kit.push('iron', new THREE.CylinderGeometry(0.13, 0.13, 0.24, 10).rotateZ(Math.PI / 2));
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; const c = Math.cos(a) * 0.95; const s = Math.sin(a) * 0.95; kit.beam([0, -c, -s], [0, c, s], 0.07, 0.07, 'timber'); }
  });
}
function drawBell(kit, ramp) {
  const { y } = measures(ramp); const base = y(BELL.z) + 0.6;
  kit.within(move(BELL.x, base, BELL.z), () => {
    kit.box('timber', [0.24, 3, 0.24], [0, 1.5, 0]); kit.box('timber', [1.5, 0.2, 0.2], [-0.45, 2.95, 0]); kit.beam([0, 2.1, 0], [-0.75, 2.85, 0], 0.13, 0.13, 'timber');
    kit.slates([-1.25, 2.98, 0.4], [0.3, 2.98, 0.4], [-1.25, 3.34, 0], [0.3, 3.34, 0], 0.4); kit.slates([-1.25, 3.34, 0], [0.3, 3.34, 0], [-1.25, 2.98, -0.4], [0.3, 2.98, -0.4], 0.4);
    bell(kit, -0.85, 2.3, 0);
  });
}

/** For the list of buildings: [name, draw(kit), centre, distance of the detailed version]. */
export function drawbridgeWorks(ramp) {
  const V = (...p) => new THREE.Vector3(...p);
  return [
    ['citadel-bridge-leaf', (kit) => drawLeaf(kit, ramp), V(0, 3, -117.5), 50],
    ['citadel-bridge-winch', drawWinch, V(WINCH.x, 5, WINCH.z), 36],
    ['citadel-bridge-wheel', drawWheel, HUB.clone(), 36],
    ['citadel-bridge-bell', (kit) => drawBell(kit, ramp), V(BELL.x, 4, BELL.z), 36],
  ];
}

/**
 * `moveWork(name, matrix)` places a part of the buildings. `spots` are the places a player can work it from.
 * update(dt, camera) returns true while the bridge moves, when the shadows need drawing again.
 */
export function createDrawbridge(ramp, material, moveWork) {
  const { y, hinge, hingeY, tip, slope } = measures(ramp); const lift = createLift(slope);
  const links = new THREE.InstancedMesh(new THREE.TorusGeometry(0.17, 0.05, 4, 8).scale(1.35, 1, 1), material, CHAIN.most * 2);
  links.name = 'drawbridge_chains'; links.castShadow = true; links.frustumCulled = false;
  const pivot = new THREE.Vector3(0, hingeY, hinge); const turn = new THREE.Matrix4(); const place = new THREE.Matrix4(); const back = new THREE.Matrix4();
  const X = new THREE.Vector3(1, 0, 0); const [a, b, p, q, way, one] = Array.from({ length: 6 }, () => new THREE.Vector3(1, 1, 1));
  const facing = new THREE.Quaternion(); const quarter = new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2); const spin = new THREE.Quaternion();
  const about = (centre, angle) => place.makeTranslation(centre).multiply(turn.makeRotationX(angle)).multiply(back.makeTranslation(-centre.x, -centre.y, -centre.z));
  function pose() {
    moveWork('citadel-bridge-wheel', about(HUB, lift.share * Math.PI * 7));
    moveWork('citadel-bridge-leaf', about(pivot, -lift.angle));
    let n = 0;
    for (const s of [-1, 1]) { // from the ring on the leaf to the hole in the gatehouse; what is wound up is not drawn
      a.set(s * 3.55, y(tip) + 0.4, tip - 0.8).applyMatrix4(place); b.set(s * 3.1, 13.4, hinge - 1.7);
      const long = a.distanceTo(b); const count = Math.min(CHAIN.most, Math.max(1, Math.ceil(long / CHAIN.pitch))); const sag = (lift.passable ? 0.034 : 0.008) * long;
      const at = (t, out) => { out.lerpVectors(b, a, Math.min(t, 1)); out.y -= sag * 4 * t * (1 - t); return out; };
      for (let i = 0; i < count; i++) {
        at(i / count, p); at((i + 1) / count, q); facing.setFromUnitVectors(X, way.subVectors(q, p).normalize());
        links.setMatrixAt(n++, turn.compose(p.lerp(q, 0.5), i % 2 ? spin.copy(facing).multiply(quarter) : facing, one));
      }
    }
    links.count = n; links.instanceMatrix.needsUpdate = true;
  }
  pose();
  let settled = true;
  return {
    mesh: links, lift, zone: bridgeZone(ramp),
    spots: [{ end: 'castle', x: WINCH.x - 1.2, y: WINCH.y, z: WINCH.z - 1.5 }, { end: 'town', x: 3, y: y(BELL.z), z: BELL.z }],
    /** Called with nothing whenever the way opens or closes. */
    onChange: null,
    send(up) { const sent = lift.send(up); if (sent) { settled = false; this.onChange?.(); } return sent; },
    update(dt, camera) {
      links.visible = camera.position.distanceTo(pivot) < CHAIN.seen;
      if (settled) return false;
      lift.update(dt); pose();
      settled = lift.state === 'up' || lift.state === 'down';
      if (settled) this.onChange?.();
      return true;
    },
  };
}
