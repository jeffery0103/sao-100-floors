import { stairRunoff } from './cascade.js';
import { impact } from './surf.js';
import { apron, tideDrop } from './layout.js';
import {
  T,
  sin,
  cos,
  pi,
  tau,
  random,
  canvas,
  Batch,
  metal,
  round,
  ball,
  post,
  matte,
  group,
} from './kit.js';
import { noise, time } from './sky.js';
import { bronze, brass, paint } from './artisan.js';

// 鑄板浮雕、拉絲與磨亮的斜切邊。
export function hammered() {
  const mat = paint('forge', 4, 0.52, 0.7, {
    depth: 0.24,
    draw(c, relief) {
      const rand = random(131);
      for (const g of [c, relief]) {
        g.save();
        g.translate(512, 512);
        const height = g === relief;
        for (let i = 0; i < 4; i++) {
          g.rotate(pi / 2);
          for (const sign of [-1, 1]) {
            g.save();
            g.scale(sign, 1);
            const trail = new Path2D(
              'M0 -96Q44 -246 115 -269C241 -315 188 -129 141 -182Q132 -210 159 -224C113 -241 89 -170 0 -96ZM29 -20C197 -135 250 -64 247 -34Q179 -72 29 -20Z',
            );
            g.fillStyle = height ? '#e8e8e8' : '#d6bd92';
            g.fill(trail);
            g.strokeStyle = height ? '#414141' : '#543315';
            g.lineWidth = 6;
            g.stroke(trail);
            g.restore();
          }
          g.beginPath();
          g.moveTo(-400, 0);
          g.lineTo(0, -400);
          g.lineWidth = 11;
          g.strokeStyle = height ? '#464646' : '#553720';
          g.stroke();
          g.translate(3, 3);
          g.lineWidth = 5;
          g.strokeStyle = height ? 'white' : '#ffe3b7';
          g.stroke();
        }
        g.restore();
        for (let i = 0; i < 980; i++) {
          const x = rand() * 1024,
            y = rand() * 1024;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + rand() * 72 - 36, y + rand() * 16 - 8);
          g.lineWidth = 0.7 + rand() * 2;
          g.strokeStyle = rand() > 0.45 ? '#17080055' : '#ffffee88';
          g.stroke();
        }
      }
    },
  });
  return mat;
}
// 不同尺度的氧化、雨蝕、石材毛孔。由物件座標投射，無需外部貼圖。
export function weather(mat, kind) {
  const original = mat.onBeforeCompile,
    tag = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => tag + 'wear' + kind;
  mat.onBeforeCompile = (shader) => {
    original(shader);
    shader.fragmentShader =
      noise +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
     #include <map_fragment>
     vec2 uv=vMapUv;
     float tooth=fbm(uv*35.);
     float fadeMicro=1.-smoothstep(.002,.012,length(fwidth(uv)));
     float pit=fadeMicro*smoothstep(.61,.83,noise(uv*421.)*.7+tooth*.3);
     float hair=fadeMicro*smoothstep(.65,.88,noise(uv*vec2(47.,633.)+tooth*.26));
     diffuseColor.rgb*=1.-.52*pit-.267*hair;
     float hue=fbm(uv*4.6+tooth*.63);
     float dent=noise(uv*157.);
     float runoff=fbm(uv*vec2(54.,2.71)+.61*tooth);
     float crusting=smoothstep(.41,.74,runoff*.56+hue*.31+.13*dent);
     float scar=fbm(uv*vec2(71.,8.)+dent*.4);
     float age=smoothstep(.32,.65,scar*.5+hue*.35+tooth*.15);
     diffuseColor.rgb*=clamp(.36+tooth*.72+dent*.33+hue*.29,.54,1.43);
     ${
       kind === 'stone'
         ? `
       diffuseColor.rgb*=mix(vec3(1.05,1.02,.98),vec3(.6,.44,.33),age*.77);
       diffuseColor.rgb*=mix(vec3(1.04,1.06,1.1),vec3(.7,.57,.47),crusting*.86);
       diffuseColor.rgb+=smoothstep(.50,.79,tooth*.5+dent*.35+hue*.15)*.19;
       diffuseColor.rgb*=1.-.65*smoothstep(.68,.84,dent*.53+scar*.47);
     `
         : kind === 'copper'
           ? `
       diffuseColor.rgb*=.76+tooth*.78;
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.039,.157,.135),smoothstep(.43,.77,scar*.32+hue*.41+crusting*.27)*.82);
       diffuseColor.rgb+=vec3(.51,.225,.085)*smoothstep(.56,.74,tooth*.68+dent*.32);
     `
           : `
       diffuseColor.rgb*=.81+tooth*.56;
       diffuseColor.rgb+=vec3(.34,.134,.037)*smoothstep(.54,.78,scar*.45+dent*.4+tooth*.15);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.036,.032),smoothstep(.53,.68,hue*.71+scar*.29)*.59);
     `
     }
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
     #include <roughnessmap_fragment>
     roughnessFactor=clamp(roughnessFactor*(.54+age*.87+tooth*.14+pit*.53+hair*.21),.13,1.);
   `,
        );
  };
}

// 顆粒與薄片共用岸線座標。以波峰到岸時刻為起點，水珠按重力回落。
export function breaker(root) {
  const rand = random(311),
    y = -2 - tideDrop,
    coords = [],
    attributes = [];
  const waveUniforms = { time };
  const ribbons = new T.Group();
  root.add(ribbons);
  stairRunoff(ribbons);
  const wash = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: waveUniforms,
    vertexShader: `
 ${impact}
 uniform float time;
 attribute vec2 outward;
 varying vec2 at;
 varying float energy,phase;
 void main(){
  vec2 start=position.xz;
  float a=shoreAge(start,time);
  float power=strike(start,time);
  float t=uv.y;
  vec3 wp=position;
  float comb=.64+.22*sin(start.x*4.4+start.y*2.1)+.14*cos(start.x*12.+start.y*5.17);
  float runup=power*(1.54+1.86*comb);
  float front=1.-smoothstep(0.,1.1,a);
  wp.y+=mix(-.31,.27+runup,t);
  wp.xz+=outward*(.07+(.67+.55*front)*pow(t,3.)+.26*comb*t);
  energy=power;
  phase=a;
  at=vec2(uv.x,t);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);
 }`,
    fragmentShader: `
 ${noise}
 varying vec2 at;varying float energy,phase;
 void main(){
   float t=at.y;
   vec2 u=at*vec2(3.3,2.7)-vec2(0.,phase*2.);
   float filaments=fbm(u+noise(u*3.));
   float froth=noise(u*vec2(3.5,5.7)+filaments*2.);
   float veil=1.-smoothstep(.06,.38,t-filaments*.74-.15*froth);
   float holes=smoothstep(.19,.53,.63*filaments+.37*froth);
   float alpha=veil*holes*smoothstep(.012,.44,energy);
   gl_FragColor=vec4(mix(vec3(.23,.42,.53),vec3(.97,1.,1.),froth*.5+.3*t+.28),alpha*.92);
 }`,
  });
  function shoreline(length, at) {
    const cols = Math.ceil(length * 7);
    const g = new T.PlaneGeometry(1, 1, cols, 9);
    const p = g.attributes.position,
      uv = g.attributes.uv;
    const normals = [];
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i);
      const [x, z, dx, dz] = at(u);
      p.setXYZ(i, x, y, z);
      normals.push(dx, dz);
      uv.setX(i, u * length);
    }
    g.setAttribute('outward', new T.Float32BufferAttribute(normals, 2));
    const film = new T.Mesh(g, wash);
    film.frustumCulled = false;
    film.renderOrder = 2;
    ribbons.add(film);
    for (let j = 0; j < length * 153; j++) {
      const [x, z, dx, dz] = at(rand());
      coords.push(x, y, z);
      attributes.push(dx, dz, rand(), rand());
    }
  }
  for (const s of [-1, 1]) {
    shoreline(38, (u) => {
      const a = 0.298 + u * 1.31;
      const dir = Math.atan2(22.94 * sin(a), 38.98 * cos(a));
      return [s * 38.98 * sin(a), 60 + 22.94 * cos(a), s * sin(dir), cos(dir)];
    });
    shoreline(8.45, (u) => [s * (apron.stair + 0.07), 81.76 + 8.45 * u, s, 0]);
  }
  shoreline(apron.stair * 2, (u) => [apron.stair * (2 * u - 1), 90.19, 0, 1]);
  const spray = new T.BufferGeometry();
  spray.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  spray.setAttribute('jet', new T.Float32BufferAttribute(attributes, 4));
  const drops = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    uniforms: waveUniforms,
    vertexShader: `
 ${impact}
 uniform float time;
 attribute vec4 jet;varying float opacity;
 void main(){
   vec2 start=position.xz;
   float t=shoreAge(start,time)-jet.w*.34;
   float burst=strike(start,time-t+.35);
   float seed=fract(245.89*jet.z);
   float rib=.5+.5*sin(start.x*2.46-start.y*1.31);
   float v=(1.37+6.98*pow(jet.z,2.21))*(.35+.59*burst+.13*rib);
   vec3 wp=position;
   wp.y+=t*(v-4.905*t)+.14;
   wp.xz+=t*((.31+seed*2.16)*jet.xy+vec2(-jet.y,jet.x)*(jet.w-.5)*2.36);
   vec4 p=modelViewMatrix*vec4(wp,1.);
   opacity=smoothstep(0.,.11,t)*(1.-smoothstep(.71,1.,t*4.905/v))*(.17+.79*burst);
   gl_Position=projectionMatrix*p;
   gl_PointSize=clamp((.027+.078*seed)*1040./max(.1,-p.z),.66,3.22);
 }`,
    fragmentShader: `varying float opacity;void main(){
   float m=1.-smoothstep(.02,.51,length((gl_PointCoord-.5)*vec2(1.23,.96)));
   gl_FragColor=vec4(.67,.836,.956,m*opacity*.62);
 }`,
  });
  const mist = new T.Points(spray, drops);
  mist.frustumCulled = false;
  mist.renderOrder = 3;
  ribbons.add(mist);
  return ribbons;
}
