// 第 16 層場景：雨林沼澤、倒木橋、汲脈鎮、水閘與王沼。全部程序建模，只借用第 1 層的 CC0 材質貼圖。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOWN, ARENA, WATCH, SALT, ISLES, LINKS, GATES, WORLD_R } from './data.js';
import { heightMap, groundMaterial, createGrass, waterMaterial, portalMesh, surface } from './detail.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const segDist = (x, z, l) => { const dx = l.bx - l.ax, dz = l.bz - l.az, t = clamp(((x - l.ax) * dx + (z - l.az) * dz) / (dx * dx + dz * dz)); return [Math.hypot(x - l.ax - dx * t, z - l.az - dz * t), t]; };

// ── 地形。水面固定在 y = 0；深水約 -2.7 公尺，高過人頂 ──
export const DEEP = -1.2;
export const LOGS = LINKS.map(([a, b]) => { const [ax, az, ar] = ISLES[a], [bx, bz, br] = ISLES[b], d = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / d, uz = (bz - az) / d; return { ax: ax + ux * (ar - 2.6), az: az + uz * (ar - 2.6), bx: bx - ux * (br - 2.6), bz: bz - uz * (br - 2.6), r: .85, top: .78 }; });
LOGS.push({ ax: 2, az: -150, bx: 0, bz: -163, r: 1.3, top: .7 });
export function height(x, z) {
  const n = Math.sin(x * .043 + Math.sin(z * .031) * 1.9) * .5 + Math.sin(z * .057 + Math.sin(x * .027) * 1.7) * .5 + Math.sin(x * .13 + z * .11) * .16;
  let h = -2.7 + Math.sin(x * .21) * Math.cos(z * .19) * .2 + smooth(.12, .72, n) * 3.0;
  for (const [ix, iz, r] of ISLES) { const d = Math.hypot(x - ix, z - iz) + Math.sin(Math.atan2(z - iz, x - ix) * 3 + ix) * .9; if (d < r + 5) h = Math.max(h, .5 - smooth(r - 3.5, r + 4, d) * 3.2 + Math.sin(x * .7) * Math.sin(z * .6) * .1); }
  const s = Math.hypot(x - SALT.x, z - SALT.z); if (s < SALT.r) h = Math.max(h, -2.7 + 6.2 * smooth(SALT.r, SALT.r * .25, s) + Math.floor(3 * smooth(SALT.r * .9, 4, s)) * .8);
  const a = Math.hypot(x - ARENA.x, z - ARENA.z); if (a < ARENA.r + 16) { const k = smooth(ARENA.r + 14, ARENA.r + 2, a); h = h * (1 - k) + (-.32 + Math.sin(x * .3) * Math.cos(z * .27) * .1) * k; }
  const t = Math.hypot(x - TOWN.x, z - TOWN.z); if (t < TOWN.r + 14) h = Math.min(h, h + (-2.6 - h) * smooth(TOWN.r + 14, TOWN.r + 2, t) * (z < 64 ? smooth(56, 64, z) : 1));
  return h;
}
/** 可站立的高度：泥地、木棧台、倒木取最高者 */
export function floorAt(x, z) {
  let y = height(x, z);
  const t = Math.hypot(x - TOWN.x, z - TOWN.z); if (t < TOWN.r) y = Math.max(y, TOWN.deck);
  if (Math.abs(x) < 2.3 && z > 53 && z < 68) y = Math.max(y, .45 + (TOWN.deck - .45) * smooth(54, 60, z));
  if (Math.hypot(x - WATCH.x, z - WATCH.z) < 7.5) y = Math.max(y, .95);
  for (const l of LOGS) { const [d] = segDist(x, z, l); if (d < l.r + .15) y = Math.max(y, l.top - d * d * .28); }
  return y;
}

/** 依材質合批；UV 用世界座標投影 */
function batcher() {
  const bins = new Map(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  return {
    add(key, geo, [x, y, z], { rot = [0, 0, 0], scale = [1, 1, 1], color = 0xffffff, uv = .25, parent = null, own = null, swap = false } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(...rot)), new THREE.Vector3(...scale)); if (parent) m.premultiply(parent); g.applyMatrix4(m);
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      const p = g.attributes.position, n = g.attributes.normal, t = new Float32Array(p.count * 2), c = new Float32Array(p.count * 3), col = new THREE.Color(color);
      for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), u = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; if (own) { const q = g.attributes.uv; t[i * 2] = q.getX(i) * own[0]; t[i * 2 + 1] = q.getY(i) * own[1]; } else { t[i * 2] = u[swap ? 1 : 0] * uv; t[i * 2 + 1] = u[swap ? 0 : 1] * uv; } col.toArray(c, i * 3); }
      g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (!bins.has(key)) bins.set(key, []); bins.get(key).push(g);
    },
    flush(scene, mats) { for (const [key, list] of bins) { const mesh = new THREE.Mesh(mergeGeometries(list), mats[key]); mesh.castShadow = key !== 'glass'; mesh.receiveShadow = true; scene.add(mesh); list.forEach(g => g.dispose()); } bins.clear(); },
  };
}
const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 12), cone = new THREE.ConeGeometry(1, 1, 12), ball = new THREE.IcosahedronGeometry(1, 2);
/** 漸細的彎管：樹根、藤蔓、倒木都用它 */
function limb(pts, r0, r1, seg = 8, rad = 6) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, seg, 1, rad), p = g.attributes.position, q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const k = Math.floor(i / (rad + 1)) / seg; c.getPointAt(k, q); const r = r0 + (r1 - r0) * k; p.setXYZ(i, q.x + (p.getX(i) - q.x) * r, q.y + (p.getY(i) - q.y) * r, q.z + (p.getZ(i) - q.z) * r); } g.computeVertexNormals(); return g;
}

// ── 畫布貼圖 ──
const canvasTex = (w, h, fn, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
function leafTexture(r) {
  return canvasTex(256, 256, g => { for (let i = 0; i < 130; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 100, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, l = 15 + r() * 15, v = r(); g.save(); g.translate(x, y); g.rotate(a + (r() - .5) * 1.6); g.fillStyle = `hsl(${74 + v * 28},${30 + r() * 18}%,${15 + r() * 22}%)`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * .55, l, 0); g.quadraticCurveTo(0, l * .55, -l, 0); g.fill(); g.strokeStyle = 'rgba(210,230,140,.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); } });
}
function frondTexture() {
  return canvasTex(128, 256, g => { g.strokeStyle = '#6c8a3a'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 12); g.stroke(); for (let i = 0; i < 26; i++) { const y = 240 - i * 9, w = 58 * Math.sin((i + 2) / 29 * Math.PI) ** .7; for (const k of [-1, 1]) { g.fillStyle = `hsl(${78 + i % 5 * 4},36%,${20 + i % 4 * 4}%)`; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + k * w * .5, y - 18, 64 + k * w, y - 20); g.quadraticCurveTo(64 + k * w * .5, y - 4, 64, y + 6); g.fill(); } } });
}
function rippleNormal() {
  const N = 256, H = new Float32Array(N * N), T = Math.PI * 2 / N, waves = [[3, 2, .9], [-2, 5, .7], [6, -3, .5], [7, 8, .32], [-11, 6, .24], [13, -9, .18], [5, 17, .14], [-19, -4, .1]];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let h = 0; waves.forEach(([a, b, s], i) => { h += Math.sin((x * a + y * b) * T + i * 1.7) * s; }); H[y * N + x] = h; }
  const t = canvasTex(N, N, g => { const d = g.createImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], dz = H[(y + 1) % N * N + x] - H[(y + N - 1) % N * N + x], i = (y * N + x) * 4, l = Math.hypot(dx, dz, 1); d.data[i] = 128 - dx / l * 127; d.data[i + 1] = 128 - dz / l * 127; d.data[i + 2] = 128 + 127 / l; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(34, 34); return t;
}
function signTexture([zh, en]) { return canvasTex(512, 128, g => { g.fillStyle = '#cdb98a'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#33483c'; g.lineWidth = 8; g.strokeRect(9, 9, 494, 110); g.fillStyle = '#22362c'; g.textAlign = 'center'; g.font = '900 56px "Noto Serif TC","Songti TC",serif'; g.fillText(zh, 256, 68); g.font = '700 25px Georgia,serif'; g.fillText(en, 256, 104); }); }

export function buildWorld(scene) {
  const B = batcher(), R = mulberry(1600), solids = [], movers = [], lamps = [], pick = a => a[Math.floor(R() * a.length)];
  const tex = (n, srgb) => { const t = new THREE.TextureLoader().load(new URL(`../floor-001/textures/pbr/${n}.webp`, import.meta.url).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const pbr = (n, o = {}) => new THREE.MeshStandardMaterial({ map: tex(n + '_diff', true), normalMap: tex(n + '_nor'), roughnessMap: tex(n + '_rough'), vertexColors: true, ...o });
  // color 把第 1 層的深色貼圖換算成中性灰階，實際顏色交給頂點色
  const mats = {
    wood: surface('planks'), bark: surface('bark', { bump: 5, gain: 1.45 }), thatch: surface('thatch', { bump: 4, gain: 1.5 }), stone: pbr('castle_stone', { roughness: 1, color: new THREE.Color(3.14, 4.08, 6.87) }), iron: pbr('dark_iron', { metalness: .35, roughness: 1, color: new THREE.Color(12, 15, 22) }),
    plain: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), rock: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, flatShading: true }), copper: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .85, roughness: .32 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x3c4a4e, roughness: .25, metalness: .4, emissive: 0xffb45a, emissiveIntensity: 0, vertexColors: true }),
  };
  const solidCircle = (x, z, r) => { const s = { x, z, r }; solids.push(s); return s; };

  // ── 泥地與水 ──
  const ground = new THREE.PlaneGeometry(580, 580, 270, 270).rotateX(-Math.PI / 2), gp = ground.attributes.position, gc = new Float32Array(gp.count * 3), cc = new THREE.Color(), cMud = new THREE.Color(0x4a3a26), cMoss = new THREE.Color(0x4f6233), cDeep = new THREE.Color(0x18241c), cSalt = new THREE.Color(0xe8e2d2);
  let deep = 0, total = 0;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i), h = height(x, z); gp.setY(i, h); if (Math.hypot(x, z) < WORLD_R) { total++; if (h < -1.8) deep++; }
    cc.copy(cDeep).lerp(cMud, smooth(-2.4, -.2, h)).lerp(cMoss, smooth(.05, .5, h) * (.6 + .4 * Math.sin(x * .9) * Math.sin(z * .8))); const s = Math.hypot(x - SALT.x, z - SALT.z); if (s < SALT.r) cc.lerp(cSalt, smooth(SALT.r, SALT.r * .55, s)); cc.toArray(gc, i * 3);
  }
  ground.setAttribute('color', new THREE.BufferAttribute(gc, 3)); ground.computeVertexNormals();
  const land = new THREE.Mesh(ground, groundMaterial({ wet: true, bump: 1.15 })); land.receiveShadow = true; scene.add(land);
  const map = heightMap(ground, 270, 580, (x, z) => (Math.hypot(x - SALT.x, z - SALT.z) < SALT.r * .85 || Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 3 || Math.hypot(x - WATCH.x, z - WATCH.z) < 9 || LOGS.some(l => segDist(x, z, l)[0] < 1.4) ? 0 : 1));
  const rip = rippleNormal(); rip.repeat.set(1, 1); const water = new THREE.Mesh(new THREE.CircleGeometry(284, 64).rotateX(-Math.PI / 2), waterMaterial(map, rip)), wu = water.material.userData.u; water.receiveShadow = true; water.renderOrder = 1; scene.add(water);
  const grass = createGrass(scene, map), sedge = createGrass(scene, map, { size: 52, count: { high: 5200, medium: 3400, low: 900 }, color: [0x2c3d1c, 0x86984a], dry: 0x9a8650, height: [.9, 1.7], range: [-.42, .34], clump: [.5, .62], width: .05 });

  // ── 倒木橋 ──
  const bark = [0x6a5e4b, 0x585040, 0x726551];
  for (const l of LOGS) {
    const dx = l.bx - l.ax, dz = l.bz - l.az, len = Math.hypot(dx, dz), M = new THREE.Matrix4().makeRotationY(Math.atan2(dx, dz)).setPosition(l.ax, l.top - l.r, l.az), o = { parent: M, color: pick(bark), uv: .3 };
    B.add('bark', limb([[0, 0, -1.5], [.06, .02, len * .33], [-.06, 0, len * .66], [0, 0, len + 1.5]], l.r * 1.06, l.r * .94, 12, 12), [0, 0, 0], { ...o, own: [len * .22, 2] });
    for (const e of [-1.5, len + 1.5]) B.add('wood', cyl, [0, 0, e], { ...o, scale: [l.r * .95, .06, l.r * .95], rot: [Math.PI / 2, 0, 0], color: 0xa88a5c });
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; B.add('bark', limb([[0, 0, -1], [Math.cos(a) * 1.1, Math.sin(a) * .9, -1.7], [Math.cos(a) * 2, Math.sin(a) * 1.5 - .3, -1.9]], .3, .05, 5, 5), [0, 0, 0], o); } // 翻起的根盤
    for (let z = 2; z < len; z += 2.3) { B.add('plain', ball, [(R() - .5) * .5, l.r * .84, z], { parent: M, scale: [.3 + R() * .2, .06, .3 + R() * .7], color: pick([0x54702f, 0x465f2c]) }); if (R() > .5) { const k = R() > .5 ? 1 : -1; B.add('bark', limb([[k * .6, .2, z], [k * 1.6, .7 + R(), z + .5], [k * 2.2, 1 + R() * 1.4, z + .2]], .16, .04, 5, 5), [0, 0, 0], o); } }
  }

  // ── 汲脈鎮：水上木棧台 ──
  const D = TOWN.deck, plank = [0x9a8460, 0x8b7552, 0xa58e68];
  for (let x = -TOWN.r; x < TOWN.r; x += 1.05) { const h = Math.sqrt(Math.max(0, TOWN.r ** 2 - x * x)); if (h > .6) B.add('wood', box, [x + .5, D - .1, TOWN.z], { scale: [1, .2, h * 2], color: pick(plank), uv: .4, swap: true }); }
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, x = Math.cos(a) * (TOWN.r - .4), z = TOWN.z + Math.sin(a) * (TOWN.r - .4); B.add('wood', cyl, [x, -.8, z], { scale: [.24, 4.4, .24], color: 0x6a563e }); if (Math.abs(x) > 3 || z > TOWN.z) { B.add('wood', cyl, [x, D + .55, z], { scale: [.1, 1.1, .1], color: 0x7d674a }); B.add('wood', box, [x, D + 1, z], { scale: [.09, .1, 4.9], rot: [0, -a, 0], color: 0x9a8460 }); } }
  for (let z = 54; z < 68; z += .8) { const y = floorAt(0, z); B.add('wood', box, [0, y - .08, z], { scale: [4.6, .14, .72], color: pick(plank), uv: .4 }); if (Math.round(z / .8) % 4 === 0) for (const k of [-1, 1]) B.add('wood', cyl, [k * 2.2, y - .6, z], { scale: [.13, 3.4, .13], color: 0x6a563e }); }
  const hut = (x, z, w, d, h, color, sign, y = D, face = Math.atan2(TOWN.x - x, TOWN.z - z)) => {
    const M = new THREE.Matrix4().makeRotationY(face).setPosition(x, y, z), o = { parent: M, uv: .35 };
    B.add('wood', box, [0, h / 2, 0], { ...o, scale: [w, h, d], color });
    for (const k of [-1, 1]) for (const e of [-1, 1]) B.add('wood', box, [k * w / 2, h / 2, e * d / 2], { ...o, scale: [.28, h + .2, .28], color: 0x5c4a34 });
    // 層疊的闊葉茅草頂
    for (let i = 0; i < 4; i++) for (const k of [-1, 1]) B.add('thatch', box, [0, h + .35 + i * .72, k * (d / 2 + .55 - i * (d / 7.2))], { ...o, scale: [w + 1.9 - i * .3, .2, d * .36], rot: [k * .68, 0, 0], swap: true, uv: .42, color: [0x7f7440, 0x8d8148, 0x756b3a, 0x968a52][i] });
    B.add('wood', cyl, [0, h + 3.05, 0], { ...o, scale: [.16, w + 1.4, .16], rot: [0, 0, Math.PI / 2], color: 0x5c4a34 }); for (const k of [-1, 1]) B.add('wood', cone, [k * w * .47, h + 1.1, 0], { ...o, scale: [.05, 0.01, .05] });
    for (const k of [-1, 1]) B.add('wood', new THREE.CylinderGeometry(.01, d * .56, 2.7, 4, 1).rotateY(Math.PI / 4), [k * (w / 2 - .05), h + 1.3, 0], { ...o, scale: [.05, 1, 1.25], color });
    B.add('wood', box, [0, 1.15, d / 2 + .04], { ...o, scale: [1.4, 2.3, .1], color: 0x3a2b1c }); for (const k of [-1, 1]) { B.add('wood', box, [k * w * .32, 1.75, d / 2 + .05], { ...o, scale: [1.3, 1.3, .1], color: 0xc9b98c }); B.add('glass', box, [k * w * .32, 1.75, d / 2 + .1], { ...o, scale: [1.05, 1.05, .08] }); B.add('wood', box, [k * w * .32, 1.75, d / 2 + .15], { ...o, scale: [.07, 1.05, .05], color: 0xc9b98c }); }
    B.add('wood', box, [0, h - .1, d / 2 + .95], { ...o, scale: [w * .9, .1, 1.9], rot: [.22, 0, 0], color: 0x3f7f78 }); // 集露布
    if (sign) { const s = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .85), new THREE.MeshStandardMaterial({ map: signTexture(sign), roughness: .9 })); s.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 2.85, d / 2 + .16).premultiply(M)); scene.add(s); }
    const l = new THREE.Vector3(1.05, 2.3, d / 2 + .4).applyMatrix4(M); B.add('iron', cyl, [l.x, l.y + .16, l.z], { scale: [.13, .1, .13] }); lamps.push([l.x, l.y, l.z]); solidCircle(x, z, Math.min(w, d) / 2 + .5);
  };
  hut(-20, 84, 8, 6.5, 3.6, 0x7b8a72, ['集露旅店', 'DEWFALL INN']); hut(20, 84, 8, 6.5, 3.6, 0x8a7a5c, ['配水所', 'WATER OFFICE']); hut(-22, 101, 7.5, 6.5, 3.4, 0x9a8a62, ['鹽秤商行', 'SALT & ROUTES']); hut(22, 105, 8, 6.5, 3.4, 0x7d5c40, ['蒸餾棚', 'STILLHOUSE']); hut(-12, 117, 7, 5.5, 3.2, 0x6f7d5e, null); hut(12, 118, 7, 5.5, 3.2, 0x85714f, null);
  for (let i = 0; i < 4; i++) { const x = 15.5 + (i % 2) * 2.2, z = 97.5 - (i >> 1) * 2.4; B.add('copper', cyl, [x, D + 1, z], { scale: [.85, 2, .85], color: 0xc97b45 }); B.add('copper', ball, [x, D + 2, z], { scale: [.85, .6, .85], color: 0xd98a52 }); B.add('copper', limb([[0, 2.5, 0], [0, 3.4, 0], [.9, 3.5, 0], [1.2, 2.6, 0], [1.2, 0, 0]], .1, .08, 10, 6), [x, D, z], { color: 0xb86c3a }); solidCircle(x, z, .95); }
  for (let i = 0; i < 9; i++) { const a = 1.9 + i * .1, x = -8 - (i % 3) * 1, z = 88 + (i / 3 | 0) * 1.05; B.add('wood', cyl, [x, D + .5, z], { scale: [.42, 1, .42], color: 0x8a6a42 }); for (const y of [.25, .75]) B.add('iron', cyl, [x, D + y, z], { scale: [.44, .06, .44], color: 0x8a8f92 }); if (i % 2) solidCircle(x, z, .45); void a; }
  // 汲水鋼塔：貫入上層底盤，是本層的鋼鐵錨點
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .785, x = Math.cos(a) * 2.6, z = 92 + Math.sin(a) * 2.6; B.add('iron', box, [x, 60, z], { scale: [.5, 122, .5], color: 0x7f8a8e, uv: .15 }); } B.add('iron', cyl, [0, 58, 92], { scale: [1.2, 118, 1.2], color: 0x8d989b, uv: .15 });
  for (let y = 4; y < 118; y += 4.4) for (const k of [-1, 1]) { B.add('iron', box, [0, y, 92 + k * 1.84], { scale: [5.2, .22, .16], rot: [0, 0, k * .8], color: 0x6f7a7e }); B.add('iron', box, [k * 1.84, y, 92], { scale: [.16, .22, 5.2], rot: [k * .8, 0, 0], color: 0x6f7a7e }); } B.add('iron', cyl, [0, D + .4, 92], { scale: [3.6, .8, 3.6], color: 0x8d989b }); solidCircle(0, 92, 3.8);
  // 市集：集露布棚、魚簍、小船
  const stall = (x, z, a, col) => { const M = new THREE.Matrix4().makeRotationY(a).setPosition(x, D, z), o = { parent: M, uv: .4 }; for (const i of [-1, 1]) for (const k of [-1, 1]) B.add('wood', cyl, [i * 1.6, 1.2 + (k < 0 ? .25 : 0), k * 1], { ...o, scale: [.06, 2.4 + (k < 0 ? .5 : 0), .06], color: 0x6a563e }); for (let i = 0; i < 4; i++) B.add('plain', box, [-1.5 + i, 2.62, 0], { ...o, scale: [1, .05, 2.7], rot: [.22, 0, 0], color: i % 2 ? col : 0xe6dfc6 }); B.add('wood', box, [0, .85, .5], { ...o, scale: [3.2, .1, .9], color: 0x9a8460 }); B.add('wood', box, [0, .42, .5], { ...o, scale: [3, .8, .7], color: 0x7d674a }); for (let i = 0; i < 7; i++) B.add('plain', ball, [-1.3 + i * .43, 1, .5 + (i % 2) * .2 - .1], { ...o, scale: [.15, .13, .15], color: [0xd98a3a, 0x8fb04a, 0xe8e2d0, 0xb8503a][i % 4] }); solidCircle(x, z, 1.5); };
  stall(-8.5, 107, 1.9, 0x3f7f78); stall(9, 110, -2.1, 0xb5653a); stall(-9, 77, .5, 0x8f9a3c); stall(10, 76, -.5, 0x3f7f78);
  for (const [x, z, a] of [[-35, 88, .3], [35, 95, -.4], [6, 60, 1.4], [-34, 105, -.2]]) { const M = new THREE.Matrix4().makeRotationY(a).setPosition(x, .05, z); for (const k of [-1, 1]) B.add('bark', limb([[0, .25, -2.7], [k * .62, .08, -1], [k * .62, .08, 1], [0, .25, 2.7]], .13, .13, 10, 5), [0, .12, 0], { parent: M, color: 0x7d674a, own: [2, 1] }); B.add('wood', ball, [0, .02, 0], { parent: M, scale: [.6, .16, 2.5], color: 0x5c4a34 }); for (const q of [-1, .8]) B.add('wood', box, [0, .24, q], { parent: M, scale: [1.15, .06, .3], color: 0x9a8460 }); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28 + .26; if (Math.abs(Math.cos(a)) < .3 && Math.sin(a) < 0) continue; const x = Math.cos(a) * 27.5, z = TOWN.z + Math.sin(a) * 27.5; B.add('wood', cyl, [x, D + 1.5, z], { scale: [.07, 3, .07], color: 0x5c4a34 }); B.add('iron', cyl, [x, D + 3.05, z], { scale: [.18, .08, .18] }); lamps.push([x, D + 2.85, z]); }
  // 轉移門
  const gz = 120; for (const k of [-1, 1]) { B.add('stone', box, [k * 2.7, D + 2.7, gz], { scale: [1, 5.4, 1], color: 0xc9d2c0, uv: .3 }); solidCircle(k * 2.7, gz, .8); } B.add('stone', box, [0, D + 5.7, gz], { scale: [7.2, .8, 1.2], color: 0xb8c4b0, uv: .3 }); B.add('copper', new THREE.TorusGeometry(2.05, .13, 10, 48), [0, D + 2.7, gz], { color: 0x6fb3a0 });
  const veil = portalMesh(2); veil.position.set(0, D + 2.7, gz); scene.add(veil); movers.push((dt, t) => veil.userData.tick(t));
  // 濕木哨站
  B.add('wood', cyl, [WATCH.x, .83, WATCH.z], { scale: [7.5, .24, 7.5], color: 0x93805c, uv: .4 }); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; B.add('wood', cyl, [WATCH.x + Math.cos(a) * 7, -.6, WATCH.z + Math.sin(a) * 7], { scale: [.2, 3.4, .2], color: 0x6a563e }); } hut(66, 17, 5.4, 4.6, 3, 0x5f7350, ['濕木哨站', 'WETWOOD WATCH'], .95, -2.4);

  // ── 三座水閘 ──
  const gates = GATES.map(b => {
    const y = height(b.x, b.z), g = new THREE.Group(); for (const k of [-1, 1]) { B.add('stone', box, [b.x + k * 1.7, y + 1.5, b.z], { scale: [1, 3.4, 1.3], color: 0x9aa58c, uv: .3 }); solidCircle(b.x + k * 1.7, b.z, .75); } B.add('stone', box, [b.x, y + 3.4, b.z], { scale: [4.6, .6, 1.5], color: 0x8b9780, uv: .3 }); B.add('plain', ball, [b.x, y + 3.75, b.z], { scale: [2, .22, .8], color: 0x5f8a35 });
    const m = new THREE.MeshStandardMaterial({ color: 0x8a5a38, metalness: .7, roughness: .5, emissive: 0x4fd0a0, emissiveIntensity: 0 }), ring = new THREE.Mesh(new THREE.TorusGeometry(.95, .1, 8, 28), m); g.add(ring); for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(cyl, m); s.scale.set(.06, 1.9, .06); s.rotation.z = i * Math.PI / 3; g.add(s); } g.position.set(b.x, y + 1.75, b.z + .75); g.traverse(o => { o.castShadow = true; }); scene.add(g); solidCircle(b.x, b.z, .5);
    const o = { ...b, y, spin: 0, open: false, turn() { this.open = true; this.spin = 1; m.emissiveIntensity = .35; }, reset() { this.open = false; m.emissiveIntensity = 0; } }; movers.push(dt => { o.spin = Math.max(0, o.spin - dt * .4); g.rotation.z -= o.spin * dt * 5; }); return o;
  });

  // ── 沉木王沼：巨根圍成的淺灘 ──
  for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + .07, x = ARENA.x + Math.cos(a) * (ARENA.r + 2.5), z = ARENA.z + Math.sin(a) * (ARENA.r + 2.5); if (z > ARENA.z && Math.abs(x) < 8) continue; const h = 3.5 + R() * 5, b = a + (R() - .5) * .5, lx = Math.cos(b) * 5, lz = Math.sin(b) * 5; B.add('bark', limb([[lx * .5 + (R() - .5) * 4, -2, lz * .5], [(R() - .5) * 2, h * .55, (R() - .5) * 2], [-lx * .3, h, -lz * .3], [-lx * .55 + (R() - .5) * 5, h * .5, -lz * .55 + (R() - .5) * 5], [-lz * .7, -1.4, lx * .7]], .95 + R() * .5, .4, 12, 7), [x, 0, z], { color: pick(bark), uv: .25 }); }
  for (const k of [-1, 1]) { const x = ARENA.x + k * 6.4, z = ARENA.z + ARENA.r - .5; B.add('stone', box, [x, 3, z], { scale: [2.2, 9, 2.6], color: 0x8b9780, uv: .25 }); B.add('iron', cyl, [x, 7.7, z], { scale: [.7, .6, .7], color: 0x8d989b }); } B.add('stone', box, [ARENA.x, 7.9, ARENA.z + ARENA.r - .5], { scale: [15.4, 1.3, 2.8], color: 0x7d8a74, uv: .25 });
  const bars = new THREE.Group(), bm = new THREE.MeshStandardMaterial({ color: 0x6d6a60, metalness: .8, roughness: .55 }); for (let i = 0; i < 9; i++) { const q = new THREE.Mesh(cyl, bm); q.scale.set(.16, 7.6, .16); q.position.set(-4.8 + i * 1.2, 3, 0); q.castShadow = true; bars.add(q); } for (const y of [1, 3.4, 5.8]) { const q = new THREE.Mesh(box, bm); q.scale.set(10.4, .3, .24); q.position.y = y; bars.add(q); } bars.position.set(ARENA.x, 0, ARENA.z + ARENA.r - .5); scene.add(bars); const door = { open: false, k: 0 }; movers.push(dt => { door.k += ((door.open ? 1 : 0) - door.k) * Math.min(1, dt * 1.2); bars.position.y = door.k * 7.4; });
  // 王座：橫倒的巨樹與舊王骨
  B.add('bark', limb([[-26, 1, -26], [-10, 2.6, -29], [8, 3, -28], [27, .6, -24]], 3.1, 2.2, 16, 14), [ARENA.x, -.5, ARENA.z], { color: 0x5d5040, uv: .22 }); for (let i = 0; i < 9; i++) B.add('plain', new THREE.TorusGeometry(1.5 - Math.abs(i - 4) * .16, .1, 5, 12, 2.3), [ARENA.x - 14 + i * .9, .1, ARENA.z - 18 + i * .25], { rot: [0, 1.57, .4], color: 0xd9d2b8 });
  for (let i = 0; i < 26; i++) { const a = R() * 6.28, r = 12 + R() * 18, x = ARENA.x + Math.cos(a) * r, z = ARENA.z + Math.sin(a) * r; B.add('plain', ball, [x, -.05, z], { scale: [.16, .14, .5], rot: [0, R() * 6, 0], color: 0xcfc7a8 }); }

  // ── 鹽脈露頭 ──
  for (let i = 0; i < 80; i++) { const a = R() * 6.28, r = R() * SALT.r * .8, x = SALT.x + Math.cos(a) * r, z = SALT.z + Math.sin(a) * r, s = .5 + R() * 1.9; B.add('rock', new THREE.CylinderGeometry(.25, .6, 1, 6), [x, height(x, z) + s * .4, z], { scale: [s * .7, s * 1.7, s * .7], rot: [(R() - .5) * .8, R() * 6, (R() - .5) * .8], color: pick([0xf2eee2, 0xe2dccb, 0xd8e4df]) }); if (s > 1.4) solidCircle(x, z, s * .5); }

  // ── 雨林 ──
  const leafT = leafTexture(R), leafM = new THREE.MeshStandardMaterial({ map: leafT, alphaTest: .45, side: THREE.DoubleSide, roughness: .75, vertexColors: true }), frondM = new THREE.MeshStandardMaterial({ map: frondTexture(), alphaTest: .4, side: THREE.DoubleSide, roughness: .7 });
  // 葉片兩面都朝上受光，背面才不會全黑
  for (const m of [leafM, frondM]) m.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  const barkM = surface('bark', { bump: 5, gain: 1.45 });
  const clean = (x, z, m) => Math.hypot(x - TOWN.x, z - TOWN.z) > TOWN.r + 4 + m && Math.hypot(x - WATCH.x, z - WATCH.z) > 11 + m && Math.hypot(x - ARENA.x, z - ARENA.z) > ARENA.r + 7 + m && !(Math.abs(x) < 7 + m && z > 44 && z < 70) && Math.hypot(x - SALT.x, z - SALT.z) > SALT.r * .7 && !LOGS.some(l => segDist(x, z, l)[0] < 2.4 + m) && !GATES.some(g => Math.hypot(x - g.x, z - g.z) < 6 + m);
  function treeVariant(H, rad, spread) {
    const T = batcher(), w = [], leaves = []; const bend = (R() - .5) * 2.2, bz = (R() - .5) * 2.2, tone = pick([0x6d6250, 0x5a5444, 0x776a54]);
    const push = (g, c = tone, own = [2, 1]) => T.add('w', g, [0, 0, 0], { color: c, own });
    push(limb([[0, -3, 0], [0, 1, 0], [bend * .4, H * .45, bz * .4], [bend, H, bz]], rad * 1.25, rad * .45, 9, 9), tone, [H * .2, 3]);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + R() * .5, l = rad * (2.6 + R() * 1.8); push(limb([[0, 2.4 + R() * 1.6, 0], [Math.cos(a) * l * .5, 1.5, Math.sin(a) * l * .5], [Math.cos(a) * l, -3, Math.sin(a) * l]], rad * .42, rad * .16, 6, 5)); } // 支柱根
    const crowns = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + R(), y = H * (.62 + R() * .36), l = spread * (.55 + R() * .5), e = [bend + Math.cos(a) * l, y + 1.6 + R() * 1.5, bz + Math.sin(a) * l]; push(limb([[bend * y / H, y - 1.5, bz * y / H], [bend + Math.cos(a) * l * .5, y + .6, bz + Math.sin(a) * l * .5], e], rad * .32, .06, 5, 5)); crowns.push(e); } crowns.push([bend, H + 1.5, bz]);
    for (const [x, y, z] of crowns) { if (R() > .35) push(limb([[x, y - .5, z], [x + .3, y - 3 - R() * 3, z], [x + (R() - .5) * 2, Math.max(1, y - 8 - R() * 5), z + (R() - .5) * 2]], .05, .03, 6, 4), 0x5e7a3c); // 垂藤
      for (let i = 0; i < 7; i++) { const s = spread * (.62 + R() * .35), g = new THREE.PlaneGeometry(s, s); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.PI / 2 + (R() - .5) * 1.7, R() * 6, (R() - .5) * 1.7))); const ox = (R() - .5) * spread * .7, oy = (R() - .3) * 2, oz = (R() - .5) * spread * .7; g.translate(x + ox, y + oy, z + oz); const n = g.attributes.normal, p = g.attributes.position, c = new Float32Array(p.count * 3), v = .8 + R() * .55; for (let j = 0; j < p.count; j++) { n.setXYZ(j, (p.getX(j) - x) * .12, .85, (p.getZ(j) - z) * .12); c[j * 3] = v; c[j * 3 + 1] = v * 1.04; c[j * 3 + 2] = v * .82; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); leaves.push(g); } }
    const cap = new THREE.Group(); T.flush(cap, { w: barkM }); w.push(cap.children[0].geometry); return [w[0], mergeGeometries(leaves)];
  }
  const variants = [[17, .62, 6.4], [22, .85, 8], [13, .45, 5], [27, 1.05, 9.5]].map(a => treeVariant(...a)), spots = variants.map(() => []);
  let tries = 0, trees = 0; while (trees < 320 && tries++ < 9000) { const a = R() * 6.28, r = Math.sqrt(R()) * 262, x = Math.cos(a) * r, z = Math.sin(a) * r, k = Math.floor(R() * 4), s = .8 + R() * .4; if (!clean(x, z, k === 3 ? 2.2 : 1) || spots.some(l => l.some(q => Math.hypot(q[0] - x, q[1] - z) < 6.2))) continue; if (Math.hypot(x, z) > WORLD_R && k === 2) continue; spots[k].push([x, z, s, R() * 6.28]); trees++; if (r < WORLD_R) solidCircle(x, z, [.8, 1.1, .6, 1.4][k] * s); }
  for (let i = 0; i < 62; i++) { const a = i / 62 * 6.283; spots[i % 2 ? 1 : 3].push([Math.cos(a) * (268 + i % 3 * 5), Math.sin(a) * (268 + i % 3 * 5), 1.15, i]); } // 外緣林牆
  const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), Sc = new THREE.Vector3();
  const inst = (geo, mat, list, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((e, i) => m.setMatrixAt(i, e)); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); return m; };
  spots.forEach((l, k) => { // 分四象限，讓視錐裁切有作用
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = l.filter(p => (p[0] >= 0 ? 1 : -1) === sx && (p[1] >= -40 ? 1 : -1) === sz).map(([x, z, s, y]) => new THREE.Matrix4().compose(V.set(x, Math.max(height(x, z), -2.4) * .4 - .3, z), Qn.setFromAxisAngle(Y, y), Sc.setScalar(s))); if (!q.length) continue; inst(variants[k][0], barkM, q); inst(variants[k][1], leafM, q); } });
  // 半沉的倒木：沼澤裡到處都是，只有主線上的能走
  for (let i = 0, n = 0; i < 900 && n < 62; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 235, x = Math.cos(a) * r, z = Math.sin(a) * r; if (height(x, z) > -1.6 || !clean(x, z, 5)) continue; n++; const len = 8 + R() * 13, y = R() * 6.28, dx = Math.cos(y), dz = Math.sin(y), q = .4 + R() * .55, up = R() * 2.6; B.add('bark', limb([[-dx * len / 2, -1.6, -dz * len / 2], [0, .05, 0], [dx * len / 2, up, dz * len / 2]], q * 1.2, q * .5, 8, 8), [x, 0, z], { color: pick(bark), own: [len * .2, 2] }); for (let j = 0; j < 3; j++) { const k = .1 + j * .13; B.add('bark', limb([[dx * len * k, up * k * 2, dz * len * k], [dx * len * k - dz * 1.3, up * k * 2 + 1.1, dz * len * k + dx * 1.3], [dx * len * k - dz * 1.7, up * k * 2 + 2.1, dz * len * k + dx * 2]], .13, .03, 5, 5), [x, 0, z], { color: pick(bark), own: [1, 1] }); } B.add('plain', ball, [x, .2, z], { scale: [q * .9, .1, q * .9], color: 0x54702f }); }
  // 蕨、蘆葦、睡蓮
  const fernG = mergeGeometries(Array.from({ length: 7 }, (_, i) => { const g = new THREE.PlaneGeometry(.62, 1.7, 1, 4); g.translate(0, .85, 0); const p = g.attributes.position; for (let j = 0; j < p.count; j++) { const y = p.getY(j); p.setZ(j, y * y * .38); p.setY(j, y * (1 - y * .13)); } g.rotateX(.35).rotateY(i / 7 * 6.28); g.computeVertexNormals(); const n = g.attributes.normal; for (let j = 0; j < n.count; j++) n.setXYZ(j, 0, 1, 0); return g; }));
  const bushG = mergeGeometries(Array.from({ length: 9 }, (_, i) => { const g = new THREE.PlaneGeometry(1.9, 1.9); g.rotateX(-.5 - R() * .8).rotateY(i * .7).translate(Math.sin(i * .7) * .45, .55 + R() * .5, Math.cos(i * .7) * .45); const n = g.attributes.normal, c = new Float32Array(n.count * 3).fill(.75 + R() * .5); for (let j = 0; j < n.count; j++) n.setXYZ(j, 0, 1, 0); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }));
  const ferns = [], reeds = [], pads = [], bushes = []; for (let i = 0; i < 9000 && (ferns.length < 520 || pads.length < 420 || reeds.length < 340); i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 246, x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z); if (Math.hypot(x, z - 95) < 35 || Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 2 || Math.hypot(x - SALT.x, z - SALT.z) < SALT.r * .7 || LOGS.some(l => segDist(x, z, l)[0] < 1.6)) continue; const s = .7 + R() * .9; Qn.setFromAxisAngle(Y, R() * 6); if (h > -.1 && bushes.length < 330 && i % 3 === 0 && clean(x, z, -1)) bushes.push(new THREE.Matrix4().compose(V.set(x, h - .15, z), Qn, Sc.setScalar(s))); else if (h > .12 && ferns.length < 520) ferns.push(new THREE.Matrix4().compose(V.set(x, h - .05, z), Qn, Sc.setScalar(s))); else if (h > -1 && h < 0 && reeds.length < 340) reeds.push(new THREE.Matrix4().compose(V.set(x, h, z), Qn, Sc.set(s, s * 1.2, s))); else if (h < -1.2 && pads.length < 420) for (let j = 0; j < 4; j++) pads.push(new THREE.Matrix4().compose(V.set(x + (R() - .5) * 4, .035 + j * .004, z + (R() - .5) * 4), Qn, Sc.setScalar(.35 + R() * .55))); }
  inst(bushG, leafM, bushes, false); inst(fernG, frondM, ferns, false); inst(mergeGeometries(Array.from({ length: 11 }, () => limb([[(R() - .5) * .5, 0, (R() - .5) * .5], [(R() - .5) * .6, 1, (R() - .5) * .6], [(R() - .5) * 1.2, 1.9 + R() * .5, (R() - .5) * 1.2]], .016, .005, 4, 4))), new THREE.MeshStandardMaterial({ color: 0x7f9a4a, roughness: .8 }), reeds, false);
  inst(new THREE.CircleGeometry(1, 18, .22, 5.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5d8c3e, roughness: .6, side: THREE.DoubleSide }), pads, false).renderOrder = 2;
  const flowers = pads.filter((_, i) => i % 9 === 0).map(m => { const p = new THREE.Vector3().setFromMatrixPosition(m); return new THREE.Matrix4().makeTranslation(p.x, .12, p.z); }); inst(mergeGeometries(Array.from({ length: 7 }, (_, i) => new THREE.ConeGeometry(.08, .34, 5).translate(0, .15, 0).rotateX(.7).rotateY(i * .9))), new THREE.MeshStandardMaterial({ color: 0xf3c6d4, roughness: .6 }), flowers, false);

  // 外緣鋼骨與護欄：鋼鐵可見度約 20%
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + .3; for (const k of [-1, 1]) B.add('iron', box, [Math.cos(a + k * .02) * 281, 190, Math.sin(a + k * .02) * 281], { scale: [2.2, 390, 2.2], color: 0x6f7a7e, uv: .1 }); for (let y = 12; y < 380; y += 15) B.add('iron', box, [Math.cos(a) * 281, y, Math.sin(a) * 281], { scale: [1.2, 1.4, 13], rot: [y % 30 < 15 ? .7 : -.7, -a, 0], color: 0x6f7a7e }); } B.add('iron', new THREE.TorusGeometry(282, 1.4, 6, 120), [0, 5, 0], { rot: [Math.PI / 2, 0, 0], color: 0x6f7a7e, uv: .1 });
  B.flush(scene, mats);

  // ── 光：路燈、林隙光柱、雨、孢子與螢光 ──
  const lights = Array.from({ length: 5 }, () => { const l = new THREE.PointLight(0xffc98a, 0, 26, 1.25); scene.add(l); return l; }), bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd08a }), lamps.length); lamps.forEach((l, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...l))); scene.add(bulbs);
  const shaftT = canvasTex(64, 256, g => { const a = g.createLinearGradient(0, 0, 64, 0); a.addColorStop(0, '#0000'); a.addColorStop(.5, '#fff8d8'); a.addColorStop(1, '#0000'); g.fillStyle = a; g.fillRect(0, 0, 64, 256); g.globalCompositeOperation = 'destination-in'; const b = g.createLinearGradient(0, 0, 0, 256); b.addColorStop(0, '#0000'); b.addColorStop(.25, '#000'); b.addColorStop(1, '#0000'); g.fillStyle = b; g.fillRect(0, 0, 64, 256); });
  const shaftM = new THREE.MeshBasicMaterial({ map: shaftT, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), shafts = []; for (let i = 0; i < 60; i++) { const [ix, iz, r] = ISLES[i % ISLES.length], x = ix + (R() - .5) * r * 3, z = iz + (R() - .5) * r * 3; for (const y of [0, 1.57]) shafts.push(new THREE.Matrix4().compose(V.set(x, 9, z), Qn.setFromEuler(new THREE.Euler(.3, y, .16)), Sc.set(1.6 + R() * 2, 20, 1))); } const shaft = inst(new THREE.PlaneGeometry(1, 1), shaftM, shafts, false); shaft.receiveShadow = false; shaft.renderOrder = 3;
  const RN = 1500, rp = new Float32Array(RN * 6), rs = Array.from({ length: RN }, () => [(R() - .5) * 44, R() * 18, (R() - .5) * 44]); const rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(rp, 3)), new THREE.LineBasicMaterial({ color: 0xc4dcd8, transparent: true, opacity: .4, depthWrite: false })); rain.frustumCulled = false; rain.renderOrder = 4; scene.add(rain);
  const MN = 260, mp = new Float32Array(MN * 3); for (let i = 0; i < MN; i++) { mp[i * 3] = (R() - .5) * 50; mp[i * 3 + 1] = .3 + R() * 6; mp[i * 3 + 2] = (R() - .5) * 50; } const motes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(mp, 3)), new THREE.PointsMaterial({ map: canvasTex(32, 32, g => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }), color: 0xe6f0a0, size: .09, transparent: true, opacity: .7, depthWrite: false })); motes.frustumCulled = false; scene.add(motes);

  const gloom = { v: 0, target: 0 };
  return {
    solids, gates, door, gloom, mats, deepRatio: deep / total, trees,
    collide(p, r) {
      for (const s of solids) { const dx = p.x - s.x, dz = p.z - s.z, m = s.r + r; if (dx > m || dx < -m || dz > m || dz < -m) continue; const d = Math.hypot(dx, dz); if (d < m && d > 1e-4) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; } }
      const d = Math.hypot(p.x, p.z); if (d > WORLD_R) { p.x *= WORLD_R / d; p.z *= WORLD_R / d; }
      const ax = p.x - ARENA.x, az = p.z - ARENA.z, ad = Math.hypot(ax, az), wall = ARENA.r - .5, gateway = door.k > .4 && Math.abs(ax) < 5 - r && az > 0; // 巨根圍牆與鐵閘
      if (!gateway && ad > wall - r && ad < wall + 6 + r) { const k = (ad < wall + 3 ? wall - r : wall + 6 + r) / (ad || 1); p.x = ARENA.x + ax * k; p.z = ARENA.z + az * k; }
    },
    setQuality(q) { grass.setQuality(q); sedge.setQuality(q); },
    update(dt, t, cam, night, player) {
      gloom.v += (gloom.target - gloom.v) * Math.min(1, dt * .45); for (const f of movers) f(dt, t); wu.uT.value = t; wu.uRain.value = clamp((gloom.v - .45) / .4); for (const g of [grass, sedge]) g.update(t, cam, player, .25 + gloom.v * .55);
      shaftM.opacity = .2 * (1 - gloom.v) * (1 - night); shaft.visible = shaftM.opacity > .01; const wet = clamp((gloom.v - .45) / .4); rain.visible = wet > .02; rain.material.opacity = wet * .42;
      if (rain.visible) { for (let i = 0; i < RN; i++) { const q = rs[i]; q[1] -= dt * 21; if (q[1] < 0) q[1] += 18; const x = ((q[0] - cam.x + 22) % 44 + 44) % 44 - 22 + cam.x, z = ((q[2] - cam.z + 22) % 44 + 44) % 44 - 22 + cam.z, y = q[1] + Math.max(0, cam.y - 8); rp[i * 6] = x; rp[i * 6 + 1] = y; rp[i * 6 + 2] = z; rp[i * 6 + 3] = x + .03; rp[i * 6 + 4] = y + .55; rp[i * 6 + 5] = z; } rain.geometry.attributes.position.needsUpdate = true; }
      const a = motes.geometry.attributes.position; for (let i = 0; i < MN; i++) { let x = a.getX(i) + Math.sin(t * .4 + i) * dt * .3, z = a.getZ(i) + Math.cos(t * .33 + i * 2) * dt * .3; if (x - cam.x > 25) x -= 50; if (x - cam.x < -25) x += 50; if (z - cam.z > 25) z -= 50; if (z - cam.z < -25) z += 50; a.setX(i, x); a.setZ(i, z); } a.needsUpdate = true; motes.material.opacity = (.35 + night * .6) * (1 - wet * .8); motes.material.size = .05 + night * .06;
      const lit = Math.max(night, gloom.v * .45); mats.glass.emissiveIntensity = lit * 1.6; bulbs.visible = lit > .1; const near = lit > .1 ? lamps.map(l => [Math.hypot(l[0] - cam.x, l[2] - cam.z), l]).sort((p, q) => p[0] - q[0]) : null; lights.forEach((l, i) => { l.intensity = near ? lit * 42 : 0; if (near) l.position.set(...near[i][1]); });
    },
  };
}
