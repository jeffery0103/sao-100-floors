# 共用玩家異常與增益狀態（status）

中毒、出血這類持續扣血，緩速、暈眩這類行動限制，以及藥水增益，用同一個計時器管理。純 ES 模組，不碰 DOM、不匯入 three.js。有哪些狀態、數值與名稱都由樓層傳入。

## 用法

```js
import { createStatus } from '../../shared/status/status.js';

const status = createStatus({
  vitals,            // { now, max, hurt(n) }
  kinds: {           // 異常
    poison: { name: '中毒', glyph: '毒', seconds: 12, every: 2, percent: .012 },
    stun:   { name: '暈眩', glyph: '暈', seconds: 1.5, lock: true },
  },
  buffs: { pace: { name: '輕步', glyph: '步', pace: true } },   // 增益
  casts: { wolf: { poison: .4 } },   // 怪物命中時的觸發機率
  grace: 4,                          // 鎖定解除後幾秒內不會再被鎖
  immune: () => hasGuardCrystal(),   // 回傳 true 時不吃鎖定類
});

status.afflict('wolf');        // 命中時呼叫，回傳成立的狀態
status.boost('pace', .2, 30);  // 喝藥
status.step(dt);               // 每幀（遊戲秒）
player.speed = base * status.pace;
if (status.stunned) blockInput();
hud.render(status.view());     // [{id,name,glyph,left,share,text,good?}]
```

完整範例表見 `example-floor-024.js`，數字只代表第 24 層，不是全塔規則。

## 行為

- 同一狀態不疊加，再中一次重設時間。持續傷害預設不會扣掉最後 1 點 HP（`spareLastPoint: false` 可關閉）。
- `lock` 狀態期間 `stunned` 為真；解除後 `grace` 秒內不會再被鎖。
- 增益同種只留較大的一個，相同或更大的會重新計時。標 `pace: true` 的增益會乘進 `pace`。
- HP 歸零時全部清除。

## 不含

- 畫面圖示與說明框，由樓層或 HUD 用 `view()` 畫。
- 解藥對應表與存檔。正式數值以 S16 `systems/stats` 為準，此模組只管計時與觸發。

## 測試

```
node --test "docs/shared/status/tests/*.test.mjs"
```
