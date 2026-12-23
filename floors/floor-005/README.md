---
floor: 5
name_zh: "第 5 層：卡爾路因與菌絲培養皿遺跡"
name_en: "Floor 5: Karluin & the Living Petri Ruins"
status: "draft"
floor_keeper: "@Dawnowo1101"
canon_anchor: true
diameter_km: 9.6
recommended_level: "13-18"
biome: "地下遺跡覆滿菌絲網路的潮濕大坑盆地：螢光菌毯外環、孢子霧迷宮、遺物挖掘場與一座乾燥的無菌圈主城"
ai_assisted: true
ai_role: "層主定下整體概念（活的培養皿、無菌圈、菌母 Boss、供水污染支線、登出石碑）；AI 協助擴寫地圖、NPC、任務、數值與音樂規格，經層主人工審校整合"
human_curator: "@Dawnowo1101"
signature_hook: "會生長的培養皿：菌毯隨時間擴散、堵路、改變怪物分布"
strata_act: 1
---

# 第 5 層：卡爾路因與菌絲培養皿遺跡（Floor 5）

> 踏出轉移門的第一口空氣是乾的：石灰粉與硫磺味把鼻腔洗得乾乾淨淨，腳下白石板微涼，四周近乎無聲——直到你走過熏蒸門，濕熱的土腥味與發酵麥糊的甜味像一條毯子蓋上來，腳下的地面開始發出輕輕的『噗』聲。

**層級狀態：🟡 建設中 — 規格 v1.0（自評，待維護者核驗；frontmatter `status` 保守維持 `draft`，升階 `review` 由維護者認定）。** 本包已完成規格檔集合（README／environment／boss／monsters／audio／map／design-spec／NPC／任務／道具）與 Demo 基準值回寫對齊：於 v0.2 接入全服共用 BGM 佔位曲與共用天空 preset，v0.3 起發展 3D 漫遊 Demo（[`docs/demos/floor-005/`](../../docs/demos/floor-005/index.html)），至 v0.7 已擴充為可完整遊玩一輪的閉環——無菌圈培養槽養成抑制劑 → 北熏蒸門 → 467 公尺連續長軸的大世界菌毯帶與遺跡挖掘場 → 深處隱藏傳送陣 → 獨立頁迷宮（7×16 格、主路 32 格、五階冷暖菌光地標、菌膜門、Boss 房與後方龕室領取活織圓盾、傳送光碑回城），出生點至 Boss 龕室總路程 `785.1 m`。
> ⚠️ **金標 🔵 門檻缺口誠實標記**：本層**尚未交付原創配樂音檔**（[`audio.md`](./audio.md) 目前為全服共用 BGM 佔位對照＋場景優先 ducking＋傳送過場音效規格），此項屬金標 🔵「規格完備」門檻之一未達，且仍待維護者進行人工零水文核驗，故 `status` 保守維持 `draft`、不自封 `review`。

## 核心概念

整層是一只**活的培養皿**。地下遺跡被菌絲網路覆蓋，菌毯依 **360 分鐘週期**（退縮 100／蔓延 140／盛放 80／噴孢 40）擴散、堵路、改變怪物分布。玩家要採集菌株、回城租培養槽養出**抑制劑**，才能把被菌毯吃掉的通道一條條打開。這一層的課題只有一句：**準備比等級重要。**

| 週期階段 | 時長 | 菌毯覆蓋 | 玩法含義 |
| :--- | :---: | :---: | :--- |
| 退縮期 | 100 分 | 8–20% | 開路、挖掘與採集的窗口；怪物最少 |
| 蔓延期 | 140 分 | 20–55% | 窄道逐漸變成菌毯走廊，移動 -25%；纏絲蛛出現 |
| 盛放期 | 80 分 | 55–80% | 通道堵死、怪多、外環最亮；適合撤退或守城 |
| 噴孢期 | 40 分 | 80→60% | 孢子霧能見度 5 m；沒面罩汙染飆升 |

## 原著錨點與原創區分（Canon vs Original）

| 項目 | 來源 | 說明 |
| :--- | :--- | :--- |
| 主城卡爾路因（Karluin） | ⭐ 原著錨點 | 沿用 INDEX 命名與「地下遺跡與遺物之都」定位 |
| 地下遺跡、遺物 | ⭐ 原著錨點 | 本層以遺跡為骨架；具體地圖與劇情為原創 |
| 菌絲／培養皿、無菌圈、藥劑師與挖掘者聚落、菌母 Boss、登出石碑 | ✨ 本層原創 | 不與原著重大設定衝突；原著對第 5 層守層 Boss 無此設定 |
| 舊要塞遺構（D3 層位） | ✨ 原創氛圍 + 呼應 `CROSS_FLOOR_THREADS.md` 長線四 | 僅留圖像與傳聞，不寫死陣營劇情 |

## 1. 空間結構與地圖拓撲（Map & Spatial Layout）

> 完整座標見 [`map.yaml`](./map.yaml)；以下為全層（直徑 9.6 km）敘事視角，原點為轉移門（敘事座標保留 v0.1 暫定基準不刪改；3D Demo 切片實作尺度並列於下表）。

- **無菌圈（Sterile Ring）**：卡爾路因的核心，直徑約 300 公尺的白灰石牆圈，牆高 6 公尺，南北各一座熏蒸門（過門約 40 秒，銅鈴與蒸氣把濕氣與孢子留在門外）。圈內濕度 28%、溫度 22°C，聲音被石灰與氈毯吸走，說話太大聲會有衛兵皺眉。轉移門立在乾燥石廣場中央；圈內有旅店（一晚 120 Col）、培養槽大廳、滴定廳。
  - **培養槽大廳（Culture Hall）**：30 座小槽與 6 座大槽出租（小槽 60 Col／日、大槽 150 Col／日）；槽只能在圈內開蓋，離圈開蓋該批報廢。管理員涅爾對無菌流程比對人更有耐心。
  - **滴定廳（藥劑師公會）**：藥劑師長維奧拉主持，賣抑制劑成品、面罩濾孔與消毒結晶。
  - **登出石碑（Logout Monolith）**：廣場西側一塊約 4.2 公尺高的灰石，正面凹進一枚大圓按鈕。挖掘者立的輕鬆地標兼**安全登出點**：按下按鈕先跳搞笑系統訊息與趣味稱號，隨後真的執行安全登出（存檔並登出本次遊玩、回到 LINK START 標題／結束節點，隨時可用、無懲罰）；12 公尺安全圈內同時可休息與回城。詳見下節與 [`quests/quest-f005-logout-monolith.md`](./quests/quest-f005-logout-monolith.md)。
- **外溼區（Outer Wet Quarter）**：無菌圈外牆至大坑邊的住宅與攤販帶。屋頂常年覆著薄薄的菌毯，居民習慣穿防水皮靴、在門口擺一盆石灰粉。
  - **鎬頭廳（挖掘者公會）**：開在圈外緣，門朝向大坑；挖掘者不想每天過熏蒸門。工頭哈根坐鎮。
- **螢光菌毯外環（Glow Mat Belt）**：環繞主城、半徑 0.6–2.2 公里的採集帶。夜間整面外環像冷藍燈海，是採集菌株最安全也最美的時段；盛放期則不建議靠近。**北隘口**是第一個堵塞點（B1）。
- **孢子霧迷宮（Spore Fog Maze）**：城東約 2.3 公里的石牆廢墟網。霧貼地流動，能見度隨週期 5–22 公尺；汙染度在這裡累積得最快，是面罩與消毒結晶的主要用途。**西廊**是第二個堵塞點（B2）。
- **遺物挖掘場（Relic Dig Field／卡爾路因大坑）**：城南約 1.5 公里、直徑 1.4 公里、深 180 公尺的階梯式大坑。**挖得越深，刷怪越兇**（D1–D4，見下）。最底層 D4 挖到整面鉚接鋼梁——本層的地基，也是上一層的天花板。
- **迷宮塔（Labyrinth Tower）**：城東偏北約 3.4 公里，門廳為第三個堵塞點（B3）。塔頂前就是 **Boss 房「呼吸廳」**。
- **隱藏區域**：D3 層位的舊要塞遺構，牆段被菌毯吞沒；壁畫風格能讓有精靈戰爭線經驗的玩家聯想到黑暗精靈建築，但本層不依賴任何陣營旗標。

```text
                        [迷宮塔・B3] ──> [呼吸廳 Boss 房]
                             ▲
[北隘口 B1] ──(外環)──> [無菌圈・卡爾路因] ──(城東)──> [孢子霧迷宮・西廊 B2] ──> [迷宮塔]
                             │
                     (熏蒸門・外溼區)
                             ▼
                    [卡爾路因大坑（D1→D4）]
```

### Demo 實作尺度對照（`docs/demos/floor-005/` v0.6 / v0.7）

> 全層敘事尺度為直徑 `9.6 km` 完整樓層；3D Demo 採可單人跑完一輪閉環的切片尺度，將大世界北向主軸壓縮並於挖掘場深處以傳送陣切入獨立迷宮座標系（`x ≥ 300`），兩套尺度並列對照、互不覆寫（機讀定義見 [`map.yaml`](./map.yaml) `demo_implementation`）。

| 空間節點 | 全層敘事尺度 | Demo 實作尺度基準值 |
| :--- | :--- | :--- |
| 無菌圈廣場與培養槽 | 直徑 `300 m`；培養槽大廳 `(88, 22)` | 廣場半徑 `32 m`；培養槽 `(13.4, -10.5)`，互動半徑 `2.5 m`（培養 `20 s` 演示值） |
| 大世界北向主軸 | 外環半徑 `0.6–2.2 km`、大坑城南 `1.5 km` | 連續長軸 `467 m`（北熏蒸門 → 菌毯帶 → 遺跡挖掘場；野生菌株大世界 `3` 處） |
| 隱藏傳送陣 | 挖掘場深處銜接迷宮之通路 | 互動半徑 `4.0 m`、冷卻 `1.0 s`；大世界 `(48.0, -417.0)`（回落 `(46.8, -414.2)`）↔ 迷宮 `(500.0, -53.2)`（落點 `(500.0, -56.5)`） |
| 孢子霧迷宮 | 城東 `2.3 km`、直徑 `1.8 km` | 獨立頁 `7 欄 × 16 列`（pitch `7.5 m`、牆厚 `1.5 m`、淨寬 `6.0 m`、牆高 `6.2 m`、origin `(477.5, -72.5)`、`row15 z=-185.0`）；主路 `32 格 / 240 m`、五階冷暖地標（青→藍→紫→緋→琥珀）、迷宮野生菌株 `5` 處 |
| Boss 房與後方龕室 | 迷宮塔 `3.4 km`、呼吸廳 Ø`64 m`（36 格） | 菌膜門 `doorZ = -195.0`；Boss 房 `34 × 30 m`（`x 483–517, z -197～-227`）；後方龕室 `12 × 8 m`（`x 494–506, z -227～-235`）領取活織圓盾並經傳送光碑回廣場 |
| 全程路程與光霧基準 | 兩套時鐘＋共用天空 preset | 出生→Boss 龕室總路程 `785.1 m`；v0.7 曝光 `1.28`、半球光 `1.0`、平行光 `0.40`；迷宮霧 `0.066`、菌毯帶霧 `0.033` |

## 2. 核心劇本與事件（Main Arc & Quests）

- **攻略主線（三步）**：
  1. [`quest-f005-main-01-sterile-rules.md`](./quests/quest-f005-main-01-sterile-rules.md)：學會無菌圈的規矩、租用培養槽，經北熏蒸門出圈至菌毯帶採集菌株並完成第一批培養。
  2. [`quest-f005-main-02-inhibitor-road.md`](./quests/quest-f005-main-02-inhibitor-road.md)：培養靜苔抑制劑，出北熏蒸門穿越菌毯帶（B1）與挖掘場尋得隱藏傳送陣，進入迷宮循冷暖五階地標推進至深處菌膜門（對照全層 B1→B2→B3 開路節點）。
  3. [`quest-f005-main-03-breathing-wall.md`](./quests/quest-f005-main-03-breathing-wall.md)：備料、穿越菌膜門進入 Boss 房以抑制劑削弱並討伐菌母，進入後方龕室於台座領取活織圓盾（活絲圓盾），再由傳送光碑返回廣場。
- **支線**：
  - [`quest-f005-side-water-dispute.md`](./quests/quest-f005-side-water-dispute.md)：供水污染——藥劑師主張燒菌毯，挖掘者反對；玩家選邊會**改變主城樣貌**（world_flags）。
  - [`quest-f005-side-beneath-the-monolith.md`](./quests/quest-f005-side-beneath-the-monolith.md)：挖到鋼梁，以及登出石碑的由來。
  - [`quest-f005-logout-monolith.md`](./quests/quest-f005-logout-monolith.md)：登出石碑彩蛋、稱號與安全登出點。
- 旗標總表：[`quests/world-flags.yaml`](./quests/world-flags.yaml)（命名依慣例 `flag_f005_*`）。

## 3. 關鍵人物與 NPC（Characters）

| NPC | 身分 | 檔案 |
| :--- | :--- | :--- |
| 維奧拉・菲爾（Viola Phial） | 藥劑師公會會長，主張焚毯 | [`npcs/npc-viola-phial.md`](./npcs/npc-viola-phial.md) |
| 哈根・石鎬（Hagen Pickstone） | 挖掘者工頭，反對焚毯、登出石碑發起人 | [`npcs/npc-hagen-pickstone.md`](./npcs/npc-hagen-pickstone.md) |
| 涅爾・培特（Nell Petrie） | 培養槽大廳管理員、無菌流程守門人 | [`npcs/npc-nell-petrie.md`](./npcs/npc-nell-petrie.md) |
| 歐拉夫（Olaf the Ledger-Keeper） | 退休挖掘者、登出石碑碑守 | [`npcs/npc-olaf-ledger-keeper.md`](./npcs/npc-olaf-ledger-keeper.md) |

四名 NPC 均含完整人格卡（`persona`）：說話風格、知識範圍、價值觀、依晨／晝／暮／夜作息、對話鉤子與邊界。

## 4. 怪物生態與守層 Boss（Ecosystem & Floor Boss）

- **野外生態鏈**：螢鬚鼠（採食菌毯的群居小怪）→ 菌盔甲蟲／纏絲蛛（依菌毯覆蓋率擴張的中階怪）→ 覆菌礦工人偶（挖掘場菁英）→ 石腸蟲（D3 以下的掘地菁英）。細節見 [`monsters.md`](./monsters.md)。
- **守層 Boss**：[`boss.md`](./boss.md)——**菌母・米塞莉亞**，一面會呼吸的菌牆；每次吐息，菌毯向玩家推進兩格，壓縮站位。攻略組要分工清菌、備好抑制劑與面罩。
- **LA 掉落**：**活絲圓盾**，浸泡培養液一晚耐久回滿（詳見 [`items/`](./items/)）。
- 無魔法：所有現象為菌類生物學與遊戲系統腳本；戰鬥只有冷兵器、劍技與道具。

## 5. 全感官環境與音樂（Sensory Environment & Audio）

- **環境物理與五感規格**：[`environment.yaml`](./environment.yaml)（含兩套時鐘、汙染度與挖掘深度連動）
- **全塔共用天空 preset（v0.2）**：[`docs/shared/sky/presets/floor-005.json`](../../docs/shared/sky/presets/floor-005.json)（已登記於 [`docs/shared/sky/presets/index.json`](../../docs/shared/sky/presets/index.json)，依 [`docs/shared/sky/README.md`](../../docs/shared/sky/README.md) 規格）。
  - **設計意圖**：第 5 層是地下遺跡，因此 `dome.areas` 以 150–4750 m 遮擋環（`blocked`，高度 360 m）蓋住大部分區域，讓主要光源維持螢光菌毯冷藍綠生物發光與無菌圈暖橘燈火；僅在**無菌圈轉移門天井**（`[0, 0]`，半徑 150 m）與**卡爾路因大坑開口**（`[0, 1500]`，半徑 700 m，對應 `map.yaml` `karluin_basin` `y = -1500`）開啟天幕投影（`projection`），讓現實時間同步（JST）、真實月相、星空與流星雨只在開口處透出。
  - **孢子霧對齊**：preset 覆寫冷藍綠霧色 `#1b3d42`（基準密度 `0.0055`＋`weather.fog 0.4` 有效 `0.0071`）作為潮濕地下遺跡基準；孢子霧迷宮依 `environment.yaml` 的 360 分鐘菌毯週期（22／14／9／5 m 能見度）在實機端動態加密，無菌圈內（濕度 28%）則局部降霧。
- **配樂與聲景規格**：[`audio.md`](./audio.md)（保留原創配樂與聲景規格為正式目標，不使用商業音樂；**原創配樂音檔尚未交付，屬金標 🔵 門檻之一未達**；現以相對路徑接入全服共用 [`BgmCrossfader`](../../docs/shared/audio/bgm-player.js) 與第 1 層四首壓縮 `.ogg` 作為 placeholder，含迷宮頁／Boss 房對照、場景優先 ducking 與傳送過場音效規格，不複製音檔進本層目錄）

## 6. 本層特殊系統（Systems）

- **菌毯與堵塞點**：B1／B2／B3 需分別投入 12／20／30 單位抑制劑才能開路，開通後分別維持 72／48／24 遊戲小時，之後可能再度被菌毯吃回去。
- **汙染度（0–100）**：在孢子霧與盛放／噴孢期累積；面罩減免 70%，消毒結晶 -30；達 100 昏厥被拖回主城（不致死）。
- **培養系統**：5 種菌株（螢盞菌、苦帽菌、鐵鏽絲、血紅網、靜苔）→ 燈、解毒藥、礦脈探測液、毒劑、抑制劑。不相容菌株同槽會雜菌報廢。
- **挖掘深度**：D1–D4 刷怪倍率 1.0／1.4／1.9／2.6，菁英率 5／12／22／35%，挖掘噪音引怪半徑 12–38 公尺。D4 為選配高難度。
- **登出石碑**：搞笑彩蛋 + 正常可用的安全登出點（像旅館一樣隨時可用、無懲罰、不卡死玩家）。按下按鈕先跳一則系統公告式的搞笑訊息與趣味稱號（純稱號，無數值），隨後真的執行安全登出（存檔並登出本次遊玩、回到 LINK START 標題／結束節點）；12 公尺安全圈內同時保留無怪、不可 PK 的休息與回城功能。（註：維護者已於 PR #332 明確認可此雙層定位：實機安全存檔退回 LINK START 介面＋世界觀內幽默自嘲石碑。）

## 7. 跨層連結（Cross-Floor Hooks）

- 精靈戰爭長線（F003→F009）：D3 舊要塞遺構是**純氛圍**呼應，不寫死陣營；若 F004／F006 層主需要，可補接。
- 雲帆商隊：卡爾路因的培養液、抑制劑與消毒結晶很適合成為跨層貨物（建議由商隊層主認領）。
- 數值：Act I 曲線，玩家 Lv13–18，Boss 4 條血、36 人。

## 8. 3D 瀏覽器 Demo（v0.7）與後續計畫

- **主頁（大世界）**：[`docs/demos/floor-005/index.html`](../../docs/demos/floor-005/index.html)（實作見 [`world.js`](../../docs/demos/floor-005/world.js)，與迷宮頁共用 [`floor005-common.js`](../../docs/demos/floor-005/floor005-common.js)、[`floor005-state.js`](../../docs/demos/floor-005/floor005-state.js) 與傳送過場 [`teleport-fx.js`](../../docs/demos/floor-005/teleport-fx.js)）。
  - 路線：**無菌圈轉移門廣場**（乾燥石灰白石板、培養槽互動：選菌株培養出抑制劑等成品）→ **北熏蒸門**（可穿越消毒廊道、蒸氣與場景音訊優先 ducking）→ **螢光菌毯帶與遺跡區**（連續長軸 467 公尺，含第二挖掘區與遺跡群落，步行至迷宮入口約 492 公尺）→ **遺跡挖掘場最深處的隱藏傳送陣**（無路標，靠近才充能亮起）。
  - 以相對路徑接入全塔共用天空 `floor-005.json`（`../../shared/sky/`）與共用 BGM `BgmCrossfader`（`../../shared/audio/bgm-player.js`＋`../floor-001/audio/*.ogg`，使用者點擊後才啟動，依區域於 `town`／`plains`／`combat`／`boss` 間切換），不複製共用引擎或大檔。
- **迷宮獨立頁**：[`docs/demos/floor-005/labyrinth.html`](../../docs/demos/floor-005/labyrinth.html)（實作見 [`labyrinth.js`](../../docs/demos/floor-005/labyrinth.js)）。由大世界傳送陣以藍光過場動畫跳頁進入；迷宮本體 7×16 格、主路 32 格（240 公尺），岔路與死路各 11 處，靠菌光**冷暖地標**（青→藍→紫→緋→琥珀）與石碑提示詩辨路，死路設野生菌株採集點與遺物。深處為**菌母・米塞莉亞 Boss 房**（菌膜封門、呼吸菌牆以抑制劑削弱、暖琥珀色肺囊與冷青綠背景對比），擊破後開啟後方龕室領取活織圓盾，並有傳送光碑返回廣場。背包與 Boss 狀態以同源 `localStorage` 跨頁保留。
  - 正式路徑：本 Demo 合併後隨全站發布於 `demos/floor-005/`（主頁）與 `demos/floor-005/labyrinth.html`（迷宮頁）；兩頁需在同一 origin 下開啟，跨頁進度才會銜接。

後續擴充 3D 內容將繼續遵守品質紅線並以相對路徑共用倉庫既有資源：

- 共用資產與模型總覽：[`assets/README.md`](https://github.com/waterdolphinkiller/sao-100-floors/blob/main/assets/README.md)（模型 CC BY-SA 4.0；主城建築、市集推車、鐵匠攤與噴泉等可複用）。
- 在 `docs/demos/floor-005/` 中以 `../floor-001/...` 引用 `glb-rig-loader.js`、`aincrad-lighting.js` 與 PBR 貼圖；共用模型庫路徑 `../../shared/models/<分類>/<檔名>.glb`；共用 BGM 以 `../../shared/audio/bgm-player.js`＋`../floor-001/audio/*.ogg` 相對引用（詳見 [`audio.md`](./audio.md) 第 6 節）；共用天空以 `../../shared/sky/sky-core.js`、`../../shared/sky/sky-render.js` 載入 `../../shared/sky/presets/floor-005.json`。
- 本層需**新做**的內容（皆原創，單檔 ≤ 500 KB）：菌毯發光材質（可用程序化 shader）、無菌圈石灰牆貼圖、登出石碑模型、Boss 菌牆與肺囊動畫。
- 絕不複製共用引擎／模型／貼圖進 `floors/floor-005/`；不上傳官方素材。

## 9. AI 協作聲明（AI Disclosure）

本層依 [`AI_COLLABORATION.md`](../../AI_COLLABORATION.md) 透明標註：概念與取捨由層主 @Dawnowo1101 決定，AI 協助擴寫與一致性核對；所有檔案標註 `ai_assisted: true`。數值為 v0.1 暫定，等待人工逐字審校與實機驗證。

## 10. 未決事項（Open Questions）

- 登出石碑尺度已獲維護者於 PR #332 明確認可（實機安全登出＋世界觀內幽默石碑雙層區分），維持真的能安全登出、不卡死玩家。
- 數值（HP、傷害、價格）為暫定，需要實測；`monsters.md` 怪物 HP 目前為估值。
- **本層原創配樂首曲已交付**：主城主題曲〈無菌圈的靜音〉原創音檔 [`audio/floor-005-theme.ogg`](./audio/floor-005-theme.ogg)（80 秒無縫循環、程式合成、無取樣）已補齊，列為 Demo `town` 軌正式替換候選；Demo 現行仍以相對路徑接入全服共用四曲 placeholder，切換時機待維護者核可；野外／Boss 原創曲仍為後續目標，維護者人工零水文核驗待進行。

## 11. 版本紀錄（Changelog）

- **規格 v1.0 補件・原創配樂首曲**：主城主題曲〈無菌圈的靜音〉原創音檔 [`audio/floor-005-theme.ogg`](./audio/floor-005-theme.ogg) 交付（80 秒無縫循環、72 BPM、D 多利安、五聲音階主旋律、程式合成無取樣）；`audio.md` 第 1 節補音檔規格與使用場景（`town` 軌正式替換候選），未交付標記同步更新；金標 🔵 其餘門檻（維護者人工核驗等）仍待維護者認定，`status` 維持 `draft`。
- **規格 v1.0（自評，待維護者核驗）**：全檔回寫對齊 Demo v0.6／v0.7 實作基準值——`map.yaml`／`design-spec.yaml`／`environment.yaml`／`boss.md`／`monsters.md`／`README.md` 均分欄並列全層規格值與 Demo 切片實作值（不刪改原著錨點與正式平衡數值）；主線 01–03 與 `world-flags.yaml` 更新為新閉環路線並補齊傳送陣發現／進入迷宮／領取圓盾旗標；`items/` 三檔補培養／Boss 削弱、龕室領盾與迷宮霧密度對照；`audio.md` 補迷宮頁／Boss 房共用 BGM 對照、場景優先 ducking 與傳送過場音效規格；誠實標記本層原創配樂未交付（金標 🔵 門檻之一未達），frontmatter `status` 保守維持 `draft` 申請維護者核驗。
- **v0.7**：依實機試玩回饋修復——整體亮度調升（曝光 1.0→1.28、半球光與點光源上調、霧略降）與蘑菇建模重做（共用 `buildMushroomKit()`：Lathe 菌柄／傘蓋／菌褶／菌環）；v0.7.1 修行動版底部按鍵列與共用觀測塔列重疊、中段石板路地磚 z-fighting。
- **v0.6**：尺度擴張——大世界連續長軸 207→467 公尺（第二挖掘區、遺跡群落、生態三帶），迷宮入口改隱藏傳送陣（符文圓陣＋光柱），迷宮拆獨立頁 [`labyrinth.html`](../../docs/demos/floor-005/labyrinth.html)（主路 18→32 格、五階冷暖地標），背包／Boss 狀態以 `localStorage` 跨頁保留，跨頁傳送共用藍光過場動畫；出生至 Boss 龕室總路程約 785 公尺。
- **v0.5**：大世界擴建（菌毯帶 116×133 公尺、遺跡挖掘場），隱藏入口通往獨立迷宮空間（7×10、唯一主路、冷暖地標與石碑、死路採集／遺物），菌膜封門與 Boss 房競技場／後方龕室，Boss 菌母改暖琥珀辨識度（削弱逐段熄滅）。
- **v0.4**：培養槽互動（3 種菌株培養→抑制劑等成品入背包）與菌母・米塞莉亞 Boss 遭遇閉環（呼吸菌牆、安全區壓縮、以抑制劑削弱、LA 掉落活織圓盾）；後續打磨肺囊立體建模與呼吸光暈。
- **v0.3**：新增小範圍 3D 瀏覽器漫遊原型（[`docs/demos/floor-005/index.html`](../../docs/demos/floor-005/index.html)、[`world.js`](../../docs/demos/floor-005/world.js)），聚焦「無菌圈乾燥廣場 → 北熏蒸門蒸氣切換 → 螢光菌毯外環孢子霧」感官對比，以相對路徑接入全塔共用天空 `floor-005.json` 與共用 BGM `BgmCrossfader`（廣場 `town`／外環 `plains`）；階位維持 `🟡 建設中`（`status: draft`）。
- **v0.2**：接入全服共用 BGM 佔位四曲（[`audio.md`](./audio.md) 第 6 節，透過 [`docs/shared/audio/bgm-player.js`](../../docs/shared/audio/bgm-player.js) 以相對路徑引用，完整保留原創配樂目標規格）與全塔共用天空 preset（[`docs/shared/sky/presets/floor-005.json`](../../docs/shared/sky/presets/floor-005.json) 並登記於 [`docs/shared/sky/presets/index.json`](../../docs/shared/sky/presets/index.json)，地下遺跡天幕遮擋＋無菌圈天井／大坑開口＋冷藍綠孢子霧覆寫）；階位維持 `🟡 建設中`（`status: draft`）。
- **v0.1**：建立第 5 層完整文字規格包（README／environment／map／design-spec／boss／monsters／audio／NPC／任務／道具）。
