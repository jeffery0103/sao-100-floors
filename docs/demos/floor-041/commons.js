import { bushes } from './assets/vegetation/bushes.js'
import { fleece, grazing, standing } from './assets/vegetation/flock.js'

// Give the open ground a use. The widest lawns that remain between roads and
// houses become orchards, pastures, kitchen gardens and places to rest.
const {floor, sin, cos, hypot, atan2, min, max, PI} = Math
const wood = 0x7a5336, pale = 0xa9815a, dark = 0x54382a, chalk = 0xefe2c8, stone = 0xcdb996, straw = 0xd9b45f, soil = 0x5b4431

// Metres of clear lawn around every cell of a one-metre grid.
function clearance(open) {
  const n = 480, d = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = i && j && i < n - 1 && j < n - 1 && open(i - 239.5, j - 219.5) ? 99 : 0
  for (let j = 1; j < n; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i
    d[k] = min(d[k], d[k - 1] + 1, d[k - n] + 1, d[k - n - 1] + 1.414, d[k - n + 1] + 1.414)
  }
  for (let j = n - 2; j >= 0; j--) for (let i = n - 2; i > 0; i--) {
    const k = j * n + i
    d[k] = min(d[k], d[k + 1] + 1, d[k + n] + 1, d[k + n + 1] + 1.414, d[k + n - 1] + 1.414)
  }
  return d
}

export function dressCommons({kit, batch, plant, lawn, free, streetAt, elevation, mask, size, stops, shade}) {
  const {box, cyl, rod, ball, cone, obj, cluster, leaf} = batch
  let seed = 6143
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const pick = list => list[floor(random() * list.length)], stats = {}
  // Close the ground only when a site is finished, or its parts would refuse
  // each other.
  const closed = []
  const block = (...spot) => closed.push(spot)
  function close([x, z, r]) {
    const n = Math.ceil(r * 4), k = floor((z + 220) * 4) * size + floor((x + 240) * 4)
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= 16 * r * r) mask[k + i + j * size] = 0
  }
  // Every build works in a local frame whose +Z faces the nearest road.
  function site(x, z, a, r) {
    const c = cos(a), s = sin(a)
    const at = (u, w) => [x + c * u + s * w, z - s * u + c * w]
    const spot = (u, w) => { const [X, Z] = at(u, w); return {X, Z, y: elevation(X, Z)} }
    const clear = (u, w, q = .4) => { const [X, Z] = at(u, w); return lawn(X, Z) && lawn(X + q, Z) && lawn(X - q, Z) && lawn(X, Z + q) && lawn(X, Z - q) }
    // A level slab follows the lower ground with a footing.
    const place = (u, w, turn = 0) => {
      const {X, Z, y} = spot(u, w), f = kit.frame(X, y, Z, a + turn)
      return {X, Z, y, bar: f.block, p: f.p, turn: a + turn}
    }
    return {x, z, a, r, at, spot, clear, place}
  }
  function fence({spot, clear}, points, gate) {
    for (const [i, [u, w]] of points.entries()) {
      const [m, n] = points[(i + 1) % points.length]
      if (!clear(u, w, .2)) continue
      const p = spot(u, w), q = spot(m, n)
      cyl(p.X, p.y + .4, p.Z, .065, 1.2, wood)
      block(p.X, p.Z, .3)
      if (gate(i) || !clear(m, n, .2)) continue
      for (const h of [.38, .78]) rod([p.X, p.y + h, p.Z], [q.X, q.y + h, q.Z], .042, pale)
      for (let k = 1; k < 6; k++) block(p.X + (q.X - p.X) * k / 6, p.Z + (q.Z - p.Z) * k / 6, .25)
    }
  }
  function sheep({spot, clear}, u, w) {
    if (!clear(u, w, .5)) return
    const {X, Z, y} = spot(u, w), a = random() * 6.28, s = .92 + random() * .25, black = random() < .14
    obj(fleece, black ? 0x4a3f3c : pick([0xf3ecdd, 0xe9dfcb, 0xf7f1e6]), X, y, Z, s, s, s, 0, a)
    obj(random() < .65 ? grazing : standing, black ? 0x2f2826 : pick([0x3f342f, 0xd9c5a8]), X, y, Z, s, s, s, 0, a)
    block(X, Z, .45)
  }
  function hay({place, clear}, u, w) {
    if (!clear(u, w, .8)) return
    const {X, Z, y} = place(u, w)
    cyl(X, y + .55, Z, 1.05, 1.3, straw)
    cone && obj(cone, 0xc79b4b, X, y + 1.85, Z, 1.24, 1.5, 1.24)
    cyl(X, y + 1.24, Z, 1.12, .12, 0xb98a3e)
    cyl(X, y + 2.55, Z, .04, .7, dark)
    block(X, Z, 1.15)
    shade(X, Z, 2, 2, 0)
  }
  function crates({place, clear}, u, w, tint) {
    if (!clear(u, w, .5)) return
    for (const [i, [du, dv]] of [[0, 0], [.72, .1], [.3, -.62]].entries()) {
      const {X, Z, y, bar} = place(u + du, w + dv, i * .4)
      bar(pale, 0, .16, 0, .6, .36, .42)
      bar(wood, 0, .35, 0, .64, .05, .46)
      for (let k = 0; k < 7; k++) ball(tint, X + (k % 3 - 1) * .16, y + .4, Z + (floor(k / 3) - 1) * .12, .085, .085, .085)
      block(X, Z, .35)
    }
  }
  function bench({place, clear}, u, w, turn = 0) {
    if (!clear(u, w, .5)) return
    const {X, Z, bar} = place(u, w, turn)
    for (const s of [-.75, .75]) { bar(dark, s, .2, 0, .09, .5, .42); bar(dark, s, .68, -.2, .08, .6, .07) }
    for (const v of [-.13, .03, .19]) bar(pale, 0, .47, v, 1.8, .05, .13)
    for (const h of [.68, .86]) bar(pale, 0, h, -.23, 1.8, .13, .045)
    block(X, Z, .7)
    shade(X, Z, 1.7, .5, 0)
  }

  const builds = {
    orchard(s) {
      const kind = pick(['lemon', 'lemon', 'cherry', 'oak']), gap = 4.3, n = floor((s.r - .8) / gap)
      let trees = 0
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
        const u = i * gap + (j % 2) * .5, w = j * gap
        if (hypot(u, w) > s.r - 1 || !s.clear(u, w, 1.1)) continue
        const {X, Z, y} = s.spot(u, w)
        plant(kind, X, y - .1, Z, kind === 'lemon' ? .82 + random() * .15 : .6 + random() * .14)
        block(X, Z, .35)
        shade(X, Z, .8, .8, 0)
        trees++
      }
      crates(s, gap * .5, s.r - 2.2, kind === 'lemon' ? 0xffc312 : 0xb8392d)
      // A picking ladder against the middle tree.
      const {X, Z, y, p} = s.place(.9, .3)
      for (const v of [-.2, .2]) rod(p(.35, 0, v), p(-.5, 2.3, v * .7), .03, pale)
      for (let k = 1; k < 7; k++) rod(p(.35 - k * .12, k * .32, -.2 + k * .008), p(.35 - k * .12, k * .32, .2 - k * .008), .02, pale)
      block(X, Z, .4)
      return trees > 2
    },
    pasture(s) {
      const r = s.r - .9, n = max(9, floor(2 * PI * r / 2.3))
      fence(s, Array.from({length: n}, (_, i) => [r * sin(i * 2 * PI / n + PI / n), r * cos(i * 2 * PI / n + PI / n)]), i => i === n - 1)
      for (let i = 0; i < 4 + r * .7; i++) {
        const a = random() * 6.28, q = sqrtish(random()) * (r - 1.4)
        sheep(s, q * sin(a), q * cos(a))
      }
      hay(s, -r * .52, -r * .5)
      const {X, Z, bar} = s.place(r * .45, -r * .55, .4)
      bar(stone, 0, .22, 0, 1.9, .6, .72)
      bar(0x3f8f9b, 0, .5, 0, 1.62, .06, .46)
      block(X, Z, .8)
      return true
    },
    kitchen(s) {
      const w = min(3.4, s.r * .62), rows = floor((s.r * 1.3) / 1.75)
      for (let i = 0; i < rows; i++) {
        const v = (i - (rows - 1) / 2) * 1.75
        if (!s.clear(-w / 2, v, .4) || !s.clear(w / 2, v, .4)) continue
        const {X, Z, y, bar, p} = s.place(0, v)
        const low = min(s.spot(-w / 2, v).y, s.spot(w / 2, v).y, s.spot(0, v - .5).y), drop = y - low
        bar(wood, 0, .12 - drop / 2, 0, w, .34 + drop, 1.05)
        bar(soil, 0, .28, 0, w - .16, .05, .89)
        const kind = i % 4
        for (let k = 0; k < w / .34; k++) for (const q of [-.24, .24]) {
          const [lx, , lz] = p(-w / 2 + .24 + k * .34, 0, q)
          if (kind === 0) obj(bushes[k % 3], 0x86a845, lx, y + .37, lz, .16, .13, .16, 0, k)
          else if (kind === 1) { obj(bushes[k % 3], 0x4f7f3b, lx, y + .42, lz, .15, .2, .15, 0, k); if (k % 2) ball(0xd2402b, lx + .08, y + .44, lz + .06, .05, .05, .05) }
          else if (kind === 2 && k % 2 === 0) obj(bushes[k % 3], 0x5d8a63, lx, y + .4, lz, .22, .17, .22, 0, k)
          else if (kind === 3) { rod([lx, y + .25, lz], [lx, y + 1.35, lz], .014, pale); obj(bushes[k % 3], 0x5f9040, lx, y + .85, lz, .13, .5, .13, 0, k) }
        }
        for (const t of [-1, -.5, 0, .5, 1]) { const [bx, bz] = s.at(t * w / 2, v); block(bx, bz, .5) }
      }
      // Scarecrow, water butt and a small tool shed at the back.
      if (s.clear(w * .75, 0, .4)) {
        const {X, Z, bar, y} = s.place(w * .75, 0)
        bar(wood, 0, .8, 0, .08, 1.7, .08)
        bar(0x3b6d8c, 0, 1.12, 0, .44, .56, .2)
        bar(0x3b6d8c, 0, 1.28, 0, 1.25, .16, .15)
        ball(0xe3c58c, X, y + 1.6, Z, .16, .18, .16)
        cyl(X, y + 1.73, Z, .3, .04, straw)
        cyl(X, y + 1.82, Z, .15, .18, straw)
        block(X, Z, .3)
      }
      const back = -s.r + 1.7
      if (s.clear(-1.2, back, 1)) {
        const {X, Z, bar, y} = s.place(-1.2, back)
        bar(0x9a6b45, 0, .85, 0, 1.9, 2.1, 1.4)
        bar(0x315f66, 0, .8, .71, .8, 1.6, .05)
        for (const t of [-1, 1]) bar(0xa8492f, t * .52, 2.12, 0, 1.24, .1, 1.7, -t * .52)
        for (let k = -2; k <= 2; k++) bar(0x7a5336, k * .44, .85, .715, .04, 2, .03)
        // Boards close the gables, each shorter than the one below.
        for (let k = 0; k < 5; k++) for (const t of [-1, 1]) bar(0x9a6b45, 0, 1.94 + k * .1, t * .66, 1.76 - k * .35, .1, .08)
        block(X, Z, 1.1)
        shade(X, Z, 1.9, 1.4, -s.a)
        const [bx, bz] = s.at(.25, back + .2)
        cyl(bx, y + .45, bz, .34, 1, 0x7d5534)
        for (const h of [.2, .7]) cyl(bx, y + h, bz, .355, .06, 0x3a3f44)
        cyl(bx, y + .93, bz, .3, .05, 0x3f8f9b)
        block(bx, bz, .4)
      }
      return true
    },
    picnic(s) {
      const {X, Z, y, bar, p} = s.place(0, .6, random())
      const tint = pick([0xc64a3b, 0x2f7f86, 0xe0a13a]), n = 5
      const level = (u, w) => { const [bx, , bz] = p(u, 0, w); return elevation(bx, bz) }
      const tu = (level(1, 0) - level(-1, 0)) / 2, tw = (level(0, 1) - level(0, -1)) / 2
      const grade = Math.max(Math.abs(tu), Math.abs(tw))
      if (grade > .16) return builds.meadow(s)
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const u = (i - 2) * .42, w = (j - 2) * .42
        bar((i + j) % 2 ? tint : chalk, u, .07 + tu * u + tw * w, w, .43, .07, .43)
      }
      block(X, Z, 1.2)
      bar(0xb57f45, .55, .2, -.4, .46, .26, .32)
      bar(0x8a5a30, .55, .36, -.4, .5, .06, .36)
      ball(0xd2402b, ...p(-.2, .14, .1), .07, .07, .07)
      ball(0xffc312, ...p(-.05, .14, .22), .07, .07, .07)
      cyl(...p(.1, .2, -.15), .045, .24, 0x2e6b4a)
      const t = s.spot(-1.6, -1.9)
      if (s.clear(-1.6, -1.9, 1)) { plant(pick(['cherry', 'oak']), t.X, t.y - .1, t.Z, .95); block(t.X, t.Z, .45); shade(t.X, t.Z, 1.2, 1.2, 0) }
      bench(s, 2.6, -.6, -1.1)
      return true
    },
    apiary(s) {
      for (let i = -2; i <= 2; i++) {
        if (!s.clear(i * 1.35, -.5, .5)) continue
        const {X, Z, bar} = s.place(i * 1.35, -.5, (random() - .5) * .3)
        const tint = [0xe0a13a, 0x3f8a8f, 0xf0e2c4, 0xc65a3b, 0x6f8fc0][i + 2]
        for (const [u, w] of [[-.22, -.18], [.22, -.18], [-.22, .18], [.22, .18]]) bar(dark, u, .16, w, .06, .5, .06)
        bar(tint, 0, .56, 0, .56, .36, .48)
        bar(tint, 0, .9, 0, .54, .28, .46)
        bar(chalk, 0, 1.08, 0, .66, .07, .58)
        bar(dark, 0, .45, .245, .3, .035, .03)
        block(X, Z, .45)
        for (const [u, w] of [[-.4, 1.2], [.35, 1.35]]) {
          const f = s.spot(i * 1.35 + u, w)
          if (s.clear(i * 1.35 + u, w, .3)) plant('hydrangea', f.X, f.y - .05, f.Z, .24 + random() * .08)
        }
      }
      return true
    },
    well(s) {
      const {X, Z, y, bar, p} = s.place(0, 0)
      for (let i = 0; i < 12; i++) {
        const a = i * PI / 6, f = kit.frame(X + 1.05 * sin(a), y, Z + 1.05 * cos(a), a)
        f.block(i % 2 ? stone : 0xb9a582, 0, .3, 0, .56, 1.3, .32)
        f.block(chalk, 0, .98, 0, .62, .12, .44)
      }
      cyl(X, y + .4, Z, .95, .05, 0x2f6f7f)
      for (const u of [-1, 1]) bar(wood, u * 1.05, 1.5, 0, .14, 2.4, .14)
      rod(p(-1.05, 2.05, 0), p(1.05, 2.05, 0), .07, dark)
      rod(p(0, 2.05, 0), p(0, 1.25, 0), .016, chalk)
      cyl(...p(0, 1.12, 0), .16, .28, pale)
      for (const t of [-1, 1]) bar(0xb5502f, 0, 2.86, t * .5, 2.7, .09, 1.2, 0, t * .62)
      block(X, Z, 1.3)
      shade(X, Z, 2.4, 2.4, 0)
      bench(s, 0, -3, 0)
      for (const [u, w] of [[-2.4, 1], [2.4, .8], [-2.1, -1.6], [2.2, -1.7]]) if (s.clear(u, w, .5)) {
        const f = s.spot(u, w)
        plant(pick(['oleander', 'hydrangea', 'broom']), f.X, f.y - .06, f.Z, .42 + random() * .12)
        block(f.X, f.Z, .4)
      }
      return true
    },
    garden(s) {
      // Clipped quarters around an urn, with a flowering bush on every corner.
      const r = min(4.6, s.r - 1.2)
      for (const i of [-1, 1]) for (const j of [-1, 1]) {
        for (let t = .28; t <= 1.001; t += .144) for (const [u, w] of [[i * r * t, j * r * .28], [i * r * .28, j * r * t], [i * r * t, j * r], [i * r, j * r * t]]) {
          if (!s.clear(u, w, .3)) continue
          const f = s.spot(u, w)
          plant('shrub', f.X, f.y - .08, f.Z, .29)
          block(f.X, f.Z, .3)
        }
        const c = s.spot(i * r * .64, j * r * .64)
        if (s.clear(i * r * .64, j * r * .64, .5)) {
          plant(i * j > 0 ? 'oleander' : 'hydrangea', c.X, c.y - .06, c.Z, .5)
          block(c.X, c.Z, .5)
        }
      }
      const {X, Z, y, bar} = s.place(0, 0)
      bar(stone, 0, .1, 0, 1.1, .5, 1.1)
      bar(chalk, 0, .38, 0, .8, .12, .8)
      cyl(X, y + .72, Z, .2, .6, chalk)
      cyl(X, y + 1.1, Z, .5, .2, chalk)
      cyl(X, y + 1.24, Z, .56, .1, stone)
      cluster('pink', X, y + 1.55, Z, 1.5, 1.1, 0)
      cluster('lemon', X, y + 1.45, Z, 1.3, .9, 1.4)
      block(X, Z, .7)
      bench(s, 0, r + .75 < s.r ? r + .7 : r * .5, PI)
      return true
    },
    camp(s) {
      // Hikers above the springs. A ridge tent, a fire ring and split logs.
      const {X, Z, bar, y, p} = s.place(-1.4, -1.2, .5)
      for (const t of [-1, 1]) for (let i = 0; i < 6; i++) bar(i % 2 ? 0xf1e4c4 : 0x2f7f86, t * .66, .86, (i - 2.5) * .484, 2.1, .05, .484, -t * .93)
      for (const w of [-1.4, 1.4]) cyl(...p(0, .86, w), .04, 1.9, wood)
      bar(0x3b6d8c, 0, .06, 0, 1.7, .07, 2.6)
      block(X, Z, 1.6)
      shade(X, Z, 2.3, 2.9, -s.a)
      const f = s.spot(1.9, 1)
      for (let i = 0; i < 9; i++) kit.rock(f.X + .55 * sin(i * .7), f.y - .02, f.Z + .55 * cos(i * .7), .16, .8, i)
      for (let i = 0; i < 3; i++) rod([f.X + .3 * sin(i * 2.1), f.y + .05, f.Z + .3 * cos(i * 2.1)], [f.X - .1 * sin(i * 2.1), f.y + .42, f.Z - .1 * cos(i * 2.1)], .05, dark)
      block(f.X, f.Z, .75)
      for (const [u, w, t] of [[3.3, .4, 1.3], [1.6, 2.5, .1]]) if (s.clear(u, w, .5)) {
        const l = s.place(u, w, t)
        rod(l.p(-.8, .2, 0), l.p(.8, .2, 0), .2, 0x72503a)
        block(l.X, l.Z, .6)
      }
      return true
    },
    meadow(s) {
      // Boulders, loose bushes and one spreading tree on the steeper ground.
      let n = 0
      for (let i = 0; i < 5 + s.r; i++) {
        const a = random() * 6.28, q = sqrtish(random()) * (s.r - 1), u = q * sin(a), w = q * cos(a), roll = random()
        if (!s.clear(u, w, .7)) continue
        const {X, Z, y} = s.spot(u, w)
        if (roll < .3) { const k = .4 + random() * .7; kit.rock(X, y - .25 * k, Z, k, .6 + random() * .4, a); block(X, Z, k) }
        else if (roll < .86) { plant(pick(['shrub', 'shrub', 'broom', 'oleander', 'hydrangea']), X, y - .06, Z, .32 + random() * .3); block(X, Z, .4) }
        else { plant(pick(['oak', 'cherry']), X, y - .1, Z, .7 + random() * .3); block(X, Z, .45); shade(X, Z, 1, 1, 0) }
        n++
      }
      return n > 2
    },
  }
  const region = (x, z) => z > 75 ? 'shore' : x < -80 && z < -30 ? 'farm' : x > 76 && z < -40 ? 'valley' : 'town'
  const menu = {
    farm: {flat: ['pasture', 'kitchen', 'apiary', 'orchard', 'well'], slope: ['pasture', 'orchard', 'meadow', 'apiary']},
    valley: {flat: ['camp', 'picnic', 'orchard', 'well', 'apiary'], slope: ['meadow', 'orchard', 'pasture', 'meadow', 'picnic']},
    town: {flat: ['garden', 'kitchen', 'picnic', 'well'], slope: ['orchard', 'meadow', 'garden', 'picnic']},
    shore: {flat: ['picnic', 'garden', 'kitchen', 'orchard'], slope: ['meadow', 'orchard', 'picnic']},
  }
  const turnOf = {}
  const lawns = clearance((x, z) => lawn(x, z)), used = [], n = 480
  const order = Array.from(lawns.keys()).filter(k => lawns[k] > 3.6).sort((p, q) => lawns[q] - lawns[p] || p - q)
  for (const k of order) {
    const x = k % n - 239.5, z = floor(k / n) - 219.5, r = min(12.5, lawns[k] - .4)
    if (used.some(([u, v, q]) => hypot(x - u, z - v) < q + r * .86)) continue
    if (stops.some(([, u, v]) => hypot(u - x, v - z) < 3.5)) continue
    // Face the nearest road, and measure how level the ground is.
    let facing = 0, best = 99
    const heights = []
    for (let i = 0; i < 24; i++) {
      const a = i * PI / 12
      heights.push(elevation(x + r * .7 * sin(a), z + r * .7 * cos(a)))
      for (let d = r * .8; d < r + 9; d += .5) if (streetAt(x + d * sin(a), z + d * cos(a))) { if (d < best) { best = d; facing = a } break }
    }
    const spread = max(...heights) - min(...heights), grade = spread / (1.4 * r)
    const land = region(x, z), slot = land + (grade < .16 ? 'flat' : 'slope'), list = menu[land][grade < .16 ? 'flat' : 'slope']
    turnOf[slot] = turnOf[slot] ?? 0
    let kind = list[turnOf[slot]++ % list.length]
    if (r < 4.6 && ['pasture', 'garden', 'orchard', 'camp'].includes(kind)) kind = grade < .2 ? pick(['picnic', 'apiary', 'well', 'kitchen']) : 'meadow'
    if (grade > .34) kind = r > 6 && kind === 'pasture' ? 'pasture' : 'meadow'
    // The plan names a sheep ranch here.
    if (r > 3.8 && hypot(x + 170, z + 56) < 18) kind = 'pasture'
    if (builds[kind](site(x, z, facing, r))) stats[kind] = (stats[kind] ?? 0) + 1
    closed.splice(0).forEach(close)
    used.push([x, z, r, kind])
    kit.flush()
  }
  // Loose trees stay out of the laid sites.
  const planted = (x, z) => used.some(([u, v, r, kind]) => kind !== 'meadow' && hypot(x - u, z - v) < r * .85)
  return {stats, planted}
}
const sqrtish = t => Math.sqrt(t)
