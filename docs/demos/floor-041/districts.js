import { springBasins } from './assets/springs.js'
import { pools, ridgeHeight } from './valley.js'
import { cafeX } from './plaza.js'
import { cloth } from './assets/wind.js'
import { streetLamp } from './assets/street/lamp.js'
// West shore. Sunset Lane runs downhill from the orchard, passes the café
// approach and follows the cove to the fishing quay. All distances in metres.
const { sin, cos, atan2, hypot, PI: pi } = Math

const TERR = [5.28, 7.68, 10.08]
const LANE = 1.8
const DECK = 0.35
const junction = [-46.2, cafeX(-23.5), 1.6, 5.2]
// Lane centreline [x, z, y]. Keep the junction and both thresholds level.
const laneKnots = [
  [-46.8, -9, TERR[0]],
  [-46.8, -7.5, 4.8],
  [-45.25, -4, 2.72],
  [-46.2, 0, 0.48],
  [-46.2, junction[2], 0],
  [-46.2, junction[3], 0],
  [-45, 9, 0.64],
  [-46, 13.8, 1.28],
  [-43.5, 18.8, 1.12],
  [-39.7, 23.8, 0.48],
  [-39.7, 26.8, DECK],
]

// Centripetal-free uniform Catmull-Rom, sampled about every half metre.
function spline(knots, step) {
  const out = []
  const P = (i) => knots[Math.max(0, Math.min(knots.length - 1, i))]
  for (let i = 0; i < knots.length - 1; i++) {
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
    const n = Math.max(2, Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n,
        t2 = t * t,
        t3 = t2 * t
      out.push(
        [0, 1, 2].map(
          (j) =>
            0.5 *
            (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3),
        ),
      )
    }
  }
  out.push(knots[knots.length - 1])
  // Arc length and left-hand normal for each sample.
  let s = 0
  return out.map(([x, z, y], i) => {
    const [px, pz] = out[Math.max(0, i - 1)],
      [qx, qz] = out[Math.min(out.length - 1, i + 1)]
    if (i) s += hypot(x - out[i - 1][0], z - out[i - 1][1])
    const l = hypot(qx - px, qz - pz)
    return { x, z, y, s, nx: (qz - pz) / l, nz: -(qx - px) / l }
  })
}
const lane = spline(laneKnots, 0.29)
for (const p of lane) {
  if (p.z >= junction[2] && p.z <= junction[3]) p.y = 0
  if (p.z > 23.8) p.y = Math.max(DECK, p.y)
}

const cafeApron = [-39.8, cafeX(-23.5), -1.5, 7.35]
const shapes = [
  { zone: 6, rect: cafeApron, y: 0, keep: true },
  { zone: 6, rect: junction, y: 0 },
]
for (let i = 0; i < lane.length - 1; i++) {
  const a = lane[i], b = lane[i + 1]
  shapes.push({ zone: 6, seg: [a.x, a.z, a.y], to: [b.x, b.z, b.y], w: LANE })
}

// 06. The original south pier and an east finger share the landing.
const LANDING = [-44, -35.8, 26.8, 31.3]
const PIER = [-39, -36, LANDING[3], 40.9]
const FINGER = [LANDING[1], -27.4, 27.4, 30.1]
for (const rect of [LANDING, PIER, FINGER]) shapes.push({ zone: 5, rect, y: DECK })
const HUT = [-45.95, 29.05, 4.2, 3.4]

// 04. The lane enters the lowest shelf from below. Alternate the two
// connecting flights so the full walk passes through all three orchards.
const shelves = [
  [-62, -40.8, -13.2, -9, TERR[0]],
  [-62, -42.8, -17.4, -13.2, TERR[1]],
  [-60, -40.8, -21.6, -17.4, TERR[2]],
]
const flights = [
  [[-41.8, -13.1, TERR[0]], [-41.8, -17.1, TERR[1]]],
  [[-61, -17.3, TERR[1]], [-61, -21.3, TERR[2]]],
]
for (const [x0, x1, z0, z1, y] of shelves) shapes.push({ zone: 3, rect: [x0, x1, z0, z1], y })
const crosses = [[[-42.8, -40.8]], [[-62, -60], [-44.8, -42.8]], [[-60, -58]]]
for (const [a, b] of flights) shapes.push({ zone: 3, seg: a, to: b, w: 0.92 })

// House fronts face the lane. Leave the east side open below the café.
const houses = [
  [-51.9, -5.6, 5.2, 4.4, 2, pi / 2],
  [-51.9, 1.1, 5.8, 4.6, 3, pi / 2],
  [-51.4, 8.1, 5.6, 4.6, 2, pi / 2],
  [-51.6, 14.7, 5.4, 4.4, 2, pi / 2],
  [-48.9, 21.1, 5.2, 4.4, 2, pi / 2 - 0.55],
  [-40.8, 8.8, 4.8, 3.6, 1, -pi / 2],
]

const circles = [],
  boxes = []
let solids = []

function heightIn(s, x, z) {
  if (s.seg) {
    const [ax, az, ay] = s.seg,
      [bx, bz, by] = s.to
    const dx = bx - ax,
      dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    const d = hypot(x - ax - dx * t, z - az - dz * t)
    return d <= s.w ? { y: ay + (by - ay) * t, d } : null
  }
  const [x0, x1, z0, z1] = s.rect
  // The landing and pier share an edge. It must be walkable even on an exact grid step.
  return x >= x0 && x <= x1 && z >= z0 && z <= z1 ? { y: s.y, d: 0 } : null
}

// The district surface under a point, or null where there is none. Where path segments overlap,
// the nearest centreline sets the height, so a bend does not lift the walker above the treads;
// against a flat floor the higher surface wins, and the floor wins a tie.
export function districtGround(x, z) {
  let path = null,
    floor = null
  for (const s of shapes) {
    const h = heightIn(s, x, z)
    if (!h) continue
    if (s.seg) {
      if (!path || h.d < path.d) path = { y: h.y, d: h.d, zone: s.zone }
    } else if (!floor || h.y > floor.y) floor = { y: h.y, zone: s.zone }
  }
  const best = floor && (!path || floor.y >= path.y - 0.01) ? floor : path
  return best && { y: best.y, zone: best.zone }
}

export function districtBlocked(x, z) {
  return (
    circles.some(([cx, cz, r]) => hypot(x - cx, z - cz) < r) ||
    boxes.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) ||
    solids.some(([cx, cz, r]) => hypot(x - cx, z - cz) < r)
  )
}

// Ground the new street and its houses occupy, widened by a margin.
function occupied(x, z, margin) {
  if (x > -22 && x < 33) return false
  for (const s of shapes) {
    if (s.keep) continue
    if (s.seg) {
      const [ax, az] = s.seg,
        [bx, bz] = s.to
      const dx = bx - ax,
        dz = bz - az
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
      if (hypot(x - ax - dx * t, z - az - dz * t) < s.w + margin) return true
    } else {
      const [x0, x1, z0, z1] = s.rect
      if (x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin) return true
    }
  }
  if (x < -40 && x > -57 && z > -9 && z < 28) return true
  return [...houses, HUT].some(
    ([hx, hz, w, d]) => Math.abs(x - hx) < d / 2 + margin && Math.abs(z - hz) < w / 2 + margin,
  )
}
// Boulders the coast would have scattered on the new street are left out when it is built.
export function clearRock(x, z, r) {
  const margin = r * 1.07 + 0.18
  const [a, b, c, d] = cafeApron
  return (x > a - margin && x < b + margin && z > c - margin && z < d + margin) || occupied(x, z, margin)
}
// Include overhanging foliage as well as trunks.
export const districtClearing = (x, y, z, radius = 0.6) => y < 14 && occupied(x, z, radius)

// Lower the actual bluff under the stair treads, including a margin for the
// coarse triangles spanning the carriageway. Leave the ridge above town intact.
export function gradeHill(x, y, z) {
  if (z < -24 || z > 34 || x > -32) return y
  for (const p of lane) {
    const distance = hypot(p.x - x, p.z - z)
    if (distance < 4.8) y = Math.min(y, p.y - 0.42 + Math.max(0, distance - 3.6) * 1.35)
  }
  if (x > -49 && x < -26 && z > 25) y = Math.min(y, DECK - 0.35)
  for (const [a, b] of flights) {
    if (Math.abs(a[0] - x) < 2.2 && z < a[1] + 0.5 && z > b[1] - 0.8)
      y = Math.min(y, a[2] + (b[2] - a[2]) * (a[1] - z) / (a[1] - b[1]) - 0.4)
  }
  for (const [a, b, c, d, h] of shelves)
    if (x > a - 0.9 && x < b + 0.9 && z > c - 1.4 && z < d + 1.2) y = Math.min(y, h - 0.85)
  return y
}

export function buildDistricts({ plant, T, scene, box, cyl, rod, ball, cluster, swags, rim, obj, cone, paving, kit, clock, noiseField, twilight, cityLight }) {
  let seed = 4141
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const chalk = 0xffefd4,
    navy = 0x183e54,
    honey = 0xd49744,
    oak = 0x955432,
    rope = 0xd7ac70,
    red = 0xdc4931,
    plinth = 0xd2b892
  const { house, flush, plank, pile, crate, lobsterPot, lifeRing, waveTile } = kit
  solids = kit.solids.filter(([x, z, r, top]) => {
    const g = districtGround(x, z)
    // Anything standing where the districts were cleared is gone, so it no longer blocks.
    return g && top > g.y + 0.4 && r > 0.2 && (x < -34 || x > 33) && !occupied(x, z, 0.6)
  })

  // A strip of quads between two offset curves of the centreline.
  function strip(samples, a, b, mat, uv, casts = true) {
    const pos = [],
      uvs = [],
      idx = []
    samples.forEach((p, i) => {
      for (const [k, [off, dy]] of [a, b].entries()) {
        const [x, z] = typeof off === 'function' ? off(p) : [p.x + p.nx * off, p.z + p.nz * off]
        const y = p.y + dy
        pos.push(x, y, z)
        uvs.push(...uv(p, x, y, z, k))
      }
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i)
    })
    let g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    g.setIndex(idx)
    g = g.toNonIndexed()
    g.computeVertexNormals()
    const m = new T.Mesh(g, mat)
    m.receiveShadow = true
    m.castShadow = casts
    scene.add(m)
    return m
  }
  // Same slabs as the square, aligned in world space so the joint at the café is seamless.
  const slab = paving.clone()
  slab.repeat.set(1, 1)
  slab.needsUpdate = true
  const border = waveTile.clone()
  border.repeat.set(1, 1)
  border.needsUpdate = true
  slab.anisotropy = border.anisotropy = 8
  // The lane starts 4 mm above the quay paving; the depth bias keeps it on top at a distance.
  const slabMat = new T.MeshLambertMaterial({ map: slab, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  const borderMat = new T.MeshLambertMaterial({ map: border, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  const masonry = new T.MeshLambertMaterial({ map: slab, color: 0xe6cfae, side: T.DoubleSide })
  // Height is folded into v so the risers pick up a band of slab instead of one stretched texel.
  const world = (p, x, y, z) => [(x + 40) / 8, (10 - z + y) / 8]
  // Keep the original limestone and wave inlay. Long runs on the waterfront
  // have fewer risers than the climb to the orchard.
  const RISE = 0.16
  const steps = []
  for (const p of lane) {
    const base = p.z > 21 ? DECK : 0
    const y = base + Math.round((p.y - base) / RISE) * RISE
    if (steps.length && steps[steps.length - 1].y !== y) steps.push({ ...p, y: steps[steps.length - 1].y })
    steps.push({ ...p, y })
  }
  const EDGE = LANE - 0.62
  strip(steps, [EDGE, 0.014], [-EDGE, 0.014], slabMat,
    (p, x, y, z, j) => [j * 2 * EDGE / 8, (p.s - y) / 8], false)
  for (const k of [1, -1]) {
    strip(steps, [k * LANE, 0.014], [k * EDGE, 0.014], borderMat,
      (p, x, y, z, j) => [(p.s - y) / 1.65, j ? 0.93 : 0.07], false)
    strip(steps, [k * LANE, 0], [k * LANE, -7.5], masonry, (p, x, y) => [p.s / 6, y / 6])
  }

  // Join the existing promenade at grade. The paved apron carries the lane
  // over the former west edge of the square, without a break at the corner.
  const [west, east, north, south] = junction
  const link = [{ x: west, z: 3.4, y: 0, nx: 0, nz: 1, s: 0 },
    { x: east, z: 3.4, y: 0, nx: 0, nz: 1, s: east - west }]
  box(plinth, (west - 40) / 2, -1.53, 0.8, -40 - west, 3, 19.8)
  // Garden edging on either side of the café approach.
  for (const z of [north - 0.55, south + 0.55]) {
    box(chalk, -42.12, 0.16, z, 4.24, 0.39, 0.92)
    for (let i = 0; i < 4; i++)
      cluster(i % 2 ? 'pink' : 'grove', -43.65 + i, 0.61, z, 1.5, 1.08, 0, 0.1)
  }
  for (const z of [-7.3, -4.7, -2.1]) {
    kit.cypress(-42.28, -0.06, z, 5.8 + sin(z))
    cluster('rose', -42.55, 0.53, z, 3.85, 2.17, 0, 0.13)
  }
  circles.push([-37, -0.85, 0.42], [-33.4, -0.76, 0.42])
  boxes.push([-42.85, -38.75, 6.15, 11.45])
  strip(link, [-1.8, 0.006], [1.8, 0.006], slabMat, world, false)
  strip(link, [-0.47, 0.009], [0.47, 0.009], borderMat,
    (p, x, y, z, j) => [p.s / 2.4, j ? 0.93 : 0.07], false)

  // Fill the ground between the retaining wall and the west row of houses.
  // Vary the setback along the inside bend so there is no water under the doors.
  const bank = p => [-54 + Math.max(0, p.z - 15) * 0.69, p.z]
  strip(steps, [-LANE, -0.026], [bank, -0.026], masonry, world, false)
  strip(steps, [bank, -0.026], [bank, -8], masonry, (p, x, y) => [p.s / 6, y / 6])
  const cap = new T.MeshLambertMaterial({ color: chalk, side: T.DoubleSide })
  const laneLamps = [3.9, 15, 23, 32]
  function parapet(path, side, h) {
    const k = side * LANE, outer = k + side * 0.36
    for (const offset of [k, outer])
      strip(path, [offset, -0.04], [offset, h], masonry, (p, x, y) => [p.s / 6, y / 6])
    strip(path, [k - side * 0.04, h], [outer + side * 0.04, h], cap, () => [0, 0])
    let next = 0
    for (const p of path) {
      if (p.s < next || laneLamps.some(s => Math.abs(s - p.s) < 1.1)) continue
      next = p.s + 2.6
      const off = k + side * 0.23
      cluster(sin(p.s) < 0 ? 'lemon' : 'pink', p.x + off * p.nx, p.y + h + 0.15,
        p.z + off * p.nz, 1.42, 1.05, atan2(p.nx, p.nz), 0.12)
    }
  }
  const climb = steps.filter(p => p.z < north - 0.5)
  parapet(climb, 1, 0.67)
  parapet(climb, -1, 0.42)
  parapet(steps.filter(p => p.z > 11.3 && p.z < 26.5), 1, 0.73)
  parapet(steps.filter(p => p.z > 16 && p.z < 26), -1, 0.56)

  const placeLamp = streetLamp({cyl,ball,obj,cone})
  function lamp(x,y,z) {
    placeLamp(x,y,z)
    circles.push([x,z,0.26])
  }

  for (const s of laneLamps) {
    const p = steps.find(q => q.s >= s)
    const side = s === 15 ? -1 : 1
    const offset = side * (LANE + 0.18)
    const base = p.z < north ? 0.67 : p.z > 11.3 ? 0.73 : 0
    lamp(p.x + offset * p.nx, p.y + base, p.z + offset * p.nz)
  }

  const near = z => lane.reduce((b, p) => Math.abs(p.z - z) < Math.abs(b.z - z) ? p : b)
  for (const [x, z, w, d, floors, a] of houses) {
    const y = near(z).y + 0.05
    box(plinth, x, (y - 2.4) / 2 + 0.02, z, w + 0.5, y + 2.4, d + 0.5, 0, a)
    house(x, y, z, w, d, floors, a, true)
    const { p: front } = kit.frame(x, y, z, a)
    const [tx, ty, tz] = front(-w * 0.31, 0, d / 2 + 0.32)
    cluster('pink', ...front(w * 0.36, 2.7, d / 2 + 0.25), 2.1, 1.9, a, 0.12)
    box(plinth, tx, ty - 0.64, tz, 0.8, 1.28, 0.8, 0, a)
    ball(chalk, tx, ty + 0.32, tz, 0.31, 0.34, 0.31)
    for (const h of [0.13, 0.5, 0.59]) cyl(tx, ty + h, tz, 0.28, 0.049, 0x2c6593)
    cluster('pink', tx, ty + 0.77, tz, 1, 0.78, a, 0)
    circles.push([tx, tz, 0.36])
  }
  // Cove edge below the village, leaving the old waterfall visible to the west.
  for (let i = 0; i <= 16; i++) {
    const z = -7.5 + 2.41 * i
    const x = Math.min(-49.95, -55.5 + 0.6 * Math.max(0, z - 15))
    kit.rock(x, -0.49, z, 2.55, 0.92, i)
    cluster(i % 4 ? 'grove' : 'rose', x, 1.89, z, 3.9, 3.65, 1.2, 0.15)
    if (i % 3 === 2) kit.cypress(x, 1.03, z, 5.2 + sin(i))
  }
  // A sliver of sand below the seawall tapers under the water at both ends.
  // Use the lane's bend for the high-water mark, with scattered tidal rocks.
  const beach = lane.filter(p => p.z > 10 && p.z < 25).map(p => ({
    ...p, y: -0.53, nx: 1, nz: 0,
    breadth: sin(pi * (p.z - 10) / 15) * (4.88 + 0.35 * sin(2 * p.z)),
  }))
  const sand = new T.MeshLambertMaterial({ color: 0xffdda6, side: T.DoubleSide })
  strip(beach, [0.65, 0], [p => [p.x + 1.12 + p.breadth, p.z], -0.86], sand, world, false)
  for (const [z, offset, r] of [
    [11.8, 3.3, 1.1], [12.5, 4.5, 0.66], [13.1, 4.1, 0.37],
    [16.4, 6.2, 0.51], [17.45, 5.5, 0.92], [17.7, 6.45, 0.35],
    [20.9, 3.8, 0.46], [21.4, 4.5, 0.71], [22.8, 2.3, 1.19], [23.4, 3.4, 0.64],
  ]) kit.rock(near(z).x + offset, -1.23, z, r, 0.68, z)
  kit.rock(-46.85, -0.93, 26.03, 1.85, 0.81, 2.1)
  cluster('pink', -46.85, 0.67, 26.03, 2.8, 2, 0, 0.12)
  kit.cypress(-45.78, 0.59, 24.64, 4.6)
  for (let i = 0; i < 4; i++)
    cluster(i % 2 ? 'pink' : 'grove', -45.7 + i, 1.13, 25.75, 2.2, 1.66, 0, 0.08)
  flush()

  // A bougainvillea pergola over the lane where both rows close in.
  {
    const p = near(-6.7)
    for (const k of [-1, 1]) cyl(p.x + k * p.nx * (LANE + 0.15), p.y + 1.45, p.z + k * p.nz * (LANE + 0.15), 0.09, 2.9, navy)
    const A = [p.x + p.nx * (LANE + 0.15), p.y + 2.9, p.z + p.nz * (LANE + 0.15)],
      B = [p.x - p.nx * (LANE + 0.15), p.y + 2.9, p.z - p.nz * (LANE + 0.15)]
    rod(A, B, 0.07, navy)
    for (let i = 0; i <= 6; i++) {
      const f = i / 6
      cluster('pink', A[0] + (B[0] - A[0]) * f, 3.1 + p.y + 0.25 * sin(f * pi), A[2] + (B[2] - A[2]) * f, 1.9, 1.3, atan2(p.nx, p.nz), 0.4 * (f - 0.5))
    }
  }
  // Pegged laundry suspended between the two rows of houses above Sunset Lane.
  for (const z of [-3.4, 8.45]) {
    const p = near(z)
    const point = u => [p.x + u, p.y + 4.8 + 0.046 * u * u, z]
    for (let i = -8; i < 8; i++) rod(point(i / 2), point((i + 1) / 2), 0.017, rope)
    for (const side of [-1, 1]) {
      const [u, v, w] = point(side * 4)
      rod([u, v - 1.35, w], [u, v + 0.07, w], 0.044, navy)
    }
    for (let i = -2; i <= 2; i++) {
      const [u, v, w] = point(i * 0.82)
      const len = 0.59 + 0.24 * cos(i * 3 + z), angle = 0
      const col = [0x5898ac, chalk, 0xf5b983, chalk, 0x719bc4][i + 2]
      obj(cloth, col, u, v, w, 0.66, len, 0.66, 0, angle, i * 0.103)
      for (const s of [-1, 1]) box(oak, ...point(i * 0.82 + s * 0.26), 0.037, 0.116, 0.044, 0, angle)
    }
  }

  // 06 Net Wharf: planked landing, a pier on piles and the drying nets.
  const [lx0, lx1, lz0, lz1] = LANDING,
    [px0, px1, pz0, pz1] = PIER
  for (let z = lz0 + 0.15, i = 0; z < lz1; z += 0.3, i++) {
    const a = 2 + rand() * 3
    plank(lx0 + a / 2, DECK, z, a - 0.013, 0.295, i)
    plank(lx0 + a + (lx1 - lx0 - a) / 2, DECK, z, lx1 - lx0 - a - 0.013, 0.295, i + 1)
  }
  for (let z = pz0 + 0.15, i = 0; z < pz1; z += 0.3, i++) plank((px0 + px1) / 2, DECK, z, px1 - px0 - 0.013, 0.295, i)
  // The second berth follows the bay, perpendicular to the original pier.
  const [fx0, fx1, fz0, fz1] = FINGER
  for (let z = fz0 + 0.15, i = 0; z < fz1; z += 0.3, i++)
    plank((fx0 + fx1) / 2, DECK, z, fx1 - fx0 - 0.013, 0.295, i + 3)
  for (const z of [fz0, fz1]) {
    box(oak, (fx0 + fx1) / 2, DECK - 0.31, z, fx1 - fx0, 0.26, 0.22)
    for (let i = 0; i < 4; i++) {
      const x = fx0 + 0.3 + 2.6 * i
      pile(x, z, i === 3 && z === fz0)
      circles.push([x, z, 0.22])
      if (i) swags([x - 2.6, 1.03, z], [x, 1.03, z], 0.27, 10, false)
    }
  }
  box(0x654023, (lx0 + lx1) / 2, DECK - 0.62, (lz0 + lz1) / 2, lx1 - lx0, 0.9, lz1 - lz0)
  for (const x of [lx0 + 0.33, lx1 - 0.33])
    for (const z of [lz0 + 0.33, lz1 - 0.33]) cyl(x, -1.1, z, 0.17, 2.18, oak)
  for (const x of [px0 + 0.17, px1 - 0.17]) box(oak, x, DECK - 0.32, (pz0 + pz1) / 2, 0.23, 0.26, pz1 - pz0)
  for (let z = pz0 + 0.4; z <= pz1; z += 3.2)
    for (const x of [px0 - 0.1, px1 + 0.1]) {
      pile(x, z, Math.abs(z - pz0 - 6.8) < 0.1 && x > px0)
      circles.push([x, z, 0.22])
    }
  for (const x of [px0 - 0.1, px1 + 0.1])
    for (let z = pz0 + 0.4; z + 3.2 <= pz1; z += 3.2) swags([x, 1.09, z], [x, 1.09, z + 3.2], 0.29, 12, false)
  const ringZ = pz0 + 3.6
  cyl(px1 + 0.1, 1.67, ringZ, 0.053, 1.36, navy)
  rod([px1 + 0.1, 2.28, ringZ], [px1 - 0.2, 2.28, ringZ], 0.046, honey)
  lifeRing(px1 - 0.11, 1.8, ringZ)
  for (const [x, z] of [[px0 + 0.43, pz0 + 0.9], [px1 - 0.43, pz0 + 6.05]]) {
    for (let j = 0; j < 6; j++) rim(x, DECK + 0.045 + 0.046 * j, z, 0.285 - 0.008 * j, 0.034, rope, pi / 2)
    circles.push([x, z, 0.33])
  }
  // Keep the arrival from the lane and both pier mouths clear.
  pile(lx0 + 0.3, lz0 + 0.3)
  circles.push([lx0 + 0.3, lz0 + 0.3, 0.22])
  lobsterPot(lx0 + 1.6, DECK + 0.05, lz1 - 1, 0.23)
  lobsterPot(lx0 + 1.6, DECK + 0.684, lz1 - 1, 0.04)
  lobsterPot(lx0 + 3, DECK + 0.05, lz1 - 0.7, -0.39)
  crate(lx1 - 0.75, DECK, lz1 - 0.65, 0.2, true)
  boxes.push([lx0 + 0.9, lx0 + 3.8, lz1 - 1.7, lz1], [lx1 - 1.45, lx1, lz1 - 1.3, lz1])

  // Drying net strung between two posts, in the same weave as the harbour pier.
  function netDrape(x, z, a, width) {
    const C = cos(a),
      S = sin(a)
    const P = (u, v, w) => [x + C * u + S * w, DECK + v, z - S * u + C * w]
    for (const s of [-1, 1]) {
      const [px, , pz] = P((s * width) / 2, 0, 0)
      cyl(px, DECK + 1.31, pz, 0.059, 2.69, oak)
      for (let i = 0; i < 4; i++) cyl(px, DECK + 2.38 + i * 0.052, pz, 0.076, 0.048, i % 2 ? navy : rope)
      circles.push([px, pz, 0.2])
    }
    const net = (j, i) => {
      const u = j / 20,
        v = i / 10
      return P((u - 0.5) * (width - 0.33 * v), 2.39 - 1.62 * v - 0.31 * sin(pi * u) + 0.11 * v * sin(9 * u), 0.047 * sin(u * 8 + v * 3) - 0.08 * v)
    }
    rod(net(0, 0), net(20, 0), 0.036, rope)
    for (let j = 0; j <= 20; j++) {
      if (j % 2 === 0) ball(j % 4 ? chalk : red, ...net(j, 0), 0.068, 0.087, 0.068)
      for (let i = 0; i <= 10; i++) {
        if (i < 10) rod(net(j, i), net(j, i + 1), 0.0085, 0x855e38)
        if (j < 20) rod(net(j, i), net(j + 1, i), i === 0 ? 0.021 : 0.008, rope)
      }
    }
  }
  netDrape(lx0 + 0.65, lz0 + 2.38, pi / 2, 3.66)
  boxes.push([lx0 + 0.4, lx0 + 0.9, lz0 + 0.35, lz1])

  // The net hut on the rocks behind the landing.
  const [hx, hz, hw, hd] = HUT
  box(plinth, hx, -1, hz, hd + 0.5, 2 + DECK * 2, hw + 0.5)
  house(hx, DECK, hz, hw, hd, 1, pi / 2, true)
  cluster('pink', hx + hd / 2 + 0.2, 2.2, hz - 1.2, 2.2, 2, pi / 2, 0.1)

  // 04 Lemon Terraces. Stone shelves with a paved walk along the front and a raised bed of lemon trees behind.
  const line = ([ax, az, ay], [bx, bz, by]) => {
    const l = hypot(bx - ax, bz - az),
      n = Math.ceil(l / 0.3)
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, y: ay + (by - ay) * t, s: l * t, nx: (bz - az) / l, nz: -(bx - ax) / l }
    })
  }
  function flight(samples, w) {
    const base = samples[0].y,
      out = []
    for (const p of samples) {
      const y = base + Math.round((p.y - base) / RISE) * RISE
      if (out.length && out[out.length - 1].y !== y) out.push({ ...p, y: out[out.length - 1].y })
      out.push({ ...p, y })
    }
    // Treads ride 2 cm high so the first one never shares a plane with the planks or slabs it starts from.
    const inner = w - 0.4
    strip(out, [inner, 0.02], [-inner, 0.02], slabMat, world, false)
    for (const k of [1, -1])
      strip(out, [k * w, 0.02], [k * inner, 0.02], borderMat, (p, x, y, z, j) => [(p.s + y) / 1.65, j ? 0.93 : 0.07], false)
    for (const k of [1, -1]) strip(out, [k * w, 0], [k * w, -4], masonry, (p, x, y) => [p.s / 6, y / 6])
    const rail = (p, h) => [p.x + p.nx * (w - 0.075), p.y + h, p.z + p.nz * (w - 0.075)]
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i]
      if (i % 4 === 0 || i === samples.length - 1) {
        rod(rail(p, -0.09), rail(p, 0.86), 0.046, navy)
        ball(honey, ...rail(p, 0.88), 0.071, 0.084, 0.071)
      }
      if (i) rod(rail(samples[i - 1], 0.8), rail(p, 0.8), 0.043, oak)
    }
  }
  for (const [a, b] of flights) flight(line(a, b), 0.8)
  const soil = 0x8a6440
  for (const [i, [x0, x1, z0, z1, y]] of shelves.entries()) {
    const w = x1 - x0,
      d = z1 - z0,
      cx = (x0 + x1) / 2
    box(plinth, cx, (y - 3) / 2, (z0 + z1) / 2, w, y + 3, d)
    const visible = i ? y - TERR[i - 1] : y + 0.6
    const face = line([x0, z1 + 0.006, y], [x1, z1 + 0.006, y])
    strip(face, [0, -visible], [0, 0], masonry, (p, x, h) => [p.s / 9, h / 9])
    box(0xe8c99e, cx, y - 0.102, z1, w, 0.16, 0.15)
    for (let x = x0 + 0.8; x < x1 - 0.6; x += 2.8) {
      if ((!i && Math.abs(x - lane[0].x) < LANE + 0.8) || crosses[i].some(([a, b]) => x > a - 0.6 && x < b + 0.6)) continue
      for (let j = 0; j < 4; j++)
        cluster(j === 1 ? 'pink' : 'grove', x + 0.3 * sin(j + x), y - j * 0.22, z1 + 0.09,
          1.42 - j * 0.21, 0.86, j * 0.22, 0.19 * j)
    }
    // Paved walk along the front, raised beds behind it, broken by the cross-walks.
    const walk = line([x0, z1 - 0.7, y], [x1, z1 - 0.7, y])
    strip(walk, [0.7, 0.004], [-0.7, 0.004], slabMat, world, false)
    let from0 = x0
    for (const [a, b] of [...crosses[i], [x1, x1]]) {
      if (a - from0 > 0.1) {
        box(soil, (from0 + a) / 2, y - 0.08, (z0 + z1 - 1.4) / 2, a - from0, 0.4, d - 1.4)
        box(plinth, (from0 + a) / 2, y + 0.06, z1 - 1.48, a - from0, 0.16, 0.16)
      }
      if (b > a) strip(line([(a + b) / 2, z1 - 1.4, y], [(a + b) / 2, z0, y]), [(b - a) / 2, 0.004], [-(b - a) / 2, 0.004], slabMat, world, false)
      from0 = b
    }
    // Split the parapet around the approach from the upper end of Sunset Lane.
    const entrance = lane[0].x
    const walls = i ? [[x0, x1]] : [[x0, entrance - LANE], [entrance + LANE, x1]]
    for (const [a, b] of walls) {
      box(chalk, (a + b) / 2, y + 0.28, z1 - 0.15, b - a, 0.56, 0.3)
      boxes.push([a, b, z1 - 0.3, z1])
    }
    // A row of lemon trees in the bed, clear of the flights.
    for (let x = x0 + 1.3; x < x1 - 0.9; x += 2.4) {
      if (crosses[i].some(([a, b]) => x > a - 0.8 && x < b + 0.8)) continue
      const z = z0 + 1.3 + rand() * 0.3
      plant('lemon',x,y,z,0.56 + 0.04*sin(x*9))
      for (let k = 0; k < 3; k++)
        cluster(k === 0 ? 'pink' : 'grove', x + (k - 1) * 0.54, y + 0.28, z + 0.29, 0.92, 0.63, k, 0.1)
      circles.push([x, z, 0.35])
    }
    for (const x of [x0 + 0.5, x1 - 0.5]) {
      if (crosses[i].some(([a, b]) => x > a - 0.5 && x < b + 0.5)) continue
      ball(0xf1e5cf, x, y + 0.4, z1 - 0.55, 0.34, 0.4, 0.34)
      cluster('pink', x, y + 0.9, z1 - 0.55, 1, 0.8, 0, 0)
      circles.push([x, z1 - 0.55, 0.36])
    }
  }
  lamp(-54.7, TERR[0] + 0.12, -10.86)
  lamp(-45.5, TERR[2] + 0.12, -19.86)
  for (const [x0, x1, z0, , y] of shelves) {
    for (const x of [x0 + 3.73, x1 - 4.44]) kit.cypress(x, y + 0.09, z0 + 0.48, 3.7 + cos(x))
  }

  // 05 Mist Springs.
  springBasins({T,scene,cyl,box,ball,rod,clock,twilight,noiseField,rand,lamp,pools,cityLight,
    level:ridgeHeight,register:(...circle)=>circles.push(circle)})
  flush()

  // Steam: soft sprites rise from each pool and fade.
  const puff = document.createElement('canvas')
  puff.width = puff.height = 64
  const g = puff.getContext('2d'),
    grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,0.5)')
  grad.addColorStop(0.4, 'rgba(255,255,255,0.22)')
  grad.addColorStop(0.75, 'rgba(255,255,255,0.04)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const puffMap = new T.CanvasTexture(puff)
  const steam = []
  for (const [x, z, r] of pools)
    for (let i = 0; i < 8; i++) {
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: puffMap, transparent: true, depthWrite: false, opacity: 0 }))
      sprite.userData = { x: x + (rand() - 0.5) * r, z: z + (rand() - 0.5) * r, phase: rand(), speed: 0.12 + rand() * 0.08 }
      scene.add(sprite)
      steam.push(sprite)
    }
  return function animateDistricts(t) {
    for (const s of steam) {
      const { x, z, phase, speed } = s.userData
      const life = (t * speed + phase) % 1
      s.position.set(x + 0.4 * sin(t * 0.5 + phase * 9) * life, ridgeHeight(z) + 0.2 + life * 2.6, z)
      s.scale.setScalar(1.3 + life * 3.2)
      // Steam has no light of its own after dark.
      s.material.color.setScalar(1 - 0.5 * twilight.value)
      s.material.opacity = 0.3 * sin(pi * life)
    }
  }
}
