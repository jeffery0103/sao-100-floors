# 全塔共用天空 · API 參考（v0.3）

給樓主和工程協作者查用。概念、世界觀、畫面說明在 [`README.md`](README.md)；這份只列「有哪些函式、怎麼呼叫」。
`scripts/test_sky_core.mjs` 會檢查這份文件有沒有漏列 `sky-core.js`、`sky-render.js` 的公開名稱，新增函式時要一起補上。

> ⚠️ **健康提醒**：星星閃爍、色彩閃爍等閃動效果可能讓光敏感、癲癇體質或容易暈眩的玩家不適。樓層**務必**在設定選單提供「減少閃爍」（`sky.setReduceFlicker(true)`），細節見 README 的「健康提醒」與「玩家顯示設定」。

- 座標：three.js 世界 +X 東、+Y 上、−Z 北；方位角從北順時針（0° 北、90° 東）。方向向量 `dir = [cosEl·sinAz, sinEl, −cosEl·cosAz]`。
- 赤道座標單位向量：x → 赤經 0h、y → 6h、z → 天極。「塔上赤道座標」是真實 J2000 座標經過 `SKY_TRANSFORM`（旋轉＋鏡像）之後的座標。
- 時間一律是**真實的 epoch 毫秒**（`Date.now()` 那種），日本時間只在顯示時換算。
- 3×3 矩陣都是 column-major（three.js `Matrix3` 的排法）。

## 快速上手（10 行）

```js
import { AincradClock } from '../../shared/sky/sky-core.js';
import { AincradSky, loadSkyData, loadPreset } from '../../shared/sky/sky-render.js';

await loadSkyData();                                   // 星表、日月蝕表、各層天幕高度（一次就好）
const preset = await loadPreset('../../shared/sky/presets/floor-022.json');
const sky = new AincradSky({ renderer, scene, camera, preset, reduceFlicker: settings.reduceFlicker ?? 'auto' });
const clock = new AincradClock();                      // 現實時間（JST）
function frame(dt) {
  sky.update(clock.tick(dt), dt);
  sky.applyLighting({ sun: dirLight, hemi: hemiLight, fog: scene.fog, scene });
  renderer.render(scene, camera);
}
```

- 天空是跟著相機的盒子（畫在最遠處、不寫深度），樓層的物件自然會擋住它，不用調 `renderOrder`。
- 設定選單裡的「減少閃爍」「星星閃爍」「夜視」接到 `setReduceFlicker`、`setTwinkle`、`setNightVision`。「減少閃爍」預設 `'auto'`，會跟著系統和共用選單（aincrad-ui）的「減少動態效果」（`<body class="still">`）。
- 沒有呼叫 `loadSkyData()` 也能跑：星星改用程序產生的替代星表、沒有日月蝕、每層天幕高度都用 380 m。

---

## sky-render.js（需要 three.js）

### 載入

| 名稱 | 說明 |
|---|---|
| `loadSkyData()` | 一次載入全部共用資料：`loadStarData()`、`loadEclipseData()`、`loadFloorHeightData()`。回傳 Promise。 |
| `loadStarData(url?)` | 載入 `data/bsc5.bin`（Yale 亮星星表）。下載失敗時先用程序產生的替代星表，下一次呼叫（可以換網址）會重新下載。 |
| `loadEclipseData(url?)` | 載入 `data/eclipses.json`（NASA 2001～2100 年日月蝕表）。沒載入就不會有日月蝕。 |
| `loadFloorHeightData(url?)` | 載入 `data/dome-heights.json`（各層天幕高度）。沒載入時每層都用 `fallbackDomeHeightM`。 |
| 載入失敗與晚到的資料 | 三種資料第一次下載失敗後，下一次呼叫會重新下載（同時發出的呼叫共用一次下載）。資料晚到（還在下載，或失敗後重試成功）時，每個還沒 `dispose()` 的天空都會收到：星表換掉替代星表，層高表重新套用 preset。已經 `dispose()` 的天空不會再動。 |
| `loadPreset(url)` | 讀樓層預設 JSON；格式有問題只警告、不丟錯，樓層照樣能載入。 |

### 畫質

| 名稱 | 說明 |
|---|---|
| `SKY_QUALITY` | 五個等級 `high`、`medium`、`low`、`mobile`、`minimal` 的參數（LUT 大小、雲的 octave、極光的切片數 `auroraSteps` 和版本 `aurora`、星等上限、雨雪粒子數、像素比上限、環境光、閃爍、光學現象、夜空、天空的解析度 `skyScale`）。 |
| `SKY_QUALITY_ORDER` | 等級由高到低的順序 `['high', 'medium', 'low', 'mobile', 'minimal']`，自動降級沿著它走。 |
| `detectQuality(renderer)` | 依裝置猜一個等級：低階手機（GPU 在低階名單上，或 `navigator.deviceMemory` 2 GB 以下）→ `minimal`，其他手機 → `mobile`，內顯 → `medium`，其他 → `high`。建立天空時 `quality: 'auto'` 就是用它。名單見 README「慢的裝置：自動降級」。 |
| `deviceProfile(renderer)` | `detectQuality` 判斷的依據：`{ tier, reason, mobile, gpu, memoryGB }`。`reason` 是 `weak-gpu`、`low-memory`、`mobile`、`integrated-gpu`、`default`；瀏覽器不給 GPU 名稱時 `gpu` 是空字串，不給記憶體時 `memoryGB` 是 null（Safari、Firefox）。 |

### `AincradSky`（class）

```js
new AincradSky({ renderer, scene, camera, preset,
  quality = 'auto',          // 'auto' | 'high' | 'medium' | 'low' | 'mobile' | 'minimal'
  starMode = 'aincrad',      // 'earth' = 未旋轉的真實星空，只供比對
  twinkle = 1, reduceFlicker = 'auto', nightVision = true,  // 玩家顯示設定
  northDeg = 0,              // 這一層世界裡真北的方向（見 setNorth）
  autoQuality = false,       // true 或 setAutoQuality 的選項：慢的裝置自動降級
  refraction = true,         // 大氣折射（見 setRefraction）
  planets = true,            // 行星（見 setPlanets）
  sleigh = true,             // 12/24～12/26 的聖誕雪橇（見 setSleigh）
  fireworks = true,          // 1/1 00:00～00:10 的跨年煙火（見 setFireworks）
  progressive = true })      // 漸進載入：先畫簡化的天空，shader 在背景編譯（見 precompile）
```

| 方法／屬性 | 說明 |
|---|---|
| `update(ms, dt, { previewSpeed })` | 每幀呼叫。`ms` 是塔鐘（`clock.tick(dt)`），`dt` 是真實經過的秒數。`previewSpeed` 是快轉倍率，只用在流星：超過 4 倍不畫；減少閃爍時，流星按塔鐘分格、每格最多一顆，格子跟著倍率變寬（換算成真實時間約一秒一格）。加速預覽時請傳入。 |
| `applyLighting({ sun, hemi, fog, scene, distance, target })` | 把天空的光照套到樓層的平行光、半球光、霧。傳 `scene` 才有天空的環境光照（PMREM），此時半球光只留 `envHemiShare`（0.3）。 |
| `refreshLighting({ environment })` | 立刻依目前的時刻重算光照（平常每 0.1 秒一次）；`environment: false` 不重拍環境光照。 |
| `setLightingInterval(seconds)` | 光照重算的間隔（真實秒數，預設 0.1；0 = 每幀）。塔鐘一次跳超過 5 分鐘一定會重算。 |
| `setPreset(json)` | 換樓層預設，時間照走。回傳合併後的預設。 |
| `setQuality(name)` | 換畫質等級（會重建 LUT、星點、雨雪）。 |
| `setAutoQuality(on, { targetFps, maxTier, minTier, onChange })` | 慢的裝置自動降級（預設關）。完整天空就緒後才開始量 `update()` 之間的真實時間，每段 1.5 秒（至少 8 幀）：幀時間中位數連續兩段超過目標（預設 50 fps，20 ms）就降一級，超過目標兩倍的話一段就降，最低到 `minTier`（預設 `minimal`）；穩定 20 秒後試著升回一級，但不超過 `maxTier`（預設是開始時的等級）；升了又在一分鐘內變慢，這一頁就不再升。`onChange(name, quality)` 讓樓層跟著調像素比（`quality.pixelRatioCap`）、陰影、後處理。玩家在設定選單自己選等級時，先 `setAutoQuality(false)`。 |
| `autoQuality` | 自動降級的狀態：`{ on, tier, budgetMs, maxTier, minTier, stepUpBlocked, log }`，`log` 是每次升降的時間與當時的幀時間中位數（唯讀）。 |
| `setStarMode(mode)` | `'aincrad'` 或 `'earth'`。 |
| `setNorth(deg)` | 這一層的真北在哪：0 = −Z（共用慣例）、90 = +X、180 = +Z。日月星、風、樓層光照一起轉。旋轉 `sky.group` 沒有用。 |
| `setTwinkle(x)` | 星星閃爍強度 0～1（玩家設定）。 |
| `setReduceFlicker(on)` | 減少閃爍（玩家設定，優先於 `setTwinkle`）：關掉星星的亮度與色彩閃爍，放慢極光的光束抖動，降低流星亮度並改成淡入淡出，天空自己的雨雪放慢到 0.3 倍，畫面抖色改成靜止。流星仍可能出現。`true`／`false` 是玩家的選擇；`'auto'`（預設）在系統要求減少動態效果（`prefers-reduced-motion`）或 `<body>` 有 class `still` 時打開，並持續跟著變。 |
| `setNightVision(on)` | 夜視（浦金野效應），預設開（玩家設定）。 |
| `comfort` | 目前的玩家設定 `{ twinkle, reduceFlicker, reduceFlickerAuto, nightVision }`（唯讀）；`reduceFlicker` 是實際狀態，`reduceFlickerAuto` 表示是否自動跟隨。 |
| `setEnvironment(on)` | 開關天空的環境光照。環境光照只在樓層要用時才編譯、才拍：第一次 `applyLighting({ scene })` 或 `setEnvironment(true)`。要在 `precompile()` 裡就編好，先呼叫 `setEnvironment(true)`。 |
| `setRefraction(on)` | 開關大氣折射，預設開。地平線附近的日、月、星星和星座線抬高（第 1 層約 0.5°，第 100 層約 0.17°），太陽早幾分鐘升起、晚幾分鐘落下，貼著地平線的圓盤會變扁。樓層的光照也跟著改。 |
| `refraction` | 目前是否開著大氣折射（唯讀）。 |
| `precompile({ renderTarget })` | 編譯天空的全部 shader（能平行就平行），並等 `loadSkyData()` 還在下載的資料。放在樓層的載入畫面後面 `await`：第一幀就是完整的天空、沒有淡入。樓層把場景畫進自己的 render target（後處理）的話，把它傳進 `renderTarget`：three.js 在 render target 裡用的是另一組 shader（不做色調映射）。沒傳就用天空第一次畫到的地方，還沒畫過就是螢幕。回傳 `loadTimings`。見 README「放進樓層的載入流程」。 |
| `ready` | 完整的天空編好、開始顯示了沒有（`progressive: false` 一建立就是 true）。 |
| `loadTimings` | 載入各階段的時間（ms）：`data`（`stars`、`eclipses`、`heights` 的下載）、`createdAt`（頁面開始後多久建立天空）、`buildMs`、`compileMs`、`firstFrameMs`、`readyMs`、`fullFrameMs`、`starsMs`、`parallelCompile`、`progressive`、`earlyCompile`（建立天空時先編的簡化版 shader，第一幀有沒有用到：`'hit'`、`'miss'`，沒先編是 `null`）。 |
| `setPlanets(on)`、`planetsOn` | 畫不畫行星（預設畫）。`planetState` 是最近一次算的 `planetsState()`（每過塔鐘 1 分鐘更新一次）；`describe().planets` 列出地平線上的行星（折射後的方位角、仰角和星等）。 |
| `setSleigh(on, now)` | 聖誕雪橇的剪影（預設開）：每年 12/24 00:00～12/26 24:00（UTC+9）每隔幾分鐘飛過天邊一次，`false` 關掉。看現實時間，不看 `update()` 的塔鐘；減少閃爍或固定動畫時不出現。`now` 只給測試用：回傳 ms 的函式，取代現實時間；給了它，固定動畫時也會出現，方便截圖。見 README「節日小彩蛋」。 |
| `setFireworks(on, now)` | 跨年煙火（預設開）：每年 1/1 00:00（UTC+9）起，遠處的天空四面放十分鐘，30 種外形配 18 組顏色，每年順序不同，午夜和最後一波前會寫祝福的字，`false` 關掉。看現實時間、減少閃爍、固定動畫和 `now` 的規則和 `setSleigh` 相同。見 README「節日小彩蛋：跨年煙火」。 |
| `setFogOverride(density, { fadeS = 0 })` | 劇情或天氣事件時暫時接管樓層的霧：`density`（FogExp2，跟 `fog.density` 同單位）取代 preset 的 `fog.density`／`fog.densityCurve`，在 `fadeS` 秒內漸變。`null` 把霧還給 preset，同樣會漸變。天氣的霧照樣疊加。 |
| `fogOverride` | 目前覆寫的目標密度；沒有覆寫時是 `null`（唯讀）。 |
| `setFogScale(scale, { fadeS = 0 })` | 保留樓層的霧的形狀（`fog.densityCurve` 一天裡的起落，或固定的 `fog.density`），只把濃度乘上 `scale`（0 = 沒有樓層的霧，2 = 兩倍濃、能見度減半），在 `fadeS` 秒內漸變（跟 `setFogOverride` 一樣在 log 上漸變）。`null` 或 1 回到 preset 原本的濃度，同樣會漸變。`setFogOverride()` 的絕對濃度優先，交還時回到乘過倍數的曲線。天氣的霧和主雲層的霧不乘倍數。 |
| `fogScale` | `setFogScale()` 的目標倍數；沒設是 1（唯讀）。`info().fogScale` 是目前漸變到的倍數。 |
| `freezeAnimation(seconds)` | 把天空的動畫時間（星星閃爍、極光抖動、抖色、雨雪）固定在 `seconds`；`null` 恢復。其他東西本來就跟著塔鐘（日月星、雲和風、流星），所以塔鐘也固定時，每一幀都一樣：給截圖和回歸測試用。 |
| `setConstellations(defs, { key, visible, color, opacity })` | 登記一組星座連線（預設隱藏）。`defs` 的格式見 README「樓層星座與傳說」。 |
| `showConstellations(key, on)` | 顯示或隱藏一組星座連線。 |
| `projectEq(eq)` | 塔上赤道座標方向在畫面上的位置（NDC），給星名標籤用；在背後時回傳 `null`。 |
| `describe()` | 給 HUD 的摘要：時刻、太陽方位與仰角、月相、流星、日月蝕、層高。天幕和外緣的時刻：`domeTime`、`realTime`，`locked`（鎖定時刻）、`offsetHours`（時差）、`domeDayShift`（天幕比外緣早一天是 −1、晚一天是 +1），`hasProjection`（沒有投影區時頭上就是外緣的天空）。 |
| `dispose()` | 釋放所有 GPU 資源並從場景移除。 |

可以讀、不要改的欄位：

| 欄位 | 內容 |
|---|---|
| `lighting` | 給樓層的光照：`sunDir`、`keyDir`（太陽或月亮）、`keyColor`、`keyIntensity`、`isMoon`、`hemiSky`、`hemiGround`、`hemiIntensity`、`fogColor`、`fogDensity`、`night`（0～1）、`scotopic`（夜視程度 0～1）、`illuminanceLux`（水平照度）。 |
| `state` | 最近一次 `update()` 的 `skyState()` 結果。 |
| `preset`、`qualityName`、`quality`、`northDeg`、`ms` | 目前的預設、畫質、北方、塔鐘。 |
| `envIntensity`、`envHemiShare` | 環境光照強度（1.0）、旁邊半球光保留的比例（0.3），可以調。 |
| `group` | 天空的 three.js 群組（只用來除錯）。 |

### 其他

| 名稱 | 說明 |
|---|---|
| `createBlockedProxy(preset, { color })` | 給預設裡 `blocked` 區域的灰色占位網格（例如第 81 層的底盤）。樓層之後換成自己的模型。 |

---

## sky-core.js（純邏輯，不需要 three.js，Node 也能用）

### 版本與基本常數

| 名稱 | 說明 |
|---|---|
| `SKY_CORE_VERSION` | `'0.3.0'` |
| `OBSERVER` | 塔在地球上的位置：北緯 35°、東經 135°、UTC+9（#305）。 |
| `AINCRAD_LAUNCH_MS` | 2022-11-06 13:00 JST，開服第 1 天（SAO 正式開服日；從這天數日子是本專案的算法，不是原作的《艾恩葛朗特曆》，見 README「時鐘」）。 |
| `SUN_ANGULAR_RADIUS_DEG`、`MOON_ANGULAR_RADIUS_DEG` | 典型視半徑；實際值看 `sunState().radiusRad`、`moonState().radiusRad`。 |
| `EARTH_RADIUS_KM`、`MOON_RADIUS_KM`、`AU_KM` | 地球赤道半徑、月球半徑（NASA 蝕表的 k 值）、天文單位。 |

### 亂數與向量

| 名稱 | 說明 |
|---|---|
| `mulberry32(seed)` | 可重現的亂數產生器。共用天空**從不**用 `Math.random`，每一層看到的才會一樣。 |
| `hash01(a, b)` | 無狀態的整數雜湊 → [0, 1)。 |
| `azElToDir(az, el)`、`dirToAzEl(d)` | 方位角／仰角（度）和世界方向互換；`dirToAzEl` 回傳 `{ az, el }`。 |
| `raDecToVec(ra, dec)`、`vecToRaDec(v)` | 赤經／赤緯（度）和單位向量互換。 |
| `mul3(m, v)` | 3×3 矩陣乘向量。 |
| `angularDistanceDeg(a, b)` | 兩個方向的夾角（度）。 |

### 塔鐘

| 名稱 | 說明 |
|---|---|
| `AincradClock` | 塔鐘，預設就是現實時間。`tick(dt)` 每幀呼叫並回傳 ms；`sync()` 回到現實時間；`setMs(ms)`、`setHours(h)`、`setDate(y, m, d)`、`setSpeed(x)` 給示範頁、除錯用；`time` 是 `describeTime()` 的結果。 |
| `describeTime(ms)` | JST 的年月日時分、ISO 字串、開服第幾天（`aincradDay`）。 |
| `jstToMs(y, m, d, h, min)`、`jstMidnight(ms)` | JST 時刻轉 ms；某一刻所在那天的 JST 午夜。 |
| `julianDay(ms)` | 儒略日。 |
| `isSleighDay(ms)` | 是不是聖誕雪橇的日子（JST 12/24 00:00～12/26 24:00，每年）。 |
| `isFireworksTime(ms)` | 要不要載入跨年煙火（JST 12/31 23:55～1/1 00:11，每年）；煙火本身是 00:00 起的十分鐘。 |
| `FIREWORK_SHOWS` | 有煙火的夜晚：每列是 `{ id, day(year), words(year) }`，`day` 回傳 `[月, 日]`（JST 那天的 00:00 開始，沒有就回傳 `null`），`words` 回傳要寫的祝福，一句一組，組裡的每一項是一發：中文放一個字，英文放一個單字，一句最多六發。可以是空的。 |
| `fireworksNear(ms)` | 離 `ms` 最近的一場：`{ show, year, at }`，`at` 是那天 00:00 的 ms。只找 `ms` 那一年（JST）和前後各一年，都沒有就回傳 `null`。 |

### 太陽、月亮

| 名稱 | 說明 |
|---|---|
| `sunState(ms, observer?)` | 太陽：`eq`、`dir`、`az`、`el`、`raDeg`、`decDeg`、`distAu`、`radiusRad`。精度約 0.01°。 |
| `moonState(ms, forcePhase?, observer?)` | 月亮（地表觀測，含月球視差）：方向、月相 `phase`、亮面比例 `illumination`、距離、視半徑、`eclipse`。`forcePhase` 只給天幕用。精度約 0.3°；蝕的前後 ±4～6 小時改依 NASA 表的軌跡。 |
| `sunEclipticLonDeg(ms)`、`sunDistanceAu(ms)` | 太陽黃經、日地距離。 |
| `moonEcliptic(ms)`、`moonPhaseAt(ms)` | 月球黃經、黃緯、距離；月相。 |
| `obliquityDeg(ms)`、`gmstDeg(ms)`、`lstDeg(ms, lon)` | 黃赤交角、格林威治與地方恆星時（度）。 |
| `celestialMatrix(ms, lat?, lon?)` | 赤道座標 → 塔上世界方向的矩陣。日、月、星都經過它。 |
| `eqToWorld(ms, eq)`、`altAzToEq(az, el, ms)` | 赤道座標 → 世界方向；反過來，方位角／仰角 → 赤道座標。 |
| `observerGeocentric(ms, observer?)` | 觀測者離地心的位置（地球半徑單位），算視差用。 |

### 行星（v0.3）

| 名稱 | 說明 |
|---|---|
| `PLANETS` | `['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']`。 |
| `PLANET_FACTS` | 每顆行星的中文名 `zh`、赤道半徑 `radiusKm`、顏色 `bv`（B−V），土星、天王星另有自轉軸 `pole`（J2000 赤經、赤緯）和扁率。 |
| `planetState(name, ms, observer?)` | 一顆行星：`eq`、`dir`、`az`、`el`（真位置，要折射後的用 `apparentBody`）、`raDeg`、`decDeg`、離地球 `distAu`、離太陽 `sunDistAu`、相位角 `phaseAngleDeg`、亮面比例 `illumination`、離太陽的角距 `elongationDeg`、星等 `mag`、視直徑 `diameterArcsec`；土星另有 `ringTiltDeg`（環對地球的傾角）。 |
| `planetsState(ms, observer?)` | `PLANETS` 全部。 |
| `planetHeliocentric(name, ms)` | 日心位置（AU，J2000 黃道座標）；`'earth'` 是地月質心。 |
| `hasStarCatalog()`、`hasFloorHeights()` | 真實星表、各層天幕高度載入了沒有。 |
| `planetAbsMagnitude(name, alphaDeg, o?)` | Mallama & Hilton (2018) 的 V(1, α)；土星要 `o.ringDeg`，天王星要 `o.subLatDeg`。 |

### 日月蝕（NASA 表）

| 名稱 | 說明 |
|---|---|
| `setEclipseTable(json)`、`loadEclipseTable(url)` | 安裝蝕表（`loadEclipseData()` 會呼叫它）。 |
| `eclipseTableInfo()` | 蝕表的筆數、時間範圍、致謝文字。 |
| `eclipsesBetween(from, to, kind?)` | 期間內的蝕（`'solar'`、`'lunar'`、`'both'`）。 |
| `nextEclipse(ms, { kind, visible, atMax, umbral })` | 下一次蝕。`visible` 只要塔上看得到的；`atMax` 食甚時日月在地平線上；`umbral` 跳過只有半影的月蝕。 |
| `eclipseState(sun, moon)` | 這一刻的蝕：日蝕的食分、遮蔽比例，月蝕的本影／半影食分、月面亮度。沒有蝕時回傳 `null`。 |
| `eclipseCircumstances(e, observer?)` | 一次蝕在塔上的當地情況：看不看得到、初虧／食甚／復圓時刻、食分、食甚時的仰角。 |
| `lunarShadowBrightness(d, umbra, penumbra)` | 月面某一點在地影中的亮度。 |
| `ECLIPSE_WINDOW_H` | 依表修正月球軌跡的時間窗：完整 4 小時、6 小時淡出。 |
| `UMBRA_BRIGHTNESS` | 全食時月面的亮度（0.04，為了看得見而調的值）。 |

### 星空

| 名稱 | 說明 |
|---|---|
| `POLE_STAR` | 塔的天極星：`{ hr: 6134, name, provisional }`。名稱「紅玉星」已在 [#305](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7774665990) 核准，`provisional` 是 `false`。星座定義裡寫 `ref: 'POLE_STAR'` 就會指到它。 |
| `SKY_TRANSFORM_SPEC`、`SKY_TRANSFORM` | 真實 J2000 → 塔上赤道座標的「旋轉＋鏡像」規格與矩陣。 |
| `IDENTITY3`、`skyTransformFor(mode)` | 單位矩陣；`'aincrad'` 或 `'earth'` 用的矩陣。 |
| `GALACTIC_POLE`、`GALACTIC_CENTER` | 真實銀河北極、銀心（轉換前）。 |
| `parseStarFile(buffer)`、`loadStarCatalog(url)`、`setStarCatalog(raw)` | 讀星表檔、安裝星表。 |
| `proceduralCatalog({ seed, count })` | 沒有星表檔時用的替代星表（統計上像真的星空）。 |
| `getStarCatalog({ mode })` | 轉換後的星表（位置、星等、顏色、HR 索引）。 |
| `starIndexByHr(cat, hr)`、`starInfo(cat, hr, ms?)`、`starsNear(cat, eq, r, maxMag)` | 查一顆星、某一刻的位置、某方向附近的亮星（挑星座的星用）。 |
| `resolveConstellation(cat, def)` | 把用 HR 編號寫的星座定義解析成星點和連線；找不到的星列在 `warnings`。 |
| `constellationAltAz(con, ms)`、`nextCulminationMs(eq, ms)` | 星座各星在某一刻的方位與仰角；某方向下一次過南中天的時刻。 |
| `starStats(cat?, maxMag?)` | 星表統計（各星等的數量、最近鄰比例）。 |
| `bvToKelvin(bv)`、`kelvinToLinearRGB(k)` | 色指數 → 色溫 → 線性 RGB。 |
| `starLuminance(m)`、`starSizePx(m)` | 星等 → 亮度、星點大小。 |

### 流星

| 名稱 | 說明 |
|---|---|
| `METEOR_SHOWERS`、`SPORADIC_RATE_PER_HOUR` | 全塔共用的流星雨表（極大期依真實的太陽黃經）、偶發流星的時率。 |
| `meteorActivity(ms)` | 這一刻正在活動的流星雨和時率。 |
| `meteorsBetween(ms0, ms1, { rateScale })` | 期間內的每一顆流星（同一時刻每一層都一樣）。 |

### 大氣（CPU 版，算光和霧的顏色用）

| 名稱 | 說明 |
|---|---|
| `ATMOSPHERE` | 散射係數（Rayleigh、Mie、臭氧）。 |
| `sunTransmittance(sunDir, { altitude, turbidity, rayleigh })` | 陽光穿過大氣後的 RGB 透射率。 |
| `skyRadiance(viewDir, sunDir, { altitude, ... })` | 某方向的天空亮度（RGB）。 |

### 大氣折射

公式見 Meeus《Astronomical Algorithms》第 16 章；氣壓、溫度用標準大氣（ISA），在 `atmosphereAltitudeM(f)` 的高度取值，所以樓層越高折射越小。

| 名稱 | 說明 |
|---|---|
| `refractionScale(altitudeM)` | 折射的倍率 (P / 1010 hPa)·(283 K / T)：海平面 0.985、第 1 層 0.89、第 100 層 0.30。 |
| `refractionDeg(elDeg, altitudeM)` | 真高度 → 要加上的折射（度，Sæmundsson 公式）。海平面的地平線約 29′、45° 約 1′。 |
| `unrefractionDeg(apparentElDeg, altitudeM)` | 視高度 → 要減掉的折射（度，Bennett 公式）。視地平線約 34′。兩個公式互為反函數，誤差 0.1′ 以內。 |
| `refractDir(dir, altitudeM)` | 把方向往上抬（真 → 視），方位不變。 |
| `apparentBody(body, altitudeM)` | `sunState()`、`moonState()` 的結果改成看到的位置：`dir`、`az`、`el` 是視位置，真位置留在 `trueDir`、`trueEl`。 |

### 樓層、層高、外緣

| 名稱 | 說明 |
|---|---|
| `ACTS`、`actOf(floor)` | 地層聖經的十幕（每幕的樓層範圍與直徑）；某層屬於哪一幕。 |
| `floorRadiusM(floor)` | 樓層的名目半徑，只用來產生預設的天幕範圍。 |
| `FLOOR_STACK_DEFAULTS` | 層高模型的預設值：樓板厚度 25 m（暫定）、第 1 層海拔 1000 m、雲海在第 1 層下方 1570 m、大氣高度是否跟著層高（`false`）。 |
| `setFloorStack(o)`、`floorStack()` | 改層高模型（樓板厚度、天幕高度表等）；讀目前的設定。改完要對天空再呼叫一次 `setPreset()`。 |
| `loadFloorHeights(url)` | 安裝天幕高度表（`loadFloorHeightData()` 會呼叫它）。 |
| `domeHeightM(f)`、`floorStepM(f)`、`floorBaseM(f)`、`floorAltitudeM(f)` | 天幕高度；這一層到下一層的層高（天幕高度＋樓板）；離第 1 層地面的高度；海拔。 |
| `atmosphereAltitudeM(f)` | 大氣（天空顏色、陽光）是用哪個海拔算的。預設維持 v0.2 的值（1000 m＋每層 100 m）。 |
| `CLOUD_LAYER`、`HIGH_DECK_BETWEEN` | 主雲層（雲底在第 50～51 層之間、雲頂在第 75～76 層之間、約 35% 是雲隙；依上游 STRATA_BIBLE）；`HIGH_DECK_BETWEEN` 是 v0.2 的舊名（雲頂）。 |
| `edgeView(f)` | 某層外緣看出去的樣子：主雲層的雲底、雲頂（相對這一層地面）、`regime`（`below`／`inside`／`above`）、第 1 層下方雲海的高度、大氣高度、這一層的海拔。 |
| `cloudVisibilityM(depthM)` | 在主雲層裡、離雲層邊緣 `depthM` 的能見度。 |

### 風

| 名稱 | 說明 |
|---|---|
| `WIND_ORIGIN_MS`、`WIND_LAYERS` | 風的起點（開塔時刻）；共用的兩層風（高空雲層、雲海）和樓層投影雲的基準風速 8 m/s。 |
| `windAt(ms, layer)` | 某一刻的風：`{ vx, vz, speedMs, fromDeg }`。風向是氣象慣例（風**從**哪裡吹來）。 |
| `windDisplacementM(ms, layer)` | 從起點到這一刻空氣移動的距離 `[x, z]`（m）。純粹是塔鐘的函數：同一刻每一層看到的雲都在同一個位置。 |
| `floorWindLayer(preset)` | 樓層投影雲用的風（`clouds.speed` × 8 m/s、從 `clouds.windDeg` 吹來）。 |

### 樓層預設

| 名稱 | 說明 |
|---|---|
| `PRESET_DEFAULTS` | 所有欄位的預設值（凍結，不會被改動）。 |
| `LOCK_HOURS` | `time.lock` 的名稱對應的 JST 時刻。 |
| `deepMerge(base, over)` | 深層合併，`base` 不會被改。 |
| `resolvePreset(json)` | 預設值＋樓層覆寫＋這一層的外緣資料。`dome.heightM` 沒寫時用這一層自己的天幕高度。`domeShowsReal` 是 `true` 時，天幕就是真實天空（樓層沒改天幕的時刻、也沒寫天幕外觀，見 README「天幕預設就是真實天空」）。寫錯的值不會傳到繪製：不是數字的數值、不是 `#rrggbb` 的顏色、不是 `true`／`false` 的開關、不是文字的名稱、不認得的 `time.lock`、`weather.type`、`dome.lightingFrom` 用預設，超出範圍的數字夾回範圍，沒有色組的漸層當成關掉（`setPreset` 也一樣）。傳進來的物件不會被改動。 |
| `validatePreset(json)` | 檢查一份 preset，回傳錯誤訊息的陣列（空的就是可以照寫的用）。結果跟 `sky-preset.schema.json` 一致：欄位名稱（拼錯的名字會回報，`name` 裡可以加其他語言）、數值和顏色的型別與範圍、`true`／`false` 欄位（寫成字串 `"false"` 會回報）、文字欄位、`weather.type` 這類只收固定字詞的欄位、各形狀天幕區域需要的尺寸、漸層至少有一組有顏色的色組（`day`、`dusk`、`night`），null 只在 schema 允許的地方可以用。schema 寫不出來的另外再檢查：環的 `innerM` 要小於 `outerM`、霧曲線的時刻不能重複（相差不到 1 毫秒算同一刻）。測試會拿 schema 本身逐欄比對。 |
| `domeMs(ms, preset)` | 天幕顯示的時刻（`time.lock` 會固定 JST 的時刻）。 |
| `FOG_DENSITY_MAX` | 霧密度的上限 0.5（能見度約 3.5 m）。 |
| `fogDensityForVisibility(m, contrast = 0.05)` | 能見度（公尺）→ FogExp2 密度：√(ln(1/contrast)) / m，約 1.731 / m。 |
| `fogVisibilityM(density, contrast = 0.05)` | 反過來：密度 → 能見度（公尺）。 |
| `fogCurveDensity(curve, hours)` | `fog.densityCurve` 在某個時刻（JST 的小時，跨 24 小時循環）的密度。相差不到 1 毫秒的點只算一個（`validatePreset` 會回報），不是數字的點略過，所以不會算出 NaN。 |
| `fogDensityAt(preset, ms, { scale = 1 })` | 這一層在塔鐘時刻 `ms` 的霧密度（不含天氣與覆寫）：有曲線用曲線，沒有就用 `fog.density`；再乘上 `scale`（`setFogScale` 的倍數，不超過 `FOG_DENSITY_MAX`）。 |
| `fogFade(from, to, t, fadeS)` | 霧的漸變（`setFogOverride`、`setFogScale` 共用）：從 `from` 到 `to`、共 `fadeS` 秒的漸變，在第 `t` 秒的值。在 log 上做 smoothstep，能見度均勻變化；兩端是 0 也會剛好到。 |
| `skyState(ms, preset, { refraction = true })` | 這一刻的完整狀態：真實天空與天幕各自的太陽、月亮、星空矩陣、日月蝕、流星。日月預設是折射後看到的位置（`apparentBody`）；日月蝕用真位置算。 |

---

## 從 v0.2 升級到 v0.3

v0.2 是上游已合併的 PR #308。v0.3 改了下面這些地方，已經接上 v0.2 的樓層請對照檢查：

1. **載入資料**：`loadStarData()` 改成 `loadSkyData()`，才會有日月蝕和各層自己的天幕高度。只載星表也能跑，但沒有日月蝕、每層天幕都當 380 m。
2. **移除的常數**：`NOMINAL_FLOOR_STEP_M`、`TOWER_BASE_ALTITUDE_M`、`LOW_SEA_BETWEEN`。
   - 層高改用 `floorStepM(f)`、`floorBaseM(f)`。
   - 第 1 層海拔改用 `floorStack().towerBaseAltitudeM`。
   - 雲海高度改用 `edgeView(f).lowSeaY`。
3. **`floorAltitudeM(f)` 的意思變了**：v0.2 是「1000 m＋每層 100 m」，v0.3 依層高模型（天幕高度＋樓板）累加，例如第 80 層從 8.9 km 變成約 30.5 km（海拔；第 1 層地面以上約 29.5 km）。
   - 要算天空顏色、陽光的高度，改用 `atmosphereAltitudeM(f)`（預設還是 v0.2 的值）。
4. **`edgeView(f)`**：
   - `highDeckY`、`lowSeaY` 改由層高模型算出。
   - `altitudeM` 現在是大氣高度。
   - 新增 `regime`、`layerBaseY`、`layerTopY`、`depthInLayerM`、`aboveLayerM`、`floorAltitudeM`。
5. **`dome.heightM` 的預設**：v0.2 固定 380 m；v0.3 沒寫時用這一層自己的天幕高度（`data/dome-heights.json`，沒有的樓層用內插）。要固定值就在預設裡明寫。
6. **`clouds.speed` 的單位變了**：v0.2 依幀數推進（`speed: 1` 約等於每秒 720 m）；v0.3 的 1 = 8 m/s，而且雲的位置是塔鐘的函數，每一層同一刻看到的一樣。同一份 JSON 的雲會慢很多，v0.2 調過速度的樓層請重新確認。
7. **玩家顯示設定（新增）**：建構參數 `twinkle`、`reduceFlicker`、`nightVision`，方法 `setTwinkle`、`setReduceFlicker`、`setNightVision`、`comfort`。`reduceFlicker` 預設 `'auto'`：系統或共用選單開了「減少動態效果」，天空就自動減少閃爍，樓層不用改程式。
   - 星星閃爍預設是開的。**請在設定選單加上「減少閃爍」**（健康提醒）。
8. **環境光照（新增）**：`applyLighting()` 有傳 `scene` 時會設定 `scene.environment`（天空的 PMREM），半球光降到 30%。
   - 想維持 v0.2 的樣子：`sky.setEnvironment(false)`，或不要傳 `scene`。
9. **光照更新時機**：不要再直接改 `_lightTimer`，改用 `refreshLighting()`、`setLightingInterval()`。
10. **北方**：樓層的北方不是 −Z 時，用建構參數 `northDeg` 或 `setNorth(deg)`。不要旋轉 `sky.group`，那沒有作用。
11. **天極星**：星座定義可以寫 `{ "ref": "POLE_STAR" }`，不用寫死 HR 編號；`resolveConstellation()` 多回傳 `warnings`。
12. **日月的位置**：`moonState()` 改成地表觀測（含視差，最多約 1°），`sunState()`、`moonState()` 多了 `observer` 參數。
13. **`SKY_QUALITY`**：每個等級多了 `envSize`、`envEvery`、`twinkle`、`optics`、`nightGlow`。樓層自己改過等級參數的，要補上這幾個欄位。
14. **`resolvePreset()` 不再改動 `PRESET_DEFAULTS`**：修正 v0.2 的錯誤；先前依賴這個副作用的程式要改。
15. **大氣折射（新增）**：`skyState()` 的 `sun`、`moon` 預設是折射後的視位置，`el` 在地平線附近會比 v0.2 高最多約 0.5°，日出、日落的時刻也差 1～3 分鐘。
   - 要真位置：讀 `trueEl`、`trueDir`，或 `skyState(ms, preset, { refraction: false })`。
   - 整個關掉：建構參數 `refraction: false` 或 `setRefraction(false)`。
16. **霧隨時刻變化（新增，向下相容）**：preset 可以寫 `fog.densityCurve`（見 README「霧隨時刻變化」）；沒寫的樓層照舊用 `fog.density`。另有選用的 `fog.heightM`（霧層厚度）：寫了霧才會連天空、星星一起遮住，沒寫跟 v0.2 一樣。`fog.density` 的上限從 0.05 放寬到 0.5（能見度約 3.5 m）。
   - **`applyLighting()` 每次都會設定 `scene.fog.density`**，樓層程式直接改 `scene.fog.density` 會被蓋掉；要暫時改霧，請用 `sky.setFogOverride()`。
17. **行星（新增）**：天空多了水星到海王星（真實的位置和亮度）。不用改程式；不想要的話用建構參數 `planets: false` 或 `setPlanets(false)`。星星的 shader 也改成月亮會遮住它後面的星星（掩星）。
18. **漸進載入（新增，預設開啟）**：天空一建立先畫簡化版，完整的 shader 在背景編譯好才淡入，星星、流星、雨雪也是那時才出現。`loadSkyData()` 不用先 `await`。有載入畫面的樓層，在收掉載入畫面前 `await sky.precompile()`；要 v0.2 的行為（第一幀同步編譯）用 `progressive: false`。
19. **最低畫質 `minimal`（新增）**：`SKY_QUALITY_ORDER` 多了最後一級 `minimal`（mobile 再加上天空半解析度），`setAutoQuality` 預設最低降到它。樓層自己用等級名稱判斷的地方（例如 `name === 'mobile'` 才關陰影）要把 `minimal` 也算進去；只想降到 mobile 的樓層，傳 `minTier: 'mobile'`。
20. **第一次打開的編譯時間（內部改動，不用改程式）**：完整天空改成兩個 mesh 分兩次畫（真實天空 `skyMesh`，再用混合疊上本層投影的那一個，緊接在真實天空之後、跟不透明物件一起畫）；環境光改用簡化版天空的 shader 拍，而且在完整天空就緒之後才開始。樓層沒有直接動 `sky.group` 裡的 mesh 就不受影響。原因和量測見 README「放進樓層的載入流程」。
21. **低階手機一開始就是 `minimal`，自動降級變快**：`detectQuality()` 對低階手機（GPU 在低階名單上，或記憶體 2 GB 以下）回傳 `minimal`，不再是所有手機都 `mobile`；判斷依據用新的 `deviceProfile()` 看。`setAutoQuality` 改成完整天空就緒後才開始量，每段 1.5 秒而不是 90 幀，太慢（超過目標兩倍）一段就降。低階手機想用 mobile 的樓層，建立天空時直接指定 `quality: 'mobile'`。
22. **建立天空時就先編第一幀的 shader（內部改動，不用改程式）**：LUT 和簡化版天空在建構時就交給瀏覽器編，跟樓層建場景的時間重疊。簡化版的 shader 跟場景的燈光、陰影設定有關，所以建議**先加燈光、設好 `renderer.shadowMap.enabled`，再建立天空**；順序反過來也能跑，只是第一幀會再編一次（`loadTimings.earlyCompile` 是 `'miss'`）。
23. **霧的倍數（新增，向下相容）**：`sky.setFogScale(k, { fadeS })` 保留霧曲線的起落、只調濃淡（第 9 層在 #305 提到之後可能需要，先加上供試用）。`fogDensityAt()` 多了選用的第三個參數 `{ scale }`；sky-core 多了 `fogFade()`。
24. **天幕預設就是真實天空**：沒改天幕時刻、也沒寫天幕外觀（`atmosphere`、`clouds`、`stars`、`sun`、`moon`、`specials.aurora`、`fog.color`、`fog.horizonHaze`、`dome.seams`）的樓層，天幕直接顯示真實天空，跟外緣沒有交界，打光也改用真實天空。v0.2 時這種樓層的天幕是預設的晴空加 35% 的雲。主線上有天幕的 preset 都寫了外觀欄位，不受影響；要原本的樣子，寫上任何一個外觀欄位（例如 `clouds`）即可。
25. **天幕邊緣依角度淡入（新增 `dome.edgeFadeDeg`，預設 8°）**：天幕跟外緣同一時刻時，邊緣除了 `edgeFeatherM`，再從邊往內依看過去的角度淡入，低天幕的邊不再是一條線。鎖時間的樓層和 `blocked` 區不受影響；設成 0 就是 v0.2 的邊。
26. **天幕的大氣沒寫時跟外緣一樣；極光不再有條紋（內部改動）**：preset 沒寫 `atmosphere.turbidity` 時，天幕用外緣在這一層的空氣（主雲層以上比較乾淨；以前一律補 1）。主線上的 preset 沒有受影響的（第 76 層以上有天幕的第 88 層有寫）。極光的切片在中、高畫質也逐像素錯開，亮的極光不再出現一道道平行的波紋。
27. **雲的新畫法（預設開啟）**：天幕的雲和主雲層的雲底改成有撕碎的邊緣、分得出受光面和背光面。preset 的雲量、密度、顏色、風速照舊，不用改程式。想維持原本柔和的雲，在 preset 寫 `"clouds": { "style": "soft" }`。執行中要切換的話，等樓層自己的 `renderer.compileAsync()` 預熱結束再切。
   - `SKY_QUALITY` 每個等級多了 `clouds`（2、1 或 0），樓層自己整組換掉等級參數的要補上，沒寫當作 2。
   - 畫法參考第 43 層的天空，見 `CREDITS.md`。細節見 README「雲的畫法」。
