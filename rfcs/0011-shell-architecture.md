---
rfc_id: "RFC-0011" # 0001–0004、0006、0010 已使用，0005、0007、0008、0009 分別是 #364、#405、#441、#457 的草案，所以用下一個空號；維護者要改號時，檔名、rfc_id 和標題一起改
title: "全塔主程式統一掛載：共用系統由主程式掛載，樓層成為被接入的模組"
author: "@jeffery0103"
status: "Draft" # Draft | Under Review | Accepted | Rejected | Superseded
created: "2026-12-20"
ai_assisted: true
ai_role: "由作者的 Claude 與 Codex 代理盤點公開程式與文件、重算靜態資料、核對桌面與觸控模擬的觀察，並撰寫草稿；經作者校稿"
human_curator: "@jeffery0103"
affects:
  - "systems/integration/README.md"
  - "TECH_STACK_AND_ENGINE_MANUAL.md"
  - "CONTRIBUTING.md"
  - "docs/shared/（試驗期不改原檔）"
  - "scripts/integration_impact.py"
  - "scripts/integration_adoption.py"
  - "docs/demos/（試驗期不動）"
---

# RFC-0011：全塔主程式統一掛載

> 本文由 jeffery0103 的 Claude 與 Codex 代理撰寫，經本人校稿後發出。
>
> **討論期**：依[貢獻指南的 RFC 流程](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/CONTRIBUTING.md#L40-L43)和 [Tier 4](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/CONTRIBUTING.md#L97)，在 `rfcs/` [公開討論至少 72 小時](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/lore/CONFLICT_AND_EDIT_POLICY.md#L25)，徵求社群共識。這次只談架構方向和試驗方式。

想提出一個架構方向，請大家看看合不合理：**主程式統一掛載共用系統，樓層成為被主程式接入的模組。** 試驗階段不動任何現有樓層，也不要求任何一層動手；現有獨立網址和各層玩法都保留。

## 1. 動機與背景（Motivation）

現在是每層自己接入共用系統：各自 import、寫轉接、處理焦點和存檔。靜態入口讓大家能平行製作、單層獨立展示，這點想保留。下面是規模變大後自然出現的成本，不是哪一層的問題。

玩家從一層走到下一層時，會希望只登入一次，鍵位和介面跟著自己走，背包和存檔也能接續。現在有些入口換層時會整頁跳轉，重新建立場景和介面；各入口的選單、按鍵和存檔做法也不盡相同。

以下靜態資料以 [110193c3](https://github.com/waterdolphinkiller/sao-100-floors/commit/110193c34c43084131d3f1659c8e15702e406b79) 為準，桌面畫面另註版本。

| 項目 | 觀察 | 依據 |
|---|---|---|
| 共用系統 | 30 個主入口，抽查 9 類共用程式。每層每類只算一次，有直接引用的是 **69／270**（約四分之一）：登入 22、天空 12、選單 12、音樂 9、模型及角色 9、觸控 HUD 5；探索、任務日誌、數值各 0 | [接入索引 S 表](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/systems/integration/README.md#L19-L39) |
| 另外兩種算法 | 同樣 9 類改從主入口往下追，是 67。官方採用清單按 15 個 S 項算，25 層有 89 組 L2 靜態引用 | [影響分析](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/scripts/integration_impact.py#L84-L110)、[採用清單與證據分級](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/systems/integration/README.md#L197-L211)、[主線驗證紀錄](https://github.com/waterdolphinkiller/sao-100-floors/actions/runs/50509255670) |
| 轉接 | 有幾個入口各自維護結構相近的選單和觸控 HUD 轉接 | 選單[例一](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/demos/floor-047/js/ui/shared-menu.js#L92-L108)、[例二](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/demos/floor-055/js/ui/shared-menu.js#L92-L108)；觸控[例一](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/demos/floor-055/js/ui/shared-hud.js#L73-L96)、[例二](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/demos/floor-056/js/ui/shared-hud.js#L73-L96) |
| 天空 | [共用天空 v0.3（#596）](https://github.com/waterdolphinkiller/sao-100-floors/pull/596)的升級說明有 26 個編號（含相容調整）。12 個樓層目錄仍呼叫 `loadStarData()`；現版仍支援，但只載星表不會補入日月蝕資料 | [升級說明](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/sky/API.md#L285-L326) |
| 存檔與偏好 | 18 層直接寫 localStorage；算進傳入儲存物件的寫法是 19 層，再加行動版入口是 20 層。第 32、84 層另用 IndexedDB（兩種會重疊，不能相加）。鍵名各有寫法 | [`f001.journey.v1`](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/demos/floor-001/town-ui.js#L53-L85)、[`f007_bag_v1`](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/demos/floor-007/index.html#L1597)、[`floor010-save-v1`](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/demos/floor-010/index.html#L285-L286) |
| 小地圖與 Esc | 當時進得去的 29 個桌面主入口裡，11 個有常駐小地圖或路線圖，分布在四個角落。按一次 Esc 有六種結果：中央系統選單 3、右上選單 1、左下選單 1、暫停提示 1、退回前一畫面 3、沒看到新面板 20 | 1920 × 1080；畫面取自 [f514c751](https://github.com/waterdolphinkiller/sao-100-floors/commit/f514c751df418955adc4395d57140350dea5e580)，相關介面檔與 [052e8931](https://github.com/waterdolphinkiller/sao-100-floors/commit/052e89319cfa13d1659eb2f4adb0fd76c2c737b0) 相同 |
| 換頁 | 有些換層和王房入口是整頁跳轉。有的入口略過登入，有的重走登入序列（自動模式的序列是 4.55 秒，互動模式另外等玩家輸入） | [換層例](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/demos/floor-047/js/systems/interaction.js#L102-L103)、[登入序列](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/link-start-login.js#L360-L406) |

另外在一個入口觀察到，正常開頁時世界和 HUD 先出現、登入才跟上（[進場程式](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/demos/floor-028/main.js#L2158-L2170)先排程繪圖，再載入登入模組）。這是在 [5a0fe21b](https://github.com/waterdolphinkiller/sao-100-floors/commit/5a0fe21bf8688a6027f702bf21146dc36da734ed) 看到的畫面，可以重現；當時按住 W 沒看到角色移動，發生頻率還沒量。

上面三個數字的算法不同：69 看樓層目錄裡有沒有直接引用的路徑，67 從主入口往下追，89 是官方採用清單按 S 項、用它自己的標準算的。三者各有用途，不能互相比較。部分功能本來就不適用，也有等價的自製做法，所以這些數字**不是全塔接通率或缺失率**，也不能用來評定哪一層缺功能或已通過試玩。

共用系統越多，同一類轉接和驗證就分散到越多入口。想討論的是：能不能把共通的掛載、更新和回收集中處理，讓樓層把心力放在內容與玩法。

## 2. 具體方案（Proposal）

### 2.1 把接入的方向反過來

「主程式」指玩家進塔後只載入一次、常駐的頁面程式，負責登入、輸入、選單、HUD、背包、存檔、天空等全塔共用部分。

提議改成**主程式統一掛載共用系統，樓層是被主程式接入的模組**，只提供地圖、物件、劇情與玩法。之後新增或更新的共用系統，由主程式選用已驗證相容的版本，層主不必再自己接入，直接呼叫主程式的服務即可。換層時主程式留著，只卸載舊樓層、掛上新樓層。

簡而言之，就是目前的層級的關係反了，應該是「全塔共用」的主程式去分別載入各層元件，而不是每一層自己去串接掛載共用系統。

### 2.2 主程式提供的服務（草案）

主程式管共用操作和資料，樓層定義本層內容、互動條件與表現。例如玩家按互動鍵，主程式送出 `world.interact`，樓層決定面前是轉移門、商店或 NPC。

| 服務 | 主程式負責 | 樓層可以做什麼 |
|---|---|---|
| `session`、`settings`、`i18n` | 登入狀態、偏好、語言、字體、減少動態與閃爍 | 讀所需狀態，提供雙語內容和合法覆寫 |
| `input` | 改鍵、指標鎖、焦點、輸入來源與取消 | 宣告支援的動作，回報當下能否執行 |
| `ui`、`map` | 選單、HUD、隊伍、對話、版面、小地圖外框與大地圖 | 提供欄位、標記、提示、目標、地形與本層分頁；沒有地圖資料時收起 |
| `save`、`inventory` | 驗證、交易、背包、匯入匯出及復原 | 取得限域唯讀快照，以具名請求提出變更 |
| `stats`、`quests`、`exploration` | 數值、體力、負重、日誌、探索進度及一致結算 | 提供規則需要的事件和內容，訂閱結果 |
| `avatar` | 共用骨架、動作識別碼、裝備欄位與角色控制 | 選用外觀與動畫（見 §2.8） |
| `render`、`sky`、`clock` | 裝置能力、畫質、相容的渲染環境、塔鐘及天空 | 提供場景和允許的天空參數，宣告替代顯示 |
| `audio` | 播放時機、音量、背景音樂切換與釋放 | 登錄曲目及觸發本層音效 |
| `travel` | 轉移門、回城、王房、驗權、返回及重試 | 以已登錄的目的地提出轉移 |
| `scope`、`log` | 每次掛載的有效期與資源，記錄錯誤、耗時與降級 | 註冊清理函式、回報階段；不記錄個資與存檔內容 |

樓層只取得這次掛載要用的介面。任務日誌、地圖和操作提示可以由主程式統一呈現，但仍要樓層提供事件、地形與互動條件；沒有資料或不適用的部分可以收起來。

### 2.3 樓層模組介面（草案）

先用一個虛構的測試場景說明。欄位名稱只供討論，動作名稱沿用 [RFC-0004 的動作識別碼](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/rfcs/0004-unified-desktop-input.md#L112-L127)。

```yaml
floor: 80
module_api: 1
entry_id: sample-80
renderer: three-r170
scenes:
  town: { safe_point: gate }
  boss: { safe_point: entrance }
required: [input, ui, save, travel, render]
optional: [sky, audio, map]
actions: [move.forward, move.jump, move.drop, combat.attack, world.interact]
hud_slots: [objective]
```

必要服務不足時，留在可以操作的安全畫面；選用服務缺少時，改用驗過的替代方式。

```js
// 示意。主程式在掛載前建立這次專用的 scope 與取消訊號。
export async function mount(host, services, context) {
  const { signal, scope, scene, safePoint } = context
  signal.throwIfAborted()
  const world = await createWorld({ host, scene, safePoint, signal, scope })
  if (signal.aborted) {
    await world.dispose()
    signal.throwIfAborted()
  }

  scope.defer(() => world.dispose())
  scope.defer(services.input.bind((event) => world.handleAction(event)))
  scope.defer(services.ui.addSlot("objective", world.objective))
  await world.prepareFirstFrame(signal)
  signal.throwIfAborted()

  return {
    resume: () => world.resume(),
    unmount: () => scope.close()
  }
}
```

- 建到一半失敗或被取消時，半成品要當場清掉。每次掛載的清理只做一次，正常離場、出錯、取消都走同一條收尾。
- 只有目前這一層的場景能顯示、接受操作、寫入進度。離場後它的權限就收回，晚到的回呼改不到下一層的資料。
- 模組載入時不留下長存的全域副作用。城鎮和王房如果沒有同層快速切場，也走同一套流程。

更細的規則放在附錄 A.1。

### 2.4 進塔與換層

**只登入一次。** 透過主程式接入的樓層模組，在同一次進塔中，換層、進王房、回城都不會遇到需要重播登入。從中間樓層的展示網址進塔，也只登入一次。

第一幀先顯示不透明的啟動畫面。玩家還沒進場時，世界和遊戲 HUD 不顯示、不接收操作、不發聲也不結算。下面四項都成立，才一起顯示世界與 HUD、交出操作：

1. 登入過場完成或已略過，玩家身分已確定。
2. 存檔可用，或玩家選了隔離試玩。
3. 目的地有效，而且允許進入。
4. 場景首幀已就緒。

載入比較久時，顯示進度和返回入口。存檔損壞、版本太新或儲存區不能用時，保留原資料，提供說明、備份、重試或隔離試玩。重新整理、開新分頁、登出或換玩家時，才重新確定身分。

**起點與轉移。** 一般流程設想新玩家從第 1 層開始、已有進度回到安全點，經轉移門前往已開通的樓層。[存檔格式](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/systems/save-schema.json#L36-L53)已有目前層與開通層，但沒有統一的場景座標，先由樓層提供命名的安全點。遊戲內不另外放任意選層的清單。這是本專案的玩法提議，原作細節待查。

**展示與正式進度分開。** 展示網址（例如 `?floor=80`）直達指定樓層時，使用隔離的暫時進度，不動正式存檔。正式遊玩時，重新整理、返回和前進都要檢查開通條件。網址只接受已登錄的樓層與場景識別碼，不把網址文字當成匯入路徑。

**換層順序。** 核對目的地與開通條件 → 停止舊場景接收新操作、保存來源安全點 → 卸載舊場景並等清理完成 → 建立新場景 → 掛載成功才提交目的地、更新網址並顯示。中途失敗時，不把玩家存到還沒建好的目的地：還在原場景就原地重試，已經卸載就從最後保存成功的安全點重建。快速連按 A → B → C 時，只有最新的一項會生效。細節見附錄 A.2。

### 2.5 輸入與選單

**一個動作只有一個接收者。** 登入、文字欄位、輸入法組字、對話、版面編輯和系統選單持有焦點時，移動、攻擊和消耗物品都不送到場景。換層、進入這些介面、失焦或取消觸碰時，立即清空按住的狀態和還沒送出的動作，放開再按才重新開始。樓層對每次動作回覆[受理、拒絕或不支援](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/rfcs/0004-unified-desktop-input.md#L52)（沿用 RFC-0004）；購買、領獎這類服務，等完成後才顯示結果。

**鍵位調一次，全塔通用。** 改鍵由主程式保存，所有樓層模組用同一套動作識別碼。樓層沒有的玩法，可以隱藏對應操作或提示原因。

**鎖鼠時按一次 Esc 就到系統選單（提議）。** [RFC-0004 草案](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/rfcs/0004-unified-desktop-input.md#L155-L159)的規則是鎖鼠時 Esc 只解除鎖定、清理一次，這條保留作對照。想試的做法是：玩家在前景操作、沒有面板、原本鎖鼠時，如果發生不是主程式主動要求的失鎖，就清理輸入並開一次系統選單。

| 情況 | 建議處理 |
|---|---|
| 按鍵和失鎖通知先後到達 | 同一次只處理一次，晚到的 Esc 不能把剛開的選單又關掉。沒收到按鍵也要能清理 |
| 切換視窗、分頁隱藏、換層、登出，或已經有面板 | 立即清理輸入，背景不彈新選單；主程式主動解鎖時先登記用途。回到遊戲時提示怎麼繼續 |
| 系統選單已開啟 | 輸入留給面板，Esc 逐層返回；關閉時不自動出招 |
| 玩家點「返回遊戲」 | 在這次明確操作中請求鎖鼠；被拒絕時保留一般指標和替代操作，可以重試 |

依[指標鎖規格](https://www.w3.org/TR/pointerlock-2/)，失鎖事件本身不會說明原因，要搭配[頁面可見性](https://html.spec.whatwg.org/multipage/interaction.html#page-visibility)和焦點判斷，並實測各瀏覽器的事件順序。如果容易誤開，可以退回 RFC-0004 的原規則。

**開選單時遊戲不暫停、不減速。** 這點沿用[共用觸控 HUD](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/aincrad-hud/README.md#L25-L28)「戰鬥不暫停、不減速」的原則：系統選單開著時，世界照常運作，但移動和視角都暫時交給選單，角色停在原地，關掉選單才恢復操作。戰鬥中用的快捷輪盤和觸控面板則照共用 HUD 原本的規則，搖桿照常移動。

### 2.6 HUD 版面

- **調一次，全塔通用。** 在同一個網站來源下，按玩家、裝置類型和螢幕方向保存，橫、直各一份，換層沿用。現有[版面設定](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/aincrad-hud/layout-prefs.js#L6-L29)已涵蓋搖桿、攻擊、兩格技能、閃避、跳躍、輪盤、選單、隊伍和小地圖，可以在玩家確認後沿用，舊設定保留。HP 和樓層自訂的項目另外訂有版本的格式，樓層自訂的部分按層分開。
- **觸控預設（供討論）。** 左上小地圖，選單鍵緊貼；HP 放小地圖下方或畫面下方中央；隊友頭像從右上往下排，空間不夠時收合或換列；左下移動、右下動作。沒有地圖時選單仍在固定位置。預設值由試玩結果決定。
- **第一次使用就能調。** 從系統選單直接進入編輯、復原、完成和重設目前方向。開始、對話、登入與選單在最上層時，底下整片的遊戲觸控區不參與點擊。

### 2.7 存檔與背包

背包和存檔由主程式統一讀寫，先遵循[本機保存規範](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/TECH_STACK_AND_ENGINE_MANUAL.md#L513-L517)與[共用格式 v1.0](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/systems/save-schema.json#L1-L9)。第 100 層的同步另議。

- **唯讀快照與具名請求。** 樓層只拿到當下需要的唯讀資料，用「更新本層旗標」「購買」「領獎」這類具名請求提出變更。主程式依玩家、樓層、場景和登錄表核對欄位、條件、價格與數量。不提供整份替換、任意增加物品或跨層清空。
- **同一個交易。** 每次提交都在同一個 [IndexedDB 讀寫交易](https://w3c.github.io/IndexedDB/#transaction-scheduling)裡讀最新資料、檢查條件和是否已結算，再一起寫入。交易完成才顯示成功，並通知其他分頁重讀；失敗或空間不足時，明白告訴玩家還沒保存。
- **不重複入帳。** 兩個分頁同時領同一份獎勵只入帳一次；同一筆購買重送也只扣一次。做法見附錄 A.3。
- **舊資料。** [localStorage](https://html.spec.whatwg.org/multipage/webstorage.html#the-localstorage-attribute) 的多步讀改寫不能當成跨分頁交易。試驗時先採較保守的做法：正式資料還是空的、玩家確認後，才從備份核對並匯入一次，保留原鍵和不認得的資料；正式資料已有進度時，不因為舊鍵的時間比較新就整份蓋掉。
- **銜接 [#386](https://github.com/waterdolphinkiller/sao-100-floors/issues/386)。** 如果採用那邊的參考寫入器，主程式會是它的主要呼叫端，在現有的 `patch` 外再包一層具名請求，讓樓層不直接拿寫入器。[維護者建議過一次性自動匯入和過渡期鏡像](https://github.com/waterdolphinkiller/sao-100-floors/issues/386#issuecomment-7774533199)，[試接回報](https://github.com/waterdolphinkiller/sao-100-floors/issues/386#issuecomment-7844615538)和[單向鏡像的建議](https://github.com/waterdolphinkiller/sao-100-floors/issues/386#issuecomment-7852512289)也談到舊檔回寫的風險。上面「玩家確認後才匯入」只是試驗時的做法，提供比較；要不要自動匯入、鏡像方向和舊鍵何時退場，依該串的討論。
- **保證範圍。** 同一頁的程式技術上仍能直接呼叫瀏覽器的儲存介面。單一讀寫入口靠介面設計、審查、靜態檢查和整合測試維持，對沒經過審查的舊頁不做同樣的保證。

### 2.8 角色模型

主程式只提供**共用骨架、動作識別碼、裝備欄位與角色控制**。外觀和動畫由樓層或「畫風包」決定，寫實、二次元等可以各自成套；樓層可以選用共用模型，也可以保留自己的畫風。換層時玩家的身分、數值和裝備資料不變，只換呈現。

- 起點沿用[共用角色模組](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/avatar/README.md#L25-L44)和已合併的 [#603](https://github.com/waterdolphinkiller/sao-100-floors/pull/603)（角色資源查詢與動作版本對照）。其中一條共用路徑採用 [46 骨規格與武器掛點](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/avatar/acal-compat.js#L17-L58)；各畫風仍要確認自己的骨名、握柄、換裝和動作時機。
- 玩家輸入的動作、玩法判定和動畫片段分開。畫風包把動作對應到確認相容的片段，並保留動畫的來源與版本，例如[同一個代碼 M11](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/avatar/README.md#L42) 在舊版和新版是不同的動作。
- 缺片段或掛點時，優先保留原本能用的呈現，或改用驗證過的備援。不能因為換了動畫就重送攻擊、多扣一次體力或改掉裝備資料。
- 代價是同一件裝備在每種畫風都要有對應的外觀，所以建議以畫風包分組，而不是每層一套。
- 外觀規格可以銜接[人形角色客製化的討論 #334](https://github.com/waterdolphinkiller/sao-100-floors/issues/334) 和 [RFC-0008 草案](https://github.com/waterdolphinkiller/sao-100-floors/pull/441)，不另起一套。

### 2.9 最小驗證與完成標準

先做一個小型試驗，不動任何現有樓層、共用模組或正式存檔：

- 用兩個簡單的測試場景反覆換層、進出（A → B → A 來回三輪、各自重掛三輪），再加一個輕量的場景 C 測快速連按 A → B → C，確認舊場景的資源有清乾淨，記憶體不會越換越多。
- 測幾種容易出錯的狀況：載入很慢、載入失敗（要能退回安全點）、開兩個分頁同時領同一份獎勵（只能領到一次）、同一筆購買重送（只扣一次）。
- 確認原本能開的獨立網址照樣能開。原本就有問題的入口另外記成基準，不算在這次試驗裡。

記下換層等多久、第一個可操作的畫面什麼時候出現、記憶體用多少、失敗幾次，再跟原入口比較（同裝置、同畫質，冷、暖快取分開）。先訂好可以接受的成本，不預先保證更快。完整的驗收清單放在附錄 A.5。

### 2.10 分階段遷移

先看試驗有沒有幫助，再一起決定要不要全面改用。試驗期間保留原入口和回退方式。

| 階段 | 範圍 | 通過條件 |
|---|---|---|
| 0　定義介面 | 兩種玩法的描述檔、服務版本、錯誤及生命週期 | 能表達動作和安全點。缺服務、版本不符和不支援都有明確結果 |
| 1　測試場景 | 登入、輸入、選單、版面、轉移、試驗存檔與錯誤畫面 | §2.9 的進場、操作、掛卸和失敗復原可以重現 |
| 2　跨入口驗證 | 展示直達、獨立網址、舊頁返回、兩分頁、不同渲染器 | 既有入口沒有新增退步，展示進度不影響正式存檔，結算一致，離線可用 |
| 3　完整場景 | 一個完整場景從登入到回城（可先用提案人自己的樓層），按需求擴充天空、音樂、地圖、任務與數值 | 用隔離副本驗證。介面不重複、舊資料可復原、每項服務有支援表和失敗處理 |
| 4　評估 | 比較更新成本、可玩性、載入、記憶體與維護負擔 | 公開結果與限制，依 §2.9 和社群討論決定是否全面改用 |
| 5　全面改用 | 若決定採用，由主程式統一接入各層模組，新舊入口並存一段時間 | 切換前一起訂出相容期、回退方式、舊頁怎麼處理和過渡完成的條件。時程和做法留待討論 |

## 3. 影響範圍（Impact）

### 3.1 與現有提案的關係

| 已有的工作 | 主程式可以怎麼接續 |
|---|---|
| [#364　RFC-0005 草案](https://github.com/waterdolphinkiller/sao-100-floors/pull/364) | 清單把各系統的接入與試玩步驟整理得很完整，也把交付階段和驗收分開。若改由主程式掛載，有些 S 項可以由主程式統一驗，樓層端著重內容與互動；也許可以接續[該串的分層驗收討論](https://github.com/waterdolphinkiller/sao-100-floors/pull/364#issuecomment-7765162783)，在清單標出「主程式負責／樓層負責／仍要整體試玩」 |
| [#424　接入指引](https://github.com/waterdolphinkiller/sao-100-floors/pull/424) | 已合併。保留[適用條件、替代做法和 S／X 索引](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/systems/integration/README.md#L19-L41)，再加上主程式和樓層各自負責的部分 |
| [#601　影響分析](https://github.com/waterdolphinkiller/sao-100-floors/pull/601) | 已合併。從現有主入口追蹤相依關係，提示改版後要重測哪些入口。之後可以加上主程式的發行清單，仍適合用來找需要回歸的場景 |
| [#607　採用清單](https://github.com/waterdolphinkiller/sao-100-floors/pull/607) | 已合併。[L0 到 L4 的分級](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/systems/integration/README.md#L199-L211)可以沿用：登記、模組測試、靜態引用、入口實測和回歸各有各的證據。樓層模組的宣告可以多一欄，實際載入和試玩結果仍然分開記 |
| [#600　桌面鍵鼠模組](https://github.com/waterdolphinkiller/sao-100-floors/pull/600) | 已在主線的 [RFC-0004 草案](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/rfcs/0004-unified-desktop-input.md#L46-L52)，加上這支 PR 提出的鍵鼠模組，可以直接當主程式輸入規格的起點，沿用同一套動作識別碼。§2.5「按一次 Esc 開選單」是另外提的試驗，原規則保留作對照 |
| [#386　共用存檔](https://github.com/waterdolphinkiller/sao-100-floors/issues/386) | 我先前提的討論。主程式會是它的主要呼叫端，在現有的 `patch` 外再包一層具名請求（§2.7），讓樓層不直接拿寫入器。遷移與舊鍵政策依該串的討論 |
| [#305　共用天空](https://github.com/waterdolphinkiller/sao-100-floors/issues/305) | 我先前提的討論。由主程式掛一次：天空資料和塔鐘只載入一次，時刻與天氣覆寫也可由它提供，升級時不必各層各自對照說明。天空實例仍[跟著場景建立](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/sky/API.md#L19-L26)、離場時[釋放](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/sky/API.md#L104)。天幕和共用天空[現行的分工](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/docs/shared/sky/README.md#L421-L425)照舊；[共用天空能不能跟著劇情或樓層改變](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7870241830)，留在 #305 討論 |
| [#603　角色資源查詢](https://github.com/waterdolphinkiller/sao-100-floors/pull/603)、[#334](https://github.com/waterdolphinkiller/sao-100-floors/issues/334)、[#441　RFC-0008 草案](https://github.com/waterdolphinkiller/sao-100-floors/pull/441) | #603 已合併，§2.8 的動作版本和資源查詢以它為起點。人形角色的客製化規格仍在 #334 和 RFC-0008 討論，本提案不替任何畫風決定外觀 |
| [#457　RFC-0009 Online 願景草案](https://github.com/waterdolphinkiller/sao-100-floors/pull/457) | 常駐的主程式將來也許適合放連線工作階段。本提案只談單機，不改連線的範圍、終層安排或時程 |

### 3.2 向後相容與過渡期

試驗不動現有樓層。每層仍保留原本的 `docs/demos/floor-XXX/` 網址，可以從靜態伺服器單獨開啟，不需要後端或路由重寫，符合[手冊的靜態入口要求](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/TECH_STACK_AND_ENGINE_MANUAL.md#L76)。全面改用時，新舊入口會並存一段時間，期間可能有這幾種入口：

| 入口形式 | 玩家體驗 | 保證範圍 |
|---|---|---|
| 原有獨立頁 | 沿用原網址開啟 | 仍有自己的登入、存檔、操作和介面 |
| 可嵌入的舊頁 | 主程式提供進出框架 | 要驗證焦點、返回、音訊、鎖鼠和儲存。還不支援協定時，仍當成獨立頁 |
| 有協定的過渡頁 | 雙方確認哪些部分可以代管 | 只開啟談好的服務，其他仍由舊頁處理 |
| 樓層模組 | 主程式控制介面、輸入、進度與生命週期 | 同次進塔只登入一次，沿用已驗證相容的共用服務 |

如果用 iframe 嵌入舊頁，同源的子頁仍然碰得到同源儲存；握手只能用來協調功能，不能當成安全邊界。來源認不出來、協定不合或逾時的時候，就把它當成獨立頁，不交出正式存檔（訊息檢查見附錄 A.4）。過渡期多長、舊頁最後怎麼處理，留待一起討論。

### 3.3 技術風險與對策

1. **共用版本。** 用一份發行清單固定主程式、樓層、服務和資產的版本，一次進塔使用同一組相容版本。新版本通過代表場景和受影響入口的驗證後才切換；遇到新舊快取混用，就重試完整版本或回退。破壞性變更升主版本並公告相容期，回退時也要保護新格式的進度。
2. **渲染差異。** 桌面預設入口有 three.js r160、r170、r187，另有 Canvas 2D 和直接 WebGL2，第 84 層還有 WebGPU 路徑。相容的場景才共用渲染器、光影和天空；跨版本不傳材質與場景物件，缺能力時用本層備援或保留原入口。
3. **顯存和記憶體。** 按所有權區分常駐資源和本層借用的資源。卸載時撤銷事件、計時器和動畫迴圈，停止音源、工作執行緒和未完成的請求，釋放幾何、材質、貼圖和渲染目標，並依[手冊](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/TECH_STACK_AND_ENGINE_MANUAL.md#L35)釋放物理世界和導航網格。已載入的 JS 模組可能常駐，需要量測。
4. **錯誤隔離。** 匯入、掛載、幀更新、回呼、交易和清理各有失敗處理；單項清理出錯時，仍然回收其他項目。同一頁的主執行緒卡住時，頁內提示也可能出不來，所以保留可以從外部重新開啟的入口，並能避開上次失敗的場景。
5. **審查和維護。** 共用規則可以集中驗一次，各層仍要驗內容、授權、輸入、資料和掛卸。改版時搭配入口實測與相依分析。版本維護和回歸分工由社群討論。

## 4. 替代方案（Alternatives Considered）

下面比較各方案對重複接入、同次進塔體驗、獨立展示和遷移成本的影響。這些做法也可以組合。

| 方案 | 能改善什麼 | 保留的成本與適用時機 |
|---|---|---|
| A　保留獨立頁，加強清單與工具 | 最容易延續平行製作。能共用檢查規則、找出影響範圍，並承認等價實作 | 每頁怎麼初始化、何時卸載仍各自決定。適合繼續採用，尤其在過渡期；現有的清單和工具在本案下仍然有用，兩者不衝突。若目標是跨層常駐同一套介面，還需要協調生命週期 |
| B　主程式用 iframe 嵌入舊頁 | 可以保留相容的舊頁和外層介面，減少一次遷移的工作量 | 要處理焦點、鎖鼠、音訊、存檔和訊息協定。各頁仍可能建立自己的渲染環境，切換成本要實測。適合能確認相容的過渡頁 |
| C　先統一登入狀態、存檔或部分服務 | 改動較小，可以先減少登入重播、統一偏好與資料規則 | 各頁仍要自己接入並初始化，跨場景的交接要另外約定。如果試驗顯示這樣已經解決大部分需求，可以先停在這裡 |
| D　一次整合所有樓層 | 介面與版本可以一次對齊，也可以保留多個靜態入口 | 需要同步遷移、聯合測試與整體回退，影響範圍大。希望先用小場景驗證成本，再決定是否擴大 |
| 本案　常駐主程式逐步接入模組 | 共用系統由主程式統一掛載，換層時保留玩家介面和本次登入 | 多了版本、清理、故障復原與過渡期的維護。如果試驗成本太高，可以回退並保留有用的共用服務 |

## 5. 開放問題（Open Questions）

1. 反轉接入方向值得試嗎？哪些介面由主程式統一，哪些保留給樓層？
2. 鎖鼠時 Esc 沿用 RFC-0004，還是試驗按一次就開選單？（遊戲照共用觸控 HUD 的「戰鬥不暫停、不減速」，不暫停。）
3. 獨立頁和模組並存期間，共用服務改版的相容期與回退條件怎麼訂？全面改用時，過渡期多長、舊頁怎麼處理？
4. 試驗先用哪兩種玩法的場景比較有代表性？觸控預設版面（小地圖、選單、HP、隊伍、動作區）怎麼排？
5. 新玩家從第 1 層開始、經轉移門前往已開通樓層的流程合不合適？（本專案的玩法提議，原作細節待查。）

## 附錄：做原型時的細節備忘

以下是做原型時要守住的細節，不影響上面的方向討論，可以先跳過。

### A.1 掛載與卸載

- `createWorld` 在建好之前自己負責釋放半成品；成功後把清理責任交給呼叫端，同一份資源只交接一次。場景回來時如果已經取消，當場釋放，不啟用。
- `bind` 和 `addSlot` 回傳解除登記的函式。`scope.close()` 依登記的相反順序清理並等非同步清理完成，重複呼叫只清一次；已經關閉後才登記的清理會立刻執行。
- 掛載中途失敗或取消時，主程式就算沒拿到實例，也負責關閉那一次的 scope。
- 準備中的場景還沒有輸入和進度寫入權，服務登記要等主程式啟用後才生效。

### A.2 進場與換層

- 登入期間可以先預載共用素材；確定玩家和允許的目的地後，再預載該層資產，但不啟動世界。
- 進場的那次點擊不會穿透成攻擊。聲音與鎖鼠在瀏覽器允許的操作時機才啟用。
- 換層時先接手輸入、停止舊場景接收新命令，等已送出的結算完成，再保存來源安全點。保存失敗就留在原地並提示重試。
- 撤銷舊實例的服務權限、等卸載清理完成，才建立目的地場景。掛載成功才提交目的地；提交完成才更新網址、顯示場景並交出操作。
- A → B → C 連按時，還沒提交的準備工作只留最新一項，每次等待後都比對請求序號。如果 B 的寫入交易已經開始，先等它完成或中止，再依實際結果處理 C；過期的 B 不能搶回畫面。
- 仍然載不進去時，可以從主程式返回入口。

### A.3 存檔請求的重試

- 一次性獎勵用玩家和獎勵的穩定識別碼去重，所以兩個分頁用不同請求領同一份，也只入帳一次。
- 購買這類可以重複的操作，每次確認產生一個操作編號，重試沿用同一個編號。已經成功的同一筆回傳原結果，不再扣款；編號相同但內容不同就回報衝突。
- 在同一個交易裡檢查修訂號、條件和是否已結算，再一起寫入背包、金額、旗標、結果和新修訂號。
- 格式過新或不合規的存檔保留原檔，提供匯出或隔離試玩；舊版程式也不能覆寫較新的格式。
- 本層重設先列出範圍、請玩家確認，並保留跨層道具和已領紀錄。

### A.4 過渡頁的訊息檢查

- 使用[跨文件訊息](https://html.spec.whatwg.org/multipage/web-messaging.html#crossDocumentMessages)時，發送要指定接收來源；接收要核對發送來源、視窗、版本、工作階段、命令和內容。
- 換頁或離場就撤銷授權。

### A.5 原型驗收清單（草案）

| 要驗什麼 | 怎麼判斷通過 |
|---|---|
| 進場 | 空檔、舊檔、略過、重試、直達中途、回城和進出王房。一次進塔只登入一次；啟用前沒有世界露出、場景動作、音效或結算 |
| 換層失敗 | 分別讓來源保存失敗、建立到一半失敗、場景延遲完成、交易開始後再換目的地。畫面、網址與最後成功保存的安全點相符，舊場景不能再回寫，失敗後仍可返回 |
| 輸入 | 在 ID 欄與組字過程按字母、數字與空白，場景零動作。前景解鎖只開一次選單；失焦、換層與主動解鎖不誤開。鎖鼠被拒絕時仍能操作。系統選單開著時遊戲時間照走，操作不穿透 |
| 觸控 | 沒有偏好時能開始，選單可以直接進入編輯。實際調整並保存後，跨兩層、返回、重開和切換橫直向都保留；中心與邊緣都點得到，動作只執行一次 |
| 資料 | 兩分頁同領一份只入帳一次。重送同一筆購買只扣一次，兩筆合法購買各自入帳。交易中止沒有半筆結果。背包缺欄、未知版本及舊鍵較新都不丟原資料。玩家分得出成功、尚未保存和僅供試玩 |
| 資源 | 依[往復掛載檢查](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/TECH_STACK_AND_ENGINE_MANUAL.md#L614-L615)核對同場景的幾何、貼圖及 WASM，另查監聽、音源、動畫迴圈與工作執行緒。常駐資源與本層資源分開列，確認卸載後不累加 |
| 相容 | 原本可用的獨立網址仍能開啟；既有失敗另列基準，不把修好舊入口當成這次試驗的前提。另測子目錄部署、直接重整和本地備妥依賴後的[離線遊玩](https://github.com/waterdolphinkiller/sao-100-floors/blob/110193c34c43084131d3f1659c8e15702e406b79/TECH_STACK_AND_ENGINE_MANUAL.md#L616-L617) |
| 成本 | 同裝置、同場景內容、同畫質比較獨立入口與原型，冷、暖快取分開。先訂容許成本，記下換層等待、首個可操作幀、記憶體峰值與失敗次數，再判斷是否改善 |
