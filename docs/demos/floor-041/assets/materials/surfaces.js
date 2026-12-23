import {loadLimewash} from './building.js'
import {enabled,loadWorkshop} from './workshop.js'
import * as T from '../../three.module.min.js'

// One atlas and shader for both instanced town geometry and individual exhibits.
// UVs use the long axis of each board. Leave a gutter inside each quadrant.
export function surfaceAtlas() {
  let loaded
  const ready = new Promise(resolve => { loaded = resolve })
  const map = new T.TextureLoader().load(new URL('./coast.webp', import.meta.url).href, loaded, undefined, () => loaded(null))
  map.flipY = false
  map.anisotropy = 4
  const workshop=Promise.all([loadWorkshop(),loadLimewash()])
  function apply(sh, colour) {
    sh.uniforms.coastSurface = { value: map }
    sh.uniforms.surfaceEnabled = enabled
    sh.uniforms.baseTint = { value: colour }
    sh.vertexShader = `
      varying vec2 surfaceUV;
      varying vec3 finish;
      uniform vec3 baseTint;
    ` + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING_COLOR
        vec3 tint = instanceColor;
        mat3 shape = mat3(instanceMatrix);
      #else
        vec3 tint = baseTint;
        mat3 shape = mat3(modelMatrix);
      #endif
      // The town palette stores linear colours. Distinguish hemp from pale stone.
      bool hemp = distance(tint,vec3(.680,.413,.162)) < .01;
      bool iron = tint.b > tint.r*1.35 && tint.b < .46;
      bool brass = distance(tint,vec3(.658,.309,.058)) < .01 ||
                   distance(tint,vec3(.624,.279,.041)) < .01 ||
                   distance(tint,vec3(.905,.485,.098)) < .01;
      bool brace = distance(tint,vec3(.807,.552,.242)) < .01;
      bool fruit = tint.r > .72 && tint.b < .045 && !brass;
      bool wood = brace || (!fruit && tint.r > tint.g*1.65 && tint.g > tint.b*1.6 && tint.b < .34);
      bool lime = tint.r > .48 && tint.g > .32 && tint.b > .16;
      vec2 tile = hemp ? vec2(0.,1.) : iron || brass ? vec2(1.,0.) :
        wood ? vec2(0.) : vec2(1.);
      vec3 size = vec3(length(shape[0]),length(shape[1]),length(shape[2]));
      vec2 span = abs(normal.x)>.98 ? size.zy : abs(normal.y)>.98 ? size.xz : size.xy;
      vec2 v = uv;
      if (span.y>span.x && wood && !hemp) { v=v.yx; span=span.yx; }
      vec2 repeatUV = max(span / (hemp ? .27 : iron ? .5 : fruit ? .1 : 1.25), vec2(.15));
      vec2 offset = fract(vec2(2.53,4.21)*dot(size,vec3(3.,7.,11.)));
      // Anchor each board's grain to its own placement, even on the turntable.
      #ifdef USE_INSTANCING
        vec3 anchor = instanceMatrix[3].xyz;
      #else
        vec3 anchor = modelMatrix[3].xyz;
      #endif
      if (wood || lime) offset += fract(vec2(dot(anchor,vec3(.31,2.19,.87)),dot(anchor,vec3(.79,1.47,.36))));
      surfaceUV = v * repeatUV + offset;
      finish = vec3(tile, hemp ? .95 : iron || brass ? .68 : wood ? .93 : lime ? .72 : .22);
    `)
    sh.fragmentShader = `
      uniform sampler2D coastSurface;
      uniform float surfaceEnabled;
      varying vec2 surfaceUV;
      varying vec3 finish;
    ` + sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 folded = 1.-abs(mod(surfaceUV,2.)-1.);
      vec2 sampleUV = .5*finish.xy+.008+.484*folded;
      vec3 detail = texture2D(coastSurface,sampleUV).rgb;
      float value = dot(detail,vec3(.27,.59,.14));
      float average = mix(mix(.71,.62,finish.x),mix(.65,.79,finish.x),finish.y);
      float relief = (value-average)*finish.z*surfaceEnabled;
      // Keep older timber and lime grain. The workshop supplies metal scuffs.
      if(finish.x>.5 && finish.y<.5) relief*=.28;
      diffuseColor.rgb *= clamp(1.+relief*2.85,.29,1.44);
      diffuseColor.rgb *= 1.+(detail-vec3(value))*.34*finish.z*surfaceEnabled;
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 surfaceSlope = vec3(dFdx(relief),dFdy(relief),0.);
      normal = normalize(normal - .86*(surfaceSlope-normal*dot(normal,surfaceSlope)));
    `)
  }
  return { ready:Promise.all([ready,workshop]).then(([atlas])=>atlas), enabled, apply }
}
