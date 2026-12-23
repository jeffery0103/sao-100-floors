# 🤖 AI 協同共創指南（AI Collaboration Guide）

> AI 開發樓層前先查 [共用系統接入索引](systems/integration/README.md)。新增共用系統時同步登記適用條件、來源與驗法。

這個計畫誕生在 AI 爆發的時代。**我們非常鼓勵使用 AI 來加速建造 100 層艾恩葛朗特**——無論是 LLM、繪圖模型、3D 生成還是 AI 音樂工具。

但我們的目標是**「高質感、邏輯自洽、可供未來模擬引擎使用的世界數據」**，而不是把整個倉庫變成毫無靈魂的 AI 洗稿垃圾場。請遵守以下原則：

---

## 生物與怪物製作

先查 [ACL 生物製作指南草案](systems/creatures/guides/CREATURE_CREATION_GUIDE.md)與[本機登記資料](docs/creature-library/registry/registry.json)，比對素材 ID、名稱、路徑和版本。查不到時再提議新 ID。替身、遠距模型與換版都要說明原作關係。核對時執行 `node scripts/build_acl_registry.mjs --check`。需要更新資料時按[投稿指南](systems/creatures/guides/SUBMISSION_GUIDE.md)操作，交代實際測試範圍，保留未確認的授權與人工審閱狀態。

## ✅ 鼓勵的 AI 使用方式（全力運用最新敘事工程技術！）

我們不只「允許」AI，更強烈鼓勵創作者**動用 2026 最前沿的多代理（Multi-Agent）敘事工程技術**來打磨頂級劇本與樓層——因為本專案實行 [**品質優勝演進制（Craft Upgrade Challenge）**](./lore/NARRATIVE_CRAFT_STANDARD.md)，單薄敷衍的草稿隨時可能被更強版本演進覆蓋！

1. **多代理編劇室協作（Multi-Agent Writers' Room）**：由人類定下情感靈魂與反轉，再分別呼叫「考據代理（核對 [`STRATA_BIBLE.md`](./lore/STRATA_BIBLE.md) 與 [`progression-curve.yaml`](./systems/progression-curve.yaml)）」、「反派壓力測試代理（防降智）」與「五感去 AI 腔潤色代理」反覆打磨。
2. **結構化互動擴寫**：將劇情沉澱為具狀態旗標（`world_flags`）、多分支代價、與 `environment.yaml` 五感聯動的機器可讀規格，而非純線性同人短文。
3. **跨層一致性審查**：讓 AI 讀取 [`lore/world-charter.md`](./lore/world-charter.md)、[`lore/CROSS_FLOOR_THREADS.md`](./lore/CROSS_FLOOR_THREADS.md) 與相鄰樓層設定，檢查有無誤寫魔法、數值越階或面積矛盾。
4. **多語言翻譯與聲景概念稿**：用 AI 協助翻譯中文／英文／日文，或生成符合 CC BY-SA 4.0 的概念圖與音樂 Prompt（附 BPM、調性、配器）。

---

## 🚫 禁止的行為（會被退回 PR）

- **一鍵洗樓（Bulk Slop）**：禁止用腳本一口氣讓 AI 批量生成 20 層空洞、重複、套路化的樓層並直接提 PR。**寧缺勿濫，一次用心打磨一層或一個模組。**
- **未經閱讀直接貼上**：所有 AI 生成內容在提交前，作者必須逐字讀過、刪去套話與邏輯矛盾，確保它讀起來像真正的世界設定。
- **假稱人工審校**：未經真人實際審閱，不得標註「已人工審校」或勾選逐字審校，保留 `human_reviewed: false`。
- **違背核心規則的幻覺**：例如出現火球術/治癒魔法、無視無痛覺/痛覺吸收設定、或把第 80 層寫得比第 1 層還大。

---

## 🏷️ 透明標註規範

在每個 Markdown 或 YAML 檔案的開頭 Metadata 中，請加上 `ai_assisted` 欄位（範例）：

```yaml
ai_assisted: true          # true / false
ai_role: "協助生成環境感官參數與生態表格，經作者人工修改與審校"
human_curator: "@your-github-handle"
```

這不是為了歧視 AI，而是為了讓未來的引擎、維護者與審核員知道哪些資料已經過人類深度校準。
