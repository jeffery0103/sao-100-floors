import { TextureLoader } from '../../three.module.min.js'

// Shared by the gallery and the batched coast. Treat the scan as linear
// modulation data, preserving the original palette and all painted graphics.
export const enabled = {value:1}
const ready = {value:0}, naturalReady = {value:0}
const workshopMap={value:null}, naturalMap={value:null}
async function readMap(name,uniform,loaded){
  const map=await new TextureLoader().loadAsync(new URL(name,import.meta.url).href)
  map.flipY=false
  map.anisotropy=1
  uniform.value=map
  loaded.value=1
  return map
}
let scan
export function loadWorkshop() {
  // Each scan is optional, so one that fails leaves the other in use.
  return scan ??= Promise.all([readMap('./workshop.webp',workshopMap,ready),readMap('./natural.webp',naturalMap,naturalReady)]
    .map(map=>map.catch(()=>null)))
}

export function workshop(sh, coordinates, treatment, phong=false) {
  loadWorkshop()
  sh.uniforms.workshopMap=workshopMap
  sh.uniforms.naturalMap=naturalMap
  sh.uniforms.workshopReady=ready
  sh.uniforms.naturalReady=naturalReady
  sh.uniforms.workshopEnabled=enabled
  sh.vertexShader='varying vec3 craft;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    { ${coordinates} }
  `)
  const chunk=phong ? '#include <lights_phong_fragment>' : '#include <lights_physical_fragment>'
  sh.fragmentShader=`
    varying vec3 craft;
    uniform sampler2D workshopMap, naturalMap;
    uniform float workshopReady, naturalReady, workshopEnabled;
    // Mirror inside the selected quadrant. Explicit gradients keep the
    // mip level stable at folds and at angular wraparound.
    float sampleCraft(vec2 coord, float tile){
      if((tile<4.?workshopReady:naturalReady)<.5) return 0.;
      vec2 cell=vec2(mod(tile,2.),mod(floor(tile*.5),2.));
      vec2 folded=1.-abs(mod(coord,2.)-1.);
      vec2 st=cell*.5+.012+.476*folded;
      vec2 dx=dFdx(st)*1.3,dy=dFdy(st)*1.3;
      float footprint=max(length(dx),length(dy));
      if(footprint>=.09) return 0.;
      vec3 texel=tile<4.?textureGrad(workshopMap,st,dx,dy).rgb:textureGrad(naturalMap,st,dx,dy).rgb;
      float mean=tile<.5?.212:tile<1.5?.606:tile<2.5?.40:tile<3.5?.735:
                 tile<4.5?.35:tile<5.5?.80:tile<6.5?.59:.41;
      float value=dot(texel,vec3(.25,.60,.15))-mean;
      return clamp(value*(tile<4.?2.75:1.8),-.58,.58)*(1.-smoothstep(.025,.09,footprint));
    }
  `+sh.fragmentShader.replace(chunk,`
    {
      float strength=workshopEnabled*max(workshopReady,naturalReady);
      float bump=0.;
      ${treatment}
      // Perturb in the actual surface plane, including meshes without UVs.
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 a=cross(dy,normal),b=cross(normal,dx);
      float det=dot(dx,a);
      vec3 slope=(a*dFdx(bump)+b*dFdy(bump))*sign(det)/max(abs(det),1e-12);
      normal=normalize(normal-strength*slope/max(1.,length(slope)*2.8));
    }
    ${chunk}
  `)
}

// Codes shared by the full and reduced profiles. Zero retains the town
// palette. 1 iron, 2 brass, 3 rolled shade, 4 lit glass, 5 glaze, 6 peel,
// 7 crust, 8 canvas, 9 bottle, 10 foliage, 11 oak, 12 limestone.
export function propFinish(sh, kind=0, color) {
  sh.uniforms.diffuseTint={value:color}
  sh.uniforms.craftKind={value:kind}
  sh.vertexShader='uniform float craftKind;uniform vec3 diffuseTint;\n'+sh.vertexShader
  workshop(sh,`
    #ifdef USE_INSTANCING_COLOR
      vec3 paint=instanceColor;
      mat3 basis=mat3(instanceMatrix);
    #else
      vec3 paint=diffuseTint;
      mat3 basis=mat3(modelMatrix);
    #endif
    float k=craftKind;
    if(k==0.){
      if(distance(paint,vec3(.296,.084,.030))<.011 || distance(paint,vec3(.497,.191,.065))<.006 ||
         distance(paint,vec3(.100,.034,.015))<.005) k=11.;
      if(distance(paint,vec3(.694,.429,.223))<.008) k=12.;
      if(distance(paint,vec3(.745,.386,.076))<.007) k=2.;
      if(distance(paint,vec3(.776,.407,.117))<.006) k=7.;
      if(distance(paint,vec3(.578,.016,.053))<.008) k=5.;
      if(distance(paint,vec3(.0176,.0467,.0865))<.005 || distance(paint,vec3(.009,.048,.089))<.005) k=1.;
      if(distance(paint,vec3(.905,.485,.098))<.01 || distance(paint,vec3(.624,.279,.041))<.01 ||
         distance(paint,vec3(.658,.309,.058))<.01 || distance(paint,vec3(.871,.479,.098))<.01) k=2.;
      if(distance(paint,vec3(.610,.178,.025))<.005 || distance(paint,vec3(.776,.305,.044))<.006) k=7.;
    }
    vec3 size=vec3(length(basis[0]),length(basis[1]),length(basis[2]));
    vec3 point=position*size;
    vec2 plane=point.xy+point.z*vec2(.71,.37);
    vec2 st=plane*3.;
    if(k==1. || k==2.) st=uv*max(vec2(.32),size.xy*vec2(4.,2.));
    if(k==2.) st.y*=.52;
    if(k==3.) st=uv*vec2(2.,.56);
    if(k==4.) st=uv;
    if(k==5.) st=uv*vec2(2.,1.);
    if(k==6.) st=plane*5.;
    if(k==7.) st=uv*vec2(3.,1.4);
    if(k==8.) st=point.xz*2.4;
    if(k==11. || k==12.){
      vec2 span=abs(normal.x)>.98?size.zy:abs(normal.y)>.98?size.xz:size.xy;
      st=uv*max(span,vec2(.18));
      if(k==11. && span.y>span.x) st=st.yx;
    }
    if(k==9.) st=uv*vec2(2.,1.);
    craft=vec3(st,k);
  `,`
    // A constant vertex ID can interpolate to 2.9999998 on curved faces.
    float k=floor(craft.z+.5);
    // A leaf is one sheet. Its back keeps the upward light of the clump.
    if(k==10.) normal*=faceDirection;
    float tile=k==7.?6.:k==11.?4.:k==12.?5.:k==2.?1.:k==8.?3.:(k==4. || k==5. || k==9.)?2.:0.;
    float grain=sampleCraft(craft.xy,tile);
    float facing=abs(dot(normal,normalize(vViewPosition)));
    float r=roughnessFactor, m=metalnessFactor, tone=1.;
    if(k==1. || k==3.){
      float lip=k==3.?1.-smoothstep(.012,.045,abs(craft.y-.187)):0.;
      float exposed=lip*smoothstep(-.16,.32,grain);
      tone=1.+grain*1.18+exposed*.84;
      m=.08+.82*exposed;
      r=.397-.43*grain-.12*exposed;
      bump=grain*.00068;
    } else if(k==2.){
      r=.34-.32*grain;
      m=.93;
      tone=1.+.78*grain;
      bump=.00015*grain;
    } else if(k==4. || k==9.){
      float depth=smoothstep(.05,.32,min(craft.y,1.-craft.y))*smoothstep(.04,.64,facing);
      tone=(.29+.67*depth)*(1.+.18*grain);
      totalEmissiveRadiance*=mix(1.,tone,strength);
      r=.16+.12*grain;
      m=0.;
      bump=.00015*grain;
    } else if(k==5.){
      tone=1.+.44*grain;
      r=.25+.16*grain;
      m=0.;
      bump=.00022*grain;
    } else if(k==6. || k==7. || k==10.){
      tone=1.+(k==7.?.94:.46)*grain;
      r=(k==7.?.78:k==10.?.73:.42)+.21*grain;
      m=0.;
      bump=grain*(k==7.?.0006:.00021);
    } else if(k==11. || k==12.){
      tone=1.+grain*(k==11.?.38:.5);
      r=(k==11.?.61:.81)-grain*.24;
      m=0.;
      bump=grain*.0008;
    } else if(k==8.){
      r=.85;
      m=0.;
      tone=1.+.55*grain;
      bump=grain*.00052;
    }
    diffuseColor.rgb*=mix(1.,tone,strength);
    roughnessFactor=mix(roughnessFactor,clamp(r,.12,.98),strength);
    metalnessFactor=mix(metalnessFactor,m,strength);
  `)
}
