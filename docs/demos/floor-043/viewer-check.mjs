// 無需 GPU。驗證轉向、切地形精度和靜止機位快取，亦核對五梭城門牌。
import assert from 'node:assert/strict';
import * as T from '../floor-041/three.module.min.js';
import { terrainVisibility } from './terrain-visibility.js';
import { town, shops, index, townView } from './town-plan.js';
import { shopLots } from './lots.js';
import { screenBudget } from './viewer-performance.js';

assert.equal(town.length, 3275);
assert.equal(index.size, town.length);
assert.equal(town.filter((q) => q.type === 4).length, 851);
assert.equal(shops.length, 300);
assert.equal(shopLots.length, 284);
for (const q of town) {
  assert.equal(index.get(q.id), q);
  for (const a of ['street', 'back', 'roof']) {
    const view = townView(q, a);
    assert([...view.eye, ...view.target].every(Number.isFinite), q.id);
  }
}
for (const q of shops) assert(index.has(q.rear));
for (const [width, height, q, budget, mobile, limit] of [
  [3840, 2160, 'auto', 1, false, 2600000],
  [3840, 2160, 'high', 1, false, 4194304],
  [3840, 2160, 'eco', 0.67, false, 950000],
  [1280, 820, 'auto', 1, true, 950000],
  [390, 844, 'high', 1, true, 1800000],
]) {
  const dpr = screenBudget(width, height, 3, q, budget, mobile);
  assert(dpr > 0 && dpr <= (mobile ? 1.25 : 1.55));
  assert(Math.floor(width * dpr) * Math.floor(height * dpr) <= limit);
}

const clip = terrainVisibility();
const camera = new T.PerspectiveCamera(56, 1.5, 0.1, 1600);
const geo = new T.PlaneGeometry(1200, 1200, 80, 80).rotateX(-Math.PI / 2);
const mesh = new T.Mesh(geo);
mesh.rotation.y = 0.315;
mesh.position.x = 28;
mesh.updateMatrixWorld();
const rows = [[mesh]],
  data = mesh.userData;
data.full = geo.index;
const coarse = new T.Uint32BufferAttribute(
  geo.index.array.filter((_, k) => k % 6 < 3),
  1,
);
const pos = geo.attributes.position,
  point = new T.Vector3();
camera.position.set(0, 55, 0);
let draws = 0;
for (const source of [data.full, coarse, data.full]) {
  data.source = source;
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12;
    camera.lookAt(160 * Math.sin(a), 0, 160 * Math.cos(a));
    camera.updateMatrixWorld();
    clip(rows, camera, j === 0);
    const count = geo.drawRange.count,
      version = geo.index.version;
    assert(mesh.visible && count > 0 && count < source.count);
    const visible = new Set(geo.index.array.subarray(0, count));
    for (const i of new Set(source.array)) {
      point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).project(camera);
      if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 1)
        assert(visible.has(i), 'Visible vertex removed');
    }
    clip(rows, camera, false);
    assert.equal(geo.index.version, version);
    draws++;
  }
}
console.log('PASS', town.length, 'addresses and trees,', draws, 'terrain views, 5 pixel budgets');
