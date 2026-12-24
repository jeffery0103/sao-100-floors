/**
 * Floor 31 teleport gate: twin carved obelisks on a stepped platform, with a curtain of blue light between them.
 * Reference: floors/floor-031/assets/teleport-gate-inn.jpeg (left half); the round paving follows floor-overview.jpeg.
 * It stands where the town model has its plain fountain. Units: metres, +Y up, front = +Z (south); steps on both sides.
 */
import * as THREE from 'three';
import { createBuilder } from './building-kit.js';
import { makeCanvas, makeTexture, reliefMaps } from '../vegetation/forest.js';

const SEED = 31041;
const BLUE = 0x58b8ff;
const PAVING = 0.12;        // top of the round paving
const DAIS = 0.92;          // top of the steps
const OBELISK_X = 2.7;
const CURTAIN = { bottom: 2.08, top: 2.34, y0: DAIS, y1: 7.7 };
const PLAIN = [0.5, 0, 0.5, 0.5];   // atlas regions: u, v, width, height
const SHAFT = [0, 0, 0.5, 1];
const PANEL = [0.5, 0.5, 0.5, 0.5];

// ---------- textures ----------

function stoneArt(size, rng) {
  const colour = makeCanvas(size); const height = makeCanvas(size); const light = makeCanvas(size);
  const c = colour.getContext('2d'); const h = height.getContext('2d', { willReadFrequently: true }); const e = light.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, size, size);
  h.fillStyle = '#a0a0a0'; h.fillRect(0, 0, size, size);
  c.lineJoin = h.lineJoin = e.lineJoin = 'round';
  c.lineCap = h.lineCap = e.lineCap = 'round';
  const trace = (ctx, style, width, points, dx = 0) => {
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dx) : ctx.moveTo(x + dx, y + dx)));
    ctx.stroke();
  };
  return {
    c, h, e,
    // weathered stone: soft blotches, pits and hairline cracks
    weather(x, y, w, d, base) {
      for (const ctx of [c, h]) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, d); ctx.clip(); }
      c.fillStyle = `rgb(${base})`; c.fillRect(x, y, w, d);
      const area = (w * d) / (512 * 512);
      for (let i = 0; i < 520 * area; i++) {
        const r = 6 + rng() * rng() * 90; const px = x + rng() * w; const py = y + rng() * d; const v = (rng() - 0.5) * 46;
        c.fillStyle = `rgba(${base.map((b) => Math.round(b + v)).join()},0.24)`;
        c.beginPath(); c.ellipse(px, py, r, r * (0.4 + rng() * 0.6), rng() * 3, 0, 7); c.fill();
      }
      for (let i = 0; i < 520 * area; i++) {
        const r = 0.7 + rng() * 2.4; const px = x + rng() * w; const py = y + rng() * d;
        c.fillStyle = 'rgba(60,55,50,0.34)'; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill();
        h.fillStyle = 'rgba(70,70,70,0.6)'; h.beginPath(); h.arc(px, py, r, 0, 7); h.fill();
      }
      for (let i = 0; i < 7 * area; i++) {
        let px = x + rng() * w; let py = y + rng() * d; let a = rng() * 6; const line = [[px, py]];
        for (let k = 0; k < 10; k++) { a += (rng() - 0.5) * 1.2; px += Math.cos(a) * 16; py += Math.sin(a) * 16; line.push([px, py]); }
        trace(c, 'rgba(58,52,47,0.6)', 1.6, line); trace(h, '#505050', 2.2, line);
      }
      c.restore(); h.restore();
    },
    // rain streaks
    streaks(x, y, w, d, count) {
      for (let i = 0; i < count; i++) {
        const px = x + rng() * w; const top = y + rng() * d * 0.7; const l = d * (0.1 + rng() * 0.3); const wide = 4 + rng() * 16;
        const g = c.createLinearGradient(0, top, 0, top + l);
        g.addColorStop(0, 'rgba(62,60,54,0)'); g.addColorStop(0.2, 'rgba(62,60,54,0.2)'); g.addColorStop(1, 'rgba(62,60,54,0)');
        c.fillStyle = g; c.fillRect(px, top, wide, l);
      }
    },
    carve(points, width, glow = 0) {
      trace(c, 'rgba(232,224,210,0.5)', width, points, width * 0.32); // lit lower lip
      trace(c, 'rgba(66,60,54,0.95)', width, points);
      trace(h, '#787878', width * 1.7, points); trace(h, '#181818', width * 0.9, points);
      if (glow) { trace(e, `rgba(255,255,255,${glow * 0.3})`, width * 1.5, points); trace(e, `rgba(255,255,255,${glow})`, width * 0.45, points); }
    },
    finish(relief, strength) {
      return { map: makeTexture(colour, THREE.SRGBColorSpace), emissiveMap: makeTexture(light, THREE.SRGBColorSpace), ...reliefMaps(height, relief, strength, (u, v, k) => 226 - k * 0.12) };
    },
  };
}

// Left half: one face of the shaft. Right half: plinth panel above plain stone.
function carvedTextures(rng) {
  const art = stoneArt(1024, rng);
  art.weather(0, 0, 512, 1024, [178, 169, 156]);
  art.weather(512, 0, 512, 512, [172, 163, 151]);
  art.weather(512, 512, 512, 512, [150, 146, 139]);
  art.streaks(0, 0, 512, 1024, 26);
  art.streaks(512, 0, 512, 512, 8);
  // nested angular channels climbing the shaft
  for (let i = 0; i < 4; i++) {
    const o = i * 27;
    art.carve([[118 + o, 1010], [118 + o, 800 - o * 0.4], [250 + o, 668 - o * 0.4], [250 + o, 330 + o * 0.4], [180 + o, 260 + o * 0.4], [180 + o, 96 + o * 1.1]], 8, i === 1 ? 1 : 0);
  }
  for (let i = 0; i < 3; i++) {
    const o = i * 27;
    art.carve([[440 - o, 1010], [440 - o, 900 - o * 0.4], [404 - o, 864 - o * 0.4]], 8);
    art.carve([[72 + o, 620 - o], [72 + o, 420 + o * 0.5], [150 + o * 0.6, 342 + o * 0.5]], 8, i === 0 ? 0.7 : 0);
    art.carve([[444 - o, 560 + o], [444 - o, 210 + o], [380 - o * 0.6, 146 + o]], 8, i === 2 ? 0.7 : 0);
  }
  art.carve([[40, 1016], [40, 30], [472, 30], [472, 1016]], 5);
  // plinth panel: stepped frame around a small gate sign
  const p = (points) => points.map(([x, y]) => [512 + x, y]);
  art.carve(p([[60, 60], [452, 60], [452, 452], [60, 452], [60, 60]]), 9);
  art.carve(p([[150, 372], [110, 332], [110, 180], [180, 110], [332, 110], [402, 180], [402, 332], [362, 372], [150, 372]]), 9);
  art.carve(p([[196, 340], [196, 200], [226, 168], [226, 340]]), 9, 0.9);
  art.carve(p([[286, 340], [286, 168], [316, 200], [316, 340]]), 9, 0.9);
  art.carve(p([[256, 320], [256, 140]]), 6, 0.6);
  return art.finish(1024, 2.6);
}

// Round paving seen from above: rings of slabs, a carved band and marks at the compass points.
function pavingTextures(rng) {
  const size = 1024; const mid = size / 2; const R = mid - 4; const art = stoneArt(size, rng);
  art.weather(0, 0, size, size, [128, 127, 124]);
  const polar = (r, a) => [mid + Math.cos(a) * r * R, mid + Math.sin(a) * r * R];
  const arc = (r, a0, a1) => Array.from({ length: 25 }, (_, i) => polar(r, a0 + ((a1 - a0) * i) / 24));
  const rings = [0.3, 0.46, 0.6, 0.71, 0.84, 0.985];
  for (let i = 1; i < rings.length; i++) {
    const count = [0, 12, 18, 0, 26, 32][i]; const shift = rng();
    for (let k = 0; k < count; k++) { // each slab gets its own shade
      const a0 = ((k + shift) / count) * Math.PI * 2; const a1 = a0 + (Math.PI * 2) / count; const v = rng();
      art.c.fillStyle = v < 0.5 ? `rgba(40,42,46,${0.34 * (0.5 - v) * 2})` : `rgba(214,206,190,${0.28 * (v - 0.5) * 2})`;
      art.c.beginPath(); arc(rings[i - 1], a0, a1).concat(arc(rings[i], a1, a0)).forEach(([x, y], q) => (q ? art.c.lineTo(x, y) : art.c.moveTo(x, y))); art.c.fill();
      art.carve([polar(rings[i - 1] + 0.006, a0), polar(rings[i] - 0.006, a0)], 3);
    }
  }
  for (const r of rings) for (let k = 0; k < 4; k++) art.carve(arc(r, (k * Math.PI) / 2, ((k + 1) * Math.PI) / 2), 4);
  for (let k = 0; k < 48; k++) { // carved band
    const a = (k / 48) * Math.PI * 2; const s = Math.PI / 48; const glow = k % 6 === 0 ? 0.9 : 0;
    art.carve(k % 2 ? [polar(0.63, a - s * 0.5), polar(0.68, a - s * 0.5), polar(0.68, a + s * 0.5)] : [polar(0.63, a), polar(0.655, a + s * 0.5), polar(0.68, a)], 5, glow);
  }
  for (let k = 0; k < 4; k++) for (const s of [-1, 1]) {
    const a = (k * Math.PI) / 2;
    art.carve([polar(0.74, a), polar(0.79, a + s * 0.045), polar(0.95, a)], 5, 0.8);
  }
  return art.finish(512, 2.2);
}

// ---------- shapes ----------

// A solid through horizontal rectangles with cut corners. `sections`: [{ y, w, d, c, x, z }], bottom to top.
// `uv(point, normal, side, along, climb)`: side 0 = +Z face, 2 = +X, 4 = -Z, 6 = -X, odd = corners, 8 = top.
function loft(sections, uv) {
  const position = []; const normal = []; const uvs = [];
  const rows = sections.map(({ y, w, d, c = 0.03, x = 0, z = 0 }) => {
    const a = w / 2; const b = d / 2;
    return [[-a + c, b], [a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c]].map(([px, pz]) => new THREE.Vector3(x + px, y, z + pz));
  });
  const bottom = sections[0].y; const total = sections.at(-1).y - bottom || 1;
  const triangle = (points, side, along) => {
    const n = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();
    points.forEach((p, i) => { position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); uvs.push(...uv(p, n, side, along[i], (p.y - bottom) / total)); });
  };
  for (let r = 1; r < rows.length; r++) for (let i = 0; i < 8; i++) {
    const [a, b] = [rows[r - 1][i], rows[r - 1][(i + 1) % 8]]; const [d, c] = [rows[r][i], rows[r][(i + 1) % 8]];
    triangle([a, b, c], i, [0, 1, 1]); triangle([a, c, d], i, [0, 1, 0]);
  }
  const top = rows.at(-1);
  for (let i = 1; i < 7; i++) triangle([top[0], top[i], top[i + 1]], 8, [0, 0, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

const flat = (p, n) => (Math.abs(n.y) > 0.6 ? [p.x, p.z] : Math.abs(n.x) > Math.abs(n.z) ? [p.z, p.y] : [p.x, p.y]);
const inRegion = ([u0, v0, w, h], u, v) => [u0 + w * (0.012 + 0.976 * Math.min(1, Math.max(0, u))), v0 + h * (0.012 + 0.976 * Math.min(1, Math.max(0, v)))];

function curtainGeometry() {
  const g = new THREE.BufferGeometry(); const position = []; const uv = []; const layer = []; const index = [];
  [-0.34, 0, 0.34].forEach((z, k) => {
    const { bottom, top, y0, y1 } = CURTAIN; const i = k * 4;
    position.push(-bottom, y0, z, bottom, y0, z, top, y1, z, -top, y1, z);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1); layer.push(k, k, k, k);
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('layer', new THREE.Float32BufferAttribute(layer, 1));
  g.setIndex(index);
  return g;
}

const glowing = (options) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...options });

// Falling and rising threads of light, brightest beside the obelisks and at the floor; the middle stays clear.
function curtainMaterial(time) {
  return glowing({
    uniforms: { uTime: time, uColour: { value: new THREE.Color(BLUE) } },
    vertexShader: `attribute float layer; varying vec2 vUv; varying float vLayer;
      void main() { vUv = uv; vLayer = layer; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColour; varying vec2 vUv; varying float vLayer;
      float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
      float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.0), f.x), f.y); }
      float threads(float count, float speed, float seed) {
        float x = vUv.x * count, id = floor(x) + seed, across = abs(fract(x) - 0.5) * 2.0;
        float run = noise(vec2(id * 3.7, vUv.y * 2.6 + uTime * speed * (hash(id) - 0.35)));
        return pow(1.0 - across, 3.0) * smoothstep(0.45, 0.95, run) * step(0.4, hash(id + 9.0));
      }
      void main() {
        float side = min(vUv.x, 1.0 - vUv.x);
        float edge = exp(-side * 17.0) + 0.16 * exp(-side * 5.0);
        float floorGlow = exp(-vUv.y * 9.0);
        float veil = noise(vec2(vUv.x * 5.0 + vLayer * 7.0, vUv.y * 3.0 - uTime * 0.22)) * noise(vec2(vUv.x * 11.0, vUv.y * 1.4 + uTime * 0.13 + vLayer));
        float lines = threads(46.0, 0.5, vLayer * 31.0) + 0.6 * threads(90.0, 0.9, vLayer * 57.0);
        float bands = smoothstep(0.93, 1.0, noise(vec2(vLayer * 5.0, vUv.y * 26.0 - uTime * 0.6))) * 0.22;
        float a = edge * (0.42 + 0.3 * veil) + floorGlow * (0.12 + 0.5 * veil) + veil * 0.14 + lines * (0.16 + 0.6 * exp(-side * 5.0)) + bands * edge;
        a *= (1.0 - smoothstep(0.55, 1.0, vUv.y)) * (0.92 + 0.08 * sin(uTime * 0.8));
        gl_FragColor = vec4(mix(uColour, vec3(0.86, 0.96, 1.0), clamp(a * 0.75, 0.0, 0.8)) * a * 0.27, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}

function createMotes(rng, time) {
  const count = 110; const position = []; const seed = [];
  for (let i = 0; i < count; i++) {
    const edge = rng() < 0.6 ? (rng() < 0.5 ? -1 : 1) * (1.5 + rng() * 0.5) : (rng() - 0.5) * 3.4;
    position.push(edge, DAIS, (rng() - 0.5) * 1.1); seed.push(rng());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.5, 0), 4.5); // the shader lifts them
  return new THREE.Points(g, glowing({
    uniforms: { uTime: time, uColour: { value: new THREE.Color(0xa8dcff) } },
    vertexShader: `attribute float seed; uniform float uTime; varying float vFade;
      void main() {
        float life = fract(seed * 7.3 + uTime * (0.05 + seed * 0.07));
        vec3 p = position + vec3(sin(uTime * 0.7 + seed * 40.0) * 0.09, life * (2.0 + seed * 4.2), cos(uTime * 0.6 + seed * 55.0) * 0.12);
        vFade = smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.55, 1.0, life));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = min(9.0, (22.0 + 26.0 * fract(seed * 91.0)) / -view.z);
      }`,
    fragmentShader: `uniform vec3 uColour; varying float vFade;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(uColour * pow(max(0.0, 1.0 - d), 1.6) * vFade, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
}

/** Build the gate. `material` is the shared town material set. */
export function createTeleportGate(material) {
  const b = createBuilder(SEED); const { rng } = b;
  const time = { value: 0 };

  // Cut stone from the carved atlas, and rougher masonry from the town set.
  const cut = (sections, region = PLAIN) => {
    const { x = 0, z = 0 } = sections[0]; const y = sections[0].y; const shift = [rng() * 0.3, rng() * 0.3];
    b.push('carved', loft(sections, (p, n, side, along, climb) => {
      if (region !== PLAIN && side % 2 === 0 && side < 8) return inRegion(region, along, climb);
      const [u, v] = flat(p.clone().sub(new THREE.Vector3(x, y, z)), n);
      return inRegion(PLAIN, 0.35 + shift[0] + u / 3, (Math.abs(n.y) > 0.6 ? 0.35 : 0) + shift[1] + v / 3);
    }));
  };
  const masonry = (sections) => b.push('plinth', loft(sections, (p, n) => flat(p, n).map((v) => v / 4.6)));
  const slab = (x, z, w, d, y0, y1) => cut([{ x, z, y: y0, w, d }, { x, z, y: y1 - 0.025, w, d }, { x, z, y: y1, w: w - 0.05, d: d - 0.05 }]);

  // round paving
  for (const [r, h] of [[7.0, PAVING], [7.45, 0.06]]) {
    const disc = new THREE.CylinderGeometry(r, r + 0.03, h, 72);
    const p = disc.attributes.position; const uv = disc.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 15, 0.5 - p.getZ(i) / 15);
    b.push('paving', disc, [0, h / 2, 0]);
  }

  // steps front and back, then the dais between the obelisks
  const rise = (DAIS - PAVING) / 5; const tread = 0.36; const back = 1.65;
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const depth = tread * (4 - i); const joint = (rng() - 0.5) * 0.9;
    for (const [x0, x1] of [[-1.6, joint], [joint, 1.6]]) slab((x0 + x1) / 2, s * (back + depth / 2), x1 - x0 - 0.012, depth, PAVING - 0.02, PAVING + rise * (i + 1));
  }
  for (const x of [-0.8, 0.8]) for (const z of [-0.825, 0.825]) slab(x, z, 1.588, 1.638, PAVING - 0.02, DAIS);

  for (const s of [-1, 1]) {
    const x = s * OBELISK_X;
    // footing and sloping plinth, upright beside the steps
    masonry([{ x: s * 3.25, y: PAVING - 0.02, w: 3.3, d: 6.7, c: 0.08 }, { x: s * 3.25, y: 0.38, w: 3.3, d: 6.7, c: 0.08 }, { x: s * 3.25, y: 0.42, w: 3.22, d: 6.62, c: 0.08 }]);
    masonry([{ x: s * 3.12, y: 0.4, w: 3.04, d: 6.1, c: 0.16 }, { x: s * 2.77, y: 1.06, w: 2.34, d: 3.7, c: 0.12 }, { x: s * 2.77, y: 1.12, w: 2.26, d: 3.62, c: 0.12 }]);
    // two-tier base
    cut([{ x, y: 1.1, w: 1.98, d: 1.8, c: 0.06 }, { x, y: 1.44, w: 1.94, d: 1.76, c: 0.06 }, { x, y: 1.54, w: 1.78, d: 1.6, c: 0.06 }]);
    cut([{ x, y: 1.54, w: 1.66, d: 1.48, c: 0.07 }, { x, y: 2.26, w: 1.56, d: 1.4, c: 0.07 }], PANEL);
    cut([{ x, y: 2.26, w: 1.64, d: 1.48, c: 0.08 }, { x, y: 2.36, w: 1.64, d: 1.48, c: 0.08 }, { x, y: 2.5, w: 1.38, d: 1.22, c: 0.08 }]);
    // shaft with a set-back shoulder and a broken, slanting point
    cut([{ x, y: 2.5, w: 1.26, d: 1.12, c: 0.1 }, { x, y: 5.75, w: 1.0, d: 0.9, c: 0.09 }, { x, y: 5.95, w: 0.9, d: 0.8, c: 0.12 }, { x, y: 7.35, w: 0.78, d: 0.7, c: 0.12 }], SHAFT);
    cut([{ x, y: 7.35, w: 0.78, d: 0.7, c: 0.12 }, { x: x + s * 0.06, y: 7.95, w: 0.46, d: 0.44, c: 0.11 }, { x: x + s * 0.13, y: 8.3, w: 0.13, d: 0.15, c: 0.04 }]);

    // lamp post with a banner, left and right of the front steps
    const px = s * 5.75; const pz = 2.6;
    b.cylinder('iron', 0.16, 0.22, 0.3, [px, PAVING + 0.15, pz], 8);
    b.cylinder('iron', 0.05, 0.075, 3.9, [px, PAVING + 1.95, pz], 8);
    b.beam([px, 3.98, pz], [px, 3.98, pz + 0.75], 0.06, 0.06, 'iron');
    b.beam([px, 3.45, pz], [px, 3.95, pz + 0.45], 0.04, 0.04, 'iron');
    b.lantern(px, 3.4, pz + 0.68);
    b.banner(px, 3.7, pz - 0.5, 0.6, 1.5);
  }

  const carved = carvedTextures(rng); const paving = pavingTextures(rng);
  const stone = ({ map, emissiveMap, normalMap, orm }) => new THREE.MeshStandardMaterial({
    map, normalMap, roughnessMap: orm, metalness: 0, emissive: BLUE, emissiveMap, emissiveIntensity: 0.8 });
  const plinth = material('stone').clone(); // the town's masonry in larger, greyer blocks
  plinth.color.setHex(0xa3adb8);
  const own = { carved: stone(carved), paving: stone(paving), plinth };
  const group = b.build('teleport_gate', material, own);
  for (const mesh of group.children) mesh.castShadow = /_(carved|plinth|iron)$/.test(mesh.name);

  const curtain = new THREE.Mesh(curtainGeometry(), curtainMaterial(time));
  const motes = createMotes(rng, time);
  curtain.name = 'teleport_gate_light'; motes.name = 'teleport_gate_motes';
  const lamp = new THREE.PointLight(BLUE, 12, 11, 1.7);
  lamp.position.set(0, 2.2, 0);
  group.add(curtain, motes, lamp);

  return {
    group,
    view: { target: [0, 3.5, 0], direction: [-0.3, 0.02, 1], distance: 16 },
    update(dt) {
      time.value += dt;
      own.carved.emissiveIntensity = own.paving.emissiveIntensity = 0.75 + 0.25 * Math.sin(time.value * 0.8);
    },
  };
}
