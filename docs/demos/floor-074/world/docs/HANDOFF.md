---
ai_assisted: true
ai_role: "Claude 依 ACL 交件單範本整理草稿，數據取自檔案與自動測試"
human_reviewed: false
---

# 怪物模型交件單（草稿）

格式依 `systems/creatures/guides/templates/HANDOFF.md`。**尚未登記到共用目錄，也沒有代填任何核准。** 標「待層主」或「待確認」的項目需要真人處理。

查重：以「蜥蜴」「骷髏」「惡魔僕從」查詢 ACL。只命中 `monster_labyrinth_skeleton_swordsman`，它是僕從的改作來源。兩個新檔沒有路徑或摘要相符的登記。

## 一、蜥蜴人領主

- 名稱與需求　蜥蜴人領主（Lizardman Lord），第 74 層迷宮怪物。直立蜥蜴戰士，持彎刀與圓盾，會學習對手重複的招式
- 來源　`tools/foes.mjs` 的 `lizardman()` 以程式產生，沒有外來模型或貼圖。形象依 `floors/floor-074/README.md` 的文字設計。作者署名：待層主
- 權利　擬依倉庫內容授權 CC BY-SA 4.0 釋出，待層主確認。物種名稱與概念出自原作，屬同人使用
- 識別　模型 ID、物種 ID：未申請。沒有既有版本
- 交付　`models/lizardman.glb`，137,736 位元組。沒有遠距版。sha256 `159f50594146eeec41c2622816c31c97c5c24310cf96dc70a78b6e2aa42a9171`。解碼需 `EXT_meshopt_compression`、`KHR_mesh_quantization`
- 空間　單位公尺。模型約高 2.02、寬 1.33、長 2.32（含尾巴與武器）。+Y 向上，朝 +Z。支點在兩腳之間的地面。碰撞為半徑 0.48 的圓柱
- 表現　13,170 面、1 個材質、22 個關節，沒有貼圖（頂點色與材質類別屬性）

## 二、惡魔僕從

- 名稱與需求　惡魔僕從（Demonic Servant），第 74 層迷宮怪物。高大骷髏，持直劍與圓盾，抗劍擊、怕打擊
- 來源　**改作**。基底為 `docs/shared/models/monsters/monster_labyrinth_skeleton_swordsman.glb`，由 `tools/foes.mjs` 的 `servant()` 將 143,506 面減面、綁上骨架，劍與盾另行產生。改作者署名：待層主
- 權利　基底標示 CC BY-SA 4.0（`docs/shared/models/README.md`），但 ACL 記錄為**作者待查、未核准跨層再利用**。需先確認基底的署名與可用範圍，改作版沿用同一授權
- 識別　模型 ID、物種 ID：未申請。關聯作品 `monster_labyrinth_skeleton_swordsman`，來源版本 sha256 `0e4789fa30c3c65342317a9caa34dfd216ba6287a956265063870000efccb477`
- 交付　`models/servant.glb`，380,840 位元組。沒有遠距版。sha256 `2afb43e2b878025afd368a51fdf6a1916fbd98d7df525d62e19080da6238e64e`。解碼需 `EXT_meshopt_compression`、`EXT_texture_webp`、`KHR_mesh_quantization`
- 空間　單位公尺。身體高 2.18、寬 1.27。+Y 向上，朝 +Z。支點在兩腳之間的地面。碰撞為半徑 0.46 的圓柱
- 表現　15,050 面、2 個材質、18 個關節。顏色貼圖 1024（執行時縮為 512）、法線貼圖 512

## 共同項目

- 引擎與環境　Three.js r170、WebGL 2，Chrome 無頭模式，CPU 模擬繪圖
- 同框　諸徑之廳三隻同場，整個畫面最高 29 次 Draw Calls、574,443 面（1280×720，精細）。**幀時間沒有在顯示卡上量測**
- 截圖　[蜥蜴人領主](captures/play-lizardman.webp)、[惡魔僕從](captures/play-servant.webp)。沒有短片
- AI 協作　模型程式、動作、行為、測試與本文件由 Claude 產生。審閱者：待層主。`human_reviewed: false`

| 能力 | 檔案、函式或片段 | 觸發與結束 | 測試結果或缺件 |
| --- | --- | --- | --- |
| 骨架 | `tools/foes.mjs`，兩者骨名相同，僕從沒有 `tail1` 至 `tail4` | 初始為綁定姿勢 | 已載入並逐一截圖。沒有檢查極限姿勢的穿模 |
| 動作 | `src/foes.mjs` 的 `POSES`、`shape()`。GLB **沒有內嵌動作**，姿勢由程式驅動 | 預告 0.8 至 1.25 秒，出招 0.22 至 0.34 秒，之後收招。受創或露出弱點時中斷 | 自動測試與截圖看過。沒有真人評估流暢度 |
| 行為 | `src/foes.mjs` 的 `think()`。依賴本層 `physics.mjs` | 視野內察覺，超出活動範圍、玩家倒下或進入安全區時返回。倒下 38 秒後且玩家離開 18 公尺外才重生 | 察覺、學習、弱點、擊倒、讓玩家倒下已自動測試。不會繞過障礙 |

| 來源層 | 宣告適用 | 試接紀錄 | 實際採用與證據 |
| --- | --- | --- | --- |
| 第 74 層 | 只宣告本層 | `docs/demos/floor-074/world/` v0.2.0 | 蜥蜴人 3 隻、僕從 4 隻，`src/encounters.mjs` |
| 其他樓層 | 未宣告 | 無 | 未確認 |

數值：蜥蜴人領主的等級、經驗與 Col 來自本層 README。兩者的 HP、攻擊力、招式時間，以及僕從的等級與獎勵都是本專案自訂。

## 校驗

```sh
node scripts/acl_search.mjs --file docs/demos/floor-074/world/models/lizardman.glb --handoff
node scripts/acl_scan.mjs --check --review=docs/demos/floor-074/world/models/lizardman.glb
python3 docs/demos/floor-074/world/tools/play_check.py
```

- `acl_scan`：兩檔各有「未登記」提醒，沒有檔案規格錯誤。servant 改用對應路徑執行。
- `play_check.py`：49 / 49。測試會在地點之間直接移動角色，並在任務戰鬥中補滿 HP，**不能證明戰鬥平衡**。
- `build_acl_registry.mjs --check` 在 `main` 的 `b44111b5`、沒有本次檔案時也會失敗，屬既有狀況，未處理。

- [ ] 已核對原始來源、授權、作者與受影響的舊版本（待層主：僕從基底的作者與再利用範圍）
- [ ] 已附校驗命令、結果、未測項目與重現方式（草稿已列出，待層主核對）
- [ ] 已列出可證明的等級、尚缺能力、負責者與下一步（ACL 等級待查，僅能證明 L1 造型）

下一步：層主確認署名與基底授權後，再決定是否申請 ID，並由維護者登記到共用目錄。
