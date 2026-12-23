// 第 46 層｜特效：平台地面預告（條紋光影被切斷／危險範圍）與水花、碎石粒子
import * as THREE from 'three';
import { POND, PLATFORM } from './config.js';

const DECAL_VERT = /* glsl */`
varying vec3 vWorld;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

// 直櫺窗斜陽在平台上的條紋光影；預告範圍內條紋被「身影」切斷（只剩暗色危險區），並由內向外填滿
const DECAL_FRAG = /* glsl */`
uniform float uType; uniform vec4 uA; uniform vec4 uB; uniform float uTime; uniform float uStripe;
varying vec3 vWorld;
void main() {
  vec2 p = vWorld.xz;
  vec2 q = abs(p - vec2(${POND.x.toFixed(1)}, ${((POND.zN + POND.zS) / 2).toFixed(1)})) - vec2(${POND.hx.toFixed(1)}, ${((POND.zS - POND.zN) / 2).toFixed(1)});
  if (max(q.x, q.y) < 0.05) discard;                       // 長方池範圍內不畫地面預告
  float stripe = (1.0 - smoothstep(0.18, 0.24, abs(fract((p.x + p.y * 0.32) / 1.9) - 0.5))) * uStripe;
  vec3 danger = vec3(0.70, 0.27, 0.20);
  float a = 0.0; vec3 col = vec3(1.0, 0.93, 0.78);
  float inside = 0.0, fill = 0.0, edge = 0.0;
  vec2 rel = p - uA.xy;
  if (uType > 0.5 && uType < 1.5) {          // 矩形車道：中心 uA.xy、方向 uA.zw、半寬 uB.x、長 uB.y、進度 uB.w
    vec2 d = uA.zw; vec2 n = vec2(-d.y, d.x);
    float al = dot(rel, d), la = dot(rel, n);
    inside = step(0.0, al) * step(al, uB.y) * step(abs(la), uB.x);
    fill = inside * step(al / uB.y, uB.w);
    edge = inside * (1.0 - step(0.35, min(uB.x - abs(la), min(al, uB.y - al))));
  } else if (uType > 1.5 && uType < 2.5) {   // 圓形：半徑 uB.x
    float d = length(rel); inside = step(d, uB.x); fill = inside * step(d / uB.x, uB.w);
    edge = inside * (1.0 - step(0.35, uB.x - d));
  } else if (uType > 2.5) {                  // 扇形：方向 uA.zw、半徑 uB.x、半角 cos = uB.z
    float d = length(rel); float c = dot(normalize(rel + 1e-5), uA.zw);
    inside = step(d, uB.x) * step(uB.z, c); fill = inside * step(d / uB.x, uB.w);
    edge = inside * (1.0 - step(0.35, uB.x - d));
  }
  float s = stripe * (1.0 - inside);
  a = s * 0.16;
  if (inside > 0.5) { col = danger; a = 0.16 + fill * 0.26 + edge * 0.35 + 0.05 * sin(uTime * 14.0); }
  if (a < 0.002) discard;
  gl_FragColor = vec4(col, a);
}`;

export function createTelegraph() {
  const g = new THREE.PlaneGeometry(PLATFORM.halfW * 2, PLATFORM.zSouth - PLATFORM.zNorth); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    vertexShader: DECAL_VERT, fragmentShader: DECAL_FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: { uType: { value: 0 }, uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() }, uTime: { value: 0 }, uStripe: { value: 1 } },
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(0, 0.035, (PLATFORM.zNorth + PLATFORM.zSouth) / 2); mesh.renderOrder = 2; mesh.name = 'telegraph-decal';
  const u = m.uniforms;
  return {
    mesh,
    clear() { u.uType.value = 0; },
    lane(cx, cz, dx, dz, halfW, len, prog) { u.uType.value = 1; u.uA.value.set(cx, cz, dx, dz); u.uB.value.set(halfW, len, 0, prog); },
    circle(cx, cz, rad, prog) { u.uType.value = 2; u.uA.value.set(cx, cz, 0, 0); u.uB.value.set(rad, 0, 0, prog); },
    fan(cx, cz, dx, dz, rad, halfAngle, prog) { u.uType.value = 3; u.uA.value.set(cx, cz, dx, dz); u.uB.value.set(rad, 0, Math.cos(halfAngle), prog); },
    update(t) { u.uTime.value = t; },
    dispose() { g.dispose(); m.dispose(); },
  };
}

// ---- 粒子（水花、碎石、滴水、塵）
const P_VERT = /* glsl */`
attribute float aSize; attribute vec4 aColor; varying vec4 vC; uniform float uScale;
void main() { vC = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`;
const P_FRAG = /* glsl */`
varying vec4 vC;
void main() { vec2 q = gl_PointCoord - 0.5; float d = dot(q, q); if (d > 0.25) discard; gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.25, 0.05, d));
  #include <colorspace_fragment>
}`;

export function createParticles(renderer, max = 700) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const vel = new Float32Array(max * 3), life = new Float32Array(max), life0 = new Float32Array(max), grav = new Float32Array(max), base = new Float32Array(max * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aColor', new THREE.BufferAttribute(col, 4)); geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 } } });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.name = 'fx-particles';
  let head = 0;
  const c = new THREE.Color();
  function emit(x, y, z, vx, vy, vz, hex, sz, ttl, g = 9.8, alpha = 0.9) {
    const i = head; head = (head + 1) % max;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    c.setHex(hex); base[i * 4] = c.r; base[i * 4 + 1] = c.g; base[i * 4 + 2] = c.b; base[i * 4 + 3] = alpha;
    size[i] = sz; life[i] = life0[i] = ttl; grav[i] = g;
  }
  const rnd = (a) => (Math.random() - 0.5) * 2 * a;
  return {
    points: pts,
    splash(x, z, n = 40, power = 6, y = POND.waterY, szMul = 1, alpha = 0.9) { for (let k = 0; k < n; k++) emit(x + rnd(1.5), y, z + rnd(1.5), rnd(power * 0.5), power * (0.5 + Math.random()), rnd(power * 0.5), 0xdfe6e2, (0.5 + Math.random() * 0.6) * szMul, 0.9 + Math.random() * 0.8, 9.8, alpha); },
    debris(x, y, z, n = 30, hex = 0xb8b6ae) { for (let k = 0; k < n; k++) emit(x + rnd(1.2), y + rnd(1), z + rnd(1.2), rnd(5), 2 + Math.random() * 5, rnd(5), hex, 0.35 + Math.random() * 0.5, 1 + Math.random(), 12); },
    drip(x, y, z) { emit(x + rnd(0.6), y, z + rnd(0.6), 0, -1, 0, 0xcfdad6, 0.22, 1.4, 14, 0.85); },
    dust(x, y, z, n = 14) { for (let k = 0; k < n; k++) emit(x + rnd(1.5), y, z + rnd(1.5), rnd(2.5), 0.6 + Math.random() * 1.5, rnd(2.5), 0xb9b4a6, 0.9 + Math.random(), 0.8 + Math.random() * 0.8, -0.5, 0.35); },
    update(dt, viewportH) {
      mat.uniforms.uScale.value = viewportH * 0.9;
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) { col[i * 4 + 3] = 0; size[i] = 0; continue; }
        life[i] -= dt; vel[i * 3 + 1] -= grav[i] * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        const k = Math.max(0, life[i] / life0[i]);
        col[i * 4] = base[i * 4]; col[i * 4 + 1] = base[i * 4 + 1]; col[i * 4 + 2] = base[i * 4 + 2]; col[i * 4 + 3] = base[i * 4 + 3] * Math.min(1, k * 2.5);
      }
      geo.attributes.position.needsUpdate = geo.attributes.aColor.needsUpdate = geo.attributes.aSize.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
