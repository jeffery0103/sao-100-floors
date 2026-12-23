import { cloth } from './assets/wind.js'

// Shared ground and small back gardens behind the connected hill houses.
// The lots themselves outline the shared court, so it follows every bend.
export function outlineYards(ctx, parcels) {
  for (const {x, z, w, d, a, row} of parcels) {
    ctx.save()
    ctx.translate(x, z)
    ctx.rotate(-a)
    // A connected row shares one deep court. A single house has a terrace.
    const side = row ? 1.5 : 1, back = row ? 3.7 : 1.5
    ctx.beginPath()
    ctx.roundRect(-w / 2 - side, -d / 2 - back, w + 2 * side, d + back + 1, row ? 1.1 : .8)
    ctx.fill()
    ctx.restore()
  }
}

// Colour the raster under the baked outline. The planting reads these pixels.
export function paveYards({ctx, lines, crops, pixels, size}) {
  const image = ctx.getImageData(0, 0, size, size), data = image.data
  const [road, water, court] = [0, 1, 2].map(channel => lines.raster(channel, size))
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i, n = 4 * k
    if (crops[k] || data[n + 3] < 200) continue
    if (court[k] > .3 || road[k] < .3 || water[k] < .4) continue
    const tone = .95 + .035 * Math.sin(i * .18) * Math.sin(j * .21)
    for (const [b, value] of [203, 187, 160].entries()) data[n + b] = pixels[n + b] = value * tone
  }
  ctx.putImageData(image, 0, 0)
}

// Break up broad lawns with loose thickets, wild flowers and half-buried stone.
export function dressLawns({tree, plant, mask, batch, pixels, crops, free, streetAt, reserved, elevation, size, stops}) {
  const {leaf, cluster} = batch
  const {floor, hypot, sin, cos, PI} = Math
  let seed = 5167, clumps = 0
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const lawn = (x, z) => {
    if (!free(x, z) || streetAt(x, z)) return false
    const k = floor((z + 220) * 4) * size + floor((x + 240) * 4)
    return !crops[k] && pixels[4 * k + 1] > pixels[4 * k] + 12
  }
  // Small mixed groves with irregular outlines. tree() keeps roads and stops clear.
  for (let n = 0; n < 700; n++) {
    const x = random() * 460 - 230, z = random() * 420 - 205
    if (sin(x * .07 + 1.4 * sin(z * .06)) + cos(z * .08 - x * .03) < -.7 || !lawn(x, z)) continue
    const kind = random() < .62 ? 'oak' : random() < .6 ? 'cypress' : 'cherry'
    const count = 3 + floor(random() * 5)
    for (let i = 0; i < count; i++) {
      const a = random() * PI * 2, r = 1.2 + random() * 4.6, X = x + r * cos(a), Z = z + r * sin(a), s = .42 + random() * .38
      if (lawn(X, Z)) tree(random() < .8 ? kind : 'oak', X, Z, s)
    }
  }
  for (let n = 0; n < 2600; n++) {
    const x = random() * 460 - 230, z = random() * 440 - 210
    // A slow field leaves some meadows open instead of an even sprinkle.
    if (sin(x * .09 + 2 * sin(z * .05)) + cos(z * .11) < -.25) continue
    if (!lawn(x, z) || reserved(x, z, 1.4) || stops.some(([, u, v]) => hypot(u - x, v - z) < 4)) continue
    if (![0, 1, 2, 3].every(i => lawn(x + 1.5 * cos(i * PI / 2), z + 1.5 * sin(i * PI / 2)))) continue
    // One flowering bush leads each group, with plain and low ones around it.
    const count = 3 + floor(random() * 4), flower = ['oleander', 'broom', 'hydrangea'][floor(random() * 3)]
    for (let i = 0; i < count; i++) {
      const a = random() * PI * 2, r = i ? .7 + random() * 1.1 : 0, X = x + r * cos(a), Z = z + r * sin(a), y = elevation(X, Z)
      const s = (i ? .3 : .42) + random() * .26
      if (i % 3 < 2) {
        plant(i && random() < .75 ? 'shrub' : flower, X, y - .06, Z, s)
        const k = floor((Z + 220) * 4) * size + floor((X + 240) * 4)
        for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) mask[k + u + v * size] = 0
      } else leaf(i % 2 ? 0x6f9143 : 0x8a9a4e, X, y + s * .28, Z, s * 1.25, s * .8, s, 0, a)
    }
    if (random() < .3) leaf(0xbda88b, x + .9, elevation(x + .9, z) + .05, z, .42, .24, .34, 0, random() * PI)
    clumps++
  }
  return clumps
}

// Shrubs and half-buried stone hold the steep banks of a cutting.
export function dressSlopes({kit, batch, plant, elevation, open}) {
  const {cluster} = batch
  let seed = 3319, count = 0
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let i = -236; i < 236; i += 1.9) for (let j = -214; j < 252; j += 1.9) {
    const x = i + random() * 1.7, z = j + random() * 1.7, roll = random(), a = random() * Math.PI * 2, s = .5 + random() * .5
    if (roll > .72 || !open(x, z)) continue
    const steep = Math.hypot(elevation(x + .7, z) - elevation(x - .7, z), elevation(x, z + .7) - elevation(x, z - .7)) / 1.4
    if (steep < .55) continue
    const y = elevation(x, z)
    if (roll < .15) kit.rock(x, y - .1, z, .3 + s * .5, .6 + s * .3, a)
    else if (roll < .6) for (let k = 0; k < 2; k++) {
      const u = x + k * .7 * Math.cos(a), v = z + k * .7 * Math.sin(a), r = s * (k ? .75 : 1)
      if (open(u, v)) plant(k || count % 7 ? 'shrub' : ['broom', 'oleander', 'hydrangea'][count % 3], u, elevation(u, v) - .1, v, r * .7)
    } else if (roll < .66) cluster('pink', x, y + .3, z, 1.2 * s + .5, 1.1 * s + .4, 0, a, -1.4)
    else plant('shrub', x, y - .12, z, s * .42)
    count++
  }
  return count
}

// The street side of a station is one long wall. Climbers break it into bays,
// and low shrubs grow at its foot wherever the paving leaves some soil.
export function dressStations({batch, plant, platforms, railAt, elevation, open}) {
  const {cluster, rod} = batch
  let count = 0
  platforms.forEach((s, n) => {
    const {x, z, dx, dz} = railAt(s), a = Math.atan2(dz, -dx)
    const at = (u, d) => [x + dx * u - dz * d, z + dz * u + dx * d]
    for (const [i, u] of [-5.6, -2.8, 0, 2.8, 5.6].entries()) {
      const [X, Z] = at(u, -3.02), base = Math.max(elevation(...at(u, -3.6)), elevation(x, z) + .3), kind = (i + n) % 2 ? 'pink' : 'rose'
      for (const k of [-.55, .55]) rod([X + dx * k, base, Z + dz * k], [X + dx * k, base + 2.9, Z + dz * k], .03, 0x6d4a33)
      for (let j = 0; j < 4; j++) rod([X - dx * .62, base + .6 + j * .7, Z - dz * .62], [X + dx * .62, base + .6 + j * .7, Z + dz * .62], .022, 0x6d4a33)
      // A column of leaves with blossom scattered over it, fuller towards the top.
      for (let j = 0; j < 7; j++) {
        const k = .3 * Math.sin(j * 2.4 + i * 1.7 + n), h = .45 + j * .42, w = 1.15 + .07 * j
        cluster('grove', X + dx * k + dz * .04, base + h, Z + dz * k - dx * .04, w, .95, a)
        if ((j + i) % 3 !== 1 && j > i % 2) cluster(kind, X - dx * k + dz * .16, base + h + .12, Z - dz * k - dx * .16, w * .62, .6, a, j)
      }
      count++
    }
    for (let u = -6.4; u <= 6.4; u += .8) {
      const [X, Z] = at(u, -3.95)
      if (open(X, Z)) plant(Math.round(u * 5) % 3 ? 'shrub' : ['hydrangea', 'oleander'][n % 2], X, elevation(X, Z) - .1, Z, .34 + .06 * Math.sin(u * 7))
    }
  })
  return count
}

export function plantYards({kit, batch, plant, parcels, free, streetAt, reserved, elevation, mask, size, stops, shade}) {
  const {obj, cyl, rod, leaf, cluster} = batch
  const {floor, hypot, PI} = Math
  const stone = 0xcbb490, chalk = 0xf0e0c4, wood = 0x7a5138, soil = 0x69513b
  let seed = 9041, placed = 0
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const open = (x, z) => free(x, z) && !streetAt(x, z) && !reserved(x, z, .6) &&
    !stops.some(([, u, v]) => hypot(x - u, z - v) < 2)
  function block(x, z, r) {
    const n = Math.ceil(r * 4), k = floor((z + 220) * 4) * size + floor((x + 240) * 4)
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= 16 * r * r) mask[k + i + j * size] = 0
  }
  // Every probe must be level enough for a wall, bed or line to sit on.
  function level(p, points) {
    const heights = []
    for (const [u, v] of points) {
      const [x, , z] = p(u, 0, v)
      if (!open(x, z)) return null
      heights.push(elevation(x, z))
    }
    const low = Math.min(...heights), high = Math.max(...heights)
    return high - low < 1.05 ? {low, high} : null
  }
  for (const [index, lot] of parcels.filter(lot => lot.row).entries()) {
    const {x, z, w, d, a} = lot, back = -d / 2 - 1.65
    const {p} = kit.frame(x, 0, z, a)
    for (let attempt = 0; attempt < 4; attempt++) {
      const kind = (index + attempt) % 4
      const span = kind === 1 || kind === 2 ? 1.35 : .7
      const grade = level(p, [-span, 0, span].flatMap(u => [-.55, .55].map(v => [u, back + v])))
      if (!grade) continue
      const [X, , Z] = p(0, 0, back), y = grade.high, deep = grade.high - grade.low + .5
      const {block: bar, p: at} = kit.frame(X, y, Z, a)
      if (kind === 0) {
        // Tree in a square stone curb.
        bar(stone, 0, .15 - deep / 2, 0, 1.55, deep + .3, 1.55)
        bar(soil, 0, .31, 0, 1.26, .05, 1.26)
        plant(random() < .5 ? 'cherry' : 'oak', X, y + .2, Z, .55 + random() * .2)
        block(X, Z, .85)
      } else if (kind === 1) {
        // Two kitchen beds.
        for (const s of [-1, 1]) {
          bar(wood, s * .78, .14 - deep / 2, 0, 1.3, deep + .28, 1.05)
          bar(soil, s * .78, .29, 0, 1.14, .05, .9)
          for (let i = 0; i < 6; i++) {
            const [lx, ly, lz] = at(s * .78 + (i % 3 - 1) * .36, .43, i < 3 ? -.22 : .22)
            leaf(i % 2 ? 0x6f963f : 0x4c7a3a, lx, ly, lz, .17, .19, .17)
          }
          const [bx, , bz] = p(s * .78, 0, back)
          block(bx, bz, .62)
        }
      } else if (kind === 2) {
        // Washing line with a few bright sheets.
        for (const s of [-1, 1]) {
          const [lx, , lz] = at(s * 1.35, 0, 0), ground = elevation(lx, lz)
          cyl(lx, (ground + y + 2.1) / 2, lz, .05, y + 2.1 - ground, wood)
          block(lx, lz, .25)
        }
        rod(at(-1.35, 2.02, 0), at(1.35, 2.02, 0), .014, chalk)
        const colours = [0xfff5e2, 0xd95f43, 0x3b7fa6, 0xf0b54c]
        for (let i = 0; i < 4; i++) {
          const h = .62 + .3 * random()
          obj(cloth, colours[(i + index) % 4], ...at((i - 1.5) * .6, 2, 0), .47, h, .47, 0, a)
        }
      } else {
        // Low garden seat, pots and flowers.
        bar(stone, 0, .2 - deep / 2, 0, 1.7, deep + .4, .46)
        bar(chalk, 0, .43, 0, 1.82, .09, .56)
        for (const s of [-1, 1]) {
          const [lx, ly, lz] = at(s * .62, .62, 0)
          cyl(lx, ly, lz, .16, .3, 0xb45b38)
          leaf(0x47783a, lx, ly + .25, lz, .24, .22, .24)
          cluster(s > 0 ? 'pink' : 'lemon', lx, ly + .36, lz, .72, .55, a)
        }
        block(X, Z, .8)
      }
      shade(X, Z, 1.5, 1.2, -a)
      placed++
      break
    }
  }
  kit.flush()
  return placed
}
