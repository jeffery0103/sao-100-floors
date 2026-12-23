import test from 'node:test';
import assert from 'node:assert/strict';
import { ribbonFade, createPool, createRibbon, buildRibbon, levelConfig, RIBBON_LIFE } from '../trail-core.js';

test('fade runs from 1 to 0 over the life and clamps', () => {
  assert.equal(ribbonFade(0), 1);
  assert.equal(ribbonFade(-1), 1);
  assert.ok(Math.abs(ribbonFade(RIBBON_LIFE / 2) - 0.5) < 1e-9);
  assert.equal(ribbonFade(RIBBON_LIFE), 0);
  assert.equal(ribbonFade(5), 0);
});

test('pool reuses the oldest slot', () => {
  const p = createPool(3, i => ({ i }));
  const a = p.take(); p.take(); p.take();
  assert.equal(p.take(), a);
});

test('ribbon interpolates 7 samples per step and wraps at capacity', () => {
  const r = createRibbon(16); r.reset(0.35);
  r.push([0, 0, 0], [0, 1, 0], 0);
  assert.equal(r.size, 1);
  r.push([1, 0, 0], [1, 1, 0], 0.016);
  assert.equal(r.size, 8);
  const last = r.at(7);
  assert.deepEqual(last.tip.map(v => +v.toFixed(6)), [1, 1, 0]);
  assert.ok(Math.abs(last.base[1] - 0.35) < 1e-9);
  r.push([2, 0, 0], [2, 1, 0], 0.032);
  r.push([3, 0, 0], [3, 1, 0], 0.048);
  assert.equal(r.size, 16);
});

test('build drops faded samples and writes two triangles per segment', () => {
  const r = createRibbon(32); r.reset(0.5);
  r.push([0, 0, 0], [0, 1, 0], 0);
  r.push([1, 0, 0], [1, 1, 0], 0.01);
  const out = { pos: new Float32Array(300), shade: new Float32Array(300), params: new Float32Array(300), idx: new Uint16Array(600) };
  const a = buildRibbon(r, [1, 0, 0], 0.01, out);
  assert.equal(a.vertices, 16);
  assert.equal(a.indices, 42);
  const b = buildRibbon(r, [1, 0, 0], 1, out);
  assert.deepEqual(b, { vertices: 0, indices: 0 });
});

test('build stops at buffer end instead of overflowing', () => {
  const r = createRibbon(32); r.reset(0.5);
  r.push([0, 0, 0], [0, 1, 0], 0);
  r.push([1, 0, 0], [1, 1, 0], 0);
  const out = { pos: new Float32Array(12), shade: new Float32Array(12), params: new Float32Array(12), idx: new Uint16Array(60) };
  assert.equal(buildRibbon(r, [1, 1, 1], 0, out).vertices, 4);
});

test('phone level is lighter', () => {
  const f = levelConfig(), p = levelConfig('phone');
  assert.ok(p.capacity < f.capacity && p.sparks === 0 && p.marks < f.marks);
});
