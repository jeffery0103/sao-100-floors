import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrew } from '../alchemy.js';
import { craftWithOutcome } from '../core.js';
import { BREWS } from '../sample-data.js';
import { createLifeSkills } from '../../life-skills/life-skills.js';

const R = BREWS[0];
function grindAll(g) {
  while (g.phase === 'grind') {
    const st = g.state.grinding;
    g.press();
    while (g.state.grinding.fineness < st.target - 0.05) g.step(0.05);
    g.release();
    g.choose({ next: true });
  }
}
// 控火：低於帶中央就按住，高於就放開
function heatTo(g, secs, over = 0) {
  const mid = (g.state.band[0] + g.state.band[1]) / 2 + over;
  for (let t = 0; t < secs; t += 0.05) { if (g.state.temp < mid) g.press(); else g.release(); g.step(0.05); }
}
function brew(g, { order = R.order, dir = R.stir.dir, turns = R.stir.turns, hot = false } = {}) {
  grindAll(g); heatTo(g, 8, hot ? 6 : 0);
  for (const id of order) { g.choose({ add: id }); heatTo(g, 1, hot ? 6 : 0); }
  for (let k = 0; k < turns; k += 1) { g.choose({ stir: dir }); heatTo(g, 0.6, hot ? 6 : 0); }
  g.release();
  return g.choose({ decant: true }).outcome;
}

test('依序投料、溫度在帶內、方向與圈數正確 → 成功，顏色到目標', () => {
  const g = createBrew({ recipe: R, seed: 1 });
  assert.equal(g.phase, 'grind');
  const r = brew(g);
  assert.equal(r.status, 'success'); assert.ok(['good', 'perfect'].includes(r.quality), r.quality);
  assert.deepEqual(r.color, R.color); assert.equal(r.variant, null);
});

test('順序錯誤降品質；兩樣以上錯序做出失敗品', () => {
  const r3 = BREWS.find((x) => x.order.length === 3);
  const ok = brew(createBrew({ recipe: r3, seed: 1 }), { order: r3.order, dir: r3.stir.dir, turns: r3.stir.turns });
  const one = brew(createBrew({ recipe: r3, seed: 1 }), { order: [r3.order[1], r3.order[0], r3.order[2]], dir: r3.stir.dir, turns: r3.stir.turns });
  assert.ok(one.score < ok.score);
  const bad = brew(createBrew({ recipe: r3, seed: 1 }), { order: [...r3.order].reverse(), dir: r3.stir.dir, turns: r3.stir.turns });
  assert.equal(bad.status, 'fail'); assert.equal(bad.reason, 'order'); assert.equal(bad.name, r3.failure.name);
});

test('攪太多變混濁；沒攪就出鍋顏色不對', () => {
  const over = brew(createBrew({ recipe: R, seed: 1 }), { turns: R.stir.turns * 3 });
  assert.equal(over.status, 'fail'); assert.equal(over.reason, 'color');
  const none = brew(createBrew({ recipe: R, seed: 1 }), { turns: 0 });
  assert.equal(none.reason, 'color');
});

test('變種：逆向攪拌得到逆紋版；過熱得到濃版', () => {
  const rev = brew(createBrew({ recipe: R, seed: 1 }), { dir: R.stir.dir === 'cw' ? 'ccw' : 'cw', turns: Math.ceil(R.stir.turns / 0.6) });
  assert.equal(rev.variant?.id, 'mirror'); assert.equal(rev.item, `${R.id}_mirror`);
  const hot = brew(createBrew({ recipe: R, seed: 1 }), { hot: true });
  assert.equal(hot.variant?.id, 'strong');
});

test('一直加火會溢鍋；缺料不能攪拌', () => {
  const g = createBrew({ recipe: R, seed: 1 }); grindAll(g);
  assert.equal(g.choose({ stir: 'cw' }).reason, 'not-all-added');
  g.press(); g.step(20);
  assert.equal(g.result().reason, 'boil-over');
});

test('接 S17：成功才 craft，品質與變種寫入背包', () => {
  const recipes = [{ id: R.id, kind: 'brew', inputs: Object.fromEntries(R.order.map((i) => [i, 1])), output: { item: R.item } }];
  const ls = createLifeSkills({ recipes, inventory: Object.fromEntries(R.order.map((i) => [i, 2])) });
  const fail = { status: 'fail' };
  assert.equal(craftWithOutcome(ls.recipes, recipes, R.id, fail).ok, false);
  assert.equal(ls.inventory.count(R.order[0]), 2);
  const r = brew(createBrew({ recipe: R, seed: 1 }));
  const c = craftWithOutcome(ls.recipes, recipes, R.id, r);
  assert.equal(c.ok, true); assert.equal(c.quality, r.quality); assert.equal(ls.inventory.count(R.item), 1);
  assert.equal(ls.inventory.count(R.order[0]), 1);
  assert.equal(recipes[0].quality, undefined, '暫時覆寫後還原');
});

test('同種子同操作結果相同；難度放寬溫度帶', () => {
  assert.deepEqual(brew(createBrew({ recipe: R, seed: 3 })), brew(createBrew({ recipe: R, seed: 3 })));
  const e = createBrew({ recipe: R, difficulty: 'easy' }).state.band, h = createBrew({ recipe: R, difficulty: 'hard' }).state.band;
  assert.ok(e[1] - e[0] > h[1] - h[0]);
});

test('提示用 names 顯示材料名稱，缺名時退回 ID', () => {
  const [a, b2] = R.order;
  const g = createBrew({ recipe: R, seed: 1, names: { [a]: '甲草' } });
  grindAll(g);
  const line = g.hints()[0];
  assert.ok(line.includes('甲草'), line);
  assert.ok(!line.includes(a), line);
  if (b2) assert.ok(line.includes(b2), line);
  assert.equal(g.state.recipe.orderNames[0], '甲草');
  const f = createBrew({ recipe: R, seed: 1, names: (id) => `名-${id}` });
  assert.ok(f.hints()[0].includes(`名-${a}`));
});

test('研磨要按住：點一下不前進，按住隨時間推進，放開就停', () => {
  const g = createBrew({ recipe: R, seed: 1 });
  g.press(); g.release(); g.step(1);
  assert.equal(g.state.grinding.fineness, 0, '點一下不應推進');
  g.press(); g.step(0.5);
  const held = g.state.grinding.fineness;
  assert.ok(held > 0, '按住應推進');
  g.release(); g.step(2);
  assert.equal(g.state.grinding.fineness, held, '放開後不再推進');
});
