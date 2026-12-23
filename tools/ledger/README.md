# SAO 100 Floors 攻略組貢獻排行榜

[開啟排行榜](https://waterdolphinkiller.github.io/sao-100-floors/leaderboard/) · [權重、範例與複核](https://waterdolphinkiller.github.io/sao-100-floors/leaderboard/scoring.html) · [完整記錄](https://waterdolphinkiller.github.io/sao-100-floors/leaderboard/ledger.json)

## 發布和維護

由 .github/workflows/pages.yml 隨整站發布。UTC 00:23、06:23、12:23、18:23 定時重建。普通推送沿用相同工具版本的最近快照。快取未命中或工具有修改會重新讀取。需要立即更新時，在 Actions 選 Deploy 100-Floor Tower to GitHub Pages，對 main 執行 Run workflow。排程和手動重建不發玩家卡留言。若採集失敗，此次發布停止，線上保留上次成功版本。

工具使用 Node.js 24、Git 和已登入的 GitHub CLI。從倉庫根目錄執行，需完整歷史且 HEAD 與遠端 main 一致。

```sh
node --test tools/ledger/score.test.mjs tools/ledger/publish.test.mjs
node tools/ledger/run.mjs ../sao-ledger-report --docs docs --snapshots ../sao-ledger-snapshots
```

輸出：
- `index.html`（靜態預渲染 `<main>`、前 10 名榮譽席含並列與 GitHub 外鏈、完整 SEO／OG／`@graph` JSON-LD、輕量 `summary.json` 內嵌）
- `index.md`（UTF-8 無 BOM Markdown 伴侶頁）
- `scoring.html`（繁中 `zh-Hant` 計分規則與 `FAQPage`／`TechArticle` JSON-LD）
- `summary.json`、`meta.json`（供首屏 hydration 與 `scripts/build_seo_files.py` 同步 `sitemap.xml`／`llms.txt`）
- `ledger.json`（精簡稽核帳本，以 `pathCount`／`commitCount` 取代冗長陣列；若需原始 `paths`／`commits` 陣列可加 `--full-ledger`）
- `ledger.slim.json`（去重標題字典＋相對 URL＋省略預設欄位的壓縮帳本，供 `v1.0`／統一 8 分模擬與匯出時懶載入）
- `details/<key>.json`（依帳號拆分的懶載入個人明細，預設隱藏零分並分頁 30 筆）
- `snapshots/index.json`、`snapshots/YYYY-Www.json`（熱冷分離、已結束週次唯讀不可篡改的每週快照；CI 永久保存於獨立 `ledger-snapshots` orphan 分支）
- `weekly/index.html`、`weekly/YYYY-Www/index.html`（自設 canonical 的靜態週報歸檔頁）

可選設定 `tools/ledger/links.json` 供經 PR 確認的前 10 名貢獻者掛載自願公開的 `https://` 個人網站（寫入 `sameAs` 與榮譽卡外鏈）。請勿把原始採集資料或 `docs/leaderboard/` 提交到 `main` 分支。調整權重時請更新版本及相關說明，計分表和示例數值由同一份設定生成。

## 怎么记

- `tools/ledger/collect.mjs` 按 Git 第一父链读取主线落地变更和文件路径，分页查询 GitHub GraphQL。无需让贡献者填工时。每次重新扫描，重复运行不会累加。报告是当前可见数据的快照，编辑、删除、改标签和更名会影响重算。需长期存档时自行留存每期 JSON。
- `tools/ledger/score.mjs` 按 PR 的 mergeCommit.oid 与主线 SHA 配对。普通 merge 和 squash 均记一份，多次分支提交不再加分。对已经包含在合并 PR 中且能按 SHA 配对的主线提交也会跳过。没有匹配 PR 的普通主线提交独立记账。无法匹配的合并节点留档告警。未来若大量使用 rebase、cherry-pick 或改写历史，应专门核查新旧 SHA 无法匹配带来的重复风险。
- `tools/ledger/rules.json` 保存权重、时区、阈值、日限、剔除账号和复核记录。每次调规则请提高 version，并保留调整理由。改动会对整个历史重算。
- `tools/ledger/board.html` 是模板。`tools/ledger/run.mjs` 写入数据和共用的计分函数，生成一个可独立打开的网页。趋势图最多显示最近 90 天。近 7、30、90 天均包含快照当天，按 UTC+8 自然日计算，全历史可切换。时间窗口之外的贡献仍存在于完整账本中。
- 可通过 `id` 与 `name` 的组合定位一行。查 `url`、`sha`、`commits`、`paths` 和 `tags` 可复查交付。评审及留言记录链接、字符数和适用的行内意见数，普通评论正文与 Git 邮箱不作为字段导出。标题、路径、账号及复核备注可见，勿在备注中写私人信息。

## v1.1 的计分办法

每笔实得约等于 基分 × 同日重复系数 × 当日分项折算比例 × 个人份额。对单人和每个不同的作者组合分开核算交付，分别执行 30 分日限和重复递减。共同作品结算完再按份额分配，不占单人额度。个人含合作的总分可以超过 57 分。v1.0 对照按同一批数据先均分再套用个人限制。玩家卡、称号、层主权限不受影响。

| 分榜 | 默认基分 | 每日上限（交付按个人或组合） |
|---|---|---:|
| 交付 | 共用系统、可玩楼层 10。世界与叙事、美术与音频、测试与工具 8。站点与文档 6 | 30 |
| 评审 | 有行内意见或正文达到 40 字符的有效评审 5。简短批准或要求修改 2 | 15 |
| 维护 | 合并他人作品 1。完成关闭他人非认领、非无效问题 1 | 6 |
| 互助 | 被采纳的讨论解答 4。带 bug 标签、由他人以完成状态关闭的有效问题给报告人 3。符合条件的留言 1 | 6 |

- 交付按路径分类，同一变更只取最高档。覆盖多个领域会保留标签。代码行数、变更文件数、资产大小均不作为分数乘数。仅更新已识别的自动产物、空变更、认领、草稿、未合并 PR 和未确认的提案默认 0 分。
- 同一人或同一组作者、同一天、同交付类别、同一楼层，按整笔基分从高到低，再按时间和事件 ID 排序。乘数依次为 1、0.5、0.25、0.125，之后沿用末档。跨楼层及无楼层的同类变更共用一个组。不同分支拆分、变更成员或隔日拆分仍可能影响得分。
- 同一人对同一 PR、Issue 或 Discussion 的评审与留言，整个快照中只取最高一次。同人跨主题的相同非空文字去重。排除自己作品下的留言、折叠留言、机器人及配置内的 AI 账号。正文长度去掉链接、可识别的引用行和空白后计算，长度只是筛选条件。行内意见随所属评审记录，不逐条加分。本人发起的 Issue 可得确认问题分，后续普通自回复无分。
- PR 作者、PR 非合并提交中 GitHub 能关联的作者与共同作者，以及 squash 的可识别联名去重均分。直接提交按关联作者分摊。Git 署名不等于已验证的实际劳动。请在提交中规范使用 Co-authored-by，其他协作可在 PR 描述中列出 GitHub 用户名、分工和验收链接，再由维护者复核。未关联署名不根据昵称猜账号。
- “模拟 · 交付统一 8 分”会把有分且未经人工复核的交付统一改为基分 8，重新计算同日折算，不改原始账本。不同分榜的贡献不能简单等同。建议先在各分榜看实际记录，再决定是否发放荣誉。

## 维护者复核

在 `tools/ledger/rules.json` 的 overrides 中，以界面明细里的完整事件 ID 为键。以下为格式说明，示例不随配置生效。

```json
{
  "issue:123456": {
    "points": 3,
    "reason": "维护者已核对复现步骤和修复链接，补记历史问题"
  },
  "pr:123457": {
    "people": ["example-one", "example-two"],
    "shares": {"example-one": 7, "example-two": 3},
    "points": 8,
    "reason": "两位作者在 PR 中共同确认了美术与音频分工比例，附公开确认链接"
  }
}
```

people 会替换整份署名名单，points 是分摊前基分，可取 0 至 10。只改分时省略 people，只改名单时省略 points。reason 必填。复核仍受去重和日限影响。建议由非受益维护者审核，理由附公开证据，优先纠正误归属、纯格式改动、撤回变更与漏记的设计和实测。调整一个人的分数可能影响其当天其他明细。

可选的 shares 只用于共同交付，全体作者在 PR 公开确认后由维护者填写。每位作者须且仅能出现一次，账号忽略大小写，权重取 1 到 10000 的整数，按各自权重占总和的比例分配。不填则均分。比例不会从 PR 正文自动解析。按 0.01 分分配最大余数，同余数按账号排序。以上仅为格式示例，未设置任何真实比例。

## 覆盖边界

本工具针对单仓库，适用于当前合并方式和数据规模。没有持续监听推送、归档所有 fork 私有分支或追踪从未提交 PR 的本地劳动。没有自动统计 Discord、线下测试、讨论投票和其他仓库。API 不可见、已删除或受权限限制的内容无法恢复。生成物清单与路径分类需要随项目演进更新。任何自动评分都无法认定完成质量、原创性或实际投入时间。
