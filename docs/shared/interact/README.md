# 互動目標選取（interact）

討論：Issue #416「全塔互動物件」中的「目標選取與提示」 · 操作：S08 `aincrad-hud/action-bridge.js` · 狀態：**第一版，可選用**

不含畫面的函式模組：每幀從附近的物件選出唯一的「目前目標」。提示文字、鍵盤 F、觸控互動鍵都指向它，所以提示哪個就啟動哪個。寶箱內容、發獎、動畫與機關邏輯仍由樓層負責。

## 規則

- 物件提供距離、可用條件、提示文字與 `use()`。
- 選最近的可用物件。目前目標仍可用時，另一個要比它近 `margin`（預設 0.5 m）才切換，站在兩者中間時提示不會來回跳。
- `world.interact` 帶的 `target` 必須等於目前目標；省略、`undefined`、`null` 或不符一律拒絕，不會呼叫 `use()`。
- `onChange` 在目標換了或同一目標的提示文字改變時通知。
- 每次 `update()` 之間最多執行一次 `use()`；物件用過後回報 `available:false`，連按不會重複發獎。
- `blocked()` 為真（對話、選單、登入或輸入 ID）時沒有目標，按鍵一律拒絕。

## 接入

```js
import { createInteractTargets } from '../../shared/interact/target.js';
import { createActionBridge, bindKeyboard } from '../../shared/aincrad-hud/action-bridge.js';

const pick = createInteractTargets({ blocked: () => dialogOpen || menuOpen });
const bridge = createActionBridge({
  dispatch: e => e.id === 'world.interact' ? pick.dispatch(e) : floorDispatch(e),
  reset: floorReset,
});
const unbind = bindKeyboard(bridge, { getInteractTarget: pick.getInteractTarget, isEnabled: () => !menuOpen });

// 每幀
const shown = pick.update(nearby.map(o => ({
  id: o.id, distance: o.position.distanceTo(player.position), range: 2,
  available: () => !o.opened, prompt: o.prompt, use: () => o.open(),
})));
promptText.textContent = shown?.prompt ?? '';
// 觸控：shown 改變時用 hud.registerInteract 登記同一個 id（pick.onChange 可通知）。
```

| 匯出 | 說明 |
| --- | --- |
| `createInteractTargets({margin, range, blocked})` | `margin` 預設 0.5 m，`range` 預設 2 m |
| `.update(candidates)` | 每幀呼叫，回傳 `{id, prompt}` 或 `null` |
| `.dispatch(e)` | 給 adapter：只處理 `world.interact`，回 `accepted`／`rejected`，其他 `unsupported` |
| `.getInteractTarget()` | 給 `bindKeyboard` |
| `.current`、`.onChange(fn)`、`.clear()` | 目前目標、換目標通知、離場或開對話時清空 |

## 不在範圍內

物件登錄表、寶箱與採集點、發獎與存檔、視線中心優先或玩家手動切換目標（#416 仍在討論）。

## 測試

```
node --test docs/shared/interact/tests/*.test.mjs
```

共 13 項，涵蓋 #416 的驗收：門和寶箱並排時提示哪個就啟動哪個、站在中間不來回跳；連按不重複發獎；輸入 ID 時按鍵不觸發，回到遊戲按一次只觸發一次；鍵盤 F 與觸控經 action-bridge 選到相同目標；距離須為 0 以上的有限數，負數或 NaN 的候選一律忽略。

_AI 協作聲明：使用 Claude Code 協助撰寫，依第 24 層層主指示，待人工審閱。_
