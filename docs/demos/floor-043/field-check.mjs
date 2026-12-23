// 在 Node.js 下驗收地圖取樣、五片花海的傷痕隔離及恢復週期。
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { fields, locate, sample, margin, pitch, configure, recipes, species } from './field-plan.js';
import {
  pollinate,
  cooldown,
  strike,
  trample,
  restore,
  condition,
  durations,
  tick,
  patches,
  showers,
  clock,
} from './field-events.js';
import { point, step } from './layout.js';
const at = (i, x, r) => {
  const [east, , south] = point((i + 0.5) * step, r, x);
  return { x: east, z: south };
};
const summary = [];
const tmp = {};
for (let i = 0; i < fields.length; i++) {
  const seen = new Set(),
    area = [],
    heights = [],
    tones = new Set();
  let total = 0;
  for (let row = 0; row < 9; row++)
    for (let col = -3; col <= 3; col++) {
      const r = 1170 + 186 * row,
        x = col * Math.min(1.85, ((r - 1110) * 0.28) / 100) * 94;
      const a = Math.floor(x / pitch),
        d = Math.floor(r / pitch);
      let number = 0;
      for (let u = a - 10; u < a + 10; u++)
        for (let v = d - 10; v < d + 10; v++) {
          if (!sample(i, u, v, tmp)) continue;
          assert(margin(i, tmp.x, tmp.r) > 0);
          assert(!seen.has(tmp.id));
          seen.add(tmp.id);
          tones.add(Math.floor(tmp.tone));
          number++;
          heights.push(tmp.size);
          if (number === 1) {
            const q = {};
            assert(sample(i, u, v, q));
            assert.deepEqual(tmp, q);
          }
        }
      total += number;
      area.push(number);
    }
  assert(total > 9000 && tones.size > 155);
  const p = at(i, 23, 1235),
    [a, d] = locate(i, p);
  assert(Math.abs(a - 23) + Math.abs(d - 1235) < 1e-7);
  const counts = {};
  for (const [kind, life] of Object.entries(durations)) {
    const hit = { ...p, kind, radius: kind === 'step' ? 0.5 : kind === 'blast' ? 4.2 : 1.2 };
    if (kind === 'slash') {
      const q = at(i, 28, 1240);
      hit.toX = q.x;
      hit.toZ = q.z;
    }
    const n = strike(hit);
    assert(n > 0);
    assert.equal(strike(hit), 0);
    assert.equal(condition(i).damaged, n);
    counts[kind] = n;
    assert(patches.every((s, j) => i === j || s.size === 0));
    tick(life * 0.7);
    assert(condition(i).sprouting > 0);
    tick(life * 0.3 + 1);
    assert.equal(patches[i].size, 0);
  }
  restore();
  assert(strike({ ...p, kind: 'blast' }) > 0);
  const before = condition(i).remaining;
  tick(1);
  trample({ ...p, actor: 'player' });
  assert(condition(i).remaining <= before);
  tick(12);
  assert(strike({ ...p, kind: 'blast' }) === 0);
  assert(condition(i).remaining > before - 2);
  restore();
  summary.push({
    id: fields[i],
    name: species[i][0],
    plots: area.length,
    samples: area.length * 400,
    plants: total,
    heightRange: [Math.min(...heights), Math.max(...heights)].map((n) => +n.toFixed(2)),
    toneBins: tones.size,
    counts,
  });
}
assert.equal(strike({ ...at(2, 85 * Math.sin(0.009 * 1225), 1225), radius: 0.91 }), 0);
assert.equal(strike({ x: 0, z: 0, radius: 2 }), 0);
for (const bad of [
  null,
  {},
  { x: Infinity, z: 3 },
  { x: 1, z: 2, kind: 'wrong' },
  { ...at(0, 1, 1280), radius: -2 },
  { ...at(0, 2, 1292), toX: 0, toZ: 0 },
  { ...at(1, 7, 1486), radius: 1000 },
])
  assert.equal(strike(bad), 0);
assert(!configure(0, { density: Infinity }));
assert(configure(1, { seed: 821 }));
assert.equal(recipes[0].seed, 0);
assert(configure(1, { seed: 0 }));
for (let i = 0; i < 5; i++)
  assert(strike({ ...at(i, 10, 1360), radius: 3, actor: 'boss', kind: 'blast' }) > 0);
assert(patches.every((s,i) => i<fields.length ? s.size>0 : s.size===0));
assert(showers.length <= 640);
for (let j = 0; j < 4; j++) strike({ ...at(0, 80 + 26 * j, 1460), radius: 12, kind: 'blast' });
assert.equal(patches[0].size, 18000);
assert(showers.length <= 640);
tick(37);
assert(patches.every((s) => !s.size));
restore();
assert.equal(showers.length, 0);
for (let i = 0; i < 5; i++) {
  const p = at(i, 21, 1365);
  assert.equal(pollinate(i, 21, 1365), 0);
  const count = strike({ ...p, kind: 'blast', radius: 3 });
  strike({ ...at(i, 42, 1365), kind: 'blast', radius: 3 });
  tick(4);
  const states = [...patches[i].values()].map((v) => [v, v.end, (clock.value - v.start) / v.life]);
  assert.equal(pollinate(i, 21, 1365), count);
  for (const [v, end, f] of states) {
    assert(Math.abs((clock.value - v.start) / v.life - f) < 1e-6);
    assert(Math.abs((v.end - clock.value) / (end - clock.value) - (v.x < 30 ? 0.5 : 1)) < 1e-6);
  }
  assert.equal(pollinate(i, 21, 1365), 0);
  assert.equal(cooldown(i), 60);
  tick(19);
  assert([...patches[i].values()].every((v) => v.x > 30));
  tick(42);
  assert.equal(cooldown(i), 0);
  assert.equal(patches[i].size, 0);
}
const result = {
  pollination: '5/5',
  summary,
  durations,
  totalPlots: summary.reduce((n, f) => n + f.plots, 0),
  totalCells: summary.reduce((n, f) => n + f.samples, 0),
  totalPlants: summary.reduce((n, f) => n + f.plants, 0),
};
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 2));
console.log('PASS', result.totalPlots, result.totalCells, result.totalPlants);
