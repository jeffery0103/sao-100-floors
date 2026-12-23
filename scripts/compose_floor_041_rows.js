// Lay connected street houses along the plan's own street centre lines.
// build_floor_041.py --rows runs this offline and writes the lots to the SVG.
// Boxes are [x, z, width, depth, SVG degrees, landmark, kind]. Local +Z faces the street.
export const ROW = 4, PARTY_RIGHT = 8, PARTY_LEFT = 16
// Both shore towns share the hill town's density. The lots still skip fields,
// woods, beaches and landmarks, so those stay open inside the ovals.
const oval = (x, z, u, v) => (a, b) => ((a - x) / u) ** 2 + ((b - z) / v) ** 2 < 1
// Keep the round squares painted by courtyards.js open: x, z, radius.
const squares = [[162, 33, 14.6], [204, 49, 9.7]]
const zones = [
  {name: 'hill', inside: (x, z) => x > -62 && x < 74 && z < -55 && z > -168, row: 4, alley: 2.5},
  {name: 'west', inside: oval(-142, 8, 92, 57), row: 4, alley: 2.6, landmarks: true},
  {name: 'east', inside: (x, z) => z > -50 && oval(158, 6, 80, 64)(x, z), row: 4, alley: 2.6, landmarks: true},
  // Fishing hamlets on the southern islands. Shorter rows leave the greens open.
  {name: 'islands', inside: (x, z) => x > -132 && x < 68 && z > 76 && z < 230, row: 1, alley: 24, landmarks: true},
]

// Curve lookups dominate the search, so sample every centre line once at 5 cm.
const traces = new Map()
function trace(d) {
  if (!traces.has(d)) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    const length = path.getTotalLength()
    traces.set(d, {length, points: Array.from({length: Math.floor(length * 20) + 1}, (_, i) => {
      const {x, y} = path.getPointAtLength(i / 20)
      return {x, y}
    })})
  }
  return traces.get(d)
}

// Compare a few seeded arrangements. Prefer shared walls over isolated houses.
export function composeRows(context) {
  let {boxes} = context
  // Name a zone to leave every other district exactly as it stands.
  const {only} = context
  for (const zone of zones) if (only === 'all' || only === zone.name) boxes = composeZone({...context, boxes, zone})
  return boxes
}

function composeZone(context) {
  let best, record = -Infinity
  for (let seed = 1; seed <= 16; seed++) {
    const lots = arrange(context, seed * 4141)
    const rows = lots.filter(lot => lot[6] & ROW && context.zone.inside(lot[0], lot[1]))
    const score = rows.reduce((sum, lot) => sum + !!(lot[6] & PARTY_LEFT) + !!(lot[6] & PARTY_RIGHT) - .5 * (lot[6] === ROW), 0)
    if (score > record) { best = lots; record = score }
  }
  return best
}

function arrange({zone, boxes, ground, streetStart, free, streetAt, reserved, occupied, crops, elevation}, seed) {
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const kept = boxes.filter(([x, z, , , , main]) => main || !zone.inside(x, z))
  const size = 1920, taken = new Uint8Array(size * size)
  const cell = (x, z) => Math.floor((z + 220) * 4) * size + Math.floor((x + 240) * 4)
  const at = ({x, z, a}, u, v) => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)]
  function claim(lot) {
    for (let u = -lot.w / 2; u <= lot.w / 2; u += .2)
      for (let v = -lot.d / 2; v <= lot.d / 2; v += .2) taken[cell(...at(lot, u, v))] = 1
  }
  for (const [x, z, w, d, degrees, main, kind] of kept)
    if (kind || main && zone.landmarks) claim({x, z, w, d, a: -degrees * Math.PI / 180})

  // A bend may share a sliver of wall at the back, never a room.
  function crosses(lot, last, share) {
    let hits = 0
    for (let u = -9; u <= 9; u++) for (let v = -9; v <= 9; v++) {
      const [x, z] = at(lot, u * lot.w / 20, v * lot.d / 20), dx = x - last.x, dz = z - last.z
      if (Math.abs(dx * Math.cos(last.a) - dz * Math.sin(last.a)) < last.w / 2 &&
          Math.abs(dx * Math.sin(last.a) + dz * Math.cos(last.a)) < last.d / 2) hits++
    }
    return hits > 361 * share
  }
  function valid(lot) {
    const {w, d} = lot
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
      const [x, z] = at(lot, (i / 6 - .5) * (w - .3), (j / 6 - .5) * d)
      if (squares.some(([u, v, r]) => Math.hypot(x - u, z - v) < r + .4)) return false
      if (!zone.inside(x, z) || !free(x, z) || streetAt(x, z) || reserved(x, z, .7) ||
          occupied(x, z, .7) || crops[cell(x, z)] || taken[cell(x, z)]) return false
    }
    // Leave a yard behind and a doorstep in front of every neighbouring row.
    for (const v of [-d / 2 - .8, -d / 2 - 1.7, -d / 2 - 2.6, d / 2 + .5]) for (const u of [-.42, 0, .42]) {
      const [x, z] = at(lot, u * w, v)
      if (taken[cell(x, z)]) return false
    }
    const heights = [-.5, .5].flatMap(u => [-.5, .5].map(v => elevation(...at(lot, u * w, v * d))))
    const high = Math.max(...heights), low = Math.min(...heights)
    return high - low < 4.2 && high - elevation(...at(lot, 0, d / 2 + .42)) < 2.7
  }

  const paths = ground.slice(streetStart)
    .filter(([d, , stroke, width]) => typeof d === 'string' && ['#b3b7a5', '#cea663'].includes(stroke) && width >= 3)
    .sort((a, b) => b[3] - a[3])
  const rows = []
  for (const [d, , , width] of paths) {
    const {length, points} = trace(d)
    const point = s => points[Math.min(points.length - 1, Math.max(0, Math.round(s * 20)))]
    for (const side of [-1, 1]) {
      const edge = s => {
        const p = point(s)
        const a = point(Math.max(0, s - .4)), b = point(Math.min(length, s + .4))
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, off = side * (width / 2 + .55)
        return [p.x - (b.y - a.y) / l * off, p.y + (b.x - a.x) / l * off]
      }
      let run = [], goal = zone.row + Math.floor(random() * 4)
      const finish = () => {
        run.forEach((lot, i) => {
          claim(lot)
          let kind = ROW
          for (const other of [run[i - 1], run[i + 1]]) if (other) {
            const right = (other.x - lot.x) * Math.cos(lot.a) - (other.z - lot.z) * Math.sin(lot.a) > 0
            kind |= right ? PARTY_RIGHT : PARTY_LEFT
          }
          const degrees = -lot.a * 180 / Math.PI
          rows.push([lot.x, lot.z, lot.w, lot.d, degrees, false, kind].map(v => typeof v === 'number' ? +v.toFixed(2) : v))
        })
        run = []
        goal = zone.row + Math.floor(random() * 4)
      }
      for (let s = .5; s < length - 4;) {
        const [x0, z0] = edge(s)
        const want = 4.3 + random() * 2.7
        let lot, next
        for (const front of [want, 4.3, 3.7]) {
          for (next = s + front * .6; next < length; next += .1) {
            const [x, z] = edge(next)
            if (Math.hypot(x - x0, z - z0) >= front) break
          }
          if (next >= length) continue
          const [x1, z1] = edge(next), w = Math.hypot(x1 - x0, z1 - z0)
          // The facade normal looks back toward the centre line.
          let nx = (z1 - z0) / w, nz = -(x1 - x0) / w
          const c = point((s + next) / 2)
          if (nx * (c.x - (x0 + x1) / 2) + nz * (c.y - (z0 + z1) / 2) < 0) { nx = -nx; nz = -nz }
          const a = Math.atan2(nx, nz), last = run.at(-1)
          if (last && Math.cos(a - last.a) < .965) continue
          const jog = random() * .3
          for (const depth of [7.2, 6.2, 5.2]) {
            const trial = {x: (x0 + x1) / 2 - nx * (depth / 2 + jog), z: (z0 + z1) / 2 - nz * (depth / 2 + jog), w: w + .06, d: depth, a}
            if (valid(trial) && !(last && (crosses(trial, last, .06) || crosses(last, trial, .075)))) { lot = trial; break }
          }
          if (lot) break
        }
        if (!lot) { finish(); s += .7; continue }
        run.push(lot)
        s = next
        if (run.length >= goal) { finish(); s += zone.alley }
      }
      finish()
    }
  }
  return [...kept, ...rows]
}
