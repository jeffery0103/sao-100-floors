// ai_assisted: true · human_reviewed: false
// Local inventory only. Never run floor code or resolve external model URIs.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { inventory } from '../docs/creature-library/inventory.mjs'
import { namingIssues, review } from './acl_review.mjs'
import { build, output } from './build_acl_registry.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const hash = (bytes, kind = 'sha256') => createHash(kind).update(bytes).digest('hex')
const glb = /\.glb$/i
const code = /\.(?:[cm]?[jt]s|tsx|jsx|html)$/i
const ignored = new Set(['node_modules', 'dist', 'vendor', '__pycache__'])

function* walk(dir, prefix = '') {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const name = entry.name
    if (name.startsWith('.') || ignored.has(name)) continue
    const path = prefix + name
    if (entry.isDirectory()) yield* walk(join(dir, name), path + '/')
    else if (entry.isFile() && (glb.test(path) ||
      (/^(docs\/demos|docs\/shared|floors)\//.test(path) && code.test(name) && !/\.min\./i.test(name)))) {
      yield [path, readFileSync(join(dir, name))]
    }
  }
}

// One entry per primitive, independent of node instances. Do not decode buffers or textures.
function inspect(bytes) {
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 ||
      bytes.readUInt32LE(8) !== bytes.length || bytes.toString('ascii', 16, 20) !== 'JSON')
    throw Error('Invalid GLB 2 header')
  const size = bytes.readUInt32LE(12)
  if (size % 4 || size + 20 > bytes.length) throw Error('Invalid JSON chunk length')
  const doc = JSON.parse(bytes.subarray(20, size + 20))
  let triangles = 0
  for (const mesh of doc.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      const n = doc.accessors[primitive.indices ?? primitive.attributes.POSITION].count
      if (!Number.isSafeInteger(n) || n < 0) throw Error('Invalid accessor count')
      const mode = primitive.mode ?? 4
      if (mode === 4) triangles += Math.floor(n / 3)
      if (mode === 5 || mode === 6) triangles += Math.max(0, n - 2)
    }
  }
  const joints = new Set((doc.skins ?? []).flatMap(s => s.joints))
  for (const index of joints) {
    if (!Number.isSafeInteger(index) || index < 0 || !doc.nodes?.[index]) throw Error('Invalid joint index')
  }
  return {
    naming: {
      joints: namingIssues([...joints].map(i => doc.nodes[i].name)),
      animations: namingIssues((doc.animations ?? []).map(a => a.name))
    },
    triangles, materials: doc.materials?.length ?? 0,
    joints: joints.size,
    namedClips: (doc.animations ?? []).map(a => a.name).filter(Boolean),
    clips: (doc.animations ?? []).map((a, i) => a.name || '#' + (i + 1)),
    textures: doc.textures?.length ?? 0,
    extensions: doc.extensionsRequired ?? [],
  }
}

// Deliberately conservative text hints, not automatic registration or evidence of authorship.
const declaration = /\b(?:function\s+|class\s+|(?:const|let|var)\s+)([a-z_$][\w$]*)/gi
const creature = /^(?:monsters?|creatures?|wildlife|boss|beast|wolf|wolves|boar|slime|goblin|dragon|hound|cat|crab|snake|spider|scorpion|golem|bird|hawk|gull|bat|fish|shark|turtle|deer|rabbit|hare|butterfly|bear|fox|enemy|lizard|goat|dog|frog|wyvern|kobold|beetle|insect|dove|moth|eagle|otter|raven|duck|owl|elk|lynx|rat|mouse|tiger|lion|serpent|bee|dolphin|horse|phoenix|griffin|pet)s?(?:mesh|model|rig|body|shape|geo|group|mat)?$/i
function candidates(bytes) {
  const text = bytes.toString()
  if (!/(?:Geometry|Mesh|Group\s*\(|\bmesh\s*\(|\bkernel\.|\bTHREE\.)/.test(text)) return []
  const matches = []
  for (const [i, line] of text.split('\n').entries()) {
    for (const [, name] of line.matchAll(declaration)) {
      const words = name.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[ _]+/)
      if (!words.some(w => creature.test(w))) continue
      if (!/^(?:make|create|build|spawn|draw|assemble)|(?:mesh|model|rig|body|shape|geo|group|mat)$/i.test(name)) continue
      matches.push({ line: i + 1, name })
    }
  }
  return matches
}

export function scan(files, assets, baseline = null) {
  const expected = new Map(), tracked = new Map(), duplicates = new Map(), families = new Map()
  const report = { models: [], changes: [], invalid: [], duplicates: [], candidates: [], missingCredit: [], missingLicense: [] }
  for (const a of assets) {
    if (!a.author) report.missingCredit.push(a.asset_id)
    if (!a.license) report.missingLicense.push(a.asset_id)
    for (const s of a.sources) {
      const path = 'docs/' + s.path
      if (s.glb) expected.set(path, s.glb.sha256)
      if (!tracked.has(path)) tracked.set(path, [])
      tracked.get(path).push(a.asset_id)
    }
  }
  const remaining = new Set([...expected.keys(), ...(baseline?.keys() ?? [])])
  for (const [path, bytes] of files) {
    if (!glb.test(path)) {
      const hits = candidates(bytes)
      if (hits.length) report.candidates.push({ path, references: [...new Set(tracked.get(path))], hits })
      continue
    }
    const sha256 = hash(bytes)
    remaining.delete(path)
    const ids = tracked.get(path) || []
    const previous = baseline?.get(path)
    const current = previous && hash(Buffer.concat([Buffer.from('blob ' + bytes.length + '\0'), bytes]), previous.length === 40 ? 'sha1' : 'sha256')
    const delta = previous ? (previous !== current ? 'modified' : null) : baseline ? 'added' : null
    const drift = expected.has(path) && sha256 !== expected.get(path)
    if (delta || drift) report.changes.push({ path, delta, drift, ids })
    if (!duplicates.has(sha256)) duplicates.set(sha256, [])
    duplicates.get(sha256).push(path)
    const stem = path.split('/').pop().toLowerCase().replace(glb, '')
      .replace(/(?:[-_.](?:low|high|near|far|lod[-_]?\d+|v\d+(?:\.\d+)*))+$/, '')
    if (!families.has(stem)) families.set(stem, [])
    families.get(stem).push(path)
    const entry = { path, bytes: bytes.length, sha256, ids }
    try { Object.assign(entry, inspect(bytes)) }
    catch (e) { report.invalid.push({ path, error: e.message.slice(0, 140) }) }
    report.models.push(entry)
  }
  for (const path of remaining) report.changes.push({ path, delta: 'deleted', drift: expected.has(path), ids: tracked.get(path) || [] })
  report.duplicates = [...duplicates.values()].filter(group => group.length > 1)
  report.relatedCandidates = [...families.values()].filter(group => group.length > 1)
  report.unregistered = report.models.filter(m => !m.ids.length).map(m => m.path)
  return report
}

function baseline(ref) {
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_./~^-]*$/.test(ref)) throw Error('Invalid Git ref')
  const tree = execFileSync('git', ['ls-tree', '-rz', ref], { cwd: root, encoding: 'utf8', maxBuffer: 32 << 20 })
  const models = new Map()
  for (const item of tree.split('\0')) {
    const tab = item.indexOf('\t')
    const path = item.slice(tab + 1)
    if (glb.test(path) && item.startsWith('100')) models.set(path, item.slice(0, tab).split(' ')[2])
  }
  return models
}

const targets = [
  'docs/creature-library/catalog/models.json',
  'docs/creature-library/catalog/monsters.md',
  'docs/creature-library/registry/registry.json',
]

export function checkCatalog(read) {
  const errors = []
  if (!isDeepStrictEqual(JSON.parse(read(targets[0])), inventory())) errors.push('Stale model catalog')
  if (read(targets[1]) !== read('floors/floor-032/monsters.md')) errors.push('Stale monster catalog')
  return errors
}

export function synchronize(directory = root) {
  const backups = targets.map(path => {
    const target = join(directory, path)
    if (!lstatSync(target).isFile()) throw Error('Expected regular output: ' + path)
    return [target, readFileSync(target)]
  })
  try {
    for (const script of ['docs/creature-library/sync.mjs', 'scripts/build_acl_registry.mjs'])
      execFileSync(process.execPath, [script], { cwd: directory, stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (e) {
    for (const [target, bytes] of backups) writeFileSync(target, bytes)
    throw Error('Sync failed, outputs restored. ' + e.stderr?.toString().slice(0, 500))
  }
}

function main(args) {
  let ref = 'HEAD'
  const flags = new Set()
  const request = {}

  for (const arg of args) {
    if (arg.startsWith('--base=')) ref = arg.slice(7)
    else if (arg === '--review' || arg.startsWith('--review=')) {
      flags.add('--review')
      if (arg !== '--review') {
        request.path = arg.slice(9).replace(/^\.\//, '')
        if (!request.path) throw Error('缺少檔案路徑')
      }
    } else if (arg.startsWith('--expect=')) {
      request.expect = arg.slice(9).split(',').map(s => s.trim())
      if (request.expect.includes('')) throw Error('請列出需要核對的動作')
    } else if (arg.startsWith('--crowd=')) {
      request.crowd = arg.slice(8)
      if (!['main','low'].includes(request.crowd)) throw Error('使用 --crowd=main 或 --crowd=low')
    } else if (['--json', '--sync', '--check'].includes(arg)) flags.add(arg)
    else throw Error('Usage: node scripts/acl_scan.mjs [--base=HEAD] [--json] [--sync | --check] [--review[=path] [--expect=idle,walk] [--crowd=main|low]]')
  }
  if (flags.has('--sync') && flags.has('--check')) throw Error('Use either --sync or --check')
  if (flags.has('--sync') && flags.has('--review')) throw Error('規格檢查為唯讀操作')
  if ((request.expect || request.crowd) && !request.path) throw Error('需指定 --review=路徑')
  const base = baseline(ref)
  if (flags.has('--sync')) synchronize()
  const registry = JSON.parse(readFileSync(output))
  const report = scan(walk(root), registry.assets, base)
  report.base = ref
  report.errors = []
  const ids = new Set()
  for (const { asset_id } of registry.assets) {
    if (ids.has(asset_id)) report.errors.push('Duplicate asset ID ' + asset_id + '，核對舊 ID 與變體')
    ids.add(asset_id)
  }
  try {
    if (!isDeepStrictEqual(registry, build())) report.errors.push('Registry differs from current sources')
    const read = path => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n')
    report.errors.push(...checkCatalog(read))
  } catch (e) { report.errors.push(e.message.slice(0, 240)) }
  if (flags.has('--review')) {
    report.findings = review(report, registry.assets, request)
  }
  if (flags.has('--json')) console.log(JSON.stringify(report, null, 2))
  else {
    console.log(`ACL · ${ref} · ${registry.assets.length} 筆登記 · ${report.models.length} 個 GLB`)
    for (const [key, rows] of Object.entries(report)) {
      if (!Array.isArray(rows) || key === 'models') continue
      if (report.findings && key !== 'findings') continue
      console.log(key, rows.length)
      if (key === 'findings') {
        for (const row of rows) console.log(row.severity, row.code, row.file ?? '', row.action)
        continue
      }
      for (const row of rows.slice(0, 5)) console.log(' ', JSON.stringify(row))
    }
    console.log('完整清單與檔案規格請加 --json')
  }
  if (flags.has('--check') && (report.invalid.length || report.errors.length || report.changes.some(c => c.drift)))
    process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)) }
  catch (e) { console.error(e.message); process.exitCode = 2 }
}
