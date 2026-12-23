# Web 3D 大型場景效能優化與 AI 轉 3D 避坑指南（SAO 100 通用無損架構版 v2.0）

> **適用範圍**：第 1～100 層所有 WebGL 2 / Three.js 3D 場景（立體城鎮、森林、荒漠、水域、地城、浮空遺蹟或 Boss 競技場皆適用）。
> **版本演進（v2.0）**：在 v1.0 基礎上，全面升級為**「獨顯零減面無損畫質優先 × 文書內顯動態包容」**架構——引入 `KTX2 (UASTC/ETC1S) + EXT_meshopt_compression` 無損顯存壓縮（`-94% VRAM`）、`queueMicrotask` 跨檔自動 `InstancedMesh` 合批、`256 KiB` 2.5D 四層防穿牆立體暖光場（`WorldWarmField`）＋ 4 盞零閃爍黏性真燈、色度感知防雪爆白 `HalfFloat` HDR Bloom，並於第五章補充目前仍在測試中的大型建築近景防模糊實驗方向。
> **互補實測索引（與 Discussion [#602](https://github.com/waterdolphinkiller/sao-100-floors/discussions/602) 雙向對照）**：本指南聚焦於**大型多資產場景的無損合批、顯存壓縮、立體暖光場、HDR 防爆白與 AI 轉 3D 構圖避坑**；關於底層渲染量測與行動端溫控規範，請同步參閱 Collaborator `@jeffery0103` 撰寫的[《網頁 3D 樓層效能實戰指南 #602》](https://github.com/waterdolphinkiller/sao-100-floors/discussions/602)：
> - **幀時間分位數與卡頓分級**：`p50 / p95` 統計、`createHitchMeter()`（`50 / 100 / 250 / 400 ms` 門檻）與 `PerformanceObserver('longtask')` 歸因（見 `#602` 第 1～3 節）。
> - **深度預寫與 Early-Z 硬體加速**：不透明物件按 `renderOrder`（`-30 / -20 / 0 / 10`）由近至遠繪製（Intel UHD 內顯實測節省 `19%–39%` 片元開銷），以及移除非必要的 `logarithmicDepthBuffer: true` 以恢復硬體 Early-Z（見 `#602` 第 8、11 節）。
> - **載入快取鍵正規化與著色器陷阱**：以正規化 URL 為 Promise 快取鍵（避免把 `targetHeight` / `sinkY` 拼進快取鍵導致同檔重複下載解碼），以及避免對無頂點色 `InstancedMesh` 誤觸 `setColorAt` 分裂 Shader 變體（見 `#602` 第 6、7 節）。
> - **行動端像素預算、分幀編譯與溫控實測**：總像素上限公式 `min(dpr, cap, sqrt(budget / (w * h)))`、無 `KHR_parallel_shader_compile` 時之分幀 `compileOneByOne`、手機 `ABBA` 溫控（`< 45°C` 起測、`>= 70°C` 中止）與資源擁有權制 `dispose()`（見 `#602` 第 10、12～14 節）。

## 一、四組獨立實測基準（`1280×800`，全程 `0 Console Errors`）

> 四組基準記錄同一高密度城鎮場景（Floor 090：224～250 個 `.glb`、總資產約 `121 MB`）由早期有損降面演進至 v2.0 **零減面無損架構**的實測對照，各階段獨立量測不混用數據。

1. **早期管線減負基準（移除 `transmission` 重繪 ＋ 靜態合批）**
   - **視角 A（跨區開闊全景）**：Draw Calls **`1,055 → 448 → 344`**，Tris `14.86M → 7.73M`，**`161–165 FPS`**
   - **視角 B（高密度前景區）**：Draw Calls **`1,080 → 562`**，Tris `15.74M → 11.42M`，**`141–145 FPS`**
2. **消除首次轉視角凍結（連續 4 次 360° 旋轉實測）**
   - 首次 360° 轉向卡頓：**`5,314 ms → 553 ms`**（升級 `compileAsync` ＋ 四向 `64×64` 離屏預熱後徹底實現 **零肉眼停頓**）
3. **v1.0 傳統貼圖降級＋幾何減面方案（歷史對照組：有損畫質）**
   - 幀率：`26 FPS → 90 FPS`（掛滿碰撞體後 `83 FPS`），單幀三角面被迫削減 `-41.6%`（`16.23M → 9.47M`），未壓縮 RGBA 貼圖顯存仍高達 `8.85 GB → 4.19 GB`
4. **v2.0 零減面無損壓縮＋跨檔自動合批架構（現行推薦標準：[PR #779](https://github.com/waterdolphinkiller/sao-100-floors/pull/779)，224 個 `.glb` / `121.05 MiB`）**
   - **估算貼圖顯存（VRAM）**：**`3,735 MiB → ~223 MiB`（`-94.0%`，`0` 頂點減面、`100%` 保留原始幾何輪廓）**
   - **全景 Draw Calls**：**`856 → ~160`（`-81.3%`，廢除 `2×2 / 3×2` 空間分桶碎片，改採跨檔同幀自動合批）**
   - **跨硬體幀率**：獨立顯卡滿血檔穩定 **`165 FPS`**（地平線無限視距、零遠景消失）；無獨顯文書內顯自動包容檔 **`45–60 FPS`**

## 二、通用視距分層與「獨顯零損 × 內顯包容」雙軌架構

### 1. 六層視距預算表

將高開銷的片元著色、法線貼圖與近身真光源集中在相機周邊 `0–62m`，依螢幕像素佔比逐層衰減：

| 層級 | 距離區間 | 啟用效果／資產策略 | 超出距離行為（開銷） | 參考實測值（Floor 090 基準） |
| :--- | :--- | :--- | :--- | :--- |
| **0. 微距細節層** | `0–28m` | 視差凹凸（POM）、微表面視角高光閃點、Detail Albedo 高頻微紋理、近鏡屋簷防破面 Bayer 消融 | `smoothstep` 淡出後跳過採樣（`0` 開銷） | 6 步 POM：`14–24m`；微光閃點：`14–26m`；建築屋簷消融：`0.28–0.88m` |
| **1. 近景細節層** | `14–62m` | Detail Roughness / Detail Normal、4 盞黏性近身 `PointLight`、貼地飄雪／微塵粒子、Macro 雙尺度破平鋪 | 關閉附加法線採樣／真燈平滑熄滅交棒予暖光場 | Detail Normal：`18–52m`；黏性真燈半徑：`12–18m`；Macro 權重：`14–58m` |
| **2. 雙級 LOD 層** | `65–95m` | 高／低模動態切換（`InstancedMesh` 逐實例緊湊重打包，相機位移 `< 5m` 節流不重算）；遠景 `LOD1` 關閉 Detail Normal | 由低面數 `_lod1.glb`（減少 `60–80%` 面數）無縫接手 | 大型針葉林／植被：`80–92m`（務必核對外圍森林無漏掛 `_lod1`） |
| **3. 物件剔除層（`cullDistance`）** | `75–175m` | 小／中型高頻場景擺設執行逐實例世界座標距離剔除 | 緊湊移出活躍實例區（`0` Draw Call / `0` Tris） | 小型高頻 Props：`75–120m`；中型攤棚／設施：`130–175m`；遠景 `12-tri` 帶柱街燈接手 `140–495m` |
| **4. 結構與陰影層** | `180–460m` | 獨顯模式保留全城建築地平線無限可見；動態太陽陰影鎖定玩家周邊視窗（獨顯 `2048²`、內顯 `1024²`） | 遠距不投射動態陰影，由 `256 KiB` 立體暖光場維持夜間萬家燈火 | 陰影相機：`near=8, far=460`；太陽陰影位移節流：`> 1.5m` 方更新 |
| **5. 背景與遠景層** | `750m+` | 遠景地形、雲海、天穹 Dome 與指數大氣霧（`FogExp2`）平滑銜接邊界 | 單純背景著色，無高頻幾何 | 遠景過渡：`742–3950m`；天穹半徑：`2800m`；相機：`near=0.25, far=4600` |

### 2. 「獨顯零損優先 × 內顯／軟渲染自動包容」硬體分流範本

切勿為了遷就低階裝置而對 `.glb` 模型執行離線砍面（會永久破壞獨顯玩家的建築與雕塑細節）。應保留 `100%` 原始模型精度，於啟動時透過 `WEBGL_debug_renderer_info` 精準識別獨立顯卡、整合內顯與未開硬體加速的軟體渲染器（SwiftShader / Basic Render），僅在記憶體運行時動態調整 DPR、陰影解析度與超遠景剔除倍率：

```javascript
export function detectGpuHardwareProfile(renderer) {
  try {
    const gl = renderer.getContext();
    const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = String(
      (dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) ||
      (gl && gl.getParameter(gl.RENDERER)) ||
      ''
    );
    if (/Basic\s+Render|SwiftShader|llvmpipe|WARP|Software/i.test(gpuStr)) {
      return { gpuStr, mode: 'igpu_balanced', isIntegrated: true, isSoftware: true, autoDprCap: 0.75, shadowSize: 1024 };
    }
    if (/NVIDIA|GeForce|RTX|GTX|Quadro|Radeon\s+(RX|Pro)|Arc\s+[AB][57]\d\d|Apple\s+M\d+\s+(Pro|Max|Ultra)/i.test(gpuStr)) {
      return { gpuStr, mode: 'ultra', isIntegrated: false, isSoftware: false, autoDprCap: 1.35, shadowSize: 2048 };
    }
    const isIgpu = /Intel|UHD|Iris|HD\s+Graphics|Radeon\(TM\)\s+Graphics|Radeon\s+Graphics|Vega|7[468]0M|6[68]0M|Mali|Adreno/i.test(gpuStr);
    return {
      gpuStr,
      mode: isIgpu ? 'igpu_balanced' : 'ultra',
      isIntegrated: isIgpu,
      isSoftware: false,
      autoDprCap: isIgpu ? 1.0 : 1.35,
      shadowSize: isIgpu ? 1024 : 2048
    };
  } catch {
    return { gpuStr: 'unknown', mode: 'ultra', isIntegrated: false, isSoftware: false, autoDprCap: 1.35, shadowSize: 2048 };
  }
}
```

> **手動覆寫自由度**：當玩家在 HUD 主動切換至「精細（Detail）」檔時，一律強制切回 `mode = 'ultra'`（解鎖 `1.55` DPR、無限地平線視距與完整後處理），把最終選擇權交還玩家。

## 三、九項核心無損工程優化手法（附通用實作範本）

### 1. 攔截 `KHR_materials_transmission`（隱形 Draw Calls 翻倍殺手）

外部 `.glb` 資產（玻璃燈罩、水晶、藥水瓶）只要帶 `transmission > 0`，Three.js 每幀會為了渲染折射背景把**整個不透明場景額外重繪一遍**。載入材質時統一偵測 `m.transmission > 0`，將 `transmission` 歸零並轉為輕量半透明反光材質（`transparent: true, opacity: 0.42, depthWrite: false, roughness: Math.min(m.roughness ?? 0.2, 0.22)`），單一視角 Draw Calls 可直接下降 **`48%–57.5%`**。

### 2. 消除「首次轉視角凍結 5 秒」四步預熱法

1. **`uniform` 化收斂 Shader 變體**：使用 `onBeforeCompile` 時，嚴禁將浮點參數拼入 GLSL 字串；一律改走共享 `uniform`，並在每次修改 GLSL 邏輯時遞增 `customProgramCacheKey` 版本號，將全場景 Program 控制在少量固定變體。
2. **等待非同步視覺資產到齊後 `compileAsync`**：必須等所有視覺 `.glb`（包含 `collide: false` 的純裝飾與遠景高模）解析完畢，暫時將隱藏網格設為 `visible = true`（若 `InstancedMesh.count === 0` 且緩衝區有實例，暫設 `count = 1`），呼叫 `await renderer.compileAsync(scene, camera)`。
3. **四向 `64×64` 離屏實戰渲染預熱**：僅呼叫 `compileAsync` 仍可能在首次轉向時觸發驅動層 Pipeline State 綁定延遲；建立一個 `64×64` `WebGLRenderTarget`，將相機克隆轉向東、南、西、北四個方位各離屏渲染 1 幀後立即 `dispose()` 並還原可見狀態，即可提前走完所有 GPU 綁定路徑。
4. **每幀 `1` 張平穩背景預傳貼圖**：於主迴圈對待傳貼圖佇列呼叫 `renderer.initTexture(tex)`，**每幀嚴格限制 `1` 張**，徹底平抑 PCIe 顯存上傳峰值。

### 3. 零減面 `-94%` 顯存壓縮：`KTX2 (UASTC + ETC1S)` × `EXT_meshopt_compression` 與 `INT16` UV 還原

PNG 與 WebP 雖能縮小下載體積，但在 WebGL 內一律會解壓回**未壓縮 RGBA8** 塞爆顯存（單張 `2048²` 含 Mipmap ≈ `21.3 MiB`）。改用 GPU 原生硬體壓縮格式 `KTX2` 搭配 `Meshopt`，可在 **0 減面** 下把百餘個模型的貼圖顯存從 `3,735 MiB` 壓至 `~223 MiB`（`-94%`）：

- **通道分流壓縮原則**：
  - **法線、金屬粗糙度、AO 貼圖**（對色塊極敏感）：使用 **`UASTC + RDO + Zstd`**（轉碼為桌面端 `BC7` / 行動端 `ASTC 4×4`，單張 `2K` 僅約 `5.3 MiB` 且法線零格狀崩壞）。
  - **基礎色（BaseColor）與自發光（Emissive）貼圖**：使用 **`ETC1S`**（品質 `165–220`，轉碼為 `BC1/BC3` / `ETC2`，單張 `2K` 僅約 `2.7 MiB`）。
  - **網格壓縮鐵律**：全倉統一使用 **`EXT_meshopt_compression`**（`gltfpack -cc` 或 `gltf-transform meshopt`），**嚴禁混用 `KHR_draco_mesh_compression`**，以免共用無 Draco 解碼器的載入管線報錯；帶骨架／動畫（`skins` / `animations`）的角色模型執行 `gltfpack` 時必加 **`-noq -si 1.0`** 防止骨骼權重量化變形。
  - **注意 `@gltf-transform/cli` 縮放細節**：獨立 `resize` 子指令會跳過 `.glb` 內嵌的 WebP 貼圖；應直接把 `--resize 1024,1024` 傳給 `uastc` 與 `etc1s` 子指令，才能一次完成內嵌 WebP/PNG 解碼、縮放與 KTX2 壓縮：

```bash
gltfpack -i input.glb -o step1_meshopt.glb -cc -km -kn -ke -vpf
npx --yes @gltf-transform/cli uastc step1_meshopt.glb step2_uastc.glb --slots "{normalTexture,occlusionTexture,metallicRoughnessTexture}" --resize 1024,1024 --level 2 --rdo --rdo-lambda 4 --zstd 18
npx --yes @gltf-transform/cli etc1s step2_uastc.glb step3_etc1s.glb --slots "{baseColorTexture,emissiveTexture}" --resize 1024,1024 --quality 220
npx --yes @gltf-transform/cli meshopt step3_etc1s.glb output_final.glb --level medium
```

- **關鍵踩坑修復（`bakeKhrTextureTransformToFloatUv`）**：`gltfpack -cc` 會將浮點 UV 量化為 `INT16` 整數網格，並把真實縮放偏移寫入貼圖上的 `KHR_texture_transform`（即 `tex.repeat` / `tex.offset`）。若執行期將某材質替換為外部共用 2K 貼圖而未還原 UV，整張貼圖會瞬間碎裂成馬賽克！在 `GLTFLoader` 載入完成後、執行任何共用貼圖替換前，先跑一次以下無損還原函式即可徹底根治：

```javascript
export function bakeKhrTextureTransformToFloatUv(rootScene) {
  const bakedGeos = new Set();
  rootScene.traverse((n) => {
    if (!n.isMesh || !n.geometry || bakedGeos.has(n.geometry)) return;
    const geo = n.geometry;
    const uvAttr = geo.attributes.uv;
    if (!uvAttr) return;
    const mat0 = Array.isArray(n.material) ? n.material[0] : n.material;
    const refT = mat0 && (mat0.map || mat0.normalMap || mat0.emissiveMap || mat0.roughnessMap || mat0.metalnessMap);
    if (!refT) return;
    const rx = refT.repeat.x, ry = refT.repeat.y;
    const ox = refT.offset.x, oy = refT.offset.y;
    const rot = refT.rotation || 0;
    const isQuant = !uvAttr.normalized && !(uvAttr.array instanceof Float32Array);
    if (!isQuant && Math.abs(rx - 1) < 1e-5 && Math.abs(ry - 1) < 1e-5 && Math.abs(ox) < 1e-5 && Math.abs(oy) < 1e-5 && Math.abs(rot) < 1e-5) return;

    bakedGeos.add(geo);
    const out = new Float32Array(uvAttr.count * 2);
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    const cx = refT.center ? refT.center.x : 0, cy = refT.center ? refT.center.y : 0;
    for (let i = 0; i < uvAttr.count; i++) {
      const u0 = uvAttr.getX(i) - cx;
      const v0 = uvAttr.getY(i) - cy;
      out[i * 2] = rx * (cosR * u0 + sinR * v0) + cx + ox;
      out[i * 2 + 1] = ry * (-sinR * u0 + cosR * v0) + cy + oy;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(out, 2));
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    for (const m of mats) {
      if (!m) continue;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
        if (m[k]) {
          m[k].repeat.set(1, 1);
          m[k].offset.set(0, 0);
          m[k].rotation = 0;
          m[k].updateMatrix();
        }
      }
    }
  });
}
```

- **靜態合批屬性簽章保護**：壓縮後的子網格可能部分帶 `tangent` 或 `uv1`、部分不帶；呼叫 `mergeGeometries` 前，必須保留 `tangent` 與 `uv1` 並在分組鍵加入屬性簽章 `` `T${g.attributes.tangent ? 1 : 0}U${g.attributes.uv1 ? 1 : 0}` ``，避免合批失敗或法線貼圖失效。

### 4. 廢除固定空間分桶：`queueMicrotask` 跨檔自動合批 ＋ 逐實例緊湊距離打包

早期 v1.0 曾建議把跨度 `> 160m` 的物件切成 `2×2` 或 `3×2` 空間分桶，但大型城鎮實測證明固定空間分桶有兩大缺陷：① 同一款路燈、火盆、木箱分散在 4～5 個場景模組各自呼叫生成時，會碎裂成數百個小 `InstancedMesh`；② `2×2` 大分桶的包圍球半徑動輒 `> 120m`，只要玩家站在桶邊，整桶遠在 `230m` 外的微小道具都會因包圍球進視錐而被迫白畫。

**v2.0 標準解法**：
1. **`queueMicrotask` 同幀跨模組自動合批**：各場景檔照常獨立呼叫 `spawnInstanced(container, url, placements, opts)`；底層將請求推入佇列並透過 `queueMicrotask` 於同一事件迴圈尾端統一匯流，自動把所有指向同一正規化 URL 與相同材質選項的座標轉換至頂層世界容器（`topRoot`），合併成**單一 `InstancedMesh`**（Floor 090 實測直接將 Draw Calls 由 `856` 壓至 `~160`）。
2. **逐實例緊湊距離打包（Dynamic Instance Compaction）**：當相機位移超過 `5m` 時，在 CPU 端以極快的平方距離迴圈篩出 `distSq <= cullSq` 的可見實例，依序寫入 `inst.setMatrixAt(visCount++, mat)` 並更新 `inst.count = visCount` 與緊湊包圍球——既享單一 Draw Call 合批，又擁有 `100%` 精準的逐顆道具視距剔除：

```javascript
export function compactVisibleInstances(visualMeshes, entries, camX, camY, camZ, cullScaleSq = 1.0) {
  let visCount = 0;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const dx = camX - e.x, dy = camY - e.y, dz = camZ - e.z;
    if (dx * dx + dy * dy + dz * dz <= e.cullSq * cullScaleSq) {
      for (let m = 0; m < visualMeshes.length; m++) {
        visualMeshes[m].setMatrixAt(visCount, e.mat);
      }
      visCount++;
    }
  }
  for (let m = 0; m < visualMeshes.length; m++) {
    const vm = visualMeshes[m];
    vm.count = visCount;
    vm.visible = visCount > 0;
    if (visCount > 0) vm.instanceMatrix.needsUpdate = true;
  }
}
```

### 5. 全城萬家燈火零爆片元：`256 KiB` 2.5D 立體暖光場 ＋ 4 盞零閃爍黏性真燈

如 `#602` 第 9 節所述，WebGL 前向渲染每多一盞即時 `PointLight` 都會加重整畫面不透明網格的片元迴圈；但若只用平面地表 Lightmap，建築二樓立面、山坡階梯與高塔在夜間仍會一片漆黑。

**v2.0 三層混合照明架構**：
1. **近身 `0–18m`（4 盞先熄後搬零閃爍黏性 `PointLight`）**：全場景嚴格鎖死最多 `4` 盞動態 `PointLight` 服務玩家身邊的火盆與街燈。採用**黏性遲滯池（Sticky Hysteresis Pool）**：已在池內的燈只要距離玩家 `< 18m` 絕不搶位；當某盞燈需要換位至新錨點時，必須先按幀將 `intensity` 平滑衰減至 `<= 0.01`（全黑）後才瞬移座標並淡入，實現 **`0` 跳亮、`0` 閃爍**。
2. **中遠景 `0–495m`（`256 KiB` 2.5D 四層防穿牆立體暖光場 `WorldWarmField`）**：開局於 CPU 一次性烘焙（V8 耗時僅 `~35 ms`）一張 `256×256` RGBA8 `DataTexture`（顯存僅佔 **`256 KiB`**），內部以 `2×2` 網格打包 `4` 個垂直高度層（離地 `0m .. 48m`）：
   - **Slice-0 Alpha 內嵌真實地形海拔 `terrainY(x, z)`**：Fragment Shader 直接解碼當地海拔計算離地相對高度，上下坡地城區與靜態合批建築皆 `100%` 精準對齊，且無需新增任何 Vertex Varying。
   - **4-step 2D DDA 建築 OBB 牆體遮擋**：烘焙時先光柵化每棟建築的旋轉包圍盒（OBB），光源沉積時執行 4 步 2D 視線遮擋衰減，防止街燈穿牆照亮建築背面或室內。
3. **遠景 `140–495m`（單一 Draw Call 帶鍛鐵立柱遠景街燈 LOD）**：以 `12 tris/盞` 合併鍛鐵立柱與暖光燈芯的 `InstancedMesh` 接手 `140m` 外的遠景街道輪廓，杜絕無立柱的懸空漂浮光點。

### 6. 雪地／淺色石材零白霧光暈：色度感知選擇性 `HalfFloat` HDR Bloom

傳統 HDR Bloom 僅以亮度（Luminance）做門檻提取；在雪鎮、冰原、白石神殿或沙漠場景中，受陽光或環境光照射的高反照率白雪與淺灰石雕極易跨過亮度門檻，導致噴泉、石拱與屋頂周圍泛出一圈刺眼的「發光白霧」。

**解法（Chromatic Saturation Gate）**：在 `HalfFloat` HDR 提取 Pass 同時計算像素色度飽和度 `sat = (maxC - minC) / max(maxC, 1e-4)`——對低飽和白雪與灰石（`sat < 0.28`）將起輝門檻推高至 `3.85` 並壓低權重（`100%` 免疫白霧光暈），僅讓高飽和暖琥珀窗光、街燈、火盆與能量核心（`sat >= 0.38`）在 `1.18` 平滑起輝：

```glsl
vec3 c = min(vec3(10.0), max(vec3(0.0), texture2D(uHdr, uv).rgb));
float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
float maxC = max(c.r, max(c.g, c.b));
float minC = min(c.r, min(c.g, c.b));
float sat = (maxC - minC) / max(maxC, 1e-4);

// 低飽和白雪/淺灰石材 (sat < 0.28) 門檻拉高至 3.85，徹底消滅白霧光暈；高飽和暖燈/暖窗維持 1.18 溫潤起輝
float satGate = smoothstep(0.26, 0.46, sat);
float lo = mix(3.85, 1.18, satGate);
float hi = mix(5.20, 2.18, satGate);
float knee = smoothstep(lo, hi, lum) * mix(0.04, 1.0, satGate);
vec3 bloomContribution = c * knee;
```

### 7. 通用地表／道路過渡與去重複（適用任何生態主題）

不依賴 `4K` 巨型貼圖即可做出細膩街道與自然地表過渡的三條鐵律：
1. **平滑遮罩＋高度混合（`HeightLerp`）**：先以柔邊遮罩標定道路／區域範圍，再依底層材質高度圖決定覆蓋優先級（例如石縫積沙、磚縫長苔、泥路蓋落葉或積雪），於交界邊緣壓暗一小圈模擬接觸陰影／濕緣。
2. **主次道路固定同一基礎 `uvScale`**：切勿在 Shader 內對 `uvScale` 做連續 `mix()`（會造成 UV 偏導數劇變，觸發 GPU Mipmap 降階糊成一條灰帶）；應固定基礎紋理尺度，改以覆蓋物佔比區分主幹道與支路。
3. **雙尺度 `37°` 旋轉抗平鋪**：於 `14–58m` 距離淡入同一張貼圖旋轉 `37°` 的大尺度採樣，消除鳥瞰視角的重複棋盤感。

### 8. 碰撞分離、兩階段 `MeshBVH` 與 `33°` 斜坡防卡腳

- **兩階段 `MeshBVH`**：首幀僅同步烘焙基礎地形與主幹道碰撞，讓畫面在 `< 0.5s` 內開啟；複雜建築碰撞體於背景到齊後再重建完整 `MeshBVH`。
- **獨立極簡碰撞殼（`*_col.glb`）**：中空拱門、城門、迴廊與大型建築一律另導無材質、無 UV 的 `1k–6.5k tris` 專用碰撞殼，避免高模超過面數門檻退化為實心包圍盒封死通道。
- **細長物與低矮台階防卡死**：街燈立柱與樹幹僅建 8 邊細圓柱代理（`r = 0.35–0.45m`，`16 tris`）；低矮路緣與門檻（`<= 0.48m`）改用約 **`33°` 斜坡倒角條帶**，並將膠囊體 Auto-Step 偵測點前探至移動方向前緣（`radius * 0.9`）。

### 9. 太陽陰影節流快取與 `2.5s` 冷卻動態解析度穩幀器（DRS）

- **太陽陰影節流與紋素對齊（Texel Snapping）**：關閉每幀無條件重繪陰影（`renderer.shadowMap.autoUpdate = false`）；僅當玩家焦點位移超過閾值或日夜時段切換時才置位 `shadowMap.needsUpdate = true`，且移動陰影相機時對齊 `texelWorld = (shadowExtent * 2) / shadowMapSize` 整數倍，消除陰影邊緣閃動（Shadow Shimmering）。
- **帶 `2.5s` 冷卻期的平滑 DRS 穩幀器**：監測滾動平均幀時間，低於目標幀率時以 `0.1` 步進溫和下調 DPR，恢復順暢後必須等待 **`>= 2.5s` 冷卻期**才緩步回升，避免臨界負載下頻繁縮放 RenderTarget 引起畫面呼吸閃爍。

## 四、Chrome WebGL 與原生引擎（UE5 / Unity）的 4 大硬天花板

1. **顯存倍率與單分頁上限**：原生引擎使用硬體壓縮 **BC7**（`4K` ≈ `~21 MB`/張）並具 Texture Streaming；Chrome WebGL 將一般 WebP/PNG 全數解壓為 RGBA8（`4K` ≈ `~85 MB`/張，`4×`），單分頁達 `2–4 GB` 即易觸發 `WebGL Context Lost`——唯有搭配第 3 節的 **`KTX2 (UASTC / ETC1S)`** 硬體壓縮（`4×–8×` 顯存縮減），才能在瀏覽器內安全裝載兩百件以上精細模型。
2. **CPU 單執行緒與沙盒轉譯**：JS 與所有 Draw Calls 擠在單核並經 ANGLE 轉譯，超過 **`1,000–1,500` Draw Calls** 通常先撞 CPU 瓶頸（GPU 使用率反而偏低），因此必須靠跨檔 `InstancedMesh` 與靜態合批壓進 `< 250` Calls。
3. **API 能力邊界**：WebGL 2 基於 OpenGL ES 3.0，無 Nanite、Lumen、硬體光追與 Compute Shader；全域暖光與防爆白輝光需靠 `256 KiB` 預烘焙立體光場與輕量色度 Shader 達成。
4. **即時載入開銷**：每次開啟頁面皆需現場下載、解碼貼圖與編譯 Shader；透過 `EXT_meshopt_compression` 控制單檔 `.glb <= 2.85 MiB`（主倉紅線 `<= 3.00 MB`）、獨立貼圖 `<= 450 KiB`（主倉紅線 `<= 500 KB`），確保首屏快速載入。

### `2K` 資產在 `4K` 螢幕與跨檔切換實踐
- **螢幕 4K ≠ 模型貼圖 4K**：多數中小型資產在 `3840×2160` 螢幕上僅佔 **`300–800 px`** 寬，`2K` 貼圖完全夠用；未來遷移至 UE5 / Unity / Godot 時，可搭配引擎 Detail Texture 或本機超分工具（如 Real-ESRGAN）與原始母檔直轉，資產 100% 保值。
- **`[2K / 4K]` 雙檔切換原則**：切勿僅放 1 份 `4K .glb` 由瀏覽器縮放為 `2K`（下載與解壓仍吃滿 4K 顯存）。必須產出雙檔：`model.glb`（預設 `2K`）與 `model_4k.glb`（切換或帶 `?tex=4k` 時按需載入，無 `_4k` 者回退 `2K`）；大量 `_4k` 檔可託管至免費物件儲存（如 **Cloudflare R2**，10 GB 免費／零流量費）。

## 五、AI 轉 3D 與 Blender 批次處理規範（含 v2.0 測試中方向）

### 1. 已驗證基礎構圖與批次處理鐵律

- **以正常遊玩視距（`5–15m`）評估中小型道具品質**，勿貼臉 `20cm` 審視單圖生成結果。
- **中小型物件規格與成本基準**：一般道具與遠景件主力採 **`2K 無接縫` ＋ 去光處理 ＋ PBR**；實測單純拉高生成端的 `8K + 超清幾何精度` 並無法自動修復遮擋暗區，性價比偏低。
- **單圖遮擋與構圖避雷**：AI 內部編碼器會先將輸入圖降採樣，當建築包含過多細碎開窗或**「外排柱子＋後方退縮暗室（recessed arcade）」**時，內凹區極易黏連成雜塊。原圖構圖應：① 一樓優先採**實心外牆＋凸雕扶壁／盲拱＋直嵌門窗**；② 必須中空的拱洞須完全**看穿純灰背景、零雜物遮擋**。
- **工具分工與 Blender 批次 4 條鐵律**：硬邊規則結構件優先以 Blender 製作，大型有機輪廓或雕花適合 AI 生成母模後再進無頭 Blender 清理——① UV seam 焊接閾值鎖定 **`1e-5 * max_dim`**（防破面與碰撞偏移）；② glTF 匯入預設 `rotation_mode='QUATERNION'`，轉正須用 `obj.data.transform(Matrix.Rotation(...))`；③ 匯出前先出 4 方向檢視圖核對正面朝向 **Three.js `+Z`**；④ 以 **SHA256** 排除改名重複檔。

### 2. 〔實驗測試中〕大型建築近景防模糊混合材質方向

- **問題觀察**：對於體積龐大的多層建築，若直接將整棟數百平方公尺的表面攤分在同一張 `2K` 唯一展開貼圖上，玩家走到街道近距離觀看時，牆面每公尺分配到的有效像素密度依然偏低，且原始生成貼圖的微表面法線起伏較弱，容易呈現水彩般的柔和模糊感。
- **目前測試中的演進思路（尚未定案）**：我們正於獨立輕量測試環境中試驗**「保留有機圓潤幾何輪廓 ＋ 網格層級宏觀舊化色調 × 多材質槽高頻平鋪 PBR 掃描貼圖」**的混合重構流程，嘗試在不增加單檔體積上限的前提下提升近景石木與屋瓦的微距清晰度。
- **現階段狀態說明**：此混合管線目前**僅完成單體樣本的初步可行性測試，針對不同建築結構的自動分槽穩定度、材質交界過渡與整條街景的光影色調融合仍在持續測試與調整中**；待全場景批次實裝驗證穩定後，將於後續版本補充正式工序與參數。

## 六、16 項常見踩坑速查表

| # | 現象 | 根因 | v2.0 標準解法 |
| :-: | :--- | :--- | :--- |
| **1** | Draw Calls 異常翻倍 | 外部模型帶 `KHR_materials_transmission > 0` | 載入時歸零 `transmission` 並改為輕量半透明反光材質 |
| **2** | 首次轉視角凍結 `3–5s` | Shader 變體過多＋未做四向實戰綁定＋同步傳圖 | `uniform` 收斂 ＋ `compileAsync` ＋ 四向 `64×64` 離屏預熱 ＋ 每幀預傳 `1` 張貼圖 |
| **3** | 檔案不大但 VRAM 爆破數 GB | PNG / WebP 解壓為未壓縮 RGBA8（`2K` ≈ `21.3 MiB`） | 法線／ORM 轉 `KTX2 UASTC+Zstd`，色圖轉 `ETC1S` ＋ `Meshopt`（`-94% VRAM`） |
| **4** | `2×2 / 3×2` 分桶後 Draw Calls 仍高且遠處漏剔除 | 多模組重複生成碎片 `InstancedMesh` 且大包圍球進視錐 | 廢除固定空間分桶，改用 `queueMicrotask` 跨檔自動合批 ＋ 逐實例緊湊距離打包 |
| **5** | 修改 GLSL 後畫面無變化 | 命中舊 `customProgramCacheKey` 快取 | 每次修改 `onBeforeCompile` GLSL 必遞增快取鍵版本尾綴 |
| **6** | 中空拱門／通道被空氣牆擋住 | 高模超面數門檻退化為實心包圍盒 | 另導 `1k–6.5k tris` 無材質、無 UV 專用碰撞殼 `*_col.glb` |
| **7** | 清理網格後碰撞偏移或破面 | 焊接頂點使用了過大的 `remove_doubles` 閾值 | 焊接閾值鎖死 `1e-5 * max_dim`；碰撞殼適度留面 |
| **8** | 一樓廊柱區開 `4K/8K` 仍糊 | 單圖無法解開柱後退縮暗室遮擋 | 改實心外牆＋凸雕盲拱＋直嵌門窗；中空必透純灰底 |
| **9** | Blender 旋轉匯出後朝向失效 | glTF 匯入預設為 `QUATERNION` 四元數旋轉模式 | 改用 `obj.data.transform(Matrix.Rotation(...))`＋4 方向驗收 |
| **10** | 主次道路交界出現灰糊帶 | 在 Shader 內對 `uvScale` 做連續 `mix()` 觸發 Mipmap 降階 | 固定同一基礎貼圖尺度，改以 `HeightLerp` 覆蓋率遮罩區分主次道路 |
| **11** | 低矮路緣台階卡腳跨不上 | Auto-Step 偵測點在球心且垂直面反推過強 | 偵測點前探至膠囊前緣（`radius * 0.9`）；`<= 0.48m` 台階碰撞改 `33°` 斜坡條帶 |
| **12** | 地面出現規律假亮點或遠景棋盤格 | 週期函數假高光＋單一尺度重複平鋪 | 改隨機視角微晶高光限距淡出（`14–26m`）＋ `37°` 雙尺度旋轉淡混 |
| **13** | 遷就文書內顯而砍面導致獨顯畫質受損 | 對 `.glb` 執行離線破壞性減面 | `0` 離線減面；用 `WEBGL_debug_renderer_info` 區分獨顯 `'ultra'` 與內顯運行時包容檔 |
| **14** | `gltfpack` 壓縮後換共用貼圖出現馬賽克 | `gltfpack` 量化 `INT16` UV 並把縮放寫入舊貼圖 `repeat` | 載入後先執行 `bakeKhrTextureTransformToFloatUv` 將縮放烘回 `Float32` UV |
| **15** | `mergeGeometries` 合批報錯或法線貼圖消失 | 子網格 `tangent` / `uv1` 屬性有無不一致 | 保留 `tangent` 與 `uv1`，並在合批分組 Key 加入 `T{0/1}U{0/1}` 屬性簽章 |
| **16** | 雪地、白石拱門或噴泉周圍泛出刺眼白霧圈 | 純亮度 HDR Bloom 誤提取高反照率低飽和白雪 | 在 Bloom 提取 Pass 加入色度門檻：低飽和（`sat < 0.28`）門檻拉高至 `3.85` |
