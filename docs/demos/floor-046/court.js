// 第 46 層｜無字殿院：四面粉牆灰瓦壓頂（K09 牆身＋K10 瓦頂，加高到約 7.8 m）、南牆正中 9 m 素木雙扇 Boss 大門（銅門釘、無匾無字）、
// 南牆下鐵柵水門（明渠把院內方池連到牆外水園大池）、牆外一小段柳岸。院內不種植物（規格：視線不得被枝葉遮擋）。
// 大門與門樓是程序幾何＋寫實 PBR：門板用 Poly Haven fine_grained_wood（CC0）調成風化素木色，門釘與鋪首是金屬度 1 的青銅。
import * as THREE from 'three';
import { COURT, GATE, WATERGATE, POND, PAV } from './config.js';

// BoxGeometry 的 UV 改成世界尺度（tile 公尺一張），面順序 px nx py ny pz nz
function boxGeo(sx, sy, sz, tile, rotU = false) {
  const g = new THREE.BoxGeometry(sx, sy, sz); const uv = g.attributes.uv;
  const dims = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k; let u = uv.getX(i) * dims[f][0] / tile, v = uv.getY(i) * dims[f][1] / tile;
    if (rotU) [u, v] = [v, u];
    uv.setXY(i, u, v);
  }
  return g;
}

// 推門聲：低通濾波的棕噪音＋緩慢下滑的共振，模擬沉重木門在石檻上摩擦（WebAudio 合成，不用音檔）
function doorSound(sec) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = doorSound.ac || (doorSound.ac = new AC()); if (ac.state === 'suspended') ac.resume();
    const n = Math.floor(ac.sampleRate * sec), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
    const src = ac.createBufferSource(); src.buffer = buf;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.setValueAtTime(190, ac.currentTime); bp.frequency.linearRampToValueAtTime(95, ac.currentTime + sec);
    const g = ac.createGain(), t = ac.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.55, t + 0.25); g.gain.setValueAtTime(0.5, t + sec - 0.5); g.gain.linearRampToValueAtTime(0, t + sec);
    src.connect(lp); lp.connect(g); src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start();
  } catch (e) { void e; }
}

export function buildCourt({ root, G, instanced, TRS, stoneMat, rockMat, grassMat, pavingMat, tex, slabGeometry, rng, waterNormals }) {
  const shadowed = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } }); return o; };
  const WH = COURT.wallH, SY = WH / 2.8;                                  // K09 牆身原高 2.8 m
  let plaster = null; G.K09.scene.traverse((o) => { if (o.isMesh && !plaster && /plaster/i.test([].concat(o.material)[0].name || '')) plaster = [].concat(o.material)[0]; });
  if (!plaster) G.K09.scene.traverse((o) => { if (o.isMesh && !plaster) plaster = [].concat(o.material)[0]; });
  const plasterMat = plaster.clone(); plasterMat.vertexColors = false;
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) if (plasterMat[k]) { plasterMat[k] = plasterMat[k].clone(); plasterMat[k].wrapS = plasterMat[k].wrapT = THREE.RepeatWrapping; plasterMat[k].repeat.set(1, 1); plasterMat[k].needsUpdate = true; }
  let tileSrc = null; G.K10.scene.traverse((o) => { if (o.isMesh && !tileSrc) tileSrc = [].concat(o.material)[0]; });

  // ---------- 四面院牆 ----------
  const segs = [];
  const line = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.5) return;
    const n = Math.max(1, Math.round(len / 3.6)), dx = (x1 - x0) / len, dz = (z1 - z0) / len, ry = Math.atan2(-dz, dx), sx = len / n / 3.6;
    for (let i = 0; i < n; i++) { const c = (i + 0.5) * len / n; segs.push(new THREE.Matrix4().compose(new THREE.Vector3(x0 + dx * c, -0.02, z0 + dz * c), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx * 1.003, SY, 1))); }
  };
  const X = COURT.x, ZN = COURT.zN, ZS = COURT.zS, E = PAV.east, Wp = PAV.west;
  line(-X, ZN, X, ZN);                                                     // 北牆（殿後）
  line(X, ZN, X, E.z - 5.4); line(X, E.z + 5.4, X, ZS);                    // 東牆：照影亭孤石處由疊石接牆
  line(-X, ZN, -X, Wp.z - 6.6); line(-X, Wp.z + 6.6, -X, ZS);              // 西牆：待晴亭土丘處由土丘接牆
  line(-X, ZS, -5.5, ZS); line(5.5, ZS, WATERGATE.x0 - 0.4, ZS); line(WATERGATE.x1 + 0.4, ZS, X, ZS);   // 南牆：門樓、水門兩處斷開
  const walls = instanced(G.K09.scene, segs); walls.name = 'court-walls'; root.add(walls);
  const caps = instanced(G.K10.scene, segs.map((M) => M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.8, 0)).multiply(new THREE.Matrix4().makeScale(1, 1 / SY, 1)))); caps.name = 'court-caps'; root.add(caps);
  // 牆角加一座方墩（四角收頭，蓋住牆段交接）
  for (const [x, z] of [[-X, ZN], [X, ZN], [-X, ZS], [X, ZS]]) {
    const m = new THREE.Mesh(boxGeo(0.9, WH + 0.25, 0.9, 2.2), plasterMat); m.position.set(x, (WH + 0.25) / 2 - 0.02, z); shadowed(m); m.name = 'wall-corner'; root.add(m);
  }

  // ---------- 門樓：兩側粉牆墩、門上牆身、瓦頂；素木門框 ----------
  const gate = new THREE.Group(); gate.name = 'boss-gate'; root.add(gate);
  const GH = 11.2, GD = 1.6, HW = GATE.halfW, z0 = GATE.z;
  const stone = stoneMat(0x9d998f); for (const k of ['map', 'normalMap', 'roughnessMap']) if (stone[k]) stone[k].repeat.set(1, 1);
  const woodMap = (n, srgb) => tex(`./textures/door_wood_${n}.webp`, srgb, 1);
  const woodMat = new THREE.MeshStandardMaterial({ map: woodMap('diff', true), normalMap: woodMap('nor', false), roughnessMap: woodMap('rough', false), roughness: 1, metalness: 0, color: 0xffffff, normalScale: new THREE.Vector2(1.4, 1.4) });
  const frameMat = woodMat.clone(); frameMat.color = new THREE.Color(0xc9bba8);
  const bronze = new THREE.MeshStandardMaterial({ color: 0xb08a4f, metalness: 1, roughness: 0.38, envMapIntensity: 1.2 });
  for (const sx of [-1, 1]) {
    const pw = 5.5 - HW - 0.3, px = sx * (HW + 0.3 + pw / 2);
    const pier = new THREE.Mesh(boxGeo(pw, GH - 0.9, GD, 2.2), plasterMat); pier.position.set(px, 0.9 + (GH - 0.9) / 2, z0); gate.add(shadowed(pier));
    const plinth = new THREE.Mesh(boxGeo(pw + 0.12, 0.9, GD + 0.12, 1.2), stone); plinth.position.set(px, 0.45 - 0.02, z0); gate.add(shadowed(plinth));
    const post = new THREE.Mesh(boxGeo(0.3, GATE.h + 0.35, 0.5, 1.2, true), frameMat); post.position.set(sx * (HW + 0.15), (GATE.h + 0.35) / 2, z0 + 0.1); gate.add(shadowed(post));
    // 抱鼓石（門前兩側，素面）
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.42, 28).rotateX(Math.PI / 2), stone); drum.position.set(sx * (HW + 0.75), 1.25, z0 + GD / 2 + 0.3); gate.add(shadowed(drum));
    const base = new THREE.Mesh(boxGeo(0.5, 0.75, 1.1, 1.2), stone); base.position.set(sx * (HW + 0.75), 0.36, z0 + GD / 2 + 0.3); gate.add(shadowed(base));
  }
  { const top = new THREE.Mesh(boxGeo(HW * 2 + 0.6, GH - GATE.h - 0.35, GD, 2.2), plasterMat); top.position.set(0, GATE.h + 0.35 + (GH - GATE.h - 0.35) / 2, z0); gate.add(shadowed(top)); }
  { const lintel = new THREE.Mesh(boxGeo(HW * 2 + 0.6, 0.38, 0.6, 1.2), frameMat); lintel.position.set(0, GATE.h + 0.18, z0 + 0.1); gate.add(shadowed(lintel)); }
  { const sill = new THREE.Mesh(boxGeo(HW * 2 + 0.6, 0.14, GD + 0.4, 1.2), stone); sill.position.set(0, 0.05, z0); gate.add(shadowed(sill)); }
  // 瓦頂：K10 壓頂瓦放大成門樓頂（兩層出簷）
  for (const [y, sx, sz] of [[GH - 0.05, 11.8 / 3.6, 3.4], [GH + 0.42, 11.0 / 3.6, 2.6]]) {
    const r = shadowed(G.K10.scene.clone(true)); r.position.set(0, y, z0); r.scale.set(sx, 1.6, sz); gate.add(r);
  }
  // 南面石階與石板路（門外）
  { const st = new THREE.Mesh(boxGeo(HW * 2 + 2.4, 0.16, 1.4, 1.2), stone); st.position.set(0, 0.0, z0 + GD / 2 + 0.7); gate.add(shadowed(st)); }

  // ---------- 門扇：兩扇各 2.6 m × 9 m，五片直拼木板＋背面穿帶，正面 9 行 × 5 列銅門釘，鋪首銜環 ----------
  const leaves = [];
  const studGeo = new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {                                             // side -1 = 西扇（鉸在 x = -2.6），+1 = 東扇
    const pivot = new THREE.Group(); pivot.position.set(side * HW, 0, z0 - 0.05); pivot.name = `gate-leaf-${side < 0 ? 'w' : 'e'}`; gate.add(pivot);
    const r = rng(side < 0 ? 811 : 977), T = 0.24, planks = 5, pw = HW / planks;
    for (let i = 0; i < planks; i++) {
      const m = new THREE.Mesh(boxGeo(pw - 0.006, GATE.h - 0.12, T, 1.2), woodMat.clone());
      const t = 0.9 + r() * 0.18; m.material.color = new THREE.Color(t, t * (0.98 + r() * 0.03), t * (0.95 + r() * 0.04));
      m.material.map = m.material.map.clone(); m.material.map.offset.set(r(), r()); m.material.map.needsUpdate = true;
      m.position.set(-side * (pw * (i + 0.5)), 0.08 + (GATE.h - 0.12) / 2, 0); pivot.add(shadowed(m));
    }
    for (const y of [1.0, 3.4, 5.8, 8.1]) {                                 // 背面（院內側）穿帶
      const b = new THREE.Mesh(boxGeo(HW - 0.1, 0.26, 0.1, 1.2, true), frameMat); b.position.set(-side * HW / 2, y, -T / 2 - 0.05); pivot.add(shadowed(b));
    }
    const studs = new THREE.InstancedMesh(studGeo, bronze, 45); let k = 0;
    for (let row = 0; row < 9; row++) for (let col = 0; col < 5; col++) {
      studs.setMatrixAt(k++, new THREE.Matrix4().makeTranslation(-side * (0.32 + col * (HW - 0.64) / 4), 1.25 + row * 0.86, T / 2));
    }
    studs.castShadow = true; studs.name = 'gate-studs'; pivot.add(studs);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 32).rotateX(Math.PI / 2), bronze); plate.position.set(-side * (HW - 0.42), 4.62, T / 2 + 0.015); pivot.add(plate);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 10, 32), bronze); ring.position.set(-side * (HW - 0.42), 4.43, T / 2 + 0.07); ring.rotation.x = 0.18; pivot.add(ring);
    leaves.push({ pivot, side });
  }

  // ---------- 鐵柵水門：南牆 x 12–16 開口，上覆粉牆、石樑；明渠連到牆外大池 ----------
  const W0 = WATERGATE.x0, W1 = WATERGATE.x1, WC = (W0 + W1) / 2, WW = W1 - W0, wy = POND.waterY, bedY = -1.8;
  const iron = new THREE.MeshStandardMaterial({ color: 0x34312d, metalness: 0.85, roughness: 0.62 });
  {
    const above = new THREE.Mesh(boxGeo(WW + 0.8, WH - 2.1, 0.44, 2.2), plasterMat); above.position.set(WC, 2.1 + (WH - 2.1) / 2 - 0.02, ZS); root.add(shadowed(above)); above.name = 'watergate-wall';
    const cap = shadowed(G.K10.scene.clone(true)); cap.position.set(WC, WH, ZS); cap.scale.set((WW + 0.8) / 3.6, 1, 1); root.add(cap); cap.name = 'watergate-cap';
    const beam = new THREE.Mesh(boxGeo(WW + 0.8, 0.45, 0.6, 1.2), stone); beam.position.set(WC, 1.88, ZS); root.add(shadowed(beam));
    for (const x of [W0 - 0.2, W1 + 0.2]) { const j = new THREE.Mesh(boxGeo(0.4, 1.9 - bedY, 0.6, 1.2), stone); j.position.set(x, (1.9 + bedY) / 2, ZS); root.add(shadowed(j)); }
    const bars = []; for (let x = W0 + 0.12; x < W1 - 0.05; x += 0.24) bars.push(new THREE.Matrix4().makeTranslation(x, (1.66 + bedY) / 2, ZS));
    const barGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.66 - bedY, 8);
    const grille = new THREE.InstancedMesh(barGeo, iron, bars.length); bars.forEach((M, i) => grille.setMatrixAt(i, M)); grille.castShadow = true; grille.name = 'watergate-grille'; root.add(grille);
    for (const y of [-0.9, 0.55, 1.45]) { const h = new THREE.Mesh(new THREE.BoxGeometry(WW, 0.07, 0.05), iron); h.position.set(WC, y, ZS); h.castShadow = true; root.add(h); }
  }
  // 明渠：池南岸到牆外大池，渠壁條石、渠底、水面
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2c4a47, roughness: 0.05, metalness: 0.1, normalMap: waterNormals, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.1, transparent: true, opacity: 0.94 });
  {
    const zA = POND.zS - 0.2, zB = WATERGATE.outerZ + 0.5, L = zB - zA, zc = (zA + zB) / 2;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(WW, L).rotateX(-Math.PI / 2), waterMat); water.position.set(WC, wy, zc); water.name = 'channel-water'; root.add(water);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(WW, L).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f3c36, roughness: 1 })); bed.position.set(WC, bedY, zc); root.add(bed);
    for (const x of [W0, W1]) {
      const wall = new THREE.Mesh(boxGeo(0.5, 0.15 - bedY, L, 1.4), stone); wall.position.set(x + (x === W0 ? -0.25 : 0.25), (0.15 + bedY) / 2, zc); root.add(shadowed(wall));
    }
    // 石板平橋（院內渠段中央）：三塊條石並排，兩側低石欄
    const slab = new THREE.Mesh(boxGeo(WW + 1.6, 0.3, WATERGATE.bridgeZ1 - WATERGATE.bridgeZ0, 1.4), stone); slab.position.set(WC, 0.0, (WATERGATE.bridgeZ0 + WATERGATE.bridgeZ1) / 2); root.add(shadowed(slab)); slab.name = 'channel-bridge';
    // 牆外大池（水園）：池面、北岸駁石
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(260, 120).rotateX(-Math.PI / 2), waterMat); outer.position.set(0, wy, WATERGATE.outerZ + 60); outer.name = 'outer-pool'; root.add(outer);
    const obed = new THREE.Mesh(new THREE.PlaneGeometry(260, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2b3934, roughness: 1 })); obed.position.set(0, -2.6, WATERGATE.outerZ + 60); root.add(obed);
    const r3 = rng(4646);
    for (let x = -70; x <= 70;) {
      const w = 1.4 + r3() * 2.0, hh = 0.5 + r3() * 0.5; x += w * (0.85 + r3() * 0.5);
      if (x > W0 - 1 && x < W1 + 1) continue;
      const m = new THREE.Mesh(slabGeometry(w, hh, 1.4 + r3(), 7000 + Math.round(x * 10)), rockMat);
      m.position.set(x, -0.8 + hh / 2 + (r3() - 0.3) * 0.3, WATERGATE.outerZ + 0.2 + r3() * 0.7); m.rotation.y = (r3() - 0.5) * 0.7; m.castShadow = m.receiveShadow = true; root.add(m);
    }
  }

  // ---------- 牆外地面：門前石板路與草地（渠道處斷開） ----------
  {
    const zA = ZS, zB = WATERGATE.outerZ, L = zB - zA;
    const plane = (w, l, tile) => { const g = new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2); g.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? l : w) / tile; }); return g; };
    // 門前兩側草地改由 ground.js 的牆外地面（草＋碎石＋濕泥）統一鋪
    const pm = new THREE.MeshStandardMaterial({ map: pavingMat.map.clone(), normalMap: pavingMat.normalMap.clone(), roughnessMap: pavingMat.roughnessMap.clone(), roughness: 1, color: 0xcfcbbf });
    for (const k of ['map', 'normalMap', 'roughnessMap']) { pm[k].repeat.set(1, 1); pm[k].needsUpdate = true; }
    const path = new THREE.Mesh(plane(6, L - 1, 3), pm); path.position.set(0, 0.004, zA + (L - 1) / 2 + 0.5); path.receiveShadow = true; path.name = 'outer-path'; root.add(path);
  }

  // 門的狀態機：closed → opening → open → closing → shut
  const door = {
    k: 0, target: 0, speed: 1 / GATE.openSec, sound: true,
    open() { if (this.target === 1) return false; this.target = 1; this.speed = 1 / GATE.openSec; if (this.sound) doorSound(GATE.openSec); return true; },
    close() { if (this.target === 0) return; this.target = 0; this.speed = 1 / GATE.closeSec; if (this.sound) doorSound(GATE.closeSec); },
    set(k) { this.k = this.target = k; this.apply(); },
    update(dt) { if (this.k !== this.target) { this.k = this.target > this.k ? Math.min(1, this.k + dt * this.speed) : Math.max(0, this.k - dt * this.speed); this.apply(); } },
    apply() {
      const e = this.k * this.k * (3 - 2 * this.k), a = e * THREE.MathUtils.degToRad(82);   // 慢起慢停（沉重門扇）
      for (const l of leaves) l.pivot.rotation.y = l.side < 0 ? a : -a;
    },
    get isOpen() { return this.k > 0.72; },
  };
  door.apply();

  // 牆外水園植栽：柳岸（大池北岸）、門前兩側竹叢
  const willows = [];
  { const r = rng(5151); for (const x of [-34, -23, -13, 21, 30, 42]) willows.push(TRS(x + (r() - 0.5) * 2, -0.3, WATERGATE.outerZ - 1.2 + r() * 1.2, r() * 6.28, 0.95 + r() * 0.25));
    for (const [x, z] of [[-15, 33.5], [-27, 31], [20.5, 32.5], [29, 36]]) willows.push(TRS(x, -0.3, z, r() * 6.28, 1.0 + r() * 0.2)); }   // 門前兩側柳樹（樹梢高過牆頭）

  const t0 = { v: 0 };
  function update(dt) { door.update(dt); t0.v += dt; waterNormals.offset.set(t0.v * 0.004, t0.v * 0.006); }
  return { door, willows, update, layer1: ['court-walls', 'court-caps', 'boss-gate', 'watergate-wall', 'watergate-cap', 'outer-pool'] };
}
