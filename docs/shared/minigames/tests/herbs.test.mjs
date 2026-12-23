import test from 'node:test';
import assert from 'node:assert/strict';
import { createHerbGathering } from '../herbs.js';
import { HERBS } from '../sample-data.js';
import { run } from './helpers.mjs';

const dig = HERBS.find((h) => h.method === 'dig');
const pinch = HERBS.find((h) => h.method === 'pinch');
const findTarget = (g) => g.state.plants.find((p) => p.variant === 0).i;
function toExtract(g, tool) {
  g.choose({ plant: findTarget(g) });
  g.press(); run(g, (st) => st.soil > 0.05 ? null : g.release(), 5);
  if (g.phase === 'clear') g.release();
  g.choose({ tool: tool || g.state.herb.method });
}
// 穩定施力：壓力到綠區上緣前放手，並對準根向
const steady = (st, g) => {
  if (st.phase !== 'extract' || !st.branch) return;
  g.choose({ angle: st.branch.angle });
  if (st.pressure < st.band[1] - 0.08) { if (!st.holding) g.press(); } else g.release();
};
const holdState = (g) => g.state.holding;

test('流程：辨認 → 撥土 → 選工具 → 順根施力 → 完整根，高品質', () => {
  const g = createHerbGathering({ herb: dig, seed: 1, hour: 12 });
  assert.equal(g.phase, 'find');
  assert.equal(g.state.plants.filter((p) => p.variant === 0).length, 1);
  toExtract(g);
  assert.equal(g.phase, 'extract');
  const r = run(g, steady, 60);
  assert.equal(r.status, 'success'); assert.equal(r.intact, 1); assert.ok(['good', 'perfect'].includes(r.quality));
});

test('認錯相似種會提示差異並降低新鮮度，踩壞四次失敗', () => {
  const g = createHerbGathering({ herb: dig, seed: 2 });
  const wrong = g.state.plants.find((p) => p.variant === 1).i;
  const r = g.choose({ plant: wrong });
  assert.equal(r.correct, false); assert.equal(r.difference, dig.difference);
  assert.ok(g.state.freshness < 1);
  for (let k = 0; k < 3; k += 1) g.choose({ plant: wrong });
  assert.equal(g.result().reason, 'trampled');
});

test('猛拉：壓力超過上限，根一段段斷掉', () => {
  const g = createHerbGathering({ herb: dig, seed: 3 });
  toExtract(g);
  const r = run(g, (st, gg) => { if (st.phase === 'extract' && !st.holding) gg.press(); }, 60);
  assert.ok(g.events().some((e) => e.type === 'snap'));
  assert.equal(r.status, 'fail'); assert.equal(r.reason, 'snapped');
});

test('偏離根向更容易斷；工具選錯降低品質', () => {
  const good = createHerbGathering({ herb: dig, seed: 4 }); toExtract(good);
  const rGood = run(good, steady, 60);
  const bad = createHerbGathering({ herb: dig, seed: 4 }); toExtract(bad, 'cut');
  const rBad = run(bad, steady, 60);
  assert.ok(rBad.score < rGood.score); assert.equal(rBad.toolOk, false);
  const off = createHerbGathering({ herb: dig, seed: 4 }); toExtract(off);
  const rOff = run(off, (st, gg) => { if (st.phase === 'extract' && st.branch) { gg.choose({ angle: st.branch.angle > 0 ? -90 : 90 }); if (st.pressure < 0.62) { if (!st.holding) gg.press(); } else gg.release(); } }, 60);
  assert.ok((rOff.intact ?? 0) < 1);
});

test('撥土過頭會刮傷；摘花時段影響新鮮度', () => {
  const g = createHerbGathering({ herb: pinch, seed: 5, hour: 6 });
  g.choose({ plant: findTarget(g) }); g.press(); g.step(3); g.release();
  assert.ok(g.events().some((e) => e.type === 'scuff'));
  const day = createHerbGathering({ herb: pinch, seed: 5, hour: 14 });
  assert.ok(day.state.freshness < createHerbGathering({ herb: pinch, seed: 5, hour: 6 }).state.freshness);
  assert.equal(holdState(g), false);
});

test('非法輸入不丟錯；同種子田地相同；自動完成', () => {
  const a = createHerbGathering({ herb: dig, seed: 7 }), b = createHerbGathering({ herb: dig, seed: 7 });
  assert.deepEqual(a.state.plants, b.state.plants);
  assert.equal(a.choose({ plant: 99 }).reason, 'bad-plant');
  assert.equal(a.choose({ tool: 'dig' }).reason, 'not-now');
  assert.equal(a.autoComplete('perfect').outcome.item, dig.item);
});

test('snapshot carries optional herb art for the reference card', () => {
  const g = createHerbGathering({ herb: { ...dig, art: 'x.webp' }, seed: 1 });
  assert.equal(g.state.herb.art, 'x.webp');
  assert.equal(createHerbGathering({ herb: dig, seed: 1 }).state.herb.art, null);
});
