/**
 * Country things outside the wall, after photographs of the real ones: field stones, coursed dry stone walls with upright cope
 * stones, hay ricks round a pole, hedges, covered wagons, charcoal clamps.
 * Every draw function takes a builder from building-kit.js. Units: metres; y = 0 is the ground.
 */
import * as THREE from 'three';
import { lumps } from '../materials/mud-ground.js';
import { wheel } from '../architecture/stonework.js';

const TAU = Math.PI * 2;

/** Smooth sheet through at(u, v), u and v from 0 to 1. `ring`: u closes on itself. */
function skin(kit, material, nu, nv, at, uvAt, ring = false) {
  const position = []; const uv = []; const index = []; const row = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { position.push(...at(ring && i === nu ? 0 : i / nu, j / nv)); uv.push(...uvAt(i / nu, j / nv)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * row + i; index.push(a, a + 1, a + row + 1, a, a + row + 1, a + row); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  if (ring) { const n = g.attributes.normal; const a = new THREE.Vector3(); const b = new THREE.Vector3(); for (let j = 0; j <= nv; j++) { a.fromBufferAttribute(n, j * row).add(b.fromBufferAttribute(n, j * row + nu)).normalize(); n.setXYZ(j * row, a.x, a.y, a.z); n.setXYZ(j * row + nu, a.x, a.y, a.z); } }
  kit.push(material, g);
}
/** Loose triangles or quads with their own normals: add(points, normal, uvs). */
function scraps() {
  const position = []; const normal = []; const uv = [];
  return {
    add(points, n, t) { for (const k of points.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { position.push(...points[k]); normal.push(...n); uv.push(...t[k]); } },
    push(kit, material) {
      if (!position.length) return; const g = new THREE.BufferGeometry();
      for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
      kit.push(material, g);
    },
  };
}

// ---------- stones ----------

/** Weathered field stone about `size` in radius: a block with its corners worn off. */
export function rock(kit, size, at, flat = 0.75) {
  const near = kit.detail && size > 0.13; const g = near ? new THREE.BoxGeometry(2, 2, 2, 2, 2, 2) : new THREE.IcosahedronGeometry(1, 0); const p = g.attributes.position; const seed = kit.rng() * 90;
  const v = new THREE.Vector3(); const n = new THREE.Vector3(); const { normal } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); n.copy(v).normalize(); if (near) v.multiplyScalar(0.72).lerp(n, 0.58); else v.copy(n);
    v.multiplyScalar(0.86 + lumps(n.x * 1.3 + seed, n.z * 1.3 + n.y * 1.7, 181) * 0.3); p.setXYZ(i, v.x * size * 1.25, v.y * size * flat, v.z * size);
    const f = new THREE.Vector3().fromBufferAttribute(normal, i).lerp(n, near ? 0.55 : 0.8).normalize(); normal.setXYZ(i, f.x, f.y, f.z);
  }
  kit.push('plaster', g, at, [(kit.rng() - 0.5) * 0.2, kit.rng() * 6, (kit.rng() - 0.5) * 0.2]);
}

/** Hewn block w x h x d with uneven corners and worn edges on its front (+z). `open`: no back and underside, for stones in a wall. */
function block(kit, [w, h, d], at, turn = [0, 0, 0], open = true) {
  const j = (k) => (kit.rng() - 0.5) * k; const c = Math.min(0.035, h * 0.22, w * 0.2); const s = scraps(); const o = [kit.rng(), kit.rng()];
  const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * w * 0.5 + j(0.05), y * h * 0.5 + j(h * 0.16)]);
  const rim = corner.map(([x, y]) => [x, y, d / 2 - c + j(0.02)]); const face = corner.map(([x, y]) => [x - Math.sign(x) * c, y - Math.sign(y) * c, d / 2 + j(0.025)]); const back = corner.map(([x, y]) => [x, y, -d / 2]);
  const t = (list) => list.map(([x, y, z]) => [o[0] + (x + z) / 2.2, o[1] + (y + z) / 2.2]);
  const quad = (q) => { const [a, b, , e] = q.map((p) => new THREE.Vector3(...p)); s.add(q, b.sub(a).cross(e.sub(a)).normalize().toArray(), t(q)); };
  quad(face); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; quad([rim[i], rim[k], face[k], face[i]]); if (!open || i) quad([back[i], back[k], rim[k], rim[i]]); } if (!open) quad([back[1], back[0], back[3], back[2]]);
  kit.within(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at), () => s.push(kit, 'plaster'));
}

export const WALL = 6;     // length of one piece of wall or hedge; lines are cut into pieces of 5.7 to 6.4 m
const LONG = 6.4;
/** Dry stone wall, x along it: two leaning faces of flat stones in courses, cope stones on edge. `low`: its middle has slipped. */
export function dryWall(kit, low) {
  const HIGH = 0.86; const FOOT = 0.33; const LEAN = 0.09;        // half width at the ground, and how much is lost up to the top
  const high = (x) => (low ? HIGH - 0.52 * Math.max(0, 1 - (Math.abs(x + 0.3) / 2.2) ** 3) : HIGH); const half = (y) => FOOT - (LEAN * y) / HIGH;
  if (!kit.detail) {
    const cut = low ? [-LONG / 2, -2.1, 1.5, LONG / 2] : [-LONG / 2, LONG / 2];
    for (let i = 1; i < cut.length; i++) {
      const [a, b] = [cut[i - 1], cut[i]]; const h = high((a + b) / 2) + (low && i === 2 ? 0 : 0.18); const s = scraps(); const t = half(h); const v = [-0.1, h];
      for (const f of [-1, 1]) s.add([[a * f, v[0], f * FOOT], [b * f, v[0], f * FOOT], [b * f, h, f * t], [a * f, h, f * t]].map(([x, y, z]) => [f < 0 ? a + b + x : x, y, z]), [0, 0.1, f], [[a / 1.6, 0], [b / 1.6, 0], [b / 1.6, h / 1.6], [a / 1.6, h / 1.6]]);
      s.add([[a, h, t], [b, h, t], [b, h, -t], [a, h, -t]], [0, 1, 0], [[a / 1.6, 0], [b / 1.6, 0], [b / 1.6, 0.3], [a / 1.6, 0.3]]);
      for (const [x, f] of [[a, -1], [b, 1]]) s.add([[x, v[0], -f * -FOOT], [x, v[0], -f * FOOT], [x, h, -f * t], [x, h, f * t]], [f, 0, 0], [[0, 0], [0.4, 0], [0.4, h / 1.6], [0, h / 1.6]]);
      s.push(kit, 'plaster');
    }
    return;
  }
  for (let i = 0; i < 12; i++) { const x = -LONG / 2 + ((i + 0.5) * LONG) / 12; const h = high(x) - 0.03; kit.box('soot', [LONG / 12, h + 0.1, 0.36], [x, h / 2 - 0.1, 0]); }   // dark joints
  let y = -0.08; let course = 0;
  while (y < HIGH - 0.06) {
    const h = Math.max(0.1, 0.2 - course * 0.017 + (kit.rng() - 0.5) * 0.03); const mid = y + h / 2;
    for (const f of [-1, 1]) for (let x = -LONG / 2 + (course % 2 ? -0.12 : 0); x < LONG / 2 - 0.05;) {
      let w = 0.24 + kit.rng() * 0.34; if (LONG / 2 - x - w < 0.18) w = LONG / 2 - x; const at = x + w / 2; x += w; if (mid > high(at)) continue;
      block(kit, [w * 0.985, h * 0.97, 0.2], [at * f, mid, f * (half(mid) - 0.1 + (kit.rng() - 0.5) * 0.035)], [-f * 0.09 * f, f > 0 ? 0 : Math.PI, 0]);
    }
    for (const f of [-1, 1]) block(kit, [half(mid) * 1.9, h * 0.97, 0.16], [f * (LONG / 2 - 0.07), mid, 0], [0, (f * Math.PI) / 2, 0]);
    y += h; course++;
  }
  for (let x = -LONG / 2 + 0.08; x < LONG / 2 - 0.05;) { // cope stones on edge, leaning on one another
    const w = 0.14 + kit.rng() * 0.12; const h = 0.23 + kit.rng() * 0.07; if (high(x) > HIGH - 0.07) block(kit, [0.5 + kit.rng() * 0.08, h, w], [x + w / 2, HIGH + h / 2 - 0.05, 0], [0, Math.PI / 2, 0.02 + kit.rng() * 0.05], false); x += w + 0.004;
  }
  if (low) for (let i = 0; i < 8; i++) { const f = i % 3 ? 1 : -1; rock(kit, 0.1 + kit.rng() * 0.1, [-0.3 + (kit.rng() - 0.5) * 3.6, 0.02, f * (0.42 + kit.rng() ** 2 * 0.9)], 0.55); }
}

export function cairn(kit) { let y = 0.1; for (const [i, r] of [0.55, 0.45, 0.35, 0.26, 0.17].entries()) { rock(kit, r, [Math.sin(i * 2.4) * 0.07, y, Math.cos(i * 2) * 0.07], 0.42); y += r * 0.66; } for (let i = 0; i < 3; i++) rock(kit, 0.16, [Math.cos(i * 2.1) * 0.75, 0, Math.sin(i * 2.1) * 0.75], 0.6); }

// ---------- hay ----------

const RICK = [[1.02, 0], [0.98, 0.22], [1.06, 0.6], [1.08, 0.95], [1.0, 1.28], [0.82, 1.56], [0.58, 1.78], [0.32, 1.95], [0.07, 2.14]];   // radius, height
/** Hay built up round a pole: narrow foot, belly, combed down to shed the rain. */
export function rick(kit, x, z, size = 1) {
  kit.within(new THREE.Matrix4().makeRotationY(x * 1.7).setPosition(x, 0, z), () => {
    const line = kit.detail ? RICK : RICK.filter((_, i) => i % 2 === 0); const n = kit.detail ? 16 : 8; const seed = Math.abs(x * 3 + z);
    const at = (u, v) => { const [r, y] = line[Math.round(v * (line.length - 1))]; const a = -u * TAU; const k = size * (0.82 + lumps(Math.cos(a) * 1.6 + 9 + seed, Math.sin(a) * 1.6 + y * 1.5 + 9, 183) * 0.26 + lumps(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + y * 5 + seed, 184) * 0.1); return [Math.cos(a) * r * k + y * y * 0.02, y * size, Math.sin(a) * r * k]; };
    skin(kit, 'ropestraw', n, line.length - 1, at, (u, v) => [u * 7, v * 2.6], true);
    kit.push('timber', new THREE.CylinderGeometry(0.035, 0.06, 3 * size, 6), [0.08, 1.45 * size, 0], [0, 0, -0.03]);
    kit.push('timber', new THREE.CylinderGeometry(0.55 * size, 0.6 * size, 1.5 * size, 5, 1, true), [0, 0.75 * size, 0]);   // inside, so that nobody walks through
    if (!kit.detail) return;
    const s = scraps();
    for (let i = 0; i < 230; i++) { // wisps combed downwards; the lowest lie on the grass
      const low = i < 46; const v = low ? 0 : 0.12 + kit.rng() * 0.8; const u = kit.rng(); const k = v * (RICK.length - 1); const j = Math.min(RICK.length - 2, Math.floor(k)); const f = k - j; const r = (RICK[j][0] * (1 - f) + RICK[j + 1][0] * f) * size; const y = (RICK[j][1] * (1 - f) + RICK[j + 1][1] * f) * size;
      const a = u * TAU; const [c, d] = [Math.cos(a), Math.sin(a)]; const long = (0.22 + kit.rng() * 0.3) * size; const w = 0.018 + kit.rng() * 0.03; const lean = (kit.rng() - 0.5) * 0.25; const out = low ? long : 0.07 + kit.rng() * 0.15; const drop = low ? 0.1 : long * 0.85;
      const tip = [c * (r + out) - d * lean, Math.max(0.015, y + (low ? 0.12 : 0) - drop), d * (r + out) + c * lean]; const t = u * 4;
      s.add([[c * r + d * w, y + (low ? 0.12 : 0), d * r - c * w], [c * r - d * w, y + (low ? 0.12 : 0), d * r + c * w], tip].reverse(), [c * 0.8, 0.6, d * 0.8], [[t, 0], [t + 0.1, 0.5], [t, 0.5]]);
    }
    s.push(kit, 'ropestraw');
  });
}

// ---------- hedge ----------

/** Thorn hedge, x along it: a clipped, uneven mass of leaves with sprays of new growth; stems show at the foot. */
export function hedge(kit) {
  const nu = kit.detail ? 22 : 7; const nv = kit.detail ? 9 : 5; const long = WALL + 0.5; const s = scraps();
  const at = (u, v) => {
    const x = (u - 0.5) * long; const a = -0.32 + v * (Math.PI + 0.64); const [c, d] = [Math.cos(a), Math.sin(a)]; const end = (1 - Math.abs(u * 2 - 1) ** 9) ** 0.5;
    const k = 0.84 + lumps(x * 1.1 + 20, v * 5, 185) * 0.24 + lumps(x * 3.1 + 20, v * 11, 186) * 0.12; const high = 1.28 + lumps(x * 0.7 + 20, 3, 187) * 0.32;
    return [x, 0.42 + Math.sign(d) * Math.abs(d) ** 0.7 * high * 0.85 * k * (0.35 + end * 0.65), Math.sign(c) * Math.abs(c) ** 0.6 * 0.68 * k * Math.max(0.03, end)];
  };
  skin(kit, 'leaf', nu, nv, at, (u, v) => [u * 8, v * 4]);
  kit.box('timber', [WALL * 0.94, 1, 0.3], [0, 0.6, 0]);                        // inside, so that nobody walks through
  if (!kit.detail) return;
  for (let i = 0; i < 13; i++) kit.beam([-2.8 + i * 0.47, -0.05, (kit.rng() - 0.5) * 0.5], [-2.8 + i * 0.47 + (kit.rng() - 0.5) * 0.4, 0.55, (kit.rng() - 0.5) * 0.6], 0.045);
  for (let i = 0; i < 210; i++) { // sprays, lit like the mass they grow from
    const u = 0.02 + kit.rng() * 0.96; const v = 0.03 + kit.rng() * 0.94; const p = new THREE.Vector3(...at(u, v)); const n = p.clone().sub(new THREE.Vector3(p.x, 0.5, 0)).normalize(); n.y += 0.25; n.normalize();
    const side = new THREE.Vector3(1, (kit.rng() - 0.5) * 1.2, (kit.rng() - 0.5) * 1.2).normalize(); const up = n.clone().multiplyScalar(0.55 + kit.rng() * 0.5).add(new THREE.Vector3((kit.rng() - 0.5) * 0.8, 0.45, 0)).normalize(); const r = 0.17 + kit.rng() * 0.13;
    const q = [[-1, -0.5], [1, -0.5], [1, 1.5], [-1, 1.5]].map(([a, b]) => p.clone().addScaledVector(side, a * r).addScaledVector(up, b * r).toArray()); s.add(q, n.toArray(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  s.push(kit, 'leafspray');
}

// ---------- wagon ----------

/** Four-wheeled wagon, z along it, pole towards +z; `cover`: canvas over five bows, drawn in at both ends. */
export function wagon(kit, cover) {
  const D = 0.98; for (let i = 0; i < (kit.detail ? 6 : 1); i++) kit.box('plank', [kit.detail ? 0.25 : 1.6, 0.06, 3.7], [kit.detail ? -0.65 + i * 0.26 : 0, D, 0]);
  for (const s of [-1, 1]) { // boards leaning out, held by ribs
    kit.box('timber', [0.13, 0.17, 3.95], [s * 0.45, D - 0.12, 0]);
    for (let k = 0; k < (kit.detail ? 3 : 1); k++) kit.box('plank', [0.05, kit.detail ? 0.205 : 0.63, 3.8], [s * (kit.detail ? 0.85 + k * 0.045 : 0.9), kit.detail ? 1.12 + k * 0.215 : 1.33, 0], [0, 0, -s * 0.2]);
    if (kit.detail) { for (const z of [-1.75, -0.88, 0, 0.88, 1.75]) kit.beam([s * 0.86, 0.9, z], [s * 1.02, 1.72, z], 0.07, 0.09); kit.beam([s * 1.0, 1.68, -1.95], [s * 1.0, 1.68, 1.95], 0.07, 0.08); }
    for (let k = 0; k < (kit.detail ? 3 : 1); k++) kit.box('plank', [1.68 + k * 0.08, kit.detail ? 0.2 : 0.62, 0.05], [0, kit.detail ? 1.12 + k * 0.215 : 1.32, s * 1.87]);
  }
  for (const [z, r] of [[-1.2, 0.66], [1.25, 0.54]]) { kit.box('timber', [2.05, 0.14, 0.16], [0, r, z]); kit.box('timber', [1.2, D - 0.2 - r, 0.2], [0, (D - 0.2 + r) / 2, z]); for (const s of [-1, 1]) wheel(kit, r, [s * 1.1, r, z]); }
  kit.beam([0, 0.6, 1.3], [0, 0.07, 4.7], 0.11); kit.beam([-0.55, 0.1, 4.25], [0.55, 0.16, 4.25], 0.08);
  if (!cover) { for (const [x, z] of [[-0.4, -1.25], [0.4, -1.15], [0, -0.35]]) kit.within(new THREE.Matrix4().setPosition(0, D + 0.03, 0), () => kit.barrel(x, z, 0.9)); for (const [x, y, z, a] of [[-0.35, 1.15, 0.6, 0.2], [0.35, 1.15, 0.7, 1.4], [0, 1.15, 1.35, 0.1], [0.02, 1.42, 0.68, 0.7]]) sack(kit, x, y, z, a); return; }
  const n = kit.detail ? 14 : 7; const m = kit.detail ? 17 : 5; const R = 1.03; const FOOT = 1.55; const TOP = 1.22;
  const arch = (u, k, z) => { const a = u * Math.PI; return [Math.cos(a) * R * k, FOOT + Math.sin(a) ** 0.85 * TOP * k, z]; };
  skin(kit, 'canvas', n, m - 1, (u, v) => { const z = (v - 0.5) * 4.3; const sag = kit.detail ? 1 - Math.sin(((v * 4) % 1) * Math.PI) * 0.05 * (0.4 + Math.sin(u * Math.PI)) : 1; const p = arch(u, sag, z); if (u === 0 || u === 1) p[1] -= 0.16 + (kit.detail ? Math.abs(Math.sin(v * 4 * Math.PI)) * 0.05 : 0); return p; }, (u, v) => [v * 2.4, u * 1.8]);
  for (const f of [-1, 1]) // ends gathered by a cord round an opening, folds running to it
    skin(kit, 'canvas', kit.detail ? 28 : 7, 2, (u, v) => { const w = f > 0 ? 1 - u : u; const fold = kit.detail ? Math.sin(w * Math.PI * 14) * 0.035 * v : 0; const k = 1 - v * 0.5; const p = arch(w, k, f * (2.15 + Math.sin(v * Math.PI * 0.6) * 0.16 + fold)); p[1] += v * 0.22; if (w === 0 || w === 1) p[1] -= 0.16 * (1 - v); return p; }, (u, v) => [u * 2.2, v * 0.7]);
  kit.box('soot', [1.5, 1.05, 0.04], [0, 1.7, 0]);
  if (!kit.detail) return;
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) kit.beam([s * 1.05, 1.42, -1.9 + i * 0.475], [s * 1.0, 1.26, -1.86 + i * 0.475], 0.018, 0.018, 'canvas');
  for (const f of [-1, 1]) { sack(kit, -0.3, 1.16, f * 1.5, 0.4); sack(kit, 0.35, 1.16, f * 1.45, 1.8); sack(kit, 0, 1.42, f * 1.35, 0.9); }
}
/** Full sack lying down, its middle at y. */
export function sack(kit, x, y, z, yaw = 0, material = 'canvas') {
  const g = new THREE.SphereGeometry(0.34, kit.detail ? 10 : 6, kit.detail ? 6 : 3); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)]; const k = 0.93 + lumps(a * 7 + 9, c * 7 + b * 5 + 9, 188) * 0.16; p.setXYZ(i, Math.sign(a) * Math.abs(a / 0.34) ** 0.75 * 0.4 * k, b * (b < 0 ? 0.42 : 0.56) * k, c * 0.8 * k); }
  g.computeVertexNormals(); kit.push(material, g, [x, y, z], [0, yaw, 0]);
}

// ---------- charcoal ----------

/** Charcoal clamp: stacked wood under earth and dust, burning from the middle. Billets show at the foot, a ladder leans on it. */
export function clamp(kit, r = 2.4) {
  const H = r * 0.86; const n = kit.detail ? 34 : 11; const m = kit.detail ? 11 : 4;
  const at = (u, v) => { const a = -u * TAU; const foot = 0.2 + (kit.detail ? lumps(Math.cos(a) * 4 + 9, Math.sin(a) * 4 + 9, 194) * 0.34 : 0.1); const k = 1 + (lumps(Math.cos(a) * 2 + 9, Math.sin(a) * 2 + v * 4 + 9, 191) - 0.5) * 0.2 + (kit.detail ? (lumps(Math.cos(a) * 7 + 19, Math.sin(a) * 7 + v * 10 + 9, 192) - 0.5) * 0.1 : 0); const q = Math.cos((v * Math.PI) / 2) ** 0.85 * 0.94 + 0.06 * (1 - v); return [Math.cos(a) * r * q * k, foot + Math.sin((v * Math.PI) / 2) ** 1.15 * (H - foot) * (0.94 + k * 0.06), Math.sin(a) * r * q * k]; };
  skin(kit, 'plaster', n, m, at, (u, v) => [u * 9, v * 2.6], true);
  kit.push('soot', new THREE.CylinderGeometry(r * 0.93, r * 0.96, 0.7, n, 1, true), [0, 0.12, 0]);
  const billets = kit.detail ? 74 : 0; for (let i = 0; i < billets; i++) { const a = (i / billets) * TAU + (kit.rng() - 0.5) * 0.05; const w = 0.13 + kit.rng() * 0.06; const [c, s] = [Math.cos(a), Math.sin(a)]; const k = r + (kit.rng() - 0.4) * 0.1; kit.beam([c * k, -0.08, s * k], [c * (k - 0.16), 0.66, s * (k - 0.16)], w, w); }
  kit.push('soot', new THREE.CylinderGeometry(0.3, 0.46, 0.16, 9), [0, H + 0.01, 0]); kit.push('ember', new THREE.CircleGeometry(0.17, 7).rotateX(-Math.PI / 2), [0, H + 0.1, 0]);
  if (!kit.detail) return;
  for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.2; const p = at(1 - ((a / TAU) % 1), 0.3 + (i % 3) * 0.05); kit.push('soot', new THREE.IcosahedronGeometry(0.06, 0), p); }   // vents
  for (let i = 0; i < 90; i++) { const p = at(kit.rng(), kit.rng() * 0.9); rock(kit, 0.04 + kit.rng() ** 2 * 0.09, p, 0.55); }                                                          // clods
  const foot = [0.3, 0, r * 1.4]; const head = [0.3, r * 0.98, r * 0.44]; for (const s of [-0.24, 0.24]) kit.beam([foot[0] + s, foot[1], foot[2]], [head[0] + s * 0.85, head[1], head[2]], 0.07);   // along the slope
  for (let i = 1; i < 7; i++) { const t = i / 7.2; const [y, z] = [foot[1] + (head[1] - foot[1]) * t, foot[2] + (head[2] - foot[2]) * t]; kit.beam([0.3 - 0.25, y, z], [0.3 + 0.25, y, z], 0.05); }
}
/** Heap of charcoal, `r` wide at the foot. */
export function charcoal(kit, r) {
  const at = (u, v) => { const a = -u * TAU; const k = 0.86 + lumps(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + v * 6 + 9, 193) * 0.3; return [Math.cos(a) * r * (1 - v) * k, (1 - (1 - v) ** 1.35) * r * 0.55, Math.sin(a) * r * (1 - v) * k]; };
  skin(kit, 'soot', kit.detail ? 14 : 8, kit.detail ? 5 : 2, at, (u, v) => [u, v], true);
  for (let i = 0; i < (kit.detail ? 28 : 0); i++) { const v = 0.08 + kit.rng() ** 1.4 * 0.85; const [x, y, z] = at(kit.rng(), v); const long = 0.1 + kit.rng() * 0.16; kit.box('soot', [long, 0.06, 0.06], [x * 1.04, y + 0.02, z * 1.04], [kit.rng() * 3, kit.rng() * 3, (kit.rng() - 0.5) * 0.7]); }
}
/** Billets stacked crosswise between two stakes, x along the stack. */
export function cordwood(kit, long = 2.4, high = 1.1) {
  for (const s of [-1, 1]) kit.beam([s * (long / 2 + 0.05), -0.1, 0], [s * (long / 2 + 0.14), high + 0.2, 0], 0.09); if (!kit.detail) { kit.box('timber', [long, high, 0.95], [0, high / 2, 0]); return; }
  kit.box('soot', [long - 0.1, high - 0.15, 0.8], [0, high / 2 - 0.05, 0]); let y = 0.08; let row = 0;
  while (y < high) { for (let x = -long / 2 + 0.07 + (row % 2) * 0.08; x < long / 2; x += 0.165) { const r = 0.07 + kit.rng() * 0.02; const z = (kit.rng() - 0.5) * 0.1; kit.push('timber', new THREE.CylinderGeometry(r, r, 0.95, 6, 1, true).rotateX(Math.PI / 2), [x, y, z]); for (const f of [-1, 1]) kit.push('plank', new THREE.CircleGeometry(r, 6), [x, y, z + f * 0.475], [0, f > 0 ? 0 : Math.PI, 0]); } y += 0.142; row++; }
}
