# 全塔共用天空 · Aincrad Shared Sky（prototype v0.3）

一套給第 1～100 層共用的天空，依 RFC [#305](https://github.com/waterdolphinkiller/sao-100-floors/issues/305)：**時間跟現實同步（日本時間、有四季）、太陽、月亮、星星、流星雨、日月蝕全塔一致**；**色調、天氣、特殊天象由各層用一份 JSON 覆寫**。
示範頁：[`docs/demos/sky-lab/`](../../demos/sky-lab/index.html)

> 世界觀：第 1～99 層頭頂的「天空」是系統投影在上一層底盤的**擬真天幕**（`lore/world-charter.md` §1）。第 100 層上方沒有樓層，本提案**建議**它直接面對真正的天空；實際怎麼做由第 100 層共創決定。天幕和外緣看到的是**同一片天空**，各層只多一層自己的色調和天氣，走到外緣不會看到接縫。天幕上的血月、極光、永夜都是投影出來的模擬天象，**不是魔法**。

> ⚠️ **健康提醒（光敏感、癲癇體質、容易暈眩的玩家）**
> 星星閃爍與色彩閃爍可能讓光敏感、癲癇體質或容易暈眩的玩家感到不適。**各樓層務必在設定選單提供關閉選項。**
> 一個開關就能處理：`sky.setReduceFlicker(true)`（或建立天空時傳 `reduceFlicker: true`）。預設是 `'auto'`：玩家的系統開了「減少動態效果」，或樓層照共用選單的做法在 `<body>` 加上 `still`，就會自動打開（見下方「跟共用選單的「減少動態效果」連動」）。打開後它做的事如下：
> - **星星閃爍**（亮度）與**色彩閃爍**（地平線附近的亮星閃出不同顏色）：完全關閉。
> - **極光**的光束抖動：放慢到約 1/7（preset 的 `speed` 開到最大 10 也慢於每秒 1 次），整體的緩慢飄動保留。
> - **流星**：亮度上限壓低（沒有大火球），改成平滑地淡入淡出。流星仍可能出現：開始的時間按塔鐘分格，每一格最多一顆。加速預覽時，樓層要把倍率傳進 `update()` 的 `previewSpeed`，格子才會跟著倍率變寬（換算成真實時間約一秒一格）。這不是「任意連續一秒最多一顆」的保證：跨兩格的一秒裡可能有兩顆。
> - **雨雪**：天空自己的雨雪（preset 的 `weather`）落下和飄動的速度降到 0.3 倍。
> - **畫面抖色**（dither）：改成靜止的圖樣，不再逐幀變化。
>
> 以上就是它做的全部事情。雲跟著風飄、極光整體飄動屬於緩慢的移動，沒有改。[#305 定案](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7880816217)要求「減少動態效果」開著時，全畫面每秒的亮度閃動不超過 3 次（見下方「跟共用選單的「減少動態效果」連動」）。為了檢查共用天空，我們在 sky-lab 固定鏡頭，每 1/30 秒擷取一幀，每段 300 幀：這次抽測的 4×4 分格平均相對亮度，沒有出現達到門檻的成對明暗變化。分格平均會稀釋小範圍的變化；結果也不涵蓋紅色閃光、樓層的後處理、鏡頭前天氣、選單或技能等其他圖層。樓層接入後，仍要驗證玩家看到的合成畫面。
>
> 共用天空本身**沒有閃電**。樓層自己做的閃電、爆炸、閃光等效果，也請一起接到同一個開關。設定方式見下方「玩家顯示設定」。

## 檔案

| 檔案 | 內容 |
|---|---|
| `API.md` | 所有公開函式的參考、10 行快速上手、**從 v0.2 升級的注意事項** |
| `sky-core.js` | 純邏輯（不依賴 three.js）：塔鐘（現實時間、JST）、真實太陽和月亮（真實月相、月球視差）、日月蝕（NASA 表）、真實星表載入與「旋轉＋鏡像」、用 HR 編號定義星座、流星雨、層高與外緣模型、預設合併與驗證、大氣散射的 CPU 版 |
| `sky-render.js` | three.js（WebGLRenderer、WebGL2 GLSL）：天空 shader、sky-view LUT、星點、月亮、太陽、日月蝕、雲、極光、流星、雨雪、星座線、畫質分級、給樓層的燈光與霧、天空的環境光照（PMREM）、遮擋區的占位網格 |
| `sky-sleigh.js` | 聖誕雪橇的剪影，只有 12/24～12/26 才會載入，見「節日小彩蛋：聖誕雪橇」 |
| `sky-preset.schema.json` | 樓層預設的 JSON Schema（draft 2020-12） |
| `presets/*.json` | 範例：F22 晴空、F55 飄雪、F80 雲海之上、F68 永夜血月（範例，示範長夜與紅月，非第 68 層定案）、F88 極光（範例）、F100 真正的天空（本提案的建議，範例） |
| `data/bsc5.bin` | Yale Bright Star Catalogue 5（9,096 顆，91 KB，真實、未旋轉的 J2000 資料），見 `CREDITS.md` |
| `data/eclipses.json` | NASA 2001～2100 年日蝕 224 次、月蝕 228 次（33 KB），見 `CREDITS.md` |
| `data/dome-heights.json` | 各層 `environment.yaml` 的天幕高度，由 `scripts/build_sky_dome_heights.py` 產生。網站部署時會自動重產，樓層改了天幕高度不用自己重跑 |
| `regress/` | 回歸截圖：`scenes.json`（20 個場景）、`baseline/`（基準圖，320×180 PNG）、`index.html`（比對頁）。用 `scripts/sky_regress.py` 執行，見下方「回歸截圖」 |
| `scripts/test_sky_core.mjs`（repo 根目錄） | 數值回歸測試，不需要瀏覽器：`node scripts/test_sky_core.mjs`（Node 20.19 以上）。比對 Meeus 的日月位置範例、NASA 日月蝕表每一筆的食分與時長、NASA JSEX 在塔上（35°N 135°E）的 35 次當地日蝕、層高、風、紅玉星的位置、預設不被改動。CI 的 `shared-sky` 工作會跑它和 `build_sky_dome_heights.py --warn`（表過期只出警告，不擋樓層的 PR） |
| `constellations/` | `floor-080.sample.json`（第 80 層用 HR 編號綁定紅玉星和空白名板的範例）、`earth-reference.json`（地球星座，只用來比對「認不出來」） |

## 接入

```js
import { AincradClock } from '../../shared/sky/sky-core.js';
import { AincradSky, loadSkyData, loadPreset } from '../../shared/sky/sky-render.js';

await loadSkyData();                                    // 一次就好：星表、日月蝕表、各層天幕高度
const sky = new AincradSky({ renderer, scene, camera, preset: await loadPreset('../../shared/sky/presets/floor-022.json') });
const clock = new AincradClock();                       // 就是現實時間（JST）
// 每幀：
sky.update(clock.tick(dt), dt);
sky.applyLighting({ sun: dirLight, hemi: hemiLight, fog: scene.fog, scene });   // 傳 scene 才有環境光照
```

天空是跟著相機的盒子（深度在最遠處，不寫深度），樓層的任何物件都會自然擋住它；星星、流星、星座線也一樣。

完整的函式列表見 [`API.md`](API.md)；已經接上 v0.2 的樓層，請看其中的「從 v0.2 升級到 v0.3」。

### 放進樓層的載入流程（v0.3）

天空最花時間的是**編譯 shader**（雲層、極光這些都在裡面），不是下載：星表 91 KB、日月蝕表 33 KB、層高 1 KB。v0.3 的天空預設是「漸進載入」：

1. 一建立就先畫**簡化版的天空**：漸層、太陽、月亮，雲用平均顏色代替（月亮沒有表面細節，日全食沒有日冕）。它的 shader 很小，第一幀就出得來。
2. 簡化版的第一幀出現在畫面上之後，完整的 shader 才開始在背景編譯（three.js `compile` ＋瀏覽器的平行編譯 `KHR_parallel_shader_compile`，不卡住畫面）。編好以後，完整的天空在 1 秒內淡入，接著星星、行星在 1.5 秒內淡入。流星、雨雪、星座線也是這時才出現。
3. 星表晚到也沒關係：星星等它到了才淡入（不會先出現程序產生的替代星空再換掉）。層高晚到，天空會重新套用一次 preset。

樓層有載入畫面的話，建議這樣接，進到樓層的第一幀就是完整的天空，不會有淡入：

```js
const skyData = loadSkyData();                          // 開始下載，不用等
const sky = new AincradSky({ renderer, scene, camera, preset });
// …樓層自己的載入（模型、貼圖）…
const t = await sky.precompile();                       // 等全部 shader 編好、星表等資料到齊
// （場景畫進自己的 render target 做後處理的樓層：sky.precompile({ renderTarget: 那個 target })）
console.log(t);                                         // 每個階段花了多久（sky.loadTimings）
// 收掉載入畫面，開始每幀 update / render
```

- 沒有載入畫面的樓層：不用 `await`，直接開始畫就好，天空會自己從簡化版淡入完整版。**第一幀之前不要 `await loadSkyData()`**（星表沒到也能畫），也不要讓其他下載排在它前面。
- 想讓資料更早開始下載：在 HTML 的 `<head>` 加上預先下載（路徑換成樓層到 `shared/sky/data/` 的相對路徑），它就跟 three.js 同時下載，`loadSkyData()` 會直接用下載好的：
  ```html
  <link rel="preload" href="../../shared/sky/data/bsc5.bin" as="fetch" crossorigin>
  <link rel="preload" href="../../shared/sky/data/eclipses.json" as="fetch" crossorigin>
  <link rel="preload" href="../../shared/sky/data/dome-heights.json" as="fetch" crossorigin>
  ```
- `sky.ready`：完整的天空編好、開始顯示了沒有。
- `sky.loadTimings`：下載（`data.stars`、`data.eclipses`、`data.heights`）、編譯（`compileMs`）、第一幀（`firstFrameMs`）、完整天空就緒（`readyMs`）、星星開始淡入（`starsMs`），單位都是 ms；`createdAt` 是頁面開始後多久建立天空（包含下載 three.js）。`earlyCompile` 是 `'hit'` 時，第一幀用的就是建立天空時先編的那份 shader（見下面「先編第一幀的 shader」）。
- **先編第一幀的 shader**：建立天空時，第一幀要用的兩個 shader（LUT 和簡化版天空）就先交給瀏覽器編，瀏覽器在 GPU 行程裡編，樓層同時可以繼續建場景、下載模型，第一幀只要等還沒編完的部分。簡化版天空的 shader 跟場景的燈光、陰影設定有關，所以**先把燈光加進場景、設好 `renderer.shadowMap.enabled` 和 tone mapping，再建立天空**；之後才改的話，第一幀會再編一份（`loadTimings.earlyCompile` 是 `'miss'`）。有後處理的等級（high、medium）不先編，因為那時樓層多半畫進自己的 render target，用的是另一份 shader。樓層自己的材質也可以這樣做：場景建好、還在等別的東西時，先 `renderer.compile(scene, camera)` 再 `renderer.getContext().flush()`。
- 要跟 v0.2 一樣「第一幀同步編譯全部」：建構參數 `progressive: false`。
- **場景畫進自己的 render target 的樓層**（後處理）：three.js 在 render target 裡用的是另一組 shader（不做色調映射）。漸進載入會照簡化版天空第一次畫到的地方去編；`precompile()` 在還沒畫過時預設編螢幕用的，所以要傳 `{ renderTarget }`。
- 換畫質等級（`setQuality`、自動降級）還是同步編譯，切換那一下會頓一下。
- **沒有平行編譯的裝置**（`loadTimings.parallelCompile` 是 false，量過的兩支 Android 手機都是）：瀏覽器沒辦法在背景編譯，每個 shader 編譯時畫面都會停住。天空會在簡化版出現之後**一次編一個**，中間讓畫面動一下，把一次長停頓拆成幾次短的（真實天空、投影各一次最久）。這類裝置建議放在載入畫面後面 `await sky.precompile()`。

**為什麼第一次打開比較慢、怎麼縮短的**：Windows 上的 Chrome、Edge 是把 WebGL 轉成 Direct3D 再編譯（ANGLE ＋ D3D 的 shader 編譯器），這個編譯器會把每個函式展開、每個迴圈攤平，shader 一大，編譯時間就不是等比例、而是暴增。v0.3 一開始的天空 shader 在 Intel UHD Graphics 要 32 秒，之後第一次畫環境光又卡 15 秒。現在的做法：
1. **迴圈不讓編譯器攤平**（迴圈次數加上一個永遠是 0 的 uniform，編譯器算不出次數）。
2. **大的函式只呼叫一次**：開放天空（`openSky`）原本在不同分支裡被呼叫 4 次、雲海下方（`underWorld`）2 次，編譯器會各複製一份；改成先算一次再共用。
3. **完整天空拆成兩個 shader、分兩次畫**：真實的天空，再把本層的投影（天幕）用透明度疊上去。兩半各自編譯快很多，而且可以同時編。投影的邊緣（羽化帶）因此改成在色調映射之後混合，看起來幾乎一樣。
4. **環境光改用簡化版天空的 shader** 拍：模糊成小 cube 之後光的效果一樣，原本這個要再編一次完整 shader（跟畫面那份一樣久）。環境光也改成在完整天空就緒之後才開始編。
5. **簡化版天空先編、先畫**，大的 shader 等它的第一幀出現在畫面上（兩幀之後）才開始編，不跟它搶編譯的執行緒。簡化版本身也再縮小：日月在天幕和真實天空各畫一次，月亮表面的雜訊和日冕佔了它大半的編譯時間，簡化版裡拿掉了；日月也只算一次（這個像素主要是天幕就用天幕的日月，否則用真實天空的），同一台筆電上簡化版又少了約四分之一（0.44 → 0.33 秒）；日全食時地平線一圈的光、黃道光、天幕的接縫也不在簡化版裡（再少約 15%，0.36 → 0.29 秒）。

在 GeForce RTX 4060 Laptop GPU 的筆電（一樣是 D3D11）量，第一次（沒有快取）的編譯：全部加起來從 14.6 秒降到 3.7 秒（真實天空 1.4、投影 1.1、環境光 0.7、星星 0.3 秒），簡化版天空從 0.7 秒降到 0.35 秒。漸進載入（medium）：第一幀 0.6 秒、完整天空 2.3 秒、環境光 3.0 秒，中間沒有其他停頓。在同一台筆電上把平行編譯關掉、模擬手機（mobile）：第一幀 0.4 秒，之後停頓兩次（0.8、0.6 秒），完整天空 2.4 秒。原本要 32 秒的 Intel UHD Graphics 筆電（db2799e）：第一次打開，完整天空 3.5 秒就緒（從建立天空算起），第一幀從頁面開始 0.9 秒（見「效能量測」的載入時間表）。

**手機第一次打開的停頓**：沒有平行編譯的手機，第一幀要用到的 shader 會在第一幀一起編：簡化版天空、LUT，還有樓層自己的材質（sky-lab 的地面、建築是 three.js 的內建材質）。Mali-G52 的手機第一次打開，第一幀前停了 1.27 秒（326d609）。sky-lab 的 `?load=1&cold=1` 會列出每個 shader 各編了多久，可以看出慢的是天空還是樓層自己的材質。bf3892b 在 Mali-G52 的手機上量：第一幀前 744 ms 的編譯裡，簡化版天空 491 ms、LUT 53 ms，sky-lab 的材質 201 ms。之後加了「先編第一幀的 shader」：在筆電上關掉平行編譯模擬手機，樓層建場景花 0.3 秒的話，第一幀從 0.32 秒降到 0.03 秒。

**sky-lab 自己的問題**（樓層也要注意）：原本 sky-lab 在畫第一幀之前會先等星表下載完，而且資料要等預設檔都下載完才開始下載。Mali-G52 的手機上星表要 3 秒，所以第一幀被拖到 4～6 秒。現在資料在頁面一開始就下載（上面的 `preload`），第一幀不等資料。three.js 也改用壓縮過的版本（`three.module.min.js`，檔案小一半，手機解析也比較快）。

### 樓層光照什麼時候更新

`applyLighting()` 用的光照（`sky.lighting`）不會每幀重算：
- **平常**：每隔 `lightingInterval` 秒（真實時間，預設 0.1）重算一次。
- **塔鐘一次跳超過 5 分鐘**（例如 `clock.setMs()` 跳到別的時刻）：下一次 `update()` 會立刻重算，環境光照也會一起重拍。
- 要在同一幀拿到某個時刻的光照，先 `update()` 再 `refreshLighting()`。例如測試時把時鐘固定在參考時刻，或時間只差幾分鐘、不會觸發自動重算時。

```js
clock.setMs(refMs);
sky.update(refMs, 0);
sky.refreshLighting();           // 現在就依 refMs 重算；{ environment: false } 則不重拍環境光照
sky.applyLighting({ sun, hemi, fog: scene.fog, scene });

sky.setLightingInterval(0);      // 每幀都重算（秒；預設 0.1）
```

不要再直接改 `_lightTimer` 等私有欄位，之後的版本可能會改名。

### 玩家顯示設定（閃爍、夜視）：放進樓層的設定選單

這些是**玩家**的顯示偏好，不是樓層 preset 的欄位。樓層要把它們放進自己的設定選單；sky-lab 的「顯示與舒適度」面板是示範。

```js
const sky = new AincradSky({ renderer, scene, camera, preset, twinkle: 1, reduceFlicker: 'auto', nightVision: true });
sky.setTwinkle(0.5);           // 星星閃爍強度 0～1（1＝真實，預設；0＝星星不閃）
sky.setReduceFlicker(true);    // 減少閃爍：星星不閃、極光抖動放慢、流星淡入淡出（見上方健康提醒），優先於 setTwinkle
sky.setReduceFlicker('auto');  // 回到自動（預設）：跟著系統和共用選單的「減少動態效果」
sky.setNightVision(false);     // 夜視（浦金野效應），預設開
sky.comfort;                   // 目前的設定 { twinkle, reduceFlicker, reduceFlickerAuto, nightVision }
```

- **建議**：設定選單預設「星星閃爍：開」，並在旁邊放一個醒目的「減少閃爍」選項；「減少閃爍」預設的 `'auto'` 已經會跟著作業系統和共用選單的「減少動態效果」，見下一節。
- 夜視效果只套用在天空上。`sky.lighting.scotopic`（0～1）和 `sky.lighting.illuminanceLux` 會提供給樓層，讓樓層自己的後處理也能做同樣的處理。

### 跟共用選單的「減少動態效果」連動

共用選單 [`aincrad-ui`](../aincrad-ui/README.md) 的設定頁有「減少動態效果」（`prefs.quiet`）。[#305 定案](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7880816217)：它是**全畫面的無障礙開關**，玩家開一次，整個畫面都照它：

- 範圍：選單動畫、天空的閃爍、流星、極光、近景雨雪和泛光（bloom）。
- 開著時，畫面每秒的亮度閃動不能超過 3 次。
- 優先序最高：劇情或樓層覆寫天空的時刻和天氣時，也不能把它關掉的效果打開（見「劇情和樓層覆寫共用天空的時刻與天氣」）。

照 aincrad-ui 的 README，玩家打開時，樓層要在 `<body>` 加上 class `still`。天空的 `reduceFlicker` 和[鏡頭前天氣](../near-weather/README.md)的 `reduceMotion` 預設都是 `'auto'`，會自己跟著下面兩個來源，**樓層不用多寫程式**：

- 作業系統的「減少動態效果」（`prefers-reduced-motion: reduce`）；
- `<body class="still">`，也就是共用選單的「減少動態效果」。

任一個開著，兩個模組就一起照它；玩家中途切換，也會馬上跟著變。

| 效果 | 誰負責 | 開著時 |
|---|---|---|
| 星星閃爍、色彩閃爍 | 天空 | 完全關閉 |
| 流星 | 天空 | 亮度上限壓低，平滑地淡入淡出；開始的時間一秒一格，每格最多一顆 |
| 極光 | 天空 | 光束抖動放慢到約 1/7，整體的緩慢飄動保留 |
| 天空自己的雨雪（preset 的 `weather`） | 天空 | 落下和飄動的速度降到 0.3 倍 |
| 節日小彩蛋 | 天空 | 不出現 |
| 鏡頭前的雪、雨、霧 | 鏡頭前天氣 | 速度降到 0.3 倍，雪片轉得更慢，關掉鏡頭水珠 |
| 選單動畫 | 共用選單 | 樣式自動支援；遊戲自己切換時傳 `animate:false`（見 aincrad-ui 的 README） |
| 泛光（bloom）、閃電、爆炸、技能閃光 | **樓層** | 樓層自己接同一個開關，例如調低或關掉泛光；閃光類效果每秒不超過 3 次 |

```js
// 樓層的設定頁（照 aincrad-ui README 的接法）：啟動時和每次切換都呼叫同一個同步函式
function syncQuiet() {
  document.body.classList.toggle('still', Boolean(prefs.quiet));
  syncSettings(dialog, prefs);
  // 天空和鏡頭前天氣不用另外呼叫：兩者預設 'auto'，自己會跟著系統設定和 <body class="still">
}

syncQuiet();                 // 啟動時（讀完存檔之後）

function onToggleQuiet() {   // 收到 toggle-quiet 時
  prefs.quiet = !prefs.quiet;
  syncQuiet();
}
```

- `still` 只寫玩家在選單裡的選擇。不要在按鈕的回呼裡把當下的系統設定一起寫進去：系統設定之後關掉時，class 不會跟著拿掉。天空和鏡頭前天氣本來就會自己跟著系統設定。
- 樓層自己的泛光或遊戲 UI 也需要「實際是否開著」時，在同步函式裡算 `prefs.quiet || matchMedia('(prefers-reduced-motion: reduce)').matches`，啟動、選單切換和系統設定的 `change` 事件都重算一次，卸載時解除監聽。要把兩者合起來寫進 `still` 的樓層也一樣。
- 想把「減少閃爍」做成另一個獨立開關的樓層，呼叫 `sky.setReduceFlicker(true)` 或 `false`（鏡頭前天氣是 `setOptions({ reduceMotion: true })` 或 `false`）；傳 `'auto'` 回到自動。全畫面的「減少動態效果」開著時，不要把先前儲存的單項關閉值套回模組；如果模組已經套過單項關閉值，打開全畫面開關時也要主動把該模組切到開啟或自動。單項偏好另存，關掉全畫面開關後才套回（見下方 `syncOverrides()`）。
- 建立天空時傳 `reduceFlicker: false`，自動跟隨就會關掉。存檔裡還沒有玩家的選擇時，請傳 `'auto'` 或乾脆不傳。
- `sky.comfort.reduceFlicker` 是目前實際的狀態，`sky.comfort.reduceFlickerAuto` 表示是否在自動跟隨；鏡頭前天氣看 `getState().reduceMotion`。
- 在 sky-lab 的「顯示與舒適度」面板可以試：「減少閃爍」選「自動」，再勾「模擬共用選單的『減少動態效果』」。

沒有單項設定的樓層用上面的 `syncQuiet()` 就夠了。有單項設定的樓層，可以把下面的邏輯放進同步函式（天空和鏡頭前天氣都建立之後），讀檔、切換全畫面開關和改單項選擇時都重算。單項值是 `true`、`false` 或 `'auto'`：

```js
// savedSky、savedNear 是玩家自己存的單項選擇；不要用被全畫面開關強制之後的實際值覆寫它們
function syncOverrides(prefs, sky, near, savedSky, savedNear) {
  document.body.classList.toggle('still', Boolean(prefs.quiet));
  sky.setReduceFlicker(prefs.quiet ? true : (savedSky ?? 'auto'));
  near.setOptions({ reduceMotion: prefs.quiet ? true : (savedNear ?? 'auto') });
}
```

全畫面開關關著時，明確的單項值照原本的 API 生效，`'auto'` 仍跟著系統設定。

### 星座連線與名稱：遊戲預設不顯示

天空只畫星星本身。**星座連線和名稱不屬於天空，遊戲預設一律不顯示**；由各層自己決定什麼時候顯示（例如打開星圖、某段劇情），樓層名稱也由各層的 UI 負責：

```js
sky.setConstellations(myFloorConstellations, { key: 'f080' });   // 先登記，預設隱藏
sky.showConstellations('f080', true);                             // 星圖打開時才顯示
```

示範頁的星座線與名稱是對照用的輔助線，預設關閉，面板上可以打開（或網址加 `?lines=1`）。

### 節日小彩蛋：聖誕雪橇（12/24～12/26）

每年 12/24 00:00 到 12/26 24:00（UTC+9），天邊每隔幾分鐘有一架聖誕雪橇剪影慢慢飛過，寬約 10°，高度角約 10～20°，一次約 26～38 秒。用這套天空的樓層預設就有，不用改程式；不想要的樓層這樣關掉：

```js
new AincradSky({ renderer, scene, camera, preset, sleigh: false });   // 或之後呼叫 sky.setSleigh(false)
```

- **看現實時間**，不看樓層傳給 `update()` 的塔鐘：把時間固定或加速的樓層，活動日期一樣準，飛行也不會變快。同一刻每一層看到的是同一趟、同一個方向。
- 剪影畫在最遠處，地形、建築和樓層自己的不透明天幕都會擋住它。單色、不發光，白天是比天空暗很多的灰，晚上是比天空亮的淺灰。
- 「減少閃爍」（`reduceFlicker`）開著時不出現；`freezeAnimation()` 固定動畫時也不出現，所以回歸截圖不受日期影響。
- 平常日子不下載、不建立、不繪製，每幀只看一次時間。載入或執行出錯時在 console 留一則警告，天空照常。
- 測試時可以指定時刻。例如在 sky-lab 的 console 從 12/24 20:00 開始跑：

```js
const t0 = __skyLab.jst(2026, 12, 24, 20), s = Date.now();
__skyLab.sky.setSleigh(true, () => t0 + Date.now() - s);
```

### 示範頁的網址

sky-lab 的網址會跟著畫面更新，貼給別人就看到同一個畫面（「複製連結」按鈕）；「截圖」下載目前畫面的 PNG。只記跟預設不同的地方：

| 參數 | 意思 |
|---|---|
| `preset=floor-080` 或 `floor=60` | 範例預設；或任一層（只用預設值） |
| `t=2026-11-06T21:00`、`sp=60` | 塔鐘（日本時間，到分）與倍速，沒有 `sp` 就是暫停；沒有 `t` 就是跟現實同步。舊的 `date=2026-11-06&h=21` 也能用 |
| `view=rim`、`yaw=-180&pitch=30`、`fov=50`、`pos=12.5,-30` | 站位（`mid`／`rim`／`rimUp`／`south`）、視角（度）、視野、走動後的位置（x,z）。`yaw` 是方位角的負值（`yaw=-120` 看方位 120°）。`fov` 在網址裡可以小到 1°（望遠，看日月的圓盤），用滾輪只能到 18° |
| `q=low` | 畫質；沒寫就是自動（含自動降級） |
| `sv=dome`（或 `sv=rim`） | 只看天幕（天幕蓋滿整片天空）或只看外緣（沒有天幕），同一個時刻、鏡位、畫質下比對兩者的顏色；面板上的「匯入本機 preset」可以先驗證、再套用還沒合併的樓層 preset（網址只記它的樓層） |
| `stars=earth`、`lines=1`、`meteors=20`、`post=1` | 地球原始星空、星座線、流星預覽 ×20、電影後處理 |
| `calm=1`（或 `calm=0`）、`tw=0`、`nv=0`、`env=0`、`refr=0`、`planets=0` | 減少閃爍開（或關；不寫是自動）、星星不閃、關夜視、關環境光照、關大氣折射、不畫行星 |
| `fog=6:15,12:300,18:15@30`、`fog=f9`、`fogScale=0.5` | 試樓層的霧曲線（時刻:能見度 m，`@` 後是霧層厚度 m）；`f9` 是第 9 層的例子；`fogScale` 是霧的濃淡倍數（`setFogScale`，0～3） |
| `slab=40`、`atmo=1` | 樓板厚度、大氣跟著層高 |
| `freeze=1`、`ft=2.5` | 固定動畫時間（`sky.freezeAnimation(2.5)`）：塔鐘也暫停時，每一幀都一樣，截圖可以重現 |
| `bench=1`、`report=/路徑` | 開啟後自動跑效能量測（跑完網址會拿掉這個參數）；有 `report` 時把結果 POST 回同一個網站的這個路徑 |
| `load=1`（也可加 `report=/路徑`、`cold=1`） | 只量這一頁的載入時間（`sky.loadTimings`，幾秒就好），也列出最慢的 20 個 shader 各編了多久（標出第一幀之前編的）；同一個網址開兩次，可以比較 shader 快取是冷的還是熱的。`cold=1`：每個 shader 對瀏覽器的快取都是新的，每次打開都是第一次的狀況 |

## 全塔共用（樓層不能改）

下面的塔鐘和計算方式一律不能改。[#305 定案](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7880816217)後，劇情和樓層可以在畫面上改變共用天空的時刻與天氣，但塔鐘不變，見「劇情和樓層覆寫共用天空的時刻與天氣」。

- **座標**：map +y＝北，方位角從北順時針。three.js：+X 東、+Y 上、−Z 北。
- **時鐘**：現實時間，以 JST 為準；觀測點在北緯 35°、東經 135°（日本標準時子午線，平均正午＝12:00；這是本專案的設定，原作沒有寫艾恩葛朗特在地球上的位置）。開服日數：本專案把 SAO 正式開服日 2022-11-06 當第 1 天來數日子（開服日出處 fandom〈Sword Art Online〉，二手資料）。這個算法是本專案的，不是原作的《艾恩葛朗特曆》（原作是替月份取名）。展示和開發可以預覽任意時刻與倍速（`AincradClock.setMs / setHours / setDate / setSpeed`）。
- **太陽、月亮**：Meeus 低精度公式，太陽約 0.01°、月亮約 0.3°，**月相就是今天真實的月相**。
- **行星（v0.3）**：水星到海王星，**位置和亮度都是真實的**，跟太陽、月亮一樣用真正的天空（不套用星空的旋轉＋鏡像），所以金星永遠在太陽 47° 以內，晨星、昏星的時刻也和現實一致。
  - 位置：JPL〈Approximate Positions of the Planets〉（Standish）的軌道根數表，從地球看並算入光行時，再轉成當天的春分點（和太陽、月亮相同），最後跟日、月、星走**同一個**塔上座標矩陣，所以北方、`setNorth`、各層的旋轉都一樣成立。
  - 亮度：Mallama & Hilton (2018) 的星等公式，含相位角（金星的盈虧、水星的明暗）、土星環的傾角（環越開越亮）、天王星露出的緯度。
  - 跟 JPL Horizons 比對 7 個日期（2003～2043 年）：位置差 1～3′（土星最多 8′，是軌道根數表本身的誤差），星等差 0.002 以內（火星省略了自轉和季節的小項，最多差 0.07）；塔上（35°N 135°E）的方位角和仰角也對過。測試資料在 `scripts/fixtures/sky/horizons-planets.json`。
  - 畫法：跟星星同一個 shader（大氣消光、薄雲的光暈、天幕／外緣、地平線、樓層的霧都一樣），星等上限也跟各畫質等級的星星相同（海王星約 7.8 等，只在 high、medium 畫得出來，也幾乎看不見）。行星有圓面，**幾乎不閃**（比約 2″ 大就平均掉，閃爍 ∝ (2″/θ)^(7/6)），只在很低的地方會閃一點。月亮會遮住它後面的星星和行星（掩星）。
  - **給樓主**：行星會在黃道附近慢慢移動，有時候會出現在你的星座裡（金星 −4 等、木星 −2 等，比任何恆星都亮）。傳說裡的「星」請綁 HR 編號的恆星，不要寫成某個位置上最亮的那顆。`sky.setPlanets(false)` 可以關掉，但正常遊戲請保持開啟。
- **大氣折射（v0.3）**：空氣讓光往下彎，所以日、月、星看起來比實際位置高。地平線附近約半度，仰角 45° 約 1′，天頂沒有。
  - 公式：真高度 → 視高度用 Sæmundsson，反過來用 Bennett（Meeus《Astronomical Algorithms》第 16 章），兩者互為反函數，誤差在 0.1′ 以內。
  - 再乘上氣壓和溫度的倍率 (P / 1010 hPa)·(283 K / T)，用標準大氣在 `atmosphereAltitudeM(f)` 的值：第 1 層 0.89、第 22 層 0.72、第 100 層 0.30。**樓層越高，空氣越稀薄，折射越小。**
  - 結果：第 1 層的太陽早約 2.8 分鐘升起、晚約 2.8 分鐘落下，第 100 層約 50 秒。貼著地平線的太陽和月亮會變扁（下緣被抬得比上緣多）。星星和星座線一起抬高；月蝕時地球影子的位置用真位置算，所以跟月面對得上。
  - `skyState()` 的日月預設就是視位置（`el`），真位置在 `trueEl`。樓層的光照也用視位置。`sky.setRefraction(false)` 可以關掉，給比對用。
  - 截圖對照：`regress/baseline/sunset-f090-refraction.png` 和 `sunset-f090-no-refraction.png`（第 90 層，太陽中心在真地平線下 0.13°；視野 2°）。
- **星表**：真實的 BSC5（位置、亮度、顏色都是真實數據）。再套一個固定的全域「旋轉＋鏡像」（`SKY_TRANSFORM_SPEC`），讓它不像地球的天空：
  - **紅玉星**＝HR 6134（Antares，V 0.96、B−V 1.83）放在天北極：全塔看它永遠在正北、仰角 35°，整片星空繞著它轉。程式裡是共用常數 `POLE_STAR`。
  - **空白名板**＝HR 8781、8775、15、39（裡面幾乎沒有亮星的大四邊形）：每年 11/6 21:00 JST 在正南中天，仰角約 31°（四顆星 22°～40°）。
  - 鏡像讓所有星形左右相反。地球的獵戶座、畢宿五、五車二變成永遠不升起；北斗七星還在，但倒過來而且左右相反（見「已知限制」）。
  - `getStarCatalog({ mode: 'earth' })`／`sky.setStarMode('earth')` 可以切回原始地球星空來比較。
- **天極星的名字全塔共用**：天極星 `POLE_STAR`（HR 6134，**紅玉星**）的名字是全塔共用的。樓層不能替它改名，也不能把它收進自己的星座另取名字；在自己的傳說裡寫到它沒問題，但要用共用的名字。**其他的星和星座都由各層自由命名。**（名稱為本專案原創，呼應原作第 100 層「紅玉宮（Ruby Palace）」；維護者已在 [#305](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7774665990) 核准。紅玉宮的出處：fandom〈Ruby Palace〉，引原作第 1 集第 22、24 章，未對照原書。）
- **星座**：位置共用、名字各層自取（天極星除外）。用 `resolveConstellation(cat, { stars: [{ hr, name }], lines })` 以 HR 編號綁定真實星；`starsNear()`、`altAzToEq()` 幫忙找候選星，`constellationAltAz()`、`nextCulminationMs()` 算某時刻的位置和中天時刻。完整教學見下方「樓層星座與傳說：給樓主的教學」。
- **流星雨**：8 個年度流星雨（太陽黃經決定日期，跟真實年份走）＋偶發流星，用時間雜湊決定，每層在同一刻看到同一顆流星。真實頻率（十二月流星雨極大約每小時 70 顆可見）；`meteorRateScale` 只給預覽用。
- **星星閃爍（v0.3，大氣湍流造成的閃爍）**：只有外緣真正天空的星會閃；天幕（上一層的底盤）和觀察者之間沒有大氣，所以不閃。
  - **強度看 airmass X**：人眼這種小口徑，閃爍指數 σ_I² ∝ X³（Reiger 1963, AJ 68, 395；Young 1967, AJ 72, 747 證實），也就是亮度起伏 σ_I ∝ X^1.5。天頂幾乎不閃，越靠近地平線越強；σ_I 超過約 1 就飽和。
    - 再乘上觀測高度的衰減 exp(−h / 8000 m)，用的是 Young 近似式裡的高度項，h 是天空所在的大氣高度。
    - 海平面的天頂取 σ_I = 0.07。第 22 層（3.1 km）是天頂 0.05、仰角 10° 約 0.6；第 100 層（10.9 km）是天頂 0.02、仰角 10° 約 0.24。
  - **統計和波形**：亮度是對數常態分布（Dravins, Lindegren, Mezey & Young 1997, PASP 109, 173）。起伏用四個頻段的雜訊（約 4、8、15、27 Hz），每顆星的相位都不同，不是正弦波。
  - **所有看得到的星都會閃**，接近肉眼極限的暗星會時隱時現。
  - **色彩閃爍**：接近地平線時，大氣色散讓紅光和藍光走不同路徑，三個色頻的起伏漸漸不同步（Dravins et al. 1997, PASP 109, 725），低空亮星會閃出不同顏色。
  - 月亮不閃。行星有圓面，幾乎不閃（見上面「行星」）。
  - 閃爍強度是**玩家設定**（`setTwinkle`、`setReduceFlicker`），不是 preset 的欄位，預設開；見上方健康提醒。
  - 截圖：`screenshots/twinkle-horizon-vs-zenith.webp`，第 100 層，仰角 6.4° 和 73° 的星，每格間隔 1/15 秒。
- **薄雲與光學現象（v0.3）**：
  - **薄雲下的星**：星不再是被雲「一刀切」地蓋掉。星光先依雲的透光率變暗，再加上一圈被小角度前向散射出來的柔和光暈；雲薄的時候光暈最明顯（佔比 0.6·τ·e^−τ，τ 是雲的光學厚度），雲厚到一定程度就整顆看不見。截圖：`screenshots/thin-cloud-stars.webp`。
  - **月華（corona）**：天幕的雲是水滴雲。薄雲飄到月亮或太陽前面時，水滴的繞射會形成藍白色的內圈和紅褐色的外緣，外面還有較淡的彩環。
    - 原理：Airy 繞射圖形 [2·J1(x)/x]²，x = π·d·sinθ/λ。水滴直徑 d 約 18 µm，所以第一圈紅環在約 2.5°；再對一個範圍的水滴大小取平均（Laven 2003, Applied Optics 42, 436；Gedzelman & Lock 2003, Applied Optics 42）。
    - 截圖：`screenshots/moon-corona.webp`。
  - **22° 暈與幻日、幻月**：從主雲層底下（第 1～50 層的外緣）往上看，在雲層變薄的地方（雲隙邊緣），太陽和月亮周圍會出現 22° 暈。
    - 22° 暈：冰的六角柱是 60° 的稜鏡，最小偏向角從紅光 21.54°（n = 1.306）到藍光 22.37°（n = 1.317），所以內緣銳利偏紅、外側偏藍而模糊、暈內的天空比較暗（Greenler 1980, *Rainbows, Halos, and Glories*；Tape 1994, *Atmospheric Halos*）。
    - 幻日、幻月：由板狀冰晶產生，依 Bravais 定律，斜射光線看到的折射率 n' = sqrt(n² − sin²e) / cos e，所以太陽越高，幻日離太陽越遠，約 60° 以上就消失。
    - 截圖：`screenshots/moon-halo-22.webp`。
  - 暈和月華的亮度都依雲的光學厚度乘上 τ·e^−τ：沒有雲就沒有，雲太厚光線出不來也沒有，只出現在薄雲處。
- **自然夜空（v0.3）**：
  - 各成分依 Leinert et al. 1998（A&AS 127, 1, *The 1997 reference of diffuse night sky brightness*）與 Jensen et al. 2001（SIGGRAPH, *A Physically-Based Night Sky Model*）。
  - **大氣輝光**：約 90 km 高的氧原子發光，呈淡綠色。依 van Rhijn 函數 1/sqrt(1 − (R/(R+h))² sin²z) 往地平線變亮，又被消光壓低，所以最亮的帶在仰角十幾度。消光每 airmass 約 0.23 等（海平面），塔越高消光越少。
  - **黃道光**：太陽系塵埃散射的陽光。天文暮光結束後（太陽低於約 −18°），沿黃道從太陽那一側的地平線升起一道光錐；反日點附近另有淡淡的對日照。亮度依 Leinert 的 S10 表簡化。由於北緯 35° 的黃道角度，春天傍晚的西方和秋天清晨的東方最明顯。截圖：`screenshots/zodiacal-light.webp`。
  - **夜視（浦金野效應）**：暗處由桿細胞接手，桿細胞的感光峰值約在 507 nm，色彩會變淡，暗的部分偏藍灰；月亮和亮星還在明視覺範圍，不受影響（Jensen et al. 2001；Thompson, Shirley & Ferwerda 2002, J. Graphics Tools 7(1), 1）。
    - 適應程度依真實的水平照度：日落約 400 lux、太陽 −6° 約 3 lux、−12° 約 0.008 lux、滿月約 0.25 lux、星光加大氣輝光約 0.0007 lux。高於約 3 lux 是明視覺，低於約 0.01 lux 是暗視覺，滿月的夜晚介於兩者之間（中間視覺）。
    - 可以用 `setNightVision(false)` 關掉。截圖：`screenshots/night-vision-purkinje.webp`。
- **雲的移動（v0.3）**：雲跟著風走，而風只跟塔鐘有關。所以全塔同一刻看到同樣的雲，快轉時間（`setSpeed`）雲也跟著變快，截圖可以重現。
  - 位移是從固定原點（開服那一刻）開始對風速積分。風速由三部分組成：穩定的風、一年的週期（冬天噴流最強）、幾個慢慢變化的擺動（週期幾小時到幾天），全部都有解析解，不必記錄狀態。風向和風速會慢慢飄移。
  - 速度採地球的典型值：中低雲約 5～15 m/s；卷層雲在對流層上部，跟著噴流的西風走，約 30～60 m/s，冬天最強，日本上空冬季常超過 70 m/s（Wallace & Hobbs 2006, *Atmospheric Science*, 2nd ed.）。
  - 實際用的值：
    - 主雲層（第 50～75 層之間，見下方「外緣與主雲層」）：從西南西吹來，平均 45 m/s，冬天約 60 m/s、夏天約 25 m/s。
    - 第 1 層下方的雲海：從西北吹來，約 8 m/s。
    - 各層天幕自己的雲：`clouds.speed` × 8 m/s，從 `clouds.windDeg` 吹來。
  - 越高的雲移動越快。
  - v0.2 每幀累加，速度約 720 m/s，太快了，而且每個頁面從開啟那一刻起算，彼此不同步。
  - 雲的雜訊改成有週期的 value noise。風造成的位移在 CPU 端用雙精度算，每個 octave 分別對週期取模，所以多年後也沒有浮點誤差。
  - `sky.wind` 提供各層此刻的風向和風速；API：`windAt()`、`windDisplacementM()`、`WIND_LAYERS`。
- **雲的畫法（`clouds.style`）**：雲有撕碎的邊緣，也分得出受光面和背光面。畫法參考第 43 層的天空（`docs/demos/floor-043/sky.js`，@waterdolphinkiller，MIT，見 `CREDITS.md`）：粗的雜訊決定雲在哪裡，細的雜訊沿著它撕開邊緣，再看粗雜訊往光源方向是升還是降，決定亮面和暗面。
  - **想換回原本柔和的雲**：樓層的 preset 寫 `"clouds": { "style": "soft" }`，每一種畫質都會用原本的畫法。沒寫就是 `"sculpted"`（新的畫法）。執行中會用 `setPreset()` 換 preset 的樓層，每一份都要寫，漏寫的那一份會切回新的畫法。
  - 影響兩個地方：天幕上樓層自己的雲（每一種畫質）、從第 1～50 層外緣往上看的主雲層雲底（只有 high、medium）。從上面看的雲頂、雲海、雲層中的霧都沒有改。
  - `coverage`、`density`、`color`、`speed`、`windDeg`、`altitudeM` 的意思不變。`high`、`medium` 的雲量大致相同；手機畫質以前偏少，現在和電腦一致（`mobile`、`coverage` 0.45 時，平均從約 14% 變成約 22%）。雲一樣跟著塔鐘和風走。
  - 星星、太陽、月亮被雲遮住的地方，跟著新的形狀。
  - 只寫 `style` 不算改了天幕的外觀：天幕仍然是真實天空（見下方「天幕預設就是真實天空」）。
  - 執行中用 `setPreset()` 換 `style` 會重編 shader，跟換畫質等級一樣會頓一下。樓層自己呼叫 `renderer.compileAsync()` 預熱時，等它結束再換：換 `style` 會丟掉舊的星空材質，three.js 還在等它編譯的話會丟出錯誤。`setQuality()` 也會換掉同一批材質，一樣等預熱結束再呼叫。
  - 截圖：`screenshots/clouds-soft-vs-sculpted.webp`（左邊 `soft`，右邊 `sculpted`；上面兩組是天幕的雲，下面兩組是主雲層的雲底）。這份說明的其他截圖拍的是原本柔和的雲。
- **外緣的兩層雲（v0.3）**：塔外的雲有兩層，來源不同，分開說明。
  - **雲海（第 1 層下方）：依原作第 1 集結局的描寫（二手資料，未核對原文）和世界觀憲章 §1。** 艾恩葛朗特浮在一片雲海之上，第 1 集結局，城崩落時沉進下方的雲海。憲章的說法是「走到每層外緣時，能看到雲海」（`lore/world-charter.md` §1）；另參考首頁全塔圖。
    - 雲海是一整片被陽光照亮的白色雲海，在第 1 層地面下方約 1.6 km。
    - 從第 1～50 層的外緣往下看，看到的是陽光下的雲海，上面落著主雲層的雲影：被遮住的地方仍有天光和透過雲的光，不會變黑。
    - 從第 76 層以上往下看，雲海被主雲層擋住，看到的是主雲層的雲頂。
  - **主雲層（第 50～75 層之間）：依 upstream `lore/STRATA_BIBLE.md`，原作沒有這一層**（但也不衝突）。依據是「艾恩葛朗特十幕垂直總表」：
    - 第 V 幕 F041–F050（第 28 行）「暖陽花海、溫泉霧氣、黃金暮色」：還在這層雲底下。
    - 第 VI 幕 F051–F060（第 29 行）「高空冷風、鉛灰雲層」：雲底在第 50／51 層之間（`CLOUD_LAYER.baseFloor = 50.5`）。
    - 第 VII 幕 F061–F075（第 30 行）「高空低壓、凜冽風雪」：在雲層深處。
    - 第 VIII 幕 F076–F085（第 31 行）「衝出雲層頂端！極致通透蒼穹」：雲頂在第 75／76 層之間（`CLOUD_LAYER.topFloor = 75.5`）。
    - 第 IX 幕 F086–F095（第 32 行）「幾乎直視星海與平流層深藍」：遠在雲層之上。

    雲層的高度依層高規則換算，厚約 7.5 km。這層雲是**破碎的**：約 35% 是雲隙（`CLOUD_LAYER.gapShare`），實心的地方柱光學厚度約 30。各層看到的景象由樓層的高度算出（`edge.regime`）：
    - **雲層之下（第 1～50 層）**：往上看是一層高空的碎雲，雲間有藍天和陽光，大部分時間晴朗，部分有雲，符合第 I 幕的「溫帶晴朗」。雲較薄的地方會出現 22° 暈。太陽和星星被雲遮住時會變暗，雲隙裡照常看得到。樓層光照以晴天為主：直射陽光平均約 45%。
    - **雲層之中（第 51～75 層）**：外緣是霧和飄動的雲，越深入能見度越低（第 60 層約 250 m，第 74 層約 1.3 km）。偶爾雲變稀時，能見度會短暫拉高到約 6 倍，時間由塔鐘決定，全塔同步。太陽是一團擴散的亮斑，越接近雲頂越亮、越清楚。用真實天空照明的樓層，霧的濃度跟著能見度。
    - **剛出雲頂（第 76～80 層左右）**：雲頂就在外緣下方，像一片很近的雲海（第 76 層在下方 160 m），頭頂非常清澈。雲海會把陽光往上反射，照亮樓層的底面。
    - **更高（第 81 層以上）**：雲頂越來越遠（第 90 層在下方約 4 km）。雲頂以上的空氣乾淨，因為氣膠被壓在雲頂以下，所以天空更深藍、星星的消光更小：Mie 濁度從 1 漸降到 0.3，星的消光降到約 0.65 倍。
  - 天幕（投影）不受影響，仍然照各層 preset 顯示；外緣看到的才是真實的雲。
  - 畫質分級：主雲層雲底撕碎的邊緣只有 high／medium 有；low／mobile／minimal 只用 3 個 octave 的柔和畫法。
  - 截圖：`screenshots/cloud-layer-rim-f22-f60-f77-f90.webp`，含第 22 層往上看和往下看。
- **日月蝕（v0.3）**：
  - 依 NASA 公開的 2001～2100 年日月蝕表（`data/eclipses.json`，見 `CREDITS.md`），到時刻全塔一起看到。
  - 月蝕：月面上的地影（半影、銅紅色的本影）跟真實的一樣，因為地影的幾何跟觀測者在哪裡無關。月全蝕時，月光、夜空、樓層的月光照明也跟著變暗。
  - 日蝕：依塔的位置（北緯 35°、東經 135°）加上月球視差，算出塔上實際看到的偏食、環食或全食；天空、雲和樓層的光也跟著變暗。為了接近人眼的適應，變暗的程度用「剩下的日光^0.6」；全食時會出現日冕和星星。
  - 原理：低精度月亮公式有約 0.3° 的誤差，對日月蝕來說太大。所以在每次日月蝕食甚前後 4 小時，月亮相對太陽（或地影）的位置改用表上的 gamma 和時刻，4～6 小時之間漸變回公式。表上沒有的日月蝕不會出現。
  - 實際算出來的例子：
    - 2026-03-03 月全蝕：全食 20:04–21:03 JST。
    - 2035-09-02 日蝕：塔上是遮蔽 92% 的深偏食，食甚 09:59。
    - 2001～2100 年，塔上看不到日全食或日環食。
  - API：`eclipseCircumstances()`（初虧、食甚、復圓、食分）、`nextEclipse()`、`eclipsesBetween()`，以及 `skyState().real.eclipse`。
- **層高（v0.3）**：每層高度＝該層的天幕高度＋底盤厚度（`setFloorStack()`、`floorBaseM()`）。維護者已在 [#305](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7774665990) 同意這個規則，各層的 `environment.yaml` 不用改。
  - 天幕高度用各層 `environment.yaml` 的值；沒有寫的樓層，用上下最近兩層有寫的值內插。
  - 底盤厚度還沒定案，預設 25 m，取自第 80 層草案（`floors/floor-080/map.yaml` 的 `slab_bottom_z_m`），可以設定。
  - 外緣雲層和雲海的位置都依這個規則計算。例如第 80 層地面在第 1 層地面上方約 29.5 km（依目前各層 `environment.yaml` 的天幕高度，樓層更新後會小幅變動）；第 75／76 層之間的雲層在第 80 層下方約 1.59 km（v0.2 是 450 m）。
  - preset 不寫 `dome.heightM` 時，用該層自己的天幕高度。
  - 這個規則沒有照原作：二手資料（pixiv 百科，出處可能是第 2 集〈朝露的少女〉，未對照原書）稱原作外緣柱高約 100 m。
- **大氣的高度（待決定）**：天空顏色和日照仍照 v0.2 的高度計算（1000 m＋每層 100 m），各層天空的樣子不變。如果大氣也跟著新的層高，第 80 層在海拔約 30.5 km（第 1 層地面以上約 29.5 km，加上第 1 層地面的海拔 1000 m），白天天頂會暗約 15 倍，接近平流層的深藍；第 50 層以上的天幕也會明顯變暗。要不要跟，留在 #305 討論。`setFloorStack({ atmosphereFollowsStack: true })` 可以預覽。

## 樓層星座與傳說：給樓主的教學

全塔看到的是同一片星空（星的位置、亮度、顏色都是真實資料，再套一個全塔固定的旋轉＋鏡像）。**每一層都可以在這片星空裡畫自己的星座、寫自己的傳說**，這一節說明怎麼做。

### 1. 天極在哪裡（最重要）

- **北天極就是 `POLE_STAR`（紅玉星，HR 6134）**。不管在哪一層、什麼時刻，它都在**正北方、仰角 35°**（＝塔的緯度）。名稱為本專案原創，呼應原作第 100 層「紅玉宮（Ruby Palace）」（原作第 1 集；fandom〈Ruby Palace〉，二手資料）；維護者已在 [#305](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7774665990) 核准。
- 整片星空以它為中心，每一個恆星日（23 時 56 分 4 秒）轉一圈。面向北方看是**逆時針**：星星從東邊升起，往南邊爬到最高（中天），再從西邊落下。離天極 35° 以內的星（赤緯 +55° 以上）永遠不會落下。
- **「北」在座標裡是哪個方向**：
  - 地圖：map +y＝北。
  - three.js 世界座標：**−Z＝北**、+X＝東、+Y＝上。
  - 方位角：從北順時針量，0°＝北、90°＝東、180°＝南。`constellationAltAz()`、`starInfo(cat, hr, ms)` 回傳的 `az` 都是這個方位角。
- **樓層自己的場景如果用了別的北方**，用 `northDeg`（或 `sky.setNorth()`）告訴天空。北方在樓層世界裡的方向，從 −Z 往 +X 量的角度：0＝−Z 北（預設）、90＝+X 北、180＝+Z 北、270＝−X 北。太陽、月亮、星空、風向和樓層光照會一起轉：

```js
// 例：第 21 層的 demo 把北方放在 +X（從共用天空的 −Z 轉 90°）
const sky = new AincradSky({ renderer, scene, camera, preset, northDeg: 90 });
// 之後要改也可以：sky.setNorth(90);
```

- 直接轉 `sky.group` **沒有用**：天空是用「方向」畫的，不是放在場景裡的一個網格。也**不要改寫 shader 字串**。另一個做法是把自己的整個場景轉成 −Z＝北，再用預設的 `northDeg: 0`。

### 2. 步驟

```js
import { getStarCatalog, starsNear, altAzToEq, resolveConstellation, constellationAltAz,
  nextCulminationMs, starInfo, POLE_STAR, jstToMs, describeTime } from '../../shared/sky/sky-core.js';
import { loadSkyData } from '../../shared/sky/sky-render.js';

await loadSkyData();
const cat = getStarCatalog();                       // 塔的星空（已套用旋轉＋鏡像）

// ① 找候選星：想讓星座在「1 月中旬晚上 9 點、正南方、仰角 50°」附近
const t = jstToMs(2027, 1, 15, 21, 0);
const picks = starsNear(cat, altAzToEq(180, 50, t), 9, 3.6);   // 9° 內、3.6 等以上，亮的排前面
// → HR 99（2.39 等）、HR 322（3.31 等）、HR 429（3.41 等）

// ② 用 HR 編號綁定，取自己的名字
const lantern = resolveConstellation(cat, {
  id: 'f033-lantern', name: { zh: '提燈', en: 'The Lantern' },
  stars: [{ hr: 99, name: '燈芯' }, { hr: 322 }, { hr: 429 }],
  lines: [[0, 1], [1, 2]]
});
if (!lantern.ok) console.warn(lantern.missing, lantern.warnings);

// ③ 確認位置與季節
constellationAltAz(lantern, t);                               // 每顆星此刻的 az/el：約 189°/53°、176°/51°、176°/46°
describeTime(nextCulminationMs(lantern.stars[0].eq, t)).iso;  // 下一次中天（正南、最高）
```

④ 再依據星座的季節和方位寫傳說。例如「提燈」：1 月中旬晚上 9 點在正南方中天，仰角約 50°；11 月到隔年 3 月的晚上都看得到，夏天整晚都在地平線下。

要在遊戲裡畫出連線，用 `sky.setConstellations(defs, { key })`，再用 `sky.showConstellations(key, true)` 顯示；預設不顯示，見前面「星座連線與名稱」。

### 3. 檔案放哪裡、格式

建議把設計放在 `floors/floor-XXX/constellations.json`，傳說寫在 `floors/floor-XXX/constellations.md`。demo 執行時讀的那一份，放在 `docs/demos/floor-XXX/` 底下（GitHub Pages 只發布 `docs/`）。確切位置可以在 #305 約定。

```json
{
  "floor": 33,
  "constellations": [
    {
      "id": "f033-lantern",
      "name": { "zh": "提燈", "en": "The Lantern" },
      "stars": [{ "hr": 99, "name": "燈芯" }, { "hr": 322 }, { "hr": 429 }],
      "lines": [[0, 1], [1, 2]],
      "season": "1 月中旬 21:00 在正南中天（仰角約 50°）；11～3 月晚上可見",
      "legend": "constellations.md#提燈"
    }
  ]
}
```

```markdown
## 提燈（The Lantern）
- 星：燈芯（HR 99）、HR 322、HR 429
- 季節：1 月中旬晚上 9 點在正南方，仰角約 50°；夏天整晚都在地平線下。
- 傳說：……（第 33 層自己的故事）
- 天極：可以寫「提燈總是背對紅玉星」，但紅玉星要用全塔共用的名字。
```

`stars[].name` 可以不寫。要提到天極，用 `{ "ref": "POLE_STAR" }`，不要自己取名，名字會從 `POLE_STAR` 帶進來（見 `constellations/floor-080.sample.json`）。

### 4. 跨樓層的規則

- **星的位置、亮度、顏色是全塔共用的**，任何樓層都不能改。
- **天極的名字也是全塔共用的**：`POLE_STAR`（紅玉星）。樓層不能替它改名，也不能把它收進自己的星座另取名字；在自己的傳說裡寫到它沒問題，但要用共用的名字。用別的名字寫它，`resolveConstellation()` 會在 `warnings` 裡提醒。名稱為本專案原創，呼應原作第 100 層「紅玉宮（Ruby Palace）」；維護者已在 [#305](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7774665990) 核准。
- **其他的星和星座都由各層自由命名**。同一顆星，可以在第 33 層屬於「提燈」，在第 61 層屬於別的星座，各有各的故事，不必統一。
- **避開地球的星座名和星名**，例如獵戶座、北斗七星、天狼星、織女星。這片天空的設定是「真實資料，但不是地球的天空」。

### 5. 看得到的範圍

- **緯度 35°**：一顆星在塔上最高的仰角是 90° − |35° − 赤緯|。赤緯 +55° 以上的星永遠不落下；赤緯 −55° 以下的星永遠不會升起（例如地球的獵戶座在這片天空裡就看不到）。赤緯可以用 `starInfo(cat, hr).decDeg` 查。
- **上一層會擋住**：有天幕的樓層，天幕會投影同一片星空，所以在天幕下看得到所有在地平線以上的星。真正會被擋住的有兩種：
  - 在外緣往外看的真實天空，會被上一層底盤的邊緣擋住。
  - 像第 80 層那樣，頭頂是實體結構、沒有投影。
- 確認方法：算出在那個站點、那個方向，上一層邊緣的仰角，再跟星的仰角比較。

```js
// 第 80 層懸橋南端（y = −1220），離第 81 層邊緣（半徑 1000 m）220 m；
// 第 81 層底盤上緣暫定 285 m（第 80 層 map.yaml 的暫定值），眼睛高 1.7 m
const edgeEl = Math.atan2(285 - 1.7, 220) * 180 / Math.PI;    // ≈ 52.2°
const pole = starInfo(cat, POLE_STAR.hr, t);                   // 永遠在 az 0°、el 35°
const visible = pole.el > edgeEl;                              // false：從懸橋南端往北看，紅玉星被擋住
```

### 6. 怎麼用在故事裡

天空跟著現實時間走，全塔同一刻看到的是同一片星空，所以星星的時間表就是全塔共用的日曆：

- **只在特定晚上開啟的任務**：例如「點燈人」只在提燈中天的晚上（1 月中旬 21:00 前後）出現。可以用 `nextCulminationMs()` 算出下一次。
- **對準地標**：某顆星在某個月的黃昏，正好從我們樓層遺跡的方位升起（用 `constellationAltAz()` 對方位角），可以當作機關或祭典的設計。
- **季節的分界**：一個星座第一次在黎明前從東方出現的那天（日出前剛好看得到），可以當成節日或換季。
- **永不落下的星**：繞著紅玉星轉、整夜都在的星，可以寫成「守望」。從不升起的星，就讓別層的旅人來講。
- **被擋住的星**：像紅玉星從第 80 層懸橋看不到，只有走到某個點才看得到，可以做成探索的獎勵。
- **共用的天象**：流星雨的輻射點和日期、真實的日月蝕（2026-03-03 的月全蝕等），都可以拿來當全塔同時發生的事件。

## 樓層預設（每層一份 JSON，只寫要覆寫的欄位）

| 區塊 | 作用 |
|---|---|
| `dome.areas` | **頭頂哪裡是天幕、哪裡被實體結構擋住**。在 `y = dome.heightM` 的平面上畫 `disk`／`ring`／`rect`，`show` 是 `projection` 或 `blocked`，後面的蓋過前面的；都沒蓋到的地方是外緣真正的天空。不寫＝一整片和上一層一樣大的天幕；`[]`＝全部是真正的天空（例如第 100 層的建議範例）。以樓層中心為原點，`center` 的 `x`、`z` 各在 ±10,000 km（±1e7 m）內，長、寬及各半徑最多 10,000 km（1e7 m）。超過任一上限的區域會回報並略過（顯示卡用 32 位元浮點數，太大的值到了著色器會變成無限大）；`rotationDeg` 可以寫任何角度。**實體結構由樓層自己畫**，`createBlockedProxy()` 只是原型用的平板 |
| `dome.edgeFeatherM` | 天幕的邊在天幕平面上淡出到外緣天空的寬度（公尺，預設 250） |
| `dome.edgeFadeDeg` | 天幕跟外緣是同一時刻時，再從邊往內依「看過去的角度」淡入（預設 8°，0 是關掉）。低天幕的邊靠近地平線，固定公尺數在畫面上只剩一條線，所以加上角度。最寬只到該區寬度的 1/4（圓盤是半徑的一半），窄環和天窗中間仍是完整的天幕；`blocked` 區和鎖時間的樓層不套用 |
| `dome.seams` | 投影面板接縫（外觀，例如第六幕的天穹人工光盤）。每一種畫質都會畫（`mobile`、`minimal` 也是）；只有漸進載入一開始那 1～3 秒的簡化版天空沒有，完整版淡入後就有。畫面上一格太小時（遠處、低解析度）接縫自己淡掉 |
| `dome.lightingFrom` | 樓層被天幕的太陽還是外緣真正的太陽照亮 |
| `time.lock` | 鎖定天幕的時刻（`midnight` 等或 0～24 時）。只影響天幕，外緣仍跟塔鐘，交界在 `edgeFeatherM` 內漸變 |
| `atmosphere`、`fog`、`clouds`、`weather` | 色調、漸層（`atmosphere.gradient` 至少要有 `day`、`dusk`、`night` 其中一組色，每組至少寫 `zenith`、`horizon` 其中一個（只寫一個時天頂和地平線都用它）；缺的那組借用有寫的：dusk 用 day、night 用 dusk，沒寫 day 時用第一組有寫的；null 是不用漸層）、霧（`fog.densityCurve` 讓霧隨時刻漲落，見下方）、天幕上自己的雲層、雨／雪／霧。`clouds.speed` 是風速倍率（1＝8 m/s，以前的 preset 照樣可用）；`clouds.windDeg` 是風「吹來」的方向（氣象慣例，270＝西風）；`clouds.style` 是雲的畫法，`"soft"` 換回原本柔和的雲（見「雲的畫法」） |
| `stars`、`sun`、`moon` | 天幕上的亮度、銀河強度、日月色調和大小；`moon.forcePhase`（例如永遠滿月的血月）。星星閃爍不在這裡，是玩家設定（見「玩家顯示設定」） |
| `specials.aurora` | 極光 |

**天幕預設就是真實天空（v0.3）**：樓層沒有改天幕的時刻（`time.lock`、`time.offsetHours`），也沒有寫天幕的外觀（`atmosphere`、`clouds`、`stars`、`sun`、`moon`、`specials.aurora`、`fog.color`、`fog.horizonHaze`、`dome.seams`）時，天幕投影的就是外面真正的天空：跟外緣是同一片天空，看不出交界，樓層也照真實天空打光（`dome.lightingFrom` 沒寫時是 `real`）。所以主雲層以下的樓層，頭頂會看到主雲層的雲底；第 51～75 層在雲裡，天幕是雲中的灰色。只要寫了上面任何一個欄位，天幕就照樓層自己的設定畫，外緣仍然是真實天空。沒鎖時間時，兩者在 `edgeFeatherM` 加上 `edgeFadeDeg`（從天幕裡看過去的 8°）內漸變，從天幕裡往外看是一段漸層，不是一條線；但樓層的色調、雲、星的亮度只在天幕裡，漸層還是看得出顏色在變。鎖了時間或位移時刻的樓層只有 `edgeFeatherM`，交界是故意的。
- 只畫在天幕裡的東西：樓層自己的雲（`clouds`）、極光、接縫、星星的亮度，還有地平霾的形狀（天幕是 `horizonHaze × e^(−9×仰角)`，外緣是 `0.30 × e^(−14×仰角)`）。外緣不會補上這些：第 76 層以上的外緣是平流層，物理上就沒有雲。它們在天幕邊緣跟著 `edgeFadeDeg` 一起淡出。
- 天幕的大氣（`atmosphere.turbidity`）沒寫時跟外緣一樣（主雲層以上的空氣比較乾淨）；寫了就照寫的值。`fog.density`、`fog.densityCurve`、`fog.heightM` 和 `weather` 是樓層自己的霧和雨雪，不算天幕的外觀。

**沒有投影區的樓層**（`dome.areas` 只有 `blocked`，或是 `[]`）：外緣的天空是全塔共用的，樓層不能改（#305 定案的覆寫功能做好之前；見「劇情和樓層覆寫共用天空的時刻與天氣」），所以 `time`、`atmosphere`、`fog.color`、`fog.horizonHaze`、`clouds`、`weather` 的雨雪粒子、`stars`、`sun`、`moon`、`specials`、`dome.edgeFeatherM`／`seams`／`lightingFrom` 都**不起作用**。這時還有作用的只有 `dome.areas`、`dome.heightM`（樓層自己的結構在哪裡）、`fog.density`、`fog.densityCurve`、`weather`（只會加濃樓層的霧）和 `edge`，樓層一律由真正的太陽照亮。`presets/floor-080.json`、`floor-100.json` 都只寫這些欄位。第 80 層（草案）是例外：第 81 層底盤的天穹光盤沒有點亮，頭頂看到的是底盤的實體結構，所以整片寫 `blocked`；其他樓層照開頭「世界觀」的說明，頭頂是擬真天幕。

`clouds.style` 是例外：沒有投影區也有作用，因為它也決定外緣主雲層雲底的畫法。

### 霧隨時刻變化（`fog.densityCurve`）

第 9 層在 #305 提的建議：霧在清晨和黃昏漲起、正午散開。`fog.densityCurve` 寫幾個 `[時刻, 密度]` 控制點，中間由共用的程式平滑接起來，樓層不用自己每幀改霧。

```json
"fog": {
  "densityCurve": [[0, 0.0433], [5, 0.0692], [6.5, 0.1154], [9, 0.0346], [12, 0.0058], [16, 0.0173], [18.5, 0.1154], [21, 0.0692]],
  "heightM": 30
}
```

上面這條是第 9 層在 [#305](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7760995189) 回覆的曲線：0 時能見度 40 m、5 時 25 m、6.5 時 15 m、9 時 50 m、12 時 300 m、16 時 100 m、18.5 時 15 m、21 時 25 m。算出來 3 時約 33 m、10.5 時約 149 m、14 時約 213 m、20 時約 20 m。`heightM` 30 m 是這裡舉例用的，第 9 層沒有指定。

- **時刻**是塔鐘的 JST 小時（0～24，可以有小數；24 跟 0 是同一刻，不能重複）。相差不到 1 毫秒的兩個點算同一刻，也不能重複（例如 `0.3` 和 `0.1 + 0.2` 算出的 0.30000000000000004）；再近一點的控制點照寫的用（例如 6 和 6.0001）。跟天幕的 `time.lock` 無關：霧是樓層自己的天氣。控制點 2～24 個，順序不拘。
- **密度**是 three.js `FogExp2` 的密度，跟 `fog.density` 同單位，上限 0.5。
- **從能見度換算**：FogExp2 的霧讓距離 d 的物體只剩 exp(−(密度·d)²) 的對比。以「對比剩 5%」當能見度 V（氣象慣例）：密度 = √(ln 20) / V ≈ 1.731 / V。程式裡用 `fogDensityForVisibility(V)`，反過來用 `fogVisibilityM(密度)`。

  | 能見度 | 15 m | 25 m | 40 m | 300 m | 5 km（預設） |
  |---|---:|---:|---:|---:|---:|
  | 密度 | 0.1154 | 0.0692 | 0.0433 | 0.0058 | 0.00035 |

- **曲線**：會通過每一個控制點，跨午夜循環。兩點之間用單調三次插值（PCHIP），不會超出相鄰兩點的範圍（不會比你寫的最濃還濃）。插值在 log(密度) 上做，所以能見度是均勻變化的。
- **沒寫曲線**就照舊用 `fog.density`（向下相容）。有曲線時 `fog.density` 不起作用。
- **天氣**（`weather.type: 'fog'` 等）的霧照樣疊加上去；在主雲層裡（第 51～75 層外緣），雲本身的霧是下限。
- **劇情或天氣事件**：`sky.setFogOverride(密度, { fadeS: 20 })` 在 20 秒內換成指定的濃度，`sky.setFogOverride(null, { fadeS: 20 })` 再交還給曲線。不要直接改 `scene.fog.density`：`applyLighting()` 每次都會把它設回來。
- **只調濃淡、保留起落**：`sky.setFogScale(0.5, { fadeS: 20 })` 讓整條曲線的密度乘上 0.5（每個時刻的能見度都變成 2 倍），清晨、黃昏的起落時間和形狀不變，20 秒內漸變；`sky.setFogScale(null, { fadeS: 20 })`（或 1）回到 preset 原本的濃度。0 是沒有樓層的霧，2 是兩倍濃，最濃不超過上限 0.5。沒有曲線、只有 `fog.density` 的樓層，就是那個固定值乘上倍數。`setFogOverride()` 的絕對濃度優先：覆寫期間倍數不起作用，覆寫交還時回到乘過倍數的曲線。天氣的霧和主雲層的霧不乘倍數。第 9 層在 #305 提到之後可能需要「保留晨昏起落、只縮放強弱」，這裡先加上供試用；照原本的計畫用 `setFogOverride()` 也完全可以。
- **霧層的厚度 `fog.heightM`（選用）**：寫了以後，霧就是貼著地面、這麼厚的一層，天空、星星和流星也會被遮住（看的方向越低，穿過的霧越長）。沒寫（預設）就跟 v0.2 一樣，霧只作用在樓層自己的物件上，天空不管霧多濃都是清楚的；能見度只剩幾十公尺的樓層，建議寫上。例如 30 m 厚、能見度 15 m 時，天頂完全看不到；能見度 300 m 時，天頂幾乎不受影響，地平線附近 5° 以下會被霧吃掉。
- 沒有投影區的樓層也有效。sky-lab 的資訊欄「霧（樓層）」會顯示目前的能見度和來源；面板的「樓層的霧隨時刻」可以直接試曲線（`時刻:能見度,…@霧層厚度`），網址參數 `fog=f9` 是第 9 層的例子；下面的「霧的濃淡（倍數）」滑桿就是 `setFogScale()`（2 秒漸變），網址參數 `fogScale=0.5`。

## 劇情和樓層覆寫共用天空的時刻與天氣（#305 定案）

[#305 定案](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7880816217)（2026-12-20，方案 B：公開聲明＋四條護欄）：劇情或樓層可以有條件地改變**這位玩家畫面上**共用天空的時刻和天氣，例如一段劇情暫時切到黃昏或雨天，或整層常駐永夜，避免「頭頂黑夜、遠處大白天」。這是畫面呈現的選項，不代表塔外真的變了，也不改變世界觀。不需要人工核可，只要守住下面四條規則。

> **目前還沒有覆寫外緣天空的介面。** 外緣天空的時刻一律照塔鐘；既有的天幕時刻（`time.lock`、`time.offsetHours`）和樓層自己的霧、天氣設定照常有效。覆寫的介面會在之後的 PR 加上；在那之前，請不要用其他方式改共用天空。下面是之後的介面要守住的規則，樓層可以先照著規劃。

1. **塔鐘不能改**：覆寫只改這位玩家看到的畫面。JST 塔鐘、任務、存檔和跨層同步一律照塔鐘（`AincradClock`）。
2. **優先序**（左邊蓋過右邊）：玩家的「減少動態效果」（`prefs.quiet`）＞ 全塔事件（日食、月食）＞ 劇情暫時覆寫 ＞ 樓層常駐覆寫 ＞ 塔鐘。
   - 覆寫不能把「減少動態效果」關掉的效果打開。
   - 全塔事件進行時，覆寫不能把事件蓋掉。
   - 劇情的暫時覆寫在劇情結束時一定要撤掉，再依仍然有效的優先序決定畫面；沒有全塔事件時，回到樓層的常駐覆寫或塔鐘。
3. **畫面不是塔鐘時刻時，不畫全塔同步的流星**：流星照塔鐘全塔同步，畫面改了時刻就先不畫，避免提前看到同一顆流星，或看到兩次。
4. **公開寫明**：樓層的常駐覆寫寫在這一層的 sky preset 裡，並在樓層的 README 用一兩句話說明視覺上的理由。

這項規則跟 RFC-0011（[#630](https://github.com/waterdolphinkiller/sao-100-floors/pull/630)，全塔主程式）互相獨立，哪一個先定案都不影響另一個。

## 畫質分級

| tier | sky-view LUT | 雲 fbm 層數 | 星（星等上限） | 雨雪粒子 | 像素比上限 | 環境光照（cube 邊長／更新間隔） | 星星閃爍 | 薄雲光學（`optics`） | 夜空（`nightGlow`） |
|---|---|---|---|---|---|---|---|---|---|
| high | 256×128，20×8 步 | 5 | 全部 9,096 顆 | 9000 | 2 | 128 px／1 秒 | 完整（4 個頻段＋色彩） | 22° 暈＋幻日幻月＋月華（3 種水滴大小） | 大氣輝光＋黃道光＋對日照 |
| medium | 256×128，16×6 步 | 4 | 全部 | 5000 | 1.5 | 64 px／2 秒 | 完整 | 同上 | 同上 |
| low | 192×96，12×5 步 | 3 | ≤ 5.8 等 | 2500 | 1 | 32 px／4 秒 | 簡化（2 個頻段、白光） | 22° 暈＋月華（1 種水滴大小），沒有幻日 | 同上 |
| mobile | 128×64，10×4 步 | 3 | ≤ 5.0 等 | 1200 | 1 | 關閉 | 簡化 | 同 low | 只有大氣輝光 |
| minimal | 同 mobile，但**天空用一半的寬高畫**（`skyScale: 0.5`，像素只有 1/4）再放大，極光用便宜版 | 3 | ≤ 5.0 等 | 1200 | 1 | 關閉 | 簡化 | 同 low | 只有大氣輝光 |

**minimal（最低）**：給低階手機的最後一級。天空的 shader 每個像素都要跑（漸層、雲、極光、日月），低階手機的 GPU 卡在填充率（像素數），所以減步數幫助不大，減像素才有用。minimal 把天空畫在一半寬高的小圖（half-float）上再放大，色調映射、樓層的霧和抖色（dither）還是每個像素做；星星、行星、流星、雨雪是點和線，照原本的解析度畫，一樣清楚。代價是雲的邊緣、日月的圓盤比較柔。手機的 GPU 不能畫 half-float 圖時，minimal 會退回全解析度（等同 mobile）。低階手機（見下面「慢的裝置：自動降級」）`detectQuality` 會直接選 minimal；其他裝置要自動降級或玩家自己選才會用到。

**極光（`aurora`）**：極光是一層一層往上疊的切片（`auroraSteps`），每片算 2～3 次雜訊，是天空裡最貴的部分。tier 的 `aurora`：2 = 完整（預設），1 = 便宜版（每片少算光芒閃動那一次雜訊），0 = 不畫。minimal 是 1，而且只疊 5 片。切片少於 16 片的等級（low、mobile、minimal），每個像素的切片位置會隨機錯開一點，原本一條一條的帶狀紋路變成細小的顆粒。極光不是重點的樓層，可以在建立天空前設 `SKY_QUALITY.minimal.aurora = 0`。

**雲的畫法（`clouds`）**：tier 的 `clouds`：2 = 撕碎的細邊緣（粗的雜訊 3 層、細的 5 層），天幕的雲和主雲層雲底都有（high、medium）；1 = 只有較粗的邊緣（細的 2 層），而且只用在天幕的雲（low、mobile、minimal）；0 = 原本柔和的雲。樓層的 preset 寫 `clouds.style: "soft"` 時，每一級都是 0。

每個效果都可以在 tier 裡設成 0 關掉（`twinkle`、`optics`、`nightGlow`），在建立天空之前修改 `SKY_QUALITY`，或之後呼叫 `setQuality()` 重建。

閃爍在星點的 vertex shader 裡計算，每顆星每幀 2～16 次 1D value noise（簡化 2 次、完整 16 次），成本可以忽略。要完全關掉，把 tier 的 `twinkle` 設成 0（例如 `SKY_QUALITY.mobile.twinkle = 0`），或讓玩家用 `setTwinkle(0)`／`setReduceFlicker(true)` 關掉。

大氣散射只在 LUT 裡算（一到兩張小圖；樓層沒有投影區，或天幕和外緣同一刻、大氣也相同時，只畫一張。太陽、大氣和高度都沒變時不重畫：塔鐘照常走時約每 1.4 秒畫一次，暫停時不畫）。GeForce RTX 4060 Laptop GPU 1600×900 high 約 2 ms／幀。

### 慢的裝置：自動降級

`quality: 'auto'` 只在一開始依裝置猜一個等級（`detectQuality`）：低階手機 → minimal，其他手機 → mobile，內顯 → medium，其他 → high。低階手機是指 GPU 在名單上（Mali-4xx、Mali-T 系列、Mali-G31／G51／G52，Adreno 3xx、4xx、50x、610／612／613，PowerVR SGX、GE8xxx），或瀏覽器回報的記憶體在 2 GB 以下（`navigator.deviceMemory`，Chrome 才有）。`deviceProfile(renderer)` 會回傳判斷的依據。猜錯的裝置（例如很舊的獨立顯卡、很慢的平板、名單外的低階手機）可以再開自動降級，最低會降到 minimal：

```js
const sky = new AincradSky({ renderer, scene, camera, preset, quality: 'auto' });
sky.setAutoQuality(true, {
  targetFps: 50,                                   // 幀時間中位數持續超過 20 ms 就降一級
  onChange: (name, q) => renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatioCap))   // 樓層跟著調像素比
});
// 玩家在設定選單自己選了等級：
sky.setAutoQuality(false); sky.setQuality('low');
```

- 量的是 `update()` 之間的真實時間（`performance.now()`），所以是**整個畫面**的幀時間，不只天空。如果慢的是樓層自己的場景，降天空的等級幫助有限。
- 完整天空就緒之後才開始量（載入中的簡化版和編譯的停頓不算），每段 1.5 秒（至少 8 幀）。幀時間中位數連續兩段超過目標的 1.1 倍就降一級；超過目標兩倍的話，一段就降（10 fps 的手機，載入完約 2.5 秒就降）。超過 1 秒的幀（切分頁）和背景分頁不算，偶爾一次卡頓不影響中位數。換等級後等 2 秒（shader 編譯）再繼續量。
- 穩定 20 秒有餘裕（90% 的幀低於目標的 0.9 倍），會試著升回一級，但不會超過一開始的等級。升回後一分鐘內又變慢，這一頁就不再升，避免來回跳。
- 像素比是最大的效能來源，但 renderer 屬於樓層，所以由樓層在 `onChange` 裡自己調。

### 效能量測

sky-lab 的「效能量測」按鈕（或網址加 `?bench=1`）先等天空完整編譯好，再把四個畫質等級在四個場景（白天外緣、夜空、雲層中、極光）各畫 60 幀，逐幀等 GPU 畫完再計時，取中位數、三輪取最小（第二輪的等級順序倒過來，抵消手機越跑越熱、降頻的影響）。網址加 `&tiers=mobile,minimal` 只量這幾個等級（慢的手機一個等級要 2 分鐘左右）。固定 1280×720、像素比 1，不同裝置可以直接比較；「不畫天空」是示範場景其他部分的成本。結果可以按「複製結果」貼出來；在別的裝置上量時，網址再加 `&report=/路徑`，量完會把結果 POST 回提供這個頁面的伺服器（只接受同一個網站的路徑）。結果的最後一行是這一頁打開時的載入時間（`sky.loadTimings`，見「放進樓層的載入流程」）。

| 裝置（1280×720，ms／幀） | 場景 | high | medium | low | mobile | minimal | 不畫天空 |
|---|---|---:|---:|---:|---:|---:|---:|
| GeForce RTX 4060 Laptop GPU | 白天・外緣（F22） | 1.9 | 2.0 | 1.8 | 1.5 | — | 0.9 |
| | 夜空・星星（F80） | 1.4 | 1.3 | 1.0 | 1.3 | — | 0.5 |
| | 雲層中（F60） | 1.2 | 1.6 | 1.3 | 1.1 | — | 0.5 |
| | 極光（F88） | 4.0 | 5.1 | 6.6 | 5.5 | — | 1.1 |
| Intel UHD Graphics（自動判定 medium，v0.3 初期） | 白天・外緣（F22） | 24.0 | 20.7 | 18.1 | 15.9 | — | 5.7 |
| | 夜空・星星（F80） | 17.9 | 16.1 | 15.7 | 13.7 | — | 4.8 |
| | 雲層中（F60） | 22.1 | 19.0 | 18.2 | 15.9 | — | 5.1 |
| | 極光（F88） | 43.4 | 30.5 | 24.0 | 20.8 | — | 4.9 |
| Intel UHD Graphics（同一台，db2799e，Chrome 在前景） | 白天・外緣（F22） | — | 14.6 | 14.9 | 10.9 | 6.0 | 3.1 |
| | 夜空・星星（F80） | — | 11.6 | 11.4 | 11.2 | 7.4 | 3.9 |
| | 雲層中（F60） | — | 10.4 | 11.2 | 9.4 | 6.3 | 3.4 |
| | 極光（F88） | — | 13.6 | 12.1 | 10.9 | 4.1 | 1.7 |
| Mali-G710（自動判定 mobile） | 白天・外緣（F22） | 17.3 | 17.2 | 23.3 | 21.5 | — | 8.3 |
| | 夜空・星星（F80） | 18.4 | 15.7 | 11.7 | 20.4 | — | 4.3 |
| | 雲層中（F60） | 19.8 | 16.6 | 14.2 | 19.6 | — | 7.6 |
| | 極光（F88） | 24.4 | 18.7 | 23.6 | 22.4 | — | 6.2 |
| Mali-G52（低階手機，自動判定 mobile） | 白天・外緣（F22） | 97.8 | 88.9 | 75.8 | 69.1 | 32.1 | 12.4 |
| | 夜空・星星（F80） | 68.8 | 68.1 | 66.2 | 61.1 | 28.9 | 10.8 |
| | 雲層中（F60） | 85.6 | 80.4 | 75.6 | 70.3 | 33.9 | 11.5 |
| | 極光（F88） | 277.4 | 219.5 | 165.8 | 140.7 | 56.6 | 8.6 |

- minimal 是後來加的等級，「—」是加之前量的。Mali-G52 的 minimal 是另外一次量的（只量 mobile 和 minimal，同一次的 mobile 是 69.7／61.7／70.6／144.0 ms，跟表上差不多）；那時極光還是完整版、8 片，改成便宜版、5 片之後還沒重量。
- **GeForce RTX 4060 Laptop GPU**：每個等級都遠低於 16.7 ms，等級之間的差距被量測雜訊蓋過（極光會隨時間變化，各等級量到的時刻不同）。這次是在背景分頁量的，數字可能偏高。
- **Intel UHD Graphics**：等級越低越快，差距清楚。兩組之間程式改過，量的條件也不同（db2799e 那組確定 Chrome 在前景，第一組不確定），沒有拆開比較是哪一個造成的差別。自動降級（目標 50 fps，中位數超過 22 ms 才降）從 medium 開始：db2799e 四個場景的 medium 都在 10～15 ms，都留在 medium；minimal 4～7 ms。第一組的白天、夜空、雲層中也留在 medium（20.7、16.1、19.0 ms），極光會降兩級到 mobile（20.8 ms）。
- **Mali-G710**：四個等級都在 12～24 ms，差距被手機的雜訊蓋過，mobile 甚至沒有比 low 快（量測順序是 high → medium → low → mobile，手機可能在後段降頻；也可能是 readPixels 等 GPU 的成本在 Mali 上比較大，「不畫天空」就要 4～8 ms）。Mali-G710 不在低階名單上，從 mobile 開始，就停在 mobile（約 20～22 ms）。
- **Mali-G52**：等級越低越快，但連 mobile 都要 61～141 ms（7～16 fps），天空本身佔了 50～130 ms。等級之間差距小（減步數幫助不大），卡在填充率，所以加了 minimal（天空半解析度）：白天、夜空、雲層中降到 29～34 ms（約 30 fps），極光 57 ms（約 18 fps，之後改了便宜版極光）。Mali-G52 在低階名單上，現在一開始就是 minimal。
- 這些都是固定 1280×720、像素比 1 的數字。實際在手機上，mobile 等級的像素比上限是 1，畫面比 1280×720 小。以 Mali-G52 那支手機橫拿為例（800×360，像素是 1280×720 的 31%），粗估（像素數等比例換算，沒有實測）：白天、夜空、雲層中約 20～22 ms，剛好在自動降級的門檻（22 ms）附近；極光約 45 ms（約 22 fps）。

**跟 v0.2 比（天空在 GPU 上的時間）**：Intel UHD Graphics（1920×1080、medium、第 22 層、天幕下的樓層中央）。用 `EXT_disjoint_timer_query_webgl2` 量天空每個 draw 和 sky-view LUT 在 GPU 上花的時間，取每幀合計的中位數（約 240～300 幀；同一個狀態重量，相差不到 0.1 ms）：

| ms／幀 | v0.2 | v0.3（7d46492） | v0.3（這版） |
|---|---:|---:|---:|
| 夜（12/17 05:31 JST） | 5.8～5.9 | 6.62 | 6.15～6.20 |
| 白天（12/17 12:00 JST） | 5.89 | 7.50 | 5.52 |
| 夜，shader 剛編譯完的那次 | 5.87 | 7.26 | 6.87 |
| 白天，shader 剛編譯完的那次 | 5.95 | 7.78 | 5.68 |

- 上面兩列是重新整理過、shader 已經在快取裡的數字。下面兩列是同一份 shader 第一次編譯後的那次載入：三個版本都比較慢，重新整理後就恢復；但同一台、同一個版本，也有幾次第一次載入就是快的數字。原因沒有查清楚。
- v0.3 把天空分成兩個全螢幕 pass（真實天空，再疊上樓層的投影），為的是縮短 shader 編譯時間。到 7d46492 為止，真實天空的 pass 在天幕底下也每個像素都跑完色調映射、抖色和寫入；兩個 pass 也都每個像素多取樣一次 LUT，給日全食的地平線光環用（沒有日全食時乘以 0）；白天也每個像素都算黃道光和銀河（乘以 0）。這版讓被投影完全蓋住的像素直接 discard，日全食光環、黃道光、銀河在用不到時整段跳過，月盤、日暈、華蓋先用 dot 判斷角度再算 acos。夜裡真實天空的 pass 從 2.10 降到 1.84 ms、投影的 pass 從 3.37 降到 3.21 ms；白天合計從 7.50 降到 5.52 ms。畫面不變（20 張回歸截圖）。
- 夜裡還比 v0.2 多約 0.3 ms：第二個 pass 本身的成本（每個像素都要再算一次天幕範圍），加上 v0.3 新增的夜光、日暈與華蓋（關掉夜光少 0.22 ms，關掉光學效果少 0.16 ms）。白天比 v0.2 快 0.4 ms。
- 用「開天空減隱藏天空」的每幀時間（readPixels 同步）量，同一台每輪會差 ±1 ms，分不出 1 ms 以下的差別：v0.2 3.0～3.8 ms，v0.3 4.6～4.9 ms。

**載入時間**（sky-lab `?load=1`，第一次打開 shader 沒有快取，第二次是同一個網址重新整理；單位秒，從建立天空算起）：

| 裝置 | 平行編譯 | 第一次：第一幀 | 第一次：完整天空 | 第二次：第一幀 | 第二次：完整天空 |
|---|---|---:|---:|---:|---:|
| Intel UHD Graphics（medium） | 有 | 1.3 | 32.2（之後第一次畫又卡住，47.3 秒才畫出來） | 0.35 | 0.35 |
| Mali-G710（mobile） | 沒有 | 3.8 | 3.8 | 1.0 | 1.0 |
| Mali-G52（mobile） | 沒有 | 5.5／6.3／4.1 | 同第一幀 | — | — |
| Mali-G710（mobile，326d609） | 沒有 | 0.38 | 0.68 | 0.32 | 0.50 |
| Mali-G52（mobile，326d609） | 沒有 | 1.67 | 3.87 | 0.75 | 0.91 |
| Intel UHD Graphics（medium，db2799e） | 有 | 0.54 | 3.53 | — | 0.26 |

- 沒標版本的三列是改善編譯時間（見上面「為什麼第一次打開比較慢」）**之前**量的。標版本的是改善之後量的。標 326d609 的兩列，用 ADB 在手機的 Chrome 上自動量的（Mali-G710 那支在這之前開過一次 sky-lab，快取不全冷）；從頁面開始算的第一幀：Mali-G52 3.1 秒（重新整理 1.7 秒）、Mali-G710 0.96 秒（0.76 秒）。Mali-G52 第一次打開，第一幀前停住 1.27 秒，之後編完整天空時又停了五次（0.25～0.58 秒）。Intel UHD Graphics 的 32 秒就是那個問題。
- Intel UHD Graphics（db2799e）：在那台筆電本機開（127.0.0.1），Chrome 在前景。第一次打開：頁面開始後 0.37 秒建立天空，0.91 秒畫出第一幀，畫面停住一次 0.44 秒；從建立天空算起，shader 在背景平行編譯共 3.0 秒，完整天空 3.5 秒就緒（原本 32 秒，之後第一次畫又卡 15 秒）。重新整理：從頁面開始 0.48 秒第一幀，沒有停頓，完整天空 0.26 秒。表上第一次的第一幀 0.54 秒，是從頁面開始的 0.91 秒減掉建立天空的 0.37 秒；重新整理那次沒有建立天空的時刻，所以是「—」。
- Mali-G52 的三次：那時 sky-lab 的第一幀要等星表下載完（見上面「sky-lab 自己的問題」），第一幀幾乎就是星表下載的時間（3 秒左右）加上編譯。三次之間程式改過，所以每次都沒有快取，重新整理也不會變快。
- 沒有平行編譯的手機，原本第一幀要等全部 shader 編完（所以第一幀和完整天空同時）。改成簡化版先畫、大的 shader 之後才編，Mali-G52 的第一幀從 4～6 秒提早到 1.7 秒（從建立天空算起），完整天空 3.9 秒。
- 星表、日月蝕表、層高的下載：筆電 0.1～0.2 秒，Mali-G710 的手機 0.7～1.0 秒，Mali-G52 的手機 0.8～3.0 秒（星表最大）。Mali-G52 的手機從頁面開始到建立天空要 9.5 秒，大部分是下載 three.js 和頁面本身。

**v0.3 的畫質改進**：
- **環境光照**：做法參考 #301。#301 用的是一張固定的 HDRI，這裡改成每隔一段時間把即時的天空拍成一張小 cube 貼圖，用 `PMREMGenerator` 預過濾後設成 `scene.environment`。天幕、外緣、日月蝕的光都會自然反映在樓層上，例如背光面會帶天空的藍色。
  - 拍的時候只拍天空（`ENV_LAYER`），下半球換成樓層地面的顏色，不會拍到虛空或雲海。
  - 開啟後，半球光只保留 30%（`envHemiShare`），環境光強度是 `envIntensity` 1.0。
  - 樓層呼叫 `applyLighting({ ..., scene })` 就會啟用，`sky.setEnvironment(false)` 可以關掉。
  - 沒有傳 `scene` 的樓層（自己做環境光，或還照 v0.2 的接法）不會編譯也不會拍這張貼圖，不多花效能。要在 `precompile()` 的載入畫面裡就編好，先呼叫 `sky.setEnvironment(true)`。
- **流星**：從 1 px 的線改成沿軌跡的 quad，有亮的頭、會淡出的尾巴和光暈；寬度依亮度而定，越亮的偏綠白色。
- **星星閃爍**：從「只有 3 等以上、仰角 40° 以下的亮星用兩個正弦波 ±18%」，改成上面說明的大氣閃爍模型。
- **日月的大小**：太陽、月亮的視直徑改用真實值，隨距離變化，例如超級月亮。

## 回歸截圖

改了 shader 或光照之後，用這個確認「只改到想改的地方」：

```
python scripts/sky_regress.py            # 跟基準圖比對，有不同就回傳 1
python scripts/sky_regress.py --update   # 確定是想要的改變後，更新基準圖（一起 commit）
python scripts/sky_regress.py --only day-f022-rim,inside-f060
```

- 場景在 `regress/scenes.json`：白天、黃昏、夜空與天極星、星座線、雲層下／中／上、月蝕、日蝕、極光、鎖定時刻的天幕、飄雪、流星、減少閃爍、日落的大氣折射（開／關對照）。每個場景就是一組 sky-lab 網址參數，執行時加上 `freeze=1`（固定動畫時間）和 `q=high`，塔鐘也固定，所以每次畫出來都一樣。
- 用無頭 Chrome（或 Edge）加 **SwiftShader**（CPU 算圖）：跟顯示卡無關，同一個 Chrome 版本在任何電腦上畫出來的像素都相同（實測連續兩次比對差異都是 0）。需要網路（three.js 從 CDN 載入）。只用 Python 標準函式庫。
- 門檻：平均差 ≤ 1.5（0～255），且差超過 24 的像素 ≤ 0.5%。報告（這次的圖、放大 8 倍的差異圖、`report.html`）放在暫存資料夾，路徑會印出來。
- 直接用瀏覽器開 `docs/shared/sky/regress/index.html` 也能比對，但那是用顯示卡畫的，跟 SwiftShader 的基準圖會有小差異。
- 標了 `depends305` 的場景（雲層、天極星）在 #305 討論改了設定後，要用 `--update` 重拍。
- Chrome 大改版時 SwiftShader 的結果可能變動，到時候重拍一次基準圖即可。沒有接進 CI。

## 已知限制

- 旋轉加鏡像是剛體變換，**星與星之間的角距不變**：星形會換位置、轉方向、左右相反，但形狀本身還在。最有名的獵戶座被藏到地平線下；北斗七星仍會倒著出現。要不要再進一步處理，在 #305 討論。
- **天極附近可能被上一層擋住**：緯度 35° 時天極在正北、仰角 35°。站在外緣、頭頂有上一層底盤的地方，往北看被擋住的仰角常常比 35° 高。例如從第 80 層懸橋南端（y = −1220，離第 81 層邊緣 220 m）看，第 81 層邊緣的仰角約 52°，紅玉星會被擋住；這是依第 80 層 `floors/floor-080/map.yaml` 的暫定值（第 81 層底盤上緣 285 m）估算，數字之後可能變動。
- 星表是 J2000，沒有算歲差（2026 年約差 0.36°）。**刻意不加**：歲差會讓天極慢慢離開紅玉星（每年約 50″），和「紅玉星永遠在天極」的設定衝突。
- 日月蝕表只涵蓋 2001～2100 年。日蝕在塔上的時刻是由表和低精度公式推出來的，跟 NASA 自己算的塔上（35°N 135°E）當地情況（JSEX）比對 35 次：時刻差中位數 17～30 秒，95% 在 1.3 分鐘以內，食分極小的擦邊日蝕最多差 3.5 分鐘；食分差都在 0.012 以內；看得到的日蝕兩邊都是 35 次。月蝕各階段的時長差 2 分鐘以內。
- 本影的亮度（`UMBRA_BRIGHTNESS`）是為了看得見而調的值，實際的月全蝕暗得多。
- 22° 暈只出現在主雲層變薄的地方（雲隙邊緣），從雲層底下（第 1～50 層的外緣）往上看；第 76 層以上頭頂沒有雲，所以沒有暈。月華只出現在天幕自己的（水滴）雲。主雲層的厚薄和雲隙是固定的雜訊圖樣，會隨風移動，但還沒有天氣系統去控制（例如整片放晴的日子）。
- 主雲層是一個「平板」：雲底、雲頂都是水平面，雲中的霧是均勻的介質加上飄動的濃淡，不是體積雲。
- 黃道光和大氣輝光的亮度是依文獻的相對比例，再對齊這個模組原本的夜空亮度；絕對亮度沒有校正到 cd/m²。
- 夜視效果只套用在天空；樓層的物件要用 `sky.lighting.scotopic` 自己處理。
- 天幕的投影雲目前還是 2D 的 fbm，不是體積雲。
- 行星的位置表只適用 1800～2050 年，之後誤差會慢慢變大。行星畫成光點：看不到金星的盈虧、土星環和木星的衛星（這些都要望遠鏡）。位置是地心的（行星的視差不到 0.01°）；月亮遮住行星是瞬間消失，沒有算行星圓面被慢慢遮住的那幾秒。
- 大氣折射用的是「站在地面附近」的公式和標準大氣，沒有逆溫、蜃景、綠閃光。外緣看得到地平線以下的方向，那裡的折射固定用仰角 −1° 的值。天幕（投影）也套用同樣的折射，讓兩邊的日月對得上。
