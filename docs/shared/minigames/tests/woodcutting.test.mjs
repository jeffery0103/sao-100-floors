import test from 'node:test';
import assert from 'node:assert/strict';
import { createWoodcutting } from '../woodcutting.js';
import { TREES } from '../sample-data.js';
import { run } from './helpers.mjs';

// 樵夫：力道到綠區中央才放手；缺口到目標深度換背面；鉸鏈剩一成放手；倒下時立刻退開
function fellTree(g, { side, notchTo = 0.33, stopHinge = 0.1, retreat = true } = {}) {
  g.choose({ side: side ?? g.state.target });
  const [lo, hi] = g.state.powerBand;
  for (let t = 0; t < 60 && g.phase === 'notch'; t += 0.05) {
    const st = g.state;
    if (st.notch >= notchTo) { g.choose({ next: true }); break; }
    if (!st.holding) g.press(); else if (st.power >= (lo + hi) / 2) g.release();
    g.step(0.05);
  }
  return run(g, (st, gg) => {
    if (st.phase === 'back') { if (st.hinge > stopHinge) { if (!st.holding) gg.press(); } else gg.release(); }
    if (st.phase === 'fall' && retreat) gg.choose({ retreat: true });
  }, 120);
}

test('伐木：順傾向開缺口、留鉸鏈、退開 → 倒向正確、高品質', () => {
  for (const tree of TREES) {
    const r = fellTree(createWoodcutting({ tree, seed: 1 }));
    assert.equal(r.status, 'success', `${tree.id} ${r.reason}`);
    assert.ok(['good', 'perfect'].includes(r.quality), `${tree.id} ${r.quality}`);
  }
});

test('伐木：缺口開錯邊，樹順傾向倒到另一側', () => {
  const tree = TREES[0];
  const r = fellTree(createWoodcutting({ tree, seed: 1 }), { side: -1 });
  assert.equal(r.status, 'fail'); assert.equal(r.reason, 'wrong-fall');
});

test('伐木：背面鋸穿沒留鉸鏈，樹失控；缺口太深提早倒', () => {
  const g = createWoodcutting({ tree: TREES[3], seed: 1 });
  fellTree(g, { stopHinge: -1 });
  assert.ok(g.events().some((e) => e.type === 'barber-chair'));
  const deep = createWoodcutting({ tree: TREES[0], seed: 1 });
  fellTree(deep, { notchTo: 0.7 });
  assert.ok(deep.events().some((e) => e.type === 'creak' && e.early));
});

test('伐木：沒退開扣分；非法輸入不丟錯；同種子相同', () => {
  const a = fellTree(createWoodcutting({ tree: TREES[0], seed: 2 }));
  const b = fellTree(createWoodcutting({ tree: TREES[0], seed: 2 }), { retreat: false });
  assert.ok(b.score < a.score);
  assert.deepEqual(fellTree(createWoodcutting({ tree: TREES[2], seed: 5 })), fellTree(createWoodcutting({ tree: TREES[2], seed: 5 })));
  const g = createWoodcutting({ tree: TREES[0] });
  assert.equal(g.choose({ next: true }).reason, 'not-now');
  g.choose({ side: 1 }); assert.equal(g.choose({ next: true }).reason, 'no-notch');
});
