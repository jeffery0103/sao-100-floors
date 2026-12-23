import { lampGlass } from './assets/materials/palette.js'
import { moonTower, boulders } from './assets/architecture/lantern.js'
import { guildPennant } from './pennant.js'

// rd-light on the plan. Sample once so that the embankment, arched stone
// spans and collision surface all turn and crest at exactly the same points.
const { sin, cos, abs, hypot, PI: pi } = Math
export const beacon = { x: 116, z: 218, angle: Math.atan2(39, -18) }
// The gap in the reef and planting where the bridge arrives, and a point on a ring.
export const atEntrance = a => abs(a - beacon.angle) < 0.35
export const aroundTower = (a, y, r) => [beacon.x + r * sin(a), y, beacon.z + r * cos(a)]
// Shell lamps beside the door, as [x, z]. Visitors walk around their plinths.
const lampPlinths = [-1, 1].map(side => {
  const a = 10.5 * pi / 16 + side * 0.66
  return [beacon.x + 6.02 * sin(a), beacon.z + 6.02 * cos(a)]
})
const approach = 8, spans = 5, divisions = 6
const run = hypot(39, 18) - 8.9
const path = []
for (let i = 0; i <= approach; i++) {
  const t = i / approach
  path.push([165 - 4 * t - 6 * t * t, 1.6 * t, 189 + 12 * t - t * t])
}
for (let i = 1; i <= spans * divisions; i++) {
  const t = i / (spans * divisions)
  path.push([155 - run * t * sin(beacon.angle), 1.6 + 0.54 * sin(pi * t) ** 2, 200 - run * t * cos(beacon.angle)])
}
const stretches = path.slice(1).map(([x, y, z], i) => {
  const [x0, y0, z0] = path[i]
  const dx = x - x0, dz = z - z0, dy = y - y0
  return { x0, y0, z0, dx, dy, dz, length2: dx * dx + dz * dz }
})

export function lighthouseGround(x, z) {
  if (x < 106 || x > 167 || z < 187 || z > 228) return null
  const r = hypot(x - beacon.x, z - beacon.z)
  if (r > 5.33 && r < 8.98) return lampPlinths.some(([u, v]) => hypot(x - u, z - v) < 0.9) ? null : 1.6
  let limit = 1.29 ** 2, y = null
  for (const seg of stretches) {
    const u = x - seg.x0, v = z - seg.z0
    const t = Math.max(0, Math.min(1, (u * seg.dx + v * seg.dz) / seg.length2))
    const dist2 = (u - t * seg.dx) ** 2 + (v - t * seg.dz) ** 2
    if (dist2 < limit) {
      limit = dist2
      y = seg.y0 + t * seg.dy
    }
  }
  return y
}

// Reuse the harbour's stonework, ceramic lamp caps and wave inlay. The old
// island has two exits and a low tide dial, leaving the view across the bay open.
export function keeperCrossing({
  part,
  T, scene, waves, twilight, face, flush, frame, stoneArch, enamel, tide,
  cyl, rod, obj, cone, ball, rim, leaf, cluster, chalk, honey, teal, navy,
}) {
  const lamp = ([x, y, z]) => {
    cyl(x, y + 0.46, z, 0.19, 0.92, chalk)
    cyl(x, y + 0.91, z, 0.24, 0.13, honey)
    cyl(x, y + 1.52, z, 0.072, 1.16, navy)
    cyl(x, y + 2.26, z, 0.185, 0.52, lampGlass(0xffde91))
    for (const h of [1.98, 2.54]) cyl(x, y + h, z, 0.239, 0.08, navy)
    obj(cone, teal, x, y + 2.72, z, 0.31, 0.31, 0.31)
    ball(honey, x, y + 2.93, z, 0.065, 0.105, 0.065)
  }
  let P, moon
  if (part !== 'beacon-bridge') {
    P = (a, y, r) => [64 + r * sin(a), y, 30 + r * cos(a)]
    cyl(64, 0, 30, 9.63, 3.12, 0xc9a98c)
    cyl(64, 1.49, 30, 9.85, 0.22, chalk)
    const inlay = new T.Mesh(new T.CircleGeometry(7.82, 64), new T.MeshLambertMaterial({ map: waves }))
    inlay.position.set(64, 1.608, 30)
    inlay.rotation.x = -pi / 2
    inlay.receiveShadow = true
    scene.add(inlay)
    rim(64, 1.611, 30, 7.83, 0.039, honey, pi / 2)
    for (let i = 0; i < 48; i++) {
      const a = i * pi / 24, b = a + pi / 24
      face(2, chalk, P(a, -1.6, 9.8), P(b, -1.6, 9.8), P(b, 1.39, 9.58), P(a, 1.39, 9.58), [0.5, 0.5, 1, 1])
      if ((i >= 9 && i <= 14) || (i >= 29 && i <= 33)) continue
      rod(P(a, 1.6, 9.32), P(a, 2.5, 9.32), 0.047, navy)
      for (const h of [1.8, 2.03, 2.5]) rod(P(a, h, 9.32), P(b, h, 9.32), 0.044, h > 2.4 ? honey : navy)
      if (i % 6 === 0) lamp(P(a, 1.6, 9.32))
      const u = (a + b) / 2
      leaf(i % 3 ? 0xa78472 : 0xd5bca2, ...P(u, -0.29, 10.01 + 0.57 * sin(i * 4)), 1.53, 1.35 + 0.61 * cos(i), 1.52, 0, u)
      leaf(0x608544, ...P(u, 1.29, 9.88), 1.09, 0.63, 0.71, 0, u)
      if (i % 2) cluster(i % 4 === 1 ? 'pink' : 'lemon', ...P(u, 1.84, 9.74), 2.63, 1.91, u)
    }
    for (const [y, r, h, tint] of [
      [1.72, 2.2, 0.24, chalk], [1.89, 1.93, 0.1, navy], [2.23, 1.75, 0.58, teal],
      [2.56, 1.86, 0.09, honey], [2.69, 1.92, 0.17, chalk], [2.81, 1.73, 0.07, navy],
    ]) cyl(64, y, 30, r, h, tint)
    for (const [a, label] of [[4.146, 'WEST QUAY'], [pi / 2, 'EAST CAPE']]) {
      enamel(...P(a, 2.24, 1.77), 1.59, 0.54, c=>tide(c,label), a)
    }
    // A brass armillary with a luminous sun, a circling moon and twelve hour studs.
    rim(64, 4.31, 30, 1.56, 0.075, honey, 0, 1.29)
    rim(64, 4.31, 30, 1.35, 0.045, teal, 0.95)
    rim(64, 4.31, 30, 1.61, 0.043, navy, pi / 2)
    rim(64, 4.31, 30, 1.74, 0.027, honey, pi / 2)
    for (let i = 0; i < 12; i++) {
      const a = i * pi / 6
      rod(P(a, 4.31, 1.6), P(a, 4.31, 1.74), 0.024, honey)
      ball(honey, ...P(a, 4.31, 1.74), 0.073, 0.073, 0.073)
    }
    cyl(64, 4.22, 30, 0.047, 3.6, navy)
    ball(lampGlass(0xffcd6b), 64, 4.31, 30, 0.49, 0.49, 0.49)
    ball(honey, 64, 6.05, 30, 0.093, 0.14, 0.093)
    moon = new T.Mesh(new T.SphereGeometry(0.17, 12, 8), new T.MeshBasicMaterial({ color: 0xd6ffff }))
    scene.add(moon)
    flush()
    moon.position.set(...P(0,4.31,1.68))
    if (part === 'lookout') return
  }

  // Rounded embankment leading onto five arches. Use a shared section at
  // each join to avoid cracks in the paving on the bend.
  const sections = path.map(([x, y, z], i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]
    return frame(x, y, z, Math.atan2(a[2] - b[2], b[0] - a[0])).p
  })
  for (let i = 0; i < sections.length; i++) {
    const p = sections[i], q = sections[i + 1]
    if (q) face(1, 0xfff0d5, p(0, 0, -1.85), p(0, 0, 1.85), q(0, 0, 1.85), q(0, 0, -1.85))
    for (const sign of [-1, 1]) {
      const w = 1.67 * sign, side = 1.85 * sign
      if (i === 2 || (i >= approach && (i - approach) % divisions === 0)) lamp(p(0, 0, w))
      else cyl(...p(0, 0.46, w), 0.046, 0.92, navy)
      if (!q) continue
      for (const h of [0.24, 0.57, 0.94]) rod(p(0, h, w), q(0, h, w), 0.044, h > 0.9 ? honey : navy)
      face(1, chalk, p(0, 0, side), q(0, 0, side), q(0, -0.3, side), p(0, -0.3, side))
      if (i < approach) face(2, 0xdab895,
        p(0, -0.3, w), q(0, -0.3, w), q(0, -3.6, w), p(0, -3.6, w))
      else if ((i - approach) % divisions === 2) {
        rod(p(0, 0.17, side), q(0, 0.17, side), 0.147, 0xb96643)
        cluster(sign > 0 ? 'pink' : 'lemon', ...p(0.54, 0.35, side), 1.71, 1.47, 1.5 * pi - beacon.angle)
      }
    }
  }
  const axis = frame(155, 0, 200, Math.atan2(-18, -39))
  const span = run / spans, half = (span - 0.86) / 2
  for (let i = 0; i <= spans; i++) {
    const h = path[approach + i * divisions][1]
    axis.block(chalk, i * span, h / 2 - 0.9, 0, 0.89, h + 1.56, 3.53)
    axis.block(0xc4a487, i * span, -0.56, 0, 1.28, 0.79, 4.16)
    axis.block(chalk, i * span, -0.1, 0, 1.37, 0.13, 4.21)
    if (i === spans) break
    const next = path[approach + (i + 1) * divisions][1]
    const rise = Math.min(h, next) + 0.22, center = (i + 0.5) * span
    for (const s of [1, -1]) {
      const edge = (j, top) => {
        const a = j * pi / 16, u = center - half * cos(a)
        const y = top ? 1.46 + 0.54 * sin(pi * u / run) ** 2 : -0.91 + rise * sin(a)
        return axis.p(u, y, s * 1.63)
      }
      for (let j = 0; j < 16; j++)
        face(14, 0xe6c79e, edge(j, false), edge(j + 1, false), edge(j + 1, true), edge(j, true), [0.68, 0.68, 1, 1])
      stoneArch(center, -0.91, half, rise, 0.28, s * 1.78, s * 1.79, axis.p)
    }
  }
  flush()

  if (part) return
  // The lens sweeps only the offshore sector marked on the chart at dusk.
  const g = new T.CylinderGeometry(1.05, 7, 63, 24, 12, true)
  g.translate(0, -31.5, 0)
  g.rotateX(-pi / 2)
  const colors = []
  for (let i = 0; i < g.attributes.position.count; i++) {
    const light = g.attributes.uv.getY(i) ** 2
    colors.push(light, 0.75 * light, 0.35 * light)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const beam = new T.Mesh(g, new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: T.AdditiveBlending,
    depthWrite: false, opacity: 0.21, fog: false,
  }))
  beam.position.set(beacon.x, 25.82, beacon.z)
  scene.add(beam)
  return t => {
    moon.position.set(...P(t * 0.17, 4.31, 1.68))
    beam.visible = twilight.value > 0
    beam.rotation.set(0.16, -1.19 + 0.39 * sin(t * 0.37), 0, 'YXZ')
  }
}

// The three-ring lighthouse: its reef, the keeper's gallery and the tower. Returns the pennant's motion.
export function keeperTower({
  T, scene, texture, twilight, cityLight, modelsOnly, waves, clock, rand, pick,
  face, flush, cyl, box, ball, rod, rim, leaf, cluster, chalk, honey, navy, teal,
}) {
  const signs = [-1, 1]
  const doorIndex = 10
  // Offline builds keep the plain massing that the bakes sample.
  const live = cityLight || modelsOnly
  const reef = live && boulders({T,scene,cityLight,twilight})
  function drum(y, h, r, R, id, tint, n = 48) {
    for (let k = 0; k < n; k++) {
      let a = (k * 2 * pi) / n,
        b = a + (2 * pi) / n
      face(id, tint, aroundTower(a, y, r), aroundTower(b, y, r), aroundTower(b, y + h, R), aroundTower(a, y + h, R), [0.83, 0.81, 1, 1])
    }
  }
  cyl(beacon.x, 0.12, beacon.z, 9.8, 2.92, 0xd3b899)
  cyl(beacon.x, 1.544, beacon.z, 9.53, 0.111, 0xf3dfc3)
  drum(-1.65, 3.14, 9.97, 9.79, 2, chalk, 32)
  // Carry the town square's mosaic around the keeper's gallery.
  const pavingRing = new T.Mesh(new T.RingGeometry(5.41, 8.58, 96), new T.MeshLambertMaterial({ map: waves }))
  pavingRing.rotation.x = -pi / 2
  pavingRing.position.set(beacon.x, 1.609, beacon.z)
  pavingRing.receiveShadow = true
  scene.add(pavingRing)
  if (!live) for (const r of [5.4, 8.59]) rim(beacon.x, 1.607, beacon.z, r, 0.049, honey, pi / 2)
  for (const side of signs) {
    const angle = (doorIndex + 0.5) * pi / 16 + side * 0.343
    rod(aroundTower(angle, 4.3, 4.58), aroundTower(angle, 4.3, 5.36), 0.056, navy)
    rod(aroundTower(angle, 4.03, 4.62), aroundTower(angle, 4.3, 5.16), 0.036, honey)
    cyl(...aroundTower(angle, 4.16, 5.31), 0.033, 0.3, navy)
    cyl(...aroundTower(angle, 3.8, 5.31), 0.15, 0.41, lampGlass(0xffde91))
    for (const h of [3.58, 4.02]) cyl(...aroundTower(angle, h, 5.31), 0.197, 0.065, navy)
  }
  for (let k = 0; k < 62; k++) {
    let a = (k * pi) / 31
    if (atEntrance(a)) continue
    const v = rand(),
      r = 9.87 + v
    let [u, , w] = aroundTower(a, 0, r)
    const shade = pick([0x95755c, 0xe1cdb2, 0xb6a39a, 0x9a8a82]), height = 1.26 + 2 * rand()
    if (live) reef.rock(shade, u, -0.8, w, 1.25 + v, height, 1.9, a, k)
    else leaf(shade, u, -0.8, w, 1.1 + v, height, 1.91, 0.1, a, v * 0.4)
    leaf(0x608544, ...aroundTower(a, 1.32, 9.47), 1.16, 0.72, 1.27, 0, a)
    cluster(k % 3 ? 'lemon' : 'pink', ...aroundTower(a, 1.98, 9.51), 3.17, 2.65, a, rand() - 0.5)
    if (k % 3 === 0) cluster('pink', ...aroundTower(a, 2.18, 9.51), 2.46, 2.43, a + 1.5, 0)
    if (k % 4 === 0) {
      if (live) reef.rock(0xc6aa8d, ...aroundTower(a, -1.08, r + 2), 1.72, 1, 1.45, a, k + 3)
      else leaf(0xc6aa8d, ...aroundTower(a, -1.08, r + 2), 1.72, 0.86, 1.45, 0, a)
    }
  }
  // Limewashed cylindrical tower. Windows follow the taper and the bronze bands.
  const stoneWhite = 0xfff4e2
  const towerRadius = (t) => 4.96 - (t - 1.58) * 0.106
  for (let j = 0; j < 3; j++) {
    const y = 1.57 + j * 7.24
    const r1 = towerRadius(y + 7.24)
    for (let k = 0; k < 32; k++) {
      let a = (k * pi) / 16,
        b = a + pi / 16
      const pc = (angle, h) => aroundTower(angle, y + h, towerRadius(y + h))
      const tint = pick([0xfff6e7, 0xfff4e4, 0xfff5e1])
      if (live) continue
      face(0, tint, pc(a, 0), pc(b, 0), pc(b, 7.24), pc(a, 7.24), [0.87, 0.87, 1, 1])
      if ((k - doorIndex) % 4 === 0) {
        let f = a + pi / 32
        const door = !j && k === doorIndex
        let h = door ? 0 : 1.64,
          H = door ? 4.04 : 3.61
        let left = f - (door ? 0.26 : 0.219),
          right = f + (door ? 0.26 : 0.219)
        function pane(u, v) {
          return aroundTower(u, y + v, towerRadius(y + v) + 0.18)
        }
        face(door ? 9 : 5, stoneWhite, pane(left, h), pane(right, h), pane(right, h + H), pane(left, h + H))
        for (let dy of [h, h + H])
          box(
            0xe4c69d,
            ...aroundTower(f, y + dy, towerRadius(y + dy) + 0.13),
            (door ? 0.58 : 0.49) * towerRadius(y),
            0.17,
            0.41,
            0,
            f,
          )
      }
    }
    if (live) continue
    const crown = y + 7.24
    const shelf = r1 + 0.94
    for (let [dy, rad, h, c] of [
      [-0.64, r1 + 0.22, 0.194, honey],
      [-0.33, r1 + 0.47, 0.28, navy],
      [-0.11, shelf, 0.29, 0xe5b26c],
      [0.05, shelf + 0.03, 0.12, navy],
    ]) {
      cyl(beacon.x, crown + dy, beacon.z, rad, h, c)
    }
    for (let k = 0; k < 40; k++) {
      const a = (k * pi) / 20
      cyl(...aroundTower(a, crown + 0.61, shelf - 0.082), 0.039, 1.06, navy)
      if (k % 2 === 0) rod(aroundTower(a, crown - 1.18, r1 + 0.04), aroundTower(a, crown - 0.19, shelf - 0.058), 0.087, navy)
      if (k % 5 === 0) ball(honey, ...aroundTower(a, crown + 1.26, shelf - 0.082), 0.101, 0.118, 0.101)
    }
    for (let dy of [0.34, 0.76, 1.14])
      rim(beacon.x, crown + dy, beacon.z, shelf - 0.082, 0.054, dy === 1.14 ? honey : navy, pi / 2)
  }
  // The lamp stays in the shared batch, which supplies its halo.
  cyl(beacon.x, 25.82, beacon.z, 1.86, 3.24, lampGlass(0xffcd6b))
  if (live) {
    reef.finish()
    moonTower({ T, scene, x: beacon.x, z: beacon.z, yaw: (doorIndex + 0.5) * pi / 16, cityLight, twilight, clock })
    flush()
    return guildPennant(T, scene, texture, beacon.x, beacon.z)
  }
  for (let i = 0; i < 3; i++) cyl(beacon.x, 1.73 + i * 0.25, beacon.z, 5.26 - i * 0.092, 0.249, i === 1 ? navy : 0xe8c391)
  cyl(beacon.x, 23.84, beacon.z, 2.39, 0.76, navy)
  for (let i = 0; i < 16; i++) {
    let a = (i * pi) / 8
    cyl(...aroundTower(a, 25.82, 2.14), 0.078, 3.29, navy)
    rod(aroundTower(a, 27.65, 2.86), aroundTower(a, 29.32, 0.49), 0.056, honey)
  }
  for (let y of [24.29, 25.41, 26.31, 27.39]) rim(beacon.x, y, beacon.z, 2.16, 0.079, navy, pi / 2)
  cyl(beacon.x, 27.48, beacon.z, 2.92, 0.31, navy)
  drum(27.66, 1.68, 2.82, 0.43, 14, teal, 32)
  cyl(beacon.x, 29.4, beacon.z, 0.48, 0.37, honey)
  cyl(beacon.x, 30.75, beacon.z, 0.068, 2.56, navy)
  ball(honey, beacon.x, 32.05, beacon.z, 0.117, 0.181, 0.117)
  const waveFlag = guildPennant(T, scene, texture, beacon.x, beacon.z)
  for (const y of [30, 31.87]) rim(beacon.x, y, beacon.z, 0.091, 0.026, honey, pi / 2)

  flush()
  return waveFlag
}
