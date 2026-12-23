// A town house from its footprint, floors and bearing. rand and pick advance the
// coast's own stream, so the order of the calls decides how each house looks.
export function houseKit({ rand, pick, obj, cyl, rod, cluster, swags, face, frame, houses, chimneys }) {
  const { sin, cos, abs, PI: pi } = Math
  const signs = [-1, 1]
  const chalk = 0xffefd4, navy = 0x183e54, teal = 0x19838d, oak = 0x955432, clay = 0xbe5433
  function house(x, y, z, w, d, floors, a = 0, near = false, row = 0) {
    const wall = pick([0xfff9ea, 0xffefcc, 0xffd5a0, 0xfffefa, 0xffb997, 0xfffaf3, 0xffdfb4, 0xf4f8eb])
    const tint = pick([0x185a90, 0x17686c, 0x226a96, 0x638e7b, 0x22456e, 0x256877])
    const roof = pick([0xe47849, 0xbb4e32, 0xcc5330, 0xe68b50, 0x368592, 0x326d86])
    const step = 2.94 + rand() * 0.43,
      h = step * floors,
      peak = 1.22 + rand() * 0.85
    if(obj.detail){
      obj.house=obj.detail.group('house',x,y+h*.5,z)
      obj.house.windows=[]
      houses.open(obj.house)
    }
    const { block, p } = frame(x, y, z, a),
      style = pick([4, 5, 6, 7])
    // Connected houses have flush gables. Bits 8 and 16 mark shared walls.
    const trim = row ? 0.04 : 1
    const r = w / 2 + (row ? 0.03 : 0.32),
      l = d / 2 + 0.33
    block(0xbd9c7b, 0, -0.32, 0, w + 0.21 * trim, 0.66, d + 0.21)
    block(chalk, 0, 0.2, 0, w + 0.13 * trim, 0.36, d + 0.13)
    block(chalk, 0, h - 0.19, 0, w + 0.28 * trim, 0.21, d + 0.28)
    block(0x644739, 0, h, 0, w + 0.61 * trim, 0.19, d + 0.62)
    character(x, y, z, a, w, d, h)
    if (Math.floor(abs(x + z)) % 6 === 1) {
      loggia(x, y, z, a, w, d, h)
    } else {
      // Hipped terracotta roof with field tiles and rounded cap courses.
      const ridge = row ? r : r - Math.min(r * 0.82, l * (rand() > 0.5 ? 0.78 : 0.34))
      if(obj.house) obj.house.roofShape={r,l,ridge,h,peak,p,roof}
      for (let s of signs) {
        const A = p(-s * r, h + 0.1, s * l),
          B = p(s * r, h + 0.1, s * l),
          C = p(s * ridge, h + peak, 0),
          D = p(-s * ridge, h + peak, 0)
        face(3, roof, A, B, C, D)
        face(row ? 0 : 3, row ? wall : roof, B, p(s * r, h + 0.1, -s * l), C, C)
        rod(B, C, 0.099, roof)
        rod(B, p(s * r, h + 0.1, -s * l), 0.086, roof)
        // A louvred attic light in the flush gable of a row house.
        if (row) {
          block(chalk, s * r, h + peak * 0.4, 0, 0.12, 0.62, 0.66)
          block(0x4a3a30, s * (r + 0.03), h + peak * 0.4, 0, 0.1, 0.42, 0.46)
          for (let k = -1; k < 2; k++) block(oak, s * (r + 0.06), h + peak * 0.4 + k * 0.13, 0, 0.1, 0.045, 0.46)
        }
        block(roof, 0, h + 0.1, s * l, 2 * r, 0.19, 0.19)
      }
      rod(p(-ridge, h + peak, 0), p(ridge, h + peak, 0), 0.147, roof)
      if (rand() < 0.76) {
        let u = pick(signs) * w * 0.285
        block(wall, u, h + peak * 0.65, -0.42, 0.67, peak + 1.2, 0.62)
        block(chalk, u, h + peak * 1.15 + 0.61, -0.42, 0.88, 0.17, 0.8)
        for (let k of signs) cyl(...p(u + 0.162 * k, h + peak * 1.15 + 0.86, -0.42), 0.124, 0.38, clay)
        chimneys?.push(p(u - 0.162, h + peak * 1.15 + 1.05, -0.42))
      }
    }
    for (let side = 0; side < 4; side++) {
      const b = side % 2 ? d : w,
        q = side % 2 ? w : d,
        angle = a + (side * pi) / 2
      const { panel, block: bar, p: pt } = frame(x + (sin(angle) * q) / 2, y, z + (cos(angle) * q) / 2, angle)
      const bays = Math.max(2, Math.floor(b / 2.26)),
        bw = b / bays
      const shared = row & (side === 1 ? 8 : side === 3 ? 16 : 0)
      const balcony = !shared && !(row && side) && (near || side === 0) && floors > 1 && rand() < 0.72
      panel(0, wall, 0, 0, 0, b, h, [0.75, 0.79, 1, 0.98])
      if (shared) continue
      for (let f = 0; f < floors; f++) {
        const level = f * step
        if (near && f > 0) bar(chalk, 0, level, 0, b, 0.09, 0.19)
        for (let k = 0; k < bays; k++) {
          let u = bw * (k + 0.5) - b / 2,
            door = !f && !side && k === Math.floor(bays / 2)
          let tall = door || (balcony && f === 1),
            v = level + (tall ? 0.1 : 0.74)
          let height = tall ? 2.53 : 1.79,
            width = door ? 1.61 : 1.21
          panel(
            door ? 8 + (style % 2) : style,
            pick([0xfffcef, 0xffefdb, 0xd9e1eb, 0xfff6dc]),
            u,
            v,
            0.022,
            width,
            height,
          )
          if(obj.house) obj.house.windows.push({pt,u,v,height,width,tint,door,arched:style%2})
          if (near || side === 0) {
            bar(chalk, u, v - 0.036, 0.1, width + 0.21, 0.142, 0.35)
            if (!door) {
              for (let s of signs) panel(10, tint, u + s * 0.818, v + 0.08, 0.048, 0.39, height - 0.13)
              if (near) bar(chalk, u, v + height, 0.086, width + 0.16, 0.11, 0.27)
            }
            if (door) {
              bar(tint, u, v + height + 0.08, 0.29, 1.92, 0.155, 0.84)
              bar(chalk, u, 0.06, 0.31, 1.73, 0.135, 0.62)
            }
          }
        }
        if (f === 1 && balcony) {
          bar(chalk, 0, level, 0.41, b - 0.48, 0.23, 0.92)
          for (let j = 0; j <= b * 3; j++)
            bar(navy, -b / 2 + 0.28 + ((b - 0.56) * j) / Math.floor(b * 3), level + 0.57, 0.79, 0.042, 0.92, 0.042)
          for (let dy of [0.22, 1.02]) bar(navy, 0, level + dy, 0.79, b - 0.43, 0.071, 0.089)
          for (let s of signs) {
            bar(navy, s * (b / 2 - 0.28), level + 1.02, 0.42, 0.071, 0.079, 0.82)
            bar(clay, s * (b * 0.28), level + 0.89, 0.88, 1.33, 0.26, 0.34)
            cluster(
              pick(['pink', 'pink', 'lemon']),
              ...pt(s * b * 0.28, level + 1.15, 1.02),
              2.18,
              1.5,
              angle,
              0.06 * s,
            )
          }
        }
      }
      if (near) {
        for (let s of signs)
          for (let f = 0; f < h - 0.6; f += 0.58)
            bar(0xead4af, s * (b * 0.5 - 0.16), f + 0.29, 0.015, f % 1.16 < 0.5 ? 0.33 : 0.49, 0.54, 0.095)
        bar(0x7d7458, b / 2 - 0.36, h * 0.5, 0.16, 0.08, h, 0.092)
        for (let k = 0; k < b; k += 0.55) bar(oak, k - b * 0.5 + 0.28, h - 0.19, 0.18, 0.13, 0.21, 0.42)
      }
    }
    if(obj.house) houses.close(obj.house)
    obj.house=null
    return h
  }
  // Variation in shutters, awnings and roof terraces gives each street a different skyline.
  function loggia(x, y, z, a, w, d, h) {
    const { block, p } = frame(x, y, z, a)
    block(chalk, 0, h + 0.18, 0, w + 0.44, 0.19, d + 0.53)
    block(0xe7a873, 0, h + 0.28, 0, w - 0.13, 0.046, d - 0.12)
    for (let k of signs) {
      block(chalk, 0, h + 0.52, k * d * 0.48, w + 0.27, 0.55, 0.21)
      block(0xbd794d, 0, h + 0.81, k * d * 0.48, w + 0.31, 0.061, 0.28)
      block(chalk, k * w * 0.48, h + 0.52, 0, 0.21, 0.55, d + 0.33)
      for (let j of signs) block(oak, k * w * 0.396, h + 1.63, j * d * 0.37, 0.139, 2.82, 0.14)
      block(oak, k * w * 0.395, h + 3.07, 0, 0.18, 0.17, d * 0.83)
    }
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) * d * 0.107
      block(i % 2 ? oak : 0xbb7948, 0, h + 3.17, u, w * 0.9, 0.112, 0.116)
      if (i < 8 && i > 0) {
        const k = i % 2 ? chalk : 0x469ba2
        face(
          14,
          k,
          p(-w * 0.412, h + 3.21, u),
          p(w * 0.412, h + 3.21, u),
          p(w * 0.412, h + 3.21, u + d * 0.107),
          p(-w * 0.412, h + 3.21, u + d * 0.107),
        )
      }
    }
    for (let j of signs) cluster('pink', ...p(-w * 0.372, h + 3.08, j * d * 0.36), 3.31, 2.49, a, 0.04)
    for (let j = 0; j < 3; j++)
      cluster(j % 2 ? 'grove' : 'pink', ...p((j - 1) * w * 0.32, h + 0.87, 0.51 * d), 2.48, 1.95, a, 0)
  }
  function character(x, y, z, a, w, d, h) {
    const { p, block } = frame(x, y, z, a)
    const k = Math.floor(abs(x * 3 + z * 0.2)) % 7
    if (k === 1 || k === 4 || k === 0) {
      const t = k === 0 ? 0x284e96 : k === 4 ? 0xc74034 : 0x287f86
      for (let j = 0; j < 11; j++) {
        let u = (j - 5) * w * 0.071
        let left = u - w * 0.03555,
          right = u + w * 0.03555
        let c = j % 2 ? chalk : t
        face(
          14,
          c,
          p(left, 2.47, d * 0.5 + 1.27),
          p(right, 2.47, d * 0.5 + 1.27),
          p(right, 2.99, d * 0.5),
          p(left, 2.99, d * 0.5),
        )
        block(c, u, 2.37, d * 0.5 + 1.27, w * 0.071, 0.23, 0.04)
      }
      for (let s of signs) rod(p(s * w * 0.38, 2.44, d * 0.5 + 1.24), p(s * w * 0.38, 1.91, d * 0.5), 0.031, navy)
    }
    if (k === 3 || k === 5 || k === 6) {
      let u = k === 3 ? -w * 0.43 : w * 0.43
      const root = p(u, 0.24, d * 0.5 + 0.36)
      rod(root, p(u, h * 0.81, d * 0.5 + 0.24), 0.094, oak)
      for (let i = 0; i < 10; i++) {
        const offset = 0.25 * sin(i * 2.32)
        cluster(
          i % 3 ? 'pink' : 'grove',
          ...p(u + offset, h * (0.22 + 0.075 * i), d * 0.5 + 0.36),
          1.65,
          2.17,
          a + offset,
          0.14 * i,
        )
      }
      for (let i = 0; i < 5; i++)
        cluster('pink', ...p(u - i * u * 0.31, h - 0.51, d * 0.5 + 0.38), 1.91, 1.42, a, 0.15)
    }
    if (k % 3 === 0) {
      for (let s of signs) block(0x865936, s * w * 0.43, h - 0.67, d * 0.5 + 0.56, 0.093, 0.092, 1.33)
      for (let j = 0; j < 8; j++) {
        const u = w * (j - 3.5) * 0.104,
          v = 1 - (u * u) / (w * w * 0.21)
        const t = [chalk, 0xe6a03e, 0x376b94, chalk, 0xd76042, teal][j % 6]
        if (j === 1 || j === 5) continue
        const size = j % 2 ? 0.39 : 0.62
        block(t, u, h - 0.67 - 0.45 * v - size * 0.48, d * 0.5 + 1.12, w * 0.078, size, 0.037)
      }
      swags(p(-w * 0.43, h - 0.67, d * 0.5 + 1.12), p(w * 0.43, h - 0.67, d * 0.5 + 1.12), 0.45, 12, false)
    }
  }
  return house
}
