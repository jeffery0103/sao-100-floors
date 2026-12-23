// 鍛造共用核心：配方製作、裝備實例（流水號、製作者簽名）、強化、耐久與修理、製作紀錄。
// 純 ES module，不依賴 three.js 或 DOM，不含任何樓層數值。亂數與時間由呼叫端注入。
// 背包介面與 docs/shared/life-skills 的 createInventory 相同：count(id)、add(id,n)、remove(id,n)。

export const FORGE_VERSION = 1;

const fail = (reason, extra = {}) => ({ ok: false, reason, ...extra });

/**
 * @param {object} o
 * @param {Array}  o.recipes  [{id, inputs:{item:n}, fee?, output:{item, amount?} | {equipment:{base, maxDurability}}}]
 * @param {object} o.inventory  {count, add, remove}；remove 回傳 false 視為扣除失敗
 * @param {string} o.workshopId  穩定的工坊識別碼，裝備 uid 為 `${workshopId}-${流水號}`，跨工坊、跨存讀檔不重複
 * @param {() => number} o.rng  0 ≤ x < 1
 * @param {() => number} [o.now]
 * @param {string} [o.currency]  費用扣的物品 ID，預設 'col'
 * @param {string[]|Set} [o.protectedItems]  不能當耗材的物品（劇情保護）
 * @param {object} [o.enhance]  {rates:[第1級成功率, ...], cost:(level)=>({inputs, fee}), onFail:'keep'|'downgrade'|'shatter', failWear}
 * @param {object} [o.repair]  {costPerPoint, brokenMultiplier}
 */
const posInt = (n) => Number.isSafeInteger(n) && n > 0;
const validCost = (inputs = {}, fee = 0) => (fee === 0 || posInt(fee))
  && Object.values(inputs).every(posInt);

function checkRecipe(r) {
  const out = r?.output;
  const okOut = out?.equipment ? posInt(out.equipment.maxDurability) && !!out.equipment.base
    : !!out?.item && (out.amount === undefined || posInt(out.amount));
  if (!r?.id || !validCost(r.inputs, r.fee ?? 0) || !okOut) throw new Error(`forge: invalid recipe ${r?.id}`);
}

export function createForge({
  recipes = [], inventory, rng, workshopId, now = () => Date.now(), currency = 'col',
  protectedItems = [], enhance = {}, repair = {},
} = {}) {
  if (!inventory) throw new Error('forge: inventory required');
  if (typeof rng !== 'function') throw new Error('forge: rng required');
  if (typeof workshopId !== 'string' || !/^[\w.:-]+$/.test(workshopId)) throw new Error('forge: workshopId required');
  for (const r of recipes) checkRecipe(r);
  const defs = new Map(recipes.map((r) => [r.id, r]));
  const guarded = new Set(protectedItems);
  const policy = { rates: [], cost: () => ({}), onFail: 'keep', failWear: 0, ...enhance };
  const fix = { costPerPoint: 1, brokenMultiplier: 1.5, ...repair };

  let serial = 0;
  let gear = {};      // uid → 裝備實例
  let history = [];   // 製作、強化、修理紀錄
  let done = {};      // opId → 先前結果，重按或讀檔後重送不重複結算

  // 材料與費用按物品 ID 合計後才檢查，避免同一貨幣分兩筆各自通過。
  // 合計超出安全整數時回傳 null，由呼叫端拒絕。
  const need = (inputs = {}, fee = 0) => {
    const total = {};
    for (const [id, n] of Object.entries(inputs)) total[id] = (total[id] || 0) + n;
    if (fee > 0) total[currency] = (total[currency] || 0) + fee;
    return Object.values(total).every(Number.isSafeInteger) ? total : null;
  };
  const lacking = (total) => Object.entries(total)
    .filter(([id, n]) => inventory.count(id) < n)
    .map(([id, n]) => ({ item: id, need: n, have: inventory.count(id) }));
  // 逐筆扣除，remove() 只有回傳 true 才算成功；途中失敗就把已扣的加回去。
  const refund = (taken) => { for (const [tid, tn] of taken) inventory.add(tid, tn); };
  const pay = (total) => {
    const taken = [];
    for (const [id, n] of Object.entries(total)) {
      if (inventory.remove(id, n) !== true) {
        refund(taken);
        return fail('remove-failed', { item: id });
      }
      taken.push([id, n]);
    }
    return { ok: true, taken };
  };
  const charge = (inputs, fee) => {
    if (!validCost(inputs, fee)) return fail('invalid-cost');
    const prot = usesProtected(inputs);
    if (prot.length) return fail('protected', { items: prot });
    const total = need(inputs, fee);
    if (!total) return fail('invalid-cost');
    const lack = lacking(total);
    if (lack.length) return fail('missing', { missing: lack });
    return pay(total);
  };
  const usesProtected = (inputs = {}) => Object.keys(inputs).filter((id) => guarded.has(id));
  const log = (entry) => { history.push({ at: now(), ...entry }); };
  const once = (opId, fn) => {
    if (opId && done[opId]) return { ...done[opId], duplicate: true };
    const res = fn();
    if (opId && res.ok) done[opId] = res;
    return res;
  };
  const view = (g) => (g ? { ...g } : null);

  function craft(recipeId, { maker = 'player', opId } = {}) {
    return once(opId, () => {
      const r = defs.get(recipeId);
      if (!r) return fail('unknown');
      const paid = charge(r.inputs, r.fee);
      if (!paid.ok) return paid;
      if (r.output.equipment) {
        const e = r.output.equipment;
        serial += 1;
        const uid = `${workshopId}-${serial}`;
        gear[uid] = { uid, base: e.base, serial, maker, recipe: r.id, level: 0,
          maxDurability: e.maxDurability, durability: e.maxDurability, broken: false, shattered: false };
        log({ type: 'craft', recipe: r.id, uid, maker });
        return { ok: true, uid, equipment: view(gear[uid]) };
      }
      const amount = r.output.amount || 1;
      // 成品放不進背包：退回實際扣掉的材料與費用，不記錄、opId 不結算，可用同一 opId 重試。
      if (inventory.add(r.output.item, amount) === false) {
        refund(paid.taken);
        return fail('bag-full', { item: r.output.item });
      }
      log({ type: 'craft', recipe: r.id, item: r.output.item, amount, maker });
      return { ok: true, item: r.output.item, amount };
    });
  }

  function tryEnhance(uid, { opId } = {}) {
    return once(opId, () => {
      const g = gear[uid];
      if (!g || g.shattered) return fail('unknown');
      if (g.broken) return fail('broken');
      const next = g.level + 1;
      const rate = policy.rates[next - 1];
      if (rate === undefined) return fail('max-level');
      const { inputs = {}, fee = 0 } = policy.cost(next) || {};
      const paid = charge(inputs, fee);
      if (!paid.ok) return paid;
      const success = rng() < rate;
      const from = g.level;
      if (success) {
        g.level = next;
      } else {
        if (policy.onFail === 'downgrade') g.level = Math.max(0, g.level - 1);
        if (policy.onFail === 'shatter') g.shattered = true;
        if (policy.failWear > 0) wear(g, policy.failWear);
      }
      log({ type: 'enhance', uid, from, to: g.level, success, shattered: g.shattered });
      return { ok: true, success, level: g.level, equipment: view(g) };
    });
  }

  // 耐久 0 = 損壞但可修理；失敗強化預設不碎裂、不降級。
  function wear(g, n) {
    g.durability = Math.min(g.maxDurability, Math.max(0, g.durability - n));
    if (g.durability === 0) g.broken = true;
  }

  function repairCost(uid) {
    const g = gear[uid];
    if (!g || g.shattered) return null;
    const base = (g.maxDurability - g.durability) * fix.costPerPoint;
    return Math.ceil(g.broken ? base * fix.brokenMultiplier : base);
  }

  return {
    craft,
    enhance: tryEnhance,
    get: (uid) => view(gear[uid]),
    list: () => Object.values(gear).filter((g) => !g.shattered).map(view),
    history: () => history.map((h) => ({ ...h })),
    canEquip(uid) {
      const g = gear[uid];
      if (!g || g.shattered) return fail('unknown');
      if (g.broken) return fail('broken');
      return { ok: true };
    },
    /** 戰鬥或使用造成的耐久損耗；歸零即損壞，可修理。 */
    damage(uid, n = 1) {
      const g = gear[uid];
      if (!g || g.shattered) return fail('unknown');
      if (!Number.isFinite(n) || n < 0) return fail('invalid-amount');
      wear(g, n);
      return { ok: true, durability: g.durability, broken: g.broken };
    },
    repairCost,
    repair(uid, { opId } = {}) {
      return once(opId, () => {
        const g = gear[uid];
        if (!g || g.shattered) return fail('unknown');
        const cost = repairCost(uid);
        if (!Number.isSafeInteger(cost) || cost < 0) return fail('invalid-cost');
        if (cost === 0) return fail('not-damaged');
        const paid = charge({}, cost);
        if (!paid.ok) return paid;
        g.durability = g.maxDurability;
        g.broken = false;
        log({ type: 'repair', uid, cost });
        return { ok: true, cost, equipment: view(g) };
      });
    },
    toJSON: () => ({ version: FORGE_VERSION, serial, gear: structuredClone(gear),
      history: structuredClone(history), done: structuredClone(done) }),
    load(data) {
      if (!data || data.version !== FORGE_VERSION) return fail('version', { expected: FORGE_VERSION, got: data?.version });
      const isMap = (v) => v == null || (typeof v === 'object' && !Array.isArray(v));
      const serialOk = data.serial == null || (Number.isSafeInteger(data.serial) && data.serial >= 0);
      if (!serialOk || !isMap(data.gear) || !isMap(data.done) || !(data.history == null || Array.isArray(data.history)))
        return fail('bad-data');
      serial = data.serial || 0;
      gear = structuredClone(data.gear || {});
      history = structuredClone(data.history || []);
      done = structuredClone(data.done || {});
      return { ok: true };
    },
  };
}
