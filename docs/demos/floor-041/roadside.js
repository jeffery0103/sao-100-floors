import { drystone } from './assets/architecture/drystone.js'

// Lamps, field boundaries and finger posts beside the planned roads. Everything
// stands on the verge, clear of doors, crossings and the walking raster.
export function dressRoads({kit, batch, plant, ground, streetStart, free, streetAt, reserved, elevation, nearHouse, lines, mask, size, stops, crops, tracks}) {
  const {obj, cyl, rod} = batch, {floor, hypot, atan2, sin, cos, PI} = Math
  let seed = 3301, lamps = 0, walls = 0, signs = 0
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const placed = []
  function block(x, z, r) {
    const n = Math.ceil(r * 4), k = floor((z + 220) * 4) * size + floor((x + 240) * 4)
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= 16 * r * r) mask[k + i + j * size] = 0
  }
  const open = (x, z, r) => free(x, z) && !streetAt(x, z) && !reserved(x, z, r) && lines.road(x, z) > .2 && lines.water(x, z) > 2 &&
    !stops.some(([, u, v]) => hypot(u - x, v - z) < 2.4)
  // The old town, the lookout and the orchard landing keep their own furniture.
  const harbour = (x, z) => x > -90 && x < -60 && z > -18 && z < -11 || x > -67 && x < 77 && z > -54 && z < 56 || x > -40 && x < 59 && z > 60 && z < 102
  const land = (x, z) => z > 75 ? 'shore' : x < -95 && z < -35 ? 'farm' : x > 76 && z < -48 ? 'valley' : 'town'
  const styles = {farm: ['rail', 'rail', 'hedge', 'wall'], valley: ['wall', 'wall', 'hedge'], town: ['wall', 'hedge', 'bloom'], shore: ['bloom', 'hedge', 'rope']}
  function boundary(run, side) {
    const [mx, mz] = run[run.length >> 1], kinds = styles[land(mx, mz)], kind = kinds[floor(random() * kinds.length)]
    const timber = 0x8a6a4a, footings = []
    const flower = mx < -95 ? 'broom' : mz > 75 ? 'oleander' : 'hydrangea'
    for (const [n, [x, z, u, v]] of run.entries()) {
      const a = elevation(x, z), b = elevation(u, v), along = hypot(u - x, v - z), long = hypot(along, b - a)
      const turn = atan2(-(v - z), u - x), roll = atan2(b - a, along), px = (x + u) / 2, pz = (z + v) / 2, y = (a + b) / 2
      if (kind === 'wall') {
        drystone(obj, px, y + .12, pz, long + .04, turn, roll, random())
        // A squared pier closes each end.
        for (const [end, p, q, h] of [[n === 0, x, z, a], [n === run.length - 1, u, v, b]]) if (end) {
          const {block: bar} = kit.frame(p, h, q, turn)
          bar(0xb3a284, 0, .22, 0, .58, 1.5, .6)
          bar(0xd2c3a4, 0, 1.02, 0, .7, .14, .72)
        }
        if (random() < .16) batch.leaf(random() < .5 ? 0x5f7f43 : 0x72914a, px + .5 * side * (v - z) / along, y + .12, pz - .5 * side * (u - x) / along, .42, .34, .36, 0, turn)
      } else if (kind === 'rail') {
        const {block: bar} = kit.frame(px, y, pz, turn)
        for (const h of [.42, .82]) bar(timber, 0, h, .05, long + .06, .1, .055, roll)
        const post = kit.frame(x, a, z, turn).block
        post(0x755638, 0, .42, 0, .13, 1.25, .13)
        if (n === run.length - 1) kit.frame(u, b, v, turn).block(0x755638, 0, .42, 0, .13, 1.25, .13)
      } else if (kind === 'rope') {
        cyl(x, a + .4, z, .07, 1.1, 0x9b7a55)
        const sag = [px, y + .52, pz]
        rod([x, a + .82, z], sag, .022, 0xd9c49a)
        rod(sag, [u, b + .82, v], .022, 0xd9c49a)
        if (n === run.length - 1) cyl(u, b + .4, v, .07, 1.1, 0x9b7a55)
      } else for (const t of [.25, .75]) {
        const w = random()
        plant(kind === 'bloom' && w < .72 ? flower : 'shrub', x + (u - x) * t, a + (b - a) * t - .05, z + (v - z) * t, .4 + .09 * w)
      }
      for (let k = 0; k <= 5; k++) footings.push([x + (u - x) * k / 5, z + (v - z) * k / 5])
      walls++
    }
    // Block the ground afterwards, or each piece would refuse the next one.
    for (const [x, z] of footings) block(x, z, .3)
  }
  // One point every 1.9 m. The browser measures curves slowly, so the offline
  // build stores these.
  const measure = d => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    return Array.from({length: floor(path.getTotalLength() / 1.9) + 1}, (_, i) => {
      const {x, y} = path.getPointAtLength(i * 1.9)
      return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]
    })
  }
  const roads = ground.slice(streetStart).filter(([d, , stroke, width]) => typeof d === 'string' && ['#b3b7a5', '#cea663'].includes(stroke) && width > 3)
  for (const [index, [d, , , width]] of roads.entries()) {
    const points = tracks[index] ??= measure(d), count = points.length - 1
    const verge = (i, side, off) => {
      const [x, y] = points[i], [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(count, i + 1)], l = hypot(bx - ax, by - ay) || 1
      return [x - side * (by - ay) / l * off, y + side * (bx - ax) / l * off, atan2(-(by - ay), bx - ax)]
    }
    // One lamp every thirteen metres, on alternate sides.
    for (let i = 3 + index % 3, side = index % 2 ? 1 : -1; i < count; i++) {
      let done = false
      for (const s of [side, -side]) {
        const [x, z] = verge(i, s, width / 2 + .32)
        if (harbour(x, z) || !open(x, z, .5) || nearHouse(x, z, .35) || placed.some(([u, v]) => hypot(u - x, v - z) < 10.5)) continue
        const y = elevation(x, z)
        if (obj.detail) obj.detail.post(x, y - .05, z, 3.7)
        block(x, z, .3)
        placed.push([x, z])
        side = -s
        done = true
        lamps++
        break
      }
      if (done) i += 5
    }
    // Each open side of a road gets one kind of edge, in runs long enough to read
    // as a field boundary. Farms use rails and hedges, the valley dry stone.
    for (const side of [-1, 1]) {
      let run = [], limit = 9 + floor(random() * 14), rest = floor(random() * 4)
      const finish = () => {
        if (run.length > 3) boundary(run, side)
        run = []
        limit = 9 + floor(random() * 14)
        rest = 2 + floor(random() * 4)
      }
      for (let i = 1; i < count; i++) {
        if (rest > 0) { rest--; continue }
        const [x, z] = verge(i, side, width / 2 + .95), [u, v] = verge(i + 1, side, width / 2 + .95)
        const mx = (x + u) / 2, mz = (z + v) / 2, long = hypot(u - x, v - z)
        const fits = long > .6 && long < 2.7 && !harbour(mx, mz) && [[x, z], [mx, mz], [u, v]].every(([p, q]) => open(p, q, .8) &&
          !nearHouse(p, q, 2.6) && !crops[floor((q + 220) * 4) * size + floor((p + 240) * 4)] && lines.court(p, q) > .8) &&
          !placed.some(([p, q]) => hypot(p - mx, q - mz) < 1.3) && Math.abs(elevation(x, z) - elevation(u, v)) < 1.3
        if (fits) run.push([x, z, u, v])
        if (!fits || run.length >= limit) finish()
      }
      finish()
    }
    // A finger post where the road begins, turned along it.
    const [x, z, a] = verge(1, 1, width / 2 + .7)
    if (index % 3 === 0 && !harbour(x, z) && open(x, z, .6) && !nearHouse(x, z, .6) && !placed.some(([u, v]) => hypot(u - x, v - z) < 1.5)) {
      const y = elevation(x, z), {block: bar} = kit.frame(x, y, z, a)
      bar(0x6a4632, 0, 1.2, 0, .13, 2.5, .13)
      bar(0xe2a448, 0, 2.5, 0, .2, .1, .2)
      bar(0x1b6470, .48, 2.14, 0, 1, .27, .07)
      bar(0xffefd1, -.42, 1.8, 0, .86, .25, .07)
      block(x, z, .3)
      placed.push([x, z])
      signs++
    }
  }
  kit.flush()
  return {roadLamps: lamps, fieldWalls: walls, fingerPosts: signs}
}
