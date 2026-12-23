import test from 'node:test';
import assert from 'node:assert/strict';
import { createStall } from '../stall.js';

function player(col = 100, items = {}, cap = Infinity) {
  let c = col; const bag = { ...items };
  const total = () => Object.values(bag).reduce((a, b) => a + b, 0);
  return {
    wallet: { col: () => c, add: (n) => { c += n; } },
    inventory: {
      add: (id, n) => { bag[id] = (bag[id] || 0) + n; },
      remove: (id, n) => { if ((bag[id] || 0) < n) return false; bag[id] -= n; if (!bag[id]) delete bag[id]; return true; },
      canAdd: (_id, n) => total() + n <= cap,
    },
    bag,
  };
}
const H = 3600000;
const sure = { slotMs: 600000, buyChance: 1 };

test('#417 離開後客人買走唯一一件，回來只入帳一次', () => {
  const p = player(100, { potion: 1 }); let t = 0;
  const s = createStall({ id: 'a', now: () => t, clerk: sure, ...p });
  assert.equal(s.rent({ durationMs: 24 * H, rent: 10 }).ok, true);
  assert.equal(s.consign('potion', 1, 50).ok, true);
  t = 2 * H;
  assert.equal(s.collect({ txId: 'c1' }).gain, 50);
  assert.equal(s.collect({ txId: 'c1' }).duplicate, true);
  assert.equal(s.collect().gain, 0);
  assert.equal(p.wallet.col(), 140);
});

test('#417 重讀同一份結算不重複入帳', () => {
  const p = player(0, { potion: 1 }); let t = 0; let saved = null;
  const s = createStall({ id: 'a', now: () => t, clerk: sure, persist: (d) => { saved = d; }, ...p });
  s.rent({ durationMs: 24 * H }); s.consign('potion', 1, 50);
  t = H; s.collect();
  const again = createStall({ id: 'a', now: () => t, clerk: sure, ...p });
  assert.equal(again.load(saved).ok, true);
  assert.equal(again.load({ ...saved, sales: [...saved.sales, ...saved.sales] }).ok, true);
  t = 3 * H;
  assert.equal(again.collect().gain, 0);
  assert.equal(p.wallet.col(), 50);
});

test('#417 同一攤位與時間的模擬結果固定', () => {
  const run = () => {
    const p = player(0, { herb: 20 }); let t = 0;
    const s = createStall({ id: 'x', seed: 7, now: () => t, clerk: { slotMs: 600000, buyChance: 0.3 }, ...p });
    s.rent({ durationMs: 48 * H }); s.consign('herb', 20, 3);
    t = 5 * H; s.tick(); t = 9 * H;
    return s.view().sales.map((x) => x.sale);
  };
  assert.deepEqual(run(), run());
});

test('#417 未售出可取回，背包滿時留在攤位', () => {
  const p = player(0, { sword: 1 }, 1); let t = 0;
  const s = createStall({ id: 'a', now: () => t, clerk: { buyChance: 0 }, ...p });
  s.rent({ durationMs: 24 * H });
  const { lot } = s.consign('sword', 1, 500);
  p.inventory.add('rock', 1);
  assert.equal(s.withdraw(lot).reason, 'bag_full');
  assert.equal(s.view().lots.length, 1);
  p.inventory.remove('rock', 1);
  assert.equal(s.withdraw(lot).ok, true);
  assert.equal(p.bag.sword, 1);
});

test('#417 租約到期剩貨進保管箱，背包滿不遺失', () => {
  const p = player(0, { gem: 3 }, 3); let t = 0; const rights = [];
  const s = createStall({ id: 'a', now: () => t, clerk: { buyChance: 0 },
    usageRight: { grant: (r) => rights.push(['grant', r]), revoke: (r) => rights.push(['revoke', r]) }, ...p });
  s.rent({ durationMs: 2 * H }); s.consign('gem', 3, 9);
  p.inventory.add('rock', 3);
  t = 5 * H;
  const v = s.view();
  assert.equal(v.lease, null);
  assert.deepEqual(v.box, [{ item: 'gem', qty: 3 }]);
  assert.equal(s.claim('gem').reason, 'bag_full');
  assert.deepEqual(s.view().box, [{ item: 'gem', qty: 3 }]);
  p.inventory.remove('rock', 3);
  assert.equal(s.claim('gem').ok, true);
  assert.equal(p.bag.gem, 3);
  assert.deepEqual(rights.map((r) => r[0]), ['grant', 'revoke']);
  assert.equal(rights[0][1].kind, 'stall');
});

test('#417 寫檔失敗時錢與背包不變', () => {
  const p = player(100, { potion: 1 });
  const s = createStall({ id: 'a', now: () => 0, persist: () => false, ...p });
  assert.equal(s.rent({ durationMs: H, rent: 10 }).reason, 'save_failed');
  assert.equal(p.wallet.col(), 100);
  assert.equal(s.view().lease, null);
});

test('#417 未租攤不能寄售，數量與價格檢查', () => {
  const p = player(0, { potion: 1 });
  const s = createStall({ id: 'a', now: () => 0, ...p });
  assert.equal(s.consign('potion', 1, 5).reason, 'no_lease');
  s.rent({ durationMs: H });
  assert.equal(s.consign('potion', 0, 5).reason, 'bad_amount');
  assert.equal(s.consign('potion', 1, -1).reason, 'bad_price');
  assert.equal(s.consign('potion', 2, 5).reason, 'remove_failed');
  assert.equal(p.bag.potion, 1);
});
