import test from 'node:test';
import assert from 'node:assert/strict';
import { rayBox, rayCapsule, castShapes, clearDistance, fadeFor, createFollowCamera } from '../follow-camera.js';

const X = { x: 1, y: 0, z: 0 }, O = { x: 0, y: 0, z: 0 };

test('rayBox hits face, misses side, ignores start inside', () => {
  const box = { min: [2, -1, -1], max: [3, 1, 1] };
  assert.ok(Math.abs(rayBox(O, X, 10, box) - 2) < 1e-9);
  assert.equal(rayBox(O, { x: -1, y: 0, z: 0 }, 10, box), Infinity);
  assert.equal(rayBox({ x: 2.5, y: 0, z: 0 }, X, 10, box), Infinity);
  assert.equal(rayBox(O, X, 1.5, box), Infinity);
});

test('rayCapsule hits cylinder and cap, inside ignored', () => {
  const cap = { a: [3, -2, 0], b: [3, 2, 0], radius: 0.5 };
  assert.ok(Math.abs(rayCapsule(O, X, 10, cap) - 2.5) < 1e-9);
  const top = { a: [3, 0, 0], b: [6, 0, 0], radius: 1 };
  assert.ok(Math.abs(rayCapsule(O, X, 10, top) - 2) < 1e-9);
  assert.equal(rayCapsule({ x: 3, y: 0, z: 0 }, X, 10, cap), Infinity);
});

test('wall pulls the arm in with a gap; open space keeps full length', () => {
  const boxes = [{ min: [2, -5, -5], max: [3, 5, 5] }];
  assert.equal(clearDistance(O, X, 4, { probeRadius: 0 }), 4);
  assert.ok(Math.abs(clearDistance(O, X, 4, { boxes, probeRadius: 0, wallGap: 0.25 }) - 1.75) < 1e-9);
  assert.equal(clearDistance(O, X, 4, { boxes: [{ min: [0.1, -5, -5], max: [1, 5, 5] }], minDistance: 0.35 }), 0.35);
});

test('camera stops outside a boss capsule including margin', () => {
  const bodies = [{ capsules: [{ a: [3, -1, 0], b: [3, 3, 0], radius: 1 }] }];
  const d = clearDistance(O, X, 6, { bodies, probeRadius: 0, bodyMargin: 0.3, wallGap: 0.25 });
  assert.ok(Math.abs(d - (3 - 1.3 - 0.25)) < 1e-9);
  assert.equal(castShapes(O, X, 6, { bodies }, 0.3) < 6, true);
});

test('probe rays catch a thin post the centre ray passes', () => {
  const boxes = [{ min: [2, 0.05, -0.05], max: [2.1, 0.15, 0.05] }];
  assert.equal(clearDistance(O, X, 4, { boxes, probeRadius: 0 }), 4);
  assert.ok(clearDistance(O, X, 4, { boxes, probeRadius: 0.1 }) < 2);
});

test('narrow door: clear through the opening', () => {
  const boxes = [{ min: [2, -5, 0.6], max: [2.3, 5, 5] }, { min: [2, -5, -5], max: [2.3, 5, -0.6] }];
  assert.equal(clearDistance(O, X, 4, { boxes, probeRadius: 0.2 }), 4);
});

test('follow camera snaps in when blocked, eases back out', () => {
  const cam = createFollowCamera({ distance: 4, height: 0, follow: 0, probeRadius: 0, easeOut: 4 });
  cam.update(O, Math.PI / 2, 0, 1 / 60);
  assert.ok(Math.abs(cam.state.position.x - 4) < 1e-9);
  const wall = cam.addBlocker({ min: [2, -5, -5], max: [3, 5, 5] });
  cam.update(O, Math.PI / 2, 0, 1 / 60);
  assert.ok(cam.state.arm <= 1.75 + 1e-9 && cam.state.blocked);
  cam.clearBlockers();
  cam.update(O, Math.PI / 2, 0, 1 / 60);
  assert.ok(cam.state.arm > 1.75 && cam.state.arm < 4);
  for (let i = 0; i < 300; i++) cam.update(O, Math.PI / 2, 0, 1 / 60);
  assert.ok(Math.abs(cam.state.arm - 4) < 1e-3);
  void wall;
});

test('fade and body removal', () => {
  assert.equal(fadeFor(2), 1); assert.equal(fadeFor(0.4), 0);
  assert.ok(Math.abs(fadeFor(0.85) - 0.5) < 1e-9);
  const cam = createFollowCamera({ distance: 4, height: 0, follow: 0, probeRadius: 0 });
  const boss = cam.addBody({ capsules: [{ a: [2, -1, 0], b: [2, 1, 0], radius: 0.5 }] });
  cam.update(O, Math.PI / 2, 0, 0.016);
  assert.ok(cam.state.arm < 1.5);
  cam.removeBody(boss);
  assert.equal(cam.options.bodies.length, 0);
});
