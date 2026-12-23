---
ai_assisted: true
ai_role: "Claude 依層主規格製作世界規劃、模型產生程式、程序貼圖、前端程式、測試與文件，待層主審校"
human_curator: "@waqas86812"
human_reviewed: false
---

# 第 74 層完整世界 / Floor 074 World — v0.2.0

可以遊玩的第 74 層原創 3D 世界：第三人稱操作桐人、亞絲娜或有紀，與居民交談、接四個任務、用劍技戰鬥。直徑 2,700 m，座標沿用 `floors/floor-074/map.yaml`。
本目錄與上一層的 `v0.2.0-alpha.3` 原型各自獨立，沒有改動它的任何檔案。

![俯視圖](docs/captures/map-overview.webp)

## 啟動

在倉庫根目錄執行：

```bash
python3 -m http.server 8074 --bind 127.0.0.1 --directory docs
```

開啟 <http://127.0.0.1:8074/demos/floor-074/world/>。需要 HTTP（不能直接雙擊 index.html）、WebGL 2 與 import map。沒有建置步驟。

## 操作

| 動作 | 桌面 | 觸控 |
|---|---|---|
| 移動、轉向 | WASD、滑鼠 | 左搖桿、拖曳畫面 |
| 奔跑、閃避、跳躍 | 長按左 Shift、輕按左 Shift、空白鍵 | 搖桿推到底、閃避鍵 |
| 攻擊、格擋 | 左鍵、R | 按鈕（格擋可長按） |
| 一般劍技、突進劍技、爆發劍技 | E、T、Q | 按鈕 |
| 換角色、回復藥水 | 1 至 3、Z | 角色名稱、藥水按鈕 |
| 交談、使用、下一句 | F（選項用 1 至 4） | 按鈕、點對話框 |
| 視角距離、第一人稱 | 滾輪（拉到最近為第一人稱） | 眼睛按鈕 |
| 地圖、任務與背包、角色與劍技 | M、J、C | 按鈕 |
| 面向任務目標、設定 | V、Esc | 設定按鈕 |

## 遊玩內容

| 項目 | 內容 |
|---|---|
| 角色 | 桐人、亞絲娜、有紀。模型、動作與劍技沿用第 24 層，可在 C 面板替每人選擇三格劍技。二刀流不列入 |
| 登入 | 共用的 LINK START 畫面。只輸入玩家名稱，存在瀏覽器裡，**沒有帳號、密碼或伺服器**。每次開啟分頁只問一次，可略過 |
| 居民 | 瑪蓮、布魯諾、伊恩、賽拉（設定來自 `floors/floor-074/npcs/`），另有退路營隊長、衛兵、三位居民與會走動的路人 |
| 任務 | `floors/floor-074/quests/` 的四個任務，全部可以完成。選擇會改變對話、獎勵與世界旗標 |
| 怪物 | 蜥蜴人領主三隻：會記住重複的招式，換招可讓牠露出弱點。惡魔僕從四隻：抗劍擊 |
| 地圖標示 | 任務、人物、設施、怪物四類圖示，可各自開關。點地圖可放自己的標記、改圖示、寫備註、設為導引目標。小地圖、羅盤與光柱同步 |
| 音效 | 分區配樂、戰鬥配樂、環境聲、腳步、劍擊、命中、介面提示。音樂與音效分開調整 |
| 存檔 | 共用存檔（S06）：Col、物品、任務旗標。可在設定匯出 |

等級規則：共用存檔低於 Lv.78 時，本層以 Lv.84 同步遊玩，不改動存檔的等級與經驗值。

## 可以去哪裡

| 區域 | 內容 |
|---|---|
| 卡姆戴特 | 城牆與可走的牆頂、塔樓、兩座城門、補給街、廣場與噴泉、鐘樓、轉移門、花園、94 棟建築。旅舍一樓可進入 |
| 丘陵 | 風脊望台、風車丘＊、木橋、鏡灣湖與棧橋＊ |
| 老林 | 巨樹、垂藤、苔石、遺跡、林地測繪點 |
| 沉柱遺跡＊ | 階梯往下進入大型地下列柱廳 |
| 藍花草甸 | 花田、石橋、退路營 |
| 迷宮 | 山壁入口、諸徑之廳、休整區（高 135 m）、守層關卡圓頂（高 250 m） |

＊ 為本次新增提案，不在 `map.yaml` 內，待層主審核。資料中標有 `proposal: true`。

守層關卡是空場地，只保留空間與反結晶區標記。守層頭目「閃耀魔眼」不在本次範圍。

## 目錄

| 路徑 | 用途 |
|---|---|
| `src/` | 執行期程式。`main.mjs` 為進入點，其餘見下方「修改玩法」 |
| `data/world.json` | 地圖設定：出生點、傳送點、分區、室內、道路、河流、燈火、模型清單 |
| `data/` 其他檔 | 高度場、地表遮罩、樹木、物件擺放、天空、UI 地圖 |
| `models/` | 渲染用 GLB。`collision.glb` 是獨立的碰撞代理，`terrain.glb` 供建模軟體交換 |
| `textures/` | 本專案自製的程序貼圖 |
| `tools/` | 模型、地形、貼圖、截圖與量測的產生程式 |
| `tests/` | 資料測試與官方 S22 驗收設定 |
| `docs/` | [整合指南](docs/INTEGRATION.md)、[測試與效能](docs/TEST_REPORT.md)、[素材與授權](docs/ASSETS.md)、[研究與出處](docs/REFERENCES.md)、[怪物交件單](docs/HANDOFF.md)、截圖 |

## 修改世界

地形、道路、河流、分區與城鎮格局都在 `tools/plan.mjs`。改完後重建：

```bash
npm install --no-save three@0.170.0 @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp js-yaml
pip install numpy opencv-python cairocffi pillow playwright

python3 tools/textures.py textures     # 只有改貼圖時才需要
node tools/build.mjs                   # 模型、碰撞、地形、data/
python3 tools/bake_impostors.py        # 只有改樹種時才需要，要有 Chrome
node tools/overview.mjs                # 地圖
node --test tests/*.test.mjs
python3 tools/verify.py                # 在瀏覽器中實走全圖
```

請把 npm 套件裝在倉庫外層或自行忽略 `node_modules`，不要提交。
`data/`、`models/` 的檔案都由程式產生，請改 `tools/`，不要手改輸出。

常見修改：

- 新增傳送點：`tools/plan.mjs` 的 `stones`。
- 新增房屋或改街道：`tools/town.mjs`。
- 新增道具：在 `tools/props.mjs` 定義模型，在 `tools/build.mjs` 擺放。
- 換成手工建模的 GLB：材質名稱用 `castle`、`timber`、`roof` 等既有層名（見 `src/assets.mjs` 的 `LAYERS`），把檔名加入 `world.json` 的 `models`。
- 匯出單檔全地圖供 Blender 使用：`node tools/export-full.mjs 輸出路徑.glb`。約 57 MB，超過倉庫 3 MB 限制，不可提交。

## 修改玩法

| 想改什麼 | 檔案 |
|---|---|
| 任務步驟、台詞、選項、獎勵、物品 | `src/quests.mjs`（純資料，中英成對） |
| 居民的位置、模型、閒聊 | `src/people.mjs` 的 `FOLK` |
| 怪物與木樁的位置 | `src/encounters.mjs` |
| 怪物的數值與招式 | `src/foes.mjs` 的 `KINDS` |
| 任務道具的外形與位置 | `src/props.mjs` |
| 分區配樂與環境聲 | `src/sound.mjs` 的 `MUSIC`、`BED` |
| 地圖圖示種類、設施點 | `src/marks.mjs` |
| 角色名單 | `src/hero.mjs` 的 `ROSTER` |
| 怪物模型 | `tools/foes.mjs`，改完執行 `node tools/foes.mjs` |

改完請執行 `python3 tools/play_check.py`，它會把四個任務與戰鬥從頭玩一次。

## 網址參數

| 參數 | 作用 |
|---|---|
| `?quality=low\|medium\|high\|auto` | 畫質 |
| `?time=morning\|afternoon\|dusk\|night` | 時段 |
| `?spawn=plaza` | 從指定傳送點開始，代號見 `world.json` 的 `stones` |
| `?lang=en`、`?wind=off`、`?autostart=1` | 語言、關閉風、略過標題 |
| `?hero=asuna`、`?view=first`、`?mute=1` | 開場角色、第一人稱、靜音 |
| `?fps=1` | 官方 S38 FPS 顯示 |
| `?dynres=0` | 關閉動態解析度 |
| `?dev=1`、`?loop=0` | 測試用，開放 `window.__demo`、停止主迴圈。`dev` 不讀寫共用存檔 |
