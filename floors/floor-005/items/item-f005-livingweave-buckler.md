---
item_id: "item-f005-livingweave-buckler"
name_zh: "活絲圓盾"
name_en: "Livingweave Buckler"
category: "armor"
sub_category: "圓盾（單手）"
strata_act: 1
rarity: "LastAttackBonus"
origin_floor: 5
weight_kg: 1.9
durability_max: 640
enhance_slots: 5
base_price_col: 3800
ai_assisted: true
human_curator: "@Dawnowo1101"
---

# 🛡️ 道具／裝備規格：活絲圓盾（Livingweave Buckler）

## 1. 外觀、材質與觸感（Sensory & Craft）
盾面是一圈圈同心的灰白菌絲，編進一層薄青銅骨架；表面摸起來像潮濕的亞麻布，微涼，邊緣有細小的絨毛。盾心嵌著一塊乾縮後的菌核碎片，發出極淡的冷藍光。舉起時有輕微彈性，格擋重擊的聲音沉悶而不尖銳，像打在厚皮鼓上。

## 2. 屬性與物理特性（Stats & Mechanics）
- **傷害類型／防禦特長**：物理防禦（斬擊／打擊減傷）；對孢子類汙染增量 -10%（持有時生效）。嚴禁元素魔法特效。
- **階梯對齊**：對齊第一幕青銅／鍛鐵階梯 +1 階以內（見 `systems/progression-curve.yaml` 平衡紅線），不超過該幕標準。
- **自我修復（核心特性）**：
  - 將盾**浸泡於培養液槽**（涅爾的培養槽大廳，租借 60 Col／日），**一晚（約 8 遊戲小時）後耐久回滿**；每小時約 +12.5%。
  - **戰鬥中、野外與一般行走時不自動修復**；離開培養液後不再恢復。
  - 限制：浸泡期間盾無法攜帶；每槽同時只能浸泡一面。
- **耐久與保養**：耐久上限 640。菌絲層在乾燥環境下變脆，在無菌圈外潮濕處較韌；可用鎬頭廳修補（80 Col）作為替代。

## 3. 獲取方式與背景傳說
- **全層規格獲取**：擊敗菌母・米塞莉亞的 Last Attack Bonus（全服唯一，依 `AINCRAD_GOLD_STANDARD.md` 與 `CONTRIBUTING.md` LA 規範處理）。
- **Demo 龕室台座領取流程（`labyrinth.js`）**：於 Boss 房以培養抑制劑將菌母 3 段 HP 歸 0 後，菌牆雙翼枯萎分開，敞開北側**後方龕室**（`x 494–506`、`z -227～-235`，`12 × 8 m`）。走向龕室中央的**寶箱台座**（`(500.0, -229.2)`，互動半徑 `2.9 m`）按 `E` 領取懸浮的**活織圓盾**（對應本檔規格書面名「活絲圓盾」），系統將同步寫入世界旗標 `flag_f005_buckler_claimed` 與同源 `localStorage`（`sao_f005_boss.rewardGranted`），隨後可由龕室東側**傳送光碑**（`(504.4, -230.2)`）傳送返回卡爾路因無菌圈廣場。
- **背景**：維奧拉說：『它不是被打造的，是被養大的。』哈根說：『這東西撐得住一整個冬天。』涅爾則會提醒：『別忘了每晚換培養液。』
