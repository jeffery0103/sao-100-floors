import test from 'node:test';
import assert from 'node:assert/strict';
import { step, enabled, DEFAULTS as tuning } from '../docs/shared/dynres/dynres.js';

const fresh = () => ({ scale: 1, samples: [], since: 0, calm: null });
const run = (state, from, to, ms) => { for (let t = from; t <= to; t += 16) step(state, t, ms); return state; };

test('slow frames step the scale down by 0.1 per second, not below the floor', () => {
  const s = run(fresh(), 0, 1100, 25);
  assert.equal(s.scale, .9);
  run(s, 1116, 20000, 25);
  assert.equal(s.scale, tuning.floor);
});

test('fast frames restore the scale only after 3 calm seconds, never above base', () => {
  const s = run(fresh(), 0, 1100, 25);
  run(s, 1116, 3500, 8);
  assert.equal(s.scale, .9);
  run(s, 3516, 6000, 8);
  assert.equal(s.scale, 1);
  run(s, 6016, 20000, 8);
  assert.equal(s.scale, 1);
});

test('frame times between the thresholds hold the scale (hysteresis)', () => {
  const s = run(fresh(), 0, 1100, 25);
  run(s, 1116, 20000, 15);
  assert.equal(s.scale, .9);
});

test('url override', () => {
  assert.equal(enabled('0'), false);
  assert.equal(enabled('1'), true);
  assert.equal(enabled(null), true);
});
