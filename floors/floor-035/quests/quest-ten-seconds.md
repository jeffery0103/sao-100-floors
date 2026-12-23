---
quest_id: "quest-f035-ten-seconds"
floor: 35
strata_act: 4
title_zh: "巨樅下的十秒"
title_en: "Ten Seconds Under the Fir"
quest_type: "隱藏事件 / 季節活動"
estimated_duration_min: 60
cross_floor_thread: ""
prerequisites: []
world_flags_set:
- "flag_f035_ten_seconds_understood"
ai_assisted: true
ai_workflow: "AI 依原作聖誕活動與還魂聖晶石設定擴寫原創平行支線，待層主審校"
---

# 📜 劇本與任務：巨樅下的十秒

> 考據錨點：2023-12-24 背教者尼可拉斯在迷路森林巨型樅樹下出現，桐人擊敗牠取得還魂聖晶石，發現只能復活死亡約十秒內的玩家，遂交給克萊因（原作正典）。本任務為後續聖誕期間的原創平行事件；還魂聖晶石為正典唯一道具，本任務不重複發放。

## 1. 劇情核心與情感張力（Synopsis & Stakes）

聖誕將至，密歇又開始流傳「能復活死者的石頭」。一名失去隊友的玩家準備獨自進森林找巨樅，玩家被請去勸阻——或陪他去。情感核心是本層最重的一句話：**希望與謊言只差十秒，而說真話的人，往往最不受歡迎。**

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）

聖誕期間在風見雞亭觸發。開場是冷的：鵝卵石街道結了薄霜，旅店窗上凝著水氣，餐廳裡有人低聲說「去年那個黑衣劍士，就是在這片森林裡拿到的」——沒人提那十秒。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）

- **第一幕：傳聞**——玩家蒐集傳聞版本：有人說石頭能復活任何人，有人說要付出代價，只有一名老玩家說「我聽說……只有十秒」。玩家決定先查證，還是直接去攔人。
- **第二幕：森林之夜**
- **分支 A（說真話）**：把十秒的真相告訴那名玩家。代價：他崩潰、怪玩家毀了他的希望，任務一度失敗；收穫：他在巨樅下哭完之後，選擇活著走回密歇。
- **分支 B（陪他去）**：不勸阻，陪他穿越換位森林抵達巨樅，面對活動 Boss 的原創補完戰。代價：高風險戰鬥與補給消耗；收穫：他親眼看見獎勵不是復活石頭，親手放下。
- **分支 C（賣假消息）**：把假情報賣給想搶石頭的隊伍，支開他們。代價：玩家在情報圈的名聲受損；收穫：森林那一夜少了幾支搶奪的隊伍，少了幾條人命。
- **分支 B 防卡關規則【本計畫原創補充】**：
  - 選擇前明確提示：活動 Boss 為 Lv.65–72，本層 Lv.48–52 的玩家可改選不需討伐活動 Boss 的分支 A、C。
  - 戰敗後撤回密歇，可於活動期間的次夜再次挑戰。放棄討伐，或活動結束時仍未擊敗 Boss，本任務即失敗，沒有獎勵，也不寫入完成旗標；本層其他任務與樓層推進不受影響。
  - 同行的 NPC 不會死亡；在森林走散時，會在下一次換位後回到玩家身邊。
- **第三幕：聖誕清晨**——回到密歇，風見雞亭的起司蛋糕照常上桌。那名玩家在告示板前站了很久，最後在「隊伍招募」欄寫下自己的名字。

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）

- **寫入狀態旗標**：`flag_f035_ten_seconds_understood`——密歇 NPC 對聖誕傳聞的對話改變，傳聞版本趨向真相。
- **合規獎勵**：紀念飾品與古森琥珀樹脂（Act IV 標準內）；**不發放還魂聖晶石**。
- **跨層伏筆**：克萊因是否使用石頭正典未明，本任務不下結論；「十秒」成為跨層情感母題（建議接力）。

## 5. 狀態機規格（State Machine）【本計畫原創深化】

```yaml
state_machine:
  quest_id: "quest-ten-seconds"
  initial: "rumor_spreads"
  states: ["rumor_spreads", "verify_truth", "branch_tell_truth", "branch_accompany", "branch_false_info", "christmas_morning", "resolved"]

  branch_costs:
    note: "各分支代價見第 3 節分支矩陣；分支一經選定寫入 world_flags，不可回溯"
  sensory_hooks:
    - "聯動 environment.yaml 對應 sub_zone 的光照/濕度/聲景（森林換位提示音、旅店暖光、巨樅雪聲）"
  persistence: "save-schema world_flags"
```
