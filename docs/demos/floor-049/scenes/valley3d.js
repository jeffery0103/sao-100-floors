// Owner: valley-floor builder. 3D half of scene "valley": road, the traffic and roadside props (scenes/roadside.js), four riveted pillars, the night beam, the low brace
// (truss-spider nest), the sawn-off ladders, truss spiders, moths, the held lantern, the west gate and the east cargo ramp.
// It only DRAWS. The rules (glare, spider clock, grabs) stay in features/valley.js / world-engine.js; every number the setting files give
// is read from G.spec or render/terrain.js (STRUCTURE, pillarSites, stoneSites, laybySites). The few constants below are stage choices
// the setting files do not give (how deep the beam truss is, how many panels a pillar has ...).
// The valley's night fog is the point of this floor: nothing here is lit or glows beyond the fog except where a pillar or beam rises above it.
import {lookAt} from '../daycycle.js';
import {shadowBand} from '../world-engine.js';
import {swingPhase, swingHits, SWING_TOTAL, SPIDER_R, DEATH_S} from './sword.js';
import {buildPillars, makePillarMaterial, rng} from './pillars.js';
import {buildRoadside} from './roadside.js';
import {buildGroundwork} from './groundwork.js';
import {buildProps} from './props.js';
import {buildCanopy} from './canopy.js';

const BEAM_DEPTH = 18, BRACE_DEPTH = 12, BRACE_WIDTH = 9;   // truss heights/widths the setting does not give
const HUNTER_SCALE = 0.85;       // the spider that crawls in at you is a little smaller than the nest spiders (presentation)
const CARAVAN = [0xffb44a, 0x7a86ff, 0x3fd1b0, 0xff5a4a];   // amber, indigo, teal, scarlet (environment.yaml night_ambient_source)
const HOT = 8;
const LAMP_COL = {coloured: 0xffb44a, white: 0xeef3ff};
const C = {steel: 0x2a323c, steel2: 0x242b34, rib: 0x1d242d, core: 0x07090c, rivet: 0x5b7088, truss: 0x1a2028, slab: 0x040507,
  earth: 0x3a352f, stone: 0x6e6a62, stone2: 0x56524b, silk: 0x9aa0a8, wood: 0x4a3b2a, cut: 0xd9dde2, tower: 0x23272e, band: 0x343a43};

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => t * t * (3 - 2 * t);
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

export function makeValleyScene3D(){
  let S = null;   // everything built in build()

  /* ------------------------------------------------------------------ build */
  function build(ctx){
    const {THREE, group, G, batcher: B, terrain: T, material, spec} = ctx;
    const ST = T.STRUCTURE, pillars = T.pillarSites(spec), rand = rng(49), glow = [];
    S = {ctx, THREE, t: 0, glow, lastLost: 0, prev: null, haul: null, moth: 0, lampFlick: 0};
    group.add(T.buildTerrain(THREE, spec, material, {roadMarks: true}));

    const high = makePillarMaterial(material);

    const {nests} = buildPillars(B, T, spec, {rand});

    /* ---- trusses: night beam (nightBeamY, nightBeamWidth) and low brace (lowBraceY) between neighbouring pillars ---- */
    function truss(a, b, y0, width, depth, bay, chordR, webR, col, slab){
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, nx = -uz, nz = ux, w = width / 2, y1 = y0 + depth;
      const P = (s, t, y) => [a.x + ux * s + nx * t, y, a.z + uz * s + nz * t], n = Math.max(1, Math.round(len / bay)), step = len / n;
      for (const t of [-w, w]) for (const y of [y0, y1]) B.rod(P(0, t, y), P(len, t, y), chordR, col);
      for (let k = 0; k <= n; k++){
        const s = k * step; B.rod(P(s, -w, y0), P(s, w, y0), webR, col); B.rod(P(s, -w, y1), P(s, w, y1), webR, col);
        for (const t of [-w, w]) B.rod(P(s, t, y0), P(s, t, y1), webR, col);
      }
      for (let k = 0; k < n; k++){
        const s0 = k * step, s1 = s0 + step;
        for (const t of [-w, w]) k % 2 ? B.rod(P(s0, t, y0), P(s1, t, y1), webR, col) : B.rod(P(s0, t, y1), P(s1, t, y0), webR, col);
        B.rod(P(s0, -w, y0 - 0.3), P(s1, w, y0 - 0.3), webR, col); B.rod(P(s0, w, y0 - 0.3), P(s1, -w, y0 - 0.3), webR, col);
        B.rod(P(s0, -w, y1), P(s1, w, y1), webR, col);
      }
      if (slab) B.box(slab, a.x + ux * len / 2, y0 + 0.35, a.z + uz * len / 2, len, 0.7, width, 0, Math.atan2(-uz, ux), 0);
    }
    const ring = [[0, 1], [1, 2], [2, 3], [3, 0]];   // pillarSites order: east-north, west-north, west-south, east-south
    const endPt = (p, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z), k = p.radius * 0.92 / d; return {x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k}; };
    for (const [i, j] of ring){
      const p = pillars[i], q = pillars[j];
      truss(endPt(p, q), endPt(q, p), p.footY + ST.nightBeamY, ST.nightBeamWidth, BEAM_DEPTH, 20, 0.9, 0.45, C.truss, C.slab);
      truss(endPt(p, q), endPt(q, p), p.footY + ST.lowBraceY - BRACE_DEPTH / 2, BRACE_WIDTH, BRACE_DEPTH, 18, 0.5, 0.28, C.truss, C.rib);
    }
    B.flush(group, high, {chunk: 64});

    /* ---- the three passing bays (避讓台) ---- */
    for (const l of T.laybySites(spec)){
      const rz = T.roadZ(l.x), zE = rz + 5.5 + l.extra + 0.6;
      for (let x = l.x - l.length / 2; x <= l.x + l.length / 2; x += 3.4) B.box(C.stone2, x, T.surfaceY(x, zE, spec) + 0.3, zE, 1.2, 0.6, 0.8, 0, rand() * 0.4, 0);
      const pa = [l.x - l.length / 2, zE], pb = [l.x + l.length / 2, zE];
      for (const [x, z] of [pa, pb]){ const y = T.surfaceY(x, z, spec); B.cyl(x, y + 1.1, z, 0.16, 2.2, C.wood); glow.push({x, y: y + 2.4, z, c: CARAVAN[0], r: 0.14, size: 3}); }
      B.rod([pa[0], T.surfaceY(pa[0], zE, spec) + 1.5, zE], [pb[0], T.surfaceY(pb[0], zE, spec) + 1.5, zE], 0.035, C.wood);
      for (const dx of [-7, 8]) B.box(C.wood, l.x + dx, T.surfaceY(l.x + dx, zE - 3, spec) + 0.45, zE - 3, 2.4, 0.9, 1.1);   // a hitching block each end
    }
    /* ---- east end: cargo ramp (the terrain climbs to the ridge) with lamp posts, and the transfer gantry at its foot ---- */
    for (let k = 1; k <= 20; k++){
      const x = -k * 42;
      for (const sg of [-1, 1]){
        const z = T.roadZ(x) + sg * 8.5, y = T.surfaceY(x, z, spec);
        B.cyl(x, y + 1.1, z, 0.14, 2.2, C.wood);
        if (k > 1) { const x2 = -(k - 1) * 42, z2 = T.roadZ(x2) + sg * 8.5; B.rod([x, y + 2, z], [x2, T.surfaceY(x2, z2, spec) + 2, z2], 0.03, C.wood); }
        glow.push({x, y: y + 2.4, z, c: CARAVAN[k % CARAVAN.length], r: 0.14, size: 3.4});
      }
    }
    B.flush(group, material, {chunk: 48});
    // the two landmarks (east gantry, west tower) go with the pillar fog: it is capped, so they stay a dim silhouette through any fog, like the pillars
    {
      const gx = -14, rz = T.roadZ(gx), y = T.surfaceY(gx, rz, spec);
      for (const sg of [-1, 1]){ B.cyl(gx, y + 15, rz + sg * 20, 1.1, 30, C.rib); B.box(C.rib, gx, y + 1.5, rz + sg * 20, 4, 3, 4); }
      B.box(C.rib, gx, y + 30.6, rz, 2.4, 2.4, 44); B.box(C.truss, gx, y + 28.2, rz, 0.6, 2.4, 42);   // the east landmark: a portal gantry tall enough to read through the fog
      glow.push({x: gx + 1.4, y: y + 26.5, z: rz, c: CARAVAN[0], r: 0.25, size: 5});
      for (let k = 0; k < 16; k++){ const z = rz + (rand() < 0.5 ? -1 : 1) * (11 + rand() * 7), x = gx - 4 - rand() * 18; B.box(C.wood, x, T.surfaceY(x, z, spec) + 0.55 + (k % 3 === 2 ? 1.1 : 0), z, 1.8, 1.1, 1.3, 0, rand() * 3); }
    }
    /* ---- west end: the 140 m pass, a seven-storey warehouse tower across it with the road tunnelling through the base ---- */
    {
      const {gx, gd} = T.towerSite(spec), H = 66, face = gx - gd / 2, rz = T.roadZ(gx);
      let zA = null, zB = null;
      for (let z = -80; z <= 200; z += 2) if (T.valleyHeight(gx, z, spec) < 10){ if (zA === null) zA = z; zB = z; }
      zA = (zA ?? -42) - 2; zB = (zB ?? 98) + 2;
      const yB = T.surfaceY(gx, rz, spec) - 4, slab = (z0, z1, y0, y1, col) => B.box(col, gx, (y0 + y1) / 2, (z0 + z1) / 2, gd, y1 - y0, z1 - z0);
      slab(rz + 8, zB, yB, yB + H + 4, C.tower); slab(zA, rz - 8, yB, yB + H + 4, C.tower); slab(rz - 8, rz + 8, yB + 11, yB + H + 4, C.tower);
      for (const sg of [-1, 1]) B.box(C.band, face - 0.4, yB + 6.5, rz + sg * 8.4, 1.2, 13, 1.6);   // portal frame
      B.box(C.band, face - 0.4, yB + 11.5, rz, 1.2, 1.8, 18);
      for (let f = 1; f <= 7; f++) B.box(C.band, face - 0.35, yB + 4 + f * 9, (zA + zB) / 2, 0.7, 1, zB - zA);   // storey bands
      for (let f = 0; f < 6; f++) for (let z = zA + 6; z < zB - 4; z += 9) if (Math.abs(z - rz) > 12 || f > 0) B.box(C.core, face - 0.15, yB + 9 + f * 9 + 4.5, z, 0.5, 2.4, 3.6);   // slits, all dark: abandoned
      for (const z of [zA + 30, (zA + zB) / 2, zB - 25]) B.rod([face - 1, yB + 52, z], [face - 34, yB + 5, z], 0.9, C.truss);   // transfer chutes down the front
      for (let k = 0; k < 5; k++) B.box(C.rib, gx - 8 + k * 4, yB + H + 12, zA + 20 + k * (zB - zA - 40) / 4, 6, 16, 6);   // hoist wells above the roof
      B.rod([gx, yB + H + 4, zA + 20], [gx, yB + H + 40, zA + 20], 0.6, C.truss); B.rod([gx, yB + H + 40, zA + 20], [gx - 30, yB + H + 40, zA + 20], 0.5, C.truss);
      glow.push({x: face - 1.6, y: yB + 12.5, z: rz - 8.4, c: CARAVAN[0], r: 0.3, size: 6}, {x: face - 1.6, y: yB + 12.5, z: rz + 8.4, c: CARAVAN[0], r: 0.3, size: 6});
    }
    B.flush(group, high, {chunk: 48});

    /* ---- lamps: one instanced set of emissive beads and one halo cloud for every fixed lamp ---- */
    const halo = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
    })();
    S.halo = halo;
    S.road = buildRoadside(ctx, halo);   // caravans, lamp stalls, posts, shrines, heaps, wrecks, mile stones, the Hollow's lights (scenes/roadside.js)
    S.stones = S.road.stones;
    S.canopy = buildCanopy(ctx, rand);   // the star curtain on the dome's underside, lit at full night (scenes/canopy.js)
    S.ground = buildGroundwork(ctx);   // scree, cairns and wind-blown cloth (scenes/groundwork.js)
    S.props = buildProps(ctx);   // lanterns on the stones, set-down porters' loads, wax-sealed crates, moth lure jars (scenes/props.js)
    S.beadMat = new THREE.MeshBasicMaterial({color: 0xffffff});
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), S.beadMat, glow.length), m4 = new THREE.Matrix4(), col = new THREE.Color();
    const hp = new Float32Array(glow.length * 3), hc = new Float32Array(glow.length * 3);
    glow.forEach((l, i) => {
      beads.setMatrixAt(i, m4.makeScale(l.r, l.r, l.r).setPosition(l.x, l.y, l.z)); beads.setColorAt(i, col.setHex(l.c));
      hp.set([l.x, l.y, l.z], i * 3); hc.set([col.r, col.g, col.b], i * 3);
    });
    beads.frustumCulled = false; group.add(beads);
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3)); hg.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    S.haloMat = new THREE.PointsMaterial({size: 3.2, map: halo, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false});
    const hpts = new THREE.Points(hg, S.haloMat); hpts.frustumCulled = false; group.add(hpts);
    S.stoneLight = new THREE.PointLight(0xffb44a, 0, 20, 1); group.add(S.stoneLight);

    /* ---- the pillar shadow stretch (stones 4-5, shadowBand(spec)) painted on the floor, so you can see whether you stand in it ---- */
    {
      const [a, b] = shadowBand(spec), fe = 24, x0 = a - fe, x1 = b + fe, z0 = -46, z1 = 262, nx = Math.ceil((x1 - x0) / 4), nz = Math.ceil((z1 - z0) / 4);
      const pos = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2), idx = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++){
        const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, k = j * (nx + 1) + i;
        pos.set([x, T.surfaceY(x, z, spec) + 0.45, z], k * 3); uv.set([i / nx, j / nz], k * 2);
        if (i < nx && j < nz) idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
      const c = document.createElement('canvas'); c.width = 256; c.height = 4; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0), f = fe / (x1 - x0);
      gr.addColorStop(0, '#000'); gr.addColorStop(f, '#fff'); gr.addColorStop(1 - f, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 256, 4);
      S.bandMat = new THREE.MeshBasicMaterial({color: 0x000000, alphaMap: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
      const mesh = new THREE.Mesh(geo, S.bandMat); mesh.renderOrder = 1; mesh.frustumCulled = false; group.add(mesh);
    }

    /* ---- truss spiders: dark bodies, eight jointed legs, red eyes, a silk line to their nest ---- */
    {
      const sph = new THREE.SphereGeometry(1, 10, 8), leg = new THREE.CylinderGeometry(1, 1, 1, 5).translate(0, 0.5, 0), line = new THREE.CylinderGeometry(1, 1, 1, 4);
      const dark = new THREE.MeshLambertMaterial({color: 0x15181d}), eye = new THREE.MeshBasicMaterial({color: new THREE.Color(0xff3a2a).multiplyScalar(HOT * 2), fog: false}), silk = new THREE.MeshBasicMaterial({color: C.silk, transparent: true, opacity: 0.75}), glint = new THREE.MeshBasicMaterial({color: 0x8fa0b8, transparent: true, opacity: 0.3, fog: false});
      const mesh = (g, m, parent, x, y, z, sx, sy = sx, sz = sx) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; };
      const makeBody = () => {
        const g = new THREE.Group(); mesh(sph, dark, g, 0.5, 0, 0, 0.8); mesh(sph, dark, g, -1.1, 0.15, 0, 1.5, 1.1, 1.1);
        const eyes = [mesh(sph, eye, g, 1.25, 0.28, 0.24, 0.11), mesh(sph, eye, g, 1.25, 0.28, -0.24, 0.11)];
        const legs = Array.from({length: 8}, (_, k) => {
          const a = (k < 4 ? -1 : 1) * (0.45 + (k % 4) * 0.65), base = new THREE.Group(); base.position.set(0.3, 0, 0); base.rotation.y = a;
          const fem = new THREE.Group(); base.add(fem); const fm = mesh(leg, dark, fem, 0, 0, 0, 0.1, 1.7, 0.1); fm.rotation.z = -Math.PI / 2;
          const tib = new THREE.Group(); tib.position.set(1.7, 0, 0); fem.add(tib); const tm = mesh(leg, dark, tib, 0, 0, 0, 0.08, 2.3, 0.08); tm.rotation.z = -Math.PI / 2;
          g.add(base); return {fem, tib, k};
        });
        return {g, legs, eyes};
      };
      S.spiders = nests.map((n, i) => {
        const {g, legs, eyes} = makeBody();
        g.scale.setScalar(1.15); g.visible = true; group.add(g);
        const thread = new THREE.Mesh(line, silk), glintLine = new THREE.Mesh(line, glint); group.add(thread, glintLine);
        const rest = new THREE.Vector3(n.ax + Math.cos(n.th) * 1.2, n.ay + 1.3, n.az + Math.sin(n.th) * 1.2), pos = rest.clone();
        return {g, legs, eyes, thread, glintLine, n, rest, pos, anchor: new THREE.Vector3(n.ax, n.ay, n.az), hang: new THREE.Vector3(n.hx, n.hy, n.hz), desc: 0, seed: i * 1.7};
      });
      // the hunter: the one spider that really crawls along the ground at you (state in G.state.ext.valley.spider, rules in features/valley.js)
      S.hunter = makeBody(); S.hunter.g.scale.setScalar(HUNTER_SCALE); S.hunter.g.visible = false; group.add(S.hunter.g);
      S.crate = new THREE.Group(); mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({color: C.wood}), S.crate, 0, 0, 0, 1.4, 1, 1);
      mesh(sph, new THREE.MeshLambertMaterial({color: C.silk}), S.crate, 0, 0.1, 0, 1.1, 0.8, 0.9); S.crate.visible = false; group.add(S.crate);
    }

    /* ---- moths and the held lantern ---- */
    {
      const n = 46, mp = new Float32Array(n * 3), mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
      S.mothSeed = Array.from({length: n}, () => ({a: rand() * 6.28, r: 0.6 + rand() * 1.8, h: (rand() - 0.5) * 1.5, w: 1.5 + rand() * 3, p: rand() * 6.28}));
      S.mothMat = new THREE.PointsMaterial({size: 0.06, map: halo, color: new THREE.Color(0xfff1c8).multiplyScalar(HOT), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending});
      S.moths = new THREE.Points(mg, S.mothMat); S.moths.frustumCulled = false; group.add(S.moths);
      const lam = S.lamp = new THREE.Group(), dk = new THREE.MeshLambertMaterial({color: 0x1b1d22, fog: false});
      for (const [y, h, r] of [[-0.12, 0.04, 0.085], [0.12, 0.04, 0.085]]){ const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), dk); c.position.y = y; lam.add(c); }
      for (const a of [0, 1.57, 3.14, 4.71]){ const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 4), dk); c.position.set(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07); lam.add(c); }
      const bail = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 4, 12, Math.PI), dk); bail.position.y = 0.14; lam.add(bail);
      S.glass = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({color: 0xffb44a, fog: false})); lam.add(S.glass);
      const sp = (size, op) => new THREE.Sprite(new THREE.SpriteMaterial({map: halo, color: 0xffb44a, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false}));
      S.glow1 = sp(0.5, 0.9); S.glow1.scale.setScalar(0.5); S.glow2 = sp(2.4, 0.22); S.glow2.scale.setScalar(2.4); lam.add(S.glow1, S.glow2);
      group.add(lam);
      // the lantern's pool on the ground: a flat additive disc, bright under you, a clear falloff and a thin rim where the light stops (radius = this phase's visibility, at most 12 m)
      const pc = document.createElement('canvas'); pc.width = pc.height = 128; const pg = pc.getContext('2d'), pr = pg.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [o, a] of [[0, 0.5], [0.35, 0.34], [0.75, 0.12], [0.9, 0.08], [0.94, 0.3], [0.985, 0.2], [1, 0]]) pr.addColorStop(o, `rgba(255,255,255,${a})`);
      pg.fillStyle = pr; pg.fillRect(0, 0, 128, 128);
      S.pool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(pc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3}));
      S.pool.renderOrder = 2; S.pool.frustumCulled = false; group.add(S.pool);
      S.light = new THREE.PointLight(0xffb44a, 0, 8, 1); group.add(S.light);
      S.sense = new THREE.PointLight(0x7080a0, 0, spec.night.detectM, 1); group.add(S.sense);   // what you can still make out with no lantern: spec.night.detectM
    }

    /* ---- screen overlays: glare veil, beam gloom, shadow / under-beam badge ---- */
    {
      const view = document.getElementById('view'), mk = css => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;pointer-events:none;display:none;' + css; view.appendChild(d); return d; };
      S.veil = mk('inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(255,247,225,0) 18%,rgba(255,247,225,.92) 100%);opacity:0');
      S.gloom = mk('inset:0;background:radial-gradient(ellipse at 50% 40%,rgba(2,3,6,.55) 10%,rgba(2,3,6,.95) 100%);opacity:0');
      S.badge = mk('left:50%;transform:translateX(-50%);padding:5px 14px;border-radius:14px;font-size:13px;background:rgba(10,12,18,.8);border:1px solid rgba(160,200,255,.35);color:#cfe6ff;white-space:nowrap');
      S.hint = mk('left:50%;transform:translateX(-50%);max-width:80%;padding:8px 16px;border-radius:14px;font-size:15px;line-height:1.5;text-align:center;background:rgba(10,12,18,.82);border:1px solid rgba(255,200,120,.45);color:#fff3da;transition:opacity .4s');
      S.badge.classList.add('pill'); S.hint.classList.add('pill');   // index.html gives the three bottom-centre pills one shared slot above the site's backlink
    }
    /* ---- the swing: left click or F starts the timer that decides the hit; the avatar's own Slash clip (avatar3d.js) is the picture ---- */
    {
      S.sw = null;
      const swing = () => { if (S.active && !S.sw){ S.sw = {t: 0, hit: false}; G.emit('sword:swing'); } };
      document.getElementById('c').addEventListener('pointerdown', e => { if (e.button === 0 && e.pointerType === 'mouse') swing(); });   // a touch on the canvas is camera look, not a cut
      G.on('key', e => { if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey) swing(); });   // the touch layer's Swing button sends this key
    }
    S.v = {p: new THREE.Vector3(), q: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), d: new THREE.Vector3(), spin: new THREE.Quaternion()};
  }

  /* ------------------------------------------------------------------ enter / exit */
  function enter(ctx){
    ctx.cam.heading = 0;
    S.road.enter(); S.props.enter(); S.active = true; S.sw = null; S.prev = null; S.lastLost = ctx.G.state.player.lost || 0; S.haul = null; S.crate.visible = false;
    for (const el of [S.veil, S.gloom]) el.style.display = 'block';
  }
  function exit(){ S.road.exit(); S.props.exit(); S.active = false; for (const el of [S.veil, S.gloom, S.badge, S.hint]) el.style.display = 'none'; }

  /* ------------------------------------------------------------------ per frame */
  function update(ctx, dt){
    const {THREE, G, cam, spec, terrain: T} = ctx, pl = G.state.player, L = lookAt(spec, G.state.clock.tMin), v = S.v;
    const dtSim = dt * G.state.clock.speed;   // world clock: lighting, glare, the spider swarm. Legs and the lantern run on real time (walk3d).
    S.t += dt; const t = S.t;
    const x = pl.metres, z = pl.z ?? T.roadZ(x), gy = T.surfaceY(x, z, spec);
    cam.pos.set(x, gy, z);
    const h = cam.heading, fx = Math.cos(h), fz = Math.sin(h), rx = -Math.sin(h), rz = Math.cos(h);
    const [sa, sb] = shadowBand(spec), inBand = x >= sa && x <= sb, under = smooth(sa - 40, sa + 40, x) * (1 - smooth(sb - 40, sb + 40, x));
    const noon = L.noon, night = L.phase === 'full_night', dark = pl.lamp === 'dark';

    /* lantern: halo radius = this phase's valley_visibility_m, so the pool is the visibility */
    const col = LAMP_COL[pl.lamp] ?? 0x000000, vis = L.vis, reach = Math.min(vis, 40);
    const flick = pl.lamp === 'coloured' ? 1 + 0.07 * Math.sin(t * 13) + 0.05 * Math.sin(t * 5.3 + 1) : 1;
    const sway = pl.moving ? Math.sin(t * 7) * 0.025 : Math.sin(t * 1.3) * 0.006;
    const av = G.app3d && G.app3d.avatar, hand = av && av.rig ? av.hand : null;   // the lantern hangs from the avatar's left hand once the body has loaded
    const hx = hand ? hand.x : x + fx * 0.55 + rx * 0.3, hz = hand ? hand.z : z + fz * 0.55 + rz * 0.3, hy = hand ? hand.y - 0.14 : gy + 1.05 + sway;
    S.lamp.position.set(hx, hy, hz); S.lamp.scale.setScalar(0.75);
    S.light.position.set(hx, hy + 0.3, hz);
    S.light.visible = !dark;
    S.pool.visible = !dark; S.pool.position.set(hx, T.surfaceY(hx, hz, spec) + 0.12, hz); S.pool.scale.setScalar(Math.min(vis, 12) * (1 - 0.45 * under));
    S.pool.material.color.setHex(col); S.pool.material.opacity = (1 - 0.85 * noon) * flick * (vis <= 8 ? 1 : 0.5);
    if (!dark){
      S.light.color.setHex(col);
      S.light.intensity = 1.8 * reach * flick * (pl.lamp === 'white' ? 1.25 : 0.9) * (1 - 0.88 * noon) * (1 - 0.4 * under);
      S.light.distance = vis * (1 - 0.45 * under);
    }
    // full night, lantern out: you only sense what is within spec.night.detectM (yaml night_navigation.detection_range_m): a faint cold light that far, and spider eyes / silk glints beyond it stay hidden
    const senseOnly = dark && night, detectM = spec.night.detectM;
    S.sense.position.set(x, gy + 1.2, z); S.sense.distance = detectM; S.sense.intensity = senseOnly ? 0.12 * 1.8 * detectM : 0;
    S.glass.material.color.setHex(dark ? 0x23262c : col); if (!dark) S.glass.material.color.multiplyScalar(HOT);   // HOT: >1 so only light sources pass the bloom threshold
    for (const g of [S.glow1, S.glow2]){ g.visible = !dark; g.material.color.setHex(col); }
    S.glow1.material.opacity = 0.9 * (1 - 0.5 * noon) * flick; S.glow2.material.opacity = (pl.lamp === 'white' ? 0.3 : 0.2) * (1 - 0.8 * noon);

    /* moths: swarm the lit lantern; the moment it goes out they fly off and are gone */
    S.moth += ((dark ? 0 : 1) - S.moth) * damp(0.7, dt);
    const mp = S.moths.geometry.attributes.position, scatter = 1 + (1 - S.moth) * 40;
    S.mothSeed.forEach((m, i) => {
      const a = m.a + t * m.w * 0.4, r = m.r * scatter;
      mp.setXYZ(i, hx + Math.cos(a) * r, hy + 0.2 + m.h + Math.sin(t * m.w + m.p) * 0.2, hz + Math.sin(a) * r);
    });
    mp.needsUpdate = true;
    S.mothMat.opacity = clamp01(S.moth * 1.3) * (1 - noon); S.moths.visible = S.mothMat.opacity > 0.01;

    /* fixed lamps (stone lamps, ramp, bays, gate): lit through dusk and night, dull in the noon light */
    S.beadMat.color.setScalar(0.3 + 6 * (1 - noon)); S.haloMat.opacity = 1 - 0.92 * noon;
    let near = null, nd = 1e9;
    for (const s of S.stones){ const d = Math.hypot(s.x - x, s.z - z); if (d < nd){ nd = d; near = s; } }
    S.stoneLight.position.set(near.x, near.y, near.z); S.stoneLight.color.setHex(near.c);
    S.stoneLight.distance = vis * 0.6; S.stoneLight.intensity = (nd < vis * 2 ? 0.7 * reach : 0) * (1 - noon);

    S.canopy.update(L);
    S.road.update(t, noon, x, z); S.ground.update(t, x, z); S.props.update(noon, x, z);

    /* pillar shadow stretch, glare veil, under-beam gloom */
    S.bandMat.opacity = 0.58 * noon;
    S.veil.style.opacity = String(Math.pow(clamp01(pl.glare / spec.glare.max), 1.15));
    S.gloom.style.opacity = String(under * 0.5 * (night ? 0.4 : 1));
    // one pill at a time in the shared slot: the message line beats a one-time hint, which beats the zone label
    const busy = G.state.msg || (G.state.ext.valley && G.state.ext.valley.hint);
    const msg = busy ? '' : inBand && L.phase === 'direct_noon' ? G.t('core.canvas.shadow') : under > 0.6 ? G.t('core.canvas.underBeam') : '';
    if (S.badge.textContent !== msg) S.badge.textContent = msg;
    S.badge.style.display = msg ? 'block' : 'none';

    /* spiders (presentation of features/valley.js: they only hunt when spiderGrabs says so) */
    if (pl.lost > S.lastLost && S.prev){
      let best = null, bd = 1e9;
      for (const s of S.spiders){ const d = s.pos.distanceTo(v.p.set(S.prev.x, S.prev.y, S.prev.z)); if (d < bd){ bd = d; best = s; } }
      S.haul = {s: best, t: 0, from: new THREE.Vector3(S.prev.x, S.prev.y + 1.4, S.prev.z)}; S.crate.visible = true;
    }
    S.lastLost = pl.lost;
    const goDown = night && dark, hauling = S.haul && S.haul.s;
    for (const s of S.spiders){
      s.desc = clamp01(s.desc + (goDown ? 1 : -1) * Math.min(dtSim, 0.12) / 5);
      const d = ease(s.desc);
      const base = v.d.copy(s.rest).lerp(s.hang, d); base.x += Math.sin(t * 0.8 + s.seed) * 0.5 * d; base.y += Math.sin(t * 1.3 + s.seed) * 0.35 * d;
      if (hauling && S.haul.s === s) continue;
      s.pos.lerp(base, damp(3, dt));
    }
    if (hauling){   // a grab: the nearest spider takes the cargo from where you stood and winches it up its line to the nest
      const hs = S.haul; hs.t += dt / 3.2; const e = ease(Math.min(1, hs.t)), s = hs.s;
      s.pos.copy(hs.from).lerp(s.rest, e); s.pos.y += Math.sin(e * Math.PI) * 3; S.crate.position.set(s.pos.x, s.pos.y - 1.3, s.pos.z);
      if (hs.t >= 1){ S.crate.visible = false; S.haul = null; }
    }
    for (const s of S.spiders){
      const dir = v.d.copy(s.anchor).sub(s.pos), len = dir.length();
      s.g.position.copy(s.pos);
      if (len > 0.3) s.g.quaternion.setFromUnitVectors(v.up, dir.divideScalar(len)); else s.g.quaternion.identity();
      s.g.quaternion.multiply(v.spin.setFromAxisAngle(v.up, t * 0.5 + s.seed));
      const spread = 0.35 + 0.65 * s.desc;
      for (const l of s.legs){ l.fem.rotation.z = 0.5 + 0.5 * spread + Math.sin(t * 2 + l.k) * 0.036; l.tib.rotation.z = -1.5 - 0.5 * spread; }
      const mid = v.p.copy(s.anchor).add(s.pos).multiplyScalar(0.5), threadLen = s.anchor.distanceTo(s.pos);
      s.thread.visible = threadLen > 1.5; s.thread.position.copy(mid); s.thread.scale.set(0.05, threadLen, 0.05);
      s.thread.quaternion.setFromUnitVectors(v.up, v.d.copy(s.pos).sub(s.anchor).normalize());
      // a faint glint of silk the dark cannot hide: the only warning that the spiders have come down
      const unseen = senseOnly && s.pos.distanceTo(v.p.set(x, gy + 1.6, z)) > detectM;
      for (const e of s.eyes) e.visible = !unseen;
      s.glintLine.visible = s.thread.visible && s.desc > 0.3 && !unseen; s.glintLine.position.copy(s.thread.position); s.glintLine.quaternion.copy(s.thread.quaternion); s.glintLine.scale.set(0.04, threadLen, 0.04);
    }
    S.prev = {x, y: gy, z};

    /* the hunter: the spider crawling in along the ground (state: G.state.ext.valley.spider) */
    const ev = G.state.ext.valley, sp = ev && ev.spider, H = S.hunter;
    if (ev) ev.heading = h;
    if (sp){
      const sy = T.surfaceY(sp.x, sp.z, spec), dist = Math.hypot(sp.x - x, sp.z - z), k = sp.dead > 0 ? 1 - sp.dead / DEATH_S : 0;
      H.g.visible = !senseOnly || dist <= detectM;
      H.g.position.set(sp.x, sy + 1.0 * (1 - 0.6 * k), sp.z);
      H.g.rotation.set(0, -Math.atan2(z - sp.z, x - sp.x), k * Math.PI * 0.9);   // faces you; killed, it rolls onto its back
      const crawl = sp.dead > 0 ? 0 : sp.hold > 0 ? 0.3 : 1, curl = 0.6 * k;
      for (const l of H.legs){ l.fem.rotation.z = 0.9 + Math.sin(t * 12 * crawl + l.k * 1.7) * 0.25 * crawl + curl; l.tib.rotation.z = -1.9 - curl; }
    } else H.g.visible = false;

    /* the sword: a left click cuts */
    if (S.sw){
      S.sw.t += dt;
      const ph = swingPhase(S.sw.t);
      if (ph === 'strike' && sp && !(sp.dead > 0) && swingHits(x, z, h, sp.x, sp.z)) sp.dead = DEATH_S;
      if (S.sw.t >= SWING_TOTAL) S.sw = null;
    }
    /* one-time hints (picked in features/valley.js) */
    const hint = G.state.msg ? null : ev && ev.hint, txt = hint ? G.t(hint.key) : '';
    if (S.hint.textContent !== txt) S.hint.textContent = txt;
    S.hint.style.display = hint ? 'block' : 'none'; if (hint) S.hint.style.opacity = hint.left < 0.5 ? String(hint.left / 0.5) : '1';
  }

  return {
    id: 'valley', build, enter, exit, update,
    fogCool: 0.6,   // app3d.js: how far the fog colour is pulled from the sunlight's warm tint toward a cold grey-blue, so the horizon no longer matches the brown ground (visibility untouched)
    freeWalk: () => true
  };
}
