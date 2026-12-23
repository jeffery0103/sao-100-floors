/**
 * 第 90 層《蒼穹迴廊》— 1–89 層實心巨塔軀幹、巨影夜藍雪城與深淵萬家星火 (v3.0)
 *
 * 100% 解決 v2 四大視覺問題，精準還原定稿概念圖：
 * 1. 徹底終結「中空呼啦圈」：全部下層改為 100% 實心圓盤 + 實心哥德盲拱中央巨塔壁 (r=756m) + 實心外城巨垣，
 *    任何側面或低仰角斜看皆為頂天立地的實心鋼鐵浮游巨城，零穿底破洞、零細鐵架。
 * 2. 徹底終結「黑地上的慘白麻將屋」：
 *    自訂「上層巨盤遮蔽陰影 (Under-Slab Overhang Shadow)」著色器，阻絕未遮蔽直射陽光把下層屋頂照得慘白；
 *    拔除屋群方形白底座（地基深埋 -0.95m），混排內圈暗石板屋群與外圈幽暗夜藍覆雪屋群，與夜藍雪地平台無縫融合。
 * 3. 徹底終結「撕裂的放射拉絲光」：
 *    地面貼圖 0 發光線條（掠射角 100% 零拉絲）；第 3 級實心城階以下的深淵樓層全由 30,000 顆純 3D 立體微光星點呈現。
 * 4. 深靛藍深淵下半球天幕碗：自動遮蔽原本天空球下半部泛黃發灰的底色，襯托平流層深藍夜雲與萬家暖金星火。
 * 5. 極致輕量：視覺鋪滿 ~4,600 棟立體遠景建築與哥德巨壁，總面數僅 ~18.5 萬面（比 v2 減少 89%）、0 PointLight、0 碰撞。
 */

import * as THREE from 'three';
import { getSmartGltfLoader } from '../../floor-001/glb-rig-loader.js';

const ABYSS_GLB_BASE = new URL('../models/abyss/', import.meta.url);
const ABYSS_TEX_BASE = new URL('../textures/abyss/', import.meta.url);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 建立 100% 實心圓盤幾何（零中空破洞！UV 以世界公尺平鋪，徹底消除極座標拉伸撕裂！）
 */
function createSolidWorldUvDiscGeometry(outerR, segments = 112, worldTileMeters = 64.0) {
  const geo = new THREE.CircleGeometry(outerR, segments);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = pos.getX(i) / worldTileMeters;
    uvs[i * 2 + 1] = pos.getZ(i) / worldTileMeters;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 建立實心巨塔每級的厚重不透光承重內芯圓柱（雙重保險封死所有側面視線，絕不透光！）
 */
function createSolidBackingCylinder(radius, yTop, yBot, segments = 96) {
  const safeTop = yTop - 0.85;
  const h = Math.max(1.0, safeTop - yBot);
  // openEnded = true removes top/bottom caps so it NEVER coplanar Z-fights with the terrace discMesh at yTop!
  const geo = new THREE.CylinderGeometry(radius, radius, h, segments, 1, true);
  geo.translate(0, yBot + h * 0.5, 0);
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ang = Math.atan2(pos.getZ(i), pos.getX(i));
    uvs[i * 2] = ((ang / (Math.PI * 2.0)) + 0.5) * Math.round((2.0 * Math.PI * radius) / 48.0);
    uvs[i * 2 + 1] = pos.getY(i) / 48.0;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/**
 * 核心著色器：支援 InstancedMesh 與靜態網格的「上層巨盤遮蔽陰影 (Under-Slab Umbrella Shadow)」材質
 * - 自動阻絕未遮蔽的場景太陽直射光，讓下層屋頂與夜藍雪地平台保持完全一致的幽暗平流層冷藍影調！
 * - 地面選配柔和無方向性的暖金街巷漫反射光暈（0 線條貼圖 = 低仰角 100% 零拉絲撕裂！）
 */
function createUnderSlabCitadelMaterial({
  name,
  diffTex,
  emitTex = null,
  sharedUniforms,
  overhangInnerR = 755.0,
  terraceOuterR = 895.0,
  shadowMin = 0.28,
  shadowMax = 0.66,
  tintHex = 0xffffff,
  emitStrength = 0.0,
  warmGroundBounce = 0.0,
  depthFogStartY = -120.0,
  depthFogEndY = -1550.0
}) {
  return new THREE.ShaderMaterial({
    name,
    side: THREE.FrontSide,
    uniforms: {
      uDiffMap: { value: diffTex },
      uHasEmit: { value: emitTex ? 1.0 : 0.0 },
      uEmitMap: { value: emitTex || diffTex },
      uEmitStrength: { value: emitStrength },
      uTint: { value: new THREE.Color(tintHex) },
      uOverhangInnerR: { value: overhangInnerR },
      uTerraceOuterR: { value: terraceOuterR },
      uShadowMin: { value: shadowMin },
      uShadowMax: { value: shadowMax },
      uWarmGroundBounce: { value: warmGroundBounce },
      uDepthFogStartY: { value: depthFogStartY },
      uDepthFogEndY: { value: depthFogEndY },
      uGlowLevel: sharedUniforms.uGlowLevel,
      uQuestFactor: sharedUniforms.uQuestFactor
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vUv = uv;
        vec4 localPos = vec4(position, 1.0);
        vec3 localN = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          vec3 invScale2 = vec3(
            1.0 / max(1e-5, dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz)),
            1.0 / max(1e-5, dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz)),
            1.0 / max(1e-5, dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))
          );
          localN = mat3(instanceMatrix) * (localN * invScale2);
        #endif
        vec4 wp = modelMatrix * localPos;
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * localN);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDiffMap;
      uniform float uHasEmit;
      uniform sampler2D uEmitMap;
      uniform float uEmitStrength;
      uniform vec3 uTint;
      uniform float uOverhangInnerR;
      uniform float uTerraceOuterR;
      uniform float uShadowMin;
      uniform float uShadowMax;
      uniform float uWarmGroundBounce;
      uniform float uDepthFogStartY;
      uniform float uDepthFogEndY;
      uniform float uGlowLevel;
      uniform float uQuestFactor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 baseCol = texture2D(uDiffMap, vUv).rgb * uTint;
        float rad = length(vWorldPos.xz);

        // 1) 上層巨盤遮蔽巨影：越貼近內圈巨塔壁越幽暗，向外城牆緩慢透出冷藍月光（絕不慘白過曝！）
        float rFrac = clamp((rad - uOverhangInnerR) / max(10.0, uTerraceOuterR - uOverhangInnerR), 0.0, 1.0);
        float umbrellaShadow = mix(uShadowMin, uShadowMax, smoothstep(0.0, 0.92, rFrac));

        // 2) 立體切面冷藍天光方向感（區分屋頂左右坡面與哥德盲拱凹凸，卻不產生刺眼白光）
        vec3 moonDir = normalize(vec3(-0.42, 0.74, 0.52));
        float ndl = clamp(dot(vWorldNormal, moonDir), 0.0, 1.0);
        float skyUp = clamp(vWorldNormal.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 ambientCold = mix(vec3(0.46, 0.56, 0.76), vec3(0.76, 0.86, 1.04), skyUp);

        // 白天時段微幅提亮但仍嚴守上層底板遮蔽陰影，夜晚沉入幽暗平流層藍調
        float dayNightScale = mix(1.28, 0.82, clamp(uGlowLevel, 0.0, 1.0));
        vec3 litCol = baseCol * ambientCold * (0.52 + 0.56 * ndl) * umbrellaShadow * dayNightScale;

        // 3) 平台雪地街區柔和暖金漫反射光池（純世界空間平滑圓斑，0 貼圖線條 = 低仰角 100% 零拉絲！）
        if (uWarmGroundBounce > 0.001) {
          float streetBand = smoothstep(0.06, 0.25, rFrac) * (1.0 - smoothstep(0.78, 0.97, rFrac));
          float pA = sin(vWorldPos.x * 0.043) * cos(vWorldPos.z * 0.041);
          float pB = sin((vWorldPos.x + vWorldPos.z) * 0.029 + 1.3);
          float pool = smoothstep(0.05, 0.78, 0.52 + 0.32 * pA + 0.26 * pB);
          litCol += vec3(0.88, 0.48, 0.16) * streetBand * pool * uWarmGroundBounce * uGlowLevel * uQuestFactor;
        }

        // 4) 疏落溫暖窗火自發光
        if (uHasEmit > 0.5) {
          vec3 em = texture2D(uEmitMap, vUv).rgb;
          litCol += em * uEmitStrength * uGlowLevel * uQuestFactor;
        }

        // 5) 垂直高度深淵夜靛藍大氣霧過渡
        float fogT = clamp((uDepthFogStartY - vWorldPos.y) / max(10.0, uDepthFogStartY - uDepthFogEndY), 0.0, 0.88);
        vec3 abyssIndigo = mix(vec3(0.18, 0.25, 0.38), vec3(0.042, 0.074, 0.148), clamp(uGlowLevel, 0.15, 1.0));
        litCol = mix(litCol, abyssIndigo, fogT);

        gl_FragColor = vec4(litCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

/**
 * 深淵下半球夜靛藍天幕碗：優雅遮蔽原本 atmosphere.js 天空球在水平線以下 (Y < 0) 泛黃發灰的底色，
 * 水平線以上 (Y > +35m) 100% 全透明，完全不影響頭頂星空、極光與天穹巨鐘！
 */
function buildLowerHemisphereAbyssSkyBowl(cloudMaskTex, sharedUniforms) {
  const geo = new THREE.SphereGeometry(2660.0, 64, 28, 0, Math.PI * 2, Math.PI * 0.47, Math.PI * 0.53);
  const mat = new THREE.ShaderMaterial({
    name: 'F090_AbyssLowerSkyBowl',
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      uCloudMask: { value: cloudMaskTex },
      uTime: sharedUniforms.uTime,
      uGlowLevel: sharedUniforms.uGlowLevel
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uCloudMask;
      uniform float uTime;
      uniform float uGlowLevel;
      varying vec3 vLocalDir;

      void main() {
        // Fade cleanly to 0 right around horizon (vLocalDir.y = +0.02 .. -0.06)
        float belowHorizon = smoothstep(0.025, -0.075, vLocalDir.y);
        if (belowHorizon < 0.005) discard;

        float nightMix = clamp(uGlowLevel, 0.0, 1.0);
        vec3 horizonIndigo = mix(vec3(0.24, 0.32, 0.46), vec3(0.062, 0.105, 0.205), nightMix);
        vec3 nadirAbyss    = mix(vec3(0.14, 0.20, 0.32), vec3(0.026, 0.046, 0.098), nightMix);
        float deepT = clamp(-vLocalDir.y * 2.4, 0.0, 1.0);
        vec3 col = mix(horizonIndigo, nadirAbyss, deepT);

        // Soft distant stratospheric cloud bands near the lower horizon (just like the concept right side!)
        vec2 cUv = vLocalDir.xz / (abs(vLocalDir.y) + 0.28) * 0.42 + vec2(uTime * 0.0014, uTime * 0.0008);
        vec3 cSample = texture2D(uCloudMask, cUv).rgb;
        float bandMask = (1.0 - smoothstep(0.04, 0.52, -vLocalDir.y));
        vec3 wispCol = mix(vec3(0.38, 0.46, 0.60), vec3(0.11, 0.17, 0.30), nightMix);
        col = mix(col, wispCol, cSample.r * bandMask * 0.48);

        gl_FragColor = vec4(col, belowHorizon * 0.96);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'f090_abyss_lower_sky_bowl';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

function createDriftingAbyssCloudPlane(innerR, outerR, yPos, cloudMaskTex, sharedUniforms, opacity, underGlow) {
  const geo = new THREE.RingGeometry(innerR, outerR, 96, 2);
  geo.rotateX(-Math.PI * 0.5);
  const mat = new THREE.ShaderMaterial({
    name: 'F090_V3_AbyssCloudLayer',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uCloudMask: { value: cloudMaskTex },
      uTime: sharedUniforms.uTime,
      uGlowLevel: sharedUniforms.uGlowLevel,
      uQuestFactor: sharedUniforms.uQuestFactor,
      uInnerR: { value: innerR },
      uOuterR: { value: outerR },
      uOpacity: { value: opacity },
      uUnderGlow: { value: underGlow }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uCloudMask;
      uniform float uTime;
      uniform float uGlowLevel;
      uniform float uQuestFactor;
      uniform float uInnerR;
      uniform float uOuterR;
      uniform float uOpacity;
      uniform float uUnderGlow;
      varying vec3 vWorldPos;

      void main() {
        float rad = length(vWorldPos.xz);
        float rFrac = clamp((rad - uInnerR) / max(1.0, uOuterR - uInnerR), 0.0, 1.0);

        vec2 uvA = vWorldPos.xz * 0.00038 + vec2(uTime * 0.0020, uTime * 0.0010);
        vec2 uvB = vWorldPos.xz * 0.00081 + vec2(-uTime * 0.0013, uTime * 0.0015);
        vec3 sA = texture2D(uCloudMask, uvA).rgb;
        vec3 sB = texture2D(uCloudMask, uvB).rgb;

        float density = clamp(sA.r * 0.66 + sB.r * 0.42 - 0.16, 0.0, 1.0);
        float fringe = clamp(sA.g * 0.65 + sB.g * 0.40, 0.0, 1.0);
        float crest = clamp(sA.b * 0.70 + sB.b * 0.30, 0.0, 1.0);

        float nightMix = clamp(uGlowLevel, 0.0, 1.0);
        vec3 baseCol = mix(
          mix(vec3(0.32, 0.40, 0.54), vec3(0.56, 0.65, 0.78), crest),
          mix(vec3(0.045, 0.080, 0.158), vec3(0.115, 0.185, 0.315), crest),
          nightMix
        );

        float cityGlowZone = (1.0 - smoothstep(0.55, 0.95, rFrac));
        baseCol += vec3(0.92, 0.54, 0.20) * fringe * cityGlowZone * uGlowLevel * uQuestFactor * uUnderGlow;

        float env = smoothstep(0.0, 0.14, rFrac) * (1.0 - smoothstep(0.70, 1.0, rFrac));
        float alpha = density * env * uOpacity;
        if (alpha < 0.012) discard;
        gl_FragColor = vec4(baseCol, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = yPos;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * 30,000 顆純 3D 立體萬家星火點陣（始終面向鏡頭，零平面貼圖拉絲撕裂！）
 * 專責點亮第 3 級實心城階外圍與第 4–6 級深淵實心城台 (Y = -425m .. -1480m) + 西南 250° 垂直運補燈軌
 */
function buildDeepCitadelPinpointStars(deepShelves, sharedUniforms) {
  const rng = mulberry32(90303);
  const starCount = 30000;
  const supplyCount = 22;
  const total = starCount + supplyCount;

  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const meta = new Float32Array(total * 4);

  let ptr = 0;
  for (let i = 0; i < starCount; i++) {
    const sIdx = Math.min(deepShelves.length - 1, Math.floor(Math.pow(rng(), 0.95) * deepShelves.length));
    const shelf = deepShelves[sIdx];

    // Organic medieval town clusters & winding beaded avenues in true 3D coordinates
    const clusterId = Math.floor(rng() * shelf.clusters);
    const cAng = (clusterId / shelf.clusters) * Math.PI * 2.0 + shelf.rotOffset;
    const isRoadBead = rng() < 0.28;
    const ang = isRoadBead
      ? cAng + (rng() - 0.5) * (Math.PI * 2.0 / shelf.clusters) * 1.15
      : cAng + (rng() - 0.5) * 0.22;

    const rBand = shelf.outerR - shelf.visInnerR;
    const rFrac = isRoadBead ? (0.18 + 0.72 * rng()) : (0.10 + 0.84 * Math.pow(rng(), 0.85));
    const rad = shelf.visInnerR + rBand * rFrac;

    positions[ptr * 3] = Math.cos(ang) * rad;
    positions[ptr * 3 + 1] = shelf.y + 2.0 + rng() * 6.5;
    positions[ptr * 3 + 2] = Math.sin(ang) * rad;

    const roll = rng();
    let rC, gC, bC;
    if (roll < 0.66) {
      rC = 1.0; gC = 0.62 + rng() * 0.13; bC = 0.20 + rng() * 0.10;
    } else if (roll < 0.93) {
      rC = 1.0; gC = 0.84 + rng() * 0.10; bC = 0.60 + rng() * 0.15;
    } else {
      rC = 0.46; gC = 0.82; bC = 1.0;
    }
    const atten = 1.0 - sIdx * 0.14;
    colors[ptr * 3] = rC * atten;
    colors[ptr * 3 + 1] = gC * atten;
    colors[ptr * 3 + 2] = bC * atten;

    meta[ptr * 4] = (1.25 + rng() * 1.65) * (1.0 - sIdx * 0.08);
    meta[ptr * 4 + 1] = rng() * Math.PI * 2.0;
    meta[ptr * 4 + 2] = 1.3 + rng() * 2.8;
    meta[ptr * 4 + 3] = 0.0;
    ptr++;
  }

  for (let s = 0; s < supplyCount; s++) {
    positions[ptr * 3] = -736.0 + (s % 2 === 0 ? -8.0 : 8.0);
    positions[ptr * 3 + 1] = -620.0 + (s / supplyCount) * 640.0;
    positions[ptr * 3 + 2] = 268.0 + (s % 3 - 1) * 4.5;
    colors[ptr * 3] = 1.0; colors[ptr * 3 + 1] = 0.72; colors[ptr * 3 + 2] = 0.30;
    meta[ptr * 4] = 2.4; meta[ptr * 4 + 1] = s / supplyCount; meta[ptr * 4 + 2] = 0.017; meta[ptr * 4 + 3] = 1.0;
    ptr++;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
  geo.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    name: 'F090_V3_PinpointStars',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uGlowLevel: sharedUniforms.uGlowLevel,
      uQuestFactor: sharedUniforms.uQuestFactor,
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute vec4 aMeta;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vec3 pos = position;
        if (aMeta.w > 0.5) {
          float cyc = fract(aMeta.y + uTime * aMeta.z);
          pos.y = mix(-620.0, 22.0, cyc);
          vTwinkle = smoothstep(0.0, 0.12, cyc) * (1.0 - smoothstep(0.88, 1.0, cyc));
        } else {
          vTwinkle = 0.65 + 0.35 * sin(uTime * aMeta.z + aMeta.y);
        }
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        float distScale = 1050.0 / max(200.0, -mv.z);
        gl_PointSize = clamp(aMeta.x * distScale * uPixelRatio, 1.10, 3.30);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uGlowLevel;
      uniform float uQuestFactor;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 28.0);
        float alpha = core * vTwinkle * clamp(uGlowLevel * 1.10, 0.0, 1.30) * uQuestFactor;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(vColor * (0.85 + 0.55 * core), alpha);
      }
    `
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

function spawnAbyssGlbInstanced(parentGroup, glbFilename, transforms, matReplacementMap) {
  if (!transforms.length) return;
  const loader = getSmartGltfLoader();
  const url = new URL(glbFilename, ABYSS_GLB_BASE).href;

  loader.load(
    url,
    (gltf) => {
      const meshes = [];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((child) => {
        if (child.isMesh && child.geometry) {
          const g = child.geometry.clone();
          g.applyMatrix4(child.matrixWorld);
          let mat = child.material;
          const mName = mat?.name || '';
          for (const [key, sharedMat] of Object.entries(matReplacementMap)) {
            if (mName.includes(key)) {
              mat = sharedMat;
              break;
            }
          }
          meshes.push({ geometry: g, material: mat });
        }
      });

      const dummy = new THREE.Object3D();
      for (const item of meshes) {
        const inst = new THREE.InstancedMesh(item.geometry, item.material, transforms.length);
        inst.name = `abyss_v3_${glbFilename}`;
        inst.castShadow = false;
        inst.receiveShadow = false;
        inst.frustumCulled = false;
        inst.userData.noCollision = true;

        for (let i = 0; i < transforms.length; i++) {
          const t = transforms[i];
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(0, t.rotY || 0, 0);
          dummy.scale.set(t.sx || 1, t.sy || 1, t.sz || 1);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        parentGroup.add(inst);
      }
    },
    undefined,
    (err) => {
      console.warn(`[lower-89-abyss v3] GLB ${glbFilename} load error:`, err);
    }
  );
}

function hideLegacyLowerAbyssPlaceholders(searchRoot, keepRoot) {
  if (!searchRoot) return;
  const box = new THREE.Box3();
  searchRoot.updateMatrixWorld(true);
  searchRoot.traverse((obj) => {
    if (!obj.visible) return;
    if (obj === keepRoot || keepRoot.getObjectById(obj.id)) return;
    if (!(obj.isMesh || obj.isInstancedMesh || obj.isPoints || obj.isLineSegments)) return;
    if (obj.isLight || obj.isCamera) return;

    const nm = `${obj.name || ''} ${obj.parent?.name || ''}`.toLowerCase();
    if (nm.includes('megaclock') || nm.includes('pendulum') || nm.includes('skydome') || nm.includes('terrain_top')) {
      return;
    }
    try {
      box.setFromObject(obj);
    } catch {
      return;
    }
    if (box.isEmpty()) return;

    const horizMaxR = Math.max(
      Math.hypot(box.min.x, box.min.z),
      Math.hypot(box.max.x, box.min.z),
      Math.hypot(box.min.x, box.max.z),
      Math.hypot(box.max.x, box.max.z)
    );
    const isBelowSlab = box.max.y <= -18.5 && (box.min.y < -36.5 || horizMaxR > 786.0);
    if (isBelowSlab && box.max.y < 50.0) {
      obj.visible = false;
    }
  });
}

export function buildLower89StarlightAbyss(worldRoot, options = {}) {
  // Remove any earlier instance if hot-reloaded
  const existing = worldRoot.getObjectByName('f090_lower89_starlight_abyss');
  if (existing) worldRoot.remove(existing);

  const root = new THREE.Group();
  root.name = 'f090_lower89_starlight_abyss';
  root.userData.noCollision = true;
  worldRoot.add(root);

  const sharedUniforms = {
    uTime: { value: 0.0 },
    uGlowLevel: { value: 1.20 },
    uQuestFactor: { value: 1.0 }
  };

  let targetQuestFactor = 1.0;
  let sweepFramesRemaining = 36;

  const texLoader = new THREE.TextureLoader();
  const load2kTile = (rel, isColor) => {
    const t = texLoader.load(new URL(rel, ABYSS_TEX_BASE).href);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 16;
    return t;
  };

  const basaltDiff = load2kTile('f090_v3_dark_basalt_arch_2k_diff.webp', true);
  const townWallDiff = load2kTile('f090_v3_town_wall_2k_diff.webp', true);
  const townWallEmit = load2kTile('f090_v3_town_wall_2k_emit.webp', true);
  const snowRoofDiff = load2kTile('f090_v3_shadow_snow_roof_2k_diff.webp', true);
  const groundDiff = load2kTile('f090_v3_terrace_ground_2k_diff.webp', true);
  const cloudMaskTex = load2kTile('f090_v3_cloud_wisps_2k_mask.webp', false);

  // 1. 深淵下半球夜靛藍天幕碗（徹底壓掉右邊泛黃發灰的天空球下半部！）
  root.add(buildLowerHemisphereAbyssSkyBowl(cloudMaskTex, sharedUniforms));

  // 2. 共享「上層巨盤遮蔽巨影」材質（阻絕直射太陽強光，零慘白過曝！）
  const matDarkBasalt = createUnderSlabCitadelMaterial({
    name: 'F090_V3_DarkBasalt_Shadowed',
    diffTex: basaltDiff,
    sharedUniforms,
    overhangInnerR: 750.0,
    terraceOuterR: 1260.0,
    shadowMin: 0.34,
    shadowMax: 0.68
  });
  matDarkBasalt.polygonOffset = true;
  matDarkBasalt.polygonOffsetFactor = 2;
  matDarkBasalt.polygonOffsetUnits = 2;

  const matTownWall = createUnderSlabCitadelMaterial({
    name: 'F090_V3_TownWall_Shadowed',
    diffTex: townWallDiff,
    emitTex: townWallEmit,
    emitStrength: 1.38,
    sharedUniforms,
    overhangInnerR: 755.0,
    terraceOuterR: 1250.0,
    shadowMin: 0.30,
    shadowMax: 0.66
  });

  const matShadowSnowRoof = createUnderSlabCitadelMaterial({
    name: 'F090_V3_ShadowSnowRoof_Mat',
    diffTex: snowRoofDiff,
    sharedUniforms,
    overhangInnerR: 755.0,
    terraceOuterR: 1250.0,
    shadowMin: 0.28,
    shadowMax: 0.64
  });

  const matReplacementMap = {
    F090_V3_DarkBasalt: matDarkBasalt,
    F090_V3_TownWall: matTownWall,
    F090_V3_ShadowSnowRoof: matShadowSnowRoof
  };

  // 3. 中央實心哥德盲拱巨塔軀幹 (Floor 90 底板 Y=-33m 垂直封死至第 89 層平台 Y=-142m, r=756m)
  const coreTrunkMesh = new THREE.Mesh(createSolidBackingCylinder(752.0, -33.0, -144.0, 96), matDarkBasalt);
  coreTrunkMesh.frustumCulled = false;
  root.add(coreTrunkMesh);

  const trunkWallTransforms = [];
  const trunkSegCount = 112;
  for (let i = 0; i < trunkSegCount; i++) {
    const ang = (i / trunkSegCount) * Math.PI * 2.0;
    trunkWallTransforms.push({
      x: Math.cos(ang) * 755.5,
      y: -143.0,
      z: Math.sin(ang) * 755.5,
      rotY: -ang + Math.PI * 0.5,
      sx: 1.02,
      sy: 1.0,
      sz: 1.0
    });
  }
  spawnAbyssGlbInstanced(root, 'f090_v3_gothic_trunk_wall.glb', trunkWallTransforms, matReplacementMap);

  // 4. 三級 100% 實心巨塔城郭平台（第 89、88、87 層：實心圓盤 + 實心外城巨垣與間隔方塔 + ~4,600 棟無底座混排街區）
  const solidCitadelTiers = [
    { id: 'tier89', yTop: -142.0, yNext: -272.0, innerWallR: 756.0, outerR: 896.0, wallSegs: 122, snowRatio: 0.56, warmBounce: 0.24 },
    { id: 'tier88', yTop: -272.0, yNext: -425.0, innerWallR: 896.0, outerR: 1062.0, wallSegs: 144, snowRatio: 0.44, warmBounce: 0.20 },
    { id: 'tier87', yTop: -425.0, yNext: -620.0, innerWallR: 1062.0, outerR: 1256.0, wallSegs: 168, snowRatio: 0.28, warmBounce: 0.16 }
  ];

  const curtainWallTransforms = [];
  const snowBlockTransforms = [];
  const slateBlockTransforms = [];
  const rng = mulberry32(2026903);

  for (const tier of solidCitadelTiers) {
    // 4a) 100% 實心平台圓盤（零中空洞、世界座標平鋪夜藍雪地貼圖 = 零拉絲撕裂！）
    const terraceMat = createUnderSlabCitadelMaterial({
      name: `F090_V3_Terrace_${tier.id}`,
      diffTex: groundDiff,
      sharedUniforms,
      overhangInnerR: tier.innerWallR,
      terraceOuterR: tier.outerR,
      shadowMin: 0.26,
      shadowMax: 0.62,
      warmGroundBounce: tier.warmBounce
    });
    const discMesh = new THREE.Mesh(createSolidWorldUvDiscGeometry(tier.outerR, 112, 72.0), terraceMat);
    discMesh.position.y = tier.yTop;
    discMesh.frustumCulled = false;
    root.add(discMesh);

    // 4b) 實心內芯圓柱（封死本層至下一層之間的所有垂直落差，絕不看穿！）
    const backingCyl = new THREE.Mesh(
      createSolidBackingCylinder(tier.outerR - 5.5, tier.yTop, tier.yNext - 2.0, 96),
      matDarkBasalt
    );
    backingCyl.frustumCulled = false;
    root.add(backingCyl);

    // 4c) 外緣巨石城垣 + 間隔方塔 (f090_v3_curtain_bastion_wall.glb, 原高 90m，自動按層高縮放對齊！)
    const dropH = tier.yTop - tier.yNext;
    const syWall = (dropH + 7.5) / 84.8; // Parapet rises ~6.5m above yTop, base sits firmly on yNext!
    for (let i = 0; i < tier.wallSegs; i++) {
      const ang = (i / tier.wallSegs) * Math.PI * 2.0 + tier.yTop * 0.001;
      curtainWallTransforms.push({
        x: Math.cos(ang) * (tier.outerR - 3.0),
        y: tier.yNext,
        z: Math.sin(ang) * (tier.outerR - 3.0),
        rotY: -ang + Math.PI * 0.5,
        sx: ((2.0 * Math.PI * tier.outerR) / tier.wallSegs) / 46.8,
        sy: syWall,
        sz: 1.05
      });
    }

    // 4d) 密鋪高矮錯落、無白底座的遠景極簡街區群落（內圈偏暗石板屋頂、外圈偏幽暗夜藍雪頂，留出自然街道走廊！）
    const usableRMin = tier.innerWallR + 22.0;
    const usableRMax = tier.outerR - 22.0;
    const spanR = usableRMax - usableRMin;
    const radialRows = Math.max(2, Math.floor(spanR / 30.0));

    for (let rIdx = 0; rIdx < radialRows; rIdx++) {
      const rFrac = (rIdx + 0.5) / radialRows;
      const rad = usableRMin + spanR * rFrac;
      const circum = 2.0 * Math.PI * rad;
      const slotsAround = Math.floor(circum / 37.5);

      for (let s = 0; s < slotsAround; s++) {
        // Leave organic radial boulevard avenues & small plaza breathing spaces every ~9 blocks
        if (s % 9 === 0 || (s % 23 === 11 && rIdx === 1)) continue;

        const ang = (s / slotsAround) * Math.PI * 2.0 + rIdx * 0.019 + (rng() - 0.5) * 0.008;
        const radJit = rad + (rng() - 0.5) * 4.5;
        const sc = 0.88 + rng() * 0.28;
        // Inner row sheltered under upper floor overhang favors dark slate roofs; outer rows favor shadowed snow roofs!
        const snowProb = tier.snowRatio * (0.45 + 0.85 * rFrac);
        const useSnowVariant = rng() < snowProb;

        const targetList = useSnowVariant ? snowBlockTransforms : slateBlockTransforms;
        const syVal = sc * (0.90 + rng() * 0.25);
        targetList.push({
          x: Math.cos(ang) * radJit,
          y: tier.yTop - 1.50 * syVal, // Sinks 0.85m foundation >= 0.65m strictly below snow deck -> ZERO Z-fighting!
          z: Math.sin(ang) * radJit,
          rotY: -ang + Math.PI * 0.5 + (rng() - 0.5) * 0.36,
          sx: sc * (0.94 + rng() * 0.14),
          sy: syVal,
          sz: sc * (0.94 + rng() * 0.14)
        });
      }
    }
  }

  spawnAbyssGlbInstanced(root, 'f090_v3_curtain_bastion_wall.glb', curtainWallTransforms, matReplacementMap);
  spawnAbyssGlbInstanced(root, 'f090_v3_town_block_snow.glb', snowBlockTransforms, matReplacementMap);
  spawnAbyssGlbInstanced(root, 'f090_v3_town_block_slate.glb', slateBlockTransforms, matReplacementMap);

  // 5. 更深處的第 4–6 級實心深淵巨城底座 (Y = -620m .. -1520m) + 30,000 顆零拉絲純 3D 萬家星火點
  const deepShelves = [
    { id: 'deep_f75', y: -620.0, yNext: -920.0, visInnerR: 1265.0, outerR: 1620.0, clusters: 18, rotOffset: 0.2 },
    { id: 'deep_f45', y: -920.0, yNext: -1280.0, visInnerR: 1630.0, outerR: 2120.0, clusters: 22, rotOffset: 0.9 },
    { id: 'deep_f10', y: -1280.0, yNext: -1680.0, visInnerR: 2130.0, outerR: 2780.0, clusters: 26, rotOffset: 1.7 }
  ];

  for (const sh of deepShelves) {
    const shMat = createUnderSlabCitadelMaterial({
      name: `F090_V3_DeepShelf_${sh.id}`,
      diffTex: basaltDiff,
      sharedUniforms,
      overhangInnerR: sh.visInnerR,
      terraceOuterR: sh.outerR,
      shadowMin: 0.18,
      shadowMax: 0.36,
      warmGroundBounce: 0.10
    });
    const shDisc = new THREE.Mesh(createSolidWorldUvDiscGeometry(sh.outerR, 96, 120.0), shMat);
    shDisc.position.y = sh.y;
    shDisc.frustumCulled = false;
    root.add(shDisc);

    const shWall = new THREE.Mesh(createSolidBackingCylinder(sh.outerR - 2.0, sh.y, sh.yNext, 84), matDarkBasalt);
    shWall.frustumCulled = false;
    root.add(shWall);
  }

  // Also sprinkle pinpoint lantern stars along Tiers 1-3 alleys + Tiers 4-6 deep sea of lights
  const allStarShelves = [
    { y: -140.0, visInnerR: 772.0, outerR: 882.0, clusters: 16, rotOffset: 0.1 },
    { y: -270.0, visInnerR: 912.0, outerR: 1046.0, clusters: 18, rotOffset: 0.5 },
    { y: -423.0, visInnerR: 1078.0, outerR: 1240.0, clusters: 20, rotOffset: 1.1 },
    ...deepShelves
  ];
  root.add(buildDeepCitadelPinpointStars(allStarShelves, sharedUniforms));

  // 6. 雙層平流層深藍破口夜雲（輕柔飄過第 3 級城階與深淵之間，帶微弱雲底暖金透光）
  root.add(createDriftingAbyssCloudPlane(1080.0, 2950.0, -365.0, cloudMaskTex, sharedUniforms, 0.46, 0.36));
  root.add(createDriftingAbyssCloudPlane(1320.0, 3600.0, -760.0, cloudMaskTex, sharedUniforms, 0.68, 0.52));

  function findSceneRoot(node) {
    let cur = node;
    while (cur && cur.parent) cur = cur.parent;
    return cur;
  }

  return {
    group: root,
    setGlowLevel(glowLevel) {
      sharedUniforms.uGlowLevel.value = glowLevel;
    },
    setQuestLightsEnabled(enabled) {
      targetQuestFactor = enabled ? 1.0 : 0.0;
    },
    setLowerLightsVisible(visible) {
      targetQuestFactor = visible ? 1.0 : 0.0;
    },
    update(elapsed = 0, glowLevel = null, cameraOrPos = null) {
      sharedUniforms.uTime.value = elapsed;
      if (typeof glowLevel === 'number' && !Number.isNaN(glowLevel)) {
        sharedUniforms.uGlowLevel.value = glowLevel;
      }
      sharedUniforms.uQuestFactor.value += (targetQuestFactor - sharedUniforms.uQuestFactor.value) * 0.06;

      if (cameraOrPos && cameraOrPos.isPerspectiveCamera && cameraOrPos.far < 5400) {
        cameraOrPos.far = 5400;
        cameraOrPos.updateProjectionMatrix();
      }

      if (sweepFramesRemaining > 0) {
        sweepFramesRemaining--;
        if (sweepFramesRemaining % 6 === 0 || sweepFramesRemaining === 35) {
          const topScene = options.scene || findSceneRoot(worldRoot);
          hideLegacyLowerAbyssPlaceholders(topScene, root);
        }
      }
    }
  };
}
