// ai_assisted: true · human_reviewed: true
// Geometry hints only. Never infer device compatibility, rights or release status.
const bands = [[5000, 'S'], [20000, 'A'], [50000, 'B'], [100000, 'C'], [Infinity, 'D']]

export const bandNames = bands.map(([, name]) => name)
export function bandLabel(name) {
  const i = bandNames.indexOf(name)
  const max = bands[i][0]
  const fmt = n => n.toLocaleString('en-US')
  if (!i) return name + ' · ≤ ' + fmt(max)
  const prev = bands[i - 1][0]
  return name + ' · ' + (isFinite(max) ? fmt(prev + 1) + '–' + fmt(max) : '> ' + fmt(prev))
}

export function geometry(glb) {
  if (!Number.isSafeInteger(glb?.triangles) || glb.triangles <= 0) return null
  const { triangles, bytes } = glb
  const band = bands.find(([max]) => triangles <= max)[1]
  return { triangles, bytes, band, mobile_candidate: band === 'S' || band === 'A' }
}

export function cost(asset) {
  const find = detail => asset.sources.find(s => s.glb?.detail === detail)?.glb
  return { main: geometry(find('main')), low: geometry(find('low')) }
}

export function annotate(rows, assets) {
  const byId = new Map(assets.map(a => [a.catalog_id, a]))
  for (const row of rows) {
    const a = byId.get(row.id)
    if (!a || row.status !== 'working') continue
    const { main, low } = cost(a)
    row.evidence = a
    if (!main) continue
    row.geometry = main
    row.low = low
    row.band = main.band
    row.traits = [main.mobile_candidate && '手機候選', low && '有遠距版',
      a.capabilities.clips?.length && '內嵌動作'].filter(Boolean)
  }
  return rows
}
