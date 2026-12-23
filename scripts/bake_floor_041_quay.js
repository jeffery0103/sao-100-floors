// Offline only. Run python scripts/build_floor_041.py --quay.
// Each cell stores a linear diffuse albedo. Approximate the static blocks
// by their world bounds, ignoring the moving fleet, characters and plants.
export function bakeQuay(T, cube, blocks, sun) {
  const scale = 4, w = 80 * scale, h = 32 * scale, layers = 64
  const grid = new Uint32Array(w * h * layers)
  const address = (x, y, z) => x + w * (z + h * y)
  const unit = new T.Box3().setFromBufferAttribute(cube.attributes.position)
  const colours = [null]
  for (const [matrix, colour] of blocks) {
    const { min, max } = unit.clone().applyMatrix4(matrix)
    if (max.y < .12 || max.y - min.y < .09) continue
    const id = colours.push(colour) - 1
    for (let y = Math.max(0, Math.round(min.y * scale)); y < Math.min(layers, Math.round(max.y * scale)); y++)
      for (let z = Math.max(0, Math.round((min.z + 22) * scale)); z < Math.min(h, Math.round((max.z + 22) * scale)); z++)
        for (let x = Math.max(0, Math.round((min.x + 40) * scale)); x < Math.min(w, Math.round((max.x + 40) * scale)); x++)
          grid[address(x, y, z)] = id
  }
  const L = sun.position.clone().sub(sun.target.position).normalize()
  // Fibonacci sphere for the six cosine-weighted faces of each ambient cube.
  const rays = Array.from({ length: 256 }, (_, i) => {
    const y = (i + .5) / 128 - 1, r = Math.sqrt(1 - y * y), a = i * 2.399963
    return [r * Math.cos(a), y, r * Math.sin(a)]
  })
  function sunlit(x, y, z) {
    for (let t = .5; ; t += .5) {
      const i = x + L.x * t, j = y + L.y * t, k = z + L.z * t
      if (i < 0 || i >= w || j >= layers || k < 0 || k >= h) return true
      if (grid[address(i | 0, j | 0, k | 0)]) return false
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  // First 128 rows are the pavement. Ten 1 m probe layers follow,
  // each with +X,+Y,+Z above -X,-Y,-Z. Alpha encodes sky visibility.
  canvas.height = h + 10 * 64
  const ctx = canvas.getContext('2d'), pixels = ctx.createImageData(w, canvas.height)
  const stone = new T.Color(0xe3bf96)
  const sum = new Float64Array(6 * 5)
  function gather(x, y, z, floor) {
    sum.fill(0)
    for (const ray of rays) {
      const [dx, dy, dz] = ray
      if (floor && dy < 0) continue
      let i = x, j = y, k = z
      let hit, cosine
      for (let step = 0; step < 96; step++) {
        const a = i + dx * .5, b = j + dy * .5, c = k + dz * .5
        if (a < 0 || a >= w || b >= layers || c < 0 || c >= h) break
        if (b < 0) {
          hit = stone
          cosine = L.y
          break
        }
        const id = grid[address(a | 0, b | 0, c | 0)]
        if (id) {
          hit = colours[id]
          cosine = (a | 0) !== (i | 0) ? -Math.sign(dx) * L.x :
            (c | 0) !== (k | 0) ? -Math.sign(dz) * L.z : -L.y
          break
        }
        i = a; j = b; k = c
      }
      const direct = hit && cosine > 0 && sunlit(i, j, k) ? cosine * sun.intensity / Math.PI : 0
      // Approximate diffuse skylight on the reflector, in addition to direct sun.
      const sky = hit === stone ? .24 : .12
      for (let axis = 0; axis < 3; axis++) {
        const weight = Math.abs(ray[axis]), n = 5 * (axis + (ray[axis] < 0 ? 3 : 0))
        if (hit) {
          sum[n] += weight * hit.r * (direct * sun.color.r + sky * .72)
          sum[n+1] += weight * hit.g * (direct * sun.color.g + sky * .87)
          sum[n+2] += weight * hit.b * (direct * sun.color.b + sky)
        } else if (dy > 0) sum[n+3] += weight
        sum[n+4] += weight
      }
    }
  }
  function write(x, z, face) {
    const n = face * 5, s = 255 / sum[n+4]
    pixels.data.set([s * sum[n], s * sum[n+1], s * sum[n+2], 64 + 191 * sum[n+3] / sum[n+4]], (z * w + x) * 4)
  }
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    gather(x + .5, .1, z + .5, true)
    write(x, z, 1)
  }
  for (let y = 0; y < 10; y++) for (let z = 0; z < 32; z++) for (let x = 0; x < 80; x++) {
    const i = 4*x+2, j = 4*y+2, k = 4*z+2
    if (grid[address(i, j, k)]) continue
    gather(i, j, k, false)
    for (let f = 0; f < 6; f++) write(x + 80*(f%3), h + 64*y + (f >= 3 ? 32 : 0) + z, f)
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas
}
