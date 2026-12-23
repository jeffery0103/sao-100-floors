/**
 * 3D World Builder for Floor 73: Spire of Echoes (Whisper Market Town).
 * - Realistic Golden-Dusk Aincrad sky, cobblestone avenues, curbed sidewalks
 * - Enclosed medieval-library town skyline (reusing shared ../floor-001/models/env/*.glb)
 * - Overhead festoon lantern garlands, swaying cloth banners, barrels & book crates
 * - Main Character: SAO Kirito (46-bone animated player-run.glb + back-mounted sword)
 * - 6 Walking Anime Townsfolk on closed waypoint loops + 3 Idle-Breathing Core NPCs
 * - 3 Detailed Gilded Brass Clockwork Knights guarding the Corridor of Mirrors Bronze Gate
 */

import * as THREE from 'three';
import { getSmartGltfLoader, loadSmartGlb } from '../floor-001/glb-rig-loader.js';
import { loadTownPlayer } from '../floor-001/town-player.js';

const ENV_MODELS_BASE = new URL('../floor-001/models/env/', import.meta.url);

/**
 * Drop custom Unity-exported .glb files (<= 3 MB, Meshopt + WebP) into ./models/
 * and map their keys here to override the loaded character model:
 * e.g. linus: './models/linus.glb'
 */
const UNITY_GLB_OVERRIDES = {};

const NPC_GLB_MAP = {
  linus: { file: 'npc_blacksmith.glb', height: 1.78, role: 'npc_blacksmith' },
  seraphina: { file: 'ally_rapier_fencer.glb', height: 1.66, role: 'ally' },
  kaito: { file: 'npc_argo.glb', height: 1.72, role: 'npc_argo' }
};

function makeStonePlazaTextures() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#333944';
  ctx.fillRect(0, 0, 1024, 1024);

  const tile = 64;
  for (let row = 0; row < 1024 / tile; row++) {
    const offset = (row % 2) * (tile / 2);
    for (let col = -1; col < 1024 / tile + 1; col++) {
      const x = col * tile + offset;
      const y = row * tile;
      const s = 54 + Math.floor(Math.random() * 18);
      ctx.fillStyle = `rgb(${s}, ${s + 2}, ${s + 6})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(22, 26, 32, 0.72)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }

  ctx.strokeStyle = 'rgba(202, 162, 86, 0.36)';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 1008, 1008);
  ctx.fillStyle = 'rgba(218, 178, 98, 0.22)';
  ctx.font = 'bold 24px ui-monospace, monospace';
  ctx.fillText('1001001 // F073', 40, 50);

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(9, 9);

  const rc = document.createElement('canvas');
  rc.width = 512;
  rc.height = 512;
  const rctx = rc.getContext('2d');
  rctx.fillStyle = '#c4c4c4';
  rctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 64; i++) {
    const shade = 150 + Math.floor(Math.random() * 75);
    rctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    rctx.fillRect((i % 8) * 64 + 2, Math.floor(i / 8) * 64 + 2, 60, 60);
  }
  const rough = new THREE.CanvasTexture(rc);
  rough.colorSpace = THREE.NoColorSpace;
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.set(9, 9);

  return { albedo, rough };
}

function makeCobblestoneTexture(repeatX = 3, repeatY = 12) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d2a28';
  ctx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 16; row++) {
    const off = (row % 2) * 16;
    for (let col = -1; col < 17; col++) {
      const shade = 74 + Math.floor(Math.random() * 24);
      const warm = Math.floor(Math.random() * 10);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + 4}, ${shade - 4})`;
      ctx.fillRect(col * 32 + off + 2, row * 32 + 2, 28, 28);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function makeWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#533b28';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(26,17,10,0.28)' : 'rgba(122,86,54,0.22)';
    ctx.fillRect(0, i * 6, 256, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeGoldenDuskSkyDome() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#1e2a42');
  grad.addColorStop(0.32, '#35415e');
  grad.addColorStop(0.54, '#6d5868');
  grad.addColorStop(0.68, '#b87654');
  grad.addColorStop(0.79, '#d69c6b');
  grad.addColorStop(1.0, '#2c2930');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft warm dusk cloud bands
  for (let i = 0; i < 18; i++) {
    const cx = Math.random() * 512;
    const cy = 195 + Math.random() * 145;
    const rx = 45 + Math.random() * 85;
    const ry = 8 + Math.random() * 16;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(242, 198, 152, 0.14)' : 'rgba(220, 154, 120, 0.12)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle upper-sky stars
  ctx.fillStyle = 'rgba(240, 234, 218, 0.45)';
  for (let i = 0; i < 85; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 155, Math.random() * 1.2 + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(98, 32, 20),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
}

function buildFallbackCharacter({ coatColor, accentColor, scale = 1 }) {
  const root = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.62, metalness: 0.18 });
  const trimMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.35, metalness: 0.78 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1d222b, roughness: 0.75, metalness: 0.25 });

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.76, 0.17), darkMat);
  legL.position.set(-0.11, 0.38, 0);
  const legR = legL.clone();
  legR.position.x = 0.11;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.64, 0.24), coatMat);
  torso.position.y = 1.08;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.13), coatMat);
  armL.position.set(-0.29, 1.06, 0);
  const armR = armL.clone();
  armR.position.x = 0.29;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), darkMat);
  head.position.y = 1.56;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.12, 12), trimMat);
  collar.position.y = 1.42;

  [legL, legR, torso, armL, armR, head, collar].forEach((m) => { m.castShadow = true; });
  root.add(legL, legR, torso, armL, armR, head, collar);
  root.scale.setScalar(scale);
  root.userData.limbs = { legL, legR, armL, armR };
  return root;
}

function buildClockworkKnight(scale = 1.15) {
  const root = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xc89a4d, roughness: 0.28, metalness: 0.86 });
  const darkIron = new THREE.MeshStandardMaterial({ color: 0x262b35, roughness: 0.45, metalness: 0.78 });
  const copper = new THREE.MeshStandardMaterial({ color: 0x9c623d, roughness: 0.36, metalness: 0.8 });
  const grilleGlow = new THREE.MeshStandardMaterial({
    color: 0xf4c267, emissive: 0xe2972e, emissiveIntensity: 1.5, roughness: 0.22, metalness: 0.6
  });

  [-0.17, 0.17].forEach((x) => {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.44, 10), darkIron);
    thigh.position.set(x, 0.62, 0);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.44, 10), brass);
    shin.position.set(x, 0.24, 0.02);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.26), darkIron);
    foot.position.set(x, 0.04, 0.06);
    [thigh, shin, foot].forEach((m) => { m.castShadow = true; });
    root.add(thigh, shin, foot);
  });

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.26, 10), darkIron);
  waist.position.y = 0.92;
  const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.21, 0.52, 12), brass);
  cuirass.position.y = 1.28;
  cuirass.castShadow = true;
  const chestDial = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16), grilleGlow);
  chestDial.rotation.x = Math.PI / 2;
  chestDial.position.set(0, 1.32, 0.25);
  const dialBezel = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.022, 8, 20), copper);
  dialBezel.position.set(0, 1.32, 0.28);
  root.add(waist, cuirass, chestDial, dialBezel);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.04), i % 2 === 0 ? brass : copper);
    plate.position.set(Math.sin(a) * 0.24, 0.78, Math.cos(a) * 0.24);
    plate.rotation.y = a;
    plate.rotation.x = -0.18;
    plate.castShadow = true;
    root.add(plate);
  }

  [-1, 1].forEach((side) => {
    const pauldronOuter = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), brass);
    pauldronOuter.position.set(side * 0.37, 1.46, 0);
    pauldronOuter.rotation.z = side * -0.4;
    pauldronOuter.castShadow = true;
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.38, 10), darkIron);
    upperArm.position.set(side * 0.41, 1.22, 0);
    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.34, 10), copper);
    gauntlet.position.set(side * 0.42, 0.92, 0.08);
    gauntlet.rotation.x = -0.35;
    root.add(pauldronOuter, upperArm, gauntlet);
  });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.14, 10), darkIron);
  neck.position.y = 1.56;
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.32, 14), brass);
  helm.position.y = 1.76;
  helm.castShadow = true;
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 18), copper);
  crown.rotation.x = Math.PI / 2;
  crown.position.y = 1.92;
  const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.08), darkIron);
  visorFrame.position.set(0, 1.76, 0.13);
  const visorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.055, 0.09), grilleGlow);
  visorGlow.position.set(0, 1.76, 0.135);
  root.add(neck, helm, crown, visorFrame, visorGlow);

  const gearHalo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 8, 16), brass);
  gearHalo.position.set(0, 1.62, -0.26);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.04), copper);
    tooth.position.set(Math.cos(a) * 0.36, 1.62 + Math.sin(a) * 0.36, -0.26);
    tooth.rotation.z = a + Math.PI / 2;
    root.add(tooth);
  }
  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 16), brass);
  keyRing.position.set(0, 1.24, -0.34);
  root.add(gearHalo, keyRing);
  root.userData.clockKey = keyRing;
  root.userData.gearHalo = gearHalo;

  const halberd = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 2.5, 8), darkIron);
  shaft.position.y = 1.25;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.28), brass);
  blade.position.set(0, 2.28, 0.14);
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.38, 6), copper);
  spike.position.y = 2.66;
  halberd.add(shaft, blade, spike);
  halberd.position.set(-0.48, 0.02, 0.18);
  halberd.rotation.z = -0.05;
  root.add(halberd);

  const shield = new THREE.Group();
  const shieldBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.06), copper);
  const forkL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.07), brass);
  forkL.position.set(-0.14, 0.45, 0);
  const forkR = forkL.clone();
  forkR.position.x = 0.14;
  shield.add(shieldBody, forkL, forkR);
  shield.position.set(0.46, 1.0, 0.22);
  shield.rotation.y = 0.35;
  root.add(shield);

  root.scale.setScalar(scale);
  return root;
}

function buildReadingDesk(x, z, rotY, woodTex) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xe3dac5, roughness: 0.88 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc59a52, roughness: 0.32, metalness: 0.82 });

  const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.95), wood);
  top.position.y = 0.86;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  [[-0.9, -0.35], [0.9, -0.35], [-0.9, 0.35], [0.9, 0.35]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.86, 0.1), wood);
    leg.position.set(lx, 0.43, lz);
    leg.castShadow = true;
    g.add(leg);
  });

  const book = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.36), paper);
  book.position.set(-0.42, 0.94, 0.05);
  book.rotation.y = 0.18;
  const hornBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.28), wood);
  hornBase.position.set(0.52, 0.99, -0.05);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 16, 1, true), brass);
  horn.position.set(0.52, 1.24, 0.04);
  horn.rotation.x = Math.PI * 0.62;
  g.add(book, hornBase, horn);

  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function buildLanternGarland(p1, p2, sag, bulbCount, bulbMat, cableMat) {
  const g = new THREE.Group();
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(p1[0], p1[1], p1[2]),
    new THREE.Vector3((p1[0] + p2[0]) / 2, Math.min(p1[1], p2[1]) - sag, (p1[2] + p2[2]) / 2),
    new THREE.Vector3(p2[0], p2[1], p2[2])
  );
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.025, 6, false), cableMat);
  g.add(tube);

  for (let i = 1; i < bulbCount; i++) {
    const pt = curve.getPoint(i / bulbCount);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bulbMat);
    bulb.position.copy(pt);
    bulb.position.y -= 0.1;
    g.add(bulb);
  }
  return g;
}

function buildCrateBarrelCluster(x, z, woodMat, ironMat) {
  const g = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.78, 12), woodMat);
  barrel.position.set(0, 0.39, 0);
  barrel.castShadow = true;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.02, 6, 14), ironMat);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = 0.56;
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.68), woodMat);
  crate.position.set(0.62, 0.28, 0.16);
  crate.rotation.y = 0.3;
  crate.castShadow = true;
  const smallCrate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.46), woodMat);
  smallCrate.position.set(0.58, 0.77, 0.14);
  smallCrate.rotation.y = -0.25;
  smallCrate.castShadow = true;
  g.add(barrel, hoop, crate, smallCrate);
  g.position.set(x, 0, z);
  return g;
}

function groundObject(obj, targetHeight = null) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (targetHeight && size.y > 0.01) {
    const s = targetHeight / size.y;
    obj.scale.multiplyScalar(s);
    obj.updateMatrixWorld(true);
    box.setFromObject(obj);
  }
  obj.position.y -= box.min.y;
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

export function buildFloor73World(scene) {
  const colliders = []; // { x, z, r }
  const interactables = []; // { id, name, role, x, z, radius, mesh }
  const swayBanners = [];
  const idleRigs = []; // core NPC rigs with idle breathing
  const walkers = []; // walking anime townsfolk
  const props = []; // interactive world objects (benches, desks, carts, braziers)
  const brazierLights = []; // { light, baseIntensity, boost }

  const stone = makeStonePlazaTextures();
  const woodTex = makeWoodTexture();
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.76 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.45, metalness: 0.8 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc59a52, roughness: 0.3, metalness: 0.84 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x565c66, roughness: 0.86 });

  scene.add(makeGoldenDuskSkyDome());

  // Ground Plaza (84m x 84m)
  const groundMat = new THREE.MeshStandardMaterial({
    map: stone.albedo, roughnessMap: stone.rough, roughness: 0.84, metalness: 0.12
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(84, 84), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Grand Cobblestone Avenues (N-S & E-W Cross Streets)
  const nsRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 52),
    new THREE.MeshStandardMaterial({ map: makeCobblestoneTexture(3, 14), roughness: 0.85 })
  );
  nsRoad.rotation.x = -Math.PI / 2;
  nsRoad.position.set(0, 0.012, 2);
  nsRoad.receiveShadow = true;
  scene.add(nsRoad);

  const ewRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 8.2),
    new THREE.MeshStandardMaterial({ map: makeCobblestoneTexture(12, 3), roughness: 0.85 })
  );
  ewRoad.rotation.x = -Math.PI / 2;
  ewRoad.position.set(0, 0.014, 0);
  ewRoad.receiveShadow = true;
  scene.add(ewRoad);

  // Raised Stone Sidewalk Curbs lining the market square
  [[-12.5, 4.6, 15, 0.55], [12.5, 4.6, 15, 0.55], [-12.5, -4.6, 15, 0.55], [12.5, -4.6, 15, 0.55]].forEach(([x, z, w, d]) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), curbMat);
    curb.position.set(x, 0.08, z);
    curb.receiveShadow = true;
    scene.add(curb);
  });

  // Brass Floor Rings (73 Binary Tribute)
  [6.6, 14.5, 22.8].forEach((radius, idx) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.14, radius + 0.14, 72), brassMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02 + idx * 0.002;
    scene.add(ring);
  });

  // 3-Tier Stepped Stone Dais + Central Brass Astrolabe & Swinging Pendulum
  const daisMat = new THREE.MeshStandardMaterial({ color: 0x3b414d, roughness: 0.8 });
  const monumentGroup = new THREE.Group();
  [[3.6, 0.28], [2.9, 0.32], [2.1, 0.6]].forEach(([r, h], idx) => {
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.15, r, h, 24), daisMat);
    tier.position.y = idx * 0.32 + h / 2;
    tier.castShadow = true;
    tier.receiveShadow = true;
    monumentGroup.add(tier);
  });

  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.095, 14, 48), brassMat);
  ringOuter.position.y = 3.45;
  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.075, 14, 40), brassMat);
  ringInner.position.y = 3.45;
  const coreOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({ color: 0xe8bc6b, emissive: 0xd99b38, emissiveIntensity: 1.15, roughness: 0.2, metalness: 0.8 })
  );
  coreOrb.position.y = 3.45;
  const pendulumPivot = new THREE.Group();
  pendulumPivot.position.y = 2.6;
  const pendRod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 8), brassMat);
  pendRod.position.y = -0.58;
  const pendBob = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 18), brassMat);
  pendBob.rotation.x = Math.PI / 2;
  pendBob.position.y = -1.16;
  pendulumPivot.add(pendRod, pendBob);
  monumentGroup.add(ringOuter, ringInner, coreOrb, pendulumPivot);
  scene.add(monumentGroup);
  // Inner pedestal only (so Kirito can jump/step onto the outer 2 stone tiers!)
  colliders.push({ x: 0, z: 0, r: 2.05 });

  // Library Reading Desks & Barrels/Crates Street Props
  [
    { x: -6.8, z: 2.2, r: 0.4, title: '記憶公證處校對簿', text: '頁角蓋著萊納斯的紅印：今日清晨 06:00 完成三具守門偶校準，主風向 NNE，掛載蠟筒 #73。' },
    { x: 6.8, z: 2.2, r: -0.4, title: '留聲機聲學筆記', text: '塞拉菲娜的草稿：若發條機體編造未登錄記憶，主發條會在句尾漏拍並產生 `[喀噠—]` 聲紋尖峰。' }
  ].forEach((d) => {
    scene.add(buildReadingDesk(d.x, d.z, d.r, woodTex));
    colliders.push({ x: d.x, z: d.z, r: 1.25 });
    props.push({ id: `desk-${d.x < 0 ? 'w' : 'e'}`, type: 'inspect', prompt: `查閱：${d.title}`, title: d.title, text: d.text, x: d.x, z: d.z, radius: 2.5 });
  });
  [[-12.2, 11.2], [12.4, 11.2], [-12.2, -7.2], [11.8, -7.5], [-4.8, 14.5], [4.8, 14.5]].forEach(([x, z]) => {
    scene.add(buildCrateBarrelCluster(x, z, woodMat, ironMat));
    colliders.push({ x: x + 0.3, z: z + 0.1, r: 0.95 });
  });

  // Overhead Aincrad Steel Megastructure Ring & Trusses
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x262d3a, roughness: 0.52, metalness: 0.76 });
  const skyRing = new THREE.Mesh(new THREE.TorusGeometry(35, 0.9, 10, 48), trussMat);
  skyRing.rotation.x = Math.PI / 2;
  skyRing.position.y = 26;
  scene.add(skyRing);
  [-18, 0, 18].forEach((x) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 78), trussMat);
    beam.position.set(x, 24, 0);
    scene.add(beam);
  });

  // Town Streetlamp Poles with Swaying Banners & Festoon Lantern Garlands
  const lanternGlowMat = new THREE.MeshStandardMaterial({ color: 0xffd280, emissive: 0xe99f36, emissiveIntensity: 1.8 });
  const lampPositions = [[-8.2, -10], [8.2, -10], [-8.2, 10], [8.2, 10], [-14.5, 4.8], [14.5, 4.8]];
  lampPositions.forEach(([x, z], idx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 4.6, 10), ironMat);
    post.position.set(x, 2.3, z);
    post.castShadow = true;
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.42), lanternGlowMat);
    lamp.position.set(x, 4.85, z);
    const pt = new THREE.PointLight(0xffb85c, idx < 4 ? 14 : 9, 16, 1.5);
    pt.position.set(x, 4.85, z);
    scene.add(post, lamp, pt);
    colliders.push({ x, z, r: 0.4 });

    // Swaying Town Banner
    if (idx < 4) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), brassMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(x + (x < 0 ? 0.45 : -0.45), 3.65, z);
      const bannerMat = new THREE.MeshStandardMaterial({
        color: idx % 2 === 0 ? 0x7f1d1d : 0x1e3a5f, roughness: 0.85, side: THREE.DoubleSide
      });
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.85), bannerMat);
      banner.position.set(x + (x < 0 ? 0.5 : -0.5), 2.72, z);
      scene.add(arm, banner);
      swayBanners.push(banner);
    }
  });

  // Overhead Festoon Lantern Garlands slung across avenues
  scene.add(buildLanternGarland([-8.2, 4.6, 10], [8.2, 4.6, 10], 1.15, 10, lanternGlowMat, ironMat));
  scene.add(buildLanternGarland([-8.2, 4.6, -10], [8.2, 4.6, -10], 1.15, 10, lanternGlowMat, ironMat));
  scene.add(buildLanternGarland([-14.5, 4.6, 4.8], [-8.2, 4.6, 10], 0.75, 6, lanternGlowMat, ironMat));
  scene.add(buildLanternGarland([14.5, 4.6, 4.8], [8.2, 4.6, 10], 0.75, 6, lanternGlowMat, ironMat));

  // Corridor of Mirrors Bronze Gate (North end: z = -22)
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x3b424f, roughness: 0.82 });
  const gateArchL = new THREE.Mesh(new THREE.BoxGeometry(1.9, 7.8, 1.9), pillarMat);
  gateArchL.position.set(-4.3, 3.9, -22);
  gateArchL.castShadow = true;
  const gateArchR = gateArchL.clone();
  gateArchR.position.x = 4.3;
  const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.5, 2.2), pillarMat);
  gateLintel.position.set(0, 8.1, -22);
  scene.add(gateArchL, gateArchR, gateLintel);
  colliders.push({ x: -4.3, z: -22, r: 1.35 }, { x: 4.3, z: -22, r: 1.35 });

  const gateLeafL = new THREE.Mesh(new THREE.BoxGeometry(3.25, 7.0, 0.48), brassMat);
  gateLeafL.position.set(-1.68, 3.5, -22);
  gateLeafL.castShadow = true;
  const gateLeafR = gateLeafL.clone();
  gateLeafR.position.x = 1.68;
  scene.add(gateLeafL, gateLeafR);
  const gateBarrierCollider = { x: 0, z: -22, r: 2.8, active: true };
  colliders.push(gateBarrierCollider);

  let gateOpenProgress = 0;
  let gateOpening = false;

  // Enclosed Medieval-Library Town Skyline (Shared ../floor-001/models/env/*.glb)
  const gltfLoader = getSmartGltfLoader();
  function loadEnvProp(filename, placements) {
    const url = new URL(filename, ENV_MODELS_BASE).href;
    gltfLoader.load(
      url,
      (gltf) => {
        placements.forEach(({ x, z, rotY = 0, height, light = false, colliderR = 0, brazierIdx = -1 }) => {
          const clone = gltf.scene.clone(true);
          groundObject(clone, height);
          clone.position.x = x;
          clone.position.z = z;
          clone.rotation.y = rotY;
          scene.add(clone);
          if (light) {
            const pt = new THREE.PointLight(0xffa94d, 16, 16, 1.5);
            pt.position.set(x, height * 0.88, z);
            scene.add(pt);
            if (brazierIdx >= 0) {
              brazierLights[brazierIdx] = { light: pt, baseIntensity: 16, boost: 0 };
            }
          }
          if (colliderR > 0) colliders.push({ x, z, r: colliderR });
        });
      },
      undefined,
      () => {}
    );
  }

  // South Gatehouse (Town Entrance behind spawn) — archway passable, twin towers solid
  loadEnvProp('env_south_gatehouse.glb', [{ x: 0, z: 25, rotY: Math.PI, height: 13.5, colliderR: 0 }]);
  colliders.push({ x: -4.8, z: 25, r: 2.6 }, { x: 4.8, z: 25, r: 2.6 });
  // North Citadel (Spire of Echoes behind Bronze Gate)
  loadEnvProp('env_labyrinth_tower.glb', [{ x: 0, z: -36, rotY: 0, height: 34 }]);
  // West Town Row
  loadEnvProp('env_tudor_tavern_blue.glb', [
    { x: -19, z: 10, rotY: Math.PI / 2, height: 11, colliderR: 5.2 },
    { x: 19, z: -2, rotY: -Math.PI / 2, height: 10.8, colliderR: 5.0 }
  ]);
  // East & West Shops
  loadEnvProp('env_tudor_shop_red.glb', [
    { x: -19, z: -2, rotY: Math.PI / 2, height: 10.5, colliderR: 5.0 },
    { x: 19, z: 10, rotY: -Math.PI / 2, height: 10.5, colliderR: 5.0 }
  ]);
  loadEnvProp('env_blacksmith_stall.glb', [{ x: -16.5, z: -13, rotY: 0.65, height: 5.6, colliderR: 3.2 }]);
  loadEnvProp('env_clocktower.glb', [{ x: 19.5, z: -14.5, rotY: -0.5, height: 22, colliderR: 3.4 }]);
  // Street Furniture & Braziers (interactive!)
  const brazierCoords = [
    { x: -5.4, z: -19.2, height: 2.3 },
    { x: 5.4, z: -19.2, height: 2.3 },
    { x: -5.2, z: 5.2, height: 2.0 },
    { x: 5.2, z: 5.2, height: 2.0 }
  ];
  loadEnvProp(
    'env_gothic_brazier.glb',
    brazierCoords.map((b, i) => ({ ...b, light: true, colliderR: 0.7, brazierIdx: i }))
  );
  brazierCoords.forEach((b, i) => {
    props.push({ id: `brazier-${i}`, type: 'brazier', brazierIdx: i, prompt: '撥旺火盆：哥德式黃銅火盆', x: b.x, z: b.z, radius: 2.3 });
  });

  const benchCoords = [
    { x: -8.8, z: -2.2, rotY: Math.PI / 2, seatYaw: Math.PI / 2, label: '廣場西長椅' },
    { x: 8.8, z: -2.2, rotY: -Math.PI / 2, seatYaw: -Math.PI / 2, label: '廣場東長椅' },
    { x: -8.8, z: 15.2, rotY: Math.PI / 2, seatYaw: Math.PI / 2, label: '南街西長椅' },
    { x: 8.8, z: 15.2, rotY: -Math.PI / 2, seatYaw: -Math.PI / 2, label: '南街東長椅' }
  ];
  loadEnvProp('env_bench_planter.glb', benchCoords.map((b) => ({ x: b.x, z: b.z, rotY: b.rotY, height: 1.4 })));
  benchCoords.forEach((b, i) => {
    const id = `bench-${i}`;
    colliders.push({ id, x: b.x, z: b.z, r: 0.85 });
    // Center seatPos on the wooden slats (offset away from the planter on one end)
    // and slightly forward so calves clear the front bench edge.
    const fwdX = Math.sin(b.seatYaw);
    const fwdZ = Math.cos(b.seatYaw);
    const rightX = -Math.cos(b.seatYaw);
    const rightZ = Math.sin(b.seatYaw);
    props.push({
      id,
      type: 'seat',
      benchId: id,
      prompt: `坐下休息：${b.label}`,
      label: b.label,
      x: b.x,
      z: b.z,
      seatPos: {
        x: b.x + rightX * 0.42 + fwdX * 0.16,
        y: 0.0,
        z: b.z + rightZ * 0.42 + fwdZ * 0.16
      },
      seatYaw: b.seatYaw,
      radius: 2.2
    });
  });

  const cartDefs = [
    { x: -3.2, z: 10.2, rotY: 0.55, height: 2.4, title: '舊書與蠟筒推車', text: '貨架上堆滿密封的銅箔筆記與寫著 `73` 的備用蠟筒，散發淡淡的羊皮紙與機油香。' },
    { x: 3.4, z: 10.4, rotY: -0.55, height: 2.4, title: '旅人補給貨車', text: '備有抗音爆耳塞、乾燥黑麥麵包與回聲校對用黃銅小鈴。' },
    { x: -11.5, z: 2.6, rotY: 0.2, height: 2.3, title: '市場書攤', text: '貼著手寫告示：「真偽迴廊不看劍技多快，先問清楚校準時間再進門。」' }
  ];
  loadEnvProp('env_market_cart.glb', cartDefs.map((c) => ({ x: c.x, z: c.z, rotY: c.rotY, height: c.height, colliderR: 1.2 })));
  cartDefs.forEach((c, i) => {
    props.push({ id: `cart-${i}`, type: 'inspect', prompt: `檢視：${c.title}`, title: c.title, text: c.text, x: c.x, z: c.z, radius: 2.5 });
  });

  // Floating Illuminated Page / Dust Particles
  const pageCount = 130;
  const pagePos = new Float32Array(pageCount * 3);
  for (let i = 0; i < pageCount; i++) {
    pagePos[i * 3] = (Math.random() - 0.5) * 56;
    pagePos[i * 3 + 1] = 1.0 + Math.random() * 14;
    pagePos[i * 3 + 2] = (Math.random() - 0.5) * 56;
  }
  const pageGeo = new THREE.BufferGeometry();
  pageGeo.setAttribute('position', new THREE.BufferAttribute(pagePos, 3));
  scene.add(new THREE.Points(
    pageGeo,
    new THREE.PointsMaterial({ color: 0xf0d6a0, size: 0.14, transparent: true, opacity: 0.65 })
  ));

  // Core Interactive NPCs (Idle Breathing) & 3 Mirror Gatekeepers
  const npcDefs = [
    { id: 'linus', name: '首席檔案館長・萊納斯', role: '記憶公證處', x: -7.5, z: 5.5, rotY: 0.7, coat: 0x4a3426, accent: 0xe5b869, isAutomaton: false },
    { id: 'seraphina', name: '發條技師・塞拉菲娜', role: '校對鐘樓', x: 7.5, z: 5.5, rotY: -0.7, coat: 0x2f4f4f, accent: 0xf59e0b, isAutomaton: false },
    { id: 'kaito', name: '情報商・海斗', role: '二十問謎題莊家', x: 0, z: 9.5, rotY: Math.PI, coat: 0x1e2c44, accent: 0x38bdf8, isAutomaton: false },
    { id: 'gatekeeper-a', name: '鏡面守門偶・Alpha', role: '真偽迴廊守衛', x: -5.4, z: -15.5, rotY: 0.25, isAutomaton: true, scale: 1.15 },
    { id: 'gatekeeper-b', name: '鏡面守門偶・Beta', role: '真偽迴廊守衛', x: 0, z: -16.5, rotY: 0, isAutomaton: true, scale: 1.15 },
    { id: 'gatekeeper-c', name: '鏡面守門偶・Gamma', role: '真偽迴廊守衛', x: 5.4, z: -15.5, rotY: -0.25, isAutomaton: true, scale: 1.15 }
  ];

  npcDefs.forEach((def) => {
    const holder = new THREE.Group();
    holder.position.set(def.x, 0, def.z);
    holder.rotation.y = def.rotY;
    scene.add(holder);

    const mesh = def.isAutomaton
      ? buildClockworkKnight(def.scale || 1.15)
      : buildFallbackCharacter({ coatColor: def.coat, accentColor: def.accent, scale: def.scale || 1 });
    holder.add(mesh);

    colliders.push({ x: def.x, z: def.z, r: 0.65 });
    interactables.push({ ...def, radius: 3.1, mesh });

    const spec = NPC_GLB_MAP[def.id];
    if (spec && !UNITY_GLB_OVERRIDES[def.id]) {
      loadSmartGlb(spec.file, { targetHeight: spec.height, role: spec.role }).then((loaded) => {
        if (!loaded?.group) return;
        mesh.visible = false;
        holder.add(loaded.group);
        if (loaded.updatePose) idleRigs.push(loaded);
      }).catch(() => {});
    }

    if (UNITY_GLB_OVERRIDES[def.id]) {
      gltfLoader.load(UNITY_GLB_OVERRIDES[def.id], (gltf) => {
        mesh.visible = false;
        const model = gltf.scene;
        groundObject(model, 1.75);
        holder.add(model);
      });
    }
  });

  // 6 Living Walking Anime Townsfolk on Closed Waypoint Loops
  const walkerConfigs = [
    { file: 'ally_rapier_fencer.glb', role: 'ally', height: 1.65, speed: 1.55, path: [[-5.5, 16], [-5.5, 6], [-11, 2], [-11, 13]] },
    { file: 'npc_argo.glb', role: 'npc_argo', height: 1.70, speed: 1.75, path: [[5.5, 16], [11.5, 13], [11.5, 2], [5.5, 6]] },
    { file: 'player_swordsman.glb', role: 'player', height: 1.74, speed: 1.62, path: [[-4.2, -5.5], [4.2, -5.5], [10.5, -1.5], [10.5, -8.5], [-10.5, -8.5], [-10.5, -1.5]] },
    { file: 'npc_blacksmith.glb', role: 'npc_blacksmith', height: 1.78, speed: 1.38, path: [[-12.5, -10.5], [-6.5, -12], [-6.5, -6.5], [-12.5, -6.5]] },
    { file: 'ally_rapier_fencer.glb', role: 'ally', height: 1.64, speed: 1.5, path: [[12.5, -10.5], [6.5, -12], [6.5, -6.5], [12.5, -6.5]] },
    { file: 'player_swordsman.glb', role: 'player', height: 1.73, speed: 1.68, path: [[-3.5, 19.5], [3.5, 19.5], [3.5, 12.8], [-3.5, 12.8]] }
  ];

  walkerConfigs.forEach((wc, idx) => {
    const start = wc.path[0];
    const holder = new THREE.Group();
    holder.position.set(start[0], 0, start[1]);
    scene.add(holder);

    const w = {
      holder,
      x: start[0],
      z: start[1],
      path: wc.path,
      targetIdx: 1,
      speed: wc.speed,
      pauseTimer: idx * 0.7,
      walkPhase: idx * 1.1,
      rig: null
    };
    walkers.push(w);

    loadSmartGlb(wc.file, { targetHeight: wc.height, role: wc.role }).then((loaded) => {
      if (!loaded?.group) return;
      holder.add(loaded.group);
      w.rig = loaded;
    }).catch(() => {});
  });

  // Main Character: SAO Kirito (46-bone animated player-run.glb + back-mounted sword)
  const playerRoot = new THREE.Group();
  playerRoot.position.set(0, 0, 14);
  scene.add(playerRoot);

  const playerFallback = buildFallbackCharacter({ coatColor: 0x161922, accentColor: 0x38bdf8, scale: 1 });
  playerRoot.add(playerFallback);

  let kiritoRig = null;
  let kiritoSitBones = null;
  const _qSitThigh = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.48);
  const _qSitCalf = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.48);
  const _qSitCoat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.25);
  const _qSitSide = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.55);
  const _qSitSpine = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.06);
  // GLTFLoader strips dots from Blender bone names (e.g. "Thigh.L" -> "ThighL")
  const saveBoneRest = (rig, name) => {
    const clean = name.replace(/\./g, '');
    const bone = rig.model?.getObjectByName(clean) || rig.model?.getObjectByName(name) || null;
    return bone ? { bone, rest: bone.quaternion.clone() } : null;
  };
  loadTownPlayer().then(async (rig) => {
    if (!rig?.group) return;
    playerFallback.visible = false;
    playerRoot.add(rig.group);
    kiritoRig = rig;
    kiritoSitBones = {
      thighL: saveBoneRest(rig, 'Thigh.L'),
      thighR: saveBoneRest(rig, 'Thigh.R'),
      calfL: saveBoneRest(rig, 'Calf.L'),
      calfR: saveBoneRest(rig, 'Calf.R'),
      frontL: saveBoneRest(rig, 'Front1.L'),
      frontR: saveBoneRest(rig, 'Front1.R'),
      sideL: saveBoneRest(rig, 'Side1.L'),
      sideR: saveBoneRest(rig, 'Side1.R'),
      spine: saveBoneRest(rig, 'Spine')
    };

    const sword = await loadSmartGlb('weapon_straight_sword.glb', { targetHeight: 1.12, role: 'weapon_sword' });
    if (sword?.group && rig.backSocket) {
      sword.group.rotation.set(0.08, Math.PI, 0.62);
      sword.group.position.set(0.06, -0.05, -0.06);
      rig.backSocket.add(sword.group);
    }
  }).catch((err) => {
    console.warn('[Floor73] Failed to load Kirito GLB, using fallback rig:', err);
  });

  return {
    playerMesh: playerRoot,
    colliders,
    interactables,
    props,
    walkers,
    getGroundHeight(x, z) {
      const r = Math.hypot(x, z);
      if (r <= 2.95) return 0.60;
      if (r <= 3.65) return 0.28;
      if (Math.abs(x) >= 5.0 && Math.abs(x) <= 20.0 && Math.abs(Math.abs(z) - 4.6) <= 0.35) {
        return 0.16;
      }
      return 0;
    },
    flareBrazier(brazierIdx) {
      const b = brazierLights[brazierIdx];
      if (b) b.boost = 22;
    },
    updatePlayerPose(pose) {
      if (kiritoRig?.updatePose) {
        kiritoRig.updatePose({
          speed: pose.seated ? 0 : (pose.speed || 0),
          time: pose.time || 0,
          walkPhase: pose.walkPhase || 0,
          turnBank: pose.seated ? 0 : (pose.turnBank || 0)
        });
        if (pose.seated) {
          kiritoRig.group.position.y = 0.04;
          kiritoRig.group.rotation.x = 0;
          if (kiritoSitBones) {
            const setRel = (entry, q) => {
              if (entry) entry.bone.quaternion.copy(entry.rest).multiply(q);
            };
            setRel(kiritoSitBones.thighL, _qSitThigh);
            setRel(kiritoSitBones.thighR, _qSitThigh);
            setRel(kiritoSitBones.calfL, _qSitCalf);
            setRel(kiritoSitBones.calfR, _qSitCalf);
            setRel(kiritoSitBones.frontL, _qSitCoat);
            setRel(kiritoSitBones.frontR, _qSitCoat);
            setRel(kiritoSitBones.sideL, _qSitSide);
            setRel(kiritoSitBones.sideR, _qSitSide);
            setRel(kiritoSitBones.spine, _qSitSpine);
            kiritoRig.model?.updateMatrixWorld(true);
          }
        } else if (pose.airborne) {
          kiritoRig.group.position.y = 0;
          kiritoRig.group.rotation.x = 0.08;
        } else {
          kiritoRig.group.position.y = 0;
          kiritoRig.group.rotation.x = 0;
          if (kiritoSitBones?.spine) {
            kiritoSitBones.spine.bone.quaternion.copy(kiritoSitBones.spine.rest);
          }
        }
      } else if (playerFallback.visible) {
        const speed = pose.seated ? 0 : (pose.speed || 0);
        const swing = speed > 0.1 ? Math.sin(pose.walkPhase || 0) * 0.55 : 0;
        const { legL, legR, armL, armR } = playerFallback.userData.limbs;
        legL.rotation.x = pose.seated ? -1.35 : swing;
        legR.rotation.x = pose.seated ? -1.35 : -swing;
        armL.rotation.x = -swing * 0.7;
        armR.rotation.x = swing * 0.7;
        playerFallback.position.y = pose.seated ? -0.32 : 0;
      }
    },
    openBronzeGate() {
      gateOpening = true;
      gateBarrierCollider.active = false;
    },
    resetBronzeGate() {
      gateOpening = false;
      gateOpenProgress = 0;
      gateLeafL.position.x = -1.68;
      gateLeafR.position.x = 1.68;
      gateBarrierCollider.active = true;
    },
    update(dt, elapsed) {
      ringOuter.rotation.y = elapsed * 0.35;
      ringOuter.rotation.x = Math.sin(elapsed * 0.5) * 0.25;
      ringInner.rotation.z = -elapsed * 0.55;
      coreOrb.rotation.y = elapsed * 0.9;
      pendulumPivot.rotation.z = Math.sin(elapsed * 2.1) * 0.36;

      // Drift floating parchment particles
      const posAttr = pageGeo.attributes.position;
      for (let i = 0; i < pageCount; i++) {
        posAttr.array[i * 3 + 1] += Math.sin(elapsed + i) * 0.004;
      }
      posAttr.needsUpdate = true;

      // Gentle NNE breeze swaying town banners
      swayBanners.forEach((b, i) => {
        b.rotation.z = Math.sin(elapsed * 1.9 + i * 1.3) * 0.09;
      });

      // Idle breathing on core anime NPCs
      idleRigs.forEach((rig, idx) => {
        rig.updatePose({ speed: 0, walkPhase: 0, time: elapsed + idx * 1.7, combatReady: false });
      });

      // Update 6 walking anime townsfolk
      walkers.forEach((w) => {
        if (w.pauseTimer > 0) {
          w.pauseTimer -= dt;
          if (w.rig?.updatePose) {
            w.rig.updatePose({ speed: 0, walkPhase: w.walkPhase, time: elapsed, combatReady: false });
          }
          return;
        }
        const [tx, tz] = w.path[w.targetIdx];
        const dx = tx - w.x;
        const dz = tz - w.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.35) {
          w.targetIdx = (w.targetIdx + 1) % w.path.length;
          w.pauseTimer = 1.6 + Math.random() * 2.2;
          return;
        }
        const step = Math.min(dist, w.speed * dt);
        w.x += (dx / dist) * step;
        w.z += (dz / dist) * step;
        w.holder.position.set(w.x, 0, w.z);

        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - w.holder.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        w.holder.rotation.y += diff * Math.min(1, dt * 6);

        w.walkPhase += step * 2.6;
        if (w.rig?.updatePose) {
          w.rig.updatePose({ speed: w.speed, walkPhase: w.walkPhase, time: elapsed, combatReady: false });
        } else {
          w.holder.position.y = Math.abs(Math.sin(w.walkPhase)) * 0.04;
        }
      });

      // Automaton clockwork key & gear halo rotation
      interactables.forEach((item, idx) => {
        if (item.mesh.userData.clockKey) {
          item.mesh.userData.clockKey.rotation.z = elapsed * 1.4 + idx;
        }
        if (item.mesh.userData.gearHalo) {
          item.mesh.userData.gearHalo.rotation.z = -elapsed * 0.65 + idx;
        }
      });

      // Brazier light flare decay + gentle flicker
      brazierLights.forEach((b, i) => {
        if (!b) return;
        b.boost = Math.max(0, b.boost - dt * 10);
        b.light.intensity = b.baseIntensity + b.boost + Math.sin(elapsed * 6.5 + i * 2.1) * 1.4;
      });

      // Animate bronze gate opening
      if (gateOpening && gateOpenProgress < 1) {
        gateOpenProgress = Math.min(1, gateOpenProgress + dt * 0.6);
        gateLeafL.position.x = -1.68 - gateOpenProgress * 2.4;
        gateLeafR.position.x = 1.68 + gateOpenProgress * 2.4;
      }
    }
  };
}
