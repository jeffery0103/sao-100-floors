/**
 * octagonalArtisanFountain.js
 * Stylized Semi-Realistic Game 3D Asset Generator (Studio Ghibli-meets-Handcrafted PBR, SAO Floor 43 Aesthetic)
 *
 * Dimensions: ~4.50m wide x ~3.20m tall, resting flat on y = 0 plane.
 * Architecture:
 *  - Zero sharp 90-degree primitives (no raw BoxGeometry / low-poly CylinderGeometry).
 *  - Smooth 64-segment corner-filleted octagonal lofted moldings, 64-segment filleted LatheGeometry,
 *    beveled ExtrudeGeometry, RoundedBoxGeometry, and CatmullRomCurve3 + TubeGeometry structures.
 *  - Strict Primary / Secondary / Tertiary hierarchical THREE.Group organization.
 *  - OffscreenCanvas procedural PBR textures (map + roughnessMap + bumpMap + AO gradients)
 *    bound to THREE.MeshPhysicalMaterial with vertexColors crevice AO.
 *  - Full castShadow / receiveShadow traversal and smooth vertex normals.
 */
import * as THREE from './lite-three.js';
import { RoundedBoxGeometry } from './rounded-box.js';
// ============================================================================
// 1. DETERMINISTIC PRNG & OFFSCREEN CANVAS PROCEDURAL PBR TEXTURE ENGINE
// ============================================================================
function createSeededRandom(initialSeed = 43043) {
  let s = initialSeed % 2147483647;
  if (s <= 0) s += 2147483646;
  return function nextRand() {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
function createOffscreenSurface(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}
function configureTexture(canvas, { isSRGB = false, repeatX = 1, repeatY = 1 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (isSRGB) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
/**
 * Sun-warmed Cream Limestone (#EAD1AD)
 * Dressed ashlar courses, beveled mortar AO grooves, chisel marks, fossil pores.
 */
function createLimestonePBRMaps(rand) {
  const size = 1024;
  const diffC = createOffscreenSurface(size, size);
  const roughC = createOffscreenSurface(size, size);
  const bumpC = createOffscreenSurface(size, size);
  const dCtx = diffC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  dCtx.fillStyle = '#EAD1AD';
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#cfcfcf';
  bCtx.fillRect(0, 0, size, size);
  // Painterly Ghibli sunlit mineral clouds
  for (let i = 0; i < 620; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 20 + rand() * 84;
    const g = dCtx.createRadialGradient(x, y, 2, x, y, rad);
    const pick = rand();
    if (pick < 0.46) {
      g.addColorStop(0, 'rgba(252, 239, 216, 0.20)');
    } else if (pick < 0.84) {
      g.addColorStop(0, 'rgba(212, 180, 138, 0.18)');
    } else {
      g.addColorStop(0, 'rgba(232, 198, 158, 0.15)');
    }
    g.addColorStop(1, 'rgba(234, 209, 173, 0)');
    dCtx.fillStyle = g;
    dCtx.beginPath();
    dCtx.arc(x, y, rad, 0, Math.PI * 2);
    dCtx.fill();
  }
  // Dressed ashlar masonry blocks + per-block AO edge vignette + mason chisel marks
  const rows = 8;
  const rowH = size / rows;
  const cols = 4;
  const colW = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shift = (rand() - 0.5) * 16;
      dCtx.fillStyle = shift > 0
        ? `rgba(255, 246, 228, ${(Math.abs(shift) / 135).toFixed(3)})`
        : `rgba(178, 144, 104, ${(Math.abs(shift) / 145).toFixed(3)})`;
      dCtx.fillRect(bx + 4, by + 4, colW - 8, rowH - 8);
      // Soft ambient occlusion gradient near mortar seams
      const aoTop = dCtx.createLinearGradient(0, by, 0, by + 18);
      aoTop.addColorStop(0, 'rgba(136, 105, 70, 0.24)');
      aoTop.addColorStop(1, 'rgba(136, 105, 70, 0)');
      dCtx.fillStyle = aoTop;
      dCtx.fillRect(bx, by, colW, 18);
      // Hand-chiseled dressing strokes in bump & roughness
      bCtx.strokeStyle = 'rgba(246, 246, 246, 0.20)';
      rCtx.strokeStyle = 'rgba(195, 195, 195, 0.22)';
      bCtx.lineWidth = 1.6;
      rCtx.lineWidth = 2.0;
      for (let k = 0; k < 18; k++) {
        const sx = bx + 12 + rand() * (colW - 24);
        const sy = by + 10 + rand() * (rowH - 20);
        const ex = sx + 10 + rand() * 16;
        const ey = sy + (rand() - 0.5) * 5;
        bCtx.beginPath();
        bCtx.moveTo(sx, sy);
        bCtx.lineTo(ex, ey);
        bCtx.stroke();
        rCtx.beginPath();
        rCtx.moveTo(sx, sy);
        rCtx.lineTo(ex, ey);
        rCtx.stroke();
      }
    }
  }
  // Mortar joints & highlight bevels
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    dCtx.strokeStyle = 'rgba(156, 124, 88, 0.38)';
    dCtx.lineWidth = 3.2;
    dCtx.beginPath();
    dCtx.moveTo(0, y);
    dCtx.lineTo(size, y);
    dCtx.stroke();
    dCtx.strokeStyle = 'rgba(255, 247, 232, 0.42)';
    dCtx.lineWidth = 2.0;
    dCtx.beginPath();
    dCtx.moveTo(0, y + 3.5);
    dCtx.lineTo(size, y + 3.5);
    dCtx.stroke();
    bCtx.strokeStyle = '#5a5a5a';
    bCtx.lineWidth = 4.5;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
    rCtx.strokeStyle = '#f0f0f0';
    rCtx.lineWidth = 5.5;
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.lineTo(size, y);
    rCtx.stroke();
    const offset = (r % 2) * (colW * 0.5);
    for (let c = 0; c <= cols; c++) {
      const x = (c * colW + offset) % size;
      dCtx.strokeStyle = 'rgba(156, 124, 88, 0.30)';
      dCtx.lineWidth = 2.6;
      dCtx.beginPath();
      dCtx.moveTo(x, y);
      dCtx.lineTo(x, y + rowH);
      dCtx.stroke();
      bCtx.strokeStyle = '#666666';
      bCtx.lineWidth = 3.8;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x, y + rowH);
      bCtx.stroke();
    }
  }
  // Travertine micro-pores & mineral flecks
  for (let i = 0; i < 3800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 3.4;
    const h = 1 + rand() * 2.2;
    const isPore = rand() > 0.46;
    dCtx.fillStyle = isPore ? 'rgba(168, 136, 98, 0.24)' : 'rgba(255, 245, 228, 0.26)';
    dCtx.fillRect(x, y, w, h);
    bCtx.fillStyle = isPore ? 'rgba(92, 92, 92, 0.42)' : 'rgba(248, 248, 248, 0.30)';
    bCtx.fillRect(x, y, w, h);
  }
  return {
    map: configureTexture(diffC, { isSRGB: true, repeatX: 2, repeatY: 2 }),
    roughnessMap: configureTexture(roughC, { repeatX: 2, repeatY: 2 }),
    bumpMap: configureTexture(bumpC, { repeatX: 2, repeatY: 2 })
  };
}
/**
 * Aged Verdigris Oxidized Copper (#51AFA1)
 * Hand-planished hammer facets, turquoise patina streaks, rubbed bronze edge wear.
 */
function createVerdigrisPBRMaps(rand) {
  const size = 1024;
  const diffC = createOffscreenSurface(size, size);
  const roughC = createOffscreenSurface(size, size);
  const bumpC = createOffscreenSurface(size, size);
  const dCtx = diffC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  dCtx.fillStyle = '#51AFA1';
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#929292';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  // Coppersmith planishing dimples
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 7 + rand() * 17;
    const bg = bCtx.createRadialGradient(x, y, 1, x, y, r);
    bg.addColorStop(0, 'rgba(102, 102, 102, 0.34)');
    bg.addColorStop(0.75, 'rgba(154, 154, 154, 0.20)');
    bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }
  // Patina blooms, vertical oxidation runoff & antique bronze rubbed highlights
  for (let i = 0; i < 680; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 10 + rand() * 36;
    const ry = 22 + rand() * 94;
    const g = dCtx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    const mode = rand();
    if (mode < 0.45) {
      g.addColorStop(0, 'rgba(132, 218, 202, 0.25)');
      rCtx.fillStyle = 'rgba(214, 214, 214, 0.20)';
    } else if (mode < 0.80) {
      g.addColorStop(0, 'rgba(42, 122, 111, 0.28)');
      rCtx.fillStyle = 'rgba(150, 150, 150, 0.20)';
    } else {
      g.addColorStop(0, 'rgba(168, 120, 78, 0.22)');
      rCtx.fillStyle = 'rgba(72, 72, 72, 0.28)';
    }
    g.addColorStop(1, 'rgba(81, 175, 161, 0)');
    dCtx.fillStyle = g;
    dCtx.beginPath();
    dCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    dCtx.fill();
    rCtx.beginPath();
    rCtx.ellipse(x, y, rx * 0.82, ry * 0.82, 0, 0, Math.PI * 2);
    rCtx.fill();
  }
  // Micro-scratches & artisan burnishing lines
  bCtx.strokeStyle = 'rgba(175, 175, 175, 0.18)';
  bCtx.lineWidth = 1;
  for (let i = 0; i < 320; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const ang = (rand() - 0.5) * 0.6;
    const len = 12 + rand() * 34;
    bCtx.beginPath();
    bCtx.moveTo(sx, sy);
    bCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    bCtx.stroke();
  }
  return {
    map: configureTexture(diffC, { isSRGB: true, repeatX: 2, repeatY: 2 }),
    roughnessMap: configureTexture(roughC, { repeatX: 2, repeatY: 2 }),
    bumpMap: configureTexture(bumpC, { repeatX: 2, repeatY: 2 })
  };
}
/**
 * Warm Brushed Brass (#ECAF62)
 * Anisotropic satin brush grain, subtle edge tarnish AO, micro-wear scratches.
 */
function createBrushedBrassPBRMaps(rand) {
  const size = 512;
  const diffC = createOffscreenSurface(size, size);
  const roughC = createOffscreenSurface(size, size);
  const bumpC = createOffscreenSurface(size, size);
  const dCtx = diffC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  dCtx.fillStyle = '#ECAF62';
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  // Warm golden luster modulation
  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 72;
    const g = dCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(255, 224, 168, 0.22)' : 'rgba(182, 120, 48, 0.20)');
    g.addColorStop(1, 'rgba(236, 175, 98, 0)');
    dCtx.fillStyle = g;
    dCtx.beginPath();
    dCtx.arc(x, y, r, 0, Math.PI * 2);
    dCtx.fill();
  }
  // Anisotropic brushed metal strokes
  for (let y = 0; y < size; y++) {
    const hi = rand() > 0.5;
    dCtx.fillStyle = hi ? 'rgba(255, 230, 182, 0.13)' : 'rgba(174, 114, 42, 0.13)';
    dCtx.fillRect(0, y, size, 1);
    const rv = Math.floor(72 + rand() * 44);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, size, 1);
    const bv = Math.floor(116 + rand() * 24);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 1);
  }
  // Fine Diagonal Polish Scratches
  rCtx.strokeStyle = 'rgba(42, 42, 42, 0.28)';
  bCtx.strokeStyle = 'rgba(160, 160, 160, 0.24)';
  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 10 + rand() * 28;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + len, y + (rand() - 0.5) * 4);
    rCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + len, y + (rand() - 0.5) * 4);
    bCtx.stroke();
  }
  return {
    map: configureTexture(diffC, { isSRGB: true, repeatX: 2, repeatY: 2 }),
    roughnessMap: configureTexture(roughC, { repeatX: 2, repeatY: 2 }),
    bumpMap: configureTexture(bumpC, { repeatX: 2, repeatY: 2 })
  };
}
/**
 * Dark Chestnut Carved Timber (#5E3522)
 * Cathedral woodgrain, vessel pores, hand-rubbed beeswax sheen, joinery seam AO.
 */
function createChestnutTimberPBRMaps(rand) {
  const size = 512;
  const diffC = createOffscreenSurface(size, size);
  const roughC = createOffscreenSurface(size, size);
  const bumpC = createOffscreenSurface(size, size);
  const dCtx = diffC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  dCtx.fillStyle = '#5E3522';
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);
  // Flowing cathedral grain ribbons
  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const w = 1.2 + rand() * 6.5;
    const dark = rand() > 0.45;
    dCtx.fillStyle = dark ? 'rgba(56, 27, 14, 0.32)' : 'rgba(128, 76, 50, 0.25)';
    dCtx.fillRect(x, 0, w, size);
    rCtx.fillStyle = dark ? 'rgba(145, 145, 145, 0.25)' : 'rgba(88, 88, 88, 0.22)';
    rCtx.fillRect(x, 0, w, size);
    bCtx.fillStyle = dark ? 'rgba(102, 102, 102, 0.30)' : 'rgba(152, 152, 152, 0.24)';
    bCtx.fillRect(x, 0, w, size);
  }
  // Hardwood open vessel pores
  for (let i = 0; i < 1400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 4 + rand() * 14;
    dCtx.fillStyle = 'rgba(38, 18, 9, 0.28)';
    dCtx.fillRect(x, y, 1.2, h);
    bCtx.fillStyle = 'rgba(64, 64, 64, 0.38)';
    bCtx.fillRect(x, y, 1.2, h);
  }
  // Plank joinery AO grooves
  for (let p = 1; p < 4; p++) {
    const y = (size / 4) * p;
    const ao = dCtx.createLinearGradient(0, y - 8, 0, y + 8);
    ao.addColorStop(0, 'rgba(36, 16, 8, 0)');
    ao.addColorStop(0.5, 'rgba(36, 16, 8, 0.45)');
    ao.addColorStop(1, 'rgba(36, 16, 8, 0)');
    dCtx.fillStyle = ao;
    dCtx.fillRect(0, y - 8, size, 16);
    bCtx.fillStyle = '#424242';
    bCtx.fillRect(0, y - 1, size, 3);
  }
  return {
    map: configureTexture(diffC, { isSRGB: true, repeatX: 1, repeatY: 1 }),
    roughnessMap: configureTexture(roughC, { repeatX: 1, repeatY: 1 }),
    bumpMap: configureTexture(bumpC, { repeatX: 1, repeatY: 1 })
  };
}
/**
 * Matte Woven Linen Awning
 * Warp/weft herringbone weave, stitched seam AO, sage & ochre artisan trim bands.
 */
function createWovenLinenPBRMaps(rand) {
  const size = 512;
  const diffC = createOffscreenSurface(size, size);
  const roughC = createOffscreenSurface(size, size);
  const bumpC = createOffscreenSurface(size, size);
  const dCtx = diffC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  dCtx.fillStyle = '#F4EBDD';
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e2e2e2';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  const step = 4;
  for (let y = 0; y < size; y += step) {
    const even = (y / step) % 2 === 0;
    dCtx.fillStyle = even ? 'rgba(214, 196, 170, 0.34)' : 'rgba(255, 252, 245, 0.34)';
    dCtx.fillRect(0, y, size, 2);
    bCtx.fillStyle = even ? '#a2a2a2' : '#646464';
    bCtx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += step) {
    const even = (x / step) % 2 === 0;
    dCtx.fillStyle = even ? 'rgba(208, 190, 164, 0.28)' : 'rgba(255, 252, 246, 0.28)';
    dCtx.fillRect(x, 0, 2, size);
    bCtx.fillStyle = even ? '#9a9a9a' : '#6a6a6a';
    bCtx.fillRect(x, 0, 2, size);
  }
  // Organic flax slub variations
  for (let i = 0; i < 500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    dCtx.fillStyle = 'rgba(196, 176, 148, 0.18)';
    dCtx.fillRect(x, y, 6 + rand() * 18, 1.5);
    rCtx.fillStyle = 'rgba(250, 250, 250, 0.30)';
    rCtx.fillRect(x, y, 6 + rand() * 18, 2);
  }
  // Artisan woven sage-green & warm brass-ochre border stripes
  dCtx.fillStyle = 'rgba(142, 178, 144, 0.62)';
  dCtx.fillRect(0, size - 58, size, 20);
  dCtx.fillStyle = 'rgba(228, 172, 102, 0.56)';
  dCtx.fillRect(0, size - 32, size, 9);
  return {
    map: configureTexture(diffC, { isSRGB: true, repeatX: 3, repeatY: 1 }),
    roughnessMap: configureTexture(roughC, { repeatX: 3, repeatY: 1 }),
    bumpMap: configureTexture(bumpC, { repeatX: 4, repeatY: 2 })
  };
}
/**
 * Pastel Botanical & Floral PBR Maps (Peach Pink, Buttercream, Sage Green)
 * Eliminates flat solid-color petals/leaves by generating organic venation, base AO & velvety micro-roughness
 */
function createBotanicalPBRMaps(baseHex, coreShadowHex, highlightHex, rand) {
  const size = 256;
  const diffC = createOffscreenSurface(size, size);
  const roughC = createOffscreenSurface(size, size);
  const bumpC = createOffscreenSurface(size, size);
  const dCtx = diffC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  // Soft base-to-tip botanical gradient with base AO
  const grad = dCtx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0, coreShadowHex);
  grad.addColorStop(0.45, baseHex);
  grad.addColorStop(1, highlightHex);
  dCtx.fillStyle = grad;
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c6c6c6';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  // Delicate botanical veins & cellular velvet texture
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * size;
    dCtx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    dCtx.lineWidth = 1.2;
    dCtx.beginPath();
    dCtx.moveTo(x, size);
    dCtx.quadraticCurveTo(x + (rand() - 0.5) * 14, size * 0.5, x + (rand() - 0.5) * 8, 0);
    dCtx.stroke();
    bCtx.strokeStyle = i % 2 === 0 ? 'rgba(152, 152, 152, 0.28)' : 'rgba(104, 104, 104, 0.24)';
    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, size);
    bCtx.quadraticCurveTo(x + (rand() - 0.5) * 14, size * 0.5, x + (rand() - 0.5) * 8, 0);
    bCtx.stroke();
  }
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rv = Math.floor(175 + rand() * 55);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, 2, 2);
  }
  return {
    map: configureTexture(diffC, { isSRGB: true }),
    roughnessMap: configureTexture(roughC),
    bumpMap: configureTexture(bumpC)
  };
}
/**
 * Calm Water Surface & Submerged Octagonal Mosaic Basin Floor PBR Maps
 */
function createWaterAndBasinFloorPBRMaps(rand) {
  const size = 512;
  // 1. Submerged octagonal stone mosaic with subtle caustic light lace & perimeter AO
  const floorDiff = createOffscreenSurface(size, size);
  const floorRough = createOffscreenSurface(size, size);
  const floorBump = createOffscreenSurface(size, size);
  const fCtx = floorDiff.getContext('2d');
  const frCtx = floorRough.getContext('2d');
  const fbCtx = floorBump.getContext('2d');
  const rg = fCtx.createRadialGradient(size / 2, size / 2, 18, size / 2, size / 2, size * 0.5);
  rg.addColorStop(0, '#55a399');
  rg.addColorStop(0.72, '#74bcb1');
  rg.addColorStop(1, '#4f8f85'); // soft inner wall submerged AO
  fCtx.fillStyle = rg;
  fCtx.fillRect(0, 0, size, size);
  frCtx.fillStyle = '#9e9e9e';
  frCtx.fillRect(0, 0, size, size);
  fbCtx.fillStyle = '#848484';
  fbCtx.fillRect(0, 0, size, size);
  // Concentric octagonal stone tile joints
  for (let r = 42; r < size * 0.48; r += 34) {
    fCtx.strokeStyle = 'rgba(38, 92, 85, 0.28)';
    fCtx.lineWidth = 2.2;
    fbCtx.strokeStyle = '#585858';
    fbCtx.lineWidth = 3.0;
    fCtx.beginPath();
    fbCtx.beginPath();
    for (let k = 0; k <= 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      const px = size / 2 + Math.cos(a) * r;
      const py = size / 2 + Math.sin(a) * r;
      if (k === 0) {
        fCtx.moveTo(px, py);
        fbCtx.moveTo(px, py);
      } else {
        fCtx.lineTo(px, py);
        fbCtx.lineTo(px, py);
      }
    }
    fCtx.stroke();
    fbCtx.stroke();
  }
  // Calm sunlit refraction ribbons on the submerged stone floor
  fCtx.strokeStyle = 'rgba(220, 252, 246, 0.24)';
  fCtx.lineWidth = 2.0;
  for (let i = 0; i < 56; i++) {
    const a = rand() * Math.PI * 2;
    const rr = 36 + rand() * (size * 0.38);
    const cx = size / 2 + Math.cos(a) * rr;
    const cy = size / 2 + Math.sin(a) * rr;
    fCtx.beginPath();
    fCtx.arc(cx, cy, 10 + rand() * 22, a, a + 1.35);
    fCtx.stroke();
  }
  // 2. Ultra-calm flat teal water surface micro-tension map (no splash, flat silhouette)
  const wDiff = createOffscreenSurface(256, 256);
  const wRough = createOffscreenSurface(256, 256);
  const wBump = createOffscreenSurface(256, 256);
  const wdCtx = wDiff.getContext('2d');
  const wrCtx = wRough.getContext('2d');
  const wbCtx = wBump.getContext('2d');
  const wg = wdCtx.createRadialGradient(128, 128, 12, 128, 128, 128);
  wg.addColorStop(0, '#3daea1');
  wg.addColorStop(0.82, '#49b8ab');
  wg.addColorStop(1, '#6ccbc0');
  wdCtx.fillStyle = wg;
  wdCtx.fillRect(0, 0, 256, 256);
  wrCtx.fillStyle = '#181818';
  wrCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 28; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rad = 18 + rand() * 44;
    const bg = wbCtx.createRadialGradient(x, y, 2, x, y, rad);
    bg.addColorStop(0, 'rgba(138, 138, 138, 0.25)');
    bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
    wbCtx.fillStyle = bg;
    wbCtx.beginPath();
    wbCtx.arc(x, y, rad, 0, Math.PI * 2);
    wbCtx.fill();
  }
  return {
    floor: {
      map: configureTexture(floorDiff, { isSRGB: true }),
      roughnessMap: configureTexture(floorRough),
      bumpMap: configureTexture(floorBump)
    },
    water: {
      map: configureTexture(wDiff, { isSRGB: true }),
      roughnessMap: configureTexture(wRough),
      bumpMap: configureTexture(wBump)
    }
  };
}
// ============================================================================
// 2. PHYSICAL MATERIAL LIBRARY (ALL MeshPhysicalMaterial + VERTEX AO SUPPORT)
// ============================================================================
function createFountainPhysicalMaterials(rand) {
  const limestoneMaps = createLimestonePBRMaps(rand);
  const verdigrisMaps = createVerdigrisPBRMaps(rand);
  const brassMaps = createBrushedBrassPBRMaps(rand);
  const timberMaps = createChestnutTimberPBRMaps(rand);
  const linenMaps = createWovenLinenPBRMaps(rand);
  const waterAndFloor = createWaterAndBasinFloorPBRMaps(rand);
  const peachMaps = createBotanicalPBRMaps('#F4B2A0', '#D98671', '#FCE0D6', rand);
  const butterMaps = createBotanicalPBRMaps('#FAE8BA', '#DFC17B', '#FFF7E0', rand);
  const sageMaps = createBotanicalPBRMaps('#92B492', '#688B6A', '#B6D1B4', rand);
  return {
    limestone: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: limestoneMaps.map,
      roughnessMap: limestoneMaps.roughnessMap,
      bumpMap: limestoneMaps.bumpMap,
      bumpScale: 0.012,
      roughness: 0.84,
      metalness: 0.01,
      clearcoat: 0.04,
      clearcoatRoughness: 0.78,
      sheen: 0.14,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xfff5e4),
      envMapIntensity: 0.52,
      vertexColors: true
    }),
    limestoneTrim: new THREE.MeshPhysicalMaterial({
      color: 0xf8f0e3,
      map: limestoneMaps.map,
      roughnessMap: limestoneMaps.roughnessMap,
      bumpMap: limestoneMaps.bumpMap,
      bumpScale: 0.009,
      roughness: 0.76,
      metalness: 0.01,
      clearcoat: 0.06,
      clearcoatRoughness: 0.72,
      envMapIntensity: 0.56,
      vertexColors: true
    }),
    limestoneRecessAO: new THREE.MeshPhysicalMaterial({
      color: 0xd9bc94,
      map: limestoneMaps.map,
      roughnessMap: limestoneMaps.roughnessMap,
      bumpMap: limestoneMaps.bumpMap,
      bumpScale: 0.014,
      roughness: 0.90,
      metalness: 0.01,
      envMapIntensity: 0.34,
      vertexColors: true
    }),
    verdigris: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: verdigrisMaps.map,
      roughnessMap: verdigrisMaps.roughnessMap,
      bumpMap: verdigrisMaps.bumpMap,
      bumpScale: 0.009,
      roughness: 0.46,
      metalness: 0.56,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.86,
      vertexColors: true
    }),
    verdigrisDeep: new THREE.MeshPhysicalMaterial({
      color: 0xcfece7,
      map: verdigrisMaps.map,
      roughnessMap: verdigrisMaps.roughnessMap,
      bumpMap: verdigrisMaps.bumpMap,
      bumpScale: 0.011,
      roughness: 0.54,
      metalness: 0.48,
      clearcoat: 0.18,
      clearcoatRoughness: 0.44,
      envMapIntensity: 0.74,
      vertexColors: true
    }),
    brass: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: brassMaps.map,
      roughnessMap: brassMaps.roughnessMap,
      bumpMap: brassMaps.bumpMap,
      bumpScale: 0.005,
      roughness: 0.28,
      metalness: 0.86,
      clearcoat: 0.34,
      clearcoatRoughness: 0.20,
      reflectivity: 0.9,
      envMapIntensity: 1.08,
      vertexColors: true
    }),
    brassRivet: new THREE.MeshPhysicalMaterial({
      color: 0xf9ca84,
      map: brassMaps.map,
      roughnessMap: brassMaps.roughnessMap,
      bumpMap: brassMaps.bumpMap,
      bumpScale: 0.003,
      roughness: 0.22,
      metalness: 0.90,
      clearcoat: 0.42,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.18,
      vertexColors: true
    }),
    timber: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: timberMaps.map,
      roughnessMap: timberMaps.roughnessMap,
      bumpMap: timberMaps.bumpMap,
      bumpScale: 0.012,
      roughness: 0.68,
      metalness: 0.02,
      clearcoat: 0.26,
      clearcoatRoughness: 0.44,
      envMapIntensity: 0.48,
      vertexColors: true
    }),
    timberCarvedDark: new THREE.MeshPhysicalMaterial({
      color: 0xd6bfb0,
      map: timberMaps.map,
      roughnessMap: timberMaps.roughnessMap,
      bumpMap: timberMaps.bumpMap,
      bumpScale: 0.015,
      roughness: 0.76,
      metalness: 0.02,
      clearcoat: 0.18,
      clearcoatRoughness: 0.52,
      envMapIntensity: 0.36,
      vertexColors: true
    }),
    linen: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: linenMaps.map,
      roughnessMap: linenMaps.roughnessMap,
      bumpMap: linenMaps.bumpMap,
      bumpScale: 0.008,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.46,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(0xfff9ee),
      envMapIntensity: 0.30,
      vertexColors: true
    }),
    floralPeach: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: peachMaps.map,
      roughnessMap: peachMaps.roughnessMap,
      bumpMap: peachMaps.bumpMap,
      bumpScale: 0.004,
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.55,
      sheen: 0.36,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color(0xffe6dc),
      envMapIntensity: 0.40,
      vertexColors: true
    }),
    floralButtercream: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: butterMaps.map,
      roughnessMap: butterMaps.roughnessMap,
      bumpMap: butterMaps.bumpMap,
      bumpScale: 0.004,
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.55,
      sheen: 0.36,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color(0xfff9e6),
      envMapIntensity: 0.40,
      vertexColors: true
    }),
    floralSage: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: sageMaps.map,
      roughnessMap: sageMaps.roughnessMap,
      bumpMap: sageMaps.bumpMap,
      bumpScale: 0.005,
      roughness: 0.78,
      metalness: 0.0,
      clearcoat: 0.10,
      clearcoatRoughness: 0.50,
      sheen: 0.28,
      sheenRoughness: 0.80,
      sheenColor: new THREE.Color(0xd9ebd6),
      envMapIntensity: 0.36,
      vertexColors: true
    }),
    basinFloor: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: waterAndFloor.floor.map,
      roughnessMap: waterAndFloor.floor.roughnessMap,
      bumpMap: waterAndFloor.floor.bumpMap,
      bumpScale: 0.010,
      roughness: 0.58,
      metalness: 0.02,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.45,
      vertexColors: true
    }),
    water: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: waterAndFloor.water.map,
      roughnessMap: waterAndFloor.water.roughnessMap,
      bumpMap: waterAndFloor.water.bumpMap,
      bumpScale: 0.0012,
      roughness: 0.06,
      metalness: 0.0,
      transmission: 0.76,
      thickness: 0.32,
      attenuationColor: new THREE.Color(0x257d73),
      attenuationDistance: 0.68,
      ior: 1.333,
      reflectivity: 0.55,
      clearcoat: 0.88,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.90,
      envMapIntensity: 0.92,
      vertexColors: true
    })
  };
}
// ============================================================================
// 3. HIGH-PRECISION BEVELED GEOMETRY & VERTEX-COLOR AO BUILDERS
// ============================================================================
const OCT_ANGLE = Math.PI / 8; // 22.5 deg aligns flat faces with N/S/E/W
/**
 * Computes smooth normals and bakes subtle directional/crevice Ambient Occlusion
 * into vertexColors so recessed moldings, undersides, and base seams gain 3D depth.
 */
function finalizeGeometryWithVertexAO(geometry, { aoStrength = 0.14 } = {}) {
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const bbox = geometry.boundingBox;
  const spanY = Math.max(0.001, bbox.max.y - bbox.min.y);
  const maxR = Math.max(
    0.001,
    Math.hypot(
      Math.max(Math.abs(bbox.min.x), Math.abs(bbox.max.x)),
      Math.max(Math.abs(bbox.min.z), Math.abs(bbox.max.z))
    )
  );
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = norm ? norm.getY(i) : 0.5;
    const normH = (y - bbox.min.y) / spanY;
    const radRatio = Math.hypot(x, z) / maxR;
    // Gentle darkening on downward-facing soffits, inner recesses & ground contact seam
    const undersideFactor = ny < 0 ? (-ny) * 0.45 : 0.0;
    const baseSeamFactor = (1.0 - Math.min(1.0, normH * 3.2)) * 0.35;
    const innerRecessFactor = (1.0 - Math.min(1.0, radRatio * 1.15)) * 0.25;
    const shade = THREE.MathUtils.clamp(
      1.0 - aoStrength * (undersideFactor + baseSeamFactor + innerRecessFactor),
      0.78,
      1.0
    );
    // Warm sunlit highlight tint at 1.0, slightly warm-umber shadow tint when occluded
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * (0.985 + 0.015 * shade);
    colors[i * 3 + 2] = shade * (0.965 + 0.035 * shade);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}
/**
 * Subdivides a 2D profile of [radiusOrWidth, y, optionalCornerFillet] points
 * so every transition corner is a smooth multi-segment quadratic fillet (zero 90° sharp corners).
 */
function buildFilleted2DProfile(rawPoints, defaultFillet = 0.012, cornerSteps = 6) {
  const out = [];
  const n = rawPoints.length;
  if (n < 3) {
    return rawPoints.map(([r, y]) => new THREE.Vector2(r, y));
  }
  out.push(new THREE.Vector2(rawPoints[0][0], rawPoints[0][1]));
  for (let i = 1; i < n - 1; i++) {
    const pPrev = new THREE.Vector2(rawPoints[i - 1][0], rawPoints[i - 1][1]);
    const pCurr = new THREE.Vector2(rawPoints[i][0], rawPoints[i][1]);
    const pNext = new THREE.Vector2(rawPoints[i + 1][0], rawPoints[i + 1][1]);
    const customFillet = rawPoints[i][2] !== undefined ? rawPoints[i][2] : defaultFillet;
    const vIn = pPrev.clone().sub(pCurr);
    const vOut = pNext.clone().sub(pCurr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    if (customFillet <= 0.0001 || lenIn < 0.0005 || lenOut < 0.0005) {
      out.push(pCurr);
      continue;
    }
    const cut = Math.min(customFillet, lenIn * 0.42, lenOut * 0.42);
    const pStart = pCurr.clone().add(vIn.normalize().multiplyScalar(cut));
    const pEnd = pCurr.clone().add(vOut.normalize().multiplyScalar(cut));
    for (let s = 0; s <= cornerSteps; s++) {
      const t = s / cornerSteps;
      const omt = 1 - t;
      const x = omt * omt * pStart.x + 2 * omt * t * pCurr.x + t * t * pEnd.x;
      const y = omt * omt * pStart.y + 2 * omt * t * pCurr.y + t * t * pEnd.y;
      out.push(new THREE.Vector2(x, y));
    }
  }
  out.push(new THREE.Vector2(rawPoints[n - 1][0], rawPoints[n - 1][1]));
  return out;
}
/**
 * Generates a closed 64-segment unit-apothem octagon ring in XZ with smooth rounded corners!
 * For flat-to-flat width W, actual XZ = unitPoint * (W * 0.5).
 */
function buildFilletedOctagonUnitRing(cornerFilletRatio = 0.11, arcStepsPerCorner = 6, flatSubdivs = 2) {
  const rho = THREE.MathUtils.clamp(cornerFilletRatio, 0.02, 0.32);
  const centerDist = (1.0 - rho) / Math.cos(OCT_ANGLE);
  const cornerArcPoints = [];
  for (let c = 0; c < 8; c++) {
    const cornerRay = c * (Math.PI / 4) + OCT_ANGLE;
    const cx = centerDist * Math.sin(cornerRay);
    const cz = centerDist * Math.cos(cornerRay);
    const startPhi = c * (Math.PI / 4);
    const endPhi = (c + 1) * (Math.PI / 4);
    const arc = [];
    for (let s = 0; s <= arcStepsPerCorner; s++) {
      const phi = THREE.MathUtils.lerp(startPhi, endPhi, s / arcStepsPerCorner);
      arc.push({
        x: cx + rho * Math.sin(phi),
        z: cz + rho * Math.cos(phi)
      });
    }
    cornerArcPoints.push(arc);
  }
  const ring = [];
  for (let c = 0; c < 8; c++) {
    const arc = cornerArcPoints[c];
    for (let s = 0; s < arc.length - 1; s++) {
      ring.push(arc[s]);
    }
    const arcEnd = arc[arc.length - 1];
    const nextArcStart = cornerArcPoints[(c + 1) % 8][0];
    for (let f = 0; f < flatSubdivs; f++) {
      const t = f / flatSubdivs;
      ring.push({
        x: THREE.MathUtils.lerp(arcEnd.x, nextArcStart.x, t),
        z: THREE.MathUtils.lerp(arcEnd.z, nextArcStart.z, t)
      });
    }
  }
  // Close seam cleanly for UVs
  ring.push({ x: ring[0].x, z: ring[0].z });
  return ring; // 8 * (6 + 2) + 1 = 65 vertices (64 radial segments!)
}
/**
 * Lofts a smooth filleted [flatWidth, y, cornerRadius] profile around a 64-segment
 * rounded-corner octagon, producing zero sharp 90-degree edges anywhere.
 */
function createFilletedOctagonLoftGeometry(
  rawProfileWY,
  { cornerFilletRatio = 0.10, profileFillet = 0.012, aoStrength = 0.14 } = {}
) {
  const profile = buildFilleted2DProfile(rawProfileWY, profileFillet, 6);
  const ring = buildFilletedOctagonUnitRing(cornerFilletRatio, 6, 2); // 64 radial segments
  const ringCount = ring.length;
  const profCount = profile.length;
  // Compute cumulative arc length along profile for distortion-free V coordinates
  const vCoords = [0];
  let totalArc = 0;
  for (let j = 1; j < profCount; j++) {
    totalArc += profile[j].distanceTo(profile[j - 1]);
    vCoords.push(totalArc);
  }
  const invArc = totalArc > 0.0001 ? 1 / totalArc : 1;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j < profCount; j++) {
    const apothem = profile[j].x * 0.5;
    const py = profile[j].y;
    const v = vCoords[j] * invArc;
    for (let i = 0; i < ringCount; i++) {
      const u = i / (ringCount - 1);
      positions.push(ring[i].x * apothem, py, ring[i].z * apothem);
      uvs.push(u * 2.0, v * 2.0);
    }
  }
  for (let j = 0; j < profCount - 1; j++) {
    for (let i = 0; i < ringCount - 1; i++) {
      const a = j * ringCount + i;
      const b = j * ringCount + (i + 1);
      const c = (j + 1) * ringCount + (i + 1);
      const d = (j + 1) * ringCount + i;
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return finalizeGeometryWithVertexAO(geo, { aoStrength });
}
/**
 * High-resolution 64-segment circular LatheGeometry with automatic profile corner filleting.
 */
function createSmoothLatheGeometry(rawProfileRY, { segments = 64, profileFillet = 0.008, aoStrength = 0.14 } = {}) {
  const pts = buildFilleted2DProfile(rawProfileRY, profileFillet, 6);
  const geo = new THREE.LatheGeometry(pts, segments);
  return finalizeGeometryWithVertexAO(geo, { aoStrength });
}
/**
 * RoundedBoxGeometry wrapper with vertex AO & 6 bevel segments (zero 90° corners).
 */
function createBeveledBoxGeometry(width, height, depth, radius = 0.012, smoothness = 6, aoStrength = 0.12) {
  const safeR = Math.min(radius, width * 0.45, height * 0.45, depth * 0.45);
  const geo = new RoundedBoxGeometry(width, height, depth, smoothness, safeR);
  return finalizeGeometryWithVertexAO(geo, { aoStrength });
}
/**
 * CatmullRomCurve3 + TubeGeometry builder with smooth hemispherical end-caps.
 */
function createCappedTubeGroup(points, radius, material, { tubularSegments = 48, radialSegments = 24, closed = false } = {}) {
  const grp = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.45);
  const tubeGeo = finalizeGeometryWithVertexAO(
    new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, closed),
    { aoStrength: 0.12 }
  );
  grp.add(new THREE.Mesh(tubeGeo, material));
  if (!closed && points.length >= 2) {
    const capGeo = finalizeGeometryWithVertexAO(new THREE.SphereGeometry(radius, 24, 16), { aoStrength: 0.10 });
    const startCap = new THREE.Mesh(capGeo, material);
    startCap.position.copy(points[0]);
    const endCap = new THREE.Mesh(capGeo, material);
    endCap.position.copy(points[points.length - 1]);
    grp.add(startCap, endCap);
  }
  return grp;
}
// ============================================================================
// 4. SECONDARY & TERTIARY MICRO-DETAIL COMPONENT FACTORIES
// ============================================================================
function createSharedMicroGeometries() {
  // Turned dome-head rivet with micro flange collar (36 segments)
  const domeRivetGeo = createSmoothLatheGeometry(
    [
      [0.000, -0.004, 0],
      [0.015, -0.004, 0.002],
      [0.016, 0.001, 0.002],
      [0.013, 0.003, 0.002],
      [0.011, 0.010, 0.004],
      [0.005, 0.014, 0.003],
      [0.000, 0.015, 0]
    ],
    { segments: 36, profileFillet: 0.002, aoStrength: 0.12 }
  );
  // Orient along +Y by default; easy to point outward with quaternion
  const rosettePetalGeo = (() => {
    const g = new THREE.SphereGeometry(0.025, 24, 18);
    g.scale(1.08, 0.42, 0.84);
    return finalizeGeometryWithVertexAO(g, { aoStrength: 0.14 });
  })();
  // Beveled ExtrudeGeometry botanical leaf
  const sculptedLeafGeo = (() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(0.035, 0.028, 0.032, 0.082, 0, 0.118);
    s.bezierCurveTo(-0.032, 0.082, -0.035, 0.028, 0, 0);
    const g = new THREE.ExtrudeGeometry(s, {
      curveSegments: 32,
      steps: 2,
      depth: 0.010,
      bevelEnabled: true,
      bevelSegments: 6,
      bevelSize: 0.006,
      bevelThickness: 0.006
    });
    g.translate(0, 0, -0.005);
    return finalizeGeometryWithVertexAO(g, { aoStrength: 0.14 });
  })();
  // Extruded Beveled Octagonal Shield Medallion
  const octShieldGeo = (() => {
    const ring = buildFilletedOctagonUnitRing(0.18, 5, 1);
    const s = new THREE.Shape();
    ring.forEach((pt, idx) => {
      if (idx === 0) s.moveTo(pt.x * 0.056, pt.z * 0.056);
      else s.lineTo(pt.x * 0.056, pt.z * 0.056);
    });
    const g = new THREE.ExtrudeGeometry(s, {
      curveSegments: 32,
      steps: 1,
      depth: 0.018,
      bevelEnabled: true,
      bevelSegments: 6,
      bevelSize: 0.006,
      bevelThickness: 0.006
    });
    g.translate(0, 0, -0.009);
    return finalizeGeometryWithVertexAO(g, { aoStrength: 0.15 });
  })();
  return { domeRivetGeo, rosettePetalGeo, sculptedLeafGeo, octShieldGeo };
}
/**
 * Circular Riveted Brushed-Brass Structural Band with Twin Rolled Edge Beads,
 * Lap-Seam Joiner Plate, and Instanced Dome Rivets.
 */
function createCircularRivetBandGroup(radius, height, yCenter, rivetCount, materials, sharedGeos) {
  const grp = new THREE.Group();
  grp.name = 'Tertiary_CircularRivetedBrassBand';
  const outerR = radius + 0.018;
  const bandGeo = createSmoothLatheGeometry(
    [
      [radius * 0.95, -height * 0.5, 0],
      [outerR + 0.006, -height * 0.5, 0.004],
      [outerR + 0.009, -height * 0.36, 0.004],
      [outerR, -height * 0.22, 0.003],
      [outerR, height * 0.22, 0.003],
      [outerR + 0.009, height * 0.36, 0.004],
      [outerR + 0.006, height * 0.5, 0.004],
      [radius * 0.95, height * 0.5, 0]
    ],
    { segments: 64, profileFillet: 0.003 }
  );
  const bandMesh = new THREE.Mesh(bandGeo, materials.brass);
  bandMesh.position.y = yCenter;
  grp.add(bandMesh);
  // Tertiary lap-seam clasp buckle on front-left side
  const claspGeo = createBeveledBoxGeometry(0.044, height * 1.12, 0.018, 0.005, 5);
  const clasp = new THREE.Mesh(claspGeo, materials.brass);
  const claspAng = THREE.MathUtils.degToRad(-25);
  clasp.position.set(Math.sin(claspAng) * (outerR + 0.004), yCenter, Math.cos(claspAng) * (outerR + 0.004));
  clasp.rotation.y = claspAng;
  grp.add(clasp);
  // Instanced micro-rivets oriented radially outward
  const inst = new THREE.InstancedMesh(sharedGeos.domeRivetGeo, materials.brassRivet, rivetCount);
  const dummy = new THREE.Object3D();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const normalDir = new THREE.Vector3();
  for (let i = 0; i < rivetCount; i++) {
    const a = (i / rivetCount) * Math.PI * 2;
    normalDir.set(Math.cos(a), 0, Math.sin(a));
    dummy.position.set(normalDir.x * outerR, yCenter, normalDir.z * outerR);
    dummy.quaternion.setFromUnitVectors(upAxis, normalDir);
    dummy.scale.setScalar(0.92);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  grp.add(inst);
  return grp;
}
/**
 * Filleted-Octagon Riveted Brass Strap with Rolled Moldings & Face Rivets.
 */
function createOctagonalRivetStrapGroup(flatWidth, height, yCenter, rivetsPerFace, materials, sharedGeos) {
  const grp = new THREE.Group();
  grp.name = 'Tertiary_OctagonalRivetedBrassStrap';
  const strapGeo = createFilletedOctagonLoftGeometry(
    [
      [flatWidth - 0.03, -height * 0.5, 0],
      [flatWidth + 0.016, -height * 0.42, 0.005],
      [flatWidth, -height * 0.24, 0.004],
      [flatWidth, height * 0.24, 0.004],
      [flatWidth + 0.016, height * 0.42, 0.005],
      [flatWidth - 0.03, height * 0.5, 0]
    ],
    { cornerFilletRatio: 0.11, profileFillet: 0.004 }
  );
  const strapMesh = new THREE.Mesh(strapGeo, materials.brass);
  strapMesh.position.y = yCenter;
  grp.add(strapMesh);
  const totalRivets = 8 * rivetsPerFace;
  const inst = new THREE.InstancedMesh(sharedGeos.domeRivetGeo, materials.brassRivet, totalRivets);
  const dummy = new THREE.Object3D();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const faceNormal = new THREE.Vector3();
  const apothem = flatWidth * 0.5;
  const faceLen = 2 * apothem * Math.tan(OCT_ANGLE) * 0.78;
  let idx = 0;
  for (let f = 0; f < 8; f++) {
    const fAng = (f * Math.PI) / 4;
    const nx = Math.sin(fAng);
    const nz = Math.cos(fAng);
    const tx = Math.cos(fAng);
    const tz = -Math.sin(fAng);
    faceNormal.set(nx, 0, nz);
    for (let k = 0; k < rivetsPerFace; k++) {
      const u = ((k + 0.5) / rivetsPerFace - 0.5) * faceLen;
      dummy.position.set(nx * apothem + tx * u, yCenter, nz * apothem + tz * u);
      dummy.quaternion.setFromUnitVectors(upAxis, faceNormal);
      dummy.scale.setScalar(0.86);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  grp.add(inst);
  return grp;
}
/**
 * Multi-Layered Pastel Floral Bouquet + Trailing CatmullRomCurve3 Botanical Vines.
 */
function createArtisanFloralBouquetGroup(materials, sharedGeos, scale = 1.0, includeTrailingVines = true) {
  const grp = new THREE.Group();
  grp.name = 'Tertiary_PastelFloralBouquet';
  // Watertight sculpted sage foliage cushion
  const moundGeo = finalizeGeometryWithVertexAO(new THREE.SphereGeometry(0.115, 32, 20), { aoStrength: 0.16 });
  const mound = new THREE.Mesh(moundGeo, materials.floralSage);
  mound.scale.set(1.58, 0.50, 0.96);
  mound.position.y = 0.018;
  grp.add(mound);
  // Radiating beveled ExtrudeGeometry sage leaves
  const leafCount = 12;
  for (let i = 0; i < leafCount; i++) {
    const a = (i / leafCount) * Math.PI * 2 + 0.18;
    const leaf = new THREE.Mesh(sharedGeos.sculptedLeafGeo, materials.floralSage);
    leaf.position.set(Math.cos(a) * 0.088, 0.026, Math.sin(a) * 0.056);
    leaf.rotation.y = -a + Math.PI * 0.5;
    leaf.rotation.x = 1.14;
    grp.add(leaf);
  }
  // Trailing organic vines built with CatmullRomCurve3 + TubeGeometry
  if (includeTrailingVines) {
    for (const side of [-1, 1]) {
      const vinePts = [
        new THREE.Vector3(side * 0.08, 0.032, 0.03),
        new THREE.Vector3(side * 0.14, 0.015, 0.072),
        new THREE.Vector3(side * 0.165, -0.035, 0.086),
        new THREE.Vector3(side * 0.145, -0.082, 0.074)
      ];
      const vineTube = createCappedTubeGroup(vinePts, 0.0075, materials.floralSage, {
        tubularSegments: 32,
        radialSegments: 16
      });
      grp.add(vineTube);
      const tipLeaf = new THREE.Mesh(sharedGeos.sculptedLeafGeo, materials.floralSage);
      tipLeaf.scale.setScalar(0.55);
      tipLeaf.position.set(side * 0.145, -0.082, 0.078);
      tipLeaf.rotation.set(2.4, side * 0.3, side * 0.4);
      grp.add(tipLeaf);
    }
  }
  // 10-petal double-corolla sculpted pastel rosette builder
  const stamenGeo = finalizeGeometryWithVertexAO(new THREE.SphereGeometry(0.014, 20, 16), { aoStrength: 0.10 });
  function makeRosette(outerMat, innerMat, centerMat, flowerScale) {
    const fl = new THREE.Group();
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      const pet = new THREE.Mesh(sharedGeos.rosettePetalGeo, outerMat);
      pet.position.set(Math.cos(a) * 0.026, 0.006, Math.sin(a) * 0.026);
      pet.rotation.y = -a;
      pet.rotation.z = 0.28;
      fl.add(pet);
    }
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + Math.PI / 5;
      const petIn = new THREE.Mesh(sharedGeos.rosettePetalGeo, innerMat);
      petIn.scale.setScalar(0.68);
      petIn.position.set(Math.cos(a) * 0.015, 0.015, Math.sin(a) * 0.015);
      petIn.rotation.y = -a;
      petIn.rotation.z = 0.48;
      fl.add(petIn);
    }
    const core = new THREE.Mesh(stamenGeo, centerMat);
    core.scale.set(1, 0.68, 1);
    core.position.y = 0.021;
    fl.add(core);
    fl.scale.setScalar(flowerScale);
    return fl;
  }
  const blossoms = [
    { m1: materials.floralPeach, m2: materials.floralButtercream, mc: materials.floralButtercream, s: 1.08, pos: [0.0, 0.068, 0.012], rot: [0.18, 0.0, 0.04] },
    { m1: materials.floralButtercream, m2: materials.floralPeach, mc: materials.floralPeach, s: 1.02, pos: [0.088, 0.056, 0.018], rot: [0.22, 0.28, -0.18] },
    { m1: materials.floralPeach, m2: materials.floralPeach, mc: materials.floralButtercream, s: 0.94, pos: [-0.088, 0.056, 0.016], rot: [0.22, -0.26, 0.18] },
    { m1: materials.floralButtercream, m2: materials.floralButtercream, mc: materials.floralPeach, s: 0.80, pos: [0.145, 0.042, 0.022], rot: [0.34, 0.42, -0.28] },
    { m1: materials.floralPeach, m2: materials.floralButtercream, mc: materials.floralButtercream, s: 0.80, pos: [-0.145, 0.042, 0.022], rot: [0.34, -0.42, 0.28] },
  ];
  for (const cfg of blossoms) {
    const r = makeRosette(cfg.m1, cfg.m2, cfg.mc, cfg.s);
    r.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    r.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
    grp.add(r);
  }
  grp.scale.setScalar(scale);
  return grp;
}
// ============================================================================
// 5. MAIN 3D ASSET GENERATOR FUNCTION (~4.50m Wide x ~3.20m Tall, y = 0)
// ============================================================================
/**
 * Generates the complete high-precision Octagonal Artisan Town Plaza Fountain THREE.Group.
 *
 * @param {Object} [options]
 * @param {number} [options.seed=43043] Deterministic texture synthesis seed.
 * @returns {THREE.Group} Root fountain asset group grounded at y = 0.
 */
export function createOctagonalArtisanFountain(options = {}) {
  const { seed = 43043 } = options;
  const rand = createSeededRandom(seed);
  const materials = createFountainPhysicalMaterials(rand);
  const sharedGeos = createSharedMicroGeometries();
  const fountainRoot = new THREE.Group();
  fountainRoot.name = 'OctagonalArtisanFountain_Root';
  fountainRoot.userData.materials = materials;
  // --------------------------------------------------------------------------
  // LAYER 1: STEPPED SUN-WARMED LIMESTONE PLINTH & CORNER BOLLARDS (y: 0 -> 0.34m)
  // --------------------------------------------------------------------------
  const plinthGroup = new THREE.Group();
  plinthGroup.name = 'Primary_SteppedLimestonePlinth';
  fountainRoot.add(plinthGroup);
  // Step 1 (y: 0.00 -> 0.17m, ~4.50m plaza footprint with rounded bullnose nosing & drip groove)
  const step1Geo = createFilletedOctagonLoftGeometry(
    [
      [0.00, 0.000, 0],
      [4.44, 0.000, 0.008],
      [4.46, 0.016, 0.008],
      [4.46, 0.122, 0.010],
      [4.50, 0.140, 0.014], // smooth bullnose tread overhang
      [4.50, 0.158, 0.014],
      [4.45, 0.170, 0.010],
      [0.00, 0.170, 0]
    ],
    { cornerFilletRatio: 0.10, profileFillet: 0.010, aoStrength: 0.15 }
  );
  plinthGroup.add(new THREE.Mesh(step1Geo, materials.limestone));
  // Step 2 (y: 0.17 -> 0.34m, recessed riser shadow groove + bullnose nosing)
  const step2Geo = createFilletedOctagonLoftGeometry(
    [
      [0.00, 0.170, 0],
      [3.92, 0.170, 0.006],
      [3.89, 0.184, 0.008], // recessed shadow reveal
      [3.94, 0.198, 0.010],
      [3.94, 0.294, 0.010],
      [3.98, 0.312, 0.014],
      [3.98, 0.328, 0.014],
      [3.93, 0.340, 0.010],
      [0.00, 0.340, 0]
    ],
    { cornerFilletRatio: 0.10, profileFillet: 0.010, aoStrength: 0.15 }
  );
  plinthGroup.add(new THREE.Mesh(step2Geo, materials.limestone));
  // Turned 64-segment step corner pier finials on the 6 non-pet-bowl vertices
  const stepBollardGeo = createSmoothLatheGeometry(
    [
      [0.000, 0.000, 0],
      [0.126, 0.000, 0.008],
      [0.134, 0.026, 0.010],
      [0.104, 0.068, 0.012],
      [0.114, 0.108, 0.012],
      [0.076, 0.146, 0.014],
      [0.000, 0.158, 0]
    ],
    { segments: 48, profileFillet: 0.008 }
  );
  for (let i = 0; i < 8; i++) {
    if (i === 7 || i === 3) continue; // Reserved for integrated pet drinking bowls
    const cAng = OCT_ANGLE + (i * Math.PI) / 4;
    const bollardR = 1.98;
    const bollard = new THREE.Mesh(stepBollardGeo, materials.limestoneTrim);
    bollard.position.set(Math.sin(cAng) * bollardR, 0.17, Math.cos(cAng) * bollardR);
    plinthGroup.add(bollard);
  }
  // --------------------------------------------------------------------------
  // LAYER 2: WIDE SITTING-HEIGHT LIMESTONE BASIN, GUILD PANELS & TIMBER BENCHES
  //          (y: 0.34m -> 0.84m comfortable plaza sitting rim, ~0.55m wide)
  // --------------------------------------------------------------------------
  const lowerBasinGroup = new THREE.Group();
  lowerBasinGroup.name = 'Primary_LowerSittingBasin';
  fountainRoot.add(lowerBasinGroup);
  const basinOuterW = 3.44;
  const basinRimOuterW = 3.58;
  const basinInnerW = 2.46;
  const seatTopY = 0.84;
  const lowerFloorY = 0.46;
  // Watertight filleted-octagon basin shell with classical cyma base & rounded bullnose bench coping
  const mainBasinGeo = createFilletedOctagonLoftGeometry(
    [
      [0.00, 0.340, 0],
      [3.52, 0.340, 0.008],
      [3.56, 0.366, 0.012], // base torus molding
      [3.51, 0.396, 0.012],
      [3.45, 0.422, 0.010],
      [3.44, 0.440, 0.008],
      [3.44, 0.694, 0.010], // main octagonal exterior wall
      [3.50, 0.722, 0.012], // under-bench ovolo support molding
      [3.57, 0.748, 0.014],
      [3.60, 0.792, 0.018], // smooth bullnose plaza sitting coping
      [3.56, 0.832, 0.014],
      [3.51, 0.840, 0.010],
      [2.51, 0.840, 0.012], // 0.50m+ flat bench top + rounded noses
      [2.46, 0.820, 0.014], // rounded inner basin lip
      [2.46, 0.610, 0.016],
      [2.38, lowerFloorY, 0.016],
      [0.00, lowerFloorY, 0]
    ],
    { cornerFilletRatio: 0.10, profileFillet: 0.012, aoStrength: 0.16 }
  );
  lowerBasinGroup.add(new THREE.Mesh(mainBasinGeo, materials.limestone));
  // Secondary: 8 Molded Corner Pilasters & ExtrudeGeometry Beveled Scroll Corbels
  const pilastersGroup = new THREE.Group();
  pilastersGroup.name = 'Secondary_BasinCornerPilasters';
  lowerBasinGroup.add(pilastersGroup);
  const pilasterShaftGeo = createSmoothLatheGeometry(
    [
      [0.000, 0.380, 0],
      [0.114, 0.380, 0.008],
      [0.118, 0.405, 0.008],
      [0.092, 0.430, 0.008],
      [0.088, 0.685, 0.008],
      [0.116, 0.715, 0.010],
      [0.120, 0.742, 0.008],
      [0.000, 0.742, 0]
    ],
    { segments: 40, profileFillet: 0.006 }
  );
  const corbelShape = new THREE.Shape();
  corbelShape.moveTo(0, 0);
  corbelShape.lineTo(0, 0.145);
  corbelShape.lineTo(0.072, 0.145);
  corbelShape.bezierCurveTo(0.076, 0.092, 0.032, 0.082, 0.038, 0.042);
  corbelShape.bezierCurveTo(0.042, 0.014, 0.018, 0, 0, 0);
  const stoneCorbelGeo = finalizeGeometryWithVertexAO(
    new THREE.ExtrudeGeometry(corbelShape, {
      curveSegments: 32,
      steps: 1,
      depth: 0.042,
      bevelEnabled: true,
      bevelSegments: 6,
      bevelSize: 0.007,
      bevelThickness: 0.007
    }),
    { aoStrength: 0.15 }
  );
  stoneCorbelGeo.translate(0, 0, -0.021);
  const wallCornerR = (basinOuterW * 0.5) / Math.cos(OCT_ANGLE) - 0.045;
  for (let i = 0; i < 8; i++) {
    const cAng = OCT_ANGLE + (i * Math.PI) / 4;
    const pNode = new THREE.Group();
    pNode.position.set(Math.sin(cAng) * wallCornerR, 0, Math.cos(cAng) * wallCornerR);
    pNode.rotation.y = cAng;
    pNode.add(new THREE.Mesh(pilasterShaftGeo, materials.limestoneTrim));
    const corbel = new THREE.Mesh(stoneCorbelGeo, materials.limestoneTrim);
    corbel.position.set(0, 0.585, 0.068);
    corbel.rotation.y = -Math.PI * 0.5;
    pNode.add(corbel);
    pilastersGroup.add(pNode);
  }
  // Secondary & Tertiary: 8 Coffered Chestnut Wall Relief Panels + 4 Multi-Slat Bench Seats
  const wallPanelsGroup = new THREE.Group();
  wallPanelsGroup.name = 'Secondary_CofferedGuildWallPanels';
  const benchSeatsGroup = new THREE.Group();
  benchSeatsGroup.name = 'Secondary_InlaidTimberBenchSeats';
  lowerBasinGroup.add(wallPanelsGroup, benchSeatsGroup);
  const outerStoneFrameGeo = createBeveledBoxGeometry(1.02, 0.222, 0.032, 0.010, 6);
  const stoneShadowRecessGeo = createBeveledBoxGeometry(0.94, 0.164, 0.038, 0.008, 6);
  const timberOuterFrameGeo = createBeveledBoxGeometry(0.89, 0.140, 0.046, 0.009, 6);
  const timberInnerCofferGeo = createBeveledBoxGeometry(0.80, 0.094, 0.052, 0.008, 6);
  const diamondBossGeo = createBeveledBoxGeometry(0.050, 0.050, 0.058, 0.008, 6);
  const guildNameplateGeo = createBeveledBoxGeometry(0.18, 0.024, 0.056, 0.005, 5);
  const weepSlotGeo = createBeveledBoxGeometry(0.065, 0.012, 0.042, 0.004, 4);
  const brassMedallionGeo = createSmoothLatheGeometry(
    [
      [0.000, -0.030, 0],
      [0.048, -0.030, 0.004],
      [0.050, 0.022, 0.005],
      [0.038, 0.030, 0.005],
      [0.000, 0.030, 0]
    ],
    { segments: 40, profileFillet: 0.004 }
  );
  brassMedallionGeo.rotateX(Math.PI * 0.5);
  const brassSeatTrayGeo = createBeveledBoxGeometry(0.96, 0.014, 0.290, 0.005, 5);
  const benchSlatGeo = createBeveledBoxGeometry(0.915, 0.022, 0.076, 0.007, 6);
  const wallApothem = basinOuterW * 0.5;
  const rimCenterApothem = (basinRimOuterW + basinInnerW) * 0.25;
  for (let f = 0; f < 8; f++) {
    const fAng = (f * Math.PI) / 4;
    const nx = Math.sin(fAng);
    const nz = Math.cos(fAng);
    // 1. Exterior Coffered Panel + Tertiary Rivets, Weep Vent & Guild Plaque
    const panelGrp = new THREE.Group();
    panelGrp.position.set(nx * wallApothem, 0.568, nz * wallApothem);
    panelGrp.rotation.y = fAng;
    panelGrp.add(
      new THREE.Mesh(outerStoneFrameGeo, materials.limestoneTrim),
      new THREE.Mesh(stoneShadowRecessGeo, materials.limestoneRecessAO),
      new THREE.Mesh(timberOuterFrameGeo, materials.timber),
      new THREE.Mesh(timberInnerCofferGeo, materials.timberCarvedDark),
      new THREE.Mesh(brassMedallionGeo, materials.brass)
    );
    const centralShield = new THREE.Mesh(sharedGeos.octShieldGeo, materials.verdigris);
    centralShield.scale.setScalar(0.58);
    centralShield.position.z = 0.028;
    panelGrp.add(centralShield);
    const centerRivet = new THREE.Mesh(sharedGeos.domeRivetGeo, materials.brassRivet);
    centerRivet.rotation.x = Math.PI * 0.5;
    centerRivet.position.z = 0.034;
    panelGrp.add(centerRivet);
    // Tertiary drainage/ventilation slot beneath stone frame & brass guild nameplate
    const weepSlot = new THREE.Mesh(weepSlotGeo, materials.limestoneRecessAO);
    weepSlot.position.set(0, -0.118, 0.002);
    panelGrp.add(weepSlot);
    if (f % 2 === 1) {
      const nameplate = new THREE.Mesh(guildNameplateGeo, materials.brass);
      nameplate.position.set(0, -0.078, 0.004);
      panelGrp.add(nameplate);
    }
    for (const side of [-1, 1]) {
      const diamond = new THREE.Mesh(diamondBossGeo, materials.timber);
      diamond.position.x = side * 0.215;
      diamond.rotation.z = Math.PI * 0.25;
      panelGrp.add(diamond);
      const dRivet = new THREE.Mesh(sharedGeos.domeRivetGeo, materials.brassRivet);
      dRivet.rotation.x = Math.PI * 0.5;
      dRivet.scale.setScalar(0.82);
      dRivet.position.set(side * 0.215, 0, 0.029);
      panelGrp.add(dRivet);
      for (const vy of [-0.036, 0.036]) {
        const cRivet = new THREE.Mesh(sharedGeos.domeRivetGeo, materials.brassRivet);
        cRivet.rotation.x = Math.PI * 0.5;
        cRivet.scale.setScalar(0.76);
        cRivet.position.set(side * 0.372, vy, 0.026);
        panelGrp.add(cRivet);
      }
    }
    wallPanelsGroup.add(panelGrp);
    // 2. Alternating Contoured 3-Slat Chestnut Bench Inlays on Sitting Rim (Faces 0, 2, 4, 6)
    if (f % 2 === 0) {
      const seatGrp = new THREE.Group();
      seatGrp.position.set(nx * rimCenterApothem, seatTopY, nz * rimCenterApothem);
      seatGrp.rotation.y = fAng;
      const tray = new THREE.Mesh(brassSeatTrayGeo, materials.brass);
      tray.position.y = -0.002;
      seatGrp.add(tray);
      for (const sz of [-0.088, 0.0, 0.088]) {
        const slat = new THREE.Mesh(benchSlatGeo, materials.timber);
        slat.position.set(0, 0.004, sz);
        seatGrp.add(slat);
        for (const sx of [-0.412, 0.0, 0.412]) {
          if (sx === 0.0 && sz !== 0.0) continue;
          const pin = new THREE.Mesh(sharedGeos.domeRivetGeo, materials.brassRivet);
          pin.scale.set(0.68, 0.45, 0.68);
          pin.position.set(sx, 0.012, sz);
          seatGrp.add(pin);
        }
      }
      benchSeatsGroup.add(seatGrp);
    }
  }
  // Lower Basin Submerged Mosaic Floor & Calm Translucent Teal Water Volume
  const lowerWaterGroup = new THREE.Group();
  lowerWaterGroup.name = 'Secondary_LowerBasinCalmWater';
  lowerBasinGroup.add(lowerWaterGroup);
  const lowerSubFloorGeo = createFilletedOctagonLoftGeometry(
    [
      [0.00, lowerFloorY, 0],
      [2.37, lowerFloorY, 0.004],
      [2.37, lowerFloorY + 0.018, 0.004],
      [0.00, lowerFloorY + 0.018, 0]
    ],
    { cornerFilletRatio: 0.10, profileFillet: 0.004 }
  );
  lowerWaterGroup.add(new THREE.Mesh(lowerSubFloorGeo, materials.basinFloor));
  const lowerWaterY = 0.755;
  const lowerWaterGeo = createFilletedOctagonLoftGeometry(
    [
      [0.00, lowerFloorY + 0.018, 0],
      [2.445, lowerFloorY + 0.018, 0.006],
      [2.445, lowerWaterY, 0.006],
      [0.00, lowerWaterY, 0]
    ],
    { cornerFilletRatio: 0.10, profileFillet: 0.004, aoStrength: 0.06 }
  );
  lowerWaterGroup.add(new THREE.Mesh(lowerWaterGeo, materials.water));
  // --------------------------------------------------------------------------
  // LAYER 3: TWO SYMMETRICAL LOW GROUND-LEVEL BRASS-RIMMED PET DRINKING BOWLS
  //          Integrated at Opposite Base Corners (Corner 7 Front-Left & Corner 3 Back-Right)
  // --------------------------------------------------------------------------
  const petBowlsGroup = new THREE.Group();
  petBowlsGroup.name = 'Secondary_CornerPetDrinkingBowls';
  fountainRoot.add(petBowlsGroup);
  const petOuterR = 0.35;
  const petInnerR = 0.235;
  const petTopY = 0.235;
  const petFloorY = 0.065;
  const petConsoleBodyGeo = createBeveledBoxGeometry(0.52, 0.22, 0.48, 0.022, 6);
  const petConsoleCapGeo = createBeveledBoxGeometry(0.56, 0.040, 0.47, 0.012, 6);
  const petPlaqueGeo = createBeveledBoxGeometry(0.15, 0.038, 0.018, 0.006, 5);
  const petStoneBowlGeo = createSmoothLatheGeometry(
    [
      [0.000, 0.000, 0],
      [petOuterR - 0.018, 0.000, 0.008],
      [petOuterR + 0.012, 0.030, 0.010], // ground torus resting flat on y=0
      [petOuterR - 0.006, 0.068, 0.010],
      [petOuterR, 0.186, 0.010],
      [petOuterR + 0.012, 0.210, 0.008],
      [petInnerR, 0.210, 0.010],
      [petInnerR * 0.92, petFloorY, 0.012],
      [0.000, petFloorY, 0]
    ],
    { segments: 64, profileFillet: 0.008 }
  );
  const petGadroonLobeGeo = finalizeGeometryWithVertexAO(new THREE.SphereGeometry(0.024, 24, 18), { aoStrength: 0.14 });
  petGadroonLobeGeo.scale(0.85, 2.45, 0.85);
  const petBrassRimGeo = createSmoothLatheGeometry(
    [
      [petInnerR - 0.012, petTopY - 0.028, 0.004],
      [petOuterR + 0.018, petTopY - 0.028, 0.006],
      [petOuterR + 0.025, petTopY - 0.004, 0.008],
      [petOuterR + 0.012, petTopY + 0.022, 0.008],
      [petInnerR + 0.010, petTopY + 0.022, 0.008],
      [petInnerR - 0.010, petTopY + 0.002, 0.006],
      [petInnerR - 0.012, petTopY - 0.028, 0.004]
    ],
    { segments: 64, profileFillet: 0.005 }
  );
  const petSubFloorGeo = createSmoothLatheGeometry(
    [
      [0.00, petFloorY, 0],
      [petInnerR * 0.92, petFloorY, 0.003],
      [petInnerR * 0.92, petFloorY + 0.014, 0.003],
      [0.00, petFloorY + 0.014, 0]
    ],
    { segments: 48, profileFillet: 0.003 }
  );
  const petWaterGeo = createSmoothLatheGeometry(
    [
      [0.00, petFloorY + 0.014, 0],
      [petInnerR - 0.005, petFloorY + 0.014, 0.004],
      [petInnerR - 0.005, petTopY - 0.036, 0.004],
      [0.00, petTopY - 0.036, 0]
    ],
    { segments: 48, profileFillet: 0.003, aoStrength: 0.05 }
  );
  const valveEscutcheonGeo = createSmoothLatheGeometry(
    [
      [0.000, 0.000, 0],
      [0.064, 0.000, 0.006],
      [0.058, 0.022, 0.006],
      [0.038, 0.042, 0.005],
      [0.000, 0.042, 0]
    ],
    { segments: 40, profileFillet: 0.004 }
  );
  const spoutUnionRingGeo = finalizeGeometryWithVertexAO(new THREE.TorusGeometry(0.026, 0.0075, 20, 36), {
    aoStrength: 0.12
  });
  for (const cornerIdx of [7, 3]) {
    const cAng = OCT_ANGLE + (cornerIdx * Math.PI) / 4;
    const dx = Math.sin(cAng);
    const dz = Math.cos(cAng);
    const petUnit = new THREE.Group();
    petUnit.name = `PetDrinkingBowl_Corner_${cornerIdx}`;
    petUnit.position.set(dx * 2.18, 0, dz * 2.18);
    petUnit.rotation.y = cAng;
    const consoleBody = new THREE.Mesh(petConsoleBodyGeo, materials.limestone);
    consoleBody.position.set(0, 0.11, -0.24);
    const consoleCap = new THREE.Mesh(petConsoleCapGeo, materials.limestoneTrim);
    consoleCap.position.set(0, 0.225, -0.25);
    petUnit.add(consoleBody, consoleCap);
    petUnit.add(
      new THREE.Mesh(petStoneBowlGeo, materials.limestone),
      new THREE.Mesh(petBrassRimGeo, materials.brass),
      new THREE.Mesh(petSubFloorGeo, materials.basinFloor),
      new THREE.Mesh(petWaterGeo, materials.water)
    );
    // Carved stone exterior gadroons
    for (let g = 0; g < 14; g++) {
      const ga = (g / 14) * Math.PI * 2;
      if (Math.cos(ga) < -0.52) continue;
      const flute = new THREE.Mesh(petGadroonLobeGeo, materials.limestoneTrim);
      flute.position.set(Math.sin(ga) * (petOuterR - 0.003), 0.126, Math.cos(ga) * (petOuterR - 0.003));
      petUnit.add(flute);
    }
    // Tertiary: 16 radially oriented brass rivets around the pet bowl rim + front brass nameplate
    const upVec = new THREE.Vector3(0, 1, 0);
    const radDir = new THREE.Vector3();
    for (let r = 0; r < 16; r++) {
      const ra = (r / 16) * Math.PI * 2;
      radDir.set(Math.sin(ra), 0, Math.cos(ra));
      const rv = new THREE.Mesh(sharedGeos.domeRivetGeo, materials.brassRivet);
      rv.position.set(radDir.x * (petOuterR + 0.022), petTopY - 0.004, radDir.z * (petOuterR + 0.022));
      rv.quaternion.setFromUnitVectors(upVec, radDir);
      rv.scale.setScalar(0.72);
      petUnit.add(rv);
    }
    const frontPlaque = new THREE.Mesh(petPlaqueGeo, materials.brass);
    frontPlaque.position.set(0, 0.13, petOuterR + 0.004);
    petUnit.add(frontPlaque);
    // CatmullRomCurve3 + TubeGeometry S-bend verdigris gravity feed pipe + brass union joint (dry/calm)
    const escutcheon = new THREE.Mesh(valveEscutcheonGeo, materials.brass);
    escutcheon.position.set(0, 0.242, -0.25);
    petUnit.add(escutcheon);
    const spoutCurvePts = [
      new THREE.Vector3(0, 0.265, -0.25),
      new THREE.Vector3(0, 0.325, -0.22),
      new THREE.Vector3(0, 0.312, -0.145),
      new THREE.Vector3(0, 0.268, -0.112)
    ];
    const spoutPipe = createCappedTubeGroup(spoutCurvePts, 0.021, materials.verdigris, {
      tubularSegments: 48,
      radialSegments: 24
    });
    petUnit.add(spoutPipe);
    const midUnion = new THREE.Mesh(spoutUnionRingGeo, materials.brass);
    midUnion.position.set(0, 0.320, -0.185);
    midUnion.rotation.y = Math.PI * 0.5;
    const nozzleLip = new THREE.Mesh(spoutUnionRingGeo, materials.brass);
    nozzleLip.scale.setScalar(0.92);
    nozzleLip.position.set(0, 0.268, -0.112);
    nozzleLip.rotation.x = Math.PI * 0.32;
    petUnit.add(midUnion, nozzleLip);
    petBowlsGroup.add(petUnit);
  }
  // --------------------------------------------------------------------------
  // LAYER 4: CENTRAL SCULPTED PEDESTAL, BOTANICAL PLANTERS, UPPER BASIN &
  //          WOVEN-LINEN MARKET CANOPY COLLAR (y: 0.46m -> 2.84m)
  // --------------------------------------------------------------------------
  const pedestalGroup = new THREE.Group();
  pedestalGroup.name = 'Primary_CentralSculptedPedestal';
  fountainRoot.add(pedestalGroup);
  // 4A. Molded Octagonal Limestone Socle rising cleanly out of lower calm teal water (y: 0.46 -> 1.03m)
  const socleGeo = createFilletedOctagonLoftGeometry(
    [
      [0.00, 0.460, 0],
      [1.36, 0.460, 0.010],
      [1.38, 0.540, 0.012],
      [1.26, 0.620, 0.014],
      [1.18, 0.760, 0.012],
      [1.16, 0.930, 0.010],
      [1.24, 0.972, 0.012],
      [1.22, 1.012, 0.010],
      [1.10, 1.030, 0.008],
      [0.00, 1.030, 0]
    ],
    { cornerFilletRatio: 0.11, profileFillet: 0.010 }
  );
  pedestalGroup.add(new THREE.Mesh(socleGeo, materials.limestoneTrim));
  pedestalGroup.add(createOctagonalRivetStrapGroup(1.19, 0.052, 0.855, 4, materials, sharedGeos));
  // Secondary: 4 Carved Chestnut Floral Planters (odd faces) & 4 Verdigris Relief Escutcheons (even faces)
  const plantersGroup = new THREE.Group();
  plantersGroup.name = 'Secondary_SocleBotanicalPlanters';
  pedestalGroup.add(plantersGroup);
  const troughBodyGeo = createBeveledBoxGeometry(0.385, 0.096, 0.168, 0.014, 6);
  const troughFootGeo = createBeveledBoxGeometry(0.335, 0.034, 0.138, 0.010, 6);
  const troughBrassRimGeo = createBeveledBoxGeometry(0.410, 0.024, 0.188, 0.007, 6);
  const troughCorbelGeo = createBeveledBoxGeometry(0.034, 0.095, 0.125, 0.008, 6);
  const shieldRingGeo = finalizeGeometryWithVertexAO(new THREE.TorusGeometry(0.064, 0.010, 20, 36), {
    aoStrength: 0.12
  });
  const socleFaceApothem = 1.17 * 0.5;
  for (let f = 0; f < 8; f++) {
    const fAng = (f * Math.PI) / 4;
    const nx = Math.sin(fAng);
    const nz = Math.cos(fAng);
    if (f % 2 === 1) {
      const boxGrp = new THREE.Group();
      boxGrp.position.set(nx * (socleFaceApothem + 0.086), 0.902, nz * (socleFaceApothem + 0.086));
      boxGrp.rotation.y = fAng;
      const trough = new THREE.Mesh(troughBodyGeo, materials.timber);
      const troughFoot = new THREE.Mesh(troughFootGeo, materials.timberCarvedDark);
      troughFoot.position.y = -0.056;
      const brassRim = new THREE.Mesh(troughBrassRimGeo, materials.brass);
      brassRim.position.y = 0.038;
      boxGrp.add(trough, troughFoot, brassRim);
      for (const bx of [-0.132, 0.132]) {
        const brk = new THREE.Mesh(troughCorbelGeo, materials.timber);
        brk.position.set(bx, -0.066, -0.022);
        brk.rotation.x = 0.35;
        boxGrp.add(brk);
        const rv = new THREE.Mesh(sharedGeos.domeRivetGeo, materials.brassRivet);
        rv.rotation.x = Math.PI * 0.5;
        rv.scale.setScalar(0.76);
        rv.position.set(bx, 0.038, 0.094);
        boxGrp.add(rv);
      }
      const bouquet = createArtisanFloralBouquetGroup(materials, sharedGeos, 0.96, true);
      bouquet.position.y = 0.046;
      boxGrp.add(bouquet);
      plantersGroup.add(boxGrp);
    } else {
      const escutcheonGrp = new THREE.Group();
      escutcheonGrp.position.set(nx * (socleFaceApothem + 0.008), 0.926, nz * (socleFaceApothem + 0.008));
      escutcheonGrp.rotation.y = fAng;
      const shield = new THREE.Mesh(sharedGeos.octShieldGeo, materials.verdigris);
      const ring = new THREE.Mesh(shieldRingGeo, materials.brass);
      ring.position.z = 0.008;
      const centerStud = new THREE.Mesh(sharedGeos.domeRivetGeo, materials.brassRivet);
      centerStud.rotation.x = Math.PI * 0.5;
      centerStud.position.z = 0.014;
      escutcheonGrp.add(shield, ring, centerStud);
      plantersGroup.add(escutcheonGrp);
    }
  }
  // 4B. Turned 64-Segment Verdigris-Copper Baluster Column + 12 Gadroons + 8 S-Scroll Tube Volutes (y: 1.03 -> 1.86m)
  const colStartY = 1.03;
  const lowerBalusterGeo = createSmoothLatheGeometry(
    [
      [0.00, 0.000, 0],
      [0.50, 0.000, 0.010],
      [0.52, 0.046, 0.014],
      [0.46, 0.096, 0.014],
      [0.34, 0.168, 0.018],
      [0.39, 0.262, 0.018],
      [0.43, 0.380, 0.022], // classical artisan urn belly
      [0.39, 0.492, 0.018],
      [0.29, 0.592, 0.018],
      [0.32, 0.682, 0.016],
      [0.42, 0.768, 0.016],
      [0.50, 0.830, 0.010],
      [0.00, 0.830, 0]
    ],
    { segments: 64, profileFillet: 0.012 }
  );
  const lowerBalusterMesh = new THREE.Mesh(lowerBalusterGeo, materials.verdigris);
  lowerBalusterMesh.position.y = colStartY;
  pedestalGroup.add(lowerBalusterMesh);
  const urnGadroonGeo = finalizeGeometryWithVertexAO(new THREE.SphereGeometry(0.056, 28, 20), { aoStrength: 0.14 });
  urnGadroonGeo.scale(0.72, 2.38, 0.86);
  for (let g = 0; g < 12; g++) {
    const ga = (g / 12) * Math.PI * 2;
    const lobe = new THREE.Mesh(urnGadroonGeo, materials.verdigrisDeep);
    lobe.position.set(Math.cos(ga) * 0.398, colStartY + 0.376, Math.sin(ga) * 0.398);
    lobe.rotation.y = -ga;
    pedestalGroup.add(lobe);
  }
  // 8 Wrought S-Scroll Console Brackets generated via CatmullRomCurve3 + TubeGeometry
  const voluteBossGeo = finalizeGeometryWithVertexAO(new THREE.TorusGeometry(0.026, 0.009, 18, 32), { aoStrength: 0.12 });
  const scrollTieCollarGeo = createBeveledBoxGeometry(0.054, 0.028, 0.044, 0.008, 5);
  for (let i = 0; i < 8; i++) {
    const ang = OCT_ANGLE + (i * Math.PI) / 4;
    const scrollHolder = new THREE.Group();
    scrollHolder.position.set(Math.sin(ang) * 0.305, colStartY + 0.575, Math.cos(ang) * 0.305);
    scrollHolder.rotation.y = ang;
    const sCurvePts = [
      new THREE.Vector3(0, 0.015, 0.015),
      new THREE.Vector3(0, 0.045, 0.072),
      new THREE.Vector3(0, 0.115, 0.058),
      new THREE.Vector3(0, 0.185, 0.115),
      new THREE.Vector3(0, 0.238, 0.168),
      new THREE.Vector3(0, 0.250, 0.118)
    ];
    const sScrollTube = createCappedTubeGroup(sCurvePts, 0.018, materials.verdigrisDeep, {
      tubularSegments: 48,
      radialSegments: 24
    });
    scrollHolder.add(sScrollTube);
    const upperRosette = new THREE.Mesh(voluteBossGeo, materials.brass);
    upperRosette.rotation.y = Math.PI * 0.5;
    upperRosette.position.set(0, 0.232, 0.145);
    const lowerRosette = new THREE.Mesh(voluteBossGeo, materials.brass);
    lowerRosette.scale.setScalar(0.82);
    lowerRosette.rotation.y = Math.PI * 0.5;
    lowerRosette.position.set(0, 0.045, 0.052);
    const tieClamp = new THREE.Mesh(scrollTieCollarGeo, materials.brass);
    tieClamp.position.set(0, 0.125, 0.042);
    scrollHolder.add(upperRosette, lowerRosette, tieClamp);
    pedestalGroup.add(scrollHolder);
  }
  pedestalGroup.add(
    createCircularRivetBandGroup(0.465, 0.046, colStartY + 0.095, 24, materials, sharedGeos),
    createCircularRivetBandGroup(0.428, 0.052, colStartY + 0.380, 22, materials, sharedGeos),
    createCircularRivetBandGroup(0.295, 0.044, colStartY + 0.595, 18, materials, sharedGeos)
  );
  // 4C. Upper Sculpted Octagonal Verdigris & Limestone Catch Basin (y: 1.86 -> 2.155m)
  const upperBasinGroup = new THREE.Group();
  upperBasinGroup.name = 'Primary_UpperCatchBasin';
  pedestalGroup.add(upperBasinGroup);
  const upperSaucerGeo = createFilletedOctagonLoftGeometry(
    [
      [0.00, 1.860, 0],
      [1.02, 1.860, 0.010],
      [1.36, 1.912, 0.014],
      [1.56, 1.962, 0.010],
      [0.00, 1.962, 0]
    ],
    { cornerFilletRatio: 0.11, profileFillet: 0.010 }
  );
  upperBasinGroup.add(new THREE.Mesh(upperSaucerGeo, materials.limestoneTrim));
  const upperCopperBowlGeo = createFilletedOctagonLoftGeometry(
    [
      [0.00, 1.950, 0],
      [1.54, 1.950, 0.010],
      [1.66, 2.020, 0.016],
      [1.72, 2.100, 0.014],
      [1.76, 2.135, 0.012],
      [1.70, 2.156, 0.010],
      [1.38, 2.156, 0.010],
      [1.35, 2.130, 0.012],
      [1.26, 2.010, 0.014],
      [0.00, 2.010, 0]
    ],
    { cornerFilletRatio: 0.11, profileFillet: 0.010 }
  );
  upperBasinGroup.add(new THREE.Mesh(upperCopperBowlGeo, materials.verdigris));
  upperBasinGroup.add(createOctagonalRivetStrapGroup(1.73, 0.046, 2.115, 5, materials, sharedGeos));
  const upperSubFloorGeo = createFilletedOctagonLoftGeometry(
    [
      [0.00, 2.010, 0],
      [1.25, 2.010, 0.004],
      [1.25, 2.022, 0.004],
      [0.00, 2.022, 0]
    ],
    { cornerFilletRatio: 0.11, profileFillet: 0.004 }
  );
  const upperWaterGeo = createFilletedOctagonLoftGeometry(
    [
      [0.00, 2.022, 0],
      [1.34, 2.022, 0.005],
      [1.34, 2.106, 0.005],
      [0.00, 2.106, 0]
    ],
    { cornerFilletRatio: 0.11, profileFillet: 0.004, aoStrength: 0.05 }
  );
  upperBasinGroup.add(
    new THREE.Mesh(upperSubFloorGeo, materials.basinFloor),
    new THREE.Mesh(upperWaterGeo, materials.water)
  );
  // 4D. Upper Verdigris Lantern Spire + SAO Floor 43 Woven-Linen Awning Canopy (y: 2.02 -> 2.84m)
  const canopySpireGroup = new THREE.Group();
  canopySpireGroup.name = 'Secondary_ArtisanCanopyAndSpire';
  pedestalGroup.add(canopySpireGroup);
  const spireBaseY = 2.02;
  const upperSpireGeo = createSmoothLatheGeometry(
    [
      [0.00, 0.000, 0],
      [0.34, 0.000, 0.008],
      [0.36, 0.082, 0.012],
      [0.29, 0.162, 0.014],
      [0.23, 0.262, 0.014],
      [0.27, 0.362, 0.016],
      [0.21, 0.482, 0.014],
      [0.24, 0.582, 0.014],
      [0.16, 0.702, 0.012],
      [0.18, 0.772, 0.010],
      [0.12, 0.820, 0.008],
      [0.00, 0.820, 0]
    ],
    { segments: 64, profileFillet: 0.010 }
  );
  const upperSpireMesh = new THREE.Mesh(upperSpireGeo, materials.verdigris);
  upperSpireMesh.position.y = spireBaseY;
  canopySpireGroup.add(upperSpireMesh);
  // Recessed lantern louver vents around upper shaft above the canopy
  const spireVentGeo = createBeveledBoxGeometry(0.026, 0.068, 0.022, 0.006, 4);
  for (let v = 0; v < 8; v++) {
    const va = (v * Math.PI) / 4;
    const vent = new THREE.Mesh(spireVentGeo, materials.verdigrisDeep);
    vent.position.set(Math.sin(va) * 0.195, spireBaseY + 0.635, Math.cos(va) * 0.195);
    vent.rotation.y = va;
    canopySpireGroup.add(vent);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const petiteGarland = createArtisanFloralBouquetGroup(materials, sharedGeos, 0.54, false);
    petiteGarland.position.set(Math.sin(a) * 0.28, 2.136, Math.cos(a) * 0.28);
    petiteGarland.rotation.y = a;
    canopySpireGroup.add(petiteGarland);
  }
  canopySpireGroup.add(
    createCircularRivetBandGroup(0.285, 0.040, spireBaseY + 0.16, 16, materials, sharedGeos),
    createCircularRivetBandGroup(0.175, 0.036, spireBaseY + 0.73, 14, materials, sharedGeos)
  );
  // Bell-hipped Catenary Octagonal Woven-Linen Awning (64 radial segments + smooth soffit)
  const canopyEaveY = 2.40;
  const canopyPeakY = 2.59;
  const canopyBotFlatW = 1.08;
  const canopyMidFlatW = 0.77;
  const canopyTopFlatW = 0.44;
  const linenCanopyGeo = createFilletedOctagonLoftGeometry(
    [
      [0.36, canopyEaveY - 0.012, 0.004],
      [canopyBotFlatW - 0.05, canopyEaveY - 0.012, 0.008],
      [canopyBotFlatW, canopyEaveY, 0.010],
      [canopyBotFlatW + 0.016, canopyEaveY + 0.022, 0.012],
      [canopyMidFlatW, canopyEaveY + 0.094, 0.022], // taut stretched linen catenary curve
      [canopyTopFlatW, canopyPeakY, 0.010],
      [0.36, canopyPeakY, 0.004]
    ],
    { cornerFilletRatio: 0.12, profileFillet: 0.010 }
  );
  canopySpireGroup.add(new THREE.Mesh(linenCanopyGeo, materials.linen));
  canopySpireGroup.add(createOctagonalRivetStrapGroup(canopyTopFlatW + 0.02, 0.036, canopyPeakY + 0.006, 3, materials, sharedGeos));
  // Continuous Octagonal Sage Piping Cord along canopy eave via CatmullRomCurve3 + TubeGeometry
  const eaveRingUnit = buildFilletedOctagonUnitRing(0.12, 4, 1);
  eaveRingUnit.pop(); // remove duplicate closing vertex for closed CatmullRomCurve3
  const eaveCordPts = eaveRingUnit.map(
    (pt) => new THREE.Vector3(pt.x * (canopyBotFlatW * 0.505), canopyEaveY + 0.010, pt.z * (canopyBotFlatW * 0.505))
  );
  canopySpireGroup.add(
    createCappedTubeGroup(eaveCordPts, 0.009, materials.floralSage, {
      tubularSegments: 64,
      radialSegments: 18,
      closed: true
    })
  );
  // Tailored 3-Scallop Beveled ExtrudeGeometry Valances, RoundedBox Hip Battens, Curved Knee-Braces & Brass Acorn Drops
  const eaveApothem = canopyBotFlatW * 0.5;
  const eaveFaceLen = 2 * eaveApothem * Math.tan(OCT_ANGLE);
  const tabW = (eaveFaceLen * 0.90) / 3;
  const scallopShape = new THREE.Shape();
  scallopShape.moveTo(-tabW * 1.5, 0.044);
  scallopShape.lineTo(tabW * 1.5, 0.044);
  for (let t = 0; t < 3; t++) {
    const rightX = tabW * (1.5 - t);
    const leftX = tabW * (0.5 - t);
    const midX = (rightX + leftX) * 0.5;
    scallopShape.lineTo(rightX, 0.0);
    scallopShape.quadraticCurveTo(midX, -0.044, leftX, 0.0);
  }
  scallopShape.closePath();
  const valanceGeo = finalizeGeometryWithVertexAO(
    new THREE.ExtrudeGeometry(scallopShape, {
      curveSegments: 32,
      steps: 1,
      depth: 0.024,
      bevelEnabled: true,
      bevelSegments: 6,
      bevelSize: 0.005,
      bevelThickness: 0.005
    }),
    { aoStrength: 0.14 }
  );
  valanceGeo.translate(0, 0, -0.012);
  const rEaveCorner = (canopyBotFlatW * 0.5) / Math.cos(OCT_ANGLE) * 0.96;
  const rPeakCorner = (canopyTopFlatW * 0.5) / Math.cos(OCT_ANGLE) * 0.96;
  const hipLen = Math.hypot(rEaveCorner - rPeakCorner, canopyPeakY - canopyEaveY);
  const hipPitch = Math.atan2(canopyPeakY - canopyEaveY, rEaveCorner - rPeakCorner);
  const hipBattenGeo = createBeveledBoxGeometry(0.026, 0.022, hipLen + 0.018, 0.006, 5);
  const acornDropGeo = createSmoothLatheGeometry(
    [
      [0.000, -0.046, 0],
      [0.011, -0.032, 0.004],
      [0.018, -0.012, 0.005],
      [0.012, 0.000, 0.003],
      [0.000, 0.000, 0]
    ],
    { segments: 36, profileFillet: 0.003 }
  );
  for (let f = 0; f < 8; f++) {
    const fAng = (f * Math.PI) / 4;
    const nx = Math.sin(fAng);
    const nz = Math.cos(fAng);
    const valance = new THREE.Mesh(valanceGeo, materials.linen);
    valance.position.set(nx * (eaveApothem - 0.008), canopyEaveY - 0.022, nz * (eaveApothem - 0.008));
    valance.rotation.y = fAng;
    canopySpireGroup.add(valance);
    const cAng = OCT_ANGLE + fAng;
    const sx = Math.sin(cAng);
    const sz = Math.cos(cAng);
    const hipBatten = new THREE.Mesh(hipBattenGeo, materials.timber);
    hipBatten.position.set(
      sx * ((rEaveCorner + rPeakCorner) * 0.5),
      (canopyEaveY + canopyPeakY) * 0.5 + 0.006,
      sz * ((rEaveCorner + rPeakCorner) * 0.5)
    );
    hipBatten.rotation.y = cAng;
    hipBatten.rotation.x = hipPitch;
    canopySpireGroup.add(hipBatten);
    // Curved dark chestnut knee-brace strut via CatmullRomCurve3 + TubeGeometry
    const kneePts = [
      new THREE.Vector3(0, canopyEaveY - 0.125, 0.215),
      new THREE.Vector3(0, canopyEaveY - 0.052, 0.355),
      new THREE.Vector3(0, canopyEaveY - 0.012, rEaveCorner - 0.045)
    ];
    const kneeBrace = createCappedTubeGroup(kneePts, 0.018, materials.timber, {
      tubularSegments: 32,
      radialSegments: 20
    });
    kneeBrace.rotation.y = cAng;
    canopySpireGroup.add(kneeBrace);
    const acorn = new THREE.Mesh(acornDropGeo, materials.brass);
    acorn.position.set(sx * (rEaveCorner - 0.008), canopyEaveY - 0.016, sz * (rEaveCorner - 0.008));
    canopySpireGroup.add(acorn);
  }
  // --------------------------------------------------------------------------
  // LAYER 5: 360° SCULPTED 5-PETAL STARBLOOM FINIAL AT TOP (y: 2.84m -> 3.20m Apex)
  // --------------------------------------------------------------------------
  const finialGroup = new THREE.Group();
  finialGroup.name = 'Primary_StarbloomFinial';
  finialGroup.position.y = 2.84;
  fountainRoot.add(finialGroup);
  const calyxStemGeo = createSmoothLatheGeometry(
    [
      [0.000, 0.000, 0],
      [0.125, 0.000, 0.008],
      [0.134, 0.026, 0.008],
      [0.082, 0.066, 0.010],
      [0.106, 0.106, 0.010],
      [0.066, 0.140, 0.008],
      [0.000, 0.140, 0]
    ],
    { segments: 48, profileFillet: 0.006 }
  );
  finialGroup.add(new THREE.Mesh(calyxStemGeo, materials.brass));
  // 5 Sculpted Beveled Verdigris Sepal Leaves cradling the Starbloom
  for (let s = 0; s < 5; s++) {
    const sAng = (s / 5) * Math.PI * 2 + Math.PI / 5;
    const sepal = new THREE.Mesh(sharedGeos.sculptedLeafGeo, materials.verdigrisDeep);
    sepal.scale.set(1.26, 1.36, 1.85);
    sepal.position.set(Math.cos(sAng) * 0.046, 0.116, Math.sin(sAng) * 0.046);
    sepal.rotation.y = -sAng + Math.PI * 0.5;
    sepal.rotation.x = 0.88;
    finialGroup.add(sepal);
  }
  const bloomHub = new THREE.Group();
  bloomHub.position.y = 0.195; // 2.84 + 0.195 = 3.035m hub -> +0.165m top petal = 3.200m exact apex
  finialGroup.add(bloomHub);
  function createBeveledStarPetalGeometry(length, maxW, depth, bevel) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(maxW * 1.16, length * 0.28, maxW * 0.92, length * 0.72, 0, length);
    shape.bezierCurveTo(-maxW * 0.92, length * 0.72, -maxW * 1.16, length * 0.28, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      curveSegments: 36,
      steps: 2,
      depth,
      bevelEnabled: true,
      bevelSegments: 8,
      bevelSize: bevel,
      bevelThickness: bevel
    });
    geo.translate(0, 0, -depth * 0.5);
    return finalizeGeometryWithVertexAO(geo, { aoStrength: 0.12 });
  }
  const outerStarPetalGeo = createBeveledStarPetalGeometry(0.151, 0.052, 0.024, 0.014);
  const innerBrassCrestGeo = createBeveledStarPetalGeometry(0.112, 0.027, 0.036, 0.011);
  const starCrown = new THREE.Group();
  starCrown.rotation.y = THREE.MathUtils.degToRad(-32);
  bloomHub.add(starCrown);
  for (let p = 0; p < 5; p++) {
    const angle = (p / 5) * Math.PI * 2;
    const arm = new THREE.Group();
    arm.rotation.z = angle;
    arm.add(new THREE.Mesh(outerStarPetalGeo, materials.verdigris));
    const brassCrest = new THREE.Mesh(innerBrassCrestGeo, materials.brass);
    brassCrest.position.y = 0.014;
    arm.add(brassCrest);
    // Cross-axis dorsal fin for full 360-degree volumetric silhouette
    const dorsalFin = new THREE.Mesh(innerBrassCrestGeo, materials.verdigrisDeep);
    dorsalFin.scale.set(0.76, 0.88, 0.72);
    dorsalFin.rotation.y = Math.PI * 0.5;
    dorsalFin.position.y = 0.012;
    arm.add(dorsalFin);
    for (const sideZ of [-0.024, 0.024]) {
      const pearl = new THREE.Mesh(sharedGeos.domeRivetGeo, materials.brassRivet);
      pearl.rotation.x = sideZ > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      pearl.scale.setScalar(0.76);
      pearl.position.set(0, 0.122, sideZ);
      arm.add(pearl);
    }
    starCrown.add(arm);
  }
  // 5 Curved Golden Stamen Rays between Starbloom petals via CatmullRomCurve3 + TubeGeometry
  const stamenBudGeo = finalizeGeometryWithVertexAO(new THREE.SphereGeometry(0.016, 24, 18), { aoStrength: 0.10 });
  for (let p = 0; p < 5; p++) {
    const midAngle = (p / 5) * Math.PI * 2 + Math.PI / 5;
    const rayGrp = new THREE.Group();
    rayGrp.rotation.z = midAngle;
    const rayPts = [
      new THREE.Vector3(0, 0.020, 0),
      new THREE.Vector3(0, 0.058, 0.008),
      new THREE.Vector3(0, 0.094, 0.002)
    ];
    const rayStem = createCappedTubeGroup(rayPts, 0.0075, materials.brass, {
      tubularSegments: 24,
      radialSegments: 16
    });
    const rayBud = new THREE.Mesh(stamenBudGeo, materials.floralButtercream);
    rayBud.position.set(0, 0.098, 0.002);
    rayGrp.add(rayStem, rayBud);
    starCrown.add(rayGrp);
  }
  // Starbloom Heart Core
  const heartSphereGeo = finalizeGeometryWithVertexAO(new THREE.SphereGeometry(0.052, 36, 24), { aoStrength: 0.12 });
  const heartRingGeo = finalizeGeometryWithVertexAO(new THREE.TorusGeometry(0.055, 0.010, 20, 40), { aoStrength: 0.12 });
  const cabochonGeo = finalizeGeometryWithVertexAO(new THREE.SphereGeometry(0.028, 28, 20), { aoStrength: 0.10 });
  const frontCabochon = new THREE.Mesh(cabochonGeo, materials.floralButtercream);
  frontCabochon.position.z = 0.034;
  const backCabochon = frontCabochon.clone();
  backCabochon.position.z = -0.034;
  starCrown.add(
    new THREE.Mesh(heartSphereGeo, materials.brass),
    new THREE.Mesh(heartRingGeo, materials.brassRivet),
    frontCabochon,
    backCabochon
  );
  // --------------------------------------------------------------------------
  // 6. GROUNDING ALIGNMENT (y = 0) + UNIFIED SHADOW & NORMAL TRAVERSAL
  // --------------------------------------------------------------------------
  fountainRoot.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(fountainRoot);
  if (Math.abs(bbox.min.y) > 0.00001) {
    fountainRoot.position.y -= bbox.min.y;
    fountainRoot.updateMatrixWorld(true);
  }
  fountainRoot.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.geometry && !child.geometry.attributes.normal) {
        child.geometry.computeVertexNormals();
      }
    }
  });
  return fountainRoot;
}
// ============================================================================
// 6. STUDIO LIGHTING, PMREM REFLECTION & 3/4 (25° PITCH) CAMERA LOCK HELPER
// ============================================================================
/**
 * Configures neutral soft even studio lighting, pure #FFFFFF background,
 * procedural studio softbox PMREM environment reflections, and the 3/4 front-left (25° pitch) camera.
 */
export function setupFountainStudioEnvironment({
  renderer,
  scene,
  camera,
  controls = null,
  enableShadows = false
}) {
  scene.background = new THREE.Color(0xffffff);
  if (renderer) {
    renderer.shadowMap.enabled = Boolean(enableShadows);
    if (enableShadows) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0xf8f9fb);
    const domeGeo = new THREE.SphereGeometry(24, 40, 24);
    const pos = domeGeo.attributes.position;
    const colors = [];
    const cTop = new THREE.Color(0xffffff);
    const cMid = new THREE.Color(0xf3f5f8);
    const cBot = new THREE.Color(0xe7e0d4);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i) / 24;
      if (ny >= 0) tmp.copy(cMid).lerp(cTop, Math.pow(ny, 0.75));
      else tmp.copy(cMid).lerp(cBot, Math.min(1, -ny * 1.35));
      colors.push(tmp.r, tmp.g, tmp.b);
    }
    domeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    envScene.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })));
    const addSoftbox = (w, h, hex, x, y, z) => {
      const card = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide })
      );
      card.position.set(x, y, z);
      card.lookAt(0, 1.5, 0);
      envScene.add(card);
    };
    addSoftbox(14, 10, 0xffffff, -9, 13, 10);
    addSoftbox(12, 9, 0xfff8ee, 11, 10, 6);
    addSoftbox(14, 8, 0xf2f7ff, -2, 11, -12);
    addSoftbox(5, 12, 0xd4d9e0, -13, 4, -2);
    addSoftbox(5, 12, 0xd4d9e0, 13, 4, -2);
    const envRT = pmrem.fromScene(envScene, 0.035);
    scene.environment = envRT.texture;
    pmrem.dispose();
  }
  const studioLights = new THREE.Group();
  studioLights.name = 'FountainStudioLights';
  const hemi = new THREE.HemisphereLight(0xffffff, 0xf2eadf, 1.25);
  hemi.position.set(0, 12, 0);
  const key = new THREE.DirectionalLight(0xfffcf6, 1.08);
  key.position.set(-6.2, 9.2, 7.2);
  if (enableShadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 25;
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 4;
    key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0005;
  }
  const fill = new THREE.DirectionalLight(0xf5f8ff, 0.72);
  fill.position.set(7.2, 5.8, 5.0);
  const rim = new THREE.DirectionalLight(0xffffff, 0.62);
  rim.position.set(1.2, 7.5, -8.5);
  const bounce = new THREE.DirectionalLight(0xfaf2e4, 0.34);
  bounce.position.set(0, -5.0, 3.5);
  studioLights.add(hemi, key, fill, rim, bounce);
  scene.add(studioLights);
  const targetCenter = new THREE.Vector3(0, 1.44, 0);
  if (camera) {
    const aspect = camera.aspect || 1.6;
    const dist = aspect < 1.0 ? 9.8 / Math.max(aspect, 0.58) : 9.65;
    const pitch = THREE.MathUtils.degToRad(25);
    const azimuth = THREE.MathUtils.degToRad(-35);
    const horiz = dist * Math.cos(pitch);
    camera.position.set(
      targetCenter.x + horiz * Math.sin(azimuth),
      targetCenter.y + dist * Math.sin(pitch),
      targetCenter.z + horiz * Math.cos(azimuth)
    );
    camera.lookAt(targetCenter);
  }
  if (controls) {
    controls.target.copy(targetCenter);
    controls.update();
  }
  return { studioLights, targetCenter };
}
/**
 * Cleanly disposes all geometries, procedural textures, and materials in the fountain hierarchy.
 */
export function disposeOctagonalArtisanFountain(fountainRoot) {
  if (!fountainRoot) return;
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  fountainRoot.traverse((obj) => {
    if (obj.geometry) geometries.add(obj.geometry);
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        materials.add(m);
        for (const key of ['map', 'roughnessMap', 'bumpMap', 'normalMap', 'aoMap']) {
          if (m[key]) textures.add(m[key]);
        }
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}