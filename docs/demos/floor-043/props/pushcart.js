import * as THREE from './lite-three.js';
import { RoundedBoxGeometry } from './rounded-box.js';

/**
 * 高精度欧式奇幻市集「花卉与蜂蜜糕点手推车」程序化 3D 资产生成器
 * 尺寸锁定：~2.20m (长/X) × ~1.10m (宽/Z) × ~2.30m (高/Y)，底部严格贴合 y = 0 平面
 *
 * @param {Object} [options]
 * @param {number} [options.seed=43] - 确定性随机种子 (致敬 SAO Floor 43)
 * @param {number} [options.maxAnisotropy=8] - 贴图各向异性过滤等级
 * @returns {THREE.Group} 具备 Primary/Secondary/Tertiary 完整层级的 Group
 */
export function createMarketPushcart(options = {}) {
  const { seed = 43, maxAnisotropy = 8 } = options;

  // 确定性伪随机数生成器 (Mulberry32)
  let rngState = seed >>> 0;
  const rand = () => {
    rngState += 0x6d2b79f5;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // 值噪声与分形布朗运动 (FBM)，用于生成细腻自然的木纹、铜锈与岩石微孔
  const hash2D = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 17.3) * 43758.5453123;
    return n - Math.floor(n);
  };
  const noise2D = (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2D(ix, iy);
    const b = hash2D(ix + 1, iy);
    const c = hash2D(ix, iy + 1);
    const d = hash2D(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const fbm = (x, y, octaves = 4) => {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      val += amp * noise2D(x * freq, y * freq);
      freq *= 2.02;
      amp *= 0.5;
    }
    return val;
  };

  // 资源追踪池，支持一键零泄漏销毁
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const trackGeo = (g) => { geometries.add(g); return g; };
  const trackMat = (m) => { materials.add(m); return m; };
  const trackTex = (t) => { if (t) textures.add(t); return t; };

  // ============================================================================
  // 1. OffscreenCanvas 程序化三通道贴图引擎 (map + roughnessMap + bumpMap)
  // ============================================================================
  function createOffscreenSurface(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(w, h);
    }
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    return null;
  }

  /**
   * 一次性像素级合成 Color Map、Roughness Map 与 Bump Map
   */
  function buildPBRTextureSet(size, pixelShaderFn, repeatX = 1, repeatY = 1) {
    const colorCanvas = createOffscreenSurface(size, size);
    const roughCanvas = createOffscreenSurface(size, size);
    const bumpCanvas = createOffscreenSurface(size, size);
    if (!colorCanvas) return { map: null, roughnessMap: null, bumpMap: null };

    const cCtx = colorCanvas.getContext('2d');
    const rCtx = roughCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');

    const cImg = cCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;
        const { r, g, b, rough, bump } = pixelShaderFn(u, v, x, y, size);

        cImg.data[idx] = Math.min(255, Math.max(0, r));
        cImg.data[idx + 1] = Math.min(255, Math.max(0, g));
        cImg.data[idx + 2] = Math.min(255, Math.max(0, b));
        cImg.data[idx + 3] = 255;

        const rv = Math.min(255, Math.max(0, rough * 255));
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
        rImg.data[idx + 3] = 255;

        const bv = Math.min(255, Math.max(0, bump * 255));
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    const wrapConfig = (tex, isSRGB) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.anisotropy = maxAnisotropy;
      tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.needsUpdate = true;
      return trackTex(tex);
    };

    return {
      map: wrapConfig(new THREE.CanvasTexture(colorCanvas), true),
      roughnessMap: wrapConfig(new THREE.CanvasTexture(roughCanvas), false),
      bumpMap: wrapConfig(new THREE.CanvasTexture(bumpCanvas), false),
    };
  }

  // (A) 深栗色雕花实木纹理 (#5E3522) - 年轮曲线、木孔导管与边缘温润暗角
  const chestnutTex = buildPBRTextureSet(256, (u, v) => {
    const warp = fbm(u * 4, v * 4, 3) * 0.18;
    const rings = Math.sin((v * 18 + warp * 12) * Math.PI);
    const grain = rings * 0.5 + 0.5;
    const pores = noise2D(u * 90, v * 24) > 0.82 ? -0.15 : 0.0;
    const edgeAO = 0.86 + 0.14 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI);

    const shade = (0.78 + grain * 0.32 + pores) * edgeAO;
    return {
      r: 94 * shade,
      g: 53 * shade,
      b: 34 * shade,
      rough: 0.55 + (1 - grain) * 0.25 - pores * 0.4,
      bump: 0.5 + grain * 0.3 + pores,
    };
  }, 1, 1);

  // (B) 暖拉丝黄铜纹理 (#ECAF62) - 定向拉丝、工匠细微划痕与边缘光泽变化
  const brassTex = buildPBRTextureSet(256, (u, v) => {
    const brush = noise2D(u * 140, v * 8) * 0.6 + noise2D(u * 260, v * 12) * 0.4;
    const scratch = Math.abs(Math.sin((u * 35 + v * 28 + fbm(u * 6, v * 6) * 3) * Math.PI)) > 0.992 ? 0.22 : 0;
    const patina = fbm(u * 7, v * 7, 3);
    const lum = 0.88 + brush * 0.16 + scratch * 0.1 - (1 - patina) * 0.12;
    return {
      r: 236 * lum,
      g: 175 * lum,
      b: 98 * lum,
      rough: 0.22 + (1 - brush) * 0.18 + scratch * 0.25 + (1 - patina) * 0.12,
      bump: 0.45 + brush * 0.35 - scratch * 0.3,
    };
  }, 2, 2);

  // (C) 绿锈氧化古铜纹理 (#51AFA1) - 斑驳铜绿氧化层与古铜磨损露底
  const verdigrisTex = buildPBRTextureSet(256, (u, v) => {
    const n = fbm(u * 8, v * 8, 4);
    const micro = noise2D(u * 64, v * 64);
    const wearMask = n > 0.63 ? (n - 0.63) * 2.4 : 0; // 局部露出暖古铜基底
    const r = (81 * (1 - wearMask) + 158 * wearMask) * (0.88 + micro * 0.2);
    const g = (175 * (1 - wearMask) + 112 * wearMask) * (0.88 + micro * 0.2);
    const b = (161 * (1 - wearMask) + 74 * wearMask) * (0.88 + micro * 0.2);
    return {
      r, g, b,
      rough: 0.68 - wearMask * 0.32 + micro * 0.14,
      bump: 0.4 + n * 0.4 + micro * 0.2,
    };
  }, 2, 2);

  // (D) 暖奶油石灰岩纹理 (#EAD1AD) - 矿物微晶、沉积细气孔与柔和云斑
  const limestoneTex = buildPBRTextureSet(256, (u, v) => {
    const cloud = fbm(u * 6, v * 6, 4);
    const speckle = noise2D(u * 85, v * 85);
    const pit = speckle < 0.12 ? -0.18 : 0;
    const tone = 0.90 + cloud * 0.14 + pit * 0.5;
    return {
      r: 234 * tone,
      g: 209 * tone,
      b: 173 * tone,
      rough: 0.72 + (1 - cloud) * 0.16 - pit * 0.5,
      bump: 0.55 + cloud * 0.25 + pit,
    };
  }, 1, 1);

  // (E) 奶油与赭黄条纹粗纺亚麻纹理 - 经纬纱线交织凹凸与布面柔和暗角
  const stripedLinenTex = buildPBRTextureSet(256, (u, v) => {
    const stripeIdx = Math.floor(u * 8);
    const stripeBlend = Math.abs(((u * 8) % 1) - 0.5) * 2;
    const isCream = stripeIdx % 2 === 0;
    const warp = Math.sin(u * 220 * Math.PI) * 0.5 + 0.5;
    const weft = Math.sin(v * 220 * Math.PI) * 0.5 + 0.5;
    const weave = (warp * 0.5 + weft * 0.5);
    const fiberNoise = fbm(u * 24, v * 24, 3) * 0.08;
    const seamAO = stripeBlend > 0.92 ? 0.94 : 1.0;

    const baseR = isCream ? 245 : 216;
    const baseG = isCream ? 233 : 152;
    const baseB = isCream ? 209 : 74;
    const factor = (0.91 + weave * 0.11 + fiberNoise) * seamAO;

    return {
      r: baseR * factor,
      g: baseG * factor,
      b: baseB * factor,
      rough: 0.82 + (1 - weave) * 0.14,
      bump: 0.35 + weave * 0.55,
    };
  }, 2, 1);

  // (F) 手工拉坯赤陶与交错藤编纹理
  const terracottaTex = buildPBRTextureSet(128, (u, v) => {
    const wheelLines = Math.sin(v * 46 * Math.PI) * 0.5 + 0.5;
    const clayGrit = noise2D(u * 70, v * 70);
    const baseAO = 0.78 + 0.22 * Math.pow(v, 0.35); // 盆底微暗湿润感
    const k = (0.88 + wheelLines * 0.08 + clayGrit * 0.1) * baseAO;
    return {
      r: 198 * k,
      g: 107 * k,
      b: 73 * k,
      rough: 0.72 + clayGrit * 0.2,
      bump: 0.4 + wheelLines * 0.35 + clayGrit * 0.25,
    };
  }, 1, 1);

  const wickerTex = buildPBRTextureSet(256, (u, v) => {
    const cols = 12;
    const rows = 16;
    const gx = (u * cols) % 1;
    const gy = (v * rows) % 1;
    const rowIdx = Math.floor(v * rows);
    const shiftedX = ((u * cols + (rowIdx % 2) * 0.5) % 1);
    const arch = Math.sin(shiftedX * Math.PI) * Math.sin(gy * Math.PI);
    const grain = noise2D(u * 90, v * 30) * 0.12;
    const shade = 0.62 + arch * 0.46 + grain;
    return {
      r: 196 * shade,
      g: 142 * shade,
      b: 82 * shade,
      rough: 0.64 + (1 - arch) * 0.3,
      bump: 0.2 + arch * 0.75,
    };
  }, 2, 2);

  // (G) 烘焙蜂蜜蛋糕气孔焦糖肌理与植物柔脉纹理
  const bakeryTex = buildPBRTextureSet(128, (u, v) => {
    const crumb = fbm(u * 18, v * 18, 3);
    const crustGrad = 0.82 + 0.24 * Math.sin(v * Math.PI);
    const s = (0.86 + crumb * 0.22) * crustGrad;
    return {
      r: 222 * s,
      g: 142 * s,
      b: 42 * s,
      rough: 0.32 + (1 - crumb) * 0.25,
      bump: 0.4 + crumb * 0.45,
    };
  }, 1, 1);

  const botanicalTex = buildPBRTextureSet(128, (u, v) => {
    const veins = Math.abs(Math.sin((u * 12 + v * 6) * Math.PI));
    const cell = noise2D(u * 60, v * 60) * 0.1;
    const s = 0.90 + veins * 0.10 + cell;
    return {
      r: 255 * s,
      g: 255 * s,
      b: 255 * s,
      rough: 0.48 + (1 - veins) * 0.22,
      bump: 0.35 + veins * 0.45 + cell,
    };
  }, 1, 1);

  // ============================================================================
  // 2. 物理材质库 (MeshPhysicalMaterial + VertexColors AO 支持)
  // ============================================================================
  const mats = {
    chestnutWood: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: chestnutTex.map,
      roughnessMap: chestnutTex.roughnessMap,
      bumpMap: chestnutTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.68,
      metalness: 0.02,
      clearcoat: 0.18,
      clearcoatRoughness: 0.55,
      vertexColors: true,
    })),
    darkCarvedWood: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xd8c2b4, // 在深栗色贴图基础上加深雕刻框线层次
      map: chestnutTex.map,
      roughnessMap: chestnutTex.roughnessMap,
      bumpMap: chestnutTex.bumpMap,
      bumpScale: 0.005,
      roughness: 0.72,
      metalness: 0.03,
      clearcoat: 0.14,
      clearcoatRoughness: 0.60,
      vertexColors: true,
    })),
    brushedBrass: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: brassTex.map,
      roughnessMap: brassTex.roughnessMap,
      bumpMap: brassTex.bumpMap,
      bumpScale: 0.0025,
      roughness: 0.30,
      metalness: 0.88,
      clearcoat: 0.28,
      clearcoatRoughness: 0.24,
      vertexColors: true,
    })),
    verdigrisCopper: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: verdigrisTex.map,
      roughnessMap: verdigrisTex.roughnessMap,
      bumpMap: verdigrisTex.bumpMap,
      bumpScale: 0.0035,
      roughness: 0.58,
      metalness: 0.52,
      clearcoat: 0.12,
      clearcoatRoughness: 0.65,
      vertexColors: true,
    })),
    creamLimestone: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: limestoneTex.map,
      roughnessMap: limestoneTex.roughnessMap,
      bumpMap: limestoneTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.82,
      metalness: 0.0,
      sheen: 0.15,
      sheenColor: new THREE.Color(0xfff5e4),
      vertexColors: true,
    })),
    stripedLinen: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: stripedLinenTex.map,
      roughnessMap: stripedLinenTex.roughnessMap,
      bumpMap: stripedLinenTex.bumpMap,
      bumpScale: 0.003,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.45,
      sheenRoughness: 0.80,
      sheenColor: new THREE.Color(0xfff6e5),
      vertexColors: true,
    })),
    creamNapkinLinen: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xf7eedc,
      map: botanicalTex.map,
      roughnessMap: stripedLinenTex.roughnessMap,
      bumpMap: stripedLinenTex.bumpMap,
      bumpScale: 0.0025,
      roughness: 0.90,
      sheen: 0.42,
      sheenColor: new THREE.Color(0xffffff),
      side: THREE.DoubleSide,
      vertexColors: true,
    })),
    terracotta: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: terracottaTex.map,
      roughnessMap: terracottaTex.roughnessMap,
      bumpMap: terracottaTex.bumpMap,
      bumpScale: 0.0035,
      roughness: 0.78,
      metalness: 0.0,
      vertexColors: true,
    })),
    richSoil: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x432b1d,
      map: limestoneTex.map,
      roughnessMap: limestoneTex.roughnessMap,
      bumpMap: limestoneTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.95,
      vertexColors: true,
    })),
    wicker: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: wickerTex.map,
      roughnessMap: wickerTex.roughnessMap,
      bumpMap: wickerTex.bumpMap,
      bumpScale: 0.006,
      roughness: 0.76,
      clearcoat: 0.10,
      vertexColors: true,
    })),
    sageFoliage: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x8da883,
      map: botanicalTex.map,
      roughnessMap: botanicalTex.roughnessMap,
      bumpMap: botanicalTex.bumpMap,
      bumpScale: 0.002,
      roughness: 0.65,
      sheen: 0.28,
      sheenColor: new THREE.Color(0xc4dbb8),
      vertexColors: true,
    })),
    petalPeach: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xf7b2ad,
      map: botanicalTex.map,
      roughnessMap: botanicalTex.roughnessMap,
      bumpMap: botanicalTex.bumpMap,
      bumpScale: 0.0015,
      roughness: 0.52,
      sheen: 0.55,
      sheenColor: new THREE.Color(0xffe3df),
      vertexColors: true,
    })),
    petalLilac: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xcbb8ec,
      map: botanicalTex.map,
      roughnessMap: botanicalTex.roughnessMap,
      bumpMap: botanicalTex.bumpMap,
      bumpScale: 0.0015,
      roughness: 0.52,
      sheen: 0.55,
      sheenColor: new THREE.Color(0xefe6ff),
      vertexColors: true,
    })),
    petalButtercream: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xfff1cf,
      map: botanicalTex.map,
      roughnessMap: botanicalTex.roughnessMap,
      bumpMap: botanicalTex.bumpMap,
      bumpScale: 0.0015,
      roughness: 0.50,
      sheen: 0.55,
      sheenColor: new THREE.Color(0xffffff),
      vertexColors: true,
    })),
    flowerStamen: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xf2bc4e,
      map: botanicalTex.map,
      roughnessMap: botanicalTex.roughnessMap,
      bumpMap: botanicalTex.bumpMap,
      bumpScale: 0.002,
      roughness: 0.45,
      vertexColors: true,
    })),
    honeyCakeCrumb: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: bakeryTex.map,
      roughnessMap: bakeryTex.roughnessMap,
      bumpMap: bakeryTex.bumpMap,
      bumpScale: 0.003,
      roughness: 0.36,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
      vertexColors: true,
    })),
    amberHoneyGlaze: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xf4ae38,
      map: bakeryTex.map,
      roughnessMap: bakeryTex.roughnessMap,
      bumpMap: bakeryTex.bumpMap,
      bumpScale: 0.001,
      roughness: 0.12,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.52,
      vertexColors: true,
    })),
    artisanBlownGlass: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xf2fbf9,
      map: botanicalTex.map,
      roughnessMap: brassTex.roughnessMap,
      bumpMap: brassTex.bumpMap,
      bumpScale: 0.0006,
      roughness: 0.06,
      metalness: 0.0,
      transmission: 0.92,
      thickness: 0.022,
      ior: 1.50,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      vertexColors: true,
    })),
  };

  // ============================================================================
  // 3. 高级几何构造器与顶点环境光遮蔽 (Vertex AO) 工具集
  //    【严禁使用 BoxGeometry / CylinderGeometry】
  // ============================================================================

  /**
   * 为任意 BufferGeometry 烘焙平滑顶点 AO (模拟底部接地暗部与内凹缝隙体积感)
   */
  function bakeVertexAO(geo, { bottomDarken = 0.24, cavityDarken = 0.14 } = {}) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const spanY = Math.max(1e-4, bb.max.y - bb.min.y);
    const center = new THREE.Vector3();
    bb.getCenter(center);
    const maxRadius = Math.max(1e-4, bb.min.distanceTo(bb.max) * 0.5);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const normY = (v.y - bb.min.y) / spanY; // 0 (底) -> 1 (顶)
      const radialRatio = v.distanceTo(center) / maxRadius; // 越靠近内凹中心 AO 略深

      const ao = THREE.MathUtils.clamp(
        1.0 - bottomDarken * Math.pow(1.0 - normY, 1.8) - cavityDarken * (1.0 - Math.min(1.0, radialRatio)),
        0.64,
        1.0
      );
      // 暖调环境光遮蔽 (避免纯灰黑脏感，契合吉卜力手绘暖色阴影)
      colors[i * 3] = ao;
      colors[i * 3 + 1] = ao * 0.985;
      colors[i * 3 + 2] = ao * 0.965;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return trackGeo(geo);
  }

  /**
   * 高细分圆角块体 (RoundedBoxGeometry 封装，segments >= 8)
   */
  function createFilletedBlock(w, h, d, radius = 0.010, smoothness = 8, aoOpts) {
    const safeR = Math.min(radius, w * 0.45, h * 0.45, d * 0.45);
    const geo = new RoundedBoxGeometry(w, h, d, smoothness, safeR);
    return bakeVertexAO(geo, aoOpts);
  }

  /**
   * 车削圆角轴杆/管件 (替代所有直角 CylinderGeometry，两端自带优雅圆弧倒角，48 段)
   */
  function createTurnedRod(rBottom, rTop, length, bevel = 0.004, radialSegs = 48, aoOpts) {
    const halfL = length * 0.5;
    const b = Math.min(bevel, rBottom * 0.45, rTop * 0.45, halfL * 0.4);
    const pts = [
      new THREE.Vector2(0, -halfL),
      new THREE.Vector2(rBottom - b, -halfL),
      new THREE.Vector2(rBottom, -halfL + b),
      new THREE.Vector2(rTop, halfL - b),
      new THREE.Vector2(rTop - b, halfL),
      new THREE.Vector2(0, halfL),
    ];
    const geo = new THREE.LatheGeometry(pts, radialSegs);
    return bakeVertexAO(geo, aoOpts);
  }

  /**
   * 车削自定义旋转轮廓 (默认 48~64 段高细分)
   */
  function createLatheProfile(xyPairs, segments = 48, aoOpts) {
    const pts = xyPairs.map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.LatheGeometry(pts, segments);
    return bakeVertexAO(geo, aoOpts);
  }

  /**
   * 流线型闭合封端样条管件 (CatmullRomCurve3 + TubeGeometry + 双端半球平滑封口)
   */
  function createSplineTubeWithCaps(controlPoints, radius, mat, tubularSegs = 48, radialSegs = 32) {
    const group = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3(
      controlPoints.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(...p)))
    );
    const tubeGeo = bakeVertexAO(new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false));
    group.add(new THREE.Mesh(tubeGeo, mat));

    // 两端车削圆顶封盖，保证 Watertight 封闭无破洞
    const capGeo = createLatheProfile([
      [0, -radius],
      [radius * 0.72, -radius * 0.7],
      [radius, 0],
      [radius * 0.72, radius * 0.7],
      [0, radius],
    ], 32);

    const startPt = curve.getPoint(0);
    const endPt = curve.getPoint(1);
    const capStart = new THREE.Mesh(capGeo, mat);
    capStart.position.copy(startPt);
    const capEnd = new THREE.Mesh(capGeo, mat);
    capEnd.position.copy(endPt);
    group.add(capStart, capEnd);

    return group;
  }

  // 共用三级微观五金件几何体 (圆顶铆钉、带一字凹槽螺丝头、六角倒角螺母)
  const domeRivetGeo = createLatheProfile([
    [0.000, 0.000],
    [0.0065, 0.000],
    [0.0068, 0.002],
    [0.0052, 0.0052],
    [0.0025, 0.0068],
    [0.000, 0.0072],
  ], 32, { bottomDarken: 0.35 });

  function createSlottedScrew() {
    const sg = new THREE.Group();
    const head = new THREE.Mesh(domeRivetGeo, mats.brushedBrass);
    // 一字螺丝刀凹槽嵌条
    const slot = new THREE.Mesh(
      createFilletedBlock(0.009, 0.0022, 0.0022, 0.0006, 4, { bottomDarken: 0.4 }),
      mats.darkCarvedWood
    );
    slot.position.y = 0.0062;
    sg.add(head, slot);
    return sg;
  }

  // 六角圆润倒角锁紧螺母 (ExtrudeGeometry + bevelEnabled)
  const hexShape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const hx = Math.cos(a) * 0.017;
    const hy = Math.sin(a) * 0.017;
    if (i === 0) hexShape.moveTo(hx, hy);
    else hexShape.lineTo(hx, hy);
  }
  hexShape.closePath();
  const hexNutGeo = bakeVertexAO(new THREE.ExtrudeGeometry(hexShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 5,
  }));
  hexNutGeo.center();

  // ============================================================================
  // 根层级容器初始化
  // ============================================================================
  const rootGroup = new THREE.Group();
  rootGroup.name = 'ArtisanMarketPushcart';

  // ============================================================================
  // 4. [Primary 1] 底盘、板簧悬架与四轮行走机构 (Primary_ChassisAndRunningGear)
  // ============================================================================
  const primaryChassis = new THREE.Group();
  primaryChassis.name = 'Primary_ChassisAndRunningGear';
  rootGroup.add(primaryChassis);

  const secondarySuspension = new THREE.Group();
  secondarySuspension.name = 'Secondary_SuspensionFrame';
  primaryChassis.add(secondarySuspension);

  const WHEEL_RADIUS = 0.22; // 车轮最外缘绿锈铜轮箍半径 = 0.22m
  const AXLE_X = [-0.60, 0.60];
  const WHEEL_Z = [-0.465, 0.465];

  // 底盘纵向阶梯式主承重木梁 + 横向联结梁
  for (const bz of [-0.33, 0.33]) {
    const mainRail = new THREE.Mesh(
      createFilletedBlock(1.58, 0.056, 0.058, 0.010, 8),
      mats.darkCarvedWood
    );
    mainRail.position.set(-0.05, 0.335, bz);
    secondarySuspension.add(mainRail);
  }
  for (const cx of [-0.60, 0.0, 0.52]) {
    const crossMember = new THREE.Mesh(
      createFilletedBlock(0.062, 0.048, 0.72, 0.009, 8),
      mats.darkCarvedWood
    );
    crossMember.position.set(cx, 0.335, 0);
    secondarySuspension.add(crossMember);
  }

  // 古典花瓶纺锤形车削木辐条几何体 (Baluster Turned Spoke - 48 段)
  const spokeHalfLen = WHEEL_RADIUS - 0.036;
  const balusterSpokeGeo = createLatheProfile([
    [0.000, 0.000],
    [0.015, 0.002],
    [0.016, 0.038],
    [0.011, 0.052],
    [0.015, 0.075],
    [0.013, 0.115],
    [0.009, 0.145],
    [0.012, spokeHalfLen],
    [0.000, spokeHalfLen],
  ], 40, { bottomDarken: 0.28 });

  // 外层绿锈铜弧边轮箍 + 内凹槽车削栗木轮辋 (64 段高细分消除多边形棱角)
  const copperTireGeo = createLatheProfile([
    [WHEEL_RADIUS - 0.012, -0.024],
    [WHEEL_RADIUS - 0.003, -0.024],
    [WHEEL_RADIUS, -0.020],
    [WHEEL_RADIUS, 0.020],
    [WHEEL_RADIUS - 0.003, 0.024],
    [WHEEL_RADIUS - 0.012, 0.024],
  ], 64);
  copperTireGeo.rotateX(Math.PI / 2);

  const woodFelloeGeo = createLatheProfile([
    [WHEEL_RADIUS - 0.048, -0.018],
    [WHEEL_RADIUS - 0.044, -0.022],
    [WHEEL_RADIUS - 0.010, -0.022],
    [WHEEL_RADIUS - 0.010, 0.022],
    [WHEEL_RADIUS - 0.044, 0.022],
    [WHEEL_RADIUS - 0.048, 0.018],
    [WHEEL_RADIUS - 0.042, 0.000], // 内圈优雅弧形凹槽
    [WHEEL_RADIUS - 0.048, -0.018],
  ], 64);
  woodFelloeGeo.rotateX(Math.PI / 2);

  // 阶梯式车削木轮毂与绿锈铜轴套
  const woodHubGeo = createLatheProfile([
    [0.000, -0.038],
    [0.048, -0.038],
    [0.056, -0.026],
    [0.058, 0.000],
    [0.056, 0.026],
    [0.048, 0.038],
    [0.000, 0.038],
  ], 48);
  woodHubGeo.rotateX(Math.PI / 2);

  const copperHubSleeveGeo = createLatheProfile([
    [0.000, -0.046],
    [0.034, -0.046],
    [0.038, -0.038],
    [0.038, 0.038],
    [0.034, 0.046],
    [0.000, 0.046],
  ], 48);
  copperHubSleeveGeo.rotateX(Math.PI / 2);

  // 弧面止滑槽木制轮挡 (Wheel Chock - ExtrudeGeometry 开启圆润倒角，底面平贴 y = 0)
  const chockBevel = 0.004;
  const chockShape = new THREE.Shape();
  chockShape.moveTo(0.004, chockBevel);
  chockShape.lineTo(0.112, chockBevel);
  chockShape.quadraticCurveTo(0.118, chockBevel, 0.116, chockBevel + 0.014);
  chockShape.quadraticCurveTo(0.052, 0.030, 0.008, 0.072);
  chockShape.quadraticCurveTo(0.000, 0.074, 0.000, 0.064);
  chockShape.lineTo(0.000, chockBevel + 0.004);
  chockShape.quadraticCurveTo(0.000, chockBevel, 0.004, chockBevel);

  const chockGeo = bakeVertexAO(new THREE.ExtrudeGeometry(chockShape, {
    depth: 0.054,
    bevelEnabled: true,
    bevelThickness: chockBevel,
    bevelSize: chockBevel,
    bevelSegments: 6,
    curveSegments: 36,
  }), { bottomDarken: 0.30 });
  // 将 Z 轴居中，且因底部外扩了 chockBevel，最低点正好落在 y = 0.000
  chockGeo.translate(0, 0, -0.027);

  function buildArtisanWheel(name, sideSignZ) {
    const wheelGroup = new THREE.Group();
    wheelGroup.name = `Secondary_${name}`;

    wheelGroup.add(new THREE.Mesh(copperTireGeo, mats.verdigrisCopper));
    wheelGroup.add(new THREE.Mesh(woodFelloeGeo, mats.chestnutWood));
    wheelGroup.add(new THREE.Mesh(woodHubGeo, mats.darkCarvedWood));
    wheelGroup.add(new THREE.Mesh(copperHubSleeveGeo, mats.verdigrisCopper));

    // 8 根放射状车削纺锤辐条
    for (let i = 0; i < 8; i++) {
      const spoke = new THREE.Mesh(balusterSpokeGeo, mats.chestnutWood);
      spoke.rotation.z = (i * Math.PI) / 4;
      wheelGroup.add(spoke);
    }

    // Tertiary: 轮毂法兰铆钉圈、外侧六角倒角黄铜螺母与防松圆环销
    const tertiaryWheel = new THREE.Group();
    tertiaryWheel.name = `Tertiary_${name}_Hardware`;
    wheelGroup.add(tertiaryWheel);

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const r = new THREE.Mesh(domeRivetGeo, mats.brushedBrass);
      r.rotation.x = sideSignZ > 0 ? Math.PI / 2 : -Math.PI / 2;
      r.position.set(Math.cos(a) * 0.044, Math.sin(a) * 0.044, sideSignZ * 0.038);
      tertiaryWheel.add(r);
    }

    const nut = new THREE.Mesh(hexNutGeo, mats.brushedBrass);
    nut.position.z = sideSignZ * 0.050;
    tertiaryWheel.add(nut);

    // 轴端黄铜球帽与防脱圆环销 (Cotter Ring)
    const spindleTip = new THREE.Mesh(
      createTurnedRod(0.011, 0.009, 0.024, 0.004, 32),
      mats.brushedBrass
    );
    spindleTip.rotation.x = Math.PI / 2;
    spindleTip.position.z = sideSignZ * 0.058;
    tertiaryWheel.add(spindleTip);

    const cotterRing = createSplineTubeWithCaps([
      [-0.012, 0.004, 0],
      [-0.015, -0.010, 0],
      [0.000, -0.018, 0],
      [0.015, -0.010, 0],
      [0.012, 0.004, 0],
    ], 0.0025, mats.brushedBrass, 32, 16);
    cotterRing.position.z = sideSignZ * 0.065;
    tertiaryWheel.add(cotterRing);

    return wheelGroup;
  }

  AXLE_X.forEach((wx, xi) => {
    // 车削阶梯木车轴 (旋转至沿 Z 轴方向)
    const axleRod = new THREE.Mesh(
      createTurnedRod(0.023, 0.023, 1.02, 0.005, 40),
      mats.darkCarvedWood
    );
    axleRod.rotation.x = Math.PI / 2;
    axleRod.position.set(wx, WHEEL_RADIUS, 0);
    secondarySuspension.add(axleRod);

    // 左右流线型椭圆弧绿锈铜板簧悬架 (CatmullRomCurve3 + TubeGeometry)
    for (const sz of [-0.33, 0.33]) {
      const leafSpring = createSplineTubeWithCaps([
        [wx - 0.19, 0.325, sz],
        [wx - 0.10, 0.245, sz],
        [wx, WHEEL_RADIUS + 0.012, sz],
        [wx + 0.10, 0.245, sz],
        [wx + 0.19, 0.325, sz],
      ], 0.013, mats.verdigrisCopper, 40, 24);
      secondarySuspension.add(leafSpring);

      // 轴抱箍关节夹件
      const axleClamp = new THREE.Mesh(
        createFilletedBlock(0.056, 0.064, 0.052, 0.008, 8),
        mats.brushedBrass
      );
      axleClamp.position.set(wx, WHEEL_RADIUS + 0.01, sz);
      secondarySuspension.add(axleClamp);
    }

    WHEEL_Z.forEach((wz, zi) => {
      const tag = `${xi === 0 ? 'Front' : 'Rear'}_${zi === 0 ? 'Left' : 'Right'}_Wheel`;
      const sideSign = Math.sign(wz);
      const wheel = buildArtisanWheel(tag, sideSign);
      wheel.position.set(wx, WHEEL_RADIUS, wz);
      primaryChassis.add(wheel);

      // 带黄铜包边与拉环的稳固轮挡 (置于车轮外侧地面 y = 0)
      const chockGroup = new THREE.Group();
      chockGroup.name = `Tertiary_WheelChock_${xi}_${zi}`;
      const chockBody = new THREE.Mesh(chockGeo, mats.darkCarvedWood);
      // 轮挡背部微型黄铜拉环
      const pullRing = createSplineTubeWithCaps([
        [0.114, 0.020, -0.012],
        [0.130, 0.016, -0.008],
        [0.134, 0.014, 0.000],
        [0.130, 0.016, 0.008],
        [0.114, 0.020, 0.012],
      ], 0.003, mats.brushedBrass, 28, 16);
      chockGroup.add(chockBody, pullRing);

      const dirX = wx < 0 ? -1 : 1;
      chockGroup.scale.x = dirX;
      chockGroup.position.set(wx + dirX * 0.082, 0, wz);
      primaryChassis.add(chockGroup);
    });
  });

  // ============================================================================
  // 5. [Primary 2] 深栗木欧式雕花车厢柜体 (Primary_CarvedCabinetBody)
  // ============================================================================
  const primaryCabinet = new THREE.Group();
  primaryCabinet.name = 'Primary_CarvedCabinetBody';
  rootGroup.add(primaryCabinet);

  const BODY_CX = -0.06;
  const BODY_LEN = 1.70;
  const BODY_WID = 0.84;
  const BODY_BOT = 0.355;
  const BODY_TOP = 0.900;
  const BODY_H = BODY_TOP - BODY_BOT;
  const BODY_CY = (BODY_BOT + BODY_TOP) * 0.5;

  // 主体圆角实木箱体
  const mainChest = new THREE.Mesh(
    createFilletedBlock(BODY_LEN - 0.05, BODY_H - 0.04, BODY_WID - 0.05, 0.016, 10),
    mats.chestnutWood
  );
  mainChest.position.set(BODY_CX, BODY_CY, 0);
  primaryCabinet.add(mainChest);

  // Secondary: 阶梯式底座裙边线脚 (Plinth Base Molding)、顶部承托腰线、壁柱与百叶散热窗
  const secondaryMoldings = new THREE.Group();
  secondaryMoldings.name = 'Secondary_PlinthMoldingsAndVents';
  primaryCabinet.add(secondaryMoldings);

  const basePlinth1 = new THREE.Mesh(
    createFilletedBlock(BODY_LEN + 0.03, 0.042, BODY_WID + 0.03, 0.012, 8),
    mats.darkCarvedWood
  );
  basePlinth1.position.set(BODY_CX, BODY_BOT + 0.021, 0);

  const basePlinth2 = new THREE.Mesh(
    createFilletedBlock(BODY_LEN + 0.005, 0.028, BODY_WID + 0.005, 0.008, 8),
    mats.chestnutWood
  );
  basePlinth2.position.set(BODY_CX, BODY_BOT + 0.052, 0);

  const topCornice = new THREE.Mesh(
    createFilletedBlock(BODY_LEN + 0.035, 0.038, BODY_WID + 0.035, 0.010, 8),
    mats.darkCarvedWood
  );
  topCornice.position.set(BODY_CX, BODY_TOP - 0.019, 0);
  secondaryMoldings.add(basePlinth1, basePlinth2, topCornice);

  // 四角车削古典装饰壁柱 (Turned Corner Pilasters)
  const pilasterGeo = createLatheProfile([
    [0.000, -0.24],
    [0.038, -0.24],
    [0.042, -0.21],
    [0.033, -0.18],
    [0.035, 0.00],
    [0.033, 0.18],
    [0.042, 0.21],
    [0.038, 0.24],
    [0.000, 0.24],
  ], 40);

  // Tertiary: 车厢五金细节组 (铜包角、接缝压槽、铭牌、吊环把手、储蜜玻璃小罐)
  const tertiaryCabinet = new THREE.Group();
  tertiaryCabinet.name = 'Tertiary_CabinetHardwareAndNameplate';
  primaryCabinet.add(tertiaryCabinet);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = BODY_CX + sx * (BODY_LEN * 0.5 - 0.022);
      const pz = sz * (BODY_WID * 0.5 - 0.022);

      const pilaster = new THREE.Mesh(pilasterGeo, mats.darkCarvedWood);
      pilaster.position.set(px, BODY_CY, pz);
      secondaryMoldings.add(pilaster);

      // 上下绿锈氧化铜包角护套 + 圆顶黄铜铆钉
      for (const cy of [BODY_BOT + 0.048, BODY_TOP - 0.048]) {
        const cornerCap = new THREE.Mesh(
          createFilletedBlock(0.088, 0.054, 0.088, 0.010, 8),
          mats.verdigrisCopper
        );
        cornerCap.position.set(px, cy, pz);
        tertiaryCabinet.add(cornerCap);

        const r1 = new THREE.Mesh(domeRivetGeo, mats.brushedBrass);
        r1.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
        r1.position.set(px, cy, pz + sz * 0.044);

        const r2 = new THREE.Mesh(domeRivetGeo, mats.brushedBrass);
        r2.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
        r2.position.set(px + sx * 0.044, cy, pz);
        tertiaryCabinet.add(r1, r2);
      }
    }
  }

  // 前后侧三联式拱边雕花护墙板 + 抽屉接缝凹槽 + 古典水滴吊环拉手 + 中央黄铜铭牌
  for (const sz of [-1, 1]) {
    const faceZ = sz * (BODY_WID * 0.5 - 0.018);

    // 纵向板材接缝凹槽压条 (Seam Dividers)
    for (const divX of [-0.28, 0.28]) {
      const stile = new THREE.Mesh(
        createFilletedBlock(0.036, BODY_H - 0.11, 0.028, 0.007, 6),
        mats.darkCarvedWood
      );
      stile.position.set(BODY_CX + divX, BODY_CY, faceZ);
      secondaryMoldings.add(stile);
    }

    for (let idx = -1; idx <= 1; idx++) {
      const px = BODY_CX + idx * 0.52;

      // 外层凸起雕花边框
      const outerFrame = new THREE.Mesh(
        createFilletedBlock(0.43, 0.34, 0.024, 0.008, 8),
        mats.darkCarvedWood
      );
      outerFrame.position.set(px, BODY_CY, faceZ);

      // 内嵌倒角浮雕芯板 (制造多层凹凸木作阴影)
      const innerPanel = new THREE.Mesh(
        createFilletedBlock(0.35, 0.26, 0.030, 0.009, 8),
        mats.chestnutWood
      );
      innerPanel.position.set(px, BODY_CY, faceZ);
      secondaryMoldings.add(outerFrame, innerPanel);

      if (idx === 0) {
        // 中央工匠浮雕椭圆角黄铜铭牌 (Artisan Brass Nameplate + 4 颗一字槽螺丝)
        const plateBack = new THREE.Mesh(
          createFilletedBlock(0.24, 0.105, 0.014, 0.018, 8),
          mats.verdigrisCopper
        );
        plateBack.position.set(px, BODY_CY + 0.02, faceZ + sz * 0.016);

        const plateFace = new THREE.Mesh(
          createFilletedBlock(0.215, 0.082, 0.014, 0.014, 8),
          mats.brushedBrass
        );
        plateFace.position.set(px, BODY_CY + 0.02, faceZ + sz * 0.020);
        tertiaryCabinet.add(plateBack, plateFace);

        // 铭牌中央微型浮雕星徽装饰
        const crest = new THREE.Mesh(domeRivetGeo, mats.verdigrisCopper);
        crest.scale.set(2.2, 1.4, 2.2);
        crest.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
        crest.position.set(px, BODY_CY + 0.02, faceZ + sz * 0.026);
        tertiaryCabinet.add(crest);

        for (const [ox, oy] of [[-0.09, -0.028], [0.09, -0.028], [-0.09, 0.028], [0.09, 0.028]]) {
          const screw = createSlottedScrew();
          screw.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
          screw.position.set(px + ox, BODY_CY + 0.02 + oy, faceZ + sz * 0.026);
          tertiaryCabinet.add(screw);
        }
      } else {
        // 两侧柜门古典菊花底座 + 流线吊环拉手
        const rosette = new THREE.Mesh(
          createLatheProfile([
            [0.000, 0.000],
            [0.026, 0.000],
            [0.024, 0.006],
            [0.014, 0.011],
            [0.000, 0.013],
          ], 36),
          mats.brushedBrass
        );
        rosette.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
        rosette.position.set(px, BODY_CY, faceZ + sz * 0.015);
        tertiaryCabinet.add(rosette);

        const dropPull = createSplineTubeWithCaps([
          [-0.012, 0.000, 0],
          [-0.024, -0.022, 0.004 * sz],
          [0.000, -0.042, 0.006 * sz],
          [0.024, -0.022, 0.004 * sz],
          [0.012, 0.000, 0],
        ], 0.0045, mats.brushedBrass, 36, 20);
        dropPull.position.set(px, BODY_CY, faceZ + sz * 0.022);
        tertiaryCabinet.add(dropPull);
      }
    }
  }

  // 左右两端面：百叶透气散热窗格栅 (Louvered Vents，用于糕点散温与花卉通风)
  const louverSlatsGeo = createFilletedBlock(0.018, 0.018, 0.44, 0.004, 6);
  for (const sx of [-1, 1]) {
    const endX = BODY_CX + sx * (BODY_LEN * 0.5 - 0.020);
    const ventFrame = new THREE.Mesh(
      createFilletedBlock(0.026, 0.30, 0.52, 0.008, 8),
      mats.darkCarvedWood
    );
    ventFrame.position.set(endX, BODY_CY, 0);
    secondaryMoldings.add(ventFrame);

    for (let s = -3; s <= 3; s++) {
      const slat = new THREE.Mesh(louverSlatsGeo, mats.chestnutWood);
      slat.position.set(endX + sx * 0.004, BODY_CY + s * 0.032, 0);
      slat.rotation.z = sx * 0.42; // 倾斜百叶导风角
      secondaryMoldings.add(slat);
    }
  }

  // ============================================================================
  // 6. [Primary 3] 镶黄铜铆钉主台面与流线天鹅颈推把 (Primary_CounterAndPushHandle)
  // ============================================================================
  const primaryCounter = new THREE.Group();
  primaryCounter.name = 'Primary_CounterAndPushHandle';
  rootGroup.add(primaryCounter);

  const COUNTER_LEN = 1.84;
  const COUNTER_WID = 0.95;
  const COUNTER_H = 0.056;
  const COUNTER_Y = 0.928;
  const SURFACE_Y = COUNTER_Y + COUNTER_H * 0.5; // 0.956m

  // Secondary: 厚实大圆角栗木台面 + 周向阶梯内嵌装饰压槽 + 全包裹黄铜圆角护边条
  const secondaryCounter = new THREE.Group();
  secondaryCounter.name = 'Secondary_CounterDeckAndHandleArms';
  primaryCounter.add(secondaryCounter);

  const counterSlab = new THREE.Mesh(
    createFilletedBlock(COUNTER_LEN, COUNTER_H, COUNTER_WID, 0.014, 10),
    mats.chestnutWood
  );
  counterSlab.position.set(BODY_CX, COUNTER_Y, 0);
  secondaryCounter.add(counterSlab);

  // 全周向闭合流线黄铜包边镶条 (CatmullRomCurve3 闭合圆角矩形环管，彻底告别直角硬拼)
  const hx = COUNTER_LEN * 0.5 + 0.004;
  const hz = COUNTER_WID * 0.5 + 0.004;
  const cr = 0.038;
  const brassBandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(BODY_CX - hx + cr, COUNTER_Y, hz),
    new THREE.Vector3(BODY_CX + hx - cr, COUNTER_Y, hz),
    new THREE.Vector3(BODY_CX + hx, COUNTER_Y, hz - cr),
    new THREE.Vector3(BODY_CX + hx, COUNTER_Y, -hz + cr),
    new THREE.Vector3(BODY_CX + hx - cr, COUNTER_Y, -hz),
    new THREE.Vector3(BODY_CX - hx + cr, COUNTER_Y, -hz),
    new THREE.Vector3(BODY_CX - hx, COUNTER_Y, -hz + cr),
    new THREE.Vector3(BODY_CX - hx, COUNTER_Y, hz - cr),
  ], true, 'catmullrom', 0.25);

  const brassEdgeMoldingGeo = bakeVertexAO(
    new THREE.TubeGeometry(brassBandCurve, 128, 0.015, 32, true)
  );
  const brassEdgeMolding = new THREE.Mesh(brassEdgeMoldingGeo, mats.brushedBrass);
  brassEdgeMolding.scale.set(1, 1.45, 1); // 椭圆扁拱截面贴合台面边缘
  secondaryCounter.add(brassEdgeMolding);

  // Tertiary: 台面黄铜包边等距细小铆钉群
  const tertiaryCounter = new THREE.Group();
  tertiaryCounter.name = 'Tertiary_CounterRivetsAndFinials';
  primaryCounter.add(tertiaryCounter);

  for (let x = -COUNTER_LEN * 0.5 + 0.08; x <= COUNTER_LEN * 0.5 - 0.08; x += 0.115) {
    for (const sz of [-1, 1]) {
      const rv = new THREE.Mesh(domeRivetGeo, mats.brushedBrass);
      rv.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
      rv.position.set(BODY_CX + x, COUNTER_Y, sz * (hz + 0.013));
      tertiaryCounter.add(rv);
    }
  }
  for (let z = -COUNTER_WID * 0.5 + 0.08; z <= COUNTER_WID * 0.5 - 0.08; z += 0.115) {
    for (const sx of [-1, 1]) {
      const rv = new THREE.Mesh(domeRivetGeo, mats.brushedBrass);
      rv.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      rv.position.set(BODY_CX + sx * (hx + 0.013), COUNTER_Y, z);
      tertiaryCounter.add(rv);
    }
  }

  // 右侧 (+X) 天鹅颈流线型黄铜推把支臂 + 符合人体工学的纺锤形车削木握杆
  const HANDLE_X = BODY_CX + COUNTER_LEN * 0.5 + 0.22; // ~ +1.08m
  for (const sz of [-0.33, 0.33]) {
    // 底座安装法兰盘
    const mountFlange = new THREE.Mesh(
      createLatheProfile([
        [0.000, 0.000],
        [0.036, 0.000],
        [0.034, 0.008],
        [0.020, 0.018],
        [0.000, 0.018],
      ], 36),
      mats.verdigrisCopper
    );
    mountFlange.rotation.z = -Math.PI / 2;
    mountFlange.position.set(BODY_CX + COUNTER_LEN * 0.5 - 0.03, 0.855, sz);
    secondaryCounter.add(mountFlange);

    // 优雅 S 型天鹅颈支撑弯管
    const swanArm = createSplineTubeWithCaps([
      [BODY_CX + COUNTER_LEN * 0.5 - 0.03, 0.855, sz],
      [BODY_CX + COUNTER_LEN * 0.5 + 0.06, 0.840, sz],
      [BODY_CX + COUNTER_LEN * 0.5 + 0.14, 0.885, sz],
      [HANDLE_X, 0.935, sz],
    ], 0.0145, mats.brushedBrass, 48, 32);
    secondaryCounter.add(swanArm);

    // 握把连接球形铜箍套环
    const gripCollar = new THREE.Mesh(
      createLatheProfile([
        [0.000, -0.026],
        [0.024, -0.024],
        [0.028, 0.000],
        [0.024, 0.024],
        [0.000, 0.026],
      ], 36),
      mats.brushedBrass
    );
    gripCollar.rotation.x = Math.PI / 2;
    gripCollar.position.set(HANDLE_X, 0.935, sz);
    tertiaryCounter.add(gripCollar);
  }

  // 中部微鼓符合握持手感的车削栗木横杆 + 两端黄铜橡果形端盖 (Acorn Finials)
  const ergonomicBarGeo = createLatheProfile([
    [0.000, -0.41],
    [0.017, -0.41],
    [0.019, -0.32],
    [0.021, -0.18],
    [0.025, 0.00], // 中央握持微鼓弧线
    [0.021, 0.18],
    [0.019, 0.32],
    [0.017, 0.41],
    [0.000, 0.41],
  ], 48);
  ergonomicBarGeo.rotateX(Math.PI / 2);
  const pushHandleBar = new THREE.Mesh(ergonomicBarGeo, mats.chestnutWood);
  pushHandleBar.position.set(HANDLE_X, 0.935, 0);
  secondaryCounter.add(pushHandleBar);

  const acornFinialGeo = createLatheProfile([
    [0.000, 0.000],
    [0.021, 0.000],
    [0.024, 0.009],
    [0.018, 0.024],
    [0.007, 0.036],
    [0.000, 0.039],
  ], 40);
  for (const sz of [-1, 1]) {
    const finial = new THREE.Mesh(acornFinialGeo, mats.brushedBrass);
    finial.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
    finial.position.set(HANDLE_X, 0.935, sz * 0.408);
    tertiaryCounter.add(finial);
  }

  // ============================================================================
  // 7. [Primary 4] 纤细车削黄铜骨架与波浪边条纹亚麻低顶棚 (Primary_ScallopedCanopyRig)
  // ============================================================================
  const primaryCanopy = new THREE.Group();
  primaryCanopy.name = 'Primary_ScallopedCanopyRig';
  rootGroup.add(primaryCanopy);

  const secondaryCanopyFrame = new THREE.Group();
  secondaryCanopyFrame.name = 'Secondary_BrassSupportFrame';
  primaryCanopy.add(secondaryCanopyFrame);

  const secondaryCanopyCloth = new THREE.Group();
  secondaryCanopyCloth.name = 'Secondary_LinenCanopyShell';
  primaryCanopy.add(secondaryCanopyCloth);

  const tertiaryCanopy = new THREE.Group();
  tertiaryCanopy.name = 'Tertiary_CanopyJointsAndFinials';
  primaryCanopy.add(tertiaryCanopy);

  const CANOPY_CX = -0.06;
  const CANOPY_LEN = 2.02; // X: -1.07 ~ +0.95 (与右侧推把 +1.10 共同构成 ~2.18-2.20m 总长)
  const CANOPY_WID = 1.08; // Z: -0.54 ~ +0.54 (~1.08-1.10m 宽)
  const EAVE_Y = 1.93;
  const RIDGE_Y = 2.22;    // 加上顶部尖顶饰球恰好 ~2.30m 总高

  const postH = EAVE_Y - SURFACE_Y + 0.02;
  // 竹节式车削纤细黄铜立柱 (48 段旋转体，中间带古典装饰球节)
  const slenderPostGeo = createLatheProfile([
    [0.000, 0.000],
    [0.038, 0.000],
    [0.036, 0.012],
    [0.024, 0.028],
    [0.016, 0.055],
    [0.015, postH * 0.46],
    [0.024, postH * 0.49], // 中段关节球环凸起
    [0.024, postH * 0.51],
    [0.015, postH * 0.54],
    [0.014, postH - 0.03],
    [0.022, postH],
    [0.000, postH],
  ], 48);

  const collarSleeveGeo = createLatheProfile([
    [0.000, -0.028],
    [0.023, -0.028],
    [0.027, -0.014],
    [0.027, 0.014],
    [0.023, 0.028],
    [0.000, 0.028],
  ], 40);

  const POST_X = [CANOPY_CX - 0.82, CANOPY_CX + 0.82];
  const POST_Z = [-0.41, 0.41];

  for (const px of POST_X) {
    // 顶部流线拱形横梁 (CatmullRomCurve3)
    const roofBow = createSplineTubeWithCaps([
      [px, EAVE_Y - 0.01, -0.45],
      [px, EAVE_Y + 0.16, -0.24],
      [px, RIDGE_Y - 0.01, 0.00],
      [px, EAVE_Y + 0.16, 0.24],
      [px, EAVE_Y - 0.01, 0.45],
    ], 0.0115, mats.brushedBrass, 48, 28);
    secondaryCanopyFrame.add(roofBow);

    for (const pz of POST_Z) {
      const post = new THREE.Mesh(slenderPostGeo, mats.brushedBrass);
      post.position.set(px, SURFACE_Y, pz);
      secondaryCanopyFrame.add(post);

      // 中段绿锈铜关节套筒 (Joint Collar) + 底座固定螺丝
      const jointCollar = new THREE.Mesh(collarSleeveGeo, mats.verdigrisCopper);
      jointCollar.position.set(px, SURFACE_Y + postH * 0.5, pz);
      tertiaryCanopy.add(jointCollar);

      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 2 + Math.PI / 4;
        const bolt = new THREE.Mesh(domeRivetGeo, mats.verdigrisCopper);
        bolt.position.set(px + Math.cos(ang) * 0.029, SURFACE_Y + 0.011, pz + Math.sin(ang) * 0.029);
        tertiaryCanopy.add(bolt);
      }

      // 柱顶双向欧式 S 型卷草铁艺斜撑 (Scrollwork Brackets)
      const dirX = px < CANOPY_CX ? 1 : -1;
      const scrollX = createSplineTubeWithCaps([
        [px, EAVE_Y - 0.23, pz],
        [px + dirX * 0.045, EAVE_Y - 0.14, pz],
        [px + dirX * 0.035, EAVE_Y - 0.06, pz],
        [px + dirX * 0.12, EAVE_Y - 0.02, pz],
        [px + dirX * 0.21, EAVE_Y + 0.005, pz],
      ], 0.0075, mats.brushedBrass, 40, 20);
      secondaryCanopyFrame.add(scrollX);
    }
  }

  // 纵向脊梁连杆
  const ridgePurlin = createSplineTubeWithCaps([
    [CANOPY_CX - CANOPY_LEN * 0.5 + 0.04, RIDGE_Y - 0.012, 0],
    [CANOPY_CX, RIDGE_Y - 0.008, 0],
    [CANOPY_CX + CANOPY_LEN * 0.5 - 0.04, RIDGE_Y - 0.012, 0],
  ], 0.011, mats.brushedBrass, 36, 24);
  secondaryCanopyFrame.add(ridgePurlin);

  // 厚实圆润拱形亚麻顶棚壳体 (ExtrudeGeometry 高细分 56 段平滑曲面 + 6 段圆角倒角)
  const halfCW = CANOPY_WID * 0.5;
  const riseH = RIDGE_Y - EAVE_Y;
  const clothThick = 0.024;
  const canopyArchShape = new THREE.Shape();
  canopyArchShape.moveTo(-halfCW, 0);
  canopyArchShape.bezierCurveTo(-halfCW * 0.55, riseH * 1.28, halfCW * 0.55, riseH * 1.28, halfCW, 0);
  canopyArchShape.quadraticCurveTo(halfCW + 0.004, -clothThick * 0.6, halfCW - 0.012, -clothThick);
  canopyArchShape.bezierCurveTo(
    halfCW * 0.54, riseH * 1.28 - clothThick,
    -halfCW * 0.54, riseH * 1.28 - clothThick,
    -halfCW + 0.012, -clothThick
  );
  canopyArchShape.quadraticCurveTo(-halfCW - 0.004, -clothThick * 0.6, -halfCW, 0);

  const canopyRoofGeo = new THREE.ExtrudeGeometry(canopyArchShape, {
    depth: CANOPY_LEN - 0.016,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 6,
    curveSegments: 56,
  });
  canopyRoofGeo.rotateY(Math.PI / 2);
  canopyRoofGeo.translate(CANOPY_CX - (CANOPY_LEN - 0.016) * 0.5, EAVE_Y, 0);

  // 重映射条纹 UV，保证奶油与赭黄条纹沿车身横向均匀分布
  const cPos = canopyRoofGeo.attributes.position;
  const cUV = canopyRoofGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    cUV.setXY(i, (cPos.getX(i) + 1.2) * 0.92, (cPos.getZ(i) + 0.6) * 0.92);
  }
  bakeVertexAO(canopyRoofGeo, { bottomDarken: 0.18 });
  secondaryCanopyCloth.add(new THREE.Mesh(canopyRoofGeo, mats.stripedLinen));

  // 四周波浪花边垂帘生成器 (Scalloped Valance + 立体缝制滚边绳 Piping Cord + 黄铜扣眼)
  function buildValanceAssembly(spanLength, dropH, scallopCount) {
    const vg = new THREE.Group();
    const halfL = spanLength * 0.5;
    const pitch = spanLength / scallopCount;
    const sr = pitch * 0.5;

    const vShape = new THREE.Shape();
    vShape.moveTo(-halfL, 0);
    vShape.lineTo(halfL, 0);
    vShape.lineTo(halfL, -dropH + sr);

    const pipingPts = [new THREE.Vector3(halfL, -dropH + sr, 0.009)];
    for (let i = 0; i < scallopCount; i++) {
      const cx = halfL - i * pitch - sr;
      vShape.absarc(cx, -dropH + sr, sr, 0, Math.PI, true);
      for (let s = 1; s <= 6; s++) {
        const a = (s / 6) * Math.PI;
        pipingPts.push(new THREE.Vector3(cx + Math.cos(a) * sr, -dropH + sr - Math.sin(a) * sr, 0.009));
      }
    }
    vShape.closePath();

    const vGeo = new THREE.ExtrudeGeometry(vShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 5,
      curveSegments: 32,
    });
    vGeo.translate(0, 0, -0.007);
    const vp = vGeo.attributes.position;
    const vuv = vGeo.attributes.uv;
    for (let i = 0; i < vp.count; i++) {
      vuv.setXY(i, (vp.getX(i) + halfL) * 0.92, (vp.getY(i) + dropH) * 1.1);
    }
    bakeVertexAO(vGeo, { bottomDarken: 0.16 });
    vg.add(new THREE.Mesh(vGeo, mats.stripedLinen));

    // 下摆奶油亚麻立体滚边绳 (Piping Trim)
    vg.add(createSplineTubeWithCaps(pipingPts, 0.0042, mats.creamNapkinLinen, scallopCount * 8, 16));

    // 每个波浪衔接处镶嵌一枚微型绿锈铜扣眼铆钉 (Tertiary Grommet)
    for (let i = 1; i < scallopCount; i++) {
      const gx = halfL - i * pitch;
      const grommet = new THREE.Mesh(domeRivetGeo, mats.verdigrisCopper);
      grommet.rotation.x = Math.PI / 2;
      grommet.position.set(gx, -0.022, 0.010);
      vg.add(grommet);
    }

    return vg;
  }

  for (const sz of [-1, 1]) {
    const fbValance = buildValanceAssembly(CANOPY_LEN - 0.01, 0.145, 13);
    fbValance.position.set(CANOPY_CX, EAVE_Y + 0.005, sz * (halfCW - 0.006));
    if (sz < 0) fbValance.rotation.y = Math.PI;
    secondaryCanopyCloth.add(fbValance);
  }

  for (const sx of [-1, 1]) {
    const sideValance = buildValanceAssembly(CANOPY_WID - 0.02, 0.135, 7);
    sideValance.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    sideValance.position.set(CANOPY_CX + sx * (CANOPY_LEN * 0.5 - 0.006), EAVE_Y + 0.005, 0);
    secondaryCanopyCloth.add(sideValance);
  }

  // 棚脊两端古典车削绿锈铜莲座 + 黄铜尖顶宝珠饰顶 (Finials -> 锁定总高 ~2.30m)
  const ridgeFinialGeo = createLatheProfile([
    [0.000, 0.000],
    [0.028, 0.000],
    [0.024, 0.012],
    [0.012, 0.022],
    [0.023, 0.044], // 圆润宝珠肚
    [0.018, 0.060],
    [0.006, 0.074],
    [0.000, 0.080], // 最高点: 2.22 + 0.08 = 2.30m
  ], 48);

  for (const sx of [-1, 1]) {
    const finial = new THREE.Mesh(ridgeFinialGeo, mats.brushedBrass);
    finial.position.set(CANOPY_CX + sx * (CANOPY_LEN * 0.5 - 0.08), RIDGE_Y, 0);
    tertiaryCanopy.add(finial);
  }

  // ============================================================================
  // 8. [Primary 5] 左右分区商品陈列 (Primary_MerchandiseDisplay)
  // ============================================================================
  const primaryMerchandise = new THREE.Group();
  primaryMerchandise.name = 'Primary_MerchandiseDisplay';
  rootGroup.add(primaryMerchandise);

  // ----------------------------------------------------------------------------
  // 8A. 左侧 (-X)：双层弧边阶梯木花架、车削赤陶花盆与粉彩五瓣星形花卉
  // ----------------------------------------------------------------------------
  const secondaryFloral = new THREE.Group();
  secondaryFloral.name = 'Secondary_FloralTierDisplay';
  primaryMerchandise.add(secondaryFloral);

  // 双层欧式圆角阶梯展示台 + 前缘黄铜防滑挡条
  const riserStepLow = new THREE.Mesh(
    createFilletedBlock(0.78, 0.055, 0.30, 0.010, 8),
    mats.darkCarvedWood
  );
  riserStepLow.position.set(-0.48, SURFACE_Y + 0.0275, -0.20);

  const riserStepHigh = new THREE.Mesh(
    createFilletedBlock(0.78, 0.125, 0.24, 0.010, 8),
    mats.darkCarvedWood
  );
  riserStepHigh.position.set(-0.48, SURFACE_Y + 0.0625, -0.25);

  const riserGuardRail = createSplineTubeWithCaps([
    [-0.84, SURFACE_Y + 0.142, -0.14],
    [-0.48, SURFACE_Y + 0.142, -0.14],
    [-0.12, SURFACE_Y + 0.142, -0.14],
  ], 0.0055, mats.brushedBrass, 32, 20);
  secondaryFloral.add(riserStepLow, riserStepHigh, riserGuardRail);

  // 高细分车削赤陶底碟 (Saucer) + 带双道凸弦纹赤陶花盆 (48 段)
  const terracottaSaucerGeo = createLatheProfile([
    [0.000, 0.000],
    [0.064, 0.000],
    [0.074, 0.018],
    [0.069, 0.021],
    [0.058, 0.007],
    [0.000, 0.007],
  ], 48);

  const terracottaPotGeo = createLatheProfile([
    [0.000, 0.005],
    [0.054, 0.005],
    [0.064, 0.052],
    [0.068, 0.056], // 第一道手工凸弦纹
    [0.065, 0.061],
    [0.074, 0.108],
    [0.084, 0.114], // 宽厚圆润翻边盆口
    [0.085, 0.136],
    [0.078, 0.142],
    [0.071, 0.138],
    [0.067, 0.112],
    [0.000, 0.110],
  ], 48, { bottomDarken: 0.30 });

  const soilMoundGeo = createLatheProfile([
    [0.000, 0.105],
    [0.066, 0.112],
    [0.048, 0.126],
    [0.022, 0.134],
    [0.000, 0.136],
  ], 36);

  // 圆润五瓣星形花冠 (Star-shaped Blossom - ExtrudeGeometry 高细分曲线 + 圆润倒角)
  const starPetalShape = new THREE.Shape();
  const PETALS = 5;
  const rTip = 0.031;
  const rVal = 0.0115;
  for (let i = 0; i < PETALS; i++) {
    const a0 = (i * 2 * Math.PI) / PETALS - Math.PI / 2;
    const aMid = a0 + Math.PI / PETALS;
    const aNext = ((i + 1) * 2 * Math.PI) / PETALS - Math.PI / 2;

    const tipX = Math.cos(a0) * rTip;
    const tipY = Math.sin(a0) * rTip;
    const valX = Math.cos(aMid) * rVal;
    const valY = Math.sin(aMid) * rVal;
    const nextX = Math.cos(aNext) * rTip;
    const nextY = Math.sin(aNext) * rTip;

    if (i === 0) starPetalShape.moveTo(tipX, tipY);
    starPetalShape.quadraticCurveTo(
      (tipX + valX) * 0.62, (tipY + valY) * 0.62,
      valX, valY
    );
    starPetalShape.quadraticCurveTo(
      (valX + nextX) * 0.62, (valY + nextY) * 0.62,
      nextX, nextY
    );
  }

  const starBlossomGeo = bakeVertexAO(new THREE.ExtrudeGeometry(starPetalShape, {
    depth: 0.004,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.003,
    bevelSegments: 5,
    curveSegments: 36,
  }), { cavityDarken: 0.20 });
  starBlossomGeo.rotateX(-Math.PI / 2);

  // 弧面饱满叶片 (ExtrudeGeometry 水滴叶形带弯曲微拱)
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.022, 0.015, 0.024, 0.052, 0, 0.072);
  leafShape.bezierCurveTo(-0.024, 0.052, -0.022, 0.015, 0, 0);
  const sageLeafGeo = bakeVertexAO(new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.003,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 4,
    curveSegments: 32,
  }));
  sageLeafGeo.rotateX(-Math.PI / 2 + 0.28);

  const calyxGeo = createLatheProfile([
    [0.000, -0.012],
    [0.005, -0.008],
    [0.011, 0.001],
    [0.000, 0.002],
  ], 24);

  const stamenClusterGeo = createLatheProfile([
    [0.000, 0.000],
    [0.0075, 0.002],
    [0.0065, 0.007],
    [0.000, 0.009],
  ], 28);

  function buildPottedStarFlowers(index, flowerMat) {
    const potUnit = new THREE.Group();
    potUnit.name = `Secondary_FlowerPot_${index}`;

    potUnit.add(new THREE.Mesh(terracottaSaucerGeo, mats.terracotta));
    potUnit.add(new THREE.Mesh(terracottaPotGeo, mats.terracotta));
    potUnit.add(new THREE.Mesh(soilMoundGeo, mats.richSoil));

    const tertiaryBotanicals = new THREE.Group();
    tertiaryBotanicals.name = `Tertiary_Botanicals_${index}`;
    potUnit.add(tertiaryBotanicals);

    // 10 片交错层叠的鼠尾草绿弧面叶片
    for (let l = 0; l < 10; l++) {
      const ang = (l / 10) * Math.PI * 2 + rand() * 0.25;
      const leaf = new THREE.Mesh(sageLeafGeo, mats.sageFoliage);
      leaf.position.set(Math.cos(ang) * 0.026, 0.132 + (l % 2) * 0.012, Math.sin(ang) * 0.026);
      leaf.rotation.y = -ang + Math.PI / 2;
      leaf.scale.setScalar(0.88 + rand() * 0.22);
      tertiaryBotanicals.add(leaf);
    }

    // 6 株带 CatmullRomCurve3 自然弯曲花茎的五瓣星形花朵
    for (let f = 0; f < 6; f++) {
      const isCenter = f === 0;
      const ang = ((f - 1) / 5) * Math.PI * 2 + rand() * 0.3;
      const spread = isCenter ? 0.006 : 0.046 + rand() * 0.010;
      const topH = isCenter ? 0.228 : 0.195 + (f % 2) * 0.016;

      const endPos = new THREE.Vector3(Math.cos(ang) * spread, topH, Math.sin(ang) * spread);
      const midPos = new THREE.Vector3(endPos.x * 0.55, (0.128 + topH) * 0.52, endPos.z * 0.55);

      const stem = createSplineTubeWithCaps([
        new THREE.Vector3(endPos.x * 0.15, 0.125, endPos.z * 0.15),
        midPos,
        endPos,
      ], 0.0032, mats.sageFoliage, 24, 14);
      tertiaryBotanicals.add(stem);

      const head = new THREE.Group();
      head.position.copy(endPos);
      if (!isCenter) {
        head.rotation.y = -ang + Math.PI / 2;
        head.rotation.x = 0.36;
      }
      head.add(new THREE.Mesh(calyxGeo, mats.sageFoliage));
      head.add(new THREE.Mesh(starBlossomGeo, flowerMat));
      const stamen = new THREE.Mesh(stamenClusterGeo, mats.flowerStamen);
      stamen.position.y = 0.004;
      head.add(stamen);
      tertiaryBotanicals.add(head);
    }

    return potUnit;
  }

  const floralPalette = [mats.petalPeach, mats.petalLilac, mats.petalButtercream];
  const potPlacements = [
    { x: -0.76, y: SURFACE_Y + 0.125, z: -0.25, mat: floralPalette[0] },
    { x: -0.57, y: SURFACE_Y + 0.125, z: -0.25, mat: floralPalette[1] },
    { x: -0.38, y: SURFACE_Y + 0.125, z: -0.25, mat: floralPalette[2] },
    { x: -0.19, y: SURFACE_Y + 0.125, z: -0.25, mat: floralPalette[0] },
    { x: -0.68, y: SURFACE_Y,         z:  0.15, mat: floralPalette[2] },
    { x: -0.47, y: SURFACE_Y,         z:  0.17, mat: floralPalette[0] },
    { x: -0.26, y: SURFACE_Y,         z:  0.15, mat: floralPalette[1] },
  ];

  potPlacements.forEach((cfg, idx) => {
    const pot = buildPottedStarFlowers(idx + 1, cfg.mat);
    pot.position.set(cfg.x, cfg.y, cfg.z);
    pot.rotation.y = rand() * Math.PI * 2;
    secondaryFloral.add(pot);
  });

  // ----------------------------------------------------------------------------
  // 8B. 右侧 (+X)：暖奶油石灰岩托板、双股绞合藤编篮、高脚玻璃钟罩与光泽蜂蜜蛋糕
  // ----------------------------------------------------------------------------
  const secondaryPastry = new THREE.Group();
  secondaryPastry.name = 'Secondary_PastryLimestoneAndWicker';
  primaryMerchandise.add(secondaryPastry);

  const PASTRY_X = 0.37;
  const SLAB_H = 0.034;
  const SLAB_TOP = SURFACE_Y + SLAB_H;

  // 带圆润古典边线与内凹防溢槽的暖奶油色石灰岩展示石板 (#EAD1AD)
  const limestoneBase = new THREE.Mesh(
    createFilletedBlock(0.74, SLAB_H, 0.72, 0.011, 10),
    mats.creamLimestone
  );
  limestoneBase.position.set(PASTRY_X, SURFACE_Y + SLAB_H * 0.5, 0);
  secondaryPastry.add(limestoneBase);

  // 石板四周立体凸边导流框 (CatmullRomCurve3 闭合石质圆润框缘)
  const slabRimCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(PASTRY_X - 0.33, SLAB_TOP, 0.32),
    new THREE.Vector3(PASTRY_X + 0.33, SLAB_TOP, 0.32),
    new THREE.Vector3(PASTRY_X + 0.33, SLAB_TOP, -0.32),
    new THREE.Vector3(PASTRY_X - 0.33, SLAB_TOP, -0.32),
  ], true, 'catmullrom', 0.2);
  const slabRaisedBorder = new THREE.Mesh(
    bakeVertexAO(new THREE.TubeGeometry(slabRimCurve, 96, 0.006, 20, true)),
    mats.creamLimestone
  );
  secondaryPastry.add(slabRaisedBorder);

  // 手工藤编提篮总成 (车削弧腹篮身 + 螺旋绞合粗藤口 + 双股缠绕流线提把)
  const basketGroup = new THREE.Group();
  basketGroup.name = 'Secondary_WovenWickerBasket';
  basketGroup.position.set(PASTRY_X - 0.05, SLAB_TOP, -0.05);
  secondaryPastry.add(basketGroup);

  const basketShellGeo = createLatheProfile([
    [0.000, 0.000],
    [0.145, 0.000],
    [0.165, 0.012],
    [0.205, 0.072],
    [0.218, 0.112],
    [0.200, 0.114],
    [0.186, 0.070],
    [0.142, 0.018],
    [0.000, 0.018],
  ], 56, { bottomDarken: 0.28, cavityDarken: 0.22 });
  const basketShell = new THREE.Mesh(basketShellGeo, mats.wicker);
  basketShell.scale.set(1.18, 1.0, 0.96);
  basketGroup.add(basketShell);

  // 篮口饱满编织卷边圈
  const rimCirclePts = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    rimCirclePts.push(new THREE.Vector3(Math.cos(a) * 0.209 * 1.18, 0.114, Math.sin(a) * 0.209 * 0.96));
  }
  const rimRopeCurve = new THREE.CatmullRomCurve3(rimCirclePts, true);
  basketGroup.add(new THREE.Mesh(
    bakeVertexAO(new THREE.TubeGeometry(rimRopeCurve, 80, 0.015, 24, true)),
    mats.wicker
  ));

  // 双股螺旋绞合藤编拱形提手 (Twisted Double-strand Wicker Handle)
  for (const strandSign of [-1, 1]) {
    const strandPts = [];
    const steps = 24;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const z = THREE.MathUtils.lerp(-0.20, 0.20, t);
      const archY = 0.114 + Math.sin(t * Math.PI) * 0.225;
      const twistAngle = t * Math.PI * 6 + (strandSign > 0 ? 0 : Math.PI);
      const x = Math.cos(twistAngle) * 0.008;
      const dy = Math.sin(twistAngle) * 0.006;
      strandPts.push(new THREE.Vector3(x, archY + dy, z));
    }
    basketGroup.add(createSplineTubeWithCaps(strandPts, 0.0085, mats.wicker, 56, 20));
  }

  // 篮内自然垂褶亚麻衬布 (LatheGeometry 波浪荷叶折边)
  const napkinPts = [
    [0.000, 0.020],
    [0.135, 0.022],
    [0.188, 0.082],
    [0.224, 0.122],
    [0.236, 0.102], // 向篮口外自然翻折垂落
    [0.230, 0.098],
    [0.218, 0.115],
    [0.178, 0.075],
    [0.128, 0.028],
    [0.000, 0.028],
  ];
  const napkinGeo = createLatheProfile(napkinPts, 56);
  // 赋予衬布边缘柔和起伏褶皱
  const nPos = napkinGeo.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const vx = nPos.getX(i);
    const vz = nPos.getZ(i);
    const rad = Math.hypot(vx, vz);
    if (rad > 0.19) {
      const ang = Math.atan2(vz, vx);
      const wave = Math.sin(ang * 9) * 0.007;
      nPos.setY(i, nPos.getY(i) + wave);
    }
  }
  napkinGeo.computeVertexNormals();
  const napkinMesh = new THREE.Mesh(napkinGeo, mats.creamNapkinLinen);
  napkinMesh.scale.set(1.18, 1.0, 0.96);
  basketGroup.add(napkinMesh);

  // Tertiary: 12 瓣菊花模具沟槽金黄蜂蜜蛋糕 (Fluted Brioche Honey Cake + Clearcoat 琥珀糖釉顶)
  const tertiaryPastries = new THREE.Group();
  tertiaryPastries.name = 'Tertiary_FlutedHoneyCakes';
  basketGroup.add(tertiaryPastries);

  const cakeBodyGeo = createLatheProfile([
    [0.000, 0.000],
    [0.033, 0.000],
    [0.038, 0.006],
    [0.044, 0.028],
    [0.041, 0.038],
    [0.026, 0.044],
    [0.000, 0.046],
  ], 48);

  // 在圆周方向压制 12 道烘焙菊花模具圆润凹槽 (Fluting)
  const cbPos = cakeBodyGeo.attributes.position;
  for (let i = 0; i < cbPos.count; i++) {
    const x = cbPos.getX(i);
    const y = cbPos.getY(i);
    const z = cbPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.015 && y > 0.003 && y < 0.041) {
      const ang = Math.atan2(z, x);
      const flute = 1.0 + 0.055 * Math.cos(ang * 12);
      cbPos.setX(i, x * flute);
      cbPos.setZ(i, z * flute);
    }
  }
  bakeVertexAO(cakeBodyGeo, { bottomDarken: 0.26 });

  // 顶部流淌感厚琥珀蜂蜜糖釉盖 (波浪垂滴边缘)
  const honeyGlazeCapGeo = createLatheProfile([
    [0.000, 0.034],
    [0.042, 0.033],
    [0.0435, 0.037],
    [0.037, 0.044],
    [0.020, 0.048],
    [0.000, 0.0495],
  ], 48);
  const glPos = honeyGlazeCapGeo.attributes.position;
  for (let i = 0; i < glPos.count; i++) {
    const x = glPos.getX(i);
    const y = glPos.getY(i);
    const z = glPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.032 && y < 0.040) {
      const ang = Math.atan2(z, x);
      glPos.setY(i, y + Math.sin(ang * 7) * 0.0035); // 糖浆自然垂滴弧线
    }
  }
  honeyGlazeCapGeo.computeVertexNormals();

  function buildHoneyCake() {
    const cg = new THREE.Group();
    cg.add(new THREE.Mesh(cakeBodyGeo, mats.honeyCakeCrumb));
    cg.add(new THREE.Mesh(honeyGlazeCapGeo, mats.amberHoneyGlaze));
    return cg;
  }

  const cakePileCoords = [
    [0.00, 0.032, 0.00],
    [-0.092, 0.034, -0.042],
    [0.092, 0.034, -0.042],
    [-0.092, 0.034, 0.048],
    [0.092, 0.034, 0.048],
    [0.00, 0.034, -0.092],
    [0.00, 0.034, 0.092],
    [-0.048, 0.076, -0.015],
    [0.048, 0.076, 0.015],
    [0.00, 0.078, 0.052],
    [0.00, 0.078, -0.052],
    [0.00, 0.116, 0.00], // 顶层饱满视觉焦点
  ];
  for (const [cx, cy, cz] of cakePileCoords) {
    const cake = buildHoneyCake();
    cake.position.set(cx, cy, cz);
    cake.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    tertiaryPastries.add(cake);
  }

  // 右前侧：车削高脚黄铜试吃展示盘 + 吹制透光玻璃防尘钟罩 (Glass Cloche - 展现 transmission 透光质感)
  const pedestalStandGroup = new THREE.Group();
  pedestalStandGroup.name = 'Secondary_PedestalTrayAndGlassCloche';
  pedestalStandGroup.position.set(PASTRY_X + 0.17, SLAB_TOP, 0.20);
  secondaryPastry.add(pedestalStandGroup);

  const brassPedestalGeo = createLatheProfile([
    [0.000, 0.000],
    [0.058, 0.000],
    [0.054, 0.008],
    [0.022, 0.018],
    [0.016, 0.042],
    [0.028, 0.054],
    [0.108, 0.060],
    [0.116, 0.068],
    [0.110, 0.072],
    [0.098, 0.064],
    [0.000, 0.064],
  ], 56);
  pedestalStandGroup.add(new THREE.Mesh(brassPedestalGeo, mats.brushedBrass));

  // 托盘内陈列 2 枚试吃蜂蜜蛋糕
  for (const [sx, sz] of [[-0.042, -0.008], [0.042, 0.012]]) {
    const sample = buildHoneyCake();
    sample.position.set(sx, 0.064, sz);
    sample.rotation.y = rand() * Math.PI;
    pedestalStandGroup.add(sample);
  }

  // 手工吹制微厚壁玻璃钟罩 (双层内外壁封闭车削截面，物理折射更真实)
  const glassClocheGeo = createLatheProfile([
    [0.096, 0.064],
    [0.102, 0.064],
    [0.101, 0.132],
    [0.082, 0.168],
    [0.044, 0.188],
    [0.014, 0.194],
    [0.020, 0.208], // 玻璃球形提钮
    [0.014, 0.220],
    [0.000, 0.223],
    [0.000, 0.186],
    [0.040, 0.181],
    [0.076, 0.162],
    [0.095, 0.130],
    [0.096, 0.064],
  ], 56, { bottomDarken: 0.05, cavityDarken: 0.05 });
  pedestalStandGroup.add(new THREE.Mesh(glassClocheGeo, mats.artisanBlownGlass));

  // ============================================================================
  // 9. 阴影、平滑法线全量校验与精确 y = 0 平面贴合校准
  // ============================================================================
  rootGroup.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(rootGroup);
  if (Math.abs(initialBox.min.y) > 1e-6) {
    const offsetY = -initialBox.min.y;
    for (const child of rootGroup.children) {
      child.position.y += offsetY;
    }
  }

  // 遍历所有子 Mesh：统一重算顶点法线并开启投射/接收阴影
  const processedGeos = new Set();
  let meshCount = 0;
  rootGroup.traverse((node) => {
    if (node.isMesh) {
      meshCount++;
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.geometry && !processedGeos.has(node.geometry)) {
        node.geometry.computeVertexNormals();
        processedGeos.add(node.geometry);
      }
    }
  });

  rootGroup.updateMatrixWorld(true);
  const verifiedBox = new THREE.Box3().setFromObject(rootGroup);
  const dims = new THREE.Vector3();
  verifiedBox.getSize(dims);

  rootGroup.userData.assetReport = {
    dimensionsMeters: {
      lengthX: Number(dims.x.toFixed(3)), // ~2.18m
      widthZ: Number(dims.z.toFixed(3)),  // ~1.09m
      heightY: Number(dims.y.toFixed(3)), // ~2.30m
    },
    groundMinY: Number(verifiedBox.min.y.toFixed(5)), // 0.00000
    totalMeshes: meshCount,
    hierarchy: rootGroup.children.map((g) => g.name),
  };

  rootGroup.userData.dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return rootGroup;
}
