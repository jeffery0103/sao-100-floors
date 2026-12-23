import * as T from './three.module.min.js'
import { lampGlass } from './assets/materials/palette.js'
import { reeds, rushes } from './assets/vegetation/bushes.js'
import { lotus, rafts, swans } from './assets/vegetation/pond.js'
import { lakeLevel } from './river.js'

// Dressing for the places that the plan names. Each one looks for the nearest
// clear ground around its label, so it follows later changes to roads or houses.
const {floor, sin, cos, hypot, max, min, PI} = Math
const wood = 0x7a5336, pale = 0xb58b62, dark = 0x54382a, chalk = 0xefe2c8, stone = 0xcdb996, iron = 0x243f51, brass = 0xe2a448

export function dressQuarters({scene, clock, cityLight, twilight, kit, batch, lawn, sand, lake, streetAt, elevation, mask, size, shade}) {
  const {cyl, rod, ball, obj, cone} = batch, done = {}
  let seed = 7013
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = list => list[floor(random() * list.length)]
  const taken = [], closed = []
  const block = (...spot) => closed.push(spot)
  function close([x, z, r]) {
    const n = Math.ceil(r * 4), k = floor((z + 220) * 4) * size + floor((x + 240) * 4)
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= 16 * r * r) mask[k + i + j * size] = 0
  }
  // The nearest circle of clear ground, turned towards the closest road.
  function find(x, z, reach, r, open = lawn, slope = .2) {
    for (let d = 0; d <= reach; d += 1.5) for (let i = 0, n = max(1, floor(d * 4)); i < n; i++) {
      const a = i * 2 * PI / n, X = x + d * sin(a), Z = z + d * cos(a)
      if (taken.some(([u, v, q]) => hypot(u - X, v - Z) < q + r)) continue
      let clear = open(X, Z), low = 99, high = -99
      for (let k = 0; k < 14 && clear; k++) for (const q of [r, r * .55]) {
        const u = X + q * sin(k * PI / 7), v = Z + q * cos(k * PI / 7), h = elevation(u, v)
        if (!open(u, v)) { clear = false; break }
        low = min(low, h); high = max(high, h)
      }
      if (!clear || (high - low) / (2 * r) > slope) continue
      let facing = 0, best = 99
      for (let k = 0; k < 24; k++) for (let q = r; q < r + 10; q += .5)
        if (streetAt(X + q * sin(k * PI / 12), Z + q * cos(k * PI / 12))) { if (q < best) { best = q; facing = k * PI / 12 } break }
      taken.push([X, Z, r])
      return [X, Z, facing]
    }
    return null
  }
  function base(x, z, a) {
    const c = cos(a), s = sin(a), at = (u, w) => [x + c * u + s * w, z - s * u + c * w]
    const place = (u, w, turn = 0, y) => {
      const [X, Z] = at(u, w), Y = y ?? elevation(X, Z), f = kit.frame(X, Y, Z, a + turn)
      return {X, Z, y: Y, bar: f.block, p: f.p, turn: a + turn}
    }
    return {at, place}
  }
  function barrel({place}, u, w, lying) {
    const {X, Z, y, p} = place(u, w)
    if (lying) {
      rod(p(-.42, .36, 0), p(.42, .36, 0), .33, 0x8b5a36)
      for (const t of [-.3, .3]) rod(p(t - .03, .36, 0), p(t + .03, .36, 0), .345, 0x34393c)
    } else {
      cyl(X, y + .44, Z, .32, .92, 0x8b5a36)
      for (const h of [.18, .7]) cyl(X, y + h, Z, .335, .07, 0x34393c)
      cyl(X, y + .91, Z, .28, .04, 0xb58b62)
    }
    block(X, Z, .45)
  }
  function lantern({place}, u, w, h = 2.5) {
    const {X, Z, y, p} = place(u, w)
    cyl(X, y + h / 2, Z, .05, h, dark)
    ball(lampGlass(0xffdf8a), X, y + h + .08, Z, .13, .17, .13)
    block(X, Z, .25)
    return p(0, h, 0)
  }
  // Garlands of small bulbs, hung between posts.
  function garland(a, b, n = 9) {
    let last = a
    for (let i = 1; i <= n; i++) {
      const t = i / n, q = a.map((v, k) => v + (b[k] - v) * t - (k === 1 ? 1.5 * t * (1 - t) : 0))
      rod(last, q, .012, dark)
      if (i < n) ball(lampGlass(i % 2 ? 0xffdf8a : 0xffc06a), q[0], q[1] - .07, q[2], .055, .07, .055)
      last = q
    }
  }
  function build(name, spot, work) {
    if (!spot) return
    work(base(...spot), ...spot)
    closed.splice(0).forEach(close)
    done[name] = (done[name] ?? 0) + 1
    kit.flush()
  }

  // Changing huts in a row behind the crescent beach.
  for (let i = 0; i < 9; i++) build('hut', find(-206 + 1.5 * sin(i), 98 + i * 5.6, 12, 1.75), ({place}) => {
    const {X, Z, bar} = place(0, 0), tint = [0xd9583f, 0x2f8f9b, 0xe9ab3c, 0x3f74ae, 0xe58aa0][i % 5]
    bar(pale, 0, .1, .2, 2.1, .3, 2.5)
    for (let k = -4; k <= 4; k++) {
      bar(k % 2 ? chalk : tint, k * .2, 1.25, .78, .2, 2.1 + .32 * (1 - Math.abs(k) / 4), .06)
      bar(k % 2 ? chalk : tint, k * .2, 1.25, -.8, .2, 2.1 + .32 * (1 - Math.abs(k) / 4), .06)
    }
    for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) bar(k % 2 ? tint : chalk, s * .9, 1.2, k * .228, .06, 2, .228)
    for (const s of [-1, 1]) bar(0x3f5f6d, s * .52, 2.58, 0, 1.22, .08, 2, -s * .5)
    bar(0x24505c, 0, 1.05, .83, .72, 1.75, .05)
    ball(brass, ...place(0, 0).p(.24, 1.05, .88), .04, .04, .04)
    bar(chalk, 0, 2.02, .84, .84, .08, .07)
    block(X, Z, 1.25)
    shade(X, Z, 1.9, 1.7, 0)
  })

  // A dining terrace with string lights where the sun goes down.
  build('terrace', find(-206, 186, 26, 5.4), base => {
    const {place} = base, posts = [[-4, -3.4], [4, -3.4], [4, 3.4], [-4, 3.4]].map(([u, w]) => lantern(base, u, w, 3))
    for (let i = 0; i < 4; i++) garland(posts[i], posts[(i + 1) % 4], 11)
    garland(posts[0], posts[2], 13)
    garland(posts[1], posts[3], 13)
    for (const [i, [u, w]] of [[-2.3, -1.6], [2.3, -1.6], [-2.3, 1.7], [2.3, 1.7], [0, 0]].entries()) {
      const {X, Z, y, bar} = place(u, w, i * .7)
      cyl(X, y + .38, Z, .06, .76, iron)
      cyl(X, y + .78, Z, .56, .07, chalk)
      cyl(X, y + .83, Z, .5, .02, i % 2 ? 0xc64a3b : 0x2f7f86)
      ball(lampGlass(0xffdf8a), X, y + .94, Z, .06, .09, .06)
      for (const s of [-1, 1]) {
        bar(wood, s * .95, .42, 0, .42, .06, .42)
        bar(wood, s * 1.14, .74, 0, .05, .6, .42)
        for (const t of [-.17, .17]) bar(dark, s * .95, .2, t, .32, .4, .05)
      }
      block(X, Z, 1.2)
    }
    const {bar} = place(0, -4.4)
    bar(wood, 0, .5, 0, 3.4, 1.1, .6)
    bar(chalk, 0, 1.08, 0, 3.6, .08, .76)
    for (let k = 0; k < 6; k++) cyl(...place(0, -4.4).p(-1.3 + k * .5, 1.27, 0), .055, .3, pick([0x2e6b4a, 0x8a2f3a, 0xd9b45f]))
    for (const u of [-1.4, 0, 1.4]) { const [bx, bz] = base.at(u, -4.4); block(bx, bz, .6) }

  })

  const caps = []
  // Glowing caps under the old trees. They read as fungi by day.
  for (let i = 0; i < 26; i++) build('glow', find(66 + random() * 34, -172 + random() * 30, 5, .7, lawn, .5), ({place}) => {
    const hue = pick([0x3fd8c8, 0x4f9cff, 0x7fe07a])
    for (let k = 0; k < 4; k++) {
      const {X, Z, y} = place((random() - .5) * 1.1, (random() - .5) * 1.1), h = .16 + random() * .34, r = .1 + random() * .14
      cyl(X, y + h / 2, Z, .035 + r * .12, h, 0xe9e2cc)
      caps.push([X, y + h, Z, r, hue])
    }
  })

  // Lamp glass always burns amber, so the caps carry a cool light of their own.
  if (scene && caps.length) {
    const mat = new T.MeshBasicMaterial(), group = new T.InstancedMesh(new T.SphereGeometry(1, 14, 8), mat, caps.length), m = new T.Matrix4()
    for (const [i, [x, y, z, r, hue]] of caps.entries()) {
      group.setMatrixAt(i, m.makeScale(r, r * .55, r).setPosition(x, y, z))
      group.setColorAt(i, new T.Color(hue))
    }
    group.computeBoundingSphere()
    group.onBeforeRender = () => mat.color.setScalar(.62 + .95 * twilight.value)
    group.name = 'Glowing caps'
    scene.add(group)
  }

  // Casks and a cart of grapes beside the vines.
  build('winery', find(-141, -136, 22, 2.6, lawn, .3), base => {
    for (const [u, w] of [[-1.5, -.9], [-.7, -1], [.1, -.9], [-1.1, -.2]]) barrel(base, u, w)
    barrel(base, 1.3, -1, true)
    const {X, Z, bar, p} = base.place(.8, .9, .3)
    bar(pale, 0, .72, 0, 1.7, .1, 1)
    for (const v of [-.5, .5]) bar(pale, 0, .92, v, 1.7, .32, .06)
    for (const u of [-.85, .85]) bar(pale, u, .92, 0, .06, .32, 1)
    for (let k = 0; k < 14; k++) ball(k % 2 ? 0x6d3a7e : 0x4e2a63, ...p(-.68 + (k % 7) * .22, .95 + .06 * (k % 3), k < 7 ? -.2 : .2), .16, .13, .16)
    for (const v of [-.58, .58]) for (let k = 0; k < 8; k++) {
      const t = k * PI / 4, q = t + PI / 4
      rod(p(.36 * cos(t), .4 + .36 * sin(t), v), p(.36 * cos(q), .4 + .36 * sin(q), v), .035, dark)
      if (k < 4) rod(p(.36 * cos(t), .4 + .36 * sin(t), v), p(-.36 * cos(t), .4 - .36 * sin(t), v), .022, dark)
    }
    for (const v of [-.35, .35]) rod(p(.85, .72, v), p(2, .35, v), .035, wood)
    block(X, Z, 1.1)
  })

  // A bottle kiln and racks of blue glazed ware for the potters' street.
  build('kiln', find(135, -22, 46, 2.4, lawn, .5), ({place, at}) => {
    const {X, Z, y, bar} = place(-1, -.7)
    for (let i = 0; i < 26; i++) {
      const t = i / 25, r = 1.16 + .12 * sin(t * 2.4) - .86 * max(0, (t - .3) / .7) ** 1.25
      cyl(X, y + .2 + t * 3, Z, r, .135, i % 6 === 5 ? 0x8a4630 : [0xb4623f, 0xad5c3a, 0xb8694a][i % 3])
    }
    cyl(X, y - .25, Z, 1.42, .9, stone)
    cyl(X, y + 3.3, Z, .5, .12, 0x8a4630)
    bar(0x2a2320, 0, .55, 1.14, .6, .85, .2)
    bar(lampGlass(0xffa04a), 0, .38, 1.2, .4, .4, .12)
    block(X, Z, 1.4)
    const rack = place(1.5, .2, -.5)
    for (const h of [.3, .85, 1.4]) {
      rack.bar(pale, 0, h, 0, 1.7, .06, .5)
      for (let k = 0; k < 5; k++) {
        const r = .09 + .05 * random(), tint = pick([0x2b63a8, 0x3f8fb8, 0xf1ead8, 0x1d4f86])
        cyl(...rack.p(-.64 + k * .32, h + .14, 0), r, .2, tint)
        cyl(...rack.p(-.64 + k * .32, h + .27, 0), r * .62, .08, tint === 0xf1ead8 ? 0x2b63a8 : 0xf1ead8)
      }
    }
    for (const u of [-.84, .84]) rack.bar(wood, u, .8, 0, .07, 1.7, .5)
    const [rx, rz] = at(1.5, .2)
    block(rx, rz, .9)
  })

  // A slip with a boat in frame, for the old dock.
  build('slip', find(-213, 12, 80, 3.2, lawn, .2), ({place, at}) => {
    const {p, bar} = place(0, 0)
    for (let i = -3; i <= 3; i++) bar(dark, 0, .1, i * 1, 2.6, .24, .26)
    bar(0x8b5a36, 0, .42, 0, .2, .26, 6)
    for (let i = -5; i <= 5; i++) {
      const w = i * .52, r = 1.1 * Math.sqrt(1 - (i / 6.2) ** 2)
      for (const s of [-1, 1]) {
        rod(p(0, .5, w), p(s * r * .75, .78, w), .05, pale)
        rod(p(s * r * .75, .78, w), p(s * r, 1.55 + .012 * i * i, w), .045, pale)
      }
    }
    for (const s of [-1, 1]) for (const [h, k] of [[.8, .76], [1.05, .86], [1.55, 1]]) for (let i = -5; i < 5; i++) {
      const r = t => 1.12 * Math.sqrt(1 - (t / 6.2) ** 2) * k
      rod(p(s * r(i), h + (h > 1.5 ? .012 * i * i : 0), i * .52), p(s * r(i + 1), h + (h > 1.5 ? .012 * (i + 1) ** 2 : 0), (i + 1) * .52), h > 1.5 ? .05 : .075, h > 1.5 ? 0x2f7f86 : 0xc08a58)
    }
    rod(p(0, .5, 2.9), p(0, 1.95, 3.3), .07, 0x8b5a36)
    rod(p(0, .5, -2.9), p(0, 1.8, -3.1), .07, 0x8b5a36)
    for (const s of [-1, 1]) for (const w of [-1.8, 0, 1.8]) rod(p(s * 1.75, .02, w), p(s * 1.02, 1.15, w), .05, wood)
    for (let w = -2.6; w <= 2.7; w += 1) { const [bx, bz] = at(0, w); block(bx, bz, 1.35) }
    for (let k = 0; k < 5; k++) { const q = place(2.7, -1 + k * .1); q.bar(k % 2 ? 0xc08a58 : pale, (k % 3) * .07, .1 + k * .09, 0, .26, .08, 2.6) }
    const [lx, lz] = at(2.7, -.8)
    block(lx, lz, .8)
  })

  // Games on the widest part of the sand.
  for (let i = 0; i < 5; i++) build('castle', find(-202 + i * 9, 100 + (i * 37) % 62, 14, .8, sand, .3), ({place}) => {
    const {X, Z, y, bar} = place(0, 0), tone = 0xe3c07c
    bar(tone, 0, .1, 0, .8, .3, .8)
    for (const [u, w] of [[-.36, -.36], [.36, -.36], [-.36, .36], [.36, .36], [0, 0]]) {
      const [cx, , cz] = place(0, 0).p(u, 0, w), h = u ? .4 : .62
      cyl(cx, y + h / 2, cz, .13, h, tone)
      obj(cone, 0xd4ac66, cx, y + h + .08, cz, .15, .2, .15)
    }
    rod([X, y + .7, Z], [X, y + .98, Z], .008, wood)
    bar(0xd9583f, .07, .92, 0, .14, .09, .01)
    cyl(X + .75, y + .1, Z + .2, .1, .2, 0x2f8f9b)
    block(X, Z, .6)
  })
  for (let i = 0; i < 4; i++) build('board', find(-200 + i * 12, 92 + (i * 29) % 70, 16, .7, sand, .4), ({place}) => {
    for (const [k, tint] of [0xe9ab3c, 0x3f74ae, 0xd9583f].entries()) {
      const {X, Z, y, p} = place((k - 1) * .5, 0, .2 * (k - 1))
      ball(tint, X, y + .9, Z, .22, 1.02, .05)
      ball(chalk, ...p(0, .9, .02), .05, .95, .045)
    }
    const {X, Z} = place(0, 0)
    block(X, Z, .8)
  })

  // Mirror Lake: a boathouse stage, rowing boats, reeds and lily pads.
  const [mx, mz] = [155, -146], shoreAt = a => {
    let r = 60
    while (r > 4 && !lake(mx + r * sin(a), mz + r * cos(a), 0)) r -= .25
    return r
  }
  // Each stage starts on open bank, as near to a road as the shore allows.
  const banks = Array.from({length: 90}, (_, i) => i * PI / 45).map(a => {
    const r = shoreAt(a) + 3, X = mx + r * sin(a), Z = mz + r * cos(a)
    let road = 99
    for (let k = 0; k < 24; k++) for (let q = 0; q < min(road, 14); q += .5)
      if (streetAt(X + q * sin(k * PI / 12), Z + q * cos(k * PI / 12))) road = q
    return {a, road, open: (lawn(X, Z) || streetAt(X, Z)) && Math.abs(elevation(X, Z) - lakeLevel - .4) < .55}
  }).filter(b => b.open).sort((a, b) => a.road - b.road)
  const chosen = []
  for (const b of banks) if (chosen.length < 3 && chosen.every(c => cos(c.a - b.a) < .3)) chosen.push(b)
  // Visitors can walk out along each stage. It returns the height of its planks.
  const stages = []
  function stageAt(x, z, margin = 0) {
    for (const s of stages) {
      const u = (x - s.x) * cos(s.a) - (z - s.z) * sin(s.a), w = (x - s.x) * sin(s.a) + (z - s.z) * cos(s.a)
      if (w > -11.4 + margin && w < 2.4 && Math.abs(u) < (w < -7.7 - margin ? 2.2 : .85) - margin) return s.y
    }
    return null
  }
  for (const {a} of chosen) {
    const r = shoreAt(a) + 1.2, y = lakeLevel + .42
    stages.push({x: mx + r * sin(a), z: mz + r * cos(a), a, y: y + .045})
    build('stage', [mx + r * sin(a), mz + r * cos(a), a], ({place}) => {
      const {bar, p} = place(0, 0, 0, y)
      for (let k = 0; k < 24; k++) bar(k % 3 ? 0xa87a50 : 0xb98a5c, 0, 0, 2.2 - k * .42, 1.7, .09, .39)
      for (let k = 0; k < 9; k++) bar(k % 2 ? 0xa87a50 : 0xb98a5c, 0, 0, -7.9 - k * .42, 4.4, .09, .39)
      for (const w of [.4, -2.6, -5.6]) for (const s of [-.8, .8]) {
        cyl(...p(s, -.7, w), .09, 2, dark)
        ball(dark, ...p(s, .3, w), .092, .035, .092)
      }
      for (const w of [-7.9, -11.1]) for (const s of [-2, 2]) {
        cyl(...p(s, -.45, w), .1, 2.6, dark)
        ball(dark, ...p(s, .85, w), .102, .04, .102)
      }
      for (const s of [-2, 2]) ball(lampGlass(0xffdf8a), ...p(s, 1, -11.1), .12, .15, .12)
      // One boat moored on each side of the head.
      for (const s of [-1, 1]) {
        const c = p(s * 3.1, 0, -9.2), hull = s > 0 ? 0x2f7f86 : 0xc65a3b
        const b = kit.frame(c[0], lakeLevel + .02, c[2], a + .12 * s)
        b.block(0x8b5a36, 0, .02, 0, .8, .1, 2.5)
        for (let i = -5; i < 5; i++) for (const t of [-1, 1]) {
          const w = q => .66 * Math.sqrt(1 - (q / 5.6) ** 2)
          rod(b.p(t * w(i), .22, i * .33), b.p(t * w(i + 1), .22, (i + 1) * .33), .1, hull)
          rod(b.p(t * w(i) * 1.06, .36, i * .33), b.p(t * w(i + 1) * 1.06, .36, (i + 1) * .33), .055, chalk)
        }
        for (const w of [-.7, .5]) b.block(pale, 0, .26, w, 1.1, .05, .26)
        rod(b.p(-.3, .38, -1.2), b.p(.1, .42, 1), .025, pale)
        rod(p(s * 2, .5, -9.2), b.p(-s * .5, .36, .2), .012, chalk)
      }
    })
  }
  for (let i = 0; i < 150; i++) {
    const a = random() * 2 * PI, r = shoreAt(a) + .5 - random() * 1.5, x = mx + r * sin(a), z = mz + r * cos(a)
    if (sin(a * 5 + 1) < -.1 || taken.some(([u, v]) => hypot(u - x, v - z) < 4) || hypot(x - 154, z + 178) < 12 || streetAt(x, z)) continue
    const h = .8 + random() * .7, y = min(elevation(x, z), lakeLevel) - .12
    obj(reeds, pick([0x4d7f40, 0x64913f, 0x86a34e]), x, y, z, h, h, h, 0, random() * 6)
    if (random() < .35) obj(rushes, 0x6b4028, x, y, z, h, h, h, 0, random() * 6)
  }
  // Lily rafts drift in the quiet bays, away from the falls and the stages.
  for (let i = 0, n = 0; i < 160 && n < 30; i++) {
    const a = random() * 2 * PI, r = shoreAt(a) - 2.4 - random() ** 2 * 7, x = mx + r * sin(a), z = mz + r * cos(a)
    if (cos(a * 4 + 2) < -.15 || hypot(x - 154, z + 178) < 17 || !lake(x, z) || taken.some(([u, v]) => hypot(u - x, v - z) < 12)) continue
    const s = .8 + random() * .6, turn = random() * 6
    obj(rafts[n % 2], pick([0x5a9440, 0x74a645, 0x478348]), x, lakeLevel + .03, z, s, 1, s, 0, turn)
    for (let k = 0; k < 1 + n % 4; k++) {
      const t = random() * 6.3, d = s * (.3 + random() * 1.5), h = .9 + random() * .7
      obj(lotus, pick([0xf7c6d8, 0xf08fb2, 0xfbeee6]), x + d * cos(t), lakeLevel + .05, z + d * sin(t), h, h, h, 0, t)
    }
    n++
  }
  // Pairs of swans circle in open water, one with a line of cygnets.
  const birds = []
  for (let i = 0; i < 120 && birds.length < 11; i++) {
    const a = random() * 2 * PI, q = random() * 22, x = mx + q * sin(a) * 1.4, z = mz + q * cos(a), r = 3.5 + random() * 2.5
    if (birds.some(b => hypot(b.x - x, b.z - z) < b.r + r + 3) || hypot(x - 154, z + 178) < 20 || taken.some(([u, v]) => hypot(u - x, v - z) < r + 13)) continue
    let open = true
    for (let k = 0; k < 16 && open; k++) open = lake(x + (r + 3.4) * sin(k * PI / 8), z + (r + 3.4) * cos(k * PI / 8))
    if (!open) continue
    const speed = .3 / r, phase = random() * 6.3, bird = (lag, size, out = 0) => birds.push({x, z, r: r + out, phase: phase - lag / r, speed, size})
    const family = !birds.length
    bird(0, 1.05); bird(1.5, .95, .5)
    if (family) for (let k = 0; k < 4; k++) bird(2.7 + k * .55, .4, .3 + .12 * (k % 2))
  }
  swans({scene, birds, level: lakeLevel, clock, twilight, cityLight})
  done.swans = birds.length
  kit.flush()
  return {stats: done, stages, stageAt, planted: (x, z) => taken.some(([u, v, r]) => hypot(u - x, v - z) < r + .4)}
}
