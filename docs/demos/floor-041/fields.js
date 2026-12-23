import { drystone } from './assets/architecture/drystone.js'

// Old field walls divide the upland behind the town. They follow the ridge and
// run down between the plots, with an open gate every sixteen metres or so.
export function wallFields({kit, batch, obj, open, elevation, mask, size}) {
  const {floor, hypot, atan2, sin, cos, PI} = Math
  let seed = 5501, lengths = 0
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  function block(x, z, r) {
    for (let j = floor((z + 220 - r) * 4); j <= (z + 220 + r) * 4; j++)
      for (let i = floor((x + 240 - r) * 4); i <= (x + 240 + r) * 4; i++)
        if (hypot((i + .5) / 4 - 240 - x, (j + .5) / 4 - 220 - z) < r) mask[j * size + i] = 0
  }
  function build(run) {
    for (const [n, [x, z, u, v]] of run.entries()) {
      const a = elevation(x, z), b = elevation(u, v), along = hypot(u - x, v - z)
      const turn = atan2(-(v - z), u - x), roll = atan2(b - a, along), px = (x + u) / 2, pz = (z + v) / 2, y = (a + b) / 2
      drystone(obj, px, y + .06, pz, hypot(along, b - a) + .04, turn, roll, random())
      for (const [end, p, q, h] of [[n === 0, x, z, a], [n === run.length - 1, u, v, b]]) if (end) {
        const {block: bar} = kit.frame(p, h, q, turn)
        bar(0xb3a284, 0, .2, 0, .58, 1.5, .6)
        bar(0xd2c3a4, 0, 1., 0, .7, .14, .72)
      }
      // Fallen stones and ivy where nobody has mended the wall.
      if (random() < .2) batch.leaf(random() < .5 ? 0x5f7f43 : 0x72914a, px - .4 * sin(turn), y + .12, pz - .4 * cos(turn), .5, .36, .4, 0, turn)
      if (random() < .14) { const r = .16 + .16 * random(), p = px + .8 * sin(turn), q = pz + .8 * cos(turn); kit.rock(p, elevation(p, q) + .02, q, r, .8, random() * PI) }
      for (let t = 0; t <= 1; t += .2) block(x + t * (u - x), z + t * (v - z), .3)
      lengths++
    }
  }
  // Walk a line in two-metre lengths and build whatever part of it is open.
  function wall(points, gate, limit) {
    let run = [], since = 0
    const end = () => { if (run.length > 2) runs.push(run); run = [] }
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1], [u, v] = points[i]
      const clear = [0, .5, 1].every(t => open(x + t * (u - x), z + t * (v - z), limit))
      if (!clear || gate && ++since % 8 === 7) { end(); if (!clear) since = 0; continue }
      run.push([x, z, u, v])
    }
    end()
  }
  const runs = [], line = (from, to, at) => {
    const n = Math.round(Math.abs(to - from) / 1.95)
    return Array.from({length: n + 1}, (_, i) => at(from + (to - from) * i / n))
  }
  // The crest wall marks the end of the town's land.
  wall(line(-232, 232, x => [x, -213 + 1.2 * sin(x * .05)]), false, -216)
  for (const [z, wave] of [[-189, .031], [-168, .043]])
    wall(line(-228, 228, x => [x, z + 7 * sin(x * wave)]), true, -211)
  for (let c = -212; c < 226; c += 29)
    wall(line(-211, -140, z => [c + 6 * sin(z * .07 + c), z]), true, -210.6)
  runs.forEach(build)
  return lengths * 2
}
