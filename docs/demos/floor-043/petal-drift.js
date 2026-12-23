import { T, random } from './kit.js';
import { species } from './field-plan.js';
import { clock, weather, showers, revision } from './field-events.js';
import { soil } from './wild.js';

import { breeze, flow, currentGLSL } from './field-wind.js';
export { breeze, flow, currentGLSL };
// 64 米見方的高度圖用 RG 存高低位，在紋理硬體做雙線性內插。
const data = new Uint8Array(64 * 64 * 2),
  elevation = new T.DataTexture(data, 64, 64, T.RGFormat);
elevation.minFilter = elevation.magFilter = T.LinearFilter;
const origin = new T.Vector2();
function relief(i, x, r) {
  origin.set(Math.round(x), -Math.round(r));
  for (let j = 0; j < 64; j++)
    for (let k = 0; k < 64; k++) {
      const y = Math.max(
        0,
        Math.min(65535, Math.round(1024 * (4 + soil(i, origin.x + k - 31.5, -origin.y - j + 31.5)))),
      );
      const at = 2 * (k + j * 64);
      data[at] = y >> 8;
      data[at + 1] = y & 255;
    }
  elevation.needsUpdate = true;
}
// 一個批次涵蓋空中花雨，另一個是循環利用的受擊碎瓣。
function drifting(impact, capacity) {
  const g = new T.InstancedBufferGeometry();
  const pos = [0, 0.16, 0],
    idx = [];
  for (let j = 0; j < 8; j++) {
    const a = j * Math.PI * 0.25;
    pos.push(Math.cos(a) * (0.64 + 0.21 * Math.sin(a)), 0.26 * Math.sin(2 * a), Math.sin(a));
    idx.push(0, 1 + j, 1 + ((j + 1) % 8));
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const seed = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const hit = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  const rng = random(36018);
  for (let j = 0; j < capacity; j++) seed.setXYZW(j, rng(), rng(), rng(), rng());
  g.setAttribute('seed', seed);
  const launch = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(
    T.DynamicDrawUsage,
  );
  if (impact) {
    g.setAttribute('hit', hit);
    g.setAttribute('launch', launch);
  }
  g.instanceCount = 0;
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      origin: { value: origin },
      terrain: { value: elevation },
      gardenTime: clock,
      breeze,
      flow,
      eye: { value: new T.Vector3() },
      tint: { value: new T.Color() },
      alt: { value: new T.Color() },
      size: { value: 1 },
      night: { value: 0 },
    },
    vertexShader:
      currentGLSL +
      `
 attribute vec4 seed;
 uniform vec3 eye,tint,alt;
 uniform sampler2D terrain;uniform vec2 origin;
 float altitude(vec2 pos){
 vec2 h=texture2D(terrain,(pos-origin)/64.+.5).rg;
 return dot(h,vec2(256.,1.))*(255./1024.)-4.;
 }
 uniform float size,night;
 varying vec3 tone;
 ${impact ? 'attribute vec4 hit;attribute vec2 launch;' : ''}
 void main(){
 float t=gardenTime;
 vec3 base;
 float amount,spin;
 ${
   impact
     ? `
 float dt=t-hit.w;
 float life=2.7+seed.z*2.;
 if(dt<0.||dt>life){gl_Position=vec4(2.,2.,2.,1.);return;}
 float a=launch.x+1.86*(seed.x-.5);
 float lift=(1.83+seed.y*3.81)*launch.y;
 float fly=(lift+sqrt(lift*lift+10.8))/9.81;
 float u=min(dt,fly);
 vec2 dir=vec2(cos(a),sin(a));
 base=hit.xyz;
 base.xz+=dir*(.38+seed.w*1.61)*u+vec2(.64,-.32)*u*u;
 float floorY=altitude(base.xz)+.021;
 float airborne=max(0.,.55+lift*u-4.905*u*u);
 base.y=mix(hit.y,floorY,smoothstep(.0,fly,u))+airborne+.074*abs(sin(16.*(dt-u)))*exp(-6.*(dt-u));
 amount=1.-smoothstep(life-.83,life,dt);
 spin=u*(6.+seed.y*8.);
 float freeSpin=1.-smoothstep(fly*.83,fly+.16,dt);
 `
     : `
 float phase=fract(seed.x+flow*(.064+.06*seed.w));
 vec2 originCell=vec2(seed.y,seed.z)*38.;
 vec2 shift=vec2(flow*(2.18+seed.w*1.04),-flow*1.26);
 vec2 cell=mod(originCell+shift-eye.xz+19.,38.)-19.;
 float a=phase*6.283185+seed.y*12.;
 float arc=sin(phase*3.14159);
 vec2 swirl=vec2(cos(a),sin(a))*(.54+1.23*seed.w)*arc;
 base.xz=eye.xz+cell+swirl;
 float eddy=current(base.xz);
 float lift=arc*(.72+seed.z*4.8*min(1.,.22+breeze*.26))+.38*sin(a*2.)*arc;
 base.y=altitude(base.xz)+.35+lift+.56*eddy;
 float d=length(cell);
 amount=(1.-smoothstep(14.,18.8,d))*smoothstep(1.45,2.75,d)*smoothstep(0.,.128,phase)*(1.-smoothstep(.81,1.,phase));
 amount*=smoothstep(.0,.74,breeze+.06-seed.w*1.89)*(.82+.23*eddy);
 spin=seed.x*27.+flow*(1.74+seed.w*3.82)+sin(a*2.);
 float freeSpin=1.;
 `
 }
 vec3 p=position;
 p.y+=.18*sin(spin*1.2)*position.z*position.z;
 float angle=(spin*1.37+seed.w*41.)*freeSpin;
 spin*=freeSpin;
 p.yz=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*p.yz;
 p.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xy;
 vec3 color=mix(tint,alt,seed.z);
 tone=(color*(.49+.59*abs(cos(spin))+.23*position.z)+vec3(.13,.094,.048)*max(0.,position.z))*(1.-.35*night);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(base+p*amount*size*(.019+.051*seed.y),1.);
 }`,
    fragmentShader: `varying vec3 tone;
 void main(){gl_FragColor=vec4(tone,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.frustumCulled = false;
  return { mesh, g, hit, launch, uniforms: mat.uniforms, capacity };
}
export function currents(parent) {
  const air = drifting(false, 2350),
    bits = drifting(true, 768);
  parent.add(air.mesh, bits.mesh);
  let last = -1,
    cursor = 0,
    until = 0,
    stamp = -1;
  return (i, x, y, r, budget, night) => {
    breeze.value = weather();
    const newField = last !== i || stamp !== revision;
    if (newField || Math.abs(x - origin.x) > 4 || Math.abs(-r - origin.y) > 4) relief(i, x, r);
    if (newField) {
      for (const m of [air, bits]) {
        m.uniforms.tint.value.set(species[i][1]);
        m.uniforms.alt.value.set(species[i][2]);
        m.uniforms.size.value = species[i][6];
      }
      bits.g.instanceCount = cursor = until = 0;
      last = i;
      stamp = revision;
    }
    for (const m of [air, bits]) m.uniforms.night.value = +night;
    air.uniforms.eye.value.set(x, y, -r);
    air.g.instanceCount = breeze.value === 0 ? 0 : Math.round(budget * 2350);
    let dirty = false;
    for (const h of showers) {
      if (h.i !== i || Math.abs(x - h.x) > 24 || Math.abs(r - h.r) > 24 || clock.value > h.start + 3)
        continue;
      const count = h.kind === 'step' ? 1 : h.kind === 'blast' ? 3 : 2;
      for (let k = 0; k < count; k++) {
        const j = cursor++ % bits.capacity;
        bits.launch.setXY(j, h.angle, h.kind === 'step' ? 0.32 : h.kind === 'blast' ? 1.18 : 0.82);
        bits.hit.setXYZW(j, h.x, soil(i, h.x, h.r), -h.r, h.start + 0.031 * k);
        bits.g.instanceCount = Math.min(cursor, bits.capacity);
        dirty = true;
        until = Math.max(until, h.start + 4.8);
      }
    }
    showers.length = 0;
    if (clock.value > until) bits.g.instanceCount = cursor = 0;
    if (dirty) bits.hit.needsUpdate = bits.launch.needsUpdate = true;
    return { petals: air.g.instanceCount, burstSlots: bits.g.instanceCount };
  };
}
