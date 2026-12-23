// 第 028 層主城「黑岩關」擴建街區【本計畫原創】（floors/floor-028/README.md §1；2026-12 擴建）。
// 舊城核心（城門、轉移門廣場、公會聯絡所、鍛冶場、道具屋）原地不動；城牆往西、東、南推出去後多出三個街區。
// 廣場正南（原本狼燈亭的位置）改成城鎮門面「鐵爪聯隊本部」（town-guild.js，第二版放大成約兩倍），
// 狼燈亭移到東側市場街（從北城門往南走的左手邊）、改成兩層民宿（town-inn.js）；本部兩旁換成造型不同的建築。
//   西側工匠街：黑鋼甲冑（裝備店）、鞣皮坊、木工坊、倉庫、馬廄
//   東側市場街：炭火亭（餐館）、麵包坊、藥草舖、狼燈亭（民宿）、市集攤位
//   本部兩旁：西邊圓塔（地圖師之塔）與 L 形雙屋；東邊市場會館（開放式木構、四坡頂）與裁縫屋（四坡頂、二樓陽台）
//   南側：本部後方的狼牙碑廣場、訓練場、風信禮拜堂、浴場、民宅
// 全部程序化幾何，沿用 town.js 的小工具與材質（靜態零件照樣合併進同材質的網格）。AI-assisted（Claude），human_curator: @clktease。

import { buildGuildHall } from './town-guild.js';
import { USE_TRIPO, placeProp } from './tripo-models.js';
import { buildShops } from './town-shops.js';

export function buildDistricts(K) {
  const { THREE, scene, town, Y, M, put, T, at, V, boxG, beam, toWorld, boxCollider, spot, house, hipRoof, windowAt, door, chimney, wallLantern, barrel, crate, woodpile, signMat, guildBannerTexture, colliders, anim, rand, out } = K;
  const PI = Math.PI, E = PI / 2, W = -PI / 2;            // 正面朝東（+x）／朝西（-x）
  const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  const X = {
    hay: mat({ map: M.pelt.map, color: 0xc9a55a, roughness: 1 }),
    red: mat({ color: 0x9e2a22, roughness: 0.6 }), green: mat({ color: 0x5f8a3a, roughness: 0.8 }), orange: mat({ color: 0xd88a2e, roughness: 0.7 }),
    loaf: mat({ color: 0xb87a3e, roughness: 0.85 }), purple: mat({ color: 0x6a3d6e, roughness: 0.75 }), fish: mat({ color: 0x8e9aa2, roughness: 0.4, metalness: 0.3 }),
    clothBlue: mat({ map: M.cloth.map, color: 0x4f6a8e, side: THREE.DoubleSide }), clothRed: mat({ map: M.cloth.map, color: 0x8e3a2e, side: THREE.DoubleSide }),
    clothGreen: mat({ map: M.cloth.map, color: 0x55714a, side: THREE.DoubleSide }), clothCream: mat({ map: M.cloth.map, color: 0xd8c8a0, side: THREE.DoubleSide }),
    vat: mat({ color: 0x3a2a1c, roughness: 0.2, metalness: 0.1 }), straw: mat({ color: 0xb89a58, roughness: 1 }),
    target: mat({ color: 0xd9ceb2, roughness: 0.95 }), dirt: mat({ map: M.pelt.map, color: 0x8a7656, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), ring: mat({ color: 0x7d1c16, roughness: 0.8 })
  };
  const banner = new THREE.MeshStandardMaterial({ map: guildBannerTexture(), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide });
  const P = (F, x, z) => { const p = toWorld(F, x, 0, z); return [p.x, p.z]; };

  // ---------------- 小工具 ----------------
  const strip = (cx, cz, w, l, ry = 0) => {
    const g = new THREE.PlaneGeometry(w, l); g.rotateX(-PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2.4, uv.getY(i) * l / 2.4);
    put(M.cobble, g, T(cx, Y + 0.025, cz, ry));
  };
  const lampPost = (x, z) => {
    const F = T(x, Y, z, rand() * 6);
    put(M.quoin, new THREE.CylinderGeometry(0.22, 0.28, 0.4, 8), at(F, 0, 0.2, 0));
    put(M.iron, new THREE.CylinderGeometry(0.05, 0.07, 3.2, 8), at(F, 0, 1.9, 0));
    wallLantern(F, 0, 3.1, -0.05);
    colliders.push({ x, z, r: 0.4 });
  };
  /** 木柵：柱＋兩道橫木；碰撞沿線放小圓。 */
  const fence = (ax, az, bx, bz, h = 1.1) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.2));
    for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
      put(M.beam, boxG(0.16, h + 0.1, 0.16), T(x, Y + (h + 0.1) / 2, z, rand() * 0.2));
    }
    for (const y of [h * 0.45, h * 0.9]) beam(new THREE.Matrix4(), M.beam, V(ax, Y + y, az), V(bx, Y + y, bz), 0.09, 0.07);
    const m = Math.ceil(L / 0.7); for (let i = 0; i <= m; i++) colliders.push({ x: ax + (bx - ax) * i / m, z: az + (bz - az) * i / m, r: 0.3 });
  };
  /** 戶外木桌與兩條長凳（F 的 x 軸是桌子長邊）。 */
  const picnic = (F) => {
    put(M.door, boxG(1.8, 0.08, 0.8, 0.77, 0.38), at(F, 0, 0.78, 0));
    for (const s of [-1, 1]) {
      put(M.beam, boxG(0.1, 0.74, 0.7), at(F, s * 0.7, 0.37, 0));
      put(M.door, boxG(1.7, 0.07, 0.3, 0.77, 0.38), at(F, 0, 0.45, s * 0.72));
      for (const k of [-1, 1]) put(M.beam, boxG(0.08, 0.42, 0.26), at(F, k * 0.65, 0.21, s * 0.72));
    }
    const [x, z] = P(F, 0, 0); colliders.push({ x, z, r: 1.05 });
  };
  const hayBale = (x, z, ry = 0, y0 = 0) => {
    put(X.hay, new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14).rotateZ(PI / 2), T(x, Y + y0 + 0.55, z, ry));
    if (!y0) colliders.push({ x, z, r: 0.75 });
  };
  /** 市集攤位：四柱、斜布棚、櫃台與一盤盤貨（goods：材質清單）。正面朝 F 的 +z。 */
  const stall = (x, z, ry, cloth, goods) => {
    const F = T(x, Y, z, ry), w = 2.6, d = 1.5;
    for (const sx of [-1, 1]) for (const [sz, h] of [[-1, 2.6], [1, 2.2]]) beam(F, M.beam, V(sx * w / 2, 0, sz * d / 2), V(sx * w / 2, h, sz * d / 2), 0.12);
    const g = new THREE.PlaneGeometry(w + 0.5, d + 0.7, 6, 2); g.rotateX(-PI / 2 + 0.26);
    put(cloth, g, at(F, 0, 2.48, 0.05));
    for (let k = 0; k < 6; k++) put(cloth, new THREE.PlaneGeometry(0.5, 0.26), at(F, -w / 2 + 0.1 + k * 0.52, 2.05, d / 2 + 0.38, 0, 0.05, 0));
    put(M.door, boxG(w, 0.9, 0.7, 0.77, 0.38), at(F, 0, 0.45, d / 2 - 0.35));
    put(M.beam, boxG(w + 0.1, 0.06, 0.8), at(F, 0, 0.93, d / 2 - 0.35));
    goods.forEach((gm, i) => {
      const cx = -w / 2 + 0.45 + i * ((w - 0.9) / Math.max(1, goods.length - 1));
      put(M.beam, boxG(0.6, 0.12, 0.5), at(F, cx, 1.02, d / 2 - 0.35));
      for (let k = 0; k < 7; k++) {
        const geo = gm === X.loaf ? new THREE.CapsuleGeometry(0.06, 0.16, 3, 6).rotateZ(PI / 2) : gm === X.fish ? new THREE.ConeGeometry(0.05, 0.3, 5).rotateZ(PI / 2) : new THREE.SphereGeometry(0.075, 7, 5);
        put(gm, geo, at(F, cx + (k % 4 - 1.5) * 0.13, 1.14 + Math.floor(k / 4) * 0.07, d / 2 - 0.35 + (k % 2 - 0.5) * 0.18, rand() * 3));
      }
    });
    crate(...P(F, w / 2 + 0.5, -0.2), 0.6, rand());
    const [cx, cz] = P(F, 0, 0); colliders.push({ x: cx, z: cz, r: 1.25 });
    return F;
  };
  /** 吊在牆上的公會垂旗（F 的正面 z=zf）。 */
  const hangBanner = (F, x, y, zf, w = 1.1, h = 2.2) => {
    const g = new THREE.PlaneGeometry(w, h, 1, 6);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.04 * Math.sin(p.getY(i) * 3 + x));
    g.computeVertexNormals();
    put(banner, g, at(F, x, y - h / 2, zf + 0.12));
    beam(F, M.iron, V(x - w / 2 - 0.12, y + 0.05, zf + 0.14), V(x + w / 2 + 0.12, y + 0.05, zf + 0.14), 0.05);
  };
  const shopHouse = (x, z, ry, o, extras) => {
    const F = T(x, Y, z, ry);
    const H = house(F, { lit: 0.75, ...o });
    extras && extras(F, H);
    return F;
  };
  // 第三階段：炭火亭與黑鋼甲冑可以進門，麵包坊與藥草舖開對外窗口（town-shops.js）
  const SH = buildShops(K, { X });

  // ================= 街道：西街、東街、南大道、廣場兩側的橫巷、本部前庭與兩側的小巷 =================
  strip(-37, 189, 4, 86); strip(37, 189, 4, 86);
  strip(-24.5, 180.5, 3.6, 21, E); strip(23, 180.5, 3.6, 24, E);
  strip(-25.5, 210, 4, 27, E); strip(33.5, 210, 4, 43, E);
  strip(0, 183.4, 24, 5, E);
  strip(-21.8, 199, 2.6, 22); strip(21.8, 199, 2.6, 22);
  for (const [x, z] of [[-40, 150], [-40, 166], [-40, 184], [-40, 200], [-40, 218], [-40, 232],
    [34.6, 150], [34.6, 166], [34.6, 197], [34.6, 216], [34.6, 232],
    [-14, 212.4], [14, 211.6], [-24.6, 210.6], [25.0, 210.6], [40.4, 212.0], [-13, 182], [14.6, 184.4]]) lampPost(x, z);

  // ================= 西側工匠街（正面朝東） =================
  // 黑鋼甲冑（裝備店）：店門口的兩具甲冑架與盾牌
  shopHouse(-47, 154, E, { w: 10, d: 8, h1: 3.6, h2: 2.8, doorX: 1.8, chim: [-1], sign: 'armor', lit: 0.9, hollow: true }, (F, H) => {
    SH.armor(F, H);
    for (const sx of [-3.2, -1.2]) {
      const A = at(F, sx, 0, 5.3);
      put(M.beam, boxG(0.5, 0.1, 0.5), at(A, 0, 0.05, 0));
      put(M.beam, boxG(0.08, 1.3, 0.08), at(A, 0, 0.7, 0));
      put(M.iron, new THREE.CylinderGeometry(0.28, 0.22, 0.62, 8), at(A, 0, 1.38, 0));
      for (const s of [-1, 1]) put(M.iron, new THREE.SphereGeometry(0.15, 8, 6), at(A, s * 0.3, 1.62, 0));
      put(M.iron, new THREE.SphereGeometry(0.16, 10, 8, 0, PI * 2, 0, PI * 0.6), at(A, 0, 1.78, 0));
      put(M.rust, boxG(0.04, 0.3, 0.12), at(A, 0, 1.86, 0.08));
      const [x, z] = P(A, 0, 0); colliders.push({ x, z, r: 0.45 });
    }
    const S = at(F, 3.6, 2.2, 4.05);
    put(M.iron, new THREE.CylinderGeometry(0.5, 0.5, 0.06, 16).rotateX(PI / 2), S);
    put(M.rust, new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10).rotateX(PI / 2), at(S, 0, 0, 0.03));
  });
  // 鞣皮坊：前院的晾皮架與鞣皮缸
  shopHouse(-48.5, 172, E, { w: 9, d: 7, h1: 3.2, h2: 0, doorX: -1.5, chim: [1], sign: 'tannery' }, (F) => {
    for (const z of [-3, 1.8]) {
      const R = at(F, z, 0, 5.3, E);
      for (const s of [-1, 1]) beam(R, M.beam, V(0, 0, s * 0.9), V(0, 2.1, s * 0.9), 0.12);
      beam(R, M.beam, V(0, 2.0, -1.0), V(0, 2.0, 1.0), 0.1);
      for (const s of [-0.45, 0.45]) put(M.pelt, new THREE.PlaneGeometry(0.75, 1.3, 2, 3), at(R, 0.04, 1.3, s, E));
      const [x, z2] = P(R, 0, 0); colliders.push({ x, z: z2, r: 0.9 });
    }
    for (const z of [-0.6, 4.1]) {
      const [x, zz] = P(F, z, 4.9);
      put(M.beam, new THREE.CylinderGeometry(0.55, 0.5, 0.7, 14, 1, true), T(x, Y + 0.35, zz));
      put(M.iron, new THREE.TorusGeometry(0.55, 0.03, 5, 18).rotateX(PI / 2), T(x, Y + 0.68, zz));
      put(X.vat, new THREE.CircleGeometry(0.52, 14).rotateX(-PI / 2), T(x, Y + 0.6, zz));
      colliders.push({ x, z: zz, r: 0.7 });
    }
  });
  // 木工坊：原木堆、鋸台、刨花
  shopHouse(-47, 189, E, { w: 10, d: 8, h1: 3.4, h2: 2.4, doorX: 2.2, chim: [1], sign: 'carpenter' }, (F) => {
    const L = at(F, -2.6, 0, 5.0);
    const log = new THREE.CylinderGeometry(0.16, 0.18, 3.2, 8).rotateZ(E);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) put(M.bark, log, at(L, 0, 0.18 + r * 0.31, (k - (3 - r) / 2) * 0.36));
    for (const x of [-1, 0, 1]) { const [wx, wz] = P(L, x, 0); colliders.push({ x: wx, z: wz, r: 0.75 }); }
    const S = at(F, 3.9, 0, 5.2);
    for (const s of [-1, 1]) for (const k of [-1, 1]) beam(S, M.beam, V(s * 0.5, 0, k * 0.25), V(s * 0.45, 0.75, 0), 0.07);
    put(M.plank, boxG(2.2, 0.08, 0.3), at(S, 0.2, 0.8, 0));
    put(M.iron, boxG(0.6, 0.12, 0.01), at(S, 0.5, 0.92, 0.05, 0, 0, -0.3));
    { const [x, z] = P(S, 0, 0); colliders.push({ x, z, r: 0.8 }); }
  });
  // 倉庫：高石牆、大門、門口的貨箱
  shopHouse(-47.5, 207, E, { w: 12, d: 9, h1: 5.0, h2: 0, pitch: 0.55, doorX: 0, chim: [], sign: 'store', lit: 0.3 }, (F) => {
    for (const [x, z, s] of [[-4.2, 5.2, 0.8], [-4.2, 6.1, 0.7], [-3.3, 5.3, 0.75], [4.0, 5.3, 0.8], [3.9, 5.3, 0.65]]) { const [wx, wz] = P(F, x, z); crate(wx, wz, s, rand() * 0.3); }
    { const [wx, wz] = P(F, -4.2, 5.2); crate(wx, wz, 0.6, 0.2, 0.8); }
    for (const z of [2.6, -2.6]) { const [x, zz] = P(F, z, 5.2); barrel(x, zz, 0.9); }
  });
  // 馬廄：開放式棚、乾草、飼料槽、圍欄
  {
    const F = T(-49, Y, 225, E), w = 12, d = 6, h = 3.2;
    put(M.wall, boxG(w, h, 0.5), at(F, 0, h / 2, -d / 2));
    for (const s of [-1, 1]) put(M.plank, boxG(0.25, h, d, 0.77, 0.38), at(F, s * w / 2, h / 2, 0));
    for (const x of [-w / 2, -2, 2, w / 2]) beam(F, M.beam, V(x, 0, d / 2), V(x, h, d / 2), 0.26);
    for (const x of [-2, 2]) put(M.plank, boxG(0.12, 1.4, d - 0.6, 0.77, 0.38), at(F, x, 0.7, -0.3));
    beam(F, M.beam, V(-w / 2, h, d / 2), V(w / 2, h, d / 2), 0.3);
    K.roof(F, w, d, h, 0.48, 0.6);
    put(M.plank, boxG(w - 0.3, 0.06, d - 0.4, 0.77, 0.38), at(F, 0, 0.03, 0));
    for (const [x, z, y] of [[-4.4, -1.8, 0], [-4.4, -0.6, 0], [-4.4, -1.2, 1.1], [0, -1.8, 0], [4.3, -1.5, 0]]) { const [wx, wz] = P(F, x, z); hayBale(wx, wz, E + 0.1, y); }
    put(M.beam, boxG(2.6, 0.5, 0.6), at(F, 0, 0.45, 3.9)); put(X.vat, boxG(2.4, 0.02, 0.45), at(F, 0, 0.66, 3.9));
    { const [x, z] = P(F, 0, 3.9); colliders.push({ x, z, r: 1.0 }); }
    boxCollider(F, w + 0.4, 0.8, 0, -d / 2);
    for (const s of [-1, 1]) boxCollider(F, 0.6, d, s * w / 2, 0);
    const sg = at(F, -w / 2 + 0.8, h - 0.5, d / 2 + 0.2); put(signMat('stable'), boxG(1.3, 0.62, 0.06), sg);
    spot('stable', F, 0, 2.2, 0);
    const [ax, az] = P(F, -w / 2, d / 2 + 4.4), [bx, bz] = P(F, w / 2, d / 2 + 4.4);
    const [cx0, cz0] = P(F, -w / 2, d / 2 + 0.3), [cx1, cz1] = P(F, w / 2, d / 2 + 0.3);
    fence(ax, az, bx - 0.01, bz); fence(cx0, cz0, ax, az); fence(cx1, cz1, bx, bz);    // 前面的放牧圍欄
  }

  // ================= 東側市場街（正面朝西） =================
  // 炭火亭（餐館）：兩層樓、戶外桌、門口的炭爐
  shopHouse(47, 154, W, { w: 12, d: 9, h1: 3.6, h2: 3.0, doorX: 0, chim: [-1], sign: 'food', lit: 1, hollow: true }, (F, H) => {
    SH.food(F, H);
    for (const x of [-3.9, 3.9]) picnic(at(F, x, 0, 6.6));
    const G = at(F, 2.0, 0, 5.2);
    put(M.wall, new THREE.CylinderGeometry(0.45, 0.5, 0.8, 10), at(G, 0, 0.4, 0));
    put(M.iron, boxG(0.8, 0.04, 0.5), at(G, 0, 0.84, 0));
    put(M.lamp, boxG(0.6, 0.06, 0.35), at(G, 0, 0.8, 0));
    for (let k = 0; k < 3; k++) put(X.loaf, new THREE.CapsuleGeometry(0.05, 0.22, 3, 6).rotateZ(E), at(G, -0.2 + k * 0.2, 0.9, 0));
    out.smoke.push({ p: toWorld(G, 0, 1.1, 0), rate: 0.6 });
    const [x, z] = P(G, 0, 0); colliders.push({ x, z, r: 0.6 });
    spot('cook', F, 2.0, 5.9, PI);
  });
  // 麵包坊：屋旁的圓頂石窯
  shopHouse(46, 171, W, { w: 8, d: 7, h1: 3.2, h2: 2.4, doorX: 1.2, chim: [1], sign: 'bread', lit: 0.9 }, (F, H) => {
    SH.bread(F, H);
    const O = at(F, -5.6, 0, 1.0);
    put(M.wall, new THREE.SphereGeometry(1.15, 14, 8, 0, PI * 2, 0, PI / 2), at(O, 0, 0.5, 0));
    put(M.quoin, new THREE.CylinderGeometry(1.3, 1.35, 0.5, 14), at(O, 0, 0.25, 0));
    put(M.slit, new THREE.CircleGeometry(0.38, 10, 0, PI), at(O, 0, 0.5, 1.13));
    put(M.lamp, new THREE.CircleGeometry(0.3, 10, 0, PI), at(O, 0, 0.52, 1.1));
    chimney(O, 0, -0.6, 2.4, 0.45, 1.2);
    const [x, z] = P(O, 0, 0); colliders.push({ x, z, r: 1.5 });
    woodpile(at(F, -3.35, 0, 4.4), 10);
  });
  // 藥草舖：門口的晾草架
  shopHouse(46, 187, W, { w: 8, d: 7, h1: 3.1, h2: 2.3, doorX: -1.4, chim: [], sign: 'herb', lit: 0.8 }, (F, H) => {
    SH.herb(F, H);
    const R = at(F, 2.45, 0, 4.5);
    for (const s of [-1, 1]) beam(R, M.beam, V(s * 1.2, 0, 0), V(s * 1.2, 2.2, 0), 0.1);
    for (const y of [1.6, 2.1]) {
      beam(R, M.beam, V(-1.3, y, 0), V(1.3, y, 0), 0.06);
      for (let k = 0; k < 7; k++) put(k % 3 ? X.green : X.purple, new THREE.ConeGeometry(0.09, 0.42, 6).rotateX(PI), at(R, -1.0 + k * 0.33, y - 0.25, 0));
    }
    const [x, z] = P(R, 0, 0); colliders.push({ x, z, r: 0.7 });
    for (const xx of [-3.2, -2.5]) { const [wx, wz] = P(F, xx, 4.2); put(M.beam, new THREE.CylinderGeometry(0.22, 0.18, 0.4, 10), T(wx, Y + 0.2, wz)); put(X.green, new THREE.SphereGeometry(0.28, 8, 6), T(wx, Y + 0.5, wz)); colliders.push({ x: wx, z: wz, r: 0.35 }); }
  });
  // 市集攤位（廣場東南的橫巷兩側）
  stall(16, 176.6, 0, X.clothRed, [X.red, X.green, X.orange]);
  stall(20.6, 176.6, 0, X.clothCream, [X.loaf, X.loaf]);
  stall(28.4, 183.8, PI, X.clothBlue, [X.fish, X.fish, X.green]);     // 南排讓出狼燈亭門口
  stall(32.4, 183.8, PI, X.clothGreen, [X.purple, X.orange, X.red]);
  { barrel(18.0, 184.2, 0.9); crate(25.6, 176.9, 0.7, 0.4); }

  // ================= 本部後方的狼牙碑廣場 =================
  {
    const cx = 0, cz = 220;
    const disc = new THREE.CircleGeometry(7.6, 48); disc.rotateX(-PI / 2);
    { const uv = disc.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.3, uv.getY(i) * 6.3); }
    put(M.cobble, disc, T(cx, Y + 0.03, cz));
    for (let k = 0; k < 48; k++) { const a = k / 48 * PI * 2; put(M.kerb, boxG(1.05, 0.22, 0.32), T(cx + Math.cos(a) * 7.7, Y + 0.05, cz + Math.sin(a) * 9.1, -a + E)); }
    // 廣場中央的「狼牙碑」：八角石台上三根向內彎的黑岩獠牙，中間一圈鐵箍與聯隊垂旗
    const F = T(cx, Y, cz);
    [[2.0, 2.1, 0.4], [1.5, 1.6, 0.4]].reduce((y, [r1, r2, h]) => { put(M.quoin, new THREE.CylinderGeometry(r1, r2, h, 8), at(F, 0, y + h / 2, 0, PI / 8)); return y + h; }, 0);
    // Tripo 狼牙碑（tripo-models.js）：刻著狼的石碑、頂上一圈獠牙，正面朝北對著本部後門；?models=legacy 改回三根獠牙
    if (USE_TRIPO) placeProp(scene, 'fangMonument', [at(F, 0, 0.8, 0, PI)]);
    else {
      for (let k = 0; k < 3; k++) {
        const a = k / 3 * PI * 2 + PI / 2, r = 0.62;
        const g = new THREE.ConeGeometry(0.42, 4.2, 9, 6); g.translate(0, 2.1, 0);
        const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 4.2; p.setZ(i, p.getZ(i) + y * y * 0.5); }
        g.computeVertexNormals();
        put(M.wall, g, at(F, Math.cos(a) * r, 0.8, Math.sin(a) * r, -a + W));
      }
      put(M.iron, new THREE.TorusGeometry(0.95, 0.08, 6, 24).rotateX(PI / 2), at(F, 0, 2.0, 0));
      for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2 + PI / 6; hangBanner(at(F, Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05, -a + E), 0, 1.95, -0.1, 0.5, 0.95); }
    }
    colliders.push({ x: cx, z: cz, r: 2.2 });
    for (const a of [0.5, 2.6, 3.7, 5.8]) picnic(T(cx + Math.cos(a) * 5.3, Y, cz + Math.sin(a) * 6.6, -a + E));
  }
  buildGuildHall(K, { X, hangBanner });
  // 訓練場（狼牙碑廣場東南）：圍欄、稻草假人、箭靶、武器架
  {
    const x0 = 14.5, x1 = 23.5, z0 = 215, z1 = 233.5;
    fence(x0, z0, x0 + 3.5, z0); fence(x1 - 3.5, z0, x1, z0); fence(x1, z0, x1, z1); fence(x0, z0, x0, z1);
    const dirt = new THREE.PlaneGeometry(x1 - x0 - 0.4, z1 - z0 - 0.4); dirt.rotateX(-PI / 2);
    put(X.dirt, dirt, T((x0 + x1) / 2, Y + 0.02, (z0 + z1) / 2));
    for (const [x, z] of [[17, 220], [21, 220], [17, 226], [21, 226]]) {
      const F = T(x, Y, z, PI + (rand() - 0.5) * 0.4);
      put(M.beam, boxG(0.12, 1.9, 0.12), at(F, 0, 0.95, 0));
      put(X.straw, new THREE.CylinderGeometry(0.28, 0.24, 0.85, 10), at(F, 0, 1.25, 0));
      put(X.straw, new THREE.SphereGeometry(0.2, 10, 8), at(F, 0, 1.9, 0));
      beam(F, M.beam, V(-0.6, 1.45, 0), V(0.6, 1.45, 0), 0.07);
      put(M.cloth, boxG(0.5, 0.3, 0.6), at(F, 0, 1.35, 0));
      colliders.push({ x, z, r: 0.45 });
    }
    {
      const F = T(19, Y, 231.5, PI);
      for (const s of [-1, 1]) beam(F, M.beam, V(s * 0.5, 0, -0.3), V(s * 0.2, 1.8, 0), 0.08);
      put(X.target, new THREE.CylinderGeometry(0.8, 0.8, 0.18, 20).rotateX(E), at(F, 0, 1.4, 0.08));
      for (const [r, m] of [[0.6, X.ring], [0.4, X.target], [0.2, X.ring]]) put(m, new THREE.CircleGeometry(r, 18), at(F, 0, 1.4, 0.175 + (0.6 - r) * 0.01));
      colliders.push({ x: 19, z: 231.5, r: 0.8 });
    }
    {
      const F = T(22.8, Y, 228, W);
      for (const s of [-1, 1]) beam(F, M.beam, V(s * 1.1, 0, 0), V(s * 1.1, 1.7, 0), 0.1);
      for (const y of [0.4, 1.5]) beam(F, M.beam, V(-1.2, y, 0), V(1.2, y, 0), 0.08);
      for (let k = 0; k < 5; k++) { beam(F, k % 2 ? M.iron : M.beam, V(-0.85 + k * 0.42, 0.25, 0.08), V(-0.85 + k * 0.42, 1.85, 0.06), 0.05); }
      colliders.push({ x: 22.8, z: 228, r: 1.0 });
    }
    spot('training', T(19, Y, 223), 0, 0, 0);
  }

  // ================= 南側：風信禮拜堂、浴場 =================
  {
    const F = T(-19, Y, 226, PI);
    const H = house(F, { w: 8, d: 12, h1: 4.6, h2: 0, pitch: 0.95, doorX: 0, chim: [], lit: 0.9 });
    // 正面上方的小鐘塔
    const bz = 0, by = H.ridgeY - 0.4;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(F, M.beam, V(sx * 0.7, by, bz + sz * 0.7), V(sx * 0.7, by + 1.7, bz + sz * 0.7), 0.16);
    put(M.wall, boxG(1.7, 0.6, 1.7), at(F, 0, by, bz));
    put(M.roof, new THREE.ConeGeometry(1.35, 1.8, 4).rotateY(PI / 4), at(F, 0, by + 2.55, bz));
    put(M.iron, new THREE.ConeGeometry(0.05, 0.9, 6), at(F, 0, by + 3.7, bz));
    put(M.bronze, new THREE.CylinderGeometry(0.22, 0.42, 0.6, 14, 1, true), at(F, 0, by + 1.05, bz));
    // 正面圓窗
    put(M.quoin, new THREE.TorusGeometry(0.55, 0.12, 6, 20), at(F, 0, 3.95, 6.06));
    put(M.glass, new THREE.CircleGeometry(0.54, 20), at(F, 0, 3.95, 6.03));
  }
  shopHouse(30, 225, PI, { w: 9, d: 9, h1: 3.4, h2: 0, pitch: 0.6, doorX: 1.5, chim: [-1, 1], sign: 'bath', lit: 0.9 }, (F) => {
    for (const x of [-2.6, 2.6]) out.smoke.push({ p: toWorld(F, x, 4.9, -1.5), rate: 0.4 });
    for (const x of [-3.2, -2.4]) { const [wx, wz] = P(F, x, 5.3); barrel(wx, wz, 0.8); }
  });

  // ================= 新民宅 =================
  const homes = [
    [-28, 148, E, 6.5, 6, 2.4, [1]], [26, 147.5, W, 6, 6, 0, [-1]],
    [-7, 231.2, PI, 7, 5.5, 2.5, [1]], [6.5, 231.4, PI, 7.5, 5.5, 0, [-1]],
    [-31, 217, E, 7, 6, 2.5, [1]], [-31, 229, E, 7, 6, 0, [-1]],
    [47, 219, W, 7, 7, 2.6, [1]], [47, 230, W, 7, 7, 0, [1]]
  ];
  homes.forEach(([x, z, ry, w, d, h2, chim], i) => {
    const F = T(x, Y, z, ry);
    // 造型輪流變化：四坡頂、二樓陽台、石砌二樓、屋頂斜度
    house(F, { w, d, h1: 3.0 + rand() * 0.4, h2, pitch: i % 3 === 1 ? 0.5 : 0.66 + rand() * 0.18, doorX: (rand() - 0.5) * (w - 3), chim, lit: 0.6, upperStone: h2 > 0 && i % 4 === 2, hip: i % 3 === 1, balcony: h2 > 0 && i % 2 === 0 });
    if (rand() < 0.7) barrel(...P(F, w / 2 - 0.6, d / 2 + 0.8), 0.85);
    if (rand() < 0.6) crate(...P(F, -w / 2 + 0.7, d / 2 + 0.8), 0.7, rand());
  });

  // ================= 本部兩旁：造型不同的四棟 =================
  // 地圖師之塔（本部西側）：圓形石塔、三層小窗、圓錐頂、塔頂的風向儀
  {
    const x = -28.6, z = 194.5, r = 3.3, h = 9.5, F = T(x, Y, z, E);
    put(M.quoin, new THREE.CylinderGeometry(r + 0.35, r + 0.45, 0.7, 24), at(F, 0, 0.0, 0));
    put(M.wall, new THREE.CylinderGeometry(r, r + 0.12, h, 24, 1), at(F, 0, h / 2, 0));
    for (const y of [3.4, 6.6]) put(M.quoin, new THREE.CylinderGeometry(r + 0.14, r + 0.14, 0.24, 24), at(F, 0, y, 0));
    put(M.quoin, new THREE.CylinderGeometry(r + 0.4, r + 0.2, 0.4, 24), at(F, 0, h, 0));
    put(M.roof, new THREE.ConeGeometry(r + 0.9, 4.6, 24), at(F, 0, h + 2.4, 0));
    put(M.iron, new THREE.CylinderGeometry(0.04, 0.05, 1.6, 6), at(F, 0, h + 5.2, 0));
    beam(F, M.iron, V(-0.5, h + 5.6, 0), V(0.5, h + 5.6, 0), 0.03); put(M.iron, new THREE.ConeGeometry(0.12, 0.3, 4).rotateZ(-E), at(F, 0.55, h + 5.6, 0));
    for (const [y, a] of [[2.1, 0.7], [2.1, -0.7], [5.0, 0.3], [5.0, 2.6], [8.1, -0.4], [8.1, 1.9], [8.1, 3.6]]) windowAt(at(F, 0, 0, 0, a), 0, y, r + 0.06, 0, rand() < 0.7, false);
    door(F, 0, r + 0.1);
    wallLantern(F, 1.2, 2.4, r);
    put(signMat('store'), boxG(1.2, 0.56, 0.06), at(F, -1.5, 2.6, r + 0.5));
    colliders.push({ x, z, r: r + 0.6 });
    const p = toWorld(F, 0, 0, r + 1.2); out.doors.push({ x: p.x, z: p.z, ry: -E, sign: null });
    crate(...P(F, 1.6, r + 0.9), 0.6, 0.3);
  }
  // L 形雙屋（本部西側後方）：兩棟交叉的屋頂，一高一低
  {
    const F = T(-29.2, Y, 205.0, E);
    house(F, { w: 8, d: 5.5, h1: 3.2, h2: 2.4, pitch: 0.72, doorX: -1.5, chim: [1], lit: 0.6, balcony: true });
    const G = at(F, 2.4, 0, -3.6, E);
    house(G, { w: 5.5, d: 4.6, h1: 3.0, h2: 0, pitch: 0.8, doorX: 0.6, chim: [], lit: 0.5 });
    barrel(...P(F, -3.4, 3.6), 0.85);
  }
  // 市場會館（本部東側）：石地坪、十二根木柱、四坡頂、底下的攤桌與貨箱、吊燈
  {
    const F = T(29.2, Y, 194.6, -E), w = 11, d = 8;
    put(M.quoin, boxG(w + 0.6, 0.24, d + 0.6), at(F, 0, 0.12, 0));
    for (let i = 0; i < 4; i++) for (const zz of [-d / 2, 0, d / 2]) {
      if (zz === 0 && i % 3) continue;
      const xx = -w / 2 + i * w / 3;
      put(M.quoin, boxG(0.5, 0.3, 0.5), at(F, xx, 0.38, zz)); put(M.beam, boxG(0.26, 3.3, 0.26), at(F, xx, 1.95, zz));
      beam(F, M.beam, V(xx, 3.0, zz), V(xx + (i < 2 ? 0.6 : -0.6), 3.55, zz), 0.1);
      const p = toWorld(F, xx, 0, zz); colliders.push({ x: p.x, z: p.z, r: 0.35 });
    }
    for (const zz of [-d / 2, d / 2]) put(M.beam, boxG(w + 0.4, 0.3, 0.3), at(F, 0, 3.6, zz));
    for (const xx of [-w / 2, w / 2]) put(M.beam, boxG(0.3, 0.3, d + 0.4), at(F, xx, 3.6, 0));
    hipRoof(F, w, d, 3.75, 0.52, 0.8);
    const goods = [X.red, X.green, X.orange, X.loaf, X.purple, X.fish];
    for (const [xx, zz] of [[-3.0, -1.8], [0.4, -1.8], [-3.0, 1.8], [0.4, 1.8]]) {
      put(M.door, boxG(2.2, 0.08, 1.0, 0.77, 0.38), at(F, xx, 0.86, zz)); for (const a of [-1, 1]) put(M.beam, boxG(0.1, 0.62, 0.9), at(F, xx + a * 0.95, 0.55, zz));
      for (let k = 0; k < 8; k++) put(goods[(k + Math.round(xx)) % goods.length], new THREE.SphereGeometry(0.08, 6, 5), at(F, xx - 0.8 + (k % 4) * 0.5, 0.97, zz + (k < 4 ? -0.2 : 0.2)));
      const p = toWorld(F, xx, 0, zz); colliders.push({ x: p.x, z: p.z, r: 1.15 });
    }
    for (const [xx, zz] of [[3.6, -2.6], [4.2, -2.0], [3.8, 2.4]]) crate(...P(F, xx, zz), 0.7, rand());
    barrel(...P(F, 4.4, 0.2), 0.9);
    for (const xx of [-2.0, 2.0]) { beam(F, M.iron, V(xx, 3.45, 0), V(xx, 2.9, 0), 0.015); put(M.lamp, boxG(0.2, 0.28, 0.2), at(F, xx, 2.75, 0)); }
    put(signMat('shop'), boxG(1.3, 0.62, 0.06), at(F, 0, 3.15, d / 2 + 0.2));
  }
  // 裁縫屋（本部東側後方）：四坡頂、二樓陽台、屋旁的曬布繩
  shopHouse(30.4, 205.6, -E, { w: 7.6, d: 6, h1: 3.1, h2: 2.4, pitch: 0.55, doorX: 1.0, chim: [-1], sign: 'tailor', lit: 0.8, hip: true, balcony: true }, (F) => {
    const a = toWorld(F, -5, 0, 2.5), b = toWorld(F, -5, 0, -2.5);
    for (const p of [a, b]) { put(M.beam, boxG(0.12, 2.3, 0.12), T(p.x, Y + 1.15, p.z)); colliders.push({ x: p.x, z: p.z, r: 0.3 }); }
    beam(new THREE.Matrix4(), M.iron, V(a.x, Y + 2.15, a.z), V(b.x, Y + 2.15, b.z), 0.015);
    [X.clothBlue, X.clothRed, X.clothCream, X.clothGreen].forEach((m, k) => {
      const t = 0.15 + k * 0.22, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const g = new THREE.PlaneGeometry(0.9, 1.1, 2, 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * Math.sin(p.getY(i) * 4 + k));
      put(m, g, T(x, Y + 1.6, z, Math.atan2(b.x - a.x, b.z - a.z) + E));
    });
  });
  // 南大道西段的水井
  {
    const [wx, wz] = [-24, 213.8];
    put(M.wall, new THREE.CylinderGeometry(1.0, 1.05, 0.9, 16, 1, true), T(wx, Y + 0.45, wz));
    put(M.quoin, new THREE.TorusGeometry(0.92, 0.14, 5, 18).rotateX(E), T(wx, Y + 0.9, wz));
    put(M.water, new THREE.CircleGeometry(0.85, 16).rotateX(-E), T(wx, Y + 0.5, wz));
    for (const s of [-1, 1]) beam(new THREE.Matrix4(), M.beam, V(wx + s, Y + 0.5, wz), V(wx + s, Y + 2.4, wz), 0.14);
    beam(new THREE.Matrix4(), M.beam, V(wx - 1.2, Y + 2.2, wz), V(wx + 1.2, Y + 2.2, wz), 0.12);
    colliders.push({ x: wx, z: wz, r: 1.4 });
  }
  return out;
}
