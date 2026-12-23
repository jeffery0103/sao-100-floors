// A spatial index over the big static solid meshes (the town's one invisible shell), so the camera and sight rays test a few
// triangles near the ray instead of all of them. The answer is the distance Raycaster.intersectObjects would give.
// Only double-sided meshes are taken; `covers(mesh)` tells which ones, the rest still go through a Raycaster. No DOM here.
const DOUBLE_SIDED = 2; // three's DoubleSide

export function createSolidGrid(meshes, cell = 4) {
  const taken = new Set(), out = [], cells = new Map();
  for (const mesh of meshes) {
    const geometry = mesh.geometry, position = geometry?.attributes?.position;
    if (!mesh.isMesh || !position || mesh.material?.side !== DOUBLE_SIDED || Array.isArray(mesh.material)) continue;
    mesh.updateWorldMatrix(true,false);
    const m = mesh.matrixWorld.elements, index = geometry.index, count = index ? index.count : position.count;
    const point = i => {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      out.push(m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]);
    };
    for (let i = 0; i+2 < count; i += 3) for (let k = 0; k < 3; k++) point(index ? index.getX(i+k) : i+k);
    taken.add(mesh);
  }
  const v = Float32Array.from(out), total = v.length/9, stamp = new Int32Array(total);
  const key = (ix, iz) => (ix+32768)*65536+(iz+32768);
  for (let t = 0; t < total; t++) {
    const o = t*9;
    const x0 = Math.min(v[o],v[o+3],v[o+6]), x1 = Math.max(v[o],v[o+3],v[o+6]), z0 = Math.min(v[o+2],v[o+5],v[o+8]), z1 = Math.max(v[o+2],v[o+5],v[o+8]);
    for (let ix = Math.floor(x0/cell); ix <= Math.floor(x1/cell); ix++) {
      for (let iz = Math.floor(z0/cell); iz <= Math.floor(z1/cell); iz++) {
        const k = key(ix,iz);
        let list = cells.get(k);
        if (!list) cells.set(k,list = []);
        list.push(t);
      }
    }
  }
  let query = 0;

  // `dx, dy, dz` is a unit direction. The nearest hit within `far`, or Infinity.
  function cast(ox, oy, oz, dx, dy, dz, far) {
    query++;
    const ex = ox+dx*far, ez = oz+dz*far;
    let best = Infinity;
    for (let ix = Math.floor(Math.min(ox,ex)/cell); ix <= Math.floor(Math.max(ox,ex)/cell); ix++) {
      for (let iz = Math.floor(Math.min(oz,ez)/cell); iz <= Math.floor(Math.max(oz,ez)/cell); iz++) {
        const list = cells.get(key(ix,iz));
        if (!list) continue;
        for (const t of list) {
          if (stamp[t] === query) continue;
          stamp[t] = query;
          const o = t*9, ax = v[o], ay = v[o+1], az = v[o+2];
          const e1x = v[o+3]-ax, e1y = v[o+4]-ay, e1z = v[o+5]-az, e2x = v[o+6]-ax, e2y = v[o+7]-ay, e2z = v[o+8]-az;
          const nx = e1y*e2z-e1z*e2y, ny = e1z*e2x-e1x*e2z, nz = e1x*e2y-e1y*e2x;
          let ddn = dx*nx+dy*ny+dz*nz, sign;
          if (ddn > 0) sign = 1;
          else if (ddn < 0) { sign = -1; ddn = -ddn; } else continue;
          const px = ox-ax, py = oy-ay, pz = oz-az;
          const qx = py*e2z-pz*e2y, qy = pz*e2x-px*e2z, qz = px*e2y-py*e2x; // diff x edge2
          const u = sign*(dx*qx+dy*qy+dz*qz);
          if (u < 0) continue;
          const w = sign*(dx*(e1y*pz-e1z*py)+dy*(e1z*px-e1x*pz)+dz*(e1x*py-e1y*px)); // dir . (edge1 x diff)
          if (w < 0 || u+w > ddn) continue;
          const qdn = -sign*(px*nx+py*ny+pz*nz);
          if (qdn < 0) continue;
          const d = qdn/ddn;
          if (d <= far && d < best) best = d;
        }
      }
    }
    return best;
  }

  return {cast, covers: mesh => taken.has(mesh), get triangles() { return total; }};
}
