import { T } from './kit.js';
import { apron, gate, R, span, tower, tideDrop } from './layout.js';
// 網格在孤塔前方加密，外邊界仍為原來的三角海域。
export function tideMesh() {
  const half = 168,
    cols = half * 2 + 1,
    points = [],
    indices = [];
  const ys = [gate, tower - 185];
  for (let j = 0; j <= 236; j++) ys.push(tower - 146 + j * 0.65);
  ys.push(tower + 57, tower + 187, R);
  for (let j = 0; j < ys.length; j++) {
    const d = ys[j],
      width = (span * (R - d)) / (R - gate);
    for (let k = -half; k <= half; k++) {
      const a = Math.abs(k),
        x = a <= 160 ? a * 0.53 : 84.8 + ((width - 84.8) * (a - 160)) / 8;
      points.push(Math.sign(k) * Math.min(width, x), -2 - tideDrop, -d);
      const n = j * cols + k + half;
      if (j && k > -half) indices.push(n - cols - 1, n - cols, n, n, n - 1, n - cols - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  return g;
}
// 深水色散關係控制相速。這裡的波形斜率同時供反射和岸邊破浪使用。
// 把平台和階梯視為兩個相交的岸界。入射排列、撞岸時間和退水距離由三套著色器共用。
export const impact = `
 float shoreDistance(vec2 p){
    float apronD=(length((p-vec2(0.,60.))/vec2(38.98,22.94))-1.)*22.;
    return min(apronD,max(abs(p.x)-${apron.stair},p.y-90.19));
 }
 float shoreAge(vec2 p,float clock){
    float travel=.17*sin(p.x*.48)+.102*cos(p.x*.83)+p.x*.027;
    return mod(clock+.51+travel+.035*(p.y-83.),2.565);
 }
 float strike(vec2 p,float clock){
    float age=shoreAge(p,clock);
    float crest=sin(1.227*clock+.47*p.x-.28*p.y);
    return (.73+.27*crest)*exp(-pow(abs(age-.43)*2.44,2.))*smoothstep(.0,.19,age);
 }
`;
export const swell = `
 uniform float time,closeSea;
 ${impact}
 varying vec3 world;
 varying vec3 oceanGradient;
 void gerstner(vec2 uv,vec2 axis,float wavelength,float amp,float phase,
               inout vec3 displacement,inout vec3 slope){
    float k=6.2831853/wavelength;
    vec2 dir=normalize(axis);
    float a=k*dot(dir,uv)-sqrt(9.81*k)*time+phase;
    float s=sin(a),c=cos(a);
    displacement+=amp*vec3(.58*dir.x*c,s,.58*dir.y*c);
    slope+=k*amp*vec3(dir*c,s);
 }
 void main(){
   vec3 p=position;
   oceanGradient=vec3(0.);
   if(closeSea>.5){
     vec2 uv=vec2(p.x,p.z+${tower.toFixed(5)});
     float fade=(1.-smoothstep(77.,85.,abs(uv.x)))*(1.-smoothstep(134.,145.,uv.y))*smoothstep(-1.,8.,uv.y);
     vec3 q=vec3(0.),slope=vec3(0.);
     gerstner(uv,vec2(.27,-1.),10.24,.184,.53,q,slope);
     gerstner(uv,vec2(-.29,-1.),6.13,.121,1.53,q,slope);
     gerstner(uv,vec2(.78,-.64),4.74,.132,2.54,q,slope);
     gerstner(uv,vec2(.53,.76),3.71,.083,1.92,q,slope);
     gerstner(uv,vec2(-.72,.31),2.43,.059,3.19,q,slope);
     gerstner(uv,vec2(-.15,-.92),1.87,.043,4.9,q,slope);
     float dist=shoreDistance(uv);
     float hit=exp(-.49*abs(dist))*strike(uv,time+.172*max(dist,0.));
     float retreat=shoreAge(uv,time)*2.56-1.3;
     float backwash=exp(-pow(abs(dist-retreat)*1.04,2.))*exp(-abs(dist)*.33)*smoothstep(.04,.48,shoreAge(uv,time))*(1.-smoothstep(1.96,2.565,shoreAge(uv,time)));
     p+=q*fade;
     p.y+=(.87*hit+.24*backwash)*fade;
     oceanGradient=slope*fade;
     oceanGradient.y+=fade*(.33*hit-.17*backwash);
     oceanGradient.z+=(hit+.4*backwash)*fade;
   }
   world=(modelMatrix*vec4(p,1.)).xyz;
   gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }
`;
