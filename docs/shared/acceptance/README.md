# Demo 驗收腳本

依 [#487](https://github.com/waterdolphinkiller/sao-100-floors/issues/487) 製作的第一版，可選用。用固定機位在桌機與手機兩種視窗各拍一張圖，量每個機位的繪製次數、三角面與貼圖記憶體，超過設定的上限就失敗。

## 樓層要做的事

在場景建好後掛一個全域物件：

```js
window.__demo = {
  renderer, scene, camera,
  // 選用：自己處理機位，例如瞬移角色、切時段。可回傳 Promise。
  setView(view) { /* view 是設定檔裡那一筆 */ },
};
```

沒有 `setView` 時，腳本直接把 `camera` 移到 `view.camera.position` 並看向 `target`。如果樓層每幀會重設鏡頭（跟隨角色），請提供 `setView`。

## 設定檔

參考 `example.json`。重點欄位：

- `demo`：相對於 repo 根目錄的 `index.html`，也可用 `--demo` 覆蓋。
- `budgets`：各裝置的上限，可用 `draw_calls`、`triangles`、`texture_mb`、`frame_ms_p95`。沒寫的項目不檢查。
- `devices`：預設 `desktop`（1280×720）和 `phone`（844×390、裝置比例 3、觸控）。
- `views`：每筆要有 `name`，可加 `query`（網址參數，例如切夜晚）、`camera`、`devices`（只跑部分裝置）和自己的 `budgets`（覆蓋同名項目）。

目前全塔沒有統一的三角面上限，範例的數字只是起點，請依樓層實測調整並在 PR 說明。

## 執行

```bash
pip install playwright && playwright install chromium   # 或用已安裝的 Edge：--channel msedge
python scripts/demo_acceptance.py path/to/config.json --out acceptance-out --channel msedge
```

輸出：每個機位與裝置一張 `名稱-裝置.png`、`report.json`、`report.md`。有超標、頁面錯誤或 HTTP 4xx/5xx 時結束碼為 1，設定檔錯誤為 2。`/favicon.ico` 的 4xx 預設忽略；其他要忽略的路徑可在設定檔加 `"ignore_http": ["/路徑結尾"]`。

## 量法說明

- `probe.js` 在頁面載入前注入，包住 `renderer.render`，把同一幀裡所有 pass（陰影、後製）加總，取取樣期間的最大值。
- 貼圖記憶體是估計值：場景材質用到的不重複圖片，以 RGBA 加完整 mipmap 計算。壓縮貼圖會高估。
- 無頭瀏覽器的幀時間不代表真機效能，`frame_ms_p95` 只適合同一台電腦前後比較。

## 測試

```bash
python scripts/test_demo_acceptance.py
```

只測設定解析與上限比較，不需要瀏覽器。
