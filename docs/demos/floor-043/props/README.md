# 第 43 層 · 五梭城中央廣場程序化 3D 資產

本目錄收錄 `@waterdolphinkiller` 以 Gemini 生成的 23 件純程式碼 Three.js 程序化 3D 模型（19 件建築／生活物件＋4 種動物），透過 [plaza-props.js](../plaza-props.js) 統一合批、實例化與延遲載入。零外部貼圖、零 GLB、零 CDN 依賴，共用 F041 的 Three.js r170。

## 轉接說明

- `lite-three.js`：僅供本目錄靜態物件使用的幾何細分上限包裝層，避免車削／擠出／鉚釘在廣場內暴衝數百萬三角面；動物的 SDF 網格模組維持原生 Three.js r170。
- `rounded-box.js`：零依賴圓角方塊幾何替代（不需 `three/addons`）。
- `studio-kernel.js`：共用的輕量程序化 PBR 材質（木／石／拉絲銅／銅綠）與接地輔助函式。
- 修正原始生成檔中的 4 處小錯誤：`notice-board.js` 變數空白、`pushcart.js` `constcrustGrad` 拼字、`gazebo.js` 負值 `Math.pow` NaN、`city-pigeon.js` `StudioKernel` 全域綁定，並補齊 `planter-bench.js` 截斷尾段的花草與回傳邏輯。

## 資產清單

- **建築與休憩（6）**：`fountain.js`（雙層銅綠星芒噴泉）、`gazebo.js`（八角銅頂鏤空涼亭）、`planter-bench.js`（八角石砌樹池＋環形長椅）、`park-bench.js`（弧形銅鑄鐵長椅）、`streetlamp.js`（雙頭歐風路燈＋花籃）、`bistro-set.js`（露天茶座圓桌椅組）
- **市集與世界觀（13）**：`handcart.js`（兩輪木貨推車）、`pushcart.js`（條紋布篷花藝／蜜餅小推車）、`notice-board.js`（五紋攻略公告板）、`signpost.js`（五路銅質路標柱）、`market-props.js`（木桶麻袋陶罐雜物）、`planter-urn.js`（陶釉大花甕）、`map-lectern.js`（五梭城銅版地圖測繪台）、`bollard.js`（五紋矮石護柱）、`wishing-well.js`（街坊木頂石井）、`sundial.js`（五紋黃銅渾天日晷）、`telescope.js`（黃銅單筒望遠鏡）、`mailbox.js`（復古銅綠郵筒）、`musician-corner.js`（街頭樂器小角）
- **動物（4）**：`shiba-dog.js`（坐姿柴犬）、`tabby-cat.js`（橘白貓）、`city-pigeon.js`（廣場白鴿）、`red-squirrel.js`（歐亞紅松鼠）
