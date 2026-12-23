---
floor: 5
audio_pack_id: "audio-floor-005"
composer_or_curator: "@Dawnowo1101"
license: "CC-BY-SA-4.0"
ai_assisted: true
ai_role: "AI 協助整理原創配器、BPM、調性與可復現作曲 Prompt，並於 v0.2 補齊全服共用 BGM 佔位對接規格，經層主審校"
---

# 🎵 第 5 層音樂與聲景規格（Audio & Music Spec）

> ✅ **原創配樂首曲已交付（規格 v1.0 缺口補齊）**：第 1 節主城主題曲〈無菌圈的靜音〉已完成原創音檔 [`audio/floor-005-theme.ogg`](./audio/floor-005-theme.ogg)（程式合成、無任何取樣或現成素材，不使用官方商業原聲帶或無授權音檔）；第 2～5 節（野外／迷宮聲景、Boss 戰配樂、系統音）仍為後續原創目標規格，待逐首補上。
> 🔊 **共用佔位與 Demo 聲景接入**：Demo 現行仍透過全服共用 [`BgmCrossfader`](../../docs/shared/audio/bgm-player.js) 以**相對路徑**引用第 1 層共用四曲作為 **placeholder**（詳見第 6 節）；本層原創主題曲交付後列為主城 `town` 軌的正式替換候選，Demo 接入時機待維護者核可後另行切換，不複製共用 `.ogg` 進本層目錄。
> 設計原則：整層聲音要讓玩家聽出「無菌／濕潤」的對比，以及菌毯週期（退縮→蔓延→盛放→噴孢）的情緒起伏。

## 1. 主城主題曲（Town Theme）：〈無菌圈的靜音〉

- **情緒關鍵詞**：乾燥、安靜、略帶警戒的溫暖；像在手術室旁喝一杯熱麥茶。
- **BPM / 拍號 / 調性**：72 BPM · 4/4 · D 多利安（Dorian）
- **主奏樂器**：木笛（低音 alto flute 風格）、輕擊的木魚與刮片、低音大提琴撥奏、毛氈鎚擊的音磚（glockenspiel 弱奏）
- **混音**：偏乾（無混響），強調近距離細節；圈內停止任何高頻刺耳音；圈外過熏蒸門時切到濕潤版本（加入低頻水滴與混響）
- **結構與循環點**：0:00–2:08 無縫循環；0:00–0:16 僅有呼吸般的長音與氈毯腳步
- **AI / 編曲參考 Prompt**：`Dry, hushed medieval-fantasy town theme, alto flute and felted glockenspiel, pizzicato double bass, soft wood-block pulse, no reverb, intimate and slightly cautious, loopable, 72 BPM, 4/4, D dorian`
- **✅ 已交付音檔（v1）**：[`audio/floor-005-theme.ogg`](./audio/floor-005-theme.ogg)｜80.0 秒無縫循環（24 小節）｜約 0.79 MB｜Ogg Vorbis
  - **編曲對照**：72 BPM · 4/4 · D 多利安，主旋律以 D 小調五聲音階（D–F–G–A–C）為骨；和聲進行 Dm–F–C–G 四小節循環。和聲長音墊＋撥奏低音＋音磚（前奏／尾奏）鋪底，木管主旋律（合成長笛音色＋氣聲）於第 5 小節進入，中段加入撥弦琶音（Karplus-Strong 合成）與低頻菌毯脈動（A1 正弦脈衝，暗示圈外濕潤世界），尾奏回到前奏質地收束循環。
  - **製作方式**：全曲以程式合成（Python／numpy 訊號合成＋自生成殘響 IR），無取樣、無現成素材、無外部音樂引用；循環接點經波形核對（接點電平連續、無削波、峰值 −0.9 dB）。
  - **使用場景**：主城／無菌圈 `town` 主 BGM 正式候選（替換第 6 節共用 placeholder 的 `town` 軌）；野外探索可作低強度變奏基底，Boss 戰不使用本曲（Boss 曲仍為第 3 節目標規格）。

## 2. 野外與迷宮氛圍（Field & Labyrinth）

- **螢光菌毯外環（日／夜變奏）**
  - 白天：72–80 BPM，木管與豎琴撥奏、輕微打擊；菌毯發光弱，音樂乾淨輕巧
  - 夜晚：長弦樂音墊 + 水滴式音磚 + 緩慢低頻脈動，營造冷藍燈海感；採集點加入輕微的『啵啵』音效層
- **菌毯週期聯動**
  - 退縮期：稀疏、旋律線清晰
  - 蔓延期：加入第二層持續低音，節奏逐漸密集
  - 盛放期：高頻弦樂震音 + 木琴快速音型，焦慮感上升
  - 噴孢期：近乎無旋律，只有寬頻噪音（模擬孢子霧）、低頻共鳴與壓縮的呼吸聲
- **孢子霧迷宮**：無旋律；低頻脈動 + 遠處的長音（巨大肺葉感）+ 看不見的豆莢爆裂聲；音場刻意狹窄、方向感模糊
- **遺物挖掘場**：深度越深，整體音高越低；D1 輕快鎬聲節奏、D2 加入金屬回音、D3 加入遠處低沉的石磨聲、D4 靜到只剩自己的呼吸與鋼梁的細微金屬共鳴
- **迷宮塔**：石室回音 + 滴水聲；越接近 Boss 房，長音越明顯

## 3. 守層 Boss 戰配樂（Boss Battle）：〈呼吸廳〉

- **整體設計**：配樂的節奏與 Boss 的 12 秒呼吸週期同步——吸氣時音樂向內收（音量與頻寬壓縮），吐息時向外擴（弦樂與銅管漲開）。
- **Phase 1（100%～60%）**：96 BPM · 6/8 · E 小調；低音大鼓 + 大提琴切分，木管上行長音模擬吸氣。每 12 秒一個大呼吸小節。
- **Phase 2（60%～25%）**：108 BPM；加入合唱母音（Ah／Oo）與銅管短音階；雙重吐息時鼓點暫停半拍。
- **Phase 3（25%～0%）**：132 BPM · 4/4 · E 弗里吉安；壓縮感強烈，高頻弦樂顫音、定音鼓密集；絕望吐息前 2 秒全樂團靜音只剩低頻長音，然後爆發。
- **勝利 Jingle**：5 秒，木管與弦樂以主城主題動機重現，帶著濕氣散去的乾淨尾音。
- **AI / 編曲參考 Prompt**：`Dark fantasy boss battle, rhythm synchronized to a 12-second breathing cycle, low taiko and cellos, contracting then expanding orchestral swells, wordless choir, E minor to E phrygian, 96 to 132 BPM, no vocals with lyrics`

## 4. 登出石碑聲景與系統音（Logout Monolith & System Sounds）

- **按下按鈕與安全登出**：一聲短促、輕快的木製『咔』+ 系統公告式的三音提示（約 0.8 秒，原創音色，不模仿任何商業 UI 音），隨後接一段溫和淡出的安全登出收尾和弦（約 1.5 秒，帶玩家回到 LINK START 標題）。
- **稱號獲得**：三音上行，木琴與音磚輕快收尾，約 1.2 秒。
- **安全登出／休息圈**：進入半徑 12 公尺時背景音樂淡入『茶爐與紙頁翻動』的暖色聲景，離開時淡出。

## 5. 無障礙與音量建議

- 噴孢期與 Boss P3 的寬頻噪音需提供降噪選項（音量 -6 dB）。
- 所有搞笑系統訊息配音（若未來配音）必須避開尖銳高頻，維持圈內「安靜」的設定。
- 不得出現以現實歌曲或網路流行音效為梗的片段。

---

## 6. 共用 BGM 佔位接入、場景 Ducking 與傳送過場音效（v0.2–v1.0 Demo 對照）

> **狀態標註**：本節為**過渡期 placeholder 與 Demo 實作音效規格**，對應 `docs/demos/floor-005/`（`world.js`、`labyrinth.js`、`teleport-fx.js`）；**主城主題曲已交付**（第 1 節 `audio/floor-005-theme.ogg`，列為 `town` 軌正式替換候選，Demo 切換時機待維護者核可），其餘第 2～5 節原創配樂與聲景規格**完整保留為本層正式目標**，待逐首完成後替換。
> **資產規範**：依 [`docs/shared/audio/README.md`](../../docs/shared/audio/README.md) 與倉庫原則，**絕不複製 `.ogg` 進 `floors/floor-005/` 或 `docs/demos/floor-005/`**，一律以相對路徑複用全服共用音軌（授權 `CC BY-SA 4.0`）與 [`docs/shared/audio/bgm-player.js`](../../docs/shared/audio/bgm-player.js)（授權 `MIT`）。

### 6.1 第 5 層區域與四曲映射表（全層規格 × Demo 大世界／迷宮頁對照）

| 曲目 ID | 共用音軌路徑（相對 `docs/demos/floor-005/`） | 倉庫實際路徑 | 時長 / 體積 | 第 5 層對應區域與 Demo 頁面場景 | 建議切換與音量備註 |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `town` | `../floor-001/audio/floor-001-town-beginnings.ogg` | `docs/demos/floor-001/audio/floor-001-town-beginnings.ogg` | `169.1 s` / `1,630 KB` | **無菌圈主城（卡爾路因核心）**：轉移門廣場、培養槽大廳／廣場培養槽、滴定廳、登出石碑 12 m 安全圈（Demo `index.html` 起始與返城區） | 初入 `fadeInMs: 2200`；穿過北熏蒸門回圈 `fadeInMs: 1800`／`fadeOutMs: 1400`。`baseVolumes.town: 0.40` 維持圈內偏靜質感（替換目標：第 1 節〈無菌圈的靜音〉） |
| `plains` | `../floor-001/audio/floor-001-emerald-plains.ogg` | `docs/demos/floor-001/audio/floor-001-emerald-plains.ogg` | `170.0 s` / `1,613.6 KB` | **大世界野外與迷宮探索**：外溼區、螢光菌毯外環、遺物挖掘場 D1–D4 非戰鬥探索（Demo `index.html` 出北熏蒸門後）；**獨立迷宮頁入口石室與 7×16 五色地標迷宮（Demo `labyrinth.html` 預設探索曲）** | `baseVolumes.plains: 0.48`；大世界出北熏蒸門或迷宮頁自 Boss 房撤回／擊破後以 `fadeInMs: 1800, fadeOutMs: 1400` 交叉淡入（替換目標：第 2 節外環與迷宮聲景） |
| `combat` | `../floor-001/audio/floor-001-field-combat.ogg` | `docs/demos/floor-001/audio/floor-001-field-combat.ogg` | `172.0 s` / `1,707.3 KB` | **孢子霧迷宮警戒／遭遇戰、遺物挖掘場引怪戰鬥、外環與迷宮塔一般野怪戰鬥**（Demo 兩頁均已註冊 `combat` 軌道，供後續實裝野怪戰鬥接軌） | `baseVolumes.combat: 0.52`；開戰快速切入（`fadeInMs: 900, fadeOutMs: 1100`），脫戰後平滑淡回 `plains`／`town`（替換目標：第 2 節迷宮與挖掘場分層聲景） |
| `boss` | `../floor-001/audio/floor-001-boss-illfang.ogg` | `docs/demos/floor-001/audio/floor-001-boss-illfang.ogg` | `64.1 s` / `869.0 KB` | **遺跡心室・呼吸廳／Demo 迷宮頁 Boss 房（`labyrinth.html`，菌母・米塞莉亞）** | `baseVolumes.boss: 0.56`；Demo 跨過菌膜門（`z ≤ -196.2`）觸發菌母遭遇時切入（`fadeInMs: 1800, fadeOutMs: 1400`），撥膜撤出迷宮（`z ≥ -194.5`）或擊破後切回 `plains`；全層規格開戰建議 `fadeInMs: 1200, restart: true`，Phase 2 `setIntensity(1.08, 1200)`、Phase 3 `setIntensity(1.15, 900)`（替換目標：第 3 節〈呼吸廳〉） |

> **頁面分軌與合成備援**：Demo 大世界頁（`world.js`）掛載 `town`／`plains`／`combat` 三軌，迷宮獨立頁（`labyrinth.js`）掛載 `plains`／`combat`／`boss` 三軌；使用者首次互動點擊後才解鎖音訊。若瀏覽器不支援 `.ogg` 或離線載入失敗，兩頁皆透過 `onFallback` 降級至 Web Audio 低通濾波合成環境底噪（無菌圈 `132 Hz`／菌毯與迷宮 `78 Hz`／Boss 房 `64 Hz`，基準增益 `0.032` 並同步接受 ducking 衰減）。

### 6.2 場景優先 Ducking 規格（Scene-Priority Ducking）

為維持本層「環境聲景優先於背景配樂」的聽感層次，兩頁皆維持即時 `setIntensity()` 下壓機制（`BGM_DUCK_MIN = 0.55`、`BGM_DUCK_THRESHOLD = 0.025`，下壓淡出 `650 ms`、回升淡入 `850 ms`）：

- **大世界頁（`world.js`）**：穿越北熏蒸門消毒廊道時，依門內蒸氣覆蓋深度 `gateSteamDepth` 連續下壓 BGM 並拉高帶通蒸氣噪音（`820 → 1140 Hz`）；觸發熏蒸銅鈴與噴氣音效時，額外維持 `2100 ms` 窗口的 `sfxDuck = 0.8`，以 `duckDepth = max(gateSteamDepth, sfxDuck)` 計算目標音量 `lerp(1.0, 0.55, duckDepth)`，確保「乾→濕」切換聲景不被 BGM 蓋過。
- **迷宮與 Boss 頁（`labyrinth.js`）**：於 Boss 房投擲培養抑制劑削弱菌牆（`1150 ms` 窗口）或擊破菌母觸發勝利演出（`1900 ms` 窗口）時，施加 `sfxDuck = 0.8` 暫時下壓 BGM，讓菌絲嘶鳴（帶通噪音 `1950 → 420 Hz`）、牆體低頻退縮音（`96/118 → 42 Hz`）與擊破三音上行提示（`523.25 / 659.25 / 783.99 Hz`）清晰透出，窗口結束後平滑回升。

### 6.3 傳送過場音效規格（Teleport Transition SFX）

跨頁傳送（大世界挖掘場隱藏傳送陣 `(48.0, -417.0)` ↔ 迷宮入口傳送陣 `(500.0, -53.2)`，以及 Boss 房後方龕室傳送光碑 `(504.4, -230.2)` 返回廣場）由共用模組 [`teleport-fx.js`](../../docs/demos/floor-005/teleport-fx.js) 的 `playTeleportSfx()` 以原創 Web Audio 正弦合成執行，不模仿商業 UI 音效、避開尖銳高頻，僅於音訊解鎖且未靜音時播放：

| 方向 | 搭配視覺過場 | 音型與頻率序列（正弦波） | 時間包絡與滑音 |
| :--- | :--- | :--- | :--- |
| **去程（`direction: 'out'`）** | `1.45 s` 藍光柱升起＋上升光粒＋全畫面光暈淡出 | 4 音上行：`440 Hz` → `587.33 Hz` → `880 Hz` → `1174.66 Hz`（延遲 `0 / 0.14 / 0.28 / 0.44 s`） | 每音線性起音 `0.04 s`、指數衰減（時長 `0.55 / 0.62 / 0.82 / 0.95 s`，振幅 `0.06 / 0.065 / 0.07 / 0.055`），音高上滑 `×1.12` 營造升空感 |
| **抵達（`direction: 'in'`）** | `1.25 s` 不透明遮罩解除＋反向落粒淡入 | 3 音下行：`1046.5 Hz` → `783.99 Hz` → `523.25 Hz`（延遲 `0 / 0.14 / 0.28 s`） | 每音起音 `0.04 s`、指數衰減（時長 `0.65 / 0.72 / 0.85 s`，振幅 `0.055 / 0.06 / 0.065`），音高微降 `×0.94` 營造落地收束感 |

### 6.4 `BgmCrossfader` 標準引用範例（供 `docs/demos/floor-005/*.js` 使用）

```js
// Placeholder BGM integration via shared BgmCrossfader (docs/shared/audio/README.md)
import { BgmCrossfader } from '../../shared/audio/bgm-player.js?v=1';

const bgm = new BgmCrossfader({
  tracks: {
    town: '../floor-001/audio/floor-001-town-beginnings.ogg',
    plains: '../floor-001/audio/floor-001-emerald-plains.ogg',
    combat: '../floor-001/audio/floor-001-field-combat.ogg',
    boss: '../floor-001/audio/floor-001-boss-illfang.ogg',
  },
  baseVolumes: {
    town: 0.40,
    plains: 0.48,
    combat: 0.52,
    boss: 0.56,
  },
  fadeInMs: 1800,
  fadeOutMs: 1400,
  // 若瀏覽器不支援 .ogg 或離線失敗，可於 onFallback 降級至 Web Audio 合成菌毯環境音
});

// 1) 降臨卡爾路因轉移門 / 穿過熏蒸門返回無菌圈
bgm.unlock();
bgm.play('town', { fadeInMs: 2200 });

// 2) 出熏蒸門進入外溼區、螢光菌毯外環或挖掘場探索
bgm.play('plains', { fadeInMs: 1800, fadeOutMs: 1400 });

// 3) 進入孢子霧迷宮警戒區或觸發挖掘場／野外戰鬥
bgm.play('combat', { fadeInMs: 900, fadeOutMs: 1100 });

// 4) 遺跡心室・呼吸廳 Boss 戰（菌母・米塞莉亞）
bgm.play('boss', { fadeInMs: 1200, restart: true });
bgm.setIntensity(1.08, 1200);   // Phase 2（60% HP）
bgm.setIntensity(1.15, 900);    // Phase 3（25% HP）
bgm.stop({ fadeMs: 1200 });     // 討伐結算前淡出
```

> **備註（機讀欄位說明）**：截至 v0.2，`floors/floor-XXX/design-spec.yaml` 與 `prototypes/link-start/link_start.py` 均無既有 BGM 機讀欄位慣例，因此本層僅於此處提供標準化文件與程式引用規格，不另行自創引擎未讀取之 YAML 欄位；待全服訂定統一音訊 manifest schema 後再補接。
