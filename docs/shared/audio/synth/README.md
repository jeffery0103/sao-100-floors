# 合成音訊格式與工具（synth）

用 JSON 描述原創的樂譜與音效，不需要音檔。瀏覽器端可依同一格式用 WebAudio（oscillator、noise、gain envelope、biquad filter）即時合成；本目錄提供不依賴瀏覽器的校驗與離線渲染，方便在提交前檢查與試聽。

| 檔案 | 內容 |
| --- | --- |
| `synth.mjs` | `check`、`checkTrack`、`checkEffect`、`render`、`renderTrack`、`renderEffect`、`encodeWav`、`kindOf` |
| `loudness.mjs` | `measureLoudness`、`integratedLoudness`、`truePeak`、`judgeLoudness`：BS.1770 積分響度與真峰值 |
| `cli.mjs` | 命令列：校驗、渲染成 WAV |
| `score-player.mjs` | `createScorePlayer`、`notesIn`、`secondsOf`：瀏覽器端 WebAudio 即時播放樂譜，換曲交叉淡化 |
| `scene-music.mjs` | `createSceneChooser`、`createSceneMusic`：依場景選曲（含防抖）與插播勝利／失敗短曲 |
| `examples/cue-example.json` | 不循環短曲範例（兩小節） |
| `examples/track-example.json` | 樂譜範例（四小節循環） |
| `examples/sfx-example.json` | 音效範例（選單確認音） |
| `tests/synth.test.mjs`、`tests/loudness.test.mjs`、`tests/scene-music.test.mjs` | Node 測試 |

## 用法

在專案根目錄：

```bash
node docs/shared/audio/synth/cli.mjs check floors/floor-XXX/music floors/floor-XXX/sfx
node docs/shared/audio/synth/cli.mjs render --out .omc/preview floors/floor-XXX/music/town.json
node --test docs/shared/audio/synth/tests/
```

- 路徑可為檔案或目錄（目錄只讀其中的 `.json`）；含 `voices` 的視為樂譜，含 `layers` 的視為音效。
- `check` 有任何檔案不合格時結束碼為 1，可放進 CI 或樓層自己的測試。
- `render` 輸出單聲道 22050 Hz、16-bit PCM WAV，檔名取 `id`。樂譜渲染一個循環（不循環時渲染整首），峰值壓到 0.9；音效峰值壓到 0.92。同一份 JSON 每次輸出相同。
- `render` 每行另列積分響度（LUFS，ITU-R BS.1770 K 加權、-70／-10 LU 閘控）與真峰值（dBTP）。加 `--target-lufs <LUFS>` 時依積分響度判定：偏離超過 ±3 LU（`--tolerance` 可改）或真峰值高於 -1 dBTP 即不合格。響度不以簡單 RMS 判定：RMS 忽略人耳頻率權重，低頻多的聲音會被高估、高頻多的會被低估。
- `check` 與 `render` 逐檔處理：某檔結構錯誤只會讓該檔失敗並列出檔名與欄位位置（例如 `voices[0].instrument`），其餘檔案照常檢查，最後結束碼為 1。
- `id` 同時是輸出檔名，樂譜與音效共用同一規則：英數開頭，只含英數、`_`、`-`，最長 64 字元（不可含 `/`、`\`、`.`）。寫檔前會確認路徑仍在 `--out` 目錄內；同一批出現重複 `id`（含僅大小寫不同，如 `Demo` 與 `demo`）時後者報錯、不覆蓋。路徑不存在只記該路徑的錯，其餘路徑照常檢查。
- 渲染上限：拍號分子 1–32；取樣率 8000–48000 Hz；單次渲染最多 `RENDER_BUDGET_SAMPLES`（22050 × 600，約 10 分鐘）個取樣。配置記憶體前先以 `estimateSamples` 預估，超過即報錯。
- 程式內使用：`import { check, render, encodeWav } from "../../shared/audio/synth/synth.mjs"`。

## 樂譜格式（track）

```json
{
  "schemaVersion": 1, "id": "town", "title": "曲名", "original": true,
  "bpm": 96, "timeSignature": [4, 4], "bars": 4,
  "loop": { "startBeat": 0, "endBeat": 16 },
  "instruments": {
    "lead": { "waveform": "triangle", "range": [60, 84], "gain": 0.2,
      "envelope": { "attack": 0.01, "decay": 0.1, "sustain": 0.4, "release": 0.25 }, "filterHz": 5000 }
  },
  "patterns": { "A": [[0, 72, 1, 0.7]] },
  "voices": [{ "instrument": "lead", "sequence": ["A", "A", "A", "A"] }]
}
```

- `waveform`：`sine`、`triangle`、`sawtooth`、`square`、`noise`。noise 經 `filterHz` 一階低通。
- `range`：該樂器可用的 MIDI 音域，聲部用到的音符必須落在其中。MIDI 60 為 C4。
- `patterns` 每項是一小節，音符為 `[小節內起始拍, MIDI 音高, 持續拍數, 力度 0–1]`，不可跨出小節。
- 每小節拍數 = 分子 × 4 ÷ 分母，例如 7/8 為 3.5 拍；拍以四分音符計。
- `voices[].sequence` 一格一小節，長度必須等於 `bars`；`null` 表示該小節休止。
- `loop.startBeat`、`loop.endBeat` 須落在小節邊界；不循環寫 `"loop": { "enabled": false }`。
- 範圍：`bpm` 30–240、`bars` 1–128、拍號分子 1–32、`gain` 0–1、`sustain` 0–1。`scene`、`description`、`key` 等欄位自由使用，不受檢查。

## 音效格式（effect）

```json
{
  "schemaVersion": 1, "id": "confirm", "title": "名稱", "original": true,
  "duration": 0.3, "gain": 0.4, "stackable": false,
  "layers": [{
    "source": "oscillator", "waveform": "sine", "start": 0, "duration": 0.12,
    "frequency": { "from": 660, "to": 990, "curve": "exponential" }, "gain": 0.4,
    "envelope": { "attack": 0.004, "decay": 0.05, "sustain": 0.3, "release": 0.08 },
    "filter": { "type": "lowpass", "from": 6000, "to": 3000, "q": 0.7 }
  }]
}
```

- `layers` 1–12 層；`source` 為 `oscillator`（需 `waveform`，不含 noise）或 `noise`（不可有 `waveform`）。
- `frequency` 與 `filter` 的 `from`→`to` 在該層 `duration` 內滑動；頻率 20–12000 Hz，`curve` 為 `linear` 或 `exponential`。濾波一律線性滑動。
- `filter.type`：`lowpass`、`highpass`、`bandpass`、`notch`；`q` 0.1–24。
- 每層 `start + duration + release` 不可超過整體 `duration`；`attack + decay` 不可超過該層 `duration`。
- `duration` 0.02–60 秒；`loop`、`stackable` 若有須為布林值。`category`、`zone`、`purpose` 等欄位自由使用。
- 樓層若有更嚴格的規則（例如短音效長度上限、環境音須循環），在自己的測試裡另外檢查。

## 瀏覽器播放與場景配樂

`score-player.mjs` 與 `scene-music.mjs` 是一般 ES 模組，不依賴 three.js 或 DOM。AudioContext 由樓層建立並以函式注入：`line()` 回傳 context，靜音時回傳 `null`（此時不排程任何音符）。

```js
import { createSceneMusic } from '../../shared/audio/synth/scene-music.mjs';

const scores = { town: townJson, field: fieldJson, fight: fightJson, win: winJson }; // 樓層自己的樂譜
const music = createSceneMusic(() => soundOn ? audioContext : null, scores, {
  trackOf: (kind, state) => ({ town: 'town', fight: 'fight' })[kind] ?? 'field', // 種類 → 曲目，樓層自訂
  fades: { fight: 0.5, town: 2 },          // 新曲淡入秒數，未列者用 defaultFade（2）
  chooser: { engage: 0.5, calm: 4, linger: 3, zoneKinds: { plaza: 'town' } },
  out: ctx => ctx.destination,             // 可改接樓層的音量匯流排
});
button.onclick = () => music.start();     // 使用者操作後才出聲
// 每幀
music.update({ fighting, inTown, zone, boss, duel }, dt);
// Boss 倒下 1.2 秒後插播勝利短曲，播完回到場景曲
music.cue('win', 1.2);
```

- 場景種類：`boss1`、`boss2`…（`boss` 為階段數字時）、`duel`、`fight`、`town`、`zoneKinds` 的值，其餘為 `field`。優先序依此。
- 防抖：戰鬥要連續 `engage` 秒才切戰鬥曲；戰鬥結束後維持 `calm` 秒；離開城鎮後維持城鎮曲 `linger` 秒。
- 同一首曲子重複 `play` 不會重頭播；換曲時舊曲淡出、新曲淡入。
- 只要單軌播放時直接用 `createScorePlayer(line, scores).play(id, { fade, out, volume })`，每幀呼叫 `update()`。疊加第二層（例如雨聲）可再建一個播放器。

## 寫一首樂譜的步驟

1. 從 `examples/track-example.json`（循環曲）或 `examples/cue-example.json`（短曲）複製，改 `id`、`title`，`original` 保持 `true`（只放原創旋律）。
2. 先定 `bpm`、拍號與 `bars`，再寫每小節的 `patterns`，用 `voices[].sequence` 排列。
3. `node docs/shared/audio/synth/cli.mjs check 檔案` 校驗。
4. `node docs/shared/audio/synth/cli.mjs render --out .omc/preview --target-lufs -20 檔案` 輸出 WAV 試聽並量響度。背景音樂建議以 -20 LUFS 左右為目標、真峰值低於 -1 dBTP，同一層的曲子彼此差距不超過 ±3 LU；短曲可略高。

## 授權

所有 JSON 必須是原創內容，`original: true` 為必填；不可轉寫既有作品的旋律或取樣。
