// Cut a level plot into the slope below each house. The ground returns to its
// own grade within a few metres, and the street keeps its height.
const reach = 3.6
const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t))
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t) }

export function createGrading(parcels, road, water) {
  const cells = new Map(), key = (x, z) => Math.floor(x / 8) * 512 + Math.floor(z / 8)
  for (const {x, z, w, d, a, y} of parcels) {
    const lot = {x, z, w: w / 2, d: d / 2, c: Math.cos(a), s: Math.sin(a), y}
    const r = Math.hypot(w, d) / 2 + reach
    for (let u = Math.floor((x - r) / 8); u <= Math.floor((x + r) / 8); u++)
      for (let v = Math.floor((z - r) / 8); v <= Math.floor((z + r) / 8); v++) {
        const id = u * 512 + v
        if (!cells.has(id)) cells.set(id, [])
        cells.get(id).push(lot)
      }
  }
  return (x, z, y) => {
    const lots = cells.get(key(x, z))
    if (!lots) return y
    let sum = 0, total = 0, most = 0
    for (const lot of lots) {
      const dx = x - lot.x, dz = z - lot.z
      const out = Math.hypot(Math.max(0, Math.abs(dx * lot.c - dz * lot.s) - lot.w), Math.max(0, Math.abs(dx * lot.s + dz * lot.c) - lot.d))
      if (out >= reach) continue
      const t = 1 - smooth(out / reach), weight = t / (out + .15)
      sum += weight * clamp(y, lot.y - .5, lot.y - .04)
      total += weight
      most = Math.max(most, t)
    }
    if (!total) return y
    return y + (sum / total - y) * most * smooth((road(x, z) - .7) / 2.4) * smooth((water(x, z) - 1) / 3)
  }
}
