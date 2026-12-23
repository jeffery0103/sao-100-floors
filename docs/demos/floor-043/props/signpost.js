import * as THREE from './lite-three.js';
import { RoundedBoxGeometry } from './rounded-box.js';

/**
 * 高精度奇幻欧风工匠市集指路牌生成函数 (~3.00m 高，底部贴齐 y = 0)
 * 严格遵循：无直角倒角曲面、32~96 高细分、Primary/Secondary/Tertiary 三层嵌套、
 * OffscreenCanvas 三通道程序化贴图、MeshPhysicalMaterial、顶点 AO 与全阴影法线。
 *
 * @param {Object} [options]
 * @param {boolean} [options.includeFloralAccents=true] 是否生成底座攀爬藤蔓与粉彩立体花簇
 * @param {boolean} [options.includeLinenPennant=true] 是否在顶层指针下挂载编织亚麻微垂帘
 * @param {number} [options.seed=43] 固定随机种子，确保程序化纹理与细节可复现
 * @returns {THREE.Group}
 */
export function createFantasySignpost(options = {}) {
  const {
    includeFloralAccents = true,
    includeLinenPennant = true,
    seed = 43,
  } = options;

  const root = new THREE.Group();
  root.name = 'FantasyArtisanSignpost_HiRes';
  root.position.set(0, 0, 0);

  // 资源追踪集合（供一键释放 GPU 内存）
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  const trackGeo = (geo) => {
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

  // --- 确定性伪随机数生成器 ---
  let prngState = seed >>> 0;
  const rand = () => {
    prngState = (prngState * 1664525 + 1013904223) >>> 0;
    return prngState / 4294967296;
  };

  // --- OffscreenCanvas 工厂（自动兼容无 DOM / 浏览器环境） ---
  const createCanvas = (w, h) => {
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(w, h);
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  const buildTextureSet = (drawFn, size = 512, repeatX = 1, repeatY = 1) => {
    const colorCanvas = createCanvas(size, size);
    const roughCanvas = createCanvas(size, size);
    const bumpCanvas = createCanvas(size, size);

    const cCtx = colorCanvas.getContext('2d');
    const rCtx = roughCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');

    drawFn(cCtx, rCtx, bCtx, size);

    const setupTex = (canvas, isColor = false) => {
      const tex = trackTex(new THREE.CanvasTexture(canvas));
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.anisotropy = 8;
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    return {
      map: setupTex(colorCanvas, true),
      roughnessMap: setupTex(roughCanvas, false),
      bumpMap: setupTex(bumpCanvas, false),
    };
  };

  // ============================================================================
  // 1. OffscreenCanvas 程序化 PBR 三通道纹理生成（map / roughnessMap / bumpMap）
  // ============================================================================

  // (A) 暖米色风化石灰岩 (#EAD1AD) + 缝隙微孔凹凸与边缘暗角
  const limestoneTex = buildTextureSet((cCtx, rCtx, bCtx, s) => {
    cCtx.fillStyle = '#EAD1AD';
    cCtx.fillRect(0, 0, s, s);
    rCtx.fillStyle = '#D6D6D6';
    rCtx.fillRect(0, 0, s, s);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, s, s);

    // 层积岩柔和云絮渐变
    for (let i = 0; i < 45; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const rad = 30 + rand() * 90;
      const grad = cCtx.createRadialGradient(x, y, 2, x, y, rad);
      grad.addColorStop(0, rand() > 0.5 ? 'rgba(206, 177, 138, 0.16)' : 'rgba(252, 239, 218, 0.18)');
      grad.addColorStop(1, 'rgba(234, 209, 173, 0)');
      cCtx.fillStyle = grad;
      cCtx.fillRect(0, 0, s, s);
    }

    // 石材颗粒与风化微凹坑
    for (let i = 0; i < 2200; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const r = 0.6 + rand() * 2.6;
      const isPit = rand() > 0.45;
      cCtx.fillStyle = isPit ? 'rgba(182, 152, 114, 0.22)' : 'rgba(255, 245, 228, 0.22)';
      cCtx.beginPath();
      cCtx.arc(x, y, r, 0, Math.PI * 2);
      cCtx.fill();

      rCtx.fillStyle = isPit ? 'rgba(245, 245, 245, 0.32)' : 'rgba(175, 175, 175, 0.25)';
      rCtx.fillRect(x, y, r * 1.4, r * 1.4);

      bCtx.fillStyle = isPit ? 'rgba(65, 65, 65, 0.45)' : 'rgba(195, 195, 195, 0.32)';
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();
    }

    // 底部与顶部微弱 AO 渐变
    const aoGrad = cCtx.createLinearGradient(0, 0, 0, s);
    aoGrad.addColorStop(0, 'rgba(92, 70, 46, 0.18)');
    aoGrad.addColorStop(0.18, 'rgba(92, 70, 46, 0)');
    aoGrad.addColorStop(0.84, 'rgba(92, 70, 46, 0)');
    aoGrad.addColorStop(1, 'rgba(78, 58, 38, 0.24)');
    cCtx.fillStyle = aoGrad;
    cCtx.fillRect(0, 0, s, s);
  }, 512, 2, 2);

  // (B) 深栗木手工雕刻木材 (#5E3522) + 年轮纤维与边缘磨损
  const chestnutWoodTex = buildTextureSet((cCtx, rCtx, bCtx, s) => {
    cCtx.fillStyle = '#5E3522';
    cCtx.fillRect(0, 0, s, s);
    rCtx.fillStyle = '#BCBCBC';
    rCtx.fillRect(0, 0, s, s);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, s, s);

    // 连续流动木纹纤维
    for (let i = 0; i < 180; i++) {
      const baseY = (i / 180) * s;
      const amp = 1.5 + rand() * 4.5;
      const freq = (1 + Math.floor(rand() * 3)) * ((Math.PI * 2) / s);
      const phase = rand() * Math.PI * 2;
      const isDark = rand() > 0.42;

      cCtx.strokeStyle = isDark ? 'rgba(42, 19, 10, 0.30)' : 'rgba(132, 78, 50, 0.22)';
      cCtx.lineWidth = 0.8 + rand() * 2.4;
      rCtx.strokeStyle = isDark ? 'rgba(225, 225, 225, 0.28)' : 'rgba(135, 135, 135, 0.24)';
      rCtx.lineWidth = cCtx.lineWidth;
      bCtx.strokeStyle = isDark ? 'rgba(55, 55, 55, 0.38)' : 'rgba(185, 185, 185, 0.28)';
      bCtx.lineWidth = cCtx.lineWidth;

      cCtx.beginPath();
      rCtx.beginPath();
      bCtx.beginPath();
      for (let x = 0; x <= s; x += 8) {
        const y = baseY + Math.sin(x * freq + phase) * amp;
        if (x === 0) {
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

    // 边框暗角 AO 增强木牌立体感
    const edgeAO = cCtx.createLinearGradient(0, 0, 0, s);
    edgeAO.addColorStop(0, 'rgba(28, 12, 6, 0.30)');
    edgeAO.addColorStop(0.14, 'rgba(28, 12, 6, 0)');
    edgeAO.addColorStop(0.86, 'rgba(28, 12, 6, 0)');
    edgeAO.addColorStop(1, 'rgba(28, 12, 6, 0.30)');
    cCtx.fillStyle = edgeAO;
    cCtx.fillRect(0, 0, s, s);
  }, 512, 1, 1);

  // (C) 暖拉丝黄铜 (#ECAF62) + 各向异性细密拉丝与微划痕
  const brushedBrassTex = buildTextureSet((cCtx, rCtx, bCtx, s) => {
    cCtx.fillStyle = '#ECAF62';
    cCtx.fillRect(0, 0, s, s);
    rCtx.fillStyle = '#585858';
    rCtx.fillRect(0, 0, s, s);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, s, s);

    // 细密拉丝纹
    for (let i = 0; i < 420; i++) {
      const y = rand() * s;
      const alpha = 0.06 + rand() * 0.12;
      cCtx.fillStyle = rand() > 0.5 ? `rgba(255, 224, 168, ${alpha})` : `rgba(178, 118, 48, ${alpha})`;
      cCtx.fillRect(0, y, s, 1 + rand() * 1.2);

      rCtx.fillStyle = rand() > 0.5 ? 'rgba(115, 115, 115, 0.22)' : 'rgba(55, 55, 55, 0.22)';
      rCtx.fillRect(0, y, s, 1);

      bCtx.fillStyle = rand() > 0.5 ? 'rgba(155, 155, 155, 0.20)' : 'rgba(95, 95, 95, 0.20)';
      bCtx.fillRect(0, y, s, 1);
    }

    // 工匠手作细微斜向划痕
    for (let i = 0; i < 45; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const len = 12 + rand() * 38;
      const ang = (rand() - 0.5) * 0.7;
      rCtx.strokeStyle = 'rgba(165, 165, 165, 0.35)';
      rCtx.lineWidth = 0.8;
      bCtx.strokeStyle = 'rgba(60, 60, 60, 0.35)';
      bCtx.lineWidth = 0.8;

      rCtx.beginPath();
      rCtx.moveTo(x, y);
      rCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      rCtx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      bCtx.stroke();
    }
  }, 512, 2, 2);

  // (D) 锻造深铁青铜 (#352C26) + 锤纹肌理与纵向磨痕
  const darkIronBronzeTex = buildTextureSet((cCtx, rCtx, bCtx, s) => {
    cCtx.fillStyle = '#362D27';
    cCtx.fillRect(0, 0, s, s);
    rCtx.fillStyle = '#747474';
    rCtx.fillRect(0, 0, s, s);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, s, s);

    // 锻打微锤印 (Hammered dimples)
    for (let i = 0; i < 360; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const rad = 5 + rand() * 14;
      const bGrad = bCtx.createRadialGradient(x, y, 1, x, y, rad);
      bGrad.addColorStop(0, 'rgba(95, 95, 95, 0.35)');
      bGrad.addColorStop(0.75, 'rgba(155, 155, 155, 0.22)');
      bGrad.addColorStop(1, 'rgba(128, 128, 128, 0)');
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.arc(x, y, rad, 0, Math.PI * 2);
      bCtx.fill();

      cCtx.fillStyle = rand() > 0.5 ? 'rgba(78, 64, 52, 0.14)' : 'rgba(26, 21, 18, 0.18)';
      cCtx.beginPath();
      cCtx.arc(x, y, rad * 0.8, 0, Math.PI * 2);
      cCtx.fill();

      rCtx.fillStyle = rand() > 0.5 ? 'rgba(120, 120, 120, 0.18)' : 'rgba(75, 75, 75, 0.18)';
      rCtx.beginPath();
      rCtx.arc(x, y, rad * 0.7, 0, Math.PI * 2);
      rCtx.fill();
    }
  }, 512, 2, 4);

  // (E) 绿锈氧化铜 (#51AFA1) + 古铜露底与铜绿结晶噪点
  const verdigrisCopperTex = buildTextureSet((cCtx, rCtx, bCtx, s) => {
    cCtx.fillStyle = '#51AFA1';
    cCtx.fillRect(0, 0, s, s);
    rCtx.fillStyle = '#A8A8A8';
    rCtx.fillRect(0, 0, s, s);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, s, s);

    // 氧化云斑与暖古铜微露底
    for (let i = 0; i < 140; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const rad = 8 + rand() * 34;
      const isBronzePeek = rand() > 0.76;
      const grad = cCtx.createRadialGradient(x, y, 1, x, y, rad);
      if (isBronzePeek) {
        grad.addColorStop(0, 'rgba(142, 96, 62, 0.34)');
        grad.addColorStop(1, 'rgba(81, 175, 161, 0)');
      } else {
        grad.addColorStop(0, rand() > 0.5 ? 'rgba(116, 206, 190, 0.28)' : 'rgba(48, 126, 116, 0.30)');
        grad.addColorStop(1, 'rgba(81, 175, 161, 0)');
      }
      cCtx.fillStyle = grad;
      cCtx.beginPath();
      cCtx.arc(x, y, rad, 0, Math.PI * 2);
      cCtx.fill();

      rCtx.fillStyle = isBronzePeek ? 'rgba(90, 90, 90, 0.35)' : 'rgba(215, 215, 215, 0.30)';
      rCtx.beginPath();
      rCtx.arc(x, y, rad * 0.65, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.fillStyle = isBronzePeek ? 'rgba(95, 95, 95, 0.3)' : 'rgba(175, 175, 175, 0.32)';
      bCtx.beginPath();
      bCtx.arc(x, y, rad * 0.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }, 512, 2, 2);

  // (F) 哑光经纬交织亚麻织物 (#F2E6D0)
  const wovenLinenTex = buildTextureSet((cCtx, rCtx, bCtx, s) => {
    cCtx.fillStyle = '#F2E6D0';
    cCtx.fillRect(0, 0, s, s);
    rCtx.fillStyle = '#EAEAEA';
    rCtx.fillRect(0, 0, s, s);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, s, s);

    const step = 6;
    for (let x = 0; x < s; x += step) {
      cCtx.fillStyle = x % (step * 2) === 0 ? 'rgba(212, 195, 166, 0.28)' : 'rgba(255, 250, 240, 0.24)';
      cCtx.fillRect(x, 0, 2, s);
      bCtx.fillStyle = 'rgba(168, 168, 168, 0.38)';
      bCtx.fillRect(x, 0, 2, s);
    }
    for (let y = 0; y < s; y += step) {
      cCtx.fillStyle = y % (step * 2) === 0 ? 'rgba(206, 188, 158, 0.28)' : 'rgba(255, 250, 240, 0.24)';
      cCtx.fillRect(0, y, s, 2);
      bCtx.fillStyle = 'rgba(105, 105, 105, 0.38)';
      bCtx.fillRect(0, y, s, 2);
      rCtx.fillStyle = 'rgba(232, 232, 232, 0.25)';
      rCtx.fillRect(0, y, s, 2);
    }
  }, 256, 3, 3);

  // (G) 植物叶片与花瓣柔和有机肌理
  const createBotanicalTexture = (baseHex, accentRgba) =>
    buildTextureSet((cCtx, rCtx, bCtx, s) => {
      cCtx.fillStyle = baseHex;
      cCtx.fillRect(0, 0, s, s);
      rCtx.fillStyle = '#CCCCCC';
      rCtx.fillRect(0, 0, s, s);
      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, s, s);

      const grad = cCtx.createRadialGradient(s * 0.5, s * 0.5, 8, s * 0.5, s * 0.5, s * 0.65);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.20)');
      grad.addColorStop(1, accentRgba);
      cCtx.fillStyle = grad;
      cCtx.fillRect(0, 0, s, s);

      for (let i = 0; i < 90; i++) {
        const y = rand() * s;
        bCtx.fillStyle = rand() > 0.5 ? 'rgba(155, 155, 155, 0.24)' : 'rgba(102, 102, 102, 0.24)';
        bCtx.fillRect(0, y, s, 1.5);
        rCtx.fillStyle = 'rgba(210, 210, 210, 0.20)';
        rCtx.fillRect(0, y, s, 1.5);
      }
    }, 256, 1, 1);

  const sageTex = createBotanicalTexture('#8FA889', 'rgba(72, 98, 68, 0.32)');
  const peachTex = createBotanicalTexture('#F4A79E', 'rgba(208, 114, 104, 0.28)');
  const buttercreamTex = createBotanicalTexture('#FFF1C1', 'rgba(222, 190, 116, 0.28)');

  // (H) 五色高温烧制窑变珐琅纹理生成器
  const createEnamelMaterial = (hexColor) => {
    const baseCol = new THREE.Color(hexColor);
    const darkCol = baseCol.clone().multiplyScalar(0.68);
    const lightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.24);

    const tex = buildTextureSet((cCtx, rCtx, bCtx, s) => {
      cCtx.fillStyle = `#${baseCol.getHexString()}`;
      cCtx.fillRect(0, 0, s, s);
      rCtx.fillStyle = '#383838';
      rCtx.fillRect(0, 0, s, s);
      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, s, s);

      // 窑变釉面柔和中心透亮与边缘聚釉暗角
      const glazeGrad = cCtx.createRadialGradient(s * 0.5, s * 0.5, s * 0.08, s * 0.5, s * 0.5, s * 0.72);
      glazeGrad.addColorStop(0, `#${lightCol.getHexString()}`);
      glazeGrad.addColorStop(0.65, `#${baseCol.getHexString()}`);
      glazeGrad.addColorStop(1, `#${darkCol.getHexString()}`);
      cCtx.fillStyle = glazeGrad;
      cCtx.fillRect(0, 0, s, s);

      // 微晶气泡肌理
      for (let i = 0; i < 240; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const r = 1 + rand() * 3.2;
        cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
        cCtx.beginPath();
        cCtx.arc(x, y, r, 0, Math.PI * 2);
        cCtx.fill();

        bCtx.fillStyle = rand() > 0.5 ? 'rgba(142,142,142,0.18)' : 'rgba(114,114,114,0.18)';
        bCtx.beginPath();
        bCtx.arc(x, y, r, 0, Math.PI * 2);
        bCtx.fill();

        rCtx.fillStyle = 'rgba(72,72,72,0.22)';
        rCtx.fillRect(x, y, r, r);
      }
    }, 256, 2, 2);

    return trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: tex.map,
        roughnessMap: tex.roughnessMap,
        bumpMap: tex.bumpMap,
        bumpScale: 0.0018,
        roughness: 0.22,
        metalness: 0.06,
        clearcoat: 0.94,
        clearcoatRoughness: 0.10,
        reflectivity: 0.85,
        vertexColors: true,
      })
    );
  };

  // ============================================================================
  // 2. 全系 MeshPhysicalMaterial 材质定义（统一启用 vertexColors 支持接缝 AO）
  // ============================================================================
  const mats = {
    limestone: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: limestoneTex.map,
        roughnessMap: limestoneTex.roughnessMap,
        bumpMap: limestoneTex.bumpMap,
        bumpScale: 0.0045,
        roughness: 0.86,
        metalness: 0.02,
        clearcoat: 0.04,
        clearcoatRoughness: 0.85,
        vertexColors: true,
      })
    ),
    chestnutTimber: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: chestnutWoodTex.map,
        roughnessMap: chestnutWoodTex.roughnessMap,
        bumpMap: chestnutWoodTex.bumpMap,
        bumpScale: 0.0038,
        roughness: 0.68,
        metalness: 0.03,
        clearcoat: 0.28, // 户外清漆防护木蜡油感
        clearcoatRoughness: 0.46,
        vertexColors: true,
      })
    ),
    brushedBrass: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: brushedBrassTex.map,
        roughnessMap: brushedBrassTex.roughnessMap,
        bumpMap: brushedBrassTex.bumpMap,
        bumpScale: 0.0022,
        roughness: 0.34,
        metalness: 0.88,
        clearcoat: 0.22,
        clearcoatRoughness: 0.28,
        vertexColors: true,
      })
    ),
    darkIronBronze: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: darkIronBronzeTex.map,
        roughnessMap: darkIronBronzeTex.roughnessMap,
        bumpMap: darkIronBronzeTex.bumpMap,
        bumpScale: 0.0035,
        roughness: 0.46,
        metalness: 0.84,
        clearcoat: 0.14,
        clearcoatRoughness: 0.48,
        vertexColors: true,
      })
    ),
    verdigrisCopper: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: verdigrisCopperTex.map,
        roughnessMap: verdigrisCopperTex.roughnessMap,
        bumpMap: verdigrisCopperTex.bumpMap,
        bumpScale: 0.0036,
        roughness: 0.62,
        metalness: 0.50,
        clearcoat: 0.12,
        clearcoatRoughness: 0.55,
        vertexColors: true,
      })
    ),
    wovenLinen: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: wovenLinenTex.map,
        roughnessMap: wovenLinenTex.roughnessMap,
        bumpMap: wovenLinenTex.bumpMap,
        bumpScale: 0.0032,
        roughness: 0.92,
        metalness: 0.0,
        sheen: 0.65,
        sheenRoughness: 0.82,
        sheenColor: new THREE.Color(0xfff8ea),
        vertexColors: true,
      })
    ),
    sageLeaf: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: sageTex.map,
        roughnessMap: sageTex.roughnessMap,
        bumpMap: sageTex.bumpMap,
        bumpScale: 0.0022,
        roughness: 0.74,
        metalness: 0.0,
        clearcoat: 0.12,
        clearcoatRoughness: 0.6,
        vertexColors: true,
      })
    ),
    peachFloral: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: peachTex.map,
        roughnessMap: peachTex.roughnessMap,
        bumpMap: peachTex.bumpMap,
        bumpScale: 0.0016,
        roughness: 0.68,
        metalness: 0.0,
        sheen: 0.45,
        sheenColor: new THREE.Color(0xffe3de),
        vertexColors: true,
      })
    ),
    buttercreamFloral: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: buttercreamTex.map,
        roughnessMap: buttercreamTex.roughnessMap,
        bumpMap: buttercreamTex.bumpMap,
        bumpScale: 0.0016,
        roughness: 0.68,
        metalness: 0.0,
        sheen: 0.45,
        sheenColor: new THREE.Color(0xfff9e2),
        vertexColors: true,
      })
    ),
    // 罗盘中心镶嵌微透光海青琉璃玉髓珠（展示物理透光 transmission）
    compassCabochonGem: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x6be0d2,
        map: verdigrisCopperTex.map,
        roughnessMap: verdigrisCopperTex.roughnessMap,
        bumpMap: verdigrisCopperTex.bumpMap,
        bumpScale: 0.0008,
        roughness: 0.12,
        metalness: 0.0,
        transmission: 0.88,
        ior: 1.56,
        thickness: 0.045,
        attenuationColor: new THREE.Color(0x2d8f85),
        attenuationDistance: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        vertexColors: true,
      })
    ),
  };

  // ============================================================================
  // 3. 高精度几何体与顶点 AO 辅助工具（全部细分 32 ~ 96 段，严禁生硬直角）
  // ============================================================================

  /**
   * 为 BufferGeometry 写入顶点颜色环境光遮蔽（AO），模拟缝隙与转折处暗角
   */
  const applyVertexAO = (geometry, evaluatorFn) => {
    const pos = geometry.attributes.position;
    const norm = geometry.attributes.normal;
    const count = pos.count;
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = norm ? norm.getX(i) : 0;
      const ny = norm ? norm.getY(i) : 1;
      const nz = norm ? norm.getZ(i) : 0;
      const ao = THREE.MathUtils.clamp(evaluatorFn ? evaluatorFn(x, y, z, nx, ny, nz) : 1.0, 0.42, 1.0);
      colors[i * 3] = ao;
      colors[i * 3 + 1] = ao;
      colors[i * 3 + 2] = ao;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  };

  /**
   * 将折线控制点转换为角落自动圆弧过渡的平滑车削轮廓（消除 LatheGeometry 90° 硬拐角）
   */
  const createFilletedLatheGeometry = (ctrlPts, cornerRadius = 0.008, radialSegments = 64, aoFn = null) => {
    const path = new THREE.Path();
    path.moveTo(ctrlPts[0][0], ctrlPts[0][1]);

    for (let i = 1; i < ctrlPts.length - 1; i++) {
      const prev = new THREE.Vector2(ctrlPts[i - 1][0], ctrlPts[i - 1][1]);
      const curr = new THREE.Vector2(ctrlPts[i][0], ctrlPts[i][1]);
      const next = new THREE.Vector2(ctrlPts[i + 1][0], ctrlPts[i + 1][1]);

      const v1 = prev.clone().sub(curr);
      const v2 = next.clone().sub(curr);
      const len1 = v1.length();
      const len2 = v2.length();
      const r = Math.min(cornerRadius, len1 * 0.42, len2 * 0.42);

      const pStart = curr.clone().add(v1.normalize().multiplyScalar(r));
      const pEnd = curr.clone().add(v2.normalize().multiplyScalar(r));

      path.lineTo(pStart.x, pStart.y);
      path.quadraticCurveTo(curr.x, curr.y, pEnd.x, pEnd.y);
    }

    const last = ctrlPts[ctrlPts.length - 1];
    path.lineTo(last[0], last[1]);

    const sampledPoints = path.getPoints(72);
    const geo = new THREE.LatheGeometry(sampledPoints, radialSegments);
    geo.computeVertexNormals();
    applyVertexAO(geo, aoFn);
    return trackGeo(geo);
  };

  /**
   * 生成带圆润球冠封口的流线曲管群组（CatmullRomCurve3 + TubeGeometry，水密闭合）
   */
  const createCappedTubeObject = (
    pointsArray,
    radius,
    material,
    tubularSegments = 64,
    radialSegments = 32,
    aoFn = null
  ) => {
    const curve = new THREE.CatmullRomCurve3(
      pointsArray.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(p[0], p[1], p[2])))
    );
    const tubeWrap = new THREE.Group();

    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false));
    tubeGeo.computeVertexNormals();
    applyVertexAO(tubeGeo, aoFn);
    tubeWrap.add(new THREE.Mesh(tubeGeo, material));

    // 两端圆润球头封口
    const capGeo = trackGeo(new THREE.SphereGeometry(radius * 1.02, 32, 24));
    capGeo.computeVertexNormals();
    applyVertexAO(capGeo, () => 0.85);

    const startCap = new THREE.Mesh(capGeo, material);
    startCap.position.copy(curve.getPoint(0));
    const endCap = new THREE.Mesh(capGeo, material);
    endCap.position.copy(curve.getPoint(1));

    tubeWrap.add(startCap, endCap);
    return tubeWrap;
  };

  /**
   * 创建圆角正八边形 Shape（用于古典雕刻石座阶梯与台帽）
   */
  const createRoundedPolygonShape = (sides, circumRadius, cornerRadius = 0.018) => {
    const verts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
      verts.push(new THREE.Vector2(Math.cos(a) * circumRadius, Math.sin(a) * circumRadius));
    }

    const shape = new THREE.Shape();
    for (let i = 0; i < sides; i++) {
      const prev = verts[(i - 1 + sides) % sides];
      const curr = verts[i];
      const next = verts[(i + 1) % sides];

      const d1 = prev.clone().sub(curr).normalize().multiplyScalar(cornerRadius);
      const d2 = next.clone().sub(curr).normalize().multiplyScalar(cornerRadius);
      const p1 = curr.clone().add(d1);
      const p2 = curr.clone().add(d2);

      if (i === 0) shape.moveTo(p1.x, p1.y);
      else shape.lineTo(p1.x, p1.y);
      shape.quadraticCurveTo(curr.x, curr.y, p2.x, p2.y);
    }
    shape.closePath();
    return shape;
  };

  /**
   * 辅助节点挂载工具
   */
  const addMesh = (parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.scale.set(scale[0], scale[1], scale[2]);
    parent.add(m);
    return m;
  };

  // 共用高精度微观紧固件几何体（32~48 段车削圆冠铆钉与一字槽螺丝）
  const domedRivetGeo = createFilletedLatheGeometry(
    [
      [0.0, -0.002],
      [0.0075, -0.002],
      [0.0078, 0.001],
      [0.0058, 0.0048],
      [0.0, 0.0062],
    ],
    0.0018,
    36,
    (x, y) => (y < 0.001 ? 0.68 : 1.0)
  );

  const createSlottedScrew = (mat) => {
    const screwGrp = new THREE.Group();
    const headMesh = new THREE.Mesh(domedRivetGeo, mat);
    headMesh.scale.setScalar(1.22);
    const washerGeo = trackGeo(new THREE.TorusGeometry(0.0085, 0.0018, 24, 36));
    washerGeo.computeVertexNormals();
    applyVertexAO(washerGeo, () => 0.72);
    const washer = new THREE.Mesh(washerGeo, mat);
    washer.rotation.x = Math.PI / 2;

    const slotBarGeo = trackGeo(new RoundedBoxGeometry(0.012, 0.0022, 0.0024, 4, 0.0008));
    slotBarGeo.computeVertexNormals();
    applyVertexAO(slotBarGeo, () => 0.52);
    const slotBar = new THREE.Mesh(slotBarGeo, mats.darkIronBronze);
    slotBar.position.y = 0.0066;

    screwGrp.add(headMesh, washer, slotBar);
    return screwGrp;
  };

  // ============================================================================
  // 总成一：雕刻暖米色石灰岩基座总成 (y = 0.00m -> 0.56m)
  // ============================================================================
  const baseAssembly = new THREE.Group();
  baseAssembly.name = 'BaseAssembly';
  const basePrimary = new THREE.Group();
  basePrimary.name = 'Primary_LimestonePlinth';
  const baseSecondary = new THREE.Group();
  baseSecondary.name = 'Secondary_MoldingsAndFrames';
  const baseTertiary = new THREE.Group();
  baseTertiary.name = 'Tertiary_MedallionsAndFlora';
  baseAssembly.add(basePrimary, baseSecondary, baseTertiary);
  root.add(baseAssembly);

  // [Primary] 底层圆角八角压地基石（ExtrudeGeometry 带平滑倒角，底面精准对齐 y = 0.000）
  const octFootShape = createRoundedPolygonShape(8, 0.355, 0.028);
  const octFootGeo = trackGeo(
    new THREE.ExtrudeGeometry(octFootShape, {
      depth: 0.082,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 5,
    })
  );
  octFootGeo.rotateX(-Math.PI / 2);
  octFootGeo.computeBoundingBox();
  octFootGeo.translate(0, -octFootGeo.boundingBox.min.y, 0); // 底部严丝合缝贴在 y = 0.000
  octFootGeo.computeVertexNormals();
  applyVertexAO(octFootGeo, (x, y, z) => {
    const groundAO = THREE.MathUtils.smoothstep(y, 0.0, 0.045) * 0.28 + 0.72;
    const topJointAO = y > 0.095 ? 0.84 : 1.0;
    return groundAO * topJointAO;
  });
  addMesh(basePrimary, octFootGeo, mats.limestone);

  // [Primary] 古典曲线车削石灰岩主体腰身（y = 0.095m -> 0.56m，64 段平滑反曲拱线脚）
  const stonePedestalGeo = createFilletedLatheGeometry(
    [
      [0.0, 0.095],
      [0.315, 0.095],
      [0.322, 0.125],
      [0.275, 0.165],
      [0.238, 0.205],
      [0.232, 0.395],
      [0.268, 0.435],
      [0.272, 0.475],
      [0.235, 0.515],
      [0.182, 0.560],
      [0.0, 0.560],
    ],
    0.012,
    64,
    (x, y) => {
      if (Math.abs(y - 0.195) < 0.025 || Math.abs(y - 0.405) < 0.025) return 0.76;
      if (y < 0.12) return 0.80;
      return 0.98;
    }
  );
  addMesh(basePrimary, stonePedestalGeo, mats.limestone);

  // [Secondary] 八角顶盖压檐镶边与八面尖拱浮雕窗框 + 四角涡卷扶壁肋
  const octCapShape = createRoundedPolygonShape(8, 0.268, 0.022);
  const octCapGeo = trackGeo(
    new THREE.ExtrudeGeometry(octCapShape, {
      depth: 0.032,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 4,
    })
  );
  octCapGeo.rotateX(-Math.PI / 2);
  octCapGeo.computeVertexNormals();
  applyVertexAO(octCapGeo, (x, y) => (y < 0.005 ? 0.78 : 0.98));
  addMesh(baseSecondary, octCapGeo, mats.limestone, [0, 0.435, 0]);

  // 尖拱浮雕镶边面板（镂空外框 ExtrudeGeometry）
  const createArchedFrameGeo = () => {
    const outer = new THREE.Shape();
    const w = 0.056;
    const h = 0.078;
    outer.moveTo(-w, -h);
    outer.lineTo(w, -h);
    outer.lineTo(w, h * 0.45);
    outer.quadraticCurveTo(w, h, 0, h * 1.18);
    outer.quadraticCurveTo(-w, h, -w, h * 0.45);
    outer.closePath();

    const hole = new THREE.Path();
    const iw = 0.036;
    const ih = 0.056;
    hole.moveTo(-iw, -ih);
    hole.lineTo(iw, -ih);
    hole.lineTo(iw, ih * 0.42);
    hole.quadraticCurveTo(iw, ih * 0.92, 0, ih * 1.08);
    hole.quadraticCurveTo(-iw, ih * 0.92, -iw, ih * 0.42);
    hole.closePath();
    outer.holes.push(hole);

    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.014,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 3,
    });
    geo.computeVertexNormals();
    applyVertexAO(geo, (x, y, z) => (z < 0.003 ? 0.72 : 0.98));
    return trackGeo(geo);
  };

  const archedFrameGeo = createArchedFrameGeo();
  const rosetteGeo = createFilletedLatheGeometry(
    [
      [0.0, 0.0],
      [0.024, 0.0],
      [0.026, 0.005],
      [0.016, 0.009],
      [0.008, 0.013],
      [0.0, 0.015],
    ],
    0.0025,
    40,
    (x, y) => (y < 0.003 ? 0.68 : 0.98)
  );

  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const r = 0.228;
    addMesh(
      baseSecondary,
      archedFrameGeo,
      mats.limestone,
      [Math.sin(ang) * r, 0.30, Math.cos(ang) * r],
      [0, ang, 0]
    );

    // [Tertiary] 交替镶嵌绿锈铜圆花饰与黄铜铆钉
    const medMat = i % 2 === 0 ? mats.verdigrisCopper : mats.brushedBrass;
    addMesh(
      baseTertiary,
      rosetteGeo,
      medMat,
      [Math.sin(ang) * (r + 0.004), 0.30, Math.cos(ang) * (r + 0.004)],
      [Math.PI / 2, 0, -ang]
    );

    // 四角流线型石雕/青铜扶壁涡卷（CatmullRomCurve3 + TubeGeometry）
    if (i % 2 === 1) {
      const buttressWrap = createCappedTubeObject(
        [
          [0, 0.425, 0.238],
          [0, 0.365, 0.258],
          [0, 0.215, 0.272],
          [0, 0.135, 0.312],
          [0, 0.108, 0.292],
        ],
        0.013,
        mats.verdigrisCopper,
        48,
        32,
        (x, y) => (y < 0.14 ? 0.75 : 0.96)
      );
      buttressWrap.rotation.y = ang;
      baseSecondary.add(buttressWrap);
    }
  }

  // [Tertiary] 柔和粉彩花簇与攀爬鼠尾草藤蔓（CatmullRomCurve3 曲管 + 倒角挤出叶片与五瓣花）
  if (includeFloralAccents) {
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.014, 0.012, 0.008, 0.032);
    leafShape.quadraticCurveTo(0, 0.042, 0, 0.045);
    leafShape.quadraticCurveTo(0, 0.042, -0.008, 0.032);
    leafShape.quadraticCurveTo(-0.014, 0.012, 0, 0);

    const leafGeo = trackGeo(
      new THREE.ExtrudeGeometry(leafShape, {
        depth: 0.003,
        curveSegments: 32,
        bevelEnabled: true,
        bevelThickness: 0.0018,
        bevelSize: 0.0018,
        bevelSegments: 3,
      })
    );
    leafGeo.computeVertexNormals();
    applyVertexAO(leafGeo, (x, y) => 0.78 + THREE.MathUtils.clamp(y / 0.045, 0, 1) * 0.22);

    const petalShape = new THREE.Shape();
    for (let p = 0; p < 5; p++) {
      const a0 = (p / 5) * Math.PI * 2;
      const aMid = a0 + Math.PI / 5;
      const a1 = ((p + 1) / 5) * Math.PI * 2;
      const rIn = 0.0055;
      const rOut = 0.019;
      if (p === 0) petalShape.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      petalShape.quadraticCurveTo(
        Math.cos(aMid) * rOut,
        Math.sin(aMid) * rOut,
        Math.cos(a1) * rIn,
        Math.sin(a1) * rIn
      );
    }
    petalShape.closePath();

    const blossomGeo = trackGeo(
      new THREE.ExtrudeGeometry(petalShape, {
        depth: 0.0035,
        curveSegments: 36,
        bevelEnabled: true,
        bevelThickness: 0.0022,
        bevelSize: 0.002,
        bevelSegments: 3,
      })
    );
    blossomGeo.computeVertexNormals();
    applyVertexAO(blossomGeo, (x, y) => {
      const d = Math.hypot(x, y);
      return 0.76 + THREE.MathUtils.clamp(d / 0.019, 0, 1) * 0.24;
    });

    const stamenGeo = trackGeo(new THREE.SphereGeometry(0.0048, 32, 24));
    stamenGeo.computeVertexNormals();
    applyVertexAO(stamenGeo, () => 0.95);

    const vineBaseAngles = [0.38, 2.48, 4.56];
    vineBaseAngles.forEach((vAng, idx) => {
      const vinePts = [
        new THREE.Vector3(Math.sin(vAng - 0.18) * 0.31, 0.115, Math.cos(vAng - 0.18) * 0.31),
        new THREE.Vector3(Math.sin(vAng - 0.08) * 0.255, 0.235, Math.cos(vAng - 0.08) * 0.255),
        new THREE.Vector3(Math.sin(vAng + 0.05) * 0.252, 0.365, Math.cos(vAng + 0.05) * 0.252),
        new THREE.Vector3(Math.sin(vAng + 0.16) * 0.235, 0.495, Math.cos(vAng + 0.16) * 0.235),
      ];
      const vineStem = createCappedTubeObject(vinePts, 0.0048, mats.sageLeaf, 48, 32);
      baseTertiary.add(vineStem);

      const curve = new THREE.CatmullRomCurve3(vinePts);
      [0.25, 0.52, 0.78, 0.96].forEach((t, stepIdx) => {
        const pt = curve.getPoint(t);
        const normalOut = new THREE.Vector3(pt.x, 0.25, pt.z).normalize();

        // 成对鼠尾草叶片
        for (let side of [-1, 1]) {
          const leafMesh = new THREE.Mesh(leafGeo, mats.sageLeaf);
          leafMesh.position.copy(pt).addScaledVector(normalOut, 0.005);
          leafMesh.lookAt(pt.clone().add(normalOut));
          leafMesh.rotateZ(side * 0.75 + stepIdx * 0.25);
          leafMesh.rotateX(-0.35);
          baseTertiary.add(leafMesh);
        }

        // 顶部与中段绽放蜜桃粉 / 奶油黄五瓣小花
        if (stepIdx >= 2) {
          const flowerGrp = new THREE.Group();
          const fMat = (idx + stepIdx) % 2 === 0 ? mats.peachFloral : mats.buttercreamFloral;
          const flowerMesh = new THREE.Mesh(blossomGeo, fMat);
          const stamenMesh = new THREE.Mesh(stamenGeo, mats.brushedBrass);
          stamenMesh.position.z = 0.0045;
          flowerGrp.add(flowerMesh, stamenMesh);
          flowerGrp.position.copy(pt).addScaledVector(normalOut, 0.010);
          flowerGrp.lookAt(pt.clone().add(normalOut).add(new THREE.Vector3(0, 0.15, 0)));
          baseTertiary.add(flowerGrp);
        }
      });
    });
  }

  // ============================================================================
  // 总成二：凹槽深铁青铜主柱与铸造节环总成 (y = 0.55m -> 2.68m)
  // ============================================================================
  const columnAssembly = new THREE.Group();
  columnAssembly.name = 'ColumnAssembly';
  const colPrimary = new THREE.Group();
  colPrimary.name = 'Primary_FlutedShaftAndBell';
  const colSecondary = new THREE.Group();
  colSecondary.name = 'Secondary_ButtressAndCollars';
  const colTertiary = new THREE.Group();
  colTertiary.name = 'Tertiary_FastenersAndPlaque';
  columnAssembly.add(colPrimary, colSecondary, colTertiary);
  root.add(columnAssembly);

  // [Primary] 铸造深铁青铜钟形柱础（y = 0.55m -> 0.73m，64 段平滑车削）
  const bronzeBellGeo = createFilletedLatheGeometry(
    [
      [0.0, 0.55],
      [0.168, 0.55],
      [0.172, 0.575],
      [0.138, 0.605],
      [0.122, 0.648],
      [0.088, 0.692],
      [0.076, 0.730],
      [0.0, 0.730],
    ],
    0.009,
    64,
    (x, y) => (y < 0.575 || Math.abs(y - 0.648) < 0.015 ? 0.72 : 0.98)
  );
  addMesh(colPrimary, bronzeBellGeo, mats.darkIronBronze);

  // [Primary] 96×48 高细分渐缩流形凹槽主柱（y = 0.71m -> 2.69m，凹槽内部写入平滑顶点 AO）
  const createHighResFlutedShaft = (
    rBottom = 0.064,
    rTop = 0.045,
    height = 1.98,
    radialSegs = 96,
    heightSegs = 48,
    flutes = 12,
    fluteDepth = 0.0058
  ) => {
    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    for (let iy = 0; iy <= heightSegs; iy++) {
      const v = iy / heightSegs;
      const y = v * height;
      const baseR = THREE.MathUtils.lerp(rBottom, rTop, v);
      const endFade = Math.sin(Math.PI * THREE.MathUtils.clamp(v, 0, 1));
      const smoothFade = Math.pow(endFade, 0.38);

      for (let ix = 0; ix <= radialSegs; ix++) {
        const u = ix / radialSegs;
        const theta = u * Math.PI * 2;
        // 平滑圆润凹槽截面（无尖锐折痕）
        const wave = 0.5 + 0.5 * Math.cos(flutes * theta);
        const grooveFactor = Math.pow(wave, 1.65) * smoothFade;
        const r = baseR - fluteDepth * grooveFactor;

        positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
        uvs.push(u * 3, v * 8);

        // 凹槽谷底与柱根自动叠加顶点 AO 暗角
        const fluteAO = 1.0 - grooveFactor * 0.28;
        const baseAO = THREE.MathUtils.smoothstep(v, 0.0, 0.08) * 0.18 + 0.82;
        const ao = fluteAO * baseAO;
        colors.push(ao, ao, ao);
      }
    }

    const stride = radialSegs + 1;
    for (let iy = 0; iy < heightSegs; iy++) {
      for (let ix = 0; ix < radialSegs; ix++) {
        const b0 = iy * stride + ix;
        const b1 = b0 + 1;
        const t0 = b0 + stride;
        const t1 = t0 + 1;
        indices.push(b0, b1, t1, b0, t1, t0);
      }
    }

    // 封闭上下端盖（Watertight Manifold）
    const botIdx = positions.length / 3;
    positions.push(0, 0, 0);
    uvs.push(0.5, 0.5);
    colors.push(0.7, 0.7, 0.7);
    for (let ix = 0; ix < radialSegs; ix++) {
      indices.push(botIdx, ix + 1, ix);
    }

    const topRing = heightSegs * stride;
    const topIdx = positions.length / 3;
    positions.push(0, height, 0);
    uvs.push(0.5, 0.5);
    colors.push(0.85, 0.85, 0.85);
    for (let ix = 0; ix < radialSegs; ix++) {
      indices.push(topIdx, topRing + ix, topRing + ix + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return trackGeo(geo);
  };

  const shaftGeo = createHighResFlutedShaft();
  addMesh(colPrimary, shaftGeo, mats.darkIronBronze, [0, 0.71, 0]);

  const getShaftRadiusAtY = (worldY) => {
    const t = THREE.MathUtils.clamp((worldY - 0.71) / 1.98, 0, 1);
    return THREE.MathUtils.lerp(0.064, 0.045, t);
  };

  // [Secondary] 柱础四向倒角加强肋翼片（ExtrudeGeometry）与绿锈铜腰环
  const finShape = new THREE.Shape();
  finShape.moveTo(0.062, 0.555);
  finShape.lineTo(0.165, 0.555);
  finShape.quadraticCurveTo(0.155, 0.615, 0.115, 0.645);
  finShape.quadraticCurveTo(0.088, 0.675, 0.068, 0.725);
  finShape.lineTo(0.055, 0.725);
  finShape.closePath();

  const finGeo = trackGeo(
    new THREE.ExtrudeGeometry(finShape, {
      depth: 0.016,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.0045,
      bevelSize: 0.004,
      bevelSegments: 4,
    })
  );
  finGeo.translate(0, 0, -0.008);
  finGeo.computeVertexNormals();
  applyVertexAO(finGeo, (x, y) => (y < 0.575 || x < 0.075 ? 0.74 : 0.98));

  for (let i = 0; i < 4; i++) {
    addMesh(colSecondary, finGeo, mats.verdigrisCopper, [0, 0, 0], [0, (i * Math.PI) / 2, 0]);
  }

  const baseBeadTorusGeo = trackGeo(new THREE.TorusGeometry(0.124, 0.013, 32, 64));
  baseBeadTorusGeo.computeVertexNormals();
  applyVertexAO(baseBeadTorusGeo, () => 0.92);
  addMesh(colSecondary, baseBeadTorusGeo, mats.brushedBrass, [0, 0.625, 0], [Math.PI / 2, 0, 0]);

  // 柱身阶梯式车削装饰节环（y = 1.18m, 1.58m, 2.57m）
  const collarHeights = [
    { y: 1.18, mat: mats.brushedBrass },
    { y: 1.58, mat: mats.verdigrisCopper },
    { y: 2.57, mat: mats.brushedBrass },
  ];

  collarHeights.forEach(({ y, mat }) => {
    const pr = getShaftRadiusAtY(y);
    const ringGeo = createFilletedLatheGeometry(
      [
        [0.0, -0.028],
        [pr + 0.008, -0.028],
        [pr + 0.016, -0.020],
        [pr + 0.012, -0.008],
        [pr + 0.018, 0.0],
        [pr + 0.012, 0.008],
        [pr + 0.016, 0.020],
        [pr + 0.008, 0.028],
        [0.0, 0.028],
      ],
      0.0035,
      64,
      (lx, ly) => (Math.abs(ly) > 0.022 ? 0.76 : 0.98)
    );
    addMesh(colSecondary, ringGeo, mat, [0, y, 0]);

    // [Tertiary] 节环一圈圆冠铆钉与上下接缝压边细环
    const seamRingGeo = trackGeo(new THREE.TorusGeometry(pr + 0.007, 0.0028, 24, 64));
    seamRingGeo.computeVertexNormals();
    applyVertexAO(seamRingGeo, () => 0.76);
    addMesh(colTertiary, seamRingGeo, mats.brushedBrass, [0, y + 0.029, 0], [Math.PI / 2, 0, 0]);
    addMesh(colTertiary, seamRingGeo, mats.brushedBrass, [0, y - 0.029, 0], [Math.PI / 2, 0, 0]);

    for (let r = 0; r < 8; r++) {
      const ra = (r * Math.PI) / 4;
      addMesh(
        colTertiary,
        domedRivetGeo,
        mats.brushedBrass,
        [Math.sin(ra) * (pr + 0.016), y, Math.cos(ra) * (pr + 0.016)],
        [Math.PI / 2, 0, -ra]
      );
    }
  });

  // [Tertiary] 柱身无字工匠盾形浮雕徽章铭牌（y = 1.38m，严禁任何文字，纯几何星芒纹饰）
  const crestShape = new THREE.Shape();
  crestShape.moveTo(0, 0.055);
  crestShape.quadraticCurveTo(0.042, 0.052, 0.044, 0.018);
  crestShape.quadraticCurveTo(0.042, -0.028, 0, -0.058);
  crestShape.quadraticCurveTo(-0.042, -0.028, -0.044, 0.018);
  crestShape.quadraticCurveTo(-0.042, 0.052, 0, 0.055);

  const crestGeo = trackGeo(
    new THREE.ExtrudeGeometry(crestShape, {
      depth: 0.010,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.0035,
      bevelSize: 0.0035,
      bevelSegments: 4,
    })
  );
  crestGeo.computeVertexNormals();
  applyVertexAO(crestGeo, (x, y, z) => (z < 0.002 ? 0.72 : 0.98));

  const prPlaque = getShaftRadiusAtY(1.38);
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0, 1.38, prPlaque + 0.008);
  addMesh(plaqueGroup, crestGeo, mats.brushedBrass);
  addMesh(plaqueGroup, rosetteGeo, mats.verdigrisCopper, [0, 0.004, 0.012], [Math.PI / 2, 0, 0], [0.9, 0.9, 0.9]);
  const topScrew = createSlottedScrew(mats.brushedBrass);
  topScrew.position.set(0, 0.040, 0.013);
  topScrew.rotation.x = Math.PI / 2;
  const botScrew = createSlottedScrew(mats.brushedBrass);
  botScrew.position.set(0, -0.038, 0.013);
  botScrew.rotation.x = Math.PI / 2;
  plaqueGroup.add(topScrew, botScrew);
  colTertiary.add(plaqueGroup);

  // ============================================================================
  // 总成三：五向错落斜角无字木箭牌 + 彩色烧制珐琅端盖总成 (y = 1.77m -> 2.45m)
  // ============================================================================
  const pointersAssembly = new THREE.Group();
  pointersAssembly.name = 'PointersAssembly';
  root.add(pointersAssembly);

  const arrowSpecs = [
    { name: 'WarmGold', hex: 0xe6a93b, y: 2.45, yawDeg: 18, pitchDeg: 3.5, length: 0.68 },
    { name: 'SeaTeal', hex: 0x3e9b94, y: 2.28, yawDeg: 92, pitchDeg: -3.0, length: 0.64 },
    { name: 'ForestGreen', hex: 0x3b6e4c, y: 2.11, yawDeg: 164, pitchDeg: 4.0, length: 0.66 },
    { name: 'TerracottaOrange', hex: 0xd1623c, y: 1.94, yawDeg: 236, pitchDeg: -3.5, length: 0.62 },
    { name: 'SandstoneOchre', hex: 0xc9965b, y: 1.77, yawDeg: 308, pitchDeg: 3.0, length: 0.65 },
  ];

  // 无字深栗木箭身（圆润燕尾尾端 + 前端燕尾榫卯接口，高细分圆角倒角）
  const createWoodPlankGeo = (totalLen) => {
    const tailX = -0.105;
    const seamX = totalLen - 0.195;
    const h = 0.054;

    const shape = new THREE.Shape();
    shape.moveTo(tailX + 0.012, h);
    shape.quadraticCurveTo((tailX + seamX) * 0.5, h * 1.04, seamX, h * 1.05);
    shape.lineTo(seamX + 0.026, 0.008);
    shape.quadraticCurveTo(seamX + 0.030, 0, seamX + 0.026, -0.008);
    shape.lineTo(seamX, -h * 1.05);
    shape.quadraticCurveTo((tailX + seamX) * 0.5, -h * 1.04, tailX + 0.012, -h);
    // 尾端优雅圆弧燕尾内凹
    shape.quadraticCurveTo(tailX - 0.004, -h * 0.85, tailX + 0.028, -0.008);
    shape.quadraticCurveTo(tailX + 0.034, 0, tailX + 0.028, 0.008);
    shape.quadraticCurveTo(tailX - 0.004, h * 0.85, tailX + 0.012, h);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.022,
      curveSegments: 40,
      bevelEnabled: true,
      bevelThickness: 0.0055,
      bevelSize: 0.0045,
      bevelSegments: 5,
    });
    geo.translate(0, 0, -0.011);
    geo.computeVertexNormals();
    applyVertexAO(geo, (x, y) => {
      const seamDist = Math.abs(x - seamX);
      const clampDist = Math.abs(x - (-0.045));
      const aoSeam = seamDist < 0.035 ? 0.80 + (seamDist / 0.035) * 0.20 : 1.0;
      const aoClamp = clampDist < 0.055 ? 0.78 + (clampDist / 0.055) * 0.22 : 1.0;
      const edgeAO = 1.0 - Math.pow(Math.abs(y) / (h * 1.1), 3) * 0.14;
      return aoSeam * aoClamp * edgeAO;
    });
    return trackGeo(geo);
  };

  // 彩色清漆珐琅箭头端盖（流线微弧倒刺 + 圆润针尖，零尖锐硬折角）
  const createEnamelArrowheadGeo = (totalLen) => {
    const seamX = totalLen - 0.192;
    const tipX = totalLen;
    const h = 0.057;
    const wingH = 0.078;

    const shape = new THREE.Shape();
    shape.moveTo(seamX, h);
    shape.quadraticCurveTo(seamX + 0.008, wingH * 1.02, seamX + 0.024, wingH);
    shape.quadraticCurveTo(seamX + 0.105, wingH * 0.52, tipX - 0.010, 0.007);
    shape.quadraticCurveTo(tipX + 0.004, 0, tipX - 0.010, -0.007);
    shape.quadraticCurveTo(seamX + 0.105, -wingH * 0.52, seamX + 0.024, -wingH);
    shape.quadraticCurveTo(seamX + 0.008, -wingH * 1.02, seamX, -h);
    shape.lineTo(seamX + 0.025, -0.008);
    shape.quadraticCurveTo(seamX + 0.029, 0, seamX + 0.025, 0.008);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.024,
      curveSegments: 42,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.0045,
      bevelSegments: 6,
    });
    geo.translate(0, 0, -0.012);
    geo.computeVertexNormals();
    applyVertexAO(geo, (x) => (x - seamX < 0.028 ? 0.80 : 0.99));
    return trackGeo(geo);
  };

  // 共用关节与包边圆角盒体（RoundedBoxGeometry，光滑倒角无 90° 硬棱）
  const clevisLugGeo = trackGeo(new RoundedBoxGeometry(0.052, 0.064, 0.042, 6, 0.008));
  clevisLugGeo.computeVertexNormals();
  applyVertexAO(clevisLugGeo, () => 0.88);

  const strapPlateGeo = trackGeo(new RoundedBoxGeometry(0.112, 0.088, 0.038, 6, 0.007));
  strapPlateGeo.computeVertexNormals();
  applyVertexAO(strapPlateGeo, () => 0.92);

  // 燕尾接缝黄铜镶边压条（两侧双面夹持）
  const createSeamTrimGeo = () => {
    const s = new THREE.Shape();
    s.moveTo(-0.009, 0.061);
    s.lineTo(0.009, 0.061);
    s.lineTo(0.032, 0.0);
    s.lineTo(0.009, -0.061);
    s.lineTo(-0.009, -0.061);
    s.lineTo(0.014, 0.0);
    s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.036,
      curveSegments: 32,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 4,
    });
    geo.translate(0, 0, -0.018);
    geo.computeVertexNormals();
    applyVertexAO(geo, () => 0.94);
    return trackGeo(geo);
  };
  const seamTrimGeo = createSeamTrimGeo();

  arrowSpecs.forEach((spec, idx) => {
    const pointerUnit = new THREE.Group();
    pointerUnit.name = `PointerUnit_${spec.name}`;
    pointerUnit.position.set(0, spec.y, 0);
    pointerUnit.rotation.y = THREE.MathUtils.degToRad(spec.yawDeg);

    const pPrimary = new THREE.Group();
    pPrimary.name = 'Primary_WoodPlankAndEnamelTip';
    const pSecondary = new THREE.Group();
    pSecondary.name = 'Secondary_CollarHingeAndScrollwork';
    const pTertiary = new THREE.Group();
    pTertiary.name = 'Tertiary_SeamsRivetsAndBolts';

    pointerUnit.add(pPrimary, pSecondary, pTertiary);
    pointersAssembly.add(pointerUnit);

    const poleR = getShaftRadiusAtY(spec.y);

    // [Secondary] 抱柱双凸缘车削拉丝黄铜套箍（64 段 LatheGeometry）
    const collarGeo = createFilletedLatheGeometry(
      [
        [0.0, -0.038],
        [poleR + 0.007, -0.038],
        [poleR + 0.014, -0.030],
        [poleR + 0.010, -0.016],
        [poleR + 0.010, 0.016],
        [poleR + 0.014, 0.030],
        [poleR + 0.007, 0.038],
        [0.0, 0.038],
      ],
      0.0035,
      64,
      (lx, ly) => (Math.abs(ly) > 0.028 ? 0.78 : 0.96)
    );
    addMesh(pSecondary, collarGeo, mats.brushedBrass);

    // 关节连接铰链耳座
    addMesh(pSecondary, clevisLugGeo, mats.brushedBrass, [poleR + 0.022, 0, 0]);

    // 带俯仰微倾角的悬臂组（同步旋转 Primary / Secondary / Tertiary 悬臂部件）
    const pitchRad = THREE.MathUtils.degToRad(spec.pitchDeg);
    const armOriginX = poleR + 0.062;

    const armPrimary = new THREE.Group();
    armPrimary.position.set(armOriginX, 0, 0);
    armPrimary.rotation.z = pitchRad;
    pPrimary.add(armPrimary);

    const armSecondary = new THREE.Group();
    armSecondary.position.set(armOriginX, 0, 0);
    armSecondary.rotation.z = pitchRad;
    pSecondary.add(armSecondary);

    const armTertiary = new THREE.Group();
    armTertiary.position.set(armOriginX, 0, 0);
    armTertiary.rotation.z = pitchRad;
    pTertiary.add(armTertiary);

    // [Primary] 深栗木无字箭牌 + 彩色烧制珐琅箭头端盖
    addMesh(armPrimary, createWoodPlankGeo(spec.length), mats.chestnutTimber);
    addMesh(armPrimary, createEnamelArrowheadGeo(spec.length), createEnamelMaterial(spec.hex));

    // [Secondary] 夹持黄铜护板 + 锻造绿锈氧化铜双涡卷流线托架（CatmullRomCurve3 + TubeGeometry）
    addMesh(armSecondary, strapPlateGeo, mats.brushedBrass, [-0.042, 0, 0]);

    const mainScroll = createCappedTubeObject(
      [
        [-0.055, -0.135, 0],
        [-0.032, -0.148, 0],
        [-0.018, -0.118, 0],
        [-0.040, -0.098, 0],
        [0.025, -0.088, 0],
        [0.125, -0.062, 0],
        [0.215, -0.056, 0],
        [0.245, -0.078, 0],
        [0.222, -0.098, 0],
      ],
      0.0062,
      mats.verdigrisCopper,
      64,
      32,
      (x, y) => (y > -0.068 ? 0.78 : 0.96)
    );
    armSecondary.add(mainScroll);

    const subScroll = createCappedTubeObject(
      [
        [-0.012, -0.096, 0],
        [0.032, -0.128, 0],
        [0.088, -0.115, 0],
        [0.105, -0.075, 0],
      ],
      0.0046,
      mats.verdigrisCopper,
      48,
      32
    );
    armSecondary.add(subScroll);

    // 顶层主箭头下方选配哑光亚麻编织小垂帘（带黄铜曲杆与流苏吊环）
    if (includeLinenPennant && idx === 0) {
      const rodWrap = createCappedTubeObject(
        [
          [0.095, -0.064, 0],
          [0.205, -0.067, 0],
          [0.315, -0.064, 0],
        ],
        0.0038,
        mats.brushedBrass,
        36,
        32
      );
      armSecondary.add(rodWrap);

      const linenShape = new THREE.Shape();
      linenShape.moveTo(-0.092, 0);
      linenShape.lineTo(0.092, 0);
      linenShape.quadraticCurveTo(0.090, -0.062, 0.062, -0.082);
      linenShape.quadraticCurveTo(0.032, -0.068, 0, -0.102);
      linenShape.quadraticCurveTo(-0.032, -0.068, -0.062, -0.082);
      linenShape.quadraticCurveTo(-0.090, -0.062, -0.092, 0);

      const linenGeo = trackGeo(
        new THREE.ExtrudeGeometry(linenShape, {
          depth: 0.006,
          curveSegments: 36,
          bevelEnabled: true,
          bevelThickness: 0.0025,
          bevelSize: 0.0025,
          bevelSegments: 4,
        })
      );
      linenGeo.translate(0, 0, -0.003);
      linenGeo.computeVertexNormals();
      applyVertexAO(linenGeo, (x, y) => (y > -0.015 ? 0.78 : 0.98));
      addMesh(armSecondary, linenGeo, mats.wovenLinen, [0.205, -0.066, 0]);

      // 吊挂小圆环（Tertiary）
      const eyeletGeo = trackGeo(new THREE.TorusGeometry(0.0065, 0.0018, 24, 36));
      eyeletGeo.computeVertexNormals();
      applyVertexAO(eyeletGeo, () => 0.82);
      addMesh(armTertiary, eyeletGeo, mats.brushedBrass, [0.135, -0.059, 0]);
      addMesh(armTertiary, eyeletGeo, mats.brushedBrass, [0.275, -0.059, 0]);
    }

    // [Tertiary] 燕尾压边黄铜嵌条、双面铆钉阵列、铰链一字槽锁紧螺丝与套箍铆钉
    const seamX = spec.length - 0.193;
    addMesh(armTertiary, seamTrimGeo, mats.brushedBrass, [seamX, 0, 0]);

    for (let side of [-1, 1]) {
      // 燕尾接缝铆钉
      addMesh(
        armTertiary,
        domedRivetGeo,
        mats.brushedBrass,
        [seamX + 0.002, 0.036, side * 0.020],
        [side > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0]
      );
      addMesh(
        armTertiary,
        domedRivetGeo,
        mats.brushedBrass,
        [seamX + 0.002, -0.036, side * 0.020],
        [side > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0]
      );

      // 根部护板四颗铆钉
      [-0.068, -0.018].forEach((rx) => {
        [0.024, -0.024].forEach((ry) => {
          addMesh(
            armTertiary,
            domedRivetGeo,
            mats.brushedBrass,
            [rx, ry, side * 0.020],
            [side > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0]
          );
        });
      });

      // 铰链耳座一字槽锁紧螺丝
      const hingeScrew = createSlottedScrew(mats.brushedBrass);
      hingeScrew.position.set(poleR + 0.024, 0, side * 0.022);
      hingeScrew.rotation.x = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      pTertiary.add(hingeScrew);
    }

    // 抱柱套箍环形铆钉
    for (let r = 0; r < 6; r++) {
      const ra = (r * Math.PI) / 3 + 0.52;
      addMesh(
        pTertiary,
        domedRivetGeo,
        mats.brushedBrass,
        [Math.sin(ra) * (poleR + 0.011), 0, Math.cos(ra) * (poleR + 0.011)],
        [Math.PI / 2, 0, -ra]
      );
    }
  });

  // ============================================================================
  // 总成四：顶部黄铜五角星罗盘柱头总成 (y = 2.68m -> 精确抵达 3.00m)
  // ============================================================================
  const finialAssembly = new THREE.Group();
  finialAssembly.name = 'FinialAssembly';
  finialAssembly.position.set(0, 2.68, 0);

  const finPrimary = new THREE.Group();
  finPrimary.name = 'Primary_UrnAndStarCompass';
  const finSecondary = new THREE.Group();
  finSecondary.name = 'Secondary_AstrolabeRingsAndNeedles';
  const finTertiary = new THREE.Group();
  finTertiary.name = 'Tertiary_CabochonGemAndTicks';
  finialAssembly.add(finPrimary, finSecondary, finTertiary);
  root.add(finialAssembly);

  // [Primary] 车削古典宝瓶基座（y_local = 0.00 -> 0.088m，即世界 y = 2.68 -> 2.768m）
  const finialUrnGeo = createFilletedLatheGeometry(
    [
      [0.0, 0.0],
      [0.052, 0.0],
      [0.055, 0.014],
      [0.032, 0.036],
      [0.044, 0.058],
      [0.022, 0.082],
      [0.0, 0.088],
    ],
    0.004,
    64,
    (x, y) => (y < 0.012 || Math.abs(y - 0.036) < 0.008 ? 0.76 : 0.98)
  );
  addMesh(finPrimary, finialUrnGeo, mats.verdigrisCopper);

  // [Primary] 圆润谷角立体倒角五角星罗盘主体（中心位于 y_local = 0.180，即 y = 2.86m）
  const starCenterY = 0.180;
  const starShape = new THREE.Shape();
  const starPts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.068 : 0.027;
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    starPts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  for (let i = 0; i < 10; i++) {
    const prev = starPts[(i - 1 + 10) % 10];
    const curr = starPts[i];
    const next = starPts[(i + 1) % 10];
    const cr = i % 2 === 0 ? 0.0045 : 0.0065;
    const p1 = curr.clone().add(prev.clone().sub(curr).normalize().multiplyScalar(cr));
    const p2 = curr.clone().add(next.clone().sub(curr).normalize().multiplyScalar(cr));
    if (i === 0) starShape.moveTo(p1.x, p1.y);
    else starShape.lineTo(p1.x, p1.y);
    starShape.quadraticCurveTo(curr.x, curr.y, p2.x, p2.y);
  }
  starShape.closePath();

  const starGeo = trackGeo(
    new THREE.ExtrudeGeometry(starShape, {
      depth: 0.016,
      curveSegments: 36,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.0045,
      bevelSegments: 5,
    })
  );
  starGeo.translate(0, 0, -0.008);
  starGeo.computeVertexNormals();
  applyVertexAO(starGeo, (x, y) => {
    const d = Math.hypot(x, y);
    return d < 0.032 ? 0.80 : 0.99;
  });
  addMesh(finPrimary, starGeo, mats.brushedBrass, [0, starCenterY, 0]);

  // [Primary] 顶部车削尖塔顶针（y_local = 0.268 -> 0.320m，精准抵达世界总高 y = 3.000m）
  const spireGeo = createFilletedLatheGeometry(
    [
      [0.0, 0.268],
      [0.016, 0.268],
      [0.019, 0.278],
      [0.009, 0.296],
      [0.0025, 0.317],
      [0.0, 0.320],
    ],
    0.002,
    48,
    (x, y) => (y < 0.274 ? 0.82 : 1.0)
  );
  addMesh(finPrimary, spireGeo, mats.brushedBrass);

  // [Secondary] 双环星盘外框（64 段 Torus）+ 四向车削方位短针
  const outerCompassRingGeo = trackGeo(new THREE.TorusGeometry(0.092, 0.0082, 32, 64));
  outerCompassRingGeo.computeVertexNormals();
  applyVertexAO(outerCompassRingGeo, () => 0.96);
  addMesh(finSecondary, outerCompassRingGeo, mats.brushedBrass, [0, starCenterY, 0]);

  const innerMeridianRingGeo = trackGeo(new THREE.TorusGeometry(0.076, 0.0052, 32, 64));
  innerMeridianRingGeo.computeVertexNormals();
  applyVertexAO(innerMeridianRingGeo, () => 0.90);
  addMesh(finSecondary, innerMeridianRingGeo, mats.verdigrisCopper, [0, starCenterY, 0], [0, Math.PI / 2, 0]);

  const cardinalNeedleGeo = createFilletedLatheGeometry(
    [
      [0.0, 0.0],
      [0.011, 0.005],
      [0.013, 0.018],
      [0.006, 0.048],
      [0.002, 0.068],
      [0.0, 0.072],
    ],
    0.002,
    40,
    (x, y) => (y < 0.012 ? 0.78 : 0.98)
  );
  for (let c = 0; c < 4; c++) {
    const ca = (c * Math.PI) / 2;
    addMesh(
      finSecondary,
      cardinalNeedleGeo,
      mats.verdigrisCopper,
      [Math.sin(ca) * 0.048, starCenterY, Math.cos(ca) * 0.048],
      [Math.PI / 2, 0, -ca]
    );
  }

  // [Tertiary] 双面镶嵌微透光海青琉璃罗盘宝珠（transmission）+ 外环 16 颗刻度珠钉
  const bezelRingGeo = trackGeo(new THREE.TorusGeometry(0.018, 0.0038, 28, 48));
  bezelRingGeo.computeVertexNormals();
  applyVertexAO(bezelRingGeo, () => 0.84);

  const gemSphereGeo = trackGeo(new THREE.SphereGeometry(0.0175, 40, 32));
  gemSphereGeo.computeVertexNormals();
  applyVertexAO(gemSphereGeo, () => 1.0);

  for (let side of [-1, 1]) {
    addMesh(finTertiary, bezelRingGeo, mats.brushedBrass, [0, starCenterY, side * 0.012]);
    addMesh(finTertiary, gemSphereGeo, mats.compassCabochonGem, [0, starCenterY, side * 0.012], [0, 0, 0], [1, 1, 0.62]);
  }

  const tickBeadGeo = trackGeo(new THREE.SphereGeometry(0.0036, 24, 20));
  tickBeadGeo.computeVertexNormals();
  applyVertexAO(tickBeadGeo, () => 0.92);
  for (let t = 0; t < 16; t++) {
    const ta = (t / 16) * Math.PI * 2;
    addMesh(finTertiary, tickBeadGeo, mats.brushedBrass, [
      Math.sin(ta) * 0.100,
      starCenterY + Math.cos(ta) * 0.100,
      0,
    ]);
  }

  // ============================================================================
  // 4. 统一法线校验、全节点阴影开启与资源销毁接口
  // ============================================================================
  root.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;

      const geo = node.geometry;
      if (geo) {
        if (!geo.attributes.normal) {
          geo.computeVertexNormals();
        }
        // 确保所有挂载 MeshPhysicalMaterial(vertexColors: true) 的几何体都具备 color 属性
        if (!geo.attributes.color) {
          applyVertexAO(geo, () => 1.0);
        }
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
