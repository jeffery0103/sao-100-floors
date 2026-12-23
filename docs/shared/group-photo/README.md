# 合照按鈕（S37）

玩家按下按鈕後，另外兩位同伴走進畫面，三人輪流擺姿勢，鏡頭推近，自動截圖並跳出預覽。預覽裡可以儲存或分享、換下一組姿勢再拍一張、切換「半身特寫／全身＋背景」，或關閉。關閉後同伴退場，交還操作。

來源：第 24 層合照設計。角色、姿勢資料、浮水印文字、能不能拍、面數夠不夠，都由樓層傳入；本模組負責流程、站位、鏡頭、截圖和預覽。

## 檔案

| 檔案 | 內容 |
|---|---|
| `group-photo-core.js` | 純函式，不用 three.js 和 DOM：站位 `placeParty`、進場起點 `entryPoint`、地標 `nearestLandmark`／`partyHeading`、構圖 `frameShot`、浮水印文字 `watermarkText`、能否拍照 `readiness`、流程計時 `createTimeline`、`PHOTO_DEFAULTS`。 |
| `group-photo.js` | 瀏覽器端：`createGroupPhoto(options)`，以及畫浮水印的 `drawWatermark(ctx, text)`。 |
| `example.html` | 用三個方塊人示範整個流程，不需要樓層資源。 |
| `tests/group-photo.test.mjs` | node 測試。 |

## 用法

```js
import * as THREE from 'three';
import { createGroupPhoto } from '../../shared/group-photo/group-photo.js';

const photo = createGroupPhoto({
  THREE, renderer, scene, camera,
  render: () => pipeline.render(scene, camera),   // 省略時用 renderer.render
  leader,                                          // 主控角色（見下方「角色」）
  companions: () => ['asuna', 'yuuki'],            // 另外兩位的 id，依序站左、右
  loadCompanion: (id, {low}) => Promise<角色>,     // low：手機版模型
  poses: [{id:'cross', raise:.5, ...}, ...],       // 樓層自己的姿勢資料，原樣傳回給 角色.pose()
  ground: (x, z) => y,                             // 地面高度，腳貼地用
  free: (x, z) => true,                            // 這一點能不能站
  canShoot: () => true | '附近有敵人，無法合照',
  budget: () => true | 'solo' | '原因',            // 'solo'：只拍主角一人
  hideForShot: () => restore,                      // 拍照期間隱藏路人、怪物、遠景
  landmarks: () => [{name:'聖誕樹', at:[x, z]}],   // 30 m 內的地標會放到三人背後
  level: () => 'phone' | 'laptop',
  notify: text => {},                              // 顯示提示文字
  watermark: {floor:'第 24 層 帕納雷澤', date:true}, // false 關閉浮水印
  quality: {pixelRatio:2, phoneRatio:1.5, shadow:2048, lights:() => [sun]},
  look: on => pipeline.setLook(on ? 'photo' : null), // 拍照期間換成樓層的靜態畫面調色（可省略）
  faceLight: {keyPower:2, rimPower:3.5},           // 臉部暖光與背後冷光，false 關閉
  key: 'KeyP',                                     // null：按鍵由樓層自己的輸入系統處理
});
hudSlot.append(photo.button({className:'round'})); // 相機圖示按鈕
// 每幀，在樓層自己的鏡頭和角色姿勢之後、繪製之前：
photo.update(dt);
// 合照期間 photo.busy 為 true：樓層要停止玩家操作，也不要再套用主控角色的走路姿勢。
```

### 角色

`leader` 和 `loadCompanion` 傳回的物件要有：

| 成員 | 說明 |
|---|---|
| `object` | 角色的根節點。清開視線時不會被隱藏。 |
| `where()` | 主控角色才需要：`{x, y, z, heading}`。 |
| `place({x, y, z, heading})` | 把角色放到這裡。heading 為 h 時面向 (sin h, 0, cos h)。 |
| `walk({speed, dt, time})` | 走路或站著（speed 為 0）。 |
| `pose(姿勢, {since, dt, time, slot})` | 擺出 `poses` 裡的這一組。`since` 是輪到這一位之後過了幾秒，用來慢慢擺好；`slot` 為 `left`、`center`、`right`。 |
| `face({smile, blink})` | 表情權重，可接 S30 `paintExpression`。全員微笑，其中一人在拍照時眨眼。 |
| `opacity(v)` | 淡入淡出用，0 到 1。 |
| `leave()` | 同伴退場：從場景移除並還原。 |
| `release()` | 主控角色才需要：還原合照前的狀態（例如劍放回原處）。 |

## 流程與數值

- 站位：主控站中間，同伴在左右 0.9 m、往後 0.4 m，朝內轉 20 度（`defaults.inward`；第 24 層設 0，改用上身轉動，讓臉正對鏡頭）。站位點被擋住就往外找，找不到改成一直排，還是不行就只拍主角。
- 進場：同伴從畫面外 3.2 m 走 1.5 秒進來。0.6 秒內沒載好或路被擋住，改成 0.4 秒淡入。
- 姿勢：左、中、右輪流，每人間隔 0.3 秒。
- 鏡頭：先用全景，再用 0.8 秒推近。半身 FOV 35，對準胸口；姿勢的 `raise`（公尺）會讓鏡頭看高一點，例如舉劍交叉。全身 FOV 45，地標放在另一側三分線。按下按鈕時先試全身構圖：前景若被拿不掉的東西（房屋轉角、攤位）擋住，三人的朝向改轉 15 或 30 度，選擋得最少的方向，半身和全身都用這個方向，臉一直對著鏡頭。
- 清開視線：鏡頭和三人頭部之間、以及畫面近半部的小物件（12 m 以下）暫時隱藏，關閉時還原。
- 直式畫面（手機）：同伴站近一點（左右 0.5 m、往後 0.5 m），鏡頭放在眼睛高度、FOV 50。半身照只留畫面中間的正方形，三人的臉佔滿寬度，下緣到胸口。全身照維持直式。
- 打光：三人站好後，鏡頭那側加一盞暖色主光照臉，背後加一盞冷色輪廓光；同時呼叫 `look(true)`，結束時 `look(false)`。按下快門時畫面白閃 0.35 秒，用遊戲時間計算，錄影逐格時也會跟著走。只有同伴眨眼，主控不眨。
- 截圖：介面用 `html.gp-busy` 隱藏（樓層用這個 class 寫自己的 CSS）。截圖那一格把 pixelRatio 調到 2（手機 1.5）、陰影調到 2048，繪製、複製到 2D 畫布、畫浮水印、存成 PNG，然後立刻恢復。
- 浮水印：左下角，原創的菱形階梯小徽章，加上「SAO 100 Floors · 樓層名 · 日期」，細字、半透明。只畫在截圖裡，遊戲畫面上看不到。
- 儲存：桌機用 `<a download>` 下載。手機在 `navigator.canShare({files})` 可用時開分享選單，否則下載。
- 最後一張截圖也放在 `window.__groupPhoto`（`blob`、`url`、尺寸、姿勢 id），方便測試。

## 第 85 層這類面數很緊的地方

`budget()` 傳回 `'solo'` 時，按鈕不會變灰，只拍主角一人，並提示「此處只能單人合照」。第 85 層石橋通道建議這樣接：在通道內 `budget` 傳回 `'solo'`，其他地方傳回 `true`；同伴一律用 `_phone` 模型。浮水印的 `floor` 換成第 85 層的名稱。

## 不包含

- 姿勢資料：每層的骨架格式不同，由樓層提供（第 24 層見 `docs/demos/floor-024/group-poses.js`）。
- 遊戲內的按鍵設定：`key` 可設 `null`，改由樓層的輸入系統呼叫 `open()`。

## 驗證

- `node --test "docs/shared/group-photo/tests/*.test.mjs"`
- 開 `docs/shared/group-photo/example.html`，按 P 或右上相機鈕，應看到三個方塊人走進來、擺姿勢、跳出預覽；「再拍一張」換姿勢，「全身＋背景」改用全身構圖並把紅色地標帶進畫面，「✕」關閉後方塊人退場。
- 樓層驗收：戰鬥中按鈕變灰、站位不穿模、腳貼地、截圖與預覽正常，並用 S22 量合照狀態的面數與繪製次數。
