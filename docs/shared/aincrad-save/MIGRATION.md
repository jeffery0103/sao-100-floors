# 各層本地鍵對照表

各樓層目前存在瀏覽器裡的鍵，對應到共用存檔的哪裡；或者應該繼續留在本地。盤點基準是 upstream `b832f8e6`（2026-12-22）。

**這份只是對照，本 PR 沒有改任何樓層的程式。** 要不要改、什麼時候改，由各層層主決定。改的時候：

- 每層只寫自己的 `flag_fNNN_*` 和 `floorNNN_world`；共用欄位透過 writer 修改（見 [README.md](README.md)）。
- 舊鍵可以先保留。共用存檔還沒有資料時，從舊鍵讀一次並寫進共用存檔；確認可以正常遊玩後，再由層主決定何時停用舊鍵。
- 偏好設定（語言、音量、畫質、按鍵）、單層的最佳紀錄和 sessionStorage 的暫存狀態，都留在本地，不搬進共用存檔。
- 打倒 Boss 時呼叫 `clearBoss()`，只有它會寫入 `cleared_bosses` 並解鎖下一層。
- 劇情道具（交給 NPC 之前都不能賣、丟、拿去合成的東西）要明確標成關鍵物品：用 `addKeyItem()` 放進 `key_items[]`；還留在 `inventory.items` 的舊資料標 `key_item: true`。模組只看這兩個標記，`indestructible: true` 只表示沒有耐久（和 `systems/stats/stats.schema.json` 一致），不會擋販售或用掉。所以遷移時，舊劇情道具如果只標了 `indestructible`，要另外補 `key_item`。一般的販售、丟棄保護只看 `key_items[]` 和 `key_item: true`；劇情用的 `hasKeyItem`、`addKeyItem`、`removeKeyItem` 在過渡期另外把沒有 `key_item` 欄位的同 ID 舊資料當成劇情物品，這是相容例外，標了 `key_item: false` 的不算。如果劇情道具的 ID 可能和一般物品撞名，遷移時要先補上 `key_item: true`。
- 遷移前建議先讓玩家匯出一份備份。

`floorNNN_world` 裡的欄位名稱只是建議，由層主自己決定。

## 全站共用

| 鍵 | 用途 | 對應 |
|---|---|---|
| `sao_player_id` | 登入畫面的玩家名稱（`docs/shared/link-start-login.js`） | 建立新存檔時帶入 `player.handle`。登入畫面繼續用這個鍵當預設值 |
| `sao_ui_sfx` | 網站介面音效開關（`docs/app.js`） | 留在本地 |
| `sao_save_state` | 舊的共用存檔，目前只有第 15 層讀寫 | 模組只在確認共用存檔是空的時匯入一次；之後每次成功寫入單向鏡像回這個鍵，不回讀。舊鍵不能匯入時保留原文。見下方「第 15 層」 |
| IndexedDB `aincrad-save` / `saves` / `main` | 本模組的共用存檔 | 不要手動清除 |
| 同一個 store 的 `last-export`、`quarantine-<時間>`、`quarantine-legacy-<時間>` | 上次匯出的紀錄；重新開始或匯入前的舊主檔、舊鍵原文 | 隔離區是給玩家找回舊資料用的，模組不會自動刪除 |
| `aincrad-save.main` | 選用的 `localStorageAdapter` 主鍵（只在樓層明確選用時存在），和 `sao_save_state` 分開 | 同上，屬於共用存檔 |
| `aincrad-hud.layout.v1` | 共用觸控 HUD 的版面偏好（第 10、15、27、32 手機版、47、55、56、80 層透過 `createTouchHud()` 使用） | 留在本地 |
| `avatar:p2:favs` | 共用角色模型庫（`docs/shared/avatar/library.html`）的收藏 | 留在本地 |
| `aincrad-exploration.v1`、`aincrad-quest-log.v1` | 共用探索紀錄、任務日誌模組的預設鍵，目前只有第 15 層用預設鍵（第 85 層的任務日誌改用自己的鍵 `f085.sidequests`） | 這兩個模組的 README 寫明目前不寫入共用存檔；之後要不要接，由模組維護者決定 |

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
| `f007_bag_v1` | 背包（字串陣列） | `pass_vip_beach`、`quest_sealed_ledger` → `key_items[]`；`spice_heat_resistant` → `inventory.items`（`consumable`）；`la_wyrm_reverse_scale` → `inventory.items`（`material`）並用 `addLastAttackBonus()` 記入 `progression.last_attack_bonuses` |
| `f007_life_v1` | 料理、釣魚熟練度和圖鑑 | `floor007_world.life` |

| `floor007-casino-v1` | 賭場：持有的獎品、已領獎、已解鎖、籌碼餘額、每日次數、搬貨勞務的領取日期（`labourDate`） | 獎品裡的裝備 → `inventory.items`（`equipment`），回復水晶 → `inventory.crystals.healing`；籌碼是賭場籌碼不是 Col，和已領、已解鎖一起放 `floor007_world.casino`（要不要換算成 Col 由層主決定）；每日次數、搬貨勞務的領取日期和牌局暫存留在本地 |
| `f007_lang`、`f007_ui_collapsed` | 語言、介面收合 | 留在本地 |

背包裡有 `la_wyrm_reverse_scale` 就表示 Boss 已打倒，遷移時可以據此補 `clearBoss()`。

## 第 10 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `floor010-save-v1` | 手動存檔：位置、HP、進度、補給、時鐘、旗標、到過的地點 | `flags` 裡的 `flag_f010_*` 已符合命名規則，直接寫入 `world_flags`；`flag_f010_boss_cleared` → `clearBoss()`；`stage`、`supply`、`clock`、`visited` → `floor010_world`；位置、HP 等留在本地或放 `floor010_world` |

## 第 15 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_save_state` | 舊的共用存檔，含 `floor015_world` 和 `flag_f015_*` | 改用模組的 writer：旗標用 `setFlag`，本層狀態用 `setWorld`，Boss 用 `clearBoss()` |
| `f015.ui.prefs.v1`、`sao_f015_lang` | 偏好、語言 | 留在本地 |
| `aincrad-exploration.v1`、`aincrad-quest-log.v1` | 探索紀錄、任務日誌（共用模組的預設鍵，`world-engine.js` 建立；`?dev=1` 時不寫入） | 留在本地，見上方「全站共用」 |

第 15 層目前直接讀寫舊鍵（讀寫集中在 `progress.js`），有兩個寫入點：

- `world-data.js` 的存檔函式每次寫入前會重新讀舊鍵。`player` 保留其他欄位，用本頁的值覆寫 handle、等級、經驗、HP、HP 上限、Col 和游標顏色；`inventory` 保留其他層的物品和結晶，改寫第 15 層自己的物品，裝備欄位裡其他層的武器會保留，其餘裝備欄位由本頁決定；`world_flags` 只覆寫 `flag_f015_*`。另外會把 `schema_version` 寫成 `"1.0"`、`current_floor` 寫成 15。
- `game.js` 的 Boss 勝利在勝利當下讀舊鍵，寫入 `cleared_bosses`、解鎖第 16 層和兩個 `flag_f015_*`，也會把 `schema_version` 寫成 `"1.0"`。
- `boss.html` 只讀 `sao_save_state` 來判斷有沒有存檔，也讀 `sao_player_id`，不寫入。
- 網址帶 `?dev=1` 時，兩個寫入點都只寫 session 鍵 `floor-015:dev:progress`，不寫舊鍵（第一次讀取可以讀舊鍵的內容）。這個 session 鍵留在 session。

過渡期：第 15 層仍讀寫舊鍵。共用主檔建立後，第 15 層後續寫入舊鍵的進度不會自動合併。其他樓層透過共用模組成功寫入正式主檔，且舊鍵鏡像成功時，舊鍵會更新為共用主檔的內容；此時第 15 層下次可能讀不到上次只存在舊鍵的進度。單純 `load()` 不會鏡像；儲存裝置出問題而降級時、樓層關掉鏡像時，或瀏覽器拒絕寫入 localStorage 時，舊鍵也不會更新。遷移前建議先備份，再由層主與站長協調接入順序。目前還沒有樓層改用模組，所以現在不會發生；站長在第 15 層遷移、實機驗證後把 `LEGACY_MIRROR` 改成 `false`。

第 15 層改用模組時，`floor015_world` 可以保留，其中的 `col`、`lv`、`exp`、`hp` 可以改用 `player.*`；`items` → `inventory.items`（`consumable`）；`materials` → `inventory.items`（`material`）；裝備 → `inventory.equipped`；Boss 勝利呼叫 `clearBoss()`。版本字串交給模組處理（只升不降）。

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

## 第 24 層

本層把所有鍵收進單一存檔物件：localStorage 只剩一個鍵 `floor-024:save`（`save.js`），下表的鍵名是存檔物件裡面的欄位名稱（`store.js` 的 `keys`）。舊的獨立鍵在開啟存檔時會一次搬進去；毀損的存檔會另存一份 `floor-024:save.damaged`。

| 存檔物件裡的鍵 | 內容 | 對應 |
|---|---|---|
| `floor-024:flags` | 只接受 `flag_f024_channel_open`、`flag_f024_bellback_defeated`、`flag_f024_sluice_ruler_done` | 已符合命名規則，直接寫入 `world_flags` |
| `floor-024:combat` | 戰鬥紀錄（`boss.js`、`ecology.js` 共用），含 `bellback`（是否打倒）和 `kills` | `bellback === true` 可補 `clearBoss()`；是否算本層 Boss 由層主確認；其餘留在本地或放 `floor024_world` |
| `floor-024:map`、`floor-024.bells`、`floor-024.bells.map` | 地點、路線、任務步驟、看過的地圖 | `floor024_world.map` 或 `floor024_world.quest` |
| `floor-024:stops` | 路石（共用旅行模組存的已造訪路石） | `floor024_world.stops` |
| `floor-024:story`、`floor-024:board`、`floor-024:ruler`、`floor-024:ruler-lock`、`floor-024:winter`、`floor-024:pets`、`floor-024:chests`、`floor-024:herbs`、`floor-024:mastery`、`floor-024:skills`、`floor-024:loadout` | 劇情、任務板、支線、冬季事件、寵物、寶箱、採集、熟練度、技能與配置 | `floor024_world`；技能和配置要不要放共用存檔，由層主決定 |
| `floor-024:growth`、`floor-024:wallet` | 等級經驗、Col | `player.*`（要不要加總由層主決定） |
| `floor-024:bag`、`floor-024:gear`、`floor-024:shop` | 背包、裝備和耐久、商店 | 物品 → `inventory.items`（逐項標分類）；裝備 → `inventory.equipped`；商店留在 `floor024_world` |
| `floor-024:hero`、`floor-024:settings` | 選的角色、偏好 | 留在本地 |
| `floor-024.login`（session） | 登入開場是否播過 | 留在 session |

`sluice-lock.js` 的預設鍵 `floor-024:lock` 目前沒有接進主線，不需要處理。

第 24 層有一個轉接層（`save-adapter.js`，另有 `save-386.js`）：`store.js` 已經改從它匯入 `openSave`，開關 `SHARED` 預設是 `false`，也就是仍走本層的 `save.js`。開關打開時，它預設載入 `../../shared/aincrad-save/index.js`，但本模組的檔名是 `save.js`，所以層主在打開開關前要先把 `sharedPath` 改成 `../../shared/aincrad-save/save.js`。轉接層由層主保管，本 PR 沒有包含。

## 第 27 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `floor027-save-v1` | 手動存檔：位置、計量、旗標、分支、劇情步驟、經驗、Col、Boss HP | `flag_f027_*` 四個旗標直接寫入 `world_flags`；`flags` 裡的 `breath`、`corridor`、`heat`、`survey` 和分支、劇情步驟 → `floor027_world`；`col`、`exp` → `player.*`（要不要加總由層主決定）；Boss HP 歸零 → `clearBoss()`；位置和計量留在本地 |

## 第 28 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f028-goods-v2` | 素材、鍛造的武器、裝備、防具，以及旅店寄物箱 | 素材 → `inventory.items`（`material`）；鍛造的武器和防具 → `inventory.items`（`equipment`）；裝備 → `inventory.equipped`（沒有對應欄位的部位放 `floor028_world`）；寄物箱 → `floor028_world.stash` |
| `f028-save-v1` | 旅店休息時存的醒來位置和任務進度 | `floor028_world.quest`；任務步驟計數不搬進 `world_flags` |
| `f028-craft-v1`、`f028-stash-v1` | 舊格式，本層只在 `f028-goods-v2` 不存在時讀一次 | 遷移時以 `f028-goods-v2` 為準 |
| `f028-quality`、`f028-lang`、`f028-voice-v1` | 畫質、語言、語音 | 留在本地 |

物品 ID 可以對照 `floors/floor-028/items/`。Boss 勝利目前沒有存下來。

## 第 30 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_floor030_save` | `{col, exp, potions, questStep, flags, hp, bossCleared}` | 旗標 → `world_flags`；`questStep` → `floor030_world.quest_step`；`bossCleared` → `clearBoss()`；`col`、`exp`、`hp` → `player.*`；`potions` → `inventory.crystals.healing` 或 `inventory.items`（`consumable`） |

本地的預設 Col 是 5000。如果遷移時把它加到共用存檔的 `player.col`，玩家每次都會多拿 5000 Col，可以視設計決定。

## 第 32 層

本層刻意把試玩存檔獨立放在自己的 IndexedDB（`vale032.market` / `slots` / `trial`），不寫回正式角色，也已經自己處理舊鍵 `vale032.market.v1` 的匯入。建議維持獨立，不搬進共用存檔。如果之後想在共用存檔留下逛過市集的紀錄，可以只寫 `flag_f032_market_*` 旗標。`vale032.market.reload`（session）留在 session。手機版另外用 `m11.032.<版本>.walk`（以及 `.previous`、`.legacy`、`.ink`）存位置和足跡，`f032.input.v1` 存觸控模式，都留在本地。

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

第 47、55、56 層另外透過共用觸控 HUD 使用 `aincrad-hud.layout.v1`，留在本地。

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
| `sao055-boss-ironlord` | `{clears, best, la}` | 留在本地；`clears > 0` 可補 `clearBoss()`；只有 `la === true` 而且這層已確定穩定的獎勵字串 ID 時，才呼叫 `addLastAttackBonus(獎勵ID)`；`false`、沒有這個欄位或 ID 還沒定時，略過獎勵，照樣可以補通關。不要傳布林值，也不要把它轉成字串 |
| `sao-audio-055` | 語音、音量 | 留在本地 |

## 第 56 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao56-expansion-v1` | Col、背包、護送與線索進度、收集 | `coins` → `player.col`；`inventory` → `inventory.items`（逐項標分類）；進度 → `flag_f056_*` 或 `floor056_world`；收集 → `floor056_world` |
| `sao56-boss-record` | `{clears, deaths, bestTime, la, lastClear}` | 留在本地；`clears > 0` 可補 `clearBoss()`；只有 `la === true` 而且這層已確定穩定的獎勵字串 ID 時，才呼叫 `addLastAttackBonus(獎勵ID)`；`false`、沒有這個欄位或 ID 還沒定時，略過獎勵，照樣可以補通關。不要傳布林值，也不要把它轉成字串 |
| `sao-audio-056` | 語音、音量 | 留在本地 |

## 第 60 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `demo060.v04.story`、`demo060.v04.town` | 多位旅人輪流遊玩的城鎮模擬 | `floor060_world.story`、`floor060_world.town`；旅人各自的錢和木材也留在這裡，不對應到單一的 `player` |
| `demo060.v04.{story,town}.intro.{旅人}` | 是否看過開場 | `floor060_world` 或留在本地 |
| `demo060.v04.settings` | 偏好 | 留在本地 |
| `demo060.v04.mode` 等 session 鍵 | 模式、目前旅人、路線、鏡頭 | 留在 session |

## 第 68 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `dolvarren-068-v02` | 梯子、升降機、門栓等機關狀態、抄本、到過的地點 | 目前的鍵名是 `f068_*`（共用存檔的旗標命名是 `flag_fNNN_*`）；要讓其他樓層讀到的，可以取 `flag_f068_*` 名稱寫入 `world_flags`；`f068_pin` 是字串狀態，和其餘機關狀態放 `floor068_world`；`f068_hound_cleared` 是否算本層 Boss，由層主確認 |

## 第 76 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f076-map-lite-save-v1` | 對話、遺物等進度、風晶收集、是否鍛造武器、Boss 是否打倒 | 進度目前用 camelCase 鍵名，放 `floor076_world`（要讓其他樓層讀到的再取 `flag_f076_*` 名稱）；風晶收集 → `floor076_world`；鍛造的武器 → `inventory.items`（`equipment`）或 `floor076_world`；`bossDown` → `clearBoss()` |

## 第 84 層

本層把一份符合 save-schema 格式的存檔放在自己的 IndexedDB（`sao-floor-084` / `slots` / `active`），每次存檔都整份重寫。如果之後改用共用存檔：

- 等級目前固定寫 105 或 108；改用共用存檔時，要不要用 `setPlayer` 更新角色等級，可以由層主視設計決定。
- `world_flags` 目前用的是 `f084_*` 鍵名（共用存檔的旗標命名是 `flag_fNNN_*`，模組寫入時會檢查；既有鍵名的存檔照樣合格）；數值類的紀錄可以放進 `floor084_world`。
- Boss 勝利可以呼叫 `clearBoss()`；`heals` → `inventory.crystals.healing`；劍 → `inventory.items`（`equipment`，含 `enhance_level`）。

## 第 85 層

本層都放在 localStorage，帶版本號，損壞的值回到預設。清掉下列鍵就能從頭玩（見該層 README）。

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f085.quest` | 主線進度、`flags`、圖鑑解鎖 | `flag_f085_*` 已符合命名規則，直接寫入 `world_flags`；`flag_f085_trihead_defeated` 打倒本層 Boss → `clearBoss()`；其餘進度和圖鑑 → `floor085_world` |
| `f085.sidequests` | 支線任務日誌（共用任務日誌模組，自訂鍵） | `floor085_world.sidequests` |
| `f085.bag` | 背包（物品 ID → 數量） | `inventory.items`（逐項標分類） |
| `f085.col` | Col 錢包（起始 1620） | `player.col`（起始金額要不要加到共用存檔，由層主決定） |
| `f085.shop` | 商販庫存與當日收購額 | `floor085_world.shop` |
| `f085.tutorialLock` | 教學期間不能賣的物品 | `floor085_world`，或留在本地（由層主確認） |
| `f085.tools` | 採集工具的耐久 | `floor085_world.tools`，或 `inventory.items` 的耐久欄位（由層主確認） |
| `f085.discovered` | 已發現的傳送節點 | `floor085_world.discovered` |
| `f085.bossReturnSeen` | 是否看過 Boss 戰後返回的台詞 | 留在本地 |
| `f085.mute` | 靜音 | 留在本地 |

## 第 90 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f090.celestial.prefs.v1` | 畫質、雷達、靜音、特效和環境音量等偏好 | 留在本地 |
| `f090.ambient.life.v1` | 城鎮環境生物的開關（`0`／`1`） | 留在本地 |
| `sao.linkstart.playerId` | `main.js` 讀來顯示玩家名稱 | 共用登入畫面寫入的是 `sao_player_id`，目前沒有程式寫入這個鍵，所以讀不到；改成讀 `sao_player_id` 或共用存檔的 `player.handle`，由層主確認 |

本層目前沒有進度、道具或 Boss 紀錄可以搬。

## 沒有使用本地鍵的樓層

第 3、5、11、34、45、58、59 層，只透過登入畫面讀取 `sao_player_id`。第 31、43 層目前沒有本地存檔。第 80 層只有共用觸控 HUD 的版面偏好。

## 有 Boss、可以呼叫 `clearBoss()` 的樓層

| 樓層 | 目前有沒有存「已打倒」 |
|---|---|
| 1、28、49 | 沒有 |
| 7 | 從背包裡的最後一擊獎勵推得出來 |
| 10、27、30、76、84 | 有，存在本層自己的存檔 |
| 85 | 有，`flag_f085_trihead_defeated` |
| 90 | 目前沒有 Boss 紀錄，由層主確認 |
| 15 | 有（`sao_save_state`） |
| 16 | 只有任務旗標 |
| 20 | 從稱號推得出來 |
| 24 | 戰鬥紀錄的 `bellback` 和旗標 `flag_f024_bellback_defeated`，是否算本層 Boss 由層主確認 |
| 68 | 有對應的旗標，是否算本層 Boss 由層主確認 |
| 40 | 只有最佳時間 |
| 47、55、56 | 從紀錄的 `clears` 推得出來 |
| 60 | 劇情階段裡有，選用 |
