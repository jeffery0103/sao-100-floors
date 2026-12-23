// 租攤、寄售與 NPC 店員代售共用核心（#417）。純 ES module，不依賴 three.js 或 DOM。
// 只在遊戲運行時依本機遊戲時間結算：now() 由樓層提供遊戲內毫秒，離線不前進。不做後端結算與玩家間交易。
// 錢包與背包沿用 S19 商店的轉接寫法：
//   wallet:    { col(): number, add(n): void }            （n 可為負）
//   inventory: { add(id,n): bool|void（false 表示放不下）, remove(id,n): bool（僅 true 視為成功）, canAdd?(id,n): bool }
// 不寫共用存檔，由樓層保存 toJSON()。

export const STALL_VERSION = 1;
const DONE_LIMIT = 200;
const money = (v) => Number.isSafeInteger(v) && v >= 0;
const count = (v) => Number.isSafeInteger(v) && v > 0;

// 同一攤位、同一時段永遠得到同一個亂數，重算或重讀不會改變結果。
function slotRandom(seed, slot) {
  let h = 2166136261 >>> 0;
  for (const ch of `${seed}#${slot}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  h = (h + 0x6D2B79F5) >>> 0;
  let t = Math.imul(h ^ (h >>> 15), 1 | h);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * 建立一個攤位。
 * clerk: { slotMs, buyChance, chanceFor?(lot)=>number }   每 slotMs 遊戲毫秒擲一次，成交時買走一件
 * usageRight: 可省略。{ grant(record), revoke(record) }，record 為 { kind:'stall', id, startAt, endAt }。
 *             旅館房間、自住房可沿用同一格式，本版只呼叫、不保存。
 * persist(state): 狀態改變後同步呼叫；丟出錯誤、回傳 false 或 Promise 時整筆還原。
 */
export function createStall({
  id, seed = id, now, wallet, inventory, clerk = {}, persist = null, usageRight = null,
}) {
  if (!id) throw new Error('stall id required');
  if (typeof now !== 'function') throw new Error('now() required');
  const slotMs = clerk.slotMs ?? 600000;
  const buyChance = clerk.buyChance ?? 0.2;
  if (!(Number.isFinite(slotMs) && slotMs > 0)) throw new Error('clerk.slotMs must be positive');

  let lease = null;       // { startAt, endAt, rent }
  let lots = [];          // [{ lot, item, qty, price }]
  let sales = [];         // [{ sale, lot, item, price, at, paid }]
  let box = [];           // 櫃台待領保管箱 [{ item, qty }]
  let simAt = null;       // 已結算到的遊戲時間
  let nextLot = 1;
  let done = [];

  const snap = () => JSON.parse(JSON.stringify({ lease, lots, sales, box, simAt, nextLot, done }));
  const restore = (s) => ({ lease, lots, sales, box, simAt, nextLot, done } = s);
  const record = () => lease && { kind: 'stall', id, startAt: lease.startAt, endAt: lease.endAt };

  function seen(txId) {
    if (txId == null) return null;
    const hit = done.find(([t]) => t === txId);
    return hit ? { ...hit[1], duplicate: true } : null;
  }
  // apply() 先改本模組狀態並回傳 undo（還原錢包、背包）；persist 失敗則全部還原。
  function commit(txId, apply) {
    const before = snap();
    const out = apply();
    if (!out.ok) { restore(before); return out; }
    if (txId != null) { done.push([txId, out.result]); done = done.slice(-DONE_LIMIT); }
    let reason = null;
    if (persist) {
      try {
        const r = persist(toJSON());
        if (r && typeof r.then === 'function') reason = 'async_persist_unsupported';
        else if (r === false) reason = 'save_failed';
      } catch { reason = 'save_failed'; }
    }
    if (reason) { out.undo?.(); restore(before); return { ok: false, reason }; }
    return out.result;
  }
  const toBag = (item, qty) => {
    if (inventory.canAdd && !inventory.canAdd(item, qty)) return false;
    return inventory.add(item, qty) !== false;
  };
  const addToBox = (item, qty) => {
    const hit = box.find((b) => b.item === item);
    if (hit) hit.qty += qty; else box.push({ item, qty });
  };

  // 依經過的遊戲時間逐格模擬客人，到期時把剩貨移入保管箱。不碰錢包與背包。
  function advance() {
    if (!lease) return;
    const until = Math.min(now(), lease.endAt);
    const first = Math.floor(simAt / slotMs) + 1;
    const last = Math.floor(until / slotMs);
    for (let slot = first; slot <= last; slot++) {
      const at = slot * slotMs;
      if (at <= lease.startAt) continue;
      const open = lots.filter((l) => l.qty > 0);
      if (!open.length) break;
      const r = slotRandom(seed, slot);
      const pick = open[Math.floor(slotRandom(seed, `${slot}:pick`) * open.length)];
      const chance = clerk.chanceFor ? clerk.chanceFor(pick) : buyChance;
      if (r >= chance) continue;
      pick.qty -= 1;
      sales.push({ sale: `${id}:${lease.startAt}:${slot}`, lot: pick.lot, item: pick.item, price: pick.price, at, paid: false });
    }
    simAt = Math.max(simAt, until);
    if (now() >= lease.endAt) {
      for (const l of lots) if (l.qty > 0) addToBox(l.item, l.qty);
      lots = [];
      const rec = record();
      lease = null;
      usageRight?.revoke?.(rec);
    }
  }
  function tick() {
    if (!lease) return;
    const before = snap();
    advance();
    if (persist && JSON.stringify(before) !== JSON.stringify(snap())) {
      try { persist(toJSON()); } catch { /* 下次 tick 重算，結果相同 */ }
    }
  }

  function rent({ durationMs, rent: fee = 0, txId } = {}) {
    const dup = seen(txId); if (dup) return dup;
    tick();
    if (lease) return { ok: false, reason: 'already_rented' };
    if (!(Number.isFinite(durationMs) && durationMs > 0)) return { ok: false, reason: 'bad_duration' };
    if (!money(fee)) return { ok: false, reason: 'bad_price' };
    if (wallet.col() < fee) return { ok: false, reason: 'not_enough_col', cost: fee };
    const startAt = now();
    const result = { ok: true, startAt, endAt: startAt + durationMs, rent: fee };
    const out = commit(txId, () => {
      lease = { startAt, endAt: startAt + durationMs, rent: fee };
      simAt = startAt;
      wallet.add(-fee);
      return { ok: true, result, undo: () => wallet.add(fee) };
    });
    if (out.ok && !out.duplicate) usageRight?.grant?.(record());
    return out;
  }

  function consign(item, qty, price, { txId } = {}) {
    const dup = seen(txId); if (dup) return dup;
    tick();
    if (!lease) return { ok: false, reason: 'no_lease' };
    if (!count(qty)) return { ok: false, reason: 'bad_amount' };
    if (!money(price)) return { ok: false, reason: 'bad_price' };
    const lot = `${id}-${nextLot}`;
    return commit(txId, () => {
      if (inventory.remove(item, qty) !== true) return { ok: false, reason: 'remove_failed', item };
      nextLot += 1;
      lots.push({ lot, item, qty, price });
      return { ok: true, result: { ok: true, lot, item, qty, price }, undo: () => inventory.add(item, qty) };
    });
  }

  /** 取回未售出的寄售品。背包放不下時回 bag_full，貨物留在攤位。 */
  function withdraw(lot, { txId } = {}) {
    const dup = seen(txId); if (dup) return dup;
    tick();
    const l = lots.find((x) => x.lot === lot);
    if (!l || l.qty <= 0) return { ok: false, reason: 'no_such_lot' };
    const { item, qty } = l;
    return commit(txId, () => {
      if (!toBag(item, qty)) return { ok: false, reason: 'bag_full', item };
      lots = lots.filter((x) => x.lot !== lot);
      return { ok: true, result: { ok: true, lot, item, qty }, undo: () => inventory.remove(item, qty) };
    });
  }

  /** 領取保管箱內的某項物品。背包放不下時回 bag_full，物品留在保管箱。 */
  function claim(item, { txId } = {}) {
    const dup = seen(txId); if (dup) return dup;
    tick();
    const b = box.find((x) => x.item === item);
    if (!b) return { ok: false, reason: 'not_in_box' };
    const qty = b.qty;
    return commit(txId, () => {
      if (!toBag(item, qty)) return { ok: false, reason: 'bag_full', item };
      box = box.filter((x) => x.item !== item);
      return { ok: true, result: { ok: true, item, qty }, undo: () => inventory.remove(item, qty) };
    });
  }

  /** 領取尚未入帳的成交款。每筆成交只入帳一次。 */
  function collect({ txId } = {}) {
    const dup = seen(txId); if (dup) return dup;
    tick();
    const due = sales.filter((s) => !s.paid);
    const gain = due.reduce((a, s) => a + s.price, 0);
    if (!money(gain)) return { ok: false, reason: 'bad_price' };
    const ids = due.map((s) => s.sale);
    return commit(txId, () => {
      for (const s of due) s.paid = true;
      wallet.add(gain);
      return { ok: true, result: { ok: true, gain, sales: ids }, undo: () => wallet.add(-gain) };
    });
  }

  function view() {
    tick();
    return {
      lease: lease && { ...lease },
      lots: lots.map((l) => ({ ...l })),
      box: box.map((b) => ({ ...b })),
      unpaid: sales.filter((s) => !s.paid).reduce((a, s) => a + s.price, 0),
      sales: sales.map((s) => ({ ...s })),
    };
  }

  function toJSON() {
    return { version: STALL_VERSION, stall: id, ...snap() };
  }
  /** 讀檔：版本或攤位不符時回報並保留目前狀態。已入帳的成交保持已入帳。 */
  function load(data) {
    if (!data || data.version !== STALL_VERSION) return { ok: false, reason: 'unknown_version' };
    if (data.stall !== id) return { ok: false, reason: 'wrong_stall' };
    const c = JSON.parse(JSON.stringify(data));
    lease = c.lease ?? null;
    lots = Array.isArray(c.lots) ? c.lots : [];
    box = Array.isArray(c.box) ? c.box : [];
    simAt = c.simAt ?? null;
    nextLot = count(c.nextLot) ? c.nextLot : 1;
    done = Array.isArray(c.done) ? c.done.slice(-DONE_LIMIT) : [];
    // 同一筆成交只留一份；任一份已入帳就視為已入帳。
    const byId = new Map();
    for (const s of Array.isArray(c.sales) ? c.sales : []) {
      const prev = byId.get(s.sale);
      byId.set(s.sale, prev ? { ...prev, paid: prev.paid || s.paid } : s);
    }
    sales = [...byId.values()];
    return { ok: true };
  }

  return { id, rent, consign, withdraw, claim, collect, view, tick, toJSON, load, usage: record };
}
