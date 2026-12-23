---
quest_id: "quest-f035-only-one-map"
floor: 35
strata_act: 4
title_zh: "地圖只有一張"
title_en: "Only One Map"
quest_type: "支線任務"
estimated_duration_min: 45
cross_floor_thread: ""
prerequisites: []
world_flags_set:
- "flag_f035_map_sharing_learned"
- "flag_f035_map_branch_wait"
- "flag_f035_map_branch_carry"
- "flag_f035_map_branch_messenger"
ai_assisted: true
ai_workflow: "AI 依原作迷路森林規則擴寫原創支線，待層主審校"
---

# 📜 劇本與任務：地圖只有一張

> 考據錨點：迷路森林一分鐘換位、轉移結晶只送往森林另一區、地圖昂貴且通常只有隊長持有——皆為原作正典機制。本任務人物與事件為本計畫原創，不改寫西莉卡離隊事件。

## 1. 劇情核心與情感張力（Synopsis & Stakes）

一支中級隊伍在迷路森林深處遭醉狂猿人襲擊，持有唯一地圖的隊長昏迷。玩家隊伍在換位聲中與他們相遇：等隊長醒來，補給與時間都在流失；自己闖出去，可能把傷員留在原地被下一次換位洗走。情感核心是本層的母題——**地圖只有一張的時候，誰先被丟下**。

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）

在密歇告示板接取「森林救援」委託，或在迷路森林中隨機遭遇。開場是聽覺的：苔蘚吸掉腳步聲，只剩葫蘆壺碰撞的悶響與遠處有人喊「還剩四十秒——」然後樹根摩擦聲響起，出口在眼前換了方向。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）

- **第一幕：相遇**——玩家找到受困隊伍：隊長昏迷、地圖在他身上、兩名隊員守著他，一名隊員主張自己先出去求援。玩家必須先決定：把自己的地圖（若有）分享出來，還是先清掉周邊的醉狂猿人。
- **第二幕：抉擇**
- **分支 A（守著等）**：原地布防、輪流報時，等隊長醒來。代價：補給消耗、夜間怪物密度上升；收穫：全員生還機率最高，隊長醒來後願意公開自己的連結記錄。
- **分支 B（背人闖）**：背起隊長、由玩家持圖帶路，每區在一分鐘內通過。代價：移動速度下降、戰鬥時少一名輸出；收穫：最快脫出，但任何一次換位失誤都會把隊伍拆散。
- **分支 C（分頭求援）**：派最快的人先出去。代價：求援者若迷路，告示板上會多一張尋人啟事；收穫：成功時救援隊帶著補給與第二張地圖進來。
- **第三幕：回到密歇**——無論哪個分支，結尾都在告示板前：受困隊伍在「地圖持有人登記」欄補上第二個名字。玩家學到的不是技巧，是一條制度。

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）

- **寫入狀態旗標**：`flag_f035_map_sharing_learned`——密歇告示板新增「雙地圖」宣導，NPC 對話改變。
- **合規獎勵**：古森琥珀樹脂與 Act IV 標準內的 Col；不給地圖免費券——地圖昂貴是正典設定，任務不取消它。
- **跨層伏筆**：連結記錄公開與否，影響後續樓層情報商的態度（建議接力）。

## 5. 狀態機規格（State Machine）【本計畫原創深化】

```yaml
state_machine:
  quest_id: "quest-only-one-map"
  initial: "board_notice"
  states: ["board_notice", "forest_encounter", "branch_wait", "branch_carry", "branch_messenger", "return_mishe", "resolved"]

  transitions:
    - {from: "board_notice", to: "forest_encounter", when: "接下「森林救援」委託後找到受困隊伍；若在森林中隨機遭遇，直接進入此狀態"}
    - {from: "forest_encounter", to: "branch_wait", when: "第一幕處理完畢，選擇分支 A：守著等", set_flag: "flag_f035_map_branch_wait"}
    - {from: "forest_encounter", to: "branch_carry", when: "第一幕處理完畢，選擇分支 B：背人闖", set_flag: "flag_f035_map_branch_carry"}
    - {from: "forest_encounter", to: "branch_messenger", when: "第一幕處理完畢，選擇分支 C：分頭求援", set_flag: "flag_f035_map_branch_messenger"}
    - {from: "branch_wait", to: "return_mishe", when: "守到隊長醒來，並一起走回密歇"}
    - {from: "branch_carry", to: "return_mishe", when: "背著隊長穿越森林，抵達密歇"}
    - {from: "branch_messenger", to: "return_mishe", when: "求援者帶救援隊抵達，並一起返回密歇"}
    - {from: "return_mishe", to: "resolved", when: "受困隊伍在「地圖持有人登記」欄補上第二個名字", set_flag: "flag_f035_map_sharing_learned"}
  failure_rules:
    - "玩家撐不住時可撤退回密歇，補給後從該路線起點重試；已選定的路線不可改選。尚未選路線時撤退，則從第一幕重試。HP 歸零依全塔通則處理"
    - "撤退須自行走出森林，轉移結晶不能回城"
    - "撤退時，受困隊伍（含隊長）回到最初相遇的地點等待，不會因玩家撤退而死亡；撤退回密歇不算完成護送"
    - "分支 B 換位失誤走散時，隊員在下一次換位後重新會合；護送途中隊長由玩家背著，不會走失"
    - "分支 C 求援者迷路時，告示板會多一張尋人啟事；玩家找到他後，任務繼續進行"
    - "中途放棄則本任務失敗，沒有獎勵，也不寫入完成旗標；之後可重新接取，但已選定的路線不變。本層其他任務與樓層推進不受影響"
  branch_costs:
    note: "各分支代價見第 3 節分支矩陣；分支一經選定寫入 world_flags，不可回溯"
  sensory_hooks:
    - "聯動 environment.yaml 對應 sub_zone 的光照/濕度/聲景（森林換位提示音、旅店暖光、巨樅雪聲）"
  persistence: "save-schema world_flags"
```
