# SAO 100 Floors

開發、修改或驗收樓層與跨層共用系統前，先讀 [共用系統接入指引](systems/integration/README.md) 的索引。從實際入口判斷適用項目，按代號讀接法與驗法。純劇情或資料工作只查相關契約。沿用本層技術，保留使用者改動。

- 只收到「開發第 N 層」時，先用 `git ls-tree -r --name-only HEAD -- floors/floor-NNN docs/demos/floor-NNN` 核對磁碟和既有遊戲入口。依指引 §0 簡述接入缺口、現有替代與第一個可驗收目標。若有適用、相容且無等價功能的缺口，優先把共用模組接進既有入口，實測功能、焦點與資料保護。若已有等價實作、無適用缺口或有阻礙，列出依據並完成可執行的工作。保留原玩法，避免另開平行 Demo 或擴大重寫。
- 指定功能、修錯或驗收時，依任務範圍檢查適用的共用契約與可玩入口的操作安全。實作限於任務相關的接入與修正，其他缺口列入回報。
- 樓層需要野怪、動物、Boss、使魔、刷怪點或生態配置時，先依 [ACL 查詢流程](systems/creatures/SCAN.md) 執行 `node scripts/acl_search.mjs --query 狼`（換成需求關鍵字）。核對來源、依賴、適用樓層與授權，優先沿用相容作品。只有替身或未驗證版本時，說明缺件。交件前用 `--id 資產ID --handoff` 或 `--file 模型路徑.glb` 整理草稿。
- 新增、修改或盤點怪物、動物、使魔及 Boss 模型時，先查 [S10](systems/integration/README.md) 與 [ACL 製作指南草案](systems/creatures/guides/CREATURE_CREATION_GUIDE.md)。按名稱、變體及來源路徑查舊 ID。用 `node scripts/build_acl_registry.mjs --check` 唯讀核對登記。列出命中的作品、缺件和未驗證的權利，避免重複登記。
- 完成生物造型、動作或行為修改後，依 [ACL 規格檢查](systems/creatures/SCAN.md) 執行 `node scripts/acl_scan.mjs --check --review=檔案路徑`。先修正本次引入的錯誤，按實際能力核對提醒，在交件單列出未確認的權利與實測項目。不可代填核准。
- 預設寫入僅限目標樓層的上述兩個目錄。未獲明確授權時，站點連結、全塔索引、共用碼和共用測試目錄只提出建議。請把本層測試留在本層。不得自行發布。
- 先遵守 CONTRIBUTING.md、ARCHITECTURE.md、AI_COLLABORATION.md 和適用的樓層規範。勿把草案或範例當成必接 API。
- 增改共用功能時同步更新同一份索引及接法，執行 python3 scripts/validate_integration.py。樓層驗證見指引 §5。
- 交代實際異動、驗證證據與未測部分。未經真人確認，保留 human_reviewed: false。

## 鐵律

- 不放寬預算、不改測試來過關。測試失敗先判斷是程式錯還是測試過時，並寫下依據。
- 簡化或作弊測試（補血、傳送等）須明確標示，不可宣稱已驗證平衡。
- 提交前檢查 `git show --stat`。含草稿目錄時不得盲目 `git add -A`。
- 未經真人實際審閱，不得標註「已人工審校」，保留 `human_reviewed: false`。
