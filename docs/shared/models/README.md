# 🧊 SAO 100 Floors — 全服共用 3D PBR 模型與色彩圖鑑（48 款）

查找野怪前先看 [ACL 生物清冊](../../creature-library/registry/registry.json)。按 [面數與手機候選說明](../../../systems/creatures/SCAN.md)比較主檔和遠距版。逐件查閱條款、適用樓層與驗收證據。

> 本目錄收錄 **48 款全服跨樓層共用 3D 模型（`.glb`）與對應高清預覽圖（`.webp`）**。
> 除第 24 層四隻怪物與動漫風角色、武器組（`art_style: anime-stylized`）外，模型皆已保留**完整全彩 PBR 貼圖（`BaseColor / Albedo` + `Normal` + `MetallicRoughness`）**，無任何白模或掉色情形，並透過 `gltf-transform`（1K WebP PBR + 幾何簡化 + `EXT_meshopt_compression`）在幾乎不影響畫質的前提下完成輕量化壓縮（總計 **88.96 MB**，單檔皆嚴格 ≤ 3 MB）。
>
> - **授權**：`CC BY-SA 4.0`（本專案非營利原創同人 3D 資產）
> - **機器可讀索引**：[`manifest.json`](./manifest.json) · [`assets/models/manifest.yaml`](../../../assets/models/manifest.yaml)
> - **全服素材總覽**：[`assets/README.md`](../../../assets/README.md)

---

## ⚡ 在任意樓層 Demo（`docs/demos/floor-XXX/`）3 行載入

所有模型都已啟用 `EXT_meshopt_compression` 與內嵌 sRGB 全彩 PBR 貼圖，請使用全服共用的 `getSmartGltfLoader()` 載入：

```js
import * as THREE from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';

const loader = getSmartGltfLoader();
loader.load('../../shared/models/landmarks/landmark_teleport_gate_arch.glb', (gltf) => {
  const model = gltf.scene;
  model.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = true;
      n.receiveShadow = true;
      if (n.material?.map) n.material.map.colorSpace = THREE.SRGBColorSpace;
    }
  });
  scene.add(model);
});
```

---

## 可操作玩家角色（4 款）與第 24 層配套武器

第 24 層預設載入角色，動作由樓層程式控制。其他樓層可用 GLTFLoader 載入下表檔案，路徑以 `../../shared/models/` 開頭。若載入啟用 `EXT_meshopt_compression` 與 `EXT_texture_webp` 的模型（如 `hero_kirito_floor001.glb`），請改用 `getSmartGltfLoader()`（已預設掛載 `MeshoptDecoder`）。

| 預覽 | 模型 | 遠距版 | 全身設定圖 | 三角面 |
|---|---|---|---|---:|
| <img src="./previews/hero_kirito_floor001.webp" width="84" alt="桐人（第 1 層進入狀態）"> | [桐人（第 1 層進入狀態）](./players/hero_kirito_floor001.glb) | [低面數](./players/hero_kirito_floor001_low.glb) | [多角度檢視](./previews/hero_kirito_floor001_sheet.webp) | 32,500 |
| <img src="./previews/hero_kirito.webp" width="84" alt="桐人"> | [桐人](./players/hero_kirito.glb) | [低面數](./players/hero_kirito_low.glb) | [設定圖](./previews/hero_kirito_sheet.webp) | 32,223 |
| <img src="./previews/hero_asuna.webp" width="84" alt="亞絲娜"> | [亞絲娜](./players/hero_asuna.glb) | [低面數](./players/hero_asuna_low.glb) | [設定圖](./previews/hero_asuna_sheet.webp) | 30,623 |
| <img src="./previews/hero_yuuki.webp" width="84" alt="優希"> | [優希](./players/hero_yuuki.glb) | [低面數](./players/hero_yuuki_low.glb) | [設定圖](./previews/hero_yuuki_sheet.webp) | 31,209 |
| <img src="./previews/arms.webp" width="84" alt="桐人與亞絲娜武器組"> | [桐人與亞絲娜武器組](./weapons/arms.glb) | — | — | 3,096 |
| <img src="./previews/arms_yuuki.webp" width="84" alt="優希武器組"> | [優希武器組](./weapons/arms_yuuki.glb) | — | — | 1,750 |

> 本區 6 筆條目於清冊標記 `art_style: "anime-stylized"`，屬動漫風可選風格變體，與主線 7.2–7.5 頭身日系半寫實 PBR 角色（`player_swordsman.glb`、`ally_rapier_fencer.glb`）並存。優希為跨篇致敬（Mother's Rosario），屬第 24 層選用造型，與艾恩葛朗特正史時間線區隔。兩組武器歸在本表，不計入下方「經典風格武器與重盾」。

### 桐人（第 1 層進入狀態・初期冒險者）說明與特點

- **版本定位**：**第 1 層進入狀態（`outfit_state: floor-001-entry-starter`）**——代表桐人剛進入艾恩葛朗特第 1 層「起始之鎮」時的**初期輕裝冒險者造型**（尚未換上黑衣風衣「午夜大衣」與後期兵器闡釋者），適合用於第 1 層開場劇情、新手探索或第 1～10 層前期攻略段落。
- **造型與視覺特點**：
  - **初期輕裝配色**：深炭黑碎髮（`#3E3B39`）、深灰藍長袖圓領上衣（`#516E8A`）、銀白半身輕胸甲（`#D2D7DC`）搭灰銀窄滾邊（領口／袖口／下擺）、深炭灰修身長褲（`#37383B`）與灰褐翻折長靴（`#5E554D`、深褐防滑鞋底）。
  - **皮革與金屬細節**：右肩斜跨至左腰棕色皮革胸帶（`#745542`，含圓角銀扣、固定環與縫線細節）、棕色皮革腰帶與銀色方扣（前側雙皮帶環）、**後腰左右對稱雙皮革腰包（各附居中銀色金屬暗扣）**、深棕露指手套（露指節膚色與深色手套口收邊）。
  - **頭部與五官精修**：深灰藍虹膜雙高光眼眸、眉型與微笑唇線、C 型立體耳朵、V 型鬢角、後頸尖銳鋸齒髮梢，並按真實頸柱圓柱輪廓修補耳後頸側接縫。
- **材質與技術規格**：
  - **分區 PBR 貼圖**（由 4K 高模烘焙母版降採樣封裝，內嵌 3 張獨立 WebP 貼圖）：`BaseColor`（近距 2048px / 遠距 1024px）+ `ORM`（R=AO / G=Roughness / B=Metallic，1024px）+ `Normal`（1024px，強度 `0.85`）。
  - **材質光澤區隔**：襯衫與長褲為啞光布料（粗糙度 `0.86–0.88`）、胸甲為柔亮緞面銀白（粗糙度 `0.50`／金屬度 `0.16`）、腰帶／胸帶／腰包／靴子為半光皮革（`0.56–0.62`）、金屬扣具與暗扣高亮（`0.24–0.25`／金屬度 `0.92`）、頭髮帶自然微光澤（`0.40–0.54`）。
  - **輕量化雙版本**：近距版 `hero_kirito_floor001.glb` **1,423 KB（1.39 MB）／32,500 三角面**；遠距 LOD 版 `hero_kirito_floor001_low.glb` **734 KB（0.72 MB）／12,000 三角面**。皆採 `EXT_meshopt_compression + EXT_texture_webp`，單檔遠低於 3 MB 紅線。
  - **幾何與接法**：單網格單材質純標準 glTF 2.0，身高 **`1.70 m`**、居中貼地（`minY = 0`），含 `POSITION` / `NORMAL` / `TEXCOORD_0` / `TANGENT`。**本檔為靜態未綁骨模型（`joints: 0`、`animations: []`）**，在樓層 Demo 中請透過 `shared/models/rig-loader.js`（`getSmartGltfLoader()` + GPU 11 骨自動綁骨）載入；若需要已綁 46 骨的黑衣劍士造型，請選用同表 `hero_kirito.glb` 或 `docs/demos/floor-001/models/player_swordsman.glb`。

## 1. 全服通用 NPC 角色（7 款）

適用於第 1～100 層主城、武器工坊、道具店與攻略組據點，支援 `glb-rig-loader.js` GPU 11 骨自動綁骨。

| 預覽圖 | 模型檔名（路徑） | 名稱與用途 | 大小 | 建議尺度 | 內嵌 PBR 貼圖 | 配色與材質說明（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| <img src="./previews/npc_assault_light_knight.webp" width="84" alt="攻略組制式輕甲騎士 NPC"> | [`npcs/npc_assault_light_knight.glb`](./npcs/npc_assault_light_knight.glb) | **攻略組制式輕甲騎士 NPC**<br><sub>Assault Team Light-Armored Knight NPC · 適用 F001-100</sub> | 2622 KB | `1.76 m` | Albedo + Normal + MR (1024px WebP) | 深海軍藍披風與罩袍、亮銀鍛鋼肩甲與胸鎧、深棕皮革腰帶與長靴<br><sub>主色：`#262935` `#583926` `#989796` `#787878`</sub> |
| <img src="./previews/npc_female_blacksmith_classic.webp" width="84" alt="城鎮女性鍛造師／工匠 NPC"> | [`npcs/npc_female_blacksmith_classic.glb`](./npcs/npc_female_blacksmith_classic.glb) | **城鎮女性鍛造師／工匠 NPC**<br><sub>Town Female Blacksmith / Artisan NPC · 適用 F001-075</sub> | 2528 KB | `1.64 m` | Albedo + Normal + MR (1024px WebP) | 栗棕色長髮、米白襯衫與圍裙、森林綠束腰馬甲、深棕皮靴<br><sub>主色：`#998977` `#593827` `#26252B` `#C68B76`</sub> |
| <img src="./previews/npc_female_blacksmith_lisbeth.webp" width="84" alt="莉茲貝特風格女性鍛造師 NPC（主城武器工坊）"> | [`npcs/npc_female_blacksmith_lisbeth.glb`](./npcs/npc_female_blacksmith_lisbeth.glb) | **莉茲貝特風格女性鍛造師 NPC（主城武器工坊）**<br><sub>Lisbeth-Style Female Blacksmith NPC · 適用 F001-075, F048</sub> | 2535 KB | `1.62 m` | Albedo + Normal + MR (1024px WebP) | 櫻花粉短髮、潔白蓬袖上衣、深棕皮革鍛造圍裙與金屬扣環、黑棕工坊短靴<br><sub>主色：`#391809` `#B5765B` `#59321B` `#BBAA94`</sub> |
| <img src="./previews/npc_kob_shield_guard.webp" width="84" alt="攻略組白紅騎士團盾衛 NPC（血盟騎士團風格）"> | [`npcs/npc_kob_shield_guard.glb`](./npcs/npc_kob_shield_guard.glb) | **攻略組白紅騎士團盾衛 NPC（血盟騎士團風格）**<br><sub>KoB White-and-Crimson Shield Knight NPC · 適用 F001-100</sub> | 2558 KB | `1.8 m` | Albedo + Normal + MR (1024px WebP) | 純白聖騎士板甲與長袍、緋紅十字紋飾與滾邊、亮銀重盾與鋼製護手<br><sub>主色：`#E6D9C8` `#989596` `#660707` `#3A2319`</sub> |
| <img src="./previews/npc_potion_crystal_merchant.webp" width="84" alt="藥水＆結晶道具商人 NPC（每層主城道具店通用）"> | [`npcs/npc_potion_crystal_merchant.glb`](./npcs/npc_potion_crystal_merchant.glb) | **藥水＆結晶道具商人 NPC（每層主城道具店通用）**<br><sub>Potion & Crystal Item Merchant NPC · 適用 F001-100</sub> | 2525 KB | `1.7 m` | Albedo + Normal + MR (1024px WebP) | 暖棕皮革與布袍、腰間翠綠／冰藍藥水瓶與結晶掛飾、黃銅扣具<br><sub>主色：`#0C2932` `#473419` `#291608` `#29444A`</sub> |
| <img src="./previews/npc_intel_ranger.webp" width="84" alt="情報游俠 NPC（偵察與迷宮情報商）"> | [`npcs/npc_intel_ranger.glb`](./npcs/npc_intel_ranger.glb) | **情報游俠 NPC（偵察與迷宮情報商）**<br><sub>Intel Ranger / Scout NPC · 適用 F001-100</sub> | 2379 KB | `1.72 m` | Albedo + Normal + MR (1024px WebP) | 深橄欖綠／灰褐兜帽斗篷、深棕輕革護甲與收納袋、暗鋼配件<br><sub>主色：`#482918` `#564935` `#797457` `#988B73`</sub> |
| <img src="./previews/npc_town_gate_guard.webp" width="84" alt="主城城門衛兵 NPC"> | [`npcs/npc_town_gate_guard.glb`](./npcs/npc_town_gate_guard.glb) | **主城城門衛兵 NPC**<br><sub>Main Town Gate Guard NPC · 適用 F001-075</sub> | 701 KB | `1.82 m` | Albedo + Normal + MR (1024px WebP) | 銀灰鍛鐵頭盔與胸甲、深藍／深紅城邦罩衣、黑褐皮革長靴與長戟配件<br><sub>主色：`#470A18` `#583628` `#170C09` `#795746`</sub> |
| <img src="./previews/npc_blacksmith_marla.webp" width="84" alt="鐵匠 Marla（動漫風格）"> | [`npcs/npc_blacksmith_marla.glb`](./npcs/npc_blacksmith_marla.glb) | **鐵匠 Marla（動漫風格）**<br><sub>Marla, Blacksmith (Anime Style) · 適用 F001-100</sub> | 2446 KB | `1.59 m` | Albedo（WebP），55,385 面，18 骨，站立／說話／走路／揮手，搭配 [`anime-material.js`](../anime/anime-material.js) | 粉紅短髮、米白蓬袖上衣、紅色束腰裙與金邊、深棕圍裙、單手皮手套與長靴<br><sub>主色：`#BD1532` `#573329` `#F3CEBC` `#67151D`</sub> |
| <img src="./previews/npc_swordsman_corin.webp" width="84" alt="劍士 Corin（動漫風格）"> | [`npcs/npc_swordsman_corin.glb`](./npcs/npc_swordsman_corin.glb) | **劍士 Corin（動漫風格）**<br><sub>Corin, Swordsman (Anime Style) · 適用 F001-100</sub> | 1884 KB | `1.68 m` | Albedo（WebP），40,464 面，18 骨，站立／說話／走路／揮手，搭配 [`anime-material.js`](../anime/anime-material.js) | 薄荷綠頭髮、深藍披肩、青綠開衩外衣與橙邊、深棕手套與長靴、腰間彎刀<br><sub>主色：`#11334C` `#218486` `#694B3F` `#502D22`</sub> |

## 2. 野外＆迷宮魔物與菁英敵人（15 款）

涵蓋起始草原、森林沼澤、洞窟遺跡、高層峽谷與不死迷宮的完整 360° PBR 怪物模型。

| 預覽圖 | 模型檔名（路徑） | 名稱與用途 | 大小 | 建議尺度 | 內嵌 PBR 貼圖 | 配色與材質說明（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| <img src="./previews/monster_frenzied_boar.webp" width="84" alt="狂暴野豬（Frenzy Boar — 起始草原經典小怪）"> | [`monsters/monster_frenzied_boar.glb`](./monsters/monster_frenzied_boar.glb) | **狂暴野豬（Frenzy Boar — 起始草原經典小怪）**<br><sub>Frenzy Boar · 適用 F001-015</sub> | 2617 KB | `1.35 m` | Albedo + Normal + MR (1024px WebP) | 深炭褐粗鬃毛皮、象牙白彎曲獠牙、暗紅粉鼻吻與暗灰蹄爪<br><sub>主色：`#352C25` `#564B45` `#75655B` `#CAB696`</sub> |
| <img src="./previews/monster_labyrinth_skeleton_swordsman.webp" width="84" alt="迷宮骷髏劍士（不死系迷宮雜兵）"> | [`monsters/monster_labyrinth_skeleton_swordsman.glb`](./monsters/monster_labyrinth_skeleton_swordsman.glb) | **迷宮骷髏劍士（不死系迷宮雜兵）**<br><sub>Labyrinth Skeleton Swordsman · 適用 F001-099</sub> | 2632 KB | `1.82 m` | Albedo + Normal + MR (1024px WebP) | 風化象牙白骨骼、鏽蝕古銅鐵肩甲與殘破胸鎧、暗灰破布披風、赤紅點綴<br><sub>主色：`#A69B86` `#484646` `#C4BBA7` `#776758`</sub> |
| <img src="./previews/monster_wasteland_dire_wolf.webp" width="84" alt="荒原巨狼（原野／雪原／森林通用狼型魔物）"> | [`monsters/monster_wasteland_dire_wolf.glb`](./monsters/monster_wasteland_dire_wolf.glb) | **荒原巨狼（原野／雪原／森林通用狼型魔物）**<br><sub>Wasteland Dire Wolf · 適用 F001-090</sub> | 1948 KB | `1.45 m` | Albedo + Normal + MR (1024px WebP) | 銀灰與炭黑漸層狼毛、淺灰腹毛、琥珀／赤紅兇眼與象牙尖牙<br><sub>主色：`#2C2724` `#756C64` `#544C46` `#A9A39B`</sub> |
| <img src="./previews/monster_reedshade_wolf.webp" width="84" alt="蘆影狼（水岸／蘆葦濕地動漫風狼型魔物）"> | [`monsters/monster_reedshade_wolf.glb`](./monsters/monster_reedshade_wolf.glb)<br>[遠距版](./monsters/monster_reedshade_wolf_low.glb)<br>[2D 設定圖](./previews/monster_reedshade_wolf_sheet.webp) | **蘆影狼（水岸／蘆葦濕地動漫風狼型魔物）**<br><sub>Reedshade Wolf · 適用 F001-075 · 39 骨、8 段動作</sub> | 897 KB | `1.4 m` | 僅 Albedo (1024px JPEG)，動漫風手繪色塊 | 炭黑偏藍毛皮、褐灰四肢、左眼下舊疤、淡黃眼、肩頸纏著枯蘆葦<br><sub>主色：`#34363E` `#2B2B31` `#70625B` `#A8885D`</sub> |
| <img src="./previews/monster_maneater_flytrap.webp" width="84" alt="食人捕蠅花（森林／沼澤系植物魔物）"> | [`monsters/monster_maneater_flytrap.glb`](./monsters/monster_maneater_flytrap.glb) | **食人捕蠅花（森林／沼澤系植物魔物）**<br><sub>Maneater Flytrap Plant · 適用 F001-075</sub> | 2701 KB | `2.4 m` | Albedo + Normal + MR (1024px WebP) | 深翠綠藤蔓與葉片、猩紅／紫紅捕蟲口器內壁、骨白色尖刺齒列<br><sub>主色：`#746A57` `#564B38` `#959878` `#ABB498`</sub> |
| <img src="./previews/monster_living_heavy_knight.webp" width="84" alt="迷宮活體重甲騎士（高階迷宮守衛／中 Boss）"> | [`monsters/monster_living_heavy_knight.glb`](./monsters/monster_living_heavy_knight.glb) | **迷宮活體重甲騎士（高階迷宮守衛／中 Boss）**<br><sub>Labyrinth Living Heavy Knight · 適用 F010-100</sub> | 2757 KB | `2.35 m` | Albedo + Normal + MR (1024px WebP) | 暗鐵黑曜重型板甲、古銅／冷銀雕紋鑲邊、深紅殘破戰裙<br><sub>主色：`#1A1917` `#393836` `#5A5855` `#777674`</sub> |
| <img src="./previews/monster_armored_cave_spider.webp" width="84" alt="迷宮洞窟鎧甲巨蛛（洞窟／地下迷宮魔物）"> | [`monsters/monster_armored_cave_spider.glb`](./monsters/monster_armored_cave_spider.glb) | **迷宮洞窟鎧甲巨蛛（洞窟／地下迷宮魔物）**<br><sub>Armored Cave Spider · 適用 F001-099</sub> | 1964 KB | `1.9 m` | Albedo + Normal + MR (1024px WebP) | 黑曜紫黑幾丁質甲殼、暗紅／毒綠斑紋與多眼點綴、骨刺節肢<br><sub>主色：`#484646` `#696664` `#352C26` `#88817B`</sub> |
| <img src="./previews/monster_canyon_wyvern.webp" width="84" alt="峽谷雙足飛龍（高層峽谷／浮空飛行魔物）"> | [`monsters/monster_canyon_wyvern.glb`](./monsters/monster_canyon_wyvern.glb) | **峽谷雙足飛龍（高層峽谷／浮空飛行魔物）**<br><sub>Canyon Wyvern · 適用 F020-100</sub> | 2034 KB | `4.2 m` | Albedo + Normal + MR (1024px WebP) | 暗青灰／青銅龍鱗、古褐皮質翼膜、象牙骨刺與翼爪<br><sub>主色：`#463C34` `#66574A` `#877766` `#2B231C`</sub> |
| <img src="./previews/monster_ancient_gargoyle.webp" width="84" alt="古代石像鬼（神殿／尖塔／哥德迷宮守衛）"> | [`monsters/monster_ancient_gargoyle.glb`](./monsters/monster_ancient_gargoyle.glb) | **古代石像鬼（神殿／尖塔／哥德迷宮守衛）**<br><sub>Ancient Stone Gargoyle · 適用 F001-100</sub> | 2708 KB | `2.8 m` | Albedo + Normal + MR (1024px WebP) | 風化花崗岩青灰石質、微青苔暗影縫隙、深邃石雕羽翼與利爪<br><sub>主色：`#332C25` `#1A130C` `#5B5447` `#7B7466`</sub> |
| <img src="./previews/monster_goblin_raider.webp" width="84" alt="迷宮地精掠奪者（低～中層洞窟與迷宮雜兵）"> | [`monsters/monster_goblin_raider.glb`](./monsters/monster_goblin_raider.glb) | **迷宮地精掠奪者（低～中層洞窟與迷宮雜兵）**<br><sub>Labyrinth Goblin Raider · 適用 F001-050</sub> | 1946 KB | `1.38 m` | Albedo + Normal + MR (1024px WebP) | 橄欖暗綠皮膚、粗褐皮革護具與腰包、生鏽鍛鐵短兵<br><sub>主色：`#695647` `#887867` `#A59987` `#493629`</sub> |
| <img src="./previews/monster_dark_elf_swordswoman.webp" width="84" alt="暗黑精靈女劍士（SAO Progressive 陣營 NPC／菁英敵人）"> | [`monsters/monster_dark_elf_swordswoman.glb`](./monsters/monster_dark_elf_swordswoman.glb) | **暗黑精靈女劍士（SAO Progressive 陣營 NPC／菁英敵人）**<br><sub>Dark Elf Swordswoman · 適用 F003-075</sub> | 1816 KB | `1.7 m` | Albedo + Normal + MR (1024px WebP) | 古銅麥色肌膚、銀白長髮、深紫黑與銀邊輕盈精靈戰甲<br><sub>主色：`#FAF9F9` `#373738` `#181816` `#555758`</sub> |
| <img src="./previews/monster_crab.webp" width="84" alt="鋸額澤蟹"> | [`monsters/monster_crab.glb`](./monsters/monster_crab.glb)<br>[遠距版](./monsters/monster_crab_low.glb)<br>[設定圖](./previews/monster_crab_sheet.webp) | **鋸額澤蟹** | 807 KB | `0.95 m` | JPEG | 橫向移動，威嚇後衝刺，也會用螯夾擊。 40 骨、9 段動作。 |
| <img src="./previews/monster_perch.webp" width="84" alt="裂帆鱸"> | [`monsters/monster_perch.glb`](./monsters/monster_perch.glb)<br>[遠距版](./monsters/monster_perch_low.glb)<br>[設定圖](./previews/monster_perch_sheet.webp) | **裂帆鱸** | 678 KB | `1 m` | JPEG | 潛伏淺水，目標離水後停止追擊。 30 骨、8 段動作。 |
| <img src="./previews/monster_lockguard.webp" width="84" alt="鏽閘衛"> | [`monsters/monster_lockguard.glb`](./monsters/monster_lockguard.glb)<br>[遠距版](./monsters/monster_lockguard_low.glb)<br>[設定圖](./previews/monster_lockguard_sheet.webp) | **鏽閘衛** | 1156 KB | `2.65 m` | JPEG | 緩步接近，以重拳或砸擊攻擊。 40 骨、8 段動作。 |
| <img src="./previews/monster_goblin.webp" width="84" alt="拾閘族"> | [`monsters/monster_goblin.glb`](./monsters/monster_goblin.glb)<br>[遠距版](./monsters/monster_goblin_low.glb)<br>[設定圖](./previews/monster_goblin_sheet.webp) | **拾閘族** | 883 KB | `1.35 m` | JPEG | 近身打擊，血量低於 35% 時逃開再投擲。 50 骨、9 段動作。 |

> **蘆影狼的動作**：`idle`、`walk`、`run` 循環播放，`growl`、`bite`、`leap`、`hit`、`death` 播放一次。腳步不打滑的移動速度為走路 0.864 m/s、奔跑 4.018 m/s。`bite` 在 0.66 秒咬合，前面 0.54 秒是預備動作。`leap` 會讓 `root` 骨往前移 2.40 公尺，播完後請把這段距離加到物件位置。遠距版（6,879 面）骨架相同，不含動作，可直接套用近距版的動作。

## 3. 經典風格武器與重盾（6 款）

含單手劍、細劍、打刀、重型雙手戰斧與聖騎士十字重盾，可直接掛載至角色 `RightHandSocket` 或展示於武器架。

| 預覽圖 | 模型檔名（路徑） | 名稱與用途 | 大小 | 建議尺度 | 內嵌 PBR 貼圖 | 配色與材質說明（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| <img src="./previews/weapon_elucidator_obsidian_sword.webp" width="84" alt="闡釋者風格・黑曜鍛鋼單手劍（Elucidator Style）"> | [`weapons/weapon_elucidator_obsidian_sword.glb`](./weapons/weapon_elucidator_obsidian_sword.glb) | **闡釋者風格・黑曜鍛鋼單手劍（Elucidator Style）**<br><sub>Elucidator-Style Obsidian One-Handed Sword · 適用 F001-100</sub> | 747 KB | `1.22 m` | Albedo + Normal + MR (1024px WebP) | 純黑曜石鍛鋼劍身、亮銀鋒利刃口與護手鑲邊、黑革纏柄<br><sub>主色：`#36383A` `#55575A` `#161618` `#737577`</sub> |
| <img src="./previews/weapon_dark_repulser_dragon_sword.webp" width="84" alt="逐暗者風格・海藍龍晶長劍（Dark Repulser Style）"> | [`weapons/weapon_dark_repulser_dragon_sword.glb`](./weapons/weapon_dark_repulser_dragon_sword.glb) | **逐暗者風格・海藍龍晶長劍（Dark Repulser Style）**<br><sub>Dark Repulser-Style Aquamarine Dragon-Crystal Sword · 適用 F048-100</sub> | 559 KB | `1.24 m` | Albedo + Normal + MR (1024px WebP) | 湖水綠／海藍龍晶半光澤劍身、白銀護手與菱形劍鍔、淺青握柄<br><sub>主色：`#A8A8A9` `#777879` `#292724` `#58595A`</sub> |
| <img src="./previews/weapon_lambent_light_rapier.webp" width="84" alt="閃爍之光風格・象牙銀細劍（Lambent Light Style）"> | [`weapons/weapon_lambent_light_rapier.glb`](./weapons/weapon_lambent_light_rapier.glb) | **閃爍之光風格・象牙銀細劍（Lambent Light Style）**<br><sub>Lambent Light-Style Ivory-Silver Rapier · 適用 F001-100</sub> | 773 KB | `1.26 m` | Albedo + Normal + MR (1024px WebP) | 象牙白與流銀細長劍身、精緻銀白鏤空護手、冰藍寶石鑲嵌點綴<br><sub>主色：`#939699` `#787A7B` `#323335` `#B6B2AB`</sub> |
| <img src="./previews/weapon_liberator_paladin_shield.webp" width="84" alt="解放者風格・聖騎士十字重盾（Liberator Style）"> | [`weapons/weapon_liberator_paladin_shield.glb`](./weapons/weapon_liberator_paladin_shield.glb) | **解放者風格・聖騎士十字重盾（Liberator Style）**<br><sub>Liberator-Style Paladin Cross Tower Shield · 適用 F001-100</sub> | 1841 KB | `1.35 m` | Albedo + Normal + MR (1024px WebP) | 聖白琺瑯盾面、緋紅與金邊十字紋章、厚重精鋼包邊與鉚釘<br><sub>主色：`#765B46` `#C4AB79` `#957B57` `#943C3C`</sub> |
| <img src="./previews/weapon_klein_crimson_katana.webp" width="84" alt="克萊因風格・緋紅打刀（風林火山武士刀）"> | [`weapons/weapon_klein_crimson_katana.glb`](./weapons/weapon_klein_crimson_katana.glb) | **克萊因風格・緋紅打刀（風林火山武士刀）**<br><sub>Klein-Style Crimson Katana · 適用 F001-100</sub> | 423 KB | `1.28 m` | Albedo + Normal + MR (1024px WebP) | 冷銀彎曲鍛鋼刀刃、緋紅菱紋柄卷與漆鞘、古銅金雕紋刀鍔<br><sub>主色：`#868889` `#751418` `#A5A7A7` `#68696B`</sub> |
| <img src="./previews/weapon_agil_heavy_battleaxe.webp" width="84" alt="艾基爾風格・重型雙手戰斧"> | [`weapons/weapon_agil_heavy_battleaxe.glb`](./weapons/weapon_agil_heavy_battleaxe.glb) | **艾基爾風格・重型雙手戰斧**<br><sub>Agil-Style Heavy Two-Handed Battleaxe · 適用 F001-100</sub> | 1339 KB | `1.75 m` | Albedo + Normal + MR (1024px WebP) | 深鐵灰鍛造寬刃斧頭、亮銀刃緣、深棕硬木長柄與皮革纏帶<br><sub>主色：`#373637` `#744A2A` `#565758` `#A6A8AA`</sub> |

## 4. 經典樓層地標與迷宮建築（8 款）

包含每層必備的轉移門巨型石拱、Boss 房青銅雙開巨門、迷宮神殿遺跡、復活紀念碑教堂，以及 F022／F048／F050／F100 代表性地標。

| 預覽圖 | 模型檔名（路徑） | 名稱與用途 | 大小 | 建議尺度 | 內嵌 PBR 貼圖 | 配色與材質說明（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| <img src="./previews/landmark_teleport_gate_arch.webp" width="84" alt="轉移門巨型石拱（每層主城廣場必備跨層傳送門）"> | [`landmarks/landmark_teleport_gate_arch.glb`](./landmarks/landmark_teleport_gate_arch.glb) | **轉移門巨型石拱（每層主城廣場必備跨層傳送門）**<br><sub>Teleport Gate Monumental Stone Arch · 適用 F001-100</sub> | 2421 KB | `14 m` | Albedo + Normal + MR (1024px WebP) | 淺灰白雕花巨石拱門、古銅符文鑲嵌線條、冰藍能量紋飾點綴<br><sub>主色：`#7A7A79` `#979796` `#66635C` `#484745`</sub> |
| <img src="./previews/landmark_boss_room_bronze_doors.webp" width="84" alt="守層 Boss 房青銅雙開巨門（每層迷宮終點標配）"> | [`landmarks/landmark_boss_room_bronze_doors.glb`](./landmarks/landmark_boss_room_bronze_doors.glb) | **守層 Boss 房青銅雙開巨門（每層迷宮終點標配）**<br><sub>Floor Boss Room Giant Bronze Double Doors · 適用 F001-100</sub> | 2501 KB | `10.5 m` | Albedo + Normal + MR (1024px WebP) | 厚重古銅與氧化青綠銅鏽浮雕門扇、深灰花崗岩門框、金銅立體徽記<br><sub>主色：`#7A7467` `#474949` `#694729` `#A69888`</sub> |
| <img src="./previews/landmark_f022_lakeside_cabin.webp" width="84" alt="第 22 層湖畔林間原木小屋（桐人與亞絲娜新婚小屋）"> | [`landmarks/landmark_f022_lakeside_cabin.glb`](./landmarks/landmark_f022_lakeside_cabin.glb) | **第 22 層湖畔林間原木小屋（桐人與亞絲娜新婚小屋）**<br><sub>Floor 022 Lakeside Forest Log Cabin · 適用 F022, F001-075</sub> | 2915 KB | `7.8 m` | Albedo + Normal + MR (1024px WebP) | 溫潤原木棕圓木牆壁、深褐／青灰斜坡瓦頂、暖灰石砌煙囪與木質露台<br><sub>主色：`#986948` `#55575A` `#978569` `#B6AA96`</sub> |
| <img src="./previews/landmark_f048_lisbeth_smithshop.webp" width="84" alt="第 48 層莉茲貝特鍛造工坊（琳達司武器店）"> | [`landmarks/landmark_f048_lisbeth_smithshop.glb`](./landmarks/landmark_f048_lisbeth_smithshop.glb) | **第 48 層莉茲貝特鍛造工坊（琳達司武器店）**<br><sub>Floor 048 Lisbeth Smithshop (Lindarth) · 適用 F048, F001-075</sub> | 2615 KB | `10.2 m` | Albedo + Normal + MR (1024px WebP) | 米白石灰泥牆、深棕都鐸半木桁架、紅陶／赤褐瓦頂、石造鍛造煙囪與木質店招<br><sub>主色：`#694A34` `#88847B` `#94473B` `#766858`</sub> |
| <img src="./previews/landmark_f100_ruby_palace.webp" width="84" alt="第 100 層紅玉宮（Ruby Palace — 艾恩葛朗特最終決戰殿堂）"> | [`landmarks/landmark_f100_ruby_palace.glb`](./landmarks/landmark_f100_ruby_palace.glb) | **第 100 層紅玉宮（Ruby Palace — 艾恩葛朗特最終決戰殿堂）**<br><sub>Floor 100 Ruby Palace · 適用 F100</sub> | 2762 KB | `42 m` | Albedo + Normal + MR (768px WebP) | 象牙白大理石尖塔與列柱、深紅寶石色穹頂與彩窗、鎏金哥德尖頂裝飾<br><sub>主色：`#EAE9E4` `#D9C8A8` `#A8A7A6` `#B66956`</sub> |
| <img src="./previews/landmark_f050_agil_antique_shop.webp" width="84" alt="第 50 層艾基爾古董雜貨店（阿爾格特商業街名店）"> | [`landmarks/landmark_f050_agil_antique_shop.glb`](./landmarks/landmark_f050_agil_antique_shop.glb) | **第 50 層艾基爾古董雜貨店（阿爾格特商業街名店）**<br><sub>Floor 050 Agil Antique & Sundries Shop (Algade) · 適用 F050, F001-075</sub> | 2904 KB | `10.8 m` | Albedo + Normal + MR (1024px WebP) | 暖米黃泥牆與深胡桃木樑柱、紅褐石板屋頂、古銅吊牌與陳列櫥窗<br><sub>主色：`#484D52` `#9A876A` `#64462B` `#C8B595`</sub> |
| <img src="./previews/landmark_labyrinth_ruins_entrance.webp" width="84" alt="迷宮入口神殿遺跡（野外迷宮塔／遺跡入口建築）"> | [`landmarks/landmark_labyrinth_ruins_entrance.glb`](./landmarks/landmark_labyrinth_ruins_entrance.glb) | **迷宮入口神殿遺跡（野外迷宮塔／遺跡入口建築）**<br><sub>Labyrinth Entrance Temple Ruins · 適用 F001-100</sub> | 1985 KB | `16 m` | Albedo + Normal + MR (1024px WebP) | 風化青灰與暖沙色古代巨石斷柱、苔蘚深綠點綴、陰暗拱門深處<br><sub>主色：`#1A1A16` `#AAA588` `#8A8767` `#63584A`</sub> |
| <img src="./previews/landmark_monument_of_life_chapel.webp" width="84" alt="復活紀念碑小禮拜堂（安全區石造教堂／生命之碑聖堂）"> | [`landmarks/landmark_monument_of_life_chapel.glb`](./landmarks/landmark_monument_of_life_chapel.glb) | **復活紀念碑小禮拜堂（安全區石造教堂／生命之碑聖堂）**<br><sub>Monument of Life Small Chapel · 適用 F001-100</sub> | 2142 KB | `12.5 m` | Albedo + Normal + MR (1024px WebP) | 冷灰白哥德石牆與尖拱、深石板藍灰尖頂、彩繪花窗與石雕十字架<br><sub>主色：`#797C77` `#C3BCA9` `#84B4AA` `#989688`</sub> |

## 5. 互動機關與道具物件（4 款）

寶箱（閉合／開啟雙版本）、主城公會任務佈告欄、多面體轉移／回復結晶。

| 預覽圖 | 模型檔名（路徑） | 名稱與用途 | 大小 | 建議尺度 | 內嵌 PBR 貼圖 | 配色與材質說明（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| <img src="./previews/prop_labyrinth_iron_chest_closed.webp" width="84" alt="迷宮鍛鐵寶箱（關閉版）"> | [`props/prop_labyrinth_iron_chest_closed.glb`](./props/prop_labyrinth_iron_chest_closed.glb) | **迷宮鍛鐵寶箱（關閉版）**<br><sub>Labyrinth Forged-Iron Treasure Chest (Closed) · 適用 F001-100</sub> | 1808 KB | `0.95 m` | Albedo + Normal + MR (1024px WebP) | 深橡木箱體、黑灰鍛鐵包邊與鉚釘、古銅鎖扣與雕花紋飾<br><sub>主色：`#57473A` `#76665A` `#AB8367` `#452C1A`</sub> |
| <img src="./previews/prop_labyrinth_iron_chest_open.webp" width="84" alt="迷宮鍛鐵寶箱（開啟版）"> | [`props/prop_labyrinth_iron_chest_open.glb`](./props/prop_labyrinth_iron_chest_open.glb) | **迷宮鍛鐵寶箱（開啟版）**<br><sub>Labyrinth Forged-Iron Treasure Chest (Open) · 適用 F001-100</sub> | 2568 KB | `1.15 m` | Albedo + Normal + MR (1024px WebP) | 深橡木開蓋箱體、黑灰鍛鐵包邊、古銅鎖件、內襯深紅／金光寶藏質感<br><sub>主色：`#794825` `#46423C` `#9A6338` `#EAB866`</sub> |
| <img src="./previews/prop_guild_quest_board.webp" width="84" alt="主城公會任務佈告欄（每層主城廣場任務互動看板）"> | [`props/prop_guild_quest_board.glb`](./props/prop_guild_quest_board.glb) | **主城公會任務佈告欄（每層主城廣場任務互動看板）**<br><sub>Main Town Guild Quest Bulletin Board · 適用 F001-100</sub> | 1999 KB | `2.8 m` | Albedo + Normal + MR (1024px WebP) | 深棕橡木支架與雨棚、泛黃羊皮紙懸賞單、緋紅蠟封與黑鐵掛燈<br><sub>主色：`#775B45` `#35373B` `#857C73` `#5D422B`</sub> |
| <img src="./previews/prop_polyhedron_crystal.webp" width="84" alt="多面體轉移／回復結晶（SAO 經典棱柱結晶道具）"> | [`props/prop_polyhedron_crystal.glb`](./props/prop_polyhedron_crystal.glb) | **多面體轉移／回復結晶（SAO 經典棱柱結晶道具）**<br><sub>Polyhedron Teleport / Healing Crystal · 適用 F001-100</sub> | 964 KB | `0.45 m` | Albedo + Normal + MR (1024px WebP) | 冰藍／青碧半透感多面體結晶體、高光切面稜線（可在材質中調色切換轉移藍／回復綠／解毒黃）<br><sub>主色：`#077BB5` `#858786` `#6B6B6B` `#4A7E99`</sub> |

