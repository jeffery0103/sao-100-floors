// ai_assisted: true · human_reviewed: false
// Read the repository's text directly. The index adds searchable tags and stable work IDs.
export const sections = { library: '生物素材庫', working: '開發中', guide: '設計圖鑑' }
export const fields = {
  format: '素材來源',
  stage: '開發進度',
  band: '主檔面數級別',
  traits: 'GLB 特性',
  zone: '主要棲地',
  terrain: '環境',
  role: '原始分類',
  group: '物種分類',
  mode: '原稿互動',
  size: '體型',
  habit: '習性',
  period: '活動時段',
  rig: '建議骨架',
  batch: '製作批次',
}
export const fold = text => text.normalize('NFKC').trim().toLowerCase().replaceAll('臺', '台')
export const number = n => String(n).padStart(3, '0')

export function floorNames(markdown) {
  const result = new Map()
  for (const line of markdown.split('\n')) {
    const [, id, title] = line.match(/^\|\s*(\d{3})\s*\|([^|]+)\|/) ?? []
    if (!id) continue
    if (result.has(id) || +id < 1 || +id > 100) throw Error('樓層索引重複或超出範圍。')
    result.set(id, title.trim().replace(/^第\s*\d+\s*層[：:]\s*/, ''))
  }
  if (result.size !== 100) throw Error('樓層索引不完整。')
  return result
}

export function matchFloors(titles, input) {
  const q = fold(input)
    .replace(/^第\s*/, '')
    .replace(/\s*層$/, '')
  const ids = [...titles.keys()]
  if (!q) return ids
  if (!/^\d+$/.test(q)) return ids.filter(id => fold(titles.get(id)).includes(q))
  const exact = number(+q)
  return ids
    .filter(id => id === exact || id.startsWith(q) || String(+id).startsWith(q))
    .sort((a, b) => Number(b === exact) - Number(a === exact))
}

// Match both number and name before binding an illustration to a Markdown section.
export function articles(markdown, index) {
  const source = new Map()
  let zone, current
  for (const [i, line] of markdown.replaceAll('\r\n', '\n').split('\n').entries()) {
    if (line.startsWith('## ')) {
      zone = line.slice(3).trim()
      current = null
    }
    if (line.startsWith('### ')) {
      current = null
      const match = line.match(/^### (\d{3})\s+(.+?)｜(.+?)\s*$/)
      if (!match) continue
      const [, id, name, role] = match
      if (source.has(id)) throw Error('圖鑑編號重複。')
      current = { zone, name, role, line: i + 1, lines: [] }
      source.set(id, current)
    } else if (current && line.trim()) current.lines.push(line.trim())
  }
  const seen = new Set()
  return index.entries.map(entry => {
    const row = source.get(entry.id)
    if (
      !row ||
      row.name !== entry.name ||
      seen.has(entry.ref) ||
      !['working', 'design'].includes(entry.status) ||
      entry.ref.split('@')[0] !== 'creature:f032_species_' + entry.id
    ) {
      throw Error('請先核對圖鑑與索引的版本。')
    }
    seen.add(entry.ref)
    const { zone, role, line, lines } = row
    const [location, batch, rig] = lines[0].split(' · ')
    const [description, behavior] = lines[1].split('　')
    const facts = Object.fromEntries(
      lines.slice(2).map(s => s.match(/^- \*\*(.+?)\*\*\s+(.+)$/)?.slice(1) ?? [])
    )
    if (!zone || !rig || !behavior || !facts.收益) throw Error('無法讀取圖鑑第 ' + line + ' 行。')
    const extra = entry.status === 'working' ? '短跳 嗅聞 警戒 逃離 受驚 29 骨 開發中' : '設計'
    const search = fold(
      [
        entry.id,
        entry.ref,
        entry.name,
        role,
        zone,
        ...lines,
        extra,
        index.origin,
        entry.group,
        entry.size,
        entry.mode,
        ...entry.habit,
        ...entry.period,
        ...entry.terrain,
      ].join(' ')
    )
    return {
      ...entry,
      format: entry.status === 'working' ? '試接包' : '設計稿',
      stage: entry.status === 'working' ? '可跨層試接' : '設計稿',
      zone,
      role,
      line,
      location,
      batch,
      rig,
      description,
      behavior,
      facts,
      search,
      origin: index.origin,
      floors: index.floors,
    }
  })
}

export function filter(rows, { floor = '', q = '', filters = {}, sort = 'id' } = {}) {
  const terms = fold(q).split(/\s+/)
  const matches = rows.filter(
    row =>
      (!floor || row.floors.includes(floor)) &&
      terms.every(term => row.search.includes(term)) &&
      Object.entries(filters).every(([key, value]) => !value || [row[key]].flat().includes(value))
  )
  // Name or ID matches precede ecological cross-references in the default order.
  if (sort === 'id' && terms[0]) {
    const direct = r => terms.some(t => t === fold(r.name) || t === r.id)
    matches.sort((a, b) => Number(direct(b)) - Number(direct(a)))
  }
  if (sort === 'small') matches.sort((a, b) => (a.cm ?? Infinity) - (b.cm ?? Infinity))
  if (sort === 'large') matches.sort((a, b) => (b.cm ?? -Infinity) - (a.cm ?? -Infinity))
  if (sort === 'triangles') matches.sort((a, b) => (a.geometry?.triangles ?? Infinity) - (b.geometry?.triangles ?? Infinity))
  if (sort === 'name') matches.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant-u-co-stroke'))
  return matches
}

export function shelves(rows) {
  // This projection contains no release approvals. Neither a claim nor a trial is one.
  return { library: [], working: rows.filter(row => row.status === 'working'), guide: rows.filter(row => !row.model) }
}

export function siteTitles(data) {
  const map = new Map(data.map(({ floor, name }) => [number(floor), name.replace(/^第\s*\d+\s*層[：:]\s*/, '')]))
  if (data.length !== 100 || Array.from({ length: 100 }, (_, i) => map.get(number(i + 1))).some(t => !t))
    throw Error('官網樓層索引不完整。')
  return map
}

export function modelRows(models) {
  return models.map(model => {
    const floors = []
    for (const range of model.ranges) {
      const parts = range.split('-')
      if (parts.length > 2 || !parts.every(p => /^\d+$/.test(p))) throw Error('模型樓層範圍錯誤')
      const [start, end = start] = parts.map(Number)
      if (!(Number.isInteger(start) && Number.isInteger(end) && start >= 1 && start <= end && end <= 100)) throw Error('模型樓層範圍錯誤')
      for (let i = start; i <= end; i++) floors.push(number(i))
    }
    const format = model.sources ? '樓層程式' : model.path.startsWith('shared/models/') ? '共用 GLB' : '樓層 GLB'
    const stage = model.sources ? model.stage : model.clips.length ? '內建動作' : model.joints ? '已有骨架' : '已有模型'
    return {
      id: model.id, name: model.name, model, status: 'working', format, stage, floors,
      search: fold([model.name, model.id, model.aliases, stage, model.note, model.license, format, ...(model.clips || [])].join(' ')),
    }
  })
}
