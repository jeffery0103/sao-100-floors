# 共用大招特寫（burst）

大招出手前先停住戰鬥、黑邊入場、喊出招式名，結束後切回並在每一擊閃光，最後一擊閃最大。分兩個檔：

- `burst-cinema.js`：只算時間與狀態，不碰 DOM、不匯入 three.js，可在 node 測試。
- `burst-overlay.js`：畫面層。**會操作 DOM**：在 `<head>` 加一個 `<style>`，在指定容器加一個 `<div>` 疊在畫布上（不增加繪製次數），沒東西時 `display:none`。

## 用法

```js
import { createCinema, prefersReducedMotion } from '../../shared/burst/burst-cinema.js';
import { createBurstOverlay } from '../../shared/burst/burst-overlay.js';

const cinema = createCinema({
  calm: prefersReducedMotion(),          // 減少動態：特寫縮短、不閃光、不加長頓幀
  reading: skill => skill.reading ?? '', // 招式名下方小字，可省略
});
const overlay = createBurstOverlay({ container: document.body, zIndex: 40 });

cinema.start(skill, '#5ab8ff');          // 放大招；期間樓層暫停敵人、移鏡頭
// 每個固定步（預設 1/60 秒）
const ready = cinema.step();
if (ready) castSkill(ready);             // 特寫結束，真正出招
// 大招命中
cinema.hit(isLastBlow);
hitStopFrames = cinema.stop(baseFrames);
// 每幀畫面
overlay.render(paused ? null : cinema.view());
```

## 選項

- `createCinema`：`length`、`calmLength`（特寫步數）、`stop`（頓幀倍率）、`flash`、`final`（閃光步數）、`calm`、`reading(skill)`、`name(skill)`。預設見 `DEFAULTS`。
- `createBurstOverlay`：`doc`、`container`、`id`、`zIndex`、`bar`（黑邊高度）、`color`（預設光色）、`font`。預設見 `OVERLAY_DEFAULTS`。`destroy()` 移除加入的元素。

## 減少動態

`calm` 為真時特寫縮短、名字不滑入、不閃光、頓幀不加長。CSS 另外依 `prefers-reduced-motion` 停掉速度線旋轉與黑邊動畫。

## 不含

- 鏡頭運鏡、停住敵人與音效，由樓層處理。
- 招式資料與光色，由樓層傳入。

## 測試

```
node --test "docs/shared/burst/tests/*.test.mjs"
```
