# 鍛造共用模組

依 [#412](https://github.com/waterdolphinkiller/sao-100-floors/issues/412) 製作的第一版。純 ES module，不含畫面與樓層數值，可選用。配方、成功率、費用都由樓層傳入。

## 用法

```js
import { createForge } from '../../shared/forge/forge.js';

const forge = createForge({
  recipes: [
    { id: 'ingot', inputs: { ore: 2 }, fee: 5, output: { item: 'ingot' } },
    { id: 'sword', inputs: { ingot: 1 }, output: { equipment: { base: 'sword', maxDurability: 100 } } },
  ],
  inventory,                 // 與 life-skills 的 createInventory 相同：count/add/remove（remove 回 false 視為失敗）
  workshopId: 'f24-smith',   // 必填，穩定不變；裝備 uid 為 `f24-smith-1`、`f24-smith-2`…
  rng: Math.random,          // 測試時注入固定序列
  now: () => Date.now(),
  currency: 'col',           // 費用從背包的這個物品扣
  protectedItems: ['story-key'],
  enhance: {
    rates: [0.9, 0.7, 0.5],  // 第 1、2、3 級的成功率；長度即最高等級
    cost: (level) => ({ inputs: { stone: level }, fee: 100 * level }),
    onFail: 'keep',          // 'keep'（預設，不降級）、'downgrade'、'shatter'
    failWear: 5,             // 失敗時扣的耐久
  },
  repair: { costPerPoint: 2, brokenMultiplier: 1.5 },
});
```

| 方法 | 說明 |
|---|---|
| `craft(recipeId, {maker, opId})` | 材料與費用足夠才一次扣除。一般物品放進背包；裝備產生實例（`uid`、流水號 `serial`、製作者 `maker`、等級、耐久）。 |
| `enhance(uid, {opId})` | 扣強化材料後依成功率擲骰。失敗照 `onFail` 處理並扣 `failWear` 耐久。 |
| `damage(uid, n)` | 耐久損耗，歸零即 `broken`。 |
| `canEquip(uid)` | 損壞或碎裂時回 `{ok:false}`。 |
| `repairCost(uid)` / `repair(uid, {opId})` | 費用 = 缺少的耐久 × `costPerPoint`，損壞時再乘 `brokenMultiplier`。 |
| `get` / `list` / `history` | 查裝備與製作、強化、修理紀錄。 |
| `toJSON()` / `load(data)` | 帶 `version`，不符回 `{ok:false, reason:'version'}`。 |

失敗一律回 `{ok:false, reason}`，背包、裝備與紀錄不變。`reason`：`unknown`、`missing`（附 `missing` 清單）、`protected`、`broken`、`max-level`、`not-damaged`、`invalid-amount`、`invalid-cost`、`remove-failed`、`version`。

- 材料與費用先按物品 ID 合計再檢查（例如 `inputs:{col:7}, fee:6` 需要 13 Col）。逐筆扣除時若 `remove()` 回 false，已扣的會加回去。
- 配方的投入、產出數量與費用必須是正整數，否則 `createForge` 直接拋錯；強化費用不合法回 `invalid-cost`。
- `damage()` 只接受有限的非負數，耐久維持在 0 到上限之間。耐久 0 為損壞，可用 1.5 倍費用修理。
- 裝備 uid 的唯一範圍是「工坊識別碼 + 流水號」。不同樓層請用不同的 `workshopId`。

整合方案見 [INTEGRATION.md](INTEGRATION.md)。

`opId` 由樓層在玩家按下確認時產生一次。同一個 `opId` 重送（重按、讀檔後重播）只回傳先前結果並標 `duplicate:true`，不重扣也不重複產出。已結算的 `opId` 會寫進存檔。

## 與其他模組的關係

- 生活技能 [#631](https://github.com/waterdolphinkiller/sao-100-floors/pull/631)：背包介面相同，可共用同一個背包。料理與調製用 life-skills 的配方；有裝備實例、強化與耐久的用本模組。
- 角色數值 S16（#315）：耐久規則與 `applyWear`、`repairItem` 在 `docs/shared/stats`。本模組只管工坊內的耐久狀態與修理費，戰鬥中的耐久損耗公式以 S16 為準，再呼叫 `damage()`。
- 存檔：#386 定案前由樓層自行保存 `toJSON()`，不寫入共用存檔。

## 驗證

```
node --test docs/shared/forge/tests/*.test.mjs
```
