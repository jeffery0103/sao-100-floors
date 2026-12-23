// AI-assisted, human_reviewed: false. Shared by the browser and the CLI.
import { resolveMotion } from './catalog.mjs'
export const types = {
  model: '角色模型',
  motion: '動畫',
  gear: '武器與道具',
  look: '外觀參數',
  guide: '製作指南',
  old: '歷史對照',
  ref: '跨庫參考',
}
export const categories = {
  locomotion: '移動',
  combat: '戰鬥',
  styles: '武器流派',
  dual: '雙劍',
  survival: '生存',
  emotes: '生活互動',
}
export const base = 'docs/shared/avatar/'
const short = {
  npc_assault_light_knight: '攻略組輕甲騎士',
  npc_female_blacksmith_classic: '城鎮女鐵匠',
  npc_female_blacksmith_lisbeth: '工坊鍛造師',
  npc_intel_ranger: '情報游俠',
  npc_kob_shield_guard: '白紅騎士團盾衛',
  npc_potion_crystal_merchant: '藥水與結晶商人',
  npc_town_gate_guard: '城門衛兵',
}
const checks = {
  'needs-rig': '需綁骨',
  'needs-retarget-review': '待轉骨檢查',
  'hierarchy-match-only': '46 骨主模型',
  'procedural-11': '11 骨降級',
  'external-reference': '僅供參考',
}
const synonyms = [
  ['blink', '眨眼'],
  ['smile', '笑容', '微笑'],
  ['blacksmith', '鐵匠', '打鐵', '鍛造', '工匠'],
  ['shield', '盾衛', '持盾', '盾牌', '大盾'],
  ['patrol', '巡邏', '巡逻'],
  ['低面數', '低模', '低效能', '遠距', 'lod', 'lowpoly'],
  ['guard', '衛兵', '守衛'],
  ['走路', '步行', '行走', 'walk'],
  ['綁骨', '骨架', 'rig'],
  ['服裝', '外觀', '換裝', '衣服', 'hcs'],
  ['表情', '臉部', 'face'],
  ['劍', 'sword'],
  ['製作', '工具', '教學'],
  ['奔跑', '跑步', 'run'],
]
export const tasks = [
  ['鐵匠', '找出鍛造角色與打鐵動作，檢查蒙皮、手掌與工具位置。', 'blacksmith'],
  ['持盾守衛', '確認左前臂、盾牌與防禦動作，未綁骨守衛不得直接套用。', 'shield'],
  ['城鎮巡邏', '依 Idle → WalkStart → Walk → StopBrake → Idle 試接，路程交由樓層控制。', '巡邏'],
  ['眨眼', '檢查 Blink 變形目標，勿當成動畫片段。', 'blink'],
  ['低效能方案', '比較低面數模型與 11 骨降級，勿假設兩者蒙皮相容。', '低效能'],
  ['動作版本', '舊版 M11 是左轉，v2 M11 是跳躍。原始來源不明便停止派發。', 'M11'],
  ['製作工具', '從接入及製作文件確認規格、授權與驗證方式。', '製作'],
]
export function entries(m) {
  const rows = m.assets
    .filter((a) => !a.low)
    .map((a) => {
      const id = a.path.split('/').at(-1).slice(0, -4)
      const type = a.type === 'reference' ? 'ref' : a.check === 'equipment' ? 'gear' : 'model'
      const low = m.assets.find((b) => b.low && b.path === a.path.replace('.glb', '_low.glb'))
      const group = { npcs: 'NPC', players: '玩家', weapons: '武器', props: '道具' }[a.type] || '跨庫'
      return {
        key: id,
        type,
        title: short[id] || a.zh.split(/[（(]/)[0],
        sub: a.en,
        group,
        info: a,
        low,
        status: checks[a.check] || (a.preset ? '有掛點預設' : '無單件預設'),
        tags: [
          a.zh,
          a.path,
          low?.path,
          a.preset,
          ...a.expressions,
          low ? '低面數' : '',
          a.expressions.length ? '表情' : '',
          a.check === 'procedural-11' ? '低效能' : '',
          id.includes('shield') ? '守衛' : '',
          a.check === 'hierarchy-match-only' ? '巡邏' : '',
        ],
      }
    })
  const add = (type, info, key, title, sub, group, status, ...tags) =>
    rows.push({ key, title, type, info, sub, group, status, tags })
  for (const c of m.clips)
    add(
      'motion',
      c,
      c.key,
      c.zh,
      c.name,
      categories[c.category],
      c.loop ? '循環' : '單次',
      c.id,
      c.category,
      ['Idle', 'WalkStart', 'Walk', 'StopBrake'].includes(c.name) ? '巡邏' : '',
    )
  for (const a of m.appearance)
    add('look', a, a.id, a.name, a.role, 'HCS', '格式草案', '髮型 臉部 服裝 配件 外觀')
  for (const r of m.routes)
    add('guide', r, 'guide/' + r.paths[0], r.task, r.note, '製作', '文件', r.note, ...r.paths)
  for (const r of m.legacy) add('old', r, r.key, r.zh, r.name, '0.2', '不可派發', r.id)
  return rows
}
export function search(rows, q) {
  const normalized = q
    .trim()
    .toLowerCase()
    .replace(/low[ -]poly/g, 'lowpoly')
  const query = tasks.find((t) => t[0] === normalized)?.[2]?.toLowerCase() ?? normalized
  if (!query) return rows
  if (/^[a-z]\d+$/.test(query)) return rows.filter((x) => x.info.id?.toLowerCase() === query)
  if (query.includes('@'))
    return rows.filter(
      (x) =>
        x.key.toLowerCase() === query ||
        (x.type === 'motion' && 'avatar@2/' + x.info.id?.toLowerCase() === query),
    )
  return rows.filter((x) => {
    const hay = [x.title, x.sub, x.key, x.group, x.status, types[x.type], ...x.tags]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return query
      .split(/\s+/)
      .every((t) => (synonyms.find((g) => g.includes(t)) || [t]).some((k) => hay.includes(k)))
  })
}
export function packet(m, x) {
  const a = x.info
  const header = [
    'AVATAR · ' + x.title + ' / ' + x.key,
    '先讀 systems/integration/README.md 的 S03 和 ' + base + 'README.md。',
    '來源 ' + base + 'catalog.json，版本 ' + m.avatar + '。',
    '先核對實際骨架、服裝、授權及用途，缺資料時列出缺口，不要自行宣稱通過。',
  ]
  const body =
    x.type === 'motion'
      ? [
          m.library.path + ' · ' + a.category + ' · ' + a.duration + ' 秒',
          '用 ' +
            JSON.stringify(a.key) +
            ' 查 selectMotion，只有 mode 為 clip 才呼叫 avatar.playAction(choice.clipName)。預設玩家或 11 骨降級需分別測試。',
          a.bareHands ? '動作需要空手。' : '檢查左右手掛點及武器。',
        ]
      : x.type === 'old'
        ? ['歷史資料，禁止直接播放。', JSON.stringify(resolveMotion(m, x.key))]
        : x.type === 'guide'
          ? [a.note, ...a.paths]
          : x.type === 'look'
            ? ['docs/demos/floor-056/hcs-share/npc-examples.json', 'HCS 外觀樣本，沒有可直接穿戴的模型。']
            : [
                a.path,
                x.low?.path,
                x.status + ' · ' + a.check,
                '來源授權紀錄 ' + (a.license || '待確認'),
                a.preset ? '掛點預設 ' + a.preset : '',
                a.expressions.join(' '),
                a.skins.flatMap((s) => s.missing).length
                  ? '缺少 ' + a.skins.flatMap((s) => s.missing).join(', ')
                  : '',
                x.type === 'ref' ? '僅供跨庫查詢，不可套用人形動作。' : '',
              ]
  return [
    ...header,
    ...body,
    '驗證 node scripts/avatar/build.mjs 與 node scripts/avatar/smoke.mjs，另做畫面與權利審閱。',
  ]
    .filter(Boolean)
    .join('\n')
}
