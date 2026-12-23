// SAO 100 Floors — Floor 005 Overworld browser prototype v0.6 (MIT)
// 卡爾路因無菌圈廣場 → 北熏蒸門 → 三帶螢光菌毯外環 → 遠北遺跡挖掘場與隱藏傳送陣
// Shared Sky (docs/shared/sky) + Shared BGM (docs/shared/audio/bgm-player.js) via relative imports.

import * as THREE from 'three';
import { AincradClock } from '../../shared/sky/sky-core.js';
import { AincradSky, loadStarData, loadPreset } from '../../shared/sky/sky-render.js';
import { BgmCrossfader } from '../../shared/audio/bgm-player.js?v=1';
import {
  loadInventory,
  saveInventory,
  loadCollectedStrains,
  saveCollectedStrains,
  consumeSpawnFlag,
  WILD_STRAIN_ITEM_NAME,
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
  matSlowdown: 0.78, // environment.yaml: move_speed_modifier_on_mat ~ -25%
  plazaRadius: 32,
  gateSouthZ: -30.5,
  gateNorthZ: -41.5,
  gateHalfW: 3.6,
  beltMinZ: -435,
  beltHalfW: 58,
  excavation: {
    minX: 29,
    maxX: 57,
    minZ: -424,
    maxZ: -381,
  },
  westExcavation: {
    minX: -54,
    maxX: -30,
    minZ: -264,
    maxZ: -230,
  },
  teleportCircle: TELEPORT_CIRCLE_SPEC,
  zones: {
    plaza: {
      name: '無菌圈・轉移門廣場',
      cls: '',
      temp: 22.0,
      hum: 28,
      vis: 92,
      scent: '乾燥石灰與微硫磺',
      fogColor: 0xd5dcd7,
      fogDensity: 0.0028,
    },
    gate: {
      name: '北熏蒸門・消毒氣室',
      cls: 'gate',
      temp: 26.5,
      hum: 68,
      vis: 28,
      scent: '硫磺蒸氣與煮醋清香',
      fogColor: 0x7a9a98,
      fogDensity: 0.036,
    },
    belt: {
      name: '螢光菌毯外環・北段遺跡',
      cls: 'wet',
      temp: 17.0,
      hum: 90,
      vis: 23,
      scent: '濕熱土腥與發酵麥糊甜味',
      fogColor: 0x1b3d42, // matches docs/shared/sky/presets/floor-005.json
      fogDensity: 0.033,
    },
    excavation: {
      name: '遺跡挖掘場',
      cls: 'excavation',
      temp: 18.2,
      hum: 82,
      vis: 26,
      scent: '碎石粉塵、潮濕木料與微弱孢子',
      fogColor: 0x1e3c40,
      fogDensity: 0.031,
    },
    excavationWest: {
      name: '西側遺跡挖掘區',
      cls: 'excavation',
      temp: 17.8,
      hum: 84,
      vis: 24,
      scent: '碎石粉塵、潮濕木樁與冷孢子氣息',
      fogColor: 0x1a3840,
      fogDensity: 0.033,
    },
  },
};

// Deterministic PRNG for consistent overworld ruin / mycelium layout
let seed = 5005;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ─── Overworld-Specific Procedural Canvas Textures ───────────────────────────
function limeSlabTexture() {
  return makeTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#e4e0d5';
    g.fillRect(0, 0, w, h);
    const cols = 4, rows = 4, cw = w / cols, ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const shade = 222 + Math.floor(rand() * 18);
        g.fillStyle = `rgb(${shade},${shade - 3},${shade - 10})`;
        const off = (r % 2) * (cw * 0.5);
        g.fillRect((c * cw + off) % w + 2, r * ch + 2, cw - 4, ch - 4);
      }
    }
    // Fine chalky dust & dry stone grain
    for (let i = 0; i < 3600; i++) {
      const v = 200 + Math.floor(rand() * 52);
      g.fillStyle = `rgba(${v},${v - 2},${v - 6},0.22)`;
      g.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand() * 3);
    }
    g.strokeStyle = 'rgba(135, 130, 118, 0.45)';
    g.lineWidth = 2;
    for (let r = 0; r <= rows; r++) {
      g.beginPath(); g.moveTo(0, r * ch); g.lineTo(w, r * ch); g.stroke();
    }
    for (let c = 0; c <= cols; c++) {
      g.beginPath(); g.moveTo(c * cw, 0); g.lineTo(c * cw, h); g.stroke();
    }
  }, [16, 16]);
}


function gravelGroundTexture(repeat = [6, 9]) {
  let s = 6311;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return makeTexture(512, 512, (g, w, h) => {
    // Damp compacted crushed limestone & silty excavation gravel
    g.fillStyle = '#4b4d49';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 190; i++) {
      const m = r();
      g.fillStyle = m < 0.52
        ? `rgba(${84 + r() * 34},${82 + r() * 30},${72 + r() * 26},0.32)`
        : m < 0.84
          ? `rgba(${52 + r() * 24},${58 + r() * 24},${56 + r() * 22},0.36)`
          : `rgba(${114 + r() * 32},${106 + r() * 28},${88 + r() * 22},0.24)`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 10 + r() * 32, 8 + r() * 24, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // Crushed gravel chips & pebbles
    for (let i = 0; i < 5200; i++) {
      const t = r();
      const v = 64 + Math.floor(r() * 84);
      g.fillStyle = t < 0.72
        ? `rgba(${v + 4},${v + 1},${v - 7},0.56)`
        : t < 0.94
          ? `rgba(${v - 18},${v - 12},${v - 10},0.48)`
          : `rgba(${68 + r() * 30},${154 + r() * 44},${142 + r() * 38},0.22)`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 1 + r() * 4.5, 0.9 + r() * 3.2, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // Faint wheelbarrow / cart wheel tracks & dust streaks
    g.strokeStyle = 'rgba(130, 124, 108, 0.18)';
    g.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      const x = r() * w;
      g.beginPath();
      g.moveTo(x, 0);
      g.quadraticCurveTo(x + (r() - 0.5) * 40, h * 0.5, x + (r() - 0.5) * 28, h);
      g.stroke();
    }
  }, repeat);
}

function woodPlankTexture(repeat = [2, 2]) {
  let s = 6427;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return makeTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#5c4632';
    g.fillRect(0, 0, w, h);
    const rows = 4;
    const rh = h / rows;
    for (let row = 0; row < rows; row++) {
      const tone = 78 + Math.floor(r() * 24);
      g.fillStyle = `rgb(${tone + 14},${tone - 4},${tone - 22})`;
      g.fillRect(0, row * rh + 1, w, rh - 2);
      for (let i = 0; i < 48; i++) {
        const y = row * rh + 2 + r() * (rh - 4);
        g.strokeStyle = r() < 0.5 ? 'rgba(42, 28, 18, 0.34)' : 'rgba(132, 106, 76, 0.22)';
        g.lineWidth = 1 + r() * 1.4;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y + (r() - 0.5) * 4);
        g.stroke();
      }
    }
    g.strokeStyle = 'rgba(26, 18, 12, 0.55)';
    g.lineWidth = 2;
    for (let row = 0; row <= rows; row++) {
      g.beginPath();
      g.moveTo(0, row * rh);
      g.lineTo(w, row * rh);
      g.stroke();
    }
  }, repeat);
}

function pitFloorTexture() {
  let s = 6551;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return makeTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#182224';
    g.fillRect(0, 0, w, h);
    // Excavated sunken ancient foundation blocks
    for (let y = 16; y < h - 16; y += 32) {
      for (let x = 16; x < w - 16; x += 48) {
        const v = 34 + Math.floor(r() * 22);
        g.fillStyle = `rgb(${v},${v + 8},${v + 10})`;
        g.fillRect(x + 2, y + 2, 42, 26);
      }
    }
    // Deep recessed perimeter shadow gradient
    const shade = g.createRadialGradient(w * 0.5, h * 0.5, w * 0.14, w * 0.5, h * 0.5, w * 0.62);
    shade.addColorStop(0.0, 'rgba(10, 18, 20, 0.18)');
    shade.addColorStop(0.7, 'rgba(6, 12, 14, 0.62)');
    shade.addColorStop(1.0, 'rgba(3, 7, 9, 0.92)');
    g.fillStyle = shade;
    g.fillRect(0, 0, w, h);
  }, [1, 1]);
}


function feltWalkwayTexture(repeat = [1, 6], borderAxis = 'x') {
  let s = 5309;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return makeTexture(512, 512, (g, w, h) => {
    // Warm oatmeal-linen sound-dampening felt that harmonizes with Sterile Ring limestone
    g.fillStyle = '#bab2a1';
    g.fillRect(0, 0, w, h);

    // Subtle longitudinal & cross woven textile banding
    for (let y = 0; y < h; y += 4) {
      const shade = 176 + Math.floor((r() - 0.5) * 14);
      g.fillStyle = `rgba(${shade},${shade - 6},${shade - 18},0.22)`;
      g.fillRect(0, y, w, 2);
    }
    for (let x = 0; x < w; x += 4) {
      const shade = 180 + Math.floor((r() - 0.5) * 14);
      g.fillStyle = `rgba(${shade},${shade - 7},${shade - 19},0.18)`;
      g.fillRect(x, 0, 2, h);
    }

    // Fine felted fiber mottling so close-up view shows organic woven cloth grain
    for (let i = 0; i < 4800; i++) {
      const v = 156 + Math.floor(r() * 44);
      g.fillStyle = `rgba(${v},${v - 6},${v - 16},0.26)`;
      const lw = 1 + r() * 4;
      const lh = 1 + r() * 3;
      g.fillRect(r() * w, r() * h, lw, lh);
    }

    // Subtle woven runner selvedge trim lines along walkway edges
    const drawTrim = (pos, thick, alpha) => {
      g.fillStyle = `rgba(122, 114, 98, ${alpha})`;
      if (borderAxis === 'x') g.fillRect(pos, 0, thick, h);
      else g.fillRect(0, pos, w, thick);
    };
    const span = borderAxis === 'x' ? w : h;
    drawTrim(0, span * 0.045, 0.24);
    drawTrim(span * 0.955, span * 0.045, 0.24);
    drawTrim(span * 0.06, span * 0.012, 0.34);
    drawTrim(span * 0.928, span * 0.012, 0.34);
  }, repeat);
}

function gateFloorTexture() {
  let s = 5413;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return makeTexture(512, 512, (g, w, h) => {
    // Slightly cooler dampened limestone pavers sized to match plaza slabs (not tiny tiles)
    g.fillStyle = '#c8c5b9';
    g.fillRect(0, 0, w, h);
    const cols = 4, rows = 4, cw = w / cols, ch = h / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const shade = 192 + Math.floor(r() * 18);
        g.fillStyle = `rgb(${shade},${shade - 2},${shade - 9})`;
        const off = (row % 2) * (cw * 0.5);
        g.fillRect((col * cw + off) % w + 3, row * ch + 3, cw - 6, ch - 6);
      }
    }
    for (let i = 0; i < 3200; i++) {
      const v = 166 + Math.floor(r() * 48);
      g.fillStyle = `rgba(${v},${v - 2},${v - 8},0.22)`;
      g.fillRect(r() * w, r() * h, 1 + r() * 3.5, 1 + r() * 3.5);
    }
    // Subtle damp vapor sheen mottling across corridor floor
    for (let i = 0; i < 45; i++) {
      g.fillStyle = `rgba(148, 168, 164, ${(0.05 + r() * 0.06).toFixed(3)})`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 18 + r() * 44, 14 + r() * 36, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(104, 106, 100, 0.48)';
    g.lineWidth = 3;
    for (let row = 0; row <= rows; row++) {
      g.beginPath(); g.moveTo(0, row * ch); g.lineTo(w, row * ch); g.stroke();
    }
    for (let col = 0; col <= cols; col++) {
      g.beginPath(); g.moveTo(col * cw, 0); g.lineTo(col * cw, h); g.stroke();
    }
  }, [2, 3]);
}


function signTexture(title, subtitle, bg = '#252c2b', fg = '#efe9d8', accent = '#b8a87e') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 160);
  g.strokeStyle = accent;
  g.lineWidth = 6;
  g.strokeRect(10, 10, 492, 140);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 44px "Noto Sans TC", "PingFang TC", sans-serif';
  g.fillText(title, 256, 66);
  g.fillStyle = accent;
  g.font = '500 22px ui-monospace, Menlo, sans-serif';
  g.fillText(subtitle, 256, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


function mistCurtainTexture() {
  let s = 5177;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);

  // Layered wispy steam plumes: richer near lower side brass nozzles, airy across mid-corridor,
  // tapering softly clear near the upper center so the hanging copper bell stays crisp.
  const puffs = [
    // Side nozzle plumes (left & right lower-mid)
    [42, 196, 86, 0.34], [214, 196, 86, 0.34],
    [66, 152, 78, 0.28], [190, 152, 78, 0.28],
    [54, 114, 66, 0.20], [202, 114, 66, 0.20],
    // Low-drifting floor-to-waist mist across the threshold
    [128, 206, 98, 0.30], [92, 178, 76, 0.24], [164, 178, 76, 0.24],
    [128, 146, 82, 0.20], [104, 116, 62, 0.13], [152, 116, 62, 0.13],
  ];
  for (let i = 0; i < 18; i++) {
    const px = 38 + r() * 180;
    const py = 96 + r() * 132;
    const rad = 36 + r() * 52;
    const edgeWeight = 0.72 + 0.55 * (Math.abs(px - 128) / 128);
    const lowWeight = clamp((py - 72) / 160, 0.15, 1.0);
    puffs.push([px, py, rad, 0.10 * edgeWeight * lowWeight]);
  }
  for (const [x, y, rad, a] of puffs) {
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(232, 244, 240, ${a.toFixed(3)})`);
    gr.addColorStop(0.5, `rgba(222, 238, 234, ${(a * 0.45).toFixed(3)})`);
    gr.addColorStop(1, 'rgba(216, 234, 230, 0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }

  // Soft perimeter feather so quad edges are completely invisible from every angle
  g.globalCompositeOperation = 'destination-in';
  const vMask = g.createLinearGradient(0, 0, 0, 256);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.16, 'rgba(255,255,255,0.28)');
  vMask.addColorStop(0.42, 'rgba(255,255,255,0.85)');
  vMask.addColorStop(0.86, 'rgba(255,255,255,1)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = vMask;
  g.fillRect(0, 0, 256, 256);

  const hMask = g.createLinearGradient(0, 0, 256, 0);
  hMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  hMask.addColorStop(0.10, 'rgba(255,255,255,1)');
  hMask.addColorStop(0.90, 'rgba(255,255,255,1)');
  hMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = hMask;
  g.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


export async function startWorld() {
  const $ = (id) => document.getElementById(id);
  const canvas = $('world');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SPEC.zones.plaza.fogColor);
  scene.fog = new THREE.FogExp2(SPEC.zones.plaza.fogColor, SPEC.zones.plaza.fogDensity);

  const computeFov = (aspect) => (aspect >= 1 ? 68 : clamp(68 + (1 - aspect) * 22, 68, 80));
  const camera = new THREE.PerspectiveCamera(68, 1, 0.25, 6500);
  camera.rotation.order = 'YXZ';

  let steamMat = null;
  let innerSteamMat = null;
  let northEntrySteamMat = null;
  let isPortrait = false;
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
    // Keep updateStyle = false so CSS (position: fixed; inset: 0; 100%/100dvh) owns display sizing on mobile Safari.
    renderer.setSize(w, h, false);
    const aspect = w / h;
    isPortrait = aspect < 1;
    camera.aspect = aspect;
    camera.fov = computeFov(aspect);
    camera.updateProjectionMatrix();
    if (steamMat) {
      steamMat.size = isPortrait ? 1.02 : 1.28;
    }
    if (innerSteamMat) {
      innerSteamMat.size = isPortrait ? 0.92 : 1.18;
    }
    if (northEntrySteamMat) {
      northEntrySteamMat.size = isPortrait ? 1.26 : 1.56;
    }
  }
  syncViewport(true);

  // Spatial lighting architecture:
  // Global hemiLight + dirLight stay at the dim humid cavern baseline (zero outerMix switching)
  // so the Glow Mat Belt is always dark cyan-teal even when viewed from the Sterile Ring / Gate.
  const hemiLight = new THREE.HemisphereLight(0x2a6a72, 0x16333a, 1.0);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0x458b94, 0.40);
  dirLight.position.set(45, 95, 35);
  scene.add(dirLight);
  scene.add(dirLight.target);

  // Spatial Sterile Ring Plaza lights (always active, physically confined to the plaza skylight
  // so the plaza stays dry & luminous white even when viewed back through the Fumigation Gate).
  const plazaSun = new THREE.SpotLight(0xfffaf0, 16.5, 86, 0.69, 0.24, 0.42);
  plazaSun.position.set(8, 46, 5);
  plazaSun.target.position.set(0, 0, 1);
  scene.add(plazaSun);
  scene.add(plazaSun.target);

  const plazaFill = new THREE.PointLight(0xfff7e8, 22.0, 42.5, 0.72);
  plazaFill.position.set(0, 15, 0);
  scene.add(plazaFill);

  const plazaNorthFill = new THREE.PointLight(0xfff8ec, 21.0, 28.5, 0.78);
  plazaNorthFill.position.set(0, 11.5, -13.5);
  scene.add(plazaNorthFill);

  const plazaSouthFill = new THREE.PointLight(0xfff6e6, 18.0, 32.0, 0.82);
  plazaSouthFill.position.set(0, 12, 18);
  scene.add(plazaSouthFill);

  // ─── Shared Sky (docs/shared/sky, relative path) ──────────────────────────
  let sky = null;
  const skyClock = new AincradClock(); // Real time (JST) by default
  let skyPreviewMode = 0; // 0: real JST, 1: night preview, 2: noon preview

  async function initSharedSky() {
    try {
      await loadStarData();
      const rawPreset = await loadPreset('../../shared/sky/presets/floor-005.json');
      // Unify the Sterile Ring skylight dome across the full hemisphere so the sky has
      // one consistent time-of-day gradient from every player position and viewing angle
      // (outer belt is physically enclosed by 3D cavern rock, so no 360 m blocked proxy ring
      // or distant crater projection disk creates position-dependent two-tone bands).
      const skyPreset = {
        ...rawPreset,
        dome: {
          ...rawPreset.dome,
          areas: [
            { shape: 'disk', center: [0, 0], radiusM: 500000, show: 'projection' },
          ],
          edgeFeatherM: 60,
          seams: 0.0,
        },
        atmosphere: {
          ...rawPreset.atmosphere,
          exposure: 0.96,
          tint: '#eef6f7',
          gradient: {
            mix: 0.30,
            day: { zenith: '#5688a8', horizon: '#cfe0e2' },
            dusk: { zenith: '#2a3e50', horizon: '#967c68' },
            night: { zenith: '#07131c', horizon: '#122a33' },
          },
        },
        fog: {
          ...rawPreset.fog,
          color: null, // derive natural time-of-day horizon haze rather than dark cavern #1b3d42
          horizonHaze: 0.45,
        },
      };
      sky = new AincradSky({ renderer, scene, camera, preset: skyPreset });
    } catch (err) {
      console.warn('[floor-005] Shared sky fallback:', err);
    }
  }
  initSharedSky();

  // ─── Colliders Registry ───────────────────────────────────────────────────
  const boxColliders = [];    // { minX, maxX, minZ, maxZ }
  const circleColliders = []; // { x, z, r }
  const addBoxCollider = (cx, cz, sx, sz) => {
    boxColliders.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2 });
  };
  const addCircleCollider = (x, z, r) => circleColliders.push({ x, z, r });

  // ─── Shared Materials ─────────────────────────────────────────────────────
  const limeFloorTex = limeSlabTexture();
  const limeWallTex = limeWallTexture();
  // Subtle baked daylight sky-bounce on Sterile Ring limestone keeps shaded courtyard faces crisp dry white.
  const limeFloorMat = new THREE.MeshStandardMaterial({
    map: limeFloorTex,
    emissive: 0xfff8ec,
    emissiveMap: limeFloorTex,
    emissiveIntensity: 0.22,
    roughness: 0.88,
    metalness: 0.02,
  });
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
  // Transitional corridor materials for the Fumigation Gate (dimmer & damper than the sunlit plaza)
  const gateFloorTex = gateFloorTexture();
  const gateFloorMat = new THREE.MeshStandardMaterial({
    map: gateFloorTex,
    emissive: 0xd8d4c8,
    emissiveMap: gateFloorTex,
    emissiveIntensity: 0.06,
    roughness: 0.84,
    metalness: 0.03,
  });
  const gateWallMat = new THREE.MeshStandardMaterial({
    map: limeWallTex,
    emissive: 0xc8c8c0,
    emissiveMap: limeWallTex,
    emissiveIntensity: 0.04,
    roughness: 0.88,
    metalness: 0.04,
  });
  const gateTrimMat = new THREE.MeshStandardMaterial({
    color: 0xb8b3a6,
    emissive: 0x9c988d,
    emissiveIntensity: 0.04,
    roughness: 0.80,
  });
  const feltNorthTex = feltWalkwayTexture([1, 6], 'x');
  const feltEastTex = feltWalkwayTexture([4, 1], 'y');
  const feltMat = new THREE.MeshStandardMaterial({
    map: feltNorthTex,
    emissive: 0xd8d0be,
    emissiveMap: feltNorthTex,
    emissiveIntensity: 0.16,
    roughness: 0.95,
  });
  const feltEastMat = new THREE.MeshStandardMaterial({
    map: feltEastTex,
    emissive: 0xd8d0be,
    emissiveMap: feltEastTex,
    emissiveIntensity: 0.16,
    roughness: 0.95,
  });
  const roofSlateMat = new THREE.MeshStandardMaterial({
    color: 0x5c6362,
    emissive: 0x2b3130,
    emissiveIntensity: 0.15,
    roughness: 0.82,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb38e52, metalness: 0.78, roughness: 0.34 });
  const warmLampMat = new THREE.MeshBasicMaterial({ color: 0xfff0cc });
  const ruinGroundTex = dampRuinGroundTexture();
  const outerGroundTex = ruinGroundTex.clone();
  outerGroundTex.repeat.set(28, 60);
  outerGroundTex.needsUpdate = true;
  const ruinGroundMat = new THREE.MeshStandardMaterial({
    map: outerGroundTex,
    emissive: 0x8cc8c4,
    emissiveMap: outerGroundTex,
    emissiveIntensity: 0.72,
    roughness: 0.68,
    metalness: 0.06,
  });
  const ruinWallMat = new THREE.MeshStandardMaterial({ map: ruinStoneTexture(), roughness: 0.92, metalness: 0.05 });

  // ─── 1. Sterile Ring Plaza (無菌圈廣場) ──────────────────────────────────
  // Solid raised limestone plinth (top y = 0.08, 8 cm above outerGround y = 0) prevents mobile Z-fighting.
  const plazaDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(SPEC.plazaRadius + 0.8, SPEC.plazaRadius + 1.0, 0.16, 64),
    limeFloorMat
  );
  plazaDisc.position.y = 0.0;
  scene.add(plazaDisc);

  // Quiet felt-lined walkways inside the Sterile Ring with clean limestone curbs & gate landing transition
  const northWalk = new THREE.Mesh(new THREE.BoxGeometry(5.36, 0.023, 27.6), feltMat);
  northWalk.position.set(0, 0.0795, -14.8);
  scene.add(northWalk);

  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.027, 24.0), limeTrimMat);
    curb.position.set(side * 2.8, 0.0815, -16.6);
    scene.add(curb);
  }

  // Full-corridor limestone threshold landing bridging northWalk (z=-28.6) into gateFloor (z=-29.5)
  const plazaThresholdTex = gateFloorTex.clone();
  plazaThresholdTex.needsUpdate = true;
  plazaThresholdTex.repeat.set(2, 0.25);
  const plazaThresholdMat = new THREE.MeshStandardMaterial({
    map: plazaThresholdTex,
    color: 0xdedad0,
    emissive: 0xebe6da,
    emissiveMap: plazaThresholdTex,
    emissiveIntensity: 0.16,
    roughness: 0.84,
    metalness: 0.02,
  });
  const southGateThreshold = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.027, 0.90), plazaThresholdMat);
  southGateThreshold.position.set(0, 0.0815, -29.05);
  scene.add(southGateThreshold);

  const southThresholdBarMat = new THREE.MeshStandardMaterial({
    color: 0xa69474,
    emissive: 0x5c5240,
    emissiveIntensity: 0.14,
    roughness: 0.52,
    metalness: 0.38,
  });
  const gateSouthBar = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.020, 0.16), southThresholdBarMat);
  gateSouthBar.position.set(0, 0.098, -29.50);
  scene.add(gateSouthBar);

  // East felt walkway starts flush outside northWalk's east curb (zero coplanar overlap)
  const eastWalk = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.023, 3.4), feltEastMat);
  eastWalk.position.set(10.22, 0.0795, -4);
  scene.add(eastWalk);

  for (const ez of [-5.8, -2.2]) {
    const eCurb = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.027, 0.20), limeTrimMat);
    eCurb.position.set(10.22, 0.0815, ez);
    scene.add(eCurb);
  }

  // Circular 6 m lime-white perimeter wall (with North opening for Fumigation Gate)
  const wallSegs = 40;
  const openHalfAngle = Math.asin((SPEC.gateHalfW + 0.9) / SPEC.plazaRadius);
  for (let i = 0; i < wallSegs; i++) {
    const a0 = (i / wallSegs) * Math.PI * 2;
    const a1 = ((i + 1) / wallSegs) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    // North is -Z -> angle around PI (x = sin(a)*R, z = cos(a)*R => north at a = PI)
    const distFromNorth = Math.abs(Math.atan2(Math.sin(am - Math.PI), Math.cos(am - Math.PI)));
    if (distFromNorth < openHalfAngle) continue;

    const segLen = 2 * SPEC.plazaRadius * Math.sin((a1 - a0) * 0.5) + 0.45;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(segLen, 6.2, 1.4), limeWallMat);
    wall.position.set(Math.sin(am) * SPEC.plazaRadius, 3.1, Math.cos(am) * SPEC.plazaRadius);
    wall.rotation.y = am;
    scene.add(wall);

    // Capstone & buttress pilaster every second segment
    const cap = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.1, 0.45, 1.75), limeTrimMat);
    cap.position.set(Math.sin(am) * SPEC.plazaRadius, 6.35, Math.cos(am) * SPEC.plazaRadius);
    cap.rotation.y = am;
    scene.add(cap);

    if (i % 2 === 0) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.6, 1.9), limeTrimMat);
      pilaster.position.set(Math.sin(a0) * (SPEC.plazaRadius - 0.1), 3.3, Math.cos(a0) * (SPEC.plazaRadius - 0.1));
      pilaster.rotation.y = a0;
      scene.add(pilaster);
    }
  }

  // Sealed South Fumigation Gate facade (visual symmetry matching lore: N/S gates)
  const southGate = new THREE.Group();
  southGate.position.set(0, 0, SPEC.plazaRadius - 0.4);
  const sLintel = new THREE.Mesh(new THREE.BoxGeometry(10.5, 7.6, 2.2), limeWallMat);
  sLintel.position.y = 3.8;
  southGate.add(sLintel);
  const sDoor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.8, 2.4), new THREE.MeshStandardMaterial({ color: 0x6f6a60, roughness: 0.85 }));
  sDoor.position.y = 2.4;
  southGate.add(sDoor);
  const sSign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.25), new THREE.MeshBasicMaterial({ map: signTexture('南熏蒸門（檢修中）', 'SOUTH FUMIGATION GATE') }));
  sSign.position.set(0, 5.9, -1.16);
  sSign.rotation.y = Math.PI;
  southGate.add(sSign);
  scene.add(southGate);

  // Transfer Gate (轉移門) at origin (0, 0)
  const gateGroup = new THREE.Group();
  const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.3, 0.35, 32), limeTrimMat);
  dais1.position.y = 0.175;
  gateGroup.add(dais1);
  const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 4.0, 0.25, 32), limeFloorMat);
  dais2.position.y = 0.47;
  gateGroup.add(dais2);
  for (const sx of [-3.1, 3.1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.8, 0.95), limeWallMat);
    pylon.position.set(sx, 3.3, 0);
    gateGroup.add(pylon);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.2, 1.15), brassMat);
    fin.position.set(sx, 3.3, 0);
    gateGroup.add(fin);
    addCircleCollider(sx, 0, 0.72);
  }
  const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.7, 1.15), limeTrimMat);
  gateBeam.position.set(0, 6.25, 0);
  gateGroup.add(gateBeam);

  const portalRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.14, 12, 48),
    new THREE.MeshBasicMaterial({ color: 0x9de6f5 })
  );
  portalRing.position.set(0, 3.35, 0);
  gateGroup.add(portalRing);

  const portalVeil = new THREE.Mesh(
    new THREE.CircleGeometry(2.22, 36),
    new THREE.MeshBasicMaterial({ color: 0xbaf0fa, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
  );
  portalVeil.position.set(0, 3.35, 0);
  gateGroup.add(portalVeil);
  scene.add(gateGroup);

  // Culture Hall (培養槽大廳) — East-Northeast of plaza
  function buildCultureHall(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = -Math.PI / 2 - 0.18;

    const body = new THREE.Mesh(new THREE.BoxGeometry(13, 6.4, 8.2), limeWallMat);
    body.position.y = 3.2;
    g.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.65, 8.8), roofSlateMat);
    roof.position.y = 6.65;
    g.add(roof);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 3.2, 10), limeTrimMat);
    chimney.position.set(4.5, 8.1, -1.8);
    g.add(chimney);

    // Viewing bay windows with glowing culture vat silhouettes
    const bayMat = new THREE.MeshBasicMaterial({ color: 0x2a3335 });
    const vatMat = new THREE.MeshBasicMaterial({ color: 0xffe0a6 });
    for (const bx of [-3.6, 0, 3.6]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 0.25), bayMat);
      frame.position.set(bx, 2.7, 4.12);
      g.add(frame);
      const vat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.9, 12), vatMat);
      vat.position.set(bx, 2.55, 4.22);
      g.add(vat);
    }

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.55),
      new THREE.MeshBasicMaterial({ map: signTexture('培養槽大廳', 'CULTURE HALL · STERILE VATS') })
    );
    sign.position.set(0, 5.15, 4.18);
    g.add(sign);

    scene.add(g);
    addBoxCollider(x, z, 9.2, 13.4);
  }
  buildCultureHall(20.5, -10.5);

  // Interactive Culture Vat (可互動培養槽) in front of Culture Hall
  const CULTURE_VAT_POS = { x: 13.4, z: -10.5 };
  const CULTURE_INTERACT_RADIUS = 2.5;
  const CULTURE_DURATION_SEC = 20;
  const CULTURE_STRAINS = [
    {
      id: 'stillmoss',
      name: '靜苔',
      product: '培養抑制劑',
      desc: '外環北隘口岩縫採集・清除堵塞通道菌毯（原設 12 小時）',
      hex: '#38d49c',
      liquidColor: 0x38d49c,
      emissiveColor: 0x1ea878,
    },
    {
      id: 'glowcup',
      name: '螢盞菌',
      product: '菌燈油',
      desc: '螢光菌毯外環採集・穩定冷光照明燃料（原設 4 小時）',
      hex: '#4ef0e0',
      liquidColor: 0x4ef0e0,
      emissiveColor: 0x22d0c4,
    },
    {
      id: 'rustthread',
      name: '鐵鏽絲',
      product: '礦脈探測液',
      desc: '遺物挖掘場 D1–D2 採集・顯示 20 m 內金屬礦點（原設 8 小時）',
      hex: '#e89b48',
      liquidColor: 0xe89b48,
      emissiveColor: 0xc86e20,
    },
  ];
  const CULTURE_IDLE_LIQUID_COL = new THREE.Color(0x9db8b0);
  const CULTURE_IDLE_EMISSIVE_COL = new THREE.Color(0x365c56);
  const CULTURE_IDLE_RING_COL = new THREE.Color(0x6c8a84);

  function buildInteractiveCultureVat(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0.08, z);
    g.rotation.y = -Math.PI / 2 + 0.48;

    // Limestone plinth & brass collar
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.06, 0.34, 24), limeTrimMat);
    plinth.position.y = 0.17;
    g.add(plinth);
    const lowerCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.82, 0.18, 24), brassMat);
    lowerCollar.position.y = 0.43;
    g.add(lowerCollar);

    // Glowing culture liquid column & bright top meniscus (animated in tick)
    const liquidMat = new THREE.MeshStandardMaterial({
      color: CULTURE_IDLE_LIQUID_COL.clone(),
      emissive: CULTURE_IDLE_EMISSIVE_COL.clone(),
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88,
    });
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.0, 24), liquidMat);
    liquid.position.y = 0.52 + 0.28;
    liquid.scale.y = 0.56;
    g.add(liquid);

    const meniscusMat = new THREE.MeshStandardMaterial({
      color: 0xdffaf2,
      emissive: CULTURE_IDLE_EMISSIVE_COL.clone(),
      emissiveIntensity: 0.78,
      roughness: 0.18,
      metalness: 0.05,
    });
    const meniscus = new THREE.Mesh(new THREE.CylinderGeometry(0.568, 0.568, 0.045, 24), meniscusMat);
    meniscus.position.y = 0.52 + 0.56;
    g.add(meniscus);

    // Translucent glass vat wall
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdff5f0,
      emissive: 0x3b5854,
      emissiveIntensity: 0.08,
      roughness: 0.12,
      metalness: 0.16,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 1.72, 24), glassMat);
    glass.position.y = 1.38;
    g.add(glass);

    // Brass frame struts, top lid & glowing status ring
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.82, 8), brassMat);
      strut.position.set(Math.cos(a) * 0.71, 1.38, Math.sin(a) * 0.71);
      g.add(strut);
    }
    const upperCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.77, 0.74, 0.18, 24), brassMat);
    upperCollar.position.y = 2.28;
    g.add(upperCollar);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), brassMat);
    dome.position.y = 2.36;
    g.add(dome);

    const statusRingMat = new THREE.MeshStandardMaterial({
      color: CULTURE_IDLE_RING_COL.clone(),
      emissive: CULTURE_IDLE_RING_COL.clone(),
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.2,
    });
    const statusRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.036, 10, 32), statusRingMat);
    statusRing.rotation.x = Math.PI / 2;
    statusRing.position.y = 2.28;
    g.add(statusRing);

    // Overhead signboard「培養槽」(readable from both front & back)
    for (const sx of [-0.62, 0.62]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 8), brassMat);
      post.position.set(sx, 2.62, 0);
      g.add(post);
    }
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.62, 0.08), roofSlateMat);
    signBack.position.set(0, 3.04, 0);
    g.add(signBack);
    const vatSignMat = new THREE.MeshBasicMaterial({
      map: signTexture('培養槽', 'CULTURE VAT · STERILE', '#1e2829', '#eef4ee', '#5ce8cf'),
    });
    const signFront = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.56), vatSignMat);
    signFront.position.set(0, 3.04, 0.046);
    g.add(signFront);
    const signRear = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.56), vatSignMat);
    signRear.position.set(0, 3.04, -0.046);
    signRear.rotation.y = Math.PI;
    g.add(signRear);

    scene.add(g);
    addCircleCollider(x, z, 0.85);
    return { liquid, liquidMat, meniscus, meniscusMat, statusRingMat };
  }
  const vatVisuals = buildInteractiveCultureVat(CULTURE_VAT_POS.x, CULTURE_VAT_POS.z);

  // Titration Hall (滴定廳・藥劑師公會) — East-Southeast of plaza
  function buildTitrationHall(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = -Math.PI / 2 + 0.35;

    const body = new THREE.Mesh(new THREE.BoxGeometry(10.8, 5.6, 7.2), limeWallMat);
    body.position.y = 2.8;
    g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.4, 4), roofSlateMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 6.75;
    g.add(roof);

    for (const wx of [-3.0, 3.0]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.1), warmLampMat);
      win.position.set(wx, 2.7, 3.63);
      g.add(win);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x5c4c3c, roughness: 0.85 }));
    door.position.set(0, 1.6, 3.62);
    g.add(door);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.4),
      new THREE.MeshBasicMaterial({ map: signTexture('滴定廳', 'TITRATION HALL · APOTHECARY') })
    );
    sign.position.set(0, 4.55, 3.66);
    g.add(sign);

    scene.add(g);
    addBoxCollider(x, z, 8.6, 10.6);
  }
  buildTitrationHall(18.5, 13.5);

  // Logout Monolith (登出石碑 — quiet small Easter egg volume at West edge; no HUD CTA, no big banner)
  (function buildLogoutMonolith(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = Math.PI / 2 - 0.14;

    const grayStone = new THREE.MeshStandardMaterial({ color: 0x7c8080, roughness: 0.92, metalness: 0.04 });
    const darkRecess = new THREE.MeshStandardMaterial({ color: 0x434849, roughness: 0.85 });
    const buttonStone = new THREE.MeshStandardMaterial({ color: 0x9aa09e, roughness: 0.65, metalness: 0.12 });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.36, 1.45), limeTrimMat);
    plinth.position.y = 0.18;
    g.add(plinth);

    const stele = new THREE.Mesh(new THREE.BoxGeometry(1.42, 4.15, 0.68), grayStone);
    stele.position.y = 2.36;
    g.add(stele);

    // Subtle recessed circular button on front face
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.08, 24), darkRecess);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 1.48, 0.34);
    g.add(rim);

    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 24), buttonStone);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, 1.48, 0.37);
    g.add(btn);

    scene.add(g);
    addBoxCollider(x, z, 1.9, 2.3);
  })(-21.5, -4.5);

  // Sterile Ring Stone Lanterns along the walkway & plaza rim
  const lanternCoords = [
    [-4.8, -10], [4.8, -10], [-4.8, -22], [4.8, -22],
    [-12, 8], [10, 4], [-14, -15],
  ];
  for (const [lx, lz] of lanternCoords) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 3.2, 8), limeTrimMat);
    post.position.set(lx, 1.6, lz);
    scene.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), warmLampMat);
    bulb.position.set(lx, 3.35, lz);
    scene.add(bulb);
    addCircleCollider(lx, lz, 0.38);
  }

  // ─── 2. North Fumigation Gate (北熏蒸門) ─────────────────────────────────
  const fGate = new THREE.Group();
  const gateMidZ = (SPEC.gateSouthZ + SPEC.gateNorthZ) * 0.5; // -36
  const gateLen = Math.abs(SPEC.gateNorthZ - SPEC.gateSouthZ); // 11 m

  // Dry-to-damp threshold slab inside the corridor (top y = 0.10: cleanly above plazaDisc 0.08 & outerGround 0.00)
  const gateFloor = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.18, gateLen + 2), gateFloorMat);
  gateFloor.position.set(0, 0.01, gateMidZ);
  fGate.add(gateFloor);

  // North exit threshold bar & weathered damp step apron (smoothly steps gateFloor y=0.10 -> step y=0.08 -> flagstones y=0.065)
  const northThresholdBarMat = new THREE.MeshStandardMaterial({
    color: 0x6f7c78,
    emissive: 0x2a3b3b,
    emissiveIntensity: 0.30,
    roughness: 0.58,
    metalness: 0.32,
  });
  const gateNorthBar = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.020, 0.16), northThresholdBarMat);
  gateNorthBar.position.set(0, 0.098, -42.50);
  fGate.add(gateNorthBar);

  const northStepTex = flagstoneTexture([3, 1]);
  const northStepMat = new THREE.MeshStandardMaterial({
    map: northStepTex,
    color: 0xbfc8c6,
    emissive: 0x4c7072,
    emissiveMap: northStepTex,
    emissiveIntensity: 0.38,
    roughness: 0.64,
    metalness: 0.07,
  });
  const northExitStep = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.12, 1.05), northStepMat);
  northExitStep.position.set(0, 0.020, -43.025);
  fGate.add(northExitStep);

  // Twin heavy gate walls & watch towers flanking the corridor
  for (const side of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.4, 8.6, gateLen + 1.2), gateWallMat);
    tower.position.set(side * 6.0, 4.3, gateMidZ);
    fGate.add(tower);
    addBoxCollider(side * 6.0, gateMidZ, 3.4, gateLen + 1.2);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.5, gateLen + 1.5), gateTrimMat);
    trim.position.set(side * 6.0, 8.75, gateMidZ);
    fGate.add(trim);

    // Brass steam pipes lining the inside of the fumigation corridor
    for (const pz of [-32.5, -36, -39.5]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.8, 8), brassMat);
      pipe.position.set(side * 4.22, 2.4, pz);
      fGate.add(pipe);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.35, 8), brassMat);
      nozzle.rotation.z = side * Math.PI / 2;
      nozzle.position.set(side * 4.02, 1.35, pz);
      fGate.add(nozzle);
    }
  }

  // Overhead corridor roof & lintel arches
  const gateRoof = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.4, gateLen + 1.0), gateWallMat);
  gateRoof.position.set(0, 6.2, gateMidZ);
  fGate.add(gateRoof);

  const northGateSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.5),
    new THREE.MeshBasicMaterial({ map: signTexture('北熏蒸門', 'NORTH FUMIGATION GATE · STERILE BOUNDARY') })
  );
  northGateSign.position.set(0, 6.25, SPEC.gateSouthZ + 0.55);
  fGate.add(northGateSign);

  const outerGateSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.5),
    new THREE.MeshBasicMaterial({ map: signTexture('無菌圈入口', 'STERILE RING · FUMIGATION CHAMBER', '#1a2b2d', '#d6f0ea', '#5ce8cf') })
  );
  outerGateSign.position.set(0, 6.25, SPEC.gateNorthZ - 0.55);
  outerGateSign.rotation.y = Math.PI;
  fGate.add(outerGateSign);

  // Hanging copper disinfection bell inside the gate
  const bellGeo = new THREE.LatheGeometry(
    [[0, 0.45], [0.12, 0.42], [0.22, 0.28], [0.28, 0.1], [0.35, 0]].map(([r, y]) => new THREE.Vector2(r, y)),
    16
  );
  const gateBell = new THREE.Mesh(bellGeo, brassMat);
  gateBell.position.set(0, 4.75, gateMidZ);
  fGate.add(gateBell);
  const bellRope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), brassMat);
  bellRope.position.set(0, 5.4, gateMidZ);
  fGate.add(bellRope);

  const gateLight = new THREE.PointLight(0xffdfaa, 2.8, 13.5, 1.3);
  gateLight.position.set(0, 5.1, gateMidZ);
  fGate.add(gateLight);
  scene.add(fGate);

  // Steam / Mist particle curtain inside the Fumigation Gate
  // Two-layer design: ambient nozzle curtain + inner sightline enveloping mist that intensifies inside the chamber
  const steamTex = softRadialTexture(
    'rgba(224, 238, 234, 0.62)',
    'rgba(216, 232, 228, 0)',
    0.42,
    'rgba(220, 235, 231, 0.30)'
  );
  const steamCount = 128;
  const steamGeo = new THREE.BufferGeometry();
  const steamPos = new Float32Array(steamCount * 3);
  const steamVel = new Float32Array(steamCount);
  const pickSteamX = () => {
    if (rand() < 0.54) {
      const side = rand() < 0.5 ? -1 : 1;
      return side * (1.15 + rand() * 2.55);
    }
    return (rand() - 0.5) * 3.4;
  };
  for (let i = 0; i < steamCount; i++) {
    steamPos[i * 3] = pickSteamX();
    steamPos[i * 3 + 1] = 0.2 + rand() * 3.8;
    steamPos[i * 3 + 2] = SPEC.gateNorthZ + 0.35 + rand() * (gateLen - 0.7);
    steamVel[i] = 0.42 + rand() * 0.72;
  }
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  steamMat = new THREE.PointsMaterial({
    map: steamTex,
    color: 0xc2d8d2,
    size: isPortrait ? 1.02 : 1.28,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const steamParticles = new THREE.Points(steamGeo, steamMat);
  scene.add(steamParticles);

  // Inner enveloping disinfection mist: focused along the center sightline, fades in smoothly as the player enters
  const innerSteamCount = 96;
  const innerSteamGeo = new THREE.BufferGeometry();
  const innerSteamPos = new Float32Array(innerSteamCount * 3);
  const innerSteamVel = new Float32Array(innerSteamCount);
  const pickInnerSteamX = () => {
    if (rand() < 0.68) {
      return (rand() - 0.5) * 3.2;
    }
    const side = rand() < 0.5 ? -1 : 1;
    return side * (1.3 + rand() * 2.1);
  };
  for (let i = 0; i < innerSteamCount; i++) {
    innerSteamPos[i * 3] = pickInnerSteamX();
    innerSteamPos[i * 3 + 1] = 0.3 + rand() * 3.3;
    innerSteamPos[i * 3 + 2] = SPEC.gateNorthZ + 0.8 + rand() * (gateLen - 1.6);
    innerSteamVel[i] = 0.36 + rand() * 0.64;
  }
  innerSteamGeo.setAttribute('position', new THREE.BufferAttribute(innerSteamPos, 3));
  innerSteamMat = new THREE.PointsMaterial({
    map: steamTex,
    color: 0xcfe2dc,
    size: isPortrait ? 0.92 : 1.18,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const innerSteamParticles = new THREE.Points(innerSteamGeo, innerSteamMat);
  innerSteamParticles.visible = false;
  scene.add(innerSteamParticles);

  // North entrance spill steam: warm corridor vapor spilling across the north threshold into the
  // cool cavern so approaching the Fumigation Gate from the Glow Mat Belt clearly shows active mist
  // without washing out or blocking the doorway frame, brass pipes, copper bell, or plaza beyond.
  const northEntrySteamCount = 72;
  const northEntrySteamGeo = new THREE.BufferGeometry();
  const northEntrySteamPos = new Float32Array(northEntrySteamCount * 3);
  const northEntrySteamVel = new Float32Array(northEntrySteamCount);
  const pickNorthEntryX = () => {
    if (rand() < 0.56) {
      const side = rand() < 0.5 ? -1 : 1;
      return side * (1.05 + rand() * 2.55);
    }
    return (rand() - 0.5) * 3.5;
  };
  for (let i = 0; i < northEntrySteamCount; i++) {
    northEntrySteamPos[i * 3] = pickNorthEntryX();
    northEntrySteamPos[i * 3 + 1] = 0.16 + rand() * 3.85;
    northEntrySteamPos[i * 3 + 2] = SPEC.gateNorthZ - 1.7 + rand() * 6.0; // -43.2 .. -37.2
    northEntrySteamVel[i] = 0.34 + rand() * 0.58;
  }
  northEntrySteamGeo.setAttribute('position', new THREE.BufferAttribute(northEntrySteamPos, 3));
  northEntrySteamMat = new THREE.PointsMaterial({
    map: steamTex,
    color: 0x8fb5b0,
    size: isPortrait ? 1.26 : 1.56,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const northEntrySteamParticles = new THREE.Points(northEntrySteamGeo, northEntrySteamMat);
  scene.add(northEntrySteamParticles);

  // Symmetrical low-density doorway mist veils near north & south brass nozzles:
  // softly reveal corridor vapor against both the bright sunlit plaza and the dark cavern
  // while fading smoothly on camera proximity and inside-gate depth (zero flat-plane pop).
  const mistVeilTex = mistCurtainTexture();
  const mistVeils = [
    { z: -39.0, baseOpacity: 0.34, driftPhase: 0.0 },
    { z: -33.0, baseOpacity: 0.24, driftPhase: 2.1 },
  ].map((cfg) => {
    const mat = new THREE.MeshBasicMaterial({
      map: mistVeilTex,
      color: 0x8fb5b0,
      transparent: true,
      opacity: cfg.baseOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 5.4), mat);
    mesh.position.set(0, 2.65, cfg.z);
    scene.add(mesh);
    return { ...cfg, mat, mesh };
  });

  // ─── 3. Glow Mat Belt Outer Ring Segment (螢光菌毯外環・大尺度三帶遺跡區) ──
  // Continuous subdivided base ground covering extended outer belt (x ±58, z -435) and plaza exterior (zero void gaps)
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(240, 520, 32, 64), ruinGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.set(0, 0, -205);
  scene.add(outerGround);

  // Shared unit geometries for extended wilderness architecture & props (minimal GPU/draw overhead)
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const unitColGeo = new THREE.CylinderGeometry(0.8, 1.0, 1.0, 10);
  const sharedPatchGeo = new THREE.PlaneGeometry(2, 2);
  const instDummy = new THREE.Object3D();

  // Meandering main road centerline across the 393 m outer belt (z -43.4 .. -426)
  const BELT_ROAD_WAYPOINTS = [
    [-106, 1.1],
    [-146, 0.0],
    [-178, -4.0],
    [-215, 11.5],
    [-248, -11.0],
    [-285, -17.0],
    [-320, 7.5],
    [-355, -9.5],
    [-388, 13.5],
    [-412, 8.0],
    [-426, 4.0],
  ];
  function beltRoadX(z) {
    if (z >= -106) return Math.sin((z + 43) * 0.055) * 3.4;
    for (let i = 0; i < BELT_ROAD_WAYPOINTS.length - 1; i++) {
      const [z0, x0] = BELT_ROAD_WAYPOINTS[i];
      const [z1, x1] = BELT_ROAD_WAYPOINTS[i + 1];
      if (z <= z0 && z >= z1) {
        const t = (z0 - z) / (z0 - z1);
        const s = t * t * (3 - 2 * t);
        return x0 + (x1 - x0) * s;
      }
    }
    return BELT_ROAD_WAYPOINTS[BELT_ROAD_WAYPOINTS.length - 1][1];
  }

  // Cracked damp ruin flagstones forming the north road out of the gate (top y = 0.065, cleanly above outerGround & glow patches)
  const flagstoneTex = flagstoneTexture([1, 1]);
  const flagstoneMat = new THREE.MeshStandardMaterial({
    map: flagstoneTex,
    emissive: 0x528286,
    emissiveMap: flagstoneTex,
    emissiveIntensity: 0.56,
    roughness: 0.56,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  for (let z = -43.4, i = 0; z >= -106; z -= 3.2, i++) {
    const curveX = beltRoadX(z);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.8 + rand() * 1.1, 0.11, 2.3 + rand() * 0.4), flagstoneMat);
    slab.position.set(curveX + (rand() - 0.5) * 0.4, 0.01 + (i % 4) * 0.003, z);
    slab.rotation.y = (rand() - 0.5) * 0.12;
    scene.add(slab);
  }

  // Instanced extended meandering flagstones (z -109.2..-426) + lateral spurs (single draw call)
  const extFlagSpecs = [];
  for (let z = -109.2; z >= -426; z -= 3.4) {
    const cx = beltRoadX(z);
    const nx = beltRoadX(z - 2.0);
    const tangentYaw = Math.atan2(nx - cx, -2.0);
    extFlagSpecs.push({
      x: cx + (rand() - 0.5) * 0.65,
      z,
      sx: 3.4 + rand() * 1.25,
      sy: 0.10,
      sz: 2.15 + rand() * 0.5,
      ry: -tangentYaw + (rand() - 0.5) * 0.18,
      yOff: (extFlagSpecs.length % 4) * 0.003,
    });
  }
  // Westward stepping flagstones into near-belt outer ruins (x -14..-50, z ~ -118)
  for (let x = -14; x >= -50; x -= 4.2) {
    const zCurve = -118 + Math.sin(x * 0.09) * 7.5;
    extFlagSpecs.push({
      x,
      z: zCurve + (rand() - 0.5) * 0.9,
      sx: 2.6 + rand() * 0.8,
      sy: 0.10,
      sz: 2.2 + rand() * 0.6,
      ry: (rand() - 0.5) * 0.35,
      yOff: (extFlagSpecs.length % 4) * 0.003,
    });
  }
  // West branch spur from main road (-11, -248) into West Second Excavation Site (-30, -247)
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    extFlagSpecs.push({
      x: lerp(-11.0, -29.2, t) + (rand() - 0.5) * 0.35,
      z: lerp(-248.0, -247.0, t) + Math.sin(t * Math.PI) * 1.2 + (rand() - 0.5) * 0.35,
      sx: 2.7 + rand() * 0.6,
      sy: 0.10,
      sz: 2.1 + rand() * 0.4,
      ry: Math.PI * 0.5 + (rand() - 0.5) * 0.24,
      yOff: (extFlagSpecs.length % 4) * 0.003,
    });
  }
  // East branch spur from main road (13.5, -388) into Far-North Main Excavation Site (29.5, -394)
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    extFlagSpecs.push({
      x: lerp(13.5, 29.2, t) + (rand() - 0.5) * 0.35,
      z: lerp(-388.0, -394.0, t) + (rand() - 0.5) * 0.35,
      sx: 2.9 + rand() * 0.7,
      sy: 0.10,
      sz: 2.2 + rand() * 0.4,
      ry: -0.35 + (rand() - 0.5) * 0.2,
      yOff: (extFlagSpecs.length % 4) * 0.003,
    });
  }
  const extFlagInst = new THREE.InstancedMesh(unitBoxGeo, flagstoneMat, extFlagSpecs.length);
  for (let i = 0; i < extFlagSpecs.length; i++) {
    const s = extFlagSpecs[i];
    instDummy.position.set(s.x, 0.01 + (s.yOff || 0), s.z);
    instDummy.rotation.set(0, s.ry, 0);
    instDummy.scale.set(s.sx, s.sy, s.sz);
    instDummy.updateMatrix();
    extFlagInst.setMatrixAt(i, instDummy.matrix);
  }
  extFlagInst.instanceMatrix.needsUpdate = true;
  extFlagInst.computeBoundingSphere();
  extFlagInst.frustumCulled = false;
  scene.add(extFlagInst);

  // Bioluminescent mycelium mat patches on the damp ground (soft feathered glow, positioned clear of flagstones & gate exit)
  const glowMats = [];
  const matPatchTex = myceliumGlowPatchTexture();
  const matPalette = [0x26d4b2, 0x32bede, 0x3ed89a];
  for (let i = 0; i < 46; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const rZ = rand();
    const rRoad = rand();
    const rSpread = rand();
    const rRad = rand();
    const rOp = rand();
    const rRot = rand();
    const rPhase = rand();

    const radius = 1.35 + rRad * 1.85;
    const zMax = -45.5 - radius * 0.55;
    const z = zMax - rZ * (107.5 + zMax);
    const roadX = beltRoadX(z);
    const minOffset = 2.95 + radius * 0.85;
    const distFromRoad = rRoad < 0.45
      ? minOffset + rSpread * 6.5
      : minOffset + 4.5 + rSpread * Math.max(2.0, 23.5 - minOffset - 4.5);
    const x = clamp(roadX + side * distFromRoad, -31, 31);
    const col = matPalette[i % matPalette.length];
    const m = new THREE.MeshBasicMaterial({
      map: matPatchTex,
      color: col,
      transparent: true,
      opacity: 0.34 + rOp * 0.18,
      depthWrite: false,
      blending: THREE.NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), m);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rRot * Math.PI * 2;
    patch.position.set(x, 0.018 + (i % 6) * 0.003, z);
    scene.add(patch);
    glowMats.push({ mat: m, base: m.opacity, phase: rPhase * Math.PI * 2 });
  }
  // Additional Band 1 mycelium mat patches covering near-belt east/west flanks & former excavation site (now normal belt landscape)
  for (let i = 0; i < 64; i++) {
    const rZone = rand();
    const rX = rand();
    const rZ = rand();
    const rRad = rand();
    const rOp = rand();
    const rRot = rand();
    const rPhase = rand();

    const radius = 1.6 + rRad * 2.4;
    let x, z;
    if (rZone < 0.38) {
      x = -54 + rX * 82;
      z = -111 - rZ * 60;
    } else if (rZone < 0.72) {
      x = -55 + rX * 25;
      z = -48 - rZ * 122;
    } else {
      x = 30 + rX * 25;
      z = -48 - rZ * 124;
    }
    const col = matPalette[(i + 1) % matPalette.length];
    const m = new THREE.MeshBasicMaterial({
      map: matPatchTex,
      color: col,
      transparent: true,
      opacity: 0.30 + rOp * 0.20,
      depthWrite: false,
      blending: THREE.NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), m);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rRot * Math.PI * 2;
    patch.position.set(x, 0.018 + (i % 6) * 0.003, z);
    scene.add(patch);
    glowMats.push({ mat: m, base: m.opacity, phase: rPhase * Math.PI * 2 });
  }

  // Band 2 (Mid Belt z -175..-310) & Band 3 (Deep Belt z -310..-435) instanced ground glow patches (6 shared materials)
  const extPatchPalettes = [
    // Band 2: cool aqua-blue / sapphire-teal
    { cols: [0x28b8dc, 0x309ee6, 0x2ec8ba], zMin: -308, zMax: -176, count: 54 },
    // Band 3: deep indigo-blue / glacial violet-cyan
    { cols: [0x3e8ee8, 0x6a6ae0, 0x30b6d6], zMin: -432, zMax: -310, count: 60 },
  ];
  for (let bIdx = 0; bIdx < extPatchPalettes.length; bIdx++) {
    const band = extPatchPalettes[bIdx];
    const buckets = [[], [], []];
    for (let i = 0; i < band.count; i++) {
      const z = band.zMax - rand() * (band.zMax - band.zMin);
      const radius = 1.65 + rand() * 2.55;
      let x = -54 + rand() * 108;
      // Keep clear of main road flagstones & excavation gravel pads
      const rx = beltRoadX(z);
      if (Math.abs(x - rx) < 3.4 + radius * 0.65) {
        x = clamp(rx + (x < rx ? -1 : 1) * (4.2 + radius * 0.75), -54, 54);
      }
      if (x >= -55 && x <= -28.5 && z >= -266 && z <= -228) x = -22 + rand() * 6;
      if (x >= 27.5 && x <= 58 && z >= -426 && z <= -379) x = 18 - rand() * 8;
      buckets[i % 3].push({ x, z, radius, rot: rand() * Math.PI * 2, yOff: 0.018 + (i % 6) * 0.003 });
    }
    for (let cIdx = 0; cIdx < 3; cIdx++) {
      const list = buckets[cIdx];
      if (!list.length) continue;
      const mat = new THREE.MeshBasicMaterial({
        map: matPatchTex,
        color: band.cols[cIdx],
        transparent: true,
        opacity: bIdx === 0 ? 0.40 : 0.44,
        depthWrite: false,
        blending: THREE.NormalBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      glowMats.push({ mat, base: mat.opacity, phase: (bIdx * 3 + cIdx) * 1.15 });
      const inst = new THREE.InstancedMesh(sharedPatchGeo, mat, list.length);
      for (let k = 0; k < list.length; k++) {
        const p = list[k];
        instDummy.position.set(p.x, p.yOff, p.z);
        instDummy.rotation.set(-Math.PI / 2, 0, p.rot);
        instDummy.scale.set(p.radius, p.radius, 1);
        instDummy.updateMatrix();
        inst.setMatrixAt(k, instDummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.frustumCulled = false;
      scene.add(inst);
    }
  }

  // Bioluminescent Mushroom Clusters (螢光菌傘 — 3 生態深度分帶：色溫與形態漸變)
  const { stemGeo, capGeo, gillGeo, gillMat, addMushroom } = buildMushroomKit();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0xaad4cc, roughness: 0.75, emissive: 0x0f3b38, emissiveIntensity: 0.45 });

  // Band 1 (Near Belt): warm-emerald / cyan-mint caps
  const glowingCapMats = [
    new THREE.MeshStandardMaterial({ color: 0x3ef5d8, emissive: 0x20d4be, emissiveIntensity: 1.55, roughness: 0.45 }),
    new THREE.MeshStandardMaterial({ color: 0x56dcff, emissive: 0x1ea8d8, emissiveIntensity: 1.45, roughness: 0.45 }),
    new THREE.MeshStandardMaterial({ color: 0x76f0a8, emissive: 0x25c47c, emissiveIntensity: 1.4, roughness: 0.45 }),
  ];
  // Band 2 (Mid Belt): cooler aqua / sapphire-teal slender tall lantern caps
  const midBeltCapMats = [
    new THREE.MeshStandardMaterial({ color: 0x44dcff, emissive: 0x1e9ee0, emissiveIntensity: 1.52, roughness: 0.44 }),
    new THREE.MeshStandardMaterial({ color: 0x38b4f0, emissive: 0x1c7ed4, emissiveIntensity: 1.48, roughness: 0.44 }),
    new THREE.MeshStandardMaterial({ color: 0x46e6c8, emissive: 0x1ea8a0, emissiveIntensity: 1.46, roughness: 0.44 }),
  ];
  // Band 3 (Deep Belt): glacial-blue / bioluminescent indigo-violet broad umbrella caps
  const deepBeltCapMats = [
    new THREE.MeshStandardMaterial({ color: 0x66a6ff, emissive: 0x3574e8, emissiveIntensity: 1.62, roughness: 0.42 }),
    new THREE.MeshStandardMaterial({ color: 0x9478f5, emissive: 0x6848dc, emissiveIntensity: 1.64, roughness: 0.42 }),
    new THREE.MeshStandardMaterial({ color: 0x48d0e8, emissive: 0x2298c8, emissiveIntensity: 1.56, roughness: 0.42 }),
  ];
  const allBeltCapMats = [...glowingCapMats, ...midBeltCapMats, ...deepBeltCapMats];

  // Band 1 anchors (including natural mycelium clusters reclaiming former east excavation zone x 34..52, z -125..-155)
  const clusterAnchors = [
    [-6.5, -49], [7.2, -52], [-11.5, -58], [10.5, -62],
    [-6.2, -68], [8.5, -73], [-14.0, -78], [13.2, -82],
    [-7.4, -89], [6.8, -94], [-11.5, -101], [10.8, -103],
    [-21, -60], [22, -66], [-23, -84], [20, -90],
    [-38, -56], [-46, -74], [-36, -98], [-49, -112], [-42, -134], [-51, -152], [-34, -162],
    [38, -58], [48, -76], [36, -96], [49, -108], [26, -138], [25, -158], [52, -168],
    [38, -130], [47, -144], [36, -154],
    [-19, -122], [14, -124], [-8, -136], [11, -144], [-22, -148], [-12, -164], [15, -165], [2, -170],
  ];
  for (let c = 0; c < clusterAnchors.length; c++) {
    const [cx, cz] = clusterAnchors[c];
    const count = 4 + Math.floor(rand() * 5);
    for (let k = 0; k < count; k++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * 2.1;
      const scale = 0.32 + rand() * 1.15;
      const h = (0.55 + rand() * 1.15) * scale;
      const g = new THREE.Group();
      g.position.set(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d);
      g.rotation.z = (rand() - 0.5) * 0.24;
      g.rotation.x = (rand() - 0.5) * 0.24;
      g.rotation.y = rand() * Math.PI * 2;

      addMushroom(g, {
        stemMat,
        capMat: glowingCapMats[(c + k) % glowingCapMats.length],
        h,
        scale,
        withRing: scale >= 0.5,
        jitterX: 0.92 + rand() * 0.16,
        jitterZ: 0.92 + rand() * 0.16,
      });
      scene.add(g);
    }
    addCircleCollider(cx, cz, 1.35);
  }

  // Band 2 (Mid Belt) & Band 3 (Deep Belt) instanced mushroom clusters (morphological & color gradient)
  const midClusterAnchors = [
    [-16, -184], [12, -186], [-38, -190], [34, -188],
    [-28, -206], [42, -210], [-8, -218], [19, -222],
    [-22, -236], [14, -242], [36, -246], [48, -256],
    [-20, -264], [8, -266], [26, -264], [-44, -278],
    [-30, -280], [2, -286], [40, -288], [-48, -300],
    [-14, -304], [16, -302],
  ];
  const deepClusterAnchors = [
    [-36, -314], [28, -316], [46, -324], [-10, -334],
    [14, -334], [-42, -338], [38, -348], [-16, -356],
    [6, -352], [-44, -366], [28, -368], [46, -366],
    [-34, -378], [-8, -378], [18, -376], [-48, -388],
    [-24, -396], [2, -394], [-34, -408], [-12, -412],
    [22, -414], [-48, -422], [-22, -428], [14, -430],
  ];

  const extStemMatrices = [];
  const extCapBuckets = [[], [], [], [], [], []]; // 0..2 = midBeltCapMats, 3..5 = deepBeltCapMats
  const extGillMatrices = [];
  const tmpStemMat4 = new THREE.Matrix4();
  const tmpCapMat4 = new THREE.Matrix4();
  const tmpGillMat4 = new THREE.Matrix4();
  const tmpParentMat4 = new THREE.Matrix4();
  const tmpLocalMat4 = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const gillRotQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const tmpEuler = new THREE.Euler();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();

  function populateInstancedBeltClusters(anchors, isDeep) {
    for (let c = 0; c < anchors.length; c++) {
      const [cx, cz] = anchors[c];
      const count = 4 + Math.floor(rand() * 4);
      for (let k = 0; k < count; k++) {
        const a = rand() * Math.PI * 2;
        const d = rand() * 2.15;
        const scale = isDeep ? (0.45 + rand() * 1.15) : (0.38 + rand() * 1.05);
        // Morphology gradient: Band 2 tall slender lanterns vs Band 3 broad deep-cavern canopies
        const h = isDeep
          ? (0.52 + rand() * 0.95) * scale
          : (0.85 + rand() * 1.25) * scale;
        const stemRad = isDeep ? scale * 1.18 : scale * 0.78;
        const capW = isDeep ? scale * 1.28 : scale * 1.12;
        const capH = isDeep ? scale * 0.86 : scale * 0.58;

        tmpPos.set(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d);
        tmpEuler.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
        tmpQuat.setFromEuler(tmpEuler);
        tmpScale.set(1, 1, 1);
        tmpParentMat4.compose(tmpPos, tmpQuat, tmpScale);

        tmpLocalMat4.makeScale(stemRad, h, stemRad);
        tmpStemMat4.multiplyMatrices(tmpParentMat4, tmpLocalMat4);
        extStemMatrices.push(tmpStemMat4.clone());

        tmpLocalMat4.compose(
          tmpPos.set(0, h, 0),
          tmpQuat.identity(),
          tmpScale.set(capW, capH, capW)
        );
        tmpCapMat4.multiplyMatrices(tmpParentMat4, tmpLocalMat4);
        const bucketIdx = (isDeep ? 3 : 0) + ((c + k) % 3);
        extCapBuckets[bucketIdx].push(tmpCapMat4.clone());

        tmpLocalMat4.compose(
          tmpPos.set(0, h + 0.115 * capH, 0),
          gillRotQuat,
          tmpScale.set(capW * 0.84, capW * 0.84, 1)
        );
        tmpGillMat4.multiplyMatrices(tmpParentMat4, tmpLocalMat4);
        extGillMatrices.push(tmpGillMat4.clone());
      }
      addCircleCollider(cx, cz, 1.35);
    }
  }
  populateInstancedBeltClusters(midClusterAnchors, false);
  populateInstancedBeltClusters(deepClusterAnchors, true);

  const extStemInst = new THREE.InstancedMesh(stemGeo, stemMat, extStemMatrices.length);
  for (let i = 0; i < extStemMatrices.length; i++) extStemInst.setMatrixAt(i, extStemMatrices[i]);
  extStemInst.instanceMatrix.needsUpdate = true;
  extStemInst.computeBoundingSphere();
  extStemInst.frustumCulled = false;
  scene.add(extStemInst);

  const extCapMatList = [...midBeltCapMats, ...deepBeltCapMats];
  for (let b = 0; b < 6; b++) {
    const mats = extCapBuckets[b];
    if (!mats.length) continue;
    const inst = new THREE.InstancedMesh(capGeo, extCapMatList[b], mats.length);
    for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.frustumCulled = false;
    scene.add(inst);
  }

  const extGillInst = new THREE.InstancedMesh(gillGeo, gillMat, extGillMatrices.length);
  for (let i = 0; i < extGillMatrices.length; i++) extGillInst.setMatrixAt(i, extGillMatrices[i]);
  extGillInst.instanceMatrix.needsUpdate = true;
  extGillInst.computeBoundingSphere();
  extGillInst.frustumCulled = false;
  scene.add(extGillInst);

  // Strategic cool cyan-teal bioluminescent PointLights lighting wet ruin stones (confined to outer belt)
  // Baseline 11 near-belt lights + 3 deep-belt strategic lights (+1 warm west excavation lantern below => total +4 PointLights)
  const bioLights = [];
  for (const [lx, lz, col, baseInt, dist] of [
    [-7, -53, 0x2cead0, 4.16, 26.25],
    [7.2, -52, 0x36e6d4, 3.9, 23.75],
    [8, -68, 0x3ecbf5, 4.16, 35],
    [-8, -86, 0x3ef0b4, 4.16, 35],
    [6, -102, 0x2cead0, 4.16, 35],
    [-40, -82, 0x2cead0, 3.9, 42.5],
    [40, -80, 0x36e6d4, 3.9, 42.5],
    [-34, -138, 0x3ecbf5, 4.16, 45],
    [0, -138, 0x2cead0, 4.42, 47.5],
    [-14, -166, 0x3ef0b4, 3.9, 42.5],
    [18, -164, 0x2cead0, 3.9, 42.5],
    // Extended mid/deep belt strategic PointLights (+3)
    [12, -216, 0x32d6df, 4.16, 52.5],
    [-8, -344, 0x4ca8f5, 4.29, 55],
    [6, -408, 0x5ec2f0, 4.16, 52.5],
  ]) {
    const pt = new THREE.PointLight(col, baseInt, dist, 1.25);
    pt.position.set(lx, 2.6, lz);
    scene.add(pt);
    bioLights.push({ light: pt, base: baseInt, phase: rand() * Math.PI * 2 });
  }

  // Soft emissive additive halo sprites (zero extra PointLights) giving distant mid/deep belt ruins subtle bioluminescent accents
  const fakeGlowTex = softRadialTexture(
    'rgba(255, 255, 255, 0.85)',
    'rgba(255, 255, 255, 0)',
    0.42,
    'rgba(255, 255, 255, 0.30)'
  );
  const fakeGlowSpecs = [
    // Band 2 accents
    [-22, 3.2, -206, 0x38d0f0, 6.2],
    [28, 3.4, -220, 0x34c4e8, 6.4],
    [-16, 2.8, -284, 0x34b8e6, 5.8],
    [32, 3.0, -290, 0x38d8d0, 5.6],
    // Band 3 accents
    [16, 3.4, -330, 0x5c9eff, 6.6],
    [-26, 3.2, -354, 0x8672f2, 6.4],
    [-22, 3.0, -396, 0x54b2f0, 6.2],
    [-14, 3.4, -424, 0x7488f5, 6.8],
  ];
  for (const [fx, fy, fz, fcol, fscale] of fakeGlowSpecs) {
    const spMat = new THREE.SpriteMaterial({
      map: fakeGlowTex,
      color: fcol,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(spMat);
    sp.position.set(fx, fy, fz);
    sp.scale.setScalar(fscale);
    scene.add(sp);
  }

  // Ruined Stone Walls, Broken Columns & Archways (遺跡石牆、散落石柱與兩處大型遺跡群落)
  const ruinWalls = [
    { x: -16, z: -55, w: 1.6, h: 5.4, d: 12, ry: 0.12 },
    { x: 16.5, z: -59, w: 1.8, h: 4.8, d: 14, ry: -0.15 },
    { x: -19, z: -77, w: 1.8, h: 6.8, d: 16, ry: -0.08 },
    { x: 18, z: -83, w: 1.7, h: 5.6, d: 15, ry: 0.14 },
    { x: -15.5, z: -99, w: 1.6, h: 4.4, d: 12, ry: 0.18 },
    { x: 15.5, z: -101, w: 1.8, h: 6.2, d: 13, ry: -0.12 },
    // Extended west & east outer ruin walls (Band 1)
    { x: -34, z: -68, w: 1.8, h: 5.8, d: 14, ry: 0.22 },
    { x: -46, z: -96, w: 2.0, h: 6.4, d: 15, ry: -0.14 },
    { x: -30, z: -128, w: 1.8, h: 5.2, d: 14, ry: 0.16 },
    { x: -46, z: -146, w: 1.9, h: 6.0, d: 13, ry: -0.20 },
    { x: 34, z: -66, w: 1.8, h: 5.0, d: 13, ry: -0.18 },
    { x: 46, z: -92, w: 1.9, h: 5.6, d: 14, ry: 0.15 },
    { x: -16, z: -136, w: 1.8, h: 6.2, d: 13, ry: -0.10 },
    { x: 15, z: -138, w: 1.8, h: 5.4, d: 12, ry: 0.16 },
    { x: -24, z: -162, w: 1.9, h: 4.8, d: 11, ry: 0.24 },
    { x: 12, z: -164, w: 1.8, h: 5.8, d: 12, ry: -0.18 },
    // Ruin Cluster 1 — 中帶・沉沒列柱廊 (z -195..-236)
    { x: -24, z: -212, w: 1.8, h: 5.8, d: 14, ry: 0.12 },
    { x: 34, z: -214, w: 1.8, h: 6.4, d: 15, ry: -0.14 },
    { x: -10, z: -195, w: 10, h: 4.2, d: 1.6, ry: 0.08 },
    { x: 22, z: -236, w: 11, h: 4.6, d: 1.7, ry: -0.10 },
    // Mid-belt transition ruins (z -268..-312)
    { x: 26, z: -284, w: 1.9, h: 5.6, d: 13, ry: 0.16 },
    { x: -36, z: -296, w: 1.8, h: 6.0, d: 14, ry: -0.18 },
    { x: 42, z: -270, w: 1.8, h: 5.0, d: 12, ry: -0.12 },
    { x: 44, z: -310, w: 1.9, h: 5.8, d: 13, ry: 0.14 },
    // Ruin Cluster 2 — 深帶・雙拱迴廊遺跡 (z -319..-366)
    { x: -34, z: -344, w: 2.0, h: 6.8, d: 16, ry: 0.10 },
    { x: 30, z: -342, w: 1.9, h: 6.2, d: 15, ry: -0.12 },
    { x: -18, z: -319, w: 11, h: 4.8, d: 1.8, ry: 0.15 },
    { x: 18, z: -366, w: 12, h: 5.0, d: 1.8, ry: -0.12 },
    { x: -32, z: -366, w: 9, h: 4.4, d: 1.7, ry: 0.20 },
    // Far-north wilderness ruins west of Main Excavation (z -380..-428)
    { x: -20, z: -386, w: 1.8, h: 5.6, d: 13, ry: -0.14 },
    { x: -42, z: -396, w: 2.0, h: 6.2, d: 15, ry: 0.18 },
    { x: -14, z: -418, w: 1.8, h: 5.2, d: 12, ry: 0.12 },
    { x: -38, z: -424, w: 1.9, h: 5.8, d: 13, ry: -0.16 },
    { x: 16, z: -422, w: 1.8, h: 5.4, d: 11, ry: -0.20 },
  ];
  for (const rw of ruinWalls) {
    const mesh = new THREE.Mesh(unitBoxGeo, ruinWallMat);
    mesh.scale.set(rw.w, rw.h, rw.d);
    mesh.position.set(rw.x, rw.h * 0.5, rw.z);
    mesh.rotation.y = rw.ry;
    scene.add(mesh);
    addBoxCollider(rw.x, rw.z, rw.w + 1.1, rw.d + 0.5);
  }

  // Outer perimeter ruin cliff walls sealing cleanly into the vaulted cavern roof (x = ±60, z -39..-443 in 3 shared segments)
  const outerCliffGeo = new THREE.BoxGeometry(4.0, 18, 135);
  for (const sx of [-60, 60]) {
    for (const cz of [-106.5, -241.0, -375.5]) {
      const cliff = new THREE.Mesh(outerCliffGeo, ruinWallMat);
      cliff.position.set(sx, 9.0, cz);
      scene.add(cliff);
    }
  }

  // Scattered broken stone columns across the enlarged wilderness & both ruin clusters (sharing unitColGeo)
  const ruinPillars = [
    // Band 1
    [-28, -54, 5.2], [-42, -62, 6.8], [-39, -86, 4.4], [-51, -124, 7.1],
    [-26, -148, 5.8], [-39, -166, 6.2], [28, -54, 4.8], [44, -68, 6.5],
    [30, -84, 5.4], [24, -108, 6.0], [22, -126, 4.9], [-8, -122, 6.6],
    [7, -125, 5.2], [-6, -154, 7.2], [6, -156, 5.6], [26, -169, 6.4],
    // Ruin Cluster 1 — Sunken Colonnade (8 columns)
    [-14, -202, 6.4], [-18, -214, 7.6], [-14, -226, 5.1], [24, -204, 6.8],
    [26, -218, 5.6], [22, -230, 7.2], [-5, -234, 4.2], [-2, -198, 4.8],
    // Mid-belt wilderness columns
    [14, -278, 5.4], [32, -298, 6.6], [-28, -286, 5.8], [-8, -296, 4.6], [20, -308, 6.2],
    // Ruin Cluster 2 — Twin-Arch Cloister (8 columns)
    [20, -326, 7.4], [24, -340, 6.0], [18, -354, 7.8], [-20, -328, 6.2],
    [-28, -342, 5.0], [-24, -362, 6.8], [10, -362, 5.4], [-12, -322, 4.5],
    // Far-north wilderness columns
    [-30, -380, 6.4], [-4, -398, 5.2], [-26, -410, 7.0], [-46, -414, 5.8],
    [20, -378, 6.2], [18, -430, 5.5],
  ];
  for (const [px, pz, ph] of ruinPillars) {
    const col = new THREE.Mesh(unitColGeo, ruinWallMat);
    col.scale.set(0.92, ph, 0.92);
    col.position.set(px, ph * 0.5, pz);
    col.rotation.z = (rand() - 0.5) * 0.08;
    scene.add(col);
    addCircleCollider(px, pz, 1.05);
  }

  // Fallen broken column drums decorating Ruin Clusters 1 & 2
  const fallenDrums = [
    [-8.5, -210, 3.6, 0.42], [18.5, -212, 3.2, -0.58], [4.5, -230, 2.9, 0.95],
    [-15.5, -336, 3.8, -0.35], [12.5, -346, 3.4, 0.68], [-2.5, -360, 3.0, -0.82],
  ];
  for (const [dx, dz, dLen, ry] of fallenDrums) {
    const drum = new THREE.Mesh(unitColGeo, ruinWallMat);
    drum.scale.set(0.76, dLen, 0.76);
    drum.position.set(dx, 0.62, dz);
    drum.rotation.z = Math.PI / 2;
    drum.rotation.y = ry;
    scene.add(drum);
    addCircleCollider(dx, dz, 1.15);
  }

  // Reusable ruined stone arch builder (shared unitColGeo / unitBoxGeo & ruinWallMat)
  function buildRuinArch(cx, cz, ry = 0, halfSpan = 6.8, height = 8.2, lintelTilt = 0.04) {
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    for (const sx of [-halfSpan, halfSpan]) {
      const px = cx + sx * cos;
      const pz = cz - sx * sin;
      const col = new THREE.Mesh(unitColGeo, ruinWallMat);
      col.scale.set(1.15, height, 1.15);
      col.position.set(px, height * 0.5, pz);
      scene.add(col);
      addCircleCollider(px, pz, 1.25);
    }
    const archTop = new THREE.Mesh(unitBoxGeo, ruinWallMat);
    archTop.scale.set(halfSpan * 2 + 1.6, 1.35, 1.9);
    archTop.position.set(cx, height + 0.1, cz);
    archTop.rotation.y = ry;
    archTop.rotation.z = lintelTilt;
    scene.add(archTop);
  }

  // Band 1 road arches (preserved)
  buildRuinArch(0, -76, 0, 6.8, 8.2, 0.04);
  buildRuinArch(0, -146, 0, 6.8, 8.2, -0.05);
  // Ruin Cluster 1 road arches (Sunken Colonnade)
  buildRuinArch(beltRoadX(-206), -206, -0.22, 6.8, 8.4, 0.03);
  buildRuinArch(beltRoadX(-224), -224, 0.24, 6.8, 8.0, -0.04);
  // Ruin Cluster 2 arches (Twin-Arch Cloister: 2 nave arches + 1 west side cloister arch)
  buildRuinArch(beltRoadX(-328), -328, 0.30, 6.8, 8.6, 0.04);
  buildRuinArch(beltRoadX(-348), -348, 0.22, 6.8, 8.4, -0.05);
  buildRuinArch(-20.0, -354.0, 0.12, 5.4, 7.2, 0.03);
  // Far-north road-end ruined arch
  buildRuinArch(beltRoadX(-412), -412, 0.14, 6.8, 8.2, -0.03);

  // Northern boundary: mycelium-choked ruined barricade toward North Pass (z = -439.5)
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(124, 12.0, 5.0), ruinWallMat);
  northWall.position.set(0, 6.0, -439.5);
  scene.add(northWall);
  // Dense glowing mycelium curtain draping the northern barricade (Band 3 deep-belt caps)
  for (let x = -52; x <= 52; x += 4.2) {
    const shelfGroup = new THREE.Group();
    const s = 1.1 + rand() * 1.3;
    const capH = s * 0.8;
    shelfGroup.position.set(x + (rand() - 0.5), 1.4 + rand() * 4.8, -436.8);
    shelfGroup.rotation.x = Math.PI * 0.38;

    const cap = new THREE.Mesh(capGeo, deepBeltCapMats[Math.abs(Math.round(x)) % deepBeltCapMats.length]);
    cap.scale.set(s, capH, s);
    shelfGroup.add(cap);

    const gill = new THREE.Mesh(gillGeo, gillMat);
    gill.rotation.x = -Math.PI / 2;
    gill.position.y = 0.115 * capH;
    gill.scale.set(s, s, 1);
    shelfGroup.add(gill);

    scene.add(shelfGroup);
  }

  // Enclosed underground cavern vault above the Glow Mat Belt (leaves Sterile Ring skylight completely open!)
  const cavernMat = new THREE.MeshStandardMaterial({
    map: cavernRockTexture([10, 28]),
    color: 0x1b2c31,
    emissive: 0x08161a,
    emissiveIntensity: 0.45,
    roughness: 0.96,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const cavernEndMat = new THREE.MeshStandardMaterial({
    map: cavernRockTexture([0.08, 0.08]),
    color: 0x18272c,
    emissive: 0x071418,
    emissiveIntensity: 0.42,
    roughness: 0.96,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  // Elliptical barrel-vault cavern roof (crown y = 19.62 m, spans z -41..-444)
  const vaultRadius = 63;
  const vaultScaleY = 0.24;
  const vaultBaseY = 4.5;
  const vaultGeo = new THREE.CylinderGeometry(vaultRadius, vaultRadius, 403.0, 42, 1, true, -Math.PI / 2, Math.PI);
  vaultGeo.rotateX(-Math.PI / 2);
  vaultGeo.scale(1, vaultScaleY, 1);
  const cavernVault = new THREE.Mesh(vaultGeo, cavernMat);
  cavernVault.position.set(0, vaultBaseY, -242.5);
  scene.add(cavernVault);

  // Structural rock ribs hugging the extended cavern vault underside (every ~22 m)
  const ribGeo = new THREE.TorusGeometry(62.2, 2.8, 8, 32, Math.PI);
  ribGeo.scale(1, 0.232, 1);
  for (const rz of [
    -54, -76, -98, -120, -142, -164, -186, -208, -230,
    -252, -274, -296, -318, -340, -362, -384, -406, -428, -436,
  ]) {
    const rib = new THREE.Mesh(ribGeo, cavernMat);
    rib.position.set(0, vaultBaseY, rz);
    scene.add(rib);
  }

  // Arched northern cavern back-wall sealing the upper gap above northWall (zero daytime sky leak!)
  const northArchShape = new THREE.Shape();
  northArchShape.moveTo(-64, 0);
  northArchShape.lineTo(64, 0);
  northArchShape.lineTo(64, vaultBaseY);
  for (let i = 0; i <= 32; i++) {
    const t = (i / 32) * Math.PI;
    northArchShape.lineTo(Math.cos(t) * 64, vaultBaseY + Math.sin(t) * (vaultRadius * vaultScaleY + 0.45));
  }
  northArchShape.lineTo(-64, 0);
  const northCavernCap = new THREE.Mesh(
    new THREE.ExtrudeGeometry(northArchShape, { depth: 2.4, bevelEnabled: false }),
    cavernEndMat
  );
  northCavernCap.position.set(0, 0, -442.8);
  scene.add(northCavernCap);

  // Arched southern cavern cliff portal around the North Fumigation Gate (seals cavern ceiling from inside belt;
  // curved profile rises cleanly behind the gate from the plaza without encroaching on the Sterile Ring skylight)
  const southArchShape = new THREE.Shape();
  southArchShape.moveTo(-64, 0);
  southArchShape.lineTo(-4.35, 0);
  southArchShape.lineTo(-4.35, 6.85);
  southArchShape.lineTo(4.35, 6.85);
  southArchShape.lineTo(4.35, 0);
  southArchShape.lineTo(64, 0);
  southArchShape.lineTo(64, vaultBaseY);
  for (let i = 0; i <= 32; i++) {
    const t = (i / 32) * Math.PI;
    southArchShape.lineTo(Math.cos(t) * 64, vaultBaseY + Math.sin(t) * (vaultRadius * vaultScaleY + 0.35));
  }
  southArchShape.lineTo(-64, 0);
  const southCavernBulkhead = new THREE.Mesh(
    new THREE.ExtrudeGeometry(southArchShape, { depth: 0.72, bevelEnabled: false }),
    cavernEndMat
  );
  southCavernBulkhead.position.set(0, 0, -41.92);
  scene.add(southCavernBulkhead);

  // Drifting bioluminescent spore motes across the 3 ecological depth bands (increasing density & cooler hue shift)
  const sporeTex = softRadialTexture('rgba(110, 255, 228, 0.95)', 'rgba(60, 220, 200, 0)');
  const sporeCount = 1920; // 420 near (3.2/m) + 640 mid (4.7/m) + 860 deep (6.9/m) in 1 draw call
  const sporeGeo = new THREE.BufferGeometry();
  const sporePos = new Float32Array(sporeCount * 3);
  const sporeCol = new Float32Array(sporeCount * 3);
  const sporePhase = new Float32Array(sporeCount);
  for (let i = 0; i < sporeCount; i++) {
    sporePos[i * 3] = (rand() - 0.5) * 116;
    sporePos[i * 3 + 1] = 0.35 + rand() * 8.0;
    if (i < 420) {
      // Band 1: Near Belt (z -42..-175), mint-cyan
      sporePos[i * 3 + 2] = -42 - rand() * 133;
      sporeCol[i * 3] = 0.50; sporeCol[i * 3 + 1] = 1.00; sporeCol[i * 3 + 2] = 0.89;
    } else if (i < 1060) {
      // Band 2: Mid Belt (z -175..-310), azure-cyan
      sporePos[i * 3 + 2] = -175 - rand() * 135;
      sporeCol[i * 3] = 0.42; sporeCol[i * 3 + 1] = 0.89; sporeCol[i * 3 + 2] = 1.00;
    } else {
      // Band 3: Deep Belt (z -310..-435), pale indigo-cyan
      sporePos[i * 3 + 2] = -310 - rand() * 125;
      sporeCol[i * 3] = 0.56; sporeCol[i * 3 + 1] = 0.72; sporeCol[i * 3 + 2] = 1.00;
    }
    sporePhase[i] = rand() * Math.PI * 2;
  }
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
  sporeGeo.setAttribute('color', new THREE.BufferAttribute(sporeCol, 3));
  // Shared non-vertexColor material preserved for mazeSpores; beltSpores uses vertexColors for 3-band tint
  const sporeMat = new THREE.PointsMaterial({
    map: sporeTex,
    color: 0x7fffe4,
    size: 0.34,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
  });
  const beltSporeMat = new THREE.PointsMaterial({
    map: sporeTex,
    color: 0xffffff,
    vertexColors: true,
    size: 0.34,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
  });
  const spores = new THREE.Points(sporeGeo, beltSporeMat);
  scene.add(spores);

  // ─── 3b. Far-North Main Excavation Site (x +29..+57, z -424..-381) & West Second Excavation Site ──
  const EXCAV_DZ = -262.0; // Relocates main excavation & hidden teleport circle from z -162..-119 to z -424..-381
  const gravelTex = gravelGroundTexture([6, 9]);
  const gravelMat = new THREE.MeshStandardMaterial({
    map: gravelTex,
    emissive: 0x4a504a,
    emissiveMap: gravelTex,
    emissiveIntensity: 0.38,
    roughness: 0.92,
    metalness: 0.04,
  });
  const woodTex = woodPlankTexture([2, 2]);
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    emissive: 0x2e2318,
    emissiveIntensity: 0.24,
    roughness: 0.88,
    metalness: 0.05,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    map: woodPlankTexture([1, 1]),
    color: 0xa68760,
    emissive: 0x2b2014,
    emissiveIntensity: 0.22,
    roughness: 0.84,
    metalness: 0.08,
  });
  const ironBandMat = new THREE.MeshStandardMaterial({
    color: 0x3b4042,
    metalness: 0.65,
    roughness: 0.48,
  });
  const pitFloorMat = new THREE.MeshStandardMaterial({
    map: pitFloorTexture(),
    emissive: 0x162426,
    emissiveIntensity: 0.35,
    roughness: 0.94,
  });

  // Compacted crushed-gravel pad spanning the relocated far-north east excavation branch (open entry, zero doors/signs)
  const excavPad = new THREE.Mesh(new THREE.BoxGeometry(27.5, 0.05, 42.0), gravelMat);
  excavPad.position.set(43.0, 0.005, -140.5 + EXCAV_DZ);
  scene.add(excavPad);

  // Irregular gravel/stone edging slabs blending the excavation border naturally into the mycelium belt
  const excavBorderSlabs = [
    [29.4, -124 + EXCAV_DZ, 3.6, 5.2, 0.14], [29.0, -135 + EXCAV_DZ, 3.2, 6.0, -0.18], [29.6, -149 + EXCAV_DZ, 3.8, 5.4, 0.22],
    [35.5, -119.5 + EXCAV_DZ, 6.2, 3.4, -0.12], [46.5, -119.8 + EXCAV_DZ, 7.0, 3.2, 0.16], [37.0, -161.2 + EXCAV_DZ, 6.8, 3.4, 0.08],
  ];
  for (const [bx, bz, bw, bd, ry] of excavBorderSlabs) {
    const pad = new THREE.Mesh(unitBoxGeo, gravelMat);
    pad.scale.set(bw, 0.04, bd);
    pad.position.set(bx, 0.006, bz);
    pad.rotation.y = ry;
    scene.add(pad);
  }

  // Reusable Stepped Excavation Pit builder (timber shoring, exposed blocks, spoil mounds, A-frame pulley gantry)
  function buildExcavationPit(cx, cz, pw, pd) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    // Dark recessed stone-grid pit floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), pitFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.036;
    g.add(floor);

    // Timber shoring retaining walls & corner posts around the pit rim
    const rimH = 0.56;
    const northShore = new THREE.Mesh(unitBoxGeo, woodMat);
    northShore.scale.set(pw + 0.4, rimH, 0.28);
    northShore.position.set(0, rimH * 0.5, -pd * 0.5);
    g.add(northShore);
    const southShore = new THREE.Mesh(unitBoxGeo, woodMat);
    southShore.scale.set(pw + 0.4, rimH, 0.28);
    southShore.position.set(0, rimH * 0.5, pd * 0.5);
    g.add(southShore);
    const westShore = new THREE.Mesh(unitBoxGeo, woodMat);
    westShore.scale.set(0.28, rimH, pd + 0.4);
    westShore.position.set(-pw * 0.5, rimH * 0.5, 0);
    g.add(westShore);
    const eastShore = new THREE.Mesh(unitBoxGeo, woodMat);
    eastShore.scale.set(0.28, rimH, pd + 0.4);
    eastShore.position.set(pw * 0.5, rimH * 0.5, 0);
    g.add(eastShore);

    // Timber cross-struts & exposed stone foundation blocks inside pit
    for (const sz of [-pd * 0.26, pd * 0.26]) {
      const strut = new THREE.Mesh(unitBoxGeo, woodMat);
      strut.scale.set(pw, 0.16, 0.18);
      strut.position.set(0, 0.44, sz);
      g.add(strut);
    }
    for (const [rx, rz, rw, rh, rd] of [
      [-1.4, -1.2, 1.8, 0.34, 1.4], [1.5, 0.8, 1.6, 0.28, 1.9], [-0.4, 1.8, 2.2, 0.24, 1.1],
    ]) {
      const block = new THREE.Mesh(unitBoxGeo, ruinWallMat);
      block.scale.set(rw, rh, rd);
      block.position.set(rx * (pw / 6.8), rh * 0.5, rz * (pd / 7.8));
      block.rotation.y = (rx + rz) * 0.12;
      g.add(block);
    }

    // Spoil gravel mounds along east/west rims
    for (const [mx, mz, mr, mh] of [
      [-pw * 0.5 - 0.8, -1.5, 1.35, 0.65], [pw * 0.5 + 0.75, 1.8, 1.4, 0.72],
    ]) {
      const mound = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 7), gravelMat);
      mound.position.set(mx, mh * 0.5, mz);
      g.add(mound);
    }

    // Timber A-frame pulley gantry spanning north-south across pit center
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(unitBoxGeo, woodMat);
      post.scale.set(0.24, 4.4, 0.24);
      post.position.set(side * (pw * 0.5 + 0.2), 2.2, 0);
      g.add(post);
      for (const braceDir of [-1, 1]) {
        const brace = new THREE.Mesh(unitBoxGeo, woodMat);
        brace.scale.set(0.14, 1.7, 0.14);
        brace.position.set(side * (pw * 0.5 + 0.2), 0.78, braceDir * 0.65);
        brace.rotation.x = braceDir * 0.55;
        g.add(brace);
      }
    }
    const crossBeam = new THREE.Mesh(unitBoxGeo, woodMat);
    crossBeam.scale.set(pw + 1.2, 0.26, 0.26);
    crossBeam.position.set(0, 4.3, 0);
    g.add(crossBeam);
    const pulleyWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12), ironBandMat);
    pulleyWheel.rotation.x = Math.PI / 2;
    pulleyWheel.position.set(0.2, 3.92, 0);
    g.add(pulleyWheel);
    const hoistRope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.7, 6), brassMat);
    hoistRope.position.set(0.2, 2.55, 0);
    g.add(hoistRope);

    scene.add(g);
    addBoxCollider(cx, cz, pw + 0.5, pd + 0.5);
  }

  // Reusable Shallow Test Trench builder
  function buildTestTrench(cx, cz, pw, pd) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), pitFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.036;
    g.add(floor);
    for (const sz of [-pd * 0.5, pd * 0.5]) {
      const plank = new THREE.Mesh(unitBoxGeo, woodMat);
      plank.scale.set(pw + 0.3, 0.42, 0.22);
      plank.position.set(0, 0.21, sz);
      g.add(plank);
    }
    for (const sx of [-pw * 0.5, pw * 0.5]) {
      const plank = new THREE.Mesh(unitBoxGeo, woodMat);
      plank.scale.set(0.22, 0.42, pd + 0.3);
      plank.position.set(sx, 0.21, 0);
      g.add(plank);
    }
    scene.add(g);
    addBoxCollider(cx, cz, pw + 0.4, pd + 0.4);
  }

  // Main Stepped Excavation Pit & Shallow Test Trench (relocated far north)
  buildExcavationPit(41.0, -137.0 + EXCAV_DZ, 6.8, 7.8);
  buildTestTrench(35.0, -148.0 + EXCAV_DZ, 3.8, 3.2);

  // Wooden Scaffolding Rigs (木架/鷹架, reusing unitBoxGeo & woodMat)
  function buildScaffold(cx, cz, w, d, h, ry = 0) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = ry;
    const hw = w * 0.5, hd = d * 0.5;
    for (const sx of [-hw, hw]) {
      for (const sz of [-hd, hd]) {
        const post = new THREE.Mesh(unitBoxGeo, woodMat);
        post.scale.set(0.20, h, 0.20);
        post.position.set(sx, h * 0.5, sz);
        g.add(post);
      }
    }
    // Mid-level plank deck & rails
    const deckY = h * 0.58;
    const deck = new THREE.Mesh(unitBoxGeo, woodMat);
    deck.scale.set(w + 0.35, 0.14, d + 0.35);
    deck.position.set(0, deckY, 0);
    g.add(deck);
    for (const sz of [-hd, hd]) {
      const rail = new THREE.Mesh(unitBoxGeo, woodMat);
      rail.scale.set(w + 0.2, 0.10, 0.10);
      rail.position.set(0, deckY + 0.95, sz);
      g.add(rail);
    }
    // Diagonal X-brace on back side
    const diagLen = Math.hypot(w, deckY);
    const diag = new THREE.Mesh(unitBoxGeo, woodMat);
    diag.scale.set(diagLen, 0.10, 0.10);
    diag.position.set(0, deckY * 0.5, -hd);
    diag.rotation.z = Math.atan2(deckY, w);
    g.add(diag);
    // Leaning wooden ladder on front edge
    for (const lx of [-0.36, 0.36]) {
      const rail = new THREE.Mesh(unitBoxGeo, woodMat);
      rail.scale.set(0.08, deckY + 0.6, 0.08);
      rail.position.set(lx, (deckY + 0.2) * 0.5, hd + 0.48);
      rail.rotation.x = -0.24;
      g.add(rail);
    }
    for (let rIdx = 0; rIdx < 6; rIdx++) {
      const ryPos = 0.45 + rIdx * ((deckY - 0.3) / 5);
      const rung = new THREE.Mesh(unitBoxGeo, woodMat);
      rung.scale.set(0.76, 0.06, 0.06);
      rung.position.set(0, ryPos, hd + 0.48 + (deckY * 0.5 - ryPos) * 0.24);
      g.add(rung);
    }
    scene.add(g);
    addBoxCollider(cx, cz, w + 0.6, d + 0.6);
  }
  buildScaffold(51.8, -138.5 + EXCAV_DZ, 2.8, 6.2, 4.6, 0.04);
  buildScaffold(33.2, -136.5 + EXCAV_DZ, 2.4, 5.2, 4.2, -0.06);

  // Half-Buried Ancient Stelae (半埋石碑)
  const steleMoundGeo = new THREE.CylinderGeometry(0.95, 1.45, 0.55, 8);
  function buildHalfBuriedStele(x, z, ry, tiltX, tiltZ, height = 3.2) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;

    const slab = new THREE.Mesh(unitBoxGeo, ruinWallMat);
    slab.scale.set(1.55, height, 0.48);
    slab.position.set(0, height * 0.36, 0);
    slab.rotation.x = tiltX;
    slab.rotation.z = tiltZ;
    g.add(slab);

    // Weathered recessed carved glyph band
    const band = new THREE.Mesh(unitBoxGeo, gateTrimMat);
    band.scale.set(1.18, height * 0.52, 0.52);
    band.position.set(0, height * 0.38, 0);
    band.rotation.x = tiltX;
    band.rotation.z = tiltZ;
    g.add(band);

    // Base rubble mound burying the lower half
    const baseMound = new THREE.Mesh(steleMoundGeo, gravelMat);
    baseMound.position.set(0, 0.24, 0.12);
    g.add(baseMound);

    scene.add(g);
    addCircleCollider(x, z, 1.15);
  }
  buildHalfBuriedStele(34.5, -129.0 + EXCAV_DZ, 0.42, 0.22, 0.28, 3.4);
  buildHalfBuriedStele(48.5, -133.5 + EXCAV_DZ, -0.58, -0.18, -0.34, 3.1);
  buildHalfBuriedStele(38.0, -154.5 + EXCAV_DZ, 0.85, 0.26, -0.22, 2.9);

  // Scattered Relic Crates (散落遺物箱)
  function buildRelicCrateCluster(cx, cz, specs) {
    let maxR = 0.8;
    for (const [ox, oy, oz, sx, sy, sz, ry] of specs) {
      const box = new THREE.Mesh(unitBoxGeo, crateMat);
      box.scale.set(sx, sy, sz);
      box.position.set(cx + ox, oy + sy * 0.5, cz + oz);
      box.rotation.y = ry;
      scene.add(box);
      // Iron corner straps
      const band = new THREE.Mesh(unitBoxGeo, ironBandMat);
      band.scale.set(sx + 0.04, 0.12, sz + 0.04);
      band.position.set(cx + ox, oy + sy * 0.82, cz + oz);
      band.rotation.y = ry;
      scene.add(band);
      maxR = Math.max(maxR, Math.hypot(ox, oz) + Math.max(sx, sz) * 0.55);
    }
    addCircleCollider(cx, cz, maxR * 0.82);
  }
  buildRelicCrateCluster(33.2, -124.5 + EXCAV_DZ, [
    [0, 0, 0, 1.25, 0.95, 1.05, 0.18],
    [1.15, 0, 0.45, 0.95, 0.80, 0.95, -0.32],
    [0.12, 0.95, -0.06, 0.82, 0.68, 0.78, 0.48],
  ]);
  buildRelicCrateCluster(47.2, -126.5 + EXCAV_DZ, [
    [0, 0, 0, 1.35, 1.0, 1.1, -0.24],
    [-1.1, 0, 0.55, 0.9, 0.72, 0.9, 0.22],
  ]);
  buildRelicCrateCluster(42.5, -146.5 + EXCAV_DZ, [
    [0, 0, 0, 1.15, 0.85, 0.95, 0.35],
    [0.95, 0, -0.5, 0.85, 0.70, 0.85, -0.15],
  ]);
  buildRelicCrateCluster(52.5, -146.2 + EXCAV_DZ, [
    [0, 0, 0, 1.1, 0.9, 1.0, 0.12],
  ]);

  // Reusable work-lantern builder (optionally uses emissive halo sprite instead of PointLight to hold light budget)
  const lampBulbGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.28, 8);
  function buildWorkLantern(lx, lz, armDir = 1, withPointLight = true) {
    const post = new THREE.Mesh(unitBoxGeo, woodMat);
    post.scale.set(0.16, 2.5, 0.16);
    post.position.set(lx, 1.25, lz);
    scene.add(post);
    const arm = new THREE.Mesh(unitBoxGeo, woodMat);
    arm.scale.set(0.55, 0.12, 0.12);
    arm.position.set(lx + armDir * 0.22, 2.42, lz);
    scene.add(arm);
    const lamp = new THREE.Mesh(lampBulbGeo, warmLampMat);
    lamp.position.set(lx + armDir * 0.44, 2.22, lz);
    scene.add(lamp);
    if (withPointLight) {
      const pt = new THREE.PointLight(0xf0be78, 4.2, 21, 1.35);
      pt.position.set(lx + armDir * 0.44, 2.25, lz);
      scene.add(pt);
    } else {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: fakeGlowTex,
        color: 0xffd28c,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      halo.position.set(lx + armDir * 0.44, 2.22, lz);
      halo.scale.setScalar(3.2);
      scene.add(halo);
    }
    addCircleCollider(lx, lz, 0.32);
  }

  // Two subtle warm excavation work-lanterns relocated with Main Excavation Site (+0 net PointLights)
  buildWorkLantern(45.2, -126.5 + EXCAV_DZ, 1, true);
  buildWorkLantern(38.6, -146.5 + EXCAV_DZ, 1, true);

  // Low crumbled stone wall partially screening the deepest back corner (no signs, natural ruin cover)
  const excavScreenWall = new THREE.Mesh(unitBoxGeo, ruinWallMat);
  excavScreenWall.scale.set(4.0, 2.4, 0.95);
  excavScreenWall.position.set(43.5, 1.2, -150.5 + EXCAV_DZ);
  excavScreenWall.rotation.y = 0.22;
  scene.add(excavScreenWall);
  addBoxCollider(43.5, -150.5 + EXCAV_DZ, 4.1, 1.35);

  // ── West Second Excavation Site (西側第二挖掘區：x -54..-30, z -264..-230，規模略小、共用構件) ──
  const westExcavPad = new THREE.Mesh(unitBoxGeo, gravelMat);
  westExcavPad.scale.set(23.5, 0.05, 33.0);
  westExcavPad.position.set(-42.0, 0.005, -247.0);
  scene.add(westExcavPad);
  for (const [bx, bz, bw, bd, ry] of [
    [-30.0, -236.0, 3.2, 5.0, -0.15],
    [-29.8, -254.0, 3.4, 4.8, 0.18],
    [-38.0, -230.2, 5.8, 3.0, 0.12],
    [-45.5, -263.8, 6.2, 3.0, -0.10],
  ]) {
    const pad = new THREE.Mesh(unitBoxGeo, gravelMat);
    pad.scale.set(bw, 0.04, bd);
    pad.position.set(bx, 0.006, bz);
    pad.rotation.y = ry;
    scene.add(pad);
  }
  buildExcavationPit(-42.5, -247.5, 5.4, 6.2);
  buildTestTrench(-36.0, -256.5, 3.2, 2.8);
  buildScaffold(-49.8, -246.0, 2.4, 5.2, 4.2, -0.05);
  buildHalfBuriedStele(-35.2, -238.5, -0.45, 0.20, -0.26, 3.1);
  buildHalfBuriedStele(-48.5, -257.5, 0.62, -0.18, 0.30, 2.8);
  buildRelicCrateCluster(-34.8, -234.0, [
    [0, 0, 0, 1.2, 0.90, 1.0, -0.22],
    [-1.05, 0, 0.42, 0.9, 0.76, 0.9, 0.28],
    [0.08, 0.90, -0.05, 0.78, 0.64, 0.74, -0.40],
  ]);
  buildRelicCrateCluster(-46.8, -236.5, [
    [0, 0, 0, 1.25, 0.95, 1.05, 0.24],
    [1.05, 0, 0.48, 0.88, 0.72, 0.88, -0.18],
  ]);
  buildRelicCrateCluster(-43.0, -257.0, [
    [0, 0, 0, 1.15, 0.85, 0.95, -0.32],
    [-0.92, 0, -0.45, 0.82, 0.68, 0.82, 0.16],
  ]);
  // +1 warm PointLight (+1 of +4 total budget) & +1 emissive-halo-only lantern (0 extra PointLights)
  buildWorkLantern(-38.2, -237.5, -1, true);
  buildWorkLantern(-46.2, -254.0, 1, false);


  // ─── 3c. Hidden Overworld Teleport Circle (挖掘場最深處隱藏傳送陣) ───────
  // Concealed behind ruin wall (43.5, -412.5) at deepest Excavation corner (48.0, -417.0):
  // NO road signs, NO main-path markers; stays dormant until player approaches <= 4.0 m.
  const owTpX = SPEC.teleportCircle.overworld.x;
  const owTpZ = SPEC.teleportCircle.overworld.z;
  const tpCircleTex = teleportCircleTexture();
  const tpPillarTex = teleportPillarTexture();
  const tpParticleTex = softRadialTexture(
    'rgba(182, 248, 255, 0.96)',
    'rgba(48, 178, 255, 0)',
    0.42,
    'rgba(96, 218, 255, 0.56)'
  );
  const overworldTeleportCircle = buildTeleportCircle({
    x: owTpX,
    z: owTpZ,
    stoneMat: ruinWallMat,
    circleTex: tpCircleTex,
    pillarTex: tpPillarTex,
    particleTex: tpParticleTex,
    isReturn: false,
  });
  scene.add(overworldTeleportCircle.group);

  // Weathered rock boulders & mycelium rim framing the secluded north/east/west corner behind the circle
  const cornerBoulders = [
    [2.7, -0.5, 1.35, 1.55, 0.4],
    [-2.5, -1.1, 1.25, 1.35, -0.5],
    [0.2, -2.5, 1.55, 1.85, 0.2],
    [1.9, -2.0, 1.15, 1.25, 0.8],
    [-1.7, -2.2, 1.05, 1.10, -0.7],
  ];
  const cornerFrameGroup = new THREE.Group();
  cornerFrameGroup.position.set(owTpX, 0, owTpZ);
  for (const [bx, bz, br, bh, ry] of cornerBoulders) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 0), ruinWallMat);
    rock.scale.set(1.05, bh / br, 0.92);
    rock.position.set(bx, bh * 0.42, bz);
    rock.rotation.set(0.25, ry, 0.18);
    cornerFrameGroup.add(rock);
  }
  addCircleCollider(owTpX + 2.8, owTpZ - 0.6, 1.25);
  addCircleCollider(owTpX - 2.6, owTpZ - 1.2, 1.15);
  addCircleCollider(owTpX + 0.2, owTpZ - 2.6, 1.45);

  for (const [mx, mz, sc, tiltZ] of [
    [-2.0, 0.4, 0.95, -0.34], [-1.5, -1.3, 0.82, -0.22],
    [2.0, 0.6, 0.88, 0.36], [1.6, -1.4, 0.78, 0.28], [0.1, -1.8, 0.90, 0.12],
  ]) {
    const mGroup = new THREE.Group();
    mGroup.position.set(mx, 0, mz);
    mGroup.rotation.z = tiltZ;
    mGroup.rotation.y = rand() * Math.PI * 2;
    addMushroom(mGroup, {
      stemMat,
      capMat: glowingCapMats[0],
      h: sc * 1.15,
      scale: sc,
      withRing: sc >= 0.5,
      jitterX: 0.92 + rand() * 0.16,
      jitterZ: 0.92 + rand() * 0.16,
    });
    cornerFrameGroup.add(mGroup);
  }
  scene.add(cornerFrameGroup);

  // ─── 3d. Overworld Wild Strain Gathering Points (3 spots across 3 bands) ──
  const collectedStrains = loadCollectedStrains();
  const wildStrainRockGeo = new THREE.DodecahedronGeometry(0.46, 0);
  const wildStrainRockMat = new THREE.MeshStandardMaterial({
    map: ruinWallMat.map,
    emissive: 0x16282b,
    emissiveMap: ruinWallMat.map,
    emissiveIntensity: 0.30,
    roughness: 0.90,
    metalness: 0.05,
  });
  const strainHaloTex = softRadialTexture(
    'rgba(255, 255, 255, 0.88)',
    'rgba(255, 255, 255, 0)',
    0.40,
    'rgba(255, 255, 255, 0.34)'
  );
  const fieldInteractables = [
    ['overworld_strain_1', -24.5, -182.0, '外環濕原野生菌株'],
    ['overworld_strain_2', 31.0, -274.5, '古跡裂隙野生菌株'],
    ['overworld_strain_3', -20.0, -368.0, '深帶幽光野生菌株'],
  ].map(([id, x, z, subtitle]) => createWildStrainSpot({
    id,
    x,
    z,
    subtitle,
    parentGroup: scene,
    stemGeo,
    capGeo,
    gillGeo,
    gillMat,
    stemMat,
    rockGeo: wildStrainRockGeo,
    rockMat: wildStrainRockMat,
    haloTex: strainHaloTex,
    addCircleCollider,
    collected: collectedStrains.has(id),
  }));

  // ─── Spatial Ray-Integrated Fog (視線介質空間化霧) ────────────────────────
  // Exact analytical 1D ray integral along world Z across Plaza / Gate / 3-band Glow Mat Belt.
  const spatialFogUniforms = {
    uSpatialCamPos: { value: new THREE.Vector3() },
    uPlazaFogColor: { value: new THREE.Color() },
    uGateFogColor: { value: new THREE.Color() },
    uBeltFogColor: { value: new THREE.Color() },
    uMidBeltFogColor: { value: new THREE.Color() },
    uDeepBeltFogColor: { value: new THREE.Color() },
    uPlazaFogDensity: { value: SPEC.zones.plaza.fogDensity },
    uGateFogDensity: { value: 0.011 },
    uBeltFogDensity: { value: SPEC.zones.belt.fogDensity },
    uDeepBeltFogAdd: { value: 0.007 },
  };

  const patchedFogMaterials = new Set();
  function applySpatialFog(mat) {
    if (!mat || patchedFogMaterials.has(mat)) return;
    if (mat.fog === false || mat.isShaderMaterial) return;
    patchedFogMaterials.add(mat);
    const isAdditive = mat.blending === THREE.AdditiveBlending;
    const isSprite = Boolean(mat.isSpriteMaterial);
    const cacheKey = isSprite
      ? (isAdditive ? 'floor005-ow-spatial-fog-sprite-add-v2' : 'floor005-ow-spatial-fog-sprite-v2')
      : (isAdditive ? 'floor005-ow-spatial-fog-add-v2' : 'floor005-ow-spatial-fog-v2');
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
            uniform vec3 uPlazaFogColor;
            uniform vec3 uGateFogColor;
            uniform vec3 uBeltFogColor;
            uniform vec3 uMidBeltFogColor;
            uniform vec3 uDeepBeltFogColor;
            uniform float uPlazaFogDensity;
            uniform float uGateFogDensity;
            uniform float uBeltFogDensity;
            uniform float uDeepBeltFogAdd;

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

            float sfBeltFrac = sfAvgRamp( sfU0, sfU1, 40.0, 43.0 );
            float sfGateEnter = sfAvgRamp( sfU0, sfU1, 30.0, 32.0 );
            float sfGateFrac = max( 0.0, sfGateEnter - sfBeltFrac );
            float sfPlazaFrac = max( 0.0, 1.0 - sfGateEnter );
            float sfDeepBeltFrac = sfAvgRamp( sfU0, sfU1, 62.0, 420.0 );
            float sfMidEcoFrac = sfAvgRamp( sfU0, sfU1, 160.0, 200.0 );
            float sfDeepEcoFrac = sfAvgRamp( sfU0, sfU1, 295.0, 340.0 );

            float sfTauPlaza = sfRayLen * sfPlazaFrac * uPlazaFogDensity;
            float sfTauGate = sfRayLen * sfGateFrac * uGateFogDensity;
            float sfTauBelt = sfRayLen * ( sfBeltFrac * uBeltFogDensity + sfDeepBeltFrac * uDeepBeltFogAdd );
            float sfTauTotal = sfTauPlaza + sfTauGate + sfTauBelt;

            vec3 sfBeltColorLive = mix( uBeltFogColor, uMidBeltFogColor, sfMidEcoFrac );
            sfBeltColorLive = mix( sfBeltColorLive, uDeepBeltFogColor, sfDeepEcoFrac );

            vec3 sfFogColor = (
              uPlazaFogColor * sfTauPlaza +
              uGateFogColor * sfTauGate +
              sfBeltColorLive * sfTauBelt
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

  // ─── Cross-Page Landing Flag & Initial Spawn Resolution ──────────────────
  const SPAWN = { x: 0, z: 12.5, yaw: 0, pitch: 0.04 };
  const arrivalFlag = consumeSpawnFlag();
  const landedAtExcavation = arrivalFlag && arrivalFlag.dest === 'overworld_excavation';
  const landedFromObelisk = arrivalFlag && arrivalFlag.dest === 'overworld_plaza';
  const player = landedAtExcavation
    ? { ...SPEC.teleportCircle.overworldReturn }
    : { ...SPAWN };

  // ─── Shared BGM + Browser Autoplay Handling + Gate SFX ───────────────────
  let audioActivated = false;
  let soundOn = true;
  let fallbackActive = false;
  let ac = null, sfxMaster = null, fallbackGain = null, fallbackFilter = null, fallbackOsc = null;
  let steamLoopSrc = null, steamLoopFilter = null, steamLoopGain = null;
  let currentBgmTrack = landedAtExcavation ? 'plains' : 'town';
  let lastBgmIntensity = 1.0;
  let fumigationSfxUntil = 0;

  const STEAM_LOOP_MAX_GAIN = 0.06;
  const BGM_DUCK_MIN = 0.55;
  const BGM_DUCK_THRESHOLD = 0.025;

  const bgm = new BgmCrossfader({
    tracks: {
      town: '../floor-001/audio/floor-001-town-beginnings.ogg',
      plains: '../floor-001/audio/floor-001-emerald-plains.ogg',
      combat: '../floor-001/audio/floor-001-field-combat.ogg',
    },
    baseVolumes: { town: 0.40, plains: 0.48, combat: 0.52 },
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
      osc.frequency.value = 110;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const gain = ctx.createGain();
      gain.gain.value = soundOn ? 0.032 * lastBgmIntensity : 0;
      osc.connect(filter).connect(gain).connect(sfxMaster);
      osc.start();
      fallbackOsc = osc;
      fallbackFilter = filter;
      fallbackGain = gain;
    } catch { /* optional fallback */ }
  }

  function ensureSteamLoop() {
    if (!audioActivated || steamLoopSrc) return;
    const ctx = ensureWebAudio();
    if (!ctx) return;
    try {
      const len = Math.floor(ctx.sampleRate * 3.0);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const xf = Math.min(256, Math.floor(len * 0.02));
      for (let i = 0; i < xf; i++) {
        const w = i / xf;
        data[i] = data[i] * w + data[len - xf + i] * (1 - w);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 960;
      bp.Q.value = 1.05;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      src.connect(bp).connect(gain).connect(sfxMaster);
      src.start();

      steamLoopSrc = src;
      steamLoopFilter = bp;
      steamLoopGain = gain;
    } catch { /* optional continuous steam bed */ }
  }

  function playFumigationSfx() {
    if (!audioActivated || !soundOn) return;
    const ctx = ensureWebAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    fumigationSfxUntil = performance.now() + 2100;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2.05), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, t);
    bp.frequency.exponentialRampToValueAtTime(720, t + 1.85);
    bp.Q.value = 1.15;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.exponentialRampToValueAtTime(0.17, t + 0.22);
    sg.gain.exponentialRampToValueAtTime(0.0005, t + 1.98);
    src.connect(bp).connect(sg).connect(sfxMaster);
    src.start(t);

    for (const [freq, amp] of [[587.3, 0.08], [1174.6, 0.035], [1480, 0.02]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      g.gain.setValueAtTime(amp, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
      o.connect(g).connect(sfxMaster);
      o.start(t + 0.05);
      o.stop(t + 1.75);
    }
  }

  function playGatherChime() {
    if (!audioActivated || !soundOn) return;
    const ctx = ensureWebAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [freq, delay, amp, dur] of [[523.3, 0.0, 0.06, 0.36], [659.3, 0.09, 0.06, 0.42]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(amp, t + delay);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g).connect(sfxMaster);
      o.start(t + delay);
      o.stop(t + delay + dur + 0.04);
    }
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

  function updateBgmHud() {
    const label = currentBgmTrack === 'plains' ? '外環（plains）' : '無菌圈（town）';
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
    ensureSteamLoop();
    bgm.unlock();
    bgm.play(currentBgmTrack, { fadeInMs: 2200 });
    updateBgmHud();
  }

  function updateSceneAudioMix(gateSteamDepth, outerMix) {
    const nowMs = performance.now();
    const sfxDuck = (audioActivated && soundOn && nowMs < fumigationSfxUntil) ? 0.8 : 0;
    const duckDepth = Math.max(gateSteamDepth, sfxDuck);
    const targetBgmIntensity = lerp(1.0, BGM_DUCK_MIN, duckDepth);

    if (steamLoopGain && steamLoopFilter && ac) {
      const now = ac.currentTime;
      const targetSteamGain = (audioActivated && soundOn) ? gateSteamDepth * STEAM_LOOP_MAX_GAIN : 0;
      const targetSteamFreq = lerp(820, 1140, gateSteamDepth);
      steamLoopGain.gain.setTargetAtTime(targetSteamGain, now, targetSteamGain > 0 ? 0.22 : 0.16);
      steamLoopFilter.frequency.setTargetAtTime(targetSteamFreq, now, 0.28);
    }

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
      const targetFreq = outerMix > 0.5 ? 78 : 132;
      const targetCut = outerMix > 0.5 ? 210 : 420;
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

  // Culture vat finite state machine: idle -> culturing -> ready -> claimed -> idle
  const CULTURE_TRANSITIONS = {
    idle: new Set(['culturing']),
    culturing: new Set(['ready']),
    ready: new Set(['claimed']),
    claimed: new Set(['idle']),
  };
  const culture = {
    state: 'idle',
    strain: null,
    elapsed: 0,
    panelOpen: false,
  };
  const inventory = loadInventory();

  function isNearCultureVat() {
    return Math.hypot(player.x - CULTURE_VAT_POS.x, player.z - CULTURE_VAT_POS.z) <= CULTURE_INTERACT_RADIUS;
  }

  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Escape' && culture.panelOpen) {
      e.preventDefault();
      closeCulturePanel();
      return;
    }
    if (e.code === 'KeyE' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (isTeleportTransitionActive()) return;
      if (culture.panelOpen) {
        e.preventDefault();
        closeCulturePanel();
        return;
      }
      if (isNearCultureVat()) {
        e.preventDefault();
        handleVatInteract();
        return;
      }
      if (isNearTeleportCircle()) {
        e.preventDefault();
        handleTeleportInteract();
        return;
      }
      if (getNearGatherable()) {
        e.preventDefault();
        handleGatherInteract();
        return;
      }
    }
    if (culture.panelOpen || isTeleportTransitionActive()) return;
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
    if (culture.panelOpen || isTeleportTransitionActive()) return;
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
    const gateInnerHalf = SPEC.gateHalfW - pr;
    const maxR = SPEC.plazaRadius - 1.15;

    const enforceWorldBounds = (x, z, fromZ) => {
      const inGateX = Math.abs(x) < gateInnerHalf;
      if (fromZ >= SPEC.gateSouthZ && z < SPEC.gateSouthZ && !inGateX) {
        z = SPEC.gateSouthZ;
      } else if (fromZ <= SPEC.gateNorthZ && z > SPEC.gateNorthZ && !inGateX) {
        z = SPEC.gateNorthZ;
      }

      if (z >= SPEC.gateSouthZ) {
        const r = Math.hypot(x, z);
        if (r > maxR && !(z < -26 && inGateX)) {
          const s = maxR / r;
          x *= s;
          z *= s;
        }
      } else if (z > SPEC.gateNorthZ) {
        x = clamp(x, -gateInnerHalf, gateInnerHalf);
      } else {
        x = clamp(x, -SPEC.beltHalfW, SPEC.beltHalfW);
        z = Math.max(z, SPEC.beltMinZ);
      }
      return [x, z];
    };

    [nx, nz] = enforceWorldBounds(nx, nz, prevZ);

    for (const c of circleColliders) {
      const dx = nx - c.x, dz = nz - c.z;
      const d = Math.hypot(dx, dz), min = c.r + pr;
      if (d < min && d > 1e-4) {
        nx = c.x + (dx / d) * min;
        nz = c.z + (dz / d) * min;
      }
    }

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

    [nx, nz] = enforceWorldBounds(nx, nz, prevZ);
    return [clamp(nx, -SPEC.beltHalfW, SPEC.beltHalfW), clamp(nz, SPEC.beltMinZ, SPEC.plazaRadius - 1.2)];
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
    showHint('已啟動共用 BGM 與環境聲景。往北穿過熏蒸門可體驗感官與曲目切換。', 4000);
  });

  $('btn-sound').addEventListener('click', () => {
    if (!audioActivated) {
      activateAudioOnGesture();
      return;
    }
    soundOn = !soundOn;
    if (!soundOn) {
      fumigationSfxUntil = 0;
    }
    bgm.setMuted(!soundOn);
    if (sfxMaster) sfxMaster.gain.value = soundOn ? 0.85 : 0;
    if (!soundOn && steamLoopGain && ac) {
      steamLoopGain.gain.setTargetAtTime(0, ac.currentTime, 0.05);
    }
    updateBgmHud();
  });

  $('btn-sky').addEventListener('click', () => {
    skyPreviewMode = (skyPreviewMode + 1) % 3;
    if (skyPreviewMode === 0) {
      skyClock.sync();
      setButtonLabel('btn-sky', '🕒', '天幕：現實 JST', 'JST');
      $('btn-sky').classList.remove('on');
    } else if (skyPreviewMode === 1) {
      skyClock.setHours(22.5);
      skyClock.setSpeed(1);
      setButtonLabel('btn-sky', '🌙', '預覽：深夜天幕', '深夜');
      $('btn-sky').classList.add('on');
    } else {
      skyClock.setHours(12.5);
      skyClock.setSpeed(1);
      setButtonLabel('btn-sky', '☀', '預覽：正午天幕', '正午');
      $('btn-sky').classList.add('on');
    }
  });

  function computeLookNorth() {
    return smooth(-0.45, 0.45, Math.cos(player.yaw) * Math.cos(player.pitch));
  }

  $('btn-reset').addEventListener('click', () => {
    if (isTeleportTransitionActive()) return;
    if (culture.panelOpen) closeCulturePanel();
    keys.clear();
    resetTouchControls();
    Object.assign(player, SPAWN);
    smoothLookNorth = computeLookNorth();
    lastZoneKey = 'plaza';
    lastOutside = false;
    switchZoneBgm('town');
    updateBgmHud();
    syncTeleportUi(true);
    syncGatherUi(true);
    syncHudDisplay('plaza', 0, 0, 0, 0);
    showHint('已回到無菌圈轉移門廣場。');
  });

  // ─── Hidden Teleport Circle Controller (遠北挖掘場隱藏傳送陣 → 迷宮頁) ──
  const teleportInteractBtn = $('teleport-interact-btn');
  const teleportInteractFullEl = $('teleport-interact-full');
  const teleportInteractShortEl = $('teleport-interact-short');

  let teleportCooldown = arrivalFlag ? SPEC.teleportCircle.cooldownSec : 0;
  let lastTeleportSig = '';

  function isNearTeleportCircle() {
    if (culture.panelOpen || isTeleportTransitionActive()) return false;
    const d = Math.hypot(
      player.x - SPEC.teleportCircle.overworld.x,
      player.z - SPEC.teleportCircle.overworld.z
    );
    return d <= SPEC.teleportCircle.interactRadius;
  }

  function syncTeleportUi(force = false) {
    const near = isNearTeleportCircle();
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
      : '按 E 啟動・傳送陣（進入迷宮）';
    teleportInteractShortEl.textContent = cooling ? '冷卻中…' : '傳送陣';
    teleportInteractBtn.setAttribute('aria-label', '啟動隱藏傳送陣，傳送進入迷宮入口層');
  }

  function handleTeleportInteract() {
    if (isTeleportTransitionActive() || teleportCooldown > 0) return false;
    if (!isNearTeleportCircle()) return false;
    activateAudioOnGesture();
    keys.clear();
    resetTouchControls();
    playTeleportSfx(ensureWebAudio(), sfxMaster, soundOn, audioActivated, 'out');
    syncTeleportUi(true);
    return startOutgoingTeleport({
      targetUrl: './labyrinth.html',
      dest: 'labyrinth_entry',
      from: 'overworld',
      label: '傳送陣啟動・前往迷宮入口層…',
      durationMs: 1450,
      onWriteState: () => {
        saveInventory(inventory);
        saveCollectedStrains(collectedStrains);
      },
    });
  }

  if (teleportInteractBtn) {
    teleportInteractBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleTeleportInteract();
    });
  }

  // ─── Overworld Wild Strain Gathering Controller ──────────────────────────
  const gatherInteractBtn = $('gather-interact-btn');
  const gatherInteractFullEl = $('gather-interact-full');
  const gatherInteractShortEl = $('gather-interact-short');
  let lastGatherSig = '';

  function getNearGatherable() {
    if (culture.panelOpen || isTeleportTransitionActive()) return null;
    let best = null;
    let bestDist = Infinity;
    for (const item of fieldInteractables) {
      if (item.collected) continue;
      const d = Math.hypot(player.x - item.x, player.z - item.z);
      if (d <= item.radius && d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    return best;
  }

  function syncGatherUi(force = false) {
    const near = getNearGatherable();
    const show = Boolean(near);
    const sig = show ? near.id : 'none';
    if (!force && sig === lastGatherSig) return;
    lastGatherSig = sig;
    if (!gatherInteractBtn || !gatherInteractFullEl || !gatherInteractShortEl) return;
    gatherInteractBtn.hidden = !show;
    if (!show) return;
    gatherInteractBtn.disabled = false;
    gatherInteractBtn.classList.add('ready');
    gatherInteractFullEl.textContent = `按 E 採集・${WILD_STRAIN_ITEM_NAME}（${near.subtitle}）`;
    gatherInteractShortEl.textContent = `採集・${WILD_STRAIN_ITEM_NAME}`;
    gatherInteractBtn.setAttribute('aria-label', `採集${near.subtitle}`);
  }

  function handleGatherInteract() {
    const near = getNearGatherable();
    if (!near || near.collected) return false;
    activateAudioOnGesture();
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
    playGatherChime();
    showHint(`採集到「${WILD_STRAIN_ITEM_NAME} ×1」（${near.subtitle}，已收進背包，累計 ${nextCount}/${TOTAL_WILD_STRAINS}）。`, 4600);
    syncGatherUi(true);
    return true;
  }

  function updateGatherables() {
    for (const item of fieldInteractables) {
      if (!item.collected) {
        const pulse = 0.88 + 0.16 * Math.sin(elapsed * 2.4 + item.x);
        item.halo.scale.setScalar(1.85 * pulse);
        item.haloMat.opacity = 0.42 + 0.16 * Math.sin(elapsed * 2.4 + item.x);
      }
    }
    syncGatherUi(false);
  }

  if (gatherInteractBtn) {
    gatherInteractBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activateAudioOnGesture();
      handleGatherInteract();
    });
  }

  // ─── Culture Vat Interaction & Inventory HUD ─────────────────────────────
  const interactBtn = $('interact-btn');
  const interactFullEl = $('interact-full');
  const interactShortEl = $('interact-short');
  const cultureModalEl = $('culture-modal');
  const culturePanelEl = $('culture-panel');
  const cultureDescEl = $('culture-panel-desc');
  const cultureBodyEl = $('culture-body');
  const cultureCloseBtn = $('culture-close');
  const hudCultureEl = $('hud-culture');
  const hudCultureLabelEl = $('hud-culture-label');
  const hudCultureTrackEl = $('hud-culture-track');
  const hudCultureBarEl = $('hud-culture-bar');
  const hudInvSummaryEl = $('hud-inv-summary');

  let prevFocusEl = null;
  let panelBarEl = null;
  let panelTrackEl = null;
  let panelPctEl = null;
  let panelRemEl = null;
  let lastCultureHudSig = '';
  let lastInteractSig = '';
  const tmpLiquidCol = new THREE.Color();
  const tmpEmissiveCol = new THREE.Color();
  const tmpTargetLiquidCol = new THREE.Color();
  const tmpTargetEmissiveCol = new THREE.Color();

  function transitionCulture(nextState) {
    const allowed = CULTURE_TRANSITIONS[culture.state];
    if (!allowed || !allowed.has(nextState)) return false;
    culture.state = nextState;
    return true;
  }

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

  function clearPanelRefs() {
    panelBarEl = null;
    panelTrackEl = null;
    panelPctEl = null;
    panelRemEl = null;
  }

  function renderCulturePanel() {
    if (!cultureBodyEl || !cultureDescEl) return;
    clearPanelRefs();
    cultureBodyEl.replaceChildren();

    if (culture.state === 'idle') {
      cultureDescEl.textContent = `選擇菌株開始培養（演示加速：全程約 ${CULTURE_DURATION_SEC} 秒）。`;
      const list = document.createElement('div');
      list.className = 'strain-list';
      for (const s of CULTURE_STRAINS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'strain-btn';
        btn.setAttribute('aria-label', `培養 ${s.name}，產出 ${s.product}`);

        const dot = document.createElement('span');
        dot.className = 'strain-dot';
        dot.style.color = s.hex;
        dot.style.background = s.hex;
        dot.setAttribute('aria-hidden', 'true');

        const copy = document.createElement('span');
        copy.className = 'strain-copy';
        const main = document.createElement('span');
        main.className = 'strain-main';
        main.textContent = `${s.name} → ${s.product}`;
        const sub = document.createElement('span');
        sub.className = 'strain-sub';
        sub.textContent = s.desc;

        copy.append(main, sub);
        btn.append(dot, copy);
        btn.addEventListener('click', () => startCulture(s.id));
        list.appendChild(btn);
      }
      cultureBodyEl.appendChild(list);

      const actions = document.createElement('div');
      actions.className = 'culture-actions';
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.textContent = '取消';
      cancelBtn.addEventListener('click', () => closeCulturePanel());
      actions.appendChild(cancelBtn);
      cultureBodyEl.appendChild(actions);
      return;
    }

    if ((culture.state === 'culturing' || culture.state === 'ready') && culture.strain) {
      const isReady = culture.state === 'ready';
      const pct = isReady ? 100 : Math.min(99, Math.floor((culture.elapsed / CULTURE_DURATION_SEC) * 100));
      const rem = isReady ? 0 : Math.max(1, Math.ceil(CULTURE_DURATION_SEC - culture.elapsed));
      cultureDescEl.textContent = isReady
        ? '培養批次已完成，可立即領取成品收入背包。'
        : '目前批次正在無菌培養中，完成前無法重複啟動第二份。';

      const box = document.createElement('div');
      box.className = 'culture-status';

      const head = document.createElement('div');
      head.className = 'culture-status-head';
      const nameEl = document.createElement('strong');
      nameEl.textContent = `${culture.strain.name} → ${culture.strain.product}`;
      const badge = document.createElement('span');
      badge.className = isReady ? 'culture-badge ready' : 'culture-badge';
      badge.textContent = isReady ? '可領取' : '培養中';
      head.append(nameEl, badge);

      const track = document.createElement('div');
      track.className = 'culture-bar';
      track.setAttribute('role', 'progressbar');
      track.setAttribute('aria-label', `${culture.strain.name} 培養進度`);
      track.setAttribute('aria-valuemin', '0');
      track.setAttribute('aria-valuemax', '100');
      track.setAttribute('aria-valuenow', String(pct));
      const fill = document.createElement('i');
      fill.style.width = `${pct}%`;
      fill.style.background = culture.strain.hex;
      track.appendChild(fill);

      const meta = document.createElement('div');
      meta.className = 'culture-meta';
      const pctEl = document.createElement('span');
      pctEl.textContent = `進度 ${pct}%`;
      const remEl = document.createElement('span');
      remEl.textContent = isReady ? '已就緒' : `剩餘約 ${rem} 秒`;
      meta.append(pctEl, remEl);

      box.append(head, track, meta);
      cultureBodyEl.appendChild(box);

      if (!isReady) {
        panelTrackEl = track;
        panelBarEl = fill;
        panelPctEl = pctEl;
        panelRemEl = remEl;
      }

      const actions = document.createElement('div');
      actions.className = 'culture-actions';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = isReady ? '稍後領取' : '關閉繼續漫遊';
      closeBtn.addEventListener('click', () => closeCulturePanel());
      actions.appendChild(closeBtn);
      if (isReady) {
        const claimBtn = document.createElement('button');
        claimBtn.type = 'button';
        claimBtn.className = 'btn-primary';
        claimBtn.textContent = `領取「${culture.strain.product}」`;
        claimBtn.addEventListener('click', () => claimCulture());
        actions.appendChild(claimBtn);
      }
      cultureBodyEl.appendChild(actions);
    }
  }

  function openCulturePanel() {
    if (!cultureModalEl || !culturePanelEl) return;
    keys.clear();
    resetTouchControls();
    prevFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    culture.panelOpen = true;
    renderCulturePanel();
    cultureModalEl.hidden = false;
    syncCultureUi(true);
    const firstFocusable = cultureBodyEl.querySelector('button.btn-primary, button.strain-btn, button') || cultureCloseBtn;
    if (firstFocusable instanceof HTMLElement) firstFocusable.focus();
  }

  function closeCulturePanel() {
    if (!culture.panelOpen) return;
    culture.panelOpen = false;
    clearPanelRefs();
    if (cultureModalEl) cultureModalEl.hidden = true;
    syncCultureUi(true);
    if (prevFocusEl && prevFocusEl.isConnected && !prevFocusEl.hidden && prevFocusEl !== document.body) {
      try { prevFocusEl.focus(); } catch {}
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    prevFocusEl = null;
  }

  function startCulture(strainId) {
    // Re-entry guard: never start a second batch unless strictly idle
    if (culture.state !== 'idle') {
      showHint('培養槽正在培養中，請等待當前批次完成。', 3200);
      return false;
    }
    const strain = CULTURE_STRAINS.find((s) => s.id === strainId);
    if (!strain) return false;
    if (!transitionCulture('culturing')) return false;
    culture.strain = strain;
    culture.elapsed = 0;
    closeCulturePanel();
    syncCultureUi(true);
    showHint(`開始培養「${strain.name}」→ ${strain.product}（約 ${CULTURE_DURATION_SEC} 秒）。`, 4000);
    return true;
  }

  function claimCulture() {
    if (culture.state !== 'ready' || !culture.strain) return false;
    const product = culture.strain.product;
    if (!transitionCulture('claimed')) return false;
    const nextCount = (inventory.get(product) || 0) + 1;
    inventory.set(product, nextCount);
    saveInventory(inventory);
    closeCulturePanel();
    renderInventoryHud();
    culture.strain = null;
    culture.elapsed = 0;
    transitionCulture('idle');
    syncCultureUi(true);
    showHint(`已領取「${product} ×1」（背包共 ${nextCount} 個），培養槽已重置可再培養。`, 4400);
    return true;
  }

  function handleVatInteract() {
    if (!isNearCultureVat()) return;
    if (culture.state === 'idle' || culture.state === 'culturing') {
      openCulturePanel();
    } else if (culture.state === 'ready') {
      claimCulture();
    }
  }

  function syncCultureUi(force = false) {
    const pct = culture.state === 'ready'
      ? 100
      : culture.state === 'culturing'
        ? Math.min(99, Math.floor((culture.elapsed / CULTURE_DURATION_SEC) * 100))
        : 0;
    const rem = culture.state === 'culturing'
      ? Math.max(1, Math.ceil(CULTURE_DURATION_SEC - culture.elapsed))
      : 0;
    const strainName = culture.strain ? culture.strain.name : '';
    const productName = culture.strain ? culture.strain.product : '';

    // 1) Persistent HUD culture progress bar (visible during culturing & ready)
    const hudSig = `${culture.state}|${strainName}|${pct}`;
    if (force || hudSig !== lastCultureHudSig) {
      lastCultureHudSig = hudSig;
      if (hudCultureEl && hudCultureLabelEl && hudCultureBarEl && hudCultureTrackEl) {
        if (culture.state === 'culturing' && culture.strain) {
          hudCultureEl.hidden = false;
          hudCultureEl.classList.remove('ready');
          hudCultureLabelEl.textContent = `${strainName} ${pct}%`;
          hudCultureBarEl.style.width = `${pct}%`;
          hudCultureBarEl.style.background = culture.strain.hex;
          hudCultureTrackEl.setAttribute('aria-valuenow', String(pct));
        } else if (culture.state === 'ready' && culture.strain) {
          hudCultureEl.hidden = false;
          hudCultureEl.classList.add('ready');
          hudCultureLabelEl.textContent = `完成・領取${productName}`;
          hudCultureBarEl.style.width = '100%';
          hudCultureBarEl.style.background = culture.strain.hex;
          hudCultureTrackEl.setAttribute('aria-valuenow', '100');
        } else {
          hudCultureEl.hidden = true;
          hudCultureEl.classList.remove('ready');
          hudCultureBarEl.style.width = '0%';
          hudCultureTrackEl.setAttribute('aria-valuenow', '0');
        }
      }
      if (culture.panelOpen && culture.state === 'culturing' && panelBarEl && panelTrackEl && panelPctEl && panelRemEl) {
        panelBarEl.style.width = `${pct}%`;
        panelTrackEl.setAttribute('aria-valuenow', String(pct));
        panelPctEl.textContent = `進度 ${pct}%`;
        panelRemEl.textContent = `剩餘約 ${rem} 秒`;
      }
    }

    // 2) Proximity interact prompt / mobile touch button
    const near = isNearCultureVat();
    const showPrompt = near && !culture.panelOpen;
    const interactSig = `${showPrompt}|${culture.state}|${productName}|${pct}`;
    if (force || interactSig !== lastInteractSig) {
      lastInteractSig = interactSig;
      if (interactBtn && interactFullEl && interactShortEl) {
        interactBtn.hidden = !showPrompt;
        interactBtn.classList.toggle('ready', culture.state === 'ready');
        if (showPrompt) {
          if (culture.state === 'ready') {
            interactFullEl.textContent = `按 E 領取・${productName}`;
            interactShortEl.textContent = `領取・${productName}`;
            interactBtn.setAttribute('aria-label', `領取培養成品：${productName}`);
          } else if (culture.state === 'culturing') {
            interactFullEl.textContent = `按 E 培養中（${pct}%）`;
            interactShortEl.textContent = `培養中 ${pct}%`;
            interactBtn.setAttribute('aria-label', `查看培養進度，目前 ${pct}%`);
          } else {
            interactFullEl.textContent = '按 E 互動・培養槽';
            interactShortEl.textContent = '互動・培養槽';
            interactBtn.setAttribute('aria-label', '開啟培養槽選株面板');
          }
        }
      }
    }
  }

  function updateCulture(dt) {
    if (culture.state === 'culturing') {
      culture.elapsed = Math.min(CULTURE_DURATION_SEC, culture.elapsed + dt);
      if (culture.elapsed >= CULTURE_DURATION_SEC) {
        if (transitionCulture('ready')) {
          if (culture.panelOpen) {
            renderCulturePanel();
            const claimBtn = cultureBodyEl && cultureBodyEl.querySelector('button.btn-primary');
            if (claimBtn instanceof HTMLElement) claimBtn.focus();
          }
          syncCultureUi(true);
          showHint(`培養完成：「${culture.strain.product}」已就緒，靠近培養槽互動即可領取！`, 5200);
        }
      }
    }

    // Auto-close panel if player moves out of 2.5 m interaction radius
    if (culture.panelOpen && !isNearCultureVat()) {
      closeCulturePanel();
    }

    // Update 3D culture vat liquid level & color
    let fillLevel = 0.54 + Math.sin(elapsed * 1.4) * 0.015;
    if (culture.state === 'culturing' && culture.strain) {
      const p = clamp(culture.elapsed / CULTURE_DURATION_SEC, 0, 1);
      fillLevel = lerp(0.56, 1.38, p) + Math.sin(elapsed * 3.8) * 0.018;
      tmpTargetLiquidCol.setHex(culture.strain.liquidColor);
      tmpTargetEmissiveCol.setHex(culture.strain.emissiveColor);
      tmpLiquidCol.copy(CULTURE_IDLE_LIQUID_COL).lerp(tmpTargetLiquidCol, p);
      tmpEmissiveCol.copy(CULTURE_IDLE_EMISSIVE_COL).lerp(tmpTargetEmissiveCol, p);
      vatVisuals.liquidMat.color.copy(tmpLiquidCol);
      vatVisuals.liquidMat.emissive.copy(tmpEmissiveCol);
      vatVisuals.liquidMat.emissiveIntensity = lerp(0.46, 0.96, p) + Math.sin(elapsed * 4.5) * 0.08;
      vatVisuals.meniscusMat.emissive.copy(tmpEmissiveCol);
      vatVisuals.meniscusMat.emissiveIntensity = vatVisuals.liquidMat.emissiveIntensity + 0.34;
      vatVisuals.statusRingMat.color.copy(tmpLiquidCol);
      vatVisuals.statusRingMat.emissive.copy(tmpEmissiveCol);
      vatVisuals.statusRingMat.emissiveIntensity = 0.72 + Math.sin(elapsed * 3.4) * 0.22;
    } else if (culture.state === 'ready' && culture.strain) {
      fillLevel = 1.40 + Math.sin(elapsed * 3.0) * 0.02;
      const pulse = Math.sin(elapsed * 5.0);
      tmpTargetLiquidCol.setHex(culture.strain.liquidColor);
      tmpTargetEmissiveCol.setHex(culture.strain.emissiveColor);
      vatVisuals.liquidMat.color.copy(tmpTargetLiquidCol);
      vatVisuals.liquidMat.emissive.copy(tmpTargetEmissiveCol);
      vatVisuals.liquidMat.emissiveIntensity = 1.05 + pulse * 0.32;
      vatVisuals.meniscusMat.emissive.copy(tmpTargetEmissiveCol);
      vatVisuals.meniscusMat.emissiveIntensity = 1.40 + pulse * 0.36;
      vatVisuals.statusRingMat.color.copy(tmpTargetLiquidCol);
      vatVisuals.statusRingMat.emissive.copy(tmpTargetEmissiveCol);
      vatVisuals.statusRingMat.emissiveIntensity = 1.15 + pulse * 0.42;
    } else {
      vatVisuals.liquidMat.color.copy(CULTURE_IDLE_LIQUID_COL);
      vatVisuals.liquidMat.emissive.copy(CULTURE_IDLE_EMISSIVE_COL);
      vatVisuals.liquidMat.emissiveIntensity = 0.40 + Math.sin(elapsed * 1.4) * 0.04;
      vatVisuals.meniscusMat.emissive.copy(CULTURE_IDLE_EMISSIVE_COL);
      vatVisuals.meniscusMat.emissiveIntensity = 0.76;
      vatVisuals.statusRingMat.color.copy(CULTURE_IDLE_RING_COL);
      vatVisuals.statusRingMat.emissive.copy(CULTURE_IDLE_RING_COL);
      vatVisuals.statusRingMat.emissiveIntensity = 0.42;
    }
    vatVisuals.liquid.scale.y = fillLevel;
    vatVisuals.liquid.position.y = 0.52 + fillLevel * 0.5;
    vatVisuals.meniscus.position.y = 0.52 + fillLevel;

    syncCultureUi(false);
  }

  if (interactBtn) {
    interactBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleVatInteract();
    });
  }
  if (cultureCloseBtn) {
    cultureCloseBtn.addEventListener('click', () => closeCulturePanel());
  }
  if (cultureModalEl && culturePanelEl) {
    cultureModalEl.addEventListener('click', (e) => {
      if (e.target === cultureModalEl) closeCulturePanel();
    });
    culturePanelEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const focusables = culturePanelEl.querySelectorAll('button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
  }
  renderInventoryHud();
  syncCultureUi(true);

  // ─── Animation & Sensory Contrast Loop ───────────────────────────────────
  const frameClock = new THREE.Clock();
  const tmpColorA = new THREE.Color();
  const tmpVec = new THREE.Vector3();
  const plazaFogDayCol = new THREE.Color(SPEC.zones.plaza.fogColor);
  const plazaFogNightCol = new THREE.Color(0x1b2c32);
  const plazaFogLiveCol = new THREE.Color(SPEC.zones.plaza.fogColor);
  const gateFogDayCol = new THREE.Color(0xc4d2cd);
  const gateFogNightCol = new THREE.Color(0x22363b);
  const gateFogLiveCol = new THREE.Color(0xc4d2cd);
  const beltFogCol = new THREE.Color(SPEC.zones.belt.fogColor);
  const midBeltFogCol = new THREE.Color(0x153340);
  const deepBeltFogCol = new THREE.Color(0x132a3c);
  const steamPlazaCol = new THREE.Color(0xaec7c1);
  const steamBeltCol = new THREE.Color(0x6d9390);
  const innerSteamPlazaCol = new THREE.Color(0xc8dcd6);
  const innerSteamBeltCol = new THREE.Color(0x7aa09d);
  const entryMistDayCol = new THREE.Color(0x8fb5b0);
  const entryMistNorthCol = new THREE.Color(0x98bbb5);
  const entryMistNightCol = new THREE.Color(0x223b40);

  let elapsed = 0;
  let lastZoneKey = landedAtExcavation ? 'excavation' : 'plaza';
  let lastOutside = landedAtExcavation;
  let bellSwing = 0;
  let steamBoost = 0;
  let smoothLookNorth = computeLookNorth();

  function zoneAt(x, z) {
    if (z > SPEC.gateSouthZ) return 'plaza';
    if (z >= SPEC.gateNorthZ) return 'gate';
    if (
      x >= SPEC.excavation.minX && x <= SPEC.excavation.maxX &&
      z >= SPEC.excavation.minZ && z <= SPEC.excavation.maxZ
    ) {
      return 'excavation';
    }
    if (
      x >= SPEC.westExcavation.minX && x <= SPEC.westExcavation.maxX &&
      z >= SPEC.westExcavation.minZ && z <= SPEC.westExcavation.maxZ
    ) {
      return 'excavationWest';
    }
    return 'belt';
  }

  function floorHeightAt(x, z) {
    if (z > -29.0) return 0.08;
    if (z > -30.0) return lerp(0.08, 0.10, smooth(29.0, 30.0, -z));
    if (z > -42.5) return 0.10;
    return lerp(0.10, 0.0, smooth(42.5, 43.4, -z));
  }

  function syncHudDisplay(zoneKey, outerMix, inGateFactor, gateSteamDepth, deeperBelt) {
    const zInfo = SPEC.zones[zoneKey];
    const zoneEl = $('hud-zone');
    let zoneLabel = zInfo.name;
    let liveScent = zInfo.scent;
    if (zoneKey === 'belt') {
      if (player.z < -310) {
        zoneLabel = '螢光菌毯外環・深帶幽原';
        liveScent = '濃重深層孢子霧與微冷菌絲氣息';
      } else if (player.z < -175) {
        zoneLabel = '螢光菌毯外環・古跡濕原';
        liveScent = '潮濕古石、苔霧與微涼孢子甜味';
      }
    }
    zoneEl.textContent = zoneLabel;
    zoneEl.className = `zone ${zInfo.cls}`;
    let liveTemp;
    let liveHum;
    let liveVis;
    if (zoneKey === 'excavation' || zoneKey === 'excavationWest') {
      liveTemp = zInfo.temp;
      liveHum = zInfo.hum;
      liveVis = zInfo.vis;
    } else {
      liveTemp = lerp(SPEC.zones.plaza.temp, SPEC.zones.belt.temp - deeperBelt * 1.2, outerMix) + inGateFactor * 4.5;
      liveHum = Math.round(lerp(SPEC.zones.plaza.hum, SPEC.zones.belt.hum + deeperBelt * 4, outerMix) + inGateFactor * 12);
      const hudBaseDensity = lerp(SPEC.zones.plaza.fogDensity, SPEC.zones.belt.fogDensity + deeperBelt * 0.006, outerMix);
      const hudDensity = Math.max(hudBaseDensity, hudBaseDensity + gateSteamDepth * 0.020 + inGateFactor * steamBoost * 0.014);
      liveVis = Math.max(8, Math.round(1.68 / Math.max(hudDensity, 0.002)));
    }
    $('hud-climate').textContent = `${liveTemp.toFixed(1)}°C／${clamp(liveHum, 28, 96)}%`;
    $('hud-vis').textContent = `${liveVis} m`;
    $('hud-scent').textContent = liveScent;
    const tDesc = skyClock.time;
    $('hud-sky').textContent = `${String(tDesc.hh).padStart(2, '0')}:${String(tDesc.mm).padStart(2, '0')} JST`;
    const humBar = $('hud-hum-bar');
    humBar.style.width = `${clamp(liveHum, 20, 100)}%`;
    humBar.style.background = (zoneKey === 'excavation' || zoneKey === 'excavationWest')
      ? '#dfc28c'
      : (outerMix > 0.5 ? (player.z < -310 ? '#78a8ff' : '#5ce8cf') : '#d6cdb4');
  }

  // Arrival transition coordination (waits for window load + first rendered 3D frame)
  let resolveSceneReady = null;
  let sceneReadyResolved = false;
  const sceneReadyPromise = new Promise((res) => { resolveSceneReady = res; });

  const initialHint = landedAtExcavation
    ? '傳送陣光粒子消散，已返回遠北遺跡挖掘場。'
    : landedFromObelisk
      ? '透過龕室傳送光碑返回卡爾路因・無菌圈廣場。'
      : '卡爾路因無菌圈：腳下是乾燥的白灰石板。往北穿過熏蒸門即可進入螢光菌毯外環。';

  if (arrivalFlag && arrivalFlag.transition) {
    runArrivalTeleport({
      readyPromise: sceneReadyPromise,
      label: landedFromObelisk ? '傳送抵達・無菌圈廣場' : '傳送抵達・遺跡挖掘場',
      durationMs: 1250,
    }).then(() => {
      teleportCooldown = SPEC.teleportCircle.cooldownSec;
      syncTeleportUi(true);
      showHint(initialHint, 4800);
    });
  } else {
    clearArrivalGuardIfIdle();
    showHint(initialHint, 5600);
  }

  function tick() {
    syncViewport();
    const dt = Math.min(frameClock.getDelta(), 0.05);
    elapsed += dt;

    if (teleportCooldown > 0 && !isTeleportTransitionActive()) {
      teleportCooldown = Math.max(0, teleportCooldown - dt);
    }

    // 1) Player movement (paused while culture panel is open or teleporting)
    let mx = 0, mz = 0;
    if (!culture.panelOpen && !isTeleportTransitionActive()) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) mz += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) mz -= 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      mx += stickMove.x;
      mz -= stickMove.y;
    }

    const mag = Math.hypot(mx, mz);
    const zoneKey = zoneAt(player.x, player.z);
    if (mag > 0.05) {
      const running = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(stickMove.x, stickMove.y) > 0.9;
      const terrainFactor = zoneKey === 'belt'
        ? SPEC.matSlowdown
        : (zoneKey === 'excavation' || zoneKey === 'excavationWest')
          ? 0.94
          : 1.0;
      const speed = (running ? SPEC.runSpeed : SPEC.walkSpeed) * terrainFactor * Math.min(mag, 1);
      const sx = mx / mag, sz = mz / mag;
      const dx = (Math.cos(player.yaw) * sx - Math.sin(player.yaw) * sz) * speed * dt;
      const dz = (-Math.sin(player.yaw) * sx - Math.cos(player.yaw) * sz) * speed * dt;
      [player.x, player.z] = resolveCollisions(player.x + dx, player.z + dz, player.x, player.z);
    }

    updateCulture(dt);
    updateGatherables();
    const distToTp = Math.hypot(player.x - owTpX, player.z - owTpZ);
    overworldTeleportCircle.update(dt, elapsed, distToTp, isTeleportTransitionActive());
    syncTeleportUi(false);

    const bobAmp = zoneKey === 'belt' ? 0.045 : 0.028;
    const bob = mag > 0.05 ? Math.sin(elapsed * (zoneKey === 'belt' ? 7.5 : 9.2)) * bobAmp : 0;
    const floorY = floorHeightAt(player.x, player.z);
    camera.position.set(player.x, floorY + SPEC.eyeHeight + bob, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');

    // 2) Shared Sky update + Spatial lighting & sightline-consistent atmosphere
    const ms = skyClock.tick(dt);
    if (sky) {
      sky.update(ms, dt);
    }

    const outerMix = smooth(-SPEC.gateSouthZ, -SPEC.gateNorthZ, -player.z);
    const inGateFactor = Math.exp(-Math.pow((player.z - gateMidZ) / 4.2, 2));
    const gateSteamDepth = smooth(0.06, 0.72, inGateFactor);
    const deeperBelt = smooth(55, 425, -player.z);

    const nightFactor = sky ? sky.lighting.night : 0;
    plazaSun.intensity = lerp(16.5, 6.2, nightFactor);
    plazaSun.color.setHex(0xfffaf0).lerp(tmpColorA.setHex(0xcfe0ec), nightFactor * 0.55);
    plazaFill.intensity = lerp(22.0, 14.5, nightFactor);
    plazaNorthFill.intensity = lerp(21.0, 13.5, nightFactor);
    plazaSouthFill.intensity = lerp(18.0, 11.5, nightFactor);

    limeFloorMat.emissiveIntensity = lerp(0.22, 0.11, nightFactor);
    limeWallMat.emissiveIntensity = lerp(0.22, 0.10, nightFactor);
    limeTrimMat.emissiveIntensity = lerp(0.18, 0.09, nightFactor);

    plazaFogLiveCol.copy(plazaFogDayCol).lerp(plazaFogNightCol, nightFactor);
    gateFogLiveCol.copy(gateFogDayCol).lerp(gateFogNightCol, nightFactor);
    const fogColorSpace = renderer.outputColorSpace;
    spatialFogUniforms.uSpatialCamPos.value.copy(camera.position);
    plazaFogLiveCol.getRGB(spatialFogUniforms.uPlazaFogColor.value, fogColorSpace);
    gateFogLiveCol.getRGB(spatialFogUniforms.uGateFogColor.value, fogColorSpace);
    beltFogCol.getRGB(spatialFogUniforms.uBeltFogColor.value, fogColorSpace);
    midBeltFogCol.getRGB(spatialFogUniforms.uMidBeltFogColor.value, fogColorSpace);
    deepBeltFogCol.getRGB(spatialFogUniforms.uDeepBeltFogColor.value, fogColorSpace);
    spatialFogUniforms.uGateFogDensity.value = 0.011 + steamBoost * 0.010;

    scene.fog.color.copy(plazaFogLiveCol);
    scene.fog.density = SPEC.zones.plaza.fogDensity;
    scene.background.copy(plazaFogLiveCol);

    camera.getWorldDirection(tmpVec);
    const targetLookNorth = smooth(-0.45, 0.45, -tmpVec.z);
    smoothLookNorth = lerp(smoothLookNorth, targetLookNorth, 1 - Math.exp(-dt * 8.0));
    const steamDarkMix = clamp(Math.max(smoothLookNorth, nightFactor * 0.85), 0, 1);
    steamMat.color.copy(steamPlazaCol).lerp(steamBeltCol, steamDarkMix);
    innerSteamMat.color.copy(innerSteamPlazaCol).lerp(innerSteamBeltCol, steamDarkMix);
    tmpColorA.copy(entryMistDayCol).lerp(entryMistNorthCol, smoothLookNorth).lerp(entryMistNightCol, nightFactor * 0.85);
    northEntrySteamMat.color.copy(tmpColorA);
    for (const v of mistVeils) {
      v.mat.color.copy(tmpColorA);
    }

    // 3) Fumigation Gate transition detection, steam surge, bell & BGM crossfade
    const newZone = zoneAt(player.x, player.z);
    if (newZone !== lastZoneKey) {
      if (newZone === 'gate') {
        bellSwing = 0.42;
        steamBoost = 1.0;
        playFumigationSfx();
        if (lastZoneKey === 'plaza') {
          showHint('進入北熏蒸門：銅鈴輕響、硫磺蒸氣湧出——門外就是濕熱的螢光菌毯外環', 4600);
        } else {
          showHint('返回北熏蒸門：蒸氣與石灰粉洗去孢子濕氣——前方是乾燥安靜的無菌圈廣場', 4600);
        }
      } else if ((newZone === 'belt' || newZone === 'excavation' || newZone === 'excavationWest') && !lastOutside) {
        lastOutside = true;
        switchZoneBgm('plains');
        if (newZone === 'belt') {
          showHint('踏出熏蒸門：濕熱土腥與發酵甜味撲面而來，腳下菌毯略微回彈，孢子霧漸濃', 4800);
        }
      } else if (newZone === 'excavation' && lastZoneKey === 'belt') {
        showHint('踏入遠北遺跡挖掘場：碎石地面與木架間散落著半埋石碑與遺物箱', 4000);
      } else if (newZone === 'excavationWest' && lastZoneKey === 'belt') {
        showHint('踏入西側遺跡挖掘區：廢棄木架與探坑間仍留有未運走的石碑與遺物箱', 4000);
      } else if (newZone === 'plaza' && lastOutside) {
        lastOutside = false;
        switchZoneBgm('town');
        showHint('回到無菌圈廣場：空氣立刻乾燥微涼、四周近乎無聲', 4200);
      }
      lastZoneKey = newZone;
      updateBgmHud();
    }

    updateSceneAudioMix(gateSteamDepth, outerMix);

    // 4) World animations (Transfer Gate, Fumigation Steam & Bell, Bioluminescence, Spores)
    portalRing.rotation.z = elapsed * 0.28;
    portalVeil.material.opacity = 0.2 + Math.sin(elapsed * 2.1) * 0.05;

    const boostDecay = newZone === 'gate' ? 0.30 : 0.85;
    steamBoost = Math.max(0, steamBoost - dt * boostDecay);
    bellSwing *= Math.exp(-dt * 1.4);
    gateBell.rotation.z = Math.sin(elapsed * 10) * bellSwing;

    const steamSpeed = 1 + steamBoost * 1.45 + gateSteamDepth * 0.95;
    steamMat.opacity = clamp(
      0.28 + gateSteamDepth * 0.30 + (0.35 + 0.65 * inGateFactor) * steamBoost * 0.16,
      0.26,
      0.68
    );
    steamMat.size = lerp(isPortrait ? 1.02 : 1.28, isPortrait ? 1.32 : 1.72, gateSteamDepth)
      + steamBoost * (isPortrait ? 0.08 : 0.14);

    const innerOpacity = clamp(gateSteamDepth * 0.52 + inGateFactor * steamBoost * 0.18, 0, 0.60);
    innerSteamMat.opacity = innerOpacity;
    innerSteamMat.size = lerp(isPortrait ? 0.92 : 1.18, isPortrait ? 1.18 : 1.52, gateSteamDepth)
      + steamBoost * (isPortrait ? 0.06 : 0.12);
    innerSteamParticles.visible = innerOpacity > 0.005;

    northEntrySteamMat.opacity = clamp(
      lerp(0.34, 0.12, gateSteamDepth) + steamBoost * 0.06,
      0.10,
      0.40
    );
    northEntrySteamMat.size = (isPortrait ? 1.26 : 1.56) + steamBoost * (isPortrait ? 0.06 : 0.10);
    for (const v of mistVeils) {
      const distFade = smooth(0.65, 2.25, Math.abs(player.z - v.z));
      const depthScale = lerp(1.0, 0.28, gateSteamDepth);
      v.mat.opacity = v.baseOpacity * distFade * depthScale;
      v.mesh.visible = v.mat.opacity > 0.005;
      v.mesh.position.x = Math.sin(elapsed * 0.42 + v.driftPhase) * 0.22;
    }

    const minClearR = isPortrait ? 1.45 : 1.0;
    const minClearRSq = minClearR * minClearR;
    const inwardPull = 0.16 + gateSteamDepth * 0.24 + steamBoost * 0.22;

    const stepSteam = (pos, vel, count, maxY, minY, pickX, zMin, zSpan) => {
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        let px = pos[idx];
        let py = pos[idx + 1] + vel[i] * steamSpeed * dt;
        let pz = pos[idx + 2];

        if (Math.abs(px) > 0.45) {
          px -= Math.sign(px) * inwardPull * dt;
        }
        px += Math.sin(elapsed * 1.45 + i * 1.17) * 0.22 * dt;

        if ((inGateFactor > 0.05 || Math.abs(player.z - SPEC.gateNorthZ) < 3.5) && py > 0.7 && py < 2.75) {
          const dx = px - player.x;
          const dz = pz - player.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < minClearRSq) {
            const dist = Math.sqrt(dSq);
            const pushDir = Math.abs(dx) > 0.06 ? Math.sign(dx) : (i % 2 === 0 ? 1 : -1);
            px += pushDir * (1 - dist / minClearR) * 3.4 * dt;
          }
        }

        if (py > maxY) {
          py = minY;
          px = pickX();
          pz = zMin + rand() * zSpan;
        }

        pos[idx] = clamp(px, -3.75, 3.75);
        pos[idx + 1] = py;
        pos[idx + 2] = pz;
      }
    };

    stepSteam(steamPos, steamVel, steamCount, 4.15, 0.18, pickSteamX, SPEC.gateNorthZ + 0.35, gateLen - 0.7);
    steamGeo.attributes.position.needsUpdate = true;

    if (innerSteamParticles.visible) {
      stepSteam(innerSteamPos, innerSteamVel, innerSteamCount, 3.65, 0.26, pickInnerSteamX, SPEC.gateNorthZ + 0.8, gateLen - 1.6);
      innerSteamGeo.attributes.position.needsUpdate = true;
    }

    stepSteam(northEntrySteamPos, northEntrySteamVel, northEntrySteamCount, 4.1, 0.16, pickNorthEntryX, SPEC.gateNorthZ - 1.7, 6.0);
    northEntrySteamGeo.attributes.position.needsUpdate = true;

    for (let i = 0; i < allBeltCapMats.length; i++) {
      allBeltCapMats[i].emissiveIntensity = 1.46 + Math.sin(elapsed * 1.3 + i * 2.1) * 0.30;
    }
    for (const gm of glowMats) {
      gm.mat.opacity = gm.base * (0.82 + 0.18 * Math.sin(elapsed * 1.1 + gm.phase));
    }
    for (const bl of bioLights) {
      bl.light.intensity = bl.base * (0.86 + 0.14 * Math.sin(elapsed * 1.2 + bl.phase));
    }

    for (let i = 0; i < sporeCount; i++) {
      const ph = sporePhase[i];
      sporePos[i * 3] += Math.sin(elapsed * 0.45 + ph) * 0.28 * dt;
      sporePos[i * 3 + 1] += Math.cos(elapsed * 0.6 + ph) * 0.14 * dt;
      sporePos[i * 3 + 2] += Math.sin(elapsed * 0.3 + ph * 1.7) * 0.18 * dt;
      if (sporePos[i * 3 + 1] < 0.25) sporePos[i * 3 + 1] = 7.6;
      if (sporePos[i * 3 + 1] > 8.2) sporePos[i * 3 + 1] = 0.4;
    }
    sporeGeo.attributes.position.needsUpdate = true;

    // 5) HUD update
    syncHudDisplay(newZone, outerMix, inGateFactor, gateSteamDepth, deeperBelt);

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
    page: 'overworld',
    player,
    setPlayer: (x, z, yaw = 0, pitch = 0.04) => {
      Object.assign(player, { x, z, yaw, pitch });
      smoothLookNorth = computeLookNorth();
      const zKey = zoneAt(x, z);
      lastZoneKey = zKey;
      lastOutside = zKey !== 'plaza';
      syncTeleportUi(true);
      syncGatherUi(true);
    },
    get zone() { return zoneAt(player.x, player.z); },
    get skyReady() { return Boolean(sky); },
    get inventory() { return Object.fromEntries(inventory); },
    get teleportCircleActivation() { return overworldTeleportCircle.getActivation(); },
    previewTeleportFx,
    get worldBounds() {
      return {
        beltMinZ: SPEC.beltMinZ,
        beltHalfW: SPEC.beltHalfW,
        excavation: SPEC.excavation,
        westExcavation: SPEC.westExcavation,
        teleportCircle: SPEC.teleportCircle.overworld,
      };
    },
  };

  syncTeleportUi(true);
  syncGatherUi(true);
  requestAnimationFrame(tick);
}
