import { lampGlass } from './assets/materials/palette.js'
import { wallPaint } from './assets/materials/walls.js'
import { facadeKit } from './assets/architecture/facade.js'
import { houseKit } from './assets/architecture/house.js'
import {harbour,tide} from './assets/signage.js'
import { fallsSite, millSite, ridgeHeight } from './valley.js'
import { atEntrance, aroundTower, keeperCrossing, keeperTower } from './lighthouse.js'
export { lighthouseGround } from './lighthouse.js'
import { cafeX, marketX } from './plaza.js'
import { quayKit } from './assets/maritime/quay.js'
import { fishingGear } from './assets/maritime/gear.js'
import { stoneSteps } from './assets/architecture/stairs.js'
import { cascades } from './cascades.js'
import { streamer } from './assets/wind.js'
import { clockHands } from './assets/architecture/clock.js'

// One centreline drives the deck, piers and walking surface.
const bridgeAngle = -Math.atan2(23.6, 37)
function deck(t) {
  const f = Math.max(0, Math.min(1, t / 33))
  return 1.6 * f + 0.92 * Math.sin(Math.PI * f)
}
export function causeway(x, z) {
  const a = bridgeAngle,
    c = Math.cos(a),
    s = Math.sin(a)
  const u = (x - 27) * c - (z - 6.4) * s,
    v = (x - 27) * s + (z - 6.4) * c
  const r = Math.hypot(x - 64, z - 30)
  return {
    a,
    u,
    v,
    deck,
    y: r < 9.6 ? 1.6 : deck(u),
    inside: (u >= -0.6 && u <= 37 && Math.abs(v) < 1.52) || (r > 2.55 && r < 8.98),
  }
}

// Each flight ends flush with the retaining wall. Leave room to turn on
// the landing before the next flight, including at the top lookout.
const northSteps = [
  { x: -1.35, start: -13.4, end: -22.83, low: 0, high: 5.2, landing: -25.1 },
  { x: 1.35, start: -25.1, end: -33.83, low: 5.2, high: 10.4, landing: -36.1 },
  { x: -1.35, start: -36.1, end: -44.83, low: 10.4, high: 15.2, landing: -48 },
]
export function northGround(x, z) {
  if (z > -8.6 || z < -48 || Math.abs(x) > 6.2) return null
  if (z >= -12.5 && (z <= -10.25 || Math.abs(x) > 4.6)) return 0
  for (const { x: cx, start, end, low, high, landing } of northSteps) {
    if (Math.abs(x - cx) < 0.99 && z <= start + 1 && z >= end)
      return low + (high - low) * Math.max(0, (start - z) / (start - end))
    if (Math.abs(x) < 3.35 && z < end - 0.32 && z >= landing) return high
    if (Math.abs(x - cx) < 0.99 && z < end && z >= end - 0.32) return high
  }
  return null
}

// From the ferry landing a stair meets the low point of the western cable.
const southRoad = 92.5
const crossings = [
  { x: 31.5, z: southRoad, width: 27 },
  { x: -14, z: southRoad, width: 27 },
]
const stairFoot = 73, stairTop = southRoad - 2.1, southDeck = 9.68
export function southGround(x, z) {
  if (z < 68 || z > southRoad + 1.42) return null
  if (Math.abs(z - southRoad) <= 1.42 && x >= -30.7 && x <= 48.2) {
    const run = Math.max(-27.5 - x, x - 45, 0)
    return southDeck - run * (southDeck - 8) / 3.6
  }
  if (Math.abs(x + 14) < 2.6 && z <= stairFoot) return 0.35
  if (Math.abs(x + 14) < 1.03 && z <= southRoad)
    return 0.35 + (southDeck - 0.35) * Math.min(1, (z - stairFoot) / (stairTop - stairFoot))
  return null
}

// Cut stone, painted wood and clay. All coordinates in metres.
// Each district shares one atlas, including the glazing mask for evening.
export function buildCoast({
  plant,
  T,
  scene,
  box,
  cyl,
  rod,
  ball,
  leaf,
  cluster,
  swags,
  rim,
  obj,
  cone,
  twilight,
  noiseField,
  quayBeds,
  quayLamps,
  waves,
  gradeHill,
  texture,
  clearRock,
  cityLight,
  modelsOnly = false,
}) {
  const pi = Math.PI,
    { sin, cos, abs } = Math
  let seed = 1571
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (a) => a[Math.floor(rand() * a.length)],
    signs = [-1, 1]
  const chalk = 0xffefd4,
    honey = 0xd49744,
    navy = 0x183e54,
    teal = 0x19838d,
    oak = 0x955432,
    clay = 0xbe5433
  // Trunks and boulders, recorded as [x, z, radius, top] so the outer paths can walk around them.
  const solids = [],
    hills = []
  const paint = wallPaint({ texture, rand, pick, twilight, noiseField, cityLight })
  const { face, flush, frame, facades, houses } = facadeKit({ scene, paint, box, obj })
  const {crate, lobsterPot} = fishingGear({frame, obj, rod, rim, rand})
  const stair = stoneSteps({obj,box,cyl,ball,rod,cluster})

  const chimneys = []
  const house = houseKit({ rand, pick, obj, cyl, rod, cluster, swags, face, frame, houses, chimneys })
  function cypress(x, y, z, h) {
    solids.push([x, z, 0.3, y + h])
    rand() // Preserve the placement seed used by the old colour picker.
    plant('cypress',x,y,z,h/6.4)
  }
  function wall(x, z, width, height, base) {
    box(0xcab496, x, (height + base) / 2, z - 5.56, width, height - base, 11.1)
    box(0xf3dfbe, x, height - 0.1, z - 5.46, width + 0.04, 0.21, 11.21)
    const f = frame(x, base, z)
    let n = Math.ceil(width / 5)
    for (let i = 0; i < n; i++) {
      let u = width * ((i + 0.5) / n - 0.5)
      f.panel(1, 0xdfc5aa, u, 0, 0, width / n, height - base, [0.43, 0.45, 0.84, 0.84])
      f.block(chalk, u - width / (2 * n), 0.5 * (height - base), 0.14, 0.41, height - base, 0.41)
      const angle = rand()
      if (abs(u + x) > 6.5) cluster(i % 3 ? 'lemon' : 'pink', ...f.p(u, height - base, 0.33), 5, 3.3, angle, 0.13)
    }
  }
  const atCrossing = (x, z) => (abs(z - southRoad) < 5 && x > -34 && x < 52) ||
    (abs(x + 14) < 3 && z > 68 && z < southRoad)
  // Eroded chalk bluffs. The same contour function places scree and trees on the ledges.
  function hill(x, y, z, r, h, d) {
    hills.push([x, y, z, r, h, d])
    const n = 31,
      steps = 12
    const ring = (j, k) => {
      const a = (j * 2 * pi) / n,
        f = k / steps
      const crag = 0.11 * sin(4 * a + x * 0.67) + 0.052 * sin(9 * a + z * 0.26) + 0.045 * cos(13 * a + 0.64 * k)
      const R = (1 - 0.49 * f * f - 0.09 * Math.pow(f, 6)) * (1 + crag + 0.031 * sin(2 * k + 0.8 * x))
      const dy =
        (0.05 * sin(a * 3 + y + 0.14 * k) + 0.026 * sin(a * 6 + z) + 0.026 * cos(a * 9 + k * 0.83)) *
        Math.min(1, (1 - f) * 5)
      const u = x + r * R * cos(a), w = z + d * R * sin(a)
      return [u, gradeHill(u, y + h * (f + dy), w), w]
    }
    for (let j = 0; j < n; j++) {
      const top = 8 + Math.round(1.1 * sin(j * 3 + x) + 1.1 * sin(j * 0.52 + z))
      const base = pick([0xd8c1af, 0xc3b5ac, 0xddceba, 0xcabbb0])
      const moss = pick([0x73a35b, 0x99b84d, 0x719855, 0x558e53])
      for (let k = 0; k < steps; k++) {
        let ledge = k >= top
        let fade = 0.67 + 0.28 * sin(k * 0.6 + j * 0.12) + 0.11 * sin(j)
        face(ledge ? 15 : 11, ledge ? moss : base, ring(j + 1, k), ring(j, k), ring(j, k + 1), ring(j + 1, k + 1), [
          fade * 0.85,
          fade,
          1,
          0.88,
        ])
      }
      face(15, moss, ring(j + 1, steps), ring(j, steps), [x, gradeHill(x, y + h, z), z], [x, gradeHill(x, y + h, z), z])
      const a = (j * 2 * pi) / n
      const [u, v, w] = ring(j, top)
      if (j % 2 === 0 && !atCrossing(u, w)) {
        const Y = v - 0.24
        cluster('grove', u, Y + 0.71, w, 5.9, 4.83, pi / 2 - a, 0.16 * sin(j))
        cluster(j % 8 ? 'grove' : 'rose', u, Y + 0.73, w, 4.79, 4.11, pi - a, 0)
        if (j % 4 === 0) cypress(u, Y - 1, w, 4 + rand() * 5)
      }
      if (j % 3 === 1) {
        const [p, q, t] = ring(j, Math.min(11, top + 1))
        if (!atCrossing(p, t)) crown(p, q - 1.63, t, 1.13 + rand() * 0.53, j % 5 === 1, false)
      }
      if (abs(x) > 37 || z > 65) {
        let [x0, , z0] = ring(j, Math.min(11, Math.max(0, Math.floor(((-y - 1) * steps) / h))))
        const size = 1.26 + rand() * 2.16
        rock(x0, -1.27, z0, size, 0.43 + rand() * 1.16, a)
        if (j % 3 === 0) rock(x0 + 2.7 * cos(a), -1.42, z0 + 2.7 * sin(a), size * 0.76, 0.45, a + 0.21)
      }
    }
  }
  function rock(x, y, z, r, ratio, ang, placed = false) {
    const col = pick([0xc6b4a4, 0xbda796, 0xd6c5b0, 0xcfc6b9, 0xaa9f9c])
    // The colour is drawn first so a cleared boulder leaves the random stream unchanged.
    if (!placed && clearRock?.(x, z, r)) return
    solids.push([x, z, r * 0.8, y + r * ratio])
    if(obj.detail) return obj.detail.rock(x,y,z,r,ratio,ang,col)
    const point = (j, k) => {
      const a = (j * pi) / 4
      const w = r * (1 + 0.19 * cos(a * 3 + ang)) * [0.93, 1, 0.68, 0.43][k]
      return [
        x + w * cos(a + ang) + k * 0.1,
        y + r * ratio * ([-0.63, 0.26, 0.76, 1][k] + 0.15 * sin(2 * a + k * 0.73 + ang)),
        z + 0.78 * w * sin(a + ang),
      ]
    }
    for (let i = 0; i < 8; i++) {
      for (let k = 0; k < 3; k++)
        face(11, col, point(i + 1, k), point(i, k), point(i, k + 1), point(i + 1, k + 1), [
          0.47 + 0.17 * k,
          0.5 + 0.17 * k,
          0.94,
          1,
        ])
      face(14, col, point(i + 1, 3), point(i, 3), [x, y + r * ratio, z], [x, y + r * ratio, z])
    }
  }
  function crown(x, y, z, s, rose, detail) {
    solids.push([x, z, s * 0.3, y + s * 2.4])
    if (detail) for (let i=0; i<9; i++) rand()
    plant(rose ? 'cherry' : 'oak',x,y,z,s * (detail ? 1.2 : 1.08))
  }
  const foamClock = {value:0}, spray = []
  const streams=cascades(T,scene,foamClock,twilight,noiseField)
  // The turntable uses the same builders and atlas, with no surrounding town.
  const lighthouse = () => keeperTower({
    T, scene, texture, twilight, cityLight, modelsOnly, waves, clock: foamClock, rand, pick,
    face, flush, cyl, box, ball, rod, rim, leaf, cluster, chalk, honey, navy, teal,
  })
  if (modelsOnly) return {paint,house, frame, flush, lighthouse, watermill, emeraldFalls, buildCrossing, belvedere, rock}

  // Rows are staggered around lanes to keep the gate sightline open.
  for (let [i, z, y] of [
    [0, -16, 0],
    [1, -27, 5.2],
    [2, -38, 10.4],
    [3, -49, 15.2],
  ]) {
    let end = 40 + i * 7
    wall(0, z + 4.17, 2 * end, y, -3)
    let u = -end + 0.6
    while (u < end - 5) {
      const w = 5.25 + rand() * 3.58,
        d = 4.5 + rand() * 1.15
      let x = u + w / 2
      if (abs(x) - w / 2 < 3.9) {
        u += w + 1
        continue
      }
      house(x, y, z + rand() - 0.5, w, d, pick([2, 2, 3, 3, 4]), (rand() - 0.5) * 0.29, !i)
      if (u + w < end && abs(u + w + 0.57) > 4.5) cypress(u + w + 0.57, y, z + 2, 4 + rand() * 5)
      u += w + 1.24 + rand() * 1.99
    }
    flush()
  }
  for (let s of signs) {
    // Narrow the two end lots so the west row stops before Sunset Lane.
    // Carry the easternmost lot over the rocks, clear of the market exit.
    const firstLot = s < 0 ? 32.3 : 37
    if (s > 0) box(0xd7af86, 42.3, -1.6, -6.36, 5, 3.2, 6.5)
    for (let k = 0; k < 2; k++) {
      const x = s * (firstLot + k * 5.3)
      house(x, 0, -6.36, 4.55, 6, k + 2, -s * 0.035, true)
    }
    for (let k = 0; k < 3; k++) cypress(s * (firstLot - 1.25 + k * 4), 0, -2.31, 6 + k)
    for (let j = 0; j < 2; j++) {
      let x = s * (48 + 11 * j),
        z = -14 - 3 * j
      hill(x, -5, z, 14, 10 + j * 2, 17)
      if (s < 0) {
        // Move the two old hillside houses behind the citrus grove.
        const rearX = -51.8 - j * 8.2
        box(0xd7af86, rearX, 4.03, -25.4, 7.8, 12.1, 7.5)
        house(rearX, 10.08, -25.4, 6, 5, 2, 0.14)
      } else house(x, 4 + j * 2, z, 6, 5, 2, -s * 0.72)
    }
    flush()
  }
  flush()
  // Across the bay, wrap the buildings around coves, leaving room for a ferry channel.
  for (let [cx, cz, rad, count] of [
    [-39, 89, 22, 6],
    [9, 92, 17, 5],
    [54, 92, 21, 6],
  ]) {
    for (let k = 0; k < count; k++) {
      let a = pi + ((k + 0.5) / count - 0.5) * 2.44
      let x = cx + sin(a) * rad,
        z = cz + cos(a) * rad
      if (z > 80 || x < -52 || x > 52) continue
      const y = 1.1 + rand() * 1.5
      const { p, block, panel } = frame(x, y, z, a)
      block(0xd7af86, 0, -3.6, -1, 8.95, 7.12, 10)
      panel(2, 0xe2d2b7, 0, -5, 4.01, 8.95, 5)
      block(chalk, 0, -0.08, -0.91, 9.12, 0.24, 10.17)
      house(x, y, z, 6.3 + rand(), 4.9, pick([2, 2, 3]), a)
      cypress(...p(-3.81, -0.2, 2.94), 5 + rand() * 4)
      for (let j = -2; j < 3; j++) {
        cluster(j % 3 ? 'lemon' : 'pink', ...p(j * 2, 0.29, 4.26), 3.28, 2.39, a, 0.12)
        leaf(0x8e827b, ...p(j * 2, -y - 1.1, 4.66), 1.71, 1 + rand(), 1.66, 0, j)
      }
    }
    flush()
  }

  // The harbour's civic buildings share an oxidised copper roof profile.
  const hands = []
  function belvedere(x, y, z, h, R, clock) {
    const n = 8,
      D = pi / n,
      b = 2 * R * Math.tan(D)
    cyl(x, y + h * 0.49, z, R, h * 1.02, 0xffe6b3)
    for (let i = 0; i < n; i++) {
      const a = i * 2 * D,
        { block, p, panel } = frame(x, y, z, a)
      const q = R + 0.015
      for (let j = 0; j < 3; j++) {
        const t = (j * h) / 3
        panel(1, 0xf6ddbc, 0, t, q, b, h / 3, [0.73, 0.73, 0.96, 0.96])
        panel(5, 0xfff7eb, 0, t + h * 0.039, q + 0.023, b * 0.59, h * 0.25)
        block(chalk, 0, t + 0.13, q, b + 0.19, 0.29, 0.42)
      }
      block(chalk, b / 2, h * 0.5, q, 0.31, h, 0.32)
      block(honey, b / 2, h * 0.5, q + 0.16, 0.061, h, 0.068)
      block(navy, 0, h + 0.83, R + 0.32, b + 0.28, 0.079, 0.084)
      for (let j = 0; j < 7; j++) block(navy, (j / 7 - 0.5) * (b + 0.23), h + 0.45, R + 0.32, 0.05, 0.77, 0.053)
      const top = h + (clock ? 5 : 1)
      if (clock) {
        panel(0, 0xffe6b8, 0, h, R, b, 5)
        block(chalk, b / 2, h + 2.5, R, 0.38, 5, 0.4)
        if (i % 2 === 0) {
          const r = b * 0.388
          ball(lampGlass(0xffdc8e), ...p(0, h + 2.86, R), r, r, r * 0.102, 0, a)
          rim(...p(0, h + 2.86, R + 0.11), r, 0.124, navy, 0, a)
          rim(...p(0, h + 2.86, R + 0.163), r * 0.89, 0.04, honey, 0, a)
          for (let k = 0; k < 12; k++)
            block(
              navy,
              0.75 * r * sin((k * pi) / 6),
              h + 2.86 + 0.75 * r * cos((k * pi) / 6),
              R + 0.19,
              0.07,
              0.195,
              0.05,
              (-k * pi) / 6,
            )
          if (cityLight && !modelsOnly) hands.push(clockHands({ scene, at: p(0, h + 2.86, R + 0.2), yaw: a, r, navy, honey }))
          else for (let [ang, l] of [
            [0.92, 0.82],
            [-0.7, 0.58],
          ])
            rod(p(0, h + 2.86, R + 0.2), p(l * sin(ang), h + 2.86 + l * cos(ang), R + 0.2), 0.057, navy)
        } else panel(7, chalk, 0, h + 1.34, R + 0.02, b * 0.55, 2.88)
      }
      cyl(...p(b * 0.42, top + 1.26, R * 0.84), 0.158, 2.67, chalk)
      cyl(...p(b * 0.42, top + 2.37, R * 0.84), 0.242, 0.25, honey)
      block(teal, 0, top + 2.63, R, b + 0.44, 0.24, 0.53)
    }
    const top = y + h + (clock ? 5 : 1)
    for (let ht of [y + h, top, top + 2.53]) {
      cyl(x, ht, z, R * 1.18, 0.32, chalk)
      cyl(x, ht - 0.24, z, R * 1.105, 0.166, honey)
      cyl(x, ht - 0.42, z, R * 1.08, 0.19, navy)
    }
    cyl(x, top + 1.24, z, R * 0.59, 2.49, 0x215275)
    const profile = [
      [1.25, 0],
      [1.08, 0.17],
      [0.96, 0.53],
      [0.76, 0.82],
      [0.4, 1.05],
      [0.18, 1.28],
    ]
    const pt = (i, j) => [
      x + R * profile[j][0] * sin((i * pi) / 8),
      top + 2.7 + R * profile[j][1],
      z + R * profile[j][0] * cos((i * pi) / 8),
    ]
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 16; i++) {
        face(14, i % 2 ? 0x259399 : 0x228895, pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1))
        if (i % 2 === 0) rod(pt(i, j), pt(i, j + 1), 0.057, honey)
      }
    const tip = top + 2.7 + R * 1.28
    cyl(x, tip, z, R * 0.23, 0.32, honey)
    obj(cone, teal, x, tip + 1, z, R * 0.23, 2, R * 0.23)
    cyl(x, tip + 1, z, 0.065, 3.42, honey)
    ball(honey, x, tip + 2.23, z, 0.253, 0.253, 0.253)
    obj(streamer, 0xd64a37, x + 0.05, tip + 2.27, z, 2.6, 0.92, 1)
  }
  belvedere(-12, 13, -55, 17, 4.34, true)
  belvedere(26, 13, -53, 14, 3.4, false)
  belvedere(-33, 8, -42, 15, 2.88, false)
  flush()
  // The ring of the floor rests on paired stone abutments and an open spandrel truss.
  // In the expansion the summit is 49.6 m high. Lift the complete truss,
  // including its ornaments, and extend the piers down to the seabed.
  const lift = 54,
    count = 64,
    radius = 364,
    L = 2 * radius * sin(pi / count)
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * pi) / count,
      angle = a + pi / count,
      r = radius * cos(pi / count)
    const { block, p } = frame(r * sin(angle), lift, r * cos(angle), angle)
    const X = radius * sin(a),
      Z = radius * cos(a)
    for (let [width, y, h, c] of [
      [3.1, 2, 10, navy],
      [2.3, 16, 25, 0x48737f],
      [2.61, 8, 0.74, honey],
      [2.61, 27, 0.61, honey],
      [1.82, 36, 17, navy],
      [2.86, 44.5, 2, teal],
      [2.4, 46, 0.52, honey],
    ]) {
      cyl(X, y + lift, Z, width, h, c)
    }
    cyl(X, lift / 2, Z, 3.4, lift + 3, navy)
    for (const h of [3, 26, 49]) cyl(X, h, Z, 3.72, 1.1, honey)
    obj(cone, teal, X, 48 + lift, Z, 2.7, 4, 2.7)
    for (let y of [42.7, 44.4]) block(navy, 0, y, 0, L + 0.11, 0.61, 2.62)
    block(honey, 0, 45, 0, L + 0.13, 0.24, 2.93)
    function arc(j) {
      return p(-L * 0.5 * cos((j * pi) / 18), 24 + 17.95 * sin((j * pi) / 18), 0)
    }
    for (let j = 0; j < 18; j++) {
      rod(arc(j), arc(j + 1), 0.58, 0x2b5567)
      if (j % 2 === 0) {
        const [x, y, z] = arc(j)
        cyl(x, (y + lift + 42.6) * 0.5, z, 0.163, lift + 42.6 - y, navy)
      }
      const x = L * (j / 18 - 0.5),
        t = j % 2
      rod(p(x, 42.7 + 1.7 * t, 0), p(x + L / 18, 44.4 - 1.7 * t, 0), 0.133, teal)
    }
    // Open iron tracery between the masonry piers and the upper walk.
    for (let s of signs) {
      const end = L * 0.5 * s
      const brace = (t) => p(end - s * (1.63 + 0.66 * t * t), 10 + 23.54 * t, -0.87)
      for (let k = 0; k < 8; k++) {
        const q = brace(k / 8),
          q1 = brace((k + 1) / 8)
        rod(q, q1, 0.187, navy)
        if (k % 2 === 0) rod(p(end, q[1] - lift + 1.3, -1.14), q1, 0.127, honey)
      }
      for (let j = 0; j < 7; j++) {
        const angle = ((j + 0.5) * pi) / 14
        const radial = 11.5 * cos(angle)
        const x = s * radial,
          y = 34.6 + 7.19 * sin(angle)
        const rr = 0.59 + cos(angle) * 0.59
        for (let k = 0; k < 9; k++) {
          const arc = (k) => p(x + rr * cos((k * 2 * pi) / 9), y + rr * sin((k * 2 * pi) / 9), -0.64)
          face(
            14,
            0x235371,
            arc(k),
            arc(k + 1),
            p(x + (rr + 0.21) * cos(((k + 1) * 2 * pi) / 9), y + (rr + 0.21) * sin(((k + 1) * 2 * pi) / 9), -0.64),
            p(x + (rr + 0.21) * cos((k * 2 * pi) / 9), y + (rr + 0.21) * sin((k * 2 * pi) / 9), -0.64),
          )
        }
      }
      for (let h of [8.52, 26.61, 42.92]) {
        block(0xae713e, end, h, -1.84, 4.91, 0.22, 0.49)
        block(0xe5bb64, end, h + 0.25, -1.97, 3.51, 0.17, 0.53)
      }
    }
    for (let k = 0; k < 17; k++) {
      let u = L * ((k + 0.5) / 17 - 0.5)
      block(navy, u, 43.41, -1.23, 0.119, 1.61, 0.14)
      block(0xe2ad5c, u, 44.27, -1.23, 0.124, 0.23, 0.219)
    }
    for (let k = 0; k < 10; k++) {
      const u = (k - 4.5) * L * 0.095
      block(0x36677b, u, 45.54, -1.11, 0.126, 1.21, 0.109)
    }
    block(0x3b5c72, 0, 46.14, -1.12, L, 0.19, 0.18)
    if (i % 2 === 0) flush()
  }

  // Slip between the two fleets. Keep a clear lane down the middle.
  const cedar = 0xbb7948,
    rope = 0xd7ac70,
    red = 0xdc4931
  const {plank, pile, keg, lifeRing, chime} = quayKit({box, cyl, ball, rod, rim, obj, cone, face, rand})
  for (let i = 0; i < 40; i++) {
    let a = 1.23 + rand() * 1.53,
      z = 10.15 + i * 0.3
    plank(-1.97 + a / 2, 0.042, z, a - 0.013, 0.295, i)
    plank(a / 2, 0.042, z, 3.94 - a - 0.013, 0.295, i + 1)
  }
  for (let i = 0; i < 16; i++) for (let k of [-1, 0, 1]) plank(k * 4.57, 0.042, 22.15 + i * 0.3, 4.56, 0.3, i)
  for (let s of signs) {
    box(oak, s * 1.69, -0.275, 16, 0.23, 0.26, 12.7)
    for (let i = 0; i <= 4; i++) {
      const x = s * 1.86,
        z = 10 + 3 * i
      pile(x, z, i === 1 || i === 4)
      if (i < 4) {
        swags([x, 0.78, z], [x, 0.78, z + 3], 0.29, 12, false)
        rod([x, -0.99, z], [x, -0.27, z + 3], 0.092, oak)
        rod([x, -0.27, z], [x, -0.99, z + 3], 0.092, oak)
        box(cedar, x, 0.097, z + 1.5, 0.18, 0.2, 2.89)
      }
    }
    for (let z of [22.14, 26.62]) {
      box(0x654023, 0, -0.27, z, 13.7, 0.27, 0.25)
      for (let u of [4.31, 6.63]) pile(s * u, z, u > 6 && z < 23)
      swags([s * 4.31, 0.78, z], [s * 6.63, 0.78, z], 0.21, 10, false)
    }
    pile(s * 1.86, 26.62)
    swags([s * 1.86, 0.78, 26.62], [s * 4.31, 0.78, 26.62], 0.31, 12, false)
    for (let z of [23.52, 25.14]) {
      box(navy, s * 6.58, 0.303, z, 0.104, 0.64, 0.104)
      box(chalk, s * 6.58, 0.59, z, 0.158, 0.07, 0.158)
    }
    for (let z of [13, 22]) {
      const x = s * 1.86
      lifeRing(x, 1.71, z)
    }
  }
  swags([-1.86, 0.78, 26.62], [1.86, 0.78, 26.62], 0.375, 14, false)

  crate(-5.61, 0.05, 22.96, -0.15, false)
  crate(-5.59, 0.751, 22.94, 0.04, true)
  crate(-4.12, 0.05, 23.07, 0.12, true)
  crate(5.34, 0.05, 25.83, -0.24, true)
  keg(-6.05, 24.15)
  keg(6.26, 25.79)
  keg(-1.26, 18.7)
  keg(1.25, 15.28)
  for (let [x, z] of [
    [-0.98, 13.22],
    [-5.45, 25.95],
    [5.27, 22.93],
  ]) {
    for (let j = 0; j < 8; j++) rim(x + j * 0.01, 0.076 + j * 0.019, z, 0.439 - j * 0.021, 0.031, rope, pi / 2)
  }
  // String lights follow both sides, leaving the lighthouse and gate unobstructed.
  for (let s of signs) {
    const x = s * 1.86
    swags([x, 3.12, 13], [x, 3.12, 22], 0.49, 24, true)
    for (let j = 0; j < 15; j++) {
      const f = (j + 0.5) / 15,
        z = 13 + 9 * f,
        y = 3.12 - 1.96 * f * (1 - f)
      const tip = [x + s * 0.106, y - 0.44, z + 0.105]
      face(14, [teal, chalk, red, honey, navy][j % 5], [x, y, z - 0.23], [x, y, z + 0.23], tip, tip)
    }
  }
  // Cap the quay below the paving and fit fenders and tide marks.
  for (let i = -10; i < 10; i++) {
    const x = i * 4 + 2
    frame(x, -1.28, 10.013).panel(2, 0xd8bf96, 0, 0, 0, 4, 1.32)
    for (let j = 0; j < 5; j++) box(chalk, x + (j - 2) * 0.8, -0.045, 10.08, 0.786, 0.183, 0.21)
    if (abs(x) > 2) {
      cyl(x, -0.66, 10.22, 0.147, 1.87, oak)
      for (let y of [-0.89, 0.15]) cyl(x, y, 10.22, 0.159, 0.083, navy)
      rim(x, -0.43, 10.39, 0.316, 0.088, navy)
    }
  }
  flush()

  // The orchard wraps the square and follows the stairs above the shops.
  for (let [x, y, z, s] of [
    [-37, 0, -0.85, 1.55],
    [36.4, 0, -1.1, 1.87],
    [-7.1, 0, -12.1, 1.69],
    [7.6, 0, -12.7, 1.68],
    [-18, 5, -22, 1.57],
    [14, 5, -22.6, 1.7],
    [-33.4, 0, -0.76, 1.52],
    [36, 0, 2.36, 1.72],
  ]) {
    crown(x, y, z, s, true, true)
  }
  for (let [j, y, z] of [
    [0, 0, -11],
    [1, 5.2, -22],
    [2, 10.4, -33],
    [3, 15.2, -44],
  ]) {
    let end = 39 + j * 7
    for (let i = -end + 3; i < end; i += 5 + rand() * 5) {
      let r = 0.85 + rand() * 0.8
      if (abs(i) < 6.77) continue
      crown(i, y, z + (rand() - 0.5) * 0.72, r, rand() < 0.37, false)
    }
  }
  for (let s of signs) {
    for (let k = 0; k < 5; k++) {
      let x = (42 + k * 3.7) * s,
        z = -0.74 - k * 0.71
      const size = 2 + rand() * 3.9
      rock(x, -1.6, z, size, 1.09, rand() * pi)
      rock(x + 1.6, -1.81, z + size * 0.68, size * 0.71, 0.82, rand() * pi)
      crown(x, size * 0.8 - 2.1, z, 1.36, k % 4 === 2, false)
      for (let j = 0; j < 4; j++)
        cluster(j ? 'grove' : 'pink', x + 2 * sin(j), size * 0.82 - 1, z + 1.4, 5.2, 4.45, j, 0)
    }
    for (let j = 0; j < 10; j++) {
      let x = s * (40.4 + rand() * 1.6),
        z = -2.6 + 1.19 * j
      rock(x, -1.31, z, 2.84, 1.45 * rand() + 0.44, j)
      cluster(j % 3 ? 'lemon' : 'pink', x, 1.94, z, 3.6, 2.88, pi / 2, 0)
    }
    for (let j = 0; j < 6; j++) {
      rock(s * (39.23 - j * 0.88), -1.56, 10.11 + rand() * 1.37, 2.27, 1.1, pi * 0.71 * j)
    }
    flush()
  }
  // Profile behind the distant arcade. Long, pale ridges keep the sea opening legible.
  for (let layer = 0; layer < 2; layer++) {
    const radius = 354 + layer * 48
    function ridge(j, k) {
      let a = (j * 2 * pi) / 240
      let h =
        13 +
        14 * layer +
        4 * sin(11 * a) +
        3 * cos(a * 19 + layer * 5) +
        1.6 * cos(a * 43) +
        1.02 * sin(a * 53 + layer)
      let r = radius + 6 * cos(a * 7) + k * 0.24 * h
      return [r * sin(a), -2.55 + h * [0, 0.41, 0.82, 1][k], r * cos(a)]
    }
    for (let i = 0; i < 240; i++) {
      for (let k = 0; k < 3; k++)
        face(14, k === 2 ? 0x47777a : 0x46617a, ridge(i, k), ridge(i + 1, k), ridge(i + 1, k + 1), ridge(i, k + 1))
    }
    flush()
  }
  const mistMap = texture(128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#ffffffdb')
    g.addColorStop(0.48, '#e5faff8c')
    g.addColorStop(1, '#cbf4ff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const mist = new T.MeshLambertMaterial({
    map: mistMap,
    transparent: true,
    opacity: 0.49,
    depthWrite: false,
    side: T.DoubleSide,
    emissive: 0x4a5666,
  })
  function falls(x, z, a, h, w, source = 0, end = -1.13, lip = true) {
    const { p } = frame(x, source, z, a)
    const reach = h * 0.24 + 0.25
    streams.drop(p, h, end - source, w, reach, x + z, lip)
    if (lip) {
      for (let j = 0; j < 9; j++) {
        const edge = j === 0 || j === 8
        const q = p(((j - 4) * w) / 8, h - (edge ? 1.16 : 2.52), -1.82)
        rock(...q, 2.49, 0.85, pi * 0.79 * j)
        if (edge) cluster('grove', q[0], q[1] + 2.2, q[2], 4.22, 3.84, a, 0.43)
      }
      // Wet stones split the stream before the drop. Keep the terrain seed
      // independent from these local details.
      const saved = seed
      // Short side spill over the moss shelf, below the main lip.
      const ledge = w * 0.398
      for (let j = 0; j < 4; j++) {
        const u = -ledge - 0.39 * j
        const y = 0.34 * h - 1.3 - 0.82 * j
        rock(...p(u, y, reach * 0.79), 1.63 + j * 0.28, 0.93, j)
        cluster(j === 2 ? 'pink' : 'grove', ...p(u - 0.56, y + 1.48, reach * 0.91), 2.21, 1.58, a, j * 0.17)
      }
      streams.drop((u, y, d) => p(u - ledge + 0.25, y, reach * 0.83 + d),
        h * 0.34 + 0.19, end - source, w * 0.143, 2.62, z, true)
      for (const [offset, size] of [[-0.282, 0.71], [0.005, 0.91], [0.34, 0.57]]) {
        rock(...p(offset * w, h - size * 0.56, -0.17), size, 1, x + offset * 7)
        rock(...p(offset * w, end - source - 0.17, reach * 1.23), size * 1.17, 0.94, z + offset * 4)
      }
      // Keep the footpath above Emerald Falls clear.
      seed = saved
      streams.brook((u, t) => p(u * w, h + 0.04 * (1 - t), (t - 1) * 2.1), w, x + z)
    }
    for (let j = 0; j < (lip ? 14 : 4); j++) {
      const [x0, y0, z0] = p((rand() - 0.5) * w, end - source, reach + rand())
      spray.push({ x: x0, y: y0, z: z0, s: w * (0.18 + rand() * 0.19), seed: rand() * 19 })
    }
  }
  function emeraldFalls() {
    const [x, z, height] = fallsSite
    const base = ridgeHeight(z)
    for (const side of signs) {
      for (let j = 0; j < 5; j++) {
        const u = x + side * (5.8 + 0.9 * cos(j * 2.7 + side))
        rock(u, base + 1.9 * j, z + 1.2, 2.35, 1.42, j)
        if (j % 2 === 0) cluster(j === 2 && side < 0 ? 'pink' : 'grove',
          u + side * 0.65, base + 2 + j * 1.9, z + 2.3, 3.2 + cos(j), 1.9, 0, 0)
        const bank = 8.6 + j * 1.08
        rock(x + side * bank, base + 5.2 - j * 1.15, z + 3.6 + j * 0.6, 3.3, 1.45, j + side)
      }
      crown(x + side * 8.4, base + height - 0.9, z - 1, 1.15, side > 0, false)
    }
    falls(x, z + 0.32, 0, height + 0.2, 8, base, base - 0.74)
    if (modelsOnly) streams.finish()
    flush()
  }
  emeraldFalls()

  // The seven arches to the tidal lookout.
  const road = causeway(27, 6.4),
    axis = frame(27, 0, 6.4, road.a),
    along = axis.p
  const clear = 34.75,
    span = clear / 7,
    pier = 0.68
  function stoneArch(x, base, half, rise, thickness, out, depth, p = along) {
    function edge(j, inner, z) {
      const angle = (pi * j) / 16
      const w = inner ? half : half + thickness
      return p(x - w * cos(angle), base + (inner ? rise : rise + thickness) * sin(angle), z)
    }
    for (let j = 0; j < 16; j++) {
      let a = edge(j, true, out),
        b = edge(j + 1, true, out),
        c = edge(j + 1, false, out),
        d = edge(j, false, out)
      let k = j === 7 || j === 8
      face(14, k ? 0xe5bc83 : pick([chalk, 0xe8cfa5, 0xf2dbb9, 0xfff1ce]), a, b, c, d, [0.67, 0.73, 1, 0.97])
      face(14, 0xa57d53, a, edge(j, true, out - depth), edge(j + 1, true, out - depth), b)
      face(14, 0xccaa80, b, edge(j + 1, true, out - depth), edge(j + 1, false, out - depth), c)
      face(14, chalk, d, c, edge(j + 1, false, out - depth), edge(j, false, out - depth))
    }
  }
  for (let i = 0; i < 7; i++) {
    const start = i * span,
      end = start + span,
      x = start + span / 2
    const h = Math.min(road.deck(start), road.deck(end))
    const P = (u, v, k) => along(u, road.deck(u) + v, k)
    // Build the spandrels up to the sloped coping without filling the arch void.
    for (let s of signs) {
      let radius = (span - pier) / 2,
        rise = h + 0.26
      for (let j = 0; j < 16; j++) {
        let a = (pi * j) / 16,
          b = (pi * (j + 1)) / 16
        let u = x - radius * cos(a),
          v = x - radius * cos(b)
        face(
          14,
          0xe6c79e,
          along(u, -0.94 + rise * sin(a), s * 1.79),
          along(v, -0.94 + rise * sin(b), s * 1.79),
          P(v, -0.15, s * 1.79),
          P(u, -0.15, s * 1.79),
          [0.66, 0.69, 1, 1],
        )
      }
      stoneArch(x, -0.94, radius, rise, 0.268, 1.98 * s, 2 * s)
      const k = 1.86 * s
      for (let j = 0; j < 8; j++) {
        const u = start + (j * span) / 8,
          v = u + span / 8
        face(1, 0xffefd7, P(u, -0.3, k), P(v, -0.3, k), P(v, -0.09, k), P(u, -0.09, k))
        axis.block(chalk, (u + v) * 0.5, road.deck((u + v) * 0.5) - 0.104, k, span / 8 + 0.007, 0.172, 0.41)
        axis.block(navy, u, road.deck(u) + 0.45, k, 0.079, 0.92, 0.078)
        if (i > 0 && j === 2) {
          let t = u + 0.22
          cluster(i % 3 ? 'pink' : 'lemon', ...P(t, 0.36, k + 0.17 * s), 2.08, 1.72, road.a, 0.1)
          axis.block(0xae6441, t, road.deck(t) + 0.17, k + 0.198 * s, 1.45, 0.31, 0.36)
        }
      }
      for (let dy of [0.087, 0.71, 0.94]) rod(P(start, dy, k), P(end, dy, k), dy === 0.94 ? 0.057 : 0.043, dy === 0.94 ? honey : navy)
      swags(P(start, 2.32, k), P(end, 2.32, k), 0.53, 12, true)
    }
    for (let j = 0; j < 4; j++) {
      let u = start + (span * j) / 4,
        v = u + span / 4
      face(1, 0xffebce, P(u, 0, 1.86), P(v, 0, 1.86), P(v, 0, -1.86), P(u, 0, -1.86))
      face(14, 0xc4a687, P(u, -0.16, 1.86), P(v, -0.16, 1.86), P(v, -0.16, -1.86), P(u, -0.16, -1.86))
    }
  }
  for (let j = 0; j <= 7; j++) {
    let x = j * span,
      y = road.deck(x)
    axis.block(0xb69673, x, (y - 2.14) / 2, 0, pier + 0.086, y + 2.14, 3.98)
    for (let s of signs) {
      let z = s * 1.87
      axis.block(chalk, x, (y - 1.5) / 2, z, 0.73, y + 1.55, 0.77)
      for (let yy of [-0.92, y - 0.36, y + 0.067]) axis.block(0xdbb07d, x, yy, z, 0.92, 0.19, 0.91)
      cyl(...along(x, y + 0.58, z), 0.244, 1.07, chalk)
      cyl(...along(x, y + 1.05, z), 0.329, 0.165, honey)
      cyl(...along(x, y + 1.77, z), 0.071, 1.4, navy)
      cyl(...along(x, y + 2.61, z), 0.203, 0.53, lampGlass(0xffdc8e))
      for (let dy of [2.32, 2.91]) cyl(...along(x, y + dy, z), 0.277, 0.104, navy)
      for (let k = 0; k < 4; k++)
        cyl(...along(x + cos((k * pi) / 2) * 0.2, y + 2.61, z + sin((k * pi) / 2) * 0.2), 0.021, 0.55, navy)
      obj(cone, teal, ...along(x, y + 3.08, z), 0.353, 0.321, 0.353)
      ball(honey, ...along(x, y + 3.29, z), 0.057, 0.106, 0.057)
      rim(...along(x, y - 0.66, z + s * 0.401), 0.217, 0.04, navy, 0, road.a)
    }
  }
  flush()
  const waveFlag = lighthouse()
  function enamel(x,y,z,w,h,paint,yaw) {
    const map=texture(1024,paint)
    map.anisotropy=8
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,roughness:.67}))
    plane.position.set(x, y, z)
    plane.rotation.y = yaw
    scene.add(plane)
  }
  const animateCrossing = buildCrossing()
  function buildCrossing(part) {
    return keeperCrossing({
      part, T, scene, waves, twilight, face, flush, frame, stoneArch, enamel, tide,
      cyl, rod, obj, cone, ball, rim, leaf, cluster, chalk, honey, teal, navy,
    })
  }
  const indigo = 0x204c77
  function curl(x, y, z, side, r, c) {
    const p = (t) => [
      x + side * r * (1 - 0.63 * t) * cos(t * pi * 2.24),
      y + r * (1 - 0.63 * t) * sin(t * pi * 2.24),
      z,
    ]
    for (let i = 0; i < 14; i++) rod(p(i / 14), p((i + 1) / 14), 0.026, c)
    ball(honey, ...p(1), 0.052, 0.052, 0.052)
  }
  // Narrow maritime gantry, clear of the central walkway and the view of the gate.
  for (let s of signs) {
    let x = s * 1.91
    box(oak, x, 2.31, 10.08, 0.21, 4.64, 0.245)
    for (let k of [0.27, 0.94, 2.59, 3.86, 4.38, 4.62]) {
      box(k > 4 ? honey : navy, x, k, 10.08, 0.254, 0.096, 0.301)
      for (let t of signs) ball(honey, x, k, 10.08 + 0.16 * t, 0.034, 0.032, 0.031)
    }
    box(cedar, x, 4.69, 10.08, 0.374, 0.121, 0.39)
    obj(cone, indigo, x, 4.92, 10.08, 0.276, 0.41, 0.276)
    ball(honey, x, 5.16, 10.08, 0.067, 0.081, 0.067)
    for (let z of [9.94, 10.22]) {
      for (let i = 0; i < 10; i++) {
        const arc = (j) => [s * (0.536 + 1.315 * cos((j * pi) / 20)), 2.63 + 1.669 * sin((j * pi) / 20), z]
        rod(arc(i), arc(i + 1), 0.045, navy)
      }
      curl(s * 1.498, 3.983, z, s, 0.301, honey)
    }
    chime(1.49 * s, 3.52, 10.07, 0.74)
    chime(2.483 * s, 4.41, 10.07, 1)
    rod([s * 1.87, 3.64, 10.08], [s * 2.49, 4.39, 10.08], 0.048, navy)
    box(0xbd7945, s * 0.975, 4.169, 10.07, 0.042, 0.476, 0.049)
    for (let z of [9.984, 10.18]) for (let y of [3.64, 4.11]) ball(honey, s * 1.129, y, z, 0.034, 0.034, 0.024)
  }
  box(0x79442c, 0, 4.487, 10.08, 5.43, 0.201, 0.218)
  box(honey, 0, 4.56, 10.08, 5.57, 0.043, 0.234)
  box(navy, 0, 3.921, 10.08, 2.42, 0.665, 0.155)
  enamel(0, 3.92, 10.171, 2.38, 0.632, c=>harbour(c,false), 0)
  enamel(0, 3.92, 9.989, 2.38, 0.632, c=>harbour(c,true), pi)

  for (let x of [-1.91, 1.91]) {
    const s = Math.sign(x)
    for (let k = 0; k < 14; k++) {
      const z = 10.08 + 0.21 * sin(k * 1.3),
        u = x + 0.14 * s * cos(k * 1.65)
      cluster(k % 4 ? 'pink' : 'lemon', u, 4.77 - 0.11 * k, z, 0.81, 0.65, 0.73 * k, 0.3)
    }
  }
  // Trap stacks, brass swivels and a draped net on the open sides of the landing.

  lobsterPot(5.58, 0.05, 22.98, 0.23)
  lobsterPot(5.58, 0.684, 22.98, 0.04)
  lobsterPot(-4.81, 0.05, 25.823, -0.39)
  const netFrame = frame(-6.71, 0.071, 24.4, pi / 2)
  for (let s of signs) {
    const z = 24.4 + s * 1.84
    cyl(-6.71, 1.31, z, 0.059, 2.69, oak)
    for (let i = 0; i < 4; i++) cyl(-6.71, 2.38 + i * 0.052, z, 0.076, 0.048, i % 2 ? navy : rope)
  }
  const net = (j, i) => {
    let u = j / 20,
      v = i / 10
    return netFrame.p(
      (u - 0.5) * (3.66 - 0.33 * v),
      2.39 - 1.62 * v - 0.31 * sin(pi * u) + 0.11 * v * sin(9 * u),
      0.047 * sin(u * 8 + v * 3) - 0.08 * v,
    )
  }
  rod(net(0, 0), net(20, 0), 0.036, rope)
  for (let j = 0; j <= 20; j++) {
    if (j % 2 === 0) ball(j % 4 ? chalk : red, ...net(j, 0), 0.068, 0.087, 0.068)
    for (let i = 0; i <= 10; i++) {
      if (i < 10) rod(net(j, i), net(j, i + 1), 0.0085, 0x855e38)
      if (j < 20) rod(net(j, i), net(j + 1, i), i === 0 ? 0.021 : 0.008, rope)
    }
  }
  // Bronze brackets and looped lines on each of the lamp posts.
  for (let x of quayLamps) {
    for (let s of signs) curl(x + s * 0.231, 2.69, 9.655, s, 0.19, navy)
    chime(x - 0.393, 2.86, 9.64, 0.63)
    for (let y of [0.81, 1.11, 2.79]) cyl(x, y, 9.64, 0.112, 0.038, honey)
  }
  for (let x of [-1.86, 1.86]) {
    for (let z of [13, 22]) {
      for (let s of signs) cyl(x, 2.98 + 0.15 * s, z, 0.183, 0.046, honey)
      for (let j = 0; j < 12; j++) {
        const a = (j * pi) / 6
        rod(
          [x + 0.26 * sin(a), 3.59, z + 0.26 * cos(a)],
          [x + 0.029 * sin(a), 3.995, z + 0.029 * cos(a)],
          0.012,
          honey,
        )
      }
    }
  }

  // The channel to the inner sea passes beneath the copper footbridge.
  function crossing({ x, z, width }) {
    const y = southDeck - 0.25
    const { p, block } = frame(x, y, z)
    for (let s of signs) {
      // The outer ends step down to the grass. The inner ends share a promenade.
      if (x * s > 0) {
        for (let j = 0; j < 9; j++) {
          const h = southDeck - (j + 1) * (southDeck - 8) / 9
          block(chalk, s * (width / 2 + 0.2 + j * 0.4), h / 2 - y, 0, 0.4, h, 4.21)
        }
      }
      const u = s * width * 0.397
      block(0xd6ba97, u, -(y + 2) * 0.5, 0, 2.18, y + 2, 5.91)
      for (let v of [-1.9, 1.9]) {
        cyl(...p(u, 3.89, v), 0.37, 8.49, navy)
        for (let t of [-0.47, 0.08, 1.26, 6.71, 8.06]) cyl(...p(u, t, v), 0.586, 0.279, honey)
        obj(cone, teal, ...p(u, 8.85, v), 0.693, 1.42, 0.693)
        ball(honey, ...p(u, 9.62, v), 0.149, 0.235, 0.149)
        for (let k = 0; k < 4; k++) {
          let v0 = k * 0.25,
            v1 = (k + 1) * 0.25
          const anchor = (f) => p((width * 0.48 - 0.083 * width * f) * s, 1.04 + 6.97 * f * f, v)
          rod(anchor(v0), anchor(v1), 0.078, honey)
        }
      }
      for (let t of [0.11, -1.29, 7.41]) block(t > 0 ? navy : chalk, u, t, 0, 2.61, 0.55, 6.68)
      for (let j = 0; j < 3; j++) {
        cluster(j ? 'grove' : 'rose', ...p(u - 1.62 + 1.31 * j, 0.18, -3.17), 3.42, 2.58, 0, j * 0.1)
      }
    }
    block(0x985037, 0, -0.046, 0, width, 0.59, 4.21)
    const steps = 40
    for (let s of signs) {
      const k = s * 1.91
      const landing = x < 0 && s < 0
      const arc = (j, dy) =>
        p(width * 0.397 * cos((pi * j) / steps), -y - 1 + (y - 0.28) * sin((pi * j) / steps) + dy, k)
      const cable = (j) => p((j / steps - 0.5) * width * 0.794, 2.44 + 5.63 * ((j / steps) * 2 - 1) ** 2, k)
      for (let i = 0; i < steps; i++) {
        let x = (i / steps - 0.5) * width * 0.794,
          h = 2.44 + 5.63 * ((i / steps) * 2 - 1) ** 2
        rod(arc(i, 0), arc(i + 1, 0), 0.54, navy)
        rod(arc(i, -0.7), arc(i + 1, -0.7), 0.118, honey)
        if (i % 2 === 0) rod(arc(i, 0), p(width * 0.397 * cos((pi * i) / steps), -0.13, k), 0.103, 0x994f35)
        rod(cable(i), cable(i + 1), 0.111, 0xe3a45a)
        if (landing && abs(x) < 1.3) continue
        if (i % 2 === 0) {
          cyl(...p(x, h / 2, k), 0.037, h, navy)
          ball(honey, ...p(x, h, k), 0.157, 0.157, 0.157)
        }
        block(navy, x, 0.74, k, 0.047, 1.12, 0.057)
      }
      for (let v of [-0.38, 0.16, 1.29]) {
        if (landing && v > 0) {
          const length = width / 2 - 1.26
          for (const side of signs) block(honey, side * (1.26 + length / 2), v, k, length, 0.129, 0.136)
        } else block(v < 0 ? navy : honey, 0, v, k, width, 0.129, 0.136)
      }
      for (let i = 0; i < 13; i++) {
        const u = (i - 6) * width * 0.059
        if (x < 0 && i === 6) continue
        cyl(...p(u, 1.4, k), 0.04, 0.24, navy)
        cyl(...p(u, 1.64, k), 0.102, 0.299, lampGlass(0xffdc8e))
        obj(cone, navy, ...p(u, 1.875, k), 0.235, 0.238, 0.235)
      }
    }
  }
  // Cross the saddles inland of the waterfront houses and the rail terminus.
  for (const bridge of crossings) crossing(bridge)
  box(oak, -14, 0.12, 70.5, 5.6, 0.4, 5)
  for (let i = 0; i < 20; i++) plank(-14, 0.35, 68.125 + 0.25 * i, 5.6, 0.24, i)
  for (const s of signs) {
    for (const z of [68.25, 70.5, 72.75]) pile(-14 + s * 2.76, z)
    swags([-14 + s * 2.76, 1, 68.25], [-14 + s * 2.76, 1, 72.75], 0.3, 14, false)
  }
  stair(-14, stairFoot, 0.35, southDeck - 0.35, stairTop - stairFoot, 2.4, 1)
  box(0xd5b891, 8.75, 6.55, southRoad, 18.5, 6.24, 4.21)
  for (const s of signs) {
    const z = southRoad + s * 2
    box(chalk, 8.75, 10, z, 18.5, 0.68, 0.36)
    for (let j = 0; j < 9; j++)
      cluster(j % 3 ? 'grove' : 'pink', 0.75 + j * 2, 10.25, z, 2.6, 1.4, 0.1, 0)
  }
  // Moorland stone stairs and landings make the rear elevations continuous.

  for (const { x: cx, start, end: z, low, high: h } of northSteps) {
    stair(cx, start, low, h - low, start - z, 2.4)
    for (const side of signs) {
      const a = side < 0 ? -4.5 : cx + 1.2
      const b = side < 0 ? cx - 1.2 : 5.5
      box(chalk, (a + b) / 2, h + 0.22, z, b - a, 0.44, 0.28)
      rod([a, h + 0.9, z], [b, h + 0.9, z], 0.053, honey)
      for (let j = 0; j <= 6; j++) cyl(a + (b - a) * j / 6, h + 0.66, z, 0.038, 0.5, navy)
      const x = side * 3.98
      box(chalk, x, h + 0.3, z - 1.45, 0.76, 0.6, 2.45)
      box(0x285884, x, h + 0.55, z - 1.45, 0.81, 0.08, 2.49)
      for (let j = 0; j < 4; j++) {
        const fz = z - 0.58 - j * 0.56
        cluster(j % 2 ? 'pink' : 'grove', x, h + 0.82, fz, 1.35, 1.04, pi / 2, 0)
        cluster('pink', x - side * 0.19, h + 0.81, fz, 1.01, 0.91, 0.16 * j, 0)
      }
      const post = side * 3.8
      cyl(post, h + 1.63, z - 0.34, 0.071, 3.26, navy)
      cyl(post, h + 3.23, z - 0.34, 0.183, 0.48, lampGlass(0xffdf9a))
      obj(cone, navy, post, h + 3.59, z - 0.34, 0.3, 0.26, 0.3)
      for (const dy of [2.98, 3.47]) cyl(post, h + dy, z - 0.34, 0.211, 0.06, honey)
    }
    swags([-3.8, h + 2.98, z - 0.34], [3.8, h + 2.98, z - 0.34], 0.42, 18, true)
    for (let x = -37; x < 39; x += 5) {
      if (abs(x) < 4) continue
      const w = 1.68
      stoneArch(x, h - 2.85, w, 1.94, 0.211, 0.01, 0.15, (u, v, d) => [u, v, z + d + 0.21])
      const f = frame(x, 0, z + 0.084)
      f.panel(5, 0xa17f64, 0, h - 4.94, 0, 3.63, 4.21)
      for (let s of signs) f.block(chalk, s * 1.781, h - 3.846, 0.04, 0.265, 2.32, 0.26)
      if (abs(x) > 5) f.block(chalk, 0, h + 0.22, 0, 4.98, 0.47, 0.38)
      if ((x + 37) % 10 === 0) cluster('pink', x, h - 0.096, z + 0.25, 4.21, 2.61, 0.14, 0)
    }
  }
  // A shaded seat facing the harbour at the head of the stairs.
  for (const s of signs) {
    cyl(s * 3.65, 16.65, -47.6, 0.11, 2.9, navy)
    for (const z of [-47.45, -47.91]) cyl(s * 1.1, 15.42, z, 0.06, 0.44, navy)
    cluster('pink', s * 3.6, 18.2, -47.55, 2.34, 1.3, 0, 0)
  }
  swags([-3.65, 18.1, -47.6], [3.65, 18.1, -47.6], 0.55, 18, true)
  for (let j = 0; j < 4; j++) {
    box(oak, 0, 15.68, -47.4 - j * 0.17, 2.7, 0.09, 0.15)
    box(oak, 0, 15.78 + j * 0.14, -47.96, 2.7, 0.12, 0.09)
  }
  for (let k = 0; k < 24; k++) {
    const x = -34.5 + k * 3
    if (abs(x) > 0.92) {
      box(0xe3d5b5, x, 0.003, -10.76, 2.967, 0.025, 1.96)
      box(indigo, x, 0.026, -10.12, 2.947, 0.024, 0.16)
    }
  }
  flush()

  // The spring hamlet's overshot wheel. Its axle is shared with the mill.
  const wheel = watermill(millSite)
  function watermill(site) {
    const mill = frame(...site)
    const millAngle = site[3]
    const wheelRoot = new T.Group()
    wheelRoot.position.set(...mill.p(0, 2.61, 1.44))
    wheelRoot.rotation.y = millAngle
    scene.add(wheelRoot)
    const wheel = new T.Group()
    wheelRoot.add(wheel)
    const woodMat = new T.MeshLambertMaterial({ color: 0x914421 }),
      bronzework = new T.MeshLambertMaterial({ color: honey })
    const boards = new T.InstancedMesh(new T.BoxGeometry(), woodMat, 62)
    const bolts = new T.InstancedMesh(new T.SphereGeometry(0.078, 7, 5), bronzework, 36)
    const part = new T.Object3D()
    let index = 0
    for (let k = 0; k < 18; k++) {
      let a = (k * pi) / 9
      for (let s of signs) {
        part.position.set(3.56 * cos(a), 3.56 * sin(a), s * 0.69)
        part.scale.set(1, 1, 1)
        part.updateMatrix()
        bolts.setMatrixAt(2 * k + (s + 1) / 2, part.matrix)
        part.position.set(1.79 * cos(a), 1.79 * sin(a), s * 0.55)
        part.scale.set(3.34, 0.184, 0.192)
        part.rotation.z = a
        part.updateMatrix()
        boards.setMatrixAt(index++, part.matrix)
      }
      part.position.set(3.81 * cos(a), 3.81 * sin(a), 0)
      part.scale.set(0.764, 0.13, 1.67)
      part.rotation.z = a - 0.13
      part.updateMatrix()
      boards.setMatrixAt(index++, part.matrix)
    }
    for (let i = 0; i < 8; i++) {
      part.position.set(0, 0, 0)
      part.scale.set(1, 0.96, 1.53)
      part.rotation.z = (i * pi) / 16
      part.updateMatrix()
      boards.setMatrixAt(index++, part.matrix)
    }
    wheel.add(boards, bolts)
    for (let s of signs)
      for (let radius of [1.46, 3.47, 3.79]) {
        const hoop = new T.Mesh(
          new T.TorusGeometry(radius, radius === 3.47 ? 0.156 : 0.084, 6, 48),
          radius === 3.47 ? woodMat : bronzework,
        )
        hoop.position.z = s * 0.562
        wheel.add(hoop)
      }
    const millY = 1.7
    mill.block(0xdfc4a7, -2, -0.01, -3.3, 10.52, 3.42, 7.38)
    mill.panel(2, 0xddc4ae, -2, -1.82, 0.41, 10.52, 3.54)
    house(...mill.p(-2.25, millY, -3.68), 8.34, 5.36, 2, millAngle, true)
    for (let s of signs) {
      rod(mill.p(0, 2.61, 1.43), mill.p(0, 2.61, 1.43 + 1.8 * s), 0.334, navy)
      rod(mill.p(1.37 * s, -1.3, 2.73), mill.p(0, 2.61, 2.73), 0.222, oak)
    }
    for (let u of [-6.95, -5.6, -4.11, 2.68])
      cluster('pink', ...mill.p(u, millY + 0.29, 0.36), 2.44, 2.15, millAngle, 0.23)
    mill.block(0xc3a176, 5.28, 6.87, 1.47, 6.86, 0.49, 1.26)
    for (let dx of [3.04, 6.77]) {
      for (let s of signs) {
        mill.block(oak, dx, 2.8, 1.47 + 0.51 * s, 0.198, 7.88, 0.2)
        for (let v of signs)
          rod(mill.p(dx, 5.48, 1.47 + 0.51 * s), mill.p(dx + 1.14 * v, 6.73, 1.47 + 0.51 * s), 0.087, oak)
      }
      for (let dz of [1.98, 0.96]) cluster('grove', ...mill.p(dx, 6.66, dz), 1.88, 1.52, millAngle, 0.11)
    }
    // A stone intake at the upstream end supports the wooden millrace.
    mill.block(0xc59e78, 8.52, 2.86, 1.47, 1.88, 8.34, 2.16)
    for (const h of [0.25, 3.82, 6.8]) mill.block(chalk, 8.52, h, 1.47, 2.07, 0.23, 2.34)
    mill.block(0x6cccc4, 8.52, 7.13, 1.47, 1.36, 0.12, 1.45)
    mill.block(0x6cccc4, 5.28, 7.148, 1.47, 6.86, 0.066, 0.99)
    for (let k of signs) mill.block(0x815535, 5.28, 7.21, 1.47 + 0.582 * k, 6.86, 0.54, 0.11)
    const [mx, my, mz] = mill.p(2.03, 0, 1.38)
    falls(mx, mz, millAngle - pi / 2, 2.37, 1.16, my + 4.84, my + 4.01, false)
    if (modelsOnly) streams.finish()
    return wheel
  }

  // Glazed wave border around the mosaic and along the waterfront.
  const waveTile = texture(512, (c) => {
    c.fillStyle = '#fcecc9'
    c.fillRect(0, 0, 512, 512)
    for (let y of [6, 35, 471, 496]) {
      c.fillStyle = '#195786'
      c.fillRect(0, y, 512, 12)
      c.fillStyle = '#ca8b43'
      c.fillRect(0, y - 6, 512, 5)
    }
    for (let k = -1; k <= 2; k++) {
      c.save()
      c.translate(256 * k, 232)
      c.scale(1, 1.72)
      c.fillStyle = k % 2 ? '#21768b' : '#1d5286'
      c.beginPath()
      c.moveTo(-128, 57)
      c.bezierCurveTo(-51, 41, -42, -109, 45, -77)
      c.bezierCurveTo(85, -66, 86, -28, 54, -21)
      c.bezierCurveTo(79, -69, -23, -46, 12, 19)
      c.bezierCurveTo(28, 56, 84, 72, 154, 40)
      c.bezierCurveTo(34, 119, -30, 45, -55, 33)
      c.closePath()
      c.fill()
      c.fillStyle = '#cc923e'
      c.beginPath()
      c.arc(42, -1, 10, 0, 2 * pi)
      c.fill()
      c.restore()
    }
    for (let i = 0; i < 512; i += 16) {
      c.fillStyle = '#351f181f'
      c.fillRect(i, 0, 1, 512)
      c.fillRect(0, i, 512, 1)
      c.fillStyle = '#fffffc6e'
      c.fillRect(i + 1, 0, 1, 512)
      c.fillRect(0, i + 1, 512, 1)
    }
  })
  waveTile.repeat.set(40, 1)
  const tileMat = new T.MeshLambertMaterial({ map: waveTile })
  const walk = new T.Mesh(new T.PlaneGeometry(66, 0.711), tileMat)
  walk.rotation.x = -pi / 2
  walk.position.set(-5, 0.024, 8.874)
  walk.receiveShadow = true
  scene.add(walk)
  const trimMap = waveTile.clone()
  trimMap.repeat.set(6, 1)
  for (let x of [cafeX(-15), marketX(17)]) {
    const mat = new T.MeshLambertMaterial({ map: trimMap })
    const o = new T.Mesh(new T.PlaneGeometry(13, 0.37), mat)
    o.rotation.x = -pi / 2
    o.position.set(x, 0.022, x < 0 ? -1.186 : 4.19)
    o.receiveShadow = true
    scene.add(o)
  }
  // Handrails, ceramic thresholds and tiled cornices at the cafe's return walls.
  for (let s of signs) {
    const a = (s * pi) / 2,
      x = cafeX(-15) + 6.52 * s
    const { p, block, panel } = frame(x, 0, -6.5, a)
    panel(0, 0xffecda, 0, 4.15, 0, 6.98, 3.39)
    for (let i = -1; i <= 1; i++) {
      const u = i * 2.09
      panel(5, chalk, u, 4.91, 0.037, 1.21, 1.84)
      for (let t of signs) panel(10, indigo, u + t * 0.787, 4.92, 0.054, 0.364, 1.78)
      block(chalk, u, 4.86, 0.081, 1.77, 0.149, 0.33)
      block(oak, u, 4.99, 0.244, 1.18, 0.229, 0.31)
      cluster(i === 1 ? 'lemon' : 'pink', ...p(u, 5.27, 0.32), 1.88, 1.06, a, 0.05)
    }
  }
  for (let u of [-19.11, -15, -10.9].map(cafeX)) {
    for (let j = 0; j < 8; j++) {
      const x = u + (j - 3.5) * 0.402
      box(0xb37847, x, 7.37, -2.53, 0.092, 0.144, 0.36)
      ball(honey, x, 7.364, -2.327, 0.046, 0.045, 0.044)
    }
    box(oak, u, 7.214, -2.51, 3.38, 0.112, 0.276)
  }
  // Fan lights in the market arcade and chimes beneath its iron canopy.
  for (let x of [marketX(9), marketX(25)])
    for (let s of signs) {
      const { p } = frame(x, 3.54, -3, pi / 2)
      const q = 0.13 * s
      for (let j = 0; j <= 16; j++) {
        const a = (j * pi) / 16
        const pt = (v, l) => p(l * cos(v), l * sin(v), q)
        if (j < 16) for (let l of [1.52, 3.832]) rod(pt(a, l), pt(a + pi / 16, l), 0.038, honey)
        if (j % 2 === 1) {
          rim(...pt(a, 4.133), 0.256, 0.025, honey, 0, pi / 2)
          ball(teal, ...pt(a, 4.133), 0.147, 0.147, 0.147)
        }
      }
    }
  for (let j = 0; j < 4; j++) {
    const x = marketX(11) + 4 * j
    for (let s of signs) {
      const dx = x + s * 1.24
      chime(dx, 2.49, 3.29, 0.56)
    }
    for (let s of signs)
      for (let k = 0; k < 4; k++) {
        const z = 2.04 + 0.322 * k
        rod(
          [x + s * 1.986, 3.54 - (z - 1.54) * 0.407, z],
          [x + s * 1.986, 3.54 - (z - 1.54) * 0.407 - 0.14, z + 0.322],
          0.027,
          chalk,
        )
      }
  }
  // Bench ends stay clear. The boxes occupy reserved gaps in the mooring ropes.
  flush()
  for (let x of quayBeds) {
    for (let sign of signs) {
      const dx = x + 0.78 * sign
      box(navy, dx, 0.29, 9.74, 0.083, 0.28, 0.27)
      box(navy, dx, 0.2, 9.74, 0.232, 0.071, 0.31)
    }
    box(0x1a4656, x, 0.57, 9.761, 2.17, 0.373, 0.47)
    for (let y of [0.43, 0.728]) {
      box(honey, x, y, 9.761, 2.23, 0.046, 0.498)
    }
    for (let k = 0; k < 7; k++) {
      const dx = x + 0.291 * (k - 3)
      box(oak, dx, 0.57, 9.752, 0.263, 0.23, 0.492)
      for (let s of signs) ball(honey, dx, 0.57, 9.756 + s * 0.25, 0.024, 0.024, 0.024)
      cluster(k % 3 ? 'pink' : 'grove', dx, 0.858, 9.701 + 0.12 * sin(2 * k), 1.064, 0.875, 2.371 * k, 0.081 * k)
      cluster('grove', dx, 0.71, 9.99, 0.85, 0.922, 0, k * 0.62)
      if (k % 2 === 1) cluster('pink', dx, 0.53, 10.11, 0.89, 0.72, 0.26, 0.39)
    }
  }
  // Two mooring dolphins with tied loops in the deeper water.
  for (let [x, z] of [
    [-10.44, 18.18],
    [10.21, 18.04],
  ]) {
    for (let k = 0; k < 3; k++) {
      const u = x + 0.139 * sin(k * 2.094),
        v = z + 0.139 * cos(k * 2.094)
      cyl(u, -0.89, v, 0.133, 2.94, oak)
      cyl(u, 0.539, v, 0.143, 0.172, teal)
      cyl(u, 0.65, v, 0.141, 0.088, chalk)
    }
    for (let k = 0; k < 5; k++) rim(x, 0.046 * k, z, 0.274, 0.031, rope, pi / 2)
  }
  flush()
  const beforeReef = seed
  for (let k = 0; k < 122; k++) {
    const a = (pi * k) / 61
    if (atEntrance(a)) continue
    const r = 11.7 + rand() * 1.58,
      scale = 0.28 + rand() ** 2 * 0.87
    const [x, y, z] = aroundTower(a, -1.12 + rand() * 0.52, r)
    rock(x, y, z, scale, 0.78 + rand() * 0.65, a)
    if (k % 4 === 1) cluster('grove', x, y + scale * 0.77, z, scale * 1.76, scale * 1.63, a, 0.4)
  }
  flush()
  seed = beforeReef
  streams.finish()

  const mistCloud = new T.InstancedMesh(new T.PlaneGeometry(1, 1), mist, spray.length)
  mistCloud.frustumCulled = false
  mistCloud.renderOrder = 4
  mistCloud.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mistCloud)
  const drop = new T.Object3D()
  // Builders shared with the outer districts; their random stream continues after the coast.
  animateCoast.paint = paint
  animateCoast.kit = {
    house, chimneys, jets: [], facades, belvedere, cypress, crown, frame, flush, solids, hills, plank, pile, crate, lobsterPot, lifeRing, waveTile,
    rock: (x, y, z, r, ratio, ang) => rock(x, y, z, r, ratio, ang, true),
    resume: value => { seed = value },
  }
  return animateCoast
  function animateCoast(t, cam) {
    foamClock.value = t
    waveFlag(t)
    for (const turn of hands) turn(t)
    if (animateCrossing) animateCrossing(t)
    wheel.rotation.z = -t * 0.31
    drop.quaternion.copy(cam.quaternion)
    for (let i = 0; i < spray.length; i++) {
      const { x, y, z, s, seed } = spray[i]
      const age = (seed + 0.39 * t) % 1
      drop.position.set(x + sin(seed + t) * 0.35, y + 0.15 + age * Math.min(s * 0.9, 2.6), z + 0.23 * sin(seed + 0.31 * t))
      drop.scale.setScalar(s * (0.6 + 0.75 * sin(age * pi)) * (1 - age))
      drop.updateMatrix()
      mistCloud.setMatrixAt(i, drop.matrix)
    }
    mistCloud.instanceMatrix.needsUpdate = true
  }
}
