# 🛠️ 2026–2027 頂級 Web 3D 遊戲引擎、百層多風格共創與 SAO 特效開發手冊

> AI 開發樓層前先查 [共用系統接入索引](systems/integration/README.md)。新增共用系統時同步登記適用條件、來源與驗法。

> **給全球不同風格的開源創作者與 AI 程式代理（Claude Code / Codex / Gemini / Cursor）的零歧義技術憲章。 驗證基準：2026 年 12 月最新生產環境標準（Three.js `r187` / WebGPU 四大瀏覽器原生普及 / Rapier3D WASM）。** 本手冊所有套件名稱、API 簽名、著色器節點與生命週期均已對照最新官方遷移指南逐項核驗，確保 **第 1–99 層純單機多流派創作（零伺服器負擔、支援 AI 攻略夥伴 `Switch!`）** 與 **唯獨第 100 層（紅玉宮）**全球玩家共同進入 皆可由 AI 代理與人類開發者零報錯直接實作！

---

## 0. 🤖 AI 程式代理必讀：7 條防幻覺執行護欄（`Three.js r187` 嚴格驗證版）

**AI 代理常因預訓練語料滯後而寫出舊版 Three.js 或錯誤的 WebGPU 代碼。在編寫任何樓層代碼前，必須逐條執行以下 7** 項硬性契約：

1. **單機與聯機邊界鐵律（嚴禁過度設計）**：
  - **第 1～99 層（`floor-001` 至 `floor-099`）為 100% 純本地單機體驗（搭配 AI 隊友）**：嚴禁引入任何 WebSocket、網路同步封包或後端伺服器依賴！確保 GitHub Pages 靜態託管秒開即玩。
  - **唯獨第 100 層（`floor-100`）**開放全球玩家進入：僅在 `floor-100` 實裝輕量邊緣分片房間同步（詳見第 8.2 節）。
2. **Three.js `r181–r187` 破壞性變更防呆清單（AI 寫錯必崩點！）**：
  - 匯入路徑隔離：若採用現代 WebGPU + TSL 管線，核心類別必須統一 `import * as THREE from 'three/webgpu'`，節點函數統一 `import { ... } from 'three/tsl'`，**嚴禁在同一模組混用 `'three'` 與 `'three/webgpu'`**！
  - 異步初始化：`renderAsync()` 與 `computeAsync()` 已於 `r181` 正式棄用！請使用 `await renderer.init()` 完成 GPU 設備交握，或直接使用 `renderer.setAnimationLoop(animate)`（內部自動等待初始化完成）。
  - 計時器與防穿模：`THREE.Clock` 已於 `r183` 棄用！必須改用 `const timer = new THREE.Timer()`，每幀開頭呼叫 `timer.update(timestamp)`，**且取得幀間隔時必須加上硬上限 `const dt = Math.min(timer.getDelta(), 0.05)`（防止玩家切換瀏覽器分頁回來時 `dt` 暴增導致角色直接穿過地板掉出世界！）。**
  - 後處理管線：舊版 `EffectComposer` 僅支援 WebGL，在 `WebGPURenderer` 上執行必報錯！且 `PostProcessing` 已於 `r183` 正式更名為 **`THREE.RenderPipeline`**（搭配 `pass(scene, camera)` 與 `'three/addons/tsl/display/BloomNode.js'`）。
  - **陰影枚舉差異（`r186` 重大變更）**：在 `WebGPURenderer` 下，`THREE.PCFSoftShadowMap` 已於 `r186` 移除，請統一設為 **`THREE.PCFShadowMap`**（在 WebGPU 中預設即為軟陰影）；僅在純原生 `WebGLRenderer`（流派一）下使用 `THREE.PCFSoftShadowMap`。
  - **預乘 Alpha 保護（`r185` 變更）**：`WebGPURenderer` 調整了透明混合機制，**所有樓層必須顯式設定不透明的 `scene.background = new THREE.Color(...)` 或 `renderer.setClearColor(hex, 1.0)`，防止高光與半透明雲霧邊緣發灰。**
3. **TSL** 節點材質覆蓋陷阱：
  - 在 `MeshStandardNodeMaterial` 上，`mat.colorNode` 預設為 `null`！若要為已有 `map` 貼圖或 `color` 的材質疊加風化效果，**必須從 `'three/tsl'` 匯入 `materialColor`（若開啟頂點色則再乘上 `vertexColor()`）**作為基底，切勿直接賦值覆蓋導致貼圖消失！
  - 對帶骨骼動畫的角色或 Boss（`SkinnedMesh`）編寫頂點變形（如多邊形碎裂消散）時，原始幾何頂點使用 `positionGeometry`，蒙皮後局部空間使用 `positionLocal`。
4. 物理尺規與克制色板統一：
  - 全塔強制鎖定 **`1 Unit = 1 Meter`**（人眼高度 1.62 m、標準門高 2.4 m）。
  - 漫反射基礎色嚴禁出現 `#000000` 純黑與 `#FFFFFF` 純白（強制收斂在 `#14161A` 至 `#EBE7DF` 之間），徹底消除廉價曝光塑膠感。
5. 色彩空間與高分屏頻寬鎖定：
  - 所有程序化雜訊圖、法線圖、粗糙度圖與高度場貼圖，**必須設定 `tex.colorSpace = THREE.NoColorSpace`**；僅漫反射彩色貼圖設為 `THREE.SRGBColorSpace`。
  - 像素比強制鎖定 `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.55))`（行動端上限 1.25）。
6. **`BatchedMesh`** 幾何屬性對齊鐵律：
  - 使用 `THREE.BatchedMesh` 合併異構建築塊時，**第一個加入 `addGeometry()` 的幾何體決定整批 Buffer 佈局**！所有子幾何體必須具備完全一致的屬性集（如皆含 `position`、`normal`、`uv` 且皆有 `index`），**且實例變換矩陣嚴禁包含負數縮放（Negative Scale，否則法線翻轉且剔除失效）。**
7. **顯存與 WASM 線性記憶體雙重零洩漏（VRAM & WASM Hygiene）**：
  - 樓層 `dispose()` 卸載時，除遍歷釋放所有 `BufferGeometry`、`Material`、`Texture` 與 `RenderTarget` 外，若該層載入了 `Rapier3D` 物理世界或 `recast-navigation` 導航網格，**必須顯式呼叫 `physicsWorld.free()` 與 `navMesh.destroy()`**（JS 垃圾回收器不會自動回收 WASM 堆記憶體！）。

---

## 1. 🎮 原著流程還原：第 1 層怎麼玩到第 100 層？

嚴格還原《刀劍神域》原著（無魔法、無固定職業綁定、純靠裝備重量與技能槽流派決定戰鬥風格）：

```text
[登入起點之鎮 F001] --> 初始 Lv.1 / 亞麻衣 / 500 Col / 新手鐵劍（100% 本地 IndexedDB 存檔）
        |
        +-- 1. 安全圈主城（NPC 商店買趁手冷兵器 / 情報商買地圖 / 體驗各層作者獨特城鎮風貌）
        +-- 2. 野外生態區（依 environment.yaml 真實風速/地形刷怪、練熟練度解鎖劍技）
        +-- 3. 前線聚落（強化武器、買回復/解毒結晶、整備 AI 攻略夥伴 Switch 戰術）
        +-- 4. 迷宮塔 -> 推開青銅巨門擊破守層 Boss
                     |
                     v
        [激活第 N+1 層轉移門（Teleport Gate）]
        > 執行 dispose() 釋放當前層顯存與 WASM 記憶體 -> 播放空間傳送特效 -> 按需載入第 N+1 層！
                     |
                     v （一路單機突破第 1~99 層後）
        [推開第 100 層・紅玉宮巨門（Global Finale Sanctuary）]
        > 校驗本地通關憑證 -> 接入全球終局邊緣房間 -> 與世界各地抵達第 100 層的真實玩家同屏相見！
```

---

## 2. 🏆 2026.12–2027 頂級 Web 3D 技術底座與「百層多風格作者」適配架構

**百層共創要讓前端極客、3D 建模美術、遊戲機制工程師、獨立敘事作者與各類 AI 代理**都能無痛上手，技術棧既不能寫得含糊籠統，也不能強迫所有樓層塞入笨重的依賴。

以下將全站架構拆解為 **「十層全維度模組化技術底座」**，每一層均提供 **🟢 輕量零負擔檔（Tier L） / 🔵 標準均衡檔（Tier M） / 🟣 大型重裝檔（Tier H）** 三種明確方案、精確 NPM 套件版本與體積開銷，作者可像組裝裝備一樣按需取用：

---

### 2.1 十層全維度模組化技術底座（按需取用，絕不強迫捆綁）

#### 2.1.1 十層技術底座深度規格與「輕／中／重」三檔選型總表

| **層級與職責** | **🟢 Tier L：輕量極簡檔**<br>***(零建置／風景小鎮首選)*** | **🔵 Tier M：標準均衡檔**<br>***(主題城鎮／探索戰鬥推薦)*** | **🟣 Tier H：大型重裝檔**<br>***(硬核迷宮／巨型 Boss 戰)*** | **關鍵工程避坑與選型鐵律** |
| --- | --- | --- | --- | --- |
| **L1.** 工程與模組載入<br>*(Build & Delivery)* | **原生 HTML + `<script type="importmap">`**<br>零 Node.js 建置，`npx serve` 直接跑（額外體積 `0 KB`） | **Vite 6 + Vanilla TypeScript 5.7**<br>支援熱更新與 YAML 型別檢查，編譯出靜態 ESM | **Vite 6 + TS 5.7 + Web Worker** 分離打包<br>將導航網格生成與 BVH 建樹移入背景執行緒 | 無論是否使用 Vite，最終產物都必須能作為純靜態檔案在 `docs/demos/floor-XXX/` 下獨立開啟，不依賴後端 Node 服務。 |
| **L2. 3D** 渲染核心與著色器<br>*(Renderer & Shader)* | **`three@0.187.0` (`WebGLRenderer`) + 原生 GLSL / `onBeforeCompile`**<br>同步啟動零等待、極致相容 | **`three@0.187.0` (`WebGPURenderer`) + `TSL`**<br>JS/TS 強型別寫節點，自動雙編譯 WGSL 與 GLSL 回退 | **`WebGPURenderer` + `TSL` + GPU Compute (`compute()`)**<br>支援 `instancedArray` 驅動十萬級粒子、風場草海與碎裂物理 | AI 寫 TSL 準確率遠高於手拼百行 GLSL 字串；但若作者已精通原生 WebGL2 Shader（如第 41 層），完全保留自由使用權。 |
| **L3.** 接觸陰影與電影調色<br>*(Post-Processing)* | **單通道 `4x MSAA` + 14-Tap 深度接觸陰影 + 1/4 黃金角 Bloom**<br>複用 `floor-041/lighting.js`（僅 121 行） | **`THREE.RenderPipeline` + `pass()` + `bloom()` + 自訂色彩曲線 Node**<br>標準 WebGPU 節點後處理 | **`RenderPipeline` + `ao()` (`GTAONode`) + `bloom()` +** 動態曝光適應<br>支援進出幽暗迷宮平滑測光 | **嚴禁在 WebGL2 使用舊版 `GTAOPass`**（部分 Windows 顯卡必白屏）；WebGPU 嚴禁使用 `EffectComposer`。 |
| **L4.** 合批與空間加速樹<br>*(Batching & Spatial)* | **`THREE.InstancedMesh` + 手工區塊分桶（32m/56m）**<br>上千個花盆燈籠合併為數個 Draw Call | **`InstancedMesh` + `THREE.BatchedMesh`**<br>合併幾十種不同形狀但共用風化材質的城堡拱門石柱 | **`InstancedMesh` + `BatchedMesh` + `three-mesh-bvh@0.8+`**<br>建立百萬面靜態場景 BVH 加速樹（查詢 <0.1 ms） | `InstancedMesh` 擺完必呼叫 `.computeBoundingSphere()`；`BatchedMesh` 嚴禁傳入含負數縮放（`scale < 0`）的矩陣。 |
| **L5.** 物理模擬與角色移動<br>*(Physics & Controller)* | **2D 解析式高度函數 `surfaceY(x, z)` + AABB** 圓柱阻擋<br>零外部庫（`0 KB`），適合平坦海岸與廣場 | **`three-mesh-bvh` 膠囊體滑動碰撞（Capsule Shapecast）**<br>約 `35 KB`，完美支援任意斜坡、拱橋與多層石梯行走 | **`@dimforge/rapier3d-compat@0.14+` (WASM)**<br>約 `650 KB` gzip，支援刀劍掃掠碰撞、冰面低摩擦、強風推力與自動跨階 | **看風景的樓層千萬不要強塞 Rapier3D！只有需要真實物理機關、擊退、拋射物或複雜迷宮戰鬥時才掛載 Tier H。** |
| **L6. 3D 資產、**骨骼與壓縮<br>*(Assets, Rig & KTX2)* | **100% JS 截面掃掠建模 + 離屏 `Canvas 2D`** 手繪貼圖<br>零 `.glb` 網路請求，首屏毫秒級秒開 | **複用倉庫共用 CC0 PBR 貼圖 + 輕量 11 骨載入器 (`glb-rig-loader.js`)**<br>零重複二進位檔，即插即用 | **Blender 5.1 / `Hunyuan3D 2.1` → Mixamo 65 骨 → `@gltf-transform/cli` (`Meshopt` + `KTX2`)** | 任何超過 `1 MB` 的外部 `.glb` 入庫前，**強制執行 `Meshopt` 幾何壓縮與 `KTX2`** 紋理壓縮（顯存佔用直降 75%）。 |
| **L7. 尋路、AI** 與狀態架構<br>*(NavMesh, FSM & ECS)* | **路點巡邏（Waypoints）+** 正弦差速微動態<br>驅動電車、風車、貓咪與城鎮散步居民（`0 KB`） | **輕量有限狀態機（FSM）+ 2D 向量場避障 +** 本地仇恨表<br>驅動開闊場地刷怪與基礎 Boss 戰 | **`@recast-navigation/three` (WASM) + `Miniplex@2.0` ECS +** 行為樹<br>支援多層立體迷宮樓梯尋路與高智商 `Switch!` 夥伴協同 | `Miniplex` 僅 `4 KB` 且完全符合直覺 TS 物件型別，讓 AI 代理編寫「中毒／灼傷／硬直／仇恨」系統時零耦合不亂套。 |
| **L8. SAO 懸浮 UI** 與敘事層<br>*(Diegetic UI & YAML)* | **原生 HTML/CSS 毛玻璃覆蓋層 + `link-start-login.js`**<br>輕量快捷鍵提示、地點導覽按鈕與日暮切換 | **Web Components / Vanilla TS + `js-yaml`** 解析器<br>直接讀取 `npcs/*.md` 與 `quests.yaml` 渲染分支對話窗與商店 | **SAO 3D 空間全息環形選單 + GPU CSS Transform 戰鬥 HUD**<br>60Hz 零重排血條、Boss 多管血槽、負重裝備紙娃娃與傷害跳字 | **鐵律：嚴禁用 React/Vue 的普通 State 以 60Hz 更新血條或準星座標！** 每幀變動的 UI 必須直接操作 DOM `style.transform` 或走 WebGL Sprite。 |
| **L9.** 空間聲學與合成音訊<br>*(Spatial WebAudio)* | **免音檔 `Web Audio API`** 程序化聲景合成<br>用濾波白噪音與正弦泛音合成海浪、山風、風鈴與鐘聲（`0 KB`） | **程序化環境音 + `PannerNode ('HRTF')` 3D 空間音源 + 精簡 `.ogg`**<br>鐵匠打鐵聲、噴泉水聲隨玩家走近與轉頭真實定位 | **完整動態聲學引擎（依 `environment.yaml` 自動切換殘響／低通濾波／Boss 轉階段無縫混音）** | 瀏覽器禁止未互動自動播音，必須綁定在 `link-start-login.js` 點擊確認或首次按鍵事件中執行 `audioCtx.resume()`。 |
| **L10. 存檔與第 100** 層終局層<br>*(Storage & F100 Sync)* | **`localStorage` / 共用 `IndexedDB`** 輕量封裝<br>跨樓層記憶玩家暱稱、畫質檔位與造訪打卡紀錄 | **完整 `IndexedDB` (`idb-keyval` `1 KB`) 對接 `save-schema.json`**<br>持久化等級、Col、武器耐久、已解鎖轉移門與 `.sao.json` 匯出 | **【唯獨 `floor-100` 啟用】Cloudflare Durable Objects / PartyKit + `24-Byte`** 二進位同步 | **第 1～99 層嚴禁引入任何 L10 網路同步庫！** 第 100 層斷網時亦必須自動退回本地「離線星光殘影」單機模式。 |

---

#### 2.1.2 開箱即用工程配置：零建置 `ImportMap`、Vite `package.json` 與 `.glb` 壓縮解碼鏈

為了讓所有開發者與 AI 不用自己猜測 CDN 路徑或轉碼器寫法，請直接複製以下經過驗證的標準配置：

**① 零建置極簡派專用：單檔 `index.html` 標準 `<script type="importmap">`（雙擊本地靜態伺服器秒跑）**

```html
<!-- 放入 docs/demos/floor-XXX/index.html 的 <head> 內，無需 npm install 即可使用全部核心能力 -->
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
    "three/webgpu": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.webgpu.js",
    "three/tsl": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.tsl.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/",
    "three-mesh-bvh": "https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.8.3/build/index.module.js",
    "@dimforge/rapier3d-compat": "https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.14.0/rapier.es.js",
    "js-yaml": "https://cdn.jsdelivr.net/npm/js-yaml@4.1.0/dist/js-yaml.mjs",
    "idb-keyval": "https://cdn.jsdelivr.net/npm/idb-keyval@6.2.1/dist/index.js"
  }
}
</script>
```

**② 大型工程與硬核戰鬥派專用：標準 `package.json` 依賴清單（Vite + TypeScript）**

```json
{
  "dependencies": {
    "three": "0.187.0",
    "three-mesh-bvh": "^0.8.3",
    "@dimforge/rapier3d-compat": "^0.14.0",
    "@recast-navigation/core": "^0.38.0",
    "@recast-navigation/three": "^0.38.0",
    "@recast-navigation/wasm": "^0.38.0",
    "miniplex": "^2.0.0",
    "js-yaml": "^4.1.0",
    "idb-keyval": "^6.2.1"
  },
  "devDependencies": {
    "@types/three": "0.187.0",
    "@types/js-yaml": "^4.0.9",
    "@gltf-transform/cli": "^4.2.0",
    "typescript": "^5.7.2",
    "vite": "^6.2.0"
  }
}
```

**③ 3D 美術建模派必備：`.glb` 一鍵壓縮 CLI 指令與 `GLTFLoader + Meshopt + KTX2`** 標準載入器

- 入庫前終端機一鍵壓縮指令（自動合併網格、執行 `Meshopt` 頂點壓縮與 `KTX2` GPU 紋理壓縮，將 `40 MB` 原始模型壓至 `3 MB` 內）：

```bash
npx @gltf-transform/cli optimize raw-model.glb optimized.glb --compress meshopt --texture-compress ktx2
```

- 運行時全相容載入代碼（注意：在 `WebGPURenderer` 下必須在 `await renderer.init()` 完成後呼叫 `detectSupport(renderer)`）：

```ts
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export function createAincradAssetLoader(renderer: { init?: () => Promise<void> }) {
  const ktx2Loader = new KTX2Loader()
    .setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/basis/')
    .detectSupport(renderer as never); // 請確保此前已執行完 await renderer.init()

  const gltfLoader = new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .setKTX2Loader(ktx2Loader);

  return {
    gltfLoader,
    disposeLoader: () => ktx2Loader.dispose(),
  };
}
```

---

#### 2.1.3 五類不同樓層「按需配裝單」（Loadout Matrix — 絕不載入多餘肥大套件！）

開工前請先對照你要做的樓層定位，只勾選對應檔位，死守首屏載入速度：

| **樓層設計定位** | **L1 工程** | **L2 渲染** | **L3 後處理** | **L4 合批/BVH** | **L5 物理控制** | **L6 資產管線** | **L7 尋路/ECS** | **L8 UI/敘事** | **L9 音訊** | **L10 存檔/終局** | **預估首屏代碼總量 *(Gzip)*** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **① 休閒觀光風景／**海岸小鎮層<br>*(如 F041 白貓海岸、F022 湖畔)* | 🟢 L | 🟢 L / 🔵 M | 🟢 L | 🟢 L | 🟢 L | 🟢 L | 🟢 L | 🟢 L | 🟢 L | 🟢 L | **`~180 KB`** *(閃電秒開)* |
| **② 宏偉建築搭景／**人文主城層<br>*(如 F001 起點之鎮、F050 鋼鐵都)* | 🟢 L / 🔵 M | 🔵 M | 🔵 M | 🔵 M / 🟣 H | 🔵 M *(BVH)* | 🔵 M / 🟣 H | 🟢 L | 🔵 M | 🔵 M | 🔵 M | **`~240 KB`** + 按需 `.glb` |
| **③ 野外生態刷怪／**天氣環境層<br>*(如 F003 迷霧森、F008 冰風原)* | 🔵 M | 🔵 M / 🟣 H | 🔵 M | 🟣 H | 🔵 M / 🟣 H | 🔵 M | 🔵 M | 🔵 M | 🟣 H | 🔵 M | **`~320 KB`** |
| **④ 迷宮機關＋守層 Boss** 死鬥層<br>*(如 F025、F075 骸骨獵殺者)* | 🔵 M / 🟣 H | 🟣 H | 🟣 H | 🟣 H | 🟣 H *(Rapier)* | 🟣 H | 🟣 H *(Recast)* | 🟣 H | 🟣 H | 🔵 M *(單機)* | **`~950 KB`** *(含物理與導航 WASM)* |
| **⑤ 第 100 層・**紅玉宮全球終局聖殿<br>*(全塔唯一開放全球玩家同屏層)* | 🟣 H | 🟣 H | 🟣 H | 🟣 H | 🔵 M *(BVH)* | 🟣 H | 🟢 L | 🟣 H | 🟣 H | **🟣 H *(Edge 同屏)*** | **`~310 KB`** + 輕量同步流 |

---

### 2.2 四大創作者流派選型指南（請依個人專長與樓層定位選擇）

#### 🎨 流派一：【純代碼程序化極客派】（Zero-Asset Procedural Artisans）

- 標竿範例：`docs/demos/floor-041/`（永夏海岸與白貓小鎮）、`docs/demos/floor-080/`（雲層穿破點）。
- 技術特徵：採用 **配裝單 ①**，零 Vite 建置步驟（原生 `<script type="importmap">` 直接載入）、零外部 `.glb` 資產。所有橋樑桁架、波浪條紋遮陽棚、石板裂紋與馬賽克圓盤皆由截面掃掠函數、頂點色明暗倍率（`[0.64, 0.84, 1.06, 0.97]`）與離屏 `1536px / 2048px` Canvas 2D 程式手繪生成，數百 KB 純代碼即可跑出劇場版畫質。

#### 🏛️ 流派二：【3D 場景美術與 AI 資產搭景派】（Modular `.glb` & Environment Artists）

- 適用場景：哥德式黑鐵巨城、繁複浮雕地下神殿、巨龍骸骨荒原、異域主題城鎮。
- 技術特徵：採用 **配裝單 ②**，使用 Blender 或 AI 3D 工具生成高精度模組化構件，經 `gltf-transform` 壓縮為 `Meshopt + KTX2` `.glb`。載入後統一呼叫下方 **2.4** 節通用風化包裝函數 注入世界座標顆粒與牆根潮氣（徹底解決外部 AI 模型過於乾淨或色調割裂的通病！），並用 `BatchedMesh` 合批將整座主城壓在 <120 Draw Calls。

#### ⚔️ 流派三：【硬核動作戰鬥與物理機關派】（WebGPU + TSL + Rapier3D Action Engineers）

- 適用場景：守層 Boss 死鬥殿堂、強風懸崖索橋、滑溜冰晶迷宮、重力移動浮石塔。
- 技術特徵：採用 **配裝單 ④**，以 `TypeScript + Vite + Three.js WebGPURenderer (r187)` 為核心，搭配 `Rapier3D` 的 `KinematicCharacterController` 與武器每幀掃掠檢測（Sweep Test），結合 TSL 編寫劍技光軌、WebGPU Compute 彈反物理火花、Boss 紅光 Fresnel 前搖與多邊形碎裂消散。

#### 🌿 流派四：【敘事人文與生活感生態派】（Living Town & Narrative Creators）

- 適用場景：森林精靈村落、溫泉休養鎮、鍛造師工坊街、音樂鐘樓廣場、湖畔牧場層。
- 技術特徵：採用 **配裝單 ① 或 ②**，複用 `glb-rig-loader.js`（11 骨真實膝蓋彎曲步態）放入巡邏衛兵與城鎮居民，搭配貓咪、風車、水車或有軌電車等差速微動態，以平滑的 `uDusk` Uniform 實現零點光源開銷的萬家燈火夜景，並透過 `js-yaml` 對接 `npcs/*.md` 支線事件。

---

### 2.3 五大不同地貌樓層「一眼驚豔」專屬渲染技術配方表

| **樓層地貌主題** | **代表樓層** | **核心著色器與環境配方（AI 可直接照此規格編寫 Shader）** |
| --- | --- | --- |
| **🏖️ 海岸／水都／**運河湖泊層 | F004、F022、F041 | 1. 按需雙平面裁剪反射：`640x360` 海面鏡像 + `512x288` 濕地微倒影（利用 `clippingPlanes` 渲染翻轉相機，相機靜止時直接複用上一幀貼圖省算力，反射 Pass 自動隱藏細碎小物）。<br>2. **五合一海水片元 Shader**：海底礁石白沙視差折射 + 3×3 矩陣迭代 **3D 動態焦散（Caustics）** + 菲涅爾波紋 + SDF 解析式橋墩水面半影與拍岸白浪泡沫 + 遠景陽光星芒（Sun Glitter）。 |
| **🌲 迷霧森林／巨樹／**毒沼層 | F003、F009、F014 | 1. **球面化法線樹冠 +** 風場草海：將樹冠葉片團塊的頂點法線自樹冠中心向外球面化映射（`normalize(pos - canopyCenter)`），徹底消除插片樹葉的黑硬背光面；數萬株 `InstancedMesh` 草葉由 `uGlobalWind` 正弦波驅動。<br>2. **可撥開 FBM 體積迷霧 +** 軟邊丁達爾光束：將玩家與火把世界座標傳入霧氣 Shader 實現揮劍局部驅霧；林間斜切光束面片使用深度差軟粒子淡出（Soft Particles）消除地面硬切線。 |
| **🏰 哥德巨城／黑鐵迷宮／**石殿層 | F001、F025、F075 | 1. **`BatchedMesh` 巨構合批 + 14-Tap** 冷色接觸陰影：強化石磚深縫與浮雕柱礎的冷冽雕刻感。<br>2. 零點光源成本的百支火把暖光池：全場最多僅放 **4** 盞真實投射陰影點光源（給主角或 Boss 周圍），遠處長廊數十支火把統一用 `InstancedMesh` 搖曳火苗面片 + 材質 Shader 內按座標距離指數衰減的暖橙漫射光注入。 |
| **❄️ 極寒冰川／水晶洞窟／**強風層 | F008、F047、F055 | 1. **切線空間視差內裂紋 + 逆光透射（近似 SSS）**：利用視線向量偏移（`viewDirTS.xy * height * scale`）在單層冰面內畫出深邃立體冰裂層；逆光處疊加 `pow(clamp(dot(viewDir, -lightDir), 0.0, 1.0), 3.0)` 呈現翡翠冰藍透光。<br>2. 暴風雪物理聯動：實例化斜飛雪花粒子 + `Rapier3D` 地面低摩擦（`friction: 0.08`）+ 角色披風劇烈風偏。 |
| **☁️ 浮空雲海／熔岩深淵／**高層遺跡 | F080、F091、F099 | 1. **半解析度步進體積雲海／**熱浪折射：在 1/2 解析度離屏緩衝執行輕量 Raymarching 雲海或岩漿上方空氣熱扭曲，再雙線性上採樣與深度緩衝合成，穩守 60 FPS。<br>2. **雙層滾動岩漿裂縫 +** 曝光自適應：黑曜石地面疊加滾動雜訊自發光脈絡觸發柔光溢散；進出刺眼雲端與幽暗神殿時 0.8 s 平滑調節曝光度。 |

---

### 2.4 經官方 API 驗證的「四大核心標準代碼模板」（AI 可零修改直接複用）

#### 模板一：標準樓層插拔介面與 `WebGPURenderer + RenderPipeline + Timer` 啟動骨架（`r187` 驗證通過）

```ts
import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

export interface AincradFloorContext {
  canvas: HTMLCanvasElement;
  qualityTier: 'ultra' | 'high' | 'performance';
  playerSave: Record<string, unknown>;
  onUnlockNextFloor?: (nextFloor: number) => void;
}

export async function createWebGPUFloorEngine(ctx: AincradFloorContext) {
  const renderer = new THREE.WebGPURenderer({ canvas: ctx.canvas, antialias: true });
  const maxDpr = ctx.qualityTier === 'performance' ? 1.0 : ctx.qualityTier === 'high' ? 1.35 : 1.55;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);

  // r186+ 鐵律：WebGPURenderer 下使用 PCFShadowMap（預設即為軟陰影，PCFSoftShadowMap 已移除！）
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  await renderer.init(); // r181+ 標準異步初始化（嚴禁呼叫已棄用的 renderAsync）

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9ec5e8); // r185+ 必設不透明背景，防預乘 Alpha 邊緣發灰
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 600);
  camera.position.set(0, 1.62, 6); // 1.62m 人眼高度

  // r183+ 標準節點後處理管線（取代舊版 WebGL 專用的 EffectComposer 與舊名 PostProcessing）
  const renderPipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const sceneColor = scenePass.getTextureNode('output');
  const bloomPass = bloom(sceneColor, 0.22, 0.45, 0.82); // strength, radius, threshold
  renderPipeline.outputNode = sceneColor.add(bloomPass);

  // r183+ 標準計時器（取代已棄用的 THREE.Clock）
  const timer = new THREE.Timer();

  function startLoop(onTick: (dt: number, elapsed: number) => void) {
    renderer.setAnimationLoop((timestamp) => {
      timer.update(timestamp);
      const dt = Math.min(timer.getDelta(), 0.05); // 強制鎖定 50ms 上限，防切分頁物理穿模！
      onTick(dt, timer.getElapsed());
      renderPipeline.render();
    });
  }

  function disposeEngine() {
    renderer.setAnimationLoop(null);
    renderPipeline.dispose();
    renderer.dispose();
  }

  return { renderer, scene, camera, renderPipeline, startLoop, disposeEngine };
}
```

#### 模板二：【TSL 現代派與 `.glb` 建模派】通用世界座標風化與暖光池材質包裝器（已修復 `materialColor` 覆蓋問題！）

```ts
import * as THREE from 'three/webgpu';
import {
  materialColor, vertexColor, texture, positionWorld,
  float, vec2, vec3, smoothstep, mix, exp, length, uniform
} from 'three/tsl';

export function upgradeToAincradNodeMaterial(
  baseColorOrMap: THREE.ColorRepresentation | THREE.Texture,
  sharedNoiseTex: THREE.Texture,
  useVertexColors = false
) {
  sharedNoiseTex.wrapS = sharedNoiseTex.wrapT = THREE.RepeatWrapping;
  sharedNoiseTex.colorSpace = THREE.NoColorSpace; // 鐵律：雜訊圖嚴禁走 sRGB！

  const uDusk = uniform(0.0); // 0.0 = 白晝, 1.0 = 黃昏/夜晚點燈
  const uWarmCenter = uniform(new THREE.Vector3(0, 2.2, -5.0));

  const mat = new THREE.MeshStandardNodeMaterial({
    vertexColors: useVertexColors,
    roughness: 0.82,
    metalness: 0.05,
  });

  if (baseColorOrMap instanceof THREE.Texture) {
    baseColorOrMap.colorSpace = THREE.SRGBColorSpace;
    mat.map = baseColorOrMap;
  } else {
    mat.color = new THREE.Color(baseColorOrMap);
  }

  // 關鍵修正：使用 TSL 內建 materialColor（自動融合 mat.color * mat.map）與 vertexColor()，絕不抹除原貼圖！
  const baseAlbedo = useVertexColors ? materialColor.mul(vertexColor()) : materialColor;

  // 世界座標採樣：複製擺放 500 個相同建築模組，每一塊的表面斑駁紋理皆獨一無二
  const uvWorld = vec2(
    positionWorld.x.add(positionWorld.z.mul(0.47)),
    positionWorld.y.add(positionWorld.z.mul(0.37))
  );
  const grain = texture(sharedNoiseTex, uvWorld.mul(0.69)).g.sub(0.5);

  // 離地 0.02m ~ 1.20m 自動疊加海風潮氣與青苔暗沉，讓模型瞬間「貼地生根」
  const damp = float(1.0).sub(smoothstep(0.02, 1.2, positionWorld.y));
  const patina = float(1.0).add(grain.mul(0.32)).mul(mix(1.0, 0.66, damp.mul(0.5)));

  mat.colorNode = baseAlbedo.mul(patina);

  // 零點光源成本的日暮暖光池：取代幾十盞消耗巨大的 PointLight
  const warmPool = exp(length(positionWorld.sub(uWarmCenter)).mul(-0.38));
  mat.emissiveNode = baseAlbedo.mul(vec3(1.0, 0.46, 0.16)).mul(warmPool).mul(uDusk).mul(0.65);

  return { material: mat, uDusk, uWarmCenter };
}
```

#### 模板三：【原生 WebGL 2 零建置極簡派】全相容材質注入器（完整支援 `Mesh` + `InstancedMesh` + `BatchedMesh`）

```js
export function injectWorldPatinaGLSL(material, sharedNoiseTex, duskUniform = { value: 0.0 }, cacheTag = 'v1') {
  sharedNoiseTex.wrapS = sharedNoiseTex.wrapT = THREE.RepeatWrapping;
  sharedNoiseTex.colorSpace = THREE.NoColorSpace;

  // 必設獨立快取鍵，防止與場景內未注入此邏輯的普通材質發生 WebGLProgram 快取衝突！
  material.customProgramCacheKey = () => `aincrad-world-patina-${cacheTag}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: sharedNoiseTex };
    shader.uniforms.uDusk = duskUniform;

    shader.vertexShader = 'varying vec3 vWorldPos;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       vec4 aincradWorldPos = vec4(transformed, 1.0);
       #ifdef USE_BATCHING
         aincradWorldPos = batchingMatrix * aincradWorldPos;
       #endif
       #ifdef USE_INSTANCING
         aincradWorldPos = instanceMatrix * aincradWorldPos;
       #endif
       vWorldPos = (modelMatrix * aincradWorldPos).xyz;`
    );

    shader.fragmentShader =
      'uniform sampler2D uNoise; uniform float uDusk; varying vec3 vWorldPos;\n' +
      shader.fragmentShader
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          vec2 uvW = vec2(vWorldPos.x + 0.47 * vWorldPos.z, vWorldPos.y + 0.37 * vWorldPos.z);
          float grain = texture2D(uNoise, uvW * 0.69).g - 0.5;
          float damp = 1.0 - smoothstep(0.02, 1.2, vWorldPos.y);
          diffuseColor.rgb *= (1.0 + grain * 0.32) * mix(1.0, 0.66, damp * 0.5);
        `)
        .replace('#include <opaque_fragment>', `
          float warmPool = exp(-0.38 * length(vWorldPos - vec3(0.0, 2.2, -5.0)));
          outgoingLight += diffuseColor.rgb * vec3(1.0, 0.46, 0.16) * warmPool * uDusk;
          #include <opaque_fragment>
        `);
  };
  return material;
}
```

#### 模板四：`BatchedMesh` 巨城合批與 `Rapier3D` 固定步長物理／顯存釋放標準範式

```ts
import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';

// A. 將不同形狀但同材質的建築模組（拱門、石柱、城牆）合併為 1 個 Draw Call
export function buildBatchedArchitecture(
  uniqueGeos: THREE.BufferGeometry[],
  placements: Array<{ geoIndex: number; matrix: THREE.Matrix4; tint?: THREE.Color }>,
  sharedMaterial: THREE.Material
) {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of uniqueGeos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const batched = new THREE.BatchedMesh(placements.length, totalVerts, totalIndices, sharedMaterial);
  batched.perObjectFrustumCulled = true; // 自動剔除視野外的單棟建築
  batched.castShadow = true;
  batched.receiveShadow = true;

  const geoIds = uniqueGeos.map((g) => batched.addGeometry(g));
  for (const item of placements) {
    // 注意：item.matrix 嚴禁含有負數 scale（如 scale.x = -1），對稱建築請預先烘焙鏡像幾何體
    const instId = batched.addInstance(geoIds[item.geoIndex]);
    batched.setMatrixAt(instId, item.matrix);
    if (item.tint) batched.setColorAt(instId, item.tint);
  }
  return batched;
}

// B. Rapier3D WASM 初始化、固定步長步進與換層強制釋放範式（戰鬥迷宮層專用）
export async function createAincradPhysics(groundFriction = 0.75) {
  await RAPIER.init(); // 必須先完成 WASM 模組載入
  const world = new RAPIER.World({ x: 0.0, y: -9.81, z: 0.0 });
  const characterController = world.createCharacterController(0.02); // 2cm 防卡牆皮膚間隙
  characterController.enableAutostep(0.38, 0.25, true); // 自動跨上 <= 38cm 的迷宮石階！
  characterController.enableSnapToGround(0.4); // 下坡緊貼地面不飄浮

  let accumulator = 0;
  const FIXED_STEP = 1 / 60;

  function stepPhysics(dt: number) {
    accumulator += dt;
    while (accumulator >= FIXED_STEP) {
      world.timestep = FIXED_STEP;
      world.step();
      accumulator -= FIXED_STEP;
    }
  }

  function disposePhysics() {
    world.removeCharacterController(characterController);
    world.free(); // 鐵律：換層時必須手動呼叫 .free() 釋放 WASM 線性記憶體！
  }

  return { RAPIER, world, characterController, groundFriction, stepPhysics, disposePhysics };
}
```

---

## 3. ✨ SAO 招牌「頂級視覺與打擊感特效」開發清單（戰鬥與互動標準件）

開發包含戰鬥、安全圈或結晶道具的樓層時，請按以下物理與著色器規格實裝 **12 大 SAO** 靈魂特效：

1. **劍技光軌（Sword Skill Ribbon Trail）**：每幀記錄劍柄與劍尖世界座標推入環形緩衝，以 Catmull-Rom 樣條插值生成平滑三角帶，開啟 Additive Blending 並將亮度設於 >1.2 觸發柔光 Bloom（單手直劍＝青藍／銀白、細劍＝櫻粉／金白、雙手重武＝琥珀／深紅）。
2. **打擊頓幀與鏡頭回饋（Hitstop + Micro Screen-Shake）**：劍技最後一擊命中或成功彈反（Parry）瞬間，將角色與受擊怪物的動畫時間倍率凍結 45–70 ms，疊加指數衰減鏡頭震動與受擊十字星芒。
3. **物理彈反火星（GPU Compute / Instanced Sparks）**：彈反成功時沿切線扇形噴發 150–300 顆受重力與地面高度反彈的速度拉絲火花，同步觸發金屬鏘鳴。
4. **SAO 標誌「多邊形碎裂消散」（Polygon Shatter Dissolve）**：怪物或 Boss HP 歸零時，將幾何體轉為非共享頂點（`toNonIndexed()`）或寫入每三角面中心屬性，在頂點階段沿面法線向外炸開旋轉並化為青白發光碎片向上漂浮消散。
5. **Boss 紅光前搖警告（Telegraph Rim Flash）**：嚴守秒殺技必有 ≥0.8 s 前搖鐵律，蓄力期間於 Boss 體表疊加高頻脈動的深紅 Fresnel 邊緣光與地面 SDF 危險範圍投影。
6. 環境全感官數據驅動渲染：直接讀取該層 `environment.yaml` 的正午色溫、風速範圍與霧氣濃度，動態驅動天穹散射、風場向量與體積霧衰減。
7. 電影級線性調色：結合 14-tap 深度接觸陰影、高光閾值柔光與 Hermite S 曲線對比增強，暗部注入極輕微空氣藍防止死黑。
8. **安全圈紫色六邊形防犯罪光牆（Safe Zone Hex Barrier）**：城鎮安全圈內揮刀砍向綠名角色時，於接觸點展開半透明紫色六邊形格網漣漪並強制彈開動作。
9. **結晶捏碎螺旋光粒（Crystal Shatter Aura）**：回復結晶（翠綠雙螺旋上升光帶）、解毒結晶（清紫擴散淨化環）、轉移結晶（湛藍垂直空間光柱）。
10. 異常狀態體表著色器：中毒（紫綠微氣泡邊緣霧）、麻痺（間歇淡黃電弧抽搐）、灼傷（暗紅上升餘燼）。
11. **`Switch!`** 切換殘影與氣流線：AI 夥伴響應 `Switch!` 交錯切入的 0.25 s 內，生成 2–3 具半透明青白 Fresnel 輪廓殘影。
12. 殘血瀕危心跳暗角：HP 跌破 20% 進入紅區時，螢幕四周浮現暗紅呼吸暗角並連動 Web Audio 低通濾波器壓低環境音高頻。

---

## 4. 💡 光影、IBL 環境反射與顯存效能硬預算（Lighting & VRAM Budget）

| **預算項目** | **2026.12 實戰標準** | **避坑與效能鐵律（確保所有樓層穩跑 60 FPS）** |
| --- | --- | --- |
| **環境反射（PMREM IBL）** | 利用 `PMREMGenerator` 從程序化天空球或共用 1K HDRI 生成環境貼圖 | 調整 `scene.environmentIntensity`（`r163+` 原生屬性）控制反射強度，讓鎧甲與鐵藝呈現真實冷暖天光反射。 |
| 分層陰影策略 | 城鎮／風景層設 `renderer.shadowMap.autoUpdate = false`（靜態 3072 px 陰影，僅切換日夜時置 `needsUpdate = true`）；大型野外戰鬥層用雙層 CSM（2048 px） | **靜態陰影直接省下 40%+ 每幀頂點渲染開銷！** 室內迷宮同屏最多 **4** 盞投射陰影點光源，遠處燈火一律走 Shader 暖光池 + `InstancedMesh` 光暈面片。 |
| 單層效能硬上限 | **風景城鎮層 Draw Calls** <120（大型戰鬥層 <150）、同屏活躍三角面 <120 萬、單層紋理顯存<180 MB | 所有 `InstancedMesh` 擺放完畢後必須呼叫 `.computeBoundingSphere()` 並設定 `matrixAutoUpdate = false`，否則視錐體剔除會失效或被錯誤裁切！ |

---

## 5. 🌫️ 環境微交互與布料風場（Dynamic Environment & Cloth）

- **全局風場向量（`uGlobalWind` Uniform）**：統一驅動草海波浪、城牆旗幟、差速擺動風鈴、落葉花瓣與角色披風下擺（`vUv.y` 權重頂點偏移）。
- **雨雪濕滑聯動（Dynamic Wetness）**：多雨或水畔樓層自動降低地面 `roughness` 並疊加同心圓雨滴漣漪法線，若掛載 `Rapier3D` 則同步調低地面摩擦係數。
- **地表軌跡緩衝（Trail Buffer）**：雪原、沙丘或泥地樓層可用一張跟隨主角移動的 512×512 離屏高度衰減貼圖，即時壓出隨時間緩慢癒合的腳印與滑步劍痕。

---

## 6. 🎥 鏡頭、鎖敵與類魂單機動作手感（Camera & Combat Feel）

1. **BVH 防穿牆與巨型 Boss** 動態拉遠鏡頭：
  - 利用 `three-mesh-bvh` 從玩家肩部向理想相機位置發射單條射線，遇牆壁石柱時在 0.08 s 內平滑前推防穿模。
  - 鎖定 10 m 以上巨型守層 Boss 時，相機距離依 Boss 包圍盒高度自動後拉並微幅上仰，確保高處巨劍前搖與腳下紅圈同時完整可見。
2. 動作手感兩條生死線：
  - **120 ms 輸入緩衝佇列（Input Buffer）**：翻滾或收招硬直結束前 120 ms 內的按鍵指令自動排入單槽佇列，硬直結束首幀立即觸發，徹底消除「吃按鍵」卡頓感。
  - **裝備負重分級無敵幀（Equip Load & i-Frames）**：輕裝大衣翻滾享有 0.33 s 無敵幀與極短後搖；重裝板甲翻滾沉重但舉盾格擋韌性消耗極低。

---

## 7. 🤖 單人模式靈魂：本地仇恨值表與 AI 攻略夥伴 `Switch!` 協同

第 1～99 層作為純單機體驗，透過高智商 AI 攻略夥伴完整重現原作前線攻略組的並肩作戰感：

- **本地動態仇恨表（Local Aggro Table）**：即時統計玩家與 AI 夥伴的劍技傷害、距離權重、盾擊挑釁與使用回復結晶引發的仇恨峰值，動態決定 Boss 鎖定目標。
- **`Switch!`** 自動救援與連攜行為樹：當玩家施放大型劍技陷入硬直發光（`Post-Motion Delay`）或 HP 跌破 45% 時，AI 夥伴透過 `recast-navigation` 尋路側翼切入、高喊 **`Switch!`** 強行拉走 Boss 仇恨，並在脫離斬擊扇面後為玩家投擲回復／解毒結晶。

---

## 8. 💾 本地單機存檔（F001–F099）與「第 100 層全球玩家同屏終局」專屬架構

### 8.1 第 1～99 層：純本地 `IndexedDB` 存檔與零重複資產紀律

- **統一存檔 Schema**：玩家等級、武器熟練度、Col、已解鎖轉移門與各層支線旗標統一遵循 `systems/save-schema.json`，儲存於瀏覽器本地 `IndexedDB` 並支援匯出／匯入 `.sao.json`。
- 雙重死亡模式：預設為「探索模式」（陣亡於本層轉移門復活，扣 10% Col 或 15% 耐久）；可選「硬核艾恩葛朗特一命模式」（陣亡永久封存存檔並刻入本地黑鐵宮紀念碑）。
- 零重複二進位鐵律：嚴禁在各樓層目錄重複提交相同貼圖或模型！共用 CC0 PBR 貼圖、KTX2 紋理與標準角色骨架統一以相對路徑引用 `../floor-001/textures/pbr/` 等共用目錄，UI 字串提供中英雙語鍵值（`name_zh` / `name_en`）。

---

### 8.2 👑 唯獨第 100 層（`floor-100` 紅玉宮）：全球玩家共同進入的終局聖殿架構

**第 1～99 層 100%** 離線單機即可通關；唯有推開最後第 100 層紅玉宮大門時，才啟動以下專為開源專案設計的**零閒置成本全球同屏架構：**

| **設計模組** | **第 100 層專屬技術方案** | **工程優勢與穩定性保障** |
| --- | --- | --- |
| **1.** 邊緣自動休眠分片房間 | **Cloudflare Workers + Durable Objects（或 PartyKit）WebSocket / WebTransport** | 無人時自動休眠零伺服器月費；全球玩家進入第 100 層時自動路由至 60–100 人上限的分片鏡像大廳（支援頻道切換與離線無縫降級）。 |
| **2. 極簡 `24-Byte`** 二進位同步包 | `ArrayBuffer(24)`：玩家短 ID（`Uint32`）+ 量化座標 `Int16`×3 + 朝向 `Uint16` + 武器與披風外觀 `Uint16`×2 + 動作狀態碼 `Uint8` + 時間戳 | 終局聖殿聚焦於「全球通關者集結、揮劍致敬、合影與銘刻榮耀」，無需昂貴的全物理伺服器回滾；每秒 10 Hz 廣播搭配客戶端 Hermite 插值即可讓跨洲同屏絲滑順暢。 |
| **3. 百人同屏分級渲染（Avatar LOD）** | **近景（<15 m）**：完整渲染骨骼裝備與披風動態<br>**遠景（≥15 m）**：自動收攏入單一 **`InstancedMesh` 頂點動畫替身 + 半透明 SAO** 綠名游標 | 即使 100 名全球玩家同時齊聚紅玉宮大階梯揮出劍技慶祝，總 Draw Calls 依然穩壓在 <130，筆電與手機穩跑 60 FPS！ |
| **4. 永恆「全球攻略組榮耀水晶碑」** | 本地 `.sao.json` 通關憑證校驗 + 邊緣 KV 持久化榜單 + 離線星光殘影回退 | 登頂玩家可將 ID、通關日期、主力武器流派與留言永久銘刻於大殿中央水晶碑；若玩家處於無網路環境，大殿會自動讀取靜態榮耀快照，將歷代通關者化作漫天星光殘影重現。 |

---

## 9. 🎮 跨端操控、手把雙馬達震動與 GPU 三檔自動畫質分級

<!-- ai_assisted: true · human_reviewed: false · RFC-0004 desktop migration -->
- **桌面鍵鼠現行預設不變**。WASD 移動、左鍵斬擊／蓄力劍技、右鍵彈反、Space 閃避、Q 呼叫 `Switch!`、Tab 鎖敵、F 捏結晶。新建與既有樓層均維持現行預設，保留既有操作相容性。
- **RFC-0004 候選鍵位，僅供選用試行**。有意試行的樓層可依 [S08](systems/integration/README.md) 接入[共用鍵鼠模組](docs/shared/desktop-input/README.md)。試行版探索與戰鬥共用[候選鍵表](rfcs/0004-unified-desktop-input.md#預設鍵位)，例如 F 互動、E 劍技、Q 爆發、Space 跳躍、Tab 輪盤。缺少對應能力時不得借鍵。新舊監聽互斥，保留原版供回退。
- **正式切換條件**。依 [#297 決議](https://github.com/waterdolphinkiller/sao-100-floors/issues/297)，先以隔離實機與真人盲測比較右鍵彈反和右鍵閃避／衝刺（後者須提供免開輪盤的即時彈反入口），並比較閃避 A 放開判定與 B 按下即閃。每項測試須達 10 次至少成功 9 次、零誤觸且不低於原版。通過測試並完成至少 72 小時的 Tier 4 公開討論、取得社群共識後，才可正式切換預設。
- **其他裝置**沿用原有支援。**Gamepad API 手把（彈反與 Boss 重踏觸發 `vibrationActuator.playEffect('dual-rumble', ...)` 雙馬達震動）** + 行動端自適應觸控。
- **GPU** 三檔自動分級：
  - **Ultra（獨顯 / Apple Silicon）**：`1.55x` DPR + 全解析度體積霧 + 14-tap Contact AO + 雙平面即時水體反射。
  - **High（主流筆電）**：`1.35x` DPR + 半解析度霧氣與反射緩衝 + 單層 2048 px 陰影 + 8-tap Contact AO。
  - **Performance（內顯 / 手機）**：`1.0x` DPR + 關閉平面反射改採環境球映射 + 大氣漸層取代步進體積雲，死守 60 FPS。

---

## 10. 🏆 本倉庫已實機驗證的「標竿級 Web 3D 實戰技術」（MIT 授權直接借鏡）

本倉庫第 41 層《永夏海岸與白貓小鎮》、第 1 層《起點之鎮》與第 80 層《雲層穿破點》已在瀏覽器實測跑滿 60 FPS，所有樓層作者皆可直接引用對應模組：

| **標竿技術** | **倉庫內參考原始碼路徑** | **為什麼強烈推薦借鏡（視覺＆效能雙贏關鍵）** |
| --- | --- | --- |
| **1. 單通道 4× MSAA 深度接觸陰影（Contact AO）＋ 1/4 解析度黃金角 Bloom ＋** 電影調色 | `docs/demos/floor-041/lighting.js`（121 行）<br>`docs/demos/floor-001/aincrad-lighting.js` | 避開原生 `GTAOPass` 在部分 Windows 顯卡白屏的陷阱！僅憑深度斜率差分自動重建法線，14-tap 螺旋採樣算出冷色偏接縫微陰影與高光保護柔光，讓建築與角色瞬間立體貼地。 |
| **2. 純程式截面掃掠建模 ＋ 頂點明暗梯度 ＋ 世界座標風化／**暖窗自發光 | `docs/demos/floor-041/harbour.js` | 零外部資產派首選！以 `strip()` / `panel()` 烘焙單一 `BufferGeometry`，柱面寫入頂點明暗倍率，注入世界座標雜訊風化與日暮暖窗漫射光，畫質細膩如劇場版動畫。 |
| **3. Canvas 2D 高清手繪貼圖 ＋ 微景觀空間分桶實例化（`batches` → `InstancedMesh`）** | `docs/demos/floor-041/world.js`<br>`docs/demos/floor-001/town-assets.js` | 將數千個咖啡杯、檸檬盆栽、條紋布棚、燈籠與鉚釘依距離自動減面並打包為極少數 `InstancedMesh`（附每實例色票微調），零卡頓撐起極高生活密度。 |
| **4. 全站零依賴「LINK START」**帳號登入過場模組 | `docs/shared/link-start-login.js` | 零外部依賴、不搶渲染上下文，3 行代碼即可接入五感校準、NerveGear 玻璃登入窗（跨層記憶本地玩家 ID）、彩虹光環潛行與樓層標題揭示。 |
| **5. 11 骨骼真實人體步態載入器 ＋ 零重複複用共用 CC0 PBR / HDRI** | `docs/demos/floor-001/glb-rig-loader.js`<br>`assets/README.md` | 內建 `MeshoptDecoder` 與 11 骨真實膝蓋彎曲鎖地步態；石材、木紋與晴空 HDRI 直接以相對路徑 `../floor-001/textures/pbr/` 複用。 |
| **6. 1.62 m 人眼高度英雄框景構圖進場 ＋ 日暮切換 ＋ 免音檔 WebAudio** 聲景 | `docs/demos/floor-041/index.html`<br>`docs/demos/floor-080/index.html` | 預設進場落在 1.62 m 人眼高度的街道或觀景台框景構圖（前景拱門框景＋中景地標＋微動態），搭配一鍵日暮切換與程序化海浪／強風聲景。 |
| **7. Web 3D 大型場景效能優化與 AI 轉 3D 避坑指南（1–100 層通用工程版）** | `docs/guides/web3d-optimization-guide.md` | 整理自 250 個 `.glb` 壓力測試的跨主題通用規範：6 層視距預算、移除 `transmission` 重繪、`uniform` 收斂與預傳貼圖根治轉視角凍結、貼圖分級控 VRAM、Chrome 4 大限制、`2K/4K` 雙檔策略、AI 轉 3D 防糊與 13 項速查表。 |

---

## 11. 🤖 給不同風格開發者的 AI 標準提示詞（直接複製餵給 AI 開工！）

### 11.1 提示詞 A：【純代碼程序化極客流】打造第 41 層級別零資產城鎮／風景層（1–99 層通用）

```text
請先完整閱讀 TECH_STACK_AND_ENGINE_MANUAL.md（特別是第 0 節防幻覺護欄、第 2.1.2 節零建置 ImportMap、第 2.1.3 節配裝單 ①、第 2.3 節對應地貌配方、第 2.4 節模板三與第 12 節自檢清單）以及 floors/floor-XXX/ 的所有規格檔（README.md, environment.yaml, art.md, audio.md），在 docs/demos/floor-XXX/ 建立一個純單機、零外部肥大資產、原生 ES Module 秒開即玩的電影級 3D 樓層世界：
1. 光影與調色：借鏡 docs/demos/floor-041/lighting.js 的單通道 4x MSAA 深度接觸陰影（14-tap Contact AO）＋1/4 解析度黃金角柔光 Bloom＋Hermite S 曲線防過曝調色；開啟靜態高清陰影（shadowMap.autoUpdate = false）並支援白晝／黃昏一鍵切換。
2. 程序化建築與風化質感：使用截面掃掠、頂點色立體明暗倍率與離屏 Canvas 2D 高清手繪貼圖；套用模板三 injectWorldPatinaGLSL（設妥 NoColorSpace 與 customProgramCacheKey）注入世界座標風化、牆根潮氣與零點光源黃昏暖光池，並實裝本層專屬地貌 Shader。
3. 微景觀與進場體驗：用批次收集器將上千個細節打包為 InstancedMesh（必呼叫 computeBoundingSphere 並關閉 matrixAutoUpdate）；加入至少 3 種差速微動態；接入 ../../shared/link-start-login.js，預設相機置於 1.62m 人眼英雄框景構圖。嚴禁引入任何多人聯機代碼，通過第 12 節全部 8 項驗證指標。
```

### 11.2 提示詞 B：【3D 美術與 `.glb` 模組搭景流】用外部模型與 `BatchedMesh` 打造宏偉奇幻層（1–99 層通用）

```text
請依據 TECH_STACK_AND_ENGINE_MANUAL.md（第 0 節 r187 護欄、第 2.1.2 節資產載入器、第 2.1.3 節配裝單 ② 與第 2.4 節模板一／二／四）及 floors/floor-XXX/ 規格檔，開發本層的純單機 3D 探索世界：
1. 資產載入與合批：使用第 2.1.2 節 createAincradAssetLoader（支援 Meshopt + KTX2 解碼）載入模組化 .glb 建築組件，按模板四規範對齊幾何屬性並合併入 THREE.BatchedMesh（嚴禁負數縮放矩陣），重複小物使用 InstancedMesh；基礎貼圖優先以相對路徑複用 ../floor-001/textures/pbr/ 共用 CC0 資產。
2. 畫風統一與去塑膠感：將外部模型材質套用模板二 upgradeToAincradNodeMaterial（基於 TSL materialColor 保留原貼圖並疊加世界座標風化、近地潮氣與日暮暖光池），搭配 RenderPipeline Bloom 與不透明背景色消除塑膠割裂感。
3. 碰撞與卸載：使用 three-mesh-bvh 膠囊體滑動碰撞實現斜坡石梯行走與鏡頭防穿牆；實裝完整 mount() 與 dispose() 並通過第 12 節顯存零洩漏檢查。
```

### 11.3 提示詞 C：【硬核類魂動作與迷宮 Boss 戰流】WebGPU + TSL + Rapier3D 單機共鬥層（1–99 層通用）

```text
請嚴格遵循 TECH_STACK_AND_ENGINE_MANUAL.md（第 0 節 Three.js r187 護欄、第 2.1.2 節標準依賴、第 2.1.3 節配裝單 ④、第 2.4 節模板一／四、第 3 節 SAO 特效清單與第 6–7 節單機戰鬥規範），結合 floors/floor-XXX/ 的 boss.md 與 environment.yaml，使用 TypeScript 開發本層的純單機 3D 迷宮與守層 Boss 戰模組（零網路聯機依賴）：
1. WebGPU 引擎與 TSL 特效：統一從 'three/webgpu' 與 'three/tsl' 匯入，使用 await renderer.init()、THREE.PCFShadowMap、THREE.Timer（dt 上限 0.05s）與 THREE.RenderPipeline；實裝 TSL 劍技 Catmull-Rom 光軌、45–70ms 彈反頓幀（Hitstop）+ 物理火花、Boss >= 0.8s 深紅 Fresnel 前搖警告，以及 HP 歸零時的 SAO 多邊形碎裂消散特效。
2. 物理、ECS 與單人 Switch! 夥伴：按模板四接入 @dimforge/rapier3d-compat 固定步長模擬、自動跨階角色控制器與武器掃掠碰撞；使用 Miniplex ECS 管理戰鬥狀態，搭配 @recast-navigation/three 導航網格與本地動態仇恨表驅動 AI 攻略夥伴，在玩家劍技硬直或殘血時自動衝鋒喊出 Switch! 拉走 Boss 仇恨並拋出回復結晶。
3. 60Hz 零重排 HUD、本地存檔與記憶體釋放：戰鬥血條使用原生 CSS Transform 驅動；通關狀態對接本地 IndexedDB（idb-keyval + save-schema.json）；dispose() 時必須同時釋放所有 GPU 資源、physicsWorld.free() 與導航網格記憶體。
```

### 11.4 提示詞 D：【第 100 層紅玉宮專屬】全球玩家共同進入的終局同屏聖殿（僅限 `floor-100`！）

```text
請依據 TECH_STACK_AND_ENGINE_MANUAL.md 第 2.1.3 節配裝單 ⑤、第 8.2 節「第 100 層紅玉宮全球玩家終局同屏架構」、第 0 節護欄與 floors/floor-100/ 規格檔，開發全塔唯一支援全球真實玩家共同進入的第 100 層終局大殿：
1. 輕量邊緣同步：實裝適配 Cloudflare Durable Objects / PartyKit 分片房間的 WebSocket / WebTransport 客戶端，收發 24-Byte ArrayBuffer 二進位狀態包（Uint32 短 ID、Int16 量化座標、朝向、外觀武器 ID、致敬／觀景動作碼）並做 Hermite 平滑插值；無網路時自動無縫降級為離線星光殘影模式。
2. 百人同屏 60 FPS 渲染：對距離主角 15m 內的全球玩家渲染完整骨骼裝備與披風動態，15m 外的遠處玩家自動匯聚至單一 InstancedMesh 替身並顯示半透明 SAO 綠名游標，確保 100 人同屏時 Draw Calls < 130 且穩跑 60 FPS。
3. 全球攻略組榮耀石碑：於紅玉宮中央實裝可互動的「生命與通關水晶碑」，支援校驗本地 save-schema.json 通關憑證並銘刻玩家 ID、主力劍技流派與登頂留言。
```

---

## 12. ✅ 開發者與 AI 代理交付前「8 項零錯誤自檢清單」（Definition of Done）

AI 代理完成任何樓層代碼後，**必須逐一驗證以下 8 項客觀工程指標，全部通過方可提交 PR**：

1. **官方調試面板零報錯驗證（`r181+` 內建 Inspector）**：
  - 在開發模式下掛載 `import { Inspector } from 'three/addons/inspector/Inspector.js'; renderer.inspector = new Inspector();`，確認瀏覽器 Console 無任何 WGSL/GLSL 編譯錯誤、無棄用 API 警告（如 `Clock`、`PostProcessing`、`renderAsync`、`PCFSoftShadowMap` on WebGPU）。
2. **Draw Calls** 與幾何預算斷言：
  - 站在主城中央或 Boss 房全景視角檢查 `renderer.info.render.calls`：風景城鎮層必須 <120，大型戰鬥／第 100 層百人同屏必須 <150；`renderer.info.render.triangles` 必須 <1,200,000。
3. 色彩空間與曝光視覺檢查：
  - 確認所有雜訊貼圖 `texture.colorSpace === THREE.NoColorSpace`；切換白晝與黃昏模式時，陽光直曬的白牆細節清晰不死白，背光石縫具有冷色調立體接觸陰影。
4. **分頁切換防穿模測試（Tab-Switch Delta Test）**：
  - 角色行走或跳躍途中切換到其他瀏覽器分頁停留 5 秒再切回，確認因 `Math.min(timer.getDelta(), 0.05)` 與固定物理步長保護，角色絕不掉入地面以下或飛出邊界。
5. **`InstancedMesh` 與 `BatchedMesh`** 視錐剔除檢查：
  - 旋轉相機 360° 環視並走近建築角落，確認沒有物件在螢幕邊緣突然整批消失（已正確呼叫 `.computeBoundingSphere()`，且無負數縮放矩陣）。
6. **顯存與 WASM 往復掛載零洩漏測試（Mount → Dispose → Remount）**：
  - 連續執行「載入本樓層 → 呼叫 `dispose()` → 再次載入本樓層」3 次，檢查 `renderer.info.memory.geometries` 與 `renderer.info.memory.textures` 數值完全回落不累加，且 WASM 記憶體不增長。
7. 網路隔離合規檢查：
  - 若樓層編號為 `floor-001` 至 `floor-099`，斷開網路（本地提供依賴後）在靜態伺服器開啟頁面，確認 100% 功能（含登入過場、環境音效、AI 夥伴 `Switch!` 與存檔）正常運作，零外部聯機伺服器請求。
8. 版權與二進位體積合規：
  - 確認無重複複製共用貼圖檔案，超過 `1 MB` 的新增 `.glb` 已執行 `Meshopt + KTX2` 壓縮，所有新增程式碼符合 MIT 授權，無任何拆包侵權商業素材。

---

## 13. 📚 權威技術參考與版本驗證來源

- [Whitecat Coast • Floor 041](https://www.google.com/search?q=https%3A%2F%2Fwaterdolphinkiller.github.io%2Fsao-100-floors%2Fdemos%2Ffloor-041%2F)
- [State of Three.js 2026: ecosystem report and 2027 outlook](https://www.google.com/search?q=https%3A%2F%2Fthreejsresources.com%2Fstate-of-threejs)
- [The Complete Guide to Three.js Post-Processing in 2026](https://www.google.com/search?q=https%3A%2F%2Fthreejsroadmap.com%2Fblog%2Fthe-complete-guide-to-threejs-post-processing-in-2026)
- [Three.js WebGPU Post-Processing: RenderPipeline, Bloom, SSR, GTAO](https://www.google.com/search?q=https%3A%2F%2Fthreejsresources.com%2Fwebgpu%2Fpost-processing)
- [100 Three.js Tips That Actually Improve Performance (2026) - Utsubo](https://www.google.com/search?q=https%3A%2F%2Fwww.utsubo.com%2Fblog%2Fthreejs-best-practices-100-tips)
- [TSL – three.js docs](https://www.google.com/search?q=https%3A%2F%2Fthreejs.org%2Fdocs%2Fpages%2FTSL.html)
- [MeshStandardNodeMaterial – three.js docs](https://www.google.com/search?q=https%3A%2F%2Fthreejs.org%2Fdocs%2Fpages%2FMeshStandardNodeMaterial.html)
- [BatchedMesh – three.js docs](https://www.google.com/search?q=https%3A%2F%2Fthreejs.org%2Fdocs%2Fpages%2FBatchedMesh.html)
- [Migration Guide · mrdoob/three.js Wiki - GitHub](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fmrdoob%2Fthree.js%2Fwiki%2FMigration-Guide)
- [Getting started - Rapier.rs](https://www.google.com/search?q=https%3A%2F%2Frapier.rs%2Fdocs%2Fuser_guides%2Fjavascript%2Fgetting_started_js)
- [KinematicCharacterController \| @dimforge/rapier3d - Rapier.rs](https://www.google.com/search?q=https%3A%2F%2Frapier.rs%2Fjavascript3d%2Fclasses%2FKinematicCharacterController.html)
