// ai_assisted: true, human_reviewed: false
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { entries, search, packet, tasks } from '../library-data.mjs'
const m = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url)))
const rows = entries(m)
const root = new URL('../../../../', import.meta.url)
const keys = (q) => search(rows, q).map((x) => x.key)
test('catalog keys, evidence, preview paths and AI descriptions', () => {
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length)
  for (const x of rows) {
    const data = packet(m, x)
    assert.ok(data.includes(x.key))
    assert.doesNotMatch(data, /undefined|\[object Object\]/)
    for (const p of x.info.paths ?? []) assert.ok(existsSync(new URL(p, root)), p)
    if (x.type === 'old') assert.match(data, /禁止直接播放/)
    if (x.type === 'motion') assert.match(data, /selectMotion/)
  }
  for (const a of [...m.assets, m.library]) {
    assert.equal(a.revision.length, 40)
    for (const p of [a.path, a.preview, a.sheet].filter(Boolean)) assert.ok(existsSync(new URL(p, root)), p)
  }
  assert.deepEqual(
    rows.filter((x) => x.type === 'ref').map((x) => x.key),
    ['boss-sakuga-rigged'],
  )
  assert.equal(rows.filter((x) => x.type === 'look').length, 2)
})
test('task lookup through the published CLI matches the website', () => {
  const run = (q) =>
    spawnSync(process.execPath, ['scripts/avatar/find.mjs', q], { cwd: root, encoding: 'utf8' })
  for (const [title, , q] of tasks) {
    assert.deepEqual(keys(title), keys(q))
    assert.ok(keys(q).length)
    if (q === 'M11') continue
    const r = run(q)
    assert.equal(r.status, 0)
    const data = JSON.parse(r.stdout)
    assert.deepEqual(
      data.clips.map((c) => c.key),
      search(rows, q)
        .filter((x) => x.type === 'motion')
        .map((x) => x.key),
    )
    assert.deepEqual(
      data.assets.map((a) => a.path),
      search(rows, q)
        .filter((x) => ['model', 'gear'].includes(x.type))
        .flatMap((x) => [x.info.path, x.low?.path].filter(Boolean)),
    )
  }
  assert.equal(run('M11').status, 2)
  assert.equal(run('zz-no-such-asset').status, 1)
  assert.equal(JSON.parse(run('legacy@0.2/M11').stdout).name, null)
  assert.equal(JSON.parse(run('avatar@2/M11').stdout).name, 'Jump')
})
test('semantic examples, rig boundaries and version conflicts', () => {
  assert.ok(keys('鐵匠').includes('avatar@2/BlacksmithHammer'))
  assert.ok(keys('持盾守衛').includes('avatar@2/ShieldGuard'))
  assert.ok(keys('巡邏').includes('avatar@2/StopBrake'))
  assert.deepEqual(keys('眨眼'), keys('Blink'))
  assert.equal(search(rows, '眨眼').filter((x) => x.low).length, 3)
  assert.ok(keys('低效能').includes('player_swordsman'))
  assert.deepEqual(keys('M11'), ['avatar@2/Jump', 'legacy@0.2/M11'])
  assert.deepEqual(keys('avatar@2/M11'), ['avatar@2/Jump'])
  assert.deepEqual(keys('legacy@0.2/M11'), ['legacy@0.2/M11'])
  assert.deepEqual(keys('zz-no-such-asset'), [])
  assert.deepEqual(keys('hero_asuna_low.glb'), ['hero_asuna'])
  for (const c of [...m.clips, ...m.legacy]) assert.deepEqual(keys(c.key), [c.key])
})
