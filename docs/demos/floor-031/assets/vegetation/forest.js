/**
 * Floor 31 conifers, made in code: dark spruce for the Black Mist Forest, the cliff and the citadel plateau.
 *
 * Near the camera a tree is real geometry (trunk plus drooping, folded boughs with a needle texture).
 * Further away it is three crossed cards showing a picture of that same tree, taken once at start-up.
 * Positions and sizes come from blockout.json (forest.pines: [kind, x, y, z, scale]). Units: metres, +Y up.
 */
import * as THREE from 'three';
import { mulberry32 } from '../architecture/building-kit.js';

const SEED = 31077;
const HEIGHT = 9;           // of a scale 1 tree
const REACH = 2.35;         // longest bough
const VARIANTS = 2;
const NEAR_COUNT = 48;
const NEAR_DISTANCE = 42;
const LOD_STEP = 1.5;       // re-pick the detailed trees after the camera moves this far
const BARK_U = 0.25;        // the left quarter of the texture is bark, the rest is one bough

export function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
}

export function makeTexture(canvas, colorSpace, repeat = false) {
  const texture = new THREE.CanvasTexture(canvas);
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = colorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Height picture -> normal map, plus occlusion/roughness/metalness. `roughness(u, v, height)` returns 0-255.
export function reliefMaps(height, n, strength, roughness, repeat = false) {
  const small = makeCanvas(n); const s = small.getContext('2d', { willReadFrequently: true });
  s.drawImage(height, 0, 0, n, n);
  const src = s.getImageData(0, 0, n, n).data;
  const normal = s.createImageData(n, n); const orm = s.createImageData(n, n);
  const at = (x, y) => src[(((y + n) % n) * n + ((x + n) % n)) * 4] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength; const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const k = 127 / Math.hypot(dx, dy, 1);
    normal.data.set([128 + dx * k, 128 + dy * k, 128 + k, 255], i);
    orm.data.set([150 + src[i] * 0.4, roughness(x / n, y / n, src[i]), 0, 255], i);
  }
  const normalCanvas = makeCanvas(n); normalCanvas.getContext('2d').putImageData(normal, 0, 0);
  const ormCanvas = makeCanvas(n); ormCanvas.getContext('2d').putImageData(orm, 0, 0);
  return { normalMap: makeTexture(normalCanvas, THREE.NoColorSpace, repeat), orm: makeTexture(ormCanvas, THREE.NoColorSpace, repeat) };
}

// Colour and height are drawn together, then height becomes the normal map.
function drawTextures(rng) {
  const size = 1024;
  const colour = makeCanvas(size); const height = makeCanvas(size);
  const c = colour.getContext('2d'); const h = height.getContext('2d', { willReadFrequently: true });
  h.fillStyle = '#404040'; h.fillRect(0, 0, size, size);
  const bark = size * BARK_U;

  // bark: vertical plates with dark cracks
  c.fillStyle = '#4b3f35'; c.fillRect(0, 0, bark, size);
  for (let i = 0; i < 900; i++) {
    const x = rng() * bark; const y = rng() * size; const w = 5 + rng() * 13; const l = 18 + rng() * 62;
    const tone = 52 + rng() * 48;
    for (const dx of [-bark, 0, bark]) {
      if (x + dx + w < 0 || x + dx > bark) continue;
      const left = Math.max(0, x + dx); const wide = Math.min(bark, x + dx + w) - left;
      c.fillStyle = `rgba(${tone + 16},${tone + 4},${tone - 8},0.75)`; c.fillRect(left, y, wide, l);
      c.fillStyle = 'rgba(30,25,22,0.7)'; c.fillRect(left, y + l, wide, 3); c.fillRect(left, y, Math.min(2, wide), l);
      h.fillStyle = `rgb(${tone * 2},${tone * 2},${tone * 2})`; h.fillRect(left, y, wide, l);
    }
  }
  for (let i = 0; i < 60; i++) { // lichen
    c.fillStyle = `rgba(96,108,84,${0.1 + rng() * 0.18})`;
    c.beginPath(); c.ellipse(20 + rng() * (bark - 40), rng() * size, 5 + rng() * 14, 8 + rng() * 24, 0, 0, 7); c.fill();
  }

  // bough: base at the bottom, tip at the top
  c.save(); c.beginPath(); c.rect(bark + 2, 0, size - bark - 2, size); c.clip();
  const middle = (bark + size) / 2; const half = (size - bark) / 2 - 12;
  c.lineCap = h.lineCap = 'round';
  const line = (ctx, style, width, x0, y0, x1, y1) => {
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  };
  function sprig(x0, y0, angle, length, light) {
    const dx = Math.sin(angle); const dy = -Math.cos(angle);
    line(c, '#4a3b2d', 4, x0, y0, x0 + dx * length, y0 + dy * length);
    for (let d = 4; d < length + 6; d += 3.1) {
      const t = Math.min(d / length, 1);
      const x = x0 + dx * Math.min(d, length); const y = y0 + dy * Math.min(d, length);
      for (const side of [-1, 1]) {
        const a = angle + side * (0.62 + rng() * 0.45) * (1 - t * 0.45);
        const l = (21 + rng() * 11) * (1 - t * 0.35);
        const k = light * (0.72 + rng() * 0.42) + t * 0.16;
        c.globalAlpha = 1;
        line(c, `rgb(${Math.round(50 * k + 8)},${Math.round(76 * k + 10)},${Math.round(54 * k + 10)})`, 3.4, x, y, x + Math.sin(a) * l, y - Math.cos(a) * l);
        const grey = Math.round(110 + 110 * Math.min(1, k * 0.7));
        line(h, `rgb(${grey},${grey},${grey})`, 3.4, x, y, x + Math.sin(a) * l, y - Math.cos(a) * l);
      }
    }
  }
  const rows = 25;
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    const y = size - 14 - t * (size - 130);
    const spread = half * Math.min(1, 0.42 + t * 2.4) * Math.pow(1 - t, 0.62) + 26;
    for (const side of [-1, 1]) {
      const angle = side * (1.02 - t * 0.42 + (rng() - 0.5) * 0.16);
      sprig(middle, y + side * 9, angle, (spread / Math.sin(Math.abs(angle))) * (0.82 + rng() * 0.16), 0.78 + rng() * 0.3);
    }
  }
  line(c, '#4d3d2e', 9, middle, size, middle, 120);
  sprig(middle, 170, 0, 128, 1.05);
  c.restore();

  return {
    map: makeTexture(colour, THREE.SRGBColorSpace),
    ...reliefMaps(height, 512, 1.6, (u, v, k) => (u < BARK_U ? 236 : 190 - k * 0.12)),
  };
}

// One tree. Bough normals point away from the canopy core, so the crown is lit as one soft volume.
function treeGeometry(rng) {
  const position = []; const normal = []; const uv = []; const color = []; const index = [];
  const vertex = (p, nrm, u, v, shade) => {
    position.push(...p); normal.push(...nrm); uv.push(u, v); color.push(shade, shade, shade);
    return position.length / 3 - 1;
  };
  const lean = [(rng() - 0.5) * 0.24, (rng() - 0.5) * 0.24];
  const axis = (t) => [lean[0] * Math.sin(t * 2.6), t * HEIGHT, lean[1] * Math.sin(t * 3.1)];

  // trunk, flared at the root and sunk a little into the ground
  const sides = 8; const rings = [-0.03, 0.02, 0.08, 0.25, 0.5, 0.75, 0.98];
  rings.forEach((t, r) => {
    const [ax, ay, az] = axis(t);
    const radius = 0.2 * (1 - Math.max(t, 0) * 0.93) + (t < 0.05 ? 0.12 : 0);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      vertex([ax + Math.cos(a) * radius, ay, az + Math.sin(a) * radius], [Math.cos(a), 0, Math.sin(a)], (i / sides) * BARK_U * 0.98 + 0.002, Math.max(t, 0), 0.62 + 0.3 * Math.max(0, 0.2 - t));
      if (r && i) {
        const b = r * (sides + 1) + i; const d = b - sides - 1;
        index.push(d - 1, b - 1, b, d - 1, b, d);
      }
    }
  });

  const normalAt = (p) => {
    const v = [p[0], (p[1] - HEIGHT * 0.36) * 0.42 + 0.55, p[2]];
    const l = Math.hypot(...v);
    return v.map((q) => q / l);
  };
  // A bough: a strip bent downwards along its length and folded like a roof along its stem.
  function bough(t, angle, length, droop, width) {
    const base = axis(t);
    const out = [Math.cos(angle), Math.sin(angle)]; const across = [-out[1], out[0]];
    const steps = 3; const rows = [];
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      const reach = length * s * (1 - droop * 0.16 * s);
      const drop = -droop * length * (s * 0.42 + s * s * 0.34) + (s > 0.7 ? (s - 0.7) * length * 0.3 : 0);
      const shade = (0.36 + 0.64 * Math.pow(s, 0.8)) * (0.72 + 0.28 * t);
      rows.push([-1, 0, 1].map((side) => {
        const p = [
          base[0] + out[0] * reach + across[0] * side * width * 0.5,
          base[1] + drop - Math.abs(side) * width * 0.24,
          base[2] + out[1] * reach + across[1] * side * width * 0.5];
        return vertex(p, normalAt(p), BARK_U + 0.004 + (1 - BARK_U - 0.008) * (side + 1) / 2, s * 0.985 + 0.005, shade);
      }));
    }
    for (let i = 0; i < steps; i++) for (let k = 0; k < 2; k++) {
      const [a, b] = [rows[i][k], rows[i][k + 1]]; const [d, e] = [rows[i + 1][k], rows[i + 1][k + 1]];
      index.push(a, b, e, a, e, d);
    }
  }
  const whorls = 27;
  let turn = 0;
  for (let w = 0; w < whorls; w++) {
    const f = w / (whorls - 1);
    const t = 0.13 + 0.83 * Math.pow(f, 0.82);
    const count = f < 0.92 ? 6 : 5;
    turn += 0.9 + rng() * 0.5;
    for (let i = 0; i < count; i++) {
      if (f < 0.12 && rng() < 0.3) continue; // thin, broken skirt near the ground
      const length = (REACH * Math.pow(1 - f, 0.78) * (f < 0.1 ? 0.8 : 1) + 0.24) * (0.78 + rng() * 0.36);
      bough(t + (rng() - 0.5) * 0.022, turn + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.4, length, 0.62 - f * 0.22 + rng() * 0.2, Math.min(length * 0.86, 1.5));
    }
  }
  // leader: one upright shoot, two crossed strips
  const [tipX, tipY, tipZ] = axis(0.915);
  for (const a of [turn, turn + Math.PI / 2]) {
    const corners = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([side, v]) => {
      const p = [tipX + Math.cos(a) * side * 0.24, tipY + v * 1.1, tipZ + Math.sin(a) * side * 0.24];
      return vertex(p, normalAt(p), BARK_U + 0.004 + (1 - BARK_U - 0.008) * (side + 1) / 2, 0.3 + v * 0.69, 0.9);
    });
    index.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  return geometry;
}

const CARD = { half: 2.75, bottom: -0.3, top: HEIGHT + 0.6 };

// Three crossed cards. `slot` picks this variant's part of the shared picture.
function cardGeometry(slot) {
  const position = []; const normal = []; const uv = []; const index = [];
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3; const cos = Math.cos(a); const sin = Math.sin(a);
    const first = position.length / 3;
    for (const v of [0, 0.5, 1]) for (const u of [0, 1]) {
      const x = (u * 2 - 1) * CARD.half; const y = CARD.bottom + v * (CARD.top - CARD.bottom);
      position.push(x * cos, y, x * sin);
      const n = new THREE.Vector3(x * cos * 0.5 - sin * 0.35, (v - 0.36) * 2 + 0.75, x * sin * 0.5 + cos * 0.35).normalize();
      normal.push(n.x, n.y, n.z);
      uv.push((slot + 0.01 + u * 0.98) / VARIANTS, v);
    }
    for (const r of [0, 2]) index.push(first + r, first + r + 1, first + r + 3, first + r, first + r + 3, first + r + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

// Photograph every variant, unlit, side by side.
function photograph(renderer, geometries, map) {
  const target = new THREE.WebGLRenderTarget(256 * VARIANTS, 512, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
  const material = new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.35, side: THREE.DoubleSide });
  const scene = new THREE.Scene();
  const width = CARD.half * 2;
  geometries.forEach((g, i) => {
    const mesh = new THREE.Mesh(g, material);
    mesh.position.x = (i - (VARIANTS - 1) / 2) * width;
    scene.add(mesh);
  });
  const camera = new THREE.OrthographicCamera(-width * VARIANTS / 2, width * VARIANTS / 2, CARD.top, CARD.bottom, 0.1, 40);
  camera.position.z = 20;
  const clear = renderer.getClearColor(new THREE.Color()); const alpha = renderer.getClearAlpha();
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x1c2a20, 0); // the needle colour, so card edges do not get a pale outline
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(previous);
  renderer.setClearColor(clear, alpha);
  material.dispose();
  return target;
}

// Wind, plus: cards vanish while their detailed twin is drawn (the shadow pass keeps them).
// Leaves are lit the same from both sides.
function treeMaterial(options, time, isFar) {
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 0, ...options });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `uniform float uTime;\n${isFar ? 'attribute float aNear;\n' : ''}${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float phase = instanceMatrix[3].x * 0.11 + instanceMatrix[3].z * 0.07;
       float sway = position.y * position.y * 0.0011;
       transformed.x += (sin(uTime * 0.7 + phase) + 0.4 * sin(uTime * 1.9 + phase * 3.0)) * sway;
       transformed.z += sin(uTime * 0.9 + phase * 1.3) * sway * 0.6;
       ${isFar ? 'transformed *= 1.0 - aNear;' : 'transformed.y += sin(uTime * 2.3 + phase * 5.0 + position.x * 2.0 + position.z * 2.6) * 0.018 * length(position.xz);'}`);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  material.customProgramCacheKey = () => `floor31-tree-${isFar ? 'far' : 'near'}`;
  return material;
}

/** Build the forest. `pines`: blockout.json forest.pines. */
export function createForest(renderer, pines) {
  const rng = mulberry32(SEED);
  const textures = drawTextures(rng);
  const nearGeometry = Array.from({ length: VARIANTS }, () => treeGeometry(rng));
  const picture = photograph(renderer, nearGeometry, textures.map);
  const time = { value: 0 };
  const nearMaterial = treeMaterial({
    map: textures.map, normalMap: textures.normalMap, roughnessMap: textures.orm, metalnessMap: textures.orm,
    vertexColors: true, alphaTest: 0.35 }, time, false);
  const farMaterial = treeMaterial({ map: picture.texture, roughness: 0.85, alphaTest: 0.4 }, time, true);

  const group = new THREE.Group();
  group.name = 'floor31_forest';
  const trees = pines.map(([, x, y, z, scale], i) => {
    const wide = scale * (0.88 + rng() * 0.26);
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI * 2),
      new THREE.Vector3(wide, scale * (0.92 + rng() * 0.2), wide));
    const shade = 0.78 + rng() * 0.22;
    return { variant: i % VARIANTS, position: new THREE.Vector3(x, y + 3 * scale, z), matrix, distance: 0, tint: new THREE.Color(shade * (0.9 + rng() * 0.1), shade, shade * (0.88 + rng() * 0.12)) };
  });
  const stands = nearGeometry.map((geometry, variant) => {
    const members = trees.filter((t) => t.variant === variant);
    const card = cardGeometry(variant);
    const hidden = new THREE.InstancedBufferAttribute(new Float32Array(members.length), 1);
    card.setAttribute('aNear', hidden);
    const far = new THREE.InstancedMesh(card, farMaterial, members.length);
    const near = new THREE.InstancedMesh(geometry, nearMaterial, Math.min(NEAR_COUNT, members.length));
    far.name = `forest_${variant}_far`; near.name = `forest_${variant}_near`;
    members.forEach((tree, slot) => {
      tree.slot = slot;
      far.setMatrixAt(slot, tree.matrix);
      far.setColorAt(slot, tree.tint);
    });
    near.setColorAt(0, new THREE.Color(1, 1, 1)); // creates the colour buffer before the first compile
    far.computeBoundingSphere();
    far.castShadow = true;
    near.receiveShadow = true;
    near.frustumCulled = false;
    near.count = 0; near.visible = false;
    for (const mesh of [far, near]) { mesh.matrixAutoUpdate = false; group.add(mesh); }
    return { far, near, hidden };
  });

  const lastCamera = new THREE.Vector3(Infinity, 0, 0);
  function pickNear(camera) {
    lastCamera.copy(camera.position);
    for (const tree of trees) tree.distance = tree.position.distanceTo(camera.position);
    const close = trees.filter((t) => t.distance < NEAR_DISTANCE).sort((a, b) => a.distance - b.distance).slice(0, NEAR_COUNT);
    for (const { near, hidden } of stands) { near.count = 0; hidden.array.fill(0); }
    for (const tree of close) {
      const { near, hidden } = stands[tree.variant];
      near.setMatrixAt(near.count, tree.matrix);
      near.setColorAt(near.count, tree.tint);
      near.count += 1;
      hidden.array[tree.slot] = 1;
    }
    for (const { near, hidden } of stands) {
      near.visible = near.count > 0;
      near.instanceMatrix.needsUpdate = near.instanceColor.needsUpdate = hidden.needsUpdate = true;
    }
  }

  return {
    group,
    count: trees.length,
    update(camera, dt) {
      time.value += dt;
      if (camera.position.distanceTo(lastCamera) > LOD_STEP) pickNear(camera);
    },
    dispose() {
      for (const { far, near } of stands) { far.dispose(); near.dispose(); }
      picture.dispose();
    },
  };
}
