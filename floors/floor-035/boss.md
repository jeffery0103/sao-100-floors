---
floor: 35
boss_id: "boss-floor-035"
name_zh: "迷森古猿王・巴魯加（本計畫原創）"
name_en: "Baruga, Ancient Ape King of the Wandering Forest (original)"
hp_bars: 5
archetype: "巨獸 / 群體協同 / 場地換位"
recommended_raid_size: 36
weaknesses: ["突刺", "葫蘆壺破壞", "換位後硬直"]
last_attack_bonus: "巴魯加的古森琥珀壺（本計畫原創）"
ai_assisted: true
---

# 👹 Boss 檔案：第 35 層守層 Boss 與聖誕活動 Boss

> **考據先行**：第 35 層守層 Boss 在原作中**未公開**——名稱、招式、LA 皆未明。本檔案的守層 Boss「迷森古猿王・巴魯加」為，以原作醉狂猿人與迷路森林一分鐘換位為母題設計。原作正典的 Boss 是聖誕活動 Boss「背教者尼可拉斯」，見本檔案後半；兩者不可混寫。

## 第一部：守層 Boss迷森古猿王・巴魯加

### 1. 外觀與登場演出（Visual & Entrance）

巴魯加是醉狂猿人的放大版：深紅色毛皮覆滿全身，背上隆起如古樹樹瘤，右手拖著一根包了鐵箍的巨木棒，左手提著人頭大小的葫蘆壺，壺身纏著發黑的繩索，走動時壺裡液體晃動的聲音在競技場裡格外清楚。牠的眼睛不盯著坦克，而是掃視全場——像在數人頭，又像在等什麼時間到。

Boss 房是圓形樹冠競技場：地面由八塊扇形木質平台拼成，平台之間是深不見底的樹冠縫隙；四周巨樹的枝條在頭頂交錯成穹頂，只漏下幾束光。推門而入時，平台接縫處傳來樹根摩擦的低響——那是本層玩家最熟悉的聲音：**換位要來了**。

### 2. 戰鬥場地與環境互動（Arena Mechanics）

- **一分鐘換位**：每 60 秒，八塊扇形平台依隨機順序重新排列（旋轉＋對調），站在接縫上的玩家會被推向相鄰平台。換位前 3 秒有樹根摩擦聲與平台邊緣的苔蘚光提示——聽得懂的人能提前站位，聽不懂的人會被洗到巴魯加面前。
- **葫蘆壺**：巴魯加的壺是可破壞部位。壺未破時，牠喝下壺中液體後攻擊附帶遲緩效果；壺被打碎後，液體灑在平台上形成滑溜區（玩家與 Boss 都會打滑），且巴魯加進入暴怒節奏。破壺時機是團隊決策，不是固定流程。
- **樹冠縫隙**：平台縫隙不會讓玩家墜落死亡（守層戰不做一擊必殺地形），但掉入縫隙會被樹枝托住、損失數秒並承受跌落傷害，期間無法輸出與治療。
- **轉移結晶**：本層 Boss 房不設結晶無效化（那是第 74 層首次出現的規則，不提前混寫）；但換位會打斷結晶讀條，撤退需要隊友掩護站位。

### 3. 階段機制與技能表（Phases & Move Set）

以下招式全為，前搖皆 ≥0.8 秒，符合計畫平衡紅線。

#### Phase 1（HP 100% ～ 65%：數人頭的古猿）

| 招式名稱 | 前搖徵兆（Telegraph） | 傷害類型 | 應對解法（Switch / 彈反 / 走位） |
|:--- |:--- |:--- |:--- |
| 橫掃木棒 | 右肩下沉、木棒拖地火花 1.0 秒 | 斬擊／打擊 | 盾衛格擋後 Switch；後排離開扇形區 |
| 葫蘆痛飲 | 仰頭舉壺 1.2 秒，壺聲變急 | 自我強化（遲緩附魔） | 集火壺部打斷，或接受強化改打防守節奏 |
| 落單者點名 | 目光鎖定離隊最遠者，低吼 0.8 秒 | 跳躍打擊 | 被點名者往坦克方向移動，隊伍收縮站位 |

#### Phase 2（HP 65% ～ 30%：換位加速）

換位間隔縮短為 45 秒，且巴魯加開始利用換位：牠會在換位瞬間跳向即將被洗到中央的平台。新增招式「樹冠落石」——牠搖晃巨樹，落果與斷枝覆蓋兩塊平台，落點有影子提示 1.0 秒。團隊必須指定一名「報時員」，專門喊換位倒數；報時員倒下，節奏就崩。

#### Phase 3（HP 30% ～ 0%：壺碎之怒）

若葫蘆壺在此階段被打碎（或 HP 降至 15% 時牠自行砸壺），巴魯加攻擊速度上升、木棒連擊增至三段，但每段之間有 0.9 秒喘息硬直——這是 Switch 輸出組的固定窗口。滑溜區擴大，走位失誤的代價變高，但 Boss 自己也會在滑溜區上踉蹌，踉蹌時突刺傷害加成。這一階段考驗的是：團隊敢不敢在最亂的時候，仍然相信報時員的聲音。

### 4. 攻略組經典戰術與翻車點

- **推薦陣型**：坦組守中央平台、Switch 輸出組分兩翼、報時員與測繪者站高處枝台、外圍組負責在換位後撈回掉隊者。
- **致命陷阱**：全隊擠在同一平台輸出——換位時整隊被洗到 Boss 正面，橫掃木棒一次帶走半隊。初見團最常見的滅團原因不是傷害不夠，是沒人報時。
- **破壺抉擇**：早破壺可避免遲緩附魔，但提前進入暴怒節奏；晚破壺節奏穩定，卻要長時間承受遲緩。兩種打法都可行，吵架的時間比打 Boss 的時間長。

### 5. 掉落物與 LA 獎勵

- **常規掉落**：古森琥珀樹脂、高地秘銀礦、地龍鱗片（對齊 Act IV 素材階梯）。
- **Last Attack Bonus**：巴魯加的古森琥珀壺——裝備型道具，飲用後短時間提升異常狀態抗性；外觀是纏著黑繩的小葫蘆。數值不超過 Act IV 標準一階。

---

## 第二部：聖誕活動 Boss（原作正典）背教者尼可拉斯

### 考據

- **出現**：2023 年聖誕夜（12 月 24 日），在迷路森林的巨型彎曲樅樹下出現；是聖誕活動的旗標 Boss（Flag Mob）。
- **外觀**：扭曲版聖誕老人，蒼白藍臉、黃白頭髮，持巨斧。
- **傳聞與真相**：活動前傳聞牠掉落能復活玩家的稀有道具；桐人獨自擊敗牠後取得**還魂聖晶石**，發現只能復活死亡約十秒內的玩家，遂將石頭交給克萊因。聖龍聯合曾前來搶奪，被風林火山擋下。
- **未明之處**：完整招式表、HP 條數在小說正典中未明示；動畫演出可作視覺參考，但不回填為正典數值。

### 本計畫活動設計

- 活動期間（聖誕前後）巨樅下每晚出現一次；森林換位規則照常運作，抵達巨樅本身就是第一道考驗。
- 招式補完（原創）：巨斧橫掃（斧刃拖雪聲為前搖）、禮物袋投擲（落地爆開成雪霧、遮蔽視線）、樅樹震落積雪（範圍提示圈）。無魔法，皆為物理攻擊。
- 掉落：還魂聖晶石為劇情唯一道具，本計畫活動不重複發放正典唯一物；原創活動獎勵改為紀念型飾品與古森琥珀樹脂，避免把正典悲劇變成可農場的復活道具。
- 設計意圖：讓玩家親身體會桐人那一夜的落差——拚命打贏之後，發現希望只有十秒。


#### 戰鬥規格【本計畫原創補充，數值待試玩調整】

- **定位**：聖誕特別活動 Boss，供回訪的高等級玩家挑戰，非本層適正內容。
- **等級**：Lv.65–72（沿用原設定，以桐人 Lv.70 單挑為錨點）。
- **建議人數**：4 人；單人可進，可於白天先招募凜同行（負責索敵與喊 Switch），其餘空位由通用 AI 夥伴補上。
- **血量**：4 條血，每條 20,000，合計 80,000（4 人份）。條數依 SAO Wiki，小說原文待核對；每條血量為原創暫定值。

| 階段 | 血條 | 使用招式 |
| :--- | :--- | :--- |
| Phase 1 | 第 1～2 條（HP 100% ～ 50%） | 巨斧橫掃 |
| Phase 2 | 第 3 條（HP 50% ～ 25%） | 巨斧橫掃、禮物袋投擲 |
| Phase 3 | 第 4 條（HP 25% ～ 0%） | 三招輪流使用 |

| 招式 | 前搖 | 命中效果 | 應對 | 硬直 |
| :--- | :--- | :--- | :--- | :--- |
| 巨斧橫掃 | 斧刃拖雪聲，1.0 秒 | 斬擊傷害 | 後撤或舉盾格擋，硬直時 Switch | 1.0 秒 |
| 禮物袋投擲 | 伸手進袋，1.2 秒 | 鈍擊傷害；雪霧遮蔽視線 4 秒 | 離開落點，在雪霧中聽斧聲判斷方位 | 0.9 秒 |
| 樅樹震落積雪 | 地面範圍提示圈，1.5 秒 | 鈍擊傷害；暈眩 1.2 秒，結束後 8 秒內免疫 | 看到提示圈立刻離開 | 1.2 秒 |

- **公平限制**：玩家暈眩期間，尼可拉斯不對該玩家接巨斧橫掃。
- **活動期間**：每年 12/11～12/25，每晚出現；12/24 聖誕夜為原作事件當日。任務第三幕的「聖誕清晨」為劇情時間，不受實際日期限制。
- **參加與獎勵**：活動期間皆可參加，各隊伍獨立進行，不需搶 Boss；擊敗後每位參戰玩家皆可獲得獎勵，紀念飾品每人每年限領一次。
---

## 第三部：幀數據與狀態機規格【本計畫原創深化，Tier 2】

> 依 CORE_MECHANICS_SPEC §3：招式採 Frame Data JSON＋統一動畫狀態機（Charge → Active → Recovery），Rapier3D Swept Capsule 碰撞，TSL 光軌同步 hitstop。Boss 招式前搖（pre_motion）皆 ≥800 ms，符合平衡紅線；玩家劍技幀表供 Mixamo 骨架重定向。

### Boss 招式幀數據（巴魯加，原創）

```json
{
  "boss_id": "boss-floor-035-baruga",
  "arena": { "diameter_m": 48, "height_m": 20, "platforms": 8, "warp_interval_ms": 60000, "warp_interval_phase2_ms": 45000, "warp_telegraph_ms": 3000 },
  "moves": [
    { "move_id": "baruga-horizontal-sweep", "phase": [1,2,3], "pre_motion_ms": 1000, "post_motion_delay_ms": 900,
      "hits": [{ "at_ms": 1000, "damage_mult": 2.2, "damage_type": "blunt", "hitbox": "arc_horizontal_180", "hitstop_ms": 60 }],
      "switch_window_ms": 900, "counter": "shield_block_then_switch" },
    { "move_id": "baruga-gourd-drink", "phase": [1,2], "pre_motion_ms": 1200, "post_motion_delay_ms": 700,
      "hits": [], "effect": "slow_on_hit_10s", "interruptible_part": "gourd", "switch_window_ms": 700,
      "counter": "focus_gourd_or_defensive_rotation" },
    { "move_id": "baruga-lone-target-leap", "phase": [1,2,3], "pre_motion_ms": 800, "post_motion_delay_ms": 1100,
      "hits": [{ "at_ms": 800, "damage_mult": 2.6, "damage_type": "blunt", "hitbox": "circle_r6m", "hitstop_ms": 70 }],
      "switch_window_ms": 1100, "counter": "target_moves_to_tank_party_contracts" },
    { "move_id": "baruga-canopy-rockfall", "phase": [2,3], "pre_motion_ms": 1000, "post_motion_delay_ms": 800,
      "hits": [{ "at_ms": 1000, "damage_mult": 1.6, "damage_type": "blunt", "hitbox": "two_platforms_shadow_telegraph", "hitstop_ms": 45 }],
      "switch_window_ms": 800, "counter": "leave_shadowed_platforms" },
    { "move_id": "baruga-triple-club", "phase": [3], "pre_motion_ms": 850, "post_motion_delay_ms": 900,
      "hits": [
        { "at_ms": 850, "damage_mult": 1.8, "damage_type": "blunt", "hitbox": "arc_vertical_dn", "hitstop_ms": 50 },
        { "at_ms": 1750, "damage_mult": 1.9, "damage_type": "blunt", "hitbox": "arc_horizontal_l", "hitstop_ms": 50 },
        { "at_ms": 2650, "damage_mult": 2.3, "damage_type": "blunt", "hitbox": "arc_vertical_dn", "hitstop_ms": 65 }
      ],
      "between_hit_recovery_ms": 900, "switch_window_ms": 900, "counter": "switch_in_recovery_gaps" }
  ],
  "state_machine": {
    "states": ["idle_scan", "telegraph", "active", "recovery", "warp_platforms", "gourd_broken_enrage", "stagger_slippery", "defeated"],
    "transitions": [
      { "from": "idle_scan", "to": "telegraph", "when": "aggro_target_in_range" },
      { "from": "telegraph", "to": "active", "when": "pre_motion_ms_elapsed" },
      { "from": "active", "to": "recovery", "when": "hits_resolved" },
      { "from": "recovery", "to": "idle_scan", "when": "post_motion_delay_ms_elapsed" },
      { "from": "idle_scan", "to": "warp_platforms", "when": "warp_timer_expired", "telegraph_ms": 3000 },
      { "from": "idle_scan", "to": "gourd_broken_enrage", "when": "gourd_hp_zero_or_hp_below_15pct" },
      { "from": "gourd_broken_enrage", "to": "stagger_slippery", "when": "on_slippery_platform", "note": "突刺傷害加成窗口" }
    ]
  }
}
```

### 玩家劍技幀表（本層推薦，原創數值；劍技名 Rapid Bite 為原作西莉卡所用短劍技）

```json
[
  { "skill_id": "dagger-rapid-bite", "weapon_type": "dagger", "required_proficiency": 300, "trail_color": "#7FE3FF",
    "pre_motion_ms": 180, "post_motion_delay_ms": 520,
    "hits": [
      { "at_ms": 200, "damage_mult": 1.05, "damage_type": "pierce", "root_impulse": [0,0,2.2], "hitbox": "line_forward", "hitstop_ms": 30 },
      { "at_ms": 380, "damage_mult": 1.15, "damage_type": "slash", "root_impulse": [0,0,1.4], "hitbox": "arc_horizontal_r", "hitstop_ms": 35 },
      { "at_ms": 560, "damage_mult": 1.45, "damage_type": "pierce", "root_impulse": [0,0,1.8], "hitbox": "line_forward", "hitstop_ms": 50 }
    ],
    "use_case": "葫蘆壺破壞（突刺對壺部加成）" },
  { "skill_id": "sword-horizontal-arc", "weapon_type": "one_handed_sword", "required_proficiency": 250, "trail_color": "#60C8FF",
    "pre_motion_ms": 220, "post_motion_delay_ms": 620,
    "hits": [
      { "at_ms": 260, "damage_mult": 1.2, "damage_type": "slash", "root_impulse": [0,0,1.6], "hitbox": "arc_horizontal_r", "hitstop_ms": 40 },
      { "at_ms": 520, "damage_mult": 1.5, "damage_type": "slash", "root_impulse": [0,0,2.0], "hitbox": "arc_horizontal_l", "hitstop_ms": 55 }
    ],
    "use_case": "換位後 Switch 窗口主力輸出" },
  { "skill_id": "spear-cross-thrust", "weapon_type": "spear", "required_proficiency": 280, "trail_color": "#FFD27F",
    "pre_motion_ms": 260, "post_motion_delay_ms": 700,
    "hits": [
      { "at_ms": 300, "damage_mult": 1.35, "damage_type": "pierce", "root_impulse": [0,0,2.6], "hitbox": "line_forward_long", "hitstop_ms": 45 }
    ],
    "use_case": "平台接縫安全距離點殺；羅莎莉雅十字槍為原作武器，本幀表為原創" }
]
```

- 熟練度：完整施放命中 +1～+3，滿值 1000（CORE_MECHANICS_SPEC）。
- Switch 窗口總則：Boss 每招 recovery ≥800 ms，輸出組在此進場；報時員倒數與 warp_telegraph_ms 3000 同步音效提示（見 audio.md）。

> **名稱註明**：守層 Boss「巴魯加（Baruga）」與第 16 層 NPC「巴魯」無關，形近易混，傳聞/情報引用請以全名與樓層區分【原創註明】。幀欄位統一 ms 命名（pre_motion_ms／post_motion_delay_ms），狀態機觸發條件同步為 pre_motion_ms_elapsed／post_motion_delay_ms_elapsed。
