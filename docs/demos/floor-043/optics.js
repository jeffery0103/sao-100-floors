import { T } from './kit.js';
import { center, step, apron } from './layout.js';
import { noise } from './sky.js';

// 倒影只取兩個近景的建築，避免再畫整張地圖。
export function mirrorLayer(root) {
  root.traverse((o) => {
    if (o.isMesh) o.layers.enable(2);
  });
}
export function optics(renderer, scene) {
  const mirror = new T.PerspectiveCamera(),
    eye = new T.Vector3(),
    forward = new T.Vector3();
  const surface = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const pass = new T.WebGLRenderTarget(640, 360, { depthBuffer: true });
  const uniforms = {
    reflected: { value: null },
    invVP: { value: new T.Matrix4() },
    mode: { value: 0 },
    planeLevel: { value: 0 },
    origin: { value: new T.Vector3() },
    eye: { value: eye },
  };
  return {
    uniforms,
    update(camera, id, size) {
      const gate = id === 'S03' || id === 'S05',
        plaza = id === 'C01';
      uniforms.mode.value = gate ? 2 : plaza ? 1 : 0;
      const height = plaza ? 0.642 : 0.032;
      uniforms.planeLevel.value = height;
      if ((!plaza && !gate) || camera.position.y <= height || camera.position.y > 50) {
        uniforms.mode.value = 0;
        return;
      }
      const o = uniforms.origin.value;
      if (gate) o.set(center[0] - Math.sin(step) * 60, height, center[2] + Math.cos(step) * 60);
      else o.set(0, height, 0);
      if (o.distanceTo(camera.position) > (plaza ? 42 : 190)) {
        uniforms.mode.value = 0;
        return;
      }
      uniforms.invVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      eye.copy(camera.position);
      mirror.copy(camera, false);
      mirror.position.y = 2 * height - eye.y;
      camera.getWorldDirection(forward);
      forward.y *= -1;
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.up.y *= -1;
      mirror.lookAt(forward.add(mirror.position));
      mirror.layers.set(2);
      mirror.updateMatrixWorld();
      pass.setSize(Math.min(size.x, 832), Math.min(size.y, 648));
      surface.constant = -height - 0.008;
      const saved = renderer.clippingPlanes;
      const previous = renderer.getRenderTarget(),
        auto = renderer.shadowMap.autoUpdate;
      try {
        renderer.clippingPlanes = [surface];
        renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(pass);
        renderer.render(scene, mirror);
        uniforms.reflected.value = pass.texture;
      } finally {
        renderer.setRenderTarget(previous);
        renderer.clippingPlanes = saved;
        renderer.shadowMap.autoUpdate = auto;
      }
    },
  };
}
export const glaze = `
uniform mat4 invVP;
uniform float mode,planeLevel;
uniform vec3 eye,origin;
uniform sampler2D reflected;
${noise}
vec3 reflectFloor(vec3 rgb,vec2 st,float z){
 if(mode<.5)return rgb;
 vec4 w=invVP*vec4(st*2.-1.,z*2.-1.,1.);
 vec3 pt=w.xyz/w.w;
 vec3 d=pt-origin;
 bool sea=mode>1.5;
 float mask=sea?length(vec2(dot(d.xz,vec2(.309017,.951057))/${apron.radius.toFixed(2)},dot(d.xz,vec2(.951057,-.309017))/${(apron.depth + 0.67).toFixed(2)})):length(d.xz)/4.52;
 if(mask>1.005||abs(pt.y-planeLevel)>(sea?.071:.014))return rgb;
 vec2 texel=d.xz*(sea?.56:2.8);
 float q=fbm(texel);
 float pore=noise(texel*56.);
 float wet=sea?smoothstep(.17,.54,q+pore*.18):.81;
 // 門檻中央留出可站立的乾燥石板。
 if(sea){
    float across=dot(d.xz,vec2(.309017,.951057));
    float along=dot(d.xz,vec2(-.951057,.309017));
    wet*=smoothstep(.71,1.22,length(vec2(across/10.,(along-4.)/6.9))+.12*(q-.5));
 }
 vec2 warp=vec2(pore-.5,noise(texel*9.)-.5)*.006+vec2(q-.5,noise(texel*1.8)-.5)*.012;
 warp*=sea?.59:.78;
 vec2 src=vec2(1.-st.x,st.y)+warp;
 vec3 m=texture2D(reflected,src).rgb*.5;
 m+=texture2D(reflected,src+vec2(.001,.002)).rgb*.25;
 m+=texture2D(reflected,src-vec2(.001,.002)).rgb*.25;
 float fresnel=pow(1.-clamp(normalize(eye-pt).y,0.,1.),3.);
 return mix(rgb*(sea?mix(1.2,.97,wet):1.),m,wet*clamp(.32+.72*fresnel,.12,.73));
}
`;
