// Anime lighting for figures with one painted picture. The two tones follow the public MToon 1.0 formula:
//   shading = linearstep(-1 + toony, 1 - toony, dot(N, L) + shift);  colour = mix(shade, base, shading)
// The shade is made from the picture itself, darker and richer, so no second texture is needed.
// Usage: const look = createAnimeLook(THREE); look.apply(gltf.scene)
export const DEFAULTS = Object.freeze({toony: .90, shift: -.16, shade: [.80, .56, .64], depth: .24, even: .85, rim: .34, halo: .85, hairShade: [.84, .80, .95]})

const pars = `
uniform float animeToony, animeShift, animeDepth, animeEven, animeRim;
uniform vec3 animeShade;
void RE_Direct_Anime(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
  float facing = dot(geometryNormal, directLight.direction);
  float lit = clamp((facing + animeShift + 1. - animeToony) / (2. - 2. * animeToony), 0., 1.);
  vec3 base = material.diffuseColor, shade = base * pow(max(base, vec3(.02)), vec3(animeDepth)) * animeShade;
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(mix(shade, base, lit)) * 1.75;
  // A thin edge of light, only where the light comes from.
  float edge = smoothstep(.62, .80, 1. - max(dot(geometryNormal, geometryViewDir), 0.));
  reflectedLight.directDiffuse += directLight.color * base * edge * animeRim * smoothstep(-.1, .5, facing);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Anime
`
// Sky and ground light almost evenly from all sides, or the shade would show the form in a third tone.
const even = `
#if NUM_HEMI_LIGHTS > 0
  irradiance = mix(irradiance, ambientLightColor + .5 * (hemisphereLights[0].skyColor + hemisphereLights[0].groundColor), animeEven);
#endif
`
// Hair (materials named "Hair"): a ring of light at one height of the round head, broken up by the strands of the picture.
const halo = `
{
  vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
  float strand = dot(diffuseColor.rgb, vec3(.3, .59, .11));
  float ring = dot(normal, up) - .60 - .22 * (strand - .35) + .030 * sin(vMapUv.x * 40.) + .022 * sin(vMapUv.x * 97.);
  float band = smoothstep(.085, .062, abs(ring)) * smoothstep(.10, .45, dot(normal, normalize(vViewPosition)));
  outgoingLight = mix(outgoingLight, outgoingLight * 1.10 + vec3(.34, .30, .29), band * animeHalo);
}
`
export function createAnimeLook(THREE, settings = {}) {
  const o = {...DEFAULTS, ...settings}
  const uniforms = {animeToony: {value: o.toony}, animeShift: {value: o.shift}, animeDepth: {value: o.depth}, animeEven: {value: o.even},
    animeRim: {value: o.rim}, animeShade: {value: new THREE.Vector3(...o.shade)}, animeHalo: {value: o.halo}}
  const made = new Map(), hairShade = {value: new THREE.Vector3(...o.hairShade)}
  function material(source) {
    if (made.has(source)) return made.get(source)
    // Eyes keep their painted light, so a look never sinks into the shade.
    if (/^Eyes/.test(source.name)) {
      const eyes = new THREE.MeshBasicMaterial({map: source.map, side: source.side, alphaTest: source.alphaTest || .45})
      eyes.name = source.name
      made.set(source, eyes)
      return eyes
    }
    const hair = /^Hair/.test(source.name)
    const m = new THREE.MeshLambertMaterial({map: source.map, color: source.color, side: source.side, alphaTest: source.alphaTest, transparent: source.transparent, opacity: source.opacity})
    m.name = source.name
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms, hair ? {animeShade: hairShade} : {})
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + pars)
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + even)
      if (hair) shader.fragmentShader = shader.fragmentShader.replace('uniform vec3 diffuse;', 'uniform vec3 diffuse;\nuniform float animeHalo;').replace('#include <opaque_fragment>', halo + '#include <opaque_fragment>')
    }
    m.customProgramCacheKey = () => hair ? 'anime-hair-2' : 'anime-look-2'
    made.set(source, m)
    return m
  }
  return {
    uniforms,
    apply(root) {
      root.traverse(n => {
        if (n.isMesh) n.material = Array.isArray(n.material) ? n.material.map(material) : material(n.material)
      })
      return root
    },
    dispose() { for (const m of made.values()) m.dispose(); made.clear() },
  }
}
