# 艾恩葛朗特主程式（雛形）

<!-- ai_assisted: true · human_reviewed: false -->

RFC-0011（全塔主程式統一掛載）第 1 階段的隔離雛形。**試驗用，不是正式入口**；各層原本的 `docs/demos/floor-XXX/` 網址照舊單獨開啟、單獨登入、單獨存檔，這裡不改任何樓層原檔。

## 開啟

| 網址 | 用途 |
|---|---|
| `docs/shared/shell/index.html?floor=80` | 登入一次後進第 80 層城鎮（赫利奧斯破雲站） |
| `…?floor=80&scene=arena` | 直接進第 80 層戰鬥試驗場（測試場景） |
| 加 `&linkstart=0` | 略過登入 |
| 加 `&esc=menu-once` | 改用 Esc 試驗規則（預設 `rfc0004`） |
| 加 `&dev=1` | 系統選單出現「轉移門（試驗用）」清單；正式版照 RFC 用遊戲內傳送門 |

`?floor=` 只接受 `registry.js` 登錄過的樓層；其他數字顯示「還沒接入」並附原單層網址。

## 結構

| 檔案 | 內容 |
|---|---|
| `shell.js` | 生命週期與換層：核對 → 停輸入 → 卸載並等清理 → 掛載 → 成功才改網址並顯示；請求序號只留最新 |
| `scope.js` | 每次掛載的清理範圍（反序、只清一次、晚到的登記立刻執行） |
| `registry.js` | 樓層描述檔（欄位照 RFC-0011 §2.3 草案） |
| `services/input.js` | 輸入路由與焦點持有者；Esc 兩規則並存；原生模組經共用 `desktop-input` 派送 RFC-0004 動作 |
| `services/frame.js` | 唯一的畫面更新迴圈，沒有訂閱就停 |
| `services/settings.js` | 主程式偏好，鍵 `aincrad-shell.prefs.v1` |
| `services/save.js` | 唯讀快照＋具名請求；後端可抽換，雛形只有記憶體後端（展示進度，不動正式存檔） |
| `ui.js` | 啟動畫面、系統選單、錯誤畫面、提示 |
| `adapters/legacy-frame.js` | 把原本的單層頁當「可嵌入的舊頁」掛載（同源 iframe，不改原檔） |

## 樓層模組介面

```js
export async function mount(host, services, context) {
  // context: { signal, scope, floor, scene, safePoint, log }
  // services: { input, frame, ui, save, settings, session, travel }
  return { focus() {}, unmount: () => context.scope.close() };
}
```

範例：`docs/demos/floor-080/shell/arena.js`。

## 已知限制

- 可嵌入的舊頁與主程式同源，子頁仍碰得到同源儲存；這不是安全邊界（RFC-0011 §3.2）。
- 子頁自己的迴圈、輸入、聲音照舊；主程式只在外層攔系統鍵和 Esc。
- 鎖鼠中的失鎖規則需要在 Chrome、Edge、Firefox 實際鎖鼠測試。
