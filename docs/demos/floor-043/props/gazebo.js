import * as THREE from './lite-three.js';
import { RoundedBoxGeometry } from './rounded-box.js';

/**
 * 高精度欧式工匠八角花园凉亭生成函数 (SAO Floor 43 × Studio Ghibli Handcrafted PBR)
 * 尺寸：外檐跨度 ~5.50m，星顶总高 4.60m，严格贴齐 y = 0 平面
 *
 * @param {Object} options
 * @param {number} [options.segments=48] 曲面基础细分段数 (建议 32 ~ 64)
 * @param {number} [options.textureSize=512] OffscreenCanvas 程序化贴图分辨率
 * @returns {THREE.Group} 层级化凉亭根节点 (附带 userData.dispose 资源释放方法)
 */
export function createArtisanGazebo(options = {}) {
  const BASE_SEG = THREE.MathUtils.clamp(Math.round(options.segments ?? 48), 32, 64);
  const TEX_SIZE = options.textureSize ?? 512;

  const root = new THREE.Group();
  root.name = 'ArtisanGardenGazebo';

  const disposableGeometries = new Set();
  const disposableMaterials = new Set();
  const disposableTextures = new Set();

  const trackGeo = (geo, uvScale = 1.2) => {
    applyBoxProjectedUVs(geo, uvScale);
    geo.computeVertexNormals();
    disposableGeometries.add(geo);
    return geo;
  };

  // ============================================================================
  // 1. 确定性伪随机与 OffscreenCanvas 程序化 PBR 贴图引擎
  // ============================================================================
  const createPRNG = (seed = 43043) => {
    let s = seed % 2147483647;
    return () => {
      s = (s * 48271) % 2147483647;
      return (s - 1) / 2147483646;
    };
  };

  const createOffscreenSurface = (w, h) => {
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(w, h);
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  const registerCanvasTexture = (canvas, isSRGB = false, repeat = 2) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    disposableTextures.add(tex);
    return tex;
  };

  /**
   * 生成一套包含 map (Albedo+微AO)、roughnessMap、bumpMap 的完整程序化纹理组
   */
  const buildProceduralTextureSet = (type, baseHex, repeat = 2, seed = 101) => {
    const rand = createPRNG(seed);
    const baseCol = new THREE.Color(baseHex);
    const r0 = Math.round(baseCol.r * 255);
    const g0 = Math.round(baseCol.g * 255);
    const b0 = Math.round(baseCol.b * 255);

    const mapCanvas = createOffscreenSurface(TEX_SIZE, TEX_SIZE);
    const roughCanvas = createOffscreenSurface(TEX_SIZE, TEX_SIZE);
    const bumpCanvas = createOffscreenSurface(TEX_SIZE, TEX_SIZE);

    const mCtx = mapCanvas.getContext('2d');
    const rCtx = roughCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');

    // 铺底色
    mCtx.fillStyle = `rgb(${r0},${g0},${b0})`;
    mCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    rCtx.fillStyle = 'rgb(145,145,145)';
    rCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    bCtx.fillStyle = 'rgb(128,128,128)';
    bCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    if (type === 'copper') {
      // 绿锈氧化铜 (#51AFA1)：斑驳铜绿氧化层 + 深青古铜底斑 + 锤纹凹凸
      for (let i = 0; i < 650; i++) {
        const x = rand() * TEX_SIZE;
        const y = rand() * TEX_SIZE;
        const rad = 8 + rand() * 34;
        const isDarkBronze = rand() < 0.28;
        const dR = isDarkBronze ? -32 : Math.round((rand() - 0.45) * 28);
        const dG = isDarkBronze ? -45 : Math.round((rand() - 0.4) * 32);
        const dB = isDarkBronze ? -38 : Math.round((rand() - 0.45) * 26);

        const grad = mCtx.createRadialGradient(x, y, 1, x, y, rad);
        grad.addColorStop(0, `rgba(${clampByte(r0 + dR)},${clampByte(g0 + dG)},${clampByte(b0 + dB)},0.32)`);
        grad.addColorStop(1, `rgba(${r0},${g0},${b0},0)`);
        mCtx.fillStyle = grad;
        mCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

        const rv = isDarkBronze ? 105 : 185 + Math.round(rand() * 45);
        rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.26)`;
        rCtx.beginPath();
        rCtx.arc(x, y, rad * 0.75, 0, Math.PI * 2);
        rCtx.fill();

        const bv = 110 + Math.round(rand() * 38);
        bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.24)`;
        bCtx.beginPath();
        bCtx.arc(x, y, rad * 0.45, 0, Math.PI * 2);
        bCtx.fill();
      }
    } else if (type === 'brass') {
      // 暖拉丝黄铜 (#ECAF62)：定向金属拉丝细纹 + 微磨损划痕 + 边缘古铜暗角
      for (let i = 0; i < 1400; i++) {
        const y = rand() * TEX_SIZE;
        const x = rand() * TEX_SIZE;
        const len = 30 + rand() * 140;
        const delta = Math.round((rand() - 0.5) * 34);
        mCtx.fillStyle = `rgba(${clampByte(r0 + delta)},${clampByte(g0 + delta * 0.8)},${clampByte(b0 + delta * 0.6)},0.22)`;
        mCtx.fillRect(x, y, len, 1 + rand() * 1.5);

        const rv = 65 + Math.round(rand() * 65);
        rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.25)`;
        rCtx.fillRect(x, y, len, 1.2);

        const bv = 116 + Math.round(rand() * 26);
        bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
        bCtx.fillRect(x, y, len, 1.0);
      }
      // 交叉细微划痕
      bCtx.strokeStyle = 'rgba(92,92,92,0.35)';
      rCtx.strokeStyle = 'rgba(195,195,195,0.3)';
      for (let s = 0; s < 55; s++) {
        const sx = rand() * TEX_SIZE;
        const sy = rand() * TEX_SIZE;
        const ang = (rand() - 0.5) * 0.8;
        const sl = 12 + rand() * 38;
        bCtx.beginPath();
        bCtx.moveTo(sx, sy);
        bCtx.lineTo(sx + Math.cos(ang) * sl, sy + Math.sin(ang) * sl);
        bCtx.stroke();
        rCtx.beginPath();
        rCtx.moveTo(sx, sy);
        rCtx.lineTo(sx + Math.cos(ang) * sl, sy + Math.sin(ang) * sl);
        rCtx.stroke();
      }
    } else if (type === 'timber') {
      // 深栗木 (#5E3522)：有机木纤维流线、年轮波纹与导管凹孔
      for (let y = 0; y < TEX_SIZE; y += 2) {
        const wave = Math.sin((y / TEX_SIZE) * Math.PI * 10) * 14;
        const tone = Math.sin((y + wave) * 0.16) * 16 + (rand() - 0.5) * 10;
        mCtx.fillStyle = `rgba(${clampByte(r0 + tone)},${clampByte(g0 + tone * 0.7)},${clampByte(b0 + tone * 0.5)},0.45)`;
        mCtx.fillRect(0, y, TEX_SIZE, 2.4);

        const rv = 155 + Math.round(tone * 1.4);
        rCtx.fillStyle = `rgba(${clampByte(rv)},${clampByte(rv)},${clampByte(rv)},0.38)`;
        rCtx.fillRect(0, y, TEX_SIZE, 2.2);

        const bv = 128 + Math.round(tone * 1.3);
        bCtx.fillStyle = `rgba(${clampByte(bv)},${clampByte(bv)},${clampByte(bv)},0.38)`;
        bCtx.fillRect(0, y, TEX_SIZE, 2.0);
      }
      // 木质导管微槽
      for (let p = 0; p < 520; p++) {
        const px = rand() * TEX_SIZE;
        const py = rand() * TEX_SIZE;
        const pw = 10 + rand() * 36;
        mCtx.fillStyle = 'rgba(38,18,10,0.28)';
        mCtx.fillRect(px, py, pw, 1.4);
        bCtx.fillStyle = 'rgba(86,86,86,0.42)';
        bCtx.fillRect(px, py, pw, 1.5);
      }
    } else if (type === 'iron') {
      // 手工锻铁 (#2F2927)：锻打锤印凹坑 + 石墨微金属光泽变化
      for (let i = 0; i < 850; i++) {
        const x = rand() * TEX_SIZE;
        const y = rand() * TEX_SIZE;
        const rad = 4 + rand() * 14;
        const d = Math.round((rand() - 0.45) * 20);
        mCtx.fillStyle = `rgba(${clampByte(r0 + d)},${clampByte(g0 + d)},${clampByte(b0 + d)},0.32)`;
        mCtx.beginPath();
        mCtx.arc(x, y, rad, 0, Math.PI * 2);
        mCtx.fill();

        const rv = 95 + Math.round(rand() * 75);
        rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
        rCtx.beginPath();
        rCtx.arc(x, y, rad, 0, Math.PI * 2);
        rCtx.fill();

        const bv = 108 + Math.round(rand() * 40);
        bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.34)`;
        bCtx.beginPath();
        bCtx.arc(x, y, rad * 0.8, 0, Math.PI * 2);
        bCtx.fill();
      }
    } else if (type === 'limestone') {
      // 暖奶油石灰岩 (#EAD1AD)：矿物颗粒、微化石气孔与沉积层理
      for (let i = 0; i < 2200; i++) {
        const x = rand() * TEX_SIZE;
        const y = rand() * TEX_SIZE;
        const sz = 1.5 + rand() * 5.5;
        const d = Math.round((rand() - 0.5) * 26);
        mCtx.fillStyle = `rgba(${clampByte(r0 + d)},${clampByte(g0 + d * 0.9)},${clampByte(b0 + d * 0.75)},0.36)`;
        mCtx.fillRect(x, y, sz, sz * 0.8);

        const rv = 195 + Math.round((rand() - 0.5) * 45);
        rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.35)`;
        rCtx.fillRect(x, y, sz, sz);

        const isPore = rand() < 0.18;
        const bv = isPore ? 82 : 124 + Math.round((rand() - 0.5) * 28);
        bCtx.fillStyle = `rgba(${bv},${bv},${bv},${isPore ? 0.55 : 0.28})`;
        bCtx.fillRect(x, y, sz, sz);
      }
    } else if (type === 'linen') {
      // 亚麻织物 (#F2E7D5)：经纬交织布纹凹凸 + 棉麻竹节纱线质感
      const step = 6;
      for (let x = 0; x < TEX_SIZE; x += step) {
        const d = Math.round((rand() - 0.5) * 14);
        mCtx.fillStyle = `rgba(${clampByte(r0 + d)},${clampByte(g0 + d)},${clampByte(b0 + d)},0.24)`;
        mCtx.fillRect(x, 0, step * 0.55, TEX_SIZE);
        bCtx.fillStyle = 'rgba(148,148,148,0.32)';
        bCtx.fillRect(x, 0, step * 0.5, TEX_SIZE);
      }
      for (let y = 0; y < TEX_SIZE; y += step) {
        const d = Math.round((rand() - 0.5) * 14);
        mCtx.fillStyle = `rgba(${clampByte(r0 + d)},${clampByte(g0 + d)},${clampByte(b0 + d)},0.24)`;
        mCtx.fillRect(0, y, TEX_SIZE, step * 0.55);
        bCtx.fillStyle = 'rgba(108,108,108,0.32)';
        bCtx.fillRect(0, y, TEX_SIZE, step * 0.5);
      }
      rCtx.fillStyle = 'rgba(232,232,232,0.75)';
      rCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    } else {
      // 植物叶脉与柔和花瓣微肌理
      const grad = mCtx.createLinearGradient(0, 0, 0, TEX_SIZE);
      grad.addColorStop(0, `rgba(${clampByte(r0 + 18)},${clampByte(g0 + 16)},${clampByte(b0 + 16)},0.45)`);
      grad.addColorStop(1, `rgba(${clampByte(r0 - 24)},${clampByte(g0 - 22)},${clampByte(b0 - 18)},0.55)`);
      mCtx.fillStyle = grad;
      mCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

      for (let i = 0; i < 420; i++) {
        const x = rand() * TEX_SIZE;
        const y = rand() * TEX_SIZE;
        bCtx.fillStyle = `rgba(${118 + Math.round(rand() * 22)},128,128,0.28)`;
        bCtx.fillRect(x, y, 2, 10 + rand() * 18);
      }
    }

    // 贴图四周轻度暗角过渡增强立体层次
    const aoEdge = mCtx.createRadialGradient(
      TEX_SIZE * 0.5,
      TEX_SIZE * 0.5,
      TEX_SIZE * 0.28,
      TEX_SIZE * 0.5,
      TEX_SIZE * 0.5,
      TEX_SIZE * 0.72
    );
    aoEdge.addColorStop(0, 'rgba(0,0,0,0)');
    aoEdge.addColorStop(1, 'rgba(20,14,10,0.09)');
    mCtx.fillStyle = aoEdge;
    mCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    return {
      map: registerCanvasTexture(mapCanvas, true, repeat),
      roughnessMap: registerCanvasTexture(roughCanvas, false, repeat),
      bumpMap: registerCanvasTexture(bumpCanvas, false, repeat),
    };
  };

  // ============================================================================
  // 2. MeshPhysicalMaterial 物理材质库 (开启 vertexColors 承载结构缝隙 AO)
  // ============================================================================
  const copperTex = buildProceduralTextureSet('copper', 0x51afa1, 3, 4301);
  const brassTex = buildProceduralTextureSet('brass', 0xecaf62, 3, 4302);
  const timberTex = buildProceduralTextureSet('timber', 0x5e3522, 2, 4303);
  const ironTex = buildProceduralTextureSet('iron', 0x2f2927, 4, 4304);
  const stoneTex = buildProceduralTextureSet('limestone', 0xead1ad, 2, 4305);
  const linenTex = buildProceduralTextureSet('linen', 0xf2e7d5, 5, 4306);
  const vineTex = buildProceduralTextureSet('botanical', 0x8fb38d, 2, 4307);
  const pinkRoseTex = buildProceduralTextureSet('botanical', 0xf4a7b9, 1, 4308);
  const creamRoseTex = buildProceduralTextureSet('botanical', 0xfff1c1, 1, 4309);

  const registerMat = (mat) => {
    disposableMaterials.add(mat);
    return mat;
  };

  const materials = {
    copper: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'AgedVerdigrisCopper',
        color: 0xffffff,
        map: copperTex.map,
        roughnessMap: copperTex.roughnessMap,
        bumpMap: copperTex.bumpMap,
        bumpScale: 0.008,
        metalness: 0.44,
        roughness: 0.56,
        clearcoat: 0.24,
        clearcoatRoughness: 0.48,
        vertexColors: true,
      })
    ),
    brass: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'WarmBrushedBrass',
        color: 0xffffff,
        map: brassTex.map,
        roughnessMap: brassTex.roughnessMap,
        bumpMap: brassTex.bumpMap,
        bumpScale: 0.005,
        metalness: 0.88,
        roughness: 0.28,
        clearcoat: 0.38,
        clearcoatRoughness: 0.2,
        reflectivity: 0.95,
        vertexColors: true,
      })
    ),
    timber: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'DarkChestnutCarvedTimber',
        color: 0xffffff,
        map: timberTex.map,
        roughnessMap: timberTex.roughnessMap,
        bumpMap: timberTex.bumpMap,
        bumpScale: 0.012,
        metalness: 0.02,
        roughness: 0.68,
        clearcoat: 0.3, // 手工蜂蜡木清漆温润反光
        clearcoatRoughness: 0.52,
        vertexColors: true,
      })
    ),
    iron: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'HandForgedWroughtIron',
        color: 0xffffff,
        map: ironTex.map,
        roughnessMap: ironTex.roughnessMap,
        bumpMap: ironTex.bumpMap,
        bumpScale: 0.009,
        metalness: 0.78,
        roughness: 0.45,
        clearcoat: 0.18,
        clearcoatRoughness: 0.48,
        vertexColors: true,
      })
    ),
    limestone: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'SunWarmedCreamLimestone',
        color: 0xffffff,
        map: stoneTex.map,
        roughnessMap: stoneTex.roughnessMap,
        bumpMap: stoneTex.bumpMap,
        bumpScale: 0.014,
        metalness: 0.0,
        roughness: 0.88,
        clearcoat: 0.04,
        sheen: 0.1,
        sheenRoughness: 0.85,
        vertexColors: true,
      })
    ),
    linen: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'MatteWovenLinen',
        color: 0xffffff,
        map: linenTex.map,
        roughnessMap: linenTex.roughnessMap,
        bumpMap: linenTex.bumpMap,
        bumpScale: 0.007,
        metalness: 0.0,
        roughness: 0.92,
        sheen: 0.52,
        sheenRoughness: 0.78,
        sheenColor: new THREE.Color(0xfff8eb),
        vertexColors: true,
      })
    ),
    vine: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'SageGreenFoliage',
        color: 0xffffff,
        map: vineTex.map,
        roughnessMap: vineTex.roughnessMap,
        bumpMap: vineTex.bumpMap,
        bumpScale: 0.006,
        metalness: 0.0,
        roughness: 0.66,
        clearcoat: 0.16,
        clearcoatRoughness: 0.45,
        sheen: 0.25,
        vertexColors: true,
      })
    ),
    rosePink: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'PeachPinkPetal',
        color: 0xffffff,
        map: pinkRoseTex.map,
        roughnessMap: pinkRoseTex.roughnessMap,
        bumpMap: pinkRoseTex.bumpMap,
        bumpScale: 0.004,
        metalness: 0.0,
        roughness: 0.58,
        sheen: 0.45,
        sheenColor: new THREE.Color(0xffdce5),
        transmission: 0.14, // 花瓣边缘柔和次表面透光感
        thickness: 0.02,
        ior: 1.38,
        vertexColors: true,
      })
    ),
    roseCream: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'ButtercreamPetal',
        color: 0xffffff,
        map: creamRoseTex.map,
        roughnessMap: creamRoseTex.roughnessMap,
        bumpMap: creamRoseTex.bumpMap,
        bumpScale: 0.004,
        metalness: 0.0,
        roughness: 0.58,
        sheen: 0.45,
        sheenColor: new THREE.Color(0xfffbe6),
        transmission: 0.14,
        thickness: 0.02,
        ior: 1.38,
        vertexColors: true,
      })
    ),
    amberJewel: registerMat(
      new THREE.MeshPhysicalMaterial({
        name: 'ArtisanSunstoneGlass',
        color: 0xffdfa0,
        map: brassTex.map,
        roughnessMap: brassTex.roughnessMap,
        bumpMap: brassTex.bumpMap,
        bumpScale: 0.002,
        metalness: 0.0,
        roughness: 0.1,
        transmission: 0.88, // 物理透光琥珀琉璃星核
        ior: 1.54,
        thickness: 0.14,
        attenuationColor: new THREE.Color(0xf29b38),
        attenuationDistance: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        vertexColors: true,
      })
    ),
  };

  // ============================================================================
  // 3. 高精度无直角几何构建工具函数
  // ============================================================================
  /**
   * 生成圆角正多边形二维轮廓 (彻底消除硬折角)
   */
  const createRoundedPolygonShape = (sides, radius, cornerRadius) => {
    const shape = new THREE.Shape();
    const verts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
      verts.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius));
    }
    for (let i = 0; i < sides; i++) {
      const prev = verts[(i - 1 + sides) % sides];
      const curr = verts[i];
      const next = verts[(i + 1) % sides];
      const toPrev = prev.clone().sub(curr).normalize();
      const toNext = next.clone().sub(curr).normalize();
      const pStart = curr.clone().addScaledVector(toPrev, cornerRadius);
      const pEnd = curr.clone().addScaledVector(toNext, cornerRadius);
      if (i === 0) shape.moveTo(pStart.x, pStart.y);
      else shape.lineTo(pStart.x, pStart.y);
      shape.quadraticCurveTo(curr.x, curr.y, pEnd.x, pEnd.y);
    }
    shape.closePath();
    return shape;
  };

  /**
   * 生成两端带圆润球冠封口的 CatmullRomCurve3 管体 (水密且无平切硬断面)
   */
  const createFilletedTubeGeometry = (points, radius, tubularSegs = BASE_SEG, radialSegs = 32, closed = false) => {
    const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal', 0.5);
    const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, closed);
    if (closed) {
      applyVertexAO(tubeGeo, { minAO: 0.78, mode: 'radial' });
      return trackGeo(tubeGeo, 2.0);
    }

    // 使用半球车削封口焊接两端断面
    const capParts = [tubeGeo];
    for (const isEnd of [false, true]) {
      const t = isEnd ? 1 : 0;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      if (!isEnd) tan.negate();

      const capPts = [];
      const capSteps = 10;
      for (let k = 0; k <= capSteps; k++) {
        const phi = (k / capSteps) * (Math.PI * 0.5);
        capPts.push(new THREE.Vector2(Math.cos(phi) * radius, Math.sin(phi) * radius));
      }
      const capGeo = new THREE.LatheGeometry(capPts, radialSegs);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      capGeo.applyMatrix4(new THREE.Matrix4().compose(pt, q, new THREE.Vector3(1, 1, 1)));
      capParts.push(capGeo);
    }
    const combined = mergeGeometriesClean(capParts);
    capParts.forEach((g) => g.dispose());
    applyVertexAO(combined, { minAO: 0.76, mode: 'vertical' });
    return trackGeo(combined, 2.0);
  };

  /**
   * 生成高细分圆滑样条车削几何体 (SplineCurve 消除折线 90° 硬拐角)
   */
  const createSmoothLatheGeometry = (ctrlPoints2D, latheSegs = BASE_SEG, aoOptions = { minAO: 0.72, mode: 'crevice' }) => {
    const spline = new THREE.SplineCurve(ctrlPoints2D);
    const sampled = spline.getPoints(Math.max(36, BASE_SEG));
    sampled[0].x = Math.max(0, ctrlPoints2D[0].x);
    sampled[sampled.length - 1].x = Math.max(0, ctrlPoints2D[ctrlPoints2D.length - 1].x);
    const geo = new THREE.LatheGeometry(sampled, latheSegs);
    applyVertexAO(geo, aoOptions);
    return trackGeo(geo, 1.5);
  };

  // ============================================================================
  // 4. 共用次级/微观工艺标准件几何池 (零重复构建，全圆润车削/倒角)
  // ============================================================================
  // 4.1 微观圆头带垫圈铆钉 (LatheGeometry 36 段)
  const rivetGeo = createSmoothLatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.017, 0.0),
      new THREE.Vector2(0.018, 0.004),
      new THREE.Vector2(0.014, 0.006),
      new THREE.Vector2(0.012, 0.013),
      new THREE.Vector2(0.006, 0.017),
      new THREE.Vector2(0.0, 0.018),
    ],
    36,
    { minAO: 0.68, mode: 'bottom' }
  );

  // 4.2 微观一字凹槽固定螺丝 (ExtrudeGeometry 圆盘开槽倒角)
  const screwDiscShape = new THREE.Shape();
  screwDiscShape.absarc(0, 0, 0.012, 0, Math.PI * 2, false);
  const screwHeadGeo = trackGeo(
    new THREE.ExtrudeGeometry(screwDiscShape, {
      depth: 0.006,
      curveSegments: 32,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.0025,
      bevelSegments: 4,
    }),
    4.0
  );
  applyVertexAO(screwHeadGeo, { minAO: 0.65, mode: 'bottom' });

  // 4.3 花格交叉点四瓣雕花圆饰扣 (Rosette Boss)
  const rosetteShape = new THREE.Shape();
  const rosetteLobes = 8;
  for (let k = 0; k <= 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    const r = 0.032 + Math.cos(a * rosetteLobes) * 0.005;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (k === 0) rosetteShape.moveTo(x, y);
    else rosetteShape.lineTo(x, y);
  }
  rosetteShape.closePath();
  const rosetteGeo = trackGeo(
    new THREE.ExtrudeGeometry(rosetteShape, {
      depth: 0.016,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 5,
    }),
    3.0
  );
  rosetteGeo.translate(0, 0, -0.008);
  applyVertexAO(rosetteGeo, { minAO: 0.68, mode: 'radial' });

  // ============================================================================
  // 5. 建筑总尺寸参数定义
  // ============================================================================
  const SIDES = 8;
  const R_COL = 2.32;          // 八角立柱中心圆半径
  const R_EAVE = 2.75;         // 外檐总半径 -> 总跨度 5.50m
  const Y_PEDESTAL_TOP = 0.44; // 双阶石灰岩柱础顶高 (底面严格贴齐 y = 0.00)
  const Y_COL_TOP = 2.72;      // 锻铁立柱柱头顶高
  const Y_ENTAB_TOP = 2.98;    // 深栗木雕花挑檐顶高
  const Y_DOME_BASE = 2.98;    // 铜锈穹顶起拱高度
  const Y_DRUM_BASE = 4.02;    // 穹顶收口散热百叶鼓座底高

  const cornerAngle = (i) => (i + 0.5) * ((Math.PI * 2) / SIDES);
  const cornerPos = (i, r = R_COL) => {
    const a = cornerAngle(i);
    return new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r);
  };

  // ============================================================================
  // 6. [Primary + Secondary + Tertiary] 八角奶油石灰岩阶梯底座组
  // ============================================================================
  const foundationGroup = new THREE.Group();
  foundationGroup.name = 'Primary_FoundationGroup';
  root.add(foundationGroup);

  // Primary 阶梯下层八角台基 (y = 0.00 ~ 0.11m，水平 Extrude 后旋转至 XZ 平面确保底面严丝合缝贴齐 y=0)
  const baseStepShape = createRoundedPolygonShape(8, 0.31, 0.045);
  const baseStepGeo = new THREE.ExtrudeGeometry(baseStepShape, {
    depth: 0.094,
    curveSegments: 32,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.016,
    bevelSegments: 6,
  });
  baseStepGeo.rotateX(-Math.PI / 2);
  const stepBox = new THREE.Box3().setFromBufferAttribute(baseStepGeo.attributes.position);
  baseStepGeo.translate(0, -stepBox.min.y, 0); // 零误差锁定 y = 0.000
  applyVertexAO(baseStepGeo, { minAO: 0.62, mode: 'bottom' });
  trackGeo(baseStepGeo, 1.8);

  // Secondary 阶梯二层内收八角柱础身 + 内凹阴刻腰线 + 柱座圆盘 (y = 0.11 ~ 0.44m)
  const upperPlinthGeo = createSmoothLatheGeometry(
    [
      new THREE.Vector2(0.0, 0.105),
      new THREE.Vector2(0.265, 0.105),
      new THREE.Vector2(0.272, 0.135),
      new THREE.Vector2(0.232, 0.175),
      new THREE.Vector2(0.222, 0.255), // 内凹收腰古典线脚 (Scotia Groove)
      new THREE.Vector2(0.206, 0.285), // 装饰阴刻凹槽
      new THREE.Vector2(0.226, 0.315),
      new THREE.Vector2(0.252, 0.375),
      new THREE.Vector2(0.242, 0.415),
      new THREE.Vector2(0.195, Y_PEDESTAL_TOP),
      new THREE.Vector2(0.0, Y_PEDESTAL_TOP),
    ],
    BASE_SEG,
    { minAO: 0.66, mode: 'crevice' }
  );

  // Secondary 侧面微缩排水透气凹槽镶框 (4 面圆角倒角框)
  const weepSlotGeo = trackGeo(new RoundedBoxGeometry(0.095, 0.042, 0.032, 6, 0.01), 3.0);
  applyVertexAO(weepSlotGeo, { minAO: 0.58, mode: 'radial' });

  for (let i = 0; i < SIDES; i++) {
    const pedGroup = new THREE.Group();
    pedGroup.name = `PedestalAssembly_${i}`;
    const pos = cornerPos(i, R_COL);
    const a = cornerAngle(i);
    pedGroup.position.copy(pos);
    pedGroup.rotation.y = a;

    const stepMesh = new THREE.Mesh(baseStepGeo, materials.limestone);
    stepMesh.name = 'Primary_BaseStep';
    pedGroup.add(stepMesh);

    const mouldedBody = new THREE.Mesh(upperPlinthGeo, materials.limestone);
    mouldedBody.name = 'Secondary_MouldedPlinthBody';
    pedGroup.add(mouldedBody);

    // 底座四向锻铁透气格口细节
    for (let w = 0; w < 4; w++) {
      const wa = (w * Math.PI) / 2;
      const slotMesh = new THREE.Mesh(weepSlotGeo, materials.iron);
      slotMesh.name = `Tertiary_DrainageVent_${w}`;
      slotMesh.position.set(Math.sin(wa) * 0.224, 0.23, Math.cos(wa) * 0.224);
      slotMesh.rotation.y = wa;
      pedGroup.add(slotMesh);
    }

    foundationGroup.add(pedGroup);
  }

  // ============================================================================
  // 7. [Primary + Secondary + Tertiary] 八角纤细锻铁与拉丝黄铜立柱组
  // ============================================================================
  const columnsGroup = new THREE.Group();
  columnsGroup.name = 'Primary_ColumnsGroup';
  root.add(columnsGroup);

  // Primary 古典微收分锻铁柱身与钟形柱头 (Entasis Shaft, y = 0.44 ~ 2.72m)
  const columnShaftGeo = createSmoothLatheGeometry(
    [
      new THREE.Vector2(0.0, Y_PEDESTAL_TOP),
      new THREE.Vector2(0.142, Y_PEDESTAL_TOP),
      new THREE.Vector2(0.148, 0.475),
      new THREE.Vector2(0.118, 0.525),
      new THREE.Vector2(0.078, 0.585),
      new THREE.Vector2(0.074, 1.25),
      new THREE.Vector2(0.068, 1.95),
      new THREE.Vector2(0.065, 2.46),
      new THREE.Vector2(0.092, 2.55),
      new THREE.Vector2(0.132, 2.64),
      new THREE.Vector2(0.146, Y_COL_TOP),
      new THREE.Vector2(0.0, Y_COL_TOP),
    ],
    BASE_SEG,
    { minAO: 0.72, mode: 'crevice' }
  );

  // Secondary 车削双凸线黄铜关节套环 (Astragal Joint Collar)
  const createBrassCollarGeo = (innerR, height) =>
    createSmoothLatheGeometry(
      [
        new THREE.Vector2(innerR * 0.88, -height * 0.5),
        new THREE.Vector2(innerR + 0.018, -height * 0.42),
        new THREE.Vector2(innerR + 0.024, -height * 0.22),
        new THREE.Vector2(innerR + 0.012, 0.0), // 中缝凹槽接缝线
        new THREE.Vector2(innerR + 0.024, height * 0.22),
        new THREE.Vector2(innerR + 0.018, height * 0.42),
        new THREE.Vector2(innerR * 0.88, height * 0.5),
      ],
      BASE_SEG,
      { minAO: 0.66, mode: 'crevice' }
    );

  const baseCollarGeo = createBrassCollarGeo(0.122, 0.075);
  const midCollarGeo = createBrassCollarGeo(0.072, 0.068);
  const capCollarGeo = createBrassCollarGeo(0.106, 0.072);

  // Secondary 深栗木雕花外挑托臂 (带优雅S弧度与圆润倒角 + 侧面雕刻凹槽)
  const corbelShape = new THREE.Shape();
  corbelShape.moveTo(0.0, 0.0);
  corbelShape.lineTo(0.36, 0.0);
  corbelShape.quadraticCurveTo(0.38, -0.04, 0.34, -0.075);
  corbelShape.bezierCurveTo(0.22, -0.085, 0.14, -0.18, 0.065, -0.26);
  corbelShape.quadraticCurveTo(0.03, -0.29, 0.0, -0.27);
  corbelShape.closePath();
  const corbelGeo = trackGeo(
    new THREE.ExtrudeGeometry(corbelShape, {
      depth: 0.068,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 6,
    }),
    1.6
  );
  corbelGeo.translate(0, 0, -0.034);
  applyVertexAO(corbelGeo, { minAO: 0.68, mode: 'bottom' });

  // Tertiary 托臂侧面内嵌黄铜涡卷饰条 (TubeGeometry)
  const corbelScrollGeo = createFilletedTubeGeometry(
    [
      new THREE.Vector3(0.05, -0.21, 0),
      new THREE.Vector3(0.11, -0.13, 0),
      new THREE.Vector3(0.21, -0.06, 0),
      new THREE.Vector3(0.30, -0.045, 0),
    ],
    0.009,
    36,
    20
  );

  // Tertiary 正面迎宾立柱工匠行会黄铜铭牌 (Plaque + 内凹饰框)
  const plaqueOuterGeo = trackGeo(new RoundedBoxGeometry(0.086, 0.138, 0.016, 6, 0.006), 3.0);
  const plaqueInnerGeo = trackGeo(new RoundedBoxGeometry(0.066, 0.114, 0.018, 6, 0.004), 3.0);
  applyVertexAO(plaqueOuterGeo, { minAO: 0.72, mode: 'radial' });

  for (let i = 0; i < SIDES; i++) {
    const colGroup = new THREE.Group();
    colGroup.name = `ColumnAssembly_${i}`;
    const pos = cornerPos(i, R_COL);
    const a = cornerAngle(i);
    colGroup.position.copy(pos);
    colGroup.rotation.y = a;

    // 主立柱
    const shaftMesh = new THREE.Mesh(columnShaftGeo, materials.iron);
    shaftMesh.name = 'Primary_IronColumnShaft';
    colGroup.add(shaftMesh);

    // 次级关节套环与微观环向铆钉组
    const collarSpecs = [
      { name: 'BaseShoeCollar', y: 0.51, geo: baseCollarGeo, r: 0.144 },
      { name: 'LowerJointSleeve', y: 1.22, geo: midCollarGeo, r: 0.095 },
      { name: 'UpperJointSleeve', y: 1.94, geo: midCollarGeo, r: 0.092 },
      { name: 'CapitalNeckingRing', y: 2.56, geo: capCollarGeo, r: 0.128 },
    ];

    const hardwareSubGroup = new THREE.Group();
    hardwareSubGroup.name = 'Secondary_ColumnJointHardware';
    colGroup.add(hardwareSubGroup);

    for (const spec of collarSpecs) {
      const collarMesh = new THREE.Mesh(spec.geo, materials.brass);
      collarMesh.name = `Secondary_${spec.name}`;
      collarMesh.position.y = spec.y;
      hardwareSubGroup.add(collarMesh);

      const rivetRingGroup = new THREE.Group();
      rivetRingGroup.name = `Tertiary_${spec.name}_Rivets`;
      rivetRingGroup.position.y = spec.y;
      for (let rIdx = 0; rIdx < 8; rIdx++) {
        const ra = (rIdx / 8) * Math.PI * 2;
        const riv = new THREE.Mesh(rivetGeo, materials.brass);
        riv.position.set(Math.sin(ra) * spec.r, 0, Math.cos(ra) * spec.r);
        riv.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(Math.sin(ra), 0, Math.cos(ra))
        );
        rivetRingGroup.add(riv);
      }
      hardwareSubGroup.add(rivetRingGroup);
    }

    // 柱身纵向锻造接缝压条细节 (Seam Rib)
    const seamTubeGeo = createFilletedTubeGeometry(
      [new THREE.Vector3(0, 0.56, 0.074), new THREE.Vector3(0, 1.5, 0.071), new THREE.Vector3(0, 2.44, 0.066)],
      0.0055,
      32,
      16
    );
    for (const dirSign of [-1, 1]) {
      const seamMesh = new THREE.Mesh(seamTubeGeo, materials.iron);
      seamMesh.name = `Tertiary_VerticalSeamRib_${dirSign > 0 ? 'Out' : 'In'}`;
      seamMesh.scale.z = dirSign;
      hardwareSubGroup.add(seamMesh);
    }

    // 外挑深栗木雕花托臂组 (朝径向外侧支撑挑檐)
    const bracketGroup = new THREE.Group();
    bracketGroup.name = 'Secondary_OuterCorbelAssembly';
    bracketGroup.position.set(0, Y_ENTAB_TOP - 0.05, 0.06);
    bracketGroup.rotation.y = -Math.PI / 2;

    const corbelMesh = new THREE.Mesh(corbelGeo, materials.timber);
    corbelMesh.name = 'Secondary_ChestnutCorbel';
    bracketGroup.add(corbelMesh);

    for (const zSide of [-0.046, 0.046]) {
      const scrollTrim = new THREE.Mesh(corbelScrollGeo, materials.brass);
      scrollTrim.name = 'Tertiary_CorbelBrassInlay';
      scrollTrim.position.z = zSide;
      bracketGroup.add(scrollTrim);
    }
    colGroup.add(bracketGroup);

    // 正面左右两根主迎宾柱镶嵌工匠行会黄铜铭牌与四角螺丝 (i === 0 与 i === 7)
    if (i === 0 || i === 7) {
      const plaqueGroup = new THREE.Group();
      plaqueGroup.name = 'Tertiary_ArtisanGuildNameplate';
      plaqueGroup.position.set(0, 1.58, 0.076);

      const pOuter = new THREE.Mesh(plaqueOuterGeo, materials.brass);
      const pInner = new THREE.Mesh(plaqueInnerGeo, materials.iron);
      pInner.position.z = 0.002;
      plaqueGroup.add(pOuter, pInner);

      for (const sx of [-0.031, 0.031]) {
        for (const sy of [-0.054, 0.054]) {
          const screw = new THREE.Mesh(screwHeadGeo, materials.brass);
          screw.position.set(sx, sy, 0.009);
          plaqueGroup.add(screw);
        }
      }
      colGroup.add(plaqueGroup);
    }

    columnsGroup.add(colGroup);
  }

  // ============================================================================
  // 8. [Primary + Secondary + Tertiary] 八面栗木挑檐环梁、卷草拱肩与亚麻短幔组
  // ============================================================================
  const archesGroup = new THREE.Group();
  archesGroup.name = 'Primary_EntablatureArchesGroup';
  root.add(archesGroup);

  const pSampleA = cornerPos(0, R_COL);
  const pSampleB = cornerPos(1, R_COL);
  const baySpan = pSampleA.distanceTo(pSampleB); // ~1.775m

  // Primary 主承重栗木横梁与上挑檐口 (RoundedBoxGeometry 高阶圆角倒角)
  const architraveBeamGeo = trackGeo(new RoundedBoxGeometry(baySpan + 0.24, 0.155, 0.185, 8, 0.022), 1.4);
  applyVertexAO(architraveBeamGeo, { minAO: 0.68, mode: 'bottom' });

  const corniceOverhangGeo = trackGeo(new RoundedBoxGeometry(baySpan + 0.56, 0.095, 0.36, 8, 0.024), 1.4);
  applyVertexAO(corniceOverhangGeo, { minAO: 0.72, mode: 'bottom' });

  // Secondary 梁面内凹雕花长槽边框镶边 + 通风四叶雕孔饰板
  const friezeTrimGeo = trackGeo(new RoundedBoxGeometry(baySpan - 0.16, 0.076, 0.028, 6, 0.01), 2.0);
  const ventLouverSlotGeo = trackGeo(new RoundedBoxGeometry(0.14, 0.032, 0.036, 5, 0.008), 3.0);
  const jointStrapGeo = trackGeo(new RoundedBoxGeometry(0.18, 0.168, 0.205, 6, 0.016), 2.5);

  // Secondary 亚麻波浪垂边短帷幔 + 底部捻绳滚边 (TubeGeometry)
  const halfAwnW = baySpan * 0.455;
  const scallops = 5;
  const awningShape = new THREE.Shape();
  awningShape.moveTo(-halfAwnW, 0.03);
  awningShape.lineTo(halfAwnW, 0.03);
  awningShape.lineTo(halfAwnW, -0.105);
  const scStep = (halfAwnW * 2) / scallops;
  const cordCurvePts = [new THREE.Vector3(halfAwnW, -0.105, 0.02)];
  for (let s = 0; s < scallops; s++) {
    const x1 = halfAwnW - s * scStep;
    const x2 = x1 - scStep;
    const xm = (x1 + x2) * 0.5;
    awningShape.quadraticCurveTo(xm, -0.205, x2, -0.105);
    cordCurvePts.push(new THREE.Vector3(xm, -0.162, 0.02), new THREE.Vector3(x2, -0.105, 0.02));
  }
  awningShape.closePath();

  const awningGeo = trackGeo(
    new THREE.ExtrudeGeometry(awningShape, {
      depth: 0.028,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.008,
      bevelSegments: 5,
    }),
    2.2
  );
  applyVertexAO(awningGeo, { minAO: 0.72, mode: 'top' }); // 顶部入檐处模拟阴影暗角
  const awningCordGeo = createFilletedTubeGeometry(cordCurvePts, 0.0075, 48, 20);

  // Primary & Secondary 锻铁主拱与双侧流线型卷草拱肩 (CatmullRomCurve3 + TubeGeometry 48 段)
  const archHalfSpan = baySpan * 0.5 - 0.068;
  const mainArchPts = [];
  for (let k = 0; k <= 24; k++) {
    const u = -1 + (2 * k) / 24;
    mainArchPts.push(new THREE.Vector3(u * archHalfSpan, 2.13 + (1 - u * u) * 0.47, 0));
  }
  const mainArchTubeGeo = createFilletedTubeGeometry(mainArchPts, 0.025, 56, 28);
  const topBarTubeGeo = createFilletedTubeGeometry(
    [new THREE.Vector3(-archHalfSpan, 2.69, 0), new THREE.Vector3(archHalfSpan, 2.69, 0)],
    0.02,
    32,
    24
  );

  // 单侧拱肩大 S 涡卷与内 C 卷草几何 (左右镜像复用)
  const buildScrollSideGeos = (side) => {
    const sOuter = createFilletedTubeGeometry(
      [
        new THREE.Vector3(side * (archHalfSpan - 0.015), 2.24, 0),
        new THREE.Vector3(side * (archHalfSpan - 0.11), 2.48, 0),
        new THREE.Vector3(side * (archHalfSpan - 0.31), 2.65, 0),
        new THREE.Vector3(side * (archHalfSpan - 0.47), 2.61, 0),
        new THREE.Vector3(side * (archHalfSpan - 0.44), 2.49, 0),
        new THREE.Vector3(side * (archHalfSpan - 0.36), 2.52, 0),
      ],
      0.0185,
      48,
      24
    );
    const sInner = createFilletedTubeGeometry(
      [
        new THREE.Vector3(side * (archHalfSpan - 0.04), 2.66, 0),
        new THREE.Vector3(side * (archHalfSpan - 0.17), 2.64, 0),
        new THREE.Vector3(side * (archHalfSpan - 0.22), 2.53, 0),
        new THREE.Vector3(side * (archHalfSpan - 0.13), 2.46, 0),
        new THREE.Vector3(side * (archHalfSpan - 0.09), 2.52, 0),
      ],
      0.0155,
      40,
      22
    );
    return { sOuter, sInner };
  };
  const leftScrollGeos = buildScrollSideGeos(-1);
  const rightScrollGeos = buildScrollSideGeos(1);

  // Secondary 卷草关节抱箍环 (TorusGeometry 36x48)
  const scrollClampGeo = trackGeo(new THREE.TorusGeometry(0.032, 0.011, 28, 40), 3.0);
  applyVertexAO(scrollClampGeo, { minAO: 0.68, mode: 'radial' });

  for (let i = 0; i < SIDES; i++) {
    const pA = cornerPos(i, R_COL);
    const pB = cornerPos((i + 1) % SIDES, R_COL);
    const mid = pA.clone().add(pB).multiplyScalar(0.5);
    const xDir = pB.clone().sub(pA).normalize();
    const yDir = new THREE.Vector3(0, 1, 0);
    const zDir = new THREE.Vector3().crossVectors(xDir, yDir).normalize(); // 朝外法向

    const bayGroup = new THREE.Group();
    bayGroup.name = `ArchBayAssembly_${i}`;
    const basisMat = new THREE.Matrix4().makeBasis(xDir, yDir, zDir);
    bayGroup.quaternion.setFromRotationMatrix(basisMat);
    bayGroup.position.copy(mid);

    // 1. Primary 栗木横梁与上挑檐
    const beamMesh = new THREE.Mesh(architraveBeamGeo, materials.timber);
    beamMesh.name = 'Primary_ArchitraveBeam';
    beamMesh.position.set(0, Y_COL_TOP + 0.082, 0);

    const corniceMesh = new THREE.Mesh(corniceOverhangGeo, materials.timber);
    corniceMesh.name = 'Primary_CorniceOverhang';
    corniceMesh.position.set(0, Y_ENTAB_TOP - 0.045, 0.09);
    bayGroup.add(beamMesh, corniceMesh);

    // 2. Secondary 镶边雕槽、散热透气槽孔与中央黄铜关节包箍
    const trimGroup = new THREE.Group();
    trimGroup.name = 'Secondary_EntablatureTrimAndVents';
    const outerTrim = new THREE.Mesh(friezeTrimGeo, materials.brass);
    outerTrim.position.set(0, Y_COL_TOP + 0.082, 0.088);
    trimGroup.add(outerTrim);

    for (const vx of [-0.46, 0.46]) {
      const ventSlot = new THREE.Mesh(ventLouverSlotGeo, materials.iron);
      ventSlot.name = 'Secondary_FriezeReliefSlot';
      ventSlot.position.set(vx, Y_COL_TOP + 0.082, 0.092);
      trimGroup.add(ventSlot);
    }

    const centerStrap = new THREE.Mesh(jointStrapGeo, materials.brass);
    centerStrap.name = 'Secondary_KeystoneBrassStrap';
    centerStrap.position.set(0, Y_COL_TOP + 0.082, 0);
    trimGroup.add(centerStrap);

    // 包箍表面微观铆钉矩阵
    for (const rx of [-0.055, 0.055]) {
      for (const ry of [Y_COL_TOP + 0.042, Y_COL_TOP + 0.122]) {
        const rivOut = new THREE.Mesh(rivetGeo, materials.brass);
        rivOut.position.set(rx, ry, 0.103);
        rivOut.rotation.x = Math.PI / 2;
        const rivIn = new THREE.Mesh(rivetGeo, materials.brass);
        rivIn.position.set(rx, ry, -0.103);
        rivIn.rotation.x = -Math.PI / 2;
        trimGroup.add(rivOut, rivIn);
      }
    }
    bayGroup.add(trimGroup);

    // 3. Secondary 亚麻波浪短帷幔与滚边绳
    const awningSubGroup = new THREE.Group();
    awningSubGroup.name = 'Secondary_LinenValanceGroup';
    awningSubGroup.position.set(0, Y_COL_TOP + 0.01, 0.092);
    const awnMesh = new THREE.Mesh(awningGeo, materials.linen);
    const cordMesh = new THREE.Mesh(awningCordGeo, materials.brass);
    awningSubGroup.add(awnMesh, cordMesh);
    bayGroup.add(awningSubGroup);

    // 4. Secondary & Tertiary 锻铁拱门与卷草拱肩组
    const spandrelGroup = new THREE.Group();
    spandrelGroup.name = 'Secondary_ScrollworkSpandrelGroup';
    spandrelGroup.add(
      new THREE.Mesh(mainArchTubeGeo, materials.iron),
      new THREE.Mesh(topBarTubeGeo, materials.iron),
      new THREE.Mesh(leftScrollGeos.sOuter, materials.iron),
      new THREE.Mesh(leftScrollGeos.sInner, materials.iron),
      new THREE.Mesh(rightScrollGeos.sOuter, materials.iron),
      new THREE.Mesh(rightScrollGeos.sInner, materials.iron)
    );

    for (const side of [-1, 1]) {
      const clamp = new THREE.Mesh(scrollClampGeo, materials.brass);
      clamp.name = 'Secondary_ForgedScrollJointClamp';
      clamp.position.set(side * (archHalfSpan - 0.25), 2.56, 0);
      spandrelGroup.add(clamp);

      const boss = new THREE.Mesh(rosetteGeo, materials.brass);
      boss.name = 'Tertiary_SpandrelRosette';
      boss.position.set(side * (archHalfSpan - 0.13), 2.52, 0);
      spandrelGroup.add(boss);
    }
    bayGroup.add(spandrelGroup);

    archesGroup.add(bayGroup);
  }

  // ============================================================================
  // 9. [Primary + Secondary + Tertiary] 绿锈氧化铜肋拱镂空花格穹顶与星形尖顶
  // ============================================================================
  const domeGroup = new THREE.Group();
  domeGroup.name = 'Primary_FiligreeDomeGroup';
  root.add(domeGroup);

  // 欧式反曲钟形穹顶母线 t ∈ [0, 1]
  const domeProfileCurve = new THREE.CubicBezierCurve(
    new THREE.Vector2(R_EAVE - 0.08, Y_DOME_BASE), // r = 2.67m, y = 2.98m
    new THREE.Vector2(2.44, 3.54),
    new THREE.Vector2(1.28, 3.89),
    new THREE.Vector2(0.36, Y_DRUM_BASE)           // r = 0.36m, y = 4.02m
  );

  const evalDomePoint = (sectorIdx, u, t) => {
    const prof = domeProfileCurve.getPoint(t);
    const a0 = cornerAngle(sectorIdx);
    const a1 = cornerAngle((sectorIdx + 1) % SIDES);

    const pOct0 = new THREE.Vector2(Math.sin(a0), Math.cos(a0)).multiplyScalar(prof.x);
    const pOct1 = new THREE.Vector2(Math.sin(a1), Math.cos(a1)).multiplyScalar(prof.x);
    const pLinear = pOct0.clone().lerp(pOct1, u);

    const aArc = a0 + (u * (Math.PI * 2)) / SIDES;
    const pCircle = new THREE.Vector2(Math.sin(aArc), Math.cos(aArc)).multiplyScalar(prof.x);

    const xz = pLinear.lerp(pCircle, Math.min(1, t * 1.18));
    return new THREE.Vector3(xz.x, prof.y, xz.y);
  };

  // 构建单个八分扇区模板几何，随后通过 8 组旋转对称层级挂载，兼顾高模细节与零冗余内存
  const mainRibPts = [];
  const midRibPts = [];
  for (let k = 0; k <= 24; k++) {
    const t = k / 24;
    mainRibPts.push(evalDomePoint(0, 0, t));
    midRibPts.push(evalDomePoint(0, 0.5, t));
  }
  const mainRibGeo = createFilletedTubeGeometry(mainRibPts, 0.046, 64, 32);
  const midRibGeo = createFilletedTubeGeometry(midRibPts, 0.027, 56, 26);

  // 外檐波浪滴水铜饰管
  const eaveCrestPts = [];
  for (let k = 0; k <= 16; k++) {
    const u = k / 16;
    const basePt = evalDomePoint(0, u, 0);
    const waveY = Math.sin(u * Math.PI * 4) * 0.024;
    eaveCrestPts.push(new THREE.Vector3(basePt.x * 1.03, basePt.y + 0.012 + waveY, basePt.z * 1.03));
  }
  const eaveCrestGeo = createFilletedTubeGeometry(eaveCrestPts, 0.032, 48, 24);

  // 3 层横向铜圈梁
  const purlinTValues = [0.28, 0.58, 0.84];
  const purlinGeos = purlinTValues.map((tRing) => {
    const pts = [];
    for (let k = 0; k <= 14; k++) pts.push(evalDomePoint(0, k / 14, tRing));
    return createFilletedTubeGeometry(pts, 0.024, 36, 24);
  });

  // 扇区内三层交织 S 型镂空花格管
  const latticeTiers = [
    { t0: 0.03, t1: 0.28 },
    { t0: 0.28, t1: 0.58 },
    { t0: 0.58, t1: 0.84 },
  ];
  const sectorLatticeGeos = [];
  const sectorBossTransforms = [];

  for (const { t0, t1 } of latticeTiers) {
    const tm = (t0 + t1) * 0.5;
    for (const [u0, u1] of [
      [0.0, 0.5],
      [0.5, 1.0],
    ]) {
      const um = (u0 + u1) * 0.5;
      const diag1 = [
        evalDomePoint(0, u0, t0),
        evalDomePoint(0, THREE.MathUtils.lerp(u0, um, 0.55), THREE.MathUtils.lerp(t0, tm, 0.45)),
        evalDomePoint(0, um, tm),
        evalDomePoint(0, THREE.MathUtils.lerp(um, u1, 0.45), THREE.MathUtils.lerp(tm, t1, 0.55)),
        evalDomePoint(0, u1, t1),
      ];
      const diag2 = [
        evalDomePoint(0, u1, t0),
        evalDomePoint(0, THREE.MathUtils.lerp(u1, um, 0.55), THREE.MathUtils.lerp(t0, tm, 0.45)),
        evalDomePoint(0, um, tm),
        evalDomePoint(0, THREE.MathUtils.lerp(um, u0, 0.45), THREE.MathUtils.lerp(tm, t1, 0.55)),
        evalDomePoint(0, u0, t1),
      ];
      sectorLatticeGeos.push(createFilletedTubeGeometry(diag1, 0.019, 36, 22));
      sectorLatticeGeos.push(createFilletedTubeGeometry(diag2, 0.019, 36, 22));

      // 记录交叉点表面法向以精准贴合四瓣雕花圆扣
      const centerPt = evalDomePoint(0, um, tm);
      const du = evalDomePoint(0, Math.min(1, um + 0.02), tm).sub(centerPt);
      const dt = evalDomePoint(0, um, Math.min(1, tm + 0.02)).sub(centerPt);
      const normal = new THREE.Vector3().crossVectors(du, dt).normalize();
      if (normal.y < 0) normal.negate();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      sectorBossTransforms.push({ pos: centerPt, quat: q });
    }
  }

  // 主铜肋上的黄铜压条鞍座节环
  const ribSaddleGeo = trackGeo(new THREE.TorusGeometry(0.048, 0.014, 28, 40), 3.0);
  const ribBandPositions = [0.08, 0.34, 0.62, 0.88].map((t) => {
    const pt = evalDomePoint(0, 0, t);
    const nextPt = evalDomePoint(0, 0, Math.min(1, t + 0.03));
    const tan = nextPt.sub(pt).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    return { pos: pt, quat };
  });

  for (let i = 0; i < SIDES; i++) {
    const sectorGroup = new THREE.Group();
    sectorGroup.name = `DomeSectorAssembly_${i}`;
    sectorGroup.rotation.y = (i * Math.PI * 2) / SIDES;

    sectorGroup.add(
      new THREE.Mesh(mainRibGeo, materials.copper),
      new THREE.Mesh(midRibGeo, materials.copper),
      new THREE.Mesh(eaveCrestGeo, materials.copper)
    );

    for (const pGeo of purlinGeos) {
      sectorGroup.add(new THREE.Mesh(pGeo, materials.copper));
    }

    const filigreeSubGroup = new THREE.Group();
    filigreeSubGroup.name = 'Secondary_FiligreeLattice';
    for (const lGeo of sectorLatticeGeos) {
      filigreeSubGroup.add(new THREE.Mesh(lGeo, materials.copper));
    }
    sectorGroup.add(filigreeSubGroup);

    const ornamentSubGroup = new THREE.Group();
    ornamentSubGroup.name = 'Tertiary_DomeRibHardware';
    for (const { pos, quat } of ribBandPositions) {
      const saddle = new THREE.Mesh(ribSaddleGeo, materials.brass);
      saddle.position.copy(pos);
      saddle.quaternion.copy(quat);
      ornamentSubGroup.add(saddle);
    }
    for (const { pos, quat } of sectorBossTransforms) {
      const boss = new THREE.Mesh(rosetteGeo, materials.brass);
      boss.position.copy(pos);
      boss.quaternion.copy(quat);
      ornamentSubGroup.add(boss);
    }
    sectorGroup.add(ornamentSubGroup);

    domeGroup.add(sectorGroup);
  }

  // Secondary & Tertiary 顶部通风百叶灯笼冠座与八芒星琉璃尖顶 (y = 3.98m ~ 4.60m)
  const crownGroup = new THREE.Group();
  crownGroup.name = 'Secondary_CupolaLanternAndFinialGroup';
  domeGroup.add(crownGroup);

  // 氧化铜收口圆顶鼓座 (LatheGeometry 64 段)
  const cupolaDrumGeo = createSmoothLatheGeometry(
    [
      new THREE.Vector2(0.0, 3.98),
      new THREE.Vector2(0.39, 3.99),
      new THREE.Vector2(0.41, 4.03),
      new THREE.Vector2(0.35, 4.07),
      new THREE.Vector2(0.34, 4.16), // 鼓座散热百叶区
      new THREE.Vector2(0.37, 4.19),
      new THREE.Vector2(0.24, 4.24),
      new THREE.Vector2(0.14, 4.27),
      new THREE.Vector2(0.0, 4.28),
    ],
    64,
    { minAO: 0.68, mode: 'crevice' }
  );
  const cupolaDrumMesh = new THREE.Mesh(cupolaDrumGeo, materials.copper);
  cupolaDrumMesh.name = 'Secondary_CupolaVentDrum';
  crownGroup.add(cupolaDrumMesh);

  // 鼓座一圈 8 组散热百叶凹槽与铆钉环
  const drumLouverGeo = trackGeo(new RoundedBoxGeometry(0.11, 0.058, 0.032, 6, 0.009), 3.0);
  for (let k = 0; k < 8; k++) {
    const ka = (k / 8) * Math.PI * 2;
    const louver = new THREE.Mesh(drumLouverGeo, materials.iron);
    louver.name = `Secondary_LanternVentLouver_${k}`;
    louver.position.set(Math.sin(ka) * 0.342, 4.115, Math.cos(ka) * 0.342);
    louver.rotation.y = ka;
    crownGroup.add(louver);
  }
  for (let rIdx = 0; rIdx < 16; rIdx++) {
    const ra = (rIdx / 16) * Math.PI * 2;
    const riv = new THREE.Mesh(rivetGeo, materials.brass);
    riv.position.set(Math.sin(ra) * 0.408, 4.03, Math.cos(ra) * 0.408);
    riv.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(Math.sin(ra), 0, Math.cos(ra))
    );
    crownGroup.add(riv);
  }

  // 黄铜车削尖顶基座针杆 (y = 4.25 ~ 4.38m)
  const finialStemGeo = createSmoothLatheGeometry(
    [
      new THREE.Vector2(0.0, 4.24),
      new THREE.Vector2(0.16, 4.25),
      new THREE.Vector2(0.175, 4.28),
      new THREE.Vector2(0.068, 4.31),
      new THREE.Vector2(0.088, 4.34),
      new THREE.Vector2(0.038, 4.37),
      new THREE.Vector2(0.0, 4.38),
    ],
    48,
    { minAO: 0.7, mode: 'crevice' }
  );
  crownGroup.add(new THREE.Mesh(finialStemGeo, materials.brass));

  // Tertiary 倒角圆润八芒星黄铜外框 + 中央透光琥珀琉璃星核 (顶点严格收于 y = 4.60m)
  const starShape = new THREE.Shape();
  const starTips = 8;
  const outerStarR = 0.128;
  const innerStarR = 0.056;
  const starVerts = [];
  for (let s = 0; s < starTips * 2; s++) {
    const r = s % 2 === 0 ? outerStarR : innerStarR;
    const ang = (s * Math.PI) / starTips - Math.PI / 2;
    starVerts.push(new THREE.Vector2(Math.cos(ang) * r, Math.sin(ang) * r));
  }
  for (let s = 0; s < starVerts.length; s++) {
    const prev = starVerts[(s - 1 + starVerts.length) % starVerts.length];
    const curr = starVerts[s];
    const next = starVerts[(s + 1) % starVerts.length];
    const p1 = curr.clone().lerp(prev, 0.18);
    const p2 = curr.clone().lerp(next, 0.18);
    if (s === 0) starShape.moveTo(p1.x, p1.y);
    else starShape.lineTo(p1.x, p1.y);
    starShape.quadraticCurveTo(curr.x, curr.y, p2.x, p2.y);
  }
  starShape.closePath();

  // 中心圆形镂空镶嵌透光琥珀宝石
  const jewelHole = new THREE.Path();
  jewelHole.absarc(0, 0, 0.036, 0, Math.PI * 2, true);
  starShape.holes.push(jewelHole);

  const starGeo = trackGeo(
    new THREE.ExtrudeGeometry(starShape, {
      depth: 0.03,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.009,
      bevelSegments: 6,
    }),
    3.0
  );
  starGeo.translate(0, 0, -0.015);
  applyVertexAO(starGeo, { minAO: 0.74, mode: 'radial' });

  const starGroup = new THREE.Group();
  starGroup.name = 'Tertiary_BrassStarFinial';
  starGroup.position.set(0, 4.463, 0); // 4.463 + 0.128 + 0.009 bevel = 4.600m 精准总高

  const starMain = new THREE.Mesh(starGeo, materials.brass);
  const starCross = new THREE.Mesh(starGeo, materials.brass);
  starCross.rotation.y = Math.PI / 2;
  starCross.scale.set(0.72, 0.72, 0.72);

  // 高透光车削琥珀太阳石星核 (MeshPhysicalMaterial transmission: 0.88)
  const sunstoneJewelGeo = createSmoothLatheGeometry(
    [
      new THREE.Vector2(0.0, -0.044),
      new THREE.Vector2(0.032, -0.03),
      new THREE.Vector2(0.044, 0.0),
      new THREE.Vector2(0.032, 0.03),
      new THREE.Vector2(0.0, 0.044),
    ],
    40,
    { minAO: 0.9, mode: 'radial' }
  );
  const jewelMesh = new THREE.Mesh(sunstoneJewelGeo, materials.amberJewel);
  jewelMesh.name = 'Tertiary_TranslucentSunstoneCore';

  starGroup.add(starMain, starCross, jewelMesh);
  crownGroup.add(starGroup);

  // ============================================================================
  // 10. [Tertiary] 上檐局部攀援柔和粉红/奶油玫瑰与鼠尾草绿藤蔓组
  // ============================================================================
  const floralGroup = new THREE.Group();
  floralGroup.name = 'Tertiary_EaveRosesGroup';
  root.add(floralGroup);

  // 弧面拱起有机叶片几何 (ExtrudeGeometry + 曲面弯曲变形，无尖锐三角锥感)
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.032, 0.024, 0.036, 0.072, 0, 0.112);
  leafShape.bezierCurveTo(-0.036, 0.072, -0.032, 0.024, 0, 0);
  const rawLeafGeo = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.007,
    curveSegments: 32,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 4,
  });
  // 对叶片施加自然下垂弧度弯曲
  const lPos = rawLeafGeo.attributes.position;
  for (let v = 0; v < lPos.count; v++) {
    const ly = lPos.getY(v);
    const lx = lPos.getX(v);
    const bendZ = -Math.pow(Math.max(0, ly) / 0.112, 1.8) * 0.026 + Math.abs(lx) * 0.18;
    lPos.setZ(v, lPos.getZ(v) + bendZ);
  }
  applyVertexAO(rawLeafGeo, { minAO: 0.68, mode: 'bottom' });
  const sculptedLeafGeo = trackGeo(rawLeafGeo, 4.0);

  // 车削杯状有机花瓣几何 + 螺旋层叠玫瑰花簇构建器
  const rawPetalGeo = createSmoothLatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.018, 0.008),
      new THREE.Vector2(0.032, 0.028),
      new THREE.Vector2(0.028, 0.052),
      new THREE.Vector2(0.014, 0.062),
      new THREE.Vector2(0.0, 0.058),
    ],
    32,
    { minAO: 0.62, mode: 'bottom' }
  );
  // 压扁为自然微卷杯状单瓣
  rawPetalGeo.scale(1.0, 0.95, 0.36);
  rawPetalGeo.computeVertexNormals();

  const createLayeredRoseBloom = (isCream, scale = 1.0) => {
    const bloom = new THREE.Group();
    bloom.name = isCream ? 'ButtercreamRoseBloom' : 'PeachPinkRoseBloom';
    const mat = isCream ? materials.roseCream : materials.rosePink;
    const goldenAngle = 2.399963; // 137.5° 黄金角螺旋排布花瓣

    for (let p = 0; p < 11; p++) {
      const petal = new THREE.Mesh(rawPetalGeo, mat);
      const t = p / 10;
      const tilt = 0.22 + t * 0.78;
      const rad = 0.004 + t * 0.024;
      const ang = p * goldenAngle;
      petal.position.set(Math.cos(ang) * rad, (1 - t) * 0.012, Math.sin(ang) * rad);
      petal.rotation.order = 'YXZ';
      petal.rotation.y = -ang + Math.PI / 2;
      petal.rotation.x = tilt;
      const s = (0.62 + t * 0.48) * scale;
      petal.scale.set(s, s, s);
      bloom.add(petal);
    }

    // 花萼托底
    const calyx = new THREE.Mesh(sculptedLeafGeo, materials.vine);
    calyx.scale.set(0.65 * scale, 0.55 * scale, 0.65 * scale);
    calyx.rotation.x = Math.PI * 0.6;
    bloom.add(calyx);

    return bloom;
  };

  // 仅在 4 处上檐角落布置轻盈攀援玫瑰藤蔓，保持下部立柱干净通透
  const floralCornerIndices = [0, 2, 5, 7];
  for (let idx = 0; idx < floralCornerIndices.length; idx++) {
    const cIdx = floralCornerIndices[idx];
    const a = cornerAngle(cIdx);
    const radial = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const tangent = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    const anchor = radial.clone().multiplyScalar(R_COL + 0.15);

    const clusterGroup = new THREE.Group();
    clusterGroup.name = `EaveVineCluster_${cIdx}`;

    const mainVinePts = [
      anchor.clone().addScaledVector(tangent, -0.38).setY(2.58),
      anchor.clone().addScaledVector(tangent, -0.14).addScaledVector(radial, 0.06).setY(2.75),
      anchor.clone().addScaledVector(radial, 0.15).setY(2.94),
      anchor.clone().addScaledVector(radial, 0.09).addScaledVector(tangent, 0.25).setY(3.14),
      anchor.clone().addScaledVector(tangent, 0.5).addScaledVector(radial, 0.04).setY(2.87),
    ];
    const mainVineGeo = createFilletedTubeGeometry(mainVinePts, 0.019, 48, 22);
    clusterGroup.add(new THREE.Mesh(mainVineGeo, materials.vine));

    // 纤细卷须分枝 (Secondary Tendril)
    const tendrilPts = [
      mainVinePts[2].clone(),
      mainVinePts[2].clone().addScaledVector(radial, 0.09).setY(3.04),
      mainVinePts[2].clone().addScaledVector(radial, 0.04).addScaledVector(tangent, -0.12).setY(3.16),
    ];
    const tendrilGeo = createFilletedTubeGeometry(tendrilPts, 0.01, 32, 18);
    clusterGroup.add(new THREE.Mesh(tendrilGeo, materials.vine));

    const vineCurve = new THREE.CatmullRomCurve3(mainVinePts);
    for (let s = 1; s <= 8; s++) {
      const t = s / 9;
      const pt = vineCurve.getPointAt(t);
      const tan = vineCurve.getTangentAt(t);

      const leaf = new THREE.Mesh(sculptedLeafGeo, materials.vine);
      leaf.position.copy(pt).addScaledVector(radial, 0.024);
      const leafDir = tan
        .clone()
        .add(new THREE.Vector3(0, s % 2 === 0 ? 0.55 : -0.55, 0))
        .addScaledVector(radial, 0.45)
        .normalize();
      leaf.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), leafDir);
      clusterGroup.add(leaf);

      if (s === 2 || s === 5 || s === 7) {
        const isCream = (idx + s) % 3 === 0;
        const rose = createLayeredRoseBloom(isCream, s === 5 ? 1.18 : 0.94);
        rose.position.copy(pt).addScaledVector(radial, 0.042);
        rose.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          radial.clone().add(new THREE.Vector3(0, 0.35, 0)).normalize()
        );
        clusterGroup.add(rose);
      }
    }

    floralGroup.add(clusterGroup);
  }

  // ============================================================================
  // 11. 全局法线校验、全链路阴影开启与零平面精准对齐
  // ============================================================================
  root.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.geometry && !child.geometry.attributes.normal) {
        child.geometry.computeVertexNormals();
      }
    }
  });

  // 严格保证整体最低点贴合 y = 0 平面
  const finalBounds = new THREE.Box3().setFromObject(root);
  if (Math.abs(finalBounds.min.y) > 1e-5) {
    root.position.y -= finalBounds.min.y;
  }

  const alignedBounds = new THREE.Box3().setFromObject(root);
  root.userData.dimensions = {
    width: +(alignedBounds.max.x - alignedBounds.min.x).toFixed(3),
    depth: +(alignedBounds.max.z - alignedBounds.min.z).toFixed(3),
    height: +(alignedBounds.max.y - alignedBounds.min.y).toFixed(3),
  };

  root.userData.dispose = () => {
    disposableGeometries.forEach((g) => g.dispose());
    disposableMaterials.forEach((m) => m.dispose());
    disposableTextures.forEach((t) => t.dispose());
  };

  return root;
}

// ==============================================================================
// 内部几何辅助工具：顶点 AO 烘焙、三平面等比 UV 映射与非索引缓冲合并
// ==============================================================================

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * 为几何体写入平滑的顶点环境光遮蔽颜色 (vertexColors)，强化凹槽、接缝与底部体积感
 */
function applyVertexAO(geometry, { minAO = 0.7, mode = 'bottom' } = {}) {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const pos = geometry.attributes.position;
  const spanY = Math.max(1e-4, bb.max.y - bb.min.y);
  const maxR = Math.max(
    1e-4,
    Math.hypot(Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x)), Math.max(Math.abs(bb.min.z), Math.abs(bb.max.z)))
  );

  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = (y - bb.min.y) / spanY;
    const nr = Math.hypot(x, z) / maxR;

    let factor = 1.0;
    if (mode === 'bottom') {
      factor = THREE.MathUtils.lerp(minAO, 1.0, Math.pow(ny, 0.55));
    } else if (mode === 'top') {
      factor = THREE.MathUtils.lerp(1.0, minAO, Math.pow(ny, 1.6));
    } else if (mode === 'crevice') {
      // 车削件内凹径向处与底端同时加深 AO
      const radialShade = THREE.MathUtils.lerp(minAO, 1.0, Math.min(1, nr * 1.12));
      const baseShade = THREE.MathUtils.lerp(0.84, 1.0, Math.min(1, ny * 3.0));
      factor = radialShade * baseShade;
    } else {
      factor = THREE.MathUtils.lerp(minAO, 1.0, Math.min(1, 0.35 + nr * 0.65));
    }

    // 暖调微环境遮蔽，避免死黑脏灰
    colors[i * 3] = factor;
    colors[i * 3 + 1] = factor * 0.985;
    colors[i * 3 + 2] = factor * 0.965;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * 基于法向主轴的三平面投影 UV 归一化，防止 ExtrudeGeometry 倒角面贴图拉伸
 */
function applyBoxProjectedUVs(geometry, scale = 1.0) {
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * scale;
    const y = pos.getY(i) * scale;
    const z = pos.getZ(i) * scale;
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x;
      uvs[i * 2 + 1] = z;
    } else if (nx >= ny && nx >= nz) {
      uvs[i * 2] = z;
      uvs[i * 2 + 1] = y;
    } else {
      uvs[i * 2] = x;
      uvs[i * 2 + 1] = y;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * 合并封口管件与端盖的轻量级无外部依赖工具
 */
function mergeGeometriesClean(geometries) {
  let total = 0;
  const nonIndexed = geometries.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g.clone();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    total += ni.attributes.position.count;
    return ni;
  });

  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  let offset = 0;
  for (const g of nonIndexed) {
    positions.set(g.attributes.position.array, offset);
    normals.set(g.attributes.normal.array, offset);
    offset += g.attributes.position.array.length;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}
