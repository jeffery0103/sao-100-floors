// ai_assisted: true · human_reviewed: false
// Read-only lookup. Keep catalog aliases separate from registry evidence.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { cost } from '../docs/creature-library/catalog/cost.mjs'
import { scan } from './acl_scan.mjs'

const read = path => JSON.parse(readFileSync(new URL('../docs/creature-library/' + path, import.meta.url)))
const { assets } = read('registry/registry.json')
const models = new Map(read('catalog/models.json').map(m => [m.id, m]))
const usage = `node scripts/acl_search.mjs [--query 關鍵字] [--id 資產ID] [--floor 028]
  [--min-level L1..L5] [--format glb|procedural|kit|placeholder]
  [--type 類型關鍵字] [--rig] [--animation 片段或驅動方式] [--behavior]
  [--license 條款關鍵字] [--verified] [--json] [--handoff]
  [--min-triangles N] [--max-triangles N] [--max-size-kb N] [--sort triangles]
  [--mobile-candidate] [--has-lod] [--animated]（主檔幾何初篩，非手機實測）
  GLB 或程式交件草稿：node scripts/acl_search.mjs --file 相對路徑.glb [--json]`
const limits = ['min-triangles','max-triangles','max-size-kb']
const text = [...limits,'sort','query','id','floor','min-level','format','type','animation','license','file']
const flags = ['mobile-candidate','has-lod','animated','rig','behavior','verified','json','handoff','help']
const options = Object.fromEntries([...text, ...flags].map(k => [k, { type: text.includes(k) ? 'string' : 'boolean' }]))
const norm = s => String(s).normalize('NFKC').toLowerCase()
const has = (list, q) => list.some(v => v && norm(v).includes(norm(q)))
const verified = a => a.level === 'L5' && a.capabilities.cross_floor_verified && a.capabilities.rights_verified

function match(a, q) {
  const m = models.get(a.catalog_id)
  const c = a.capabilities
  const { main, low } = cost(a)
  if (q['mobile-candidate'] && !main?.mobile_candidate) return false
  if (q['has-lod'] && !low) return false
  if (q.animated && !c.clips?.length) return false
  if (q['min-triangles'] && !(main?.triangles >= q['min-triangles'])) return false
  if (q['max-triangles'] && !(main?.triangles <= q['max-triangles'])) return false
  if (q['max-size-kb'] && !(main?.bytes <= q['max-size-kb'] * 1000)) return false
  const names = [a.name, a.asset_id, a.catalog_id, m?.note, ...(m?.aliases ?? [])]
  if (q.id && ![a.asset_id, a.catalog_id].includes(q.id)) return false
  if (q.type && !has(names, q.type)) return false
  if (q.query && !has([...names, a.species_ref, ...a.sources.map(s => 'docs/' + s.path)], q.query)) return false
  if (q.floor && ![a.origin_floor, ...a.applicable_floors, ...a.trial_floors, ...a.used_by_floors].includes(Number(q.floor))) return false
  if (q['min-level'] && (!a.level || a.level < q['min-level'])) return false
  if (q.format && q.format !== (a.format === '試接包' ? 'kit' : c.model)) return false
  if (q.rig && !c.joints) return false
  if (q.animation && !has([c.animation, ...(c.clips ?? [])], q.animation)) return false
  if (q.behavior && !c.behavior) return false
  if (q.license && !has([a.license], q.license)) return false
  return !q.verified || verified(a)
}

function reference(a) {
  const m = models.get(a.catalog_id)
  const guide = a.format === '試接包' ? 'docs/creature-library/kit/README.md'
    : 'systems/creatures/guides/MIGRATION_GUIDE.md'
  const steps = {
    glb: '核對主檔與遠距版、解碼器、動作來源和適用樓層，依目標載入器測試。',
    procedural: '對照造型與更新函式，核對場景依賴、座標及釋放方式。',
    placeholder: '僅共用替身，不當作獨立模型。'
  }
  return { ...a, geometry: cost(a), aliases: m?.aliases ?? [], note: m?.note ?? null,
    locations: a.sources.map(s => 'docs/' + s.path + (s.line ? ':' + s.line : '')),
    guide, instruction: a.format === '試接包' ? '只在副本依 attach 範例試接。' : steps[a.capabilities.model],
    status: verified(a) ? '核對目標樓層與版本' : '未確認跨層可用，勿直接移植' }
}

function describe(a) {
  const c = a.capabilities
  const floors = xs => xs.length > 2 && xs.every((x, i) => x === xs[0] + i)
    ? xs[0] + '–' + xs.at(-1) : xs.join(', ') || '無紀錄'
  const lines = [
    a.name + ' · ' + a.asset_id + ' · ' + (a.level ?? '待分級') + ' · ' + a.format + ' · ' + a.stage,
    a.geometry.main && ('主檔面數級別 ' + a.geometry.main.band +
      (a.geometry.main.mobile_candidate ? ' · 手機候選，未實測' : '')),
    '逐件授權 ' + (c.rights_verified ? '已核對' : '待核對') + ' · 原層驗收 ' +
      (c.floor_verified ? '已通過' : '待確認') + ' · 跨層驗收 ' + (c.cross_floor_verified ? '已通過' : '待確認'),
    a.note, a.status, a.instruction + ' ' + a.guide,
    '版本 ' + (a.release_version ?? '未發布') + ' · ' + a.source_version,
    '圖鑑 ' + a.catalog_id + ' · 物種引用 ' + (a.species_ref ?? '未登記'),
    '來源層 ' + (a.origin_floor ?? '未指定') + ' · 宣告 ' + floors(a.applicable_floors) +
      ' · 試接 ' + floors(a.trial_floors) + ' · 採用 ' + floors(a.used_by_floors),
    '作者 ' + (a.author ?? '待查') + ' · ' + a.license_note + ' · docs/' + a.credit_source,
    a.review.author_gap, a.review.rights_gap, a.review.rights_next,
    '動作 ' + (c.animation ?? '未確認') + ' · 行為 ' + (c.behavior ?? '未確認')
  ]
  a.sources.forEach(({ glb, anchor }, i) => {
    lines.push(a.locations[i] + (anchor ? ' · ' + anchor : ''))
    if (glb) lines.push(spec(glb))
  })
  return lines.filter(Boolean).join('\n')
}

function spec(g) {
  return [g.bytes + ' bytes', g.triangles + ' 面', g.materials + ' 材質', g.joints + ' 關節',
    '內嵌動作 ' + (g.clips.join(', ') || '無'), '必要擴充 ' + ((g.required_extensions ?? g.extensions).join(', ') || '無'),
    'sha256 ' + g.sha256].join(' · ')
}

function draft(path) {
  if (!/\.(glb|[cm]?[jt]s|tsx|jsx|html)$/i.test(path)) throw Error('請指定 GLB 或程式檔')
  const bytes = readFileSync(path)
  const r = scan([[path, bytes]], [])
  if (r.invalid.length) throw Error(r.invalid[0].error)
  const model = r.models[0]
  const repoPath = relative(fileURLToPath(new URL('../', import.meta.url)), path).replaceAll('\\', '/')
  if (!model) {
    const related = assets.filter(a => a.sources.some(s => 'docs/' + s.path === repoPath)).map(a => a.asset_id)
    return { related, sha256: createHash('sha256').update(bytes).digest('hex'), path,
      hits: r.candidates[0]?.hits ?? [], level_hint: '待查造型及行為，名稱命中不推定等級',
      registration: '補建構與更新位置、引擎依賴，依 systems/creatures/registry/README.md 登記。' }
  }
  const related = assets.filter(a => a.sources.some(s => s.glb?.sha256 === model.sha256 ||
    'docs/' + s.path === repoPath)).map(a => a.asset_id)
  return { model, related, level_hint: model.clips.length ? '待查 L2 動作' : '待查 L1 造型',
    registration: '先核對同源、遠距版與既有 ID，依 systems/creatures/registry/README.md 登記。' }
}

const checklist = `依 systems/creatures/guides/templates/HANDOFF.md 補齊
- [ ] 作者、修改者、授權證明與 AI 分工
- [ ] 比例、軸向、支點、碰撞及同屏效能
- [ ] 動作對照、行為依賴、目標場景與實測結果
- [ ] 版本、登記位置與人工審校
human_reviewed: false`

function main() {
  const { values: q } = parseArgs({ options })
  if (q.help) return console.log(usage)
  for (const k of text) if (k in q && !q[k].trim()) throw Error('空白參數 --' + k)
  if (q.file) {
    if (Object.keys(q).some(k => !['file','handoff','json'].includes(k))) throw Error('--file 不搭配查詢條件')
    const d = draft(q.file)
    const evidence = d.model ? spec(d.model) : ['sha256 ' + d.sha256,
      ...d.hits.map(h => q.file + ':' + h.line + ' · ' + h.name)].join('\n')
    return console.log(q.json ? JSON.stringify({ ...d, checklist }, null, 2) :
      ['# ACL 交件草稿', q.file, evidence, '路徑或摘要相符 ' + (d.related.join(', ') || '無'),
        d.level_hint, d.registration, checklist].join('\n'))
  }
  if (q.floor && !/^(?:0{0,2}[1-9]|0?[1-9]\d|100)$/.test(q.floor)) throw Error('樓層範圍 001–100')
  if (q['min-level'] && !/^L[1-5]$/.test(q['min-level'])) throw Error('等級範圍 L1–L5')
  if (q.format && !['glb','procedural','kit','placeholder'].includes(q.format)) throw Error('未知格式')
  for (const k of limits) if (q[k]) {
    if (!/^[1-9]\d*$/.test(q[k]) || !Number.isSafeInteger(Number(q[k]))) throw Error('--' + k + ' 需為正整數')
    q[k] = Number(q[k])
  }
  if (q['min-triangles'] > q['max-triangles']) throw Error('面數下限不能大於上限')
  if (q.sort && q.sort !== 'triangles') throw Error('請使用 --sort triangles')
  const results = assets.filter(a => match(a, q)).map(reference)
  if (q.sort) results.sort((a, b) => (a.geometry.main?.triangles ?? Infinity) - (b.geometry.main?.triangles ?? Infinity))
  if ((q.handoff || q.id) && results.length !== 1) throw Error('請用 --id 指定唯一符合的資產')
  const notice = q.verified && !results.length ? '沒有符合條件的已驗收版本。移除 --verified 查候選並逐件核對授權。' : undefined
  if (q.json) return console.log(JSON.stringify({ results, notice, checklist: q.handoff ? checklist : undefined }, null, 2))
  if (q.handoff) console.log('# ACL 交件草稿')
  console.log(results.map(describe).join('\n\n') || notice || '沒有符合條件的登記，請另查開發分支及未登記來源。')
  if (q.handoff) console.log(checklist)
}

try { main() } catch (e) { console.error(e.message + '\n' + usage); process.exitCode = 2 }
