---
item_id: "item-f005-filter-mask"
name_zh: "濾孔面罩"
name_en: "Filter Mask"
category: "armor"
sub_category: "面部護具 / 消耗型濾芯"
strata_act: 1
rarity: "Common"
origin_floor: 5
weight_kg: 0.4
durability_max: 360
enhance_slots: 0
base_price_col: 120
ai_assisted: true
human_curator: "@Dawnowo1101"
---

# 😷 道具規格：濾孔面罩（Filter Mask）

## 1. 外觀、材質與觸感（Sensory & Craft）
皮革加亞麻的半面罩，鼻樑處有一塊可更換的木炭濾孔板，邊緣縫著細鉛片以便貼合臉型。戴上後呼吸變重、帶著淡淡的木炭味與皮革味，吸氣時鼻翼兩側會有輕微的壓迫感。

## 2. 屬性與物理特性（Stats & Mechanics）
- **用途**：孢子汙染增量 -70%（見 `environment.yaml` mitigation）；在孢子霧迷宮與盛放／噴孢期近乎必備。
- **耐久**：約 6 遊戲小時（durability_max 360 = 分鐘），耗盡後需更換濾孔板（60 Col）。
- **副作用**：說話聲音變悶；索敵距離 -5%（視野被濾孔板遮住一角）。
- **限制**：無法抵擋孢子以外的毒氣（本層無此類敵人）；與頭盔類防具不可同時佩戴。
- **迷宮霧能見度對照（規格值 vs Demo 實作）**：全層孢子霧迷宮依菌毯週期能見度為 `22 / 14 / 9 / 5 m`（退縮／蔓延／盛放／噴孢）；對照 Demo v0.7 實作指數霧基準值，**迷宮區霧密度 `0.066`**（霧色 `#0f2529`、能見度約 `15 m`，為大世界菌毯帶霧密度 `0.033`／能見度約 `23 m` 的兩倍；Boss 房霧密度 `0.040`／能見度約 `22 m`）。在該低能見度霧層中，濾孔面罩與迷宮冷暖五階菌光地標（青→藍→紫→緋→琥珀）共同構成辨路與防汙染基準。

## 3. 獲取方式與背景傳說
- **獲取**：滴定廳購買 120 Col；維奧拉：『戴著它，你不是怕，是有禮貌。』
