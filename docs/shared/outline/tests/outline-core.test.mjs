import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, levelConfig, widthAt, approach, pickMeshes, clipStep } from '../outline-core.js';

test('width is full up close, fades to minScale, hides past cull', () => {
  assert.equal(widthAt(2, 3), 3);
  assert.equal(widthAt(DEFAULTS.far, 4), 4 * DEFAULTS.minScale);
  const mid = widthAt((DEFAULTS.near + DEFAULTS.far) / 2, 4);
  assert.ok(mid < 4 && mid > 4 * DEFAULTS.minScale);
  assert.equal(widthAt(DEFAULTS.cull + 1, 4), 0);
  assert.equal(widthAt(1, 0), 0);
});

test('levels: phone is cheaper, off draws nothing, unknown throws', () => {
  const phone = levelConfig('phone');
  assert.ok(phone.maxMeshes < DEFAULTS.maxMeshes && phone.cull < DEFAULTS.cull);
  const off = levelConfig('off');
  assert.equal(off.maxMeshes, 0);
  assert.equal(widthAt(1, 3, off), 0);
  assert.equal(levelConfig('desktop', { width: 5 }).width, 5);
  assert.throws(() => levelConfig('tv'));
});

test('alpha approaches and clamps', () => {
  assert.equal(approach(0, true, 1), 1);
  assert.equal(approach(1, false, 1), 0);
  assert.ok(Math.abs(approach(0, true, .1, 7) - .7) < 1e-9);
});

test('pickMeshes keeps the largest meshes in a stable order', () => {
  const m = (n, c) => ({ n, geometry: { attributes: { position: { count: c } } } });
  const list = [m('hair', 50), m('body', 900), m('eye', 50), m('cloth', 400)];
  assert.deepEqual(pickMeshes(list, 2).map(x => x.n), ['body', 'cloth']);
  assert.deepEqual(pickMeshes(list, 4).map(x => x.n), ['body', 'cloth', 'hair', 'eye']);
  assert.deepEqual(pickMeshes(list, 0), []);
});

test('clipStep: N css pixels map to 2N/size in clip space, independent of devicePixelRatio', () => {
  assert.deepEqual(clipStep(4, 800, 400), [0.01, 0.02]);
  // Clip space spans 2 units across the view, so a step of clipStep covers exactly px pixels.
  const [sx] = clipStep(3, 1280, 720);
  assert.equal(sx * 1280 / 2, 3);
  assert.deepEqual(clipStep(4, 0, 400), [0, 0]);
});
