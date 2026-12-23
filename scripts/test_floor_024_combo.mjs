import test from 'node:test';
import assert from 'node:assert/strict';
import { createCombo } from '../docs/demos/floor-024/combo.js';

test('combo damage increases every ten hits up to its cap', () => {
  const combo = createCombo();
  const factors = new Map([[1,1],[9,1],[10,1.05],[25,1.1],[50,1.25],[80,1.25]]);
  for (let i = 1; i <= 80; i++) {
    const factor = combo.hit();
    if (factors.has(i)) assert.equal(factor, factors.get(i));
  }
  assert.equal(combo.best, 80);
});

test('window restarts on hit and expires on step ninety', () => {
  const combo = createCombo();
  combo.hit();
  combo.step();
  combo.hit();
  assert.equal(combo.left, 1);
  for (let i = 0; i < 89; i++) combo.step();
  assert.equal(combo.count, 2);
  assert.equal(combo.left, 1/90);
  combo.step();
  assert.equal(combo.count, 0);
  assert.equal(combo.left, 0);
  combo.hit();
  combo.reset();
  assert.equal(combo.count, 0);
  assert.equal(combo.left, 0);
  assert.equal(combo.best, 2);
});
