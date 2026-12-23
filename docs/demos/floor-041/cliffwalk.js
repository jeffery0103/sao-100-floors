// A footpath of flat stones along the western cliff, with a rope on the sea side.
const {hypot, sin, cos, atan2, floor, PI} = Math
const dark = 0x3d4a4f, wood = 0x8a5f3c, pale = 0xb98a5c, stones = [0xc9b89a, 0xb7a68a, 0xd6c8ab, 0xa99a82]

export function cliffWalk({batch, kit, plant, elevation, water, free, streetAt, mask, size}) {
  let state = 5077
  const random = () => (state = state * 16807 % 2147483647) / 2147483647
  const {box, rod, cyl, ball, cluster} = batch
  const block = (x, z, r) => {
    for (let j = floor((z - r + 220) * 4); j <= (z + r + 220) * 4; j++) for (let i = floor((x - r + 240) * 4); i <= (x + r + 240) * 4; i++)
      if (hypot((i + .5) / 4 - 240 - x, (j + .5) / 4 - 220 - z) < r) mask[j * size + i] = 0
  }
  // The path winds. The rope keeps to the edge of the walkable ground.
  const bend = z => { const t = Math.min(1, Math.max(0, (z - 96) / 11)); return 1.8 * t * t * (3 - 2 * t) }
  const at = z => -234.6 + 1.9 * sin(z * .105) + .8 * sin(z * .24 + 1) - bend(z), rope = z => -239.1 + .35 * sin(z * .16)
  const heading = z => atan2(at(z + .5) - at(z - .5), 1)
  const open = (x, z) => water(x, z) > 1.2 && free(x, z) && !streetAt(x, z)
  let count = 0, last = null
  for (let z = 45; z < 121; z += .86 + random() * .16) {
    const side = (random() - .5) * .34, x = at(z) + side
    if (!open(x, z)) continue
    const turn = heading(z) + (random() - .5) * .5, w = .82 + random() * .4
    const grade = elevation(x + .4, z) - elevation(x - .4, z), fall = elevation(x, z + .4) - elevation(x, z - .4)
    box(stones[floor(random() * 4)], x, elevation(x, z) + .015, z, w, .12, .62 + random() * .16, -fall / .8, turn, grade / .8)
    count++
  }
  for (let z = 46; z < 120; z += 2.9) {
    const x = rope(z), u = z
    if (!open(x, u)) { last = null; continue }
    const y = elevation(x, u)
    cyl(x, y + .38, u, .075, 1.1, wood)
    cyl(x, y + .95, u, .1, .07, pale)
    if (last) {
      let [p, q, r] = last
      for (let k = 1; k <= 4; k++) {
        const t = k / 4, end = [last[0] + (x - last[0]) * t, last[1] + (y + .82 - last[1]) * t - .5 * t * (1 - t), last[2] + (u - last[2]) * t]
        rod([p, q, r], end, .024, 0xd9c08c)
        ;[p, q, r] = end
      }
    }
    last = [x, y + .82, u]
    block(x, u, .3)
  }
  // Benches look out over the rope. A cairn marks each end and the highest point.
  for (const z of [56, 74, 93, 110]) {
    const a = heading(z), x = at(z) + 1.75 * cos(a), u = z - 1.75 * sin(a)
    if (!open(x, u) || !open(x + .5, u + .8) || !open(x + .5, u - .8)) continue
    const {block: bar} = kit.frame(x, elevation(x, u), u, a - PI / 2)
    for (const s of [-.75, .75]) { bar(dark, s, .1, 0, .09, .7, .42); bar(dark, s, .68, -.2, .08, .6, .07) }
    for (const v of [-.13, .03, .19]) bar(pale, 0, .47, v, 1.8, .05, .13)
    for (const h of [.68, .86]) bar(pale, 0, h, -.23, 1.8, .13, .045)
    block(x, u, .8)
    for (const s of [-1.7, 1.7]) {
      const p = x + s * sin(a) + .3, q = u + s * cos(a)
      if (open(p, q)) { plant(s > 0 ? 'hydrangea' : 'broom', p, elevation(p, q) - .08, q, .4); block(p, q, .45) }
    }
  }
  for (const z of [47, 83, 118]) {
    const x = at(z) + 1.5
    if (!open(x, z)) continue
    let y = elevation(x, z)
    for (const [i, r] of [.52, .43, .35, .26, .17].entries()) { ball(stones[(i + floor(z)) % 4], x + .05 * sin(i * 2), y + r * .42, z + .05 * cos(i * 3), r, r * .5, r * .92, 0, i); y += r * .78 }
    block(x, z, .6)
  }
  // Sea thrift grows in low cushions on the thin soil by the edge.
  for (let i = 0; i < 90; i++) {
    const z = 45 + random() * 75, x = rope(z) + .3 + random() * 1.4
    if (at(z) - x < 1 || water(x, z) < .7 || !free(x, z)) continue
    const y = elevation(x, z), s = .5 + random() * .5
    cluster(random() < .75 ? 'pink' : 'rose', x, y + .1, z, s, s, 0, random() * PI, -1.4)
  }
  return count
}
