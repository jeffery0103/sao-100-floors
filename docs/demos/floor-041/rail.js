// Metres east/south. These are the seven Bézier segments rail-0 … rail-6
// in coast-plan.svg. Work in distance along the line, not Bézier parameter,
// so braking, sleeper spacing and coupled vehicle offsets stay consistent.
const points = []
let length = 0
function to(x, z) {
  const prev = points.at(-1)
  if (prev) length += Math.hypot(x - prev.x, z - prev.z)
  points.push({ x, z, s: length })
}
function bend(ax, az, bx, bz, x, z) {
  const p = points.at(-1)
  for (let i = 1; i <= 80; i++) {
    const t = i / 80, u = 1 - t
    const at = (start, a, b, end) => u**3*start + 3*u*u*t*a + 3*u*t*t*b + t**3*end
    to(at(p.x, ax, bx, x), at(p.z, az, bz, z))
  }
}
to(-197, 4)
to(-197, -24)
bend(-197, -56, -194, -109, -156, -109)
const lemon = length + 8
to(-140, -109)
bend(-130, -109, -123, -106, -115, -104)
const westIn = length
to(-39, -88.8)
const westOut = length
bend(-33, -87.6, -27, -87, -21, -87)
const town = length + 23
to(10, -87)
bend(10 + 22/3, -87, 32 - 22/3, -86 - 2/3, 32, -86)
const eastIn = length
to(80, -82)
const eastOut = length
bend(91, -81.08, 99, -83.7, 112, -85)
to(118, -85.6)
const leftBank = length
to(148, -88.6)
const rightBank = length
to(163, -90.1)

export const tunnels = [[westIn, westOut], [eastIn, eastOut]]
export const bridge = [leftBank, rightBank]
export const railLength = length
export const platforms = [7.5, lemon, town, length - 7.6]
export const crossings = [[28.6, 2], [74.25, 2], [117, 2.75], [162.9, 2.55],
  [257.5, 2], [267.4, 2.6], [282.5, 2.55], [316.2, 3.5], [406.25, 2.9]]

const clamp = t => Math.max(0, Math.min(1, t))
function smooth(t) {
  t = clamp(t)
  return t*t*(3 - 2*t)
}
// The western ascent uses a central rack. Join constant grade to a
// horizontal stopping distance with a parabolic transition at either end.
function grade(s, a, b, run) {
  const t = clamp((s - a) / (b - a))
  const k = run / (b - a)
  if (t < k) return 0.5 * t*t / (k * (1 - k))
  if (t > 1-k) return 1 - 0.5 * (1-t)**2 / (k * (1 - k))
  return (t - k/2) / (1-k)
}
function bed(s) {
  return 0.24 + 24.9 * grade(s, 15, lemon - 8, 9)
    - 3.1 * grade(s, lemon + 8, westOut + 8, 12)
    + 3.38 * grade(s, town + 8, leftBank - 3, 12)
}
for (const p of points) p.y = bed(p.s)
export function railAt(s) {
  s = Math.max(0, Math.min(s, length))
  let lo = 0, hi = points.length - 1
  while (hi - lo > 1) {
    const k = (hi + lo) >> 1
    if (points[k].s < s) lo = k
    else hi = k
  }
  const a = points[lo], b = points[hi]
  const dx = (b.x - a.x) / (b.s - a.s), dz = (b.z - a.z) / (b.s - a.s)
  return { x: a.x + (s-a.s)*dx, z: a.z + (s-a.s)*dz, y: bed(s), dx, dz, s }
}
export const railPins = platforms.map(s => {
  const { x, y, z } = railAt(s)
  return [x, y + 1, z]
})
export const stations = platforms.map((s, i) => {
  const { x, z, dx, dz } = railAt(s)
  return [['漁人港站', '檸香田園站', '山城站', '霧泉站'][i], x - dz*2.8, z + dx*2.8, Math.atan2(-dz, dx) + (i===0 ? -1.18 : 1.18)]
})
export const railPath = []
for (let i=0; i<=80; i++) {
  const { x, z, y } = railAt(length*i/80)
  railPath.push([x, y+1, z])
}

// Coarse spatial index for terrain sampling, building exclusion and
// pedestrian collision. Segments in the index are at most four metres long.
const cells = new Map()
const key = (x, z) => (x >> 4) + (z >> 4) * 128
for (let i = 0; i < length; i+=4) {
  const a = railAt(i), b = railAt(i+4)
  const dx = b.x - a.x, dz = b.z - a.z
  const segment = { a, dx, dz, len: b.s - a.s, inv: 1/(dx*dx + dz*dz) }
  for (let u=Math.floor((a.x-24)/16); u<=Math.floor((a.x+24)/16); ++u)
    for (let v=Math.floor((a.z-24)/16); v<=Math.floor((a.z+24)/16); ++v) {
      const id = u + 128*v
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id).push(segment)
    }
}
function project(x, z, range) {
  if (x < -197-range || x > 163+range || z < -109-range || z > 4+range ||
      (z > -81 + range && x > -169 + range)) return null
  const candidates = cells.get(key(Math.floor(x), Math.floor(z)))
  if (!candidates) return null
  let best = range * range, s = -1, side
  for (const { a, dx, dz, len, inv } of candidates) {
    const u = x - a.x, v = z - a.z
    const t = clamp((u*dx + v*dz)*inv)
    const d2 = (u-dx*t)**2 + (v-dz*t)**2
    if (d2 < best) {
      best = d2
      s = a.s + t * len
      side = v * dx - u * dz
    }
  }
  if (s < 0) return null
  const d = Math.sqrt(best)
  return { s, d, lateral: side < 0 ? -d : d }
}

export function railHeight(x, z, y) {
  const p = project(x, z, 22)
  if (!p) return y
  const { s, d } = p
  const base = bed(s)
  let width = 3
  for (const stop of platforms)
    width = Math.max(width, 3 + 2*smooth((12-Math.abs(stop-s))/4))
  const influence = 12 + 10*smooth((lemon+9-s)/18)
  const approach = smooth((influence-d)/(influence-width))
  // Terrain covers the two bores beyond a short retained cut at each portal.
  for (const [a,b] of tunnels) {
    const depth = Math.min(s-a, b-s)
    if (depth <= 0) continue
    const crown = base + 6 + 0.28*Math.sin(s*0.4)
    const hill = Math.max(crown, y)
    const h = base + smooth(depth/3.1) * (hill - base)
    // The cover starts narrow at the portal and widens into the hill, so a
    // street beside the mouth keeps its grade.
    const spread = 8 + 14*smooth(depth/16)
    return y + (h-y)*(approach + (smooth((spread-d)/(spread-4))-approach)*smooth(depth/4))
  }
  // Let the brook pass under a single free arch; no pier in the water.
  if (s >= leftBank && s <= rightBank) {
    const bank = Math.min(s-leftBank,rightBank-s)
    const h = base - 5.7*smooth(bank/9)
    return y + (h-y)*(approach + (smooth((6.4-d)/3.4)-approach)*smooth(bank/5))
  }
  return y + (base-y)*approach
}

// Metres to open track, up to a given range. The bores do not count.
export function railDistance(x, z, range) {
  const p = project(x, z, range)
  return !p || tunnels.some(([a,b]) => p.s > a+4 && p.s < b-4) ? range : p.d
}

export function railLot(x, z, radius = 0) {
  const p = project(x, z, radius + 8)
  if (!p) return false
  for (const [a,b] of tunnels)
    if (p.s > a + 5 + radius && p.s < b - 5 - radius) return false
  const wide = platforms.some(s => Math.abs(p.s - s) < radius + 9) ||
    tunnels.some(pair => pair.some(s => Math.abs(p.s-s) < radius + 5))
  return p.d < radius + (wide ? 5.65 : 2.6)
}

export function railBlocked(x, z) {
  const p = project(x, z, 6)
  if (!p) return false
  const { s, d, lateral } = p
  for (const [a,b] of tunnels) {
    const depth = Math.min(s-a, b-s)
    if (depth > 4) return false
    if (depth > -1.6 && d < 4.35) return true
  }
  if (s >= leftBank && s <= rightBank) {
    const bank = Math.min(s-leftBank, rightBank-s)
    return bank < 6 && d < 2.4
  }
  if (d < 1.46 && !crossings.some(([mid,half]) => Math.abs(s-mid) < half-.25)) return true
  for (const stop of platforms) {
    const u = Math.abs(s-stop)
    if (u > 7) continue
    if (lateral < -1 && lateral > -3.5) return true
    if (Math.abs(lateral-3.97) < 0.33 && Math.abs(u-4.5)<1.68) return true
    if (Math.abs(lateral-1.78)<.24 && Math.abs(u%3-1.5)<.24) return true
  }
  return false
}
export function railWalkY(x, z, y) {
  const p = project(x, z, 5)
  if (!p) return y
  if (p.d < 1.7 && crossings.some(([mid,half]) => Math.abs(p.s-mid)<half)) return bed(p.s)+.18
  if (p.lateral > 1.3 && p.d < 4.5 && platforms.some(s => Math.abs(p.s-s)<7))
    return bed(p.s) + (p.d > 4 ? .17 : .34)
  return y
}
