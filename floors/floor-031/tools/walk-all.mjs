/** Walk everywhere a person can get from `start` ({ x, y, z }). Returns been(x, z, reach = 1.2): did they come within `reach` metres? */
export function walkAll(ground, start, step = 0.25) {
  const { x0, z0, nx, nz, cell } = ground.grid; const w = Math.ceil((nx * cell) / step); const h = Math.ceil((nz * cell) / step);
  const seen = new Uint8Array(w * h); 
  const key = (x, z) => { const i = Math.floor((x - x0) / step); const j = Math.floor((z - z0) / step); return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i; };
  let queue = [start]; seen[key(start.x, start.z)] = 1;
  while (queue.length) {
    const later = [];
    for (const p of queue) for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      if (seen[key(p.x + dx, p.z + dz)]) continue;
      const to = { x: p.x, y: p.y, z: p.z }; ground.move(to, dx, dz); const k = key(to.x, to.z);
      if (k < 0 || seen[k]) continue;
      seen[k] = 1; later.push(to);
    }
    queue = later;
  }
  return (x, z, reach = 1.2) => {
    for (let a = -reach; a <= reach; a += step) for (let b = -reach; b <= reach; b += step) if (Math.hypot(a, b) <= reach && seen[key(x + a, z + b)]) return true;
    return false;
  };
}
