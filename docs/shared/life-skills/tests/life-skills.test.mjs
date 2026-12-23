import test from 'node:test';
import assert from 'node:assert/strict';
import { createLifeSkills, createInventory, createRecipes } from '../life-skills.js';

function setup(extra = {}) {
  let t = 0, h = 12;
  const events = [];
  const ls = createLifeSkills({
    now: () => t, hour: () => h,
    nodes: [
      { id: 'bush', item: 'berry', amount: 1, respawnMs: 60000, durationMs: 2000, xp: 2 },
      { id: 'moonflower', item: 'petal', durationMs: 1000, hours: [20, 4] },
    ],
    recipes: [{ id: 'soup', kind: 'brew', inputs: { berry: 2 }, output: { item: 'fruit-soup' }, xp: 3,
      quality: (lv) => (lv >= 2 ? 'good' : 'normal') }],
    effects: { 'fruit-soup': { status: 'well_fed', duration_s: 60 } },
    onEffect: (e) => events.push(e),
    ...extra,
  });
  return { ls, events, tick: (ms) => { t += ms; }, setHour: (x) => { h = x; } };
}

function gatherOnce(s, id = 'bush') {
  assert.equal(s.ls.gather.start(id).ok, true);
  s.tick(2000);
  return s.ls.gather.complete();
}

test('#413 兩份野果煮一碗果湯，使用只扣一碗、只發一次效果', () => {
  const s = setup();
  gatherOnce(s); s.tick(60000); gatherOnce(s);
  assert.equal(s.ls.inventory.count('berry'), 2);
  const r = s.ls.recipes.craft('soup');
  assert.deepEqual([r.ok, r.item, r.amount, r.quality], [true, 'fruit-soup', 1, 'normal']);
  assert.equal(s.ls.inventory.count('berry'), 0);
  s.ls.inventory.add('fruit-soup', 1);
  assert.equal(s.ls.use.use('fruit-soup').ok, true);
  assert.equal(s.ls.inventory.count('fruit-soup'), 1);
  assert.equal(s.events.length, 1);
  assert.deepEqual(s.events[0].effect, { status: 'well_fed', duration_s: 60 });
});

test('#413 取消讀條不加熟練度、不給物品、不進冷卻', () => {
  const s = setup();
  s.ls.gather.start('bush'); s.tick(1000);
  assert.ok(s.ls.gather.progress() > 0.4);
  assert.equal(s.ls.gather.cancel(), true);
  assert.equal(s.ls.proficiency.xp('gather'), 0);
  assert.equal(s.ls.inventory.count('berry'), 0);
  assert.equal(s.ls.gather.status('bush'), 'ready');
  assert.equal(s.ls.gather.complete().ok, false);
});

test('#413 讀檔不重複套用效果，重送同一 useId 被拒', () => {
  const s = setup();
  s.ls.inventory.add('fruit-soup', 1);
  const { event } = s.ls.use.use('fruit-soup');
  const saved = JSON.parse(JSON.stringify(s.ls.toJSON()));
  const s2 = setup();
  assert.equal(s2.ls.load(saved), true);
  assert.equal(s2.events.length, 0);
  assert.equal(s2.ls.use.wasApplied(event.useId), true);
  s2.ls.inventory.add('fruit-soup', 1);
  assert.equal(s2.ls.use.use('fruit-soup', event.useId).reason, 'duplicate');
  assert.equal(s2.ls.inventory.count('fruit-soup'), 1);
  const next = s2.ls.use.use('fruit-soup');
  assert.equal(next.ok, true);
  assert.notEqual(next.event.useId, event.useId);
});

test('材料不足整筆拒絕、不扣料', () => {
  const s = setup();
  s.ls.inventory.add('berry', 1);
  const r = s.ls.recipes.craft('soup');
  assert.equal(r.reason, 'missing');
  assert.deepEqual(r.missing, [{ item: 'berry', need: 2, have: 1 }]);
  assert.equal(s.ls.inventory.count('berry'), 1);
  assert.equal(s.ls.proficiency.xp('brew'), 0);
});

test('多種材料缺一樣也不扣其他', () => {
  const inv = createInventory({ a: 5 });
  const r = createRecipes({ recipes: [{ id: 'x', inputs: { a: 1, b: 1 }, output: { item: 'y' } }], inventory: inv });
  assert.equal(r.craft('x').ok, false);
  assert.equal(inv.count('a'), 5);
});

test('重生時間與存讀冷卻', () => {
  const s = setup();
  gatherOnce(s);
  assert.equal(s.ls.gather.status('bush'), 'respawning');
  assert.equal(s.ls.gather.start('bush').reason, 'respawning');
  const saved = s.ls.toJSON();
  s.tick(59999);
  assert.equal(s.ls.gather.status('bush'), 'respawning');
  s.tick(1);
  assert.equal(s.ls.gather.status('bush'), 'ready');
  const s2 = setup(); s2.ls.load(saved);
  assert.equal(s2.ls.gather.status('bush'), 'respawning');
});

test('時段限定，跨午夜', () => {
  const s = setup();
  assert.equal(s.ls.gather.status('moonflower'), 'closed');
  s.setHour(23); assert.equal(s.ls.gather.status('moonflower'), 'ready');
  s.setHour(3); assert.equal(s.ls.gather.status('moonflower'), 'ready');
  s.setHour(4); assert.equal(s.ls.gather.start('moonflower').reason, 'closed');
});

test('讀條未完成不能領、忙碌中不能開新讀條', () => {
  const s = setup();
  s.ls.gather.start('bush');
  assert.equal(s.ls.gather.start('bush').reason, 'busy');
  s.tick(1999);
  assert.equal(s.ls.gather.complete().reason, 'not-done');
});

test('熟練度按種類分開，等級與品質', () => {
  const s = setup();
  gatherOnce(s);
  assert.equal(s.ls.proficiency.xp('gather'), 2);
  assert.equal(s.ls.proficiency.xp('brew'), 0);
  for (let i = 0; i < 4; i++) { s.ls.inventory.add('berry', 2); s.ls.recipes.craft('soup'); }
  assert.equal(s.ls.proficiency.xp('brew'), 12);
  assert.equal(s.ls.proficiency.level('brew'), 2);
  assert.equal(s.ls.proficiency.level('gather'), 1);
  s.ls.inventory.add('berry', 2);
  assert.equal(s.ls.recipes.craft('soup').quality, 'good');
});

test('不可使用或沒有庫存時不發事件；未知版本讀檔不改動', () => {
  const s = setup();
  assert.equal(s.ls.use.use('berry').reason, 'not-usable');
  assert.equal(s.ls.use.use('fruit-soup').reason, 'none-left');
  assert.equal(s.events.length, 0);
  s.ls.inventory.add('berry', 3);
  assert.equal(s.ls.load({ v: 99 }), false);
  assert.equal(s.ls.inventory.count('berry'), 3);
});

test('讀檔失敗回傳 false、不丟錯、前後 toJSON 完全一致', () => {
  const s = setup();
  s.ls.inventory.add('berry', 2);
  gatherOnce(s);
  s.ls.inventory.add('fruit-soup', 1); s.ls.use.use('fruit-soup');
  const before = JSON.stringify(s.ls.toJSON());
  const good = s.ls.toJSON();
  const bad = [
    null, undefined, 42, 'x', [], { v: 99 }, { v: 1 },
    { v: 1, inventory: {}, use: { applied: 1 } },
    { ...good, inventory: { berry: -1 } },
    { ...good, inventory: { berry: 1.5 } },
    { ...good, inventory: [] },
    { ...good, proficiency: { brew: 'x' } },
    { ...good, gather: {} },
    { ...good, gather: { readyAt: { bush: 'soon' } } },
    { ...good, use: { applied: [1], seq: 0 } },
    { ...good, use: { applied: [], seq: -1 } },
    { ...good, use: undefined },
  ];
  for (const d of bad) {
    let r;
    assert.doesNotThrow(() => { r = s.ls.load(d); });
    assert.equal(r, false);
    assert.equal(JSON.stringify(s.ls.toJSON()), before);
  }
  assert.equal(s.ls.load(JSON.parse(before)), true);
  assert.equal(JSON.stringify(s.ls.toJSON()), before);
});

test('配方投入或產出數量為負數、零、小數或不安全整數時整筆拒絕', () => {
  for (const [inputs, output] of [
    [{ berry: -2 }, { item: 'soup' }], [{ berry: 0 }, { item: 'soup' }], [{ berry: 1.5 }, { item: 'soup' }],
    [{ berry: Number.MAX_SAFE_INTEGER + 1 }, { item: 'soup' }],
    [{ berry: 2 }, { item: 'soup', amount: -1 }], [{ berry: 2 }, { item: 'soup', amount: 0 }],
    [{ berry: 2 }, { item: 'soup', amount: 0.5 }], [{ berry: 2 }, { item: 'soup', amount: 2 ** 60 }],
  ]) {
    const s = setup({ recipes: [{ id: 'bad', kind: 'brew', inputs, output, xp: 3 }] });
    s.ls.inventory.add('berry', 2);
    const before = JSON.stringify(s.ls.toJSON());
    assert.equal(s.ls.recipes.canCraft('bad'), false);
    assert.deepEqual(s.ls.recipes.craft('bad'), { ok: false, reason: 'bad-recipe' });
    assert.equal(JSON.stringify(s.ls.toJSON()), before);
    assert.equal(s.ls.inventory.count('berry'), 2);
    assert.equal(s.ls.inventory.count('soup'), 0);
    assert.equal(s.ls.proficiency.xp('brew'), 0);
  }
});

test('背包增減拒絕非正整數數量，不改動', () => {
  const inv = createInventory({ a: 2 });
  for (const n of [-1, 0, 1.5, NaN, Infinity, '1', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(inv.add('a', n), false);
    assert.equal(inv.remove('a', n), false);
  }
  assert.equal(inv.add('a', Number.MAX_SAFE_INTEGER), false);
  assert.deepEqual(inv.toJSON(), { a: 2 });
  assert.equal(inv.add('a', 1), true);
  assert.equal(inv.remove('a', 3), true);
  assert.deepEqual(inv.toJSON(), {});
});

test('跨實例冷卻：預設 Date.now() 存讀後依實際經過時間解除', () => {
  const real = Date.now;
  let wall = 1_700_000_000_000;
  Date.now = () => wall;
  try {
    const opts = { nodes: [{ id: 'bush', item: 'berry', respawnMs: 60000, durationMs: 2000 }] };
    const a = createLifeSkills(opts);
    a.gather.start('bush'); wall += 2000; a.gather.complete();
    const saved = JSON.parse(JSON.stringify(a.toJSON()));
    wall += 30000;                     // 關頁、30 秒後重開
    const b = createLifeSkills(opts);
    assert.equal(b.load(saved), true);
    assert.equal(b.gather.status('bush'), 'respawning');
    wall += 30000;                     // 共經過 60 秒
    assert.equal(b.gather.status('bush'), 'ready');
  } finally { Date.now = real; }
});
