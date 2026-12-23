// Quest-target glow: thin wrapper over the shared outline (docs/shared/outline/outline.js).
// Floor-specific rules kept here: one target shown at a time (the old one fades out fully before the next fades in,
// so two groups never draw together), at most 4 hull meshes per target across all its roots, a fixed 4 px warm line
// that does not thin or cull with distance, and pausing hides it at once.
import * as T from 'three';
import { createOutline as sharedOutline } from '../../shared/outline/outline.js';
import { approach } from '../../shared/outline/outline-core.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// The shared hull draws `width` in CSS px (fixed in PR #744).
const LOOK = {color:0xffc47d, width:4}, PER_TARGET = 4, RATE = 7;
// Width stays the same at every distance, so the camera position is never needed.
const anywhere = {position:new T.Vector3()};

// Props are flat-shaded: split normals at hard edges push the hull apart there, so most of the ring is hidden
// behind the prop and only rope and rim edges show. Each hull gets its own welded copy with smooth normals, so it
// grows evenly all round. Same mesh count, same draw calls; skinned or morphed meshes keep the shared geometry.
function weld(root, made) {
  root.traverse(hull => {
    // The lake is a transparent surface sorted with the hulls; drawn after it, the ring is no longer washed out
    // wherever water lies behind the target.
    if (hull.userData.sharedOutline) hull.renderOrder = 1;
    if (!hull.userData.sharedOutline || hull.userData.welded || hull.isSkinnedMesh || hull.geometry.morphAttributes.position) return;
    const flat = new T.BufferGeometry();
    flat.setAttribute('position', hull.geometry.attributes.position);
    if (hull.geometry.index) flat.setIndex(hull.geometry.index);
    const smooth = mergeVertices(flat, 1e-3);
    smooth.computeVertexNormals();
    hull.geometry = smooth;
    made.push(smooth);
    hull.userData.welded = true;
  });
}

export function createOutline(targets) {
  const groups = {}, welded = [];
  for (const [id, roots] of Object.entries(targets)) {
    let left = PER_TARGET;
    groups[id] = [];
    for (const root of roots) {
      let meshes = 0;
      root.traverse(o => { if (o.isMesh) meshes++; });
      const take = Math.min(meshes, left);
      if (!take) continue;
      left -= take;
      const one = sharedOutline(T, {maxMeshes:take, near:Infinity, far:Infinity, cull:Infinity, rate:RATE});
      one.add(id, root, {...LOOK, on:false});
      weld(root, welded);
      groups[id].push(one);
    }
  }
  let current, alpha = 0;
  return {
    update(id, dt, paused) {
      if (!alpha) current = id;
      alpha = paused ? 0 : approach(alpha, !!id && current === id, dt, RATE);
      for (const key in groups) for (const one of groups[key]) {
        one.show(key, !paused && !!id && key === current && current === id);
        one.update(paused ? 1 : dt, anywhere, innerWidth, innerHeight);
      }
    },
    drawCalls() {
      let n = 0;
      for (const key in groups) for (const one of groups[key]) n += one.drawCalls();
      return n;
    },
    dispose() {
      for (const key in groups) for (const one of groups[key]) one.dispose();
      for (const geometry of welded) geometry.dispose();
    }
  };
}
