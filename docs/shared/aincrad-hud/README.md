---
ai_assisted: true
ai_role: "協助調整觸控預設版面與相容性測試"
human_curator: "@jeffery0103"
human_reviewed: false
---

# 共用觸控 HUD（aincrad-hud）

[試驗頁 Demo](index.html) · 討論：Issue #355 · 動作識別碼：[RFC-0004](../../../rfcs/0004-unified-desktop-input.md) · 事件約定：#355「共用動作事件對照表 v0.1 · Draft」

這個模組提供橫向與直向的觸控版面，依安全區定位、使用 RFC-0004 動作識別碼，並支援玩家調整位置、大小和透明度。

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `hud.js`／`hud.css` | HUD：畫出觸控按鈕、追蹤每根手指、編輯模式。只呼叫 `bridge.send`。 |
| `action-bridge.js` | 橋接器：把手指與按鍵轉成 RFC-0004 動作，同步呼叫樓層的 adapter。 |
| `layout-prefs.js` | 玩家自訂版面的讀寫與檢查（不碰 DOM）。 |
| `index.html`／`demo.js`／`demo.css` | 試驗頁：一個小場景加測試清單，只驗證操作手感，沒有戰鬥。 |
| `tests/` | Node 單元測試：`node --test "docs/shared/aincrad-hud/tests/*.test.mjs"` |

## 分工

```
手指 ─▶ hud.js ───────┐                    ┌─▶ adapter.dispatch({id, phase, time, …}) → 'accepted'|'rejected'|'unsupported'
                      ├─ bridge.send(訊息) ─┤
鍵盤 ─▶ bindKeyboard ─┘  action-bridge.js   └─▶ adapter.reset(reason)
```

- **HUD** 畫出所有觸控按鈕，處理命中區與滑出，只呼叫 `bridge.send`。
- **橋接器**處理八向、短長按、多來源合併與單一來源取消。
- **樓層**只實作 adapter，並透過 HUD 登記內容（互動目標、技能圖示、輪盤、隊伍、小地圖）。3D 場景仍由樓層自己畫。
- 戰鬥不暫停、不減速：輪盤或面板開著時，搖桿照常移動。

## 接入方式

```html
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no, viewport-fit=cover">
<link rel="stylesheet" href="../../shared/aincrad-hud/hud.css">
```

```js
import { createTouchHud } from '../../shared/aincrad-hud/hud.js';
import { createActionBridge, bindKeyboard } from '../../shared/aincrad-hud/action-bridge.js';

const bridge = createActionBridge({
  dispatch(e) {                       // 同步回傳一個字串，不重送、不借鍵
    if (e.id === 'move.forward') { /* start / stop */ return 'accepted'; }
    if (e.id === 'camera.look') { yaw -= e.dx * k; pitch += e.dy * k; return 'accepted'; }
    if (e.id === 'world.interact') return canUse(e.target) ? (use(e.target), 'accepted') : 'rejected';
    return 'unsupported';
  },
  reset(reason) { /* 結算到重設當下，停止移動與疾跑 */ },
}, { scheme:'b', holdMs:180, deadzone:.18 });

const hud = createTouchHud({ bridge, trapBack:true });
const keyboard = bindKeyboard(bridge, {   // 桌面：WASD、F、左 Shift、Space、Esc
  getInteractTarget:() => hud.firstInteract,
  isEnabled:() => !hud.editing && !menuOpen,   // 編輯按鍵配置或模態面板開著時停用遊戲鍵與 Esc（面板自己處理 Esc）
});
// 開啟模態面板時：menuOpen = true; keyboard.release();   // 立刻取消按著的鍵（含左 Shift 的長按計時）

hud.registerInteract({ id:'ladder', label:['攀爬','Climb'], icon:'up' });
hud.setSkills([{ id:'slash', label:['劍技','Skill'] }, { id:'nova', label:['爆發','Burst'] }]);
hud.setWheel([{ dir:'up', id:'combat.parry', label:['彈反','Parry'] }]);
hud.setParty([{ slot:1, id:'p1', label:['劍士','Fencer'], active:true }, { slot:2, id:'p2', label:['槍兵','Lancer'] }]);
hud.setMinimap(myRadarCanvas); hud.showMinimap(prefs.radar);
hud.setAnchor(px, py);                // 每幀：角色在畫面上的位置，互動提示貼在旁邊
```

`createTouchHud` 選項：`bridge`（必填）、`root`、`stickRadius`（56）、`idleMs`（3500）、`debug`、`trapBack`、`minimapSize`（96）、`storage`（預設 `localStorage`；`null` 不存）、`onEditEnd`。

`hud.destroy()`：先取消這個 HUD 持有的所有輸入（以 `reset('destroy')` 通知橋接器，不補送 `stop`），再解除全域監聽、`onDispatch` 訂閱與每幀排程；之後同一根手指放開不會再送任何事件。可重複呼叫。

**鍵盤焦點規則（RFC-0004「同鍵與輸入優先順序」第 2、4、6 點）**：瀏覽器組合鍵（Ctrl／Meta／Alt＋鍵）不攔截、不送動作，已按住的移動保留。`bindKeyboard` 遇到輸入法組字中（`isComposing`、`keyCode` 229）、焦點在文字輸入類控制項（文字型 `input`、`textarea`、`select`、`contenteditable`、`role=textbox／combobox／slider` 等），或 `isEnabled()` 回 `false`（模態面板、HUD 編輯模式）時完全不處理：不 `preventDefault`、不送動作，全域選單鍵 Esc 也不送，並放開所有按著的遊戲鍵。焦點在場景內的非模態按鈕類（`button`、`a[href]`、`summary`、`role=button／menuitem／tab` 等）時不打斷移動，WASD 照常；只有 Space、Enter、Tab 與方向鍵留給控制項。模態面板自己的 Esc 由面板處理：HUD 編輯模式按 Esc＝完成編輯，不送 `ui.back`。停用時不等下一個按鍵：模態面板開啟時呼叫 `bindKeyboard` 回傳值的 `release()`，立刻取消鍵盤持有的來源（含左 Shift 的長按計時），之後放開不送 tap／hold；沒呼叫的面板，有鍵按著時每幀檢查一次 `isEnabled()`，下一幀內取消；停用期間放開的鍵一律送 `cancel`。只取消鍵盤自己的來源，同時按著的觸控鍵保留。

## 動作約定（對照表 v0.1）

| 動作 | 觸控 | 派送 |
| --- | --- | --- |
| `move.forward/left/back/right` | 左半邊浮動搖桿 | 各軸除以半徑並夾在 [−1,1]（右正、下正），長度 ≤ 0.18 歸零，正規化後分量 ≥ sin(π/8) 即啟用該軸，八向。方向改變時依 forward、left、back、right 順序先送所有 `stop` 再送 `start`。多個來源（觸控、WASD）同一方向時，第一個來源送 `start`、最後一個離開才送 `stop`。被拒的 `start` 不送孤立 `stop`。 |
| `camera.look` | 右半邊空白處拖曳 | 按下只記起點；每筆非零位移送 `fire`，附 `dx`、`dy`（CSS px，右正下正，不乘裝置像素比或幀時間）；放開不送。 |
| `world.interact` | 角色旁的提示 | 只認第一個來源。觸控在同一顆按鈕內放開才送一次 `fire`（附 `target`）；滑出即作廢，滑回不復活；放開時再用放開座標和按鈕當下的範圍核對一次，在外面放開（包括手指沒動、提示跟著角色移走）同樣作廢。鍵盤 F 按下立即送 `fire`。按著的目標消失時 HUD 先撤銷這根手指。 |
| `move.sprint` | 閃避鍵 | 首按到最後放開共用計時。**B**（預設）：按下送 `tap`，達 180 ms 送 `hold`，最後放開時若 `hold` 已受理送 `stop`。**A**：達 180 ms 送 `hold`、放開送 `stop`；未達門檻放開才送 `tap`。滑出按鈕即取消該來源。觸控來源的 `hold` 可能延後送出，等待餘裕最多 150 ms（見下方「與對照表的差異」）。 |

- 沒有 `cancel` 階段。旋轉、切到背景、失焦時送 `{type:'reset', reason}`（`orientation`／`hidden`／`blur`），橋接器清空所有來源後呼叫 `adapter.reset(reason)`，不再派送 `stop`。
- 單一手指的系統取消（`pointercancel`）只釋放這根手指持有的操作。
- 手指「滑出」以按鈕外框再加 12 px 判定；閃避鍵在外面放開等同滑出。
- **iOS 連點**：iOS 的瀏覽器會忽略 viewport 的 `user-scalable=no`，`touch-action:none` 也可能擋不住雙擊放大（[WebKit 218015](https://bugs.webkit.org/show_bug.cgi?id=218015)）。HUD 在 iOS 上會取消連點後續幾下（距離上一次放開不到 700 ms）的觸控預設行為，動作照常送出；這幾下不會產生 `click`，單獨點一下仍會。編輯面板不受影響，其他平台不掛這組監聽。樓層自己的面板要可捲動又不雙擊放大，請用 `touch-action:manipulation`，`pan-y` 在 iOS 仍允許雙擊放大。
- `move.sprint` 的 `hold` 附 `thresholdMs`（判定門檻）、`graceMs`（這次多等的時間）、`heldMs`（送出當下距按下的時間），判定門檻和實際派送延遲分開記錄。`grace` 只用在觸控來源：只有鍵盤 Shift 按著時不延後。
- **與對照表的差異（已核准，#355 維護者 2026-12-20 定案）**：判定門檻仍是對照表的 180 ms，短長按只依事件時間戳判定；差別只在「主動送 `hold` 的時機」可能比 180 ms 晚。入門機主執行緒忙時，放開事件可能晚 30–100 ms 才送到，若照常數在 180 ms 就送 `hold`，已經放開的短按會被誤判成長按。因此 HUD 記錄最近 16 筆離散指標事件（按下、放開）從發生到處理的延遲，取最大值當等待餘裕 `grace`，上限 150 ms，隨 `tick` 送給橋接器；橋接器等到 `180 + grace` ms 仍沒收到放開才送 `hold`（最晚 330 ms）。放開時若依時間戳已達 180 ms，會先補送 `hold` 再處理放開。實際多等的時間記在 `hold` 的 `graceMs`。只有觸控來源套用 `grace`，鍵盤 Shift 照常在 180 ms 送出；裝置不延遲時 `grace` 趨近 0，行為和對照表相同。

### 表外的動作（依 RFC-0004，還沒進 v0.1 對照表）

- **跳躍** `move.jump`：按下送 `start`，最後一個來源放開才送 `stop`（只在 `start` 被受理時）；觸控鍵與 Space 共用來源。按住期間滑出不中斷，讓支援飛行的樓層可以「按住上升」。
- **攻擊** `combat.attack`：按下送 `fire`。
- **技能鍵 2 顆，對齊 RFC-0004 的 E／Q**：劍技 `combat.skill`、爆發 `combat.burst`，按下各送 `fire`。樓層用 `setSkills([劍技, 爆發])` 登記圖示與名稱；沒登記的鍵半透明。三格以上的快捷欄不佔觸控鍵，由輪盤或樓層自己處理。
- **輪盤** `ui.wheel`：按住輪盤鍵就在畫面中央展開；超過 22 px 死區後只看相對按下點的角度（四個 90° 扇區）。按下送 `start`；放開時用放開座標再算一次方向（上滑後直接回中心放開＝取消），送 `stop`（附 `dir`、`select`，沒選到時為 `null`＝取消），選到時再對該動作送 `fire`（附 `via:'wheel'`）。`start` 被回 `rejected` 或 `unsupported` 時不展開、不提交任何選項。
- **隊友** `party.select`：只有樓層用 `setParty([{slot, id, label, active}])` 登記了隊伍才出現。最多 4＋特殊第 5 位，點頭像送 `fire`（附 `slot`、`member`）。
- **選單與返回** `ui.back`：左上角選單鍵與 Esc 送 `fire`。`trapBack:true` 時，Android 系統返回手勢也改送 `ui.back`（附 `via:'system-back'`）：使用者觸控時 `history.pushState` 多放一層，樓層回 `accepted` 就留在頁面，回其他值才照瀏覽器原本行為離開。限制：Chrome 會略過沒有使用者操作就加入的歷史紀錄，所以連按兩次返回、中間沒碰螢幕時，第二次會直接離開；iOS 邊緣滑動不保證觸發。

## 版面

- **橫向與直向**顯示小地圖時，地圖預設在左上，選單鍵在旁，HP 條在下方。樓層未提供小地圖或關閉小地圖時，HP 和讀數沿用左上選單右側的預設位置。已自訂的選單和小地圖優先保留位置，HP 和讀數會避開它們。
- **隊友頭像**預設在右側直排一欄。高度受限時先收窄間距，保留 48 CSS px 頭像。若仍與未自訂的跳躍鍵相交且左側有空位，跳躍鍵稍向左讓位。已自訂的位置優先，右欄放不下時向內讓位。可用高度不足以容納頭像時，才隨高度縮小頭像。
- **搖桿與動作鍵**沿用左下搖桿、右下動作區。直向仍依畫面寬度調整動作鍵的間距與搖桿待機位置。互動提示在橫向從角色右側、直向從角色下方開始尋找空位，避開隊友與動作鍵。
- 請使用 `viewport-fit=cover`，讓 HUD 取得 `env(safe-area-inset-*)` 的安全區數值。
- 按鍵外層只用 `transform: translate3d` 定位（合成層、不重排）；按下時只有內層 `.th-face` 變色與微縮，位置不動。
- **小地圖槽**供樓層使用 `setMinimap(el)` 放入地圖，並透過 `showMinimap(true／false)` 跟隨樓層或共用選單的雷達設定。觸控可穿過小地圖繼續轉鏡頭。

## 玩家自訂（位置、大小、透明度）

- `hud.editLayout(true)` 進入編輯模式：遊戲輸入暫停（先送 `reset`，放開所有按著的鍵），拖曳任何按鍵即可移動；點一下選取後可調大小（60–160%）、透明度（20–100%）或「重設這一項」；「全部恢復預設」重設目前方向；「完成」離開。拖出畫面時會夾回 safe-area 內。
- 可調項目：搖桿、攻擊、劍技、爆發、閃避、跳躍、輪盤、選單、隊友頭像（整組）、小地圖槽。
- **直向、橫向各存一份**，因為兩種方向的預設位置完全不同。
- 版面存在瀏覽器 `localStorage` 的 **`aincrad-hud.layout.v1`**，跨樓層共用，與樓層進度分開。原有的 `{v:1, portrait:{項目:{dx,dy,scale,opacity}}, landscape:{…}}` 仍可讀取。已自訂的選單、小地圖和隊友保留原有錨點，重設該項後才使用新預設。
- 新拖曳的選單、小地圖及隊友可帶 `anchor:'safe-area'`，其 `dx`／`dy` 以各方向的安全區為基準。首次只調整大小或透明度時，選單、小地圖、隊友及跳躍以 `anchor:'auto'` 保留自動定位。資料壞掉或版本不符時回到預設。全部恢復預設時移除版面鍵。
- 其他 API：`hud.resetLayout('portrait'|'landscape')`（不給參數＝兩個方向都重設）、`hud.editing`、`hud.layoutPrefs`。
- **入口**：試驗頁放在「測試清單」裡（`?edit=1` 可直接進入）。如果站長覺得合適，或許可以在 `aincrad-ui` 的設定頁加一個「調整觸控按鍵」項目，按下時呼叫 `hud.editLayout(true)`；本模組不會去改 `aincrad-ui`，這只是建議。

## 測試

- 執行 `node --test "docs/shared/aincrad-hud/tests/*.test.mjs"`（Node 22 以上）。測試涵蓋橋接器、鍵盤與觸控輸入、版面偏好、新舊版面及地圖收合。HUD 的瀏覽器測試使用本機的 Chrome 無頭模式，可用 `CHROME_PATH` 指定安裝位置。
- 試驗頁：`?debug=1` 顯示指標、派送紀錄、safe-area、重設次數；`?party=0` 單人樓層；`?radar=0` 關閉小地圖；`?dodge=a` 切換閃避方案；`?edit=1` 直接進入編輯模式。

## 尚未包含

攻擊、技能、輪盤的實際戰鬥、長按頭像切換並放爆發（`party.burst`）、雙指縮放鏡頭、落下鍵（`move.drop`）、改鍵、滑鼠右鍵疾跑與鎖鼠轉鏡。

## 授權

程式碼依本專案 [`LICENSE-CODE`](../../../LICENSE-CODE)，文件與說明文字依 [`LICENSE-CONTENT`](../../../LICENSE-CONTENT)（CC BY-SA 4.0）。

---

**English summary.** The shared touch HUD sends RFC-0004 actions through `createActionBridge(adapter)`. A visible minimap sits at the upper left with the menu beside it and HP below. Without a visible minimap, HP and the readout sit to the right of the default menu. Party avatars form one column at the right and shift inward to leave room for the action buttons. `hud.editLayout(true)` lets players drag, resize and fade touch controls. Preferences use `aincrad-hud.layout.v1` by orientation. Existing custom positions take priority and resetting a control restores its current default. The layout uses safe-area insets and applies when the floor mounts the touch HUD. Approved difference from the v0.1 mapping table (#355, 2026-12-20): the long-press threshold stays 180 ms by event timestamps, but for touch sources the bridge may send `hold` later, waiting an extra grace equal to the largest of the last 16 discrete pointer-event delays, capped at 150 ms (reported as `graceMs`); the keyboard is not delayed.
