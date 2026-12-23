---
ai_assisted: true
ai_role: "Codex 製作本機盤點工具、測試與說明"
human_reviewed: false
---

# ACL 本機盤點與同步

使用 Node 22 以上及 Git，在有完整工作檔案的儲存庫執行。只需本機資料。未修改 CI、未上傳檔案。第一次先執行唯讀檢查。

```sh
node scripts/acl_scan.mjs
node scripts/acl_scan.mjs --base=origin/main --json
node scripts/acl_scan.mjs --check
node --test scripts/acl_scan.test.mjs
```

## 如何判讀

- 預設以 HEAD 比對工作目錄，包含尚未加入 Git 的 GLB。已提交的分支改用 `--base=origin/main`，先確認本機參照的版本正確。摘要各列前五項，`--json` 印出完整結果。
- `changes` 的 `delta` 為新增、修改、刪除或 null。改名呈現為刪除與新增。`drift` 另比對登記表 SHA-256，已提交的檔案仍能發現未同步的摘要。稀疏簽出時缺少的檔案也會顯示為刪除，須先查 Git 樹。
- `models` 含檔案大小、摘要、三角面、材質、關節、內嵌動作、貼圖數及必要擴充。以 GLB 2 的 JSON 區塊為依據，每份網格計一次，未解碼外部資源或量測實機效能。`invalid` 列出標頭或中繼資料讀取失敗的檔案，不涵蓋完整 glTF 規格。
- `unregistered` 是未被 ACL 引用的所有 GLB，包含道具、NPC 與場景，需逐件判斷。`duplicates` 只列完全相同的內容，不能排除不同壓縮或低模版本的關聯。另看 `relatedCandidates`，去除 low、high、near、far、LOD 數字和 v 版號等後綴後比對檔名，跨目錄同名也可能誤判，僅供人工核對。
- `candidates` 只以命名與幾何關鍵字篩選 `docs/demos`、`docs/shared`、`floors` 下的 JS、TS 與 HTML 等來源。檢查 `hits` 的函式或變數以及更新邏輯。`references` 列出同檔既有資產，不能證明命中的每個造型已收錄。範圍不含隱藏目錄、符號連結、依賴及常見打包輸出。非典型命名、跨檔拆分可能漏列。工具不執行樓層程式。
- `missingCredit` 和 `missingLicense` 列出未知作者與授權條款。欄位已填仍須核對來源和人工許可。重複、待分類及權利缺件均僅提示。
- `--check` 遇 GLB 解析錯誤、已登記 GLB 漂移、登記重建不一致、網站模型清單或圖鑑與原稿不同時回傳 1。一般盤點完成回傳 0。引數、Git、讀寫或同步失敗回傳 2。

## 確認後同步

先依[登記說明](registry/README.md)修改來源、補上檔案加入紀錄和必要證據。未確認的候選先留待審。請在獨立工作副本確認生成檔無需保留的手動修改，再執行下列指令。

```sh
node scripts/acl_scan.mjs --sync
node scripts/acl_scan.mjs --check
node --test scripts/acl_registry.test.mjs docs/creature-library/check.test.mjs
git diff -- docs/creature-library/catalog docs/creature-library/registry
```

`--sync` 依序呼叫網站同步及資產登記產生器，更新 `catalog/models.json`、`catalog/monsters.md` 與 `registry/registry.json`。產生器報錯時還原執行前的三份內容，中途強制終止不保證還原。工具不會自行採納候選、變更原模型、核准授權或升級驗收狀態。

## 查詢、引用與交件

在專案根目錄執行。工具唯讀取用本機清冊和圖鑑，先用 `node scripts/acl_scan.mjs --check` 核對同步狀態。查詢不寫回樓層。無命中時再查未登記作品與開發中的修訂。

| 需求 | 操作 |
| --- | --- |
| 放置野怪、設計刷怪點或做新造型 | `node scripts/acl_search.mjs --query 狼` 搜尋名稱、別名、附註、ID 及路徑。先查全塔，再看指定樓層 |
| 查適用範圍 | `node scripts/acl_search.mjs --floor 028 --min-level L2 --json` 包含來源、宣告、試接或採用任一相符。逐欄判讀 |
| 找動作 | `node scripts/acl_search.mjs --format glb --rig --animation walk` 查主檔。核對遠距版、外部驅動、工具鏈與[動作對照](guides/ANIMATION_STANDARD.md) |
| 更新既有作品 | `node scripts/acl_search.mjs --id monster_crab --handoff` 沿用 ID，核對[遷移流程](guides/MIGRATION_GUIDE.md)與修訂前後摘要 |
| 新 GLB | `node scripts/acl_search.mjs --file docs/shared/models/monsters/monster_crab.glb` 改成實際路徑。按路徑或摘要找同源，遠距版不要重複登記 |
| 新程式造型 | 用 `node scripts/acl_search.mjs --file docs/demos/floor-003/world.js` 取得文字線索與檔案摘要，另核對建構與更新位置，依[交件單](guides/templates/HANDOFF.md)補依賴與測試 |
| 準備投稿 | 將輸出整理到[投稿說明](guides/SUBMISSION_GUIDE.md)，補實際分工與缺件。未測欄位保持未知 |

可組合條件，詳見 `node scripts/acl_search.mjs --help`。類型 `--type` 搜尋名稱、ID、別名和附註，不推定分類。`--behavior` 只表示有行為證據，不能推定敵意。`--format kit` 獨立列出試接包。`--license` 搜尋已記錄的條款，`--verified` 只取有跨層與權利核准的 L5。一般查無結果回傳空清單，參數錯誤或交件未選到唯一作品回傳 2。

引用時保留 asset_id 和 source_version。JSON 的 sources 相對於 docs，locations 相對於專案根目錄。核對來源與授權後，再依目標引擎驗證載入、動作、觸發、退出與重進。試接包依 [attach 範例](../../docs/creature-library/kit/README.md)在副本操作。資產 ID 不可直接當正式物種模型 ID。遇到問題時可回報 AI 工具、原始任務、版本、命中 ID、預期和實際結果，請先移除私人資訊。

## 開發後的規格檢查

在專案根目錄執行。把檔名換成本次交付的主檔、遠距版或程式造型。先依[動作規格](guides/ANIMATION_STANDARD.md)確認這次宣稱的能力，再填入實際片段名。未宣稱的動作不必補。

```sh
node scripts/acl_scan.mjs --check --review=docs/shared/models/monsters/monster_crab.glb --expect=idle,walk --crowd=main
node scripts/acl_scan.mjs --check --review=docs/demos/floor-003/world.js
node scripts/acl_scan.mjs --base=origin/main --check --review --json
node --test scripts/acl_review.test.mjs
```

- `--review` 列出已登記來源、異動 GLB 及程式候選的建議。指定檔案時只縮小提醒範圍，整庫錯誤仍顯示。程式候選按名稱推測，可能只是載入器或特效。未命中請用查詢工具的 `--file` 讀取指定來源，人工確認。
- `--expect` 比對單一 GLB 內嵌片段的原始大小寫。外部驅動、別名、遠距版共用主檔動畫，都可附對照說明。名稱檢查只找未命名與同名，未檢查骨架語意或動畫品質。
- `--crowd=main` 或 `--crowd=low` 選用[多隻同屏估工參考](guides/MODEL_STANDARD.md#估算第一版預算)，KB 以 1000 位元組計。單體 Boss 另測，預設不套預算。
- JSON 的 `findings` 含嚴重程度、代碼、修正建議與適用路徑。`error` 先修正來源再查，`warning` 回查候選、命名或對照，`manual` 列出需補的權利及實測證據。搭配 `--check` 時只有錯誤會使驗證失敗。規格檢查不得搭配 `--sync`，不改檔、不上傳、不核准。

## 先查全塔，再核對目標樓層

無法跑 Node 時，從[共用模型](../../docs/shared/models/manifest.json)的 models 搜尋 monsters，依 ID 對照[生物清冊](../../docs/creature-library/registry/registry.json)的 assets[].catalog_id。程式造型與試接包直接查清冊。先核對主檔及遠距版各自的 triangles、bytes、clips，再查 license、review、適用樓層與 capabilities 下的三項驗證欄位。即使跨層正式驗收為零，也要逐件閱讀條款。明示條款不代表已核准跨層移植。

```sh
node scripts/acl_search.mjs --mobile-candidate --rig --animated --sort triangles
node scripts/acl_search.mjs --min-triangles 5001 --max-triangles 20000 --max-size-kb 900 --has-lod --json
```

只依主檔正整數面數分級，S ≤ 5,000、A ≤ 20,000、B ≤ 50,000、C ≤ 100,000，其餘 D。S 和 A 列為手機候選。這是探索用分組，不改多隻同屏估工值或驗收規則。請在目標裝置另測貼圖、材質、解碼、骨架、同屏量與幀時間。程式造型與面數未知項目不納入面數篩選，排序時排最後。

大小以主檔實際位元組計，1 KB = 1000 bytes。上下限均含邊界。`--animated` 只取主檔內嵌片段，外部驅動另查 `--animation procedural`。`--has-lod` 查已記錄面數的遠距版，別把主檔動畫套到遠距版。網站「開發中」的「GLB 特性」和「主檔面數級別」沿用同一份清冊，不重填 manifest。
