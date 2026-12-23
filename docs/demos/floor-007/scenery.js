// 原作者：kttcat。程式碼 MIT、造型設計 CC BY-SA 4.0，零外部模型貼圖；歡迎跨層使用，請標示來源（見 CREDITS.md）。
// 效能密度包：批次化 InstancedMesh、世界空間風化 shader、生活痕跡、GPU 海面、觀眾降頻。
// 風化＋接地（B 包）：onBeforeCompile 注入世界座標噪聲（鹽蝕／污漬／鏽痕）、牆腳接地壓暗與微顆粒，
// 不加貼圖檔、去塑膠感與飄浮感。materials 每項 [材質, 強度, 色調, 接地高度 groundY=0]。
import { buildCrystalRing, buildCrystalRingLegacy, parseCoreFlags } from './emissive-core.js';

export function applyWeathering(materials) {
  for (const [material, strength, tint, groundY = 0] of materials) {
    if (!material || material.userData.weathered) continue;
    material.userData.weathered = true;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWeather = { value: strength };
      shader.uniforms.uWeatherTint = { value: tint };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWeatherWorld;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 weatherWp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            weatherWp = instanceMatrix * weatherWp;
          #endif
          vWeatherWorld = (modelMatrix * weatherWp).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWeatherWorld; uniform float uWeather; uniform vec3 uWeatherTint;
          float wHash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
          float wNoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
            return mix(mix(mix(wHash(i),wHash(i+vec3(1,0,0)),f.x),mix(wHash(i+vec3(0,1,0)),wHash(i+vec3(1,1,0)),f.x),f.y),
                       mix(mix(wHash(i+vec3(0,0,1)),wHash(i+vec3(1,0,1)),f.x),mix(wHash(i+vec3(0,1,1)),wHash(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float salt = wNoise(vWeatherWorld * 1.7) * .55 + wNoise(vWeatherWorld * 6.5) * .45;
          float streak = smoothstep(.72, .96, wNoise(vec3(vWeatherWorld.x * 2.4, vWeatherWorld.y * .18, vWeatherWorld.z * 2.4)));
          float groundGrime = smoothstep(2.2, .15, vWeatherWorld.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, uWeatherTint, clamp((salt * .34 + streak * .3 + groundGrime * .28) * uWeather, 0.0, .62));
          // 牆腳接地暗角：越貼近地面越壓暗，消除建築／石柱插在沙灘上的飄浮感。
          float groundAO = mix(0.68, 1.0, smoothstep(${groundY.toFixed(2)}, ${(groundY + 1.4).toFixed(2)}, vWeatherWorld.y));
          // 世界座標微顆粒：打破 Canvas 貼圖平鋪重複感。
          float grain = fract(sin(dot(floor(vWeatherWorld.xz * 28.0 + vWeatherWorld.y * 19.0), vec2(12.9898, 78.233))) * 43758.5453);
          diffuseColor.rgb *= groundAO * (0.95 + 0.08 * grain);`);
    };
    material.customProgramCacheKey = () => 'floor007-weathering-ground-v3-' + groundY.toFixed(2); // groundY 烘入 shader 字串，鍵必須含之，否則不同接地高度共用錯 program
    material.needsUpdate = true;
  }
}

// 生活痕跡：招牌 atlas＋木箱／酒桶／陶盆／凳子批次化，補大道與海濱的人氣尺度。
export function buildLifeTraces(THREE, mat, tex, mesh, scene) {
  const g = new THREE.Group(); scene.add(g);
  const signSpots = [
    [-7.6,-36,Math.PI/2,0],[7.6,-40,-Math.PI/2,1],[-7.6,-42,Math.PI/2,2],[7.6,-34,-Math.PI/2,5],
    [-16,58.6,0,3],[16,58.6,0,4],[-30,58.6,0,6],[30,58.6,0,7],[-13.5,-45.5,.5,0],[13.5,-45.5,-.5,7]
  ];
  for (const [x,z,ry,idx] of signSpots) {
    const map = tex.signs.clone(); map.needsUpdate = true;
    map.repeat.set(.25,.5); map.offset.set((idx%4)*.25, idx<4?.5:0);
    const sign = mesh(new THREE.PlaneGeometry(1.15,2.3),
      new THREE.MeshStandardMaterial({ map, roughness:.82, side:THREE.DoubleSide }), x,1.55,z,g);
    sign.rotation.y = ry;
    mesh(new THREE.CylinderGeometry(.05,.06,2.9,7), mat.trunk, x,.9,z,g);
  }
  const dummy = new THREE.Object3D();
  const scatter = (geo, material, spots, cast=true) => {
    const inst = new THREE.InstancedMesh(geo, material, spots.length);
    spots.forEach(([x,y,z,ry,sc],i)=>{ dummy.position.set(x,y,z); dummy.rotation.set(0,ry,0); dummy.scale.setScalar(sc); dummy.updateMatrix(); inst.setMatrixAt(i,dummy.matrix); });
    inst.castShadow = cast; inst.receiveShadow = true; g.add(inst); return inst;
  };
  const crateSpots=[], barrelSpots=[], potSpots=[], stoolSpots=[];
  for (let i=0;i<24;i++){ const side=i%2?1:-1; crateSpots.push([side*(8.6+(i%3)*.9),.42,-43+(i%8)*1.35,i*.7,.82+(i%3)*.16]); }
  for (let i=0;i<18;i++){ const x=-39+i*4.6; barrelSpots.push([x,.52,59.2+(i%2)*.7,i,.9+(i%3)*.12]); }
  for (let i=0;i<22;i++){ const side=i%2?1:-1; potSpots.push([side*6.9,.34,-43.5+i*.48,i*1.3,.8+(i%4)*.14]); }
  for (let i=0;i<16;i++){ stoolSpots.push([-34+i*4.5,.3,65.6,i*.9,1]); }
  scatter(new THREE.BoxGeometry(.86,.86,.86), mat.trunk, crateSpots);
  scatter(new THREE.CylinderGeometry(.42,.48,1.04,11), mat.trunk, barrelSpots);
  scatter(new THREE.CylinderGeometry(.3,.2,.68,10), mat.roof, potSpots);
  scatter(new THREE.CylinderGeometry(.34,.38,.6,10), mat.white, stoolSpots);
  return g;
}

// 場景精細化：大賭場改造、聖托里尼階梯白屋、彎曲棕櫚、波光海面。
// 全部程序化幾何＋Canvas 貼圖，無新增模型／圖片檔。

// 大賭場（北側地標）：八角主體、拱形列柱、發光彩窗、階梯入口、鈷藍圓頂＋金色頂尖、雙尖塔。
// 賭場正面樓梯參數（單一真相源：scenery 建模／index 地面高度＋碰撞共用）
// 正面直樓梯做回來：大道北端 (z-54.6, y.55) 直上高台南面 (z-64, y4)，寬 9m、18 級，
// 取代螺旋梯繞行；賭場中心 -78 貼山、與鬥技場拉開不變。
export const FRONT_STAIR = { halfW: 4.5, zBottom: -54.6, zTop: -64, baseY: .55, topY: 4, steps: 18 };

export function buildCasino(THREE, mat, mesh) {
  const casino = new THREE.Group();
  casino.position.set(0, 4, -78); // 北移貼山體：與鬥技場中心距 58->78m，高台南面 z=-64、北面 -92 入山腳；南低北高：賭場抬高 4m 成天際線主角，下方高台＋大石階銜接大道（非懸空）

  mesh(new THREE.BoxGeometry(30, 4, 28), mat.stone, 0, -2, 0, casino); // 摩納哥式高台：頂面 y=4，南面 z=-64
  mesh(new THREE.BoxGeometry(31, .5, 29), mat.white, 0, -.23, 0, casino); // 高台簷口（頂面高出高台 .02，免共面閃爍破圖）
  // 賭場正面樓梯：大道 (南, y.55) 直上高台 (北, y4)，實心石階唔懸空、唔擋路。
  // 幾何參數單一真相源 FRONT_STAIR（index 地面高度／碰撞共用，唔漂移）。
  // local z = world z + 78、local y = world y - 4。
  const FS = FRONT_STAIR, run = FS.zBottom - FS.zTop, tread = run / FS.steps;
  for (let i = 0; i < FS.steps; i++) {
    const topY = FS.baseY + (i + 1) / FS.steps * (FS.topY - FS.baseY);
    const wz = FS.zBottom - (i + .5) * tread;
    mesh(new THREE.BoxGeometry(FS.halfW * 2, topY, tread + .04), i % 6 === 5 ? mat.white : mat.stone,
      0, topY / 2 - 4, wz + 78, casino); // 實心到地面，側面成階梯剖面
  }
  // 中央藍毯＋金邊：逐級貼踏面（舊斜面毯被每級梯鼻埋住 .19m，只剩條紋露面）。
  // InstancedMesh 2 calls：毯面 18 段＋金邊 36 段，頂面高出踏面 .02 不共面閃爍。
  const slope = Math.atan2(FS.topY - FS.baseY, run), slopeLen = Math.hypot(run, FS.topY - FS.baseY);
  {
    const dummy = new THREE.Object3D();
    const carpetIM = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, .04, tread + .02), mat.cobalt, FS.steps);
    const trimIM = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, .05, tread + .02), mat.gold, FS.steps * 2);
    for (let i = 0; i < FS.steps; i++) {
      const topY = FS.baseY + (i + 1) / FS.steps * (FS.topY - FS.baseY);
      const wz = FS.zBottom - (i + .5) * tread;
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
      dummy.position.set(0, topY - 4 + .02, wz + 78); dummy.updateMatrix();
      carpetIM.setMatrixAt(i, dummy.matrix);
      [-1.68, 1.68].forEach((sx, k) => {
        dummy.position.set(sx, topY - 4 + .025, wz + 78); dummy.updateMatrix();
        trimIM.setMatrixAt(i * 2 + k, dummy.matrix);
      });
    }
    carpetIM.receiveShadow = trimIM.receiveShadow = true;
    casino.add(carpetIM, trimIM);
  }
  // 兩側欄牆＋斜扶手＋柱頭金球：側面入唔到樓梯中段，入口只在南端全寬。
  for (const sx of [-FS.halfW - .28, FS.halfW + .28]) {
    const rail = mesh(new THREE.BoxGeometry(.32, .22, slopeLen), mat.white, sx, (FS.baseY + FS.topY) / 2 - 4 + .95, (FS.zBottom + FS.zTop) / 2 + 78, casino);
    rail.rotation.x = slope;
    for (let i = 0; i <= 6; i++) {
      const t = i / 6, wz = FS.zBottom - t * run, wy = FS.baseY + t * (FS.topY - FS.baseY);
      mesh(new THREE.CylinderGeometry(.11, .14, .95, 8), mat.white, sx, wy - 4 + .45, wz + 78, casino);
    }
    mesh(new THREE.SphereGeometry(.34, 12, 10), mat.gold, sx, FS.baseY - 4 + 1.15, FS.zBottom + 78, casino);
    mesh(new THREE.SphereGeometry(.34, 12, 10), mat.gold, sx, FS.topY - 4 + 1.15, FS.zTop + 78, casino);
  }
  mesh(new THREE.CylinderGeometry(12.5, 13.5, 1.5, 8), mat.stone, 0, .45, 0, casino); // 基座（下沉咬入高台，底面不共面）
  mesh(new THREE.CylinderGeometry(11, 12, 10, 8), mat.white, 0, 6.2, 0, casino);    // 八角主體
  mesh(new THREE.CylinderGeometry(11.6, 11.6, .8, 8), mat.stone, 0, 11.5, 0, casino); // 簷口

  // 拱形列柱：南面（朝鬥技場）一排柱＋半圓拱，入口在中央。
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    mesh(new THREE.CylinderGeometry(.42, .5, 7.4, 10), mat.stone, i * 2.6, 4.9, 11.4, casino);
    mesh(new THREE.BoxGeometry(1.15, .5, 1.15), mat.stone, i * 2.6, 8.85, 11.4, casino);
  }
  for (let i = -3; i < 3; i++) {
    const arch = mesh(new THREE.TorusGeometry(1.3, .3, 8, 16, Math.PI), mat.stone, i * 2.6 + 1.3, 8.6, 11.4, casino);
    arch.rotation.z = 0;
  }
  // 中央拱門＋發光彩窗（夜賽亮起，配合 Bloom）。
  const doorArch = mesh(new THREE.TorusGeometry(1.9, .42, 8, 20, Math.PI), mat.cobalt, 0, 6.4, 11.5, casino);
  doorArch.rotation.z = 0;
  mesh(new THREE.BoxGeometry(3.4, 5.6, .3), mat.windowGlow, 0, 3.6, 11.35, casino);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 8;
    const win = mesh(new THREE.PlaneGeometry(1.7, 3.4), mat.windowGlow, Math.cos(a) * 11.35, 7.4, Math.sin(a) * 11.35, casino);
    win.rotation.y = -a + Math.PI / 2;
    const frame = mesh(new THREE.TorusGeometry(.95, .14, 6, 14, Math.PI), mat.cobalt, Math.cos(a) * 11.4, 9.1, Math.sin(a) * 11.4, casino);
    frame.rotation.y = -a + Math.PI / 2;
  }
  // 門口裙座：實心石台封住門檻階與八角基座相交處，唔露空心破圖
  mesh(new THREE.BoxGeometry(5.4, 1.3, 3.4), mat.stone, 0, .35, 12.6, casino);
  mesh(new THREE.BoxGeometry(4.2, 6.2, .5), mat.stone, 0, 3.1, 11.15, casino); // 門框背板封門面與主體間隙
  // 門口門檻階：高台頂 (local y=0) 連貫上到門底 (local y=.8)，三階貼地唔懸空，
  // 正面樓梯 -> 高台 -> 門檻 -> 門一條連續動線，唔斷開。
  for (let s = 0; s < 3; s++) {
    const top = .27 * (s + 1);
    mesh(new THREE.BoxGeometry(4.6, top, .9), mat.stone, 0, top / 2, 13.55 - s * .85, casino);
  }
  // 鈷藍圓頂＋金色頂尖、雙尖塔。
  mesh(new THREE.SphereGeometry(8.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat.cobalt, 0, 11.9, 0, casino);
  mesh(new THREE.CylinderGeometry(.16, .3, 2.6, 8), mat.gold, 0, 21.2, 0, casino);
  mesh(new THREE.SphereGeometry(.62, 14, 10), mat.gold, 0, 22.7, 0, casino);
  for (const sx of [-10.5, 10.5]) {
    mesh(new THREE.CylinderGeometry(1.7, 2, 9, 8), mat.white, sx, 5.7, 0, casino);
    mesh(new THREE.ConeGeometry(2.3, 5, 8), mat.cobalt, sx, 12.7, 0, casino);
    mesh(new THREE.SphereGeometry(.4, 10, 8), mat.gold, sx, 15.5, 0, casino);
  }
  // 發光水晶燈串（取代霓虹）：body/core/frame 三層分離（emissive-core.js），
  // 調亮只動 core；層×材質合批 3 個 InstancedMesh，core 不投陰影。
  // ?coreLayering=0 退回單層；?coreLayer=body|core|frame 隔離檢視。
  const coreFlags = parseCoreFlags(globalThis.location?.search ?? '');
  const crystalFx = coreFlags.layering
    ? buildCrystalRing(THREE, casino, coreFlags)
    : buildCrystalRingLegacy(THREE, casino);
  return { group: casino, crystalLights: crystalFx.crystalLights, crystalFx };
}

// 白屋佈局（單一真相源：建模／接地貼花／index 碰撞共用，避免公式漂移）。
// 減密分散：10 間四聚落（最近間距 12m、貼看台 r52–60）→ 6 間外移至 r65–67、
// 東／西各 2；賭場門口東北／西北兩間再移除（門口太密集），南側海濱與北側大道留空。
export const HOUSE_LAYOUT = [
  { x: 81, z: 32, w: 8.5, d: 6.5, h: 5.7 }, { x: 89, z: -11, w: 9.5, d: 6.5, h: 6.8 },
  { x: -81, z: 32, w: 7.5, d: 6.5, h: 6.8 }, { x: -89, z: -11, w: 8.5, d: 6.5, h: 4.6 },
].map((hse, i) => ({ ...hse, i, ry: Math.atan2(-hse.x, -hse.z) })); // 立面朝向場心

// 聖托里尼階梯白屋：聚落成組、錯落平頂、藍門拱窗立面貼圖、露台、部分鈷藍小圓頂。
export function buildHouses(THREE, mat, mesh, scene) {
  let placed = 0;
  for (const hse of HOUSE_LAYOUT) {
    const i = hse.i;
    const g = new THREE.Group();
    g.position.set(hse.x, 0, hse.z); g.rotation.y = hse.ry;
    scene.add(g);
    const w = hse.w, d = hse.d, h1 = hse.h;
    const bodyMats = [mat.white, mat.white, mat.white, mat.white, mat.facade, mat.white];
    mesh(new THREE.BoxGeometry(w, h1, d), bodyMats, 0, h1 / 2, 0, g);
    // 二層錯落＋露台欄板
    const w2 = w * .68, h2 = 3.2 + (i % 3) * .8;
    mesh(new THREE.BoxGeometry(w2, h2, d * .72), bodyMats, -w * .1, h1 + h2 / 2, -.4, g);
    mesh(new THREE.BoxGeometry(w, .5, .28), mat.white, 0, h1 + .25, d / 2 - .14, g);
    mesh(new THREE.BoxGeometry(w * .9, .35, d * .9), mat.stone, 0, h1 + .05, 0, g);
    if (i % 3 === 0) {
      mesh(new THREE.SphereGeometry(w2 * .42, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat.cobalt, -w * .1, h1 + h2, -.4, g);
    } else {
      mesh(new THREE.BoxGeometry(w2 + .6, .4, d * .72 + .6), mat.roof, -w * .1, h1 + h2 + .2, -.4, g);
    }
    // 屋簷線腳＋藍窗框：局部座標貼合立面（+z 面），跟著 g 旋轉，零浮空錯位。
    mesh(new THREE.BoxGeometry(w + .5, .26, d + .5), mat.white, 0, h1 + .12, 0, g);
    mesh(new THREE.BoxGeometry(w2 + .45, .22, d * .72 + .45), mat.cobalt, -w * .1, h1 + h2 + .1, -.4, g);
    for (const wx of [-w * .28, w * .28]) {
      mesh(new THREE.BoxGeometry(1.05, 1.45, .10), mat.cobalt, wx, h1 * .55, d / 2 + .06, g); // 窗框正面+.11
      mesh(new THREE.BoxGeometry(.80, 1.20, .06), mat.windowGlow, wx, h1 * .55, d / 2 + .12, g); // 發光窗正面+.15，與窗框拉開.02→.04消除閃爍
    }
    mesh(new THREE.BoxGeometry(1.15, 2.1, .12), mat.cobalt, 0, 1.05, d / 2 + .07, g); // 藍門正面+.13
    placed++;
  }
  return placed;
}

// 棕櫚佈局單一真相源：建模／接地貼花／index 碰撞共用（貼花舊座標與實物脫節教訓）。
export const PALM_LAYOUT = [[-44, 49, 1], [44, 49, 1.1], [-60, 29, .9], [60, 29, .95], [-30, 58, 1.15], [30, 58, 1], [-68, 52, .85], [68, 52, .9]]; // 南側兩棵由 (±36,62) 移開：舊位距外圈房屋 (±40,68) 僅 7.2m、陽傘 5.6m，樹冠重疊

// 棕櫚：彎曲分段樹幹＋下垂弧形葉片＋椰子。
export function buildPalms(THREE, mat, mesh, scene) {
  const fronds = []; const trunkXforms = [], cocoXforms = [], leafXforms = [];
  const leafGeo = new THREE.PlaneGeometry(.85, 5, 1, 7);
  leafGeo.translate(0, 2.5, 0);
  const pos = leafGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) * (1 - y / 6.2));
    pos.setZ(i, -y * y * .085);
  }
  leafGeo.computeVertexNormals();
  function palm(x, z, s = 1, lean = .1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = x * .37 + z;
    scene.add(g);
    let px = 0, py = 0;
    const baseM = new THREE.Matrix4().compose(new THREE.Vector3(x,0,z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, x * .37 + z, 0)), new THREE.Vector3(s,s,s));
    const pushX = (list, lx,ly,lz, rx=0,ry=0,rz=0) => {
      const local = new THREE.Matrix4().compose(new THREE.Vector3(lx,ly,lz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)), new THREE.Vector3(1,1,1));
      list.push(new THREE.Matrix4().multiplyMatrices(baseM, local));
    };
    for (let seg = 0; seg < 4; seg++) {
      pushX(trunkXforms, px, py + .95, 0, 0, 0, -lean * (seg + 1) * .55);
      px += Math.sin(lean * (seg + 1)) * 1.55; py += 1.78;
    }
    for (let i = 0; i < 3; i++) pushX(cocoXforms, px + Math.cos(i * 2.1) * .42, py - .25, Math.sin(i * 2.1) * .42);
    for (let i = 0; i < 9; i++) {
      const holderM = new THREE.Matrix4().compose(new THREE.Vector3(px, py + .15, 0),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i / 9 * Math.PI * 2, 0)), new THREE.Vector3(1,1,1));
      const leafM = new THREE.Matrix4().compose(new THREE.Vector3(0,0,0),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(.92 + (i % 3) * .14,0,0)), new THREE.Vector3(1,1,1));
      leafXforms.push(new THREE.Matrix4().multiplyMatrices(baseM, new THREE.Matrix4().multiplyMatrices(holderM, leafM)));
    }
  }
  PALM_LAYOUT.forEach((p, i) => palm(p[0], p[1], p[2], i % 2 ? .13 : .07));
  // 批次化：8 棵棕櫚樹幹 32＋椰子 24＋葉 72 個 mesh 收成 3 個 InstancedMesh。
  const batch = (geo, material, xforms) => {
    const inst = new THREE.InstancedMesh(geo, material, xforms.length);
    xforms.forEach((m,i)=>inst.setMatrixAt(i,m));
    inst.castShadow = true; inst.receiveShadow = true; scene.add(inst); return inst;
  };
  batch(new THREE.CylinderGeometry(.17,.26,1.9,8), mat.trunk, trunkXforms);
  batch(new THREE.SphereGeometry(.3,10,8), mat.trunk, cocoXforms);
  // 統一風場驅動棕櫚：葉片材質 clone 後注入頂點擺動（葉尖位移∝高度²，方向跟風場向量）。
  const leafMat = mat.palm.clone();
  const windU = { uWindTime: { value: 0 }, uWindVec: { value: new THREE.Vector2(0, -.3) } };
  const prevLeafCompile = leafMat.onBeforeCompile;
  leafMat.onBeforeCompile = (shader) => {
    if (prevLeafCompile) prevLeafCompile(shader); // 保留風化 shader
    Object.assign(shader.uniforms, windU);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime; uniform vec2 uWindVec;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float leafH = clamp(position.y / 5.0, 0.0, 1.0);
        float swayPhase = 0.0;
        #ifdef USE_INSTANCING
          swayPhase = instanceMatrix[3].x * .31 + instanceMatrix[3].z * .47;
        #endif
        float sway = sin(uWindTime * 1.6 + swayPhase) * .5 + .5;
        transformed.xz += uWindVec * (leafH * leafH) * (.35 + sway * .65);
        transformed.y -= length(uWindVec) * leafH * leafH * .18;`);
  };
  leafMat.customProgramCacheKey = () => 'floor007-palm-wind-v1';
  batch(leafGeo, leafMat, leafXforms);
  return {
    fronds,
    update(t, wind) {
      windU.uWindTime.value = t;
      if (wind) windU.uWindVec.value.set(wind.x * .55, wind.z * .55);
    }
  };
}

// 海面：分段波浪頂點＋波光貼圖捲動＋岸邊白浪＋閃光點。
export function buildSea(THREE, mat, mesh, scene) {
  const geo = new THREE.PlaneGeometry(440, 190, 72, 28);
  geo.rotateX(-Math.PI / 2);
  // GPU 海面：vertex shader 位移＋解析法線，CPU 不再逐幀改 2,117 頂點與 computeVertexNormals。
  const seaUniforms = { uSeaTime: { value: 0 } };
  const prevSeaCompile = mat.sea.onBeforeCompile;
  mat.sea.onBeforeCompile = (shader) => {
    if (prevSeaCompile) prevSeaCompile(shader); // 保留風化 shader，不覆蓋
    shader.uniforms.uSeaTime = seaUniforms.uSeaTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>',
      '#include <common>\nvarying vec3 vSeaWorld;')
      .replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvSeaWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSeaTime;\nvarying vec3 vSeaWorld;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float shoreD = vSeaWorld.z - 72.0;
        // 水深色階：離岸距離換算緩坡水深，Beer-Lambert 吸收
        // exp(-k·d) 把淺灘綠松石漸層到深海鈷藍，不用硬色帶。
        float depthM = max(shoreD, 0.0) * 0.14;
        float absorb = 1.0 - exp(-depthM * 0.55);
        float seaLum = dot(diffuseColor.rgb, vec3(0.333));
        vec3 shallowCol = vec3(0.16, 0.62, 0.60);
        vec3 deepCol = vec3(0.01, 0.16, 0.34);
        diffuseColor.rgb = mix(shallowCol, deepCol, absorb) * (0.55 + 0.9 * seaLum);
        // 淺灘焦散：三道正弦干涉，吸收越強（越深）越淡，
        // 只在近岸透光帶出現，不另加幾何與段數。
        float caustic = sin(vSeaWorld.x * 1.4 + uSeaTime * 1.3)
          * sin(vSeaWorld.z * 1.7 - uSeaTime * 1.1)
          + sin((vSeaWorld.x + vSeaWorld.z) * 0.9 - uSeaTime * 0.7);
        caustic = pow(max(caustic / 3.0, 0.0), 3.0);
        diffuseColor.rgb += caustic * (1.0 - absorb) * vec3(0.35, 0.42, 0.40);
        // 動態泡沫：依海岸距離 shore 產生波紋帶，取代長方形白浪條。
        float foamBand = smoothstep(26.0, 2.0, shoreD) * smoothstep(-4.0, 3.0, shoreD);
        float foamWave = .5 + .5 * sin(shoreD * 1.35 - uSeaTime * 1.7 + sin(vSeaWorld.x * .23) * 2.2);
        float foam = foamBand * smoothstep(.62, .95, foamWave);
        // 岸緣蕾絲泡沫：貼著護岸石階（shoreD≈0）的呼吸白邊＋第二道碎浪，隨時間漲退淡出。
        float lace = smoothstep(3.2, .4, abs(shoreD - 1.1 - sin(uSeaTime * .9 + vSeaWorld.x * .05) * .8));
        float laceBreak = .55 + .45 * sin(vSeaWorld.x * .9 + sin(vSeaWorld.x * .21) * 3.0 - uSeaTime * 1.3);
        foam = max(foam, lace * laceBreak * .8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.98, 1.0, 1.0), foam * .75);`);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSeaTime;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float shoreN = clamp((165.0 + position.z - 78.0) / 27.0, 0.0, 1.0);
        float fadeN = shoreN * shoreN * (3.0 - 2.0 * shoreN);
        float dhx = cos(position.x * .11 + uSeaTime * 1.15) * .0176 * fadeN;
        float dhz = -sin(position.z * .17 + uSeaTime * .8) * .0221 * fadeN;
        objectNormal = normalize(vec3(-dhx, 1.0, -dhz));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float shore = clamp((165.0 + position.z - 78.0) / 27.0, 0.0, 1.0);
        float fade = shore * shore * (3.0 - 2.0 * shore);
        transformed.y += (sin(position.x * .11 + uSeaTime * 1.15) * .16 + cos(position.z * .17 + uSeaTime * .8) * .13) * fade;`);
  };
  mat.sea.customProgramCacheKey = () => 'floor007-sea-gpu-v2-depth-caustics';
  // 岸邊濕沙帶：地面圓盤南向岸緣（r 84→96）壓暗並降低粗糙度，
  // 與海面泡沫線同一岸線敘事；同一 wet 係數同時驅動顏色與反射。
  if (mat.beach) {
    const prevBeachCompile = mat.beach.onBeforeCompile;
    mat.beach.onBeforeCompile = (shader) => {
      if (prevBeachCompile) prevBeachCompile(shader); // 保留風化 shader
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWetWorld;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vWetWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      const wetExpr = `float wetR = length(vWetWorld.xz);
        float wetSouth = smoothstep(0.15, 0.55, vWetWorld.z / max(wetR, 1.0));
        float wetSand = smoothstep(82.0, 95.0, wetR) * wetSouth;`;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWetWorld;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          { ${wetExpr}
          diffuseColor.rgb *= 1.0 - 0.38 * wetSand; }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          { ${wetExpr}
          roughnessFactor = mix(roughnessFactor, 0.35, wetSand); }`);
    };
    mat.beach.customProgramCacheKey = () => 'floor007-beach-wetsand-v1';
    mat.beach.needsUpdate = true;
  }
  const sea = mesh(geo, mat.sea, 0, -0.38, 165); // 北緣z=70對齊護岸/泡沫shore=72不南移（南移171會留3m缺口）；降至-0.38，浪峰約-0.09不穿沙面-0.08
  sea.castShadow = false;
  const foam = []; // 白浪改走海面 shader 動態泡沫，不再用長方形 Plane 條。
  const sparkleGeo = new THREE.BufferGeometry();
  const pts = [];
  for (let i = 0; i < 420; i++) pts.push((Math.random() - .5) * 300, .12, 92 + Math.random() * 105);
  sparkleGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const sparkles = new THREE.Points(sparkleGeo,
    new THREE.PointsMaterial({ color: 0xeafcff, size: .55, transparent: true, opacity: .75 }));
  scene.add(sparkles);
  return {
    sea, foam, sparkles,
    update(t) {
      seaUniforms.uSeaTime.value = t;
      if (mat.sea.map) { mat.sea.map.offset.x = t * .008; mat.sea.map.offset.y = t * .005; }
      sparkles.material.opacity = .5 + Math.sin(t * 2.2) * .28;
    }
  };
}


// 南海帆船與白色遊艇：摩納哥港味的動態焦點。零碰撞、程序化幾何、eco 減量。
export function buildHarbourBoats(THREE, mesh, scene, { eco = false } = {}) {
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf7f3e8, roughness: .55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2456a6, roughness: .6 });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: .8 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, side: THREE.DoubleSide });
  const wakeMat = new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: .28, depthWrite: false });
  const specs = [
    { x: -72, z: 112, scale: 1.0, speed: 1.15, dir: 1, yacht: false },
    { x: -28, z: 132, scale: 1.25, speed: .85, dir: -1, yacht: true },
    { x: 18, z: 108, scale: .85, speed: 1.35, dir: 1, yacht: false },
    { x: 58, z: 142, scale: 1.45, speed: .7, dir: -1, yacht: true },
    { x: 92, z: 118, scale: .95, speed: 1.05, dir: 1, yacht: false },
    { x: -105, z: 150, scale: 1.15, speed: .75, dir: 1, yacht: false },
  ].slice(0, eco ? 3 : 6);
  const boats = specs.map((spec, i) => {
    const g = new THREE.Group();
    g.name = spec.yacht ? 'harbourYacht' : 'harbourSailboat';
    // 船身：拉長半橢球壓扁，船首以圓錐收尖；藍色水線帶貼齊船身。
    const hull = mesh(new THREE.SphereGeometry(1, 18, 10), hullMat, 0, .18, 0, g);
    hull.scale.set(3.6, .62, 1.05);
    const bow = mesh(new THREE.ConeGeometry(.95, 2.2, 12), hullMat, 3.65, .18, 0, g);
    bow.rotation.z = -Math.PI / 2; bow.scale.z = .72;
    const stripe = mesh(new THREE.BoxGeometry(6.4, .16, 2.02), trimMat, .15, .48, 0, g);
    stripe.scale.z = .92;
    mesh(new THREE.BoxGeometry(3.2, .22, 1.35), hullMat, -.25, .72, 0, g); // 甲板
    if (spec.yacht) {
      mesh(new THREE.BoxGeometry(2.7, .85, 1.25), hullMat, -.55, 1.22, 0, g); // 艙室
      mesh(new THREE.BoxGeometry(2.25, .34, 1.32), trimMat, -.45, 1.48, 0, g); // 玻璃帶
      mesh(new THREE.BoxGeometry(1.35, .5, 1.0), hullMat, -.8, 1.88, 0, g);
    } else {
      mesh(new THREE.CylinderGeometry(.07, .09, 6.8, 8), mastMat, .25, 4.05, 0, g);
      const sailGeo = new THREE.BufferGeometry();
      sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([
        .42, 1.05, 0,  .42, 7.15, 0,  3.15, 1.15, 0,
        .08, 1.05, 0,  .08, 6.55, 0,  -2.55, 1.18, 0,
      ], 3));
      sailGeo.computeVertexNormals();
      const sails = mesh(sailGeo, sailMat, 0, 0, 0, g);
      sails.castShadow = false;
      mesh(new THREE.BoxGeometry(.08, .55, 1.15), trimMat, .25, 7.55, 0, g); // 桅頂小旗
    }
    const wake = mesh(new THREE.PlaneGeometry(9.5, 2.6), wakeMat, -5.8, -.18, 0, g);
    wake.rotation.x = -Math.PI / 2; wake.castShadow = wake.receiveShadow = false;
    g.scale.setScalar(spec.scale);
    g.position.set(spec.x, -.05, spec.z);
    g.rotation.y = spec.dir > 0 ? 0 : Math.PI;
    scene.add(g);
    return { group: g, ...spec, phase: i * 1.37 };
  });
  return {
    boats,
    update(t, dt, wind) {
      const windBoost = wind ? Math.min(1.6, .75 + wind.strength * .45) : 1;
      boats.forEach((b, i) => {
        b.group.position.x += b.dir * b.speed * windBoost * dt;
        if (b.group.position.x > 135) b.group.position.x = -135;
        if (b.group.position.x < -135) b.group.position.x = 135;
        b.group.position.y = -.05 + Math.sin(t * .85 + b.phase) * .16;
        b.group.rotation.z = Math.sin(t * .7 + b.phase) * .035;
        b.group.rotation.x = Math.sin(t * .55 + b.phase * 1.7) * .025;
      });
    }
  };
}

// 雲朵與驟雨：常夏驟雨說來就來——雲團漂移、雨絲粒子、驟雨時雲色轉灰。
export function buildWeather(THREE, mesh, scene) {
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: .92 });
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const puffs = 4 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const s = mesh(new THREE.SphereGeometry(2.6 + ((i + p) % 3) * 1.1, 14, 10), cloudMat,
        p * 3.1 - puffs * 1.5, Math.sin(p * 1.7 + i) * .7, Math.cos(p * 2.3) * 1.4, g);
      s.scale.y = .55; s.castShadow = false; s.receiveShadow = false;
    }
    g.position.set(-110 + i * 27, 38 + (i % 3) * 5, -70 + (i % 4) * 34);
    scene.add(g);
    clouds.push({ group: g, speed: .55 + (i % 4) * .18 });
  }
  const RAIN = 2600;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(RAIN * 3);
  for (let i = 0; i < RAIN; i++) {
    rainPos[i * 3] = (Math.random() - .5) * 130;
    rainPos[i * 3 + 1] = Math.random() * 42;
    rainPos[i * 3 + 2] = (Math.random() - .5) * 130;
  }
  rainGeo.setAttribute('position', new THREE.Float32BufferAttribute(rainPos, 3));
  const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({
    color: 0xcfe9f5, size: .42, transparent: true, opacity: .65
  }));
  rain.visible = false;
  scene.add(rain);
  return {
    clouds, rain, cloudMat,
    setRain(on) {
      rain.visible = on;
      cloudMat.color.set(on ? 0x9fb2bd : 0xffffff);
      cloudMat.opacity = on ? .97 : .92;
    },
    update(t, dt, raining) {
      clouds.forEach(c => {
        c.group.position.x += c.speed * dt * (raining ? 2.1 : 1);
        if (c.group.position.x > 135) c.group.position.x = -135;
      });
      if (raining) {
        const p = rainGeo.attributes.position;
        for (let i = 0; i < RAIN; i++) {
          let y = p.getY(i) - dt * 34;
          if (y < 0) y = 42;
          p.setY(i, y);
          p.setX(i, p.getX(i) + dt * 3.2);
          if (p.getX(i) > 65) p.setX(i, -65);
        }
        p.needsUpdate = true;
      }
    }
  };
}

// 海鷗群：繞海濱盤旋、雙翼振翅，驟雨時降低高度加速返巢。
export function buildGulls(THREE, mesh, scene) {
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0x8fa3ad, roughness: .8, side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(2.3, .62, 4, 1);
  wingGeo.translate(1.15, 0, 0);
  const gulls = [];
  for (let i = 0; i < 11; i++) {
    const g = new THREE.Group();
    const body = mesh(new THREE.SphereGeometry(.34, 10, 8), bodyMat, 0, 0, 0, g);
    body.scale.set(1, .72, 1.9); body.castShadow = false;
    mesh(new THREE.ConeGeometry(.16, .55, 8), tipMat, 0, .05, .85, g).rotation.x = Math.PI / 2;
    const wl = mesh(wingGeo, tipMat, 0, .12, 0, g);
    const wr = mesh(wingGeo, tipMat, 0, .12, 0, g);
    wr.scale.x = -1;
    wl.castShadow = wr.castShadow = false;
    scene.add(g);
    gulls.push({
      group: g, wl, wr,
      radius: 34 + (i % 5) * 11,
      height: 19 + (i % 4) * 4.5,
      speed: .14 + (i % 3) * .035,
      phase: i * .57,
      centerZ: 34 + (i % 3) * 16
    });
  }
  return {
    gulls,
    update(t, raining) {
      gulls.forEach((g, i) => {
        const a = t * g.speed * (raining ? 1.5 : 1) + g.phase;
        const h = g.height - (raining ? 7 : 0) + Math.sin(t * .9 + i) * 1.1;
        g.group.position.set(Math.cos(a) * g.radius, h, g.centerZ + Math.sin(a) * g.radius * .62);
        g.group.rotation.y = -a;
        const flap = Math.sin(t * (raining ? 11 : 7) + i * 1.3) * .62;
        g.wl.rotation.z = flap;
        g.wr.rotation.z = -flap;
      });
    }
  };
}

// 看台觀眾：InstancedMesh 身體＋頭，彩色衣著、人浪起伏、結算時跳躍。
export function buildAudience(THREE, scene) {
  const COUNT = 420;
  const bodyGeo = new THREE.CylinderGeometry(.3, .38, .85, 7);
  const headGeo = new THREE.SphereGeometry(.27, 9, 7);
  const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: .9 }), COUNT);
  const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ color: 0xe8c39a, roughness: .8 }), COUNT);
  const palette = [0xa63d40, 0x2456a6, 0x2d8a6e, 0xd9a441, 0x7a4a8c, 0xe8e0cf, 0x3a7ca5].map(c => new THREE.Color(c));
  const seats = [];
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let tier = 0; tier < 3 && idx < COUNT; tier++) {
    const r = 26.6 + tier * 3.4, y = 2.05 + tier * 1.25;
    const per = 140;
    for (let i = 0; i < per && idx < COUNT; i++) { // 舊 per*2 令角度繞兩圈：同座位雙人重疊、第三層無人
      const a = i / per * Math.PI * 2 + tier * .11;
      if (Math.abs(Math.cos(a) * r) < 4.5) continue; // 兩半圓中間南北通道不坐人，觀眾不浮在入口上
      seats.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, a, phase: (i % 24) * .26 + tier });
      bodies.setColorAt(idx++, palette[(i * 7 + tier * 3) % palette.length]);
    }
  }
  bodies.count = heads.count = idx; // 實例數對齊實際座位，餘下 identity 實例不留在原點
  bodies.instanceColor.needsUpdate = true;
  bodies.castShadow = heads.castShadow = false;
  const armGeo = new THREE.BoxGeometry(.16, .78, .16);
  armGeo.translate(0, .39, 0);
  const arms = new THREE.InstancedMesh(armGeo, new THREE.MeshStandardMaterial({ color: 0xe8c39a, roughness: .85 }), COUNT);
  arms.count = seats.length;
  arms.castShadow = false;
  scene.add(bodies, heads, arms);
  let excitement = 0, frame = 0, pendingDt = 0;
  return {
    bodies, heads, arms, count: seats.length,
    cheer() { excitement = 1; },
    update(t, dt) {
      // 觀眾降頻：382 人（126+128+128，通道扣座） × 3 實例改約 20Hz 更新（歡呼時 30Hz），矩陣運算降約 2/3。
      frame++; pendingDt += dt;
      const every = excitement > .05 ? 2 : 3;
      if (frame % every !== 0) return;
      dt = pendingDt; pendingDt = 0;
      excitement = Math.max(0, excitement - dt * .35);
      const amp = .07 + excitement * .5;
      seats.forEach((s, i) => {
        const bob = Math.abs(Math.sin(t * (2.2 + excitement * 5) + s.phase)) * amp;
        dummy.position.set(s.x, s.y + bob, s.z);
        dummy.rotation.set(0, -s.a + Math.PI / 2, 0);
        dummy.updateMatrix();
        bodies.setMatrixAt(i, dummy.matrix);
        dummy.position.y = s.y + .72 + bob;
        dummy.updateMatrix();
        heads.setMatrixAt(i, dummy.matrix);
        // 揮手：右臂舉起左右擺，興奮時幅度與速度拉高。
        dummy.position.set(s.x + Math.sin(s.a) * .38, s.y + .38 + bob, s.z - Math.cos(s.a) * .38); // 肩位切向偏移，舊徑向偏移令手臂長在胸前
        dummy.rotation.set(Math.sin(t * (3 + excitement * 6) + s.phase * 2) * (.35 + excitement * .45), -s.a, -.5 - excitement * .4);
        dummy.updateMatrix();
        arms.setMatrixAt(i, dummy.matrix);
      });
      bodies.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;
    }
  };
}

// 風沙：橫吹砂粒＋地面流沙帶，開啟時能見度下降、高速方吃虧。
export function buildSandstorm(THREE, scene) {
  const COUNT = 3200;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - .5) * 120;
    pos[i * 3 + 1] = Math.random() * 16;
    pos[i * 3 + 2] = (Math.random() - .5) * 120;
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const sand = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xe3c188, size: .34, transparent: true, opacity: .55
  }));
  sand.visible = false;
  scene.add(sand);
  return {
    sand,
    setOn(on) { sand.visible = on; },
    update(dt, on) {
      if (!on) return;
      const p = geo.attributes.position;
      for (let i = 0; i < COUNT; i++) {
        let x = p.getX(i) + dt * 26;
        let y = p.getY(i) + Math.sin(x * .3 + i) * dt * 2.2;
        if (x > 60) x = -60;
        if (y < .2) y = .2; if (y > 17) y = 17;
        p.setX(i, x); p.setY(i, y);
      }
      p.needsUpdate = true;
    }
  };
}

// 籌碼雨：下注／結算時金色籌碼從看台灑向場中，旋轉墜落後回收。
export function buildChips(THREE, scene) {
  const COUNT = 240;
  const geo = new THREE.CylinderGeometry(.3, .3, .09, 14);
  const chips = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({
    color: 0xffd166, emissive: 0xcc7a00, emissiveIntensity: .35, roughness: .35, metalness: .55
  }), COUNT);
  chips.castShadow = false;
  chips.visible = false;
  scene.add(chips);
  const dummy = new THREE.Object3D();
  const parts = Array.from({ length: COUNT }, () => ({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, vr: 0, life: 0 }));
  return {
    chips,
    burst(strength = 1) {
      chips.visible = true;
      parts.forEach((p, i) => {
        const a = Math.random() * Math.PI * 2, r = 24 + Math.random() * 8;
        p.x = Math.cos(a) * r; p.z = Math.sin(a) * r; p.y = 4 + Math.random() * 4;
        p.vx = -Math.cos(a) * (3 + Math.random() * 5) * strength;
        p.vz = -Math.sin(a) * (3 + Math.random() * 5) * strength;
        p.vy = 4 + Math.random() * 5;
        p.rot = Math.random() * 6; p.vr = 4 + Math.random() * 8;
        p.life = 2.4 + Math.random() * .8;
      });
    },
    update(dt) {
      if (!chips.visible) return;
      let alive = 0;
      parts.forEach((p, i) => {
        if (p.life <= 0) { dummy.position.set(0, -10, 0); }
        else {
          alive++;
          p.life -= dt;
          p.vy -= dt * 9.5;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          if (p.y < .25) { p.y = .25; p.vy *= -.35; p.vx *= .7; p.vz *= .7; }
          p.rot += p.vr * dt;
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.rot, p.rot * .7, 0);
        }
        dummy.updateMatrix();
        chips.setMatrixAt(i, dummy.matrix);
      });
      chips.instanceMatrix.needsUpdate = true;
      if (!alive) chips.visible = false;
    }
  };
}

// 天空球：漸層天幕取代單色背景，海平線不再硬切；日夜平滑過渡，含太陽光暈。
export function buildSky(THREE, scene) {
  const uniforms = {
    mixNight: { value: 0 },
    sunDir: { value: new THREE.Vector3(45, 70, 25).normalize() }
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir; uniform float mixNight; uniform vec3 sunDir;
      void main(){
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 day = mix(vec3(0.87,0.96,0.95), vec3(0.20,0.52,0.78), pow(max(h,0.0), 0.55));
        vec3 night = mix(vec3(0.16,0.29,0.40), vec3(0.03,0.09,0.20), pow(max(h,0.0), 0.6));
        vec3 col = mix(day, night, mixNight);
        float sun = pow(max(dot(normalize(vDir), sunDir), 0.0), 90.0);
        col += vec3(0.96,0.93,0.84) * sun * (1.0 - mixNight) * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), skyMat);
  sky.renderOrder = -1; sky.castShadow = false; sky.receiveShadow = false;
  scene.add(sky);
  let target = 0;
  return {
    sky,
    setNight(night) { target = typeof night === 'number' ? Math.min(1, Math.max(0, night)) : night ? 1 : 0; }, // 數字=日夜混合比（黃昏 .38）
    update(dt) { uniforms.mixNight.value += (target - uniforms.mixNight.value) * Math.min(1, dt * 1.6); }
  };
}

// 高台大道：鬥技場北出口到大賭場階梯的抬高迎賓大道，石欄＋水晶燈柱＋藍色中軸。
export function buildTerraceAvenue(THREE, mat, mesh, scene) {
  const g = new THREE.Group(); scene.add(g);
  mesh(new THREE.BoxGeometry(12, .55, 22), mat.stone, 0, .28, -44, g);            // 高台台面（延長銜接賭場正面樓梯南端 -54.6）
  mesh(new THREE.BoxGeometry(3.2, .08, 21.6), mat.cobalt, 0, .6, -44, g);        // 藍色中軸地毯
  for (const sx of [-6.05, 6.05]) mesh(new THREE.BoxGeometry(.18, .62, 22), mat.gold, sx, .3, -44, g);
  for (let s = 0; s < 3; s++)                                                      // 南端三階梯
    mesh(new THREE.BoxGeometry(8 - s * .8, .18, .9), mat.stone, 0, .46 - s * .18, -33.1 + s * .85, g);
  for (const sx of [-5.7, 5.7]) {                                                  // 兩側石欄
    for (let i = 0; i <= 11; i++)
      mesh(new THREE.CylinderGeometry(.11, .14, .95, 8), mat.white, sx, 1.02, -54 + i * 1.8, g);
    const rail = mesh(new THREE.CylinderGeometry(.07, .07, 20.4, 8), mat.white, sx, 1.52, -44, g);
    rail.rotation.x = Math.PI / 2;
  }
  for (const sx of [-5.2, 5.2]) for (const sz of [-52.6, -34.6]) {                 // 四角水晶燈柱（夜賽隨 mat.crystal 亮起）
    mesh(new THREE.CylinderGeometry(.09, .12, 2.2, 8), mat.iron, sx, 1.65, sz, g);
    mesh(new THREE.OctahedronGeometry(.34), mat.crystal, sx, 2.95, sz, g);
  }
  for (const sx of [-4.9, 4.9]) {                                                  // 花槽綠球（南端，避正面樓梯）
    mesh(new THREE.BoxGeometry(1.6, .55, 1.6), mat.white, sx, .83, -34.9, g);
    mesh(new THREE.SphereGeometry(.72, 14, 10), mat.palm, sx, 1.45, -34.9, g);
  }
  return g;
}

// 陽傘木棧道：南側海濱東西向棧道＋連接噴泉的木步道，陽傘與躺椅沿岸排開。
export function buildBoardwalk(THREE, mat, mesh, scene) {
  const g = new THREE.Group(); scene.add(g);
  const dummy = new THREE.Object3D();
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(1.86, .14, 4.8), mat.trunk, 64);
  let n = 0;
  for (let x = -42; x <= 42 && n < 43; x += 2) {                                   // 東西向主棧道 z=62
    dummy.position.set(x, .34, 62); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    planks.setMatrixAt(n++, dummy.matrix);
  }
  for (let z = 47; z <= 59 && n < 64; z += 2) {                                    // 北接噴泉步道 x=0
    dummy.position.set(0, .34, z); dummy.rotation.set(0, Math.PI / 2, 0); dummy.updateMatrix();
    planks.setMatrixAt(n++, dummy.matrix);
  }
  planks.count = n; planks.receiveShadow = true; g.add(planks);
  // 棧道邊界收尾：東西兩端與北接步道端補石階逐級入沙，不硬切沙灘
  const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, .16, 4.8), mat.stone, 10);
  let sn = 0;
  for (const dir of [-1, 1]) for (let i = 0; i < 3; i++) {
    dummy.position.set(dir * (44.2 + i * 1.9), .26 - i * .11, 62);
    dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    steps.setMatrixAt(sn++, dummy.matrix);
  }
  for (let i = 0; i < 2; i++) {
    dummy.position.set(0, .26 - i * .11, 45.2 - i * 1.9);
    dummy.rotation.set(0, Math.PI / 2, 0); dummy.updateMatrix();
    steps.setMatrixAt(sn++, dummy.matrix);
  }
  steps.count = sn; steps.receiveShadow = true; g.add(steps);
  for (const sz of [59.9, 64.1]) {                                                 // 棧道邊樑
    mesh(new THREE.BoxGeometry(86, .3, .35), mat.trunk, 0, .18, sz, g);
  }
  const canopyMats = [mat.cobalt, mat.white, mat.banner];
  [-35, -21, -7, 7, 21, 35].forEach((x, i) => {                                    // 陽傘＋躺椅
    const z = 67.5;
    mesh(new THREE.CylinderGeometry(.06, .06, 2.9, 8), mat.white, x, 1.45, z, g);
    const canopy = mesh(new THREE.ConeGeometry(2.3, .85, 10), canopyMats[i % 3], x, 3.05, z, g);
    canopy.castShadow = true;
    mesh(new THREE.SphereGeometry(.16, 10, 8), mat.gold, x, 3.6, z, g);
    for (const dx of [-1.1, 1.1]) {
      const chair = mesh(new THREE.BoxGeometry(.85, .14, 2), mat.white, x + dx, .32, z + 1.6, g);
      chair.rotation.x = -.32;
    }
  });
  return g;
}

// 鬥技場怪物精雕：沙灘巨蟹（重甲）vs 熱浪鬣犬（高速），程序化分段甲殼／鬃毛／肢節。
// 異常聲浪時鬣犬側腹浮現紫色染色痕跡，扣地下染色黑幕；驟雨時鬣犬甩水、巨蟹昂首。
export function buildMonsters(THREE, mat, mesh, scene) {
  const crabShell = new THREE.MeshStandardMaterial({ color: 0xc96f3b, roughness: .5, metalness: .12 });
  const crabDark = new THREE.MeshStandardMaterial({ color: 0x8a4526, roughness: .65, metalness: .08 });
  const houndFur = new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: .95 });
  const houndDark = new THREE.MeshStandardMaterial({ color: 0x5f4630, roughness: 1 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0xffb36b, emissiveIntensity: .9, roughness: .3 });
  const dyeMat = new THREE.MeshStandardMaterial({ color: 0xa832ff, emissive: 0x7b1fa2, emissiveIntensity: 1.4, roughness: .35, transparent: true, opacity: .92 });

  // ---- 沙灘巨蟹（西側，面向場中 +x）----
  const crab = new THREE.Group(); crab.position.set(-8.5, 0, 0); scene.add(crab);
  const shell = mesh(new THREE.SphereGeometry(1.9, 24, 16), crabShell, 0, 1.55, 0, crab);
  shell.scale.set(1.12, .6, 1.32);
  for (let i = 0; i < 3; i++) { // 甲殼分段隆脊
    const ridge = mesh(new THREE.TorusGeometry(1.72 - i * .34, .13, 8, 28), crabDark, -.55 + i * .55, 1.62, 0, crab);
    ridge.rotation.y = Math.PI / 2; ridge.scale.set(1, .62, 1.28);
  }
  for (let i = 0; i < 9; i++) { // 背甲棘刺
    const a = (i / 9) * Math.PI * 2;
    mesh(new THREE.ConeGeometry(.16, .55, 7), crabDark, Math.cos(a) * 1.25, 2.45, Math.sin(a) * 1.65, crab);
  }
  const claws = [];
  for (const sz of [-1, 1]) { // 雙螯：臂節＋螯球＋雙鉗
    const claw = new THREE.Group(); claw.position.set(1.7, 1.25, sz * 1.75); crab.add(claw);
    const arm = mesh(new THREE.CylinderGeometry(.3, .42, 1.5, 10), crabDark, .55, -.1, sz * .25, claw);
    arm.rotation.z = Math.PI / 2.4;
    const fist = mesh(new THREE.SphereGeometry(.78, 18, 14), crabShell, 1.45, .28, sz * .42, claw);
    fist.scale.set(1.25, .92, .95);
    for (const py of [-.3, .42]) {
      const pincer = mesh(new THREE.ConeGeometry(.3, 1.15, 9), crabShell, 2.45, .28 + py, sz * .42, claw);
      pincer.rotation.z = -Math.PI / 2 + py * .55;
    }
    claws.push(claw);
  }
  for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) { // 六足分段
    const hipX = -1.15 + i * 1.15;
    const upper = mesh(new THREE.CylinderGeometry(.17, .22, 1.7, 8), crabDark, hipX, 1.05, sz * 2.35, crab);
    upper.rotation.x = sz * .85;
    const lower = mesh(new THREE.CylinderGeometry(.1, .16, 1.5, 8), crabShell, hipX + .18, .42, sz * 3.25, crab);
    lower.rotation.x = sz * -.28;
  }
  for (const sz of [-1, 1]) { // 眼柄
    const stalk = mesh(new THREE.CylinderGeometry(.07, .09, .75, 7), crabDark, 1.85, 2.35, sz * .48, crab);
    stalk.rotation.z = -.35;
    mesh(new THREE.SphereGeometry(.17, 12, 10), eyeMat, 2.02, 2.74, sz * .48, crab);
  }

  // ---- 熱浪鬣犬（東側，面向場中 -x）----
  const hound = new THREE.Group(); hound.position.set(8.5, 0, 0); scene.add(hound);
  const body = mesh(new THREE.SphereGeometry(1.15, 22, 16), houndFur, 0, 1.55, 0, hound);
  body.scale.set(1.55, .78, .72);
  const chest = mesh(new THREE.SphereGeometry(.82, 18, 14), houndFur, -1.25, 1.5, 0, hound);
  chest.scale.set(1, .95, .85);
  const head = new THREE.Group(); head.position.set(-2.05, 2.05, 0); hound.add(head);
  const skull = mesh(new THREE.SphereGeometry(.58, 18, 14), houndFur, 0, 0, 0, head);
  skull.scale.set(1.15, .9, .82);
  const snout = mesh(new THREE.ConeGeometry(.34, 1.05, 10), houndDark, -.78, -.14, 0, head);
  snout.rotation.z = Math.PI / 2;
  mesh(new THREE.SphereGeometry(.13, 10, 8), eyeMat, -1.28, -.1, 0, head); // 鼻尖
  for (const sz of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(.2, .72, 8), houndDark, .28, .58, sz * .34, head);
    ear.rotation.x = sz * -.22;
    mesh(new THREE.SphereGeometry(.11, 10, 8), eyeMat, -.42, .18, sz * .34, head);
    const fang = mesh(new THREE.ConeGeometry(.07, .34, 6), mat.white, -.92, -.42, sz * .16, head);
    fang.rotation.x = Math.PI;
  }
  for (let i = 0; i < 7; i++) { // 背鬃棘列
    const mane = mesh(new THREE.ConeGeometry(.24, .85 - Math.abs(i - 3) * .09, 7), houndDark, -1.5 + i * .52, 2.42 - Math.abs(i - 3) * .05, 0, hound);
    mane.rotation.z = .32;
  }
  const legs = [];
  for (const lx of [-1.25, 1.25]) for (const sz of [-1, 1]) { // 四足
    const leg = new THREE.Group(); leg.position.set(lx, 1.25, sz * .48); hound.add(leg);
    mesh(new THREE.CylinderGeometry(.17, .13, 1.25, 9), houndFur, 0, -.6, 0, leg);
    mesh(new THREE.BoxGeometry(.52, .18, .3), houndDark, -.12, -1.2, 0, leg);
    legs.push(leg);
  }
  const tail = new THREE.Group(); tail.position.set(1.75, 1.85, 0); hound.add(tail);
  for (let i = 0; i < 3; i++) {
    const seg = mesh(new THREE.CylinderGeometry(.13 - i * .03, .16 - i * .03, .72, 8), i === 2 ? houndDark : houndFur, .3 + i * .5, .22 + i * .34, 0, tail);
    seg.rotation.z = -1.05 + i * .28;
  }
  const dyePatch = mesh(new THREE.SphereGeometry(.62, 16, 12), dyeMat, .35, 1.62, .74, hound); // 染色痕跡（異常時浮現）
  dyePatch.scale.set(1.35, .8, .28); dyePatch.visible = false;

  return {
    crab, hound, dyePatch,
    update(t, state, anomaly) {
      crab.position.y = Math.sin(t * 1.4) * .05 + (state.rain || state.wet ? .12 : 0);
      claws[0].rotation.z = Math.sin(t * 2.1) * .09;
      claws[1].rotation.z = Math.sin(t * 2.1 + Math.PI) * .09;
      hound.position.y = Math.abs(Math.sin(t * 2.6)) * .06;
      head.rotation.z = Math.sin(t * 1.8) * .06 + ((state.rain || state.wet) ? Math.sin(t * 26) * .05 : 0); // 淋雨甩水
      tail.rotation.y = Math.sin(t * 3.4) * .38;
      legs.forEach((leg, i) => { leg.rotation.z = Math.sin(t * 2.6 + (i % 2) * Math.PI) * .07; });
      dyePatch.visible = Boolean(anomaly);
      if (anomaly) dyeMat.emissiveIntensity = 1.15 + Math.sin(t * 5) * .55;
      eyeMat.emissiveIntensity = state.night ? 1.9 : .9;
    }
  };
}

// 接地升級包（B）：懸鏈線彩旗繩索＋腳底接觸陰影貼花，補「生活感微細節」與接地感。
// 彩旗：大道／賭場／鬥技場出口之間牽繩，繩索自然下垂、三角旗批次化並隨風微擺。
// 貼花：棕櫚／陽傘／怪物／噴泉周邊半透明深色橢圓，靜態陰影之外再壓一層接觸暗角。
export function buildGroundingDetails(THREE, mat, mesh, scene, createGeometryBaker = null, extraDecals = []) {
  const g = new THREE.Group(); scene.add(g);
  // ---- 懸鏈線彩旗 ----
  const spans = [
    [[-6, 4.6, -54], [6, 4.6, -54]], [[-6, 4.6, -34], [6, 4.6, -34]],       // 高台大道兩道
    [[-9, 13.5, -50], [-20, 7.2, -30]], [[9, 13.5, -50], [20, 7.2, -30]],       // 賭場→鬥技場北出口
    [[-25, 6.8, -25], [25, 6.8, -25]],                                        // 鬥技場北側橫跨
    [[-35, 4.2, 58], [-7, 4.2, 58]], [[7, 4.2, 58], [35, 4.2, 58]]           // 海濱棧道
  ];
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x6b543a, roughness: 1 });
  const ropeBaker = createGeometryBaker ? createGeometryBaker(THREE) : null; // baker：繩索＋石柱合併單 draw call
  const flagSpots = [];
  for (const [a, b] of spans) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb), sag = Math.min(1.5, len * .055);
    const pts = [];
    const SEG = 24;
    for (let i = 0; i <= SEG; i++) {
      const f = i / SEG;
      const p = va.clone().lerp(vb, f);
      p.y -= sag * 4 * f * (1 - f); // 懸鏈線近似下垂
      pts.push(p);
    }
    const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), SEG, .035, 5);
    if (ropeBaker) ropeBaker.add(tubeGeo, { color: 0x6b543a, aoStrength: .15 });
    else { const rope = mesh(tubeGeo, ropeMat, 0, 0, 0, g); rope.castShadow = false; }
    const count = Math.max(6, Math.floor(len / 1.7));
    for (let i = 1; i < count; i++) {
      const f = i / count;
      const p = va.clone().lerp(vb, f);
      p.y -= sag * 4 * f * (1 - f);
      flagSpots.push({ p, yaw: Math.atan2(vb.x - va.x, vb.z - va.z) + Math.PI / 2, phase: i * .7 + len });
    }
  }
  if (ropeBaker) {
    // 烘焙石柱：大道兩側＋海濱棧道邊，頂點色 AO 接地，與繩索同批合併。
    const bollardGeo = new THREE.CylinderGeometry(.17, .22, .92, 9);
    const capGeo = new THREE.SphereGeometry(.21, 10, 8);
    const put = (x, z, color) => {
      ropeBaker.add(bollardGeo, { matrix: new THREE.Matrix4().makeTranslation(x, .46, z), color });
      ropeBaker.add(capGeo, { matrix: new THREE.Matrix4().makeTranslation(x, .98, z), color: 0x2456a6, aoStrength: .2 });
    };
    for (const sx of [-6.9, 6.9]) for (let z = -44; z <= -33; z += 2.75) put(sx, z, 0xf2ead6);
    for (let x = -40; x <= 40; x += 8) put(x, 57.6, 0xe8dcc2);
    const baked = ropeBaker.build({ roughness: .95 });
    baked.castShadow = false;
    g.add(baked);
  }
  const flagGeo = new THREE.PlaneGeometry(.85, 1.05, 1, 2);
  flagGeo.translate(0, -.55, 0); // 頂邊掛繩，向下垂
  const flagMat = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide });
  const flags = new THREE.InstancedMesh(flagGeo, flagMat, flagSpots.length);
  const flagPalette = [0x2456a6, 0xf4f3d6, 0xa63d40, 0xd9a441, 0x2d8a6e].map(c => new THREE.Color(c));
  flagSpots.forEach((s, i) => flags.setColorAt(i, flagPalette[i % flagPalette.length]));
  flags.instanceColor.needsUpdate = true;
  flags.castShadow = false; flags.receiveShadow = false;
  g.add(flags);
  const dummy = new THREE.Object3D();
  const layoutFlags = (t, wind = null) => {
    const amp = .55 + (wind ? wind.strength * 1.15 : .35); // 統一風場：陣風越大彩旗擺幅與揚起角越大
    flagSpots.forEach((s, i) => {
      dummy.position.copy(s.p);
      dummy.rotation.set(Math.sin(t * 1.7 + s.phase) * .16 * amp + (wind ? wind.z * .22 : 0),
        s.yaw + Math.sin(t * 1.1 + s.phase) * .12 * amp + (wind ? wind.x * .3 : 0),
        Math.sin(t * 2.3 + s.phase) * .1 * amp);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      flags.setMatrixAt(i, dummy.matrix);
    });
    flags.instanceMatrix.needsUpdate = true;
  };
  layoutFlags(0);
  // ---- 腳底接觸陰影貼花（批次化橢圓）----
  const decalSpots = [
    // [x, z, 半徑x, 半徑z]；棕櫚讀 PALM_LAYOUT、花槽對齊大道實物 (±4.9,-34.9)，搬家自動跟
    ...PALM_LAYOUT.map(([x, z, s]) => [x, z, 3.4 * s, 2.6 * s]),
    [-8.5, 0, 4.6, 3.8], [8.5, 0, 4.2, 2.6],                                       // 巨蟹／鬣犬
    [0, -78, 15.5, 15.5], [-10.5, -78, 3.2, 3.2], [10.5, -78, 3.2, 3.2],           // 大賭場＋雙塔
    [-35, 67.5, 3, 3], [-21, 67.5, 3, 3], [-7, 67.5, 3, 3], [7, 67.5, 3, 3], [21, 67.5, 3, 3], [35, 67.5, 3, 3], // 陽傘
    [-4.9, -34.9, 1.6, 1.6], [4.9, -34.9, 1.6, 1.6],                               // 大道花槽
    [16, 46, 4.5, 4.5],                                                             // 南側噴泉周邊
    ...extraDecals                                                                  // 外圈密度房屋（terrain densityPlacements 傳入）
  ];
  // 白屋聚落接地（共用 HOUSE_LAYOUT）
  for (const hse of HOUSE_LAYOUT) decalSpots.push([hse.x, hse.z, 6.2, 5.2]);
  const decalGeo = new THREE.CircleGeometry(1, 28);
  const decalMat = new THREE.MeshBasicMaterial({
    color: 0x2e2418, transparent: true, opacity: .26, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2
  });
  const decals = new THREE.InstancedMesh(decalGeo, decalMat, decalSpots.length);
  decalSpots.forEach(([x, z, rx, rz], i) => {
    dummy.position.set(x, .045, z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(rx, rz, 1);
    dummy.updateMatrix();
    decals.setMatrixAt(i, dummy.matrix);
  });
  decals.renderOrder = 1;
  decals.castShadow = false; decals.receiveShadow = false;
  g.add(decals);
  let frame = 0;
  return {
    group: g, flags, decals, flagCount: flagSpots.length, decalCount: decalSpots.length,
    update(t, wind) { if (++frame % 2 === 0) layoutFlags(t, wind); } // 彩旗 30Hz 微擺，矩陣量小
  };
}

// baker 手刻焦點建築：凹凸石塊牆（鬥技場外圈＋大道基座）、8 座拱門拱肋＋金邊、
// 賭場條紋垂墜帆布棚、白屋屋簷線腳——全部烘焙頂點色 AO 合併成單一 Mesh。
export function buildBakedArchitecture(THREE, scene, createGeometryBaker) {
  const baker = createGeometryBaker(THREE);
  const M = (x,y,z,ry=0,rx=0,rz=0)=>new THREE.Matrix4().compose(
    new THREE.Vector3(x,y,z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)), new THREE.Vector3(1,1,1));
  const stones=[0xe9cba0,0xf2d6aa,0xe6c19c,0xcfaf94,0xf6e4c7,0xffffff];
  // 鬥技場外圈三層凹凸石塊（逐層壓暗靠 baker AO＋色階）
  for(let row=0;row<3;row++) for(let i=0;i<72;i++){
    const a=i/72*Math.PI*2 + (row%2)*.044, r=35.6+((i*7+row*3)%3)*.14;
    baker.add(new THREE.BoxGeometry(2.9,.62,.55),
      {matrix:M(Math.cos(a)*r,.35+row*.64,Math.sin(a)*r,-a+Math.PI/2),color:stones[(i+row*2)%stones.length]});
  }
  // 8 座拱門：分段拱肋（strip 等效）＋金色鑲邊＋柱身石塊
  for(let gI=0;gI<8;gI++){ const a=gI/8*Math.PI*2, cx=Math.cos(a)*36, cz=Math.sin(a)*36, ry=-a+Math.PI/2;
    const local=(lx,ly,lz)=>[cx+lx*Math.cos(ry)+lz*Math.sin(ry),ly,cz-lx*Math.sin(ry)+lz*Math.cos(ry)];
    for(const sx of [-2.1,2.1]) for(let row=0;row<6;row++){ const [x,y,z]=local(sx,.55+row*1.02,0);
      baker.add(new THREE.BoxGeometry(1.05,.96,1.25),{matrix:M(x,y,z,ry),color:stones[(row+gI)%stones.length]}); }
    for(let s=0;s<12;s++){ const t=s/11*Math.PI, lx=Math.cos(t)*2.1, ly=6.2+Math.sin(t)*2.1;
      const [x,y,z]=local(lx,ly,0);
      baker.add(new THREE.BoxGeometry(.78,.62,1.3),{matrix:M(x,y,z,ry,0,t+Math.PI/2),color:0xffffff});
      const [gx,gy,gz]=local(Math.cos(t)*2.62,6.2+Math.sin(t)*2.62,.68);
      baker.add(new THREE.BoxGeometry(.5,.3,.18),{matrix:M(gx,gy,gz,ry,0,t+Math.PI/2),color:0xd9a441}); }
  }
  const mesh=baker.build({roughness:.88}); mesh.name='bakedArchitecture'; scene.add(mesh);
  // 賭場迎賓藍白條紋垂墜帆布棚：連續曲面 panel 網格（共用取樣函式，零方塊拼湊、零懸空）。
  const awningBaker = createGeometryBaker(THREE);
  const V = THREE.Vector3;
  for (const side of [-1, 1]) {
    const shape = (u, v) => new V(
      side * 9.5 + (u - 5) * .56,
      3.75 - .88 * v - .18 * Math.sin(v * Math.PI) - .13 * Math.sin(Math.PI * u / 10) * v + .02 * Math.cos(u * Math.PI * 2),
      -42.2 + v * 2.65);
    const hem = (u, h) => { // 波浪下擺（upgraded 版 scallop hem）
      const pt = shape(u, 1), frac = u - Math.floor(u);
      pt.y -= h * (.16 + .12 * Math.sqrt(Math.max(0, 1 - (2 * frac - 1) ** 2)));
      pt.z += h * .05; return pt;
    };
    // 完整 solidify：參數網格沿法線擠出 6cm 厚度，底面反向＋邊界封邊，
    // 側看／仰看不再是零厚度紙片。頂面取樣與條紋色階同舊版，同一烘焙 mesh、calls 不變。
    const NU = 40, NV = 7, THICK = .06;
    const gridPt = (i, j) => j <= 6 ? shape(i / 4, j / 6) : hem(i / 4, 1);
    const top = [], bot = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const p = gridPt(i, j);
      const du = gridPt(Math.min(i + 1, NU), j).sub(gridPt(Math.max(i - 1, 0), j));
      const dv = gridPt(i, Math.min(j + 1, NV)).sub(gridPt(i, Math.max(j - 1, 0)));
      const n = new V().crossVectors(dv, du).normalize();
      top.push(p); bot.push(p.clone().addScaledVector(n, -THICK));
    }
    const idx = (i, j) => j * (NU + 1) + i;
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const stripe = Math.floor(i / 4), k = i % 4;
      const opts = { color: stripe % 2 ? 0xfff4d8 : 0x2456a6,
        shade: j < 6 ? .95 + .05 * Math.sin(k) : .9 };
      awningBaker.addPanel(top[idx(i, j)], top[idx(i + 1, j)], top[idx(i + 1, j + 1)], top[idx(i, j + 1)], opts);
      awningBaker.addPanel(bot[idx(i, j)], bot[idx(i, j + 1)], bot[idx(i + 1, j + 1)], bot[idx(i + 1, j)],
        { color: opts.color, shade: opts.shade * .82 });
    }
    const edge = (a, b) => awningBaker.addPanel(top[a], bot[a], bot[b], top[b],
      { color: 0x8a6847, shade: .9 });
    for (let i = 0; i < NU; i++) { edge(idx(i, 0), idx(i + 1, 0)); edge(idx(i + 1, NV), idx(i, NV)); }
    for (let j = 0; j < NV; j++) { edge(idx(NU, j), idx(NU, j + 1)); edge(idx(0, j + 1), idx(0, j)); }
    // 支柱落地，棚面不再懸空
    for (const px of [-2.6, 2.6]) awningBaker.add(new THREE.CylinderGeometry(.07, .09, 2.85, 8),
      { matrix: M(side * 9.5 + px, 1.42, -39.55), color: 0x8a6847 });
  }
  const awning = awningBaker.build({ roughness: .85, side: THREE.DoubleSide });
  awning.name = 'awningPanels'; scene.add(awning);
  // 白屋線腳／窗框已移入 buildHouses 局部群組貼合牆面，此處不再放世界座標浮空件。
  return mesh;
}
// 生活小物密度：窗框／花盆紅花／門階／曬衣繩彩衣／牆腳污漬貼片，烘焙合併零新增 draw call 負擔。
export function buildLifeProps(THREE, scene, createGeometryBaker) {
  const baker=createGeometryBaker(THREE);
  const M=(x,y,z,ry=0,rx=0,rz=0)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),new THREE.Vector3(1,1,1));
  const cols=[0xa63d40,0x2456a6,0xffd166,0x4d8b57,0xfff4d8,0xd96c47];
  for(let i=0;i<28;i++){ const side=i%2?1:-1, x=side*(7.4+(i%3)*1.1), z=-45+i*1.55;
    baker.add(new THREE.CylinderGeometry(.3,.22,.55,9),{matrix:M(x,.28,z),color:0xb75d43}); // 花盆
    baker.add(new THREE.SphereGeometry(.34,8,6),{matrix:M(x,.72,z),color:cols[i%cols.length]}); // 紅花團
    baker.add(new THREE.BoxGeometry(1.5,.18,.8),{matrix:M(side*6.6,.09,z+.6),color:0xe6c19c}); // 門階
  }
  // 曬衣繩：移出迎賓大道正中央，改掛大道兩側巷弄（x=±10.5，沿 z 向），不擋賭場視線。
  // 繩段沿 z 懸鏈下垂，彩衣薄片轉 90° 面向大道；支柱落地，避免懸空感。
  for(const side of [-1,1]) for(let line=0;line<3;line++){
    const x=side*10.5, z0=-44+line*4.2;
    for(const pz of [z0,z0+3.6])
      baker.add(new THREE.CylinderGeometry(.06,.08,3.9,7),{matrix:M(x,1.95,pz),color:0x8a6847});
    for(let s=0;s<7;s++){ const t=s/6, z=z0+t*3.6, y=3.85-Math.sin(t*Math.PI)*.45;
      baker.add(new THREE.BoxGeometry(.05,.05,.62),{matrix:M(x,y,z,0,Math.cos(t*Math.PI)*.14,0),color:0x8a6847});
      if(s%2===1) baker.add(new THREE.BoxGeometry(.05,.95,.8),{matrix:M(x,y-.5,z),color:cols[(line+s+(side>0?3:0))%cols.length]});
    } }
  // 牆腳污漬貼片（鬥技場外圈＋賭場基座）
  for(let i=0;i<40;i++){ const a=i/40*Math.PI*2;
    baker.add(new THREE.BoxGeometry(2.4,.7,.06),{matrix:M(Math.cos(a)*35.25,.36,Math.sin(a)*35.25,-a+Math.PI/2),color:0x9b8a72}); }
  for(let i=0;i<12;i++) baker.add(new THREE.BoxGeometry(2.2,.8,.06),{matrix:M(-12+i*2.2,.4,-63.92),color:0x9b8a72}); // 高台南面 z=-64 外貼
  const mesh=baker.build({roughness:.95}); mesh.name='lifeProps'; scene.add(mesh);
  return mesh;
}

// 地形三層高差：南側石階護岸（廣場→沙灘→海）＋鬥技場外圈階梯台地＋賭場南側台階，
// 消除圓餅平地感；全部程序化幾何，不抬升既有玩法座標。
export function buildTerrainTerraces(THREE, mat, mesh, scene, createGeometryBaker) {
  const g = new THREE.Group(); scene.add(g);
  // 南側護岸三階：z 68→80 逐階下降，石塊色階靠材質風化＋接地 AO。
  // 護岸石階：逐塊凹凸石塊烘焙合併（upgraded 版工法），逐層壓暗消除圓餅平貼感。
  if (createGeometryBaker) {
    const baker = createGeometryBaker(THREE);
    const M = (x, y, z) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    const stones = [0xe6ddca, 0xf0e8d8, 0xe2d6c2, 0xcfc4ae, 0xf6f0e2]; // 護岸石冷白化
    for (let row = 0; row < 3; row++) {
      const shade = [.64, .82, 1][row], y = -.12 + row * .32, z = 71.2 - row * 1.15;
      for (let x = -46; x <= 46; x += 1.85) {
        const c = new THREE.Color(stones[(Math.abs(Math.floor(x)) + row) % stones.length]).multiplyScalar(shade);
        baker.add(new THREE.BoxGeometry(1.82, .34, 1.22), { matrix: M(x, y, z), color: c.getHex() });
      }
    }
    const seawall = baker.build({ roughness: .92 }); seawall.name = 'seawallSteps'; g.add(seawall);
  }
  // 鬥技場外圈兩層台地環（r 40.5 / 44），南北大道缺口留通路感靠低高度不擋探索。
  for (const [r, h] of [[40.5, .5], [44.5, .28]]) {
    const ring = mesh(new THREE.CylinderGeometry(r, r + .6, h, 72, 1, true), mat.stone, 0, h / 2 - .04, 0, g);
    ring.castShadow = false;
    const tread = mesh(new THREE.RingGeometry(r - 3.6, r, 72), mat.stone, 0, h - .03, 0, g);
    tread.rotation.x = -Math.PI / 2; tread.castShadow = false;
  }
  // 賭場正面樓梯本身實心落地，唔需支撐墩；高台南面唔再加擋路寬台階。
  return g;
}
