// Node-side reader for data/height.bin (after gunzip). Same decoding as heightField() in src/assets.mjs.
export function heightAt({ n, cell, origin, base, step }, d) {
  const L = n * n, H = new Float32Array(L); let c = 0;
  for (let j = 0; j < n; j++) { let p1 = 0, p2 = 0; for (let i = 0; i < n; i++, c++) { const z = d[c] | d[L + c] << 8, e = (z >>> 1) ^ -(z & 1), v = ((i < 2 ? p1 : 2 * p1 - p2) + e) & 65535; H[c] = base + v * step; p2 = p1; p1 = v; } }
  const clamp = v => Math.min(n - 1.001, Math.max(0, v));
  return (x, z) => { const fx = clamp((x - origin) / cell), fz = clamp((z - origin) / cell), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v; };
}
