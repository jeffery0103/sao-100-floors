// ai_assisted: true · human_reviewed: true
// Advisory checks only. No loading models, scripts or external resources.
export function namingIssues(names) {
  const seen = new Set(), duplicate = new Set()
  let unnamed = 0
  for (const raw of names) {
    const name = typeof raw === 'string' ? raw.trim() : ''
    if (!name) unnamed++
    else if (seen.has(name)) duplicate.add(name)
    else seen.add(name)
  }
  return { unnamed, duplicate: [...duplicate] }
}

export function review(report, assets, { path, expect = [], crowd } = {}) {
  const findings = []
  function add(file, severity, code, action) {
    findings.push({ file, severity, code, action })
  }
  for (const row of report.invalid)
    findings.push({ file: row.path, severity: 'error', code: 'invalid', action: row.error + '，核對 GLB 匯出。' })
  for (const row of report.changes.filter(c => c.drift))
    findings.push({ file: row.path, severity: 'error', code: 'drift', action: '核對刪除或換檔，確認版本再同步。' })
  for (const error of report.errors ?? [])
    findings.push({ severity: 'error', code: 'registry', action: error + '，先核對登記來源及目錄。' })
  const byPath = new Map()
  for (const a of assets) for (const s of a.sources) {
    const file = 'docs/' + s.path
    if (!byPath.has(file)) byPath.set(file, new Set())
    byPath.get(file).add(a)
  }
  const changes = new Set(report.changes.map(c => c.path))
  const paths = path ? [path] : new Set([...byPath.keys(), ...changes, ...report.candidates.map(c => c.path)])
  const models = new Map(report.models.map(m => [m.path, m]))
  if (path && !models.has(path) && !changes.has(path) && !byPath.has(path) &&
      !report.candidates.some(c => c.path === path)) throw Error('找不到已掃描的模型或程式候選 ' + path)
  if ((expect.length || crowd) && !models.has(path)) throw Error('請用 --review=路徑 指定單一 GLB')
  for (const file of paths) {
    const records = byPath.get(file) ?? new Set()
    const model = models.get(file)
    const warn = (code, action) => add(file, 'warning', code, action)
    const manual = (code, action) => add(file, 'manual', code, action)
    if (!records.size && !report.changes.some(c => c.path === file && c.delta === 'deleted'))
      warn('unregistered', '未登記。若為生物，先比對變體及既有 ID，再用 acl_search.mjs --file 準備交件。')
    for (const a of records) {
      if (!path && file !== 'docs/' + a.sources[0].path) continue
      if (!a.author) manual('author', a.asset_id + ' · ' + a.review.author_next)
      if (!a.capabilities.rights_verified) manual('rights', a.asset_id + ' · ' + a.review.rights_next)
      if (!a.capabilities.floor_verified) manual('runtime', a.asset_id + ' · 在目標場景核對比例、動作、碰撞、退出與重進。')
    }
    if (path && !records.size) manual('evidence', '補作者、授權、引擎依賴及實機驗收紀錄。')
    if (!model?.naming) continue
    for (const [kind, { unnamed, duplicate }] of Object.entries(model.naming)) {
      if (unnamed || duplicate.length)
        warn(kind, '未命名 ' + unnamed + '，重名 ' + (duplicate.join(', ') || '無') +
          '。保留既有名稱，依節點或片段索引補對照。')
    }
    for (const clip of expect) if (!model.namedClips.includes(clip))
      warn('clip', '未確認內嵌動作 ' + clip + '。核對別名、主檔、外部驅動或不適用原因。')
    if (crowd) {
      const low = crowd === 'low'
      if (model.triangles > (low ? 5000 : 16000) || model.bytes > (low ? 230000 : 900000) ||
          (!low && model.materials > 1))
        warn('budget', '超過多隻同屏估工參考，附近遠景幀時間、設備與數量。詳見 MODEL_STANDARD.md。')
    }
    for (const group of report.duplicates) if (group.includes(file))
      warn('duplicate', '相同摘要，核對共用來源 ' + group.filter(f => f !== file).join(', '))
    for (const group of report.relatedCandidates) if (group.includes(file))
      warn('variant', '檔名相近，確認主檔與變體關係 ' + group.filter(f => f !== file).join(', '))
  }
  return findings
}
