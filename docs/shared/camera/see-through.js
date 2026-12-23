// Things between the camera and the hero dissolve into a fine screen pattern. Pixels are discarded, not blended:
// no extra pass, no sorting, no per-frame allocation. Shadow materials are separate and stay whole.
// No three.js import: the uniform is a plain {x,y,z} (three reads .x/.y/.z) and markThin takes BufferAttribute.

export const DEFAULTS = {
  heroLift: 1,      // aim at chest height above the feet
  nearGone: 1,      // fully gone within this many metres of the camera
  nearWhole: 1.7,   // whole from here on
  tubeBase: 0.3,    // free tube radius at the camera
  tubeGrow: 0.45,   // extra radius at the hero
  tubeSoft: 0.25,   // tube edge softness (fraction of radius)
  squashY: 0.6,     // tube is taller than wide
  alongEnd: 0.93,   // stop the tube just before the hero
  fadeIn: 0.15,     // seconds to turn the effect on
  fadeOut: 0.35,    // seconds to turn it off
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// How much of a point stays visible (0 gone, 1 whole). Same formula as the shader, for tests and CPU-side checks.
export function keptAt(camera, hero, point, o = DEFAULTS, strength = 1) {
  const wx = hero.x - camera.x, wy = hero.y - camera.y, wz = hero.z - camera.z;
  const ox = point.x - camera.x, oy = point.y - camera.y, oz = point.z - camera.z;
  const along = (ox * wx + oy * wy + oz * wz) / (wx * wx + wy * wy + wz * wz || 1);
  const bx = ox - wx * along, by = (oy - wy * along) * o.squashY, bz = oz - wz * along;
  let kept = smooth(o.nearGone, o.nearWhole, Math.hypot(ox, oy, oz));
  if (along > 0 && along < o.alongEnd) {
    const tube = o.tubeBase + o.tubeGrow * along;
    kept = Math.min(kept, smooth(tube * (1 - o.tubeSoft), tube * (1 + o.tubeSoft), Math.hypot(bx, by, bz)));
  }
  return 1 - (1 - kept) * strength;
}

// Ease the effect strength toward on (1) or off (0). Pure, frame-rate independent.
export function easeStrength(current, on, dt, o = DEFAULTS) {
  const span = on ? o.fadeIn : o.fadeOut;
  const step = span > 0 ? dt / span : 1;
  return on ? Math.min(1, current + step) : Math.max(0, current - step);
}

const glsl = n => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export function createSeeThrough(options = {}) {
  const o = { ...DEFAULTS, ...options };
  const sightHero = { value: { x: 0, y: -1000, z: 0 } }, sightStrength = { value: 1 };
  const place = `
  #include <fog_vertex>
  vec4 sightAt = vec4(transformed,1.);
  #ifdef USE_BATCHING
    sightAt = batchingMatrix*sightAt;
  #endif
  #ifdef USE_INSTANCING
    sightAt = instanceMatrix*sightAt;
  #endif
  vSight = (modelMatrix*sightAt).xyz;`;
  const dissolve = `
  #include <clipping_planes_fragment>
  if (vThin > .5 && sightStrength > 0.) {
    vec3 way = sightHero-cameraPosition, off = vSight-cameraPosition;
    float along = dot(off,way)/max(dot(way,way),1e-6);
    vec3 beside = off-way*along;
    beside.y *= ${glsl(o.squashY)};
    float tube = ${glsl(o.tubeBase)}+${glsl(o.tubeGrow)}*along;
    float kept = smoothstep(${glsl(o.nearGone)},${glsl(o.nearWhole)},length(off));
    if (along > 0. && along < ${glsl(o.alongEnd)}) kept = min(kept,smoothstep(tube*${glsl(1 - o.tubeSoft)},tube*${glsl(1 + o.tubeSoft)},length(beside)));
    kept = 1.-(1.-kept)*sightStrength;
    // Threshold spans [.004,1): fully kept pixels never drop, fully gone ones always do.
    if (kept < fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*.996+.004) discard;
  }`;
  const tag = `see-through ${JSON.stringify(o)}`;

  // Opt in one material. With marked=true only vertices whose `thin` attribute is 1 dissolve.
  function patch(material, marked = false) {
    const before = material.onBeforeCompile, key = material.customProgramCacheKey;
    material.onBeforeCompile = (shader, renderer) => {
      if (before) before.call(material, shader, renderer);
      shader.uniforms.sightHero = sightHero;
      shader.uniforms.sightStrength = sightStrength;
      shader.vertexShader = `${marked ? 'attribute float thin;\n' : ''}varying vec3 vSight; varying float vThin;\n`
        + shader.vertexShader.replace('#include <fog_vertex>', `${place}\nvThin = ${marked ? 'thin' : '1.'};`);
      shader.fragmentShader = 'uniform vec3 sightHero; uniform float sightStrength; varying vec3 vSight; varying float vThin;\n'
        + shader.fragmentShader.replace('#include <clipping_planes_fragment>', dissolve);
    };
    material.customProgramCacheKey = () => `${tag} ${marked} ${key ? key.call(material) : ''}`;
    material.needsUpdate = true;
    return material;
  }

  // Each frame: hero feet position; `on` false (cutscene, menu) fades the effect out.
  function update(hero, dt = 0, on = true) {
    sightHero.value.x = hero.x; sightHero.value.y = hero.y + o.heroLift; sightHero.value.z = hero.z;
    sightStrength.value = easeStrength(sightStrength.value, on, dt, o);
  }

  return { patch, update, options: o, uniforms: { sightHero, sightStrength },
    kept: (camera, point) => keptAt(camera, sightHero.value, point, o, sightStrength.value) };
}

// For merged or batched meshes: mark a whole geometry thin (1) or solid (0) so `patch(material, true)` can share one material.
export function markThin(geometry, thin, BufferAttribute) {
  const n = geometry.attributes.position.count;
  geometry.setAttribute('thin', new BufferAttribute(new Uint8Array(n).fill(thin ? 1 : 0), 1));
}
