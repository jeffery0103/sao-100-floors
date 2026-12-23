import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, PRESETS, resolveWater, createWaterClock, fillDepth, shoreMix, MAX_STEP, TIME_WRAP } from '../water-core.js';

test('presets resolve and overrides win', () => {
  for (const name of Object.keys(PRESETS)) assert.equal(resolveWater(name).phone, false);
  const w = resolveWater('grotto', { waveHeight: 0.2, phone: 1 });
  assert.equal(w.waveHeight, 0.2);
  assert.equal(w.phone, true);
  assert.deepEqual(resolveWater(null).deep, DEFAULTS.deep);
});

test('resolved colours are copies', () => {
  const w = resolveWater('harbor');
  w.deep[0] = 1;
  assert.notEqual(PRESETS.harbor.deep[0], 1);
});

test('bad input throws', () => {
  assert.throws(() => resolveWater('nope'));
  assert.throws(() => resolveWater('harbor', { deep: [2, 0, 0] }));
  assert.throws(() => resolveWater('harbor', { depthFull: 0 }));
  assert.throws(() => resolveWater('harbor', { alpha: [0.5] }));
  assert.throws(() => resolveWater('harbor', { ripple: -1 }));
});

test('clock: speed, pause, long-frame cap, wrap', () => {
  const c = createWaterClock({ speed: 2 });
  c.step(0.05);
  assert.equal(c.time, 0.1);
  c.step(0.05, true);
  assert.equal(c.time, 0.1);
  c.step(5);
  assert.ok(Math.abs(c.time - (0.1 + MAX_STEP * 2)) < 1e-12);
  c.step(-1); c.step(NaN);
  assert.ok(Math.abs(c.time - 0.3) < 1e-12);
  c.reset(TIME_WRAP - 0.01);
  c.step(0.01);
  assert.ok(c.time < 0.05);
});

test('fillDepth marks dry ground negative and reuses the buffer', () => {
  const pos = [0, 0, 0, 1, 0, 0, 2, 0, 0];
  const out = new Float32Array(3);
  const d = fillDepth(pos, 1, x => x - 0.5, out);
  assert.equal(d, out);
  assert.deepEqual([...d], [1.5, 0.5, -0.5]);
});

test('shoreMix: foam at the edge, deep far out', () => {
  const cfg = resolveWater('harbor');
  assert.equal(shoreMix(0, cfg).foam, 1);
  assert.equal(shoreMix(-1, cfg).foam, 1);
  assert.equal(shoreMix(cfg.foamDepth, cfg).foam, 0);
  assert.equal(shoreMix(cfg.depthFull * 2, cfg).deep, 1);
});
