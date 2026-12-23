// Owner: buildings builder. How the houses of Whitelamp Hollow are made. Pure geometry: no THREE, no DOM. Everything is drawn through a `sink`
// (scenes/hollow3d.js gives it the batcher queues and a vertex-coloured mesh; selftest-buildings.js gives it a counter).
//
// Setting the shapes come from (floors/floor-049/):
//   README.md:85            "屋頂用廢棄遮光布與舊貨箱板拼成"  -> every roof is sheets of blackout cloth and crate boards laid side by side and overlapping;
//                           cloth sags between the rafters and hangs over the eave in ragged tongues, crate boards are planks held by battens.
//   environment.yaml:113    "遮光布被反覆淋濕又曬乾"          -> cloth hung on lines to dry behind some houses; the cloth itself is faded in places.
//   README.md:48            "燈還給你，顏色不還"               -> every door has a lantern frame with the colour slot empty and a clear, colourless light (no notch, no tint).
//   npcs/npc-oren-carn.md:35  廢晶核磨成「粗糙的燈罩玻璃，無色，但擋風」 -> the lantern's glass is a plain rough shade, not a coloured pane.
//   npcs/npc-oren-carn.md:20  「挑擔的扁擔是硬木包鐵」          -> a carrying pole with iron-wrapped ends stands against some walls.
//   quests/quest-the-lamp-in-the-window.md:57  「在村口那只當床頭櫃用的空貨箱」 -> empty crates beside doors.
//   environment.yaml:113    "煮穀物的淡甜"                   -> a stove pipe on some roofs (no smoke is drawn).
// What the setting does not say and is therefore a stage choice (listed again in the report): the plank courses, crate-lid panels, the shutters and sills, the
// stone footing, awnings, the particular colours, the share of roofs that are single-slope or gabled, which house has what.
import {rng} from './hollow-layout.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];
const lerp = (a, b, t) => a + (b - a) * t;
export const COL = {
  board: ['#6b5a46', '#5a4b3a', '#7a6a52', '#4e4234', '#6f6250', '#847a66'],   // crate boards, weathered
  boardSets: [['#6b5a46', '#5a4b3a', '#7a6a52', '#4e4234', '#6f6250', '#847a66'], ['#8a8372', '#7b7566', '#968f7c', '#6f6a5c', '#a39c88'], ['#4e4234', '#5a4b3a', '#3f362b', '#6b5a46', '#58493a'], ['#7a6a52', '#8c7656', '#6f5d44', '#9a8460', '#5a4b3a']],
  grey: ['#8a8372', '#7b7566', '#968f7c'],                                      // boards that have been out longest
  cloth: ['#23262c', '#2b3037', '#34393f', '#3d4650'],                          // blackout cloth
  faded: ['#4d5a6a', '#56616e', '#5f6b78'],                                     // blackout cloth after many wettings and dryings
  core: '#2a241c', iron: '#2a2c30', rope: '#8a7a5a', stone: '#6a6a6e', dark: '#0e0d0c', pole: '#5a4228', foot: '#58544c'
};

/** Pure and deterministic: what a household has. Nothing here is drawn; buildHouse reads it. */
export function houseDesign(h){
  const r = rng(h.seed || 1);
  const gable = r() < 0.5, w = h.x1 - h.x0, d = h.z1 - h.z0, along = (h.door === 'n' || h.door === 's') ? w : d;
  return {
    gable, rise: gable ? 1.0 + r() * 0.5 : 0.8 + r() * 0.4,
    clothShare: 0.35 + r() * 0.4,                 // how much of the roof is cloth rather than boards: no two roofs are patched the same way
    doorAt: lerp(0.3, 0.7, r()) * along,
    awning: r() < 0.4, pipe: r() < 0.4, line: r() < 0.3, pole: r() < 0.35, crates: r() < 0.55, curtain: r() < 0.5,
    windows: 1 + (r() < 0.4 ? 1 : 0), seed: (r() * 1e9) | 0,
    boards: Math.floor(r() * COL.boardSets.length),   // each household's boards came out of different crates: its own run of tones
    fadedCloth: r() < 0.4                              // some roofs are mostly cloth that has been wet and dried many times
  };
}

// ---------------------------------------------------------------------------------------------------------------- geometry helpers
// A face of a rectangular footprint: `pt(a, y, off)` is the point a metres along it, y up, off metres out of the wall.
export function faces(b){
  const F = (ox, oz, dx, dz, nx, nz, len, name) => ({name, len, d: [dx, dz], n: [nx, nz], pt: (a, y, off = 0) => [ox + dx * a + nx * off, y, oz + dz * a + nz * off]});
  return {
    n: F(b.x0, b.z0, 1, 0, 0, -1, b.x1 - b.x0, 'n'), s: F(b.x1, b.z1, -1, 0, 0, 1, b.x1 - b.x0, 's'),
    e: F(b.x1, b.z0, 0, 1, 1, 0, b.z1 - b.z0, 'e'), w: F(b.x0, b.z1, 0, -1, -1, 0, b.z1 - b.z0, 'w')
  };
}
const shade = (hex, k) => ({hex, k});

/**
 * One building. `o`: {kind: 'house' | 'inn', y0 (ground), h (wall height), design, doorW, lamp: (x, y, z) => void (the caller registers the light), block: (x0, x1, z0, z1) => void,
 * open: face names with no wall (the depot)}. `sink` has box / rod / cyl / cone / rock (solid, instanced), glow (emissive box) and quad (flat coloured polygon).
 */
export function buildHouse(sink, b, o){
  const r = rng(o.design.seed), D = o.design, BS = COL.boardSets[D.boards % COL.boardSets.length], y0 = o.y0, h = o.h, F = faces(b), w = b.x1 - b.x0, dd = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  const ax = b.slope === 'z' ? 'z' : 'x', sg = b.flip ? -1 : 1, span = ax === 'x' ? w : dd, ridge = ax === 'x' ? dd : w, ov = o.kind === 'inn' ? 0.8 : 0.65;
  const L = span + 2 * ov, V = ridge + 2 * ov, yb = y0 + h, rise = D.rise, gable = D.gable;
  const H = u => gable ? yb + 0.14 + rise * (1 - Math.abs(u) / (L / 2)) : yb + 0.14 + rise * (0.5 + sg * u / L);
  const dH = u => gable ? -rise * Math.sign(u || 1) / (L / 2) : rise * sg / L;
  const P = (u, v, y) => ax === 'x' ? [cx + u, y, cz + v] : [cx + v, y, cz + u];
  const fbox = (f, a, y, off, la, ly, lt, col, rx = 0, ry = 0, rz = 0) => {   // a box on a face: la along it, ly up, lt thick
    const p = f.pt(a, y, off), zn = f.n[1] !== 0;
    sink.box(col, p[0], p[1], p[2], zn ? la : lt, ly, zn ? lt : la, rx, ry, rz);
  };
  const tilt = (f, ang) => f.n[1] !== 0 ? [0, 0, ang * f.d[0]] : [-ang * f.d[1], 0, 0];   // Euler angles that lean a face-aligned box by `ang` in the (along, up) plane

  // ---- footing and the dark core the boards are nailed to
  if (!o.open){
    sink.box(COL.foot, cx, y0 - 0.1, cz, w + 0.3, 0.7, dd + 0.3);
    sink.box(COL.core, cx, y0 + h / 2 + 0.2, cz, w - 0.04, h + 0.3, dd - 0.04);
  } else for (const f of Object.values(F)) if (!o.open.includes(f.name)){   // an open-sided building: only the walls it has
    const p = f.pt(f.len / 2, y0 + h / 2 + 0.1, 0.0), zn = f.n[1] !== 0;
    sink.box(COL.core, p[0] - f.n[0] * 0.03, p[1], p[2] - f.n[1] * 0.03, zn ? f.len : 0.06, h + 0.2, zn ? 0.06 : f.len);
  }

  // ---- plank courses in a rectangle of a face
  const courses = (f, a0, a1, ya, yb2, off, lo = 0.3) => {
    if (a1 - a0 < 0.05 || yb2 - ya < 0.05) return;
    const n = Math.max(1, Math.round((yb2 - ya) / lo)), ch = (yb2 - ya) / n;
    for (let i = 0; i < n; i++){
      const yy0 = ya + i * ch + 0.012, yy1 = ya + (i + 1) * ch - 0.012, joint = (a1 - a0 > 1.2 && r() < 0.5) ? lerp(a0 + 0.4, a1 - 0.4, r()) : null, base = r() < 0.18 ? pick(r, COL.grey) : pick(r, BS);
      const parts = joint === null ? [[a0, a1]] : [[a0, joint - 0.01], [joint + 0.01, a1]];
      parts.forEach(([p0, p1], k) => {
        const col = k && r() < 0.6 ? pick(r, BS) : base, oo = off + (i % 2 ? 0.012 : 0) + r() * 0.008;
        sink.quad(f.pt(p0, yy0, oo), f.pt(p1, yy0, oo), f.pt(p1, yy1, oo), f.pt(p0, yy1, oo), shade(col, 0.92 + r() * 0.16));
      });
    }
  };
  // ---- a crate lid nailed up as a panel: vertical planks inside battens, one diagonal brace
  const panel = (f, a0, a1, ya, y1, off) => {
    const pw = (a1 - a0) / Math.max(2, Math.round((a1 - a0) / 0.28)), base = pick(r, BS);
    for (let a = a0; a < a1 - 0.01; a += pw) sink.quad(f.pt(a + 0.008, ya, off), f.pt(a + pw - 0.008, ya, off), f.pt(a + pw - 0.008, y1, off), f.pt(a + 0.008, y1, off), shade(r() < 0.3 ? pick(r, BS) : base, 0.9 + r() * 0.16));
    const t = 0.07, bo = off + 0.03;
    fbox(f, (a0 + a1) / 2, ya + t / 2, bo, a1 - a0, t, 0.05, '#4a3c2e'); fbox(f, (a0 + a1) / 2, y1 - t / 2, bo, a1 - a0, t, 0.05, '#4a3c2e');
    fbox(f, a0 + t / 2, (ya + y1) / 2, bo, t, y1 - ya, 0.05, '#4a3c2e'); fbox(f, a1 - t / 2, (ya + y1) / 2, bo, t, y1 - ya, 0.05, '#4a3c2e');
    const dx = a1 - a0 - 2 * t, dy = y1 - ya - 2 * t, ang = Math.atan2(dy, dx), e = tilt(f, ang);
    fbox(f, (a0 + a1) / 2, (ya + y1) / 2, bo + 0.01, Math.hypot(dx, dy), 0.06, 0.05, '#3e3226', e[0], e[1], e[2]);
    for (const [a, y] of [[a0 + 0.1, ya + 0.1], [a1 - 0.1, ya + 0.1], [a0 + 0.1, y1 - 0.1], [a1 - 0.1, y1 - 0.1]]) fbox(f, a, y, bo + 0.03, 0.05, 0.05, 0.02, COL.iron);   // nail heads
  };
  // ---- blackout cloth tacked over part of a wall: hangs from the top, bellies out, ragged hem
  const hung = (f, a0, a1, ytop, ybot, off, col, tongues = true) => {
    const nu = Math.max(3, Math.round((a1 - a0) / 0.35)), nv = Math.max(2, Math.round((ytop - ybot) / 0.4)), rows = [];
    for (let j = 0; j <= nv; j++){
      const row = [];
      for (let i = 0; i <= nu; i++){
        const t = i / nu, fall = j / nv, bulge = 0.07 * Math.sin(Math.PI * t) * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, fall * 1.2 + 0.1)));
        const hem = tongues && j === nv ? (i % 2 ? -0.1 - r() * 0.22 : 0.02) : 0;
        row.push(f.pt(a0 + (a1 - a0) * t, ytop - (ytop - ybot) * fall + hem, off + bulge + 0.01 * Math.sin(i * 2.1 + j)));
      }
      rows.push(row);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) sink.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i], shade(col, 0.8 + 0.25 * ((i + j) % 2 ? 0.6 : 1) * r()));
  };

  // ---- walls, face by face
  const doorFace = F[o.doorFace || b.door || 'n'], dW = o.doorW || 1.0, doorA = o.kind === 'inn' ? doorFace.len / 2 : D.doorAt;
  for (const f of Object.values(F)){
    if (o.open && o.open.includes(f.name)) continue;
    const isDoor = f === doorFace, wins = [];
    if ((!isDoor && !o.noDoor) || o.kind === 'inn') for (let k = 0; k < (o.kind === 'inn' ? 3 : D.windows); k++) wins.push(lerp(0.18, 0.82, (k + 0.5 + (r() - 0.5) * 0.4) / (o.kind === 'inn' ? 3 : D.windows)) * f.len);
    const holes = wins.map(a => ({a0: a - 0.4, a1: a + 0.4, kind: 'win'}));
    if (isDoor && !o.noDoor) holes.push({a0: doorA - dW / 2 - 0.08, a1: doorA + dW / 2 + 0.08, kind: 'door'});
    holes.sort((p, q) => p.a0 - q.a0);
    // a hole that would run into another or out of the face is dropped
    const ok = []; let edge = 0.1; for (const q of holes){ if (q.a0 > edge && q.a1 < f.len - 0.1){ ok.push(q); edge = q.a1 + 0.5; } }
    let cur = 0;
    const solid = (a0, a1) => {   // between holes: bays of 1.0-1.9 m, each laid its own way
      for (let a = a0; a < a1 - 0.05;){
        let wd = 1.0 + r() * 0.9; if (a1 - a - wd < 0.9) wd = a1 - a;
        const off = pick(r, [0.02, 0.02, 0.04, 0.06]), q = r();
        const top = h - (r() < 0.25 ? 0.05 + r() * 0.1 : 0.02);
        if (q < 0.5) courses(f, a, a + wd, y0, y0 + top, off);
        else if (q < 0.7 && wd > 0.9) panel(f, a + 0.02, a + wd - 0.02, y0 + 0.05, y0 + Math.min(top, h - 0.2), off);
        else { courses(f, a, a + wd, y0, y0 + top, off); hung(f, a + 0.03, a + wd - 0.03, y0 + h - 0.06, y0 + h * lerp(0.2, 0.55, r()), off + 0.03, r() < 0.4 ? pick(r, COL.faded) : pick(r, COL.cloth)); }
        a += wd;
      }
    };
    for (const q of ok){
      solid(cur, q.a0); cur = q.a1;
      const ac = (q.a0 + q.a1) / 2;
      if (q.kind === 'win'){
        const ya = y0 + 1.12, yt = y0 + 1.82, off = 0.03;
        courses(f, q.a0, q.a1, y0, ya, off); courses(f, q.a0, q.a1, yt, y0 + h - 0.02, off);
        courses(f, q.a0, ac - 0.33, ya, yt, off); courses(f, ac + 0.33, q.a1, ya, yt, off);
        sink.quad(f.pt(ac - 0.33, ya, 0.0), f.pt(ac + 0.33, ya, 0.0), f.pt(ac + 0.33, yt, 0.0), f.pt(ac - 0.33, yt, 0.0), shade(COL.dark, 1));
        fbox(f, ac, ya - 0.03, 0.09, 0.8, 0.06, 0.2, '#5a4a38');                                  // sill
        fbox(f, ac, yt + 0.04, 0.06, 0.8, 0.07, 0.1, '#4a3c2e');
        fbox(f, ac - 0.35, (ya + yt) / 2, 0.05, 0.06, yt - ya, 0.08, '#4a3c2e'); fbox(f, ac + 0.35, (ya + yt) / 2, 0.05, 0.06, yt - ya, 0.08, '#4a3c2e');
        const phi = 0.9 + r() * 0.5, hinge = f.pt(ac - 0.37, (ya + yt) / 2, 0.08), len = 0.36, sx = f.d[0] * Math.cos(phi) + f.n[0] * Math.sin(phi), sz = f.d[1] * Math.cos(phi) + f.n[1] * Math.sin(phi);
        sink.box(pick(r, BS), hinge[0] + sx * len, hinge[1], hinge[2] + sz * len, 0.72, yt - ya, 0.05, 0, -Math.atan2(sz, sx), 0);   // one shutter stands open
      } else {
        courses(f, q.a0, q.a1, y0 + 2.05, y0 + h - 0.02, 0.03);
        sink.quad(f.pt(ac - dW / 2, y0, -0.01), f.pt(ac + dW / 2, y0, -0.01), f.pt(ac + dW / 2, y0 + 2.05, -0.01), f.pt(ac - dW / 2, y0 + 2.05, -0.01), shade(COL.dark, 1));
        for (const sd of [-1, 1]) fbox(f, ac + sd * (dW / 2 + 0.04), y0 + 1.03, 0.07, 0.09, 2.08, 0.12, '#4a3c2e');   // jambs
        fbox(f, ac, y0 + 2.1, 0.07, dW + 0.2, 0.1, 0.12, '#4a3c2e');
        fbox(f, ac, y0 + 0.05, 0.22, dW + 0.5, 0.1, 0.5, pick(r, COL.grey));                                         // doorstep board
        const phi = 1.15, hinge = f.pt(ac - dW / 2, y0 + 1.02, 0.06), sx = f.d[0] * Math.cos(phi) + f.n[0] * Math.sin(phi), sz = f.d[1] * Math.cos(phi) + f.n[1] * Math.sin(phi);
        sink.box(pick(r, BS), hinge[0] + sx * dW * 0.5, hinge[1], hinge[2] + sz * dW * 0.5, dW, 2.0, 0.05, 0, -Math.atan2(sz, sx), 0);   // the door, ajar
        if (D.curtain && o.kind !== 'inn') hung(f, ac + dW * 0.05, ac + dW / 2, y0 + 2.05, y0 + 0.9, 0.09, pick(r, COL.cloth));   // a strip of cloth across half the opening
        // lantern: the frame stays, the colour slot is empty (README:48), the shade is plain rough glass (npc-oren-carn.md:35)
        const la = ac + dW / 2 + 0.55, lp = f.pt(la, y0 + 2.15, 0.42), bp = f.pt(la, y0 + 2.3, 0.05);
        sink.rod(bp, f.pt(la, y0 + 2.3, 0.42), 0.025, COL.iron); sink.rod(f.pt(la, y0 + 2.3, 0.42), f.pt(la, y0 + 2.23, 0.42), 0.015, COL.iron);
        for (const sx2 of [-1, 1]) for (const sz2 of [-1, 1]) sink.rod([lp[0] + sx2 * 0.1, lp[1] - 0.15, lp[2] + sz2 * 0.1], [lp[0] + sx2 * 0.1, lp[1] + 0.15, lp[2] + sz2 * 0.1], 0.013, COL.iron);
        sink.box(COL.iron, lp[0], lp[1] + 0.2, lp[2], 0.26, 0.05, 0.26); sink.box(COL.iron, lp[0], lp[1] + 0.25, lp[2], 0.14, 0.05, 0.14); sink.box(COL.iron, lp[0], lp[1] - 0.17, lp[2], 0.24, 0.04, 0.24);
        sink.glow(lp[0], lp[1], lp[2], 0.15, 0.24, 0.15); o.lamp(lp[0], lp[1], lp[2]);
        o.doorPt = f.pt(ac, y0, 1.2);
      }
    }
    solid(cur, f.len);
    if (o.open){   // an open-fronted building: its walls are seen from inside too
      const p0 = f.pt(f.len, 0, 0), inner = {len: f.len, pt: (a, y, off = 0) => [p0[0] + f.d[0] * -a - f.n[0] * off, y, p0[2] + f.d[1] * -a - f.n[1] * off]};
      courses(inner, 0, f.len, y0, y0 + h - 0.05, 0.07);
      hung(inner, 0.4, 1.6, y0 + h - 0.1, y0 + h * 0.5, 0.1, pick(r, COL.cloth));
    }
  }

  // ---- the roof: sheets of cloth and boards laid in bands, upper bands lapping over lower ones
  const bands = [];
  const halves = gable ? [[-L / 2, 0], [0, L / 2]] : [[-L / 2, L / 2]];
  for (const [ua, ub] of halves){
    const nb = Math.max(2, Math.round((ub - ua) / 2.2)), cuts = [ua];
    for (let i = 1; i < nb; i++) cuts.push(lerp(ua, ub, i / nb) + (r() - 0.5) * 0.4);
    cuts.push(ub);
    // band k from the low edge up: for the mono roof the low edge is the one with H smallest
    const lowIsA = gable ? Math.abs(ua) > Math.abs(ub) : sg * ua < 0;
    for (let i = 0; i < nb; i++){
      const rank = lowIsA ? i : nb - 1 - i;   // 0 = lowest band
      bands.push({u0: cuts[i], u1: cuts[i + 1], rank, lowEdge: rank === 0 ? (lowIsA ? ua : ub) : null});
    }
  }
  const sheet = (u0, u1, v0, v1, lay, cloth, rank) => {
    if (cloth){
      const col = r() < (D.fadedCloth ? 0.7 : 0.25) ? pick(r, COL.faded) : pick(r, COL.cloth), nu = Math.max(2, Math.ceil((u1 - u0) / 0.7)), nv = Math.max(3, Math.ceil((v1 - v0) / 0.45)), amp = 0.05 + r() * 0.1, grid = [];
      for (let i = 0; i <= nu; i++){
        const row = [];
        for (let j = 0; j <= nv; j++){
          const tu = i / nu, tv = j / nv, sag = amp * Math.sin(Math.PI * tv) * (0.55 + 0.45 * Math.sin(Math.PI * tu)) + 0.012 * Math.sin(i * 3.1 + j * 1.7 + o.y0);
          const u = lerp(u0, u1, tu), v = lerp(v0, v1, tv);
          row.push({p: P(u, v, H(u) + lay + 0.035 - sag), k: 1 - 2.2 * sag});
        }
        grid.push(row);
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++){
        const a = grid[i][j], bq = grid[i + 1][j], c = grid[i + 1][j + 1], dq = grid[i][j + 1];
        sink.quad(a.p, bq.p, c.p, dq.p, shade(col, (a.k + bq.k + c.k + dq.k) / 4));
      }
      return col;
    }
    const n = Math.max(2, Math.round((v1 - v0) / 0.27)), pw = (v1 - v0) / n, joint = (u1 - u0 > 1.3 && r() < 0.6) ? lerp(u0 + 0.5, u1 - 0.5, r()) : null;
    for (let j = 0; j < n; j++){
      const va = v0 + j * pw + 0.01, vb = v0 + (j + 1) * pw - 0.01, col = r() < 0.2 ? pick(r, COL.grey) : pick(r, BS), segs = joint === null ? [[u0, u1]] : [[u0, joint - 0.01], [joint + 0.01, u1]];
      for (const [sa, sb] of segs){
        const pa = P(sa, va, H(sa) + lay + 0.05), pb = P(sb, va, H(sb) + lay + 0.05), pc = P(sb, vb, H(sb) + lay + 0.05), pd = P(sa, vb, H(sa) + lay + 0.05);
        sink.quad(pa, pb, pc, pd, shade(col, 0.9 + r() * 0.2));
      }
    }
    for (const t of [0.15, 0.85]) if (r() < 0.8){   // battens across the planks
      const u = lerp(u0, u1, t), ang = Math.atan(dH(u)), c = P(u, (v0 + v1) / 2, H(u) + lay + 0.085);
      if (ax === 'x') sink.box('#3a3026', c[0], c[1], c[2], 0.08, 0.035, v1 - v0, 0, 0, ang); else sink.box('#3a3026', c[0], c[1], c[2], v1 - v0, 0.035, 0.08, -ang, 0, 0);
    }
    return null;
  };
  for (const bd of bands){
    const nvs = Math.max(2, Math.round(V / (1.7 + r() * 0.7))), cuts = [-V / 2];
    for (let j = 1; j < nvs; j++) cuts.push(lerp(-V / 2, V / 2, (j + (r() - 0.5) * 0.4 + (bd.rank % 2 ? 0.25 : -0.1)) / nvs));
    cuts.push(V / 2); cuts.sort((p, q) => p - q);
    for (let j = 0; j < cuts.length - 1; j++){
      const ext = 0.08, v0 = Math.max(-V / 2, cuts[j] - ext), v1 = Math.min(V / 2, cuts[j + 1] + ext), u0 = bd.u0 - (bd.u0 > -L / 2 + 0.01 && !(gable && Math.abs(bd.u0) < 0.01) ? ext : 0), u1 = bd.u1 + (bd.u1 < L / 2 - 0.01 && !(gable && Math.abs(bd.u1) < 0.01) ? ext : 0);
      const cloth = r() < (bd.rank === 0 ? Math.min(0.95, D.clothShare + 0.35) : D.clothShare), lay = 0.055 * bd.rank + r() * 0.025;
      const col = sheet(u0, u1, v0, v1, lay, cloth, bd.rank);
      if (cloth && bd.lowEdge !== null){   // the low edge: cloth hangs past the eave in ragged tongues
        const ue = bd.lowEdge, nt = Math.max(2, Math.round((v1 - v0) / 0.5));
        for (let t = 0; t < nt; t++){
          const va = lerp(v0, v1, t / nt), vb = lerp(v0, v1, (t + 1) / nt), len = 0.25 + r() * 0.6, ye = H(ue) + lay + 0.03, out = ue < 0 ? -0.04 : 0.04;
          const A = P(ue, va, ye), B2 = P(ue, vb, ye), T0 = P(ue + out * 3, (va + vb) / 2 + (r() - 0.5) * 0.1, ye - len);
          sink.quad(A, B2, T0, T0, shade(col, 0.72));
        }
      }
    }
  }
  // lashings, stones and the eave
  const ropes = gable ? [-L * 0.28, L * 0.28] : [-L * 0.2, L * 0.2];
  for (const u of ropes){
    const a = P(u, -V / 2 + 0.2, H(u) + 0.14), c = P(u, V / 2 - 0.2, H(u) + 0.14); sink.rod(a, c, 0.022, COL.rope);
    for (const v of [-V / 2 + 0.3, V / 2 - 0.3, 0]) if (r() < 0.8){ const p = P(u, v, H(u) + 0.14); sink.rock(COL.stone, p[0], p[1] + 0.06, p[2], 0.14 + r() * 0.1, r() * 3); }
  }
  for (const ue of gable ? [-L / 2, L / 2] : [sg > 0 ? -L / 2 : L / 2]){   // eave beam, and weights hung from the cloth on ropes
    const p = P(ue * 0.97, 0, H(ue) - 0.1);
    if (ax === 'x') sink.box('#4a3c2e', p[0], p[1], p[2], 0.14, 0.14, V - 0.1); else sink.box('#4a3c2e', p[0], p[1], p[2], V - 0.1, 0.14, 0.14);
    for (let k = 0; k < 3; k++){
      const v = lerp(-V / 2 + 0.5, V / 2 - 0.5, (k + r() * 0.8) / 3), top = P(ue, v, H(ue) + 0.04), bot = P(ue + Math.sign(ue) * 0.12, v, H(ue) - 0.55 - r() * 0.3);
      sink.rod(top, bot, 0.015, COL.rope); sink.rock(COL.stone, bot[0], bot[1] - 0.08, bot[2], 0.11 + r() * 0.05, r() * 3);
    }
  }
  if (gable){   // ridge board
    const p = P(0, 0, H(0) + 0.08);
    if (ax === 'x') sink.box('#4a3c2e', p[0], p[1], p[2], 0.2, 0.09, V + 0.1); else sink.box('#4a3c2e', p[0], p[1], p[2], V + 0.1, 0.09, 0.2);
  }
  if (D.pipe){
    const u = gable ? L * 0.18 : sg * L * 0.3, v = (r() - 0.5) * V * 0.5, p = P(u, v, H(u)), hgt = 0.9 + r() * 0.5;
    sink.cyl(p[0], p[1] + hgt / 2, p[2], 0.08, hgt, COL.iron); sink.cyl(p[0], p[1] + hgt + 0.03, p[2], 0.13, 0.07, COL.iron);
    sink.cyl(p[0], p[1] + 0.12, p[2], 0.15, 0.14, '#3a3a3e');
  }

  // ---- walls carried up to the roof: vertical boards (gable ends in steps, sides to the eave)
  for (const f of Object.values(F)){
    if (o.open && o.open.includes(f.name)) continue;
    const gableEnd = (f.d[0] !== 0) === (ax === 'x'), n = Math.max(3, Math.round(f.len / 0.4));
    for (let i = 0; i < n; i++){
      const a0 = f.len * i / n, a1 = f.len * (i + 1) / n, am = (a0 + a1) / 2, pm = f.pt(am, 0, 0);
      const u = gableEnd ? (ax === 'x' ? pm[0] - cx : pm[2] - cz) : (ax === 'x' ? (f.n[0] > 0 ? span / 2 : -span / 2) : (f.n[1] > 0 ? span / 2 : -span / 2)), top = H(u) - 0.03 - yb;
      if (top <= 0.03) continue;
      sink.quad(f.pt(a0 + 0.008, yb - 0.02, 0.03), f.pt(a1 - 0.008, yb - 0.02, 0.03), f.pt(a1 - 0.008, yb + top, 0.03), f.pt(a0 + 0.008, yb + top, 0.03), shade(pick(r, BS), 0.85 + r() * 0.2));
    }
  }

  // ---- things of the household, outside
  const out = D.awning && o.kind === 'house', f0 = doorFace, da = doorA;
  if (out){   // cloth stretched from above the door to two poles
    const hw = 1.25, a0 = da - hw, a1 = da + hw, dep = 1.7, col = pick(r, COL.cloth), nu = 6, nv = 4, rows = [], ya = y0 + 2.5, yo = y0 + 2.05;
    for (let i = 0; i <= nu; i++){
      const row = [];
      for (let j = 0; j <= nv; j++){ const tu = i / nu, tv = j / nv, sag = 0.1 * Math.sin(Math.PI * tu) * Math.sin(Math.PI * Math.min(1, tv * 1.1)); row.push(f0.pt(lerp(a0, a1, tu), lerp(ya, yo, tv) - sag, 0.12 + dep * tv)); }
      rows.push(row);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) sink.quad(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1], shade(col, 0.88 + 0.12 * (i % 2)));
    for (const a of [a0, a1]){ const bp = f0.pt(a, y0, 0.12 + dep), tp = f0.pt(a, yo, 0.12 + dep); sink.rod(bp, tp, 0.05, COL.pole); o.block(bp[0] - 0.15, bp[0] + 0.15, bp[2] - 0.15, bp[2] + 0.15); }
  }
  if (D.crates && o.kind === 'house'){   // empty crates beside the door, iron-banded
    const ca = da - dW / 2 - 0.8, n = 1 + (D.seed % 2);
    for (let k = 0; k < n; k++){
      const cp = f0.pt(ca - k * 0.15, y0 + 0.3 + k * 0.6, 0.45 + (k ? 0.04 : 0));
      const yaw = r() * 0.5;
      sink.box(pick(r, BS), cp[0], cp[1], cp[2], 0.75, 0.6, 0.75, 0, yaw, 0);
      sink.box(COL.iron, cp[0], cp[1] - 0.18, cp[2], 0.77, 0.05, 0.77, 0, yaw, 0); sink.box(COL.iron, cp[0], cp[1] + 0.18, cp[2], 0.77, 0.05, 0.77, 0, yaw, 0);
    }
    const cp = f0.pt(ca, y0, 0.45); o.block(cp[0] - 0.5, cp[0] + 0.5, cp[2] - 0.5, cp[2] + 0.5);
  }
  if (D.pole && o.kind === 'house'){   // the porter's pole leans on the wall beside the door: hardwood, iron on both ends
    const pa = da + dW / 2 + 1.5, from = f0.pt(pa, y0, 0.38), to = f0.pt(pa + 0.1, y0 + 2.2, 0.08);
    sink.rod(from, to, 0.04, COL.pole);
    sink.rod(from, f0.pt(pa + 0.02, y0 + 0.4, 0.34), 0.052, COL.iron); sink.rod(f0.pt(pa + 0.09, y0 + 1.9, 0.1), to, 0.052, COL.iron);
  }
  if (D.line && o.kind === 'house'){   // a drying line behind the house: two posts, a rope, cloth that has been wet and dried again
    const back = F[{n: 's', s: 'n', e: 'w', w: 'e'}[doorFace.name]], la = back.len / 2, hw = Math.min(back.len / 2 - 0.3, 2.0), off = 1.9;
    const p0 = back.pt(la - hw, y0, off), p1 = back.pt(la + hw, y0, off), t0 = back.pt(la - hw, y0 + 2.3, off), t1 = back.pt(la + hw, y0 + 2.3, off);
    sink.rod(p0, t0, 0.045, COL.pole); sink.rod(p1, t1, 0.045, COL.pole); sink.rod(t0, t1, 0.014, COL.rope);
    for (const p of [p0, p1]) o.block(p[0] - 0.12, p[0] + 0.12, p[2] - 0.12, p[2] + 0.12);
    let a = la - hw + 0.2;
    for (let k = 0; k < 3 && a < la + hw - 0.7; k++){
      const wd = 0.7 + r() * 0.5, len = 0.9 + r() * 0.5, col = r() < 0.45 ? pick(r, COL.faded) : pick(r, COL.cloth), sag = (aa) => 0.05 * Math.sin(Math.PI * (aa - (la - hw)) / (2 * hw));
      for (let i = 0; i < 4; i++){
        const x0 = a + wd * i / 4, x1 = a + wd * (i + 1) / 4, bz = (i % 2 ? 0 : 0.01);
        sink.quad(back.pt(x0, y0 + 2.28 - sag(x0), off), back.pt(x1, y0 + 2.28 - sag(x1), off), back.pt(x1, y0 + 2.28 - len + bz * 10, off + 0.03), back.pt(x0, y0 + 2.28 - len - bz * 10 + 0.05, off + 0.03), shade(col, 0.85 + 0.2 * r()));
      }
      a += wd + 0.25 + r() * 0.3;
    }
  }
  o.block(b.x0 - 0.3, b.x1 + 0.3, b.z0 - 0.3, b.z1 + 0.3);
}

/** A stack of banded crates, three to a row (the depot's goods). */
export function crateStack(sink, x, y, z, n, r){
  for (let i = 0; i < n; i++){
    const yy = y + 0.4 + Math.floor(i / 3) * 0.8, xx = x + (i % 3) * 1.55 + (r() - 0.5) * 0.1;
    sink.box(pick(r, COL.board), xx, yy, z, 1.4, 0.76, 1.1, 0, (r() - 0.5) * 0.12, 0);
    sink.box(COL.iron, xx, yy, z, 1.42, 0.07, 1.12); sink.box(COL.iron, xx - 0.45, yy, z, 0.07, 0.78, 1.12); sink.box(COL.iron, xx + 0.45, yy, z, 0.07, 0.78, 1.12);
  }
}

/** The sink hollow3d.js uses: solid pieces go into the batcher queues `s` (instanced), emissive ones into `g`, flat polygons into vertex-coloured meshes
 *  (one per `cell` x `cell` metres of ground, so frustum culling still works) that use the same valley look as everything else. */
export function makeSink(T, {s, g, mat, group, fogMats, cell = 150}){
  const cells = new Map(), colCache = new Map(), counts = {box: 0, rod: 0, cyl: 0, cone: 0, rock: 0, glow: 0, quad: 0};
  let cur = null;
  const color = hex => colCache.get(hex) || (colCache.set(hex, new T.Color(hex)), colCache.get(hex));
  const sink = {
    box: (...a) => (counts.box++, s.box(...a)), rod: (...a) => (counts.rod++, s.rod(...a)), cyl: (...a) => (counts.cyl++, s.cyl(...a)), cone: (...a) => (counts.cone++, s.cone(...a)), rock: (...a) => (counts.rock++, s.rock(...a)),
    glow: (x, y, z, sx, sy, sz) => (counts.glow++, g.box('#eef3ff', x, y, z, sx, sy, sz)),
    quad(a, b, c, d, sh){
      counts.quad++;
      const c0 = color(sh.hex), k = sh.k === undefined ? 1 : sh.k;
      if (!cur){ const key = Math.floor(a[0] / cell) + ':' + Math.floor(a[2] / cell); if (!cells.has(key)) cells.set(key, {P: [], C: []}); cur = cells.get(key); }
      const Q = cur; for (const v of [a, b, c, a, c, d]){ Q.P.push(v[0], v[1], v[2]); Q.C.push(c0.r * k, c0.g * k, c0.b * k); }
    },
    /** group the quads of one building into one cell (its centre's) */
    at(x, z){ const key = Math.floor(x / cell) + ':' + Math.floor(z / cell); if (!cells.has(key)) cells.set(key, {P: [], C: []}); cur = cells.get(key); },
    flush(){
      const m = mat.clone(); m.onBeforeCompile = mat.onBeforeCompile; m.customProgramCacheKey = () => 'valley049-hollow-vc'; m.userData = mat.userData; m.vertexColors = true; m.side = T.DoubleSide;
      fogMats.push(m);
      const meshes = []; let tris = 0;
      for (const Q of cells.values()){
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(Q.P, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(Q.C, 3));
        geo.computeVertexNormals(); geo.computeBoundingSphere();
        const mesh = new T.Mesh(geo, m); mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
        group.add(mesh); meshes.push(mesh); tris += Q.P.length / 9;
      }
      cells.clear(); cur = null;
      return {meshes, tris, counts: {...counts}};
    }
  };
  return sink;
}
