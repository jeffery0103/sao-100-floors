import assert from 'node:assert/strict';
import {
  flight,
  steps,
  turns,
  pitch,
  bridges,
  floor,
  landing,
  axis,
  inner,
  outer,
  weight,
} from './flight.js';
import { radius, H, gate, tower } from './layout.js';
const approx = (a, b) => assert.ok(Math.abs(a - b) < 1e-6);
assert.equal(new Set(bridges).size, 3);
assert.ok(floor < H && pitch > 3 && weight.top < bridges[0] - 3 && weight.bottom > 0);
assert.ok(axis + outer < radius && axis - outer > weight.width / 2 + 2);
assert.ok(Math.hypot(weight.width, weight.depth) / 2 < axis - outer);
for (let s of [-1, 1]) {
  const mid = (inner + outer) / 2;
  let prev = flight(s, 0, mid);
  approx(prev[1], landing);
  for (let n = 1; n <= steps * turns; n++) {
    const p = flight(s, n, mid);
    approx(p[1] - prev[1], pitch / steps);
    assert.ok(p[0] * s > weight.width * 0.5);
    approx(Math.hypot(p[0] - s * axis, p[2]), mid);
    prev = p;
  }
  approx(prev[1], floor);
  assert.ok(Math.abs(prev[0]) < 24);
  for (let h of bridges) {
    const i = Math.round(((h - landing) * steps) / pitch);
    const [x, y, z] = flight(s, i);
    approx(z, 0);
    approx(h, y);
    approx(x, s * (axis - outer));
  }
}
assert.ok(tower > gate + radius);
console.log(
  'PASS · two helices · ' +
    turns * steps +
    ' steps each · bridges ' +
    bridges.map((h) => h.toFixed(2)) +
    ' m · crown ' +
    floor +
    ' m · weight top clearance ' +
    (bridges[0] - 3 - weight.top).toFixed(2) +
    ' m',
);
