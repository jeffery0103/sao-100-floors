---
quest_id: "quest-f046-white-blade"
floor: 46
strata_act: 5
title_zh: "白無衣的舊刀"
title_en: "The Old Blade of Bai Wuyi"
quest_type: "支線任務"
recommended_level: 63
estimated_duration_min: 30
cross_floor_thread: ""
prerequisites:
  - "已在北門月洞完成白榆的讀框景教學"
  - "建議等級 Lv.61–65"
world_flags_set:
  - "flag_f046_builders_sketch_found"   # 取得手稿時由路線事件 route_f046_steel_pillar_channel_sketch_found 寫入；本任務亦宣告此旗標（見 world-flags.yaml set_by）
ai_assisted: true
ai_workflow: "AI 依 README（白家一脈、孤石鋼柱隱藏水道、第八觀景點）與 design-spec.yaml（水道每 40 m 爬梯、low 時段限制）草擬小篇幅支線；獎勵對齊 Act V 經濟帶、不發裝備；層主已逐字審校（PR #692）"
human_curator: "@olivervvvv"
---

# 📜 支線任務：白無衣的舊刀

> 刀背上那排刻痕，白家傳了幾百年，沒人知道是什麼。答案不在刀上，在水裡。

## 1. 劇情核心與情感張力（Synopsis & Stakes）

白榆家裡留著一把白無衣用過的舊刀：刀鞘裂了，刀身三處崩口，刀背上一排細密的刻痕 — 五道長痕、一道短痕。白家只傳下「這是老祖宗刻的」，沒傳下意思。真相是：將軍造園時拿這把刀當尺，刻痕記的是孤石鋼柱隱藏水道裡藏手稿的位置。

情感核心不是寶物，是白榆那句「刀放對地方比拿在手上重要」。玩家幫他找到的不是刀的用途，而是刀**該被放在哪裡** — 他要等到破關彩蛋那天才真的把它放下。

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）

- **觸發**：完成讀框景教學後，於午後到竹徑旁白榆家拜訪。
- **感官開場**：竹徑旁的小院只有一張矮桌、一塊磨刀石、一盆清水。白榆把舊刀橫放在桌上，不出鞘，只把刀背轉向玩家。竹梢沙沙作響，刀背的刻痕裡積著幾百年擦不掉的暗色。他說：「老祖宗刻的。我看不懂。你看。」

## 3. 分幕劇本

### 第一幕：刀背

白榆讓玩家拓下刀背刻痕（取得道具「白家刀背拓本」）。他只知道一件事：將軍造園那幾年，刀不離身。

### 第二幕：誰看得懂

刻痕的意思有兩條線索，依世界狀態給出其一：

- **霍廣**（未寫入 `flag_f046_gates_forced_open` 時）：看了拓本，用竹竿敲兩下地：「這是量東西的。師父說將軍量水道用的是刀，不是竹竿。」
- **溫晴的茶客**（`flag_f046_gates_forced_open` 成立時，霍廣拒絕協助）：常客機制下，有湯屋夥計說起「孩子們在孤石那邊的水道裡數過，每隔一段就有一座梯子」。

### 第三幕：水道裡數梯子

1. 水位 low 時，從 vp6 照影亭讀出孤石鋼柱隱藏水道的入口（見 `design-spec.yaml` `risk_reward_routes`）。
2. 水道每 40 m 有一座通往竹徑的爬梯。刻痕的讀法：**一道長痕 = 一座梯子，一道短痕 = 半段（20 m）**。從入口數到第五座梯子，再往前 20 m（距入口 220 m），右側壁上有一塊鬆動的砌石。
3. 砌石後是一只蠟封陶罐，罐裡用油布包著**白無衣的造園手稿**。取出手稿即觸發路線事件 `route_f046_steel_pillar_channel_sketch_found`，寫入 `flag_f046_builders_sketch_found`（解鎖第八觀景點；Boss 戰漣漪遮蔽 3 秒 → 1.5 秒）。
4. 時間壓力：守舊規世界裡，水道只在 120 分鐘 low 時段內可進，收水前 10 分鐘閘房掛鈴響、苔線開始滲水；來不及就從最近的爬梯撤到竹徑，不致死。

> 若玩家先前已自行探索水道取得手稿，第三幕自動跳過，直接進第四幕。

### 第四幕：刀該放的地方

玩家把手稿帶回給白榆。手稿頁邊畫著同樣的五長一短刻痕，旁邊是一座亭欄的草圖 — 第八觀景點的石欄。白榆看了很久，把刀收回鞘裡：「原來是這裡。」玩家問他要不要現在就去，他搖頭：「還不是時候。」

完成本支線後，白榆會在破關彩蛋《雨後韶華》中出現（見 [`quest-f046-after-rain.md`](./quest-f046-after-rain.md)）。

## 4. 世界狀態變更、獎勵與跨層伏筆

- **寫入狀態旗標**：`flag_f046_builders_sketch_found`。取得手稿時由路線事件 `route_f046_steel_pillar_channel_sketch_found` 寫入；本任務引導玩家走到那裡，並在 frontmatter `world_flags_set` 宣告此旗標（終點 `E_completed` 以文字註記重述）（與 [`world-flags.yaml`](./world-flags.yaml) `set_by` 一致）。玩家先前已自行取得手稿時，旗標早已為 true，重複寫入不改變狀態。
- **任務內狀態**：完成後記錄 `quest-f046-white-blade = completed`，作為破關彩蛋中白榆是否在場的條件。
- **合規獎勵**（Act V 經濟帶內，不發裝備、不給舊刀）：
  - 6,000 Col。
  - 「白家刀背拓本」（道具，無戰鬥數值；持有時水道內的爬梯會在小地圖上標出編號）。
  - EXP：里程碑保底，約當 Lv.63 升級所需的 2%（支線取低）。
  - 水道內的溫泉淬火鋼原礦與鉚釘碎片照 `design-spec.yaml` 路線獎勵掉落，本任務不加量。
- **跨層伏筆**：無。

## 5. 狀態機規格（State Machine）

```yaml
quest_state_machine:
  quest_id: "quest-f046-white-blade"
  initial_state: "S0_available"
  variables:
    rubbing_taken: false
    hint_source: null          # null / huo_guang / tea_customer
  states:
    - id: "S0_available"
      note: "已完成白榆讀框景教學"
    - id: "S1_blade_shown"
      note: "午後拜訪白榆家，取得白家刀背拓本"
    - id: "S2_meaning_found"
      note: "從霍廣或茶客得知刻痕是量水道的"
    - id: "S3_channel_search"
      note: "水位 low 時進入孤石鋼柱隱藏水道，數到第五座梯子再前進 20 m"
    - id: "S4_sketch_returned"
      note: "持手稿回到白榆家"
    - id: "E_completed"
      terminal: true
      flag_note: "world_flag.flag_f046_builders_sketch_found = true（宣告見 frontmatter）"
  transitions:
    - from: "S0_available"
      to: "S1_blade_shown"
      when: "午後於白榆家對話"
    - from: "S1_blade_shown"
      to: "S2_meaning_found"
      when: "未寫入 flag_f046_gates_forced_open 時向霍廣出示拓本；或 flag_f046_gates_forced_open 成立時於茶寮累計光顧觸發茶客閒話"
    - from: "S2_meaning_found"
      to: "S3_channel_search"
      when: "water_state = low 且自 vp6 讀出水道入口並進入"
    - from: "S3_channel_search"
      to: "S4_sketch_returned"
      when: "取得白無衣造園手稿（route_f046_steel_pillar_channel_sketch_found 觸發）"
    - from: "S1_blade_shown"
      to: "S4_sketch_returned"
      when: "flag_f046_builders_sketch_found 已為 true（玩家先前自行取得手稿）"
    - from: "S2_meaning_found"
      to: "S4_sketch_returned"
      when: "flag_f046_builders_sketch_found 已為 true"
    - from: "S4_sketch_returned"
      to: "E_completed"
      when: "與白榆對話，看完手稿頁邊的刻痕與石欄草圖"
  failure_and_rollback:
    - in: "S3_channel_search"
      failure: "low 時段結束前未取得手稿"
      rollback: "水位回升，經最近爬梯撤到竹徑，不致死；留在 S3，下一次 low 重試"
    - in: "S3_channel_search"
      failure: "數錯梯子，在錯誤位置敲壁"
      rollback: "無懲罰，只是找不到；拓本可隨時重看"
```
