// Shared anime character outline (inverted hull, constant screen-pixel width).
// three.js is injected: createOutline(THREE, opts). Works with skinned and morphed meshes: each hull is a
// non-recursive clone of its source mesh, so it shares geometry, skeleton and morph influences.
import { levelConfig, widthAt, approach, pickMeshes, clipStep } from './outline-core.js';

const VERTEX = `
  #include <project_vertex>
  {
    vec4 tip = projectionMatrix * vec4(mvPosition.xyz - normalize(transformedNormal), 1.);
    vec2 axis = (tip.xy * gl_Position.w - gl_Position.xy * tip.w) / outlineStep;
    gl_Position.xy += axis / max(length(axis), .00001) * outlineStep * gl_Position.w;
  }`;

function makeMaterial(T, color) {
  const uniforms = { outlineStep: { value: new T.Vector2(1e-3, 1e-3) }, outlineColor: { value: new T.Color(color) } };
  const material = new T.MeshNormalMaterial({ side: T.BackSide, transparent: true, depthWrite: false });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'uniform vec2 outlineStep;\n' + shader.vertexShader.replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = 'uniform vec3 outlineColor;\n' +
      shader.fragmentShader.replace(/}\s*$/, 'gl_FragColor = vec4(outlineColor, opacity); }');
  };
  material.customProgramCacheKey = () => 'shared-outline';
  return { material, uniforms };
}

export function createOutline(T, { level = 'desktop', ...overrides } = {}) {
  let cfg = levelConfig(level, overrides);
  const entries = new Map();
  const where = new T.Vector3();

  function build(entry) {
    for (const hull of entry.hulls) hull.removeFromParent();
    const meshes = [];
    entry.root.traverse(o => { if (o.isMesh) meshes.push(o); });
    entry.hulls = pickMeshes(meshes, cfg.maxMeshes).map(source => {
      const hull = source.clone(false);
      hull.material = entry.material;
      hull.morphTargetInfluences = source.morphTargetInfluences;
      hull.castShadow = hull.receiveShadow = hull.visible = false;
      hull.frustumCulled = source.frustumCulled;
      hull.matrixAutoUpdate = false;
      hull.matrix.identity();
      hull.userData.sharedOutline = true;
      source.add(hull);
      return hull;
    });
  }

  function remove(id) {
    const entry = entries.get(id);
    if (!entry) return;
    for (const hull of entry.hulls) hull.removeFromParent();
    entry.material.dispose();
    entries.delete(id);
  }

  return {
    // root: character Object3D; color: any THREE.Color input; width: pixels; on: start shown.
    add(id, root, { color = 0x1a1420, width = cfg.width, on = true } = {}) {
      remove(id);
      const { material, uniforms } = makeMaterial(T, color);
      const entry = { root, material, uniforms, width, on, alpha: on ? 1 : 0, hulls: [] };
      build(entry);
      entries.set(id, entry);
      return id;
    },
    remove,
    show(id, on = true) { const e = entries.get(id); if (e) e.on = on; },
    style(id, { color, width } = {}) {
      const e = entries.get(id);
      if (!e) return;
      if (color !== undefined) e.uniforms.outlineColor.value.set(color);
      if (width !== undefined) e.width = width;
    },
    // Rebuilds hulls when the device level changes (e.g. after S25 drops to its floor).
    setLevel(next, more = overrides) {
      cfg = levelConfig(next, more);
      for (const entry of entries.values()) build(entry);
    },
    // Call once per frame before rendering. viewW/viewH: drawing buffer size in CSS pixels.
    update(dt, camera, viewW, viewH) {
      for (const entry of entries.values()) {
        entry.alpha = approach(entry.alpha, entry.on, dt, cfg.rate);
        entry.root.getWorldPosition(where);
        const px = entry.alpha > 0 ? widthAt(where.distanceTo(camera.position), entry.width, cfg) : 0;
        entry.material.opacity = entry.alpha;
        entry.uniforms.outlineStep.value.set(...clipStep(px, viewW, viewH));
        for (const hull of entry.hulls) hull.visible = px > 0;
      }
    },
    // Hull meshes currently drawn: each one is one extra draw call.
    drawCalls() {
      let n = 0;
      for (const entry of entries.values()) for (const hull of entry.hulls) if (hull.visible) n++;
      return n;
    },
    dispose() { for (const id of [...entries.keys()]) remove(id); },
  };
}
