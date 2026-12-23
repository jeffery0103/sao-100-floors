import * as T from './three.module.min.js'

// Metres to the nearest road, bank and courtyard edge, baked from the plan by
// build_floor_041.py. Negative distances lie inside. Colours alone cannot hold
// an edge finer than one raster cell, so the shader draws every kerb from here.
const size = 960

export async function groundLines() {
  const response = await fetch(new URL('./assets/ground-lines.webp', import.meta.url))
  if (!response.ok) throw Error('Missing ground lines')
  const bitmap = await createImageBitmap(await response.blob(), {premultiplyAlpha: 'none', colorSpaceConversion: 'none'})
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', {willReadFrequently: true})
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const {data} = ctx.getImageData(0, 0, size, size)
  const texture = new T.DataTexture(new Uint8Array(data.buffer), size, size)
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  const sample = channel => (x, z) => {
    const u = Math.min(size - 1.001, Math.max(0, (x + 240) * 2 - .5)), v = Math.min(size - 1.001, Math.max(0, (z + 220) * 2 - .5))
    const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = 4 * (j * size + i) + channel
    const top = data[k] + (data[k + 4] - data[k]) * s
    const low = data[k + 4 * size] + (data[k + 4 * size + 4] - data[k + 4 * size]) * s
    return (top + (low - top) * t - 128) / 24
  }
  // Fill a square raster of the same ground in one pass. Per-cell sampling
  // would cost several times as much for the 3.7 million cells of the plan.
  function raster(channel, cells) {
    const out = new Float32Array(cells * cells), left = new Int32Array(cells), mix = new Float32Array(cells)
    for (let i = 0; i < cells; i++) {
      const u = Math.min(size - 1.001, Math.max(0, (i + .5) * size / cells - .5))
      left[i] = Math.floor(u)
      mix[i] = u - left[i]
    }
    for (let j = 0; j < cells; j++) {
      const row = 4 * size * left[j], t = mix[j]
      for (let i = 0; i < cells; i++) {
        const k = row + 4 * left[i] + channel, s = mix[i]
        const top = data[k] + (data[k + 4] - data[k]) * s, m = k + 4 * size
        out[j * cells + i] = (top + (data[m] + (data[m + 4] - data[m]) * s - top) * t - 128) / 24
      }
    }
    return out
  }
  return {texture, raster, road: sample(0), water: sample(1), court: sample(2)}
}
