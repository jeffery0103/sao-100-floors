<!-- ai_assisted: true · human_reviewed: true -->

## 樓層生態與野怪

本段只適用於 demos/ 下的樓層生態開發。

沿用[主倉指引](../AGENTS.md)。增加生態、刷怪點、動物或 Boss 前，在專案根目錄執行 `node scripts/acl_search.mjs --query 蟹`（改用需求關鍵字）。先查全塔，再核對目標樓層。

不能跑 Node 時，直接查[共用模型](shared/models/manifest.json)的 monsters 與[生物清冊](creature-library/registry/registry.json)的 assets。完整驗收數量不能判定單件授權。依[查詢與交件指南](../systems/creatures/SCAN.md)回報既有 ID、可用範圍及缺件。未讀到共用資料時請註明，勿推定沒有候選。
