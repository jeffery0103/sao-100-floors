# 主程式介面（草案）

<!-- ai_assisted: true · human_reviewed: false -->

給要把樓層接進主程式的樓主看。

## 先講重點

- 你要做的事：寫一個匯出 `mount` 的樓層模組。再寫一筆樓層描述檔，告訴主程式怎麼掛載它。
- 登入、選單、輸入、換層和存檔由主程式管。樓層用主程式給的服務。
- 主程式只統一掛載不畫 3D 的共用系統。
- 畫面、角色、鏡頭、碰撞和戰鬥由樓層自己做。

這份文件是草案。原型還沒有全部實作。每一項的狀態，見第 8 節「實作狀態」。

範例：

- [樓層描述檔範例](examples/floor-entry.js)
- [最小樓層模組範例](examples/minimal-module.js)

## 1. 版本

- `module_api` 是整數，現在是 `1`。
- 加新的選用欄位或新的請求，不改版本。
- 拿掉欄位，或改變既有欄位的意思，才把版本加 1。
- 主程式不支援樓層寫的版本時，不掛載。它會顯示錯誤畫面，並給原本的單層網址。

## 2. 樓層描述檔

描述檔是 `registry.js` 裡的一筆。

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `floor` | 整數 1–100 | 是 | 樓層編號。要是整數，不是字串，也不是小數。 |
| `module_api` | 整數 | 是 | 介面版本，見第 1 節。 |
| `title` | 字串 | 是 | 顯示名稱。 |
| `renderer` | 字串 | 是 | 只是說明用，例如 `three-r170`、`canvas2d`、`legacy-frame`。主程式還沒有拿它做事。格式要是非空字串，寫錯會被拒。 |
| `zone_id` | 字串或 `null` | 是 | 世界包的區域編號。還沒有就填 `null`。 |
| `entry` | 字串 | 是 | 預設場景的 ID。要是 `scenes` 裡有的 ID。 |
| `scenes` | 物件 | 是 | 場景 ID 對應到 `{ title, safe_point, load }`。 |
| `required` | 字串陣列 | 是 | 一定要有的服務。缺了就不掛載。 |
| `optional` | 字串陣列 | 否 | 有就用的服務。 |
| `actions` | 字串陣列 | 否 | 這一層支援的動作識別碼。目前只檢查格式，主程式不用它過濾送來的動作。 |
| `hud_slots` | 字串陣列 | 否 | 要用的 HUD 欄位。內容預留，尚未實作。 |
| `shared` | 物件或 `false` | 否 | 共用系統的開關，見第 6 節。草案，尚未定案。 |
| `uses_settings` | 字串陣列 | 否 | 這一層（或這個場景）有照做哪些設定，列出設定鍵名。寫在樓層或場景都可以。草案，見下面。 |
| `quests` | 陣列 | 否 | 這一層的任務定義，格式照任務日誌的 `defineQuests()`。任務頁用。草案。只檢查外形：陣列；每筆是物件，`id` 是非空字串；`title` 有寫就要是字串，`steps` 有寫就要是陣列。步驟等細部格式由任務頁載入時檢查。 |
| `zones` | 物件 | 否 | 區域 ID 對應到中文名稱，`{ "區域 ID": "名稱" }`。地圖頁用。沒寫就只列出 ID。草案。鍵要是小寫英數、底線、點、連字號；值要是非空字串。 |

- 場景 ID 和安全點 ID：小寫英數和連字號，1 到 32 字。場景 ID 一定要是字串；數字、物件等不是字串的值不會被接受。
- 網址上的 `floor` 是字串，要整串都是數字（`080` 當成 80）。`80abc`、`80.5`、前後有空白都不行，網址會看到「網址的樓層不對」。
- `scenes[id]` 的欄位：
  - `title`：字串，必填。場景的顯示名稱。
  - `safe_point`：字串，必填。玩家回到這個場景時站的位置。它和場景 ID 是兩回事。
  - `load`：函式，必填。回傳樓層模組，見第 3 節。
  - `renderer`：字串，選用。這個場景的繪圖方式和整層不同時才寫。只是說明用，主程式還沒有拿它做事（尚未實作）。格式要是非空字串，不寫也可以。

- `uses_settings`（草案）：選填，設定鍵名的陣列，寫明這一層（或這個場景）有照做哪些設定。寫在樓層，所有場景都用；寫在某個場景，那個場景用它自己的，不再看樓層的。場景寫空陣列也算有寫。兩邊都沒寫，當成都沒有照做。
  - 只能列這六個鍵：`quality`、`observeMode`、`minimap`、`audioMuted`、`audioEffects`、`audioAmbient`。
  - `skipIntro`、`reduceMotion`、`escMode` 由主程式自己處理，不用列。列了會被忽略，並在提醒裡說明。
  - 列了不認得的鍵，也會被忽略並在提醒裡說明；不會擋住進入。
  - 外形不對（不是字串陣列）會檢查不過，和其他欄位一樣。
  - 列了就要真的照做（讀設定服務）；沒有照做的不要列。怎麼照做見第 4.6 節。

## 3. 樓層模組

```js
export async function mount(host, services, context) { /* … */ return instance; }
```

- `host`：元素，必填。主程式給的容器。樓層只能在裡面加東西。
- `services`：物件，必填。樓層能用的服務，見第 4 節。
- `mount` 的回傳值會檢查：要是有 `unmount()` 的物件，`status` 只能是 `'ready'`、`'view-only'` 或不寫。回傳 `undefined`、`null`、字串、沒有 `unmount` 的物件，或不合格的 `status`，都當成掛載失敗，不寫安全點。有 `unmount` 的照一般的失敗流程清理：先撤銷存檔授權、送出取消訊號，再呼叫 `unmount()`，而且只呼叫一次（見第 5 節）。
- `mount()` 回傳的物件，主程式只在 `mount()` 回傳的那一刻讀一次（`unmount`、`status`、`beforeUnmount`、`focus`、`debug`、`kind`），之後不再讀原物件，所以事後改這些屬性沒有用。`unmount` 讀不到或不是函式、`status` 讀不到或不合格，都當成掛載失敗。其他四個（`beforeUnmount`、`focus`、`debug`、`kind`）讀不到，就當成沒有提供，照常進場，主控台記一筆警告。
- `mount()` 回傳函式也算掛載失敗（要回傳物件）。但這個函式身上如果有 `unmount`，主程式會讀一次、呼叫一次，讓場景已經掛上去的東西（例如事件監聽）拿得掉。
- `context`：物件，必填，內容如下。
  - `signal`：`AbortSignal`。被取消時會中止。建到一半要自己清掉。
  - `scope`：這次掛載專用的清理範圍。
    - `scope.defer(fn)`：登記清理函式。卸載時依相反順序執行。
    - `scope.listen(target, type, handler, options)`：加事件監聽，卸載時自動移除。
    - `scope.close()`：執行所有清理。可以重複呼叫，只會清一次。樓層的 `unmount()` 通常直接回傳它；建到一半失敗時也用它收乾淨。清理函式裡不要先等別的事、再等 `scope.close()`，那樣會互相等不到結果。
  - `floor`：整數。這一層的編號。
  - `scene`：字串。這個場景的 ID。
  - `safePoint`：字串。這個場景的安全點 ID。
  - `log`：`{ info, warn, error }`，用法和 `console` 一樣。不能記個資和存檔內容。
  - `shared`：這一層的共用系統開關解讀後的結果。每一個共用系統都有一個布林值，見第 6 節。
- 回傳的 `instance` 有下列成員：

| 成員 | 必填 | 說明 |
|---|---|---|
| `unmount()` | 是 | 卸載。可以回傳 Promise。 |
| `focus()` | 否 | 主程式把操作交回場景時呼叫。 |
| `beforeUnmount({ deadlineMs })` | 否 | 換層前的收尾，例如聲音淡出。可以回傳 Promise。`deadlineMs` 是主程式最多等的毫秒數。見第 5 節。 |
| `status` | 否 | 只有嵌入舊頁用，值是 `'ready'` 或 `'view-only'`。沒寫就當 `'ready'`。 |
| `debug()` | 否 | 給測試讀的狀態，不能有個資和存檔內容。 |

## 4. 服務

樓層只拿到這次掛載用的介面。卸載後，各服務的行為如下表（失效後的行為）。樓層要在 `unmount` 時自己解除訂閱。

| 服務 | 卸載後（失效後）的行為 |
|---|---|
| `save.request` | 回 `{ ok: false, status: 'revoked' }` |
| `save.snapshot` | 還讀得到，但不要再用 |
| `travel.request` | 回 `false` |
| `frame.onFrame` | 不會再被呼叫；回傳的解除函式沒有作用 |
| `ui.toast`、`ui.splash` | 沒有作用 |
| `ui.onMenuChange` | 不會再收到通知 |
| `input.bindCanvas`、`input.attachDocument` | 沒有作用，回傳的解除函式是空的，只記一次警告 |
| `settings.get` | 還讀得到，但不要再用 |
| `settings.onChange` | 沒有作用 |

`settings` 只有讀取和訂閱，沒有寫入。

### 4.1 `input`

- 送給樓層的是**動作**，不是按鍵。
- 動作識別碼和事件格式沿用共用桌面輸入模組。細節見[桌面輸入 README](../desktop-input/README.md)，這裡不另外定義。
- 摘要：方向、跳、下降按下時送 `start`，受理後放開送 `stop`。普攻、劍技預設送 `fire`。
- 每個動作帶兩個欄位（草案）：`source` 是 `'desktop'` 或 `'touch'`；`pointerLocked` 是桌面上滑鼠有沒有鎖在畫布裡。觸控的 `pointerLocked` 一律是 `false`。
- 桌面上滑鼠沒鎖的時候，移動滑鼠也會收到 `camera.look`。樓層應該只在觸控，或滑鼠鎖著的時候轉視角，其他情況忽略。例子：

```js
const options = {
  dispatch(e) {
    // 沒鎖滑鼠的桌面移動不轉視角
    if (e.id === 'camera.look' && !(e.source === 'touch' || (e.source === 'desktop' && e.pointerLocked))) return 'rejected';
    // 其他動作交給樓層自己處理；這個範例沒有接的，回 'unsupported'
    return 'unsupported';
  },
};
```

- **Esc**：有兩種規則，用網址的 `esc` 或在開發分頁切換。兩種規則有兩處不同：
  1. 鎖著滑鼠時 Esc 解開之後，要不要開選單。`rfc0004` 不開；`menu-once` 在前景、沒有面板時，若解鎖不是主程式自己做的，開一次選單。
  2. 沒有原生樓層時（例如嵌入的舊頁），沒鎖著的 Esc 要不要開選單。`rfc0004` 不開，讓舊頁自己處理；`menu-once` 開選單。
  其他情況兩種規則一樣：
  - 輸入法正在組字，或同時按著 Ctrl、Alt、Meta：主程式不插手，不管焦點在哪裡。
  - 輪盤或虛擬游標開著時，Esc 只是取消它，不送 `ui.back` 給樓層，也不開選單。
  - 它們沒開、沒鎖著、焦點在畫布上（原生樓層）：Esc 是 `ui.back`，先給樓層。樓層回 `'accepted'` 就到此為止；否則主程式開系統選單。
  - 沒鎖著、焦點在場景容器裡、但不是畫布（樓層自己的輸入框、按鈕、面板）：主程式先不攔，讓那個元素和樓層先收到。之後這一下如果沒被 `preventDefault()` 擋掉，而且按下去時焦點不在可以輸入的元素上，主程式才開系統選單。元素裡呼叫了 `stopPropagation()`，這一下也不會開選單。
  - 沒鎖著、焦點在場景容器外面（頁面本身、主程式的 ☰ 鈕）：主程式直接開系統選單。
  - 「場景容器」是主程式放場景的那一塊，就是 `#scene-host`；`mount` 收到的 `host` 放在它裡面。
  - 可以輸入的元素：`input`（所有種類，包括核取方塊和按鈕型的）、`textarea`、`select`，和可編輯的區塊。在這些元素裡按 Esc，主程式永遠不開選單（Esc 在那裡通常是「取消輸入」）。
  - **給樓主的重點**：樓層自己的面板要用 Esc 關，在自己的 `keydown` 裡呼叫 `event.preventDefault()`，主程式就不會再開選單。樓層的輸入框不用特別處理。
- **Shadow DOM**：開放式 Shadow DOM 裡的輸入框，主程式認得，不會開選單。封閉式的 Shadow DOM 看不到裡面，元件要自己在處理 Esc 時呼叫 `preventDefault()`，主程式才不會開選單。
- 這一整套 Esc 規則只在樓層呼叫過 `bindCanvas` 之後才適用。沒有綁畫布時走的是另一條：`rfc0004` 下主程式不開選單；`menu-once` 下 Esc 開一次系統選單（調整觸控按鍵位置時除外）。
- 桌面上，畫布有焦點、場景在操作中，滑鼠在畫布上移動時會送 `camera.look`，不管有沒有鎖定滑鼠。按住 Ctrl、Win（⌘）或 Alt 時不送。虛擬游標或輪盤開著時也不送。樓層如果自己另外接了滑鼠位移，要擇一處理，不然視角會轉兩倍。
- 觸控：主要指標是手指的裝置上，主程式會顯示共用觸控 HUD，把操作轉成同樣的動作，從同一個 `dispatch` 送進來。樓層不用另外接。網址加 `touch=1` 可以強制開啟。網址加 `hudDebug=1` 可以顯示觸控介面的效能讀數（FPS 和輸入延遲）；平常這些讀數會藏起來。

`input.bindCanvas(canvas, { floor, dispatch, reset, present, getInteractTarget })`：回傳解除函式，要交給 `scope.defer`。

| 參數 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `canvas` | 元素 | 是 | 要接收操作的畫布。要能取得焦點。 |
| `dispatch(event)` | 函式 | 是 | 收到動作時呼叫。 |
| `floor` | 整數 | 否，建議填 | 樓層編號，填 `context.floor`。 |
| `reset(why)` | 函式 | 否 | 焦點轉移或放開時呼叫。樓層要清掉按住的狀態。 |
| `present(...)` | 函式 | 否 | 操作提示要更新時呼叫。 |
| `getInteractTarget()` | 函式 | 否 | 回傳玩家現在面對的互動對象。沒有就回傳 `undefined`。 |

- 回傳的解除函式上另外有 `tick()`。樓層要在每一幀呼叫一次，按住和長按的判定靠它。漏叫的話，觸控介面上的互動提示不會出現。
- `dispatch(event)` 同步回傳 `'accepted'`、`'rejected'` 或 `'unsupported'`，每一次都要回傳這三者之一。回傳別的值，或 `dispatch` 丟出錯誤，桌面輸入會整個停用，這個畫布之後都不再送動作。滑鼠一動就會送 `camera.look`，所以這種情況很快就會發生。
- 整個頁面同時只能綁一個畫布。解除前再呼叫 `bindCanvas`（換一個畫布也一樣），會丟出「Desktop input already mounted」。
- 選單、登入、換層持有焦點時，主程式不送動作給樓層。樓層不用自己判斷。
- `input.owner`：唯讀，值是 `'boot'`、`'scene'`、`'menu'` 或 `'travel'`。
- `input` 交給樓層的只有 `bindCanvas`、`attachDocument`、唯讀的 `owner` 和下面的 `touchHud`。樓層不能切換輸入的擁有者。
- `input.touchHud.present`（草案）：布林。這個場景現在有沒有掛著觸控介面。觸控介面要先下載共用模組，所以場景剛掛載時是 `false`，建好才變 `true`。
- 選單開著或換層時，觸控介面會暫時隱藏，`present` 還是 `true`。樓層用它決定版面，不會因為開選單就跳來跳去。
- `input.touchHud.onChange(fn)`（草案）：`present` 變化時呼叫 `fn({ present })`。回傳解除函式，要交給 `scope.defer`。值沒有變不通知。
- 不是觸控裝置時，`present` 一直是 `false`，不通知。
- 場景卸載、觸控介面拆掉時，`present` 變回 `false`。介面建到一半場景就卸載時，卸載之後不會再冒出 `true`。
- 不要自己去查畫面上的觸控介面元素；內部的名稱之後可能改，用 `present` 就好。

### 4.2 `frame`

- `frame.onFrame(fn)`：`fn` 是函式，必填。每一幀呼叫 `fn(dt, t)`：`dt` 是距離上一幀的秒數，上限 0.1；`t` 是瀏覽器給的時間戳，單位是毫秒。回傳解除函式，要交給 `scope.defer`。
- `fn` 丟出錯誤時，主程式會移除這個訂閱並記一筆錯誤。其他訂閱照常執行。
- 樓層模組用這個，不要自己開畫面更新迴圈。嵌入的舊頁除外。

### 4.3 `ui`

- `ui.toast(text)`：`text` 是字串，必填。顯示一段提示。
- `ui.splash(text)`：`text` 是字串，必填。顯示過場畫面的文字。只在掛載期間（`mount()` 還沒回傳之前）有效；進場之後呼叫沒有作用，樓層要用自己的畫面顯示載入中。
- `ui.menuOpen`：唯讀布林，系統選單現在是不是開著。（草案）
- `ui.onMenuChange(fn)`：選單打開或關掉時呼叫 `fn({ open })`，`open` 是布林。回傳解除函式。（草案）
  - 只有開關真的變了才通知。選單開著時換分頁、進子頁不通知。
  - 訂閱的當下不會馬上呼叫，要先讀 `ui.menuOpen`。
  - `fn` 丟出錯誤時，主程式記一筆警告，不影響選單和其他訂閱者。
  - 場景卸載時主程式會清掉這個訂閱，忘了解除也一樣。
  - 主程式只通知，不會自己降低場景的繪製；要不要降低由樓層自己決定。
  - 主程式不會替樓層暫停遊戲：選單開著時 `frame.onFrame` 照常每一幀呼叫。要不要暫停由樓層自己決定。想暫停，就在收到 `open: true` 時自己停住邏輯（動畫、計時、敵人），收到 `open: false` 時恢復；想照常跑也可以。降低繪製只影響畫面，和要不要暫停是兩件事。
  - 嵌入的舊頁不會直接收到這個通知。主程式另外用 `postMessage` 送給舊頁，見嵌入舊頁那一節（草案）。

```js
// 選單開著時每 4 幀只畫 1 幀，邏輯照常每幀跑
let menuOpen = services.ui.menuOpen;
context.scope.defer(services.ui.onMenuChange?.(({ open }) => { menuOpen = open; }));
context.scope.defer(services.frame.onFrame((dt) => {
  updateGame(dt);
  if (!menuOpen || frameCount++ % 4 === 0) draw();
}));
```

- HUD 欄位（`hud_slots`）：預留，尚未實作。

### 4.4 `save`

- `save.snapshot()`：回傳 Promise，要用 `await`。內容是凍結的 `{ floor, scene, flags, persistent }`，裡面的 `flags` 也是凍結的，改不動。`flags` 只有本層的旗標。存檔讀不到時，多帶一個 `status`：`'readonly'`（存檔是較新的版本，只讀）、`'unusable'`（存檔壞掉）或 `'unavailable'`（儲存裝置出問題，又沒有可信的存檔內容）。這時 `flags` 是空的。`persistent` 是 `false` 時，資料只存在這個分頁裡，關掉就沒了。
- `save.request(name, payload)`：`name` 是字串，必填；`payload` 是物件，選用，沒給就當空物件。回傳 Promise。結果的形狀固定是：

```text
{ ok: true,  status: 'ok', persistent: boolean }
{ ok: false, status: 'rejected' | 'revoked' | 'unsupported', reason?: string }
```

- `revoked`：卸載後才送出的請求，回這個狀態。這是正常結果，不是錯誤：樓層收到時不要跳錯誤提示。
- `unsupported`：主程式不認得這個請求名稱。
- `rejected`：沒有寫入。`reason` 是原因，例如內容不合法。失敗原因是文字；轉不成文字的錯誤，寫成「沒有錯誤說明」。存檔不能寫的時候，`reason` 通常以 `readonly:`、`unusable:` 或 `unavailable:` 開頭，後面接共用存檔給的原因。`status` 仍然是 `'rejected'`。
- 請求名稱的格式是 `領域.動作`，小寫，例如 `flag.set`。`payload` 最上層要是一般物件，裡面只能放一般物件、陣列、字串、有限的數字、布林和 `null`；`undefined`、函式、`Map`、`Set`、`Date`、類別的實例、`NaN` 會回 `rejected`。主程式在送出的當下就複製一份，之後再改 `payload` 不會影響寫入的內容。
- 資料寫入成功就回 `ok: true`。之後通知其他訂閱者時出錯，不能改成失敗。

現在有的請求：

| 名稱 | `payload` | 說明 |
|---|---|---|
| `flag.set` | `{ name, value }` | 只能改本層的旗標。`name` 可以寫短名稱（例如 `door_used`），也可以寫帶本層前綴的完整名稱（`flag_f080_door_used`），兩種都收，存進去的是同一個旗標；讀回來一律是短名稱。只能用小寫英數和底線，最長 64 字，其他字元會回 `rejected`。別層的前綴（例如 `flag_f081_…`）會被拒。`value` 是字串、布林或有限的數字（`NaN` 和無限大不收）。已實作。 |

- 預留，尚未實作：`inventory.*`、`reward.claim`。等共用存檔接上後再定。這裡只列名稱，不寫格式。

### 4.4 補充：儲存出問題（草案）

- **儲存出問題**（資料庫打不開、讀寫失敗）時，**整個分頁**一起改用同一份暫存在記憶體的進度，各層讀到的內容一致；之後不會切回去，關掉分頁就沒了。切換的那一刻，`persistent` 變成 `false`，玩家會看到提示「進度只存在這個分頁，重新整理或關掉就沒了」。樓層不用自己再提示，主程式已經提示。
  - `save.request` 的結果裡，`persistent` 是 `false`，表示這一次寫入只在這個分頁的記憶體裡，關掉就沒了。
  - 儲存出問題而且還沒有任何內容時，`save.snapshot()` 帶 `status: 'unavailable'`；寫過一次之後，各層就都有內容。
  - 瀏覽器連資料庫的介面都沒有（或讀那個屬性就丟錯）時，主程式照常啟動，用記憶體，`persistent` 是 `false`。
- 切換成記憶體的那一刻，訂閱者收到一次 `{ name: 'storage', floor: null, persistent: false }`。
- 別的分頁寫入一次，主程式只通知訂閱者一次，內容是 `{ name: 'external', floor: null }`，不帶樓層。

### 4.5 `travel`

- `travel.request(floor, scene)`：`floor` 是整數，必填；`scene` 是場景 ID 字串，選用，沒給就去那一層的預設場景。同步回傳布林，代表「有沒有受理」。
- `floor` 也可以是整串都是數字的字串（`'80'`、`'080'` 都是第 80 層）。`'80abc'`、`'80.0'`、`' 80 '`（有空白）、`80.9` 都不收，回傳 `false`。`scene` 只收字串，陣列、物件、數字等回傳 `false`。
- 受理只代表排進去了。晚一點真的要換層時，如果這一次掛載已經失效（掛載失敗、被取代、已卸載），就不換，主程式記一筆警告。
- 只接受登錄過的目的地。
- 回傳 `true` 只代表已經排進換層。換層本身是非同步的，成功與否見第 5 節。

### 4.6 `settings`、`session`

- `settings.get(key)`：`key` 是字串，必填。回傳那個鍵現在的值。鍵的清單和可以存的值見下表。不在表裡的鍵一律回傳 `undefined`，包括 `constructor`、`toString` 這種名稱。
- `settings.onChange(fn)`：`fn` 是函式，必填。設定改變時呼叫 `fn(key, value)`。`key` 是鍵名，`value` 是新的值。回傳解除函式，要交給 `scope.defer`。通知時先複製訂閱名單：通知途中才訂閱的人，這一次收不到；通知途中取消的人，這一次仍會收到。
- 樓層只讀設定，不改。
- `session` 是唯讀的：樓層讀得到最新的 `playerId`；寫入會丟錯（嚴格模式），沒有作用。

| 鍵 | 可以存的值 | 預設 | 玩家在選單上看到的名稱 |
|---|---|---|---|
| `escMode` | `'rfc0004'` 或 `'menu-once'` | `'rfc0004'` | 不在設定頁上。用網址的 `esc` 設定 |
| `quality` | `'auto'`、`'detail'` 或 `'smooth'` | `'auto'` | 畫質（自動、精細、流暢） |
| `observeMode` | 布林 | `false` | 觀測模式 |
| `skipIntro` | 布林 | `false` | 略過登入動畫 |
| `reduceMotion` | 布林 | `false` | 減少動態效果 |
| `minimap` | 布林 | `true` | 顯示小地圖 |
| `audioMuted` | 布林 | `false` | 靜音 |
| `audioEffects` | 0 到 1 的數字（超出會夾到範圍） | `1` | 系統音效（選單上是 0 到 100%） |
| `audioAmbient` | 0 到 1 的數字（超出會夾到範圍） | `1` | 環境音量（選單上是 0 到 100%） |

主程式自己照做的有四個鍵：

- `escMode`：換 Esc 規則。
- `skipIntro`：`true` 時，進來不跑登入動畫。前提是本機記住了玩家名稱，見下面的 `session.playerId`。
- `minimap`：交給共用觸控介面的小地圖開關。主程式還沒有讓樓層把小地圖放進觸控介面的接口，所以目前看不出差別；樓層自己畫的小地圖要自己讀這個鍵。
- `reduceMotion`：`true` 時，主程式在 `body` 加上 `still`。共用選單看到它就關掉自己的動畫。樓層的畫面要不要跟著停，由樓層決定。

其他的鍵主程式只存、只通知，除了 `audioMuted`。要不要照做是樓層的事。音效和環境音各有一個音量，都是 0 到 1。只有一個音量的樓層用 `audioEffects`。靜音看 `audioMuted`，和音量分開；靜音時音量的值不會被改。主程式啟動登入畫面時會傳入靜音設定。遊戲內的聲音由各場景決定要不要照做，嵌入的舊頁用它自己的設定。

**選單的標示（草案）**：選單的設定頁會把目前場景沒有照做的項目變淡，加一行「這一層沒有用到」。沒有寫 `uses_settings` 的樓層，六個項目都會被標。值照樣可以改、照樣會存、照樣會通知，因為設定是跟著玩家走的，換到別層可能就有用。

永遠不標的是略過登入動畫（`skipIntro`）和減少動態效果（`reduceMotion`）：主程式自己照做，樓層不用列。操作手冊、返回百層觀測塔和主程式自己加的項目也永遠不標。嵌入的舊頁六個都標，見第 7 節。

**樓層怎麼照做一個設定（草案）**：以戰鬥試驗場的畫質為例，分三步。`settings` 是選用的服務，可能不存在，所以每一步都要能處理它沒有的情況。

1. 讀目前的值：`services.settings?.get?.('quality')`。讀不到或不認得，就用樓層自己的預設。
2. 訂閱改變：`services.settings?.onChange?.((key) => { … })`。只看 `quality` 這一個鍵；算出來的結果沒變就不用重做。回傳的解除函式交給 `scope.defer`，卸載時一起清掉。
3. 照做：把設定值換成樓層要用的東西，再更新畫面。戰鬥試驗場把畫質換成繪圖的像素比：`auto` 上限 2，`detail` 上限 3，`smooth` 上限 1，都不會比裝置本身更細。

樓層只讀設定，不改。

`audioVolume` 已經拿掉。它原本是草案。讀取 `audioVolume` 拿到 `undefined`，寫入它會回傳 `false`。玩家瀏覽器裡存著的舊值，讀取時會當成 `audioEffects` 和 `audioAmbient` 的值（超出 0 到 1 的會夾到範圍）；已經有新值的，以新值為準。

- `session.playerId`：字串或 `null`。玩家的名稱，登入時取得，記在本機（鍵 `aincrad-shell.session.v1`）。進來的時候，先看網址：
  - 網址帶 `linkstart=0`：不登入。本機有記住的名稱就用它；從來沒登入過，就是 `null`。
  - 網址沒帶 `linkstart=0`，而且沒有開「略過登入動畫」，或本機還沒有記住名稱：照常登入。登入的名稱記在本機。
  - 網址沒帶 `linkstart=0`，開了「略過登入動畫」，而且本機有記住名稱：不登入，直接用記住的名稱。

session.playerId 已實作。

## 5. 換層

換層的順序：

1. 核對目的地。沒登錄就不動，只顯示「這個目的地還沒登錄」的提示。有給場景 ID 但沒登錄，就是沒有這個目的地；沒給場景 ID 才用這一層的預設場景。接著檢查這一層的描述檔（欄位、介面版本、必要的服務）；不通過也不動，顯示錯誤畫面並附原本的單層網址。原本的場景還在時，錯誤畫面上可以按「返回目前場景」。
2. 主程式接管輸入（`owner` 變成 `'travel'`）。
3. 舊場景有 `beforeUnmount`：呼叫它，最多等 `deadlineMs`（500 毫秒）。提早做完就提早往下；逾時或丟錯都照常往下。玩家連按、或已經有更新的請求時，不呼叫，等待中的也立刻停止等待。同一個場景只呼叫一次。
4. 卸載舊場景，等清理完成。
5. 載入並掛載新場景。這時它是「準備中」，還不是目前場景。
6. 提交：存下樓層、場景和安全點。
7. 提交成功，就更新目前場景、網址和標題（就算這時已經有新的請求，網址也會先更新成這個場景）。只有在這仍然是最新的請求時，才交出操作和焦點（呼叫 `focus()`）。

換層失敗的處理：

| 情況 | 結果 |
|---|---|
| 掛載失敗 | 清掉半成品。回到最後成功的場景；沒有就顯示錯誤畫面，可以重試或開原本的單層網址。 |
| 提交失敗 | 卸載準備中的場景，其餘同上。不能回報成功，不能改網址。 |
| 被更新的請求取代（寫入之前） | 中止並卸載準備中的場景。不碰網址、輸入、焦點，不顯示錯誤。 |
| 嵌入舊頁回報 `view-only` | 照常進場、更新網址和標題，但不提交：存檔的安全點不前進，「最後成功的場景」也不更新，並提示玩家進度先不記錄。 |

- 「目前場景」和「最後成功的場景」只在第 7 步更新。
- **寫入之前、寫入中，和寫入的結果，是不同的情況。** 寫入之前（還沒開始寫安全點）：新的請求會取代這次換層，準備中的場景照一般流程卸載，網址、輸入、焦點都不動，不顯示錯誤。
  - 寫入中：場景的 `mount` 回來、主程式開始寫它的安全點之後，這次換層就不能回頭。這時新的請求會等這次的結果，不會拆掉它。
  - 寫成功：場景正式成為目前場景，網址、標題、最後成功的場景都更新；但操作和焦點不交給它，等新的請求再從它出發。
  - 寫失敗：如果這時已經有新的請求，就像被取代一樣收掉，不顯示錯誤；如果沒有，卸載準備中的場景，顯示提交失敗（見上面的表）。
  - 所以存檔裡的安全點永遠是某個真的進過場的場景。
- **失敗的場景**：只要場景已經掛載成功（有 `unmount`），之後的步驟失敗（寫安全點失敗、提交丟出錯誤、掛載途中被取代後才回來），主程式都先撤銷它的存檔授權、送出取消訊號，再呼叫一次 `unmount()`，而且只呼叫一次。呼叫的時候，它手上的服務已經失效：`save.request` 回 `revoked`，`travel.request` 回 `false`，`ui.toast`、`ui.splash`、`frame.onFrame`、`input.bindCanvas`、`settings.onChange` 都沒有作用，取消訊號已經中止。`unmount()` 會被等到，換層才會繼續。
- 被接手的場景會正常收到 `unmount()`，但不會收到 `focus()`。所以樓主要知道：`mount` 成功之後一定會收到 `unmount`，但不一定會收到 `focus`。
- 存檔裡的 `progression.current_floor` 記目前的樓層。場景 ID 和安全點（登錄的安全點）記在該層世界資料的 `shell` 底下，也就是 `floor<樓層>_world.shell.scene` 和 `floor<樓層>_world.shell.safe_point`。例如第 80 層的小院，`floor080_world.shell.scene` 是 `yard`，`floor080_world.shell.safe_point` 是 `yard-gate`。這是暫時的位置；共用存檔有正式欄位之後會再換。
- `window.__shell.travel(floor, scene)` 是測試用的入口，回傳 Promise，要 `await` 才拿得到結果：要求的目的地掛載和提交都成功才是 `true`；之後被後面的請求接手拆掉，也算。嵌入舊頁回報 `view-only` 而進場時，沒有提交，也回 `true`。失敗後回到上一個場景也算 `false`。
- `window.__shell.travel` 只吃兩個參數（樓層、場景），多的忽略。這裡說的「任何參數」指的就是這兩個：任何值都回 `true` 或 `false`，不會被拒絕。不認得的樓層或場景回 `false`，畫面提示「這個目的地還沒登錄」，`window.__shell.lastTravel` 記 `unknown-destination`。目的地的文字最長 40 字（超過的截掉，後面加「…」），轉不成文字的記「（無法顯示）」。
- 不要寫 `if (window.__shell.travel(...))`：Promise 永遠是真的，要 `await`。樓層在場景裡用的是 `services.travel.request`，它馬上回布林，只代表有沒有受理（見第 4.5 節）。
- `window.__shell.lastTravel`：`{ to, status, reason? }`。`to` 的格式是 `樓層/場景`，例如 `80/arena`。`status` 是 `'ok'`、`'superseded'`、`'unknown-destination'`、`'bad-entry'`、`'api-unsupported'`、`'missing-service'`、`'mount-failed'` 或 `'commit-failed'`。`view-only` 進場時 `status` 是 `'ok'`，另外帶 `viewOnly: true`。
- 頁面一開就被擋下（網址的樓層還沒接入，或描述檔檢查沒過）時，`lastTravel` 一樣會記下 `to`、`status` 和原因。

## 6. 共用系統的開關

草案，尚未定案。解讀開關的函式已經有了；主程式還沒有掛任何這類共用系統，所以開關現在沒有實際作用。

- 接入主程式的樓層，清單上不畫 3D 的共用系統預設都接上。清單上的才由開關控制。
- 沒寫 `shared`，就是清單上的全部接上。
- `shared: { "quest-log": false, "shop": false }`：關掉列出的項目。鍵名用 `docs/shared/` 底下的目錄名。不認得的名稱會忽略，主控台會記一筆警告（同一層同一句只記一次），多半是打錯字。值不是布林的，描述檔不通過。
- `shared: false`：全部不接，樓層照自己的做法。
- 關掉的項目，主程式要收起選單和 HUD 上對應的入口，不能留下按了沒反應的按鈕。
- `docs/shared/` 新增目錄時，主程式不會掛載它，直到有人把它加進 `descriptor.js` 的清單。主程式的測試對沒有分類的目錄只印一行提醒，不會失敗；改主程式的人送出前可以設 `SHELL_STRICT_SHARED_DIRS=1` 做嚴格檢查。
- 登入、選單、輸入、換層、存檔不算在開關裡，它們由 `required` 和 `optional` 決定。
- 現在主程式還沒有掛任何這類共用系統，所以這一節只定格式。
- 會畫 3D 的共用系統（天空、近景天氣、角色、模型載入、描邊、動漫光影材質、劍光、城鎮人群、水面、合照）主程式不掛，不在開關裡。完整的名單和每一項的原因寫在 `descriptor.js` 的 `NOT_MOUNTED`。
- 目前的共用系統清單（照程式的 `SHARED_SYSTEMS`，順序相同）：`quest-log`、`exploration`、`interact`、`stats`、`status`、`shop`、`forge`、`stall`、`life-skills`、`puzzles`、`minigames`、`audio`、`travel`、`burst`。
- 鏡頭（`camera`）、打擊感（`feel`）、動態解析度（`dynres`）不在清單裡。它們由樓層自己套用到自己的鏡頭和繪圖，不受開關控制。
- 注意：清單裡的 `travel` 是路石快捷傳送（`docs/shared/travel/`）的開關。它和主程式的 `travel` 服務（換層）是兩回事。
- 清單裡的 `burst` 是大招出手前的特寫和喊招（`docs/shared/burst/`）。

## 7. 嵌入舊頁

原本是單層的頁面，可以用 `createLegacyFrameModule` 掛進主程式，不用改原檔。

```js
createLegacyFrameModule({ url, params, forward, title, readyWhen, failedWhen, progress, readyTimeoutMs })
```

從 `docs/shared/shell/adapters/legacy-frame.js` 引入。在 `scenes[id].load` 裡呼叫，回傳值就是樓層模組。

| 參數 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `url` | 字串 | 是 | 舊頁的網址。 |
| `params` | 物件 | 否 | 要加到舊頁網址的參數。 |
| `forward` | 字串陣列 | 否 | 主程式網址裡要轉給舊頁的參數名稱。沒列的不轉。 |
| `title` | 字串 | 否 | 框架的標題。 |
| `readyWhen(win)` | 函式 | 否 | 回傳真值代表舊頁已經就緒。 |
| `failedWhen(win)` | 函式 | 否 | 回傳真值代表舊頁載入失敗，可以回傳說明文字。只在子頁載入完成後才會問。 |
| `progress(win)` | 函式 | 否 | 回傳載入中要顯示的文字。 |
| `readyTimeoutMs` | 整數 | 否 | 最多等多久，單位是毫秒，預設 90000（90 秒）。從掛上框架開始算。 |

| 狀態 | 什麼時候 | 結果 |
|---|---|---|
| 載入中 | `readyWhen(win)` 還沒成立 | 顯示進度。 |
| `ready` | `readyWhen(win)` 成立；或沒給 `readyWhen`，而且頁面載入完成 | 掛載成功，`status: 'ready'`。 |
| `view-only` | 等超過 `readyTimeoutMs`（預設 90000 毫秒）；或讀不到子頁的視窗 | 掛載成功，`status: 'view-only'`。不算確認就緒；主程式這一次不記錄進度，玩家還是可以操作那一頁。 |
| 失敗 | `failedWhen(win)` 回傳真值（可以是說明文字） | `mount` 丟出錯誤。主程式會回到上一個安全點；沒有的話就顯示錯誤畫面，可以重試或開原本的單層網址。 |

- `url` 要是完整網址（`http:`、`https:` 或 `file:` 開頭），用 `new URL('./index.html', import.meta.url).href` 產生。傳相對網址（例如 `'./index.html'`）會被拒絕，掛載失敗。
- 從掛上框架到就緒（或確定只供檢視）之前，頁框是 `inert`：按鍵不會進到舊頁，焦點跑進去會被主程式拿回。就緒之後 `inert` 會拿掉。子頁自己重新載入時，主程式會對新文件重新接上系統鍵的攔截，但不會再把頁框設回 `inert`，也不會再顯示過場畫面。子頁不要依賴在載入階段自己聚焦輸入框，等主程式報告就緒之後再聚焦。
- `view-only` 的意思：等超過 `readyTimeoutMs` 還沒確認載入完成，就以「只供檢視」進場。主程式這一次不記錄進度（不寫安全點），玩家還是可以操作那一頁。
- 卸載時：退出鎖鼠，暫停子頁裡掛在文件上的 `audio` 和 `video` 元素，清掉網址，移除框架。
- 子頁用程式產生的聲音停不停得掉，自動測試驗不到，要真人聽。
- `status` 是 `view-only` 時安全點不前進，見第 5 節。這由換層流程處理。
- 有些原頁沒有失敗的記號，載入失敗時只會停住，沒有錯誤可以看。主程式只能等 `readyTimeoutMs`（預設 90 秒）逾時，才變成 `view-only`。不寫 `failedWhen` 就是這種情況。

嵌入的舊頁拿不到設定，因為它拿不到主程式的設定服務。選單的設定頁會把六個項目都標成「這一層沒有用到」，最上面加一句「這一頁用它自己的設定」。`mount` 回傳的物件帶 `kind: 'legacy-frame'`（草案），就緒和只供檢視都有，主程式靠它認出嵌入的舊頁。

### 選單開關的通知（草案）

主程式的系統選單打開或關上時，會用 `postMessage` 通知嵌進來的舊頁。舊頁不接也能照常運作；想在選單開著時少畫幾幀、暫停動畫或降音量，就在頁面裡加一個接收的程式。

- **什麼時候送**：舊頁就緒（或確定只供檢視）之後才開始送。選單每開一次、每關一次，各送一則。舊頁自己重新載入時，如果選單正開著，新載入的頁面會再收到一則 `open: true`，所以一開始就知道現況。
- **訊息的樣子**（只有這四個欄位，不帶玩家的資料）：

```text
{ source: 'aincrad-shell', v: 1, type: 'menu', open: true }   // 選單打開
{ source: 'aincrad-shell', v: 1, type: 'menu', open: false }  // 選單關上
```

- `v` 是格式版本。接收的程式只讀自己認得的欄位，不要要求訊息「剛好」只有這四個。
- **怎麼接**：要確認訊息真的是上層（主程式）視窗送來的，而且來源和自己的頁面相同：

```js
let menuOpen = false;
window.addEventListener('message', (event) => {
  // 1. 一定要是上層（主程式）視窗送的，而且來源和我們自己的頁面相同
  if (event.source !== window.parent) return;
  if (event.origin !== location.origin) return;
  // 2. 只處理主程式的選單訊息，版本不認得就忽略
  const msg = event.data;
  if (!msg || msg.source !== 'aincrad-shell' || msg.v !== 1 || msg.type !== 'menu') return;
  menuOpen = msg.open === true;
  // 3. 接下來做你要做的事，例如：選單開著時降低畫面更新頻率、暫停動畫和計時器、降低音量；關上時還原
});
```

- **接了可以做什麼**：只是建議。主程式不會要求舊頁一定要做什麼，舊頁不接也不會壞。
- **三件事**：
  1. 主程式只負責送。舊頁沒有接的話，什麼都不會變；選單開著時舊頁照常全速畫。
  2. `ui` 服務本身舊頁還是拿不到；舊頁拿到的只有這則訊息。
  3. 這是草案，欄位可能還會改。
- **不會送的情況**：主程式是用本機檔案（`file:`）直接開的，頁面來源是 `null`，主程式就不送（會在主控台印一次警告）。開發時請用本機網站伺服器。

### 舊頁怎麼配合主程式的輸入規則（草案）

主程式只在外層攔截鍵盤和滑鼠；同源的舊頁自己的程式仍然跑在它自己的視窗裡。主程式能做的有限，所以舊頁要自己配合。

主程式會送 `type: 'input'` 的通知（和選單通知同一套格式，`source` 是 `'aincrad-shell'`，`v` 是 1）：

```text
{ source: 'aincrad-shell', v: 1, type: 'input', active: true }   // 操作交回場景，可以處理鍵盤和滑鼠
{ source: 'aincrad-shell', v: 1, type: 'input', active: false }  // 主程式收回操作（開選單、錯誤畫面、換層中）：停止處理輸入，不要自己搶焦點
```

- 舊頁就緒之後，主程式第一次把操作交給它時送一次 `true`；之後每次在「場景」和「不是場景」之間切換各送一次，同樣的狀態不連續送兩次。舊頁自己重新載入時，新頁面會再收到一次目前的狀態。還沒收到過任何一則時，就當作主程式還沒把操作交給它。
- 接收時一樣要檢查來源。下面的範例同時處理選單和輸入兩種通知：

```js
let menuOpen = false;
let inputActive = false;
window.addEventListener('message', (event) => {
  if (event.source !== window.parent || event.origin !== location.origin) return;
  const msg = event.data;
  if (!msg || msg.source !== 'aincrad-shell' || msg.v !== 1) return;
  if (msg.type === 'menu') { menuOpen = msg.open === true; return; }
  if (msg.type === 'input') {
    inputActive = msg.active === true;
    // active 是 false 時：停止處理鍵盤和滑鼠，也不要呼叫 focus()
  }
});
```

### 接入條件與接入要求（草案）

**接入要求**：下面這些是要接入就必須做到的，不是建議。

- 一開始就當作沒有操作權：不能等收到通知才停。
- 只接受來源、上層視窗、格式、版本都對的通知：`source` 是 `'aincrad-shell'`、`v` 是 1、`event.source` 是上層視窗、`event.origin` 和自己的頁面相同。
- 收到 `type: 'input'` 的 `active: false`：停止自己搶焦點、停止處理輸入，把「按住中」的狀態清掉。收到 `active: true` 才恢復。
- 頁面重新載入後，一樣先當作沒有操作權。

這個通知只管操作權，不能拿來判斷快要離場或該存檔了。

**界線**：主程式擋得住不搶焦點的舊頁。會自己一直搶焦點又不理通知的頁，主程式擋不住它收到按鍵，這種頁維持獨立入口，或先由樓主補上通知的處理再接。

**主程式保證**：舊頁如果不自己搶焦點，那麼在過場畫面、錯誤畫面、系統選單開著、寫安全點的時候，它收不到鍵盤和滑鼠。做法：載入完成之前頁框是 `inert`；載入完成之後，主程式在子頁的視窗和文件兩個層級的捕獲階段攔截；焦點跑進頁框時，主程式把它拿回父頁。

**主程式不保證**：

- 舊頁自己用程式一直搶焦點（例如計時器裡每隔幾十毫秒 `focus()` 輸入框）：同源的舊頁隨時能把焦點拿回自己，主程式擋不住。這種舊頁**一定要**接 `input` 通知，收到 `active: false` 就不要處理輸入、不要搶焦點。
- 舊頁的監聽在主程式接上之前就登記在視窗的捕獲階段：它會排在主程式前面。載入完成之前、以及舊頁自己重新載入之後、新文件載入完成之前的按鍵，這種監聽還是會先收到。一樣要靠 `active` 通知自己停手。
- 逾時之後的「只供檢視」：玩家可以操作舊頁，只是主程式這一次不記錄進度。

**會自己搶焦點又不理通知的舊頁**：主程式的畫面蓋著時（過場、錯誤畫面、選單開著），它還是可能收到按鍵。

## 8. 實作狀態

規格寫的是目標。下表是這一版原型的實際狀況。

| 項目 | 狀態 |
|---|---|
| 描述檔的 `floor`、`module_api`、`title`、`renderer`、`zone_id`、`entry`、`scenes`、`required`、`optional`、`actions`、`hud_slots` 欄位 | 已實作，換層前會檢查欄位格式、`module_api` 和 `required`。 |
| `mount`、`unmount`、`focus`、`debug`、`context`、`scope` | 已實作 |
| `scope.listen`、`scope.close`、`context.log` | 已實作 |
| `scenes[id].renderer` | 尚未實作 |
| `input.bindCanvas`、`tick()`、`input.owner` | 已實作 |
| `frame.onFrame`、`ui.toast`、`ui.splash` | 已實作 |
| `ui.menuOpen`、`ui.onMenuChange` | 草案 |
| `save.snapshot`、`save.request`、`flag.set` | 已實作 |
| `travel.request` | 已實作 |
| `settings` 的九個鍵（見第 4.6 節的表）和系統選單的設定頁 | 已實作 |
| 樓層要怎麼照做音量和靜音的約定 | 草案。主程式不播聲音 |
| `session.playerId`（本機記住的玩家名稱） | 已實作 |
| `audioVolume` | 已拿掉。讀取拿到 `undefined`，寫入回傳 `false` |
| 系統選單（設定頁、操作手冊、返回百層觀測塔、調整觸控按鍵位置） | 已實作。「觀測工具」還沒有功能，先藏起來 |
| 換層失敗的處理、`window.__shell.travel` 的回傳值、`lastTravel`、場景和安全點記在該層世界資料的 `shell` 底下（暫時） | 已實作 |
| 嵌入舊頁的 `status`、`failedWhen`、`readyTimeoutMs`、`view-only`、卸載時暫停 `audio` 和 `video`（只限掛在子頁文件上的元素） | 已實作 |
| 描述檔的 quests、zones | 草案。檢查已實作（quests 只查外形，細部格式由任務頁檢查）；任務頁和地圖頁已接進選單 |
| 觸控的動作 | 已實作 |
| 嵌入舊頁的選單開關通知（`postMessage`） | 草案。主程式已經送；舊頁接了才收得到 |
| `input.touchHud`（`present`、`onChange`） | 草案 |
| 嵌入舊頁的操作權通知（`type: 'input'`） | 草案 |
| `uses_settings`（描述檔）和選單的「這一層沒有用到」標示 | 草案 |
| `mount` 回傳的 `kind: 'legacy-frame'` | 草案 |
| 每個動作的 `source` 和 `pointerLocked` | 草案。已經帶上，但還沒有定案 |
| 服務卸載後的行為（見第 4 節的表） | 已實作 |
| 嵌入舊頁等 90 秒後的「只供檢視」 | 已實作（不記錄進度） |
| 選單的角色、物品、任務、地圖分頁；設定頁的存檔行和匯出備份；開發分頁的加入測試物品 | 已實作。角色頁和物品頁只能看；任務頁和地圖頁接進來了，目前沒有樓層提供 `quests`、`zones` |
| `view-only` 時不提交安全點、`context.shared` | 已實作 |
| `beforeUnmount` | 已實作 |
| `shared` 開關 | 草案，尚未定案。解讀已實作，還沒有實際作用 |
| `hud_slots` 的內容、`inventory.*`、`reward.claim` | 預留，尚未實作 |
