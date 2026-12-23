---
item_id: "item-f005-mat-inhibitor"
name_zh: "培養抑制劑"
name_en: "Mat Inhibitor"
category: "consumable"
sub_category: "抑制劑（投擲／塗抹）"
strata_act: 1
rarity: "Uncommon"
origin_floor: 5
weight_kg: 0.3
durability_max: 1
enhance_slots: 0
base_price_col: 180
ai_assisted: true
human_curator: "@Dawnowo1101"
---

# 🧪 道具規格：培養抑制劑（Mat Inhibitor）

## 1. 外觀、材質與觸感（Sensory & Craft）
一只拳頭大的細頸玻璃瓶，裝著半透明的淡綠液體，瓶塞用蠟封口。搖動時可見細小的絮狀物緩緩下沉，打開有清冷的松脂味，滴在菌毯上會發出細微的『嘶』聲，菌絲像被燙到一樣蜷縮。

## 2. 屬性與物理特性（Stats & Mechanics）
- **用途**：投擲或塗抹，清除 1 格菌毯（約 89 m²）並在該格 40 秒內抑制再生；同一堵塞點投入 N 單位可開路（見 `map.yaml` blockage_points）。
- **來源**：以靜苔（Stillmoss）為基底，在培養槽中培養 12 遊戲小時。自培養成本約 70 Col；滴定廳成品 180 Col。
- **限制**：每名玩家每日在滴定廳購買上限 12 單位；不可與血紅網同槽培養（雜菌報廢）。
- **無魔法**：物理與生物性質——抑制菌絲生長的化學物質。

### 規格值與 Demo 實作對照（`docs/demos/floor-005/`）

| 項目 | 全層規格值 | Demo 實作值（`world.js` / `labyrinth.js`） |
| :--- | :--- | :--- |
| 培養位置與時長 | 培養槽大廳，靜苔培養 **12 遊戲小時**（同槽其他菌株：螢盞菌 4h／苦帽菌 6h／鐵鏽絲 8h／血紅網 8h） | 無菌圈廣場培養槽 `(13.4, -10.5)`（互動半徑 `2.5 m`），演示培養時間 **`20 s`**（3 菌株：靜苔→培養抑制劑、螢盞菌→菌燈油、鐵鏽絲→礦脈探測液） |
| 對 Boss 效果 | 清除 1 格菌毯（約 89 m²）並於 40 秒內抑制再生（全隊建議 108 單位） | 靠近菌母牆體 `4.6 m` 內按 `E` 投擲（冷卻 `0.85 s`），**每瓶 `-1 HP` 段**（`BOSS_MAX_HP = 3`），觸發暖光**分段熄滅**（外翼 → 中段 → 中央核心） |
| 跨頁持有 | 依遊戲背包系統保存 | 隨同源 `localStorage`（`sao_f005_inventory`）於大世界與迷宮獨立頁間保留 |

## 3. 獲取方式與背景傳說
- **獲取**：主線《路被吃掉了》教學，或於滴定廳購買。
- **背景**：維奧拉說：『它不殺菌，只是讓菌不要這麼急。』
