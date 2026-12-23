---
ai_assisted: true
ai_role: "協助實作接入與測試，撰寫使用說明"
human_curator: "@jeffery0103"
human_reviewed: false
---

# 鏡頭前天氣

鏡頭附近的雪花、雨絲和薄霧，可獨立使用，也可跟隨共用天空。適用第一人稱與第三人稱。雪花使用程序生成的六角紋理，遠處縮成小點；雨天可在第一人稱啟用鏡頭水珠。

[開啟示範頁](./index.html) · [API 參考](./API.md)

本機在倉庫根目錄執行 `python -m http.server 8000`，開啟 [示範頁](http://localhost:8000/docs/shared/near-weather/index.html)。可調天氣、強度、風、時刻、畫質和視角，查看減少動態效果與鏡頭水珠。

## 手動設定

使用場景現有的 Three.js 實例。範例用倉庫內的 r170。從 `docs/demos/floor-NNN/index.html` 接入時，可沿用同一份 `"three"` import map，指到 `../floor-041/three.module.min.js`。

```js
import { createNearWeather } from '../../shared/near-weather/near-weather.mjs';

const nearWeather = createNearWeather({
  scene, camera, renderer, type: 'snow', intensity: 0.7,
  windDeg: 300, windSpeed: 2, hour: 17.5,
});

// 放在現有動畫迴圈中，先完成相機更新。
function renderFrame(dt) {
  nearWeather.update(dt); // 真實秒數
  renderer.render(scene, camera);
}

// 卸載時呼叫 nearWeather.dispose()。
```

## 跟隨共用天空

```js
import { createSkySource } from '../../shared/near-weather/sky-source.mjs';

nearWeather.setOptions({ source: createSkySource(sky), quality: 'auto' });
// 每幀先更新天空與相機，再呼叫 nearWeather.update(dt)。
```

連動會把近景效果疊在天空原有的雪雨上。兩層都顯示時，可依構圖調整天空預設強度。近景霧是鏡頭附近的薄霧，遠景能見度仍由場景或共用天空控制。有需要時，以 `setOptions({ source: null, type: 'snow', intensity: 0.7 })` 切回手動。

只要近景雪或雨時，從原始預設另配一份關閉降水的天空預設，再手動設定近景天氣。

```js
const skyPreset = { ...rawPreset, weather: { type: 'clear', intensity: 0 } };
const sky = new AincradSky({ renderer, scene, camera, preset: skyPreset });
const nearWeather = createNearWeather({
  scene, camera, renderer, type: 'snow', intensity: 0.7, hour: 17.5,
});
```

## 減少動態效果

`reduceMotion` 預設 `'auto'`，跟著系統的減少動態效果和共用選單的「減少動態效果」（樓層在 `<body>` 加上 class `still`，見 [aincrad-ui 的 README](../aincrad-ui/README.md)），樓層不用多寫程式，玩家中途切換也會跟著變。開著時，粒子的速度降到 0.3 倍，雪片轉得更慢，鏡頭水珠關閉。

[#305 定案](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7880816217)把「減少動態效果」訂為全畫面的無障礙開關，近景雨雪也在範圍內。各模組和樓層各自負責哪些效果，見[共用天空 README](../sky/README.md) 的「跟共用選單的「減少動態效果」連動」。

樓層把它做成獨立開關時，傳 `setOptions({ reduceMotion: true })` 或 `false`；傳 `'auto'` 回到自動。全畫面的「減少動態效果」開著時，不要把先前儲存的單項關閉值套回模組；如果已經套過單項關閉值，打開全畫面開關時也要主動切到 `true` 或 `'auto'`。單項偏好另存，關掉全畫面開關後才套回。讀檔、切換全畫面開關和改單項選擇時，都呼叫同一個同步函式：

```js
// savedNear 是玩家自己存的單項選擇（true、false 或 'auto'）；不要用被全畫面開關強制之後的實際值覆寫它
function syncNearWeather(prefs, nearWeather, savedNear) {
  document.body.classList.toggle('still', Boolean(prefs.quiet));
  nearWeather.setOptions({ reduceMotion: prefs.quiet ? true : (savedNear ?? 'auto') });
}
```

同時接共用天空的樓層，用共用天空 README 的 `syncOverrides()`，一起處理天空的 `reduceFlicker`。

## 畫質

畫質決定每種天氣的候選粒子上限。主效果用一次繪製，鏡頭水珠開啟時另用一次。桌面畫質及霧氣先在 CPU 剔除視錐外粒子，再以實例化面片繪製。`mobile` 和 `minimal` 的雪與雨在 GPU 更新位置和剔除，前者每片雪一個點，後者每條雨絲一個三角形。

| 畫質 | 雪花 | 雨絲 | 霧氣 | 大雪片 | 鏡頭水珠 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `high` | 624 | 802 | 68 | 10 | 9 |
| `medium` | 472 | 608 | 60 | 8 | 8 |
| `low` | 348 | 476 | 52 | 7 | 6 |
| `mobile` | 182 | 290 | 46 | 6 | 5 |
| `minimal` | 116 | 180 | 34 | 4 | 3 |

以 720 像素高的視口為基準，直徑超過 21 像素的雪片受同屏數量和投影間距限制。桌面畫質優先保留符合條件的既有大雪片，再逐步放大候補。行動畫質的大雪片位於較近的一圈，接近中央角度和高度範圍時逐漸放大，視野邊緣的點會淡出。

## 驗證

```sh
node --test docs/shared/near-weather/tests/*.test.mjs
python scripts/validate_integration.py
```

Node 測試使用倉庫內的天空核心與 Three.js。視覺、相機急轉和瞬移，以及 `high`／`mobile` 的每幀成本，請在實際瀏覽器中核對。同一場景、大小和時刻下分別量測開啟效果及切換為晴天的幀時間。
