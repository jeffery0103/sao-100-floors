// 眠櫻庭：守層戰區域（FR-2 – FR-8、FR-12、FR-15、FR-16）。
// 畫面、特效與事件處理沿用本機試做（已試玩通過），只把文字換成雙語、聲音換成合成音效、天空換成全塔共用天空。
import * as THREE from 'three';
import * as C from '../rules/combat.mjs';
import { buildCaptain, makeEnv } from '../models/captain.mjs';
import { createFighter } from '../models/fighter.mjs';
import { captainPose, fighterPose } from '../models/poses.mjs';
import { buildCourtyard } from '../scene/court-scene.mjs';
import { createPetals, DENSITY } from '../scene/petals.mjs';
import { BAR_TRACK } from '../audio/sound.mjs';

const { CFG, dist: dist2 } = C, V3 = THREE.Vector3, { sin, cos, PI, min, max, abs, atan2, hypot, exp, floor } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ease = (r, dt) => 1 - exp(-dt * r), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

// 截圖用的固定機位（S22 與 check.mjs）：[眼睛, 看向]
const OPENING = 4;                                                                   // 第一場的開場秒數：鏡頭先看樹再回到玩家（sd §5「約 4 秒」）。重來不播
const VIEWS = { overview: [[0, 9, 26], [0, 2, -6]], tree: [[0, 2.3, 24], [0, 8.5, -30]], arena: [[14, 6, 14], [0, 1.2, 0]] };

// 彈反成功：先頓一下，再放慢並把鏡頭推近，最後回到原速。規則時間一起變慢，判定不變。time 是真實秒數，減少閃爍時不推鏡頭
const LAP = { rules: '規則', events: '事件與音效', models: '人物與場景', hud: '介面', sky: '天空', render: '繪製' };   // 掉格紀錄的分段名稱
const SLOW = { time: .55, rate: .18, push: .2, fov: .16 };

export function createZone(ctx) {
  const { renderer, scene, camera, sky, sound, hud, t, prefs, flash, SKY, skyFog } = ctx;
  const root = new THREE.Group(); root.name = 'zone-court'; scene.add(root);
  const fog = scene.fog, sfx = (n, o) => sound?.sfx(n, o), say = (a, b, tm, bad) => hud.say(a, b, tm, bad), num = (...a) => hud.num(...a);
  const hemi = new THREE.HemisphereLight('#a6bfdd', '#2a3442', 2.3); root.add(hemi);
  const key = new THREE.DirectionalLight('#bcd4ee', 2.4); root.add(key, key.target);
  const halo = new THREE.PointLight('#56e0cc', 9, 14, 1.6); root.add(halo);
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
  const add = (geo, m, x, y, z, parent = root) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const env = makeEnv(renderer);

  /* ---------- 人物：模型在 models/ ---------- */
  const glowMat = (color, o = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...o, uniforms: { uA: { value: 1 }, uT: { value: 0 }, uC: { value: new THREE.Color(color) }, ...o.uniforms } });
  const VUV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
  const blob = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: VUV, fragmentShader: 'varying vec2 vUv; void main(){ float d = length(vUv - .5) * 2.; gl_FragColor = vec4(.02, .035, .06, .55 * smoothstep(1., .25, d)); }' });
  const court = buildCourtyard({ scene: root, env, PILLARS: C.PILLARS });
  const boss = buildCaptain({ env }), me = createFighter({ role: 'player', env }), mate = createFighter({ role: 'ally', env });
  boss.root.name = 'captain'; boss.halo.name = 'captain.halo'; boss.wings.feathers.name = 'captain.wings'; boss.wings.twigs.name = 'captain.twigs'; boss.roots.mesh.name = 'captain.roots'; if (boss.second) boss.second.group.name = 'captain.sword2'; if (boss.sword.group) boss.sword.group.name = 'captain.sword';
  const echoes = [1, 2, 3].map(i => buildCaptain({ env, echo: true, seed: 930 + i })); echoes.forEach((e, i) => e.root.name = 'echo-' + (i + 1));
  for (const f of [boss, me, mate, ...echoes]) { root.add(f.root, f.world); const sh = add(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-PI / 2), blob, 0, .012, 0, f.root); sh.renderOrder = -1; }

  // 彈反的提示：亮圈等速縮向光環，貼上的那一刻就是按格擋的時機
  const CUE = { from: .9, beat: .3 };
  const cue = add(new THREE.PlaneGeometry(4, 4), glowMat('#ffdf9e', { depthTest: false, vertexShader: VUV, uniforms: { uR: { value: 1 }, uHit: { value: 0 } }, fragmentShader: `
    uniform float uA, uR, uHit; uniform vec3 uC; varying vec2 vUv;
    void main(){ float r = length((vUv - .5) * 4.), w = mix(.03, .06, uHit);
      float line = smoothstep(w, w * .35, abs(r - uR)), tail = step(uR, r) * exp(-(r - uR) * 9.) * .28, goal = smoothstep(.02, .006, abs(r - .26)) * .45;
      gl_FragColor = vec4(uC * (line * (1. + uHit * 1.5) + tail + goal + uHit * exp(-r * 4.) * .6) * uA, 1.); }` }), 0, 0, 0);
  cue.visible = false; cue.renderOrder = 4;

  /* ---------- 花瓣：scene/petals.mjs ---------- */
  const { mesh: petals, geo: petalGeo, U } = createPetals({ fog: court.fog, halo: halo.position }); root.add(petals);

  /* ---------- 地面記號、劍光、火花 ---------- */
  const flat = (w, h) => new THREE.PlaneGeometry(w, h).rotateX(-PI / 2);                 // 平鋪後，圖的下方朝 +z
  const arcR = CFG.moves.refuse.reach;
  const arc = add(flat(arcR * 2.2, arcR * 2.2), glowMat('#6fe3d2', { vertexShader: VUV, uniforms: { uP: { value: 0 }, uF: { value: 0 } }, fragmentShader: `
    uniform float uA, uP, uF; uniform vec3 uC; varying vec2 vUv;
    void main(){ vec2 p = (vUv - .5) * ${(arcR * 2.2).toFixed(2)}; p.y = -p.y; float r = length(p), s = atan(p.x, p.y) / ${(CFG.moves.refuse.half * PI / 180).toFixed(4)} * .5 + .5;
      float on = step(0., s) * step(s, uP), line = smoothstep(.09, .02, abs(r - ${arcR.toFixed(2)})), head = smoothstep(.05, 0., abs(s - uP)) * step(uF, .001);
      float fill = smoothstep(${arcR.toFixed(2)}, 1., r) * .05 + smoothstep(1.2, ${arcR.toFixed(2)}, r) * .13;
      gl_FragColor = vec4(uC * on * step(r, ${(arcR + .1).toFixed(2)}) * (line * (1. + head * 2.) + fill * (1. + uF * 6.)) * uA, 1.); }` }), 0, .03, 0);
  const laneL = CFG.moves.wing.reach, laneW = CFG.moves.wing.width * 2;
  const lane = add(flat(laneW, laneL), glowMat('#a9c4e6', { vertexShader: VUV, uniforms: { uP: { value: 0 } }, fragmentShader: `
    uniform float uA, uP, uT; uniform vec3 uC; varying vec2 vUv;
    void main(){ float y = 1. - vUv.y, e = smoothstep(.06, .0, min(vUv.x, 1. - vUv.x));
      float s = pow(.5 + .5 * sin(vUv.x * 40. + sin(vUv.x * 13.) * 4.), 4.) * smoothstep(.0, .5, fract(y * 1.5 - uT * 1.6 + sin(vUv.x * 17.)));
      gl_FragColor = vec4(uC * (e * .55 + s * .28 + .05) * smoothstep(0., .08, uP * 1.1 - y) * smoothstep(1., .75, y) * uA, 1.); }` }), 0, .03, 0);
  const rushL = CFG.moves.dash.reach, rushW = CFG.moves.dash.width * 2;
  const rush = add(flat(rushW, rushL), glowMat('#6fe3d2', { vertexShader: VUV, uniforms: { uP: { value: 0 } }, fragmentShader: `
    uniform float uA, uP, uT; uniform vec3 uC; varying vec2 vUv;
    void main(){ float y = 1. - vUv.y, x = abs(vUv.x - .5) * 2., e = smoothstep(.86, .97, x);
      float c = smoothstep(.32, .12, abs(fract(y * 9. + x * .55 - uT * 2.2) - .5)) * .5;                       // 箭頭朝她要衝的方向流動
      gl_FragColor = vec4(uC * (e * .9 + c + .1) * smoothstep(0., .08, uP * 1.15 - y) * smoothstep(1., .7, y) * uA, 1.); }` }), 0, .04, 0);
  // 根潮：隆起的石板真的抬高，判定的那一刻樹根從裡面竄出
  const RT = CFG.moves.roots, slabs = new THREE.Group(); slabs.visible = false; root.add(slabs);
  { const sector = (r0, r1, n) => { const a = n * PI / 4 - PI / 2 + .015, z = a + PI / 4 - .03, s = new THREE.Shape(); s.absarc(0, 0, r1, a, z, false); s.absarc(0, 0, r0, z, a, true); return s; };
    add(new THREE.ExtrudeGeometry(Array.from({ length: 8 }, (_, n) => n % 2 ? sector(RT.ring + .05, RT.reach, n) : sector(1, RT.ring - .05, n)), { depth: .5, bevelEnabled: false, curveSegments: 10 }).rotateX(-PI / 2), mat('#56657a'), 0, -.5, 0, slabs); }
  const slabGlow = add(flat(RT.reach * 2.04, RT.reach * 2.04), glowMat('#6fe3d2', { vertexShader: VUV, uniforms: { uF: { value: 0 } }, fragmentShader: `
    uniform float uA, uF, uT; uniform vec3 uC; varying vec2 vUv; const float Q = ${(PI / 4).toFixed(6)};
    void main(){ vec2 p = (vUv - .5) * ${(RT.reach * 2.04).toFixed(3)}; p.y = -p.y; float r = length(p), f = mod(atan(p.x, p.y), 8. * Q), n = floor(f / Q), inner = step(r, ${RT.ring.toFixed(2)});
      float on = step(mod(n + 1. - inner, 2.), .5) * step(r, ${RT.reach.toFixed(2)}) * step(1., r), side = min(fract(f / Q), 1. - fract(f / Q)) * Q * r;
      float rad = min(abs(r - ${RT.ring.toFixed(2)}), min(abs(r - 1.), abs(r - ${RT.reach.toFixed(2)}))), edge = smoothstep(.16, .04, min(side, rad));
      gl_FragColor = vec4(uC * on * (edge * .85 + .13 + .05 * sin(r * 5. - uT * 7.) + uF * .5) * uA, 1.); }` }), 0, .02, 0, slabs);
  // 石板隆起時，上面的霜瓣往兩側滑落
  const frost = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uP: { value: 0 }, uL: { value: 0 }, uA: { value: 1 } }, vertexShader: `
    attribute vec4 aR; attribute float aN; uniform float uP, uL; varying float vT;
    void main(){ float q = clamp((uP - aR.x * .55) / .4, 0., 1.), o = mod(aN, 2.), s = aR.y < .5 ? -1. : 1., r = o > .5 ? ${(RT.ring + .2).toFixed(1)} + aR.z * ${(RT.reach - RT.ring - .5).toFixed(1)} : 1.3 + aR.z * ${(RT.ring - 1.7).toFixed(1)};
      float h = aR.w * .42, e = .5 + (.15 + .9 * fract(aR.y * 7.3)) / r, f = (aN + .5 + s * mix(h, e, q * q)) * ${(PI / 4).toFixed(6)}, y = mix(.03, .03 - uL, smoothstep(.8, 1., q)) + sin(q * 3.14) * .05, a = aR.w * 40. + q * 5.;
      vec3 p = position * (.1 + .07 * aR.y); p = vec3(p.x * cos(a) - p.y * sin(a), sin(q * 9. + a) * p.y * .5 * step(.01, q) * step(q, .99), p.x * sin(a) + p.y * cos(a)); vT = aR.z;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(f) * r + p.x, y + p.y, cos(f) * r + p.z, 1.); }`, fragmentShader: 'uniform float uA; varying float vT; void main(){ gl_FragColor = vec4(vec3(.72, .86, .95) * (.7 + .3 * vT), uA); }' })); frost.frustumCulled = false; slabs.add(frost);
  { const n = 480, a = new Float32Array(n * 4).map(() => Math.random()), k = new Float32Array(n).map((_, i) => i % 3 ? [1, 3, 5, 7][i % 4] : [0, 2, 4, 6][i % 4]), g = frost.geometry; g.setAttribute('position', petalGeo.attributes.position); g.setIndex(petalGeo.index); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aN', new THREE.InstancedBufferAttribute(k, 1)); g.instanceCount = n; }
  // 花眠之擁：根紋由外往內亮，外圈線一開始就看得到範圍
  const EM = CFG.moves.embrace, runes = Array.from({ length: EM.rings }, () => add(flat(EM.reach * 2.1, EM.reach * 2.1), glowMat('#7df0d8', { vertexShader: VUV, uniforms: { uP: { value: 0 }, uF: { value: 0 } }, fragmentShader: `
    uniform float uA, uP, uF, uT; uniform vec3 uC; varying vec2 vUv;
    void main(){ vec2 p = (vUv - .5) * 2.1; float r = length(p), a = atan(p.y, p.x), v = 0.; if (r > 1.03) discard;
      for (int i = 0; i < 3; i++) { float k = float(i), n = 7. + k * 6., w = a * n / 6.2832 + sin(r * (5. + k * 3.) + k * 2.) * (.28 + .1 * k) + sin(r * 17. + k) * .05, d = abs(fract(w) - .5) / n * 6.2832 * max(r, .12); v += smoothstep(.034 - k * .007, .004, d) * step(k * .26, r + .02); }
      float front = 1. - uP, lit = smoothstep(front - .03, front + .05, r), head = smoothstep(.12, 0., abs(r - front)), rim = smoothstep(.03, .008, abs(r - 1.)) + smoothstep(.12, 0., abs(r - .97)) * .25;
      gl_FragColor = vec4(uC * (v * (lit * .95 + .1) + head * (.35 + v) + rim + lit * .1 + uF * (.35 + v)) * uA, 1.); }` }), 0, .035, 0)); for (const r of runes) r.visible = false;
  // 收網時樹根從地面竄出、往圈心彎：有沒有抓到人都會出現
  const claws = runes.map((_, n) => {
    const g = new THREE.ConeGeometry(.1, 1.9, 6, 7).translate(0, .95, 0), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = P.getY(i) / 1.9; P.setX(i, P.getX(i) + sin(v * 5) * .07); P.setZ(i, P.getZ(i) - v * v * .95); } g.computeVertexNormals();
    const m = new THREE.InstancedMesh(g, mat('#4a3b31', { emissive: '#2a5a50', emissiveIntensity: .3 }), 26), o = new THREE.Object3D(); m.name = 'embrace-roots-' + (n + 1); m.frustumCulled = false; m.visible = false; root.add(m);
    for (let i = 0; i < 26; i++) { const outer = i < 15, u = ((i * 53 + n * 17) % 29) / 29, f = outer ? i / 15 * PI * 2 + u * .3 : i * 2.4 + n, r = outer ? EM.reach * (.8 + .14 * u) : .5 + u * 1.7; o.position.set(sin(f) * r, 0, cos(f) * r); o.rotation.set(0, f, (u - .5) * .5); o.scale.setScalar(outer ? .8 + u * .5 : .45 + u * .4); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    return m; });
  const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(.17, 1.7, 6).translate(0, .85, 0), mat('#6a5444', { emissive: '#3a2a20', emissiveIntensity: .5 }), 68); spikes.frustumCulled = false; slabs.add(spikes);
  { let s = 93; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, o = new THREE.Object3D();
    for (let i = 0, n = 0; n < 8; n++) for (let j = 0; j < (n % 2 ? 12 : 5); j++, i++) { const f = (n + .1 + .8 * rnd()) * PI / 4, r = n % 2 ? RT.ring + .5 + rnd() * (RT.reach - RT.ring - 1) : 1.6 + rnd() * (RT.ring - 2); o.position.set(sin(f) * r, 0, cos(f) * r); o.rotation.set((rnd() - .5) * .9, rnd() * 6, (rnd() - .5) * .9); o.scale.setScalar(.6 + rnd() * .7); o.updateMatrix(); spikes.setMatrixAt(i, o.matrix); } }
  const SLASH = 'uniform float uA; uniform vec3 uC; varying vec2 vUv; void main(){ float e = pow(1. - abs(vUv.y * 2. - 1.), 2.) * smoothstep(0., .25, vUv.x) * smoothstep(1., .75, vUv.x); gl_FragColor = vec4(uC * e * uA, 1.); }';
  const trail = add(new THREE.PlaneGeometry(5.4, .2), glowMat('#8cffec', { vertexShader: VUV, fragmentShader: SLASH }), 0, 0, 0); trail.rotation.order = 'YXZ'; trail.renderOrder = 2;
  const crescent = (color, size) => { const m = add(new THREE.RingGeometry(size * .55, size, 40, 1, -.2, 2.6), glowMat(color, { vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uA; uniform vec3 uC; varying vec2 vP; void main(){ float r = length(vP) / ${size.toFixed(2)}, s = (atan(vP.y, vP.x) + .2) / 2.6; gl_FragColor = vec4(uC * smoothstep(.55, .95, r) * smoothstep(1., .96, r) * smoothstep(0., .5, s) * smoothstep(1.02, .9, s) * uA, 1.); }` }), 0, 0, 0); m.rotation.order = 'YZX'; m.visible = false; m.renderOrder = 2; return m; };
  const cuts = { player: crescent('#dfeaff', 1.5), ally: crescent('#f0d9a6', 1.4), boss: crescent('#7df0e0', 2.1), skill: crescent('#60c8ff', 2), skill2: crescent('#60c8ff', 2), echo0: crescent('#f09ab4', 1.9), echo1: crescent('#f09ab4', 1.9), echo2: crescent('#f09ab4', 1.9) };
  // 水平四方斬：四道劍光依序圍成方形，最後一擊後一起散開
  const square = Array.from({ length: 4 }, () => { const m = add(new THREE.PlaneGeometry(3.4, .34), glowMat('#60c8ff', { vertexShader: VUV, fragmentShader: SLASH }), 0, 0, 0); m.rotation.order = 'YXZ'; m.visible = false; m.renderOrder = 2; m.userData = { t: 9, end: 0 }; return m; });
  function side(n, b, f) { const m = square[n - 1], a = f + PI / 4 + (n - 1) * PI / 2; m.visible = true; m.position.set(b.x + sin(a) * 1.25, 1.12, b.z + cos(a) * 1.25); m.rotation.set(-.7, a, 0); m.userData = { t: 0, end: .5 + (4 - n) * .2 }; }
  function cut(who, at, f, tilt, roll = 0, life = .2) { const m = cuts[who]; m.visible = true; m.position.set(at.x + sin(f) * .35, 1.12, at.z + cos(f) * .35); m.rotation.set(PI / 2 + tilt, f, roll); m.userData = { t: 0, life }; }
  const sparks = Array.from({ length: 8 }, () => { const m = add(new THREE.PlaneGeometry(1, 1), glowMat('#ffffff', { vertexShader: VUV, fragmentShader: `uniform float uA, uT; uniform vec3 uC; varying vec2 vUv;
    void main(){ vec2 p = (vUv - .5) * 2.; float r = length(p), a = atan(p.y, p.x); float ray = pow(.5 + .5 * sin(a * 9. + uT), 6.) * smoothstep(1., .1, r); gl_FragColor = vec4(uC * (smoothstep(.1, 0., abs(r - .75)) * .7 + ray) * uA, 1.); }` }), 0, 0, 0); m.visible = false; m.renderOrder = 3; return m; });
  // 突進時留在身後的光：團長的掠翼突刺、玩家的音速衝擊
  const streaks = { boss: '#7df0e0', player: '#60c8ff' }; for (const k in streaks) { const m = streaks[k] = add(new THREE.PlaneGeometry(1, .9), glowMat(streaks[k], { vertexShader: VUV, fragmentShader: SLASH }), 0, 0, 0); m.rotation.order = 'YXZ'; m.visible = false; m.renderOrder = 2; }
  function streak(who, from, to, life) { const m = streaks[who], d = dist2(from, to); if (d < .5) return; m.visible = true; m.scale.set(d * 1.25, 1, 1); m.position.set((from.x + to.x) / 2, 1.05, (from.z + to.z) / 2); m.rotation.set(-.6, atan2(to.x - from.x, to.z - from.z) - PI / 2, 0); m.userData = { t: 0, life }; }
  let sparkI = 0;
  function spark(x, y, z, color, size) { const m = sparks[sparkI++ % sparks.length]; m.visible = true; m.position.set(x, y, z); m.material.uniforms.uC.value.set(color); m.material.uniforms.uT.value = sparkI * 2.4; m.userData = { t: 0, size }; }

  /* ---------- 樹根 ---------- */
  const bark = mat('#3b312b', { emissive: '#1d5a52', emissiveIntensity: .35 });
  function cocoon() {
    const g = new THREE.Group(); root.add(g);
    for (let i = 0; i < 7; i++) { const a = add(new THREE.TorusGeometry(.8, .07, 7, 22, PI), bark, 0, -.05, 0, g); a.rotation.set(0, i / 7 * PI, .12 * sin(i * 5)); a.scale.set(1, .85 + .3 * abs(sin(i * 3)), 1); }
    g.visible = false; return g;
  }
  const nests = { player: cocoon(), ally: cocoon() };
  // 花眠之擁：細根從地面繞著人往上纏到胸口
  const coils = Object.fromEntries(['player', 'ally'].map((k, n) => { const g = new THREE.Group(); g.visible = false; root.add(g);
    for (let i = 0; i < 6; i++) { const h = .72 + ((i * 37) % 10) * .045, turn = (i % 2 ? 1 : -1) * (1.5 + (i % 3) * .35), a0 = i / 6 * PI * 2 + n, pts = Array.from({ length: 26 }, (_, j) => { const v = j / 25, r = .95 * (1 - smooth(v * 4)) + .29 - .05 * sin(v * PI) + .02 * sin(j * 1.7 + i), a = a0 + turn * PI * 2 * v; return new THREE.Vector3(sin(a) * r, .03 + h * 1.15 * smooth(v * 1.05) * v ** .4, cos(a) * r); });
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .024 - (i % 3) * .005, 5); g.add(new THREE.Mesh(geo, bark)); }
    return [k, g]; }));
  const mainRoot = new THREE.Group(); mainRoot.name = 'main-root-1'; boss.root.add(mainRoot); mainRoot.visible = false;
  { const pts = [[0, 1.25, -.2], [.1, 1.5, -.7], [-.1, 1.25, -1.2], [.05, .6, -1.6], [0, -.3, -1.95]].map(p => new V3(...p)); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .13, 9), mat('#4a3d34', { emissive: '#4fd8c4', emissiveIntensity: .5 }), 0, 0, 0, mainRoot);
    for (const [x, r] of [[.35, .5], [-.4, .42], [.1, .62]]) add(new THREE.TorusGeometry(r, .06, 7, 18, PI), bark, x, -.05, -1.7, mainRoot).rotation.y = x * 4; }

  // 無光之影：她踩過的地方，花瓣依序亮起
  const treads = Array.from({ length: 8 }, (_, i) => { const m = add(flat(3.2, 3.2), glowMat('#bff5e8', { vertexShader: VUV, uniforms: { uS: { value: i * 3.7 }, uG: { value: 0 } }, fragmentShader: `
    uniform float uA, uS, uG; uniform vec3 uC; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + uS) * 43758.5); }
    void main(){ vec2 p = (vUv - .5) * 3.2; float r = length(p), s = 0.; vec2 c = floor(p * 4.5);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 q = c + vec2(x, y); float a = h(q) * 6.28; vec2 o = (q + .5 + (vec2(h(q + 3.), h(q + 7.)) - .5) * .8) / 4.5, d = p - o; d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d; float e = length(d * vec2(1.9, 1.)) + .03 * d.y; s += smoothstep(.1, .06, e) * step(.25, h(q + 11.)) * smoothstep(1.45, .5, length(o)) * (.5 + .5 * h(q + 5.)); }
      float ring = smoothstep(.14, 0., abs(r - uG * 1.4)) * (1. - uG) * .7;
      gl_FragColor = vec4((mix(uC, vec3(1., .72, .84), .35) * s * 1.5 + uC * (exp(-r * 2.4) * .55 + ring)) * uA, 1.); }` }), 0, .045, 0); m.visible = false; m.userData.t = 9; return m; });
  // 花影齊斬的辨識：本體的花瓣往外流，分身的花瓣往內聚
  const FLOW = 64, flowGeo = new THREE.InstancedBufferGeometry(), FU = { uTime: U.uTime, uAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uOut: { value: [1, -1, -1, -1] } };
  flowGeo.setAttribute('position', petalGeo.attributes.position); flowGeo.setIndex(petalGeo.index); { const a = new Float32Array(FLOW * 4 * 4), n = new Float32Array(FLOW * 4); for (let i = 0; i < FLOW * 4; i++) { a.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4); n[i] = i % 4; } flowGeo.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); flowGeo.setAttribute('aN', new THREE.InstancedBufferAttribute(n, 1)); flowGeo.instanceCount = FLOW * 4; }
  const flow = new THREE.Mesh(flowGeo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: FU, vertexShader: `
    attribute vec4 aR; attribute float aN; uniform float uTime, uOut[4]; uniform vec4 uAt[4]; varying float vA, vT; varying vec3 vC;
    void main(){ int n = int(aN + .5); vec4 at = uAt[n]; float o = uOut[n], k = fract(aR.x + uTime * (.75 + aR.y * .4) * .9), q = o > 0. ? k : 1. - k, r = .25 + q * 1.25, a = aR.z * 6.283 + (o > 0. ? 1. : -1.) * q * 1.5;
      vec3 c = vec3(at.x + sin(a) * r, .25 + aR.w * 1.55 + q * .2, at.z + cos(a) * r); float s = sin(uTime * 5. + aR.y * 40.), e = cos(uTime * 4. + aR.x * 40.); vec3 p = position * .085; p = vec3(p.x * e - p.y * s, p.x * s + p.y * e, p.z); p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
      vA = at.w * smoothstep(0., .2, k) * smoothstep(1., .75, k); vC = o > 0. ? vec3(.62, 1., .92) : vec3(.95, .55, .68); vT = aR.y; gl_Position = projectionMatrix * viewMatrix * vec4(c + p, 1.); }`, fragmentShader: 'varying float vA, vT; varying vec3 vC; void main(){ if (vA < .01) discard; gl_FragColor = vec4(vC * (.65 + .35 * vT), vA); }' })); flow.frustumCulled = false; flow.visible = false; root.add(flow);
  // 櫻之路：她每次揮劍留下的花瓣軌跡。每道佔一格，格子用完就蓋掉最舊的
  const PN = 84, PM = CFG.path.max, pathGeo = new THREE.InstancedBufferGeometry(), PU = { uTime: U.uTime, uDim: U.uDim, uHalo: U.uHalo, uWin: { value: -1 } };
  pathGeo.setAttribute('position', petalGeo.attributes.position); pathGeo.setIndex(petalGeo.index); const pathP = new THREE.InstancedBufferAttribute(new Float32Array(PN * PM * 4), 4), pathS = new THREE.InstancedBufferAttribute(new Float32Array(PN * PM * 3), 3); pathGeo.setAttribute('aP', pathP); pathGeo.setAttribute('aS', pathS); pathGeo.instanceCount = PN * PM;
  const pathMesh = new THREE.Mesh(pathGeo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: PU, vertexShader: `
    attribute vec4 aP; attribute vec3 aS; uniform float uTime, uDim, uWin; uniform vec3 uHalo; varying float vA, vG;
    void main(){ float born = aS.x, gone = aS.y, r = aP.w, age = uTime - born - aP.z * .28; if (born <= 0. || age < 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      float q = gone > 0. ? clamp((uTime - gone - r * .12) / .65, 0., 1.) : 0., w = uWin < 0. ? -1. : uWin - aS.z * .09 - aP.z * .25, lit = smoothstep(0., .3, w), up = max(0., w - .9 - r * .8), near = smoothstep(1.5, .3, distance(aP.xy, uHalo.xz)) * uDim;
      float a = r * 60. + q * 6. + up * 2., k = .075 + .055 * fract(r * 17.), s = sin(a), c = cos(a), tilt = .25 + near * .5 + q + min(up, 1.); vec3 p = position * k; p = vec3(p.x * c - p.y * s, p.z + (p.x * s + p.y * c) * sin(tilt) * .6, p.x * s + p.y * c);
      vec3 at = vec3(aP.x, .035 + near * (.1 + .12 * sin(uTime * 7. + r * 40.)) + q * (.35 + r) + up * up * .35 + up * .5, aP.y); at.xz += vec2(sin(r * 90.), cos(r * 70.)) * (q * .9 + up * .3);
      vA = smoothstep(0., .12, age) * (1. - q) * smoothstep(3.2, 1.4, up) * mix(.06, 1., uDim); vG = 1.05 + 1.1 * exp(-age * 2.2) + near * .7 + lit * .8 + .12 * sin(uTime * 1.6 + aP.z * 5.); gl_Position = projectionMatrix * viewMatrix * vec4(at + p, 1.); }`, fragmentShader: 'varying float vA, vG; void main(){ if (vA < .02) discard; gl_FragColor = vec4(vec3(1., .78, .88) * vG, vA); }' })); pathMesh.frustumCulled = false; pathMesh.name = 'petal-trail'; root.add(pathMesh);
  // 軌跡底下的柔光帶：每道 8 個點，左右各一個頂點
  const RN = 8, bandGeo = new THREE.BufferGeometry(), bandP = new THREE.BufferAttribute(new Float32Array(PM * RN * 6), 3), bandU = new THREE.BufferAttribute(new Float32Array(PM * RN * 4), 2), bandS = new THREE.BufferAttribute(new Float32Array(PM * RN * 6), 3); bandGeo.setAttribute('position', bandP); bandGeo.setAttribute('uv', bandU); bandGeo.setAttribute('aS', bandS);
  bandGeo.setIndex(Array.from({ length: PM }, (_, t) => Array.from({ length: RN - 1 }, (_, i) => { const a = (t * RN + i) * 2; return [a, a + 1, a + 2, a + 1, a + 3, a + 2]; })).flat(2));
  const band = new THREE.Mesh(bandGeo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: PU, vertexShader: 'attribute vec3 aS; varying vec2 vUv; varying vec3 vS, vW; void main(){ vUv = uv; vS = aS; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `
    uniform float uTime, uDim, uWin; uniform vec3 uHalo; varying vec2 vUv; varying vec3 vS, vW;
    void main(){ float age = uTime - vS.x - vUv.y * .28; if (vS.x <= 0. || age < 0.) discard; float x = abs(vUv.x - .5) * 2., q = vS.y > 0. ? clamp((uTime - vS.y) / .3, 0., 1.) : 0., w = uWin < 0. ? -1. : uWin - vS.z * .09 - vUv.y * .25;
      float core = exp(-x * x * 26.), soft = exp(-x * x * 5.) * (1. - x), near = smoothstep(1.6, .2, distance(vW.xz, uHalo.xz)), flow = .8 + .2 * sin(vUv.y * 14. - uTime * 2.6);
      float k = (.34 + 1.2 * exp(-age * 3.) + near * .4 + smoothstep(0., .3, w) * .9) * (1. - smoothstep(1., 2.2, w)) * (1. - q) * flow * smoothstep(0., .1, vUv.y) * smoothstep(1., .85, vUv.y) * mix(.04, 1., uDim);
      gl_FragColor = vec4((vec3(1., .5, .74) * soft * .55 + vec3(1., .82, .9) * core * .6) * k, 1.); }` })); band.frustumCulled = false; root.add(band);
  const markPath = (o, c, v) => { for (let i = 0; i < PN; i++) pathS.setComponent(o * PN + i, c, v); for (let i = 0; i < RN * 2; i++) bandS.setComponent(o * RN * 2 + i, c, v); pathS.needsUpdate = bandS.needsUpdate = true; };
  function layBand(t) {
    const o = t.slot * RN * 2, P = t.pts; P.forEach((p, i) => { const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)], d = hypot(b.x - a.x, b.z - a.z) || 1, w = .42; for (const s of [0, 1]) { const j = o + i * 2 + s, m = (s * 2 - 1) * w; bandP.setXYZ(j, p.x + (b.z - a.z) / d * m, .025, p.z - (b.x - a.x) / d * m); bandU.setXY(j, s, i / (P.length - 1)); } }); bandP.needsUpdate = bandU.needsUpdate = true; markPath(t.slot, 0, U.uTime.value + .001); markPath(t.slot, 1, 0);
  }
  function layPath(t) {
    layBand(t);
    const o = t.slot * PN, L = t.pts.length - 1; for (let i = 0; i < PN; i++) { const v = (i + Math.random()) / PN, k = min(L - 1, Math.floor(v * L)), f = v * L - k, a = t.pts[k], b = t.pts[k + 1], w = .34 * (.35 + sin(v * PI) * .65), n = (Math.random() + Math.random() - 1) * w, d = hypot(b.x - a.x, b.z - a.z) || 1;
      pathP.setXYZW(o + i, a.x + (b.x - a.x) * f + (b.z - a.z) / d * n, a.z + (b.z - a.z) * f - (b.x - a.x) / d * n, v, Math.random()); pathS.setXYZ(o + i, U.uTime.value + .001, 0, 0); } pathP.needsUpdate = pathS.needsUpdate = true;
  }
  const blowPath = slot => markPath(slot, 1, U.uTime.value);
  const clearPath = () => { pathS.array.fill(0); bandS.array.fill(0); pathS.needsUpdate = bandS.needsUpdate = true; PU.uWin.value = -1; };
  const orderPath = list => list.forEach((t, n) => markPath(t.slot, 2, n));
  let treadN = 0;
  function tread(x, z, last) { const m = treads[treadN++ % treads.length]; m.position.x = x; m.position.z = z; m.rotation.y = treadN * 2.4; m.userData = { t: 0, life: last ? 1.1 : .75, k: last ? 1.8 : 1.15 }; m.scale.setScalar(last ? 1.25 : 1); m.visible = true; }

  /* ---------- 遊戲事件 → 聲音、火花、提示 ---------- */
  const S = { density: prefs.density, beat: 0, g: C.newGame(), on: false, freeze: 0, slowT: 0, zoom: 0, shake: 0, frames: [], glinted: -1, report: '', flash: 0, paused: false };
  const adviceOf = e => e.move === 'shadow' ? t('advice.shadow' + e.side) + (e.dir ? '' : t('advice.none')) : e.move !== 'petal' ? t('how.' + e.move) : t('advice.petal', { dir: t('dir.' + e.k), way: t('way.' + e.k) }) + (!e.dir ? t('advice.none') : e.dir === 'back' ? t('advice.back') : t('advice.wrong'));
  const ON = {
    tele: e => { S.burst = false; sfx(e.move); if (e.chain > 1) sfx('link'); if (e.move !== 'shadow') { S.duck = true; sound.intensity(.55, 120); } },
    skill: () => { sfx('skill'); S.leapFrom = { x: S.g.player.x, z: S.g.player.z }; }, skillHit: e => { const g = S.g, p = g.player; sfx('skill-hit', { rate: 1 + e.n * .23 }); if (e.id === 'sonic_leap') streak('player', S.leapFrom, p, .4); if (e.id === 'horizontal_square') side(e.n, dist2(p, g.boss) < 3.2 ? g.boss : { x: p.x + sin(p.f) * 1.6, z: p.z + cos(p.f) * 1.6 }, p.f); else cut(e.n > 1 ? 'skill2' : 'skill', p, p.f, 0, { slant: -.8, sonic_leap: .8, vertical_arc: e.n > 1 ? -1.2 : 1.45 }[e.id], .34); if (e.last) S.shake = max(S.shake, e.id === 'horizontal_square' ? .22 : .12); },
    strike: e => { const b = S.g.boss; S.trailT = 0; if (e.move === 'wing') { sfx('gust'); S.shake = .25; } else if (e.move === 'dash') { sfx('rush'); S.shake = .2; streak('boss', b.from, b.goal, .5); } else if (e.move === 'roots') { sfx('burst'); S.shake = .35; S.burst = true; S.slabT = 0; } else sfx('strike'); if (e.move === 'refuse') cut('boss', b, b.f, 0); if (e.move === 'salute') cut('boss', b, b.f, 0, PI / 2); if (e.move === 'shadow' || e.move === 'echo') cut('boss', b, b.f, 0, -.7); e.echo?.forEach((c, i) => c.dead || cut('echo' + i, c, c.f, 0, -.7)); },
    scatter: e => { sfx('scatter'); spark(e.x, 1.2, e.z, '#f2b6c6', 1.8); num(t('num.scatter'), e.x, 1.9, e.z, '#f2b6c6'); },
    step: e => { const p = S.g.player, f = cam.f, dx = e.x - p.x, dz = e.z - p.z; tread(e.x, e.z, e.last); sfx(e.last ? 'step-last' : 'step', { pan: (dx * cos(f) - dz * sin(f)) / 2.2 }); },
    swing: e => { sfx('swing'); cut('player', S.g.player, S.g.player.f, [.25, -.35, -1.35][e.combo]); }, allySwing: () => cut('ally', S.g.ally, S.g.ally.f, .3),
    dodge: () => sfx('dodge'), evade: () => num(t('num.evade'), S.g.player.x, 2, S.g.player.z, '#6fe3d2'),
    damage: e => { if (e.skill && e.kind !== 'block') S.freeze = max(S.freeze, .03); if (e.who === 'player') sfx(e.kind === 'block' ? 'block' : e.kind === 'strong' ? 'strong' : 'chop'); num(Math.round(e.dmg), e.x, 1.9, e.z, e.kind === 'block' ? '#8fa0b3' : e.kind === 'strong' ? '#f0cf9a' : '#dfe6ee', e.kind === 'strong' && e.who === 'player'); spark(e.x + (S.g[e.who].x - e.x) * .25, 1.2, e.z + (S.g[e.who].z - e.z) * .25, e.kind === 'block' ? '#4d6078' : '#b9d4e8', e.kind === 'strong' ? .8 : .5); },
    sealed: e => num(t('num.sealed'), e.x, 1.9, e.z, '#8fa0b3'),
    guard: e => { sfx('guard'); spark(e.x, 1.25, e.z, '#7fb2e0', 1); if (e.who === 'player') { S.shake = .12; num(e.far ? t('num.guardFar') : e.lead === null ? t('num.guard') : !e.fresh ? t('num.guardHeld') : t('num.guardEarly', { s: (e.lead - C.parryWindow(e.move)).toFixed(2) }), e.x, 2, e.z, '#9fc6ea'); if (e.lone) say(t('say.lone'), t('say.loneSub'), 1.8); } },
    parry: e => { sfx('parry'); spark(e.x, 1.3, e.z, '#ffe2ab', 1.9); num(t('num.parry'), e.x, 2.05, e.z, '#f0cf9a', true); if (e.who === 'player') { S.freeze = .07; S.shake = .16; S.slowT = SLOW.time; spark(e.x, 1.3, e.z, '#fff3d6', flash.calm ? 1.9 : 3.4); } },
    hit: e => { spark(e.x, 1.2, e.z, '#e0705c', 1.2); if (e.who !== 'player') return num('-' + Math.round(e.dmg), e.x, 2, e.z, '#ee9484'); sfx('hurt'); hud.hurt(); S.shake = .3; say(t('say.hit', { move: t('move.' + e.move) }), e.was === 'skill' ? t('say.hitSkill') : e.lead ? t('say.hitEarly', { s: e.lead.toFixed(2), advice: adviceOf(e) }) : adviceOf(e), 2.8, true); },
    late: e => num(t('num.late', { s: e.by.toFixed(2) }), S.g.player.x, 2.3, S.g.player.z, '#f0cf9a'),
    switch: () => { sfx('switch'); spark(S.g.boss.x, 1.3, S.g.boss.z, '#f0cf9a', 1.6); say(t('say.switch'), t('say.switchSub'), 2); },
    switchBack: () => say(t('say.switchBack'), '', 1), tankEnd: () => S.g.player.state !== 'sleep' && say(t('say.tankEnd'), '', 1.2), bored: () => say(t('say.bored'), '', 1.8),
    stagger: e => e.long && say(t('say.stagger'), t('say.staggerSub'), 1.6), dim: () => { sfx('dim'); S.g.boss.target === 'player' && C.canSwitch(S.g) && say(t('say.dim'), t('say.dimSub'), 1.4); },
    bar: e => { S.shake = .3; say(t('say.bar' + e.bar), t('say.bar' + e.bar + 'Sub'), 3.4); sound.play(BAR_TRACK[e.bar]); if (e.bar === 2) sky?.setPreset(SKY.night); },
    root: () => { sfx('root'); S.shake = .5; say(t('say.root'), t('say.rootSub'), 3); }, rootGone: () => say(t('say.rootGone'), t('say.rootGoneSub'), 2.6), cut: () => sfx('cut'),
    trail: e => layPath(e), sweep: e => { sfx('sweep'); blowPath(e.slot); },
    ring: e => { if (e.i) sfx('embrace', { gain: .6 }); }, burst: e => { sfx('burst', { gain: e.i ? .7 : 1 }); S.shake = max(S.shake, .22); },
    bind: e => { sfx('bind'); S.shake = .25; e.who === 'player' ? say(t('say.bindMe'), t('say.bindMeSub'), 2.4, true) : say(t('say.bindAlly'), t('say.bindAllySub'), 2.4, true); },
    unbind: e => { sfx('unbind'); const o = S.g[e.who]; spark(o.x, 1.1, o.z, '#bff7ec', 2.4); say(t(e.who === 'player' ? 'say.unbindMe' : 'say.unbindAlly'), '', 1.2); },
    sleep: e => { sfx('sleep'); e.who === 'player' ? say(t('say.sleepMe'), t('say.sleepMeSub'), 3.2, true) : say(t('say.sleepAlly'), t('say.sleepAllySub'), 3.2, true); },
    wake: e => { sfx('wake'); say(t(e.who === 'player' ? 'say.wakeMe' : 'say.wakeAlly'), e.who === 'player' ? t('say.wakeMeSub') : '', 1.8); }, gone: () => say(t('say.gone'), t('say.goneSub'), 3, true),
    win: () => { orderPath(S.g.path); sound.stop(); sfx('win'); S.shake = .4; S.endT = 4.6; spark(S.g.boss.x, 1.3, S.g.boss.z, '#bff7ec', flash.peak(4)); say(t('say.win'), t('say.winSub'), 4); sky?.setPreset(SKY.dawn); }, lose: () => { sound.stop(); sfx('lose'); S.endT = 1.8; const k = goneAlone() ? 'say.meGone' : 'say.lose'; say(t(k), t(k + 'Sub'), 1.8); },
  };

  /* ---------- 每幀更新畫面 ---------- */
  const cam = { f: 0, r: 8, x: 0, z: -6, y: 2.9 };
  const tmp = new V3(), LIGHT = { night: [new THREE.Color('#a6bfdd'), new THREE.Color('#bcd4ee')], dawn: [new THREE.Color('#e6d3d6'), new THREE.Color('#ffd9b8')] };
  let clock = 0, litNow = 1, thick = .45;
  function view(dt, raw = dt) {                                                       // raw 是真實秒數：慢動作時鏡頭與震動照常走
    const g = S.g, b = g.boss, p = g.player, a = g.ally; clock += dt; U.uTime.value = clock;
    for (const [r, o] of [[boss, b], [me, p], [mate, a]]) { r.root.position.set(o.x, 0, o.z); r.root.rotation.y = r.root.rotation.y + atan2(sin(o.f - r.root.rotation.y), cos(o.f - r.root.rotation.y)) * (r === boss ? 1 : ease(20, dt)); }
    boss.pose(...captainPose(b), dt); me.pose(...fighterPose(p, b, CFG), dt); mate.pose(...fighterPose(a, b, CFG), dt);
    // 分身：從花瓣聚成，出劍後或被砍中就散開
    const echoing = b.move === 'echo' && b.echo && (b.state === 'tele' || b.state === 'strike'); if (echoing) S.echo = b.echo;
    flow.visible = false; echoes.forEach((m, i) => { const c = S.echo?.[i], u = m.gone; if (!c) { m.root.visible = m.world.visible = false; FU.uAt.value[i + 1].w = 0; return; }
      const alive = echoing && !c.dead; c.g = (c.g ?? 1) + ((alive ? 0 : 1) - (c.g ?? 1)) * ease(alive ? 9 : 7, dt); u.value = c.g; const s = echoing && b.state === 'tele' ? smooth(b.t / CFG.moves.echo.fan) : 1, v = b.veil; c.l = echoing && b.state === 'strike' && !c.dead ? smooth(b.t / .1) * 1.7 : c.l ?? 0;
      const x = v && echoing ? v.x + (c.x - v.x) * s : c.x, z = v && echoing ? v.z + (c.z - v.z) * s : c.z; if (c.g > .97 && !alive) { m.root.visible = m.world.visible = false; FU.uAt.value[i + 1].w = 0; if (!echoing) S.echo = null; return; }
      if (!m.root.visible) m.reset(); m.root.visible = m.world.visible = true; m.root.position.set(x + sin(c.f) * c.l, 0, z + cos(c.f) * c.l); m.root.rotation.y = c.f; if (echoing) m.pose(...captainPose(b), dt); m.update(dt); FU.uAt.value[i + 1].set(m.root.position.x, 0, m.root.position.z, alive ? smooth((b.t - .1) / .25) : 0); flow.visible = true; });
    FU.uAt.value[0].set(b.x, 0, b.z, echoing && b.state === 'tele' ? smooth((b.t - .1) / .25) : 0);
    if (a.state === 'gone') mate.root.position.y = -min(3, a.t - CFG.sleep.time); 

    // 櫻之路：贏的那一刻，留下的軌跡依序亮起再飄走
    if (b.state === 'freed') PU.uWin.value = max(0, PU.uWin.value) + dt;
    if (!S.pathTip && g.path.length > 1 && b.state === 'move' && !g.over) { S.pathTip = true; say(t('say.path'), t('say.pathSub'), 2.6); }
    // 花眠之擁的根紋
    runes.forEach((m, i) => {
      const r = b.rings[i], live = !!r && C.ringLive(r), c = claws[i]; m.visible = !!r && (live || r.t < .6); c.visible = !!r?.done && r.t < 1.1;
      if (m.visible) { const u = m.material.uniforms; m.position.set(r.x, .035 + i * .004, r.z); if (live) u.uP.value = min(1, r.t / EM.tele); else if (r.done) u.uP.value = 1; u.uF.value = r.done && !flash.calm ? max(0, 1 - r.t / .3) : 0; u.uA.value = .75 * (live ? smooth(r.t / .15) : 1 - smooth(r.t / .6)); }   // 收網那一刻的閃光（uF）：減少閃爍時拿掉，只淡出
      if (c.visible) { c.position.set(r.x, 0, r.z); c.scale.y = max(.001, min(1, r.t / .09) * (1 - smooth((r.t - .55) / .5))); }
    });

    // 根潮的石板：前兆時越抬越高，竄出樹根後沉回去。站在上面的人跟著被抬起
    const rising = b.state === 'tele' && b.move === 'roots'; S.slabT = rising ? 0 : (S.slabT ?? 9) + dt;
    const sink = smooth((S.slabT - .35) / .45), lift = rising ? .06 + .24 * smooth(b.t / b.dur * 1.15) + sin(clock * 55) * .012 : .3 * (1 - sink); slabs.visible = rising || S.slabT < .8;
    if (slabs.visible) {
      if (rising) { slabs.rotation.y = b.slab; slabs.position.set(b.x, 0, b.z); }
      slabs.position.y = lift; spikes.visible = S.burst; spikes.scale.y = max(.001, min(1, S.slabT / .07) * (1 - sink));
      const fr = frost.material.uniforms; fr.uP.value = rising ? b.t / b.dur * 1.1 : 1; fr.uL.value = lift; fr.uA.value = rising ? smooth(b.t / .12) : 1 - sink;
      const u = slabGlow.material.uniforms; u.uT.value = clock; u.uA.value = rising ? (.55 + .45 * smooth(b.t / b.dur * 2)) * (flash.calm ? smooth(b.t / .4) : 1) : 1 - sink; u.uF.value = rising || !S.burst || flash.calm ? 0 : max(0, 1 - S.slabT / .25);
    }
    const floorAt = o => slabs.visible && C.raised({ x: slabs.position.x, z: slabs.position.z, slab: slabs.rotation.y }, o) ? lift : 0;
    if (a.state !== 'gone') mate.root.position.y = floorAt(a);

    // 劍技：劍身亮起，收招時熄滅；音速衝擊會離地
    const sk = p.state === 'skill' ? CFG.skills[p.skill] : null, lastHit = sk ? sk.hits.at(-1)[0] : 0, shine = sk ? (p.t < lastHit + .08 ? .4 + .6 * smooth(p.t / sk.hits[0][0]) : max(0, 1 - (p.t - lastHit - .08) / .15)) : 0;
    me.sword.glow(shine); me.root.position.y = sk?.leap ? sin(clamp((p.t - sk.from) / (lastHit - sk.from)) * PI) * .9 : floorAt(p);

    // 鏡頭：永遠在玩家背後看著團長
    const o = C.pivot(b), pr = C.dist(p, o), pf = atan2(p.x - o.x, p.z - o.z), kf = ease(11, dt);
    cam.f += atan2(sin(pf - cam.f), cos(pf - cam.f)) * ((b.move === 'dash' && (b.state === 'strike' || (b.state === 'dim' && b.t < .7))) || ((b.move === 'shadow' || b.move === 'echo') && b.state !== 'tele' && b.t < .8) ? ease(5.5, dt) : kf); cam.r += (max(8, pr + 4.9) - cam.r) * ease(6, dt);
    const kc = ease(b.move === 'shadow' || b.move === 'echo' ? 6 : 12, dt); cam.x += (o.x - cam.x) * kc; cam.z += (o.z - cam.z) * kc; S.shake = max(0, S.shake - raw);
    S.zoom += ((S.slowT > 0 && !flash.calm ? 1 : 0) - S.zoom) * ease(S.slowT > 0 ? 20 : 6, raw);
    const sh = S.shake * S.shake * .5, cr = cam.r * (1 - SLOW.push * S.zoom), cx = cam.x + sin(cam.f) * cr, cz = cam.z + cos(cam.f) * cr, R = hypot(cx, cz), lim = min(1, 35.2 / R);
    // 背靠牆時鏡頭退不開：降低並往旁邊移，變成過肩，不然只看得到玩家頭頂，再近就掉出畫面
    const room = hypot(cx * lim - p.x, cz * lim - p.z), tight = lim < 1 ? smooth((4.6 - room) / 1.8) : 0, askew = abs((p.x - cx * lim) * cos(cam.f) - (p.z - cz * lim) * sin(cam.f)), aside = (camera.aspect < 1 ? .4 : .85) * tight * (1 - smooth(askew / .5)), ex = cx * lim + cos(cam.f) * aside, ez = cz * lim - sin(cam.f) * aside, ey = (3.65 + max(0, cam.r - 8) * .1) * (1 - tight) + 2.05 * tight;
    camera.position.set(ex + sin(clock * 71) * sh, ey + sin(clock * 83) * sh, ez);
    // 離團長很遠時，光對準她會把玩家擠到畫面下緣外：腰部低於畫面八成就往下看一點
    const far = hypot(cam.x - ex, cam.z - ez), low = Math.atan((ey - .95) / max(.6, hypot(p.x - ex, p.z - ez))) - Math.atan(.78 * Math.tan(camera.fov * PI / 360));
    camera.lookAt(cam.x, min(1.3, ey - Math.tan(clamp(low, -1, 1.2)) * far), cam.z);
    const fov = (camera.aspect < 1 ? 66 : 50) * (1 - SLOW.fov * (S.eye ? 0 : S.zoom)); if (abs(fov - camera.fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    if (S.eye) { camera.position.set(...S.eye[0]); camera.lookAt(...S.eye[1]); }
    else if (b.state === 'intro' && S.open) film(1 - smooth(b.t / (b.dur - .25)), [0, 2.3, 24], [0, 8.5, -30]);                              // 開場：先看見整棵樹，再回到玩家背後
    else if (b.state === 'freed') film(smooth((b.t - .5) / 3.4) * .85, [p.x * .6, 2.6, min(30, p.z + 15)], [0, 12, -34]);                   // 花落：鏡頭抬起來看樹
    camera.updateMatrixWorld();
    const yaw = atan2(camera.position.x - o.x, camera.position.z - o.z), rx = cos(yaw), rz = -sin(yaw);
    key.position.set(o.x + sin(yaw - .6) * 9, 9, o.z + cos(yaw - .6) * 9); key.target.position.set(o.x, 1, o.z);
    // 場景：第三條血收走極光，花落後天亮
    court.update(dt, { clock, camera, px: renderer.getPixelRatio(), asleep: C.asleep(g), gather: b.bar >= 2, freed: b.state === 'freed', boss: b });
    if (skyFog) { court.fog.copy(skyFog.color); fog.color.copy(skyFog.color); }
    const day = smooth(court.dawn); hemi.color.lerpColors(LIGHT.night[0], LIGHT.dawn[0], day); key.color.lerpColors(LIGHT.night[1], LIGHT.dawn[1], day); 
    // 無光之影：她的光全部熄滅，人也看不見，只剩腳下依序亮起的花瓣
    const black = b.state === 'tele' && b.move === 'shadow' && b.t < CFG.moves.shadow.dark; if (S.black && !black && !g.over) { sound.intensity(1, 300); if (b.state === 'tele') { sfx('bare'); S.flash = flash.peak(.8); } } if (!S.black && black) sound.intensity(0, 80); S.black = black;
    S.veil = (S.veil ?? 0) + ((black ? 1 : 0) - (S.veil ?? 0)) * ease(flash.rate(black ? 15 : 22), dt); boss.root.visible = boss.world.visible = !(black && (flash.calm || S.veil > .8)); U.uDim.value = 1 - flash.depth(.86) * S.veil;   // 熄燈時花瓣一起暗。減少閃爍時燈光慢慢暗，但她照樣在熄燈的 1.0 秒內消失
    for (const m of treads) { if (!m.visible) continue; const q = m.userData; q.t += dt; m.material.uniforms.uG.value = min(1, q.t / .45); m.material.uniforms.uA.value = q.k * min(1, q.t / .04) * max(0, 1 - q.t / q.life); m.visible = q.t < q.life; }
    hemi.intensity = (2.3 + day * .9 - court.dark * .35) * (1 - flash.depth(.72) * S.veil); key.intensity = (2.4 + day) * (1 - flash.depth(.84) * S.veil);

    // 光環與劍
    const off = b.state === 'dim' || b.state === 'freed' || black; litNow += ((off ? b.state === 'freed' || black ? 0 : .12 : b.state === 'root' ? .5 : 1) - litNow) * ease(flash.rate(black ? 16 : off ? 7 : b.move === 'shadow' ? 20 : 3), dt);
    U.uLit.value = litNow; S.flash = max(0, S.flash - dt * 4); const salute = b.state === 'tele' && b.move === 'salute' ? smooth(b.t / b.dur) * .35 : 0;
    boss.update(dt, { pulse: flash.pulse(1), phase: b.state === 'freed' && litNow < .05 ? 4 : b.bar + 1, lit: litNow, flash: salute + S.flash, wingGlow: b.state === 'tele' && b.move === 'wing' ? smooth(b.t / b.dur * 2) * 1.6 : b.move === 'dash' && (b.state === 'tele' || b.state === 'strike') ? .9 : 0 }); me.update(dt); mate.update(dt);
    halo.intensity = 9 * litNow; halo.position.set(b.x - sin(b.f) * .75, 1.75, b.z - cos(b.f) * .75);
    const teleing = b.state === 'tele', leftT = b.dur - b.t, cueT = leftT - CFG.guard.cue, canParry = teleing && !black && (b.move !== 'echo' || (b.t > CFG.moves.echo.fan && C.dist(p, b) <= CFG.moves.echo.close)) && b.target === 'player' && !!CFG.moves[b.move].parried;
    if (canParry && cueT <= 0 && S.glinted !== b.teleId) { S.glinted = b.teleId; S.flash = flash.peak(1); sfx('glint'); }   // 亮圈貼上光環：現在按
    if (canParry && S.beatOf !== b.teleId) { S.beatOf = b.teleId; S.beat = 2; }
    if (canParry && S.beat > 0 && cueT < CUE.beat * S.beat) { S.beat--; sfx('beat'); }                // 三拍：滴、滴、叮
    cue.visible = canParry && cueT < CUE.from;
    if (cue.visible) { boss.halo.getWorldPosition(cue.position); cue.quaternion.copy(camera.quaternion); const u = cue.material.uniforms; u.uR.value = .26 + max(0, cueT) * 1.8; u.uHit.value = cueT <= 0 ? 1 : 0; u.uA.value = smooth((CUE.from - cueT) / .15); }
    // 花瓣的縫與斬擊。第一條血花瓣少，雙翼張開後變密
    thick += ((b.bar ? 1 : .45) - thick) * ease(1.5, dt); petalGeo.instanceCount = Math.round(DENSITY[S.density] * thick);
    U.uB.value.set(o.x, 0, o.z); U.uYaw.value = yaw;
    const petal = b.move === 'petal' && b.petal, show = petal && b.target === 'player' && (teleing || b.state === 'strike');
    if (show) {
      const q = b.petal, src = teleing ? b : b.from; U.uAng.value = q.ang; U.uP.value.set(src.x + rx * q.cx, q.cy, src.z + rz * q.cx); U.uD.value.set(rx * cos(q.ang), sin(q.ang), rz * cos(q.ang));
      if (teleing) { U.uOpen.value = min(1, b.t / .3); U.uFade.value = 1; } else U.uFade.value = max(0, 1 - b.t / .15);
    } else U.uFade.value = 0;
    S.trailT = (S.trailT ?? 9) + dt; trail.visible = petal && S.trailT < .55 && !teleing;
    if (trail.visible) { const q = b.petal, d = max(.8, min(pr - .6, 2.6)); trail.position.set(b.x + sin(yaw) * d, 1.2, b.z + cos(yaw) * d); trail.rotation.set(0, yaw, q.ang); trail.material.uniforms.uA.value = 1.4 * (1 - S.trailT / .55); }

    // 地面記號
    const mark = (m, move) => { const on = b.move === move && (teleing || (b.state === 'strike')); m.visible = on; if (!on) return; m.rotation.y = b.f; m.material.uniforms.uP.value = teleing ? smooth(b.t / (b.dur * .8)) : 1; m.material.uniforms.uT.value = clock * (teleing ? 1 : 4); m.material.uniforms.uA.value = teleing ? 1 : (1 - b.t / b.dur) * (flash.calm ? 1 : 2.2); };   // 減少閃爍時出招那一刻不加亮，照預告的亮度淡出
    mark(arc, 'refuse'); arc.material.uniforms.uF.value = teleing || flash.calm ? 0 : 1; arc.position.set(b.x, .03, b.z);
    mark(lane, 'wing'); lane.position.set(b.x + sin(b.f) * laneL / 2, .035, b.z + cos(b.f) * laneL / 2);
    mark(rush, 'dash'); { const q = teleing ? b : b.from; if (rush.visible) rush.position.set(q.x + sin(b.f) * rushL / 2, .04, q.z + cos(b.f) * rushL / 2); }
    for (const k in streaks) { const m = streaks[k]; if (!m.visible) continue; const q = m.userData; q.t += dt; m.material.uniforms.uA.value = max(0, 1 - q.t / q.life) * 1.5; m.visible = q.t < q.life; }
    for (const k in cuts) { const m = cuts[k]; if (!m.visible) continue; m.userData.t += dt; const { t, life } = m.userData; m.material.uniforms.uA.value = max(0, 1 - t / life) * (life > .2 ? 1.6 : 1); m.visible = t < life; }
    for (const m of square) { if (!m.visible) continue; const q = m.userData; q.t += dt; const left = q.end - q.t; m.material.uniforms.uA.value = left > .25 ? 1.3 : max(0, left / .25) * (flash.calm ? 1.3 : 2.2); if (left < .25) m.scale.setScalar(1 + (.25 - left) * 1.2); else m.scale.setScalar(1); m.visible = left > 0; }
    for (const m of sparks) { if (!m.visible) continue; const q = m.userData; q.t += dt; m.quaternion.copy(camera.quaternion); m.scale.setScalar(q.size * (.4 + 3 * min(q.t, .28))); m.material.uniforms.uA.value = max(0, 1 - q.t / .3); m.visible = q.t < .3; }

    // 樹根
    for (const [k, o] of [['player', p], ['ally', a]]) { const n = nests[k]; n.visible = o.state === 'sleep' || (o.state === 'gone' && o.t < CFG.sleep.time + 2); if (n.visible) { n.position.set(o.x, o.state === 'gone' ? -(o.t - CFG.sleep.time) : 0, o.z); n.scale.setScalar(smooth(o.t / .5)); }
      const c = coils[k]; c.visible = o.state === 'bound'; if (c.visible) { c.position.set(o.x, 0, o.z); c.rotation.y = o.f; const left = .35 + .65 * o.rootHp / o.rootMax; c.children.forEach((m, i) => { m.visible = i < left * 6; m.geometry.setDrawRange(0, Math.floor(60 * smooth((o.t - i * .03) / .4)) * 30); }); } }
    mainRoot.visible = b.state === 'root'; if (mainRoot.visible) { const k = smooth(b.t / .6) * smooth((b.dur - b.t) / .4); mainRoot.position.y = -2 * (1 - k); }
    ctx.lap?.('models'); hud.update(dt, g, S.on); ctx.lap?.('hud');
  }
  const eye0 = new V3(), aim0 = new V3();
  function film(k, eye, aim) { if (k <= 0) return; eye0.copy(camera.position).lerp(tmp.set(...eye), k); aim0.set(cam.x, 1.3, cam.z).lerp(tmp.set(...aim), k); camera.position.copy(eye0); camera.lookAt(aim0); }

  /* ---------- 流程 ---------- */
  const time = s => t('fmt.time', { m: floor(s / 60), s: String(floor(s % 60)).padStart(2, '0') });
  const zhTime = s => `${floor(s / 60)} 分 ${String(floor(s % 60)).padStart(2, '0')} 秒`;
  function fpsOf(f) { if (f.length < 10) return null; const s = [...f].sort((x, y) => y - x), avg = q => q.reduce((x, y) => x + y, 0) / q.length; return [Math.round(1 / avg(s)), Math.round(1 / avg(s.slice(0, max(1, Math.ceil(s.length / 100)))))]; }
  const skip = () => { if (S.open && S.on && S.g.boss.state === 'intro') S.open = false; };
  function begin() {
    sound?.unlock(); S.open = !S.seen; S.seen = true; S.g = C.newGame(); if (S.open) S.g.boss.dur = OPENING; S.on = true; S.paused = false; ctx.res = renderer.getPixelRatio() / min(devicePixelRatio, 1.55); S.slow = { n: 0, code: 0, worst: 0, at: {}, part: {}, top: null }; S.eye = null; S.frames = []; S.endT = 0; S.freeze = 0; S.slowT = S.zoom = 0; S.shake = 0; S.glinted = S.beatOf = -1; S.beat = 0; S.trailT = S.slabT = 9; S.burst = S.black = false; S.veil = 0;
    for (const m of [...treads, ...sparks, ...square, ...Object.values(cuts), ...Object.values(streaks)]) m.visible = false; S.flash = 0; litNow = 1; thick = .45; for (const f of [boss, me, mate]) f.reset(); S.echo = null; clearPath(); court.reset(); ctx.input?.reset();
    const b = S.g.boss; Object.assign(cam, { f: 0, r: 13, x: b.x, z: b.z });
    hud.reset(); hud.play(true); say(t('say.intro'), '', 2.4);
    sky?.setPreset(SKY.base); sound?.intensity(1, 0); sound?.play('oath');
  }
  // 兩種敗局（sa FR-2）：兩人都花眠；或玩家花眠滿 20 秒沒被救回、沉進根壁，這時隊友還醒著
  const goneAlone = () => S.g.player.state === 'gone' && S.g.ally.state !== 'sleep' && S.g.ally.state !== 'gone';
  function finish() {
    S.on = false;
    const r = C.summary(S.g), win = r.result === 'win', f = fpsOf(S.frames), rt = r.rt ? t('fmt.sec', { s: r.rt.toFixed(2) }) : '—', last = S.g.stats.lastHit;
    const line = t('result.line', { time: time(r.time), sw: r.switches, sleeps: r.sleeps, path: r.path, swept: r.swept }) + (r.petals ? t('result.petal', { ok: r.petalOk, n: r.petals, rt }) : '')
      + (f ? t('result.fps', { avg: f[0], low: f[1] }) : '') + (!win && last ? t('result.last', { move: t('move.' + last.move), advice: adviceOf(last) }) : '');
    hud.result({ title: t(win ? 'result.win' : goneAlone() ? 'result.gone' : 'result.lose'), line, rows: Object.entries(r.moves).map(([k, m]) => [t('move.' + k), m.n, m.avoid + m.dodge, m.guard, m.parry, m.hit]) });
    // 給層主貼進試玩紀錄表的文字（固定中文，格式同試做 README 的結果表）
    const rtZh = r.rt ? r.rt.toFixed(2) + ' 秒' : '—', NAME = k => CFG.moves[k].name;
    S.report = `| ${new Date().toLocaleDateString('sv')} | 層主 | ${win ? '勝' : `負（第 ${r.bar + 1} 條血）`} | ${zhTime(r.time)} | ${f ? f.join('／') : '—'} | |\n\n`
      + `花瓣密度 ${{ low: '少', mid: '中', high: '多' }[prefs.density]}；解析度最低 ${Math.round(ctx.res * 100)}%（倍率 ${min(devicePixelRatio, 1.55).toFixed(2)}）；Switch ${r.switches} 次；你睡著 ${r.sleeps} 次；落櫻斬 ${r.petalOk}／${r.petals}（閃錯 ${r.petalWrong}、沒閃 ${r.petalNone}），反應中位數 ${rtZh}\n`
      + `劍技：${Object.entries(r.skills).map(([k, s]) => `${CFG.skills[k].name} ${s.n} 次（打中 ${s.hit} 擊）`).join('、')}；她的連招 ${r.combos} 段\n`
      + (S.slow?.n ? `掉格 ${S.slow.n} 幀（超過 25 ms；程式造成 ${S.slow.code}、最久 ${Math.round(S.slow.worst)} ms）：${Object.entries(S.slow.at).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${k} ${n}`).join('、')}\n` : '')
      + (S.slow?.top ? `程式最慢的一段：${Object.entries(S.slow.part).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${LAP[k]} ${n} 幀`).join('、')}；最久一次 ${Math.round(S.slow.top.cost)} ms＝${Object.entries(S.slow.top.parts).map(([k, v]) => `${LAP[k]} ${v.toFixed(1)}`).join('、')}\n` : '')
      + `被打中時你在：${Object.entries(r.caught).filter(x => x[1]).map(([k, n]) => `${{ skill: '劍技中', attack: '普通攻擊', dodge: '閃避', guard: '格擋', free: '沒有動作', stun: '硬直' }[k]} ${n}`).join('、') || '沒有被打中'}\n`
      + (r.timing.length ? `格擋時機（負數是早、正數是晚）：${r.timing.map(x => NAME(x.move)[0] + (x.by > 0 ? '+' : '') + x.by.toFixed(2)).join('、')}\n` : '')
      + Object.entries(r.moves).map(([k, m]) => `${NAME(k)} ${m.n} 次：閃開 ${m.avoid + m.dodge}、格擋 ${m.guard}、彈反 ${m.parry}、被打中 ${m.hit}`).join('\n');
  }
  function advance(dt) {                                                              // 規則走一步，再把事件變成畫面
    const g = S.g; if (S.on) { C.step(g, dt); ctx.lap?.('rules'); const list = g.events.splice(0); for (const e of list) ON[e.type]?.(e); if (S.duck && g.boss.state !== 'tele') { S.duck = false; if (!g.over) sound.intensity(1, 400); } ctx.lap?.('events'); }   // 前兆結束就恢復配樂，不管是出劍、Switch 還是血條打空
    if (g.over && S.on && (S.endT -= dt) <= 0) finish();
  }

  const labelOf = () => { const b = S.g.boss; return b.state === 'tele' ? CFG.moves[b.move].name + '前兆' : b.state === 'strike' || b.state === 'recover' || b.state === 'dim' ? CFG.moves[b.move].name + '之後' : S.g.player.state === 'skill' ? CFG.skills[S.g.player.skill].name : '其他'; };

  return {
    id: 'court', kind: 'boss', root,
    get game() { return S.g; }, get on() { return S.on; }, get report() { return S.report; },
    start() { view(0); },                                                             // 標題畫面：先畫出庭院，按「開始」才開戰
    begin, restart: begin,
    // 超過 25 ms 的幀：記下那一幀畫完時的招式（S.label），不受兩幀之間的按鍵影響。cost 超過 12 ms 算程式造成，其餘多半是顯示卡或瀏覽器
    slow(ms, cost, parts = {}) { const s = S.slow, k = S.label ?? '其他'; if (!s) return; s.n++; if (cost > 12) { s.code++; const [k] = Object.entries(parts).sort((x, y) => y[1] - x[1])[0] || []; if (k) s.part[k] = (s.part[k] || 0) + 1; if (cost > (s.top?.cost || 0)) s.top = { cost, parts: { ...parts } }; } s.worst = max(s.worst, ms); s.at[k] = (s.at[k] || 0) + 1; },
    update(dt, raw = dt) {
      if (S.paused) return view(0);
      if (raw > 0 && raw < .5 && S.on && !S.g.over && !document.hidden && ctx.live !== false) S.frames.push(raw);   // 選單、標題與剛回來的第一幀不算
      if (S.freeze > 0) { S.freeze -= dt; return view(dt * .15); }
      S.slowT = max(0, S.slowT - dt); const left = S.slowT / SLOW.time, slow = dt * (1 - (1 - SLOW.rate) * smooth(left / .45));   // 後 45% 的時間慢慢回到原速
      advance(slow); view(slow, dt); S.label = labelOf();
    },
    pause() { S.paused = true; S.g.buf = null; ctx.input?.reset(); },
    resume() { S.density = prefs.density; if (!S.eye) S.paused = false; },          // 花瓣密度在關閉設定選單時才換，選單開著時畫面不變
    input: {                                                                        // 開場中按任何遊戲鍵就略過鏡頭（sd §5）
      press: (k, a) => { skip(); if (S.on && !S.paused) C.press(S.g, k, a); }, release: k => C.release(S.g, k), steer: d => { skip(); C.steer(S.g, d); },
      move: (x, y) => { if (x || y) skip(); S.g.input.x = x; S.g.input.y = y; }, run: v => { S.g.input.run = v; },
    },
    // 固定機位：暫停戰鬥並凍結天空動畫，讓截圖可以重現。名稱以外的值回到一般鏡頭
    setView(v) { const e = VIEWS[v?.name ?? v]; S.eye = e || null; S.paused = !!e; sky?.freezeAnimation?.(e ? 0 : null); view(0); },
    // 先把所有隱藏的東西畫一次：著色器在載入時就編好，戰鬥中才不會卡
    warm() {
      const off = []; root.traverse(o => { if (!o.visible) { off.push(o); o.visible = true; } }); const cull = []; root.traverse(o => { if (o.isMesh && o.frustumCulled) { cull.push(o); o.frustumCulled = false; } });
      view(0); for (const o of off) o.visible = true; petalGeo.instanceCount = DENSITY.high; renderer.compile(scene, camera); renderer.render(scene, camera);
      for (const o of off) o.visible = false; for (const o of cull) o.frustumCulled = true; view(0);
    },
    dev: {
      force(move) { S.g.forceNext = move; },
      setHp(who, hp) { const o = who === 'boss' ? S.g.boss : S.g[who]; o.hp = hp; },
      jumpBar(n) { while (S.g.boss.bar < n - 1 && C.nextBar(S.g)); },
    },
    dispose() {
      for (const f of [boss, me, mate, ...echoes]) f.dispose();
      root.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) { if (!m) continue; for (const k in m) m[k]?.isTexture && m[k].dispose(); m.dispose(); } });
      env.dispose?.(); scene.remove(root);
    },
  };
}
