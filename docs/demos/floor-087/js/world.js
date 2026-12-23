// 場景組裝：分塊模型、實例化房屋（兩級 LOD）、遠近兩層陰影、天空、水。
// MIT. ai_assisted: true, human_reviewed: false
import * as THREE from 'three';
import { getSmartGltfLoader } from '../../../shared/models/rig-loader.js';
import { buildArrays, loadTexture } from './textures.js';
import { createWorldMaterial, SUN_COLOR, SUN_POWER, SKY_LIFT } from './material.js';

const SUN_AZ = -11.5 * Math.PI / 180 + 112 * Math.PI / 180, SUN_EL = 36 * Math.PI / 180;
export const SUN_DIR = new THREE.Vector3(Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), -Math.cos(SUN_AZ) * Math.cos(SUN_EL)).normalize();

export const TIERS = {
  high: { dpr: 1.55, tex: 1024, shadow: 2048, range: 64, far: 3072, post: true, msaa: 4, houseLod: 120, every: 1 },
  medium: { dpr: 1.35, tex: 1024, shadow: 2048, range: 56, far: 2048, post: true, msaa: 2, houseLod: 90, every: 2 },
  low: { dpr: 1, tex: 512, shadow: 1024, range: 44, far: 2048, post: false, msaa: 0, houseLod: 60, every: 3 }
};

const SKY_GLSL = /* glsl */`
uniform sampler2D tSky;
${SKY_LIFT}
vec3 skyAt( vec3 d ) {
  vec2 e = vec2( atan( d.x, - d.z ) * .15915494 + .5, asin( clamp( d.y, -1., 1. ) ) * .31830989 + .5 );
  return f87Lift( pow( textureLod( tSky, e, 0. ).rgb, vec3( 2.2 ) ) * 2., d.y );
}`;

function skyMaterial(sky) {
  return new THREE.ShaderMaterial({
    uniforms: { tSky: { value: sky } }, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. ); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; ${SKY_GLSL}
      void main(){ gl_FragColor = vec4( skyAt( normalize( d ) ), 1. );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <dithering_fragment>
      }`
  });
}

function waterMaterials(sky, uniforms, arrays) {
  const common = { tSky: { value: sky }, uTime: uniforms.uTime, tC: { value: arrays.color.texture }, tN: { value: arrays.normal.texture } };
  const fall = new THREE.ShaderMaterial({
    uniforms: common, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv * .00390625; vec4 p = modelMatrix * vec4( position, 1. ); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray tC; uniform float uTime; varying vec2 u; varying vec3 w; ${SKY_GLSL}
      void main(){
        float a = texture( tC, vec3( u.x * .42, u.y * .013 - uTime * .16, 8. ) ).r, b = texture( tC, vec3( u.x * .11 + .3, u.y * .006 - uTime * .09, 6. ) ).r;
        float f = clamp( u.y / 80., 0., 1. ), n = a * .62 + b * .5;
        float al = mix( .34, 1., smoothstep( mix( .22, .34, f ), mix( .66, .80, f ), n ) ) * .82 * ( 1. - smoothstep( .52, .96, f ) );
        vec3 c = mix( vec3( .20, .29, .43 ), vec3( .74, .82, .92 ), smoothstep( .25, .85, n ) ) * mix( 1., .55, f );
        gl_FragColor = vec4( c, al );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const stream = new THREE.ShaderMaterial({
    uniforms: common,
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4( position, 1. ); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray tN; uniform float uTime; varying vec3 w; ${SKY_GLSL}
      void main(){
        vec2 n = texture( tN, vec3( w.xz / 7. + vec2( uTime * .05, uTime * .11 ), 6. ) ).rg + texture( tN, vec3( w.zx / 11. - uTime * .06, 6. ) ).rg - 1.;
        vec3 v = normalize( w - cameraPosition ), N = normalize( vec3( n.x * .5, 1., n.y * .5 ) ), r = reflect( v, N );
        r.y = abs( r.y ) + .25;
        float fr = .04 + .96 * pow( 1. - max( dot( - v, N ), 0. ), 5. );
        vec3 c = mix( vec3( .018, .036, .058 ), skyAt( normalize( r ) ) * .75, fr );
        float d = length( w - cameraPosition );
        c = mix( c, vec3( .115, .165, .26 ), .45 * ( 1. - exp( - d / 150. ) ) );
        gl_FragColor = vec4( c, 1. );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  return { fall, stream };
}

/** 只在陰影圖出現的網格：主畫面數量為 0，畫陰影時才放出來。 */
export function shadowOnly(im) {
  im.castShadow = true;
  im.frustumCulled = false;                                        // 數量為 0 時算出的包圍球是空的，不能拿來剔除
  im.userData.n = im.count;
  im.count = 0;
  im.onBeforeShadow = () => { im.count = im.userData.n; };
  im.onAfterShadow = () => { im.count = 0; };
  return im;
}

/** 太陽不動，背光面在陰影圖裡必定被剔除：排到索引後段，畫陰影時不送出。畫面不變，約省 45%。 */
function sunFirst(o) {
  const g = o.geometry, I = g.index, p = g.attributes.position, n = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
  const s = SUN_DIR.clone().applyMatrix3(n.clone().transpose()), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), lit = [], dark = [];
  for (let i = 0; i < I.count; i += 3) {
    const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)];
    a.fromBufferAttribute(p, t[0]); b.fromBufferAttribute(p, t[1]).sub(a); c.fromBufferAttribute(p, t[2]).sub(a);
    (b.cross(c).dot(s) > 0 ? lit : dark).push(...t);
  }
  g.setIndex(new THREE.BufferAttribute(new I.array.constructor([...lit, ...dark]), 1));
  o.onBeforeShadow = () => g.setDrawRange(0, lit.length);
  o.onAfterShadow = () => g.setDrawRange(0, Infinity);
}

export async function createWorld({ renderer, scene, camera, tier, mobile, onProgress = () => {} }) {
  const cfg = TIERS[tier];
  const gltf = getSmartGltfLoader(), tl = new THREE.TextureLoader();
  let done = 0;
  const total = 7 + 23 + 5;
  const tick = (x) => { onProgress(Math.min(1, ++done / total)); return x; };
  const glb = (n) => gltf.loadAsync(`./assets/${n}.glb`).then(tick);
  const [info, sky, floorMap, townMap, arrays, kit, water, collider, ...parts] = await Promise.all([
    fetch('./assets/world.json').then((r) => { if (!r.ok) throw new Error(`world.json ${r.status}`); return r.json(); }).then(tick),
    loadTexture(tl, mobile ? './tex/sky-m.webp' : './tex/sky.webp').then(tick),
    loadTexture(tl, './tex/light-floor.webp').then(tick),
    loadTexture(tl, './tex/light-town.webp').then(tick),
    buildArrays(renderer, tl, cfg.tex, tick),
    glb('kit'), glb('water'), glb('collider'),
    glb('town'), glb('sanctum'), glb('plain_w'), glb('plain_e'), glb('anchor')
  ]);
  sky.wrapS = THREE.RepeatWrapping;
  sky.needsUpdate = true;
  const { material, uniforms } = createWorldMaterial(info.mats, { arrays, floor: floorMap, town: townMap, sky, lite: tier === 'low' });
  uniforms.uSunDir.value.copy(SUN_DIR);

  const root = new THREE.Group();
  root.name = 'floor-087';
  scene.add(root);
  const freeze = (o) => { o.updateMatrixWorld(true); o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; };
  for (const p of parts) {
    for (const o of [...p.scene.children]) {
      if (!o.isMesh) continue;
      o.material.dispose();
      o.material = material;
      o.receiveShadow = true;
      o.castShadow = !o.name.startsWith('anchor');                 // 上層底面鋼骨稀疏，不投影
      root.add(o);
      freeze(o);
      if (o.castShadow) sunFirst(o);
    }
  }

  // ---- 看得見的深色底面：外環石板底下（斜看石縫時不會看穿到天空），以及可以走過去的寬縫
  {
    const { r, n, on, slots } = info.under, v = [], LOW = -11, TOP = .3;
    const at = (R, k, y) => { const a = k / n * Math.PI * 2; return [Math.cos(a) * R, y, -Math.sin(a) * R]; };
    for (let i = 0; i + 1 < r.length; i++) for (let k = 0; k < n; k++) {
      if (on[i * n + k] !== '1') continue;
      const a = at(r[i], k, LOW), b = at(r[i + 1], k, LOW), c = at(r[i + 1], k + 1, LOW), d = at(r[i], k + 1, LOW);
      v.push(...a, ...b, ...c, ...a, ...c, ...d);
      if (i + 2 === r.length) { const e = at(r[i + 1], k, TOP), f = at(r[i + 1], k + 1, TOP); v.push(...b, ...f, ...c, ...b, ...e, ...f); }
    }
    for (const s of slots) {                                       // 東、北（公分）四角與高度；略低於碰撞面，免得和石板同高
      const q = [0, 2, 4, 6].map((k) => [s[k] / 100, s[8] / 100 - .02, -s[k + 1] / 100]);
      v.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x05070b }));
    o.name = 'under';
    root.add(o);
    freeze(o);
  }

  // ---- 實例：房屋（近景、遠景兩級）與街道小物。每幀只送出鏡頭看得見的；投影子的另成一組，只收陰影範圍內的
  const kits = {};
  kit.scene.updateMatrixWorld(true);
  kit.scene.traverse((o) => { if (o.isMesh) kits[o.name] = o; });
  const up = new THREE.Vector3(0, 1, 0), sets = [];
  const matrixOf = ([x, y, z, ry, s], node) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, ry), new THREE.Vector3(s, s, s)).multiply(node.matrixWorld);
  const instanced = (node, n) => {
    const im = new THREE.InstancedMesh(node.geometry, material, n);
    im.name = node.name;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.matrixAutoUpdate = false;
    root.add(im);
    return im;
  };
  const addSet = (node, rows, lod, caster = node) => {                // caster：投影子用的簡化版
    if (!node.geometry.boundingSphere) node.geometry.computeBoundingSphere();
    const m = rows.map((r) => matrixOf(r, node)), main = instanced(node, rows.length), cast = lod === 'far' ? null : instanced(caster, rows.length);
    if (cast) shadowOnly(cast);
    sets.push({ m, cm: caster === node ? m : rows.map((r) => matrixOf(r, caster)), lod, main, cast, n: 0, ball: m.map((x) => node.geometry.boundingSphere.clone().applyMatrix4(x)), on: new Uint8Array(rows.length).fill(2) });
  };
  for (const [k, rows] of Object.entries(info.inst)) {
    if (!kits[k]) throw new Error(`kit: ${k}`);
    addSet(kits[k], rows, kits[`${k}_far`] ? 'near' : null, kits[`${k}_far`]);
    if (kits[`${k}_far`]) addSet(kits[`${k}_far`], rows, 'far');
  }
  let houseLod = cfg.houseLod;
  const lodAt = new THREE.Vector3(1e9, 0, 0), frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
  const inLod = (s, b) => !s.lod || ((b.center.x - lodAt.x) ** 2 + (b.center.z - lodAt.z) ** 2 < houseLod ** 2) === (s.lod === 'near');
  function cull(all) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const s of sets) {
      let n = 0, dirty = false;
      s.ball.forEach((b, i) => { const v = inLod(s, b) && (all || frustum.intersectsSphere(b)) ? 1 : 0; if (v !== s.on[i]) { s.on[i] = v; dirty = true; } });
      if (!dirty) continue;
      s.m.forEach((m, i) => { if (s.on[i]) s.main.setMatrixAt(n++, m); });
      s.main.count = n;
      s.main.visible = n > 0;
      s.main.instanceMatrix.needsUpdate = true;
    }
  }
  function updateLod(p, force) { if (force || lodAt.distanceToSquared(p) > 16) lodAt.copy(p); }

  // ---- 天空與水
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), skyMaterial(sky));
  dome.frustumCulled = false;
  dome.renderOrder = 5;                                            // 不透明物之後才畫，省下被擋住的像素
  root.add(dome);
  const wm = waterMaterials(sky, uniforms, arrays);
  for (const o of [...water.scene.children]) {
    if (!o.isMesh) continue;
    o.material = o.name.startsWith('waterfall') ? wm.fall : wm.stream;
    o.renderOrder = o.name.startsWith('waterfall') ? 10 : 0;
    root.add(o);
    freeze(o);
  }

  // ---- 反射環境：天空＋受光的鋼石地面
  {
    const mini = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
    mini.add(new THREE.Mesh(dome.geometry, dome.material));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(850, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(.40, .41, .45) }));
    disc.position.y = -6;
    mini.add(disc);
    const env = pm.fromScene(mini, 0, .5, 3000);
    scene.environment = env.texture;
    pm.dispose();
    disc.geometry.dispose();
    disc.material.dispose();
  }

  // ---- 太陽：近處陰影跟隨玩家，遠處陰影全層只算一次
  const sun = new THREE.DirectionalLight(new THREE.Color(...SUN_COLOR), SUN_POWER);
  sun.castShadow = true;
  sun.shadow.mapSize.set(cfg.shadow, cfg.shadow);
  const R = cfg.range, sc = sun.shadow.camera;
  Object.assign(sc, { left: -R, right: R, top: R, bottom: -R, near: 20, far: 620 });
  sc.updateProjectionMatrix();
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .055;
  sun.shadow.radius = 1.6;
  scene.add(sun, sun.target);
  const lx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize(), ly = new THREE.Vector3().crossVectors(SUN_DIR, lx);
  const shadowAt = new THREE.Vector3(1e9, 0, 0), snapped = new THREE.Vector3();
  renderer.shadowMap.autoUpdate = false;
  function updateShadow(p, fwd, force) {
    snapped.copy(p).addScaledVector(fwd, R * .45);                 // 陰影範圍往視線前方偏，背後少浪費
    const t = (2 * R) / cfg.shadow * 8, a = Math.round(snapped.dot(lx) / t) * t, bb = Math.round(snapped.dot(ly) / t) * t, c = snapped.dot(SUN_DIR);
    snapped.set(0, 0, 0).addScaledVector(lx, a).addScaledVector(ly, bb).addScaledVector(SUN_DIR, c);
    if (!force && shadowAt.distanceToSquared(snapped) < 9) return false;
    shadowAt.copy(snapped);
    sun.target.position.copy(snapped);
    sun.position.copy(snapped).addScaledVector(SUN_DIR, 320);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    for (const s of sets) {
      if (!s.cast) continue;
      let n = 0;
      s.ball.forEach((b, i) => {
        const dx = b.center.dot(lx) - a, dy = b.center.dot(ly) - bb;
        if (Math.abs(dx) < R + b.radius && Math.abs(dy) < R + b.radius) s.cast.setMatrixAt(n++, s.cm[i]);
      });
      s.cast.userData.n = n;
      s.cast.visible = n > 0;
      s.cast.instanceMatrix.needsUpdate = true;
    }
    renderer.shadowMap.needsUpdate = true;
    return true;
  }
  let farTarget = null;
  function renderFarShadow() {
    const S = cfg.far, dt = new THREE.DepthTexture(S, S, THREE.UnsignedShortType);
    dt.compareFunction = THREE.LessEqualCompare;
    dt.minFilter = dt.magFilter = THREE.LinearFilter;
    farTarget = new THREE.WebGLRenderTarget(S, S, { depthTexture: dt, format: THREE.RedFormat, generateMipmaps: false });
    const cam = new THREE.OrthographicCamera(-860, 860, 640, -560, 1, 2600);
    cam.position.copy(SUN_DIR).multiplyScalar(1300);
    cam.up.set(0, 1, 0);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.FrontSide });
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = 2;
    mat.polygonOffsetUnits = 4;
    const hidden = [];
    sets.forEach((s) => { s.main.castShadow = true; });
    root.children.forEach((o) => { if (!o.castShadow && o.visible) { o.visible = false; hidden.push(o); } });
    const keepEnv = scene.environment, auto = renderer.shadowMap.autoUpdate;
    scene.overrideMaterial = mat;
    renderer.setRenderTarget(farTarget);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    scene.environment = keepEnv;
    renderer.shadowMap.autoUpdate = auto;
    hidden.forEach((o) => { o.visible = true; });
    sets.forEach((s) => { s.main.castShadow = false; });
    mat.dispose();
    uniforms.tFar.value = dt;
    uniforms.uFar.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    material.defines.F87_FAR = 1;
    material.needsUpdate = true;
  }
  updateLod(new THREE.Vector3(0, 0, 1e6), true);                   // 遠景版房屋即足夠投出遠處陰影
  cull(true);
  renderFarShadow();

  let colliderGeometry = null;
  collider.scene.updateMatrixWorld(true);
  collider.scene.traverse((o) => { if (o.isMesh) { colliderGeometry = o.geometry; colliderGeometry.applyMatrix4(o.matrixWorld); } });

  let frame = 0;
  return {
    root, material, uniforms, sun, colliderGeometry, info, cfg,
    /** live：畫面上有會動的投影者（第三人稱角色），陰影每幀重畫 */
    update(dt, p, fwd, wind, live) {
      uniforms.uTime.value += dt;
      uniforms.uWind.value = wind;
      houseLod = live ? Math.min(90, cfg.houseLod) : cfg.houseLod;  // 角色本身約 17 萬面（含陰影），由遠處房屋補回來
      updateLod(p);
      cull();
      if (++frame % cfg.every === 0) updateShadow(p, fwd);
      if (live) renderer.shadowMap.needsUpdate = true;
    },
    shadow() { renderer.shadowMap.needsUpdate = true; },
    refresh(p, fwd) { updateLod(p, true); cull(); updateShadow(p, fwd, true); },
    dispose() {
      root.traverse((o) => { o.geometry?.dispose(); });
      arrays.dispose();
      [sky, floorMap, townMap, uniforms.tMat.value].forEach((t) => t.dispose());
      [material, wm.fall, wm.stream, dome.material].forEach((x) => x.dispose());
      farTarget?.dispose();
      scene.environment?.dispose();
      sun.dispose();
      colliderGeometry?.dispose();
    }
  };
}
