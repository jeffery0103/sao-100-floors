// 五境圖志、地塊分布、攻擊隔離和恢復的無頭檢查。
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { tower, gate, R, span } from './layout.js';
import {
  worlds,
  local,
  worldPoint,
  region,
  starts,
  spacing,
  plant,
  profiles,
  planting,
  parseRecipes,
} from './realm-plan.js';
import {
  strikeWorld,
  clock,
  tick,
  patches,
  slots,
  condition,
  clearField,
  showers,
  durations,
} from './field-events.js';
const rows = worlds.map((id, i) => ({ id, ...planting[i] }));
assert.deepEqual(parseRecipes(rows), planting);
for (const bad of [rows.slice(0, 4), null, 42, {}, [...rows].reverse()])
  assert.equal(parseRecipes(bad), null);
for (const change of [{ density: 0 }, { seed: 1.1 }, { weather: 2.01 }, { id: 'X' }, { seed: Infinity }])
  assert.equal(parseRecipes([{ ...rows[0], ...change }, ...rows.slice(1)]), null);
const records = [];
for (let i = 0; i < 5; i++) {
  const [x, z] = starts[i],
    r = tower - z;
  const start = worldPoint(i, x, r),
    q = local(i, start);
  assert(Math.abs(q[0] - x) + Math.abs(q[1] - r) < 1e-6);
  assert(region(i, x, r));
  assert(!region(i, 0, gate - 1));
  assert(!region(i, 0, R));
  if (i === 1) assert(!region(i, 0, tower));
  let cells = 0,
    plants = 0,
    patchesWithFlowers = 0,
    changed = 0;
  const p = {},
    other = {},
    seed = { ...planting[i], seed: 8122 };
  for (let row = 0; row < 15; row++) {
    const radius = gate + 50 + row * 131,
      width = (span * (R - radius)) / (R - gate);
    for (let j = -4; j <= 4; j++) {
      const a = Math.floor((j * 0.205 * width) / spacing),
        b = Math.floor(radius / spacing);
      let count = 0;
      for (let u = a - 10; u < a + 10; u++)
        for (let v = b - 10; v < b + 10; v++) {
          cells++;
          const found = plant(i, u, v, p);
          if (found !== plant(i, u, v, other, seed)) changed++;
          if (!found) continue;
          assert(plant(i, u, v, other));
          assert.deepEqual(p, other);
          assert(region(i, p.x, p.r));
          plants++;
          count++;
        }
      if (count > 0) patchesWithFlowers++;
    }
  }
  assert(plants > 1000 && changed > 1000 && patchesWithFlowers > 20);
  const events = {};
  for (const [kind, life] of Object.entries(durations)) {
    const h = {
      ...start,
      kind,
      actor: kind === 'stomp' ? 'monster' : 'player',
      radius: kind === 'step' ? 2.5 : 4.3,
    };
    if (kind === 'slash') {
      const end = worldPoint(i, x + 2, r + 7);
      h.toX = end.x;
      h.toZ = end.z;
    }
    const n = strikeWorld(i, h);
    assert(n > 0, worlds[i] + kind);
    events[kind] = n;
    assert.equal(strikeWorld(i, h), 0);
    assert(patches.every((m, k) => k === 5 + i || m.size === 0));
    tick(life * 0.72);
    assert(condition(i + 5).sprouting > 0);
    tick(life * 0.28 + 1);
    assert.equal(patches[i + 5].size, 0);
    clearField(i + 5);
  }
  for (const bad of [{ radius: -1 }, { radius: 13 }, { kind: 'bad' }, { x: NaN }, { toX: start.x + 49 }])
    assert.equal(strikeWorld(i, { ...start, kind: 'blast', ...bad }), 0);
  records.push({
    id: worlds[i],
    type: profiles[i][0],
    plots: 135,
    cells,
    plants,
    patchesWithFlowers,
    changed,
    events,
  });
}
for (let i = 0; i < 5; i++) {
  const [x, z] = starts[i];
  assert(
    strikeWorld(i, { ...worldPoint(i, x, tower - z), kind: 'blast', radius: 5, actor: 'monster' }) > 0,
  );
}
assert(patches.every((m, k) => (k < 5 ? !m.size : m.size > 0)));
assert(showers.length <= 640);
tick(37);
assert(patches.every((m) => m.size === 0));
const sum = (k) => records.reduce((n, q) => n + q[k], 0);
const result = { records, plots: sum('plots'), cells: sum('cells'), plants: sum('plants'), durations };
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 2));
console.log('PASS', result.plots, result.cells, result.plants);
