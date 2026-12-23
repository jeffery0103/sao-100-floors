import * as THREE from './lite-three.js';

/**
 * 欧式工匠市场风格高精度公园长椅 (修复侧翼浮空 Bug / 100% 拓扑咬合版)
 * 规格：总宽 2.00m × 总高 0.90m × 总深 0.63m，四组阶梯外扩脚垫精准贴齐 y = 0.000 平面
 *
 * @param {Object} [options]
 * @param {number} [options.seed=43] - 程序化木纹与微旧化随机种子
 * @param {boolean} [options.castShadow=false] - 默认关闭硬阴影以匹配白底无落地硬影规范
 * @returns {THREE.Group} 含 userData.dispose() 完整内存释放方法
 */
export function createArtisanParkBench(options = {}) {
  const { seed = 43, castShadow = false } = options;

  const group = new THREE.Group();
  group.name = 'ArtisanParkBench_WatertightHero';

  const geometries = [];
  const materials = [];
  const textures = [];

  const trackGeo = (g) => { geometries.push(g); return g; };
  const trackMat = (m) => { materials.push(m); return m; };
  const trackTex = (t) => { textures.push(t); return t; };

  const applyShadow = (obj) => {
    obj.castShadow = castShadow;
    obj.receiveShadow = castShadow;
    return obj;
  };

  // ===========================================================================
  // 1. 确定性噪声与程序化 Albedo / Normal / Roughness 贴图 (零外部依赖)
  // ===========================================================================
  let rngState = seed >>> 0;
  const rand = () => {
    rngState = (1664525 * rngState + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const hash2D = (ix, iy) => {
    const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 17.3) * 43758.5453123;
    return n - Math.floor(n);
  };

  const valueNoise2D = (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3.0 - 2.0 * fx);
    const uy = fy * fy * (3.0 - 2.0 * fy);
    const a = hash2D(ix, iy);
    const b = hash2D(ix + 1, iy);
    const c = hash2D(ix, iy + 1);
    const d = hash2D(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };

  const fbm2D = (x, y, octaves = 4) => {
    let val = 0;
    let amp = 0.5;
    let freq = 1.0;
    for (let i = 0; i < octaves; i++) {
      val += amp * valueNoise2D(x * freq, y * freq);
      freq *= 2.03;
      amp *= 0.5;
    }
    return val;
  };

  function heightToNormalTexture(heights, width, height, strength = 2.0) {
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      const ym = (y - 1 + height) % height;
      const yp = (y + 1) % height;
      for (let x = 0; x < width; x++) {
        const xm = (x - 1 + width) % width;
        const xp = (x + 1) % width;
        const dx = (heights[y * width + xp] - heights[y * width + xm]) * strength;
        const dy = (heights[yp * width + x] - heights[ym * width + x]) * strength;
        const invLen = 1.0 / Math.hypot(dx, dy, 1.0);
        const idx = (y * width + x) * 4;
        data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    const tex = trackTex(new THREE.DataTexture(data, width, height, THREE.RGBAFormat));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  function createChestnutTimberMaps(width = 512, height = 128) {
    const albedoData = new Uint8Array(width * height * 4);
    const roughData = new Uint8Array(width * height * 4);
    const heightField = new Float32Array(width * height);

    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const warp = fbm2D(u * 6.0, v * 14.0, 4);
        const rings = Math.sin((v * 22.0 + warp * 2.8 + Math.sin(u * Math.PI * 2) * 0.35) * Math.PI);
        const grain = rings * 0.5 + 0.5;
        const finePores = valueNoise2D(u * 140.0, v * 36.0);
        const poreDip = finePores > 0.78 ? -0.32 : 0.0;

        heightField[y * width + x] = grain * 0.65 + warp * 0.25 + poreDip;

        const tone = 0.78 + grain * 0.26 + warp * 0.12 + poreDip * 0.22;
        const idx = (y * width + x) * 4;
        // 深栗木 (#5E3522 -> RGB 94, 53, 34)
        albedoData[idx] = THREE.MathUtils.clamp(Math.round(94 * tone + 5), 32, 148);
        albedoData[idx + 1] = THREE.MathUtils.clamp(Math.round(53 * tone + 3), 18, 90);
        albedoData[idx + 2] = THREE.MathUtils.clamp(Math.round(34 * tone + 2), 12, 62);
        albedoData[idx + 3] = 255;

        const rByte = THREE.MathUtils.clamp(Math.round((0.66 - grain * 0.14 - poreDip * 0.18) * 255), 95, 225);
        roughData[idx] = rByte;
        roughData[idx + 1] = rByte;
        roughData[idx + 2] = rByte;
        roughData[idx + 3] = 255;
      }
    }

    const map = trackTex(new THREE.DataTexture(albedoData, width, height, THREE.RGBAFormat));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;

    const roughnessMap = trackTex(new THREE.DataTexture(roughData, width, height, THREE.RGBAFormat));
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.needsUpdate = true;

    return {
      map,
      normalMap: heightToNormalTexture(heightField, width, height, 1.75),
      roughnessMap,
    };
  }

  function createArtisanMetalMaps(size = 256) {
    const hammerHeight = new Float32Array(size * size);
    const hammerRoughData = new Uint8Array(size * size * 4);
    const brushHeight = new Float32Array(size * size);
    const brushRoughData = new Uint8Array(size * size * 4);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const i = y * size + x;
        const idx = i * 4;

        const dimple = fbm2D(u * 18.0, v * 18.0, 3);
        const micro = valueNoise2D(u * 64.0, v * 64.0) * 0.18;
        hammerHeight[i] = dimple * 0.8 + micro;

        const ir = THREE.MathUtils.clamp(Math.round((0.46 + (dimple - 0.5) * 0.20) * 255), 75, 190);
        hammerRoughData[idx] = ir;
        hammerRoughData[idx + 1] = ir;
        hammerRoughData[idx + 2] = ir;
        hammerRoughData[idx + 3] = 255;

        const streak = valueNoise2D(u * 12.0, v * 110.0) * 0.7 + valueNoise2D(u * 40.0, v * 180.0) * 0.3;
        brushHeight[i] = streak;
        const br = THREE.MathUtils.clamp(Math.round((0.28 + streak * 0.15) * 255), 55, 135);
        brushRoughData[idx] = br;
        brushRoughData[idx + 1] = br;
        brushRoughData[idx + 2] = br;
        brushRoughData[idx + 3] = 255;
      }
    }

    const ironRoughMap = trackTex(new THREE.DataTexture(hammerRoughData, size, size, THREE.RGBAFormat));
    ironRoughMap.wrapS = THREE.RepeatWrapping;
    ironRoughMap.wrapT = THREE.RepeatWrapping;
    ironRoughMap.needsUpdate = true;

    const brassRoughMap = trackTex(new THREE.DataTexture(brushRoughData, size, size, THREE.RGBAFormat));
    brassRoughMap.wrapS = THREE.RepeatWrapping;
    brassRoughMap.wrapT = THREE.RepeatWrapping;
    brassRoughMap.needsUpdate = true;

    return {
      ironNormalMap: heightToNormalTexture(hammerHeight, size, size, 1.3),
      ironRoughMap,
      brassNormalMap: heightToNormalTexture(brushHeight, size, size, 0.8),
      brassRoughMap,
    };
  }

  function createVerdigrisAlbedoMap(size = 128) {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = fbm2D((x / size) * 10.0, (y / size) * 10.0, 4);
        const mix = THREE.MathUtils.clamp(0.48 + n * 0.68, 0.28, 1.06);
        const idx = (y * size + x) * 4;
        // 氧化铜绿 (#51AFA1 -> RGB 81, 175, 161)
        data[idx] = THREE.MathUtils.clamp(Math.round(81 * mix + (1 - mix) * 48), 40, 122);
        data[idx + 1] = THREE.MathUtils.clamp(Math.round(175 * mix + (1 - mix) * 86), 75, 198);
        data[idx + 2] = THREE.MathUtils.clamp(Math.round(161 * mix + (1 - mix) * 78), 70, 182);
        data[idx + 3] = 255;
      }
    }
    const tex = trackTex(new THREE.DataTexture(data, size, size, THREE.RGBAFormat));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // ===========================================================================
  // 2. Style Lock 材质定义
  // ===========================================================================
  const timberMaps = createChestnutTimberMaps();
  const metalMaps = createArtisanMetalMaps();
  const verdigrisMap = createVerdigrisAlbedoMap();

  const timberMat = trackMat(new THREE.MeshStandardMaterial({
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: timberMaps.roughnessMap,
    roughness: 0.72,
    metalness: 0.04,
  }));

  const wroughtIronMat = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#272528'),
    normalMap: metalMaps.ironNormalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: metalMaps.ironRoughMap,
    roughness: 0.48,
    metalness: 0.82,
  }));

  const brushedBrassMat = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ECAF62'),
    normalMap: metalMaps.brassNormalMap,
    normalScale: new THREE.Vector2(0.30, 0.30),
    roughnessMap: metalMaps.brassRoughMap,
    roughness: 0.30,
    metalness: 0.90,
  }));

  const verdigrisCopperMat = trackMat(new THREE.MeshStandardMaterial({
    map: verdigrisMap,
    normalMap: metalMaps.ironNormalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughness: 0.58,
    metalness: 0.42,
  }));

  const creamLimestoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#EAD1AD'),
    normalMap: metalMaps.ironNormalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.84,
    metalness: 0.02,
  }));

  const pastelPeachMat = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#EBA99E'),
    roughness: 0.48,
    metalness: 0.08,
  }));
  const pastelButtercreamMat = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F3DDA6'),
    roughness: 0.45,
    metalness: 0.10,
  }));
  const pastelSageMat = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#97B59C'),
    roughness: 0.52,
    metalness: 0.08,
  }));

  // ===========================================================================
  // 3. 统一侧架流形曲面方程与解析曲线求交器 (彻底根治侧翼浮空核心)
  // ===========================================================================
  const SIDE_UPPER_X = 0.920; // 座面高度以上侧架严格共面于 X = ±0.920m
  const FLARE_TOP_Y = 0.382;  // 腿部外扩起始高度
  const FOOT_FLARE_DX = 0.042; // 接地处外扩至 ±0.962m (加 0.038m 脚垫半径 = 精准 ±1.000m => 总宽 2.00m)

  /** 给定 side (-1 | +1) 与高度 y，返回侧架中心流形面的精确 X 坐标 (C1 平滑连续) */
  function getSideX(side, y) {
    if (y >= FLARE_TOP_Y) return side * SIDE_UPPER_X;
    const t = THREE.MathUtils.clamp((FLARE_TOP_Y - y) / FLARE_TOP_Y, 0, 1);
    return side * (SIDE_UPPER_X + FOOT_FLARE_DX * (t * t * (1.4 - 0.4 * t)));
  }

  /** 将侧面 2D 视图点 [z, y] 映射至 3D 侧架流形曲面 */
  function sidePt(side, z, y) {
    return new THREE.Vector3(getSideX(side, y), y, z);
  }

  /** 将 2D [z, y] 点列直接生成贴合侧架流形的 3D CatmullRom 曲线 */
  function buildSideCurve(side, zyPairs) {
    return new THREE.CatmullRomCurve3(zyPairs.map(([z, y]) => sidePt(side, z, y)));
  }

  /** 在单调 2D 曲线段上按目标 Z 二分查找精确 Y 值 (精度 < 0.05mm) */
  function sampleYAtZ(curve, targetZ) {
    const p0 = curve.getPointAt(0);
    const p1 = curve.getPointAt(1);
    const asc = p1.z >= p0.z;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) * 0.5;
      const pz = curve.getPointAt(mid).z;
      if ((asc && pz < targetZ) || (!asc && pz > targetZ)) lo = mid;
      else hi = mid;
    }
    return curve.getPointAt((lo + hi) * 0.5).y;
  }

  /** 在单调 2D 曲线段上按目标 Y 二分查找精确 Z 值 (精度 < 0.05mm) */
  function sampleZAtY(curve, targetY) {
    const p0 = curve.getPointAt(0);
    const p1 = curve.getPointAt(1);
    const asc = p1.y >= p0.y;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) * 0.5;
      const py = curve.getPointAt(mid).y;
      if ((asc && py < targetY) || (!asc && py > targetY)) lo = mid;
      else hi = mid;
    }
    return curve.getPointAt((lo + hi) * 0.5).z;
  }

  // ===========================================================================
  // 4. 平行传输帧与倒角凹槽扁钢扫掠器 (无拐点扭曲、两端水密封口)
  // ===========================================================================
  function computeParallelTransportFrames(curve, segments, initialRefNormal) {
    const tangents = [];
    const normals = [];
    const binormals = [];
    const points = [];

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      points.push(curve.getPointAt(u));
      tangents.push(curve.getTangentAt(u).normalize());
    }

    const n0 = initialRefNormal.clone();
    n0.addScaledVector(tangents[0], -n0.dot(tangents[0]));
    if (n0.lengthSq() < 1e-6) n0.set(0, 1, 0).addScaledVector(tangents[0], -tangents[0].y);
    n0.normalize();

    normals.push(n0);
    binormals.push(new THREE.Vector3().crossVectors(tangents[0], n0).normalize());

    const rotQuat = new THREE.Quaternion();
    for (let i = 1; i <= segments; i++) {
      rotQuat.setFromUnitVectors(tangents[i - 1], tangents[i]);
      const ni = normals[i - 1].clone().applyQuaternion(rotQuat);
      ni.addScaledVector(tangents[i], -ni.dot(tangents[i])).normalize();
      const bi = new THREE.Vector3().crossVectors(tangents[i], ni).normalize();
      normals.push(ni);
      binormals.push(bi);
    }

    return { points, tangents, normals, binormals };
  }

  function getForgedBarProfile(halfW, halfT, hasFullerGroove = true) {
    const cw = halfW * 0.24;
    const ct = halfT * 0.26;
    const grooveDepth = hasFullerGroove ? halfT * 0.16 : 0.0;
    const gw = halfW * 0.36;

    return [
      [halfW, -halfT + ct],
      [halfW, halfT - ct],
      [halfW - cw, halfT],
      [gw, halfT],
      [0, halfT - grooveDepth],
      [-gw, halfT],
      [-halfW + cw, halfT],
      [-halfW, halfT - ct],
      [-halfW, -halfT + ct],
      [-halfW + cw, -halfT],
      [-gw, -halfT],
      [0, -halfT + grooveDepth],
      [gw, -halfT],
      [halfW - cw, -halfT],
    ];
  }

  function createForgedRibbonGeometry(curve, segments, refNormal, widthFn, thicknessFn, hasGroove = true) {
    const { points, tangents, normals, binormals } = computeParallelTransportFrames(
      curve,
      segments,
      refNormal
    );

    const baseProfile = getForgedBarProfile(1, 1, hasGroove);
    const ringCount = baseProfile.length;
    const stride = ringCount + 1;

    const positions = [];
    const normAttr = [];
    const uvs = [];
    const indices = [];

    const vPos = new THREE.Vector3();
    const vNorm = new THREE.Vector3();

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const p = points[i];
      const N = normals[i];
      const B = binormals[i];
      const hw = Math.max(0.0015, widthFn(u) * 0.5);
      const ht = Math.max(0.0015, thicknessFn(u) * 0.5);
      const prof = getForgedBarProfile(hw, ht, hasGroove);

      for (let j = 0; j <= ringCount; j++) {
        const idxCurr = j % ringCount;
        const idxPrev = (j - 1 + ringCount) % ringCount;
        const idxNext = (j + 1) % ringCount;

        const [cx, cy] = prof[idxCurr];
        const dx = prof[idxNext][0] - prof[idxPrev][0];
        const dy = prof[idxNext][1] - prof[idxPrev][1];

        vPos.copy(p).addScaledVector(N, cx).addScaledVector(B, cy);
        vNorm.set(0, 0, 0).addScaledVector(N, dy).addScaledVector(B, -dx).normalize();

        positions.push(vPos.x, vPos.y, vPos.z);
        normAttr.push(vNorm.x, vNorm.y, vNorm.z);
        uvs.push(u * 5.0, j / ringCount);
      }
    }

    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < ringCount; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    // 封闭首尾水密端盖
    const startCenter = positions.length / 3;
    const tStart = tangents[0].clone().negate();
    positions.push(points[0].x, points[0].y, points[0].z);
    normAttr.push(tStart.x, tStart.y, tStart.z);
    uvs.push(0.5, 0.5);
    for (let j = 0; j < ringCount; j++) {
      indices.push(startCenter, j + 1, j);
    }

    const endCenter = positions.length / 3;
    const tEnd = tangents[segments];
    const lastOffset = segments * stride;
    positions.push(points[segments].x, points[segments].y, points[segments].z);
    normAttr.push(tEnd.x, tEnd.y, tEnd.z);
    uvs.push(0.5, 0.5);
    for (let j = 0; j < ringCount; j++) {
      indices.push(endCenter, lastOffset + j, lastOffset + j + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normAttr, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return trackGeo(geo);
  }

  /**
   * 建立带中央装饰 V 型铣槽与圆润导角的实木板条 (底面完全平整贴合铁骨，无悬空缝隙)
   */
  function createCarvedSlatGeometry(lengthX, widthZ, thicknessY, isBullnose = false) {
    const hw = widthZ * 0.5;
    const ht = thicknessY * 0.5;
    const bevel = isBullnose ? 0.0065 : 0.004;
    const grooveW = 0.0032;
    const grooveD = 0.0022;

    const shape = new THREE.Shape();
    shape.moveTo(-hw + bevel, -ht);
    shape.lineTo(hw - bevel, -ht);
    shape.quadraticCurveTo(hw, -ht, hw, -ht + bevel);
    shape.lineTo(hw, ht - bevel);
    shape.quadraticCurveTo(hw, ht, hw - bevel, ht);

    // 顶面正中精致工匠铣槽 (两侧平整区域专供垫片铆钉严密贴合)
    shape.lineTo(grooveW, ht);
    shape.lineTo(0, ht - grooveD);
    shape.lineTo(-grooveW, ht);

    shape.lineTo(-hw + bevel, ht);
    shape.quadraticCurveTo(-hw, ht, -hw, ht - bevel);
    shape.lineTo(-hw, -ht + bevel);
    shape.quadraticCurveTo(-hw, -ht, -hw + bevel, -ht);

    const bevelSize = 0.002;
    const bevelThick = 0.0025;
    const innerLen = lengthX - bevelThick * 2;

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: innerLen,
      steps: 12,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize,
      bevelThickness: bevelThick,
      curveSegments: 5,
    });

    // 精确居中：ExtrudeGeometry 原始 Z 范围为 [-bevelThick, innerLen + bevelThick]
    geo.translate(0, 0, -(innerLen * 0.5));
    geo.rotateY(Math.PI * 0.5);

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      uv.setXY(i, (vx / lengthX + 0.5) * 2.2, (vz / widthZ + vy / thicknessY) * 0.5 + 0.5);
    }
    geo.computeVertexNormals();
    return trackGeo(geo);
  }

  function createForgedLeafGeometry(len = 0.048, wid = 0.019) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(wid * 0.65, len * 0.25, wid * 0.55, len * 0.72, 0, len);
    shape.bezierCurveTo(-wid * 0.55, len * 0.72, -wid * 0.65, len * 0.25, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.003,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.0012,
      bevelThickness: 0.0012,
      curveSegments: 8,
    });
    geo.translate(0, 0, -0.0015);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const x = pos.getX(i);
      const arch = Math.sin((y / len) * Math.PI) * 0.0035 - Math.abs(x) * 0.10;
      pos.setZ(i, pos.getZ(i) + arch);
    }
    geo.computeVertexNormals();
    return trackGeo(geo);
  }

  /** 双面实心托盘立体浮雕花章 (适合镶嵌于镂空圆环内部，正反两面皆严丝合缝) */
  function createDoubleSidedRosetteRingContent(outerRadius, petalCount = 8) {
    const rosGroup = new THREE.Group();

    // 中央暖奶油石灰岩实心内嵌圆章 (厚度 0.012m，与外部锻铁扁钢齐平)
    const coreDisc = applyShadow(new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(outerRadius, outerRadius, 0.012, 24)),
      creamLimestoneMat
    ));
    coreDisc.rotation.x = Math.PI * 0.5;
    rosGroup.add(coreDisc);

    const petalGeo = trackGeo(new THREE.SphereGeometry(outerRadius * 0.34, 10, 8));
    petalGeo.scale(0.56, 1.12, 0.34);

    const bossGeo = trackGeo(new THREE.SphereGeometry(outerRadius * 0.28, 14, 10));
    bossGeo.scale(1, 1, 0.55);

    for (const faceDir of [-1, 1]) {
      for (let i = 0; i < petalCount; i++) {
        const ang = (i / petalCount) * Math.PI * 2;
        const pMesh = applyShadow(new THREE.Mesh(petalGeo, verdigrisCopperMat));
        pMesh.position.set(
          Math.cos(ang) * outerRadius * 0.52,
          Math.sin(ang) * outerRadius * 0.52,
          faceDir * 0.0065
        );
        pMesh.rotation.z = ang - Math.PI * 0.5;
        rosGroup.add(pMesh);
      }

      const boss = applyShadow(new THREE.Mesh(bossGeo, brushedBrassMat));
      boss.position.z = faceDir * 0.008;
      rosGroup.add(boss);
    }

    return rosGroup;
  }

  // ===========================================================================
  // 5. 微五金实例收集器 (正确处理法线朝向，杜绝错向悬空)
  // ===========================================================================
  const hardwareRivets = [];
  const scrollSnubEnds = [];
  const brassCollars = [];

  const addRivetWithWasher = (x, y, z, nx = 0, ny = 1, nz = 0, scale = 1.0) => {
    hardwareRivets.push({
      pos: new THREE.Vector3(x, y, z),
      normal: new THREE.Vector3(nx, ny, nz).normalize(),
      scale,
    });
  };

  /** axisVec 指定涡卷鱼尾圆珠的轴向 (侧面涡卷沿 X 轴，正面横梁涡卷沿 Z 轴) */
  const addSnubEnd = (pos, axisVec, radius = 0.009, length = 0.024) => {
    scrollSnubEnds.push({
      pos: pos.clone(),
      axis: axisVec.clone().normalize(),
      radius,
      length,
    });
  };

  const addBrassCollar = (pos, tangent, refNormal, width = 0.030, depth = 0.024) => {
    brassCollars.push({
      pos: pos.clone(),
      tangent: tangent.clone().normalize(),
      refNormal: refNormal.clone().normalize(),
      width,
      depth,
    });
  };

  const xAxis = new THREE.Vector3(1, 0, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);

  // ===========================================================================
  // 6. 共享基准曲线定义 (木板承托曲线与侧架承托梁 100% 同源)
  // ===========================================================================
  // 座板底面基准曲线 (Z: -0.168 -> +0.256)
  const seatUnderCurve2D = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.424, -0.168),
    new THREE.Vector3(0, 0.402, -0.055),
    new THREE.Vector3(0, 0.410, 0.095),
    new THREE.Vector3(0, 0.398, 0.200),
    new THREE.Vector3(0, 0.370, 0.256),
  ]);

  // 靠背板背面基准曲线 (Z: -0.186 -> -0.276)
  const backRearCurve2D = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.488, -0.188),
    new THREE.Vector3(0, 0.592, -0.218),
    new THREE.Vector3(0, 0.698, -0.250),
    new THREE.Vector3(0, 0.768, -0.274),
  ]);

  // ===========================================================================
  // 7. 精雕深栗木座板 (8 根) 与靠背板 (5 根) —— 两端严密咬合进侧架内壁
  // ===========================================================================
  // 侧架中心位于 X = ±0.920m (主梁宽 0.034m -> 内壁位于 ±0.903m)
  // 木板跨度设为 1.812m (X ∈ [-0.906m, +0.906m])，两端各嵌入侧架内壁 3mm，绝对无悬空缝隙！
  const slatSpanX = 1.812;
  // 三道实心锻铁承重肋条位置：左侧内翼缘 (-0.888m)、中央背脊 (0.000m)、右侧内翼缘 (+0.888m)
  const strapXList = [-0.888, 0.000, 0.888];

  const stdSlatThick = 0.020;
  const frontSlatThick = 0.025;
  const slatBevelSize = 0.002; // 对应 createCarvedSlatGeometry 的 bevelSize

  const stdSeatSlatGeo = createCarvedSlatGeometry(slatSpanX, 0.044, stdSlatThick, false);
  const frontBullnoseGeo = createCarvedSlatGeometry(slatSpanX, 0.054, frontSlatThick, true);

  const seatSlatCount = 8;
  for (let i = 0; i < seatSlatCount; i++) {
    const isFront = i === seatSlatCount - 1;
    const t = i / (seatSlatCount - 1);
    const underPt = seatUnderCurve2D.getPointAt(t);
    const tan = seatUnderCurve2D.getTangentAt(t);
    const upNorm = new THREE.Vector3(0, tan.z, -tan.y).normalize();
    const localZ = new THREE.Vector3().crossVectors(xAxis, upNorm).normalize();
    const basis = new THREE.Matrix4().makeBasis(xAxis, upNorm, localZ);

    const halfH = (isFront ? frontSlatThick : stdSlatThick) * 0.5 + slatBevelSize;
    // 木板中心沿法线上移 halfH，使木板底面 100% 紧贴承重锻铁顶面
    const centerPt = underPt.clone().addScaledVector(upNorm, halfH);

    const mesh = applyShadow(new THREE.Mesh(isFront ? frontBullnoseGeo : stdSeatSlatGeo, timberMat));
    mesh.position.copy(centerPt);
    mesh.setRotationFromMatrix(basis);
    group.add(mesh);

    // 双排带八角黄铜垫片的铆钉：下沉 0.4mm 紧贴木板平整区 (避开中央 V 槽)
    for (const sx of strapXList) {
      for (const dz of [-0.012, 0.012]) {
        const rPos = centerPt.clone()
          .addScaledVector(localZ, dz)
          .addScaledVector(upNorm, halfH - 0.0004);
        rPos.x = sx;
        addRivetWithWasher(rPos.x, rPos.y, rPos.z, upNorm.x, upNorm.y, upNorm.z, 0.90);
      }
    }
  }

  const backSlatThick = 0.018;
  const backSlatGeo = createCarvedSlatGeometry(slatSpanX, 0.043, backSlatThick, false);
  const backSlatCount = 5;

  for (let i = 0; i < backSlatCount; i++) {
    const t = i / (backSlatCount - 1);
    const rearPt = backRearCurve2D.getPointAt(t);
    const tan = backRearCurve2D.getTangentAt(t);
    const frontNorm = new THREE.Vector3(0, -tan.z, tan.y).normalize();
    const localZ = new THREE.Vector3().crossVectors(xAxis, frontNorm).normalize();
    const basis = new THREE.Matrix4().makeBasis(xAxis, frontNorm, localZ);

    const halfH = backSlatThick * 0.5 + slatBevelSize;
    const centerPt = rearPt.clone().addScaledVector(frontNorm, halfH);

    const mesh = applyShadow(new THREE.Mesh(backSlatGeo, timberMat));
    mesh.position.copy(centerPt);
    mesh.setRotationFromMatrix(basis);
    group.add(mesh);

    for (const sx of strapXList) {
      for (const dyOff of [-0.011, 0.011]) {
        const rPos = centerPt.clone()
          .addScaledVector(localZ, dyOff)
          .addScaledVector(frontNorm, halfH - 0.0004);
        rPos.x = sx;
        addRivetWithWasher(rPos.x, rPos.y, rPos.z, frontNorm.x, frontNorm.y, frontNorm.z, 0.86);
      }
    }
  }

  // ===========================================================================
  // 8. 双曲天鹅颈雕花顶梁 (最高点 y = 0.900m) 与工匠行会立体徽章
  // ===========================================================================
  const crestHalfW = 0.952; // 优雅出挑包住两侧 X = ±0.920m 后立柱，配黄铜马鞍扣锁固
  const crestShape = new THREE.Shape();
  crestShape.moveTo(-crestHalfW, -0.024);
  crestShape.lineTo(-crestHalfW + 0.04, -0.028);
  crestShape.bezierCurveTo(-0.45, -0.026, -0.22, -0.012, 0.0, -0.010);
  crestShape.bezierCurveTo(0.22, -0.012, 0.45, -0.026, crestHalfW - 0.04, -0.028);
  crestShape.lineTo(crestHalfW, -0.024);
  crestShape.quadraticCurveTo(crestHalfW + 0.014, 0.002, crestHalfW - 0.004, 0.022);
  crestShape.bezierCurveTo(0.62, 0.020, 0.36, 0.032, 0.16, 0.056);
  crestShape.bezierCurveTo(0.08, 0.068, 0.04, 0.072, 0.0, 0.072);
  crestShape.bezierCurveTo(-0.04, 0.072, -0.08, 0.068, -0.16, 0.056);
  crestShape.bezierCurveTo(-0.36, 0.032, -0.62, 0.020, -crestHalfW + 0.004, 0.022);
  crestShape.quadraticCurveTo(-crestHalfW - 0.014, 0.002, -crestHalfW, -0.024);

  const crestDepth = 0.022;
  const crestBevelT = 0.004;
  const crestGeo = trackGeo(new THREE.ExtrudeGeometry(crestShape, {
    depth: crestDepth,
    steps: 1,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.004,
    bevelThickness: crestBevelT,
    curveSegments: 32,
  }));
  // 居中后前后表面严格位于 z = ±(0.011 + 0.004) = ±0.015m
  crestGeo.translate(0, 0, -crestDepth * 0.5);

  {
    const pos = crestGeo.attributes.position;
    const uv = crestGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) / (crestHalfW * 2) + 0.5) * 2.4, pos.getY(i) * 6.0 + 0.5);
    }
  }

  const crestTilt = -0.295;
  const crestGroup = new THREE.Group();
  crestGroup.position.set(0, 0.826, -0.294);
  crestGroup.rotation.x = crestTilt;
  group.add(crestGroup);

  crestGroup.add(applyShadow(new THREE.Mesh(crestGeo, timberMat)));

  // 顶梁正面镶嵌拉丝黄铜饰线 (半嵌入木梁正面 z = +0.015m，绝不悬空)
  const crestBeadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.82, -0.002, 0.0145),
    new THREE.Vector3(-0.40, 0.008, 0.0145),
    new THREE.Vector3(-0.15, 0.032, 0.0145),
    new THREE.Vector3(0.00, 0.044, 0.0150),
    new THREE.Vector3(0.15, 0.032, 0.0145),
    new THREE.Vector3(0.40, 0.008, 0.0145),
    new THREE.Vector3(0.82, -0.002, 0.0145),
  ]);
  crestGroup.add(applyShadow(new THREE.Mesh(
    createForgedRibbonGeometry(crestBeadCurve, 36, zAxis, () => 0.005, () => 0.005, false),
    brushedBrassMat
  )));

  // 顶梁中央浮雕行会章 (所有部件在 Z 方向层层咬合贴紧 z = +0.015m 木面)
  const cameoPlaque = applyShadow(new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.037, 0.041, 0.008, 28)),
    creamLimestoneMat
  ));
  cameoPlaque.rotation.x = Math.PI * 0.5;
  cameoPlaque.position.set(0, 0.025, 0.014);
  crestGroup.add(cameoPlaque);

  const outerBrassRing = applyShadow(new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.039, 0.0042, 12, 32)),
    brushedBrassMat
  ));
  outerBrassRing.position.set(0, 0.025, 0.016);
  crestGroup.add(outerBrassRing);

  const crestMedallion = createDoubleSidedRosetteRingContent(0.028, 12);
  crestMedallion.position.set(0, 0.025, 0.015);
  crestGroup.add(crestMedallion);

  const leafGeo = createForgedLeafGeometry(0.048, 0.019);
  const smallBudGeo = trackGeo(new THREE.SphereGeometry(0.006, 10, 8));

  for (const side of [-1, 1]) {
    // 叶片根部直接压在徽章黄铜外环下沿，紧贴木面 z = 0.015m
    const leafMain = applyShadow(new THREE.Mesh(leafGeo, verdigrisCopperMat));
    leafMain.position.set(side * 0.037, 0.022, 0.015);
    leafMain.rotation.z = -side * 1.25;
    crestGroup.add(leafMain);

    const leafSage = applyShadow(new THREE.Mesh(leafGeo, pastelSageMat));
    leafSage.scale.setScalar(0.72);
    leafSage.position.set(side * 0.042, 0.012, 0.0148);
    leafSage.rotation.z = -side * 1.62;
    crestGroup.add(leafSage);

    // 柔和粉彩花蕾紧贴叶柄交汇处 (杜绝孤立远端悬空)
    const peachBud = applyShadow(new THREE.Mesh(smallBudGeo, pastelPeachMat));
    peachBud.scale.set(1, 1, 0.65);
    peachBud.position.set(side * 0.044, 0.026, 0.0165);
    crestGroup.add(peachBud);

    const creamBud = applyShadow(new THREE.Mesh(smallBudGeo, pastelButtercreamMat));
    creamBud.scale.set(0.82, 0.82, 0.6);
    creamBud.position.set(side * 0.056, 0.018, 0.0162);
    crestGroup.add(creamBud);
  }

  // 顶梁与左右后立柱 (±0.920m) 及中央背脊 (0.000m) 咬合的黄铜马鞍包箍
  crestGroup.updateMatrixWorld(true);
  for (const clampX of [-SIDE_UPPER_X, 0.0, SIDE_UPPER_X]) {
    const saddle = applyShadow(new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.036, 0.046, 0.034)),
      brushedBrassMat
    ));
    saddle.position.set(clampX, -0.006, -0.001);
    crestGroup.add(saddle);

    const worldPt = new THREE.Vector3(clampX, -0.006, 0.016);
    worldPt.applyMatrix4(crestGroup.matrixWorld);
    addRivetWithWasher(
      worldPt.x, worldPt.y, worldPt.z,
      0, Math.sin(-crestTilt), Math.cos(-crestTilt),
      1.12
    );
  }

  // ===========================================================================
  // 9. 左右一体式铸锻镂空侧架 (100% 共流形面 + 解析边界求交焊接)
  // ===========================================================================
  // 八角暖奶油石灰岩防潮垫脚 (高 0.012m，中心 y = 0.006m -> 底面严丝合缝贴齐 y = 0.000m)
  const plinthStoneGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.012, 8));
  plinthStoneGeo.rotateY(Math.PI / 8);
  const ironShoeGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.033, 0.024, 16));
  const brassAnkleRingGeo = trackGeo(new THREE.TorusGeometry(0.024, 0.0045, 10, 20));
  brassAnkleRingGeo.rotateX(Math.PI * 0.5);

  const finialPoints = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.017, 0.000),
    new THREE.Vector2(0.019, 0.006),
    new THREE.Vector2(0.012, 0.012),
    new THREE.Vector2(0.018, 0.023),
    new THREE.Vector2(0.015, 0.034),
    new THREE.Vector2(0.007, 0.043),
    new THREE.Vector2(0.009, 0.050),
    new THREE.Vector2(0.000, 0.056),
  ];
  const latheFinialGeo = trackGeo(new THREE.LatheGeometry(finialPoints, 20));

  // 记录下拱梁拱顶高度与 Z 坐标，供第 10 节底盘横梁精确锚定
  const ARCH_CROWN_Z = 0.010;
  let sharedArchCrownY = 0.268;

  for (const side of [-1, 1]) {
    const xFoot = getSideX(side, 0); // ±0.962m
    const sideNormalVec = new THREE.Vector3(side, 0, 0);

    // 9a. 前后阶梯接地脚垫 (y = 0.000)
    for (const fz of [0.255, -0.265]) {
      const basePad = applyShadow(new THREE.Mesh(plinthStoneGeo, creamLimestoneMat));
      basePad.position.set(xFoot, 0.006, fz);
      group.add(basePad);

      const ironShoe = applyShadow(new THREE.Mesh(ironShoeGeo, wroughtIronMat));
      ironShoe.position.set(xFoot, 0.022, fz);
      group.add(ironShoe);

      const ankleRing = applyShadow(new THREE.Mesh(brassAnkleRingGeo, brushedBrassMat));
      ankleRing.position.set(xFoot, 0.034, fz);
      group.add(ankleRing);

      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
        addRivetWithWasher(
          xFoot + Math.cos(ang) * 0.028,
          0.018,
          fz + Math.sin(ang) * 0.028,
          Math.cos(ang) * 0.45, 0.89, Math.sin(ang) * 0.45,
          0.80
        );
      }
    }

    // 9b. 四条闭合主框架边界曲线 (全部通过 buildSideCurve 严格锁定在 getSideX 流形面上)
    // (1) 前立柱：底端深入铁靴内部 (y=0.020)，向上贯通至扶手前节点 (z=0.224, y=0.592)
    const frontStanchionCurve = buildSideCurve(side, [
      [0.255, 0.020],
      [0.244, 0.175],
      [0.238, 0.376],
      [0.244, 0.490],
      [0.224, 0.592],
    ]);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(
        frontStanchionCurve, 34, xAxis,
        (u) => 0.034 - u * 0.006,
        (u) => 0.026 - u * 0.005,
        true
      ),
      wroughtIronMat
    )));

    // (2) 后立柱：底端深入铁靴内部 (y=0.020)，向上贯通至雕花顶梁马鞍扣 (z=-0.300, y=0.838)
    const rearStanchionCurve = buildSideCurve(side, [
      [-0.265, 0.020],
      [-0.232, 0.175],
      [-0.174, 0.426],
      [-0.232, 0.630],
      [-0.300, 0.838],
    ]);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(
        rearStanchionCurve, 38, xAxis,
        (u) => 0.034 - u * 0.008,
        (u) => 0.028 - u * 0.006,
        true
      ),
      wroughtIronMat
    )));

    const postFinial = applyShadow(new THREE.Mesh(latheFinialGeo, brushedBrassMat));
    postFinial.position.copy(sidePt(side, -0.302, 0.835));
    postFinial.rotation.x = crestTilt;
    group.add(postFinial);

    // (3) 侧面座框主承重梁 + 向内延伸的一体式 L 型木板承托翼缘 (x: ±0.920 -> ±0.888)
    const zRearAtSeat = sampleZAtY(rearStanchionCurve, 0.424);
    const sideSeatBearerCurve = buildSideCurve(side, [
      [zRearAtSeat, 0.424],
      [-0.055, 0.396],
      [0.095, 0.404],
      [0.200, 0.392],
      [0.256, 0.366],
    ]);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(sideSeatBearerCurve, 28, xAxis, () => 0.034, () => 0.018, true),
      wroughtIronMat
    )));

    // 内侧一体锻铁承托翼缘 (宽 0.052m，将侧架 X=±0.920 与木板铆钉线 X=±0.888 连成实心整体)
    const innerSeatFlangeCurve = new THREE.CatmullRomCurve3(
      seatUnderCurve2D.points.map((p) => new THREE.Vector3(side * 0.896, p.y - 0.006, p.z))
    );
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(innerSeatFlangeCurve, 24, xAxis, () => 0.048, () => 0.012, false),
      wroughtIronMat
    )));

    const innerBackFlangeCurve = new THREE.CatmullRomCurve3(
      backRearCurve2D.points.map((p) => new THREE.Vector3(side * 0.896, p.y, p.z - 0.006))
    );
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(innerBackFlangeCurve, 20, xAxis, () => 0.048, () => 0.012, false),
      wroughtIronMat
    )));

    // (4) 侧面腿部下拱梁：两端精确采样嵌入前后腿柱 (y=0.175)
    const zRearArch = sampleZAtY(rearStanchionCurve, 0.175);
    const zFrontArch = sampleZAtY(frontStanchionCurve, 0.175);
    const lowerSideArchCurve = buildSideCurve(side, [
      [zRearArch, 0.175],
      [-0.115, 0.246],
      [ARCH_CROWN_Z, 0.268],
      [0.125, 0.246],
      [zFrontArch, 0.175],
    ]);
    sharedArchCrownY = sampleYAtZ(lowerSideArchCurve, ARCH_CROWN_Z);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(lowerSideArchCurve, 30, xAxis, () => 0.028, () => 0.016, true),
      wroughtIronMat
    )));

    // (5) 雕塑感宽扁扶手 + 前端无缝内卷阿基米德涡卷 (精确焊接于后立柱与前立柱顶端)
    const zRearArm = sampleZAtY(rearStanchionCurve, 0.630);
    const armCurve2DPts = [
      [zRearArm, 0.630],
      [-0.085, 0.642],
      [0.085, 0.630],
      [0.224, 0.592], // 精准焊接通过前立柱顶端 [0.224, 0.592]
    ];
    // 前端下卷涡卷：旋转中心设在 [0.220, 0.548]，外圈后沿在 z ≈ 0.220 - 0.044 处优雅收卷，前立柱穿过涡卷颈部锁紧
    const volCenterZ = 0.220;
    const volCenterY = 0.548;
    const volRadiusStart = Math.hypot(0.224 - volCenterZ, 0.592 - volCenterY);
    const volThetaStart = Math.atan2(0.592 - volCenterY, 0.224 - volCenterZ);
    for (let k = 1; k <= 24; k++) {
      const t = k / 24;
      const r = THREE.MathUtils.lerp(volRadiusStart, 0.010, Math.pow(t, 1.08));
      const th = volThetaStart - t * Math.PI * 2.65;
      armCurve2DPts.push([
        volCenterZ + Math.cos(th) * r,
        volCenterY + Math.sin(th) * r,
      ]);
    }
    const armFullCurve = buildSideCurve(side, armCurve2DPts);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(
        armFullCurve, 52, xAxis,
        (u) => (u < 0.45 ? 0.044 : THREE.MathUtils.lerp(0.044, 0.022, (u - 0.45) / 0.55)),
        (u) => (u < 0.45 ? 0.016 : THREE.MathUtils.lerp(0.016, 0.010, (u - 0.45) / 0.55)),
        true
      ),
      wroughtIronMat
    )));
    addSnubEnd(armFullCurve.getPointAt(1), sideNormalVec, 0.010, 0.026);

    // 扶手顶面嵌入式暖拉丝黄铜护手饰带 (半嵌入扶手顶面，宽 0.022m)
    const armTopSegment = buildSideCurve(side, [
      [zRearArm + 0.018, 0.637],
      [-0.085, 0.649],
      [0.085, 0.637],
      [0.215, 0.601],
    ]);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(armTopSegment, 24, xAxis, () => 0.022, () => 0.006, false),
      brushedBrassMat
    )));
    for (const u of [0.14, 0.40, 0.66, 0.90]) {
      const p = armTopSegment.getPointAt(u);
      addRivetWithWasher(p.x, p.y + 0.0025, p.z, 0, 1, 0, 0.76);
    }

    // 扶手与前/后立柱交汇处的黄铜加固束环
    addBrassCollar(sidePt(side, zRearArm + 0.005, 0.630), new THREE.Vector3(0, 0.12, 0.99), xAxis, 0.048, 0.026);
    addBrassCollar(sidePt(side, 0.224, 0.588), new THREE.Vector3(0, 0.96, -0.26), xAxis, 0.046, 0.026);

    // =========================================================================
    // 9c. 侧架下窗雕花 (Lower Apron Window) —— 100% 解析相切，零悬空！
    // =========================================================================
    const yWinTop = sampleYAtZ(sideSeatBearerCurve, ARCH_CROWN_Z);
    const yWinBot = sharedArchCrownY;
    const ringCenterY = (yWinTop + yWinBot) * 0.5;
    const ringRadius = (yWinTop - yWinBot) * 0.5; // 圆环上下沿精确触碰承重梁与下拱梁！

    // 中央锻打黄铜圆环 (位于侧架流形面上)
    const sideRingPts = [];
    for (let k = 0; k <= 32; k++) {
      const ang = (k / 32) * Math.PI * 2;
      sideRingPts.push([
        ARCH_CROWN_Z + Math.cos(ang) * ringRadius,
        ringCenterY + Math.sin(ang) * ringRadius,
      ]);
    }
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(buildSideCurve(side, sideRingPts), 32, xAxis, () => 0.024, () => 0.012, false),
      brushedBrassMat
    )));

    // 圆环内部实心双面氧化铜绿浮雕花章 (严密嵌在圆环内径中，绝不悬空)
    const sideRosette = createDoubleSidedRosetteRingContent(ringRadius - 0.005, 8);
    sideRosette.position.copy(sidePt(side, ARCH_CROWN_Z, ringCenterY));
    sideRosette.rotation.y = Math.PI * 0.5;
    group.add(sideRosette);

    // 圆环上下切点黄铜束环 (将圆环锁死在座框承重梁和下拱梁上)
    addBrassCollar(sidePt(side, ARCH_CROWN_Z, yWinTop - 0.003), zAxis, xAxis, 0.036, 0.026);
    addBrassCollar(sidePt(side, ARCH_CROWN_Z, yWinBot + 0.003), zAxis, xAxis, 0.032, 0.024);

    // 圆环左右两侧对称焊接的 C 型涡卷 (同时相切于立柱、上承重梁、中央圆环与下拱梁)
    for (const zDir of [-1, 1]) {
      const zRingTouch = ARCH_CROWN_Z + zDir * ringRadius;
      const zLegTouch = zDir < 0
        ? sampleZAtY(rearStanchionCurve, ringCenterY - 0.015)
        : sampleZAtY(frontStanchionCurve, ringCenterY - 0.015);
      const zMid = (zRingTouch + zLegTouch) * 0.5;
      const yTopTouch = sampleYAtZ(sideSeatBearerCurve, zMid) - 0.004;
      const yBotTouch = sampleYAtZ(lowerSideArchCurve, zMid) + 0.004;

      // 从立柱焊接点出发 -> 触碰下拱梁 -> 触碰中央圆环 -> 触碰上承重梁 -> 向窗心优雅收卷
      const cScrollPts = [
        [zLegTouch, ringCenterY - 0.015],
        [zMid, yBotTouch],
        [zRingTouch, ringCenterY],
        [zMid, yTopTouch],
        [zLegTouch - zDir * 0.028, ringCenterY + 0.018],
        [zMid - zDir * 0.012, ringCenterY - 0.016],
        [zMid + zDir * 0.014, ringCenterY + 0.004],
      ];
      const cScrollCurve = buildSideCurve(side, cScrollPts);
      group.add(applyShadow(new THREE.Mesh(
        createForgedRibbonGeometry(cScrollCurve, 34, xAxis, () => 0.022, () => 0.010, false),
        brushedBrassMat
      )));
      addSnubEnd(cScrollCurve.getPointAt(1), sideNormalVec, 0.0085, 0.024);

      // 四处切点全部箍上黄铜束环，物理结构一目了然
      addBrassCollar(sidePt(side, zRingTouch, ringCenterY), new THREE.Vector3(0, 1, 0), xAxis, 0.028, 0.024);
      addBrassCollar(sidePt(side, zMid, yTopTouch + 0.002), zAxis, xAxis, 0.034, 0.024);
      addBrassCollar(sidePt(side, zMid, yBotTouch - 0.002), zAxis, xAxis, 0.030, 0.022);
    }

    // =========================================================================
    // 9d. 扶手下窗雕花 (Under-Armrest Window) —— 解析四边焊接主 S 涡卷 + 副卷
    // =========================================================================
    const armUpperOnly = buildSideCurve(side, [
      [zRearArm, 0.630],
      [-0.085, 0.642],
      [0.085, 0.630],
      [0.224, 0.592],
    ]);

    const yRearWeld = 0.545;
    const zRearWeld = sampleZAtY(rearStanchionCurve, yRearWeld);
    const zSeatTouch = -0.075;
    const ySeatTouch = sampleYAtZ(sideSeatBearerCurve, zSeatTouch) + 0.005;
    const zArmTouch = 0.095;
    const yArmTouch = sampleYAtZ(armUpperOnly, zArmTouch) - 0.005;
    const yFrontWeld = 0.515;
    const zFrontWeld = sampleZAtY(frontStanchionCurve, yFrontWeld);

    // 主 S 型锻打黄铜涡卷：后立柱焊接 -> 触底承重梁 -> 斜跨触顶扶手 -> 触前立柱 -> 向内收卷
    const mainSScrollPts = [
      [zRearWeld, yRearWeld],
      [-0.165, 0.448],
      [zSeatTouch, ySeatTouch],
      [0.010, 0.515],
      [zArmTouch, yArmTouch],
      [0.185, 0.585],
      [zFrontWeld, yFrontWeld],
      [0.175, 0.478],
      [0.138, 0.525],
      [0.178, 0.542],
    ];
    const mainSScrollCurve = buildSideCurve(side, mainSScrollPts);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(mainSScrollCurve, 44, xAxis, () => 0.024, () => 0.011, true),
      brushedBrassMat
    )));
    addSnubEnd(mainSScrollCurve.getPointAt(1), sideNormalVec, 0.009, 0.025);

    // 后上方反向副涡卷：从主 S 卷切点 (z=-0.035) 分出 -> 触碰扶手底面 (z=-0.095) -> 收卷于后上角
    const yArmRearTouch = sampleYAtZ(armUpperOnly, -0.095) - 0.005;
    const upperCounterPts = [
      [0.010, 0.515],
      [-0.035, 0.585],
      [-0.095, yArmRearTouch],
      [-0.168, 0.592],
      [-0.145, 0.525],
      [-0.098, 0.552],
    ];
    const upperCounterCurve = buildSideCurve(side, upperCounterPts);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(upperCounterCurve, 28, xAxis, () => 0.020, () => 0.0095, false),
      wroughtIronMat
    )));
    addSnubEnd(upperCounterCurve.getPointAt(1), sideNormalVec, 0.008, 0.022);

    // 前下方反向副涡卷：从主 S 卷中心切点分出 -> 触碰座框承重梁 (z=+0.125) -> 触前立柱 -> 收卷
    const ySeatFrontTouch = sampleYAtZ(sideSeatBearerCurve, 0.125) + 0.005;
    const zFrontLowWeld = sampleZAtY(frontStanchionCurve, 0.435);
    const lowerCounterPts = [
      [0.010, 0.515],
      [0.055, 0.445],
      [0.125, ySeatFrontTouch],
      [zFrontLowWeld, 0.435],
      [0.185, 0.468],
      [0.145, 0.445],
    ];
    const lowerCounterCurve = buildSideCurve(side, lowerCounterPts);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(lowerCounterCurve, 28, xAxis, () => 0.020, () => 0.0095, false),
      wroughtIronMat
    )));
    addSnubEnd(lowerCounterCurve.getPointAt(1), sideNormalVec, 0.008, 0.022);

    // 扶手窗关键切点黄铜束环 + 从中心束环直接生长出的铜绿锻打叶片 (根部锁在束环内，绝不浮空)
    addBrassCollar(sidePt(side, 0.010, 0.515), new THREE.Vector3(0, 0.82, 0.57), xAxis, 0.028, 0.028);
    addBrassCollar(sidePt(side, zSeatTouch, ySeatTouch - 0.002), zAxis, xAxis, 0.036, 0.024);
    addBrassCollar(sidePt(side, zArmTouch, yArmTouch + 0.002), zAxis, xAxis, 0.042, 0.024);
    addBrassCollar(sidePt(side, -0.095, yArmRearTouch + 0.002), zAxis, xAxis, 0.042, 0.024);
    addBrassCollar(sidePt(side, 0.125, ySeatFrontTouch - 0.002), zAxis, xAxis, 0.036, 0.024);

    for (const leafDir of [-1, 1]) {
      const sideLeaf = applyShadow(new THREE.Mesh(leafGeo, verdigrisCopperMat));
      sideLeaf.scale.setScalar(0.75);
      // 叶片根部 (0,0) 严格锚定在中心束环 (0.010, 0.515) 内部
      sideLeaf.position.copy(sidePt(side, 0.010, 0.515));
      sideLeaf.rotation.y = side * Math.PI * 0.5;
      sideLeaf.rotation.z = leafDir > 0 ? -0.55 : 2.58;
      group.add(sideLeaf);
    }

    // 侧架主节点外侧铆钉 (精确贴合侧架外表面 x = getSideX ± 0.017m)
    const sideJoints = [
      [zRearArch, 0.175],
      [zFrontArch, 0.175],
      [zRearAtSeat, 0.424],
      [0.238, 0.376],
    ];
    for (const [jz, jy] of sideJoints) {
      const jp = sidePt(side, jz, jy);
      addRivetWithWasher(jp.x + side * 0.017, jp.y, jp.z, side, 0.08, 0, 1.08);
    }
  }

  // ===========================================================================
  // 10. 中央锻铁承重背脊与底盘横跨拱架 (精确焊接至左右侧架下拱顶节点)
  // ===========================================================================
  const ySeatAtArchZ = sampleYAtZ(seatUnderCurve2D, ARCH_CROWN_Z);

  // 中央连续锻铁背脊肋条 (X = 0.000，紧贴所有座板底面与靠背板背面，底端与横梁交汇)
  const centerRibPts = [
    new THREE.Vector3(0, ySeatAtArchZ - 0.004, ARCH_CROWN_Z),
    ...seatUnderCurve2D.points.slice().reverse().map((p) => new THREE.Vector3(0, p.y - 0.005, p.z)),
  ];
  // 重新按从前到后再到上排列，保证单一平滑无折返脊梁
  const smoothCenterSpine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.365, 0.254),
    new THREE.Vector3(0, 0.393, 0.200),
    new THREE.Vector3(0, 0.405, 0.095),
    new THREE.Vector3(0, 0.397, -0.055),
    new THREE.Vector3(0, 0.419, -0.168),
    new THREE.Vector3(0, 0.488, -0.194),
    new THREE.Vector3(0, 0.625, -0.234),
    new THREE.Vector3(0, 0.822, -0.302),
  ]);
  group.add(applyShadow(new THREE.Mesh(
    createForgedRibbonGeometry(smoothCenterSpine, 40, xAxis, () => 0.032, () => 0.014, true),
    wroughtIronMat
  )));

  // 横跨底盘主拱梁：左右两端精准锚定在左右侧架 lowerSideArch 的拱顶三维点！
  const leftAnchor = sidePt(-1, ARCH_CROWN_Z, sharedArchCrownY);
  const rightAnchor = sidePt(1, ARCH_CROWN_Z, sharedArchCrownY);
  const stretcherCenterY = sharedArchCrownY - 0.022; // 微下弯悬链拱或平缓反拱，与上方座脊围合出镂空花窗

  const mainStretcherCurve = new THREE.CatmullRomCurve3([
    leftAnchor,
    new THREE.Vector3(-0.48, sharedArchCrownY - 0.014, ARCH_CROWN_Z),
    new THREE.Vector3(0.00, stretcherCenterY, ARCH_CROWN_Z),
    new THREE.Vector3(0.48, sharedArchCrownY - 0.014, ARCH_CROWN_Z),
    rightAnchor,
  ]);
  group.add(applyShadow(new THREE.Mesh(
    createForgedRibbonGeometry(mainStretcherCurve, 36, zAxis, () => 0.026, () => 0.016, true),
    wroughtIronMat
  )));

  // 左右锚点处的黄铜 T 型焊接套箍
  addBrassCollar(leftAnchor.clone().setX(leftAnchor.x + 0.016), xAxis, zAxis, 0.032, 0.028);
  addBrassCollar(rightAnchor.clone().setX(rightAnchor.x - 0.016), xAxis, zAxis, 0.032, 0.028);

  // 底盘上弦斜撑拱架：两端锁死在主横梁 x = ±0.52m 处，拱顶锁死在中央座脊底部 (0, ySeatAtArchZ - 0.006)
  const braceTopY = ySeatAtArchZ - 0.008;
  const braceSpanX = 0.52;
  const braceFootY = sharedArchCrownY - 0.012;

  const upperSpandrelArch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-braceSpanX, braceFootY, ARCH_CROWN_Z),
    new THREE.Vector3(-0.24, (braceFootY + braceTopY) * 0.5 + 0.018, ARCH_CROWN_Z),
    new THREE.Vector3(0.00, braceTopY, ARCH_CROWN_Z),
    new THREE.Vector3(0.24, (braceFootY + braceTopY) * 0.5 + 0.018, ARCH_CROWN_Z),
    new THREE.Vector3(braceSpanX, braceFootY, ARCH_CROWN_Z),
  ]);
  group.add(applyShadow(new THREE.Mesh(
    createForgedRibbonGeometry(upperSpandrelArch, 32, zAxis, () => 0.022, () => 0.013, true),
    wroughtIronMat
  )));

  addBrassCollar(new THREE.Vector3(-braceSpanX, braceFootY, ARCH_CROWN_Z), xAxis, zAxis, 0.030, 0.026);
  addBrassCollar(new THREE.Vector3(braceSpanX, braceFootY, ARCH_CROWN_Z), xAxis, zAxis, 0.030, 0.026);
  addBrassCollar(new THREE.Vector3(0.0, braceTopY, ARCH_CROWN_Z), xAxis, zAxis, 0.034, 0.026);

  // 底盘正中相切圆环 + 双面铜绿花章 + 车削黄铜垂饰 + 左右对称相切涡卷
  const underRingCenterY = (braceTopY + stretcherCenterY) * 0.5;
  const underRingRadius = (braceTopY - stretcherCenterY) * 0.5;

  const centerRingPts = [];
  for (let k = 0; k <= 32; k++) {
    const ang = (k / 32) * Math.PI * 2;
    centerRingPts.push(new THREE.Vector3(
      Math.cos(ang) * underRingRadius,
      underRingCenterY + Math.sin(ang) * underRingRadius,
      ARCH_CROWN_Z
    ));
  }
  group.add(applyShadow(new THREE.Mesh(
    createForgedRibbonGeometry(new THREE.CatmullRomCurve3(centerRingPts), 32, zAxis, () => 0.022, () => 0.012, false),
    brushedBrassMat
  )));

  const underMedallion = createDoubleSidedRosetteRingContent(underRingRadius - 0.005, 8);
  underMedallion.position.set(0, underRingCenterY, ARCH_CROWN_Z);
  group.add(underMedallion);

  addBrassCollar(new THREE.Vector3(0, stretcherCenterY + 0.002, ARCH_CROWN_Z), xAxis, zAxis, 0.032, 0.024);

  // 主横梁正下方车削黄铜垂挂饰头 (紧贴横梁底面，底端 y ≈ 0.185m 远离地面)
  const centerDropFinial = applyShadow(new THREE.Mesh(latheFinialGeo, brushedBrassMat));
  centerDropFinial.position.set(0, stretcherCenterY - 0.006, ARCH_CROWN_Z);
  centerDropFinial.rotation.z = Math.PI;
  group.add(centerDropFinial);

  for (const side of [-1, 1]) {
    const xRingEdge = side * underRingRadius;
    const xMidScroll = side * 0.22;
    const yBotAtMid = sharedArchCrownY - 0.019;
    const yTopAtMid = (braceFootY + braceTopY) * 0.5 + 0.015;

    const spandrelScroll = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.38, sharedArchCrownY - 0.015, ARCH_CROWN_Z),
      new THREE.Vector3(xMidScroll, yBotAtMid, ARCH_CROWN_Z),
      new THREE.Vector3(xRingEdge, underRingCenterY, ARCH_CROWN_Z),
      new THREE.Vector3(xMidScroll, yTopAtMid, ARCH_CROWN_Z),
      new THREE.Vector3(side * 0.30, underRingCenterY - 0.008, ARCH_CROWN_Z),
      new THREE.Vector3(side * 0.23, underRingCenterY + 0.006, ARCH_CROWN_Z),
    ]);
    group.add(applyShadow(new THREE.Mesh(
      createForgedRibbonGeometry(spandrelScroll, 30, zAxis, () => 0.020, () => 0.010, false),
      brushedBrassMat
    )));
    addSnubEnd(spandrelScroll.getPointAt(1), zAxis, 0.008, 0.022);

    addBrassCollar(new THREE.Vector3(xRingEdge, underRingCenterY, ARCH_CROWN_Z), new THREE.Vector3(0, 1, 0), zAxis, 0.026, 0.022);
    addBrassCollar(new THREE.Vector3(xMidScroll, yBotAtMid, ARCH_CROWN_Z), xAxis, zAxis, 0.028, 0.022);
  }

  // ===========================================================================
  // 11. 批次实例化微五金件装配 (垫片 + 铆钉 + 轴向对齐鱼尾珠 + 黄铜束环)
  // ===========================================================================
  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);

  const washerGeo = trackGeo(new THREE.CylinderGeometry(0.0066, 0.0078, 0.0018, 8));
  washerGeo.translate(0, 0.0009, 0);

  const rivetHeadGeo = trackGeo(new THREE.SphereGeometry(0.0046, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58));
  rivetHeadGeo.scale(1.0, 0.78, 1.0);
  rivetHeadGeo.translate(0, 0.0015, 0);

  const washerInstanced = applyShadow(
    new THREE.InstancedMesh(washerGeo, brushedBrassMat, hardwareRivets.length)
  );
  const rivetInstanced = applyShadow(
    new THREE.InstancedMesh(rivetHeadGeo, brushedBrassMat, hardwareRivets.length)
  );
  washerInstanced.name = 'BrassWashers';
  rivetInstanced.name = 'BrassRivetDomes';

  for (let i = 0; i < hardwareRivets.length; i++) {
    const { pos, normal, scale } = hardwareRivets[i];
    dummy.position.copy(pos);
    dummy.quaternion.setFromUnitVectors(upVec, normal);
    dummy.rotateY(rand() * Math.PI * 2);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    washerInstanced.setMatrixAt(i, dummy.matrix);
    rivetInstanced.setMatrixAt(i, dummy.matrix);
  }
  washerInstanced.instanceMatrix.needsUpdate = true;
  rivetInstanced.instanceMatrix.needsUpdate = true;
  group.add(washerInstanced);
  group.add(rivetInstanced);

  // 修复鱼尾圆珠轴向：按各自所在平面法线 (X 轴或 Z 轴) 精确旋转对齐
  if (scrollSnubEnds.length > 0) {
    const snubGeo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 14));
    const snubInstanced = applyShadow(
      new THREE.InstancedMesh(snubGeo, brushedBrassMat, scrollSnubEnds.length)
    );
    snubInstanced.name = 'ScrollSnubEnds';

    for (let i = 0; i < scrollSnubEnds.length; i++) {
      const { pos, axis, radius, length } = scrollSnubEnds[i];
      dummy.position.copy(pos);
      dummy.quaternion.setFromUnitVectors(upVec, axis);
      dummy.scale.set(radius, length, radius);
      dummy.updateMatrix();
      snubInstanced.setMatrixAt(i, dummy.matrix);
    }
    snubInstanced.instanceMatrix.needsUpdate = true;
    group.add(snubInstanced);
  }

  if (brassCollars.length > 0) {
    const collarShape = new THREE.Shape();
    const cw = 0.5;
    const cd = 0.5;
    const bev = 0.14;
    collarShape.moveTo(-cw + bev, -cd);
    collarShape.lineTo(cw - bev, -cd);
    collarShape.lineTo(cw, -cd + bev);
    collarShape.lineTo(cw, cd - bev);
    collarShape.lineTo(cw - bev, cd);
    collarShape.lineTo(-cw + bev, cd);
    collarShape.lineTo(-cw, cd - bev);
    collarShape.lineTo(-cw, -cd + bev);
    collarShape.closePath();

    const collarGeo = trackGeo(new THREE.ExtrudeGeometry(collarShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.002,
      bevelThickness: 0.002,
    }));
    collarGeo.translate(0, 0, -0.007);

    const collarInstanced = applyShadow(
      new THREE.InstancedMesh(collarGeo, brushedBrassMat, brassCollars.length)
    );
    collarInstanced.name = 'BrassBindingCollars';

    for (let i = 0; i < brassCollars.length; i++) {
      const { pos, tangent, refNormal, width, depth } = brassCollars[i];
      const binorm = new THREE.Vector3().crossVectors(tangent, refNormal).normalize();
      const orthoNorm = new THREE.Vector3().crossVectors(binorm, tangent).normalize();
      const mat4 = new THREE.Matrix4().makeBasis(orthoNorm, binorm, tangent);
      dummy.position.copy(pos);
      dummy.setRotationFromMatrix(mat4);
      dummy.scale.set(width, depth, 1.0);
      dummy.updateMatrix();
      collarInstanced.setMatrixAt(i, dummy.matrix);
    }
    collarInstanced.instanceMatrix.needsUpdate = true;
    group.add(collarInstanced);
  }

  // ===========================================================================
  // 12. 零内存泄漏资源销毁方法
  // ===========================================================================
  group.userData.dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return group;
}
