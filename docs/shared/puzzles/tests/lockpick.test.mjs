import test from 'node:test';
import assert from 'node:assert/strict';
import { createLockpick, loadPuzzle, createPuzzle, LOCK_TIERS } from '../puzzles.js';

const seeded = (s = 1) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const hit = (g) => { const s = g.state.slots[g.state.stage]; return g.attempt(s.angle, s.at + g.tier.window / 2); };

test('四級寶箱：段數、容差與時間窗逐級收緊', () => {
  let prev = null;
  for (const tier of [1, 2, 3, 4]) {
    const g = createLockpick({ tier, rng: seeded(tier) });
    assert.equal(g.state.slots.length, tier);
    if (prev) { assert.ok(g.tier.tolerance < prev.tolerance); assert.ok(g.tier.window < prev.window); }
    prev = g.tier;
    let r;
    for (let i = 0; i < tier; i += 1) r = hit(g);
    assert.equal(r.result, 'open'); assert.equal(r.wear, 0);
    assert.equal(g.result().status, 'solved');
    assert.equal(g.state.openedBy, 'pick');
  }
});

test('同一 rng 產生相同刻槽；邊界含在內', () => {
  const a = createLockpick({ tier: 3, rng: seeded(42) });
  const b = createLockpick({ tier: 3, rng: seeded(42) });
  assert.deepEqual(a.state.slots, b.state.slots);
  const s = a.state.slots[0];
  assert.equal(a.attempt(s.angle + LOCK_TIERS[3].tolerance, s.at).result, 'pass');
  const s2 = a.state.slots[1];
  assert.equal(a.attempt(s2.angle - 10 + 360, s2.at + LOCK_TIERS[3].window).result, 'pass');
});

test('失敗只回報耗損，保留段數，永不鎖死', () => {
  const g = createLockpick({ tier: 2, rng: seeded(5) });
  hit(g);
  const s = g.state.slots[1];
  let wear = 0;
  for (let i = 0; i < 50; i += 1) {
    const r = g.attempt(s.angle + 90, s.at);
    assert.equal(r.result, 'miss'); assert.deepEqual(r.why, ['right']);
    wear += r.wear;
  }
  assert.equal(wear, 50); assert.equal(g.state.stage, 1);
  assert.equal(g.result().status, 'playing');
  const early = g.attempt(s.angle, Math.max(0, s.at - 0.01));
  if (s.at > 0) assert.deepEqual(early.why, ['early']);
  assert.equal(hit(g).result, 'open');
});

test('時機省略時用注入的 now()', () => {
  let ms = 0;
  const g = createLockpick({ tier: 1, rng: seeded(8), now: () => ms });
  const s = g.state.slots[0];
  ms = (s.at + g.tier.window + 0.05) * 1000;
  assert.deepEqual(g.attempt(s.angle).why, ['late']);
  ms = (3 + s.at + 0.1) * 1000;
  assert.equal(g.attempt(s.angle).result, 'open');
});

test('開鎖工具直接開啟；已開啟不重複', () => {
  const g = createLockpick({ tier: 4, rng: seeded(3) });
  hit(g);
  const r = g.unlockWithTool();
  assert.deepEqual([r.result, r.tool], ['open', 1]);
  assert.equal(g.unlockWithTool().reason, 'finished');
  assert.equal(g.attempt(0, 0).reason, 'finished');
});

test('非法輸入不丟錯', () => {
  assert.equal(createLockpick({ tier: 5 }).reason, 'bad_tier');
  const g = createLockpick({ tier: 1, rng: seeded(1) });
  assert.equal(g.attempt('x', 0).reason, 'bad_angle');
  assert.equal(g.attempt(10, 4).reason, 'bad_timing');
  assert.equal(g.attempt(10, -1).reason, 'bad_timing');
  assert.equal(g.state.tries, 0);
});

test('存檔讀回保留段數；開啟後重讀不重開', () => {
  const g = createPuzzle('lockpick', { tier: 3, rng: seeded(11) });
  hit(g);
  g.attempt(g.state.slots[1].angle + 180, 0);
  const data = JSON.parse(JSON.stringify(g.toJSON()));
  const h = loadPuzzle(data, { rng: seeded(99), now: () => 0 });
  assert.deepEqual(h.state.slots, g.state.slots);
  assert.deepEqual([h.state.stage, h.state.fails], [1, 1]);
  hit(h); assert.equal(hit(h).result, 'open');
  const again = loadPuzzle(JSON.parse(JSON.stringify(h.toJSON())));
  assert.equal(again.unlockWithTool().reason, 'finished');
  assert.equal(loadPuzzle({ ...data, v: 0 }).reason, 'bad_version');
  assert.equal(createLockpick({ tier: 1 }).load({ ...data, type: 'sequence' }).reason, 'bad_type');
});
