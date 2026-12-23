---
floor: 0
name_zh: "第 X 層：樓層名稱"
name_en: "Floor X: Floor Name"
status: "draft" # open | claimed | draft | review | complete
floor_keeper: "@your-github-handle"
canon_anchor: false # true 代表原著已有核心設定，false 代表社群自由原創
diameter_km: 8.5
recommended_level: "10-14"
biome: "生態類型（如：高地草原 / 霧氣運河城 / 火山黑曜石礦區）"
ai_assisted: false
ai_role: ""
---

# 第 X 層：樓層名稱（Floor X）

> 一句話概括玩家踏出轉移門時最震撼的第一眼印象。

## 1. 空間結構與地圖拓撲（Map & Spatial Layout）

- **轉移門主城**：名稱、建築風格、功能定位
- **周邊村莊 / 據點**：至少 1～2 個特色聚落
- **野外區域**：地形起伏、資源點、危險生態區
- **迷宮區（Labyrinth）**：通往上一層的迷宮塔結構與解謎/機關特色
  - **迷宮塔座標**：`(東, 北)`
  - **樓梯出口座標**（從下一層上來）：`(東, 北)`
- **隱藏區域**：可選的秘密洞窟、空中棧道或鋼鐵骨架夾層

```text
[主城] ──(大道)──> [衛星村莊] ──(險徑)──> [迷宮區入口] ──> [Boss 房]
   │
   └──(小徑)──> [野外生態區 / 隱藏地點]
```

### 上下層對齊（迷宮塔與樓梯出口）

> 座標統一記成 `(東, 北)`，原點是樓層中心，寫明單位。
>
> - **塔半徑容差**：本層的樓梯出口落在下一層迷宮塔的半徑範圍內，即視為對齊。
> - **先做先定**：
>
> | 情況 | 本層怎麼放 |
> |---|---|
> | 下先：下一層先做了 | 本層的樓梯出口，對齊下一層迷宮塔的座標 |
> | 上先：上一層先做了 | 本層的迷宮塔，接上一層樓梯出口的座標 |
> | 雙先：上下兩層都先做了 | 出口對下一層的塔，塔對上一層的出口 |
> | 雙空：上下兩層都還沒人做 | 自由決定 |
>
> - **邊緣緩衝（軟提醒）**：樓層越高圓盤越小，建議迷宮塔預留上一層圓盤收縮後的安全緩衝。CI 不檢查。
> - **既有樓層**：已建樓層不強制回改，對齊不上維持現狀，鼓勵順手補寫座標。
>
> 依據見 [#475](https://github.com/waterdolphinkiller/sao-100-floors/issues/475)。

## 2. 核心劇本與事件（Main Arc & Quests）
- **攻略主線**：該層攻略組面臨的核心難題（地形、機制、情報戰或資源短缺）
- **代表支線**：列出 2～3 個具故事張力的支線任務（可拆分到 `quests/` 目錄）

## 3. 關鍵人物與 NPC（Characters）
- 連結或簡述該層代表性 NPC、商人、原創攻略組/生活玩家角色

## 4. 怪物生態與守層 Boss（Ecosystem & Floor Boss）
<!-- 規劃生態前，在儲存庫根目錄跑 node scripts/acl_search.mjs --query 蟹（替換關鍵字），或直接查 docs/shared/models/manifest.json 及 docs/creature-library/registry/registry.json。逐件核對授權和樓層範圍。 -->

- **野外生態鏈**：低階怪 → 中階群居怪 → 菁英怪（說明彼此的覓食/領地關係）
- **守層 Boss**：簡述並連結至同資料夾下的 [`boss.md`](./boss.md)

## 5. 全感官環境與音樂（Sensory Environment & Audio）
- 環境物理與五感規格：見 [`environment.yaml`](./environment.yaml)
- 城鎮／野外／迷宮／Boss 音樂規格：見 [`audio.md`](./audio.md)
