// Owner: hollow-ground builder. The ground of Whitelamp Hollow. Sources, all in floors/floor-049/README.md (白燈窪) and environment.yaml (tactile_surfaces, 白燈窪踩實的村徑):
//   「村裡沒有鋪面。六十戶之間的地是走出來的…小徑只連三個地方：自家門口、村口、旅店；走偏一步就踩上碎石」 -> trodden paths, door -> gate / inn only; loose scree everywhere else
//   「石縫裡長苔，鈍甲獸整夜低頭啃，啃過的地方露出白石、不打滑」                            -> moss only in the seams of the stone; grazed patches show clean white stone
//   「全夜薄雾留水…霧在夜裡濕一次，正照那三十五分鐘曬乾一次」                              -> one wetness value per time of day (wetAt), eased, no switch
//   「六十戶門口各有一盞無色的燈，光落在地上是一圈直徑兩步的白」                           -> 60 white discs, 1.5 m across (two steps), not joined
// Pure part (no THREE, no DOM): groundPlan, wetAt. Selftest: selftest-hollow-ground.js. Draw part: buildHollowGround, one transparent overlay mesh over the village
// (the paths, rings and every ground texture are drawn in its fragment shader from a procedurally painted mask: no image, no model, no baked vertex data) + a few scree rocks through the shared batcher.
import {rng} from './hollow-layout.js';
import {faces, houseDesign} from './buildings.js';
import {phaseAt} from '../world-engine.js';

export const RING_D = 1.5;       // "直徑兩步": two paces, about 0.75 m each
const PPM = 4;                   // mask pixels per metre
const CELL = 1;                  // routing grid, metres
const ROCK = [0x55524c, 0x47464a, 0x62594c, 0x3d3f43];   // groundwork.js's palette (valley shoulder scree): same stone
const SHOW_M = 140;              // rubble further out is lost in the fog and the dark (groundwork.js)

// ---- where things are -------------------------------------------------------------------------------------------------------------------------
/** A house's doorstep point (where the path ends), the lamp's ground disc centre, from the same numbers buildings.js builds the door and lantern from. */
export function doorOf(h){
  const f = faces(h)[h.door], D = houseDesign(h), dW = 1.0, ac = D.doorAt;
  const step = f.pt(ac, 0, 1.2), lamp = f.pt(ac + dW / 2 + 0.55, 0, 0.42);   // lamp frame hangs 0.42 m off the wall, 0.55 m beside the door's edge
  const ring = f.pt(ac + dW / 2 + 0.55, 0, 0.42 + RING_D / 2 * 0.9);          // the light falls outward from the wall: the disc sits on the open side of the lamp
  return {x: step[0], z: step[2], ring: {x: ring[0], z: ring[2]}, lamp: {x: lamp[0], z: lamp[2]}};
}
const innDoor = inn => ({x: (inn.x0 + inn.x1) / 2, z: inn.z0 - 1.2});   // the inn's door is on its north face, in the middle (hollow3d.js innB, buildings.js)

function heap(){   // binary min-heap of [cost, index]
  const a = [];
  return {
    get size(){ return a.length; },
    push(c, i){ a.push([c, i]); let k = a.length - 1; while (k > 0){ const p = (k - 1) >> 1; if (a[p][0] <= a[k][0]) break; [a[p], a[k]] = [a[k], a[p]]; k = p; } },
    pop(){ const top = a[0], last = a.pop(); if (a.length){ a[0] = last; let k = 0; for (;;){ let l = 2 * k + 1, r = l + 1, m = k; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === k) break; [a[m], a[k]] = [a[k], a[m]]; k = m; } } return top; }
  };
}

/**
 * Pure and deterministic. The footpaths are not drawn from a plan: each door in turn (nearest the gate first) walks to the network that already exists, and cells that
 * are already trodden cost a third as much to walk, so later walkers fall in with earlier ones the way people do. Houses and pillar feet are walls.
 * Returns {box, paths: [{pts: [[x, z]], w: [width per point], first}], doors, rings, gate, inn, rocks}.
 */
export function groundPlan(HL, pillars, seed = 4908){
  const r = rng(seed), PAD = 14;
  const box = {x0: HL.hx0 - PAD, z0: HL.hz0 - 26, x1: HL.hx1 + PAD, z1: HL.hz1 + PAD};
  const nx = Math.ceil((box.x1 - box.x0) / CELL), nz = Math.ceil((box.z1 - box.z0) / CELL), N = nx * nz;
  const solid = new Uint8Array(N), use = new Uint16Array(N), trod = new Uint8Array(N);
  const cx = x => Math.floor((x - box.x0) / CELL), cz = z => Math.floor((z - box.z0) / CELL), at = (i, j) => j * nx + i;
  const fillRect = (b, m) => { for (let j = Math.max(0, cz(b.z0 - m)); j <= Math.min(nz - 1, cz(b.z1 + m)); j++) for (let i = Math.max(0, cx(b.x0 - m)); i <= Math.min(nx - 1, cx(b.x1 + m)); i++){ const x = box.x0 + (i + 0.5) * CELL, z = box.z0 + (j + 0.5) * CELL; if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) solid[at(i, j)] = 1; } };   // a cell is a wall when its centre is
  for (const h of HL.houses) fillRect(h, 0.9);
  fillRect(HL.inn, 0.9); fillRect(HL.depot, 0.9);
  for (const p of pillars) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++){ if (Math.hypot(box.x0 + (i + 0.5) * CELL - p.x, box.z0 + (j + 0.5) * CELL - p.z) < p.radius + 1.5) solid[at(i, j)] = 1; }
  // per-cell meander: a smooth value noise, so a path leans where the ground leans
  const nv = new Float32Array(64 * 64).map(() => r()), lerp = (a, b, t) => a + (b - a) * t;
  const wob = (x, z) => { const u = x / 7, v = z / 7, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), q = (a, b) => nv[((b & 63) << 6) | (a & 63)]; return lerp(lerp(q(i, j), q(i + 1, j), s), lerp(q(i, j + 1), q(i + 1, j + 1), s), t); };
  const dist = new Float64Array(N), from = new Int32Array(N);
  const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [-1, 1, 1.4142], [1, -1, 1.4142], [-1, -1, 1.4142]];
  /** cheapest way from (sx, sz) to a trodden cell (or to (tx, tz) for the first route). Returns the cells, start first. */
  function walk(sx, sz, goal){
    dist.fill(Infinity); from.fill(-1);
    const s = at(Math.min(nx - 1, Math.max(0, cx(sx))), Math.min(nz - 1, Math.max(0, cz(sz)))), hp = heap();
    solid[s] = 0; dist[s] = 0; hp.push(0, s);
    const g = goal ? at(cx(goal.x), cz(goal.z)) : -1;
    while (hp.size){
      const [c, k] = hp.pop(); if (c > dist[k]) continue;
      if (goal ? k === g : (trod[k] && k !== s)){ const out = []; for (let q = k; q !== -1; q = from[q]) out.push(q); return out.reverse(); }
      const i = k % nx, j = (k / nx) | 0;
      for (const [di, dj, w] of D8){
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const q = at(a, b); if (solid[q] && q !== g) continue;
        if (di && dj && (solid[at(i + di, j)] || solid[at(i, j + dj)])) continue;   // no cutting a corner of a wall
        const nc = c + w * (trod[q] ? 0.3 : 1 + 1.1 * wob(box.x0 + a * CELL, box.z0 + b * CELL));
        if (nc < dist[q]){ dist[q] = nc; from[q] = k; hp.push(nc, q); }
      }
    }
    return null;
  }
  const doors = HL.houses.map(doorOf), inn = innDoor(HL.inn), gate = {x: HL.gate.x, z: HL.gate.z};
  const routes = [];
  const lay = (cells, first) => { cells.forEach(q => { trod[q] = 1; use[q]++; }); routes.push({cells, first}); };
  // 1) the village mouth to the inn: the trunk. 2) every door, nearest the gate first, walks to what is trodden already
  { const t = walk(gate.x, gate.z, inn); if (t) lay(t, true); }
  for (const d of doors.map((d, i) => ({d, i})).sort((a, b) => Math.hypot(a.d.x - gate.x, a.d.z - gate.z) - Math.hypot(b.d.x - gate.x, b.d.z - gate.z))){
    const t = walk(d.d.x, d.d.z, null); if (t) lay(t, false);
  }
  // smooth the cell chains (Chaikin twice), width from how many walkers share the cell
  const paths = routes.map(({cells, first}) => {
    let pts = cells.map(q => [box.x0 + ((q % nx) + 0.5) * CELL, box.z0 + (((q / nx) | 0) + 0.5) * CELL]);
    for (let it = 0; it < 2; it++){ const o = [pts[0]]; for (let k = 0; k < pts.length - 1; k++){ const a = pts[k], b = pts[k + 1]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } o.push(pts[pts.length - 1]); pts = o; }
    // the walkers' line leans a little off the grid's straight run; a function of place, so two paths that share ground lean together. Ends stay on the door and the network.
    const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    pts = pts.map(([x, z], k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, taper = Math.min(1, cum[k] / 5, (cum[cum.length - 1] - cum[k]) / 5), o = (wob(x * 0.9 + 11, z * 0.9 + 5) - 0.5) * 1.5 * taper;
      return [x - dz / l * o, z + dx / l * o];
    });
    const w = pts.map(([x, z]) => { const q = at(Math.min(nx - 1, Math.max(0, cx(x))), Math.min(nz - 1, Math.max(0, cz(z)))); return Math.min(2.6, (0.8 + 0.32 * Math.sqrt(use[q]) + (first ? 0.5 : 0)) * (0.8 + 0.4 * wob(x * 1.7 + 40, z * 1.7))); });   // wider where many share it, uneven along the way
    return {pts, w, first};
  });
  // loose scree stones: sparse, off the paths, off the houses and pillar feet, never on a disc of light
  const near = (x, z, m) => paths.some(p => p.pts.some(([a, b], k) => Math.hypot(a - x, b - z) < p.w[k] / 2 + m));
  const rocks = [], rr = rng(seed + 5), area = (box.x1 - box.x0) * (box.z1 - box.z0);
  for (let n = 0; n < area * 0.012 && rocks.length < 420; n++){
    const x = box.x0 + 6 + rr() * (box.x1 - box.x0 - 12), z = box.z0 + 6 + rr() * (box.z1 - box.z0 - 12), q = at(cx(x), cz(z));
    if (solid[q] || trod[q] || pillars.some(p => Math.hypot(x - p.x, z - p.z) < p.radius + 3) || doors.some(d => Math.hypot(x - d.ring.x, z - d.ring.z) < RING_D)) continue;
    const radius = 0.14 + Math.pow(rr(), 3) * 0.5;
    if (near(x, z, radius + 0.3)) continue;
    rocks.push({x, z, radius, tone: (rr() * ROCK.length) | 0, yaw: rr() * 6.28});
  }
  return {box, paths, doors, rings: doors.map(d => ({x: d.ring.x, z: d.ring.z, d: RING_D})), gate, inn, rocks};
}

/**
 * How wet the ground is at cycle minute tMin, 0..1. The setting: the full-night mist leaves water, the ground is still damp after it, the noon window (35 min) dries it.
 * Per phase [start, end]; each phase boundary is crossed linearly over its last/first 10 minutes, so nothing switches.
 */
const WET = {long_dusk_first: [0.8, 0.8], direct_noon: [0.8, 0], long_dusk_second: [0.5, 0.6], full_night: [0.6, 1]};
export function wetAt(spec, tMin){
  const ph = spec.phases, total = ph.reduce((s, p) => s + p.min, 0), pts = [];
  let t0 = 0;
  for (const p of ph){ const w = WET[p.phase] || [0.5, 0.5], b = Math.min(10, p.min / 2); pts.push([t0 + b, w[0]], [t0 + p.min - b, w[1]]); t0 += p.min; }
  const t = ((tMin % total) + total) % total, all = [[pts[pts.length - 1][0] - total, pts[pts.length - 1][1]], ...pts, [pts[0][0] + total, pts[0][1]]];
  for (let k = 0; k < all.length - 1; k++) if (t >= all[k][0] && t <= all[k + 1][0]){ const a = all[k], b = all[k + 1], f = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * f; }
  return WET.full_night[1];
}

// ---- drawing ----------------------------------------------------------------------------------------------------------------------------------
const FRAG_FUNCS = `
float hgH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 hgW(vec2 p){   // jittered cells: nearest and second-nearest feature distance, and the nearest cell's id
  vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 g = vec2(float(x), float(y)), r = g + vec2(hgH(i + g), hgH(i + g + 37.7)) - f; float d = dot(r, r);
    if (d < d1){ d2 = d1; d1 = d; id = hgH(i + g + 11.1); } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
float hgN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hgH(i), hgH(i + vec2(1.0, 0.0)), f.x), mix(hgH(i + vec2(0.0, 1.0)), hgH(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
const FRAG = `
        vec2 hp = vWorld.xz;
        vec3 hm = texture2D(uHgMask, (hp - uHg.xy) / uHg.zw).rgb;
        float hEdge = min(min(hp.x - uHg.x, uHg.x + uHg.z - hp.x), min(hp.y - uHg.y, uHg.y + uHg.w - hp.y));
        float nL = hgN(hp * 0.2), nM = hgN(hp * 0.9), nF = hgN(hp * 4.3);
        float hNear = 1.0 - smoothstep(35.0, 95.0, length(vWorld - cameraPosition));
        // the trodden path: its edge wanders, the middle is the most worn
        float hT = 0.25 + 0.14 * (nM - 0.5);
        float hPath = smoothstep(hT - 0.02, hT + 0.025, hm.r);
        // loose scree: small irregular stones, each its own tone, with a few pebbles between (the pebble cells are the valley road shoulder's, render/terrain.js)
        float hDet = 1.0 - smoothstep(9.0, 38.0, length(vWorld - cameraPosition));   // stone-by-stone detail near, an average far (no shimmer)
        vec3 w = vec3(0.5, 1.0, 0.5);
        if (hDet > 0.002) w = hgW((hp + (vec2(hgN(hp * 0.9), hgN(hp * 0.9 + 5.0)) - 0.5) * 0.3) / 0.2);   // edges wobbled so no two stones are alike   // the stone-by-stone cells are only worked out where they can be seen
        float gap = w.y - w.x;
        vec3 hCol = vec3(0.2, 0.2, 0.22) * mix(1.0, 0.8 + 0.4 * w.z, hDet) * (0.88 + 0.24 * nF);
        hCol *= mix(1.0, 0.7 + 0.55 * (1.0 - smoothstep(0.05, 0.5, w.x)) * smoothstep(0.0, 0.07, gap * 0.6 + 0.04), hDet);   // each stone is domed: lit in the middle, dark at the rim, no straight joint lines
        vec2 pc = hp * 1.35, pf = fract(pc) - 0.5, pi = floor(pc);
        float hq = hgH(pi + 7.0);
        float peb = (1.0 - smoothstep(0.05 + 0.1 * fract(hq * 13.7) - 0.03, 0.05 + 0.1 * fract(hq * 13.7), length(pf - (vec2(fract(hq * 7.13), fract(hq * 3.71)) - 0.5) * 0.5))) * step(0.3, hq) * hNear;
        hCol = mix(hCol, vec3(0.34, 0.33, 0.33) * (0.6 + 0.9 * fract(hq * 31.3)), peb * 0.6);
        // moss lives only in the gaps between the stones, and only where the ground is cold and damp enough (broad patches). Grazed patches: the beasts have bitten the moss off
        // and the stones show pale; no moss in them
        float seam = (1.0 - smoothstep(0.01, 0.08 + 0.04 * uHgWet, gap)) * smoothstep(0.35, 0.6, hgN(hp * 2.3 + 40.0));   // not every gap: only some stretches of some gaps
        float mossAmt = smoothstep(0.5, 0.64, nL * 0.7 + nM * 0.3);   // broad patches, most of the ground has none
        float gz = hgN(hp * 0.3 + 17.0) * 0.8 + hgN(hp * 1.3) * 0.2;
        float graze = smoothstep(0.67, 0.76, gz) * (1.0 - hPath) * mix(1.0, step(0.18, w.z), hDet);   // a few stones in a grazed patch stay dull: it is not tiled
        vec3 stone = vec3(0.5, 0.5, 0.49) * mix(1.0, 0.8 + 0.3 * w.z, hDet) * mix(1.0, 0.75 + 0.4 * (1.0 - smoothstep(0.05, 0.5, w.x)), hDet);
        hCol = mix(hCol, stone, graze);
        vec3 moss = vec3(0.075, 0.1, 0.075) * (0.7 + 0.6 * nF) * (1.0 + 0.15 * uHgWet);
        hCol = mix(hCol, moss, mossAmt * (1.0 - graze) * (1.0 - hPath) * (seam * 0.8 * hDet + (1.0 - hDet) * 0.1));   // far off the gaps blur into a faint green cast
        hCol *= 1.0 - 0.26 * uHgWet * (1.0 - graze * 0.4);
        // the path: packed earth, harder and lighter than the scree, worn brightest down its middle, drains fast
        vec3 pCol = vec3(0.31, 0.275, 0.235) * (0.93 + 0.14 * nM) * (1.0 + 0.3 * smoothstep(0.5, 0.95, hm.r)) * (1.0 - 0.1 * uHgWet);
        vec3 hOut = mix(hCol, pCol, hPath);
        diffuseColor.rgb = hOut * vec3(0.86, 0.93, 1.05) * (0.9 + 0.1 * uNoon);
        diffuseColor.a = smoothstep(0.0, 12.0, hEdge);
        float hRing = smoothstep(0.215, 0.245, hm.g) * (0.7 + 0.3 * smoothstep(0.25, 0.85, hm.g)) * uHgGlow;
`;

/** ctx: {THREE, group, batcher, mat (the valley look), fogMats, groundY, HL, pillars}. Returns {plan, update(L, tMin, px, pz), stats}. */
export function buildHollowGround(ctx){
  const {THREE: T, group, batcher: B, mat, fogMats, groundY, HL, pillars, spec} = ctx, plan = groundPlan(HL, pillars);
  const {box} = plan, W = box.x1 - box.x0, H = box.z1 - box.z0;
  // the mask: R = distance-like field of the trodden path, G = of the 60 discs (soft ramps, thresholded in the shader). Painted by code at start-up.
  const cv = document.createElement('canvas'); cv.width = Math.ceil(W * PPM); cv.height = Math.ceil(H * PPM);
  const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'lighten';
  const blob = (x, z, rad, ch) => {
    const px = (x - box.x0) * PPM, py = (z - box.z0) * PPM, R = rad * PPM, g = c.createRadialGradient(px, py, 0, px, py, R);
    g.addColorStop(0, ch === 0 ? 'rgb(255,0,0)' : 'rgb(0,255,0)'); g.addColorStop(1, 'rgb(0,0,0)'); c.fillStyle = g; c.fillRect(px - R, py - R, R * 2, R * 2);
  };
  for (const p of plan.paths) for (let k = 0; k < p.pts.length; k++){
    const [x, z] = p.pts[k]; blob(x, z, p.w[k] / 2 * 1.35, 0);
    if (k + 1 < p.pts.length){ const [x1, z1] = p.pts[k + 1], n = Math.ceil(Math.hypot(x1 - x, z1 - z) / 0.25); for (let q = 1; q < n; q++){ const f = q / n; blob(x + (x1 - x) * f, z + (z1 - z) * f, (p.w[k] + (p.w[k + 1] - p.w[k]) * f) / 2 * 1.35, 0); } }
  }
  for (const q of plan.rings) blob(q.x, q.z, q.d / 2 * 1.3, 1);
  const tex = new T.CanvasTexture(cv); tex.flipY = false; tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping; tex.anisotropy = 4;
  const U = {uHgMask: {value: tex}, uHg: {value: new T.Vector4(box.x0, box.z0, W, H)}, uHgWet: {value: 0}, uHgGlow: {value: 1}};
  const m = mat.clone(); m.onBeforeCompile = (shader, rr) => {
    mat.onBeforeCompile.call(m, shader, rr);
    Object.assign(shader.uniforms, U);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform sampler2D uHgMask; uniform vec4 uHg; uniform float uHgWet; uniform float uHgGlow;\n' + FRAG_FUNCS + 'void main() {')
      .replace('diffuseColor.rgb *= vec3(0.86, 0.93, 1.05) * (0.9 + 0.1 * uNoon);', FRAG)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n        totalEmissiveRadiance += vec3(0.93, 0.95, 1.0) * hRing;');
  };
  m.customProgramCacheKey = () => 'valley049-hollow-ground'; m.userData = mat.userData; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2;
  fogMats.push(m);
  // one flat grid on the ground, 4 m cells (the terrain under it is levelled; the shader draws everything)
  const gx = Math.ceil(W / 4), gz = Math.ceil(H / 4), pos = new Float32Array((gx + 1) * (gz + 1) * 3), idx = [];
  for (let j = 0; j <= gz; j++) for (let i = 0; i <= gx; i++){ const x = box.x0 + W * i / gx, z = box.z0 + H * j / gz, k = (j * (gx + 1) + i) * 3; pos[k] = x; pos[k + 1] = groundY(x, z) + 0.04; pos[k + 2] = z; }
  for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++){ const a = j * (gx + 1) + i, b = a + 1, d = a + gx + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const mesh = new T.Mesh(geo, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 1; group.add(mesh);
  // loose stones through the shared batcher (instanced, chunked), as groundwork.js does
  for (const q of plan.rocks) B.rock(ROCK[q.tone], q.x, groundY(q.x, q.z) + q.radius * 0.25, q.z, q.radius, q.yaw);
  const meshes = B.flush(group, new T.MeshLambertMaterial(), {chunk: 96, castShadow: false, receiveShadow: false});
  return {
    plan, mesh, uniforms: U, stats: {rocks: plan.rocks.length, rings: plan.rings.length, maskPx: cv.width * cv.height},
    update(L, tMin, px, pz){
      U.uHgWet.value = wetAt(spec, tMin); U.uHgGlow.value = 1 - 0.65 * L.noon;   // the discs dim by day exactly as the other lamps do (hollow3d glowMat)
      for (const s of meshes){ const q = s.boundingSphere.center; s.visible = Math.hypot(q.x - px, q.z - pz) < SHOW_M + s.boundingSphere.radius; }
    }
  };
}
