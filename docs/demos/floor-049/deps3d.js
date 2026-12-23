// Builds the `deps` for createApp3D from render/primitives.js + render/terrain.js (signatures as delivered by the render
// builder). deps.terrain is the whole terrain.js module. If they fail to load, a stand-in keeps the shell running.
export async function loadDeps(THREE){
  const phase = {value: 0};   // shared `noon` uniform; app3d writes it every frame
  try {
    const P = await import('./render/primitives.js'), T = await import('./render/terrain.js');
    const noiseTex = P.makeNoiseTexture(THREE);
    return {phase, noiseTex, batcher: P.createBatcher(THREE), material: P.makeValleyMaterial(THREE, noiseTex, {noon: phase}), terrain: T};
  } catch (e) { console.warn('render/ unavailable, using stand-in', e); }
  return {phase, batcher: null, noiseTex: null, material: new THREE.MeshStandardMaterial({color: 0x6b6254, roughness: 1}), terrain: null};
}
