// Level each road across its width and even out its climb. Heights spread along
// the paving itself, so junctions agree without any extra rule. Fixed places
// such as bridges, tracks and landmarks keep their own height. The offline build
// stores the result, because the passes take a third of a second.
const size = 481, reach = 4.6
const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }

export function createRoadbed(height, road, fixed, saved) {
  const edge = saved ?? levelRoads(height, road, fixed)
  const at = (x, z) => {
    const u = Math.min(size - 1.001, Math.max(0, x + 240)), v = Math.min(size - 1.001, Math.max(0, z + 220))
    const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * size + i
    return (edge[k] * (1 - s) + edge[k + 1] * s) * (1 - t) + (edge[k + size] * (1 - s) + edge[k + size + 1] * s) * t
  }
  at.edge = edge
  return at
}

function levelRoads(height, road, fixed) {
  const count = size * size, base = new Float32Array(count), level = new Float32Array(count)
  const kind = new Uint8Array(count), cells = []
  for (let j = 1; j < size - 1; j++) for (let i = 1; i < size - 1; i++) {
    const x = i - 240, z = j - 220
    if (road(x, z) > 1.5) continue
    const k = j * size + i
    base[k] = level[k] = height(x, z)
    kind[k] = fixed(x, z) ? 2 : 1
    if (kind[k] === 1) cells.push(k)
  }
  const next = new Float32Array(cells.length)
  const around = [[1, 1], [-1, 1], [size, 1], [-size, 1], [size + 1, .5], [size - 1, .5], [1 - size, .5], [-1 - size, .5]]
  // List each cell's paved neighbours once: the passes below run 150 times.
  const first = new Uint32Array(cells.length + 1), beside = new Uint32Array(cells.length * 8), pull = new Float32Array(cells.length * 8)
  const share = new Float64Array(cells.length)
  let end = 0
  for (let n = 0; n < cells.length; n++) {
    share[n] = 1
    for (const [d, w] of around) if (kind[cells[n] + d]) { beside[end] = cells[n] + d; pull[end++] = w; share[n] += w }
    first[n + 1] = end
  }
  for (let step = 0; step < 150; step++) {
    for (let n = 0; n < cells.length; n++) {
      let sum = level[cells[n]]
      for (let m = first[n]; m < first[n + 1]; m++) sum += pull[m] * level[beside[m]]
      next[n] = sum / share[n]
    }
    for (let n = 0; n < cells.length; n++) level[cells[n]] = next[n]
  }
  // Carry the change into the verges, where it fades out.
  let shift = new Float32Array(count), weight = new Float32Array(count)
  for (const k of cells) { shift[k] = Math.max(-2.4, Math.min(2.4, level[k] - base[k])); weight[k] = 1 }
  for (let k = 0; k < count; k++) if (kind[k] === 2) weight[k] = 1
  const edge = shift.slice()
  for (let pass = 0; pass < 7; pass++) {
    const s = shift.slice(), w = weight.slice()
    for (let j = 1; j < size - 1; j++) for (let i = 1; i < size - 1; i++) {
      const k = j * size + i
      if (w[k]) continue
      let sum = 0, total = 0
      for (const [d, a] of around) if (w[k + d]) { sum += a * s[k + d]; total += a }
      if (total) { shift[k] = sum / total; weight[k] = 1 }
    }
  }
  for (let j = 1; j < size - 1; j++) for (let i = 1; i < size - 1; i++) {
    const k = j * size + i
    edge[k] = kind[k] ? shift[k] : shift[k] * smooth(1 - (road(i - 240, j - 220) - 1.3) / reach)
  }
  // Both start-up paths use the millimetre steps of the stored layout.
  for (let k = 0; k < count; k++) edge[k] = Math.round(edge[k] * 1024) / 1024
  return edge
}
