// 鐵爪聯隊本部【本計畫原創】：黑岩關的門面，正對轉移門廣場。兩層、可進入。（2026-12 第二版：放大成約兩倍）
// 外觀：石砌兩層大廳（38 × 20 m）、正面兩角的方塔（四角錐頂）、正面石柱門廊與二樓陽台、山牆上的爪紋徽章、
//   屋脊中央的鐘樓與風旗、門口兩座火盆。
// 一樓（挑高 6 m）：雙開大門、紅毯直通三段式接待櫃台（委託受理／討伐回報／新人登記，米拉）、櫃台後的信件格與大垂旗、
//   左右對稱的雙跑樓梯；進門左手邊：討伐公告板與隊員階級榜、酒吧角（吧台、酒桶架、圓桌）、後方的倉庫・兌換櫃台；
//   進門右手邊：壁爐休息區（布蘭德）、戰利品展示（巨狼頭骨、玻璃展示櫃、武器架）、後方的素材收購櫃台；中央兩張長桌、六根石柱、三盞吊燈。
// 二樓：樓梯口的榮譽迴廊（壁爐煙囪上的狼王頭顱、歷代討伐垂旗、長椅），隔牆後三個房間：
//   中央是有門的公會長辦公室（葛雷，辦公桌背對陽台門）、右手邊作戰室（陣形地圖桌）、左手邊檔案室。樓層邏輯見 storey.js，互動見 hq.js。
// 下面的「東／西」是本地座標（+x＝東）；本部正面朝北（RY＝π），所以本地的西牆在世界座標的東邊（進門左手邊）。
// AI-assisted（Claude），human_curator: @clktease。

import { USE_TRIPO, placeProp } from './tripo-models.js';
import { flameMaterial } from './paint.js';
import { levelKit, makeStorey } from './storey.js';

/** 櫃台上方的吊牌字（純裝飾）。 */
function plaqueTexture(THREE, text, bg = '#2a1e16', fg = '#e8dcc0') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 96);
  g.strokeStyle = '#8c6a34'; g.lineWidth = 6; g.strokeRect(5, 5, 246, 86);
  g.fillStyle = fg; g.font = 'bold 46px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** 隊員階級榜：五個階級、各自的徽記色與幾行名字（純裝飾的字跡）。 */
function rankTexture(THREE) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#3a2a1c'; g.fillRect(0, 0, 384, 512);
  g.fillStyle = '#e8dcc0'; g.font = 'bold 40px serif'; g.textAlign = 'center'; g.fillText('隊員階級', 192, 52);
  const ranks = [['隊長', '#c8a040'], ['銀爪', '#b8bcc0'], ['鐵爪', '#7a7e84'], ['銅爪', '#a86a3a'], ['見習', '#6a8a5a']];
  ranks.forEach(([n, col], i) => {
    const y = 96 + i * 82;
    g.fillStyle = col; g.beginPath(); g.arc(46, y + 18, 20, 0, 7); g.fill();
    g.fillStyle = '#e8dcc0'; g.font = '30px serif'; g.textAlign = 'left'; g.fillText(n, 80, y + 28);
    g.fillStyle = 'rgba(232,220,192,0.55)'; for (let k = 0; k < 3; k++) g.fillRect(170 + k * 66, y + 10 + (k % 2) * 14, 50 + (k * 13) % 14, 4);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildGuildHall(K, { X, hangBanner }) {
  const { THREE, scene, Y, M, put, T, at, V, boxG, beam, toWorld, spot, roof, chimney, windowAt, wallLantern, signMat, colliders, uTime, out } = K;
  const PI = Math.PI, E = PI / 2;
  const OX = 0, OZ = 199, RY = PI;                          // 正面（本地 +z）朝北，對著廣場
  const F = T(OX, Y, OZ, RY);
  const w = 38, d = 20, TW = 0.5, ix = w / 2 - TW, iz = d / 2 - TW, zf = d / 2;
  const FY1 = 0.05, h1 = 6.0, yT1 = 0.35 + h1, FY2 = yT1 + 0.2, yT2 = FY2 + 4.4;
  const GAP = 3.0, DH = 4.2, BG = 2.0, BH = 3.0;            // 一樓雙開門、二樓陽台門
  const LAND = 3.0, S0 = 11.2, SZ = -6.7, NSTEP = 22, WELL = 12.6;   // 雙跑樓梯：從兩側（|x|=S0）往中央平台（|x|<LAND）爬；WELL＝樓梯井外緣
  const fz = -1.5, bz = -1.2, rz = 1.9;                     // 壁爐（東牆）、討伐公告板與階級榜（西牆）
  const PW = 0.15, DOORW = 0.9;                             // 二樓隔間牆半厚、門洞半寬
  const TWR = 3.4, TX = w / 2 - 1.2, TZ = zf - 1.2;         // 正面兩角的方塔
  const { seg, wBox, wall, lvBox, lvCirc, L1, L2 } = levelKit(K, F);
  const fur = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 1 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.75 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xa8c0c8, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false });
  const bottle = new THREE.MeshStandardMaterial({ color: 0x2c4630, roughness: 0.18, metalness: 0.1 });
  const book = [0x6a2a22, 0x2f4a5e, 0x4a5a32, 0x6e5a3a, 0x3a2e48].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  const plaque = (t) => new THREE.MeshStandardMaterial({ map: plaqueTexture(THREE, t), roughness: 0.85 });
  const lights = [];
  const mug = new THREE.CylinderGeometry(0.045, 0.04, 0.11, 10);
  /** 甲冑架：底座、立柱、胸甲、肩甲、頭盔、紅腰帶。 */
  const armour = (G) => {
    put(M.beam, boxG(0.55, 0.1, 0.55), at(G, 0, 0.05, 0)); put(M.beam, boxG(0.08, 1.35, 0.08), at(G, 0, 0.72, 0));
    put(M.iron, new THREE.CylinderGeometry(0.3, 0.24, 0.68, 8), at(G, 0, 1.42, 0)); for (const s of [-1, 1]) put(M.iron, new THREE.SphereGeometry(0.17, 8, 6), at(G, s * 0.33, 1.68, 0));
    put(M.iron, new THREE.SphereGeometry(0.17, 10, 8).scale(1, 1.15, 1), at(G, 0, 1.98, 0));
    put(X.red, boxG(0.52, 0.06, 0.34), at(G, 0, 1.1, 0));
  };
  const roundTable = (x, z, y0 = FY1, lv = 1) => {
    put(M.door, new THREE.CylinderGeometry(0.8, 0.8, 0.07, 18), at(F, x, y0 + 0.78, z));
    put(M.beam, new THREE.CylinderGeometry(0.09, 0.12, 0.76, 8), at(F, x, y0 + 0.4, z));
    put(M.beam, new THREE.CylinderGeometry(0.4, 0.45, 0.06, 10), at(F, x, y0 + 0.04, z));
    for (let k = 0; k < 3; k++) put(M.bronze, mug, at(F, x + Math.cos(k * 2.1) * 0.4, y0 + 0.87, z + Math.sin(k * 2.1) * 0.4));
    lvCirc(lv, x, z, 1.15);
  };
  const stool = (x, z, y0 = FY1, lv = 1) => { put(M.beam, new THREE.CylinderGeometry(0.22, 0.2, 0.05, 10), at(F, x, y0 + 0.46, z)); for (let k = 0; k < 3; k++) put(M.beam, boxG(0.04, 0.46, 0.04), at(F, x + Math.cos(k * 2.1) * 0.15, y0 + 0.22, z + Math.sin(k * 2.1) * 0.15)); lvCirc(lv, x, z, 0.4); };
  /** 書架：axis 'z' 靠東西牆、沿 z 排；'x' 靠南北牆、沿 x 排（書背朝向 face：+1／-1）。 */
  const shelf = (x0, x1, z0, z1, axis, face, y0, lv, h = 2.5) => {
    seg(M.beam, x0, x1, z0, z1, y0, y0 + h);
    for (const y of [0.35, 0.85, 1.35, 1.85]) {
      if (axis === 'z') { const xf = face > 0 ? x1 + 0.05 : x0 - 0.05; for (let z = z0 + 0.1; z < z1 - 0.1; z += 0.09 + (Math.sin(z * 11 + y) + 1) * 0.03) put(book[Math.floor((z * 5 + y * 7 + 50) % 5)], boxG(0.26, 0.3 + (Math.sin(z * 17 + y) + 1) * 0.05, 0.065), at(F, xf, y0 + y + 0.18, z)); }
      else { const zf2 = face > 0 ? z1 + 0.05 : z0 - 0.05; for (let x = x0 + 0.1; x < x1 - 0.1; x += 0.09 + (Math.sin(x * 11 + y) + 1) * 0.03) put(book[Math.floor((x * 5 + y * 7 + 50) % 5)], boxG(0.065, 0.3 + (Math.sin(x * 17 + y) + 1) * 0.05, 0.26), at(F, x, y0 + y + 0.18, zf2)); }
    }
    lvBox(lv, x0, x1, z0, z1, 0.15);
  };
  const crateAt = (x, z, s, y0 = FY1, ry = 0) => {
    const G = at(F, x, y0 + s / 2, z, ry);
    put(M.door, boxG(s, s, s, 0.77, 0.38), G);
    for (const a of [-1, 1]) for (const b of [-1, 1]) put(M.beam, boxG(0.06, s + 0.02, 0.06), at(G, a * s / 2, 0, b * s / 2));
  };

  // ---------------- 外殼：基座、兩層牆（門洞）、角石、壁柱、腰線、屋頂、正面山牆 ----------------
  const XO = w / 2 + 0.3, ZO = d / 2 + 0.3, g0 = -GAP / 2, g1 = GAP / 2, b0 = -BG / 2, b1 = BG / 2;
  for (const [x0, x1, z0, z1] of [[-XO, XO, -ZO, -iz], [-XO, -ix, -iz, iz], [ix, XO, -iz, iz], [-XO, g0, iz, ZO], [g1, XO, iz, ZO]]) seg(M.quoin, x0, x1, z0, z1, -0.35, 0.45);
  const shell = (y0, y1, a0, a1, top) => {
    for (const [x0, x1, z0, z1] of [[-w / 2, w / 2, -d / 2, -iz], [-w / 2, -ix, -iz, iz], [ix, w / 2, -iz, iz], [-w / 2, a0, iz, d / 2], [a1, w / 2, iz, d / 2]]) seg(M.wall, x0, x1, z0, z1, y0, y1);
    seg(M.wall, a0, a1, iz, d / 2, top, y1);
  };
  shell(0.45, yT1, g0, g1, DH); shell(yT1, yT2, b0, b1, FY2 + BH);
  const quoins = (x, z, sx, sz, y1, y0 = 0.7) => { for (let k = 0, y = y0; y < y1 - 0.2; y += 0.46, k++) { const a = k % 2 ? 0.44 : 0.7, b = k % 2 ? 0.7 : 0.44; put(M.quoin, boxG(a, 0.42, b), at(F, x + sx * (-a / 2 + 0.04), y, z + sz * (-b / 2 + 0.04))); } };
  for (const sx of [-1, 1]) quoins(sx * w / 2, -d / 2, sx, -1, yT2);
  for (const x of [-7.4, 7.4]) for (let k = 0, y = 0.7; y < yT2 - 0.2; y += 0.46, k++) put(M.quoin, boxG(k % 2 ? 0.7 : 0.95, 0.42, 0.22), at(F, x, y, zf + 0.08));   // 正面壁柱
  const band = (y, h, o) => { for (const s of [-1, 1]) { put(M.quoin, boxG(w + 2 * o, h, o), at(F, 0, y, s * (d / 2 + o / 2))); put(M.quoin, boxG(o, h, d), at(F, s * (w / 2 + o / 2), y, 0)); } };
  band(yT1 + 0.12, 0.3, 0.16); band(yT2 + 0.06, 0.3, 0.2); band(yT2 + 0.3, 0.14, 0.3);
  const ridgeY = roof(F, w, d, yT2 + 0.42, 0.55, 0.7);
  wall(-XO, XO, -ZO, -iz); wall(-XO, -ix, -iz, iz); wall(ix, XO, -iz, iz); wall(-XO, g0, iz, ZO); wall(g1, XO, iz, ZO);
  lvBox(2, g0, b0, iz - 0.05, ZO, 0); lvBox(2, b1, g1, iz - 0.05, ZO, 0);       // 二樓：大門比陽台門寬的那兩段
  // 正面兩角的方塔：比主體高一層半，四角錐頂、尖頂鐵桿、射口窗；塔身伸進大廳的部分是實心的石墩
  for (const s of [-1, 1]) {
    const cx = s * TX, h = yT2 + 3.2, x0 = cx - TWR / 2, x1 = cx + TWR / 2, z0 = TZ - TWR / 2, z1 = TZ + TWR / 2;
    seg(M.wall, x0, x1, z0, z1, 0.45, h);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) quoins(cx + sx * TWR / 2, TZ + sz * TWR / 2, sx, sz, h);
    put(M.quoin, boxG(TWR + 0.5, 0.3, TWR + 0.5), at(F, cx, h, TZ));
    for (const t of [-1, 0, 1]) { const o = t * (TWR / 2 - 0.35); for (const [mx, mz] of [[cx + o, z1 - 0.2], [cx + o, z0 + 0.2], [x0 + 0.2, TZ + o], [x1 - 0.2, TZ + o]]) put(M.quoin, boxG(0.42, 0.55, 0.42), at(F, mx, h + 0.42, mz)); }   // 雉堞
    put(M.roof, new THREE.ConeGeometry(TWR * 0.86, 3.6, 4).rotateY(PI / 4), at(F, cx, h + 2.1, TZ));
    put(M.iron, new THREE.ConeGeometry(0.06, 1.4, 6), at(F, cx, h + 4.4, TZ));
    for (const y of [yT1 + 1.6, yT2 + 1.4]) { put(M.slit, boxG(0.22, 1.1, 0.05), at(F, cx, y, z1 + 0.01)); put(M.slit, boxG(0.05, 1.1, 0.22), at(F, cx + s * (TWR / 2 + 0.01), y, TZ)); }
    wall(x0, x1, z0, z1, 0.1);                                                    // 室內的石墩（兩層都擋）
  }
  // 正面中央的交叉山牆（石面＋爪紋徽章）
  {
    const gl = 9, gw = 14, zc = zf + 0.25 - gl / 2, gp = 0.62;
    const top = yT2 + 0.42, gRise = (gw / 2 + 0.2) * Math.tan(gp);
    roof(at(F, 0, 0, zc, E), gl, gw, top, gp, 0.6);
    const sh = new THREE.Shape([new THREE.Vector2(-gw / 2 - 0.2, 0), new THREE.Vector2(gw / 2 + 0.2, 0), new THREE.Vector2(0, gRise)]);
    const tri = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false });
    { const uv = tri.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5); }
    put(M.wall, tri, at(F, 0, top, zf + 0.02));
    put(M.quoin, boxG(gw + 0.6, 0.3, 0.5), at(F, 0, top, zf + 0.25));
    const G = at(F, 0, top + 2.0, zf + 0.36);
    put(M.quoin, new THREE.CylinderGeometry(1.6, 1.6, 0.16, 28).rotateX(E), G);
    put(M.iron, new THREE.TorusGeometry(1.4, 0.08, 6, 28), at(G, 0, 0, 0.1));
    put(X.red, new THREE.CircleGeometry(1.34, 28), at(G, 0, 0, 0.085));
    for (let k = 0; k < 3; k++) {                               // 三道爪痕
      const g = new THREE.ConeGeometry(0.15, 2.0, 6, 5); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 2.0 + 0.5; p.setX(i, p.getX(i) + y * y * 0.33); }
      g.computeVertexNormals(); g.scale(1, 1, 0.35);
      put(M.bronze, g, at(G, (k - 1) * 0.48, -0.06, 0.13, 0, 0, -0.25));
    }
  }
  // 屋脊中央的鐘樓：石座、四柱開口、銅鐘、四角錐頂、鐵尖與風旗
  {
    const by = ridgeY - 1.8, S = 4.2, hb = 3.2, ho = 3.2;
    put(M.wall, boxG(S, hb, S), at(F, 0, by + hb / 2, -0.4));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) quoins(sx * S / 2, -0.4 + sz * S / 2, sx, sz, by + hb + 0.1, by + 0.3);
    put(M.quoin, boxG(S + 0.4, 0.26, S + 0.4), at(F, 0, by + hb, -0.4));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(M.wall, boxG(0.6, ho, 0.6), at(F, sx * (S / 2 - 0.3), by + hb + ho / 2, -0.4 + sz * (S / 2 - 0.3)));
    for (const s of [-1, 1]) { put(M.quoin, boxG(S + 0.1, 0.3, 0.65), at(F, 0, by + hb + ho - 0.15, -0.4 + s * (S / 2 - 0.3))); put(M.quoin, boxG(0.65, 0.3, S + 0.1), at(F, s * (S / 2 - 0.3), by + hb + ho - 0.15, -0.4)); }
    put(M.bronze, new THREE.CylinderGeometry(0.5, 0.9, 1.2, 16, 1, true), at(F, 0, by + hb + ho - 1.0, -0.4));
    put(M.iron, boxG(0.14, 0.55, 0.14), at(F, 0, by + hb + ho - 0.32, -0.4));
    put(M.roof, new THREE.ConeGeometry(S * 0.86, 3.4, 4).rotateY(PI / 4), at(F, 0, by + hb + ho + 1.7, -0.4));
    put(M.iron, new THREE.ConeGeometry(0.08, 1.5, 6), at(F, 0, by + hb + ho + 4.0, -0.4));
    const p = toWorld(F, 0, 0, -0.4), pole = { x: p.x, y: Y + by + hb + ho + 3.2, z: p.z, h: 4.6 };
    const pm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, pole.h, 10), M.iron); pm.position.set(pole.x, pole.y + pole.h / 2, pole.z); pm.castShadow = true; scene.add(pm);
    out.windFlags.push(K.makeFlag(scene, pole, pole.h - 0.3, 'wind', 2.8, 1.6));
  }
  chimney(F, ix + 0.55, fz, ridgeY + 0.4, 1.2, yT2);

  // ---------------- 地板、二樓樓板（兩側留樓梯井）、天花與橫樑、護牆板 ----------------
  seg(M.plank, -ix, ix, -iz, iz, -0.05, FY1);
  seg(M.plank, g0, g1, iz, ZO, -0.05, FY1);
  seg(M.plank, -ix, ix, SZ, iz, yT1, FY2); seg(M.plank, -LAND, LAND, -iz, SZ, yT1, FY2);
  for (const s of [-1, 1]) seg(M.plank, Math.min(s * WELL, s * ix), Math.max(s * WELL, s * ix), -iz, SZ, yT1, FY2);
  seg(M.plank, b0, b1, iz, d / 2 + 0.02, yT1, FY2);
  for (const z of [-4.6, -2.0, 0.6, 3.2, 5.8, 8.4]) seg(M.beam, -ix, ix, z - 0.18, z + 0.18, yT1 - 0.48, yT1);
  seg(M.beam, -ix, ix, SZ - 0.14, SZ + 0.14, yT1 - 0.48, FY2);
  seg(M.plank, -ix, ix, -iz, iz, yT2 - 0.12, yT2 - 0.08);
  for (let x = -ix + 1.0; x < ix; x += 2.2) seg(M.beam, x - 0.14, x + 0.14, -iz, iz, yT2 - 0.44, yT2 - 0.12);
  for (const [y0, gg0, gg1, h] of [[FY1, g0, g1, 1.4], [FY2, b0, b1, 1.0]]) {
    for (const [x0, x1, z0, z1] of [[-ix, ix, -iz, -iz + 0.04], [-ix, -ix + 0.04, -iz, iz], [ix - 0.04, ix, -iz, iz], [-ix, gg0, iz - 0.04, iz], [gg1, ix, iz - 0.04, iz]]) seg(M.plank, x0, x1, z0, z1, y0, y0 + h, 1);
    for (const [x0, x1, z0, z1] of [[-ix, ix, -iz, -iz + 0.07], [-ix, -ix + 0.07, -iz, iz], [ix - 0.07, ix, -iz, iz], [-ix, gg0, iz - 0.07, iz], [gg1, ix, iz - 0.07, iz]]) seg(M.beam, x0, x1, z0, z1, y0 + h - 0.02, y0 + h + 0.06);
  }

  // ---------------- 窗：一樓是上下兩扇疊成的高窗；外側 windowAt＋室內的透光窗格 ----------------
  const inWin = (x, y, z, ry) => {
    const G = at(F, x, y, z, ry);
    put(M.pane, new THREE.PlaneGeometry(0.86, 1.1), G);
    for (const s of [-1, 1]) { put(M.beam, boxG(1.04, 0.12, 0.1), at(G, 0, s * 0.6, 0.03)); put(M.beam, boxG(0.12, 1.3, 0.1), at(G, s * 0.49, 0, 0.03)); }
    put(M.beam, boxG(0.05, 1.1, 0.04), at(G, 0, 0, 0.02));
  };
  const tall = (x, z, ry, yA = 2.6) => {
    for (const y of [yA, yA + 1.32]) { windowAt(F, x, y, z + Math.cos(ry) * 0.02, ry, true, false); inWin(x, y, z - Math.cos(ry) * (TW - 0.01), ry + PI); }
    put(M.quoin, boxG(1.4, 0.22, 0.3), at(F, x, yA + 2.05, z + Math.cos(ry) * 0.1, ry));
  };
  const y2w = FY2 + 1.8;
  for (const x of [-13.4, -10.4, -4.6, 4.6, 10.4, 13.4]) tall(x, d / 2, 0);
  for (const x of [-13.4, -10.4, -4.4, 4.4, 10.4, 13.4]) { windowAt(F, x, y2w, d / 2 + 0.02, 0, true, false); inWin(x, y2w, iz - 0.01, PI); }
  for (const x of [-12.0, -9.4, 9.4, 12.0]) { windowAt(F, x, y2w, -d / 2 - 0.02, PI, true, false); inWin(x, y2w, -iz + 0.01, 0); }
  for (const z of [1.6, 3.8]) { windowAt(F, w / 2 + 0.02, 2.6, z, E, true, false); windowAt(F, w / 2 + 0.02, 3.92, z, E, true, false); inWin(ix - 0.01, 2.6, z, -E); inWin(ix - 0.01, 3.92, z, -E); }
  for (const [s, z] of [[1, 5.5], [1, -4.2], [-1, -4.2], [-1, 7.0 - 7.0 - 2.6]]) { windowAt(F, s * (w / 2 + 0.02), y2w, z, s * E, true, false); inWin(s * (ix - 0.01), y2w, z, -s * E); }

  // ---------------- 一樓雙開大門（向內開）與門外 ----------------
  let door;
  {
    for (const s of [-1, 1]) put(M.quoin, boxG(0.5, DH + 0.2, 0.44), at(F, s * (GAP / 2 + 0.24), (DH + 0.2) / 2, zf + 0.1));
    put(M.quoin, boxG(GAP + 1.5, 0.5, 0.5), at(F, 0, DH + 0.32, zf + 0.12));
    put(M.quoin, boxG(0.8, 0.7, 0.55), at(F, 0, DH + 0.4, zf + 0.16));
    const LW = GAP / 2 - 0.04, LH = DH - 0.06, leaves = [];
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group(); at(F, s * (GAP / 2 - 0.03), 0.05, iz + TW * 0.45).decompose(hinge.position, hinge.quaternion, hinge.scale);
      const leaf = new THREE.Group(); hinge.add(leaf);
      const slab = new THREE.Mesh(boxG(LW, LH, 0.1, 0.77, 0.38), M.door); slab.position.set(-s * LW / 2, LH / 2, 0); leaf.add(slab);
      for (const yy of [0.5, LH / 2, LH - 0.5]) for (const sz of [-1, 1]) { const b = new THREE.Mesh(boxG(LW * 0.86, 0.08, 0.02), M.iron); b.position.set(-s * LW * 0.5, yy, sz * 0.06); leaf.add(b); }
      for (const sz of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 14), M.iron); r.position.set(-s * (LW - 0.22), LH * 0.46, sz * 0.08); leaf.add(r); }
      leaf.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      scene.add(hinge); leaves.push([leaf, -s]);
    }
    const col = { ...wBox(g0, g1, iz - 0.05, d / 2 + 0.05, 0), off: false };
    col.z0 -= 0.15; col.z1 += 0.15; K.boxes.push(col);
    door = { leaf: leaves[0][0], leaves, col, pos: toWorld(F, 0, 1.2, zf), outside: toWorld(F, 0, 0, zf + 5.6), inside: toWorld(F, 0, 0, iz - 1.6) };
    for (const s of [-1, 1]) wallLantern(F, s * (GAP / 2 + 0.9), 3.1, zf);
    put(signMat('hq'), boxG(2.8, 1.35, 0.08), at(F, 0, DH + 1.25, zf + 0.42));
    for (const s of [-1, 1]) beam(F, M.iron, V(s * 1.1, DH + 1.9, zf + 0.05), V(s * 1.1, DH + 1.9, zf + 0.45), 0.05);
  }

  // ---------------- 門廊：四根石柱、二樓陽台（石欄杆）、台階、火盆、垂旗 ----------------
  const PZ = zf + 3.4, BZ = zf + 4.0, BW = 6.6;
  for (let k = 0; k < 4; k++) put(M.quoin, boxG(17.0 - k * 0.8, 0.12, 1.3), at(F, 0, 0.06 + k * 0.11, BZ + 2.0 - k * 0.45));
  seg(M.quoin, -BW - 1, BW + 1, zf, BZ + 0.3, -0.2, 0.45);
  for (const x of [-5.6, -2.3, 2.3, 5.6]) {
    put(M.quoin, boxG(1.1, 0.4, 1.1), at(F, x, 0.65, PZ));
    put(M.wall, new THREE.CylinderGeometry(0.42, 0.5, FY2 - 1.35, 16), at(F, x, 0.85 + (FY2 - 1.35) / 2, PZ));
    put(M.quoin, boxG(1.1, 0.34, 1.1), at(F, x, FY2 - 0.52, PZ));
    lvCirc(1, x, PZ, 0.65);
  }
  seg(M.quoin, -BW - 0.2, BW + 0.2, zf, BZ, FY2 - 0.4, FY2 - 0.02);
  put(M.plank, boxG(2 * BW, 0.02, BZ - zf - 0.1, 0.77, 0.38), at(F, 0, FY2 - 0.005, (zf + BZ) / 2));
  const baluster = new THREE.CylinderGeometry(0.06, 0.08, 0.8, 7);
  for (let x = -BW + 0.2; x <= BW - 0.19; x += 0.4) put(M.quoin, baluster, at(F, x, FY2 + 0.42, BZ - 0.15));
  for (const s of [-1, 1]) for (let z = zf + 0.3; z < BZ - 0.1; z += 0.4) put(M.quoin, baluster, at(F, s * (BW - 0.15), FY2 + 0.42, z));
  put(M.quoin, boxG(2 * BW, 0.14, 0.3), at(F, 0, FY2 + 0.88, BZ - 0.15));
  for (const s of [-1, 1]) { put(M.quoin, boxG(0.3, 0.14, BZ - zf), at(F, s * (BW - 0.15), FY2 + 0.88, (zf + BZ) / 2)); put(M.quoin, boxG(0.44, 1.1, 0.44), at(F, s * (BW - 0.15), FY2 + 0.5, BZ - 0.15)); }
  lvBox(2, -BW, BW, BZ - 0.3, BZ, 0.15); lvBox(2, -BW, -BW + 0.3, zf, BZ, 0.15); lvBox(2, BW - 0.3, BW, zf, BZ, 0.15);
  for (const s of [-1, 1]) put(M.quoin, boxG(0.32, BH + 0.2, 0.34), at(F, s * (BG / 2 + 0.16), FY2 + (BH + 0.2) / 2, zf + 0.08));
  put(M.quoin, boxG(BG + 1.0, 0.36, 0.38), at(F, 0, FY2 + BH + 0.2, zf + 0.1));
  for (const x of [-7.4, -11.9, 7.4, 11.9]) hangBanner(F, x, yT2 - 0.1, zf + 0.12, 1.0, 3.0);
  hangBanner(F, 0, FY2 - 0.45, BZ - 0.05, 2.4, 2.0);
  for (const x of [-3.9, 3.9]) { put(M.lamp, boxG(0.2, 0.3, 0.2), at(F, x, FY2 - 0.9, zf + 1.9)); beam(F, M.iron, V(x, FY2 - 0.75, zf + 1.9), V(x, FY2 - 0.4, zf + 1.9), 0.02); }
  {                                                                  // 門口的兩座火盆
    const fireMat = flameMaterial(uTime);
    for (const s of [-1, 1]) {
      const x = s * 9.4, z = zf + 4.4;
      put(M.quoin, new THREE.CylinderGeometry(0.48, 0.6, 1.1, 8), at(F, x, 0.55, z));
      put(M.iron, new THREE.CylinderGeometry(0.72, 0.4, 0.4, 12, 1, true), at(F, x, 1.3, z));
      put(M.iron, new THREE.TorusGeometry(0.72, 0.045, 5, 16).rotateX(E), at(F, x, 1.5, z));
      put(M.bark, new THREE.CylinderGeometry(0.46, 0.46, 0.1, 10), at(F, x, 1.32, z));
      for (let k = 0; k < 3; k++) for (const r of [0, E]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.65 - k * 0.14, 1.0 - k * 0.2), fireMat);
        at(F, x + (k - 1) * 0.14, 1.82 - k * 0.07, z, r + k * 0.5).decompose(m.position, m.quaternion, m.scale);
        m.renderOrder = 2; scene.add(m);
      }
      const p = toWorld(F, x, 0, z); colliders.push({ x: p.x, z: p.z, r: 0.85 });
    }
  }

  // ---------------- 雙跑樓梯（石砌實心、紅毯）＋中央平台；扶手與二樓欄杆 ----------------
  const rise = (FY2 - FY1) / NSTEP, run = (S0 - LAND) / NSTEP;
  for (const s of [-1, 1]) {
    for (let i = 0; i < NSTEP; i++) {
      const a = S0 - i * run, b = a - run, top = FY1 + (i + 1) * rise;
      const x0 = Math.min(s * a, s * b), x1 = Math.max(s * a, s * b);
      seg(M.wall, x0, x1, -iz, SZ, FY1, top - 0.08);
      seg(M.quoin, x0 - 0.03, x1 + 0.03, -iz, SZ + 0.05, top - 0.08, top);
      seg(X.clothRed, x0, x1, -iz + 0.5, SZ - 0.45, top, top + 0.015);
    }
    const p0 = V(s * (S0 - 0.15), FY1 + 1.0, SZ + 0.1), p1 = V(s * LAND, FY2 + 1.0, SZ + 0.1);
    beam(F, M.beam, p0, p1, 0.1);
    for (let i = 0; i <= NSTEP; i += 3) { const x = S0 - i * run - 0.1, y = FY1 + i * rise; beam(F, M.beam, V(s * x, y, SZ + 0.1), V(s * x, y + 1.0, SZ + 0.1), 0.07); }
    put(M.quoin, boxG(0.46, 1.3, 0.46), at(F, s * (S0 - 0.1), 0.65, SZ + 0.12));
    // 二樓樓梯井欄杆：沿 SZ（平台到井外緣）、沿 x＝±WELL（後牆到 SZ）
    for (let x = LAND + 0.3; x < WELL; x += 0.5) put(M.beam, boxG(0.07, 0.95, 0.07), at(F, s * x, FY2 + 0.47, SZ + 0.14));
    put(M.beam, boxG(WELL - LAND, 0.1, 0.14), at(F, s * (WELL + LAND) / 2, FY2 + 0.98, SZ + 0.14));
    for (let z = -iz + 0.3; z < SZ; z += 0.5) put(M.beam, boxG(0.07, 0.95, 0.07), at(F, s * WELL, FY2 + 0.47, z));
    put(M.beam, boxG(0.14, 0.1, SZ + iz), at(F, s * WELL, FY2 + 0.98, (SZ - iz) / 2));
    seg(M.plank, Math.min(s * WELL, s * (WELL + 0.12)), Math.max(s * WELL, s * (WELL + 0.12)), -iz, SZ, FY2 - 0.4, FY2);   // 井外緣的樓板邊
    wall(Math.min(s * LAND, s * S0), Math.max(s * LAND, s * S0), SZ - 0.05, SZ + 0.14, 0.12);            // 樓梯內側（兩層都擋）
    lvBox(2, Math.min(s * S0, s * WELL), Math.max(s * S0, s * WELL), SZ - 0.05, SZ + 0.14, 0.12);         // 二樓：樓梯井下段的欄杆
    lvBox(2, Math.min(s * (WELL - 0.1), s * (WELL + 0.1)), Math.max(s * (WELL - 0.1), s * (WELL + 0.1)), -iz, SZ, 0.12);
  }
  // 中央平台下方的實心石座：正面是信件格與大垂旗
  seg(M.wall, -LAND, LAND, -iz, SZ, FY1, yT1);
  seg(M.quoin, -LAND - 0.05, LAND + 0.05, SZ - 0.05, SZ + 0.12, yT1 - 0.3, yT1);
  lvBox(1, -LAND, LAND, -iz, SZ, 0.15);
  {
    const zs = SZ + 0.02;
    seg(M.beam, -2.4, 2.4, zs, zs + 0.38, 1.0, 1.06); seg(M.beam, -2.4, 2.4, zs, zs + 0.38, 2.64, 2.7);
    for (let k = 0; k <= 8; k++) seg(M.beam, -2.4 + k * 0.6 - 0.025, -2.4 + k * 0.6 + 0.025, zs, zs + 0.38, 1.0, 2.7);
    for (let r = 1; r < 4; r++) seg(M.beam, -2.4, 2.4, zs, zs + 0.38, 1.0 + r * 0.42 - 0.02, 1.0 + r * 0.42 + 0.02);
    for (let k = 0; k < 8; k++) for (let r = 0; r < 4; r++) if ((k * 3 + r * 5) % 4 !== 0) put(M.paper, boxG(0.42, 0.18 + ((k + r) % 3) * 0.05, 0.03), at(F, -2.1 + k * 0.6, 1.1 + r * 0.42 + 0.1, zs + 0.2, 0.2 * ((k + r) % 2) - 0.1, 0, 0));
    hangBanner(F, 0, yT1 - 0.4, SZ - 0.1, 2.6, 2.8);
  }

  // ---------------- 一樓：壁爐休息區（東牆） ----------------
  {
    seg(M.wall, ix - 0.9, ix, fz - 1.4, fz + 1.4, FY1, 2.0);
    seg(M.quoin, ix - 1.05, ix, fz - 1.52, fz + 1.52, 2.0, 2.2);
    seg(M.wall, ix - 0.7, ix, fz - 0.95, fz + 0.95, 2.2, yT1 - 0.48);
    seg(M.wall, ix - 0.7, ix, fz - 0.95, fz + 0.95, FY2, yT2 - 0.44);     // 二樓穿過的煙囪
    put(M.slit, new THREE.PlaneGeometry(1.5, 1.3), at(F, ix - 0.91, 0.72, fz, -E));
    seg(M.quoin, ix - 1.6, ix - 0.9, fz - 1.5, fz + 1.5, FY1, 0.14);
    const log = new THREE.CylinderGeometry(0.085, 0.095, 0.95, 7).rotateX(E);
    put(M.bark, log, at(F, ix - 1.2, 0.22, fz, 0.25)); put(M.bark, log, at(F, ix - 1.3, 0.37, fz, -0.2, 0, 0.15));
    const fireMat = flameMaterial(uTime);
    for (let k = 0; k < 3; k++) for (const r of [0, E]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5 - Math.abs(k - 1) * 0.12, 0.74 - Math.abs(k - 1) * 0.18), fireMat);
      at(F, ix - 1.25, 0.55 - Math.abs(k - 1) * 0.08, fz + (k - 1) * 0.24, r + k * 0.4).decompose(m.position, m.quaternion, m.scale);
      m.renderOrder = 2; scene.add(m);
    }
    const fire = new THREE.PointLight(0xff7a30, 0, 18, 1.6); fire.position.copy(toWorld(F, ix - 2.0, 1.1, fz)); scene.add(fire);
    lights.push({ light: fire, base: 10, flicker: 1, lv: 1 });
    put(M.pelt, new THREE.PlaneGeometry(1.8, 1.25), at(F, ix - 0.72, 3.4, fz, -E));
    for (const s of [-1, 1]) put(M.iron, new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), at(F, ix - 0.8, 2.8, fz + s * 1.15, 0, 0, s * 0.25));
    lvBox(1, ix - 1.6, ix, fz - 1.52, fz + 1.52, 0.15); lvBox(2, ix - 0.7, ix, fz - 0.95, fz + 0.95, 0.15);
    // 爐前兩張扶手椅、矮桌、地上的熊皮（不是這一層的狼）
    const arm = (x, z, ry) => {
      const C = at(F, x, FY1, z, ry);
      put(X.red, boxG(0.8, 0.45, 0.75), at(C, 0, 0.32, 0)); put(X.red, boxG(0.8, 0.7, 0.16), at(C, 0, 0.75, -0.32));
      for (const s of [-1, 1]) put(M.beam, boxG(0.12, 0.35, 0.75), at(C, s * 0.42, 0.65, 0));
      lvCirc(1, x, z, 0.6);
    };
    arm(ix - 3.0, fz - 1.9, -E + 0.7); arm(ix - 3.0, fz + 1.9, -E - 0.7);
    put(M.door, new THREE.CylinderGeometry(0.45, 0.45, 0.05, 14), at(F, ix - 3.4, 0.5, fz)); put(M.beam, new THREE.CylinderGeometry(0.06, 0.08, 0.45, 8), at(F, ix - 3.4, 0.25, fz));
    put(M.bronze, mug, at(F, ix - 3.3, 0.58, fz + 0.1)); lvCirc(1, ix - 3.4, fz, 0.55);
    put(M.pelt, new THREE.CircleGeometry(1.4, 16).rotateX(-E), at(F, ix - 2.8, FY1 + 0.012, fz, 0, 0, 0, 1.3, 1, 1));
  }

  // ---------------- 一樓：接待櫃台（三段）、紅毯、公告板、階級榜、酒吧角、倉庫・兌換、素材收購、戰利品、長桌、石柱、吊燈 ----------------
  {
    // 三段式接待櫃台（正對大門）＋兩側回頭板接到樓梯側邊，圍成米拉的位置
    const cz0 = -5.0, cz1 = -4.3, CX = 6.0;
    if (USE_TRIPO) {
      // Tripo 接待櫃台（tripo-models.js）：模型本身寬高約 2:1，不拉長，高 1.1 m 時一段約 2.2 m；五段並排接成原本 12 m 的三段式櫃台
      placeProp(scene, 'guildCounter', [-4.4, -2.2, 0, 2.2, 4.4].map((x) => at(F, x, FY1, (cz0 + cz1) / 2)));
    } else {
      seg(M.plank, -CX, CX, cz0, cz1, FY1, 1.05); seg(M.door, -CX - 0.1, CX + 0.1, cz0 - 0.08, cz1 + 0.1, 1.05, 1.14);
      seg(M.quoin, -CX, CX, cz1 - 0.04, cz1 + 0.02, FY1, 0.18);
      for (let x = -CX + 0.4; x <= CX - 0.39; x += 0.8) seg(M.beam, x - 0.06, x + 0.06, cz1 - 0.02, cz1 + 0.04, FY1, 1.05);
    }
    for (const s of [-1, 1]) { seg(M.plank, Math.min(s * (CX - 0.55), s * CX), Math.max(s * (CX - 0.55), s * CX), SZ, cz0, FY1, 1.05); seg(M.door, Math.min(s * (CX - 0.6), s * (CX + 0.1)), Math.max(s * (CX - 0.6), s * (CX + 0.1)), SZ, cz0, 1.05, 1.14); }
    if (!USE_TRIPO) {
      for (const x of [-2.0, 2.0]) seg(M.beam, x - 0.08, x + 0.08, cz0 - 0.1, cz1 + 0.12, 1.14, 1.5);       // 分段的隔板
      put(X.red, boxG(1.8, 0.5, 0.03), at(F, 0, 0.62, cz1 + 0.05));
      put(signMat('hq'), new THREE.PlaneGeometry(1.0, 0.48), at(F, 0, 0.62, cz1 + 0.07));
    }
    lvBox(1, -CX - 0.1, CX + 0.1, cz0 - 0.08, cz1 + 0.1, 0.25);
    for (const s of [-1, 1]) lvBox(1, Math.min(s * (CX - 0.6), s * (CX + 0.1)), Math.max(s * (CX - 0.6), s * (CX + 0.1)), SZ, cz0, 0.2);
    // 每一段的吊牌與桌上的東西
    [['委託受理', -4.0], ['討伐回報', 0], ['新人登記', 4.0]].forEach(([t, x]) => {
      put(plaque(t), new THREE.PlaneGeometry(1.7, 0.64), at(F, x, 3.0, cz1 + 0.02));
      put(M.beam, boxG(1.8, 0.74, 0.04), at(F, x, 3.0, cz1 - 0.01));
      for (const s of [-1, 1]) beam(F, M.iron, V(x + s * 0.7, 3.32, cz1), V(x + s * 0.7, yT1 - 0.48, cz1), 0.015);
    });
    put(M.paper, boxG(0.55, 0.05, 0.38), at(F, -4.4, 1.165, -4.65, 0.12)); put(M.iron, new THREE.CylinderGeometry(0.03, 0.035, 0.07, 8), at(F, -3.8, 1.18, -4.55));
    put(M.bronze, new THREE.SphereGeometry(0.08, 10, 6, 0, PI * 2, 0, E), at(F, 0.6, 1.14, -4.5));
    for (let k = 0; k < 5; k++) put(M.paper, boxG(0.3, 0.012, 0.22), at(F, -0.7, 1.15 + k * 0.012, -4.7, k * 0.17));
    for (let k = 0; k < 3; k++) put(M.bronze, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10), at(F, 1.0 + k * 0.05, 1.15 + k * 0.022, -4.65));    // 賞金的銅幣
    put(book[1], boxG(0.42, 0.05, 0.3), at(F, 4.2, 1.17, -4.65, -0.1)); put(M.paper, boxG(0.25, 0.012, 0.18), at(F, 3.5, 1.15, -4.6, 0.3));
    put(M.lamp, boxG(0.14, 0.2, 0.14), at(F, -5.4, 1.24, -4.7)); put(M.lamp, boxG(0.14, 0.2, 0.14), at(F, 5.4, 1.24, -4.7));
    // 紅毯：大門 → 櫃台
    put(X.clothRed, new THREE.PlaneGeometry(2.6, iz - cz1 - 0.2).rotateX(-E), at(F, 0, FY1 + 0.012, (iz + cz1) / 2 + 0.1));
    for (const s of [-1, 1]) put(M.bronze, boxG(0.05, 0.012, iz - cz1 - 0.2), at(F, s * 1.3, FY1 + 0.016, (iz + cz1) / 2 + 0.1));

    // 討伐公告板（西牆）＋旁邊的隊員階級榜
    const bw = 3.4, bh = 2.1, by = 2.1;
    if (USE_TRIPO) placeProp(scene, 'noticeBoard', [at(F, -ix + 0.65, FY1, bz, E)]);   // Tripo 布告欄（自帶小屋頂，約 2.7×3.0 m），靠西牆、正面朝東
    else {
      put(M.board, new THREE.PlaneGeometry(bw, bh), at(F, -ix + 0.05, by, bz, E));
      for (const s of [-1, 1]) seg(M.beam, -ix, -ix + 0.15, bz + s * (bw / 2 + 0.06) - 0.09, bz + s * (bw / 2 + 0.06) + 0.09, FY1, by + bh / 2 + 0.24);
      seg(M.beam, -ix, -ix + 0.18, bz - bw / 2 - 0.18, bz + bw / 2 + 0.18, by + bh / 2, by + bh / 2 + 0.18);
      seg(M.beam, -ix, -ix + 0.15, bz - bw / 2, bz + bw / 2, by - bh / 2 - 0.12, by - bh / 2);
    }
    put(X.red, boxG(0.04, 0.4, 2.0), at(F, -ix + 0.19, by + bh / 2 + 0.42, bz));
    put(signMat('hq'), new THREE.PlaneGeometry(1.35, 0.64), at(F, -ix + 0.22, by + bh / 2 + 0.42, bz, E));
    for (const s of [-1, 1]) { put(M.lamp, boxG(0.15, 0.22, 0.15), at(F, -ix + 0.32, by + bh / 2 + 0.3, bz + s * (bw / 2 + 0.4))); seg(M.iron, -ix, -ix + 0.32, bz + s * (bw / 2 + 0.4) - 0.02, bz + s * (bw / 2 + 0.4) + 0.02, by + bh / 2 + 0.42, by + bh / 2 + 0.46); }
    put(new THREE.MeshStandardMaterial({ map: rankTexture(THREE), roughness: 0.9 }), new THREE.PlaneGeometry(1.5, 2.0), at(F, -ix + 0.06, 2.2, rz, E));
    seg(M.beam, -ix, -ix + 0.12, rz - 0.85, rz + 0.85, 1.12, 1.2); seg(M.beam, -ix, -ix + 0.12, rz - 0.85, rz + 0.85, 3.2, 3.28);
    for (const s of [-1, 1]) seg(M.beam, -ix, -ix + 0.12, rz + s * 0.8 - 0.04, rz + s * 0.8 + 0.04, 1.12, 3.28);

    // 酒吧角（西前方）：吧台、後牆的酒架與酒桶、兩張圓桌
    {
      const bx0 = -15.3, bx1 = -14.7, z0 = 3.2, z1 = 6.9;
      seg(M.plank, bx0, bx1, z0, z1, FY1, 1.1); seg(M.door, bx0 - 0.1, bx1 + 0.12, z0 - 0.08, z1, 1.1, 1.18);
      for (let z = z0 + 0.3; z < z1; z += 0.6) seg(M.beam, bx1 - 0.02, bx1 + 0.04, z - 0.05, z + 0.05, FY1, 1.1);
      seg(M.plank, -ix, bx1, z0 - 0.6, z0, FY1, 1.1); seg(M.door, -ix, bx1 + 0.12, z0 - 0.68, z0, 1.1, 1.18);
      lvBox(1, -ix, bx1 + 0.12, z0 - 0.68, z0, 0.2); lvBox(1, bx0 - 0.1, bx1 + 0.12, z0, z1, 0.2);
      for (let k = 0; k < 5; k++) put(M.bronze, mug, at(F, bx1 - 0.15, 1.24, z0 + 0.4 + k * 0.7));
      for (const y of [1.5, 2.1, 2.7]) {
        seg(M.beam, -ix, -ix + 0.32, z0 + 0.1, z1, y, y + 0.05);
        for (let z = z0 + 0.3; z < z1 - 0.1; z += 0.22) put(bottle, new THREE.CylinderGeometry(0.04, 0.05, 0.26, 8), at(F, -ix + 0.16, y + 0.18, z));
      }
      for (const [z, s] of [[4.0, 0.9], [5.2, 0.9]]) { const G = at(F, -ix + 0.55, 0.42 + FY1, z, 0, 0, E); put(M.beam, new THREE.CylinderGeometry(0.34 * s, 0.34 * s, 0.9 * s, 14), G); for (const yy of [-0.3, 0.3]) put(M.iron, new THREE.TorusGeometry(0.37 * s, 0.018, 5, 20).rotateX(E), at(G, 0, yy * s, 0)); }
      put(plaque('酒吧'), new THREE.PlaneGeometry(1.2, 0.45), at(F, -ix + 0.06, 3.4, (z0 + z1) / 2, E));
      roundTable(-11.0, 5.0); roundTable(-10.6, 8.0);
      for (const [x, z] of [[-12.2, 5.6], [-11.6, 6.3], [-9.4, 8.4], [-11.8, 8.1], [-10.0, 6.9]]) stool(x, z);
    }

    // 倉庫・兌換（西後方）與素材收購（東後方）：L 形櫃台、後面的貨架
    const backCounter = (s, label) => {
      const cx = s * 14.6, rzz = -3.8;
      seg(M.plank, Math.min(cx - s * 0.35, cx + s * 0.35), Math.max(cx - s * 0.35, cx + s * 0.35), -iz, rzz, FY1, 1.05);
      seg(M.door, Math.min(cx - s * 0.42, cx + s * 0.45), Math.max(cx - s * 0.42, cx + s * 0.45), -iz, rzz + 0.08, 1.05, 1.13);
      seg(M.plank, Math.min(cx, s * ix), Math.max(cx, s * ix), rzz - 0.6, rzz, FY1, 1.05);
      seg(M.door, Math.min(cx, s * ix), Math.max(cx, s * ix), rzz - 0.68, rzz + 0.08, 1.05, 1.13);
      lvBox(1, Math.min(cx - s * 0.42, cx + s * 0.45), Math.max(cx - s * 0.42, cx + s * 0.45), -iz, rzz + 0.08, 0.2);
      lvBox(1, Math.min(cx, s * ix), Math.max(cx, s * ix), rzz - 0.68, rzz + 0.08, 0.2);
      put(plaque(label), new THREE.PlaneGeometry(1.7, 0.64), at(F, cx + s * 0.4, 3.0, (-iz + rzz) / 2 + 0.6, -s * E));
      put(M.beam, boxG(0.04, 0.74, 1.8), at(F, cx + s * 0.43, 3.0, (-iz + rzz) / 2 + 0.6));
      for (const y of [0.9, 1.7, 2.5]) seg(M.beam, Math.min(s * (ix - 0.5), s * ix), Math.max(s * (ix - 0.5), s * ix), -iz + 0.2, rzz - 0.9, y, y + 0.05);
      return cx;
    };
    {
      const cx = backCounter(-1, '倉庫・兌換');
      for (let k = 0; k < 7; k++) crateAt(-ix + 0.3 + (k % 2) * 0.1, -iz + 0.6 + k * 0.62, 0.42, 0.95 + (k % 3) * 0.8);
      for (let k = 0; k < 6; k++) put(book[k % 5], boxG(0.3, 0.3, 0.3), at(F, -ix + 0.25, 2.72, -iz + 0.8 + k * 0.7, k * 0.3));
      put(M.bronze, new THREE.CylinderGeometry(0.16, 0.18, 0.05, 12), at(F, cx + 0.05, 1.16, -6.0));                 // 秤盤
      put(M.paper, boxG(0.3, 0.6, 0.02), at(F, cx + 0.05, 1.14, -7.2, 0, -E));                                      // 寄存單
      for (let k = 0; k < 4; k++) put(M.iron, boxG(0.05, 0.12, 0.02), at(F, cx - 0.2, 1.5 + k * 0.14, -iz + 0.3));   // 鑰匙
    }
    {
      const cx = backCounter(1, '素材收購');
      put(M.pelt, new THREE.PlaneGeometry(1.4, 1.0), at(F, ix - 0.06, 2.0, -7.6, -E)); put(M.pelt, new THREE.PlaneGeometry(1.2, 0.9), at(F, ix - 0.06, 2.4, -5.9, -E));
      for (let k = 0; k < 3; k++) crateAt(ix - 0.6, -iz + 0.6 + k * 0.7, 0.55, FY1, k * 0.2);
      // 天平：立柱、橫桿、兩個秤盤
      const B = at(F, cx - 0.05, 1.13, -6.6);
      put(M.bronze, boxG(0.06, 0.45, 0.06), at(B, 0, 0.23, 0)); put(M.bronze, boxG(0.06, 0.03, 0.6), at(B, 0, 0.45, 0));
      for (const s of [-1, 1]) { put(M.bronze, new THREE.CylinderGeometry(0.1, 0.08, 0.03, 10), at(B, 0, 0.3, s * 0.28)); beam(B, M.iron, V(0, 0.45, s * 0.28), V(0, 0.31, s * 0.28), 0.006); }
      put(bone, new THREE.ConeGeometry(0.04, 0.24, 6).rotateZ(E), at(F, cx, 1.17, -7.6));
      put(M.paper, boxG(0.42, 0.012, 0.3), at(F, cx - 0.05, 1.14, -5.2, 0.2));
    }

    // 戰利品展示（東前方）：巨狼頭骨的石台、玻璃展示櫃、武器架、甲冑
    {
      const sx = 12.2, sz = 6.4;
      put(M.quoin, boxG(1.6, 0.9, 1.2), at(F, sx, 0.45, sz)); put(M.quoin, boxG(1.8, 0.1, 1.4), at(F, sx, 0.95, sz));
      const G = at(F, sx, 1.0, sz, PI);
      put(bone, new THREE.SphereGeometry(0.42, 12, 10).scale(1, 0.75, 1.1), at(G, 0, 0.3, -0.1));                // 頭骨
      put(bone, new THREE.ConeGeometry(0.26, 0.9, 10).rotateX(E).scale(1, 0.7, 1), at(G, 0, 0.18, 0.5));           // 吻部
      put(M.slit, new THREE.SphereGeometry(0.1, 8, 6), at(G, -0.17, 0.38, 0.22)); put(M.slit, new THREE.SphereGeometry(0.1, 8, 6), at(G, 0.17, 0.38, 0.22));
      for (const s of [-1, 1]) put(bone, new THREE.ConeGeometry(0.05, 0.3, 6).rotateX(PI), at(G, s * 0.12, 0.0, 0.7, 0.3));
      put(M.bronze, boxG(0.6, 0.18, 0.02), at(F, sx, 0.6, sz + 0.61));
      lvCirc(1, sx, sz, 1.1);
      // 玻璃展示櫃：木座、四根細柱、玻璃罩，裡面是一把斷掉的大劍與一副舊肩甲
      const C = at(F, 15.6, FY1, 3.6);
      put(M.beam, boxG(1.6, 0.8, 0.8), at(C, 0, 0.4, 0));
      for (const a of [-1, 1]) for (const b of [-1, 1]) put(M.bronze, boxG(0.04, 0.9, 0.04), at(C, a * 0.78, 1.25, b * 0.38));
      put(glass, boxG(1.56, 0.88, 0.76), at(C, 0, 1.25, 0)); put(M.beam, boxG(1.64, 0.06, 0.84), at(C, 0, 1.72, 0));
      put(M.iron, boxG(1.1, 0.06, 0.12), at(C, -0.1, 0.9, 0, 0, 0, 0.12)); put(M.iron, boxG(0.3, 0.05, 0.12), at(C, 0.58, 0.88, 0.02, 0.5));
      put(M.iron, new THREE.SphereGeometry(0.18, 10, 6, 0, PI * 2, 0, PI * 0.45), at(C, 0.45, 0.84, 0.05, 0, 0, 0, 1, 0.5, 1));
      lvBox(1, 14.8, 16.4, 3.2, 4.0, 0.2);
      // 武器架（東牆）
      for (const s of [-1, 1]) seg(M.beam, ix - 0.5, ix - 0.36, 6.4 + s * 1.3 - 0.06, 6.4 + s * 1.3 + 0.06, FY1, 2.0);
      for (const y of [0.45, 1.65]) seg(M.beam, ix - 0.5, ix - 0.4, 5.0, 7.0, y, y + 0.08);
      for (let k = 0; k < 4; k++) beam(F, k % 2 ? M.iron : M.beam, V(ix - 0.32, 0.2, 5.3 + k * 0.45), V(ix - 0.45, 2.1 + (k % 2) * 0.2, 5.3 + k * 0.45), 0.05);
      lvBox(1, ix - 0.65, ix, 5.0, 7.1, 0.2);
      armour(at(F, 9.4, FY1, 7.9, PI + 0.3)); lvCirc(1, 9.4, 7.9, 0.55);
      put(plaque('戰利品'), new THREE.PlaneGeometry(1.2, 0.45), at(F, sx, 1.45, sz + 0.62));
    }
    // 門內兩側的甲冑架
    for (const s of [-1, 1]) { armour(at(F, s * 3.0, FY1, iz - 0.8, PI)); lvCirc(1, s * 3.0, iz - 0.8, 0.55); }
    // 中央兩張長桌（沿 z）＋長凳
    for (const s of [-1, 1]) {
      const L = at(F, s * 4.4, 0, 2.2, E);
      put(M.door, boxG(4.4, 0.08, 1.0, 0.77, 0.38), at(L, 0, 0.8, 0));
      for (const k of [-1, 1]) { put(M.beam, boxG(0.12, 0.76, 0.8), at(L, k * 1.9, 0.38, 0)); put(M.door, boxG(4.2, 0.07, 0.32, 0.77, 0.38), at(L, 0, 0.46, k * 0.85)); for (const q of [-1.7, 0, 1.7]) put(M.beam, boxG(0.08, 0.43, 0.28), at(L, q, 0.22, k * 0.85)); }
      for (let k = 0; k < 5; k++) put(M.bronze, mug, at(L, -1.6 + k * 0.8, 0.9, (k % 2 - 0.5) * 0.4));
      put(M.paper, boxG(0.5, 0.012, 0.36), at(L, 0.4, 0.85, 0.05, 0.2));
      lvBox(1, s * 4.4 - 1.25, s * 4.4 + 1.25, 0.0, 4.4, 0.15);
    }
    // 石柱（撐二樓）：兩排各三根
    for (const x of [-7.6, 7.6]) for (const z of [-2.0, 2.4, 6.6]) {
      put(M.quoin, boxG(1.0, 0.34, 1.0), at(F, x, 0.22, z));
      put(M.wall, new THREE.CylinderGeometry(0.36, 0.4, yT1 - 1.05, 14), at(F, x, 0.39 + (yT1 - 1.05) / 2, z));
      put(M.quoin, boxG(0.95, 0.34, 0.95), at(F, x, yT1 - 0.65, z));
      lvCirc(1, x, z, 0.6);
    }
    // 吊燈：中央大燈（兩圈）＋兩側小燈
    const chandelier = (x, z, r, rings) => {
      const cy = yT1 - 2.0;
      for (let q = 0; q < rings; q++) {
        const rr = r * (1 - q * 0.42), yy = cy + q * 0.5;
        put(M.iron, new THREE.TorusGeometry(rr, 0.045, 6, 32).rotateX(E), at(F, x, yy, z));
        const n = Math.round(rr * 10);
        for (let k = 0; k < n; k++) { const a = k / n * PI * 2; put(M.lamp, new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), at(F, x + Math.cos(a) * rr, yy + 0.1, z + Math.sin(a) * rr)); }
      }
      for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2; beam(F, M.iron, V(x + Math.cos(a) * r, cy, z + Math.sin(a) * r), V(x, yT1 - 0.48, z), 0.015); }
    };
    chandelier(0, 2.2, 1.6, 2); chandelier(-11.5, 1.6, 1.0, 1); chandelier(11.5, 1.6, 1.0, 1);
    const hall = new THREE.PointLight(0xffb468, 0, 30, 1.2); scene.add(hall);
    lights.push({ light: hall, base: 14, flicker: 0.25, pos1: toWorld(F, 0, yT1 - 2.3, 1.6), pos2: toWorld(F, 0, FY2 + 3.2, -2.8) });
    hall.position.copy(lights[lights.length - 1].pos1);
    for (const s of [-1, 1]) hangBanner(F, s * 7.2, yT1 - 0.4, -iz - 0.1, 1.4, 2.4);
    put(M.cloth, new THREE.PlaneGeometry(4.2, 4.2).rotateX(-E), at(F, -10.8, FY1 + 0.01, 6.4));
    put(M.cloth, new THREE.PlaneGeometry(3.6, 3.0).rotateX(-E), at(F, 13.8, FY1 + 0.01, 5.0));
  }

  // ---------------- 二樓：榮譽迴廊、隔牆（三道門）、公會長辦公室、作戰室、檔案室 ----------------
  {
    const Y2 = FY2, PH = yT2 - 0.44 - Y2, DHI = 2.7;
    const mid = 6.5;                                                          // 辦公室左右隔牆的 |x|
    // 隔牆：沿 z＝0 橫貫整層，三個門洞（檔案室、辦公室、作戰室）；辦公室左右兩道牆
    const doors = [-12.5, 0, 12.5];
    let x = -ix;
    for (const dx of [...doors, ix + DOORW]) {
      const a = x, b = dx - DOORW;
      if (b > a) { seg(M.plank, a, b, -PW, PW, Y2, Y2 + PH); lvBox(2, a, b, -PW, PW, 0.1); }
      x = dx + DOORW;
    }
    for (const dx of doors) {
      seg(M.plank, dx - DOORW, dx + DOORW, -PW, PW, Y2 + DHI, Y2 + PH);
      for (const s of [-1, 1]) seg(M.beam, dx + s * DOORW - 0.1, dx + s * DOORW + 0.1, -PW - 0.06, PW + 0.06, Y2, Y2 + DHI + 0.15);
      seg(M.beam, dx - DOORW - 0.1, dx + DOORW + 0.1, -PW - 0.06, PW + 0.06, Y2 + DHI, Y2 + DHI + 0.2);
    }
    for (const s of [-1, 1]) { seg(M.plank, Math.min(s * (mid - PW), s * (mid + PW)), Math.max(s * (mid - PW), s * (mid + PW)), PW, iz, Y2, Y2 + PH); lvBox(2, Math.min(s * (mid - PW), s * (mid + PW)), Math.max(s * (mid - PW), s * (mid + PW)), PW, iz, 0.1); }
    // 隔牆上的護牆板與腰線（兩面）
    for (const z of [-PW - 0.02, PW + 0.02]) { seg(M.beam, -ix, ix, z - 0.02, z + 0.02, Y2 + 1.0, Y2 + 1.08); seg(M.beam, -ix, ix, z - 0.02, z + 0.02, Y2 + PH - 0.1, Y2 + PH); }
    // 辦公室的門：一扇往內半開的木門
    { const G = at(F, -DOORW + 0.05, Y2 + 0.02, PW, 1.1); put(M.door, boxG(2 * DOORW - 0.1, DHI - 0.05, 0.08, 0.77, 0.38), at(G, DOORW - 0.05, (DHI - 0.05) / 2, 0)); for (const yy of [0.5, DHI - 0.5]) put(M.iron, boxG(1.4, 0.06, 0.1), at(G, 0.8, yy, 0)); }
    put(plaque('公會長室'), new THREE.PlaneGeometry(1.4, 0.52), at(F, 0, Y2 + DHI + 0.55, -PW - 0.03, PI));
    put(plaque('作戰室'), new THREE.PlaneGeometry(1.2, 0.45), at(F, 12.5, Y2 + DHI + 0.55, -PW - 0.03, PI));
    put(plaque('檔案室'), new THREE.PlaneGeometry(1.2, 0.45), at(F, -12.5, Y2 + DHI + 0.55, -PW - 0.03, PI));

    // 榮譽迴廊：長椅、歷代討伐垂旗、樓梯口兩側的甲冑、壁爐煙囪上的狼王頭顱
    for (const s of [-1, 1]) {
      const bxx = s * 7.0;
      seg(M.door, bxx - 1.4, bxx + 1.4, -1.0, -0.55, Y2 + 0.44, Y2 + 0.5); for (const q of [-1.2, 1.2]) seg(M.beam, bxx + q - 0.04, bxx + q + 0.04, -0.95, -0.6, Y2, Y2 + 0.44);
      lvBox(2, bxx - 1.4, bxx + 1.4, -1.0, -0.55, 0.15);
      armour(at(F, s * 3.6, Y2, SZ + 0.9, 0)); lvCirc(2, s * 3.6, SZ + 0.9, 0.55);
    }
    for (const x of [-17.2, -15.2, 15.2, 17.2]) hangBanner(F, x, yT2 - 0.6, -iz - 0.1, 1.1, 2.4);
    for (const x of [-6.0, 6.0]) {                                                // 樓梯平台上方的大畫框（第 25、27 層的討伐）
      seg(M.beam, x - 1.5, x + 1.5, -iz, -iz + 0.08, Y2 + 1.4, Y2 + 3.4);
      put(x < 0 ? M.formation : M.board, new THREE.PlaneGeometry(2.7, 1.75), at(F, x, Y2 + 2.4, -iz + 0.1));
    }
    { const G = at(F, ix - 0.72, Y2 + 2.1, fz, -E);
      put(M.beam, new THREE.CylinderGeometry(0.75, 0.75, 0.08, 7).rotateX(E), at(G, 0, 0, 0.04));
      put(fur, new THREE.SphereGeometry(0.38, 12, 10).scale(1, 0.9, 1.1), at(G, 0, 0.0, 0.36));
      put(fur, new THREE.ConeGeometry(0.19, 0.6, 10).rotateX(E), at(G, 0, -0.08, 0.86));
      for (const s of [-1, 1]) { put(fur, new THREE.ConeGeometry(0.1, 0.32, 6), at(G, s * 0.22, 0.37, 0.34, 0, 0, -s * 0.3)); put(M.lamp, new THREE.SphereGeometry(0.038, 8, 6), at(G, s * 0.14, 0.08, 0.66)); put(M.paper, new THREE.ConeGeometry(0.027, 0.14, 6).rotateX(PI), at(G, s * 0.07, -0.25, 1.0)); }
      for (const s of [-1, 1]) beam(G, M.iron, V(-1.5 * s, -1.1, 0.06), V(1.5 * s, 1.1, 0.06), 0.035); }
    put(X.clothRed, new THREE.PlaneGeometry(2.2, -SZ - 0.6).rotateX(-E), at(F, 0, Y2 + 0.012, (SZ - 0.6) / 2));
    put(X.clothRed, new THREE.PlaneGeometry(2 * ix - 1, 2.4).rotateX(-E), at(F, 0, Y2 + 0.012, (SZ - PW) / 2));

    // 公會長辦公室：辦公桌（背對陽台門、面向房門）、訪客椅、兩面書牆、櫃子、沙發與矮桌
    const dz0 = 5.6, dz1 = 6.6;
    seg(M.door, -1.7, 1.7, dz0, dz1, Y2 + 0.76, Y2 + 0.84);
    for (const s of [-1, 1]) seg(M.beam, s > 0 ? 1.05 : -1.65, s > 0 ? 1.65 : -1.05, dz0 + 0.05, dz1 - 0.05, Y2, Y2 + 0.76);
    seg(M.beam, -1.05, 1.05, dz0 + 0.07, dz0 + 0.15, Y2 + 0.3, Y2 + 0.76);
    put(M.formation, new THREE.PlaneGeometry(0.95, 0.6).rotateX(-E), at(F, 0.3, Y2 + 0.85, 6.1, PI + 0.1));
    for (let k = 0; k < 4; k++) put(M.paper, boxG(0.3, 0.012, 0.22), at(F, -0.9, Y2 + 0.85 + k * 0.012, 6.0, k * 0.15));
    put(M.iron, new THREE.CylinderGeometry(0.035, 0.04, 0.07, 8), at(F, -0.4, Y2 + 0.88, 6.35));
    put(M.lamp, new THREE.CylinderGeometry(0.035, 0.035, 0.2, 8), at(F, 1.35, Y2 + 0.94, 6.35));
    lvBox(2, -1.7, 1.7, dz0, dz1, 0.25);
    { const C = at(F, 0, Y2, 7.4, PI); put(X.red, boxG(0.7, 0.08, 0.6), at(C, 0, 0.5, 0)); put(X.red, boxG(0.7, 1.1, 0.1), at(C, 0, 1.0, -0.3)); for (const a of [-1, 1]) for (const b of [-1, 1]) put(M.beam, boxG(0.06, 0.5, 0.06), at(C, a * 0.28, 0.25, b * 0.25)); }
    for (const s of [-1, 1]) { const C = at(F, s * 0.95, Y2, 4.3, s * 0.25); put(M.door, boxG(0.5, 0.06, 0.5), at(C, 0, 0.48, 0)); put(M.door, boxG(0.5, 0.7, 0.06), at(C, 0, 0.85, -0.22)); for (const a of [-1, 1]) for (const b of [-1, 1]) put(M.beam, boxG(0.05, 0.48, 0.05), at(C, a * 0.2, 0.24, b * 0.2)); lvCirc(2, s * 0.95, 4.3, 0.4); }
    shelf(-mid + PW, -mid + PW + 0.42, 1.2, 8.4, 'z', 1, Y2, 2);
    shelf(mid - PW - 0.42, mid - PW, 1.2, 3.6, 'z', -1, Y2, 2);
    { // 右牆：聯隊章程（裱框）與一張沙發
      seg(M.beam, mid - PW - 0.06, mid - PW, 4.6, 6.4, Y2 + 1.3, Y2 + 2.9);
      put(M.paper, new THREE.PlaneGeometry(1.5, 1.4), at(F, mid - PW - 0.07, Y2 + 2.1, 5.5, -E));
      const S = at(F, mid - 1.0, Y2, 7.6, -E);
      put(X.red, boxG(2.0, 0.42, 0.8), at(S, 0, 0.3, 0)); put(X.red, boxG(2.0, 0.6, 0.18), at(S, 0, 0.7, -0.35));
      for (const s of [-1, 1]) put(M.beam, boxG(0.16, 0.6, 0.8), at(S, s * 1.0, 0.4, 0));
      lvBox(2, mid - 1.5, mid - PW, 6.5, 8.7, 0.1);
      put(M.door, boxG(0.9, 0.05, 0.6), at(F, mid - 2.2, Y2 + 0.45, 7.6)); for (const a of [-1, 1]) put(M.beam, boxG(0.06, 0.43, 0.5), at(F, mid - 2.2 + a * 0.38, Y2 + 0.22, 7.6));
      lvBox(2, mid - 2.7, mid - 1.7, 7.25, 7.95, 0.1);
    }
    put(X.clothRed, new THREE.PlaneGeometry(6.0, 5.2).rotateX(-E), at(F, 0, Y2 + 0.012, 5.0));
    for (const s of [-1, 1]) hangBanner(F, s * 1.9, yT2 - 0.5, iz - 0.24, 1.0, 2.4);
    put(M.iron, boxG(0.06, 0.06, 0.3), at(F, 0, Y2 + PH - 0.4, PW + 0.15)); put(M.lamp, boxG(0.16, 0.24, 0.16), at(F, 0, Y2 + PH - 0.6, PW + 0.3));

    // 作戰室：陣形地圖桌、書架、武器架、塔盾
    seg(M.beam, 10.8, 14.2, 3.9, 5.5, Y2 + 0.8, Y2 + 0.88);
    for (const [xx, zz] of [[10.9, 4.0], [14.1, 4.0], [10.9, 5.4], [14.1, 5.4]]) seg(M.beam, xx - 0.05, xx + 0.05, zz - 0.05, zz + 0.05, Y2, Y2 + 0.8);
    put(M.formation, new THREE.PlaneGeometry(3.2, 1.5).rotateX(-E), at(F, 12.5, Y2 + 0.89, 4.7));
    for (let k = 0; k < 12; k++) put(k % 3 ? M.iron : M.rust, new THREE.CylinderGeometry(0.03, 0.035, 0.07, 8), at(F, 11.2 + (k % 6) * 0.48, Y2 + 0.92, 4.2 + Math.floor(k / 6) * 0.7));
    lvBox(2, 10.8, 14.2, 3.9, 5.5, 0.25);
    shelf(ix - 0.42, ix, 0.4, 3.8, 'z', -1, Y2, 2);
    for (const s of [-1, 1]) seg(M.beam, mid + PW, mid + PW + 0.14, 4.5 + s * 1.2 - 0.06, 4.5 + s * 1.2 + 0.06, Y2, Y2 + 2.0);
    for (const y of [0.45, 1.65]) seg(M.beam, mid + PW, mid + PW + 0.1, 3.2, 5.8, Y2 + y, Y2 + y + 0.08);
    for (let k = 0; k < 5; k++) beam(F, k % 2 ? M.iron : M.beam, V(mid + PW + 0.2, Y2 + 0.2, 3.5 + k * 0.5), V(mid + PW + 0.08, Y2 + 2.1, 3.5 + k * 0.5), 0.05);
    lvBox(2, mid + PW, mid + PW + 0.4, 3.2, 5.8, 0.15);
    put(M.cloth, new THREE.PlaneGeometry(4.4, 3.0).rotateX(-E), at(F, 12.5, Y2 + 0.012, 4.7));
    // 檔案室：兩面書牆、閱讀桌、備用甲冑、長椅
    shelf(-ix, -ix + 0.42, 0.4, 6.6, 'z', 1, Y2, 2);
    shelf(-11.4, -mid - PW - 0.3, PW, PW + 0.42, 'x', 1, Y2, 2);
    seg(M.door, -12.2, -9.6, 3.8, 5.0, Y2 + 0.76, Y2 + 0.84);
    for (const [xx, zz] of [[-12.1, 3.9], [-9.7, 3.9], [-12.1, 4.9], [-9.7, 4.9]]) seg(M.beam, xx - 0.05, xx + 0.05, zz - 0.05, zz + 0.05, Y2, Y2 + 0.76);
    for (let k = 0; k < 6; k++) put(book[k % 5], boxG(0.24, 0.06, 0.32), at(F, -11.5 + (k % 2) * 0.1, Y2 + 0.88 + Math.floor(k / 2) * 0.06, 4.3, k * 0.3));
    put(M.paper, boxG(0.5, 0.01, 0.36), at(F, -10.4, Y2 + 0.85, 4.5, 0.3));
    put(M.lamp, new THREE.CylinderGeometry(0.035, 0.035, 0.2, 8), at(F, -10.0, Y2 + 0.94, 4.1));
    lvBox(2, -12.2, -9.6, 3.8, 5.0, 0.3);
    armour(at(F, -8.0, Y2, 6.4, PI + 0.4)); lvCirc(2, -8.0, 6.4, 0.55);
    put(M.cloth, new THREE.PlaneGeometry(4.0, 3.0).rotateX(-E), at(F, -10.9, Y2 + 0.012, 4.4));
    for (const xx of [-16.0, -9.0, 9.0, 16.0]) { put(M.iron, boxG(0.06, 0.06, 0.3), at(F, xx, Y2 + 2.5, -iz + 0.15)); put(M.lamp, boxG(0.14, 0.2, 0.14), at(F, xx, Y2 + 2.62, -iz + 0.28)); }
  }

  // ---------------- 站位（NPC）、互動點、樓層控制 ----------------
  const yW = (y) => Y + y;
  spot('mira', F, 0.8, -5.9, 0); out.spots.mira.y = yW(FY1);
  spot('brand', F, ix - 2.6, fz, E); out.spots.brand.y = yW(FY1);
  spot('kai', F, -11.0, 3.65, 0); out.spots.kai.y = yW(FY1);
  spot('flo', F, -9.65, 5.55, Math.atan2(-1.35, -0.55)); out.spots.flo.y = yW(FY1);
  spot('grayOffice', F, 0, 7.3, PI); out.spots.grayOffice.y = yW(FY2);
  spot('hqVia', F, 0, zf + 7.0, PI); out.spots.hqVia.y = Y;

  const inBalcony = (lx, lz) => Math.abs(lx) < BW - 0.15 && lz >= iz && lz < BZ + 0.05;
  const storey = makeStorey({
    Y, FY1, FY2, OX, OZ, RY, ix, iz,
    inStairs: (lx, lz) => lz < SZ && Math.abs(lx) >= LAND && Math.abs(lx) <= S0 + 0.15,
    ramp: (lx) => FY1 + Math.max(0, Math.min(1, (S0 - Math.abs(lx)) / (S0 - LAND))) * (FY2 - FY1),
    upper: (lx) => Math.abs(lx) < (S0 + LAND) / 2,
    inExtra: inBalcony
  });
  out.levels.push(storey);
  const toLocal = storey.toLocal;
  out.hq = {
    storey, door, lights, L1, L2, ix, iz, y: Y, FY1: Y + FY1, FY2: Y + FY2, ceil1: Y + yT1 - 0.5, ceil2: Y + yT2 - 0.5,
    toLocal, inInterior: (x, z) => { const [lx, lz] = toLocal(x, z); return storey.inLocal(lx, lz, -0.05); },
    contains: (x, z) => { const [lx, lz] = toLocal(x, z); return storey.inLocal(lx, lz) || inBalcony(lx, lz); },
    // 二樓的房間（本地座標）：相機不會穿過隔牆
    rooms2: [
      { x0: -6.5 + PW, x1: 6.5 - PW, z0: PW, z1: iz },
      { x0: 6.5 + PW, x1: ix, z0: PW, z1: iz },
      { x0: -ix, x1: -6.5 - PW, z0: PW, z1: iz },
      { x0: -ix, x1: ix, z0: -iz, z1: -PW }
    ],
    centre: toWorld(F, 0, 0, 0), paneMat: M.pane,
    points: {
      door: { p: toWorld(F, 0, 0, iz + 0.25), reach: 2.8, lv: 1 },
      board: { p: toWorld(F, -ix + 1.0, 0, bz), reach: 1.6, lv: 1 },
      ranks: { p: toWorld(F, -ix + 1.0, 0, rz), reach: 1.4, lv: 1 },
      storage: { p: toWorld(F, -13.5, 0, -6.6), reach: 1.4, lv: 1 },
      buyback: { p: toWorld(F, 13.5, 0, -6.6), reach: 1.4, lv: 1 },
      relic: { p: toWorld(F, 12.2, 0, 7.8), reach: 1.4, lv: 1 },
      desk: { p: toWorld(F, 0, 0, 4.9), reach: 1.2, lv: 2 },
      map: { p: toWorld(F, 12.5, 0, 3.1), reach: 1.4, lv: 2 },
      trophy: { p: toWorld(F, ix - 1.8, 0, fz), reach: 1.6, lv: 2 }
    }
  };
}
