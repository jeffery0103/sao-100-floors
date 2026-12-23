import * as THREE from './lite-three.js';
import { RoundedBoxGeometry } from './rounded-box.js';

/**
 * 高精度零穿模完整版：欧式工匠市集道具群组 (SAO Floor 43 / Ghibli Handcrafted PBR)
 * - 几何规范：全倒角 Extrude / RoundedBox / 48~64段 Lathe / CatmullRom Tube，零 90° 硬边
 * - 层级规范：每个独立资产均按 Primary / Secondary / Tertiary 三层 THREE.Group 嵌套
 * - 材质规范：OffscreenCanvas 动态生成 map + roughnessMap + bumpMap，全系 MeshPhysicalMaterial + 顶点 AO
 * - 空间规范：双陶罐归位面包篮左侧，木盖独立于右前展区，包络切线贴桶，360° 零穿模、零视觉切边
 *
 * @param {Object} [options]
 * @param {number} [options.textureSize=512] - 程序化 PBR 贴图分辨率
 * @returns {THREE.Group} 贴齐 y=0 的高精度资产根节点（含 userData.dispose）
 */
export function createArtisanMarketProps(options = {}) {
  const { textureSize = 512 } = options;

  const root = new THREE.Group();
  root.name = 'ArtisanMarketProps_HiRes_ZeroClip';

  const registry = {
    geometries: new Set(),
    materials: new Set(),
    textures: new Set(),
  };
  const trackGeo = (g) => { registry.geometries.add(g); return g; };
  const trackMat = (m) => { registry.materials.add(m); return m; };
  const trackTex = (t) => { registry.textures.add(t); return t; };

  // ============================================================================
  // 1. 几何后处理：重算法线 + 挤出 UV 归一化 + 烘焙顶点环境光遮蔽 (Vertex AO)
  // ============================================================================
  function finalizeGeometry(geo, aoCfg = {}) {
    const {
      groundRange = 0.08,
      groundStrength = 0.25,
      cavityFn = null,
      uvScale = 0,
    } = aoCfg;

    geo.computeVertexNormals();
    geo.computeBoundingBox();

    const pos = geo.attributes.position;
    const minY = geo.boundingBox ? geo.boundingBox.min.y : 0;

    if (uvScale > 0 && geo.attributes.uv) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
      }
      uv.needsUpdate = true;
    }

    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      const hNorm = groundRange > 0
        ? THREE.MathUtils.clamp((y - minY) / groundRange, 0, 1)
        : 1;
      let ao = 1.0 - groundStrength * (1.0 - THREE.MathUtils.smoothstep(hNorm, 0, 1));

      if (cavityFn) {
        ao *= THREE.MathUtils.clamp(cavityFn(x, y, z), 0.35, 1.0);
      }

      colors[i * 3 + 0] = ao;
      colors[i * 3 + 1] = Math.pow(ao, 1.06);
      colors[i * 3 + 2] = Math.pow(ao, 1.14);
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return trackGeo(geo);
  }

  function createOffscreen(size) {
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(size, size);
    }
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }

  const hash2D = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };

  function buildPBRTextureSet(size, repeatX, repeatY, painterFn) {
    const cMap = createOffscreen(size);
    const cRough = createOffscreen(size);
    const cBump = createOffscreen(size);

    painterFn(
      cMap.getContext('2d'),
      cRough.getContext('2d'),
      cBump.getContext('2d'),
      size
    );

    const configure = (canvas, isColor) => {
      const tex = trackTex(new THREE.CanvasTexture(canvas));
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.anisotropy = 4;
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    return {
      map: configure(cMap, true),
      roughnessMap: configure(cRough, false),
      bumpMap: configure(cBump, false),
    };
  }

  // ============================================================================
  // 2. OffscreenCanvas 程序化三通道纹理与 MeshPhysicalMaterial 材质库
  // ============================================================================

  // (1) 橡木桶板纹理 (#5E3522 深栗木色系 + 纵向导管纹 + 板间 AO 暗缝 + 磨损划痕)
  const oakTex = buildPBRTextureSet(textureSize, 1, 1, (ctxC, ctxR, ctxB, s) => {
    const staves = 20;
    const sw = s / staves;

    ctxR.fillStyle = '#bababa';
    ctxR.fillRect(0, 0, s, s);
    ctxB.fillStyle = '#888888';
    ctxB.fillRect(0, 0, s, s);

    for (let i = 0; i < staves; i++) {
      const x = i * sw;
      const v = (hash2D(i, 3.1) - 0.5) * 18;
      ctxC.fillStyle = `rgb(${94 + v}, ${53 + v * 0.65}, ${34 + v * 0.45})`;
      ctxC.fillRect(x, 0, sw + 1, s);

      const rv = Math.round(175 + (hash2D(i, 9.7) - 0.5) * 28);
      ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
      ctxR.fillRect(x + 2, 0, sw - 2, s);

      for (let g = 0; g < 9; g++) {
        const gx = x + ((g + 0.5) / 9) * sw;
        const wobble = (hash2D(i, g) - 0.5) * 8;
        ctxC.strokeStyle = g % 2 === 0 ? 'rgba(40,18,8,0.24)' : 'rgba(138,84,52,0.16)';
        ctxC.lineWidth = Math.max(1, s / 320);
        ctxC.beginPath();
        ctxC.moveTo(gx, 0);
        ctxC.bezierCurveTo(gx + wobble, s * 0.33, gx - wobble, s * 0.66, gx, s);
        ctxC.stroke();

        ctxB.strokeStyle = 'rgba(105,105,105,0.45)';
        ctxB.lineWidth = Math.max(1, s / 350);
        ctxB.beginPath();
        ctxB.moveTo(gx, 0);
        ctxB.bezierCurveTo(gx + wobble, s * 0.33, gx - wobble, s * 0.66, gx, s);
        ctxB.stroke();
      }

      const seamGrad = ctxC.createLinearGradient(x, 0, x + sw * 0.22, 0);
      seamGrad.addColorStop(0, 'rgba(20,8,3,0.78)');
      seamGrad.addColorStop(1, 'rgba(20,8,3,0)');
      ctxC.fillStyle = seamGrad;
      ctxC.fillRect(x, 0, sw * 0.22, s);

      ctxB.fillStyle = '#1e1e1e';
      ctxB.fillRect(x, 0, Math.max(2, s / 160), s);
      ctxR.fillStyle = '#eef0f2';
      ctxR.fillRect(x, 0, Math.max(2, s / 150), s);
    }

    [0.09, 0.31, 0.69, 0.91].forEach((hy) => {
      const py = (1 - hy) * s;
      const g = ctxC.createLinearGradient(0, py - s * 0.04, 0, py + s * 0.04);
      g.addColorStop(0, 'rgba(22,10,4,0)');
      g.addColorStop(0.5, 'rgba(22,10,4,0.42)');
      g.addColorStop(1, 'rgba(22,10,4,0)');
      ctxC.fillStyle = g;
      ctxC.fillRect(0, py - s * 0.04, s, s * 0.08);
    });

    for (let k = 0; k < 32; k++) {
      const sx = hash2D(k, 1.3) * s;
      const sy = hash2D(k, 4.7) * s;
      const len = 10 + hash2D(k, 8.2) * 26;
      const ang = (hash2D(k, 2.9) - 0.5) * 0.8;
      ctxB.strokeStyle = 'rgba(45,45,45,0.55)';
      ctxB.lineWidth = 1.2;
      ctxB.beginPath();
      ctxB.moveTo(sx, sy);
      ctxB.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      ctxB.stroke();
    }
  });

  // (2) 锻造深铁纹理 (锤纹凹凸 + 边缘金属拉丝亮痕)
  const forgedIronTex = buildPBRTextureSet(textureSize, 2, 1, (ctxC, ctxR, ctxB, s) => {
    ctxC.fillStyle = '#2d3036';
    ctxC.fillRect(0, 0, s, s);
    ctxR.fillStyle = '#8c8c8c';
    ctxR.fillRect(0, 0, s, s);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, s, s);

    for (let i = 0; i < 420; i++) {
      const x = hash2D(i, 11.1) * s;
      const y = hash2D(i, 22.3) * s;
      const r = 3 + hash2D(i, 33.7) * 9;
      ctxC.fillStyle = i % 2 === 0 ? 'rgba(58,63,70,0.28)' : 'rgba(24,26,30,0.32)';
      ctxC.beginPath();
      ctxC.arc(x, y, r, 0, Math.PI * 2);
      ctxC.fill();

      ctxB.fillStyle = i % 2 === 0 ? 'rgba(155,155,155,0.35)' : 'rgba(95,95,95,0.35)';
      ctxB.beginPath();
      ctxB.arc(x, y, r, 0, Math.PI * 2);
      ctxB.fill();
    }

    for (let k = 0; k < 55; k++) {
      const x = hash2D(k, 5.5) * s;
      const y = hash2D(k, 6.6) * s;
      const w = 14 + hash2D(k, 7.7) * 35;
      ctxC.strokeStyle = 'rgba(130,138,148,0.35)';
      ctxR.strokeStyle = 'rgba(70,70,70,0.65)';
      ctxB.strokeStyle = 'rgba(60,60,60,0.5)';
      [ctxC, ctxR, ctxB].forEach((ctx) => {
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y + (hash2D(k, 8.8) - 0.5) * 6);
        ctx.stroke();
      });
    }
  });

  // (3) 暖拉丝黄铜纹理 (#ECAF62)
  const brushedBrassTex = buildPBRTextureSet(textureSize, 2, 2, (ctxC, ctxR, ctxB, s) => {
    ctxC.fillStyle = '#ecaf62';
    ctxC.fillRect(0, 0, s, s);
    ctxR.fillStyle = '#5c5c5c';
    ctxR.fillRect(0, 0, s, s);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, s, s);

    for (let y = 0; y < s; y += 2) {
      const delta = (hash2D(y, 1.9) - 0.5) * 22;
      ctxC.fillStyle = `rgba(${236 + delta}, ${175 + delta * 0.7}, ${98 + delta * 0.4}, 0.35)`;
      ctxC.fillRect(0, y, s, 1.5);

      const rg = Math.round(78 + (hash2D(y, 4.2) - 0.5) * 32);
      ctxR.fillStyle = `rgb(${rg},${rg},${rg})`;
      ctxR.fillRect(0, y, s, 1.5);

      const bg = Math.round(128 + (hash2D(y, 8.4) - 0.5) * 26);
      ctxB.fillStyle = `rgb(${bg},${bg},${bg})`;
      ctxB.fillRect(0, y, s, 1.5);
    }
  });

  // (4) 氧化铜绿斑驳纹理 (#51AFA1)
  const verdigrisTex = buildPBRTextureSet(textureSize, 2, 2, (ctxC, ctxR, ctxB, s) => {
    ctxC.fillStyle = '#51afa1';
    ctxC.fillRect(0, 0, s, s);
    ctxR.fillStyle = '#b4b4b4';
    ctxR.fillRect(0, 0, s, s);
    ctxB.fillStyle = '#848484';
    ctxB.fillRect(0, 0, s, s);

    for (let i = 0; i < 260; i++) {
      const x = hash2D(i, 14.2) * s;
      const y = hash2D(i, 27.9) * s;
      const r = 5 + hash2D(i, 39.1) * 18;
      const isBronzePeek = i % 5 === 0;
      ctxC.fillStyle = isBronzePeek
        ? 'rgba(156, 108, 68, 0.34)'
        : i % 2 === 0 ? 'rgba(64, 152, 138, 0.38)' : 'rgba(116, 198, 184, 0.32)';
      ctxC.beginPath();
      ctxC.arc(x, y, r, 0, Math.PI * 2);
      ctxC.fill();

      ctxR.fillStyle = isBronzePeek ? 'rgba(85,85,85,0.55)' : 'rgba(205,205,205,0.45)';
      ctxR.beginPath();
      ctxR.arc(x, y, r, 0, Math.PI * 2);
      ctxR.fill();

      ctxB.fillStyle = isBronzePeek ? 'rgba(95,95,95,0.45)' : 'rgba(165,165,165,0.45)';
      ctxB.beginPath();
      ctxB.arc(x, y, r * 0.85, 0, Math.PI * 2);
      ctxB.fill();
    }
  });

  // (5) 奶油粗麻与亚麻经纬交织纹理 (#EAD1AD)
  const wovenFabricTex = buildPBRTextureSet(textureSize, 4, 4, (ctxC, ctxR, ctxB, s) => {
    ctxC.fillStyle = '#ead1ad';
    ctxC.fillRect(0, 0, s, s);
    ctxR.fillStyle = '#dedede';
    ctxR.fillRect(0, 0, s, s);
    ctxB.fillStyle = '#787878';
    ctxB.fillRect(0, 0, s, s);

    const step = Math.max(6, Math.floor(s / 48));
    for (let y = 0; y < s; y += step) {
      for (let x = 0; x < s; x += step) {
        const over = ((x / step + y / step) | 0) % 2 === 0;
        const jitter = (hash2D(x, y) - 0.5) * 14;
        ctxC.fillStyle = over
          ? `rgb(${238 + jitter}, ${213 + jitter * 0.8}, ${177 + jitter * 0.6})`
          : `rgb(${216 + jitter}, ${188 + jitter * 0.8}, ${150 + jitter * 0.6})`;
        ctxC.fillRect(x + 1, y + 1, step - 1.5, step - 1.5);

        ctxB.fillStyle = over ? '#c8c8c8' : '#525252';
        ctxB.fillRect(x + 1, y + 1, step - 2, step - 2);

        ctxR.fillStyle = over ? '#d2d2d2' : '#efefef';
        ctxR.fillRect(x, y, step, step);
      }
    }
  });

  // (6) 琥珀蜂蜜流釉 + 暖奶油素烧陶底双材质贴图
  const honeyCeramicTex = buildPBRTextureSet(textureSize, 1, 1, (ctxC, ctxR, ctxB, s) => {
    const cGrad = ctxC.createLinearGradient(0, 0, 0, s);
    cGrad.addColorStop(0.0, '#b55910');
    cGrad.addColorStop(0.24, '#e3902d');
    cGrad.addColorStop(0.66, '#cf761d');
    cGrad.addColorStop(0.73, '#ead1ad');
    cGrad.addColorStop(1.0, '#d8be98');
    ctxC.fillStyle = cGrad;
    ctxC.fillRect(0, 0, s, s);

    const rGrad = ctxR.createLinearGradient(0, 0, 0, s);
    rGrad.addColorStop(0.0, '#242424');
    rGrad.addColorStop(0.68, '#303030');
    rGrad.addColorStop(0.74, '#dcdcdc');
    rGrad.addColorStop(1.0, '#e8e8e8');
    ctxR.fillStyle = rGrad;
    ctxR.fillRect(0, 0, s, s);

    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, s, s);

    for (let y = 0; y < s; y += 4) {
      const wave = Math.round(128 + Math.sin(y * 0.45) * (y > s * 0.72 ? 22 : 6));
      ctxB.fillStyle = `rgb(${wave},${wave},${wave})`;
      ctxB.fillRect(0, y, s, 2);
    }

    for (let i = 0; i < 14; i++) {
      const cx = (i + 0.5) * (s / 14);
      const dropR = (s / 26) * (0.75 + hash2D(i, 6.1) * 0.55);
      const dropY = s * (0.70 + hash2D(i, 2.4) * 0.045);

      ctxC.fillStyle = '#c86d18';
      ctxC.beginPath();
      ctxC.arc(cx, dropY, dropR, 0, Math.PI * 2);
      ctxC.fill();

      ctxR.fillStyle = '#262626';
      ctxR.beginPath();
      ctxR.arc(cx, dropY, dropR, 0, Math.PI * 2);
      ctxR.fill();

      ctxB.fillStyle = '#bcbcbc';
      ctxB.beginPath();
      ctxB.arc(cx, dropY, dropR * 0.9, 0, Math.PI * 2);
      ctxB.fill();
    }
  });

  // (7) 柳条交错编织纹理
  const wickerTex = buildPBRTextureSet(textureSize, 3, 2, (ctxC, ctxR, ctxB, s) => {
    ctxC.fillStyle = '#b68049';
    ctxC.fillRect(0, 0, s, s);
    ctxR.fillStyle = '#c6c6c6';
    ctxR.fillRect(0, 0, s, s);
    ctxB.fillStyle = '#707070';
    ctxB.fillRect(0, 0, s, s);

    const rows = 24;
    const cols = 12;
    const rh = s / rows;
    const cw = s / cols;

    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      for (let c = 0; c < cols; c++) {
        const x = (c + (r % 2) * 0.5) * cw;
        const shade = (hash2D(r, c) - 0.5) * 20;
        const grad = ctxC.createLinearGradient(x, y, x + cw, y);
        grad.addColorStop(0, `rgb(${145 + shade}, ${96 + shade * 0.6}, ${50})`);
        grad.addColorStop(0.5, `rgb(${204 + shade}, ${148 + shade * 0.7}, ${88})`);
        grad.addColorStop(1, `rgb(${140 + shade}, ${92 + shade * 0.6}, ${48})`);
        ctxC.fillStyle = grad;
        ctxC.fillRect(x % s, y + 1.5, cw - 2, rh - 3);

        ctxB.fillStyle = '#d4d4d4';
        ctxB.fillRect((x + 2) % s, y + 2.5, cw - 5, rh - 5);
        ctxR.fillStyle = '#a2a2a2';
        ctxR.fillRect((x + 2) % s, y + 2.5, cw - 5, rh - 5);
      }
    }
  });

  const mats = {
    oakStave: trackMat(new THREE.MeshPhysicalMaterial({
      map: oakTex.map,
      roughnessMap: oakTex.roughnessMap,
      bumpMap: oakTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.82,
      metalness: 0.02,
      clearcoat: 0.16,
      clearcoatRoughness: 0.58,
      vertexColors: true,
    })),
    chestnutTrim: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x8c583c,
      map: oakTex.map,
      roughnessMap: oakTex.roughnessMap,
      bumpMap: oakTex.bumpMap,
      bumpScale: 0.006,
      roughness: 0.74,
      metalness: 0.03,
      clearcoat: 0.24,
      clearcoatRoughness: 0.48,
      vertexColors: true,
    })),
    forgedIron: trackMat(new THREE.MeshPhysicalMaterial({
      map: forgedIronTex.map,
      roughnessMap: forgedIronTex.roughnessMap,
      bumpMap: forgedIronTex.bumpMap,
      bumpScale: 0.005,
      roughness: 0.56,
      metalness: 0.84,
      clearcoat: 0.14,
      clearcoatRoughness: 0.42,
      vertexColors: true,
    })),
    warmBrass: trackMat(new THREE.MeshPhysicalMaterial({
      map: brushedBrassTex.map,
      roughnessMap: brushedBrassTex.roughnessMap,
      bumpMap: brushedBrassTex.bumpMap,
      bumpScale: 0.003,
      roughness: 0.34,
      metalness: 0.90,
      clearcoat: 0.22,
      clearcoatRoughness: 0.25,
      vertexColors: true,
    })),
    verdigrisCopper: trackMat(new THREE.MeshPhysicalMaterial({
      map: verdigrisTex.map,
      roughnessMap: verdigrisTex.roughnessMap,
      bumpMap: verdigrisTex.bumpMap,
      bumpScale: 0.005,
      roughness: 0.66,
      metalness: 0.52,
      clearcoat: 0.10,
      clearcoatRoughness: 0.62,
      vertexColors: true,
    })),
    creamBurlap: trackMat(new THREE.MeshPhysicalMaterial({
      map: wovenFabricTex.map,
      roughnessMap: wovenFabricTex.roughnessMap,
      bumpMap: wovenFabricTex.bumpMap,
      bumpScale: 0.007,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(0xfff1d9),
      vertexColors: true,
    })),
    hempRope: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xd4ae7a,
      map: wovenFabricTex.map,
      roughnessMap: wovenFabricTex.roughnessMap,
      bumpMap: wovenFabricTex.bumpMap,
      bumpScale: 0.009,
      roughness: 0.90,
      metalness: 0.0,
      sheen: 0.35,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xf5dfb8),
      vertexColors: true,
    })),
    honeyCeramic: trackMat(new THREE.MeshPhysicalMaterial({
      map: honeyCeramicTex.map,
      roughnessMap: honeyCeramicTex.roughnessMap,
      bumpMap: honeyCeramicTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.95,
      metalness: 0.02,
      clearcoat: 0.82,
      clearcoatRoughness: 0.12,
      ior: 1.54,
      vertexColors: true,
    })),
    translucentAmberHoney: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xefa032,
      map: honeyCeramicTex.map,
      roughnessMap: honeyCeramicTex.roughnessMap,
      bumpMap: honeyCeramicTex.bumpMap,
      bumpScale: 0.002,
      roughness: 0.14,
      metalness: 0.0,
      transmission: 0.84,
      ior: 1.49,
      thickness: 0.08,
      attenuationColor: new THREE.Color(0xc85a08),
      attenuationDistance: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      vertexColors: true,
    })),
    wickerWeave: trackMat(new THREE.MeshPhysicalMaterial({
      map: wickerTex.map,
      roughnessMap: wickerTex.roughnessMap,
      bumpMap: wickerTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.82,
      metalness: 0.0,
      clearcoat: 0.12,
      clearcoatRoughness: 0.65,
      vertexColors: true,
    })),
    breadCrust: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xd68942,
      map: wovenFabricTex.map,
      roughnessMap: forgedIronTex.roughnessMap,
      bumpMap: forgedIronTex.bumpMap,
      bumpScale: 0.005,
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.55,
      vertexColors: true,
    })),
    pastelSage: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x9bb596,
      map: wovenFabricTex.map,
      roughnessMap: wovenFabricTex.roughnessMap,
      bumpMap: wovenFabricTex.bumpMap,
      bumpScale: 0.003,
      roughness: 0.78,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xdbe8d8),
      vertexColors: true,
    })),
    pastelPeach: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xf4b6a8,
      map: wovenFabricTex.map,
      roughnessMap: wovenFabricTex.roughnessMap,
      bumpMap: wovenFabricTex.bumpMap,
      bumpScale: 0.003,
      roughness: 0.72,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xffe6df),
      vertexColors: true,
    })),
    pastelButter: trackMat(new THREE.MeshPhysicalMaterial({
      color: 0xf9e6b3,
      map: wovenFabricTex.map,
      roughnessMap: wovenFabricTex.roughnessMap,
      bumpMap: wovenFabricTex.bumpMap,
      bumpScale: 0.003,
      roughness: 0.72,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xfff9e6),
      vertexColors: true,
    })),
  };

  // ============================================================================
  // 3. 共用高精度圆角微观零件库 (Lathe 圆顶垫圈铆钉、Extrude 倒角螺丝、滚边铁箍)
  // ============================================================================
  const sharedRivetGeo = (() => {
    const pts = [
      new THREE.Vector2(0.0, -0.002),
      new THREE.Vector2(0.0085, -0.002),
      new THREE.Vector2(0.0085, 0.0012),
      new THREE.Vector2(0.0062, 0.0022),
      new THREE.Vector2(0.0058, 0.0045),
      new THREE.Vector2(0.0035, 0.0068),
      new THREE.Vector2(0.0, 0.0076),
    ];
    return finalizeGeometry(new THREE.LatheGeometry(pts, 32), { groundRange: 0 });
  })();

  const sharedScrewGeo = (() => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.0065, 0, Math.PI * 2, false);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.0025,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.0018,
      bevelSegments: 5,
      curveSegments: 32,
    });
    geo.rotateX(Math.PI * 0.5);
    return finalizeGeometry(geo, { groundRange: 0, uvScale: 24 });
  })();

  function createBeveledHoopAssembly(radiusBottom, radiusTop, height, yPos, rivetCount = 10, phase = 0) {
    const hoopAssy = new THREE.Group();
    hoopAssy.name = `ForgedHoop_${yPos.toFixed(2)}`;

    const hh = height * 0.5;
    const thick = 0.0055;
    const pts = [
      new THREE.Vector2(radiusBottom - 0.001, -hh),
      new THREE.Vector2(radiusBottom + thick * 0.65, -hh),
      new THREE.Vector2(radiusBottom + thick, -hh * 0.55),
      new THREE.Vector2((radiusBottom + radiusTop) * 0.5 + thick * 1.18, 0),
      new THREE.Vector2(radiusTop + thick, hh * 0.55),
      new THREE.Vector2(radiusTop + thick * 0.65, hh),
      new THREE.Vector2(radiusTop - 0.001, hh),
      new THREE.Vector2(radiusBottom - 0.001, -hh),
    ];
    const hoopGeo = finalizeGeometry(new THREE.LatheGeometry(pts, 56), { groundRange: 0 });
    hoopAssy.add(new THREE.Mesh(hoopGeo, mats.forgedIron));

    const rMid = (radiusBottom + radiusTop) * 0.5 + thick;

    const claspGeo = finalizeGeometry(new RoundedBoxGeometry(0.036, height * 1.16, 0.012, 5, 0.0035), {
      groundRange: 0,
    });
    const clasp = new THREE.Mesh(claspGeo, mats.forgedIron);
    clasp.position.set(Math.cos(phase) * rMid, 0, Math.sin(phase) * rMid);
    clasp.rotation.y = -phase + Math.PI * 0.5;
    hoopAssy.add(clasp);

    for (let i = 0; i < rivetCount; i++) {
      const ang = phase + (i / rivetCount) * Math.PI * 2;
      const rivet = new THREE.Mesh(sharedRivetGeo, mats.warmBrass);
      const radialOffset = i === 0 ? rMid + 0.005 : rMid;
      rivet.position.set(Math.cos(ang) * radialOffset, 0, Math.sin(ang) * radialOffset);
      rivet.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang))
      );
      hoopAssy.add(rivet);
    }

    hoopAssy.position.y = yPos;
    return hoopAssy;
  }

  // ============================================================================
  // 4. 五大核心资产建构（Primary / Secondary / Tertiary 三层结构）
  // ============================================================================

  /** (A) 直立橡木大桶 */
  function buildUprightOakBarrel() {
    const barrel = new THREE.Group();
    barrel.name = 'UprightOakBarrel';

    const primary = new THREE.Group();
    primary.name = 'Primary_BarrelHull';
    const secondary = new THREE.Group();
    secondary.name = 'Secondary_HoopsAndFittings';
    const tertiary = new THREE.Group();
    tertiary.name = 'Tertiary_RivetsPlaqueAndValve';
    barrel.add(primary, secondary, tertiary);

    const H = 0.86;
    const rBase = 0.232;
    const bulge = 0.062;
    const radiusAt = (y) => rBase + bulge * Math.sin((y / H) * Math.PI);

    const hullPts = [
      new THREE.Vector2(0.0, 0.012),
      new THREE.Vector2(rBase - 0.026, 0.012),
      new THREE.Vector2(rBase - 0.018, 0.0),
      new THREE.Vector2(rBase - 0.004, 0.0),
      new THREE.Vector2(rBase + 0.003, 0.008),
    ];
    for (let i = 1; i <= 24; i++) {
      const y = 0.015 + (i / 24) * (H - 0.03);
      hullPts.push(new THREE.Vector2(radiusAt(y), y));
    }
    hullPts.push(
      new THREE.Vector2(rBase + 0.002, H - 0.008),
      new THREE.Vector2(rBase - 0.005, H),
      new THREE.Vector2(rBase - 0.018, H),
      new THREE.Vector2(rBase - 0.023, H - 0.006),
      new THREE.Vector2(rBase - 0.023, H - 0.024),
      new THREE.Vector2(rBase - 0.029, H - 0.029),
      new THREE.Vector2(rBase - 0.022, H - 0.034),
      new THREE.Vector2(0.0, H - 0.032)
    );

    const hullGeo = finalizeGeometry(new THREE.LatheGeometry(hullPts, 64), {
      groundRange: 0.12,
      groundStrength: 0.30,
      cavityFn: (x, y, z) => {
        const r = Math.hypot(x, z);
        return y > H - 0.036 && r > rBase - 0.045 ? 0.68 : 1.0;
      },
    });
    primary.add(new THREE.Mesh(hullGeo, mats.oakStave));

    const headCrossBarGeo = finalizeGeometry(
      new RoundedBoxGeometry((rBase - 0.032) * 1.92, 0.018, 0.044, 5, 0.005),
      { groundRange: 0 }
    );
    const headCrossBar = new THREE.Mesh(headCrossBarGeo, mats.chestnutTrim);
    headCrossBar.position.y = H - 0.026;
    secondary.add(headCrossBar);

    [0.078, 0.275, 0.585, 0.782].forEach((hy, idx) => {
      const h = 0.038;
      secondary.add(
        createBeveledHoopAssembly(
          radiusAt(hy - h * 0.5),
          radiusAt(hy + h * 0.5),
          h,
          hy,
          10,
          idx * 0.65 + 0.4
        )
      );
    });

    const tapY = 0.43;
    const tapR = radiusAt(tapY);
    const spigotAssy = new THREE.Group();
    spigotAssy.position.set(0, tapY, tapR - 0.004);

    const bungPts = [
      new THREE.Vector2(0.014, -0.006),
      new THREE.Vector2(0.036, -0.006),
      new THREE.Vector2(0.038, 0.002),
      new THREE.Vector2(0.032, 0.009),
      new THREE.Vector2(0.021, 0.013),
      new THREE.Vector2(0.021, 0.022),
      new THREE.Vector2(0.014, 0.022),
    ];
    const bungGeo = finalizeGeometry(new THREE.LatheGeometry(bungPts, 40), { groundRange: 0 });
    bungGeo.rotateX(Math.PI * 0.5);
    spigotAssy.add(new THREE.Mesh(bungGeo, mats.warmBrass));

    const spoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.012),
      new THREE.Vector3(0, 0.002, 0.045),
      new THREE.Vector3(0, -0.006, 0.068),
      new THREE.Vector3(0, -0.034, 0.078),
    ]);
    const spoutGeo = finalizeGeometry(new THREE.TubeGeometry(spoutCurve, 36, 0.0125, 20, false), {
      groundRange: 0,
    });
    spigotAssy.add(new THREE.Mesh(spoutGeo, mats.verdigrisCopper));

    const nozzleRingGeo = finalizeGeometry(new THREE.TorusGeometry(0.013, 0.0035, 16, 32), {
      groundRange: 0,
    });
    const nozzleRing = new THREE.Mesh(nozzleRingGeo, mats.warmBrass);
    nozzleRing.position.set(0, -0.034, 0.078);
    nozzleRing.rotation.x = Math.PI * 0.44;
    spigotAssy.add(nozzleRing);

    const valveStemGeo = finalizeGeometry(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, -0.016),
          new THREE.Vector2(0.016, -0.014),
          new THREE.Vector2(0.018, 0),
          new THREE.Vector2(0.015, 0.015),
          new THREE.Vector2(0.008, 0.028),
          new THREE.Vector2(0, 0.030),
        ],
        36
      ),
      { groundRange: 0 }
    );
    const valveStem = new THREE.Mesh(valveStemGeo, mats.warmBrass);
    valveStem.position.set(0, 0.004, 0.046);
    spigotAssy.add(valveStem);

    const leverShape = new THREE.Shape();
    leverShape.moveTo(-0.028, -0.005);
    leverShape.quadraticCurveTo(0, -0.009, 0.028, -0.005);
    leverShape.quadraticCurveTo(0.034, 0, 0.028, 0.005);
    leverShape.quadraticCurveTo(0, 0.009, -0.028, 0.005);
    leverShape.quadraticCurveTo(-0.034, 0, -0.028, -0.005);
    const leverGeo = finalizeGeometry(
      new THREE.ExtrudeGeometry(leverShape, {
        depth: 0.005,
        bevelEnabled: true,
        bevelThickness: 0.0025,
        bevelSize: 0.0025,
        bevelSegments: 5,
        curveSegments: 32,
      }),
      { groundRange: 0, uvScale: 16 }
    );
    leverGeo.rotateX(Math.PI * 0.5);
    const lever = new THREE.Mesh(leverGeo, mats.warmBrass);
    lever.position.set(0, 0.033, 0.046);
    lever.rotation.y = 0.28;
    spigotAssy.add(lever);

    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const a = (sIdx / 4) * Math.PI * 2 + Math.PI * 0.25;
      const sc = new THREE.Mesh(sharedScrewGeo, mats.warmBrass);
      sc.position.set(Math.cos(a) * 0.029, Math.sin(a) * 0.029, 0.009);
      sc.rotation.x = Math.PI * 0.5;
      spigotAssy.add(sc);
    }
    secondary.add(spigotAssy);

    const plaqueShape = new THREE.Shape();
    plaqueShape.moveTo(-0.038, 0.022);
    plaqueShape.quadraticCurveTo(0, 0.028, 0.038, 0.022);
    plaqueShape.lineTo(0.034, -0.014);
    plaqueShape.quadraticCurveTo(0, -0.028, -0.034, -0.014);
    plaqueShape.closePath();

    const plaqueGeo = finalizeGeometry(
      new THREE.ExtrudeGeometry(plaqueShape, {
        depth: 0.004,
        bevelEnabled: true,
        bevelThickness: 0.0025,
        bevelSize: 0.0025,
        bevelSegments: 5,
        curveSegments: 32,
      }),
      { groundRange: 0, uvScale: 14 }
    );
    const plaqueGroup = new THREE.Group();
    plaqueGroup.add(new THREE.Mesh(plaqueGeo, mats.verdigrisCopper));
    [-0.026, 0.026].forEach((px) => {
      const pin = new THREE.Mesh(sharedRivetGeo, mats.warmBrass);
      pin.rotation.x = Math.PI * 0.5;
      pin.position.set(px, 0.004, 0.005);
      plaqueGroup.add(pin);
    });
    const plaqueY = 0.685;
    plaqueGroup.position.set(0, plaqueY, radiusAt(plaqueY) + 0.001);
    plaqueGroup.rotation.x = -0.11;
    tertiary.add(plaqueGroup);

    barrel.rotation.y = -0.42; // 龙头与铭牌朝向左前 3/4 主视角
    return barrel;
  }

  /** (B) 半开小木桶 + 包络切线斜靠圆木盖（全高度区间零穿模） */
  function buildHalfOpenCaskWithLid() {
    const caskRoot = new THREE.Group();
    caskRoot.name = 'HalfOpenCaskWithLid';

    const primary = new THREE.Group();
    primary.name = 'Primary_CaskAndLidDisc';
    const secondary = new THREE.Group();
    secondary.name = 'Secondary_HoopsPlanksAndBattens';
    const tertiary = new THREE.Group();
    tertiary.name = 'Tertiary_HandleHoneyAndFasteners';
    caskRoot.add(primary, secondary, tertiary);

    const H = 0.52;
    const rBase = 0.174;
    const bulge = 0.042;
    const radiusAt = (y) => rBase + bulge * Math.sin((y / H) * Math.PI);

    const pts = [
      new THREE.Vector2(0.0, 0.01),
      new THREE.Vector2(rBase - 0.02, 0.01),
      new THREE.Vector2(rBase - 0.014, 0.0),
      new THREE.Vector2(rBase - 0.003, 0.0),
      new THREE.Vector2(rBase + 0.002, 0.007),
    ];
    for (let i = 1; i <= 20; i++) {
      const y = 0.012 + (i / 20) * (H - 0.024);
      pts.push(new THREE.Vector2(radiusAt(y), y));
    }
    pts.push(
      new THREE.Vector2(rBase + 0.002, H - 0.007),
      new THREE.Vector2(rBase - 0.004, H),
      new THREE.Vector2(rBase - 0.018, H),
      new THREE.Vector2(rBase - 0.022, H - 0.005),
      new THREE.Vector2(rBase - 0.022, H - 0.032),
      new THREE.Vector2(rBase - 0.028, H - 0.036),
      new THREE.Vector2(rBase - 0.028, H - 0.155),
      new THREE.Vector2(0.0, H - 0.155)
    );

    const caskGeo = finalizeGeometry(new THREE.LatheGeometry(pts, 56), {
      groundRange: 0.09,
      groundStrength: 0.28,
      cavityFn: (x, y, z) => {
        const r = Math.hypot(x, z);
        return y < H - 0.02 && r < rBase - 0.024 && y > H - 0.16 ? 0.55 : 1.0;
      },
    });
    primary.add(new THREE.Mesh(caskGeo, mats.oakStave));

    const hoopPositions = [0.062, 0.26, 0.456];
    hoopPositions.forEach((hy, idx) => {
      secondary.add(
        createBeveledHoopAssembly(
          radiusAt(hy - 0.015),
          radiusAt(hy + 0.015),
          0.03,
          hy,
          8,
          idx * 0.9 + 0.2
        )
      );
    });

    const innerR = rBase - 0.025;
    [-0.072, -0.022].forEach((zOffset) => {
      const halfChord = Math.sqrt(Math.max(0.002, innerR * innerR - zOffset * zOffset)) - 0.004;
      const plankGeo = finalizeGeometry(
        new RoundedBoxGeometry(halfChord * 2, 0.015, 0.044, 5, 0.004),
        { groundRange: 0 }
      );
      const plank = new THREE.Mesh(plankGeo, mats.chestnutTrim);
      plank.position.set(0, H - 0.026, zOffset);
      plank.rotation.y = -0.35;
      secondary.add(plank);
    });

    const linerGeo = finalizeGeometry(new THREE.SphereGeometry(innerR - 0.003, 40, 24), {
      groundRange: 0,
    });
    linerGeo.scale(1, 0.26, 1);
    const liner = new THREE.Mesh(linerGeo, mats.creamBurlap);
    liner.position.y = H - 0.135;
    tertiary.add(liner);

    const honeyPoolPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(innerR - 0.012, 0),
      new THREE.Vector2(innerR - 0.008, 0.018),
      new THREE.Vector2(innerR - 0.025, 0.028),
      new THREE.Vector2(0.04, 0.024),
      new THREE.Vector2(0, 0.029),
    ];
    const honeyPoolGeo = finalizeGeometry(new THREE.LatheGeometry(honeyPoolPts, 44), {
      groundRange: 0,
    });
    const honeyPool = new THREE.Mesh(honeyPoolGeo, mats.translucentAmberHoney);
    honeyPool.position.y = H - 0.118;
    tertiary.add(honeyPool);

    // --- 斜靠拼板圆木盖：全高度包络切线求解（杜绝任何局部穿模） ---
    const lidRadius = 0.188;
    const lidThick = 0.026;
    const ht = lidThick * 0.5;
    const lidAssy = new THREE.Group();
    lidAssy.name = 'LeaningWoodenLid';

    const lidPts = [
      new THREE.Vector2(0, -ht),
      new THREE.Vector2(lidRadius - 0.01, -ht),
      new THREE.Vector2(lidRadius, -ht * 0.35),
      new THREE.Vector2(lidRadius, ht * 0.35),
      new THREE.Vector2(lidRadius - 0.01, ht),
      new THREE.Vector2(lidRadius - 0.032, ht),
      new THREE.Vector2(lidRadius - 0.038, ht - 0.0035),
      new THREE.Vector2(lidRadius - 0.044, ht),
      new THREE.Vector2(0, ht),
    ];
    const lidDiscGeo = finalizeGeometry(new THREE.LatheGeometry(lidPts, 56), {
      groundRange: 0,
      cavityFn: (x, y, z) => {
        const r = Math.hypot(x, z);
        return Math.abs(r - (lidRadius - 0.038)) < 0.008 && y > 0 ? 0.72 : 1.0;
      },
    });
    lidDiscGeo.rotateX(Math.PI * 0.5);
    lidAssy.add(new THREE.Mesh(lidDiscGeo, mats.oakStave));

    const battenShape = new THREE.Shape();
    const bw = lidRadius * 0.80;
    const bh = 0.020;
    battenShape.moveTo(-bw, -bh * 0.78);
    battenShape.lineTo(bw, -bh * 0.78);
    battenShape.lineTo(bw - 0.012, bh * 0.78);
    battenShape.lineTo(-bw + 0.012, bh * 0.78);
    battenShape.closePath();

    const battenExtrude = finalizeGeometry(
      new THREE.ExtrudeGeometry(battenShape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 6,
        curveSegments: 32,
      }),
      { groundRange: 0, uvScale: 8 }
    );

    [-0.068, 0.068].forEach((by) => {
      const bar = new THREE.Mesh(battenExtrude, mats.chestnutTrim);
      bar.position.set(0, by, ht + 0.001);
      lidAssy.add(bar);

      [-0.105, 0, 0.105].forEach((rx) => {
        const rv = new THREE.Mesh(sharedRivetGeo, mats.warmBrass);
        rv.rotation.x = Math.PI * 0.5;
        rv.position.set(rx, by, ht + 0.016);
        lidAssy.add(rv);
      });
    });

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.044, 0, ht + 0.002),
      new THREE.Vector3(-0.046, 0, ht + 0.026),
      new THREE.Vector3(-0.024, 0, ht + 0.046),
      new THREE.Vector3(0, 0, ht + 0.050),
      new THREE.Vector3(0.024, 0, ht + 0.046),
      new THREE.Vector3(0.046, 0, ht + 0.026),
      new THREE.Vector3(0.044, 0, ht + 0.002),
    ]);
    const handleGeo = finalizeGeometry(new THREE.TubeGeometry(handleCurve, 40, 0.0065, 18, false), {
      groundRange: 0,
    });
    lidAssy.add(new THREE.Mesh(handleGeo, mats.warmBrass));

    [-0.044, 0.044].forEach((hx) => {
      const collar = new THREE.Mesh(sharedScrewGeo, mats.warmBrass);
      collar.scale.setScalar(1.8);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.set(hx, 0, ht + 0.002);
      lidAssy.add(collar);
    });

    // 扫描木盖全高度区间 [0, 2R*cos(alpha)] 的桶身+铁箍外包络，确保最小物理间隙 >= 2mm
    const alpha = THREE.MathUtils.degToRad(20);
    const maxLidHeight = 2 * lidRadius * Math.cos(alpha);
    let sBottom = 0;
    for (let i = 0; i <= 80; i++) {
      const ySample = (i / 80) * maxLidHeight;
      const onHoop = hoopPositions.some((hy) => Math.abs(ySample - hy) <= 0.018);
      const rOuter = radiusAt(ySample) + (onHoop ? 0.0072 : 0);
      sBottom = Math.max(sBottom, rOuter + ySample * Math.tan(alpha));
    }
    sBottom += 0.003; // 补偿底部圆角微落差后仍保有 ~2mm 洁净切线间隙

    const ux = -Math.sin(alpha);
    const uy = Math.cos(alpha);
    const nx = Math.cos(alpha);
    const ny = Math.sin(alpha);
    const centerS = sBottom + lidRadius * ux + ht * nx;
    const centerY = lidRadius * uy + ht * ny;

    // 朝前偏右 67.6° (1.18 rad) 独立展陈：正对 3/4 主镜头，彻底远离左侧陶罐区
    const azimuth = 1.18;
    const dirX = Math.cos(azimuth);
    const dirZ = Math.sin(azimuth);
    lidAssy.position.set(dirX * centerS, centerY, dirZ * centerS);
    lidAssy.rotation.set(0, Math.atan2(dirX, dirZ), 0);
    lidAssy.rotateX(-alpha);

    primary.add(lidAssy);
    caskRoot.updateMatrixWorld(true);
    const lidBox = new THREE.Box3().setFromObject(lidAssy);
    lidAssy.position.y -= lidBox.min.y;

    return caskRoot;
  }

  /** (C) 饱满束口奶油粗麻袋 */
  function buildPlumpBurlapSack() {
    const sackRoot = new THREE.Group();
    sackRoot.name = 'PlumpCreamBurlapSack';

    const primary = new THREE.Group();
    primary.name = 'Primary_PleatedSackBody';
    const secondary = new THREE.Group();
    secondary.name = 'Secondary_TwistedRopeCollar';
    const tertiary = new THREE.Group();
    tertiary.name = 'Tertiary_KnotTailsAndSealTag';
    sackRoot.add(primary, secondary, tertiary);

    const spline = new THREE.SplineCurve([
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.165, 0.0),
      new THREE.Vector2(0.228, 0.045),
      new THREE.Vector2(0.252, 0.145),
      new THREE.Vector2(0.225, 0.265),
      new THREE.Vector2(0.145, 0.345),
      new THREE.Vector2(0.078, 0.395),
      new THREE.Vector2(0.126, 0.468),
      new THREE.Vector2(0.108, 0.502),
      new THREE.Vector2(0.064, 0.448),
      new THREE.Vector2(0.025, 0.415),
      new THREE.Vector2(0.0, 0.412),
    ]);
    const sackPts = spline.getPoints(48);
    sackPts[0].set(0, 0);
    sackPts[1].y = 0;

    const sackGeo = new THREE.LatheGeometry(sackPts, 64);
    const pos = sackGeo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const r = Math.hypot(x, z);

      if (r > 0.001) {
        const theta = Math.atan2(z, x);
        const lift = THREE.MathUtils.smoothstep(y, 0.002, 0.065);
        const cornerBulge = Math.cos(theta * 2.0) * 0.018 * (1.0 - THREE.MathUtils.smoothstep(y, 0.04, 0.30));
        const gatherFolds = Math.sin(theta * 9.0 + 0.4) * 0.0135 * Math.exp(-Math.pow((y - 0.425) / 0.072, 2));
        const sideWelt = Math.exp(-Math.pow(Math.sin(theta), 2) / 0.015) * 0.0055 * (1.0 - THREE.MathUtils.smoothstep(y, 0.32, 0.42));

        const factor = 1.0 + ((cornerBulge + gatherFolds + sideWelt) / r) * lift;
        x = x * factor + 0.016 * THREE.MathUtils.smoothstep(y, 0.02, 0.46);
        z = z * factor;
      }
      pos.setXYZ(i, x, y < 0.003 ? 0 : y, z);
    }

    finalizeGeometry(sackGeo, {
      groundRange: 0.11,
      groundStrength: 0.32,
      cavityFn: (x, y, z) => {
        const neckDist = Math.abs(y - 0.395);
        if (neckDist < 0.045) return 0.68 + (neckDist / 0.045) * 0.32;
        if (y > 0.41 && Math.hypot(x - 0.015, z) < 0.075) return 0.62;
        return 1.0;
      },
    });
    primary.add(new THREE.Mesh(sackGeo, mats.creamBurlap));

    for (let k = 0; k < 3; k++) {
      const ringPts = [];
      const segs = 32;
      const baseR = 0.083 + (k === 1 ? 0.003 : 0);
      const baseY = 0.384 + k * 0.012;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const wave = Math.sin(a * 9.0) * 0.0025;
        ringPts.push(
          new THREE.Vector3(
            0.014 + Math.cos(a) * (baseR + wave),
            baseY + Math.cos(a * 3.0 + k) * 0.002,
            Math.sin(a) * (baseR + wave)
          )
        );
      }
      const ropeCurve = new THREE.CatmullRomCurve3(ringPts, true);
      const ropeGeo = finalizeGeometry(new THREE.TubeGeometry(ropeCurve, 64, 0.0072, 16, true), {
        groundRange: 0,
      });
      secondary.add(new THREE.Mesh(ropeGeo, mats.hempRope));
    }

    const knotGeo = finalizeGeometry(new THREE.TorusKnotGeometry(0.013, 0.0048, 48, 12, 2, 3), {
      groundRange: 0,
    });
    const knot = new THREE.Mesh(knotGeo, mats.hempRope);
    knot.position.set(0.022, 0.394, 0.091);
    tertiary.add(knot);

    [
      [
        new THREE.Vector3(0.022, 0.392, 0.092),
        new THREE.Vector3(0.042, 0.355, 0.135),
        new THREE.Vector3(0.055, 0.295, 0.178),
      ],
      [
        new THREE.Vector3(0.018, 0.390, 0.092),
        new THREE.Vector3(-0.005, 0.345, 0.132),
        new THREE.Vector3(-0.018, 0.278, 0.172),
      ],
    ].forEach((pts) => {
      const tailCurve = new THREE.CatmullRomCurve3(pts);
      const tailGeo = finalizeGeometry(new THREE.TubeGeometry(tailCurve, 32, 0.0055, 14, false), {
        groundRange: 0,
      });
      tertiary.add(new THREE.Mesh(tailGeo, mats.hempRope));
    });

    const sealShape = new THREE.Shape();
    sealShape.absarc(0, 0, 0.019, 0, Math.PI * 2, false);
    const sealGeo = finalizeGeometry(
      new THREE.ExtrudeGeometry(sealShape, {
        depth: 0.004,
        bevelEnabled: true,
        bevelThickness: 0.0025,
        bevelSize: 0.0025,
        bevelSegments: 5,
        curveSegments: 32,
      }),
      { groundRange: 0, uvScale: 20 }
    );
    const sealMesh = new THREE.Mesh(sealGeo, mats.verdigrisCopper);
    sealMesh.position.set(0.055, 0.292, 0.180);
    sealMesh.rotation.set(-0.48, 0.22, 0.15);
    tertiary.add(sealMesh);

    return sackRoot;
  }

  /** (D) 琥珀蜂蜜流釉双陶罐 */
  function buildGlazedCeramicJar(isTall = true) {
    const jarRoot = new THREE.Group();
    jarRoot.name = isTall ? 'TallHoneyCeramicJar' : 'SquatHoneyCeramicJar';

    const primary = new THREE.Group();
    primary.name = 'Primary_ThrownCeramicVessel';
    const secondary = new THREE.Group();
    secondary.name = 'Secondary_HandlesAndClosure';
    const tertiary = new THREE.Group();
    tertiary.name = 'Tertiary_CordKnotsAndFinial';
    jarRoot.add(primary, secondary, tertiary);

    const rawCtrl = isTall
      ? [
          [0.0, 0.008],
          [0.068, 0.008],
          [0.074, 0.0],
          [0.086, 0.0],
          [0.092, 0.018],
          [0.122, 0.095],
          [0.135, 0.205],
          [0.106, 0.285],
          [0.111, 0.294],
          [0.098, 0.304],
          [0.074, 0.338],
          [0.089, 0.366],
          [0.082, 0.378],
          [0.066, 0.372],
          [0.062, 0.345],
          [0.0, 0.345],
        ]
      : [
          [0.0, 0.007],
          [0.066, 0.007],
          [0.072, 0.0],
          [0.084, 0.0],
          [0.090, 0.015],
          [0.126, 0.090],
          [0.120, 0.172],
          [0.096, 0.208],
          [0.101, 0.216],
          [0.078, 0.232],
          [0.088, 0.250],
          [0.078, 0.260],
          [0.064, 0.252],
          [0.060, 0.232],
          [0.0, 0.232],
        ];

    const vesselPts = rawCtrl.map(([x, y]) => new THREE.Vector2(x, y));
    const bodyGeo = finalizeGeometry(new THREE.LatheGeometry(vesselPts, 56), {
      groundRange: 0.07,
      groundStrength: 0.26,
      cavityFn: (x, y) => {
        const neckY = isTall ? 0.338 : 0.232;
        return Math.abs(y - neckY) < 0.02 ? 0.82 : 1.0;
      },
    });
    primary.add(new THREE.Mesh(bodyGeo, mats.honeyCeramic));

    if (isTall) {
      [-1, 1].forEach((side) => {
        const earCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.076, 0.334, 0),
          new THREE.Vector3(side * 0.132, 0.326, 0),
          new THREE.Vector3(side * 0.152, 0.268, 0),
          new THREE.Vector3(side * 0.138, 0.208, 0),
          new THREE.Vector3(side * 0.122, 0.192, 0),
        ]);
        const earGeo = finalizeGeometry(new THREE.TubeGeometry(earCurve, 40, 0.0115, 18, false), {
          groundRange: 0,
        });
        secondary.add(new THREE.Mesh(earGeo, mats.honeyCeramic));
      });

      const capPts = [
        new THREE.Vector2(0.0, 0.398),
        new THREE.Vector2(0.052, 0.396),
        new THREE.Vector2(0.082, 0.384),
        new THREE.Vector2(0.084, 0.362),
        new THREE.Vector2(0.106, 0.332),
        new THREE.Vector2(0.098, 0.328),
        new THREE.Vector2(0.076, 0.355),
        new THREE.Vector2(0.0, 0.355),
      ];
      const capGeo = new THREE.LatheGeometry(capPts, 56);
      const cPos = capGeo.attributes.position;
      for (let i = 0; i < cPos.count; i++) {
        const x = cPos.getX(i);
        const y = cPos.getY(i);
        const z = cPos.getZ(i);
        if (y < 0.358 && Math.hypot(x, z) > 0.078) {
          const ang = Math.atan2(z, x);
          const ruffle = 1.0 + Math.sin(ang * 11.0) * 0.065;
          cPos.setXYZ(i, x * ruffle, y + Math.cos(ang * 11.0) * 0.004, z * ruffle);
        }
      }
      finalizeGeometry(capGeo, { groundRange: 0 });
      secondary.add(new THREE.Mesh(capGeo, mats.creamBurlap));

      [0.358, 0.366].forEach((ry) => {
        const cordGeo = finalizeGeometry(new THREE.TorusGeometry(0.083, 0.0048, 16, 48), {
          groundRange: 0,
        });
        cordGeo.rotateX(Math.PI * 0.5);
        const cord = new THREE.Mesh(cordGeo, mats.hempRope);
        cord.position.y = ry;
        tertiary.add(cord);
      });

      const dripCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.086, 0.330, 0.042),
        new THREE.Vector3(0.105, 0.295, 0.054),
        new THREE.Vector3(0.118, 0.252, 0.062),
      ]);
      const dripGeo = finalizeGeometry(new THREE.TubeGeometry(dripCurve, 28, 0.0065, 16, false), {
        groundRange: 0,
      });
      tertiary.add(new THREE.Mesh(dripGeo, mats.translucentAmberHoney));
    } else {
      const lidPts = [
        new THREE.Vector2(0.0, 0.236),
        new THREE.Vector2(0.062, 0.236),
        new THREE.Vector2(0.064, 0.254),
        new THREE.Vector2(0.084, 0.256),
        new THREE.Vector2(0.086, 0.266),
        new THREE.Vector2(0.078, 0.275),
        new THREE.Vector2(0.022, 0.280),
        new THREE.Vector2(0.0, 0.280),
      ];
      const woodLidGeo = finalizeGeometry(new THREE.LatheGeometry(lidPts, 48), { groundRange: 0 });
      secondary.add(new THREE.Mesh(woodLidGeo, mats.chestnutTrim));

      const finialPts = [
        new THREE.Vector2(0.0, 0.278),
        new THREE.Vector2(0.024, 0.278),
        new THREE.Vector2(0.022, 0.283),
        new THREE.Vector2(0.011, 0.286),
        new THREE.Vector2(0.018, 0.298),
        new THREE.Vector2(0.014, 0.310),
        new THREE.Vector2(0.0, 0.314),
      ];
      const finialGeo = finalizeGeometry(new THREE.LatheGeometry(finialPts, 40), { groundRange: 0 });
      tertiary.add(new THREE.Mesh(finialGeo, mats.warmBrass));
    }

    return jarRoot;
  }

  /** (E) 浅口柳条编织面包篮（含球面贴合欧式割纹面包与粉彩干燥花束） */
  function buildWickerBreadBasket() {
    const basketRoot = new THREE.Group();
    basketRoot.name = 'ShallowWickerBreadBasket';

    const primary = new THREE.Group();
    primary.name = 'Primary_WovenBasketShell';
    const secondary = new THREE.Group();
    secondary.name = 'Secondary_BraidedRimHandlesAndLiner';
    const tertiary = new THREE.Group();
    tertiary.name = 'Tertiary_ArtisanBreadAndPastelFlorals';
    basketRoot.add(primary, secondary, tertiary);

    const scaleX = 1.04;
    const scaleZ = 0.76;

    const shellPts = [
      new THREE.Vector2(0.0, 0.006),
      new THREE.Vector2(0.148, 0.006),
      new THREE.Vector2(0.155, 0.0),
      new THREE.Vector2(0.172, 0.0),
      new THREE.Vector2(0.180, 0.014),
      new THREE.Vector2(0.208, 0.055),
      new THREE.Vector2(0.228, 0.106),
      new THREE.Vector2(0.214, 0.112),
      new THREE.Vector2(0.192, 0.052),
      new THREE.Vector2(0.156, 0.026),
      new THREE.Vector2(0.0, 0.024),
    ];
    const shellGeo = new THREE.LatheGeometry(shellPts, 56);
    shellGeo.scale(scaleX, 1.0, scaleZ);
    finalizeGeometry(shellGeo, {
      groundRange: 0.05,
      groundStrength: 0.26,
      cavityFn: (x, y, z) => (y < 0.08 && Math.hypot(x / scaleX, z / scaleZ) < 0.195 ? 0.74 : 1.0),
    });
    primary.add(new THREE.Mesh(shellGeo, mats.wickerWeave));

    const rimCurvePts = [];
    const rimSegs = 64;
    for (let i = 0; i < rimSegs; i++) {
      const a = (i / rimSegs) * Math.PI * 2;
      const twist = Math.sin(a * 18.0) * 0.0035;
      rimCurvePts.push(
        new THREE.Vector3(
          Math.cos(a) * (0.222 + twist) * scaleX,
          0.110 + Math.cos(a * 18.0) * 0.0025,
          Math.sin(a) * (0.222 + twist) * scaleZ
        )
      );
    }
    const rimCurve = new THREE.CatmullRomCurve3(rimCurvePts, true);
    const rimTubeGeo = finalizeGeometry(new THREE.TubeGeometry(rimCurve, 96, 0.0135, 18, true), {
      groundRange: 0,
    });
    secondary.add(new THREE.Mesh(rimTubeGeo, mats.wickerWeave));

    [-1, 1].forEach((side) => {
      const bx = side * 0.220 * scaleX;
      const earCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(bx * 0.94, 0.104, -0.048),
        new THREE.Vector3(bx * 1.09, 0.146, -0.026),
        new THREE.Vector3(bx * 1.12, 0.156, 0.0),
        new THREE.Vector3(bx * 1.09, 0.146, 0.026),
        new THREE.Vector3(bx * 0.94, 0.104, 0.048),
      ]);
      const earGeo = finalizeGeometry(new THREE.TubeGeometry(earCurve, 36, 0.0085, 16, false), {
        groundRange: 0,
      });
      secondary.add(new THREE.Mesh(earGeo, mats.wickerWeave));
    });

    const clothGeo = new THREE.SphereGeometry(0.198, 48, 32);
    const lPos = clothGeo.attributes.position;
    for (let i = 0; i < lPos.count; i++) {
      let x = lPos.getX(i) * scaleX;
      let y = lPos.getY(i) * 0.22 + 0.062;
      let z = lPos.getZ(i) * scaleZ;
      const ang = Math.atan2(z, x);
      const ripple = Math.sin(ang * 8.0) * 0.006;
      if (z > 0.08 && y > 0.065) {
        y += 0.022 * THREE.MathUtils.smoothstep(z, 0.08, 0.15) + ripple;
        z *= 1.08;
      }
      lPos.setXYZ(i, x, Math.max(0.028, y), z);
    }
    finalizeGeometry(clothGeo, { groundRange: 0 });
    secondary.add(new THREE.Mesh(clothGeo, mats.creamBurlap));

    const breadBaseGeo = (() => {
      const g = new THREE.SphereGeometry(1, 36, 28);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const flatY = y < 0 ? y * 0.45 : y;
        const bump = 1.0 + Math.sin(x * 4.2) * Math.cos(z * 4.2) * 0.035;
        p.setXYZ(i, x * bump, flatY, z * bump);
      }
      return finalizeGeometry(g, { groundRange: 0.4, groundStrength: 0.22 });
    })();

    // 割包面芯：按面包球面曲率自然下弯，消除两端尖角翘出表皮
    const slashShape = new THREE.Shape();
    slashShape.moveTo(-0.54, 0);
    slashShape.quadraticCurveTo(0, 0.15, 0.54, 0);
    slashShape.quadraticCurveTo(0, -0.15, -0.54, 0);
    const rawSlashGeo = new THREE.ExtrudeGeometry(slashShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 5,
      curveSegments: 32,
    });
    rawSlashGeo.rotateX(-Math.PI * 0.5);
    const sPos = rawSlashGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const sx = sPos.getX(i);
      const sy = sPos.getY(i);
      const sz = sPos.getZ(i);
      sPos.setY(i, sy - (0.58 * sx * sx + 0.50 * sz * sz));
    }
    const slashGeo = finalizeGeometry(rawSlashGeo, { groundRange: 0, uvScale: 2 });

    [
      { pos: [-0.068, 0.094, -0.018], sc: [0.094, 0.062, 0.080], ry: 0.34 },
      { pos: [0.068, 0.092, -0.022], sc: [0.102, 0.058, 0.072], ry: -0.48 },
      { pos: [0.008, 0.102, 0.048], sc: [0.086, 0.056, 0.068], ry: 0.16 },
    ].forEach(({ pos, sc, ry }) => {
      const loaf = new THREE.Group();
      const crust = new THREE.Mesh(breadBaseGeo, mats.breadCrust);
      crust.scale.set(...sc);
      loaf.add(crust);

      const score = new THREE.Mesh(slashGeo, mats.creamBurlap);
      score.scale.set(sc[0], sc[1], sc[2]);
      score.position.y = sc[1] * 0.94;
      score.rotation.y = 0.25;
      loaf.add(score);

      loaf.position.set(...pos);
      loaf.rotation.y = ry;
      tertiary.add(loaf);
    });

    const bouquet = new THREE.Group();
    bouquet.position.set(-0.112, 0.116, 0.112);
    bouquet.rotation.y = 0.38;

    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.014, 0.024, 0, 0.058);
    leafShape.quadraticCurveTo(-0.014, 0.024, 0, 0);
    const leafGeo = finalizeGeometry(
      new THREE.ExtrudeGeometry(leafShape, {
        depth: 0.002,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 4,
        curveSegments: 32,
      }),
      { groundRange: 0, uvScale: 18 }
    );

    [
      [new THREE.Vector3(0.03, -0.01, -0.01), new THREE.Vector3(-0.01, 0.012, 0.005), new THREE.Vector3(-0.055, 0.016, 0.018)],
      [new THREE.Vector3(0.03, -0.01, -0.01), new THREE.Vector3(-0.005, 0.015, -0.012), new THREE.Vector3(-0.048, 0.020, -0.018)],
    ].forEach((pts, idx) => {
      const stemCurve = new THREE.CatmullRomCurve3(pts);
      const stemGeo = finalizeGeometry(new THREE.TubeGeometry(stemCurve, 32, 0.0032, 12, false), {
        groundRange: 0,
      });
      bouquet.add(new THREE.Mesh(stemGeo, mats.pastelSage));

      const leaf = new THREE.Mesh(leafGeo, mats.pastelSage);
      leaf.position.copy(pts[1]);
      leaf.rotation.set(0.45 + idx * 0.2, idx * 0.5, Math.PI * 0.42);
      bouquet.add(leaf);
    });

    const petalGeo = finalizeGeometry(new THREE.SphereGeometry(0.0085, 20, 16), { groundRange: 0 });
    petalGeo.scale(1.0, 0.55, 1.35);
    const centerBudGeo = finalizeGeometry(new THREE.SphereGeometry(0.006, 18, 14), { groundRange: 0 });

    const makeBlossom = (petalMat, centerMat) => {
      const flower = new THREE.Group();
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(petalGeo, petalMat);
        petal.position.set(Math.cos(a) * 0.0085, 0, Math.sin(a) * 0.0085);
        petal.rotation.y = -a;
        petal.rotation.x = 0.25;
        flower.add(petal);
      }
      flower.add(new THREE.Mesh(centerBudGeo, centerMat));
      return flower;
    };

    const f1 = makeBlossom(mats.pastelPeach, mats.pastelButter);
    f1.position.set(-0.042, 0.018, 0.015);
    f1.rotation.z = 0.32;

    const f2 = makeBlossom(mats.pastelButter, mats.pastelPeach);
    f2.position.set(-0.046, 0.022, -0.014);
    f2.scale.setScalar(0.88);
    f2.rotation.x = -0.28;

    const f3 = makeBlossom(mats.pastelPeach, mats.pastelButter);
    f3.position.set(-0.020, 0.024, 0.002);
    f3.scale.setScalar(0.82);

    bouquet.add(f1, f2, f3);
    tertiary.add(bouquet);

    return basketRoot;
  }

  // ============================================================================
  // 5. 无遮挡零穿模群组组装 (占地 1.40m x 1.21m，中心对齐原点，全底面贴合 y = 0)
  // ============================================================================
  // 后排左：高直立橡木大桶
  const oakBarrel = buildUprightOakBarrel();
  oakBarrel.position.set(-0.14, 0, -0.30);
  root.add(oakBarrel);

  // 后排右：半开小木桶 + 朝前独立展陈的斜靠木盖（前方无高瓶遮挡）
  const halfCask = buildHalfOpenCaskWithLid();
  halfCask.position.set(0.42, 0, -0.16);
  root.add(halfCask);

  // 前左：饱满束口奶油粗麻袋
  const burlapSack = buildPlumpBurlapSack();
  burlapSack.position.set(-0.44, 0, 0.18);
  burlapSack.rotation.y = 0.45;
  root.add(burlapSack);

  // 中景与前中左：高、矮两只琥珀流釉蜂蜜陶罐成组紧邻面包篮左侧
  const tallJar = buildGlazedCeramicJar(true);
  tallJar.position.set(0.02, 0, 0.14);
  tallJar.rotation.y = 0.42;
  root.add(tallJar);

  const squatJar = buildGlazedCeramicJar(false);
  squatJar.position.set(-0.10, 0, 0.41);
  root.add(squatJar);

  // 前右：低矮浅口柳条面包篮（高仅 11cm，完全不遮挡后方斜靠木盖）
  const breadBasket = buildWickerBreadBasket();
  breadBasket.position.set(0.31, 0, 0.43);
  breadBasket.rotation.y = -0.18;
  root.add(breadBasket);

  // ============================================================================
  // 6. 全局遍历：统一开启双向阴影与法线完整性保障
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

  root.userData.dispose = () => {
    registry.geometries.forEach((g) => g.dispose());
    registry.materials.forEach((m) => m.dispose());
    registry.textures.forEach((t) => t.dispose());
    registry.geometries.clear();
    registry.materials.clear();
    registry.textures.clear();
  };

  return root;
}
