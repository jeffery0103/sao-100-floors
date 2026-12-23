# 共用第三人稱鏡頭（follow-camera）

對應 [#486](https://github.com/waterdolphinkiller/sao-100-floors/issues/486)。鏡頭不穿牆、不穿進 Boss 體內。純 ES 模組，只用 `{x,y,z}` 向量運算，不匯入 three.js，可在手機上不做整場網格射線也能用。

## 用法

```js
import { createFollowCamera } from '../../shared/camera/follow-camera.js';

const cam = createFollowCamera({
  distance: 4.5, height: 1.6,
  boxes: [{ min: [x0, y0, z0], max: [x1, y1, z1] }],   // 牆、柱子（軸對齊盒）
  capsules: [{ a: [..], b: [..], radius: 0.4 }],       // 柱子、樹幹
  cast: (origin, dir, far) => distanceOrInfinity,       // 選填：樓層自己的網格射線或碰撞
});
const boss = cam.addBody({ capsules: [{ a: [..], b: [..], radius: 1.2 }] }); // Boss 膠囊體，每幀可直接改 a/b

// 每幀
cam.update(player.position, yaw, pitch, dt);
cam.apply(camera, playerMesh); // 設位置、lookAt；太近時隱藏玩家模型（state.opacity 可自行做淡出）
// Boss 死亡或離場
cam.removeBody(boss);
```

`yaw` 為 0 時鏡頭在玩家 +z 方向，`pitch` 為正時鏡頭在上方往下看。

## 行為

- 擋到時立即拉近並留 `wallGap` 間隙，不會有一幀在牆內；空出後依 `easeOut` 慢慢拉回。
- `probeRadius` 以四條平行射線近似球體掃掠，細柱或門框邊不會漏判。
- Boss 膠囊體外加 `bodyMargin`。射線起點已在形狀內時不算碰撞，避免抖動。
- 最短距離 `minDistance`；`fadeStart`、`fadeEnd` 決定玩家模型的透明度。

全部參數見 `follow-camera.js` 的 `DEFAULTS`。單獨用碰撞函式：`rayBox`、`rayCapsule`、`castShapes`、`clearDistance`、`fadeFor`。

## 擋住英雄的物件變透（see-through）

來源：第 24 層。鏡頭與英雄之間的欄杆、燈柱、蘆葦等，以螢幕網點方式挖空，英雄保持可見。用 `discard` 而非半透明混色，不多一次繪製、不需排序，適合手機。陰影用另一個材質，不受影響。`see-through.js` 不匯入 three.js（r170 的 `onBeforeCompile` 注入）。

1. 建立一次：`const sight = createSeeThrough();`（參數見 `DEFAULTS`：近鏡頭消失距離、視線管粗細、淡入淡出秒數）。
2. 逐材質選用：`sight.patch(material)`。整併或批次網格共用一個材質時用 `sight.patch(material, true)`，並對每個幾何呼叫 `markThin(geometry, 是否可變透, THREE.BufferAttribute)`，只有標記的部分會挖空。牆、地板等大型物件不建議選用。
3. 每幀在鏡頭更新後：`sight.update(player.position, dt, on)`。`on` 為 `false`（過場、選單）時效果在 `fadeOut` 秒內淡出。不配置新物件。

`keptAt(camera, hero, point)` 與著色器同一公式，可在 CPU 端判斷某點是否被挖空；`easeStrength` 為淡入淡出計時。支援 `InstancedMesh` 與 `BatchedMesh`。

## 不含

- 鏡頭轉向輸入（滑鼠、觸控拖曳、鎖敵），由樓層或 S08 決定。
- 玩家走進 Boss 模型的移動碰撞（#486 提到可另開）。
- 任何樓層資料。Boss 膠囊體欄位尚未與 `systems/bosses` 對齊，待討論。

## 測試

```
node --test "docs/shared/camera/tests/*.test.mjs"
```
