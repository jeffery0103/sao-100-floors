---
quest_id: "quest-f005-main-02-inhibitor-road"
floor: 5
strata_act: 1
title_zh: "路被吃掉了"
title_en: "The Road Was Eaten"
quest_type: "主線戰役"
estimated_duration_min: 120
cross_floor_thread: ""
prerequisites:
  - "完成《無菌圈的規矩》（flag_f005_first_strain_cultured）"
  - "建議等級 Lv.14–16"
world_flags_set:
  - "flag_f005_inhibitor_brewed"
  - "flag_f005_north_pass_opened"
  - "flag_f005_maze_west_corridor_opened"
  - "flag_f005_tower_lobby_opened"
  - "flag_f005_teleport_circle_found"
  - "flag_f005_labyrinth_entered"
ai_assisted: true
ai_workflow: "層主定開路節奏（B1→B2→B3）與菌毯週期玩法；AI 協助擴寫分支與代價表；考據對照 map.yaml blockage_points 與 design-spec.yaml mycelium_system"
human_curator: "@Dawnowo1101"
---

# 📜 劇本與任務：路被吃掉了

> 地圖上寫著路，現實裡那是一條會呼吸的毯子。能把它推回去的，不是等級，是十二小時前放進槽裡的一小撮靜苔。

## 1. 劇情核心與情感張力（Synopsis & Stakes）
迷宮塔就在東邊，但孢子霧迷宮與外環北隘口已經被菌毯堵死。維奧拉給玩家一個交換條件：幫她從北隘口取得靜苔母株，她教你培養能把菌毯推回去的抑制劑。真正的難題不是配方，而是時機——菌毯在退縮期才肯讓路，蔓延期之後又會回來。

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）
- **觸發**：完成主線第一步後，到滴定廳與維奧拉對話。
- **感官聯動**：北隘口岩縫的靜苔帶著清冷的松脂味；蔓延期的菌毯在腳下發出『噗』聲；退縮期露出的石板路有被水膜擦亮的光澤。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）
- **第一幕：取母株與培養抑制劑**
  玩家出**北熏蒸門**至外環**菌毯帶**北隘口岩縫採集靜苔母株（盛放期強闖會被纏絲蛛圍攻，退縮期則平安），隨後回無菌圈培養槽養成**培養抑制劑**（全層規格：靜苔需 `12` 遊戲小時、不可與血紅網同槽；Demo 廣場培養槽 `(13.4, -10.5)` 演示值為 `20 s`）。
  - **分支 A（自培養）**：成本約 70 Col／單位，耗時長，可大量製作。
  - **分支 B（直接購買）**：滴定廳 180 Col／單位，節省時間，但成品每日限量。
  - **分支 C（混合）**：自培養核心批次，其餘買現成品。
- **第二幕：北熏蒸門 → 菌毯帶 → 挖掘場 → 隱藏傳送陣**
  - 持抑制劑出**北熏蒸門**推進**螢光菌毯帶**：全層路線於 **B1 北隘口**投入 12 單位開通 72 遊戲小時（`flag_f005_north_pass_opened`），隨後深入**遺跡挖掘場**（Demo 連續長軸 `467 m` 遠北挖掘區）。
  - 於挖掘場最深處無路標處尋得**隱藏傳送陣**（Demo 大世界座標 `(48.0, -417.0)`、互動半徑 `4.0 m`、冷卻 `1.0 s`，靠近充能亮起，寫入 `flag_f005_teleport_circle_found`）。
  - 啟動傳送陣經 `1.45 s` 藍光過場切入獨立迷宮空間（Demo 迷宮側 `(500.0, -53.2)`、落點 `(500.0, -56.5)`，寫入 `flag_f005_labyrinth_entered`）。
- **第三幕：迷宮循冷暖五階地標推進至菌膜門（對照 B2／B3 堵塞點）**
  - 進入孢子霧迷宮後，須戴濾孔面罩（Demo 迷宮霧密度 `0.066`、能見度約 `15 m`）並循牆面與石碑提示的**冷暖五階菌光地標**（**青 → 藍 → 紫 → 緋 → 琥珀**）走完主路（Demo `7 欄 × 16 列`、pitch `7.5 m`、主路 `32 格 / 240 m`，岔路與死路分佈迷宮 5 處野生菌株與遺物）。
  - 全層大尺度同步對照兩處堵塞點：**B2 迷宮西廊**（20 單位，維持 48 遊戲小時，`flag_f005_maze_west_corridor_opened`）與 **B3 迷宮塔門廳**（30 單位，維持 24 遊戲小時，`flag_f005_tower_lobby_opened`）；每處窗口內均有商隊／挖掘隊可護衛換取 Col 或情報。
  - 主路終點 `row 15` 盡頭即封住 Boss 房入口的**菌膜門**（Demo `doorZ = -195.0`）。
- **代價**：開路是暫時的；開通窗口結束後菌毯會回來。想打 Boss 必須帶足抑制劑並在開通窗口內推進至菌膜門（見第三任務）。

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）
- **寫入狀態旗標**：
  - `flag_f005_inhibitor_brewed`：第一批抑制劑完成；滴定廳開放大量成品。
  - `flag_f005_north_pass_opened`、`flag_f005_maze_west_corridor_opened`、`flag_f005_tower_lobby_opened`：對應全層 B1–B3 堵塞點暫時通行（見 `environment.yaml` world_flag_hooks）。
  - `flag_f005_teleport_circle_found`：發現並啟動挖掘場深處隱藏傳送陣。
  - `flag_f005_labyrinth_entered`：經隱藏傳送陣進入迷宮並展開五階地標推進。
- **合規獎勵**：抑制劑配方（不超過 Act I 標準）、EXP 約 8,000、每處開路商隊給予 200–400 Col。
- **通往更高層的伏筆**：抵達迷宮終點菌膜門（與全層 B3 開通）時，門後 Boss 房的呼吸長音第一次清晰傳來，是下一任務的鉤子。
