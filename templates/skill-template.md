---
# 時間欄位一律用毫秒（ms）。習慣 60fps 格數時，ms = 格數 × 1000 / 60。
# 存放位置：全塔劍技與體術 systems/skills/sword-skills/，獨有技能 systems/skills/unique-skills/，
# 只在單一樓層出現的技能 floors/floor-NNN/skills/。每個 PR 建議不超過 5 支技能。
# 檢查：python scripts/validate_skills.py（只警告，不擋 PR）
skill_id: vertical_arc_example   # 全塔唯一，snake_case
name_zh: "技能中文名"
name_en: "Skill Name"
name_ja: "スキル名"              # 只有原著技能填寫，原創技能刪除此行
category: "單手直劍"
is_combat_skill: true            # 鍛造、料理等生活技能填 false，並刪除戰鬥欄位
weapon_category: one_hand_straight_sword
tags: [slash, vertical, multi_hit]
tier: normal                     # basic / normal / dash / advanced / unique
required_proficiency: 150        # 0–1000，僅供參考
source: canon                    # canon（原著）/ original（原創）
source_ref: "原著出處（卷數或集數）"  # canon 必填
unique: false                    # 獨有技能填 true，並放在 unique-skills/
connect: false                   # 可否接下一招
floors_usable: [1, 100]          # [起始層, 結束層]
combat_spec:
  multiplier_baseline: normal_attack_average   # 1.0 = 一般攻擊平均傷害
  pre_motion_ms: 220             # 前搖
  motion_ms: 700                 # 動作總長（選填）
  post_motion_delay_ms: 620      # 收招硬直
  hits:
    - { at_ms: 260, damage_mult: 1.1 }
    - { at_ms: 430, damage_mult: 1.3 }
# balance_note: "超出建議範圍時寫明換來的代價，例如更長硬直或更嚴格的發動條件"
floor_tuning: {}                 # 樓層專屬條件（例如冷卻）寫在這裡，全塔預設無冷卻
ai_assisted: false
---

# ⚔️ 技能規格：技能名稱

<!-- 技能檔不綁實體按鍵，按鍵由 Action ID 統一管理。格擋、架開等防守動作不使用本範本。 -->

## 平衡建議範圍（超出只警告，需填 balance_note）

| tier | 擊數 | 總倍率 | 收招硬直 |
| --- | :---: | :---: | :---: |
| basic 基本技 | 1 | 1.0–2.2 | ≥ 200 ms |
| normal 一般技 | 2–3 | 2.0–3.5 | ≥ 233 ms |
| dash 突進技 | 1–2 | 1.3–2.0 | ≥ 233 ms |
| advanced 上位連擊 | 4–8 | 5.0–8.5 | ≥ 500 ms |
| unique 獨有技 | 不限 | 個案審查 | ≥ 600 ms |

熟練度門檻只提供參考級距，不鎖死。

## 1. 觸發預備動作（Pre-Motion）
描述發動劍技前的起手姿勢、劍技光色與聲音特徵。

## 2. 動作軌跡與物理判定
- **第 1 擊**：軌跡、距離、擊退或硬直效果
- **第 2 擊**：……
- **收招硬直**：硬直期間的破綻與隊友 `Switch` 的銜接時機

## 3. 實戰定位與克制關係
適合對付哪類怪物？在狹窄走廊或開闊平原使用時的優缺點？

## 4. 命名與來源
原著技能可用原名，描述文字自行撰寫。原創技能不得使用其他作品的招式名稱，並須符合無魔法的世界觀。
