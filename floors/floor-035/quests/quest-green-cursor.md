---
quest_id: "quest-f035-green-cursor"
floor: 35
strata_act: 4
title_zh: "綠色游標"
title_en: "The Green Cursor"
quest_type: "支線任務 / 公會衝突"
estimated_duration_min: 50
cross_floor_thread: "橙名公會長線（建議接力至 Act VI）"
prerequisites: []
world_flags_set:
- "flag_f035_green_cursor_warned"
- "flag_f035_green_cursor_public"
- "flag_f035_green_cursor_private"
- "flag_f035_green_cursor_silent"
ai_assisted: true
ai_workflow: "AI 依原作泰坦之手事件擴寫原創平行支線，不改寫正典結局，待層主審校"
---

# 📜 劇本與任務：綠色游標

> 考據錨點：羅莎莉雅以綠色游標混入隊伍、把獵物引給泰坦之手同夥；該公會 2024-02-14 襲擊銀色旗幟僅會長生還，02-24 全員被桐人送入黑鐵宮監獄（原作正典）。本任務是平行視角：玩家不能提前逮捕羅莎莉雅或改寫事件，只能決定自己要不要開口警告。

## 1. 劇情核心與情感張力（Synopsis & Stakes）

有人在密歇打聽各隊伍的出發時間、收穫與地圖持有人——游標是綠色的，笑容也無可挑剔。玩家察覺不對勁，卻拿不出證據：警告別人，可能被當成造謠、惹上橙名公會的報復；保持沉默，下一個被引進森林的隊伍可能就是熟人。情感核心：**犯罪先學會的不是殺人，是混進隊伍；而善良先要學會的，是在沒有證據時開口。**

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）

完成《風見雞亭的起司蛋糕》分支 B 後自動觸發，或在告示板前聽見 NPC 議論「銀色旗幟」後接取。開場在道具店旁：有人靠在牆邊，狀似隨意地問剛回城的隊伍「今天收穫不錯吧？地圖是誰拿的？」

- **劇情時間【本計畫原創補充】**：本任務發生在 2024-02-14 銀色旗幟遇襲之後，到 2024-02-24 泰坦之手被捕為止。這是劇情時間，玩家在任何實際日期都能遊玩。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）

- **第一幕：打聽**——玩家蒐集線索：被問過話的隊伍、便宜食材賣家的供貨來源、告示板上被撕掉的招募紙。線索指向「有人在整理獵物名單」，但不足以指認任何人。
- **第二幕：抉擇**
- **分支 A（公開警告）**：在告示板貼出匿名警告，說明「綠色游標打聽路線」的手法。代價：玩家被盯上，森林中遭遇伏擊的機率上升；收穫：數支隊伍改變出發習慣，銀色旗幟會長的求援得到更多回應。
- **分支 B（私下傳話）**：只警告熟識的隊伍與馴獸師互助角。代價：不熟的人仍在危險中；收穫：玩家不暴露，互助角成為情報節點。
- **分支 C（沉默）**：什麼都不做。代價：事件照正典發生後，玩家在風見雞亭聽見消息，瑪塔看他的眼神變了；收穫：安全——以及睡不好的夜晚。
- **第三幕：消息傳回**——無論分支，2024-02-24 泰坦之手被捕的消息傳回密歇。告示板前有人哭、有人罵、有人默默把「地圖持有人登記」欄擦掉重寫。玩家之前的選擇決定他站在人群的哪個位置。

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）

- **寫入狀態旗標**：`flag_f035_green_cursor_warned`（分支 A/B）或 `flag_f035_green_cursor_silent`（分支 C）——NPC 態度與後續情報任務開放與否改變。
- **合規獎勵**：情報商好感與 Act IV 標準內的 Col；不給戰鬥超階獎勵——這是情報任務。
- **跨層伏筆**：橙名手法記錄連到 Act VI 紅名公會陰影；警告的代價在更高樓層兌現（建議接力）。

## 5. 狀態機規格（State Machine）【本計畫原創深化】

```yaml
state_machine:
  quest_id: "quest-green-cursor"
  initial: "rumor_heard"
  states: ["rumor_heard", "clue_gathering", "branch_public_warn", "branch_private_warn", "branch_silent", "news_returns", "resolved"]

  transitions:
    - {from: "rumor_heard", to: "clue_gathering", when: "完成《風見雞亭的起司蛋糕》分支 B 後自動開始；或在告示板前聽見「銀色旗幟」的議論後接取"}
    - {from: "clue_gathering", to: "branch_public_warn", when: "線索蒐集完成，選擇分支 A：公開警告", set_flag: "flag_f035_green_cursor_public"}
    - {from: "clue_gathering", to: "branch_private_warn", when: "線索蒐集完成，選擇分支 B：私下傳話", set_flag: "flag_f035_green_cursor_private"}
    - {from: "clue_gathering", to: "branch_silent", when: "線索蒐集完成，選擇分支 C：沉默", set_flag: "flag_f035_green_cursor_silent"}
    - {from: "branch_public_warn", to: "news_returns", when: "匿名警告貼上告示板，劇情時間推進到 2024-02-24", set_flag: "flag_f035_green_cursor_warned"}
    - {from: "branch_private_warn", to: "news_returns", when: "警告傳給熟識的隊伍與馴獸師互助角，劇情時間推進到 2024-02-24", set_flag: "flag_f035_green_cursor_warned"}
    - {from: "branch_silent", to: "news_returns", when: "什麼都不做，劇情時間推進到 2024-02-24"}
    - {from: "news_returns", to: "resolved", when: "在密歇聽到泰坦之手被捕的消息"}
  failure_rules:
    - "分支 A 遭遇伏擊時，玩家可撤退回密歇；已貼出的警告仍然有效，不影響任務完成。HP 歸零依全塔通則處理"
    - "三條路線都不能提前逮捕羅莎莉雅，也不能改變泰坦之手在 2024-02-24 被捕的結局"
    - "三條路線互斥，選定後不可改選"
    - "選定路線前放棄則本任務失敗，沒有獎勵，也不寫入任何旗標；之後可重新接取，放棄不等於選擇沉默"
    - "選定路線後放棄，本任務同樣失敗，沒有獎勵，已寫入的旗標保留；之後可重新接取，但已選定的路線不變。本層其他任務與樓層推進不受影響"
  branch_costs:
    note: "各分支代價見第 3 節分支矩陣；分支一經選定寫入 world_flags，不可回溯"
  sensory_hooks:
    - "聯動 environment.yaml 對應 sub_zone 的光照/濕度/聲景（森林換位提示音、旅店暖光、巨樅雪聲）"
  persistence: "save-schema world_flags"
```
