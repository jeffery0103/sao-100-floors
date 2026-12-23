import * as THREE from './lite-three.js';
import { RoundedBoxGeometry } from './rounded-box.js';

/**
 * 高精度重构修正版：中世纪欧洲工艺市集双轮木制手推货车
 * 风格锁定：SAO 第 43 层 × 吉卜力手绘感半写实 PBR 工艺美学
 * 物理尺寸：约 2.40m (长/Z) × 1.20m (宽/X) × 1.00m (高/Y)，精准平贴于 y = 0 平面
 *
 * @param {Object} [options]
 * @param {boolean} [options.useInstancing=true] - 微观铆钉与螺丝是否启用 InstancedMesh
 * @returns {THREE.Group} 根组件（含 userData.dispose() 显存清理接口）
 */
export function createArtisanHandcart(options = {}) {
  const { useInstancing = true } = options;

  const root = new THREE.Group();
  root.name = 'ArtisanCargoHandcart_HiRes';

  // 三层结构编组（Primary 主体轮廓 / Secondary 次级连接与镶边 / Tertiary 微观五金与装饰）
  const primaryRoot = new THREE.Group();
  primaryRoot.name = 'Primary_SilhouetteAndChassis';
  const secondaryRoot = new THREE.Group();
  secondaryRoot.name = 'Secondary_JoineryAndTrim';
  const tertiaryRoot = new THREE.Group();
  tertiaryRoot.name = 'Tertiary_MicroHardwareAndAccents';
  root.add(primaryRoot, secondaryRoot, tertiaryRoot);

  // 显存资源追踪器
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  const trackGeo = (geo) => {
    geo.computeVertexNormals();
    geometries.add(geo);
    return geo;
  };
  const trackMat = (mat) => {
    materials.add(mat);
    return mat;
  };
  const trackTex = (tex) => {
    textures.add(tex);
    return tex;
  };

  // ============================================================================
  // 1. OffscreenCanvas 程序化 PBR 三通道纹理引擎 (Albedo + Roughness + Bump + AO)
  // ============================================================================
  function createOffscreen(size = 512) {
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(size, size);
    }
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }

  function hash2D(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function drawEdgeVignetteAO(ctx, size, strength = 0.2) {
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.3,
      size * 0.5,
      size * 0.5,
      size * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(18,10,5,${strength})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  function buildPBRTextureSet(type, baseHex, detailHex, repeatX = 2, repeatY = 2) {
    const size = 512;
    const cMap = createOffscreen(size);
    const cRough = createOffscreen(size);
    const cBump = createOffscreen(size);

    const ctxM = cMap.getContext('2d');
    const ctxR = cRough.getContext('2d');
    const ctxB = cBump.getContext('2d');

    ctxM.fillStyle = baseHex;
    ctxM.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#9a9a9a';
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, size, size);

    if (type === 'wood') {
      for (let i = 0; i < 160; i++) {
        const y = (i / 160) * size;
        const wave = Math.sin(i * 0.45) * 8;
        const lw = 1 + (i % 3) * 1.1;

        ctxM.strokeStyle = detailHex;
        ctxM.globalAlpha = 0.14 + (i % 5) * 0.04;
        ctxM.lineWidth = lw;
        ctxM.beginPath();
        ctxM.moveTo(0, y);
        ctxM.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
        ctxM.stroke();

        ctxB.strokeStyle = i % 2 === 0 ? '#5c5c5c' : '#9c9c9c';
        ctxB.globalAlpha = 0.25;
        ctxB.lineWidth = lw;
        ctxB.beginPath();
        ctxB.moveTo(0, y);
        ctxB.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
        ctxB.stroke();

        ctxR.strokeStyle = i % 2 === 0 ? '#c8c8c8' : '#767676';
        ctxR.globalAlpha = 0.2;
        ctxR.beginPath();
        ctxR.moveTo(0, y);
        ctxR.lineTo(size, y);
        ctxR.stroke();
      }
      ctxM.globalAlpha = 0.22;
      ctxM.strokeStyle = detailHex;
      for (let r = 6; r < 28; r += 4) {
        ctxM.beginPath();
        ctxM.ellipse(size * 0.68, size * 0.42, r * 1.8, r * 0.75, 0.12, 0, Math.PI * 2);
        ctxM.stroke();
      }
      ctxM.globalAlpha = 1;
      drawEdgeVignetteAO(ctxM, size, 0.22);
    } else if (type === 'brushedMetal') {
      for (let i = 0; i < 320; i++) {
        const y = hash2D(i, 1.3) * size;
        const alpha = 0.06 + hash2D(i, 2.7) * 0.12;
        ctxM.strokeStyle = i % 2 === 0 ? '#fff3dc' : detailHex;
        ctxM.globalAlpha = alpha;
        ctxM.lineWidth = 1;
        ctxM.beginPath();
        ctxM.moveTo(0, y);
        ctxM.lineTo(size, y + (hash2D(i, 4.1) - 0.5) * 4);
        ctxM.stroke();

        ctxR.strokeStyle = i % 2 === 0 ? '#555555' : '#aeaeae';
        ctxR.globalAlpha = 0.22;
        ctxR.beginPath();
        ctxR.moveTo(0, y);
        ctxR.lineTo(size, y);
        ctxR.stroke();
      }
      for (let s = 0; s < 36; s++) {
        const sx = hash2D(s, 9.1) * size;
        const sy = hash2D(s, 3.4) * size;
        const ang = hash2D(s, 7.2) * Math.PI;
        const len = 18 + hash2D(s, 5.5) * 45;
        ctxB.strokeStyle = '#a8a8a8';
        ctxB.globalAlpha = 0.32;
        ctxB.lineWidth = 1.2;
        ctxB.beginPath();
        ctxB.moveTo(sx, sy);
        ctxB.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        ctxB.stroke();
      }
      ctxM.globalAlpha = 1;
      drawEdgeVignetteAO(ctxM, size, 0.16);
    } else if (type === 'patinaMetal') {
      for (let i = 0; i < 420; i++) {
        const cx = hash2D(i, 1.9) * size;
        const cy = hash2D(i, 8.3) * size;
        const rad = 4 + hash2D(i, 6.1) * 18;

        ctxM.fillStyle = i % 3 === 0 ? detailHex : baseHex;
        ctxM.globalAlpha = 0.14;
        ctxM.beginPath();
        ctxM.arc(cx, cy, rad, 0, Math.PI * 2);
        ctxM.fill();

        ctxR.fillStyle = i % 2 === 0 ? '#d2d2d2' : '#6e6e6e';
        ctxR.globalAlpha = 0.2;
        ctxR.beginPath();
        ctxR.arc(cx, cy, rad * 0.85, 0, Math.PI * 2);
        ctxR.fill();

        ctxB.fillStyle = i % 2 === 0 ? '#666666' : '#9a9a9a';
        ctxB.globalAlpha = 0.22;
        ctxB.beginPath();
        ctxB.arc(cx, cy, rad * 0.7, 0, Math.PI * 2);
        ctxB.fill();
      }
      ctxM.globalAlpha = 1;
      drawEdgeVignetteAO(ctxM, size, 0.22);
    } else if (type === 'weave') {
      const cells = 32;
      const step = size / cells;
      for (let gy = 0; gy < cells; gy++) {
        for (let gx = 0; gx < cells; gx++) {
          const even = (gx + gy) % 2 === 0;
          ctxM.fillStyle = even ? baseHex : detailHex;
          ctxM.globalAlpha = even ? 0.35 : 0.24;
          ctxM.fillRect(gx * step + 1, gy * step + 1, step - 2, step - 2);

          ctxB.fillStyle = even ? '#b8b8b8' : '#525252';
          ctxB.globalAlpha = 0.55;
          ctxB.fillRect(
            gx * step + (even ? 2 : 0),
            gy * step + (even ? 0 : 2),
            step - 3,
            step - 3
          );

          ctxR.fillStyle = even ? '#dcdcdc' : '#b0b0b0';
          ctxR.globalAlpha = 0.4;
          ctxR.fillRect(gx * step, gy * step, step, step);
        }
      }
      ctxM.globalAlpha = 1;
      drawEdgeVignetteAO(ctxM, size, 0.16);
    } else if (type === 'organic') {
      for (let i = 0; i < 500; i++) {
        const cx = hash2D(i, 2.2) * size;
        const cy = hash2D(i, 5.7) * size;
        const r = 2 + hash2D(i, 3.9) * 10;
        ctxM.fillStyle = i % 4 === 0 ? '#fff4e0' : detailHex;
        ctxM.globalAlpha = 0.12;
        ctxM.beginPath();
        ctxM.arc(cx, cy, r, 0, Math.PI * 2);
        ctxM.fill();

        ctxB.fillStyle = i % 2 === 0 ? '#646464' : '#9e9e9e';
        ctxB.globalAlpha = 0.24;
        ctxB.beginPath();
        ctxB.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
        ctxB.fill();
      }
      ctxM.globalAlpha = 1;
      drawEdgeVignetteAO(ctxM, size, 0.12);
    }

    const wrapConfig = (tex, isColor) => {
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.needsUpdate = true;
      return trackTex(tex);
    };

    return {
      map: wrapConfig(new THREE.CanvasTexture(cMap), true),
      roughnessMap: wrapConfig(new THREE.CanvasTexture(cRough), false),
      bumpMap: wrapConfig(new THREE.CanvasTexture(cBump), false),
    };
  }

  // ============================================================================
  // 2. 顶点级环境光遮蔽 (Vertex Colors AO) 烘焙工具
  // ============================================================================
  function bakeVertexAO(geo, aoEvaluator, minShade = 0.56) {
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    const bbox = geo.boundingBox;
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const spanY = Math.max(0.001, bbox.max.y - bbox.min.y);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = norm ? norm.getY(i) : 0;
      const normY = (y - bbox.min.y) / spanY;

      let shade = 0.82 + 0.18 * normY + (ny < 0 ? ny * 0.06 : 0);
      if (aoEvaluator) {
        shade *= aoEvaluator(x, y, z, normY);
      }
      shade = THREE.MathUtils.clamp(shade, minShade, 1.0);
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade * 0.99;
      colors[i * 3 + 2] = shade * 0.97;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return trackGeo(geo);
  }

  // ============================================================================
  // 3. MeshPhysicalMaterial 物理材质库 (严格锁定 Style Lock 色板)
  // ============================================================================
  const chestnutTex = buildPBRTextureSet('wood', '#5E3522', '#2E160B', 2, 1);
  const oakTex = buildPBRTextureSet('wood', '#7E4E30', '#462613', 2, 2);
  const ironTex = buildPBRTextureSet('patinaMetal', '#3B4246', '#1F2427', 2, 2);
  const verdigrisTex = buildPBRTextureSet('patinaMetal', '#51AFA1', '#2E6E64', 2, 2);
  const brassTex = buildPBRTextureSet('brushedMetal', '#ECAF62', '#9C6826', 2, 2);
  const linenTex = buildPBRTextureSet('weave', '#EAD1AD', '#CBB089', 4, 4);
  const burlapTex = buildPBRTextureSet('weave', '#C5A274', '#8E6C42', 5, 5);
  const wickerTex = buildPBRTextureSet('weave', '#B7844B', '#764E23', 4, 3);
  const crustTex = buildPBRTextureSet('organic', '#D98B3C', '#9E5618', 2, 2);
  const crumbTex = buildPBRTextureSet('organic', '#EAD1AD', '#CFAF82', 2, 2);
  const peachTex = buildPBRTextureSet('organic', '#F4A896', '#DF8572', 1, 1);
  const butterTex = buildPBRTextureSet('organic', '#F6E29C', '#DEC372', 1, 1);
  const sageTex = buildPBRTextureSet('organic', '#8FB397', '#6E9677', 1, 1);

  const mats = {
    chestnut: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...chestnutTex,
        bumpScale: 0.008,
        roughness: 0.68,
        metalness: 0.04,
        clearcoat: 0.28,
        clearcoatRoughness: 0.45,
        vertexColors: true,
      })
    ),
    oak: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...oakTex,
        bumpScale: 0.007,
        roughness: 0.64,
        metalness: 0.04,
        clearcoat: 0.32,
        clearcoatRoughness: 0.42,
        vertexColors: true,
      })
    ),
    wroughtIron: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...ironTex,
        bumpScale: 0.006,
        roughness: 0.48,
        metalness: 0.82,
        clearcoat: 0.12,
        clearcoatRoughness: 0.55,
        vertexColors: true,
      })
    ),
    verdigrisCopper: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...verdigrisTex,
        bumpScale: 0.006,
        roughness: 0.56,
        metalness: 0.52,
        clearcoat: 0.18,
        clearcoatRoughness: 0.5,
        vertexColors: true,
      })
    ),
    brushedBrass: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...brassTex,
        bumpScale: 0.004,
        roughness: 0.28,
        metalness: 0.88,
        clearcoat: 0.42,
        clearcoatRoughness: 0.22,
        vertexColors: true,
      })
    ),
    creamLinen: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...linenTex,
        bumpScale: 0.007,
        roughness: 0.88,
        metalness: 0.0,
        sheen: 0.55,
        sheenRoughness: 0.75,
        sheenColor: new THREE.Color('#FFF6E8'),
        vertexColors: true,
      })
    ),
    burlap: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...burlapTex,
        bumpScale: 0.011,
        roughness: 0.92,
        metalness: 0.0,
        sheen: 0.45,
        sheenRoughness: 0.85,
        sheenColor: new THREE.Color('#EAD1AD'),
        vertexColors: true,
      })
    ),
    wicker: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...wickerTex,
        bumpScale: 0.012,
        roughness: 0.78,
        metalness: 0.02,
        clearcoat: 0.15,
        clearcoatRoughness: 0.65,
        vertexColors: true,
      })
    ),
    breadCrust: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...crustTex,
        bumpScale: 0.006,
        roughness: 0.62,
        metalness: 0.0,
        clearcoat: 0.26,
        clearcoatRoughness: 0.52,
        vertexColors: true,
      })
    ),
    breadCrumb: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...crumbTex,
        bumpScale: 0.008,
        roughness: 0.92,
        metalness: 0.0,
        vertexColors: true,
      })
    ),
    floralPeach: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...peachTex,
        bumpScale: 0.003,
        roughness: 0.65,
        sheen: 0.65,
        sheenColor: new THREE.Color('#FFE8E2'),
        vertexColors: true,
      })
    ),
    floralButter: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...butterTex,
        bumpScale: 0.003,
        roughness: 0.65,
        sheen: 0.65,
        sheenColor: new THREE.Color('#FFFBE2'),
        vertexColors: true,
      })
    ),
    floralSage: trackMat(
      new THREE.MeshPhysicalMaterial({
        ...sageTex,
        bumpScale: 0.004,
        roughness: 0.68,
        clearcoat: 0.14,
        sheen: 0.35,
        sheenColor: new THREE.Color('#C8E4CE'),
        vertexColors: true,
      })
    ),
  };

  // ============================================================================
  // 4. 高级圆角与车削几何构造器
  // ============================================================================
  function createFilletedRingGeo(innerR, outerR, width, bevel = 0.004, radialSegs = 56) {
    const hw = width * 0.5;
    const b = Math.min(bevel, (outerR - innerR) * 0.35, hw * 0.35);
    const profile = [
      new THREE.Vector2(innerR + b, -hw),
      new THREE.Vector2(outerR - b, -hw),
      new THREE.Vector2(outerR, -hw + b),
      new THREE.Vector2(outerR, hw - b),
      new THREE.Vector2(outerR - b, hw),
      new THREE.Vector2(innerR + b, hw),
      new THREE.Vector2(innerR, hw - b),
      new THREE.Vector2(innerR, -hw + b),
      new THREE.Vector2(innerR + b, -hw),
    ];
    return bakeVertexAO(new THREE.LatheGeometry(profile, radialSegs));
  }

  function createTurnedPinGeo(rBottom, rTop, height, bevel = 0.004, radialSegs = 40) {
    const hh = height * 0.5;
    const b = Math.min(bevel, rBottom * 0.3, rTop * 0.3, hh * 0.25);
    const pts = [
      new THREE.Vector2(0, -hh),
      new THREE.Vector2(rBottom - b, -hh),
      new THREE.Vector2(rBottom, -hh + b),
      new THREE.Vector2(rTop, hh - b),
      new THREE.Vector2(rTop - b, hh),
      new THREE.Vector2(0, hh),
    ];
    return bakeVertexAO(new THREE.LatheGeometry(pts, radialSegs));
  }

  function createRoundedTimberGeo(w, h, d, radius = 0.007, segs = 5) {
    return bakeVertexAO(new RoundedBoxGeometry(w, h, d, segs, radius));
  }

  function makeMesh(geo, mat, name = '') {
    const mesh = new THREE.Mesh(geo, mat);
    if (name) mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // 微观紧固件矩阵收集器（支持按外法线矢量精准对齐朝向）
  const domeRivetMatrices = [];
  const slottedScrewMatrices = [];
  const xForm = new THREE.Object3D();
  const upAxis = new THREE.Vector3(0, 1, 0);

  function addRivet(x, y, z, rx = 0, ry = 0, rz = 0, scale = 1) {
    xForm.position.set(x, y, z);
    xForm.rotation.set(rx, ry, rz);
    xForm.scale.setScalar(scale);
    xForm.updateMatrix();
    domeRivetMatrices.push(xForm.matrix.clone());
  }

  function addRivetAlongNormal(posVec, normalVec, scale = 1) {
    xForm.position.copy(posVec);
    xForm.quaternion.setFromUnitVectors(upAxis, normalVec.clone().normalize());
    xForm.scale.setScalar(scale);
    xForm.updateMatrix();
    domeRivetMatrices.push(xForm.matrix.clone());
  }

  function addScrew(x, y, z, rx = 0, ry = 0, rz = 0, scale = 1) {
    xForm.position.set(x, y, z);
    xForm.rotation.set(rx, ry, rz);
    xForm.scale.setScalar(scale);
    xForm.updateMatrix();
    slottedScrewMatrices.push(xForm.matrix.clone());
  }

  // ============================================================================
  // 5. 物理基准常数 (总长 ~2.40m, 总宽 ~1.20m, 总高 ~1.00m, 平贴 y = 0)
  // ============================================================================
  const WHEEL_RADIUS = 0.44;
  const AXLE_Z = -0.16;
  const WHEEL_X = 0.526; // 含轮毂端盖与锁销环总宽精准约 ±0.60m (1.20m)
  const BED_Y = 0.55;

  // ============================================================================
  // 6. 双侧车削辐条橡木大轮
  // ============================================================================
  const tireGeo = createFilletedRingGeo(0.421, WHEEL_RADIUS, 0.054, 0.005, 64);
  tireGeo.rotateZ(Math.PI / 2);

  const felloeProfile = [
    new THREE.Vector2(0.362, -0.021),
    new THREE.Vector2(0.376, -0.025),
    new THREE.Vector2(0.422, -0.025),
    new THREE.Vector2(0.422, 0.025),
    new THREE.Vector2(0.376, 0.025),
    new THREE.Vector2(0.362, 0.021),
    new THREE.Vector2(0.358, 0.012),
    new THREE.Vector2(0.358, -0.012),
    new THREE.Vector2(0.362, -0.021),
  ];
  const felloeGeo = bakeVertexAO(new THREE.LatheGeometry(felloeProfile, 64), (x, y, z) => {
    const r = Math.hypot(y, z);
    return r < 0.37 ? 0.86 : 1.0;
  });
  felloeGeo.rotateZ(Math.PI / 2);

  const hubSpline = new THREE.SplineCurve([
    new THREE.Vector2(0.046, -0.068),
    new THREE.Vector2(0.064, -0.05),
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.064, 0.05),
    new THREE.Vector2(0.046, 0.068),
  ]);
  const hubPts = [
    new THREE.Vector2(0, -0.068),
    ...hubSpline.getPoints(20),
    new THREE.Vector2(0, 0.068),
  ];
  const hubGeo = bakeVertexAO(new THREE.LatheGeometry(hubPts, 48));
  hubGeo.rotateZ(Math.PI / 2);

  const spokeSpline = new THREE.SplineCurve([
    new THREE.Vector2(0.021, 0.052),
    new THREE.Vector2(0.025, 0.092),
    new THREE.Vector2(0.016, 0.145),
    new THREE.Vector2(0.02, 0.235),
    new THREE.Vector2(0.015, 0.335),
    new THREE.Vector2(0.019, 0.366),
  ]);
  const spokePts = [
    new THREE.Vector2(0, 0.052),
    ...spokeSpline.getPoints(22),
    new THREE.Vector2(0, 0.366),
  ];
  const spokeGeo = bakeVertexAO(new THREE.LatheGeometry(spokePts, 36), (x, y) =>
    y < 0.09 || y > 0.34 ? 0.84 : 1.0
  );

  const hubRingGeo = createFilletedRingGeo(0.063, 0.071, 0.017, 0.003, 48);
  hubRingGeo.rotateZ(Math.PI / 2);

  const endCapPts = [
    new THREE.Vector2(0, -0.016),
    new THREE.Vector2(0.046, -0.016),
    new THREE.Vector2(0.049, -0.005),
    new THREE.Vector2(0.04, 0.011),
    new THREE.Vector2(0.022, 0.019),
    new THREE.Vector2(0, 0.021),
  ];
  const endCapGeo = bakeVertexAO(new THREE.LatheGeometry(endCapPts, 40));

  [-1, 1].forEach((side) => {
    const wheelGroup = new THREE.Group();
    wheelGroup.name = side < 0 ? 'WheelAssembly_Left' : 'WheelAssembly_Right';
    wheelGroup.position.set(side * WHEEL_X, WHEEL_RADIUS, AXLE_Z);

    const wPrimary = new THREE.Group();
    wPrimary.name = 'Primary_WheelBody';
    const wSecondary = new THREE.Group();
    wSecondary.name = 'Secondary_WheelCollarAndTrim';
    const wTertiary = new THREE.Group();
    wTertiary.name = 'Tertiary_LinchpinAndFasteners';

    wPrimary.add(makeMesh(tireGeo, mats.wroughtIron, 'BeveledIronTire'));
    wPrimary.add(makeMesh(felloeGeo, mats.oak, 'ChamferedOakFelloe'));
    wPrimary.add(makeMesh(hubGeo, mats.chestnut, 'TurnedChestnutHub'));

    const SPOKES = 12;
    for (let i = 0; i < SPOKES; i++) {
      const ang = (i / SPOKES) * Math.PI * 2;
      const spoke = makeMesh(spokeGeo, mats.oak, `TurnedSpoke_${i}`);
      spoke.rotation.x = ang;
      wPrimary.add(spoke);

      const ry = WHEEL_RADIUS + Math.cos(ang) * 0.394;
      const rz = AXLE_Z + Math.sin(ang) * 0.394;
      addRivet(side * (WHEEL_X + 0.025), ry, rz, 0, 0, -side * (Math.PI / 2), 0.95);
      addScrew(side * (WHEEL_X - 0.025), ry, rz, 0, 0, side * (Math.PI / 2), 0.85);
    }

    [-0.043, 0.043].forEach((bx) => {
      const band = makeMesh(hubRingGeo, mats.brushedBrass, 'HubBrassCollar');
      band.position.x = bx;
      wSecondary.add(band);
    });

    const cap = makeMesh(endCapGeo, mats.verdigrisCopper, 'VerdigrisAxleCap');
    cap.position.x = side * 0.068;
    cap.rotation.z = -side * (Math.PI / 2);
    wSecondary.add(cap);

    const pinRingCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0.015, 0),
        new THREE.Vector3(side * 0.01, 0.0, 0.02),
        new THREE.Vector3(side * 0.014, -0.02, 0),
        new THREE.Vector3(side * 0.01, 0.0, -0.02),
      ],
      true
    );
    const pinRingGeo = bakeVertexAO(new THREE.TubeGeometry(pinRingCurve, 36, 0.0042, 16, true));
    const pinRing = makeMesh(pinRingGeo, mats.brushedBrass, 'AxleLinchpinRing');
    pinRing.position.x = side * 0.082;
    wTertiary.add(pinRing);

    wheelGroup.add(wPrimary, wSecondary, wTertiary);
    primaryRoot.add(wheelGroup);
  });

  // 主横轴与阶梯承重枕木
  const axleGeo = createRoundedTimberGeo(1.06, 0.06, 0.06, 0.014, 6);
  const axleMesh = makeMesh(axleGeo, mats.wroughtIron, 'ForgedMainAxle');
  axleMesh.position.set(0, WHEEL_RADIUS, AXLE_Z);
  primaryRoot.add(axleMesh);

  const bolsterShape = new THREE.Shape();
  bolsterShape.moveTo(-0.46, 0);
  bolsterShape.lineTo(0.46, 0);
  bolsterShape.lineTo(0.44, 0.035);
  bolsterShape.lineTo(0.39, 0.042);
  bolsterShape.lineTo(0.38, 0.068);
  bolsterShape.lineTo(-0.38, 0.068);
  bolsterShape.lineTo(-0.39, 0.042);
  bolsterShape.lineTo(-0.44, 0.035);
  bolsterShape.closePath();

  const bolsterGeo = bakeVertexAO(
    new THREE.ExtrudeGeometry(bolsterShape, {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 5,
      curveSegments: 32,
    })
  );
  bolsterGeo.center();
  const bolsterMesh = makeMesh(bolsterGeo, mats.chestnut, 'SteppedAxleBolster');
  bolsterMesh.position.set(0, WHEEL_RADIUS + 0.056, AXLE_Z);
  secondaryRoot.add(bolsterMesh);

  [-0.35, 0.35].forEach((ux) => {
    const uCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ux, WHEEL_RADIUS + 0.095, AXLE_Z - 0.042),
      new THREE.Vector3(ux, WHEEL_RADIUS - 0.036, AXLE_Z - 0.042),
      new THREE.Vector3(ux, WHEEL_RADIUS - 0.046, AXLE_Z),
      new THREE.Vector3(ux, WHEEL_RADIUS - 0.036, AXLE_Z + 0.042),
      new THREE.Vector3(ux, WHEEL_RADIUS + 0.095, AXLE_Z + 0.042),
    ]);
    const uGeo = bakeVertexAO(new THREE.TubeGeometry(uCurve, 40, 0.0065, 16, false));
    tertiaryRoot.add(makeMesh(uGeo, mats.wroughtIron, 'AxleUClamp'));
    addScrew(ux, WHEEL_RADIUS + 0.094, AXLE_Z - 0.042, 0, 0, 0, 1.1);
    addScrew(ux, WHEEL_RADIUS + 0.094, AXLE_Z + 0.042, 0, 0, 0, 1.1);
  });

  // ============================================================================
  // 7. 深栗木圆角格栅车斗、阶梯贴合式 L 型锻铁护角与后仓浮雕铭牌
  // ============================================================================
  const bedPrimary = new THREE.Group();
  bedPrimary.name = 'Primary_ChestnutBedFrame';
  const bedSecondary = new THREE.Group();
  bedSecondary.name = 'Secondary_MoldingAndVentPanels';
  const bedTertiary = new THREE.Group();
  bedTertiary.name = 'Tertiary_BracketsSeamStripsAndPlaque';
  primaryRoot.add(bedPrimary);
  secondaryRoot.add(bedSecondary);
  tertiaryRoot.add(bedTertiary);

  const stringerGeo = createRoundedTimberGeo(0.062, 0.064, 1.46, 0.01, 5);
  [-0.38, 0.38].forEach((sx) => {
    const s = makeMesh(stringerGeo, mats.chestnut, 'ChassisStringer');
    s.position.set(sx, 0.502, -0.34);
    bedPrimary.add(s);
  });

  const crossbeamGeo = createRoundedTimberGeo(0.95, 0.042, 0.064, 0.008, 5);
  [-0.98, -0.54, -0.16, 0.28].forEach((cz) => {
    const cb = makeMesh(crossbeamGeo, mats.chestnut, 'Crossbearer');
    cb.position.set(0, 0.526, cz);
    bedSecondary.add(cb);
  });

  const slatGeo = bakeVertexAO(
    new RoundedBoxGeometry(0.116, 0.026, 1.38, 5, 0.005),
    (x) => (Math.abs(x) > 0.048 ? 0.84 : 1.0)
  );
  const seamStripGeo = createRoundedTimberGeo(0.008, 0.018, 1.36, 0.003, 4);

  for (let i = 0; i < 7; i++) {
    const lx = (i - 3) * 0.132;
    const slat = makeMesh(slatGeo, mats.chestnut, `FloorSlat_${i}`);
    slat.position.set(lx, BED_Y + 0.002, -0.35);
    bedPrimary.add(slat);

    [-0.98, 0.28].forEach((sz) => {
      addScrew(lx, BED_Y + 0.0145, sz, 0, (i * 0.7) % Math.PI, 0, 0.85);
    });

    if (i < 6) {
      const strip = makeMesh(seamStripGeo, mats.wroughtIron, `FloorSeamStrip_${i}`);
      strip.position.set(lx + 0.066, BED_Y - 0.001, -0.35);
      bedTertiary.add(strip);
    }
  }

  const trimLongGeo = createRoundedTimberGeo(0.032, 0.038, 1.44, 0.008, 5);
  const trimShortGeo = createRoundedTimberGeo(0.96, 0.038, 0.032, 0.008, 5);
  [-0.465, 0.465].forEach((tx) => {
    const tl = makeMesh(trimLongGeo, mats.chestnut, 'BasePerimeterMoldingSide');
    tl.position.set(tx, BED_Y + 0.004, -0.35);
    bedSecondary.add(tl);
  });
  [-1.055, 0.355].forEach((tz) => {
    const ts = makeMesh(trimShortGeo, mats.chestnut, 'BasePerimeterMoldingEnd');
    ts.position.set(0, BED_Y + 0.004, tz);
    bedSecondary.add(ts);
  });

  // 6 根倒角立柱 + 车削黄铜宝珠柱头
  const postGeo = createRoundedTimberGeo(0.054, 0.33, 0.054, 0.01, 5);
  const finialSpline = new THREE.SplineCurve([
    new THREE.Vector2(0.028, 0.0),
    new THREE.Vector2(0.031, 0.008),
    new THREE.Vector2(0.018, 0.016),
    new THREE.Vector2(0.026, 0.034),
    new THREE.Vector2(0.01, 0.05),
  ]);
  const finialGeo = bakeVertexAO(
    new THREE.LatheGeometry(
      [new THREE.Vector2(0, 0), ...finialSpline.getPoints(18), new THREE.Vector2(0, 0.054)],
      40
    )
  );

  const postZList = [-1.015, -0.35, 0.315];
  [-0.445, 0.445].forEach((px) => {
    postZList.forEach((pz) => {
      const post = makeMesh(postGeo, mats.chestnut, 'CarvedCornerPost');
      post.position.set(px, BED_Y + 0.165, pz);
      bedPrimary.add(post);

      const finial = makeMesh(finialGeo, mats.brushedBrass, 'TurnedBrassFinial');
      finial.position.set(px, BED_Y + 0.328, pz);
      bedTertiary.add(finial);
    });
  });

  // 椭圆透气孔侧栏板
  function createVentilatedRailGeo(length, height, slotCount) {
    const hw = length * 0.5;
    const hh = height * 0.5;
    const r = 0.01;
    const shape = new THREE.Shape();
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

    const spacing = (length - 0.24) / slotCount;
    for (let i = 0; i < slotCount; i++) {
      const cx = -((slotCount - 1) * 0.5) * spacing + i * spacing;
      if (Math.abs(cx) < 0.14) continue;
      const hole = new THREE.Path();
      hole.absellipse(cx, 0, 0.042, 0.011, 0, Math.PI * 2, false, 0);
      shape.holes.push(hole);
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 4,
      curveSegments: 32,
    });
    geo.center();
    return bakeVertexAO(geo);
  }

  const sideVentRailGeo = createVentilatedRailGeo(1.38, 0.068, 6);
  sideVentRailGeo.rotateY(Math.PI / 2);

  const sideUpperRailGeo = createRoundedTimberGeo(0.028, 0.062, 1.4, 0.008, 5);

  // 氧化铜绿浮雕铭牌（修复：置于后立柱 Z=-1.015 与中立柱 Z=-0.35 正中央 Z=-0.6825，彻底消除与中立柱穿模）
  const plaqueBaseShape = new THREE.Shape();
  plaqueBaseShape.moveTo(-0.11, -0.024);
  plaqueBaseShape.lineTo(0.11, -0.024);
  plaqueBaseShape.quadraticCurveTo(0.128, 0, 0.11, 0.024);
  plaqueBaseShape.lineTo(-0.11, 0.024);
  plaqueBaseShape.quadraticCurveTo(-0.128, 0, -0.11, -0.024);

  const plaqueGeo = bakeVertexAO(
    new THREE.ExtrudeGeometry(plaqueBaseShape, {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 4,
      curveSegments: 32,
    })
  );
  plaqueGeo.center();
  plaqueGeo.rotateY(Math.PI / 2);

  const crestRingGeo = createFilletedRingGeo(0.011, 0.018, 0.005, 0.0015, 36);
  crestRingGeo.rotateZ(Math.PI / 2);

  const PLAQUE_Z = -0.6825; // 后仓净空段中心，避开中立柱与大车轮遮挡
  [-0.445, 0.445].forEach((sx) => {
    const lowerRail = makeMesh(sideVentRailGeo, mats.chestnut, 'VentilatedLowerRail');
    lowerRail.position.set(sx, BED_Y + 0.105, -0.35);
    bedSecondary.add(lowerRail);

    const upperRail = makeMesh(sideUpperRailGeo, mats.chestnut, 'CarvedUpperRail');
    upperRail.position.set(sx, BED_Y + 0.238, -0.35);
    bedPrimary.add(upperRail);

    const signX = Math.sign(sx);
    const outX = sx + signX * 0.018;
    const plaque = makeMesh(plaqueGeo, mats.verdigrisCopper, 'GuildVerdigrisPlaque');
    plaque.position.set(outX, BED_Y + 0.238, PLAQUE_Z);
    bedTertiary.add(plaque);

    const emblem = makeMesh(crestRingGeo, mats.brushedBrass, 'GuildCrestMedallion');
    emblem.position.set(outX + signX * 0.005, BED_Y + 0.238, PLAQUE_Z);
    bedTertiary.add(emblem);

    [-0.095, 0.095].forEach((dz) => {
      addRivet(
        outX + signX * 0.005,
        BED_Y + 0.238,
        PLAQUE_Z + dz,
        0,
        0,
        -signX * (Math.PI / 2),
        0.92
      );
    });
  });

  // 前后圆角护栏板
  const endVentRailGeo = createVentilatedRailGeo(0.88, 0.068, 4);
  const endUpperRailGeo = createRoundedTimberGeo(0.9, 0.062, 0.028, 0.008, 5);

  [-1.015, 0.315].forEach((ez) => {
    const el = makeMesh(endVentRailGeo, mats.chestnut, 'EndVentilatedRail');
    el.position.set(0, BED_Y + 0.105, ez);
    bedSecondary.add(el);

    const eu = makeMesh(endUpperRailGeo, mats.chestnut, 'EndUpperRail');
    eu.position.set(0, BED_Y + 0.238, ez);
    bedPrimary.add(eu);
  });

  // 【核心修复 1】定制阶梯折弯式 L 型锻铁护角：前段包覆 5.4cm 立柱，后段内折 1.3cm 紧贴栏板，杜绝悬空外翻
  const steppedLShape = new THREE.Shape();
  steppedLShape.moveTo(-0.0065, -0.0065);
  steppedLShape.lineTo(0.055, -0.0065);
  steppedLShape.quadraticCurveTo(0.059, -0.0065, 0.063, 0.0065);
  steppedLShape.lineTo(0.136, 0.0065);
  steppedLShape.quadraticCurveTo(0.141, 0.011, 0.136, 0.0155);
  steppedLShape.lineTo(0.0565, 0.0155);
  steppedLShape.lineTo(0.0525, 0.0025);
  steppedLShape.lineTo(0.0025, 0.0025);
  steppedLShape.lineTo(0.0025, 0.0525);
  steppedLShape.lineTo(0.0155, 0.0565);
  steppedLShape.lineTo(0.0155, 0.136);
  steppedLShape.quadraticCurveTo(0.011, 0.141, 0.0065, 0.136);
  steppedLShape.lineTo(0.0065, 0.063);
  steppedLShape.quadraticCurveTo(-0.0065, 0.059, -0.0065, 0.055);
  steppedLShape.closePath();

  const rawBracketGeo = new THREE.ExtrudeGeometry(steppedLShape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 4,
    curveSegments: 32,
  });
  // 先在挤出方向居中，再绕 X 轴旋转 +90°，确保高度在局部 Y=0 上下严格对称，局部 (+X, +Z) 精准指向车内象限
  rawBracketGeo.translate(0, 0, -0.019);
  rawBracketGeo.rotateX(Math.PI / 2);
  const cornerBracketGeo = bakeVertexAO(rawBracketGeo);

  const yAxis = new THREE.Vector3(0, 1, 0);
  [
    { x: -0.472, z: -1.042, ry: 0 },            // 左后角：车内为 (+X, +Z)
    { x: -0.472, z: 0.342, ry: Math.PI / 2 },   // 左前角：车内为 (+X, -Z)
    { x: 0.472, z: 0.342, ry: Math.PI },        // 右前角：车内为 (-X, -Z)
    { x: 0.472, z: -1.042, ry: -Math.PI / 2 },  // 右后角：车内为 (-X, +Z)
  ].forEach((cfg) => {
    [0.105, 0.238].forEach((by) => {
      const brk = makeMesh(cornerBracketGeo, mats.wroughtIron, 'ForgedLCornerBracket');
      brk.position.set(cfg.x, BED_Y + by, cfg.z);
      brk.rotation.y = cfg.ry;
      bedTertiary.add(brk);

      // 计算两臂栏板段外表面铆钉的世界坐标与外法线，确保球头铆钉 100% 朝外贴合铁片
      const origin = new THREE.Vector3(cfg.x, BED_Y + by, cfg.z);
      const pArm1 = new THREE.Vector3(0.104, 0, 0.004).applyAxisAngle(yAxis, cfg.ry).add(origin);
      const nArm1 = new THREE.Vector3(0, 0, -1).applyAxisAngle(yAxis, cfg.ry);
      addRivetAlongNormal(pArm1, nArm1, 0.92);

      const pArm2 = new THREE.Vector3(0.004, 0, 0.104).applyAxisAngle(yAxis, cfg.ry).add(origin);
      const nArm2 = new THREE.Vector3(-1, 0, 0).applyAxisAngle(yAxis, cfg.ry);
      addRivetAlongNormal(pArm2, nArm2, 0.92);
    });
  });

  // ============================================================================
  // 8. 流线型双拉杆、关节耳座、接地车削支腿与 S 型卷草锻铁斜撑
  // ============================================================================
  const shaftPrimary = new THREE.Group();
  shaftPrimary.name = 'Primary_StreamlinedPullingShafts';
  const shaftSecondary = new THREE.Group();
  shaftSecondary.name = 'Secondary_ClevisJointsAndScrollBraces';
  const shaftTertiary = new THREE.Group();
  shaftTertiary.name = 'Tertiary_GripWrapsAndFerrules';
  primaryRoot.add(shaftPrimary);
  secondaryRoot.add(shaftSecondary);
  tertiaryRoot.add(shaftTertiary);

  [-1, 1].forEach((side) => {
    const shaftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.38, 0.502, 0.25),
      new THREE.Vector3(side * 0.372, 0.512, 0.66),
      new THREE.Vector3(side * 0.342, 0.542, 1.06),
      new THREE.Vector3(side * 0.318, 0.556, 1.33),
    ]);
    const shaftGeo = bakeVertexAO(new THREE.TubeGeometry(shaftCurve, 48, 0.026, 32, false));
    shaftPrimary.add(makeMesh(shaftGeo, mats.chestnut, 'CurvedPullingShaft'));

    const wrapPts = [];
    const turns = 7;
    for (let i = 0; i <= turns * 12; i++) {
      const u = i / (turns * 12);
      const basePt = shaftCurve.getPointAt(0.76 + u * 0.19);
      const ang = u * turns * Math.PI * 2;
      wrapPts.push(
        new THREE.Vector3(
          basePt.x + Math.cos(ang) * 0.0285,
          basePt.y + Math.sin(ang) * 0.0285,
          basePt.z
        )
      );
    }
    const wrapCurve = new THREE.CatmullRomCurve3(wrapPts);
    const wrapGeo = bakeVertexAO(new THREE.TubeGeometry(wrapCurve, 64, 0.0042, 12, false));
    shaftTertiary.add(makeMesh(wrapGeo, mats.creamLinen, 'SpiralLinenGripWrap'));

    const ferrulePts = [
      new THREE.Vector2(0.027, -0.025),
      new THREE.Vector2(0.029, -0.015),
      new THREE.Vector2(0.026, 0.012),
      new THREE.Vector2(0.018, 0.024),
      new THREE.Vector2(0, 0.028),
    ];
    const ferruleGeo = bakeVertexAO(new THREE.LatheGeometry(ferrulePts, 36));
    ferruleGeo.rotateX(Math.PI / 2);
    const ferrule = makeMesh(ferruleGeo, mats.brushedBrass, 'ShaftTipBrassFerrule');
    ferrule.position.set(side * 0.318, 0.556, 1.328);
    shaftTertiary.add(ferrule);

    const clevisPos = new THREE.Vector3(side * 0.373, 0.506, 0.62);
    const clevisGeo = createRoundedTimberGeo(0.072, 0.074, 0.082, 0.012, 5);
    const clevis = makeMesh(clevisGeo, mats.verdigrisCopper, 'VerdigrisClevisHinge');
    clevis.position.copy(clevisPos);
    shaftSecondary.add(clevis);
    addScrew(
      clevisPos.x + side * 0.036,
      clevisPos.y - 0.012,
      clevisPos.z,
      0,
      0,
      -side * (Math.PI / 2),
      1.15
    );

    const legTop = new THREE.Vector3(side * 0.373, 0.495, 0.62);
    const legBot = new THREE.Vector3(side * 0.392, 0.022, 0.652);
    const legVec = new THREE.Vector3().subVectors(legBot, legTop);
    const legLen = legVec.length();

    const legSpline = new THREE.SplineCurve([
      new THREE.Vector2(0.019, -legLen * 0.5),
      new THREE.Vector2(0.024, -legLen * 0.32),
      new THREE.Vector2(0.018, 0.0),
      new THREE.Vector2(0.026, legLen * 0.35),
      new THREE.Vector2(0.022, legLen * 0.5),
    ]);
    const legGeo = bakeVertexAO(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, -legLen * 0.5),
          ...legSpline.getPoints(20),
          new THREE.Vector2(0, legLen * 0.5),
        ],
        36
      )
    );
    const legMesh = makeMesh(legGeo, mats.chestnut, 'TurnedKickstandLeg');
    legMesh.position.copy(legTop).addScaledVector(legVec, 0.5);
    legMesh.quaternion.setFromUnitVectors(upAxis, legVec.clone().normalize());
    shaftPrimary.add(legMesh);

    const padPts = [
      new THREE.Vector2(0, 0.0),
      new THREE.Vector2(0.038, 0.0),
      new THREE.Vector2(0.041, 0.005),
      new THREE.Vector2(0.035, 0.016),
      new THREE.Vector2(0.026, 0.022),
      new THREE.Vector2(0.024, 0.03),
      new THREE.Vector2(0, 0.03),
    ];
    const padGeo = bakeVertexAO(new THREE.LatheGeometry(padPts, 40));
    const padMesh = makeMesh(padGeo, mats.brushedBrass, 'GroundedSteppedFootPad');
    padMesh.position.set(legBot.x, 0.0, legBot.z);
    shaftSecondary.add(padMesh);

    const sBraceCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.385, 0.195, 0.641),
      new THREE.Vector3(side * 0.382, 0.28, 0.565),
      new THREE.Vector3(side * 0.38, 0.395, 0.515),
      new THREE.Vector3(side * 0.378, 0.492, 0.405),
    ]);
    const sBraceGeo = bakeVertexAO(new THREE.TubeGeometry(sBraceCurve, 40, 0.0085, 20, false));
    shaftSecondary.add(makeMesh(sBraceGeo, mats.wroughtIron, 'SScrollIronBrace'));
  });

  const crossbarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.37, 0.515, 0.72),
    new THREE.Vector3(-0.18, 0.524, 0.73),
    new THREE.Vector3(0.0, 0.528, 0.735),
    new THREE.Vector3(0.18, 0.524, 0.73),
    new THREE.Vector3(0.37, 0.515, 0.72),
  ]);
  const crossbarGeo = bakeVertexAO(new THREE.TubeGeometry(crossbarCurve, 36, 0.017, 24, false));
  shaftSecondary.add(makeMesh(crossbarGeo, mats.chestnut, 'ArchedShaftCrossbar'));

  const collarRingGeo = createFilletedRingGeo(0.016, 0.023, 0.018, 0.003, 32);
  collarRingGeo.rotateZ(Math.PI / 2);
  [-0.34, 0.34].forEach((cx) => {
    const ring = makeMesh(collarRingGeo, mats.brushedBrass, 'CrossbarBrassRing');
    ring.position.set(cx, 0.517, 0.722);
    shaftTertiary.add(ring);
  });

  // ============================================================================
  // 9. 高精度市集货物组 + 零翻转垂坠亚麻布 + 前栏挂架藤蔓花壶
  // ============================================================================
  const cargoRoot = new THREE.Group();
  cargoRoot.name = 'Primary_MarketCargoArrangement';
  cargoRoot.position.y = BED_Y + 0.015; // y = 0.565m
  primaryRoot.add(cargoRoot);

  // --- (A) 48 段内凹桶盖橡木桶 ---
  function createDetailedOakBarrel(radius, height) {
    const barrel = new THREE.Group();
    barrel.name = 'ArtisanOakBarrel';

    const rChime = radius * 0.96;
    const rHead = radius * 0.88;
    const pts = [
      new THREE.Vector2(0, 0.014),
      new THREE.Vector2(rHead, 0.014),
      new THREE.Vector2(rChime - 0.008, 0.0),
      new THREE.Vector2(rChime, 0.0),
    ];
    const bodySteps = 20;
    for (let i = 1; i < bodySteps; i++) {
      const t = i / bodySteps;
      const bulge = 1 + 0.145 * Math.sin(t * Math.PI);
      pts.push(new THREE.Vector2(radius * bulge, t * height));
    }
    pts.push(
      new THREE.Vector2(rChime, height),
      new THREE.Vector2(rChime - 0.008, height),
      new THREE.Vector2(rHead, height - 0.016),
      new THREE.Vector2(0, height - 0.016)
    );

    const barrelGeo = bakeVertexAO(new THREE.LatheGeometry(pts, 48), (x, y, z, ny) => {
      const rad = Math.hypot(x, z);
      if ((ny > 0.94 || ny < 0.06) && rad > rHead * 0.82 && rad < rChime * 0.96) return 0.78;
      return 1.0;
    });
    barrel.add(makeMesh(barrelGeo, mats.oak, 'Primary_RecessedHeadBarrelBody'));

    [0.13, 0.33, 0.67, 0.87].forEach((ht, idx) => {
      const rAtH = radius * (1 + 0.145 * Math.sin(ht * Math.PI));
      const hoopGeo = createFilletedRingGeo(rAtH - 0.002, rAtH + 0.007, 0.022, 0.003, 48);
      const isCopper = idx === 1 || idx === 2;
      const hoop = makeMesh(
        hoopGeo,
        isCopper ? mats.verdigrisCopper : mats.wroughtIron,
        'Secondary_BarrelHoop'
      );
      hoop.position.y = ht * height;
      barrel.add(hoop);
    });

    const bungGeo = createTurnedPinGeo(0.014, 0.018, 0.024, 0.003, 32);
    const bung = makeMesh(bungGeo, mats.brushedBrass, 'Tertiary_BrassBungPlug');
    bung.position.set(radius * 0.42, height - 0.008, 0.02);
    barrel.add(bung);

    return barrel;
  }

  const barrelL = createDetailedOakBarrel(0.165, 0.43);
  barrelL.position.set(-0.19, 0, -0.68);
  barrelL.rotation.y = 0.42;
  cargoRoot.add(barrelL);

  const barrelR = createDetailedOakBarrel(0.148, 0.38);
  barrelR.position.set(0.18, 0, -0.71);
  barrelR.rotation.y = -0.65;
  cargoRoot.add(barrelR);

  // --- (B) 48 段褶皱束口粗麻谷物袋 ---
  const sackGroup = new THREE.Group();
  sackGroup.name = 'OrganicBurlapGrainSack';
  sackGroup.position.set(0.18, 0, -0.18);
  sackGroup.rotation.y = -0.28;

  const sackSpline = new THREE.SplineCurve([
    new THREE.Vector2(0.155, 0.008),
    new THREE.Vector2(0.208, 0.085),
    new THREE.Vector2(0.195, 0.205),
    new THREE.Vector2(0.132, 0.295),
    new THREE.Vector2(0.052, 0.352),
    new THREE.Vector2(0.098, 0.415),
    new THREE.Vector2(0.072, 0.428),
    new THREE.Vector2(0.032, 0.392),
  ]);
  const sackGeo = new THREE.LatheGeometry(
    [new THREE.Vector2(0, 0), ...sackSpline.getPoints(28), new THREE.Vector2(0, 0.382)],
    48
  );

  const sPos = sackGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const vx = sPos.getX(i);
    const vy = sPos.getY(i);
    const vz = sPos.getZ(i);
    const theta = Math.atan2(vz, vx);
    const pleat = vy > 0.31 ? 1 + 0.085 * Math.sin(theta * 7) * ((vy - 0.31) / 0.12) : 1;
    const organic = 1.06 + 0.04 * Math.sin(vy * 13 + theta * 3);
    sPos.setX(i, vx * organic * pleat);
    sPos.setZ(i, vz * (2.06 - organic) * pleat);
  }
  bakeVertexAO(sackGeo, (x, y) => (Math.abs(y - 0.352) < 0.025 ? 0.74 : 1.0));
  sackGroup.add(makeMesh(sackGeo, mats.burlap, 'Primary_PleatedBurlapSack'));

  const ropeLoopPts = [];
  for (let i = 0; i <= 48; i++) {
    const u = (i / 48) * Math.PI * 4;
    ropeLoopPts.push(
      new THREE.Vector3(Math.cos(u) * 0.056, 0.348 + (i / 48) * 0.012, Math.sin(u) * 0.056)
    );
  }
  const ropeLoopGeo = bakeVertexAO(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropeLoopPts), 64, 0.006, 16, false)
  );
  sackGroup.add(makeMesh(ropeLoopGeo, mats.creamLinen, 'Tertiary_SackBindingCord'));

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.056, 0.352, 0.01),
    new THREE.Vector3(0.095, 0.325, 0.045),
    new THREE.Vector3(0.128, 0.255, 0.062),
  ]);
  const tailGeo = bakeVertexAO(new THREE.TubeGeometry(tailCurve, 32, 0.005, 14, false));
  sackGroup.add(makeMesh(tailGeo, mats.creamLinen, 'Tertiary_CordHangingTail'));
  cargoRoot.add(sackGroup);

  // --- (C) 【核心修复 2】零翻转垂坠亚麻市集桌巾（Y-Z 闭合样条偏移剖面 + 沿 X 挤出自然褶皱，置于车头前栏左段） ---
  const drapeCenterline = new THREE.SplineCurve([
    new THREE.Vector2(0.13, 0.005),  // 从面包筐底部延伸而出
    new THREE.Vector2(0.272, 0.008), // 车斗前缘底板
    new THREE.Vector2(0.288, 0.125), // 沿前栏内侧平滑上升（避开 Z=0.301 栏板内壁）
    new THREE.Vector2(0.294, 0.242), // 接近前上栏板内顶角
    new THREE.Vector2(0.315, 0.262), // 柔和包覆前上栏板顶面（高于 y=0.254 栏板顶面）
    new THREE.Vector2(0.338, 0.242), // 翻越至前上栏板外侧（外于 Z=0.329 栏板外壁）
    new THREE.Vector2(0.345, 0.165), // 沿前栏外侧自然垂坠
    new THREE.Vector2(0.341, 0.088), // 布帘下摆
  ]);

  const drapeSamples = 44;
  const halfClothThick = 0.0028;
  const upperBand = [];
  const lowerBand = [];

  for (let i = 0; i <= drapeSamples; i++) {
    const t = i / drapeSamples;
    const pt = drapeCenterline.getPoint(t);
    const tan = drapeCenterline.getTangent(t);
    const nx = -tan.y;
    const ny = tan.x;
    upperBand.push(new THREE.Vector2(pt.x + nx * halfClothThick, pt.y + ny * halfClothThick));
    lowerBand.push(new THREE.Vector2(pt.x - nx * halfClothThick, pt.y - ny * halfClothThick));
  }

  const clothProfileShape = new THREE.Shape();
  clothProfileShape.moveTo(upperBand[0].x, upperBand[0].y);
  for (let i = 1; i < upperBand.length; i++) {
    clothProfileShape.lineTo(upperBand[i].x, upperBand[i].y);
  }
  for (let i = lowerBand.length - 1; i >= 0; i--) {
    clothProfileShape.lineTo(lowerBand[i].x, lowerBand[i].y);
  }
  clothProfileShape.closePath();

  const rawClothGeo = new THREE.ExtrudeGeometry(clothProfileShape, {
    depth: 0.24,
    steps: 32,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 3,
    curveSegments: 24,
  });
  // 先居中宽度并绕 Y 旋转 -90°，使 Shape(u,v) 严格对应 3D 的 (+Z, +Y)，宽度严格沿 X 展开 [-0.12, +0.12]
  rawClothGeo.translate(0, 0, -0.12);
  rawClothGeo.rotateY(-Math.PI / 2);

  // 为前侧悬垂布帘注入细腻柔顺的波浪褶皱与弧形下摆
  const cPos = rawClothGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const cx = cPos.getX(i);
    const cy = cPos.getY(i);
    const cz = cPos.getZ(i);
    if (cz > 0.33 && cy < 0.245) {
      const hangRatio = THREE.MathUtils.clamp((0.245 - cy) / 0.16, 0, 1);
      const rippleZ = Math.sin(cx * 42) * 0.0055 * hangRatio;
      const scallopY = -Math.cos((cx / 0.12) * (Math.PI * 0.5)) * 0.012 * hangRatio;
      cPos.setZ(i, cz + rippleZ);
      cPos.setY(i, cy + scallopY);
    }
  }
  const clothGeo = bakeVertexAO(rawClothGeo, (x, y, z) =>
    z > 0.33 && y < 0.16 ? 0.9 : 1.0
  );
  const clothMesh = makeMesh(clothGeo, mats.creamLinen, 'Secondary_DrapedMarketLinen');
  clothMesh.position.x = -0.17; // 对齐面包筐前方，X 范围 [-0.29, -0.05]，完全避开左前 L 型护角
  cargoRoot.add(clothMesh);

  // --- (D) 48 段柳编面包筐 + 贴合十字割纹金黄圆欧包 ---
  const basketGroup = new THREE.Group();
  basketGroup.name = 'ArtisanWovenBreadBasket';
  basketGroup.position.set(-0.17, 0.006, 0.02);

  const basketSpline = new THREE.SplineCurve([
    new THREE.Vector2(0.148, 0.0),
    new THREE.Vector2(0.175, 0.055),
    new THREE.Vector2(0.206, 0.155),
    new THREE.Vector2(0.218, 0.178),
    new THREE.Vector2(0.188, 0.182),
    new THREE.Vector2(0.168, 0.12),
    new THREE.Vector2(0.136, 0.032),
  ]);
  const basketGeo = bakeVertexAO(
    new THREE.LatheGeometry(
      [new THREE.Vector2(0, 0), ...basketSpline.getPoints(24), new THREE.Vector2(0, 0.032)],
      48
    ),
    (x, y, z) => (y < 0.08 && Math.hypot(x, z) < 0.16 ? 0.76 : 1.0)
  );
  basketGroup.add(makeMesh(basketGeo, mats.wicker, 'Primary_WovenWickerBowl'));

  const braidRimPts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const wave = Math.sin(a * 18) * 0.003;
    braidRimPts.push(
      new THREE.Vector3(Math.cos(a) * (0.204 + wave), 0.182 + wave, Math.sin(a) * (0.204 + wave))
    );
  }
  const braidRimGeo = bakeVertexAO(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(braidRimPts, true), 64, 0.011, 16, true)
  );
  basketGroup.add(makeMesh(braidRimGeo, mats.wicker, 'Secondary_BraidedBasketRim'));

  [-1, 1].forEach((hs) => {
    const earCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hs * 0.195, 0.172, -0.055),
      new THREE.Vector3(hs * 0.238, 0.225, -0.03),
      new THREE.Vector3(hs * 0.238, 0.225, 0.03),
      new THREE.Vector3(hs * 0.195, 0.172, 0.055),
    ]);
    const earGeo = bakeVertexAO(new THREE.TubeGeometry(earCurve, 32, 0.0085, 16, false));
    basketGroup.add(makeMesh(earGeo, mats.wicker, 'Tertiary_WickerEarHandle'));
  });

  const linerPts = [
    new THREE.Vector2(0, 0.038),
    new THREE.Vector2(0.132, 0.042),
    new THREE.Vector2(0.176, 0.145),
    new THREE.Vector2(0.168, 0.152),
    new THREE.Vector2(0.125, 0.055),
    new THREE.Vector2(0, 0.05),
  ];
  const linerGeo = bakeVertexAO(new THREE.LatheGeometry(linerPts, 40));
  basketGroup.add(makeMesh(linerGeo, mats.creamLinen, 'Secondary_BasketLinenLiner'));

  const loafProfile = new THREE.SplineCurve([
    new THREE.Vector2(0.062, 0.0),
    new THREE.Vector2(0.082, 0.022),
    new THREE.Vector2(0.078, 0.058),
    new THREE.Vector2(0.048, 0.088),
    new THREE.Vector2(0.018, 0.098),
  ]);
  const loafGeo = bakeVertexAO(
    new THREE.LatheGeometry(
      [new THREE.Vector2(0, 0), ...loafProfile.getPoints(18), new THREE.Vector2(0, 0.1)],
      40
    ),
    (x, y) => (y < 0.025 ? 0.78 : 1.0)
  );

  // 压扁贴合欧包穹顶的烘烤十字割纹
  const scoreSlashCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.044, 0.086, 0),
    new THREE.Vector3(0, 0.0985, 0),
    new THREE.Vector3(0.044, 0.086, 0),
  ]);
  const rawSlashGeo = new THREE.TubeGeometry(scoreSlashCurve, 32, 0.0065, 16, false);
  rawSlashGeo.scale(1, 0.42, 1);
  rawSlashGeo.translate(0, 0.056, 0);
  const scoreSlashGeo = bakeVertexAO(rawSlashGeo);

  [
    { x: -0.068, y: 0.112, z: -0.052, rx: 0.12, ry: 0.42, rz: -0.16 },
    { x: 0.072, y: 0.112, z: -0.048, rx: 0.1, ry: -0.52, rz: 0.18 },
    { x: -0.065, y: 0.112, z: 0.068, rx: -0.14, ry: 0.88, rz: -0.12 },
    { x: 0.068, y: 0.112, z: 0.062, rx: -0.12, ry: -0.24, rz: 0.15 },
    { x: 0.0, y: 0.172, z: 0.006, rx: 0.06, ry: 0.72, rz: 0.05 },
  ].forEach((lp, idx) => {
    const loaf = new THREE.Group();
    loaf.name = `ArtisanBouleLoaf_${idx}`;
    loaf.add(makeMesh(loafGeo, mats.breadCrust, 'GoldenGlazedCrust'));

    const slashA = makeMesh(scoreSlashGeo, mats.breadCrumb, 'ArtisanBreadSlashA');
    const slashB = makeMesh(scoreSlashGeo, mats.breadCrumb, 'ArtisanBreadSlashB');
    slashB.rotation.y = Math.PI / 2;
    loaf.add(slashA, slashB);

    loaf.position.set(lp.x, lp.y, lp.z);
    loaf.rotation.set(lp.rx, lp.ry, lp.rz);
    basketGroup.add(loaf);
  });

  cargoRoot.add(basketGroup);

  // --- (E) 【核心修复 3】前上栏板右侧锻铁马鞍挂架 + 铜绿花壶 + 鼠尾草绿叶片与切线对齐粉彩花束 ---
  const floralGroup = new THREE.Group();
  floralGroup.name = 'PastelMarketFloralVessel';
  // 悬挂于前上栏板右段外侧 (X=+0.16, Y=0.695, Z=+0.376)，彻底远离车轮与四角护角
  floralGroup.position.set(0.16, BED_Y + 0.145, 0.376);

  // S 型锻铁马鞍挂钩：精准跨过前上栏板 (z_local: -0.075..-0.047, y_local: +0.062..+0.124)
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.088, -0.081),
    new THREE.Vector3(0, 0.129, -0.081),
    new THREE.Vector3(0, 0.135, -0.061),
    new THREE.Vector3(0, 0.122, -0.041),
    new THREE.Vector3(0, 0.086, -0.032),
  ]);
  const hookGeo = bakeVertexAO(new THREE.TubeGeometry(hookCurve, 36, 0.0045, 16, false));
  floralGroup.add(makeMesh(hookGeo, mats.wroughtIron, 'Secondary_WroughtIronHook'));

  // 花壶颈部黄铜挂箍环
  const neckCollarGeo = createFilletedRingGeo(0.031, 0.036, 0.008, 0.002, 36);
  const neckCollar = makeMesh(neckCollarGeo, mats.brushedBrass, 'Secondary_VaseBrassCollar');
  neckCollar.position.y = 0.085;
  floralGroup.add(neckCollar);

  const vaseSpline = new THREE.SplineCurve([
    new THREE.Vector2(0.026, 0.0),
    new THREE.Vector2(0.043, 0.042),
    new THREE.Vector2(0.032, 0.085),
    new THREE.Vector2(0.044, 0.112),
    new THREE.Vector2(0.038, 0.114),
    new THREE.Vector2(0.027, 0.082),
    new THREE.Vector2(0.022, 0.012),
  ]);
  const vaseGeo = bakeVertexAO(
    new THREE.LatheGeometry(
      [new THREE.Vector2(0, 0), ...vaseSpline.getPoints(22), new THREE.Vector2(0, 0.012)],
      40
    )
  );
  floralGroup.add(makeMesh(vaseGeo, mats.verdigrisCopper, 'Primary_TurnedVerdigrisVase'));

  // 圆角倒角鼠尾草绿叶片 (ExtrudeGeometry)
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.014, 0.016, 0.005, 0.044);
  leafShape.quadraticCurveTo(0, 0.052, -0.005, 0.044);
  leafShape.quadraticCurveTo(-0.014, 0.016, 0, 0);
  const leafGeo = bakeVertexAO(
    new THREE.ExtrudeGeometry(leafShape, {
      depth: 0.002,
      bevelEnabled: true,
      bevelThickness: 0.0015,
      bevelSize: 0.0015,
      bevelSegments: 3,
      curveSegments: 24,
    }),
    null,
    0.78
  );

  for (let li = 0; li < 5; li++) {
    const la = (li / 5) * Math.PI * 2 + 0.3;
    const leaf = makeMesh(leafGeo, mats.floralSage, `Tertiary_SageFoliageLeaf_${li}`);
    leaf.position.set(Math.cos(la) * 0.018, 0.105, Math.sin(la) * 0.018);
    leaf.rotation.set(0.55, -la + Math.PI * 0.5, 0.12);
    floralGroup.add(leaf);
  }

  // 柔和郁金香杯状花冠（原点在花萼底部，沿 +Y 绽放，方便严格对齐花茎切线）
  const blossomPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.013, 0.006),
    new THREE.Vector2(0.02, 0.02),
    new THREE.Vector2(0.016, 0.032),
    new THREE.Vector2(0.01, 0.025),
    new THREE.Vector2(0, 0.015),
  ];
  const blossomGeo = bakeVertexAO(new THREE.LatheGeometry(blossomPts, 36), null, 0.78);

  const vineConfigs = [
    {
      pts: [
        [0, 0.085, 0],
        [-0.016, 0.128, 0.012],
        [-0.024, 0.16, 0.018],
      ],
      mat: mats.floralPeach,
    },
    {
      pts: [
        [0, 0.085, 0],
        [0.015, 0.132, -0.008],
        [0.022, 0.168, -0.012],
      ],
      mat: mats.floralButter,
    },
    {
      pts: [
        [0, 0.085, 0],
        [0.003, 0.142, 0.014],
        [0.005, 0.18, 0.02],
      ],
      mat: mats.floralPeach,
    },
    {
      pts: [
        [0.008, 0.098, 0.012],
        [0.032, 0.118, 0.028],
        [0.042, 0.085, 0.038],
      ],
      mat: mats.floralButter,
    },
  ];

  vineConfigs.forEach((vc) => {
    const vCurve = new THREE.CatmullRomCurve3(vc.pts.map((p) => new THREE.Vector3(...p)));
    const vGeo = bakeVertexAO(new THREE.TubeGeometry(vCurve, 32, 0.0038, 14, false), null, 0.78);
    floralGroup.add(makeMesh(vGeo, mats.floralSage, 'Tertiary_CurvedFloralVine'));

    const tipPos = vCurve.getPoint(1);
    const tipTan = vCurve.getTangent(1).normalize();
    const flower = makeMesh(blossomGeo, vc.mat, 'Tertiary_CuppedBlossom');
    flower.position.copy(tipPos);
    flower.quaternion.setFromUnitVectors(upAxis, tipTan);
    floralGroup.add(flower);
  });

  tertiaryRoot.add(floralGroup);

  // ============================================================================
  // 10. 批量构建高精度车削铆钉与螺丝 (32 段平滑圆顶)
  // ============================================================================
  const domeRivetPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.0105, 0),
    new THREE.Vector2(0.0105, 0.002),
    new THREE.Vector2(0.0082, 0.0025),
    new THREE.Vector2(0.0072, 0.0062),
    new THREE.Vector2(0.004, 0.0086),
    new THREE.Vector2(0, 0.0095),
  ];
  const domeRivetGeo = bakeVertexAO(new THREE.LatheGeometry(domeRivetPts, 32));

  const screwPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.0095, 0),
    new THREE.Vector2(0.0095, 0.0035),
    new THREE.Vector2(0.0075, 0.0055),
    new THREE.Vector2(0.0022, 0.0055),
    new THREE.Vector2(0.0018, 0.0032),
    new THREE.Vector2(0, 0.0032),
  ];
  const slottedScrewGeo = bakeVertexAO(new THREE.LatheGeometry(screwPts, 32));

  function mountFasteners(geo, mat, matrices, label) {
    if (matrices.length === 0) return;
    if (useInstancing) {
      const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
      inst.name = `${label}_Instanced`;
      matrices.forEach((m4, idx) => inst.setMatrixAt(idx, m4));
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = true;
      inst.receiveShadow = true;
      tertiaryRoot.add(inst);
    } else {
      const grp = new THREE.Group();
      grp.name = label;
      matrices.forEach((m4) => {
        const m = makeMesh(geo, mat);
        m.applyMatrix4(m4);
        grp.add(m);
      });
      tertiaryRoot.add(grp);
    }
  }

  mountFasteners(domeRivetGeo, mats.brushedBrass, domeRivetMatrices, 'BrassDomeRivets');
  mountFasteners(slottedScrewGeo, mats.brushedBrass, slottedScrewMatrices, 'SlottedBrassScrews');

  // ============================================================================
  // 11. 全局遍历校验：开启阴影投射/接收 & 确保所有几何体法线平滑完整
  // ============================================================================
  root.traverse((child) => {
    if (child.isMesh || child.isInstancedMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.geometry && !child.geometry.attributes.normal) {
        child.geometry.computeVertexNormals();
      }
    }
  });

  root.userData.dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    geometries.clear();
    materials.clear();
    textures.clear();
  };

  return root;
}
