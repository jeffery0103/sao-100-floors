import test from 'node:test';
import assert from 'node:assert/strict';
import { createCooking } from '../cooking.js';
import { createBugCatching } from '../bugs.js';
import { DISHES, BUGS } from '../sample-data.js';
import { run } from './helpers.mjs';

// 廚師：等速切、火力停在區中央、熟度到標記就動作
const chef = (st, g) => {
  if (!st.step) return;
  if (st.step.do === 'chop') { if (Math.round(st.time * 20) % 6 === 0) { g.press(); g.release(); } return; }
  const mid = (st.band[0] + st.band[1]) / 2;
  if (st.heat < mid) { if (!st.holding) g.press(); } else g.release();
  if (st.step.at !== undefined && st.doneness >= st.step.at) g.choose({ [st.step.do]: st.step.do === 'add' ? st.step.item : true });
};

test('料理：每道範例菜都能依步驟完成，品質良好以上', () => {
  for (const dish of DISHES) {
    const r = run(createCooking({ dish, seed: 1 }), chef, 120);
    assert.equal(r.status, 'success', `${dish.id} ${r.reason}`);
    assert.ok(['good', 'perfect'].includes(r.quality), `${dish.id} ${r.quality} ${r.score}`);
  }
});

test('料理：大火不管會焦；錯過起鍋過熟；切的節奏不均扣分', () => {
  const d = DISHES[0];
  const burnt = run(createCooking({ dish: d, seed: 1 }), (st, g) => { if (st.step?.do === 'chop') { g.press(); g.release(); } else if (!st.holding) g.press(); }, 120);
  assert.equal(burnt.status, 'fail'); assert.equal(burnt.reason, 'burnt');
  const lazy = run(createCooking({ dish: { ...d, steps: [{ do: 'heat', band: 'mid', secs: 2 }, { do: 'serve', at: 0.6 }] }, seed: 1 }), (st, g) => { const mid = 0.52; if (st.heat < mid) { if (!st.holding) g.press(); } else g.release(); }, 120);
  assert.equal(lazy.reason, 'overcooked');
  const even = createCooking({ dish: { ...d, steps: [{ do: 'chop', count: 4 }] } });
  for (const t of [0.3, 0.3, 0.3]) { even.press(); even.release(); even.step(t); } even.press();
  const uneven = createCooking({ dish: { ...d, steps: [{ do: 'chop', count: 4 }] } });
  for (const t of [0.1, 0.6, 0.2]) { uneven.press(); uneven.release(); uneven.step(t); } uneven.press();
  assert.ok(even.result().score > uneven.result().score);
});

test('料理：加錯料拒絕、時機不對回報', () => {
  const g = createCooking({ dish: { id: 'x', name: 'x', item: 'x', steps: [{ do: 'add', item: '果汁', at: 0.2 }, { do: 'serve', at: 0.3 }] } });
  assert.equal(g.choose({ add: '鹽' }).reason, 'wrong-item');
  assert.equal(g.choose({ serve: true }).reason, 'not-now');
  assert.ok(g.choose({ add: '果汁' }).timing < 0.5);
});

const bug = BUGS[0];
// 捕蟲手：蟲停著時才前進，進入範圍後等它停下再揮網
const catcher = (st, g) => {
  if (st.phase === 'approach') { if (st.resting && st.alert < 0.6) { if (!st.holding) g.press(); } else g.release(); }
  if (st.phase === 'swing' && st.resting) g.choose({ x: st.pos.x, y: st.pos.y });
};

test('捕蟲：輕步靠近、停歇時揮網 → 完整捕獲', () => {
  for (const b of BUGS) {
    const r = run(createBugCatching({ bug: b, seed: 2 }), catcher, 120);
    assert.equal(r.status, 'success', `${b.id} ${r.reason}`); assert.equal(r.intact, true);
  }
});

test('捕蟲：衝過去會驚飛三次失敗；亂揮網落空增加警覺', () => {
  const r = run(createBugCatching({ bug: BUGS[7], seed: 1 }), (st, g) => { if (st.phase === 'approach' && !st.holding) g.press(); if (st.phase === 'swing') g.choose({ x: 0, y: 0 }); }, 120);
  assert.equal(r.status, 'fail'); assert.equal(r.reason, 'fled');
  const g = createBugCatching({ bug, seed: 1 });
  run(g, (st, gg) => { if (st.phase === 'approach' && st.resting) gg.press(); else gg.release(); }, 30);
  if (g.phase === 'swing') { const a = g.state.alert; g.choose({ x: 1 - g.state.pos.x, y: 1 - g.state.pos.y }); assert.ok(g.state.alert > a); }
  assert.equal(createBugCatching({ bug }).choose({ x: 0.5, y: 0.5 }).reason, 'not-now');
});

test('捕蟲：飛行中網到翅膀受損，品質較低；同種子軌跡相同', () => {
  const a = createBugCatching({ bug, seed: 4 }), b = createBugCatching({ bug, seed: 4 });
  a.step(3); b.step(3); assert.deepEqual(a.state, b.state);
  const g = createBugCatching({ bug, seed: 4, difficulty: 'easy' });
  const r = run(g, (st, gg) => {
    if (st.phase === 'approach') { if (st.resting) gg.press(); else gg.release(); }
    if (st.phase === 'swing' && !st.resting) gg.choose({ x: st.pos.x, y: st.pos.y });
  }, 120);
  if (r.status === 'success') assert.equal(r.intact, false);
});
