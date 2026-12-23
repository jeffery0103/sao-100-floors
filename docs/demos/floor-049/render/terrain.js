// Floor 049 terrain. The height functions are pure (no THREE) so selftest can run them headless.
//
// Coordinates, one unit = one metre:
//   x  metres WEST of stone 1 (the east end, cargo ramp side). Stone n sits at x = (n-1) * stoneGapM,
//      the last stone at x = spec.stoneGapM * (spec.stones - 1) = the west gate. This equals player.metres.
//   z  north is -z, south is +z.
//   y  up; valley floor is 0, ridge crest is depth (480 m, environment.yaml "ridge_crest").
//
// Layout (README "暗夜交易道本身", "白燈窪", "夜梁下"):
//   the 11 m rammed-earth road runs along the NORTH wall foot; the wide floor south of it is scree and open ground.
//   Four 46 m pillars stand at the corners of a rectangle inside stones 4-5 and ring the Whitelamp Hollow settlement.
//
// Why the terrain does not take the noise texture: its detail comes from the pure hash noise below, so the
// mesh vertices and valleyHeight()/surfaceY()/blocked() agree exactly. The texture only dresses the surface in
// the material's shader, which is made separately by makeValleyMaterial.
//
// Fields read from spec: stoneGapM, stones. Optional: depthM (480), seed (49), walkSlope (1.0),
// layby [x...] (centres of the three passing bays), platforms [{x0,x1,z0,z1,y, y1?}] (walkable decks;
// y1 makes a ramp along x), blockers [{x0,x1,z0,z1}], pillars [{x,z,radius?}].

const DEPTH_M = 480 // environment.yaml vertical_bands: ridge_crest elevation_m_above_valley
const MID_SLOPE_M = 190 // vertical_bands: mid_slope (north-side shelf, lamp-register station)
const FLOOR_N = 42 // z of the north wall foot is -FLOOR_N
const FLOOR_S = 290 // z of the south wall foot (open scree floor between)
const ROAD_W = 11 // README: road is 11 m wide
const ROAD_GAP = 3 // road edge to wall foot
const RAMP_LEN = 900 // east cargo ramp, rises from stone 1 outwards to ridge height
const GATE_W = 140 // README: valley is only 140 m wide at the west end
const GATE_C = 28 // gate centre z: spans -42..98, so the north-wall road runs through it
const NORTH_RUN = 430
const SOUTH_RUN = 330
const STONE_OFFSET = ROAD_W / 2 + 1.5 // stones stand on the road's south shoulder

/** Structure heights from README, for the valley-floor builder: do not re-invent these downstream. */
export const STRUCTURE = {
  nightBeamY: 300, // 夜梁 lower edge above the floor
  nightBeamWidth: 28,
  lowBraceY: 40, // 低層斜撐: spider nest where it meets the pillar foot
  ladderCutY: 6, // 檢修梯 sawn off this high above the ground
  pillarDiameter: 46,
  rivetDiameter: 1.9,
}

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t)
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// Deterministic lattice value noise, 0..1.
function hash(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function vnoise(x, z, seed) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const u = fx * fx * (3 - 2 * fx)
  const v = fz * fz * (3 - 2 * fz)
  const a = hash(ix, iz, seed)
  const b = hash(ix + 1, iz, seed)
  const c = hash(ix, iz + 1, seed)
  const d = hash(ix + 1, iz + 1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function fbm(x, z, seed, octaves = 4) {
  let sum = 0
  let amp = 0.5
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * vnoise(x, z, seed + i)
    norm += amp
    x *= 2.03
    z *= 2.03
    amp *= 0.5
  }
  return sum / norm
}

const seedOf = (spec) => spec.seed ?? 49
const depthOf = (spec) => spec.depthM ?? DEPTH_M

/** Length of the road between stone 1 and the last stone: stoneGapM x (stones - 1) = 2800 m for the repo values. */
export const valleyLength = (spec) => spec.stoneGapM * (spec.stones - 1)

const PASS_GAP = 260 // from the last stone to the pass tower's front face: the valley closes up to it
const TOWER_D = 50 // the tower's depth along the road
const TOWER_STOP = 12 // the walkable road ends this far short of the front face

/** The pass tower across the west gate: x of its front face and of its centre, and its depth. The road past the last stone runs up to it. */
export function towerSite(spec) {
  const face = valleyLength(spec) + PASS_GAP
  return { face, gx: face + TOWER_D / 2, gd: TOWER_D }
}

/** Furthest x anyone can stand on: just short of the tower's front face (the caravans' route ends here too). */
export const walkEnd = (spec) => towerSite(spec).face - TOWER_STOP

/** Road centre line z: hugs the north wall foot with a slight wobble. */
export function roadZ(x) {
  return -(FLOOR_N - ROAD_GAP - ROAD_W / 2) + 1.4 * Math.sin(x / 90)
}

/** Three passing bays (避讓台): road widened on its south side. Positions are mine, README only says "three". */
export function laybySites(spec) {
  const xs = spec.layby ?? [700, 1850, 2500]
  return xs.map((x) => ({ x, length: 40, extra: 7 }))
}
function laybyExtra(x, spec) {
  let e = 0
  for (const l of laybySites(spec)) e = Math.max(e, l.extra * (1 - smoothstep(l.length / 2 - 6, l.length / 2 + 6, Math.abs(x - l.x))))
  return e
}
// Distance-based road mask 0..1 at (x, z): full on the road and its bays, fading over `fade` metres.
function roadMask(x, z, spec, fade) {
  const d = z - roadZ(x)
  const out = d < 0 ? -d - ROAD_W / 2 : d - ROAD_W / 2 - laybyExtra(x, spec)
  return 1 - smoothstep(0, fade, out)
}

/** World rectangle the terrain mesh covers. */
export function terrainBounds(spec) {
  return { x0: -RAMP_LEN - 100, x1: valleyLength(spec) + 450, z0: -(FLOOR_N + NORTH_RUN + 260), z1: FLOOR_S + SOUTH_RUN + 260 }
}

// Wall height as a fraction of depth. North has a shelf at the mid-slope band; south is one steep face
// (the west-cliff scree slope, friction 0.34, is on this side).
function wallProfile(z) {
  if (z >= -FLOOR_N && z <= FLOOR_S) return 0
  if (z < 0) {
    const u = (-z - FLOOR_N) / NORTH_RUN
    return smoothstep(0, 0.4, u) * (MID_SLOPE_M / DEPTH_M) + smoothstep(0.55, 1, u) * (1 - MID_SLOPE_M / DEPTH_M)
  }
  return Math.pow(smoothstep(0, 1, (z - FLOOR_S) / SOUTH_RUN), 0.85)
}

// Pillar centres: x at 1/8 inside stones 4 and 5, z from just off the road side to near the south wall foot.
function pillarCorners(spec) {
  if (spec.pillars) return spec.pillars
  const xe = 3.125 * spec.stoneGapM
  const xw = 3.875 * spec.stoneGapM
  return [{ x: xe, z: 8 }, { x: xw, z: 8 }, { x: xw, z: 248 }, { x: xe, z: 248 }]
}

/**
 * The four 46 m pillars at the corners of a rectangle inside stones 4-5 (x 1200..1600 for the repo values):
 * the settlement sits between them. Order: east-north, west-north, west-south, east-south.
 * footY is the ground height at the foot; heights of the beam, brace and ladder cut are in STRUCTURE.
 * Pillar edges stay at least 9 m clear of the road. spec.pillars overrides the whole list.
 */
export function pillarSites(spec) {
  const r = STRUCTURE.pillarDiameter / 2
  const list = pillarCorners(spec)
  return list.map((p) => ({ x: p.x, z: p.z, radius: p.radius ?? r, footY: valleyHeight(p.x, p.z, spec) }))
}

// 0..1, 1 inside the rectangle the four pillars ring (the settlement flat), used to level the floor there.
function settlementMask(x, z, spec) {
  const ps = pillarCorners(spec)
  const xs = ps.map((p) => p.x)
  const zs = ps.map((p) => p.z)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2
  const hx = (Math.max(...xs) - Math.min(...xs)) / 2
  const hz = (Math.max(...zs) - Math.min(...zs)) / 2
  return 1 - smoothstep(0, 30, Math.max(Math.abs(x - cx) - hx, Math.abs(z - cz) - hz))
}

/**
 * Terrain height in metres at (x, z). Pure and deterministic.
 * detail=false leaves out the fbm noise (scree lumps, crag roughness, terrace steps), leaving only the
 * landform; blocked() takes its slope from that, so the walkable edge is a clean line, not a noisy band.
 */
export function valleyHeight(x, z, spec, detail = true) {
  const seed = seedOf(spec)
  const depth = depthOf(spec)
  const prof = wallProfile(z)
  const road = roadMask(x, z, spec, 6)
  const flat = Math.max(road, settlementMask(x, z, spec))

  // Floor: gentle swell; the road and the settlement are levelled; scree lumps grow toward the south wall.
  const swell = 2.2 * Math.sin(x / 260) + 1.4 * Math.sin(x / 71 + 2)
  const scree = detail ? (1.6 + 2.6 * smoothstep(60, FLOOR_S, z)) * (fbm(x / 6, z / 6, seed) - 0.5) : 0
  let h = (swell + scree) * (1 - flat) * (1 - prof)

  // Walls: broken crag, rougher mid-face than at foot or crest.
  const rough = prof * (1 - prof) * 4
  h += depth * prof + (detail ? 26 * rough * (fbm(x / 55, z / 55, seed + 7) - 0.5) : 0) + (detail ? 6 * rough * (fbm(x / 13, z / 13, seed + 11) - 0.5) : 0)

  // Ridge: terraced flax fields.
  const crest = smoothstep(0.9, 1, prof)
  const t = fbm(x / 140, z / 140, seed + 3) * 5
  const step = Math.floor(t)
  if (detail) h += crest * (4 * (step + smoothstep(0.7, 1, t - step)) - 10)

  // East end: cargo ramp climbs to the ridge. West end: the valley narrows to the 140 m gate, then closes.
  h = Math.max(h, depth * smoothstep(0, RAMP_LEN, -x))
  const L = valleyLength(spec)
  const closed = smoothstep(L + 90, towerSite(spec).face, x) * smoothstep(GATE_W / 2, GATE_W / 2 + 60, Math.abs(z - GATE_C))
  return Math.max(h, depth * closed)
}

/** Height a player stands at: terrain, or a platform from spec.platforms when (x, z) is on one. */
export function surfaceY(x, z, spec) {
  let y = valleyHeight(x, z, spec)
  for (const p of spec.platforms ?? []) {
    if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue
    const py = p.y1 === undefined ? p.y : p.y + (p.y1 - p.y) * ((x - p.x0) / (p.x1 - p.x0))
    if (py > y) y = py
  }
  return y
}

/** The numbered distance stones, one per stoneGapM, on the road's south shoulder. */
export function stoneSites(spec) {
  return Array.from({ length: spec.stones }, (_, i) => {
    const x = i * spec.stoneGapM
    return { n: i + 1, x, z: roadZ(x) + STONE_OFFSET }
  })
}

/** True when the 2D point cannot be walked: outside the map, on a stone, pillar or blocker, or on a cliff face. */
export function blocked(x, z, spec) {
  const b = terrainBounds(spec)
  if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return true
  for (const s of stoneSites(spec)) if (Math.abs(x - s.x) < 0.7 && Math.abs(z - s.z) < 0.7) return true
  for (const p of pillarSites(spec)) if (Math.hypot(x - p.x, z - p.z) < p.radius) return true
  for (const r of spec.blockers ?? []) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return true
  const e = 2
  const gx = (valleyHeight(x + e, z, spec, false) - valleyHeight(x - e, z, spec, false)) / (2 * e)
  const gz = (valleyHeight(x, z + e, spec, false) - valleyHeight(x, z - e, spec, false)) / (2 * e)
  return Math.hypot(gx, gz) > (spec.walkSlope ?? 1)
}

// The pillar's steel foot plate (scenes/pillars.js: a 3 m tall box ring out to apothem + 2.2, corners ~ +2.3) sticks out past the shaft radius; blocked() keeps the bare radius (the shaft, the minimap and the Hollow layout use it).
export const PILLAR_FOOT = 2.6

/** What the free walker must obey: blocked(), plus the pillars' foot plates and everything past walkEnd (the pass tower's body). The camera arm obeys this too (app3d.js terrainCast); the minimap, the Hollow layout and every other reader keep blocked(). */
export function walkBlocked(x, z, spec) {
  if (x > walkEnd(spec) + 1e-6 || blocked(x, z, spec)) return true
  for (const p of pillarSites(spec)) if (Math.hypot(x - p.x, z - p.z) < p.radius + PILLAR_FOOT) return true
  return false
}

// Grid lines along z: tight over the road, medium on the open floor, coarser up the walls.
function zLines(z0, z1) {
  const out = [z0]
  for (let z = z0; z < z1; ) {
    const step = z < -80 ? Math.min(26, 4 + (-80 - z) * 0.06) : z < 40 ? 4 : z < FLOOR_S ? 8 : Math.min(26, 8 + (z - FLOOR_S) * 0.06)
    out.push((z += step))
  }
  return out
}

/**
 * The terrain mesh. `material` is cloned with vertex colours switched on (the instanced props use
 * instance colours, which a vertex-coloured material cannot share); the clone keeps the shared uniforms.
 */
export function buildTerrain(THREE, spec, material, opts = {}) {
  const b = terrainBounds(spec)
  const depth = depthOf(spec)
  const xs = []
  for (let x = b.x0; x < b.x1 + 8; x += 8) xs.push(x)
  const zs = zLines(b.z0, b.z1)
  const nx = xs.length
  const nz = zs.length
  const pos = new Float32Array(nx * nz * 3)
  const col = new Float32Array(nx * nz * 3)
  const c = new THREE.Color()
  const slate = new THREE.Color(0.2, 0.22, 0.27)
  const earth = new THREE.Color(0.22, 0.23, 0.18)
  const scree = new THREE.Color(0.24, 0.24, 0.26)
  const packed = new THREE.Color(0.17, 0.15, 0.15)
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = xs[i]
      const z = zs[j]
      const y = valleyHeight(x, z, spec)
      const k = (j * nx + i) * 3
      pos[k] = x
      pos[k + 1] = y
      pos[k + 2] = z
      const road = roadMask(x, z, spec, 3)
      const floor = 1 - smoothstep(0, 1, Math.abs(y) / 30)
      // cold slate on the walls, flax-tinged dark earth on the ridge, pale scree on the open floor, packed earth on the road
      c.copy(slate).lerp(earth, smoothstep(depth * 0.88, depth, y)).lerp(scree, floor * 0.7).lerp(packed, road)
      col.set([c.r, c.g, c.b], k)
    }
  }
  const index = new Uint32Array((nx - 1) * (nz - 1) * 6)
  let n = 0
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i
      const bb = a + 1
      const cc = a + nx
      const dd = cc + 1
      // wound so the upward face is the front
      index.set([a, cc, bb, bb, cc, dd], n)
      n += 6
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setIndex(new THREE.BufferAttribute(index, 1))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  const mat = material.clone()
  mat.onBeforeCompile = material.onBeforeCompile
  mat.customProgramCacheKey = material.customProgramCacheKey
  if (opts.roadMarks) {
    // Road marks drawn in the fragment shader (the mesh grid is too coarse for a 0.6 m kerb): wheel ruts, a rubble line along both edges, pebbles.
    // They only read vWorld, so no texture or asset is involved. The bays widen the south edge exactly like laybyExtra().
    const lay = laybySites(spec).slice(0, 3)
    while (lay.length < 3) lay.push({ x: -1e6, length: 40, extra: 0 })
    const lx = lay.map((l) => l.x.toFixed(1)).join(', ')
    const base = material.onBeforeCompile
    mat.onBeforeCompile = function (shader, r) {
      base.call(this, shader, r)
      shader.fragmentShader = shader.fragmentShader.replace(
        'diffuseColor.rgb *= vec3(0.86, 0.93, 1.05) * (0.9 + 0.1 * uNoon);',
        `diffuseColor.rgb *= vec3(0.86, 0.93, 1.05) * (0.9 + 0.1 * uNoon);
        if (abs(vWorld.y) < 3.0) {
          float rd = vWorld.z - (${roadZ(0).toFixed(3)} + 1.4 * sin(vWorld.x / 90.0));
          float lx[3] = float[3](${lx});
          float ex = 0.0;
          for (int i = 0; i < 3; i++) ex = max(ex, ${lay[0].extra.toFixed(1)} * (1.0 - smoothstep(${(lay[0].length / 2 - 6).toFixed(1)}, ${(lay[0].length / 2 + 6).toFixed(1)}, abs(vWorld.x - lx[i]))));
          float lim = ${(ROAD_W / 2).toFixed(1)} + (rd > 0.0 ? ex : 0.0), ar = abs(rd);
          vec2 cell = floor(vWorld.xz * 2.2);
          float h1 = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
          float onRoad = 1.0 - smoothstep(lim - 0.2, lim + 0.2, ar);
          float rut = (smoothstep(1.0, 1.35, ar) - smoothstep(1.75, 2.1, ar)) * onRoad;
          float kerb = smoothstep(lim - 0.9, lim - 0.5, ar) * (1.0 - smoothstep(lim + 0.5, lim + 0.9, ar));
          diffuseColor.rgb *= 1.0 - 0.38 * rut;
          diffuseColor.rgb *= mix(1.0, 0.8 + 0.5 * h1, onRoad * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.49, 0.47) * (0.55 + 0.7 * h1), kerb * (0.55 + 0.45 * h1) * 0.8);
          // README 暗夜交易道 / 避讓台: scree pebbles off the road, stone flags in the three bays
          float dcam = length(vWorld - cameraPosition);
          float near = 1.0 - smoothstep(30.0, 110.0, dcam);
          if (near > 0.0) {
          vec2 pc = vWorld.xz * 1.35, pf = fract(pc) - 0.5, pi = floor(pc);
          float hp = fract(sin(dot(pi, vec2(127.1, 311.7))) * 43758.5453);
          float pebble = 1.0 - smoothstep(0.05 + 0.1 * fract(hp * 13.7) - 0.03, 0.05 + 0.1 * fract(hp * 13.7), length(pf - (vec2(fract(hp * 7.13), fract(hp * 3.71)) - 0.5) * 0.5));
          pebble *= step(0.3, hp) * (1.0 - 0.8 * onRoad) * near;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.33, 0.33) * (0.6 + 0.9 * fract(hp * 31.3)), pebble * 0.85);
          float inBay = step(0.001, ex) * step(0.0, rd) * step(5.5, ar) * (1.0 - step(lim - 0.3, ar));
          vec2 ff = abs(fract(vWorld.xz / 1.7) - 0.5);
          float joint = smoothstep(0.455, 0.49, max(ff.x, ff.y));
          float flag = fract(sin(dot(floor(vWorld.xz / 1.7), vec2(12.1, 74.7))) * 4375.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.45, 0.44) * (0.75 + 0.4 * flag) * (1.0 - 0.6 * joint), inBay * 0.9);
          }
        }
`,
      )
    }
    mat.customProgramCacheKey = () => 'valley049-terrain-roadmarks'
  }
  mat.userData = material.userData
  mat.vertexColors = true
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  return mesh
}
