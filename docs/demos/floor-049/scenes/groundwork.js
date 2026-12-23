// Owner: valley-floor builder. Scree off the road (README "暗夜交易道本身": rammed-earth road along the north wall, scree floor to the south).
// Rocks go through the shared batcher (instanced, chunked); only the chunks near the player draw. The stone flags of the three bays and the
// pebbles are painted in render/terrain.js's shader. Pure part (no THREE, no DOM): groundSites, selftest.js checks it.
import {rng} from './pillars.js';
import {roadsideSites, ROAD_HALF} from './roadside.js';

const ROCK = [0x55524c, 0x47464a, 0x62594c, 0x3d3f43];
const NEAR_STRIP = 60;     // scatter reaches this far from the road centre line
const SHOW_M = 140;        // rubble further out is lost in the fog and the dark

/** Pure and deterministic. Rocks (x, z, radius, tone, yaw) off the road, clear of stones, props, bays and pillar feet. */
export function groundSites(T, spec){
  const r = rng(4950), E = T.walkEnd(spec), sites = roadsideSites(T, spec), stones = T.stoneSites(spec), bays = T.laybySites(spec);
  const clear = (x, z) => stones.every(s => Math.hypot(s.x - x, s.z - z) > 3) && sites.rects.every(q => x < q.x0 - 1.2 || x > q.x1 + 1.2 || z < q.z0 - 1.2 || z > q.z1 + 1.2)
    && bays.every(b => Math.abs(b.x - x) > b.length / 2 + 4 || z - T.roadZ(x) < 0 || z - T.roadZ(x) > ROAD_HALF + b.extra + 3);
  const pad = T.pillarSites(spec).map(p => ({x: p.x, z: p.z, r: p.radius + 6}));
  const rocks = [];
  for (let x = 2; x < E; x += 3.2 + r() * 3.4){
    const n = 1 + (r() * 3 | 0);
    for (let k = 0; k < n; k++){
      const side = r() < 0.8 ? 1 : -1, d = side > 0 ? ROAD_HALF + 0.9 + Math.pow(r(), 2) * NEAR_STRIP : -(ROAD_HALF + 0.5 + r() * 2);   // dense by the shoulder, thinning outward; the north side is a 3 m strip
      const z = T.roadZ(x) + d, rad = 0.18 + Math.pow(r(), 3) * 0.9;
      if (clear(x, z) && pad.every(p => Math.hypot(x - p.x, z - p.z) > p.r)) rocks.push({x, z, radius: rad, tone: (r() * ROCK.length) | 0, yaw: r() * 6.28});
    }
  }
  return {rocks};
}

/** Build the rocks. ctx = scene context. Returns {sites, update(t, px, pz)}. */
export function buildGroundwork(ctx){
  const {THREE, group, batcher: B, terrain: T, spec} = ctx, sites = groundSites(T, spec);
  for (const q of sites.rocks) B.rock(ROCK[q.tone], q.x, T.surfaceY(q.x, q.z, spec) + q.radius * 0.25, q.z, q.radius, q.yaw);
  const meshes = B.flush(group, new THREE.MeshLambertMaterial(), {chunk: 48, castShadow: false, receiveShadow: false});
  return {sites, update(t, px, pz){
    for (const m of meshes){ const c = m.boundingSphere.center; m.visible = Math.hypot(c.x - px, c.z - pz) < SHOW_M + m.boundingSphere.radius; }
  }};
}
