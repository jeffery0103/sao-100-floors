const timeUniform = {value:0};
const amplitude = {value:0};
// Shared with the plants of the duel island.
export const leaves = {leafTime:timeUniform,leafAmplitude:amplitude};

export function displacement(time, wind, phase) {
  return Math.min(16,Math.max(0,wind))*.013*Math.sin(time*1.7+phase);
}

export function update(time, wind) {
  timeUniform.value = time*1.7;
  amplitude.value = displacement(0,wind,Math.PI/2);
}

function sway(shader) {
  shader.uniforms.leafTime = timeUniform;
  shader.uniforms.leafAmplitude = amplitude;
  shader.vertexShader = 'uniform float leafTime, leafAmplitude;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>', `#include <begin_vertex>
    float phase = dot(position,vec3(.72,.41,.53));
    transformed.x += leafAmplitude*sin(leafTime+phase)*(.55+.45*uv.y);`);
}

export async function loadTree(scene,x,z,file='tree.glb') {
  let closed = false, depth;
  function hide(event) {
    if (event.persisted) return;
    closed = true;
    depth?.dispose();
    removeEventListener('pagehide',hide);
  }
  addEventListener('pagehide',hide);
  try {
    const T = await import('three');
    const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
    const {scene:tree} = await new GLTFLoader().loadAsync(new URL(`./${file}`,import.meta.url).href);
    await (await import('./texture-budget.js')).shrink(tree);
    tree.traverse(mesh => {
      if (!mesh.isMesh) return;
      const mat = mesh.material;
      if (closed) {
        mesh.geometry.dispose();
        mat.map?.dispose();
        mat.dispose();
        return;
      }
      mesh.castShadow = mesh.receiveShadow = true;
      if (mat.name !== 'Leaf sprays') return;
      mat.transparent = false;
      // The loader turns this off for blended materials, and the lake would then be drawn over the leaves.
      mat.depthWrite = true;
      mat.alphaTest = .45;
      mat.side = T.DoubleSide;
      depth = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:mat.map,alphaTest:.45,side:T.DoubleSide});
      mat.onBeforeCompile = depth.onBeforeCompile = sway;
      mesh.customDepthMaterial = depth;
    });
    if (!closed) {
      tree.position.set(x,.8,z);
      scene.add(tree);
    }
  } catch (error) {
    console.error(`樹木模型載入失敗 ${file}`,error);
  }
}
