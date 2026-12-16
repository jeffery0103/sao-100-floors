---
rfc_id: "RFC-XXXX"            # 編號請站長指定
title: "第 1～99 層共用存檔與分區背包（save-schema v1.1 增補）"
author: "@jeffery0103"
status: "Draft"
created: "2026-12-16"
ai_assisted: true
ai_role: "Claude Code 盤點各層存檔、撰寫草案、參考實作與測試。提案人校稿後發出。"
human_curator: "@jeffery0103"
affects:
  - "systems/save-schema.json"
  - "TECH_STACK_AND_ENGINE_MANUAL.md"
  - "docs/shared/"
  - "docs/demos/"
---

本 RFC 由 jeffery0103 的 Claude 代理撰寫，經本人校稿後發出。

# RFC-XXXX：第 1～99 層共用存檔與分區背包

**草案 v0.1**　以下都是建議，採不採用、怎麼調整由站長決定。

## 1. 動機與背景（Motivation）

[`systems/save-schema.json`](https://github.com/waterdolphinkiller/sao-100-floors/blob/cec4cb61e572bf3be74a54e08d7d4ca4f3254679/systems/save-schema.json) v1.0 已經訂好存檔格式，[技術手冊 §8.1](https://github.com/waterdolphinkiller/sao-100-floors/blob/cec4cb61e572bf3be74a54e08d7d4ca4f3254679/TECH_STACK_AND_ENGINE_MANUAL.md#L511-L513) 也規定第 1～99 層存在本機 IndexedDB。目前還缺三樣東西：

1. **共用的程式**。每層各寫各的，存在不同的鍵（見附錄 A，15 層、約 30 個鍵）。只有第 15 層照 schema 寫，存在 `localStorage['sao_save_state']`。
2. **共用的位置**。手冊寫 IndexedDB，實際能跨層讀到的只有 `sao_save_state`。
3. **寫入規則**。schema 沒說「只能改自己的部分」，也沒有「這個物品不能賣」的標記。

跨層劇情已經需要這些。例如第 21、80、94 層（[#254](https://github.com/waterdolphinkiller/sao-100-floors/issues/254)、[#22](https://github.com/waterdolphinkiller/sao-100-floors/issues/22)、[#383](https://github.com/waterdolphinkiller/sao-100-floors/issues/383)）有一條主線，第 94 層交給玩家的一支家傳笛子，要讓玩家帶回第 21 層，旗標也要跨層讀。沒有共用存檔，第 21 層讀不到第 94 層給的東西；就算讀得到，別層存檔時也可能把它蓋掉。

## 2. 具體方案（Proposal）

### 2.1 存放位置

| 項目 | 建議 |
|---|---|
| 主存檔 | IndexedDB 資料庫 `aincrad-save`、object store `saves`、鍵 `main`，值是整份存檔的 JSON 字串 |
| 為什麼用 IndexedDB | 手冊已經這樣規定；一個 `readwrite` 交易可以「讀最新、改、寫回」一次完成，兩個分頁同時存也不會互相蓋掉 |
| 舊鍵 `sao_save_state` | 共用存檔是空的時候，自動匯入一次，舊鍵不刪 |
| 過渡期 | 還沒改用共用模組的樓層會繼續寫舊鍵。共用模組每次寫入時把同一份內容鏡像到舊鍵；讀取時兩份比 `saved_at_iso`，較新的那份勝出。等所有寫舊鍵的樓層都改用模組，再停止鏡像 |
| 其他各層自己的鍵 | 不自動搬。各層要不要把舊進度搬進自己的 `floorNNN_world`，由層主決定 |
| 不在範圍內 | 語言、音量、畫質這類偏好設定，以及 `sao_player_id`。繼續照現狀 |

如果站長比較想直接沿用 `localStorage['sao_save_state']`，參考實作也附了 `localStorageAdapter()`，樓層端的 API 完全一樣，之後要換位置只改一行。

### 2.2 共用模組 `docs/shared/aincrad-save/save.js`

```js
import { openSave, getFlag, hasKeyItem } from '../../shared/aincrad-save/save.js';
const save = openSave({ floor: 80 });
const { status, doc } = await save.load();      // empty | ok | readonly | unusable
await save.patch((w) => {                       // 同步函式，在同一個交易裡執行
  w.enterFloor();
  w.setFlag('flag_f080_caravan_song_heard', true);
});
```

`patch` 拿到的不是整份存檔，而是一個只能做「本層該做的事」的寫入器：

| 可以 | 不可以 |
|---|---|
| 寫、刪本層的 `flag_fNNN_*` | 寫、刪別層的旗標 |
| 改本層的 `floorNNN_world`（本層私有狀態） | 動別層的 `floorNNN_world` |
| 加減一般物品（以 `item_id` 為單位，加一筆或扣數量） | 整個換掉 `inventory`、`items` 或 `equipped` |
| 新增關鍵物品；劇情腳本帶原因移除關鍵物品 | 販售、丟棄、毀掉關鍵物品 |
| 改共用角色欄位（等級、HP、Col、裝備欄、結晶） | |
| 記錄目前所在樓層；標記本層 Boss 已打倒（同時解鎖下一層） | 替別層標記 |

每次寫入的規則：

1. **寫之前才讀**：在交易裡讀最新的存檔，不用開機時讀的那份。
2. **只改這次要改的地方**，其他內容原樣保留，包括模組自己不認得的欄位、最上層的鍵、物品物件裡的欄位。
3. **寫回前檢查**：別層旗標、別層 `floorNNN_world`、最上層的鍵、關鍵物品都沒少、存檔仍然合格，才寫入；否則整筆放棄，原存檔不變。
4. 寫完用 `BroadcastChannel('aincrad-save')` 通知其他分頁。
5. TD、截圖、自動測試用 `openSave({ floor, readOnly: true })`，永遠不寫玩家的存檔。

### 2.3 背包分區與關鍵物品

背包分成四個分頁，跟常見動作 RPG 的分頁背包一樣：

| 分頁 | 存在哪裡 | 規則 |
|---|---|---|
| 裝備 | `inventory.items[]`，`category: "equipment"` | 照現有耐久、強化規則 |
| 消耗品 | `inventory.items[]`，`category: "consumable"`；結晶仍在 `inventory.crystals`，介面放在這一頁 | 一般物品 |
| 素材 | `inventory.items[]`，`category: "material"` | 一般物品 |
| **關鍵物品** | **最上層的 `key_items[]`**（獨立儲存區） | 見下 |

分類對應 [`systems/items/README.md`](https://github.com/waterdolphinkiller/sao-100-floors/blob/cec4cb61e572bf3be74a54e08d7d4ca4f3254679/systems/items/README.md) 列的分類（weapons、armor 歸裝備；crystals、consumables 歸消耗品；materials 歸素材）。沒有 `category` 的舊物品放在「未分類」，不影響讀寫。

**關鍵物品**（劇情信物，例如家傳笛子）：

- 不能賣、不能丟、不能交易、不能毀掉、不會被合成吃掉、不會因為陣亡或耐久歸零消失。介面上關鍵物品分頁沒有這些按鈕，商店的販售清單也不列出。
- 每個 `item_id` 只有一個，`qty` 固定 1。已經有了就不再加，避免兩層都發同一件信物時重複。
- 只有劇情腳本可以移除（例如交給 NPC），而且要帶原因，會記在 `save_meta.key_item_log`。之後劇情也可以再交還。
- 每筆可以帶 `name_zh`、`name_en`，讓不認得這件物品的樓層也能在背包裡顯示名字。
- 放在最上層而不是 `inventory` 裡面，是因為目前有寫法會整個重建 `inventory`（見 §3.2）。放在外面，舊寫法也碰不到。
- 過渡期如果關鍵物品還在 `inventory.items` 裡，`hasKeyItem()` 一樣算有；`addKeyItem()` 會把它搬進 `key_items`。

哪些物品算關鍵物品，由發出它的樓層決定。要不要在物品文件加一個 `key_item: true` 標記，列在開放問題。

### 2.4 跨層旗標 `world_flags` 命名

- 格式 `flag_fNNN_<小寫底線>`，`NNN` 是三位數樓層，例如 `flag_f003_elfwar_side_dark`、`flag_f021_soran_tune_heard`。目前 upstream 裡實際用到的旗標都已經符合。
- 每層只寫自己的 `flag_fNNN_*`，可以讀任何一層的。
- 值只能是 boolean、string、有限數字，不能是 null 或物件（v1.0 原本就這樣規定）。
- 沒寫等於 `false`。`""`、`0`、`false` 都是合法值，不能當成「沒有」而刪掉。
- 本層私有、不跨層的狀態放 `floorNNN_world`（沿用第 15 層 `floor015_world` 的寫法），不要塞進 `world_flags`。

### 2.5 誰建立新存檔、預設值

- 沒有存檔時，**第一個要寫入的樓層**由模組建立，只讀不寫的樓層不建。
- 玩家欄位用佔位值，取自現有規範：
  - `handle`：`sao_player_id`，沒有就 `"PLAYER"`。
  - `level`：該層所在幕 `player_level_range` 的下限（[`progression-curve.yaml`](https://github.com/waterdolphinkiller/sao-100-floors/blob/cec4cb61e572bf3be74a54e08d7d4ca4f3254679/systems/progression-curve.yaml)），例如第 21 層 34、第 80 層 94。
  - `hp`、`hp_max`：[`CORE_MECHANICS_SPEC.md` §2](https://github.com/waterdolphinkiller/sao-100-floors/blob/cec4cb61e572bf3be74a54e08d7d4ca4f3254679/systems/CORE_MECHANICS_SPEC.md) 的 `HP_Max(Lv)`。
  - `exp`、`col` 0，`cursor_color` `"Green"`，裝備全空，`unlocked_floors` 只有第 1 層（解鎖只靠打倒 Boss，見 §2.11）。
- 同時寫 `save_meta.placeholder_player: true`，表示這些是佔位值。之後有等級系統的樓層可以覆蓋，覆蓋等級或 HP 上限時模組會把它改成 `false`。

### 2.6 存檔壞掉或版本不對

| 狀況 | 模組怎麼做 |
|---|---|
| JSON 解析失敗、缺必填欄位、`schema_version` 不是 `數字.數字` | `status: "unusable"`。讀取回傳 `null`，寫入一律拒絕，原內容不動。樓層照「沒有存檔」的路線在記憶體裡跑，並提示玩家 |
| 較新的次版本（例如讀到 `1.3`） | 照常讀寫，不認得的欄位保留，版本字串只升不降 |
| 較新的主版本（例如 `2.0`） | `status: "readonly"`，可以讀，不寫 |
| 玩家選擇「重新開始」或「匯入 `.sao.json`」 | `save.replace(…, { confirmed: true })`，舊內容移到同一個 store 的 `quarantine-<時間>` 鍵，不刪 |

模組不會自己決定把壞掉的存檔清掉，一定要玩家確認。

### 2.7 防止存檔遺失

所有樓層都在同一個網站來源（`waterdolphinkiller.github.io`）底下，存檔也只有一份。玩家清除這個網站的資料，或換一台裝置，第 1～99 層的進度會一起不見。同一個來源底下也有站長其他的 GitHub Pages 專案，會共用儲存空間、一起被清，那些頁面的程式也讀得到這份存檔；以後如果網站換成自訂網域，舊存檔在新網址也讀不到。這些都是匯出／匯入（第 2 點）重要的原因。以下三點都是建議：

1. **請求持久儲存**：模組在第一次成功寫入後呼叫一次 `navigator.storage.persist()`（瀏覽器有這個函式才呼叫）。被拒絕就照常玩，不提示，也不再問。
   - 依 [MDN〈StorageManager: persist()〉](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist)：這個 API 只在 HTTPS 下可用，各主要瀏覽器自 2021 年 12 月起都支援。瀏覽器可以不接受這個請求。
   - 依 [MDN〈Storage quotas and eviction criteria〉](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)：
     - Chrome、Edge、Safari 依玩家跟網站的互動紀錄自動決定，不會跳出詢問；Firefox 會跳出視窗問玩家。
     - 沒有持久儲存時，空間不足的話，瀏覽器會整個清掉最久沒用的網站的資料；有持久儲存就不會被這樣清。
     - 持久儲存擋不住玩家自己在瀏覽器設定裡清除資料。
     - Safari 在開啟防跨網站追蹤時，如果最近七天有用 Safari 的日子裡都沒有在這個網站點擊或觸控，用程式寫入的資料會被刪除。
   - 所以這一點只能降低被瀏覽器自動清掉的機會，真正的保險是第 2 點。
2. **匯出／匯入**：模組提供 `save.exportFile()`，下載一個 `.sao.json`；匯入沿用 §2.6 的 `save.replace(…, { confirmed: true })`，舊內容移到隔離區。手冊已經寫了第 1～99 層要支援匯出／匯入 `.sao.json`（[§8.1 第 513 行](https://github.com/waterdolphinkiller/sao-100-floors/blob/d8af131a425a7474da801b14fa3c8958fb2a768a/TECH_STACK_AND_ENGINE_MANUAL.md#L513)），第 100 層的水晶碑也用它（[第 528 行](https://github.com/waterdolphinkiller/sao-100-floors/blob/d8af131a425a7474da801b14fa3c8958fb2a768a/TECH_STACK_AND_ENGINE_MANUAL.md#L528)）。匯出入口建議放在共用選單裡。
3. **提醒備份（選用）**：完成重要進度後（打倒 Boss、拿到關鍵物品），樓層可以問玩家「要不要匯出一份備份？」。不要自動跳、不要常常跳，要不要做、什麼時候問，由各層層主決定。

這三點都不需要伺服器，符合[手冊 §0 第 1 條](https://github.com/waterdolphinkiller/sao-100-floors/blob/d8af131a425a7474da801b14fa3c8958fb2a768a/TECH_STACK_AND_ENGINE_MANUAL.md#L11-L13)。自動雲端同步需要伺服器，見 §5 第 11 題，本 RFC 先不做。

### 2.8 單機前提

- 第 1～99 層是單人本機遊戲（[手冊 §0 第 1 條](https://github.com/waterdolphinkiller/sao-100-floors/blob/d8af131a425a7474da801b14fa3c8958fb2a768a/TECH_STACK_AND_ENGINE_MANUAL.md#L11-L13)「單機與聯機邊界鐵律」，另見 §2 L10、§8.1），這份規格不防作弊。玩家自己改存檔、改旗標、改關鍵物品，都可以接受。
- 檢查和拒絕寫入是為了**防止樓層之間不小心互相蓋掉**，不是防玩家。
- 第 100 層的線上同步不在這份 RFC 範圍內。
- 第 1～99 層的存檔玩家可以自己改（例如把攻擊、攻速改成任意數值），所以第 100 層的線上部分**不能信任本機存檔裡的任何數值**。[手冊 §8.2](https://github.com/waterdolphinkiller/sao-100-floors/blob/d8af131a425a7474da801b14fa3c8958fb2a768a/TECH_STACK_AND_ENGINE_MANUAL.md#L519-L528) 的同步包只有短 ID、座標、朝向、武器與披風外觀、動作狀態碼和時間戳，不帶任何數值（[第 526 行](https://github.com/waterdolphinkiller/sao-100-floors/blob/d8af131a425a7474da801b14fa3c8958fb2a768a/TECH_STACK_AND_ENGINE_MANUAL.md#L526)），玩家改不到別人的數值。
- §8.2 第 4 項「榮耀水晶碑」用本機 `.sao.json` 校驗通關（[第 528 行](https://github.com/waterdolphinkiller/sao-100-floors/blob/d8af131a425a7474da801b14fa3c8958fb2a768a/TECH_STACK_AND_ENGINE_MANUAL.md#L528)），依上一點，這相當於「玩家自行申報」。
- 第 100 層怎麼兼顧公平，另開討論：[#387](https://github.com/waterdolphinkiller/sao-100-floors/issues/387)

### 2.9 schema v1.1：只加選填欄位

完整檔案見 `schema/save-schema-v1.1.proposed.json`。所有新增都是選填，所以：

- 每一份 v1.0 存檔仍然合格。
- 帶了 v1.1 欄位的存檔，仍然通過 v1.0 的驗證器（v1.0 沒有寫 `additionalProperties: false`）。參考實作的測試也用第 32 層自帶的 v1.0 驗證器驗過輸出。
- 因此建議模組暫時繼續寫 `"schema_version": "1.0"`，等站長宣布 1.1 再改。目前至少有一份 v1.0 驗證器只接受 `"1.0"`。

| 新增 | 位置 | 說明 |
|---|---|---|
| `category` | `inventory.items[]` | `equipment` / `consumable` / `material` |
| `name_zh`、`name_en` | `inventory.items[]`、`key_items[]` | 顯示用，沿用手冊的雙語鍵 |
| `key_items[]` | 最上層 | `item_id`、`qty: 1`、`from_floor`、`obtained_at_iso`、名稱 |
| `floorNNN_world` | 最上層（`patternProperties`） | 各層私有狀態 |
| `save_meta` | 最上層 | `rev`、`created_by`、`written_by`、`placeholder_player`、`migrated_from`、`key_item_log` |
| `propertyNames` 規則 | `world_flags` | `^flag_f[0-9]{3}_[a-z0-9_]+$` |

### 2.10 參考實作與測試

草案附了可以直接執行的參考實作（約 430 行，沒有相依套件）：

- `docs/shared/aincrad-save/save.js`、`README.md`
- `test/roundtrip.test.mjs`（Node 內建測試，16 項）：混合多層資料的測試存檔寫兩個旗標後，深層比對只有允許的路徑改變；寫別層旗標被拒、原存檔一個位元組都不變；新建存檔的佔位值；關鍵物品不重複、不能賣不能丟、只有劇情能移除；舊寫法重建 `inventory` 時關鍵物品仍然保住；舊鍵匯入；壞檔不覆寫；版本處理；唯讀模式；只請求一次持久儲存；`exportFile()` 匯出的檔案可以原樣匯回；打倒 Boss 解鎖下一層、`isUnlocked()` 查詢、直接開網址跳層不會被當成已解鎖；`?dev=1` 略過檢查且不寫存檔。
- `test/browser/idb.html`：在瀏覽器裡測 IndexedDB 後端，包括兩個樓層同時寫入都保留。

### 2.11 樓層進度與解鎖

使用 save-schema 現有的 `progression`（`current_floor`、`unlocked_floors`、`cleared_bosses`），不新增欄位。以下是建議：

1. **打倒 Boss 時寫入**：依 [CORE_MECHANICS_SPEC §5 第 91 行](https://github.com/waterdolphinkiller/sao-100-floors/blob/d8af131a425a7474da801b14fa3c8958fb2a768a/systems/CORE_MECHANICS_SPEC.md#L91)「擊破第 N 層守層 Boss → 自動解鎖第 `N+1` 層轉移門並寫入 `progression.unlocked_floors`」，共用模組的 `clearBoss()` 會把本層加進 `cleared_bosses`，並把下一層加進 `unlocked_floors`。只有 Boss 所在的樓層能寫，寫入器沒有替別層標記的方法。
2. **提供查詢**：`save.isUnlocked(n)` 回傳第 n 層是否已解鎖（第 1 層永遠開放；或 `unlocked_floors` 有 n；或 `cleared_bosses` 有 n−1）。要不要因此擋住玩家進入，由各層自己決定；要擋的層，請先查 `isUnlocked()` 再呼叫 `enterFloor()`。建立新存檔和 `enterFloor()` 都不會解鎖樓層，只有 `clearBoss()` 會。
   - 開發和試玩時，網址可以帶 `?dev=1` 略過檢查。這時整個 session 只讀不寫，不會改到也不會新建玩家的存檔。
3. **能做到和做不到的**：這只能防止玩家不小心跳層，擋不住自己改存檔的人。第 1～99 層改存檔本來就可以接受（§2.8）；會影響第 100 層和榮耀碑的部分，在 [#387](https://github.com/waterdolphinkiller/sao-100-floors/issues/387) 討論。

## 3. 影響範圍（Impact）

### 3.1 對各樓層

- **不強制**。沒接模組的樓層照舊運作。
- 想讓物品或旗標跨層的樓層，接模組即可；只讀別層旗標的樓層，用 `load()` 和 `getFlag()` 就好。
- [共用選單說明](https://github.com/waterdolphinkiller/sao-100-floors/blob/cec4cb61e572bf3be74a54e08d7d4ca4f3254679/docs/shared/aincrad-ui/README.md)目前寫「存檔由樓層自行處理」。採用後建議改成「跨層的存檔透過 `aincrad-save`」。
- 背包頁照 [#355](https://github.com/waterdolphinkiller/sao-100-floors/issues/355) 的分層：共用介面透過 `aincrad-save` 讀存檔，負責畫出背包；各樓層透過接口登記自己物品的顯示資料（圖示、說明），接口另案提出。別層沒有登記的物品，至少顯示存檔裡的 `name_zh`／`name_en`。[RFC-0004](https://github.com/waterdolphinkiller/sao-100-floors/blob/cec4cb61e572bf3be74a54e08d7d4ca4f3254679/rfcs/0004-unified-desktop-input.md) 已經定義了 `ui.inventory`（B）和 `ui.back`（Esc）。
- 手冊 §8.1 建議補一段寫入規則（§2.2 的 1～3 點）和存放位置。
- 草案中的 [RFC-0005 共用系統清單](https://github.com/waterdolphinkiller/sao-100-floors/pull/364)有一列 S06 存檔；如果採用，那一列可以指向這份規格。

### 3.2 相容性備註：第 15 層

第 15 層是目前唯一照 schema 存檔的樓層，所以也是過渡期最需要對齊的地方。

- [`world-data.js` 第 652 行](https://github.com/waterdolphinkiller/sao-100-floors/blob/cec4cb61e572bf3be74a54e08d7d4ca4f3254679/docs/demos/floor-015/world-data.js#L652)存檔時用本層狀態重建整個 `inventory`，所以別層放進 `items` 的物品和 `equipped` 會被換掉。第 669 行的 `world_flags` 有合併，沒有這個問題；[`game.js` 第 2218 行](https://github.com/waterdolphinkiller/sao-100-floors/blob/cec4cb61e572bf3be74a54e08d7d4ca4f3254679/docs/demos/floor-015/game.js#L2218)也只在沒有背包時才建。
- 實際案例見 [#376](https://github.com/waterdolphinkiller/sao-100-floors/issues/376)：在第 15 層正常換裝時，本層重建背包的存檔流程會改寫共用的等級、Col 和背包，別層放進來的物品也不見了。
- 這在只有一層存檔時完全合理。跨層之後才需要調整：只增減本層物品，不整個重建。
- 在第 15 層調整之前，本 RFC 的關鍵物品放在最上層 `key_items`，不受影響（測試裡有模擬這個寫法）；一般物品仍會被重建。
- 要怎麼改、什麼時候改，由第 15 層層主決定。改用模組的話，大約是把 `persistState()` 的讀寫換成一次 `patch()`。

### 3.3 向下相容

- 既有存檔不用轉換。
- 舊鍵 `sao_save_state` 不刪；過渡期兩邊都有完整副本。
- schema 只加選填欄位。

## 4. 替代方案（Alternatives Considered）

| 方案 | 為什麼沒選 |
|---|---|
| 物品加一個 `key_item: true` 欄位，仍放在 `inventory.items` | 不認得這個欄位的樓層照樣會賣掉；整個重建 `inventory` 的寫法也會把它清掉 |
| 關鍵物品放 `inventory.key_items` | 語意比較整齊，但同樣會被整個重建 `inventory` 的寫法清掉。如果第 15 層調整後，站長偏好這個位置，參考實作改兩處即可 |
| 各層自己維護一份「不能賣」清單 | 其他樓層不知道清單，照樣能賣 |
| 繼續用 `localStorage['sao_save_state']` | 簡單，也已經有人在用；但沒有交易，兩個分頁同時存會互相蓋掉，也和手冊的 IndexedDB 不一致。參考實作保留這個選項 |
| 每層一個鍵，跨層時互相去讀 | 每層都要知道別層的鍵和格式，沒辦法擴充到 99 層 |
| 每層的私有狀態放 `floors.fNNN` | 比較整齊，但第 15 層已經用 `floor015_world`，沿用比較省事 |

## 5. 開放問題（Open Questions）

1. 存放位置用 IndexedDB（§2.1）還是沿用 `localStorage['sao_save_state']`？
2. 關鍵物品放最上層 `key_items` 還是 `inventory.key_items`？
3. 要不要在物品文件（`templates/item-template.md`）加 `key_item: true`，讓層主寫物品時就標好？
4. 消耗品、素材是不是任何樓層的商店都可以收購？價格從哪裡來？（本 RFC 只規定關鍵物品不能賣）
5. 沒有 `category` 的舊物品，介面上放「未分類」還是由模組猜？
6. 存檔佔位值要不要等 [#315 角色數值 RFC](https://github.com/waterdolphinkiller/sao-100-floors/issues/315) 定案後再對齊？
7. `schema_version` 什麼時候改成 `"1.1"`？
8. 過渡期的鏡像要維持到什麼時候？
9. 硬核一命模式「封存存檔」時，關鍵物品是否另外處理？（本 RFC 預設跟整份存檔一起封存）
10. 第 100 層怎麼兼顧公平，另開討論：[#387](https://github.com/waterdolphinkiller/sao-100-floors/issues/387)
11. 要不要提供**選用的雲端備份**？構想是：不登入時，第 1～99 層照樣可以完全離線玩；登入只是多了自動備份和跨裝置同步。要先釐清的事：
    - 伺服器由誰架設、誰付費、誰長期維護。
    - 帳號和個人資料由誰保管。
    - [手冊 §0 第 1 條](https://github.com/waterdolphinkiller/sao-100-floors/blob/d8af131a425a7474da801b14fa3c8958fb2a768a/TECH_STACK_AND_ENGINE_MANUAL.md#L11-L13)禁止第 1～99 層引入後端伺服器依賴，選用的備份算不算，需要站長判斷。
    - 雲端備份只解決誤刪和換裝置，擋不住作弊：玩家仍然可以改完存檔再上傳。

    本 RFC 傾向先做 §2.7 那三點不需要伺服器的做法（持久儲存、匯出／匯入、提醒備份）。

## 附錄 A：upstream 目前的存檔鍵（`cec4cb6`，`docs/demos`、`docs/shared`）

| 樓層 | 位置 | 存什麼 |
|---|---|---|
| 共用登入 | `localStorage` `sao_player_id` | 玩家 ID |
| 001 | `sao_f001_weapon`、`f001.palette.v1`、`f001.practice.v1` | 武器選擇、快捷列、練習紀錄 |
| 007 | `f007_bag_v1`、`f007_life_v1` | 本層背包、生活技能 |
| 015 | **`sao_save_state`**、`sao_f015_lang`、`f015.ui.prefs.v1` | **schema v1.0 整份存檔**（另加 `floor015_world`）、語言、介面 |
| 016 | `sao_floor016_save` | 自有格式（旗標、任務、Col） |
| 020 | `sao-floor020-save-v1` | 自有格式（2D／3D 共用） |
| 028 | `f028-craft-v1` | 素材與武器 |
| 030 | `sao_floor030_save` | 自有格式 |
| 032 | IndexedDB `vale032.market`（舊鍵 `vale032.market.v1`） | 自有存檔；另附 v1.0 驗證器 `save-schema.js` |
| 040 | `aincrad.f040.hunt.v1`、`aincrad.f040.training.1` | 狩獵、練習 |
| 041 | `floor041.mio.v1` | 本層進度 |
| 047 | `sao_f47_v2_save`（舊 `sao47-expansion-v1`）、`sao_f47_v2_save_boss`、`sao_f47_v2_save_audio` | 擴充進度、Boss 紀錄、音效 |
| 049 | `f049_save`、`f049_lang` | 進度、語言 |
| 055 | `sao055-expansion-v1`、`sao055-boss-ironlord`、`sao-audio-<樓層>` | 擴充、Boss 紀錄、音效 |
| 056 | `sao56-expansion-v1`、`sao56-boss-record`、`sao-audio-<樓層>` | 擴充、Boss 紀錄、音效 |
| 060 | 前綴 `demo060.v04.` | 進度、設定 |

盤點方式：`git grep -n "localStorage\|indexedDB" upstream/main -- docs/demos docs/shared`，再逐檔確認鍵名。只列出實際讀寫的鍵，偏好設定也列進來方便對照，但不在本 RFC 範圍。
