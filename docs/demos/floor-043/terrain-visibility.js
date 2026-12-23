import * as T from '../floor-041/three.module.min.js';

// 依索引順序把三角形分段。每段保留所有原頂點及法線，並把邊界外推，
// 相機轉動時僅上傳可見集合改變的地塊。這些地表只接收陰影。
function ranges(source, position) {
  const list = [];
  const v = new T.Vector3();
  for (let begin = 0; begin < source.length; begin += 384) {
    const end = Math.min(source.length, begin + 384);
    const box = new T.Box3();
    for (let j = begin; j < end; j++) box.expandByPoint(v.fromBufferAttribute(position, source[j]));
    list.push({ box: box.expandByScalar(12), begin, end, visible: false });
  }
  return list;
}

export function terrainVisibility() {
  const frustum = new T.Frustum(),
    vp = new T.Matrix4(),
    local = new T.Matrix4(),
    prev = new T.Matrix4();
  const cache = new WeakMap();
  return (terrain, camera, replace) => {
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!replace && prev.equals(vp)) return;
    prev.copy(vp);
    for (const [mesh] of terrain) {
      const { geometry, userData } = mesh;
      if (!userData.buffer) {
        const index = userData.full;
        userData.buffer = new T.BufferAttribute(new index.array.constructor(index.count), 1).setUsage(
          T.DynamicDrawUsage,
        );
        geometry.setIndex(userData.buffer);
      }
      const source = userData.source.array;
      if (!cache.has(source)) cache.set(source, ranges(source, geometry.attributes.position));
      const parts = cache.get(source);
      mesh.updateWorldMatrix(true, false);
      frustum.setFromProjectionMatrix(local.multiplyMatrices(vp, mesh.matrixWorld));
      let changed = replace;
      for (const part of parts) {
        const visible = frustum.intersectsBox(part.box);
        if (visible !== part.visible) {
          changed = true;
          part.visible = visible;
        }
      }
      if (!changed) continue;
      const buffer = userData.buffer;
      let used = 0,
        start = -1,
        end = 0;
      function flush() {
        if (start < 0) return;
        buffer.array.set(source.subarray(start, end), used);
        used += end - start;
        start = -1;
      }
      for (const part of parts) {
        if (part.visible) {
          if (start < 0) start = part.begin;
          end = part.end;
        } else flush();
      }
      flush();
      mesh.visible = used > 0;
      geometry.setDrawRange(0, used);
      if (used) {
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, used);
        buffer.needsUpdate = true;
      }
    }
  };
}
