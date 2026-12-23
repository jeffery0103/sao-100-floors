# 手機共用處理（phone）

處理 iPhone 與 Android 網頁遊戲常見的三件事：轉手機後畫面沒跟著轉、連點放大頁面、沒有聲音。不含 three.js，不依賴任何樓層。來源：第 24 層與第 85 層。

## 用法

```js
import { watchOrientation } from '../../shared/phone/orient.js';
import { stopZoom } from '../../shared/phone/zoom.js';
import { unlockOnTap, playWhenSilent, pauseInBackground } from '../../shared/phone/sound.js';

watchOrientation();                       // 樓層照常監聽 resize 調整畫面
stopZoom();
playWhenSilent();
unlockOnTap(() => context.resume().catch(() => {}));
pauseInBackground({
  pause: () => context.suspend(),
  resume: () => context.resume().catch(() => {}),
  close: () => context.close(),
});
```

建議在登入畫面之前就啟動轉向與防放大，載入中轉手機也跟得上。

## 行為

- `watchOrientation(win, root)`：iOS 轉向時可能先送事件、後更新尺寸。收到轉向訊號後 0.6 秒內重新量幾次，尺寸真的變了就補送一次 `resize`。`<html data-orient>` 會是 `portrait` 或 `landscape`，可寫在 CSS。
- `stopZoom(doc)`：攔下雙指縮放。0.35 秒內的第二下改由頁面送出 `click`，按鈕照常反應。文字欄位與下拉選單不攔；拖曳、捲動、多指與停用的按鈕不會補送點擊。`pointerdown` 與 `touchstart` 不受影響。
- `unlockOnTap(run, doc)`：每次 `touchend`、`click`、`keydown` 都呼叫 `run`。iOS 不接受在 `pointerdown` 開始播放。`run` 要能重複呼叫。
- `playWhenSilent(nav)`：iPhone 靜音鍵打開時仍有聲音。瀏覽器不支援時回傳 `false`。
- `pauseInBackground({pause, resume, close}, {doc, win})`：切到背景時暫停，回來時繼續，真正離開頁面時關閉。玩家自己關掉聲音時，由樓層在 `resume` 裡判斷。

除了 `playWhenSilent`，都回傳一個函式，呼叫後移除監聽。

## 不含

- 音樂、音效與音量設定（見 S09）。
- 搖桿與觸控按鍵（見 S08、S36）。
- 雙指縮放地圖：樓層用 `pointer` 事件自己做，不受 `stopZoom` 影響。

點兩下放大只能在 iPhone 實機確認，桌機瀏覽器的手機模式不會重現。

## 測試

```
node --test "docs/shared/phone/tests/*.test.mjs"
```
