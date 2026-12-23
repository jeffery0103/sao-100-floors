import {lampMap} from './lamplight.js'
import {shadowCascades} from './shadows.js'
import {moon, nightfall, nightSky} from './night.js'
import {daySky} from './sun.js'
import * as T from './three.module.min.js'

// Keep the quay bake's azimuth. Share the elevation across the sky and moving shadows.
// Runtime daylight controls leave the stored indirect lighting unchanged.
export const daylight = {
  offset: new T.Vector3(-29, 24, 28), sun: 0xffe3c3, direct: 4.40,
  sky: 0xb6cbe1, ground: 0xe1b995, fill: 0.26, fog: 0x899bad, haze: 0.0027,
}
export const defaults = Object.freeze({
  span: 0, direct: daylight.direct, fill: daylight.fill, haze: 1.05, saturation: 1.05, contrast: 1,
  exposure: 1.18, contact: 1.05, clouds: .38,
})
const duskOffset = new T.Vector3(-43, 12, 21)
export function fogDensity(map, dusk) {
  // Daytime extinction is integrated once in the depth composite.
  if (!dusk) return 0
  return map ? 0.00062 : 0.0037
}

// Static harbour capture. Three prefilters it once for roughness-dependent IBL.
export function loadEnvironment(scene) {
  scene.environmentIntensity = .25
  new T.TextureLoader().load('./assets/materials/harbour-probe.webp', texture=>{
    texture.mapping = T.EquirectangularReflectionMapping
    texture.colorSpace = T.SRGBColorSpace
    scene.environment = texture
  })
}

// Coarse district probes complement the directional quay probes. All tiles
// are linear data. Keep the effect neutral while loading or if the file fails.
export function createCityLight() {
  const ready = {value:0}, bounce = {value:1}
  const atlas = new T.TextureLoader().load('./assets/city-gi.webp', () => { ready.value = 1 })
  atlas.flipY = false
  atlas.generateMipmaps = false
  atlas.minFilter = T.LinearFilter
  const texture = {value:atlas}
  const outsideQuay = `
    vec3 edge=vec3(40.-abs(p.x),10.-p.y,16.-abs(p.z+6.));
    gain*=1.-smoothstep(0.,2.,min(edge.x,min(edge.y,edge.z)))*smoothstep(-.6,0.,p.y);
  `
  function apply(shader, position, twilight, excludeQuay = false) {
    Object.assign(shader.uniforms, {cityAtlas:texture, cityReady:ready, cityBounce:bounce, cityDusk:twilight, lampMap})
    shader.fragmentShader = `
      uniform sampler2D cityAtlas, lampMap;
      uniform float cityReady, cityBounce, cityDusk;
    ` + shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      {
        vec3 p = ${position};
        float gain = cityReady*(1.-cityDusk);
        ${excludeQuay ? outsideQuay : ''}
        vec3 n = inverseTransformDirection(normal,viewMatrix);
        vec2 cell = p.xz+vec2(240.,220.)+n.xz*1.25;
        if(gain>0. && all(greaterThanEqual(cell,vec2(0.))) && all(lessThan(cell,vec2(480.)))) {
          vec2 uv = clamp(cell,vec2(1.),vec2(479.))/960.;
          vec3 base = texture2D(cityAtlas,uv).rgb;
          float h = p.y-(base.r*72.-4.);
          float layer = smoothstep(1.25,4.5,h)+smoothstep(4.5,10.,h);
          vec2 side = vec2(.5,0.);
          vec2 middle = vec2(0.,.5);
          vec3 a = texture2D(cityAtlas,uv+(layer<1.?side:middle)).rgb;
          vec3 b = texture2D(cityAtlas,uv+(layer<1.?middle:vec2(.5))).rgb;
          vec3 indirect = .5*mix(a,b,layer<1.?layer:layer-1.);
          float sky = mix(base.g,base.b,smoothstep(1.25,10.,h));
          gain *= 1.-smoothstep(10.,22.,h);
          float openness = smoothstep(.04,.96,sky);
          reflectedLight.indirectDiffuse *= 1.-.76*gain*(1.-openness);
          reflectedLight.indirectDiffuse += diffuseColor.rgb*indirect*cityBounce*gain*(.64-.26*n.y)*(.64+.36*openness);
        }
        // Evening lamps light the paving below them and fade up the walls.
        vec2 plan = p.xz+vec2(240.,220.);
        if(cityDusk*cityReady>0. && all(greaterThanEqual(plan,vec2(1.))) && all(lessThan(plan,vec2(479.)))) {
          float ground = texture2D(cityAtlas,plan/960.).r*72.-4.;
          float rise = max(0.,p.y-ground-.6);
          reflectedLight.indirectDiffuse += diffuseColor.rgb*texture2D(lampMap,plan/480.).rgb*
            exp(-.23*rise)*(.72+.28*n.y)*1.05*cityDusk;
        }
      }`)
  }
  return {apply,bounce}
}

export function setupLighting(scene, cam, r, twilight, sky, water) {
  scene.fog = new T.FogExp2(daylight.fog, fogDensity(false, false))
  const hemi = new T.HemisphereLight(daylight.sky, daylight.ground, daylight.fill),
    sun = new T.DirectionalLight(daylight.sun, daylight.direct)
  scene.add(hemi, sun)
  const settings = {...defaults}
  const cascades = shadowCascades(scene,r,sun)
  const skyDay = sky.material,
    seaDay = water.material
  skyDay.uniforms.daySun = { value: daylight.offset }
  skyDay.uniforms.moonDirection = {value:moon.offset.clone().normalize()}
  skyDay.uniforms.night = seaDay.uniforms.night = nightfall
  skyDay.fragmentShader = 'uniform vec3 daySun;\n' + skyDay.fragmentShader.replace('void main(){', daySky + nightSky + 'void main(){')
  for (let mat of [skyDay, seaDay]) {
    mat.uniforms.dusk = twilight
    mat.fragmentShader = 'uniform float dusk;\n' + mat.fragmentShader
  }
  seaDay.fragmentShader = 'uniform float night;\n' + seaDay.fragmentShader
  skyDay.fragmentShader = skyDay.fragmentShader.replace(
    'gl_FragColor=vec4(color,1.);',
    `
  color=sunHalo(d,color,cover);
  vec3 evening=mix(vec3(1.,.53,.34),vec3(.425,.327,.59),smoothstep(-.045,.214,h));
  evening=mix(evening,vec3(.043,.082,.26),smoothstep(.12,.49,h));
  evening+=cover*vec3(.25,.128,.12)*(.76+detail.r)+smoothstep(.1,.3,c)*mix(vec3(.4,.24,.21),vec3(.07,.053,.139),smoothstep(.08,.35,h));
  vec2 cell=floor(d.xz/(.11+h)*215.);float star=fract(sin(dot(cell,vec2(11.15,54.17)))*47315.);
  evening+=step(.9977,star)*smoothstep(.14,.65,h)*.6;
  gl_FragColor=vec4(pow(max(vec3(0.),mix(color,evening,dusk)),vec3(2.2)),1.);
  if(night>0.) gl_FragColor=vec4(pow(max(vec3(0.),nightView(d)),vec3(2.2)),1.);`,
  )
  seaDay.fragmentShader = seaDay.fragmentShader.replace(
    'gl_FragColor=vec4(col,1.);',
    `
  vec3 evening=mix(ocean*vec3(.15,.25,.42),mir*mix(vec3(.76,.67,.86),vec3(.82,.95,1.),night),.52+.16*night);
  float waterLight=dot(col,vec3(.2126,.7152,.0722));
  col=mix(col,vec3(waterLight),.22)*mix(vec3(.66,.76,.81),vec3(1.),smoothstep(.8,1.18,waterLight));
  gl_FragColor=vec4(pow(max(vec3(0.),mix(col,evening,dusk)),vec3(2.2)),1.);`,
  )
  // 0 day, 1 dusk, 2 night. Lamps and windows stay lit through both evenings.
  let sunOffset = daylight.offset
  function setHour(hour, air) {
    const on = hour > 0, late = hour === 2
    scene.environmentIntensity = late ? .03 : on ? .055 : .25
    nightfall.value = late ? 1 : 0
    twilight.value = on ? 1 : 0
    hemi.color.set(on ? 0x9cb6ff : daylight.sky)
    hemi.groundColor.set(on ? 0xe3a293 : daylight.ground)
    hemi.intensity = on ? 0.88 : settings.fill
    sunOffset = late ? moon.offset : on ? duskOffset : daylight.offset
    sun.position.copy(sun.target.position).add(sunOffset)
    sun.color.set(on ? 0xff8664 : daylight.sun)
    sun.intensity = on ? 0.99 : settings.direct
    scene.fog.color.set(on ? 0x855d89 : daylight.fog)
    if (late) {
      hemi.color.set(moon.sky)
      hemi.groundColor.set(moon.ground)
      hemi.intensity = moon.fill
      sun.color.set(moon.color)
      sun.intensity = moon.direct
      scene.fog.color.set(moon.fog)
    }
    scene.fog.density = fogDensity(air, on)
    r.shadowMap.needsUpdate = true
  }
  function updateSettings(values) {
    Object.assign(settings, values)
    if (!twilight.value) {
      sun.intensity = settings.direct
      hemi.intensity = settings.fill
    }
  }
  function districtShadows() {
    cascades.update(cam,settings.span,sunOffset)
  }
  return {setHour, districtShadows, settings, updateSettings, shadow:sun.shadow, cascades}
}

// One geometry pass, a quarter-size light buffer and a depth-aware composite.
// Work in linear light. Only the final canvas pass applies display encoding.
export function coastLight(renderer, cam, twilight, settings, noiseField, clock) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType
  const gl = renderer.getContext()
  const available = hdr ? gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)?.[0] ?? 0
    : renderer.capabilities.maxSamples
  const surface = new T.WebGLRenderTarget(2, 2, { type, samples: Math.min(available, 4) })
  surface.depthTexture = new T.DepthTexture(2, 2, T.UnsignedIntType)
  const light = new T.WebGLRenderTarget(2, 2, { type, depthBuffer: false })
  const texel = { value: new T.Vector2() },
    stretch = { value: new T.Vector2() }
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new T.PlaneGeometry(2, 2)
  const vertexShader = 'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}'
  function pass(fragmentShader, uniforms) {
    const mat = new T.ShaderMaterial({
      defines: hdr ? { QUAY_HDR: 1 } : {},
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    })
    const plane = new T.Mesh(quad, mat)
    plane.frustumCulled = false
    const scene = new T.Scene()
    scene.add(plane)
    return scene
  }
  const bloom = pass(
    `
  varying vec2 coord;uniform sampler2D picture;uniform vec2 texel;
  uniform float dusk;
  void main(){
   float day=1.-dusk;
   vec3 light=vec3(0.);
   for(int i=0;i<4;i++){
    vec2 p=vec2(i%2,i/2)*2.-1.;
    vec3 c=texture2D(picture,coord+texel*p).rgb;
    #ifdef QUAY_HDR
    light+=min(c,vec3(6.))*smoothstep(.85+.25*day,1.65+.3*day,dot(c,vec3(.32,.52,.16)));
    #else
    light+=c*smoothstep(.53+.19*day,.91+.07*day,dot(c,vec3(.32,.52,.16)));
    #endif
   }
   gl_FragColor=vec4(light*.25,1.);
  }
 `,
    { picture: { value: surface.texture }, texel, dusk: twilight },
  )
  const haze = {value:0}, grade = {value:new T.Vector2(1,1)}
  // Exposure multiplier, contact strength, cloud opacity, exterior daylight mask.
  const daylightSettings = {value:new T.Vector4()}
  const composite = pass(
    `
  varying vec2 coord;
  uniform sampler2D picture,depth,light;
  uniform vec2 texel,stretch,frustum;
  uniform float dusk,night;
  uniform mat4 eyeToWorld;
  uniform vec3 sunDirection;
  uniform float haze;
  uniform vec2 grade;
  uniform vec4 daylightSettings;
  uniform sampler2D cloudNoise;
  uniform float clock;
  float zAt(vec2 uv){
   float d=textureLod(depth,uv,0.).r;
   return frustum.x*frustum.y/(frustum.y+d*(frustum.x-frustum.y));
  }
  vec3 eye(vec2 uv){return vec3((uv-.5)*stretch,-1.)*zAt(uv);}
  vec3 slope(vec3 p,vec2 delta){
   vec3 a=eye(coord+delta)-p,b=p-eye(coord-delta);
   return abs(a.z)<abs(b.z)?a:b;
  }
  // Integrate an exponential air layer between the eye and the receiver.
  // Distant geometry loses contrast, especially along the sun direction.
  vec3 atmosphere(vec3 light,vec3 viewPoint){
    if(haze==0. || -viewPoint.z>=frustum.y*.995) return light;
    vec3 path=mat3(eyeToWorld)*viewPoint;
    float distanceM=max(length(path),.01);
    float altitude=eyeToWorld[3].y;
    float delta=path.y/62.;
    float density=exp(-altitude/62.)*(abs(delta)<.001 ? 1. : (1.-exp(-delta))/delta);
    // Preserve local contrast from above. Long, grazing rays still collect
    // haze across the harbour, with a gradual onset beyond the first street.
    float downward=smoothstep(.12,.85,-path.y/distanceM);
    float range=max(0.,distanceM-26.)*smoothstep(26.,105.,distanceM);
    float optical=haze*range*clamp(density,.0,1.35)*mix(1.,.24,downward);
    float forward=pow(max(0.,dot(path/distanceM,sunDirection)),6.);
    vec3 air=mix(vec3(.29,.39,.50),vec3(1.14,.93,.69),forward);
    return mix(light,air,1.-exp(-optical*(1.+.65*forward)));
  }
  // Project onto the same plane along the sunlight vector, even on sloping roofs.
  float cloudCover(vec3 p){
   vec3 world=(eyeToWorld*vec4(p,1.)).xyz;
   vec2 uv=(world.xz-world.y*sunDirection.xz/sunDirection.y)/510.+vec2(clock*.00065,.32);
   float density=textureLod(cloudNoise,uv,4.5).r*.72+textureLod(cloudNoise,uv*1.83,3.5).g*.28;
   return smoothstep(.456,.553,density);
  }
  float contact(vec3 p,float reach){
   if(-p.z>reach)return 1.;
   vec3 n=normalize(cross(slope(p,vec2(texel.x,0.)),slope(p,vec2(0.,texel.y))));
   float r=clamp(-p.z*.079,.21,1.96)+daylightSettings.w*smoothstep(35.,260.,-p.z)*4.8;
   float occlusion=0.;
   float initial=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))*3.;
   vec2 dir=vec2(cos(initial),sin(initial));
   for(int i=0;i<14;i++){
    float s=(float(i)+1.)/14.;
    vec2 xy=coord+dir*(.057+s*s*.943)*r/(-p.z*stretch);
    vec3 d=eye(xy)-p;
    float dist=max(.00001,length(d));
    occlusion+=max(0.,dot(n,d)/dist-.106)*(1.-smoothstep(.0,r,dist));
    dir=mat2(-.73739,.67549,-.67549,-.73739)*dir;
   }
   float strength=mix(.154,.185*daylightSettings.y,daylightSettings.w);
   return 1.-min(.66,occlusion*strength)*(1.-smoothstep(.47*reach,reach,-p.z));
  }
  void main(){
   float day=1.-dusk;
   vec3 c=texture2D(picture,coord).rgb;
   vec3 glow=texture2D(light,coord).rgb*2.;
   for(int j=0;j<10;j++){
    float a=float(j)*2.39996;
    glow+=texture2D(light,coord+vec2(cos(a),sin(a))*texel*(4.+float(j)*1.53)).rgb;
   }
   glow/=12.;
   vec3 point=eye(coord);
   float ao=contact(point,mix(88.,370.,daylightSettings.w));
   c*=mix(vec3(.94,.96,1.),vec3(1.),ao)*ao;
   if(daylightSettings.z>0. && -point.z<frustum.y*.995){
     // Approximate direct illumination in the composite, sparing dark recesses.
     float lit=smoothstep(.018,.23,dot(c,vec3(.2126,.7152,.0722)));
     lit*=1.-smoothstep(.85,1.8,max(c.r,max(c.g,c.b)));
     c*=1.-cloudCover(point)*daylightSettings.z*lit*vec3(1.,.94,.83);
   }
   c=atmosphere(c,point);
   c*=daylightSettings.x;
   #ifdef QUAY_HDR
   // Narkowicz ACES fit on linear scene light, before display encoding.
   c=max(vec3(0.),c+glow*(.065+.12*dusk))*(.89-.09*day);
   c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
   #else
   c+=glow*(.145+.24*dusk)*(1.-c*.81);
   #endif
   // Split-tone the daylight image after the highlight roll-off. Protect
   // whites and deep blacks, and leave the lantern palette intact.
   float luma=dot(c,vec3(.2126,.7152,.0722));
   c*=1.-daylightSettings.w*.17*(1.-smoothstep(.025,.52,luma));
   luma=dot(c,vec3(.2126,.7152,.0722));
   vec3 tint=mix(vec3(-.013,.002,.019),vec3(.024,.006,-.021),smoothstep(.08,.68,luma));
   float mid=4.*luma*(1.-luma);
   c=clamp(c+day*mid*(.50*tint+(.025+grade.x-1.)*(c-vec3(luma))),0.,1.);
   c=pow(max(vec3(.0),c),vec3(.45455));
   c=mix(c, c*c*(3.-2.*c),.23+day*(.275*grade.y-.23));
   c+=mix(vec3(.021,.025,.06),vec3(.007,.010,.016),day)*(1.-c)*(1.-.56*dusk);
   c*=mix(vec3(1.016,1.,.974),vec3(1.),day);
   if(night>0.){
     // Colour vision fades in moonlight. Keep it only where a lamp reaches.
     float seen=dot(c,vec3(.2126,.7152,.0722));
     float lamplight=max(smoothstep(.16,.58,max(c.r,max(c.g,c.b))),smoothstep(.015,.11,c.r-c.b));
     c=mix(c,seen*vec3(.66,1.02,1.42),.62*(1.-lamplight));
   }
   vec2 r=coord-.5;c*=1.033-.362*dot(r,r);
   gl_FragColor=vec4(c,1.);
  }
 `,
    {
      picture: { value: surface.texture },
      depth: { value: surface.depthTexture },
      light: { value: light.texture },
      eyeToWorld: {value:cam.matrixWorld},
      sunDirection: {value:daylight.offset.clone().normalize()},
      haze, grade,
      daylightSettings, clock, cloudNoise:{value:noiseField},
      frustum: { value: new T.Vector2(cam.near, cam.far) },
      dusk: twilight, night: nightfall,
      texel,
      stretch,
    },
  )
  const size = new T.Vector2()
  return (scene) => {
    const sunlit = !twilight.value && scene.fog?.isFogExp2
    daylightSettings.value.set(sunlit ? settings.exposure : 1,settings.contact,sunlit ? settings.clouds : 0,sunlit ? 1 : 0)
    haze.value = !twilight.value && scene.fog?.isFogExp2 ? daylight.haze * settings.haze : 0
    grade.value.set(settings.saturation,settings.contrast)
    renderer.getDrawingBufferSize(size)
    const { x: w, y: h } = size
    if (surface.width !== w || surface.height !== h) {
      surface.setSize(w, h)
      light.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
      texel.value.set(1 / w, 1 / h)
    }
    stretch.value.set(2 / cam.projectionMatrix.elements[0], 2 / cam.projectionMatrix.elements[5])
    renderer.setRenderTarget(surface)
    renderer.render(scene, cam)
    renderer.setRenderTarget(light)
    renderer.render(bloom, camera)
    renderer.setRenderTarget(null)
    renderer.render(composite, camera)
  }
}
