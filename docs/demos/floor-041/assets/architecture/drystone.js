import {BoxGeometry, BufferGeometry, Float32BufferAttribute} from '../../three.module.min.js'

// One length of dry stone wall, two metres long and split by stone shade. The
// courses run past both ends, so neighbouring lengths knit together.
const {sin, cos, floor} = Math
const box = new BoxGeometry().toNonIndexed()

function length(seed, shade) {
  const position = [], normal = [], uv = []
  let state = seed * 7919 + 13, piece = 0
  const random = () => (state = state * 16807 % 2147483647) / 2147483647
  function stone(x, y, z, w, h, d, tilt, turn) {
    const mine = piece++ % 5 < 3 ? 0 : 1, jitter = Array.from({length: 8}, () => .7 + .36 * random())
    if (mine !== shade) return
    const p = box.attributes.position, n = box.attributes.normal, t = box.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const corner = (p.getX(i) > 0 ? 1 : 0) + (p.getY(i) > 0 ? 2 : 0) + (p.getZ(i) > 0 ? 4 : 0), k = jitter[corner]
      const u = p.getX(i) * w * (.5 + .5 * k), v = p.getY(i) * h * (.45 + .55 * k), q = p.getZ(i) * d * k
      const a = u * cos(tilt) - v * sin(tilt), b = u * sin(tilt) + v * cos(tilt)
      position.push(x + a * cos(turn) + q * sin(turn), y + b, z - a * sin(turn) + q * cos(turn))
      const m = n.getX(i) * cos(tilt) - n.getY(i) * sin(tilt), o = n.getX(i) * sin(tilt) + n.getY(i) * cos(tilt)
      normal.push(m * cos(turn) + n.getZ(i) * sin(turn), o, -m * sin(turn) + n.getZ(i) * cos(turn))
      uv.push(t.getX(i), t.getY(i))
    }
  }
  let y = -.42
  for (const [course, h] of [.36, .24, .22, .19].entries()) {
    const cuts = Array.from({length: course ? 5 : 4}, () => .55 + random()), total = cuts.reduce((p, q) => p + q)
    let from = -1.04 + (course % 2 ? .1 : -.06)
    for (const cut of cuts) {
      const w = 2.08 * cut / total, x = from + w / 2
      from += w
      stone(x, y + h / 2, (random() - .5) * .05, w * 1.04, h * (1.06 + .12 * random()), .5 - course * .025 + random() * .1, (random() - .5) * .09, (random() - .5) * .12)
    }
    y += h * .97
  }
  // Rough coping stones of mixed length along the top.
  for (let i = 0; i < 7; i++)
    stone(-1 + (i + .5) * 2 / 7, y + .07 + .02 * random(), 0, .27 + .07 * random(), .2 + .1 * random(), .46 + .1 * random(), (random() - .5) * .16, (random() - .5) * .16)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return g
}
const variants = [1, 2, 3].map(seed => [0, 1].map(shade => length(seed, shade)))

export function drystone(obj, x, y, z, long, turn, roll, pick, tones = [0xdcc8a6, 0xc4b08e]) {
  const pair = variants[floor(pick * 3) % 3], flip = pick * 7 % 1 < .5 ? 0 : Math.PI
  pair.forEach((g, shade) => obj(g, tones[shade], x, y, z, long / 2, 1, 1, 0, turn + flip, flip ? -roll : roll))
}
