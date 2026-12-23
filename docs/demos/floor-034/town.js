// 第 34 層 3D 哨站鎮 — 場景建置（程序化為主、共用 GLB 延遲熱替換）
// ai_assisted: true | ai_role: 人類層主定空間拓撲與調色盤，AI 協助實作，待層主逐字審校 | human_curator: @jacky013579
// 佈局來源：floors/floor-034/map.yaml 哨站鎮 9 地標，場景縮放 0.38（鎮半徑 450m → 171m，可玩密度）
// 座標轉換：map x 東 / y 北 → three.js X 東 / Z = -北
// 打磨版：地面分區質感（4096 主貼圖＋石板/木板高解析貼花＋路緣/排水/落葉/AO 細節件＋交叉面片草叢）、
// 安全區光圈與燈柱旗幟、轉移門符文/光柱/粒子、告示板/哨塔/市場裝置藝術、
// 房子雙坡屋頂/煙囪/半木構牆面貼圖。效能：重複件全走 InstancedMesh 或合併幾何（vertex color），
// 非代理房子 17 棟共用 9 個 instanced draw；零二進位資產，貼圖全為 CanvasTexture 程序生成。
import { ZONE_DEFS, bandOf, bossRoute } from "./ecology.js";
import { groundHeightAt, enhanceGroundMaterial } from "./ground.js";

export const SCALE = 0.38;
const P = (x, y) => ({ x: x * SCALE, z: -y * SCALE });
export const LANDMARKS = {
  plaza:   { ...P(0, 0),       name: "轉移門廣場" },
  board:   { ...P(30, 40),     name: "獵場告示板" },
  auction: { ...P(120, 80),    name: "競標所" },
  scale:   { ...P(160, -60),   name: "獵獲秤重所" },
  workshop:{ ...P(200, -110),  name: "皮革工坊" },
  inn:     { ...P(-90, -70),   name: "旅店" },
  record:  { ...P(-180, 60),   name: "生態紀錄所" },
  office:  { ...P(60, 130),    name: "獵場監辦公室" },
  tower:   { ...P(-350, 350),  name: "哨塔" },
  gateN:   { x: 0, z: -168,    name: "北獸道門（B 區）" },
  gateNW:  { x: -119, z: -119, name: "西北獸道門（A 區）" },
  gateSW:  { x: -119, z: 119,  name: "西南獸道門（D 區）" },
  market:  { x: -20, z: 18,    name: "市場" }
};
export const FENCE_R = 171; // 城牆半徑（安全區判定與橫幅/切曲共用）
export const CITY_GATES = [ // 三城門（對齊獸道出口）
  { key: "gateN", name: "北門", zone: "B 區・獸道草原", ang: -Math.PI / 2, color: 0xc47b2b },
  { key: "gateNW", name: "西北門", zone: "A 區・疏林", ang: -Math.PI * 3 / 4, color: 0x3f6e5a },
  { key: "gateSW", name: "西南門", zone: "D 區・岩脊", ang: Math.PI * 3 / 4, color: 0xa84a3a }
];
export const CITY_SHOPS = [ // 分區招牌建築（規劃圖位置）
  { name: "武器店", x: 88, z: 8, kind: "weapon" }, { name: "防具店", x: 95, z: 38, kind: "armor" },
  { name: "道具店", x: 70, z: 72, kind: "item" }, { name: "雜貨店", x: 105, z: -8, kind: "general" },
  { name: "酒吧", x: -88, z: 40, kind: "bar" }, { name: "民宿", x: -55, z: 62, kind: "inn2" },
  { name: "獸欄・倉庫", x: 30, z: 120, kind: "stable" }
];

// art-prompts.md PBR 調色盤
const PAL = {
  dirt: 0x6b5b47, pine: 0x8a6f52, hide: 0x7a5a3e, stone: 0x73777c,
  steel: 0xb0b6bc, mithril: 0xc9cdd4, amber: 0xc47b2b, wet: 0x4a4038,
  plaster: 0xe6dcc4, roof: 0x7a4a3a, grass: 0x5e7a44, pineDark: 0x2e4a34
};

function canvasTexture(THREE, w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { canvas: c, tex };
}
function signTexture(THREE, text) {
  return canvasTexture(THREE, 512, 128, (g, w, h) => {
    g.fillStyle = "#4e3823"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#d8c98a"; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = "#f2efe4"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "700 56px 'Noto Sans TC',sans-serif";
    g.fillText(text, w / 2, h / 2 + 2);
  }).tex;
}

export function buildTown(THREE, scene, onNotice) {
  const colliders = []; // {x,z,r} 圓形碰撞體
  const boxColliders = []; // {x,z,hw,hd,ry} 建築矩形碰撞體（main 以距離粗分檢查）
  const group = new THREE.Group();
  scene.add(group);
  const mat = (color, rough = 0.9, metal = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const flags = [];      // {mesh, phase, base} update 中擺動的三角旗
  const dummy = new THREE.Object3D(); // instanced 散佈共用
  const glowPts = [];    // 燈光暈 Points 位置（路燈/門柱/告示板/攤位/beacon）

  /* ---------- 合併幾何 / Instanced 輔助（控制 draw call 的核心） ---------- */
  // parts: {geo, p:[x,y,z], r:[rx,ry,rz], s:[sx,sy,sz], c:顏色} → 單一 BufferGeometry（帶 vertex color）
  function mergeGeo(parts) {
    const pos = [], nor = [], uv = [], uv1 = [], col = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const c = new THREE.Color();
    for (const p of parts) {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      e.set(...(p.r || [0, 0, 0])); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(...(p.p || [0, 0, 0])), q,
        new THREE.Vector3(...(p.s || [1, 1, 1])));
      g.applyMatrix4(m4);
      for (const v of g.attributes.position.array) pos.push(v);
      for (const v of g.attributes.normal.array) nor.push(v);
      const n = g.attributes.position.count, u = g.attributes.uv;
      if (u) { for (const v of u.array) uv.push(v); }
      else for (let i = 0; i < n; i++) uv.push(0, 0);
      const u1 = g.attributes.uv1;
      if (u1) { for (const v of u1.array) uv1.push(v); }
      else if (u) { for (const v of u.array) uv1.push(v); }
      else for (let i = 0; i < n; i++) uv1.push(0, 0);
      c.set(p.c !== undefined ? p.c : 0xffffff);
      for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b);
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    out.setAttribute("uv1", new THREE.Float32BufferAttribute(uv1, 2));
    out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return out;
  }
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const vcMetal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.68 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd98a, emissive: 0xffb84d, emissiveIntensity: 1.3 });
  function mergedMesh(parts, material = vcMat, cast = true, receive = true) {
    const mesh = new THREE.Mesh(mergeGeo(parts), material);
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    group.add(mesh); return mesh;
  }
  // 把一組 local parts 旋轉平移到世界座標（供長椅/旗杆/曬皮架等合併成單一 mesh）
  function placeParts(parts, x, z, ry) {
    const cos = Math.cos(ry), sin = Math.sin(ry);
    return parts.map(p => {
      const [lx, ly, lz] = p.p || [0, 0, 0];
      const r = p.r ? [...p.r] : [0, 0, 0]; r[1] += ry;
      return { ...p, p: [x + lx * cos + lz * sin, ly, z - lx * sin + lz * cos], r };
    });
  }
  function instanced(geo, material, list, cast = true, receive = true) {
    const im = new THREE.InstancedMesh(geo, material, list.length);
    const d = new THREE.Object3D();
    list.forEach((t, i) => {
      d.position.set(...t.p);
      d.rotation.order = t.order || "XYZ";
      d.rotation.set(...(t.r || [0, 0, 0]));
      d.scale.set(...(t.s || [1, 1, 1]));
      d.updateMatrix(); im.setMatrixAt(i, d.matrix);
      if (t.c !== undefined) im.setColorAt(i, new THREE.Color(t.c));
    });
    im.castShadow = cast; im.receiveShadow = receive;
    im.frustumCulled = false; // 散布全鎮，關閉剔除避免整批消失
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    group.add(im); return im;
  }
  // 自訂低面數幾何：雙坡屋頂 / 四角錐屋頂 / 三角旗 / 地面光圈帶
  function triGeo(tris) {
    const pos = [], uv = [];
    for (const t of tris) for (const v of t) { pos.push(v[0], v[1], v[2]); uv.push(v[3], v[4]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }
  const quad = (a, b, c, d) => [[a, b, c], [a, c, d]];
  function gableGeo() { // 單位雙坡屋頂：寬深 1、高 1、屋脊沿 x，山牆在 ±x
    const FL = [-.5, 0, .5, 0, 0], FR = [.5, 0, .5, 2.4, 0], BR = [.5, 0, -.5, 2.4, 0], BL = [-.5, 0, -.5, 0, 0];
    const LR = [-.5, 1, 0, 0, 1.15], RR = [.5, 1, 0, 2.4, 1.15];
    const gableUV = (x, y, z) => [x, y, z, 0.5 + z * 0.04, 0.5 + y * 0.04]; // 山牆取瓦紋中心小區（木色）
    return triGeo([
      ...quad(FL, FR, RR, LR),                       // 前坡
      ...quad(BR, BL, LR, RR),                       // 後坡
      [gableUV(.5, 0, .5), gableUV(.5, 0, -.5), gableUV(.5, 1, 0)],
      [gableUV(-.5, 0, -.5), gableUV(-.5, 0, .5), gableUV(-.5, 1, 0)],
      ...quad([-.5, 0, -.5, .02, .02], [.5, 0, -.5, .02, .02], [.5, 0, .5, .02, .02], [-.5, 0, .5, .02, .02])
    ]);
  }
  function pyramidGeo() { // 單位四角錐屋頂
    const A = [0, 1, 0, 1, 1.25];
    const FL = [-.5, 0, .5, 0, 0], FR = [.5, 0, .5, 2, 0], BR = [.5, 0, -.5, 2, 0], BL = [-.5, 0, -.5, 0, 0];
    return triGeo([[FL, FR, A], [FR, BR, A], [BR, BL, A], [BL, FL, A],
      ...quad([-.5, 0, -.5, .02, .02], [.5, 0, -.5, .02, .02], [.5, 0, .5, .02, .02], [-.5, 0, .5, .02, .02])]);
  }
  const flagGeo = (w, h) => triGeo([[[0, 0, 0, 0, 1], [0, -h, 0, 0, 0], [w, -h / 2, 0, 1, 0.5]]]);
  function ringBandGeo(bands, gapAngles, gapHalf) { // 貼地光圈（出口處斷開）
    const pos = [], uv = [], seg = 240;
    for (const [rIn, rOut] of bands) {
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, am = (a0 + a1) / 2;
        const inGap = gapAngles.some(e => {
          let d = Math.abs(am - e); if (d > Math.PI) d = Math.PI * 2 - d;
          return d < gapHalf;
        });
        if (inGap) continue;
        const p = (a, r) => [Math.cos(a) * r, 0, Math.sin(a) * r, 0, 0];
        for (const v of [p(a0, rIn), p(a1, rOut), p(a0, rOut), p(a0, rIn), p(a1, rIn), p(a1, rOut)]) {
          pos.push(v[0], v[1], v[2]); uv.push(0, 0);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }

  /* ---------- 程序貼圖（CanvasTexture） ---------- */
  const WIN_RECTS = [[64, 140, 92, 128], [356, 140, 92, 128], [229, 56, 54, 70]]; // 牆面窗位（emissive 共用）
  function wallTexture(emissiveOnly) {
    return canvasTexture(THREE, 512, 512, (g, w, h) => {
      if (emissiveOnly) {
        g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
        for (const [x, y, ww, hh] of WIN_RECTS) {
          const grad = g.createLinearGradient(x, y, x, y + hh);
          grad.addColorStop(0, "#ffd98a"); grad.addColorStop(1, "#ff9a3c");
          g.fillStyle = grad; g.fillRect(x + 7, y + 7, ww - 14, hh - 14);
          g.fillStyle = "#000";
          g.fillRect(x + ww / 2 - 3, y + 7, 6, hh - 14);
          g.fillRect(x + 7, y + hh / 2 - 3, ww - 14, 6);
        }
        return;
      }
      g.fillStyle = "#f3ead6"; g.fillRect(0, 0, w, h); // 近白灰泥，靠 instanceColor/材質色染色
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = `rgba(${190 + Math.random() * 40},${175 + Math.random() * 35},${145 + Math.random() * 30},.35)`;
        g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
      // 石砌基座帶（底部）
      g.fillStyle = "#6e7276"; g.fillRect(0, 432, w, 80);
      for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) {
        const v = 128 + ((i * 41 + row * 67) % 44);
        g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
        g.beginPath();
        g.roundRect(i * 108 + (row ? -40 : 4), 436 + row * 39, 100, 34, 7); g.fill();
      }
      // 半木構樑柱
      g.fillStyle = "#6b4a2f";
      g.fillRect(0, 0, 26, 432); g.fillRect(w - 26, 0, 26, 432);          // 角柱
      g.fillRect(168, 52, 17, 380); g.fillRect(327, 52, 17, 380);        // 立柱
      g.fillRect(0, 34, w, 18); g.fillRect(0, 300, w, 17);               // 上樑/中樑
      g.strokeStyle = "#6b4a2f"; g.lineWidth = 13;
      g.beginPath(); g.moveTo(30, 428); g.lineTo(164, 322); g.stroke();  // 斜撐
      g.beginPath(); g.moveTo(482, 428); g.lineTo(348, 322); g.stroke();
      g.beginPath(); g.moveTo(189, 428); g.lineTo(323, 322); g.stroke();
      // 窗：木框＋暖光玻璃＋窗櫺＋花箱
      for (const [x, y, ww, hh] of WIN_RECTS) {
        g.fillStyle = "#54381f"; g.fillRect(x, y, ww, hh);
        const grad = g.createLinearGradient(x, y, x, y + hh);
        grad.addColorStop(0, "#ffe3a3"); grad.addColorStop(1, "#ffb84d");
        g.fillStyle = grad; g.fillRect(x + 7, y + 7, ww - 14, hh - 14);
        g.fillStyle = "#54381f";
        g.fillRect(x + ww / 2 - 3, y + 7, 6, hh - 14);
        g.fillRect(x + 7, y + hh / 2 - 3, ww - 14, 6);
        g.fillStyle = "rgba(255,255,255,.35)";
        g.beginPath(); g.moveTo(x + 12, y + hh - 12); g.lineTo(x + ww * 0.55, y + 10);
        g.lineTo(x + ww * 0.75, y + 10); g.lineTo(x + 30, y + hh - 12); g.fill();
      }
      for (const [x, y, ww, hh] of WIN_RECTS.slice(0, 2)) { // 花箱
        g.fillStyle = "#5e4630"; g.fillRect(x - 4, y + hh + 3, ww + 8, 17);
        for (let i = 0; i < 9; i++) {
          g.fillStyle = ["#c45a4a", "#e0a458", "#7a9a52"][i % 3];
          g.beginPath(); g.arc(x + 8 + i * (ww - 12) / 8, y + hh + 2, 6, 0, 7); g.fill();
        }
      }
    }).tex;
  }
  const wallTex = wallTexture(false), wallGlowTex = wallTexture(true);
  const roofTex = canvasTexture(THREE, 512, 512, (g, w, h) => { // 瓦紋（淺色，靠材質色染色）
    g.fillStyle = "#8a7a6e"; g.fillRect(0, 0, w, h);
    const rowH = 44, tileW = 64;
    for (let row = 0; row < h / rowH + 1; row++) {
      for (let i = -1; i < w / tileW + 1; i++) {
        const v = 178 + ((i * 37 + row * 61) % 40);
        g.fillStyle = `rgb(${v},${v - 12},${v - 26})`;
        const x = i * tileW + (row % 2) * tileW / 2, y = row * rowH;
        g.beginPath(); g.roundRect(x + 2, y, tileW - 4, rowH + 10, [0, 0, 14, 14]); g.fill();
        g.fillStyle = "rgba(255,255,255,.16)"; g.fillRect(x + 4, y + 3, tileW - 8, 5);
        g.fillStyle = "rgba(40,30,24,.45)"; g.fillRect(x + 2, y + rowH + 4, tileW - 4, 6);
      }
    }
  }).tex;
  roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping;
  const stoneTex = canvasTexture(THREE, 512, 512, (g, w, h) => { // 石砌塊
    g.fillStyle = "#62666a"; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let i = -1; i < 5; i++) {
      const v = 150 + ((i * 43 + row * 71) % 48);
      g.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
      g.beginPath();
      g.roundRect(i * 128 + (row % 2) * 64 + 4, row * 64 + 4, 120, 56, 9); g.fill();
      g.fillStyle = "rgba(255,255,255,.13)";
      g.fillRect(i * 128 + (row % 2) * 64 + 10, row * 64 + 9, 108, 7);
    }
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = `rgba(60,64,66,${Math.random() * 0.3})`;
      g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
  }).tex;
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
  const stoneTexBase = stoneTex.clone(); stoneTexBase.repeat.set(3, 1); stoneTexBase.needsUpdate = true;
  const stoneTexTower = stoneTex.clone(); stoneTexTower.repeat.set(6, 4); stoneTexTower.needsUpdate = true;
  const doorTex = canvasTexture(THREE, 256, 384, (g, w, h) => { // 木門：板條＋鐵帶＋小窗
    g.fillStyle = "#4e3823"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = `rgb(${104 + i * 9},${74 + i * 6},${46 + i * 4})`;
      g.fillRect(14 + i * 58, 12, 52, h - 24);
    }
    g.strokeStyle = "rgba(40,26,14,.7)"; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(12 + i * 58, 10); g.lineTo(12 + i * 58, h - 10); g.stroke(); }
    g.fillStyle = "#2e3236";
    g.fillRect(10, 96, w - 20, 20); g.fillRect(10, h - 96, w - 20, 20);
    g.fillStyle = "#8a929a";
    for (const y of [106, h - 86]) for (let i = 0; i < 5; i++) {
      g.beginPath(); g.arc(34 + i * 48, y, 6, 0, 7); g.fill();
    }
    g.fillStyle = "#54381f"; g.fillRect(88, 26, 80, 58); // 門上小窗
    g.fillStyle = "#ffca7a"; g.fillRect(96, 34, 64, 42);
    g.fillStyle = "#54381f"; g.fillRect(124, 34, 7, 42);
    g.strokeStyle = "#c9cdd4"; g.lineWidth = 8; // 門環
    g.beginPath(); g.arc(206, 208, 20, 0, 7); g.stroke();
  }).tex;
  const crateTex = canvasTexture(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = "#9a7a52"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = `rgb(${150 + (i % 2) * 18},${116 + (i % 2) * 12},${76})`;
      g.fillRect(0, i * 64 + 3, w, 58);
    }
    g.strokeStyle = "#6b4a2f"; g.lineWidth = 22; g.strokeRect(11, 11, w - 22, h - 22);
    g.lineWidth = 16; g.beginPath(); g.moveTo(16, h - 16); g.lineTo(w - 16, 16); g.stroke();
  }).tex;
  const barrelTex = canvasTexture(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = "#8a6a44"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `rgb(${128 + (i % 2) * 22},${96 + (i % 2) * 14},${58})`;
      g.fillRect(i * 32 + 2, 0, 28, h);
    }
    g.fillStyle = "#3a3f45"; g.fillRect(0, 34, w, 22); g.fillRect(0, h - 56, w, 22);
    g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(0, 34, w, 5); g.fillRect(0, h - 56, w, 5);
  }).tex;
  barrelTex.wrapS = THREE.RepeatWrapping;
  const glowTex = canvasTexture(THREE, 128, 128, (g, w, h) => { // 燈光暈/粒子柔邊點
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,255,255,.45)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }).tex;

  /* ---------- 地板打磨貼圖（全 CanvasTexture 程序生成、零二進位） ----------
     主地面貼圖只負責大分區（4096 覆蓋 ±380m ≈ 5.4px/m）；近看質感靠局部高解析貼花：
     石板/木板/土路貼圖 1024 覆蓋 3.6–5m 一個 tile（約 205–284px/m），UV 以世界座標
     平面映射（planarUVXZ）避免圓環/圓盤 UV 拉伸，RepeatWrapping 無縫平鋪。 */
  const hash2 = (x, y) => { // 確定性雜湊（貼圖圖案不隨每次載入跳動）
    let n = (x * 374761393 + y * 668265263) | 0;
    n = (n ^ (n >> 13)) * 1274126177 | 0;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  };
  function planarUVXZ(geo, tile) { // 已 rotateX(-PI/2) 的貼地幾何：uv = 世界 xz / tile
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++)
      uv.setXY(i, pos.getX(i) / tile, pos.getZ(i) / tile);
    uv.needsUpdate = true; return geo;
  }
  function scalePlaneUV(geo, w, h, tile) { // PlaneGeometry uv 0–1 → 以公尺計的平鋪次數
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
    uv.needsUpdate = true; return geo;
  }
  const pavingTex = canvasTexture(THREE, 1024, 1024, (g, w, h) => { // 石板路：錯縫大石板
    g.fillStyle = "#4c4a42"; g.fillRect(0, 0, w, h); // 深色苔縫
    const rowH = 128, slabW = 256;
    for (let row = 0; row < h / rowH; row++) {
      const off = (row % 2) * slabW / 2;
      for (let i = -1; i < w / slabW + 1; i++) {
        const x = i * slabW + off, y = row * rowH, r1 = hash2(i + row * 7, row * 13);
        const v = 112 + r1 * 62, warm = hash2(i * 3, row * 5) < 0.3;
        const inset = 3 + hash2(i * 11, row * 17) * 7; // 縫寬逐塊不同
        g.fillStyle = warm ? `rgb(${v + 18},${v + 4},${v - 16})` : `rgb(${v},${v + 4},${v - 2})`;
        g.beginPath();
        g.roundRect(x + inset, y + inset, slabW - inset * 2, rowH - inset * 2,
          6 + hash2(i * 13, row * 19) * 12); g.fill();
        if (hash2(i * 23, row * 29) < 0.2) { // 邊角崩缺（暗色咬口）
          g.fillStyle = "rgba(52,50,42,.85)";
          const cx2 = x + (hash2(i, row) < 0.5 ? inset : slabW - inset);
          g.beginPath(); g.arc(cx2, y + inset + hash2(row, i) * (rowH - 20),
            7 + hash2(i * 31, row) * 11, 0, 7); g.fill();
        }
        // 磨損亮面（中央偏上）＋下緣暗邊，做出石板厚度感
        const grad = g.createLinearGradient(x, y, x, y + rowH);
        grad.addColorStop(0, "rgba(255,252,240,.20)");
        grad.addColorStop(0.45, "rgba(255,252,240,.04)");
        grad.addColorStop(1, "rgba(30,28,22,.28)");
        g.fillStyle = grad;
        g.beginPath(); g.roundRect(x + 5, y + 5, slabW - 10, rowH - 10, 10); g.fill();
        g.fillStyle = "rgba(255,255,255,.13)"; g.fillRect(x + 12, y + 9, slabW - 24, 5);
        for (let k = 0; k < 46; k++) { // 石面砂礫
          const sx = x + 10 + hash2(i * 91 + k, row * 57) * (slabW - 20);
          const sy = y + 8 + hash2(i * 37, row * 71 + k) * (rowH - 16);
          g.fillStyle = hash2(k, i + row) < 0.5 ? "rgba(70,68,60,.35)" : "rgba(235,232,220,.28)";
          g.fillRect(sx, sy, 3, 3);
        }
        if (r1 > 0.78) { // 裂紋
          g.strokeStyle = "rgba(52,50,44,.55)"; g.lineWidth = 2.4;
          g.beginPath();
          let px = x + 30 + r1 * 120, py = y + 12;
          g.moveTo(px, py);
          for (let k = 0; k < 5; k++) { px += (hash2(k, i * 9 + row) - 0.35) * 44; py += rowH / 5.4; g.lineTo(px, py); }
          g.stroke();
        }
      }
    }
    for (let i = 0; i < 2600; i++) { // 縫間苔點與土塵
      const x = hash2(i, 3) * w, y = hash2(7, i) * h;
      g.fillStyle = hash2(i, 11) < 0.55 ? "rgba(84,110,58,.5)" : "rgba(120,104,78,.45)";
      g.fillRect(x, y, 4, 3);
    }
    for (let i = 0; i < 46; i++) { // 跨縫土塵/苔斑大色塊：打斷磚紋規律
      const x = hash2(i, 401) * w, y = hash2(409, i) * h, r = 46 + hash2(i, 419) * 150;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = hash2(i, 421) < 0.5 ? "116,98,68" : "82,104,58";
      grad.addColorStop(0, `rgba(${tone},${0.1 + hash2(i, 431) * 0.16})`);
      grad.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }).tex;
  pavingTex.wrapS = pavingTex.wrapT = THREE.RepeatWrapping; pavingTex.anisotropy = 16;
  const plankTex = canvasTexture(THREE, 1024, 1024, (g, w, h) => { // 木板棧道：風化板條＋木紋＋釘
    g.fillStyle = "#3d2c1c"; g.fillRect(0, 0, w, h);
    const rowH = 64;
    for (let row = 0; row < h / rowH; row++) {
      const segOff = (row % 3) * 170;
      for (let i = -1; i < 3; i++) {
        const x = i * 512 + segOff, y = row * rowH, r1 = hash2(i * 7 + row, row * 3);
        const v = 118 + r1 * 36;
        g.fillStyle = `rgb(${v + 38},${v + 2},${v - 52})`;
        g.fillRect(x + 3, y + 3, 506, rowH - 6);
        g.fillStyle = "rgba(255,240,210,.13)"; g.fillRect(x + 3, y + 5, 506, 6);
        g.fillStyle = "rgba(40,26,14,.4)"; g.fillRect(x + 3, y + rowH - 9, 506, 6);
        for (let k = 0; k < 7; k++) { // 木紋波線
          g.strokeStyle = `rgba(84,58,34,${0.22 + hash2(k, row * 9 + i) * 0.25})`;
          g.lineWidth = 1.8;
          g.beginPath();
          const gy = y + 10 + k * 7.4;
          for (let gx = 0; gx <= 506; gx += 42)
            g.lineTo(x + 3 + gx, gy + Math.sin(gx / 90 + row * 2 + k) * 2.6);
          g.stroke();
        }
        if (r1 > 0.6) { // 木節
          const kx = x + 90 + r1 * 320, ky = y + rowH / 2;
          g.strokeStyle = "rgba(70,46,26,.65)"; g.lineWidth = 2.4;
          g.beginPath(); g.ellipse(kx, ky, 13, 7, 0, 0, 7); g.stroke();
          g.beginPath(); g.ellipse(kx, ky, 6, 3.4, 0, 0, 7); g.stroke();
        }
        g.fillStyle = "#2e3236"; // 釘頭
        for (const nx of [x + 22, x + 490]) for (const ny of [y + 14, y + rowH - 14]) {
          g.beginPath(); g.arc(nx, ny, 4, 0, 7); g.fill();
        }
      }
    }
    for (let i = 0; i < 1800; i++) { // 土塵磨損
      g.fillStyle = `rgba(150,128,96,${0.12 + hash2(i, 5) * 0.2})`;
      g.fillRect(hash2(i, 1) * w, hash2(2, i) * h, 5, 3);
    }
  }).tex;
  plankTex.wrapS = plankTex.wrapT = THREE.RepeatWrapping; plankTex.anisotropy = 16;
  const dirtTex = canvasTexture(THREE, 1024, 1024, (g, w, h) => { // 巷弄土路：夯土＋碎石＋腳印
    g.fillStyle = "#7d6a4e"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) {
      const x = hash2(i, 21) * w, y = hash2(23, i) * h, r = 40 + hash2(i, 27) * 130;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = hash2(i, 29) < 0.5 ? "146,124,92" : "104,88,62";
      grad.addColorStop(0, `rgba(${tone},.34)`); grad.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    for (let i = 0; i < 15000; i++) {
      const v = 96 + hash2(i, 31) * 80;
      g.fillStyle = `rgba(${v + 26},${v + 4},${v - 30},.5)`;
      g.fillRect(hash2(i, 37) * w, hash2(41, i) * h, 3, 3);
    }
    for (let i = 0; i < 340; i++) { // 碎石（亮頂暗底）
      const x = hash2(i, 43) * w, y = hash2(47, i) * h, r = 3 + hash2(i, 53) * 7;
      g.fillStyle = "rgba(58,48,36,.55)";
      g.beginPath(); g.ellipse(x, y + r * 0.45, r, r * 0.62, 0, 0, 7); g.fill();
      const v = 138 + hash2(i, 59) * 52;
      g.fillStyle = `rgb(${v},${v - 6},${v - 20})`;
      g.beginPath(); g.ellipse(x, y, r, r * 0.66, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 90; i++) { // 腳印壓痕（成對橢圓）
      const x = hash2(i, 61) * w, y = hash2(67, i) * h, a = hash2(i, 71) * 6.28;
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = "rgba(74,60,42,.4)";
      g.beginPath(); g.ellipse(0, 0, 7, 13, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(15, 16, 7, 13, 0, 0, 7); g.fill();
      g.restore();
    }
  }).tex;
  dirtTex.wrapS = dirtTex.wrapT = THREE.RepeatWrapping; dirtTex.anisotropy = 16;
  // 細節覆蓋層（透明砂礫/草紋，tile 6m ≈ 170px/m）：鋪在主貼圖上補近看顆粒，
  // 石板/木板貼花在其上覆蓋，巷弄與草地靠它不糊
  const dirtDetailTex = canvasTexture(THREE, 1024, 1024, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 92 + hash2(i, 73) * 96;
      g.fillStyle = `rgba(${v + 30},${v + 6},${v - 32},${0.25 + hash2(i, 79) * 0.4})`;
      g.fillRect(hash2(i, 83) * w, hash2(89, i) * h, 3, 3);
    }
    for (let i = 0; i < 420; i++) {
      const x = hash2(i, 97) * w, y = hash2(101, i) * h, r = 2.5 + hash2(i, 103) * 6;
      g.fillStyle = "rgba(56,46,34,.5)";
      g.beginPath(); g.ellipse(x, y + r * 0.4, r, r * 0.6, 0, 0, 7); g.fill();
      const v = 140 + hash2(i, 107) * 50;
      g.fillStyle = `rgba(${v},${v - 8},${v - 24},.92)`;
      g.beginPath(); g.ellipse(x, y, r, r * 0.64, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 260; i++) { // 枯枝/草屑短線
      const x = hash2(i, 109) * w, y = hash2(113, i) * h, a = hash2(i, 127) * 6.28, len = 9 + hash2(i, 131) * 20;
      g.strokeStyle = hash2(i, 137) < 0.5 ? "rgba(110,92,58,.55)" : "rgba(96,118,62,.5)";
      g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
  }).tex;
  dirtDetailTex.wrapS = dirtDetailTex.wrapT = THREE.RepeatWrapping; dirtDetailTex.anisotropy = 16;
  const grassDetailTex = canvasTexture(THREE, 1024, 1024, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) { // 草葉短筆觸（微斜）
      const x = hash2(i, 139) * w, y = hash2(149, i) * h;
      const len = 8 + hash2(i, 151) * 15, lean = (hash2(i, 157) - 0.5) * 7;
      const tone = hash2(i, 163);
      g.strokeStyle = tone < 0.4 ? "rgba(66,94,46,.66)" : tone < 0.75 ? "rgba(96,128,62,.62)" : "rgba(138,158,84,.58)";
      g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - len); g.stroke();
    }
    for (let i = 0; i < 900; i++) { // 土斑
      const x = hash2(i, 167) * w, y = hash2(173, i) * h, r = 4 + hash2(i, 179) * 13;
      g.fillStyle = `rgba(116,96,66,${0.14 + hash2(i, 181) * 0.2})`;
      g.beginPath(); g.ellipse(x, y, r, r * 0.6, hash2(i, 191) * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 150; i++) { // 野花點
      g.fillStyle = ["rgba(240,230,210,.9)", "rgba(224,164,88,.9)", "rgba(196,90,74,.85)", "rgba(178,154,214,.85)"][i % 4];
      g.beginPath(); g.arc(hash2(i, 193) * w, hash2(197, i) * h, 2.6 + hash2(i, 199) * 2, 0, 7); g.fill();
    }
  }).tex;
  grassDetailTex.wrapS = grassDetailTex.wrapT = THREE.RepeatWrapping; grassDetailTex.anisotropy = 16;
  const grassBladeTex = canvasTexture(THREE, 256, 256, (g, w, h) => { // 交叉面片草叢（alphaTest）
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) {
      const bx = 18 + hash2(i, 211) * (w - 36);
      const bh = 105 + hash2(i, 223) * 138;
      const lean = (hash2(i, 227) - 0.5) * 92;
      const tone = hash2(i, 229);
      const col = tone < 0.3 ? "#5c7a4a" : tone < 0.62 ? "#6d8a52" : tone < 0.86 ? "#819c5e" : "#a3b478";
      g.fillStyle = col;
      g.beginPath(); // 錐形葉片（底寬尖細、微彎）
      g.moveTo(bx - 5.5, h);
      g.quadraticCurveTo(bx - 2 + lean * 0.4, h - bh * 0.62, bx + lean, h - bh);
      g.quadraticCurveTo(bx + 2 + lean * 0.4, h - bh * 0.62, bx + 5.5, h);
      g.closePath(); g.fill();
      g.strokeStyle = "rgba(230,240,200,.34)"; g.lineWidth = 1.6; // 葉脈高光
      g.beginPath(); g.moveTo(bx, h - 4);
      g.quadraticCurveTo(bx + lean * 0.4, h - bh * 0.62, bx + lean, h - bh + 4); g.stroke();
    }
    for (let i = 0; i < 3; i++) { // 叢間小花（極少，避免紙屑感）
      g.fillStyle = ["rgba(240,230,210,.85)", "rgba(222,172,106,.8)"][i % 2];
      g.beginPath(); g.arc(30 + hash2(i, 233) * (w - 60), 52 + hash2(239, i) * 110, 4.2, 0, 7); g.fill();
    }
  }).tex;
  grassBladeTex.anisotropy = 8;
  const leafTex = canvasTexture(THREE, 256, 256, (g, w, h) => { // 落葉貼花（alphaTest）
    g.clearRect(0, 0, w, h);
    const cols = ["#b57a3e", "#c47b2b", "#9a6a3a", "#a84a3a", "#c9a45c", "#7d8a4c"];
    for (let i = 0; i < 86; i++) {
      const x = 16 + hash2(i, 241) * (w - 32), y = 16 + hash2(251, i) * (h - 32);
      const r = 7 + hash2(i, 257) * 10, a = hash2(i, 263) * 6.28;
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.ellipse(0, 0, r, r * 0.52, 0, 0, 7); g.fill();
      g.strokeStyle = "rgba(70,46,24,.6)"; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke();
      g.restore();
    }
  }).tex;
  const grateTex = canvasTexture(THREE, 256, 256, (g, w, h) => { // 排水溝格柵
    g.fillStyle = "#2c2f33"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#565c62"; g.lineWidth = 14; g.strokeRect(10, 10, w - 20, h - 20);
    for (let i = 0; i < 6; i++) {
      const y = 38 + i * 34;
      g.fillStyle = "#14161a"; g.fillRect(34, y, w - 68, 17);
      g.fillStyle = "rgba(200,208,216,.35)"; g.fillRect(34, y, w - 68, 3.5);
    }
    for (const [x, y] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) {
      g.fillStyle = "#8a929a"; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
    }
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(140,110,76,${hash2(i, 271) * 0.35})`;
      g.fillRect(hash2(i, 277) * w, hash2(281, i) * h, 4, 3);
    }
  }).tex;
  const manholeTex = canvasTexture(THREE, 256, 256, (g, w, h) => { // 井蓋（圓形鑄鐵＋獸紋環）
    g.clearRect(0, 0, w, h);
    const cx = 128, cy = 128;
    g.fillStyle = "#3a3f45"; g.beginPath(); g.arc(cx, cy, 122, 0, 7); g.fill();
    g.strokeStyle = "#6e767e"; g.lineWidth = 9;
    g.beginPath(); g.arc(cx, cy, 112, 0, 7); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 82, 0, 7); g.stroke();
    g.beginPath(); g.arc(cx, cy, 34, 0, 7); g.stroke();
    for (let i = 0; i < 12; i++) { // 環上凸點
      const a = i / 12 * Math.PI * 2;
      g.fillStyle = "#7d858e";
      g.beginPath(); g.arc(cx + Math.cos(a) * 97, cy + Math.sin(a) * 97, 7, 0, 7); g.fill();
    }
    for (let i = 0; i < 6; i++) { // 輻射紋
      const a = i / 6 * Math.PI * 2 + 0.26;
      g.strokeStyle = "#5c646c"; g.lineWidth = 8;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 38, cy + Math.sin(a) * 38);
      g.lineTo(cx + Math.cos(a) * 78, cy + Math.sin(a) * 78); g.stroke();
    }
    g.fillStyle = "#22262a"; // 吊孔
    g.beginPath(); g.arc(cx - 52, cy, 10, 0, 7); g.fill();
    g.beginPath(); g.arc(cx + 52, cy, 10, 0, 7); g.fill();
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(150,120,84,${hash2(i, 283) * 0.3})`;
      const a = hash2(i, 293) * 6.28, r = hash2(307, i) * 116;
      g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 4, 3);
    }
  }).tex;
  const patchTex = canvasTexture(THREE, 256, 256, (g, w, h) => { // 破損地磚補丁（不規則邊 alphaTest）
    g.clearRect(0, 0, w, h);
    g.beginPath(); // 不規則補丁輪廓
    const pts = [];
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * Math.PI * 2, r = 88 + hash2(i, 311) * 34;
      pts.push([128 + Math.cos(a) * r, 128 + Math.sin(a) * r * 0.82]);
    }
    g.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = "#5a5548"; g.fill();
    g.save(); g.clip();
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) { // 補上的碎磚
      const v = 104 + hash2(i * 7, row * 11) * 44;
      g.fillStyle = hash2(i, row * 13) < 0.3 ? `rgb(${v + 22},${v + 2},${v - 22})` : `rgb(${v},${v + 3},${v - 4})`;
      g.beginPath();
      g.roundRect(i * 66 + (row % 2) * 30 - 14, row * 66 - 6, 60, 60, 8); g.fill();
    }
    g.strokeStyle = "rgba(44,42,36,.7)"; g.lineWidth = 3; // 裂縫
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      let px = 40 + hash2(k, 313) * 170, py = 30;
      g.moveTo(px, py);
      for (let j = 0; j < 5; j++) { px += (hash2(k * 9, j) - 0.5) * 54; py += 44; g.lineTo(px, py); }
      g.stroke();
    }
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `rgba(96,116,64,${hash2(i, 317) * 0.5})`;
      g.fillRect(hash2(i, 331) * w, hash2(337, i) * h, 4, 3);
    }
    g.restore();
  }).tex;
  const dirtPatchTex = canvasTexture(THREE, 256, 256, (g, w, h) => { // 空地土斑貼花（不規則邊）
    g.clearRect(0, 0, w, h);
    g.beginPath();
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, r = 92 + hash2(i, 347) * 32;
      pts.push([128 + Math.cos(a) * r, 128 + Math.sin(a) * r * 0.8]);
    }
    g.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = "#77644a"; g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 2600; i++) {
      const v = 96 + hash2(i, 349) * 82;
      g.fillStyle = `rgba(${v + 28},${v + 4},${v - 32},.55)`;
      g.fillRect(hash2(i, 353) * w, hash2(359, i) * h, 3, 3);
    }
    for (let i = 0; i < 130; i++) { // 邊緣草屑
      const a = hash2(i, 367) * 6.28, r = 78 + hash2(373, i) * 42;
      g.strokeStyle = "rgba(96,122,62,.8)"; g.lineWidth = 2.4;
      const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash2(i, 379) - 0.5) * 8, y - 7 - hash2(i, 383) * 8); g.stroke();
    }
    for (let i = 0; i < 60; i++) {
      const x = hash2(i, 389) * w, y = hash2(397, i) * h, r = 2.5 + hash2(i, 401) * 5;
      const v = 138 + hash2(i, 409) * 48;
      g.fillStyle = `rgb(${v},${v - 8},${v - 24})`;
      g.beginPath(); g.ellipse(x, y, r, r * 0.64, 0, 0, 7); g.fill();
    }
    g.restore();
  }).tex;
  const aoTex = canvasTexture(THREE, 256, 256, (g, w, h) => { // 假 AO 漸層（牆腳/攤位/樹下）
    g.clearRect(0, 0, w, h);
    const grad = g.createRadialGradient(128, 128, 18, 128, 128, 128);
    grad.addColorStop(0, "rgba(24,19,13,.62)");
    grad.addColorStop(0.62, "rgba(24,19,13,.34)");
    grad.addColorStop(1, "rgba(24,19,13,0)");
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }).tex;
  const fadeAlphaTex = canvasTexture(THREE, 256, 256, (g, w, h) => { // 場院貼花邊緣羽化（alphaMap, uv1）
    const grad = g.createRadialGradient(128, 128, 40, 128, 128, 128);
    grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.72, "#e8e8e8");
    grad.addColorStop(1, "#000000");
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }).tex;
  fadeAlphaTex.channel = 1; // 與 map 的平鋪 uv 分開（幾何另存 uv1 0–1）
  const paveMat = enhanceGroundMaterial(new THREE.MeshStandardMaterial({
    map: pavingTex, bumpMap: pavingTex, bumpScale: 0.55, roughness: 0.94,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    { macroScale: 0.13, macroBlend: 0.42, detailBlend: 0.14, patchScale: 0.028,
      wetDrop: 0.18, roughVar: 0.2, seed: 5.3 }); // 雙 tile 破石板磚紋重複＋濕暗反光
  // clone 不複製 onBeforeCompile，warm/cool 各自 enhance（seed 錯開圖案）
  const paveMatWarm = enhanceGroundMaterial(paveMat.clone(),
    { macroScale: 0.13, macroBlend: 0.42, detailBlend: 0.14, patchScale: 0.028,
      wetDrop: 0.18, roughVar: 0.2, seed: 8.1 });
  paveMatWarm.color.set(0xead9bc);
  const paveMatCool = enhanceGroundMaterial(paveMat.clone(),
    { macroScale: 0.13, macroBlend: 0.42, detailBlend: 0.14, patchScale: 0.028,
      wetDrop: 0.22, roughVar: 0.2, seed: 11.7 });
  paveMatCool.color.set(0xd6dee4);

  function awningTexture(colorHex) { // 條紋遮陽棚（奶油色＋攤位色）
    const c = "#" + colorHex.toString(16).padStart(6, "0");
    return canvasTexture(THREE, 384, 256, (g, w, h) => {
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? c : "#f0e6d2";
        g.fillRect(i * 64, 0, 64, h);
        g.fillStyle = "rgba(60,40,24,.28)"; g.fillRect(i * 64, 0, 4, h);
        g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(i * 64 + 26, 0, 12, h);
      }
      const grad = g.createLinearGradient(0, h - 60, 0, h);
      grad.addColorStop(0, "rgba(60,40,24,0)"); grad.addColorStop(1, "rgba(60,40,24,.35)");
      g.fillStyle = grad; g.fillRect(0, h - 60, w, 60);
    }).tex;
  }
  // 共用材質（instanced 房子用白色基底＋instanceColor 染色；代理建築 clone 後設 color）
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex, emissiveMap: wallGlowTex, emissive: 0xffb84d, emissiveIntensity: 1.15, roughness: 0.95 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95 });
  const stoneBaseMat = new THREE.MeshStandardMaterial({ map: stoneTexBase, roughness: 1 });
  const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.9 });

  /* ---------- 天空、上層底盤、光 ---------- */
  scene.background = new THREE.Color(0x9fc4d8);
  let legacySky = null;
  scene.fog = new THREE.Fog(0xb4cdd6, 200, 760);
  { // 天空漸層穹頂（黎明：地平暖白→天頂青藍）＋太陽光暈
    const skyTex = canvasTexture(THREE, 512, 512, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#6fa8c8"); grad.addColorStop(0.42, "#9fc4d8");
      grad.addColorStop(0.72, "#cfe0e2"); grad.addColorStop(0.92, "#f2e3c2");
      grad.addColorStop(1, "#e8d9b8");
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      const sunGlow = g.createRadialGradient(w * 0.72, h * 0.68, 4, w * 0.72, h * 0.68, 150);
      sunGlow.addColorStop(0, "rgba(255,240,200,.95)");
      sunGlow.addColorStop(0.25, "rgba(255,226,160,.45)");
      sunGlow.addColorStop(1, "rgba(255,226,160,0)");
      g.fillStyle = sunGlow; g.fillRect(0, 0, w, h);
    }).tex;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -10;
    scene.add(sky);
    legacySky = sky; // Shared Sky 接入成功後由 main 隱藏（fallback 保留）
  }
  const hemi = new THREE.HemisphereLight(0xcfe4ee, 0x5e6e4a, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.5);
  sun.position.set(120, 170, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -190; sun.shadow.camera.right = 190;
  sun.shadow.camera.top = 190; sun.shadow.camera.bottom = -190;
  sun.shadow.camera.far = 520; sun.shadow.bias = -0.0006;
  scene.add(sun);
  // 上層底盤（鋼鐵可見度 30%）：環形底面（內徑留天幕投影，仿 floor-001 ring 做法，
  // Shared Sky 天幕在 y=340 投影、實體環 y=150 為第 35 層底面邊緣）
  const disc = new THREE.Mesh(
    new THREE.RingGeometry(270, 640, 64, 1),
    new THREE.MeshStandardMaterial({ color: 0x5a646e, roughness: 0.7, metalness: 0.55,
      emissive: 0x1a2028, emissiveIntensity: 0.35, side: THREE.DoubleSide })
  );
  disc.rotation.x = Math.PI / 2; disc.position.y = 150;
  scene.add(disc);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(640, 4, 8, 72),
    mat(PAL.steel, 0.45, 0.7)
  );
  rim.rotation.x = Math.PI / 2; rim.position.y = 150;
  scene.add(rim);

  /* ---------- 地面主貼圖（4096 分區底圖：草地色階/土斑花點、鎮內夯土、道路底襯、
     城外獸道雙車轍＋獸蹄印、牆內外過渡；近看細節由下方貼花層補） ---------- */
  const groundTex = canvasTexture(THREE, 4096, 4096, (g, w, h) => {
    g.fillStyle = "#5e7a44"; g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, s = w / 760; // 世界 ±380m → 貼圖（≈5.4px/m）
    const W = (x, z) => [cx + x * s, cy + z * s];
    // 草原大色塊（色階層次）＋乾草/土斑
    for (let i = 0; i < 150; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 160 + Math.random() * 520;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const pick = Math.random();
      const tone = pick < 0.42 ? "86,112,58" : pick < 0.78 ? "70,96,52" : pick < 0.92 ? "128,138,78" : "116,98,68";
      grad.addColorStop(0, `rgba(${tone},.18)`); grad.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    for (let i = 0; i < 76000; i++) { // 草紋細噪
      g.fillStyle = `rgba(${58 + Math.random() * 64},${94 + Math.random() * 58},${38 + Math.random() * 36},.34)`;
      g.fillRect(Math.random() * w, Math.random() * h, 3, 5);
    }
    for (let i = 0; i < 5200; i++) { // 土斑（城外為主）
      const a = Math.random() * Math.PI * 2, r = (176 + Math.random() * 200) * s;
      g.fillStyle = `rgba(118,98,68,${0.16 + Math.random() * 0.24})`;
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r,
        6 + Math.random() * 22, 4 + Math.random() * 12, Math.random() * 3, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 3400; i++) { // 野花點（城外草原）
      const a = Math.random() * Math.PI * 2, r = (178 + Math.random() * 196) * s;
      g.fillStyle = ["rgba(240,230,210,.85)", "rgba(224,164,88,.85)",
        "rgba(196,90,74,.8)", "rgba(178,154,214,.8)"][i % 4];
      g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 4, 4);
    }
    // 城外獸道：土帶＋雙車轍＋中央草脊＋獸蹄印＋邊緣草叢漸變（出牆後漸淡入草地）
    g.lineCap = "round";
    const beastTrail = (dx, dz, width) => {
      const len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
      const px = -uz, pz = ux; // 垂直方向
      const seg = (r0, r1, off, lw, style) => {
        const [ax, ay] = W(ux * r0 + px * off, uz * r0 + pz * off);
        const [bx, by] = W(ux * r1 + px * off, uz * r1 + pz * off);
        g.strokeStyle = style; g.lineWidth = lw * s;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      };
      const steps = 92;
      for (let i = 0; i < steps; i++) {
        const r0 = 128 + (372 - 128) * i / steps, r1 = 128 + (372 - 128) * (i + 1) / steps;
        const fade = r0 < FENCE_R ? 1 : Math.max(0.12, 1 - (r0 - FENCE_R) / 215);
        seg(r0, r1, 0, width + 2.6, `rgba(88,74,52,${0.5 * fade})`);      // 土帶邊暈
        seg(r0, r1, 0, width, `rgba(126,106,76,${0.92 * fade})`);         // 踏實土面
        seg(r0, r1, -width * 0.27, 1.55, `rgba(72,56,38,${0.85 * fade})`); // 左車轍
        seg(r0, r1, width * 0.27, 1.55, `rgba(72,56,38,${0.85 * fade})`);  // 右車轍
        seg(r0, r1, 0, width * 0.3, `rgba(104,126,70,${0.22 * fade})`);    // 中央草脊
      }
      // 獸蹄印：沿轍交錯的成對小蹄（出牆後漸疏漸淡）
      for (let r = FENCE_R + 4; r < 356; r += 2.3) {
        const fade = Math.max(0.1, 1 - (r - FENCE_R) / 205);
        if (Math.random() > fade + 0.18) continue;
        const side = (Math.floor(r / 2.3) % 2) ? 1 : -1;
        for (const off of [side * width * 0.27 - 0.34, side * width * 0.27 + 0.34]) {
          const [hx, hy] = W(ux * r + px * off, uz * r + pz * off);
          g.save(); g.translate(hx, hy); g.rotate(Math.atan2(uz, ux));
          g.fillStyle = `rgba(66,52,36,${0.62 * fade})`;
          g.beginPath(); g.ellipse(0, 0, 0.46 * s, 0.27 * s, 0, 0, 7); g.fill();
          g.restore();
        }
      }
      // 邊緣草叢漸變：越靠獸道越密的草點
      for (let i = 0; i < 1500; i++) {
        const r = FENCE_R + Math.random() * 196;
        const off = (width / 2 + Math.pow(Math.random(), 1.7) * 9) * (Math.random() < 0.5 ? -1 : 1);
        const [gx, gy] = W(ux * r + px * off, uz * r + pz * off);
        g.fillStyle = `rgba(${66 + Math.random() * 44},${102 + Math.random() * 44},52,.75)`;
        g.fillRect(gx, gy, 5, 8);
      }
      for (let i = 0; i < 420; i++) { // 道上碎石
        const r = 140 + Math.random() * 215, off = (Math.random() + Math.random() - 1) * width * 0.42;
        const [sx, sy] = W(ux * r + px * off, uz * r + pz * off);
        const v = 126 + Math.random() * 58;
        g.fillStyle = `rgba(${v},${v - 8},${v - 24},.6)`;
        g.fillRect(sx, sy, 6, 5);
      }
    };
    beastTrail(0, -372, 9); beastTrail(-264, -264, 7.6); beastTrail(-264, 264, 7);
    // 鎮內夯土（中心亮、邊緣暗）
    const dirtGrad = g.createRadialGradient(cx, cy, 0, cx, cy, FENCE_R * s);
    dirtGrad.addColorStop(0, "#8a785c"); dirtGrad.addColorStop(0.72, "#7f6e52");
    dirtGrad.addColorStop(1, "#6f6049");
    g.fillStyle = dirtGrad;
    g.beginPath(); g.arc(cx, cy, FENCE_R * s, 0, 7); g.fill();
    for (let i = 0; i < 48000; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * FENCE_R * s;
      g.fillStyle = `rgba(${104 + Math.random() * 48},${87 + Math.random() * 36},${57 + Math.random() * 27},.34)`;
      g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3, 3);
    }
    // 分區底色（商業東/酒吧民宿南/獵人東北/行政西北/民居西南，淡色扇形）
    for (const [a0, a1, tone] of [[-0.75, 0.85, "rgba(214,150,80,.16)"], [0.85, 1.95, "rgba(200,120,90,.15)"],
        [-1.55, -0.75, "rgba(170,130,90,.15)"], [-2.75, -1.55, "rgba(150,160,170,.16)"],
        [1.95, 3.15, "rgba(190,175,130,.13)"], [-3.15, -2.75, "rgba(190,175,130,.13)"]]) {
      g.fillStyle = tone;
      g.beginPath(); g.moveTo(cx, cy);
      g.arc(cx, cy, FENCE_R * s, a0, a1); g.closePath(); g.fill();
    }
    // 場院色塊底襯：市場/工坊/秤重所/旅店（上方另有木板/石板貼花）
    const yard = (x, z, rx, rz, tone) => {
      const [px, py] = W(x, z);
      g.fillStyle = tone;
      g.beginPath(); g.ellipse(px, py, rx * s, rz * s, 0, 0, 7); g.fill();
    };
    yard(-20, 18, 19, 15, "rgba(96,78,54,.5)");
    yard(76, 42, 16, 12, "rgba(104,84,58,.45)");
    yard(61, 23, 13, 10, "rgba(100,84,60,.4)");
    yard(-34, 27, 13, 10, "rgba(90,104,66,.38)");
    // 道路底襯（比石板貼花寬一圈，露出深色路肩邊）
    const roadUnder = (x1, z1, x2, z2, width) => {
      const [ax, ay] = W(x1, z1), [bx, by] = W(x2, z2);
      const line = (lw, style) => {
        g.strokeStyle = style; g.lineWidth = lw * s;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      };
      line(width + 2.4, "rgba(56,47,35,.62)");
      line(width + 0.9, "rgba(104,88,64,.9)");
    };
    roadUnder(0, 0, LANDMARKS.auction.x, LANDMARKS.auction.z, 6.4);
    roadUnder(0, 0, LANDMARKS.inn.x, LANDMARKS.inn.z, 6.4);
    roadUnder(0, 0, LANDMARKS.office.x, LANDMARKS.office.z, 5.6);
    roadUnder(0, 0, LANDMARKS.market.x, LANDMARKS.market.z, 6);
    roadUnder(LANDMARKS.auction.x, LANDMARKS.auction.z, LANDMARKS.scale.x, LANDMARKS.scale.z, 5);
    roadUnder(LANDMARKS.scale.x, LANDMARKS.scale.z, LANDMARKS.workshop.x, LANDMARKS.workshop.z, 5);
    roadUnder(0, 0, LANDMARKS.record.x, LANDMARKS.record.z, 4.6);
    roadUnder(0, 0, LANDMARKS.board.x, LANDMARKS.board.z, 4.6);
    // 環形街道底襯
    for (const rr of [57, 87, 117, 144]) {
      g.strokeStyle = "rgba(56,47,35,.6)"; g.lineWidth = 9.6 * s;
      g.beginPath(); g.arc(cx, cy, rr * s, 0, 7); g.stroke();
      g.strokeStyle = "rgba(108,92,68,.92)"; g.lineWidth = 7.9 * s;
      g.beginPath(); g.arc(cx, cy, rr * s, 0, 7); g.stroke();
    }
    // 城牆內外過渡：牆內碎石巡邏帶＋牆外土草交錯帶＋牆腳暗影環
    g.strokeStyle = "rgba(150,138,112,.5)"; g.lineWidth = 6.5 * s;
    g.beginPath(); g.arc(cx, cy, (FENCE_R - 4.6) * s, 0, 7); g.stroke();
    g.strokeStyle = "rgba(96,84,60,.55)"; g.lineWidth = 8 * s;
    g.beginPath(); g.arc(cx, cy, (FENCE_R + 5.5) * s, 0, 7); g.stroke();
    g.strokeStyle = "rgba(44,38,28,.4)"; g.lineWidth = 3.4 * s;
    g.beginPath(); g.arc(cx, cy, (FENCE_R - 1.6) * s, 0, 7); g.stroke();
    g.beginPath(); g.arc(cx, cy, (FENCE_R + 1.9) * s, 0, 7); g.stroke();
    for (let i = 0; i < 7000; i++) { // 牆邊碎石/草土交錯
      const a = Math.random() * Math.PI * 2, r = (FENCE_R - 8 + Math.random() * 17) * s;
      g.fillStyle = Math.random() < 0.5
        ? `rgba(${74 + Math.random() * 42},${104 + Math.random() * 42},48,.65)`
        : `rgba(${128 + Math.random() * 44},${112 + Math.random() * 32},${82 + Math.random() * 24},.6)`;
      g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 5, 5);
    }
    // 廣場底襯（上方另有高解析石板圓盤）
    g.fillStyle = "#7e8078";
    g.beginPath(); g.arc(cx, cy, 22.6 * s, 0, 7); g.fill();
    g.strokeStyle = "rgba(180,154,94,.8)"; g.lineWidth = 4;
    g.beginPath(); g.arc(cx, cy, 21.9 * s, 0, 7); g.stroke();
  }).tex;
  groundTex.anisotropy = 16;
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(380, 64),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  group.add(ground);

  /* ---------- 遠景五區色帶（徑向漸層邊緣＋地貌暗示，隨生態指數變色） ---------- */
  // 貼圖以白/灰階為主，setZoneBands 改 material.color 時與貼圖相乘，變色邏輯不變
  function zoneTexture(id) {
    let seed = id.charCodeAt(0) * 9973;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    return canvasTexture(THREE, 512, 512, (g, w, h) => {
      const cx = 256, cy = 256;
      const grad = g.createRadialGradient(cx, cy, 30, cx, cy, 256);
      grad.addColorStop(0, "rgba(255,255,255,.97)");
      grad.addColorStop(0.55, "rgba(244,244,240,.88)");
      grad.addColorStop(0.85, "rgba(235,235,230,.42)");
      grad.addColorStop(1, "rgba(235,235,230,0)");
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.save();
      g.beginPath(); g.arc(cx, cy, 252, 0, 7); g.clip();
      const treeDots = (n, rMin, rMax, tone) => {
        for (let i = 0; i < n; i++) {
          const a = rnd() * 7, r = rMin + rnd() * (rMax - rMin);
          g.fillStyle = tone;
          g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 5 + rnd() * 11, 0, 7); g.fill();
        }
      };
      if (id === "A") {            // 疏林：稀疏樹冠點
        treeDots(90, 20, 240, "rgba(52,74,48,.4)");
        treeDots(50, 20, 240, "rgba(255,255,255,.22)");
      } else if (id === "B") {     // 草原：波紋草浪
        g.lineWidth = 7;
        for (let row = 0; row < 13; row++) {
          g.strokeStyle = row % 2 ? "rgba(255,255,255,.26)" : "rgba(70,92,52,.3)";
          g.beginPath();
          for (let x = 0; x <= w; x += 16)
            g.lineTo(x, 30 + row * 38 + Math.sin(x / 55 + row * 1.7) * 13);
          g.stroke();
        }
      } else if (id === "C") {     // 溪谷：蜿蜒水色帶＋等高弧
        g.strokeStyle = "rgba(80,96,84,.32)"; g.lineWidth = 5;
        for (let r = 60; r < 260; r += 42) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
        const stream = (lw, style) => {
          g.strokeStyle = style; g.lineWidth = lw; g.lineCap = "round";
          g.beginPath();
          for (let t = 0; t <= 1.001; t += 0.04)
            g.lineTo(30 + t * 452, cy + Math.sin(t * 9.2) * 74 + (t - 0.5) * 90);
          g.stroke();
        };
        stream(52, "rgba(168,208,224,.85)");
        stream(24, "rgba(214,238,246,.9)");
        stream(7, "rgba(255,255,255,.85)");
        treeDots(46, 90, 245, "rgba(52,74,48,.34)");
      } else if (id === "D") {     // 岩脊：鋸齒稜線
        for (let k = 0; k < 6; k++) {
          g.strokeStyle = k % 2 ? "rgba(66,60,54,.42)" : "rgba(255,255,255,.3)";
          g.lineWidth = 8 - k * 0.7;
          g.beginPath();
          const yBase = 70 + k * 72;
          for (let x = 0; x <= w; x += 42)
            g.lineTo(x, yBase + ((x / 42 + k) % 2 ? -26 : 14) + rnd() * 8);
          g.stroke();
        }
      } else {                     // E 古森邊緣：密樹冠＋同心林緣
        treeDots(210, 30, 248, "rgba(44,66,42,.45)");
        treeDots(90, 30, 248, "rgba(255,255,255,.18)");
        g.strokeStyle = "rgba(44,66,42,.35)"; g.lineWidth = 10;
        g.beginPath(); g.arc(cx, cy, 196, 0, 7); g.stroke();
      }
      g.restore();
      // 邊緣羽化：把地貌圖案也一起淡出
      const fade = g.createRadialGradient(cx, cy, 150, cx, cy, 256);
      fade.addColorStop(0, "rgba(0,0,0,0)");
      fade.addColorStop(0.72, "rgba(0,0,0,0)");
      fade.addColorStop(1, "rgba(0,0,0,1)");
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = fade; g.fillRect(0, 0, w, h);
    }).tex;
  }
  const zoneDir = { A: [-0.72, -0.69], B: [0, -1], C: [0.72, -0.69], D: [-0.72, 0.72], E: [0.28, 0.96] };
  const zoneBands = {};
  for (const z of ZONE_DEFS) {
    const [dx, dz] = zoneDir[z.id];
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(150, 40),
      new THREE.MeshStandardMaterial({
        map: zoneTexture(z.id), color: 0x5e7a44, roughness: 1,
        transparent: true, opacity: 0.55, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(dx * 430, 0.4, dz * 430);
    m.renderOrder = 1;
    group.add(m);
    zoneBands[z.id] = m;
  }

  /* ---------- 程序建築（房子規格表 → instanced / 代理群組） ---------- */
  // 非代理房子（地標 3＋民居 14）全走 InstancedMesh：牆/石基/雙坡頂/錐頂/門/煙囪/門廊柱/門廊簷/門燈
  // 共 9 個 draw；窗與半木構畫在牆面貼圖（emissiveMap 保發光窗），不再用實體窗件。
  // 代理房子（inn/auction/workshop，GLB 熱替換要能整組隱藏）維持獨立群組。
  const houseSpecs = [];
  function addHouse(x, z, w, d, hgt, wallColor, roofColor, ry = 0, sign = null, opts = {}) {
    const s = { x, z, w, d, h: hgt, wall: wallColor, roof: roofColor, ry, sign,
      roofStyle: opts.roofStyle || "gable", chimney: !!opts.chimney,
      landmark: !!opts.landmark, proxy: opts.proxy || null };
    houseSpecs.push(s);
    if (opts.box) boxColliders.push({ x, z, hw: w / 2, hd: d / 2, ry });
    else colliders.push({ x, z, r: Math.hypot(w, d) / 2 * 0.82 });
    return s;
  }
  addHouse(LANDMARKS.inn.x, LANDMARKS.inn.z, 13, 10, 6.4, PAL.plaster, PAL.roof, 0.5, "旅店",
    { proxy: "inn", landmark: true, chimney: true });
  addHouse(LANDMARKS.auction.x, LANDMARKS.auction.z, 12, 9, 5.8, 0xdcc8a8, 0x5e4a6e, -0.6, "競標所",
    { proxy: "auction", landmark: true });
  addHouse(LANDMARKS.office.x, LANDMARKS.office.z, 10, 8, 5.2, PAL.plaster, 0x4a5a6e, 0.25, "獵場監辦公室",
    { landmark: true, roofStyle: "pyramid", chimney: true });
  addHouse(LANDMARKS.scale.x, LANDMARKS.scale.z, 11, 8, 4.6, 0xcbb894, PAL.roof, -0.35, "獵獲秤重所",
    { landmark: true, chimney: true });
  addHouse(LANDMARKS.workshop.x, LANDMARKS.workshop.z, 11, 9, 5.0, 0xb59a78, 0x5e4030, -0.9, "皮革工坊",
    { proxy: "workshop", landmark: true, roofStyle: "pyramid", chimney: true });
  addHouse(LANDMARKS.record.x, LANDMARKS.record.z, 10, 8, 4.8, 0xd8e0cc, 0x3f5a4a, 0.7, "生態紀錄所",
    { landmark: true, chimney: true });
  // 民居群（填充鎮容，避開主路；雙坡/錐頂交錯、半數有煙囪）
  const homes = [
    [-46, -34, 0.4], [-58, 6, 1.1], [-30, 48, -0.3], [8, 58, 0.15], [44, 34, -0.8],
    [66, -6, 0.9], [34, -66, 0.2], [-16, -58, -0.5], [92, 18, 0.6], [-88, -44, 0.9],
    [104, -44, -0.2], [-104, 34, 0.3], [58, 78, 0.5], [-52, 84, -0.6]
  ];
  homes.forEach(([hx, hz, ry], i) =>
    addHouse(hx, hz, 7 + (Math.abs(hx * 7) % 3), 6, 4.2 + (Math.abs(hz) % 3) * 0.5,
      [PAL.plaster, 0xdcc8a8, 0xcdbb9c][Math.abs(hx + hz) % 3],
      [PAL.roof, 0x6e4a3a, 0x54604e][Math.abs(hx) % 3], ry, null,
      { roofStyle: i % 2 ? "pyramid" : "gable", chimney: i % 2 === 0 }));

  /* ---------- 繁榮城市：分區招牌建築＋環形街區約 200 棟（規劃圖，種子亂數固定佈局） ---------- */
  let citySeed = 34034;
  const crnd = () => (citySeed = (citySeed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const shopSpecs = [];
  for (const shop of CITY_SHOPS) {
    const ry = Math.atan2(-shop.x, -shop.z); // 正面朝鎮心街道
    const s = addHouse(shop.x, shop.z, shop.kind === "stable" ? 15 : 12.5, 9.5,
      shop.kind === "bar" || shop.kind === "inn2" ? 6.8 : 5.8,
      [0xe6dcc4, 0xdcc8a8, 0xe2d2b2][shop.name.length % 3],
      [0x7a4a3a, 0x5e4a6e, 0x3f6e5a, 0x8a5a34][shop.name.charCodeAt(0) % 4],
      ry, shop.name, { landmark: true, chimney: true, box: true,
        roofStyle: shop.kind === "stable" ? "pyramid" : "gable" });
    s.shopKind = shop.kind; shopSpecs.push(s);
  }
  const corridors = [ // NPC/玩家主動線淨空（廣場→地標/城門、競標→秤重→工坊）
    ...["gateN", "gateNW", "gateSW", "auction", "inn", "office", "market", "record", "board"]
      .map(k => [[0, 0], [LANDMARKS[k].x, LANDMARKS[k].z]]),
    [[LANDMARKS.auction.x, LANDMARKS.auction.z], [LANDMARKS.scale.x, LANDMARKS.scale.z]],
    [[LANDMARKS.scale.x, LANDMARKS.scale.z], [LANDMARKS.workshop.x, LANDMARKS.workshop.z]]
  ];
  const segDist = (x, z, [ax, az], [bx, bz]) => {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const tt = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    return Math.hypot(x - (ax + dx * tt), z - (az + dz * tt));
  };
  const districtOf = a => a > -0.75 && a <= 0.85 ? "commercial" : a > 0.85 && a <= 1.95 ? "leisure"
    : a > -1.55 && a <= -0.75 ? "hunter" : a > -2.75 && a <= -1.55 ? "admin" : "residential";
  const districtPalette = {
    commercial: [[0xe8d8b8, 0xa84a3a], [0xe2cfa4, 0x7a4a3a], [0xdcc8a8, 0x5e4a6e], [0xe6dcc4, 0x8a5a34]],
    leisure: [[0xe6d0b0, 0x8a4a3a], [0xdec39e, 0x6e4a3a], [0xe8d8bc, 0x7a5a44]],
    hunter: [[0xcbb894, 0x5e4030], [0xbfae8c, 0x6e4a3a], [0xd0be9c, 0x54604e]],
    admin: [[0xd8e0cc, 0x4a5a6e], [0xe0e2d4, 0x3f5a4a], [0xd4d8c8, 0x5a6a72]],
    residential: [[0xe6dcc4, 0x7a4a3a], [0xdcc8a8, 0x6e4a3a], [0xcdbb9c, 0x54604e], [0xe2d2b2, 0x8a6a4a]]
  };
  let cityBuildings = 0;
  for (const [ringR, step] of [[34, 11], [42, 11], [72, 10.5], [102, 9.5], [132, 9], [156, 8.5]]) {
    const n = Math.floor(2 * Math.PI * ringR / step);
    for (let i = 0; i < n; i++) {
      if (crnd() < 0.02) continue; // 巷口/空地
      const a = i / n * Math.PI * 2 + (crnd() - 0.5) * 0.02;
      const r = ringR + (crnd() - 0.5) * 3;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const w = 7.5 + crnd() * 3, d = 6.5 + crnd() * 2.5;
      if (houseSpecs.some(s => Math.hypot(s.x - x, s.z - z) <
          (Math.max(w, d) + Math.max(s.w, s.d)) / 2 - 0.4)) continue;
      if (corridors.some(([p1, p2], ci) => segDist(x, z, p1, p2) < (ci < 3 ? 11 : 7.4))) continue; // 城門動線加寬淨空
      if (Math.hypot(x + 20, z - 18) < 17) continue; // 市場淨空
      const dist = districtOf(a);
      const [wallC, roofC] = districtPalette[dist][Math.floor(crnd() * districtPalette[dist].length)];
      const tall = dist === "commercial" || dist === "leisure" ? 5.2 + crnd() * 2.6 : 4.2 + crnd() * 2.2;
      addHouse(x, z, w, d, tall, wallC, roofC, Math.atan2(-x, -z), null,
        { box: true, chimney: crnd() < 0.55, roofStyle: crnd() < 0.45 ? "pyramid" : "gable" });
      cityBuildings++;
    }
  }

  const localXZ = (s, lx, lz) => [ // 房子 local → 世界（local +z 為正面）
    s.x + lx * Math.cos(s.ry) + lz * Math.sin(s.ry),
    s.z - lx * Math.sin(s.ry) + lz * Math.cos(s.ry)];
  const proxies = {};
  {
    const wallsL = [], baseL = [], gableL = [], pyramidL = [], doorL = [],
      chimneyL = [], porchPostL = [], porchRoofL = [], doorLampL = [];
    const unitBox = new THREE.BoxGeometry(1, 1, 1); unitBox.translate(0, 0.5, 0);
    const chimneyGeo = mergeGeo([ // 石煙囪＋蓋板＋陶管（單位高約 1.6）
      { geo: new THREE.BoxGeometry(1, 1, 1), p: [0, 0.5, 0] },
      { geo: new THREE.BoxGeometry(1.4, 0.16, 1.4), p: [0, 1.06, 0] },
      { geo: new THREE.CylinderGeometry(0.3, 0.38, 0.55, 9), p: [0, 1.38, 0] }
    ]);
    const porchPostGeo = new THREE.CylinderGeometry(0.5, 0.55, 1, 8); porchPostGeo.translate(0, 0.5, 0);
    for (const s of houseSpecs) {
      const roofH = Math.min(s.w, s.d) * 0.52;
      if (s.proxy) { // 代理建築：獨立群組，GLB 載入後整組隱藏
        const g = new THREE.Group();
        g.position.set(s.x, 0, s.z); g.rotation.y = s.ry;
        const wm = wallMat.clone(); wm.color.set(s.wall);
        const walls = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), wm);
        walls.position.y = s.h / 2; walls.castShadow = walls.receiveShadow = true;
        const base = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.5, 0.8, s.d + 0.5), stoneBaseMat);
        base.position.y = 0.4; base.receiveShadow = true;
        const rm = roofMat.clone(); rm.color.set(s.roof);
        const roof = new THREE.Mesh(s.roofStyle === "gable" ? gableGeo() : pyramidGeo(), rm);
        roof.scale.set(s.w + 1.1, roofH, s.d + 1.1);
        roof.position.y = s.h - 0.05; roof.castShadow = true;
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.35, 0.14), doorMat);
        door.position.set(0, 1.17, s.d / 2 + 0.07);
        const trimParts = [ // 門廊雙柱＋小簷＋石階＋燈籠吊臂（合併 1 件）
          { geo: new THREE.CylinderGeometry(0.1, 0.12, 2.6, 8), p: [-1.55, 1.3, s.d / 2 + 1.2], c: 0x5e4630 },
          { geo: new THREE.CylinderGeometry(0.1, 0.12, 2.6, 8), p: [1.55, 1.3, s.d / 2 + 1.2], c: 0x5e4630 },
          { geo: new THREE.BoxGeometry(4.1, 0.15, 1.8), p: [0, 2.78, s.d / 2 + 0.85], r: [-0.22, 0, 0], c: s.roof },
          { geo: new THREE.BoxGeometry(2.3, 0.24, 1.1), p: [0, 0.12, s.d / 2 + 0.6], c: PAL.stone },
          { geo: new THREE.BoxGeometry(0.07, 0.07, 0.55), p: [1.1, 2.66, s.d / 2 + 0.28], c: 0x3a3f45 }
        ];
        if (s.chimney) {
          const cy = s.h + roofH * (s.roofStyle === "gable" ? 0.68 : 0.5);
          trimParts.push(
            { geo: new THREE.BoxGeometry(0.85, 2.1, 0.85), p: [s.w * 0.27, cy, -s.d * 0.08], c: 0x8a8d90 },
            { geo: new THREE.BoxGeometry(1.15, 0.18, 1.15), p: [s.w * 0.27, cy + 1.1, -s.d * 0.08], c: 0x73777c },
            { geo: new THREE.CylinderGeometry(0.26, 0.33, 0.6, 9), p: [s.w * 0.27, cy + 1.45, -s.d * 0.08], c: 0xa8643e });
        }
        const trim = new THREE.Mesh(mergeGeo(trimParts), vcMat);
        trim.castShadow = trim.receiveShadow = true;
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), lanternMat);
        lamp.position.set(1.1, 2.38, s.d / 2 + 0.5);
        g.add(walls, base, roof, door, trim, lamp);
        if (s.sign) {
          const sp = new THREE.Mesh(
            new THREE.PlaneGeometry(Math.min(6.4, s.w * 0.72), 1.5),
            new THREE.MeshStandardMaterial({ map: signTexture(THREE, s.sign), roughness: 0.9 }));
          sp.position.set(0, s.h - 0.45, s.d / 2 + 0.14);
          g.add(sp);
        }
        group.add(g);
        proxies[s.proxy] = g;
        continue;
      }
      // 非代理：收集 instanced transform
      wallsL.push({ p: [s.x, 0, s.z], r: [0, s.ry, 0], s: [s.w, s.h, s.d], c: s.wall });
      baseL.push({ p: [s.x, 0, s.z], r: [0, s.ry, 0], s: [s.w + 0.5, 0.8, s.d + 0.5] });
      (s.roofStyle === "gable" ? gableL : pyramidL).push(
        { p: [s.x, s.h - 0.05, s.z], r: [0, s.ry, 0], s: [s.w + 1.1, roofH, s.d + 1.1], c: s.roof });
      const [dx, dz] = localXZ(s, 0, s.d / 2 + 0.07);
      doorL.push({ p: [dx, 0, dz], r: [0, s.ry, 0], s: [1.25, 2.35, 0.14] });
      const [lx, lz] = localXZ(s, 1.1, s.d / 2 + 0.32);
      doorLampL.push({ p: [lx, 2.38, lz] });
      if (s.chimney) {
        const [chx, chz] = localXZ(s, s.w * 0.27, -s.d * 0.08);
        chimneyL.push({ p: [chx, s.h + roofH * (s.roofStyle === "gable" ? 0.55 : 0.28), chz],
          r: [0, s.ry, 0], s: [0.78, 1.3, 0.78] });
      }
      if (s.landmark) { // 門廊僅地標建築
        for (const px of [-1.55, 1.55]) {
          const [ppx, ppz] = localXZ(s, px, s.d / 2 + 1.2);
          porchPostL.push({ p: [ppx, 0, ppz], s: [0.2, 2.6, 0.2] });
        }
        const [prx, prz] = localXZ(s, 0, s.d / 2 + 0.85);
        porchRoofL.push({ p: [prx, 2.78, prz], r: [-0.22, s.ry, 0], order: "YXZ",
          s: [4.1, 0.15, 1.8], c: s.roof });
      }
      if (s.sign) {
        const [sx, sz] = localXZ(s, 0, s.d / 2 + 0.14);
        const sp = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.min(6.4, s.w * 0.72), 1.5),
          new THREE.MeshStandardMaterial({ map: signTexture(THREE, s.sign), roughness: 0.9 }));
        sp.position.set(sx, s.h - 0.45, sz); sp.rotation.y = s.ry;
        group.add(sp);
      }
    }
    instanced(unitBox, wallMat, wallsL);
    instanced(unitBox, stoneBaseMat, baseL, false);
    instanced(gableGeo(), roofMat, gableL);
    instanced(pyramidGeo(), roofMat, pyramidL);
    instanced(unitBox, doorMat, doorL, false);
    instanced(chimneyGeo, stoneBaseMat, chimneyL);
    instanced(porchPostGeo, mat(0x5e4630, 0.95), porchPostL);
    // 門廊簷：一般材質（白基底）＋instanceColor 染屋頂色
    instanced(unitBox, new THREE.MeshStandardMaterial({ roughness: 0.95 }), porchRoofL);
    instanced(new THREE.SphereGeometry(0.17, 10, 8), lanternMat, doorLampL, false, false);
  }

  /* ---------- 收容棚（紀錄所旁）＋曬皮架（工坊旁） ---------- */
  {
    const shedParts = [
      { geo: new THREE.BoxGeometry(7, 0.18, 5), p: [0, 2.7, 0], r: [0, 0, 0.1], c: PAL.hide },
      { geo: new THREE.BoxGeometry(6.6, 0.5, 0.14), p: [0, 2.35, -2.35], c: 0x6e5138 }
    ];
    for (const [px, pz] of [[-3.2, -2.2], [3.2, -2.2], [-3.2, 2.2], [3.2, 2.2]])
      shedParts.push({ geo: new THREE.CylinderGeometry(0.09, 0.11, 2.7, 8), p: [px, 1.35, pz], c: PAL.pine });
    for (let i = 0; i < 4; i++) // 棚下獸皮卷與飼料袋
      shedParts.push({ geo: new THREE.CylinderGeometry(0.3, 0.3, 2.2, 9),
        p: [-2.2 + i * 1.45, 0.32, -1.2 + (i % 2) * 1.6], r: [0, 0, Math.PI / 2],
        c: [0x9a7a52, 0x7a5a3e, 0xb59a78, 0x8a6a44][i] });
    const shed = mergedMesh(shedParts);
    shed.position.set(LANDMARKS.record.x - 9, 0, LANDMARKS.record.z + 5);
    // 曬皮架兩座（合併 1 件）：雙柱＋橫桿＋垂掛獸皮
    const rackParts = [];
    const rack = (x, z, ry) => {
      const parts = [
        { geo: new THREE.CylinderGeometry(0.09, 0.11, 3.1, 8), p: [-2.3, 1.55, 0], c: 0x5e4630 },
        { geo: new THREE.CylinderGeometry(0.09, 0.11, 3.1, 8), p: [2.3, 1.55, 0], c: 0x5e4630 },
        { geo: new THREE.CylinderGeometry(0.06, 0.06, 5.2, 8), p: [0, 2.95, 0], r: [0, 0, Math.PI / 2], c: 0x6e5138 }
      ];
      for (let i = 0; i < 3; i++)
        parts.push({ geo: new THREE.BoxGeometry(1.25, 1.9 - i * 0.22, 0.06),
          p: [-1.55 + i * 1.55, 1.95 - i * 0.1, 0.05], r: [0.06 * (i - 1), 0, 0.04 * (i - 1)],
          c: [0xb59a78, 0x9a7a52, 0xc4ab84][i] });
      rackParts.push(...placeParts(parts, x, z, ry));
    };
    rack(LANDMARKS.workshop.x + 13, LANDMARKS.workshop.z + 9, 0.5);
    rack(LANDMARKS.workshop.x + 17, LANDMARKS.workshop.z + 2, 1.15);
    mergedMesh(rackParts);
  }

  /* ---------- 招牌建築細節（櫥窗貨架/酒吧戶外座/民宿晾衣/獸欄，合併 1 件＋發光合併 1 件） ---------- */
  {
    const parts = [], glowParts2 = [];
    for (const s of shopSpecs) {
      const front = s.d / 2;
      const local = [];
      // 櫥窗（暖光玻璃）＋窗框＋門口貨架/貨箱（所有商店）
      glowParts2.push(...placeParts([
        { geo: new THREE.BoxGeometry(3.4, 1.9, 0.12), p: [-2.9, 1.55, front + 0.1] },
        { geo: new THREE.BoxGeometry(2.2, 1.9, 0.12), p: [3.1, 1.55, front + 0.1] }
      ], s.x, s.z, s.ry));
      local.push(
        { geo: new THREE.BoxGeometry(3.7, 0.16, 0.2), p: [-2.9, 2.58, front + 0.12], c: 0x5e4630 },
        { geo: new THREE.BoxGeometry(3.7, 0.16, 0.2), p: [-2.9, 0.52, front + 0.12], c: 0x5e4630 },
        { geo: new THREE.BoxGeometry(0.14, 2.1, 0.18), p: [-2.9, 1.55, front + 0.13], c: 0x5e4630 },
        { geo: new THREE.BoxGeometry(4.4, 0.14, 1.5), p: [0, 3.15, front + 0.85], r: [-0.3, 0, 0],
          c: s.shopKind === "bar" ? 0xa84a3a : s.shopKind === "inn2" ? 0x3f6e5a : 0xc47b2b });
      for (let i = 0; i < 3; i++)
        local.push({ geo: new THREE.BoxGeometry(0.8, 0.8, 0.8),
          p: [-4.6 + i * 0.95, 0.4, front + 1.15], r: [0, i * 0.4, 0], c: [0x9a7a52, 0x7a5a3e, 0xb59a78][i] });
      local.push({ geo: new THREE.CylinderGeometry(0.42, 0.46, 1.0, 11),
        p: [4.9, 0.5, front + 1.1], c: 0x8a6a44 });
      if (s.shopKind === "weapon" || s.shopKind === "armor") { // 武器架/鎧甲架
        for (let i = 0; i < 3; i++) {
          local.push({ geo: new THREE.BoxGeometry(0.09, 1.7, 0.09), p: [2.2 + i * 0.8, 1.15, front + 0.75], r: [0.35, 0, 0.12], c: 0xb0b6bc });
          local.push({ geo: new THREE.BoxGeometry(0.55, 0.75, 0.1), p: [2.2 + i * 0.8, 1.75, front + 0.45], c: 0x8a929c });
        }
      }
      if (s.shopKind === "bar") { // 戶外座：圓桌＋凳＋酒桶
        for (const tx of [-4.2, 0.2, 4.4]) {
          local.push({ geo: new THREE.CylinderGeometry(0.85, 0.85, 0.1, 12), p: [tx, 0.95, front + 3.1], c: 0x8a6f52 });
          local.push({ geo: new THREE.CylinderGeometry(0.12, 0.16, 0.9, 8), p: [tx, 0.45, front + 3.1], c: 0x5e4630 });
          for (const [ox, oz] of [[-1.15, 0], [1.15, 0], [0, 1.15]])
            local.push({ geo: new THREE.CylinderGeometry(0.34, 0.38, 0.55, 9), p: [tx + ox, 0.28, front + 3.1 + oz], c: 0x7a6046 });
          local.push({ geo: new THREE.CylinderGeometry(0.11, 0.13, 0.3, 8), p: [tx + 0.3, 1.15, front + 2.9], c: 0xc9a45c });
        }
        for (let i = 0; i < 3; i++)
          local.push({ geo: new THREE.CylinderGeometry(0.45, 0.5, 1.05, 11), p: [-6.2, 0.53, front + 1 + i * 1.1], c: 0x7a5a3e });
      }
      if (s.shopKind === "inn2") { // 晾衣繩＋衣物
        local.push({ geo: new THREE.CylinderGeometry(0.06, 0.08, 3.4, 8), p: [-6.4, 1.7, front + 2.6], c: 0x5e4630 });
        local.push({ geo: new THREE.CylinderGeometry(0.06, 0.08, 3.4, 8), p: [6.4, 1.7, front + 2.6], c: 0x5e4630 });
        local.push({ geo: new THREE.CylinderGeometry(0.02, 0.02, 12.8, 5), p: [0, 3.25, front + 2.6], r: [0, 0, Math.PI / 2], c: 0xd8d2c2 });
        for (let i = 0; i < 6; i++)
          local.push({ geo: new THREE.BoxGeometry(1.15, 1.35, 0.05), p: [-5 + i * 2, 2.55, front + 2.6],
            c: [0xf0e6d2, 0x9ab5c8, 0xc47b6b, 0xa8c09a, 0xe8d8a8, 0xb59ac8][i] });
      }
      if (s.shopKind === "stable") { // 獸欄圍欄＋乾草堆＋水槽
        for (let i = 0; i < 7; i++)
          local.push({ geo: new THREE.BoxGeometry(0.16, 1.25, 0.16), p: [-7.5 + i * 2.5, 0.62, front + 4.6], c: 0x6e5138 });
        local.push({ geo: new THREE.BoxGeometry(15.6, 0.14, 0.1), p: [0, 1.05, front + 4.6], c: 0x8a6f52 });
        local.push({ geo: new THREE.BoxGeometry(15.6, 0.14, 0.1), p: [0, 0.55, front + 4.6], c: 0x8a6f52 });
        for (const hx of [-4.5, 0.5, 5])
          local.push({ geo: new THREE.ConeGeometry(1.5, 1.7, 10), p: [hx, 0.85, front + 2.8], c: 0xd8b96a });
        local.push({ geo: new THREE.BoxGeometry(3.2, 0.55, 0.9), p: [2.8, 0.28, front + 1.4], c: 0x7a6046 });
      }
      parts.push(...placeParts(local, s.x, s.z, s.ry));
      const [gx, gz] = localXZ(s, 0, front + 1.2);
      glowPts.push([gx, 2.2, gz]);
    }
    mergedMesh(parts);
    mergedMesh(glowParts2, new THREE.MeshStandardMaterial({
      color: 0xffd98a, emissive: 0xffa83d, emissiveIntensity: 0.85 }), false, false);
  }

  /* ---------- 轉移門（平面基座＋符文石盤＋雙環反向旋轉＋光柱＋上升粒子） ---------- */
  const gate = new THREE.Group(); gate.position.set(0, 0, 0);
  const ringMat = new THREE.MeshStandardMaterial({ color: PAL.mithril, roughness: 0.3, metalness: 0.85, emissive: 0x3a5a6e, emissiveIntensity: 0.5 });
  const ringGeoParts = [{ geo: new THREE.TorusGeometry(3.1, 0.22, 12, 48), p: [0, 0, 0] }];
  for (let i = 0; i < 6; i++) { // 環上節點珠，讓旋轉看得見
    const a = i / 6 * Math.PI * 2;
    ringGeoParts.push({ geo: new THREE.SphereGeometry(0.34, 10, 8),
      p: [Math.cos(a) * 3.1, Math.sin(a) * 3.1, 0] });
  }
  const ring = new THREE.Mesh(mergeGeo(ringGeoParts), ringMat);
  ring.position.y = 3.4;
  const ring2Parts = [{ geo: new THREE.TorusGeometry(2.45, 0.11, 10, 44), p: [0, 0, 0] }];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + 0.4;
    ring2Parts.push({ geo: new THREE.OctahedronGeometry(0.3),
      p: [Math.cos(a) * 2.45, Math.sin(a) * 2.45, 0] });
  }
  const ring2 = new THREE.Mesh(mergeGeo(ring2Parts),
    new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.25, metalness: 0.6,
      emissive: 0x4a8aaa, emissiveIntensity: 0.85 }));
  ring2.position.y = 3.4;
  const portal = new THREE.Mesh(
    new THREE.CircleGeometry(2.9, 40),
    new THREE.MeshBasicMaterial({ color: 0x9fd4e8, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
  );
  portal.position.y = 3.4; portal.renderOrder = 3;
  // 基座為平面石盤（貼地符文盤），無突起、人物腳不穿透
  const plinthDraw = emissiveOnly => (g, w, h) => {
    const cx = 256, cy = 256;
    if (emissiveOnly) { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); }
    else {
      g.fillStyle = "#7d7f7c"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 3200; i++) {
        const v = 105 + Math.random() * 55;
        g.fillStyle = `rgba(${v},${v + 2},${v - 2},.6)`;
        g.fillRect(Math.random() * w, Math.random() * h, 4, 4);
      }
      g.strokeStyle = "rgba(58,60,58,.7)"; g.lineWidth = 3;
      for (const r of [86, 150, 208, 246]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * 86, cy + Math.sin(a) * 86);
        g.lineTo(cx + Math.cos(a) * 246, cy + Math.sin(a) * 246); g.stroke();
      }
    }
    // 符文環：28 枚刻紋（emissive 版只畫發光部分）
    g.strokeStyle = emissiveOnly ? "#7fd4f0" : "rgba(90,160,180,.9)";
    g.lineWidth = emissiveOnly ? 6 : 5; g.lineCap = "round";
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2;
      g.save();
      g.translate(cx + Math.cos(a) * 179, cy + Math.sin(a) * 179);
      g.rotate(a + Math.PI / 2);
      g.beginPath(); g.moveTo(0, -17); g.lineTo(0, 17); g.stroke();
      const kind = i % 4;
      g.beginPath();
      if (kind === 0) { g.moveTo(0, -12); g.lineTo(11, -2); g.moveTo(0, 2); g.lineTo(11, 12); }
      else if (kind === 1) { g.moveTo(0, -14); g.lineTo(-11, 0); g.lineTo(0, 14); }
      else if (kind === 2) { g.moveTo(-10, -8); g.lineTo(10, -8); g.moveTo(-10, 8); g.lineTo(10, 8); }
      else { g.moveTo(0, -14); g.lineTo(11, 6); g.lineTo(-11, 6); g.closePath(); }
      g.stroke();
      g.restore();
    }
    g.strokeStyle = emissiveOnly ? "#a8e4f8" : "rgba(120,190,215,.95)";
    g.lineWidth = emissiveOnly ? 8 : 6;
    g.beginPath(); g.arc(cx, cy, 118, 0, 7); g.stroke();
    g.beginPath(); g.arc(cx, cy, 240, 0, 7); g.stroke();
    g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4);
    g.strokeRect(-44, -44, 88, 88); g.restore();
  };
  const plinth = new THREE.Mesh(new THREE.CircleGeometry(5, 44),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(THREE, 512, 512, plinthDraw(false)).tex,
      emissiveMap: canvasTexture(THREE, 512, 512, plinthDraw(true)).tex,
      emissive: 0x66ccee, emissiveIntensity: 0.6, roughness: 0.9 }));
  plinth.rotation.x = -Math.PI / 2; plinth.position.y = 0.045; plinth.receiveShadow = true;
  // 垂直光柱（半透明、無碰撞）
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 3.0, 30, 28, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x8fd0e8, transparent: true, opacity: 0.06,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  pillar.position.y = 15; pillar.renderOrder = 3;
  // 上升光粒子（Points，150 顆，update 中便宜更新）
  const P_COUNT = 150;
  const pPos = new Float32Array(P_COUNT * 3);
  const pSeed = [];
  for (let i = 0; i < P_COUNT; i++)
    pSeed.push({ a: Math.random() * 7, r: 0.4 + Math.random() * 2.4,
      y: Math.random() * 10.5, v: 0.55 + Math.random() * 0.9 });
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.17, map: glowTex, color: 0xbfe8ff, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  particles.frustumCulled = false; particles.renderOrder = 4;
  gate.add(ring, ring2, portal, plinth, pillar, particles);
  group.add(gate);
  colliders.push({ x: 0, z: 0, r: 3.4 });
  // 石拱 GLB 柱腳碰撞（石拱載入後才生效；實測柱體 x 外緣 ±4.2、z -1.94..0.45，柱心取 ±3.6,-0.7）
  const archPillarColliders = [{ x: -3.6, z: -0.7, r: 1.3 }, { x: 3.6, z: -0.7, r: 1.3 }];
  // 廣場符文地磚（貼地發光磚，合併 1 件，無突起）
  const runeTileMat = new THREE.MeshBasicMaterial({ color: 0x7fd4f0, transparent: true,
    opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  {
    const tiles = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.2;
      tiles.push({ geo: new THREE.PlaneGeometry(1.25, 0.6),
        p: [Math.cos(a) * 6.6, 0.06, Math.sin(a) * 6.6], r: [-Math.PI / 2, 0, -a] });
    }
    const tileMesh = mergedMesh(tiles, runeTileMat, false, false);
    tileMesh.renderOrder = 2;
  }

  /* ---------- 生態告示板（CanvasTexture 即時重繪；木架/斜撐/瓦簷/粉筆槽/燈籠） ---------- */
  const boardPos = LANDMARKS.board;
  const boardGroup = new THREE.Group();
  boardGroup.position.set(boardPos.x, 0, boardPos.z);
  boardGroup.rotation.y = Math.atan2(-boardPos.x, -boardPos.z); // 板面朝廣場
  const boardCanvas = canvasTexture(THREE, 1024, 640, () => {});
  function drawBoard(state) {
    const g = boardCanvas.canvas.getContext("2d");
    g.fillStyle = "#2e3a33"; g.fillRect(0, 0, 1024, 640);
    g.strokeStyle = "rgba(242,239,228,.5)"; g.lineWidth = 4; g.strokeRect(14, 14, 996, 612);
    g.textAlign = "center"; g.fillStyle = "#f2efe4";
    g.font = "700 58px 'Noto Sans TC',sans-serif";
    g.fillText("獵 場 告 示 板", 512, 82);
    g.font = "400 27px 'Noto Sans TC',sans-serif"; g.fillStyle = "#c9c4ae";
    g.fillText(`第 ${state.day} 天・獵場不是無主之地`, 512, 126);
    ZONE_DEFS.forEach((z, i) => {
      const y = 168 + i * 78, pop = state.pop[z.id], band = bandOf(pop);
      g.textAlign = "left"; g.fillStyle = "#f2efe4";
      g.font = "700 33px 'Noto Sans TC',sans-serif";
      g.fillText(z.name, 56, y + 12);
      g.font = "400 24px 'Noto Sans TC',sans-serif"; g.fillStyle = "#c9c4ae";
      g.fillText(z.holder + (state.rest[z.id] ? "・休獵中" : ""), 56, y + 44);
      g.fillStyle = "rgba(255,255,255,.16)"; g.fillRect(400, y - 16, 380, 30);
      g.fillStyle = band.color; g.fillRect(400, y - 16, 380 * pop / 100, 30);
      g.textAlign = "right"; g.fillStyle = band.color;
      g.font = "700 40px 'Noto Sans TC',sans-serif";
      g.fillText(pop.toFixed(1), 968, y + 14);
      g.font = "400 24px 'Noto Sans TC',sans-serif";
      g.fillText(band.label + (pop < 44 && z.id === "C" ? " ↓" : ""), 968, y + 46);
    });
    const route = bossRoute(state.pop, state.rest);
    g.textAlign = "center";
    g.fillStyle = route.key === "assault" ? "#eda08d" : route.key === "rest" ? "#9fc7e8" : "#8fbf6f";
    g.font = "700 30px 'Noto Sans TC',sans-serif";
    g.fillText(route.label, 512, 606);
    boardCanvas.tex.needsUpdate = true;
  }
  {
    const frameParts = [
      { geo: new THREE.BoxGeometry(7.6, 4.75, 0.18), p: [0, 3.1, -0.04], c: 0x6e5138 }, // 背板
      { geo: new THREE.BoxGeometry(7.95, 0.34, 0.3), p: [0, 5.55, 0.02], c: 0x54381f },  // 邊框
      { geo: new THREE.BoxGeometry(7.95, 0.34, 0.3), p: [0, 0.65, 0.02], c: 0x54381f },
      { geo: new THREE.BoxGeometry(0.34, 5.2, 0.3), p: [-3.85, 3.1, 0.02], c: 0x54381f },
      { geo: new THREE.BoxGeometry(0.34, 5.2, 0.3), p: [3.85, 3.1, 0.02], c: 0x54381f },
      { geo: new THREE.BoxGeometry(7.9, 0.12, 0.5), p: [0, 0.52, 0.3], c: 0x8a6f52 },   // 粉筆槽
      { geo: new THREE.BoxGeometry(0.5, 0.07, 0.09), p: [-2.6, 0.62, 0.32], c: 0xf2efe4 }, // 粉筆
      { geo: new THREE.BoxGeometry(0.42, 0.16, 0.2), p: [2.4, 0.66, 0.3], c: 0x7a4a3a }   // 板擦
    ];
    for (const px of [-3.3, 3.3]) {
      frameParts.push(
        { geo: new THREE.CylinderGeometry(0.17, 0.21, 5.9, 10), p: [px, 2.95, -0.3], c: 0x5e4630 },
        { geo: new THREE.CylinderGeometry(0.09, 0.09, 3.4, 8), // 斜撐（往後撐地）
          p: [px, 1.55, -1.25], r: [0.62, 0, 0], c: 0x6e5138 },
        { geo: new THREE.BoxGeometry(0.08, 0.08, 0.85), p: [px * 1.18, 5.15, 0.35], c: 0x3a3f45 }); // 燈籠吊臂
    }
    for (const [nx, ny] of [[-3.85, 5.55], [3.85, 5.55], [-3.85, 0.65], [3.85, 0.65]])
      frameParts.push({ geo: new THREE.SphereGeometry(0.09, 8, 6), p: [nx, ny, 0.2], c: 0xc9a45c }); // 銅釘
    const frame = new THREE.Mesh(mergeGeo(frameParts), vcMat);
    frame.castShadow = frame.receiveShadow = true;
    const boardRoofMat = roofMat.clone(); boardRoofMat.color.set(PAL.roof);
    boardRoofMat.map = roofTex.clone(); boardRoofMat.map.repeat.set(3, 1);
    boardRoofMat.map.needsUpdate = true;
    const boardRoof = new THREE.Mesh(mergeGeo([ // 雙坡瓦簷
      { geo: new THREE.BoxGeometry(8.9, 0.14, 1.25), p: [0, 6.02, 0.48], r: [0.44, 0, 0] },
      { geo: new THREE.BoxGeometry(8.9, 0.14, 1.25), p: [0, 6.02, -0.48], r: [-0.44, 0, 0] },
      { geo: new THREE.CylinderGeometry(0.11, 0.11, 8.9, 8), p: [0, 6.32, 0], r: [0, 0, Math.PI / 2] }
    ]), boardRoofMat);
    boardRoof.castShadow = true;
    const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.35, 4.6),
      new THREE.MeshStandardMaterial({ map: boardCanvas.tex, roughness: 0.92 }));
    boardMesh.position.set(0, 3.1, 0.09);
    const lanterns = new THREE.Mesh(mergeGeo([
      { geo: new THREE.SphereGeometry(0.24, 12, 10), p: [-3.9, 4.78, 0.72] },
      { geo: new THREE.SphereGeometry(0.24, 12, 10), p: [3.9, 4.78, 0.72] }
    ]), lanternMat);
    boardGroup.add(frame, boardRoof, boardMesh, lanterns);
    const bry = boardGroup.rotation.y;
    for (const px of [-3.9, 3.9])
      glowPts.push([boardPos.x + px * Math.cos(bry) + 0.72 * Math.sin(bry), 4.78,
        boardPos.z - px * Math.sin(bry) + 0.72 * Math.cos(bry)]);
  }
  group.add(boardGroup);
  colliders.push({ x: boardPos.x, z: boardPos.z, r: 2.6 });

  /* ---------- 哨塔（石塔身＋鋼鐵鉚接環＋木平台欄杆＋旗幟＋beacon） ---------- */
  const tower = new THREE.Group();
  tower.position.set(LANDMARKS.tower.x + 11.3, 0, LANDMARKS.tower.z - 11.3); // 側移避開西北門獸道軸線（真機回報出口被擋）
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.2, 24, 10),
    new THREE.MeshStandardMaterial({ map: stoneTexTower, roughness: 1 }));
  shaft.position.y = 12; shaft.castShadow = shaft.receiveShadow = true;
  const ringParts = []; // 鋼鐵鉚接環（合併 1 件）
  for (const y of [5.5, 11.5, 17.5, 23.2]) {
    const r = 4.2 - 1.6 * (y / 24) + 0.09;
    ringParts.push({ geo: new THREE.TorusGeometry(r, 0.15, 8, 36), p: [0, y, 0], r: [Math.PI / 2, 0, 0], c: 0x9aa2aa });
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2;
      ringParts.push({ geo: new THREE.SphereGeometry(0.1, 7, 6),
        p: [Math.cos(a) * (r + 0.1), y, Math.sin(a) * (r + 0.1)], c: 0xc9cdd4 });
    }
  }
  const steelRings = new THREE.Mesh(mergeGeo(ringParts), vcMetal);
  const cabinMat = wallMat.clone(); cabinMat.color.set(0xcbb894);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.6, 6.4), cabinMat);
  cabin.position.y = 25.8; cabin.castShadow = true;
  const balconyParts = [ // 木平台＋欄杆＋支撐托架＋旗杆（合併 1 件）
    { geo: new THREE.CylinderGeometry(4.75, 4.75, 0.35, 18), p: [0, 23.85, 0], c: 0x8a6f52 },
    { geo: new THREE.TorusGeometry(4.42, 0.07, 7, 36), p: [0, 25.05, 0], r: [Math.PI / 2, 0, 0], c: 0x6e5138 },
    { geo: new THREE.TorusGeometry(4.42, 0.05, 7, 36), p: [0, 24.55, 0], r: [Math.PI / 2, 0, 0], c: 0x6e5138 },
    { geo: new THREE.CylinderGeometry(0.07, 0.09, 4.8, 8), p: [0, 26.3, 4.42], c: 0x5e4630 }
  ];
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    balconyParts.push({ geo: new THREE.CylinderGeometry(0.055, 0.055, 1.05, 6),
      p: [Math.cos(a) * 4.42, 24.55, Math.sin(a) * 4.42], c: 0x6e5138 });
    if (i % 3 === 0)
      balconyParts.push({ geo: new THREE.BoxGeometry(0.22, 2.3, 0.22),
        p: [Math.cos(a) * 3.55, 22.75, Math.sin(a) * 3.55],
        r: [Math.sin(a) * 0.62, 0, -Math.cos(a) * 0.62], c: 0x5e4630 });
  }
  const balcony = new THREE.Mesh(mergeGeo(balconyParts), vcMat);
  balcony.castShadow = false; // 平台陰影貢獻小，省 shadow draw
  const towerRoofMat = roofMat.clone(); towerRoofMat.color.set(0x54606a);
  const towerRoof = new THREE.Mesh(pyramidGeo(), towerRoofMat);
  towerRoof.scale.set(10.6, 3.9, 10.6); towerRoof.position.y = 27.55; towerRoof.castShadow = true;
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9a2e, emissiveIntensity: 1.6 })
  );
  beacon.position.y = 31.75; // 塔尖信標（原位置在屋頂內不可見，移至尖頂）
  const towerFlag = new THREE.Mesh(flagGeo(2.5, 1.05),
    new THREE.MeshStandardMaterial({ color: 0xa84a3a, roughness: 1, side: THREE.DoubleSide }));
  towerFlag.position.set(0, 28.55, 4.42);
  flags.push({ mesh: towerFlag, phase: 1.3, base: 0.7 });
  tower.add(shaft, steelRings, cabin, balcony, towerRoof, beacon, towerFlag);
  group.add(tower);
  glowPts.push([LANDMARKS.tower.x + 11.3, 31.75, LANDMARKS.tower.z - 11.3]);
  colliders.push({ x: LANDMARKS.tower.x + 11.3, z: LANDMARKS.tower.z - 11.3, r: 5 });

  /* ---------- 市場攤位 / 推車代理（條紋棚＋多樣貨物＋吊燈籠，每攤 4 件） ---------- */
  const stallSpots = []; // {x,z,ry} 攤位清單（攤販站位/稽核用）
  function stall(x, z, ry, awningColor, variant = 0) {
    stallSpots.push({ x, z, ry });
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const frameParts = [
      { geo: new THREE.BoxGeometry(3.4, 1.05, 1.6), p: [0, 0.55, 0], c: PAL.pine },
      { geo: new THREE.BoxGeometry(3.65, 0.12, 1.85), p: [0, 1.12, 0], c: 0x6e5138 },
      { geo: new THREE.BoxGeometry(3.4, 0.08, 0.55), p: [0, 1.78, -0.62], c: 0x8a6f52 },
      { geo: new THREE.BoxGeometry(3.4, 0.5, 0.08), p: [0, 0.32, 0.84], c: 0x6e5138 }
    ];
    for (const [px, pz] of [[-1.7, -0.9], [1.7, -0.9], [-1.7, 0.9], [1.7, 0.9]])
      frameParts.push({ geo: new THREE.CylinderGeometry(0.06, 0.075, 2.5, 8), p: [px, 1.25, pz], c: 0x5e4630 });
    const frame = new THREE.Mesh(mergeGeo(frameParts), vcMat);
    frame.castShadow = frame.receiveShadow = true;
    const awning = new THREE.Mesh(mergeGeo([ // 斜棚＋前簷垂邊
      { geo: new THREE.BoxGeometry(3.95, 0.1, 2.45), p: [0, 2.48, 0], r: [0.14, 0, 0] },
      { geo: new THREE.BoxGeometry(3.95, 0.44, 0.06), p: [0, 2.18, 1.2], r: [0.14, 0, 0] }
    ]), new THREE.MeshStandardMaterial({ map: awningTexture(awningColor), roughness: 1 }));
    awning.castShadow = true;
    const goodsParts = [];
    const crateCols = [PAL.hide, PAL.amber, 0x9a7a52, 0x7a9a52];
    for (let i = 0; i < 4; i++) // 貨箱
      goodsParts.push({ geo: new THREE.BoxGeometry(0.54, 0.42, 0.54),
        p: [-1.35 + i * 0.68, 1.39, (i % 2) * 0.55 - 0.28], r: [0, (i + variant) * 0.35, 0],
        c: crateCols[(i + variant) % 4] });
    for (let i = 0; i < 3; i++) // 獸皮卷（後架）
      goodsParts.push({ geo: new THREE.CylinderGeometry(0.21, 0.21, 1.6, 9),
        p: [-0.85 + (i % 2) * 1.7, 2.03 + Math.floor(i / 2) * 0.4, -0.62], r: [0, 0, Math.PI / 2],
        c: [0xb59a78, 0x9a7a52, 0xc4ab84][(i + variant) % 3] });
    for (let i = 0; i < 3; i++) { // 陶罐
      const px = -1.15 + i * 1.15;
      goodsParts.push(
        { geo: new THREE.SphereGeometry(0.34, 11, 9), p: [px, 1.42, 0.58], s: [1, 1.12, 1],
          c: [0xa8643e, 0x8a5a44, 0xb57a4a][(i + variant) % 3] },
        { geo: new THREE.CylinderGeometry(0.16, 0.2, 0.24, 9), p: [px, 1.82, 0.58], c: 0x7a4a30 });
    }
    goodsParts.push( // 攤旁木桶＋麻袋
      { geo: new THREE.CylinderGeometry(0.4, 0.44, 0.95, 11), p: [2.25, 0.48, 0.55], c: 0x8a6a44 },
      { geo: new THREE.SphereGeometry(0.46, 10, 8), p: [-2.2, 0.36, 0.5], s: [1, 0.78, 1], c: 0xb5a07a },
      { geo: new THREE.SphereGeometry(0.38, 10, 8), p: [-2.15, 0.92, 0.45], s: [1, 0.75, 1], c: 0xa08a62 });
    const goods = new THREE.Mesh(mergeGeo(goodsParts), vcMat);
    goods.castShadow = false; // 小貨物陰影貢獻小，省 shadow draw
    const lanterns = new THREE.Mesh(mergeGeo([
      { geo: new THREE.SphereGeometry(0.19, 11, 9), p: [-1.55, 1.92, 1.3], s: [1, 1.15, 1] },
      { geo: new THREE.SphereGeometry(0.19, 11, 9), p: [1.55, 1.92, 1.3], s: [1, 1.15, 1] }
    ]), lanternMat);
    g.add(frame, awning, goods, lanterns);
    group.add(g);
    for (const px of [-1.55, 1.55])
      glowPts.push([x + px * Math.cos(ry) + 1.3 * Math.sin(ry), 1.92,
        z - px * Math.sin(ry) + 1.3 * Math.cos(ry)]);
    colliders.push({ x, z, r: 1.9 });
    return g;
  }
  proxies.cart = stall(LANDMARKS.market.x, LANDMARKS.market.z, 0.7, 0xa84a3a, 0);
  stall(-27, 8, 1.25, 0x3f6e5a, 1);
  stall(-14, 27, 0.15, 0xc47b2b, 2);
  stall(18, 24, -0.5, 0x5e4a6e, 3);
  stall(58, 44, -0.9, 0xa84a3a, 1);      // 商業街口
  stall(76, 58, -2.2, 0x3f6e5a, 2);
  stall(-44, 52, 0.9, 0xc47b2b, 3);      // 酒吧民宿區
  stall(8, -58, 0.1, 0x5e4a6e, 0);       // 北大街

  /* ---------- 城牆環＋三城門（取代護欄；安全區＝城牆內，FENCE_R=171） ---------- */
  const exitAngles = CITY_GATES.map(g => g.ang);
  const nearExit = (a, gap = 0.045) => exitAngles.some(e => {
    let d = Math.abs(a - e) % (Math.PI * 2); // 先取模，否則 a>266° 時 d 變負、東北段牆/角樓被誤跳
    if (d > Math.PI) d = Math.PI * 2 - d;
    return d < gap;
  });
  // 城門走廊：軸線鎮內 30m→城外 30m（r 141–201）、淨通道半寬 4.75m（門洞淨寬 9.5m）
  const gateCorridorHit = (x, z, halfW = 4.75, rad = 0) => CITY_GATES.some(g => {
    const dx = Math.cos(g.ang), dz = Math.sin(g.ang);
    const along = x * dx + z * dz, lateral = Math.abs(-x * dz + z * dx);
    return along > FENCE_R - 30 && along < FENCE_R + 30 && lateral < halfW + rad;
  });
  // 安全區地面光圈：沿城牆內側貼地青色光帶，城門處斷開＋門檻光條（合併 1 件，update 脈動）
  const safeRingMat = new THREE.MeshBasicMaterial({ color: 0x5fd4e8, transparent: true,
    opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  {
    const parts = [{ geo: ringBandGeo([[167.2, 168.6], [165.6, 165.95]], exitAngles, 0.05), p: [0, 0, 0] }];
    for (const gateDef of CITY_GATES) {
      const gx = Math.cos(gateDef.ang) * FENCE_R, gz = Math.sin(gateDef.ang) * FENCE_R;
      parts.push({ geo: new THREE.PlaneGeometry(9.5, 3.2),
        p: [gx, 0, gz], r: [-Math.PI / 2, 0, -gateDef.ang - Math.PI / 2] });
    }
    // 城門道路貫通：鎮內→門洞→城外獸道口貼地石板路，出口方向一眼可見
    const roadParts = [];
    for (const gateDef of CITY_GATES) {
      const dx = Math.cos(gateDef.ang), dz = Math.sin(gateDef.ang);
      roadParts.push({ geo: scalePlaneUV(new THREE.PlaneGeometry(9.5, 68), 9.5, 68, 3.6),
        p: [dx * (FENCE_R - 8), 0, dz * (FENCE_R - 8)],
        r: [-Math.PI / 2, 0, -gateDef.ang - Math.PI / 2] });
    }
    const gateRoad = mergedMesh(roadParts, paveMatWarm, false, true); // 城門石板路貫通內外
    gateRoad.position.y = 0.045; gateRoad.renderOrder = 1;
    const safeRing = mergedMesh(parts, safeRingMat, false, false);
    safeRing.position.y = 0.07; safeRing.renderOrder = 2;
  }
  // 牆體：instanced 石砌段（高 7m 厚 2.4m）＋巡邏步道 slab＋垛口（全 instanced，共 3 draw）
  const cityWallTex = stoneTex.clone(); cityWallTex.repeat.set(2.2, 1.6); cityWallTex.needsUpdate = true;
  const wallMatCity = new THREE.MeshStandardMaterial({ map: cityWallTex, roughness: 1 });
  const wallSegL = [], walkL = [], crenelL = [], wallLampL = [];
  const fenceGlowPts = [];
  for (let a = 0; a < Math.PI * 2; a += 6 / FENCE_R) {
    if (nearExit(a, 0.072)) continue; // 城門洞淨空（約 ±12.3m；真機回報門洞被雙塔遮蔽後放寬）
    const x = Math.cos(a) * FENCE_R, z = Math.sin(a) * FENCE_R, ry = -a - Math.PI / 2;
    wallSegL.push({ p: [x, 3.5, z], r: [0, ry, 0], s: [6.5, 7, 2.4] });
    walkL.push({ p: [x, 7.25, z], r: [0, ry, 0], s: [6.5, 0.5, 3.5] });
    for (const off of [-2.1, 0, 2.1]) { // 垛口（外緣）
      const tx = -Math.sin(a), tz = Math.cos(a);
      crenelL.push({ p: [x + tx * off + Math.cos(a) * 1.35, 8.05, z + tz * off + Math.sin(a) * 1.35],
        r: [0, ry, 0], s: [1.15, 1.1, 0.55] });
    }
  }
  for (let a = 0.11; a < Math.PI * 2; a += 0.22) { // 牆內側燈籠（標示安全區邊界）
    if (nearExit(a, 0.08)) continue;
    const x = Math.cos(a) * (FENCE_R - 2.2), z = Math.sin(a) * (FENCE_R - 2.2);
    wallLampL.push({ p: [x, 5.4, z] });
    fenceGlowPts.push([x, 5.4, z]);
  }
  const unitBoxCity = new THREE.BoxGeometry(1, 1, 1);
  instanced(unitBoxCity, wallMatCity, wallSegL);
  instanced(unitBoxCity, stoneBaseMat, walkL);
  instanced(unitBoxCity, wallMatCity, crenelL);
  instanced(new THREE.SphereGeometry(0.24, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9a2e, emissiveIntensity: 1.25 }),
    wallLampL, false, false);
  // 角樓（塔身＋錐頂＋燈球，instanced 共 3 draw）：每 30° 一座，但三城門方位
  // ±15° 內跳過——135°/225° 原與西南/西北門完全重疊，真機實測角樓擋住門洞
  const cornerTowers = [];
  {
    const towerL = [], towerRoofL = [], towerLampL = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * 30 + 15) * Math.PI / 180;
      if (nearExit(a, 14.9 * Math.PI / 180)) continue; // 城門 ±15° 內不建角樓
      const x = Math.cos(a) * FENCE_R, z = Math.sin(a) * FENCE_R;
      towerL.push({ p: [x, 5.25, z] });
      towerRoofL.push({ p: [x, 10.5, z], r: [0, -a, 0], s: [9.2, 3.6, 9.2], c: 0x5a4a52 });
      towerLampL.push({ p: [x, 14.35, z] });
      fenceGlowPts.push([x, 14.35, z]);
      cornerTowers.push({ x, z, angDeg: i * 30 + 15 });
    }
    instanced(new THREE.CylinderGeometry(3.3, 4.1, 10.5, 12),
      new THREE.MeshStandardMaterial({ map: stoneTexTower, roughness: 1 }), towerL);
    instanced(pyramidGeo(), roofMat, towerRoofL);
    instanced(new THREE.SphereGeometry(0.34, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9a2e, emissiveIntensity: 1.4 }),
      towerLampL, false, false);
  }
  // 三座城門門樓（雙塔＋拱洞楣樑＋屋頂＋招牌雙面＋燈籠＋旗幟；每門 5 件）
  for (const gateDef of CITY_GATES) {
    const gx = Math.cos(gateDef.ang) * FENCE_R, gz = Math.sin(gateDef.ang) * FENCE_R;
    const g = new THREE.Group(); g.position.set(gx, 0, gz);
    g.rotation.y = -gateDef.ang - Math.PI / 2; // local +z 朝鎮內
    const stoneParts = [
      { geo: new THREE.BoxGeometry(21.5, 3.4, 5.4), p: [0, 9.3, 0], c: 0x7d7f84 },
      { geo: new THREE.BoxGeometry(22.6, 0.55, 6.2), p: [0, 11.25, 0], c: 0x666a70 },
      { geo: new THREE.BoxGeometry(11.6, 1.1, 0.7), p: [0, 7.35, 2.55], c: 0x8a8d90 },
      { geo: new THREE.CylinderGeometry(0.07, 0.09, 2.6, 8), p: [0, 12.8, 0], c: 0x5e4630 }
    ];
    const glowParts = [];
    for (const px of [-8.6, 8.6]) { // 雙塔外移，門洞淨寬 9.5m
      stoneParts.push(
        { geo: new THREE.CylinderGeometry(2.7, 3.3, 11.5, 12), p: [px, 5.75, 0], c: 0x84868c },
        { geo: new THREE.CylinderGeometry(3.15, 3.15, 0.6, 12), p: [px, 11.7, 0], c: 0x6e7278 },
        { geo: new THREE.ConeGeometry(3.5, 2.6, 12), p: [px, 13.3, 0], c: 0x5a4a52 },
        { geo: new THREE.BoxGeometry(0.9, 7.6, 5.6), p: [px > 0 ? 5.2 : -5.2, 3.8, 0], c: 0x73777e });
      glowParts.push(
        { geo: new THREE.SphereGeometry(0.36, 12, 10), p: [px, 14.85, 0] },
        { geo: new THREE.SphereGeometry(0.3, 11, 9), p: [px * 0.62, 6.4, 2.9], s: [1, 1.18, 1] },
        { geo: new THREE.SphereGeometry(0.3, 11, 9), p: [px * 0.62, 6.4, -2.9], s: [1, 1.18, 1] });
      const ry = g.rotation.y;
      glowPts.push([gx + px * Math.cos(ry), 14.85, gz - px * Math.sin(ry)]);
      // 門洞柱腳碰撞（世界座標）：通道淨寬約 ±4.75m（總寬 9.5m，視覺與碰撞一致）
      const lx = px > 0 ? 5.9 : -5.9;
      colliders.push({ x: gx + lx * Math.cos(ry), z: gz - lx * Math.sin(ry), r: 1.15 });
    }
    const stoneMesh = new THREE.Mesh(mergeGeo(stoneParts),
      new THREE.MeshStandardMaterial({ map: cityWallTex, roughness: 1, vertexColors: true }));
    stoneMesh.castShadow = stoneMesh.receiveShadow = true;
    const glowMesh = new THREE.Mesh(mergeGeo(glowParts),
      new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9a2e, emissiveIntensity: 1.15 }));
    const signMat = new THREE.MeshStandardMaterial({
      map: signTexture(THREE, gateDef.name + "・" + gateDef.zone), roughness: 0.9 });
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.7), signMat);
    sp.position.set(0, 9.3, 2.78);
    const spBack = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.7), signMat);
    spBack.position.set(0, 9.3, -2.78); spBack.rotation.y = Math.PI;
    const gateFlag = new THREE.Mesh(flagGeo(3.1, 1.2),
      new THREE.MeshStandardMaterial({ color: gateDef.color, roughness: 1, side: THREE.DoubleSide }));
    gateFlag.position.set(0, 14.05, 0);
    flags.push({ mesh: gateFlag, phase: gateDef.ang * 2, base: 0.4 });
    g.add(stoneMesh, glowMesh, sp, spBack, gateFlag);
    group.add(g);
  }
  proxies.gate = null; // 城門 GLB 若載入成功，置於北門外側作獸道門樓

  /* ---------- 植被與岩石（InstancedMesh） ---------- */
  const treeCount = 340;
  const trunkI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.26, 2.6, 7), mat(0x5e4630, 1), treeCount);
  const crownI = new THREE.InstancedMesh(new THREE.ConeGeometry(1.9, 5.6, 8), mat(PAL.pineDark, 1), treeCount);
  const crown2I = new THREE.InstancedMesh(new THREE.ConeGeometry(1.35, 4.2, 8), mat(0x3a5e3e, 1), treeCount);
  let placed = 0, guard = 0;
  while (placed < treeCount && guard++ < 6000) {
    const a = Math.random() * Math.PI * 2;
    const r = 186 + Math.pow(Math.random(), 0.7) * 330;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (gateCorridorHit(x, z, 9)) continue; // 三城門走廊淨空（樹）
    const s = 0.8 + Math.random() * 1.15;
    dummy.rotation.set(0, Math.random() * 6.28, 0);
    dummy.position.set(x, 1.3 * s, z); dummy.scale.setScalar(s); dummy.updateMatrix();
    trunkI.setMatrixAt(placed, dummy.matrix);
    dummy.position.y = (2.6 + 2.6) * s; dummy.updateMatrix();
    crownI.setMatrixAt(placed, dummy.matrix);
    dummy.position.y = (2.6 + 4.6) * s; dummy.updateMatrix();
    crown2I.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  trunkI.count = crownI.count = crown2I.count = placed;
  crownI.castShadow = crown2I.castShadow = true;
  trunkI.frustumCulled = crownI.frustumCulled = crown2I.frustumCulled = false;
  group.add(trunkI, crownI, crown2I);
  // 鎮內零星樹（instanced 樹幹＋雙層樹冠）
  const townTreePos = [[-38, -18], [28, 44], [-64, 40], [72, -38], [-24, -44], [52, 8], [-96, -8], [88, 58]];
  const townTrunkI = instanced(new THREE.CylinderGeometry(0.2, 0.32, 3, 8), mat(0x5e4630, 1),
    townTreePos.map(([tx, tz]) => ({ p: [tx, 1.5, tz] })));
  const townCrownI = instanced(new THREE.ConeGeometry(2.3, 6.4, 9), mat(PAL.pineDark, 1),
    townTreePos.map(([tx, tz], i) => ({ p: [tx, 6, tz], s: [1, 0.92 + (i % 3) * 0.14, 1] })));
  for (const [tx, tz] of townTreePos) colliders.push({ x: tx, z: tz, r: 0.55 });
  const rockI = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat(0x7d7f7c, 1), 130);
  for (let i = 0; i < 130; i++) {
    const a = Math.random() * Math.PI * 2, r = 182 + Math.random() * 300;
    if (gateCorridorHit(Math.cos(a) * r, Math.sin(a) * r, 8)) { i--; continue; } // 城門走廊淨空（岩石）
    dummy.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r);
    dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    dummy.scale.setScalar(0.5 + Math.random() * 2.1);
    dummy.updateMatrix(); rockI.setMatrixAt(i, dummy.matrix);
  }
  rockI.castShadow = true; rockI.frustumCulled = false;
  group.add(rockI);
  dummy.scale.setScalar(1); dummy.rotation.set(0, 0, 0);

  /* ---------- 地板打磨：石板貼花街道 / 木板場院 / 土路巷弄 / 細節件 / 草叢 ----------
     分層高度防 z-fight：主貼圖 0 → 草紋覆蓋 .008 → 土粒覆蓋 .014 → 場院 .019
     → 巷弄 .02 → 環街 .024 → 放射路 .028 → 廣場 .032 → 補丁 .038 → 格柵/井蓋/落葉 .04
     → AO .042（透明、renderOrder 分層）；貼花材質 polygonOffset -2，遠看不閃。 */
  const floorStats = { groundTex: "4096x4096", pavingTileM: 3.6, detailTileM: "8/9" };
  const floorScatter = [];   // 流暢檔隱藏的散佈件（落葉/碎石/補丁）
  let floorGrass = null, floorGrassFull = 0;
  {
    let fSeed = 34034034;
    const frnd = () => (fSeed = (fSeed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const RING_R = [57, 87, 117, 144];
    const nearRingStreet = (x, z, pad = 4.4) => {
      const r = Math.hypot(x, z);
      return RING_R.some(rr => Math.abs(r - rr) < pad);
    };
    const nearCorridor = (x, z, pad = 5) =>
      corridors.some(([p1, p2]) => segDist(x, z, p1, p2) < pad);
    const nearBuilding = (x, z, pad = 1.2) => houseSpecs.some(s =>
      Math.hypot(s.x - x, s.z - z) < Math.max(s.w, s.d) / 2 + pad);
    const flatGeo = (geo, tile) => planarUVXZ(geo.rotateX(-Math.PI / 2), tile);
    const roadPart = (x1, z1, x2, z2, width, y, tile = 3.6) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const geo = scalePlaneUV(new THREE.PlaneGeometry(width, len), width, len, tile);
      geo.rotateX(-Math.PI / 2);
      geo.rotateY(Math.atan2(x2 - x1, z2 - z1));
      geo.translate((x1 + x2) / 2, y, (z1 + z2) / 2);
      return { geo, p: [0, 0, 0] };
    };
    const yardParts = new Map(); // 同貼圖場院合併（vertex color 染色、uv1 羽化）
    const yardMesh = (tex, tile, x, z, w, d, ry, y, tint = 0xffffff) => {
      const geo = new THREE.PlaneGeometry(w, d);
      geo.setAttribute("uv1", geo.attributes.uv.clone()); // 羽化 alphaMap 用 0–1 uv
      scalePlaneUV(geo, w, d, tile);
      geo.rotateX(-Math.PI / 2); geo.rotateY(ry); geo.translate(x, y, z);
      if (!yardParts.has(tex)) yardParts.set(tex, []);
      yardParts.get(tex).push({ geo, p: [0, 0, 0], c: tint });
    };
    const flushYards = () => {
      for (const [tex, parts] of yardParts) {
        const m = new THREE.Mesh(mergeGeo(parts), enhanceGroundMaterial(
          new THREE.MeshStandardMaterial({
            map: tex, bumpMap: tex, bumpScale: 0.4, alphaMap: fadeAlphaTex, transparent: true,
            vertexColors: true, roughness: 0.95, depthWrite: false, polygonOffset: true,
            polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
          { macroScale: 0.18, macroBlend: 0.38, detailBlend: 0.12, patchScale: 0.04,
            wetDrop: 0.14, seed: 4.3 }));
        m.receiveShadow = true; m.renderOrder = 2;
        group.add(m);
      }
      yardParts.clear();
    };

    // 細節覆蓋層：草紋（全域）＋土粒（鎮內），補主貼圖近看顆粒
    const grassDetail = new THREE.Mesh(flatGeo(new THREE.RingGeometry(FENCE_R - 2, 380, 64), 9),
      enhanceGroundMaterial(new THREE.MeshStandardMaterial({
        map: grassDetailTex, transparent: true, opacity: 0.25, roughness: 1,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
        { macroScale: 0.15, macroBlend: 0.5, detailBlend: 0.2, patchScale: 0.026, seed: 2.2 }));
    grassDetail.position.y = 0.008; grassDetail.renderOrder = 1; grassDetail.receiveShadow = true;
    group.add(grassDetail);
    const dirtDetail = new THREE.Mesh(flatGeo(new THREE.CircleGeometry(FENCE_R - 1, 64), 8),
      enhanceGroundMaterial(new THREE.MeshStandardMaterial({
        map: dirtDetailTex, transparent: true, opacity: 0.36, roughness: 1,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
        { macroScale: 0.17, macroBlend: 0.46, detailBlend: 0.18, patchScale: 0.032, seed: 6.6 }));
    dirtDetail.position.y = 0.014; dirtDetail.renderOrder = 1; dirtDetail.receiveShadow = true;
    group.add(dirtDetail);

    // 場院：市場/工坊木板棧道、競標所石板場、秤重所木板、旅店土場（邊緣羽化）
    yardMesh(plankTex, 4, -20, 17, 37, 27, 0.18, 0.019);
    yardMesh(plankTex, 4, LANDMARKS.workshop.x, LANDMARKS.workshop.z, 27, 19, -0.9, 0.019, 0xe2d2b8);
    yardMesh(pavingTex, 3.6, LANDMARKS.auction.x, LANDMARKS.auction.z, 26, 19, -0.6, 0.019, 0xead9bc);
    yardMesh(plankTex, 4, LANDMARKS.scale.x, LANDMARKS.scale.z, 21, 15, -0.35, 0.019, 0xd8c8ac);
    yardMesh(dirtTex, 5, LANDMARKS.inn.x, LANDMARKS.inn.z, 24, 17, 0.5, 0.018, 0xcbb894);
    flushYards();
    floorStats.yards = 5;

    // 巷弄土路：環街之間的街區帶（r 62–82/92–112/122–139/149–164）挑建築間隙
    // 最大的放射角度做短巷，連接兩側環街；石板街在其上覆蓋交叉口
    const alleyAngles = [], alleySegments = [];
    for (const [r0, r1] of [[62, 82], [92, 112], [122, 139], [149, 164]]) {
      const cands = [];
      for (let a = 0; a < Math.PI * 2; a += 0.045) {
        let minD = 1e9;
        for (let r = r0; r <= r1; r += 4) {
          const x = Math.cos(a) * r, z = Math.sin(a) * r;
          for (const s of houseSpecs)
            minD = Math.min(minD, Math.hypot(s.x - x, s.z - z) - Math.max(s.w, s.d) / 2);
        }
        cands.push({ a, minD });
      }
      cands.sort((p1, p2) => p2.minD - p1.minD);
      let picked = 0;
      for (const c of cands) {
        if (picked >= 3 || c.minD < 1.1) break;
        const midR = (r0 + r1) / 2;
        if (nearCorridor(Math.cos(c.a) * midR, Math.sin(c.a) * midR, 8)) continue;
        if (alleySegments.some(sg => sg.r0 === r0 &&
            Math.abs(((sg.a - c.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.42)) continue;
        alleySegments.push({ a: c.a, r0, r1 });
        if (!alleyAngles.some(a => Math.abs(((a - c.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.05))
          alleyAngles.push(c.a);
        picked++;
      }
    }
    const alleyParts = alleySegments.map(sg => roadPart(
      Math.cos(sg.a) * (sg.r0 - 3), Math.sin(sg.a) * (sg.r0 - 3),
      Math.cos(sg.a) * (sg.r1 + 3), Math.sin(sg.a) * (sg.r1 + 3), 3.4, 0.02, 5));
    const alleyMesh = mergedMesh(alleyParts, enhanceGroundMaterial(
      new THREE.MeshStandardMaterial({
        map: dirtTex, bumpMap: dirtTex, bumpScale: 0.45, roughness: 0.97,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      { macroScale: 0.16, macroBlend: 0.44, detailBlend: 0.15, patchScale: 0.036,
        wetDrop: 0.2, seed: 9.4 }), false, true);
    alleyMesh.renderOrder = 1;
    floorStats.alleys = alleySegments.length;
    floorStats.alleySegments = alleySegments.map(sg =>
      ({ a: +sg.a.toFixed(3), r0: sg.r0, r1: sg.r1 }));

    // 環形街道石板（合併 1 draw）＋放射主路石板（合併 1 draw）
    const ringParts = RING_R.map(rr =>
      ({ geo: flatGeo(new THREE.RingGeometry(rr - 3.6, rr + 3.6, 168), 3.6), p: [0, 0.024, 0] }));
    const ringMesh = mergedMesh(ringParts, paveMat, false, true);
    ringMesh.renderOrder = 1;
    const radialDefs = [
      [LANDMARKS.auction, 6.4], [LANDMARKS.inn, 6.4], [LANDMARKS.office, 5.6],
      [LANDMARKS.market, 6], [LANDMARKS.record, 4.6], [LANDMARKS.board, 4.6]
    ];
    const radialParts = [];
    for (const [lm, width] of radialDefs) {
      const len = Math.hypot(lm.x, lm.z), ux = lm.x / len, uz = lm.z / len;
      radialParts.push(roadPart(ux * 19, uz * 19, lm.x - ux * 3, lm.z - uz * 3, width, 0.028));
    }
    radialParts.push(roadPart(LANDMARKS.auction.x, LANDMARKS.auction.z,
      LANDMARKS.scale.x, LANDMARKS.scale.z, 5, 0.028));
    radialParts.push(roadPart(LANDMARKS.scale.x, LANDMARKS.scale.z,
      LANDMARKS.workshop.x, LANDMARKS.workshop.z, 5, 0.028));
    for (const gateDef of CITY_GATES) { // 廣場→城門石板大道（接 gateRoad 貫通段）
      const dx = Math.cos(gateDef.ang), dz = Math.sin(gateDef.ang);
      radialParts.push(roadPart(dx * 19, dz * 19, dx * 132, dz * 132, 9.5, 0.028));
    }
    const radialMesh = mergedMesh(radialParts, paveMatWarm, false, true);
    radialMesh.renderOrder = 1;
    floorStats.ringStreets = RING_R.length;
    floorStats.radialRoads = radialParts.length;

    // 城門外道路銜接（地板打磨）：石板 gateRoad 末端（r≈197）以泥土漸變帶覆蓋
    // r168–214（alpha 沿長度由 0 增至 1、兩側羽化），碎裂石板散佈密度/尺寸隨
    // 距離遞減並下沉，路緣石出城後漸疏溶解——石板→泥土獸道無斷層、無浮空邊。
    // 貼地平面非碰撞體，不侵入城門走廊淨空（gateCorridorAudit 只查碰撞體/建築/角樓）。
    /* 第二輪：漸變帶加長（r158–230，72m）＋alpha 噪聲打散等高線（消除橫向硬線）、
       幾何分段貼合微地形；碎板下沉嵌入＋泥土覆邊盤＋色澤隨距離漸入泥土色。 */
    const gateFadeTex = canvasTexture(THREE, 256, 512, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h); // canvas 上=v1=城外端
      grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.3, "#d4d4d4");
      grad.addColorStop(0.52, "#8c8c8c"); grad.addColorStop(0.72, "#484848");
      grad.addColorStop(0.88, "#1c1c1c"); grad.addColorStop(1, "#000000");
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = "multiply"; // 兩側羽化
      const side = g.createLinearGradient(0, 0, w, 0);
      side.addColorStop(0, "#000000"); side.addColorStop(0.14, "#ffffff");
      side.addColorStop(0.86, "#ffffff"); side.addColorStop(1, "#000000");
      g.fillStyle = side; g.fillRect(0, 0, w, h);
      // 噪聲斑駁：alpha 等高線不規則化，石板末端橫線被打散成泥土侵蝕狀
      for (let i = 0; i < 260; i++) {
        const x = hash2(i, 601) * w, y = hash2(607, i) * h, r = 12 + hash2(i, 613) * 52;
        const gg = g.createRadialGradient(x, y, 0, x, y, r);
        const dark = hash2(i, 617) < 0.55;
        gg.addColorStop(0, dark ? "rgba(0,0,0,.5)" : "rgba(255,255,255,.42)");
        gg.addColorStop(1, "rgba(0,0,0,0)");
        g.globalCompositeOperation = dark ? "multiply" : "screen";
        g.fillStyle = gg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
      g.globalCompositeOperation = "source-over";
    }).tex;
    gateFadeTex.channel = 1;
    const gateTransParts = [];
    for (const gateDef of CITY_GATES) {
      const dx = Math.cos(gateDef.ang), dz = Math.sin(gateDef.ang);
      const geo = new THREE.PlaneGeometry(12.6, 72, 6, 28);
      geo.setAttribute("uv1", geo.attributes.uv.clone());
      scalePlaneUV(geo, 12.6, 72, 5);
      geo.rotateX(-Math.PI / 2);
      geo.rotateY(Math.atan2(dx, dz));
      geo.translate(dx * 194, 0, dz * 194); // r158–230
      const gp = geo.attributes.position;
      for (let i = 0; i < gp.count; i++) // 貼合微地形＋固定層高
        gp.setY(i, 0.04 + groundHeightAt(gp.getX(i), gp.getZ(i)));
      geo.computeVertexNormals();
      gateTransParts.push({ geo, p: [0, 0, 0] });
    }
    const gateTrans = mergedMesh(gateTransParts, enhanceGroundMaterial(
      new THREE.MeshStandardMaterial({
        map: dirtTex, bumpMap: dirtTex, bumpScale: 0.4, alphaMap: gateFadeTex,
        color: 0xcdb894, transparent: true, roughness: 0.96,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      { macroScale: 0.19, macroBlend: 0.4, detailBlend: 0.14, patchScale: 0.04,
        wetDrop: 0.2, seed: 12.9 }), false, true);
    gateTrans.renderOrder = 2;
    const brokenSlabL = [], slabMudL = [];
    const rr2 = (a, b) => a + frnd() * (b - a);
    for (const gateDef of CITY_GATES) {
      const dx = Math.cos(gateDef.ang), dz = Math.sin(gateDef.ang);
      const px = -dz, pz = dx;
      for (let i = 0; i < 34; i++) {
        const r = 184 + Math.pow(frnd(), 1.3) * 42; // 184–226，越遠越疏
        const lat = (frnd() + frnd() - 1) * 4.6;
        const shrink = Math.max(0.3, 1 - (r - 184) / 58);
        const sx = dx * r + px * lat, sz = dz * r + pz * lat;
        const sink = 0.012 + (r - 184) / 42 * 0.045; // 越遠埋越深
        const tone = Math.min(1, (r - 184) / 42); // 色澤漸入泥土
        const base = [0x6a6e72, 0x62666a, 0x726a5e, 0x68625a][Math.floor(frnd() * 4)];
        const mudC = new THREE.Color(0x77644a);
        const col = new THREE.Color(base).lerp(mudC, tone * 0.55);
        brokenSlabL.push({
          p: [sx, groundHeightAt(sx, sz) + 0.028 - sink, sz],
          r: [(frnd() - 0.5) * 0.07, frnd() * 6.28, (frnd() - 0.5) * 0.07],
          s: [rr2(0.4, 0.95) * shrink, 1, rr2(0.32, 0.72) * shrink],
          c: col.getHex() });
        slabMudL.push({ // 泥土覆邊盤：碎板周緣被土掩埋，無浮空方塊感
          p: [sx, groundHeightAt(sx, sz) + 0.045 - sink * 0.4, sz],
          r: [-Math.PI / 2, 0, frnd() * 6.28],
          s: [rr2(1.1, 1.9) * shrink + 0.5, rr2(0.9, 1.5) * shrink + 0.4, 1],
          c: [0x77644a, 0x6b5b47, 0x827052][Math.floor(frnd() * 3)] });
      }
    }
    const brokenSlabMesh = instanced(new THREE.BoxGeometry(1, 0.1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.98 }), brokenSlabL, false, true);
    floorScatter.push(brokenSlabMesh);
    const slabMudMesh = instanced(new THREE.CircleGeometry(0.62, 16),
      new THREE.MeshStandardMaterial({ alphaMap: fadeAlphaTex, transparent: true, opacity: 0.8,
        roughness: 0.94, depthWrite: false, polygonOffset: true,
        polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), slabMudL, false, true);
    slabMudMesh.renderOrder = 3;
    floorScatter.push(slabMudMesh);
    floorStats.gateTransitionSlabs = brokenSlabL.length;

    // 廣場石板圓盤（高解析）＋黃銅鑲邊環/放射鑲條＋外圈石緣
    const plaza = new THREE.Mesh(flatGeo(new THREE.CircleGeometry(21.5, 56), 3.6), paveMatCool);
    plaza.position.y = 0.032; plaza.receiveShadow = true; plaza.renderOrder = 1;
    group.add(plaza);
    const inlayParts = [];
    for (const [rIn, rOut] of [[20.68, 20.96], [13.86, 14.04], [7.66, 7.84]])
      inlayParts.push({ geo: flatGeo(new THREE.RingGeometry(rIn, rOut, 72), 3.6), p: [0, 0.04, 0], c: 0xb08d4f });
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + 0.13;
      inlayParts.push(roadPart(Math.cos(a) * 8.4, Math.sin(a) * 8.4,
        Math.cos(a) * 20.4, Math.sin(a) * 20.4, 0.2, 0.04));
      inlayParts[inlayParts.length - 1].c = 0xa8894f;
    }
    const inlay = mergedMesh(inlayParts, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.42, metalness: 0.55,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), false, true);
    inlay.renderOrder = 2;
    const plazaRim = new THREE.Mesh(new THREE.RingGeometry(21.5, 22.35, 64),
      new THREE.MeshStandardMaterial({ map: stoneTexBase, roughness: 1 }));
    plazaRim.rotation.x = -Math.PI / 2; plazaRim.position.y = 0.045; plazaRim.receiveShadow = true;
    group.add(plazaRim);

    // 路緣石（instanced 1 draw）：環街雙側＋放射路雙側＋城門大道雙側＋廣場圈
    const curbL = [], curbCols = [0x8a8d90, 0x7d7f84, 0x969aa0, 0x84868c];
    const pushCurb = (x, z, ry) => curbL.push({
      p: [x, 0.075, z], r: [0, ry, 0],
      s: [0.94 + frnd() * 0.12, 0.9 + frnd() * 0.25, 1],
      c: curbCols[Math.floor(frnd() * curbCols.length)] });
    for (const rr of RING_R) for (const edge of [rr - 3.95, rr + 3.95]) {
      const n = Math.floor(2 * Math.PI * edge / 2.35);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, x = Math.cos(a) * edge, z = Math.sin(a) * edge;
        if (nearCorridor(x, z, 6.2)) continue;                       // 放射路口讓行
        if (alleyAngles.some(aa => Math.abs(((aa - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 2.6 / edge)) continue;
        if (Math.hypot(x + 20, z - 17) < 15) continue;               // 市場棧道口
        pushCurb(x, z, -a - Math.PI / 2); // 長軸沿切線
      }
    }
    const curbAlong = (x1, z1, x2, z2, halfW, skipRings = true, fadeFrom = 0) => {
      const len = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      const px = -uz, pz = ux, ry = Math.atan2(ux, uz) + Math.PI / 2;
      for (let d = 1.2; d < len - 1; d += 2.35) for (const side of [-1, 1]) {
        const x = x1 + ux * d + px * side * halfW, z = z1 + uz * d + pz * side * halfW;
        if (skipRings && nearRingStreet(x, z, 4.6)) continue;
        if (Math.hypot(x, z) < 23.2) continue;
        // 城門路緣出城後漸疏溶解（石板路→泥土獸道銜接，不留整齊斷口）
        if (fadeFrom && Math.hypot(x, z) > fadeFrom &&
            frnd() < Math.pow((Math.hypot(x, z) - fadeFrom) / 30, 1.4)) continue;
        pushCurb(x, z, ry);
      }
    };
    for (const [lm, width] of radialDefs) {
      const len = Math.hypot(lm.x, lm.z), ux = lm.x / len, uz = lm.z / len;
      curbAlong(ux * 22, uz * 22, lm.x - ux * 4, lm.z - uz * 4, width / 2 + 0.35);
    }
    for (const gateDef of CITY_GATES) {
      const dx = Math.cos(gateDef.ang), dz = Math.sin(gateDef.ang);
      curbAlong(dx * 22, dz * 22, dx * 216, dz * 216, 5.15, false, 178); // 貫通門洞至城外漸疏
    }
    const curbGeo = (() => { // 無底面路緣石（8 三角形，省三角形預算）
      const A = [-1.125, -0.075, 0.17, 0, 0], B = [1.125, -0.075, 0.17, 1, 0];
      const C = [1.125, 0.075, 0.13, 1, 1], D = [-1.125, 0.075, 0.13, 0, 1];
      const E = [-1.125, -0.075, -0.17, 0, 0], F = [1.125, -0.075, -0.17, 1, 0];
      const G = [1.125, 0.075, -0.13, 1, 1], H = [-1.125, 0.075, -0.13, 0, 1];
      return triGeo([...quad(A, B, C, D), ...quad(F, E, H, G),
        ...quad(D, C, G, H), [B, F, G], [B, G, C], [E, A, D], [E, D, H]]);
    })();
    instanced(curbGeo,
      new THREE.MeshStandardMaterial({ roughness: 0.95 }), curbL, false, true);
    floorStats.curbs = curbL.length;

    // 排水溝格柵（環街內緣）＋井蓋（街心/廣場圈）＋破損補丁：各 instanced 1 draw
    const flatPlaneGeo = new THREE.PlaneGeometry(1, 1); flatPlaneGeo.rotateX(-Math.PI / 2);
    const grateL = [];
    for (const rr of RING_R) {
      const n = Math.floor(2 * Math.PI * rr / 27);
      for (let i = 0; i < n; i++) {
        const a = (i + 0.37) / n * Math.PI * 2;
        const x = Math.cos(a) * (rr - 2.9), z = Math.sin(a) * (rr - 2.9);
        if (nearCorridor(x, z, 6)) continue;
        grateL.push({ p: [x, 0.04, z], r: [0, -a - Math.PI / 2, 0], s: [1.25, 1, 0.85] });
      }
    }
    const grateMesh = instanced(flatPlaneGeo,
      new THREE.MeshStandardMaterial({ map: grateTex, roughness: 0.6, metalness: 0.55,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      grateL, false, true);
    grateMesh.renderOrder = 2;
    floorStats.grates = grateL.length;
    const manholeL = [];
    for (const rr of RING_R) {
      const n = Math.floor(2 * Math.PI * rr / 52);
      for (let i = 0; i < n; i++) {
        const a = (i + 0.71) / n * Math.PI * 2;
        manholeL.push({ p: [Math.cos(a) * rr, 0.04, Math.sin(a) * rr],
          r: [0, frnd() * 6.28, 0], s: [1.15, 1, 1.15] });
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.4;
      manholeL.push({ p: [Math.cos(a) * 17.4, 0.042, Math.sin(a) * 17.4],
        r: [0, frnd() * 6.28, 0], s: [1.05, 1, 1.05] });
    }
    const manholeMesh = instanced(flatPlaneGeo,
      new THREE.MeshStandardMaterial({ map: manholeTex, alphaTest: 0.5, roughness: 0.55,
        metalness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      manholeL, false, true);
    manholeMesh.renderOrder = 2;
    floorStats.manholes = manholeL.length;
    const patchL = [];
    for (let i = 0; i < 110; i++) {
      const rr = RING_R[Math.floor(frnd() * RING_R.length)];
      const a = frnd() * Math.PI * 2, r = rr + (frnd() - 0.5) * 5.6;
      const sc = 1.1 + frnd() * 1.5;
      patchL.push({ p: [Math.cos(a) * r, 0.038, Math.sin(a) * r],
        r: [0, frnd() * 6.28, 0], s: [sc, 1, sc * (0.75 + frnd() * 0.4)] });
    }
    const patchMesh = instanced(flatPlaneGeo,
      new THREE.MeshStandardMaterial({ map: patchTex, alphaTest: 0.45, roughness: 1,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      patchL, false, true);
    patchMesh.renderOrder = 2;
    floorScatter.push(patchMesh);
    floorStats.patches = patchL.length;

    // 落葉貼花：鎮內樹下/廣場邊/巷弄/市場/牆邊
    const leafL = [], leafCols = [0xffffff, 0xe8d8b8, 0xd8b88a, 0xc4a878];
    const leafSpots = [[-38, -18], [28, 44], [-64, 40], [72, -38], [-24, -44], [52, 8],
      [-96, -8], [88, 58], [-20, 17], [0, 0]];
    for (const [sx, sz] of leafSpots)
      for (let i = 0; i < 15; i++) {
        const a = frnd() * 6.28, r = 2 + frnd() * (sx === 0 && sz === 0 ? 17 : 7);
        const sc = 0.9 + frnd() * 1.1;
        leafL.push({ p: [sx + Math.cos(a) * r, 0.041, sz + Math.sin(a) * r],
          r: [0, frnd() * 6.28, 0], s: [sc, 1, sc], c: leafCols[Math.floor(frnd() * 4)] });
      }
    for (let i = 0; i < 110; i++) {
      const a = frnd() * 6.28, r = 148 + frnd() * 18;
      const sc = 0.9 + frnd() * 1.2;
      leafL.push({ p: [Math.cos(a) * r, 0.041, Math.sin(a) * r],
        r: [0, frnd() * 6.28, 0], s: [sc, 1, sc], c: leafCols[Math.floor(frnd() * 4)] });
    }
    const leafMesh = instanced(flatPlaneGeo,
      new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.32, roughness: 1,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      leafL, false, true);
    leafMesh.renderOrder = 2;
    floorScatter.push(leafMesh);
    floorStats.leaves = leafL.length;

    // 碎石（instanced 低模）：街邊/巷弄/牆腳/獸道邊
    const pebbleL = [], pebbleCols = [0x9a958a, 0x84807a, 0xb0a894, 0x7d7668];
    const pushPebble = (x, z) => {
      const sc = 0.55 + frnd() * 1.5;
      pebbleL.push({ p: [x, 0.045 * sc, z], r: [frnd() * 3, frnd() * 3, frnd() * 3],
        s: [sc, sc * 0.45, sc * (0.7 + frnd() * 0.5)],
        c: pebbleCols[Math.floor(frnd() * pebbleCols.length)] });
    };
    for (let i = 0; i < 170; i++) {
      const rr = RING_R[Math.floor(frnd() * RING_R.length)] + (frnd() < 0.5 ? -4.6 : 4.6) + (frnd() - 0.5);
      const a = frnd() * 6.28;
      if (!nearCorridor(Math.cos(a) * rr, Math.sin(a) * rr, 5)) pushPebble(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    for (const a of alleyAngles)
      for (let i = 0; i < 26; i++) {
        const r = 34 + frnd() * 128, off = (frnd() - 0.5) * 3.6;
        pushPebble(Math.cos(a) * r - Math.sin(a) * off, Math.sin(a) * r + Math.cos(a) * off);
      }
    for (let i = 0; i < 120; i++) {
      const a = frnd() * 6.28, r = FENCE_R - 7 + frnd() * 15;
      if (!gateCorridorHit(Math.cos(a) * r, Math.sin(a) * r, 6)) pushPebble(Math.cos(a) * r, Math.sin(a) * r);
    }
    for (const gateDef of CITY_GATES)
      for (let i = 0; i < 42; i++) {
        const r = FENCE_R + 4 + frnd() * 105;
        const off = (5.6 + frnd() * 3.4) * (frnd() < 0.5 ? -1 : 1);
        pushPebble(Math.cos(gateDef.ang) * r - Math.sin(gateDef.ang) * off,
          Math.sin(gateDef.ang) * r + Math.cos(gateDef.ang) * off);
      }
    const pebbleMesh = instanced(new THREE.IcosahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({ roughness: 1 }), pebbleL, false, true);
    floorScatter.push(pebbleMesh);
    floorStats.pebbles = pebbleL.length;

    // 空地土斑貼花：打破街區大面積平土（instanced 1 draw）
    const dirtPatchL = [];
    let dpGuard = 0;
    while (dirtPatchL.length < 95 && dpGuard++ < 5000) {
      const a = frnd() * 6.28, r = 27 + Math.sqrt(frnd()) * 138;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (nearRingStreet(x, z, 5) || nearCorridor(x, z, 5.6) || nearBuilding(x, z, 0.4)) continue;
      if (Math.hypot(x + 20, z - 17) < 15) continue;
      const sc = 5 + frnd() * 6;
      dirtPatchL.push({ p: [x, 0.017, z], r: [0, frnd() * 6.28, 0],
        s: [sc, 1, sc * (0.7 + frnd() * 0.45)],
        c: [0xffffff, 0xe6dcc4, 0xd8c8a8][Math.floor(frnd() * 3)] });
    }
    const dirtPatchMesh = instanced(flatPlaneGeo,
      new THREE.MeshStandardMaterial({ map: dirtPatchTex, alphaTest: 0.4, roughness: 1,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      dirtPatchL, false, true);
    dirtPatchMesh.renderOrder = 1;
    floorScatter.push(dirtPatchMesh);
    floorStats.dirtPatches = dirtPatchL.length;

    // 假 AO：建築基座/攤位/鎮內樹（instanced 漸層面片）＋城牆腳內外暗帶
    const aoL = [];
    for (const s of houseSpecs)
      aoL.push({ p: [s.x, 0.042, s.z], r: [0, s.ry, 0], s: [s.w + 3.6, 1, s.d + 3.6] });
    for (const [sx, sz] of [[-20, 18], [-27, 8], [-14, 27], [18, 24], [58, 44], [76, 58], [-44, 52], [8, -58]])
      aoL.push({ p: [sx, 0.043, sz], r: [0, 0, 0], s: [6.4, 1, 5] });
    for (const [tx, tz] of townTreePos)
      aoL.push({ p: [tx, 0.042, tz], r: [0, 0, 0], s: [5.6, 1, 5.6] });
    const aoMesh = instanced(flatPlaneGeo,
      new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false }),
      aoL, false, false);
    aoMesh.renderOrder = 3;
    floorStats.aoDecals = aoL.length;
    const wallAo = mergedMesh([
      { geo: flatGeo(new THREE.RingGeometry(FENCE_R - 6.4, FENCE_R - 1.1, 128), 6), p: [0, 0.018, 0] },
      { geo: flatGeo(new THREE.RingGeometry(FENCE_R + 1.4, FENCE_R + 6.8, 128), 6), p: [0, 0.018, 0] }
    ], new THREE.MeshBasicMaterial({ color: 0x1c1710, transparent: true, opacity: 0.17,
      depthWrite: false, side: THREE.DoubleSide }), false, false);
    wallAo.renderOrder = 1;

    // 交叉面片草叢（取代綠錐）：3 面片 60° 交叉、alphaTest、instanced 1 draw
    // 分佈：城外多（牆邊/獸道邊漸密）、牆內邊緣與街邊少、街道/廣場/走廊淨空
    const grassL = [], grassCols = [0xeef2dc, 0xdce8c4, 0xc4d4a4, 0xe8dcb0, 0xb4c894];
    const pushGrass = (x, z, sc, col) => grassL.push({
      p: [x, groundHeightAt(x, z) - 0.03, z],
      r: [(frnd() - 0.5) * 0.3, frnd() * 6.28, (frnd() - 0.5) * 0.3],
      s: [sc * (0.8 + frnd() * 0.55), sc * (0.55 + frnd() * 0.9), sc * (0.8 + frnd() * 0.55)],
      c: col || grassCols[Math.floor(frnd() * grassCols.length)] });
    const gaussT = () => (frnd() + frnd() + frnd() - 1.5) / 1.5;
    const trailLateral = (x, z) => Math.min(...CITY_GATES.map(gd =>
      Math.abs(-x * Math.sin(gd.ang) + z * Math.cos(gd.ang))));
    let guard = 0;
    while (grassL.length < 1280 && guard++ < 9000) { // 城外草原群聚（近牆較密、群間留白）
      const a = frnd() * 6.28, r = FENCE_R + 3 + Math.pow(frnd(), 1.6) * 168;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      const col = grassCols[Math.floor(frnd() * grassCols.length)]; // 同群同色調
      const k = 2 + Math.floor(Math.pow(frnd(), 1.5) * 8);
      for (let i = 0; i < k && grassL.length < 1280; i++) {
        const x = cx + gaussT() * 3.4, z = cz + gaussT() * 3.4;
        if (trailLateral(x, z) < 5.4 && Math.hypot(x, z) < 330) continue;
        pushGrass(x, z, 0.7 + frnd() * 0.95, col);
      }
    }
    for (const gateDef of CITY_GATES) // 獸道邊緣漸密帶
      for (let i = 0; i < 190; i++) {
        const r = FENCE_R + 3 + Math.pow(frnd(), 1.35) * 128;
        if (Math.sin(r * 0.09 + gateDef.ang * 3) < -0.45) continue; // 沿程疏密成段
        const off = (5.2 + Math.pow(frnd(), 1.8) * 6.5) * (frnd() < 0.5 ? -1 : 1);
        pushGrass(Math.cos(gateDef.ang) * r - Math.sin(gateDef.ang) * off,
          Math.sin(gateDef.ang) * r + Math.cos(gateDef.ang) * off, 0.8 + frnd() * 0.7);
      }
    guard = 0;
    let innerGrass = 0;
    while (innerGrass < 620 && guard++ < 12000) { // 牆內邊緣/街區空地（街道少）
      const a = frnd() * 6.28, r = 26 + Math.pow(frnd(), 0.62) * 140;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (nearRingStreet(x, z, 4.5) || nearCorridor(x, z, 5.2) || nearBuilding(x, z, 1.4)) continue;
      if (Math.hypot(x + 20, z - 17) < 14) continue; // 市場棧道
      pushGrass(x, z, 0.5 + frnd() * 0.42);
      innerGrass++;
    }
    for (let i = 0; i < 150; i++) { // 廣場/街邊磚縫小草
      const a = frnd() * 6.28, r = 22.9 + frnd() * 3.4;
      if (nearCorridor(Math.cos(a) * r, Math.sin(a) * r, 5.4)) continue;
      pushGrass(Math.cos(a) * r, Math.sin(a) * r, 0.34 + frnd() * 0.3);
    }
    // 洗牌：流暢檔砍半時各區比例不變
    for (let i = grassL.length - 1; i > 0; i--) {
      const j = Math.floor(frnd() * (i + 1));
      [grassL[i], grassL[j]] = [grassL[j], grassL[i]];
    }
    const grassGeo = mergeGeo([0, Math.PI / 3, 2 * Math.PI / 3].map(ry => ({
      geo: new THREE.PlaneGeometry(1.05, 1), p: [0, 0.48, 0], r: [0, ry, 0] })));
    floorGrass = instanced(grassGeo, new THREE.MeshStandardMaterial({
      map: grassBladeTex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1,
      emissive: 0x2e441f, emissiveIntensity: 0.32 }),
      grassL, false, true);
    floorGrassFull = grassL.length;
    floorStats.grassClumps = grassL.length;
    floorStats.grassTris = grassL.length * 6;

    // 鎮內花叢（instanced 小花球，四色；避開街道）
    const flowerL = [], flowerCols = [0xc4705e, 0xdca86a, 0xf0e6d2, 0xb6a8cc];
    let fGuard = 0;
    while (flowerL.length < 240 && fGuard++ < 6000) { // 成簇單色、簇間留白
      const a = frnd() * Math.PI * 2, r = 25 + Math.sqrt(frnd()) * 138;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      if (nearRingStreet(cx, cz, 4.2) || nearCorridor(cx, cz, 5) || nearBuilding(cx, cz, 1)) continue;
      const col = flowerCols[Math.floor(frnd() * 4)];
      const k = 2 + Math.floor(Math.pow(frnd(), 1.5) * 6);
      for (let i = 0; i < k && flowerL.length < 240; i++) {
        const x = cx + gaussT() * 1.5, z = cz + gaussT() * 1.5;
        if (nearRingStreet(x, z, 3.6) || nearCorridor(x, z, 4.6)) continue;
        const sc = 0.65 + frnd() * 0.7;
        flowerL.push({ p: [x, 0.16 + frnd() * 0.18, z], s: [sc, sc * 0.72, sc], c: col });
      }
    }
    instanced(new THREE.SphereGeometry(0.17, 7, 5),
      new THREE.MeshStandardMaterial({ roughness: 1 }), flowerL, false, false);
    floorStats.flowers = flowerL.length;
  }
  // 路燈（instanced 燈柱含燈罩＋燈球；光暈走 Points）
  const lampPos = [[16, 16], [-16, 16], [16, -16], [-16, -16], [0, -44], [-34, 30], [40, 6], [24, -40]];
  for (const [lr, lstep, loff] of [[57, 8, 0.2], [87, 10, 0.05], [117, 12, 0.3], [144, 14, 0.12]])
    for (let i = 0; i < lstep; i++) {
      const la = i / lstep * Math.PI * 2 + loff;
      const lx2 = Math.cos(la) * lr, lz2 = Math.sin(la) * lr;
      if (!gateCorridorHit(lx2, lz2, 7)) lampPos.push([lx2, lz2]); // 城門走廊不立燈柱
    }
  {
    const poleGeoL = mergeGeo([
      { geo: new THREE.CylinderGeometry(0.07, 0.1, 3.6, 8), p: [0, 1.8, 0] },
      { geo: new THREE.CylinderGeometry(0.16, 0.2, 0.35, 8), p: [0, 0.18, 0] },
      { geo: new THREE.ConeGeometry(0.42, 0.34, 10), p: [0, 4.12, 0] },
      { geo: new THREE.SphereGeometry(0.09, 8, 6), p: [0, 4.36, 0] }
    ]);
    instanced(poleGeoL, mat(0x3a3f45, 0.55, 0.55), lampPos.map(([lx, lz]) => ({ p: [lx, 0, lz] })));
    instanced(new THREE.SphereGeometry(0.25, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb84d, emissiveIntensity: 1.5 }),
      lampPos.map(([lx, lz]) => ({ p: [lx, 3.78, lz] })), false, false);
    for (const [lx, lz] of lampPos) {
      glowPts.push([lx, 3.78, lz]);
      colliders.push({ x: lx, z: lz, r: 0.3 });
    }
  }
  { // 木桶＋木箱散佈（市場/工坊/秤重所/旅店/競標所旁，instanced 各 1 件）
    const barrelProfile = [[0.01, 0], [0.33, 0], [0.42, 0.28], [0.45, 0.5], [0.42, 0.72], [0.33, 0.98], [0.01, 0.98]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const barrelSpots = [[-24.5, 22.5], [-23.5, 21.3], [-16.5, 13.2], [-30.5, 11.5], [-10.5, 30.5],
      [21.5, 27.8], [86, 48.5], [87.3, 47.2], [83.5, 35], [68.5, 28.8], [53.5, 16.2], [-42.5, 32.8],
      [54.5, -23.2], [17.5, -10.2], [-73, -15.5], [31, -55], [50, 38.5], [-52.5, -28.5], [70.5, -12.5], [-63, 47]];
    instanced(new THREE.LatheGeometry(barrelProfile, 11),
      new THREE.MeshStandardMaterial({ map: barrelTex, roughness: 0.95 }),
      barrelSpots.map(([x, z], i) => ({ p: [x, 0, z], r: [0, i * 1.7, 0], s: [1, 0.95 + (i % 3) * 0.09, 1] })));
    const crateSpots = [[-25.8, 20.8, 0.4, 0.43], [-25.8, 20.8, 0.9, 1.29], [-15.2, 14.6, 0.2, 0.43],
      [-29.2, 5.2, 1.1, 0.43], [15.2, 28.2, 0.6, 0.43], [84.8, 49.6, 0.3, 0.43], [85.9, 50.4, 0.8, 0.43],
      [66.8, 30.2, 0.5, 0.43], [55.8, 18.4, 1.2, 0.43], [-40.8, 34.2, 0.7, 0.43], [52.8, -25.4, 0.1, 0.43],
      [19.2, -12.6, 0.9, 0.43], [-70.5, -18.2, 0.4, 0.43], [28.5, -52.5, 0.6, 0.43], [-49.5, -30.8, 0.3, 0.43],
      [72.2, -9.8, 1.0, 0.43], [47.5, 40.2, 0.5, 0.43], [-60.5, 44.8, 0.8, 0.43]];
    instanced(new THREE.BoxGeometry(0.86, 0.86, 0.86),
      new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.95 }),
      crateSpots.map(([x, z, ry, y], i) => ({ p: [x, y, z], r: [0, ry, 0],
        c: [0xffffff, 0xe8dcc8, 0xd8c4a4][i % 3] })));
  }
  { // 廣場長椅＋花台（合併 1 件）＋旗杆（合併 1 件）＋四面三角旗（update 擺動）
    const benchParts = [];
    const bench = [
      { geo: new THREE.BoxGeometry(2.5, 0.14, 0.65), p: [0, 0.62, 0], c: 0x8a6f52 },
      { geo: new THREE.BoxGeometry(2.5, 0.16, 0.09), p: [0, 1.12, -0.34], r: [-0.16, 0, 0], c: 0x8a6f52 },
      { geo: new THREE.BoxGeometry(2.5, 0.16, 0.09), p: [0, 1.42, -0.39], r: [-0.16, 0, 0], c: 0x7a6046 }
    ];
    for (const px of [-1.05, 1.05]) bench.push(
      { geo: new THREE.BoxGeometry(0.14, 0.62, 0.6), p: [px, 0.31, 0], c: 0x3a3f45 },
      { geo: new THREE.BoxGeometry(0.12, 1.0, 0.12), p: [px, 1.05, -0.36], r: [-0.16, 0, 0], c: 0x3a3f45 });
    for (const deg of [0, 70, 180, 250]) { // 避開獸道與地標道路
      const a = deg * Math.PI / 180;
      const x = Math.cos(a) * 16.8, z = Math.sin(a) * 16.8;
      benchParts.push(...placeParts(bench, x, z, Math.atan2(-x, -z))); // 面朝廣場中心
      colliders.push({ x, z, r: 1.0 });
    }
    const planter = [
      { geo: new THREE.BoxGeometry(1.9, 0.58, 0.85), p: [0, 0.29, 0], c: PAL.stone },
      { geo: new THREE.BoxGeometry(1.7, 0.12, 0.68), p: [0, 0.6, 0], c: 0x4a3a28 }
    ];
    for (let i = 0; i < 6; i++)
      planter.push({ geo: new THREE.SphereGeometry(0.17, 8, 6),
        p: [-0.72 + i * 0.29, 0.78, (i % 2) * 0.3 - 0.15], s: [1, 0.75, 1],
        c: [0xc45a4a, 0xe0a458, 0x7a9a52][i % 3] });
    for (const deg of [25, 60, 95, 175]) {
      const a = deg * Math.PI / 180;
      const x = Math.cos(a) * 19.2, z = Math.sin(a) * 19.2;
      benchParts.push(...placeParts(planter, x, z, -a));
      colliders.push({ x, z, r: 0.85 });
    }
    mergedMesh(benchParts);
    const poleParts = [];
    const flagPole = (x, z, hgt, color, phase) => {
      poleParts.push(...placeParts([
        { geo: new THREE.CylinderGeometry(0.08, 0.11, hgt, 9), p: [0, hgt / 2, 0], c: 0x5e4630 },
        { geo: new THREE.CylinderGeometry(0.48, 0.58, 0.55, 10), p: [0, 0.27, 0], c: PAL.stone },
        { geo: new THREE.SphereGeometry(0.17, 10, 8), p: [0, hgt + 0.14, 0], c: 0xc9a45c }
      ], x, z, 0));
      const flag = new THREE.Mesh(flagGeo(2.7, 1.1),
        new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide }));
      flag.position.set(x, hgt - 0.12, z);
      group.add(flag);
      flags.push({ mesh: flag, phase, base: phase });
      colliders.push({ x, z, r: 0.35 });
    };
    flagPole(18, 14, 7.2, 0xc47b2b, 0.5);           // 廣場南側（避開道路與路燈）
    flagPole(-14, 18, 7.2, 0x3f6e5a, 2.4);
    flagPole(46.3, -22.7, 6.6, 0xa84a3a, 1.1);      // 競標所前
    flagPole(38.1, -28.3, 6.6, 0x5e4a6e, 3.6);
    mergedMesh(poleParts, vcMat, false); // 細旗杆不投陰影
  }
  /* ---------- 繁榮感：街道人流（instanced 程序小人）＋燈籠串/晾衣/水井裝飾 ---------- */
  const decorGroup = new THREE.Group(); group.add(decorGroup);
  const CROWD_MAX = 90;
  const crowdAgents = [];
  {
    let cSeed = 777;
    const cr = () => (cSeed = (cSeed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const clothes = [0xa84a3a, 0x3f6e5a, 0xc47b2b, 0x5e4a6e, 0x4a6a8a, 0x8a6a4a, 0x7a9a52, 0xb59a78];
    const skins = [0xe8b48f, 0xd9a37e, 0xc98d64, 0xb57a4e, 0x9a6a48];
    const hairs = [0x2a2018, 0x4a3a28, 0x6e3a2a, 0x8a8a86, 0x22201e, 0xc9a86a];
    for (let i = 0; i < CROWD_MAX; i++) {
      const ringR = [57, 87, 117, 144][i % 4] + (cr() - 0.5) * 3;
      crowdAgents.push({
        ringR, ang: cr() * Math.PI * 2, dir: cr() < 0.5 ? 1 : -1,
        speed: (0.9 + cr() * 0.9) / ringR, phase: cr() * 6.28,
        scale: 0.92 + cr() * 0.16, color: clothes[i % clothes.length],
        skin: skins[i % skins.length], hair: hairs[(i * 7) % hairs.length]
      });
    }
  }
  // 人流人形分件 instanced：軀幹/頭/髮/雙臂/雙腿各 1 draw，矩陣動畫擺臂擺腿
  const crowdTorsoGeo = mergeGeo([
    { geo: new THREE.BoxGeometry(0.42, 0.72, 0.25), p: [0, 1.14, 0] },
    { geo: new THREE.CylinderGeometry(0.25, 0.35, 0.5, 8), p: [0, 0.66, 0] },
    { geo: new THREE.BoxGeometry(0.44, 0.09, 0.27), p: [0, 0.94, 0] }
  ]);
  const crowdLimbGeo = mergeGeo([
    { geo: new THREE.BoxGeometry(0.115, 0.62, 0.135), p: [0, -0.31, 0] }
  ]);
  const crowdLegGeo = mergeGeo([
    { geo: new THREE.BoxGeometry(0.15, 0.78, 0.17), p: [0, -0.39, 0] },
    { geo: new THREE.BoxGeometry(0.15, 0.09, 0.28), p: [0, -0.80, 0.05] }
  ]);
  const mkCrowdPart = (geo, rough = 0.95) => {
    const im = new THREE.InstancedMesh(geo,
      new THREE.MeshStandardMaterial({ roughness: rough }), CROWD_MAX);
    im.frustumCulled = false; im.castShadow = false;
    group.add(im); return im;
  };
  const crowdBody = mkCrowdPart(crowdTorsoGeo);
  const crowdHead = mkCrowdPart(new THREE.SphereGeometry(0.155, 12, 10), 0.8);
  const crowdHair = mkCrowdPart(
    new THREE.SphereGeometry(0.168, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), 0.95);
  const crowdArmL = mkCrowdPart(crowdLimbGeo), crowdArmR = mkCrowdPart(crowdLimbGeo);
  const crowdLegL = mkCrowdPart(crowdLegGeo), crowdLegR = mkCrowdPart(crowdLegGeo);
  const crowdParts = [crowdBody, crowdHead, crowdHair, crowdArmL, crowdArmR, crowdLegL, crowdLegR];
  crowdAgents.forEach((ag, i) => {
    crowdBody.setColorAt(i, new THREE.Color(ag.color));
    crowdArmL.setColorAt(i, new THREE.Color(ag.color));
    crowdArmR.setColorAt(i, new THREE.Color(ag.color));
    crowdHead.setColorAt(i, new THREE.Color(ag.skin));
    crowdHair.setColorAt(i, new THREE.Color(ag.hair));
    crowdLegL.setColorAt(i, new THREE.Color(0x3a3f45));
    crowdLegR.setColorAt(i, new THREE.Color(0x3a3f45));
  });
  for (const part of crowdParts)
    if (part.instanceColor) part.instanceColor.needsUpdate = true;
  let crowdVisible = CROWD_MAX;
  const crowdDummy = new THREE.Object3D();
  /* 人流避障：環道只避開環形街區建築，民居/招牌店/攤位/路燈/水井/木樁等
     散佈碰撞體原未避開，人流會直接穿過（攤販穿模根因）。每幀把環道位置
     推出全部碰撞體（圓形＋建築矩形，迭代 3 次收斂），沿障礙邊緣繞行。 */
  const CROWD_R = 0.4; // 人流身體半徑（含擺臂）＋安全邊距
  let crowdObstacles = null, crowdObstacleKey = "";
  function refreshCrowdObstacles() {
    const key = colliders.length + "/" + boxColliders.length;
    if (key === crowdObstacleKey) return;
    crowdObstacleKey = key;
    crowdObstacles = crowdAgents.map(ag => ({
      circles: colliders.filter(c =>
        Math.abs(Math.hypot(c.x, c.z) - ag.ringR) < c.r + 3.5),
      boxes: boxColliders.filter(b =>
        Math.abs(Math.hypot(b.x, b.z) - ag.ringR) < Math.hypot(b.hw, b.hd) + 3.5)
    }));
  }
  function avoidObstacles(agIdx, x, z) {
    const obs = crowdObstacles[agIdx];
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const c of obs.circles) {
        const dx = x - c.x, dz = z - c.z, min = c.r + CROWD_R;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2) || 0.001;
          x = c.x + dx / d * min; z = c.z + dz / d * min; moved = true;
        }
      }
      for (const b of obs.boxes) {
        const dx = x - b.x, dz = z - b.z;
        if (dx * dx + dz * dz > 400) continue;
        const cos = Math.cos(b.ry), sin = Math.sin(b.ry);
        const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
        const px = b.hw + CROWD_R - Math.abs(lx), pz = b.hd + CROWD_R - Math.abs(lz);
        if (px > 0 && pz > 0) {
          let nlx = lx, nlz = lz;
          if (px < pz) nlx = Math.sign(lx || 1) * (b.hw + CROWD_R);
          else nlz = Math.sign(lz || 1) * (b.hd + CROWD_R);
          x = b.x + nlx * cos + nlz * sin;
          z = b.z - nlx * sin + nlz * cos; moved = true;
        }
      }
      if (!moved) break;
    }
    return [x, z];
  }
  /* 攤販：每攤一名，站攤台後方（local -z，距櫃台後緣 0.75m 不重疊），
     面朝顧客側（+z）；instanced 分件與人流共用幾何，待機微晃＋偶爾抬手招呼 */
  const vendorSpots = stallSpots.map((s, i) => {
    const lx = (i % 3 - 1) * 0.55, lz = -1.55;
    return {
      x: s.x + lx * Math.cos(s.ry) + lz * Math.sin(s.ry),
      z: s.z - lx * Math.sin(s.ry) + lz * Math.cos(s.ry),
      yaw: s.ry, phase: i * 1.37, scale: 0.94 + (i % 4) * 0.04,
      color: [0x8a5a34, 0x3f6e5a, 0xa84a3a, 0x4a6a8a][i % 4]
    };
  });
  const mkVendorPart = geo => {
    const im = new THREE.InstancedMesh(geo,
      new THREE.MeshStandardMaterial({ roughness: 0.95 }), vendorSpots.length);
    im.frustumCulled = false; im.castShadow = false;
    group.add(im); return im;
  };
  const vendorBodyGeo = mergeGeo([ // 軀幹＋雙腿合併（靜止站姿，省 draw）
    { geo: new THREE.BoxGeometry(0.42, 0.72, 0.25), p: [0, 1.14, 0] },
    { geo: new THREE.CylinderGeometry(0.25, 0.35, 0.5, 8), p: [0, 0.66, 0] },
    { geo: new THREE.BoxGeometry(0.44, 0.09, 0.27), p: [0, 0.94, 0] },
    { geo: new THREE.BoxGeometry(0.15, 0.78, 0.17), p: [-0.13, 0.45, 0] },
    { geo: new THREE.BoxGeometry(0.15, 0.78, 0.17), p: [0.13, 0.45, 0] },
    { geo: new THREE.BoxGeometry(0.15, 0.09, 0.28), p: [-0.13, 0.04, 0.05] },
    { geo: new THREE.BoxGeometry(0.15, 0.09, 0.28), p: [0.13, 0.04, 0.05] }
  ]);
  const vendorParts = {
    body: mkVendorPart(vendorBodyGeo), head: mkVendorPart(crowdHead.geometry),
    hair: mkVendorPart(crowdHair.geometry),
    armL: mkVendorPart(crowdLimbGeo), armR: mkVendorPart(crowdLimbGeo)
  };
  vendorSpots.forEach((v, i) => {
    vendorParts.body.setColorAt(i, new THREE.Color(v.color));
    vendorParts.armL.setColorAt(i, new THREE.Color(v.color));
    vendorParts.armR.setColorAt(i, new THREE.Color(v.color));
    vendorParts.head.setColorAt(i, new THREE.Color(0xd9a37e));
    vendorParts.hair.setColorAt(i, new THREE.Color(0x2a2018));
  });
  for (const part of Object.values(vendorParts))
    if (part.instanceColor) part.instanceColor.needsUpdate = true;
  let vendorT = 0;
  function updateVendors(dt) {
    vendorT += dt;
    vendorSpots.forEach((v, i) => {
      const sway = Math.sin(vendorT * 1.3 + v.phase) * 0.05;
      const wave = Math.max(0, Math.sin(vendorT * 0.45 + v.phase * 2.1)) ** 6;
      const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw), s = v.scale;
      const place = (im, lx, ly, swingX) => {
        crowdDummy.position.set(v.x + (lx * cosY) * s, ly * s, v.z - (lx * sinY) * s);
        crowdDummy.rotation.set(swingX, v.yaw, sway * 0.4, "YXZ");
        crowdDummy.scale.setScalar(s);
        crowdDummy.updateMatrix();
        im.setMatrixAt(i, crowdDummy.matrix);
      };
      place(vendorParts.body, 0, 0, sway * 0.3);
      place(vendorParts.head, 0, 1.74, sway * 0.3);
      place(vendorParts.hair, 0, 1.78, sway * 0.3);
      place(vendorParts.armL, -0.28, 1.44, -0.25 + sway); // 手扶櫃台意象
      place(vendorParts.armR, 0.28, 1.44, -0.25 - wave * 2.2); // 偶爾抬手招呼
    });
    for (const part of Object.values(vendorParts)) part.instanceMatrix.needsUpdate = true;
  }
  function updateCrowd(dt) {
    refreshCrowdObstacles();
    for (let i = 0; i < crowdVisible; i++) {
      const ag = crowdAgents[i];
      ag.ang += ag.dir * ag.speed * dt;
      ag.phase += dt * 7;
      const rawX = Math.cos(ag.ang) * ag.ringR, rawZ = Math.sin(ag.ang) * ag.ringR;
      const [x, z] = avoidObstacles(i, rawX, rawZ);
      const bob = Math.abs(Math.sin(ag.phase)) * 0.06;
      // 朝向依實際位移（繞障時轉向障礙邊緣），靜止/首幀用切線方向
      let yaw = Math.atan2(-Math.sin(ag.ang) * ag.dir, Math.cos(ag.ang) * ag.dir);
      if (ag.x !== undefined && dt > 0) {
        const mvx = x - ag.x, mvz = z - ag.z;
        if (mvx * mvx + mvz * mvz > 1e-6) yaw = Math.atan2(mvx, mvz);
      }
      ag.x = x; ag.z = z; ag.yaw = yaw;
      const s = ag.scale, swing = Math.sin(ag.phase) * 0.55;
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const place = (im, lx, ly, swingX) => {
        crowdDummy.position.set(x + (lx * cosY) * s, ly * s + bob, z - (lx * sinY) * s);
        crowdDummy.rotation.set(swingX, yaw, 0, "YXZ");
        crowdDummy.scale.setScalar(s);
        crowdDummy.updateMatrix();
        im.setMatrixAt(i, crowdDummy.matrix);
      };
      place(crowdBody, 0, 0, 0);
      place(crowdHead, 0, 1.74, 0);
      place(crowdHair, 0, 1.78, 0);
      place(crowdArmL, -0.28, 1.44, swing);
      place(crowdArmR, 0.28, 1.44, -swing);
      place(crowdLegL, -0.13, 0.84, -swing * 0.9);
      place(crowdLegR, 0.13, 0.84, swing * 0.9);
    }
    for (const part of crowdParts) {
      part.count = crowdVisible;
      part.instanceMatrix.needsUpdate = true;
    }
    updateVendors(dt);
  }
  /* 人流稽核：全員環道全周取樣（避障後位置）與碰撞體交集，應為 0；
     攤販另查與攤台櫃體（local |x|<1.85,|z|<0.95）間距 */
  function crowdAudit(steps = 360) {
    refreshCrowdObstacles();
    const hits = [];
    crowdAgents.forEach((ag, i) => {
      for (let k = 0; k < steps; k++) {
        const a = k / steps * Math.PI * 2;
        const [x, z] = avoidObstacles(i, Math.cos(a) * ag.ringR, Math.sin(a) * ag.ringR);
        for (const c of crowdObstacles[i].circles)
          if (Math.hypot(x - c.x, z - c.z) < c.r + 0.34)
            hits.push({ agent: i, kind: "circle", x: +x.toFixed(1), z: +z.toFixed(1) });
        for (const b of crowdObstacles[i].boxes) {
          const dx = x - b.x, dz = z - b.z;
          const cos = Math.cos(b.ry), sin = Math.sin(b.ry);
          const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
          if (Math.abs(lx) < b.hw + 0.34 && Math.abs(lz) < b.hd + 0.34)
            hits.push({ agent: i, kind: "box", x: +x.toFixed(1), z: +z.toFixed(1) });
        }
      }
    });
    vendorSpots.forEach((v, i) => {
      const s = stallSpots[i];
      const dx = v.x - s.x, dz = v.z - s.z;
      const cos = Math.cos(s.ry), sin = Math.sin(s.ry);
      const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
      if (Math.abs(lx) < 1.85 + 0.3 && Math.abs(lz) < 0.95 + 0.3)
        hits.push({ vendor: i, kind: "stall", lx: +lx.toFixed(2), lz: +lz.toFixed(2) });
    });
    return hits;
  }
  updateCrowd(0);
  { // 燈籠串（商業街/酒吧區跨街弧線）＋民居晾衣繩＋水井（裝飾群組，流暢檔隱藏）
    const bulbL = [], bulbCols = [0xffc46b, 0xff9a6b, 0xf0e6d2, 0xe88a7a];
    const stringLights = (x1, z1, x2, z2, hgt) => {
      for (let i = 0; i <= 10; i++) {
        const tt = i / 10;
        bulbL.push({ p: [x1 + (x2 - x1) * tt, hgt - Math.sin(tt * Math.PI) * 0.85, z1 + (z2 - z1) * tt],
          c: bulbCols[i % 4] });
      }
    };
    stringLights(52, 30, 72, 48, 5.6); stringLights(72, 48, 88, 30, 5.6);
    stringLights(88, 30, 96, 52, 5.4); stringLights(-38, 44, -58, 58, 5.4);
    stringLights(-58, 58, -80, 46, 5.4); stringLights(-16, 34, 8, 30, 5.2);
    stringLights(30, -52, 52, -34, 5.4); stringLights(-52, -34, -34, -56, 5.4);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 9, 7),
      new THREE.MeshStandardMaterial({ emissive: 0xffa83d, emissiveIntensity: 0.75, roughness: 0.6 }),
      bulbL.length);
    bulbL.forEach((b, i) => {
      crowdDummy.position.set(...b.p); crowdDummy.rotation.set(0, 0, 0);
      crowdDummy.scale.set(1, 1.18, 1); crowdDummy.updateMatrix();
      bulbs.setMatrixAt(i, crowdDummy.matrix);
      bulbs.setColorAt(i, new THREE.Color(b.c));
    });
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    bulbs.frustumCulled = false;
    decorGroup.add(bulbs);
    const decorParts = [];
    // 水井（市場旁＋民居區）
    for (const [wx, wz] of [[-34, 6], [-96, 66], [96, 88]]) {
      decorParts.push(
        { geo: new THREE.CylinderGeometry(1.15, 1.3, 0.95, 12), p: [wx, 0.48, wz], c: PAL.stone },
        { geo: new THREE.CylinderGeometry(0.95, 0.95, 0.1, 12), p: [wx, 0.92, wz], c: 0x3a5a6e },
        { geo: new THREE.BoxGeometry(0.16, 2.5, 0.16), p: [wx - 1.15, 1.25, wz], c: 0x5e4630 },
        { geo: new THREE.BoxGeometry(0.16, 2.5, 0.16), p: [wx + 1.15, 1.25, wz], c: 0x5e4630 },
        { geo: new THREE.BoxGeometry(3.1, 0.14, 1.9), p: [wx, 2.62, wz], r: [0.18, 0, 0], c: 0x7a4a3a },
        { geo: new THREE.CylinderGeometry(0.05, 0.05, 2.3, 7), p: [wx, 2.3, wz], r: [0, 0, Math.PI / 2], c: 0x6e5138 });
      colliders.push({ x: wx, z: wz, r: 1.45 });
    }
    // 民居晾衣繩（西南/西北街區隨機兩點間）
    let lSeed = 4242;
    const lr = () => (lSeed = (lSeed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 14; i++) {
      const a = 1.9 + lr() * 2.6, r = 78 + lr() * 62;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, ry = lr() * Math.PI;
      const dx = Math.cos(ry) * 3.4, dz = Math.sin(ry) * 3.4;
      decorParts.push(
        { geo: new THREE.CylinderGeometry(0.02, 0.02, 6.8, 5), p: [x, 3.1, z], r: [Math.PI / 2, 0, -ry + Math.PI / 2], c: 0xd8d2c2 });
      for (let k = 0; k < 4; k++)
        decorParts.push({ geo: new THREE.BoxGeometry(1.0, 1.2, 0.05),
          p: [x - dx + (k + 0.5) * dx / 2, 2.45, z - dz + (k + 0.5) * dz / 2], r: [0, -ry, 0],
          c: [0xf0e6d2, 0x9ab5c8, 0xc47b6b, 0xa8c09a][(i + k) % 4] });
    }
    const decorMesh = new THREE.Mesh(mergeGeo(decorParts), vcMat);
    decorMesh.castShadow = false; decorMesh.receiveShadow = true;
    decorGroup.add(decorMesh);
  }
  { // 燈光暈 Points（主燈暈＋城牆燈暈，各 1 draw）
    const mkGlow = (pts, size, opacity) => {
      const arr = new Float32Array(pts.length * 3);
      pts.forEach((p, i) => { arr[i * 3] = p[0]; arr[i * 3 + 1] = p[1]; arr[i * 3 + 2] = p[2]; });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      const points = new THREE.Points(geo, new THREE.PointsMaterial({
        size, map: glowTex, color: 0xffc46b, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
      points.frustumCulled = false; points.renderOrder = 4;
      group.add(points);
    };
    mkGlow(glowPts, 2.5, 0.5);
    mkGlow(fenceGlowPts, 1.45, 0.32);
  }

  /* ---------- 共用 GLB 延遲熱替換（失敗保留程序代理並明示） ---------- */
  const glbStatus = {};
  /* 轉移門巨型石拱（全服擴充模型庫 landmarks/landmark_teleport_gate_arch.glb，2.4MB）：
     manifest 建議高 14m，廣場尺度縮至 10.5m；模型自帶階梯基座，下沉 1.25m 使
     平台面與地面齊平（平面基座不變、腳不穿透階梯），符文石盤/光柱/粒子保留，
     雙環與傳送面縮至拱洞內。載入失敗保留程序雙環門並明示。 */
  async function loadGateArch() {
    try {
      const { getSmartGltfLoader } = await import("../floor-001/glb-rig-loader.js");
      const loader = getSmartGltfLoader();
      const gltf = await loader.loadAsync("../../shared/models/landmarks/landmark_teleport_gate_arch.glb");
      const model = gltf.scene;
      let tris = 0;
      model.traverse(n => {
        if (n.isMesh) {
          n.castShadow = true; n.receiveShadow = true;
          const geo = n.geometry;
          tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of mats) if (m && m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        }
      });
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3(), center = new THREE.Vector3();
      box.getSize(size); box.getCenter(center);
      const targetHeight = 10.5;
      const s = targetHeight / Math.max(0.001, size.y);
      model.scale.setScalar(s);
      model.position.set(-center.x * s, -box.min.y * s - 1.25, -center.z * s);
      const arch = new THREE.Group();
      arch.name = "teleport-gate-arch";
      arch.add(model);
      gate.add(arch);
      // 雙環/傳送面縮進拱洞（原直徑 6.4m > 拱洞寬約 4.8m）
      ring.scale.setScalar(0.66); ring.position.y = 3.15;
      ring2.scale.setScalar(0.66); ring2.position.y = 3.15;
      portal.scale.setScalar(0.72); portal.position.y = 3.15;
      colliders.push(...archPillarColliders);
      glbStatus.gateArch = `ok landmark_teleport_gate_arch.glb（${Math.round(tris)} tris，寬 ${(size.x * s).toFixed(1)}m 深 ${(size.z * s).toFixed(1)}m）`;
    } catch (e) {
      glbStatus.gateArch = "失敗（保留程序雙環門）：" + e.message;
    }
    return glbStatus.gateArch;
  }
  async function loadGlbs(opts = {}) {
    let loadEnvGlb;
    try {
      ({ loadEnvGlb } = await import("../floor-001/env-model-loader.js"));
    } catch (e) {
      onNotice && onNotice("共用 GLB 載入器不可用，保留程序建築（" + e.message + "）");
      return glbStatus;
    }
    const jobs = [
      ["inn", "env_tudor_tavern_blue.glb", LANDMARKS.inn, 10.5, 0.5],
      ["auction", "env_tudor_shop_red.glb", LANDMARKS.auction, 9.5, -0.6],
      ["cart", "env_market_cart.glb", LANDMARKS.market, 3.4, 0.7],
      ["workshop", "env_blacksmith_stall.glb", { x: LANDMARKS.workshop.x - 8, z: LANDMARKS.workshop.z + 4 }, 4.2, -0.9],
      ["gate", "env_south_gatehouse.glb", { x: 17, z: -190 }, 13, -0.35] // 側置北門外，不擋城門走廊軸線
    ];
    for (const [key, file, pos, targetHeight, ry] of jobs) {
      try {
        const loaded = await loadEnvGlb(file, { targetHeight });
        if (!loaded) { glbStatus[key] = "null（保留程序代理）"; continue; }
        loaded.group.position.set(pos.x, 0, pos.z);
        loaded.group.rotation.y = ry;
        group.add(loaded.group);
        if (proxies[key]) { proxies[key].visible = false; }
        glbStatus[key] = "ok " + file;
      } catch (e) {
        glbStatus[key] = "失敗（保留程序代理）：" + e.message;
      }
    }
    const ok = Object.values(glbStatus).filter(v => v.startsWith("ok")).length;
    onNotice && onNotice(`共用建築 GLB 載入 ${ok}/${jobs.length} 件` + (ok < jobs.length ? "，其餘保留程序建築" : ""));
    if (opts.skipGateArch) glbStatus.gateArch = "skipped（流暢畫質保留程序雙環門）";
    else await loadGateArch();
    return glbStatus;
  }

  let t = 0, nightFactor = 0;
  return {
    sun, hemi, legacySky, disc,
    setNightFactor(n) { nightFactor = Math.max(0, Math.min(1, n)); },
    group, colliders, boxColliders, landmarks: LANDMARKS, drawBoard, loadGlbs, glbStatus,
    cityStats: { buildings: houseSpecs.length, cityBuildings, shops: CITY_SHOPS.length,
      crowdMax: CROWD_MAX, boxColliders: boxColliders.length, cornerTowers: cornerTowers.length },
    cornerTowers,
    // 走廊淨空稽核：淨通道（半寬 4.75m）內物件清單，應為空（城門自身雙塔/柱腳在通道外）
    gateCorridorAudit() {
      const hits = [];
      for (const c of colliders) if (gateCorridorHit(c.x, c.z, 4.75, c.r)) // 門柱 lateral 5.9-r1.15=4.75 不侵入
        hits.push({ kind: "collider", x: +c.x.toFixed(1), z: +c.z.toFixed(1), r: c.r });
      for (const b of boxColliders) if (gateCorridorHit(b.x, b.z, 4.75, Math.hypot(b.hw, b.hd)))
        hits.push({ kind: "building", x: +b.x.toFixed(1), z: +b.z.toFixed(1) });
      for (const tw of cornerTowers) if (gateCorridorHit(tw.x, tw.z, 4.75, 4.1))
        hits.push({ kind: "cornerTower", x: +tw.x.toFixed(1), z: +tw.z.toFixed(1), angDeg: tw.angDeg });
      return hits;
    },
    crowdAgents, stallSpots, vendorSpots, crowdAudit,
    setCityQuality(level) {
      crowdVisible = level === "low" ? 24 : level === "medium" ? 56 : CROWD_MAX;
      decorGroup.visible = level !== "low";
      if (floorGrass) floorGrass.count =
        level === "low" ? Math.floor(floorGrassFull * 0.45) : floorGrassFull;
      for (const m of floorScatter) m.visible = level !== "low";
      updateCrowd(0);
    },
    floorStats,
    setZoneBands(state) {
      for (const z of ZONE_DEFS) {
        const band = bandOf(state.pop[z.id]);
        zoneBands[z.id].material.color.set(band.key === "collapsed" ? 0x8c4a3a
          : band.key === "depleted" ? 0x9a9455 : band.key === "over" ? 0x6e8c3e : 0x5e7a44);
        zoneBands[z.id].material.opacity = band.key === "collapsed" ? 0.75 : 0.55;
      }
    },
    setVegetationVisible(v) {
      crownI.visible = crown2I.visible = trunkI.visible = v;
      townCrownI.visible = townTrunkI.visible = v;
    },
    update(dt) {
      t += dt;
      updateCrowd(dt);
      ring.rotation.z = t * 0.12;
      ring2.rotation.z = -t * 0.19; // 內環反向旋轉
      portal.material.opacity = 0.28 + Math.sin(t * 1.7) * 0.09;
      pillar.rotation.y = t * 0.22;
      pillar.material.opacity = 0.055 + Math.sin(t * 1.3) * 0.022;
      for (let i = 0; i < P_COUNT; i++) { // 上升粒子（螺旋上升、頂部回收）
        const p = pSeed[i];
        p.y += dt * p.v; p.a += dt * 0.35;
        if (p.y > 10.5) p.y = 0.1;
        pPos[i * 3] = Math.cos(p.a) * p.r;
        pPos[i * 3 + 1] = p.y;
        pPos[i * 3 + 2] = Math.sin(p.a) * p.r;
      }
      pGeo.attributes.position.needsUpdate = true;
      beacon.material.emissiveIntensity = 1.3 + Math.sin(t * 2.2) * 0.5;
      safeRingMat.opacity = 0.27 + Math.sin(t * 1.6) * 0.09;
      runeTileMat.opacity = 0.42 + Math.sin(t * 2.1) * 0.16;
      lanternMat.emissiveIntensity = (1.28 + nightFactor * 1.5) + Math.sin(t * 7.3) * 0.05 + Math.sin(t * 13.7) * 0.03;
      for (const f of flags) { // 三角旗擺動（便宜 rotation）
        f.mesh.rotation.y = f.base + Math.sin(t * 2.2 + f.phase) * 0.3;
        f.mesh.rotation.z = Math.sin(t * 3.1 + f.phase) * 0.07;
      }
    }
  };
}
