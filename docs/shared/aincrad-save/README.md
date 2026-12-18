# aincrad-save：共用存檔與分區背包

第 1～99 層共用的存檔與背包模組，依 [#386](https://github.com/waterdolphinkiller/sao-100-floors/issues/386) 的結論實作。純 ES module，沒有相依套件，瀏覽器和 Node 18+ 都能跑。存檔格式是 [`systems/save-schema.json`](../../../systems/save-schema.json) v1.0 加上選填欄位；等 #315 的欄位就緒後，再統一升到 v1.1。

- 存放在 IndexedDB：資料庫 `aincrad-save`，store `saves`，鍵 `main`。IndexedDB 開不了（例如部分私密模式）時改存 `localStorage`；連 `localStorage` 都不能用，就只存在記憶體裡，遊戲照玩但關掉分頁就沒了。`save.backend()` 回報實際用的是哪一種。
- 過渡期：共用存檔是空的時，一次性匯入舊鍵 `localStorage['sao_save_state']`；之後每次寫入都同步一份回舊鍵。舊鍵比共用存檔新時（第 15 層還直接寫舊鍵），以共用存檔為底合併，只採用第 15 層會寫的部分（角色數值、`inventory`、進度、`flag_f015_*`、`floor015_world`）；關鍵物品、別層的旗標和 `floorNNN_world` 不會被舊快照蓋掉。
- 停止同步：第 15 層改用本模組、實機驗證過後，由站長把 `save.js` 的 `LEGACY_MIRROR` 改成 `false`，全站一起停止同步和回讀。
- `schema_version` 在站長宣布改版前一律寫 `"1.0"`。讀到較新的次版本（例如 `"1.3"`）時保留原字串，讀到較新的主版本時只讀不寫。

各層原本的本地鍵怎麼對應到共用存檔，見 [MIGRATION.md](MIGRATION.md)。

## 最小用法

```js
import { openSave, getFlag, hasKeyItem, itemsByTab } from '../../shared/aincrad-save/save.js';

const save = openSave({ floor: 80 });
const { status, doc } = await save.load();     // status：empty | ok | readonly | unusable
if (getFlag(doc, 'flag_f021_soran_tune_heard') === true) { /* 給提示 */ }

const r = await save.patch((w) => {            // 同步函式；在同一個交易裡讀最新、修改、寫回
  w.enterFloor();
  w.setFlag('flag_f080_caravan_song_heard', true);
  if (!w.hasKeyItem('item-f021-soran-heirloom-flute'))
    w.addKeyItem({ item_id: 'item-f021-soran-heirloom-flute', name_zh: '…', name_en: '…' });
});
// r.ok === false 時沒有寫入：r.status 是 readonly、unusable 或 rejected（寫了不該寫的、驗證不過），原因在 r.reason

addEventListener('pagehide', () => save.close()); // 樓層卸載時關掉 BroadcastChannel
```

## Writer 可以做的事

| 方法 | 說明 |
|---|---|
| `setFlag(name, v)`、`clearFlag(name)` | 只接受本層的 `flag_fNNN_*`；值只能是 boolean、string 或有限數字 |
| `world()`、`setWorld(obj)` | 本層的私有狀態 `floorNNN_world` |
| `addItem(id, qty, {category, name_zh, name_en, durability, indestructible, …})`、`removeItem(id, qty)`、`count(id)` | 一般物品（裝備、消耗品、素材）。關鍵物品一律拒絕（在 `key_items[]` 裡、或標了 `key_item: true` 的物品，不能賣、丟、拿去合成）；`indestructible: true` 只表示沒有耐久，照樣可以用掉、賣掉 |
| `addKeyItem({item_id, name_zh, name_en})`、`hasKeyItem(id)` | 關鍵物品，放在最上層的 `key_items[]`；已經有就不重複加 |
| `removeKeyItem(id, {reason})` | 只給劇情腳本用，必須寫原因，會記在 `save_meta.key_item_log` |
| `equip(slot, id)`、`addCrystals(kind, n)`、`setPlayer(partial)` | 共用的角色欄位 |
| `enterFloor()`、`clearBoss()` | 只作用在本層。`enterFloor()` 只記錄目前所在樓層，不會解鎖；只有 `clearBoss()` 會解鎖下一層 |

寫回前會再檢查一次：別層的旗標、別層的 `floorNNN_world`、最上層的鍵和關鍵物品都沒有被動到，而且存檔仍然合格。不合格就整筆放棄，原本的存檔不變，`patch` 回傳 `{ ok: false, status: 'rejected', reason }`，不丟例外。只有儲存裝置本身出錯（例如空間不足）才會丟出例外。

## 背包分頁

`itemsByTab(doc)` 回傳 `equipment`、`consumable`、`material`、`uncategorized`、`key` 和 `crystals`。沒有 `category` 的舊物品放在「未分類」，模組不猜分類。結晶顯示在「消耗品」分頁。

## 其他

- `openSave({ floor, readOnly: true })`：給 TD、截圖和自動測試用，永遠不寫入。
- 網址帶 `?dev=1`：略過解鎖檢查，整個 session 只讀不寫（開發、試玩用）。
- `save.isUnlocked(n)`、`isUnlocked(doc, n)`：第 n 層是否已解鎖。第 1 層永遠開放；在 `unlocked_floors` 裡，或第 n−1 層的 Boss 已經打倒，也算解鎖。要不要擋玩家進入，由各層自己決定。
- `save.onChange(cb)`：別的分頁寫入時會通知（BroadcastChannel `aincrad-save`）。`save.close()` 關掉模組自己開的 channel。
- `openSave({ floor, adapter: localStorageAdapter() })`：改用 `localStorage['sao_save_state']` 存放，API 不變。

## 防止存檔遺失

- 第一次成功寫入後，模組會呼叫一次 `navigator.storage.persist()`。瀏覽器拒絕也照常遊玩，不會提示。
- `save.exportFile()`：下載 `.sao.json` 備份，不會改動存檔。
- `save.importFile(file, { confirmed: true })`：匯入 `.sao.json`（`<input type=file>` 選到的檔案）。必須先讓玩家確認。原本的存檔會移到隔離區（`quarantine-<時間>`），不會刪除。壞掉的檔案、超過 5 MB 的檔案，或主版本較新的存檔都會被拒絕，原存檔不變。
- `save.replace(null, { confirmed: true })`：玩家明確選擇「重新開始」時使用，舊內容同樣移到隔離區。匯入和重新開始都會把 `saved_at_iso` 換成現在的時間，舊鍵裡較晚的時間不會把它蓋回去。
- `save.backupStatus()`：回傳 `{ rev, exported_rev, exported_at, changed_since_export }`，讓樓層在打倒 Boss、拿到關鍵物品之後決定要不要問玩家「要不要匯出一份備份？」。不要自動跳出，也不要常常問。

## 測試

在 repo 根目錄執行：

```
node --test scripts/test_aincrad_save.mjs
python scripts/test_save_schema.py -v
```

- `scripts/test_aincrad_save.mjs`：模組本身的測試（Node 18+，不需安裝套件）。每份寫出的存檔，也會用第 32 層既有的 v1.0 驗證器 `docs/demos/floor-032/save-schema.js` 再驗一次。
- `scripts/test_save_schema.py`：用 `jsonschema`（版本鎖在 `systems/creatures/requirements.txt`）檢查 `systems/save-schema.json`。
- `scripts/aincrad-save-idb-check.html`：在瀏覽器裡測試 IndexedDB 後端，包括兩個 session 同時寫入、預設後端是 IndexedDB。在 repo 根目錄執行 `python -m http.server 8000 --bind 127.0.0.1`，再開啟 `http://127.0.0.1:8000/scripts/aincrad-save-idb-check.html`。
