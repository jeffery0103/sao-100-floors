# 第 24 層 WebAudio 合成音效

本目錄只含原創合成描述，不取樣、不引用 SAO 或其他既有作品。所有 JSON 都可由 WebAudio oscillator／noise buffer、gain envelope 與 biquad filter 解譯；現有 `docs/demos/floor-024/audio.js` 未修改。

## 格式

```json
{
  "schemaVersion": 1,
  "id": "sfx-id",
  "title": "名稱",
  "purpose": "用途",
  "description": "一句聲音描述",
  "original": true,
  "duration": 0.2,
  "gain": 0.35,
  "stackable": true,
  "layers": [
    {
      "source": "oscillator",
      "waveform": "triangle",
      "start": 0,
      "duration": 0.18,
      "frequency": { "from": 660, "to": 880, "curve": "exponential" },
      "gain": 0.3,
      "envelope": { "attack": 0.005, "decay": 0.04, "sustain": 0.35, "release": 0.08 },
      "filter": { "type": "lowpass", "from": 5000, "to": 2400, "q": 0.7 }
    }
  ]
}
```

- `source` 為 `oscillator` 或 `noise`；前者支援 sine／triangle／sawtooth／square，後者使用確定性偽隨機白噪音。
- 時間以秒為單位。`frequency` 的 `from`／`to` 是 Hz；noise 時代表濾波中心／截止頻率的控制值。
- `curve` 支援 `linear` 與 `exponential`，音高走向至少為正值。
- `gain` 是線性增益，`stackable` 表示快速重複觸發時可否重疊。不可疊加者應取消或截短前一個相同 ID。
- `duration` 建議比最後一層的 note 衰減尾端多 0.01–0.05 秒，避免 WAV 尾巴突停。
- `category` 可為 `ui`、`foe`、`ambience`、`footstep`、`story` 或 `boss`；環境音另有 `"loop": true`、`zone` 與 `recommendedGain`。

## 音效清單

| 檔案 | 用途與聲音 | 長度 | 建議音量 | 疊加 |
| --- | --- | --- | --- | --- |
| `level-up.json` | 升級：雙層上行三和弦，亮而不刺耳 | 1.40 秒 | 0.28 | 否；延後普通 UI 音 |
| `xp-gain.json` | 經驗值：快速雙點上挑 | 0.18 秒 | 0.12 | 是；每秒最多 10 次 |
| `drop.json` | 掉落物出現：短促低頻彈出加金屬泛音 | 0.42 秒 | 0.16 | 是；同幀最多 3 次 |
| `pickup-common.json` | 普通拾取：單次明亮木音 | 0.24 秒 | 0.15 | 是；每秒最多 6 次 |
| `pickup-rare.json` | 稀有拾取：兩層開放和音與泛音閃光 | 0.68 秒 | 0.22 | 否；覆蓋普通拾取 |
| `quest-accept.json` | 任務接取：紙面滑動與確定小鐘 | 0.58 秒 | 0.17 | 否 |
| `quest-complete.json` | 任務完成：三聲上行終止，呼應港口三拍 | 0.90 秒 | 0.24 | 否 |
| `quest-page.json` | 任務板翻頁：短紙刷與輕木邊 | 0.16 秒 | 0.10 | 是；每秒最多 8 次 |
| `dialogue-type.json` | 逐字顯示：極短低亮度滴答 | 0.045 秒 | 0.045 | 是；實作端需 voice cap |
| `dialogue-skip.json` | 對話跳過：快速向下切斷 | 0.13 秒 | 0.09 | 否；同幀只觸發一次 |
| `col-credit.json` | Col 入帳：兩枚硬幣相碰的上挑雙音 | 0.28 秒 | 0.15 | 是；每秒最多 5 次 |
| `inventory-full.json` | 背包滿／失敗：低沉雙斷，不與戰鬥危險音混淆 | 0.48 秒 | 0.20 | 否；同幀只一次 |

## 環境音層

| 檔案 | 區域／聲音 | 長度 | 建議疊加增益 |
| --- | --- | --- | --- |
| `amb-lake-wave.json` | 全湖岸；低頻往返的湖浪拍岸 | 12 秒 | 0.09 |
| `amb-harbor-rope.json` | 晨曦漁港／浮橋；纜繩摩擦與木船蹭護木 | 14 秒 | 0.07 |
| `amb-reeds.json` | 蘆葦淺灘；風穿蘆葦的寬頻摩擦 | 10 秒 | 0.08 |
| `amb-sunken-drips.json` | 沉沒舊城；屋簷滴水與短殘響 | 16 秒 | 0.075 |
| `amb-sluice-flow.json` | 舊水閘與閘室；低頻水流穿過閘葉 | 14 秒 | 0.10 |
| `amb-plaza-crowd.json` | 帕納雷澤廣場；無可辨語言的抽象人聲底噪 | 18 秒 | 0.055 |
| `amb-distant-bell.json` | 漁港至決鬥小島外港；遠處鐘身長尾，對應主線誤聽的終場鐘 | 20 秒 | 0.045 |

環境層以 3–4 秒淡入、4–6 秒淡出；可與區域 BGM 並行，但雨天至少將底層環境壓至 70%。遠鐘是情境氛圍，不代替關閉音效後的視覺鐘擺提示。

## 怪物音效

| 怪物 | 預警 | 攻擊／技能 |
| --- | --- | --- |
| 鋸額澤蟹 | `crab-warn` 1.60 秒：泡泡泥面加螯擦 | `crab-charge` 0.72 秒：低衝刺與濕碎泥 |
| 裂帆鱸 | `perch-warn` 1.80 秒：收窄 V 波低鳴 | `perch-leap` 0.86 秒：躍水上撲與落水爆聲 |
| 蘆影狼 | `wolf-growl` 1.10 秒：群體低吼合成 | `wolf-leap` 0.64 秒：壓低衝音與爪落 |
| 潮凝 | `slime-warn` 1.20 秒：液態膨脹脈動 | `slime-slam` 0.92 秒：落地重拍與濺液 |
| 拾閘族 | `goblin-taunt` 0.76 秒：無語言粗啞挑釁 | `goblin-throw` 0.58 秒：旋轉投物嘯聲 |
| 鏽閘衛 | `guard-warn` 1.35 秒：金屬齒輪低頻蓄力 | `guard-punch` 0.82 秒：重拳滑輪與落點 |

預警與攻擊同一招只觸發一次，且預警音不可被持續戰鬥音遮住。怪物受擊、倒下與 Boss 招式改用下方「戰鬥音效（SoundForge）」的錄製檔。

## 腳步聲

| 材質 | 變體 | 聲音與建議 |
| --- | --- | --- |
| 木棧道 | `footstep-wood-1/2/3`，0.16/0.14/0.18 秒 | 乾木低敲、板彈與短摩擦；連續步伐輪播，音量 0.12 |
| 石板 | `footstep-stone-1/2/3`，0.13/0.15/0.12 秒 | 中高頻硬點、短尾；音量 0.11 |
| 濕泥／蘆葦 | `footstep-mud-1/2/3`，0.22/0.20/0.24 秒 | 低黏吸與植物刷聲；音量 0.10 |
| 淺水 | `footstep-water-1/2/3`，0.28/0.25/0.30 秒 | 低噴濺加高頻飛沫；音量 0.13 |
| 金屬格柵 | `footstep-grate-1/2/3`，0.20/0.17/0.22 秒 | 金屬泛音與孔洞低震；音量 0.12 |

腳步變體應依目前速度隨機輪播、避免連續抽中同一檔，且與跑步速度一起音高偏移不超過 ±5%。同一雙腳最多疊加 2 聲。

## 劇情與 Boss 提示

| 檔案 | 用途與聲音 |
| --- | --- |
| `dialogue-start.json` | 對話開始：柔和雙點開場，0.26 秒；與既有 `dialogue-skip` 0.13 秒成開／收關係 |
| `duel-countdown.json` | 決鬥開始倒數：三次 0.18 秒間隔的逐升木鐘，總 0.92 秒 |
| `duel-win.json` | 決鬥勝：三和弦短終止，0.72 秒 |
| `duel-lose.json` | 決鬥負：低落雙音，0.60 秒 |
| `ferry-whistle.json` | 渡船出發：兩頻合成汽笛，0.95 秒；只在安全區事件觸發 |

劇情提示音量約 0.08–0.22。

## 戰鬥音效（SoundForge）

打擊（依怪物材質）、爆擊、MISS、被擊、彈刀、格擋、擊倒、三位角色的劍技揮砍與突刺、蓄力、爆發技切入與收尾，以及 Boss 撞鐘背甲的預警、招式、水流、鐘聲、階段轉換與倒下，都由 [SoundForge SFX Engine](https://github.com/waterdolphinkiller/soundforge-sfx-engine)（MIT）的程序化物理合成產生，不用任何取樣。描述在 `soundforge/hits.json`、`boss.json`、`skills.json`，以 `python soundforge/build.py --soundforge <SoundForge 資料夾> --ffmpeg <含 libmp3lame 的 ffmpeg>` 重算（WAV 只留在 repo 外的工作資料夾），輸出 `docs/demos/floor-024/sfx/combat/<id>-<n>.mp3`（80 kbps 單聲道，iOS Safari 可播）與 `combat-sfx-data.js`。每個音效 1–4 個版本，遊戲每次隨機挑一個並微調音高與音量（`combat-sfx.js`）。

## 活動限定：湖都冬夜燈會

以下資產僅限聖誕／冬夜燈會活動使用，音樂與旋律均為原創，不引用任何既有聖誕歌或公版聖誕旋律：

| 檔案 | 用途與聲音 | 長度 | 建議音量 | 疊加 |
| --- | --- | --- | --- | --- |
| `lantern-light.json` | 燈籠點亮；暖鈴泛音與低噪點火感 | 0.62 秒 | -18 dBFS RMS | 否；同幀只觸發一次 |
| `footstep-snow-1.json` | 鬆雪踩踏；雪粒摩擦與低沉下沉 | 0.26 秒 | -24 dBFS RMS | 是；輪播 |
| `footstep-snow-2.json` | 薄雪踩踏；乾脆雪晶收縮 | 0.22 秒 | -24 dBFS RMS | 是；輪播 |
| `footstep-snow-3.json` | 深雪踩踏；吸壓與雪粒滑落 | 0.30 秒 | -24 dBFS RMS | 是；輪播 |
| `ice-crack.json` | 冰缘碎裂；三道短促高頻裂線 | 0.82 秒 | -22 dBFS RMS（瞬態） | 否；避免重疊 |
| `event-reward-bell.json` | 活動獎勵鈴；原創兩三層上行鈴音 | 0.86 秒 | -18 dBFS RMS | 否；活動結算時優先 |

所有值都保留 BGM headroom。對話逐字、翻頁與經驗值屬高頻 UI，應以 30–40 ms 播放節流或 voice cap 避免密集疊音。

## 檢查與預覽

```powershell
node floors/floor-024/sfx/check.mjs
node floors/floor-024/sfx/render.mjs
```

校驗器檢查必要欄位、原創宣告、環境 8–20 秒循環或一般短音範圍、各層時長、ADSR、濾波器、音高走向及結尾。渲染器輸出立體聲 22050 Hz、16-bit PCM 至 `$F024_WORK_DIR/sfx-preview/<id>.wav`（`F024_WORK_DIR` 未設定時為系統暫存目錄下的 `floor-024-work`）；可在命令尾附一個或多個 ID 只渲染指定音效。

## V2 混音目標

渲染器支援可選 `mix`：`lowpassHz`、`echo` 與 `targetLoudnessDb`；未聲明時依類別套用柔和預設。腳步統一約 -24 dBFS RMS、低通 3.6 kHz，避免連續腳步累積刺耳；普通／稀有拾取約 -20／-19 dBFS、升級約 -18 dBFS、對話逐字約 -26 dBFS。

前後預覽分別輸出至：

- `$F024_WORK_DIR/music-v2/sfx-before/<id>.wav`
- `$F024_WORK_DIR/music-v2/sfx-after/<id>.wav`
