import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveArt, insetTransform } from '../panel.js';

test('art 為資料夾時全用預設圖', () => {
  const a = resolveArt('./assets', 'alchemy');
  assert.equal(a.url('alchemy'), './assets/alchemy.webp');
  assert.equal(a.url('mortar'), './assets/mortar.webp');
});

test('樓層可覆寫背景與指定道具，其餘沿用預設', () => {
  const a = resolveArt({ base: './assets/', background: '../f24/alchemy/background.webp', props: { mortar: '../f24/alchemy/mortar.webp' } }, 'alchemy');
  assert.equal(a.url('alchemy'), '../f24/alchemy/background.webp');
  assert.equal(a.url('mortar'), '../f24/alchemy/mortar.webp');
  assert.equal(a.url('bobber'), './assets/bobber.webp');
  assert.ok(a.overridden('mortar') && !a.overridden('bobber'));
});

test('沒有 base 時只載覆寫的圖', () => {
  const a = resolveArt({ props: { 'cooking/pot': 'p.webp' } }, 'cooking');
  assert.equal(a.url('cooking/pot'), 'p.webp');
  assert.equal(a.url('cooking/lid'), null);
});

test('insetTop 等比縮小並下移，限 0–120', () => {
  assert.deepEqual(insetTransform(640, 360, 0), { s: 1, x: 0, y: 0 });
  const t = insetTransform(640, 360, 36);
  assert.equal(t.y, 36); assert.ok(Math.abs(t.s - 0.9) < 1e-9); assert.ok(Math.abs(t.x - 32) < 1e-9);
  assert.equal(insetTransform(640, 360, 999).y, 120);
});
