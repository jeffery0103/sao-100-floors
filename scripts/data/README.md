# 角色頭部底模

`floor_024_anime_head.glb` 是從 VRoid 基本女性模型取出的臉、耳朵、眼白三塊網格，加上閉眼形變。沒有貼圖、頭髮、身體和衣服。

- 來源：<https://opengameart.org/content/vroid-studio-cc0-models>，作者 VRoid Project，檔案 `Base_Female.vrm`（SHA-256 `1995f174f6c8f2211f3c56c9e5fe4f9daf27ee5e648f129479582a259238149b`）。
- 授權：頁面標示 CC0。[VRoid 官方說明頁](https://vroid.pixiv.help/hc/en-us/articles/4402614652569)層主已確認授權。
- 重做：`python scripts/build_floor_024_anime_head.py Base_Female.vrm scripts/data/floor_024_anime_head.glb`，換成 `Base_Male.vrm` 也用同一支程式。
- 使用：`floor_024_sculpt.py` 的 `ready_head` 讀檔，`Warp` 依對照點移動臉型，`Sculpt.skin` 畫上五官。範例是 `floor_024_yue_head.py`。

`floor_024_anime_head_male.glb` 用同一支程式從同一來源的 `Base_Male.vrm`（SHA-256 `ab9af434a229283c192546486f9e6eb9cd855bf7d8d45b5037ac211938cb903c`）取出，同樣標示 CC0，同樣只留臉、耳朵、眼白與閉眼形變。使用範例是 `floor_024_yue_head.py`。

## 路人基礎資料

`floor_024_folk_male.npz`、`floor_024_folk_female.npz` 取自 VRoid Project 的 `Base_Male.vrm`、`Base_Female.vrm`。

- 授權：CC0。檔案內的授權欄位寫明任何人可用、可修改、可再發布、可商用、不需標示作者。
- 來源：https://opengameart.org/content/vroid-studio-cc0-models
- 保留：頭、耳、身體、手的皮膚網格、眼白、骨架位置、權重、閉眼與微笑形狀。
- 去掉：所有貼圖、頭髮、衣服、鞋子、腳、口腔。
- 產生方式：`python -I scripts/extract_floor_024_folk_base.py Base_Male.vrm scripts/data/floor_024_folk_male.npz`
- 使用者：`scripts/build_floor_024_folk.py`。其他 VRoid 範例（AvatarSample A 到 C 等）條款不同，不可加入。

## 動漫風格 NPC 貼圖

`anime_npcs/` 的六張手繪風格圖（頭髮、虹膜、圍裙、亞麻布、皮革、褲料）由 Codex 的圖像生成功能製作，沒有取自其他作品。

- 使用者：`scripts/build_anime_npcs.py`。
- 這支程式的 `smith` 是上一版鐵匠，已由 Marla 取代，輸出檔不再收錄；衣服和工具的函式仍供 `scripts/build_anime_cast.py` 使用。
- 顯示：配合 `docs/shared/anime/anime-material.js` 與 `docs/shared/outline/outline.js`。

## 動漫風格 NPC：Marla 與 Corin

兩人都是原創角色。`scripts/build_anime_cast.py` 重做模型，`scripts/anime_head.py` 處理頭部：從 VRoid 範例取臉和頭髮，再重新染色、改髮型、重畫虹膜。

- 來源：https://opengameart.org/content/vroid-studio-cc0-models ，範例檔不收錄在專案內。

| 檔案 | 用途 | 檔案內授權欄位 | SHA-256 |
| --- | --- | --- | --- |
| `Base_Female.vrm` | Marla 的臉 | CC0 | `1995f174f6c8f2211f3c56c9e5fe4f9daf27ee5e648f129479582a259238149b` |
| `AvatarSample_F.vrm` | Marla 的頭髮 | Other | `d8eff1ed09b41afb94e30da27997560fb901dde925c813f835ab1986708521bb` |
| `Base_Male.vrm` | Corin 的臉 | CC0 | `ab9af434a229283c192546486f9e6eb9cd855bf7d8d45b5037ac211938cb903c` |
| `HairSample_Male.vrm` | Corin 的頭髮 | CC0 | `4af2194f90ba846f3b13c00b50b14262419062d2171d17de922bcce2f89979c7` |

- 例外：`AvatarSample_F` 不是 CC0。檔案內條款允許任何人使用、修改、再發布和商用，不需標示作者。來源頁把它標為 CC0，但未能從 VRoid 官方頁面核實。上面「其他 VRoid 範例不可加入」的規則仍然有效，這裡只用它的頭髮。
- 重做：把四個範例檔放在同一資料夾，用環境變數 `VROID_SAMPLES` 指向它，再執行 `blender -b --factory-startup --python-exit-code 1 -P scripts/build_anime_cast.py -- marla corin`。
- 輸出：`docs/shared/models/npcs/npc_blacksmith_marla.glb`、`npc_swordsman_corin.glb`。
