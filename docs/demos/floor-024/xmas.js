// The Christmas fir on the east side of the plaza and the decorations of the city (floors/floor-024/events/winter-night.md).
// Everything loads on the first frame that the event is open, so `?winter=off` and the off-season never fetch it.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { fir, caps, placements } from './xmas-data.js';
import { lit } from './winter-data.js';

const pieces = {wreath:'xmas_wreath',ribbon:'xmas_rail_ribbon',candle:'xmas_window_candle',icicle:'xmas_icicles',snowman:'xmas_snowman',gifts:'xmas_gifts'};
const range = {laptop:{near:14,drop:55},phone:{near:0,drop:55}};
const tints = {wave:0x6fb7ff,fish:0xff9a4a,oars:0x7fe08a};
const foot = {snowman:.6,gifts:.75};
// Only these are modelled finely enough to show a near model; the others draw the low one at every distance (one draw call fewer each).
const closeup = new Set(['snowman','gifts','wreath']);

function soft() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d'), ramp = g.createRadialGradient(32,32,0,32,32,32);
  ramp.addColorStop(0,'rgba(255,255,255,1)');
  ramp.addColorStop(.3,'rgba(255,255,255,.55)');
  ramp.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle = ramp;
  g.fillRect(0,0,64,64);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

// `data` is the city's map data and `ground` a walkable city; `height(x, z)` the ground of the scene; `open()` tells whether the event is on.
export function placeXmas(scene, {data, ground, height, open, hung, lantern}) {
  const all = placements(data,ground,{phone:false}), root = new T.Group(), parts = {};
  root.visible = false;
  scene.add(root);
  const glow = [], base = new WeakMap();
  let loading = false, built = false, phone = true, hooked = null, tree = null, glints = null, pool = null;
  // The fir's lamp is in the scene from the start, dark until the tree is up at night: a light that appears later changes the
  // light count of every lit shader, and all of them are built again in the frames that first draw them.
  const light = new T.PointLight(0xffa850,0,18,1.3);
  light.position.set(fir.center[0],(height(fir.center[0],-fir.center[1]) ?? .8)+3.4,-fir.center[1]+2.4);
  scene.add(light);

  const loader = getSmartGltfLoader();
  const load = name => loader.loadAsync(`./${name}.glb`).then(g => { g.scene.updateMatrixWorld(true); return g.scene; }).catch(() => null);
  // At night the lanterns, glass floats and ribbon bulbs glow harder (`glow`), the paint of the fir shows its palette a little (`lift`).
  const lift = [];
  function remember(model) {
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = false;
      for (const m of [].concat(o.material)) {
        if (/Glow/.test(m.name) && !base.has(m)) { base.set(m,m.emissiveIntensity); glow.push(m); }
        if (/Glass/.test(m.name) && !base.has(m)) { base.set(m,0); m.emissive = new T.Color(0xffc880); m.emissiveMap = m.map; glow.push(m); m.userData.glass = true; }
        if (/Paint|Needles/.test(m.name) && m.map && !lift.includes(m)) { m.emissive = new T.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0; lift.push(m); }
      }
    });
  }
  // The small pieces draw as one mesh each: every opaque primitive in float attributes, in the node's place, with one shared paint material.
  let shared = null;
  const floats = geometry => {
    const g = new T.BufferGeometry();
    const count = geometry.getAttribute('position').count;
    // Every geometry of the batch has the same four attributes; a missing one is filled (white colour, zero uv).
    for (const [name,size] of [['position',3],['normal',3],['uv',2],['color',3]]) {
      const a = geometry.getAttribute(name), out = new Float32Array(count*size).fill(name === 'color' ? 1 : 0);
      if (a) for (let i = 0; i < count; i++) for (let k = 0; k < Math.min(size,a.itemSize); k++) out[i*size+k] = [a.getX,a.getY,a.getZ,a.getW][k].call(a,i);
      g.setAttribute(name,new T.BufferAttribute(out,size));
    }
    g.setIndex(geometry.index ? Array.from(geometry.index.array) : Array.from({length:count},(_,i) => i));
    return g;
  };
  // The tree's primitives share one palette: paint, brass and needles fuse into one mesh, so it draws in three calls (paint, glass, glow).
  function fuse(model) {
    const groups = { paint:[], glass:[], glow:[] };
    model.traverse(o => { if (o.isMesh) groups[/Glass/.test(o.material.name) ? 'glass' : /Glow/.test(o.material.name) ? 'glow' : 'paint'].push(o); });
    for (const list of Object.values(groups)) {
      if (list.length < 2) continue;
      const first = list[0], material = first.material;
      if (list.some(o => o.material !== material)) { material.side = T.DoubleSide; }
      const geometry = mergeGeometries(list.map(o => floats(o.geometry).applyMatrix4(o.matrixWorld)));
      if (!geometry) continue;
      for (const o of list) o.parent.remove(o);
      const mesh = new T.Mesh(geometry,material);
      mesh.castShadow = false;
      model.add(mesh);
    }
  }
  function meshes(model) {
    const parts = [];
    let paint = null;
    model.traverse(o => {
      if (!o.isMesh) return;
      const m = [].concat(o.material)[0];
      if (m.transparent || m.blending === T.NormalBlending && m.opacity < 1) return;
      if (/Paint/.test(m.name)) paint ??= m;
      parts.push(floats(o.geometry).applyMatrix4(o.matrixWorld));
    });
    if (!parts.length) return [];
    if (!shared && paint) {
      shared = paint.clone();
      shared.vertexColors = true;
      shared.emissive = new T.Color(0xffd9a0);
      shared.emissiveMap = paint.map;
      shared.emissiveIntensity = 0;
    }
    const geometry = mergeGeometries(parts);
    return geometry ? [{geometry,material:shared ?? paint,local:new T.Matrix4()}] : [];
  }

  // All the small pieces are one batched mesh, so the whole set is one draw call. Each place holds an instance of its low model and,
  // for the pieces that have one, of its near model; the refresh only switches which of them shows.
  let batch = null;
  function decor(jobs) {
    const lists = Object.keys(pieces);
    const total = lists.reduce((n,key) => n+all[key].length*(closeup.has(key) ? 2 : 1),0);
    let vertices = 0, indices = 0;
    for (const {geometry} of jobs.values()) { vertices += geometry.getAttribute('position').count; indices += geometry.index.count; }
    if (!total || !jobs.size || !shared) return;
    batch = new T.BatchedMesh(total,vertices,indices,shared);
    batch.frustumCulled = false;
    batch.castShadow = false;
    batch.sortObjects = false;
    root.add(batch);
    const q = new T.Quaternion(), up = new T.Vector3(0,1,0), one = new T.Vector3(1,1,1), m = new T.Matrix4(), ids = new Map();
    for (const [name,{geometry}] of jobs) ids.set(name,batch.addGeometry(geometry));
    for (const key of lists) {
      const spots = [];
      for (const e of all[key]) {
        const x = e.at[0], z = -e.at[1];
        m.compose(new T.Vector3(x,e.y,z),q.setFromAxisAngle(up,e.yaw),one);
        const make = lod => {
          if (!ids.has(key+':'+lod)) return -1;
          const id = batch.addInstance(ids.get(key+':'+lod));
          batch.setMatrixAt(id,m);
          batch.setVisibleAt(id,false);
          return id;
        };
        spots.push({x,y:e.y,z,low:make('low'),near:closeup.has(key) ? make('near') : -1});
      }
      parts[key] = {spots};
    }
  }

  async function build() {
    loading = true;
    const names = ['xmas_fir_low',...Object.values(pieces).map(n => n+'_low')];
    const laptop = !phone;
    if (laptop) names.push('xmas_fir',...Object.values(pieces));
    const models = Object.fromEntries(await Promise.all(names.map(async n => [n,await load(n)])));
    if (!models.xmas_fir_low) { loading = false; return; }
    const x = fir.center[0], z = -fir.center[1];
    tree = new T.Group();
    tree.position.set(x,height(x,z) ?? .8,z);
    for (const n of ['xmas_fir','xmas_fir_low']) if (models[n]) { remember(models[n]); fuse(models[n]); tree.add(models[n]); }
    tree.userData.near = models.xmas_fir ?? null;
    tree.userData.low = models.xmas_fir_low;
    let info = null;
    models.xmas_fir_low.traverse(o => { if (o.userData.xmas_fir) info = o.userData.xmas_fir; });
    const spots = info?.lights ?? [], hook = info?.hook ?? fir.hook;
    // The compass on the crown glows with the lanterns, in the same sprites.
    const crown = info?.star ?? [0,fir.height-.5,0], pos = new Float32Array((spots.length+1)*3);
    [...spots,crown].forEach((p,i) => pos.set(p,i*3));
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(pos,3));
    const dot = soft();
    glints = new T.Points(geo,new T.PointsMaterial({map:dot,color:0xffa840,size:2.6,transparent:true,opacity:0,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,sizeAttenuation:true}));
    // The ground in the lantern light: one warm ring under the tree, on the phone too.
    pool = new T.Mesh(new T.CircleGeometry(4.6,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:dot,color:0xffa850,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
    pool.position.y = .06;
    pool.renderOrder = 2;
    tree.add(pool);
    glints.frustumCulled = false;
    // The pieces are placed from the camera that draws them, about ten times a second.
    glints.onBeforeRender = (renderer, from, cam) => {
      if (!cam.isPerspectiveCamera) return;
      // Up close the halos shrink and almost vanish so the ribbons and ornaments stay readable.
      const s = Math.min(1,Math.max(0,(cam.position.distanceTo(tree.position)-15)/15));
      fade = .1+.9*s*s*(3-2*s);
      glints.material.size = 1.2+1.4*s;
      glints.material.opacity = halo*fade;
      const now = performance.now();
      if (now-last < 100) return;
      last = now;
      refresh(cam,view);
    };
    tree.add(glints);
    if (lantern) {
      hooked = new T.Mesh(lantern.geometry,lantern.material.clone());
      hooked.material.emissive = hooked.material.emissive?.clone() ?? new T.Color(0xffb35a);
      hooked.position.set(hook[0],hook[1]-.25,hook[2]);
      hooked.visible = false;
      tree.add(hooked);
    }
    root.add(tree);
    const jobs = new Map();
    for (const key of Object.keys(pieces)) {
      for (const [lod,name] of [['near',pieces[key]],['low',pieces[key]+'_low']]) {
        if (!models[name]) continue;
        const [part] = meshes(models[name]);
        if (part && (lod === 'low' || closeup.has(key))) jobs.set(key+':'+lod,part);
      }
    }
    decor(jobs);
    built = true;
    loading = false;
  }

  const centre = new T.Vector3(), frustum = new T.Frustum(), screen = new T.Matrix4(), mix = new T.Matrix4(), sphere = new T.Sphere();
  let last = 0, view = 'phone', rung = -9, fade = 1, halo = 0;
  function refresh(camera, level) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(screen.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const r = range[level === 'laptop' ? 'laptop' : 'phone'], c = camera.position;
    for (const [key,{spots}] of Object.entries(parts)) {
      const limit = Math.min(spots.length,caps[key][level === 'laptop' ? 'laptop' : 'phone']);
      let shown = 0;
      spots.forEach((s,i) => {
        const d = Math.hypot(s.x-c.x,s.z-c.z), seen = i < limit && d <= r.drop && frustum.intersectsSphere(sphere.set(centre.set(s.x,s.y+1,s.z),4));
        const fine = seen && level === 'laptop' && d < r.near && s.near >= 0;
        if (!batch) return;
        if (s.near >= 0) batch.setVisibleAt(s.near,fine);
        if (s.low >= 0) batch.setVisibleAt(s.low,seen && !fine);
        if (seen) shown++;
      });
      parts[key].shown = shown;
    }
  }

  function update({player, camera, hours, level, dt, time}) {
    const on = open();
    root.visible = on && built;
    if (!on || !built) light.intensity = 0;
    if (!on) return;
    phone = level !== 'laptop';
    if (!built) { if (!loading) build(); return; }
    const night = lit(hours);
    for (const m of glow) m.emissiveIntensity = m.userData.glass ? (night ? 1.5 : .05) : (base.get(m) ?? 1)*(night ? 2.1 : .2);
    for (const m of lift) m.emissiveIntensity = night ? (/Needles/.test(m.name) ? .3 : .22) : 0;
    if (shared) shared.emissiveIntensity = night ? .3 : 0;
    const k = Math.min(1,dt*3), pulse = 1+.08*Math.sin(time*2.3);
    halo += ((night ? .9*pulse : 0)-halo)*k;
    glints.material.opacity = halo*fade;
    pool.material.opacity += ((night ? .45 : 0)-pool.material.opacity)*k;
    light.intensity = night && !phone ? 10 : 0;
    const near = Boolean(tree.userData.near) && !phone && Math.hypot(tree.position.x-player.x,tree.position.z-player.z) < 60;
    if (tree.userData.near) tree.userData.near.visible = near;
    tree.userData.low.visible = !near;
    if (hooked) {
      const mark = hung(), tint = tints[mark];
      hooked.visible = Boolean(tint);
      if (tint) {
        hooked.material.emissive.setHex(tint);
        hooked.material.emissiveIntensity = night ? 1.6+.2*Math.sin(time*2.1) : .35;
        hooked.rotation.y = Math.sin(time*.9)*.25;
      }
    }
    view = level;
  }

  // Gusts come and go on two slow waves; in each one the bells touch once. `play(gain, pitch)` makes the sound, quieter with distance (silent beyond 40 m).
  function chime(player, time, play) {
    if (!open() || !built) return;
    const gust = Math.sin(time*.43)+Math.sin(time*1.07+1.3);
    if (gust < 1.45 || time-rung < 6) return;
    const away = Math.hypot(player.x-tree.position.x,player.z-tree.position.z);
    if (away >= 40) return;
    rung = time;
    play(Math.pow(1-away/40,1.5),.94+.12*((time*7)%1));
  }

  const live = key => all[key].slice(0,caps[key][phone ? 'phone' : 'laptop']);
  return {
    group:root,
    update,
    chime,
    get built() { return built; },
    get phone() { return phone; },
    get hooked() { return hooked?.visible ?? false; },
    get glints() { return glints; },
    get light() { return light; },
    get tree() { return tree; },
    planned:live,
    shown:() => Object.fromEntries(Object.keys(parts).map(k => [k,parts[k].shown ?? 0])),
    // Whether a point of the map is on the fir or on a snowman or a pile of gifts.
    solid(x, y) {
      if (!open()) return false;
      if (Math.hypot(x-fir.center[0],y-fir.center[1]) < fir.solid) return true;
      return ['snowman','gifts'].some(k => live(k).some(e => Math.hypot(x-e.at[0],y-e.at[1]) < foot[k]));
    },
    dispose() { scene.remove(root,light); }
  };
}
