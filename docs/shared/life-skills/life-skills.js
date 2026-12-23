// 生活技能共用核心：採集、配方、熟練度、使用物品。純 ES module，不依賴 three.js 或 DOM。
// 時間由呼叫端注入（毫秒），存檔用 toJSON()／load()。

const VERSION = 1;

/** 數量必須是正的安全整數。 */
export const isQty = (n) => Number.isSafeInteger(n) && n > 0;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNumMap = (v, ok) => isObj(v) && Object.values(v).every(ok);
const isNonNeg = (n) => Number.isFinite(n) && n >= 0;

/** 熟練度：按種類分開累計。levelXp(level) 為升到下一級所需經驗。 */
export function createProficiency({ levelXp = (lv) => 10 * lv } = {}) {
  let xp = {};
  const levelOf = (total) => {
    let lv = 1, left = total;
    while (left >= levelXp(lv)) { left -= levelXp(lv); lv += 1; }
    return lv;
  };
  return {
    add(kind, amount) {
      if (!kind || !(amount > 0)) return xp[kind] || 0;
      xp[kind] = (xp[kind] || 0) + amount;
      return xp[kind];
    },
    xp: (kind) => xp[kind] || 0,
    level: (kind) => levelOf(xp[kind] || 0),
    toJSON: () => ({ ...xp }),
    load(data) { xp = { ...(data || {}) }; },
  };
}

/** 背包：物品 ID → 數量。 */
export function createInventory(initial = {}) {
  let items = { ...initial };
  return {
    count: (id) => items[id] || 0,
    /** 數量不是正安全整數、或加總超出安全整數時拒絕，回傳 false 且不改動。 */
    add(id, n = 1) {
      if (!id || !isQty(n) || !Number.isSafeInteger((items[id] || 0) + n)) return false;
      items[id] = (items[id] || 0) + n;
      return true;
    },
    remove(id, n = 1) {
      if (!id || !isQty(n) || (items[id] || 0) < n) return false;
      items[id] -= n;
      if (!items[id]) delete items[id];
      return true;
    },
    toJSON: () => ({ ...items }),
    load(data) { items = { ...(data || {}) }; },
  };
}

function inHours(hour, hours) {
  if (!hours) return true;
  const [from, to] = hours;
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
}

/**
 * 採集點。nodes: [{id, item, amount, respawnMs, durationMs, xp, hours:[from,to]}]
 * now(): 目前毫秒；hour(): 遊戲內時數 0–24。
 */
export function createGathering({ nodes = [], now, hour = () => 12, inventory, proficiency }) {
  const defs = new Map(nodes.map((n) => [n.id, n]));
  let readyAt = {};      // 節點 → 可再採集的時間
  let active = null;     // {nodeId, endsAt}
  const status = (id) => {
    const def = defs.get(id);
    if (!def) return 'unknown';
    if (!inHours(hour(), def.hours)) return 'closed';
    if ((readyAt[id] || 0) > now()) return 'respawning';
    return 'ready';
  };
  return {
    status,
    get active() { return active ? { ...active } : null; },
    start(id) {
      if (active) return { ok: false, reason: 'busy' };
      const s = status(id);
      if (s !== 'ready') return { ok: false, reason: s };
      active = { nodeId: id, endsAt: now() + (defs.get(id).durationMs || 0) };
      return { ok: true, endsAt: active.endsAt };
    },
    progress() {
      if (!active) return 0;
      const d = defs.get(active.nodeId).durationMs || 0;
      return d ? Math.min(1, 1 - (active.endsAt - now()) / d) : 1;
    },
    /** 被打斷：不給物品、不加熟練度、節點不進冷卻。 */
    cancel() { const had = !!active; active = null; return had; },
    complete() {
      if (!active) return { ok: false, reason: 'idle' };
      if (now() < active.endsAt) return { ok: false, reason: 'not-done' };
      const def = defs.get(active.nodeId);
      active = null;
      if (!inHours(hour(), def.hours)) return { ok: false, reason: 'closed' };
      const amount = def.amount ?? 1;
      if (!inventory.add(def.item, amount)) return { ok: false, reason: 'bad-amount' };
      proficiency?.add('gather', def.xp ?? 1);
      readyAt[def.id] = now() + (def.respawnMs || 0);
      return { ok: true, item: def.item, amount };
    },
    toJSON: () => ({ readyAt: { ...readyAt } }),
    load(data) { readyAt = { ...(data?.readyAt || {}) }; active = null; },
  };
}

/**
 * 配方。recipes: [{id, kind:'brew', inputs:{item:n}, output:{item, amount}, xp, quality?(lv)}]
 * 材料不足時整筆拒絕，不扣任何材料。
 */
export function createRecipes({ recipes = [], inventory, proficiency }) {
  const defs = new Map(recipes.map((r) => [r.id, r]));
  // 投入與產出數量都必須是正安全整數，否則整筆拒絕（避免負數投入憑空增加材料）。
  const validRecipe = (r) => isObj(r.inputs) && Object.keys(r.inputs).length > 0
    && Object.values(r.inputs).every(isQty)
    && isObj(r.output) && !!r.output.item && isQty(r.output.amount ?? 1);
  const missing = (r) => Object.entries(r.inputs)
    .filter(([id, n]) => inventory.count(id) < n)
    .map(([id, n]) => ({ item: id, need: n, have: inventory.count(id) }));
  return {
    canCraft(id) { const r = defs.get(id); return !!r && validRecipe(r) && missing(r).length === 0; },
    missing(id) { const r = defs.get(id); return r && validRecipe(r) ? missing(r) : []; },
    craft(id) {
      const r = defs.get(id);
      if (!r) return { ok: false, reason: 'unknown' };
      if (!validRecipe(r)) return { ok: false, reason: 'bad-recipe' };
      const lack = missing(r);
      if (lack.length) return { ok: false, reason: 'missing', missing: lack };
      const kind = r.kind || 'brew';
      const lv = proficiency ? proficiency.level(kind) : 1;
      const quality = r.quality ? r.quality(lv) : 'normal';
      const out = { item: r.output.item, amount: r.output.amount ?? 1, quality };
      if (inventory.count(out.item) + out.amount > Number.MAX_SAFE_INTEGER) return { ok: false, reason: 'overflow' };
      for (const [item, n] of Object.entries(r.inputs)) inventory.remove(item, n);
      inventory.add(out.item, out.amount);
      proficiency?.add(kind, r.xp ?? 1);
      return { ok: true, ...out };
    },
  };
}

/**
 * 使用物品。effects: {item: effectData}；onEffect(event) 交給角色系統。
 * 每次使用有唯一 useId，已套用的 useId 會存檔，讀檔後不重送。
 */
export function createItemUse({ effects = {}, inventory, onEffect, newId }) {
  let applied = new Set();
  let seq = 0;
  const makeId = newId || (() => `use-${++seq}`);
  return {
    use(item, useId = makeId()) {
      if (applied.has(useId)) return { ok: false, reason: 'duplicate', useId };
      if (!(item in effects)) return { ok: false, reason: 'not-usable' };
      if (!inventory.remove(item, 1)) return { ok: false, reason: 'none-left' };
      applied.add(useId);
      const event = { type: 'item-effect', useId, item, effect: effects[item] };
      onEffect?.(event);
      return { ok: true, event };
    },
    wasApplied: (useId) => applied.has(useId),
    toJSON: () => ({ applied: [...applied], seq }),
    load(data) { applied = new Set(data?.applied || []); seq = data?.seq || 0; },
  };
}

function validSave(d) {
  if (!isObj(d) || d.v !== VERSION) return false;
  if (!isNumMap(d.inventory, isQty)) return false;
  if (!isNumMap(d.proficiency, isNonNeg)) return false;
  if (!isObj(d.gather) || !isNumMap(d.gather.readyAt, Number.isFinite)) return false;
  const u = d.use;
  if (!isObj(u) || !Array.isArray(u.applied) || !u.applied.every((x) => typeof x === 'string')) return false;
  if (!(Number.isSafeInteger(u.seq) && u.seq >= 0)) return false;
  return true;
}

/** 組合四個部分，共用背包與熟練度，整體存讀。 */
export function createLifeSkills({ nodes, recipes, effects, now = () => Date.now(), hour, onEffect, levelXp, inventory: inv } = {}) {
  const inventory = createInventory(inv);
  const proficiency = createProficiency({ levelXp });
  const gather = createGathering({ nodes, now, hour, inventory, proficiency });
  const crafting = createRecipes({ recipes, inventory, proficiency });
  const use = createItemUse({ effects, inventory, onEffect });
  return {
    inventory, proficiency, gather, recipes: crafting, use,
    toJSON: () => ({
      v: VERSION,
      inventory: inventory.toJSON(),
      proficiency: proficiency.toJSON(),
      gather: gather.toJSON(),
      use: use.toJSON(),
    }),
    /**
     * 讀檔只還原狀態，不重送任何效果事件。
     * 先完整驗證所有欄位；版本不符、缺欄或型別錯誤時回傳 false，不丟錯、不改動任何狀態。
     */
    load(data) {
      if (!validSave(data)) return false;
      inventory.load(data.inventory);
      proficiency.load(data.proficiency);
      gather.load(data.gather);
      use.load(data.use);
      return true;
    },
  };
}
