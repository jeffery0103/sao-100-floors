---
quest_id: "quest-f005-main-01-sterile-rules"
floor: 5
strata_act: 1
title_zh: "無菌圈的規矩"
title_en: "The Rules of the Sterile Ring"
quest_type: "主線戰役"
estimated_duration_min: 45
cross_floor_thread: ""
prerequisites:
  - "抵達第 5 層卡爾路因（轉移門）"
  - "建議等級 Lv.13"
world_flags_set:
  - "flag_f005_sterile_rule_learned"
  - "flag_f005_vat_rented"
  - "flag_f005_first_strain_cultured"
ai_assisted: true
ai_workflow: "層主定任務目標與教學節奏；AI 協助擴寫分支與五感開場；考據對照 environment.yaml 與 design-spec.yaml 數值一致性"
human_curator: "@Dawnowo1101"
---

# 📜 劇本與任務：無菌圈的規矩

> 乾燥的城、潮濕的世界。第一堂課不是揮劍，是學會怎麼把蓋子蓋好。

## 1. 劇情核心與情感張力（Synopsis & Stakes）
卡爾路因是一座靠『乾』活著的城。玩家要先學會過熏蒸門、租槽、戴手套；然後才被允許出圈去採集第一批菌株。涅爾守規矩不是潔癖，而是三年前一次雜菌報廢的後遺症；玩家的第一個選擇，是要不要把她的規矩當作理所當然。

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）
- **觸發**：玩家首次抵達卡爾路因；與涅爾在培養槽大廳對話。
- **感官聯動**：`environment.yaml` 無菌圈濕度 28%、溫度 22°C；熏蒸門的銅鈴與蒸氣聲；培養槽大廳暖濕的酒糟味與咕嚕聲。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）
- **第一幕：北熏蒸門與無菌規矩**
  玩家從無菌圈廣場走向**北熏蒸門**（或南熏蒸門）進出無菌圈。第一次出圈再返回時須通過熏蒸（全層規格約 40 秒；Demo 蒸氣廊道附場景優先 ducking 聲景）。學會規則：圈內不得開啟培養槽以外的菌種容器。
- **第二幕：租槽與出北門採集菌毯帶**
  - 涅爾教導戴無菌手套、檢查槽蓋；玩家付 60 Col 租小槽（Demo 對應無菌圈廣場培養槽 `(13.4, -10.5)`，互動半徑 `2.5 m`）。
  - 玩家經**北熏蒸門**踏入**螢光菌毯帶**（大世界外環），採集三種菌株：螢盞菌、苦帽菌、靜苔（靜苔位於北隘口岩縫；Demo 大世界另設 3 處野生菌株採集點，培養對應：靜苔→培養抑制劑、螢盞菌→菌燈油、鐵鏽絲→礦脈探測液）。
  - **分支 A（直接採集）**：在退縮期出圈，風險低，但採集量有限。
  - **分支 B（夜間採集）**：夜晚菌毯發光強、收益高，但蔓延期之後菌毯走廊變難走，需面罩。
  - **分支 C（偷懶）**：在圈外開蓋「看看菌株」——該批菌株報廢，涅爾會冷靜地要求重來，但不罰款；這是教學失敗而非懲罰。
- **第三幕：第一批培養**
  玩家回圈、換手套、把菌株放進槽，等待培養完成（全層規格：螢盞菌 4 遊戲小時、鐵鏽絲 8 遊戲小時、靜苔 12 遊戲小時；Demo 演示值統一為 `20 s`）。完成時涅爾遞上一只小燈：『第一批成功。』

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）
- **寫入狀態旗標**：
  - `flag_f005_sterile_rule_learned`：完成熏蒸門教學；涅爾開放租槽。
  - `flag_f005_vat_rented`：已租第一只槽。
  - `flag_f005_first_strain_cultured`：第一批菌株培養成功。
- **合規獎勵**：螢盞菌照明燈（8 小時持續）、500 Col、EXP 約 3,000。不超過 Act I 標準（見 `systems/progression-curve.yaml`）。
- **通往主線第二步**：涅爾會說：『如果你想打開北隘口，就去問維奧拉。』
