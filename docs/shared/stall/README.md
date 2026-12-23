# 租攤與寄售共用核心

依 [#417](https://github.com/waterdolphinkiller/sao-100-floors/issues/417)（租攤、寄售、NPC 店員代售）製作的第一版。可選用，不含畫面、台詞與樓層資料。

## 基準

- 只在遊戲運行時依本機遊戲時間結算，不做離線結算、後端結算與玩家間交易。
- 每筆成交有唯一編號，入帳一次後不再入帳；重讀存檔不會重複付款。
- 租約到期未售完的貨物移入「櫃台待領保管箱」，不強制塞回背包。背包放不下時物品留在原處。
- 不寫共用存檔，由樓層保存 `toJSON()`。

## 用法

```js
import { createStall } from '../../shared/stall/stall.js';

const stall = createStall({
  id: 'harbor-stall-1',                       // 樓層內唯一
  seed: 'harbor-stall-1',                     // 可省略，預設同 id
  now: () => gameClock.ms(),                  // 遊戲內毫秒，暫停與離線時不前進
  clerk: { slotMs: 600000, buyChance: 0.2 },  // 每 10 分鐘擲一次，成交買走一件；可用 chanceFor(lot) 依價格調整
  wallet, inventory,                          // 與 S19 商店同一組轉接
  persist: (state) => save(state),            // 可省略；失敗時整筆還原
  usageRight: { grant(r) {}, revoke(r) {} },  // 可省略
});

stall.rent({ durationMs: 24 * 3600000, rent: 50, txId });
const { lot } = stall.consign('potion', 1, 120, { txId });
stall.collect({ txId });       // 領成交款
stall.withdraw(lot, { txId }); // 取回未售出的寄售品
stall.claim('potion', { txId });// 從保管箱領回
stall.view();                  // { lease, lots, box, unpaid, sales }
```

- 結算在每次呼叫時依 `now()` 補算到目前時間，同一攤位、同一時段的結果固定，可用 `tick()` 主動推進。
- 失敗回 `{ok:false,reason}`，原因有 `already_rented`、`bad_duration`、`no_lease`、`bad_amount`、`bad_price`、`not_enough_col`、`remove_failed`、`no_such_lot`、`not_in_box`、`bag_full`、`save_failed`、`async_persist_unsupported`。
- `txId` 與 S19 相同：同一編號重送只回傳先前結果。
- `usageRight` 收到 `{ kind:'stall', id, startAt, endAt }`。旅館房間、自住房可沿用同一格式，本版只留介面，不保存也不檢查衝突。

## 未定事項

- 客人頻率與成交率預設值待樓層試接後調整。
- 旅館房間與自住房是否共用同一份使用權紀錄，另行討論。
- #386 定案前不寫入共用存檔。

## 測試

```
node --test docs/shared/stall/tests/*.test.mjs
```
