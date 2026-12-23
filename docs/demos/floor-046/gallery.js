// 第 46 層｜爬山廊：從無字殿台基兩側出發，先沿殿側走平，再貼著東西院牆往南爬高，接到臨池雙亭（東：照影亭 6 m；西：待晴亭 4 m）。
// 零件全部用 F046 套件：K02 柱、K07 廊頂、K12 勾欄；爬坡段用「沿坡剪切」的矩陣（柱子仍垂直、廊頂與欄杆順坡），底座是粉牆＋石級。
// 西廊的爬坡段平時是塌的（石級散落、無頂），世界旗標 sluice_schedule_kept 成立（霍廣修好）才完整。
import * as THREE from 'three';
import { HALL, PAV, GALLERY as Q, COURT } from './config.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildGallery({ root, G, instanced, stoneMat, rockMat, slabGeometry, rng, westRepaired }) {
  let plaster = null; G.K09.scene.traverse((o) => { if (o.isMesh && (!plaster || /plaster/i.test([].concat(o.material)[0].name || ''))) plaster = [].concat(o.material)[0]; });
  const baseMat = plaster.clone(); baseMat.vertexColors = false; baseMat.side = THREE.DoubleSide;
  const stone = stoneMat(0xb0aca1);
  for (const m of [baseMat, stone]) for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) if (m[k]) { m[k] = m[k].clone(); m[k].wrapS = m[k].wrapT = THREE.RepeatWrapping; m[k].repeat.set(1 / 2.2, 1 / 2.2); m[k].needsUpdate = true; }
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) if (baseMat[k]) baseMat[k].repeat.set(1 / 2.2, 1 / 6.4);   // 直向一張蓋滿整面，不出現橫接縫

  // 廊頂零件的簷檁底面高度（柱列在局部 z = ±1.8）→ 柱頂要頂到這裡
  G.K07.scene.updateMatrixWorld(true); let beamY = Infinity; const v = V(0, 0, 0);
  G.K07.scene.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (Math.abs(Math.abs(v.z) - 1.8) < 0.1) beamY = Math.min(beamY, v.y); } });
  const KZ = Q.colHalf / 1.8, KY = 0.8, roofY = Q.colH - beamY * KY;      // 廊頂橫向縮到柱列寬，坡度同比例收

  const roofs = [], rails = [], cols = [], boxes = [];
  // 一段廊：a → b（水平點＋樓面高），n 間；open = 不裝欄杆的那一側（1 = 前進方向左側，-1 = 右側，0 = 兩側都裝）
  const run = (a, b, n, { roof = true, firstCol = true, railSides = [1, -1] } = {}) => {
    const d = V(b.x - a.x, 0, b.z - a.z), L = d.length(); d.divideScalar(L); const s = V(d.z, 0, -d.x), slope = (b.y - a.y) / L, Lb = L / n;
    const basis = (c, len, kz, ky, over = 1) => new THREE.Matrix4().makeBasis(V(d.x, slope, d.z).multiplyScalar(len / 3.6 * over), V(0, ky, 0), V(-s.x, 0, -s.z).multiplyScalar(kz)).setPosition(c);
    for (let i = 0; i < n; i++) {
      const c = a.clone().lerp(b, (i + 0.5) / n);
      if (roof) roofs.push(basis(c.clone().add(V(0, roofY, 0)), Lb, KZ, KY, 1.01));
      for (const k of railSides) rails.push(basis(c.clone().addScaledVector(s, k * Q.colHalf).add(V(0, 0.02, 0)), Lb - 0.24, 1, 1));
    }
    if (roof) for (let i = firstCol ? 0 : 1; i <= n; i++) for (const k of [1, -1]) {
      const c = a.clone().lerp(b, i / n).addScaledVector(s, k * Q.colHalf); c.y -= 0.1;
      cols.push(new THREE.Matrix4().makeScale(0.86, (Q.colH + 0.1) / 3, 0.86).setPosition(c));
    }
    return { d, s, slope, L };
  };
  // 底座：側面輪廓（沿牆方向 × 高）往廊寬擠出；粉牆面、頂上另鋪石級
  const plinth = (z0, y0, z1, y1, z2, x) => {                             // z0→z1 平、z1→z2 爬高
    const sh = new THREE.Shape(); sh.moveTo(-z0, -0.05); sh.lineTo(-z2, -0.05); sh.lineTo(-z2, y1 - 0.12); sh.lineTo(-z1, y0 - 0.12); sh.lineTo(-z0, y0 - 0.12); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: Q.half * 2, bevelEnabled: false }); g.rotateY(Math.PI / 2);   // 形狀 x = -z → 世界 z；擠出 → 世界 x
    const m = new THREE.Mesh(g, baseMat); m.position.set(x - Q.half, 0, 0); m.castShadow = m.receiveShadow = true; m.name = 'gallery-base'; root.add(m);
  };
  const box = (x0, x1, y0, y1, z0, z1, mat = stone) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), uv = g.attributes.uv, dims = [[z1 - z0, y1 - y0], [z1 - z0, y1 - y0], [x1 - x0, z1 - z0], [x1 - x0, z1 - z0], [x1 - x0, y1 - y0], [x1 - x0, y1 - y0]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, uv.getX(f * 4 + k) * dims[f][0], uv.getY(f * 4 + k) * dims[f][1]);
    const m = new THREE.Mesh(g, mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; m.name = 'gallery-stone'; root.add(m); return m;
  };

  for (const side of [1, -1]) {
    const pav = side > 0 ? PAV.east : PAV.west, whole = side > 0 || westRepaired, x = side * Q.x, y0 = HALL.podiumH, y1 = pav.h, xh = side * HALL.halfW;
    // 殿側平廊：台基邊 → 牆邊轉角
    const inX = x - side * Q.half;
    box(Math.min(xh, inX), Math.max(xh, inX), -0.05, y0 - 0.12, Q.zLeg - Q.half, Q.zLeg + Q.half, baseMat);
    box(Math.min(xh, x + side * Q.half), Math.max(xh, x + side * Q.half), y0 - 0.12, y0, Q.zLeg - Q.half - 0.06, Q.zLeg + Q.half + 0.06);
    run(V(xh + side * 0.2, y0, Q.zLeg), V(inX, y0, Q.zLeg), 4);
    // 轉角一間與靠牆平段
    run(V(x, y0, Q.zLeg - Q.colHalf), V(x, y0, Q.zRise), 2, { railSides: [side] });
    box(x - Q.half - 0.06, x + Q.half + 0.06, y0 - 0.12, y0, Q.zLeg + Q.half, Q.zRise);
    plinth(Q.zLeg - Q.half, y0, Q.zRise, y1, Q.zTop, x);
    // 平台 → 轉角平段的上廊石階（轉角內側沒有欄杆，正好開在這裡）
    { const m = 7, x0 = Q.x - Q.half - Q.stairRun; for (let i = 0; i < m; i++) { const u0 = x0 + i * Q.stairRun / m, a = side * u0, b = side * (Q.x - Q.half); box(Math.min(a, b), Math.max(a, b), i * y0 / m - (i ? 0 : 0.05), (i + 1) * y0 / m - (i === m - 1 ? 0.004 : 0), Q.stairZ - Q.stairHalf, Q.stairZ + Q.stairHalf); } }
    // 爬坡石級
    const n = Math.round((y1 - y0) / 0.16), dz = (Q.zTop - Q.zRise) / n, r = rng(side > 0 ? 71 : 72), steps = [];
    for (let i = 0; i < n; i++) {
      const top = y0 + (i + 1) * (y1 - y0) / n, z = Q.zRise + (i + 0.5) * dz, gone = !whole && i > 3 && r() < 0.5; if (gone) continue;
      const q = new THREE.Quaternion().setFromEuler(whole ? new THREE.Euler() : new THREE.Euler((r() - 0.5) * 0.12, (r() - 0.5) * 0.16, (r() - 0.5) * 0.1));
      steps.push(new THREE.Matrix4().compose(V(x, top - 0.16, z), q, V(Q.half * 2 + 0.12, 0.32, dz + 0.02)));
    }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stone, steps.length); steps.forEach((M, i) => im.setMatrixAt(i, M)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.name = 'gallery-steps'; root.add(im);
    if (whole) run(V(x, y0, Q.zRise), V(x, y1, Q.zTop), 6, { firstCol: false });
    else for (let i = 0; i < 9; i++) {                                    // 塌落的石級堆在廊腳
      const s = 0.5 + r() * 0.5, m = new THREE.Mesh(slabGeometry(s * 1.5, s * 0.5, s, 760 + i), rockMat);
      m.position.set(x - side * (Q.half + 0.1 + r() * 0.7), s * 0.2, Q.zRise + 3 + r() * 14); m.rotation.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5); m.castShadow = m.receiveShadow = true; root.add(m);
    }
    // 廊盡頭與亭台之間的石板（無頂，不擋亭內俯瞰池面的視線）
    box(Math.min(x - side * Q.half, pav.x), Math.max(x - side * Q.half, pav.x), y1 - 0.3, y1 + 0.005, Q.zTop, pav.z - 2.4);
  }
  const add = (src, M, name) => { const g = instanced(src.scene, M); g.name = name; root.add(g); return g; };
  add(G.K07, roofs, 'gallery-roofs'); add(G.K02, cols, 'gallery-columns'); add(G.K12, rails, 'gallery-rails');
}

// 走動障礙（平台高度走不進廊內）：殿側平廊以北整塊、靠牆爬坡段
export const galleryRects = [1, -1].flatMap((s) => {
  const r = (x0, x1, z0, z1) => ({ x0: Math.min(s * x0, s * x1), x1: Math.max(s * x0, s * x1), z0, z1 });
  return [r(HALL.halfW, COURT.x, COURT.zN, Q.zLeg + Q.half + 0.1), r(Q.x - Q.half - 0.1, COURT.x, COURT.zN, PAV.east.z - 2),
    r(Q.x - Q.half - Q.stairRun - 0.05, Q.x - Q.half, Q.stairZ - Q.stairHalf, Q.stairZ + Q.stairHalf)];   // 上廊石階：玩家從階前走上去（upper.js），盾衛與側面繞開
});
