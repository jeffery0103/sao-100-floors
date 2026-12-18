# 各層本地鍵對照表

各樓層目前存在瀏覽器裡的鍵，對應到共用存檔的哪裡；或者應該繼續留在本地。盤點基準是 upstream `0637add`（2026-12-17）。

**這份只是對照，本 PR 沒有改任何樓層的程式。** 要不要改、什麼時候改，由各層層主決定。改的時候：

- 每層只寫自己的 `flag_fNNN_*` 和 `floorNNN_world`；共用欄位透過 writer 修改（見 [README.md](README.md)）。
- 舊鍵可以先保留。共用存檔還沒有資料時，從舊鍵讀一次並寫進共用存檔；確認可以正常遊玩後，再由層主決定何時停用舊鍵。
- 偏好設定（語言、音量、畫質、按鍵）、單層的最佳紀錄和 sessionStorage 的暫存狀態，都留在本地，不搬進共用存檔。
- 打倒 Boss 時呼叫 `clearBoss()`，只有它會寫入 `cleared_bosses` 並解鎖下一層。

`floorNNN_world` 裡的欄位名稱只是建議，由層主自己決定。

## 全站共用

| 鍵 | 用途 | 對應 |
|---|---|---|
| `sao_player_id` | 登入畫面的玩家名稱（`docs/shared/link-start-login.js`） | 建立新存檔時帶入 `player.handle`。登入畫面繼續用這個鍵當預設值 |
| `sao_ui_sfx` | 網站介面音效開關（`docs/app.js`） | 留在本地 |
| `sao_save_state` | 舊的共用存檔，目前只有第 15 層讀寫 | 模組會一次性匯入，過渡期每次寫入都同步回這個鍵，見下方「第 15 層」 |

## 第 1 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f001.journey.v1` | 偏好設定，加上 `visited[]` 和 `quest` | 偏好留在本地；`visited` → `floor001_world.visited`；`quest` → `floor001_world.quest` 或本層旗標 |
| `sao_f001_weapon` | 鐵匠選的武器（城鎮帶到 Boss 戰） | `inventory.equipped.main_hand`，物品放 `inventory.items`（`category: equipment`） |
| `f001.palette.v1` | 劍技按鍵配置，第 32 層也會讀 | 留在本地 |
| `f001.practice.v1` | 劍技練習最佳分數 | 留在本地 |
| `f001.return`（session） | 從 Boss 戰返回的位置 | 留在 session |

Boss 戰勝利目前沒有存下來，可以在勝利畫面呼叫 `clearBoss()`。

## 第 7 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f007_bag_v1` | 背包（字串陣列） | `pass_vip_beach`、`quest_sealed_ledger` → `key_items[]`；`spice_heat_resistant` → `inventory.items`（`consumable`）；`la_wyrm_reverse_scale` → `inventory.items`（`material`）並記入 `progression.last_attack_bonuses` |
| `f007_life_v1` | 料理、釣魚熟練度和圖鑑 | `floor007_world.life` |

背包裡有 `la_wyrm_reverse_scale` 就表示 Boss 已打倒，遷移時可以據此補 `clearBoss()`。

## 第 15 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_save_state` | 舊的共用存檔，含 `floor015_world` 和 `flag_f015_*` | 改用模組的 writer：旗標用 `setFlag`，本層狀態用 `setWorld`，Boss 用 `clearBoss()` |
| `f015.ui.prefs.v1`、`sao_f015_lang` | 偏好、語言 | 留在本地 |

第 15 層寫入時會依本層狀態重建 `player` 的等級、經驗、HP、Col，以及整個 `inventory`（只保留 `crystals`），並把 `schema_version` 寫成 `"1.0"`、`current_floor` 寫成 15（`world-data.js` 的存檔函式）。這就是 [#376](https://github.com/waterdolphinkiller/sao-100-floors/issues/376) 提到的覆蓋情形。過渡期間：

- 關鍵物品放在最上層的 `key_items[]`，第 15 層重建 `inventory` 時不會動到。
- 模組讀到第 15 層較新的寫入時，會以共用存檔為底合併，只採用第 15 層會寫的部分（角色數值、`inventory`、進度、`flag_f015_*`、`floor015_world`）。第 15 層頁面打開時讀到的是當時的快照，寫回時可能帶著別層旗標的舊值；合併時別層的旗標和 `floorNNN_world` 一律用共用存檔的值。
- 因為 `inventory` 採用第 15 層重建的版本，其他層放在 `inventory.items` 的一般物品，仍可能在玩家去過第 15 層之後消失。
- 第 15 層改用模組之後就不會再發生。那時 `floor015_world` 可以保留，其中的 `col`、`lv`、`exp`、`hp` 可以改用 `player.*`；`items` → `inventory.items`（`consumable`）；`materials` → `inventory.items`（`material`）；裝備 → `inventory.equipped`。

## 第 16 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_floor016_save` | `{flags, quest, col}` | `flag_f016_*` → `world_flags`；`quest` → `floor016_world.quest_step`；`col` → `player.col` |

本層會在本地把 `flag_f015_cableway_reinforced`、`flag_f015_salt_convoy_canyon_route` 預設為 true（`game.js`）。模組不接受寫入別層的旗標，所以遷移時這兩個值可以改成從共用存檔讀取，沒有時再用本地預設值。Boss 勝利目前只設 `flag_f016_water_ledger_to_f017`，可以另外呼叫 `clearBoss()`。

## 第 20 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao-floor020-save-v1` | 進度、稱號、最佳紀錄、偏好（2D 和 3D 共用） | `stage`、`markIdx`、`bossHits`、`title`、`titles` → `floor020_world`；`best` 和偏好留在本地 |

`titles` 不是空的就表示 Boss 已打倒。「重新開始」目前會刪除整個鍵；改用模組後，「重新開始」只要清除 `floor020_world` 就好。

## 第 28 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f028-craft-v1` | 素材數量、是否已鍛造、是否已裝備 | 素材 → `inventory.items`（`material`）；鍛造出的武器 → `inventory.items`（`equipment`）；裝備 → `inventory.equipped.main_hand` |

物品 ID 可以對照 `floors/floor-028/items/`。Boss 勝利目前沒有存下來。

## 第 30 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_floor030_save` | `{col, exp, potions, questStep, flags, hp, bossCleared}` | 旗標 → `world_flags`；`questStep` → `floor030_world.quest_step`；`bossCleared` → `clearBoss()`；`col`、`exp`、`hp` → `player.*`；`potions` → `inventory.crystals.healing` 或 `inventory.items`（`consumable`） |

本地的預設 Col 是 5000。如果遷移時把它加到共用存檔的 `player.col`，玩家每次都會多拿 5000 Col，可以視設計決定。

## 第 32 層

本層刻意把試玩存檔獨立放在自己的 IndexedDB（`vale032.market` / `slots` / `trial`），不寫回正式角色，也已經自己處理舊鍵 `vale032.market.v1` 的匯入。建議維持獨立，不搬進共用存檔。如果之後想在共用存檔留下逛過市集的紀錄，可以只寫 `flag_f032_market_*` 旗標。`vale032.market.reload`（session）留在 session。

## 第 40 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `aincrad.f040.hunt.v1` | 狩獵試玩的等級（從 56 起算）、經驗、Col、擊殺數、屬性 | `floor040_world`；Col 視設計決定要不要加到 `player.col` |
| `aincrad.f040.training.1` | Boss 練習最佳時間 | 留在本地 |

狩獵的等級從 56 開始。直接寫進 `player.level` 會讓新玩家一下跳到 56 級，所以建議留在 `floor040_world`，除非層主想讓本層調整角色等級。

## 第 41 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `floor041.mio.v1` | 謎題塔的機關狀態和是否通關 | 機關狀態 → `floor041_world.mio`；`cleared` → `flag_f041_*`（名稱由層主定） |

## 第 47 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_f47_v2_save` | 收集、機關開關、旅店存檔點 | `floor047_world` |
| `sao_f47_v2_save_boss` | `{clears, deaths, best}` | 留在本地；`clears > 0` 可補 `clearBoss()` |
| `sao_f47_v2_save_audio` | 語音、音量 | 留在本地 |
| `sao47-expansion-v1`、`sao47-boss`、`sao-audio-047` | 本層自己處理的舊鍵（只讀） | 不需要處理 |
| `sao-sky-clock`（session） | 天空時鐘，第 47、55、56 層共用 | 留在 session |

## 第 49 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f049_save` | 場景、燈、進度、`flag_f049_*`、任務 | 旗標已符合命名規則，直接寫入 `world_flags`；其餘 → `floor049_world` |
| `f049_lang` | 語言 | 留在本地 |

「重新開始」目前會刪除整個鍵；改用模組後，「重新開始」只要清除 `floor049_world`，旗標可以用 `clearFlag()` 清除。Boss 勝利目前沒有存下來。

## 第 55 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao055-expansion-v1` | 收集、魚類圖鑑、補給日期 | `floor055_world` |
| `sao055-boss-ironlord` | `{clears, best, la}` | 留在本地；`clears > 0` 可補 `clearBoss()`；`la` 記入 `progression.last_attack_bonuses` |
| `sao-audio-055` | 語音、音量 | 留在本地 |

## 第 56 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao56-expansion-v1` | Col、背包、護送與線索進度、收集 | `coins` → `player.col`；`inventory` → `inventory.items`（逐項標分類）；進度 → `flag_f056_*` 或 `floor056_world`；收集 → `floor056_world` |
| `sao56-boss-record` | `{clears, deaths, bestTime, la, lastClear}` | 留在本地；`clears > 0` 可補 `clearBoss()`；`la` 記入 `progression.last_attack_bonuses` |
| `sao-audio-056` | 語音、音量 | 留在本地 |

## 第 60 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `demo060.v04.story`、`demo060.v04.town` | 多位旅人輪流遊玩的城鎮模擬 | `floor060_world.story`、`floor060_world.town`；旅人各自的錢和木材也留在這裡，不對應到單一的 `player` |
| `demo060.v04.{story,town}.intro.{旅人}` | 是否看過開場 | `floor060_world` 或留在本地 |
| `demo060.v04.settings` | 偏好 | 留在本地 |
| `demo060.v04.mode` 等 session 鍵 | 模式、目前旅人、路線、鏡頭 | 留在 session |

## 第 84 層

本層把一份符合 save-schema 格式的存檔放在自己的 IndexedDB（`sao-floor-084` / `slots` / `active`），每次存檔都整份重寫。如果之後改用共用存檔：

- 等級目前固定寫 105 或 108；改用共用存檔時，要不要用 `setPlayer` 更新角色等級，可以由層主視設計決定。
- `world_flags` 目前用的是 `f084_*` 鍵名（共用存檔的旗標命名是 `flag_fNNN_*`，模組寫入時會檢查；既有鍵名的存檔照樣合格）；數值類的紀錄可以放進 `floor084_world`。
- Boss 勝利可以呼叫 `clearBoss()`；`heals` → `inventory.crystals.healing`；劍 → `inventory.items`（`equipment`，含 `enhance_level`）。

## 沒有使用本地鍵的樓層

第 3、5、10、11、27、34、45、58、59、76、80 層，只透過登入畫面讀取 `sao_player_id`。

## 有 Boss、可以呼叫 `clearBoss()` 的樓層

| 樓層 | 目前有沒有存「已打倒」 |
|---|---|
| 1、28、49 | 沒有 |
| 7 | 從背包裡的最後一擊獎勵推得出來 |
| 15 | 有（`sao_save_state`） |
| 16 | 只有任務旗標 |
| 20 | 從稱號推得出來 |
| 30、84 | 有，存在本層自己的存檔 |
| 40 | 只有最佳時間 |
| 47、55、56 | 從紀錄的 `clears` 推得出來 |
| 60 | 劇情階段裡有，選用 |
