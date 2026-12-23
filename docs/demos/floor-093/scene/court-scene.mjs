// 眠櫻庭：石庭、根壁與沉睡者、巨櫻、十二根鋼樁與鎖鏈、天空。全部由程式產生。
// 設定出處：floors/floor-093/boss.md 第 3、5 節，README.md 第 1 節。北方是 -z。
// 天空本身由全塔共用天空負責（sky/floor-093.json）。這裡只畫近處看得清的發光細線（README §7）：
// 第一、二條血垂下；第三條血她把線一條條收回；花落之後線墜下。霧色與晨光的轉變也在這裡算。
import * as THREE from 'three';
const { sin, cos, PI, min, max, abs, pow, exp, hypot, atan2 } = Math, V3 = THREE.Vector3, V = (x, y, z) => new V3(x, y, z);
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, k) => a + (b - a) * k, smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
export const TRUNK = { x: 0, z: -42, r: 4.6 };
export const NIGHT = { sky: '#0b131f', fog: '#101c2b' }, DAWN = { sky: '#8f9fb8', fog: '#b9a9ae' };

function merge(list) {                                                       // 同一種材質合成一個網格，少畫幾次
  const P = [], N = [], T = [], C = [], I = []; let o = 0;
  for (const { g, m, c } of list) {
    if (m) g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, k = c && new THREE.Color(c);
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); T.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); if (k) C.push(k.r, k.g, k.b); }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o); else for (let i = 0; i < p.count; i++) I.push(i + o);
    o += p.count; g.dispose();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  if (C.length) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? V(s, s, s) : s);
// 樹根與樹枝：沿曲線走，粗細從 r0 變到 r1，表面有瘤
function limb(pts, r0, r1, seg = 22, sides = 6, seed = 0) {
  const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, seg, 1, sides, false), p = g.attributes.position, uv = g.attributes.uv, L = c.getLength();
  for (let i = 0, n = 0; i <= seg; i++) { const q = c.getPointAt(i / seg), r = mix(r0, r1, pow(i / seg, .8)); for (let j = 0; j <= sides; j++, n++) { const a = j / sides * PI * 2, k = r * (1 + .16 * sin(a * 2 + i * .7 + seed) + .1 * sin(a * 3 - i * 1.1 + seed * 2)); p.setXYZ(n, q.x + (p.getX(n) - q.x) * k, q.y + (p.getY(n) - q.y) * k, q.z + (p.getZ(n) - q.z) * k); uv.setXY(n, j / sides, i / seg * L / 4); } }
  g.computeVertexNormals(); return g;
}
function canvas(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

export function buildCourtyard({ scene, env, PILLARS, size = .9 }) {
  let seed = 9307; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + rnd() * (b - a);
  const put = (g, m, parent = scene) => { const o = new THREE.Mesh(g, m); parent.add(o); return o; };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .88, ...o });

  /* ---------- 石庭：同心石板，越靠外霜瓣積得越厚 ---------- */
  {
    const S = 2048, M = S / 2, PX = M / 36.6, slabs = [];
    for (let r = 1.1, n = 0; r < 36.6; r += r < 12 ? 1.55 : 1.9, n++) { const w = r < 12 ? 1.55 : 1.9, parts = max(6, Math.round(r * PI * 2 / 2.4)); for (let i = 0; i < parts; i++) { const a = (i + (n % 2) / 2) / parts * PI * 2; slabs.push([r, r + w, a, a + PI * 2 / parts, rnd(), rnd()]); } }
    slabs.push([.02, 1.1, 0, PI * 2, .6, .6]); const path = (g, [r0, r1, a, b], pad) => { g.beginPath(); g.arc(M, M, (r1 - pad) * PX, a + pad / r1, b - pad / r1); g.arc(M, M, (r0 + pad) * PX, b - pad / r0, a + pad / r0, true); g.closePath(); };
    const disc = (g, pad) => { g.beginPath(); g.arc(M, M, (1.1 - pad) * PX, 0, 7); };
    const cracks = Array.from({ length: 46 }, () => { const q = [[rr(0, S), rr(0, S)]]; let d = rr(0, 6.3); for (let i = 0; i < 12; i++) { d += rr(-.7, .7); q.push([q[i][0] + cos(d) * 13, q[i][1] + sin(d) * 13]); } return q; });
    const line = (g, q) => { g.beginPath(); q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
    const color = canvas(S, S, g => {
      g.fillStyle = '#1a222d'; g.fillRect(0, 0, S, S);
      for (const s of slabs) { const v = 46 + s[4] * 20; s[0] < 1 ? disc(g, .035) : path(g, s, .035); g.fillStyle = `rgb(${v | 0},${v + 8 | 0},${v + 17 | 0})`; g.fill(); }
      g.globalAlpha = .5; for (let i = 0; i < 2600; i++) { const v = rr(30, 90) | 0; g.fillStyle = `rgba(${v},${v + 8},${v + 18},.22)`; g.beginPath(); g.ellipse(rr(0, S), rr(0, S), rr(2, 16), rr(2, 12), rr(0, 3), 0, 7); g.fill(); } g.globalAlpha = 1;
      g.strokeStyle = 'rgba(14,20,28,.85)'; g.lineWidth = 1.6; for (const q of cracks) line(g, q);
      g.strokeStyle = 'rgba(120,150,170,.35)'; g.lineWidth = 3; for (const r of [26, 12]) { g.beginPath(); g.arc(M, M, r * PX, 0, 7); g.stroke(); }          // 26 m 是交戰區的界線
      for (let i = 0; i < 11000; i++) { const a = rr(0, PI * 2), k = pow(rnd(), .42), r = k * 36.4, t = rnd(); if (r < 20 && rnd() < .6) continue; g.fillStyle = t < .5 ? `rgba(196,158,174,${rr(.18, .6)})` : `rgba(206,218,230,${rr(.12, .42)})`; g.beginPath(); g.ellipse(M + cos(a) * r * PX, M + sin(a) * r * PX, rr(1, 3.4), rr(.7, 1.9), rr(0, 3), 0, 7); g.fill(); }
      const f = g.createRadialGradient(M, M, 25 * PX, M, M, 36.4 * PX); f.addColorStop(0, 'rgba(188,170,188,0)'); f.addColorStop(.7, 'rgba(188,170,188,.22)'); f.addColorStop(1, 'rgba(188,170,188,.6)'); g.fillStyle = f; g.fillRect(0, 0, S, S);
    });
    const bump = canvas(1024, 1024, g => { g.scale(.5, .5); g.fillStyle = '#222'; g.fillRect(0, 0, S, S); for (const s of slabs) { const v = 150 + s[5] * 70 | 0; s[0] < 1 ? disc(g, .05) : path(g, s, .05); g.fillStyle = `rgb(${v},${v},${v})`; g.fill(); } g.strokeStyle = '#333'; g.lineWidth = 4; for (const q of cracks) line(g, q); }, false);
    put(new THREE.CircleGeometry(36.6, 128).rotateX(-PI / 2), std('#ffffff', { map: color, bumpMap: bump, bumpScale: 2.2, roughness: .62, metalness: .12, envMap: env, envMapIntensity: .35 }));
  }

  /* ---------- 樹皮：縱向裂紋。縫裡透出積存的極光 ---------- */
  const veins = Array.from({ length: 15 }, (_, i) => { const q = []; let x = (i + rnd() * .7) / 15 * 512; for (let y = 0; y <= 1024; y += 24) { q.push([x, y]); x += rr(-6, 6) + sin(y * .013 + i * 2) * 3; } return { q, w: rr(1.2, 3.4), a: rnd() }; });
  const wrap = (g, f) => { for (const d of [-512, 0, 512]) { g.save(); g.translate(d, 0); f(); g.restore(); } };
  const bark = canvas(512, 1024, g => { g.fillStyle = '#4a4650'; g.fillRect(0, 0, 512, 1024); for (let i = 0; i < 900; i++) { const v = rr(38, 104) | 0; g.strokeStyle = `rgba(${v},${v - 3},${v + 5},.5)`; g.lineWidth = rr(1, 6); const x = rr(0, 512), y = rr(0, 1024), h = rr(20, 130); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + rr(-9, 9), y + h * .3, x + rr(-9, 9), y + h * .7, x + rr(-7, 7), y + h); g.stroke(); } wrap(g, () => { g.strokeStyle = 'rgba(8,9,13,.9)'; for (const { q, w } of veins) { g.lineWidth = w * 3.4; g.beginPath(); q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } }); });
  const glow = canvas(512, 1024, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 1024); wrap(g, () => { for (const [k, b] of [[6, .12], [2.4, .3], [.7, 1]]) for (const { q, w, a } of veins) { if (a < .35) continue; g.strokeStyle = `rgba(112,226,205,${b * a})`; g.lineWidth = w * k; for (let i = 1; i < q.length; i++) { if (sin(i * .55 + a * 40) < -.15) continue; g.beginPath(); g.moveTo(...q[i - 1]); g.lineTo(...q[i]); g.stroke(); } } }); });
  const wood = std('#77717f', { map: bark, bumpMap: bark, bumpScale: 3, emissive: '#8ff0dc', emissiveMap: glow, emissiveIntensity: .8 }), root = std('#a59cab', { map: bark, bumpMap: bark, bumpScale: 2, emissive: '#8ff0dc', emissiveMap: glow, emissiveIntensity: .28 });

  /* ---------- 巨櫻 ---------- */
  const tips = [];
  {
    const nu = 72, nv = 46, g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, uv = g.attributes.uv; let n = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, n++) {
      const v = pow(j / nv, 1.35), y = v * 27 - .4, a = i / nu * PI * 2, flare = exp(-max(0, y) / 2.6), tw = a + y * .045, rib = .5 + .5 * sin(tw * 6 + sin(tw * 2) * 1.3), top = smooth((y - 17) / 10);
      const r = (TRUNK.r - y * .075 + flare * (1.1 + 3.4 * pow(rib, 2))) * (1 + .1 * (rib - .5) + .05 * sin(tw * 13 + y * .3)) * (1 + top * .25);
      p.setXYZ(n, TRUNK.x + sin(a) * r + sin(y * .13) * 1.1, y, TRUNK.z + cos(a) * r + sin(y * .1) * 1.6); uv.setXY(n, i / nu * 6, y / 11);
    }
    g.computeVertexNormals(); const list = [{ g }];
    for (let i = 0; i < 13; i++) {                                              // 主枝往庭院上方展開，末端下垂
      const a = (i / 12 - .5) * 3.9 + rr(-.1, .1), y = rr(15, 25), L = rr(17, 29), up = rr(3, 8), dx = sin(a), dz = cos(a), q = [V(TRUNK.x + dx * 2, y - 1, TRUNK.z + dz * 2), V(TRUNK.x + dx * L * .3, y + up * .7, TRUNK.z + dz * L * .3), V(TRUNK.x + dx * L * .68 + rr(-2, 2), y + up, TRUNK.z + dz * L * .68), V(TRUNK.x + dx * L, y + up * .35, TRUNK.z + dz * L)];
      list.push({ g: limb(q, rr(.9, 1.5), .22, 20, 8, i) }); const c = new THREE.CatmullRomCurve3(q);
      for (let k = 0; k < 7; k++) { const s = c.getPointAt(rr(.35, 1)), b = a + rr(-1.5, 1.5), l = rr(3, 8), e = V(s.x + sin(b) * l, s.y + rr(-1, 2.5), s.z + cos(b) * l); list.push({ g: limb([s, s.clone().lerp(e, .5).add(V(0, rr(.5, 1.6), 0)), e], .24, .07, 8, 5, k) }); tips.push(e, s.clone().lerp(e, .55)); }
      tips.push(q[3], q[2]);
    }
    for (let i = 0; i < 16; i++) { const a = (i / 15 - .5) * 2.7 + rr(-.08, .08), L = rr(8, 15), dx = sin(a), dz = cos(a), s = V(TRUNK.x + dx * 5, rr(.8, 2), TRUNK.z + dz * 5); const e = V(TRUNK.x + dx * L + rr(-2, 2), -.3, TRUNK.z + dz * L); const far = hypot(e.x, e.z); if (far < 34.2) { e.x *= 34.2 / far; e.z *= 34.2 / far; } list.push({ g: limb([s, s.clone().lerp(e, .45).setY(rr(.5, 1.1)), e], rr(.6, 1.1), .16, 14, 7, i) }); }   // 板根，停在交戰範圍外
    put(merge(list), wood).name = 'sleeping-tree';
  }

  /* ---------- 花：成簇的花瓣貼片，垂枝越往下越稀 ---------- */
  const bloomMap = canvas(256, 256, g => { const lump = Array.from({ length: 9 }, () => [rr(62, 194), rr(62, 194), rr(22, 50)]); for (let i = 0; i < 230; i++) { const l = lump[i % 9], a = rr(0, 6.3), r = pow(rnd(), .7) * l[2], t = clamp(rnd() * .7 + .3 - (l[1] - 128) / 300); g.save(); g.translate(l[0] + cos(a) * r, l[1] + sin(a) * r); g.rotate(rr(0, 6.3)); g.fillStyle = `rgb(${mix(148, 240, t) | 0},${mix(96, 190, t) | 0},${mix(120, 208, t) | 0})`; for (let k = 0; k < 5; k++) { g.rotate(PI * 2 / 5); g.beginPath(); g.ellipse(0, -4.6, 3, 5, 0, 0, 7); g.fill(); } g.restore(); } });
  const bloomMat = new THREE.MeshStandardMaterial({ map: bloomMap, alphaTest: .5, side: THREE.DoubleSide, roughness: 1, emissive: '#c98aa2', emissiveMap: bloomMap, emissiveIntensity: .3 });
  const card = merge([{ g: new THREE.PlaneGeometry(1, 1) }, { g: new THREE.PlaneGeometry(1, 1).rotateY(PI / 2) }]), spots = [];
  for (const t of tips) { for (let i = 0; i < 7; i++) spots.push([t.x + rr(-2.4, 2.4), t.y + rr(-1, 1.6), t.z + rr(-2.4, 2.4), rr(1.8, 3.4)]); for (let k = 0; k < 3; k++) { const x = t.x + rr(-1.8, 1.8), z = t.z + rr(-1.8, 1.8), L = min(t.y - 6.5, rr(4, 13)); for (let y = 0; y < L; y += .62) spots.push([x + sin(y * .7 + k) * .25, t.y - y, z + cos(y * .6) * .25, mix(1.35, .6, y / L) * rr(.8, 1.2)]); } }
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }                      // 打散順序，花落時才會平均變少
  { const n = card.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, .8, .6); }                          // 法線一律朝上，花簇才不會一片亮一片暗
  const bloom = new THREE.InstancedMesh(card, bloomMat, spots.length); spots.forEach(([x, y, z, s], i) => bloom.setMatrixAt(i, at(x, y, z, rr(-.35, .35), rr(0, 3), rr(0, 6.3), s))); bloom.frustumCulled = false; scene.add(bloom);

  /* ---------- 根壁與沉睡者 ---------- */
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, emissive: '#1b3f3c', emissiveIntensity: .5 });
  {
    // 根壁外的遠景地面：從根壁底下往外緩升，1.8 km 外高約 40 m，遠處全被霧吞沒。
    // 擋住低於地平線的視線：高機位越過根壁往外看時，才不會看到天幕外緣以外、跟塔鐘走的露天天空（日本白天時是藍天）
    const R0 = 38, R1 = 1800, g = new THREE.RingGeometry(R0, R1, 96, 12).rotateX(-PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, .3 + 40 * (Math.hypot(p.getX(i), p.getZ(i)) - R0) / (R1 - R0));
    put(g, new THREE.MeshBasicMaterial({ color: '#0a121c' })).name = 'distant-land';
  }
  const W = 37.2, away = (a, b) => abs(atan2(sin(a - b), cos(a - b))), sleepers = [];
  {
    const list = [], back = std('#cfc4d8', { map: bark, bumpMap: bark, bumpScale: 2 }), wall = put(new THREE.CylinderGeometry(39.2, 38.6, 4.6, 96, 1, true).scale(-1, 1, 1), back), P = (a, y, r) => V(sin(a) * r, y, cos(a) * r); wall.position.y = 1.9; { const u = wall.geometry.attributes.uv, p = wall.geometry.attributes.position, n = wall.geometry.attributes.normal; for (let i = 0; i < u.count; i++) { n.setXYZ(i, -n.getX(i), 0, -n.getZ(i)); u.setXY(i, u.getX(i) * 29, u.getY(i) * .5); if (p.getY(i) > 0) p.setY(i, p.getY(i) + sin(i * 2.1) * .5 + sin(i * .7) * .6); } } put(new THREE.RingGeometry(36.4, 39.4, 96).rotateX(-PI / 2), std('#2b2931', { roughness: 1 })).position.y = -.03;
    for (let i = 0; i < 15; i++) { const a = .36 + i / 14 * (PI * 2 - .72); if (away(a, PI) > .3) sleepers.push(a + rr(-.03, .03)); }
    for (let i = 0; i < 150; i++) {
      const a = rr(.12, PI * 2 - .12), low = sleepers.some(s => away(a, s) < .035), da = rr(.06, .34) * (rnd() < .5 ? 1 : -1), h = (rnd() < .16 ? rr(4.6, 7.4) : rr(2.2, 4.7)), r = W + rr(.1, 1.6) + (low ? .9 : 0), th = rr(.16, .55);
      if (away(a + da, 0) < .11 || (a + da) * a < 0 || a + da > PI * 2 - .1) continue;
      list.push({ g: limb([P(a, -.4, r), P(a + da * .12, h * .5, r + rr(-.4, .3)), P(a + da * .45, h, r + rr(-.2, .6)), P(a + da * .85, h * rr(.35, .8), r + rr(-.3, .4)), P(a + da, rnd() < .6 ? -.3 : h * .6, r + .2)], th, th * .45, 16, 6, i) });
    }
    put(merge(list), root);
    // 沉睡者：坐著靠在根壁裡，閉著眼，每個人都繫著一束光
    const who = [], bind = [], lines = [], halo = [], tone = ['#4b5468', '#5a4a52', '#475a56', '#5d5646', '#4a4a5e'], hair = ['#2c2a33', '#57463a', '#8a8078', '#3b3038'];
    sleepers.forEach((a, i) => {
      const s = rr(.9, 1.05), m = new THREE.Matrix4().makeRotationY(a + PI).setPosition(sin(a) * (W - .42), 0, cos(a) * (W - .42)), q = (g, x, y, z, rx, rz, c, k = 1) => who.push({ g, c, m: m.clone().multiply(at(x * s, y * s, z * s, rx, 0, rz, k)) }), tilt = rr(-.3, .3), c = tone[i % 5];
      // 披著毯子坐著，頭垂向一側；細根橫過膝上，把人扣在根壁裡
      const skin = '#c9b4ac', h = tilt * .5, wrap = new THREE.LatheGeometry([[.02, .95], [.09, .93], [.19, .85], [.235, .7], [.25, .5], [.3, .28], [.36, .08], [.37, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 14); { const p = wrap.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k), f = atan2(p.getX(k), p.getZ(k)), w = 1 + .05 * sin(f * 7 + i) * (1 - y); p.setX(k, p.getX(k) * w * 1.08); p.setZ(k, p.getZ(k) * w * (cos(f) > 0 ? 1 + cos(f) * (.95 * smooth((.62 - y) / .3)) : .75)); } wrap.computeVertexNormals(); }
      q(wrap, 0, 0, 0, 0, 0, c); for (const d of [-1, 1]) q(new THREE.SphereGeometry(.12, 8, 6), d * .13, .46, .34, 0, 0, c, V(1, .75, 1.25));
      q(new THREE.CylinderGeometry(.045, .055, .14, 7), h * .1, .97, .02, .2, -h, skin); q(new THREE.SphereGeometry(.1, 12, 10), h * .26, 1.085, .075, .38, -h, skin, V(.92, 1.2, 1)); q(new THREE.SphereGeometry(.115, 12, 8, 0, PI * 2, 0, 1.6), h * .28, 1.105, .045, -.12, -h, hair[i % 4], V(1, 1.12, 1.05)); q(new THREE.SphereGeometry(.108, 10, 7), h * .24, 1.06, .005, 0, -h, hair[i % 4], V(1, 1.2, .8));
      for (const [y, z] of [[.5, .5], [.26, .72]]) { const g = limb([V(-.75, y - .35, -.1), V(-.36, y, z * .7), V(.05, y + .05, z), V(.4, y - .02, z * .7), V(.8, y - .4, -.15)], .05, .028, 12, 5, i + y); bind.push({ g, m: m.clone() }); }
      const x = sin(a) * (W - .5), z = cos(a) * (W - .5), top = P(a + rr(-.02, .02), rr(6, 9), W + 1.2), from = V(x, .75, z); halo.push(x, .8, z);
      lines.push({ g: new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, from.clone().lerp(top, .5).setY(2.2), top), 10, .014, 4) });
    });
    put(merge(who), cloth); put(merge(bind), root);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(halo, 3)); sleepers.halo = g; sleepers.lines = merge(lines);
  }
  const uA = { value: 1 }, uT = { value: 0 }, uPx = { value: 1000 }, add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  put(sleepers.lines, new THREE.ShaderMaterial({ ...add, uniforms: { uA, uT }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA, uT; varying vec2 vUv; void main(){ float p = pow(.5 + .5 * sin(vUv.x * 9. - uT * 1.1), 6.); gl_FragColor = vec4(vec3(.36, .86, .76) * (.5 + p) * uA * smoothstep(1., .6, vUv.x), 1.); }' }));
  const dots = new THREE.Points(sleepers.halo, new THREE.ShaderMaterial({ ...add, uniforms: { uA, uT, uPx }, vertexShader: 'uniform float uPx; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = uPx * 2.6 / -p.z; }', fragmentShader: 'uniform float uA, uT; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.2, .55, .5) * pow(max(0., 1. - d), 2.6) * .75 * uA, 1.); }' })); scene.add(dots);

  /* ---------- 庭門：全員入場後關上 ---------- */
  const steel = std('#39424f', { roughness: .5, metalness: .75, envMap: env, envMapIntensity: .9 });
  {
    const l = [], box = (w, h, d, x, y, z, rz = 0) => l.push({ g: new THREE.BoxGeometry(w, h, d), m: at(x, y, z, 0, 0, rz) }), z = 36.9;
    for (const s of [-1, 1]) { box(1.3, 8.2, 1.5, s * 3.9, 4, z); box(1.7, .5, 1.9, s * 3.9, 8.2, z); box(1.8, .8, 2, s * 3.9, .4, z); box(3.15, 6.6, .3, s * 1.62, 3.3, z + .1); for (let i = 0; i < 4; i++) box(.16, 6.6, .22, s * (.35 + i * .84), 3.3, z - .14); for (const y of [.7, 3.2, 5.9]) box(3.15, .34, .26, s * 1.62, y, z - .18); }
    box(8.6, 1, 1.3, 0, 7.2, z); put(merge(l), steel);
  }

  /* ---------- 鋼樁：把主根釘進地裡的黑鋼樁。樁頂晶體顯示有幾個人花眠 ---------- */
  const gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.36).scale(1, 1.5, 1), new THREE.MeshBasicMaterial(), PILLARS.length), posts = [], H = 8;
  {
    const l = [], w = size, box = (a, h, d, x, y, z, ry = 0) => l.push({ g: new THREE.BoxGeometry(a, h, d), m: at(x, y, z, 0, ry) });
    const shaft = new THREE.CylinderGeometry(w * .46, w * .6, H, 8, 6); { const p = shaft.attributes.position; for (let i = 0; i < p.count; i++) { const a = atan2(p.getX(i), p.getZ(i)), k = 1 - .1 * abs(sin(a * 4)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } shaft.computeVertexNormals(); } l.push({ g: shaft, m: at(0, H / 2, 0) });
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; box(.16, H - .6, .2, sin(a) * w * .54, H / 2, cos(a) * w * .54, a); }
    for (const [y, r, h] of [[.22, .86, .46], [2.6, .64, .2], [5.2, .6, .2], [7.2, .72, .42], [H, .62, .24]]) l.push({ g: new THREE.CylinderGeometry(w * r, w * (r + .05), h, 8), m: at(0, y, 0, 0, PI / 8) });
    for (let i = 0; i < 4; i++) l.push({ g: new THREE.ConeGeometry(.09, .95, 4), m: at(sin(i * PI / 2 + .78) * .4, H + .42, cos(i * PI / 2 + .78) * .4, cos(i * PI / 2 + .78) * .2, 0, -sin(i * PI / 2 + .78) * .2) });    // 托住晶體的四支爪
    const g = merge(l), grip = []; for (const p of PILLARS) { const o = put(g, steel); o.position.set(p.x, 0, p.z); o.rotation.y = atan2(p.x, p.z); o.name = 'pillar-' + String(posts.length + 1).padStart(2, '0'); posts.push(o); for (let i = 0; i < 3; i++) { const a = rnd() * 6.3; grip.push({ g: limb([V(p.x + sin(a) * 1.7, -.2, p.z + cos(a) * 1.7), V(p.x + sin(a + .9) * .75, rr(.4, .8), p.z + cos(a + .9) * .75), V(p.x + sin(a + 2.6) * .64, rr(1.1, 2.2), p.z + cos(a + 2.6) * .64), V(p.x + sin(a + 4) * .58, rr(2, 3.4), p.z + cos(a + 4) * .58)], .15, .05, 14, 5, i) }); } }
    put(merge(grip), root);
    PILLARS.forEach((p, i) => { gems.setMatrixAt(i, at(p.x, H + .85, p.z)); gems.setColorAt(i, new THREE.Color('#2b3a46')); }); gems.frustumCulled = false; scene.add(gems);
  }

  /* ---------- 鎖鏈：由樁連向主幹，中段微微下垂 ---------- */
  {
    const M = [], step = .62; for (const p of PILLARS) {
      const a = V(p.x, 7.2, p.z), d = hypot(TRUNK.x - p.x, TRUNK.z - p.z), b = V(mix(p.x, TRUNK.x, 1 - 4 / d), rr(10, 15), mix(p.z, TRUNK.z, 1 - 4 / d)), sag = min(1.5, a.distanceTo(b) * .035), n = Math.round(a.distanceTo(b) / step), P = k => a.clone().lerp(b, k).add(V(0, -sag * 4 * k * (1 - k), 0)), q = new THREE.Quaternion(), r = new THREE.Quaternion();
      for (let i = 0; i < n; i++) { const c = P((i + .5) / n), t = P((i + 1) / n).sub(P(i / n)).normalize(); q.setFromUnitVectors(V(0, 1, 0), t); r.setFromAxisAngle(V(0, 1, 0), i % 2 * PI / 2 + .3); M.push(new THREE.Matrix4().compose(c, q.clone().multiply(r), V(1, 1, 1))); }
    }
    const o = new THREE.InstancedMesh(new THREE.TorusGeometry(.2, .064, 4, 8).scale(1, 2, 1), steel, M.length); M.forEach((m, i) => o.setMatrixAt(i, m)); o.frustumCulled = false; o.name = 'chains'; scene.add(o);   // 12 條合成一個網格，所以只有一個名稱
  }

  /* ---------- 近處的發光細線：從天幕垂下。疊加在共用天空上，只畫線本身 ---------- */
  const U = { uT, uGather: { value: 0 }, uFall: { value: 0 }, uDawn: { value: 0 }, uCalm: { value: 1 }, uSky: { value: new THREE.Color(NIGHT.sky) }, uFogC: { value: new THREE.Color(NIGHT.fog) } };
  const dome = put(new THREE.SphereGeometry(110, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`
    uniform float uT, uGather, uFall, uDawn, uCalm; uniform vec3 uSky, uFogC; varying vec3 vD;
    float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
    float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1(i), h1(i + 1.), f); }
    vec3 threads(float az, float el, float N, float s) {                                       // 一圈 N 條細線，成簾幕狀聚在一起
      float w = az + .02 * sin(az * 6. + uT * .11 + s) + .012 * sin(el * 9. - uT * .23 + s * 2.), x = w / 6.28318 * N, id = mod(floor(x), N), f = fract(x) - .5, h = h1(id + s * 91.), g = h1(id * 1.7 + s * 13.);
      float clump = smoothstep(.42, .72, n1(w * 3.1 + s * 7.3 + 20.)), take = smoothstep(g * .78, g * .78 + .2, uGather), drop = smoothstep(g * .5, g * .5 + .5, uFall);
      float bottom = .045 + .13 * h * h + .05 * n1(w * 2. + s) + take * 1.7, top = mix(2.2, -.2, drop * drop);
      float wide = fwidth(x), line = smoothstep(.05 + wide, .01, abs(f)) * 1.1 + exp(-abs(f) * 8.) * .07;
      float body = smoothstep(bottom, bottom + .012, el) * exp(-max(0., el - bottom) * 2.3) * step(el, top), tip = exp(-abs(el - bottom) * 90.) * 1.4 * step(el, top);
      vec3 c = mix(vec3(.16, .78, .62), vec3(.46, .34, .82), smoothstep(bottom, bottom + .55, el));
      return c * line * (body + tip) * clump * (.35 + .65 * h) * (.8 + .2 * sin(uT * .5 + id));
    }
    void main() {
      vec3 d = normalize(vD); float el = asin(clamp(d.y, -1., 1.)), az = atan(d.x, -d.z), lit = (1. - uGather) * (1. - uFall);
      vec3 c = (threads(az, el, 420., 1.) * .8 + threads(az, el, 230., 2.) * 1.2) * (1. - .25 * uDawn) * uCalm;
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); dome.renderOrder = -1; dome.name = 'sky-threads';                     // 透明物件裡最先畫：疊在共用天空上，再被花瓣與特效蓋過
   dome.frustumCulled = false;

  /* ---------- 收光：細線從天上織進雙翼 ---------- */
  const N = 46, sg = new THREE.InstancedBufferGeometry(), sp = []; for (let i = 0; i <= 18; i++) sp.push(0, i / 18, -1, 0, i / 18, 1); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); { const ix = []; for (let i = 0; i < 18; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); sg.setIndex(ix); } sg.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: N * 4 }, rnd)), 4)); sg.instanceCount = N;
  const uTo = { value: V(0, 1.4, 0) }, uK = { value: 0 }, stream = put(sg, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { uTo, uK, uT }, vertexShader: /* glsl */`
    attribute vec4 aR; uniform vec3 uTo; uniform float uK, uT; varying float vA, vX;
    vec3 P(float k){ float a = aR.x * 6.283, r = 22. + aR.y * 26.; vec3 s = uTo + vec3(sin(a) * r, 24. + aR.z * 16., cos(a) * r), e = uTo + vec3(sin(a) * .7, .1 + aR.w * .5, cos(a) * .7); vec3 m = mix(s, e, .62) + vec3(sin(a + 1.6), 0., cos(a + 1.6)) * 5. * (aR.w - .5); m.y = e.y + 3.5 + aR.z * 5.; return mix(mix(s, m, k), mix(m, e, k), k); }
    void main(){ float k = position.y, t = uK * 1.7 - aR.x * .7; vec3 p = P(k), q = P(min(1., k + .03)) - P(max(0., k - .03)), n = normalize(cross(q, p - cameraPosition)); vX = position.z; vA = smoothstep(0., .12, t) * smoothstep(t * 1.25 - .5, t * 1.25 - .1, k) * step(k, t * 1.8) * smoothstep(1., .8, t);
      gl_Position = projectionMatrix * viewMatrix * vec4(p + n * position.z * (.018 - .009 * k), 1.); }`, fragmentShader: 'varying float vA, vX; void main(){ gl_FragColor = vec4(vec3(.36, .95, .8) * vA * (1. - vX * vX), 1.); }' })); stream.frustumCulled = false; stream.visible = false; stream.renderOrder = 2;

  const on = new THREE.Color('#8ff2e2'), offC = new THREE.Color('#2b3a46'), col = new THREE.Color(), nightF = new THREE.Color(NIGHT.fog), dawnF = new THREE.Color(DAWN.fog), nightS = new THREE.Color(NIGHT.sky), dawnS = new THREE.Color(DAWN.sky), tmp = V(0, 0, 0), step = (u, to, rate) => { u.value = to > u.value ? min(to, u.value + rate) : max(to, u.value - rate * 6); };
  const total = spots.length;
  return {
    scene, total, U, posts, fog: U.uFogC.value, sky: U.uSky.value,
    get dawn() { return U.uDawn.value; }, get dark() { return U.uGather.value * (1 - U.uDawn.value); },
    reset() { U.uGather.value = U.uFall.value = U.uDawn.value = uK.value = 0; },
    update(dt, { clock, camera, asleep = 0, gather = false, freed = false, boss, px = 1 }) {
      uT.value = clock; uPx.value = innerHeight * px; dome.position.copy(camera.position); step(U.uGather, gather ? 1 : 0, dt / 2.9); step(U.uFall, freed ? 1 : 0, dt / 2.6); step(U.uDawn, freed ? 1 : 0, dt / 5);
      uK.value = gather && !freed ? min(1, uK.value + dt / 2.9) : 0; stream.visible = uK.value > 0 && uK.value < 1; if (boss) uTo.value.set(boss.x, 1.35, boss.z);
      const w = smooth(U.uDawn.value); U.uFogC.value.copy(nightF).lerp(dawnF, w); U.uSky.value.copy(nightS).lerp(dawnS, w).multiplyScalar(1 - .45 * U.uGather.value * (1 - w));
      wood.emissiveIntensity = (.75 + .25 * sin(clock * .8)) * (gather ? 1.25 : 1) * (1 - smooth(U.uFall.value * 1.6)); root.emissiveIntensity = wood.emissiveIntensity * .36; uA.value = 1 - smooth(U.uFall.value * 1.4); cloth.emissiveIntensity = .5 * uA.value;
      bloom.count = Math.round(total * (1 - smooth(U.uDawn.value * 1.15)));
      for (let i = 0; i < posts.length; i++) { const o = posts[i]; o.visible = hypot(o.position.x - camera.position.x, o.position.z - camera.position.z) > 4.2; gems.getColorAt(i, col); gems.setColorAt(i, col.lerp(i < asleep ? on : offC, 1 - exp(-dt * 4))); } gems.instanceColor.needsUpdate = true;
    },
  };
}
