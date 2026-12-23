---
quest_id: "quest-f046-garden-kept-for-whom"
floor: 46
strata_act: 5
title_zh: "園子為誰而留"
title_en: "For Whom the Garden Was Kept"
quest_type: "主線戰役"
recommended_level: 61
estimated_duration_min: 75
cross_floor_thread: "F048 琳達斯溫泉淬火鋼工匠鏈（湯淬谷淬火工坊是否停產）"
prerequisites:
  - "抵達第 46 層藏春城"
  - "建議等級 Lv.61–65"
world_flags_set:
  - "flag_f046_sluice_schedule_kept"
  - "flag_f046_gates_forced_open"
ai_assisted: true
ai_workflow: "人類層主定前提（親王砸閘、三閘鎖死、舊規只剩霍廣記得）與兩個互斥結局的代價；AI 依 world-flags.yaml、environment.yaml、design-spec.yaml 寫狀態機、轉移條件與回退，並逐條對齊旗標 ID 與水位時段數字；層主已逐字審校（PR #692）"
human_curator: "@olivervvvv"
---

# 📜 主線戰役：園子為誰而留

> 水園的水最後排進湯淬谷。當年有人不打招呼就把它放了下去；現在輪到你決定，要先打招呼，還是也直接放。

數字來源：水位與放水時段見 [`environment.yaml`](../environment.yaml) `gameplay_modifiers.water_state`；旗標效果見 [`world-flags.yaml`](./world-flags.yaml)；路線長度與失敗狀態見 [`design-spec.yaml`](../design-spec.yaml)。本檔只引用，不另定義。

## 1. 劇情核心與情感張力（Synopsis & Stakes）

攻略組抵達藏春城時，天青水園的三座水閘鎖死在高水位（1.6 m）。最短的汀步（450 m）泡在水裡，孤石鋼柱的隱藏水道也進不去。城裡人只記得一句話：「開閘會淹谷。」— 因為前朝的親王曾派人趁夜砸閘，水沖垮池岸，一路灌進湯淬谷，淹了淬火工坊。

**資訊差**：問題從來不是「能不能開閘」，而是「開閘前有沒有先打招呼」。老造園匠霍廣記得舊規：先通知工坊清空淬火池，等回話，再按時排水。當年那一夜之所以成災，是因為沒有人通知谷裡。

**人性代價**：守舊規要花時間去說服一個不信任園子的工坊，換來的是每天只有三個時段能走汀步；砸開閘門則立刻打通全園，代價由湯淬谷的人付 — 工坊淹 3 天、城裡漲價 20%，而霍廣會把你當成當年那群人。兩條路都能通關，只是一條讓園子為「所有人」留著，一條讓園子只為「攻略」留著。

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）

- **觸發（任一）**：
  1. 首次從 vp2 柳岸直櫺窗看出去，框裡本該是汀步的位置只有一片平靜的水面。
  2. 在點茶茶寮詢問溫晴水園或水閘的事。
- **感官開場（聯動 `environment.yaml`）**：柳岸邊幾乎無風，池面像一張畫紙，對岸的亭子清清楚楚，卻沒有一條路走得過去。直櫺窗的木格冰涼帶水氣；水面倒映出上方第 47 層的鋼鐵底盤。遠處閘房傳來一聲很輕的鐵鏈摩擦 — 霍廣正在替配重鏈上油，四十年來每天都是這個時刻。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）

### 第一幕：鎖死的閘

玩家在閘房看見三座水閘、三條上了油卻從沒動過的配重鏈，以及閘房牆上的石刻（無字碑傳說的城裡人版本）。霍廣只說：「城裡不准。」追問有沒有別的辦法，他用竹竿敲兩下地，反問：「你看得懂園子嗎？」

### 第二幕：讀懂園子，才聽得到舊規

霍廣要玩家去三個觀景點，回來說出框裡的路（考驗）：

1. **vp1 北門月洞**：竹徑起點（白榆清晨教的就是這一處；學過的玩家可直接通過）。
2. **vp3 聽風亭**：廊橋前半段。
3. **vp4 竹深月洞**：竹徑後半段。

站偏超過 0.6 m 就對不齊；走錯路踩進軟泥，依 `failure_states.off_route_silt` 處理（20 秒內沒被拉出就送回最近觀景點，二擇一扣 Col 10% 或主武器耐久 15%），考驗進度保留。三處都答對後，霍廣說出舊規全文：

> 先派人到湯淬谷，叫工坊把淬火池清空，等他們回話。卯時正、午時正、酉時正開閘，各排兩個時辰。收水前一刻多鐘，敲閘房的鈴。
> 水是要排的，不是要放的。

接著他說：「工坊不點頭，我不開。我也不會去求他們。」

### 第三幕：抉擇（互斥）

- **分支 A — 守舊規（說服與試排）**：
  1. 到湯淬谷淬火工坊找鐵匠頭。工坊只記得「園子的水淹過我們」，拒絕。
  2. 玩家說服的方式二擇一：
     - **A1 疏渠**：清出工坊下游被淤泥與落石堵住的舊排水渠（渠中有竹鼠群與落石，戰鬥與搬運），證明水進谷後有路可走。
     - **A2 帶話**：把霍廣說的舊規逐條轉述（需已在第二幕聽完全文），並帶工坊的人到閘房親眼看那三條上了四十年油的配重鏈。鐵匠頭會說：「這老頭子守了四十年，就是在等人來講這句話。」
  3. **試排**：工坊點頭後，下一個放水時刻前 60 分鐘，玩家必須親自把「開閘通知」送到工坊，並帶回工坊「池已清空」的回話給霍廣。霍廣準時開閘，水位降到 0.2 m，汀步露出。玩家要在這一次 120 分鐘的低水位內，走汀步到 vp7 待晴亭再回到岸上（往返 900 m），同時看著閘房掛鈴的時間 — 這是在教玩家「回程要算時間」。
  4. 試排成功 → **結局 A**。

- **分支 B — 砸開閘門**：
  1. 玩家在閘房表示要直接砸斷配重鏈。霍廣只說一次：「砸了就修不回來，谷裡要淹幾天。」然後背對玩家。
  2. 系統二次確認（明示：不可逆、工坊淹 3 天、物價上漲 20%、霍廣不再協助）。
  3. 確認後玩家依序砸斷三條配重鏈（每條耐久 600，打擊類武器傷害 ×1.5；每次揮擊照常消耗武器耐久）。第一條斷的那一刻閘板就卡死，水聲轟然灌下。
  4. 三條全斷 → **結局 B**。

### 第四幕：餘韻

- **結局 A**：當天傍晚，湯淬谷的鐵匠頭第一次走進點茶茶寮，跟霍廣同桌喝了一盞。霍廣在下一個空檔開始修待晴亭的石階。閘房每天三次響鈴，成了城裡新的時刻。
- **結局 B**：水聲從園子一路滾到湯淬谷。茶寮門口貼出漲價告示，溫晴先道歉再報價。霍廣每天清晨還是去閘房，對著斷鏈坐一個時辰，然後去谷裡幫忙清淤，不收錢，也不跟任何人提閘門。

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）

- **寫入狀態旗標**（ID 與 [`world-flags.yaml`](./world-flags.yaml) `set_by` 一致，互斥）：
  - 結局事件 `quest_f046_garden_kept_for_whom_schedule` → `flag_f046_sluice_schedule_kept`
  - 結局事件 `quest_f046_garden_kept_for_whom_force` → `flag_f046_gates_forced_open`
- **持久化變化**：
  - A：水位每日 06:00、12:00、18:00 起各 low 120 分鐘，其餘 high；霍廣 1 個遊戲日內修好待晴亭石階，Boss Phase 2 兩座觀測亭可用；湯淬谷照常營業；閘房掛鈴每日 07:50、13:50、19:50 響。
  - B：水園永久 low；工坊淹水 3 天、溫泉淬火鋼停產、旅店與茶寮漲價 20%；汀鷺增加；霍廣拒絕協助，Boss Phase 2 只有照影亭，但殿前池水淺、碑頂偶爾露出，前排前搖 1.0 秒 → 1.6 秒（見 `boss.md`）。
- **未抉擇時**：主線可擱置。水位維持 high，竹徑與廊橋仍可抵達無字殿；Boss Phase 2 只有照影亭可用，且沒有碑頂提示。
- **合規獎勵**（Act V 經濟帶內，不發裝備）：
  - 結局 A：16,000 Col、溫泉淬火鋼原礦 ×3、工坊鐵匠頭的「淬火池鑰」（道具，無數值；湯淬谷淬火委託費 -10%）。
  - 結局 B：16,000 Col、溫泉淬火鋼原礦 ×1（淹水前搶出的存貨）。少的那兩份礦和那把鑰匙，就是這條路的代價之一。
  - EXP：里程碑保底，約當 Lv.63 升級所需的 3%（主線取高）。
- **跨層伏筆**：`flag_f046_gates_forced_open` 成立的 3 天內，F048 溫泉淬火鋼供貨中斷；建議 F048／F050 層主接力時讀取此旗標調整商路物價（僅建議，不寫入他層）。

## 5. 狀態機規格（State Machine）

```yaml
quest_state_machine:
  quest_id: "quest-f046-garden-kept-for-whom"
  initial_state: "S0_available"
  variables:
    viewpoint_trials_passed: []      # 子集：vp1_north_gate / vp3_wind_pavilion / vp4_bamboo_moon_gate
    persuasion_method: null          # null / drain_channel / relay_old_rule
    notice_delivered_for_slot: null  # null / "06:00" / "12:00" / "18:00"
    trial_crossing_done: false       # 試排時段內汀步往返 vp7 是否完成
    chains_broken: 0                 # 0–3
  states:
    - id: "S0_available"
      note: "三閘鎖死於 high；玩家尚未接觸主線"
    - id: "S1_locked_gates"
      note: "玩家到過閘房、看過石刻，霍廣只說『城裡不准』"
    - id: "S2_viewpoint_trial"
      note: "霍廣要求玩家讀懂 vp1、vp3、vp4 三處框景並說出框內的路"
    - id: "S3_old_rule_disclosed"
      note: "霍廣說出舊規全文；兩個分支在此同時開放，玩家可自由切換，直到觸發不可逆點"
    - id: "S4A_workshop_persuasion"
      note: "湯淬谷工坊鐵匠頭拒絕；玩家以 A1 疏渠或 A2 帶話說服"
    - id: "S5A_trial_release"
      note: "工坊點頭；等待下一個放水時刻，先送通知、帶回回話，再於 120 分鐘 low 內完成汀步往返 vp7"
    - id: "S4B_force_confirm"
      note: "玩家在閘房表示要砸閘；霍廣警告一次並背對；系統二次確認"
    - id: "S5B_chains_breaking"
      note: "不可逆：已確認砸閘，依序砸斷三條配重鏈"
    - id: "E_schedule"
      terminal: true
      outcome_event: "quest_f046_garden_kept_for_whom_schedule"
      flag_note: "world_flag.flag_f046_sluice_schedule_kept = true（宣告見 frontmatter）"
    - id: "E_force"
      terminal: true
      outcome_event: "quest_f046_garden_kept_for_whom_force"
      flag_note: "world_flag.flag_f046_gates_forced_open = true（宣告見 frontmatter）"
  transitions:
    - from: "S0_available"
      to: "S1_locked_gates"
      when: "首次自 vp2 柳岸直櫺窗看見汀步沒入水中，或向溫晴詢問水閘；並進入閘房"
    - from: "S1_locked_gates"
      to: "S2_viewpoint_trial"
      when: "玩家追問霍廣『有沒有別的辦法』"
    - from: "S2_viewpoint_trial"
      to: "S3_old_rule_disclosed"
      when: "viewpoint_trials_passed 含全部三處；已由白榆教過 vp1 的玩家，vp1 自動計入"
    - from: "S3_old_rule_disclosed"
      to: "S4A_workshop_persuasion"
      when: "玩家到湯淬谷淬火工坊與鐵匠頭對話"
    - from: "S4A_workshop_persuasion"
      to: "S5A_trial_release"
      when: "persuasion_method = drain_channel 且舊排水渠清通；或 persuasion_method = relay_old_rule 且鐵匠頭已隨玩家到閘房看過配重鏈"
    - from: "S5A_trial_release"
      to: "E_schedule"
      when: "notice_delivered_for_slot 等於本次放水時刻（於開閘前 ≥ 60 分鐘送達並帶回回話），且 trial_crossing_done = true（在該次 low 120 分鐘內回到岸上）"
    - from: "S3_old_rule_disclosed"
      to: "S4B_force_confirm"
      when: "玩家在閘房選擇『砸斷配重鏈』"
    - from: "S4A_workshop_persuasion"
      to: "S4B_force_confirm"
      when: "說服過程中玩家放棄，回閘房選擇『砸斷配重鏈』"
    - from: "S5A_trial_release"
      to: "S4B_force_confirm"
      when: "試排完成前，玩家回閘房選擇『砸斷配重鏈』（工坊已點頭的關係作廢，鐵匠頭對話改為責備）"
    - from: "S4B_force_confirm"
      to: "S5B_chains_breaking"
      when: "玩家通過系統二次確認"
    - from: "S5B_chains_breaking"
      to: "E_force"
      when: "chains_broken = 3"
  point_of_no_return:
    - state: "S5B_chains_breaking"
      reason: "第一條配重鏈斷裂時閘板即卡死於全開；此後不得回到任何 A 分支狀態"
    - state: "E_schedule"
      reason: "結局 A 寫入後，霍廣為三閘換上新鎖與護欄，配重鏈不再可互動；B 分支永久關閉"
  failure_and_rollback:
    - in: "S2_viewpoint_trial"
      failure: "站位偏離 > 0.6 m 讀錯路，或走出真路陷入軟泥"
      rollback: "依 design-spec.yaml failure_states.off_route_silt 送回最近觀景點並二擇一扣罰；已通過的觀景點保留，不回退狀態"
    - in: "S4A_workshop_persuasion"
      failure: "A1 疏渠途中隊伍全員 HP 歸零被強制傳回藏春城"
      rollback: "已清通的渠段保留（以 25% 為一段存檔），留在 S4A"
    - in: "S5A_trial_release"
      failure: "未在開閘前 ≥ 60 分鐘把通知送到工坊並帶回回話"
      rollback: "霍廣不開閘：『沒回話，不開。』notice_delivered_for_slot 重置為 null，留在 S5A 等下一個放水時刻"
    - in: "S5A_trial_release"
      failure: "low 120 分鐘結束時玩家仍在汀步或水道中（未回岸）"
      rollback: "水位回升不致死：汀步上的玩家被水推回最近岸邊並承受 off_route_silt 同等扣罰；水道中的玩家可由每 40 m 爬梯撤到竹徑。trial_crossing_done 維持 false，留在 S5A，下一次放水重試（仍需重新送通知）"
    - in: "S5B_chains_breaking"
      failure: "玩家中途離開閘房區域或下線"
      rollback: "chains_broken 進度保留，狀態停在 S5B，不可回到 A 分支；水園在 chains_broken ≥ 1 時即視為 low，但旗標於三條全斷時才寫入"
    - in: "any_non_terminal"
      failure: "玩家擱置主線"
      rollback: "無時限；水位維持 high（S5B 中 chains_broken ≥ 1 者為 low），Boss 戰照常可挑戰"
  mutual_exclusion:
    flags: ["flag_f046_sluice_schedule_kept", "flag_f046_gates_forced_open"]
    rule: "同一世界只會寫入其中一個；寫入後主線關閉，另一結局事件不可觸發"
```

## 6. 因果檢核（為什麼兩個結局都合理）

- **水往哪裡去**：兩個結局裡，水都排進湯淬谷。差別只在工坊有沒有事先清空淬火池 — 守舊規時工坊每次都先清池，所以不淹；砸閘時閘板卡在全開、水不停地流，工坊來不及清，就淹了 3 天。
- **為什麼霍廣不自己開**：鎖閘是城裡的決定，舊規需要工坊配合；他守了四十年沒開，是因為沒人把兩頭重新接起來，不是因為他不會開。
- **為什麼砸閘還會有人選**：永久 low、汀步與水道隨時可走、回程不用算時間，Boss 戰前排還能看碑頂。對只想快點過層的攻略組，這是真實的誘惑。
