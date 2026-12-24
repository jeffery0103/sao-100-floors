/**
 * Floor 31 forest floor, made in code: needle litter, moss and a trail, then ferns, grass, roots, logs, stumps, rocks and mushrooms.
 *
 * Everything follows the trees: litter lies under them, plants avoid trunks and the trail winds between them.
 * The litter sheet is always drawn. The rest appears only near the camera, so the town and the arena do not pay for it.
 * Units: metres, +Y up. `trees`: [{ x, y, z, scale }].
 */
import * as THREE from 'three';
import { mulberry32 } from '../architecture/building-kit.js';
import { makeCanvas, makeTexture, reliefMaps } from './forest.js';

const SEED = 31078;
const GROUND = -0.1;                                          // top of the grass
const AREA = { x: 84, z: -206, w: 248, d: 356 };              // the wood, east of the town
const CELL = 0.5;                                             // mask resolution
const EDGE = 334;                                             // the floor ends a few metres further out
// Leaves the north road (mud-ground.js), goes round the wood over two footbridges and ends at the south road.
const TRAIL = [[113, -20], [123, -24], [138, -19], [154, -17], [167.3, -25.2], [172, -34], [176.7, -42.8], [194, -60], [222, -70], [248, -62], [266, -40], [276, -12], [279, 10],
  [275.8, 26.4], [272, 35.6], [268.2, 44.8], [256, 68], [236, 84], [216, 92], [201, 95]];
const TRAIL_HALF = 1.3;
const PLANT_RANGE = 66;
const DETAIL_RANGE = 60;    // roots, logs and rocks are drawn when the camera is this close to the wood
const STEP = 3;             // re-pick the plants after the camera moves this far

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x, z) {
  const i = Math.floor(x); const j = Math.floor(z);
  const u = smooth(0, 1, x - i); const v = smooth(0, 1, z - j);
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * u;
  const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * u;
  return a + (b - a) * v;
}

// Bend the trail around trunks, keeping it smooth.
function layTrail(trees, bridges) {
  const curve = new THREE.CatmullRomCurve3(TRAIL.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const points = curve.getSpacedPoints(190);
  const around = points.map((p) => trees.filter((t) => Math.hypot(p.x - t.x, p.z - t.z) < 14));
  for (let round = 0; round < 80; round++) {
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i];
      p.x += ((points[i - 1].x + points[i + 1].x) / 2 - p.x) * 0.4;
      p.z += ((points[i - 1].z + points[i + 1].z) / 2 - p.z) * 0.4;
      for (const t of around[i]) {
        const d = Math.hypot(p.x - t.x, p.z - t.z);
        const clear = 1.6 + 1.9 * t.scale; // keep out from under the boughs
        if (d > 0.01 && d < clear) { p.x += ((p.x - t.x) / d) * (clear - d) * 0.6; p.z += ((p.z - t.z) / d) * (clear - d) * 0.6; }
      }
      for (const b of bridges) { // straight over the bridges
        const [dx, dz] = [p.x - b.x, p.z - b.z]; const [sin, cos] = [Math.sin(b.yaw), Math.cos(b.yaw)]; const aside = dx * cos - dz * sin;
        if (Math.abs(dx * sin + dz * cos) < b.length / 2 + 2 && Math.abs(aside) < 8) { p.x -= cos * aside; p.z += sin * aside; }
      }
    }
  }
  return points;
}

// Ground map. R litter, G trail, B moss, A dark ring around trunks. Nothing grows on the cart road and in the river.
function groundMask(trees, trail, river, roads) {
  const w = AREA.w / CELL; const d = AREA.d / CELL;
  const cover = new Float32Array(w * d); const ring = new Float32Array(w * d); const path = new Float32Array(w * d); const bare = new Float32Array(w * d);
  const splat = (field, x, z, radius, value, mix) => {
    const cx = (x - AREA.x) / CELL; const cz = (z - AREA.z) / CELL; const r = radius / CELL;
    for (let j = Math.max(0, Math.floor(cz - r)); j < Math.min(d, cz + r); j++) for (let i = Math.max(0, Math.floor(cx - r)); i < Math.min(w, cx + r); i++) {
      const v = value(Math.hypot(i + 0.5 - cx, j + 0.5 - cz) * CELL);
      field[j * w + i] = mix(field[j * w + i], v);
    }
  };
  const add = (a, b) => a + b;
  for (const t of trees) {
    splat(cover, t.x, t.z, 16, (r) => Math.exp(-((r / (5.4 * t.scale)) ** 2)), add);
    splat(ring, t.x, t.z, 2.6 * t.scale, (r) => 1 - smooth(0.2, 2.4 * t.scale, r), Math.max);
  }
  for (let i = 1; i < trail.length; i++) for (let k = 0; k < 4; k++) {
    const p = trail[i - 1].clone().lerp(trail[i], k / 4);
    splat(path, p.x, p.z, 3, (r) => 1 - smooth(TRAIL_HALF * 0.55, TRAIL_HALF * 1.7, r), Math.max);
  }
  for (const q of river.points) splat(bare, q.x, q.z, q.half + 3, (r) => 1 - smooth(q.half - 0.2, q.half + 1.4, r), Math.max);
  const wheel = new Float32Array(w * d);
  for (const { points, half } of roads) for (const [x, z] of points) splat(wheel, x, z, half + 3, (r) => 1 - smooth(half * 0.7, half + 1.6, r), Math.max);
  const data = new Uint8Array(w * d * 4);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const x = AREA.x + (i + 0.5) * CELL; const z = AREA.z + (j + 0.5) * CELL; const k = j * w + i;
    const town = Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) / Math.SQRT2);
    const inside = smooth(86, 91, town) * (1 - smooth(EDGE - 7, EDGE - 1, Math.hypot(x, z)))
      * smooth(0, 6, x - AREA.x) * smooth(0, 6, z - AREA.z) * smooth(0, 6, AREA.z + AREA.d - z) * (1 - bare[k]) * (1 - wheel[k]);
    const litter = smooth(0.12, 0.62, cover[k] + (noise(x * 0.23, z * 0.23) - 0.5) * 0.4);
    const trailEdge = smooth(82, 88, town);
    data.set([255 * clamp(litter * inside), 255 * path[k] * trailEdge * (1 - bare[k]), 255 * smooth(0.42, 0.75, noise(x * 0.13 + 40, z * 0.13) * 0.7 + noise(x * 0.5, z * 0.5) * 0.3), 255 * ring[k]], k * 4);
  }
  const texture = new THREE.DataTexture(data, w, d, THREE.RGBAFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const read = (x, z, channel) => {
    const i = Math.floor((x - AREA.x) / CELL); const j = Math.floor((z - AREA.z) / CELL);
    return i < 0 || j < 0 || i >= w || j >= d ? 0 : data[(j * w + i) * 4 + channel] / 255;
  };
  // Soft humps under the litter, flat along the trail and at the edges.
  const height = (x, z) => {
    const l = read(x, z, 0); const t = read(x, z, 1);
    return GROUND + 0.03 + l * (1 - t * 0.8) * (0.04 + 0.2 * noise(x * 0.19, z * 0.19)) + read(x, z, 3) * l * 0.05;
  };
  return { texture, read, height };
}

// ---------- textures ----------

// Seamless litter: soil, crossed needles, twigs, cones and moss cushions.
function litterTextures(rng) {
  const size = 1024;
  const colour = makeCanvas(size); const height = makeCanvas(size);
  const c = colour.getContext('2d'); const h = height.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#4b3d30'; c.fillRect(0, 0, size, size);
  h.fillStyle = '#383838'; h.fillRect(0, 0, size, size);
  const tiled = (x, y, r, paint) => {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      if (x + dx > -r && x + dx < size + r && y + dy > -r && y + dy < size + r) paint(x + dx, y + dy);
    }
  };
  const blob = (r, fill, grey, alpha) => {
    const a = rng() * 3; const flat = 0.6 + rng() * 0.4;
    tiled(rng() * size, rng() * size, r, (x, y) => {
      for (const [ctx, style] of [[c, fill], [h, grey]]) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${style},${alpha})`); g.addColorStop(1, `rgba(${style},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * flat, a, 0, 7); ctx.fill();
      }
    });
  };
  for (let i = 0; i < 120; i++) blob(40 + rng() * 90, rng() < 0.5 ? '44,34,26' : '104,82,58', rng() < 0.5 ? '30,30,30' : '96,96,96', 0.5);
  c.lineCap = h.lineCap = 'round';
  const needle = (length, width, rgb, grey) => {
    const a = rng() * Math.PI * 2; const bend = (rng() - 0.5) * length * 0.3;
    const ex = Math.cos(a) * length; const ey = Math.sin(a) * length;
    tiled(rng() * size, rng() * size, length, (x, y) => {
      for (const [ctx, style] of [[c, rgb], [h, `${grey},${grey},${grey}`]]) {
        ctx.strokeStyle = `rgb(${style})`; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + ex / 2 - ey / length * bend, y + ey / 2 + ex / length * bend, x + ex, y + ey); ctx.stroke();
      }
    });
  };
  for (let i = 0; i < 15000; i++) {
    const k = 0.55 + (i / 15000) * 0.45; const t = rng();
    const rgb = t < 0.6 ? [150, 103, 62] : t < 0.88 ? [118, 88, 60] : [104, 112, 62];
    needle(9 + rng() * 15, 1.5 + rng() * 0.9, rgb.map((v) => Math.round(v * k * (0.75 + rng() * 0.4))), Math.round(60 + k * 130 * (0.8 + rng() * 0.2)));
  }
  for (let i = 0; i < 70; i++) needle(40 + rng() * 80, 3 + rng() * 4, [88, 72, 58], 215);
  for (let i = 0; i < 34; i++) { // cones
    const a = rng() * 3; const l = 15 + rng() * 9;
    tiled(rng() * size, rng() * size, 30, (x, y) => {
      for (let s = 0; s < 6; s++) {
        const px = x + Math.cos(a) * (s - 2.5) * l * 0.3; const py = y + Math.sin(a) * (s - 2.5) * l * 0.3;
        const r = l * 0.3 * Math.sin(((s + 1) / 7) * Math.PI) + 2;
        c.fillStyle = s % 2 ? '#6e4c30' : '#8d6641'; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill();
        h.fillStyle = s % 2 ? '#b0b0b0' : '#f0f0f0'; h.beginPath(); h.arc(px, py, r, 0, 7); h.fill();
      }
    });
  }
  return { map: makeTexture(colour, THREE.SRGBColorSpace, true), ...reliefMaps(height, 512, 2.2, (u, v, k) => 238 - k * 0.1, true) };
}

// Four quarters: fern frond, grass tuft (cut out) and grey bark, grey rock (tinted per vertex).
const Q = { fern: [0, 0.5], grass: [0.5, 0.5], bark: [0, 0], rock: [0.5, 0] };
const quarter = ([u0, v0], u, v) => [u0 + 0.006 + clamp(u) * 0.488, v0 + 0.006 + clamp(v) * 0.488];

function partTextures(rng) {
  const size = 1024; const half = size / 2;
  const colour = makeCanvas(size); const height = makeCanvas(size);
  const c = colour.getContext('2d'); const h = height.getContext('2d', { willReadFrequently: true });
  h.fillStyle = '#404040'; h.fillRect(0, 0, size, size);
  c.lineCap = h.lineCap = 'round';
  const both = (style, grey, draw) => {
    for (const [ctx, s] of [[c, style], [h, `rgb(${grey},${grey},${grey})`]]) { ctx.fillStyle = ctx.strokeStyle = s; draw(ctx); }
  };
  const clip = (x, y, draw) => {
    for (const ctx of [c, h]) { ctx.save(); ctx.beginPath(); ctx.rect(x + 2, y + 2, half - 4, half - 4); ctx.clip(); }
    draw(); c.restore(); h.restore();
  };
  clip(0, 0, () => { // frond, base at the bottom
    const mid = half / 2; const pairs = 27;
    for (let i = 0; i < pairs; i++) {
      const t = i / pairs; const y = half - 40 - t * (half - 60);
      const l = 208 * Math.min(1, 0.45 + t * 2.6) * Math.pow(1 - t, 0.8) + 8;
      for (const side of [-1, 1]) {
        const a = side * (1.25 - t * 0.5); const n = Math.max(4, Math.round(l / 9));
        for (let k = 0; k <= n; k++) {
          const s = k / n; const x = mid + Math.sin(a) * l * s; const yy = y - Math.cos(a) * l * s + s * s * 10;
          const r = (11 * (1 - s * 0.75) * (1 - t * 0.45)) + 1.5; const g = 0.75 + s * 0.35 + rng() * 0.12;
          both(`rgb(${Math.round(76 * g)},${Math.round(116 * g)},${Math.round(48 * g)})`, Math.round(110 + 90 * s), (ctx) => {
            ctx.beginPath(); ctx.ellipse(x, yy, r * 0.5, r, a * 0.25 + side * 0.2, 0, 7); ctx.fill();
          });
        }
      }
    }
    both('#8c8a4c', 220, (ctx) => { ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(mid, half); ctx.lineTo(mid, 24); ctx.stroke(); });
  });
  clip(half, 0, () => { // tuft
    for (let i = 0; i < 74; i++) {
      const x0 = half * 1.5 + (rng() - 0.5) * 190; const lean = (x0 - half * 1.5) * 1.1 + (rng() - 0.5) * 150;
      const top = 40 + rng() * 300; const w = 5 + rng() * 6; const k = 0.62 + rng() * 0.5;
      const dry = rng() < 0.2;
      both(dry ? `rgb(${150 * k | 0},${128 * k | 0},${74 * k | 0})` : `rgb(${88 * k | 0},${120 * k | 0},${52 * k | 0})`, Math.round(90 + 110 * k), (ctx) => {
        const x1 = clamp(x0 + lean, half + 12, size - 12);
        ctx.beginPath(); ctx.moveTo(x0 - w, half); ctx.quadraticCurveTo(x0 - w * 0.6, (half + top) / 2, x1, top);
        ctx.quadraticCurveTo(x0 + w * 1.4, (half + top) / 2, x0 + w, half); ctx.fill();
      });
    }
  });
  clip(0, half, () => { // bark
    both('#8a857e', 100, (ctx) => ctx.fillRect(0, half, half, half));
    for (let i = 0; i < 900; i++) {
      const x = rng() * half; const y = half + rng() * half; const w = 4 + rng() * 8; const l = 14 + rng() * 44; const g = 104 + rng() * 80 | 0;
      const lean = (rng() - 0.5) * 12;
      // a ragged, pointed plate with a dark crack down one side
      both(`rgb(${g},${g - 5},${g - 11})`, g, (ctx) => {
        ctx.beginPath(); ctx.moveTo(x, y - l); ctx.quadraticCurveTo(x + w + lean, y - l * 0.2, x + lean, y + l);
        ctx.quadraticCurveTo(x - w + lean * 0.4, y + l * 0.2, x, y - l); ctx.fill();
      });
      both('#4b4641', 40, (ctx) => { ctx.lineWidth = 1.2 + (i % 3) * 0.7; ctx.beginPath(); ctx.moveTo(x, y - l); ctx.quadraticCurveTo(x + w + lean, y - l * 0.2, x + lean, y + l); ctx.stroke(); });
    }
  });
  clip(half, half, () => { // rock
    both('#94938f', 120, (ctx) => ctx.fillRect(half, half, half, half));
    for (let i = 0; i < 1700; i++) {
      const r = 2 + rng() * rng() * 34; const x = half + rng() * half; const y = half + rng() * half; const g = 92 + rng() * 105 | 0;
      c.globalAlpha = h.globalAlpha = 0.45;
      both(`rgb(${g},${g},${g - 4})`, g, (ctx) => { ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, i, 0, 7); ctx.fill(); });
    }
    c.globalAlpha = h.globalAlpha = 1;
    for (let i = 0; i < 16; i++) {
      let x = half + rng() * half; let y = half + rng() * half; let a = rng() * 6;
      const line = [[x, y]];
      for (let k = 0; k < 9; k++) { a += (rng() - 0.5) * 1.1; x += Math.cos(a) * 20; y += Math.sin(a) * 20; line.push([x, y]); }
      both('#4e4c4a', 24, (ctx) => { ctx.lineWidth = 2.5; ctx.beginPath(); line.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke(); });
    }
  });
  return { map: makeTexture(colour, THREE.SRGBColorSpace), ...reliefMaps(height, 512, 1.8, () => 222) };
}

// ---------- shapes ----------

function shape() {
  const position = []; const normal = []; const uv = []; const color = []; const index = [];
  return {
    position, normal, index,
    vertex(p, n, t, tint) {
      position.push(...p); normal.push(...n); uv.push(...t); color.push(...tint);
      return position.length / 3 - 1;
    },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setIndex(index);
      return g;
    },
  };
}

function fernGeometry(rng) {
  const s = shape(); const fronds = 10;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + (rng() - 0.5) * 0.5; const ox = Math.cos(a); const oz = Math.sin(a);
    const length = 0.62 + rng() * 0.3; const rise = 0.42 + rng() * 0.34; const wide = 0.15;
    let last;
    for (let i = 0; i <= 3; i++) {
      const t = i / 3; const out = length * (t * 0.72 + t * t * 0.28); const y = rise * Math.sin(t * 2.25) * 0.9 - 0.02;
      const shade = 0.42 + 0.58 * t;
      const row = [-1, 1].map((side) => s.vertex(
        [ox * out - oz * side * wide, y - t * 0.03, oz * out + ox * side * wide],
        new THREE.Vector3(ox * 0.45 - oz * side * 0.25, 1, oz * 0.45 + ox * side * 0.25).normalize().toArray(),
        quarter(Q.fern, (side + 1) / 2, t), [shade, shade, shade]));
      if (last) s.index.push(last[0], last[1], row[1], last[0], row[1], row[0]);
      last = row;
    }
  }
  return s.build();
}

function tuftGeometry() {
  const s = shape();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 4; const cx = Math.cos(a) * 0.34; const cz = Math.sin(a) * 0.34;
    const v = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([u, t]) => s.vertex([cx * u, t * 0.52 - 0.02, cz * u],
      new THREE.Vector3(cx * u, 1, cz * u).normalize().toArray(), quarter(Q.grass, (u + 1) / 2, t), Array(3).fill(0.42 + t * 0.58)));
    s.index.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
  return s.build();
}

const BARK = [0.5, 0.41, 0.33]; const MOSS = [0.34, 0.47, 0.2]; const STONE = [0.6, 0.62, 0.62]; const HEART = [0.74, 0.55, 0.36];
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// A bent, tapering round piece of wood through `points` (Vector3) with `radii`; moss grows on its upper side.
function wood(s, points, radii, sides, rng, { moss = 0.8, tint = BARK, rough = 0.12 } = {}) {
  const rows = []; const side = new THREE.Vector3(); const top = new THREE.Vector3(); const n = new THREE.Vector3(); const p = new THREE.Vector3();
  points.forEach((c, i) => {
    const along = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
    side.crossVectors(along, Math.abs(along.y) > 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    top.crossVectors(side, along);
    const row = []; let first = 1;
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const wobble = k === sides ? first : 1 + (rng() - 0.5) * 2 * rough; if (k === 0) first = wobble;
      n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(top, Math.sin(a));
      p.copy(c).addScaledVector(n, radii[i] * wobble);
      const green = clamp((n.y - 0.15) * 1.8) * moss * smooth(0.25, 0.6, noise(p.x * 1.7, p.z * 1.7));
      const dark = 0.65 + 0.35 * clamp(n.y + 0.7);
      row.push(s.vertex(p.toArray(), n.toArray(), quarter(Q.bark, k / sides, i / (points.length - 1)), blend(tint, MOSS, green).map((v) => v * dark)));
    }
    if (i) for (let k = 0; k < sides; k++) { const b = rows[i - 1]; s.index.push(b[k], row[k + 1], b[k + 1], b[k], row[k], row[k + 1]); }
    rows.push(row);
  });
  return rows;
}

// Close a cut or broken end with paler heartwood, slightly hollow.
function heartwood(s, row, centre, normal) {
  const at = (i) => s.position.slice(i * 3, i * 3 + 3);
  const middle = s.vertex(centre.toArray(), normal.toArray(), quarter(Q.rock, 0.5, 0.5), HEART.map((v) => v * 0.55));
  const rim = row.map((i, k) => s.vertex(at(i), normal.toArray(), quarter(Q.rock, 0.5 + Math.cos((k / row.length) * 6.3) * 0.3, 0.5 + Math.sin((k / row.length) * 6.3) * 0.3), HEART));
  // both windings: these ends can face either way
  for (let k = 0; k < rim.length - 1; k++) s.index.push(middle, rim[k], rim[k + 1], middle, rim[k + 1], rim[k]);
}

function buildDetails(trees, trail, mask, rng) {
  const s = shape(); const { height, read } = mask; const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mushroomSpots = [];
  const treeGap = (x, z) => trees.reduce((m, t) => Math.min(m, Math.hypot(x - t.x, z - t.z)), Infinity);
  const spot = (gap, litter = 0.45) => {
    for (let i = 0; i < 80; i++) {
      const x = AREA.x + 8 + rng() * (AREA.w - 12); const z = AREA.z + 6 + rng() * (AREA.d - 12);
      if (read(x, z, 0) > litter && read(x, z, 1) < 0.02 && treeGap(x, z) > gap) return [x, z];
    }
    return null;
  };

  for (const t of trees) { // roots
    const count = 4 + Math.floor(rng() * 2); const turn = rng() * 6;
    for (let i = 0; i < count; i++) {
      const a = turn + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.5; const l = (0.8 + rng() * 0.8) * t.scale; const bend = (rng() - 0.5) * 0.9;
      const points = [0, 0.4, 0.75, 1].map((k) => {
        const r = 0.12 * t.scale + l * k; const b = a + bend * k; const x = t.x + Math.cos(b) * r; const z = t.z + Math.sin(b) * r;
        return V(x, height(x, z) + [0.16 * t.scale, 0.045, 0.01, -0.07][Math.round(k * 3)], z);
      });
      wood(s, points, [0.13, 0.085, 0.055, 0.02].map((r) => r * t.scale), 5, rng, { moss: 0.7 });
    }
  }
  let logs = 0;
  for (let i = 0; i < 60 && logs < 30; i++) {
    const at = spot(1.6); if (!at) continue;
    const a = rng() * Math.PI; const l = 3 + rng() * 4.5; const r = 0.17 + rng() * 0.2; const dx = Math.cos(a) * l / 2; const dz = Math.sin(a) * l / 2;
    const steps = [-1, -0.6, -0.2, 0.2, 0.6, 1];
    if (steps.some((k) => { const x = at[0] + dx * k; const z = at[1] + dz * k; return treeGap(x, z) < 0.9 || read(x, z, 1) > 0.02 || read(x, z, 0) < 0.2; })) continue;
    logs += 1;
    const bow = (rng() - 0.5) * 0.3;
    const points = steps.map((k) => {
      const x = at[0] + dx * k - dz * bow * (1 - k * k) * 0.4; const z = at[1] + dz * k + dx * bow * (1 - k * k) * 0.4;
      return V(x, height(x, z) + r * 0.62, z);
    });
    const radii = steps.map((k) => r * (1 - (k + 1) * 0.14));
    const rows = wood(s, points, radii, 10, rng, { moss: 1 });
    const along = V(dx, 0, dz).normalize();
    heartwood(s, rows[0], points[0].clone().addScaledVector(along, r * 0.35), along.clone().negate());
    heartwood(s, rows.at(-1), points.at(-1).clone().addScaledVector(along, -r * 0.3), along);
    for (let b = 0; b < 3; b++) { // broken branches
      const k = 1 + Math.floor(rng() * 4); const lean = (rng() - 0.5) * 2.2; const base = points[k];
      const out = V(-along.z * Math.sin(lean), Math.cos(lean), along.x * Math.sin(lean)).addScaledVector(along, 0.5).normalize();
      const reach = 0.3 + rng() * 0.6;
      wood(s, [base, base.clone().addScaledVector(out, r + reach * 0.5), base.clone().addScaledVector(out, r + reach)], [0.05, 0.035, 0.012], 5, rng, { moss: 0.3 });
    }
    mushroomSpots.push([points[2].x - along.z * r * 1.5, points[2].z + along.x * r * 1.5]);
  }
  for (let i = 0; i < 26; i++) { // stumps
    const at = spot(2.2); if (!at) continue;
    const [x, z] = at; const y = height(x, z); const r = 0.2 + rng() * 0.16; const h = 0.3 + rng() * 0.45;
    const rows = wood(s, [V(x, y - 0.1, z), V(x, y + 0.1, z), V(x, y + h * 0.6, z), V(x + 0.03, y + h, z)], [r * 1.7, r * 1.2, r, r * 0.95], 11, rng, { moss: 0.5, rough: 0.1 });
    rows.at(-1).forEach((v, k, row) => { s.position[v * 3 + 1] += k === row.length - 1 ? s.position[row[0] * 3 + 1] - s.position[v * 3 + 1] : rng() * 0.12; });
    heartwood(s, rows.at(-1), V(x, y + h - 0.02, z), V(0, 1, 0));
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + rng(); const p = (d, up) => V(x + Math.cos(a) * d, height(x + Math.cos(a) * d, z + Math.sin(a) * d) + up, z + Math.sin(a) * d);
      wood(s, [p(r, 0.12), p(r + 0.35, 0.03), p(r + 0.8, -0.06)], [0.1, 0.07, 0.02], 5, rng);
    }
    mushroomSpots.push([x + r * 1.7, z + r]);
  }
  for (let i = 0; i < 85; i++) { // rocks
    const at = spot(0.9, 0.25); if (!at) continue;
    const big = rng() ** 3; const r = 0.14 + big * 0.75; const seed = rng() * 90; const flat = 0.55 + rng() * 0.3;
    const ball = new THREE.IcosahedronGeometry(1, big > 0.12 ? 4 : 2).attributes.position; const p = V(0, 0, 0); const y = height(...at) + r * 0.12;
    for (let k = 0; k < ball.count; k += 3) {
      const tri = [0, 1, 2].map((q) => {
        p.fromBufferAttribute(ball, k + q); const n = p.clone();
        const chip = 0.72 + 0.34 * noise(p.x * 1.6 + seed, p.z * 1.6 + p.y * 1.9 + seed) + 0.14 * noise(p.x * 4 + seed, p.y * 4 + p.z * 4);
        p.multiplyScalar(r * chip); p.y *= flat;
        return { p: p.clone(), n };
      });
      const face = tri[1].p.clone().sub(tri[0].p).cross(tri[2].p.clone().sub(tri[0].p)).normalize();
      const [u, v] = Math.abs(face.y) > 0.6 ? ['x', 'z'] : Math.abs(face.x) > 0.6 ? ['z', 'y'] : ['x', 'y'];
      s.index.push(...tri.map((q) => {
        const n = q.n.lerp(face, 0.22).normalize();
        const green = clamp((n.y - 0.35) * 2) * smooth(0.3, 0.55, noise(q.p.x * 2.5 + seed, q.p.z * 2.5));
        const dark = 0.6 + 0.4 * clamp(n.y + 0.6);
        return s.vertex([at[0] + q.p.x, y + q.p.y, at[1] + q.p.z], n.toArray(), quarter(Q.rock, 0.5 + q.p[u] * 0.62 / Math.max(r, 0.4), 0.5 + q.p[v] * 0.62 / Math.max(r, 0.4)), blend(STONE, MOSS, green).map((c) => c * dark));
      }));
    }
  }
  for (let i = 0; i < 260; i++) { // fallen twigs
    const at = spot(0.5, 0.35); if (!at) continue;
    const a = rng() * 6.3; const l = 0.3 + rng() * 0.9;
    const p = (k) => { const x = at[0] + Math.cos(a + k * 0.3) * l * k; const z = at[1] + Math.sin(a + k * 0.3) * l * k; return V(x, height(x, z) + 0.02, z); };
    wood(s, [p(0), p(0.5), p(1)], [0.022, 0.016, 0.006], 3, rng, { moss: 0 });
  }
  for (const [mx, mz] of mushroomSpots) {
    const red = rng() < 0.25; const cap = red ? [0.95, 0.2, 0.12] : [0.95, 0.68, 0.42];
    for (let i = 0; i < 3 + rng() * 4; i++) {
      const x = mx + (rng() - 0.5) * 0.5; const z = mz + (rng() - 0.5) * 0.5; const y = height(x, z); const k = 0.6 + rng() * 0.8;
      const rings = [[0.012, -0.02], [0.012, 0.09], [0.05, 0.085], [0.042, 0.115], [0.02, 0.135], [0, 0.138]]; let last;
      rings.forEach(([r, up], j) => {
        const row = Array.from({ length: 8 }, (_, q) => {
          const a = (q / 7) * Math.PI * 2; const n = V(Math.cos(a), j < 2 ? 0 : j === 2 ? -0.3 : j * 0.5, Math.sin(a)).normalize();
          return s.vertex([x + Math.cos(a) * r * k, y + up * k, z + Math.sin(a) * r * k], n.toArray(), quarter(Q.rock, 0.5, 0.5), j < 2 ? [1, 0.95, 0.85] : cap);
        });
        if (last) for (let q = 0; q < 7; q++) s.index.push(last[q], row[q], row[q + 1], last[q], row[q + 1], last[q + 1]);
        last = row;
      });
    }
  }
  return s.build();
}

// Cut a large mesh into blocks that share its vertices, so that those behind the camera are not drawn.
function inBlocks(whole, across = 3, down = 4) {
  const { attributes, index } = whole; const blocks = Array.from({ length: across * down }, () => []); const at = attributes.position;
  for (let i = 0; i < index.count; i += 3) {
    const k = index.getX(i); const u = Math.floor(((at.getX(k) - AREA.x) / AREA.w) * across); const v = Math.floor(((at.getZ(k) - AREA.z) / AREA.d) * down);
    blocks[Math.min(down - 1, Math.max(0, v)) * across + Math.min(across - 1, Math.max(0, u))].push(k, index.getX(i + 1), index.getX(i + 2));
  }
  const p = new THREE.Vector3();
  return blocks.filter((list) => list.length).map((list) => {
    const g = new THREE.BufferGeometry(); for (const [name, attribute] of Object.entries(attributes)) g.setAttribute(name, attribute);
    g.setIndex(list); const box = new THREE.Box3(); for (const k of list) box.expandByPoint(p.fromBufferAttribute(at, k));
    g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g;
  });
}

function sheetGeometry(mask) {
  const step = 2; const nx = AREA.w / step; const nz = AREA.d / step;
  const position = []; const uv = []; const index = []; const used = new Map();
  const vertex = (i, j) => {
    const key = j * (nx + 1) + i;
    if (!used.has(key)) {
      const x = AREA.x + i * step; const z = AREA.z + j * step;
      used.set(key, position.length / 3); position.push(x, mask.height(x, z), z); uv.push(x / 3.4, -z / 3.4);
    }
    return used.get(key);
  };
  const covered = (x, z) => mask.read(x, z, 0) + mask.read(x, z, 1) > 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = AREA.x + i * step; const z = AREA.z + j * step;
    if (![0.1, 1, 1.9].some((a) => [0.1, 1, 1.9].some((b) => covered(x + a, z + b)))) continue;
    const [a, b, c, d] = [vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1)];
    index.push(a, d, c, a, c, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Litter, moss and trail share one texture; the mask says where each lies, the texture's own relief breaks up the borders.
function sheetMaterial(textures, mask) {
  const material = new THREE.MeshStandardMaterial({
    map: textures.map, normalMap: textures.normalMap, roughnessMap: textures.orm, metalness: 0,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMask = { value: mask };
    shader.vertexShader = `varying vec2 vMask;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
      `#include <begin_vertex>\n vMask = vec2((position.x - ${AREA.x.toFixed(1)}) / ${AREA.w.toFixed(1)}, (position.z - ${AREA.z.toFixed(1)}) / ${AREA.d.toFixed(1)});`);
    shader.fragmentShader = `uniform sampler2D uMask;\nvarying vec2 vMask;\n${shader.fragmentShader}`.replace('#include <map_fragment>',
      `#include <map_fragment>
       vec4 mask = texture2D(uMask, vMask);
       float relief = texture2D(roughnessMap, vRoughnessMapUv).r;
       vec3 wide = texture2D(map, vMapUv * 0.19 + 0.37).rgb;
       float light = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
       vec3 litter = diffuseColor.rgb * (0.72 + 2.2 * dot(wide, vec3(0.33)));
       vec3 moss = vec3(0.55, 0.92, 0.26) * (0.022 + light * 0.95);
       vec3 trail = vec3(1.3, 0.92, 0.6) * (0.045 + light * 0.62);
       float mossy = smoothstep(0.35, 0.75, mask.b + (relief - 0.6) * 0.5) * 0.85;
       diffuseColor.rgb = mix(litter, moss, mossy);
       float worn = smoothstep(0.25, 0.7, mask.g + (0.6 - relief) * 0.35);
       diffuseColor.rgb = mix(diffuseColor.rgb, trail, worn) * (1.0 - 0.5 * mask.a);
       diffuseColor.a = max(smoothstep(0.12, 0.6, mask.r + (relief - 0.6) * 0.45 * step(0.01, mask.r)), smoothstep(0.1, 0.55, mask.g));`);
  };
  material.customProgramCacheKey = () => 'floor31-forest-sheet';
  return material;
}

// Plants sway, shrink away at the edge of their range and are lit the same from both sides.
function plantMaterial(textures, time) {
  const material = new THREE.MeshStandardMaterial({
    map: textures.map, normalMap: textures.normalMap, roughnessMap: textures.orm, metalness: 0,
    vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       vec3 root = instanceMatrix[3].xyz;
       transformed *= 1.0 - smoothstep(${(PLANT_RANGE * 0.7).toFixed(1)}, ${(PLANT_RANGE - STEP).toFixed(1)}, distance(root, cameraPosition));
       float bend = position.y * position.y * 0.09;
       transformed.x += sin(uTime * 1.6 + root.x * 0.9 + root.z * 0.5) * bend;
       transformed.z += sin(uTime * 1.3 + root.z * 0.8) * bend * 0.7;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  material.customProgramCacheKey = () => 'floor31-forest-plant';
  return material;
}

/** Build the forest floor under `trees`. */
export function createForestFloor(renderer, trees, { river, roads, bridges }) {
  const rng = mulberry32(SEED);
  const trail = layTrail(trees, bridges);
  const mask = groundMask(trees, trail, river, roads);
  const parts = partTextures(rng);
  const time = { value: 0 };
  const group = new THREE.Group();
  group.name = 'floor31_forest_floor';

  const sheet = new THREE.Mesh(sheetGeometry(mask), sheetMaterial(litterTextures(rng), mask.texture));
  sheet.name = 'forest_litter';
  sheet.receiveShadow = true;

  const detailMaterial = new THREE.MeshStandardMaterial({ map: parts.map, normalMap: parts.normalMap, roughnessMap: parts.orm, metalness: 0, vertexColors: true });
  const details = new THREE.Group();
  for (const part of inBlocks(buildDetails(trees, trail, mask, rng))) {
    const mesh = new THREE.Mesh(part, detailMaterial); mesh.name = 'forest_roots_logs_rocks'; mesh.receiveShadow = true; details.add(mesh);
  }
  details.name = 'forest_roots_logs_rocks';   // no shadows of their own: 155,000 triangles for a few centimetres of shade
  details.visible = false;
  group.add(sheet, details);

  // plants: ferns in damp patches, grass where light gets in
  const fern = []; const tuft = [];
  const up = new THREE.Vector3(0, 1, 0);
  const trunks = new Set(trees.flatMap((t) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => `${Math.round(t.x) + i},${Math.round(t.z) + j}`))));
  const plant = (list, x, z, size) => {
    const position = new THREE.Vector3(x, mask.height(x, z), z); const shade = 0.75 + rng() * 0.35;
    list.push({
      position,
      matrix: new THREE.Matrix4().compose(position, new THREE.Quaternion().setFromAxisAngle(up, rng() * 6.283), new THREE.Vector3(size, size * (0.8 + rng() * 0.4), size)),
      tint: new THREE.Color(shade * (0.9 + rng() * 0.25), shade, shade * (0.8 + rng() * 0.2)) });
  };
  for (let i = 0; i < 104000; i++) {
    const x = AREA.x + rng() * AREA.w; const z = AREA.z + rng() * AREA.d; const roll = rng();
    const litter = mask.read(x, z, 0); const worn = mask.read(x, z, 1);
    if (litter < 0.04 || worn > 0.12 || trunks.has(`${Math.round(x)},${Math.round(z)}`)) continue;
    const damp = smooth(0.48, 0.72, noise(x * 0.17 + 9, z * 0.17 + 5));
    if (roll < (damp * 0.42 + 0.03) * litter) plant(fern, x, z, 0.7 + rng() * 0.75);
    else if (roll > 1 - (0.4 * (1 - litter) + 0.13 + worn)) plant(tuft, x, z, 0.55 + rng() * 0.7);
  }
  const material = plantMaterial(parts, time);
  const beds = [['fern', fern, fernGeometry(rng)], ['grass', tuft, tuftGeometry()]].map(([name, members, geometry]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, members.length);
    mesh.name = `forest_${name}`;
    mesh.setColorAt(0, new THREE.Color(1, 1, 1)); // creates the colour buffer before the first compile
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0; mesh.visible = false; mesh.matrixAutoUpdate = false;
    group.add(mesh);
    return { mesh, members };
  });

  const bounds = new THREE.Box3(new THREE.Vector3(AREA.x + 8, -1, AREA.z), new THREE.Vector3(EDGE, 3, AREA.z + AREA.d));
  const last = new THREE.Vector3(Infinity, 0, 0);
  function pick(camera) {
    last.copy(camera.position);
    const gap = bounds.distanceToPoint(camera.position);
    if (details.visible !== gap < DETAIL_RANGE) {
      details.visible = !details.visible;
      renderer.shadowMap.needsUpdate = true;
    }
    for (const { mesh, members } of beds) {
      mesh.count = 0;
      if (gap < PLANT_RANGE) for (const m of members) {
        if (m.position.distanceToSquared(camera.position) > PLANT_RANGE * PLANT_RANGE) continue;
        mesh.setMatrixAt(mesh.count, m.matrix);
        mesh.setColorAt(mesh.count, m.tint);
        mesh.count += 1;
      }
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }

  return {
    group,
    trail,
    counts: { fern: fern.length, grass: tuft.length },
    update(camera, dt) {
      time.value += dt;
      if (camera.position.distanceTo(last) > STEP) pick(camera);
    },
    dispose() {
      for (const { mesh } of beds) mesh.dispose();
      mask.texture.dispose();
    },
  };
}
