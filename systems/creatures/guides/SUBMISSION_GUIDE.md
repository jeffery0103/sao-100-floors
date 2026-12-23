---
ai_assisted: true
ai_role: "Codex 整理 ACL 製作規格草案與交件方法"
human_reviewed: false
---

# 投稿與驗證

[回到製作指南](CREATURE_CREATION_GUIDE.md) · 草案

## 先確定交付種類

| 內容 | 編輯位置 | 交付方式 |
| --- | --- | --- |
| 共用外觀 | [展示清冊](../../../docs/shared/models/manifest.json)的 monsters 分類 | 附模型、預覽、來源。若要讓物種引用，再依[資產流程](../../../assets/README.md)與[物種規格](../README.md#模型引用)登記 YAML |
| 樓層 GLB 或程式 | [inventory.mjs](../../../docs/creature-library/inventory.mjs) 或 [procedural.mjs](../../../docs/creature-library/procedural.mjs) | 保留原路徑，連造型和更新函式，見[遷移指南](MIGRATION_GUIDE.md) |
| 正式物種 | `systems/creatures/records/<creature_version>/<creature_id>.json` | 沿用格式 0.1，填寫實際 `credit`。舊版保留 |
| 尚缺欄位 | [交件單](templates/HANDOFF.md) | 列出未確認的能力與權利，暫不加入正式物種目錄 |

## 教學試填

在儲存庫根目錄、Python 3.11 虛擬環境中執行。以下檔案僅示範校驗，尺寸、HP、棲地和行為均為測試值。請在物種目錄外試填。

```sh
python -m pip install -r systems/creatures/requirements.txt
trial="$(mktemp -d)"
cp systems/creatures/guides/templates/acl_training_probe.json.template "$trial/acl_training_probe.json"
python scripts/validate_creatures.py "$trial/acl_training_probe.json"
```

正式交件時換成真實資料，檔名與 `creature_id` 一致。ID 以小寫英文字母開頭，僅含小寫英文字母、數字與底線，最長 64 字元。使用三段數字的 `creature_version`。範本刻意省略正式紀錄必填的 `credit`，需補作者、來源與授權，見[來源說明](../README.md#選填描述與來源)。AI 協作保留 `ai_assisted` 與工作內容。只有本人審校完成才能聲明 `human_reviewed: true` 並填真實審校者。

若系統 Python 缺少 `jsonschema`，也可用 uv 在隔離環境執行下列驗證。其他 Python 指令可沿用同一前綴。Node 清冊檢查不需要 Python 套件。

```sh
uv run --python 3.11 --with-requirements systems/creatures/requirements.txt python scripts/validate_creatures.py
```

交件前先做[本機規格檢查](../SCAN.md)。修正本次造成的錯誤，將適用的提醒、外部動作對照、授權和實測缺件寫入交件單。

## 依變更範圍驗證

物種與樓層檢查沿用主倉指令，涉及 Demo 再執行 `python scripts/validate_demos.py`。

```sh
python scripts/validate_creatures.py
python scripts/test_validate_creatures.py -v
python scripts/validate_floors.py
```

模型或來源變更時用 Node 22 以上版本在獨立工作副本同步網站，再檢視差異。新增主檔先按[登記說明](../registry/README.md)補上來源。以下為本機檢查，尚未加入主倉 CI。

```sh
node docs/creature-library/sync.mjs
node --test docs/creature-library/check.test.mjs
node scripts/build_acl_registry.mjs
node scripts/build_acl_registry.mjs --check
node --test scripts/acl_registry.test.mjs
```

提交前逐項檢查生成差異，附[交件單](templates/HANDOFF.md)與[專案 PR 範本](../../../.github/pull_request_template.md)。記錄執行版本、結果、未測項目、素材權利及授權人。依專案流程請維護者審查，未經人工審閱不要勾選聲明。

## 三種隔離演練

在含登記工具的工作樹根目錄執行下列命令。使用 Node 22 以上版本，無須瀏覽器或安裝第三方套件。每個案例在不同暫存目錄複製必要檔案，使用真正的同步、產生與檢查命令。結束時只清除該次測試副本。請勿將不受信任的分支程式放進工作樹執行。

```sh
node scripts/build_acl_registry.mjs --check
node --test scripts/acl_submission.test.mjs
```

| 案例 | 操作及證據 | 通過條件 |
| --- | --- | --- |
| GLB 新增 | 暫時從清單移除蘆影狼，再送回主檔和遠距版 | 舊索引被擋，重建後 `monster_reedshade_wolf` 只出現一次，8／0 段動作、L2 |
| 程式新增 | 移除灰燼獵犬整組登記，故意填錯更新位置，再恢復 [ashHound](../../../docs/demos/floor-068/hound.js#L6) 和 [houndStep](../../../docs/demos/floor-068/encounter.js#L106) | 錯誤定位失敗，修正後 `proc_068_hound` 連回兩處證據、L3 |
| 既有版本更新 | 只修改拾閘族 GLB 的產生工具文字，保留二進位網格 | 舊索引被擋。重建後 `monster_goblin` 維持原 ID，摘要改變、能力與採用紀錄不變，其他作品無異動 |

首兩案沿用原有來源紀錄，演練從清單缺件到補回的流程。全新路徑另依[登記說明](../registry/README.md)提交來源證據。三案僅驗證資料流程，沒有測試載入器、視覺品質、遊戲行為或授權。

[#495 的 db5a7420](https://github.com/waterdolphinkiller/sao-100-floors/pull/495/commits/db5a74204086a0c1c59276bda0c2e9f67051dbc7) 現已併入主倉。`ACL_TEST_PR495=1` 僅供在修訂前基準提交上重現實際換檔（主倉上執行會因新舊摘要相同而失敗）；目前請直接執行上方離線案例。

```sh
ACL_TEST_PR495=1 node --test scripts/acl_submission.test.mjs
```

在 76 筆基準以 Node 24.21.0 實測時，兩種模式各通過三案；實際換檔時拾閘族來源摘要前十二碼由 `b8002d6e5df6` 變為 `4811d99b9028`，其餘 75 筆不變。測試檔見[隔離演練](../../../scripts/acl_submission.test.mjs)。
