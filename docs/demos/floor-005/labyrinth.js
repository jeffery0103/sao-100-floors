// SAO 100 Floors — Floor 005 Independent Labyrinth & Boss Room Prototype v0.6 (MIT)
// 迷宮入口層（回程傳送陣）→ 7×16 五色地標菌母巢道 → 菌膜門 → 菌母・米塞莉亞 Boss 房 → 後方龕室與傳送光碑
// Shared Clock (docs/shared/sky/sky-core.js) + Shared BGM (docs/shared/audio/bgm-player.js) via relative imports.

import * as THREE from 'three';
import { AincradClock } from '../../shared/sky/sky-core.js';
import { BgmCrossfader } from '../../shared/audio/bgm-player.js?v=1';
import {
  loadInventory,
  saveInventory,
  loadCollectedStrains,
  saveCollectedStrains,
  loadBossState,
  saveBossState,
  consumeSpawnFlag,
  INHIBITOR_ITEM_NAME,
  WILD_STRAIN_ITEM_NAME,
  BUCKLER_ITEM_NAME,
  TOTAL_WILD_STRAINS,
} from './floor005-state.js';
import {
  startOutgoingTeleport,
  runArrivalTeleport,
  clearArrivalGuardIfIdle,
  isTeleportTransitionActive,
  playTeleportSfx,
  previewTeleportFx,
} from './teleport-fx.js';
import {
  lerp,
  clamp,
  smooth,
  TELEPORT_CIRCLE_SPEC,
  MAZE_SPEC,
  MAZE_GRID_SPEC,
  BOSS_ROOM_SPEC,
  makeTexture,
  limeWallTexture,
  dampRuinGroundTexture,
  flagstoneTexture,
  myceliumGlowPatchTexture,
  ruinStoneTexture,
  cavernRockTexture,
  softRadialTexture,
  teleportCircleTexture,
  teleportPillarTexture,
  buildTeleportCircle,
  buildMushroomKit,
  createWildStrainSpot,
} from './floor005-common.js';

const SPEC = {
  eyeHeight: 1.62,
  walkSpeed: 4.5,
  runSpeed: 8.2,
  maze: MAZE_SPEC,
  mazeGrid: MAZE_GRID_SPEC,
  bossRoom: BOSS_ROOM_SPEC,
  teleportCircle: TELEPORT_CIRCLE_SPEC,
  zones: {
    maze: {
      name: '迷宮・入口層',
      cls: 'maze',
      temp: 14.5,
      hum: 95,
      vis: 15,
      scent: '濃烈孢子霧與潮濕古石寒氣',
      fogColor: 0x0f2529,
      fogDensity: 0.066,
    },
    mazeDeep: {
      name: '迷宮區・菌母巢道',
      cls: 'maze',
      temp: 14.2,
      hum: 96,
      vis: 15,
      scent: '濃烈孢子霧與微溫菌絲氣息',
      fogColor: 0x0f2529,
      fogDensity: 0.066,
    },
    bossRoom: {
      name: '菌母之室・深巢競技場',
      cls: 'bossroom',
      temp: 15.8,
      hum: 94,
      vis: 22,
      scent: '厚重發酵甜腥與深層孢子氣壓',
      fogColor: 0x10272c,
      fogDensity: 0.040,
    },
  },
};

// Deterministic PRNG matching maze generation seed
let seed = 5005;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ─── Labyrinth & Boss Procedural Canvas Textures ─────────────────────────────
function myceliaWallTexture() {
  let s = 5807;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return makeTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#25393b';
    g.fillRect(0, 0, w, h);
    // Layered organic fibrous mycelium lobes & dark damp folds
    for (let i = 0; i < 220; i++) {
      const m = r();
      g.fillStyle = m < 0.45
        ? `rgba(${46 + r() * 34},${74 + r() * 42},${74 + r() * 38},0.34)`
        : m < 0.80
          ? `rgba(${22 + r() * 20},${42 + r() * 24},${46 + r() * 24},0.42)`
          : `rgba(${132 + r() * 44},${168 + r() * 40},${158 + r() * 36},0.22)`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 12 + r() * 38, 18 + r() * 54, (r() - 0.5) * 0.9, 0, Math.PI * 2);
      g.fill();
    }
    // Organic pore hollows & striated mycelium web strands
    for (let i = 0; i < 72; i++) {
      const cx = r() * w, cy = r() * h, rad = 5 + r() * 14;
      const hollow = g.createRadialGradient(cx, cy, 1, cx, cy, rad);
      hollow.addColorStop(0, 'rgba(12, 22, 25, 0.65)');
      hollow.addColorStop(0.7, 'rgba(34, 56, 58, 0.25)');
      hollow.addColorStop(1, 'rgba(34, 56, 58, 0)');
      g.fillStyle = hollow;
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(104, 240, 214, 0.32)';
    g.lineWidth = 1.6;
    for (let i = 0; i < 64; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let st = 0; st < 7; st++) {
        x += (r() - 0.5) * 40;
        y += (r() - 0.35) * 48;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = 'rgba(208, 232, 224, 0.22)';
    g.lineWidth = 1.0;
    for (let i = 0; i < 52; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let st = 0; st < 6; st++) {
        x += (r() - 0.5) * 32;
        y += (r() - 0.5) * 38;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }, [3, 2]);
}

function bossFleshTexture() {
  let s = 5861;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return makeTexture(512, 512, (g, w, h) => {
    // Deep warm brown-purple organic flesh base (contrasts sharply with cool cyan-teal cavern walls)
    g.fillStyle = '#24111c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 230; i++) {
      const m = r();
      g.fillStyle = m < 0.45
        ? `rgba(${62 + r() * 32},${26 + r() * 18},${38 + r() * 24},0.42)`
        : m < 0.80
          ? `rgba(${22 + r() * 16},${8 + r() * 10},${15 + r() * 14},0.52)`
          : `rgba(${118 + r() * 44},${52 + r() * 24},${36 + r() * 22},0.26)`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 14 + r() * 42, 20 + r() * 58, (r() - 0.5) * 0.85, 0, Math.PI * 2);
      g.fill();
    }
    // Deep organic pore hollows
    for (let i = 0; i < 74; i++) {
      const cx = r() * w, cy = r() * h, rad = 5 + r() * 15;
      const hollow = g.createRadialGradient(cx, cy, 1, cx, cy, rad);
      hollow.addColorStop(0, 'rgba(10, 3, 7, 0.78)');
      hollow.addColorStop(0.7, 'rgba(38, 16, 26, 0.28)');
      hollow.addColorStop(1, 'rgba(38, 16, 26, 0)');
      g.fillStyle = hollow;
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fill();
    }
    // Subtle warm ember-ochre fibrous veins threading through dark plum flesh
    g.strokeStyle = 'rgba(218, 112, 48, 0.34)';
    g.lineWidth = 1.8;
    for (let i = 0; i < 56; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let st = 0; st < 7; st++) {
        x += (r() - 0.5) * 42;
        y += (r() - 0.35) * 48;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = 'rgba(164, 88, 72, 0.24)';
    g.lineWidth = 1.1;
    for (let i = 0; i < 46; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let st = 0; st < 6; st++) {
        x += (r() - 0.5) * 34;
        y += (r() - 0.5) * 38;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }, [3, 2]);
}

function bossSacTextures() {
  let s = 5903;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const W = 512;
  const H = 512;

  // Pre-generate non-radial meandering branching mycelium veins so map and emissiveMap register 1:1
  const primaryVeins = [];
  const capillaryVeins = [];
  for (let i = 0; i < 44; i++) {
    let vx = r() * W;
    let vy = r() * H;
    let ang = r() * Math.PI * 2;
    const pts = [[vx, vy]];
    const steps = 6 + Math.floor(r() * 5);
    for (let st = 0; st < steps; st++) {
      ang += (r() - 0.5) * 0.72;
      const stepLen = 14 + r() * 14;
      vx += Math.cos(ang) * stepLen;
      vy += Math.sin(ang) * stepLen;
      pts.push([vx, vy]);
    }
    primaryVeins.push(pts);

    for (let b = 1; b < pts.length - 1; b++) {
      if (r() > 0.52) continue;
      let bx = pts[b][0];
      let by = pts[b][1];
      let bang = Math.atan2(pts[b][1] - pts[b - 1][1], pts[b][0] - pts[b - 1][0])
        + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.5);
      const bpts = [[bx, by]];
      const fSteps = 3 + Math.floor(r() * 2);
      for (let f = 0; f < fSteps; f++) {
        bang += (r() - 0.5) * 0.55;
        const flen = 9 + r() * 9;
        bx += Math.cos(bang) * flen;
        by += Math.sin(bang) * flen;
        bpts.push([bx, by]);
      }
      capillaryVeins.push(bpts);
    }
  }

  const strokeWrapped = (g, pts, pad = 8) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let k = 0; k < pts.length; k++) {
      const px = pts[k][0], py = pts[k][1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const oxs = [0];
    if (minX < pad) oxs.push(W);
    if (maxX > W - pad) oxs.push(-W);
    const oys = [0];
    if (minY < pad) oys.push(H);
    if (maxY > H - pad) oys.push(-H);
    for (const ox of oxs) {
      for (const oy of oys) {
        g.beginPath();
        g.moveTo(pts[0][0] + ox, pts[0][1] + oy);
        for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0] + ox, pts[k][1] + oy);
        g.stroke();
      }
    }
  };

  // 1) Albedo map: warm crimson-plum organic sac tissue with bright amber/orange-red veins
  const map = makeTexture(W, H, (g, w, h) => {
    g.fillStyle = '#471b22';
    g.fillRect(0, 0, w, h);

    // Irregular organic elliptical membrane lobes & warm tissue folds (toroidally wrapped)
    for (let i = 0; i < 210; i++) {
      const m = r();
      g.fillStyle = m < 0.45
        ? `rgba(${104 + r() * 44},${38 + r() * 24},${36 + r() * 22},0.38)`
        : m < 0.80
          ? `rgba(${40 + r() * 22},${12 + r() * 12},${20 + r() * 14},0.46)`
          : `rgba(${188 + r() * 52},${92 + r() * 38},${42 + r() * 26},0.30)`;
      const cx = r() * w;
      const cy = r() * h;
      const rx = 11 + r() * 34;
      const ry = 15 + r() * 48;
      const rot = (r() - 0.5) * 1.1;
      const maxR = Math.max(rx, ry);
      const oxs = [0];
      if (cx < maxR) oxs.push(w);
      if (cx > w - maxR) oxs.push(-w);
      const oys = [0];
      if (cy < maxR) oys.push(h);
      if (cy > h - maxR) oys.push(-h);
      for (const ox of oxs) {
        for (const oy of oys) {
          g.beginPath();
          g.ellipse(cx + ox, cy + oy, rx, ry, rot, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    // Sunken dark breathing pores & alveoli scattered uniformly
    for (let i = 0; i < 64; i++) {
      const px = r() * w;
      const py = r() * h;
      const rad = 4 + r() * 9.5;
      const oxs = [0];
      if (px < rad) oxs.push(w);
      if (px > w - rad) oxs.push(-w);
      const oys = [0];
      if (py < rad) oys.push(h);
      if (py > h - rad) oys.push(-h);
      for (const ox of oxs) {
        for (const oy of oys) {
          const pore = g.createRadialGradient(px + ox, py + oy, 0.8, px + ox, py + oy, rad);
          pore.addColorStop(0.0, 'rgba(18, 6, 10, 0.78)');
          pore.addColorStop(0.65, 'rgba(54, 18, 24, 0.30)');
          pore.addColorStop(1.0, 'rgba(54, 18, 24, 0.0)');
          g.fillStyle = pore;
          g.beginPath();
          g.arc(px + ox, py + oy, rad, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    // Matching meandering warm amber/orange-red veins painted on albedo
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255, 160, 60, 0.72)';
    g.lineWidth = 2.6;
    for (const pts of primaryVeins) strokeWrapped(g, pts, 6);
    g.strokeStyle = 'rgba(255, 106, 42, 0.50)';
    g.lineWidth = 1.4;
    for (const pts of capillaryVeins) strokeWrapped(g, pts, 4);
  }, [2, 1]);

  // 2) Dedicated warm emissiveMap: warm orange-red subcutaneous core + glowing amber/gold veins
  // so every active lung sac visibly radiates warm light even in still frames
  const emissiveMap = makeTexture(W, H, (g, w, h) => {
    g.fillStyle = '#4a1808';
    g.fillRect(0, 0, w, h);

    // Organic warm internal glow pockets so sacs read as translucent warm organs
    for (let i = 0; i < 60; i++) {
      const cx = r() * w;
      const cy = r() * h;
      const rad = 24 + r() * 54;
      const gr = g.createRadialGradient(cx, cy, 2, cx, cy, rad);
      gr.addColorStop(0.0, 'rgba(255, 122, 42, 0.42)');
      gr.addColorStop(0.55, 'rgba(210, 72, 22, 0.20)');
      gr.addColorStop(1.0, 'rgba(74, 24, 8, 0.0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fill();
    }

    g.lineCap = 'round';
    g.lineJoin = 'round';

    // Broad incandescent orange-red subcutaneous glow along primary veins
    g.strokeStyle = 'rgba(255, 106, 42, 0.62)';
    g.lineWidth = 7.2;
    for (const pts of primaryVeins) strokeWrapped(g, pts, 8);

    // Bright amber vein core
    g.strokeStyle = 'rgba(255, 178, 72, 0.96)';
    g.lineWidth = 3.0;
    for (const pts of primaryVeins) strokeWrapped(g, pts, 6);

    // Hot golden center filament
    g.strokeStyle = 'rgba(255, 228, 152, 0.85)';
    g.lineWidth = 1.3;
    for (const pts of primaryVeins) strokeWrapped(g, pts, 4);

    // Warm orange capillary branches
    g.strokeStyle = 'rgba(255, 142, 52, 0.78)';
    g.lineWidth = 1.5;
    for (const pts of capillaryVeins) strokeWrapped(g, pts, 4);
  }, [2, 1]);

  return { map, emissiveMap };
}

function makeBossSacGeometry(seedInit) {
  let s = seedInit;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const p1 = r() * Math.PI * 2;
  const p2 = r() * Math.PI * 2;
  const p3 = r() * Math.PI * 2;
  const p4 = r() * Math.PI * 2;
  const p5 = r() * Math.PI * 2;
  const p6 = r() * Math.PI * 2;
  const geo = new THREE.SphereGeometry(1, 28, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Low-frequency organic harmonic displacement (~±10% radial amplitude) using unit direction (seam-safe)
    const h1 = Math.sin(x * 2.4 + y * 1.9 + p1) * Math.cos(z * 2.2 + p2);
    const h2 = Math.sin(y * 3.6 - z * 2.8 + p3) * Math.cos(x * 3.1 + p4);
    const h3 = Math.sin(z * 4.7 + x * 4.1 - y * 3.3 + p5) * Math.cos(y * 2.5 + p6);
    const disp = 1.0 + h1 * 0.048 + h2 * 0.032 + h3 * 0.020;
    pos.setXYZ(i, x * disp, y * disp, z * disp);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function bossWarningArcTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);

  // Soft ground-blended warm amber-orange danger band contrasting against cool cyan-teal safe circle
  const band = g.createRadialGradient(128, 36, 48, 128, 36, 206);
  band.addColorStop(0.0, 'rgba(255, 118, 42, 0.0)');
  band.addColorStop(0.36, 'rgba(255, 126, 48, 0.14)');
  band.addColorStop(0.74, 'rgba(255, 148, 56, 0.28)');
  band.addColorStop(0.88, 'rgba(255, 182, 82, 0.56)');
  band.addColorStop(0.95, 'rgba(255, 122, 46, 0.16)');
  band.addColorStop(1.0, 'rgba(235, 96, 36, 0.0)');
  g.fillStyle = band;
  g.fillRect(0, 0, 256, 256);

  // Crisp dashed warm amber arc ring marking peak inhale boundary
  g.strokeStyle = 'rgba(255, 214, 134, 0.58)';
  g.lineWidth = 2.8;
  g.setLineDash([12, 10]);
  g.beginPath();
  g.arc(128, 36, 182, 0.16 * Math.PI, 0.84 * Math.PI);
  g.stroke();

  g.globalCompositeOperation = 'destination-in';
  const hMask = g.createLinearGradient(0, 0, 256, 0);
  hMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  hMask.addColorStop(0.14, 'rgba(255,255,255,1)');
  hMask.addColorStop(0.86, 'rgba(255,255,255,1)');
  hMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = hMask;
  g.fillRect(0, 0, 256, 256);

  const vMask = g.createLinearGradient(0, 0, 0, 256);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.14, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.90, 'rgba(255,255,255,1)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = vMask;
  g.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function bossFrontierRibbonTexture() {
  let s = 5953;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 64);

  // Neutral-white luminance ribbon so material.color cleanly tints cool cyan (safe circle) OR warm amber (Boss frontier)
  const band = g.createLinearGradient(0, 0, 0, 64);
  band.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  band.addColorStop(0.24, 'rgba(235, 240, 240, 0.42)');
  band.addColorStop(0.50, 'rgba(255, 255, 255, 0.78)');
  band.addColorStop(0.76, 'rgba(235, 240, 240, 0.36)');
  band.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  g.fillStyle = band;
  g.fillRect(0, 0, 256, 64);

  // Organic mycelium seepage mottling
  for (let i = 0; i < 42; i++) {
    const px = 14 + r() * 228;
    const py = 16 + r() * 32;
    const rad = 6 + r() * 14;
    const puff = g.createRadialGradient(px, py, 0, px, py, rad);
    puff.addColorStop(0.0, `rgba(255, 255, 255, ${(0.18 + r() * 0.20).toFixed(3)})`);
    puff.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    g.fillStyle = puff;
    g.beginPath();
    g.arc(px, py, rad, 0, Math.PI * 2);
    g.fill();
  }

  // Feather all four edges cleanly into the damp ground
  g.globalCompositeOperation = 'destination-in';
  const hMask = g.createLinearGradient(0, 0, 256, 0);
  hMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  hMask.addColorStop(0.12, 'rgba(255,255,255,1)');
  hMask.addColorStop(0.88, 'rgba(255,255,255,1)');
  hMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = hMask;
  g.fillRect(0, 0, 256, 64);

  const vMask = g.createLinearGradient(0, 0, 0, 64);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.22, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.76, 'rgba(255,255,255,1)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = vMask;
  g.fillRect(0, 0, 256, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function steleTextTexture(title, lines, accent = '#7decd8') {
  let s = 7411;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 640;
  const g = c.getContext('2d');
  // Weathered dark slate surface
  g.fillStyle = '#1b2628';
  g.fillRect(0, 0, 512, 640);
  for (let i = 0; i < 1200; i++) {
    const v = 24 + Math.floor(r() * 28);
    g.fillStyle = `rgba(${v},${v + 10},${v + 12},0.35)`;
    g.fillRect(r() * 512, r() * 640, 2 + r() * 6, 2 + r() * 5);
  }
  // Carved double border
  g.strokeStyle = accent;
  g.globalAlpha = 0.55;
  g.lineWidth = 4;
  g.strokeRect(20, 20, 472, 600);
  g.lineWidth = 1.5;
  g.strokeRect(32, 32, 448, 576);
  g.globalAlpha = 1.0;

  // Title header
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = accent;
  g.font = '700 38px "Noto Sans TC", "PingFang TC", sans-serif';
  g.fillText(title, 256, 118);

  // Engraved divider
  g.strokeStyle = accent;
  g.globalAlpha = 0.42;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(86, 168);
  g.lineTo(426, 168);
  g.stroke();
  g.globalAlpha = 1.0;

  // Poem / inscription lines
  g.fillStyle = '#e8f5f0';
  g.font = '500 32px "Noto Sans TC", "PingFang TC", serif';
  const startY = lines.length <= 3 ? 280 : 250;
  const lineGap = lines.length <= 3 ? 86 : 74;
  for (let i = 0; i < lines.length; i++) {
    g.fillText(lines[i], 256, startY + i * lineGap);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function membraneDoorTexture() {
  let s = 7523;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);

  // Translucent bioluminescent mycelium film gradient (warm amber-cyan core)
  const bg = g.createRadialGradient(128, 128, 12, 128, 128, 146);
  bg.addColorStop(0.0, 'rgba(130, 232, 206, 0.56)');
  bg.addColorStop(0.45, 'rgba(66, 186, 168, 0.44)');
  bg.addColorStop(0.82, 'rgba(42, 118, 116, 0.34)');
  bg.addColorStop(1.0, 'rgba(26, 68, 72, 0.20)');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);

  // Organic translucent membrane cells
  for (let i = 0; i < 42; i++) {
    const px = r() * 256, py = r() * 256, rad = 8 + r() * 24;
    const gr = g.createRadialGradient(px, py, 1, px, py, rad);
    gr.addColorStop(0, r() < 0.35 ? 'rgba(245, 190, 108, 0.30)' : 'rgba(116, 246, 222, 0.26)');
    gr.addColorStop(1, 'rgba(32, 110, 108, 0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(px, py, rad, 0, Math.PI * 2);
    g.fill();
  }

  // Fibrous interwoven mycelium veins
  g.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    let x = r() * 256, y = r() * 256;
    g.strokeStyle = i % 4 === 0 ? 'rgba(246, 198, 116, 0.46)' : 'rgba(148, 252, 232, 0.42)';
    g.lineWidth = 1.2 + r() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (r() - 0.5) * 44;
      y += (r() - 0.5) * 44;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function lightShaftTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(255, 244, 210, 0.0)');
  grad.addColorStop(0.14, 'rgba(255, 240, 198, 0.55)');
  grad.addColorStop(0.62, 'rgba(252, 232, 180, 0.26)');
  grad.addColorStop(1.0, 'rgba(245, 222, 165, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function startLabyrinth() {
  const $ = (id) => document.getElementById(id);
  const canvas = $('world');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SPEC.zones.maze.fogColor);
  scene.fog = new THREE.FogExp2(SPEC.zones.maze.fogColor, SPEC.zones.maze.fogDensity);

  const computeFov = (aspect) => (aspect >= 1 ? 68 : clamp(68 + (1 - aspect) * 22, 68, 80));
  const camera = new THREE.PerspectiveCamera(68, 1, 0.25, 6500);
  camera.rotation.order = 'YXZ';

  let lastViewW = 0;
  let lastViewH = 0;
  let lastViewDpr = 0;

  function syncViewport(force = false) {
    const rect = canvas.getBoundingClientRect();
    const vv = window.visualViewport;
    const w = Math.max(1, Math.round(rect.width || vv?.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || vv?.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    if (!force && w === lastViewW && h === lastViewH && dpr === lastViewDpr) return;
    lastViewW = w;
    lastViewH = h;
    lastViewDpr = dpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    camera.fov = computeFov(aspect);
    camera.updateProjectionMatrix();
  }
  syncViewport(true);

  // Underground cavern baseline lighting (matches overworld cavern baseline so maze & Boss look identical)
  const hemiLight = new THREE.HemisphereLight(0x2a6a72, 0x16333a, 1.0);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0x458b94, 0.40);
  dirLight.position.set(545, 95, -95);
  scene.add(dirLight);
  scene.add(dirLight.target);

  // Shared JST Tower Clock (for HUD display)
  const skyClock = new AincradClock();

  // ─── Colliders Registry ───────────────────────────────────────────────────
  const boxColliders = [];
  const circleColliders = [];
  const addBoxCollider = (cx, cz, sx, sz) => {
    boxColliders.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2 });
  };
  const addCircleCollider = (x, z, r) => circleColliders.push({ x, z, r });

  // ─── Shared Materials & Geometry Primitives ──────────────────────────────
  const limeWallTex = limeWallTexture();
  const limeWallMat = new THREE.MeshStandardMaterial({
    map: limeWallTex,
    emissive: 0xfff8ec,
    emissiveMap: limeWallTex,
    emissiveIntensity: 0.22,
    roughness: 0.86,
    metalness: 0.03,
  });
  const limeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xcbc5b6,
    emissive: 0xe6e0d0,
    emissiveIntensity: 0.18,
    roughness: 0.78,
  });
  const gateTrimMat = new THREE.MeshStandardMaterial({
    color: 0xb8b3a6,
    emissive: 0x9c988d,
    emissiveIntensity: 0.04,
    roughness: 0.80,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb38e52, metalness: 0.78, roughness: 0.34 });
  const ruinGroundTex = dampRuinGroundTexture();
  const ruinWallMat = new THREE.MeshStandardMaterial({ map: ruinStoneTexture(), roughness: 0.92, metalness: 0.05 });

  const flagstoneTex = flagstoneTexture([1, 1]);
  const flagstoneMat = new THREE.MeshStandardMaterial({
    map: flagstoneTex,
    emissive: 0x2e4a4c,
    emissiveMap: flagstoneTex,
    emissiveIntensity: 0.42,
    roughness: 0.74,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const matPatchTex = myceliumGlowPatchTexture();
  const matPalette = [0x2cead0, 0x24d6c4, 0x3ec8e8, 0x32dfae, 0x38d0d8];
  const glowMats = [];
  const bioLights = [];

  const { stemGeo, capGeo, gillGeo, gillMat, addMushroom } = buildMushroomKit();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0xaad4cc, roughness: 0.75, emissive: 0x0f3b38, emissiveIntensity: 0.45 });
  const glowingCapMats = [
    new THREE.MeshStandardMaterial({ color: 0x3ef5d8, emissive: 0x20d4be, emissiveIntensity: 1.55, roughness: 0.45 }),
    new THREE.MeshStandardMaterial({ color: 0x56dcff, emissive: 0x1ea8d8, emissiveIntensity: 1.45, roughness: 0.45 }),
    new THREE.MeshStandardMaterial({ color: 0x76f0a8, emissive: 0x25c47c, emissiveIntensity: 1.4, roughness: 0.45 }),
  ];

  const sporeMat = new THREE.PointsMaterial({
    map: softRadialTexture('rgba(165, 255, 240, 0.96)', 'rgba(55, 215, 200, 0)'),
    color: 0x9ef9ee,
    size: 0.26,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
  });

  // ── Independent Maze Entry Chamber at (500, -60), 16×16 stone room (y = 0) ──
  const mazeCx = SPEC.maze.centerX;
  const mazeCz = SPEC.maze.centerZ;
  const mazeHW = SPEC.maze.halfW; // 8 m
  const mazeHD = SPEC.maze.halfD; // 8 m
  const mazeH = 7.4;

  const mazeGroup = new THREE.Group();
  mazeGroup.position.set(mazeCx, 0, mazeCz);

  const mazeFloorMat = new THREE.MeshStandardMaterial({
    map: ruinGroundTex,
    color: 0x6f8486,
    emissive: 0x355c5a,
    emissiveMap: ruinGroundTex,
    emissiveIntensity: 0.42,
    roughness: 0.78,
    metalness: 0.06,
  });
  const mazeFloor = new THREE.Mesh(new THREE.PlaneGeometry(mazeHW * 2 + 2.4, mazeHD * 2 + 2.4, 8, 8), mazeFloorMat);
  mazeFloor.rotation.x = -Math.PI / 2;
  mazeFloor.position.y = 0.0;
  mazeGroup.add(mazeFloor);

  // Damp ancient stone pavers leading from south return teleport circle toward north open archway
  for (let lz = 6.2, i = 0; lz >= -6.6; lz -= 2.4, i++) {
    const paver = new THREE.Mesh(new THREE.BoxGeometry(3.2 + (rand() - 0.5) * 0.5, 0.08, 1.9), flagstoneMat);
    paver.position.set((rand() - 0.5) * 0.25, (i % 4) * 0.003, lz);
    paver.rotation.y = (rand() - 0.5) * 0.08;
    mazeGroup.add(paver);
  }

  // Four chamber stone walls (west, east, south, and north with recessed sealed passage opening for Relay 2)
  const wallT = 1.6;
  const westMazeWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, mazeH, mazeHD * 2 + wallT * 2), ruinWallMat);
  westMazeWall.position.set(-(mazeHW + wallT * 0.5), mazeH * 0.5, 0);
  mazeGroup.add(westMazeWall);
  addBoxCollider(mazeCx - (mazeHW + wallT * 0.5), mazeCz, wallT, mazeHD * 2 + wallT * 2);

  const eastMazeWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, mazeH, mazeHD * 2 + wallT * 2), ruinWallMat);
  eastMazeWall.position.set(mazeHW + wallT * 0.5, mazeH * 0.5, 0);
  mazeGroup.add(eastMazeWall);
  addBoxCollider(mazeCx + (mazeHW + wallT * 0.5), mazeCz, wallT, mazeHD * 2 + wallT * 2);

  const southMazeWall = new THREE.Mesh(new THREE.BoxGeometry(mazeHW * 2 + wallT * 2, mazeH, wallT), ruinWallMat);
  southMazeWall.position.set(0, mazeH * 0.5, mazeHD + wallT * 0.5);
  mazeGroup.add(southMazeWall);
  addBoxCollider(mazeCx, mazeCz + (mazeHD + wallT * 0.5), mazeHW * 2 + wallT * 2, wallT);

  // North wall: two flanking sections + upper lintel framing a 6.0m wide open passage into the Maze body
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(6.6, mazeH, 1.5), ruinWallMat);
    wing.position.set(side * 6.3, mazeH * 0.5, -(mazeHD + 0.75));
    mazeGroup.add(wing);
    addBoxCollider(mazeCx + side * 6.3, mazeCz - (mazeHD + 0.75), 6.6, 1.5);

    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.9, 1.55), gateTrimMat);
    jamb.position.set(side * 3.05, 2.45, -(mazeHD + 0.75));
    mazeGroup.add(jamb);
  }
  const northLintel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.55, 1.75), ruinWallMat);
  northLintel.position.set(0, 6.12, -(mazeHD + 0.75));
  mazeGroup.add(northLintel);
  const archKeystone = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.48, 1.85), gateTrimMat);
  archKeystone.position.set(0, 4.86, -(mazeHD + 0.75));
  mazeGroup.add(archKeystone);

  // Four interior stone corner pilasters
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.84, mazeH, 8), ruinWallMat);
      pil.position.set(sx * (mazeHW - 0.8), mazeH * 0.5, sz * (mazeHD - 0.8));
      mazeGroup.add(pil);
      addCircleCollider(mazeCx + sx * (mazeHW - 0.8), mazeCz + sz * (mazeHD - 0.8), 0.85);
    }
  }

  // Rough cavern rock ceiling + structural stone ribs sealing the chamber completely from sky
  const mazeCeilMat = new THREE.MeshStandardMaterial({
    map: cavernRockTexture([4, 4]),
    color: 0x162428,
    emissive: 0x071418,
    emissiveIntensity: 0.42,
    roughness: 0.96,
    side: THREE.DoubleSide,
  });
  const mazeCeiling = new THREE.Mesh(new THREE.PlaneGeometry(mazeHW * 2 + 3.2, mazeHD * 2 + 3.2, 6, 6), mazeCeilMat);
  mazeCeiling.rotation.x = Math.PI / 2;
  mazeCeiling.position.y = mazeH - 0.1;
  mazeGroup.add(mazeCeiling);

  for (const rz of [-4.2, 0, 4.2]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(mazeHW * 2 + 0.6, 0.9, 1.1), mazeCeilMat);
    beam.position.set(0, mazeH - 0.55, rz);
    mazeGroup.add(beam);
  }
  // Low hanging rock outcrops along upper ceiling edges
  for (const [rx, rz, rw, rh, rd] of [
    [-5.8, -4.8, 3.2, 1.2, 2.8], [5.6, -3.5, 3.0, 1.1, 3.2],
    [-5.4, 3.8, 2.8, 1.0, 2.6], [5.8, 4.4, 3.1, 1.3, 2.5],
  ]) {
    const rockRib = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), mazeCeilMat);
    rockRib.position.set(rx, mazeH - rh * 0.45, rz);
    rockRib.rotation.y = (rx + rz) * 0.08;
    mazeGroup.add(rockRib);
  }

  // Bioluminescent moss patches & small mushroom clusters inside the Maze chamber
  const mazeMossSpecs = [
    [-5.2, -4.5, 2.1], [5.0, -5.0, 2.3], [-5.4, 2.8, 1.9],
    [5.2, 2.2, 2.0], [-2.8, -6.2, 1.6], [2.8, -6.0, 1.7],
    [-2.8, 4.6, 1.7], [2.8, 4.4, 1.6],
  ];
  for (let i = 0; i < mazeMossSpecs.length; i++) {
    const [mx, mz, mr] = mazeMossSpecs[i];
    const m = new THREE.MeshBasicMaterial({
      map: matPatchTex,
      color: matPalette[i % matPalette.length],
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(mr * 2, mr * 2), m);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = i * 1.1;
    patch.position.set(mx, 0.022, mz);
    mazeGroup.add(patch);
    glowMats.push({ mat: m, base: m.opacity, phase: i * 1.3 });
  }
  for (const [mx, mz, sc] of [
    [-6.6, -2.2, 0.65], [-6.4, 1.8, 0.55], [6.5, -1.6, 0.70], [6.6, 2.4, 0.58],
    [-3.6, -6.9, 0.52], [3.8, -6.8, 0.56],
  ]) {
    const mg = new THREE.Group();
    mg.position.set(mx, 0, mz);
    mg.rotation.y = rand() * Math.PI * 2;
    addMushroom(mg, {
      stemMat,
      capMat: glowingCapMats[Math.abs(Math.round(mx + mz)) % glowingCapMats.length],
      h: sc * 0.9,
      scale: sc,
      withRing: sc >= 0.5,
    });
    mazeGroup.add(mg);
  }

  // Moody local bioluminescent PointLights inside the Maze chamber
  for (const [lx, ly, lz, col, baseInt, dist] of [
    [0, 3.6, 4.5, 0x4ad6e0, 3.78, 18.125],
    [-4.5, 3.0, -1.5, 0x2cead0, 3.24, 16.875],
    [4.2, 3.0, -4.8, 0x36e6c4, 3.51, 17.5],
  ]) {
    const pt = new THREE.PointLight(col, baseInt, dist, 1.35);
    pt.position.set(lx, ly, lz);
    mazeGroup.add(pt);
    bioLights.push({ light: pt, base: baseInt, phase: rand() * Math.PI * 2 });
  }

  // Maze-side Return Teleport Circle at south side of entry chamber (world (500.0, -53.2))
  const mzTpX = SPEC.teleportCircle.maze.x;
  const mzTpZ = SPEC.teleportCircle.maze.z;
  const tpCircleTex = teleportCircleTexture();
  const tpPillarTex = teleportPillarTexture();
  const tpParticleTex = softRadialTexture(
    'rgba(182, 248, 255, 0.96)',
    'rgba(48, 178, 255, 0)',
    0.42,
    'rgba(96, 218, 255, 0.56)'
  );
  const returnTeleportCircle = buildTeleportCircle({
    x: mzTpX,
    z: mzTpZ,
    stoneMat: ruinWallMat,
    circleTex: tpCircleTex,
    pillarTex: tpPillarTex,
    particleTex: tpParticleTex,
    isReturn: true,
  });
  scene.add(mazeGroup);
  scene.add(returnTeleportCircle.group);

  // Dense floating spore motes across the Maze entry chamber, labyrinth corridors & Boss Room
  const mazeSporeCount = 540;
  const mazeSporeBossStart = 430;
  const mazeSporeGeo = new THREE.BufferGeometry();
  const mazeSporePos = new Float32Array(mazeSporeCount * 3);
  const mazeSporePhase = new Float32Array(mazeSporeCount);
  for (let i = 0; i < mazeSporeCount; i++) {
    if (i < 90) {
      mazeSporePos[i * 3] = mazeCx + (rand() - 0.5) * 14.8;
      mazeSporePos[i * 3 + 1] = 0.35 + rand() * 6.0;
      mazeSporePos[i * 3 + 2] = mazeCz + (rand() - 0.5) * 14.8;
    } else if (i < mazeSporeBossStart) {
      mazeSporePos[i * 3] = 474.5 + rand() * 51.0;
      mazeSporePos[i * 3 + 1] = 0.35 + rand() * 5.2;
      mazeSporePos[i * 3 + 2] = -70.0 - rand() * 124.0;
    } else {
      mazeSporePos[i * 3] = SPEC.bossRoom.minX + 1.0 + rand() * (SPEC.bossRoom.maxX - SPEC.bossRoom.minX - 2.0);
      mazeSporePos[i * 3 + 1] = 0.45 + rand() * 9.5;
      mazeSporePos[i * 3 + 2] = SPEC.bossRoom.maxZ - 1.0 - rand() * (SPEC.bossRoom.maxZ - SPEC.bossRoom.minZ - 2.0);
    }
    mazeSporePhase[i] = rand() * Math.PI * 2;
  }
  mazeSporeGeo.setAttribute('position', new THREE.BufferAttribute(mazeSporePos, 3));
  const mazeSpores = new THREE.Points(mazeSporeGeo, sporeMat);
  scene.add(mazeSpores);

  // Shared mycelium wall & frontier ribbon textures reused by Maze, Boss Room & overworld Boss
  const myceliaWallTex = myceliaWallTexture();
  const frontierTex = bossFrontierRibbonTexture();

  // ─── 3d. Handcrafted Maze Body (x 470..530, z -70..-190), Landmarks & Exploration ──
  const mazeBodyGroup = new THREE.Group();
  scene.add(mazeBodyGroup);

  const MG = SPEC.mazeGrid;
  const mazeCellX = (c) => MG.originX + c * MG.pitch;
  const mazeCellZ = (r) => MG.originZ - r * MG.pitch;

  const mazeStoneWallMat = new THREE.MeshStandardMaterial({
    map: ruinWallMat.map,
    emissive: 0x16282b,
    emissiveMap: ruinWallMat.map,
    emissiveIntensity: 0.30,
    roughness: 0.90,
    metalness: 0.05,
  });
  const mazeMyceliaWallMat = new THREE.MeshStandardMaterial({
    map: myceliaWallTex,
    color: 0x7ba49e,
    emissive: 0x1f5650,
    emissiveMap: myceliaWallTex,
    emissiveIntensity: 0.42,
    roughness: 0.80,
    metalness: 0.04,
  });

  // Handcrafted 7×16 spanning-tree labyrinth: 1 unique main path (32 cells) + 11 junctions + 11 dead ends
  const MAZE_EDGES = [
    // Main path (32 cells, 31 edges):
    // Cyan:   (3,0) -> (3,1) -> (1,1) -> (1,3)
    [3, 0, 3, 1], [3, 1, 2, 1], [2, 1, 1, 1], [1, 1, 1, 2], [1, 2, 1, 3],
    // Blue:   (1,3) -> (4,3) -> (4,6)
    [1, 3, 2, 3], [2, 3, 3, 3], [3, 3, 4, 3], [4, 3, 4, 4], [4, 4, 4, 5], [4, 5, 4, 6],
    // Violet: (4,6) -> (1,6) -> (1,9)
    [4, 6, 3, 6], [3, 6, 2, 6], [2, 6, 1, 6], [1, 6, 1, 7], [1, 7, 1, 8], [1, 8, 1, 9],
    // Rose:   (1,9) -> (5,9) -> (5,12)
    [1, 9, 2, 9], [2, 9, 3, 9], [3, 9, 4, 9], [4, 9, 5, 9], [5, 9, 5, 10], [5, 10, 5, 11], [5, 11, 5, 12],
    // Amber:  (5,12) -> (2,12) -> (2,14) -> (3,14) -> (3,15)
    [5, 12, 4, 12], [4, 12, 3, 12], [3, 12, 2, 12], [2, 12, 2, 13], [2, 13, 2, 14], [2, 14, 3, 14], [3, 14, 3, 15],

    // Branch 1 (East from (3,1) -> Dead End D1 (5,0) & D2 (6,2))
    [3, 1, 4, 1], [4, 1, 5, 1], [5, 1, 5, 0], [5, 1, 5, 2], [5, 2, 6, 2],
    // Branch 2 (West from (1,3) -> Dead End D3 (0,1))
    [1, 3, 0, 3], [0, 3, 0, 2], [0, 2, 0, 1],
    // Branch 3 (East from (4,5) -> Dead End D4 (6,4) & D5 (6,7))
    [4, 5, 5, 5], [5, 5, 6, 5], [6, 5, 6, 4], [6, 5, 6, 6], [6, 6, 6, 7],
    // Branch 4 (West from (1,6) -> Dead End D6 (0,8))
    [1, 6, 0, 6], [0, 6, 0, 7], [0, 7, 0, 8],
    // Branch 5 (North from (4,6) -> Dead End D7 (3,7))
    [4, 6, 4, 7], [4, 7, 3, 7],
    // Branch 6 (North from (1,9) -> Dead End D8 (0,11))
    [1, 9, 1, 10], [1, 10, 0, 10], [0, 10, 0, 11],
    // Branch 7 (East from (5,11) -> Dead End D9 (6,9) & D10 (6,13))
    [5, 11, 6, 11], [6, 11, 6, 10], [6, 10, 6, 9], [6, 11, 6, 12], [6, 12, 6, 13],
    // Branch 8 (West from (2,14) -> Dead End D11 (0,14))
    [2, 14, 1, 14], [1, 14, 0, 14],
  ];

  const carvedCellMap = new Map();
  const openEdgeSet = new Set();
  const edgeKey = (c1, r1, c2, r2) => (
    c1 < c2 || (c1 === c2 && r1 < r2)
      ? `${c1},${r1}|${c2},${r2}`
      : `${c2},${r2}|${c1},${r1}`
  );
  for (const [c1, r1, c2, r2] of MAZE_EDGES) {
    carvedCellMap.set(`${c1},${r1}`, [c1, r1]);
    carvedCellMap.set(`${c2},${r2}`, [c2, r2]);
    openEdgeSet.add(edgeKey(c1, r1, c2, r2));
  }

  // Continuous damp floor & rough cavern rock ceiling covering entire extended 7×16 maze footprint
  const mazeSpanZ = MG.rows * MG.pitch + 10.0; // 130m (z -68.0..-198.0)
  const mazeCenterZ = -68.0 - mazeSpanZ * 0.5; // -133.0
  const mazeFloorGeo = new THREE.PlaneGeometry(62, mazeSpanZ, 12, 24);
  const mazeFloorUv = mazeFloorGeo.attributes.uv;
  if (mazeFloorUv) {
    for (let i = 0; i < mazeFloorUv.count; i++) {
      mazeFloorUv.setY(i, mazeFloorUv.getY(i) * (mazeSpanZ / 84));
    }
  }
  const mazeCorridorFloor = new THREE.Mesh(mazeFloorGeo, mazeFloorMat);
  mazeCorridorFloor.rotation.x = -Math.PI / 2;
  mazeCorridorFloor.position.set(500, 0.0, mazeCenterZ);
  mazeBodyGroup.add(mazeCorridorFloor);

  const mazeCeilGeo = new THREE.PlaneGeometry(62, mazeSpanZ, 10, 22);
  const mazeCeilUv = mazeCeilGeo.attributes.uv;
  if (mazeCeilUv) {
    for (let i = 0; i < mazeCeilUv.count; i++) {
      mazeCeilUv.setY(i, mazeCeilUv.getY(i) * (mazeSpanZ / 84));
    }
  }
  const mazeCorridorCeil = new THREE.Mesh(mazeCeilGeo, mazeCeilMat);
  mazeCorridorCeil.rotation.x = Math.PI / 2;
  mazeCorridorCeil.position.set(500, MG.wallH, mazeCenterZ);
  mazeBodyGroup.add(mazeCorridorCeil);

  // Shared geometries across maze cells, walls, ribs & pillars to hold draw/memory budget
  const mazePaverGeo = new THREE.BoxGeometry(3.8, 0.08, 3.8);
  const mazeRibGeo = new THREE.BoxGeometry(MG.corrW + 0.4, 0.72, 0.88);
  const mazeLinkHGeo = new THREE.BoxGeometry(3.5, 0.08, 2.8);
  const mazeLinkVGeo = new THREE.BoxGeometry(2.8, 0.08, 3.5);
  const mazeHWallGeo = new THREE.BoxGeometry(MG.corrW, MG.wallH, MG.wallT);
  const mazeVWallGeo = new THREE.BoxGeometry(MG.wallT, MG.wallH, MG.corrW);
  const mazePillarGeo = new THREE.BoxGeometry(MG.wallT, MG.wallH, MG.wallT);

  // Stone flagstones along every carved cell and passage + overhead cavern rock ribs
  for (const [c, r] of carvedCellMap.values()) {
    const cx = mazeCellX(c);
    const cz = mazeCellZ(r);
    const paver = new THREE.Mesh(mazePaverGeo, flagstoneMat);
    paver.position.set(cx, 0.005 + ((c + r * 7) % 4) * 0.003, cz);
    paver.rotation.y = (((c * 7 + r * 13) % 5) - 2) * 0.03;
    mazeBodyGroup.add(paver);

    // Subtle overhead stone rib across alternating cells for underground depth
    if ((c + r) % 2 === 0) {
      const rib = new THREE.Mesh(mazeRibGeo, mazeCeilMat);
      rib.position.set(cx, MG.wallH - 0.36, cz);
      mazeBodyGroup.add(rib);
    }
  }
  for (const [c1, r1, c2, r2] of MAZE_EDGES) {
    const mx = (mazeCellX(c1) + mazeCellX(c2)) * 0.5;
    const mz = (mazeCellZ(r1) + mazeCellZ(r2)) * 0.5;
    const horiz = r1 === r2;
    const linkSlab = new THREE.Mesh(horiz ? mazeLinkHGeo : mazeLinkVGeo, flagstoneMat);
    linkSlab.position.set(mx, 0.005 + ((c1 + r1 * 7 + 2) % 4) * 0.003, mz);
    mazeBodyGroup.add(linkSlab);
  }
  // Entry transition paver from chamber (500, -68) to cell (3, 0) (500, -72.5)
  const entryLinkPaver = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 3.6), flagstoneMat);
  entryLinkPaver.position.set(500, 0.011, -69.5);
  mazeBodyGroup.add(entryLinkPaver);

  // Deduplicated wall segments (6.0m visual length + 1.5m corner pillars -> zero Z-fighting)
  // Colliders span full pitch (7.5m) into corner blocks -> zero corner leaks, never intrudes into corridors.
  const hWalls = new Map(); // key `${c},${rowLine}` where rowLine in 0..rows (0 = south of r=0, rows = north of r=rows-1)
  const vWalls = new Map(); // key `${colLine},${r}` where colLine in 0..cols (0 = west of c=0, cols = east of c=cols-1)
  const activeCorners = new Set();

  const addHWall = (c, rowLine) => {
    // Keep south entrance at (3,0) and north Boss exit at (3, rows-1) open
    if (c === 3 && rowLine === 0) return;
    if (c === 3 && rowLine === MG.rows) return;
    const key = `${c},${rowLine}`;
    if (hWalls.has(key)) return;
    hWalls.set(key, [c, rowLine]);
    activeCorners.add(`${c},${rowLine}`);
    activeCorners.add(`${c + 1},${rowLine}`);
  };
  const addVWall = (colLine, r) => {
    const key = `${colLine},${r}`;
    if (vWalls.has(key)) return;
    vWalls.set(key, [colLine, r]);
    activeCorners.add(`${colLine},${r}`);
    activeCorners.add(`${colLine},${r + 1}`);
  };

  for (const [c, r] of carvedCellMap.values()) {
    if (!openEdgeSet.has(edgeKey(c, r, c, r - 1))) addHWall(c, r);
    if (!openEdgeSet.has(edgeKey(c, r, c, r + 1))) addHWall(c, r + 1);
    if (!openEdgeSet.has(edgeKey(c, r, c - 1, r))) addVWall(c, r);
    if (!openEdgeSet.has(edgeKey(c, r, c + 1, r))) addVWall(c + 1, r);
  }

  // Deterministic mix of Ruin Stone Wall + Mycelium Wall (mycelium grows denser deeper north)
  const pickMazeWallMat = (a, b, orient) => {
    const h = (a * 37 + b * 17 + orient * 11) % 10;
    const myceliaThreshold = b >= 11 ? 6 : b >= 5 ? 4 : 3;
    return h < myceliaThreshold ? mazeMyceliaWallMat : mazeStoneWallMat;
  };

  for (const [c, rowLine] of hWalls.values()) {
    const wx = mazeCellX(c);
    const wz = (MG.originZ + MG.pitch * 0.5) - rowLine * MG.pitch; // rowLine 0 -> -68.75, rowLine 16 -> -188.75
    const wall = new THREE.Mesh(mazeHWallGeo, pickMazeWallMat(c, rowLine, 1));
    wall.position.set(wx, MG.wallH * 0.5, wz);
    mazeBodyGroup.add(wall);
    addBoxCollider(wx, wz, MG.pitch, MG.wallT);
  }
  for (const [colLine, r] of vWalls.values()) {
    const wx = (MG.originX - MG.pitch * 0.5) + colLine * MG.pitch; // colLine 0 -> 473.75, colLine 7 -> 526.25
    const wz = mazeCellZ(r);
    const wall = new THREE.Mesh(mazeVWallGeo, pickMazeWallMat(colLine, r, 2));
    wall.position.set(wx, MG.wallH * 0.5, wz);
    mazeBodyGroup.add(wall);
    addBoxCollider(wx, wz, MG.wallT, MG.pitch);
  }
  for (const key of activeCorners) {
    const [vc, vr] = key.split(',').map(Number);
    const wx = (MG.originX - MG.pitch * 0.5) + vc * MG.pitch;
    const wz = (MG.originZ + MG.pitch * 0.5) - vr * MG.pitch;
    const pillar = new THREE.Mesh(mazePillarGeo, pickMazeWallMat(vc, vr, 3));
    pillar.position.set(wx, MG.wallH * 0.5, wz);
    mazeBodyGroup.add(pillar);
  }

  // ── Two Engraved Stone Stelae (Entry Chamber + Mid-Main-Path) ───────────
  function buildMazeStele(x, z, ry, title, lines, accentHex = '#7decd8') {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.34, 0.85), gateTrimMat);
    plinth.position.y = 0.17;
    g.add(plinth);

    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.86, 2.55, 0.42), mazeStoneWallMat);
    slab.position.y = 1.60;
    g.add(slab);

    const tex = steleTextTexture(title, lines, accentHex);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.70, 2.22), faceMat);
    front.position.set(0, 1.64, 0.22);
    g.add(front);

    // Soft glowing moss puddle at stele base so text reads clearly in dense spore fog
    const baseGlowMat = new THREE.MeshBasicMaterial({
      map: matPatchTex,
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const baseGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), baseGlowMat);
    baseGlow.rotation.x = -Math.PI / 2;
    baseGlow.position.set(0, 0.025, 0.45);
    g.add(baseGlow);
    glowMats.push({ mat: baseGlowMat, base: 0.42, phase: x * 0.1 });

    scene.add(g);
  }

  // Stele #1: Entry Chamber northwest of open archway (clear of central walkway)
  buildMazeStele(
    495.2,
    -64.8,
    0.46,
    '迷宮區・菌母巢道',
    ['濃霧深處無圖可循', '五色菌光冷暖為引', '青藍入紫，緋轉琥珀', '循暖光而行，勿貪冷白'],
    '#66ebd4'
  );
  addCircleCollider(495.2, -64.8, 0.88);

  // Stele #2: Mid-Main-Path (cell (3,6) flush against north wall, facing south)
  buildMazeStele(
    500.0,
    -119.7,
    0.0,
    '巢道石碑・五光詩',
    ['青起幽藍轉深紫', '緋紅漸暖琥珀門', '冷白盡頭皆斷脈', '循暖而行，終見菌母'],
    '#c49cff'
  );
  addBoxCollider(500.0, -119.85, 2.2, 0.72);

  // ── Directional Color Landmarks (青→藍→紫→緋→琥珀) & Cold-White Dead-End Clusters ──
  const landmarkCapMats = [];
  const landmarkHaloTex = softRadialTexture(
    'rgba(255, 255, 255, 0.88)',
    'rgba(255, 255, 255, 0)',
    0.40,
    'rgba(255, 255, 255, 0.34)'
  );
  function makeLandmarkCapMat(colorHex, emissiveHex, baseIntensity = 1.65) {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: emissiveHex,
      emissiveIntensity: baseIntensity,
      roughness: 0.42,
    });
    landmarkCapMats.push({ mat, base: baseIntensity, phase: landmarkCapMats.length * 1.15 });
    return mat;
  }

  const LM_MATS = {
    cyan: makeLandmarkCapMat(0x4cf7de, 0x1fd8be, 1.75),
    blue: makeLandmarkCapMat(0x66b8ff, 0x2b84f0, 1.75),
    violet: makeLandmarkCapMat(0xc882ff, 0x9040ec, 1.78),
    rose: makeLandmarkCapMat(0xff789a, 0xe83d6a, 1.80),
    amber: makeLandmarkCapMat(0xffbd59, 0xe8861e, 1.85),
    coldWhite: makeLandmarkCapMat(0xe4f3ff, 0xa8c8dc, 1.15),
  };

  // Shared floor-patch geometry & per-tier patch/halo materials across maze clusters
  const mazeClusterPatchGeo = new THREE.PlaneGeometry(1, 1);
  const LM_COL_HEX = {
    cyan: 0x2cead0,
    blue: 0x4ca8ff,
    violet: 0xb86bff,
    rose: 0xff5682,
    amber: 0xf5a83c,
    coldWhite: 0xd0e6f5,
  };
  const LM_PATCH_MATS = {};
  const LM_HALO_MATS = {};
  for (const [tier, colHex] of Object.entries(LM_COL_HEX)) {
    const isDeadEnd = tier === 'coldWhite';
    const pMat = new THREE.MeshBasicMaterial({
      map: matPatchTex,
      color: colHex,
      transparent: true,
      opacity: isDeadEnd ? 0.28 : 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    LM_PATCH_MATS[tier] = pMat;
    glowMats.push({ mat: pMat, base: pMat.opacity, phase: Object.keys(LM_PATCH_MATS).length * 0.9 });

    LM_HALO_MATS[tier] = new THREE.SpriteMaterial({
      map: landmarkHaloTex,
      color: colHex,
      transparent: true,
      opacity: isDeadEnd ? 0.24 : 0.44,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  function buildMazeCluster(x, z, tier, scale = 1.0, withLight = false) {
    const capMat = LM_MATS[tier];
    const colHex = LM_COL_HEX[tier];
    const isDeadEnd = tier === 'coldWhite';
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const count = isDeadEnd ? 4 : 6;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + (x + z) * 0.13;
      const d = k === 0 ? 0.08 : (0.35 + (k % 3) * 0.24) * scale;
      const sc = (k === 0 ? 0.85 : 0.38 + ((k * 3) % 4) * 0.14) * scale;
      const h = (0.68 + (k % 3) * 0.34) * sc;
      const m = new THREE.Group();
      m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      m.rotation.z = Math.cos(a) * 0.14;
      m.rotation.x = Math.sin(a) * 0.14;
      addMushroom(m, {
        stemMat,
        capMat,
        h,
        scale: sc,
        withRing: sc >= 0.5,
      });
      g.add(m);
    }

    // Soft colored floor glow patch (shared geometry + per-tier material)
    const pRad = (isDeadEnd ? 1.55 : 2.55) * scale;
    const patch = new THREE.Mesh(mazeClusterPatchGeo, LM_PATCH_MATS[tier]);
    patch.rotation.x = -Math.PI / 2;
    patch.position.y = 0.026;
    patch.scale.set(pRad * 2, pRad * 2, 1);
    g.add(patch);

    // Soft additive halo sprite so colored landmarks read clearly in 8-12m fog
    const halo = new THREE.Sprite(LM_HALO_MATS[tier]);
    halo.position.set(0, 1.15 * scale, 0);
    halo.scale.setScalar((isDeadEnd ? 2.2 : 3.8) * scale);
    g.add(halo);

    if (withLight) {
      const pt = new THREE.PointLight(colHex, 4.8, 25.0, 1.35);
      pt.position.set(0, 2.4, 0);
      g.add(pt);
      bioLights.push({ light: pt, base: 4.8, phase: (x + z) * 0.07 });
    }

    mazeBodyGroup.add(g);
    addCircleCollider(x, z, isDeadEnd ? 0.52 : 0.65);
  }

  // Main Path Landmarks: Cyan -> Blue -> Violet -> Rose -> Amber (monotonic cool-to-warm progression)
  buildMazeCluster(498.1, -81.8, 'cyan', 1.12, true);     // Turn 1: Junction (3,1) -> West
  buildMazeCluster(483.2, -78.2, 'cyan', 0.85, false);    // Echo elbow (1,1) -> North
  buildMazeCluster(486.8, -96.8, 'blue', 1.12, true);     // Turn 2: Junction (1,3) -> East
  buildMazeCluster(509.3, -93.2, 'blue', 0.85, false);    // Echo elbow (4,3) -> North
  buildMazeCluster(505.7, -111.8, 'blue', 0.86, false);   // Guide junction (4,5) -> North past Branch 3
  buildMazeCluster(505.7, -119.3, 'violet', 1.14, true);  // Turn 3: Junction (4,6) -> West toward Stele #2
  buildMazeCluster(486.8, -119.3, 'violet', 0.90, false); // Guide junction (1,6) -> North past Branch 4
  buildMazeCluster(486.8, -141.8, 'rose', 1.14, true);    // Turn 4: Junction (1,9) -> East past Branch 6
  buildMazeCluster(516.8, -138.2, 'rose', 0.86, false);   // Echo elbow (5,9) -> North
  buildMazeCluster(513.2, -156.8, 'rose', 0.88, false);   // Guide junction (5,11) -> North past Branch 7
  buildMazeCluster(516.8, -164.3, 'amber', 1.16, true);   // Turn 5: Corner (5,12) -> West
  buildMazeCluster(490.7, -160.7, 'amber', 0.86, false);  // Echo elbow (2,12) -> North
  buildMazeCluster(494.3, -179.3, 'amber', 0.92, false);  // Guide junction (2,14) -> East past Branch 8
  buildMazeCluster(501.8, -175.7, 'amber', 0.88, false);  // Echo elbow (3,14) -> North
  buildMazeCluster(497.9, -186.9, 'amber', 0.92, false);  // Boss Threshold Left Beacon (3,15)
  buildMazeCluster(502.1, -186.9, 'amber', 0.92, false);  // Boss Threshold Right Beacon (3,15)

  // Dead-End Cool-White Small Mushroom Clusters (all 11 dead ends)
  buildMazeCluster(516.7, -70.7, 'coldWhite', 0.72, false);  // Dead End D1 (5,0)
  buildMazeCluster(524.2, -89.2, 'coldWhite', 0.72, false);  // Dead End D2 (6,2)
  buildMazeCluster(475.8, -78.2, 'coldWhite', 0.72, false);  // Dead End D3 (0,1)
  buildMazeCluster(524.2, -100.7, 'coldWhite', 0.72, false); // Dead End D4 (6,4)
  buildMazeCluster(520.8, -126.8, 'coldWhite', 0.72, false); // Dead End D5 (6,7)
  buildMazeCluster(475.8, -134.3, 'coldWhite', 0.72, false); // Dead End D6 (0,8)
  buildMazeCluster(498.3, -125.0, 'coldWhite', 0.72, false); // Dead End D7 (3,7)
  buildMazeCluster(475.8, -156.8, 'coldWhite', 0.72, false); // Dead End D8 (0,11)
  buildMazeCluster(522.5, -138.3, 'coldWhite', 0.72, false); // Dead End D9 (6,9)
  buildMazeCluster(520.8, -171.8, 'coldWhite', 0.72, false); // Dead End D10 (6,13)
  buildMazeCluster(475.8, -177.5, 'coldWhite', 0.72, false); // Dead End D11 (0,14)

  // ── Exploration Elements: 5 Maze Wild Strain Gathering Points + 3 Dead-End Relics ──
  const collectedStrains = loadCollectedStrains();
  const mazeInteractables = [];
  const wildStrainRockGeo = new THREE.DodecahedronGeometry(0.46, 0);

  for (const [id, x, z, subtitle] of [
    ['strain_1', 513.3, -70.9, '潮石野生菌株'],      // D1 (5,0)
    ['strain_2', 479.1, -78.4, '幽霧野生菌株'],      // D3 (0,1)
    ['strain_3', 524.1, -126.6, '深層野生菌株'],     // D5 (6,7)
    ['strain_4', 479.1, -156.6, '緋影野生菌株'],     // D8 (0,11)
    ['strain_5', 524.1, -171.6, '琥珀脈野生菌株'],   // D10 (6,13)
  ]) {
    mazeInteractables.push(createWildStrainSpot({
      id,
      x,
      z,
      subtitle,
      parentGroup: mazeBodyGroup,
      stemGeo,
      capGeo,
      gillGeo,
      gillMat,
      stemMat,
      rockGeo: wildStrainRockGeo,
      rockMat: mazeStoneWallMat,
      haloTex: landmarkHaloTex,
      addCircleCollider,
      collected: collectedStrains.has(id),
    }));
  }

  const relicBaseGeo = new THREE.CylinderGeometry(0.56, 0.68, 0.72, 8);
  const relicTabletGeo = new THREE.BoxGeometry(0.66, 0.78, 0.16);
  const relicRuneGeo = new THREE.PlaneGeometry(0.42, 0.48);
  const relicRuneMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });

  function addDeadEndRelic(id, x, z, title, inscription) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const base = new THREE.Mesh(relicBaseGeo, gateTrimMat);
    base.position.y = 0.36;
    g.add(base);

    const tablet = new THREE.Mesh(relicTabletGeo, brassMat);
    tablet.position.set(0, 1.08, 0);
    tablet.rotation.x = -0.18;
    tablet.rotation.y = 0.32;
    g.add(tablet);

    const runeStrip = new THREE.Mesh(relicRuneGeo, relicRuneMat);
    runeStrip.position.set(0, 1.08, 0.09);
    runeStrip.rotation.x = -0.18;
    runeStrip.rotation.y = 0.32;
    g.add(runeStrip);

    const haloMat = new THREE.SpriteMaterial({
      map: landmarkHaloTex,
      color: 0xffd68a,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(0, 1.16, 0);
    halo.scale.setScalar(1.9);
    g.add(halo);

    mazeBodyGroup.add(g);
    addCircleCollider(x, z, 0.62);
    mazeInteractables.push({
      id,
      type: 'relic',
      x,
      z,
      radius: 2.8,
      title,
      inscription,
      halo,
      haloMat,
    });
  }

  addDeadEndRelic(
    'relic_1',
    524.1,
    -85.8,
    '菌燈匠石板',
    '【遺跡銘文・菌燈匠石板】\n「外環生冷光，深巢藏餘溫。封巢者以五色菌叢標記正道：青起、藍折、紫沉、緋暖、琥珀為門——切莫追逐冷白死脈。」'
  );
  addDeadEndRelic(
    'relic_2',
    520.9,
    -100.9,
    '舊世代採掘紀事石匣',
    '【遺跡銘文・舊世代採掘紀事】\n「第五層之主非獸非魔，乃整面呼吸之菌壁。若無無菌圈靜苔所煉抑制劑，刀劍難傷其脈；破壁之後，北龕石階直通上層。」'
  );
  addDeadEndRelic(
    'relic_3',
    479.1,
    -134.1,
    '封巢巡燈錄殘頁',
    '【遺跡銘文・封巢巡燈錄】\n「深道綿延逾兩百步，歧路處處生冷白菌簇。巡燈者每逢轉折換色為記，過紫見緋便近暖巢，及琥珀雙燈則菌膜門在即。」'
  );

  // ─── 3e. Boss Room Space (x 483..517, z -197..-227), Membrane Door & Rear Alcove ──
  const BR = SPEC.bossRoom;
  const bossRoomGroup = new THREE.Group();
  scene.add(bossRoomGroup);

  // Boss Approach Corridor linking maze cell (3,15) (z = -188.0) to Boss Room doorway (z = -197.0)
  const approachLen = 9.0;
  const approachMidZ = BR.maxZ + approachLen * 0.5; // -192.5
  for (const side of [-1, 1]) {
    const appWall = new THREE.Mesh(new THREE.BoxGeometry(1.5, MG.wallH, approachLen), mazeMyceliaWallMat);
    appWall.position.set(500 + side * 3.75, MG.wallH * 0.5, approachMidZ);
    bossRoomGroup.add(appWall);
    addBoxCollider(500 + side * 3.75, approachMidZ, 1.5, approachLen);
  }
  const appCeil = new THREE.Mesh(new THREE.PlaneGeometry(9.0, approachLen), mazeCeilMat);
  appCeil.rotation.x = Math.PI / 2;
  appCeil.position.set(500, MG.wallH, approachMidZ);
  bossRoomGroup.add(appCeil);
  for (const [idx, pz] of [BR.maxZ + 7.2, BR.maxZ + 4.2, BR.maxZ + 1.2].entries()) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 2.2), flagstoneMat);
    slab.position.set(500, 0.005 + (idx % 4) * 0.003, pz);
    bossRoomGroup.add(slab);
  }

  // Carved stone doorway frame & translucent pulsing Mycelium Membrane Door at z = BR.doorZ (-195.0)
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.4, 1.15), gateTrimMat);
    jamb.position.set(500 + side * 2.98, 2.7, BR.doorZ);
    bossRoomGroup.add(jamb);
  }
  const doorArchTop = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.1, 1.25), gateTrimMat);
  doorArchTop.position.set(500, 5.65, BR.doorZ);
  bossRoomGroup.add(doorArchTop);

  const membraneDoorTex = membraneDoorTexture();
  const membraneDoorMat = new THREE.MeshBasicMaterial({
    map: membraneDoorTex,
    color: 0x8ef2dc,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const membraneLeft = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 5.25), membraneDoorMat);
  membraneLeft.position.set(500 - 1.52, 2.62, BR.doorZ);
  bossRoomGroup.add(membraneLeft);
  const membraneRight = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 5.25), membraneDoorMat);
  membraneRight.position.set(500 + 1.52, 2.62, BR.doorZ + 0.03);
  bossRoomGroup.add(membraneRight);

  const membraneDoor = {
    state: 'closed',       // 'closed' | 'open' | 'closing'
    openAmount: 0,         // 0 = sealed, 1 = parted
    openTimer: 0,
    openedFromSide: 'south',
  };

  // Boss Room Arena Floor (34m wide x 30m deep: x 483..517, z -197..-227)
  const brW = BR.maxX - BR.minX; // 34
  const brD = BR.maxZ - BR.minZ; // 30
  const brCx = (BR.minX + BR.maxX) * 0.5; // 500
  const brCz = (BR.minZ + BR.maxZ) * 0.5; // -167
  const brWallH = 11.4;

  const brFloor = new THREE.Mesh(new THREE.PlaneGeometry(brW + 3.0, brD + 3.0, 12, 12), mazeFloorMat);
  brFloor.rotation.x = -Math.PI / 2;
  brFloor.position.set(brCx, 0.0, brCz);
  bossRoomGroup.add(brFloor);

  // Entry flagstones from south membrane door toward center arena safe circle
  for (let z = BR.maxZ - 1.5, i = 0; z >= BR.maxZ - 7.5; z -= 2.4, i++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.08, 1.9), flagstoneMat);
    slab.position.set(brCx, 0.005 + (i % 4) * 0.003, z);
    bossRoomGroup.add(slab);
  }

  // Central Arena Safe Circle using existing frontierTex (bossFrontierRibbonTexture)
  const safeRingSegs = 48;
  const safeInnerR = 7.4;
  const safeOuterR = 9.2;
  const safePos = new Float32Array((safeRingSegs + 1) * 2 * 3);
  const safeUvs = new Float32Array((safeRingSegs + 1) * 2 * 2);
  const safeIdx = [];
  for (let i = 0; i <= safeRingSegs; i++) {
    const t = i / safeRingSegs;
    const ang = t * Math.PI * 2;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const b = i * 6;
    safePos[b] = ca * safeInnerR;
    safePos[b + 1] = 0.045;
    safePos[b + 2] = sa * safeInnerR;
    safePos[b + 3] = ca * safeOuterR;
    safePos[b + 4] = 0.045;
    safePos[b + 5] = sa * safeOuterR;
    const ub = i * 4;
    safeUvs[ub] = t * 4;
    safeUvs[ub + 1] = 0;
    safeUvs[ub + 2] = t * 4;
    safeUvs[ub + 3] = 1;
    if (i < safeRingSegs) {
      const a = i * 2, b2 = a + 1, c2 = a + 2, d2 = a + 3;
      safeIdx.push(a, b2, c2, b2, d2, c2);
    }
  }
  const safeRingGeo = new THREE.BufferGeometry();
  safeRingGeo.setAttribute('position', new THREE.BufferAttribute(safePos, 3));
  safeRingGeo.setAttribute('uv', new THREE.BufferAttribute(safeUvs, 2));
  safeRingGeo.setIndex(safeIdx);
  const bossSafeCircleMat = new THREE.MeshBasicMaterial({
    map: frontierTex,
    color: 0x3ef2d6,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const bossSafeCircleMesh = new THREE.Mesh(safeRingGeo, bossSafeCircleMat);
  bossSafeCircleMesh.position.set(brCx, 0, brCz);
  bossRoomGroup.add(bossSafeCircleMesh);

  // Subtle carved flagstone ring framing the inner edge of the frontier safe circle
  const safeStoneRingMat = new THREE.MeshStandardMaterial({
    map: flagstoneTex,
    color: 0x5c8488,
    emissive: 0x1a4448,
    emissiveIntensity: 0.35,
    roughness: 0.72,
    metalness: 0.06,
  });
  const safeStoneRing = new THREE.Mesh(new THREE.RingGeometry(6.9, 7.42, 48), safeStoneRingMat);
  safeStoneRing.rotation.x = -Math.PI / 2;
  safeStoneRing.position.set(brCx, 0.02, brCz);
  bossRoomGroup.add(safeStoneRing);

  // Boss Room Perimeter Walls (West, East, South wings with 6m door opening, North wings with 12m alcove portal)
  const brWestWall = new THREE.Mesh(new THREE.BoxGeometry(1.5, brWallH, brD + 3.0), mazeStoneWallMat);
  brWestWall.position.set(BR.minX - 0.75, brWallH * 0.5, brCz);
  bossRoomGroup.add(brWestWall);
  addBoxCollider(BR.minX - 0.75, brCz, 1.5, brD + 3.0);

  const brEastWall = new THREE.Mesh(new THREE.BoxGeometry(1.5, brWallH, brD + 3.0), mazeStoneWallMat);
  brEastWall.position.set(BR.maxX + 0.75, brWallH * 0.5, brCz);
  bossRoomGroup.add(brEastWall);
  addBoxCollider(BR.maxX + 0.75, brCz, 1.5, brD + 3.0);

  // South flanking walls (opening x 497..503)
  for (const side of [-1, 1]) {
    const sWing = new THREE.Mesh(new THREE.BoxGeometry(15.5, brWallH, 1.5), mazeStoneWallMat);
    sWing.position.set(brCx + side * 10.75, brWallH * 0.5, BR.maxZ + 0.75);
    bossRoomGroup.add(sWing);
    addBoxCollider(brCx + side * 10.75, BR.maxZ + 0.75, 15.5, 1.5);
  }
  // North flanking rock walls (opening x 494..506 for Rear Alcove behind Boss Mycelium Wall)
  for (const side of [-1, 1]) {
    const nWing = new THREE.Mesh(new THREE.BoxGeometry(12.5, brWallH, 1.5), mazeStoneWallMat);
    nWing.position.set(brCx + side * 12.25, brWallH * 0.5, BR.minZ - 0.75);
    bossRoomGroup.add(nWing);
    addBoxCollider(brCx + side * 12.25, BR.minZ - 0.75, 12.5, 1.5);
  }

  // Tall vaulted rock ceiling over the Boss Room (crown y ~ 17.2m) + rock arch ribs + sealed end bulkheads
  const brVaultR = 18.6;
  const brVaultScaleY = 0.38;
  const brVaultBaseY = 10.1;
  const brVaultGeo = new THREE.CylinderGeometry(brVaultR, brVaultR, brD + 3.2, 28, 1, true, -Math.PI / 2, Math.PI);
  brVaultGeo.rotateX(-Math.PI / 2);
  brVaultGeo.scale(1, brVaultScaleY, 1);
  const brVault = new THREE.Mesh(brVaultGeo, mazeCeilMat);
  brVault.position.set(brCx, brVaultBaseY, brCz);
  bossRoomGroup.add(brVault);

  const brRibGeo = new THREE.TorusGeometry(18.2, 1.15, 7, 24, Math.PI);
  brRibGeo.scale(1, brVaultScaleY, 1);
  for (const rz of [BR.maxZ - 3.5, BR.maxZ - 9.5, brCz, BR.minZ + 9.5, BR.minZ + 3.5]) {
    const rib = new THREE.Mesh(brRibGeo, mazeCeilMat);
    rib.position.set(brCx, brVaultBaseY, rz);
    bossRoomGroup.add(rib);
  }

  // South vaulted gable sealing y = 5.4..17.6 above doorway (zero sky leak)
  const brSouthGable = new THREE.Shape();
  brSouthGable.moveTo(-18.8, 5.4);
  brSouthGable.lineTo(18.8, 5.4);
  brSouthGable.lineTo(18.8, brVaultBaseY);
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI;
    brSouthGable.lineTo(Math.cos(t) * 18.8, brVaultBaseY + Math.sin(t) * (brVaultR * brVaultScaleY + 0.35));
  }
  brSouthGable.lineTo(-18.8, 5.4);
  const brSouthGableMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(brSouthGable, { depth: 1.5, bevelEnabled: false }),
    mazeCeilMat
  );
  brSouthGableMesh.position.set(brCx, 0, BR.maxZ);
  bossRoomGroup.add(brSouthGableMesh);

  // North vaulted gable sealing y = 8.5..17.6 above alcove portal (zero sky leak)
  const brNorthGable = new THREE.Shape();
  brNorthGable.moveTo(-18.8, 8.5);
  brNorthGable.lineTo(18.8, 8.5);
  brNorthGable.lineTo(18.8, brVaultBaseY);
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI;
    brNorthGable.lineTo(Math.cos(t) * 18.8, brVaultBaseY + Math.sin(t) * (brVaultR * brVaultScaleY + 0.35));
  }
  brNorthGable.lineTo(-18.8, 8.5);
  const brNorthGableMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(brNorthGable, { depth: 1.5, bevelEnabled: false }),
    mazeCeilMat
  );
  brNorthGableMesh.position.set(brCx, 0, BR.minZ - 1.5);
  bossRoomGroup.add(brNorthGableMesh);

  // Perimeter stone pilasters & floor bioluminescent moss patches lining the arena flanks
  for (const side of [-1, 1]) {
    for (const pz of [BR.maxZ - 5, brCz, BR.minZ + 5]) {
      const pilX = brCx + side * 16.1;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.96, brWallH, 8), mazeStoneWallMat);
      pil.position.set(pilX, brWallH * 0.5, pz);
      bossRoomGroup.add(pil);
      addCircleCollider(pilX, pz, 0.98);

      const mMat = new THREE.MeshBasicMaterial({
        map: matPatchTex,
        color: 0x32d4ba,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), mMat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(brCx + side * 13.8, 0.02, pz);
      bossRoomGroup.add(patch);
      glowMats.push({ mat: mMat, base: 0.34, phase: pz * 0.2 + side });
    }
  }

  // Central vaulted cool cyan-teal bioluminescent light (keeps room walls cool so warm Boss stands out)
  const bossRoomCenterLight = new THREE.PointLight(0x36cbb8, 4.4, 40, 1.25);
  bossRoomCenterLight.position.set(brCx, 9.2, brCz);
  bossRoomGroup.add(bossRoomCenterLight);
  bioLights.push({ light: bossRoomCenterLight, base: 4.4, phase: 0.8 });

  // ── Rear Alcove (後方龕室：z -227..-235, x 494..506，HP 0 枯萎後開放) ────────
  const alcW = BR.alcoveMaxX - BR.alcoveMinX; // 12
  const alcD = BR.alcoveMaxZ - BR.alcoveMinZ; // 8
  const alcCz = (BR.alcoveMinZ + BR.alcoveMaxZ) * 0.5; // -231
  const alcH = 10.2;
  const ALCOVE_PEDESTAL_POS = { x: brCx, z: BR.alcoveMaxZ - 2.2 };
  const ALCOVE_OBELISK_POS = { x: brCx + 4.4, z: BR.alcoveMaxZ - 3.2 };

  const alcoveGroup = new THREE.Group();
  scene.add(alcoveGroup);

  const alcFloor = new THREE.Mesh(new THREE.PlaneGeometry(alcW + 1.5, alcD + 1.5), flagstoneMat);
  alcFloor.rotation.x = -Math.PI / 2;
  alcFloor.position.set(brCx, 0.0, alcCz);
  alcoveGroup.add(alcFloor);

  // Enclosed alcove stone walls (West, East, North) + colliders
  const alcWest = new THREE.Mesh(new THREE.BoxGeometry(1.5, alcH, alcD + 1.5), mazeStoneWallMat);
  alcWest.position.set(BR.alcoveMinX - 0.75, alcH * 0.5, alcCz - 0.4);
  alcoveGroup.add(alcWest);
  addBoxCollider(BR.alcoveMinX - 0.75, alcCz - 0.4, 1.5, alcD + 1.5);

  const alcEast = new THREE.Mesh(new THREE.BoxGeometry(1.5, alcH, alcD + 1.5), mazeStoneWallMat);
  alcEast.position.set(BR.alcoveMaxX + 0.75, alcH * 0.5, alcCz - 0.4);
  alcoveGroup.add(alcEast);
  addBoxCollider(BR.alcoveMaxX + 0.75, alcCz - 0.4, 1.5, alcD + 1.5);

  const alcNorth = new THREE.Mesh(new THREE.BoxGeometry(alcW + 3.0, alcH, 1.5), mazeStoneWallMat);
  alcNorth.position.set(brCx, alcH * 0.5, BR.alcoveMinZ - 0.75);
  alcoveGroup.add(alcNorth);
  addBoxCollider(brCx, BR.alcoveMinZ - 0.75, alcW + 3.0, 1.5);

  // Ceiling + luminous upper skylight shaft cap (no sky leak)
  const alcCeil = new THREE.Mesh(new THREE.PlaneGeometry(alcW + 2.0, alcD + 2.0), mazeCeilMat);
  alcCeil.rotation.x = Math.PI / 2;
  alcCeil.position.set(brCx, alcH, alcCz);
  alcoveGroup.add(alcCeil);

  const skylightCap = new THREE.Mesh(
    new THREE.CircleGeometry(2.1, 20),
    new THREE.MeshBasicMaterial({ color: 0xfff2cc })
  );
  skylightCap.rotation.x = Math.PI / 2;
  skylightCap.position.set(brCx, alcH - 0.06, BR.alcoveMaxZ - 5.8);
  alcoveGroup.add(skylightCap);

  // Treasure Chest Pedestal (寶箱台座) + Floating「活織圓盾」Display
  const pedestalGroup = new THREE.Group();
  pedestalGroup.position.set(ALCOVE_PEDESTAL_POS.x, 0, ALCOVE_PEDESTAL_POS.z);
  const pedStep = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.24, 8), limeTrimMat);
  pedStep.position.y = 0.12;
  pedestalGroup.add(pedStep);
  const pedBody = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.92, 0.72, 8), gateTrimMat);
  pedBody.position.y = 0.60;
  pedestalGroup.add(pedBody);
  const pedRim = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.05, 8, 24), brassMat);
  pedRim.rotation.x = Math.PI / 2;
  pedRim.position.y = 0.96;
  pedestalGroup.add(pedRim);

  // Sculpted Living-Weave Buckler (活織圓盾) hovering above the pedestal until claimed
  const alcoveShieldGroup = new THREE.Group();
  alcoveShieldGroup.position.set(0, 1.62, 0);
  const bucklerBodyMat = new THREE.MeshStandardMaterial({
    color: 0x4ae0b4,
    emissive: 0x22b88c,
    emissiveIntensity: 0.95,
    roughness: 0.34,
    metalness: 0.28,
  });
  const bucklerDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.09, 24), bucklerBodyMat);
  bucklerDisc.rotation.x = Math.PI / 2;
  alcoveShieldGroup.add(bucklerDisc);
  const bucklerRim = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.055, 10, 28), brassMat);
  alcoveShieldGroup.add(bucklerRim);
  const bucklerBoss = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xffd990, emissive: 0xe8a43c, emissiveIntensity: 1.2, roughness: 0.28, metalness: 0.55 })
  );
  bucklerBoss.scale.set(1, 1, 0.55);
  bucklerBoss.position.z = 0.05;
  alcoveShieldGroup.add(bucklerBoss);
  const alcoveShieldHaloMat = new THREE.SpriteMaterial({
    map: landmarkHaloTex,
    color: 0xffe49e,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const alcoveShieldHalo = new THREE.Sprite(alcoveShieldHaloMat);
  alcoveShieldHalo.scale.setScalar(2.4);
  alcoveShieldGroup.add(alcoveShieldHalo);
  pedestalGroup.add(alcoveShieldGroup);

  alcoveGroup.add(pedestalGroup);
  addCircleCollider(ALCOVE_PEDESTAL_POS.x, ALCOVE_PEDESTAL_POS.z, 1.18);

  // Return Teleport Obelisk (傳送光碑 — 返回卡爾路因廣場) on East flank of Rear Alcove
  const obeliskGroup = new THREE.Group();
  obeliskGroup.position.set(ALCOVE_OBELISK_POS.x, 0, ALCOVE_OBELISK_POS.z);
  obeliskGroup.rotation.y = -0.35;
  const obPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.28, 8), limeTrimMat);
  obPlinth.position.y = 0.14;
  obeliskGroup.add(obPlinth);
  const obBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 2.75, 6), limeWallMat);
  obBody.position.y = 1.64;
  obeliskGroup.add(obBody);
  const obCap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.62, 6), brassMat);
  obCap.position.y = 3.32;
  obeliskGroup.add(obCap);
  const obRuneMat = new THREE.MeshBasicMaterial({ color: 0x9ef0ff });
  const obRune = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.65), obRuneMat);
  obRune.position.set(0, 1.72, 0.435);
  obRune.rotation.x = -0.052;
  obeliskGroup.add(obRune);
  const obeliskRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.045, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0x8beeff })
  );
  obeliskRing.position.set(0, 2.05, 0);
  obeliskGroup.add(obeliskRing);
  const obeliskHaloMat = new THREE.SpriteMaterial({
    map: landmarkHaloTex,
    color: 0x8beeff,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const obeliskHalo = new THREE.Sprite(obeliskHaloMat);
  obeliskHalo.position.set(0, 2.05, 0);
  obeliskHalo.scale.setScalar(2.6);
  obeliskGroup.add(obeliskHalo);
  const obeliskLight = new THREE.PointLight(0x88ebff, 0.0, 11, 1.35);
  obeliskLight.position.set(0, 2.2, 0.4);
  obeliskGroup.add(obeliskLight);
  alcoveGroup.add(obeliskGroup);
  addCircleCollider(ALCOVE_OBELISK_POS.x, ALCOVE_OBELISK_POS.z, 0.72);

  // Upward Staircase Imagery (向上階梯意象) rising northward toward Floor 6
  const stairSteps = 8;
  for (let i = 0; i < stairSteps; i++) {
    const sh = 0.30;
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.4, sh * (i + 1), 0.48), limeWallMat);
    step.position.set(brCx, sh * (i + 1) * 0.5, BR.alcoveMaxZ - 3.9 - i * 0.46);
    alcoveGroup.add(step);
  }
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.7, 3.9), gateTrimMat);
    rail.position.set(brCx + side * 2.42, 1.35, BR.alcoveMaxZ - 5.6);
    alcoveGroup.add(rail);
    addBoxCollider(brCx + side * 2.42, BR.alcoveMaxZ - 5.6, 0.48, 3.9);
  }
  const upperPortalGlowMat = new THREE.MeshBasicMaterial({ color: 0xffefc6, transparent: true, opacity: 0.0 });
  const upperPortalGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.4), upperPortalGlowMat);
  upperPortalGlow.position.set(brCx, 4.5, BR.alcoveMinZ + 0.12);
  alcoveGroup.add(upperPortalGlow);

  // Overhead Volumetric Light Shaft (上方透下的光柱) illuminating stairs & pedestal (reveals when Boss falls)
  const lightShaftMat = new THREE.MeshBasicMaterial({
    map: lightShaftTexture(),
    color: 0xfff0c4,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const lightShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 2.85, 9.6, 20, 1, true), lightShaftMat);
  lightShaft.position.set(brCx, 5.2, BR.alcoveMaxZ - 5.4);
  lightShaft.rotation.x = 0.14;
  alcoveGroup.add(lightShaft);

  const alcoveShaftLight = new THREE.PointLight(0xffe6a8, 0.0, 16, 1.25);
  alcoveShaftLight.position.set(brCx, 5.0, BR.alcoveMaxZ - 5.2);
  alcoveGroup.add(alcoveShaftLight);

  // ─── 4. Boss Area: Mycelia, the Breathing Wall (菌母・米塞莉亞 — Boss 房北牆) ──
  const BOSS_CENTER_X = brCx; // 500.0
  const BOSS_MAX_HP = 3;
  const BOSS_BREATH_PERIOD = 6.0;
  const BOSS_WALL_HALF_W = (BR.maxX - BR.minX) * 0.5; // 17.0 (matches 34m Boss Room width)
  const BOSS_WALL_ARC_K = 0.009;
  const BOSS_INTERACT_DIST = 4.6;
  const BOSS_BASE_Z_BY_HP = [BR.minZ + 0.6, BR.minZ + 2.0, BR.minZ + 3.6, BR.minZ + 5.6];
  const BOSS_PUSH_AMP_BY_HP = [0, 2.2, 2.9, 3.5];

  const BOSS_TRANSITIONS = {
    inactive: new Set(['active']),
    active: new Set(['paused', 'done']),
    paused: new Set(['active']),
    done: new Set(),
  };

  const savedBoss = loadBossState(BOSS_MAX_HP);
  const boss = {
    state: savedBoss.state,
    hp: savedBoss.hp,
    maxHp: BOSS_MAX_HP,
    breathTime: 0,
    frontZ: BOSS_BASE_Z_BY_HP[clamp(savedBoss.hp, 0, BOSS_MAX_HP)],
    breathPush: 0,
    hitFlash: 0,
    witherProgress: savedBoss.state === 'done' ? 1.0 : 0.0,
    actionCooldown: 0,
    noItemHintCooldown: 0,
    rewardGranted: savedBoss.rewardGranted,
    segLit: [savedBoss.hp >= 1 ? 1 : 0, savedBoss.hp >= 2 ? 1 : 0, savedBoss.hp >= 3 ? 1 : 0],
  };
  alcoveShieldGroup.visible = !boss.rewardGranted;

  function bossWallFrontZ(x) {
    const dx = clamp(x - BOSS_CENTER_X, -BOSS_WALL_HALF_W, BOSS_WALL_HALF_W);
    return boss.frontZ + boss.breathPush - BOSS_WALL_ARC_K * dx * dx;
  }

  // Sculpted Organic Living Mycelium Wall occupying the entire Boss Room north wall (two wings that wither & part)
  const bossGroup = new THREE.Group();
  bossGroup.position.set(BOSS_CENTER_X, 0, boss.frontZ);
  scene.add(bossGroup);

  const bossFleshTex = bossFleshTexture();
  const bossFleshBaseCol = new THREE.Color(0xaa6e7a);   // deep warm brown-purple flesh contrasting cool cyan walls
  const bossFleshWitherCol = new THREE.Color(0x4a403e); // charred ash-brown when withered
  const bossFleshEmissiveCol = new THREE.Color(0x581d2a);
  const bossFleshFlashCol = new THREE.Color(0xffc988);
  const bossFleshMat = new THREE.MeshStandardMaterial({
    map: bossFleshTex,
    color: bossFleshBaseCol.clone(),
    emissive: bossFleshEmissiveCol.clone(),
    emissiveMap: bossFleshTex,
    emissiveIntensity: 0.50,
    roughness: 0.84,
    metalness: 0.04,
  });

  const { map: bossSacTex, emissiveMap: bossSacEmissiveTex } = bossSacTextures();
  const bossSacActiveCol = new THREE.Color(0xe88a54);
  const bossSacDarkCol = new THREE.Color(0x453434);
  const bossSacEmissiveActive = new THREE.Color(0xff7e2e);
  const bossSacEmissiveHot = new THREE.Color(0xffa83e);
  const bossSacEmissiveDark = new THREE.Color(0x1c0d0c);

  const bossNodeActiveCol = new THREE.Color(0xffb44a);
  const bossNodeDarkCol = new THREE.Color(0x3a2e2e);
  const bossNodeEmissiveActive = new THREE.Color(0xff6a2a);
  const bossNodeEmissiveDark = new THREE.Color(0x180a08);

  const bossNodeHaloTex = softRadialTexture(
    'rgba(255, 206, 114, 0.96)',
    'rgba(235, 68, 18, 0)',
    0.42,
    'rgba(255, 120, 42, 0.52)'
  );

  // Per-segment materials (0 = central core HP>=1, 1 = mid flanks HP>=2, 2 = outer wings HP>=3)
  // so HP 3->2->1 visibly extinguishes segments one by one while keeping zero extra texture allocations
  const bossRimCamPos = new THREE.Vector3();
  const bossSacMats = [];
  const bossRimMats = [];
  const bossNodeMats = [];
  const bossNodeHaloMats = [];
  for (let seg = 0; seg < 3; seg++) {
    bossSacMats.push(new THREE.MeshStandardMaterial({
      map: bossSacTex,
      color: bossSacActiveCol.clone(),
      emissive: bossSacEmissiveActive.clone(),
      emissiveMap: bossSacEmissiveTex,
      emissiveIntensity: 1.35,
      roughness: 0.28,
      metalness: 0.06,
    }));
    // FrontSide Fresnel rim-light shader tracing every organic bellows sac silhouette in warm amber-gold
    bossRimMats.push(new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffa03c) },
        uOpacity: { value: 0.72 },
        uCamPos: { value: bossRimCamPos },
      },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform vec3 uCamPos;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(uCamPos - vWorldPos);
          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 2.05);
          float dist = length(uCamPos - vWorldPos);
          float fogAtten = exp(-pow(dist * 0.030, 2.0));
          float alpha = rim * uOpacity * fogAtten;
          gl_FragColor = vec4(uColor * (0.95 + rim * 0.75), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    bossNodeMats.push(new THREE.MeshStandardMaterial({
      color: bossNodeActiveCol.clone(),
      emissive: bossNodeEmissiveActive.clone(),
      emissiveIntensity: 1.75,
      roughness: 0.30,
      metalness: 0.05,
    }));
    bossNodeHaloMats.push(new THREE.SpriteMaterial({
      map: bossNodeHaloTex,
      color: 0xff9636,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
  }

  const bossLeftWing = new THREE.Group();
  const bossRightWing = new THREE.Group();
  bossGroup.add(bossLeftWing, bossRightWing);

  const bossSacs = [];
  const bossNodes = [];

  for (const side of [-1, 1]) {
    const wing = side < 0 ? bossLeftWing : bossRightWing;
    // Full-width organic dark plum-brown flesh lobes spanning x = ±17.0 (sealing the 8.5m alcove portal while alive)
    // Rounded organic domes & columns avoid boxy staircase edges behind the glowing bellows sacs
    const lobes = [
      { cx: 1.85, w: 4.5, h: 10.2, d: 5.2, y: 5.0 },
      { cx: 5.35, w: 4.6, h: 9.8, d: 5.0, y: 4.8 },
      { cx: 8.85, w: 4.5, h: 9.3, d: 4.8, y: 4.55 },
      { cx: 12.25, w: 4.4, h: 8.8, d: 4.6, y: 4.3 },
      { cx: 15.45, w: 3.9, h: 8.4, d: 4.4, y: 4.1 },
    ];
    for (let li = 0; li < lobes.length; li++) {
      const lb = lobes[li];
      const wx = side * lb.cx;
      const arcZ = -BOSS_WALL_ARC_K * wx * wx;
      const body = new THREE.Mesh(new THREE.BoxGeometry(lb.w, lb.h, lb.d), bossFleshMat);
      body.position.set(wx, lb.y, arcZ - lb.d * 0.5 - 0.65);
      body.rotation.y = -side * lb.cx * 0.016;
      wing.add(body);

      // Organic sculpted ridge mound crowning each lobe so the top silhouette reads as living fungal flesh
      const crownGeo = makeBossSacGeometry(6501 + li * 83 + (side > 0 ? 41 : 0));
      const crown = new THREE.Mesh(crownGeo, bossFleshMat);
      crown.scale.set(lb.w * 0.62, 1.85, lb.d * 0.48);
      crown.position.set(wx, lb.h - 0.35, arcZ - lb.d * 0.42 - 0.45);
      wing.add(crown);

      // Organic rounded root buttresses tucked cleanly behind the lower sacs into the floor
      const root = new THREE.Mesh(new THREE.CylinderGeometry(lb.w * 0.34, lb.w * 0.48, 1.9, 10), bossFleshMat);
      root.scale.set(1.0, 1.0, 0.58);
      root.position.set(wx, 0.85, arcZ - 1.35);
      wing.add(root);
    }

    // Large sculpted warm breathing bellows sacs (肺囊) grouped into 3 distinct HP segments:
    // seg 0 (central heart, HP>=1), seg 1 (mid flanks, HP>=2), seg 2 (outer wings, HP>=3)
    const sacSpecs = [
      { cx: 1.75, y: 3.15, rx: 2.10, ry: 2.55, rz: 1.48, ph: 0.0, seg: 0 },
      { cx: 2.35, y: 6.95, rx: 2.20, ry: 2.50, rz: 1.40, ph: 0.5, seg: 0 },
      { cx: 5.85, y: 3.35, rx: 2.00, ry: 2.45, rz: 1.44, ph: 1.0, seg: 1 },
      { cx: 6.45, y: 7.15, rx: 1.88, ry: 2.20, rz: 1.32, ph: 1.5, seg: 1 },
      { cx: 9.15, y: 4.95, rx: 1.92, ry: 2.35, rz: 1.38, ph: 2.0, seg: 1 },
      { cx: 12.10, y: 3.05, rx: 1.82, ry: 2.22, rz: 1.34, ph: 2.5, seg: 2 },
      { cx: 12.75, y: 6.65, rx: 1.72, ry: 2.10, rz: 1.26, ph: 3.0, seg: 2 },
      { cx: 14.95, y: 4.65, rx: 1.62, ry: 2.00, rz: 1.22, ph: 3.5, seg: 2 },
    ];
    for (let si = 0; si < sacSpecs.length; si++) {
      const sc = sacSpecs[si];
      const sx = side * sc.cx;
      const arcZ = -BOSS_WALL_ARC_K * sx * sx;
      const baseRz = sc.rz * 0.62;
      const sacGeo = makeBossSacGeometry(6101 + si * 137 + (side > 0 ? 71 : 0));
      const sac = new THREE.Mesh(sacGeo, bossSacMats[sc.seg]);
      sac.position.set(sx, sc.y, arcZ + (sc.seg === 2 ? 0.14 : -baseRz * 0.10));
      sac.scale.set(sc.rx, sc.ry, baseRz);
      wing.add(sac);

      // FrontSide Fresnel rim-light overlay shell outlining the organic silhouette in warm amber
      const rimMesh = new THREE.Mesh(sacGeo, bossRimMats[sc.seg]);
      rimMesh.scale.setScalar(1.014);
      sac.add(rimMesh);

      // BackSide additive warm halo shell giving crisp silhouette rim glow from any angle
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xff8c30,
        transparent: true,
        opacity: 0.24,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glow = new THREE.Mesh(sacGeo, glowMat);
      glow.scale.setScalar(1.13);
      sac.add(glow);

      bossSacs.push({
        mesh: sac,
        rimMesh,
        glow,
        glowMat,
        seg: sc.seg,
        rx: sc.rx,
        ry: sc.ry,
        rz: baseRz,
        phase: sc.ph + (side > 0 ? 0.35 : 0),
      });
    }

    // Warm glowing core & flank neural ganglia nodes nestled cleanly in the valleys between sacs
    const nodeSpecs = [
      [0.35, 5.1, 0.42, 0], [3.85, 5.2, 0.44, 0], [0.55, 8.9, 0.32, 0],
      [4.25, 1.85, 0.34, 1], [7.55, 5.2, 0.40, 1], [7.85, 8.4, 0.32, 1], [10.4, 2.3, 0.34, 1],
      [10.8, 6.2, 0.36, 2], [13.7, 2.2, 0.32, 2], [14.2, 7.2, 0.32, 2],
    ];
    for (let i = 0; i < nodeSpecs.length; i++) {
      const [nx, ny, nr, seg] = nodeSpecs[i];
      const wx = side * nx;
      const arcZ = -BOSS_WALL_ARC_K * wx * wx;
      const nodeRadius = nr * 0.82;
      const node = new THREE.Mesh(new THREE.SphereGeometry(nodeRadius, 10, 8), bossNodeMats[seg]);
      node.position.set(wx, ny, arcZ + 0.16);
      wing.add(node);

      const halo = new THREE.Sprite(bossNodeHaloMats[seg]);
      halo.position.set(wx, ny, arcZ + 0.38);
      const haloBaseScale = nodeRadius * 5.8;
      halo.scale.setScalar(haloBaseScale);
      wing.add(halo);

      bossNodes.push({
        mesh: node,
        halo,
        seg,
        haloBaseScale,
        baseScale: 1.0,
        phase: i * 0.9 + (side > 0 ? 1.4 : 0),
      });
    }
  }

  // Dedicated warm amber/orange-red lights sculpting the Boss sacs & casting warm rim bounce
  // Tighter decay keeps warm bounce focused on Boss & immediate frontier while preserving cool cyan room walls/safe circle
  const bossLights = [
    { bx: 0.0, by: 5.2, bz: 2.8, col: 0xff8a30, base: 6.4, dist: 18, seg: 0 },
    { bx: -6.8, by: 5.0, bz: 2.4, col: 0xff762a, base: 5.0, dist: 16, seg: 1 },
    { bx: 6.8, by: 5.0, bz: 2.4, col: 0xff762a, base: 5.0, dist: 16, seg: 1 },
    { bx: -13.0, by: 4.8, bz: 1.6, col: 0xff6e28, base: 4.2, dist: 15, seg: 2 },
    { bx: 13.0, by: 4.8, bz: 1.6, col: 0xff6e28, base: 4.2, dist: 15, seg: 2 },
  ].map((cfg) => {
    const pt = new THREE.PointLight(cfg.col, cfg.base, cfg.dist, 1.45);
    pt.position.set(cfg.bx, cfg.by, cfg.bz);
    bossGroup.add(pt);
    return { light: pt, base: cfg.base, seg: cfg.seg };
  });

  // Ground warm glowing breath-warning zone & live curved frontier ribbon inside Boss Room
  const warningArcTex = bossWarningArcTexture();
  const warningZoneMat = new THREE.MeshBasicMaterial({
    map: warningArcTex,
    color: 0xff9438,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const warningZoneMesh = new THREE.Mesh(new THREE.PlaneGeometry(32.8, 10.2), warningZoneMat);
  warningZoneMesh.rotation.x = -Math.PI / 2;
  warningZoneMesh.position.set(BOSS_CENTER_X, 0.068, boss.frontZ + 4.0);
  warningZoneMesh.visible = false;
  scene.add(warningZoneMesh);

  // Curved luminous warm frontier band hugging bossWallFrontZ(x) across the 34m Boss Room floor
  const frontierSegs = 34;
  const frontierPositions = new Float32Array((frontierSegs + 1) * 2 * 3);
  const frontierUvs = new Float32Array((frontierSegs + 1) * 2 * 2);
  const frontierIndices = [];
  for (let i = 0; i <= frontierSegs; i++) {
    const t = i / frontierSegs;
    const x = lerp(-16.2, 16.2, t);
    const zCurve = -BOSS_WALL_ARC_K * x * x;
    const base = i * 6;
    frontierPositions[base] = x;
    frontierPositions[base + 1] = 0.075;
    frontierPositions[base + 2] = zCurve - 0.22;
    frontierPositions[base + 3] = x;
    frontierPositions[base + 4] = 0.075;
    frontierPositions[base + 5] = zCurve + 0.62;
    const uvBase = i * 4;
    frontierUvs[uvBase] = t;
    frontierUvs[uvBase + 1] = 0;
    frontierUvs[uvBase + 2] = t;
    frontierUvs[uvBase + 3] = 1;
    if (i < frontierSegs) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      frontierIndices.push(a, b, c, b, d, c);
    }
  }
  const frontierGeo = new THREE.BufferGeometry();
  frontierGeo.setAttribute('position', new THREE.BufferAttribute(frontierPositions, 3));
  frontierGeo.setAttribute('uv', new THREE.BufferAttribute(frontierUvs, 2));
  frontierGeo.setIndex(frontierIndices);
  const frontierMat = new THREE.MeshBasicMaterial({
    map: frontierTex,
    color: 0xff8c32,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const frontierMesh = new THREE.Mesh(frontierGeo, frontierMat);
  frontierMesh.position.set(BOSS_CENTER_X, 0, boss.frontZ);
  frontierMesh.visible = false;
  scene.add(frontierMesh);

  // Inhibitor impact burst particles (reuses softRadialTexture; zero runtime allocations)
  const inhibBurstCount = 72;
  const inhibBurstGeo = new THREE.BufferGeometry();
  const inhibBurstPos = new Float32Array(inhibBurstCount * 3);
  const inhibBurstVel = new Float32Array(inhibBurstCount * 3);
  inhibBurstGeo.setAttribute('position', new THREE.BufferAttribute(inhibBurstPos, 3));
  const inhibBurstMat = new THREE.PointsMaterial({
    map: softRadialTexture('rgba(165, 255, 224, 0.96)', 'rgba(60, 210, 175, 0)'),
    color: 0x98ffe2,
    size: 0.62,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const inhibBurstPoints = new THREE.Points(inhibBurstGeo, inhibBurstMat);
  inhibBurstPoints.visible = false;
  scene.add(inhibBurstPoints);
  let inhibBurstLife = 0;
  const INHIB_BURST_DUR = 1.15;

  function triggerInhibitorBurst(originX, originZ) {
    inhibBurstLife = INHIB_BURST_DUR;
    inhibBurstPoints.visible = true;
    for (let i = 0; i < inhibBurstCount; i++) {
      const idx = i * 3;
      const spreadX = (Math.random() - 0.5) * 3.6;
      const spreadY = 0.8 + Math.random() * 3.4;
      inhibBurstPos[idx] = originX + spreadX * 0.45;
      inhibBurstPos[idx + 1] = spreadY;
      inhibBurstPos[idx + 2] = originZ + 0.35 + Math.random() * 0.4;
      inhibBurstVel[idx] = spreadX * 1.45;
      inhibBurstVel[idx + 1] = 1.2 + Math.random() * 2.8;
      inhibBurstVel[idx + 2] = 1.6 + Math.random() * 2.8;
    }
    inhibBurstGeo.attributes.position.needsUpdate = true;
  }

  // ─── Spatial Ray-Integrated Fog (迷宮濃霧 ↔ Boss 房霧段平滑過渡) ──────────
  const spatialFogUniforms = {
    uSpatialCamPos: { value: new THREE.Vector3() },
    uMazeFogColor: { value: new THREE.Color() },
    uBossRoomFogColor: { value: new THREE.Color() },
    uMazeFogDensity: { value: SPEC.zones.maze.fogDensity },
    uBossRoomFogDensity: { value: SPEC.zones.bossRoom.fogDensity },
  };

  const patchedFogMaterials = new Set();
  function applySpatialFog(mat) {
    if (!mat || patchedFogMaterials.has(mat)) return;
    if (mat.fog === false || mat.isShaderMaterial) return;
    patchedFogMaterials.add(mat);
    const isAdditive = mat.blending === THREE.AdditiveBlending;
    const isSprite = Boolean(mat.isSpriteMaterial);
    const cacheKey = isSprite
      ? (isAdditive ? 'floor005-lab-spatial-fog-sprite-add-v1' : 'floor005-lab-spatial-fog-sprite-v1')
      : (isAdditive ? 'floor005-lab-spatial-fog-add-v1' : 'floor005-lab-spatial-fog-v1');
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, spatialFogUniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <fog_pars_vertex>',
          `#ifdef USE_FOG
            varying vec3 vSpatialFogWorldPos;
          #endif`
        )
        .replace(
          '#include <fog_vertex>',
          isSprite
            ? `#ifdef USE_FOG
                vec4 sfWorldPos = modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
                vSpatialFogWorldPos = sfWorldPos.xyz;
              #endif`
            : `#ifdef USE_FOG
                vec4 sfWorldPos = vec4( transformed, 1.0 );
                #ifdef USE_INSTANCING
                  sfWorldPos = instanceMatrix * sfWorldPos;
                #endif
                sfWorldPos = modelMatrix * sfWorldPos;
                vSpatialFogWorldPos = sfWorldPos.xyz;
              #endif`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <fog_pars_fragment>',
          `#ifdef USE_FOG
            varying vec3 vSpatialFogWorldPos;
            uniform vec3 uSpatialCamPos;
            uniform vec3 uMazeFogColor;
            uniform vec3 uBossRoomFogColor;
            uniform float uMazeFogDensity;
            uniform float uBossRoomFogDensity;

            float sfRampIntegral( float u, float uA, float uB ) {
              float span = max( uB - uA, 0.001 );
              float t = clamp( u - uA, 0.0, span );
              return 0.5 * t * t / span + max( u - uB, 0.0 );
            }

            float sfAvgRamp( float u0, float u1, float uA, float uB ) {
              float du = u1 - u0;
              if ( abs( du ) < 0.0005 ) {
                return clamp( ( 0.5 * ( u0 + u1 ) - uA ) / max( uB - uA, 0.001 ), 0.0, 1.0 );
              }
              return clamp( ( sfRampIntegral( u1, uA, uB ) - sfRampIntegral( u0, uA, uB ) ) / du, 0.0, 1.0 );
            }
          #endif`
        )
        .replace(
          '#include <fog_fragment>',
          `#ifdef USE_FOG
            float sfRayLen = length( vSpatialFogWorldPos - uSpatialCamPos );
            float sfU0 = -uSpatialCamPos.z;
            float sfU1 = -vSpatialFogWorldPos.z;

            float sfBossRoomFrac = sfAvgRamp( sfU0, sfU1, ${(-SPEC.bossRoom.doorZ - 1.0).toFixed(1)}, ${(-SPEC.bossRoom.doorZ + 3.0).toFixed(1)} );
            float sfMazeCorrFrac = max( 0.0, 1.0 - sfBossRoomFrac );
            float sfTauMaze = sfRayLen * sfMazeCorrFrac * uMazeFogDensity;
            float sfTauBossRoom = sfRayLen * sfBossRoomFrac * uBossRoomFogDensity;
            float sfTauTotal = sfTauMaze + sfTauBossRoom;

            vec3 sfFogColor = (
              uMazeFogColor * sfTauMaze +
              uBossRoomFogColor * sfTauBossRoom
            ) / max( sfTauTotal, 0.00001 );

            float sfFogFactor = 1.0 - exp( - sfTauTotal * sfTauTotal );
            ${isAdditive
              ? 'gl_FragColor.rgb *= ( 1.0 - sfFogFactor * 0.985 );'
              : 'gl_FragColor.rgb = mix( gl_FragColor.rgb, sfFogColor, sfFogFactor );'
            }
          #endif`
        );
    };
    mat.needsUpdate = true;
  }

  scene.traverse((obj) => {
    if (!obj.material) return;
    if (Array.isArray(obj.material)) {
      for (const m of obj.material) applySpatialFog(m);
    } else {
      applySpatialFog(obj.material);
    }
  });

  // ─── Cross-Page Landing Flag & Persisted Inventory ───────────────────────
  const arrivalFlag = consumeSpawnFlag();
  const SPAWN = { ...SPEC.teleportCircle.mazeArrival };
  const player = { ...SPAWN };
  const inventory = loadInventory();

  // ─── Shared BGM + Browser Autoplay Handling + Labyrinth/Boss SFX ─────────
  let audioActivated = false;
  let soundOn = true;
  let fallbackActive = false;
  let ac = null, sfxMaster = null, fallbackGain = null, fallbackFilter = null, fallbackOsc = null;
  let currentBgmTrack = 'plains';
  let lastBgmIntensity = 1.0;
  let bossSfxUntil = 0;

  const BGM_DUCK_MIN = 0.55;
  const BGM_DUCK_THRESHOLD = 0.025;

  const bgm = new BgmCrossfader({
    tracks: {
      plains: '../floor-001/audio/floor-001-emerald-plains.ogg',
      combat: '../floor-001/audio/floor-001-field-combat.ogg',
      boss: '../floor-001/audio/floor-001-boss-illfang.ogg',
    },
    baseVolumes: { plains: 0.48, combat: 0.52, boss: 0.56 },
    fadeInMs: 1800,
    fadeOutMs: 1400,
    onFallback: () => {
      fallbackActive = true;
      startFallbackBed();
      updateBgmHud();
    },
  });

  function ensureWebAudio() {
    if (ac) {
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      sfxMaster = ac.createGain();
      sfxMaster.gain.value = soundOn ? 0.85 : 0;
      sfxMaster.connect(ac.destination);
      return ac;
    } catch {
      return null;
    }
  }

  function startFallbackBed() {
    if (!audioActivated || fallbackOsc) return;
    const ctx = ensureWebAudio();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 78;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 210;
      const gain = ctx.createGain();
      gain.gain.value = soundOn ? 0.032 * lastBgmIntensity : 0;
      osc.connect(filter).connect(gain).connect(sfxMaster);
      osc.start();
      fallbackOsc = osc;
      fallbackFilter = filter;
      fallbackGain = gain;
    } catch { /* optional fallback */ }
  }

  function setButtonLabel(id, icon, fullText, shortText) {
    const btn = $(id);
    if (!btn) return;
    const icoEl = btn.querySelector('.ico');
    const fullEl = btn.querySelector('.lbl-full');
    const shortEl = btn.querySelector('.lbl-short');
    if (icoEl && fullEl && shortEl) {
      icoEl.textContent = icon;
      fullEl.textContent = ` ${fullText}`;
      shortEl.textContent = ` ${shortText}`;
    } else {
      btn.textContent = `${icon} ${fullText}`;
    }
    btn.setAttribute('aria-label', fullText);
  }

  function playInhibitorSfx(isVictory = false) {
    if (!audioActivated || !soundOn) return;
    const ctx = ensureWebAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    bossSfxUntil = performance.now() + (isVictory ? 1900 : 1150);

    const dur = isVictory ? 1.5 : 0.85;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, t);
    bp.frequency.exponentialRampToValueAtTime(420, t + dur);
    bp.Q.value = 1.4;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.exponentialRampToValueAtTime(0.18, t + 0.08);
    sg.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    src.connect(bp).connect(sg).connect(sfxMaster);
    src.start(t);

    const groan = ctx.createOscillator();
    groan.type = 'triangle';
    groan.frequency.setValueAtTime(isVictory ? 118 : 96, t);
    groan.frequency.exponentialRampToValueAtTime(42, t + (isVictory ? 1.35 : 0.72));
    const gg = ctx.createGain();
    gg.gain.setValueAtTime(0.14, t);
    gg.gain.exponentialRampToValueAtTime(0.0004, t + (isVictory ? 1.4 : 0.78));
    groan.connect(gg).connect(sfxMaster);
    groan.start(t);
    groan.stop(t + (isVictory ? 1.45 : 0.82));

    if (isVictory) {
      for (const [freq, delay, amp] of [[523.25, 0.16, 0.07], [659.25, 0.30, 0.065], [783.99, 0.44, 0.075]]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = freq;
        g.gain.setValueAtTime(amp, t + delay);
        g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.1);
        o.connect(g).connect(sfxMaster);
        o.start(t + delay);
        o.stop(t + delay + 1.15);
      }
    }
  }

  function updateBgmHud() {
    const label = currentBgmTrack === 'boss' ? '菌母遭遇（boss）' : '迷宮（plains）';
    if (!audioActivated) {
      $('hud-bgm').textContent = '待點擊啟動';
      setButtonLabel('btn-sound', '🔈', '聲音：點擊啟動', '啟動');
      $('btn-sound').classList.remove('on');
    } else if (!soundOn) {
      $('hud-bgm').textContent = '已靜音';
      setButtonLabel('btn-sound', '🔇', '聲音：靜音', '靜音');
      $('btn-sound').classList.remove('on');
    } else {
      $('hud-bgm').textContent = fallbackActive ? `${label}·合成備援` : label;
      setButtonLabel('btn-sound', '🔊', '聲音：開', '開');
      $('btn-sound').classList.add('on');
    }
  }

  function activateAudioOnGesture() {
    if (audioActivated) return;
    audioActivated = true;
    $('audio-banner').classList.add('hidden');
    document.body.classList.add('audio-activated');
    ensureWebAudio();
    bgm.unlock();
    bgm.play(currentBgmTrack, { fadeInMs: 2200 });
    updateBgmHud();
  }

  function updateSceneAudioMix() {
    const nowMs = performance.now();
    const sfxDuck = (audioActivated && soundOn && nowMs < bossSfxUntil) ? 0.8 : 0;
    const targetBgmIntensity = lerp(1.0, BGM_DUCK_MIN, sfxDuck);

    if (audioActivated && soundOn) {
      const atRestEndpoint = (targetBgmIntensity >= 1.0 - 0.0005 && lastBgmIntensity < 1.0 - 0.0005)
        || (targetBgmIntensity <= BGM_DUCK_MIN + 0.001 && lastBgmIntensity > BGM_DUCK_MIN + 0.001);
      if (Math.abs(targetBgmIntensity - lastBgmIntensity) >= BGM_DUCK_THRESHOLD || atRestEndpoint) {
        const fadeMs = targetBgmIntensity < lastBgmIntensity ? 650 : 850;
        lastBgmIntensity = targetBgmIntensity;
        bgm.setIntensity(targetBgmIntensity, fadeMs);
      }
    }

    if (fallbackOsc && fallbackFilter && fallbackGain && ac) {
      const targetFreq = currentBgmTrack === 'boss' ? 64 : 78;
      const targetCut = currentBgmTrack === 'boss' ? 180 : 210;
      const targetFallbackGain = (audioActivated && soundOn) ? 0.032 * targetBgmIntensity : 0;
      fallbackOsc.frequency.setTargetAtTime(targetFreq, ac.currentTime, 0.35);
      fallbackFilter.frequency.setTargetAtTime(targetCut, ac.currentTime, 0.35);
      fallbackGain.gain.setTargetAtTime(targetFallbackGain, ac.currentTime, 0.25);
    }
  }

  function switchZoneBgm(trackId) {
    if (currentBgmTrack === trackId) return;
    currentBgmTrack = trackId;
    if (audioActivated) {
      bgm.play(trackId, { fadeInMs: 1800, fadeOutMs: 1400 });
    }
    updateBgmHud();
  }

  // ─── Player Controls & Collision ─────────────────────────────────────────
  const keys = new Set();

  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'KeyE' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (isTeleportTransitionActive()) return;
      if (isNearBossWall()) {
        e.preventDefault();
        handleBossInteract();
        return;
      }
      if (isNearReturnTeleportCircle()) {
        e.preventDefault();
        handleReturnTeleportInteract();
        return;
      }
      if (getNearMazeInteractable()) {
        e.preventDefault();
        handleMazeInteract();
        return;
      }
    }
    if (isTeleportTransitionActive()) return;
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });

  const stickEl = $('stick');
  const knobEl = stickEl.firstElementChild;
  let stickMove = { x: 0, y: 0 };
  let movePointer = null;
  let lookPointer = null;
  let stickOrigin = null;
  const pointerPos = {};

  function resetTouchControls() {
    movePointer = null;
    lookPointer = null;
    stickOrigin = null;
    stickMove = { x: 0, y: 0 };
    stickEl.style.display = 'none';
    knobEl.style.transform = '';
    for (const k of Object.keys(pointerPos)) delete pointerPos[k];
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (isTeleportTransitionActive()) return;
    activateAudioOnGesture();
    const isTouch = e.pointerType === 'touch';
    if (isTouch && e.clientX < (canvas.clientWidth || window.innerWidth) * 0.5 && movePointer === null) {
      movePointer = e.pointerId;
      stickOrigin = { x: e.clientX, y: e.clientY };
      stickEl.style.display = 'block';
      stickEl.style.left = `${e.clientX - 58}px`;
      stickEl.style.top = `${e.clientY - 58}px`;
    } else if (lookPointer === null) {
      lookPointer = e.pointerId;
    }
    pointerPos[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });

  canvas.addEventListener('pointermove', (e) => {
    const prev = pointerPos[e.pointerId];
    if (!prev) return;
    if (e.pointerId === movePointer && stickOrigin) {
      const dx = clamp(e.clientX - stickOrigin.x, -48, 48);
      const dy = clamp(e.clientY - stickOrigin.y, -48, 48);
      stickMove = { x: dx / 48, y: dy / 48 };
      knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (e.pointerId === lookPointer) {
      player.yaw -= (e.clientX - prev.x) * 0.0042;
      player.pitch = clamp(player.pitch - (e.clientY - prev.y) * 0.0032, -1.05, 1.15);
    }
    pointerPos[e.pointerId] = { x: e.clientX, y: e.clientY };
  });

  const endPointer = (e) => {
    if (e.pointerId === movePointer) {
      movePointer = null;
      stickMove = { x: 0, y: 0 };
      stickEl.style.display = 'none';
      knobEl.style.transform = '';
    }
    if (e.pointerId === lookPointer) lookPointer = null;
    delete pointerPos[e.pointerId];
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  function resolveCollisions(nx, nz, prevX, prevZ) {
    const pr = 0.55;
    const mazeMinX = SPEC.mazeGrid.originX - SPEC.mazeGrid.corrW * 0.5 - 0.8;
    const mazeMaxX = SPEC.mazeGrid.originX + (SPEC.mazeGrid.cols - 1) * SPEC.mazeGrid.pitch + SPEC.mazeGrid.corrW * 0.5 + 0.8;
    const mazeMinZ = SPEC.bossRoom.alcoveMinZ + pr;
    const mazeMaxZ = SPEC.maze.centerZ + SPEC.maze.halfD - pr;

    const enforceWorldBounds = (x, z, fromZ) => {
      x = clamp(x, mazeMinX, mazeMaxX);
      z = clamp(z, mazeMinZ, mazeMaxZ);
      if (membraneDoor.state === 'closed' && Math.abs(x - 500) < 3.6) {
        const dzDoor = SPEC.bossRoom.doorZ;
        if (fromZ >= dzDoor + 0.35 && z < dzDoor + pr) {
          z = dzDoor + pr;
        } else if (fromZ <= dzDoor - 0.35 && z > dzDoor - pr) {
          z = dzDoor - pr;
        }
      }
      return [x, z];
    };

    [nx, nz] = enforceWorldBounds(nx, nz, prevZ);

    const enforceBossBarrier = (x, z) => {
      const dxBoss = x - BOSS_CENTER_X;
      if (boss.state !== 'done') {
        if (Math.abs(dxBoss) < BOSS_WALL_HALF_W + pr && z < SPEC.bossRoom.maxZ) {
          const frontLimit = bossWallFrontZ(x) + pr;
          if (z < frontLimit) {
            z = frontLimit;
          }
        }
      } else if (Math.abs(dxBoss) > 6.0 - pr && Math.abs(dxBoss) < BOSS_WALL_HALF_W + pr && z < SPEC.bossRoom.maxZ) {
        const frontLimit = (SPEC.bossRoom.minZ + 0.9) + pr;
        if (z < frontLimit) {
          z = frontLimit;
        }
      }
      return [x, z];
    };
    [nx, nz] = enforceBossBarrier(nx, nz);

    const resolveCircles = (x, z) => {
      for (const c of circleColliders) {
        const dx = x - c.x, dz = z - c.z;
        const d = Math.hypot(dx, dz), min = c.r + pr;
        if (d < min && d > 1e-4) {
          x = c.x + (dx / d) * min;
          z = c.z + (dz / d) * min;
        }
      }
      return [x, z];
    };
    [nx, nz] = resolveCircles(nx, nz);

    for (const b of boxColliders) {
      const cx = clamp(nx, b.minX, b.maxX);
      const cz = clamp(nz, b.minZ, b.maxZ);
      const dx = nx - cx, dz = nz - cz;
      const d = Math.hypot(dx, dz);
      if (d < pr) {
        if (d > 1e-4) {
          nx = cx + (dx / d) * pr;
          nz = cz + (dz / d) * pr;
        } else {
          const dl = Math.abs(nx - b.minX), dr = Math.abs(b.maxX - nx);
          const dt = Math.abs(nz - b.minZ), db = Math.abs(b.maxZ - nz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) nx = b.minX - pr;
          else if (m === dr) nx = b.maxX + pr;
          else if (m === dt) nz = b.minZ - pr;
          else nz = b.maxZ + pr;
        }
      }
    }

    if (boss.state !== 'done' && Math.abs(nx - BOSS_CENTER_X) < BOSS_WALL_HALF_W + pr && nz < SPEC.bossRoom.maxZ) {
      const frontLimit = bossWallFrontZ(nx) + pr;
      if (nz < frontLimit) {
        nz = frontLimit;
        const dxBoss = nx - BOSS_CENTER_X;
        if (Math.abs(dxBoss) > 0.5) {
          nx -= Math.sign(dxBoss) * 0.35;
        }
        [nx, nz] = resolveCircles(nx, nz);
        [nx, nz] = enforceBossBarrier(nx, nz);
      }
    }

    [nx, nz] = enforceWorldBounds(nx, nz, prevZ);
    return [clamp(nx, mazeMinX, mazeMaxX), clamp(nz, mazeMinZ, mazeMaxZ)];
  }

  // ─── HUD & Buttons ───────────────────────────────────────────────────────
  const hudEl = $('hud');
  const hudToggle = $('hud-toggle');
  if (hudEl && hudToggle) {
    const setHudExpanded = (expanded) => {
      hudEl.classList.toggle('expanded', expanded);
      hudToggle.setAttribute('aria-expanded', String(expanded));
      hudToggle.setAttribute('aria-label', expanded ? '收合環境詳細資訊' : '展開環境詳細資訊');
      const ico = hudToggle.querySelector('.hud-toggle-icon');
      if (ico) ico.textContent = expanded ? '▴' : '▾';
    };
    hudToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setHudExpanded(!hudEl.classList.contains('expanded'));
    });
    setHudExpanded(false);
  }

  const hudInvSummaryEl = $('hud-inv-summary');
  function renderInventoryHud() {
    if (!hudInvSummaryEl) return;
    const parts = [];
    for (const [name, count] of inventory.entries()) {
      if (count > 0) parts.push(`${name} ×${count}`);
    }
    if (parts.length === 0) {
      hudInvSummaryEl.textContent = '尚無成品';
      hudInvSummaryEl.classList.add('empty');
    } else {
      hudInvSummaryEl.textContent = parts.join('・');
      hudInvSummaryEl.classList.remove('empty');
    }
  }
  renderInventoryHud();

  let hintTimer = 0;
  function showHint(text, ms = 4200) {
    const h = $('hint');
    h.textContent = text;
    h.classList.add('on');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => h.classList.remove('on'), ms);
  }

  $('audio-banner').addEventListener('click', () => {
    activateAudioOnGesture();
    showHint('已啟動共用 BGM 與迷宮聲景。', 3600);
  });

  $('btn-sound').addEventListener('click', () => {
    if (!audioActivated) {
      activateAudioOnGesture();
      return;
    }
    soundOn = !soundOn;
    if (!soundOn) bossSfxUntil = 0;
    bgm.setMuted(!soundOn);
    if (sfxMaster) sfxMaster.gain.value = soundOn ? 0.85 : 0;
    updateBgmHud();
  });

  $('btn-reset').addEventListener('click', () => {
    if (isTeleportTransitionActive()) return;
    keys.clear();
    resetTouchControls();
    Object.assign(player, SPAWN);
    lastZoneKey = 'maze';
    if (boss.state === 'active') transitionBoss('paused');
    switchZoneBgm('plains');
    updateBgmHud();
    syncTeleportUi(true);
    syncMazeInteractUi(true);
    syncHudDisplay('maze');
    showHint('已回到迷宮入口層。');
  });

  // ─── Return Teleport Circle Controller (入口層回程傳送陣 → 主世界挖掘場) ──
  const teleportInteractBtn = $('teleport-interact-btn');
  const teleportInteractFullEl = $('teleport-interact-full');
  const teleportInteractShortEl = $('teleport-interact-short');

  let teleportCooldown = arrivalFlag ? SPEC.teleportCircle.cooldownSec : 0;
  let lastTeleportSig = '';

  function isNearReturnTeleportCircle() {
    if (isTeleportTransitionActive()) return false;
    const d = Math.hypot(
      player.x - SPEC.teleportCircle.maze.x,
      player.z - SPEC.teleportCircle.maze.z
    );
    return d <= SPEC.teleportCircle.interactRadius;
  }

  function syncTeleportUi(force = false) {
    const near = isNearReturnTeleportCircle();
    const cooling = teleportCooldown > 0;
    const show = near && !isTeleportTransitionActive();
    const sig = `${show}|${cooling}`;
    if (!force && sig === lastTeleportSig) return;
    lastTeleportSig = sig;
    if (!teleportInteractBtn || !teleportInteractFullEl || !teleportInteractShortEl) return;
    teleportInteractBtn.hidden = !show;
    if (!show) return;
    teleportInteractBtn.disabled = cooling;
    teleportInteractBtn.classList.toggle('ready', !cooling);
    teleportInteractFullEl.textContent = cooling
      ? '傳送陣穩流冷卻中…'
      : '按 E 啟動・回程傳送陣（返回遺跡挖掘場）';
    teleportInteractShortEl.textContent = cooling ? '冷卻中…' : '回程傳送陣';
    teleportInteractBtn.setAttribute('aria-label', '啟動回程傳送陣，傳送返回遺跡挖掘場');
  }

  function handleReturnTeleportInteract() {
    if (isTeleportTransitionActive() || teleportCooldown > 0) return false;
    if (!isNearReturnTeleportCircle()) return false;
    activateAudioOnGesture();
    keys.clear();
    resetTouchControls();
    playTeleportSfx(ensureWebAudio(), sfxMaster, soundOn, audioActivated, 'out');
    syncTeleportUi(true);
    return startOutgoingTeleport({
      targetUrl: './index.html',
      dest: 'overworld_excavation',
      from: 'labyrinth',
      label: '回程傳送陣啟動・返回遺跡挖掘場…',
      durationMs: 1450,
      onWriteState: () => {
        saveInventory(inventory);
        saveCollectedStrains(collectedStrains);
        saveBossState(boss);
      },
    });
  }

  if (teleportInteractBtn) {
    teleportInteractBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleReturnTeleportInteract();
    });
  }

  // ─── Maze Exploration, Membrane Door & Rear Alcove Controller ────────────
  const mazeInteractBtn = $('maze-interact-btn');
  const mazeInteractFullEl = $('maze-interact-full');
  const mazeInteractShortEl = $('maze-interact-short');
  let lastMazeInteractSig = '';

  function isInBossRoom(x, z) {
    return (
      x >= SPEC.bossRoom.minX && x <= SPEC.bossRoom.maxX &&
      z >= SPEC.bossRoom.minZ && z <= SPEC.bossRoom.maxZ
    );
  }

  function playMazeChime(kind = 'strain') {
    if (!audioActivated || !soundOn) return;
    const ctx = ensureWebAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = kind === 'membrane'
      ? [[196, 0.0, 0.09, 0.45], [293.7, 0.06, 0.06, 0.48]]
      : kind === 'victory'
        ? [[523.25, 0.0, 0.075, 0.85], [659.25, 0.11, 0.075, 0.92], [783.99, 0.22, 0.085, 1.1], [1046.5, 0.34, 0.07, 1.25]]
        : kind === 'relic'
          ? [[440, 0.0, 0.055, 0.55], [554.4, 0.12, 0.05, 0.62]]
          : [[523.3, 0.0, 0.06, 0.36], [659.3, 0.09, 0.06, 0.42]];
    for (const [freq, delay, amp, dur] of notes) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = kind === 'membrane' ? 'triangle' : 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(amp, t + delay);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g).connect(sfxMaster);
      o.start(t + delay);
      o.stop(t + delay + dur + 0.04);
    }
  }

  function getNearMazeInteractable() {
    if (isTeleportTransitionActive()) return null;

    // 1) Post-victory Rear Alcove interactables: Treasure Chest Pedestal (活織圓盾) & Return Obelisk (返回廣場)
    if (boss.state === 'done') {
      let alcoveBest = null;
      let alcoveBestDist = Infinity;
      if (!boss.rewardGranted) {
        const pedDist = Math.hypot(player.x - ALCOVE_PEDESTAL_POS.x, player.z - ALCOVE_PEDESTAL_POS.z);
        if (pedDist <= 2.9 && pedDist < alcoveBestDist) {
          alcoveBest = { id: 'alcove_shield_pedestal', type: 'alcove_shield' };
          alcoveBestDist = pedDist;
        }
      }
      const obDist = Math.hypot(player.x - ALCOVE_OBELISK_POS.x, player.z - ALCOVE_OBELISK_POS.z);
      if (obDist <= 2.9 && obDist < alcoveBestDist) {
        alcoveBest = { id: 'alcove_return_obelisk', type: 'return_obelisk' };
        alcoveBestDist = obDist;
      }
      if (alcoveBest) return alcoveBest;
    }

    // 2) Boss Room Membrane Door at (500, SPEC.bossRoom.doorZ) when sealed or re-congealing
    if (membraneDoor.state !== 'open') {
      const doorDist = Math.hypot(player.x - 500, player.z - SPEC.bossRoom.doorZ);
      if (doorDist <= 3.6) {
        return {
          id: 'boss_membrane_door',
          type: 'membrane',
          side: player.z >= SPEC.bossRoom.doorZ ? 'south' : 'north',
        };
      }
    }

    // 3) Maze Wild Strain gathering points & Dead-End relics
    let best = null;
    let bestDist = Infinity;
    for (const item of mazeInteractables) {
      if (item.type === 'strain' && item.collected) continue;
      const d = Math.hypot(player.x - item.x, player.z - item.z);
      if (d <= item.radius && d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    return best;
  }

  function syncMazeInteractUi(force = false) {
    const near = getNearMazeInteractable();
    const show = Boolean(near);
    const sig = show ? `${near.id}|${near.side || ''}|${membraneDoor.state}|${boss.rewardGranted}|${teleportCooldown > 0}` : 'none';
    if (!force && sig === lastMazeInteractSig) return;
    lastMazeInteractSig = sig;
    if (!mazeInteractBtn || !mazeInteractFullEl || !mazeInteractShortEl) return;
    mazeInteractBtn.hidden = !show;
    if (!show) return;
    const obCooling = near.type === 'return_obelisk' && teleportCooldown > 0;
    mazeInteractBtn.disabled = obCooling;
    mazeInteractBtn.classList.toggle(
      'ready',
      !obCooling && (near.type === 'membrane' || near.type === 'strain' || near.type === 'alcove_shield' || near.type === 'return_obelisk')
    );
    if (near.type === 'alcove_shield') {
      mazeInteractFullEl.textContent = `按 E 領取・${BUCKLER_ITEM_NAME}（寶箱台座）`;
      mazeInteractShortEl.textContent = `領取・${BUCKLER_ITEM_NAME}`;
      mazeInteractBtn.setAttribute('aria-label', `從寶箱台座領取 ${BUCKLER_ITEM_NAME}`);
    } else if (near.type === 'return_obelisk') {
      mazeInteractFullEl.textContent = obCooling
        ? '傳送光碑冷卻中…'
        : '按 E 啟動・傳送光碑（返回卡爾路因廣場）';
      mazeInteractShortEl.textContent = obCooling ? '冷卻中…' : '傳送・返回廣場';
      mazeInteractBtn.setAttribute('aria-label', '啟動傳送光碑，直接返回卡爾路因廣場');
    } else if (near.type === 'membrane') {
      const entering = near.side === 'south';
      mazeInteractFullEl.textContent = entering
        ? '按 E 撥開菌膜・進入菌母之室'
        : '按 E 撥開菌膜・返回迷宮';
      mazeInteractShortEl.textContent = entering ? '撥開菌膜・進入' : '撥開菌膜・返回';
      mazeInteractBtn.setAttribute('aria-label', entering ? '撥開菌膜進入菌母之室' : '撥開菌膜返回迷宮');
    } else if (near.type === 'strain') {
      mazeInteractFullEl.textContent = `按 E 採集・${WILD_STRAIN_ITEM_NAME}（${near.subtitle}）`;
      mazeInteractShortEl.textContent = `採集・${WILD_STRAIN_ITEM_NAME}`;
      mazeInteractBtn.setAttribute('aria-label', `採集${near.subtitle}`);
    } else if (near.type === 'relic') {
      mazeInteractFullEl.textContent = `按 E 檢視・${near.title}`;
      mazeInteractShortEl.textContent = '檢視遺物';
      mazeInteractBtn.setAttribute('aria-label', `檢視遺跡遺物：${near.title}`);
    }
  }

  function handleMazeInteract() {
    const near = getNearMazeInteractable();
    if (!near) return false;
    activateAudioOnGesture();
    if (near.type === 'alcove_shield' && boss.state === 'done' && !boss.rewardGranted) {
      boss.rewardGranted = true;
      saveBossState(boss);
      inventory.set(BUCKLER_ITEM_NAME, (inventory.get(BUCKLER_ITEM_NAME) || 0) + 1);
      saveInventory(inventory);
      renderInventoryHud();
      alcoveShieldGroup.visible = false;
      playMazeChime('victory');
      showHint(
        '獲得 LA 掉落：活織圓盾（自修菌絲盾），已收入背包！\n可啟動東側傳送光碑返回卡爾路因廣場，或沿原路經迷宮回程傳送陣返回。',
        7600
      );
      syncMazeInteractUi(true);
      return true;
    }
    if (near.type === 'return_obelisk' && boss.state === 'done') {
      if (isTeleportTransitionActive() || teleportCooldown > 0) return false;
      keys.clear();
      resetTouchControls();
      playMazeChime('relic');
      playTeleportSfx(ensureWebAudio(), sfxMaster, soundOn, audioActivated, 'out');
      syncMazeInteractUi(true);
      return startOutgoingTeleport({
        targetUrl: './index.html',
        dest: 'overworld_plaza',
        from: 'labyrinth',
        label: '傳送光碑啟動・返回卡爾路因廣場…',
        durationMs: 1450,
        onWriteState: () => {
          saveInventory(inventory);
          saveCollectedStrains(collectedStrains);
          saveBossState(boss);
        },
      });
    }
    if (near.type === 'membrane') {
      membraneDoor.state = 'open';
      membraneDoor.openTimer = 0;
      membraneDoor.openedFromSide = near.side;
      playMazeChime('membrane');
      showHint(
        near.side === 'south'
          ? '撥開半透明菌膜，通往「菌母之室」的入口暫時敞開……'
          : '撥開半透明菌膜，可穿回迷宮巢道……',
        3600
      );
      syncMazeInteractUi(true);
      return true;
    }
    if (near.type === 'strain' && !near.collected) {
      near.collected = true;
      collectedStrains.add(near.id);
      saveCollectedStrains(collectedStrains);
      near.specimenGroup.scale.set(0.45, 0.28, 0.45);
      near.specMat.emissiveIntensity = 0.14;
      near.specMat.color.setHex(0x465a54);
      near.halo.visible = false;
      const nextCount = (inventory.get(WILD_STRAIN_ITEM_NAME) || 0) + 1;
      inventory.set(WILD_STRAIN_ITEM_NAME, nextCount);
      saveInventory(inventory);
      renderInventoryHud();
      playMazeChime('strain');
      showHint(`採集到「${WILD_STRAIN_ITEM_NAME} ×1」（${near.subtitle}，已收進背包，累計 ${nextCount}/${TOTAL_WILD_STRAINS}）。`, 4600);
      syncMazeInteractUi(true);
      return true;
    }
    if (near.type === 'relic') {
      playMazeChime('relic');
      showHint(near.inscription, 7600);
      return true;
    }
    return false;
  }

  function updateMazeInteractables(dt) {
    for (const lm of landmarkCapMats) {
      lm.mat.emissiveIntensity = lm.base * (0.86 + 0.18 * Math.sin(elapsed * 1.45 + lm.phase));
    }

    for (const item of mazeInteractables) {
      if (item.type === 'strain' && !item.collected) {
        const pulse = 0.88 + 0.16 * Math.sin(elapsed * 2.4 + item.x);
        item.halo.scale.setScalar(1.85 * pulse);
        item.haloMat.opacity = 0.42 + 0.16 * Math.sin(elapsed * 2.4 + item.x);
      } else if (item.type === 'relic') {
        item.haloMat.opacity = 0.30 + 0.12 * Math.sin(elapsed * 1.7 + item.z);
      }
    }

    const doorZ = SPEC.bossRoom.doorZ;
    if (membraneDoor.state === 'open') {
      membraneDoor.openTimer += dt;
      membraneDoor.openAmount = Math.min(1, membraneDoor.openAmount + dt * 2.6);
      const crossedToBoss = membraneDoor.openedFromSide === 'south' && player.z <= doorZ - 2.2;
      const crossedToMaze = membraneDoor.openedFromSide === 'north' && player.z >= doorZ + 2.2;
      const walkedAway = membraneDoor.openTimer > 6.5 && Math.abs(player.z - doorZ) > 1.6;
      if (crossedToBoss || crossedToMaze || walkedAway) {
        membraneDoor.state = 'closing';
        if (crossedToBoss && boss.state === 'done') {
          showHint('重返菌母之室，身後的菌膜重新凝合（靠近仍可撥開返回迷宮）。', 4200);
        } else if (crossedToMaze && boss.state === 'done') {
          showHint('穿回迷宮巢道，身後的菌膜重新凝合。', 3800);
        }
      }
    } else if (membraneDoor.state === 'closing') {
      if (Math.abs(player.z - doorZ) > 0.72) {
        membraneDoor.openAmount = Math.max(0, membraneDoor.openAmount - dt * 1.15);
        if (membraneDoor.openAmount <= 0.01) {
          membraneDoor.openAmount = 0;
          membraneDoor.state = 'closed';
        }
      }
    }
    const openT = smooth(0, 1, membraneDoor.openAmount);
    const memPulse = 0.5 + 0.5 * Math.sin(elapsed * 2.3);
    const slide = openT * 2.45;
    membraneLeft.position.x = 500 - 1.52 - slide;
    membraneRight.position.x = 500 + 1.52 + slide;
    const scaleX = lerp(1.0 + memPulse * 0.03, 0.24, openT);
    const scaleY = lerp(1.0 + memPulse * 0.02, 0.92, openT);
    membraneLeft.scale.set(scaleX, scaleY, 1);
    membraneRight.scale.set(scaleX, scaleY, 1);
    membraneDoorMat.opacity = lerp(0.58 + memPulse * 0.18, 0.08, openT);
    membraneLeft.visible = membraneDoorMat.opacity > 0.09;
    membraneRight.visible = membraneDoorMat.opacity > 0.09;

    bossSafeCircleMat.opacity = 0.56 + 0.14 * Math.sin(elapsed * 1.35);
    const alcReveal = smooth(0.05, 1.0, boss.witherProgress);
    lightShaftMat.opacity = alcReveal * (0.24 + 0.06 * Math.sin(elapsed * 0.9));
    lightShaft.visible = lightShaftMat.opacity > 0.005;
    upperPortalGlowMat.opacity = alcReveal * 0.52;
    alcoveShaftLight.intensity = alcReveal * 4.4;
    obeliskLight.intensity = alcReveal * 2.8;
    obeliskRing.rotation.y = elapsed * 0.85;
    obeliskRing.rotation.x = Math.sin(elapsed * 0.9) * 0.28;
    obeliskHaloMat.opacity = alcReveal * (0.42 + 0.14 * Math.sin(elapsed * 2.1));
    if (alcoveShieldGroup.visible) {
      alcoveShieldGroup.position.y = 1.62 + Math.sin(elapsed * 2.1) * 0.10;
      alcoveShieldGroup.rotation.y = elapsed * 0.72;
      alcoveShieldHaloMat.opacity = alcReveal * (0.48 + 0.16 * Math.sin(elapsed * 2.6));
    }

    syncMazeInteractUi(false);
  }

  if (mazeInteractBtn) {
    mazeInteractBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activateAudioOnGesture();
      handleMazeInteract();
    });
  }

  // ─── Boss Encounter State Machine, HUD & Interaction ─────────────────────
  const bossHudEl = $('boss-hud');
  const bossHpTextEl = $('boss-hp-text');
  const bossHpTrackEl = $('boss-hp-track');
  const bossHpBarEl = $('boss-hp-bar');
  const bossPhaseEl = $('boss-phase');
  const bossInteractBtn = $('boss-interact-btn');
  const bossInteractFullEl = $('boss-interact-full');
  const bossInteractShortEl = $('boss-interact-short');

  let lastBossHudSig = '';
  let lastBossInteractSig = '';
  const tmpBossCol = new THREE.Color();
  const warnCoolCol = new THREE.Color(0xeb8c34);
  const warnHotCol = new THREE.Color(0xff5a22);
  const bossRimActiveCol = new THREE.Color(0xffa03c);
  const bossRimHotCol = new THREE.Color(0xff6a2a);

  function transitionBoss(nextState) {
    const allowed = BOSS_TRANSITIONS[boss.state];
    if (!allowed || !allowed.has(nextState)) return false;
    boss.state = nextState;
    saveBossState(boss);
    return true;
  }

  function inBossEncounterZone(x, z) {
    if (x <= SPEC.maze.xThreshold) return false;
    if (z < SPEC.bossRoom.alcoveMinZ - 1.0) return false;
    // Hysteresis across the membrane door (z = SPEC.bossRoom.doorZ): enter Boss Room on crossing <= doorZ - 1.2, leave when >= doorZ + 0.5
    if (boss.state === 'active') {
      return z < SPEC.bossRoom.doorZ + 0.5;
    }
    return isInBossRoom(x, z) || z <= SPEC.bossRoom.doorZ - 1.2;
  }

  function isNearBossWall() {
    if (boss.state !== 'active' || boss.hp <= 0 || isTeleportTransitionActive()) return false;
    if (player.x <= SPEC.maze.xThreshold || Math.abs(player.x - BOSS_CENTER_X) > BOSS_WALL_HALF_W) return false;
    const distToWall = player.z - bossWallFrontZ(player.x);
    return distToWall >= -0.8 && distToWall <= BOSS_INTERACT_DIST;
  }

  function getInhibitorCount() {
    return Math.max(0, inventory.get(INHIBITOR_ITEM_NAME) || 0);
  }

  function syncBossUi(force = false) {
    const hudVisible = boss.state === 'active';
    const pct = Math.round((boss.hp / boss.maxHp) * 100);
    const cyclePos = (boss.breathTime % BOSS_BREATH_PERIOD) / BOSS_BREATH_PERIOD;
    const inhaling = boss.state === 'active' && cyclePos < 0.5;
    const phaseText = inhaling ? '吸氣・菌牆前推（注意站位）' : '吐氣・菌牆退回（可靠近削弱）';

    const hudSig = `${hudVisible}|${boss.hp}|${inhaling}`;
    if (force || hudSig !== lastBossHudSig) {
      lastBossHudSig = hudSig;
      document.body.classList.toggle('boss-hud-visible', hudVisible);
      if (bossHudEl) {
        bossHudEl.hidden = !hudVisible;
        bossHudEl.classList.toggle('inhaling', inhaling);
      }
      if (bossHpTextEl) bossHpTextEl.textContent = `HP ${boss.hp}/${boss.maxHp}`;
      if (bossHpTrackEl) bossHpTrackEl.setAttribute('aria-valuenow', String(boss.hp));
      if (bossHpBarEl) {
        bossHpBarEl.style.width = `${pct}%`;
        bossHpBarEl.style.background = boss.hp === 1
          ? 'linear-gradient(90deg, #e04422, #ff8c38)'
          : 'linear-gradient(90deg, #ff6a2a, #ffa03c)';
      }
      if (bossPhaseEl) bossPhaseEl.textContent = phaseText;
    }

    const near = isNearBossWall();
    const inhibCount = getInhibitorCount();
    const cooling = boss.actionCooldown > 0;
    const interactSig = `${near}|${inhibCount}|${cooling}|${boss.state}`;
    if (force || interactSig !== lastBossInteractSig) {
      lastBossInteractSig = interactSig;
      if (bossInteractBtn && bossInteractFullEl && bossInteractShortEl) {
        bossInteractBtn.hidden = !near;
        if (near) {
          if (inhibCount > 0) {
            bossInteractBtn.disabled = cooling;
            bossInteractBtn.classList.add('ready');
            bossInteractFullEl.textContent = cooling
              ? '抑制劑生效中…'
              : `按 E 使用・培養抑制劑（剩餘 ${inhibCount}）`;
            bossInteractShortEl.textContent = cooling
              ? '生效中…'
              : `使用抑制劑（${inhibCount}）`;
            bossInteractBtn.setAttribute(
              'aria-label',
              cooling
                ? '培養抑制劑生效中'
                : `對菌母・米塞莉亞使用培養抑制劑，目前持有 ${inhibCount} 瓶`
            );
          } else {
            bossInteractBtn.disabled = true;
            bossInteractBtn.classList.remove('ready');
            bossInteractFullEl.textContent = '需要培養抑制劑';
            bossInteractShortEl.textContent = '需要培養抑制劑';
            bossInteractBtn.setAttribute('aria-label', '需要培養抑制劑，目前無法使用');
          }
        } else {
          bossInteractBtn.disabled = false;
          bossInteractBtn.classList.remove('ready');
        }
      }
    }
  }

  function handleBossInteract() {
    if (!isNearBossWall()) return false;
    if (boss.actionCooldown > 0) return false;

    const count = getInhibitorCount();
    if (count <= 0) {
      if (boss.noItemHintCooldown <= 0) {
        boss.noItemHintCooldown = 2.0;
        showHint('需要「培養抑制劑」才能削弱菌牆——請回無菌圈東側培養槽培養「靜苔」。', 4200);
      }
      syncBossUi(true);
      return false;
    }

    // Re-entry lock + safe non-negative consumption
    boss.actionCooldown = 0.85;
    const nextCount = Math.max(0, count - 1);
    if (nextCount === 0) {
      inventory.delete(INHIBITOR_ITEM_NAME);
    } else {
      inventory.set(INHIBITOR_ITEM_NAME, nextCount);
    }
    saveInventory(inventory);
    renderInventoryHud();

    boss.hp = Math.max(0, boss.hp - 1);
    saveBossState(boss);
    boss.hitFlash = 1.0;
    const impactX = clamp(player.x, BOSS_CENTER_X - BOSS_WALL_HALF_W + 1.5, BOSS_CENTER_X + BOSS_WALL_HALF_W - 1.5);
    triggerInhibitorBurst(impactX, bossWallFrontZ(impactX));

    if (boss.hp === 0) {
      if (transitionBoss('done')) {
        boss.actionCooldown = 0;
        playInhibitorSfx(true);
        switchZoneBgm('plains');
        showHint('菌母・米塞莉亞 枯萎退去！\n北牆後方龕室已開啟——前往寶箱台座領取「活織圓盾」。', 7600);
      }
    } else {
      playInhibitorSfx(false);
      const extinguishedDesc = boss.hp === 2 ? '外翼肺囊暖光熄滅' : '中段肺囊暖光熄滅，僅剩核心明滅';
      showHint(`投出培養抑制劑！${extinguishedDesc}，菌絲牆明顯退縮（菌母 HP ${boss.hp}/${boss.maxHp}）`, 4400);
    }

    syncBossUi(true);
    return true;
  }

  if (bossInteractBtn) {
    bossInteractBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activateAudioOnGesture();
      handleBossInteract();
    });
  }

  function updateBoss(dt) {
    if (boss.actionCooldown > 0) boss.actionCooldown = Math.max(0, boss.actionCooldown - dt);
    if (boss.noItemHintCooldown > 0) boss.noItemHintCooldown = Math.max(0, boss.noItemHintCooldown - dt);
    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt * 1.45);

    // 1) Boss Room entry / exit transitions (inactive -> active <-> paused; done never re-triggers)
    const inArena = inBossEncounterZone(player.x, player.z);
    if (boss.state === 'inactive' && inArena) {
      if (transitionBoss('active')) {
        switchZoneBgm('boss');
        const hasInhib = getInhibitorCount() > 0;
        showHint(
          hasInhib
            ? '遭遇「菌母・米塞莉亞」！注意菌絲牆呼吸推進，靠近使用「培養抑制劑」削弱它。'
            : '遭遇「菌母・米塞莉亞」！菌絲牆會週期呼吸推進——需要「培養抑制劑」才能削弱它（回無菌圈培養槽培養「靜苔」）。',
          5600
        );
      }
    } else if (boss.state === 'paused' && inArena) {
      if (transitionBoss('active')) {
        switchZoneBgm('boss');
        showHint(`重返菌母之室：菌母・米塞莉亞（剩餘 HP ${boss.hp}/${boss.maxHp}）恢復呼吸。`, 4200);
      }
    } else if (boss.state === 'active' && !inArena) {
      if (transitionBoss('paused')) {
        const curZone = zoneAt(player.x, player.z);
        switchZoneBgm('plains');
        if (curZone === 'mazeDeep' || curZone === 'maze') {
          showHint(`已暫離菌母之室：遭遇暫停，菌母剩餘 HP（${boss.hp}/${boss.maxHp}）已保留。`, 4200);
        }
      }
    }

    // 2) Breathing progression, HP retreat & safe pushback through existing collision resolver
    const targetBaseZ = BOSS_BASE_Z_BY_HP[clamp(boss.hp, 0, BOSS_MAX_HP)];
    boss.frontZ = lerp(boss.frontZ, targetBaseZ, 1 - Math.exp(-dt * 4.2));

    let breathWave = 0;
    if (boss.state === 'active') {
      boss.breathTime += dt;
      const phaseRad = (boss.breathTime / BOSS_BREATH_PERIOD) * Math.PI * 2;
      breathWave = 0.5 - 0.5 * Math.cos(phaseRad); // 0 -> 1 (inhale advance 3s) -> 0 (exhale retreat 3s)
      const targetPush = breathWave * BOSS_PUSH_AMP_BY_HP[clamp(boss.hp, 0, BOSS_MAX_HP)];
      boss.breathPush = lerp(boss.breathPush, targetPush, 1 - Math.exp(-dt * 8.0));
    } else {
      // Inactive, paused or done: breathing stops advancing & eases smoothly back
      boss.breathPush = lerp(boss.breathPush, 0, 1 - Math.exp(-dt * 4.5));
      breathWave = boss.state === 'inactive' ? (0.5 - 0.5 * Math.cos(elapsed * 0.9)) * 0.22 : 0;
    }

    // Push player safely via resolveCollisions if the expanding mycelium wall reaches them inside Boss Room
    if (boss.state === 'active' && player.x > SPEC.maze.xThreshold && Math.abs(player.x - BOSS_CENTER_X) < BOSS_WALL_HALF_W + 0.55) {
      const frontFace = bossWallFrontZ(player.x);
      const wallLimitZ = frontFace + 0.56;
      if (player.z > SPEC.bossRoom.minZ - 2.0 && player.z < wallLimitZ) {
        [player.x, player.z] = resolveCollisions(player.x, wallLimitZ, player.x, player.z);
      }
    }

    // 3) 3D Mycelium Wall visual animation: warm contrast, strong breath pulse, per-segment extinguishing & victory parting
    const hpRatio = boss.hp / boss.maxHp;
    if (boss.state === 'done') {
      boss.witherProgress = Math.min(1, boss.witherProgress + dt * 0.72);
    }
    const w = smooth(0, 1, boss.witherProgress);

    // Smooth per-segment illumination (seg 2 = outer HP>=3, seg 1 = mid HP>=2, seg 0 = core HP>=1)
    const segRate = 1 - Math.exp(-dt * 4.5);
    for (let seg = 0; seg < 3; seg++) {
      const targetLit = boss.hp >= (seg + 1) ? 1.0 : 0.0;
      boss.segLit[seg] = lerp(boss.segLit[seg], targetLit, segRate);
    }

    bossGroup.position.set(BOSS_CENTER_X, 0, boss.frontZ + boss.breathPush);
    // Part wings cleanly outside x ∈ [494, 506] while keeping them inside Boss Room x ∈ [483, 517]
    const partDist = w * 6.2;
    bossLeftWing.position.x = -partDist;
    bossRightWing.position.x = partDist;
    bossLeftWing.position.z = -w * 0.9;
    bossRightWing.position.z = -w * 0.9;
    const wallScaleX = lerp(1.0, 0.62, w);
    const wallScaleY = lerp(1.0 + breathWave * 0.048, 0.72, w);
    const wallScaleZ = lerp(1.0 + breathWave * 0.14, 0.45, w);
    bossLeftWing.scale.set(wallScaleX, wallScaleY, wallScaleZ);
    bossRightWing.scale.set(wallScaleX, wallScaleY, wallScaleZ);

    // Update Fresnel rim camera position
    bossRimCamPos.copy(camera.position);

    // Dark warm plum-brown flesh body: strong value contrast against cool cyan walls, darkens on wither
    bossFleshMat.color.copy(bossFleshBaseCol).lerp(bossFleshWitherCol, clamp((1 - hpRatio) * 0.35 + w * 0.75, 0, 1));
    bossFleshMat.emissive.copy(bossFleshEmissiveCol).lerp(bossFleshFlashCol, boss.hitFlash * 0.85);
    bossFleshMat.emissiveIntensity = lerp(0.24 + hpRatio * 0.30 + breathWave * 0.16, 0.04, w) + boss.hitFlash * 0.85;

    // Update each of the 3 HP segments (sacs, Fresnel rim, nodes & node halos)
    for (let seg = 0; seg < 3; seg++) {
      const lit = boss.segLit[seg] * (1 - w);
      const segBreath = breathWave * lit;

      bossSacMats[seg].color.copy(bossSacDarkCol).lerp(bossSacActiveCol, lit);
      bossSacMats[seg].emissive.copy(bossSacEmissiveDark)
        .lerp(bossSacEmissiveActive, lit)
        .lerp(bossSacEmissiveHot, segBreath * 0.65);
      // Strong warm baseline (1.25) so still screenshots clearly show glowing warm sacs, surging to ~2.45 on inhale
      bossSacMats[seg].emissiveIntensity = lerp(0.05, 1.25 + segBreath * 1.20, lit) + boss.hitFlash * 0.95 * (1 - w);

      bossRimMats[seg].uniforms.uColor.value.copy(bossRimActiveCol).lerp(bossRimHotCol, segBreath * 0.55);
      bossRimMats[seg].uniforms.uOpacity.value = clamp(
        lit * (0.62 + segBreath * 0.52) + boss.hitFlash * 0.45 * (1 - w),
        0,
        1.15
      );

      bossNodeMats[seg].color.copy(bossNodeDarkCol).lerp(bossNodeActiveCol, lit);
      bossNodeMats[seg].emissive.copy(bossNodeEmissiveDark).lerp(bossNodeEmissiveActive, lit);
      bossNodeMats[seg].emissiveIntensity = lerp(0.04, 1.55 + segBreath * 1.15, lit) + boss.hitFlash * 0.9 * (1 - w);

      bossNodeHaloMats[seg].opacity = clamp(
        lit * (0.38 + segBreath * 0.34) + boss.hitFlash * 0.28 * (1 - w),
        0,
        0.78
      );
    }

    for (const s of bossSacs) {
      const lit = boss.segLit[s.seg] * (1 - w);
      const localBreath = boss.state === 'done'
        ? 0
        : (breathWave * 0.26 + Math.sin(elapsed * 1.9 + s.phase) * 0.045) * (0.25 + 0.75 * lit);
      const shrink = lerp(lerp(0.84, 1.0, lit), 0.40, w);
      s.mesh.scale.set(
        s.rx * (1 + localBreath * 0.46) * shrink,
        s.ry * (1 + localBreath * 0.36) * shrink,
        s.rz * (1 + localBreath * 0.88) * shrink
      );
      s.rimMesh.visible = lit > 0.02 || boss.hitFlash > 0.05;
      const pulseFactor = clamp(breathWave * 0.75 + (localBreath + 0.04) * 1.0, 0, 1);
      const glowOp = lit * (0.22 + pulseFactor * 0.30) + boss.hitFlash * 0.24 * (1 - w);
      s.glowMat.opacity = clamp(glowOp, 0, 0.58);
      s.glow.visible = s.glowMat.opacity > 0.004;
    }

    for (const n of bossNodes) {
      const lit = boss.segLit[n.seg] * (1 - w);
      const pulse = boss.state === 'done'
        ? 0.50
        : (0.72 + 0.34 * lit + Math.sin(elapsed * 2.5 + n.phase) * 0.10 * lit);
      n.mesh.scale.setScalar(pulse);
      n.halo.visible = bossNodeHaloMats[n.seg].opacity > 0.004;
      n.halo.scale.setScalar(n.haloBaseScale * pulse);
    }

    for (const bl of bossLights) {
      const lit = boss.segLit[bl.seg] * (1 - w);
      bl.light.intensity = bl.base * lit * (0.88 + breathWave * 0.72) + boss.hitFlash * 2.8 * (1 - w);
    }

    // Ground warm warning zone & curved frontier ribbon
    const showWarning = boss.state === 'active';
    warningZoneMesh.visible = showWarning;
    frontierMesh.visible = showWarning;
    if (showWarning) {
      const maxAmp = BOSS_PUSH_AMP_BY_HP[clamp(boss.hp, 1, BOSS_MAX_HP)];
      // Align texture outer warning arc (+3.57 m south of quad center) with max inhale player boundary (frontZ + maxAmp + 0.55)
      warningZoneMesh.position.set(BOSS_CENTER_X, 0.068, boss.frontZ + maxAmp - 3.0);
      tmpBossCol.copy(warnCoolCol).lerp(warnHotCol, smooth(0.20, 0.92, breathWave));
      warningZoneMat.color.copy(tmpBossCol);
      warningZoneMat.opacity = 0.22 + breathWave * 0.34;

      frontierMesh.position.set(BOSS_CENTER_X, 0, boss.frontZ + boss.breathPush);
      frontierMat.color.copy(tmpBossCol);
      frontierMat.opacity = 0.28 + breathWave * 0.34;
    }

    // Inhibitor impact burst particle simulation
    if (inhibBurstLife > 0) {
      inhibBurstLife = Math.max(0, inhibBurstLife - dt);
      const tNorm = inhibBurstLife / INHIB_BURST_DUR;
      inhibBurstMat.opacity = tNorm * 0.88;
      for (let i = 0; i < inhibBurstCount; i++) {
        const idx = i * 3;
        inhibBurstPos[idx] += inhibBurstVel[idx] * dt;
        inhibBurstPos[idx + 1] += inhibBurstVel[idx + 1] * dt;
        inhibBurstPos[idx + 2] += inhibBurstVel[idx + 2] * dt;
        inhibBurstVel[idx + 1] -= 2.4 * dt;
      }
      inhibBurstGeo.attributes.position.needsUpdate = true;
      if (inhibBurstLife <= 0) inhibBurstPoints.visible = false;
    }

    syncBossUi(false);
  }
  syncBossUi(true);

  // ─── Animation & Sensory Loop ────────────────────────────────────────────
  const frameClock = new THREE.Clock();
  const mazeFogCol = new THREE.Color(SPEC.zones.maze.fogColor);
  const bossRoomFogCol = new THREE.Color(SPEC.zones.bossRoom.fogColor);

  let elapsed = 0;
  let lastZoneKey = 'maze';

  function zoneAt(x, z) {
    if (z <= SPEC.bossRoom.doorZ - 0.5) return 'bossRoom';
    if (z <= SPEC.maze.centerZ - SPEC.maze.halfD - 1.5) return 'mazeDeep';
    return 'maze';
  }

  function floorHeightAt(x, z) {
    const stairStartZ = SPEC.bossRoom.alcoveMaxZ - 3.6;
    const stairEndZ = SPEC.bossRoom.alcoveMaxZ - 7.6;
    if (Math.abs(x - BOSS_CENTER_X) <= 2.25 && z <= stairStartZ && z >= stairEndZ) {
      const t = clamp((stairStartZ - z) / 3.68, 0, 1);
      return t * 2.4;
    }
    return 0.0;
  }

  function syncHudDisplay(zoneKey) {
    const zInfo = SPEC.zones[zoneKey];
    const zoneEl = $('hud-zone');
    zoneEl.textContent = zInfo.name;
    zoneEl.className = `zone ${zInfo.cls}`;
    $('hud-climate').textContent = `${zInfo.temp.toFixed(1)}°C／${zInfo.hum}%`;
    $('hud-vis').textContent = `${zInfo.vis} m`;
    $('hud-scent').textContent = zInfo.scent;
    const tDesc = skyClock.time;
    $('hud-sky').textContent = `${String(tDesc.hh).padStart(2, '0')}:${String(tDesc.mm).padStart(2, '0')} JST`;
    const humBar = $('hud-hum-bar');
    humBar.style.width = `${clamp(zInfo.hum, 20, 100)}%`;
    humBar.style.background = zoneKey === 'bossRoom' ? '#e8c488' : '#4cd8c8';
  }

  // Arrival transition coordination (holds full-screen cover until window load + first 3D frame)
  let resolveSceneReady = null;
  let sceneReadyResolved = false;
  const sceneReadyPromise = new Promise((res) => { resolveSceneReady = res; });

  const initialHint = arrivalFlag && arrivalFlag.dest === 'labyrinth_entry'
    ? '傳送陣光粒子消散，已抵達濃霧瀰漫的迷宮入口石室……'
    : '迷宮・入口層：北側拱門通往五色菌光巢道，南側回程傳送陣可返回遺跡挖掘場。';

  if (arrivalFlag && arrivalFlag.transition) {
    runArrivalTeleport({
      readyPromise: sceneReadyPromise,
      label: '傳送抵達・迷宮入口層',
      durationMs: 1250,
    }).then(() => {
      teleportCooldown = SPEC.teleportCircle.cooldownSec;
      syncTeleportUi(true);
      showHint(initialHint, 4800);
    });
  } else {
    clearArrivalGuardIfIdle();
    showHint(initialHint, 5200);
  }

  function tick() {
    syncViewport();
    const dt = Math.min(frameClock.getDelta(), 0.05);
    elapsed += dt;

    if (teleportCooldown > 0 && !isTeleportTransitionActive()) {
      teleportCooldown = Math.max(0, teleportCooldown - dt);
    }

    // 1) Player movement (paused while teleport transition is active)
    let mx = 0, mz = 0;
    if (!isTeleportTransitionActive()) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) mz += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) mz -= 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      mx += stickMove.x;
      mz -= stickMove.y;
    }

    const mag = Math.hypot(mx, mz);
    if (mag > 0.05) {
      const running = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(stickMove.x, stickMove.y) > 0.9;
      const speed = (running ? SPEC.runSpeed : SPEC.walkSpeed) * 0.88 * Math.min(mag, 1);
      const sx = mx / mag, sz = mz / mag;
      const dx = (Math.cos(player.yaw) * sx - Math.sin(player.yaw) * sz) * speed * dt;
      const dz = (-Math.sin(player.yaw) * sx - Math.cos(player.yaw) * sz) * speed * dt;
      [player.x, player.z] = resolveCollisions(player.x + dx, player.z + dz, player.x, player.z);
    }

    updateBoss(dt);
    updateMazeInteractables(dt);
    const distToReturnTp = Math.hypot(player.x - mzTpX, player.z - mzTpZ);
    returnTeleportCircle.update(dt, elapsed, distToReturnTp, isTeleportTransitionActive());
    syncTeleportUi(false);

    const bob = mag > 0.05 ? Math.sin(elapsed * 9.2) * 0.028 : 0;
    const floorY = floorHeightAt(player.x, player.z);
    camera.position.set(player.x, floorY + SPEC.eyeHeight + bob, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');

    // 2) Tower Clock + Spatial Fog
    skyClock.tick(dt);
    const fogColorSpace = renderer.outputColorSpace;
    spatialFogUniforms.uSpatialCamPos.value.copy(camera.position);
    mazeFogCol.getRGB(spatialFogUniforms.uMazeFogColor.value, fogColorSpace);
    bossRoomFogCol.getRGB(spatialFogUniforms.uBossRoomFogColor.value, fogColorSpace);

    const inBossRoomFog = player.z <= SPEC.bossRoom.doorZ;
    scene.fog.color.copy(inBossRoomFog ? bossRoomFogCol : mazeFogCol);
    scene.fog.density = inBossRoomFog ? SPEC.zones.bossRoom.fogDensity : SPEC.zones.maze.fogDensity;
    scene.background.copy(inBossRoomFog ? bossRoomFogCol : mazeFogCol);

    // 3) Zone change detection
    const newZone = zoneAt(player.x, player.z);
    if (newZone !== lastZoneKey) {
      if (newZone === 'mazeDeep' && lastZoneKey === 'maze') {
        showHint('步入迷宮區・菌母巢道：孢子霧更濃，留心轉角菌光冷暖變化……', 4400);
      }
      lastZoneKey = newZone;
      updateBgmHud();
    }

    updateSceneAudioMix();

    // 4) Ambient bioluminescence & dense floating spores
    for (const gm of glowMats) {
      gm.mat.opacity = gm.base * (0.82 + 0.18 * Math.sin(elapsed * 1.1 + gm.phase));
    }
    for (const bl of bioLights) {
      bl.light.intensity = bl.base * (0.86 + 0.14 * Math.sin(elapsed * 1.2 + bl.phase));
    }

    for (let i = 0; i < mazeSporeCount; i++) {
      const ph = mazeSporePhase[i];
      mazeSporePos[i * 3] += Math.sin(elapsed * 0.35 + ph) * 0.16 * dt;
      mazeSporePos[i * 3 + 1] += Math.cos(elapsed * 0.5 + ph) * 0.11 * dt;
      mazeSporePos[i * 3 + 2] += Math.sin(elapsed * 0.28 + ph * 1.4) * 0.14 * dt;
      const maxH = i >= mazeSporeBossStart ? 9.8 : 5.8;
      if (mazeSporePos[i * 3 + 1] < 0.3) mazeSporePos[i * 3 + 1] = maxH - 0.3;
      if (mazeSporePos[i * 3 + 1] > maxH) mazeSporePos[i * 3 + 1] = 0.4;
    }
    mazeSporeGeo.attributes.position.needsUpdate = true;

    // 5) HUD update & Render
    syncHudDisplay(newZone);
    renderer.render(scene, camera);
    if (!sceneReadyResolved) {
      sceneReadyResolved = true;
      if (resolveSceneReady) resolveSceneReady();
    }
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', () => syncViewport(true));
  window.addEventListener('orientationchange', () => setTimeout(() => syncViewport(true), 120));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => syncViewport(true));
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => syncViewport(true)).observe(canvas);
  }

  // Expose lightweight debug hook
  window.__floor005 = {
    page: 'labyrinth',
    player,
    setPlayer: (x, z, yaw = 0, pitch = 0.02) => {
      Object.assign(player, { x, z, yaw, pitch });
      lastZoneKey = zoneAt(x, z);
      syncTeleportUi(true);
      syncMazeInteractUi(true);
      syncBossUi(true);
    },
    get zone() { return zoneAt(player.x, player.z); },
    get boss() { return { state: boss.state, hp: boss.hp, maxHp: boss.maxHp, rewardGranted: boss.rewardGranted }; },
    get inBossRoom() { return isInBossRoom(player.x, player.z); },
    get membraneState() { return membraneDoor.state; },
    get inventory() { return Object.fromEntries(inventory); },
    get teleportCircleActivation() { return returnTeleportCircle.getActivation(); },
    previewTeleportFx,
    get worldBounds() {
      return {
        teleportCircle: SPEC.teleportCircle.maze,
        mazeGrid: SPEC.mazeGrid,
        bossRoom: SPEC.bossRoom,
      };
    },
  };

  syncTeleportUi(true);
  syncMazeInteractUi(true);
  requestAnimationFrame(tick);
}
