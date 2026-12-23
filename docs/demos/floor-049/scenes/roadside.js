// Owner: valley-floor builder. What is on the night road besides the player: caravans passing both ways, lamp stalls, lamp posts, shrines,
// cargo heaps, overturned carts, the eight mile stones (stone n carries n lamps, so the count of lamps is how far you have come) and the
// Whitelamp Hollow's lights far down the road. Everything is three.js geometry (no asset files) and everything repeated is an InstancedMesh:
// the fixed props go through the shared batcher (chunked, no shadows), the caravans are four InstancedMeshes whose matrices are rewritten per frame.
// Pure part (no THREE, no DOM): roadsideSites, caravanLead, unitRects, stoneMarks, hollowLights. selftest.js checks them.
// Setting facts used: road 11 m wide along the north wall, three passing bays, a stone every 400 m (README "暗夜交易道本身"), caravans lit amber / indigo /
// teal / scarlet by cargo and a white lamp last in line (README 燈籍, 無燈挑夫), Whitelamp Hollow ~60 houses between the pillars, all white light.
// Stage choices the setting does not give (counts, spacing, speeds, stall size) are the constants below.
import {rng} from './pillars.js';
import {hollowLots} from './hollow-layout.js';

export const ROAD_HALF = 5.5;                 // README: road 11 m wide
export const LANE = 2.7;                      // lane centre from the road centre line; the 2.8 m between the two lanes is where you walk past a caravan
export const CARAVANS = 48;                   // 24 each way: one every ~135 m per direction
export const SPEED = {1: 0.9, '-1': 1.0};     // m/s, slower than the 1.4 m/s walk (you catch up with the ones going your way)
export const CARAVAN_COL = [0xffb44a, 0x7a86ff, 0x3fd1b0, 0xff5a4a];   // environment.yaml night_ambient_source
export const WHITE = 0xeef3ff;
const OFF = [0, 3.4, 7.6, 12.4, 17.8];        // metres behind the lead: lamp-bearer, beast, wagon, wagon, unlit porter
const HALF_X = [0.7, 1.7, 2.3, 2.3, 0.7], HALF_Z = [0.5, 0.85, 1.3, 1.3, 0.5];
const X0 = -140, FADE_M = 16;
const RECT_REACH = 120;     // m: a caravan's collision boxes are only kept up to date this close to the player (nothing else reads them)
const FAR = -1e9;

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

/* ------------------------------------------------------------------ pure: caravans */
/** Where caravan i's lead is at time t (s). Even i walk west (+x, your way, on the south lane), odd i east. They loop between the cargo ramp and `end`, the last x the player can walk to (terrain.walkEnd). */
export function caravanLead(i, t, end){
  const dir = i % 2 ? -1 : 1, k = i >> 1, n = CARAVANS / 2, len = end - X0;
  const s = ((k + (dir < 0 ? 0.5 : 0)) / n * len + SPEED[dir] * t) % len;
  return {dir, x: dir > 0 ? X0 + s : end - s};
}
/** 0..1: units shrink into the dark over their last 16 m at either end of the route, so nothing pops in view. */
export const routeFade = (x, end) => clamp01(Math.min(x - X0, end - x) / FADE_M);
export const unitX = (lead, u) => lead.x - lead.dir * OFF[u];
/** Pure. The collision boxes (x0,x1,z0,z1) of caravan i's five units at t; a unit that is still fading in or out has none. */
export function unitRects(T, i, t, end){
  const lead = caravanLead(i, t, end);
  return OFF.map((_, u) => {
    const x = unitX(lead, u), z = T.roadZ(x) + lead.dir * LANE;
    return routeFade(x, end) < 1 ? null : {x0: x - HALF_X[u], x1: x + HALF_X[u], z0: z - HALF_Z[u], z1: z + HALF_Z[u]};
  });
}

/* ------------------------------------------------------------------ pure: fixed sites */
const SHOP_X = [170, 560, 1060, 1490, 1730, 2110, 2330, 2660];
const SHRINE_X = [250, 930, 1330, 1980, 2420, 2740];
const WRECK_X = [330, 870, 1290, 1790, 2290, 2590];
const rectAt = (x, z, w, d) => ({x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2});
const hit = (a, b, m = 0) => a.x0 - m < b.x1 && a.x1 + m > b.x0 && a.z0 - m < b.z1 && a.z1 + m > b.z0;

/** Pure and deterministic. Every fixed prop with its collision box. Props stand on the road's south shoulder (the north side is a 3 m strip to the wall). */
export function roadsideSites(T, spec){
  const L = T.valleyLength(spec), E = T.walkEnd(spec), rz = T.roadZ, stones = T.stoneSites(spec), bays = T.laybySites(spec), r = rng(4949);
  const shoulder = x => rz(x) + ROAD_HALF;
  const free = (x, w) => stones.every(s => Math.abs(s.x - x) > w + 3) && bays.every(b => Math.abs(b.x - x) > b.length / 2 + 6 + w);
  // the approach to the pass (last stone -> walk end) is sparse: one last lamp stall, a wreck, a shrine at the top of the road
  const at = f => L + (E - L) * f;
  const shops = [...SHOP_X, at(0.4)].map((x, i) => ({x, kind: i, rect: rectAt(x, shoulder(x) + 1.4 + 1.7, 5.6, 3.4)}));
  const shrines = [...SHRINE_X, at(0.85)].map(x => ({x, rect: rectAt(x, shoulder(x) + 2.6, 1.8, 1.8)}));
  const wrecks = [...WRECK_X, at(0.65)].map((x, i) => ({x, flip: i % 2, rect: rectAt(x, shoulder(x) + 3.1, 4.4, 3.4)}));
  const taken = [...shops, ...shrines, ...wrecks].map(s => s.rect);
  const heaps = [];
  for (let x = 70; x < E - 40; x += 32 + r() * 40){
    const w = 2.6 + r() * 2, d = 2.2 + r() * 1.6, rect = rectAt(x, shoulder(x) + 1.5 + d / 2 + r() * 2, w, d);
    if (free(x, w) && !taken.some(t => hit(rect, t, 3))){ heaps.push({x, kind: heaps.length % 3, seed: (r() * 1e9) | 0, rect}); taken.push(rect); }
  }
  const posts = [];
  for (let x = 40, k = 0; x < E; x += 40, k++){
    const rect = rectAt(x, shoulder(x) + 1.0, 0.4, 0.4);
    if (free(x, 1) && !taken.some(t => hit(rect, t, 1.5))) posts.push({x, z: rect.z0 + 0.2, lit: k % 3 !== 2, rect});
  }
  return {shops, shrines, wrecks, heaps, posts, rects: [...shops, ...shrines, ...wrecks, ...heaps, ...posts].map(s => s.rect)};
}

/** Pure. The mile stones: stone n carries n lamps up its mast (the lamps counted from far away are the stone's number). */
export const stoneMarks = spec => Array.from({length: spec.stones}, (_, i) => ({n: i + 1, lamps: i + 1, mast: 2.7 + 0.5 * (i + 1)}));

/** Pure. Whitelamp Hollow as seen from the road: one white light at every household's door, plus the houses' footprints. */
export function hollowLights(T, spec){
  const lots = hollowLots(T.pillarSites(spec));
  const at = h => {
    const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, hw = (h.x1 - h.x0) / 2 + 0.4, hd = (h.z1 - h.z0) / 2 + 0.4;
    return h.door === 'e' ? [cx + hw, cz] : h.door === 'w' ? [cx - hw, cz] : h.door === 's' ? [cx, cz + hd] : [cx, cz - hd];
  };
  return {lots, lights: lots.houses.map(at)};
}

/* ------------------------------------------------------------------ three.js */
const HOT = 8, HALO_K = 4;
const dim = (hex, k) => ((((hex >> 16) & 255) * k) << 16) | ((((hex >> 8) & 255) * k) << 8) | ((hex & 255) * k);
const C = {wood: 0x4a3b2a, wood2: 0x2f251a, dark: 0x15181d, hide: 0x3b3a36, skin: 0x8a7a68, crate: 0x5a4630, crate2: 0x3f3224, stone: 0x6e6a62, stone2: 0x56524b,
  paint: 0xd9dde2, black: 0x0b0d10, tarp: 0x2a3340, pack: 0x4d4436, roof: 0x232019, roof2: 0x2f2b22, wall: 0x3a342b, iron: 0x242a32};

// a halo cloud of additive points whose colour is >1 at the core (so only the core passes the bloom threshold), faded out by distance
function haloMaterial(THREE, map, near, far){
  return new THREE.ShaderMaterial({
    uniforms: {map: {value: map}, uK: {value: 1}, uScale: {value: 700}, uA: {value: near}, uB: {value: far}},
    vertexShader: 'attribute vec3 aCol; attribute float aSize; uniform float uScale, uA, uB; varying vec3 vC; varying float vF;' +
      'void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(0.5, -mv.z); vF = 1.0 - smoothstep(uA, uB, d);' +
      'gl_PointSize = min(96.0, aSize * uScale / d); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; uniform float uK; varying vec3 vC; varying float vF;' +
      'void main(){ float a = texture2D(map, gl_PointCoord).a * vF; gl_FragColor = vec4(vC * uK, a); }',
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false
  });
}

// one set of lights: halo points + a small bright bead each. Static sets are filled once; the caravan set is rewritten every frame (set()).
function lightSet(THREE, group, halo, {cap, near, far, fog}){
  const pos = new Float32Array(cap * 3), col = new Float32Array(cap * 3), size = new Float32Array(cap), c = new THREE.Color(), m4 = new THREE.Matrix4(), rad = new Float32Array(cap);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = haloMaterial(THREE, halo, near, far), points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 3;
  const beadMat = new THREE.MeshBasicMaterial({color: 0xffffff, fog}), beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), beadMat, cap);
  beads.frustumCulled = false; beads.count = 0;
  let n = 0;
  const set = (i, x, y, z, hex, sz, bead = 0.1, k = 1) => {
    c.setHex(hex); pos.set([x, y, z], i * 3); col.set([c.r * HALO_K * k, c.g * HALO_K * k, c.b * HALO_K * k], i * 3); size[i] = sz; rad[i] = bead;
    beads.setMatrixAt(i, m4.makeScale(bead, bead, bead).setPosition(x, y, z)); beads.setColorAt(i, c);
  };
  const add = (...a) => { set(n++, ...a); };
  group.add(points, beads);
  return {add, set, mat, beadMat, points, beads,
    done(){ geo.setDrawRange(0, n); beads.count = n; beads.instanceMatrix.needsUpdate = true; if (beads.instanceColor) beads.instanceColor.needsUpdate = true; },
    touch(){ geo.attributes.position.needsUpdate = geo.attributes.aCol.needsUpdate = geo.attributes.aSize.needsUpdate = true; beads.instanceMatrix.needsUpdate = true; },
    get n(){ return n; }, size, rad};
}

/** Build everything. ctx = the scene context, halo = the soft round texture valley3d already made. Returns {stones, enter, exit, update}. */
export function buildRoadside(ctx, halo){
  const {THREE, group, G, batcher: B, terrain: T, material, spec} = ctx;
  const E = T.walkEnd(spec), sites = roadsideSites(T, spec), Y = (x, z) => T.surfaceY(x, z, spec);
  const near = lightSet(THREE, group, halo, {cap: 400, near: 30, far: 70, fog: true});        // lamp posts, shrines: seen only close by, the fog eats them
  const beacons = lightSet(THREE, group, halo, {cap: 400, near: 200, far: 330, fog: false});  // stalls: the trade the road lives on, visible through the dark
  const landmarks = lightSet(THREE, group, halo, {cap: 200, near: 600, far: 1100, fog: false}); // mile stones and the Hollow: the only things you steer by from far away
  const mover = lightSet(THREE, group, halo, {cap: CARAVANS * 3, near: 160, far: 300, fog: false});
  const sets = [near, beacons, landmarks, mover];

  /* ---- mile stones: a cairn, a painted plate with n notches, a mast with n lamps and a pennant ---- */
  const stones = [];
  for (const [i, s] of T.stoneSites(spec).entries()){
    const mk = stoneMarks(spec)[i], y = Y(s.x, s.z), col = CARAVAN_COL[i % 4];
    B.box(C.stone2, s.x, y + 0.35, s.z, 1.4, 0.7, 1.4);
    B.box(C.stone, s.x, y + 1.35, s.z, 1.0, 1.3, 1.0);
    B.box(C.paint, s.x, y + 1.3, s.z - 0.52, 0.8, 0.8, 0.05);   // the plate faces the road
    for (let k = 0; k < mk.n; k++) B.box(C.black, s.x + (k - (mk.n - 1) / 2) * 0.085, y + 1.3, s.z - 0.55, 0.05, 0.62, 0.04);   // n black notches on the plate
    B.cyl(s.x + 0.45, y + mk.mast / 2 + 0.7, s.z + 0.45, 0.07, mk.mast, C.iron);
    B.box(dim(col, 0.5), s.x + 0.45 + 0.4, y + mk.mast + 0.1, s.z + 0.45, 0.8, 0.45, 0.04);   // pennant in the stone's colour
    for (let k = 0; k < mk.lamps; k++){
      const ly = y + 2.2 + k * 0.5;
      B.box(C.iron, s.x + 0.45, ly, s.z + 0.45, 0.22, 0.05, 0.22);
      landmarks.add(s.x + 0.45, ly + 0.18, s.z + 0.45, col, 1.5, 0.11);
    }
    landmarks.add(s.x + 0.45, y + 2.2 + 0.18, s.z + 0.45, col, 4, 0.01, 0.3);   // one wash round the foot of the mast
    stones.push({x: s.x, y: y + 2.18, z: s.z, c: col});
  }

  /* ---- lamp stalls ---- */
  for (const sp of sites.shops){
    const {x0, x1, z0, z1} = sp.rect, x = (x0 + x1) / 2, zc = (z0 + z1) / 2, y = Y(x, zc), tarp = dim(CARAVAN_COL[sp.kind % 4], 0.38);
    B.box(C.wood, x, y + 0.45, z0 + 0.5, 5.2, 0.9, 0.8);                        // counter, on the road side
    B.box(C.wall, x, y + 1.4, z1 - 0.2, 5.6, 2.8, 0.3);                         // back wall
    for (const sx of [-1, 1]) for (const z of [z0 + 0.2, z1 - 0.2]) B.cyl(x + sx * 2.75, y + 1.7, z, 0.08, 3.4, C.wood2);
    B.box(tarp, x, y + 3.3, zc - 0.2, 6.2, 0.1, 3.9, 0.16);                     // awning, tilted down to the road
    B.box(C.wood2, x, y + 2.95, z0 + 0.1, 5.6, 0.1, 0.1);                       // the rail the sample lamps hang from
    for (let row = 0; row < 3; row++){
      const sy = y + 0.95 + row * 0.62;
      B.box(C.wood, x, sy, z1 - 0.6, 5.0, 0.06, 0.5);
      for (let k = 0; k < 6; k++){
        const lx = x - 2.15 + k * 0.86, col = (k + row + sp.kind) % 7 === 0 ? WHITE : CARAVAN_COL[(k + row + sp.kind) % 4];
        B.box(C.dark, lx, sy + 0.14, z1 - 0.6, 0.24, 0.22, 0.24);
        beacons.add(lx, sy + 0.14, z1 - 0.6, col, 0.9, 0.09);
      }
    }
    for (let k = 0; k < 5; k++){
      const lx = x - 2.2 + k * 1.1, col = CARAVAN_COL[(k + sp.kind) % 4];
      B.rod([lx, y + 2.95, z0 + 0.1], [lx, y + 2.55, z0 + 0.1], 0.015, C.iron);
      beacons.add(lx, y + 2.4, z0 + 0.1, col, 1.2, 0.12);
    }
    B.cyl(x0 - 0.2, y + 2.4, z0 + 0.4, 0.07, 4.8, C.iron);                      // the sign mast: a big lamp, so a stall reads from far away
    beacons.add(x0 - 0.2, y + 4.95, z0 + 0.4, CARAVAN_COL[sp.kind % 4], 2.4, 0.3);
    beacons.add(x, y + 1.3, zc, CARAVAN_COL[sp.kind % 4], 9, 0.01, 0.16);       // the glow it throws on the ground in front
  }

  /* ---- lamp posts ---- */
  for (const p of sites.posts){
    const y = Y(p.x, p.z);
    B.cyl(p.x, y + 1.6, p.z, 0.07, 3.2, C.iron);
    B.rod([p.x, y + 3.1, p.z], [p.x, y + 3.1, p.z - 0.5], 0.03, C.iron);
    B.box(C.dark, p.x, y + 3.0, p.z - 0.5, 0.26, 0.3, 0.26);
    if (p.lit) near.add(p.x, y + 3.0, p.z - 0.5, 0xffc060, 1.6, 0.1);
  }

  /* ---- shrines ---- */
  for (const sh of sites.shrines){
    const {x0, x1, z0, z1} = sh.rect, x = (x0 + x1) / 2, z = (z0 + z1) / 2, y = Y(x, z);
    B.box(C.stone2, x, y + 0.25, z, 1.8, 0.5, 1.8);
    B.box(C.stone, x, y + 1.05, z, 1.1, 1.1, 1.1);
    B.box(C.black, x, y + 1.1, z - 0.56, 0.6, 0.6, 0.04);                       // the niche, facing the road
    B.cone(C.roof, x, y + 2.05, z, 1.05, 0.9);
    for (const [dx, c] of [[-0.18, C.crate], [0.18, C.paint]]) B.box(c, x + dx, y + 0.85, z - 0.62, 0.14, 0.1, 0.14);   // offerings
    near.add(x, y + 1.0, z - 0.5, 0xffb44a, 1.5, 0.07);
  }

  /* ---- cargo heaps ---- */
  for (const h of sites.heaps){
    const {x0, x1, z0, z1} = h.rect, x = (x0 + x1) / 2, z = (z0 + z1) / 2, y = Y(x, z), r = rng(h.seed), w = x1 - x0, d = z1 - z0;
    if (h.kind === 0){            // stacked crates
      for (let i = 0; i < 6; i++) B.box(i % 2 ? C.crate : C.crate2, x + (r() - 0.5) * (w - 1.2), y + 0.4 + (i > 3 ? 0.8 : 0), z + (r() - 0.5) * (d - 1.2), 1.2, 0.8, 1.0, 0, r() * 0.6, 0);
    } else if (h.kind === 1){     // barrels
      for (let i = 0; i < 7; i++) B.cyl(x + (r() - 0.5) * (w - 0.8), y + 0.5 + (i > 4 ? 1 : 0), z + (r() - 0.5) * (d - 0.8), 0.42, 1.0, i % 2 ? C.wood : C.crate2);
    } else {                      // a tarped pile with a few sacks at its foot
      B.box(C.tarp, x, y + 0.7, z, w - 0.3, 1.4, d - 0.3, 0, r() * 0.3, 0.05);
      for (let i = 0; i < 3; i++) B.ball(C.pack, x + (r() - 0.5) * w, y + 0.28, z - d / 2 - 0.1 + r() * 0.2, 0.42);
    }
  }

  /* ---- overturned carts ---- */
  for (const w of sites.wrecks){
    const {x0, x1, z0, z1} = w.rect, x = (x0 + x1) / 2, z = (z0 + z1) / 2, y = Y(x, z), s = w.flip ? -1 : 1;
    B.box(C.wood, x, y + 1.0, z, 3.6, 0.35, 2.1, Math.PI * 0.46, 0.15 * s, 0);      // the bed, on its side, its underside facing the road's south
    B.box(C.tarp, x - 0.4 * s, y + 0.4, z + 0.3, 3.0, 0.5, 1.6, 0.2, 0.3, 0.1);     // the torn tarp under it
    for (const dx of [-1.2, 1.2]) B.rod([x + dx, y + 1.0 + dx * 0.15, z + 1.2], [x + dx, y + 1.0 + dx * 0.15, z + 1.36], 0.6, C.iron);   // the wheels, up in the air
    B.rod([x - 0.5 * s, y + 1.6, z], [x + 2.2 * s, y + 0.4, z + 0.3], 0.08, C.wood2);   // the broken drawbar
    for (const [dx, dz, ry] of [[-2.2, 1.2, 0.4], [-1.6, -1.1, 1.1], [1.2, 1.5, 0.2]]) B.box(C.crate, x + dx * s, y + 0.4, z + dz, 1.1, 0.8, 0.9, 0, ry, 0);   // spilled crates
  }

  /* ---- Whitelamp Hollow: the households' roofs and one white door light each, and a pale glow over the whole settlement ---- */
  const hl = hollowLights(T, spec), hr = rng(4950);
  hl.lots.houses.forEach((h, i) => {
    const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, y = Y(cx, cz);
    B.box(C.wall, cx, y + h.h / 2, cz, h.x1 - h.x0, h.h, h.z1 - h.z0);
    B.box(i % 2 ? C.roof : C.roof2, cx, y + h.h + 0.2, cz, h.x1 - h.x0 + 0.6, 0.35, h.z1 - h.z0 + 0.6, 0, 0, (hr() - 0.5) * 0.12);   // patched cloth and box-plank roofs
    const [lx, lz] = hl.lights[i];
    landmarks.add(lx, y + 1.5, lz, WHITE, 3.6, 0.12, 0.9);
  });
  const mid = {x: (hl.lots.hx0 + hl.lots.hx1) / 2, z: (hl.lots.hz0 + hl.lots.hz1) / 2}, my = Y(mid.x, mid.z);
  const glows = [[520, 14], [240, 8]].map(([sz, y]) => {   // the pale cloud of light over the settlement (README: from the ridge it is the only pure white on the valley floor)
    const s = new THREE.Sprite(new THREE.SpriteMaterial({map: halo, color: WHITE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false}));
    s.scale.set(sz, sz * 0.5, 1); s.position.set(mid.x, my + y, mid.z); group.add(s); return s;
  });
  const lanes = []; for (let k = 0; k < 6; k++) lanes.push([hl.lots.gate.x + (k % 2 ? 4 : -4), hl.lots.gate.z + 8 + k * 9]);   // the gate lane's lamps
  for (const [x, z] of lanes) landmarks.add(x, Y(x, z) + 2.6, z, WHITE, 2.4, 0.13, 0.9);

  B.flush(group, material, {chunk: 160, castShadow: false});
  for (const s of sets.slice(0, 3)) s.done();

  /* ---- the caravans: four InstancedMeshes (box / cylinder / ball / wheel disc), every part of every unit has a fixed slot ---- */
  const geom = {box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 10), ball: new THREE.SphereGeometry(1, 10, 7)};
  const part = (g, col, x, y, z, sx, sy, sz, rx = 0) => ({g, col, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz))});
  const wheels = (y, hx, hz) => [-1, 1].flatMap(a => [-1, 1].map(b => part('cyl', C.dark, a * hx, y, b * hz, 0.6, 0.15, 0.6, Math.PI / 2)));
  const UNIT = tarp => [
    [part('cyl', 0x2c3a46, 0, 0.85, 0, 0.22, 1.3, 0.22), part('ball', C.skin, 0, 1.7, 0, 0.15, 0.15, 0.15), part('cyl', C.wood2, 0.3, 1.1, 0.28, 0.025, 2.2, 0.025)],
    [part('box', C.hide, 0, 1.1, 0, 2.6, 1.0, 1.3), part('ball', C.hide, -0.1, 1.7, 0, 1.4, 0.7, 0.8), part('ball', C.hide, 1.5, 1.0, 0, 0.4, 0.35, 0.35),
      ...[-1, 1].flatMap(a => [-1, 1].map(b => part('cyl', C.dark, a * 0.8, 0.4, b * 0.5, 0.15, 0.8, 0.15)))],
    [part('box', C.wood, 0, 0.95, 0, 3.8, 0.35, 2.1), part('box', tarp, 0, 1.9, 0, 3.4, 1.3, 1.9), part('box', C.wood2, 2.3, 0.7, 0, 1.2, 0.1, 0.12), ...wheels(0.6, 1.2, 1.1)],
    [part('box', C.wood, 0, 0.95, 0, 3.8, 0.35, 2.1), part('box', tarp, 0, 1.9, 0, 3.4, 1.3, 1.9), part('box', C.wood2, 2.3, 0.7, 0, 1.2, 0.1, 0.12), ...wheels(0.6, 1.2, 1.1)],
    [part('cyl', 0x46372c, 0, 0.8, 0, 0.22, 1.2, 0.22), part('ball', C.skin, 0, 1.55, 0, 0.15, 0.15, 0.15), part('box', C.pack, -0.28, 1.2, 0, 0.5, 0.8, 0.7)]
  ];
  const lampAt = [[0.3, 2.25, 0.28], [0, 0, 0], [0, 0, 0], [-2.0, 1.6, 1.0], [0.25, 1.5, 0.3]];   // where each unit's lantern hangs: lead, (beast none), (wagon A none), last wagon, porter
  const slots = {box: [], cyl: [], ball: []}, caravans = [];
  for (let i = 0; i < CARAVANS; i++){
    const tarp = i % 3 === 0 ? dim(CARAVAN_COL[(i >> 1) % 4], 0.3) : C.tarp, units = UNIT(tarp).map(ps => ps.map(p => { slots[p.g].push(p); return {p, idx: slots[p.g].length - 1}; }));
    caravans.push({i, units, col: CARAVAN_COL[(i >> 1) % 4]});
  }
  const mesh = {};
  for (const g of ['box', 'cyl', 'ball']){
    mesh[g] = new THREE.InstancedMesh(geom[g], material, slots[g].length); mesh[g].frustumCulled = false; mesh[g].castShadow = mesh[g].receiveShadow = false;
    slots[g].forEach((p, k) => mesh[g].setColorAt(k, new THREE.Color(p.col)));
    for (let k = 0; k < slots[g].length; k++) mesh[g].setMatrixAt(k, new THREE.Matrix4().makeScale(0, 0, 0));
    group.add(mesh[g]);
  }
  for (const c of caravans) mover.add(0, -999, 0, c.col, 0, 0.1), mover.add(0, -999, 0, c.col, 0, 0.1), mover.add(0, -999, 0, WHITE, 0, 0.1);
  mover.done();
  const rects = caravans.map(() => OFF.map(() => ({x0: FAR, x1: FAR, z0: FAR, z1: FAR})));
  const fixed = sites.rects.map(r => ({...r}));
  for (const c of caravans) c.rect = false;   // the boxes start out at FAR (above)
  const base = new THREE.Matrix4(), out = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const allRects = [...fixed, ...rects.flat(), ...hl.lots.houses.map(h => ({x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z1}))];

  return {
    stones, sites, rects: allRects, caravans: rects,
    enter(){ spec.blockers = [...(spec.blockers || []), ...allRects]; },
    exit(){ spec.blockers = (spec.blockers || []).filter(r => !allRects.includes(r)); for (const r of rects.flat()) r.x0 = r.x1 = r.z0 = r.z1 = FAR; for (const c of caravans) c.rect = false; },
    update(t, noon, px, pz){
      const lit = 1 - 0.92 * noon, cam = G.app3d, pr = cam ? cam.renderer.getPixelRatio() : 1, fovT = Math.tan(ctx.camera.fov * Math.PI / 360);
      const scale = G.size.h * pr / 2 / fovT;
      for (const s of sets){ s.mat.uniforms.uK.value = lit; s.mat.uniforms.uScale.value = scale; s.beadMat.color.setScalar(0.3 + HOT * (1 - noon)); }
      const d = Math.hypot(px - mid.x, pz - mid.z), away = clamp01((d - 40) / 220);   // no wash across your face once you are inside it
      for (const g of glows) g.material.opacity = 0.55 * lit * away;
      for (const c of caravans){
        const lead = caravanLead(c.i, t, E);
        c.units.forEach((parts, u) => {
          const x = unitX(lead, u), z = T.roadZ(x) + lead.dir * LANE, f = routeFade(x, E), y = Y(x, z) + (u === 1 || u === 0 || u === 4 ? Math.abs(Math.sin(t * 3 + c.i + u)) * 0.04 : 0);
          const dz = (T.roadZ(x + 1) - T.roadZ(x - 1)) / 2 * lead.dir, th = -Math.atan2(dz, lead.dir);
          base.compose(P.set(x, y, z), q.setFromAxisAngle(UP, th), V.set(f, f, f));
          for (const {p, idx} of parts) mesh[p.g].setMatrixAt(idx, out.multiplyMatrices(base, p.m));
        });
        const inReach = Math.abs(lead.x - px) < RECT_REACH + OFF[4];
        if (inReach){
          c.rect = true;
          unitRects(T, c.i, t, E).forEach((n, u) => Object.assign(rects[c.i][u], n || {x0: FAR, x1: FAR, z0: FAR, z1: FAR}));
        } else if (c.rect){ for (const r of rects[c.i]) r.x0 = r.x1 = r.z0 = r.z1 = FAR; c.rect = false; }
        const k = c.i * 3, lampPos = (u, slot, hex, sz, bead) => {
          const x = unitX(lead, u), z = T.roadZ(x) + lead.dir * LANE, f = routeFade(x, E), la = lampAt[u], sg = lead.dir;
          mover.set(k + slot, x + sg * la[0], Y(x, z) + la[1], z + sg * la[2], hex, sz * f, bead * f);
        };
        lampPos(0, 0, c.col, 1.7, 0.13); lampPos(3, 1, c.col, 1.2, 0.1); lampPos(4, 2, WHITE, 1.3, 0.1);
      }
      for (const g of ['box', 'cyl', 'ball']) mesh[g].instanceMatrix.needsUpdate = true;
      mover.touch();
    }
  };
}
