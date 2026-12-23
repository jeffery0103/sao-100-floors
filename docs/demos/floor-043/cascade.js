import { T } from './kit.js';
import { apron } from './layout.js';
import { time, noise, dusk } from './sky.js';
import { impact } from './surf.js';

// 每級依實際踏面、唇邊、下落段和撞水區取樣，避免水面從石板內穿過。
export function stairRunoff(root) {
  const across = 208,
    profile = [
      [-1.73, 0.019],
      [-1.58, 0.023],
      [-1.41, 0.021],
      [-1.24, 0.022],
      [-1.06, 0.02],
      [-0.9, 0.022],
      [-0.77, 0.021],
      [-0.62, 0.022],
      [-0.48, 0.024],
      [-0.34, 0.022],
      [-0.23, 0.02],
      [-0.16, 0.014],
      [-0.096, 0.01],
      [-0.067, 0.003],
      [-0.041, -0.016],
      [-0.023, -0.056],
      [0.009, -0.095],
      [0.036, -0.136],
      [0.062, -0.215],
      [0.076, -0.31],
      [0.088, -0.408],
      [0.094, -0.53],
      [0.101, -0.64],
      [0.109, -0.714],
      [0.124, -0.746],
      [0.17, -0.751],
      [0.233, -0.748],
      [0.29, -0.762],
      [0.39, -0.768],
      [0.56, -0.778],
    ];
  const data = [],
    flow = [],
    indices = [];
  for (let j = 0; j < 5; j++) {
    for (let n = 0; n < profile.length; n++) {
      const [d, h] = profile[n];
      for (let i = 0; i <= across; i++) {
        const x = ((2 * i) / across - 1) * (apron.stair - 0.018);
        const a = data.length / 3;
        data.push(x, h - 0.782 * j, 83.092 + 1.76 * j + d);
        flow.push(j, d, -h);
        if (n && i) {
          const c = a - across - 1;
          indices.push(c - 1, c, a - 1, a - 1, c, a);
        }
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(data, 3));
  geo.setAttribute('reach', new T.Float32BufferAttribute(flow, 3));
  geo.setIndex(indices);
  const mat = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    uniforms: { time, dusk },
    vertexShader: `
   ${impact}
   attribute vec3 reach;
   uniform float time;
   varying vec3 along;
   varying vec3 wp;
   varying float flux;
   void main(){
    float x=position.x,j=reach.x,d=reach.y,drop=reach.z;
    vec2 rim=vec2(x,90.19);
    float crest=strike(rim,time-.162*(4.-j)-.09);
    float flood=crest*smoothstep(1.42,4.65,j);
    float hanging=smoothstep(.04,.65,drop);
    float ribbon=.66+.24*sin(x*4.7+time*3.)+.1*cos(x*13.-time);
    vec3 pos=position;
    pos.y+=max(0.,1.-hanging)*(.02+.147*flood)*ribbon;
    pos.z+=hanging*(1.-smoothstep(.66,.78,drop))*(.017+.154*flood)*ribbon;
    flux=flood;along=reach;wp=pos;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
   }`,
    fragmentShader: `
   ${noise}
   ${impact}
   uniform float time,dusk;
   varying vec3 along,wp;
   varying float flux;
   void main(){
     float x=wp.x,j=along.x,d=along.y,drop=along.z;
     // 薄膜在踏面減速，越沿後按自由落體時間加速。
     float fall=sqrt(max(0.,2.*drop/9.81));
     float distanceOnStep=max(0.,1.73+min(0.,d));
     float delay=distanceOnStep*.27+fall+max(0.,d-.13)*.28;
     float clock=time-delay-.873*(j-2.)-.76;
     float age=shoreAge(vec2(x,90.19),clock);
     float ebb=smoothstep(.01,.29,age)*(1.-smoothstep(.32,1.43,age));
     float force=.49+.42*sin(.69*x+1.227*(clock-age)+.68);
     float reach=smoothstep(2.13,3.77,j+force*1.43);
     float path=distanceOnStep+fall*3.+max(0.,d-.12);
     float lateral=x+.027*sin(path*4.+x*5.-time*2.);
     float seam=abs(fract(x/2.272+.5)-.5);
     float threads=noise(vec2(lateral*8.,path*.74-time*1.34));
     float channels=noise(vec2(x*2.2,.61*path-.8*time));
     float runs=smoothstep(.45,.72,threads*.44+channels*.56+.21*exp(-48.*seam));
     float gravity=smoothstep(.002,.22,drop);
     float fringe=fbm(vec2(lateral*16.,path*4.7-time*8.));
     float sheet=ebb*reach*(.15+.85*runs);
     float pooling=flux*smoothstep(.1,1.65,distanceOnStep);
     float wet=max(pooling,sheet);
     float splash=exp(-10.*abs(d-.167))*gravity;
     float bubbles=smoothstep(.43,.73,fringe+.086*gravity);
     float white=clamp(.16+.42*bubbles+gravity*runs*.38+splash*.58,0.,1.);
     float taper=1.-smoothstep(.18,.54,d);
     float wetness=.108*smoothstep(1.5,4.,j)*(1.-gravity);
     float alpha=(wet*(.46+white*.39)+wetness)*taper;
     alpha*=smoothstep(0.,.18,11.36-abs(x));
     if(alpha<.013)discard;
     vec3 col=mix(vec3(.093,.192,.236),vec3(.8,.92,.98),white);
     col+=pow(fringe,6.)*vec3(1.93,1.79,1.39);
     gl_FragColor=vec4(col*mix(vec3(1.),vec3(.89,.59,.49),dusk),min(.87,alpha));
   }`,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.renderOrder = 1;
  root.add(mesh);
}
