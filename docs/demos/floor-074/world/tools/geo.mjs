// Geometry builder used by every generator. Each Mesh keeps one buffer per material name.
// Vertex data: position, normal, uv (metres / tile size), colour rgb = tint, a = baked ambient occlusion.
import * as THREE from 'three';
export const TILE = { castle: 3, brick: 2.4, ashlar: 3.4, plaster: 3, timber: 1.7, roof: 2.4, cobble: 3.4, rock: 5, dirt: 4, grass: 4, forest: 4, obsidian: 4.6, iron: 1.6, cloth: 2.2, window: 1, leaf: 1, tree: 9, flame: 1, glow: 1, col: 1 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export class Mesh {
  constructor(name = 'mesh') { this.name = name; this.prims = new Map(); this.m = new THREE.Matrix4(); this.stack = []; this.tint = [1, 1, 1]; this.extras = {}; this.ao = 1; }
  prim(mat) { let p = this.prims.get(mat); if (!p) this.prims.set(mat, p = { p: [], n: [], uv: [], c: [], i: [] }); return p; }
  at({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = 1, sy = 1, sz = 1 }, fn) {
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(s * sx, s * sy, s * sz)));
    fn(this); this.m = this.stack.pop(); return this;
  }
  col(c, fn) { const t = this.tint; this.tint = c; fn(this); this.tint = t; return this; }
  vert(P, pos, nor, u, v, tint = this.tint, ao = 1) {
    const a = V(...pos).applyMatrix4(this.m), n = V(...nor).transformDirection(this.m);
    P.p.push(a.x, a.y, a.z); P.n.push(n.x, n.y, n.z); P.uv.push(u, v); P.c.push(tint[0], tint[1], tint[2], ao * this.ao); return P.p.length / 3 - 1;
  }
  // a,b,c,d counter-clockwise seen from the front. uv in metres unless given.
  quad(mat, a, b, c, d, o = {}) {
    const P = this.prim(mat), A = V(...a), B = V(...b), C = V(...c), D = V(...d), n = V(0, 0, 0).crossVectors(C.clone().sub(A), D.clone().sub(B)).normalize();
    const T = TILE[mat], w = A.distanceTo(B) / T, h = A.distanceTo(D) / T, uo = o.uo ?? 0, vo = o.vo ?? 0, r = o.rot;
    const uv = o.uv ?? (r ? [[uo, vo], [uo, vo + w], [uo + h, vo + w], [uo + h, vo]] : [[uo, vo], [uo + w, vo], [uo + w, vo + h], [uo, vo + h]]);
    const N = o.n ?? [n.x, n.y, n.z], ao = o.ao ?? [1, 1, 1, 1], i = [a, b, c, d].map((p, k) => this.vert(P, p, Array.isArray(N[0]) ? N[k] : N, uv[k][0], uv[k][1], o.tint, ao[k]));
    P.i.push(i[0], i[1], i[2], i[0], i[2], i[3]); return this;
  }
  tri(mat, a, b, c, o = {}) { const P = this.prim(mat), n = V(...b).sub(V(...a)).cross(V(...c).sub(V(...a))).normalize(), T = TILE[mat]; const uv = o.uv ?? [a, b, c].map(p => Math.abs(n.y) > .7 ? [p[0] / T, p[2] / T] : Math.abs(n.z) > Math.abs(n.x) ? [p[0] / T, p[1] / T] : [p[2] / T, p[1] / T]); const i = [a, b, c].map((p, k) => this.vert(P, p, [n.x, n.y, n.z], uv[k][0], uv[k][1], o.tint, o.ao?.[k] ?? 1)); P.i.push(...i); return this; }
  // Box centred on x,z with its base at y. skip: any of 'tbnsew' (top bottom north -z south +z east +x west -x). ch = chamfer on the top/vertical front edges.
  box(mat, x, y, z, w, h, d, o = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2, k = o.skip ?? 'b', g = mat === 'timber', q = (n, a, b, c, e, la, lb) => { if (!k.includes(n)) this.quad(mat, a, b, c, e, { rot: g && lb > la, uo: (x * 1.7 + z * .9 + y) % 7, vo: (y * .6 + x * .3) % 5, tint: o.tint, ao: o.ao && !'tb'.includes(n) ? [o.ao, o.ao, 1, 1] : undefined, uv: o.uv }); };
    q('s', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], w, h); q('n', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], w, h);
    q('e', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], d, h); q('w', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], d, h);
    q('t', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], w, d); q('b', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], w, d); return this;
  }
  // Square timber between two points, w across, h along `up`.
  beam(mat, a, b, w, h = w, o = {}) {
    const A = V(...a), B = V(...b), L = A.distanceTo(B), z = B.clone().sub(A).normalize(), up = Math.abs(z.y) > .95 ? V(0, 0, 1) : V(0, 1, 0), x = V(0, 0, 0).crossVectors(up, z).normalize(), y = V(0, 0, 0).crossVectors(z, x);
    this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().makeBasis(x, y, z).setPosition(A)); this.box(mat, 0, -h / 2, L / 2, w, h, L, { skip: '', ...o }); this.m = this.stack.pop(); return this;
  }
  // Surface of revolution. prof = [[radius, y], ...] bottom to top.
  lathe(mat, prof, seg = 12, o = {}) {
    const P = this.prim(mat), T = TILE[mat], a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2; let v = 0;
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], l = Math.hypot(r1 - r0, y1 - y0); if (l < 1e-6) continue; const ny = (r0 - r1) / l, nr = (y1 - y0) / l, rows = []; const rep = Math.max(1, Math.round(Math.max(r0, r1) * (a1 - a0) / T));
      for (const [r, y, vv] of [[r0, y0, v], [r1, y1, v + l / T]]) { const row = []; for (let s = 0; s <= seg; s++) { const a = a0 + (a1 - a0) * s / seg, sn = Math.sin(a), cs = Math.cos(a), ph = o.flat ? 0 : 0; row.push(this.vert(P, [sn * r, y, cs * r], [sn * nr, ny, cs * nr], s / seg * rep, vv, o.tint, o.ao?.(y) ?? 1)); } rows.push(row); }
      for (let s = 0; s < seg; s++) { const [a, b] = [rows[0][s], rows[0][s + 1]], [d, c] = [rows[1][s], rows[1][s + 1]]; if (o.flat) { const q = [a, b, c, d].map(k => [P.p[k * 3], P.p[k * 3 + 1], P.p[k * 3 + 2]]), n = V(...q[2]).sub(V(...q[0])).cross(V(...q[3]).sub(V(...q[1]))).normalize(); const b0 = P.p.length / 3; [a, b, c, d].forEach((k, z) => { P.p.push(...q[z]); P.n.push(n.x, n.y, n.z); P.uv.push(P.uv[k * 2], P.uv[k * 2 + 1]); P.c.push(...P.c.slice(k * 4, k * 4 + 4)); }); P.i.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); } else { if (r0 > 1e-4) P.i.push(a, b, c); if (r1 > 1e-4) P.i.push(a, c, d); } }
      v += l / T;
    }
    return this;
  }
  cyl(mat, x, y, z, r0, r1, h, seg = 10, o = {}) { return this.at({ x, y, z }, () => { this.lathe(mat, [[r0, 0], [r1, h]], seg, o); if (o.cap !== false) this.disc(mat, 0, h, 0, r1, seg, o); }); }
  disc(mat, x, y, z, r, seg = 12, o = {}) { const P = this.prim(mat), T = TILE[mat], c = this.vert(P, [x, y, z], [0, 1, 0], x / T, z / T, o.tint), ring = []; for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; ring.push(this.vert(P, [px, y, pz], [0, 1, 0], px / T, pz / T, o.tint)); } for (let s = 0; s < seg; s++) P.i.push(c, ring[s], ring[s + 1]); return this; }
  // Tube along points with per-point radius.
  tube(mat, pts, rad, seg = 6, o = {}) {
    const P = this.prim(mat), T = TILE[mat], q = pts.map(p => V(...p)); let v = 0, prev = null, nrm = null;
    q.forEach((p, i) => {
      const d = (q[i + 1] ?? p).clone().sub(q[i - 1] ?? p).normalize(); if (!nrm) nrm = (Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0)); nrm = nrm.clone().sub(d.clone().multiplyScalar(nrm.dot(d))).normalize(); const bi = V(0, 0, 0).crossVectors(d, nrm); if (i) v += p.distanceTo(q[i - 1]) / T;
      const r = Array.isArray(rad) ? rad[i] : rad, ring = []; for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, n = nrm.clone().multiplyScalar(Math.cos(a)).addScaledVector(bi, Math.sin(a)), k = r * (o.lump ? 1 + o.lump * Math.sin(a * 3 + i * .9) : 1), w = p.clone().addScaledVector(n, k); ring.push(this.vert(P, [w.x, w.y, w.z], [n.x, n.y, n.z], o.uv ? o.uv(s / seg, v)[0] : s / seg * (o.rep ?? 1), o.uv ? o.uv(s / seg, v)[1] : v, o.tint, o.ao?.(w) ?? 1)); }
      if (prev) for (let s = 0; s < seg; s++) P.i.push(prev[s], prev[s + 1], ring[s + 1], prev[s], ring[s + 1], ring[s]); prev = ring;
    }); return this;
  }
  // Flat polygon in the XY plane (z = 0), facing +z, optional holes. pts CCW.
  poly(mat, pts, holes = [], o = {}) { const P = this.prim(mat), T = TILE[mat], z = o.z ?? 0, vs = x => x.map(p => new THREE.Vector2(...p)); const all = [...pts, ...holes.flat()], f = THREE.ShapeUtils.triangulateShape(vs(pts), holes.map(vs)); const n = o.back ? -1 : 1, b = all.map(p => this.vert(P, [p[0], p[1], z], [0, 0, n], (o.back ? -p[0] : p[0]) / T + (o.uo ?? 0), p[1] / T, o.tint, o.ao?.(p[1]) ?? 1)); for (const t of f) o.back ? P.i.push(b[t[0]], b[t[2]], b[t[1]]) : P.i.push(b[t[0]], b[t[1]], b[t[2]]); return this; }
  // Closed outline extruded from z0 to z1 (side walls only). dir 1 = outward for CCW outlines, -1 = hole reveals.
  sides(mat, pts, z0, z1, dir = 1, o = {}) { let v = 0; for (let i = 0; i < pts.length - (o.open ? 1 : 0); i++) { const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), T = TILE[mat], uv = [[v / T, z0 / T], [(v + l) / T, z0 / T], [(v + l) / T, z1 / T], [v / T, z1 / T]]; if (dir > 0) this.quad(mat, [a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], { uv: [uv[3], uv[0], uv[1], uv[2]], tint: o.tint }); else this.quad(mat, [a[0], a[1], z0], [a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0], { uv: [uv[0], uv[3], uv[2], uv[1]], tint: o.tint, ao: [.7, 1, 1, .7] }); v += l; } return this; }
  slab(mat, pts, holes, z0, z1, o = {}) { this.poly(mat, pts, holes, { ...o, z: z1 }); if (!o.noBack) this.poly(mat, pts, holes, { ...o, z: z0, back: true }); this.sides(mat, pts, z0, z1, 1, o); for (const h of holes) this.sides(o.reveal ?? mat, h, z0, z1, -1, o); return this; }
  // Camera-facing flame: four coincident points, corner in uv, height (m) / 4 in the colour alpha. Expanded in the vertex shader.
  flame(x, y, z, size, tint) { const P = this.prim('flame'), a = this.ao; this.ao = 1; const i = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => this.vert(P, [x + (u - .5) * .002, y + v * .002, z], [0, 1, 0], u, v, tint, size / 4)); this.ao = a; P.i.push(i[0], i[1], i[2], i[0], i[2], i[3]); return this; }
  // Darken towards the ground and slightly vary, once per object.
  grime(y0 = 0, h = 1.6, k = .6) { for (const [k_, p] of this.prims) if (k_ !== 'flame') for (let i = 0; i < p.p.length / 3; i++) { const t = Math.min(1, Math.max(0, (p.p[i * 3 + 1] - y0) / h)); p.c[i * 4 + 3] *= k + (1 - k) * t; } return this; }
  shadeBox(b, k) { for (const p of this.prims.values()) for (let i = 0; i < p.p.length / 3; i++) { const x = p.p[i * 3], y = p.p[i * 3 + 1], z = p.p[i * 3 + 2]; if (x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]) p.c[i * 4 + 3] *= k; } return this; }
  add(o, xf) { this.at(xf ?? {}, () => { for (const [mat, s] of o.prims) { const P = this.prim(mat), b = P.p.length / 3; for (let i = 0; i < s.p.length / 3; i++) this.vert(P, s.p.slice(i * 3, i * 3 + 3), s.n.slice(i * 3, i * 3 + 3), s.uv[i * 2], s.uv[i * 2 + 1], s.c.slice(i * 4, i * 4 + 3), s.c[i * 4 + 3]); const f = this.m.determinant() < 0; for (let i = 0; i < s.i.length; i += 3) f ? P.i.push(b + s.i[i], b + s.i[i + 2], b + s.i[i + 1]) : P.i.push(b + s.i[i], b + s.i[i + 1], b + s.i[i + 2]); } }); return this; }
  get tris() { let t = 0; for (const p of this.prims.values()) t += p.i.length / 3; return t; }
  get verts() { let t = 0; for (const p of this.prims.values()) t += p.p.length / 3; return t; }
}
export const arch = (x, y, w, h, k = 10, point = 0) => { // CCW outline of a door/window with a round (or pointed) head; h is the full height
  const r = w / 2, out = [[x - r, y], [x + r, y]]; const rise = r * (1 + point), y0 = y + h - rise;
  for (let i = 0; i <= k; i++) { const a = Math.PI * i / k; const sx = Math.cos(a) * r; let sy = Math.sin(a) * rise; if (point) sy = rise * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(Math.cos(a)), 1.55)), .72); out.push([x + sx, y0 + sy]); } return out;
};
export const rect = (x, y, w, h) => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];
// Dressed stones around an arch, standing proud of the wall.
export function voussoirs(m, mat, x, y, w, h, z, depth, size = .45, o = {}) {
  const r = w / 2, rise = r * (1 + (o.point ?? 0)), y0 = y + h - rise, n = o.n ?? Math.max(9, Math.round(Math.PI * r / .5) | 1), pts = [];
  for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; let sy = Math.sin(a) * rise; if (o.point) sy = rise * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(Math.cos(a)), 1.55)), .72); pts.push([x + Math.cos(a) * r, y0 + sy]); }
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[i + 1], cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l, k = size * (i === (n >> 1) ? 1.35 : 1 + .12 * (i % 2)), g = .02; const q = [[a[0] + dx / l * g, a[1] + dy / l * g], [b[0] - dx / l * g, b[1] - dy / l * g], [b[0] - dx / l * g + nx * k, b[1] - dy / l * g + ny * k], [a[0] + dx / l * g + nx * k, a[1] + dy / l * g + ny * k]].reverse(); const v = .86 + .14 * ((i * 37 % 11) / 11), T = o.tint ?? [1, 1, 1]; m.slab(mat, q, [], z, z + depth + (i === (n >> 1) ? .06 : 0), { noBack: true, tint: T.map(c => c * v), uo: i * .37 }); }
  if (o.jambs !== false) for (const s of [-1, 1]) { let yy = y, i = 0; while (yy < y0 - .05) { const hh = Math.min(.46, y0 - yy), ww = size * (i % 2 ? .82 : 1.18), v = .86 + .14 * ((i * 53 % 7) / 7); m.box(mat, x + s * (r + ww / 2), yy + .01, z + depth / 2, ww, hh - .02, depth, { skip: 'n', tint: (o.tint ?? [1, 1, 1]).map(c => c * v) }); yy += hh; i++; } }
}
