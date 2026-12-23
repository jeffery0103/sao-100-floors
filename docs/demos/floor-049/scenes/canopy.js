// The dome's underside (floor 50's belly): the artificial star curtain that lights at full night. environment.yaml full_night: "人工星幕亮起，色溫冷但照度極低——
// 它照不亮任何東西，只讓輪廓浮出來"; the ceiling is SKY_CEIL_M above the valley floor (pillars.js). The pillars, night beam and the sky fade need no
// new code: pillars.js already runs the shafts to SKY_CEIL_M under its fog-capped material, and the beam trusses are valley3d's own.
import {SKY_CEIL_M} from './pillars.js';

export const STAR_COUNT = 1400;   // stage choice: the setting gives no count

/** Star positions (x,y,z flat array) scattered over the terrain rectangle at the ceiling height. Pure, so selftest can run it. */
export function starPositions(T, spec, rand, n = STAR_COUNT){
  const b = T.terrainBounds(spec), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([b.x0 + rand() * (b.x1 - b.x0), SKY_CEIL_M, b.z0 + rand() * (b.z1 - b.z0)], i * 3);
  return p;
}

/** How lit the curtain is for a day-cycle look L: 1 at full night (lum 0.012), 0 once dusk light (lum >= 0.1) is back. */
export const starLevel = L => Math.max(0, Math.min(1, (0.1 - L.lum) / 0.08));

export function buildCanopy(ctx, rand){
  const {THREE, group, terrain: T, spec} = ctx, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(starPositions(T, spec, rand), 3));
  // cold white at the night's own kelvin (5400-5800 K, environment.yaml), fog off: nothing between you and the dome is thick enough to matter at 840 m
  const mat = new THREE.PointsMaterial({size: 5, color: 0xdfe8ff, transparent: true, opacity: 0, depthWrite: false, fog: false});
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = -1; group.add(pts);
  return {update(L){ mat.opacity = 0.85 * starLevel(L); pts.visible = mat.opacity > 0.01; }};
}
