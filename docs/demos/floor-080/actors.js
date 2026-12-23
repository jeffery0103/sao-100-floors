// 角色與動態物件（NPC、遊隼、冰晶、風向裝置）。從 index.html 原樣搬來。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { camera, ctx, moodUniforms, renderer, scene, state } from "./core/ctx.js?v=f1a";
import { TD_LIGHT, tdAttachLight, updateEmberPools } from "./lighting.js?v=f1a";
import { makeSurfaceMat, pbrMats } from "./materials.js?v=f1a";
import { raycaster, walkColliders } from "./collision.js?v=f1a";
import { cloudUniforms } from "./core/post.js?v=f1a";
import { TIER_CFG } from "./tier.js?v=f1a";

// 6 名固定站位（座標一個都不能改）＋ 8 名一般客人（站桌端或圍爐，poseType 1，不新增坐姿）
const TD_HALL_NPCS = {
  fixed: [
    { id: "reinhart", x: 41.8, my: -841.5, yaw: 0.0 },
    { id: "supply", x: 26.5, my: -831.0, yaw: Math.PI / 2 },
    { id: "stoker", x: 39.5, my: -823.5, yaw: Math.PI },
    { id: "porter", x: 45.5, my: -821.5, yaw: 0.0, poseType: 2, walker: true },
    { id: "shu", x: 52.5, my: -832.0, yaw: -Math.PI / 2 },
    { id: "karen", x: 33.5, my: -836.0, yaw: Math.PI / 2 },
  ],
  guests: [
    ...[[0, 3.8], [50, 3.8], [95, 3.8], [120, 4.0]].map(([deg, r]) => ({ x: 40.0 + r * Math.cos((deg * Math.PI) / 180), my: -840.0 + r * Math.sin((deg * Math.PI) / 180) })),
    { x: 46.0, my: -843.45 }, { x: 50.5, my: -846.55 }, { x: 29.5, my: -846.55 }, { x: 34.0, my: -832.95 },
  ],
};

// 微動態（風扇／外牆大齒輪、警戒旗幟、風向袋、暖爐煙、帆布棚擺動）
function getWindState() {
  const a = window.__audioState || {};
  const revSign = (ctx.windClock < 20.0) ? 1.0 : -1.0;
  const speed = a.windSpeed ?? 18.0;
  const precursor = state.gustPrecursorRem > 0 ? 1.0 - state.gustPrecursorRem : 0.0;
  const gust = Math.max(a.gustActive ? 1.0 : 0.0, state.manualGustRem > 0 ? 1.0 : 0.0, precursor);
  return { dirX: 0.92 * revSign, dirZ: 0.38 * revSign, speed, gust, precursor, revSign, falcon: state.falconAlertRem };
}

let motionGroup = null;
let motionGearSpins = [];
let motionGearBrassMat = null;
let motionRevPrevSign = 1.0;
let motionRevTargetSign = 1.0;
let motionRevBlend = 1.0;
let motionFlagGroup = null;
let motionFlagSpecs = [];
let motionFlagMat = null;
let motionFlagPhase = 0.0;
let motionAwningPhase = 0.0;
let motionWindsocks = [];
let motionSmokeMesh = null;
let motionSmokeParticles = [];
let motionSmokeSources = [];
let motionSteamMesh = null; // 熱湯蒸氣
let motionSteamParticles = [];
const motionDummy = new THREE.Object3D();

function buildMotionActors() {
  if (motionGroup) {
    scene.remove(motionGroup);
    motionGroup.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose();
    });
    motionGroup = null;
  }
  motionGearSpins = [];
  motionFlagSpecs = [];
  motionWindsocks = [];
  motionSmokeParticles = [];
  motionSmokeSources = [];
  motionSmokeMesh = null;
  motionSteamMesh = null;
  motionSteamParticles = [];

  motionGroup = new THREE.Group();
  motionGroup.name = "TD3e_MotionActors";
  scene.add(motionGroup);

  if (!motionGearBrassMat) {
    motionGearBrassMat = makeSurfaceMat({
      key: "plaster", tileM: 1.50, metalness: 1.0, roughMin: 0.38, roughMax: 0.52,
      detailStrength: 0.15, normalStrength: 0.15, fadeNear: 6.0, fadeFar: 18.0,
      age: 0.60, ageRimBoost: 0.0, vertexSat: 0.40, railPolish: 1, brassVerdi: 1,
    });
    motionGearBrassMat.color.setHex(0xc9a45c);
    tdAttachLight(motionGearBrassMat);
  }

  // 1. 齒輪風道的外牆大齒輪（4 組，方位角 45/135/225/315°，z = 30 m）
  const gw = ctx.runtime.zones?.gearwork || { x: 0, y: 680, r: 160 };
  const gwX = gw.x;
  const gwZ = -gw.y;
  const gwWallR = (gw.r || 160) + 1.0;
  const gearAngles = [45, 135, 225, 315];
  const wheelGeo = new THREE.CylinderGeometry(9, 9, 1.2, 32);
  const toothGeo = new THREE.BoxGeometry(1.6, 1.2, 2.0);
  const spokeGeo = new THREE.BoxGeometry(0.7, 1.35, 8.6);
  const upAxis = new THREE.Vector3(0, 1, 0);

  gearAngles.forEach((deg, gi) => {
    const rad = THREE.MathUtils.degToRad(deg);
    const nx = Math.cos(rad);
    const nz = Math.sin(rad);
    const mount = new THREE.Group();
    mount.position.set(gwX + nx * gwWallR, 30.0, gwZ + nz * gwWallR);
    mount.quaternion.setFromUnitVectors(upAxis, new THREE.Vector3(nx, 0, nz));

    const spin = new THREE.Group();
    const mat = (gi % 2 === 0) ? pbrMats.instancedSteel : motionGearBrassMat;

    const wheel = new THREE.Mesh(wheelGeo, mat);
    wheel.castShadow = false;
    wheel.receiveShadow = true;
    spin.add(wheel);

    const teeth = new THREE.InstancedMesh(toothGeo, mat, 16);
    teeth.castShadow = false;
    teeth.receiveShadow = true;
    for (let ti = 0; ti < 16; ti++) {
      const a = (ti / 16) * Math.PI * 2;
      motionDummy.position.set(Math.sin(a) * 9.7, 0, Math.cos(a) * 9.7);
      motionDummy.rotation.set(0, a, 0);
      motionDummy.scale.set(1, 1, 1);
      motionDummy.updateMatrix();
      teeth.setMatrixAt(ti, motionDummy.matrix);
    }
    teeth.instanceMatrix.needsUpdate = true;
    spin.add(teeth);

    const spokes = new THREE.InstancedMesh(spokeGeo, mat, 6);
    spokes.castShadow = false;
    spokes.receiveShadow = true;
    for (let si = 0; si < 6; si++) {
      const a = (si / 6) * Math.PI * 2;
      motionDummy.position.set(Math.sin(a) * 4.4, 0, Math.cos(a) * 4.4);
      motionDummy.rotation.set(0, a, 0);
      motionDummy.scale.set(1, 1, 1);
      motionDummy.updateMatrix();
      spokes.setMatrixAt(si, motionDummy.matrix);
    }
    spokes.instanceMatrix.needsUpdate = true;
    spin.add(spokes);

    mount.add(spin);
    motionGroup.add(mount);
    motionGearSpins.push({ spin, dirSign: (gi % 2 === 0) ? 1.0 : -1.0 });
  });

  // 2. 警戒旗幟（獨立旗桿 5.1~5.9 m + 測風塔頂 4 面）
  const flagPositions = [...ctx.townFlagSpecs];
  const wtPos = [
    { x: 65 - 2.4, y: 27.0, z: 550 - 2.4 },
    { x: 65 + 2.4, y: 27.0, z: 550 - 2.4 },
    { x: 65 - 2.4, y: 27.0, z: 550 + 2.4 },
    { x: 65 + 2.4, y: 27.0, z: 550 + 2.4 },
  ];
  flagPositions.push(...wtPos);
  if (window.__td && ctx.townLampHeadTargets.length > 0 && flagPositions.length > 0) {
    let minD = Infinity;
    for (const f of flagPositions) {
      for (const lh of ctx.townLampHeadTargets) {
        const hD = Math.max(0.0, Math.hypot(lh.x - f.x, lh.z - f.z) - 1.2);
        const vD = Math.max(0.0, Math.abs(lh.y - f.y) - 0.4);
        const d3 = Math.hypot(hD, vD);
        if (d3 < minD) minD = d3;
      }
    }
    window.__td.flagLampMinDist = minD;
  }

  if (flagPositions.length > 0) {
    const flagGeo = new THREE.PlaneGeometry(1.2, 0.8, 10, 4);
    flagGeo.translate(0.6, 0, 0);
    if (!motionFlagMat) {
      motionFlagMat = new THREE.MeshStandardMaterial({
        color: 0xb83828, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide,
      });
      motionFlagMat.userData.tdFlag = { uFlagPhase: { value: 0 }, uFlagAmp: { value: 0.25 } };
      tdAttachLight(motionFlagMat);
      const prevCompile = motionFlagMat.onBeforeCompile;
      motionFlagMat.onBeforeCompile = (shader, rendererRef) => {
        if (prevCompile) prevCompile(shader, rendererRef);
        shader.uniforms.uFlagPhase = motionFlagMat.userData.tdFlag.uFlagPhase;
        shader.uniforms.uFlagAmp = motionFlagMat.userData.tdFlag.uFlagAmp;
        shader.vertexShader = "uniform float uFlagPhase;\nuniform float uFlagAmp;\n" + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          transformed.z += sin(transformed.x * 5.0 - uFlagPhase + float(gl_InstanceID) * 1.1) * uFlagAmp * (transformed.x / 1.2);`
        );
      };
    }
    const flagMesh = new THREE.InstancedMesh(flagGeo, motionFlagMat, flagPositions.length);
    flagMesh.castShadow = false;
    flagMesh.receiveShadow = true;
    motionFlagGroup = flagMesh;
    motionFlagSpecs = flagPositions;
    { // 舊版的包圍球在矩陣還是單位矩陣時就算好了（(1,0,0) r=1），原點不在視野整批被裁；改成蓋住所有旗子的固定球
      const c = new THREE.Vector3();
      flagPositions.forEach((p) => c.add(new THREE.Vector3(p.x, p.y, p.z)));
      c.multiplyScalar(1 / Math.max(1, flagPositions.length));
      let r = 0;
      flagPositions.forEach((p) => { r = Math.max(r, c.distanceTo(new THREE.Vector3(p.x, p.y, p.z))); });
      flagMesh.boundingSphere = new THREE.Sphere(c, r + 4.0);
    }
    motionGroup.add(flagMesh);
  }

  // 3. 風向袋（測風塔頂 1 個 + 轉移門廣場 2 個 + 棧道每座暖爐 1 個）
  const sockCoords = [
    { x: 65.0, y: 27.6, z: 550.0 },
    { x: -24.0, y: 4.5, z: 1015.0 },
    { x: 24.0, y: 4.5, z: 1015.0 },
  ];
  const braziers = ctx.runtime.zones?.walkway?.braziers || [];
  for (const bz of braziers) {
    sockCoords.push({ x: bz.x, y: (Number(bz.z) || 0.4) + 3.2, z: -bz.y });
  }
  const sockGeo = new THREE.CylinderGeometry(0.30, 0.12, 1.6, 10, 6, true);
  sockGeo.translate(0, -0.8, 0);
  const posAttr = sockGeo.attributes.position;
  const cols = new Float32Array(posAttr.count * 3);
  const colOrange = new THREE.Color(0xd96220);
  const colWhite = new THREE.Color(0xd8dde3);
  for (let vi = 0; vi < posAttr.count; vi++) {
    const y = posAttr.getY(vi);
    const band = Math.min(4, Math.floor((-y / 1.6) * 5.0));
    const c = (band % 2 === 0) ? colOrange : colWhite;
    cols[vi * 3] = c.r;
    cols[vi * 3 + 1] = c.g;
    cols[vi * 3 + 2] = c.b;
  }
  sockGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  const sockMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide,
  });
  tdAttachLight(sockMat);

  sockCoords.forEach((sc, si) => {
    const yawGrp = new THREE.Group();
    yawGrp.position.set(sc.x, sc.y, sc.z);
    const sockMesh = new THREE.Mesh(sockGeo, sockMat);
    sockMesh.castShadow = false;
    sockMesh.receiveShadow = true;
    yawGrp.add(sockMesh);
    motionGroup.add(yawGrp);
    motionWindsocks.push({ yawGrp, sockMesh, phase: si * 1.37 });
  });

  // 4. 暖爐煙（7 煙源 × 24 貼片 = 168 個，解析式軟圓 * tdNoise，無貼圖）
  motionSmokeSources = [
    { x: 40.0, y: 20.0, z: 820.5 },
    { x: -44.0, y: 17.5, z: 524.0 },
    { x: -85.0, y: 17.5, z: 790.0 },
    { x: -135.0, y: 12.0, z: 860.0 },
    { x: 0.0, y: 6.0, z: -520.0 }, // 齒輪中樞南口蒸汽
  ];
  for (const bz of braziers) {
    motionSmokeSources.push({ x: bz.x, y: (Number(bz.z) || 0.4) + 2.4, z: -bz.y });
  }
  const CAPS = TIER_CFG?.caps; // low／mobile／minimal 的粒子上限；high／medium 沒有
  const perSource = CAPS?.smoke ?? 24;
  smokeMaxSize = CAPS?.smokeSize ?? 5.0;
  smokeAlphaK = perSource < 24 ? 1.3 : 1.0; // 片數少了，透明度補回約 1.3 倍
  const totalSmoke = motionSmokeSources.length * perSource;
  if (totalSmoke > 0) {
    const smokeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uDusk: moodUniforms.uDusk },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlpha;
        varying float vSeed;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vAlpha = instanceColor.r;
            vSeed = instanceColor.g * 37.0;
          #else
            vAlpha = 0.18;
            vSeed = 0.0;
          #endif
          vec4 centerView = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sx = length(vec3(instanceMatrix[0].xyz));
          float sy = length(vec3(instanceMatrix[1].xyz));
          centerView.xy += position.xy * vec2(sx, sy);
          gl_Position = projectionMatrix * centerView;
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uDusk;
        varying vec2 vUv;
        varying float vAlpha;
        varying float vSeed;
        float tdHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float tdNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(tdHash(i), tdHash(i + vec2(1.0, 0.0)), u.x),
            mix(tdHash(i + vec2(0.0, 1.0)), tdHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          if (r >= 1.0) discard;
          float n = tdNoise(vUv * 3.5 + vec2(vSeed, vSeed * 0.7));
          float a = (1.0 - smoothstep(0.2, 1.0, r)) * (0.55 + 0.45 * n) * vAlpha;
          vec3 col = vec3(0.55, 0.55, 0.58) * mix(0.95, 0.42, uDusk);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    const sm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), smokeMat, totalSmoke);
    sm.castShadow = false;
    sm.receiveShadow = false;
    sm.frustumCulled = false;
    for (let si = 0; si < motionSmokeSources.length; si++) {
      for (let pi = 0; pi < perSource; pi++) {
        motionSmokeParticles.push({
          srcIdx: si,
          age: (pi / perSource) * 6.0,
          seed: ((si * 31 + pi * 17) % 97) / 97,
          jitterX: (((si * 13 + pi * 7) % 19) / 19 - 0.5) * 0.4,
          jitterZ: (((si * 29 + pi * 11) % 23) / 23 - 0.5) * 0.4,
        });
      }
    }
    motionSmokeMesh = sm;
    if (!sm.instanceColor) sm.setColorAt(0, new THREE.Color(0, 0, 0)); // 遠的煙源不寫顏色也要先有 instanceColor，不然第一次寫的時候換 shader 變體
    motionGroup.add(sm);
  }

  // 4b. 熱湯蒸氣：鍋口 (40, y_abs 1.9, z 840) 往上 12 片，升到 y_abs 8 淡出；偏白，亮度跟著大廳的解析光走（不加自發光）
  {
    const steamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: Object.assign({}, TD_LIGHT),
      vertexShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vUv;
        varying float vAlpha;
        varying float vSeed;
        varying vec3 vIrr;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vAlpha = instanceColor.r;
            vSeed = instanceColor.g * 37.0;
          #else
            vAlpha = 0.1;
            vSeed = 0.0;
          #endif
          vec4 wc = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          // 燈光只用到片子中心，整片同一個值，所以在頂點算一次（以前每個像素算 22＋16 次）
          vec3 irr = tdHallIrr(wc.xyz, vec3(0.0, 1.0, 0.0)) + vec3(0.012);
          float emb = 0.0;
          for (int i = 0; i < 16; i++) {
            vec4 e = uTdEmbers[i];
            float ew = abs(e.w);
            if (e.w <= 0.0) continue;
            vec3 L = e.xyz - wc.xyz;
            float d2 = dot(L, L);
            if (d2 > 196.0) continue;
            float win = pow(clamp(1.0 - pow(sqrt(d2) / 14.0, 4.0), 0.0, 1.0), 2.0);
            emb += ew * win / (1.0 + d2) * 0.7;
          }
          irr += emb * uTdEmberCol * uTdEmberFlicker;
          vIrr = irr;
          vec4 centerView = viewMatrix * wc;
          float sx = length(vec3(instanceMatrix[0].xyz));
          float sy = length(vec3(instanceMatrix[1].xyz));
          centerView.xy += position.xy * vec2(sx, sy);
          gl_Position = projectionMatrix * centerView;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec2 vUv;
        varying float vAlpha;
        varying float vSeed;
        varying vec3 vIrr;
        float tdHash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        float tdNoise2(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(tdHash2(i), tdHash2(i + vec2(1.0, 0.0)), u.x), mix(tdHash2(i + vec2(0.0, 1.0)), tdHash2(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        void main() {
          #include <logdepthbuf_fragment>
          float r = length(vUv - 0.5) * 2.0;
          if (r >= 1.0) discard;
          float n = tdNoise2(vUv * 3.5 + vec2(vSeed, vSeed * 0.7));
          float a = (1.0 - smoothstep(0.2, 1.0, r)) * (0.55 + 0.45 * n) * vAlpha;
          gl_FragColor = vec4(vec3(0.86, 0.88, 0.92) * vIrr, a);
        }
      `,
    });
    const STEAM_N = TIER_CFG?.caps?.steam ?? 12;
    const st = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), steamMat, STEAM_N);
    st.castShadow = false;
    st.receiveShadow = false;
    st.boundingSphere = new THREE.Sphere(new THREE.Vector3(40.0, 5.0, 840.0), 12.0); // 粒子會動，自動算的只算一次，所以給固定的球（中心 (40, 5, 840)）；半徑 8 → 12（審查：遠機位有蒸氣片在視錐內、球卻在外）
    st.userData.tdSkipRoofBake = true;
    for (let i = 0; i < STEAM_N; i++) {
      motionSteamParticles.push({ age: (i / STEAM_N) * 6.1, seed: ((i * 17 + 5) % 23) / 23, jx: (((i * 7) % 11) / 11 - 0.5) * 0.5, jz: (((i * 13) % 9) / 9 - 0.5) * 0.5 });
    }
    motionSteamMesh = st;
    if (!st.instanceColor) st.setColorAt(0, new THREE.Color(0, 0, 0)); // 同上
    motionGroup.add(st);
    window.__td._steam = { mesh: st, mat: steamMat, particles: motionSteamParticles };
  }
}

const motionColorTmp = new THREE.Color();
let smokeMaxSize = 5.0, smokeAlphaK = 1.0;
let smokeNear = null, smokeNearT = 0; // 每個煙源離相機夠近嗎（0.5 s 更新一次，遠了再靠近 10% 才算近）
let steamFar = false, steamHidden = false;
// low／mobile／minimal 走路時，離大廳 120 m 外蒸氣不算（回到 108 m 內才恢復）
function steamSkip() {
  const far = TIER_CFG?.cull?.steam;
  if (!far || ctx.mode !== "walk") { steamFar = false; return false; }
  const d = Math.hypot(camera.position.x - 40.0, camera.position.z - 840.0);
  steamFar = steamFar ? d > far / 1.1 : d > far;
  if (!steamFar) return false;
  if (!steamHidden) {
    steamHidden = true;
    motionDummy.position.set(0, 0, 0);
    motionDummy.scale.set(0, 0, 0);
    motionDummy.updateMatrix();
    for (let i = 0; i < motionSteamParticles.length; i++) motionSteamMesh.setMatrixAt(i, motionDummy.matrix);
    motionSteamMesh.instanceMatrix.needsUpdate = true;
  }
  return true;
}

function updateMotion(dt) {
  const enabled = (window.__td?.post?.motion !== false);
  if (motionGroup) motionGroup.visible = enabled;
  if (!enabled) return;

  const w = getWindState();
  const isGust = w.gust > 0.5;
  const tNow = cloudUniforms.uTime.value;

  // 1. 齒輪風道外牆大齒輪：1.5s smoothstep 反轉
  if (w.revSign !== motionRevTargetSign) {
    motionRevPrevSign = motionRevTargetSign;
    motionRevTargetSign = w.revSign;
    motionRevBlend = 0.0;
  }
  if (motionRevBlend < 1.0) {
    motionRevBlend = Math.min(1.0, motionRevBlend + dt / 1.5);
  }
  const s = motionRevBlend * motionRevBlend * (3.0 - 2.0 * motionRevBlend);
  const effSign = motionRevPrevSign + (motionRevTargetSign - motionRevPrevSign) * s;
  const gearOmega = effSign * (0.20 + 0.012 * w.speed);
  for (let i = 0; i < motionGearSpins.length; i++) {
    const g = motionGearSpins[i];
    g.spin.rotation.y += gearOmega * g.dirSign * dt;
  }

  // 2. 警戒旗幟（含 1 秒 precursor 漸強與 gust 加成）
  const flagOmega = (4.0 + 0.25 * w.speed) * (isGust ? 1.5 : (1.0 + 0.5 * w.precursor));
  const flagAmp = (0.06 + 0.012 * w.speed) * (isGust ? 1.8 : (1.0 + 0.8 * w.precursor));
  motionFlagPhase += dt * flagOmega;
  if (motionFlagMat?.userData?.tdFlag) {
    motionFlagMat.userData.tdFlag.uFlagPhase.value = motionFlagPhase;
    motionFlagMat.userData.tdFlag.uFlagAmp.value = flagAmp;
  }
  if (motionFlagGroup && motionFlagSpecs.length > 0) {
    const flagYaw = Math.atan2(-w.dirZ, w.dirX);
    for (let i = 0; i < motionFlagSpecs.length; i++) {
      const p = motionFlagSpecs[i];
      motionDummy.position.set(p.x, p.y, p.z);
      motionDummy.rotation.set(0, flagYaw, 0);
      motionDummy.scale.set(1, 1, 1);
      motionDummy.updateMatrix();
      motionFlagGroup.setMatrixAt(i, motionDummy.matrix);
    }
    motionFlagGroup.instanceMatrix.needsUpdate = true;
  }

  // 3. 風向袋
  const sockYaw = Math.atan2(w.dirX, w.dirZ);
  const baseTiltDeg = THREE.MathUtils.lerp(35.0, 88.0, THREE.MathUtils.clamp(w.speed / 26.0, 0.0, 1.0));
  const flutterAmp = isGust ? 8.0 : 4.0;
  for (let i = 0; i < motionWindsocks.length; i++) {
    const ws = motionWindsocks[i];
    ws.yawGrp.rotation.y = sockYaw;
    const tiltRad = THREE.MathUtils.degToRad(baseTiltDeg + flutterAmp * Math.sin(tNow * 7.0 + ws.phase));
    ws.sockMesh.rotation.x = -tiltRad;
  }

  // 4. 暖爐煙（low／mobile／minimal 走路時，離相機太遠的煙源不算也不畫）
  if (motionSmokeMesh && motionSmokeParticles.length > 0) {
    const life = isGust ? 3.6 : 6.0;
    const driftMult = isGust ? 2.0 : 1.0;
    const smokeFar = TIER_CFG?.cull?.smoke;
    if (smokeFar && ctx.mode === "walk") {
      smokeNearT -= dt;
      if (!smokeNear || smokeNearT <= 0) {
        smokeNearT = 0.5;
        smokeNear ??= new Array(motionSmokeSources.length).fill(true);
        for (let k = 0; k < motionSmokeSources.length; k++) {
          const src = motionSmokeSources[k];
          const d = Math.hypot(camera.position.x - src.x, camera.position.y - src.y, camera.position.z - src.z);
          smokeNear[k] = smokeNear[k] ? d <= smokeFar : d <= smokeFar / 1.1;
        }
      }
    } else if (smokeNear) smokeNear.fill(true);
    let smokeDirty = false;
    for (let i = 0; i < motionSmokeParticles.length; i++) {
      const p = motionSmokeParticles[i];
      if (smokeNear && !smokeNear[p.srcIdx]) {
        if (!p.hid) { // 遠的：只寫一次零大小，之後不算、不上傳
          p.hid = true;
          motionDummy.position.set(0, 0, 0);
          motionDummy.scale.set(0, 0, 0);
          motionDummy.updateMatrix();
          motionSmokeMesh.setMatrixAt(i, motionDummy.matrix);
          smokeDirty = true;
        }
        continue;
      }
      p.hid = false;
      smokeDirty = true;
      p.age += dt;
      if (p.age >= life) p.age = p.age % life;
      const u = p.age / life;
      const src = motionSmokeSources[p.srcIdx];
      const px = src.x + p.jitterX + w.dirX * w.speed * 0.15 * driftMult * p.age;
      const py = src.y + p.age * 0.8;
      const pz = src.z + p.jitterZ + w.dirZ * w.speed * 0.15 * driftMult * p.age;
      const sz = 1.0 + (smokeMaxSize - 1.0) * u;
      motionDummy.position.set(px, py, pz);
      motionDummy.rotation.set(0, 0, 0);
      motionDummy.scale.set(sz, sz, 1);
      motionDummy.updateMatrix();
      motionSmokeMesh.setMatrixAt(i, motionDummy.matrix);
      motionColorTmp.setRGB(0.22 * (1.0 - u) * smokeAlphaK, p.seed, 0.0);
      motionSmokeMesh.setColorAt(i, motionColorTmp);
    }
    if (smokeDirty) {
      motionSmokeMesh.instanceMatrix.needsUpdate = true;
      if (motionSmokeMesh.instanceColor) motionSmokeMesh.instanceColor.needsUpdate = true;
    }
  }

  // 4b. 熱湯蒸氣（12 片；y_abs 1.9 → 8，生命 6.1 s）
  if (motionSteamMesh && motionSteamParticles.length > 0 && steamSkip()) {
    // 離大廳太遠，整組蒸氣跳過（零大小只寫一次）
  } else if (motionSteamMesh && motionSteamParticles.length > 0) {
    steamHidden = false;
    const sm = (t0, t1, x) => { const u = Math.min(1, Math.max(0, (x - t0) / (t1 - t0))); return u * u * (3 - 2 * u); };
    for (let i = 0; i < motionSteamParticles.length; i++) {
      const p = motionSteamParticles[i];
      p.age = (p.age + dt) % 6.1;
      const y = 1.9 + p.age * 1.0;
      const sz = 0.55 + 0.30 * p.age;
      motionDummy.position.set(40.0 + p.jx + 0.25 * Math.sin(p.age * 0.9 + p.seed * 6.0), y, 840.0 + p.jz + 0.2 * Math.cos(p.age * 0.7 + p.seed * 6.0));
      motionDummy.rotation.set(0, 0, 0);
      motionDummy.scale.set(sz, sz, 1);
      motionDummy.updateMatrix();
      motionSteamMesh.setMatrixAt(i, motionDummy.matrix);
      motionColorTmp.setRGB(0.20 * sm(0.0, 0.8, p.age) * (1.0 - sm(4.4, 6.1, p.age)), p.seed, 0.0);
      motionSteamMesh.setColorAt(i, motionColorTmp);
    }
    motionSteamMesh.instanceMatrix.needsUpdate = true;
    if (motionSteamMesh.instanceColor) motionSteamMesh.instanceColor.needsUpdate = true;
  }

  // 5. 帆布棚擺動
  if (ctx.townAwningMat?.userData?.tdMotion) {
    motionAwningPhase += dt * flagOmega;
    ctx.townAwningMat.userData.tdMotion.uAwningTime.value = motionAwningPhase;
    ctx.townAwningMat.userData.tdMotion.uAwningAmp.value = 0.05 * (w.speed / 18.0) * (isGust ? 2.0 : 1.0);
  }

  // 棧道冰晶氣流粒子 + 遠空掠風隼剪影
  updateIceMotes(dt, w);
  updateFalcons(dt, w);
  // 主城與懸橋的人物剪影
  updateNPCs(dt, w);
  // 解析式炭盆光池排序與閃爍同步
  updateEmberPools(w);
}

// 風線和冰晶在天空前的亮度上限。上限用「背後天空有多亮」的估計值算：
// 白天和黃昏隨仰角下降（共用天空在 sceneRT 的線性亮度實測擬合），夜晚各仰角接近常數；地平線以下不套，維持原樣。
// uFxCap 是場景線性值的增量比例；ACES 在暗部會把比值放大約 1.5 倍，所以比規格的 0.15／0.35 緊。
const F80_FX_SKY = { uFxSky: { value: 0.43 }, uFxNight: { value: 0 }, uFxCap: { value: 0.08 } };
function f80FxSkyUpdate() {
  const L = ctx.f80Sky?.lighting;
  if (L) {
    F80_FX_SKY.uFxSky.value = 0.2126 * L.fogColor.r + 0.7152 * L.fogColor.g + 0.0722 * L.fogColor.b;
    F80_FX_SKY.uFxNight.value = L.night;
  }
  F80_FX_SKY.uFxCap.value = ctx.weather?.state === "shear" ? 0.18 : 0.08;
}
const F80_FX_SKY_GLSL = /* glsl */`
  uniform float uFxSky, uFxNight, uFxCap;
  float f80FxSkyLum(float s) {
    float day = uFxSky * min(0.95, 0.088 / (max(s, 0.0) + 0.05));
    return mix(day, uFxSky * 0.9, uFxNight);
  }
  // 回傳顏色的縮放量：src 亮度超過 limit 時壓回去；仰角 s ≤ 地平線時不壓
  float f80FxScale(vec3 rgb, float limit, float s) {
    float l = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    return mix(1.0, min(1.0, limit / max(l, 1e-5)), smoothstep(-0.02, 0.0, s));
  }
`;

// 棧道冰晶氣流粒子（1500 點，R > 980 m 顯示）
let iceMotesPoints = null;
let iceMotesMat = null;
let iceMotesPos = null;
let iceMotesOffsets = null;
const ICE_COUNT = 1500;

function tdNoise3JS(x, y, z) {
  return Math.sin(x * 1.13 + y * 0.71) * Math.cos(y * 1.37 - z * 0.89) * Math.sin(z * 1.07 + x * 0.53);
}

function buildIceMotes() {
  if (iceMotesPoints) {
    scene.remove(iceMotesPoints);
    iceMotesPoints.geometry?.dispose();
    iceMotesPoints = null;
  }
  const geo = new THREE.BufferGeometry();
  iceMotesPos = new Float32Array(ICE_COUNT * 3);
  iceMotesOffsets = new Float32Array(ICE_COUNT * 3);
  const hashes = new Float32Array(ICE_COUNT);
  let seed = 80306;
  const rnd = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < ICE_COUNT; i++) {
    iceMotesOffsets[i * 3] = (rnd() - 0.5) * 40.0;
    iceMotesOffsets[i * 3 + 1] = (rnd() - 0.5) * 12.0;
    iceMotesOffsets[i * 3 + 2] = (rnd() - 0.5) * 40.0;
    iceMotesPos[i * 3] = iceMotesOffsets[i * 3];
    iceMotesPos[i * 3 + 1] = iceMotesOffsets[i * 3 + 1];
    iceMotesPos[i * 3 + 2] = iceMotesOffsets[i * 3 + 2];
    hashes[i] = rnd();
  }
  geo.setAttribute("position", new THREE.BufferAttribute(iceMotesPos, 3));
  geo.setAttribute("aHash", new THREE.BufferAttribute(hashes, 1));
  geo.setDrawRange(0, 750);

  if (!iceMotesMat) {
    iceMotesMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: renderer.getPixelRatio() },
        uSunDir: cloudUniforms.uSunDir,
        uDusk: moodUniforms.uDusk,
        ...F80_FX_SKY,
      },
      vertexShader: /* glsl */`
        attribute float aHash;
        uniform float uPixelRatio;
        uniform vec3 uSunDir;
        varying float vGlint;
        varying vec3 vMoteRay;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vMoteRay = wp.xyz - cameraPosition;
          vec3 viewDir = normalize(cameraPosition - wp.xyz);
          vGlint = 1.0 + 3.0 * pow(max(0.0, dot(viewDir, normalize(uSunDir))), 24.0);
          gl_PointSize = mix(2.0, 3.0, aHash) * uPixelRatio;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uDusk;
        varying float vGlint;
        varying vec3 vMoteRay;
        ${F80_FX_SKY_GLSL}
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          if (dot(d, d) > 0.25) discard;
          float nightMult = mix(1.0, 0.4, uDusk);
          vec3 col = vec3(0.85, 0.92, 1.0) * vGlint * nightMult;
          float a = 0.82 * nightMult, s = normalize(vMoteRay).y;
          col *= f80FxScale(col, uFxCap * f80FxSkyLum(s) / a, s); // 加色混合：增量 = col × a
          gl_FragColor = vec4(col, a);
        }
      `,
    });
  }
  iceMotesPoints = new THREE.Points(geo, iceMotesMat);
  iceMotesPoints.name = "TD3f_IceMotes";
  iceMotesPoints.frustumCulled = false;
  iceMotesPoints.visible = false;
  iceMotesPoints.onBeforeRender = f80FxSkyUpdate;
  scene.add(iceMotesPoints);
}

let iceFrame = 0;
function updateIceMotes(dt, w) {
  if (!iceMotesPoints) buildIceMotes();
  const camR = Math.hypot(camera.position.x, camera.position.z);
  const show = camR > 980.0;
  iceMotesPoints.visible = show;
  if (!show) return;

  const isGust = w.gust > 0.5;
  const iceN = isGust ? (TIER_CFG?.caps?.iceGust ?? ICE_COUNT) : (TIER_CFG?.caps?.iceNormal ?? 750); // 只算、只上傳實際要畫的數量；各檔位上限
  iceMotesPoints.geometry.setDrawRange(0, iceN);
  iceMotesMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();

  const speedMult = isGust ? 1.6 : 1.0;
  const vxBase = w.dirX * w.speed * 0.6 * speedMult;
  const vzBase = w.dirZ * w.speed * 0.6 * speedMult;
  const cx = camera.position.x;
  const cy = camera.position.y;
  const cz = camera.position.z;
  const tNow = cloudUniforms.uTime.value;

  const wrap = (v, span) => {
    const h = span * 0.5;
    let r = (v + h) % span;
    if (r < 0) r += span;
    return r - h;
  };

  // low／mobile／minimal：每幀只算一半粒子的雜訊位移（另一半下一幀補，位移乘 2 倍 dt），位置每幀都照新的相機重寫
  const stag = TIER_CFG?.cull ? 2 : 1;
  iceFrame++;
  const dtE = dt * stag;
  for (let i = 0; i < iceN; i++) {
    const idx = i * 3;
    const ox = iceMotesOffsets[idx];
    const oy = iceMotesOffsets[idx + 1];
    const oz = iceMotesOffsets[idx + 2];
    if (stag === 2 && ((i ^ iceFrame) & 1)) {
      iceMotesPos[idx] = cx + ox;
      iceMotesPos[idx + 1] = cy + oy;
      iceMotesPos[idx + 2] = cz + oz;
      continue;
    }
    const tx = tdNoise3JS(ox * 0.15 + tNow * 0.7, oy * 0.15, oz * 0.15) * 0.8;
    const ty = tdNoise3JS(oy * 0.15, oz * 0.15 + tNow * 0.6, ox * 0.15) * 0.8;
    const tz = tdNoise3JS(oz * 0.15, ox * 0.15, oy * 0.15 + tNow * 0.7) * 0.8;
    const nx = wrap(ox + (vxBase + tx) * dtE, 40.0);
    const ny = wrap(oy + ty * dtE, 12.0);
    const nz = wrap(oz + (vzBase + tz) * dtE, 40.0);
    iceMotesOffsets[idx] = nx;
    iceMotesOffsets[idx + 1] = ny;
    iceMotesOffsets[idx + 2] = nz;
    iceMotesPos[idx] = cx + nx;
    iceMotesPos[idx + 1] = cy + ny;
    iceMotesPos[idx + 2] = cz + nz;
  }
  const iceAttr = iceMotesPoints.geometry.attributes.position;
  iceAttr.clearUpdateRanges();
  iceAttr.addUpdateRange(0, iceN * 3);
  iceAttr.needsUpdate = true;
}

// 遠空掠風隼剪影（1 InstancedMesh，6 隻 × 2 翼 = 12 實例）
// 改寫自 floor-041（michaelthwan, LICENSE-CODE）：左右雙翼實例繞翼根拍翅
let falconMesh = null;
let falconSpecs = [];
const falconDummy = new THREE.Object3D();
const falconPosTmp = new THREE.Vector3();
const falconFwdTmp = new THREE.Vector3();

function buildFalcons() {
  if (falconMesh) {
    scene.remove(falconMesh);
    falconMesh.geometry?.dispose();
    falconMesh = null;
  }
  falconSpecs = [];

  // 單翼三角面（翼長 1.4 m，翼展 2.8 m）＋半側細長菱形身體
  const verts = new Float32Array([
    0.0, 0.0,  0.14,  1.4, 0.0, -0.22,  0.0, 0.0, -0.36,
    0.0, 0.0,  0.55,  0.14, 0.0,  0.00,  0.0, 0.0, -0.55,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshBasicMaterial({
    color: 0x1c2229, side: THREE.DoubleSide, fog: true,
  });
  falconMesh = new THREE.InstancedMesh(geo, mat, 12);
  falconMesh.name = "TD3f_Falcons";
  falconMesh.castShadow = false;
  falconMesh.receiveShadow = false;
  falconMesh.frustumCulled = false;
  scene.add(falconMesh);

  // 群 1：棧道中段外側（R = 1150 m, y = 40 m）；群 2：懸橋外側（地圖 (0, -1300), y = 25 m）
  const braziers = ctx.runtime.zones?.walkway?.braziers || [];
  const midBz = braziers[Math.floor(braziers.length / 2)] || { x: -740, y: -740 };
  const dirLen = Math.hypot(midBz.x, -midBz.y) || 1.0;
  const f1x = (midBz.x / dirLen) * 1150.0;
  const f1z = (-midBz.y / dirLen) * 1150.0;
  const centers = [
    { x: f1x, y: 40.0, z: f1z },
    { x: 0.0, y: 25.0, z: 1300.0 },
  ];
  for (let fi = 0; fi < 2; fi++) {
    for (let bi = 0; bi < 3; bi++) {
      const idx = fi * 3 + bi;
      falconSpecs.push({
        cx: centers[fi].x,
        cy: centers[fi].y + (bi - 1) * 5.0,
        cz: centers[fi].z,
        radius: 120.0 + ((idx * 47) % 140),
        omega: 0.08 + ((idx * 13) % 40) * 0.001,
        angle: idx * 1.05,
        glideOffset: idx * 0.7,
      });
    }
  }
}

function updateFalcons(dt, w) {
  if (!falconMesh) buildFalcons();
  const tNow = cloudUniforms.uTime.value;

  // 找出預警音期間要俯衝的最近一隻
  let swoopIdx = -1;
  let swoopWeight = 0.0;
  if (w.falcon > 1.0) {
    let bestD2 = Infinity;
    for (let i = 0; i < falconSpecs.length; i++) {
      const f = falconSpecs[i];
      const ox = f.cx + Math.cos(f.angle) * f.radius;
      const oz = f.cz + Math.sin(f.angle) * f.radius;
      const d2 = (ox - camera.position.x) ** 2 + (oz - camera.position.z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; swoopIdx = i; }
    }
    const u = THREE.MathUtils.clamp((5.0 - w.falcon) / 4.0, 0.0, 1.0);
    swoopWeight = Math.sin(u * Math.PI);
  }

  camera.getWorldDirection(falconFwdTmp);
  const targetX = camera.position.x + falconFwdTmp.x * 25.0;
  const targetY = camera.position.y + 6.0;
  const targetZ = camera.position.z + falconFwdTmp.z * 25.0;

  for (let i = 0; i < falconSpecs.length; i++) {
    const f = falconSpecs[i];
    f.angle += f.omega * dt;
    let px = f.cx + Math.cos(f.angle) * f.radius;
    let py = f.cy + Math.sin(f.angle * 2.0) * 4.0;
    let pz = f.cz + Math.sin(f.angle) * f.radius;
    let yaw = -f.angle;

    if (i === swoopIdx && swoopWeight > 0.001) {
      px = THREE.MathUtils.lerp(px, targetX, swoopWeight);
      py = THREE.MathUtils.lerp(py, targetY, swoopWeight);
      pz = THREE.MathUtils.lerp(pz, targetZ, swoopWeight);
      if (f.prevX !== undefined) {
        const dxS = px - f.prevX;
        const dzS = pz - f.prevZ;
        if (dxS * dxS + dzS * dzS > 1e-6) yaw = Math.atan2(dxS, dzS);
      }
    } else {
      // 非俯衝時保持離玩家 >= 80 m
      const dx = px - camera.position.x;
      const dz = pz - camera.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 80.0 && dist > 1e-3) {
        px = camera.position.x + (dx / dist) * 80.0;
        pz = camera.position.z + (dz / dist) * 80.0;
      }
    }
    f.prevX = px;
    f.prevZ = pz;

    // 每 3 秒滑翔 1.5 秒（週期 4.5 s）
    const cycle = (tNow + f.glideOffset) % 4.5;
    const flap = (cycle < 3.0) ? (0.5 * Math.sin(tNow * 5.0 + i)) : 0.0;

    // 左翼與右翼（2 個實例）
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1.0 : -1.0;
      falconPosTmp.set(px, py, pz);
      falconDummy.position.copy(falconPosTmp);
      falconDummy.rotation.order = "YXZ";
      falconDummy.rotation.set(0, yaw, sign * flap);
      falconDummy.scale.set(sign, 1, 1);
      falconDummy.updateMatrix();
      falconMesh.setMatrixAt(i * 2 + side, falconDummy.matrix);
    }
  }
  falconDummy.rotation.order = "XYZ";
  falconMesh.instanceMatrix.needsUpdate = true;
}

// 主城與懸橋的人物剪影（程序化 6 draw calls，vertex shader 步態）
// 改寫自 floor-001 glb-rig-loader.js updatePose()（LICENSE-CODE / MIT）：雙峰髖部彈跳、膝蓋只往後彎、對側擺臂
let npcGroup = null;
let npcSpecs = [];
let npcMeshes = null;
let npcBodyStateAttr = null; // vec4(phase, move, poseType, heightScale) for 19-inst meshes
let npcLimbStateAttr = null; // vec4(phase, move, sideAndPose, heightScale) for 38-inst leg/arm meshes
let npcUniforms = {
  uNpcTime: { value: 0 },
  uWindDirX: { value: 0.92 },
  uWindDirZ: { value: 0.38 },
  uCloakAmp: { value: 0.08 },
};
const npcDummy = new THREE.Object3D();

function sampleNpcGroundY(x, z, fallback = 0.4) {
  if (!walkColliders || walkColliders.length === 0) return fallback;
  // 起點只比基準高度高 2 m：從 12 m 往下打會先打到鍛造坊門口上方的構件，NPC 會站到 10 m 上
  raycaster.set(new THREE.Vector3(x, fallback + 2.0, z), new THREE.Vector3(0, -1, 0));
  raycaster.far = 25.0;
  const hits = raycaster.intersectObjects(walkColliders, false);
  return hits.length > 0 ? hits[0].point.y : fallback;
}

function buildNPCs() {
  if (npcGroup) {
    scene.remove(npcGroup);
    npcGroup.traverse((o) => {
      if (o.isInstancedMesh) o.geometry?.dispose();
    });
    npcGroup = null;
  }
  npcSpecs = [];
  npcMeshes = null;

  // 改寫自 floor-041（michaelthwan, LICENSE-CODE）：固定種子 LCG 亂數產生器
  let seed = 80080;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 28 人配置：8 大道行人 + 4 碼頭（2 搬貨 + 2 站立） + 1 鍛造坊 + 1 星穹懸橋盡頭 + 14 餘燼亭室內大廳（固定站位六名＋一般客人八名）
  const addNpc = (cfg) => {
    const r = rand();
    const female = (cfg.gender != null) ? (cfg.gender === 'f') : (r < 0.5);
    const h = female ? 1.62 : 1.72;
    const gy = sampleNpcGroundY(cfg.x, cfg.z, cfg.fallbackY ?? 0.4);
    npcSpecs.push({
      x: cfg.x, y: gy, z: cfg.z,
      yaw: cfg.yaw ?? 0,
      baseYaw: cfg.yaw ?? 0,
      heightScale: h / 1.72,
      female,
      phase: rand() * Math.PI * 2,
      poseType: cfg.poseType ?? 0, // 0=normal, 1=warmHands, 2=carry
      walker: Boolean(cfg.walker),
      minZ: cfg.minZ ?? cfg.z,
      maxZ: cfg.maxZ ?? cfg.z,
      dir: cfg.dir ?? 1,
      speed: cfg.walker ? 1.25 : 0.0,
      turnRem: 0.0,
      cloakHex: [0x2a2f36, 0x3b3029, 0x45392c, 0x30363a][npcSpecs.length % 4],
      scarfHex: (npcSpecs.length % 2 === 0) ? 0x8a3a22 : 0xa0702a,
      hall: Boolean(cfg.hall),
      id: cfg.id ?? null,
    });
  };

  // 1. 主城大道兩側（x = ±5.5 m，map y = -1000..-460 -> z = 460..1000）8 人
  for (let i = 0; i < 8; i++) {
    const side = (i % 2 === 0) ? -5.5 : 5.5;
    const seg = Math.floor(i / 2);
    const z0 = 500 + seg * 125;
    const z1 = z0 + 90;
    const startZ = z0 + rand() * 70;
    const dir = (i % 4 < 2) ? 1 : -1;
    addNpc({
      x: side, z: startZ, yaw: dir > 0 ? 0 : Math.PI,
      walker: true, minZ: z0, maxZ: z1, dir,
    });
  }
  // 確保 H1（z ≈ 1012, x = -14）視角可見至少 4 人、其中 >= 1 人走路：前兩名放在南段 910..995
  npcSpecs[0].z = 965; npcSpecs[0].minZ = 920; npcSpecs[0].maxZ = 995;
  npcSpecs[0].y = sampleNpcGroundY(npcSpecs[0].x, npcSpecs[0].z, npcSpecs[0].y);
  npcSpecs[1].z = 945; npcSpecs[1].minZ = 910; npcSpecs[1].maxZ = 990;
  npcSpecs[1].y = sampleNpcGroundY(npcSpecs[1].x, npcSpecs[1].z, npcSpecs[1].y);

  // 2. （原餘燼亭頂棚下 5 人已移除；室內大廳 14 人排在最後。保留 10 次 rand() 讓其他 NPC 的身高／相位不變）
  for (let _i = 0; _i < 10; _i++) rand();

  // 3. 商隊貨運碼頭 4 人（讀 town_layout.blocks caravan-dock，2 人來回 6 m 搬貨，2 人站立）
  const dockBlocks = ctx.runtime.zones?.helios?.townLayout?.blocks || [];
  const dockBlk = dockBlocks.find((b) => /caravan-dock|dock|碼頭/i.test(`${b.id || ""} ${b.name_zh || ""}`));
  const dockCx = Number(dockBlk?.center?.x) || 155.0;
  const dockCz = -(Number(dockBlk?.center?.y) || -670.0);
  const dockHx = (Number(dockBlk?.size_m?.x) || 80.0) * 0.5;
  const dockHz = (Number(dockBlk?.size_m?.y) || 52.0) * 0.5;
  for (let i = 0; i < 2; i++) {
    const px = dockCx - dockHx - 3.5 - i * 2.2;
    const zBase = dockCz - 10.0 + i * 14.0;
    addNpc({
      x: px, z: zBase, yaw: 0,
      poseType: 2, walker: true, minZ: zBase - 3.0, maxZ: zBase + 3.0, dir: 1,
    });
  }
  addNpc({ x: dockCx - dockHx - 2.0, z: dockCz + dockHz + 3.0, yaw: 0.4, walker: false });
  addNpc({ x: dockCx - dockHx + 10.0, z: dockCz + dockHz + 3.5, yaw: -0.6, walker: false });

  // 4. 鍛造坊門口 1 人
  addNpc({ x: -41.5, z: 526.0, yaw: 1.2, walker: false });

  // 5. 星穹懸橋盡頭、名板旁（地圖 (1.2, -1214) -> (1.2, z=1214)）1 人，背對主城面向雲海
  addNpc({ x: 1.2, z: 1214.0, yaw: 0.0, walker: false });

  // 6. 餘燼亭室內大廳 14 人：6 名固定站位（座標不可改）＋ 8 名一般客人（poseType 1：兩手靠近爐火）
  for (const n of TD_HALL_NPCS.fixed) {
    addNpc({
      x: n.x, z: -n.my, yaw: n.yaw, hall: true, id: n.id,
      poseType: n.poseType ?? 0, walker: Boolean(n.walker),
      ...(n.walker ? { minZ: 821.5, maxZ: 826.0, dir: 1 } : {}),
    });
  }
  TD_HALL_NPCS.guests.forEach((g, gi) => {
    addNpc({
      x: g.x, z: -g.my, yaw: Math.atan2(40.0 - g.x, 840.0 - (-g.my)) + (gi >= 4 ? 0.0 : 0.0), hall: true, id: `guest${gi + 1}`,
      poseType: 1, walker: false,
    });
  });
  // 桌端客人面向桌子（不是面向爐）
  const guestFace = { guest5: 0.0, guest6: Math.PI, guest7: Math.PI, guest8: 0.0 };
  for (const sp of npcSpecs) if (sp.id && guestFace[sp.id] !== undefined) { sp.yaw = guestFace[sp.id]; sp.baseYaw = sp.yaw; }

  const N = npcSpecs.length;
  const bodyData = new Float32Array(N * 4);
  const limbData = new Float32Array(N * 2 * 4);
  for (let i = 0; i < N; i++) {
    const s = npcSpecs[i];
    bodyData[i * 4] = s.phase;
    bodyData[i * 4 + 1] = s.walker ? 1.0 : 0.0;
    bodyData[i * 4 + 2] = s.poseType;
    bodyData[i * 4 + 3] = s.heightScale;
    for (let side = 0; side < 2; side++) {
      const li = (i * 2 + side) * 4;
      limbData[li] = s.phase;
      limbData[li + 1] = s.walker ? 1.0 : 0.0;
      limbData[li + 2] = side + s.poseType * 4.0;
      limbData[li + 3] = s.heightScale;
    }
  }
  npcBodyStateAttr = new THREE.InstancedBufferAttribute(bodyData, 4);
  npcLimbStateAttr = new THREE.InstancedBufferAttribute(limbData, 4);
  if (window.__td) window.__td._npcSpecs = npcSpecs;

  // tdAttachLight 給的 program key 只有原始碼字串，mode／isLeg 是閉包變數分不出來，手和腳會共用同一個 program
  const tagNpcProgram = (mat, tag) => {
    const base = mat.customProgramCacheKey;
    mat.customProgramCacheKey = function () { return base.call(this) + "|" + tag; };
  };

  const attachNpcShader = (mat, mode) => {
    tdAttachLight(mat);
    tagNpcProgram(mat, "npc-" + mode);
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, rRef) => {
      if (prev) prev(shader, rRef);
      shader.uniforms.uNpcTime = npcUniforms.uNpcTime;
      shader.uniforms.uWindDirX = npcUniforms.uWindDirX;
      shader.uniforms.uWindDirZ = npcUniforms.uWindDirZ;
      shader.uniforms.uCloakAmp = npcUniforms.uCloakAmp;
      shader.vertexShader =
        `attribute vec4 ${mode === "limb" ? "aNpcLimb" : "aNpcBody"};\n` +
        `uniform float uNpcTime;\nuniform float uWindDirX;\nuniform float uWindDirZ;\nuniform float uCloakAmp;\n` +
        `varying float vNpcLocalY;\nvarying float vNpcScarf;\n` +
        shader.vertexShader;

      let vBlock = "";
      if (mode === "body" || mode === "cloak") {
        vBlock = `
          float phi = aNpcBody.x;
          float mv = aNpcBody.y;
          float H = aNpcBody.w;
          float hipY = (cos(2.0 * phi) * 0.018 - 0.012) * H * mv + sin(uNpcTime * 2.1 + float(gl_InstanceID)) * 0.008;
          transformed.y += hipY;
          vNpcLocalY = position.y;
          vNpcScarf = (position.y > 1.30) ? 1.0 : 0.0;
        `;
        if (mode === "cloak") {
          vBlock += `
            float hem = clamp((1.40 - position.y) / 0.90, 0.0, 1.0);
            vec4 wDirLocal = vec4(uWindDirX, 0.0, uWindDirZ, 0.0) * modelMatrix * instanceMatrix;
            vec2 wd = length(wDirLocal.xz) > 1e-4 ? normalize(wDirLocal.xz) : vec2(0.0, -1.0);
            float flutter = sin(uNpcTime * 5.0 + float(gl_InstanceID) * 1.3 + position.y * 3.0) * 0.35 + 1.0;
            transformed.xz += wd * (uCloakAmp * hem * hem * flutter);
          `;
        }
      } else if (mode === "limb") {
        vBlock = `
          float phi = aNpcLimb.x;
          float mv = aNpcLimb.y;
          float packed = aNpcLimb.z;
          float side = mod(packed, 2.0);
          float poseType = floor(packed / 4.0 + 0.5);
          float H = aNpcLimb.w;
          float hipY = (cos(2.0 * phi) * 0.018 - 0.012) * H * mv + sin(uNpcTime * 2.1 + float(gl_InstanceID)) * 0.008;
          vNpcLocalY = position.y;
          vNpcScarf = 0.0;
        `;
      }

      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + vBlock);
      shader.fragmentShader = "varying float vNpcLocalY;\nvarying float vNpcScarf;\n" + shader.fragmentShader;
    };
  };

  // 分別為腿與手臂建立專用 vertex shader（清楚且無分支誤差）
  const makeLimbMat = (isLeg, colorHex) => {
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.88, metalness: 0.02 });
    tdAttachLight(mat);
    tagNpcProgram(mat, isLeg ? "npc-leg" : "npc-arm");
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, rRef) => {
      if (prev) prev(shader, rRef);
      shader.uniforms.uNpcTime = npcUniforms.uNpcTime;
      shader.vertexShader =
        "attribute vec4 aNpcLimb;\nuniform float uNpcTime;\n" + shader.vertexShader;
      const pivotY = isLeg ? 0.86 : 1.40;
      const limbCode = isLeg ? `
        float phi = aNpcLimb.x + mod(aNpcLimb.z, 2.0) * 3.14159265;
        float mv = aNpcLimb.y;
        float H = aNpcLimb.w;
        float hipBounce = (cos(2.0 * aNpcLimb.x) * 0.018 - 0.012) * H * mv;
        float thighA = -0.42 * mv * sin(phi);
        float kneeA = max(0.0, cos(phi - 0.38)) * 0.62 * mv;
        vec3 p = transformed - vec3(0.0, ${pivotY.toFixed(2)}, 0.0);
        if (transformed.y < 0.43) {
          vec3 pk = p - vec3(0.0, -0.43, 0.0);
          float ck = cos(kneeA), sk = sin(kneeA);
          p = vec3(pk.x, pk.y * ck - pk.z * sk, pk.y * sk + pk.z * ck) + vec3(0.0, -0.43, 0.0);
        }
        float ct = cos(thighA), st = sin(thighA);
        transformed = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct) + vec3(0.0, ${pivotY.toFixed(2)} + hipBounce, 0.0);
      ` : `
        float phi = aNpcLimb.x + mod(aNpcLimb.z, 2.0) * 3.14159265;
        float mv = aNpcLimb.y;
        float poseType = floor(aNpcLimb.z / 4.0 + 0.5);
        float H = aNpcLimb.w;
        float hipBounce = (cos(2.0 * aNpcLimb.x) * 0.018 - 0.012) * H * mv + sin(uNpcTime * 2.1 + float(gl_InstanceID)) * 0.008;
        float armA = (poseType > 0.5) ? -0.60 : (0.42 * mv * sin(phi));
        vec3 p = transformed - vec3(0.0, ${pivotY.toFixed(2)}, 0.0);
        float ca = cos(armA), sa = sin(armA);
        transformed = vec3(p.x, p.y * ca - p.z * sa, p.y * sa + p.z * ca) + vec3(0.0, ${pivotY.toFixed(2)} + hipBounce, 0.0);
      `;
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + limbCode);
    };
    return mat;
  };

  npcGroup = new THREE.Group();
  npcGroup.name = "TD3i_NPCs";
  scene.add(npcGroup);

  const castSh = (state.cloudQuality === "high");

  // 1. 頭 (y = 1.602；頭高 0.236 m ＝ 7.29 頭身)
  const headGeo = new THREE.CapsuleGeometry(0.09, 0.056, 4, 8);
  headGeo.translate(0, 1.602, 0);
  headGeo.setAttribute("aNpcBody", npcBodyStateAttr);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.0 });
  attachNpcShader(headMat, "body");
  const headMesh = new THREE.InstancedMesh(headGeo, headMat, N);

  // 2. 軀幹（含圍巾）(y = 1.12)
  const torsoBodyGeo = new THREE.CylinderGeometry(0.19, 0.16, 0.58, 8, 2);
  torsoBodyGeo.translate(0, 1.11, 0);
  const neckGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.12, 8, 1);
  neckGeo.translate(0, 1.46, 0);
  const torsoGeo = mergeGeometries([torsoBodyGeo, neckGeo], false); // 軀幹＋頸部圍巾合成一個
  torsoGeo.setAttribute("aNpcBody", npcBodyStateAttr);
  const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02 });
  tdAttachLight(torsoMat);
  const prevTorso = torsoMat.onBeforeCompile;
  torsoMat.onBeforeCompile = (shader, rRef) => {
    if (prevTorso) prevTorso(shader, rRef);
    shader.uniforms.uNpcTime = npcUniforms.uNpcTime;
    shader.vertexShader =
      "attribute vec4 aNpcBody;\nuniform float uNpcTime;\nvarying float vScarfMask;\nvarying float vScarfMix;\n" + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      float phi = aNpcBody.x;
      float mv = aNpcBody.y;
      float H = aNpcBody.w;
      transformed.y += (cos(2.0 * phi) * 0.018 - 0.012) * H * mv + sin(uNpcTime * 2.1 + float(gl_InstanceID)) * 0.008;
      vScarfMask = smoothstep(1.30, 1.38, position.y);
      vScarfMix = mod(float(gl_InstanceID), 2.0);`
    );
    shader.fragmentShader = "varying float vScarfMask;\nvarying float vScarfMix;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      vec3 scarfCol = mix(vec3(0.54, 0.23, 0.13), vec3(0.63, 0.44, 0.16), vScarfMix);
      diffuseColor.rgb = mix(diffuseColor.rgb, scarfCol, vScarfMask);`
    );
  };
  const torsoMesh = new THREE.InstancedMesh(torsoGeo, torsoMat, N);

  // 3. 防寒斗篷（受風吹動）(y = 0.96)
  const cloakGeo = new THREE.CylinderGeometry(0.20, 0.34, 0.90, 8, 4, true);
  cloakGeo.translate(0, 0.95, 0);
  cloakGeo.setAttribute("aNpcBody", npcBodyStateAttr);
  const cloakMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
  attachNpcShader(cloakMat, "cloak");
  const cloakMesh = new THREE.InstancedMesh(cloakGeo, cloakMat, N);

  // 4. 背包 (y = 1.15, z = -0.22)
  const packGeo = new THREE.BoxGeometry(0.26, 0.36, 0.15);
  packGeo.translate(0, 1.15, -0.22);
  packGeo.setAttribute("aNpcBody", npcBodyStateAttr);
  const packMat = new THREE.MeshStandardMaterial({ color: 0x3b3126, roughness: 0.90, metalness: 0.04 });
  attachNpcShader(packMat, "body");
  const packMesh = new THREE.InstancedMesh(packGeo, packMat, N);

  // 5. 腿（38 實例：0..0.86 m）
  const legGeo = new THREE.CylinderGeometry(0.075, 0.055, 0.84, 6, 3);
  legGeo.translate(0, 0.43, 0);
  legGeo.setAttribute("aNpcLimb", npcLimbStateAttr);
  const legMat = makeLimbMat(true, 0x262a30);
  const legMesh = new THREE.InstancedMesh(legGeo, legMat, N * 2);

  // 6. 手臂（38 實例：0.82..1.40 m）
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.47, 3, 6);
  armGeo.translate(0, 1.11, 0);
  armGeo.setAttribute("aNpcLimb", npcLimbStateAttr);
  const armMat = makeLimbMat(false, 0x32383e);
  const armMesh = new THREE.InstancedMesh(armGeo, armMat, N * 2);

  const cTmp = new THREE.Color();
  for (const m of [headMesh, torsoMesh, cloakMesh, packMesh, legMesh, armMesh]) {
    m.castShadow = castSh;
    m.receiveShadow = true;
    m.frustumCulled = false;
    npcGroup.add(m);
  }

  for (let i = 0; i < N; i++) {
    const s = npcSpecs[i];
    headMesh.setColorAt(i, cTmp.setHex(0x9a7a62));
    torsoMesh.setColorAt(i, cTmp.setHex(s.cloakHex));
    cloakMesh.setColorAt(i, cTmp.setHex(s.cloakHex));
  }
  headMesh.instanceColor.needsUpdate = true;
  torsoMesh.instanceColor.needsUpdate = true;
  cloakMesh.instanceColor.needsUpdate = true;

  npcMeshes = { headMesh, torsoMesh, cloakMesh, packMesh, legMesh, armMesh };
  syncAllNpcMatrices();
}

function syncNpcInstanceMatrix(i) {
  const s = npcSpecs[i];
  const sc = s.heightScale;
  npcDummy.position.set(s.x, s.y, s.z);
  npcDummy.rotation.set(0, s.yaw, 0);
  npcDummy.scale.set(sc, sc, sc);
  npcDummy.updateMatrix();
  npcMeshes.headMesh.setMatrixAt(i, npcDummy.matrix);
  npcMeshes.torsoMesh.setMatrixAt(i, npcDummy.matrix);
  npcMeshes.cloakMesh.setMatrixAt(i, npcDummy.matrix);
  npcMeshes.packMesh.setMatrixAt(i, npcDummy.matrix);

  const cosY = Math.cos(s.yaw);
  const sinY = Math.sin(s.yaw);
  for (let side = 0; side < 2; side++) {
    const lx = (side === 0 ? -0.10 : 0.10) * sc;
    npcDummy.position.set(s.x + lx * cosY, s.y, s.z - lx * sinY);
    npcDummy.rotation.set(0, s.yaw, 0);
    npcDummy.scale.set(sc, sc, sc);
    npcDummy.updateMatrix();
    npcMeshes.legMesh.setMatrixAt(i * 2 + side, npcDummy.matrix);

    const ax = (side === 0 ? -0.24 : 0.24) * sc;
    npcDummy.position.set(s.x + ax * cosY, s.y, s.z - ax * sinY);
    npcDummy.updateMatrix();
    npcMeshes.armMesh.setMatrixAt(i * 2 + side, npcDummy.matrix);
  }
}

function syncAllNpcMatrices() {
  if (!npcMeshes) return;
  for (let i = 0; i < npcSpecs.length; i++) syncNpcInstanceMatrix(i);
  for (const m of Object.values(npcMeshes)) m.instanceMatrix.needsUpdate = true;
}

// 整組被距離裁剪關掉時不算走動，只累積時間；再出現時一次補算，走到的位置跟一直在算的一樣，不會瞬移
let npcSkipDt = 0;
function npcCatchUp(total) {
  for (let left = Math.min(total, 1800); left > 1e-6;) {
    const dt = Math.min(0.25, left);
    left -= dt;
    for (let i = 0; i < npcSpecs.length; i++) {
      const s = npcSpecs[i];
      if (!s.walker) continue;
      if (s.turnRem > 0.0) {
        s.turnRem = Math.max(0.0, s.turnRem - dt);
        const u = 1.0 - s.turnRem / 0.8;
        const fromYaw = s.dir > 0 ? Math.PI : 0.0;
        const toYaw = s.dir > 0 ? 0.0 : Math.PI;
        s.yaw = fromYaw + (toYaw - fromYaw) * u;
        continue;
      }
      s.z += s.dir * s.speed * dt;
      if (s.z >= s.maxZ) { s.z = s.maxZ; s.dir = -1; s.turnRem = 0.8; }
      else if (s.z <= s.minZ) { s.z = s.minZ; s.dir = 1; s.turnRem = 0.8; }
      s.phase = (s.phase + (Math.PI * 2.0 * s.speed / 1.40) * dt) % (Math.PI * 2.0);
    }
  }
}

function updateNPCs(dt, w) {
  if (!npcMeshes) buildNPCs();
  if (npcGroup && !npcGroup.visible) { npcSkipDt += dt; return; }
  if (npcSkipDt > 0) { const t = npcSkipDt; npcSkipDt = 0; npcCatchUp(t); }
  npcUniforms.uNpcTime.value = cloudUniforms.uTime.value;
  npcUniforms.uWindDirX.value = w.dirX;
  npcUniforms.uWindDirZ.value = w.dirZ;
  npcUniforms.uCloakAmp.value = (0.03 + 0.004 * w.speed) * (w.gust > 0.5 ? 2.0 : 1.0) * ((window.__td?.hallBlend ?? 0) > 0.5 ? 0.0 : 1.0); // 廳內有效風速 × 0

  const castSh = (state.cloudQuality === "high");
  if (npcMeshes.headMesh.castShadow !== castSh) {
    for (const m of Object.values(npcMeshes)) m.castShadow = castSh;
  }

  let dirtyMatrix = false;
  let dirtyAttr = false;
  const bodyArr = npcBodyStateAttr.array;
  const limbArr = npcLimbStateAttr.array;

  for (let i = 0; i < npcSpecs.length; i++) {
    const s = npcSpecs[i];
    const dxP = camera.position.x - s.x;
    const dzP = camera.position.z - s.z;
    const nearPlayer = (dxP * dxP + dzP * dzP) < 0.64; // 0.8 m 內

    if (nearPlayer) {
      const targetYaw = Math.atan2(dxP, dzP);
      if (Math.abs(targetYaw - s.yaw) > 0.01) {
        s.yaw = targetYaw;
        dirtyMatrix = true;
      }
      if (bodyArr[i * 4 + 1] !== 0.0) {
        bodyArr[i * 4 + 1] = 0.0;
        limbArr[(i * 2) * 4 + 1] = 0.0;
        limbArr[(i * 2 + 1) * 4 + 1] = 0.0;
        dirtyAttr = true;
      }
      if (dirtyMatrix) syncNpcInstanceMatrix(i);
      continue;
    }

    if (!s.walker) continue;

    if (s.turnRem > 0.0) {
      s.turnRem = Math.max(0.0, s.turnRem - dt);
      const u = 1.0 - s.turnRem / 0.8;
      const fromYaw = s.dir > 0 ? Math.PI : 0.0;
      const toYaw = s.dir > 0 ? 0.0 : Math.PI;
      s.yaw = fromYaw + (toYaw - fromYaw) * u;
      bodyArr[i * 4 + 1] = 0.0;
      limbArr[(i * 2) * 4 + 1] = 0.0;
      limbArr[(i * 2 + 1) * 4 + 1] = 0.0;
      syncNpcInstanceMatrix(i);
      dirtyMatrix = true;
      dirtyAttr = true;
      continue;
    }

    s.z += s.dir * s.speed * dt;
    if (s.z >= s.maxZ) {
      s.z = s.maxZ;
      s.dir = -1;
      s.turnRem = 0.8;
    } else if (s.z <= s.minZ) {
      s.z = s.minZ;
      s.dir = 1;
      s.turnRem = 0.8;
    }
    s.phase = (s.phase + (Math.PI * 2.0 * s.speed / 1.40) * dt) % (Math.PI * 2.0);
    bodyArr[i * 4] = s.phase;
    bodyArr[i * 4 + 1] = 1.0;
    limbArr[(i * 2) * 4] = s.phase;
    limbArr[(i * 2) * 4 + 1] = 1.0;
    limbArr[(i * 2 + 1) * 4] = s.phase;
    limbArr[(i * 2 + 1) * 4 + 1] = 1.0;
    syncNpcInstanceMatrix(i);
    dirtyMatrix = true;
    dirtyAttr = true;
  }

  if (dirtyMatrix) {
    for (const m of Object.values(npcMeshes)) m.instanceMatrix.needsUpdate = true;
  }
  if (dirtyAttr) {
    npcBodyStateAttr.needsUpdate = true;
    npcLimbStateAttr.needsUpdate = true;
  }
}

export { F80_FX_SKY, F80_FX_SKY_GLSL, TD_HALL_NPCS, buildMotionActors, f80FxSkyUpdate, updateMotion };
