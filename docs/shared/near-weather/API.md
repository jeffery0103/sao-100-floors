---
ai_assisted: true
ai_role: "協助撰寫公開介面與接入行為說明"
human_curator: "@jeffery0103"
human_reviewed: false
---

# 鏡頭前天氣 API

## `createNearWeather(options)`

從 `near-weather.mjs` 匯入。渲染用的 `scene`、`camera` 與 `renderer` 需要共用同一份 Three.js。距離和風速以場景一個世界單位等於一公尺計算。

| 選項 | 預設 | 說明 |
| --- | --- | --- |
| `scene`, `camera` | 必填 | Three.js 場景與目前相機。 |
| `renderer` | 選填 | 場景的 WebGL 渲染器。用來取得有效的視口比例，未提供時取用相機投影。 |
| `seed` | `371829` | 粒子分布的數字或字串種子。建立時設定。 |
| `source` | `null` | 選用的同步天氣來源。建立及更新時各取樣一次。 |
| `type` | `'clear'` | `'clear'`、`'snow'`、`'rain'` 或 `'fog'`。 |
| `intensity` | `1` | 0～1。0 會關閉該天氣效果。 |
| `windDeg` | `300` | 風從哪裡吹來，以角度表示。0° 從世界 −Z 吹來，90° 從 +X 吹來。 |
| `windSpeed` | `2` | 風速，公尺／秒。狀態中的有效值夾在 0～256。粒子位移以最多 18 公尺／秒為輸入，再依粒子所在層的飄移比例調整。 |
| `hour` | `12` | 24 小時制，可用小數，例如 16.5 為 16:30。 |
| `brightness` | `null` | 0～1。手動模式留空或傳 `null` 時由時刻推算。 |
| `quality` | `'auto'` | `'high'`、`'medium'`、`'low'`、`'mobile'` 或 `'minimal'`。`'auto'` 跟隨有效來源畫質，否則使用 `'medium'`。 |
| `firstPerson` | `false` | 由呼叫端指定目前是否為第一人稱。 |
| `droplets` | `false` | 選用的鏡頭水珠。只有第一人稱且雨強度至少為 0.7 時才會啟用。 |
| `reduceMotion` | `'auto'` | `true` 時使用較簡化的動態，並關閉鏡頭水珠。`'auto'` 跟著系統的減少動態效果（`prefers-reduced-motion`）和共用選單的「減少動態效果」（`<body class="still">`），玩家中途切換也會跟著變。`true`／`false` 是玩家自己的選擇，不再自動跟隨。 |

角度和時刻分別以 360° 和 24 小時循環。非有限數值和錯誤型別以預設值處理。

| 回傳成員 | 用法 |
| --- | --- |
| `group` | 近景物件的 Three.js 群組，建立時加入 `scene`。 |
| `update(dt)` | 相機定位及天空更新後、場景渲染前呼叫。`dt` 是自上幀經過的真實秒數，每次最多推進 5 秒。 |
| `setOptions(partial)` | 更新手動設定、來源、相機或渲染器，並立即以零秒更新。以 `source: null` 取消連動。 |
| `getState()` | 回傳目前的狀態快照，包括 `type`、`intensity`、`quality`、`windDeg`、`windSpeed`、`windX`、`windZ`、`hour`、`brightness`、`firstPerson`、`droplets`、`reduceMotion`、`activeDrops`、`count` 和 `disposed`。`reduceMotion` 是目前實際的狀態，設定為 `'auto'` 時也是 `true` 或 `false`。 |
| `dispose()` | 從場景移除群組並釋放模組建立的渲染資源。 |

`windX` 與 `windZ` 是風實際吹向的世界座標分量，單位為公尺／秒。`activeDrops` 表示鏡頭水珠已啟用。`count` 是上次更新後提交繪製的主粒子數，水珠另計。`mobile` 或 `minimal` 的雪雨在 GPU 中判斷每顆粒子的可見性，`count` 計入 GPU 剔除前提交的粒子。候選池與大雪片的上限依畫質而定。見[畫質表](./README.md#畫質)。

相機在兩次更新間的世界位移不超過 4 公尺時會保留粒子的空間視差。超過 4 公尺時會延續原有粒子的相對位置，並套用新的相機朝向和投影。更換相機時採用相同規則。若即時切換視角，請傳入目前相機並更新 `firstPerson`。

## `source()` 與 `createSkySource(sky)`

同步來源可回傳 `{type, intensity, windDeg, windSpeed, hour, brightness, quality}`。有效來源欄位優先，明確指定的畫質選項可覆寫來源畫質。來源缺少欄位或提供無效值時退回手動設定，呼叫失敗時該幀使用手動設定。

從 `sky-source.mjs` 匯入 `createSkySource`，傳入已建立的 `AincradSky`。它讀取目前預設、JST 塔鐘、`lighting.night`、畫質和樓層北向。時刻跟隨塔鐘，天幕鎖定時間時，數值可能與看見的天幕時刻不同。亮度為 `1 - lighting.night`，隨天空照明更新。風使用天空公開的 `floorWindLayer` 和 `windAt`，依 `northDeg` 旋轉至世界方向。無投影區時來源將雨雪視為 `clear`，霧仍可連動。

轉接器只讀天空的狀態。它會重複使用取樣物件，若需保留某幀的內容，可複製該次返回值。

## `resolveWeather(options = {}, out = {})`

從 `weather-state.mjs` 匯入。以同步方式取樣並將解析後的天氣欄位及 `activeDrops` 寫入 `out`，回傳同一物件。`count` 和 `disposed` 由渲染端提供。

## `prefersReducedMotion()`

從 `weather-state.mjs` 匯入。系統要求減少動態效果，或 `<body>` 有 class `still` 時回傳 `true`。沒有瀏覽器環境時（例如 Node）回傳 `false`。`reduceMotion: 'auto'` 用它判斷。
