# 官方整合指南

## 目前狀態

- 開發分支：`feat/floor-074-world-v0.2.0`，以 `main` 的 `b44111b5` 為底。推送到層主的 fork，由層主審校後自行提交 PR。
- 變更範圍：只新增 `docs/demos/floor-074/world/`。沒有修改任何既有檔案或共用系統，也不需要修改。
- 放在 `world/` 子目錄，是為了讓既有的 alpha 原型照常運作。兩者可以並存、比較，再決定何時切換。

## 併入步驟（由層主執行）

1. 更新 `main`，建立自己的分支，把 `docs/demos/floor-074/world/` 複製進去。
2. 執行官方驗證：
   ```bash
   python3 scripts/validate_floors.py
   python3 scripts/validate_demos.py
   python3 scripts/validate_integration.py
   node --test docs/demos/floor-074/world/tests/*.test.mjs
   ```
3. 用有顯示卡的電腦與手機實測，把結果補進 [TEST_REPORT.md](TEST_REPORT.md) 的未驗證項目。
4. 審核標為提案的內容（見 [REFERENCES.md](REFERENCES.md)），決定是否寫回 `floors/floor-074/map.yaml`。
5. 審校後把 README 的 `human_reviewed` 改為 `true`，再自行提交 PR。官方規定每人同時最多一份 3D Demo PR。

需要入口連結時，在既有原型的頁面加一個指向 `./world/` 的連結即可。要直接取代原型時，把 `../floor-074/index.html` 改為轉址，並保留舊檔於 Git 歷史。這兩件事都沒有代為執行。

## 共用模組

先查過 `main` 的共用模組，再決定哪些自己做。沒有修改任何共用檔案。

| 代號 | 狀態 | 用法 |
|---|---|---|
| S01 登入 | 已接 | `launchLinkStartLogin`，玩家名稱存在共用的 `sao_player_id` |
| S03 角色與 S10 劍技 | 已接 | 第 24 層的角色模型、步態、姿勢與招式資料。第 85 層是先例，做法相同 |
| S04 天空、S05 渲染 | 已接 | `sky-render.js`、floor-001 cinema pipeline、floor-041 Three r170 |
| S06 存檔 | 已接 | `aincrad-save`。`?dev=1` 時只在記憶體 |
| S08 鍵鼠 | 已接 | `mountDesktop`，觸控與鍵鼠走同一個 `act()` |
| S09 音訊 | 已接 | `BgmCrossfader`，戰鬥音效用第 24 層的錄音與合成設定 |
| S12 美術與模型 | 部分 | 引用 floor-001、floor-046 的 PBR 貼圖，載入器用 floor-010 |
| S13 探索、S14 互動、S29 快速移動 | 已接 | 路石全部解鎖。S13 不存檔 |
| S15 任務紀錄 | 已接 | `createQuestLog`、`defineQuests` |
| S16 數值 | 已接 | `stats-core` 與 `stats-rules.json`：HP、體力、傷害 |
| S21 跟隨鏡頭 | 已接 | `createFollowCamera`，碰撞由本頁的 `phy.sweep` 提供 |
| S22 驗收、S25 動態解析度、S35 水面、S38 FPS | 已接 | 同前版 |
| S27 爆發演出、S32 打擊回饋、S33 劍光 | 已接 | |
| S28 路人 | 已接 | `createTownCrowd`，路線來自 `world.json` 的 `streets` |
| S36 狀態介面 | 已接 | `createHudFrame`、`createStatusHud`，含觸控按鈕 |
| S02 共用選單 | 未接 | 使用本頁的設定視窗 |

**本次新做的部分**，因為共用模組沒有對應功能：地圖標記與導引（`marks.mjs`）、對話視窗與選項、任務劇本執行（`story.mjs`）、蜥蜴人領主的學習行為（`foes.mjs`）、蜥蜴人模型、任務道具。

## 跨系統契約

| 代號 | 狀態 |
|---|---|
| X01 樓層資料 | 座標對應：`x = x`、`z = −y`、`y = 高度`。`tests/world.test.mjs` 會核對 `map.yaml` |
| X02 地圖與移動 | 安全區內怪物不會追擊。反結晶區已標示，本層沒有結晶道具 |
| X03 分區與轉移門 | 層內傳送可用。跨層傳送未接，第 73、75 層尚未提供接點座標 |
| 經濟與任務 | 物品代號 `item_f074_*`、旗標 `flag_f074_*` 依任務檔。本專案另加 `flag_f074_supply_issued`（起始藥水已發放） |

## 後續接入點

- **守層頭目**：場地半徑 28 m，地面高 250 m，設定在 `interiors` 的 `floor-encounter`。`createFoes` 可加入新種類。
- **新任務**：在 `src/quests.mjs` 加一筆資料，步驟可用 `npc`、`spot`、`zone` 或 `event` 完成。
- **跨層銜接**：`progress.mjs` 讀寫共用存檔，其他樓層取得的 Col 與等級會帶進來。
- **碰撞**：`models/collision.glb` 與渲染模型分開，按 256 m 分塊。由 `tools/build.mjs` 一併產生。
