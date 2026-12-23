---
ai_assisted: true
ai_role: "Codex 協作製作本機圖鑑、芽角兔試接工具與測試。概念圖由 AI 生成。"
human_reviewed: false
---

# Aincrad Creature Library · 生物素材庫試接版

這個網站讓層主從全塔搜尋生物、預覽一隻芽角兔，再把同一版本放進兩個樓層場景。查詢範圍涵蓋 001–100 層。靜態發布時保留 docs 下的相對路徑，包含 demos 和 shared。

[公開網站](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/) · [開發中](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/#v=working)

**跨層正式驗收只統計完整核定的版本。** 即使為 0，仍可從「開發中」查找有明示條款的候選，逐件查看來源與限制。技術等級、授權與實機驗收分開判讀。主檔面數級別及手機候選只供初篩，詳見[成本說明](../../systems/creatures/SCAN.md)。

## 我要製作或登記生物

從[製作指南草案](../../systems/creatures/guides/CREATURE_CREATION_GUIDE.md)選擇模型、骨架、動作或行為範本。已經有樓層作品時，查[全塔盤點](AUDIT.md)及[資產登記說明](../../systems/creatures/registry/README.md)，用[登記資料](registry/registry.json)的 `catalog_id` 對回本站卡片。公開站會隨主倉發布，可能落後於本機草案。

## 如何查模型

在「開發中」展開篩選，選擇 [樓層程式](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/#v=working&format=樓層程式)、共用 GLB、樓層 GLB 或試接包。程式卡的「造型來源」與「更新邏輯」直接連到主倉對應行。共用替身和同造型變體可用別名搜尋，一筆不等於一個獨立物種。

「開發中」可按進度、名稱、模型 ID 或樓層查詢。按「檔案與來源」核對原始資料。共用模型的樓層是清單宣告的範圍，樓層專用模型列出來源層。兩者都不保證已接入遊戲。

| 進度 | 證據 | 還需確認 |
| --- | --- | --- |
| 共用替身 | 多個物種名稱共用通用人形或幾何 | 物種專屬造型 |
| 程式動作 | 找到造型與姿勢、位移或演出更新 | 行為觸發與環境依賴 |
| 程式行為 | 找到造型與互動、感知或戰鬥邏輯 | 解除樓層依賴、授權和跨層試接 |
| 已有模型 | 主 GLB 內有網格 | 骨架或程式驅動方式 |
| 已有骨架 | 有蒙皮關節，未內嵌動畫 | 外部動作或程式行為，例如朔牙 |
| 內建動作 | GLB 含動畫片段 | 動作映射、行為與實機表現 |
| 可跨層試接 | 芽角兔有兩層試接工具 | 正式資料、授權與匯入驗收 |

[模型索引](catalog/models.json)由 [inventory.mjs](inventory.mjs) 讀取共用清單 monsters 類及逐一核對的樓層 GLB。以主檔計數，遠距版附在同一筆。索引保留路徑、SHA-256、動作名稱與關節數，不重發模型。授權欄依來源記載，待確認者僅連結說明。未合併的修訂、純程式幾何與只有設計稿的生物不計為新增 GLB。

[程式清單](procedural.mjs)按樓層、實作與來源定位。只讀程式碼，不執行樓層模組。更新清單時核對兩段來源，名稱取自 Demo，保留層主命名。定位字串消失或不唯一會中止產生。程式分類與 GLB 分類各自描述已有證據，不能直接換算成完成百分比。詳見[盤點和後續驗證](INVENTORY.md)。

## 快速試用

在專案根目錄執行下列指令，開啟[本機素材庫](http://127.0.0.1:8000/docs/creature-library/)。結束後按 Ctrl+C。圖鑑不需安裝套件。3D 頁面沿用兩個樓層的 jsDelivr Three.js 版本，需要網路、WebGL 2 與支援 Web Crypto 的瀏覽器。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

1. 先看首頁的「可直接使用 0 種」。選「開發中」搜尋 **芽角兔**，點「預覽動作與習性」。試「短跳與動作」的七個選項，再切回「習性」調整距離。
2. 點「匯入樓層」，保留 032 預設值，按「下載試接包」。點「開啟 032 空場景」，先確認有地面和 **0 隻** 生物。按「匯入試接包」，選剛下載的 ZIP，無須解壓。
3. 按「靠近」觀察警戒，再「貼近」觀察跳離，最後「退遠」讓牠放鬆。可試「暫離一隻」、調整位置、匯出設定後再載入。若瀏覽器偏好減少動態效果，請按「繼續」。
4. 回到匯入頁切換 034，下載另一個 ZIP，開啟該層空場景並匯入。試著選錯層的 ZIP，既有生物應保持原狀。
5. 要接進自己的專案時，展開匯入頁「接進現有專案」，依照目前樓層的三段程式在**副本**試接。其他場景請看 [`attach` 範例與分拆方式](kit/README.md)。網站不會寫回遊戲檔案。

| 預設試放 | 引擎 | 匯入後 | 暫離後回場 |
| --- | --- | --- | --- |
| [032 巨木步道](http://127.0.0.1:8000/docs/creature-library/scene.html?floor=032#empty) | r187 | 1 隻 | 5 秒 |
| [034 城外獸道](http://127.0.0.1:8000/docs/creature-library/scene.html?floor=034#empty) | r170 | 3 隻 | 12 秒 |

兩層使用相同的 `bud-hare.glb` 和程式。只有 `placement.json` 的落點、數量、時間和樓層等設定不同。請退離出生點 4.5 m 以上並保持場景播放。短倒數供審查使用，原稿的重生設定未變。

## 收錄與製作

- [生物素材庫](index.html)只展示已核定的完整版本。本次沒有匯入正式上架資料，正式可用與樓層採用皆為 0。
- [開發中](http://127.0.0.1:8000/docs/creature-library/#v=working)收錄跨層與樓層模型。其中芽角兔有模型、動作與距離反應，仍缺正式 `model_id`、`base_hp`、掉落物 ID、數量及授權與匯入審核。試驗場與場景試放不增加適用樓層。
- [設計圖鑑](http://127.0.0.1:8000/docs/creature-library/#v=guide)有 66 份第 032 層設計，含開發中的芽角兔，排除 067 守層者。每筆可看原稿、概念圖、缺件與製作紀錄。「認領製作」與「接續製作」只將筆記和收藏存到瀏覽器。可自行交付 JSON 給下一位創作者，對方在同一物種載入後確認再儲存。
- 樓名直接讀取官網 [floors-data.json](../floors-data.json)，Pages 依 [樓層索引](../../floors/INDEX.md) 重建。本機若要更新樓名，在獨立工作副本執行 `python3 scripts/build_site_data.py`（也會重打包選單）。共用模型、樓層模型、程式來源或[圖鑑](../../floors/floor-032/monsters.md)變更時，從根目錄執行 `node docs/creature-library/sync.mjs`，提交產生的 `catalog/models.json` 與 `catalog/monsters.md`，再執行下方測試。勿直接編輯產物。[檢索資料](catalog/entries.json)沿用固定版作品 ID、適用層、標籤和完成度。`sourceIndex` 是匯出前索引的來源摘要。這份精簡資料只接受設計和開發中兩種狀態。正式上架須另接已核定的版本清單。
- 試接包版本 `0.3.0-rc.1` 和圖鑑作品引用 `creature:f032_species_035@0.1.0` 各自版控。後者是試接索引引用。未新增[正式物種紀錄](../../systems/creatures/README.md)或[共用模型登記](../../assets/models/manifest.yaml)，不要求先合併其他 PR。

## 重跑驗證

從專案根目錄執行，第一組只使用 Node 內建模組（本輪以 Node 24 測試）。涵蓋圖鑑、搜尋、模型摘要、動作、距離反應、兩層 60 組設定、錯層、篡改與接入位置。

```sh
node --test docs/creature-library/check.test.mjs
python3 scripts/validate_floors.py
python3 scripts/validate_demos.py
```

如需讓審查工具實際點選網頁，可在本機伺服器運行時另開終端。以下為 macOS / Linux 的選用步驟，需要 Chrome、Node、npm 及網路。測試使用獨立、靜音的瀏覽器環境。

```sh
qa_dir="$(mktemp -d)"
npm install --prefix "$qa_dir" --ignore-scripts --no-audit --no-fund --no-save playwright-core@1.66.0
NODE_PATH="$qa_dir/node_modules" node docs/creature-library/try-browser.cjs
```

模擬專案子路徑時，將 `ACL_BASE` 設為完整站址（含結尾斜線），例如 `http://127.0.0.1:8000/sao-100-floors/creature-library/`。

預期輸出 `034 3 OK` 與 `032 1 OK`，後方兩個模型摘要相同。測試從網頁下載 ZIP，開啟預設空場，確認沒有另取範例模型。再檢查跳離 0.78 m、錯誤匯入保留原場、重生、卸載及重載。匯入頁只驗證這版的固定檔案和設定，不執行外來 ZIP 中的程式。解壓後自行接入前仍需檢查來源。

## 來源與邊界

- 原作 @CyberNovaPixelPulse，[第 032 層圖鑑](https://github.com/waterdolphinkiller/sao-100-floors/blob/2f5d753fb21d8b6f200aacc350ac6d882580bcdf/floors/floor-032/monsters.md)。九張圖像檔包含一張封面和八張物種圖版，均為 AI 生成的設計參考。原稿的狩獵、天候與收益描述沒有接入試接程式。
- 芽角兔模型、骨架、貼圖和動作由團隊自製。這版合併中景網格與七段動作，保留署名與改作說明。創作內容見 [CC BY-SA 4.0](../../LICENSE-CONTENT)，程式見 [MIT](../../LICENSE-CODE)。完整署名與用法見[包內說明](kit/README.md)。
- 試接頁直接引用 [032](../demos/floor-032/world.js) 與 [034](../demos/floor-034/town.js) 既有模組，沿用各自作者、引擎與資產聲明。相容基準為 [36f184b](https://github.com/waterdolphinkiller/sao-100-floors/tree/36f184b41958be7fb0cce88969c1423d5dde51ce)。場景和引擎未放進 ZIP。主線若更換場景結構或入口，需重測轉接。
- 關聯 [#286](https://github.com/waterdolphinkiller/sao-100-floors/issues/286) 和 [#291](https://github.com/waterdolphinkiller/sao-100-floors/pull/291)。本機試接不涉及發布、帳號、戰鬥、獎勵或正式存檔。外部層主能否在 10 分鐘內獨立完成試接仍待真人驗證。
