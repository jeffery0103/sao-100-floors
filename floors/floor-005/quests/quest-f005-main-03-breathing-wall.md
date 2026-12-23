---
quest_id: "quest-f005-main-03-breathing-wall"
floor: 5
strata_act: 1
title_zh: "會呼吸的牆"
title_en: "The Breathing Wall"
quest_type: "主線戰役"
estimated_duration_min: 90
cross_floor_thread: ""
prerequisites:
  - "完成《路被吃掉了》（flag_f005_tower_lobby_opened／flag_f005_labyrinth_entered）"
  - "建議等級 Lv.15–18，組隊 18–36 人（Demo 單人切片可直接於菌膜門觸發）"
world_flags_set:
  - "flag_f005_raid_prepared"
  - "flag_f005_mycelia_cleared"
  - "flag_f005_buckler_claimed"
ai_assisted: true
ai_workflow: "層主定戰役主題『準備比等級重要』；AI 協助擴寫分工與備料清單；考據對照 boss.md 與 design-spec.yaml 數值一致性"
human_curator: "@Dawnowo1101"
---

# 📜 劇本與任務：會呼吸的牆

> 攻略會議上，有人說『我們等級夠』。維奧拉看著他，問：『你帶了幾瓶？』

## 1. 劇情核心與情感張力（Synopsis & Stakes）
B3 窗口只有 24 遊戲小時。攻略組集結在無菌圈廣場，哈根與維奧拉被迫坐在同一張桌子兩側：一邊負責坑道與繩梯，一邊負責抑制劑與面罩。他們沒有和解，只是暫時同意——不是為了彼此，是為了那面牆後面的路。

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）
- **觸發**：B3 開通後，在廣場與維奧拉或哈根對話。
- **感官聯動**：進入呼吸廳的門時，空氣突然變暖、變甜；腳下石板出現一圈圈漣漪般的菌絲紋路；遠處傳來一聲緩慢的長音。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）
- **第一幕：備料會議**
  玩家與攻略組討論分工：36 人如何分成盾衛 6、輸出 14、清菌班 12、補給 4。維奧拉給出最低備料清單（每人 3 瓶抑制劑、全員面罩、清菌班消毒結晶）。
  - **分支 A（自培養路線）**：玩家把前面培養的抑制劑貢獻給隊伍，成本低，但需要時間。
  - **分支 B（購買路線）**：節省時間，花費約 27,000 Col。
  - **分支 C（焚毯路線）**：少備抑制劑、多備燃油；清格快，但 Boss 怒氣累積，第三階段更難（見 `boss.md`）。
- **第二幕：菌膜門 → Boss 房削弱與討伐**
  撥開迷宮盡頭的**菌膜門**（Demo `doorZ = -195.0`）進入 Boss 房（全層規格：呼吸廳 Ø64 m、72,000 HP／4 條血條三階段戰鬥；Demo 原型：34×30 m 深巢競技場、`BOSS_MAX_HP = 3`、呼吸週期 `6.0 s`、推擠幅度 `[0, 2.2, 2.9, 3.5] m`，以培養抑制劑每瓶削弱 1 HP 段並依外翼→中段→中央核心分段熄滅，詳見 `boss.md`）。
- **第三幕：後方龕室領取活織圓盾 → 傳送光碑回廣場**
  菌牆乾縮枯萎、雙翼分開，暴露後方**龕室**（Demo `x 494–506, z -227～-235`，`12×8 m`）與通往上層的階梯意象。玩家於龕室台座（`(500.0, -229.2)`）領取**活織圓盾**（對應規格書面名「活絲圓盾（Livingweave Buckler）」，寫入 `flag_f005_buckler_claimed`），隨後啟動龕室東側**傳送光碑**（`(504.4, -230.2)`）經藍光過場直接返回卡爾路因無菌圈廣場（跨頁進度由同源 `localStorage` 持久化）。哈根拿起一撮菌殼，用手指碾碎；維奧拉彎腰撿起一小片，放進瓶中。兩人沒有說話，各自離開。

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）
- **寫入狀態旗標**：
  - `flag_f005_raid_prepared`：備料完成，攻略會議通過（由 NPC 確認）。
  - `flag_f005_mycelia_cleared`：擊敗菌母；遺跡心室變乾、後方龕室敞開，迷宮塔門廳首次保持乾燥。
  - `flag_f005_buckler_claimed`：於後方龕室台座領取活織圓盾（活絲圓盾）。
- **合規獎勵**：LA 活絲圓盾／活織圓盾（見 `items/item-f005-livingweave-buckler.md`）；EXP 與 Col 依貢獻分配（見 `design-spec.yaml`）。
- **通往更高層的伏筆**：菌殼內壁刻有一條筆直的鋼縫——像是整個遺跡被當作某個東西的「外殼」。僅為伏筆，不替上層定稿，留給後續層主接力。
