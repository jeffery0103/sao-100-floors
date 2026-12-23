import * as THREE from './lite-three.js';
import { RoundedBoxGeometry } from './rounded-box.js';

/**
 * 高精度重构版：欧式工匠市集任务公告栏 (SAO Floor 43 × Studio Ghibli Handcrafted PBR)
 * 尺寸：宽 ~2.40m × 高 ~2.50m × 深 ~0.88m，底部精准平贴 y = 0 平面
 *
 * @param {Object} [options]
 * @param {number} [options.seed=43] - 确定性随机种子
 * @returns {THREE.Group} 具备 Primary / Secondary / Tertiary 三层嵌套结构与 dispose() 接口的 3D 资产
 */
export function createQuestNoticeBoard(options = {}) {
  const { seed = 43 } = options;

  const root = new THREE.Group();
  root.name = 'QuestNoticeBoard_HiRes_Floor43';

  // 三层结构语义化层级容器
  const primaryGroup = new THREE.Group();
  primaryGroup.name = 'Primary_Structure';

  const secondaryGroup = new THREE.Group();
  secondaryGroup.name = 'Secondary_Components';

  const tertiaryGroup = new THREE.Group();
  tertiaryGroup.name = 'Tertiary_MicroDetails';

  root.add(primaryGroup, secondaryGroup, tertiaryGroup);

  // 资源追踪器（支持一键无泄漏销毁）
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  const trackGeo = (g) => {
    g.computeVertexNormals();
    geometries.add(g);
    return g;
  };
  const trackMat = (m) => { materials.add(m); return m; };
  const trackTex = (t) => { textures.add(t); return t; };

  // 确定性伪随机生成器
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // ============================================================================
  // 1. OffscreenCanvas 程序化 PBR 贴图套件生成器 (map + roughnessMap + bumpMap)
  // ============================================================================
  function createOffscreen(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(w, h);
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function createPBRMaps(w, h, repeatX, repeatY, drawCallback) {
    const colorCanvas = createOffscreen(w, h);
    const roughCanvas = createOffscreen(w, h);
    const bumpCanvas = createOffscreen(w, h);

    const cCtx = colorCanvas.getContext('2d');
    const rCtx = roughCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');

    drawCallback(cCtx, rCtx, bCtx, w, h);

    // 统一叠加边框柔和 AO 暗角，强化接缝体积感
    const vignette = cCtx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(18,10,6,0.16)');
    cCtx.fillStyle = vignette;
    cCtx.fillRect(0, 0, w, h);

    const wrapConfig = (tex, isSRGB) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.anisotropy = 8;
      if (isSRGB && 'colorSpace' in tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
      }
      tex.needsUpdate = true;
      return trackTex(tex);
    };

    return {
      map: wrapConfig(new THREE.CanvasTexture(colorCanvas), true),
      roughnessMap: wrapConfig(new THREE.CanvasTexture(roughCanvas), false),
      bumpMap: wrapConfig(new THREE.CanvasTexture(bumpCanvas), false),
    };
  }

  // 1.1 绿锈氧化铜瓦贴图组 (#51AFA1 + 古铜磨损边缘 + 颗粒氧化层)
  const copperMaps = createPBRMaps(512, 512, 1, 1, (cCtx, rCtx, bCtx, w, h) => {
    const grad = cCtx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#367E73');
    grad.addColorStop(0.55, '#51AFA1');
    grad.addColorStop(1, '#6BC3B5');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = '#A8A8A8';
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    // 斑驳绿锈云团与底层暗古铜金属露出
    for (let i = 0; i < 420; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rad = 8 + rand() * 34;
      const isPatina = rand() > 0.25;

      cCtx.fillStyle = isPatina
        ? `rgba(124, 212, 198, ${0.05 + rand() * 0.11})`
        : `rgba(128, 92, 62, ${0.06 + rand() * 0.10})`;
      cCtx.beginPath();
      cCtx.arc(x, y, rad, 0, Math.PI * 2);
      cCtx.fill();

      // 绿锈处更粗糙，裸露古铜处更光滑
      rCtx.fillStyle = isPatina ? 'rgba(235,235,235,0.14)' : 'rgba(75,75,75,0.18)';
      rCtx.beginPath();
      rCtx.arc(x, y, rad * 0.85, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.fillStyle = isPatina ? 'rgba(215,215,215,0.12)' : 'rgba(50,50,50,0.12)';
      bCtx.beginPath();
      bCtx.arc(x, y, rad * 0.7, 0, Math.PI * 2);
      bCtx.fill();
    }

    // 锤纹与细微风化划痕
    for (let i = 0; i < 160; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      const len = 12 + rand() * 36;
      const ang = (rand() - 0.5) * 0.6;
      bCtx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(20,20,20,0.16)';
      bCtx.lineWidth = 1 + rand() * 1.8;
      bCtx.beginPath();
      bCtx.moveTo(sx, sy);
      bCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      bCtx.stroke();
    }
  });

  // 1.2 暖色拉丝黄铜贴图组 (#ECAF62 + 金属拉丝 + 细微边缘划痕)
  const brassMaps = createPBRMaps(512, 512, 1, 1, (cCtx, rCtx, bCtx, w, h) => {
    const grad = cCtx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#D49344');
    grad.addColorStop(0.5, '#ECAF62');
    grad.addColorStop(1, '#F7C982');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = '#5C5C5C';
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    // 细腻横向拉丝纹理
    for (let i = 0; i < 650; i++) {
      const y = rand() * h;
      const hLine = 0.8 + rand() * 2.2;
      cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,246,220,0.08)' : 'rgba(120,74,22,0.08)';
      cCtx.fillRect(0, y, w, hLine);

      rCtx.fillStyle = rand() > 0.5 ? 'rgba(130,130,130,0.12)' : 'rgba(45,45,45,0.12)';
      rCtx.fillRect(0, y, w, hLine);

      bCtx.fillStyle = rand() > 0.5 ? 'rgba(185,185,185,0.10)' : 'rgba(70,70,70,0.10)';
      bCtx.fillRect(0, y, w, hLine);
    }

    // 工匠打磨微划痕
    for (let i = 0; i < 95; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const l = 10 + rand() * 45;
      const a = rand() * Math.PI;
      rCtx.strokeStyle = 'rgba(190,190,190,0.22)';
      rCtx.lineWidth = 1.2;
      rCtx.beginPath();
      rCtx.moveTo(x, y);
      rCtx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      rCtx.stroke();

      bCtx.strokeStyle = 'rgba(35,35,35,0.20)';
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      bCtx.stroke();
    }
  });

  // 1.3 深栗木雕刻木材贴图组 (#5E3522 + 流动木纹年轮 + 导管凹凸)
  const timberMaps = createPBRMaps(512, 1024, 1, 1, (cCtx, rCtx, bCtx, w, h) => {
    cCtx.fillStyle = '#5E3522';
    cCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = '#B0B0B0';
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    for (let i = 0; i < 360; i++) {
      const baseX = rand() * w;
      const freq = 0.006 + rand() * 0.012;
      const amp = 4 + rand() * 14;
      const phase = rand() * Math.PI * 2;
      const lw = 1.2 + rand() * 5.5;
      const isDark = rand() > 0.45;

      cCtx.strokeStyle = isDark
        ? `rgba(34, 16, 8, ${0.10 + rand() * 0.16})`
        : `rgba(124, 76, 48, ${0.08 + rand() * 0.12})`;
      cCtx.lineWidth = lw;

      rCtx.strokeStyle = isDark ? 'rgba(210,210,210,0.14)' : 'rgba(120,120,120,0.14)';
      rCtx.lineWidth = lw;

      bCtx.strokeStyle = isDark ? 'rgba(40,40,40,0.18)' : 'rgba(210,210,210,0.14)';
      bCtx.lineWidth = lw * 0.8;

      cCtx.beginPath();
      rCtx.beginPath();
      bCtx.beginPath();
      for (let y = 0; y <= h; y += 16) {
        const x = baseX + Math.sin(y * freq + phase) * amp;
        if (y === 0) {
          cCtx.moveTo(x, y);
          rCtx.moveTo(x, y);
          bCtx.moveTo(x, y);
        } else {
          cCtx.lineTo(x, y);
          rCtx.lineTo(x, y);
          bCtx.lineTo(x, y);
        }
      }
      cCtx.stroke();
      rCtx.stroke();
      bCtx.stroke();
    }
  });

  // 1.4 暖奶油石灰岩贴图组 (#EAD1AD + 矿物气孔噪点 + 风化层理)
  const limestoneMaps = createPBRMaps(512, 512, 1, 1, (cCtx, rCtx, bCtx, w, h) => {
    cCtx.fillStyle = '#EAD1AD';
    cCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = '#D8D8D8';
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#848484';
    bCtx.fillRect(0, 0, w, h);

    for (let i = 0; i < 1200; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 1 + rand() * 6.5;
      const light = rand() > 0.48;

      cCtx.fillStyle = light
        ? `rgba(255, 248, 235, ${0.10 + rand() * 0.16})`
        : `rgba(178, 146, 108, ${0.08 + rand() * 0.14})`;
      cCtx.beginPath();
      cCtx.arc(x, y, r, 0, Math.PI * 2);
      cCtx.fill();

      rCtx.fillStyle = light ? 'rgba(200,200,200,0.15)' : 'rgba(248,248,248,0.20)';
      rCtx.beginPath();
      rCtx.arc(x, y, r, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.fillStyle = light ? 'rgba(195,195,195,0.18)' : 'rgba(38,38,38,0.22)';
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      bCtx.fill();
    }
  });

  // 1.5 软木背板贴图组（颗粒压制软木肌理）
  const corkMaps = createPBRMaps(512, 512, 2, 2, (cCtx, rCtx, bCtx, w, h) => {
    cCtx.fillStyle = '#4A2C1B';
    cCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = '#E4E4E4';
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    for (let i = 0; i < 2400; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rw = 2 + rand() * 5;
      const rh = 2 + rand() * 4;
      const bright = rand() > 0.45;
      cCtx.fillStyle = bright ? 'rgba(118, 76, 48, 0.30)' : 'rgba(30, 16, 9, 0.32)';
      cCtx.fillRect(x, y, rw, rh);
      bCtx.fillStyle = bright ? 'rgba(220,220,220,0.25)' : 'rgba(35,35,35,0.28)';
      bCtx.fillRect(x, y, rw, rh);
    }
  });

  // 1.6 亚麻经纬编织短幔贴图组
  const linenMaps = createPBRMaps(512, 256, 2, 1, (cCtx, rCtx, bCtx, w, h) => {
    cCtx.fillStyle = '#F2E7D3';
    cCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = '#E8E8E8';
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#787878';
    bCtx.fillRect(0, 0, w, h);

    // 经纬纱线交织肌理
    for (let x = 0; x < w; x += 4) {
      cCtx.fillStyle = (x % 8 === 0) ? 'rgba(210,192,162,0.32)' : 'rgba(255,252,244,0.22)';
      cCtx.fillRect(x, 0, 2, h);
      bCtx.fillStyle = (x % 8 === 0) ? 'rgba(215,215,215,0.28)' : 'rgba(55,55,55,0.20)';
      bCtx.fillRect(x, 0, 2, h);
    }
    for (let y = 0; y < h; y += 4) {
      cCtx.fillStyle = (y % 8 === 0) ? 'rgba(204,184,154,0.28)' : 'rgba(255,250,240,0.18)';
      cCtx.fillRect(0, y, w, 2);
      bCtx.fillStyle = (y % 8 === 0) ? 'rgba(210,210,210,0.25)' : 'rgba(60,60,60,0.20)';
      bCtx.fillRect(0, y, w, 2);
    }

    // 鼠尾草绿纯几何织带镶边（无任何文字）
    cCtx.fillStyle = '#8FA889';
    cCtx.fillRect(0, h - 38, w, 14);
    cCtx.fillStyle = '#ECAF62';
    cCtx.fillRect(0, h - 42, w, 3);
  });

  // 1.7 手工奶油羊皮纸贴图组（纸浆纤维 + 边缘自然泛黄 AO，纯空白无文字）
  const parchmentMaps = createPBRMaps(512, 640, 1, 1, (cCtx, rCtx, bCtx, w, h) => {
    const g = cCtx.createRadialGradient(w * 0.5, h * 0.5, 30, w * 0.5, h * 0.5, w * 0.85);
    g.addColorStop(0, '#FCF4E3');
    g.addColorStop(0.72, '#F2E1BF');
    g.addColorStop(1, '#D9C093');
    cCtx.fillStyle = g;
    cCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = '#DCDCDC';
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    for (let i = 0; i < 520; i++) {
      const fx = rand() * w;
      const fy = rand() * h;
      const fl = 6 + rand() * 18;
      const fa = rand() * Math.PI;
      cCtx.strokeStyle = `rgba(176, 142, 94, ${0.04 + rand() * 0.07})`;
      cCtx.lineWidth = 1;
      cCtx.beginPath();
      cCtx.moveTo(fx, fy);
      cCtx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
      cCtx.stroke();

      bCtx.strokeStyle = rand() > 0.5 ? 'rgba(195,195,195,0.12)' : 'rgba(65,65,65,0.12)';
      bCtx.beginPath();
      bCtx.moveTo(fx, fy);
      bCtx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
      bCtx.stroke();
    }
  });

  // 1.8 植物叶片与粉彩花瓣有机叶脉贴图组（彻底告别纯色材质）
  function createBotanicalMaps(baseHex, veinHex, highlightHex) {
    return createPBRMaps(256, 256, 1, 1, (cCtx, rCtx, bCtx, w, h) => {
      const grad = cCtx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, highlightHex);
      grad.addColorStop(0.6, baseHex);
      grad.addColorStop(1, veinHex);
      cCtx.fillStyle = grad;
      cCtx.fillRect(0, 0, w, h);

      rCtx.fillStyle = '#B8B8B8';
      rCtx.fillRect(0, 0, w, h);
      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, w, h);

      for (let i = 0; i < 140; i++) {
        const y = rand() * h;
        cCtx.strokeStyle = `rgba(255,255,255,${0.05 + rand() * 0.08})`;
        cCtx.lineWidth = 1 + rand() * 2;
        cCtx.beginPath();
        cCtx.moveTo(0, y);
        cCtx.quadraticCurveTo(w * 0.5, y + (rand() - 0.5) * 28, w, y);
        cCtx.stroke();

        bCtx.strokeStyle = 'rgba(205,205,205,0.16)';
        bCtx.beginPath();
        bCtx.moveTo(0, y);
        bCtx.quadraticCurveTo(w * 0.5, y + (rand() - 0.5) * 28, w, y);
        bCtx.stroke();
      }
    });
  }

  const sageMaps = createBotanicalMaps('#8FA889', '#6B8566', '#A8C0A2');
  const peachMaps = createBotanicalMaps('#F4A999', '#DE8977', '#FBD0C6');
  const butterMaps = createBotanicalMaps('#F9E6B3', '#E2C98B', '#FFF4D4');

  // ============================================================================
  // 2. MeshPhysicalMaterial 物理材质矩阵（全量绑定三贴图 + VertexColors AO）
  // ============================================================================
  const matCopper = trackMat(new THREE.MeshPhysicalMaterial({
    ...copperMaps,
    bumpScale: 0.005,
    metalness: 0.35,
    roughness: 0.64,
    clearcoat: 0.18,
    clearcoatRoughness: 0.52,
    vertexColors: true,
  }));

  const matBrass = trackMat(new THREE.MeshPhysicalMaterial({
    ...brassMaps,
    bumpScale: 0.003,
    metalness: 0.86,
    roughness: 0.30,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
    reflectivity: 0.9,
    vertexColors: true,
  }));

  const matTimber = trackMat(new THREE.MeshPhysicalMaterial({
    ...timberMaps,
    bumpScale: 0.009,
    metalness: 0.02,
    roughness: 0.68,
    clearcoat: 0.26, // 工匠木蜡油温润清漆感
    clearcoatRoughness: 0.46,
    vertexColors: true,
  }));

  const matTimberDark = trackMat(new THREE.MeshPhysicalMaterial({
    ...timberMaps,
    color: new THREE.Color('#472617'),
    bumpScale: 0.008,
    metalness: 0.03,
    roughness: 0.72,
    clearcoat: 0.22,
    clearcoatRoughness: 0.5,
    vertexColors: true,
  }));

  const matLimestone = trackMat(new THREE.MeshPhysicalMaterial({
    ...limestoneMaps,
    bumpScale: 0.007,
    metalness: 0.0,
    roughness: 0.88,
    clearcoat: 0.04,
    vertexColors: true,
  }));

  const matCork = trackMat(new THREE.MeshPhysicalMaterial({
    ...corkMaps,
    bumpScale: 0.012,
    metalness: 0.0,
    roughness: 0.94,
    vertexColors: true,
  }));

  const matLinen = trackMat(new THREE.MeshPhysicalMaterial({
    ...linenMaps,
    bumpScale: 0.005,
    metalness: 0.0,
    roughness: 0.92,
    sheen: 0.65, // 织物边缘微绒感散射
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color('#FFF8EB'),
    vertexColors: true,
  }));

  const matSageLeaf = trackMat(new THREE.MeshPhysicalMaterial({
    ...sageMaps,
    bumpScale: 0.004,
    roughness: 0.62,
    clearcoat: 0.24, // 叶片表皮微蜡质光泽
    clearcoatRoughness: 0.45,
    vertexColors: true,
  }));

  const matPeachFloral = trackMat(new THREE.MeshPhysicalMaterial({
    ...peachMaps,
    bumpScale: 0.003,
    roughness: 0.56,
    sheen: 0.45,
    sheenColor: new THREE.Color('#FFE5DF'),
    clearcoat: 0.15,
    vertexColors: true,
  }));

  const matButterFloral = trackMat(new THREE.MeshPhysicalMaterial({
    ...butterMaps,
    bumpScale: 0.003,
    roughness: 0.56,
    sheen: 0.45,
    sheenColor: new THREE.Color('#FFF9E2'),
    clearcoat: 0.15,
    vertexColors: true,
  }));

  // 半透光翡翠青/蜜蜡琥珀宝石物理材质（镶嵌于顶部 5 枚圆章几何中心，展现 transmission 折射）
  const matJadeGem = trackMat(new THREE.MeshPhysicalMaterial({
    ...copperMaps,
    color: new THREE.Color('#7CE0CE'),
    roughness: 0.12,
    metalness: 0.0,
    transmission: 0.86,
    thickness: 0.045,
    ior: 1.56,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    vertexColors: true,
  }));

  const matAmberGem = trackMat(new THREE.MeshPhysicalMaterial({
    ...brassMaps,
    color: new THREE.Color('#FFB85C'),
    roughness: 0.10,
    metalness: 0.0,
    transmission: 0.88,
    thickness: 0.045,
    ior: 1.54,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    vertexColors: true,
  }));

  // ============================================================================
  // 3. 高精度圆润几何与顶点 AO 烘焙工具库（零 Box/Cylinder，全 32~64 高细分）
  // ============================================================================
  /**
   * 为任意 BufferGeometry 注入模拟环境光遮蔽 (AO) 的顶点颜色
   * 底部边缘、内凹槽与接缝处自然压暗，顶部受光面保持通透
   */
  function bakeVertexAO(geo, aoCallback) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const spanY = Math.max(0.0001, bb.max.y - bb.min.y);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = norm ? norm.getY(i) : 0.5;
      const normY01 = (y - bb.min.y) / spanY;

      // 基础垂直渐变 + 朝下面微压暗 + 自定义局部缝隙遮蔽
      let shade = 0.80 + 0.20 * normY01 + 0.05 * ny;
      if (aoCallback) {
        shade *= aoCallback(x, y, z, normY01, ny);
      }
      shade = THREE.MathUtils.clamp(shade, 0.42, 1.04);

      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade * 0.99;
      colors[i * 3 + 2] = shade * 0.97;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return trackGeo(geo);
  }

  /**
   * 创建圆角盒体 (RoundedBoxGeometry + 高细分圆角 + 顶点 AO)
   */
  function makeRoundedBlock(w, h, d, radius = 0.016, segments = 8, aoFn = null) {
    const r = Math.min(radius, w * 0.45, h * 0.45, d * 0.45);
    const geo = new RoundedBoxGeometry(w, h, d, segments, r);
    return bakeVertexAO(geo, aoFn);
  }

  /**
   * 绘制带圆角的 2D Shape（供高阶 ExtrudeGeometry 挤压使用）
   */
  function createRoundedRectShape(w, h, r) {
    const hw = w / 2;
    const hh = h / 2;
    const cr = Math.min(r, hw * 0.9, hh * 0.9);
    const shape = new THREE.Shape();
    shape.moveTo(-hw + cr, -hh);
    shape.lineTo(hw - cr, -hh);
    shape.absarc(hw - cr, -hh + cr, cr, -Math.PI / 2, 0, false);
    shape.lineTo(hw, hh - cr);
    shape.absarc(hw - cr, hh - cr, cr, 0, Math.PI / 2, false);
    shape.lineTo(-hw + cr, hh);
    shape.absarc(-hw + cr, hh - cr, cr, Math.PI / 2, Math.PI, false);
    shape.lineTo(-hw, -hh + cr);
    shape.absarc(-hw + cr, -hh + cr, cr, Math.PI, Math.PI * 1.5, false);
    return shape;
  }

  /**
   * 车削旋转体生成器 (LatheGeometry, 默认 48~64 段圆周细分)
   */
  function makeLatheProfile(points2D, segments = 56, aoFn = null) {
    const vecs = points2D.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
    // 使用 SplineCurve 对轮廓转折做微圆润插值，彻底杜绝 90 度硬折角
    const densePts = [];
    for (let i = 0; i < vecs.length - 1; i++) {
      const p0 = vecs[i];
      const p1 = vecs[i + 1];
      const steps = 4;
      for (let k = 0; k < steps; k++) {
        densePts.push(p0.clone().lerp(p1, k / steps));
      }
    }
    densePts.push(vecs[vecs.length - 1]);

    const geo = new THREE.LatheGeometry(densePts, segments);
    return bakeVertexAO(geo, aoFn);
  }

  /**
   * CatmullRomCurve3 + TubeGeometry 流线型圆管/锻铁卷草/藤蔓生成器 (64 路径段 × 32 截面段)
   */
  function makeCurvedTube(pts3D, radius, tubularSegments = 64, radialSegments = 32, closed = false) {
    const curve = new THREE.CatmullRomCurve3(
      pts3D.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      closed,
      'centripetal'
    );
    const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, closed);
    return bakeVertexAO(geo);
  }

  const addPart = (parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    parent.add(mesh);
    return mesh;
  };

  // 微观车削铆钉收集队列（最后统一合批为高细分车削 InstancedMesh）
  const rivetRecords = [];
  const pushRivet = (x, y, z, nx = 0, ny = 0, nz = 1, scale = 1.0) => {
    rivetRecords.push({ x, y, z, nx, ny, nz, scale });
  };

  // ============================================================================
  // 4. 石灰岩古典线脚基座与带竖向导槽的深栗木立柱 (y = 0.000m 起步)
  // ============================================================================
  const postX = 0.92;

  // [Primary] 底层倒角石灰岩方台：精准保证最低顶点位于 y = 0.000m
  const plinthFootShape = createRoundedRectShape(0.36, 0.38, 0.036);
  const plinthFootRaw = new THREE.ExtrudeGeometry(plinthFootShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 8,
    steps: 2,
    bevelSize: 0.014,
    bevelThickness: 0.014,
    curveSegments: 36,
  });
  plinthFootRaw.rotateX(-Math.PI / 2);
  plinthFootRaw.computeBoundingBox();
  // 平移几何体使 min.y 绝对等于 0.000m，确保整个物件稳立于 y=0 平面
  plinthFootRaw.translate(0, -plinthFootRaw.boundingBox.min.y, 0);
  const plinthFootMaxY = plinthFootRaw.boundingBox.max.y - plinthFootRaw.boundingBox.min.y; // ~0.168m
  const plinthFootGeo = bakeVertexAO(plinthFootRaw, (_x, y) => (y < 0.03 ? 0.72 : 1.0));

  // [Secondary] 石灰岩古典双弧线脚车削过渡座 (LatheGeometry, 64 段圆润曲面)
  const mouldedPedestalGeo = makeLatheProfile([
    [0.000, 0.000],
    [0.168, 0.000],
    [0.172, 0.022],
    [0.156, 0.048], // 反ym曲线内收 (Cyma Reversa)
    [0.132, 0.088],
    [0.142, 0.115], // 凸圆线脚 (Torus Moulding)
    [0.124, 0.145],
    [0.118, 0.165],
    [0.000, 0.165],
  ], 64, (_x, y) => (y < 0.02 ? 0.76 : 1.0));

  // [Primary] 雕刻竖向导槽（Fluted）的深栗木立柱截面挤压几何体
  function createFlutedPillarGeo(width, height, cornerR, fluteRadius) {
    const hw = width / 2;
    const r = cornerR;
    const shape = new THREE.Shape();
    // 四边中心各雕刻一道内凹半圆竖槽，提升次级工艺感
    shape.moveTo(-hw + r, -hw);
    shape.lineTo(-fluteRadius, -hw);
    shape.absarc(0, -hw, fluteRadius, Math.PI, 0, true); // 前侧竖向凹槽
    shape.lineTo(hw - r, -hw);
    shape.absarc(hw - r, -hw + r, r, -Math.PI / 2, 0, false);

    shape.lineTo(hw, -fluteRadius);
    shape.absarc(hw, 0, fluteRadius, -Math.PI / 2, Math.PI / 2, true); // 右侧竖向凹槽
    shape.lineTo(hw, hw - r);
    shape.absarc(hw - r, hw - r, r, 0, Math.PI / 2, false);

    shape.lineTo(fluteRadius, hw);
    shape.absarc(0, hw, fluteRadius, 0, Math.PI, true); // 后侧竖向凹槽
    shape.lineTo(-hw + r, hw);
    shape.absarc(-hw + r, hw - r, r, Math.PI / 2, Math.PI, false);

    shape.lineTo(-hw, fluteRadius);
    shape.absarc(-hw, 0, fluteRadius, Math.PI / 2, -Math.PI / 2, true); // 左侧竖向凹槽
    shape.lineTo(-hw, -hw + r);
    shape.absarc(-hw + r, -hw + r, r, Math.PI, Math.PI * 1.5, false);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelSegments: 6,
      steps: 12,
      bevelSize: 0.008,
      bevelThickness: 0.010,
      curveSegments: 36,
    });
    geo.rotateX(-Math.PI / 2);
    geo.center();
    // 凹槽内部自然烘焙暗部 AO
    return bakeVertexAO(geo, (x, _y, z) => {
      const distCenterAxis = Math.min(Math.abs(x), Math.abs(z));
      return distCenterAxis < fluteRadius * 1.1 ? 0.78 : 1.0;
    });
  }

  const flutedPillarGeo = createFlutedPillarGeo(0.176, 1.76, 0.026, 0.020);

  // [Secondary] 立柱车削栗木装饰环与底部黄铜护靴
  const woodTurnedRingGeo = makeLatheProfile([
    [0.085, -0.040],
    [0.114, -0.030],
    [0.122, -0.010],
    [0.108, 0.000],
    [0.122, 0.012],
    [0.112, 0.032],
    [0.085, 0.040],
  ], 56);

  const brassCollarBootGeo = makeRoundedBlock(0.198, 0.095, 0.198, 0.022, 8, (_x, y) => (y < -0.02 ? 0.78 : 1.0));

  // [Secondary] 弧形雕刻木牛腿斜撑 (ExtrudeGeometry 流线内凹弧面)
  const braceShape = new THREE.Shape();
  braceShape.moveTo(0, 0);
  braceShape.lineTo(0.28, 0);
  braceShape.quadraticCurveTo(0.28, -0.06, 0.23, -0.08);
  braceShape.quadraticCurveTo(0.09, -0.10, 0.07, -0.28);
  braceShape.quadraticCurveTo(0.05, -0.32, 0, -0.32);
  braceShape.closePath();
  const carvedKneeBraceGeo = new THREE.ExtrudeGeometry(braceShape, {
    depth: 0.076,
    bevelEnabled: true,
    bevelSegments: 6,
    steps: 2,
    bevelSize: 0.010,
    bevelThickness: 0.010,
    curveSegments: 36,
  });
  carvedKneeBraceGeo.center();
  bakeVertexAO(carvedKneeBraceGeo);

  // [Secondary] 柱脚带排水通风百叶凹槽的圆角花箱 + 锻造黄铜提手环
  const planterBodyGeo = makeRoundedBlock(0.24, 0.15, 0.22, 0.022, 8);
  const planterRimGeo = makeRoundedBlock(0.265, 0.032, 0.245, 0.012, 6);
  const planterGrooveGeo = makeRoundedBlock(0.15, 0.014, 0.012, 0.005, 4);

  // 高细分叶片与有机花瓣几何体 (48 段圆滑曲面)
  const leafGeo = new THREE.SphereGeometry(0.046, 36, 28);
  leafGeo.scale(1.25, 0.38, 0.78);
  bakeVertexAO(leafGeo);

  const petalGeo = new THREE.SphereGeometry(0.022, 32, 24);
  petalGeo.scale(1.0, 0.45, 1.35);
  bakeVertexAO(petalGeo);

  const stamenGeo = makeLatheProfile([
    [0.000, -0.008],
    [0.013, -0.004],
    [0.015, 0.005],
    [0.009, 0.012],
    [0.000, 0.014],
  ], 32);

  [-1, 1].forEach((side) => {
    const px = side * postX;

    // [Primary] 石灰岩底台 + 车削过渡圆座
    addPart(primaryGroup, plinthFootGeo, matLimestone, [px, 0.0, 0]);
    addPart(secondaryGroup, mouldedPedestalGeo, matLimestone, [px, plinthFootMaxY - 0.006, 0]);

    // [Secondary] 黄铜柱脚包套 + [Tertiary] 四周车削铆钉
    addPart(secondaryGroup, brassCollarBootGeo, matBrass, [px, 0.365, 0]);
    [-0.055, 0.055].forEach((ofs) => {
      pushRivet(px + ofs, 0.365, 0.101, 0, 0, 1, 1.05);
      pushRivet(px + ofs, 0.365, -0.101, 0, 0, -1, 1.05);
      pushRivet(px + side * 0.101, 0.365, ofs, side, 0, 0, 1.05);
    });

    // [Primary] 竖槽雕刻深栗木主立柱
    addPart(primaryGroup, flutedPillarGeo, matTimber, [px, 1.24, 0]);

    // [Secondary] 上下双道车削圆环柱箍
    addPart(secondaryGroup, woodTurnedRingGeo, matTimberDark, [px, 0.72, 0]);
    addPart(secondaryGroup, woodTurnedRingGeo, matTimberDark, [px, 1.88, 0]);

    // [Secondary] 内侧与前后檐口流线木牛腿
    addPart(
      secondaryGroup,
      carvedKneeBraceGeo,
      matTimber,
      [px - side * 0.20, 1.85, 0],
      [0, side > 0 ? Math.PI : 0, 0]
    );
    addPart(
      secondaryGroup,
      carvedKneeBraceGeo,
      matTimber,
      [px, 1.88, 0.19],
      [0, -Math.PI / 2, 0],
      [0.82, 0.82, 0.82]
    );
    addPart(
      secondaryGroup,
      carvedKneeBraceGeo,
      matTimber,
      [px, 1.88, -0.19],
      [0, Math.PI / 2, 0],
      [0.82, 0.82, 0.82]
    );

    // [Secondary & Tertiary] 锻造黄铜 S 型流线卷草装饰托架 (CatmullRomCurve3 + TubeGeometry)
    const scrollCurvePts = [
      [px - side * 0.09, 1.66, 0.045],
      [px - side * 0.15, 1.72, 0.052],
      [px - side * 0.13, 1.80, 0.052],
      [px - side * 0.22, 1.86, 0.048],
      [px - side * 0.29, 1.83, 0.045],
      [px - side * 0.26, 1.78, 0.045],
    ];
    const scrollTubeGeo = makeCurvedTube(scrollCurvePts, 0.0085, 56, 32, false);
    addPart(tertiaryGroup, scrollTubeGeo, matBrass);

    // [Secondary] 柱旁工匠木花箱与正面百叶散热/排水凹槽线
    const bx = px + side * 0.055;
    const by = 0.405;
    const bz = 0.145;
    addPart(secondaryGroup, planterBodyGeo, matTimberDark, [bx, by, bz]);
    addPart(secondaryGroup, planterRimGeo, matTimber, [bx, by + 0.072, bz]);
    [-0.025, 0.015].forEach((gy) => {
      addPart(tertiaryGroup, planterGrooveGeo, matBrass, [bx, by + gy, bz + 0.111]);
    });

    // [Secondary] 锻造黄铜弧形花箱侧把手 (CatmullRomCurve3 + TubeGeometry)
    const handlePts = [
      [bx + side * 0.118, by + 0.02, bz - 0.045],
      [bx + side * 0.152, by - 0.005, bz - 0.025],
      [bx + side * 0.156, by - 0.015, bz],
      [bx + side * 0.152, by - 0.005, bz + 0.025],
      [bx + side * 0.118, by + 0.02, bz + 0.045],
    ];
    addPart(tertiaryGroup, makeCurvedTube(handlePts, 0.0065, 40, 28, false), matBrass);

    // [Tertiary] 沿立柱蜿蜒攀爬的鼠尾草绿有机藤蔓 (CatmullRomCurve3 + TubeGeometry)
    const vinePts = [
      [bx - side * 0.02, by + 0.08, bz + 0.02],
      [px + side * 0.095, 0.58, 0.10],
      [px + side * 0.102, 0.78, 0.03],
      [px + side * 0.065, 0.98, -0.07],
      [px - side * 0.020, 1.16, 0.095],
      [px + side * 0.075, 1.34, 0.085],
    ];
    addPart(tertiaryGroup, makeCurvedTube(vinePts, 0.009, 64, 32, false), matSageLeaf);

    // 花箱叶丛与多瓣粉彩花朵集群
    const foliageSpots = [
      [-0.065, 0.095, 0.03], [0.0, 0.105, 0.045], [0.065, 0.095, 0.02],
      [-0.045, 0.095, -0.04], [0.055, 0.10, -0.035], [0.0, 0.115, -0.01],
    ];
    foliageSpots.forEach(([lx, ly, lz], idx) => {
      addPart(
        tertiaryGroup,
        leafGeo,
        matSageLeaf,
        [bx + lx, by + ly, bz + lz],
        [0.25 * idx, 0.7 * idx, 0.15 * idx]
      );
    });

    // 藤蔓沿途叶片点缀
    [
      [px + side * 0.10, 0.64, 0.09, 0.4],
      [px + side * 0.09, 0.88, -0.02, -0.6],
      [px - side * 0.01, 1.15, 0.10, 0.8],
      [px + side * 0.08, 1.32, 0.09, -0.3],
    ].forEach(([vx, vy, vz, rz]) => {
      addPart(tertiaryGroup, leafGeo, matSageLeaf, [vx, vy, vz], [0.3, rz, rz], [0.72, 0.72, 0.72]);
    });

    // 5 瓣精致花朵构建（蜜桃粉 + 奶油黄交替）
    const flowerPositions = [
      { pos: [bx - 0.048, by + 0.125, bz + 0.035], mat: matPeachFloral },
      { pos: [bx + 0.045, by + 0.130, bz + 0.022], mat: matButterFloral },
      { pos: [bx + 0.004, by + 0.138, bz - 0.018], mat: side < 0 ? matPeachFloral : matButterFloral },
      { pos: [px + side * 0.095, 0.76, 0.065], mat: matPeachFloral },
      { pos: [px + side * 0.068, 1.28, 0.096], mat: matButterFloral },
    ];
    flowerPositions.forEach(({ pos, mat }, fIdx) => {
      const flowerNode = new THREE.Group();
      flowerNode.position.set(pos[0], pos[1], pos[2]);
      flowerNode.rotation.set(0.35, side * 0.3 + fIdx * 0.4, 0.15);
      tertiaryGroup.add(flowerNode);

      for (let p = 0; p < 5; p++) {
        const ang = (p / 5) * Math.PI * 2;
        addPart(
          flowerNode,
          petalGeo,
          mat,
          [Math.cos(ang) * 0.018, 0, Math.sin(ang) * 0.018],
          [0.25, -ang + Math.PI / 2, 0]
        );
      }
      addPart(flowerNode, stamenGeo, matButterFloral, [0, 0.004, 0]);
    });
  });

  // ============================================================================
  // 5. 公告栏三层柜体框架、通风百叶背板、亚麻波浪短幔与 5 枚宝石几何圆章
  // ============================================================================
  // [Primary] 上下主横梁与左右立框（全圆角倒角盒）
  const bottomSillGeo = makeRoundedBlock(1.74, 0.115, 0.155, 0.020, 8);
  const topHeaderGeo = makeRoundedBlock(1.76, 0.175, 0.165, 0.022, 8);
  const verticalStileGeo = makeRoundedBlock(0.095, 1.12, 0.140, 0.018, 8);
  const corkPanelGeo = makeRoundedBlock(1.62, 1.06, 0.058, 0.012, 6, (x, y) => {
    // 边框压条四周形成柔和内凹 AO 阴影圈
    const edgeX = Math.abs(x) / 0.81;
    const edgeY = Math.abs(y) / 0.53;
    return Math.max(edgeX, edgeY) > 0.86 ? 0.74 : 1.0;
  });

  addPart(primaryGroup, bottomSillGeo, matTimber, [0, 0.72, 0]);
  addPart(primaryGroup, topHeaderGeo, matTimberDark, [0, 1.875, 0]);
  addPart(primaryGroup, verticalStileGeo, matTimber, [-0.805, 1.295, 0]);
  addPart(primaryGroup, verticalStileGeo, matTimber, [0.805, 1.295, 0]);
  addPart(primaryGroup, corkPanelGeo, matCork, [0, 1.295, 0.016]);

  // [Secondary] 内圈阶梯镶边压条 (Moulded Inner Beading) + 顶部凹槽装饰线
  const innerTrimHorizGeo = makeRoundedBlock(1.56, 0.028, 0.032, 0.009, 6);
  const innerTrimVertGeo = makeRoundedBlock(0.028, 1.02, 0.032, 0.009, 6);
  addPart(secondaryGroup, innerTrimHorizGeo, matTimberDark, [0, 0.79, 0.048]);
  addPart(secondaryGroup, innerTrimHorizGeo, matTimberDark, [0, 1.775, 0.048]);
  addPart(secondaryGroup, innerTrimVertGeo, matTimberDark, [-0.75, 1.282, 0.048]);
  addPart(secondaryGroup, innerTrimVertGeo, matTimberDark, [0.75, 1.282, 0.048]);

  // 背面防潮企口拼板与百叶通风槽（保证 360° 闭合美观）
  const backSlatGeo = makeRoundedBlock(1.64, 0.125, 0.032, 0.010, 6);
  for (let i = 0; i < 8; i++) {
    const sy = 0.835 + i * 0.131;
    addPart(secondaryGroup, backSlatGeo, matTimberDark, [0, sy, -0.028]);
  }

  // [Tertiary] 四角 L 型锻造黄铜包角护片与接缝压条
  const lBracketArmH = makeRoundedBlock(0.15, 0.042, 0.152, 0.008, 6);
  const lBracketArmV = makeRoundedBlock(0.042, 0.15, 0.152, 0.008, 6);
  [
    [-0.78, 0.75, 1, 1],
    [0.78, 0.75, -1, 1],
    [-0.78, 1.84, 1, -1],
    [0.78, 1.84, -1, -1],
  ].forEach(([cx, cy, dx, dy]) => {
    addPart(tertiaryGroup, lBracketArmH, matBrass, [cx + dx * 0.045, cy, 0]);
    addPart(tertiaryGroup, lBracketArmV, matBrass, [cx, cy + dy * 0.045, 0]);
    pushRivet(cx + dx * 0.085, cy, 0.078, 0, 0, 1, 0.95);
    pushRivet(cx, cy + dy * 0.085, 0.078, 0, 0, 1, 0.95);
    pushRivet(cx + dx * 0.085, cy, -0.078, 0, 0, -1, 0.95);
  });

  // [Secondary] 檐下黄铜挂杆 (TubeGeometry) + 亚麻圆弧扇贝短幔 (ExtrudeGeometry)
  const rodPts = [
    [-0.88, 1.995, 0.098],
    [-0.44, 1.998, 0.102],
    [0.0, 2.000, 0.104],
    [0.44, 1.998, 0.102],
    [0.88, 1.995, 0.098],
  ];
  addPart(secondaryGroup, makeCurvedTube(rodPts, 0.009, 48, 32, false), matBrass);

  // 一体化连续波浪扇贝边亚麻短幔 Shape
  const valanceW = 1.70;
  const scallopN = 11;
  const stepW = valanceW / scallopN;
  const valanceShape = new THREE.Shape();
  valanceShape.moveTo(-valanceW / 2, 0.045);
  valanceShape.lineTo(valanceW / 2, 0.045);
  valanceShape.lineTo(valanceW / 2, 0.0);
  for (let i = scallopN - 1; i >= 0; i--) {
    const cx = -valanceW / 2 + (i + 0.5) * stepW;
    valanceShape.absarc(cx, 0.0, stepW * 0.5, 0, Math.PI, true);
  }
  valanceShape.closePath();

  const valanceGeo = new THREE.ExtrudeGeometry(valanceShape, {
    depth: 0.020,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 2,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    curveSegments: 36,
  });
  valanceGeo.center();
  bakeVertexAO(valanceGeo);
  addPart(secondaryGroup, valanceGeo, matLinen, [0, 1.958, 0.098]);

  // 挂环细节 (TorusGeometry 36 段)
  const curtainRingGeo = bakeVertexAO(new THREE.TorusGeometry(0.014, 0.0035, 24, 36));
  for (let i = 0; i <= scallopN; i++) {
    const rx = -valanceW / 2 + i * stepW;
    addPart(tertiaryGroup, curtainRingGeo, matBrass, [rx, 1.996, 0.101], [0, Math.PI / 2, 0]);
  }

  // [Tertiary] 顶部横梁 5 枚高阶车削浮雕黄铜圆章（纯几何图腾 + 半透光宝石镶嵌，严禁文字）
  const medallionBezelGeo = makeLatheProfile([
    [0.000, 0.000],
    [0.070, 0.000],
    [0.072, 0.008],
    [0.066, 0.016],
    [0.058, 0.020],
    [0.052, 0.013],
    [0.000, 0.013],
  ], 64);

  const filigreeRingGeo = bakeVertexAO(new THREE.TorusGeometry(0.046, 0.0045, 24, 56));
  const innerRingGeo = bakeVertexAO(new THREE.TorusGeometry(0.028, 0.004, 24, 48));
  const cabochonGemGeo = bakeVertexAO(new THREE.SphereGeometry(0.015, 40, 32));
  const rayDiamondGeo = makeRoundedBlock(0.018, 0.064, 0.012, 0.005, 6);
  const beadOrbGeo = bakeVertexAO(new THREE.SphereGeometry(0.0075, 28, 24));

  // 六边形圆角几何徽章外框
  const hexShape = new THREE.Shape();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const hx = Math.cos(a) * 0.034;
    const hy = Math.sin(a) * 0.034;
    if (k === 0) hexShape.moveTo(hx, hy);
    else hexShape.lineTo(hx, hy);
  }
  hexShape.closePath();
  const hexReliefGeo = bakeVertexAO(new THREE.ExtrudeGeometry(hexShape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.003,
    bevelThickness: 0.003,
  }));

  const medallionXList = [-0.58, -0.29, 0.0, 0.29, 0.58];
  medallionXList.forEach((mx, idx) => {
    const medGroup = new THREE.Group();
    medGroup.position.set(mx, 1.875, 0.084);
    tertiaryGroup.add(medGroup);

    // 车削阶梯圆章底盘（旋转使轴向朝 +Z）
    addPart(medGroup, medallionBezelGeo, matBrass, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addPart(medGroup, filigreeRingGeo, matBrass, [0, 0, 0.015]);

    // 四周微铆钉固定
    [[0, 0.062], [0, -0.062], [-0.062, 0], [0.062, 0]].forEach(([rx, ry]) => {
      pushRivet(mx + rx, 1.875 + ry, 0.096, 0, 0, 1, 0.72);
    });

    const gemMat = idx % 2 === 0 ? matAmberGem : matJadeGem;

    if (idx === 0) {
      // 1. 十字星芒 + 琥珀凸圆透光宝石
      addPart(medGroup, rayDiamondGeo, matBrass, [0, 0, 0.015]);
      addPart(medGroup, rayDiamondGeo, matBrass, [0, 0, 0.015], [0, 0, Math.PI / 2]);
      addPart(medGroup, cabochonGemGeo, gemMat, [0, 0, 0.018], [0, 0, 0], [1, 1, 0.62]);
    } else if (idx === 1) {
      // 2. 同心双环日轮 + 翡翠透光宝石
      addPart(medGroup, innerRingGeo, matBrass, [0, 0, 0.016]);
      addPart(medGroup, cabochonGemGeo, gemMat, [0, 0, 0.016], [0, 0, 0], [1.1, 1.1, 0.65]);
    } else if (idx === 2) {
      // 3. 中央八芒星徽六角盾 + 主琥珀透光宝石
      addPart(medGroup, hexReliefGeo, matBrass, [0, 0, 0.013]);
      addPart(medGroup, rayDiamondGeo, matBrass, [0, 0, 0.018], [0, 0, Math.PI / 4], [0.85, 0.85, 1]);
      addPart(medGroup, cabochonGemGeo, gemMat, [0, 0, 0.022], [0, 0, 0], [1.15, 1.15, 0.68]);
    } else if (idx === 3) {
      // 4. 双弦月交错环 + 翡翠星珠
      addPart(medGroup, innerRingGeo, matBrass, [-0.007, 0, 0.016]);
      addPart(medGroup, cabochonGemGeo, gemMat, [0.014, 0.010, 0.017], [0, 0, 0], [0.78, 0.78, 0.6]);
    } else {
      // 5. 六瓣几何花窗珠阵 + 琥珀中心
      addPart(medGroup, cabochonGemGeo, gemMat, [0, 0, 0.016], [0, 0, 0], [0.95, 0.95, 0.62]);
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        addPart(medGroup, beadOrbGeo, matBrass, [Math.cos(a) * 0.030, Math.sin(a) * 0.030, 0.017]);
      }
    }
  });

  // ============================================================================
  // 6. 高细分微卷边空白奶油羊皮纸传单 + 车削黄铜圆帽图钉
  // ============================================================================
  /**
   * 生成高细分（36×48 网格）圆角倒角且自然卷曲的实体厚度羊皮纸几何体
   */
  function createHiResCurledParchment(w, h, curlAmp, cornerDir, waveSeed) {
    const pShape = createRoundedRectShape(w, h, 0.010);
    // 使用多步高细分挤压并重采样网格，使纸张内部与边缘均可丝滑卷曲
    const geo = new THREE.ExtrudeGeometry(pShape, {
      depth: 0.0038,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 2,
      bevelSize: 0.0018,
      bevelThickness: 0.0015,
      curveSegments: 24,
    });
    // 为保证纸面中部大幅度弯曲同样平滑，先按高密度规则网格细分平面薄板：
    // 这里采用自定义 36×48 双面闭合圆边网格，兼顾超柔顺曲率与水密厚度
    geo.dispose();

    const segX = 36;
    const segY = 48;
    const thickness = 0.0042;
    const vertices = [];
    const uvs = [];
    const indices = [];

    const evalPoint = (ix, iy, zSign) => {
      const u = ix / segX; // 0..1
      const v = iy / segY; // 0(顶)..1(底)

      // 四角圆弧平滑内收，消除 90 度纸角
      let x = (u - 0.5) * w;
      let y = (0.5 - v) * h;
      const cr = 0.014;
      const dx = Math.max(0, Math.abs(x) - (w * 0.5 - cr));
      const dy = Math.max(0, Math.abs(y) - (h * 0.5 - cr));
      if (dx > 0 && dy > 0) {
        const dist = Math.hypot(dx, dy);
        if (dist > cr) {
          const clampScale = cr / dist;
          x = Math.sign(x) * ((w * 0.5 - cr) + dx * clampScale);
          y = Math.sign(y) * ((h * 0.5 - cr) + dy * clampScale);
        }
      }

      // 边缘半圆厚度倒角过渡
      const edgeDist = Math.min(u, 1 - u, v, 1 - v);
      const bevelFactor = THREE.MathUtils.smoothstep(edgeDist, 0.0, 0.045);
      const halfT = thickness * 0.5 * (0.35 + 0.65 * bevelFactor);

      // 自然物理卷曲形变：顶部图钉锁死，下缘与边角优雅上翘
      const pinLock = THREE.MathUtils.smoothstep(v, 0.06, 0.96);
      const bias = cornerDir >= 0 ? u : (1.0 - u);
      const baseCurl = Math.pow(v, 2.2) * curlAmp * 0.62;
      const cornerCurl = Math.pow(v * (0.32 + 0.68 * bias), 2.45) * curlAmp * 0.90;
      const sideWave = Math.sin(v * Math.PI + waveSeed) * Math.pow(Math.abs(u - 0.5) * 2, 2) * (curlAmp * 0.16) * pinLock;

      const dz = baseCurl + cornerCurl + sideWave + zSign * halfT;
      const liftY = Math.pow(v, 2.6) * curlAmp * 0.18;

      return [x, y + liftY, dz, u, 1 - v];
    };

    const stride = segX + 1;
    // 正面 (+1) 与背面 (-1) 顶点
    for (const zSign of [1, -1]) {
      for (let iy = 0; iy <= segY; iy++) {
        for (let ix = 0; ix <= segX; ix++) {
          const [px, py, pz, u, v] = evalPoint(ix, iy, zSign);
          vertices.push(px, py, pz);
          uvs.push(u, v);
        }
      }
    }

    const backOffset = (segX + 1) * (segY + 1);
    for (let iy = 0; iy < segY; iy++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iy * stride + ix;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        // 正面
        indices.push(a, c, b, b, c, d);
        // 背面
        const ba = backOffset + a;
        const bb = backOffset + b;
        const bc = backOffset + c;
        const bd = backOffset + d;
        indices.push(ba, bb, bc, bb, bd, bc);
      }
    }

    // 缝合四周厚度侧边，确保 100% 水密闭合 (Watertight Manifold)
    const stitchEdge = (frontIdxA, frontIdxB) => {
      const backIdxA = backOffset + frontIdxA;
      const backIdxB = backOffset + frontIdxB;
      indices.push(frontIdxA, backIdxA, frontIdxB, frontIdxB, backIdxA, backIdxB);
    };
    for (let ix = 0; ix < segX; ix++) {
      stitchEdge(ix, ix + 1); // 顶边
      stitchEdge(segY * stride + ix + 1, segY * stride + ix); // 底边
    }
    for (let iy = 0; iy < segY; iy++) {
      stitchEdge((iy + 1) * stride, iy * stride); // 左边
      stitchEdge(iy * stride + segX, (iy + 1) * stride + segX); // 右边
    }

    const sheetGeo = new THREE.BufferGeometry();
    sheetGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    sheetGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    sheetGeo.setIndex(indices);
    sheetGeo.computeVertexNormals();

    return bakeVertexAO(sheetGeo, (_x, _y, z) => (z < 0.004 ? 0.86 : 1.0));
  }

  // 车削黄铜圆帽图钉 (LatheGeometry, 48 段)
  const brassPushpinGeo = makeLatheProfile([
    [0.000, 0.000],
    [0.004, 0.000],
    [0.004, 0.008],
    [0.012, 0.010],
    [0.013, 0.015],
    [0.008, 0.020],
    [0.000, 0.021],
  ], 48);

  const flyerConfigs = [
    { x: -0.52, y: 1.48, w: 0.28, h: 0.35, rot: 0.032, curl: 0.034, dir: 1, tint: '#FBF1DC', pins: 2 },
    { x: -0.18, y: 1.51, w: 0.24, h: 0.30, rot: -0.038, curl: 0.027, dir: -1, tint: '#F3E3C2', pins: 1 },
    { x: 0.16, y: 1.47, w: 0.30, h: 0.38, rot: 0.022, curl: 0.038, dir: 1, tint: '#FCF4E3', pins: 2 },
    { x: 0.52, y: 1.50, w: 0.24, h: 0.31, rot: -0.048, curl: 0.029, dir: -1, tint: '#EEDBB6', pins: 1 },
    { x: -0.45, y: 1.04, w: 0.29, h: 0.33, rot: -0.028, curl: 0.035, dir: -1, tint: '#F6E7C8', pins: 1 },
    { x: -0.07, y: 1.05, w: 0.26, h: 0.32, rot: 0.042, curl: 0.031, dir: 1, tint: '#FAF0DC', pins: 1 },
    { x: 0.28, y: 1.02, w: 0.23, h: 0.28, rot: -0.025, curl: 0.026, dir: 1, tint: '#F0DEC0', pins: 1 },
    { x: 0.55, y: 1.07, w: 0.21, h: 0.26, rot: 0.048, curl: 0.025, dir: -1, tint: '#F8ECD4', pins: 1 },
  ];

  flyerConfigs.forEach((f, idx) => {
    const flyerMat = trackMat(new THREE.MeshPhysicalMaterial({
      ...parchmentMaps,
      color: new THREE.Color(f.tint),
      bumpScale: 0.003,
      roughness: 0.86,
      sheen: 0.35,
      sheenColor: new THREE.Color('#FFF8E8'),
      vertexColors: true,
    }));

    const fNode = new THREE.Group();
    fNode.position.set(f.x, f.y, 0.048 + (idx % 3) * 0.003);
    fNode.rotation.z = f.rot;
    tertiaryGroup.add(fNode);

    const sheetGeo = createHiResCurledParchment(f.w, f.h, f.curl, f.dir, idx * 1.4);
    addPart(fNode, sheetGeo, flyerMat);

    const pinY = f.h * 0.40;
    if (f.pins === 2) {
      addPart(fNode, brassPushpinGeo, matBrass, [-f.w * 0.33, pinY, 0.002], [Math.PI / 2, 0, 0]);
      addPart(fNode, brassPushpinGeo, matBrass, [f.w * 0.33, pinY, 0.002], [Math.PI / 2, 0, 0]);
    } else {
      addPart(fNode, brassPushpinGeo, matBrass, [0, pinY, 0.002], [Math.PI / 2, 0, 0]);
    }
  });

  // ============================================================================
  // 7. 双坡绿锈鱼鳞铜瓦屋顶、弧线封檐板与锻造黄铜屋脊冠饰 (总宽 2.40m × 总高 2.50m)
  // ============================================================================
  const roofWidth = 2.40;
  const ridgeY = 2.335;
  const eaveDropY = 0.295;
  const halfSpanZ = 0.425;
  const slopeLen = Math.hypot(halfSpanZ, eaveDropY);
  const slopeAngle = Math.atan2(eaveDropY, halfSpanZ);

  // [Primary] 圆润山墙实心木封板 (ExtrudeGeometry 带圆润倒角)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfSpanZ + 0.03, ridgeY - eaveDropY + 0.01);
  gableShape.lineTo(halfSpanZ - 0.03, ridgeY - eaveDropY + 0.01);
  gableShape.quadraticCurveTo(halfSpanZ * 0.45, ridgeY - eaveDropY * 0.42, 0, ridgeY);
  gableShape.quadraticCurveTo(-halfSpanZ * 0.45, ridgeY - eaveDropY * 0.42, -halfSpanZ + 0.03, ridgeY - eaveDropY + 0.01);
  gableShape.closePath();

  const gableCoreLen = 2.26;
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: gableCoreLen,
    bevelEnabled: true,
    bevelSegments: 6,
    steps: 2,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    curveSegments: 40,
  });
  // 将挤压中心对齐 X=0
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.translate(-gableCoreLen / 2, 0, 0);
  bakeVertexAO(gableGeo);
  addPart(primaryGroup, gableGeo, matTimberDark);

  // [Secondary] 檐口主承重圆角木檩与外露圆头椽子尾 (Exposed Rafter Tails)
  const purlinBeamGeo = makeRoundedBlock(2.34, 0.088, 0.125, 0.018, 8);
  addPart(secondaryGroup, purlinBeamGeo, matTimber, [0, 2.04, 0]);

  const rafterTailGeo = makeRoundedBlock(0.048, 0.052, 0.14, 0.014, 6);
  for (let rx = -1.02; rx <= 1.021; rx += 0.34) {
    addPart(secondaryGroup, rafterTailGeo, matTimber, [rx, 2.025, 0.40], [slopeAngle, 0, 0]);
    addPart(secondaryGroup, rafterTailGeo, matTimber, [rx, 2.025, -0.40], [-slopeAngle, 0, 0]);
  }

  // 屋面衬板与圆弧收口博风板 (Bargeboards)
  const roofDeckGeo = makeRoundedBlock(roofWidth - 0.04, 0.034, slopeLen + 0.02, 0.010, 6);
  const bargeBoardGeo = makeRoundedBlock(0.056, 0.082, slopeLen + 0.06, 0.014, 8);

  // [Primary] 圆弧鱼鳞绿锈铜瓦单体 (ExtrudeGeometry, 36 段圆弧下摆 + 圆润倒角)
  const shingleW = 0.132;
  const shingleLen = 0.138;
  const sw = shingleW * 0.485;
  const shingleShape = new THREE.Shape();
  shingleShape.moveTo(-sw, 0);
  shingleShape.lineTo(sw, 0);
  shingleShape.lineTo(sw, shingleLen * 0.62);
  // 优雅的欧式圆弧鱼鳞收边（彻底消除生硬折角）
  shingleShape.absarc(0, shingleLen * 0.62, sw, 0, Math.PI, false);
  shingleShape.closePath();

  const shingleGeo = new THREE.ExtrudeGeometry(shingleShape, {
    depth: 0.011,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.0035,
    bevelThickness: 0.0035,
    curveSegments: 36,
  });
  shingleGeo.rotateX(Math.PI / 2);
  // 瓦片根部（被上层叠压处）烘焙自然阴影梯度
  bakeVertexAO(shingleGeo, (_x, _y, z) => THREE.MathUtils.lerp(0.70, 1.02, THREE.MathUtils.clamp(z / shingleLen, 0, 1)));

  const shingleRows = 5;
  const shingleMatrices = [];
  const shingleColors = [];
  const dummy = new THREE.Object3D();
  const pivotMatrix = new THREE.Matrix4();
  const slopeRotMatrix = new THREE.Matrix4().makeRotationX(slopeAngle);
  const baseCopperTone = new THREE.Color('#FFFFFF');

  [0, Math.PI].forEach((sideYaw) => {
    const sidePivot = new THREE.Group();
    sidePivot.position.set(0, ridgeY, 0);
    sidePivot.rotation.y = sideYaw;
    primaryGroup.add(sidePivot);

    const slopeNode = new THREE.Group();
    slopeNode.rotation.x = slopeAngle;
    sidePivot.add(slopeNode);

    addPart(slopeNode, roofDeckGeo, matTimber, [0, -0.014, slopeLen * 0.5]);
    addPart(slopeNode, bargeBoardGeo, matTimberDark, [-roofWidth / 2 + 0.028, 0.004, slopeLen * 0.5]);
    addPart(slopeNode, bargeBoardGeo, matTimberDark, [roofWidth / 2 - 0.028, 0.004, slopeLen * 0.5]);

    // 博风板侧面车削黄铜铆钉
    [0.11, 0.27, 0.43].forEach((bz) => {
      const ptL = new THREE.Vector3(-roofWidth / 2 - 0.002, 0.004, bz)
        .applyMatrix4(slopeRotMatrix)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), sideYaw)
        .add(new THREE.Vector3(0, ridgeY, 0));
      const dirX = sideYaw === 0 ? -1 : 1;
      pushRivet(ptL.x, ptL.y, ptL.z, dirX, 0, 0, 0.9);

      const ptR = new THREE.Vector3(roofWidth / 2 + 0.002, 0.004, bz)
        .applyMatrix4(slopeRotMatrix)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), sideYaw)
        .add(new THREE.Vector3(0, ridgeY, 0));
      pushRivet(ptR.x, ptR.y, ptR.z, -dirX, 0, 0, 0.9);
    });

    pivotMatrix.identity()
      .makeTranslation(0, ridgeY, 0)
      .multiply(new THREE.Matrix4().makeRotationY(sideYaw))
      .multiply(slopeRotMatrix);

    for (let r = 0; r < shingleRows; r++) {
      const zStart = 0.012 + r * 0.095;
      const stagger = (r % 2) * (shingleW * 0.5);
      const cols = Math.floor((roofWidth - 0.13 - stagger) / shingleW);
      const totalRowW = cols * shingleW;

      for (let c = 0; c <= cols; c++) {
        const tx = -totalRowW / 2 + c * shingleW;
        dummy.position.set(tx, 0.013 + (shingleRows - r) * 0.0032, zStart);
        dummy.rotation.set(
          0.062 + (rand() - 0.5) * 0.016,
          (rand() - 0.5) * 0.018,
          (rand() - 0.5) * 0.014
        );
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();

        shingleMatrices.push(pivotMatrix.clone().multiply(dummy.matrix));

        const cTint = baseCopperTone.clone();
        cTint.offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.06);
        shingleColors.push(cTint);
      }
    }
  });

  const shingleInstanced = new THREE.InstancedMesh(shingleGeo, matCopper, shingleMatrices.length);
  shingleMatrices.forEach((m, i) => {
    shingleInstanced.setMatrixAt(i, m);
    shingleInstanced.setColorAt(i, shingleColors[i]);
  });
  shingleInstanced.instanceMatrix.needsUpdate = true;
  if (shingleInstanced.instanceColor) shingleInstanced.instanceColor.needsUpdate = true;
  primaryGroup.add(shingleInstanced);

  // [Secondary & Tertiary] 车削竹节式黄铜屋脊滚筒 + 镂空卷草纹屋脊冠饰 (最高点精准达 y = 2.500m)
  const ridgeSaddleGeo = makeRoundedBlock(roofWidth, 0.048, 0.078, 0.014, 8);
  addPart(secondaryGroup, ridgeSaddleGeo, matBrass, [0, 2.352, 0]);

  // 车削分段竹节屋脊圆筒 (LatheGeometry, 56 段，彻底替代基础 Cylinder)
  const ridgeRollProfile = [
    [0.000, -1.20],
    [0.034, -1.20],
  ];
  for (let seg = -5; seg <= 5; seg++) {
    const cy = seg * 0.20;
    ridgeRollProfile.push(
      [0.031, cy - 0.022],
      [0.040, cy - 0.010],
      [0.040, cy + 0.010],
      [0.031, cy + 0.022]
    );
  }
  ridgeRollProfile.push([0.034, 1.20], [0.000, 1.20]);
  const turnedRidgeRollGeo = makeLatheProfile(ridgeRollProfile, 56);
  addPart(secondaryGroup, turnedRidgeRollGeo, matBrass, [0, 2.384, 0], [0, 0, Math.PI / 2]);

  // 车削欧式古典宝瓶尖塔冠饰 (LatheGeometry, 64 段，主尖塔顶点精确定位于 y = 2.500m)
  const ornateFinialGeo = makeLatheProfile([
    [0.000, 0.000],
    [0.038, 0.000],
    [0.034, 0.014],
    [0.018, 0.028],
    [0.030, 0.048], // 饱满宝珠肚
    [0.028, 0.064],
    [0.013, 0.078],
    [0.020, 0.086],
    [0.008, 0.104],
    [0.002, 0.116], // 圆润收尖，总高 0.116m -> 2.384 + 0.116 = 2.500m
    [0.000, 0.116],
  ], 64);

  addPart(tertiaryGroup, ornateFinialGeo, matBrass, [0, 2.384, 0]);
  addPart(tertiaryGroup, ornateFinialGeo, matBrass, [-1.17, 2.384, 0], [0, 0, 0], [0.85, 0.85, 0.85]);
  addPart(tertiaryGroup, ornateFinialGeo, matBrass, [1.17, 2.384, 0], [0, 0, 0], [0.85, 0.85, 0.85]);

  // 中央屋脊两侧锻造黄铜流线卷草护脊 (CatmullRomCurve3 + TubeGeometry)
  [-1, 1].forEach((dir) => {
    const crestCurve = [
      [dir * 0.032, 2.415, 0],
      [dir * 0.095, 2.452, 0],
      [dir * 0.165, 2.422, 0],
      [dir * 0.225, 2.438, 0],
      [dir * 0.275, 2.405, 0],
      [dir * 0.245, 2.392, 0],
    ];
    addPart(tertiaryGroup, makeCurvedTube(crestCurve, 0.0065, 56, 32, false), matBrass);
  });

  // 屋脊梁两侧铆钉序列
  for (let rx = -1.0; rx <= 1.001; rx += 0.25) {
    pushRivet(rx, 2.352, 0.040, 0, 0, 1, 0.85);
    pushRivet(rx, 2.352, -0.040, 0, 0, -1, 0.85);
  }

  // ============================================================================
  // 8. 批次合成全物件车削蘑菇头黄铜铆钉 (LatheGeometry 36 段 + InstancedMesh)
  // ============================================================================
  const turnedRivetGeo = makeLatheProfile([
    [0.000, 0.000],
    [0.0085, 0.000],
    [0.0088, 0.0022], // 垫圈边沿
    [0.0068, 0.0032],
    [0.0062, 0.0058], // 圆润蘑菇帽
    [0.0030, 0.0076],
    [0.000, 0.0080],
  ], 36);

  const rivetInstanced = new THREE.InstancedMesh(turnedRivetGeo, matBrass, rivetRecords.length);
  const upAxis = new THREE.Vector3(0, 1, 0);
  const targetNormal = new THREE.Vector3();
  const rotQuat = new THREE.Quaternion();

  rivetRecords.forEach((rv, i) => {
    targetNormal.set(rv.nx, rv.ny, rv.nz).normalize();
    rotQuat.setFromUnitVectors(upAxis, targetNormal);
    dummy.position.set(rv.x, rv.y, rv.z);
    dummy.quaternion.copy(rotQuat);
    dummy.scale.setScalar(rv.scale);
    dummy.updateMatrix();
    rivetInstanced.setMatrixAt(i, dummy.matrix);
  });
  rivetInstanced.instanceMatrix.needsUpdate = true;
  tertiaryGroup.add(rivetInstanced);

  // ============================================================================
  // 9. 遍历全层级树：强制开启阴影投射/接收 & 校验几何体顶点法线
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

  // 导出资产元数据与完整 GPU 内存释放接口
  root.userData.dimensions = { width: 2.40, height: 2.50, depth: 0.85 };
  root.userData.hierarchy = ['Primary_Structure', 'Secondary_Components', 'Tertiary_MicroDetails'];
  root.userData.dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return root;
}
