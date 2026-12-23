import * as THREE from './lite-three.js';

/**
 * 欧式工匠八角石雕树池与分段弧形栗木公园长椅 (Bug 修复 + 整椅木作精雕版 v3)
 *
 * 严格对齐规范：
 * - 外接总直径：3.20m (y = 0 八角基座外接圆直径)
 * - 椅面座高：0.55m (外缘牛鼻栗木板条顶面精确 = 0.550m)
 * - 中央开口：1.60m 直径中空深色腐殖土圆孔 (无树干，可直接套入城市既有树木)
 * - 底部基准：完全水密闭合，平整贴合 y = 0.000 平面
 *
 * @param {Object} [options]
 * @param {number} [options.outerDiameter=3.2]       八角石材外框总直径 (m)
 * @param {number} [options.innerSoilDiameter=1.6]   中央中空深色土壤圆孔直径 (m)
 * @param {number} [options.seatHeight=0.55]         栗木长椅座面高度 (m)
 * @param {number} [options.soilPassThroughRadius=0] 若需树根物理穿透土壤至 y=0 可设内孔半径 (m)
 * @param {number} [options.seed=4303]               花草与手工木石微差随机种子
 * @param {boolean} [options.castShadow=false]       白底棚拍默认关闭地面硬阴影
 * @param {boolean} [options.receiveShadow=true]     开启构件间柔和受影
 * @returns {THREE.Group}
 */
export function createArtisanPlanterBench(options = {}) {
  const {
    outerDiameter = 3.2,
    innerSoilDiameter = 1.6,
    seatHeight = 0.55,
    soilPassThroughRadius = 0,
    seed = 4303,
    castShadow = false,
    receiveShadow = true,
  } = options;

  const group = new THREE.Group();
  group.name = 'ArtisanOctagonalPlanterBench_V3';

  const geos = [];
  const mats = [];
  const texs = [];
  const trackGeo = (g) => (geos.push(g), g);
  const trackMat = (m) => (mats.push(m), m);
  const trackTex = (t) => (t && texs.push(t), t);

  // 确定性伪随机生成器
  let rng = (seed >>> 0) || 4303;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  const randRange = (min, max) => min + (max - min) * rand();

  const applyShadow = (obj) => {
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;
    return obj;
  };

  // ============================================================================
  // 0. 右手柱坐标正交基底辅助 (det[R, U, T] === +1，彻底杜绝法线翻转与旋转符号 Bug)
  //    theta = 0° -> +X(右), 90° -> +Z(正前), 180° -> -X(左), 270° -> -Z(正后)
  // ============================================================================
  const U_AXIS = new THREE.Vector3(0, 1, 0);
  const getRadial = (theta) => new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta));
  const getTangent = (theta) => new THREE.Vector3(-Math.sin(theta), 0, Math.cos(theta));

  /**
   * 生成将局部 (X=径向朝外, Y=垂直向上, Z=切向顺时针/逆时针) 映射到世界坐标的纯旋转平移矩阵
   */
  const makeCylindricalMatrix = (theta, radialOffset = 0, heightY = 0, tangentOffset = 0) => {
    const R = getRadial(theta);
    const T = getTangent(theta);
    const m = new THREE.Matrix4().makeBasis(R, U_AXIS, T);
    m.setPosition(
      R.x * radialOffset + T.x * tangentOffset,
      heightY,
      R.z * radialOffset + T.z * tangentOffset
    );
    return m;
  };

  // ============================================================================
  // 1. 512px 手绘感程序化 PBR 纹理库 (石雕微孔、深栗木顺纹、拉丝黄铜、氧化铜绿)
  // ============================================================================
  const makeCanvasTex = (size, drawFn, isSRGB = true, repeatX = 1, repeatY = 1) => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (isSRGB && 'SRGBColorSpace' in THREE) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return trackTex(tex);
  };

  // 1.1 暖阳奶油石灰岩 (#EAD1AD)
  const stoneAlbedo = makeCanvasTex(512, (ctx, s) => {
    const grad = ctx.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, '#F0D9B7');
    grad.addColorStop(0.6, '#EAD1AD');
    grad.addColorStop(1, '#DCBD94');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);

    for (let i = 0; i < 160; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const r = 14 + rand() * 36;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, rand() > 0.45 ? 'rgba(255,246,228,0.15)' : 'rgba(188,154,112,0.14)');
      g.addColorStop(1, 'rgba(234,209,173,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,249,238,0.22)' : 'rgba(146,116,82,0.20)';
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, 0.5 + rand() * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }, true, 2, 2);

  const stoneBump = makeCanvasTex(512, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(160,160,160,0.18)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 800; i++) {
      const x = rand() * s;
      const y = rand() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 6 + rand() * 8, y + 2 + rand() * 5);
      ctx.stroke();
    }
    for (let i = 0; i < 3800; i++) {
      ctx.fillStyle = rand() > 0.35 ? 'rgba(42,42,42,0.34)' : 'rgba(212,212,212,0.22)';
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, 0.6 + rand() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }, false, 2, 2);

  // 1.2 温润深栗木雕刻木纹 (#5E3522，顺沿 X=弧长方向绘制细腻木髓线与包浆过渡)
  const woodAlbedo = makeCanvasTex(512, (ctx, s) => {
    ctx.fillStyle = '#5E3522';
    ctx.fillRect(0, 0, s, s);
    // 柔和手工清漆暖调渐变
    const sheen = ctx.createLinearGradient(0, 0, 0, s);
    sheen.addColorStop(0, 'rgba(128,74,46,0.18)');
    sheen.addColorStop(0.5, 'rgba(94,53,34,0.0)');
    sheen.addColorStop(1, 'rgba(42,20,10,0.22)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, s, s);

    // 顺弧向精细栗木导管纹
    for (let y = 0; y < s; y += 1.5) {
      const wave = Math.sin(y * 0.05) * 7 + Math.cos(y * 0.14) * 2.5;
      ctx.strokeStyle = y % 6 < 2 ? 'rgba(34,15,7,0.34)' : 'rgba(138,82,52,0.22)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.33, y + wave, s * 0.66, y - wave, s, y);
      ctx.stroke();
    }
  }, true, 1, 1);

  const woodBump = makeCanvasTex(512, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const wave = Math.sin(y * 0.05) * 7;
      ctx.strokeStyle = y % 4 === 0 ? 'rgba(48,48,48,0.36)' : 'rgba(182,182,182,0.26)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.33, y + wave, s * 0.66, y - wave, s, y);
      ctx.stroke();
    }
  }, false, 1, 1);

  // 1.3 拉丝黄铜丝纹 (#ECAF62) & 氧化铜绿包浆 (#51AFA1)
  const brassBump = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y++) {
      ctx.fillStyle = y % 2 === 0 ? 'rgba(162,162,162,0.20)' : 'rgba(96,96,96,0.20)';
      ctx.fillRect(0, y, s, 1);
    }
  }, false, 2, 2);

  const verdigrisAlbedo = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#51AFA1';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 220; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const r = 5 + rand() * 16;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      const p = rand();
      g.addColorStop(
        0,
        p < 0.45 ? 'rgba(122,208,193,0.32)' : p < 0.82 ? 'rgba(44,102,92,0.34)' : 'rgba(148,106,68,0.24)'
      );
      g.addColorStop(1, 'rgba(81,175,161,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, true, 2, 2);

  // 1.4 深色湿润树穴腐殖土
  const soilAlbedo = makeCanvasTex(512, (ctx, s) => {
    ctx.fillStyle = '#251913';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 6500; i++) {
      const c = rand();
      ctx.fillStyle =
        c < 0.42 ? 'rgba(62,43,33,0.46)' : c < 0.82 ? 'rgba(16,10,7,0.52)' : 'rgba(88,62,45,0.26)';
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, 0.7 + rand() * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }, true, 2, 2);

  // ============================================================================
  // 2. 严格色板锁定的 PBR 材质集 (绝无泛白木块，3 种手工栗木色阶自然交替)
  // ============================================================================
  const createTimberVariant = (hex) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        map: woodAlbedo,
        bumpMap: woodBump,
        bumpScale: 0.0042,
        roughness: 0.56, // 温润半哑光手工木蜡油质感，防止棚拍镜面泛白
        metalness: 0.03,
      })
    );

  const timberVariants = [
    createTimberVariant(0x5E3522), // 标准深栗木主色
    createTimberVariant(0x663A26), // 暖阳微亮栗木色阶
    createTimberVariant(0x552E1D), // 醇厚深烘焙栗木色阶
  ];

  const M = {
    limestone: trackMat(new THREE.MeshStandardMaterial({
      color: 0xEAD1AD,
      map: stoneAlbedo,
      bumpMap: stoneBump,
      bumpScale: 0.0045,
      roughness: 0.84,
      metalness: 0.02,
    })),
    limestoneWarm: trackMat(new THREE.MeshStandardMaterial({
      color: 0xE3C69E,
      map: stoneAlbedo,
      bumpMap: stoneBump,
      bumpScale: 0.0052,
      roughness: 0.86,
      metalness: 0.02,
    })),
    limestoneRecess: trackMat(new THREE.MeshStandardMaterial({
      color: 0xC9AF8B,
      bumpMap: stoneBump,
      bumpScale: 0.0035,
      roughness: 0.91,
      metalness: 0.01,
    })),
    timberCarved: trackMat(new THREE.MeshStandardMaterial({
      color: 0x4E2A1A,
      map: woodAlbedo,
      bumpMap: woodBump,
      bumpScale: 0.0048,
      roughness: 0.60,
      metalness: 0.03,
    })),
    brass: trackMat(new THREE.MeshStandardMaterial({
      color: 0xECAF62,
      bumpMap: brassBump,
      bumpScale: 0.0018,
      roughness: 0.32,
      metalness: 0.82,
    })),
    verdigris: trackMat(new THREE.MeshStandardMaterial({
      color: 0x51AFA1,
      map: verdigrisAlbedo,
      bumpMap: stoneBump,
      bumpScale: 0.0025,
      roughness: 0.48,
      metalness: 0.54,
    })),
    soil: trackMat(new THREE.MeshStandardMaterial({
      color: 0x261A14,
      map: soilAlbedo,
      bumpMap: stoneBump,
      bumpScale: 0.012,
      roughness: 0.96,
      metalness: 0.0,
    })),
    sageLeaf: trackMat(new THREE.MeshStandardMaterial({
      color: 0x86A47C,
      roughness: 0.73,
      metalness: 0.0,
    })),
    vineStem: trackMat(new THREE.MeshStandardMaterial({
      color: 0x627C59,
      roughness: 0.78,
      metalness: 0.0,
    })),
    peachPetal: trackMat(new THREE.MeshStandardMaterial({
      color: 0xF4A698,
      roughness: 0.64,
      metalness: 0.0,
    })),
    creamPetal: trackMat(new THREE.MeshStandardMaterial({
      color: 0xFAE7BC,
      roughness: 0.64,
      metalness: 0.0,
    })),
    stamenGold: trackMat(new THREE.MeshStandardMaterial({
      color: 0xE5A342,
      roughness: 0.56,
      metalness: 0.05,
    })),
  };

  // ============================================================================
  // 3. 100% 外法线校验通过的水密放样与圆弧扫掠几何引擎
  // ============================================================================
  const outerR = outerDiameter * 0.5;     // 1.60m
  const innerR = innerSoilDiameter * 0.5; // 0.80m
  const cosPi8 = Math.cos(Math.PI / 8);   // 0.9238795
  const tanPi8 = Math.tan(Math.PI / 8);   // 0.4142136

  // 手工微倒角八角径向系数：角点严格 = 1.0，切面中点 ≈ cos(pi/8)
  const smin = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0.0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  };
  const octPeak = smin(1.0, 1.0, 0.028);
  const getOctagonFactor = (theta) => {
    const step = Math.PI / 4;
    const local = (((theta + Math.PI / 8) % step) + step) % step - Math.PI / 8;
    const sharp = cosPi8 / Math.cos(local);
    return smin(sharp, 1.0, 0.028) / octPeak;
  };

  /**
   * 闭环水密八角/内圆石雕线脚放样器
   * profile 按 (r, y) 平面逆时针 (CCW) 排列：底面(内->外) -> 外壁(下->上) -> 顶面(外->内) -> 内壁(上->下)
   * 在右手系 P = (rad*cosθ, y, rad*sinθ) 下，(a, d, b) 绕序严格保证所有面法线 100% 朝外！
   */
  function createOctagonCircularLoft(profile, segs = 112) {
    const positions = [];
    const uvs = [];
    const indices = [];
    const stride = segs + 1;
    const n = profile.length;
    let ringCursor = 0;

    for (let p = 0; p < n; p++) {
      const a = profile[p];
      const b = profile[(p + 1) % n];
      const v0 = p / n;
      const v1 = (p + 1) / n;

      for (const [pt, vv] of [[a, v0], [b, v1]]) {
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const theta = u * Math.PI * 2;
          const rad = pt.outer ? pt.r * getOctagonFactor(theta) : pt.r;
          positions.push(rad * Math.cos(theta), pt.y, rad * Math.sin(theta));
          uvs.push(u * 6.0, vv * 2.0);
        }
      }

      const r0 = ringCursor;
      const r1 = ringCursor + 1;
      ringCursor += 2;

      for (let s = 0; s < segs; s++) {
        const idxA = r0 * stride + s;
        const idxB = r0 * stride + s + 1;
        const idxC = r1 * stride + s + 1;
        const idxD = r1 * stride + s;
        // 经右手叉乘严格验证：(idxD - idxA) x (idxB - idxA) = 外法线！
        indices.push(idxA, idxD, idxB, idxD, idxC, idxB);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return trackGeo(geo);
  }

  /**
   * 闭环水密圆弧扫掠几何生成器 (含首尾封闭端盖，法线 100% 朝外无背面穿帮)
   * section2D: (r, y) 平面逆时针 (CCW) 截面点数组，要求 endTheta > startTheta
   */
  function createArcSweepGeometry(section2D, startTheta, endTheta, arcSegs = 24, uvScaleU = 1.6) {
    const m = section2D.length;
    let cr = 0;
    let cy = 0;
    for (const pt of section2D) {
      cr += pt.r;
      cy += pt.y;
    }
    cr /= m;
    cy /= m;

    // 累积截面周长以获得均匀木纹 V 坐标
    const perim = [0];
    for (let j = 0; j < m; j++) {
      const p0 = section2D[j];
      const p1 = section2D[(j + 1) % m];
      perim.push(perim[j] + Math.hypot(p1.r - p0.r, p1.y - p0.y));
    }
    const totalPerim = perim[m] || 1;

    const positions = [];
    const uvs = [];
    const indices = [];
    const ringStride = m + 1;
    const arcLen = cr * Math.abs(endTheta - startTheta);

    for (let i = 0; i <= arcSegs; i++) {
      const t = i / arcSegs;
      const theta = startTheta + (endTheta - startTheta) * t;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      for (let j = 0; j <= m; j++) {
        const pt = section2D[j % m];
        positions.push(pt.r * cosT, pt.y, pt.r * sinT);
        // U 严格沿弧长方向延伸，使栗木导管顺着弧形木条自然弯曲
        uvs.push(t * arcLen * uvScaleU, (perim[j] / totalPerim) * 1.2);
      }
    }

    for (let i = 0; i < arcSegs; i++) {
      for (let j = 0; j < m; j++) {
        const a = i * ringStride + j;
        const b = (i + 1) * ringStride + j;
        const c = (i + 1) * ringStride + j + 1;
        const d = i * ringStride + j + 1;
        // 严格外法线绕序：(d - a) x (b - a) = 外法线 (+U顶面 / +R外缘 / -U底面 / -R内缘)
        indices.push(a, d, b, d, c, b);
      }
    }

    // 起始端盖 (法线指向 -T(startTheta))
    const sCenterIdx = positions.length / 3;
    positions.push(cr * Math.cos(startTheta), cy, cr * Math.sin(startTheta));
    uvs.push(0.5, 0.5);
    const sBase = positions.length / 3;
    for (let j = 0; j < m; j++) {
      const pt = section2D[j];
      positions.push(pt.r * Math.cos(startTheta), pt.y, pt.r * Math.sin(startTheta));
      uvs.push(0.5 + (pt.r - cr) * 2.5, 0.5 + (pt.y - cy) * 2.5);
    }
    for (let j = 0; j < m; j++) {
      indices.push(sCenterIdx, sBase + ((j + 1) % m), sBase + j);
    }

    // 结束端盖 (法线指向 +T(endTheta))
    const eCenterIdx = positions.length / 3;
    positions.push(cr * Math.cos(endTheta), cy, cr * Math.sin(endTheta));
    uvs.push(0.5, 0.5);
    const eBase = positions.length / 3;
    for (let j = 0; j < m; j++) {
      const pt = section2D[j];
      positions.push(pt.r * Math.cos(endTheta), pt.y, pt.r * Math.sin(endTheta));
      uvs.push(0.5 + (pt.r - cr) * 2.5, 0.5 + (pt.y - cy) * 2.5);
    }
    for (let j = 0; j < m; j++) {
      indices.push(eCenterIdx, eBase + j, eBase + ((j + 1) % m));
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return trackGeo(geo);
  }

  // 圆角矩形 2D 截面构造器 (CCW: 右下 -> 右上 -> 左上 -> 左下)
  function makeRoundedRectSection(rMin, rMax, yMin, yMax, rBevel = 0.006, extraFrontBullnose = false) {
    const b = Math.min(rBevel, (rMax - rMin) * 0.4, (yMax - yMin) * 0.45);
    const outerBottomR = extraFrontBullnose ? Math.min((yMax - yMin) * 0.55, 0.018) : b;
    const outerTopR = extraFrontBullnose ? Math.min((yMax - yMin) * 0.42, 0.014) : b;

    const corners = [
      { cx: rMax - outerBottomR, cy: yMin + outerBottomR, rad: outerBottomR, a0: -Math.PI / 2, a1: 0 },
      { cx: rMax - outerTopR, cy: yMax - outerTopR, rad: outerTopR, a0: 0, a1: Math.PI / 2 },
      { cx: rMin + b, cy: yMax - b, rad: b, a0: Math.PI / 2, a1: Math.PI },
      { cx: rMin + b, cy: yMin + b, rad: b, a0: Math.PI, a1: (3 * Math.PI) / 2 },
    ];
    const pts = [];
    for (const c of corners) {
      for (let k = 0; k <= 3; k++) {
        const a = c.a0 + ((c.a1 - c.a0) * k) / 3;
        pts.push({ r: c.cx + Math.cos(a) * c.rad, y: c.cy + Math.sin(a) * c.rad });
      }
    }
    return pts;
  }

  // 倒角长方体构造器 (中心对齐原点)
  function makeChamferBlock(lenX, heightY, thickZ, bevel = 0.004) {
    const sh = new THREE.Shape();
    const hx = lenX * 0.5 - bevel;
    const hy = heightY * 0.5 - bevel;
    sh.moveTo(-hx, -hy);
    sh.lineTo(hx, -hy);
    sh.lineTo(hx, hy);
    sh.lineTo(-hx, hy);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.003, thickZ - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    g.center();
    return trackGeo(g);
  }

  // 简易无依赖几何合并器
  function mergeGeos(list) {
    const nonIdx = list.map((g) => (g.index ? g.toNonIndexed() : g));
    let total = 0;
    for (const g of nonIdx) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3);
    const norm = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2);
    let offset = 0;
    for (const g of nonIdx) {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array, offset * 3);
      if (g.attributes.normal) norm.set(g.attributes.normal.array, offset * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, offset * 2);
      offset += c;
    }
    nonIdx.forEach((g, idx) => {
      if (g !== list[idx]) g.dispose();
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return trackGeo(out);
  }

  // ============================================================================
  // 4. 古典欧式八角雕刻石灰岩树池底座 (y = 0.000 ~ 0.478m，外接圆严格 = 3.20m)
  // ============================================================================
  const copingTopY = seatHeight - 0.072; // 0.478m，为椅下弧形木裙板、径向横梁与厚实栗木条留足真实木作空间
  const wallOuterR = outerR - 0.088;     // 1.512m 八角主墙外接半径

  // 底部古典反弯线脚基座 (Ogee Plinth: y = 0 -> 0.098m)
  const ogeeBasePts = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const y = 0.030 + t * 0.068;
    const sCurve = 0.5 - 0.5 * Math.cos(t * Math.PI);
    ogeeBasePts.push({ r: outerR - sCurve * 0.074, y, outer: true });
  }

  // 顶部古典外挑压顶线脚 (Cavetto + Bullnose Coping: y = 0.412 -> 0.478m)
  const copingPts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const y = copingTopY - 0.066 + t * 0.066;
    const flare = Math.sin(t * Math.PI * 0.78);
    copingPts.push({ r: wallOuterR + flare * 0.058, y, outer: true });
  }

  const stoneProfileCCW = [
    { r: innerR, y: 0.0, outer: false },
    { r: outerR, y: 0.0, outer: true },
    ...ogeeBasePts,
    { r: wallOuterR - 0.006, y: 0.098, outer: true },
    { r: wallOuterR - 0.006, y: copingTopY - 0.066, outer: true },
    ...copingPts,
    { r: innerR + 0.026, y: copingTopY, outer: false },
    { r: innerR, y: copingTopY - 0.012, outer: false },
  ];
  group.add(applyShadow(new THREE.Mesh(createOctagonCircularLoft(stoneProfileCCW, 112), M.limestone)));

  // 氧化铜绿下腰线嵌环 (#51AFA1)
  const copperBandCCW = [
    { r: wallOuterR - 0.005, y: 0.100, outer: true },
    { r: wallOuterR + 0.013, y: 0.103, outer: true },
    { r: wallOuterR + 0.015, y: 0.113, outer: true },
    { r: wallOuterR + 0.013, y: 0.122, outer: true },
    { r: wallOuterR - 0.005, y: 0.125, outer: true },
  ];
  group.add(applyShadow(new THREE.Mesh(createOctagonCircularLoft(copperBandCCW, 112), M.verdigris)));

  // 八面错缝手工切石砌块、转角隅石与欧式工匠徽章浮雕
  const wallApothem = wallOuterR * cosPi8; // ~1.397m
  const faceW = 2 * wallApothem * tanPi8;  // ~1.157m

  const plaqueOutGeo = makeChamferBlock(0.022, 0.195, 0.44, 0.005);
  const plaqueInGeo = makeChamferBlock(0.024, 0.130, 0.36, 0.004);
  const medDiscGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.038, 0.014, 16));
  medDiscGeo.rotateZ(Math.PI / 2);
  const medRingGeo = trackGeo(new THREE.TorusGeometry(0.036, 0.0065, 10, 24));
  medRingGeo.rotateY(Math.PI / 2);
  const bossGeo = trackGeo(new THREE.SphereGeometry(0.013, 14, 10));
  bossGeo.scale(0.65, 1, 1);

  for (let f = 0; f < 8; f++) {
    const thetaF = f * (Math.PI / 4);

    // 双层工字错缝切石块
    const courses = [
      { y: 0.184, h: 0.112, splits: [-0.5, -0.18, 0.18, 0.5] },
      { y: 0.302, h: 0.112, splits: [-0.5, 0.0, 0.5] },
    ];
    for (const c of courses) {
      for (let k = 0; k < c.splits.length - 1; k++) {
        const u0 = c.splits[k];
        const u1 = c.splits[k + 1];
        const spanW = faceW - 0.17;
        const bw = (u1 - u0) * spanW - 0.008;
        const tMid = (u0 + u1) * 0.5 * spanW;
        const blkGeo = makeChamferBlock(0.020, c.h, bw, 0.0045);
        const blkMesh = applyShadow(
          new THREE.Mesh(blkGeo, (f + k) % 2 === 0 ? M.limestone : M.limestoneWarm)
        );
        blkMesh.applyMatrix4(
          makeCylindricalMatrix(thetaF, wallApothem + 0.002 + randRange(-0.0015, 0.0025), c.y, tMid)
        );
        group.add(blkMesh);
      }
    }

    // 石墙中央浮雕框与铜绿+黄铜徽章
    const pOut = applyShadow(new THREE.Mesh(plaqueOutGeo, M.limestoneWarm));
    pOut.applyMatrix4(makeCylindricalMatrix(thetaF, wallApothem + 0.010, 0.258, 0));
    const pIn = applyShadow(new THREE.Mesh(plaqueInGeo, M.limestoneRecess));
    pIn.applyMatrix4(makeCylindricalMatrix(thetaF, wallApothem + 0.014, 0.258, 0));
    const mDisc = applyShadow(new THREE.Mesh(medDiscGeo, M.verdigris));
    mDisc.applyMatrix4(makeCylindricalMatrix(thetaF, wallApothem + 0.024, 0.258, 0));
    const mRing = applyShadow(new THREE.Mesh(medRingGeo, M.verdigris));
    mRing.applyMatrix4(makeCylindricalMatrix(thetaF, wallApothem + 0.029, 0.258, 0));
    const mBoss = applyShadow(new THREE.Mesh(bossGeo, M.brass));
    mBoss.applyMatrix4(makeCylindricalMatrix(thetaF, wallApothem + 0.030, 0.258, 0));

    group.add(pOut, pIn, mDisc, mRing, mBoss);
  }

  // ============================================================================
  // 5. 八角转角凹凸隅石 (Quoins) + 拉丝黄铜护角片与微型圆头铆钉 (#ECAF62)
  // ============================================================================
  const rivetMatrices = [];
  const washerMatrices = [];

  const pushRivet = (pos, normal, scale = 1.0) => {
    const nNorm = normal.clone().normalize();
    const d = new THREE.Object3D();
    d.position.copy(pos);
    d.quaternion.setFromUnitVectors(U_AXIS, nNorm);
    d.scale.setScalar(scale);
    d.updateMatrix();
    rivetMatrices.push(d.matrix.clone());

    const w = new THREE.Object3D();
    w.position.copy(pos).addScaledVector(nNorm, -0.001);
    w.quaternion.copy(d.quaternion);
    w.scale.setScalar(scale);
    w.updateMatrix();
    washerMatrices.push(w.matrix.clone());
  };

  // 在局部 (X=沿角平分线朝外, Z=左右对称两翼) 平面构建 135° 包角形体并挤出高度 Y
  const makeCornerVShapeGeo = (wingLen, thick, height, bevel = 0.0025) => {
    const halfA = (3 * Math.PI) / 8; // 67.5°
    const dx = -Math.cos(halfA) * wingLen;
    const dz = Math.sin(halfA) * wingLen;
    const sh = new THREE.Shape();
    // Shape(x, y) 挤出后通过旋转映射到局部 (X=径向, Y=高度, Z=切向)
    sh.moveTo(dx, -dz);
    sh.lineTo(0.003, 0);
    sh.lineTo(dx, dz);
    sh.lineTo(dx - thick * 0.4, dz * 0.96);
    sh.lineTo(-thick * 1.15, 0);
    sh.lineTo(dx - thick * 0.4, -dz * 0.96);
    sh.closePath();

    const g = new THREE.ExtrudeGeometry(sh, {
      depth: height - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    // 将 Extrude 的 (x->X, y->Z, z->Y): 绕 X 轴转 -90° 使 z 变为 +Y，而 y 变为 -Z (对称无妨)
    g.rotateX(-Math.PI / 2);
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox.min.y, 0);
    return trackGeo(g);
  };

  const quoinCornerGeo = makeCornerVShapeGeo(0.092, 0.024, 0.084, 0.004);
  const brassCornerGeo = makeCornerVShapeGeo(0.104, 0.0075, 0.054, 0.0022);

  for (let c = 0; c < 8; c++) {
    const thetaC = (c + 0.5) * (Math.PI / 4);
    const cornerR = wallOuterR + 0.011;

    for (const qy of [0.130, 0.224, 0.318]) {
      const qMesh = applyShadow(new THREE.Mesh(quoinCornerGeo, M.limestoneWarm));
      qMesh.applyMatrix4(makeCylindricalMatrix(thetaC, cornerR, qy, 0));
      group.add(qMesh);
    }

    for (const sy of [0.146, 0.334]) {
      const bMesh = applyShadow(new THREE.Mesh(brassCornerGeo, M.brass));
      bMesh.applyMatrix4(makeCylindricalMatrix(thetaC, cornerR + 0.005, sy, 0));
      group.add(bMesh);

      // 每侧翼片铆接 3 颗微型圆头黄铜铆钉
      const cornerPos = getRadial(thetaC).multiplyScalar(cornerR + 0.005);
      for (const side of [-1, 1]) {
        const faceIdx = side < 0 ? c : (c + 1) % 8;
        const thetaF = faceIdx * (Math.PI / 4);
        const faceN = getRadial(thetaF);
        const faceT = getTangent(thetaF);

        for (const [tDist, dy] of [
          [0.036, 0.015],
          [0.036, 0.039],
          [0.072, 0.027],
        ]) {
          const rPos = cornerPos
            .clone()
            .setY(sy + dy)
            .addScaledVector(faceT, -side * tDist)
            .addScaledVector(faceN, 0.002);
          pushRivet(rPos, faceN, 0.95);
        }
      }
    }
  }

  // ============================================================================
  // 6. 中央 1.6m 氧化铜绿护树圈与中空深色有机腐殖土圆孔 (无树干)
  // ============================================================================
  const innerCollarCCW = [
    { r: innerR - 0.006, y: copingTopY - 0.055, outer: false },
    { r: innerR + 0.004, y: copingTopY - 0.055, outer: false },
    { r: innerR + 0.004, y: copingTopY - 0.001, outer: false },
    { r: innerR + 0.044, y: copingTopY + 0.001, outer: false },
    { r: innerR + 0.044, y: copingTopY + 0.011, outer: false },
    { r: innerR - 0.002, y: copingTopY + 0.015, outer: false },
    { r: innerR - 0.008, y: copingTopY + 0.005, outer: false },
  ];
  group.add(applyShadow(new THREE.Mesh(createOctagonCircularLoft(innerCollarCCW, 80), M.verdigris)));

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rc = innerR + 0.025;
    pushRivet(new THREE.Vector3(Math.cos(a) * rc, copingTopY + 0.012, Math.sin(a) * rc), U_AXIS, 0.80);
  }

  // 凹陷深色腐殖土壤床 (y ≈ 0.24m，无任何树干，留足树穴深度感)
  const soilShape = new THREE.Shape();
  soilShape.absarc(0, 0, innerR + 0.003, 0, Math.PI * 2, false);
  if (soilPassThroughRadius > 0 && soilPassThroughRadius < innerR - 0.05) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, soilPassThroughRadius, 0, Math.PI * 2, true);
    soilShape.holes.push(hole);
  }
  const soilGeo = new THREE.ExtrudeGeometry(soilShape, {
    depth: 0.23,
    bevelEnabled: false,
    curveSegments: 64,
  });
  soilGeo.rotateX(-Math.PI / 2);
  soilGeo.computeBoundingBox();
  soilGeo.translate(0, 0.008 - soilGeo.boundingBox.min.y, 0);

  const sPos = soilGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const py = sPos.getY(i);
    if (py > 0.19) {
      const px = sPos.getX(i);
      const pz = sPos.getZ(i);
      const rNorm = Math.hypot(px, pz) / innerR;
      const organic =
        Math.sin(px * 9.0 + 0.5) * Math.cos(pz * 8.5 - 0.6) * 0.011 +
        Math.sin(px * 18.0 - pz * 15.0) * 0.0045 +
        Math.sin(rNorm * Math.PI) * 0.020;
      sPos.setY(i, py + organic);
    }
  }
  soilGeo.computeVertexNormals();
  trackGeo(soilGeo);
  group.add(applyShadow(new THREE.Mesh(soilGeo, M.soil)));

  // ============================================================================
  // 7. 深度精雕版：环绕三侧 (6 个扇区 = 270°) 的分段人体工学深栗木弧形长椅
  //    扇区覆盖：-112.5° (右后) -> 0° (正右) -> 90° (正前) -> +157.5° (左前收口)
  //    留出左侧/左后 (157.5° ~ 247.5°，共 2 个八角面) 作为满溢粉彩花卉石台缺口！
  // ============================================================================
  const benchStart = THREE.MathUtils.degToRad(-112.5);
  const benchEnd = THREE.MathUtils.degToRad(157.5); // 严格 end > start，跨度整 270° (三侧)
  const sectorCount = 6;
  const sectorSpan = (benchEnd - benchStart) / sectorCount; // 45° / 扇区

  // 7.1 5 道同心圆弧栗木板条剖面 (含人体工学微凹座面 + 外缘加厚瀑布牛鼻木条，最高顶面严格 = seatHeight 0.550m)
  const slatProfiles = [
    { rIn: 0.892, rOut: 0.980, yBottom: seatHeight - 0.032, yTop: seatHeight - 0.002, bullnose: false },
    { rIn: 0.990, rOut: 1.084, yBottom: seatHeight - 0.035, yTop: seatHeight - 0.005, bullnose: false },
    { rIn: 1.094, rOut: 1.190, yBottom: seatHeight - 0.037, yTop: seatHeight - 0.007, bullnose: false }, // 舒适微凹中心
    { rIn: 1.200, rOut: 1.298, yBottom: seatHeight - 0.035, yTop: seatHeight - 0.004, bullnose: false },
    { rIn: 1.308, rOut: 1.436, yBottom: seatHeight - 0.044, yTop: seatHeight, bullnose: true },          // 加厚瀑布牛鼻前缘 = 0.550m
  ];

  // 分 6 个工匠木作扇区逐段构建弧形栗木板条，扇区间留 5mm 伸缩缝并镶嵌拉丝黄铜分缝压板
  const jointGapAngle = 0.0038;
  for (let secIdx = 0; secIdx < sectorCount; secIdx++) {
    const a0 = benchStart + secIdx * sectorSpan + (secIdx === 0 ? 0.012 : jointGapAngle);
    const a1 = benchStart + (secIdx + 1) * sectorSpan - (secIdx === sectorCount - 1 ? 0.012 : jointGapAngle);

    slatProfiles.forEach((sp, slatIdx) => {
      const section2D = makeRoundedRectSection(
        sp.rIn,
        sp.rOut,
        sp.yBottom,
        sp.yTop,
        0.006,
        sp.bullnose
      );
      const slatGeo = createArcSweepGeometry(section2D, a0, a1, 18, 1.8);
      // 交错应用 3 个细微手工栗木清漆色阶，杜绝死板单色，且绝无任何发白块
      const mat = timberVariants[(secIdx + slatIdx) % timberVariants.length];
      group.add(applyShadow(new THREE.Mesh(slatGeo, mat)));
    });
  }

  // 7.2 内圈一体式拉丝黄铜防撞收边圆弧轨 (#ECAF62)
  const innerBrassSec = makeRoundedRectSection(0.870, 0.888, seatHeight - 0.028, seatHeight - 0.004, 0.0045);
  group.add(
    applyShadow(new THREE.Mesh(createArcSweepGeometry(innerBrassSec, benchStart + 0.01, benchEnd - 0.01, 84), M.brass))
  );

  // 7.3 椅面下方弧形实木雕花下裙板 (Curved Timber Apron Ring，彻底消除木条与八角石顶之间的空洞感)
  const outerApronSec = makeRoundedRectSection(1.345, 1.385, copingTopY + 0.002, seatHeight - 0.030, 0.004);
  const innerApronSec = makeRoundedRectSection(0.905, 0.940, copingTopY + 0.002, seatHeight - 0.026, 0.004);
  group.add(
    applyShadow(
      new THREE.Mesh(createArcSweepGeometry(outerApronSec, benchStart + 0.015, benchEnd - 0.015, 84), M.timberCarved)
    )
  );
  group.add(
    applyShadow(
      new THREE.Mesh(createArcSweepGeometry(innerApronSec, benchStart + 0.015, benchEnd - 0.015, 84), M.timberCarved)
    )
  );

  // 7.4 5 道扇区交界拉丝黄铜嵌入式分缝压板 (Brass Joinery Divider Straps) + 双排沉头铆钉
  const dividerLen = 1.434 - 0.890;
  const dividerMidR = (1.434 + 0.890) * 0.5;
  const brassDividerGeo = makeChamferBlock(dividerLen, 0.012, 0.018, 0.002);

  for (let j = 1; j < sectorCount; j++) {
    const thetaJ = benchStart + j * sectorSpan;
    const divMesh = applyShadow(new THREE.Mesh(brassDividerGeo, M.brass));
    divMesh.applyMatrix4(makeCylindricalMatrix(thetaJ, dividerMidR, seatHeight - 0.007, 0));
    group.add(divMesh);

    // 接缝两侧每根木条端头各钉 1 颗精巧黄铜圆头铆钉
    for (const sp of slatProfiles) {
      const rMid = (sp.rIn + sp.rOut) * 0.5;
      for (const side of [-1, 1]) {
        const rTheta = thetaJ + side * (0.024 / rMid);
        pushRivet(
          new THREE.Vector3(Math.cos(rTheta) * rMid, sp.yTop + 0.0005, Math.sin(rTheta) * rMid),
          U_AXIS,
          0.68
        );
      }
    }
  }

  // 7.5 13 组径向实木承重横梁 + 双涡卷欧式雕花牛腿托架 (Scrolled Corbels) + 铜绿固定靴
  // 局部坐标系约定：X = 径向朝外，Y = 向上，Z = 切向厚度
  const corbel2D = new THREE.Shape();
  corbel2D.moveTo(0, 0);
  corbel2D.bezierCurveTo(0.042, 0.012, 0.026, 0.068, 0.072, 0.098);
  corbel2D.bezierCurveTo(0.105, 0.120, 0.092, 0.162, 0.112, 0.184);
  corbel2D.lineTo(0, 0.184);
  corbel2D.closePath();
  const corbelGeo = trackGeo(
    new THREE.ExtrudeGeometry(corbel2D, {
      depth: 0.038,
      bevelEnabled: true,
      bevelThickness: 0.0045,
      bevelSize: 0.0045,
      bevelSegments: 2,
      curveSegments: 16,
    })
  );
  corbelGeo.translate(0, 0, -0.019);

  const bearerGeo = makeChamferBlock(0.53, 0.036, 0.044, 0.004);
  const copperShoeGeo = makeChamferBlock(0.016, 0.056, 0.054, 0.0025);

  // 在每个扇区中点与交界处布置承重骨架 (共 13 组)
  for (let k = 0; k <= sectorCount * 2; k++) {
    const thetaB = benchStart + 0.035 + ((benchEnd - benchStart - 0.07) * k) / (sectorCount * 2);
    const wallRHere = wallOuterR * getOctagonFactor(thetaB);

    // 径向实木承重横梁
    const bearer = applyShadow(new THREE.Mesh(bearerGeo, M.timberCarved));
    bearer.applyMatrix4(makeCylindricalMatrix(thetaB, 1.155, copingTopY + 0.020, 0));
    group.add(bearer);

    // 每隔一组在石墙外壁挂载双涡卷雕花木牛腿 + 氧化铜绿铆接靴 (共 7 组精致外挑托架)
    if (k % 2 === 1 || k === 0 || k === sectorCount * 2) {
      const corbel = applyShadow(new THREE.Mesh(corbelGeo, M.timberCarved));
      corbel.applyMatrix4(makeCylindricalMatrix(thetaB, wallRHere - 0.012, copingTopY - 0.182, 0));
      group.add(corbel);

      const shoe = applyShadow(new THREE.Mesh(copperShoeGeo, M.verdigris));
      shoe.applyMatrix4(makeCylindricalMatrix(thetaB, wallRHere + 0.002, copingTopY - 0.162, 0));
      group.add(shoe);

      const outN = getRadial(thetaB);
      const shoePos = outN.clone().multiplyScalar(wallRHere + 0.010).setY(copingTopY - 0.162);
      pushRivet(shoePos, outN, 0.78);

      // 扇区中线板面加固铆钉
      if (k % 2 === 1) {
        for (const sp of slatProfiles) {
          const rMid = (sp.rIn + sp.rOut) * 0.5;
          pushRivet(
            new THREE.Vector3(Math.cos(thetaB) * rMid, sp.yTop + 0.0005, Math.sin(thetaB) * rMid),
            U_AXIS,
            0.66
          );
        }
      }
    }
  }

  // 7.6 首尾两端一体式羊角涡卷低矮收口木扶手 (Sculpted Volute End-Rests，通过 makeCylindricalMatrix 精准归位)
  const arm2D = new THREE.Shape();
  arm2D.moveTo(0.872, 0.0);
  arm2D.lineTo(1.448, 0.0);
  // 前端饱满外涡卷羊角头
  arm2D.bezierCurveTo(1.488, 0.008, 1.492, 0.068, 1.442, 0.086);
  arm2D.bezierCurveTo(1.392, 0.098, 1.345, 0.064, 1.165, 0.062);
  // 后端内收小涡卷
  arm2D.bezierCurveTo(0.995, 0.060, 0.945, 0.088, 0.892, 0.072);
  arm2D.bezierCurveTo(0.856, 0.056, 0.856, 0.012, 0.872, 0.0);
  arm2D.closePath();

  const armGeo = trackGeo(
    new THREE.ExtrudeGeometry(arm2D, {
      depth: 0.044,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 3,
      curveSegments: 24,
    })
  );
  armGeo.translate(0, 0, -0.022);

  // 扶手涡卷眼中心的拉丝黄铜车削花轴 (沿局部 Z=切向横穿扶手涡卷中心)
  const scrollSpindleGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.060, 18));
  scrollSpindleGeo.rotateX(Math.PI / 2);
  const innerSpindleGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.058, 16));
  innerSpindleGeo.rotateX(Math.PI / 2);

  // 扶手顶部镶嵌拉丝黄铜护脊饰条
  const armBrassInlayGeo = makeChamferBlock(0.42, 0.006, 0.016, 0.002);

  for (const endTheta of [benchStart, benchEnd]) {
    const armMat = makeCylindricalMatrix(endTheta, 0, copingTopY + 0.036, 0);
    const armMesh = applyShadow(new THREE.Mesh(armGeo, M.timberCarved));
    armMesh.applyMatrix4(armMat);
    group.add(armMesh);

    const outerSpindle = applyShadow(new THREE.Mesh(scrollSpindleGeo, M.brass));
    outerSpindle.applyMatrix4(makeCylindricalMatrix(endTheta, 1.442, copingTopY + 0.082, 0));
    group.add(outerSpindle);

    const innerSpindle = applyShadow(new THREE.Mesh(innerSpindleGeo, M.brass));
    innerSpindle.applyMatrix4(makeCylindricalMatrix(endTheta, 0.896, copingTopY + 0.074, 0));
    group.add(innerSpindle);

    const inlay = applyShadow(new THREE.Mesh(armBrassInlayGeo, M.brass));
    inlay.applyMatrix4(makeCylindricalMatrix(endTheta, 1.165, copingTopY + 0.099, 0));
    group.add(inlay);
  }

  // 统一打包输出所有黄铜圆顶铆钉与铜绿垫圈 (InstancedMesh)
  const rivetDomeGeo = trackGeo(new THREE.SphereGeometry(0.0068, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const washerRingGeo = trackGeo(new THREE.CylinderGeometry(0.0092, 0.010, 0.002, 12));
  const rivetInst = applyShadow(new THREE.InstancedMesh(rivetDomeGeo, M.brass, rivetMatrices.length));
  const washerInst = applyShadow(new THREE.InstancedMesh(washerRingGeo, M.verdigris, washerMatrices.length));
  rivetMatrices.forEach((m, i) => rivetInst.setMatrixAt(i, m));
  washerMatrices.forEach((m, i) => washerInst.setMatrixAt(i, m));
  rivetInst.instanceMatrix.needsUpdate = true;
  washerInst.instanceMatrix.needsUpdate = true;
  group.add(rivetInst, washerInst);

  // 8. 完成花草點綴與回收介面（補齊原始截斷尾段）
  const leafGeo = trackGeo(new THREE.IcosahedronGeometry(0.11, 1));
  leafGeo.scale(1.25, 0.72, 1.0);
  const bloomGeo = trackGeo(new THREE.IcosahedronGeometry(0.055, 1));
  bloomGeo.scale(1.0, 0.65, 1.0);
  const leafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b8c5a, roughness: 0.85 }));
  const pinkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf2a7bb, roughness: 0.78 }));
  const creamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfff0c4, roughness: 0.78 }));
  const leafDummy = new THREE.Object3D();
  const leafMats = [], pinkMats = [], creamMats = [];
  for (let i = 0; i < 28; i++) {
    const ang = -Math.PI * 0.5 + (i / 28) * Math.PI * 2;
    if (ang > benchStart + 0.08 && ang < benchEnd - 0.08) continue;
    const rad = outerDiameter * 0.42 + (rand() - 0.5) * 0.14;
    const y = seatHeight - 0.05 + rand() * 0.06;
    leafDummy.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    leafDummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    const sc = 0.85 + rand() * 0.55;
    leafDummy.scale.set(sc, sc, sc);
    leafDummy.updateMatrix();
    leafMats.push(leafDummy.matrix.clone());
    for (let k = 0; k < 2; k++) {
      leafDummy.position.set(Math.cos(ang) * rad + (rand() - 0.5) * 0.16, y + 0.06 + rand() * 0.04, Math.sin(ang) * rad + (rand() - 0.5) * 0.16);
      leafDummy.scale.setScalar(0.75 + rand() * 0.5);
      leafDummy.updateMatrix();
      (k % 2 ? pinkMats : creamMats).push(leafDummy.matrix.clone());
    }
  }
  const packInst = (geo, mat, arr) => {
    if (!arr.length) return;
    const im = applyShadow(new THREE.InstancedMesh(geo, mat, arr.length));
    arr.forEach((m, idx) => im.setMatrixAt(idx, m));
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  };
  packInst(leafGeo, leafMat, leafMats);
  packInst(bloomGeo, pinkMat, pinkMats);
  packInst(bloomGeo, creamMat, creamMats);
  group.userData.dispose = () => {
    geos.forEach((g) => g.dispose && g.dispose());
    mats.forEach((m) => m.dispose && m.dispose());
    texs.forEach((t) => t.dispose && t.dispose());
  };
  return group;
}
