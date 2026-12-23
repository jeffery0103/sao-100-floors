import test from 'node:test';
import assert from 'node:assert/strict';
import { createForge } from '../forge.js';

function inv(initial = {}) {
  let items = { ...initial };
  return {
    count: (id) => items[id] || 0,
    add(id, n = 1) { items[id] = (items[id] || 0) + n; },
    remove(id, n = 1) { if ((items[id] || 0) < n) return false; items[id] -= n; if (!items[id]) delete items[id]; return true; },
    toJSON: () => ({ ...items }),
  };
}
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const recipes = [
  { id: 'ingot', inputs: { ore: 2 }, fee: 5, output: { item: 'ingot' } },
  { id: 'sword', inputs: { ingot: 1 }, output: { equipment: { base: 'sword', maxDurability: 100 } } },
  { id: 'relic', inputs: { 'story-key': 1 }, output: { item: 'x' } },
];
function setup(opts = {}) {
  const inventory = inv({ ore: 4, col: 1000, ingot: 3, 'story-key': 1, stone: 10, ...opts.items });
  const forge = createForge({ recipes: opts.recipes || recipes, inventory: opts.inventory || inventory, workshopId: opts.workshopId || 'f24-forge', rng: opts.rng || seq(0.5), now: () => 0,
    protectedItems: ['story-key'],
    enhance: { rates: [0.9, 0.5, 0.1], cost: () => ({ inputs: { stone: 1 }, fee: 10 }), failWear: 5, ...opts.enhance },
    repair: { costPerPoint: 2, brokenMultiplier: 1.5 } });
  return { forge, inventory: opts.inventory || inventory };
}

test('製作只扣一次材料與費用，重送同一 opId 不重複', () => {
  const { forge, inventory } = setup();
  assert.equal(forge.craft('ingot', { opId: 'a' }).ok, true);
  const again = forge.craft('ingot', { opId: 'a' });
  assert.equal(again.duplicate, true);
  assert.equal(inventory.count('ore'), 2);
  assert.equal(inventory.count('col'), 995);
  assert.equal(inventory.count('ingot'), 4);
});

test('缺料整筆拒絕，背包不變；劇情保護物品不能當耗材', () => {
  const { forge, inventory } = setup({ items: { ore: 1 } });
  const before = inventory.toJSON();
  const r = forge.craft('ingot');
  assert.equal(r.reason, 'missing');
  assert.deepEqual(inventory.toJSON(), before);
  assert.equal(forge.craft('relic').reason, 'protected');
  assert.equal(inventory.count('story-key'), 1);
});

test('裝備帶流水號與製作者簽名，並有紀錄', () => {
  const { forge } = setup();
  const a = forge.craft('sword', { maker: 'Lisbeth' });
  const b = forge.craft('sword', { maker: 'Lisbeth' });
  assert.equal(a.equipment.maker, 'Lisbeth');
  assert.notEqual(a.uid, b.uid);
  assert.equal(b.equipment.serial, a.equipment.serial + 1);
  assert.equal(forge.history().filter((h) => h.type === 'craft').length, 2);
});

test('強化成功與失敗依成功率；預設失敗不降級、扣材料與耐久', () => {
  const { forge, inventory } = setup({ rng: seq(0.1, 0.8) });
  const { uid } = forge.craft('sword');
  const ok = forge.enhance(uid);
  assert.equal(ok.success, true); assert.equal(ok.level, 1);
  const bad = forge.enhance(uid);
  assert.equal(bad.success, false); assert.equal(bad.level, 1);
  assert.equal(forge.get(uid).durability, 95);
  assert.equal(inventory.count('stone'), 8);
  assert.equal(forge.canEquip(uid).ok, true);
});

test('失敗處理可改成降級或碎裂', () => {
  const d = setup({ rng: seq(0.1, 0.99), enhance: { onFail: 'downgrade' } });
  const u1 = d.forge.craft('sword').uid;
  d.forge.enhance(u1); assert.equal(d.forge.enhance(u1).level, 0);
  const s = setup({ rng: seq(0.99), enhance: { onFail: 'shatter' } });
  const u2 = s.forge.craft('sword').uid;
  s.forge.enhance(u2);
  assert.equal(s.forge.canEquip(u2).reason, 'unknown');
  assert.equal(s.forge.list().length, 0);
});

test('超過最高等級拒絕且不扣材料', () => {
  const { forge, inventory } = setup({ rng: seq(0) });
  const { uid } = forge.craft('sword');
  forge.enhance(uid); forge.enhance(uid); forge.enhance(uid);
  const stone = inventory.count('stone');
  assert.equal(forge.enhance(uid).reason, 'max-level');
  assert.equal(inventory.count('stone'), stone);
});

test('耐久歸零為損壞，不能裝備、不能強化，修理費乘倍率', () => {
  const { forge, inventory } = setup();
  const { uid } = forge.craft('sword');
  forge.damage(uid, 40);
  assert.equal(forge.repairCost(uid), 80);
  forge.damage(uid, 999);
  assert.equal(forge.get(uid).broken, true);
  assert.equal(forge.canEquip(uid).reason, 'broken');
  assert.equal(forge.enhance(uid).reason, 'broken');
  assert.equal(forge.repairCost(uid), 300);
  const col = inventory.count('col');
  assert.equal(forge.repair(uid).ok, true);
  assert.equal(inventory.count('col'), col - 300);
  assert.equal(forge.canEquip(uid).ok, true);
  assert.equal(forge.repair(uid).reason, 'not-damaged');
});

test('讀檔後重送已結算的 opId 不重複產出；版本不符拒絕', () => {
  const a = setup();
  a.forge.craft('sword', { opId: 'c1' });
  const save = JSON.parse(JSON.stringify(a.forge.toJSON()));
  const b = setup();
  assert.equal(b.forge.load(save).ok, true);
  const ingot = b.inventory.count('ingot');
  assert.equal(b.forge.craft('sword', { opId: 'c1' }).duplicate, true);
  assert.equal(b.inventory.count('ingot'), ingot);
  assert.equal(b.forge.list().length, 1);
  assert.equal(b.forge.craft('sword').equipment.serial, 2);
  assert.equal(b.forge.load({ version: 99 }).reason, 'version');
});

const colRecipe = [{ id: 'coin-blade', inputs: { col: 7 }, fee: 6, output: { item: 'blade' } }];
const snap = (f, i) => JSON.stringify([f.toJSON(), i.toJSON()]);

test('同一貨幣同時當材料與手續費：合計後檢查，不足整筆拒絕', () => {
  const inventory = inv({ col: 10 });
  const { forge } = setup({ recipes: colRecipe, inventory });
  const before = snap(forge, inventory);
  assert.equal(forge.craft('coin-blade', { opId: 'x' }).reason, 'missing');
  assert.equal(snap(forge, inventory), before);
});

test('同一貨幣合計剛好足夠時成功並扣到 0', () => {
  const inventory = inv({ col: 13 });
  const { forge } = setup({ recipes: colRecipe, inventory });
  assert.equal(forge.craft('coin-blade').ok, true);
  assert.equal(inventory.count('col'), 0);
  assert.equal(inventory.count('blade'), 1);
});

test('第二筆扣除失敗時還原已扣材料，不產生成品、不記錄、opId 可重試', () => {
  const inventory = inv({ ingot: 3, col: 1000 });
  let failCol = true;
  const remove = inventory.remove;
  inventory.remove = (id, n) => (id === 'col' && failCol ? false : remove(id, n));
  const { forge } = setup({ inventory, recipes: [{ id: 'sw', inputs: { ingot: 1 }, fee: 5, output: { equipment: { base: 'sword', maxDurability: 100 } } }] });
  const before = snap(forge, inventory);
  assert.equal(forge.craft('sw', { opId: 'r1' }).reason, 'remove-failed');
  assert.equal(snap(forge, inventory), before);
  failCol = false;
  assert.equal(forge.craft('sw', { opId: 'r1' }).ok, true);
  assert.equal(inventory.count('col'), 995);
});

test('強化扣除途中失敗也整筆還原、等級不變', () => {
  const { forge, inventory } = setup({ rng: seq(0) });
  const { uid } = forge.craft('sword');
  const remove = inventory.remove;
  inventory.remove = (id, n) => (id === 'col' ? false : remove(id, n));
  const before = snap(forge, inventory);
  assert.equal(forge.enhance(uid).reason, 'remove-failed');
  assert.equal(snap(forge, inventory), before);
});

test('負數或非有限損耗被拒絕，裝備、餘額、紀錄不變', () => {
  const { forge, inventory } = setup();
  const { uid } = forge.craft('sword');
  const before = snap(forge, inventory);
  for (const n of [-10, NaN, Infinity, -Infinity]) assert.equal(forge.damage(uid, n).reason, 'invalid-amount');
  assert.equal(forge.get(uid).durability, 100);
  assert.equal(forge.repair(uid).reason, 'not-damaged');
  assert.equal(snap(forge, inventory), before);
});

test('非法配方建立時拒絕；非法強化費用不動任何狀態', () => {
  const bad = [
    { id: 'a', inputs: { ore: -2 }, output: { item: 'x' } },
    { id: 'b', inputs: { ore: 1.5 }, output: { item: 'x' } },
    { id: 'c', inputs: { ore: 1 }, fee: -5, output: { item: 'x' } },
    { id: 'd', inputs: { ore: 1 }, output: { item: 'x', amount: 0 } },
    { id: 'e', inputs: { ore: 1 }, output: { equipment: { base: 's', maxDurability: -1 } } },
  ];
  for (const r of bad) assert.throws(() => setup({ recipes: [r] }));
  const { forge, inventory } = setup({ enhance: { cost: () => ({ inputs: { stone: -1 }, fee: 10 }) } });
  const { uid } = forge.craft('sword');
  const before = snap(forge, inventory);
  assert.equal(forge.enhance(uid).reason, 'invalid-cost');
  assert.equal(snap(forge, inventory), before);
});

test('耐久 0 為損壞但可修，修理費 1.5 倍且不為負；預設失敗不碎裂不降級', () => {
  const { forge } = setup({ rng: seq(0.1, 0.99, 0.99) });
  const { uid } = forge.craft('sword');
  forge.enhance(uid); forge.enhance(uid); forge.enhance(uid);
  const g = forge.get(uid);
  assert.equal(g.level, 1); assert.equal(g.shattered, false);
  forge.damage(uid, 1000);
  assert.equal(forge.get(uid).durability, 0);
  assert.equal(forge.repairCost(uid), 300);
  assert.equal(forge.repair(uid).ok, true);
});

test('需要工坊識別碼；兩個工坊的劍存讀後仍各自獨立', () => {
  assert.throws(() => createForge({ inventory: inv(), rng: seq(0) }));
  const shared = inv({ ingot: 5, col: 1000, stone: 10 });
  const a = setup({ inventory: shared, workshopId: 'f24-smith', rng: seq(0) });
  const b = setup({ inventory: shared, workshopId: 'f48-lisbeth', rng: seq(0) });
  const ua = a.forge.craft('sword').uid, ub = b.forge.craft('sword').uid;
  assert.notEqual(ua, ub);
  const a2 = setup({ inventory: shared, workshopId: 'f24-smith', rng: seq(0) });
  const b2 = setup({ inventory: shared, workshopId: 'f48-lisbeth', rng: seq(0) });
  a2.forge.load(JSON.parse(JSON.stringify(a.forge.toJSON())));
  b2.forge.load(JSON.parse(JSON.stringify(b.forge.toJSON())));
  assert.equal(a2.forge.enhance(ua).level, 1);
  b2.forge.damage(ub, 30);
  assert.equal(b2.forge.repair(ub).cost, 60);
  assert.equal(a2.forge.get(ua).durability, 100);
  assert.equal(b2.forge.get(ub).level, 0);
  assert.equal(a2.forge.get(ub), null);
});

test('成品放不進背包時退回材料與費用，不記錄，同一 opId 騰出空間後只成交一次', () => {
  const base = inv({ ore: 4, col: 1000, ingot: 3, 'story-key': 1, stone: 10 });
  let room = false;
  const inventory = { ...base, add(id, n = 1) { if (id === 'ingot' && !room) return false; base.add(id, n); return true; } };
  const { forge } = setup({ inventory });
  const before = JSON.stringify(base.toJSON());
  const r = forge.craft('ingot', { opId: 'full' });
  assert.equal(r.ok, false); assert.equal(r.reason, 'bag-full');
  assert.equal(JSON.stringify(base.toJSON()), before);
  assert.deepEqual(forge.toJSON().history, []); assert.deepEqual(forge.toJSON().done, {});
  room = true;
  assert.equal(forge.craft('ingot', { opId: 'full' }).ok, true);
  assert.equal(forge.craft('ingot', { opId: 'full' }).duplicate, true);
  assert.equal(base.count('ore'), 2); assert.equal(base.count('col'), 995); assert.equal(base.count('ingot'), 4);
  assert.equal(forge.toJSON().history.length, 1);
});

test('remove() 非 true 一律視為失敗並還原', () => {
  const base = inv({ ore: 4, col: 1000 });
  const inventory = { ...base, remove: (id, n) => (id === 'col' ? undefined : base.remove(id, n)) };
  const { forge } = setup({ inventory });
  const r = forge.craft('ingot');
  assert.equal(r.ok, false); assert.equal(r.reason, 'remove-failed');
  assert.equal(base.count('ore'), 4); assert.equal(base.count('col'), 1000);
});

test('費用合計超出安全整數時拒絕，不動背包', () => {
  const big = Number.MAX_SAFE_INTEGER;
  const { forge, inventory } = setup({ recipes: [{ id: 'x', inputs: { col: big }, fee: big, output: { item: 'y' } }], items: { col: big } });
  const r = forge.craft('x');
  assert.equal(r.ok, false); assert.equal(r.reason, 'invalid-cost');
  assert.equal(inventory.count('col'), big);
});

test('load() 欄位型別不符時拒絕並保留現狀', () => {
  const { forge } = setup();
  forge.craft('sword');
  const snap = JSON.stringify(forge.toJSON());
  const good = forge.toJSON();
  for (const bad of [{ serial: -1 }, { serial: 1.5 }, { gear: [] }, { history: {} }, { done: 'x' }]) {
    const r = forge.load({ ...good, ...bad });
    assert.equal(r.ok, false); assert.equal(r.reason, 'bad-data');
    assert.equal(JSON.stringify(forge.toJSON()), snap);
  }
  assert.equal(forge.load(good).ok, true);
});
