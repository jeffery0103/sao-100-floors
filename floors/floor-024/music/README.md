# 第 24 層 WebAudio 原創樂譜

本目錄的 JSON 是可由 WebAudio（oscillator、gain envelope、filter、noise source）直接解譯的樂譜資料，不依賴瀏覽器或音檔。現有 `music.js` 只播放 OGG，`audio.js` 只合成水聲與短提示；接線端未在本任務修改。

## 格式

```json
{
  "schemaVersion": 1,
  "id": "track-id",
  "title": "曲名",
  "scene": "情境",
  "description": "一句設計摘要",
  "original": true,
  "bpm": 88,
  "timeSignature": [4, 4],
  "key": { "tonic": "D", "scale": "major pentatonic" },
  "bars": 16,
  "loop": { "startBeat": 0, "endBeat": 64 },
  "instruments": {
    "lead": {
      "waveform": "triangle",
      "range": [60, 84],
      "gain": 0.18,
      "envelope": { "attack": 0.01, "decay": 0.12, "sustain": 0.45, "release": 0.3 },
      "filterHz": 4200
    }
  },
  "patterns": {
    "A": [[0, 74, 0.75, 0.72]]
  },
  "voices": [
    { "instrument": "lead", "sequence": ["A", "A"] }
  ]
}
```

- `timeSignature` 決定每小節節拍長度：分子 × `4 / 分母`，因此 7/8 為 3.5 拍。
- `patterns` 內每項都是一小節的音符序列；音符固定為 `[小節內起始拍, MIDI 音高, 持續拍數, 力度]`。
- `MIDI 60` 為 C4。噪聲樂器仍使用 MIDI 值控制濾波器中心音高，校驗器同樣檢查其宣告音域。
- `voices[].sequence` 每一格代表一小節，所以全部聲部都必須與 `bars` 相同長度。
- `loop.startBeat`、`loop.endBeat` 以四分音符拍為單位；目前曲目皆從第 0 拍循環完整 16 小節。勝利曲仍提供可循環資料，但展示時可只播放一輪。
- 非循環短句以 `"loop": { "enabled": false }` 表示，長度限制為 4–8 小節；其餘完整曲目仍為 16–32 小節。
- `gain` 是線性 WebAudio 增益。播放器應保留主匯流排 headroom，並用情境對話／SFX ducking 控制總響度。

## 曲目

| 檔案 | 對應情境 | 樂曲重點 |
| --- | --- | --- |
| `town-day.json` | 帕納雷澤白天 | D 大調五聲，88 BPM；主旋律為三角波撥弦，木箱節奏暗示港都三拍。 |
| `town-night.json` | 帕納雷澤夜晚 | D Dorian，64 BPM；主旋律為柔和 sine 泛音，在共同音上保留與白天曲的銜接。 |
| `field-explore.json` | 野外探索／蘆葦淺灘、霧隱群島、沉沒舊城 | E Dorian，72 BPM；濾波 sine 木管色彩主旋律配空心 pad。 |
| `field-combat.json` | 一般野外戰鬥「蘆岸破陣」 | D 小調，156 BPM、24 小節；i–VI–III–VII 主歌與 VI–VII–III 大調上揚副歌，鋸齒弦樂十六分頑固音型、雙層銅管號角主題、太鼓＋小鼓，第 16 小節小鼓漸強滾奏進副歌。 |
| `boss-phase-1.json` | 撞鐘背甲第一階段「閘前對峙」 | C# Phrygian dominant，108 BPM、7/8（2+2+3）；十六分弦樂頑固音型、雙層銅管號角動機、合唱墊、鐘聲標拍、太鼓＋小鼓，第 12 小節滾奏進高潮。 |
| `boss-phase-2.json` | 撞鐘背甲第二階段「決堤」 | C# Phrygian dominant，144 BPM、7/8；第一階段號角動機加倍節奏、副歌提高八度，合唱墊全程、太鼓與小鼓加密，保留同拍轉場。 |
| `victory.json` | 戰鬥／任務勝利與主線結尾 | D 大調，96 BPM；三角波木琴主旋律完成港口二拍後的三拍終止。 |
| `harbor.json` | 晨曦漁港 | A Mixolydian 五聲，72 BPM；三角波撥弦主旋律保留二聲木箱句的第三拍空格。 |
| `duel.json` | 決鬥小島・岳的決鬥 | B Dorian，112 BPM；乾脆三角波對答是 5/4 的主旋律。 |
| `rain.json` | 雨天疊加層 | D Dorian 疊加，64 BPM；高頻噪音雨滴與 sine 滴水做環境主線。 |
| `defeat.json` | 失敗／倒下短句 | D Dorian，68 BPM；sine 下行旋律，6 小節不循環。 |
| `mist-isles.json` | 霧隱群島 | E Dorian，72 BPM；浮標鈴音、低通霧氣 pad 與三拍湖水噪音。 |
| `winter-night.json` | 活動限定・主城冬夜燈會 | D Dorian，72 BPM、6/8；暖色 pad、木質鈴與串聯燈籠音，6拍慢三拍。 |
| `xmas-festive.json` | 活動限定・聖誕廣場與合照 | G 大調，124 BPM、搖擺 4/4；原創 8 小節鐘琴主題（A-B-A，24 小節），雪橇鈴、撥奏貝斯、反拍和弦與暖色 pad。 |

全部旋律與節奏均為本文件及樂譜資料的原創內容，未引用或改編 SAO 原作或其他既有作品配樂。

## 轉場建議

| 起點 | 終點 | 建議 | 可同調銜接 |
| --- | --- | --- | --- |
| 主城白天 | 漁港 | 2.0 秒等功率交叉淡化，於 `harbor` 主音 A 進入 | 以 D/F♯／A 的共同音短尾銜接 |
| 漁港 | 野外探索 | 2.4 秒，先於第 1 拍抽掉木箱層 | A Mixolydian 與 E Dorian 可共用 A／E |
| 野外探索 | 野外戰鬥 | 交戰持續 0.5 秒後切入，0.5 秒交叉淡入；離戰 4 秒後以 2.4 秒淡回探索 | 同用 D 音錨點 |
| 主城白天 | 主城夜晚 | 3.0 秒，只在小節邊界替換 stem，先保留 D 共同音 | 同主音 D，白天 D 大調平滑轉 D Dorian |
| 一般／任務場景 | 決鬥 | 1.0 秒，接受挑戰後抽除環境聲的 30% | 不要求同調；以無旋律 wood pulse 過門 |
| 野外戰鬥／決鬥 | 勝利 | 0.15–0.3 秒短疊接，從下一拍直接進終止句 | 戰鬥 D 與勝利 D 可同調；決鬥 B 先停於 B 音 |
| Boss 第一階段 | Boss 第二階段 | 0 秒節拍重置、於同一 7/8 拍位交叉半小節；先抽高頻 0.35 秒 | 同主調、同 7/8，C# 音核必須連續 |
| Boss 第二階段／任務結算 | 勝利 | 0.8 秒，先終止水流噪音，於 2 秒後進 D 大調 | C#→D 轉移後可用半音上行銜接 |
| 任一底層曲 | 雨天 | 3.0 秒疊入、4.0 秒疊出；切勿重啟底層曲 | 雨層為 D Dorian 疊加，與 D 調曲最自然 |
| 任一戰鬥 | 失敗 | 0.4 秒抽掉戰鬥高頻，播放 6 小節後 1.2 秒靜音 | 不同調硬切，失敗短句由 D Dorian 下行收束 |
| 漁港／野外探索 | 霧隱群島 | 2.4 秒交叉淡化，霧散後保留浮標鈴尾韻；霧區內抽掉高頻湖水層 | A／E 共同音可銜接；E Dorian 與現有野外探索同調 |

## 檢查

在專案根目錄執行：

```powershell
node floors/floor-024/music/check.mjs
node floors/floor-024/music/render.mjs
```

校驗器會檢查 JSON 可解析性、必要欄位、小節限制、各聲部序列長度、小節內事件長度、循環點、樂器參數、MIDI 音域與原創宣告。渲染器會把每份 JSON 各渲染一個循環（失敗短句渲染完整一輪）為立體聲 22050 Hz、16-bit PCM WAV，輸出至 `$F024_WORK_DIR/music-preview/<id>.wav`（`F024_WORK_DIR` 未設定時為系統暫存目錄下的 `floor-024-work`）。

## V2 混音預設與目標響度

渲染器支援可選 `mix`：`lowpassHz`、`echo`（`delayMs`／`feedback`／`mix`／`stereo`）與 `targetLoudnessDb`。聲音資料仍可省略新欄位；未聲明時自動使用柔化 ADSR、預設低通與立體聲向中。

| 曲目 | 目標響度 | 混音重點 |
| --- | --- | --- |
| `town-day` | 約 -20 dBFS RMS | 7.6 kHz 低通、120 ms 短回聲、主旋律微左聲像 |
| `harbor` | 約 -20 dBFS RMS | 7 kHz 低通、150 ms 回聲、木箱與提琴分散 |
| `field-explore` | 約 -21 dBFS RMS | 6.5 kHz 低通、180 ms 濕岸空間感 |
| `field-combat` | 約 -17 dBFS RMS | 將鋸齒主奏改三角波、5.2 kHz 低通、保持戰鬥可辨度 |
| `boss-phase-1` | 約 -18 dBFS RMS | 5.8 kHz 低通、鐘板金屬尾端不尖銳 |
| `boss-phase-2` | 約 -17 dBFS RMS | 壓力聲改三角波、5.4 kHz 低通，保留第二階段衝擊 |

V2 前後預覽輸出至 `$F024_WORK_DIR/music-v2/after-<id>.wav` 與 `before-<id>.wav`。

執行樂曲與音效 renderer 後，響度報告會寫入 `$F024_WORK_DIR/loudness-report.md`，記錄簡化 RMS、峰值、目標响度與 ±3 dB 判定；所有輸出封頂於 -1 dBFS。
