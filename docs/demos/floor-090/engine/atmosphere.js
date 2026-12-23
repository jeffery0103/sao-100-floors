/**
 * 第 90 層《蒼穹迴廊》— 平流層星海極光、近崖階梯下層城郭與濃密立體雲海系統 (Pass 2)
 *
 * 核心視覺升級（對齊補充圖 3 / 圖 4 與圖 5）：
 * 1. 徹底消除圓盤下方像「深藍大海」的空洞底色：採用雙層 FBM 立體平流層雲海 Shader（底層 100% 不透明濃雲海綿延至天際，
 *    上層半透明雲霧在近崖處撕開自然雲隙，並於雲層薄處透出 1–89 層暖琥珀次表面萬家燈火散射暈）。
 * 2. 近崖向外凸（Convex）一層一層遞降的下層石砌城郭堡壘台階（Y = -14m -> -32m -> -52m -> -74m）：
 *    緊貼第 90 層懸崖下方延伸出連體石牆台階、防禦圓塔角樓與成簇暖燈斜頂小屋剪影（InstancedMesh 合批僅 4 Draw Calls），
 *    站在正南觀景台或鳥瞰俯視即可看見順著崖壁層層往下沒入翻湧白雲的壯闊下層山城！
 */

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { METRICS, PALETTE, TIME_PHASES } from '../config/world-data.js';

export function createAtmosphereSystem(scene, renderer) {
  const root = new THREE.Group();
  root.name = 'f090_atmosphere_root';
  scene.add(root);

  scene.background = new THREE.Color(TIME_PHASES.evening.fogColor);
  scene.fog = new THREE.FogExp2(TIME_PHASES.evening.fogColor, TIME_PHASES.evening.fogDensity);

  // 1. 主方向光與半球環境光
  const hemiLight = new THREE.HemisphereLight(
    TIME_PHASES.evening.hemiSky,
    TIME_PHASES.evening.hemiGround,
    TIME_PHASES.evening.hemiIntensity
  );
  root.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    TIME_PHASES.evening.sunColor,
    TIME_PHASES.evening.sunIntensity
  );
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const shadowExtent = 135;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.camera.near = 8;
  sunLight.shadow.camera.far = 460;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.038;
  root.add(sunLight);
  root.add(sunLight.target);

  const sunDirVec = new THREE.Vector3(...TIME_PHASES.evening.sunDir).normalize();

  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    new RGBELoader().load(
      '../floor-001/textures/pbr/aincrad_sky_1k.hdr',
      (hdrTex) => {
        const envRT = pmrem.fromEquirectangular(hdrTex);
        scene.environment = envRT.texture;
        if ('environmentIntensity' in scene) {
          scene.environmentIntensity = 0.42;
        }
        hdrTex.dispose();
        pmrem.dispose();
      },
      undefined,
      () => pmrem.dispose()
    );
  } catch {}

  // 2. 平流層星海與極光穹頂（下半球直接過渡為高空雲海霧色，杜絕深藍海底感）
  const skyUniforms = {
    uZenith: { value: new THREE.Color(TIME_PHASES.evening.skyZenith) },
    uHorizon: { value: new THREE.Color(TIME_PHASES.evening.skyHorizon) },
    uCloudBase: { value: new THREE.Color(TIME_PHASES.evening.cloudLight) },
    uGlow: { value: new THREE.Color(TIME_PHASES.evening.skyGlow) },
    uSunDir: { value: sunDirVec.clone() },
    uAurora: { value: TIME_PHASES.evening.auroraStrength },
    uTime: { value: 0 }
  };

  const skyGeo = new THREE.SphereGeometry(METRICS.skyDomeRadiusM, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uCloudBase;
      uniform vec3 uGlow;
      uniform vec3 uSunDir;
      uniform float uAurora;
      uniform float uTime;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        float hFactor = pow(1.0 - up, 2.5);
        vec3 col = mix(uZenith, uHorizon, hFactor);

        // 地平線以下平滑過渡至雲海灰藍霧色（不露出深藍底色）
        if (d.y < 0.0) {
          col = mix(uHorizon, uCloudBase * 0.62, clamp(-d.y * 5.0, 0.0, 1.0));
        }

        float sunAmt = max(0.0, dot(d, normalize(uSunDir)));
        col += uGlow * pow(sunAmt, 5.0) * 0.42 + uGlow * exp(-abs(d.y) * 9.0) * 0.22;

        // 真圓形高海拔柔光微星（雙尺度球面 Voronoi 圓點，徹底消除方塊像素點！）
        if (d.y > 0.01 && uAurora > 0.04) {
          float starVis = smoothstep(0.02, 0.30, d.y) * clamp(uAurora * 1.45, 0.30, 1.0);
          for (int layer = 0; layer < 2; layer++) {
            float freq = layer == 0 ? 210.0 : 380.0;
            vec3 p = d * freq;
            vec3 cell = floor(p);
            vec3 f = fract(p) - 0.5;
            float s = hash31(cell + float(layer) * 37.1);
            if (s > (layer == 0 ? 0.978 : 0.986)) {
              vec3 jitter = vec3(
                hash31(cell + 11.7) - 0.5,
                hash31(cell + 23.3) - 0.5,
                hash31(cell + 41.9) - 0.5
              ) * 0.58;
              float dist = length(f - jitter);
              float core = smoothstep(0.24, 0.02, dist);
              float halo = smoothstep(0.46, 0.05, dist) * 0.28;
              float twinkle = 0.68 + 0.32 * sin(uTime * (1.4 + fract(s * 91.0) * 1.6) + s * 620.0);
              vec3 sCol = mix(vec3(0.76, 0.87, 1.0), vec3(1.0, 0.92, 0.80), fract(s * 313.7));
              float bright = (layer == 0 ? 1.35 : 0.85) * (0.55 + fract(s * 57.3) * 0.75);
              col += sCol * (core + halo) * twinkle * starVis * bright;
            }
          }
        }

        if (d.y > 0.02 && uAurora > 0.02) {
          vec2 ap = d.xz / (d.y + 0.28);
          float w1 = sin(ap.x * 2.3 + uTime * 0.14 + sin(ap.y * 1.9 - uTime * 0.09) * 1.6);
          float w2 = sin(ap.x * 4.7 - uTime * 0.21 + ap.y * 2.6);
          float curtain = smoothstep(0.35, 0.98, w1 * 0.65 + w2 * 0.35);
          float vertFade = smoothstep(0.03, 0.22, d.y) * (1.0 - smoothstep(0.42, 0.85, d.y));
          vec3 auroraCol = mix(vec3(0.30, 0.82, 0.78), vec3(0.54, 0.40, 0.86), 0.5 + 0.5 * sin(ap.x * 1.4));
          col += auroraCol * curtain * vertFade * uAurora * 0.48;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  root.add(skyDome);

  // =========================================================================
  // 3. 近崖一層一層向外凸遞降的下層石砌城郭台階（對照補充圖 3 views/01.jpg & aerial.jpg）
  // =========================================================================
  const lowerBastionGroup = new THREE.Group();
  lowerBastionGroup.name = 'f090_stepped_lower_floors_bastion';
  root.add(lowerBastionGroup);

  const lowerStoneMat = new THREE.MeshStandardMaterial({
    color: 0x454d5d,
    roughness: 0.88,
    metalness: 0.14
  });
  const lowerRoofMat = new THREE.MeshStandardMaterial({
    color: 0x313846,
    roughness: 0.84,
    metalness: 0.16
  });
  const lowerWindowMat = new THREE.MeshBasicMaterial({
    color: 0xa46832
  });

  // 柔焦徑向暖光暈貼圖（供下層 89 層萬家燈海柔和星光光暈使用，消除死黃硬方塊感）
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 64;
  haloCanvas.height = 64;
  const hctx = haloCanvas.getContext('2d');
  const hgrad = hctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  hgrad.addColorStop(0.0, 'rgba(255, 224, 168, 1.0)');
  hgrad.addColorStop(0.28, 'rgba(244, 158, 72, 0.72)');
  hgrad.addColorStop(0.62, 'rgba(218, 108, 36, 0.24)');
  hgrad.addColorStop(1.0, 'rgba(180, 72, 18, 0.0)');
  hctx.fillStyle = hgrad;
  hctx.fillRect(0, 0, 64, 64);
  const lowerHaloTex = new THREE.CanvasTexture(haloCanvas);
  lowerHaloTex.colorSpace = THREE.SRGBColorSpace;

  // 緊接在 Y=-35m 岩鐵底盤下方與外圍，壓低 14m 柔和退入雲霧，避免橘窗方塊貼近觀景台！
  const cliffSteps = [
    { topY: -40, h: 22, rInner: 766, rOuter: 804, houseClusters: 54, towers: 18 },
    { topY: -58, h: 22, rInner: 796, rOuter: 842, houseClusters: 64, towers: 22 },
    { topY: -78, h: 24, rInner: 834, rOuter: 888, houseClusters: 72, towers: 24 },
    { topY: -100, h: 28, rInner: 880, rOuter: 944, houseClusters: 80, towers: 26 }
  ];

  const towerTransforms = [];
  const houseTransforms = [];
  const roofTransforms = [];
  const winTransforms = [];
  const dummy = new THREE.Object3D();

  let seed = 89090;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (const step of cliffSteps) {
    // 連續外凸階梯堡壘環台（連體實心石城台階，絕不懸空斷裂！）
    const ringGeo = new THREE.CylinderGeometry(step.rOuter, step.rOuter + 8, step.h, 112);
    const ringMesh = new THREE.Mesh(ringGeo, lowerStoneMat);
    ringMesh.position.y = step.topY - step.h * 0.5;
    ringMesh.receiveShadow = true;
    ringMesh.matrixAutoUpdate = false;
    ringMesh.updateMatrix();
    lowerBastionGroup.add(ringMesh);

    // 凸出懸崖邊緣的圓柱防禦角樓塔台與斜坡城牆墩（對齊補充圖 3 右下角石砌圓塔與階梯台！）
    for (let ti = 0; ti < step.towers; ti++) {
      const ang = (ti / step.towers) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const tr = step.rOuter - 1.5;
      const th = step.h + 5.5 + rand() * 5.0;
      dummy.position.set(Math.cos(ang) * tr, step.topY - step.h + th * 0.5, Math.sin(ang) * tr);
      dummy.rotation.set(0, -ang, 0);
      dummy.scale.set(6.5 + rand() * 3.0, th, 6.5 + rand() * 3.0);
      dummy.updateMatrix();
      towerTransforms.push(dummy.matrix.clone());
    }

    // 緊簇在每一階石砌露台上的低矮斜頂山城屋群與暖琥珀小窗燈
    for (let hi = 0; hi < step.houseClusters; hi++) {
      const baseAng = (hi / step.houseClusters) * Math.PI * 2 + (rand() - 0.5) * 0.05;
      const subCount = 2 + Math.floor(rand() * 3);
      for (let s = 0; s < subCount; s++) {
        const ang = baseAng + (s - 1) * 0.011;
        const hr = step.rInner + 10 + rand() * (step.rOuter - step.rInner - 15);
        const hw = 7.0 + rand() * 5.0;
        const hd = 6.5 + rand() * 4.5;
        const hh = 5.5 + rand() * 4.2;

        const px = Math.cos(ang) * hr;
        const pz = Math.sin(ang) * hr;
        const yaw = -ang + (rand() - 0.5) * 0.4;

        dummy.position.set(px, step.topY + hh * 0.5 - 0.5, pz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(hw, hh, hd);
        dummy.updateMatrix();
        houseTransforms.push(dummy.matrix.clone());

        dummy.position.set(px, step.topY + hh + 1.6, pz);
        dummy.scale.set(hw * 1.08, 3.6, hd * 1.08);
        dummy.updateMatrix();
        roofTransforms.push(dummy.matrix.clone());

        dummy.position.set(px, step.topY + hh * 0.52, pz);
        dummy.scale.set(hw * 0.36, 1.3, hd * 1.04);
        dummy.updateMatrix();
        winTransforms.push(dummy.matrix.clone());
      }
    }
  }

  const towerGeo = new THREE.CylinderGeometry(0.5, 0.55, 1, 10);
  const towerInst = new THREE.InstancedMesh(towerGeo, lowerStoneMat, towerTransforms.length);
  towerTransforms.forEach((m, i) => towerInst.setMatrixAt(i, m));

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const lowerHouseInst = new THREE.InstancedMesh(boxGeo, lowerStoneMat, houseTransforms.length);
  houseTransforms.forEach((m, i) => lowerHouseInst.setMatrixAt(i, m));

  const pyrGeo = new THREE.ConeGeometry(0.74, 1, 4);
  pyrGeo.rotateY(Math.PI * 0.25);
  const lowerRoofInst = new THREE.InstancedMesh(pyrGeo, lowerRoofMat, roofTransforms.length);
  roofTransforms.forEach((m, i) => lowerRoofInst.setMatrixAt(i, m));

  const lowerWinInst = new THREE.InstancedMesh(boxGeo, lowerWindowMat, winTransforms.length);
  winTransforms.forEach((m, i) => lowerWinInst.setMatrixAt(i, m));

  for (const inst of [towerInst, lowerHouseInst, lowerRoofInst, lowerWinInst]) {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    lowerBastionGroup.add(inst);
  }

  // 下層 1–89 層多色溫柔和萬家燈火光暈點陣（1 Draw Call，讓遠看與觀景長廊俯視如寶石火海！）
  const lowerGlowPos = [];
  const lowerGlowCol = [];
  const lowerGlowSize = [];
  const lowerGlowPhase = [];
  const warmPalette = [
    new THREE.Color(0xffb45c),
    new THREE.Color(0xf08c3a),
    new THREE.Color(0xffcf88),
    new THREE.Color(0xdc6f2b)
  ];
  for (const step of cliffSteps) {
    const count = step.houseClusters * 3;
    for (let gi = 0; gi < count; gi++) {
      const ang = (gi / count) * Math.PI * 2 + (rand() - 0.5) * 0.06;
      const gr = step.rInner + 8 + rand() * (step.rOuter - step.rInner + 14);
      const gy = step.topY + 2.5 + rand() * 8.5;
      lowerGlowPos.push(Math.cos(ang) * gr, gy, Math.sin(ang) * gr);
      const c = warmPalette[Math.floor(rand() * warmPalette.length)];
      lowerGlowCol.push(c.r, c.g, c.b);
      lowerGlowSize.push(14.0 + rand() * 20.0);
      lowerGlowPhase.push(rand() * Math.PI * 2);
    }
  }
  const lowerGlowGeo = new THREE.BufferGeometry();
  lowerGlowGeo.setAttribute('position', new THREE.Float32BufferAttribute(lowerGlowPos, 3));
  lowerGlowGeo.setAttribute('color', new THREE.Float32BufferAttribute(lowerGlowCol, 3));
  lowerGlowGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(lowerGlowSize, 1));
  lowerGlowGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(lowerGlowPhase, 1));

  const lowerGlowUniforms = {
    uTime: { value: 0 },
    uStrength: { value: 1.0 },
    uMap: { value: lowerHaloTex }
  };
  const lowerGlowMat = new THREE.ShaderMaterial({
    uniforms: lowerGlowUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      varying vec3 vColor;
      varying float vPulse;
      void main() {
        vColor = color;
        vPulse = 0.78 + 0.22 * sin(uTime * 1.45 + aPhase);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp(aSize * (520.0 / max(40.0, -mvPos.z)), 2.5, 42.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uStrength;
      varying vec3 vColor;
      varying float vPulse;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * vPulse * uStrength * 0.42;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor * tex.rgb, a);
      }
    `
  });
  const lowerGlowPoints = new THREE.Points(lowerGlowGeo, lowerGlowMat);
  lowerGlowPoints.frustumCulled = false;
  lowerBastionGroup.add(lowerGlowPoints);

  // =========================================================================
  // 4. 濃密立體平流層雲海 Shader（徹底封死深藍假海面 + 近崖雲霧裂隙與萬家燈火透雲暖暈）
  // =========================================================================
  const cloudUniforms = {
    uTime: { value: 0 },
    uCloudLight: { value: new THREE.Color(TIME_PHASES.evening.cloudLight) },
    uCloudShadow: { value: new THREE.Color(TIME_PHASES.evening.cloudShadow) },
    uFogColor: { value: new THREE.Color(TIME_PHASES.evening.fogColor) },
    uLanternStrength: { value: 1.0 }
  };

  const cloudShaderChunk = /* glsl */ `
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float valueNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float cloudFbm(vec2 p) {
      float v = 0.0;
      float amp = 0.52;
      mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
      for (int i = 0; i < 5; i++) {
        v += amp * valueNoise(p);
        p = rot * p * 2.04;
        amp *= 0.5;
      }
      return v;
    }
  `;

  // (A) 底层 100% 不透明無盡平流層厚雲海面 (Y = -92m，直徑 8400m，徹底取代原本深藍底色！)
  const solidCloudGeo = new THREE.CircleGeometry(4200, 96);
  solidCloudGeo.rotateX(-Math.PI * 0.5);
  const solidCloudMat = new THREE.ShaderMaterial({
    uniforms: cloudUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uCloudLight;
      uniform vec3 uCloudShadow;
      uniform vec3 uFogColor;
      uniform float uLanternStrength;
      ${cloudShaderChunk}

      void main() {
        vec2 uv = vWorldPos.xz * 0.0022;
        vec2 drift = vec2(uTime * 0.012, uTime * 0.009);
        float n1 = cloudFbm(uv + drift);
        float n2 = cloudFbm(uv * 2.4 - drift * 1.4 + vec2(n1 * 0.65));
        float billow = smoothstep(0.24, 0.84, n1 * 0.65 + n2 * 0.35);

        // 雲峰受月光／暮光斜射亮面與雲谷立體暗部
        float ridge = cloudFbm(uv + drift + vec2(0.04, -0.03)) - n1;
        vec3 col = mix(uCloudShadow, uCloudLight, billow);
        col += uCloudLight * clamp(ridge * 1.9, -0.18, 0.32);

        // 在正圓錐下層城郭範圍 (r = 820m ~ 1550m) 的雲谷薄縫中，透出 1–89 層萬家燈火溫暖散射光暈！
        float r = length(vWorldPos.xz);
        float coneBand = smoothstep(760.0, 880.0, r) * (1.0 - smoothstep(1150.0, 1750.0, r));
        float cloudThin = 1.0 - billow;
        float cityClusters = smoothstep(0.46, 0.82, valueNoise(vWorldPos.xz * 0.016));
        vec3 warmSubsurface = vec3(0.96, 0.62, 0.26) * coneBand * cloudThin * cityClusters * 0.68 * uLanternStrength;
        col += warmSubsurface;

        // 遠景平滑融入平流層地平線霧色（消除硬水平雲海界線）
        float horizonFade = smoothstep(1050.0, 3600.0, r);
        col = mix(col, uFogColor, horizonFade * 0.94);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const solidCloudSea = new THREE.Mesh(solidCloudGeo, solidCloudMat);
  solidCloudSea.position.y = -92.0;
  lowerBastionGroup.add(solidCloudSea);

  // (B) 上層滾動半透明翻湧雲霧帶 (Y = -50m，拍打在階梯下層城郭石牆腰間，重現補充圖 3 雲霧繚繞感！)
  const upperMistGeo = new THREE.RingGeometry(745, 2900, 112, 16);
  upperMistGeo.rotateX(-Math.PI * 0.5);
  const upperMistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: cloudUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uCloudLight;
      uniform vec3 uCloudShadow;
      uniform vec3 uFogColor;
      ${cloudShaderChunk}

      void main() {
        float r = length(vWorldPos.xz);
        vec2 uv = vWorldPos.xz * 0.0034;
        vec2 drift = vec2(uTime * 0.019, uTime * 0.013);
        float f = cloudFbm(uv + drift);
        float wisp = smoothstep(0.36, 0.86, f);

        // 近崖 (750~910m) 留出大塊雲隙讓下層階梯石城露出來；外圍漸轉柔霧無硬切邊
        float nearRift = smoothstep(755.0, 960.0, r);
        float farFade = 1.0 - smoothstep(1800.0, 2750.0, r);
        float alpha = clamp(wisp * (0.24 + 0.56 * nearRift) * farFade, 0.0, 0.72);

        vec3 col = mix(uCloudShadow * 1.1, uCloudLight * 1.08, wisp);
        col = mix(col, uFogColor, smoothstep(1250.0, 2650.0, r) * 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const upperCloudMist = new THREE.Mesh(upperMistGeo, upperMistMat);
  upperCloudMist.position.y = -58.0;
  lowerBastionGroup.add(upperCloudMist);

  // (C) 近崖輕柔翻湧雲氣帶 (Y = -36m，輕撫第 90 層 35m 承重岩盤底緣與下層城郭銜接處)
  const rimVeilGeo = new THREE.RingGeometry(738, 1380, 96, 8);
  rimVeilGeo.rotateX(-Math.PI * 0.5);
  const rimVeilMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: cloudUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uCloudLight;
      uniform vec3 uCloudShadow;
      ${cloudShaderChunk}
      void main() {
        float r = length(vWorldPos.xz);
        float band = smoothstep(742.0, 820.0, r) * (1.0 - smoothstep(1040.0, 1360.0, r));
        float f = cloudFbm(vWorldPos.xz * 0.0052 + vec2(-uTime * 0.022, uTime * 0.015));
        float wisp = smoothstep(0.42, 0.88, f);
        float alpha = band * wisp * 0.42;
        if (alpha < 0.008) discard;
        vec3 col = mix(uCloudShadow * 1.15, uCloudLight * 1.12, wisp);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const rimCloudVeil = new THREE.Mesh(rimVeilGeo, rimVeilMat);
  rimCloudVeil.position.y = -36.0;
  lowerBastionGroup.add(rimCloudVeil);

  // 5. 東側 -10m 封底巨峽谷《冰霧配重裂谷》3 層錯落高度翻湧寒霧層（立體深淵雲氣！）
  const gorgeMistLayers = [
    { y: -17.0, size: 700, freq: 0.011, speedX: 0.036, speedZ: -0.028, alphaScale: 0.62 },
    { y: -5.5,  size: 640, freq: 0.015, speedX: -0.026, speedZ: 0.032, alphaScale: 0.42 },
    { y: 8.0,   size: 560, freq: 0.019, speedX: 0.022, speedZ: 0.018, alphaScale: 0.24 }
  ];
  for (const layer of gorgeMistLayers) {
    const gmGeo = new THREE.PlaneGeometry(layer.size, layer.size);
    gmGeo.rotateX(-Math.PI * 0.5);
    const gmMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: cloudUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorldPos;
        uniform float uTime;
        uniform vec3 uCloudLight;
        ${cloudShaderChunk}
        void main() {
          float d = length(vWorldPos.xz - vec2(430.0, 220.0));
          float radial = 1.0 - smoothstep(125.0, ${(layer.size * 0.48).toFixed(1)}, d);
          float f = cloudFbm(vWorldPos.xz * ${layer.freq.toFixed(4)} + vec2(uTime * ${layer.speedX.toFixed(4)}, uTime * ${layer.speedZ.toFixed(4)}));
          float alpha = smoothstep(0.34, 0.84, f) * radial * ${layer.alphaScale.toFixed(3)};
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(uCloudLight * 1.14, alpha);
        }
      `
    });
    const gmMesh = new THREE.Mesh(gmGeo, gmMat);
    gmMesh.position.set(430, layer.y, 220);
    root.add(gmMesh);
  }

  // 6. 高空西北風場細雪粒子
  const snowCount = 900;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (rand() - 0.5) * 160;
    snowPos[i * 3 + 1] = rand() * 70;
    snowPos[i * 3 + 2] = (rand() - 0.5) * 160;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowFlakeCanvas = document.createElement('canvas');
  snowFlakeCanvas.width = 32;
  snowFlakeCanvas.height = 32;
  const sfCtx = snowFlakeCanvas.getContext('2d');
  const sfGrad = sfCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
  sfGrad.addColorStop(0.0, 'rgba(240, 247, 255, 1.0)');
  sfGrad.addColorStop(0.42, 'rgba(220, 234, 248, 0.75)');
  sfGrad.addColorStop(1.0, 'rgba(200, 220, 245, 0.0)');
  sfCtx.fillStyle = sfGrad;
  sfCtx.fillRect(0, 0, 32, 32);
  const snowFlakeTex = new THREE.CanvasTexture(snowFlakeCanvas);
  const snowMat = new THREE.PointsMaterial({
    color: 0xe6f0fa,
    map: snowFlakeTex,
    size: 0.30,
    transparent: true,
    opacity: 0.72,
    alphaTest: 0.02,
    depthWrite: false
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  root.add(snowPoints);

  // 6B. 貼地風吹雪霧（Ground Drifting Snow Wisps — 僅 1 Draw Call，讓平流層寒風貼著石板街面緩緩掠過！）
  const wispCount = 160;
  const wispPos = new Float32Array(wispCount * 3);
  const wispSeed = new Float32Array(wispCount * 2);
  for (let i = 0; i < wispCount; i++) {
    wispPos[i * 3] = (rand() - 0.5) * 110;
    wispPos[i * 3 + 1] = 0.25 + rand() * 2.4;
    wispPos[i * 3 + 2] = (rand() - 0.5) * 110;
    wispSeed[i * 2] = 0.65 + rand() * 1.15;      // 尺寸係數
    wispSeed[i * 2 + 1] = rand() * Math.PI * 2;  // 呼吸相位
  }
  const wispGeo = new THREE.BufferGeometry();
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  wispGeo.setAttribute('aSeed', new THREE.BufferAttribute(wispSeed, 2));
  const wispUniforms = {
    uTime: { value: 0 },
    uWind: { value: 1.0 },
    uColor: { value: new THREE.Color(0xcfdcf0) }
  };
  const wispMat = new THREE.ShaderMaterial({
    uniforms: wispUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec2 aSeed;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.0, -mvPos.z);
        float nearFade = smoothstep(2.5, 9.5, dist);
        float farFade = 1.0 - smoothstep(32.0, 62.0, dist);
        float breath = 0.55 + 0.45 * sin(uTime * 0.85 + aSeed.y);
        vAlpha = nearFade * farFade * breath * 0.13;
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp(aSeed.x * (210.0 / dist), 6.0, 96.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        // 橫向拉長成貼地風吹雪絲霧形狀
        vec2 stretched = vec2(uv.x * 1.1, uv.y * 2.6);
        float d = length(stretched);
        float soft = smoothstep(0.50, 0.04, d);
        float a = soft * soft * vAlpha;
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `
  });
  const wispPoints = new THREE.Points(wispGeo, wispMat);
  wispPoints.frustumCulled = false;
  root.add(wispPoints);

  let currentPhase = TIME_PHASES.evening;
  let userLanternFactor = 1.0;

  function setTimePhase(phaseId, cinemaPipeline = null) {
    const p = TIME_PHASES[phaseId] || TIME_PHASES.evening;
    currentPhase = p;

    scene.background.setHex(p.fogColor);
    scene.fog.color.setHex(p.fogColor);
    scene.fog.density = p.fogDensity;

    sunDirVec.set(...p.sunDir).normalize();
    skyUniforms.uSunDir.value.copy(sunDirVec);
    skyUniforms.uZenith.value.setHex(p.skyZenith);
    skyUniforms.uHorizon.value.setHex(p.skyHorizon);
    skyUniforms.uCloudBase.value.setHex(p.cloudLight);
    skyUniforms.uGlow.value.setHex(p.skyGlow);
    skyUniforms.uAurora.value = p.auroraStrength;

    cloudUniforms.uCloudLight.value.setHex(p.cloudLight);
    cloudUniforms.uCloudShadow.value.setHex(p.cloudShadow);
    cloudUniforms.uFogColor.value.setHex(p.fogColor);
    cloudUniforms.uLanternStrength.value = p.lanternGlow * userLanternFactor;
    lowerGlowUniforms.uStrength.value = p.lanternGlow * userLanternFactor;

    lowerWindowMat.color.setHex(phaseId === 'noon' ? 0x8b7e6d : 0xd9893c);

    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunIntensity;
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    if (cinemaPipeline) {
      cinemaPipeline.setMood(p.pipelineMood);
    }
    return p;
  }

  function setLanternSeaMultiplier(mult) {
    userLanternFactor = mult;
    cloudUniforms.uLanternStrength.value = currentPhase.lanternGlow * userLanternFactor;
    lowerGlowUniforms.uStrength.value = currentPhase.lanternGlow * userLanternFactor;
  }

  const _snapTarget = new THREE.Vector3();

  function update(dt, elapsed, focusPos, windFactor = 0.8) {
    skyUniforms.uTime.value = elapsed;
    cloudUniforms.uTime.value = elapsed;
    lowerGlowUniforms.uTime.value = elapsed;

    const texelWorld = (shadowExtent * 2) / 2048;
    _snapTarget.set(
      Math.round(focusPos.x / texelWorld) * texelWorld,
      Math.round(focusPos.y / texelWorld) * texelWorld,
      Math.round(focusPos.z / texelWorld) * texelWorld
    );
    sunLight.target.position.copy(_snapTarget);
    sunLight.position.copy(_snapTarget).addScaledVector(sunDirVec, 215);

    const posArr = snowGeo.attributes.position.array;
    const wx = 4.2 * windFactor * dt;
    const wz = 3.6 * windFactor * dt;
    const wy = (1.8 + windFactor * 1.1) * dt;
    for (let i = 0; i < snowCount; i++) {
      let sx = posArr[i * 3] + wx;
      let sy = posArr[i * 3 + 1] - wy;
      let sz = posArr[i * 3 + 2] + wz;
      if (sx > 80) sx -= 160;
      if (sz > 80) sz -= 160;
      if (sy < -10) sy += 70;
      posArr[i * 3] = sx;
      posArr[i * 3 + 1] = sy;
      posArr[i * 3 + 2] = sz;
    }
    snowGeo.attributes.position.needsUpdate = true;
    snowPoints.position.set(focusPos.x, focusPos.y, focusPos.z);

    // 更新貼地風吹雪霧（順西北平流層山風低空貼地掠過！）
    wispUniforms.uTime.value = elapsed;
    wispUniforms.uWind.value = windFactor;
    const wArr = wispGeo.attributes.position.array;
    const gwx = 6.2 * windFactor * dt;
    const gwz = 5.1 * windFactor * dt;
    for (let i = 0; i < wispCount; i++) {
      let x = wArr[i * 3] + gwx;
      let z = wArr[i * 3 + 2] + gwz;
      if (x > 55) x -= 110;
      if (z > 55) z -= 110;
      wArr[i * 3] = x;
      wArr[i * 3 + 2] = z;
    }
    wispGeo.attributes.position.needsUpdate = true;
    wispPoints.position.set(focusPos.x, Math.max(0.0, focusPos.y - 1.4), focusPos.z);
  }

  return {
    root,
    sunLight,
    setTimePhase,
    setLanternSeaMultiplier,
    getCurrentPhase: () => currentPhase,
    update
  };
}
