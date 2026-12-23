import { T, mesh, group } from './kit.js';
import { step, tower, gate, span, R } from './layout.js';
import { time, dusk, noise } from './sky.js';

// 城岸與塔前遠景採用各自加密的網格，兩者都使用原海域的精確外輪廓。
function seaGrid(at) {
  let xs = [],
    indices = [],
    rows = [gate],
    half = 136;
  for (let j = 1; j < 201; j++) {
    const r = at - 16 + j * 0.56;
    if (r > gate) rows.push(r);
  }
  for (let r = rows.at(-1) + 15; r < R; r += 31) rows.push(r);
  rows.push(R);
  for (let j = 0; j < rows.length; j++) {
    const r = rows[j],
      width = (span * (R - r)) / (R - gate);
    for (let i = -half; i <= half; i++) {
      const k = Math.abs(i),
        x =
          k <= 110
            ? Math.min(width, k * 0.53)
            : Math.min(width, 58.3 + ((width - 58.3) * (k - 110)) / 26);
      const n = xs.length / 3;
      xs.push(x * Math.sign(i), -2, -r);
      if (j && i > -half) {
        const l = n - 2 * half - 1;
        indices.push(l - 1, l, n - 1, n - 1, l, n);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xs, 3));
  g.setIndex(indices);
  return g;
}
const vertex = `
uniform float time,origin;
varying vec3 point,gradient;
void wave(vec2 p,vec2 axis,float scale,float h,inout vec3 move,inout vec3 n){
 vec2 d=normalize(axis);
 float k=6.2831853/scale;
 float a=dot(d,p)*k-sqrt(9.81*k)*time;
 move+=h*vec3(d.x*cos(a)*.57,sin(a),d.y*cos(a)*.57);
 n+=h*k*vec3(d*cos(a),sin(a));
}
void main(){
 vec3 p=position;
 vec3 move=vec3(0.),n=vec3(0.);
 vec2 uv=vec2(p.x,-p.z);
 if(origin>${(tower - 391).toFixed(2)}){
   wave(uv,vec2(.57,-1.),14.71,.419,move,n);
   wave(uv,vec2(-.42,-1.),8.24,.187,move,n);
 }
 wave(uv,vec2(.4,-1.),8.76,.167,move,n);
 wave(uv,vec2(-.29,-1.),5.61,.109,move,n);
 wave(uv,vec2(.74,-.94),3.52,.085,move,n);
 wave(uv,vec2(-.75,.42),2.74,.063,move,n);
 wave(uv,vec2(.06,-1.),1.89,.04,move,n);
 float scale=(1.-smoothstep(53.,88.,abs(uv.x)))*(1.-smoothstep(71.,96.,abs(uv.y-origin)));
 scale*=smoothstep(0.,3.,uv.y-${gate.toFixed(3)});
 point=p+move*vec3(1.,1.,-1.)*scale;
 gradient=n*scale;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
}`;
const frag = `
${noise}
uniform float time,dusk,origin;
varying vec3 point,gradient;
void main(){
 vec2 uv=point.xz*vec2(1.,-1.);
 vec3 look=cameraPosition-(vec3(.309017*uv.x+.951057*uv.y,point.y,.951057*uv.x-.309017*uv.y));
 float dist=length(look);
 vec3 V=normalize(vec3(dot(look.xz,vec2(.309017,.951057)),look.y,dot(look.xz,vec2(.951057,-.309017))));
 float attenuation=1.-smoothstep(36.,300.,dist);
 vec2 u=uv*mix(vec2(.46,1.32),vec2(.114,.32),step(${(tower - 391).toFixed(2)},origin))+vec2(time*.183,time*.77);
 float swell=fbm(u*.62);
 float freckle=noise(u*17.7+swell);
 vec2 rough=vec2(fbm(u*2.28+swell*3.),fbm(u*3.14-time*.72+swell*1.63))-.49;
 vec2 n=gradient.xy*mix(1.,.92,step(${(tower - 391).toFixed(2)},origin))+rough*(.49+.28*attenuation)+.197*attenuation*(freckle-.5);
 vec3 N=normalize(vec3(-n.x,1.,-n.y));
 float F=.026+.73*pow(1.-clamp(dot(N,V),0.,1.),5.);
 vec3 R=reflect(-V,N);
 vec3 sun=normalize(mix(vec3(.72,.73,.09),vec3(-.582,.091,1.),dusk));
 float hot=max(0.,dot(normalize(sun+V),N));
 float sheen=pow(hot,392.)*3.42+pow(hot,68.)*.51;
 float ray=exp(-abs(R.x/R.z+.582)*11.)*smoothstep(.0,.6,R.z);
 vec3 sky=mix(vec3(.18,.393,.756),vec3(.184,.226,.325),dusk);
 float cloud=fbm(R.xz/(.21+abs(R.y))*2.34+vec2(time*.012,0.));
 sky=mix(sky,mix(vec3(.47,.58,.69),vec3(.88,.43,.21),dusk),smoothstep(.42,.69,cloud)*.64);
 sky+=dusk*ray*vec3(2.14,.66,.13);
 float shadow=1.-smoothstep(.0,.34,abs(R.x)+.14*rough.x);
 sky=mix(sky,vec3(.125,.111,.106),shadow*smoothstep(.1,.57,R.z)*.68);
 vec3 deep=mix(vec3(.003,.051,.123),vec3(.008,.019,.041),dusk);
 vec3 col=mix(deep,sky*(.37+.51*swell),F*.91);
 col+=vec3(.01,.091,.108)*smoothstep(.45,.89,swell+.35*gradient.z)*(.94-.71*dusk);
 col+=mix(vec3(.94,1.,1.),vec3(1.,.59,.19),dusk)*sheen;
 float shore=uv.y-${gate.toFixed(3)}-6.27;
 float wall=max(uv.x+5.11,uv.y-${gate.toFixed(3)}-8.48);
 float at=min(abs(shore+2.3*(point.y+2.)+.56*(swell-.42)),abs(wall));
 float shoreMask=exp(-at*1.15);
 col=mix(col,vec3(.004,.095,.071)*(.35+swell),.47*exp(-at*.41));
 float veins=fbm(u*16.2+freckle*.39);
 float lace=1.-smoothstep(.011,.094,abs(veins-.49)+.08*(freckle-.5));
 float foam=smoothstep(.53,.87,.28*swell+.31*freckle+.31*gradient.z+shoreMask*.39+.24*lace);
 foam+=smoothstep(.385,.62,gradient.z+.35*freckle)*smoothstep(.46,.72,veins)*.81;
 float returnFlow=.5+.5*cos(time*1.6+uv.x*.36+noise(uv*.29)*1.63);
 float stream=fbm(uv*vec2(2.84,.93)+vec2(0.,time*1.74)+rough*.37);
 float residue=exp(-abs(at-3.46*returnFlow)*1.14)*(1.-smoothstep(.011,.119,abs(stream-.49)));
 foam=clamp(foam+.57*residue+.19*lace*exp(-at*.21),0.,1.);
 float crest=smoothstep(.53,.87,swell+.4*rough.x+.16*freckle);
 col+=crest*mix(vec3(.031,.082,.098),vec3(.09,.088,.092),dusk)*attenuation;
 col+=smoothstep(.36,.52,gradient.z)*dusk*vec3(.33,.294,.206)*smoothstep(.41,.69,freckle)*attenuation;
 col+=dusk*ray*vec3(.62,.218,.055)*attenuation*smoothstep(.39,.78,swell);
 float island=length(vec2(uv.x,uv.y-${tower.toFixed(2)}))-58.;
 float apronEdge=(length(vec2(uv.x/51.,(uv.y-${(tower - 48).toFixed(2)})/23.))-1.)*23.;
 col+=vec3(.358,.381,.38)*exp(-abs(min(island,apronEdge))*.061)*smoothstep(.16,.62,freckle+swell*.39)*2.55;
 col=mix(col,mix(vec3(.86,.96,1.),vec3(.85,.59,.39),dusk),foam*(.54+.45*shoreMask)*attenuation);
 vec3 haze=mix(vec3(.137,.277,.485),vec3(.231,.154,.181),dusk);
 col=mix(col,haze,smoothstep(125.,1460.,dist)*.88);
 gl_FragColor=vec4(col,1.);
}`;

export function openWater(scene) {
  const g = group(scene, -step),
    origin = { value: gate };
  const near = seaGrid(gate),
    far = seaGrid(tower - 390);
  const water = mesh(
    g,
    near,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { origin, time, dusk },
      vertexShader: vertex,
      fragmentShader: frag,
    }),
  );
  return (id) => {
    g.visible = id === 'S02' || id === 'S04';
    origin.value = id === 'S04' ? tower - 390 : gate;
    water.geometry = id === 'S04' ? far : near;
  };
}
