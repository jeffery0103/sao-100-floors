---
floor: 49
audio_pack_id: "audio-floor-049"
composer_or_curator: "@dimon-kee"
license: "CC-BY-SA-4.0"
ai_assisted: true
ai_role: "人類層主定聲音概念（燈號動機、四色配器對應、Boss 奏的是這個動機的祖本、熄燈段落的留白）；AI 協助編寫編曲規格與可復現的生成 Prompt，經人工審校"
human_curator: "@dimon-kee"
---

# 🎵 第 49 層音樂與聲景規格（Floor 49 Audio Spec）

> 本檔案定義原創配樂的風格藍圖與可復現的生成 Prompt；實作見文末〈已提交的音訊〉。本層**不含任何音檔（二進位）**——配樂與音效是 WebAudio 可直接解譯的 JSON 合成樂譜，嚴禁官方商業原聲帶（OST）或任何無授權音訊。樂譜檔名依 `music/01-dome-market.json` 等編號對應下列四段。
>
> 整層聲音設計的底層是**辨識**：這條谷裡看不見人臉，所以一切身分資訊都走視覺之外的通道——燈的顏色、刻緣的觸感、鏈條的聲音。配樂要做的，是讓玩家在聽覺上也學會「讀燈」。

## 燈號動機（全層統一）

四個音，**短—短—長—短**，像提燈罩開合打出的節拍。這是暗夜交易道上真實存在的通訊方式（商隊用它打 Switch 與報平安），因此它同時是本層的音樂動機與世界觀內的實際訊號。四段配樂共用它，處理方式不同：

- **穹頂市集**：被人聲與秤砣聲蓋住，只在樂句縫隙裡露出來
- **暗夜交易道**：清清楚楚，一次一次，是全層最乾淨的一段旋律
- **關隘迷宮**：被配重與吊井的機械節奏吃掉，節拍錯位
- **曦喚者**：被**原樣奏出**——節拍一模一樣，音色卻是玻璃與金屬。因為那本來就是它的信號，路上那套是抄它的

### 四色配器對應（Colour-to-Timbre Map）

燈籍濾片的四種顏色各有固定音色。玩家在谷底聽見某個音色由遠而近，就知道來的是運什麼貨的商隊——這是本層的聽覺情報系統，四段配樂與環境聲景共用：

| 濾片顏色 | 貨種 | 對應音色 |
| :--- | :--- | :--- |
| 琥珀 | 淬火鋼材 | 低音撥弦（鋼絲質感，悶而沉） |
| 靛 | 秘銀與晶核 | 玻璃琴／晶杯摩擦音（高、冷、持續） |
| 青 | 糧油與料理 | 木笛短音（圓潤、帶氣息聲） |
| 緋 | 情報與文書 | 弓背敲弦（col legno，乾澀的點） |
| **白** | **無擔保** | **無音色——只有腳步聲** |

最後一行是本層音樂設計的核心。白燈窪的人在配樂裡沒有樂器；玩家聽見一隊人走過卻聽不見任何音色時，就知道那是誰。

## 1. 主城主題《開秤三十五分》（The Dome Market）

- **情緒關鍵詞**：以長昏為主調的黃昏、三十五分鐘內把一天過完、玻璃天頂下的彩色光斑
- **BPM / 拍號 / 調性**：112 BPM · 4/4 拍 · A 大調
- **核心配器**：魯特琴與齊特琴交錯撥弦打底、中提琴拉主旋律、手搖風琴（hurdy-gurdy）持續低音；背景層是三百個攤位的人聲、秤砣落盤聲、木箱釘封聲，以及磨晶鋪那道從不停止的高頻研磨聲
- **動態變奏（與 180 分鐘循環連動）**：
  - **長昏（前）**：中等編制，節奏鬆，市集尚未開秤，人聲是準備的聲音——拆箱、掃地、擺秤
  - **正照（開秤鐘—收秤鐘）**：**全層唯一一段滿編制的音樂**。四色配器同時進場，手搖風琴加入，節奏收緊，人聲密度拉到最滿。35 分鐘內音樂不給任何喘息，因為市集也不給
  - **長昏（後）**：收秤鐘後的 90 秒內，配器逐件撤離（順序：緋 → 青 → 靛 → 琥珀），最後只剩魯特琴與風聲；此時「收秤風」的音效進場，窗外掛燈鉤輕晃
  - **全夜**：只有磨晶鋪的研磨聲與茶屋裡的低語；燈號動機由裴妮擦杯子的節奏偶然拼出
- **結構與循環點（Loop）**：每時段一個 1:30 無縫循環，四段共用同一和聲進行；開秤鐘與收秤鐘各一聲，作為硬性銜接點
- **AI / 編曲參考 Prompt**：`Original medieval fantasy market theme inside a steel-ribbed glass dome in long golden dusk, interlocking lute and zither, viola melody on a short-short-long-short lantern-signal motif, hurdy-gurdy drone, dense market crowd, scale weights and crate nailing, a single bell opening and closing trade, warm and busy but with an undertow of time running out, seamless loop, 112 BPM, 4/4, A major`

## 2. 商路氛圍《一盞一盞》（The Duskway）

- **情緒關鍵詞**：看不見臉的信任、一步七十三公分、頭頂三百公尺的鋼
- **BPM / 拍號 / 調性**：62 BPM · 4/4 拍 · D 小調（多利安色彩）
- **核心配器**：極稀疏——低音魯特琴單音、玻璃琴長音、木笛短句，三者按**玩家附近商隊的濾片顏色**動態進出（見四色配器對應）；底噪是巨柱在溫差下極緩慢的金屬伸縮聲，低到近乎次聲
- **動態變奏（與 180 分鐘循環連動）**：
  - **長昏（前／後）**：燈號動機以提燈擱上計程石柱的輕碰聲演奏——一路向西傳遞，像一串報平安的訊號。音樂幾乎不介入，讓位給這串聲音
  - **正照**：谷底第一次被直射光打到。音樂反而**變得更空**：所有音色退場，只剩一聲持續的弦樂泛音與驗貨的點數聲。設計意圖是反直覺的——光亮的時候音樂變啞，因為顏色失效了
  - **全夜**：燈蛾撲上燈罩的細密碰撞聲成為節奏層。**吹燈鼬撞倒提燈後的那半秒全靜音**（音樂與環境聲同時切斷），然後才是桁架蛛垂降的絲聲。這半秒的空白是本層最重要的音效設計
  - **玩家熄燈時**：所有旋律配器消失，只剩腳步與呼吸，以及遠處別人的燈號——玩家此刻聽見的，就是白燈窪的人每天聽見的版本
- **結構與循環點（Loop）**：3:00 無縫循環，動態層以交叉淡化進出；不設打擊樂
- **AI / 編曲參考 Prompt**：`Extremely sparse ambience for a dark trade road at the bottom of a steel-shadowed canyon, single low lute notes, glass harmonica long tones, breathy recorder fragments entering and leaving, near-subsonic metal expansion groans from giant riveted columns, lantern glass taps passing a signal down the road, moths against glass, one half-second of total silence when a lamp goes out, no percussion, seamless loop, 62 BPM, 4/4, D dorian`

## 3. 迷宮氛圍《配重》（The Gate Labyrinth）

- **情緒關鍵詞**：七層廢棄貨棧、人越多越上得去、地板會動
- **BPM / 拍號 / 調性**：96 BPM · 7/8 拍 · G 小調
- **核心配器**：預置弦樂（prepared strings，弦上夾物製造鈍響）、撥奏低音、吊井鏈條與滑輪的實錄節奏、貨板互撞的木質打擊；燈號動機在此被機械節奏吃掉，節拍錯位到玩家幾乎認不出來
- **動態變奏**：
  - **升降台配重階段**：節奏隨配重籃的裝載量改變——籃裡越重，低音越沉、拍速越慢。這是把機關狀態直接寫進音樂
  - **貨板翻動**：7/8 的重音位置每隔四小節移動一次，製造腳下不穩的聽感
  - **接近 Boss 房（基座方向）**：高頻泛音層緩慢爬升，模擬玻璃與拋光晶核的共振——這是曦喚者的預告，玩家在見到它之前先聽見它
- **結構與循環點（Loop）**：2:20 無縫循環，配重層為獨立可變軌
- **AI / 編曲參考 Prompt**：`Industrial medieval labyrinth ambience inside seven floors of abandoned cargo warehouses, prepared strings with muted buzzing, pizzicato bass, recorded hoist chains and pulleys as rhythm, wooden cargo boards knocking, shifting 7/8 accents, slowly rising glassy harmonics near the end, tense but mechanical not monstrous, seamless loop, 96 BPM, 7/8, G minor`

## 4. Boss 戰《仿燈》（The Dawncaller）

> 曲名是谷裡的人取的，而他們取錯了。崖上那台機器沒有在仿任何人——是這條谷仿了它三十年。

- **情緒關鍵詞**：你的語言本來就是它的、信鏈條不信光、最後一段是黑的
- **BPM / 拍號 / 調性**：138 BPM · 4/4 拍 · D 小調（與商路同調，刻意的——Boss 唱的是這條路自己的歌）
- **核心配器**：全弦樂群＋銅管低音＋大鼓；關鍵聲部是**鏈條棘輪的實錄節奏**，它在整場是唯一誠實的聲音
- **階段對應（與 [`boss.md`](./boss.md) 嚴格同步）**：
  - **Phase 1 鏡列展開**：燈號動機由弦樂正常演奏；鏈條棘輪聲清晰可辨，每次配重墜擊前鏈條停止 0.9 秒——音樂在此處留白，這個留白就是 Switch 窗口的提示
  - **Phase 2 仿燈**：**本層全部音樂設計的核心**。燈號動機開始出現**第二個版本**：節拍一模一樣，但音色是玻璃與金屬（經延遲與反相處理），來自崖上固定的高度與方位，並且**不伴隨鏈條聲**。它不是假貨，它是祖本——玩家在這一刻才聽懂，自己在這層學會的那套語言是從哪裡來的。兩個版本在立體聲場的上下而非左右（崖上／身邊），玩家必須靠「有沒有鏈條聲」分辨哪一個是人發的。混音上刻意不替玩家標記
  - **Phase 3 全照**：弦樂群被推到極高音域並持續，銅管低音抽離，整體頻譜「漂白」——聽感上與眩光同構。鏈條聲被壓在高頻噪音底下，仍然可聞，但要用力聽
  - **Phase 4 過熱與熄**：約 9 秒全奏／約 9 秒**近乎全靜音**，反覆。靜音段落只剩鏈條走動、鋼板餘熱的細微爆裂聲與玩家自己的腳步。**不要在靜音段落放任何音樂**——這一段考的是玩家前三個階段有沒有真的學會聽鏈條
- **結構與循環點（Loop）**：四個階段各自獨立循環（1:40 / 2:00 / 1:20 / 0:18×2 交替），以 HP 門檻硬切，切點對齊鏈條聲的落點
- **AI / 編曲參考 Prompt**：`Original boss battle music for a mirror-rigged lighting machine on a cliff, full strings and low brass with a recorded ratchet-chain rhythm as the only honest voice, a four-note lantern-signal motif stated plainly then answered by a delayed phase-inverted glassy double, strings bleaching into extreme high register, final section alternating nine seconds of full ensemble with nine seconds of near silence broken only by chains and cooling steel, no choir, no electronic synths, 138 BPM, 4/4, D minor`

## 5. 環境聲景清單（Ambient SFX Checklist）

供未來引擎與音效貢獻者對照，全部與 [`environment.yaml`](./environment.yaml) 的 `soundscape_layers` 一致：

- 開秤鐘／收秤鐘（各一聲，標記正照起訖，全層可聞）
- 燈籍驛滑輪吊籠的鏈條聲（谷裡聽見＝有人換片，或有人要被退片）
- 提燈擱上計程石柱凹槽的輕碰聲（報平安訊號，沿路向西傳遞）
- 燈蛾撲上燈罩的細密碰撞
- **吹燈鼬撞倒提燈後的半秒死寂**（谷底最危險的聲音）
- 磨晶鋪的高頻研磨聲（脊上唯一不按鐘點休息的聲音）
- 巨柱的金屬伸縮底噪（近次聲，全夜最明顯）
- 碎鏡坡的碎晶摩擦聲（高頻，傳 300 m，無法潛行）
- 收秤風吹動掛燈鉤的輕晃（正照結束後的前半小時內）

## 已提交的音訊（Delivered Audio）

全部為原創合成 JSON（格式見 [`docs/shared/audio/synth/README.md`](../../docs/shared/audio/synth/README.md)），由 [`docs/demos/floor-049/synthplayer.js`](../../docs/demos/floor-049/synthplayer.js) 在瀏覽器播放；說明見 [`music/README.md`](./music/README.md)。

**樂譜（[`music/`](./music/)）**：`01-dome-market`（穹頂市集）、`02-duskway`（商路）、`03-gate-labyrinth`（迷宮）、`04-dawncaller-p1`～`p4`（Boss 四階段，各自獨立循環）。

**音效（[`sfx/`](./sfx/)）**：`trade-open-bell`、`trade-close-bell`、`lantern-registry-hoist`、`lantern-glass-tap`、`lantern-glass-signal`、`moths-on-lamp-glass`、`crystal-grinder-whine`、`column-metal-groan`、`crystal-scree`、`closing-wind-hooks`。

**Demo 內建音效**：呼吸（熄燈時）與桁架蛛垂降絲聲寫在 [`docs/demos/floor-049/cues.js`](../../docs/demos/floor-049/cues.js)，同一合成格式，原創。

**Demo 接線**：商路曲依時段切換 `states` 的 stem（長昏與全夜 `tap`＋`column`、正照只剩 `harmonic`、熄燈只剩 `white`）；Boss 戰依階段換 `04-dawncaller-p1`～`p4`；環境聲（巨柱伸縮、燈蛾、收秤風、磨晶）與開秤／收秤鐘依時段進出；吹燈鼬撞倒提燈（事件 `lantern:knocked`）時音樂與環境聲同時全靜音 0.5 秒，之後才是蛛絲聲。聲音預設關閉，玩家按「聲音」才開始。

**未接線**：`01-dome-market`、`03-gate-labyrinth`（Demo 沒有對應場景；迷宮的 `counterweight` 重量變音也因此未實作）、商隊濾片顏色的 proximity stem、`lantern-glass-tap`／`lantern-glass-signal`／`lantern-registry-hoist`／`crystal-scree`（Demo 沒有對應觸發點）。Demo 目前也沒有吹燈鼬這個敵人，`lantern:knocked` 尚無發送者。

### 借用的音效（Borrowed Sounds）

不複製任何音檔：Demo 以相對路徑直接引用第 1 層的共用音效庫（[`docs/demos/floor-001/audio/sfx/global/`](../../docs/demos/floor-001/audio/sfx/global/)，見其 [`manifest.json`](../../docs/demos/floor-001/audio/sfx/global/manifest.json)；製作者 `@waterdolphinkiller`／第 1 層，生成工具 SoundForge 4.5.0）。授權 **CC BY-SA 4.0**（[條款](https://creativecommons.org/licenses/by-sa/4.0/)）：使用須標示來源，衍生作品須以相同授權釋出。

| 用途 | 來源路徑 | 作者／樓層 | 授權 |
| :--- | :--- | :--- | :--- |
| 腳步（石面，輪流播放三個變體） | [`footstep-stone-01.ogg`](../../docs/demos/floor-001/audio/sfx/global/footstep-stone-01.ogg)、[`-02`](../../docs/demos/floor-001/audio/sfx/global/footstep-stone-02.ogg)、[`-03`](../../docs/demos/floor-001/audio/sfx/global/footstep-stone-03.ogg) | `@waterdolphinkiller`／第 1 層 | CC BY-SA 4.0 |
| 揮劍 | [`combat-slash-steel.ogg`](../../docs/demos/floor-001/audio/sfx/global/combat-slash-steel.ogg) | `@waterdolphinkiller`／第 1 層 | CC BY-SA 4.0 |
