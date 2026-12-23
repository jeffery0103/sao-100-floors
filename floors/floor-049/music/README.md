# 第 49 層 WebAudio 原創樂譜與音效

本層的音樂與音效全部是可由 WebAudio 直接解譯的 JSON（格式見 [`docs/shared/audio/synth/README.md`](../../../docs/shared/audio/synth/README.md)），沒有任何音檔。內容依 [`../audio.md`](../audio.md) 實作；播放端的接線留待 Demo。

## 樂譜（music/）

| 檔案 | id | 情境 | BPM／拍號／調 | 循環 |
| --- | --- | --- | --- | --- |
| `01-dome-market.json` | `dome-market` | 穹頂市集《開秤三十五分》 | 112 · 4/4 · A 大調 | 42 小節 = 1:30 |
| `02-duskway.json` | `duskway` | 暗夜交易道《一盞一盞》 | 62 · 4/4 · D 多利安 | 46 小節 ≈ 2:58 |
| `03-gate-labyrinth.json` | `gate-labyrinth` | 關隘迷宮《配重》 | 96 · 7/8 · G 小調 | 64 小節 = 2:20 |
| `04-dawncaller-p1.json` | `dawncaller-p1` | Boss 《仿燈》Phase 1 鏡列展開 | 138 · 4/4 · D 小調 | 58 小節 ≈ 1:41 |
| `04-dawncaller-p2.json` | `dawncaller-p2` | Phase 2 仿燈（祖本） | 同上 | 69 小節 = 2:00 |
| `04-dawncaller-p3.json` | `dawncaller-p3` | Phase 3 全照 | 同上 | 46 小節 = 1:20 |
| `04-dawncaller-p4.json` | `dawncaller-p4` | Phase 4 過熱與熄 | 同上 | 10 小節 ≈ 0:17.4（全奏 5 小節＋近乎全靜 5 小節） |

Duskway 的 3:00 與 Phase 4 的 0:18 在整數小節下無法精確（62 BPM 下 3:00 = 46.5 小節；138 BPM 下 9 秒 = 5.17 小節），取最接近的整數小節。

## 燈號動機

四音「短—短—長—短」，音程固定為 主音、主音、+7、+5（A 大調為 A-A-E-D，D 調為 D-D-A-G，G 小調為 G-G-D-C），節奏起拍 0 / 0.5 / 1 / 2.5 拍。各樂章的處理：

- 市集：中提琴低八度、力度 0.35，只在每 8 小節循環的第 4、8 小節（樂句縫隙）出現，被人聲底噪蓋住。
- 商路：`lamp_tap`（中性的提燈敲擊音色）原樣、乾淨地每 6 小節一次，每 12 小節接兩次漸弱回應，表示訊號一路向西傳。
- 迷宮：力度 0.35，與 7/8 的重音分組永不對齊；起拍依序為 0 / +0.5 / 長音縮短，被鏈條、貨板與預置弦樂的節奏吃掉。
- Boss：Phase 1 由弦樂原樣演奏；Phase 2 另有玻璃＋金屬的祖本版本，起拍相同、延遲 0.25 拍、高八度，只有弦樂版伴隨鏈條重音；Phase 3 推到極高音域；Phase 4 全奏段第 1 小節出現，靜音段沒有任何旋律。

## 四色配器

同一個樂器名稱在四首中是同一個身分：`amber_pluck`（低音撥弦）、`indigo_glass`／`indigo_glass_tap`（玻璃琴）、`cyan_flute`＋`cyan_breath`（木笛與氣息聲）、`crimson_colegno`（弓背敲弦）、`white_steps`（白：只有腳步聲，沒有樂器）。聲部的 `stem` 欄位標明所屬顏色或層，供播放端依時段與附近商隊顏色開關。

## 格式裡的額外欄位

`stem`（每個聲部）、`stems`、`states`、`motifNote`、`gapNote`、`loopTarget` 等屬於自由欄位，校驗器不檢查，只供播放端與讀者參考。

## 沒有寫進格式的部分

- 時段變奏（長昏／正照／全夜）是 stem 開關與交叉淡化，由播放端執行；`states` 只是建議。
- 配重層「籃裡越重越沉越慢」要播放端對 `counterweight` stem 即時降音調／降速。
- Boss Phase 2 祖本版的「反相」與「崖上（立體聲上方）」：渲染為單聲道，格式沒有相位與聲像；以延遲、高八度與玻璃／金屬音色代替。
- 吹燈鼬撞倒提燈後的半秒全靜音不是音檔也不是音效檔：由 Demo 同時切斷音樂與環境聲 0.5 秒，之後才放桁架蛛絲聲。
- 旋律樂器的 `filterHz` 只作用於噪音波形（校驗器／渲染器語義），所以鋼絲質感、手搖風琴的濾波音色只能靠波形與包絡近似。

## 音效（sfx/）

| 檔案 | 內容 | 備註 |
| --- | --- | --- |
| `trade-open-bell.json`／`trade-close-bell.json` | 開秤鐘（A4）／收秤鐘（E4） | 各一聲，硬性銜接點 |
| `lantern-registry-hoist.json` | 燈籍驛吊籠鏈條 | 棘輪漸慢，最後一下悶撞 |
| `lantern-glass-tap.json` | 提燈擱上計程石柱 | 可疊加 |
| `lantern-glass-signal.json` | 短短長短的實體敲擊 | 與音樂動機同節奏 |
| `moths-on-lamp-glass.json` | 燈蛾撲燈罩 | 可循環 |
| `crystal-grinder-whine.json` | 磨晶鋪高頻研磨 | 可循環 |
| `column-metal-groan.json` | 巨柱金屬伸縮 | 可循環，近次聲 |
| `crystal-scree.json` | 碎晶摩擦 | 可疊加 |
| `closing-wind-hooks.json` | 收秤風與掛燈鉤 | 可循環 |

## 檢查

```bash
node docs/shared/audio/synth/cli.mjs check floors/floor-049/music floors/floor-049/sfx
node docs/shared/audio/synth/cli.mjs render --out .omc/preview floors/floor-049/music/02-duskway.json
```

全部旋律、節奏與音效參數皆為原創，未引用或改編 SAO 原作或其他既有作品。
