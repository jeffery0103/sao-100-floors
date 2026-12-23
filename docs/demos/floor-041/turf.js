// The drawing fills its lawns with flat greens that meet along straight lines.
// Average the greens over a few metres, so one lawn passes into the next.
// Each pixel keeps its own light and grain.
export function evenGrass(pixels, mask, crops, size, cell = 8, reach = 2) {
  const n = Math.ceil(size / cell), count = size * size, green = new Uint8Array(count)
  let sum = new Float32Array(n * n * 4)
  for (let j = 0, k = 0; j < size; j++) {
    const row = Math.floor(j / cell) * n
    for (let i = 0; i < size; i++, k++) {
      const q = 4 * k, g = pixels[q + 1]
      if (!mask[k] || crops[k] || g <= pixels[q] || g <= pixels[q + 2]) continue
      green[k] = 1
      const c = 4 * (row + (i / cell | 0))
      sum[c] += pixels[q]; sum[c + 1] += g; sum[c + 2] += pixels[q + 2]; sum[c + 3]++
    }
  }
  // Two box passes each way come close to a round falloff.
  for (const step of [1, n, 1, n]) {
    const next = new Float32Array(sum.length)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let d = -reach; d <= reach; d++) {
      const q = step === 1 ? i + d : j + d
      if (q < 0 || q >= n) continue
      const from = 4 * (j * n + i + d * step), to = 4 * (j * n + i)
      for (let b = 0; b < 4; b++) next[to + b] += sum[from + b]
    }
    sum = next
  }
  // The weights stay in the blend, so cells without grass count for nothing.
  for (let c = 0; c < sum.length; c += 4) if (sum[c + 3]) {
    sum[c] /= sum[c + 3]; sum[c + 1] /= sum[c + 3]; sum[c + 2] /= sum[c + 3]; sum[c + 3] = 1
  }
  const own = new Uint8Array(size)
  for (let j = 0, k = 0; j < size; j++) {
    const y = Math.min(n - 1.001, Math.max(0, (j + .5) / cell - .5)), v = Math.floor(y), t = y - v
    for (let i = 0; i < size; i++) own[i] = green[k + i] ? pixels[4 * (k + i) + 1] : 0
    for (let i = 0; i < size; i++, k++) {
      if (!green[k]) continue
      const x = Math.min(n - 1.001, Math.max(0, (i + .5) / cell - .5)), u = x | 0, s = x - u
      const a = 4 * (v * n + u), b = a + 4, c = a + 4 * n, d = c + 4
      const p = (1 - s) * (1 - t) * sum[a + 3], q = s * (1 - t) * sum[b + 3], r = (1 - s) * t * sum[c + 3], w = s * t * sum[d + 3]
      const total = p + q + r + w
      if (total < .01) continue
      // The grain is the pixel against its nearest neighbours along the row.
      let near = 0, found = 0
      for (let e = Math.max(0, i - 2); e <= i + 2 && e < size; e++) if (own[e]) { near += own[e]; found++ }
      const grain = own[i] * found / near / total, o = 4 * k
      pixels[o] = grain * (p * sum[a] + q * sum[b] + r * sum[c] + w * sum[d])
      pixels[o + 1] = grain * (p * sum[a + 1] + q * sum[b + 1] + r * sum[c + 1] + w * sum[d + 1])
      pixels[o + 2] = grain * (p * sum[a + 2] + q * sum[b + 2] + r * sum[c + 2] + w * sum[d + 2])
    }
  }
}
