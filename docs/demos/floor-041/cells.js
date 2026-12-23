// Instances are split into cells so the camera can skip the hidden ones. A cell
// with few triangles costs more to submit than to draw, so share one over a
// wider area. The instances themselves do not change.
export function joinSmall(groups, triangles, limit = 1500, width = 160) {
  const kept = [], wide = new Map()
  for (const group of groups) {
    if (group.length * triangles >= limit) {
      kept.push(group)
      continue
    }
    const e = (group[0].elements ?? group[0][0].elements)
    const key = Math.round(e[12] / width) + ',' + Math.round(e[14] / width)
    if (!wide.has(key)) wide.set(key, [])
    wide.get(key).push(...group)
  }
  return [...kept, ...wide.values()]
}
