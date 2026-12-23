import { lampMap } from '../../lamplight.js'

// Leaves, stones and posts near a street lamp catch the same evening pool as the
// lawn below them. Each instance measures its height from its own foot.
export function catchLamps(material, dusk, gain = 1.3) {
  if (material.userData.lamps) return
  material.userData.lamps = true
  const compile = material.onBeforeCompile
  material.customProgramCacheKey = () => compile.toString() + 'lamps' + gain
  material.onBeforeCompile = shader => {
    compile(shader)
    Object.assign(shader.uniforms, {lampMap, lampDusk: dusk})
    shader.vertexShader = 'varying vec4 lampPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        lampPoint=vec4((instanceMatrix*vec4(position,1.)).xyz,instanceMatrix[3].y);
      #endif`)
    shader.fragmentShader = 'uniform sampler2D lampMap;uniform float lampDusk;varying vec4 lampPoint;\n' +
      shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if(lampDusk>0.){
        vec2 plan=(lampPoint.xz+vec2(240.,220.))/480.;
        float rise=max(0.,lampPoint.y-lampPoint.w-.6);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*texture2D(lampMap,plan).rgb*exp(-.23*rise)*${gain.toFixed(2)}*lampDusk;
      }`)
  }
}
