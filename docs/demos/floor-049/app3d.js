// Floor 049 3D shell: renderer, scene switching, day-cycle lighting, main loop. See CONTRACT.md.
// `THREE` is passed in (never imported here), so selftest can load game.js without the CDN.
import {lookAt} from './daycycle.js';
import {createCamera} from './camera3d.js';
import {createWalker} from './walk3d.js';
import {mountAvatar} from './avatar3d.js';

const SUN_DIST = 400;   // metres from the camera along the sun direction; shadow frustum is centred on the camera
const SKY_VERT = 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }';
const SKY_FRAG = 'uniform vec3 top; uniform vec3 bottom; varying float h; void main(){ gl_FragColor = vec4(mix(bottom, top, smoothstep(0., .6, h)), 1.);\n#include <colorspace_fragment>\n}';

export function createApp3D(G, THREE, deps = {}){
  const canvas = document.getElementById('c'), view = canvas.parentElement;
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;   // scenes are static: re-render shadows only when light/player moved (see shadowDirty)
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.01);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 3600);
  const cam = createCamera(THREE, camera, canvas, 'third');
  const avatar = mountAvatar(G, THREE, scene, cam);
  const phase = deps.phase || {value: 0};   // the `noon` uniform of makeValleyMaterial: 0 (dusk/night) .. 1 (high noon), driven by the day cycle

  const skyU = {top: {value: new THREE.Color()}, bottom: {value: new THREE.Color()}};
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), new THREE.ShaderMaterial({
    uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false}));
  sky.renderOrder = -1; scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -140, right: 140, top: 140, bottom: -140, near: 1, far: 2 * SUN_DIST}); sun.shadow.camera.updateProjectionMatrix();   // wide enough that the lit/shadowed cliff boundary is not a visible line 50 m away
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  const skyTopU = deps.material && deps.material.userData.uniforms && (deps.material.userData.uniforms.skyTop = {value: new THREE.Color()});   // read by the pillar fog (scenes/pillars.js)
  let post = null;   // bloom (post.js); loaded lazily so a CDN failure only costs the glow
  if (!/[?&]nobloom=1/.test(location.search)) import('./post.js').then(m => { post = m.createPost(THREE, renderer, scene, camera); post.resize(G.size.w, G.size.h, renderer.getPixelRatio()); }).catch(e => console.warn('bloom unavailable', e));
  const defs = {}; let cur = null, shadowDirty = true, shadowT = 0, lastSig = 1e9, lastX = 1e9, lastY = 1e9, lastZ = 1e9;

  function applyLighting(dt){
    const L = lookAt(G.spec, G.state.clock.tMin);
    phase.value = L.noon;
    const [r, g, b] = L.rgb;
    const cool = cur && cur.fogCool || 0, grey = (r * 0.3 + g * 0.59 + b * 0.11);   // cur.fogCool: pull the fog/horizon colour toward a cold grey-blue of the same brightness
    skyU.bottom.value.setRGB((r + (0.62 * grey / 0.7 - r) * cool) * L.lum, (g + (0.8 * grey / 0.7 - g) * cool) * L.lum, (b + (1.0 * grey / 0.7 - b) * cool) * L.lum);
    skyU.top.value.setRGB(r * L.lum * 0.45, g * L.lum * 0.5, b * L.lum * 0.7);
    if (skyTopU) skyTopU.value.copy(skyU.top.value);
    scene.fog.color.copy(skyU.bottom.value); scene.fog.density = L.density;
    hemi.color.setRGB(r * 0.6 + 0.4, g * 0.6 + 0.4, b * 0.6 + 0.4).multiplyScalar(1);
    hemi.groundColor.setRGB(r * 0.25, g * 0.2, b * 0.15); hemi.intensity = L.hemi;
    const e = L.elev * Math.PI / 180, a = L.az * Math.PI / 180, c = cam.camera.position;
    sun.color.setRGB(r, g, b); sun.intensity = L.sun;
    // The sun and its shadow box follow the camera in all three axes (valley floor y=0, ridge y=480), so the ridge is lit
    // and shadowed from above just like the floor. Direction and strength come from daycycle.js only.
    sun.target.position.set(c.x, c.y, c.z);
    sun.position.set(c.x + Math.cos(e) * Math.sin(a) * SUN_DIST, c.y + Math.sin(e) * SUN_DIST, c.z + Math.cos(e) * Math.cos(a) * SUN_DIST);
    sun.castShadow = L.sun > 0.05;
    shadowT += dt;
    const sig = L.elev + L.az;   // re-render shadows only on real change, at most ~5x/s
    if (shadowT > 0.2 && (Math.abs(sig - lastSig) > 0.3 || Math.hypot(c.x - lastX, c.y - lastY, c.z - lastZ) > 8)){ shadowDirty = true; lastSig = sig; lastX = c.x; lastY = c.y; lastZ = c.z; shadowT = 0; }
    if (shadowDirty){ renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
    return L;
  }

  function resize(){
    const w = Math.max(1, view.clientWidth), h = Math.max(1, view.clientHeight);
    renderer.setPixelRatio(Math.min(1.55, devicePixelRatio, 2000 / innerWidth));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = cam.fovFor(camera.aspect); camera.updateProjectionMatrix();
    G.size.w = w; G.size.h = h;
    if (post) post.resize(w, h, renderer.getPixelRatio());
  }
  new ResizeObserver(resize).observe(view); resize();

  function registerScene3D(def){
    if (!def.id || defs[def.id]) throw new Error('3D scene id missing or duplicated: ' + def.id);
    def.group = new THREE.Group(); def.built = false;
    def.ctx = {THREE, scene, group: def.group, batcher: deps.batcher, noiseTex: deps.noiseTex, material: deps.material,
      terrain: deps.terrain, G, spec: G.spec, camera, cam};
    defs[def.id] = def;
  }
  function setScene3D(id, params){
    const next = defs[id];
    if (!next){ console.warn('no 3D scene registered for id: ' + id + ' (staying on the current one)'); return; }
    if (cur){ if (cur.exit) cur.exit(cur.ctx); scene.remove(cur.group); }
    if (!next.built){ if (next.build) next.build(next.ctx); next.built = true; }
    scene.add(next.group);
    cam.manual = false; cam.look.pitch = 0; cam.reset();
    cam.cast = next.id === 'boss' || !deps.terrain ? null : terrainCast;   // the arena floats 480 m above the valley, whose ground and walls would block the arm there
    cur = next;
    if (next.enter) next.enter(next.ctx, params);
    shadowDirty = true;
  }
  // The arm's wall test for the valley and the Hollow: stepped along the ray, it meets the ground or anything the walker cannot enter (terrain.walkBlocked, so the
  // arm stops at the pillars' foot plates and the tower's body exactly where the player does; with plain blocked() the camera sat inside the steel and the frame went black).
  const terrainCast = (o, d, far) => {
    const T = deps.terrain;
    for (let t = 0.3; t <= far; t += 0.3){
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < T.surfaceY(x, z, G.spec) + 0.15 || T.walkBlocked(x, z, G.spec) && !T.walkBlocked(o.x, o.z, G.spec)) return t;
    }
    return Infinity;
  };
  const walk = deps.terrain ? createWalker(G, cam, deps.terrain) : null;

  let last = performance.now();
  function loop(now){
    const dt = Math.min(0.09, (now - last) / 1000); last = now;
    if (walk && cur && cur.freeWalk && cur.freeWalk(cur.ctx)) walk(dt);   // free walking writes player.metres / z
    G.tick(dt);                         // core: clock, 2D-era scene logic/hud, 'tick' event
    if (cur && cur.update) cur.update(cur.ctx, dt);
    avatar.update(dt); cam.apply(dt);
    sky.position.copy(camera.position);
    const L = applyLighting(dt);
    if (post) post.render(G.state.player.lamp, L.noon, dt); else renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  return {registerScene3D, setScene3D, start: () => requestAnimationFrame(loop), renderer, camera, scene, cam, avatar, phase};
}
