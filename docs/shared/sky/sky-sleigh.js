/**
 * SAO 100 Floors — Aincrad Shared Sky · Christmas sleigh（共用天空：聖誕雪橇剪影）
 *
 * A small seasonal extra: from 12-24 00:00 to 12-26 24:00 tower time (UTC+9), every year, a small
 * silhouette of a sleigh and reindeer crosses the far sky every few minutes. sky-render.js imports this
 * file only on those days, so on any other day nothing here is downloaded, allocated or drawn.
 *
 * It follows the real time (Date.now), not the floor's tower clock: a floor that holds or speeds up its
 * clock still shows it on the real days. Times and paths are computed from the real time alone, so every
 * floor shows the same flight at the same moment. One flat colour, no light, no trail. The shape is drawn
 * here with canvas paths; no image or model is loaded.
 */

import { isSleighDay, mulberry32 } from './sky-core.js';

const D2R = Math.PI / 180;
/** One flight per slot. 12-24 00:00 and 12-27 00:00 (UTC+9) both fall on a slot's edge: no flight is cut. */
export const SLEIGH_SLOT_MS = 180000;
const LENGTH_DEG = 10;       // the picture's width on the sky (the moon is about 0.5° across)
const TEX_W = 512, TEX_H = 128;

/** This slot's flight: { startMs, durMs, az0, sweep (signed, degrees), el0 }. */
export function sleighSlot(ms) {
  const slot = Math.floor(ms / SLEIGH_SLOT_MS), r = mulberry32(slot);
  const durMs = (26 + 12 * r()) * 1000;
  const startMs = slot * SLEIGH_SLOT_MS + r() * 0.6 * (SLEIGH_SLOT_MS - durMs);   // at least a minute between two
  // 9.72: at its lowest (0.18° of bobbing, half the picture's height of 2.5°) the edge of a level picture is 8.29° up,
  // clear of most terrain and roofs; tilted along its path a corner comes a little lower. Change it along with LENGTH_DEG
  return { startMs, durMs, az0: 360 * r(), sweep: (50 + 15 * r()) * (r() < 0.5 ? -1 : 1), el0: 9.72 + 9 * r() };
}

/** Where the sleigh is at real time `ms`: { az, el (degrees), t, fade }, or null when it is not flying. */
export function sleighAt(ms) {
  if (!isSleighDay(ms)) return null;
  const f = sleighSlot(ms), t = (ms - f.startMs) / f.durMs;
  if (!(t >= 0 && t <= 1)) return null;
  const s = (ms - f.startMs) / 1000;
  return {
    az: f.az0 + f.sweep * (t - 0.5),
    el: f.el0 + 1.2 * Math.sin(Math.PI * t) + 0.18 * Math.sin(s * 0.95),   // a shallow arc, gently rising and falling
    sweep: f.sweep, t,
    fade: Math.min(1, t * 8, (1 - t) * 8)                                    // comes out of the haze and goes back into it
  };
}

const dirOf = (az, el) => [Math.cos(el * D2R) * Math.sin(az * D2R), Math.sin(el * D2R), -Math.cos(el * D2R) * Math.cos(az * D2R)];

function drawReindeer(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const line = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  g.beginPath(); g.ellipse(0, 0, 17, 7, -0.08, 0, Math.PI * 2); g.fill();
  line(7, 12, -3, 22, -15);                                      // neck
  g.beginPath(); g.ellipse(27, -17, 7, 3.6, 0.35, 0, Math.PI * 2); g.fill();
  line(2.4, 23, -19, 18, -27, 20, -36); line(2.2, 18, -27, 10, -31); line(2.2, 25, -20, 27, -29, 33, -34);   // antlers
  line(3.4, -16, -3, -21, -7);                                   // tail
  line(3.6, 11, 4, 23, 9, 32, 5); line(3.6, 8, 5, 17, 13, 24, 13);        // forelegs reaching
  line(3.6, -11, 4, -22, 9, -31, 6); line(3.6, -9, 5, -17, 13, -26, 15);  // hind legs trailing
  g.restore();
}

function drawSleigh(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.beginPath();                                                 // hull: high back, curled front
  g.moveTo(-40, -16); g.quadraticCurveTo(-40, 10, -24, 11); g.lineTo(20, 11);
  g.quadraticCurveTo(38, 9, 38, -10); g.quadraticCurveTo(31, -2, 20, -2); g.lineTo(-22, -2);
  g.quadraticCurveTo(-32, -5, -34, -17); g.closePath(); g.fill();
  g.lineWidth = 3; g.beginPath();                                // runner and its posts
  g.moveTo(-42, 21); g.lineTo(28, 21); g.quadraticCurveTo(46, 20, 45, 6);
  g.moveTo(-22, 10); g.lineTo(-24, 21); g.moveTo(16, 10); g.lineTo(18, 21); g.stroke();
  g.beginPath(); g.ellipse(-20, -13, 13, 14, -0.2, 0, Math.PI * 2); g.fill();       // sack
  g.beginPath(); g.ellipse(5, -10, 9.5, 12, 0.1, 0, Math.PI * 2); g.fill();          // driver
  g.beginPath(); g.arc(8, -26, 6, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(1, -28); g.lineTo(14.5, -30); g.quadraticCurveTo(10, -43, -6, -39); g.quadraticCurveTo(1, -36, 1, -28); g.fill();   // cap
  g.beginPath(); g.arc(-7, -37, 3, 0, Math.PI * 2); g.fill();
  g.lineWidth = 4.5; g.beginPath(); g.moveTo(8, -14); g.lineTo(21, -12); g.stroke();  // arm
  g.restore();
}

function silhouetteTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = TEX_W; c.height = TEX_H;
  const g = c.getContext('2d');
  g.fillStyle = g.strokeStyle = '#fff';
  g.lineCap = g.lineJoin = 'round';
  drawSleigh(g, 85, 82, 1.5);
  [[226, 80], [336, 74], [446, 78]].forEach(([x, y]) => drawReindeer(g, x, y, 1.45));
  g.lineWidth = 2.4; g.beginPath(); g.moveTo(116, 64); g.quadraticCurveTo(290, 76, 468, 64); g.stroke();   // reins
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// a quad at infinity like the meteors, but on the far plane itself: the floor's terrain and buildings,
// however far, stay in front of it
const VERT = /* glsl */ `
uniform vec3 uDir, uRight, uUp;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 d = uDir + uRight * (uv.x - 0.5) + uUp * (uv.y - 0.5);
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * d * 100.0, 1.0);
  gl_Position.z = gl_Position.w;
}
`;
const FRAG = /* glsl */ `
uniform sampler2D uShape;
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(uColor, texture2D(uShape, vUv).a * uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * The silhouette for one AincradSky (called by sky-render.js; THREE is the floor's own three.js).
 * Returns { mesh, update(ms), hide(), dispose() }.
 */
export function createSleigh(THREE, sky) {
  const V = () => ({ value: new THREE.Vector3() });
  const uniforms = { uDir: V(), uRight: V(), uUp: V(), uColor: V(), uAlpha: { value: 0 }, uShape: { value: silhouetteTexture(THREE) } };
  const geo = new THREE.BufferGeometry();
  // every position is 0: a pass that draws the scene with a material of its own (depth, normals) gets nothing
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    name: 'AincradSleigh', uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide
  }));
  mesh.name = 'AincradSleigh';
  mesh.frustumCulled = false;
  mesh.renderOrder = -79;          // over the stars and meteors, under everything of the floor's
  mesh.visible = false;
  mesh.raycast = () => {};
  const a = new THREE.Vector3(), b = new THREE.Vector3();

  function update(ms) {
    const p = sleighAt(ms);
    mesh.visible = !!p;
    if (!p) return;
    const u = uniforms, size = 2 * Math.tan(LENGTH_DEG / 2 * D2R);
    u.uDir.value.fromArray(sky._w(dirOf(p.az, p.el)));
    // nose along the path: where it is a moment later, seen across the line of sight
    const q = sleighAt(ms + 100) || p, ahead = q === p ? [p.az + Math.sign(p.sweep) * 0.1, p.el] : [q.az, q.el];
    a.fromArray(sky._w(dirOf(...ahead))).sub(u.uDir.value);
    a.addScaledVector(u.uDir.value, -a.dot(u.uDir.value)).normalize();
    b.crossVectors(a, u.uDir.value).normalize();
    if (b.y < 0) b.negate();
    u.uRight.value.copy(a).multiplyScalar(size);
    u.uUp.value.copy(b).multiplyScalar(size * TEX_H / TEX_W);

    // one flat colour: by day a much darker grey of the sky low over the horizon, at night a pale moonlit grey
    // (a constant: a preset may give its fog a bright colour of its own)
    const c = sky.lighting.fogColor, x = Math.min(1, Math.max(0, (sky.lighting.night - 0.85) / 0.15)), n = x * x * (3 - 2 * x);
    const grey = 0.7 * (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b), d = 0.1 * (1 - n);
    u.uColor.value.set((grey + 0.3 * c.r) * d + 0.3 * n, (grey + 0.3 * c.g) * d + 0.34 * n, (grey + 0.3 * c.b) * d + 0.44 * n);
    let alpha = 0.85 * p.fade;
    const s = sky.uniforms, y = u.uDir.value.y;
    if (s.uFFogK.value > 0) alpha *= Math.exp(-((s.uFFogK.value * s.uFFogAbove.value / Math.max(y, 1e-3)) ** 2));   // the floor's fog layer
    if (!sky.preset.hasProjection) alpha *= Math.exp(-3000 * s.uCloudSigma.value);                                   // inside the cloud layer
    u.uAlpha.value = alpha;
  }

  return {
    mesh, update,
    hide() { mesh.visible = false; },
    dispose() { mesh.removeFromParent(); geo.dispose(); mesh.material.dispose(); uniforms.uShape.value.dispose(); }
  };
}
