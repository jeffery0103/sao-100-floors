# 素材與授權

## 本專案自製

| 素材 | 製作方式 | 授權 |
|---|---|---|
| `models/*.glb`（`servant.glb` 除外） | `tools/*.mjs` 以程式產生的幾何，無外來模型。`lizardman.glb` 由 `tools/foes.mjs` 產生 | CC BY-SA 4.0（倉庫內容授權） |
| `models/servant.glb` | **改作**：倉庫共用模型 `monster_labyrinth_skeleton_swordsman.glb` 減面、綁骨，劍與盾為本專案自製 | 來源標示 CC BY-SA 4.0。ACL 註記原作者待查、跨層再利用未核准，見 [HANDOFF.md](HANDOFF.md) |
| `textures/*.webp` | `tools/textures.py` 程序繪製，無照片來源。`impostors.webp` 由本專案樹木模型烘焙 | CC BY-SA 4.0 |
| `data/*`、`docs/captures/*` | 由 `tools/` 產生 | CC BY-SA 4.0 |
| `src/`、`tools/`、`tests/`、`index.html`、`style.css` | 本專案程式 | MIT（倉庫程式授權） |

## 以相對路徑引用的倉庫既有素材（沒有複製到本目錄）

紋理均來自 [Poly Haven](https://polyhaven.com/license)，CC0 1.0。依據為下列倉庫內的授權紀錄。

| 用於 | Poly Haven 名稱 | 倉庫紀錄 |
|---|---|---|
| 石牆 | castle_brick_01 | `floor-001/textures/pbr/CREDITS_CC0.json` |
| 灰泥 | beige_wall_001 | 同上 |
| 木材 | dark_wood | 同上 |
| 屋瓦 | clay_roof_tiles | 同上 |
| 石板路 | cobblestone_floor_02 | 同上 |
| 岩石 | rock_08、rock_surface 混合 | `floor-046/models/CREDITS.json` |
| 泥土 | brown_mud_02 | 同上 |

### 角色、居民與聲音（同樣只引用，沒有複製）

| 素材 | 路徑 | 授權 |
|---|---|---|
| 桐人、亞絲娜、有紀與劍 | `floor-024/hero_*.glb`、`arms*.glb` | 倉庫授權，登錄於 `docs/shared/models/manifest.json` |
| 居民、衛兵、路人 | `floor-024/folk_*.glb`、`npc_daiheng.glb`、`crowd_*.glb` | 同上 |
| 戰鬥音效、介面音效 | `floor-024/sfx/` | 以 SoundForge SFX Engine（MIT）合成，見 `floors/floor-024/README.md` |
| 配樂 | `floor-001/audio/`、`floor-085/audio/` 共八首 | CC BY-SA 4.0（倉庫內容授權），見 `assets/README.md` 與 `floor-085/audio/README.md` |

桐人、亞絲娜、有紀是原作角色，模型屬於本倉庫既有的同人素材。其角色權利屬原權利人，本次沒有另外查證授權範圍。

| 程式 | 路徑 | 授權 |
|---|---|---|
| Three.js r170 | `floor-041/three.module.min.js` | MIT |
| GLTFLoader、meshopt decoder | `floor-010/vendor/` | MIT |
| 共用模組（清單見 [INTEGRATION.md](INTEGRATION.md)） | `docs/shared/`、`floor-001/aincrad-lighting.js` | 倉庫授權 |
| 角色動作、招式、戰鬥音效播放 | `floor-024/*.js` | 倉庫授權 |

## 沒有使用的素材

- 沒有使用動畫截圖、遊戲擷取模型、官方美術或音樂。
- 層主提供的四張參考圖只用來理解氣氛，授權狀態不明，沒有收錄、描摹或轉成貼圖。
- 參考照片清單見 [REFERENCES.md](REFERENCES.md)，只供觀看，沒有任何像素進入成品。
