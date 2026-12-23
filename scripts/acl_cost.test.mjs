// ai_assisted: true · human_reviewed: true
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { geometry, annotate } from '../docs/creature-library/catalog/cost.mjs'
import { filter, modelRows } from '../docs/creature-library/catalog/data.mjs'
import { card, empty } from '../docs/creature-library/catalog/cards.mjs'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const { assets } = JSON.parse(read('docs/creature-library/registry/registry.json'))
const rows = annotate(modelRows(JSON.parse(read('docs/creature-library/catalog/models.json'))), assets)
const run = (...args) => spawnSync(process.execPath, ['scripts/acl_search.mjs', '--json', ...args], { cwd: root, encoding: 'utf8' })
function search(...args) {
  const r = run(...args)
  assert.equal(r.status, 0, r.stderr)
  return JSON.parse(r.stdout)
}

test('主檔面數分界與未知成本', () => {
  for (const [n, band] of [[1,'S'],[5000,'S'],[5001,'A'],[20000,'A'],[20001,'B'],[50000,'B'],[50001,'C'],[100000,'C'],[100001,'D']]) {
    const g = geometry({ triangles: n })
    assert.equal(g.band, band)
    assert.equal(g.mobile_candidate, n <= 20000)
  }
  for (const triangles of [0,-1,1.5,null,undefined]) assert.equal(geometry({ triangles }), null)
})

test('網站與 CLI 共用手機初篩和面數排序，無資料排最後', () => {
  const mobile = filter(rows, { filters: { traits: '手機候選' }, sort: 'triangles' })
  const { results } = search('--mobile-candidate','--sort','triangles')
  assert.deepEqual(mobile.map(r => r.id), results.filter(r => r.format !== '試接包').map(r => r.catalog_id))
  assert.ok(mobile.every(r => r.geometry.triangles <= 20000))
  assert.ok(!filter(rows, {sort:'triangles'}).at(-1).geometry)
  assert.ok(!search('--format','procedural','--max-triangles','5000').results.length)
})

test('面數、大小、遠距與主檔動作分開核對', () => {
  const { results } = search('--min-triangles','15742','--max-triangles','15742','--has-lod','--animated','--max-size-kb','900')
  const crab = results.find(r => r.asset_id === 'monster_crab')
  assert.equal(crab.geometry.low.triangles, 5164)
  assert.deepEqual(crab.sources[1].glb.clips, [])
  assert.equal(search('--query','monster_crab','--max-triangles','5164').results.length, 0)
  assert.equal(search('--query','monster_crab','--max-size-kb','1').results.length, 0)
  for (const args of [['--min-triangles','2','--max-triangles','1'],['--max-size-kb','0'],['--max-triangles','abc'],['--sort','x']])
    assert.equal(run(...args).status, 2)
})

test('完整驗收與單件權利分列，無結果時指向未驗收候選', () => {
  assert.match(empty([], []), /逐件/)
  const html = card(rows.find(r => r.id === 'monster_crab'), new Set())
  for (const label of ['15,742','5,164','CC BY-SA','跨層授權','跨層待驗收']) assert.ok(html.includes(label))
  assert.match(search('--verified','--query','missing-fixture').notice, /逐件核對/)
})

test('樓層、Demo 和範本都能直接找到無 Node 的查詢入口', () => {
  for (const path of ['floors/AGENTS.md','docs/AGENTS.md','templates/floor-template.md']) {
    const s = read(path)
    for (const word of ['acl_search.mjs','manifest.json','registry.json']) assert.ok(s.includes(word))
    for (const [,href] of s.matchAll(/\]\(([^)]+)\)/g))
      if (href.includes('registry.json') || href.includes('manifest.json')) assert.ok(existsSync(new URL(href,new URL(path,root))))
  }
})
