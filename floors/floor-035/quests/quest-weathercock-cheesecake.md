---
quest_id: "quest-f035-weathercock-cheesecake"
floor: 35
strata_act: 4
title_zh: "風見雞亭的起司蛋糕"
title_en: "The Weathercock Cheesecake"
quest_type: "支線任務"
estimated_duration_min: 30
cross_floor_thread: "雲帆商隊補給線（建議接力）"
prerequisites: []
world_flags_set:
- "flag_f035_cheesecake_supply_secured"
- "flag_f035_cheesecake_branch_escort"
- "flag_f035_cheesecake_branch_cheap"
- "flag_f035_cheesecake_branch_forage"
ai_assisted: true
ai_workflow: "AI 依原作風見雞亭起司蛋糕錨點擴寫原創支線，待層主審校"
---

# 📜 劇本與任務：風見雞亭的起司蛋糕

> 考據錨點：風見雞亭為密歇二層旅店，以起司蛋糕聞名，旁邊是道具店（原作正典）。本任務的採集流程與人物為本計畫原創；原作未公開蛋糕價格與配方，本任務不編造正典價格。

## 1. 劇情核心與情感張力（Synopsis & Stakes）

名店的味道背後是中級玩家的生活經濟：食材要從森林邊緣採、乳製品要跟商隊訂、烤箱的火候要人盯。風見雞亭的原創女主人瑪塔請玩家協助採集一批森林食材，並在「便宜但來路不明的供貨」與「貴但可靠的商隊」之間做選擇。情感核心：**在死亡遊戲裡，願意為一塊蛋糕認真的人，是在認真活著。**

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）

在風見雞亭一樓餐廳與瑪塔對話觸發。開場是嗅覺的：鵝卵石街道的塵土味被推門而入的熱湯、烤麵包與起司蛋糕香切斷；二樓客房的木地板在頭頂輕響，有人剛從森林回來。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）

- **第一幕：缺貨**——商隊遲到，今晚的起司蛋糕只剩最後幾塊。瑪塔請玩家去森林邊緣採集替代食材，並提醒：一分鐘規則在邊緣區也照樣運作，別為了採集走太深。
- **第二幕：供貨抉擇**
- **分支 A（等商隊）**：護送遲到的商隊進城，路上要防森林邊緣的怪物與換位。代價：時間長、戰鬥多；收穫：商隊信任上升，後續補給價格穩定。
- **分支 B（買便宜貨）**：向來路不明的玩家買下便宜食材。代價：品質參差，蛋糕味道變差，瑪塔的招牌受損；收穫：快、省錢，且賣家似乎知道太多隊伍的出發時間——這條線索連到《綠色游標》。
- **分支 C（自己採）**：深入森林邊緣採集。代價：換位風險與醉狂猿人；收穫：食材最新鮮，瑪塔願意教玩家一道家常料理（生活技能向獎勵）。
- **第三幕：今晚的蛋糕**——餐廳坐滿剛從森林回來的隊伍。蛋糕上桌時沒人談攻略，只談誰的地圖借給了誰。玩家得到一塊蛋糕與瑪塔的一句話：「活著回來的人，才吃得到甜的。」

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）

- **寫入狀態旗標**：`flag_f035_cheesecake_supply_secured`——風見雞亭菜單與 NPC 對話依分支改變。
- **合規獎勵**：料理道具與 Act IV 標準內的 Col；不給超階裝備。
- **跨層伏筆**：商隊信任連到雲帆商隊補給線；便宜貨賣家連到《綠色游標》。

## 5. 狀態機規格（State Machine）【本計畫原創深化】

```yaml
state_machine:
  quest_id: "quest-weathercock-cheesecake"
  initial: "inn_request"
  states: ["inn_request", "branch_escort_caravan", "branch_cheap_supply", "branch_forage", "dinner_service", "resolved"]

  transitions:
    - {from: "inn_request", to: "branch_escort_caravan", when: "第一幕採集完成，選擇分支 A：等商隊", set_flag: "flag_f035_cheesecake_branch_escort"}
    - {from: "inn_request", to: "branch_cheap_supply", when: "第一幕採集完成，選擇分支 B：買便宜貨", set_flag: "flag_f035_cheesecake_branch_cheap"}
    - {from: "inn_request", to: "branch_forage", when: "第一幕採集完成，選擇分支 C：自己採", set_flag: "flag_f035_cheesecake_branch_forage"}
    - {from: "branch_escort_caravan", to: "dinner_service", when: "護送商隊抵達密歇，食材交給瑪塔"}
    - {from: "branch_cheap_supply", to: "dinner_service", when: "買下便宜食材，交給瑪塔"}
    - {from: "branch_forage", to: "dinner_service", when: "採齊新鮮食材，交給瑪塔"}
    - {from: "dinner_service", to: "resolved", when: "晚餐上桌，與瑪塔對話", set_flag: "flag_f035_cheesecake_supply_secured"}
  failure_rules:
    - "玩家撐不住時可撤退回密歇，補給後從該路線起點重試；已選定的路線不可改選。尚未選路線時撤退，則從第一幕重試。HP 歸零依全塔通則處理"
    - "分支 A 撤退時，商隊退回出發點等待，不會因此損失人員或貨物"
    - "分支 C 撤退時，已採到的食材保留"
    - "分支 B 沒有戰鬥；任務完成後自動開啟《綠色游標》"
    - "中途放棄則本任務失敗，沒有獎勵，也不寫入完成旗標；之後可重新接取，但已選定的路線不變。本層其他任務與樓層推進不受影響"
  branch_costs:
    note: "各分支代價見第 3 節分支矩陣；分支一經選定寫入 world_flags，不可回溯"
  sensory_hooks:
    - "聯動 environment.yaml 對應 sub_zone 的光照/濕度/聲景（森林換位提示音、旅店暖光、巨樅雪聲）"
  persistence: "save-schema world_flags"
```
