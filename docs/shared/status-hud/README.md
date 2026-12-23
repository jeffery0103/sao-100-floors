# 共用狀態顯示層（status-hud）

畫面上「看的部分」：血條、等級與經驗、狀態效果圖示、快捷欄與金錢、怪物血條與名牌、連擊數、傷害數字、劍技名稱、地名、目前目標、訊息、按鍵說明，以及選單裡的背包頁和任務記錄頁。來源：第 24 層。

第 24 層樣式的觸控操作與介面外框在 `frame.js`（見下方）。

## 和 aincrad-hud 的分工

觸控操作二選一，不會同時作用：

| | 預設 | `?hud=shared` |
| --- | --- | --- |
| 搖桿、技能鍵、互動鍵、名框切換主角、小地圖 | `frame.js` | [aincrad-hud](../aincrad-hud/README.md)；`frame.js` 的這些鍵隱藏，也不送事件 |
| 血條 | status-hud | aincrad-hud；status-hud 的血條隱藏 |
| 等級、狀態效果、怪物名牌、連擊、傷害數字、地名、目標、快捷欄、選單 | status-hud | status-hud |

- 切換依據是 `<html data-hud="shared">`。網址參數由樓層判斷，aincrad-hud 載入成功後再由樓層寫上這個屬性，載入失敗時就仍是預設的觸控鍵。
- 本模組不修改 aincrad-hud，也不選取或設定 `.th-*` 元素。樓層要隱藏 aincrad-hud 的某個鍵，寫在樓層自己的 CSS。
- 圖層：`.sh-root` 是 z-index 30。`?hud=shared` 時升到 41，在 aincrad-hud 的 40 之上，否則快捷欄會被觸控區蓋住；除了快捷欄都不接觸控。

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `status-hud.js` | `createStatusHud(config)`：建立或接手各部分，`render(state)`、`tick(dt)`。 |
| `pages.js` | `createMenuPages({send,icon,labels})`：回傳 `bag(view)`、`log(view)` 兩個頁面節點。 |
| `status-hud.css` | 模組自己建立的 `.sh-*` 元素的外觀。顏色用 `--sh-*` 變數。 |
| `frame.js` | `createHudFrame(config)`：第 24 層樣式的介面外框與觸控操作。`buildHudFrame(config)` 只建節點。 |
| `frame.css` | 外框的外觀（第 24 層原樣）。 |
| `menu-frame.js` | `createMenuFrame(dialog,config)`：SAO 選單視窗外框（左側圖示列、關閉鈕、借放樓層面板）。 |
| `example.html` | 不載入任何樓層的示範頁。`?hud=shared` 改用 aincrad-hud，`?bare=1` 只用狀態顯示。 |
| `tests/` | `node --test "docs/shared/status-hud/tests/*.test.mjs"` |

## 用法

```html
<link rel="stylesheet" href="../../shared/status-hud/status-hud.css">
```

```js
import { createStatusHud } from '../../shared/status-hud/status-hud.js';

const status = createStatusHud({
  name: '85F',                                  // 寫在 .sh-root 的 data-floor
  labels: { currency: 'Col', combo: '連擊' },   // 覆寫 DEFAULT_LABELS
  colors: { accent: '#ffda92', hp: '#7fdc8f' }, // 覆寫 DEFAULT_COLORS，成為 --sh-accent 等變數
  icon: id => null,                             // 物品圖示，回傳節點或 null
  send: event => bridge.dispatch(event),        // 快捷欄按下時收到 {id:'item.use',item}
});
// 每幀
status.tick(dt);
status.render({
  place, objective, warning, message, hints: ['WASD 行走'], ready, status: '',
  hp: { now, max }, growth: { level, exp, need }, wallet,
  effects: [{ id, name, glyph, left, share, text, color }],
  quick: [{ id, name, count, left, slot }],
  combat: { count, left, title: { name, x, y, age }, numbers: [{ id, value, heavy, x, y, age }],
            foes: [{ id, name, level, share, weak, named, x, y }] },
});
```

所有欄位都可以省略；省略的部分會隱藏。座標 `x`、`y` 是 0 到 1 的畫面比例。

離開時呼叫 `status.dispose()`：移除按鍵監聽和模組建立的節點。樓層交進來的節點會留著，只清掉畫在裡面的圖示、名牌與數字。

### 沿用樓層自己的版面

已經有自己 HTML 與 CSS 的樓層，可以把節點交給模組，模組就不建立那一部分，外觀維持原樣：

```js
createStatusHud({ nodes: { hp: document.querySelector('#hp'), place: document.querySelector('h1'), /* … */ } });
```

節點內部結構需要和模組建立的一致：`hp` 為 `span,i,b`，`level` 為 `b,i,small`，`combo` 為 `b,文字,i`，`quick` 第一個子元素為 `b`。第 24 層就是這樣接入的。

### 選單頁

```js
import { createMenuPages } from '../../shared/status-hud/pages.js';
const pages = createMenuPages({ send, icon });
panel.replaceChildren(pages.bag(view.bag));   // 或 pages.log(view.log)
```

頁面只有節點（`.mbag`、`.mlog` 等），排版由樓層的 CSS 決定。

## 介面外框與觸控操作（frame.js）

第 24 層的整套介面：右上圓形圖示鈕列、左上角色名框與地名框、左下任務框、右下操作說明列、圓形攻擊／技能／閃避／格擋鍵、搖桿、隊伍切換、互動鍵、小地圖鈕，以及防誤觸放大。樓層資料全部由設定物件傳入，節點 id 沿用第 24 層（`#hero`、`#stick`、`#combat`…），外觀在 `frame.css`。

```html
<link rel="stylesheet" href="../../shared/status-hud/frame.css">
```

```js
import { createHudFrame } from '../../shared/status-hud/frame.js';
import { createStatusHud } from '../../shared/status-hud/status-hud.js';

const ui = createHudFrame({
  name: '85F', hero: '桐人', place: '尼德拉特', title: '85F　／　清流石窟', loading: '載入中…',
  keys: { main: 'K', burst: 'L', guard: 'Q' },          // 技能鍵上的按鍵字
  interactKey: 'E',                                      // 互動鍵前的字
  buttons: [                                             // 右上圖示鈕，依序排列
    { id: 'sound', label: '音效', icon: 'M3 9h4…', toggle: ['音效開', '音效關'], event: { id: 'sound.toggle' } },
    { id: 'openMap', label: '地圖', icon: 'M3 6l6…', event: { id: 'ui.map' }, solo: true },
    { id: 'atlas', label: '百層塔圖', icon: '…', href: '../../#atlas' },
    { id: 'switch', label: '切換主角', icon: '<circle …/>', party: true, solo: true },
  ],
  slots: ['board'], asideButtons: [{ id: 'reset', text: '…' }], // 任務框裡樓層自己的欄位
  send: event => bridge.dispatch(event),                // 搖桿 move.*、按鍵 combat.*、圖示鈕的 event、party.select
  colors: { accent: '#ffda92', hp: '#7fdc8f' },          // 成為 --hf-accent 等變數，省略時是第 24 層的顏色
  guardZoom: true,                                       // 防止雙擊與雙指放大介面
});
const status = createStatusHud({ nodes: ui.nodes.status }); // 狀態顯示畫在外框裡
// 每幀
ui.render({ party, prompt: { label, item }, combat: { ready, skills: [{ slot: 'main', name, left, seconds, full, locked }] }, minimap });
```

`icon` 是 24×24 的 SVG 路徑，或以 `<` 開頭的 SVG 圖形（只取 `path`、`circle`、`rect` 等圖形和座標，其餘內容會略過）。`solo: true` 的鈕在 `?hud=shared`（aincrad-hud）時隱藏，`party: true` 的鈕切換到下一位主角。沒列在 `skills` 的技能鍵隱藏；`?hud=shared` 時搖桿、技能鍵、互動鍵、血條、角色名框與小地圖交給 aincrad-hud，外框其餘部分讓開它預設的左上資訊區和右側按鍵。頁面要在載入前顯示文字時，可先呼叫 `buildHudFrame(config)`，之後的 `createHudFrame` 會沿用同一組節點。

`colors` 可用的名稱：`box`、`panel`、`key`、`line`、`text`、`bright`、`ink`、`accent`、`title`、`hero`、`off`、`hp`、`hpLow`、`exp`、`foe`、`foeWeak`，以及狀態效果 `poison`、`bleed`、`slow`、`stun`。文字全部以純文字寫入，設定裡的 HTML 不會被解析。

離開時呼叫 `ui.dispose()`：放開按住的鍵，移除監聽、建立的節點與顏色變數，並還原 `guardZoom` 改過的 viewport。先呼叫 `status.dispose()`，再呼叫 `ui.dispose()`。

選單外框：`createMenuFrame(dialog,{rail:[[id,名稱,英文,圖示]],floor,send,visit,hosts})`，`show(id)` 換頁時回傳 `true`，頁面內容由樓層畫進 `body`。頁面要載入 `docs/shared/aincrad-ui/menu.css`。`dispose()` 把借放的面板還給 `hosts.home` 並清空 `dialog`。

## 不在這裡

- 動作橋接、自訂按鍵位置與輪盤：aincrad-hud。
- 選單視窗本體：`docs/shared/aincrad-ui/menu.js`（`menu-frame.js` 建在它上面）。
- 裝備、存檔、教學、技能書、地圖等頁面內容：仍由各樓層自己畫。
