# 共用水面（water）

湖、港灣、淺灘、石窟水池用的水面材質。依水深由淺色漸到深色，岸邊有泡沫線，表面細波紋反射天色與太陽，接場景霧。一塊水面一次繪製，每幀不配置新物件。來源：第 24 層港灣湖面、第 85 層石窟湖。

- `water-core.js`：預設值、參數檢查、時間推進、水深計算。不用 three.js，可在 node 測試。
- `water-material.js`：`createWaterMaterial(T, 選項)`，`T` 由樓層傳入自己的 three.js。

## 用法

```js
import { createWaterMaterial } from '../../shared/water/water-material.js';
import { fillDepth } from '../../shared/water/water-core.js';

const geo = new T.PlaneGeometry(80, 80, 80, 80).rotateX(-Math.PI / 2);
// 每個頂點的水深：水面高度減地面高度，陸地為負數會自動隱藏
geo.setAttribute('depth', new T.BufferAttribute(fillDepth(geo.attributes.position.array, 0, groundAt), 1));

const water = createWaterMaterial(T, { preset: 'harbor', phone: lowSpec, waveHeight: 0.05 });
scene.add(new T.Mesh(geo, water.material));

// 每幀
water.update(dt, { sun: sunDir, night: isNight ? 1 : 0, sky: skyColor, paused });
```

網格頂點要夠密，岸線才會貼著地形；手機可用較疏的網格。完整範例見 `example.html`（`?preset=grotto`、`?phone=1`）。

## 選項

`preset`：`harbor`（第 24 層港灣）、`reed`（蘆葦淺灘）、`grotto`（第 85 層石窟湖），或自訂物件。其餘欄位覆寫預設，說明見 `water-core.js` 的 `DEFAULTS`：

- 顏色 `deep`、`shallow`、`foam`、`sky`：`[r,g,b]`，0 到 1。
- `depthFull` 幾公尺算深水；`foamDepth` 泡沫線寬度。
- `waveScale` 波紋大小、`waveSpeed` 速度、`waveHeight` 頂點起伏（0 為平面，岸邊自動減弱）。
- `ripple` 波紋法線強度、`fresnel` 斜看時天色反射、`glint` 太陽亮點集中度、`alpha` 淺水與深水不透明度。
- `phone`：為真時省略細波紋層（`PHONE_DETAIL` 定義為 1）。

`update` 的 `sun` 為朝太陽的方向，`sky` 為反射天色，兩者都會複製數值；`night` 0 到 1 壓暗反射與泡沫。暫停時傳 `paused: true` 水面靜止。單幀超過 0.1 秒以 0.1 秒計，時間會循環避免長時間遊玩後波紋跳格。

## 不含

倒影（鏡面反射貼圖）、折射、水下效果、瀑布與流水貼圖捲動、玩家涉水判定。樓層要判定淺灘可用 `shoreMix(水深, 設定)`，結果與畫面一致。

## 驗證

```
node --test "docs/shared/water/tests/*.test.mjs"
```

在瀏覽器開 `example.html`，左上顯示 `ok` 表示著色器編譯成功；確認岸邊有泡沫、陸地不顯示水面、`?phone=1` 正常。
