# Floor 090《蒼穹迴廊（Celestial Corridor）》技術架構與開發日誌

> 本文件面向開源倉庫協作者與 PR 審閱者，系統性記錄 `docs/demos/floor-090/` 3D 實機世界在 `feat/floor-090-polish-and-3d` 分支上的架構演進（2026-12-14 ～ 2026-12-20）、關鍵技術決策（ADR）、光影與資產管線迭代，以及配樂與空間音場設計紀錄。

---

## 一、專案定位與美術技術基準

- **場景定位**：艾恩葛朗特第 90 層《蒼穹迴廊》——高海拔浮空峽谷嚴冬大城（氣壓 `68.2 kPa`、氣溫 `-10.5°C` ～ `-16.5°C`），作為進入最後 10 層前的主要補給據點。
- **視覺風格**：AAA 半寫實奇幻 RPG（冷暖對比導向）。
  - **石材**：大塊手工鑿刻深炭冷青灰板岩（`#2b3446` 基調，去高頻照片碎噪點）。
  - **木材**：溫潤深胡桃橡木樑柱與半木桁架。
  - **積雪**：純淨奶油白厚雪毯搭配冷靛藍陰影（`mix(vec3(0.68, 0.76, 0.88), vec3(0.95, 0.97, 1.00), snowWave)`）。
  - **照明與窗戶**：藍調暮色環境襯托局部清透金琥珀／火焰橙暖光池（`0xff8424` / `0xff8e2e`）；近景建築採獨立 3D 鍛鐵／深胡桃立體花窗，遠景 `_lod.glb` 同步統一為深紅琥珀至金黃漸層。

---

## 二、開發里程碑時間軸

### 基準階段（2026-12-14 ～ 12-15｜`HEAD = bc5c398`）
- 建立 `Ø1,550m` 高海拔浮空峽谷地形、2048px 三級路網、第 91 層圓盤天花板（`r = 626m`、頂板 `322m`）、`~980m` 斜齒輪天幕巨鐘與四模態鏡頭。
- 完成 `engine/glb-batch-spawner.js` 批次載入與視覺／物理碰撞分離架構，建立正南外懸 `45m`《燈火觀景台》與《託付迴廊》。

### 2026-12-16 ～ 12-18｜2K 全面化、Tripo H3.5 資產化與 `MeshBVH` 重構
- 導入 4 套 Poly Haven CC0 2K 實拍 PBR 貼圖與共享去重機制（`trySwapToSharedPropTextures`），省下 `>100 MB VRAM`。
- 全城地標與民居切換為無裂縫 2K WebP Tripo H3.5 資產（`1e-5 * max_dim` UV 接縫焊接），完成 100 件全城資產總清單收編（實收 `99/100`，含變種 103 件）。
- 全面淘汰粗糙建築方盒碰撞，改掛獨立純幾何貼身 `models/colliders/*_col.glb` Trimesh 碰撞殼（`≤ 24,000 tris` 門檻），實作 `≤ 0.48m` Auto-Step 平滑跨階。
- 確立 `1A + 2A + 3B` 地標規格：託付迴廊、觀景台八角銘碑座、西門雙塔與貼牆降坡雙翼引道。

### 2026-12-19｜全城審計收官、上游主倉同步與 3A 升級（v4.0）
- **效能優化與資產去重**：完成 2K/1K 貼圖分級與高頻道具降面（`Tris: 16.23M → 9.47M`、估算 VRAM 減 `52.7%`）；合併上游 `origin/main`（`v0.28.0`）後建立 46 件 `SHARED_WINTER_PACK_FILES` 自動路由表，移除本地重複副本（`249 → 203` 件 `.glb`，省 `19.77 MB`）。
- **全城飛行大審計與碰撞精修**：重烘 12 件 0-Draco `_col.glb`（誤差 `<1.85%`）；實作路緣石壆 `33.11°` 梯形倒角條帶免跳跨階；補齊 `freefly` 防穿地護欄；修正星火酒館與雲霧大浴場前庭座標與蒸氣粒徑。
- **鏡頭與環境升級**：拆出建築白名單 `cameraBvh` 搭配 `<1.35m` `4×4 Bayer Dither` 消除窄巷轉鏡彈跳；地表 Shader 升級薄冰釉面與方向性各向異性 GGX 暖燈反射光條；接入 `engine/winter-audio.js` 零複製複用主倉 `S09` 三材質腳步聲與 3D 空間地標音效。

### 2026-12-20｜光影統一、3D 花窗工藝升級、南方長廊整容與配樂組曲接入（v4.1 ～ v5.0）
- **地表石板與觀景台合一（`terrain-collision.js` v18–v19 / `hero-south-overlook.js`）**：
  - 直線主幹道與五大圓形廣場改採 Domain Warping ＋ `Rounded Stone SDF` 手鑿圓角深炭青灰大石板（`±14%` 單磚明度跳色、去高頻碎噪點、邊緣 `HeightLerp` 嵌雪）。
  - 徹底清除觀景台舊灰盒與南方長廊 `f090_vestibule_arch_bay_tripo.glb` 內的孤立浮空殘渣（`comp#1`, `322 verts`）與原生平坦底板（`1,621 faces`），保留完整哥德柱礎並重烘 `_col.glb`（`148.9 KB`）。
  - 觀景台雪色公式 1:1 同步主城地形 `creamySnowBase` 與 `snowSssVis`，統一長廊與平台邊緣高度消除接縫黑框與雙色雪差；外弧護欄全面換裝深炭覆雪矮石牆＋帶燈石門柱。
- **出生點傳送門重鑄與西門斜坡升級**：
  - 以 80 段圓弧雙斜切幾何重鑄傳送門底座四層切石圓階（每階 `0.34m`）與鍛造黃銅八芒星羅盤，並烘烤 `31.6°` 平滑截頭圓錐碰撞殼確保免跳平順上階；移除純裝飾窗框以維持傳送門剪影純粹。
  - 西門雙翼斜坡升級哥德堡壘切石結構（扶壁、垛口、積雪帽、矮石燈柱與公會垂旗），停用尖塔民居變種 `f090_alpine_house_e.glb` 並將剩餘 7 款（`a, b, c, d, f, g, h`）改為嚴格全局輪播。
- **全城真物理暖光池與 3D 建築花窗管線（v4.4 ～ v5.0）**：
  - **動態真物理 `PointLight` 池**：擴容至 `12` 盞動態吸附光源（原 7 盞，經架構評估核准放寬），將全城路燈、火盆與暖爐全數納入 `dynamicLightAnchors` 並給予核心地標 `priorityBoost: 140` 防搶光；遠景地形 Shader 假光暈改寫為近似 `PointLight` 的法線凹凸亮金高光，消除灰橙扁光與紅磚色偏。
  - **3D 立體花窗工藝標準化**：以連續 8 方向水平法線聚類精測窗洞凹面深度（`p55` 緊貼嵌框）並對凹洞內凸出舊網格執行沿法線內退 `11–12 mm` 避免 Z-fighting；統一採用深紅琥珀至金黃熔爐漸層貼圖（`Emission: 0.86–0.92`）。
    - **白鋼鑄鐘坊（`f090_whitesteel_foundry.glb`）**：9 扇哥德鍛鐵菱格＋玫瑰圓環花窗，精測雙側石拱內壁對稱修正並降低金屬度（`0.82 → 0.36`）平衡門口火爐反光。
    - **全部 7 款民居（`a, b, c, d, f, g, h`）**：依真實洞形區分 `round_arch`（12–14 段半圓放射扇格）、`gothic_arch`（雙副尖拱玫瑰圈）與 `leaded_rect`（深胡桃雙斜切框＋鍛鐵菱格）；補齊 `house_d` 與 `house_h` 三面八角凸窗全部斜向窗扇及 `house_g` 三處漏窗。
    - **主力地標與商鋪**：星火大酒館圓頂拱窗、麵包坊、茶座、裝備店、藥局與雲帆站升級客製 3D 花窗；溫室花房與公會總部保留完整原生玻璃／lancet 結構並統一走 `glb-batch-spawner.js` v18 橙紅→金黃漸層著色；遠景 `_lod.glb` 與掛燈／火爐全面統一色溫，消除遠近色差。
- **城鎮漫遊組曲接入（`engine/bgm-player.js`）**：轉換並掛接 3 首 D 小調純器樂 `.ogg` 組曲（`hearthside_vigil.ogg`、`before_the_first_snow.ogg`、`before_the_deep_snow.ogg`，各 `2.14–2.23 MB`），實作 Fisher–Yates 防連播隨機輪播與 2.5s 等功率首尾交叉淡入淡出（Crossfade）。
- **工具鏈評估（Blender 5.3 vs `Bndrwe/bob 0.1.10`）**：於 WSL 2 實測兩者建模流程。`bob 0.1.10` 在從零程式化原型與水密體檢上極為輕量快速；Blender 5.3 則可無損導入編輯既有 Tripo `.glb`、執行局部幾何度量手術與多材質槽 2K PBR 匯出。最終確立「Bob 快速驗證原型 → Blender 精雕合體匯出」的協作分工。

### 2026-12-20（v5.1）｜遠景抗 ACES 泛黃校正、正交藍圖 4 面花窗重鑄與西門弧形雙翼斜坡
- **遠景與無貼圖建築窗光統一（`engine/glb-batch-spawner.js` v19–v20 / `world/town-and-corridors.js`）**：
  - 排查發現遠景 `*_lod.glb` 與 `f090_conclave_hall.glb` 仍偏黃白的雙重根因：（1）舊版 `color_fragment` 僅於 `<28m` 內改寫 `diffuseColor.rgb`，遠處直接透出高亮度檸檬黃原貼圖；（2）高輝度橘紅在 ACES Filmic 色調映射與 Bloom 下發生 G 通道去飽和泛黃。
  - 改為不限距離於 `color_fragment` 無條件壓轉 `diffuseColor.rgb` 至深赤琥珀基調，並壓低 `emissivemap_fragment` 自發光 G 分量與倍率（`clamp(0.48, 0.66)`），同時放寬 `wBrightWin` 門檻並排除 `conclave_hall` 之程序化十字格線以保留原生細長哥德石雕中柱；同步壓暖公會總部與北門藥局門口火把點光源（`0xff5a10` / `0xff6818`）。
- **正交座標藍圖 ＋ BVHTree 射線貼面 4 面花窗精修（7 棟）**：
  - 改採 `1.06×` 正交四面網格藍圖人工核定真實窗洞形狀與邊界，並以 Blender `BVHTree` 多點射線取 `p45` 凹面深度緊貼嵌框，徹底消除啟發式 `taper` 誤判半圓拱至方窗及門檻過度濾除造成的漏窗；所有修訂資產均以 Blender 4 面聯絡圖與實機多角度截圖雙重覆核：
    - `f090_starfire_tavern.glb`（`42` 扇，`2.42 MB`）：補齊八角圓頂全可見拱窗並下延貼齊 `y=0.550` 欄杆底邊，補齊正面閣樓／三面凸窗／一二樓門旁窗、背面二樓三面凸窗與主牆二樓 5 扇／一樓 5 扇，以及左右側面全部暗窗。
    - `f090_north_apothecary.glb`（`14` 扇，`1.59 MB`）：移除錯誤半圓拱與浮空邊框，四面綠百葉窗與頂樓閣樓全數改用 `leaded_rect` / `greenhouse_grid`，一樓正面雙座大櫥窗重建為貼合木柱之 `4×4` 滿版矩形方格。
    - `f090_outfitter_shop.glb`（`9` 扇，`1.36 MB`）：補齊正面右側 `4×3` 大櫥窗與背面 2 扇老虎窗。
    - `f090_alpine_house_g.glb`（`19` 扇，`1.90 MB`）：補齊背面二樓左側 3 扇連排 `round_arch` 並統一四扇高度；正面右下拱窗修正貼合石洞原位。
    - 同步修正 `f090_bakery_teahouse.glb`（`8` 扇，`1.26 MB`，正面三面凸窗改為規整 `4×4` 方格）、`f090_skybridge_teahouse.glb`（`6` 扇，`1.45 MB`，左右側面完整 `8×3` 橫向窗陣）與 `f090_alpine_house_c.glb`（`12` 扇，`1.54 MB`，補齊正面老虎窗、右下 `3×3` 大櫥窗與左側一樓雙聯窗）。
- **西門弧形雙翼堡壘斜坡重鑄（`f090_west_split_ramp_3b.glb`，`653.6 KB` / `world/outskirts-and-boss.js`）**：
  - 以西門圓形廣場於 `westGateGroup` 局部座標精確圓心 `(48.508, 0.000)` 建置貼合外弧之南北雙翼斜坡（`R_in=37.30m`、`R_out=43.90m`、`±166.2° → ±120.5°`，坡底順滑收束至 `Y=6.72m / 6.58m` 融入廣場石板並完整讓開市集木攤動線）。
  - 新增南北雙翼後方實心石造橋肩，徹底封實塔樓與城牆接合處原三角形空洞；內側保留徑向階梯扶壁、3D 圓潤雪帽與 6 座雕石燈柱（同步更新 `rampWarmLocal`），外側配置漸縮矮護緣與連續起伏 3D 雪堤柔化石磚至雪原邊界。

### 2026-12-20（v5.2）｜溫室 G1 重塑、全城路燈與城牆 3D 鍛鐵套殼、立面毫米級對齊與孤兒檔清理
- **全城路燈與城牆燈具 3D 鍛鐵小方框套殼（ZERO 改動主倉共用包 `docs/shared/winter-christmas-pack/`）**：
  - 為 4 款共用包路燈（`bollard`、`single_a`、`single_b`、`double`）產出輕量伴生套殼 `models/props/f090_cage_*.glb`（`186–372 tris`，`49.0–68.8 KB`），於 `engine/glb-batch-spawner.js` `spawnGlbClones` / `spawnGlbInstanced` 內沿用母燈 `asset.center / box.min.y / baseScale / sinkY / fitBoxSize` 零偏移掛接並關閉原貼圖抓黃溢出；同步以真實發光 UV 頂點量測校正各燈頭半徑與偏心（例如 `lamp_single_b` 燈心 `x=0.453`、`lamp_double` 雙燈頭 `±1.022, y=0.115`）。
  - 升級 4 款本地燈具與城牆資產（備份於 `f090_tripo_studio_raw\v52_lamp_backup\`）：`f090_wall_pillar_lamp.glb`（`289.8 KB`）、`f090_hurricane_lantern.glb`（`142.2 KB`）、`f090_city_wall_segment.glb`（`1,274.5 KB`，6 盞迷你 4 面壁掛燈）與 `f090_city_wall_tower.glb`（`1,002.8 KB`，4 面 × 2 扇 `2×3` 火焰橙格窗）。
- **溫室微光花房 G1 柔和重建（`f090_greenhouse.glb`，`1,518.1 KB`）**：
  - 排除 `greenhouse` 於 `isF090WindowedBuilding` 與 `isF090WindowMullionAsset` 外，消除二值抓色撕裂與圓頂假黑方格；改以高斯羽化連續遮罩產生深蜂蜜琥珀 `emissiveTexture`（保留玻璃內植物剪影並壓低發光強度至 `0.44` 防止暮色 ACES 泛黃過曝），同步加裝細鍛鐵橫條與精準貼合非對稱門燈位置（`x = -0.108 / +0.129`）之雙 3D 壁燈套殼。
- **立面窗洞與掛燈精準對齊（`v52` 批次精修）**：
  - 完成 `house_g`（正面右下拱窗與二樓右窗＋門燈）、`house_c`（左側面全部 3 扇窗置中零壓花台）、`house_h`（正面三面八角凸窗全亮）、`outfitter_shop`（側面閣樓窗與 `tz=0.258` 側掛燈）、`starfire_tavern`（背面圓頂最後 2 扇拱窗 `-135° / -45°` 全亮）、`north_apothecary`、`bakery_teahouse`、`cloudsail_terminal`（`tx=-0.222/+0.214, ty_bot=0.143`）及 `house_a/b/d` 門燈套殼；全部 16 件改動 `.glb` 經 Blender `Box3` 複測 15 件漂移為 `+0.00000`，`city_wall_segment` 僅 `-0.00003`。
- **BGM 請求風暴根治（`engine/bgm-player.js`）與孤兒檔清理**：
  - 為 `beginCrossfade()` 補上 `pendingCrossfade` 同步鎖與 `4.0s retryCooldown`，防止播放器 `play()` 失敗時在 16ms 幀循環內重複請求 `.ogg` 造成連線堆積。
  - 清理 40 個零引用孤兒檔（39 個 `.glb` 共 `16.45 MB` ＋ 1 張未引用 `stone_detail_2k_hra.webp`），全數備份於 `f090_tripo_studio_raw\v51_pr_cleanup_backup\`；期間實機攔截到 `terrain-collision.js` 動態模板字串拼接引用之 5 張貼圖（`cobble_2k_hra.webp`、`snow_2k_hra.webp`、`mud_2k_{diff,nor,hra}.webp`）並已立即原檔復原。
  - `engine/glb-batch-spawner.js` `cacheKey` 升版至 `v22`，補齊 `isLampCageAsset` 豁免白霜與 `F090_GH_` 發光上限保護。

### 2026-12-20（v5.3）｜遺漏燈具與城門花窗收口、西門斜坡燈柱升級及天幕巨鐘硬表面母件化
- **立面燈具與雙塔城門收口（Blender 5.3 `/blender-hard-surface-glb` v2.0 Route A，`dSz/dCt/dMinZ = 0.00000`）**：
  - `f090_alpine_house_d.glb`（`1,303.7 KB`）：移除原偏移門燈，依實測牆面座標重釘 3D 鍛鐵暖琥珀門燈貼合石砌外牆。
  - `f090_cozy_festive_arch.glb`（`523.4 KB`）：重鑄橫樑下懸掛之 3 盞大吊燈為銳利 3D 黑鐵框＋火焰橙漸層玻璃；同步修正 `world/town-cozy-dressing.js` 原先被 `SHARED_WINTER_PACK_FILES` 導向共用包的 3 條路徑（`festive_arch`、`wood_signpost_lantern`、`garland_pillar`），確保在零改動 `docs/shared/winter-christmas-pack/` 前提下實機正確載入新版資產，並保留中空拱門碰撞殼掛接。
  - `f090_guild_banner_pole.glb`（`379.1 KB`）：補齊旗桿頂端 3D 鍛鐵小燈，維持旗布無誤發光。
  - `f090_south_vestibule_gate.glb`（`1,937.6 KB`）：升級正面 3 盞大壁燈與左右 2 扇老虎窗為 3D 鍛鐵框＋火焰橙漸層玻璃。
  - `f090_north_gatehouse.glb`（`2,657.8 KB`）：補齊 4 面共 34 扇花窗（含尖拱箭窗）與拱洞內 2 盞大吊燈，並於 `engine/glb-batch-spawner.js` 排除 `north_gatehouse` 與 `city_wall_tower` 於像素抓色 `isF090WindowedBuilding` 外。
  - `f090_west_split_ramp_3b.glb`（`759.2 KB`）：6 座矮石燈柱統一改接 `foundry_forge_glass_grad.png` ＋ `2×2` 鍛鐵十字框；另同步完成 `f090_cozy_garland_pillar.glb`（`507.0 KB`）、`f090_cozy_wood_signpost_lantern.glb`（`375.8 KB`）及未掛接之本地備用燈 `f090_lamp_single.glb`（`364.2 KB`）升級。
  - `engine/glb-batch-spawner.js` `cacheKey` 升版至 `v23`，並於 `isF090BlenderProp` 明確排除 `f090_cozy_*` 防止誤換 Tripo 貼圖。
- **天幕巨鐘與張力錨墩硬表面母件化（`world/ceiling-megaclock.js` ＋ `models/megaclock/f090_*.glb`）**：
  - 導入 5 件硬表面精雕 `.glb` 母件（全部通過 `verify_and_export_glb.py --roundtrip-check`，`dimErr = 0.0 mm`、`part_gaps = 0.0 mm`、`zero_length_normal_faces = 0`、`0 Draco`）：
    - `f090_megaclock_gear_master.glb`（`12,976 tris`，`0.90 MB`）：工字鋼雙翼緣＋內外雙齒圈，實例化 22 顆巨輪。
    - `f090_megaclock_pendulum.glb`（`7,056 tris`，`0.50 MB`）：`125.00 m` 四柱 X 桁架巨擺＋`Ø37m` 螺栓擺錘＋`38 Hz` 冰藍諧振環（最低點維持 `Y = 80.50 m`）。
    - `f090_ceiling_rib_pillar.glb`（`2,272 tris`，`0.16 MB`）：外環 8 座八肋抱箍通天巨柱。
    - `f090_tension_anchor_base.glb`（`1,776 tris`，`0.13 MB`）：修正雙花籃套筒軸向對齊與 bevel 後頂高補償至精確 `22.000 m`，深埋 `-8.5 m` 消除荒原斜坡浮空白方塊。
    - `f090_twisted_steel_cable.glb`（`4,396 tris`，`0.30 MB`）：6 股螺旋絞股鋼纜＋H 型抱箍夾具，於 `ceiling-megaclock.js` 改以 `THREE.InstancedMesh` 批次提交 4 條鋼纜全部節段（2 Draw Calls，替代原本約 152 個獨立克隆網格）。

### 2026-12-21（v5.4）｜《蒼穹古紀・渾天星殿巨構 (v2.0)》2K 渾天蝕刻貼圖池與巨型絞盤鎖鏈升級
- **共享 2K 渾天儀深蝕刻 PBR 貼圖池（`textures/megaclock/*.webp`，共 12 張）**：
  - 導入 `astrolabe_rim`、`vault_starchart`、`temple_relief` 三套 `2048×2048` 貼圖（`diff/nor/rough/emit`），自動釋放 GLB 內嵌小圖並共用材質池。
  - 將超過 `500 KB` PR 紅線的 2 張法線貼圖無損觀感壓縮回紅線內：`f090_astrolabe_rim_2k_nor.webp`（`792.6 → 471.6 KB`，`q=80`）、`f090_vault_starchart_2k_nor.webp`（`512.3 → 414.3 KB`，`q=86`），全數維持 `2048×2048`。
- **6 件硬表面雕花母件全數通過 Round-Trip Audit（`dimErr = 0.0 mm`、`part_gaps = 0.0 mm`、`zero_length_normal_faces = 0`、`0 Draco`）**：
  - `f090_megaclock_gear_master.glb`（`18,168 tris` / `2.37 MB`）：哥德開叉 Y 型鏤空輻條＋極座標環向蝕刻輪圈。
  - `f090_megaclock_pendulum.glb`（`8,232 tris` / `1.70 MB`）：`Ø37m` 極座標星盤擺錘＋3D 八芒星象浮雕指針（最低點嚴守 `Y = 80.50 m`）。
  - `f090_ceiling_rib_pillar.glb`（`4,960 tris` / `2.17 MB`）：八束簇柱＋6 道冰藍刻度符文抱箍＋傘狀尖拱柱頭；於 `world/ceiling-megaclock.js` 新增 16 道弧形穹頂主拱肋與 8 道跨柱哥德尖拱門廊（`mergeGeometries` 合併為單一 Draw Call）。
  - `f090_tension_anchor_base.glb`（`7,828 tris` / `2.38 MB`）：深埋 `-8.5 m` 星芒浮雕雙翼石座 × 雙排 36 齒 `Ø15.6m` 巨型張力齒輪絞盤；修正 post-bevel 頂高補償至精確 `23.500 m`。
  - `f090_anchor_chain_seg.glb`（`6,396 tris` / `1.53 MB`）＋ `f090_twisted_steel_cable.glb`（`5,844 tris` / `1.50 MB`）：下段 `60m` 立體交扣鍛鐵巨鏈＋八芒星刺抱箍，上段銜接冷銀金屬材質（`F090_Shared_ColdSteel_Cable`）6 股螺旋絞股鋼纜，並於 `ceiling-megaclock.js` 改採雙 `THREE.InstancedMesh` 批次渲染（`~4` Draw Calls 替代約 `150+` 獨立克隆網格）。

### 2026-12-21（v5.5）｜1–89 層同軸萬家燈火深淵、高山雪線外環與破口染金流雲（`world/lower-89-abyss.js`）
- **獨立深淵模組掛接（`main.js` 三行整合，零 `.bak` 殘留）**：
  - 部署 12 張 `2048×2048` 2K WebP 貼圖至 `textures/abyss/`（超紅線的 `f090_abyss_ring_snowline_2k_diff.webp` 已壓縮至紅線內：`607.9 → 429.8 KB`，`q=82`）。
  - 建置並通過 3 件硬表面母件 Round-Trip Audit（`models/abyss/f090_*.glb`，`dimErr = 0.0 mm`、`part_gaps = 0.0 mm`、`zero_length_normal_faces = 0`、`0 Draco`）：`f090_f89_rim_bastion_seg.glb`（`1,496 tris` / `1.66 MB`）、`f090_f89_snow_town_cluster.glb`（`1,224 tris` / `1.64 MB`）、`f090_abyss_support_strut.glb`（`3,360 tris` / `0.26 MB`）。
  - 全套 7 層同軸正圓錐深淵環（`Y = -195m .. -2240m`）、外環暗鋼護壁／覆雪屋群／跨層斜撐桁架巨柱（全部 `InstancedMesh`）、`22,000` 顆 GPU 星火點陣＋西南 `250°` 運補微光軌及雙層破口流雲合計僅增加約 `14` Draw Calls（出生點 `788 → 802`），並內建主線任務平滑熄燈接口 `setQuestLightsEnabled(boolean)` 與前 6 幀舊版佔位自動隱藏器。

### 2026-12-21（v5.6）｜1–89 層實心巨塔軀幹與幽暗夜藍雪城（`lower-89-abyss.js` v3.0）
- **根治 v2 中空透天、白底座麻將屋與雪頂黑斑（舊 v2 資產封存至倉外 `v56_lower89_v2_backup\`）**：
  - 部署 14 張 `2048×2048` v3 貼圖至 `textures/abyss/`（全部 `≤ 173 KB`，遠低於 `500 KB` 紅線）。
  - 建置並通過 4 件超輕量零倒角遠景母件 Round-Trip Audit（`models/abyss/f090_v3_*.glb`，`dimErr = 0.0 mm`、`part_gaps = 0.0 mm`、`zero_length_normal_faces = 0`、`0 Draco`）：`f090_v3_gothic_trunk_wall.glb`（`348 tris` / `0.49 MB`）、`f090_v3_curtain_bastion_wall.glb`（`84 tris` / `0.91 MB`）、`f090_v3_town_block_snow.glb`（`216 tris` / `0.80 MB`）、`f090_v3_town_block_slate.glb`（`196 tris` / `0.92 MB`）。
  - 全面升級為實心圓盤（世界公尺 UV 零拉伸）＋實心哥德盲拱巨塔壁＋實心外城巨垣＋深靛藍下半球天幕碗；自訂 `Under-Slab Umbrella Shadow` 着色器阻絕直射強光，拔除方形白底座並以暗石板／夜藍覆雪混排鋪滿約 `4,600` 棟遠景建築，搭配 `30,000` 顆純 3D 星火點陣與雙層破口夜雲。
- **並發整合修正**：排查發現平行會話更新 `winterAudio.setTimePreset` 時覆寫了 `main.js` 的 3 行掛接；已完整保留 `winterAudio` 新邏輯並補回 `buildLower89StarlightAbyss` 掛接與每幀 `update`。
- **v3.1 Z-Fight 熱修復（`world/lower-89-abyss.js`，原版備份於倉外 `v56_lower89_v30_backup\`）**：`createSolidBackingCylinder` 改 `openEnded = true` 並內退 `-0.85m`、`matDarkBasalt` 開啟 `polygonOffset (2, 2)`、屋群地基下沉改 `-1.50 * syVal`（`≥ 0.65m` 深埋）、`camera.far` 收緊至 `5400` 並延長舊佔位掃除至 `36` 幀（每 `6` 幀掃一次）。

### 2026-12-21（v5.7）｜獨立 224 檔本地空間音效引擎升級與寫實混音收斂（`engine/winter-audio.js`）
- **ElevenLabs 224 檔音場庫部署（`audio/sfx/` ＋ `manifest.json`）**：
  - 全程以環境變數金鑰呼叫 REST API（零寫死、零洩漏），轉碼輸出 `60` 個音效池、共 `224` 個 `libvorbis` `.ogg`（實測總體積 `10.59 MB`，`manifest.json` `17,008 bytes`）；`starter` 帳號批量生成消耗 `11,599` credits，餘額 **`28,116`** credits。
  - 重骰厚實鍛鐵版 `foundry_anvil_01` 與低沉溫泉水泡版 `bathhouse_steam_01`；其餘分組：`foley`（64）、`town`（54）、`outskirts`（42）、`ambient`（42）、`ui`（22）。
- **核心引擎架構（`engine/winter-audio.js`，`58,181 bytes`）與 `main.js` 整合**：
  - 100% 改讀本地 `../audio/sfx/manifest.json` 並內建預設索引（Tick-0 零漏拍），完全解除對 `floor-001/audio/sfx/global/` 的跨層依賴。
  - `fetch` 與解碼分離（Fast-Lane `14` ＋ 懶載入 `4`），改用 `OfflineAudioContext`＋`3500ms` timeout 防止無頭瀏覽器掛起；內建 `MAX_CACHED_BUFFERS = 96` LRU 快取與 Shuffle Bag 跨輪防連播。
  - `main.js` 移除舊版 WebAudio 合成 38Hz 心跳改由 `winterAudio.triggerPendulumBeat()` 驅動，`winterAudio.setTimePreset()` 改邊緣觸發（`lastSyncedPhaseId`），並與 `buildLower89StarlightAbyss` 掛接並行共存。
- **寫實混音收斂（`1A + 2A + 3C + 4C`，未使用 `.ogg` 保留於磁碟供後續 NPC 階段啟用）**：
  - **地表腳步（`1A`）**：石板／街道／廣場統一映射至 `step_marble`（停用 `step_stone`）；雪地停用 `step_ice` 並改用 `step_snow_deep` 搭配 `1650 Hz` 低通（`Q=0.52`）與 `0.84–0.90x` 微降音高；收緊木棧台／鋼格柵感應半徑。
  - **純物理空間源（`2A`）**：關閉全部隨機微事件（含 `micro_snow_dog`）與無人作業音效（打鐵／風箱／淬火／空酒館／礦場／鐘樓等），僅保留 `16` 處可見純物理設施並收窄至 `15–25m`（`smoothstep` 漸入杜絕穿牆突兀）。
  - **動作防誤判（`3C`）**：裝備摩擦／跳躍／落地壓至 `30%` 音量，嚴格綁定 `Space` 起跳意圖與陡降坡比門檻防斜坡誤播，移除 `ui_hover` 並為 `sys_teleport` 補 `0.65s` 防重入鎖。
  - **環境床退居 BGM 背後（`4C`）**：四時段風場、極光底吟、巨輪轉動（限 `Y ≥ 23m` 或 `Z ≤ 310m`）與 `38Hz` 巨擺音整體乘 `0.40x`（壓低 `60%`），讓位給 3 首 D 小調城鎮組曲。

### 2026-12-21（v5.8 預備模組與 Boss Gate 1 封板）｜活城環境漫步、去公式化五類現場互動與《凜冬時獄王》雙路線拆件藍圖
- **城鎮環境路人與巡邏守衛自動漫步模組（`gameplay/town-ambient-life.js`，`0 KB` 新增模型體積）**：
  - 100% 複用主倉 `docs/shared/models/npcs/` 6 款現成衛兵、前衛騎士、鐵匠、斥候與商販 `.glb` 及 `rig-loader.js` 自動綁骨器，按 `config/world-data.js` 真實座標鋪設 7 條廣場與主街巡行路線。
  - 每幀經 `collisionWorld.sampleFloorY` 貼合斜坡與階梯（防浮空／陷雪），內建 `165m` 視距剔除（`0` 新增 `PointLight`），支援 `[P]` 熱鍵一鍵開關（持久化於 `localStorage` `f090.ambient.life.v1`）與完整 `dispose()` 卸載接口。
- **地標互動銘牌「去公式化」五分類重構（`gameplay/landmark-inspect.js`，複用 `S14` `docs/shared/interact/target.js`）**：
  - 淘汰早期千篇一律的「五感描寫＋木牌引號金句」導覽公式，將全城 15 座地標與城外 5 處奇觀拆分為五種截然不同的敘事型態：**（A）真實碑刻與留信**（全城僅託付迴廊、觀景台青銅牌、招募公告牆、北門警告牌 4 處保留引號原句）、**（B）純動態無聲瞬間留白**（鑄鐘坊等待第 12 秒共振落錘、浴場門外冰爪靴、壯行酒空碗、劍前孤營無折返靴印）、**（C）攻略組硬核冷數據／貨單／沙盤標記**（鐘樓 `68.2 kPa` 儀表、倉棧火印貨單、總部紅蠟黑旗）、**（D）高寒生活煙火切片**（麵包塞護甲取暖、結冰斜石板試鞋齒）與**（E）巨構物理聲景**。
- **守層 Boss《凜冬時獄王・克羅諾斯巨像》`/blender-hard-surface-glb` v2.0 Gate 1 三件式雙路線藍圖定案**：
  - 跳出舊文字草稿限制，鎖定第 90 層核心視覺支柱（**齒輪 × 冬日 × 威猛 × 時間**），產出標準無鏡像空手 A-pose 正／右／背三視圖與獨立硬表面雙層背齒輪＋刻度鐘擺巨斧白底正交藍圖，並輸出 `specs/f090_boss_kronos_character_spec.json`、`specs/f090_boss_back_gear_halo_parts.json` 與 `specs/f090_boss_pendulum_greataxe_parts.json`。

---

## 三、核心架構決策（ADR）

- **ADR-01｜全面 2K WebP PBR ＋ 嚴禁 Draco 壓縮**：共用 `glb-rig-loader.js` 未掛載 `DRACOLoader`，全線 `.glb` 強制 `export_draco_mesh_compression_enable=False`，單檔上限 `2.90 MB`。
- **ADR-02｜AI 轉 3D 防糊與 UV 焊接**：建築一樓採實心外牆＋凸雕盲拱避免深度空洞融化；減面前統一執行 `remove_doubles(dist=1e-5 * max_dim)` 保留 UV 完整性。
- **ADR-03｜純幾何碰撞殼與雙 BVH**：大型地標與建築掛載獨立 `*_col.glb`（`≤ 24,000 tris`）；`terrain-collision.js` 拆出角色物理 `bvh` 與排除小道具之鏡頭白名單 `cameraBvh`。
- **ADR-04｜動態真物理 `PointLight` 池（上限 12 盞）＋ Shader 近似 PBR 遠景高光**：以動態吸附池避免 `NUM_POINT_LIGHTS` 暴增拖垮 FPS，並搭配 `uTownAoMap.g` 與法線點積高光維持遠景一致質感。
- **ADR-05｜主倉共用包零複製與 Floor 090 獨立音場庫**：46 件冬日道具路由至 `docs/shared/winter-christmas-pack/`；音效自 `v5.7` 起改由 Floor 090 專屬 `audio/sfx/`（`224` 檔、`10.59 MB`、`manifest.json`）與 `engine/winter-audio.js` 本地載入，零觸碰 `docs/demos/floor-001/`。
- **ADR-06｜3D 立體花窗＋遠景 `_lod.glb` 色溫統一管線**：已升級 3D 花窗之主建築排除於貼圖像素自發光遮罩 `autoWindowEmissive` 外；遠景 `_lod.glb` 則統一改寫為深紅琥珀至火焰橙漸層，消除貼圖雜訊與遠近色溫斷層。

- **ADR-07｜守層 Boss《凜冬時獄王》Route B ＋ Route A 三件式拆件防融化與實機雙齒輪反轉架構**：
  - **問題根因**：若將背負雙層鏤空大齒輪與長柄巨斧直接畫入 Tripo v3 角色三視圖，（1）多視角 SDF 重建會將鏤空輪輻與齒槽融化黏死於背部毛皮披肩與頭盔後腦；（2）蒙皮自動權重會令金屬背齒輪隨肩臂揮動產生橡膠拉伸變形，且長柄武器極易彎曲。
  - **工程解法**：嚴格依 `/blender-hard-surface-glb` v2.0 拆為三顆獨立 `.glb`：① 本體 `f090_boss_kronos_body.glb`（**Route B**，空手 `45°` A-pose、白毛披肩收束於肩胛上方留出腋下淨空與背部六角插槽、`EMIT` 烘焙、零跨部件權重平滑、`≤ 4` 骨骼權重／頂點）；② 背負雙層星晷齒輪 `f090_boss_back_gear_halo.glb`（**Route A** 純 Python `bpy`/`bmesh` 數學建模，剛性掛載於 `mixamorig:Spine2` 的 `socket_back_halo`，內含獨立子節點 `GearRing_Outer` 與 `GearRing_Inner` 供 Three.js 每幀正反向獨立旋轉與發條倒轉蓄力演出，零蒙皮變形）；③ 刻度鐘擺巨斧 `f090_boss_pendulum_greataxe.glb`（**Route A** 純 Python 直軸建模，剛性掛載於 `mixamorig:RightHand` 的 `socket_hand_R`）。

---

## 四、配樂設計與空間音場迭代紀錄（`engine/bgm-player.js`）

- **關聯區域**：Floor 090 南緣主城日常漫遊與正南外懸觀景長廊（俯瞰下方 89 層燈海與雲海）。
- **生成模型與規格**：Google Lyria 3 純器樂生成，三首各約 180 秒（合計約 9 分鐘不重複城鎮聲景），轉碼為 `libvorbis -q:a 3` 44.1 kHz `.ogg`。

### 設計哲學與樂器選型
作為攻略組進入最後 10 層前的高海拔嚴冬主城，配樂刻意捨棄滿編交響轟炸與電子合成音，改以**低調耐聽的背景優先原則**——不喧賓奪主，為 `winter-audio.js` 的三材質腳步聲（雪／石／大理石）與鍛造打鐵、浴場蒸氣等 3D 環境音效保留充足動態餘裕。

音色借鑑《Valheim》北歐原木室內樂美學，以**原木吉他、北歐古提琴／溫暖擦弦樂、獨奏大提琴與極輕微手鼓／刷鼓**搭配**高空寒風環境長音 Pad**，對應城內深核桃木樑、暖窗琥珀光與低溫峽谷的物理對比，並在溫暖避風港氣質中透過小調和聲潛藏一絲戰前暗湧。

### 原型盲測與兩次關鍵調校突破
1. **階段一（4 組 30 秒 A/B 盲測）**：基準組（原木室內樂＋D 小調寒風 Pad）在冷暖平衡與物理質感上勝出；「極暖偏悲慢板」、「冷冽強鼓昂揚」及「豎琴／音樂盒奇幻編制」均因情緒偏離或過度童話化而淘汰。
2. **階段二踩坑 A —「30 秒前奏陷阱」與中段高潮膨脹**：將 30 秒原型擴展為 180 秒完整版時，因提示詞包含 `Epic` 等詞彙，模型在拉長曲長後自動套用電影預告片三幕劇結構推起中段激昂高潮。移除所有戲劇推進詞彙並強制鎖定「平緩動態上限、無突兀高潮（No dramatic swells）」後修正。
3. **階段二踩坑 B —「拍速 vs 音符密度」錯覺**：調降 BPM 後吉他仍顯急促，根因在於 `Fingerpicked / Arpeggios` 指令會促使演奏填入連續滾動分解和弦。改寫為「極慢速單音與長延音和弦、音符間留出自然餘韻消散停頓」後，成功取得從容的漫步呼吸感。

### 三首同調無縫組曲規格（`audio/bgm/`）
| 檔名 | 曲名 | 調性與接點設計 | 轉檔體積 |
| --- | --- | --- | --- |
| `hearthside_vigil.ogg` | Hearthside Vigil | D 小調，首尾去打擊樂收束於環境長音 Pad 與自然消散吉他和弦 | `1.88 MB`（PR #701 合規壓縮） |
| `before_the_first_snow.ogg` | Before the First Snow | 同上（D 小調無縫互接規格） | `1.87 MB`（PR #701 合規壓縮） |
| `before_the_deep_snow.ogg` | Before the Deep Snow | 同上（D 小調無縫互接規格） | `1.88 MB`（PR #701 合規壓縮） |

實機端 `engine/bgm-player.js` 採雙 `HTMLAudioElement` 交替串流播放、Fisher–Yates 洗牌防連播與 **2.5 秒等功率（`sin / cos`）首尾 Crossfade**，預設混音基準增益 `0.34`，並連動 SAO 系統選單音量條與 `visibilitychange` 背景暫停。

---

## 五、驗證與 PR 前檢查狀態（嚴格維持未 commit）

- **JS 語法**：`main.js`、`engine/winter-audio.js`、`engine/bgm-player.js`、`engine/glb-batch-spawner.js`、`engine/terrain-collision.js`、`world/town-and-corridors.js`、`world/town-cozy-dressing.js`、`world/hero-south-overlook.js`、`world/outskirts-and-boss.js`、`world/ceiling-megaclock.js`、`world/lower-89-abyss.js` 均通過 `node --check`。
- **倉儲自動化校驗**：`validate_floors.py`、`validate_demos.py`（v5.7 複驗 PASS）、`validate_integration.py`、`audit_pr_glbs.py`（確認 `TOTAL_GLB=178 / DRACO_COUNT=0 / OVERSIZE_GT_2.90MB=0 / FOUR_K_FILES=0`）與 `audit_refs_and_orphans.py`（`MISSING_REFS=0 / DUPES=0`）。
- **實機渲染、效能與音訊稽核**：
  - 視覺（v5.6 4 張同機位對照，另 v3.1 熱修復已部署通過語法檢查、依指示免重拍）：`0 Console Errors / 0 HTTP ≥ 400`；出生點 **`FPS: 114 / Draw Calls: 804 / Tris: 11,506.0k / BVH: 1,190.5k tris`**；觀景台外緣 **`FPS: 165 / Draw Calls: 88`**；第 89 層近檢 **`FPS: 161 / Draw Calls: 112`**；高空斜俯視 **`FPS: 110 / Draw Calls: 644`**。
  - 音訊（v5.7 總台核對雜湊與資源＋無頭 Edge CDP 報告）：`engine/winter-audio.js`（`58,181 B`, SHA-256 `846FC750...4B6D`）、`manifest.json`（`17,008 B`, `60` 池 / `224` `.ogg` / `10.59 MB`）全數相符，`main.js`（`28,216 B`）同時保留 `winterAudio` 與 `buildLower89StarlightAbyss` 掛接；CDP 實測 `0 Console Errors / 0 Page Errors / 0 HTTP ≥ 400`、`manifest.json` 與 `33` 個 `.ogg` 回傳 `HTTP 200`（`0` 請求停用池 `step_stone / step_ice / micro_snow_dog / foundry_anvil`）。
  - 紅線目錄：`docs/demos/floor-001/`、`docs/shared/winter-christmas-pack/` 維持零修改；`audio/bgm/` 本輪零觸碰；原始備份全數保留於倉外 `f090_tripo_studio_raw\`。
