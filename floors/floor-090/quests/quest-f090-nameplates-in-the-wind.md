---
quest_id: "quest-f090-nameplates-in-the-wind"
floor: 90
strata_act: 9
title_zh: "風中未完名冊"
title_en: "Nameplates in the Wind"
quest_type: "支線任務"
estimated_duration_min: 30
cross_floor_thread: "長線三：前線攻略組的「未完名冊」"
prerequisites: []
world_flags_set:
  - "flag_f090_nameplate_hung"
  - "flag_f090_roster_promise_engraved"
  - "flag_f090_roster_promise_blank"
ai_assisted: true
ai_role: "依『出征立約青銅牌』與守燈人託付迴廊設定編寫跨層支線，並維持與 F080 / F099 軟聯動"
---

# 📜 跨層支線：風中未完名冊（Nameplates in the Wind）

## 1. 劇情核心與情感張力（Synopsis & Stakes）

南側觀景長廊結霜鐵欄上的「出征立約青銅牌」有一條全城默認的嚴格規矩：**只有踏出北門、真正跨入 F90–F99 戰場的人，才能掛上自己的牌；活著走回來親手取下，死在上面的人則永遠留在風裡，替他繼續看著下方 89 層萬家燈火**。層主 **`TOMMYKM`（KM）** 每日黃昏都會提著煤油燈逐枚擦拭那些再也沒人來取的牌。

這回在守燈人託付迴廊與觀景長廊徘徊的，是從第 25 層撐到第 82 層、卻因右手神經模擬震傷被迫退居二線的老劍士**葛倫（Glenn）**。他沒有資格再出北門掛出征牌，卻請求 `TOMMYKM` 替他在「託付迴廊」留一塊白鋼紀念牌——牌上想寫的不是陣亡戰友，而是**現實裡等了他兩年半、卻在進遊戲前大吵一架還沒和好的妹妹「美羽」**。

---

## 2. 觸發條件與跨層軟聯動（Trigger & Cross-Floor Hook）

- **觸發地點**：南側白大理石燈火觀景長廊「出征立約名牌鐵欄」或「守燈人託付迴廊」，與 **`TOMMYKM`** 對話。
- **F080 跨層軟聯動彩蛋**：
  - 若玩家持有 `flag_f080_unwritten_roster_engraved`（第 80 層星穹觀測懸橋刻名事件），`TOMMYKM` 會自工具盒取出隨雲帆信使送來的副本青銅牌（刻有 `flag_f080_roster_name`），當場鑲上白鋼防斷邊框並輕敲 `T·KM` 校準印，邀你親手掛在觀景長廊鐵欄最避風的專設記念段。
  - 無前置旗標時，本任務以尋回強風吹落外環的備用素牌並協助葛倫展開，100% 獨立可玩。

---

## 3. 分幕實機步驟與互斥分支

### Step 1：外環星海懸廊尋回墜牌
昨夜平流層陣風扯斷了託付箱外三枚剛打磨好的素牌，被捲進外環 `750–775 m` 露天鋼道東段。玩家須逆風搜尋取回（可戰鬥驅離 2 隻鋼索滑翔獵犬，或看準陣風間隙潛行拾取）。

### Step 2：校準台抉擇（互斥寫入 `flag_f090_roster_promise_*`）
回到白鋼鑄鐘坊的 `TOMMYKM` 校準台，葛倫坦承自己不是怕死，而是怕第 100 層一打通、脫下頭盔後根本沒勇氣推開現實家門。玩家與 `TOMMYKM` 的回應將決定這枚牌的歸屬：

- **分支 A — 刻下歸途之約（`flag_f090_roster_promise_engraved`）**：鼓勵葛倫把這塊牌當成「回家的欠條」而非遺書；他刻下妹妹縮寫，由 `TOMMYKM` 打上 **`T·KM`** 鋼印鎖入託付迴廊，葛倫隨即振作加入白鋼街後勤協助修盾。
- **分支 B — 留作空白素牌（`flag_f090_roster_promise_blank`）**：同意把名字留到醒來後親口呼喚；`TOMMYKM` 只在背角打上極小 `T·KM` 編號，葛倫帶走拓片並約定第 99 層決戰前夜親自上來送行。

### Step 3：黃昏守燈試音（寫入 `flag_f090_nameplate_hung`）
暮色低垂，觀景長廊結霜鐵欄的青銅牌隨冷風輕撞。`TOMMYKM` 輕按著刻有自己名字的開拓青銅牌低語：*「活著回來的人把牌拿走，沒回來的人我替他擦亮——直到下面八十九層的燈全都能回到陽光底下。」*

---

## 4. 獎勵與跨層延續
- **寫入旗標**：`flag_f090_nameplate_hung` ＋ 互斥 `flag_f090_roster_promise_engraved` / `flag_f090_roster_promise_blank`。
- **合規獎勵**：`18,000 Col`、`112,000 EXP`、解鎖 `TOMMYKM` 首次免費 **`T·KM` 防磨損配重校準**與紀念外觀「青銅聽風扣」。
- **跨層銜接**：直接匯入 **F099《天頂之門》刻名迴廊與送行廣場**。
