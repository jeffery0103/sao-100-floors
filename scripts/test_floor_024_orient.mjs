import test from 'node:test';
import assert from 'node:assert/strict';
import { watchOrientation } from '../docs/demos/floor-024/orient.js';

// iOS Safari: 'orientationchange' arrives while innerWidth still holds the portrait width,
// and the real size comes later without a 'resize' of its own.
test('a turn reported before the new size still ends in a resize with the new size', async () => {
  const win = new EventTarget();
  Object.assign(win, {innerWidth:390, innerHeight:844});
  const root = {dataset:{}}, seen = [];
  win.addEventListener('resize', () => seen.push([win.innerWidth, win.innerHeight]));
  const stop = watchOrientation(win, root);
  assert.equal(root.dataset.orient, 'portrait');
  win.dispatchEvent(new Event('orientationchange'));
  assert.deepEqual(seen, []);
  Object.assign(win, {innerWidth:844, innerHeight:390});
  await new Promise(done => setTimeout(done, 700));
  assert.deepEqual(seen, [[844, 390]]);
  assert.equal(root.dataset.orient, 'landscape');
  stop();
});
