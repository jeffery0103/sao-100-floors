# aincrad-save（草案）

第 1～99 層共用的存檔與背包模組，搭配 RFC〈共用存檔與分區背包〉。純 ES module，沒有相依套件。

## 最小用法

```js
import { openSave, getFlag, hasKeyItem, itemsByTab } from '../../shared/aincrad-save/save.js';

const save = openSave({ floor: 80 });          // 預設 IndexedDB `aincrad-save` / `saves` / `main`
const { status, doc } = await save.load();     // status: empty | ok | readonly | unusable
if (getFlag(doc, 'flag_f021_soran_tune_heard') === true) { /* 給提示 */ }

await save.patch((w) => {                      // 同步函式；在同一個交易裡讀最新、改、寫回
  w.enterFloor();
  w.setFlag('flag_f080_caravan_song_heard', true);
  if (!w.hasKeyItem('item-f021-soran-heirloom-flute'))
    w.addKeyItem({ item_id: 'item-f021-soran-heirloom-flute', name_zh: '…', name_en: '…' });
});
```

## Writer 可以做的事

| 方法 | 說明 |
|---|---|
| `setFlag(name, v)`、`clearFlag(name)` | 只收本層 `flag_fNNN_*`；值只能是 boolean、string、有限數字 |
| `world()`、`setWorld(obj)` | 本層私有狀態 `floorNNN_world` |
| `addItem(id, qty, {category, name_zh, name_en, durability, …})`、`removeItem(id, qty)`、`count(id)` | 一般物品（裝備、消耗品、素材）；關鍵物品一律拒絕 |
| `addKeyItem({item_id, name_zh, name_en})`、`hasKeyItem(id)` | 關鍵物品，已有就不加 |
| `removeKeyItem(id, {reason})` | 只給劇情腳本，必須寫原因，會記在 `save_meta.key_item_log` |
| `equip(slot, id)`、`addCrystals(kind, n)`、`setPlayer(partial)` | 共用角色欄位 |
| `enterFloor()`、`clearBoss()` | 只對本層。`enterFloor()` 只記錄目前所在樓層，不解鎖；只有 `clearBoss()` 會解鎖下一層 |

寫回前會再檢查一次：別層的旗標、別層的 `floorNNN_world`、最上層的鍵、關鍵物品都沒有被動到，存檔仍然合格。不合格就整筆放棄，原存檔不變。

## 其他

- `openSave({ floor, readOnly: true })`：TD、截圖、自動測試用，永遠不寫。
- `openSave({ floor, adapter: localStorageAdapter() })`：若決定沿用 `localStorage['sao_save_state']`。
- `save.replace(null | rawJson, { confirmed: true })`：玩家明確選擇「重新開始」或「匯入 .sao.json」，舊內容移到隔離區。
- `save.exportFile()`：下載 `.sao.json` 備份；匯入用上面的 `replace(text, { confirmed: true })`。第一次成功寫入後，模組會呼叫一次 `navigator.storage.persist()`。
- `save.isUnlocked(n)`、`isUnlocked(doc, n)`：第 n 層是否已解鎖（第 1 層、`unlocked_floors`，或第 n−1 層 Boss 已打倒）。要不要擋玩家進入由各層決定；writer 的 `clearBoss()` 只標記本層 Boss，並解鎖下一層。
- 網址帶 `?dev=1`：略過解鎖檢查，整個 session 只讀不寫（開發、試玩用）。
- `save.onChange(cb)`：別的分頁寫入時通知（BroadcastChannel `aincrad-save`）。

## 測試

```
npm test
```

`F032_VALIDATOR=<上游 docs/demos/floor-032/save-schema.js 的路徑> npm test` 會另外用第 32 層的 v1.0 驗證器驗一次輸出。`test/browser/idb.html` 用本機伺服器開啟，在瀏覽器裡測 IndexedDB 後端（含兩個 session 同時寫入）。
