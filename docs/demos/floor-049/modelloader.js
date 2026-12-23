// Optional .glb models with graceful fallback. Same stack as floor-001 (GLTFLoader + meshopt_decoder, three@0.170 via
// the importmap). Repo ships NO models for this floor: every call below then resolves to the caller's procedural fallback.
//
//   import {loadModel} from './modelloader.js';
//   const obj = await loadModel(THREE, 'lamp_stall.glb', () => buildLampStallProcedural(), {height: 3.2});
//
// A model is used only if models/manifest.json lists it in {"enabled": ["lamp_stall.glb", ...]} (same gate as
// floor-001), so a missing file never costs a 404 per model. loadModel never rejects and never throws.
const BASE = new URL('./models/', import.meta.url);
let loader = null, manifest = null;
const cache = new Map();

const getLoader = async () => loader ||= (async () => {
  const [{GLTFLoader}, {MeshoptDecoder}] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
})();

const getManifest = () => manifest ||= fetch(new URL('manifest.json', BASE), {cache: 'no-store'})
  .then(r => r.ok ? r.json() : {}).then(d => new Set(Array.isArray(d.enabled) ? d.enabled : [])).catch(() => new Set());

// Resolves to a fresh Object3D clone of the model (scaled so its bounding box is `height` tall, centred on x/z, feet at
// y=0), or to fallback() when the model is not enabled / missing / fails to load / fallback is all there is.
export async function loadModel(THREE, name, fallback, {height} = {}) {
  try {
    if (!(await getManifest()).has(name)) return fallback();
    if (!cache.has(name)) cache.set(name, getLoader().then(l => l.loadAsync(new URL(name, BASE).href)).then(g => g.scene));
    const root = (await cache.get(name)).clone(true);
    const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    if (!(size.y > 0)) return fallback();
    if (height) root.scale.setScalar(height / size.y);
    const wrap = new THREE.Group(); wrap.add(root);
    const b2 = new THREE.Box3().setFromObject(wrap), c2 = b2.getCenter(new THREE.Vector3());
    root.position.set(-c2.x, -b2.min.y, -c2.z);
    return wrap;
  } catch (e) {
    cache.delete(name); console.warn('model fallback:', name, e && e.message || e);
    try { return fallback(); } catch { return null; }
  }
}
