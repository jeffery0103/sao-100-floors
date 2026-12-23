// 團長「未至黎明的夜天使」的試做模型。全部由程式產生，尺寸與色碼照 floors/floor-093/boss.md 第 10 節。
// 座標：1 單位 1 公尺，腳底 y = 0，臉朝 +z，她的左手邊是 +x。
//
//   import { buildCaptain, makeEnv } from './captain.mjs';
//   const c = buildCaptain({ env: makeEnv(renderer) }); scene.add(c.root, c.world);
//   每幀：c.pose(姿勢, 速率, dt); c.update(dt, { phase: 1, lit: 1 });
import * as THREE from 'three';
const { sin, cos, PI, min, max, abs, hypot, sqrt, pow, exp, floor, sign, acos, atan2 } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, k) => a + (b - a) * k, smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const step = (a, b, x) => smooth((x - a) / (b - a)), lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }, blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)], dim = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
let seed = 93; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export const COLOR = { hair: '#E3BCC0', hairDark: '#A1747F', skin: '#E8DFDC', eye: '#9A94A8', armor: '#3A3D45', edge: '#9AA0A8', cloth: '#2A2630', lining: '#B8979D', feather: '#1C1B26', haloCore: '#DCEBEA', aurora: '#5FB8A8', blade: '#4FB2BE', violet: '#8778B5', bark: '#2E2622', steel: '#C9CED2', dark: '#24262B', leather: '#D8CDB8' };
const BONES = [['Hips', null, 0, .93, 0], ['Spine', 'Hips', 0, 1.02, 0], ['Chest', 'Spine', 0, 1.2, 0], ['Neck', 'Chest', 0, 1.43, -.005], ['Head', 'Neck', 0, 1.475, 0], ['HairTip', 'Head', 0, 1.56, 0],
  ...[['Left', 1], ['Right', -1]].flatMap(([n, s]) => [[n + 'Arm', 'Chest', s * .178, 1.385, -.005], [n + 'ForeArm', n + 'Arm', s * .178, 1.12, -.005], [n + 'Hand', n + 'ForeArm', s * .178, .885, -.005], [n + 'UpLeg', 'Hips', s * .09, .885, 0], [n + 'Leg', n + 'UpLeg', s * .09, .475, 0], [n + 'Foot', n + 'Leg', s * .09, .085, 0]]),
  ['SkirtF', 'Hips', 0, .95, .08], ['SkirtB', 'Hips', 0, .95, -.08]];
const AT = Object.fromEntries(BONES.map(([n, , x, y, z]) => [n, V(x, y, z)]));

/* ---------- 幾何小工具 ---------- */
// f(u, v) 回傳 [x, y, z]，tint(u, v) 回傳線性色彩
function grid(nu, nv, f, { wrap = false, tint = null } = {}) {
  const w = wrap ? nu : nu + 1, P = [], C = [], T = [], I = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < w; i++) { const u = i / nu, v = j / nv; P.push(...f(u, v)); T.push(u, v); if (tint) C.push(...tint(u, v)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = j * w + (i + 1) % w, c = a + w, d = b + w; I.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); if (tint) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const catmull = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const along = (R, v) => { const x = v * (R.length - 1), i = min(R.length - 2, floor(x)), t = x - i, g = k => R[clamp(k, 0, R.length - 1)]; return R[i].map((_, k) => catmull(g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k], t)); };
// 一圈一圈疊起來的管狀物。每圈 [y, 半寬, 半深, 中心 x, 中心 z]；ridge 是正面中央的稜
function loft(R, { nu = 18, nv = R.length * 3, n = 2, ridge = 0, tint } = {}) {
  R = R.map(r => [r[0], r[1], r[2], r[3] || 0, r[4] || 0]);
  return grid(nu, nv, (u, v) => { const r = along(R, v), a = u * PI * 2, c = cos(a), s = sin(a), k = pow(pow(abs(c), n) + pow(abs(s), n), -1 / n); return [r[3] + c * k * r[1], r[0], r[4] + s * k * r[2] + (s > 0 ? ridge * exp(-c * c / .012) * sin(PI * clamp(v * 1.1)) : 0)]; }, { wrap: true, tint });
}
const ARMOR = lin(COLOR.armor), EDGE = lin(COLOR.edge), CLOTH = lin(COLOR.cloth), LINING = lin(COLOR.lining), UNDER = lin('#1E2027');
const plate = (lo = .93, hi = 2, wear = .75) => (u, v) => blend(dim(ARMOR, .85 + .3 * sin(u * 23 + v * 5) * .3), EDGE, (v > lo || v > hi ? wear : 0) + .05);
// 一片一片相疊的甲：上緣貼身，下緣外翻並磨亮
const lames = (list, o = {}) => list.map(([y0, y1, x0, z0, x1, z1, cx = 0, cz = 0]) => loft([[y0, x0, z0, cx, cz], [mix(y0, y1, .6), mix(x0, x1, .75), mix(z0, z1, .75), cx, cz], [y1 + .003, x1, z1, cx, cz], [y1, x1 - .004, z1 - .004, cx, cz]], { nu: 20, nv: 5, tint: plate(.6), ...o }));
// 花瓣形甲片：根部在原點，往 -y 長，正面朝 +z，中央一道葉脈，邊緣有缺口
function petal(len, wid, { cup = .35, curl = .25, nick = .05, tint = null } = {}) {
  const k = rnd() * 9, out = v => pow(sin(PI * pow(v * .9 + .1, .7)), .8) * (v > .55 ? 1 - pow((v - .55) / .45, 2.2) * .35 : 1);
  return grid(6, 6, (u, v) => { const s = u * 2 - 1, w = wid * .5 * out(v) * (1 - nick * max(0, sin(v * 17 + k + s * 2)) * (abs(s) > .9 ? 1 : 0)); return [s * w, -v * len, curl * len * v * v * .5 - cup * s * s * w + .006 * exp(-s * s / .02) * sin(PI * v)]; },
    { tint: tint || ((u, v) => { const s = abs(u * 2 - 1); return blend(dim(ARMOR, .8 + .35 * v), EDGE, clamp(step(.7, 1, s) * .75 + step(.85, 1, v) * .7 + exp(-s * s / .01) * .22)); }) });
}
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4();
const put = (g, ...ms) => { M.identity(); for (const m of ms) M.multiply(m); return g.applyMatrix4(M.clone()); };
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), RX = a => new THREE.Matrix4().makeRotationX(a), RY = a => new THREE.Matrix4().makeRotationY(a), RZ = a => new THREE.Matrix4().makeRotationZ(a), SC = (x, y, z) => new THREE.Matrix4().makeScale(x, y, z);
const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const ball = (r, x, y, z, c, sx = 1, sy = 1, sz = 1) => put(paint(new THREE.SphereGeometry(r, 12, 9), c), T(x, y, z), SC(sx, sy, sz));
function rod(a, b, r0, r1, c, n = 8) { const d = b.clone().sub(a), g = paint(new THREE.CapsuleGeometry(1, 1, 3, n), c), L = d.length(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), top = y > 0, r = top ? r1 : r0; p.setXYZ(i, p.getX(i) * r, top ? L / 2 + (y - .5) * r : -L / 2 + (y + .5) * r, p.getZ(i) * r); } g.computeVertexNormals(); return g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); }

// 同一種材質的零件合成一個蒙皮網格。bone 是骨頭名稱，或 (x, y, z) => [[名稱, 權重], ...]
class Soup {
  constructor() { this.parts = []; }
  add(g, bone) { for (const q of Array.isArray(g) ? g : [g]) this.parts.push([q, bone]); return this; }
  build(material, skeleton, index) {
    const P = [], N = [], C = [], S = [], W = [], I = []; let base = 0;
    for (const [g, bone] of this.parts) {
      const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = typeof bone === 'string' ? [[bone, 1]] : bone(x, y, z); P.push(x, y, z); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.getX(i), c.getY(i), c.getZ(i));
        for (let k = 0; k < 4; k++) { S.push(w[k] ? index[w[k][0]] : 0); W.push(w[k] ? w[k][1] : 0); }
      }
      for (const i of g.index.array) I.push(base + i); base += p.count;
    }
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(N, 3)); g.setAttribute('color', f(C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S, 4)); g.setAttribute('skinWeight', f(W, 4)); g.setIndex(I);
    const m = new THREE.SkinnedMesh(g, material); m.bind(skeleton); m.frustumCulled = false; return m;
  }
}

/* ---------- 盔甲、衣物、頭髮 ---------- */
const SIDES = [['Left', 1], ['Right', -1]];
function buildArmor(a, plain) {
  a.add(loft([[1.06, .104, .078], [1.1, .108, .084, 0, .002], [1.15, .121, .098, 0, .008], [1.205, .14, .116, 0, .016], [1.255, .15, .121, 0, .016], [1.3, .151, .11, 0, .008], [1.34, .144, .094, 0, 0], [1.378, .118, .078, 0, -.006], [1.41, .078, .064, 0, -.006]], { nu: 32, nv: 26, n: 2.2, ridge: .011, tint: (u, v) => blend(dim(ARMOR, .95), EDGE, .06 + .4 * exp(-pow(cos(u * PI * 2), 2) / .0006) * (sin(u * PI * 2) > 0 ? 1 : 0) + (v < .03 || v > .97 ? .5 : 0)) }), 'Chest');
  a.add(lames([[1.1, 1.055, .122, .093, .127, .097], [1.07, 1.02, .118, .089, .127, .097], [1.035, .985, .12, .092, .134, .104]], { nu: 26 }), (x, y) => [['Spine', step(.98, 1.04, y)], ['Hips', 1 - step(.98, 1.04, y)]]);
  // 腰下兩層裙甲，正面與背面的下緣收成尖角
  const tasset = (y0, y1, r0, r1, vee) => grid(30, 4, (u, v) => { const f = u * PI * 2, c = cos(f), y = mix(y0, y1 - vee * (pow(max(0, c), 4) + .5 * pow(max(0, -c), 4)), v), r = mix(r0, r1, pow(v, 1.2)) + (v > .99 ? .003 : 0); return [sin(f) * r, y, c * r * (.82 + .12 * v)]; }, { wrap: true, tint: (u, v) => blend(dim(ARMOR, .82 + .12 * v), EDGE, step(.86, 1, v) * .75 + .05) });
  if (plain) a.add(lames([[1, .945, .13, .1, .151, .12], [.96, .895, .146, .116, .166, .136]], { nu: 28 }), 'Hips');
  else for (const [y0, y1, r0, r1, vee] of [[1, .925, .134, .176, .03], [.955, .845, .156, .214, .05]]) a.add(tasset(y0, y1, r0, r1, vee), (px, py) => { const k = step(.93, .8, py) * .4, L = step(-.05, .05, px); return [['Hips', 1 - k], ['LeftUpLeg', k * L], ['RightUpLeg', k * (1 - L)]]; });
  if (!plain) a.add(grid(36, 8, (u, v) => { const f = u * PI * 2, c = cos(f), s = sin(f), tip = s > 0 ? pow(s, 6) * .075 : pow(-s, 4) * .03, y = mix(1.075, 1.135 + tip, v), q = along([[1.06, .111, .085, .002], [1.1, .116, .092, .003], [1.15, .129, .106, .009], [1.205, .147, .124, .016], [1.26, .156, .128, .016]], clamp((y - 1.06) / .2)), k = v > .99 ? -.002 : .004; return [c * (q[1] + k), y, q[3] + s * (q[2] + k) + (s > 0 ? .011 * exp(-c * c / .012) : 0)]; }, { wrap: true, tint: (u, v) => blend(dim(ARMOR, .82), EDGE, step(.82, .97, v) * .8 + .04) }), 'Chest');
  // 頸甲：一圈領子加五片外翻的萼片
  a.add(loft([[1.395, .075, .066], [1.425, .06, .058], [1.455, .061, .06]], { nu: 20, tint: plate(.9) }), 'Chest');
  for (let i = 0; i < 5; i++) { const f = (i - 2) * .82; a.add(put(petal(.062, .076, { cup: .5, curl: .5 }), T(sin(f) * .058, 1.418, cos(f) * .055), RY(f), RX(.5), SC(1, -1, 1)), 'Chest'); }
  for (const [n, s] of SIDES) {
    const x = s * .178, arm = n + 'Arm', fore = n + 'ForeArm', hand = n + 'Hand', up = n + 'UpLeg', leg = n + 'Leg', foot = n + 'Foot';
    // 肩甲：三層寬而尖的花瓣
    const layer = (cnt, r, y, len, wid, tilt, span, w, curl = .3) => { for (let i = 0; i < cnt; i++) { const f = s * PI / 2 + (cnt > 1 ? (i / (cnt - 1) - .5) * span : 0); a.add(put(petal(len, wid, { cup: .45, curl }), T(x - s * .012 + sin(f) * r, y, -.005 + cos(f) * r), RY(f), RX(-tilt)), () => [[arm, w], ['Chest', 1 - w]]); } };
    if (plain) { a.add(put(new THREE.SphereGeometry(.072, 16, 10), T(x, 1.39, -.005), SC(1, .9, 1.05)).clone(), arm); paint(a.parts.at(-1)[0], blend(ARMOR, EDGE, .15)); a.add(lames([[1.37, 1.3, .064, .066, .068, .07, x, -.005]]), arm); }
    else { a.add(ball(.056, x, 1.385, -.005, dim(ARMOR, .6)), arm); layer(5, .054, 1.35, .175, .128, .2, 3, .92); layer(5, .03, 1.415, .175, .138, .6, 3.1, .7, -.05); layer(5, -.03, 1.462, .17, .152, 1.2, 3, .3, -.55); }
    // 手臂
    a.add(loft([[1.37, .045, .046, x], [1.25, .043, .045, x], [1.14, .038, .04, x]], { nu: 14, tint: plate(2) }), arm);
    a.add(lames([[1.28, 1.235, .045, .047, .049, .051, x], [1.245, 1.2, .044, .046, .048, .05, x], [1.21, 1.16, .043, .045, .047, .049, x]], { nu: 14, nv: 4 }), arm);
    a.add(ball(.044, x, 1.122, -.005, dim(ARMOR, .9)), fore); a.add(put(petal(.085, .075, { cup: .6 }), T(x + s * .012, 1.16, -.042), RY(PI), RX(-.1)), fore);
    a.add(loft([[1.115, .041, .042, x], [1.06, .045, .045, x], [.98, .038, .039, x], [.91, .031, .032, x]], { nu: 14, tint: plate(2) }), fore);
    a.add(lames([[1.1, 1.055, .044, .045, .049, .05, x], [.985, .935, .038, .039, .043, .045, x], [.945, .885, .036, .037, .047, .049, x]], { nu: 14, nv: 4 }), fore);
    // 手：右手握住劍柄（軸線是 z），左手自然張開
    const G = blend(ARMOR, EDGE, s < 0 ? .3 : .12);
    if (s < 0) { a.add(ball(.034, x, .862, -.005, G, .8, 1.05, 1.15), hand); for (let i = 0; i < 4; i++) a.add(put(paint(new THREE.TorusGeometry(.0235, .0108, 6, 10, 4.6), G), T(x, .807, -.005 - .033 + i * .0215), RZ(-.3)), hand); a.add(rod(V(x + .02, .845, .02), V(x + .022, .795, .03), .012, .009, G, 6), hand); }
    else { a.add(ball(.036, x, .848, -.005, G, .6, 1.25, 1.05), hand); for (let i = 0; i < 4; i++) { const z = -.034 + i * .0205, L = [.026, .032, .034, .03][i], k = V(x - .002, .812, z), m = V(x - .006, .812 - L, z + .002 * (i - 1)), t = V(x - .02, .812 - L * 1.85, z + .004 * (i - 1)); a.add([rod(k, m, .0105, .0095, G, 6), rod(m, t, .0095, .006, G, 6)], hand); } a.add(rod(V(x - .008, .85, .026), V(x - .016, .81, .05), .0115, .008, G, 6), hand); }
    // 腿
    const q = s * .09;
    a.add(loft([[.9, .078, .082, q], [.78, .077, .081, q], [.63, .063, .067, q, .004], [.5, .052, .056, q, .004]], { nu: 16, tint: plate(2) }), up);
    a.add(lames([[.66, .6, .067, .071, .071, .075, q, .004], [.61, .545, .062, .066, .067, .072, q, .004]], { nu: 16, nv: 4 }), up);
    a.add(ball(.055, q, .478, .004, dim(ARMOR, .9)), leg); a.add(put(petal(.12, .105, { cup: .55, curl: .1 }), T(q, .54, .052), RX(-.02)), leg);
    a.add(loft([[.475, .056, .058, q], [.4, .061, .067, q, -.006], [.28, .054, .06, q, -.006], [.14, .042, .048, q], [.075, .045, .054, q, .004]], { nu: 16, ridge: .006, tint: plate(2) }), leg);
    a.add(lames([[.45, .39, .06, .063, .065, .071, q, -.003], [.4, .335, .062, .068, .065, .072, q, -.005], [.17, .115, .044, .05, .05, .058, q, 0], [.125, .07, .046, .054, .054, .064, q, .003]], { nu: 16, nv: 4 }), leg);
    // 尖頭鐵靴，鞋底是平的
    a.add(grid(14, 14, (u, v) => { const z = -.07 + .27 * v, w = .048 * pow(sin(PI * clamp(v * .84 + .14)), .5) * (v > .5 ? 1 - pow((v - .5) / .5, 2) * .36 : 1) + .002, h = mix(.11, .032, pow(v, .8)) * (v < .06 ? .8 : 1), t = u * PI * 2; return [q + cos(t) * w, max(0, h * .5 + sin(t) * h * .62), z]; }, { wrap: true, tint: (u, v) => blend(ARMOR, EDGE, .06 + .5 * pow(abs(sin(v * 19)), 22)) }), foot);
  }
  // 背甲：翼的接口，以及主根穿出的裂縫
  if (!plain) { for (const s of [-1, 1]) a.add(ball(.042, s * .07, 1.325, -.1, blend(ARMOR, EDGE, .2), 1, 1.3, .6), 'Chest'); const BARK = lin(COLOR.bark); for (const [y, z, L, b] of [[1.285, -.108, .07, .3], [1.2, -.104, .062, -.28], [1.115, -.092, .055, .22]]) for (const [dy, ang, l] of [[L * .22, b, L * .55], [-L * .22, -b * .8, L * .5]]) { const at = [T(0, y + dy, z), RZ(ang)]; a.add(put(paint(new THREE.BoxGeometry(.011, l, .008), dim(BARK, .7)), ...at), 'Chest'); for (const s of [-1, 1]) a.add(put(paint(new THREE.BoxGeometry(.004, l * .92, .02), blend(ARMOR, EDGE, .55)), ...at, T(s * .008, 0, -.004), RY(s * .75)), 'Chest'); } }
}
function buildSoft(b, o) {
  const SKIN = lin(COLOR.skin), HAIR = lin(o.hair || COLOR.hair), HD = lin(o.hairDark || COLOR.hairDark), FROST = lin('#EFE3E4');
  b.add(loft([[1.495, .05, .055, 0, .002], [1.45, .049, .05, 0, -.002], [1.4, .056, .055, 0, -.004]], { nu: 16, tint: () => dim(SKIN, .8) }), 'Neck');
  // 關節下的軟甲
  b.add(loft([[1.12, .112, .082], [1.02, .112, .084], [.93, .13, .1], [.86, .12, .1]], { nu: 18, tint: () => UNDER }), (x, y) => [['Spine', step(.96, 1.06, y)], ['Hips', 1 - step(.96, 1.06, y)]]);
  // 腰下四片開衩的長布，外層墨紫、內裡褪色的粉
  const skirt = (x, y, z) => { const k = step(.95, .4, y), L = step(-.1, .1, x), leg = k * .62; return [['Hips', 1 - k], ['LeftUpLeg', leg * L], ['RightUpLeg', leg * (1 - L)], [z > 0 ? 'SkirtF' : 'SkirtB', k - leg]]; };
  const cloth = o.cloth ? lin(o.cloth) : CLOTH, full = o.sheaths ? 1 : .6, tear = (u, k) => { const q = u * 7 + k * 3.7, i = floor(q), f = q - i, h = n => { const z = sin(n * 12.9 + k * 78.2) * 43758.5; return z - floor(z); }; return mix(h(i), h(i + 1), f) * .6 + abs(f - .5) * .5 * h(i + 9); };
  const panel = (c, half, len, k) => grid(12, 11, (u, v) => {
    const f = c - (u * 2 - 1) * (half - .16 * pow(v, 1.4)), fold = (sin(u * PI * 4 + k * 2.1) * .026 + sin(u * PI * 9 + k) * .007) * pow(v, 1.2), r = .138 + (.1 + .085 * full) * pow(v, .95) + fold + (k % 2) * .008, y = .955 - v * (len - (tear(u, k) * .13 + .05 * pow(abs(u * 2 - 1), 3)) * step(.45, 1, v));
    return [sin(f) * r * 1.04, y, cos(f) * r * .94];
  }, { tint: (u, v) => blend(blend(dim(cloth, 1.25), dim(cloth, .6), .5 + .5 * sin(u * PI * 4 + k * 2.1 + .6)), [.36, .35, .42], step(.95, 1, v) * .4) });
  if (!o.noSkirt) { const L = o.skirt || .66; for (const [c, half, q, k] of [[-.62, .62, 1, 1], [1.02, .5, .97, 2], [1.95, .62, 1.06, 3], [-1.62, .6, 1.08, 4], [2.85, .62, 1.12, 5], [-2.55, .6, 1.02, 6]]) { b.add(panel(c, half, L * q, k), skirt); } }
  // 頭髮：一頂底，加上一束一束收尖的髮
  const H = 1.47, cen = V(0, H + .128, -.01), R = V(.079, .103, .1), on = (th, a, k = 1) => V(cen.x + R.x * k * sin(th) * sin(a), cen.y + R.y * k * cos(th), cen.z + R.z * k * sin(th) * cos(a));      // a = 0 是正面
  b.add(grid(28, 9, (u, v) => { const a = -u * PI * 2, c = cos(a), lim = c > 0 ? mix(1.62, .86, pow(c, .8)) : mix(1.62, 2.15, -c), p = on(.05 + v * (lim - .05), a, 1.07); return [p.x, p.y, p.z]; }, { wrap: true, tint: (u, v) => blend(HAIR, HD, .25 + .3 * pow(abs(sin(u * 60)), 3) + (v > .8 ? .25 : 0)) }), 'Head');
  b.add(ball(.014, cen.x, cen.y + R.y * 1.06, cen.z, blend(HAIR, HD, .3), 1, .45, 1), 'Head');
  const lock = (p0, c1, c2, p1, w, th = .4, tip = .25) => {
    const cv = new THREE.CubicBezierCurve3(p0, c1, c2, p1), tw = rnd(); b.add(grid(5, 7, (u, v) => {
      const p = cv.getPoint(v), d = cv.getTangent(v), out = p.clone().sub(cen).setY((p.y - cen.y) * .3).normalize(), x = d.clone().cross(out).normalize(), n = x.clone().cross(d).normalize(), k = w * (v < .35 ? mix(.6, 1, v / .35) : pow(1 - (v - .35) / .65, .75)) + .0006, a = -u * PI * 2;
      p.addScaledVector(x, cos(a) * k).addScaledVector(n, sin(a) * k * th + k * .2); return [p.x, p.y, p.z];
    }, { wrap: true, tint: (u, v) => blend(blend(HAIR, HD, .42 * (1 - v) * (1 - v) + .28 * pow(.5 + .5 * sin(u * PI * 6 + tw * 9), 2)), FROST, step(.78, 1, v) * tip) }), (x, y, z) => { const k = step(H + .06, H - .1, y) * .85; return [['Head', 1 - k], ['HairTip', k]]; });
  };
  const L = (th, a, dx, y, z, w, out = 1.22, mx = .5) => { const p0 = on(th, a, 1.03), p1 = V(dx, H + y, z), c1 = on(th + .45, a, out), c2 = V(mix(c1.x, p1.x, mx + .25), mix(c1.y, p1.y, .62), mix(c1.z, p1.z, .6) + (z > 0 ? .012 : -.012)); lock(p0, c1, c2, p1, w * 1.45, .2); };
  // 前髮側分：分線偏她的左側，髮束從分線往兩邊掃，落到眉下。粗細不一，互相交疊
  const part = .2, bang = (a0, x, y, w, sweep) => { const p0 = on(.3, part + a0 * .35, 1.04), p1 = V(x, H + y, .1 - abs(x) * .5 - (y < .1 ? .004 : 0)), c1 = on(.72, part + a0 * .75, 1.3), c2 = V(x - sweep, H + y + .034, .114 - abs(x) * .42); lock(p0, c1, c2, p1, w * 1.3, .22, .2); };
  for (const [a, x, y, w, k] of [[-.35, -.004, .108, .0145, .01], [-.7, -.02, .112, .016, .014], [-1.05, -.036, .114, .0165, .015], [-1.45, -.05, .104, .0165, .014], [-1.9, -.064, .078, .0155, .01], [-.5, -.013, .122, .011, .012], [-.9, -.029, .118, .011, .014], [.3, .022, .112, .013, -.008], [.75, .038, .113, .0155, -.012], [1.2, .053, .1, .016, -.012], [1.6, .066, .074, .0145, -.008], [.5, .031, .121, .0105, -.01], [-1.25, -.044, .12, .01, .012], [.05, .009, .128, .009, .003]]) bang(a, x, y, w, k);
  // 兩側垂到鎖骨的長髮束，以及蓋住耳朵的短髮
  if (!o.short) for (const s of [-1, 1]) for (const [a, x, y, z, w] of [[.95, .074, -.095, .07, .0145], [1.1, .082, -.066, .052, .0125], [.85, .068, -.05, .078, .0095], [1.02, .087, -.03, .062, .008]]) L(.8, s * a, s * x, y, z, w, 1.2);
  for (const s of [-1, 1]) for (const [a, x, y, z, w] of [[1.25, .086, .03, .03, .0175], [1.5, .093, .006, .004, .0185], [1.75, .091, .018, -.024, .019], [2, .085, -.004, -.05, .019], [1.35, .1, .05, .014, .0125], [1.65, .104, .034, -.012, .011]]) L(.75, s * a, s * x, y + rnd() * .012, z, w, 1.26);
  for (let i = 0; i < 9; i++) { const a = PI + (i / 8 - .5) * 2.3; L(.9, a, sin(a) * (.08 + .012 * rnd()), -.014 + .05 * rnd(), cos(a) * .102 - .006 - .012 * rnd(), .0165 + .004 * rnd(), 1.22); }
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + .2 + rnd() * .2; if (cos(a) > .62) continue; L(.14, a, sin(a) * (.098 + .012 * rnd()), .06 + .07 * rnd(), cos(a) * .114 - .012, .013 + .007 * rnd(), 1.3); }
  for (const s of [-1, 1]) for (const [a, x, y, z, w] of [[1.3, .118, .018, .026, .012], [1.6, .124, .002, -.004, .0125], [1.9, .112, -.016, -.034, .012], [1.15, .104, .042, .05, .009]]) L(.7, s * a, s * x, y + .01 * s, z, w, 1.34, .3);
  for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + .4; L(.03, a, sin(a) * .07, .17 + .02 * rnd(), cos(a) * .078 - .012, .012, 1.12); }
  if (!o.short) for (const [x, y, z, w, a] of [[-.018, .078, .104, .0036, -.4], [-.04, .05, .096, .004, -.8], [.05, .03, .09, .0042, .9], [-.058, .02, .086, .0042, -1.2]]) bang(a, x, y, w, .02 * sign(x));
  // 兩個劍鞘、握把、鞋底等不反光的零件
  if (o.sheaths) {
    const sheath = (s, c, w0) => put(loft([[0, w0 * .5, .014], [-.3, w0 * .42, .0135], [-.6, w0 * .32, .012], [-.82, w0 * .2, .01], [-.86, .006, .005]], { nu: 12, tint: (u, v) => blend(c, [.45, .45, .44], v < .03 ? .6 : .06) }), T(s * .175, .945, .015), RX(.32), RZ(s * .1), RY(PI / 2));
    b.add(sheath(1, lin('#8E9194'), .09), 'Hips'); b.add(sheath(-1, lin('#202127'), .1), 'Hips');
  }
}

/* ---------- 分身「花影」：細根束成人形，覆上花瓣。沒有臉，也沒有光環 ---------- */
const skirtW = (x, y, z) => { const k = step(.95, .4, y), L = step(-.1, .1, x), leg = k * .62; return [['Hips', 1 - k], ['LeftUpLeg', leg * L], ['RightUpLeg', leg * (1 - L)], [z > 0 ? 'SkirtF' : 'SkirtB', k - leg]]; };
function buildEcho(a, b) {
  const R = [lin('#4a3b38'), lin('#33292b'), lin('#5c4a44')], F = [lin('#d79aae'), lin('#b9728c'), lin('#ecc3cf'), lin('#8d5670')];
  // 幾股細根互相纏繞，沿著骨頭從 p 走到 q
  const twist = (p, q, r0, r1, n, w, bone, turns = 1.2) => { const d = q.clone().sub(p), y = d.clone().normalize(), x = V(1, 0, 0).addScaledVector(y, -y.x).normalize(), z = x.clone().cross(y); if (abs(y.x) > .9) x.set(0, 0, 1); for (let i = 0; i < n; i++) { const c = R[i % 3], ph = i / n * PI * 2 + rnd(), at = v => { const an = ph + v * turns * PI * 2, r = mix(r0, r1, v) * (.85 + .3 * sin(v * 7 + i * 2)); return p.clone().addScaledVector(d, v).addScaledVector(x, cos(an) * r).addScaledVector(z, sin(an) * r); }; a.add(grid(4, 7, (u, v) => { const m = at(v), t = at(v + .05).sub(m).normalize(), s = x.clone().addScaledVector(t, -x.dot(t)).normalize(), o = t.clone().cross(s), an = -u * PI * 2, k = w * (.8 + .4 * sin(v * 11 + i)); return [m.x + (s.x * cos(an) + o.x * sin(an)) * k, m.y + (s.y * cos(an) + o.y * sin(an)) * k, m.z + (s.z * cos(an) + o.z * sin(an)) * k]; }, { wrap: true, tint: (u, v) => dim(c, .7 + .6 * sin(v * 9 + u * 6 + i) ** 2) }), bone); } };
  const leaf = (x, y, z, nx, ny, nz, s, bone) => { const c = F[floor(rnd() * 4)], g = grid(2, 2, (u, v) => { const q = u * 2 - 1, w = s * .42 * sin(PI * (v * .8 + .12)); return [q * w, -v * s, .12 * s * (1 - q * q)]; }, { tint: (u, v) => dim(c, .75 + .4 * v) }), n = V(nx, ny, nz).normalize(), m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), (rnd() - .5) * 1.8)), V(1, 1, 1)); b.add(g.applyMatrix4(m), bone); };
  const cover = (p, q, r, n, s, bone, squash = 1) => { for (let i = 0; i < n; i++) { const v = rnd(), an = rnd() * PI * 2, c = p.clone().lerp(q, v); leaf(c.x + cos(an) * r, c.y, c.z + sin(an) * r * squash, cos(an), -.25 + rnd() * .5, sin(an), s * (.7 + .6 * rnd()), bone); } };
  const spine = (x, y) => y > 1.1 ? [['Chest', 1]] : [['Spine', step(.98, 1.06, y)], ['Hips', 1 - step(.98, 1.06, y)]];
  twist(V(0, .9, 0), V(0, 1.12, 0), .09, .08, 7, .03, spine, .4); twist(V(0, 1.1, 0), V(0, 1.4, 0), .085, .1, 9, .034, 'Chest', .5); twist(V(0, 1.38, 0), V(0, 1.5, 0), .03, .03, 4, .016, 'Neck', .5); twist(V(0, 1.49, 0), V(0, 1.68, -.01), .05, .03, 7, .03, 'Head', .8);
  cover(V(0, 1.06, 0), V(0, 1.4, 0), .125, 70, .075, 'Chest', .8); cover(V(0, .9, 0), V(0, 1.06, 0), .12, 26, .07, spine, .85); cover(V(0, 1.5, 0), V(0, 1.7, -.01), .085, 44, .06, 'Head', 1.1);
  for (let i = 0; i < 18; i++) { const an = PI + (i / 17 - .5) * 3.6, L = .5 + rnd() * .5; for (let k = 0; k < 4; k++) leaf(sin(an) * (.09 + .01 * k), 1.6 - k * .055 * L * 1.6, cos(an) * .1, sin(an), .1, cos(an), .06, 'Head'); }   // 花瓣垂成頭髮的輪廓
  for (const [n, s] of SIDES) { const x = s * .178, q = s * .09, A = n + 'Arm', O = n + 'ForeArm', U = n + 'UpLeg', K = n + 'Leg';
    twist(V(s * .09, 1.37, 0), V(x, 1.385, 0), .03, .03, 4, .022, 'Chest', .4); twist(V(x, 1.4, 0), V(x, 1.12, 0), .036, .026, 5, .017, A); twist(V(x, 1.13, 0), V(x, .885, 0), .026, .02, 5, .014, O); for (let i = 0; i < 4; i++) twist(V(x, .885, (i - 1.5) * .014), V(x - s * .012, .79, (i - 1.5) * .022), .004, .002, 1, .009, n + 'Hand', .3);
    twist(V(q, .9, 0), V(q, .475, 0), .05, .034, 6, .022, U); twist(V(q, .485, 0), V(q, .07, 0), .034, .024, 5, .018, K); twist(V(q, .05, -.04), V(q, .02, .17), .02, .008, 4, .016, n + 'Foot', .4);
    cover(V(x, 1.42, 0), V(x, 1.24, 0), .06, 34, .085, A); cover(V(x, 1.24, 0), V(x, 1.12, 0), .045, 10, .05, A); cover(V(x, 1.12, 0), V(x, .9, 0), .036, 16, .05, O); cover(V(q, .5, 0), V(q, .1, 0), .042, 18, .055, K); }
  for (let j = 0; j < 8; j++) for (let i = 0; i < 20; i++) { const v = j / 7, an = (i + (j % 2) / 2) / 20 * PI * 2 + rnd() * .2, r = .14 + .15 * v + rnd() * .015; if (rnd() < v * .35) continue; leaf(sin(an) * r, .97 - v * .5, cos(an) * r * .9, sin(an), .2, cos(an), .1, skirtW); }        // 花瓣疊成的裙襬
}
function buildRootSword() {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: '#4a3a3c', roughness: .7, emissive: '#e08aa6', emissiveIntensity: .28 });
  g.add(new THREE.Mesh(loft([[1.15, .001, .001], [.95, .012, .005, .006], [.6, .021, .008, -.008], [.3, .03, .011, .008], [.1, .05, .014], [.05, .026, .016], [-.1, .014, .014]], { nu: 7, nv: 22 }), mat)); for (const s of [-1, 1]) g.add(new THREE.Mesh(loft([[.2, .001, .001, s * .1], [.12, .009, .008, s * .06], [.06, .012, .011, 0]], { nu: 5, nv: 6 }), mat));
  return { group: g, tip: 1.15, mat, glow() {} };
}

/* ---------- 頭：臉畫在貼圖上 ---------- */
function facePaint(o) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 768; const g = c.getContext('2d'), X = x => (x / .16 + .5) * 512, Y = y => (1 - y / .236) * 768, S = 512 / .16;
  g.fillStyle = o.skin || '#e2d6d3'; g.fillRect(0, 0, 512, 768);
  const soft = (x, y, rx, ry, col) => { g.save(); g.translate(X(x), Y(y)); g.scale(rx * S, ry * S); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  soft(0, .2, .09, .05, 'rgba(120,92,104,.5)'); for (const s of [-1, 1]) { soft(s * .068, .07, .03, .07, 'rgba(120,98,110,.5)'); soft(s * .034, .078, .02, .012, 'rgba(206,150,148,.22)'); } soft(0, .006, .05, .022, 'rgba(120,98,110,.45)'); soft(0, .088, .009, .008, 'rgba(205,140,138,.38)');
  const path = (pts, col, w) => { g.strokeStyle = col; g.lineWidth = w * S; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i % 3 === 0 && i ? 0 : 0); g.moveTo(X(pts[0][0]), Y(pts[0][1])); g.bezierCurveTo(...pts.slice(1, 4).flatMap(([x, y]) => [X(x), Y(y)])); g.stroke(); };
  for (const s of [-1, 1]) {
    const ex = s * .0305, ey = .102, w = .0178, top = o.open ? .0112 : .0048, P = (x, y) => [ex + s * x, ey + y];
    soft(ex, ey + .006, .022, .014, 'rgba(96,80,98,.5)'); soft(ex + s * .001, ey - .0115, .016, .006, 'rgba(92,116,134,.55)');                               // 眼窩與眼下的青影
    const eye = () => { g.beginPath(); g.moveTo(...((([x, y]) => [X(x), Y(y)])(P(-w, -.001)))); const q = (a, b, c2) => g.bezierCurveTo(...[a, b, c2].flatMap(([x, y]) => [X(x), Y(y)])); q(P(-w * .5, top + .001), P(w * .5, top + .002), P(w, .0012)); q(P(w * .6, -.0084), P(-w * .5, -.0088), P(-w, -.001)); g.closePath(); };
    g.save(); eye(); g.fillStyle = '#cfc8ca'; g.fill(); g.clip(); const ix = X(ex - s * .0005), iy = Y(ey - .001), ir = .0098 * S; let q = g.createRadialGradient(ix, iy + ir * .3, ir * .1, ix, iy, ir); q.addColorStop(0, '#b3adbd'); q.addColorStop(.55, o.eye || COLOR.eye); q.addColorStop(1, '#4b4658'); g.fillStyle = q; g.beginPath(); g.ellipse(ix, iy, ir * .92, ir * 1.1, 0, 0, 7); g.fill(); g.fillStyle = '#35313f'; g.beginPath(); g.ellipse(ix, iy, ir * .36, ir * .46, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(46,38,52,.55)'; g.fillRect(X(ex) - 60, Y(ey + top + .003), 120, .0058 * S); g.fillStyle = 'rgba(235,240,245,.65)'; g.beginPath(); g.arc(ix - ir * .35, iy - ir * .25, ir * .13, 0, 7); g.fill(); g.restore();
    path([P(-w, -.001), P(-w * .5, top + .0015), P(w * .5, top + .0025), P(w + .003, .0008)], '#4a3b46', .0024); soft(ex, ey + top + .0045, .017, .0045, 'rgba(150,112,124,.5)'); path([P(-w * .7, top * .6 + .005), P(-w * .3, top + .0068), P(w * .4, top + .0072), P(w, .006)], 'rgba(120,86,98,.75)', .0009); path([P(-w * .6, -.0068), P(-w * .2, -.0088), P(w * .4, -.0084), P(w * .85, -.003)], 'rgba(120,92,102,.55)', .0008);
    path([P(-w * .75, .0195), P(-w * .2, .0222), P(w * .5, .0232), P(w * 1.15, .0195)], o.brow || 'rgba(161,120,130,.85)', .0021);
  }
  path([[.0035, .1], [.005, .093], [.006, .089], [.0035, .0855]], 'rgba(160,118,120,.55)', .001); soft(0, .0832, .006, .0025, 'rgba(130,88,94,.5)');
  path([[-.0115, .0585], [-.005, .0597], [.005, .0597], [.0115, .0585]], 'rgba(120,74,82,.9)', .0011); soft(0, .0617, .0095, .003, 'rgba(188,128,132,.6)'); soft(0, .0552, .0085, .0034, 'rgba(196,140,142,.55)'); soft(0, .0475, .008, .003, 'rgba(120,92,102,.3)');
  if (o.roots) { g.globalAlpha = .4; const v = (x0, y0, x1, y1, w, n) => { const mx = (x0 + x1) / 2 + (rnd() - .5) * .008, my = (y0 + y1) / 2 + (rnd() - .5) * .006; path([[x0, y0], [mx, my], [mx, my], [x1, y1]], '#b39ca0', w); if (n) for (let i = 0; i < 2; i++) v(mix(x0, x1, .4 + .3 * i), mix(y0, y1, .4 + .3 * i), x1 - .004 - .012 * rnd(), y1 - .01 + .022 * rnd(), w * .65, n - 1); }; for (const y of [.02, .034, .05]) v(.058, y - .012, .04, y + .004, .0009, 1); g.globalAlpha = 1; }   // 左下顎的根痕
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function buildHead(o) {
  const R = [[0, .009, .066, -.005], [.005, .019, .0745, -.018], [.018, .0315, .0805, -.034], [.038, .0445, .083, -.052], [.062, .0555, .085, -.07], [.088, .0635, .0855, -.085], [.112, .0685, .0845, -.094], [.14, .0725, .0885, -.099], [.17, .071, .085, -.096], [.2, .058, .067, -.08], [.222, .035, .04, -.05], [.232, .006, .008, -.012]];
  const g = grid(32, 40, (u, v) => {
    const r = along(R, v), a = u * PI * 2, s = sin(a), c = cos(a), f = c > 0, k = pow(pow(abs(s), 2.25) + pow(abs(c), 2.25), -1 / 2.25); let x = s * k * r[1], z = f ? c * k * r[2] : -c * k * r[3]; const y = r[0];
    if (f) { z += .0105 * exp(-x * x / .00007) * exp(-pow((y - .0875) / (y > .0875 ? .017 : .0055), 2)) + .0025 * exp(-x * x / .00006) * exp(-pow((y - .112) / .018, 2)); z -= .0045 * exp(-pow((abs(x) - .031) / .014, 2) - pow((y - .106) / .011, 2)); z += .003 * exp(-x * x / .00012 - pow((y - .058) / .006, 2)); }
    return [x, y, z];
  }, { wrap: true });
  const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); t.setXY(i, z > -.01 ? x / .16 + .5 : sign(x || 1) > 0 ? .97 : .03, y / .236); }
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: facePaint(o), roughness: .7, metalness: 0 })); m.material.emissive.set('#ffffff'); m.material.emissiveMap = m.material.map; m.material.emissiveIntensity = .1; m.position.set(0, -.005, 0); return m;
}

/* ---------- 兩把劍 ---------- */
// kind：dawnless 是未央，dawnbearer 是負曉。原點在握把中央，劍尖朝 +y，劍面朝 +z
const WIDTH = { dawnless: [[0, .16], [.02, .153], [.12, .095], [.3, .073], [.535, .055], [.75, .04], [.92, .023], [1.02, .0095], [1.07, 0]], dawnbearer: [[0, .17], [.03, .15], [.12, .1], [.3, .082], [.535, .065], [.75, .05], [.92, .033], [1.02, .0145], [1.07, 0]] };
const widthAt = (k, y) => { const W = WIDTH[k]; let i = 0; while (i < W.length - 2 && y > W[i + 1][0]) i++; const [a, b] = [W[i], W[i + 1]], g = j => W[clamp(j, 0, W.length - 1)], t = clamp((y - a[0]) / (b[0] - a[0])), h = b[0] - a[0], m0 = i ? (b[1] - g(i - 1)[1]) / (b[0] - g(i - 1)[0]) * h : (b[1] - a[1]), m1 = i < W.length - 2 ? (g(i + 2)[1] - a[1]) / (g(i + 2)[0] - a[0]) * h : (b[1] - a[1]), t2 = t * t, t3 = t2 * t; return max(0, (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * m1); };
function swordPaint(kind) {
  const W = 128, H = 1024, map = new Uint8ClampedArray(W * H * 4), em = new Uint8ClampedArray(W * H * 4), orm = new Uint8ClampedArray(W * H * 4), glow = kind === 'dawnless', S = (a, b, k) => a.map((x, i) => mix(x, b[i], k)), grain = Array.from({ length: 4096 }, rnd);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const s = i / (W - 1) * 2 - 1, v = 1 - j / (H - 1), n = glow ? 2.5 : 1.8, ph = v * PI * 2 * n * (1 - .12 * v) + (glow ? .5 : 1.1), c = (glow ? .42 : .34) * sin(ph) * step(0, .12, v), k = (j * W + i) * 4, fr = grain[(i * 7 + j * 131) & 4095];
    const wav = .5 + .5 * sin(s * 9 + sin(v * 22) * 1.6 + v * 6), right = step(-.07, .07, s - c), line = exp(-pow((s - c) / (glow ? .055 : .05), 2));
    let col, e = [0, 0, 0], rough, metal;
    if (glow) {
      const root = v + .03 * sin(s * 7) + .02 * sin(s * 15), steel = max(step(.1, .015, root), step(.17, .02, v) * step(.8, .98, abs(s)), step(.36, .16, v) * .85 * max(...[-1, 0, 1].map(q => exp(-pow((s - q * .34 * (1 - v * 1.6) - .12 * sin(v * 14 + q)) / (.05 + .05 * (.3 - v)), 2)))));
      const hot = exp(-pow((s - c) / .26, 2)) * pow(abs(cos(ph)), 8), up = step(.04, .5, v), flow = .5 + .5 * sin(s * 6 - v * 30 + sin(v * 18));
      col = S(S([24, 92, 108], [104, 186, 196], right * (.75 + .25 * fr)), [225, 244, 246], clamp(line + hot * .6)); col = S(col, [196, 204, 210].map(x => x * (.72 + .34 * flow)), steel);
      const a = S([6, 74, 92], [48, 158, 172], right * .8 + .12 * fr * right), b = S(a, [215, 250, 250], clamp(line * .85 + hot * .65 + step(.9, .985, s) * .9 + step(.93, .99, -s) * .35)); e = b.map(x => x * mix(.42, 1, up) * (1 - steel * .93)); rough = mix(.16, .34, steel); metal = steel * .9;
    } else {
      const river = exp(-pow((s - c) / (.06 + .1 * v), 4)) * step(0, .1, v), edge = step(.94, .99, s);
      col = S(S([30, 31, 36], [46, 48, 55], right), [34, 36, 42], wav * .4); col = S(col, [88, 88, 100].map(x => x * (.8 + .35 * fr)), river * .85); col = S(col, [150, 154, 160], edge); rough = mix(.55, .3, river); metal = .75 - river * .5; if (v < .13 && fr > .55) col = S(col, [150, 162, 172], .4 * step(.14, .02, v));
    }
    map.set([...col, 255], k); em.set([...e, 255], k); orm.set([0, rough * 255, metal * 255, 255], k);
  }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.flipY = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(map, 1), em: tex(em, 1), orm: tex(orm) };
}
export function buildSword(kind, env) {
  const glow = kind === 'dawnless', g = new THREE.Group(), tex = swordPaint(kind), G = .12;                   // 握把中央到劍身起點
  const face = z => grid(12, 72, (u, v) => {
    const s = u * 2 - 1, y = v * 1.07, w = widthAt(kind, y), bend = .0055 * sin(y / 1.07 * PI * 2 * (glow ? 2.5 : 1.7) + .6) * step(.04, .2, y) * (1 - .4 * v) + (v > .9 ? .006 * (v - .9) * 10 : 0);
    const low = pow(1 - v, 14), lift = glow ? mix(-.035, .035, pow(abs(s), 1.15)) : mix(-.012, -.032, pow(abs(s), 2.2)), thick = mix(glow ? .0035 : .004, .0125, pow(1 - clamp(y / .12), 2)) * (1 - pow(abs(s), glow ? 1.7 : 2.6)) * (1 - pow(v, 8));
    return [bend + s * w / 2, G + y + lift * low, z * (thick + .0004)];
  });
  const blade = new THREE.MeshStandardMaterial({ map: tex.map, emissive: '#ffffff', emissiveMap: tex.em, emissiveIntensity: glow ? 1.5 : 0, roughnessMap: tex.orm, metalnessMap: tex.orm, roughness: 1, metalness: 1, envMap: env, envMapIntensity: .8, side: THREE.DoubleSide });
  const flow = { value: 0 }; if (glow) blade.onBeforeCompile = s => { s.uniforms.uFlow = flow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float fl = fract(vEmissiveMapUv.y * .8 - uFlow); totalEmissiveRadiance *= .85 + .9 * exp(-pow((fl - .5) / .11, 2.));'); };   // 亮點由護手緩緩移向劍尖
  for (const z of [1, -1]) g.add(new THREE.Mesh(face(z), blade));
  const lea = glow ? lin(COLOR.leather) : lin('#26252A');
  const grip = loft([[-.125, .0015, .0015], [-.121, .0115, .0105], [-.105, .0148, .013], [-.07, .0135, .0118], [0, .0155, .0132], [.05, .0135, .0118], [.078, .0145, .0125], [.1, .026, .0125], [.112, .03, .01]], { nu: 14, nv: 34, tint: (u, v) => v > .83 ? (glow ? lin(COLOR.steel) : lin(COLOR.dark)) : dim(lea, .86 + .14 * sin(v * 150 + u * 6)) });
  g.add(new THREE.Mesh(grip, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .1, envMap: env, side: THREE.DoubleSide })));
  let aura = null;
  if (glow) {                                                                         // 貼著劍身的光，以及同一側往上飄的光絲
    const P = [], U = [], K = [], I = [], quad = (p, uv, k) => { const b = P.length / 3; p.forEach(q => P.push(...q)); U.push(...uv); for (let i = 0; i < 4; i++) K.push(k); I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    for (const r of [0, PI / 2]) { const x = cos(r) * .16, z = sin(r) * .16; quad([[-x, G, -z], [x, G, z], [x, G + 1.14, z], [-x, G + 1.14, -z]], [0, 0, 1, 0, 1, 1, 0, 1], 0); }
    for (const [y, s, l, t] of [[.3, 1, .15, .2], [.46, 1, .13, .16], [.6, -1, .1, .2], [.66, 1, .14, .18], [.83, 1, .12, .15]]) { const x = s * widthAt(kind, y) / 2, X = x + s * .035; quad([[x - s * .004, G + y - .05, 0], [x + s * .012, G + y - .05, 0], [X + s * .012, G + y + l, .01], [X - s * .006, G + y + l, .01]], [0, 0, 1, 0, 1, 1, 0, 1], 1); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); q.setIndex(I);
    aura = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 1 }, uT: { value: 0 }, uC: { value: new THREE.Color(COLOR.blade) } }, vertexShader: 'attribute float aK; varying vec2 vUv; varying float vK; void main(){ vUv = uv; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uA, uT; uniform vec3 uC; varying vec2 vUv; varying float vK; void main(){ float x = abs(vUv.x * 2. - 1.), y = vUv.y, a; if (vK < .5) { float w = mix(.62, .14, y); a = .34 * exp(-pow(x / w, 2.) * 2.2) * smoothstep(0., .12, y) * smoothstep(1., .86, y); } else { float t = .65 + .35 * sin(uT * 1.6 + y * 4. + vUv.x * 2.); a = (1. - x) * smoothstep(0., .3, y) * pow(1. - y, 1.3) * .9 * t; } gl_FragColor = vec4(uC * a * uA, 1.); }' });
    const m = new THREE.Mesh(q, aura); m.renderOrder = 1; g.add(m);
  }
  return { group: g, blade, aura, flow, tip: G + 1.07 };
}

// 玩家與隊友用的普通單手直劍。glow(0–1) 讓劍身發出劍技的光
export function buildPlainSword(env, color = '#60C8FF') {
  const g = new THREE.Group(), G = .1, L = .86, steel = new THREE.MeshStandardMaterial({ color: '#b9c4d2', metalness: .9, roughness: .28, envMap: env, envMapIntensity: 1.3, emissive: color, emissiveIntensity: 0, side: THREE.DoubleSide }), dark = new THREE.MeshStandardMaterial({ color: '#4b5563', metalness: .7, roughness: .45, envMap: env });
  for (const z of [1, -1]) g.add(new THREE.Mesh(grid(6, 10, (u, v) => { const s = u * 2 - 1, w = .023 * (v > .86 ? pow(1 - (v - .86) / .14, .8) : 1 - .12 * v); return [s * w, G + v * L, z * (.0042 * (1 - abs(s)) + .0004)]; }), steel));
  g.add(new THREE.Mesh(loft([[-.1, .006, .006], [-.092, .019, .016], [-.072, .016, .014], [-.06, .0125, .0115], [0, .0145, .0125], [.07, .0125, .0115], [.082, .02, .013]], { nu: 10, nv: 20 }), dark), new THREE.Mesh(new THREE.CapsuleGeometry(.011, .15, 4, 8).rotateZ(PI / 2).translate(0, .09, 0), dark));
  const aura = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uC: { value: new THREE.Color(color) } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA; uniform vec3 uC; varying vec2 vUv; void main(){ vec2 p = vUv * 2. - 1.; float e = pow(max(0., 1. - abs(p.x)), 2.5) * smoothstep(1., .6, abs(p.y)); gl_FragColor = vec4(uC * e * uA, 1.); }' });
  for (const r of [0, PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.46, L + .3), aura); m.position.y = G + L / 2; m.rotation.y = r; m.renderOrder = 1; g.add(m); }
  return { group: g, tip: G + L, glow(k) { steel.emissiveIntensity = k * 2.4; aura.uniforms.uA.value = k * .9; } };
}

/* ---------- 雙翼：每一片羽都是同一個形狀，位置每幀計算 ---------- */
function featherPaint() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#1a1923'; g.fillRect(0, 0, 128, 512);
  for (let y = 0; y < 560; y += 17) for (const s of [-1, 1, 0]) { const x = 64 + s * (26 + rnd() * 16), v = 22 + rnd() * 16; g.save(); g.translate(x, 512 - y + rnd() * 8); g.rotate(s * .5 + (rnd() - .5) * .3); const q = g.createLinearGradient(0, 20, 0, -34); q.addColorStop(0, `rgb(${v * .55},${v * .55},${v * .75})`); q.addColorStop(1, `rgb(${v * 1.25},${v * 1.2},${v * 1.6})`); g.fillStyle = q; g.beginPath(); g.moveTo(0, 24); g.bezierCurveTo(24, 10, 20, -22, 0, -36); g.bezierCurveTo(-20, -22, -24, 10, 0, 24); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const OUT = 9, MID = 12, INN = 22, PER = OUT + MID + INN;
function buildWings(env) {
  const g = grid(4, 10, (u, v) => { const s = u * 2 - 1, w = .5 * pow(sin(PI * pow(clamp(v * .97 + .03), .5)), .65) * (1 - .1 * ((v * 6) % 1)) * (v > .7 ? 1 - pow((v - .7) / .3, 2) * .55 : 1); return [s * w + .22 * v * v, v, -.05 * v * v - .1 * s * s * w]; });
  const glow = { value: .3 }, m = new THREE.MeshStandardMaterial({ map: featherPaint(), roughness: .7, metalness: .05, envMap: env, envMapIntensity: .6, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.uniforms.uGlow = glow; s.uniforms.uTeal = { value: new THREE.Color(COLOR.aurora) }; s.uniforms.uViolet = { value: new THREE.Color(COLOR.violet) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTip; varying float vTip;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vTip = aTip;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; uniform vec3 uTeal, uViolet; varying float vTip;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float ex = abs(vMapUv.x * 2. - 1.), vy = vMapUv.y, fw = fwidth(ex); float eg = smoothstep(.98 - fw * 1.2, .99, ex) * smoothstep(.04, .3, vy), tp = vTip * smoothstep(.55, 1., vy);
      totalEmissiveRadiance += mix(uTeal, uViolet, tp) * eg * uGlow + uViolet * tp * .22 * (.4 + uGlow) + uTeal * exp(-ex * ex * 60.) * smoothstep(.35, 0., vy) * uGlow * .25;`); };
  const feathers = new THREE.InstancedMesh(g, m, PER * 2), tip = new Float32Array(PER * 2); for (const s of [0, 1]) for (let i = 0; i < 3; i++) tip[s * PER + i] = 1; g.setAttribute('aTip', new THREE.InstancedBufferAttribute(tip, 1)); feathers.frustumCulled = false;
  const tg = grid(7, 10, (u, v) => { const a = u * PI * 2 + v * 3, r = (.8 + .2 * cos(a * 3)) * mix(1, .72, v) * (1 + .25 * exp(-pow((v - .02) / .06, 2)) + .25 * exp(-pow((v - .98) / .06, 2))); return [cos(a) * r, v, sin(a) * r]; }, { wrap: true });
  const twigs = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: '#29242a', roughness: .85, emissive: COLOR.aurora, emissiveIntensity: .05, envMap: env, envMapIntensity: .4 }), 6); twigs.frustumCulled = false;
  const jit = Array.from({ length: PER }, () => [rnd() - .5, rnd() - .5, rnd() - .5]), Y = V(), X = V(), Z = V(), p = V(), B = new THREE.Matrix4(), lay = V(), q = new THREE.Quaternion(), yaw = new THREE.Quaternion(), eu = new THREE.Euler(), N = V();
  const J = { open: [[.46, .3, -.17], [.98, .5, -.13], [1.16, .52, -.1]], fold: [[.13, .12, -.06], [.17, .0, -.09], [.14, -.12, -.1]] }, set = (mesh, i, at, dir, n, w, len) => { Y.copy(dir); X.crossVectors(Y, n).normalize(); Z.crossVectors(X, Y); B.makeBasis(X.multiplyScalar(w), Y.multiplyScalar(len), Z.multiplyScalar(w)); B.setPosition(at); mesh.setMatrixAt(i, B); };
  const pts = [V(), V(), V(), V()], lerpPath = (a, out) => { const x = a * 3, i = min(2, floor(x)); return out.lerpVectors(pts[i], pts[i + 1], x - i); };
  return { feathers, twigs, glow,
    layout(open, wrap, raise, t) {
      const k = smooth(open);
      for (const [si, s] of [[0, 1], [1, -1]]) {
        const flap = sin(t * 1.5 + si * .2) * .03 * (.3 + k), base = p.set(s * .075, .125, -.115).clone(); eu.set(0, -s * wrap, s * (raise + flap), 'YXZ'); yaw.setFromEuler(eu);
        pts[0].copy(base); for (let i = 0; i < 3; i++) { const a = J.fold[i], b = J.open[i]; pts[i + 1].set(s * mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)).applyQuaternion(yaw).add(base); }
        for (let i = 0; i < 3; i++) set(twigs, si * 3 + i, pts[i], lay.subVectors(pts[i + 1], pts[i]).clone().normalize(), N.set(0, 0, 1), [.034, .024, .016][i], pts[i].distanceTo(pts[i + 1]));
        const add = (j, a, ang0, ang1, len0, len1, w, zo, zt0, zt1) => { const r = jit[j], g0 = mix(ang0, ang1, k) + r[0] * .07 + sin(t * 1.5 - a * 2 + j) * .012, zt = mix(zt0, zt1, k); lerpPath(a, p); lay.set(s * cos(g0) * cos(zt), sin(g0) * cos(zt), sin(zt)).applyQuaternion(yaw); N.set(-s * .12 * (1 - k), 0, 1).applyQuaternion(yaw); p.addScaledVector(N, zo + r[1] * .006); set(feathers, si * PER + j, p, lay, N, w, mix(len0, len1, k) * (1 + r[2] * .07)); };
        for (let i = 0; i < OUT; i++) { const e = i / (OUT - 1); add(i, 1 - e * .58, -1.53 - e * .08, mix(.95, -1.05, pow(e, .9)), mix(1.02, .86, e), mix(1.4, .92, e), .17, -.012 + i * .0015, -.06 - e * .02, -.1); }
        for (let i = 0; i < MID; i++) { const e = i / (MID - 1); add(OUT + i, .93 - e * .82, -1.53 - e * .1, mix(.45, -1.35, pow(e, .85)), mix(.86, .5, e), mix(.82, .5, e), .15, .014 + i * .001, -.02, -.04); }
        for (let i = 0; i < INN; i++) { const e = i / (INN - 1), row = i % 2; add(OUT + MID + i, .97 - e * .93, -1.5 + e * .2, mix(.2, -1.45, pow(e, .8)), .3 + row * .1, mix(.4, .26, e) + row * .1, .12, .03 + row * -.008, .02, .02); }
      }
      feathers.instanceMatrix.needsUpdate = twigs.instanceMatrix.needsUpdate = true;
    } };
}

/* ---------- 光環：看不見實體，內圈冷白，外圈是往外飄的極光 ---------- */
const buildHalo = () => new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uA: { value: 1 }, uLen: { value: .5 }, uT: { value: 0 }, uCore: { value: new THREE.Color(COLOR.haloCore) }, uTeal: { value: new THREE.Color(COLOR.aurora) }, uViolet: { value: new THREE.Color(COLOR.violet) } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`
    uniform float uA, uLen, uT; uniform vec3 uCore, uTeal, uViolet; varying vec2 vP;
    float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main(){ float r = length(vP), a = atan(vP.y, vP.x), t = uT * .25; vec2 q = vec2(cos(a), sin(a));
      float d = r - .225, warp = (n3(vec3(q * 3., d * 9. - t * 3.)) - .5) * .5 * smoothstep(0., .2, d); vec2 w = vec2(cos(a + warp), sin(a + warp));
      float tong = pow(n3(vec3(w * 3.4, t)), 1.6) * .75 + pow(n3(vec3(w * 8., t * 1.6 + 5.)), 2.) * .55, len = (.05 + .42 * tong) * uLen, e = clamp(d / len, 0., 1.);
      float streak = .55 + .45 * n3(vec3(w * 34., d * 5. - t * 4.)), core = smoothstep(.0165, .0105, abs(d)), veil = step(0., d) * pow(1. - e, 1.7) * streak * smoothstep(.5, .4, d), bloom = exp(-abs(d) * 26.) * .32 * step(-.02, d) + exp(-abs(d) * 60.) * .25;
      vec3 col = mix(mix(uCore, uTeal * 1.25, smoothstep(0., .22, e)), uViolet, smoothstep(.5, 1., e));
      gl_FragColor = vec4(uCore * core * (.12 + 1.5 * uA) + (col * veil * 1.15 + uTeal * bloom) * uA, 1.); }` }));

/* ---------- 主根：一端連著背甲，一端被她拖在身後 ---------- */
function buildRoots(env) {
  const N = 22, K = 8, pos = new Float32Array(3 * (N + 1) * K * 3), nor = new Float32Array(pos.length), uv = [], I = [];
  for (let r = 0; r < 3; r++) for (let j = 0; j <= N; j++) for (let i = 0; i < K; i++) { uv.push(i / (K - 1), j / N * 9 + r); if (j < N && i < K - 1) { const a = (r * (N + 1) + j) * K + i, b = a + 1; I.push(a, b, b + K, a, b + K, a + K); } }
  const g = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(pos, 3), Nr = new THREE.BufferAttribute(nor, 3); g.setAttribute('position', P); g.setAttribute('normal', Nr); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I);
  const pulse = { value: .5 }, m = new THREE.MeshStandardMaterial({ color: '#4a3e37', roughness: .95, envMap: env, envMapIntensity: .35 }); m.onBeforeCompile = s => { s.uniforms.uPulse = pulse; s.uniforms.uTeal = { value: new THREE.Color(COLOR.aurora) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBark;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBark = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBark; uniform float uPulse; uniform vec3 uTeal;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat bk = sin(vBark.x * 25.13 + sin(vBark.y * 4.) * 1.7 + sin(vBark.y * 11.) * .7); diffuseColor.rgb *= .62 + .38 * smoothstep(-1., .4, bk); totalEmissiveRadiance += uTeal * smoothstep(-.965, -1., bk) * uPulse;'); };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; const A = [V(), V(), V()], SIDE = [.1, -.55, .6], LEN = [1.7, 1.5, 1.35], RAD = [.055, .036, .034], pts = Array.from({ length: 5 }, () => V()), p = V(), q = V(), tan = V(), nx = V(), nz = V(), back = V(), want = V(), UPV = V(0, 1, 0); let fresh = true;
  return { mesh, pulse, reset() { fresh = true; },
    update(slots, root, count, dt, t) {
      mesh.geometry.setDrawRange(0, count * N * (K - 1) * 6); if (!count) { mesh.visible = false; return; } mesh.visible = true; const f = root.rotation.y, ground = root.position.y;
      for (let r = 0; r < count; r++) {
        const s = slots[r], a = A[r]; back.set(-sin(f), 0, -cos(f)); want.set(root.position.x, 0, root.position.z).addScaledVector(back, LEN[r]).add(p.set(cos(f) * SIDE[r], 0, -sin(f) * SIDE[r]));
        if (fresh) a.copy(want); else { q.subVectors(a, want); const d = q.length(), lim = .35; if (d > lim) a.copy(want).addScaledVector(q, lim / d); a.lerp(want, 1 - exp(-dt * 1.2)); }
        pts[0].copy(s); pts[1].copy(s).addScaledVector(back, .2 + .05 * r).setY(s.y + .02 - .03 * r); pts[2].lerpVectors(s, a, .45).setY(mix(s.y, ground, .62)).addScaledVector(back, .06); pts[3].lerpVectors(s, a, .78).setY(ground + .1 + .015 * sin(t * .9 + r)); pts[4].copy(a).setY(ground - .12);
        for (let j = 0; j <= N; j++) {
          const v = j / N, x = v * 4, i = min(3, floor(x)), tt = x - i, c = k => pts[clamp(k, 0, 4)], ev = (o, u) => { for (const ax of ['x', 'y', 'z']) o[ax] = catmull(c(i - 1)[ax], c(i)[ax], c(i + 1)[ax], c(i + 2)[ax], u); return o; };
          ev(p, tt); ev(q, min(1, tt + .05)); ev(tan, max(0, tt - .05)); tan.subVectors(q, tan).normalize(); nx.crossVectors(UPV, tan).normalize(); nz.crossVectors(tan, nx); const R = RAD[r] * (1 + .12 * sin(v * 19 + r * 3) + .5 * smooth((v - .75) * 4));
          for (let h = 0; h < K; h++) { const an = h / (K - 1) * PI * 2, rr = R * (1 + .16 * sin(an * 3 + v * 9)), o = ((r * (N + 1) + j) * K + h) * 3, ca = cos(an), sa = sin(an); for (let z = 0; z < 3; z++) { const ax = 'xyz'[z], n = nx[ax] * ca + nz[ax] * sa; nor[o + z] = n; pos[o + z] = p[ax] + n * rr; } }
        }
      }
      fresh = false; P.needsUpdate = Nr.needsUpdate = true;
    } };
}

/* ---------- 組合 ---------- */
export function makeEnv(renderer) {                                                  // 夜裡的環境光：金屬要有東西可以反射
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 32, 16), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = mix(vec3(.03,.045,.07), vec3(.16,.23,.34), smoothstep(-.3, 1., d.y)); c += vec3(.55,.7,.85) * 2.2 * pow(max(0., dot(d, normalize(vec3(-.5,.75,.45)))), 18.); c += vec3(.35,.5,.6) * 1.3 * pow(max(0., dot(d, normalize(vec3(.8,.35,.3)))), 22.); c += vec3(.12,.5,.46) * .9 * pow(max(0., dot(d, normalize(vec3(.1,.35,-1.)))), 5.); gl_FragColor = vec4(c, 1.); }' });
  s.add(new THREE.Mesh(g, m)); const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .02).texture; p.dispose(); g.dispose(); m.dispose(); return t;
}
// 姿勢。手與腳寫目標位置（以腳下為原點），手肘與膝蓋由程式算
export const REST = { hx: 0, hy: 0, hz: 0, hyaw: 0, lean: 0, side: 0, twist: 0, nod: .1, look: 0, rx: -.3, ry: .84, rz: .16, dx: -.12, dy: -.72, dz: .68, re: 0, lx: .27, ly: .8, lz: .04, le: 0, lfx: .12, lfz: -.07, lfy: 0, lfa: .35, rfx: -.12, rfz: .08, rfy: 0, rfa: -.2, open: 0, wrap: 0, raise: 0 };
const KEYS = Object.keys(REST);
export const pose = o => ({ ...REST, ...o });

export function buildCaptain(o = {}) {
  seed = o.seed || 93; const env = o.env || null, echo = !!o.echo, plain = !!o.plain || echo, root = new THREE.Group(), world = new THREE.Group(), bones = {}, index = {}, list = BONES.map(([n, parent, x, y, z], i) => { const b = new THREE.Bone(); b.name = n; index[n] = i; bones[n] = b; const p = parent ? AT[parent] : V(); b.position.set(x - p.x, y - p.y, z - p.z); if (parent) bones[parent].add(b); return b; });
  root.add(bones.Hips); root.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(list), armor = new Soup(), soft = new Soup(); if (echo) buildEcho(armor, soft); else { buildArmor(armor, plain); buildSoft(soft, { sheaths: !plain, ...o }); }
  const armorMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: o.armorTint || '#ffffff', metalness: .72, roughness: .42, envMap: env, envMapIntensity: 1.25, side: THREE.DoubleSide }), softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, metalness: 0, envMap: env, envMapIntensity: .5, side: THREE.DoubleSide });
  // 分身：從花瓣聚成，再散成花瓣。gone 0 是完整，1 是散盡
  const gone = { value: 0 }, fade = m => { m.metalness = 0; m.roughness = .9; m.envMapIntensity = .3; m.emissive.set('#5d3543'); m.emissiveIntensity = .5; m.onBeforeCompile = q => { q.uniforms.uGone = gone; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGone; varying vec3 vRaw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaw = position; transformed += normal * uGone * uGone * .16;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGone; varying vec3 vRaw;').replace('#include <color_fragment>', '#include <color_fragment>\nif (fract(sin(dot(floor(vRaw * 55.), vec3(12.99, 78.2, 37.7))) * 43758.5) < uGone * 1.05) discard;'); }; };
  if (echo) { fade(armorMat); fade(softMat); } else armorMat.onBeforeCompile = q => {
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRaw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaw = position;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRaw; float hs(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float ns(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float grime = ns(vRaw * 26.) * .6 + ns(vRaw * 70.) * .4, nick = smoothstep(.84, .95, ns(vec3(vRaw.x * 90. + vRaw.y * 260., vRaw.y * 60. - vRaw.x * 40., vRaw.z * 90.))) * smoothstep(.45, .7, ns(vRaw * 11. + 4.)); diffuseColor.rgb *= mix(.5, 1.18, grime); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .32, .36), nick * .45);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (grime - .42) * .55 - nick * .12, .2, .95);');
  };
  // 裙子只有一層，背面畫成褪色的粉色內裡
  if (!echo) softMat.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(${dim(lin(COLOR.lining), plain ? .2 : .38).map(x => x.toFixed(4)).join(', ')});`); };
  const meshes = [armor.build(armorMat, skeleton, index), soft.build(softMat, skeleton, index)]; root.add(...meshes); const head = echo ? null : buildHead({ roots: !plain, ...o }); if (head) { head.material.envMap = env; head.material.envMapIntensity = .5; bones.Head.add(head); }
  // 劍掛在右手：劍尖朝手的 +z，劍面的寬朝手指
  const socket = new THREE.Group(); socket.name = 'socket_weapon_r'; socket.position.set(0, -.078, 0); socket.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0))); bones.RightHand.add(socket);
  const sword = echo ? buildRootSword() : plain ? buildPlainSword(env) : buildSword('dawnless', env); socket.add(sword.group);
  let wings = null, halo = null, roots = null, second = null;
  if (!plain) {
    wings = buildWings(env); bones.Chest.add(wings.feathers, wings.twigs); halo = buildHalo(); halo.renderOrder = -1; root.add(halo); roots = buildRoots(env); world.add(roots.mesh);
    second = buildSword('dawnbearer', env); const g = second.group; bones.Hips.add(g); g.position.set(-.175, .945 - .93, .015); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().multiplyMatrices(RX(.32), RZ(-.1)).multiply(RY(PI / 2)).multiply(RZ(PI))); g.translateY(-.32);      // 負曉：始終在鞘裡，鞘口離護手約 20 cm
  }
  const now = { ...REST }, S = { t: 0, walk: 0, vx: 0, vz: 0, px: 0, pz: 0, sway: 0, swayV: 0, hair: 0, hairV: 0, lit: 1, len: .45, first: true };
  const Q = () => new THREE.Quaternion(), E = new THREE.Euler(), qe = (q, x, y, z) => q.setFromEuler(E.set(x, y, z, 'YXZ')), qH = Q(), qS = Q(), qC = Q(), qN = Q(), q1 = Q(), q2 = Q(), q3 = Q(), pH = V(), pS = V(), pC = V(), tmp = V(), a1 = V(), a2 = V(), a3 = V(), bx = V(), by = V(), bz = V(), mm = new THREE.Matrix4();
  const basis = (q, y, hinge) => { by.copy(y).negate(); bx.copy(hinge).addScaledVector(by, -hinge.dot(by)).normalize(); bz.crossVectors(bx, by); return q.setFromRotationMatrix(mm.makeBasis(bx, by, bz)); };
  // 兩段骨頭的反向運動學：回傳關節位置，並填好上下兩段的方向
  const ik = (from, to, A, B, poleDir, upQ, loQ, flip) => { const n = a1.subVectors(to, from), D = clamp(n.length(), .12, A + B - .002); n.normalize(); const c = (A * A + D * D - B * B) / (2 * A * D), s = sqrt(max(0, 1 - c * c)), side = a2.copy(poleDir).addScaledVector(n, -poleDir.dot(n)); if (side.lengthSq() < 1e-6) side.set(0, 0, 1); side.normalize(); const mid = a3.copy(from).addScaledVector(n, A * c).addScaledVector(side, A * s), hinge = tmp.crossVectors(n, side).multiplyScalar(flip), u = mid.clone().sub(from).normalize(), end = from.clone().addScaledVector(n, D), l = end.sub(mid).normalize(), h = hinge.clone(); basis(upQ, u, h); basis(loQ, l, h); return { mid: mid.clone(), low: l, h }; };
  const local = (bone, parentQ, q) => bone.quaternion.copy(q1.copy(parentQ).invert().multiply(q));

  const api = { root, world, bones, sword, second, halo, wings, roots, meshes, head, socket, armorMat, softMat, gone, now, S,
    pose(to, rate = 12, dt = 1 / 60) { const k = S.first ? 1 : 1 - exp(-rate * dt); for (const n of KEYS) now[n] += (to[n] - now[n]) * k; S.first = false; },
    reset() { S.first = true; roots?.reset(); S.px = root.position.x; S.pz = root.position.z; },
    // phase 1–4：光幕長度、主根數、翼；lit：光環與劍的亮度（轉暗時約 .2）
    update(dt, { phase = 1, lit = 1, flash = 0, wingGlow = 0, aura = 1, pulse = 1 } = {}) {
      const P = now; S.t += dt; const t = S.t, br = sin(t * 1.4) * .004;
      // 速度 → 走路與布料的擺動
      const f = root.rotation.y, dx = root.position.x - S.px, dz = root.position.z - S.pz, h = max(dt, .001); S.px = root.position.x; S.pz = root.position.z; const fx = (dx * cos(f) - dz * sin(f)) / h, fz = (dx * sin(f) + dz * cos(f)) / h, ks = 1 - exp(-dt * 10); S.vx += (clamp(fx, -9, 9) - S.vx) * ks; S.vz += (clamp(fz, -9, 9) - S.vz) * ks; const v = hypot(S.vx, S.vz), go = clamp(v / 2.5); S.walk += min(v, 5) * dt * 2.3;
      const st = (ph, key) => { const c = cos(S.walk + ph), s = sin(S.walk + ph), L = .26 * go; return [P[key + 'x'] * (1 - .35 * go) + (v > .01 ? S.vx / v : 0) * s * L, P[key + 'y'] + max(0, c) * .1 * go, P[key + 'z'] * (1 - .6 * go) + (v > .01 ? S.vz / v : 0) * s * L, P[key + 'a'] * (1 - .5 * go)]; }, lf = st(0, 'lf'), rf = st(PI, 'rf');
      qe(qH, P.lean * .25, P.hyaw, P.side * .3); qe(q2, P.lean * .35, P.twist * .4, P.side * .3); bones.Spine.quaternion.copy(q2); qS.copy(qH).multiply(q2); qe(q2, P.lean * .4, P.twist * .6, P.side * .4); bones.Chest.quaternion.copy(q2); qC.copy(qS).multiply(q2);
      // 髖部高度：站得越開蹲得越低，腳才踩得到地
      pH.set(P.hx, .93 + P.hy + br - abs(sin(S.walk)) * .015 * go, P.hz); for (const [g, s] of [[lf, 1], [rf, -1]]) { tmp.set(s * .09, -.045, 0).applyQuaternion(qH); const d = hypot(g[0] - pH.x - tmp.x, g[2] - pH.z - tmp.z); pH.y = min(pH.y, sqrt(max(.04, .785 * .785 - d * d)) + .085 + g[1] - tmp.y); }
      bones.Hips.position.copy(pH); bones.Hips.quaternion.copy(qH); pS.set(0, .09, 0).applyQuaternion(qH).add(pH); pC.set(0, .18, 0).applyQuaternion(qS).add(pS);
      qe(q2, -P.lean * .35 + P.nod * .4, -P.twist * .4 - P.hyaw * .4 + P.look * .4, -P.side * .4); bones.Neck.quaternion.copy(q2); qe(q2, -P.lean * .4 + P.nod * .6, -P.twist * .45 - P.hyaw * .45 + P.look * .6, -P.side * .45); bones.Head.quaternion.copy(q2);
      // 腿
      for (const [g, n, s] of [[lf, 'Left', 1], [rf, 'Right', -1]]) { const hip = V(s * .09, -.045, 0).applyQuaternion(qH).add(pH), an = V(g[0], .085 + g[1], g[2]), r = ik(hip, an, .41, .39, V(sin(g[3]) * .8 + s * .12, .1, cos(g[3])), q2, q3, -1); local(bones[n + 'UpLeg'], qH, q2); local(bones[n + 'Leg'], q2.clone(), q3); qe(q2, g[1] * 2.5, g[3], 0); local(bones[n + 'Foot'], q3, q2); }
      // 手
      for (const [n, s] of SIDES) { const R = s < 0, sh = V(s * .178, .185, -.005).applyQuaternion(qC).add(pC), to = R ? V(P.rx, P.ry + br, P.rz) : V(P.lx, P.ly + br, P.lz), e = R ? P.re : P.le, r = ik(sh, to, .265, .25, V(s * (.75 + e), -.55, -.6), q2, q3, 1); local(bones[n + 'Arm'], qC, q2); local(bones[n + 'ForeArm'], q2.clone(), q3);
        if (R) { const z = V(P.dx, P.dy, P.dz).normalize(), y = r.low.clone().addScaledVector(z, -r.low.dot(z)); if (y.lengthSq() < .05) y.addScaledVector(r.h.clone().cross(z), .4); y.normalize().negate(); const x = V().crossVectors(y, z); q2.setFromRotationMatrix(mm.makeBasis(x, y, z)); local(bones[n + 'Hand'], q3, q2); } else bones[n + 'Hand'].quaternion.setFromEuler(E.set(-.12, 0, s * .06)); }
      // 裙襬與髮梢：慢半拍
      const spring = (k, kv, want, stiff, damp) => { S[kv] += ((want - S[k]) * stiff - S[kv] * damp) * min(dt, .03); S[k] += S[kv] * min(dt, .03); }; spring('sway', 'swayV', clamp(S.vz * .09, -.7, .7) + sin(t * .9) * .02, 60, 9); spring('hair', 'hairV', clamp(S.vz * .06, -.5, .5) + P.lean * .5 + sin(t * 1.1) * .03, 70, 9);
      bones.SkirtF.rotation.set(min(.25, S.sway) - P.lean * .1, 0, -S.vx * .02); bones.SkirtB.rotation.set(max(-.2, S.sway) - P.lean * .1, 0, -S.vx * .02); bones.HairTip.rotation.set(S.hair - P.nod * .4, 0, -S.vx * .02);
      if (plain) return;
      wings.layout(P.open, P.wrap, P.raise, t); wings.glow.value = [.16, .24, 1.2, 0][phase - 1] * lit + wingGlow; wings.feathers.visible = wings.twigs.visible = phase < 4; wings.twigs.material.emissiveIntensity = [.3, .42, .9, 0][phase - 1] * lit + wingGlow * .15;
      // 光環：跟著頭的位置，但永遠直立
      root.updateMatrixWorld(true); bones.Head.getWorldPosition(tmp); root.worldToLocal(tmp); halo.position.set(tmp.x - .02 * P.side, tmp.y + .12, tmp.z - .2); halo.rotation.x = -P.lean * .12; const u = halo.material.uniforms; u.uT.value = t; u.uA.value = lit; S.len += ([.55, .95, 1.35, 0][phase - 1] * (.08 + .92 * lit) - S.len) * (1 - exp(-dt * 4)); u.uLen.value = max(.02, S.len); halo.visible = phase < 4 && lit > .01;
      const L = phase < 4 ? lit : 0; sword.blade.emissiveIntensity = .12 + 1.25 * L + flash * 3; sword.flow.value = t / 4 * .9; sword.aura.uniforms.uA.value = (L * .95 + flash * 1.6) * aura; sword.aura.uniforms.uT.value = t;
      roots.pulse.value = (.35 + .25 * pulse * sin(t * 1.4)) * lit; roots.update([V(0, -.09, -.11), V(.004, 0, -.115), V(-.004, .085, -.112)].map(p => bones.Chest.localToWorld(p)), root, [3, 2, 1, 0][phase - 1], dt, t);
    },
    triangles() { let n = 0; for (const g of [root, world]) g.traverse(m => { if (m.isMesh && m.visible) n += (m.geometry.index ? (m.geometry.drawRange.count === Infinity ? m.geometry.index.count : min(m.geometry.index.count, m.geometry.drawRange.count)) : m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); }); return Math.round(n); },
    dispose() { for (const g of [root, world]) g.traverse(m => { m.geometry?.dispose(); if (m.material) { for (const k in m.material) m.material[k]?.isTexture && m.material[k] !== env && m.material[k].dispose(); m.material.dispose(); } }); } };
  return api;
}
