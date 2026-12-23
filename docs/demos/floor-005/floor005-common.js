// SAO 100 Floors — Floor 005 Shared Procedural Textures, Constants & 3D Teleport Circle
// Reused by both index.html (world.js) and labyrinth.html (labyrinth.js).

import * as THREE from 'three';

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function createPrng(seedInit = 5005) {
  let s = seedInit;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// Shared cross-page geometry/coordinate constants (immutable gameplay specs)
export const TELEPORT_CIRCLE_SPEC = {
  interactRadius: 4.0,
  cooldownSec: 1.0,
  overworld: { x: 48.0, z: -417.0 },
  overworldReturn: { x: 46.8, z: -414.2, yaw: Math.PI, pitch: 0.02 },
  maze: { x: 500.0, z: -53.2 },
  mazeArrival: { x: 500.0, z: -56.5, yaw: 0, pitch: 0.02 },
};

export const MAZE_SPEC = {
  xThreshold: 300,
  centerX: 500,
  centerZ: -60,
  halfW: 8,
  halfD: 8,
};

export const MAZE_GRID_SPEC = {
  cols: 7,
  rows: 16,
  pitch: 7.5,
  wallT: 1.5,
  corrW: 6.0,
  originX: 477.5, // col 0 center (col 3 = 500.0)
  originZ: -72.5, // row 0 center (row 15 = -185.0)
  wallH: 6.2,
};

export const BOSS_ROOM_SPEC = {
  minX: 483,
  maxX: 517,
  minZ: -227,
  maxZ: -197,
  doorZ: -195.0,
  alcoveMinX: 494,
  alcoveMaxX: 506,
  alcoveMinZ: -235,
  alcoveMaxZ: -227,
};

// ─── Procedural Canvas Textures (zero external large image assets) ────────────
export function makeTexture(w, h, paint, repeat = [1, 1], srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  paint(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function limeWallTexture() {
  const rand = createPrng(5113);
  return makeTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#ddd9ce';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      g.strokeStyle = 'rgba(145,140,128,0.35)';
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      const shift = ((y / 32) % 2) * 32;
      for (let x = shift; x < w; x += 64) {
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke();
      }
    }
    for (let i = 0; i < 1600; i++) {
      const v = 208 + Math.floor(rand() * 44);
      g.fillStyle = `rgba(${v},${v - 3},${v - 9},0.28)`;
      g.fillRect(rand() * w, rand() * h, 2, 2);
    }
  }, [18, 2]);
}

export function dampRuinGroundTexture() {
  const r = createPrng(5201);
  return makeTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#23373b';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      const m = r();
      g.fillStyle = m < 0.55
        ? `rgba(${28 + r() * 22},${52 + r() * 26},${56 + r() * 26},0.34)`
        : `rgba(${26 + r() * 22},${76 + r() * 38},${70 + r() * 32},0.28)`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 14 + r() * 36, 10 + r() * 24, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 4200; i++) {
      const t = r();
      g.fillStyle = t < 0.55
        ? `rgba(${34 + r() * 26},${54 + r() * 28},${58 + r() * 28},0.52)`
        : t < 0.86
          ? `rgba(${26 + r() * 24},${82 + r() * 44},${76 + r() * 38},0.42)`
          : `rgba(${64 + r() * 42},${192 + r() * 52},${176 + r() * 48},0.26)`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 1.5 + r() * 7, 1 + r() * 4, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(82, 228, 204, 0.34)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 56; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let st = 0; st < 6; st++) {
        x += (r() - 0.5) * 44;
        y += (r() - 0.5) * 44;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = 'rgba(104, 240, 218, 0.18)';
    g.lineWidth = 0.9;
    for (let i = 0; i < 40; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let st = 0; st < 5; st++) {
        x += (r() - 0.5) * 32;
        y += (r() - 0.5) * 32;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }, [28, 32]);
}

export function flagstoneTexture(repeat = [1, 1]) {
  const r = createPrng(5521);
  return makeTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#5c7276';
    g.fillRect(0, 0, w, h);

    const bevel = g.createRadialGradient(w * 0.5, h * 0.5, w * 0.12, w * 0.5, h * 0.5, w * 0.68);
    bevel.addColorStop(0, 'rgba(130, 156, 158, 0.34)');
    bevel.addColorStop(0.68, 'rgba(84, 108, 112, 0.08)');
    bevel.addColorStop(1, 'rgba(34, 50, 54, 0.52)');
    g.fillStyle = bevel;
    g.fillRect(0, 0, w, h);

    for (let i = 0; i < 1400; i++) {
      const t = r();
      const v = 72 + Math.floor(r() * 54);
      g.fillStyle = t < 0.78
        ? `rgba(${v},${v + 16},${v + 20},0.30)`
        : `rgba(${48 + r() * 34},${148 + r() * 52},${136 + r() * 44},0.22)`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 1.5 + r() * 7, 1 + r() * 4.5, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }

    g.strokeStyle = 'rgba(28, 44, 48, 0.34)';
    g.lineWidth = 1.1;
    for (let i = 0; i < 5; i++) {
      let x = w * (0.12 + r() * 0.76), y = h * (0.12 + r() * 0.76);
      let a = r() * Math.PI * 2;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        a += (r() - 0.5) * 0.55;
        const step = 12 + r() * 18;
        x += Math.cos(a) * step;
        y += Math.sin(a) * step;
        g.lineTo(x, y);
      }
      g.stroke();
    }

    for (let i = 0; i < 36; i++) {
      const edge = r() < 0.5;
      const mx = edge ? (r() < 0.5 ? r() * 26 : w - r() * 26) : r() * w;
      const my = edge ? r() * h : (r() < 0.5 ? r() * 26 : h - r() * 26);
      g.fillStyle = `rgba(62, 190, 170, ${(0.12 + r() * 0.16).toFixed(3)})`;
      g.beginPath();
      g.arc(mx, my, 4 + r() * 14, 0, Math.PI * 2);
      g.fill();
    }

    g.strokeStyle = 'rgba(38, 56, 60, 0.36)';
    g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, w - 3, h - 3);
  }, repeat);
}

export function myceliumGlowPatchTexture() {
  const r = createPrng(5639);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);

  const core = g.createRadialGradient(128, 128, 0, 128, 128, 108);
  core.addColorStop(0.0, 'rgba(92, 245, 218, 0.58)');
  core.addColorStop(0.28, 'rgba(66, 224, 198, 0.34)');
  core.addColorStop(0.56, 'rgba(42, 176, 162, 0.12)');
  core.addColorStop(0.82, 'rgba(24, 112, 110, 0.02)');
  core.addColorStop(1.0, 'rgba(18, 92, 92, 0)');
  g.fillStyle = core;
  g.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2;
    const dist = 12 + r() * 52;
    const px = 128 + Math.cos(a) * dist;
    const py = 128 + Math.sin(a) * dist;
    const rad = 18 + r() * 36;
    const puff = g.createRadialGradient(px, py, 0, px, py, rad);
    puff.addColorStop(0, `rgba(110, 250, 224, ${(0.12 + r() * 0.14).toFixed(3)})`);
    puff.addColorStop(0.55, 'rgba(56, 206, 186, 0.05)');
    puff.addColorStop(1, 'rgba(24, 112, 110, 0)');
    g.fillStyle = puff;
    g.beginPath();
    g.arc(px, py, rad, 0, Math.PI * 2);
    g.fill();
  }

  g.strokeStyle = 'rgba(130, 255, 232, 0.22)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 24; i++) {
    const a0 = r() * Math.PI * 2;
    let x = 128 + Math.cos(a0) * (4 + r() * 14);
    let y = 128 + Math.sin(a0) * (4 + r() * 14);
    g.beginPath();
    g.moveTo(x, y);
    let a = a0;
    for (let st = 0; st < 5; st++) {
      a += (r() - 0.5) * 0.7;
      const len = 8 + r() * 14;
      x += Math.cos(a) * len;
      y += Math.sin(a) * len;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(128, 128, 0, 128, 128, 105);
  mask.addColorStop(0.0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.45, 'rgba(255,255,255,0.78)');
  mask.addColorStop(0.75, 'rgba(255,255,255,0.22)');
  mask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function ruinStoneTexture() {
  const rand = createPrng(5717);
  return makeTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#2d3739';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 64) {
        const off = ((y / 32) % 2) * 32;
        const b = 36 + Math.floor(rand() * 24);
        g.fillStyle = `rgb(${b},${b + 8},${b + 10})`;
        g.fillRect((x + off) % w + 2, y + 2, 60, 28);
      }
    }
    for (let i = 0; i < 520; i++) {
      g.fillStyle = `rgba(${34 + rand() * 25},${110 + rand() * 65},${100 + rand() * 55},0.22)`;
      g.beginPath();
      g.arc(rand() * w, h * (0.45 + rand() * 0.55), 2 + rand() * 9, 0, Math.PI * 2);
      g.fill();
    }
  }, [2, 2]);
}

export function cavernRockTexture(repeat = [6, 6]) {
  const r = createPrng(9105);
  return makeTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#142125';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 620; i++) {
      const v = 16 + Math.floor(r() * 22);
      g.fillStyle = `rgba(${v},${v + 10},${v + 13},0.42)`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 6 + r() * 24, 3 + r() * 12, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(8, 16, 19, 0.55)';
    g.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (r() - 0.5) * 64;
        y += (r() - 0.5) * 44;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 140; i++) {
      g.fillStyle = `rgba(${28 + r() * 20},${86 + r() * 44},${84 + r() * 40},0.16)`;
      g.beginPath();
      g.arc(r() * w, r() * h, 1.5 + r() * 5, 0, Math.PI * 2);
      g.fill();
    }
  }, repeat);
}

export function softRadialTexture(innerRgba, outerRgba, midStop = 0.45, midRgba = innerRgba) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, innerRgba);
  gr.addColorStop(midStop, midRgba);
  gr.addColorStop(1, outerRgba);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ─── SAO-Style Teleport Circle Textures & 3D Builder ─────────────────────────
export function teleportCircleTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;

  // Soft radial cyan-blue core glow
  const coreGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 240);
  coreGrad.addColorStop(0.0, 'rgba(220, 252, 255, 0.92)');
  coreGrad.addColorStop(0.24, 'rgba(104, 224, 255, 0.56)');
  coreGrad.addColorStop(0.62, 'rgba(42, 168, 255, 0.22)');
  coreGrad.addColorStop(0.88, 'rgba(28, 132, 228, 0.08)');
  coreGrad.addColorStop(1.0, 'rgba(20, 110, 210, 0)');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Outer dual concentric rings
  ctx.strokeStyle = 'rgba(182, 246, 255, 0.96)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(118, 226, 255, 0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 214, 0, Math.PI * 2);
  ctx.stroke();

  // SAO geometric radial rune ticks between outer rings
  ctx.strokeStyle = 'rgba(206, 250, 255, 0.9)';
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const major = i % 4 === 0;
    ctx.lineWidth = major ? 3.2 : 1.5;
    const r0 = major ? 196 : 214;
    const r1 = 232;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Mid segmented arcane arcs
  ctx.strokeStyle = 'rgba(148, 238, 255, 0.88)';
  ctx.lineWidth = 3.0;
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2 + 0.08;
    const a1 = ((i + 1) / 6) * Math.PI * 2 - 0.08;
    ctx.beginPath();
    ctx.arc(cx, cy, 178, a0, a1);
    ctx.stroke();
  }

  // Interlocked geometric hexagram (two equilateral triangles)
  ctx.strokeStyle = 'rgba(176, 244, 255, 0.82)';
  ctx.lineWidth = 2.6;
  for (const offset of [0, Math.PI / 3]) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = offset + (i / 3) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * 168;
      const py = cy + Math.sin(a) * 168;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Inner circle & subtle rune nodes at 6 vertices
  ctx.strokeStyle = 'rgba(216, 252, 255, 0.95)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(128, 230, 255, 0.72)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const nx = cx + Math.cos(a) * 168;
    const ny = cy + Math.sin(a) * 168;
    ctx.fillStyle = 'rgba(232, 253, 255, 0.96)';
    ctx.beginPath();
    ctx.arc(nx, ny, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function teleportPillarTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 256, 0, 0);
  g.addColorStop(0.0, 'rgba(180, 246, 255, 0.95)');
  g.addColorStop(0.22, 'rgba(92, 214, 255, 0.62)');
  g.addColorStop(0.65, 'rgba(54, 178, 255, 0.22)');
  g.addColorStop(1.0, 'rgba(32, 138, 230, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);

  // Subtle vertical luminous ribbons around cylinder circumference
  for (let i = 0; i < 8; i++) {
    const x = (i + 0.5) * 16;
    const sg = ctx.createLinearGradient(0, 256, 0, 0);
    sg.addColorStop(0.0, 'rgba(235, 253, 255, 0.65)');
    sg.addColorStop(0.45, 'rgba(140, 232, 255, 0.28)');
    sg.addColorStop(1.0, 'rgba(80, 196, 255, 0.0)');
    ctx.fillStyle = sg;
    ctx.fillRect(x - 2, 0, 4, 256);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTeleportCircle({
  x,
  z,
  stoneMat,
  circleTex,
  pillarTex,
  particleTex,
  isReturn = false,
}) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // Low weathered stone ring rim flush with floor (blends discreetly into ruins when dormant)
  const rimMat = stoneMat || new THREE.MeshStandardMaterial({ color: 0x566466, roughness: 0.9 });
  const outerRim = new THREE.Mesh(new THREE.RingGeometry(1.92, 2.28, 28), rimMat);
  outerRim.rotation.x = -Math.PI / 2;
  outerRim.position.y = 0.028;
  group.add(outerRim);

  const dormantCol = new THREE.Color(0x28566a);
  const activeCol = new THREE.Color(isReturn ? 0x72ecff : 0x5edcff);
  const surgeCol = new THREE.Color(0xc8f8ff);

  // Outer engraved SAO rune circle on floor
  const outerRuneMat = new THREE.MeshBasicMaterial({
    map: circleTex,
    color: dormantCol.clone(),
    transparent: true,
    opacity: 0.10,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const outerRune = new THREE.Mesh(new THREE.PlaneGeometry(4.15, 4.15), outerRuneMat);
  outerRune.rotation.x = -Math.PI / 2;
  outerRune.position.y = 0.048;
  group.add(outerRune);

  // Inner counter-rotating rune ring
  const innerRuneMat = new THREE.MeshBasicMaterial({
    map: circleTex,
    color: dormantCol.clone(),
    transparent: true,
    opacity: 0.06,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const innerRune = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 2.55), innerRuneMat);
  innerRune.rotation.x = -Math.PI / 2;
  innerRune.position.y = 0.056;
  group.add(innerRune);

  // Translucent vertical SAO light pillar (only illuminates when player approaches <= 4m)
  const pillarMat = new THREE.MeshBasicMaterial({
    map: pillarTex,
    color: 0x62dcff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.82, 5.4, 24, 1, true), pillarMat);
  pillar.position.y = 2.72;
  pillar.visible = false;
  group.add(pillar);

  // Rising blue-cyan SAO light particles inside circle
  const pCount = 48;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  const pVel = new Float32Array(pCount);
  const pRad = new Float32Array(pCount);
  const pAng = new Float32Array(pCount);
  const rnd = createPrng(isReturn ? 5091 : 5077);
  for (let i = 0; i < pCount; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.45 + rnd() * 1.48;
    pAng[i] = a;
    pRad[i] = r;
    pPos[i * 3] = Math.cos(a) * r;
    pPos[i * 3 + 1] = 0.1 + rnd() * 4.4;
    pPos[i * 3 + 2] = Math.sin(a) * r;
    pVel[i] = 0.72 + rnd() * 0.95;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    map: particleTex,
    color: 0x7ce6ff,
    size: 0.34,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const particles = new THREE.Points(pGeo, pMat);
  particles.visible = false;
  group.add(particles);

  // Local point light (intensity 0 when dormant > 4m so circle remains completely hidden)
  const pointLight = new THREE.PointLight(0x52d4ff, 0.0, 11.5, 1.35);
  pointLight.position.set(0, 1.65, 0);
  group.add(pointLight);

  let activation = 0;

  function update(dt, elapsed, distToPlayer, isFiring = false) {
    const inRange = distToPlayer <= TELEPORT_CIRCLE_SPEC.interactRadius;
    const targetAct = isFiring ? 1.35 : (inRange ? 1.0 : 0.0);
    activation = lerp(activation, targetAct, 1 - Math.exp(-dt * (isFiring ? 9.0 : 5.2)));

    const actClamp = clamp(activation, 0, 1);
    const surge = Math.max(0, activation - 1.0);
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.1);

    outerRune.rotation.z += dt * lerp(0.05, 0.48, actClamp);
    innerRune.rotation.z -= dt * lerp(0.08, 0.72, actClamp);

    outerRuneMat.color.copy(dormantCol).lerp(activeCol, actClamp).lerp(surgeCol, clamp(surge * 2.5, 0, 1));
    outerRuneMat.opacity = lerp(0.08, 0.88 + pulse * 0.10, actClamp);

    innerRuneMat.color.copy(dormantCol).lerp(activeCol, actClamp).lerp(surgeCol, clamp(surge * 2.5, 0, 1));
    innerRuneMat.opacity = lerp(0.04, 0.72 + pulse * 0.14, actClamp);

    const pillarOp = actClamp * (0.28 + pulse * 0.08) + surge * 0.45;
    pillarMat.opacity = clamp(pillarOp, 0, 0.82);
    pillar.visible = pillarMat.opacity > 0.008;
    pillar.rotation.y = elapsed * 0.35;
    pillar.scale.set(1.0 + surge * 0.18, lerp(0.65, 1.0, actClamp) + surge * 0.35, 1.0 + surge * 0.18);

    const partOp = actClamp * (0.76 + pulse * 0.14) + surge * 0.25;
    pMat.opacity = clamp(partOp, 0, 0.96);
    particles.visible = pMat.opacity > 0.01;
    if (particles.visible) {
      const speedMul = lerp(0.45, 1.15, actClamp) + surge * 1.4;
      for (let i = 0; i < pCount; i++) {
        const idx = i * 3;
        pAng[i] += dt * (0.45 + (i % 3) * 0.18);
        pPos[idx] = Math.cos(pAng[i]) * pRad[i];
        pPos[idx + 1] += pVel[i] * speedMul * dt;
        pPos[idx + 2] = Math.sin(pAng[i]) * pRad[i];
        if (pPos[idx + 1] > 4.8) {
          pPos[idx + 1] = 0.08;
        }
      }
      pGeo.attributes.position.needsUpdate = true;
    }

    pointLight.intensity = actClamp * (2.6 + pulse * 0.55) + surge * 2.4;
  }

  return { group, update, pointLight, getActivation: () => activation };
}

export function mushroomGillTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const cx = 128;
  const cy = 128;

  // Creamy off-white radial base shading
  const baseGrad = g.createRadialGradient(cx, cy, 8, cx, cy, 128);
  baseGrad.addColorStop(0.0, '#ddd4be');
  baseGrad.addColorStop(0.22, '#efe9d8');
  baseGrad.addColorStop(0.78, '#f4efe2');
  baseGrad.addColorStop(1.0, '#d8ceb8');
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, 256, 256);

  // Primary radial gill lamellae
  const primaryCount = 48;
  g.strokeStyle = 'rgba(122, 108, 88, 0.56)';
  g.lineWidth = 1.4;
  for (let i = 0; i < primaryCount; i++) {
    const a = (i / primaryCount) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
    g.lineTo(cx + Math.cos(a) * 128, cy + Math.sin(a) * 128);
    g.stroke();
  }

  // Secondary shorter inter-gills (lamellulae)
  g.strokeStyle = 'rgba(142, 126, 104, 0.38)';
  g.lineWidth = 1.0;
  for (let i = 0; i < primaryCount; i++) {
    const a = ((i + 0.5) / primaryCount) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
    g.lineTo(cx + Math.cos(a) * 128, cy + Math.sin(a) * 128);
    g.stroke();
  }

  // Soft center stem-socket shadow
  const socketGrad = g.createRadialGradient(cx, cy, 0, cx, cy, 26);
  socketGrad.addColorStop(0.0, 'rgba(98, 88, 74, 0.45)');
  socketGrad.addColorStop(1.0, 'rgba(98, 88, 74, 0)');
  g.fillStyle = socketGrad;
  g.beginPath();
  g.arc(cx, cy, 26, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildMushroomKit() {
  // 1. Stem: LatheGeometry (height 1.0, 12 segments) + quadratic bend x += 0.18 * y * y
  const stemProfile = [
    [0.001, 0.0],
    [0.20, 0.0],
    [0.215, 0.05],
    [0.16, 0.16],
    [0.115, 0.38],
    [0.095, 0.62],
    [0.10, 0.80],
    [0.125, 0.94],
    [0.135, 1.0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const stemGeo = new THREE.LatheGeometry(stemProfile, 12);
  const stemPos = stemGeo.attributes.position;
  for (let i = 0; i < stemPos.count; i++) {
    const x = stemPos.getX(i);
    const y = stemPos.getY(i);
    stemPos.setX(i, x + 0.18 * y * y);
  }
  stemPos.needsUpdate = true;
  stemGeo.computeVertexNormals();

  // 2. Cap: LatheGeometry (24 segments) + wavy rim margin perturbation (y < 0.3)
  const capProfile = [
    [0.02, 0.14],
    [0.42, 0.135],
    [0.72, 0.12],
    [0.90, 0.13],
    [1.0, 0.19],
    [1.0, 0.26],
    [0.92, 0.40],
    [0.74, 0.55],
    [0.48, 0.68],
    [0.22, 0.77],
    [0.02, 0.80],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const capGeo = new THREE.LatheGeometry(capProfile, 24);
  const capPos = capGeo.attributes.position;
  for (let i = 0; i < capPos.count; i++) {
    const x = capPos.getX(i);
    const y = capPos.getY(i);
    const z = capPos.getZ(i);
    if (y < 0.3) {
      const r = Math.hypot(x, z);
      if (r > 0.0001) {
        const ang = Math.atan2(z, x);
        const nr = r + Math.sin(ang * 7) * 0.015;
        const factor = nr / r;
        capPos.setX(i, x * factor);
        capPos.setZ(i, z * factor);
      }
    }
  }
  capPos.needsUpdate = true;
  capGeo.computeVertexNormals();

  // 3. Gill disc + radial lamellae texture
  const gillTex = mushroomGillTexture();
  const gillGeo = new THREE.CircleGeometry(0.80, 24);
  const gillMat = new THREE.MeshStandardMaterial({
    map: gillTex,
    emissive: 0x9aa294,
    emissiveMap: gillTex,
    emissiveIntensity: 0.38,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  // 4. Annulus (ring) open-ended skirt cone + default lighter ring material
  const ringGeo = new THREE.ConeGeometry(0.16, 0.09, 12, 1, true);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xcce8e2,
    emissive: 0x164a46,
    emissiveIntensity: 0.35,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const derivedRingMats = new WeakMap();
  const lightenTarget = new THREE.Color(0xffffff);
  function resolveRingMat(stemMat, customRingMat) {
    if (customRingMat) return customRingMat;
    if (!stemMat || !stemMat.color) return ringMat;
    let cached = derivedRingMats.get(stemMat);
    if (!cached) {
      cached = new THREE.MeshStandardMaterial({
        color: stemMat.color.clone().lerp(lightenTarget, 0.28),
        emissive: stemMat.emissive ? stemMat.emissive.clone() : new THREE.Color(0x000000),
        emissiveIntensity: stemMat.emissiveIntensity !== undefined ? stemMat.emissiveIntensity * 0.85 : 0,
        roughness: 0.72,
        side: THREE.DoubleSide,
      });
      derivedRingMats.set(stemMat, cached);
    }
    return cached;
  }

  function addMushroom(group, {
    stemMat,
    capMat,
    h,
    scale,
    withRing = false,
    jitter = null,
    jitterX = 1,
    jitterZ = 1,
    ringMat: customRingMat = null,
  }) {
    const jx = Array.isArray(jitter) ? jitter[0] : (typeof jitter === 'number' ? jitter : jitterX);
    const jz = Array.isArray(jitter) ? jitter[1] : (typeof jitter === 'number' ? jitter : jitterZ);

    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.scale.set(scale, h, scale);
    group.add(stem);

    const capW = scale * 0.95;
    const capH = scale * 0.72;
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = h;
    cap.scale.set(capW * jx, capH, capW * jz);
    group.add(cap);

    const gill = new THREE.Mesh(gillGeo, gillMat);
    gill.rotation.x = -Math.PI / 2;
    gill.position.y = h + 0.115 * capH;
    gill.scale.set(capW * jx, capW * jz, 1);
    group.add(gill);

    let ring = null;
    if (withRing) {
      ring = new THREE.Mesh(ringGeo, resolveRingMat(stemMat, customRingMat));
      ring.position.set(0.18 * 0.78 * 0.78 * scale, h * 0.78, 0);
      ring.scale.set(scale, scale, scale);
      group.add(ring);
    }

    return { stem, cap, gill, ring };
  }

  return { stemGeo, capGeo, gillGeo, gillMat, ringGeo, ringMat, addMushroom };
}

export function createWildStrainSpot({
  id,
  x,
  z,
  subtitle,
  parentGroup,
  stemGeo,
  capGeo,
  gillGeo = null,
  gillMat = null,
  stemMat,
  rockGeo,
  rockMat,
  haloTex,
  addCircleCollider,
  collected = false,
}) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.scale.set(1.25, 0.62, 1.1);
  rock.position.y = 0.24;
  g.add(rock);

  const specimenGroup = new THREE.Group();
  specimenGroup.position.y = 0.42;
  const specMat = new THREE.MeshStandardMaterial({
    color: collected ? 0x465a54 : 0x7effc8,
    emissive: 0x32e8a0,
    emissiveIntensity: collected ? 0.14 : 1.8,
    roughness: 0.35,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const sc = i === 0 ? 0.36 : 0.24;
    const st = new THREE.Mesh(stemGeo, stemMat);
    st.position.set(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16);
    st.scale.set(sc, sc * 1.4, sc);
    specimenGroup.add(st);
    const cp = new THREE.Mesh(capGeo, specMat);
    cp.position.set(Math.cos(a) * 0.16, sc * 1.4, Math.sin(a) * 0.16);
    cp.scale.set(sc * 1.05, sc * 0.85, sc * 1.05);
    specimenGroup.add(cp);
    if (gillGeo && gillMat) {
      const gl = new THREE.Mesh(gillGeo, gillMat);
      gl.rotation.x = -Math.PI / 2;
      gl.position.set(Math.cos(a) * 0.16, sc * 1.4 + 0.115 * sc * 0.85, Math.sin(a) * 0.16);
      gl.scale.set(sc * 1.05, sc * 1.05, 1);
      specimenGroup.add(gl);
    }
  }
  if (collected) {
    specimenGroup.scale.set(0.45, 0.28, 0.45);
  }
  g.add(specimenGroup);

  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    color: 0x62ffbe,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, 0.92, 0);
  halo.scale.setScalar(1.85);
  halo.visible = !collected;
  g.add(halo);

  parentGroup.add(g);
  addCircleCollider(x, z, 0.48);

  return {
    id,
    type: 'strain',
    x,
    z,
    radius: 2.8,
    subtitle,
    collected,
    specimenGroup,
    specMat,
    halo,
    haloMat,
  };
}
