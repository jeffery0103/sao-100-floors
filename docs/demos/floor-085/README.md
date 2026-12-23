---
ai_assisted: true
ai_role: "Claude Code 依樓層文件與布局提案建置試玩"
---

# 第 085 層 · 尼德拉特與清流石窟 Demo

全層 3D 試玩：主城尼德拉特、五段野外、清流石窟與守層 Boss 三頭漩渦，加上商販與生活技能。地形與植被由程式產生；建築、魔物、Boss 與 NPC 是 `models/` 內的 glb，由 `scripts/build_floor_085_*.py`（Blender）產生，各附手機用 `_low`。主角預設桐人，可切換亞絲娜、有紀，沿用第 24 層的 `hero_*.glb` 與 `arms*.glb`（CC BY-SA 4.0）；手機版 `models/hero_{kirito,asuna,yuuki}_phone.glb` 由 `_low` 經 `scripts/reduce_glb/reduce_glb.py` 減到約 6k 面，表情形態鍵留在獨立的臉部網格；武器手機版 `models/arms_phone.glb`、`arms_yuuki_phone.glb` 減為一半面數。故事、台詞、支線、物品與生活技能內容為原創補完，依[樓層文件](../../../floors/floor-085/README.md)與[主線](../../../floors/floor-085/story.md)。

```sh
python -m http.server 3000 --bind localhost --directory docs
```

開啟 `http://localhost:3000/demos/floor-085/`。先播 LINK START 開場，可按 SKIP。

## 操作

| 動作 | 桌機 | 手機 |
| --- | --- | --- |
| 移動、奔跑 | WASD／方向鍵，Shift 奔跑 | 左下搖桿，推到底奔跑 |
| 視角 | 拖曳轉視角，滾輪縮放 | 單指拖曳，雙指縮放 |
| 攻擊 | J 三段連擊 | 攻擊鍵 |
| 劍技 | K、L（桐人：水平迴旋、音速衝擊；亞絲娜：平行刺、流星；有紀：蛇咬、憤怒刺擊） | 兩個劍技鍵 |
| 切換主角 | Tab 依序、Shift+1/2/3 指定、選單「主角」鈕 | 共用介面右上的隊伍頭像 |
| 閃避、格擋 | Space 閃避，按住 Q 格擋 | 閃避鍵、按住格擋鍵 |
| 互動、採集 | E | 互動鍵 |
| 對話 | Enter／E 下一句，Esc 跳過，數字鍵選擇 | 點「下一句」「跳過」與選項 |
| 小遊戲 | 按住 Space 或面板「按住」鍵，點畫面選擇 | 面板按鍵與點畫面 |
| 地圖 | M，或點右上小地圖 | 點右上小地圖 |
| 日誌、背包、圖鑑 | O 或「日誌」按鈕 | 「日誌」按鈕 |
| 關閉面板 | Esc | 面板的關閉鈕 |
| 日夜 | N | — |

- 「音樂」按鈕同時開關配樂與音效（記住設定），第一次點擊或按鍵後才開始播放。
- 走近節點約 40 公尺即記為已發現，可從全層地圖傳送。
- 鏡頭碰到建築、魔物或 Boss 會拉近，不會穿進去。
- HP 歸零後 2.6 秒在最後到過的節點重生，Boss 重置，任務進度不變。

## 路線

主線約 2 公里，以轉移門為原點、北為 +y。

1. **尼德拉特**：廣場、整備鋪、旅店與房舍。北街口木桶取巡路圖（第一章）。
2. **霧林道 → 豐饒林道 → 迷樹**：循三道白漆木樁前進，沿路有樹人與狂熱蕈菇。
3. **幻燈湖畔**：看三株花、扁石倒影與坡頂斜花，在圖上改路（第二章）。淺灘有鮮蟹，夜晚燈花發光。
4. **流水迴廊**：查看兩槽石釘，逆真正的水流找到石窟入口（第三章）。分流槽有毒蟹。
5. **水流機關房**：把入口導板轉向旁槽，過石脊後拉下回程拉桿（第四章）。
6. **圓形石廳**：Boss 戰（第五章），擊破後開放北側上行出口。尾聲可回北門看木桶上的新圖。

**支線**（主線推進後由 NPC 給出，記入日誌）
- 「兩隻左腳鞋」（岑舟，第二章後）：查鞋印、找右鞋、送回整備鋪。完成後岑舟換上成對的靴子。
- 「炭筆畫不住的箭頭」（邵衡，第三章後）：替兩處沖淡的標記選高於水痕的石面，巡路圖上多一道常駐流向箭頭。

## 系統

- **戰鬥**（`combat.js`）：HP／SP、三段連擊、兩個劍技、閃避、格擋與彈開；異常狀態出血、暈眩、緩速、中毒、孢子。魔物攻擊前有地面紅圈預兆。
- **Boss 三頭漩渦**（依[戰術頁](../../../floors/floor-085/boss.md)）：九條血條，三個頭輪流咬擊，咬完露出破綻可打。頭可各自破壞並計時重生；右頭破壞期間封印角消失、不放「環廳捲浪」。捲浪不能格擋，要退到外圈高階。戰鬥中有旁白、階段台詞與勝利字幕（`boss-lines.js`）。
- **對話**：對話框有立繪，表情依每句語氣切換（`portraits/`）。
- **NPC**：禾青、岑舟、邵衡三位任務 NPC，以及商販、漁夫、孩子三位路人，都是第 85 層專屬模型，有姿勢與表情。路人依章節與早午晚換話，任務 NPC 也有各章閒聊。
- **掉落**（`drops.js`）：四張掉落表（樹人、蕈菇、蟹、Boss），四個稀有度。魔物掉落在地上，走近 1.8 公尺自動拾取；Boss 掉落在首次擊敗時直接放進背包，列在結算畫面。
- **日誌與圖鑑**（`journal.js`、`codex.js`、`codex-life.js`）：任務頁列主線與已接支線；背包頁；圖鑑頁分魔物、地點、物品、魚、藥草、礦石、煉金與商品，第一次擊敗、到訪或取得才解鎖。
- **商販**（`shop.js`、`shop-data.js`）：和廣場商販說完話開店。貨架 10 種（藥水、餌、採集工具、料理材料），收購 33 種，每天收購上限 9,600 Col，玩家本地時間午夜補貨並重置額度。起始 1,620 Col。
- **生活技能**（`life.js`、`life-data.js`）：釣魚 6 處（湖畔 3、迴廊 2、石窟 1，石窟要開石脊後）、採藥 6 處（霧林道、豐饒林道）、採礦 5 處（石窟到機關房）、主城煉金台 1 座。魚 8、藥草 8、礦石 5、煉金配方 5；上鉤的魚依時段（晨午暮夜）與天氣（晴、霧、小雨，每 15 分鐘輪換）不同。收購清單上的每種物品都有取得來源。**需要共用小遊戲 `docs/shared/minigames`，見下方「共用模組」。**
- **配樂與音效**：六首 Ogg 循環曲依區域交叉淡化，Boss 剩 6 條血換第二段（見 [audio/README.md](audio/README.md)）。音效是 WebAudio 即時合成，包括草、石、水三種腳步，以及劍擊、拾取、介面點擊。

## 共用模組

只引用，不修改也不複製共用檔。

| 模組 | 用途 |
| --- | --- |
| `docs/shared/life-skills/life-skills.js` | 背包 `createInventory` |
| `docs/shared/quest-log/quest-log.js` | 主線與支線 `defineQuests`、`createQuestLog` |
| `docs/shared/shop/shop.js` | 商販 `createShop` |
| `docs/shared/camera/follow-camera.js` | 鏡頭 `clearDistance` |
| `docs/shared/link-start-login.js` | 開場 |
| `docs/shared/minigames/` | 生活技能小遊戲（**尚未合併**，以開關控制） |

three.js 沿用第 041 層的 r170 模組，GLTFLoader 沿用第 010 層 vendor，都以相對路徑匯入。

**生活技能由 `data.js` 的 `FLOOR.minigames` 開關控制**，目前為 `false`，等 `docs/shared/minigames` 合併進 main 後改成 `true`。關閉時不放採集點、也不會對 `/shared/minigames/` 發出任何請求，所以主控台零錯誤。本機測試可在網址加 `?minigames=1` 打開（模組要在才能用）。

## 網址參數

| 參數 | 作用 |
| --- | --- |
| `?nologin` 或 `#map` | 略過開場 |
| `?node=<id 或編號>` | 從指定節點開始，例如 `?node=lake` 或 `?node=5` |
| `?all` | 解鎖全部傳送點 |
| `?night=1` | 夜晚開始 |
| `?low` | 強制手機規格（載入 `_low` 模型、精簡場景、關後製） |
| `?post=0`／`?post=1` | 關閉／開啟後製 |
| `?minigames=1` | 打開生活技能（`FLOOR.minigames` 為 `false` 時的本機測試用） |
| H 鍵 | 除錯：交戰中直接破壞 Boss 右頭；未交戰時切換右頭顯示 |

## 存檔

都在 `localStorage`，帶版本號，損壞或不合理的值會回到安全的預設。

| 鍵 | 內容 |
| --- | --- |
| `f085.quest` | 主線進度與圖鑑解鎖 |
| `f085.sidequests` | 支線 |
| `f085.bag` | 背包 |
| `f085.col` | Col |
| `f085.shop` | 商販庫存與當日收購額 |
| `f085.discovered` | 已發現節點 |
| `f085.mute` | 靜音 |

清掉以上鍵即可從頭玩。

## 檢查

```sh
node scripts/test_floor_085.mjs          # 資料、幾何、戰鬥、任務、掉落、商販、生活技能、模型大小
python scripts/browser_floor_085.py      # 瀏覽器測試（msedge）；加 --shots DIR 輸出截圖
python scripts/browser_floor_085_sweep.py --view desktop   # 九區各轉八個方向的整幀上限；另有 portrait、landscape、message（提示訊息）、boss（Boss 戰介面不重疊），--hero 換主角，--part 1/2 分半跑
node scripts/test_floor_085_phone.mjs    # 走跑步態、點兩下不放大
python scripts/browser_floor_085_phone.py --part turn      # 手機轉向；另有 panels（橫式各面板點得到）、walk（實際速度），--browser webkit|chromium
python scripts/bake_floor_085_far.py     # 改過 bld_*_low.glb 後重算遠處建築的可見三角形
python scripts/validate_demos.py
python scripts/validate_floors.py
```

瀏覽器測試涵蓋：對話與跳過、立繪、湖畔選擇重選、擊倒魔物、破右頭封印捲浪、Boss 字幕與擊破結算、圖鑑解鎖、商販買賣、生活技能開關（關閉時無採集點、無 `/shared/minigames/` 請求）、建築碰撞、全層地圖傳送、手機搖桿，以及手機每個景點 ≤ 50,000 三角面。

共用小遊戲還沒合併時，設定 `F085_MINIGAMES=<共用小遊戲目錄>` 再跑瀏覽器測試：測試伺服器把該目錄疊在 `/shared/minigames/` 下，並以 `?minigames=1` 開啟，測四種生活技能。

## 尚未實作

- Last Attack 獎勵（結算畫面顯示「待定」）；Boss 經驗與 Col 為暫定值。
- 頭部破綻沿用咬擊動作停在命中幀，還沒有專用的低垂動作。
- 料理、鍛造與裝備。
- 名號飛龍「希爾文」尚未放進場景。
- 手機只在瀏覽器模擬測過。
