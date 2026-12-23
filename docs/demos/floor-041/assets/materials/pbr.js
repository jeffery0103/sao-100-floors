import * as T from '../../three.module.min.js'

// Packed linear data. Keep the base material flat until the map arrives.
export function attachFinish(material, url, finish = '') {
  const ready = {value:0}
  const map = new T.TextureLoader().load(url,()=>{ready.value=1})
  map.wrapS = material.map.wrapS
  map.wrapT = material.map.wrapT
  map.repeat.copy(material.map.repeat)
  map.anisotropy = 4
  material.normalMap = map
  const compile = material.onBeforeCompile
  material.onBeforeCompile = function(sh) {
    compile.call(this,sh)
    sh.uniforms.finishReady = ready
    sh.fragmentShader = 'uniform float finishReady;\n'+sh.fragmentShader.replace(
      '#include <roughnessmap_fragment>', `
      vec3 packedFinish=mix(vec3(.5,.5,.8),texture2D(normalMap,vNormalMapUv).rgb,finishReady);
      float roughnessFactor=packedFinish.b;
      float surfaceDepth=1.;
      ${finish}
    `).replace('#include <normal_fragment_maps>', `
      vec2 tilt=(packedFinish.rg*2.-1.)*normalScale*surfaceDepth;
      normal=normalize(tbn*vec3(tilt,sqrt(max(.001,1.-dot(tilt,tilt)))));
    `)
  }
}

// View ray against a recessed room, expressed in pane coordinates.
// Only the blue glass receives the interior, leaving mullions and arches intact.
const room = `
  vec3 windowRoom(vec2 uv,vec3 view){
    vec2 glass=(uv-vec2(.15,.05))/vec2(.70,.81);
    vec2 ray=-view.xy/max(view.z,.06)*vec2(1.,.68);
    vec2 edge=mix(vec2(0.),vec2(1.),step(vec2(0.),ray));
    vec2 depth=abs(edge-glass)/max(abs(ray),vec2(.001));
    float hit=min(.82,min(depth.x,depth.y));
    vec2 wall=glass+ray*hit;
    float back=smoothstep(.79,.82,hit);
    vec3 lining=mix(vec3(.04,.058,.074),vec3(.17,.114,.076),back);
    float curtain=smoothstep(.28,.42,abs(wall.x-.5));
    lining=mix(lining,vec3(.32,.225,.151)*(.75+.25*cos(wall.x*85.)),curtain*back);
    return lining*(.54+.46*wall.y)*(.38+.62*smoothstep(.02,.29,hit));
  }
`

export function facadeFinish(sh) {
  sh.fragmentShader = room+`
    varying vec3 site;
    uniform sampler2D weatherMap;
    uniform float evening;
  `+sh.fragmentShader.replace('#include <metalnessmap_fragment>', `
    vec2 cell=vec2(vMapUv.x,1.-vMapUv.y)*4.;
    float tileId=floor(cell.x)+4.*floor(cell.y);
    vec2 local=fract(vMapUv*4.);
    bool clay=tileId==3.;
    bool copper=tileId==14. && vColor.g>vColor.r*1.6 && vColor.b>vColor.r*1.6;
    // The painted curtain stripes are almost neutral. Classify the whole
    // inner opening, excluding warm mullions and the arched stone surround.
    bool opening=abs(local.x-.5)<.344 && local.y>.055 && local.y<.852;
    bool pane=tileId>=4. && tileId<8. && opening && diffuseColor.b>diffuseColor.r*.91;
    float metalnessFactor=copper ? .64 : 0.;
    vec2 wallUV=vec2(site.x+.68*site.z,site.y+.34*site.z-.17*site.x);
    vec3 patchNoise=texture2D(weatherMap,wallUV*.061).rgb-.5;
    vec3 grit=texture2D(weatherMap,wallUV*.64).rgb-.5;
    float streak=texture2D(weatherMap,wallUV*vec2(.28,.031)).r-.5;
    float worn=smoothstep(-.12,.19,patchNoise.r+grit.g*.55+streak*.52);
    // Local height follows the foot of each house, including on the hillside.
    float foot=tileId==0. ? 1.-smoothstep(.01,.16,local.y) : 0.;
    float dust=foot*(.4+.6*worn)+.24*worn*float(clay);
    diffuseColor.rgb*=clamp(1.+.36*grit.b+.46*patchNoise.g+.23*streak,.76,1.23);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.61,.56,.47),dust);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.91,.84,.75),worn*.61);
    float chroma=clay ? .18 : copper ? .13 : .065;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.213,.715,.072))),chroma*(1.-evening));
    roughnessFactor=clamp(roughnessFactor+.12*patchNoise.g+.14*dust,.46,.98);
    if(copper) roughnessFactor=.28+.25*worn;
    if(pane){
      surfaceDepth=0.;
      roughnessFactor=.105;
    }
  `).replace('#include <lights_physical_fragment>', `
    if(pane){
      vec3 roomLight=windowRoom(local,normalize(vViewPosition)*tbn);
      diffuseColor.rgb=roomLight*.36;
      totalEmissiveRadiance+=roomLight*.13;
    }
    #include <lights_physical_fragment>
  `).replace('#include <aomap_fragment>', `
    #include <aomap_fragment>
    // Glass sees the open skyline above the street-level probe.
    if(pane) reflectedLight.indirectSpecular*=2.6;
  `)
}
