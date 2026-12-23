---
quest_id: "quest-f016-empty-shell"
floor: 16
strata_act: 2
title_zh: "換殼者留下的空殼"
title_en: "The Empty Shell Left Behind"
quest_type: "支線任務 / 野外菁英情報前置"
estimated_duration_min: 45
cross_floor_thread: ""
prerequisites:
- "完成《最後一桶清水》第一幕或抵達迷宮入口"
- "建議等級 Lv.30–32"
world_flags_set:
- "flag_f016_shell_to_smith"
- "flag_f016_shell_to_water_office"
- "flag_f016_shell_kept_as_shield"
- "flag_f016_hermit_shell_intel"
ai_assisted: true
ai_workflow: "The Strike Hermit 為遊戲版名稱錨點；空殼事件、人物與獎勵全為本計畫原創"
human_curator: "@roblox01011"
---

# 📜 劇本與任務：換殼者留下的空殼

> 空殼事件與 Boss 情報解法均為原創；不移植遊戲版道具封印或火弱點。

> 迷宮入口外躺著一具完整的空殼，殼縫裡還卡著鹽與濕木。攻略組想拆它研究弱點，水務官想拿它當蓄水槽，鍛造師想把它做成盾——同一具空殼，三種活法。

## 1. 劇情核心與情感張力

鹽閘迷宮塔入口外發現換殼隱者蛻下的空殼。巴魯想拆殼研究殼縫與根索，塔莉亞想把空殼改成臨時蓄水槽緩解配給，攻略組則希望玩家把空殼做成盾面帶進 Boss 房。空殼只有一具，交給誰會改變 Boss 戰準備與汲脈鎮生活。

## 2. 觸發條件與感官開場

- **觸發**：迷宮入口水閘旁，空殼半埋在鹽泥中，殼面凝露與鹽粉同時存在。
- **感官開場**：空殼內傳來水滴回音，巨鋏留下的夾痕切斷鹽殼大道邊緣的警戒繩；風吹過殼縫，聲音像有人在裡面呼吸。

## 3. 分幕與分支

### 第一幕：量殼

玩家測量殼縫、根索結與巨鋏夾痕，確認空殼同時帶有鹽殼與濕木殼特徵，推測 Boss 會換殼且弱點隨殼態改變。完成測量寫入 `flag_f016_hermit_shell_intel`，Boss 房情報板更新。

### 第二幕：空殼歸屬

- **分支 A（交給鍛造師）**：巴魯拆殼研究，解鎖耐鹽蝕盾面與殼縫突刺情報；寫入 `flag_f016_shell_to_smith`，鹽工坊新增換殼裝備維護。
- **分支 B（交給水務官）**：塔莉亞把空殼改成蓄水槽，配給壓力下降、清水價格下降；寫入 `flag_f016_shell_to_water_office`，但 Boss 情報只保留基礎版。
- **分支 C（自己保留）**：把空殼做成盾面帶進 Boss 房，巨鋏夾擊時可抵擋一次並製造卡鋏窗口；寫入 `flag_f016_shell_kept_as_shield`，盾面在 Boss 戰後破損。

### 第三幕：殼的用途

無論交給誰，空殼都會在汲脈鎮留下痕跡：工坊的盾、水務的槽，或攻略組的傳說。結語：「隱者不要的殼，人類拿來活命。」

```yaml
quest_state_machine:
quest_id: "quest-f016-empty-shell"
initial_state: "S0_available"
states:
- {id: "S0_available", note: "迷宮入口發現空殼"}
- {id: "S1_measure_shell", note: "測量殼縫、根索結與夾痕"}
- {id: "S2A_shell_to_smith", note: "交給巴魯拆殼研究"}
- {id: "S2B_shell_to_water_office", note: "交給塔莉亞改蓄水槽"}
- {id: "S2C_shell_kept", note: "做成盾面保留"}
- {id: "S3_resolved", note: "Boss 情報板更新"}
transitions:
- {from: "S0_available", to: "S1_measure_shell", when: "調查空殼"}
- {from: "S1_measure_shell", to: "S2A_shell_to_smith", when: "選擇交給鍛造師", set_flag: "flag_f016_hermit_shell_intel"}
- {from: "S1_measure_shell", to: "S2B_shell_to_water_office", when: "選擇交給水務官", set_flag: "flag_f016_hermit_shell_intel"}
- {from: "S1_measure_shell", to: "S2C_shell_kept", when: "選擇自己保留", set_flag: "flag_f016_hermit_shell_intel"}
- {from: "S2A_shell_to_smith", to: "S3_resolved", when: "拆殼研究完成", set_flag: "flag_f016_shell_to_smith"}
- {from: "S2B_shell_to_water_office", to: "S3_resolved", when: "蓄水槽完成", set_flag: "flag_f016_shell_to_water_office"}
- {from: "S2C_shell_kept", to: "S3_resolved", when: "盾面完成", set_flag: "flag_f016_shell_kept_as_shield"}
failure_rules:
- "測量失敗可重新調查，不鎖死分支"
- "盾面只在 Boss 戰生效一次，破損後不返還空殼"
```

## 4. 世界狀態、獎勵與伏筆

- **旗標影響**：`flag_f016_shell_to_smith` 解鎖耐鹽蝕維護與完整殼縫情報；`flag_f016_shell_to_water_office` 使清水降價；`flag_f016_shell_kept_as_shield` 提供 Boss 戰一次性卡鋏窗口；`flag_f016_hermit_shell_intel` 更新 Boss 情報板。
- **合規獎勵**：3,800 Col、換殼隱者硬殼碎片 ×2、濕木硬根 ×3。
- **上下層銜接**：空殼的耐鹽蝕處理承接第 15 層防鏽鐵匠克勞斯的鹽浴回火工藝（其源頭可追溯至第 14 層「風切」銘文長線）；與下層守層 Boss 斷潮重螯・克萊斯的鹽晶甲殼對照，攻略組第一次系統化記錄「甲殼類 Boss 弱點隨殼態改變」。測量數據隨水位帳本送往第 17 層，不替上層定主題。
