// Owner: hollow builder. 3D half of scene "white-lamp-hollow": Whitelamp Hollow on the valley floor between the four pillar feet,
// and Myujen on the south ridge crest (one street, balconies to the north, terraces to the south, the Dome Market in the middle).
// The logic half (features/hollow.js) says where the player is (ext.hollow.place = 'hollow' | 'ridge'); this file only draws and walks.
// Nothing about the rules is copied here: light comes from daycycle.lookAt(G.spec, tMin), pillar feet from terrain.pillarSites(spec),
// ground levels from the terrain functions. Sizes the yaml does not carry are in hollow-layout.js (LAYOUT), each with its source.
// Fog: the shell's valley fog (40 m at dusk) is right on the valley floor and would erase the ridge street, so every material of this scene
// switches fog off while the player is on the ridge (see setRealm).
import {lookAt} from '../daycycle.js';
import {LAYOUT, rng, rect, hollowLots, ridgeLots} from './hollow-layout.js';
import {makeNpcs, makeCanvasTex} from './hollow-npc.js';
import {buildHouse, houseDesign, crateStack, makeSink} from './buildings.js';
import {buildPillars, makePillarMaterial} from './pillars.js';
import {buildHollowGround} from './hollow-ground.js';
import {place as placePlayer} from '../walk3d.js';

export const SCENE_ID = 'white-lamp-hollow';
const FILTER = ['#ffb347', '#5c6bff', '#2fd0b0', '#ff5e5b'];   // amber, indigo, teal, scarlet (README: the four filter colours)
const STEEL = '#565c66', WARM = '#ffcf7a', WHITE = '#eef3ff';
const WOOD = ['#6b5a46', '#5a4b3a', '#7a6a52', '#4e4234'], CLOTH = ['#22252b', '#2c3138', '#4d5a6a', '#3a3f48'], PALE = ['#c9c3b0', '#aeb4b8', '#d6d0c0'], RUST = ['#8a4a36', '#a0623e', '#a08a4e'];
const WALL = ['#8a7f6e', '#9a8a72', '#7d766a', '#a08e74'], ROOF = ['#4a4038', '#3f4a52', '#5a4a3c', '#46505a'];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const pick = (r, a) => a[Math.floor(r() * a.length)];

export function makeHollowScene3D(){
  let S = null;

  function build(ctx){
    const {THREE: T, group, G, batcher: B, terrain: TR, spec} = ctx;
    if (!B || !TR){ S = {ok: false}; return; }   // render/ unavailable: the shell already shows its stand-in message
    S = {ok: true, ctx, T, G, TR, spec, place: null, yS: null, t: 0, lightT: 9, armed: {}, fogMats: [], refresh: [], blockers: [], platforms: [], lamps: []};
    const {fogMats, refresh, blockers, platforms, lamps} = S;

    // ---- materials ----
    const mat = ctx.material.clone();   // valley look, own fog switch (terrain.js does the same clone)
    mat.onBeforeCompile = ctx.material.onBeforeCompile; mat.customProgramCacheKey = ctx.material.customProgramCacheKey; mat.userData = ctx.material.userData;
    const glowMat = new T.MeshBasicMaterial({color: 0xffffff});
    fogMats.push(mat, glowMat);
    const lamCache = {};
    const lam = col => lamCache[col] || (fogMats.push(lamCache[col] = new T.MeshLambertMaterial({color: col})), lamCache[col]);
    S.glowMat = glowMat;

    // ---- queues: emissive pieces and solid pieces are flushed with different materials ----
    const SOL = [], SOLH = [], GLO = [], s = {}, sH = {}, g = {};   // SOLH: the Hollow's own solids, flushed with a bigger chunk (fewer draw calls)
    for (const k of ['box', 'cyl', 'ball', 'rock', 'cone', 'rod']){ s[k] = (...a) => SOL.push([k, a]); sH[k] = (...a) => SOLH.push([k, a]); g[k] = (...a) => GLO.push([k, a]); }
    const lampAt = (x, y, z, col = 0xeef3ff, pow = 1) => lamps.push({x, y, z, col, pow});
    const block = (x0, x1, z0, z1) => blockers.push(rect(x0, x1, z0, z1));

    // ---- text on planks (signs, plates): redrawn when the language changes ----
    const font = px => `700 ${px}px "Microsoft JhengHei","PingFang TC",system-ui,sans-serif`;
    function sign(x, y, z, w, h, text, ry, bg = '#3b3228', fg = '#e6dcc4'){
      const {tex, redraw} = makeCanvasTex(T, 512, Math.round(512 * h / w), (c, cw, ch) => {
        c.fillStyle = bg; c.fillRect(0, 0, cw, ch); c.strokeStyle = '#00000055'; c.lineWidth = 6; c.strokeRect(3, 3, cw - 6, ch - 6);
        c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(Math.round(ch * 0.46));
        c.fillText(typeof text === 'function' ? text() : G.t(text), cw / 2, ch / 2 + 2, cw - 30);
      });
      const m = new T.MeshBasicMaterial({map: tex}); fogMats.push(m);
      const p = new T.Mesh(new T.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; group.add(p); refresh.push(redraw);
      return p;
    }

    // ---- terrain (own copy: this scene is not the valley scene) ----
    const terrainMesh = TR.buildTerrain(T, spec, mat);
    group.add(terrainMesh); fogMats.push(terrainMesh.material);
    const groundY = (x, z) => TR.surfaceY(x, z, spec);   // before this scene adds its platforms

    // ==== four pillar feet (bare shafts: the valley builder owns the night beam, braces and ladders) ====
    const pillars = TR.pillarSites(spec), HL = hollowLots(pillars), RL = ridgeLots(HL.xc);
    let ridgeY = -1e9;
    for (let x = RL.X0 - 20; x <= RL.X1 + 20; x += 6) for (let z = RL.Z.edge - 6; z <= RL.Z.deckEnd + 6; z += 6) ridgeY = Math.max(ridgeY, TR.valleyHeight(x, z, spec));
    const Y = ridgeY + 0.6;   // deck level: just above the highest natural crest in the town footprint
    S.Y = Y; S.HL = HL; S.RL = RL;
    // same pillars as the valley scene (scenes/pillars.js), run up to the dome ceiling above the ridge; flushed at once with the height-thinning fog material
    {
      const hi = makePillarMaterial(ctx.material); fogMats.push(hi);
      buildPillars(B, TR, spec, {top: Y + LAYOUT.ceilingAboveRidge});
      B.flush(group, hi, {chunk: 64});
    }

    // ==== Whitelamp Hollow ====
    {
      const r = rng(4907), {xc} = HL, s = sH;   // everything in this block goes to the Hollow's batch
      // houses, the inn and the depot's roof are built in buildings.js (the setting's "遮光布與舊貨箱板拼成" roofs); the sink puts flat polygons into vertex-coloured meshes
      const sink = makeSink(T, {s, g, mat, group, fogMats});
      const footY = (b) => {   // ground under a footprint: the walls stand on the lowest corner, the footing hides the rest
        const ys = [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1], [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]].map(([x, z]) => groundY(x, z));
        return Math.min(...ys) + 0.02;
      };
      const mk = (b, kind, h, over = {}) => {
        const y0 = footY(b), design = houseDesign(b);
        sink.at((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
        buildHouse(sink, b, {kind, y0, h, design, doorW: kind === 'inn' ? 1.4 : 1.0, lamp: (x, y, z) => lampAt(x, y, z), block, ...over});
      };
      for (const hh of HL.houses) mk(hh, 'house', hh.h, {block: (x0, x1, z0, z1) => blockers.push(rect(x0, x1, z0, z1))});
      // the inn (and porters' dorm) and Oren's depot
      const innB = {...HL.inn, slope: 'x', flip: false, door: 'n', seed: 7771}, depB = {...HL.depot, slope: 'x', flip: true, door: 'n', seed: 8881};
      mk(innB, 'inn', 3.8, {block: (x0, x1, z0, z1) => blockers.push(rect(x0, x1, z0, z1))});
      {
        const b = HL.depot, hh = 3.2, y0 = groundY((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) - 0.05;   // open on the gate side: posts, a patched roof, scales, crates, poles
        mk(depB, 'house', hh, {open: ['n', 'e', 'w'], doorFace: 's', noDoor: true, design: {...houseDesign(depB), awning: false, pipe: true, line: false, pole: false, crates: false, curtain: false, gable: false, doorAt: (b.x1 - b.x0) / 2, windows: 0}, doorW: 0.01, lamp: () => {}, block: () => {}});
        for (const x of [b.x0, (b.x0 + b.x1) / 2, b.x1]) s.cyl(x, y0 + hh / 2, b.z0, 0.12, hh, '#5a4a38');
        crateStack(sink, b.x0 + 2, y0, b.z1 - 1.4, 9, r);
        s.cyl(b.x1 - 3, y0 + 1.4, b.z0 + 4, 0.06, 2.8, STEEL); s.box(STEEL, b.x1 - 3, y0 + 2.7, b.z0 + 4, 2.2, 0.08, 0.08); s.box('#5a4a38', b.x1 - 4, y0 + 1.6, b.z0 + 4, 0.5, 0.05, 0.5);
        for (let i = 0; i < 5; i++) s.rod([b.x1 - 6 - i * 0.35, y0, b.z1 - 0.5], [b.x1 - 6 - i * 0.35 - 0.2, y0 + 2.3, b.z1 - 0.3], 0.05, '#6a5238');
        block(b.x0 - 0.3, b.x1 + 0.3, b.z1 - 2.2, b.z1 + 0.3);
      }
      block(HL.inn.x0 - 0.3, HL.inn.x1 + 0.3, HL.inn.z0 - 0.3, HL.inn.z1 + 0.3);
      S.hollowSink = sink;
      sign(HL.inn.x0 + 14, groundY(HL.inn.x0, HL.inn.z0) + 3.3, HL.inn.z0 - 0.12, 4.6, 0.9, 'hollow.sign.inn', Math.PI);
      sign(HL.depot.x0 + 13, groundY(HL.depot.x0, HL.depot.z0) + 3.9, HL.depot.z0 - 0.2, 4.2, 0.8, 'hollow.sign.depot', Math.PI);
      // the way in: a plank arch with strung empty lantern frames (every lamp here kept its frame; the colour was taken)
      const gz = HL.gate.z, gy = groundY(xc, gz);
      for (const sx of [-1, 1]){ s.cyl(xc + sx * 7, gy + 1.8, gz, 0.2, 3.6, '#5a4a38'); lampAt(xc + sx * 7, gy + 3.7, gz); g.box(WHITE, xc + sx * 7, gy + 3.9, gz, 0.3, 0.4, 0.3); }
      s.box('#4a3e30', xc, gy + 3.7, gz, 14.6, 0.3, 0.3);
      for (const sx of [-1, 1]){   // footings and diagonal braces: the arch is built from the same crate timber as the roofs
        s.box('#58544c', xc + sx * 7, gy + 0.1, gz, 0.9, 0.5, 0.9); s.rod([xc + sx * 7, gy + 2.6, gz + 0.12], [xc + sx * 5.2, gy + 3.7, gz + 0.12], 0.07, '#4a3c2e'); s.rod([xc + sx * 7, gy + 2.6, gz - 0.12], [xc + sx * 5.2, gy + 3.7, gz - 0.12], 0.07, '#4a3c2e');
        for (const yy of [0.9, 1.9]) s.box('#2a2c30', xc + sx * 7, gy + yy, gz, 0.46, 0.08, 0.46);   // iron straps round the posts
      }
      sign(xc, gy + 4.6, gz - 0.1, 5, 1.0, 'hollow.title', Math.PI);
      for (let i = 0; i < 14; i++){
        const fx = xc - 6.2 + i * 0.95, fy = gy + 3.2 - Math.abs(Math.sin(i * 0.9)) * 0.1;
        s.box('#2a2c30', fx, fy, gz, 0.3, 0.42, 0.3); g.box(WHITE, fx, fy, gz - 0.02, 0.2, 0.3, 0.24);
      }
      // milestones 4 and 5 on the road shoulder
      for (const st of TR.stoneSites(spec).filter(q => q.n === 4 || q.n === 5)){
        const y0 = groundY(st.x, st.z); s.box('#8a8070', st.x, y0 + 1.2, st.z, 0.8, 2.4, 0.8);
        sign(st.x, y0 + 1.5, st.z - 0.42, 0.7, 0.55, () => G.t('hollow.canvas.stone', {n: st.n}), Math.PI, '#8a8070', '#2a2620');
      }
      S.hollowDisc = {x: xc, z: (HL.hz0 + HL.hz1) / 2, w: HL.hx1 - HL.hx0, d: HL.hz1 - HL.hz0};
    }

    // ==== Myujen on the south ridge ====
    const {X0, X1, Z, dome} = RL, mid = (X0 + X1) / 2;
    {
      const W = X1 - X0 + 16;
      s.box('#5d564c', mid, Y - 20, (Z.edge + Z.deckEnd) / 2, W, 40, Z.deckEnd - Z.edge);                 // the ledge itself
      s.box('#6e675c', mid, Y + 0.01, (Z.street0 + Z.street1) / 2, W, 0.06, Z.street1 - Z.street0);       // the street
      s.box('#4a4f57', mid, Y - 0.35, (Z.rail + Z.edge) / 2, W, 0.7, Z.edge - Z.rail);   // the cantilevered gallery slab out past the rim
      platforms.push({x0: X0 - 10, x1: X1 + 10, z0: Z.rail, z1: Z.deckEnd, y: Y});
      for (let x = X0; x < X1; x += 36){   // steel braces hung on the gallery's face, and raking struts back into the cliff
        s.rod([x, Y - 3, Z.rail - 0.3], [x + 18, Y - 24, Z.rail - 0.3], 0.5, STEEL); s.rod([x + 18, Y - 3, Z.rail - 0.3], [x, Y - 24, Z.rail - 0.3], 0.5, STEEL);
        s.rod([x, Y - 3, Z.rail - 0.3], [x + 18, Y - 3, Z.rail - 0.3], 0.5, STEEL);
      }
      for (let x = X0; x <= X1; x += 12) s.rod([x, Y - 0.7, Z.rail + 0.5], [x, Y - 22, Z.rail - 12], 0.35, STEEL);
      // north: one long run of balconies facing the valley: steel rail, low partitions, benches, awnings, hanging lamps
      for (let x = X0; x <= X1; x += 4) s.cyl(x, Y + 0.55, Z.rail + 0.3, 0.06, 1.1, STEEL);
      s.rod([X0, Y + 1.1, Z.rail + 0.3], [X1, Y + 1.1, Z.rail + 0.3], 0.07, STEEL); s.rod([X0, Y + 0.65, Z.rail + 0.3], [X1, Y + 0.65, Z.rail + 0.3], 0.05, STEEL);
      let unit = 0;
      for (let x = X0 + 6; x < X1 - 6; x += 22, unit++){
        if (x > RL.reserved.tea.x0 - 24 && x < RL.reserved.tea.x1 + 8) continue;
        s.box('#6a6256', x, Y + 0.6, Z.rail + 6, 0.25, 1.2, 11);
        s.box('#6a5238', x + 6, Y + 0.25, Z.rail + 2.2, 3, 0.5, 0.7);
        if (unit % 2 === 0){ s.box(FILTER[unit % 4], x + 8, Y + 3.3, Z.rail + 4, 9, 0.12, 6, 0.12, 0, 0); for (const px of [x + 3.6, x + 12.4]) for (const pz of [Z.rail + 1.2, Z.rail + 7]) s.cyl(px, Y + 1.6, pz, 0.07, 3.2, STEEL); }
        g.box(WARM, x + 8, Y + 3.0, Z.rail + 1.4, 0.3, 0.4, 0.3); lampAt(x + 8, Y + 3.0, Z.rail + 1.4, 0xffcf7a, 0.8);
      }
      block(X0 - 10, X1 + 10, 560, Z.rail + 0.6);   // the rail: nobody walks off the ridge
      block(X0 - 30, X0 - 1.5, 560, 900); block(X1 + 1.5, X1 + 30, 560, 900);
      // south: nineteen terraces of lamp-oil flax, each a step higher
      for (let k = 0; k < LAYOUT.terraces; k++){
        const z0 = Z.deckEnd + k * 4.5, top = Y + (k + 1) * 1.0, cz = z0 + 2.25;
        s.box('#6a6256', mid, top - 6, cz, X1 - X0, 12, 4.5);
        s.box(k % 3 === 1 ? '#6f5f78' : '#58603a', mid, top + 0.05, cz + 0.4, X1 - X0, 0.1, 3.4);   // flax, with the grey-violet of the flowering rows
        platforms.push({x0: X0 - 10, x1: X1 + 10, z0, z1: z0 + 4.5, y: top});
      }
      block(X0 - 30, X1 + 30, Z.deckEnd + LAYOUT.terraces * 4.5 + 0.2, 900);

      // houses: stone and plaster, gable roofs, warm windows
      for (const b of RL.houses){
        const rr = rng(b.seed), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0, wc = pick(rr, WALL), rise = 1.6 + rr() * 0.8;
        s.box(wc, cx, Y + b.h / 2, cz, w, b.h, d);
        if (b.h > 5.8) s.box('#4a4238', cx, Y + b.h * 0.5, cz, w + 0.15, 0.25, d + 0.15);
        const run = d / 2 + 0.5, a = Math.atan2(rise, run), len = Math.hypot(run, rise), rc = pick(rr, ROOF);
        s.box(rc, cx, Y + b.h + rise / 2, b.z0 - 0.5 + run / 2, w + 0.9, 0.22, len, -a, 0, 0);
        s.box(rc, cx, Y + b.h + rise / 2, b.z1 + 0.5 - run / 2, w + 0.9, 0.22, len, a, 0, 0);
        s.box(wc, cx, Y + b.h + rise * 0.3, cz, w - 0.1, rise * 0.6, d * 0.45); s.box(wc, cx, Y + b.h + rise * 0.7, cz, w - 0.1, rise * 0.3, d * 0.12);
        const fz = b.door === 's' ? b.z1 + 0.05 : b.z0 - 0.05, sg = b.door === 's' ? 1 : -1;
        s.box('#2a2018', cx, Y + 1.1, fz, 1.3, 2.2, 0.1);
        for (let k = 0; k < Math.floor(w / 3.5); k++) for (let fl = 0; fl < (b.h > 5.8 ? 2 : 1); fl++)
          if (!(fl === 0 && Math.abs(b.x0 + 1.8 + k * 3.5 - cx) < 1.4)) g.box(WARM, b.x0 + 1.8 + k * 3.5, Y + 1.7 + fl * 3, fz + sg * 0.03, 0.9, 1.1, 0.06);
        block(b.x0 - 0.3, b.x1 + 0.3, b.z0 - 0.3, b.z1 + 0.3);
      }
      // lamp posts down the street
      for (let x = X0 + 10; x < X1; x += 26) for (const z of [Z.street0 + 0.8, Z.street1 - 0.8]){ s.cyl(x, Y + 2, z, 0.08, 4, STEEL); g.box(WARM, x, Y + 4.1, z, 0.35, 0.45, 0.35); lampAt(x, Y + 4.1, z, 0xffcf7a, 1); }

      // the transfer gate at the east end of the street
      {
        const gz = (Z.street0 + Z.street1) / 2;
        for (const sz of [-1, 1]) s.box('#6a6256', X0 + 0.5, Y + 5, gz + sz * 6.4, 2.4, 10, 2.4);
        for (const sz of [-1, 1]) block(X0 + 0.5 - 1.7, X0 + 0.5 + 1.7, gz + sz * 6.4 - 1.7, gz + sz * 6.4 + 1.7);   // the posts are solid; 0.5 m clear of the stone
        s.box('#6a6256', X0 + 0.5, Y + 10.3, gz, 2.8, 1.4, 15.6);
        S.portal = new T.Mesh(new T.PlaneGeometry(10.4, 9), new T.MeshBasicMaterial({color: 0x9ed4ff, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false}));
        S.portal.position.set(X0 + 0.5, Y + 4.5, gz); S.portal.rotation.y = Math.PI / 2; group.add(S.portal); fogMats.push(S.portal.material);
        sign(X0 + 2.0, Y + 11.6, gz, 6, 1.1, 'hollow.sign.gate', Math.PI / 2);
      }

      // the Lamp Register (east of the market): hall, sign, and the board "Panes returned today"
      {
        const b = RL.reserved.register, cx = (b.x0 + b.x1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
        s.box('#7d766a', cx, Y + 3, (b.z0 + b.z1) / 2, w, 6, d);
        for (const sg of [-1, 1]) s.box('#4a4038', cx, Y + 6.8, (b.z0 + b.z1) / 2 + sg * d * 0.25, w + 1, 0.25, d * 0.55, -sg * 0.35, 0, 0);
        s.box('#2a2018', cx, Y + 1.2, b.z1 + 0.05, 1.8, 2.4, 0.1);
        for (const x of [cx - 6, cx + 6]) g.box(WARM, x, Y + 2.4, b.z1 + 0.03, 1.3, 1.4, 0.06);
        sign(cx, Y + 4.4, b.z1 + 0.1, 6, 1.1, 'hollow.sign.register', 0);
        block(b.x0 - 0.3, b.x1 + 0.3, b.z0 - 0.3, b.z1 + 0.3);
        const bx = b.x0 + 3.6, bz = Z.front + 1.3;   // the board
        s.box('#5b4a36', bx, Y + 1.0, bz, 2.4, 1.7, 0.12); s.cyl(bx - 1.0, Y + 0.45, bz, 0.06, 0.9, '#3a2c20'); s.cyl(bx + 1.0, Y + 0.45, bz, 0.06, 0.9, '#3a2c20');
        const tb = makeCanvasTex(T, 512, 360, (c, cw, ch) => {
          c.fillStyle = '#3d3226'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#e8e3d8'; c.textAlign = 'center'; c.font = font(54); c.fillText(G.t('hollow.canvas.board'), cw / 2, 78, cw - 30);
          c.strokeStyle = '#d8d2c4'; c.lineWidth = 4; c.lineCap = 'round';   // chalked lines: names we do not make up
          for (let i = 0; i < 4; i++){ c.beginPath(); c.moveTo(60, 140 + i * 52); c.lineTo(60 + 150 + ((i * 97) % 200), 140 + i * 52 + ((i * 13) % 7)); c.stroke(); }
        });
        const bm = new T.MeshBasicMaterial({map: tb.tex}); fogMats.push(bm); refresh.push(tb.redraw);
        const bp = new T.Mesh(new T.PlaneGeometry(2.2, 1.5), bm); bp.position.set(bx, Y + 1.0, bz + 0.07); group.add(bp);
        block(bx - 1.3, bx + 1.3, bz - 0.3, bz + 0.3);
        S.velaAt = {x: bx + 3.2, z: bz + 2.6};
      }
      // the Inn on the ridge and the oil press (steam from the louvres is the one warm cloud up here)
      {
        const b = RL.reserved.inn, cx = (b.x0 + b.x1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
        s.box('#8a7f6e', cx, Y + 4.5, (b.z0 + b.z1) / 2, w, 9, d); for (const sg of [-1, 1]) s.box('#46505a', cx, Y + 10, (b.z0 + b.z1) / 2 + sg * d * 0.25, w + 1, 0.25, d * 0.55, -sg * 0.4, 0, 0);
        for (let k = 0; k < 6; k++) for (let fl = 0; fl < 3; fl++) g.box(WARM, b.x0 + 3 + k * 4, Y + 1.8 + fl * 2.8, b.z1 + 0.03, 1.1, 1.3, 0.06);
        s.box('#2a2018', cx, Y + 1.2, b.z1 + 0.05, 1.8, 2.4, 0.1); sign(cx, Y + 3.9, b.z1 + 0.1, 5, 1.0, 'hollow.sign.ridgeinn', 0); block(b.x0 - 0.3, b.x1 + 0.3, b.z0 - 0.3, b.z1 + 0.3);
        const o = RL.reserved.oil, ox = (o.x0 + o.x1) / 2, ow = o.x1 - o.x0, od = o.z1 - o.z0;
        s.box('#7d766a', ox, Y + 3, (o.z0 + o.z1) / 2, ow, 6, od); for (const sg of [-1, 1]) s.box('#4a4038', ox, Y + 6.8, (o.z0 + o.z1) / 2 + sg * od * 0.25, ow + 1, 0.25, od * 0.55, sg * 0.35, 0, 0);
        for (let k = 0; k < 5; k++) s.box('#5a4a38', o.x0 + 3 + k * 4.5, Y + 7.9, (o.z0 + o.z1) / 2, 2.4, 0.7, 2.2);
        s.box('#2a2018', ox, Y + 1.2, o.z0 - 0.05, 2, 2.4, 0.1); sign(ox, Y + 4.2, o.z0 - 0.1, 4.6, 0.9, 'hollow.sign.oil', Math.PI); block(o.x0 - 0.3, o.x1 + 0.3, o.z0 - 0.3, o.z1 + 0.3);
        S.steam = Array.from({length: 7}, (_, i) => {
          const m = new T.Mesh(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({color: 0xf2eee6, transparent: true, opacity: 0, depthWrite: false}));
          m.userData = {i, x: o.x0 + 3 + (i % 5) * 4.5, z: (o.z0 + o.z1) / 2}; group.add(m); fogMats.push(m.material); return m;
        });
      }
      // the teahouse "Two Lamps" on the ridge edge: posts and roof, nine tables (four on the valley side), counter, hooks outside with eight lamps
      {
        const b = RL.reserved.tea, cx = (b.x0 + b.x1) / 2, d = b.z1 - b.z0, w = b.x1 - b.x0;
        for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) s.cyl(x, Y + 2, z, 0.14, 4, '#5a4a38');
        for (const sg of [-1, 1]) s.box('#4a4038', cx, Y + 4.7, (b.z0 + b.z1) / 2 + sg * d * 0.25, w + 1.2, 0.2, d * 0.55, -sg * 0.3, 0, 0);
        s.box('#3a3026', b.x0, Y + 1.3, (b.z0 + b.z1) / 2, 0.15, 2.6, d); s.box('#3a3026', b.x1, Y + 1.3, (b.z0 + b.z1) / 2, 0.15, 2.6, d);
        for (let i = 0; i < 9; i++){
          const valley = i < 4, tx = valley ? b.x0 + 4.5 + i * 5.2 : b.x0 + 3.5 + (i - 4) * 5.4, tz = valley ? b.z0 + 3 : b.z0 + 8.5;
          s.box('#6a5238', tx, Y + 0.7, tz, 1.5, 0.1, 1.5); s.cyl(tx, Y + 0.35, tz, 0.07, 0.7, '#3a2c20'); block(tx - 0.8, tx + 0.8, tz - 0.8, tz + 0.8);
        }
        const kz = b.z0 + 13.2;   // counter, a little in from the street edge; Penny stands north of it
        s.box('#6a5238', cx, Y + 0.55, kz, 11, 1.1, 1.2); s.box('#4a3a2a', cx, Y + 1.12, kz, 11.2, 0.08, 1.4); block(cx - 5.6, cx + 5.6, kz - 0.7, kz + 0.7);
        s.box('#2a2c30', cx - 1.5, Y + 2.9, kz - 2.5, 0.3, 0.42, 0.3); g.box('#4fd3b9', cx - 1.5, Y + 2.9, kz - 2.45, 0.2, 0.3, 0.24);   // her own lamp: one teal filter, two notches
        const lz = b.z0 - 0.6;   // hooks outside the valley-side window
        // the count of eight is an inference, not setting text: "seven others on credit" (npcs/penny) plus the white lamp; the colours are ours
        for (let i = 0; i < 8; i++){
          const lx = b.x0 + 2.2 + i * 3, col = i === 0 ? WHITE : FILTER[i % 4];
          s.rod([lx, Y + 3.5, lz], [lx, Y + 2.6, lz], 0.03, STEEL); s.box('#2a2c30', lx, Y + 2.35, lz, 0.36, 0.5, 0.36); g.box(col, lx, Y + 2.35, lz - 0.03, 0.26, 0.38, 0.3); lampAt(lx, Y + 2.35, lz - 0.2, new T.Color(col).getHex(), 0.5);
        }
        s.rod([b.x0, Y + 3.5, lz], [b.x1, Y + 3.5, lz], 0.05, STEEL);
        const dz = b.z1;   // above the street-side door: two lamps, one lit, one that has not been lit for eleven months
        s.box('#2a2c30', cx - 1, Y + 3.9, dz, 0.36, 0.5, 0.36); g.box(WARM, cx - 1, Y + 3.9, dz + 0.03, 0.26, 0.38, 0.3); lampAt(cx - 1, Y + 3.9, dz + 0.3, 0xffcf7a, 1);
        s.box('#2a2c30', cx + 1, Y + 3.9, dz, 0.36, 0.5, 0.36); s.box('#33363c', cx + 1, Y + 3.9, dz + 0.03, 0.26, 0.38, 0.3);
        sign(cx, Y + 5.3, b.z1 + 0.15, 6, 1.1, 'hollow.sign.tea', 0);
        S.pennyAt = {x: cx + 0.8, z: kz - 1.9};
      }
      // the Dome Market: pavement, twelve riveted ribs, dyed-glass ceiling, stalls round it, Marrie's grinding shop at the south end
      {
        const R = dome.R, yb = Y + 4.5, da = Math.PI * 2 / LAYOUT.ribs, P = (a, e) => [dome.x + R * Math.cos(e) * Math.cos(a), yb + R * Math.sin(e), dome.z + R * Math.cos(e) * Math.sin(a)];
        s.cyl(dome.x, Y + 0.04, dome.z, R + 3, 0.1, '#a39b8c');
        const ring = e => { for (let i = 0; i < LAYOUT.ribs; i++) s.rod(P(i * da, e), P((i + 1) * da, e), 0.35, STEEL); };
        ring(0); ring(Math.PI / 6); ring(Math.PI / 3);
        for (let i = 0; i < LAYOUT.ribs; i++){
          const a = i * da, f = P(a, 0);
          s.cyl(f[0], Y + 2.25, f[2], 0.75, 4.5, '#4a505a');
          let prev = f; for (let k = 1; k <= 8; k++){ const p = P(a, k / 8 * Math.PI / 2); s.rod(prev, p, 0.6, STEEL); s.ball('#707782', p[0], p[1], p[2], 0.42); prev = p; }
        }
        // glass: 12 sectors x 4 rings, each pane a little smaller than its frame so the ribs show; the same quads, projected along the sun, are the floor spots
        const panes = [];
        for (let i = 0; i < LAYOUT.ribs; i++) for (let j = 0; j < 4; j++){
          const a0 = (i + 0.07) * da, a1 = (i + 0.93) * da, e0 = (j + 0.08) * Math.PI / 8, e1 = (j + 0.92) * Math.PI / 8;
          panes.push({c: new T.Color(FILTER[(i + 2 * j) % 4]), q: [P(a0, e0), P(a1, e0), P(a1, e1), P(a0, e1)]});
        }
        const mk = () => {
          const gg = new T.BufferGeometry(), pos = new Float32Array(panes.length * 12), col = new Float32Array(panes.length * 12), idx = [];
          panes.forEach((p, n) => { p.q.forEach((v, k) => { pos.set(v, n * 12 + k * 3); col.set([p.c.r, p.c.g, p.c.b], n * 12 + k * 3); }); idx.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3); });
          gg.setAttribute('position', new T.BufferAttribute(pos, 3)); gg.setAttribute('color', new T.BufferAttribute(col, 3)); gg.setIndex(idx); return gg;
        };
        const gg = mk(); gg.computeVertexNormals();
        const glassMat = new T.MeshLambertMaterial({vertexColors: true, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false}); fogMats.push(glassMat);
        const glass = new T.Mesh(gg, glassMat); glass.castShadow = true; group.add(glass);
        S.spotGeo = mk(); S.panes = panes;
        S.spotMat = new T.MeshBasicMaterial({vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2}); fogMats.push(S.spotMat);
        S.spots = new T.Mesh(S.spotGeo, S.spotMat); S.spots.frustumCulled = false; S.spots.renderOrder = 6; S.spots.visible = false; group.add(S.spots);
        sign(dome.x, yb + 1.6, dome.z - R - 0.2, 7, 1.2, 'hollow.sign.market', Math.PI);
        // stalls round the dome (counter, awning in a filter colour, crates)
        for (const st of RL.stalls){
          const sr = rng(st.seed), c = FILTER[Math.floor(sr() * 4)];
          s.box(pick(sr, WOOD), st.x, Y + 0.5, st.z, 2.4, 1, 1.4); s.box(c, st.x, Y + 2.7, st.z - 0.2, 3.1, 0.1, 2.4, 0.18, 0, 0);
          for (const px of [-1.4, 1.4]) s.cyl(st.x + px, Y + 1.3, st.z - 1.1, 0.05, 2.6, '#3a2c20');
          if (sr() < 0.5) s.box(pick(sr, WOOD), st.x + 0.4, Y + 1.25, st.z, 0.6, 0.5, 0.6);
          block(st.x - 1.3, st.x + 1.3, st.z - 0.8, st.z + 0.8);
        }
        // Marrie's shop, under the south side of the dome: counter and shelves of blanks
        const mz = dome.z + 12.4;
        s.box('#6a5238', dome.x, Y + 0.55, mz - 2.4, 9, 1.1, 1.2); s.box('#4a3a2a', dome.x, Y + 1.12, mz - 2.4, 9.2, 0.08, 1.4); block(dome.x - 4.7, dome.x + 4.7, mz - 3.1, mz - 1.7);
        for (let i = 0; i < 4; i++){ s.box('#5a4a38', dome.x - 4 + i * 2.6, Y + 1.0, mz + 1.5, 2, 2, 0.4); s.ball('#9fd0e6', dome.x - 4 + i * 2.6, Y + 2.3, mz + 1.5, 0.35); }
        sign(dome.x, Y + 3.1, mz + 1.9, 5, 0.9, 'hollow.sign.grind', Math.PI);
        S.marrieAt = {x: dome.x + 1.2, z: mz - 0.2};
      }
    }

    // ---- flush: emissive pieces with the basic material, everything else with the valley look ----
    for (const [k, a] of GLO) B[k](...a);
    B.flush(group, glowMat, {castShadow: false, receiveShadow: false, chunk: 64});
    for (const [k, a] of SOLH) B[k](...a);
    B.flush(group, mat, {chunk: 64});
    for (const [k, a] of SOL) B[k](...a);
    B.flush(group, mat, {chunk: 32});
    S.buildStats = S.hollowSink.flush();
    S.ground = buildHollowGround({THREE: T, group, batcher: B, mat, fogMats, groundY, HL, pillars, spec: G.spec});   // the trodden paths, scree, moss, the sixty white discs (hollow-ground.js)

    // ---- glow over the Hollow, seen from the ridge: "the only patch of pure white on the valley floor" ----
    {
      const {tex} = makeCanvasTex(T, 256, 256, (c, w, h) => {
        const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(235,243,255,.55)'); gr.addColorStop(1, 'rgba(235,243,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      });
      // a haze of white standing over the Hollow (a billboard, because the south cliff hides the floor itself from the rim)
      const m = new T.SpriteMaterial({map: tex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false});
      S.disc = new T.Sprite(m); S.disc.scale.set(S.hollowDisc.w * 1.4, 170, 1);
      S.disc.position.set(S.hollowDisc.x, 70, S.hollowDisc.z); S.disc.visible = false; group.add(S.disc);
    }

    // ---- lights: a small pool of point lights handed to the lamps nearest the player, plus the player's own lantern ----
    S.pool = Array.from({length: 6}, () => { const l = new T.PointLight(0xffffff, 0, 30, 1.6); group.add(l); return l; });
    S.lantern = new T.PointLight(0xffb44a, 0, 60, 1.6); group.add(S.lantern);

    // ---- people ----
    S.npcs = makeNpcs(T, {G, mat: lam, fogMats, refresh});
    const at = {oren: {x: HL.xc + 23, z: HL.hz0 + 7}, vela: S.velaAt, marrie: S.marrieAt, penny: S.pennyAt};
    const home = {oren: Math.PI, vela: 0, marrie: Math.PI, penny: 0};   // Oren faces the gate, Marrie and Penny face their customers across the counter
    for (const [id, rig] of Object.entries(S.npcs)){
      const p = at[id]; rig.pos = p; rig.yaw = rig.home = home[id];
      rig.g.position.set(p.x, id === 'oren' ? groundY(p.x, p.z) : Y, p.z); group.add(rig.g);
      if (id === 'oren' || id === 'vela') block(p.x - 0.5, p.x + 0.5, p.z - 0.5, p.z + 0.5);
    }
    // the dialogue buttons in the panel stay; walking up to someone (or E near them) opens the same dialogue
    G.on('lang:change', () => S && S.refresh.forEach(f => f()));
    G.on('key', e => {
      if (!S.ok || G.state.scene !== SCENE_ID || (e.key !== 'e' && e.key !== 'E') || e.ctrlKey || e.metaKey || G.state.ext.hollow.talking) return;
      const n = nearest(G.state.player); if (n && n.d < LAYOUT.trigger * 1.6) G.emit('dialogue:open', {npc: n.id});
    });
  }

  const nearest = pl => {
    let best = null;
    for (const [id, rig] of Object.entries(S.npcs)){ const d = Math.hypot(pl.metres - rig.pos.x, (pl.z ?? 0) - rig.pos.z); if (!best || d < best.d) best = {id, d}; }
    return best;
  };

  // realm = which fog rules apply: the valley floor keeps the shell's fog, the ridge does not
  function setRealm(place){
    const f = place === 'hollow';
    for (const m of S.fogMats) if (m.fog !== f){ m.fog = f; m.needsUpdate = true; }
    S.disc.visible = !f; S.spots.visible = false;
  }
  function teleport(place){
    const pl = S.G.state.player, cam = S.ctx.cam;
    const dest = place === 'ridge' ? {x: Math.min(S.RL.X1 - 20, Math.max(S.RL.X0 + 20, pl.metres)), z: (S.RL.Z.street0 + S.RL.Z.street1) / 2, h: 0} : {x: S.HL.xc, z: S.HL.hz0 - 4, h: Math.PI / 2};
    placePlayer(S.G, dest.x, dest.z); pl.moving = false;
    cam.heading = dest.h;   // also set here (not only in enter): the panel's ridge / back-to-hollow buttons teleport while the scene is already running
    S.yS = null; S.place = place; setRealm(place);
    for (const id of Object.keys(S.npcs)) S.armed[id] = false;   // arriving next to someone must not pop a dialogue
  }

  function enter(ctx){
    if (!S.ok) return;
    const {G, spec} = ctx, pl = G.state.player;
    S.base = {blockers: spec.blockers, platforms: spec.platforms};
    spec.blockers = [...(spec.blockers || []), ...S.blockers]; spec.platforms = [...(spec.platforms || []), ...S.platforms];
    const here = pl.z != null && pl.z > -80 && pl.z < 300 && pl.metres > S.HL.hx0 - 100 && pl.metres < S.HL.hx1 + 100;
    S.place = null;
    if (here){ S.place = 'hollow'; setRealm('hollow'); S.yS = null; for (const id of Object.keys(S.npcs)) S.armed[id] = false; }
    else teleport('hollow');
  }
  function exit(ctx){
    if (!S.ok) return;
    for (const k of ['blockers', 'platforms']){ if (S.base[k]) ctx.spec[k] = S.base[k]; else delete ctx.spec[k]; }
  }

  function update(ctx, dt){
    if (!S.ok) return;
    const {G, cam, spec} = ctx, pl = G.state.player, ext = G.state.ext.hollow;
    S.t += dt;
    if (ext.place !== S.place) teleport(ext.place);
    const L = lookAt(G.spec, G.state.clock.tMin);
    const y = S.TR.surfaceY(pl.metres, pl.z, spec);
    S.yS = S.yS === null ? y : S.yS + (y - S.yS) * Math.min(1, dt * 14);
    cam.pos.set(pl.metres, S.yS, pl.z);

    S.ground.update(L, G.state.clock.tMin, pl.metres, pl.z);
    S.glowMat.color.setScalar(1 - 0.65 * L.noon);   // emissive things dim by day
    const col = {coloured: 0xffb44a, white: 0xeef3ff}[pl.lamp]; S.lantern.intensity = col ? 40 : 0; if (col) S.lantern.color.setHex(col);   // the player's own lantern
    S.lantern.position.set(pl.metres, S.yS + 1.4, pl.z);
    S.lightT += dt;
    if (S.lightT > 0.3){   // the nearest lamps get the real lights
      S.lightT = 0;
      const near = S.lamps.map(l => ({l, d: (l.x - pl.metres) ** 2 + (l.z - pl.z) ** 2})).sort((a, b) => a.d - b.d);
      S.pool.forEach((pt, i) => { const q = near[i] && near[i].l; if (q){ pt.position.set(q.x, q.y, q.z); pt.color.setHex(q.col); pt.userData.pow = q.pow; } else pt.userData.pow = 0; });
    }
    for (const pt of S.pool) pt.intensity = (pt.userData.pow || 0) * 22 * (1 - 0.85 * L.noon);

    // dome: the coloured floor spots are the dyed panes projected along the sun; they exist only while direct light does
    const k = smooth(0.05, 0.6, L.noon), e = L.elev * Math.PI / 180, a = L.az * Math.PI / 180, sv = [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
    S.spots.visible = k > 0.01 && sv[1] > 0.2;
    if (S.spots.visible){
      S.spotMat.opacity = 0.5 * k;
      const pos = S.spotGeo.attributes.position, fy = S.Y + 0.1;
      S.panes.forEach((p, n) => p.q.forEach((v, c) => { const t = (v[1] - fy) / sv[1]; pos.setXYZ(n * 4 + c, v[0] - sv[0] * t, fy, v[2] - sv[2] * t); }));
      pos.needsUpdate = true;
    }
    if (S.disc.visible){ const dark = 1 - clamp(L.lum / 0.2); S.disc.material.opacity = 1.0 * (1 - L.noon) * (0.3 + 0.7 * dark); }   // the Hollow's white glow, from the ridge
    S.portal.material.opacity = 0.3 + 0.1 * Math.sin(S.t * 2);
    for (const m of S.steam){ const u = (S.t * 0.12 + m.userData.i / 7) % 1; m.position.set(m.userData.x + Math.sin(u * 5 + m.userData.i) * 0.8, S.Y + 8.5 + u * 9, m.userData.z); m.scale.setScalar(1 + u * 2.4); m.material.opacity = 0.32 * Math.sin(u * Math.PI); }

    // people: face the player when near, animate, and open the dialogue when the player walks up
    const talk = ext.talking;
    for (const [id, rig] of Object.entries(S.npcs)){
      const dx = pl.metres - rig.pos.x, dz = pl.z - rig.pos.z, d = Math.hypot(dx, dz), want = d < 9 ? Math.atan2(dx, dz) : rig.home;
      rig.yaw += Math.atan2(Math.sin(want - rig.yaw), Math.cos(want - rig.yaw)) * Math.min(1, dt * 3);
      rig.g.rotation.y = rig.yaw;
      rig.update(rig, S.t, d < 9, dt, id === 'marrie' && talk ? G.state.ext.quest.stage : null);
      if (d > LAYOUT.rearm) S.armed[id] = true;
      else if (S.armed[id] && d < LAYOUT.trigger && !talk && G.state.scene === SCENE_ID){ S.armed[id] = false; G.emit('dialogue:open', {npc: id}); }
    }
  }

  return {id: SCENE_ID, build, enter, update, exit, freeWalk: ({G}) => !G.state.ext.hollow.talking};
}
