// The whole-floor map: the 5.2 km disc with the named places of README section 1 on it, the road with its 8 stones, and you. Pure SVG built from the
// same pure sites the 3D scene is built from (terrain.js, hollow-layout.js): no image, no asset. Opened by the round button under the minimap, or the N key.
// Game x grows to the WEST and z to the SOUTH; the page is drawn north up, east on the right (the minimap's too), so toMap flips x and nothing else does. Metres, measured from the disc centre.
import * as T from './render/terrain.js';
import {hollowLots, ridgeLots} from './scenes/hollow-layout.js';
import {stoneAt} from './world-engine.js';

export const DIAMETER_M = 5200;        // floors/floor-049/README.md frontmatter: diameter_km 5.2
export const RADIUS = DIAMETER_M / 2;
const CENTRE_Z = 75;                   // the disc is centred on the valley, rim to rim: north rim -472 (42 + 430), south rim 620 (290 + 330) -> middle 74
const MID_SLOPE_M = 190;               // environment.yaml vertical_bands: mid_slope (the lantern station's shelf); same value as terrain.js
const GATE_Z = 28;                     // centre of the 140 m pass gate (terrain.js GATE_C)
const CLIFF_M = [110, 260];            // estimates: how far past the tower's back face the west-cliff scree slope and the mirror-pillar base lie (README gives order only)

/** Pure. The disc's centre in game metres: the road's midpoint (stone 4.5) and the valley's rim-to-rim middle. */
export const centre = spec => ({x: spec.stoneGapM * (spec.stones - 1) / 2, z: CENTRE_Z});

/** Pure. The 15 named places, game metres. src: 'game' = taken from the sites the 3D scene uses, 'band' = from a README height band, 'est' = README gives the order but no distance. */
export function atlasPlaces(spec){
  const hl = hollowLots(T.pillarSites(spec)), rl = ridgeLots(hl.xc), tw = T.towerSite(spec), mid = (r, k) => ({x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, ...k});
  let a = null, b = null;   // the mid-slope shelf north of the road: where the ground sits at the 190 m band
  for (let z = -42; z > -470; z -= 2) if (Math.abs(T.valleyHeight(hl.xc, z, spec, false) - MID_SLOPE_M) < 3){ a ??= z; b = z; }
  const stZ = a === null ? -246 : (a + b) / 2, stX = rl.reserved.register.x0 + 10, back = tw.face + tw.gd;
  return [
    {id: 'town', x: rl.xc, z: (rl.Z.rail + rl.Z.deckEnd) / 2, src: 'game', w: rl.X1 - rl.X0, h: rl.Z.deckEnd - rl.Z.rail},
    {id: 'dome', x: rl.dome.x, z: rl.dome.z, src: 'game'},
    mid(rl.reserved.register, {id: 'register', src: 'game'}),
    mid(rl.reserved.oil, {id: 'oil', src: 'game'}),
    mid(rl.reserved.tea, {id: 'tea', src: 'game'}),
    mid(rl.reserved.gateMouth, {id: 'gate', src: 'game'}),
    {id: 'ramp', x: T.terrainBounds(spec).x0 / 2 + 50, z: T.roadZ(-450), src: 'game'},   // the ramp climbs from stone 1 (x 0) out to x -900
    {id: 'station', x: stX, z: stZ, src: 'band'},
    {id: 'cellar', x: stX + 90, z: stZ, src: 'est'},
    {id: 'hollow', x: (hl.hx0 + hl.hx1) / 2, z: (hl.hz0 + hl.hz1) / 2, src: 'game', w: hl.hx1 - hl.hx0, h: hl.hz1 - hl.hz0},
    {id: 'terraces', x: rl.xc, z: 1400, src: 'est'},
    {id: 'beam', x: (hl.hx0 + hl.hx1) / 2, z: T.roadZ((hl.hx0 + hl.hx1) / 2), src: 'game'},
    {id: 'scree', x: back + CLIFF_M[0], z: GATE_Z, src: 'est'},
    {id: 'tower', x: tw.gx, z: GATE_Z, src: 'game', w: tw.gd, h: 140},
    {id: 'base', x: back + CLIFF_M[1], z: GATE_Z, src: 'est'}
  ];
}

/** Pure. A game point as seen on the map: metres from the disc centre, east on the right (x flipped), south down. */
export const toMap = (spec, p) => { const c = centre(spec); return {x: c.x - p.x, y: p.z - c.z}; };
/** Pure. The angle the 'you' arrow is drawn at (radians): heading runs from +x (west) toward +z (south); west is on the left of the page. */
export const youAngle = h => Math.PI - h;

/** Pure. The words of the map's accessible name, in walking order east to west. */
export const ORDER = ['gate', 'town', 'register', 'dome', 'tea', 'oil', 'terraces', 'ramp', 'station', 'cellar', 'hollow', 'beam', 'tower', 'scree', 'base'];

// Where each label sits (metres from the disc centre, map x: east on the right) and which way it is anchored; a leader line joins it to its marker when it is not right beside it.
const LABEL = {
  gate: [1000, 790, 'middle'], register: [500, 960, 'middle'], dome: [0, 790, 'middle'], tea: [-850, 790, 'middle'], oil: [-600, 960, 'middle'],
  town: [0, 470, 'middle'], terraces: [0, 1480, 'middle'], ramp: [2050, -330, 'middle'],
  station: [250, -520, 'start'], cellar: [-150, -520, 'end'], beam: [-300, -330, 'end'], hollow: [0, 300, 'middle'],
  tower: [-1450, -470, 'middle'], scree: [-1900, 330, 'middle'], base: [-2200, -300, 'middle']
};

const NS = 'http://www.w3.org/2000/svg', AMBER = '#ffd27a', INK = '#0b0e14', PAPER = '#f3ecdc';
const el = (tag, attrs = {}, kids = []) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); kids.forEach(c => e.append(c)); return e; };

/** Browser only. Builds the button and the overlay, wires N / Esc; waits for the game to be running. */
export function mountAtlas(G){
  const view = document.getElementById('view'), css = document.createElement('style');
  css.textContent = `
#atlasbtn[hidden]{display:none}
#atlasbtn{position:absolute;right:10px;top:calc(10px + min(176px,44vh) + 8px);z-index:5;width:46px;margin:0;padding:0;display:flex;flex-direction:column;align-items:center;gap:1px;background:none;border:0;color:#fff;font-family:inherit}
#atlasbtn .ic{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:rgba(21,37,61,.57);border:1px solid rgba(255,255,255,.75);box-shadow:0 3px 14px rgba(20,34,49,.25),inset 0 0 0 3px rgba(255,255,255,.11)}
#atlasbtn svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#atlasbtn .key{font-size:10px;line-height:11px;letter-spacing:.04em;text-shadow:0 1px 4px #000,0 0 8px #000}
#atlasbtn[aria-expanded="true"] .ic,#atlasbtn:active .ic{background:#8a5a1b;border-color:#ffae52}
body.touch #atlasbtn .key{display:none}
#atlas{position:absolute;inset:0;z-index:13;display:none;flex-direction:column;align-items:center;background:rgba(8,10,14,.93);outline:none;box-sizing:border-box;padding-bottom:44px}
#atlas.open{display:flex}
#atlas header{align-self:stretch;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px 0 58px;font-weight:700;letter-spacing:.06em;color:${AMBER}}
#atlas header button{width:44px;height:44px;margin:0;padding:0;border-radius:50%;font-size:22px;line-height:1;background:rgba(21,37,61,.57);border:1px solid rgba(255,255,255,.75);color:#fff}
#atlas header button:focus-visible,#atlasbtn:focus-visible .ic{outline:3px solid #fff;outline-offset:2px}
#atlas svg{flex:1;min-height:0;width:100%;max-width:100vh}
#atlas .pulse{animation:atlasPulse 1.6s ease-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes atlasPulse{from{opacity:.9;transform:scale(.6)}to{opacity:0;transform:scale(1.7)}}
@media (prefers-reduced-motion:reduce){#atlas .pulse{animation:none;opacity:.5}}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}`;
  document.head.append(css);
  const btn = Object.assign(document.createElement('button'), {id: 'atlasbtn', type: 'button', hidden: true});
  btn.setAttribute('aria-controls', 'atlas'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-keyshortcuts', 'N');
  btn.innerHTML = '<span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v3M3 12h3M12 18v3M18 12h3"/><circle cx="12" cy="12" r="1.6"/></svg></span><span class="key" aria-hidden="true">N</span>';
  const dlg = document.createElement('div'); dlg.id = 'atlas'; dlg.tabIndex = -1; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
  const title = document.createElement('span'), close = Object.assign(document.createElement('button'), {type: 'button', textContent: '×'});
  const head = document.createElement('header'); head.append(title, close);
  const desc = Object.assign(document.createElement('p'), {id: 'atlas-desc', className: 'sr'});
  dlg.setAttribute('aria-labelledby', 'atlas-title'); title.id = 'atlas-title'; dlg.setAttribute('aria-describedby', 'atlas-desc');
  view.append(btn, dlg);

  let svg = null, you = null, spec = null, places = null, last = '';
  const t = G.t, name = id => t('core.atlas.' + id), isOpen = () => dlg.classList.contains('open');
  const pos = () => { const p = G.state.player; return {x: p.metres, z: p.z ?? T.roadZ(p.metres)}; };

  function build(){
    spec = G.spec; places = atlasPlaces(spec);
    const c = centre(spec), P = Object.fromEntries(places.map(p => [p.id, {...p, ...toMap(spec, p)}])), M = (x, z) => toMap(spec, {x, z});
    const road = (x0, x1) => { const pts = []; for (let x = x0; x <= x1; x += 40){ const m = M(x, T.roadZ(x)); pts.push(m.x.toFixed(0) + ',' + m.y.toFixed(0)); } return pts.join(' '); };
    const tw = T.towerSite(spec), end = T.valleyLength(spec), b = T.terrainBounds(spec), x0 = c.x - (b.x0 + 100), x1 = c.x - tw.face;   // map x of the ramp's east end and of the tower's face
    const nrim = -472 - CENTRE_Z, srim = 620 - CENTRE_Z, fn = -42 - CENTRE_Z, fs = 290 - CENTRE_Z, g0 = -42 - CENTRE_Z, g1 = 98 - CENTRE_Z;
    const s = el('svg', {viewBox: '-2950 -2980 5900 5900', role: 'img', 'preserveAspectRatio': 'xMidYMid meet'});
    const defs = el('defs', {}, [el('clipPath', {id: 'atlas-disc'}, [el('circle', {r: RADIUS})])]);
    s.append(defs, el('circle', {r: RADIUS, fill: '#121722', stroke: AMBER, 'stroke-width': 18}), el('circle', {r: RADIUS - 70, fill: 'none', stroke: 'rgba(255,210,122,.3)', 'stroke-width': 6}));
    // the valley: its walls, then its floor narrowing to the 140 m gate at the pass tower
    s.append(el('polygon', {points: `${x0},${nrim} ${x1},${nrim} ${x1},${srim} ${x0},${srim}`, fill: '#262d3d'}));
    s.append(el('polygon', {points: `${x0},${fn} ${x1 + 170},${fn} ${x1},${g0} ${x1},${g1} ${x1 + 170},${fs} ${x0},${fs}`, fill: '#0d1119', stroke: 'rgba(255,210,122,.35)', 'stroke-width': 8}));
    // the ridge town's strip and the 19 terrace steps from the ridge out to the rim
    const town = P.town, g = el('g', {'clip-path': 'url(#atlas-disc)'});
    for (let k = 0; k < 19; k++){ const y = town.y + town.h / 2 + 40 + k * 100; g.append(el('line', {x1: -RADIUS, x2: RADIUS, y1: y, y2: y, stroke: 'rgba(255,210,122,.16)', 'stroke-width': 9})); }
    s.append(g, el('rect', {x: town.x - town.w / 2, y: town.y - town.h / 2, width: town.w, height: town.h, rx: 30, fill: '#5b4d2c', stroke: AMBER, 'stroke-width': 10}));
    // the road: the ramp and the last stretch to the tower dashed, the 2.8 km between stone 1 and stone 8 solid
    s.append(el('polyline', {points: road(b.x0 + 100, tw.face), fill: 'none', stroke: AMBER, 'stroke-width': 22, 'stroke-dasharray': '60 50', opacity: .55}));
    s.append(el('polyline', {points: road(0, end), fill: 'none', stroke: AMBER, 'stroke-width': 36, 'stroke-linecap': 'round'}));
    // the Hollow between four pillars, the night beams over it, the tower across the gate
    const h = P.hollow; s.append(el('rect', {x: h.x - h.w / 2, y: h.y - h.h / 2, width: h.w, height: h.h, fill: 'rgba(244,246,251,.12)', stroke: '#f4f6fb', 'stroke-width': 8, 'stroke-dasharray': '24 16'}));
    for (const p of T.pillarSites(spec)){ const m = M(p.x, p.z); s.append(el('circle', {cx: m.x, cy: m.y, r: 38, fill: '#1b1f2a', stroke: AMBER, 'stroke-width': 8})); }
    const tr = P.tower; s.append(el('rect', {x: tr.x - 45, y: tr.y - 80, width: 90, height: 160, fill: '#2a3140', stroke: AMBER, 'stroke-width': 10}));
    for (const st of T.stoneSites(spec)){ const m = M(st.x, st.z); s.append(el('circle', {cx: m.x, cy: m.y, r: 62, fill: INK, stroke: '#fff', 'stroke-width': 10}), Object.assign(el('text', {x: m.x, y: m.y + 1, 'font-size': 84, 'font-weight': 700, fill: '#fff', 'text-anchor': 'middle', 'dominant-baseline': 'central'}), {textContent: st.n})); }
    // the named places: a dot (the hidden cellar, hollow), its label, a leader line when the label stands off
    const labels = [], dot = (p, hid) => el('circle', {cx: p.x, cy: p.y, r: 52, fill: hid ? 'none' : AMBER, stroke: hid ? AMBER : INK, 'stroke-width': hid ? 14 : 10, 'stroke-dasharray': hid ? '22 14' : ''});
    for (const id of ORDER){
      const p = P[id], [lx, ly, an] = LABEL[id];
      if (!['town', 'hollow', 'tower', 'terraces'].includes(id)) s.append(dot(p, id === 'cellar'));
      if (id === 'terraces') s.append(el('path', {d: `M${p.x - 60} ${p.y + 40}l60 -90l60 90z`, fill: AMBER, stroke: INK, 'stroke-width': 10}));
      if (Math.hypot(lx - p.x, ly - p.y) > 240) s.append(el('line', {x1: p.x, y1: p.y, x2: lx, y2: ly + (ly > p.y ? -105 : 40), stroke: 'rgba(255,236,200,.7)', 'stroke-width': 7}));
      const tx = el('text', {x: lx, y: ly, 'text-anchor': an, 'font-size': 124, 'font-weight': 700, fill: PAPER, stroke: INK, 'stroke-width': 30, 'paint-order': 'stroke', 'stroke-linejoin': 'round'}); tx.dataset.id = id; labels.push(tx); s.append(tx);
    }
    // frame furniture: north, the 1 km bar, the 5.2 km across the disc
    const bar = (x1b, x2b, y) => el('path', {d: `M${x1b} ${y - 40}V${y + 40}M${x1b} ${y}H${x2b}M${x2b} ${y - 40}V${y + 40}`, stroke: PAPER, 'stroke-width': 14, fill: 'none'});
    const fur = (x, y, key, size = 110, an = 'middle') => { const e = el('text', {x, y, 'font-size': size, 'font-weight': 700, fill: PAPER, 'text-anchor': an}); e.dataset.fur = key; labels.push(e); s.append(e); };
    s.append(bar(-2880, -1880, -2640)); fur(-2380, -2700, 'km1');
    s.append(bar(-RADIUS, RADIUS, 2780)); fur(0, 2700, 'km52');
    s.append(el('path', {d: 'M0 -2850l-60 150h120z', fill: PAPER})); fur(0, -2880, 'n', 100);
    // you: an arrow that turns with the camera, a ring that breathes
    you = el('g', {}, [el('circle', {r: 120, fill: 'none', stroke: '#fff', 'stroke-width': 14, class: 'pulse'}), el('g', {class: 'turn'}, [el('path', {d: 'M170 0L-110 105L-50 0L-110 -105Z', fill: '#fff', stroke: INK, 'stroke-width': 26, 'stroke-linejoin': 'round'})])]);
    const yl = el('text', {x: 0, y: -190, 'font-size': 124, 'font-weight': 700, fill: '#fff', stroke: INK, 'stroke-width': 30, 'paint-order': 'stroke', 'text-anchor': 'middle'}); yl.dataset.fur = 'you'; labels.push(yl);
    you.append(yl); s.append(you);
    if (svg) svg.remove(); svg = s; s.labels = labels; dlg.append(s);
  }

  const words = () => {
    for (const e of svg.labels) e.textContent = e.dataset.id ? name(e.dataset.id) : t('core.atlas.' + e.dataset.fur);
    title.textContent = t('core.atlas.title'); close.setAttribute('aria-label', t('core.atlas.close')); btn.setAttribute('aria-label', t('core.atlas.open'));
    desc.textContent = t('core.atlas.desc', {places: ORDER.map(name).join(t('core.atlas.sep'))});
    svg.setAttribute('aria-label', t('core.atlas.aria', {km: (DIAMETER_M / 1000).toFixed(1)}));
  };
  const place = () => {
    const p = pos(), m = toMap(spec, p), a = G.app3d.cam.heading;
    you.setAttribute('transform', `translate(${m.x.toFixed(0)} ${m.y.toFixed(0)})`);
    you.querySelector('.turn').setAttribute('transform', `rotate(${(youAngle(a) * 180 / Math.PI).toFixed(0)})`);
    const key = stoneAt(spec, p.x) + ':' + Math.round(p.x / 10);
    if (key !== last){ last = key; dlg.setAttribute('aria-label', t('core.atlas.here', {stone: stoneAt(spec, p.x), m: Math.round(p.x)})); }
  };
  let from = null;
  function open(on){
    if (on === isOpen()) return;
    if (on && !svg){ build(); words(); }
    dlg.classList.toggle('open', on); btn.setAttribute('aria-expanded', String(on));
    if (on){ from = document.activeElement; place(); dlg.focus(); }
    else if (from && from.isConnected) { from.focus(); from = null; }
  }
  btn.onclick = e => { open(!isOpen()); if (e.detail) btn.blur(); };   // a mouse click must not leave focus here, or Space would press the button again
  close.onclick = e => { open(false); if (e.detail) close.blur(); };
  dlg.append(head, desc);
  dlg.addEventListener('keydown', e => {   // one focusable thing inside (the close button): Tab only moves between it and the dialog
    if (e.key === 'Tab'){ e.preventDefault(); (document.activeElement === close ? dlg : close).focus(); }
  });
  addEventListener('keydown', e => { if (isOpen() && e.code === 'Space' && document.activeElement === close) e.stopImmediatePropagation(); }, true);   // Space on the button closes the map; the game must not also start walking
  G.on('key', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || G.state.scene !== 'valley') return;
    if (e.key === 'n' || e.key === 'N') open(!isOpen());
    else if (e.key === 'Escape' && isOpen()) open(false);
  });
  G.on('tick', () => {
    const on = G.state.scene === 'valley'; btn.hidden = !on;
    if (!on && isOpen()) open(false);
    else if (isOpen()) place();
  });
  G.on('dialogue:opened', () => open(false));
  G.on('lang:change', () => { btn.setAttribute('aria-label', t('core.atlas.open')); if (svg) words(); });
  btn.setAttribute('aria-label', t('core.atlas.open'));
}
