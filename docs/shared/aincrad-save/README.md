# aincrad-save：共用存檔與分區背包

第 1～99 層共用的存檔與背包模組，依 [#386](https://github.com/waterdolphinkiller/sao-100-floors/issues/386) 的定案實作。純 ES module，沒有相依套件，瀏覽器和 Node 18+ 都能跑。存檔格式是 [`systems/save-schema.json`](../../../systems/save-schema.json) v1.0 加上選填欄位；等 #315 的欄位就緒後，再統一升到 v1.1。v1.0 的必填結構不變；已經帶著同名欄位的舊存檔，也要符合新增的欄位限制（例如 `category` 只能是三個分頁之一），不符合時模組回報 `unusable`、保留原文不寫。

- 存放在 IndexedDB：資料庫 `aincrad-save`，store `saves`，鍵 `main`。
- 舊鍵 `localStorage['sao_save_state']` 單向匯入、單向鏡像：
  - 只在**確認**正式主檔是空的時匯入一次。`load()` 會在同一個交易裡把匯入結果寫成主檔（dev／唯讀 session 只顯示、不寫）；`patch()` 則和第一次寫入一起寫。
  - 舊鍵存在但不能匯入（無法解析、主版本較新、缺必填欄位）時，`load()`／`patch()` 回報 `unusable` 或 `readonly`，並帶 `source: 'legacy'`；不寫主檔、不鏡像，舊鍵原文不動。玩家確認後才能用 `replace()`／`importFile()` 重新開始或匯入，舊鍵原文會在同一個交易裡先存進隔離區（`quarantine-legacy-<時間>`）。
  - 讀舊鍵時瀏覽器丟出例外（不是「沒有這個鍵」）時，不當成沒有舊存檔。沒有傳 `legacy` 時，模組每次重新取 `localStorage`，連取這個物件都被拒（例如封鎖 cookie 的瀏覽器）也算讀取例外。主檔是空的時，`load()`、`patch()`、`replace()`、`importFile()` 都回報 `unavailable`（`reason: 'legacy-unreadable'`），附上可直接顯示的 `notice`（`LEGACY_NOTICE`：「暫時讀不到舊存檔。為了保留原進度，目前沒有建立新存檔。請稍後重試。」）；不建立正式主檔、不鏡像，關掉鏡像時確認替換也一樣拒絕。之後再呼叫就會重試，讀得到時照常匯入。主檔已經存在時不受影響。這不是儲存裝置的問題，所以不會觸發 `onStorageIssue`，`storageStatus()` 也照常是 `persistent: true`。明確傳 `legacy: null` 才表示不用舊鍵。
  - 之後每次成功寫入只往舊鍵鏡像一份，**絕不從舊鍵回讀**。還沒改用模組的樓層寫進舊鍵的內容，不會進到共用存檔。
- 停止鏡像：第 15 層改用本模組、實機驗證過後，由站長把 `save.js` 的 `LEGACY_MIRROR` 改成 `false`，全站一起停。
- 儲存裝置出問題（IndexedDB 打不開、讀寫出錯、交易中止、空間不足，或別的分頁用新版程式升級了資料庫）時降級，遊戲不會卡住。降級後**一律不讀舊鍵、不鏡像、不廣播**：另一個分頁可能已經寫了更新的進度，這個分頁的內容只供自己繼續玩。降級時呼叫一次 `onStorageIssue({ backend, reason, notice })`，`notice` 是中英文提示 `STORAGE_NOTICE`，由樓層決定怎麼顯示給玩家；也可以隨時用 `save.storageStatus()` 查。
  - 這個 session 讀到過主檔：以那份內容為基準在這個分頁繼續。預設 `fallback: 'memory'` 存在記憶體裡，關掉分頁就沒了；`fallback: 'readonly'` 之後都不寫。
  - 還沒讀到過主檔（例如私密瀏覽、資料庫版本衝突）：不知道正式存檔裡有什麼，`load()` 回報 `unavailable`。`fallback: 'memory'` 時，樓層可以在提示之後用 `patch()` 開一份臨時存檔讓玩家繼續玩。
  - 交易沒有成功提交時，`patch()` 的回呼不會再跑一次：同一份結果直接放進記憶體，回傳 `persistent: false`。重新開始、匯入的交易失敗時回報 `unavailable`，原主檔不變。
  - 同一個 session 的讀寫依呼叫順序一件一件做，前一件結束才做下一件，所以降級時不會有寫到一半的內容。`importFile()` 也在呼叫時就排好順序：後面的讀寫會等檔案讀完，再以匯入的內容為準；匯入失敗時照原進度繼續，所以仍要檢查 `ok`。
  - 臨時進度只能由玩家用 `exportFile()`／`importFile()` 明確匯出、匯入。
- `schema_version` 在站長宣布改版前一律寫 `"1.0"`。讀到較新的次版本（例如 `"1.3"`）時保留原字串，讀到較新的主版本時只讀不寫。

各層原本的本地鍵怎麼對應到共用存檔，見 [MIGRATION.md](MIGRATION.md)。

## 最小用法

```js
import { openSave, getFlag } from '../../shared/aincrad-save/save.js';

// showNotice 由樓層 UI 提供。載入時和玩家按「重試」時，都呼叫同一個 startFloor()。
const save = openSave({ floor: 80, onStorageIssue: ({ notice }) => showNotice(notice) });
const off = save.onChange(() => { /* 別的分頁寫入了，重新 load() 並更新畫面 */ });
addEventListener('pagehide', () => { off(); save.close(); }, { once: true }); // 卸載時先取消訂閱，再關掉 BroadcastChannel

export async function startFloor() {
  // 先看這次操作的 status、reason、notice；不能只用 storageStatus().persistent 判斷進度有沒有載入
  const state = await save.load();
  const { status, reason, doc, notice } = state;
  // status：ok | empty（確認沒有存檔）| readonly（版本太新，只讀）| unusable（壞掉，要玩家決定）| unavailable（不知道正式存檔的狀態）
  if (status === 'unavailable' && reason === 'legacy-unreadable') {
    showNotice(notice);  // 「暫時讀不到舊存檔…請稍後重試」：保留舊存檔，等玩家按「重試」
    return state;
  }
  if (status === 'unavailable') {
    return state;        // 儲存裝置出問題（已由 onStorageIssue 提示）：由 UI 取得玩家同意，才進入臨時遊玩或匯入流程
  }
  if (status === 'unusable' || status === 'readonly') return state; // 不要直接 patch；由 UI 提供匯出原文、重新開始或匯入
  if (getFlag(doc, 'flag_f021_soran_tune_heard') === true) { /* 給提示 */ }

  const r = await save.patch((w) => {          // 同步函式；在同一個交易裡讀最新、修改、寫回
    w.enterFloor();
    w.setFlag('flag_f080_caravan_song_heard', true);
    if (!w.hasKeyItem('item-f021-soran-heirloom-flute'))
      w.addKeyItem({ item_id: 'item-f021-soran-heirloom-flute', name_zh: '…', name_en: '…' });
  });
  // r.ok === false 時沒有寫入：r.status 是 readonly、unusable、rejected（寫了不該寫的、驗證不過）或 unavailable，原因在 r.reason
  // r.persistent === false 表示這次只存在記憶體裡（見上方降級說明）
  if (r.reason === 'legacy-unreadable' && r.notice) showNotice(r.notice);
  return r;
}

await startFloor();
```

降級提示用 `onStorageIssue`（只發一次）或結果裡的 `notice` 二擇一；用了 `onStorageIssue` 就不要再顯示結果裡的 `STORAGE_NOTICE`。

## Writer 可以做的事

| 方法 | 說明 |
|---|---|
| `setFlag(name, v)`、`clearFlag(name)` | 只接受本層的 `flag_fNNN_*`；值只能是 boolean、string 或有限數字。每個旗標只由所屬樓層寫入，其他樓層只能讀，和 the-seed [RFC-0002](https://github.com/waterdolphinkiller/the-seed/issues/8) 的共用旗標規則相同（`fNNN` 對應那邊的 owner 區域） |
| `world()`、`setWorld(obj)` | 本層的私有狀態 `floorNNN_world` |
| `addItem(id, qty, {category, name_zh, name_en, durability, indestructible, …})`、`removeItem(id, qty)`、`count(id)` | 一般物品（裝備、消耗品、素材）。`id`、`qty` 只能用參數給，`qty` 要是正整數。新建的那一筆寫入 `key_item: false`（呼叫端不能自己傳 `key_item`）。可以堆疊時併進同 ID 的一般物品並補缺的欄位，但不併進沒有 `key_item` 也沒有 `category` 的舊資料（可能是舊劇情物品），而是另開一筆；所以同一 ID 可能分成兩筆，要數量請用 `count()`。同一 ID 給了不同的 `category` 也分成兩筆。`removeItem` 先扣一般物品，最後才扣這種舊資料；只剩它時仍然扣得掉，劇情物品要先標記才受保護。同 ID 有受保護的劇情物品（在 `key_items[]` 裡，或標了 `key_item: true`）時，`addItem`、`removeItem` 丟例外；`indestructible: true` 只表示沒有耐久、不會毀損，照樣可以用掉、賣掉（和 `systems/stats/stats.schema.json` 的定義一致） |
| `removeItemAt(index, {item_id, qty = 1})` | 刪 `inventory.items` 指定位置的那一格（同名但耐久、強化不同的裝備要指定哪一把時用）。`index` 要在同一個 `patch` 回呼裡用 `w.get()` 取得。`index` 超過陣列長度或 `item_id` 不符回 `false`（防止拿舊畫面的索引刪錯）；`qty` 大於那一格的數量回 `false`，不跨格扣；歸 0 時刪掉那一格。`index` 是負數或非整數、其他參數型別錯時丟 `TypeError`。那一格是 `key_item: true`，或是沒標記也沒分類的舊資料而同 ID 有受保護的劇情物品時丟例外；明確是一般物品的那一格（`key_item: false`，或有分類但沒標記）照樣可以刪 |
| `addKeyItem({item_id, name_zh, name_en, category, …})`、`hasKeyItem(id)` | 關鍵（劇情）物品，`item_id` 必填。`hasKeyItem` 認三種：`key_items[]` 裡的、`inventory.items` 標了 `key_item: true` 的、沒有 `key_item` 也沒有 `category` 的舊資料；一般物品不算。`addKeyItem` 沒給 `category`：放在最上層的 `key_items[]`，並把過渡期的舊資料（標了 `true`，或沒標記也沒分類）搬一件過來；同 ID 的一般物品留在原處。有給 `category`（`equipment`／`consumable`／`material`）：放進 `inventory.items`，帶 `key_item: true`、`qty: 1`、`from_floor`、`obtained_at_iso`，不進 `key_items[]`；有沒標記也沒分類的舊資料時，取一件升級並保留原欄位，否則另外新增一筆，同 ID 的一般物品不動。`name_zh`、`name_en` 以外的擴充欄位只接受 `indestructible`、`durability`、`enhance_level`、`crafted_by`，其他（含 `qty`、`key_item`）丟錯。已經有受保護的劇情物品就回 `false` |
| `removeKeyItem(id, {reason})` | 只給劇情腳本用，必須寫原因，會記在 `save_meta.key_item_log`；也會移除過渡期留在 `inventory.items` 的關鍵物品（標了 `key_item: true`，或沒有 `key_item` 也沒有 `category` 的舊資料；一般物品不算） |
| `equip(slot, id)` | **行為改變**：以前只寫入 id、不檢查物品；現在只接受 `inventory.items` 裡存在、`category` 為 `equipment` 的物品，符合回 `true`，否則回 `false` 且不寫入（`key_items[]` 的項目、無分類或其他分類的物品都不能裝）。`id` 為 `null`／`undefined` 表示卸下，回 `true`；`slot` 不合法、`id` 型別錯仍丟 `TypeError`。回 `true` 只表示背包有同 ID 的裝備，不表示拿到劇情物品 |
| `addCrystals(kind, n)`、`setPlayer(partial)` | 共用的角色欄位 |
| `addCol(delta)`、`addExp(delta)` | 在 `patch` 交易裡加減差額。`delta` 要是整數（否則丟 `TypeError`）；新值要落在 0～`Number.MAX_SAFE_INTEGER`，超出（太小或太大）回傳 `false`、欄位不變，否則寫入並回傳 `true` |
| `raiseLevel(lv)` | `lv` 要是 1～150 的整數（否則丟 `TypeError`）。只升不降：大於目前等級才寫入並回傳 `true`，小於或等於回傳 `false`。只寫等級，不動 `hp`、`hp_max`。存檔還是佔位（`save_meta.placeholder_player` 為 `true`）時，直接採用傳入的等級（可以比佔位值低），並把旗標設成 `false` |
| `mergeSkillSlots(slots)` | `slots` 要是陣列，每項是 `{skill_id, proficiency}`，`skill_id` 為非空字串、`proficiency` 為整數（否則丟 `TypeError`）。任一項熟練度不在 0～1000 就回傳 `false`、整批不寫。依 `skill_id` 和既有技能槽合併，已存在的取較大的熟練度，新的依輸入順序接在後面；同一批裡重複的 `skill_id` 也取較大值。存檔裡原本就有重複的 `skill_id` 時，這批有碰到的 ID 會把所有同 ID 項目都寫成同一個最大值，順序和擴充欄位照舊，不合併、不刪除；沒碰到的不動。**有任何改變才回傳 `true`，完全沒變回傳 `false`** |
| `enterFloor()`、`clearBoss()` | 只作用在本層。`enterFloor()` 只記錄目前所在樓層，不會解鎖；只有 `clearBoss()` 會解鎖下一層 |
| `addLastAttackBonus(id)` | 記錄拿到的最後一擊獎勵（LA）ID，只增不減、自動去重；獎勵物品本身仍用 `addItem` 放進背包 |

### 角色欄位怎麼寫

- Col、經驗值請用 `addCol`、`addExp` 在 `patch` 交易裡加減差額，**不要讀出來再用 `setPlayer` 覆寫**，不然兩層各自讀到舊值再覆寫，會互相蓋掉。
- 等級用 `raiseLevel`（只升不降，避免被別層寫低）；技能槽用 `mergeSkillSlots`（合併，不整份替換）。
- 槽數上限由技能規則判斷（`systems/skills`），存檔只負責合併，不檢查。
- `raiseLevel` 只寫等級。`docs/shared/stats/stats-core.js` 有等級換算 HP 上限的 `hpMax(level)`，沒有經驗值換算等級的函式；經驗值換算等級由樓層或主程式自己算。HP 上限算好後用 `setPlayer` 寫。
- 新存檔的角色欄位是佔位值（該幕等級下限）。佔位期間 `raiseLevel` 會採用傳入的等級，即使比佔位值低，並清掉 `placeholder_player`。
- 佔位角色的更新順序：先 `raiseLevel`，再依 `w.get().player.level` 的實際等級算 HP 上限、用 `setPlayer` 寫。反過來先寫 `hp_max` 會清掉佔位旗標，比佔位值低的真實等級就會被拒。`setPlayer` 不會自動調整 `hp`，要不要跟著改由呼叫端決定。
- `setPlayer` 行為不變，仍是整欄覆寫（寫 `level` 或 `hp_max` 時一樣會清掉佔位旗標）。

### 失敗和交易結果

Writer 方法回傳 `false` 只代表那一項沒套用；`patch` 仍會提交回呼裡的其他動作並更新修訂號，外層是 `{ ok: true, value }`。要整筆取消，就在回呼裡丟錯，`patch` 回傳 `{ ok: false, status: 'rejected', reason }`，存檔不變。

```js
const r = await save.patch((w) => {
  if (!w.addCol(-price)) throw new Error('insufficient Col'); // price 是已驗證的正整數
  w.addItem(itemId, 1, { category: 'consumable' });
});
if (r.ok) showBought(); // 只有 r.ok 才顯示購買完成
```

**自動卸下**：`removeItem`、`removeItemAt`、`removeKeyItem` 移掉最後一件同 ID 的裝備或劇情物品，或背包裡已經沒有同 ID 的物品時，指著它的裝備欄會在同一次寫入裡設成 `null`。還有同 ID 的裝備或劇情物品時不動；`addKeyItem` 把舊資料搬進 `key_items[]` 也不動，因為玩家仍持有它（但卸下後就不能再用 `equip` 裝回）。回 `false` 或整筆被拒絕時也不動。

寫回前會再檢查一次：別層的旗標、別層的 `floorNNN_world`、最上層的鍵和關鍵物品都沒有被動到，而且最後要寫的內容（含版本、修訂號）符合 `save-schema.json` 每個已定義的欄位；看不懂的擴充欄位照樣保留。不合格就整筆放棄，原本的存檔不變，`patch` 回傳 `{ ok: false, status: 'rejected', reason }`。`patch` 的回呼必須是同步函式。參數有效時，模組的方法不丟例外：存檔資料的問題回傳結果物件，儲存裝置的問題走上面的降級流程（`openSave` 收到不合法的樓層編號或 `fallback` 仍會丟出）。

## 背包分頁

`itemsByTab(doc)` 回傳 `equipment`、`consumable`、`material`、`uncategorized`、`key` 和 `crystals`。`key` 分頁是 `key_items[]`，加上 `inventory.items` 裡標了 `key_item: true`、但沒有 `category` 的舊物品。有 `category` 的物品留在原分頁（帶著 `key_item: true`，畫面可據此藏起販售、丟棄按鈕）。沒有 `key_item` 欄位也沒有 `category` 的舊物品放在「未分類」，模組不猜分類。同一 ID 可能分成兩筆（例如舊資料和後來 `addItem` 的一筆，或一般裝備和劇情裝備），畫面要總數請用 `count()`。結晶顯示在「消耗品」分頁。

### 可裝備的劇情物品

要能裝備的劇情物品，用 `addKeyItem` 並給 `category`。例如「劇情取得、可以裝備、不能賣也不能丟的武器」：

```js
const id = 'item-fNNN-story-blade';
let equipped = false;
const r = await save.patch((w) => {
  w.addKeyItem({ item_id: id, name_zh: '…', category: 'equipment', indestructible: true }); // 已持有時回 false
  if (!w.hasKeyItem(id)) throw new Error(`${id} not granted`); // 先確認拿到受保護的物品；沒拿到就整筆不寫
  w.setFlag('flag_fNNN_story_blade_given', true);             // 再推進劇情
  equipped = w.equip('main_hand', id);                        // 裝備失敗另外處理，不影響發獎
});
if (r.ok && !equipped) { /* 例如舊資料放在 key_items[]，不能裝：告訴玩家物品已取得 */ }
```

不要用 `equip` 回 `true` 當作發獎成功：它只看背包有沒有同 ID 的裝備，一般裝備也算。

這種物品擋販售、丟棄、合成（`removeItem` 和對那一格的 `removeItemAt` 都會丟例外），只有 `removeKeyItem` 能在劇情裡移除。

要刪同名裝備中的某一把，在 `patch` 回呼裡用 `removeItemAt`：

```js
await save.patch((w) => {
  const i = w.get().inventory.items.findIndex((it) => it.item_id === 'blade-fNNN-iron' && it.durability === 100);
  if (i >= 0) w.removeItemAt(i, { item_id: 'blade-fNNN-iron' });
});
```

## 其他

- `openSave({ floor, readOnly: true })`：給截圖、自動測試和檢查工具用，永遠不寫入。
- 網址帶 `?dev=1`：略過解鎖檢查，整個 session 只讀不寫（開發、試玩用）。
- `save.isUnlocked(n)`、`isUnlocked(doc, n)`：第 n 層是否已解鎖。第 1 層永遠開放；在 `unlocked_floors` 裡，或第 n−1 層的 Boss 已經打倒，也算解鎖。要不要擋玩家進入，由各層自己決定。
- `save.onChange(cb)`：別的分頁寫入時會通知（BroadcastChannel `aincrad-save`），回傳取消函式。換層或卸載時先呼叫取消函式，再呼叫 `save.close()` 關掉模組自己開的 channel；樓層自己用 `openSave({ channel })` 傳進來的 channel，模組不會替它關。只存在記憶體的寫入不廣播。
- `openSave({ floor, adapter: localStorageAdapter() })`：改存 `localStorage['aincrad-save.main']`（例如沒有 IndexedDB 的測試環境），API 不變。不能拿舊鍵 `sao_save_state` 當主鍵。注意：localStorage 的多個鍵**不是** IndexedDB 那樣的原子交易。模組先寫隔離副本，主檔最後寫；隔離副本寫不進去（例如空間不足）時主檔不變、回報失敗，但可能留下一份多餘的隔離副本。

## 防止存檔遺失

- 第一次成功寫入後，模組會呼叫一次 `navigator.storage.persist()`。瀏覽器拒絕也照常遊玩，不會提示。
- `save.exportFile()`：下載 `.sao.json` 備份，不會改動存檔。回傳 `{ ok, filename, bytes, restorable, reason }`，`bytes` 是實際檔案的位元組數（中文一個字 3 位元組）。`restorable` 表示這一版的 `importFile` 是否接受這份檔案的大小、格式和版本（不保證別的裝置有足夠空間）。不接受時照樣下載原文讓玩家救援，但 `restorable: false`，`reason` 是 `too large`（超過 5 MB）、`newer-major`（主版本較新）或 `unusable:<原因>`（壞掉、欄位不合），備份提醒也不會因此取消。備份提醒只針對能正常載入的進度；救援檔能否匯回看 `restorable`，壞檔或新版存檔先照 `load()` 的狀態處理。
- `save.importFile(file, { confirmed: true })`：匯入 `.sao.json`（`<input type=file>` 選到的檔案）。必須先讓玩家確認。原本的存檔會移到隔離區（`quarantine-<時間>-<流水號>-<亂數>`，同一毫秒替換兩次也不會互相蓋掉），不會刪除。壞掉的檔案、超過 5 MB 的檔案，或主版本較新的存檔都會被拒絕，原存檔不變。
- `save.replace(null, { confirmed: true })`：玩家明確選擇「重新開始」時使用，舊內容同樣移到隔離區。匯入和重新開始都會把 `saved_at_iso` 換成現在的時間。
- `save.backupStatus()`：回傳 `{ rev, exported_rev, exported_at, exported_restorable, exported_reason, changed_since_export, persistent }`。`exported_restorable` 是 `true`、`false`，或 `null`（沒有匯出紀錄，或舊版紀錄沒有記錄，視為未知）。`changed_since_export` 比對的是內容本身，不只是 `rev`（匯入另一份同 `rev` 的存檔、重新開始後都會變回 `true`）；上次匯出的檔案不能匯回或未知時也算沒有備份，讓樓層在打倒 Boss、拿到關鍵物品之後決定要不要問玩家「要不要匯出一份備份？」。不要自動跳出，也不要常常問。備份提醒只針對能正常載入的進度；救援檔能否匯回看 `restorable`，壞檔或新版存檔先照 `load()` 的狀態處理。

## 測試

在 repo 根目錄執行：

```
node --test docs/shared/aincrad-save/tests/*.test.mjs
python docs/shared/aincrad-save/tests/test_save_schema.py -v
```

- `tests/save.test.mjs`：模組本身的測試（Node 18+，不需安裝套件），包括審查時提出的每個重現案例。選定的寫入樣本另以第 32 層既有的 v1.0 驗證器 `docs/demos/floor-032/save-schema.js` 複驗。
- `tests/test_save_schema.py`：用 `jsonschema`（版本鎖在 `systems/creatures/requirements.txt`）檢查 `systems/save-schema.json`。
- `tests/idb-check.html`：在瀏覽器裡測試 IndexedDB 後端，包括兩個 session 同時寫入、預設後端是 IndexedDB、真實交易在寫入後被中止、資料庫版本衝突時不讀舊鍵。
- `tests/storage-states.html`：四種儲存狀態（正常 IndexedDB、讀取出錯、提交中止、localStorage 額度用盡）的驗收，每種記錄這個 session 的結果、重新開啟後的主檔、舊鍵和隔離副本。只用測試專用的資料庫和鍵名，結束時清掉。開法同上，換成 `storage-states.html`。在 repo 根目錄執行 `python -m http.server 8000 --bind 127.0.0.1`，再開啟 `http://127.0.0.1:8000/docs/shared/aincrad-save/tests/idb-check.html`。
