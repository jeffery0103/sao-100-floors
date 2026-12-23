// 3D Worley-Perlin FBM 體積雲雜訊（原本在 sky.js 的 buildCloud3DNoiseTexture，計算原樣搬來）。
// 只做計算、不碰 three，主執行緒和 Worker 都能 import。
export function cloudNoiseData(size = 64) {
  const data = new Uint8Array(size * size * size * 4);
  const hash3 = (ix, iy, iz, period) => {
    const x = ((ix % period) + period) % period;
    const y = ((iy % period) + period) % period;
    const z = ((iz % period) + period) % period;
    let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  };
  const vnoise3 = (px, py, pz, period) => {
    const fx = px * period, fy = py * period, fz = pz * period;
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    const tx = fx - ix, ty = fy - iy, tz = fz - iz;
    const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty), uz = tz * tz * (3 - 2 * tz);
    const c000 = hash3(ix, iy, iz, period), c100 = hash3(ix + 1, iy, iz, period);
    const c010 = hash3(ix, iy + 1, iz, period), c110 = hash3(ix + 1, iy + 1, iz, period);
    const c001 = hash3(ix, iy, iz + 1, period), c101 = hash3(ix + 1, iy, iz + 1, period);
    const c011 = hash3(ix, iy + 1, iz + 1, period), c111 = hash3(ix + 1, iy + 1, iz + 1, period);
    const x00 = c000 + (c100 - c000) * ux, x10 = c010 + (c110 - c010) * ux;
    const x01 = c001 + (c101 - c001) * ux, x11 = c011 + (c111 - c011) * ux;
    const y0 = x00 + (x10 - x00) * uy, y1 = x01 + (x11 - x01) * uy;
    return y0 + (y1 - y0) * uz;
  };
  const worley3 = (px, py, pz, cells) => {
    const fx = px * cells, fy = py * cells, fz = pz * cells;
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    let minD2 = 9.0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = ix + dx, cy = iy + dy, cz = iz + dz;
          const jx = cx + hash3(cx, cy, cz, cells);
          const jy = cy + hash3(cx + 17, cy + 31, cz + 47, cells);
          const jz = cz + hash3(cx + 59, cy + 71, cz + 83, cells);
          const ddx = fx - jx, ddy = fy - jy, ddz = fz - jz;
          const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
          if (d2 < minD2) minD2 = d2;
        }
      }
    }
    return 1.0 - Math.min(1.0, Math.sqrt(minD2));
  };
  let ptr = 0;
  for (let z = 0; z < size; z++) {
    const pz = z / size;
    for (let y = 0; y < size; y++) {
      const py = y / size;
      for (let x = 0; x < size; x++) {
        const px = x / size;
        const pFbm = 0.625 * vnoise3(px, py, pz, 4) + 0.25 * vnoise3(px, py, pz, 8) + 0.125 * vnoise3(px, py, pz, 16);
        const w1 = worley3(px, py, pz, 4);
        const w2 = worley3(px, py, pz, 8);
        const w3 = worley3(px, py, pz, 16);
        const base = Math.max(0, Math.min(1, pFbm * 0.65 + w1 * 0.35));
        data[ptr++] = Math.round(base * 255);
        data[ptr++] = Math.round(w2 * 255);
        data[ptr++] = Math.round(w3 * 255);
        data[ptr++] = 255;
      }
    }
  }
  return data;
}
