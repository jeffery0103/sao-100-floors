// Always-on radar, top-right of the view: a 240 m square centred on you (north up, east on the right; the game's x grows west, so the picture is flipped only at draw time), the walkable ground baked once at start-up from the same blocked() the walker
// uses, then the real things drawn over it from the same pure sites the 3D scene is built from. What is further than the square shows as a marker on its rim.
// Graphics only, no words. The only per-frame work is one drawImage of the baked ground plus a few hundred small shapes; no 3D, no terrain maths.
import * as T from './render/terrain.js';
import {roadsideSites} from './scenes/roadside.js';
import {hollowLots} from './scenes/hollow-layout.js';
import {shadowBand} from './world-engine.js';

export const SIZE = 176, INSET = 9, SPAN = 240, CELL = 6;   // CSS px of the whole panel, px of frame around the picture, metres across the picture, metres per baked cell
const IN = SIZE - 2 * INSET, K = IN / SPAN;                   // picture side in px, px per metre
/** Pure. Game metres in x (grows west) to picture px: east is on the right, so the sign flips here and nowhere else. */
export const mapDx = dx => -dx * K;
/** Pure. The angle the facing arrow is drawn at: heading runs from +x (west) toward +z (south), the picture has west on the left. */
export const facingOnMap = h => Math.PI - h;
const BAKE = {x0: -240, x1: 3300, z0: -170, z1: 410};          // walkable x / z range worth baking: the road with half a window of margin each end, the floor and the foot of both walls

/** Pure. The baked grid for a spec: cell size, origin and size in cells. */
export const mapGrid = () => ({x0: BAKE.x0, z0: BAKE.z0, cell: CELL, w: Math.ceil((BAKE.x1 - BAKE.x0) / CELL), h: Math.ceil((BAKE.z1 - BAKE.z0) / CELL)});

const FLOOR = [40, 66, 84], OBST = [150, 140, 120];
/** Pure. Fill rows j0..j1-1, columns i0..i1-1 of an RGBA array (w*h*4) with the ground: walkable floor, obstacle (pillar, stone), or wall shaded by height. Uses blocked() as is. */
export function bakeRows(spec, g, rgba, j0, j1, i0 = 0, i1 = g.w){
  const depth = spec.depthM ?? 480;
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++){
    const x = g.x0 + (i + 0.5) * g.cell, z = g.z0 + (j + 0.5) * g.cell, o = (j * g.w + i) * 4;
    let c = FLOOR;
    if (T.blocked(x, z, spec)){
      const h = T.valleyHeight(x, z, spec, false);
      if (h < 6) c = OBST;
      else { const t = Math.min(1, h / (depth * 0.5)); c = [18 + 40 * t, 22 + 42 * t, 32 + 46 * t]; }
    }
    rgba[o] = c[0]; rgba[o + 1] = c[1]; rgba[o + 2] = c[2]; rgba[o + 3] = 255;
  }
}

/** Pure. Everything the radar draws, each from the site list the 3D scene builds it from (metres). */
export function mapObjects(spec){
  const pillars = T.pillarSites(spec), lots = hollowLots(pillars), road = roadsideSites(T, spec), tw = T.towerSite(spec), rz = T.roadZ(tw.gx);
  let zA = null, zB = null;   // the pass tower spans the pass: where the ground at its x is low (same scan valley3d builds the tower with)
  for (let z = -80; z <= 200; z += 2) if (T.valleyHeight(tw.gx, z, spec) < 10){ if (zA === null) zA = z; zB = z; }
  const end = (p, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z), k = p.radius * 0.92 / d; return {x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k}; };
  const beams = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => [end(pillars[i], pillars[j]), end(pillars[j], pillars[i])]);   // the night beams, pillar to pillar
  return {
    stones: T.stoneSites(spec), pillars, beams, band: shadowBand(spec), laybys: T.laybySites(spec),
    houses: lots.houses, depot: lots.depot, inn: lots.inn, hollow: {x0: lots.hx0, x1: lots.hx1, z0: lots.hz0, z1: lots.hz1},
    shops: road.shops.map(s => s.rect), shrines: road.shrines.map(s => s.rect),
    tower: {x0: tw.face, x1: tw.face + tw.gd, z0: (zA ?? -42) - 2, z1: (zB ?? 98) + 2, rz}
  };
}

/** Pure. Where a ray from the picture's centre towards (dx, dz) game metres (dx grows west) meets a square of half-side `half` px: {x, y, a} in px from the centre, a = angle. */
export function rimPoint(dx, dz, half){
  const a = Math.atan2(dz, -dx), s = half / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
  return {x: Math.cos(a) * s, y: Math.sin(a) * s, a};
}

export function mountMinimap(G, cam){
  const view = document.getElementById('view'), c = document.createElement('canvas'), dpr = Math.min(devicePixelRatio || 1, 2);
  c.id = 'minimap'; c.setAttribute('role', 'img'); c.width = c.height = SIZE * dpr;
  c.style.cssText = `position:absolute;right:10px;top:10px;width:min(${SIZE}px,44vh);aspect-ratio:1;z-index:5;pointer-events:none;filter:drop-shadow(0 4px 12px rgba(0,0,0,.5))`;
  view.appendChild(c);
  const label = () => c.setAttribute('aria-label', G.t('core.map.aria'));
  G.on('lang:change', label); label();
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const spec = G.spec, O = mapObjects(spec), grid = mapGrid(), cc = Object.assign(document.createElement('canvas'), {width: grid.w, height: grid.h}), bc = cc.getContext('2d');
  const img = bc.createImageData(grid.w, grid.h), TL = 20, tcols = Math.ceil(grid.w / TL), trows = Math.ceil(grid.h / TL), done = new Set(), TM = TL * CELL;
  let ms = 0, near = {x: 0, z: 0}, pumping = false;
  c.dataset.bakeMs = 0; c.dataset.tiles = 0;
  // The ground is baked in 120 m tiles, only where it is needed: the tiles under the window at once (so the first frame is already full, login or not), then
  // the ring around the player in idle slices, nearest first. Walking 2.8 km bakes the same total as before, spread over the walk.
  const tileId = (tx, ty) => ty * tcols + tx, clampT = (v, n) => Math.max(0, Math.min(n - 1, v));
  function bakeTile(tx, ty){
    const id = tileId(tx, ty); if (done.has(id)) return; done.add(id);
    const t0 = performance.now(), i0 = tx * TL, j0 = ty * TL, i1 = Math.min(grid.w, i0 + TL), j1 = Math.min(grid.h, j0 + TL);
    bakeRows(spec, grid, img.data, j0, j1, i0, i1); bc.putImageData(img, 0, 0, i0, j0, i1 - i0, j1 - j0);
    ms += performance.now() - t0; c.dataset.bakeMs = Math.round(ms); c.dataset.tiles = done.size;
  }
  const tilesNear = (x, z, r) => {   // tiles within r metres of (x, z), nearest first
    const out = [], tx0 = clampT(Math.floor((x - r - grid.x0) / TM), tcols), tx1 = clampT(Math.floor((x + r - grid.x0) / TM), tcols), ty0 = clampT(Math.floor((z - r - grid.z0) / TM), trows), ty1 = clampT(Math.floor((z + r - grid.z0) / TM), trows);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) out.push([tx, ty, Math.hypot(grid.x0 + (tx + 0.5) * TM - x, grid.z0 + (ty + 0.5) * TM - z)]);
    return out.sort((p, q) => p[2] - q[2]);
  };
  function pump(){   // one tile per slice, from the ring of 300 m round the player
    pumping = false;
    const next = tilesNear(near.x, near.z, 300).find(([tx, ty]) => !done.has(tileId(tx, ty)));
    if (!next) return;
    bakeTile(next[0], next[1]); pumping = true; setTimeout(pump, 0);
  }
  const warm = (x, z) => { near = {x, z}; for (const [tx, ty] of tilesNear(x, z, SPAN / 2 + CELL)) bakeTile(tx, ty); if (!pumping){ pumping = true; setTimeout(pump, 0); } };
  { const pl = G.state.player; warm(pl.metres, pl.z ?? T.roadZ(pl.metres)); }

  const AMBER = '#ffd27a', HALF = IN / 2, CX = INSET + HALF, CY = INSET + HALF, ink = '#10131b';
  const frame = new Path2D(), cut = 11;   // the panel's outline: a square with cut corners
  frame.moveTo(cut, 0); frame.lineTo(SIZE - cut, 0); frame.lineTo(SIZE, cut); frame.lineTo(SIZE, SIZE - cut); frame.lineTo(SIZE - cut, SIZE); frame.lineTo(cut, SIZE); frame.lineTo(0, SIZE - cut); frame.lineTo(0, cut); frame.closePath();
  g.font = 'bold 8px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';

  const rectAt = (r, px, py, min = 0) => { const x = px(r.x1), y = py(r.z0); g.rect(x, y, Math.max(min, (r.x1 - r.x0) * K), Math.max(min, (r.z1 - r.z0) * K)); };
  const placed = [];
  function rim(px, py, gx, gz, draw){   // a marker on the picture's edge for a thing beyond it; one that would land on another is pushed inward
    const p = rimPoint(gx - px, gz - py, HALF - 7);
    let k = 1; while (placed.some(q => Math.hypot(q.x - p.x * k, q.y - p.y * k) < 15) && k > 0.4) k -= 0.12;
    placed.push({x: p.x * k, y: p.y * k});
    g.save(); g.translate(CX + p.x * k, CY + p.y * k); draw(p.a); g.restore();
  }
  const chevron = a => { g.save(); g.rotate(a); g.beginPath(); g.moveTo(9, 0); g.lineTo(4, -4); g.lineTo(4, 4); g.closePath(); g.fillStyle = AMBER; g.fill(); g.restore(); };
  const ring = n => { g.beginPath(); g.arc(0, 0, 5.5, 0, 7); g.fillStyle = ink; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.fillText(n, 0, 0.5); };

  G.on('tick', () => {
    const on = G.state.scene === 'valley'; c.style.display = on ? '' : 'none';
    if (!on) return;
    const pl = G.state.player, cx = pl.metres, cz = pl.z ?? T.roadZ(cx), a = cam.heading;
    if (Math.abs(cx - near.x) + Math.abs(cz - near.z) > 20) warm(cx, cz);
    const px = x => CX + mapDx(x - cx), py = z => CY + (z - cz) * K, inWin = (x, z, m = 0) => Math.abs(x - cx) < SPAN / 2 + m && Math.abs(z - cz) < SPAN / 2 + m;
    g.clearRect(0, 0, SIZE, SIZE);
    g.fillStyle = 'rgba(8,12,20,.8)'; g.fill(frame);
    g.save(); g.beginPath(); g.rect(INSET, INSET, IN, IN); g.clip();
    // the baked ground: the part of the window that overlaps the bake
    const wx = (cx - SPAN / 2 - grid.x0) / CELL, wz = (cz - SPAN / 2 - grid.z0) / CELL, ws = SPAN / CELL, sx = Math.max(0, wx), sy = Math.max(0, wz), ex = Math.min(grid.w, wx + ws), ey = Math.min(grid.h, wz + ws);
    if (ex > sx && ey > sy){ g.imageSmoothingEnabled = true; g.save(); g.translate(2 * CX, 0); g.scale(-1, 1); g.drawImage(cc, sx, sy, ex - sx, ey - sy, INSET + (sx - wx) * CELL * K, INSET + (sy - wz) * CELL * K, (ex - sx) * CELL * K, (ey - sy) * CELL * K); g.restore(); }   // the bake is in game x (west grows right): mirrored about the picture's middle
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1;
    for (const r of [60, 120]){ g.beginPath(); g.arc(CX, CY, r * K, 0, 7); g.stroke(); }
    // the night beams' shadow band: where the road is spider ground when the lantern is dark
    const [b0, b1] = O.band;
    if (b1 > cx - SPAN / 2 && b0 < cx + SPAN / 2){
      g.save(); g.beginPath(); g.rect(px(b1), INSET, (b1 - b0) * K, IN); g.clip(); 
      g.strokeStyle = 'rgba(255,110,90,.2)'; g.lineWidth = 1; g.beginPath(); for (let i = -IN; i < IN * 3; i += 9){ g.moveTo(INSET + i, INSET); g.lineTo(INSET + i - IN, INSET + IN); } g.stroke(); g.restore();
    }
    // the road: 11 m wide, its three passing bays
    g.lineCap = 'butt'; g.lineJoin = 'round';
    g.fillStyle = 'rgba(255,210,122,.5)';
    g.beginPath(); for (const l of O.laybys) if (Math.abs(l.x - cx) < SPAN / 2 + l.length) rectAt({x0: l.x - l.length / 2, x1: l.x + l.length / 2, z0: T.roadZ(l.x) + 5.5, z1: T.roadZ(l.x) + 5.5 + l.extra}, px, py); g.fill();
    g.strokeStyle = 'rgba(255,210,122,.5)'; g.lineWidth = 11 * K; g.beginPath();
    for (let x = cx - SPAN / 2 - 10, first = true; x <= cx + SPAN / 2 + 10; x += 20, first = false){ const X = px(x), Y = py(T.roadZ(x)); first ? g.moveTo(X, Y) : g.lineTo(X, Y); }
    g.stroke();
    // night beams between the pillars (overhead, so drawn as an open outline) and the pillars themselves
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.fillStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.setLineDash([3, 2]);
    for (const [p, q] of O.beams){
      const d = Math.hypot(q.x - p.x, q.z - p.z), nx = -(q.z - p.z) / d * 14, nz = (q.x - p.x) / d * 14;
      if (!inWin((p.x + q.x) / 2, (p.z + q.z) / 2, d / 2 + 20)) continue;
      g.beginPath(); g.moveTo(px(p.x + nx), py(p.z + nz)); g.lineTo(px(q.x + nx), py(q.z + nz)); g.lineTo(px(q.x - nx), py(q.z - nz)); g.lineTo(px(p.x - nx), py(p.z - nz)); g.closePath(); g.fill(); g.stroke();
    }
    g.setLineDash([]);
    for (const p of O.pillars) if (inWin(p.x, p.z, p.radius)){ g.beginPath(); g.arc(px(p.x), py(p.z), p.radius * K, 0, 7); g.fillStyle = '#1b1f2a'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = AMBER; g.stroke(); g.beginPath(); g.arc(px(p.x), py(p.z), 2, 0, 7); g.fillStyle = AMBER; g.fill(); }
    // Whitelamp Hollow: its households (the depot and the inn outlined), white like the lights the 3D scene gives them
    g.fillStyle = '#f4f6fb'; g.beginPath(); for (const h of O.houses) if (inWin((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2, 10)) rectAt(h, px, py, 2.2); g.fill();
    g.strokeStyle = '#f4f6fb'; g.lineWidth = 1.2; g.beginPath(); rectAt(O.depot, px, py); rectAt(O.inn, px, py); g.stroke();
    // lamp stalls and shrines along the road's south shoulder
    g.fillStyle = AMBER; g.beginPath(); for (const s of O.shops) if (inWin(s.x0, s.z0, 10)) rectAt(s, px, py, 3); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); for (const s of O.shrines) if (inWin(s.x0, s.z0, 10)){ g.moveTo(px((s.x0 + s.x1) / 2) + 2, py((s.z0 + s.z1) / 2)); g.arc(px((s.x0 + s.x1) / 2), py((s.z0 + s.z1) / 2), 2, 0, 7); } g.fill();
    // the pass tower across the pass, once it is in the window
    const t = O.tower; if (inWin(t.x0, (t.z0 + t.z1) / 2, 40)){ g.fillStyle = '#2a3140'; g.strokeStyle = AMBER; g.lineWidth = 1.5; g.beginPath(); rectAt({x0: t.x0, x1: t.x1, z0: t.z0, z1: t.z1}, px, py); g.fill(); g.stroke(); }
    // mile stones
    for (const s of O.stones) if (inWin(s.x, s.z, 6)){ g.save(); g.translate(px(s.x), py(s.z)); ring(s.n); g.restore(); }
    g.restore();
    placed.length = 0;
    // beyond the picture: the pass tower with its distance, Whitelamp Hollow, the next stone each way -- each on the rim, in its own direction
    const tcx = t.x0, tcz = t.rz;
    if (!inWin(tcx, tcz, -8)) rim(cx, cz, tcx, tcz, ang => { chevron(ang); g.save(); g.translate(-Math.cos(ang) * 11, -Math.sin(ang) * 11); g.strokeStyle = AMBER; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-3, 4); g.lineTo(-3, -4); g.lineTo(3, -4); g.lineTo(3, 4); g.stroke(); g.restore(); });
    const hz = O.hollow, hxn = Math.max(hz.x0, Math.min(hz.x1, cx)), hzn = Math.max(hz.z0, Math.min(hz.z1, cz));
    if (!inWin(hxn, hzn, -8)) rim(cx, cz, hxn, hzn, ang => { chevron(ang); g.save(); g.translate(-Math.cos(ang) * 11, -Math.sin(ang) * 11); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -5); g.lineTo(5, -1); g.lineTo(4, 4); g.lineTo(-4, 4); g.lineTo(-5, -1); g.closePath(); g.fill(); g.restore(); });
    const ahead = O.stones.find(s => !inWin(s.x, s.z, -8) && s.x > cx), behind = O.stones.findLast(s => !inWin(s.x, s.z, -8) && s.x < cx);
    for (const s of [ahead, behind]) if (s) rim(cx, cz, s.x, s.z, ang => { g.save(); g.translate(-Math.cos(ang) * 11, -Math.sin(ang) * 11); ring(s.n); g.restore(); chevron(ang); });
    // you: the arrow in the middle points the way you face
    g.save(); g.translate(CX, CY); g.rotate(facingOnMap(a));
    g.beginPath(); g.moveTo(8, 0); g.lineTo(-5, 5.5); g.lineTo(-2.5, 0); g.lineTo(-5, -5.5); g.closePath();
    g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = ink; g.stroke(); g.restore();
    // the frame: a double line with cut corners, corner studs, a ruler that scrolls with the ground (a tick every 40 m), and a notch for north
    g.strokeStyle = AMBER; g.lineWidth = 1.5; g.stroke(frame);
    g.strokeStyle = 'rgba(255,210,122,.45)'; g.lineWidth = 1; g.strokeRect(INSET - 2.5, INSET - 2.5, IN + 5, IN + 5);
    g.beginPath();
    for (let m = Math.ceil((cx - SPAN / 2) / 40) * 40; m < cx + SPAN / 2; m += 40){ const X = px(m), L = m % 400 === 0 ? 6 : 3; g.moveTo(X, INSET - 2.5); g.lineTo(X, INSET - 2.5 - L); g.moveTo(X, INSET + IN + 2.5); g.lineTo(X, INSET + IN + 2.5 + L); }
    for (let m = Math.ceil((cz - SPAN / 2) / 40) * 40; m < cz + SPAN / 2; m += 40){ const Y = py(m); g.moveTo(INSET - 2.5, Y); g.lineTo(INSET - 5.5, Y); g.moveTo(INSET + IN + 2.5, Y); g.lineTo(INSET + IN + 5.5, Y); }
    g.stroke();
    g.fillStyle = AMBER; for (const [x, y] of [[cut - 2, 2], [SIZE - cut + 2, 2], [cut - 2, SIZE - 2], [SIZE - cut + 2, SIZE - 2]]){ g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
    g.beginPath(); g.moveTo(SIZE / 2 - 4, INSET - 3); g.lineTo(SIZE / 2 + 4, INSET - 3); g.lineTo(SIZE / 2, INSET + 4); g.closePath(); g.fillStyle = '#fff'; g.fill();
  });
}
