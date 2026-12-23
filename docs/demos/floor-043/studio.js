import { probes, probeShader } from './radiance.js';
import { optics, glaze } from './optics.js';
import { T } from './kit.js';
// 深度兩側成對取樣，降低平坦路面誤判的遮蔽。僅在指定近景啟用。
export function studio(renderer, world) {
  const gi = probes(world);
  const mirror = optics(renderer, world);
  let target;
  const size = new T.Vector2(),
    screen = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    ...mirror.uniforms,
    ...gi.uniforms,
    viewSlope: { value: new T.Vector2() },
    beauty: { value: null },
    streetPass: { value: 0 },
    focusBloom: { value: 0 },
    horizonY: { value: 0 },
    surface: { value: null },
    pixel: { value: new T.Vector2() },
    clip: { value: new T.Vector2() },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 p;
 void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
 ${glaze}
 uniform sampler2D beauty,surface;uniform float streetPass,horizonY,focusBloom;
 uniform vec2 pixel,clip,viewSlope;
 ${probeShader}
 varying vec2 p;
 // 驅動在極薄的掠射面上可能寫入無效的半浮點取樣。
 bool invalidSample(vec3 c){
  return any(isnan(c)) || any(isinf(c)) || max(c.r,max(c.g,c.b))>48. || min(c.r,min(c.g,c.b))<-.1;
 }
 vec3 readLight(vec2 uv){
   vec3 color=texture2D(beauty,uv).rgb;
   if(invalidSample(color)){
     vec3 a=texture2D(beauty,uv+vec2(0.,pixel.y*2.)).rgb;
     vec3 b=texture2D(beauty,uv-vec2(0.,pixel.y*2.)).rgb;
     return .5*(a+b);
   }
   return color;
 }
 // 軟體光柵器的掠射誤差會向光暈及間接光擴散，在取樣源排除孤立亮點。
 vec3 radiance(vec2 uv){
   vec3 c=readLight(uv);
   float dy=(uv.y-horizonY)/pixel.y;
   if(streetPass>.5 && abs(dy)<7.){
     vec2 v=vec2(uv.x,horizonY);
     vec2 delta=vec2(0.,pixel.y*8.);
     vec3 a=readLight(v-delta),b=readLight(v+delta);
     vec3 pred=mix(a,b,clamp(.5+dy/16.,0.,1.));
     vec3 low=min(a,b),high=max(a,b);
     if(length(c-clamp(c,low,high))>.068) c=pred;
   }
   return c;
 }
 float depth(vec2 uv){
   float z=texture2D(surface,uv).r;
   if(!(z>=0. && z<=1.))z=texture2D(surface,uv+vec2(0.,pixel.y*2.)).r;
   return clip.x/(1.-z*(1.-clip.x/clip.y));
 }
 vec3 srgb(vec3 c){return max(1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,vec3(0.));}
 // 用相鄰可見表面估計一次漫反射回光。離屏區域由環境貼圖補光。
 vec3 eyePoint(vec2 uv,float dist){
    return vec3((uv*2.-1.)*viewSlope,-1.)*dist;
 }
 vec3 indirect(float d,float jitter){
    vec3 center=eyePoint(p,d);
    vec3 n=cross(dFdx(center),dFdy(center));
    n*=inversesqrt(max(dot(n,n),1.e-16));
    if(d>230.)return vec3(0.);
    vec3 sum=vec3(0.);
    for(int i=0;i<10;i++){
       float a=float(i)*2.4+.58*jitter;
       float r=.012+.0043*float(i)+.005*jitter;
       vec2 q=p+vec2(cos(a),sin(a))*r/vec2(viewSlope.x/viewSlope.y,1.);
       vec3 ray=eyePoint(q,depth(q))-center;
       float l=max(.001,dot(ray,ray));
       float facing=max(0.,dot(n,ray)*inversesqrt(l)-.095);
       float attenuation=1./(1.+l/(.038*d*d+.19));
       vec3 flux=clamp(radiance(q),0.,2.);
       if(!any(isnan(flux)))sum+=flux*facing*attenuation;
    }
    return sum*.112;
 }
 void main(){
  float d=depth(p);
  vec3 col=radiance(p);
  float ao=0.;
  float jitter=fract(sin(dot(floor(p/pixel),vec2(17.31,1.733)))*153.127);
  for(int i=0;i<12;i++){
    float a=float(i)*2.4+jitter*.7;
    float r=1.7+float(i)*1.27;
    vec2 off=vec2(cos(a),sin(a))*pixel*r;
    float k=max(d*pixel.y*r,.0001);
    float l=(d-depth(p+off))/k;
    float h=(d-depth(p-off))/k;
    ao+=max(0.,l*inversesqrt(1.+l*l)+h*inversesqrt(1.+h*h)-.08)*(1.-smoothstep(7.,30.,max(l,h)));
  }
  col=diffuseField(col,p);
  col=reflectFloor(col,p,texture2D(surface,p).r);
  vec3 localMean=vec3(0.);
  vec3 glow=vec3(0.);
  for(int i=0;i<6;i++){
    float angle=float(i)*1.0472;
    vec2 u=vec2(cos(angle),sin(angle))*pixel;
    localMean+=radiance(p+u*1.22)/6.;
    glow+=clamp(radiance(p+u*(4.+jitter*9.))-.82,vec3(0.),vec3(1.6))/6.;
  }
  col+=clamp((col-localMean)*.241,vec3(-.047),vec3(.13));
  vec3 bounce=.36*indirect(d,jitter);
  col+=bounce*(.12+sqrt(max(vec3(0.),col)))*vec3(1.07,.97,.86);
  col*=exp(-ao*.169);
  col+=glow*.081;
  // 賞花鏡只柔化焦平面後方，排除穿過前景花瓣的取樣。
  if(focusBloom>0.&&d>focusBloom+.09){
    float blur=smoothstep(.09,.64,d-focusBloom);
    vec3 total=col;
    float w=1.;
    vec2 arm=vec2(1.,0.);
    for(int j=0;j<14;j++){
       arm=mat2(-.7374,.6755,-.6755,-.7374)*arm;
       vec2 uv=p+arm*pixel*blur*(1.+.38*float(j))*min(1.6,.0016/pixel.y);
       float k=smoothstep(.04,.25,depth(uv)-focusBloom);
       total+=readLight(uv)*k;w+=k;
    }
    col=mix(col,total/w,blur*.96);
  }
  col=max(col,vec3(0.));
  col=mix(col*vec3(.995,1.045,1.10),col*vec3(1.054,1.02,.96),smoothstep(.12,.75,dot(col,vec3(.22,.7,.08))));
  col=col/(.96+col*.28);
  vec3 roll=max(vec3(0.),col-.67);
  col=min(col,vec3(.67))+.26*(1.-exp(-3.85*roll));
  col*=vec3(1.08,1.07,1.06);
  vec3 c=srgb(col);
  c=(c-.38)*1.121+.399;
  c=mix(vec3(dot(c,vec3(.21,.72,.07))),c,1.089);
  c*=1.-.247*dot(p-.5,p-.5);
  gl_FragColor=vec4(c+(jitter-.5)*.012,1.);
 }`,
  });
  screen.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
  return (scene, camera, active, id, waterOnly = false) => {
    scene.userData.mainStats = null;
    renderer.getDrawingBufferSize(size);
    if (!active || size.x * size.y > 4200000) {
      if (target) {
        target.dispose();
        target = null;
      }
      renderer.render(scene, camera);
      return;
    }
    const samples = scene.userData.meadowEco ? 0 : Math.min(4, renderer.capabilities.maxSamples);
    if (target && target.samples !== samples) {
      target.dispose();
      target = null;
    }
    if (!target) {
      target = new T.WebGLRenderTarget(size.x, size.y, {
        type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
        depthTexture: new T.DepthTexture(size.x, size.y),
        samples,
      });
    }
    target.setSize(size.x, size.y);
    uniforms.focusBloom.value = scene.userData.meadowEco ? 0 : scene.userData.flowerFocus || 0;
    uniforms.streetPass.value = id === 'shop' ? 1 : 0;
    const viewY = camera.matrixWorld.elements[9];
    uniforms.horizonY.value =
      0.5 +
      (0.5 * viewY * camera.projectionMatrix.elements[5]) /
        Math.sqrt(Math.max(0.00001, 1 - viewY * viewY));
    uniforms.beauty.value = target.texture;
    uniforms.surface.value = target.depthTexture;
    uniforms.pixel.value.set(1 / size.x, 1 / size.y);
    uniforms.viewSlope.value.set(
      1 / camera.projectionMatrix.elements[0],
      1 / camera.projectionMatrix.elements[5],
    );
    uniforms.clip.value.set(camera.near, camera.far);
    renderer.setRenderTarget(target);
    // 僅海水及飛沫變動時沿用靜態建築陰影與倒影。
    const shadows = renderer.shadowMap.autoUpdate;
    if (waterOnly || scene.userData.stillTown) renderer.shadowMap.autoUpdate = false;
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.shadowMap.autoUpdate = shadows;
    }
    const { calls, triangles } = renderer.info.render;
    scene.userData.mainStats = { calls, triangles };
    gi.prepare(camera, id);
    if (!waterOnly) mirror.update(camera, id, size);
    renderer.setRenderTarget(null);
    renderer.render(screen, ortho);
  };
}
