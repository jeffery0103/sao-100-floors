import * as THREE from './lite-three.js';

/**
 * 建立英雄级精度的欧式工匠市集双臂街灯 3D 物件
 * - 总高精准 4.20m，底座严格平贴 y = 0.000 平面
 * - 水密闭合（Watertight）厚实网格，专为 GLB 导出与高精度渲染优化
 *
 * @param {Object}  [options]
 * @param {boolean} [options.enableLights=false] - 是否启用灯笼内部动态 PointLight（棚拍默认关闭以防地面硬阴影）
 * @param {number}  [options.lightIntensity=2.4] - 点光源强度
 * @param {boolean} [options.castShadow=false]   - 是否投射阴影
 * @returns {THREE.Group} 含完整层级与 userData.dispose() 的街灯群组
 */
export function createArtisanStreetlamp(options = {}) {
  const {
    enableLights = false,
    lightIntensity = 2.4,
    castShadow = false,
  } = options;

  const root = new THREE.Group();
  root.name = 'ArtisanStreetlamp_HeroAsset';

  // ============================================================================
  // 1. 程序化手作 PBR 纹理生成器 (纯 DataTexture，零外部 IO，兼容 Node/WebGPU/WebGL)
  // ============================================================================
  const generatedTextures = [];

  function hash2D(x, y, seed = 1) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function valueNoise(x, y, seed = 1) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash2D(xi, yi, seed);
    const b = hash2D(xi + 1, yi, seed);
    const c = hash2D(xi, yi + 1, seed);
    const d = hash2D(xi + 1, yi + 1, seed);
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(a, b, u),
      THREE.MathUtils.lerp(c, d, u),
      v
    );
  }

  function fbm(x, y, octaves = 4, seed = 1) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      val += amp * valueNoise(x * freq, y * freq, seed + i * 13);
      freq *= 2.02;
      amp *= 0.5;
    }
    return val;
  }

  function makeDataTex(size, isSRGB, pixelFn, repeatX = 1, repeatY = 1) {
    const data = new Uint8Array(size * size * 4);
    const out = [0, 0, 0, 255];
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        pixelFn(u, v, out);
        const idx = (y * size + x) * 4;
        data[idx] = THREE.MathUtils.clamp(Math.round(out[0]), 0, 255);
        data[idx + 1] = THREE.MathUtils.clamp(Math.round(out[1]), 0, 255);
        data[idx + 2] = THREE.MathUtils.clamp(Math.round(out[2]), 0, 255);
        data[idx + 3] = THREE.MathUtils.clamp(Math.round(out[3]), 0, 255);
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    generatedTextures.push(tex);
    return tex;
  }

  // 1A. 氧化铜绿斑驳纹理 (#51AFA1 基底 + 暗古铜底色磨损与粉白铜锈层次)
  const verdigrisMap = makeDataTex(128, true, (u, v, out) => {
    const n = fbm(u * 9, v * 9, 4, 11);
    const streak = fbm(u * 22, v * 5, 3, 27);
    const bronzeShow = Math.max(0, 1 - n * 2.35);
    const r = THREE.MathUtils.lerp(81, 132, n * 0.35) + bronzeShow * 45 + (streak - 0.5) * 18;
    const g = THREE.MathUtils.lerp(175, 198, n * 0.5) - bronzeShow * 55 + (streak - 0.5) * 16;
    const b = THREE.MathUtils.lerp(161, 178, n * 0.45) - bronzeShow * 68 + (streak - 0.5) * 14;
    out[0] = r; out[1] = g; out[2] = b; out[3] = 255;
  }, 2, 2);

  const verdigrisBump = makeDataTex(128, false, (u, v, out) => {
    const h = fbm(u * 14, v * 14, 4, 19) * 255;
    out[0] = h; out[1] = h; out[2] = h; out[3] = 255;
  }, 2, 2);

  // 1B. 暖色拉丝黄铜纹理 (#ECAF62 + 细腻金属拉丝纹理)
  const brassBump = makeDataTex(128, false, (u, v, out) => {
    const brush = valueNoise(u * 95, v * 8, 31) * 0.65 + fbm(u * 12, v * 12, 3, 41) * 0.35;
    const h = brush * 255;
    out[0] = h; out[1] = h; out[2] = h; out[3] = 255;
  }, 2, 2);

  // 1C. 暖奶油石灰岩肌理 (#EAD1AD + 细微矿物砂点与石材气孔)
  const limestoneMap = makeDataTex(128, true, (u, v, out) => {
    const base = fbm(u * 8, v * 8, 4, 53);
    const grain = hash2D(Math.floor(u * 128), Math.floor(v * 128), 61);
    const delta = (base - 0.5) * 22 + (grain - 0.5) * 11;
    out[0] = 234 + delta;
    out[1] = 209 + delta * 0.92;
    out[2] = 173 + delta * 0.85;
    out[3] = 255;
  }, 2, 2);

  const limestoneBump = makeDataTex(128, false, (u, v, out) => {
    const pock = Math.pow(fbm(u * 16, v * 16, 4, 67), 1.4) * 255;
    out[0] = pock; out[1] = pock; out[2] = pock; out[3] = 255;
  }, 2, 2);

  // 1D. 深栗木雕木纹 (#5E3522 + 纵向年轮纤维)
  const timberMap = makeDataTex(128, true, (u, v, out) => {
    const warp = fbm(u * 4, v * 4, 3, 73) * 0.25;
    const ring = Math.sin((u * 18 + warp * 12) * Math.PI);
    const fiber = valueNoise(u * 60, v * 10, 79);
    const shade = ring * 11 + (fiber - 0.5) * 10;
    out[0] = 94 + shade;
    out[1] = 53 + shade * 0.65;
    out[2] = 34 + shade * 0.45;
    out[3] = 255;
  }, 1, 1);

  // 1E. 亚麻十字编织纹理 (Matte Woven Linen)
  const linenMap = makeDataTex(128, true, (u, v, out) => {
    const wx = Math.sin(u * Math.PI * 64);
    const wy = Math.sin(v * Math.PI * 64);
    const weave = (wx * wx * 0.5 + wy * wy * 0.5) * 14 + (fbm(u * 8, v * 8, 3, 89) - 0.5) * 12;
    out[0] = 226 + weave;
    out[1] = 215 + weave;
    out[2] = 197 + weave;
    out[3] = 255;
  }, 2, 2);

  const linenBump = makeDataTex(128, false, (u, v, out) => {
    const wx = Math.abs(Math.sin(u * Math.PI * 64));
    const wy = Math.abs(Math.sin(v * Math.PI * 64));
    const h = (wx * 0.5 + wy * 0.5) * 255;
    out[0] = h; out[1] = h; out[2] = h; out[3] = 255;
  }, 2, 2);

  // 1F. 赤陶手工拉坯横纹 (Handcrafted Wheel-Thrown Terracotta)
  const terracottaMap = makeDataTex(128, true, (u, v, out) => {
    const throwRings = Math.sin(v * Math.PI * 38) * 7;
    const clay = (fbm(u * 12, v * 12, 3, 97) - 0.5) * 18;
    out[0] = 198 + throwRings + clay;
    out[1] = 106 + (throwRings + clay) * 0.65;
    out[2] = 71 + (throwRings + clay) * 0.48;
    out[3] = 255;
  }, 1, 1);

  // 1G. 手工吹制暖琥珀磨砂玻璃渐变 (中心暖亮，边缘深琥珀)
  const amberGlassMap = makeDataTex(128, true, (u, v, out) => {
    const cy = 1 - Math.abs(v - 0.52) * 1.65;
    const glow = THREE.MathUtils.clamp(cy, 0, 1);
    const seedBubble = fbm(u * 18, v * 18, 3, 109) * 16;
    out[0] = THREE.MathUtils.lerp(236, 255, glow);
    out[1] = THREE.MathUtils.lerp(142, 216, glow) + seedBubble * 0.4;
    out[2] = THREE.MathUtils.lerp(42, 128, glow);
    out[3] = 255;
  }, 1, 1);

  // ============================================================================
  // 2. PBR 材质定义 (严格锁定 Style Lock 色板与细腻表面凹凸)
  // ============================================================================
  const materials = {
    limestone: new THREE.MeshStandardMaterial({
      name: 'CreamLimestone',
      color: 0xFFFFFF,
      map: limestoneMap,
      bumpMap: limestoneBump,
      bumpScale: 0.004,
      roughness: 0.85,
      metalness: 0.02,
    }),
    chestnutTimber: new THREE.MeshStandardMaterial({
      name: 'DarkChestnutTimber',
      color: 0xFFFFFF,
      map: timberMap,
      bumpMap: timberMap,
      bumpScale: 0.005,
      roughness: 0.74,
      metalness: 0.04,
    }),
    brushedBrass: new THREE.MeshStandardMaterial({
      name: 'WarmBrushedBrass',
      color: 0xECAF62,
      bumpMap: brassBump,
      bumpScale: 0.0025,
      roughnessMap: brassBump,
      roughness: 0.32,
      metalness: 0.84,
    }),
    verdigrisCopper: new THREE.MeshStandardMaterial({
      name: 'AgedVerdigrisCopper',
      color: 0xFFFFFF,
      map: verdigrisMap,
      bumpMap: verdigrisBump,
      bumpScale: 0.0045,
      roughness: 0.58,
      metalness: 0.34,
    }),
    darkIron: new THREE.MeshStandardMaterial({
      name: 'ForgedDarkIron',
      color: 0x2A2D33,
      bumpMap: limestoneBump,
      bumpScale: 0.0025,
      roughness: 0.48,
      metalness: 0.76,
    }),
    agedBronze: new THREE.MeshStandardMaterial({
      name: 'AgedPlinthBronze',
      color: 0x6E5037,
      bumpMap: brassBump,
      bumpScale: 0.003,
      roughness: 0.43,
      metalness: 0.78,
    }),
    wovenLinen: new THREE.MeshStandardMaterial({
      name: 'MatteWovenLinen',
      color: 0xFFFFFF,
      map: linenMap,
      bumpMap: linenBump,
      bumpScale: 0.004,
      roughness: 0.94,
      metalness: 0.0,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      name: 'HandcraftedTerracotta',
      color: 0xFFFFFF,
      map: terracottaMap,
      bumpMap: terracottaMap,
      bumpScale: 0.004,
      roughness: 0.82,
      metalness: 0.02,
    }),
    sageGreen: new THREE.MeshStandardMaterial({
      name: 'SoftSageFoliage',
      color: 0x89A580,
      roughness: 0.72,
      metalness: 0.0,
    }),
    peachPink: new THREE.MeshStandardMaterial({
      name: 'PastelPeachBloom',
      color: 0xF5A596,
      roughness: 0.62,
      metalness: 0.0,
    }),
    buttercream: new THREE.MeshStandardMaterial({
      name: 'PastelButtercreamBloom',
      color: 0xFAE29C,
      roughness: 0.60,
      metalness: 0.0,
    }),
    amberGlass: new THREE.MeshPhysicalMaterial({
      name: 'WarmAmberSeededGlass',
      color: 0xFFFFFF,
      map: amberGlassMap,
      emissive: 0xFF9424,
      emissiveMap: amberGlassMap,
      emissiveIntensity: 0.46,
      roughness: 0.22,
      metalness: 0.0,
      transmission: 0.58,
      thickness: 0.05,
      ior: 1.49,
      transparent: true,
      opacity: 0.90,
    }),
    lanternCore: new THREE.MeshStandardMaterial({
      name: 'WarmMantleGlow',
      color: 0xFFF7DF,
      emissive: 0xFFC25C,
      emissiveIntensity: 1.65,
      roughness: 0.2,
      metalness: 0.0,
    }),
  };

  // ============================================================================
  // 3. 高阶几何雕刻与合并工具 (无扭曲变径卷草、雕塑花瓣、老鼠簕叶、零泄漏合并)
  // ============================================================================
  const UP = new THREE.Vector3(0, 1, 0);
  const Z_AXIS = new THREE.Vector3(0, 0, 1);
  const tmpMat4 = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3(1, 1, 1);

  function transformGeo(rawGeo, matrix) {
    const nonIndexed = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    rawGeo.dispose();
    if (matrix) nonIndexed.applyMatrix4(matrix);
    if (!nonIndexed.attributes.normal) nonIndexed.computeVertexNormals();
    return nonIndexed;
  }

  function stampTemplate(templateGeo, matrix) {
    const clone = templateGeo.clone();
    if (matrix) clone.applyMatrix4(matrix);
    return clone;
  }

  function mergeGeometries(geos) {
    let totalVerts = 0;
    for (const g of geos) totalVerts += g.attributes.position.count;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    let vOffset = 0;
    for (const g of geos) {
      const posAttr = g.attributes.position;
      const normAttr = g.attributes.normal;
      const uvAttr = g.attributes.uv;
      const count = posAttr.count;

      positions.set(posAttr.array, vOffset * 3);
      normals.set(normAttr.array, vOffset * 3);
      if (uvAttr) uvs.set(uvAttr.array, vOffset * 2);
      vOffset += count;
      g.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    merged.computeBoundingSphere();
    return merged;
  }

  function buildMesh(geos, material, name) {
    const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = castShadow;
    return mesh;
  }

  function makeStrutGeo(p1, p2, r1, r2 = r1, radialSegs = 10) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    tmpQuat.setFromUnitVectors(UP, dir.normalize());
    tmpMat4.compose(mid, tmpQuat, tmpScale);
    return transformGeo(new THREE.CylinderGeometry(r2, r1, len, radialSegs, 1, false), tmpMat4);
  }

  /**
   * 平行传输无翻转锻造变径管体 (含两端水密闭合端盖 + 可选方形锻铁倒角截面)
   */
  function createTaperedScrollGeo(curve, tubularSegs, radialSegs, radiusFn, squareness = 0.22, matrix = null) {
    const ringStride = radialSegs + 1;
    const ringCount = tubularSegs + 1;
    const bodyVerts = ringCount * ringStride;
    const capVerts = 2 + 2 * ringStride;
    const totalVerts = bodyVerts + capVerts;

    const positions = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices = [];

    const prevNormal = new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const binormal = new THREE.Vector3();
    const pt = new THREE.Vector3();

    // 初始正交标架
    curve.getTangentAt(0, tangent).normalize();
    if (Math.abs(tangent.dot(Z_AXIS)) < 0.92) {
      normal.crossVectors(Z_AXIS, tangent).normalize();
    } else {
      normal.crossVectors(UP, tangent).normalize();
    }
    prevNormal.copy(normal);

    const ringCenters = [];
    const ringRadii = [];

    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      curve.getPointAt(t, pt);
      curve.getTangentAt(t, tangent).normalize();

      // 平行传输投影，彻底消除 S 型拐点 180° 翻转
      normal.copy(prevNormal).addScaledVector(tangent, -prevNormal.dot(tangent));
      if (normal.lengthSq() < 1e-6) {
        normal.crossVectors(Z_AXIS, tangent);
      }
      normal.normalize();
      prevNormal.copy(normal);
      binormal.crossVectors(tangent, normal).normalize();

      const r = Math.max(0.0025, radiusFn(t));
      ringCenters.push(pt.clone());
      ringRadii.push(r);

      for (let j = 0; j <= radialSegs; j++) {
        const v = j / radialSegs;
        const ang = v * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        // 锻铁微方倒角截面 (Superellipse 质感，比纯圆管更具手工锻造感)
        const superR = r * (1 - squareness * 0.12 * Math.cos(4 * ang));
        const vx = pt.x + (normal.x * ca + binormal.x * sa) * superR;
        const vy = pt.y + (normal.y * ca + binormal.y * sa) * superR;
        const vz = pt.z + (normal.z * ca + binormal.z * sa) * superR;

        const idx = i * ringStride + j;
        positions[idx * 3] = vx;
        positions[idx * 3 + 1] = vy;
        positions[idx * 3 + 2] = vz;
        uvs[idx * 2] = t * 4;
        uvs[idx * 2 + 1] = v;
      }
    }

    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * ringStride + j;
        const b = (i + 1) * ringStride + j;
        const c = (i + 1) * ringStride + (j + 1);
        const d = i * ringStride + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    // 首尾水密闭合端盖 (Watertight Caps)
    let cIdx = bodyVerts;
    const cStart = ringCenters[0];
    positions[cIdx * 3] = cStart.x;
    positions[cIdx * 3 + 1] = cStart.y;
    positions[cIdx * 3 + 2] = cStart.z;
    const startCenterIdx = cIdx++;
    for (let j = 0; j <= radialSegs; j++) {
      positions[cIdx * 3] = positions[j * 3];
      positions[cIdx * 3 + 1] = positions[j * 3 + 1];
      positions[cIdx * 3 + 2] = positions[j * 3 + 2];
      cIdx++;
    }
    for (let j = 0; j < radialSegs; j++) {
      indices.push(startCenterIdx, startCenterIdx + 1 + (j + 1), startCenterIdx + 1 + j);
    }

    const cEnd = ringCenters[tubularSegs];
    const lastRingBase = tubularSegs * ringStride;
    positions[cIdx * 3] = cEnd.x;
    positions[cIdx * 3 + 1] = cEnd.y;
    positions[cIdx * 3 + 2] = cEnd.z;
    const endCenterIdx = cIdx++;
    for (let j = 0; j <= radialSegs; j++) {
      const src = lastRingBase + j;
      positions[cIdx * 3] = positions[src * 3];
      positions[cIdx * 3 + 1] = positions[src * 3 + 1];
      positions[cIdx * 3 + 2] = positions[src * 3 + 2];
      cIdx++;
    }
    for (let j = 0; j < radialSegs; j++) {
      indices.push(endCenterIdx, endCenterIdx + 1 + j, endCenterIdx + 1 + (j + 1));
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return transformGeo(geo, matrix);
  }

  /**
   * 建立古典阿提卡收分微鼓凹槽柱 (16 道圆弧凹槽 + 顶端半球收口 + 建筑微鼓曲线 Entasis)
   */
  function createEntasisFlutedPoleGeo(rTop, rBottom, height, radialSegs = 96, heightSegs = 48, flutes = 16, depth = 0.0085) {
    const geo = new THREE.CylinderGeometry(rTop, rBottom, height, radialSegs, heightSegs, false);
    const pos = geo.attributes.position;
    const halfH = height * 0.5;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const rBase = Math.hypot(x, z);
      const tY = (y + halfH) / height;

      if (rBase > 1e-4) {
        // 建筑微鼓曲线 (Entasis): 中下段略微饱满，视觉更挺拔优雅
        const entasis = 1.0 + 0.042 * Math.sin(tY * Math.PI);
        let rNew = rBase * entasis;

        if (tY > 0.03 && tY < 0.97) {
          const angle = Math.atan2(z, x);
          const endMask = Math.sin(Math.min(1, Math.min(tY - 0.03, 0.97 - tY) / 0.06) * (Math.PI * 0.5));
          const groove = Math.pow(Math.max(0, Math.cos(angle * flutes)), 1.35);
          const taperScale = THREE.MathUtils.lerp(1.0, rTop / rBottom, tY);
          rNew -= depth * taperScale * groove * endMask;
        }

        const s = rNew / rBase;
        pos.setX(i, x * s);
        pos.setZ(i, z * s);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * 预建雕塑模板 1：古典老鼠簕叶 (Sculpted Acanthus Leaf Template，叶根位于原点，沿 +Y 生长并向外卷曲)
   */
  function createAcanthusLeafTemplate() {
    const geo = new THREE.SphereGeometry(1, 14, 16);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = (y + 1) * 0.5; // 0 -> 1

      // 5 对波浪叶裂 + 顶端收尖
      const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const lobes = 1.0 + 0.22 * Math.sin(t * Math.PI * 5.0) * Math.sin(t * Math.PI);
      const width = x * 0.34 * env * lobes;

      // 中央隆起叶脉脊线 + 叶片厚度
      const spine = Math.exp(-x * x * 9.0) * 0.055 * Math.sin(t * Math.PI);
      const curlOut = Math.pow(t, 2.3) * 0.26 - Math.sin(t * Math.PI) * 0.06;
      const thick = z * 0.048 * (1.1 - t * 0.55) + spine + curlOut;

      pos.setXYZ(i, width, t * 1.0, thick);
    }
    geo.computeVertexNormals();
    return transformGeo(geo, null);
  }

  /**
   * 预建雕塑模板 2：吉卜力手作内凹杯状花瓣 (Cupped Teardrop Rose Petal，根部位于原点)
   */
  function createCuppedPetalTemplate() {
    const geo = new THREE.SphereGeometry(1, 10, 10);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = (y + 1) * 0.5; // 0 (根) -> 1 (瓣尖)

      // 倒卵形宽花瓣轮廓
      const widthProfile = Math.sin(Math.pow(t, 0.62) * Math.PI);
      const px = x * 0.68 * widthProfile;
      const py = t * 1.0;
      // 内凹杯状曲率 + 顶端微向外翻唇
      const cup = (x * x) * 0.24 * widthProfile;
      const lip = Math.pow(t, 3.0) * 0.16 - Math.sin(t * Math.PI) * 0.14;
      const pz = z * 0.13 * (1.0 - t * 0.35) - cup + lip;

      pos.setXYZ(i, px, py, pz);
    }
    geo.computeVertexNormals();
    return transformGeo(geo, null);
  }

  const acanthusTemplate = createAcanthusLeafTemplate();
  const petalTemplate = createCuppedPetalTemplate();

  /**
   * 生成真实阿基米德螺旋锻造涡卷 (Volute Spiral Curve)
   */
  function makeSpiralPoints(cx, cy, rOuter, rInner, turns, steps, side, dirSign = 1) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const theta = u * turns * Math.PI * 2 * dirSign;
      const r = THREE.MathUtils.lerp(rOuter, rInner, Math.pow(u, 0.85));
      pts.push(new THREE.Vector3(
        cx + side * Math.cos(theta) * r,
        cy + Math.sin(theta) * r,
        0
      ));
    }
    return pts;
  }

  // ============================================================================
  // 4. 静态主体：古典八角雕花基座 + 老鼠簕叶凹槽柱 + 双层涡卷锻造灯臂 + 市集亚麻垂幔
  // ============================================================================
  const staticStructure = new THREE.Group();
  staticStructure.name = 'StaticStructure';

  const limestoneGeos = [];
  const bronzeGeos = [];
  const timberGeos = [];
  const linenGeos = [];
  const ironGeos = [];
  const brassGeos = [];
  const verdigrisGeos = [];

  const octRot = Math.PI / 8;
  const cosOct = Math.cos(octRot);

  // --- 4A. 八角古典线脚石灰岩与青铜基座 (严格 y = 0.000 -> 0.880m) ---
  const plinthStoneProfile = [
    new THREE.Vector2(0.000, 0.000), // 绝对平贴 y = 0 地面
    new THREE.Vector2(0.415, 0.000),
    new THREE.Vector2(0.415, 0.075), // 底层厚石础
    new THREE.Vector2(0.392, 0.098), // 45° 石材倒角
    new THREE.Vector2(0.392, 0.145), // 二阶方台
    new THREE.Vector2(0.350, 0.165),
    new THREE.Vector2(0.305, 0.230), // 衔接主座身底
    new THREE.Vector2(0.268, 0.630), // 微收分八角主座身
    new THREE.Vector2(0.308, 0.658), // 上挑古典檐口托线
    new THREE.Vector2(0.312, 0.702), // 压顶冠石外缘
    new THREE.Vector2(0.272, 0.730), // 压顶斜坡
    new THREE.Vector2(0.000, 0.730),
  ];
  tmpMat4.makeRotationY(octRot);
  limestoneGeos.push(transformGeo(new THREE.LatheGeometry(plinthStoneProfile, 8), tmpMat4));

  // 基座上下两道车削圆弧青铜阿提卡线脚 (Torus-Scotia-Torus Bronze Moldings)
  const lowerBronzeProfile = [
    new THREE.Vector2(0.280, 0.158),
    new THREE.Vector2(0.358, 0.158),
    new THREE.Vector2(0.368, 0.176),
    new THREE.Vector2(0.342, 0.198),
    new THREE.Vector2(0.326, 0.218),
    new THREE.Vector2(0.312, 0.234),
    new THREE.Vector2(0.260, 0.234),
  ];
  bronzeGeos.push(transformGeo(new THREE.LatheGeometry(lowerBronzeProfile, 32), null));

  const upperBronzeBellProfile = [
    new THREE.Vector2(0.000, 0.728),
    new THREE.Vector2(0.262, 0.728),
    new THREE.Vector2(0.272, 0.748),
    new THREE.Vector2(0.235, 0.778),
    new THREE.Vector2(0.182, 0.825),
    new THREE.Vector2(0.152, 0.865),
    new THREE.Vector2(0.138, 0.885),
    new THREE.Vector2(0.000, 0.885),
  ];
  bronzeGeos.push(transformGeo(new THREE.LatheGeometry(upperBronzeBellProfile, 16), null));

  // 8 组八角转角锻造青铜护角包座 + 铆钉
  for (let i = 0; i < 8; i++) {
    const cornerAng = i * (Math.PI * 0.25) + octRot;
    const bolsterMat = new THREE.Matrix4()
      .makeRotationY(cornerAng)
      .multiply(new THREE.Matrix4().makeTranslation(0, 0.08, 0.388))
      .multiply(new THREE.Matrix4().makeScale(0.18, 0.16, 0.18));
    bronzeGeos.push(stampTemplate(acanthusTemplate, bolsterMat));

    // 冠部青铜钟座 8 颗大圆头黄铜铆钉
    const rRiv = 0.212;
    const aFace = i * (Math.PI * 0.25);
    tmpMat4.makeTranslation(Math.sin(aFace) * rRiv, 0.795, Math.cos(aFace) * rRiv);
    brassGeos.push(transformGeo(new THREE.SphereGeometry(0.0095, 10, 8), tmpMat4));
  }

  // 主座身 4 正面：哥特尖拱深栗木雕镶板 (#5E3522) + 拉丝黄铜铆钉外框
  // 主座身 4 斜面：石灰岩浮雕太阳花饰圆章 (Carved Limestone Rosettes)
  const archW = 0.068;
  const archH = 0.115;
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-archW, -archH);
  frameShape.lineTo(archW, -archH);
  frameShape.lineTo(archW, archH * 0.45);
  frameShape.quadraticCurveTo(archW, archH, 0, archH * 1.18);
  frameShape.quadraticCurveTo(-archW, archH, -archW, archH * 0.45);
  frameShape.closePath();

  const woodW = 0.052;
  const woodH = 0.098;
  const woodShape = new THREE.Shape();
  woodShape.moveTo(-woodW, -woodH);
  woodShape.lineTo(woodW, -woodH);
  woodShape.lineTo(woodW, woodH * 0.45);
  woodShape.quadraticCurveTo(woodW, woodH, 0, woodH * 1.15);
  woodShape.quadraticCurveTo(-woodW, woodH, -woodW, woodH * 0.45);
  woodShape.closePath();

  const dieMidApothem = ((0.305 + 0.268) * 0.5) * cosOct;
  const dieSlope = Math.atan2((0.305 - 0.268) * cosOct, 0.40);

  for (let i = 0; i < 4; i++) {
    const yaw = i * (Math.PI * 0.5);
    const faceMat = new THREE.Matrix4()
      .makeRotationY(yaw)
      .multiply(new THREE.Matrix4().makeTranslation(0, 0.43, dieMidApothem - 0.003))
      .multiply(new THREE.Matrix4().makeRotationX(-dieSlope));

    // 黄铜拱形底框
    brassGeos.push(transformGeo(
      new THREE.ExtrudeGeometry(frameShape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }),
      faceMat
    ));

    // 深栗木内嵌雕花板
    const woodMat = faceMat.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.002, 0.011));
    timberGeos.push(transformGeo(
      new THREE.ExtrudeGeometry(woodShape, { depth: 0.010, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }),
      woodMat
    ));

    // 栗木板中央立体行会鸢尾/星芒浮雕徽章 + 6 颗微型黄铜铆钉
    for (let k = 0; k < 4; k++) {
      const leafAng = k * (Math.PI * 0.5);
      const crestLeafMat = faceMat.clone()
        .multiply(new THREE.Matrix4().makeTranslation(0, 0.008, 0.023))
        .multiply(new THREE.Matrix4().makeRotationZ(leafAng))
        .multiply(new THREE.Matrix4().makeScale(0.036, 0.055, 0.03));
      brassGeos.push(stampTemplate(petalTemplate, crestLeafMat));
    }
    const centerBossMat = faceMat.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.008, 0.025));
    verdigrisGeos.push(transformGeo(new THREE.SphereGeometry(0.012, 10, 8), centerBossMat));

    const rivetCoords = [
      [-0.060, -0.105], [0.060, -0.105],
      [-0.060, 0.045], [0.060, 0.045],
      [0.0, 0.128],
    ];
    for (const [rx, ry] of rivetCoords) {
      const rMat = faceMat.clone().multiply(new THREE.Matrix4().makeTranslation(rx, ry, 0.015));
      brassGeos.push(transformGeo(new THREE.SphereGeometry(0.0055, 8, 6), rMat));
    }

    // 4 个 45° 斜向切面：石灰岩手工雕刻圆花饰 (Stone Rosette Medallion)
    const diagMat = new THREE.Matrix4()
      .makeRotationY(yaw + Math.PI * 0.25)
      .multiply(new THREE.Matrix4().makeTranslation(0, 0.43, dieMidApothem - 0.002))
      .multiply(new THREE.Matrix4().makeRotationX(-dieSlope));

    limestoneGeos.push(transformGeo(new THREE.TorusGeometry(0.052, 0.009, 10, 20), diagMat));
    for (let p = 0; p < 6; p++) {
      const pa = (p / 6) * Math.PI * 2;
      const rosMat = diagMat.clone()
        .multiply(new THREE.Matrix4().makeRotationZ(pa))
        .multiply(new THREE.Matrix4().makeTranslation(0, 0.010, 0.004))
        .multiply(new THREE.Matrix4().makeScale(0.026, 0.036, 0.025));
      limestoneGeos.push(stampTemplate(petalTemplate, rosMat));
    }
    bronzeGeos.push(transformGeo(new THREE.SphereGeometry(0.012, 10, 8), diagMat.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.006))));
  }

  // --- 4B. 柱底铸铁老鼠簕叶抱柱花萼 + 16 槽微鼓收分铸铁灯柱 (y = 0.86m -> 3.86m) ---
  // 8 片立体铸铁老鼠簕叶向上包裹灯柱根部
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const calyxMat = new THREE.Matrix4()
      .makeRotationY(a)
      .multiply(new THREE.Matrix4().makeTranslation(0, 0.875, 0.112))
      .multiply(new THREE.Matrix4().makeRotationX(-0.08))
      .multiply(new THREE.Matrix4().makeScale(0.24, 0.29, 0.16));
    ironGeos.push(stampTemplate(acanthusTemplate, calyxMat));
  }

  // 16 槽微鼓收分主柱体
  tmpMat4.makeTranslation(0, 2.36, 0);
  ironGeos.push(transformGeo(createEntasisFlutedPoleGeo(0.054, 0.116, 3.00, 96, 48, 16, 0.0085), tmpMat4));

  // 多段精致车削黄铜节环与珠饰箍 (Astragal Collars & Micro-Rivet Bands)
  function addOrnateBrassCollar(yCenter, radius, height, rivetCount = 10) {
    const profile = [
      new THREE.Vector2(radius * 0.75, yCenter - height * 0.5),
      new THREE.Vector2(radius + 0.016, yCenter - height * 0.5),
      new THREE.Vector2(radius + 0.020, yCenter - height * 0.36),
      new THREE.Vector2(radius + 0.008, yCenter - height * 0.24),
      new THREE.Vector2(radius + 0.008, yCenter + height * 0.24),
      new THREE.Vector2(radius + 0.020, yCenter + height * 0.36),
      new THREE.Vector2(radius + 0.016, yCenter + height * 0.5),
      new THREE.Vector2(radius * 0.75, yCenter + height * 0.5),
    ];
    brassGeos.push(transformGeo(new THREE.LatheGeometry(profile, 28), null));

    for (let i = 0; i < rivetCount; i++) {
      const a = (i / rivetCount) * Math.PI * 2;
      tmpMat4.makeTranslation(Math.sin(a) * (radius + 0.009), yCenter, Math.cos(a) * (radius + 0.009));
      brassGeos.push(transformGeo(new THREE.SphereGeometry(0.006, 8, 6), tmpMat4));
    }
  }

  addOrnateBrassCollar(0.89, 0.122, 0.065, 12); // 柱底抱箍
  addOrnateBrassCollar(1.66, 0.100, 0.085, 10); // 下段黄金分割节环
  addOrnateBrassCollar(2.50, 0.085, 0.165, 10); // 中段花篮托架主套筒
  addOrnateBrassCollar(3.52, 0.068, 0.210, 10); // 上段双灯臂主汇合套筒

  // --- 4C. 柱顶镂空涡卷氧化铜绿与黄铜尖塔顶饰 (严格收敛于 y = 4.200m) ---
  const spireBaseProfile = [
    new THREE.Vector2(0.000, 3.840),
    new THREE.Vector2(0.064, 3.840),
    new THREE.Vector2(0.076, 3.862),
    new THREE.Vector2(0.052, 3.890),
    new THREE.Vector2(0.046, 3.920),
    new THREE.Vector2(0.000, 3.920),
  ];
  brassGeos.push(transformGeo(new THREE.LatheGeometry(spireBaseProfile, 24), null));

  const spireUrnProfile = [
    new THREE.Vector2(0.000, 3.918),
    new THREE.Vector2(0.044, 3.918),
    new THREE.Vector2(0.078, 3.968),
    new THREE.Vector2(0.072, 4.015),
    new THREE.Vector2(0.036, 4.065),
    new THREE.Vector2(0.018, 4.125),
    new THREE.Vector2(0.009, 4.176),
    new THREE.Vector2(0.000, 4.182),
  ];
  verdigrisGeos.push(transformGeo(new THREE.LatheGeometry(spireUrnProfile, 8), null));

  // 柱顶宝瓶四周 4 道微型黄铜飞扶壁卷草翼
  for (let i = 0; i < 4; i++) {
    const yaw = i * (Math.PI * 0.5) + Math.PI * 0.25;
    const finCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.052, 3.875, 0),
      new THREE.Vector3(0.102, 3.925, 0),
      new THREE.Vector3(0.092, 3.995, 0),
      new THREE.Vector3(0.056, 4.035, 0),
    ]);
    tmpMat4.makeRotationY(yaw);
    brassGeos.push(createTaperedScrollGeo(finCurve, 18, 8, (t) => THREE.MathUtils.lerp(0.009, 0.005, t), 0.3, tmpMat4));
  }

  // 尖顶收束圆珠：中心 4.186 + 半径 0.014 = 最高点精准 4.200m
  tmpMat4.makeTranslation(0, 4.186, 0);
  brassGeos.push(transformGeo(new THREE.SphereGeometry(0.014, 14, 12), tmpMat4));

  // --- 4D. 双侧巴洛克/新艺术锻造卷草黄铜灯臂、花篮托架与亚麻市集垂幔 (±X) ---
  for (const side of [-1, 1]) {
    // 1) 主鹅颈变径锻造灯臂 -> 延伸至外端 (side * 0.78, 3.72, 0) 并内卷成螺旋涡卷头
    const mainArmPts = [
      new THREE.Vector3(side * 0.058, 3.55, 0),
      new THREE.Vector3(side * 0.18, 3.74, 0),
      new THREE.Vector3(side * 0.42, 3.98, 0),
      new THREE.Vector3(side * 0.68, 3.96, 0),
      new THREE.Vector3(side * 0.80, 3.82, 0),
      new THREE.Vector3(side * 0.78, 3.72, 0), // 灯笼悬挂轴承点
      ...makeSpiralPoints(side * 0.715, 3.745, 0.068, 0.014, 1.35, 16, side, -1).slice(1),
    ];
    const mainArmCurve = new THREE.CatmullRomCurve3(mainArmPts);
    brassGeos.push(createTaperedScrollGeo(
      mainArmCurve,
      64,
      12,
      (t) => (t < 0.65 ? THREE.MathUtils.lerp(0.025, 0.017, t / 0.65) : THREE.MathUtils.lerp(0.017, 0.0065, (t - 0.65) / 0.35)),
      0.28
    ));

    // 灯臂根部锻造老鼠簕叶护套 (Acanthus Leaf Clasp on Main Arm)
    const armLeafMat = new THREE.Matrix4()
      .makeTranslation(side * 0.072, 3.56, 0)
      .multiply(new THREE.Matrix4().makeRotationZ(-side * 0.72))
      .multiply(new THREE.Matrix4().makeRotationY(side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5))
      .multiply(new THREE.Matrix4().makeScale(0.14, 0.22, 0.14));
    brassGeos.push(stampTemplate(acanthusTemplate, armLeafMat));

    // 灯笼挂点锻造轴承箍与刚性 S 型双钩 (连接 (side*0.78, 3.72, 0) -> 灯笼原点 (side*0.78, 3.65, 0))
    tmpMat4.makeRotationY(Math.PI * 0.5).setPosition(side * 0.78, 3.725, 0);
    brassGeos.push(transformGeo(new THREE.TorusGeometry(0.022, 0.0085, 10, 18), tmpMat4));

    const sHookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.78, 3.725, 0),
      new THREE.Vector3(side * 0.798, 3.702, 0),
      new THREE.Vector3(side * 0.78, 3.685, 0),
      new THREE.Vector3(side * 0.762, 3.668, 0),
      new THREE.Vector3(side * 0.78, 3.648, 0),
    ]);
    ironGeos.push(createTaperedScrollGeo(sHookCurve, 22, 8, () => 0.0075, 0.1));

    // 2) 下方主 S 型承重卷草副撑 (两端各带阿基米德涡卷螺旋)
    const lowerScrollPts = [
      ...makeSpiralPoints(side * 0.145, 3.16, 0.015, 0.058, 1.15, 12, side, 1),
      new THREE.Vector3(side * 0.068, 3.22, 0),
      new THREE.Vector3(side * 0.16, 3.34, 0),
      new THREE.Vector3(side * 0.34, 3.55, 0),
      new THREE.Vector3(side * 0.46, 3.84, 0),
      new THREE.Vector3(side * 0.45, 3.95, 0),
      ...makeSpiralPoints(side * 0.515, 3.885, 0.068, 0.014, 1.25, 14, -side, 1).slice(1),
    ];
    brassGeos.push(createTaperedScrollGeo(
      new THREE.CatmullRomCurve3(lowerScrollPts),
      64,
      10,
      (t) => 0.007 + 0.009 * Math.sin(t * Math.PI),
      0.30
    ));

    // 3) 三角区内部反向 C 型副涡卷花饰 + 锻铁铆接束环箍 (Scrollwork Tie Collars)
    const innerCScrollPts = [
      ...makeSpiralPoints(side * 0.21, 3.62, 0.012, 0.048, 1.1, 12, side, -1),
      new THREE.Vector3(side * 0.28, 3.68, 0),
      new THREE.Vector3(side * 0.34, 3.79, 0),
      ...makeSpiralPoints(side * 0.285, 3.83, 0.045, 0.012, 1.1, 12, -side, -1).slice(1),
    ];
    brassGeos.push(createTaperedScrollGeo(
      new THREE.CatmullRomCurve3(innerCScrollPts),
      40,
      8,
      (t) => 0.0055 + 0.0055 * Math.sin(t * Math.PI),
      0.25
    ));

    // 卷草交汇处的锻铁束箍夹与黄铜铆钉 (Forged Scroll Clamps)
    const clampPositions = [
      [side * 0.27, 3.66, 0.65],
      [side * 0.45, 3.92, -0.25],
    ];
    for (const [cx, cy, rotZ] of clampPositions) {
      tmpMat4.compose(
        new THREE.Vector3(cx, cy, 0),
        new THREE.Quaternion().setFromAxisAngle(Z_AXIS, side * rotZ),
        tmpScale
      );
      ironGeos.push(transformGeo(new THREE.BoxGeometry(0.024, 0.046, 0.036), tmpMat4));
      for (const sz of [-0.019, 0.019]) {
        tmpMat4.makeTranslation(cx, cy, sz);
        brassGeos.push(transformGeo(new THREE.SphereGeometry(0.006, 8, 6), tmpMat4));
      }
    }

    // 4) 中段花篮锻造横臂 + 欧式工匠市集亚麻波浪小遮阳垂幔 (Woven Linen Market Valance)
    const basketArmPts = [
      new THREE.Vector3(side * 0.072, 2.53, 0),
      new THREE.Vector3(side * 0.19, 2.60, 0),
      new THREE.Vector3(side * 0.34, 2.58, 0),
      new THREE.Vector3(side * 0.42, 2.51, 0),
      ...makeSpiralPoints(side * 0.375, 2.525, 0.044, 0.011, 1.2, 12, side, -1).slice(1),
    ];
    brassGeos.push(createTaperedScrollGeo(
      new THREE.CatmullRomCurve3(basketArmPts),
      42,
      10,
      (t) => THREE.MathUtils.lerp(0.016, 0.006, t),
      0.28
    ));

    const basketBracePts = [
      ...makeSpiralPoints(side * 0.125, 2.30, 0.011, 0.040, 1.1, 10, side, 1),
      new THREE.Vector3(side * 0.076, 2.35, 0),
      new THREE.Vector3(side * 0.18, 2.42, 0),
      new THREE.Vector3(side * 0.29, 2.56, 0),
    ];
    brassGeos.push(createTaperedScrollGeo(
      new THREE.CatmullRomCurve3(basketBracePts),
      28,
      8,
      (t) => 0.006 + 0.006 * Math.sin(t * Math.PI),
      0.28
    ));

    // 市集深栗木小横杆 + 波浪扇贝边亚麻编织小垂幔 (位于上灯臂下方 y = 3.50，极具 SAO 43 层工匠街巷风情)
    const rodXInner = side * 0.10;
    const rodXOuter = side * 0.32;
    const rodY = 3.53;
    timberGeos.push(makeStrutGeo(
      new THREE.Vector3(rodXInner, rodY, 0),
      new THREE.Vector3(rodXOuter, rodY, 0),
      0.010,
      0.010,
      10
    ));
    tmpMat4.makeTranslation(rodXOuter + side * 0.012, rodY, 0);
    brassGeos.push(transformGeo(new THREE.SphereGeometry(0.014, 10, 8), tmpMat4));

    // 3 瓣扇贝波浪底边亚麻垂幔 (ExtrudeGeometry 水密厚实织物，绝无单面纸片破面)
    const valanceW = 0.19;
    const valanceH = 0.155;
    const valShape = new THREE.Shape();
    valShape.moveTo(-valanceW * 0.5, 0);
    valShape.lineTo(valanceW * 0.5, 0);
    valShape.lineTo(valanceW * 0.46, -valanceH * 0.74);
    // 三道手作圆弧扇贝边 (3 Scallops)
    const sw = (valanceW * 0.92) / 3;
    for (let s = 0; s < 3; s++) {
      const xStart = valanceW * 0.46 - s * sw;
      const xEnd = xStart - sw;
      valShape.quadraticCurveTo((xStart + xEnd) * 0.5, -valanceH * 1.06, xEnd, -valanceH * 0.74);
    }
    valShape.closePath();

    const valCenter = (rodXInner + rodXOuter) * 0.5;
    const valMat = new THREE.Matrix4().makeTranslation(valCenter, rodY - 0.006, -0.007);
    linenGeos.push(transformGeo(
      new THREE.ExtrudeGeometry(valShape, {
        depth: 0.014,
        bevelEnabled: true,
        bevelSize: 0.003,
        bevelThickness: 0.003,
        bevelSegments: 2,
      }),
      valMat
    ));

    // 垂幔顶部 3 个黄铜吊环扣与底部铜绿小坠珠
    for (const ox of [-0.068, 0, 0.068]) {
      tmpMat4.makeRotationY(Math.PI * 0.5).setPosition(valCenter + ox, rodY, 0);
      brassGeos.push(transformGeo(new THREE.TorusGeometry(0.013, 0.0038, 8, 14), tmpMat4));

      tmpMat4.makeTranslation(valCenter + ox * 0.92, rodY - valanceH * 0.96, 0);
      verdigrisGeos.push(transformGeo(new THREE.SphereGeometry(0.0085, 8, 6), tmpMat4));
    }

    // 花篮悬挂端轴承环与锻造 S 钩 (连接 (side * 0.415, 2.505, 0) -> 花篮原点 (side * 0.415, 2.455, 0))
    tmpMat4.makeRotationY(Math.PI * 0.5).setPosition(side * 0.415, 2.505, 0);
    brassGeos.push(transformGeo(new THREE.TorusGeometry(0.018, 0.007, 8, 16), tmpMat4));

    const basketHook = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.415, 2.505, 0),
      new THREE.Vector3(side * 0.428, 2.488, 0),
      new THREE.Vector3(side * 0.415, 2.475, 0),
      new THREE.Vector3(side * 0.402, 2.463, 0),
      new THREE.Vector3(side * 0.415, 2.450, 0),
    ]);
    ironGeos.push(createTaperedScrollGeo(basketHook, 18, 8, () => 0.0068, 0.1));
  }

  staticStructure.add(
    buildMesh(limestoneGeos, materials.limestone, 'Plinth_SculptedLimestone'),
    buildMesh(bronzeGeos, materials.agedBronze, 'Plinth_ClassicalBronze'),
    buildMesh(timberGeos, materials.chestnutTimber, 'CarvedChestnutTimber'),
    buildMesh(linenGeos, materials.wovenLinen, 'MarketWovenLinenValances'),
    buildMesh(ironGeos, materials.darkIron, 'ForgedDarkIronPoleAndHardware'),
    buildMesh(brassGeos, materials.brushedBrass, 'ArtisanScrollworkBrass'),
    buildMesh(verdigrisGeos, materials.verdigrisCopper, 'SpireAndVerdigrisAccents')
  );
  root.add(staticStructure);

  // ============================================================================
  // 5. 博物馆级六角琥珀玻璃灯笼 (双曲钟形铜绿顶 + 6 棱卷边 + 哥特窗棂 + 内部油灯芯)
  // ============================================================================
  function createOrnateHexLantern(name) {
    const lantern = new THREE.Group();
    lantern.name = name;

    const lBrass = [];
    const lVerdigris = [];
    const lIron = [];
    const lGlass = [];
    const lCore = [];

    // 5A. 顶部马镫形提梁环与散热百叶小塔楼 (Ventilated Chimney Cupola, y = 0.00 -> -0.14)
    tmpMat4.makeTranslation(0, -0.018, 0);
    lBrass.push(transformGeo(new THREE.TorusGeometry(0.024, 0.0075, 10, 18), tmpMat4));

    const cupolaCapProfile = [
      new THREE.Vector2(0.000, -0.082),
      new THREE.Vector2(0.088, -0.082),
      new THREE.Vector2(0.072, -0.062),
      new THREE.Vector2(0.036, -0.038),
      new THREE.Vector2(0.000, -0.032),
    ];
    lVerdigris.push(transformGeo(new THREE.LatheGeometry(cupolaCapProfile, 6), null));

    // 六角散热百叶颈部 + 6 面深铁透气暗槽与立柱
    tmpMat4.makeTranslation(0, -0.112, 0);
    lIron.push(transformGeo(new THREE.CylinderGeometry(0.062, 0.068, 0.062, 6), tmpMat4));

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      lBrass.push(makeStrutGeo(
        new THREE.Vector3(Math.sin(a) * 0.066, -0.080, Math.cos(a) * 0.066),
        new THREE.Vector3(Math.sin(a) * 0.072, -0.142, Math.cos(a) * 0.072),
        0.0055,
        0.0055,
        6
      ));
    }

    // 5B. 双曲钟形（Ogee Bell Curve）六角氧化铜绿灯帽 (y = -0.14 -> -0.34)
    const roofH = 0.20;
    const roofYTop = -0.14;
    const roofGeo = new THREE.CylinderGeometry(0.068, 0.255, roofH, 6, 16, false);
    const rPos = roofGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const x = rPos.getX(i);
      const y = rPos.getY(i);
      const z = rPos.getZ(i);
      const t = (y + roofH * 0.5) / roofH; // 0 = 檐口底, 1 = 塔颈顶
      const rOrig = Math.hypot(x, z);
      if (rOrig > 1e-4) {
        // 经典欧式 S 型钟罩曲线：顶部收紧，中段饱满鼓出，檐口优雅外翘
        const ogeeCurve = 1.0 + 0.16 * Math.sin(t * Math.PI) + 0.08 * Math.pow(1 - t, 3.0);
        const s = ogeeCurve;
        rPos.setX(i, x * s);
        rPos.setZ(i, z * s);
      }
    }
    roofGeo.computeVertexNormals();
    tmpMat4.makeTranslation(0, roofYTop - roofH * 0.5, 0);
    lVerdigris.push(transformGeo(roofGeo, tmpMat4));

    // 6 条沿钟形灯帽转角延伸的立体卷边铜棱骨 + 檐角翘头圆珠 + 檐下波浪黄铜挂边
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const seamPts = [];
      for (let k = 0; k <= 10; k++) {
        const u = k / 10; // 0 (顶) -> 1 (檐角)
        const t = 1 - u;
        const baseR = THREE.MathUtils.lerp(0.255, 0.068, t);
        const ogee = 1.0 + 0.16 * Math.sin(t * Math.PI) + 0.08 * Math.pow(1 - t, 3.0);
        const r = baseR * ogee + 0.004;
        const py = roofYTop - u * roofH;
        seamPts.push(new THREE.Vector3(Math.sin(a) * r, py, Math.cos(a) * r));
      }
      lBrass.push(createTaperedScrollGeo(
        new THREE.CatmullRomCurve3(seamPts),
        18,
        8,
        (u) => THREE.MathUtils.lerp(0.0045, 0.0075, u),
        0.2
      ));

      // 檐角外端翘头铜珠
      const tip = seamPts[seamPts.length - 1];
      tmpMat4.makeTranslation(tip.x * 1.03, tip.y + 0.004, tip.z * 1.03);
      lBrass.push(transformGeo(new THREE.SphereGeometry(0.010, 8, 6), tmpMat4));

      // 每面屋檐下方的黄铜铆钉裙边横梁与 3 颗微型铆钉
      const aNext = ((i + 1) / 6) * Math.PI * 2;
      const rEave = 0.255 * 1.04;
      const pA = new THREE.Vector3(Math.sin(a) * rEave, -0.342, Math.cos(a) * rEave);
      const pB = new THREE.Vector3(Math.sin(aNext) * rEave, -0.342, Math.cos(aNext) * rEave);
      lBrass.push(makeStrutGeo(pA, pB, 0.0085, 0.0085, 8));

      for (const f of [0.25, 0.5, 0.75]) {
        tmpPos.lerpVectors(pA, pB, f);
        // 檐下装饰小垂珠
        tmpMat4.makeTranslation(tmpPos.x, tmpPos.y - 0.010, tmpPos.z);
        lBrass.push(transformGeo(new THREE.SphereGeometry(0.006, 8, 6), tmpMat4));
      }
    }

    // 5C. 六角锥形暖琥珀玻璃罩 + 6 根倒角窗棂立柱 + 6 道哥特尖拱窗花横梁 (y = -0.34 -> -0.71)
    const glassTopY = -0.34;
    const glassBotY = -0.70;
    const glassH = glassTopY - glassBotY;
    const rGTop = 0.195;
    const rGBot = 0.128;

    tmpMat4.makeTranslation(0, (glassTopY + glassBotY) * 0.5, 0);
    lGlass.push(transformGeo(new THREE.CylinderGeometry(rGTop, rGBot, glassH, 6, 1, false), tmpMat4));

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const aNext = ((i + 1) / 6) * Math.PI * 2;

      const pTop = new THREE.Vector3(Math.sin(a) * (rGTop + 0.006), glassTopY + 0.004, Math.cos(a) * (rGTop + 0.006));
      const pBot = new THREE.Vector3(Math.sin(a) * (rGBot + 0.006), glassBotY - 0.004, Math.cos(a) * (rGBot + 0.006));
      lIron.push(makeStrutGeo(pTop, pBot, 0.0085, 0.0095, 8));

      // 立柱中段黄铜装饰箍节
      tmpPos.lerpVectors(pTop, pBot, 0.45);
      tmpMat4.makeTranslation(tmpPos.x, tmpPos.y, tmpPos.z);
      lBrass.push(transformGeo(new THREE.SphereGeometry(0.011, 8, 6), tmpMat4));

      // 底角向外挑出的微型尖顶小柱头
      tmpMat4.makeTranslation(pBot.x * 1.05, pBot.y - 0.008, pBot.z * 1.05);
      lBrass.push(transformGeo(new THREE.SphereGeometry(0.009, 8, 6), tmpMat4));

      // 每扇玻璃上方的哥特拱形窗花细棂 (Gothic Arch Glazing Astragal)
      const cA = new THREE.Vector3(Math.sin(a) * (rGTop - 0.005), glassTopY - 0.075, Math.cos(a) * (rGTop - 0.005));
      const cB = new THREE.Vector3(Math.sin(aNext) * (rGTop - 0.005), glassTopY - 0.075, Math.cos(aNext) * (rGTop - 0.005));
      const cMid = new THREE.Vector3().addVectors(cA, cB).multiplyScalar(0.5);
      cMid.y = glassTopY - 0.016;
      cMid.multiplyScalar(1.02);
      cMid.y = glassTopY - 0.016;

      lIron.push(createTaperedScrollGeo(
        new THREE.CatmullRomCurve3([cA, cMid, cB]),
        14,
        6,
        () => 0.0048,
        0.2
      ));
    }

    // 5D. 玻璃罩内部真实细节：车削黄铜油壶底座、分焰齿圈与暖光灯纱核
    const burnerProfile = [
      new THREE.Vector2(0.000, -0.695),
      new THREE.Vector2(0.058, -0.695),
      new THREE.Vector2(0.068, -0.665),
      new THREE.Vector2(0.048, -0.635),
      new THREE.Vector2(0.026, -0.620),
      new THREE.Vector2(0.034, -0.605),
      new THREE.Vector2(0.020, -0.595),
      new THREE.Vector2(0.000, -0.595),
    ];
    lBrass.push(transformGeo(new THREE.LatheGeometry(burnerProfile, 18), null));

    // 暖光辉光灯纱核心
    tmpMat4.makeTranslation(0, -0.545, 0);
    lCore.push(transformGeo(new THREE.CapsuleGeometry(0.028, 0.052, 8, 14), tmpMat4));

    // 5E. 灯笼底部六角黄铜托盘、氧化铜绿漏斗底碗与车削垂饰 (y = -0.70 -> -0.89)
    tmpMat4.makeTranslation(0, -0.712, 0);
    lBrass.push(transformGeo(new THREE.CylinderGeometry(0.142, 0.132, 0.026, 6), tmpMat4));

    const bottomBowlProfile = [
      new THREE.Vector2(0.000, -0.805),
      new THREE.Vector2(0.032, -0.805),
      new THREE.Vector2(0.088, -0.765),
      new THREE.Vector2(0.128, -0.724),
      new THREE.Vector2(0.000, -0.724),
    ];
    lVerdigris.push(transformGeo(new THREE.LatheGeometry(bottomBowlProfile, 6), null));

    const dropFinialProfile = [
      new THREE.Vector2(0.000, -0.885),
      new THREE.Vector2(0.008, -0.875),
      new THREE.Vector2(0.028, -0.835),
      new THREE.Vector2(0.018, -0.812),
      new THREE.Vector2(0.034, -0.802),
      new THREE.Vector2(0.000, -0.802),
    ];
    lBrass.push(transformGeo(new THREE.LatheGeometry(dropFinialProfile, 16), null));

    lantern.add(
      buildMesh(lVerdigris, materials.verdigrisCopper, `${name}_VerdigrisBellRoof`),
      buildMesh(lBrass, materials.brushedBrass, `${name}_BrassFiligreeAndBurner`),
      buildMesh(lIron, materials.darkIron, `${name}_GothicMullions`),
      buildMesh(lCore, materials.lanternCore, `${name}_MantleGlow`),
      buildMesh(lGlass, materials.amberGlass, `${name}_AmberSeededGlass`)
    );

    if (enableLights) {
      const light = new THREE.PointLight(0xFFB44C, lightIntensity, 10.0, 1.8);
      light.position.set(0, -0.54, 0);
      light.castShadow = castShadow;
      lantern.add(light);
    }

    return lantern;
  }

  const lanternLeft = createOrnateHexLantern('Lantern_Left');
  lanternLeft.position.set(-0.78, 3.65, 0);

  const lanternRight = createOrnateHexLantern('Lantern_Right');
  lanternRight.position.set(0.78, 3.65, 0);

  root.add(lanternLeft, lanternRight);

  // ============================================================================
  // 6. 手工拉坯赤陶花篮 + 粗实锻造交错铁链 + 双层雕塑杯状花朵与垂蔓绿植
  // ============================================================================
  function createArtisanFlowerBasket(name, seedOffset = 0) {
    const basket = new THREE.Group();
    basket.name = name;

    const bChains = [];
    const bBrass = [];
    const bTerracotta = [];
    const bLinen = [];
    const bSage = [];
    const bPeach = [];
    const bCream = [];

    // 顶部厚实锻造集束圆环
    tmpMat4.makeTranslation(0, -0.016, 0);
    bBrass.push(transformGeo(new THREE.TorusGeometry(0.024, 0.0095, 10, 18), tmpMat4));

    const rimY = -0.275;
    const rimRadius = 0.168;

    // 6A. 3 条粗实锻造交错铁链 (含水密内芯杆 + 厚实长椭圆链环，保证 3D 网格转换清晰不断裂)
    for (let c = 0; c < 3; c++) {
      const angle = (c / 3) * Math.PI * 2 + 0.52;
      const pStart = new THREE.Vector3(Math.cos(angle) * 0.016, -0.025, Math.sin(angle) * 0.016);
      const pEnd = new THREE.Vector3(Math.cos(angle) * (rimRadius - 0.004), rimY + 0.012, Math.sin(angle) * (rimRadius - 0.004));

      // 连续实心内脊，防止体素化或减面出现浮空碎块
      bChains.push(makeStrutGeo(pStart, pEnd, 0.009, 0.009, 8));

      const chainDir = new THREE.Vector3().subVectors(pEnd, pStart).normalize();
      const baseQuat = new THREE.Quaternion().setFromUnitVectors(UP, chainDir);
      const linkCount = 6;

      for (let k = 0; k < linkCount; k++) {
        const t = (k + 0.5) / linkCount;
        tmpPos.lerpVectors(pStart, pEnd, t);
        const twistQuat = new THREE.Quaternion().setFromAxisAngle(UP, (k % 2) * (Math.PI * 0.5));
        tmpMat4.compose(tmpPos, baseQuat.clone().multiply(twistQuat), new THREE.Vector3(0.88, 1.32, 0.88));
        bChains.push(transformGeo(new THREE.TorusGeometry(0.021, 0.010, 10, 16), tmpMat4));
      }

      // 盆口锻造黄铜包边耳座与双铆钉
      const lugQuat = new THREE.Quaternion().setFromAxisAngle(UP, -angle);
      tmpMat4.compose(new THREE.Vector3(pEnd.x, rimY - 0.008, pEnd.z), lugQuat, tmpScale);
      bBrass.push(transformGeo(new THREE.BoxGeometry(0.026, 0.044, 0.028), tmpMat4));
      tmpMat4.makeTranslation(pEnd.x * 1.05, rimY - 0.012, pEnd.z * 1.05);
      bBrass.push(transformGeo(new THREE.SphereGeometry(0.007, 8, 6), tmpMat4));
    }

    // 6B. 带双道凸棱腰线的手工拉坯赤陶花盆 + 底部陶珠收口 (y = -0.265 -> -0.475)
    const potProfile = [
      new THREE.Vector2(0.000, -0.478),
      new THREE.Vector2(0.024, -0.472), // 底部排水圆钮
      new THREE.Vector2(0.018, -0.456),
      new THREE.Vector2(0.068, -0.450),
      new THREE.Vector2(0.118, -0.415),
      new THREE.Vector2(0.148, -0.365),
      new THREE.Vector2(0.156, -0.355), // 下腰凸弦纹
      new THREE.Vector2(0.150, -0.345),
      new THREE.Vector2(0.164, -0.300),
      new THREE.Vector2(0.180, -0.282), // 厚实外卷陶唇 (Rolled Rim)
      new THREE.Vector2(0.178, -0.266),
      new THREE.Vector2(0.155, -0.264),
      new THREE.Vector2(0.000, -0.272), // 水密顶盖
    ];
    bTerracotta.push(transformGeo(new THREE.LatheGeometry(potProfile, 32), null));

    // 盆腹一圈 12 颗手作赤陶压印圆饰与外翻亚麻布内衬折边
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      tmpMat4.makeTranslation(Math.cos(a) * 0.156, -0.326, Math.sin(a) * 0.156);
      bTerracotta.push(transformGeo(new THREE.SphereGeometry(0.010, 8, 6), tmpMat4));
    }

    // 波浪起伏的亚麻内衬翻边 (Folded Woven Linen Basket Liner)
    const linerGeo = new THREE.TorusGeometry(0.160, 0.015, 10, 32);
    const lPos = linerGeo.attributes.position;
    for (let i = 0; i < lPos.count; i++) {
      const lx = lPos.getX(i);
      const ly = lPos.getY(i);
      const lz = lPos.getZ(i);
      const ang = Math.atan2(ly, lx);
      lPos.setZ(i, lz + Math.sin(ang * 7 + seedOffset) * 0.006);
    }
    linerGeo.computeVertexNormals();
    tmpMat4.makeRotationX(Math.PI * 0.5).setPosition(0, rimY + 0.012, 0);
    bLinen.push(transformGeo(linerGeo, tmpMat4));

    // 6C. 饱满圆润鼠尾草绿植栽基底 + 5 束自然垂落盆沿的常春藤叶串 (Trailing Ivy Sprigs)
    tmpMat4.compose(
      new THREE.Vector3(0, rimY + 0.025, 0),
      new THREE.Quaternion(),
      new THREE.Vector3(1.0, 0.72, 1.0)
    );
    bSage.push(transformGeo(new THREE.SphereGeometry(0.160, 20, 14), tmpMat4));

    // 环绕盆口一圈 16 片立体舒展的鼠尾草托叶
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + seedOffset;
      const leafDir = new THREE.Vector3(Math.cos(a) * 0.92, 0.25, Math.sin(a) * 0.92).normalize();
      const leafQuat = new THREE.Quaternion().setFromUnitVectors(UP, leafDir);
      tmpMat4.compose(
        new THREE.Vector3(Math.cos(a) * 0.115, rimY + 0.025, Math.sin(a) * 0.115),
        leafQuat,
        new THREE.Vector3(0.048, 0.072, 0.045)
      );
      bSage.push(stampTemplate(petalTemplate, tmpMat4));
    }

    // 5 束垂挂在赤陶盆外侧的厚实鼠尾草藤蔓叶串 (避开 3 条铁链角度)
    for (let v = 0; v < 5; v++) {
      const vAng = (v / 5) * Math.PI * 2 + 0.18 + seedOffset;
      const vinePts = [
        new THREE.Vector3(Math.cos(vAng) * 0.135, rimY + 0.02, Math.sin(vAng) * 0.135),
        new THREE.Vector3(Math.cos(vAng) * 0.184, rimY - 0.015, Math.sin(vAng) * 0.184),
        new THREE.Vector3(Math.cos(vAng + 0.08) * 0.176, rimY - 0.075, Math.sin(vAng + 0.08) * 0.176),
        new THREE.Vector3(Math.cos(vAng - 0.05) * 0.155, rimY - 0.135, Math.sin(vAng - 0.05) * 0.155),
      ];
      const vineCurve = new THREE.CatmullRomCurve3(vinePts);
      bSage.push(createTaperedScrollGeo(vineCurve, 12, 6, (t) => THREE.MathUtils.lerp(0.008, 0.0045, t), 0.1));

      for (let kl = 1; kl <= 4; kl++) {
        const u = kl / 4.2;
        const lp = vineCurve.getPointAt(u);
        const sideFlip = (kl % 2 === 0 ? 1 : -1) * 0.45;
        const lDir = new THREE.Vector3(
          Math.cos(vAng + sideFlip) * 0.65,
          -0.75,
          Math.sin(vAng + sideFlip) * 0.65
        ).normalize();
        const lQuat = new THREE.Quaternion().setFromUnitVectors(UP, lDir);
        const lScale = THREE.MathUtils.lerp(0.046, 0.032, u);
        tmpMat4.compose(lp, lQuat, new THREE.Vector3(lScale, lScale * 1.35, lScale));
        bSage.push(stampTemplate(petalTemplate, tmpMat4));
      }
    }

    // 6D. 雕塑级双层杯状吉卜力花簇：蜜桃粉 (#F5A596) 玫瑰 + 奶油黄 (#FAE29C) 毛茛花 + 满天星小花苞
    function addSculptedBlossom(bx, by, bz, normalDir, scale, isPeach, rotSeed) {
      const targetBucket = isPeach ? bPeach : bCream;
      const coreBucket = isPeach ? bCream : bBrass;
      const baseQuat = new THREE.Quaternion().setFromUnitVectors(UP, normalDir);

      // 外圈 6 片舒展内凹花瓣
      for (let p = 0; p < 6; p++) {
        const pAng = (p / 6) * Math.PI * 2 + rotSeed;
        const spinQ = new THREE.Quaternion().setFromAxisAngle(UP, pAng);
        const tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.02);
        const finalQ = baseQuat.clone().multiply(spinQ).multiply(tiltQ);
        tmpMat4.compose(
          new THREE.Vector3(bx, by, bz),
          finalQ,
          new THREE.Vector3(0.034 * scale, 0.038 * scale, 0.034 * scale)
        );
        targetBucket.push(stampTemplate(petalTemplate, tmpMat4));
      }

      // 内圈 5 片交错半拢花瓣 (形成真实玫瑰/毛茛层叠杯状立体阴影)
      for (let p = 0; p < 5; p++) {
        const pAng = (p / 5) * Math.PI * 2 + rotSeed + 0.35;
        const spinQ = new THREE.Quaternion().setFromAxisAngle(UP, pAng);
        const tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.58);
        const finalQ = baseQuat.clone().multiply(spinQ).multiply(tiltQ);
        const lift = normalDir.clone().multiplyScalar(0.005 * scale);
        tmpMat4.compose(
          new THREE.Vector3(bx + lift.x, by + lift.y, bz + lift.z),
          finalQ,
          new THREE.Vector3(0.025 * scale, 0.029 * scale, 0.025 * scale)
        );
        targetBucket.push(stampTemplate(petalTemplate, tmpMat4));
      }

      // 中央花蕊球
      const cOff = normalDir.clone().multiplyScalar(0.012 * scale);
      tmpMat4.makeTranslation(bx + cOff.x, by + cOff.y, bz + cOff.z);
      coreBucket.push(transformGeo(new THREE.SphereGeometry(0.0095 * scale, 8, 6), tmpMat4));
    }

    const bloomLayout = [
      // 顶冠主花
      { r: 0.000, y: rimY + 0.112, a: 0.1, s: 1.22, peach: true },
      // 中环 6 朵主花
      { r: 0.072, y: rimY + 0.094, a: 0.00, s: 1.06, peach: false },
      { r: 0.072, y: rimY + 0.094, a: 1.05, s: 1.10, peach: true },
      { r: 0.072, y: rimY + 0.094, a: 2.09, s: 1.04, peach: false },
      { r: 0.072, y: rimY + 0.094, a: 3.14, s: 1.08, peach: true },
      { r: 0.072, y: rimY + 0.094, a: 4.19, s: 1.05, peach: false },
      { r: 0.072, y: rimY + 0.094, a: 5.24, s: 1.09, peach: true },
      // 外环 10 朵饱满花簇
      { r: 0.132, y: rimY + 0.056, a: 0.22, s: 0.98, peach: true },
      { r: 0.132, y: rimY + 0.056, a: 0.85, s: 0.94, peach: false },
      { r: 0.132, y: rimY + 0.056, a: 1.48, s: 1.00, peach: true },
      { r: 0.132, y: rimY + 0.056, a: 2.11, s: 0.92, peach: false },
      { r: 0.132, y: rimY + 0.056, a: 2.74, s: 0.98, peach: true },
      { r: 0.132, y: rimY + 0.056, a: 3.37, s: 0.95, peach: false },
      { r: 0.132, y: rimY + 0.056, a: 4.00, s: 1.02, peach: true },
      { r: 0.132, y: rimY + 0.056, a: 4.63, s: 0.93, peach: false },
      { r: 0.132, y: rimY + 0.056, a: 5.26, s: 0.97, peach: true },
      { r: 0.132, y: rimY + 0.056, a: 5.89, s: 0.95, peach: false },
    ];

    for (let idx = 0; idx < bloomLayout.length; idx++) {
      const b = bloomLayout[idx];
      const ang = b.a + seedOffset;
      const bx = Math.cos(ang) * b.r;
      const bz = Math.sin(ang) * b.r;
      const normalDir = new THREE.Vector3(bx * 1.45, 0.20, bz * 1.45).normalize();
      addSculptedBlossom(bx, b.y, bz, normalDir, b.s, b.peach, ang + idx * 0.7);
    }

    // 穿插在花缝间的 12 颗微距奶油黄/蜜桃粉圆润小花苞 (Micro-scale Detail)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.26 + seedOffset;
      const rBud = (i % 2 === 0) ? 0.105 : 0.148;
      const yBud = (i % 2 === 0) ? rimY + 0.086 : rimY + 0.044;
      tmpMat4.compose(
        new THREE.Vector3(Math.cos(a) * rBud, yBud, Math.sin(a) * rBud),
        new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(Math.cos(a), 0.8, Math.sin(a)).normalize()),
        new THREE.Vector3(1.0, 1.28, 1.0)
      );
      const budTarget = i % 3 === 0 ? bPeach : bCream;
      budTarget.push(transformGeo(new THREE.SphereGeometry(0.012, 8, 7), tmpMat4));
    }

    basket.add(
      buildMesh(bChains, materials.darkIron, `${name}_ForgedSolidChains`),
      buildMesh(bBrass, materials.brushedBrass, `${name}_BrassHardware`),
      buildMesh(bTerracotta, materials.terracotta, `${name}_WheelThrownPot`),
      buildMesh(bLinen, materials.wovenLinen, `${name}_FoldedLinenLiner`),
      buildMesh(bSage, materials.sageGreen, `${name}_SageTrailingFoliage`),
      buildMesh(bPeach, materials.peachPink, `${name}_SculptedPeachRoses`),
      buildMesh(bCream, materials.buttercream, `${name}_SculptedButtercreamBlooms`)
    );

    return basket;
  }

  const basketLeft = createArtisanFlowerBasket('FlowerBasket_Left', 0.0);
  basketLeft.position.set(-0.415, 2.45, 0);

  const basketRight = createArtisanFlowerBasket('FlowerBasket_Right', 1.05);
  basketRight.position.set(0.415, 2.45, 0);

  root.add(basketLeft, basketRight);

  // 立即释放构建期雕塑模板几何体
  acanthusTemplate.dispose();
  petalTemplate.dispose();

  // ============================================================================
  // 7. 资产尺寸元数据与零内存泄漏回收接口
  // ============================================================================
  root.userData.dimensions = { width: 2.08, height: 4.20, depth: 0.83 };
  root.userData.pivots = {
    lanternLeft,
    lanternRight,
    basketLeft,
    basketRight,
  };
  root.userData.dispose = () => {
    root.traverse((obj) => {
      if (obj.isMesh && obj.geometry) {
        obj.geometry.dispose();
      }
    });
    for (const mat of Object.values(materials)) {
      mat.dispose();
    }
    for (const tex of generatedTextures) {
      tex.dispose();
    }
  };

  return root;
}
