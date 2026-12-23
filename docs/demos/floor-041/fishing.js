import { lampGlass } from './assets/materials/palette.js'

// Working shores of the southern islands and Whitecat Island. Every jetty
// starts on land and ends over open water: x, z, then the far end.
export const jetties = [
  [-30, 117.5, -30, 134], [40, 116.5, 40, 133], [-99.5, 189.5, -90.5, 203],
  [45.5, 190, 61, 192], [16, 209.5, 15, 226], [201, 183, 217, 185],
]
// Skiffs lie beside the outer half, bow to the jetty, with a line to its pile.
export const berths = jetties.flatMap(([x, z, u, v]) => {
  const length = Math.hypot(u - x, v - z), dx = (u - x) / length, dz = (v - z) / length
  return [[.62, 1], [.86, -1]].map(([t, side]) => {
    const along = length * t, off = side * 3.1
    return [x + dx * along - dz * off, z + dz * along + dx * off, Math.atan2(dx, dz) + (side > 0 ? 0 : Math.PI),
      [x + dx * along - dz * side * 1.4, .5, z + dz * along + dx * side * 1.4]]
  })
})

export function dressIslands({kit, batch, free, streetAt, reserved, elevation, nearHouse, mask, size, shade}) {
  const {cyl, rod, ball, leaf} = batch, {floor, hypot, sin, cos, atan2, PI} = Math
  const wood = 0x7a5138, rope = 0xd9c49a, tar = 0x3a3f42, stone = 0xcfc3ac
  let seed = 6151, racks = 0, lanterns = 0
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  function block(x, z, r) {
    const n = Math.ceil(r * 4), k = floor((z + 220) * 4) * size + floor((x + 240) * 4)
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= 16 * r * r) mask[k + i + j * size] = 0
  }
  // Every corner must stand on level, empty ground.
  function site(x, z, a, w, d) {
    const {p} = kit.frame(x, 0, z, a), heights = []
    for (const u of [-w, 0, w]) for (const v of [-d, 0, d]) {
      const [X, , Z] = p(u, 0, v)
      if (!free(X, Z) || streetAt(X, Z) || reserved(X, Z, .3) || nearHouse(X, Z, .7)) return null
      heights.push(elevation(X, Z))
    }
    const low = Math.min(...heights), high = Math.max(...heights)
    return high - low < .6 ? high : null
  }
  function netRack(x, y, z, a) {
    const {p, block: bar} = kit.frame(x, y, z, a)
    for (const u of [-1.7, 0, 1.7]) bar(wood, u, .95, 0, .11, 2.1, .11)
    for (const h of [1.05, 1.92]) rod(p(-1.85, h, 0), p(1.85, h, 0), .035, wood)
    // The net hangs in shallow scallops between the two rails.
    for (let i = -7; i <= 7; i++) {
      const u = i * .23, sag = .1 * cos(i * PI / 3.5)
      rod(p(u, 1.92, .03), p(u + .2, .5 + sag, .1), .011, rope)
      rod(p(u, 1.92, .03), p(u - .2, .5 + sag, .1), .011, rope)
    }
    for (let i = -3; i <= 3; i++) ball(i % 2 ? 0xd8643f : 0xf0c25c, ...p(i * .5, 1.94, .06), .075, .075, .075)
    for (let i = -8; i <= 8; i++) block(...[p(i * .22, 0, 0)].map(([X, , Z]) => [X, Z])[0], .25)
    shade(x, z, 3.5, .6, -a)
  }
  function gear(x, y, z, a) {
    kit.crate(x, y, z, a, random() < .6)
    if (random() < .7) kit.lobsterPot(x + 1.05 * cos(a), y, z - 1.05 * sin(a), a + .4)
    cyl(x - .95 * cos(a), y + .4, z + .95 * sin(a), .3, .8, 0x8a5a3c)
    cyl(x - .95 * cos(a), y + .62, z + .95 * sin(a), .315, .06, tar)
    block(x, z, 1.35)
  }
  // An old hull turned over on trestles, waiting for a coat of paint.
  function hull(x, y, z, a, colour) {
    const {p, block: bar} = kit.frame(x, y, z, a)
    for (const v of [-.9, .9]) bar(wood, 0, .22, v, 1.5, .45, .14)
    for (let i = -6; i < 6; i++) {
      const w = t => .72 * Math.sqrt(Math.max(.02, 1 - (t / 6.4) ** 2)), v = (i + .5) * .31, r = w(i + .5)
      for (const s of [-1, 1]) {
        bar(colour, s * r * .74, .66, v, .1, .42, .33, s * .5)
        bar(i % 2 ? 0xf1e4c8 : 0xe6d6b6, s * r * .33, .9, v, r * .72, .09, .33, -s * .34)
      }
    }
    bar(tar, 0, 1.03, 0, .09, .12, 3.9)
    for (let i = -2; i <= 2; i++) { const [X, , Z] = p(0, 0, i * .75); block(X, Z, .85) }
    shade(x, z, 1.7, 3.8, -a)
  }
  for (const [index, [x, z, u, v]] of jetties.entries()) {
    const a = atan2(u - x, v - z), used = []
    const place = (w, d, build) => {
      for (let n = 0; n < 160; n++) {
        const r = 3 + random() * 13, t = random() * PI * 2, X = x + r * sin(t), Z = z + r * cos(t)
        const b = a + PI / 2 * floor(random() * 2) + (random() - .5) * .5
        if (used.some(([p, q]) => hypot(p - X, q - Z) < 3.6)) continue
        const y = site(X, Z, b, w, d)
        if (y === null) continue
        build(X, y, Z, b)
        used.push([X, Z])
        return true
      }
      return false
    }
    for (let i = 0; i < 2; i++) if (place(1.9, .5, netRack)) racks++
    place(1.3, .5, gear)
    place(1.3, .5, gear)
    place(.8, 2, (X, y, Z, b) => hull(X, y, Z, b, [0x2f7f86, 0xc65a3b, 0x355f8c][index % 3]))
    // Gear left ready at the end of the jetty.
    kit.lobsterPot(u - (u - x) * .06 + .7 * cos(a), .3, v - (v - z) * .06 - .7 * sin(a), a)
  }
  // Stone lanterns lead through the wood to the shrine on Whitecat Island.
  for (const [x, z] of [[151.5, 131.4], [154.6, 125.4], [159.6, 128.6], [178.2, 120.4], [181.6, 113.8], [157.5, 143.4], [165.6, 144], [171.4, 155.2]]) {
    let spot
    for (let r = 0; r < 4 && !spot; r += .5) for (let k = 0; k < 12 && !spot; k++) {
      const X = x + r * sin(k * PI / 6), Z = z + r * cos(k * PI / 6)
      if (free(X, Z) && !streetAt(X, Z) && !reserved(X, Z, .4) && !nearHouse(X, Z, .8)) spot = [X, Z]
    }
    if (!spot) continue
    const [X, Z] = spot, y = elevation(X, Z), {block: bar} = kit.frame(X, y, Z, .3)
    bar(stone, 0, .08, 0, .72, .3, .72)
    cyl(X, y + .62, Z, .16, .9, stone)
    bar(stone, 0, 1.12, 0, .62, .13, .62)
    bar(lampGlass(0xffde91), 0, 1.36, 0, .36, .36, .36)
    for (const s of [-1, 1]) for (const t of [-1, 1]) bar(stone, s * .2, 1.36, t * .2, .09, .38, .09)
    bar(stone, 0, 1.62, 0, .86, .13, .86)
    bar(stone, 0, 1.74, 0, .54, .13, .54)
    ball(stone, X, y + 1.9, Z, .11, .14, .11)
    leaf(0x56803d, X + .5, y + .1, Z + .3, .4, .24, .35)
    block(X, Z, .45)
    lanterns++
  }
  kit.flush()
  return {netRacks: racks, stoneLanterns: lanterns}
}
