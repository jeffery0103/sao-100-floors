// ai_assisted: true · human_reviewed: true
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { scan } from './acl_scan.mjs'
import { review } from './acl_review.mjs'

const path = 'docs/shared/models/monsters/monster_crab.glb'
const run = (...args) => spawnSync(process.execPath, ['scripts/acl_scan.mjs', '--json', ...args], { encoding: 'utf8' })
const codes = rows => rows.map(r => r.code)

function metadata(joints = [0, 1, 2]) {
  const json = JSON.stringify({
    skins: [{ joints }], nodes: [{ name: 'leg' }, { name: 'leg' }, {}],
    animations: [{ name: 'idle' }, { name: 'idle' }, {}],
    accessors: [{ count: 48000 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }]
  })
  const bytes = Buffer.alloc(20 + Math.ceil(json.length / 4) * 4, 32)
  bytes.write('glTF')
  bytes.writeUInt32LE(2, 4)
  bytes.writeUInt32LE(bytes.length, 8)
  bytes.writeUInt32LE(bytes.length - 20, 12)
  bytes.write('JSON', 16)
  bytes.write(json, 20)
  return bytes
}

test('名稱缺漏、重名、重複檔與未登記提供提醒，不推定動作能力', () => {
  const bytes = metadata()
  const r = scan([[path, bytes], ['copy.glb', bytes]], [], new Map())
  assert.deepEqual(r.models[0].naming.joints, { unnamed: 1, duplicate: ['leg'] })
  const rows = review(r, [], { path, expect: ['idle','attack','#3'] })
  assert.equal(rows.filter(f => f.code === 'clip').length, 2)
  for (const k of ['unregistered','duplicate','animations','joints','evidence']) assert.ok(codes(rows).includes(k))
  assert.ok(rows.every(f => f.severity !== 'error'))
})
test('只在指定多隻同屏時套用估工值，主檔與遠距版可分開', () => {
  const r = scan([[path, metadata()]], [])
  for (const crowd of [undefined, 'main', 'low'])
    assert.equal(codes(review(r, [], { path, crowd })).includes('budget'), crowd === 'low')
})
test('無效關節索引、登記檔遺失、清冊錯誤列為錯誤', () => {
  const r = scan([[path, metadata([3])]], [])
  r.changes.push({ path: 'missing.glb', delta: 'deleted', drift: true })
  r.errors = ['Duplicate asset ID']
  assert.deepEqual(codes(review(r, []).filter(f => f.severity === 'error')), ['invalid','drift','registry'])
})
test('真實檔案缺少指定動作只提醒，不阻擋檢查或改動檔案', () => {
  const before = readFileSync(path)
  const r = run('--check','--review=' + path, '--expect=walk,not_a_real_clip')
  assert.equal(r.status, 0, r.stderr)
  const rows = JSON.parse(r.stdout).findings
  assert.equal(rows.filter(f => f.code === 'clip').length, 1)
  assert.ok(rows.some(f => f.code === 'rights' && f.severity === 'manual'))
  assert.deepEqual(readFileSync(path), before)
})
test('路徑、動作、預算或寫入模式誤用時中止', () => {
  for (const args of [['--review=absent.glb'],['--review','--sync'],['--expect=walk'],['--review=' + path,'--crowd=boss']])
    assert.equal(run(...args).status, 2)
})
test('程式造型保留人工驗證，不套用 GLB 動作表', () => {
  const r = run('--review=docs/demos/floor-003/world.js')
  assert.equal(r.status, 0, r.stderr)
  const rows = JSON.parse(r.stdout).findings
  assert.ok(rows.some(f => f.code === 'runtime' && f.action.includes('proc_003_spider')))
  assert.ok(!codes(rows).includes('clip'))
})
