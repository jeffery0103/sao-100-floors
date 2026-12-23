# 手機 FPS 顯示（fps-meter）

網址加 `?fps=1` 時在畫面上顯示幀率，方便實機測試。沒有參數時 `createFpsMeter` 回傳 `null`，不建立元素也不載入樣式。來源：第 24 層。

## 用法

```js
import { createFpsMeter } from '../../shared/fps-meter/fps-meter.js';
const meter = createFpsMeter({ getScale: () => dynres.scale });
function frame(now) { meter?.tick(now); /* ... */ requestAnimationFrame(frame); }
```

選項：

- `param`：網址參數名，預設 `'fps'`，值為 `1` 才開。
- `position`：`'auto'`（觸控在下、滑鼠在上）、`'top'`、`'bottom'`。會避開瀏海與底部手勢區。
- `getScale`：選填，回傳動態解析度比例；回傳 `null` 不顯示。
- `parent`：掛載節點，預設 `document.body`。

回傳 `{ el, tick(now), reset(), dispose() }`。樣式由模組旁的 `fps-meter.css` 以 `<link>` 載入。

## 數字意思

- `fps`：最近 1 秒平均幀率。
- `1%`：最近 10 秒最慢 1% 幀的平均幀率，看偶發卡頓。
- `max …ms`：最近 10 秒最長的一幀。
- `×0.85`：動態解析度比例（搭配 S25）。

超過 1 秒的間隔視為暫停（切到背景、載入）不計入。切回分頁、從快取返回或點計數器都會重設。

## 測試

```
node --test "docs/shared/fps-meter/tests/*.test.mjs"
```
