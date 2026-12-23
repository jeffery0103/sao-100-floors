import { T, group, Batch, random, leaf, ball, matte, sin, cos } from './kit.js';
import { clock, showers } from './field-events.js';
import { profiles, planting } from './realm-plan.js';
import { realmFloor } from './wild.js';
import { tower } from './layout.js';
import { noise } from './sky.js';
import { limb, fern } from './understory.js';
import { strata } from './frontier.js';

// 每個世界只啟用一種微粒軌跡。攻擊另用定長循環佇列。
function particles(root, impact) {
  const count = impact ? 560 : 1180;
  const geo = new T.InstancedBufferGeometry();
  const seed = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const site = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  const rng = random(881);
  for (let k = 0; k < count; k++) seed.setXYZW(k, rng(), rng(), rng(), rng());
  geo.setAttribute('seed', seed);
  geo.setAttribute('site', site);
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, -1, -0.68, 0.18, -0.14, 0.71, 0.05, -0.16, -0.36, -0.13, 0.78, 0.36, -0.19, 1],
      3,
    ),
  );
  geo.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  geo.instanceCount = 0;
  const uniforms = {
    t: clock,
    kind: { value: 0 },
    force: { value: 1 },
    eye: { value: new T.Vector3() },
    tone: { value: new T.Color() },
  };
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: false,
    transparent: true,
    uniforms,
    vertexShader: `
 attribute vec4 seed,site;
 uniform vec3 eye,tone;
 uniform float t,kind,force;
 varying vec4 tint;
 void main(){
 float a=seed.x*6.28318;
 float spin=a+t*(1.+seed.z*3.);
 vec3 p;
 float size=.018+.044*seed.y;
 float opacity=1.;
 vec3 color=tone;
 ${
   impact
     ? `
 float age=t-site.w;
 if(age<0.||age>2.9){gl_Position=vec4(2.,2.,2.,1.);return;}
 float up=1.7+seed.w*4.35;
 float fly=(up+sqrt(up*up+7.84))/9.8;
 float u=min(fly,age);
 p=site.xyz;
 p.y+=max(.016,.4+u*(up-4.9*u));
 p.xz+=vec2(sin(a),cos(a))*u*(.31+seed.z*2.44)+vec2(.5,-.15)*u*u;
 spin=a+u*(8.+seed.x*11.);
 opacity=1.-smoothstep(1.52,2.82,age);
 size*=1.47; color=mix(tone,vec3(1.,.91,.63),seed.w*.29);
 `
     : `
 vec3 path=vec3(seed.x,seed.y,seed.z)*vec3(36.,12.,36.);
 float time=t*(.5+seed.w);
 if(kind<.5){
 path+=vec3(time*1.16,-time*.81,time*.27);
 size*=.6; color+=vec3(2.4,1.28,.34)*pow(max(0.,sin(spin*1.84)),16.);
 }else if(kind<1.5){
 path+=vec3(1.27*time,0.,-1.43*time);
 path.y=1.8*abs(sin(2.5*time+seed.y*21.));
 color=vec3(.71,1.05,1.31);
 }else if(kind<2.5){
 path+=vec3(.64*sin(spin)+time*.23,.32*time,.91*cos(spin*.63));
 color=mix(vec3(.23,.62,.05),vec3(1.9,1.51,.32),seed.z);
 }else if(kind<3.5){
 path+=vec3(.59*cos(spin)+.69*time,2.25*time,sin(spin*.61));
 color=vec3(3.6,.36+.82*seed.w,.027);
 }else{
 path+=vec3(4.73*time,.52*sin(spin),time*1.56);
 size*=.71;
 }
 vec3 cell=mod(path-eye+vec3(18.,6.,18.),vec3(36.,12.,36.))-vec3(18.,6.,18.);
 p=eye+cell;
 if(kind==1.)p.y=-1.97+path.y;
 opacity=(1.-smoothstep(12.,17.,length(cell.xz)))*(1.-smoothstep(4.4,5.9,abs(cell.y)))*min(force,1.);
 opacity*=smoothstep(1.1,3.2,length(cell))*(.38+.54*seed.w);
 `
 }
 vec3 v=position*size;
 if(kind==4.)v.x*=2.4;
 v.yz=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*v.yz;
 v.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*v.xy;
 tint=vec4(color,opacity);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p+v,1.);
 }`,
    fragmentShader: `varying vec4 tint;void main(){gl_FragColor=tint;}`,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  root.add(mesh);
  let cursor = 0,
    until = 0,
    last = -1;
  return (i, x, y, r, budget, reset) => {
    const changed = last !== i || reset;
    if (changed) {
      cursor = 0;
      until = 0;
      last = i;
      uniforms.kind.value = i;
      uniforms.tone.value.set(profiles[i][impact ? 3 : 8]);
    }
    uniforms.force.value = planting[i].weather;
    uniforms.eye.value.set(x, y, -r);
    if (!impact) {
      geo.instanceCount = Math.round(count * budget * Math.min(1, planting[i].weather * 0.74));
      return geo.instanceCount;
    }
    let dirty = false;
    for (const h of showers) {
      if (
        h.i !== 5 + i ||
        Math.abs(h.x - x) > 30 ||
        Math.abs(h.r - r) > 30 ||
        clock.value - h.start > 2.8
      )
        continue;
      const height = realmFloor(i, h.x, h.r);
      for (let k = 0; k < (h.kind === 'blast' ? 3 : h.kind === 'step' ? 1 : 2); k++) {
        site.setXYZW(cursor++ % count, h.x, height, -h.r, h.start + k * 0.036);
        dirty = true;
      }
      until = Math.max(until, h.start + 3);
    }
    showers.length = 0;
    if (clock.value > until) cursor = 0;
    if (dirty) site.needsUpdate = true;
    return (geo.instanceCount = Math.min(count, cursor));
  };
}
// 可見的斜射林光、火山煙柱、水平沙幕各自有獨立的幾何與流向。
function veil(parent, i, rng) {
  const uniform = { value: 1 };
  const mat = new T.ShaderMaterial({
    uniforms: { t: clock, strength: uniform },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v; uniform float t,strength;
 ${noise}
 void main(){
 float edge=smoothstep(0.,.27,v.x)*(1.-smoothstep(.74,1.,v.x))*sin(3.14159*v.y);
 vec2 q=v*vec2(5.,3.);
 float n=fbm(q+vec2(${i === 4 ? '-t*.19' : '.05*t'},${i === 3 ? '-.28*t' : '-.05*t'}));
 ${
   [
     'vec4 haze=vec4(1.,.67,.29,n*.17);',
     'vec4 haze=vec4(.58,.92,1.,n*.24);',
     'vec4 haze=vec4(.81,1.,.66,(.10+.22*n)*pow(max(.0,sin(3.14159*v.x)),2.));',
     'vec4 haze=vec4(mix(vec3(1.3,.23,.016),vec3(.117,.053,.041),smoothstep(.01,.57,v.y)),.73*smoothstep(.14,.73,n));',
     'vec4 haze=vec4(mix(vec3(.34,.134,.042),vec3(1.,.55,.22),n),smoothstep(.13,.65,n)*.89);',
   ][i]
 }
 gl_FragColor=vec4(haze.rgb,clamp(haze.a*edge*strength,0.,.94));
 }`,
  });
  const b = new Batch(),
    plane = new T.PlaneGeometry();
  for (let j = 0; j < (i === 2 ? 10 : 16); j++) {
    const x = rng() * 72 - 36,
      z = -tower + 8 - rng() * 51;
    if (i === 2)
      b.add(plane, mat, 0xffffff, x * 0.5, 9, z + 6, 1.3 + rng() * 3, 29, 1, rng() * 0.33, 0, -0.36);
    else if (i === 3)
      b.add(
        plane,
        mat,
        0xffffff,
        x,
        7 + rng() * 6,
        z - 9,
        7 + rng() * 14,
        17 + rng() * 17,
        1,
        rng() * 0.63,
      );
    else if (i === 4)
      b.add(plane, mat, 0xffffff, x * 3, 44 + rng() * 11, z - 77, 102, 24 + rng() * 34, 1, rng() * 0.62);
    else
      b.add(
        plane,
        mat,
        0xffffff,
        x * 1.56,
        i === 1 ? -0.45 : 58.6,
        z + (i === 1 ? 116 : 0),
        16 + rng() * 24,
        2.4 + rng() * 3.6,
        1,
        rng(),
      );
  }
  b.finish(parent, false);
  return uniform;
}
function scenery(root, i) {
  const b = new Batch(),
    rng = random(1074 + i);
  if (i === 2) {
    const wood = strata(2, true);
    // 連續扭曲截面形成偏斜板根。
    const path = new T.CatmullRomCurve3(
      [
        [-7, 13, -1],
        [-5.7, 15.2, 1],
        [-3.3, 17.9, 2.1],
        [-0.7, 20.55, 3.6],
        [1.9, 20.2, 4.8],
        [4.2, 17.2, 4.5],
        [6.7, 13, 4],
      ].map(([x, y, z]) => new T.Vector3(x, y, -tower - z)),
    );
    const arch = new T.TubeGeometry(path, 48, 1, 13, false),
      pos = arch.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const f = arch.attributes.uv.getX(j),
        theta = arch.attributes.uv.getY(j) * 6.283185;
      const base = path.getPointAt(f),
        p = new T.Vector3().fromBufferAttribute(pos, j);
      const scale =
        0.65 +
        0.91 * Math.pow(2 * f - 1, 2) +
        0.087 * sin(6 * theta + f * 14) +
        0.042 * cos(4 * theta + f * 9);
      p.sub(base).multiplyScalar(scale).add(base);
      pos.setXYZ(j, p.x, p.y, p.z);
    }
    arch.computeVertexNormals();
    b.add(arch, wood, 0x714b2b, 0, 0, 0, 1, 1, 1);
    for (const side of [-1, 1]) {
      for (let j = 0; j <= 12; j++) {
        const f = j / 12,
          center = path.getPointAt(0.5 + side * 0.5 * (1 - f)),
          x = center.x,
          r = -center.z,
          y = center.y;
        const p = [x, y, -r];

        for (let k = 0; k < 8; k++)
          b.add(
            ball,
            matte,
            k % 2 ? 0x627c26 : 0x36491a,
            x + rng() * 0.82 - 0.38,
            y + 0.78 - 0.48 * f,
            -r + rng() * 0.87 - 0.39,
            0.18 + rng() * 0.24,
            0.21,
            0.29,
          );
        if (j > 4 && j % 2 === 0) {
          let start = p;
          for (let k = 1; k <= 9; k++) {
            const end = [
              x + 0.18 * sin(k * 0.64 + j),
              y - k * (0.13 + 0.019 * j),
              -r + 0.13 * cos(k + j),
            ];
            limb(b, matte, 0x35411b, start, end, 0.026);
            start = end;
          }
        }
      }
    }
    for (let k = 0; k < 59; k++) {
      const r = tower - 14 + rng() * 27,
        x = (k % 2 ? 1 : -1) * (3.7 + rng() * 6);
      fern(b, x, 13.96, -r, 0.47 + rng() * 0.96, k);
    }
  } else if (i === 4) {
    const clay = strata(4, true);
    for (let j = 0; j < 28; j++) {
      const x = -48 + rng() * 96,
        r = tower + 34 + rng() * 19;
      if (Math.abs(x) < 8) continue;
      const height = 3 + 6 * rng();
      for (let k = 0; k < 5; k++)
        b.add(
          ball,
          clay,
          k % 2 ? 0xae6939 : 0x885236,
          x + 0.23 * k,
          realmFloor(i, x, r) + height * (k * 0.17) - 0.49,
          -r,
          4.6 - 0.22 * k,
          height * 0.17,
          3.1 - 0.18 * k,
          0.12 * k,
        );
    }
  } else if (i === 0) {
    const ore = strata(0, true);
    for (let j = 0; j < 139; j++) {
      const r = tower - 17 + rng() * 46,
        x = sin((r - tower) * 0.34) * 3.7 + (rng() - 0.5) * 1.33;
      b.add(
        leaf,
        ore,
        0xeab74e,
        x,
        realmFloor(i, x, r) + 0.018,
        -r,
        0.047 + 0.15 * rng(),
        0.028,
        0.34,
        rng() * 0.33,
      );
    }
  }
  b.finish(root, false);
  return veil(root, i, rng);
}
export function climateBand(root) {
  const air = particles(root, false),
    bits = particles(root, true),
    sites = new Map();
  return (i, x, y, r, budget, reset) => {
    if (!sites.has(i)) {
      const groupRoot = group(root);
      sites.set(i, { groupRoot, amount: scenery(groupRoot, i) });
    }
    for (const [j, s] of sites) s.groupRoot.visible = j === i;
    sites.get(i).amount.value = planting[i].weather;
    return { air: air(i, x, y, r, budget, reset), fragments: bits(i, x, y, r, budget, reset) };
  };
}
