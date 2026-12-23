// SPDX-License-Identifier: MIT
// ai_assisted: true, human_reviewed: false
import assert from 'node:assert/strict'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import {
  ACAL_BONE_PROFILE,
  ACAL_ID_TO_CLIP,
  AVATAR_SYSTEM_VERSION,
  CLIP_CUE_DATA,
  visualChoice,
} from '../../docs/shared/avatar/acal-compat.js'

import { CLIP_CATALOG, ONE_SHOT_CLIPS, BARE_HAND_CLIPS } from '../../docs/shared/avatar/clip-data.mjs'

const root = new URL('../../', import.meta.url)
const folder = 'docs/shared/avatar/'
const first = 'docs/demos/floor-001/models/'
const read = (path) => readFileSync(new URL(path, root))
const data = (name) => JSON.parse(read('scripts/avatar/' + name + '.json'))
const origins = data('provenance')
function provenance(path, sha256) {
  const [contributor, revision, updated, digest] = origins[path] ?? []
  assert(digest === sha256, 'Update scripts/avatar/provenance.json for ' + path)
  return { contributor, revision, updated, bytes: statSync(new URL(path, root)).size }
}
const clean = (name) => name.replaceAll('.', '')
function glb(path) {
  const b = read(path)
  assert(
    b.toString('ascii', 0, 4) === 'glTF' &&
      b.readUInt32LE(4) === 2 &&
      b.readUInt32LE(8) === b.length &&
      b.toString('ascii', 16, 20) === 'JSON',
    path,
  )
  return {
    doc: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))),
    sha256: createHash('sha256').update(b).digest('hex'),
  }
}
function unique(rows, label) {
  assert(rows.every(Boolean) && new Set(rows).size === rows.length, 'Missing or duplicate ' + label)
}

// #384: dots disappear in Three.js bindings. Equal counts alone are insufficient.
export function rig(doc, joints, parents) {
  const names = joints.map((i) => clean(doc.nodes[i].name))
  unique(names, 'joint alias')
  const parent = new Map()
  doc.nodes.forEach((n, i) => n.children?.forEach((j) => parent.set(j, i)))
  const missing = [],
    wrongParent = []
  for (const [name, expected] of Object.entries(parents)) {
    const index = names.indexOf(clean(name))
    if (index < 0) missing.push(name)
    else {
      const p = parent.get(joints[index])
      const actual = joints.includes(p) ? clean(doc.nodes[p].name) : null
      if (actual !== (expected && clean(expected))) wrongParent.push(name)
    }
  }
  return { joints: names.length, missing, wrongParent }
}

function resources(parents) {
  const manifest = JSON.parse(read('docs/shared/models/manifest.json'))
  const models = manifest.models.filter(
    (m) =>
      ['players', 'npcs', 'weapons'].includes(m.category) || m.path.endsWith('/prop_polyhedron_crystal.glb'),
  )
  const equipment = read(folder + 'weapon-profiles.js').toString()
  const presets = new Map()
  for (const [, id, file, base] of equipment.matchAll(
    /id: '([^']+)',[^}]+?url: new URL\('([^']+)', (\w+)\)/g,
  )) {
    assert(['FLOOR_001_MODELS', 'SHARED_WEAPONS'].includes(base))
    const dir = base === 'FLOOR_001_MODELS' ? first : 'docs/shared/models/weapons/'
    presets.set(new URL(file, 'https://assets.invalid/' + dir).pathname.slice(1), id)
  }
  const assets = []
  function add(path, zh, type, license = null, low = false) {
    const { doc, sha256 } = glb(path)
    const skins = (doc.skins ?? []).map((s) => rig(doc, s.joints, parents))
    const expressions = [...new Set(doc.meshes.flatMap((m) => m.extras?.targetNames ?? []))]
    const check =
      type === 'reference'
        ? 'external-reference'
        : !['players', 'npcs'].includes(type)
          ? 'equipment'
          : path.endsWith('/player_swordsman.glb')
            ? 'procedural-11'
            : !skins.length
              ? 'needs-rig'
              : skins.some((s) => s.missing.length || s.wrongParent.length)
                ? 'needs-retarget-review'
                : 'hierarchy-match-only'
    const info = models.find((m) => m.path === path || m.low_detail_path === path)
    const preview = info?.preview_path ?? null
    const sheet = info?.design_sheet_path ?? null
    for (const file of [preview, sheet]) if (file) assert(statSync(new URL(file, root)).isFile(), file)
    const triangles = doc.meshes
      .flatMap((m) => m.primitives)
      .reduce(
        (n, p) => n + ((p.mode ?? 4) === 4 ? doc.accessors[p.indices ?? p.attributes.POSITION].count / 3 : 0),
        0,
      )
    assets.push({
      ...provenance(path, sha256),
      preview,
      sheet,
      en: info?.name_en ?? path.split('/').at(-1).slice(0, -4),
      triangles,
      materials: doc.materials?.length ?? 0,
      height: info?.target_height_m ?? null,
      path,
      zh,
      type,
      low,
      sha256,
      license,
      check,
      skins,
      expressions,
      animations: (doc.animations ?? []).map((a) => a.name),
      preset: presets.get(path) ?? null,
    })
  }
  for (const m of models) {
    add(m.path, m.name_zh, m.category, m.license)
    if (m.low_detail_path) add(m.low_detail_path, m.name_zh, m.category, m.license, true)
  }
  add(first + 'player-run.glb', '預設玩家', 'players')
  add(first + 'player_swordsman.glb', '降級玩家', 'players')
  add(first + 'weapon_straight_sword.glb', '新手直劍', 'weapons')
  add(first + 'weapon_rapier.glb', '細劍', 'weapons')
  // Floor examples are discoverable, never assumed to be cleared for reuse.
  for (const [file, label] of [
    ['ally_rapier_fencer', '細劍夥伴'],
    ['npc_argo', '情報商'],
    ['npc_blacksmith', '鐵匠'],
  ])
    add(first + file + '.glb', label, 'npcs')
  for (const [file, label] of [
    ['weapon_nodachi', '野太刀'],
    ['weapon_bone_axe', '骨斧'],
  ])
    add(first + file + '.glb', label, 'weapons')
  for (const name of ['ronin', 'sword-master', 'swordswoman'])
    add('docs/demos/floor-010/models/vinish-' + name + '.glb', name, 'npcs', 'see vinish-CREDITS.txt')
  for (const name of ['Chen', 'Glen', 'Ian', 'Sera', 'Shino', 'Tiexin', 'Xiaoman', 'Zero'])
    add('docs/demos/floor-076/models/F076_' + name + '.glb', name, 'npcs')
  add('docs/demos/floor-028/models/boss-sakuga-rigged.glb', '黑岩狼王・朔牙', 'reference')
  unique(
    assets.map((x) => x.path),
    'asset',
  )
  const bound = assets.map((x) => x.preset).filter(Boolean)
  unique(bound, 'weapon preset')
  assert.equal(bound.length, 9, 'Expected 8 weapons and a crystal')
  assert.equal(bound.length, presets.size)
  assert.equal(assets.find((x) => x.path === first + 'player-run.glb').check, 'hierarchy-match-only')
  return assets
}

export function build() {
  const labels = data('labels'),
    parents = data('parents'),
    routes = data('routes')
  for (const r of routes) for (const path of r.paths) assert(statSync(new URL(path, root)).isFile(), path)
  assert.deepEqual(Object.keys(parents).sort(), [...ACAL_BONE_PROFILE.nativeOrder].sort())
  const path = folder + 'kirito-anims.glb'
  const { doc, sha256 } = glb(path)
  const names = doc.animations.map((a) => a.name)
  unique(names, 'clip')
  assert.deepEqual(labels.map(([name]) => name).sort(), [...names].sort())
  unique(Object.values(ACAL_ID_TO_CLIP), 'v2 alias target')
  for (const name of [...Object.values(ACAL_ID_TO_CLIP), ...Object.keys(CLIP_CUE_DATA)])
    assert(names.includes(name), name)
  assert.deepEqual(Object.values(CLIP_CATALOG).flat().sort(), [...names].sort())
  for (const name of [...ONE_SHOT_CLIPS, ...BARE_HAND_CLIPS]) assert(names.includes(name), name)
  const keys = new Map(Object.entries(ACAL_ID_TO_CLIP).map(([id, name]) => [name, id]))
  const clips = labels.map(([name, zh]) => {
    const a = doc.animations.find((a) => a.name === name)
    const duration = Math.max(...a.samplers.map((s) => doc.accessors[s.input].max[0]))
    assert(zh && Number.isFinite(duration) && duration > 0, name)
    const targets = [...new Set(a.channels.map((c) => doc.nodes[c.target.node].name))]
    for (const bone of targets) assert(Object.hasOwn(parents, bone), bone)
    return {
      key: 'avatar@2/' + name,
      name,
      zh,
      id: keys.get(name) ?? null,
      duration,
      category: Object.keys(CLIP_CATALOG).find((k) => CLIP_CATALOG[k].includes(name)),
      loop: !ONE_SHOT_CLIPS.has(name),
      bareHands: BARE_HAND_CLIPS.has(name),
      direct: visualChoice(name).mode === 'clip',
      cue: CLIP_CUE_DATA[name] ?? null,
    }
  })
  const legacy = data('legacy').map(([id, name, zh, frames, loop, start, end, target]) => {
    assert(
      /^[A-Z]\d{2}$/.test(id) &&
        name &&
        zh &&
        start &&
        end &&
        Number.isInteger(frames) &&
        frames > 0 &&
        typeof loop === 'boolean' &&
        (target === null || names.includes(target)),
      id,
    )
    return {
      key: 'legacy@0.2/' + id,
      id,
      name,
      zh,
      frames,
      loop,
      start,
      end,
      target,
      sameCode: ACAL_ID_TO_CLIP[id] ?? null,
    }
  })
  unique(
    legacy.map((x) => x.key),
    'legacy ID',
  )
  unique(
    legacy.map((x) => x.name),
    'legacy name',
  )
  return {
    schema: 2,
    ai_assisted: true,
    human_reviewed: false,
    avatar: AVATAR_SYSTEM_VERSION,
    appearance: JSON.parse(read('docs/demos/floor-056/hcs-share/npc-examples.json')).characters,
    library: { path, ...provenance(path, sha256), sha256, profile: ACAL_BONE_PROFILE.profile },
    policy:
      'Only avatar@2 keys refer to main assets. Legacy metadata at 60 Hz is reference only. Check outfit, rig and rights separately.',
    routes,
    assets: resources(parents),
    clips,
    legacy,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const catalog = build()
  const url = new URL(folder + 'catalog.json', root)
  // Keep each asset or mapping on one line for reviewable version diffs.
  const fields = Object.entries(catalog).map(([key, value]) => {
    const body = Array.isArray(value)
      ? '[\n' + value.map((row) => '    ' + JSON.stringify(row)).join(',\n') + '\n  ]'
      : JSON.stringify(value)
    return '  ' + JSON.stringify(key) + ': ' + body
  })
  const text = '{\n' + fields.join(',\n') + '\n}\n'
  if (process.argv[2] === '--write') writeFileSync(url, text)
  else assert(readFileSync(url, 'utf8') === text, 'Stale catalog. Run node scripts/avatar/build.mjs --write')
  console.log(
    'AVATAR:',
    catalog.clips.length,
    'clips,',
    catalog.legacy.length,
    'legacy,',
    catalog.assets.length,
    'assets',
  )
}
