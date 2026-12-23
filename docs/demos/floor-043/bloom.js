import { spreadRoots, fern } from './understory.js';
import { crown, green, spray } from './grove.js';
import { strata } from './frontier.js';
import { T, pi, tau, cos, sin, group, random, Batch, stone, leaf } from './kit.js';
import { step, corner, half } from './layout.js';
import { soil, scuff, soilMark, scuffOrigin } from './wild.js';
import {
  fields,
  trail,
  species,
  locate,
  pitch,
  margin,
  sample,
  inside,
  hash,
  band,
  recipes,
} from './field-plan.js';
import { clock, slots, patches, revision } from './field-events.js';
import { breeze, flow, currentGLSL, currents } from './petal-drift.js';
export { fields };
export const fieldEye = { value: new T.Vector3() };
const palette = species.map((q) => q[1]);
export function footing(id, p) {
  const i = fields.indexOf(id);
  if (i < 0) return null;
  const [x, r] = locate(i, p);
  if (!inside(x, r)) return null;
  return i === 2 && Math.abs(r - 1225) < 1.18
    ? Math.max(soil(i, x, r), 3.33 - 0.62 * ((x - 85 * sin(1225 * 0.009)) / 6.08) ** 2)
    : soil(i, x, r);
}
import { profiles } from './realm-plan.js';
import { nectar } from './nectar.js';
import { flower } from './corolla.js';
export function material(i, shadow = false, realm = -1) {
  const m = shadow
    ? new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
    : new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.78 });
  m.customProgramCacheKey = () => 'field-' + i + '-' + shadow + '-' + realm;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      gardenTime: clock,
      breeze,
      flow,
      fieldEye,
      baseHue: { value: new T.Color(species[i][1]) },
      hue: { value: new T.Color(realm < 0 ? species[i][1] : profiles[realm][3]) },
      paleHue: { value: new T.Color(realm < 0 ? species[i][2] : profiles[realm][4]) },
      deepHue: { value: new T.Color(realm < 0 ? species[i][3] : profiles[realm][5]) },
    });
    s.vertexShader =
      currentGLSL +
      `
 attribute vec4 plot,gene;
 attribute vec3 hurt,organ;
 uniform vec3 hue,fieldEye,baseHue,paleHue,deepHue;
 varying vec4 petal;
 varying vec2 crown;
 mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 ` +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
 #include <beginnormal_vertex>
 objectNormal.xz=turn(gene.x*6.283185)*objectNormal.xz;
 vec2 deflection=vec2(.89,-.456)*current(plot.xz)*(.105+.118*gene.z)+vec2((gene.z-.5)*.39,(gene.x-.5)*.33);
 objectNormal.xz+=objectNormal.y*deflection*clamp(position.y*1.5,0.,1.);
 objectNormal.y-=dot(objectNormal.xz,deflection)*.46;
 `,
        )
        .replace(
          '#include <begin_vertex>',
          `
 #include <begin_vertex>
 vec2 w=plot.xz;
 float d=length(plot.xyz-fieldEye);
 petal=vec4(organ,d);
 float scaleY=.37+gene.y*1.08;
 float h0=${species[i][5].toFixed(3)};
 float head=step(.9,organ.z);
 float f=clamp(position.y/h0,0.,1.);
 float pressure=current(w);
 float age=gardenTime-hurt.x;
 float ratio=age/max(.001,abs(hurt.y));
 float crush=0.,loss=0.,spring=0.;
 vec2 hitDir=vec2(0.);
 if(abs(hurt.y)>.01&&age>0.&&ratio<1.){
  float tread=1.-step(0.,hurt.y);
  float strike=smoothstep(0.,.13+.12*gene.x,age);
  float delay=.35+.18*gene.w-.12*tread;
  float recoil=sin(age*19.)*exp(-5.*age);
  float recover=smoothstep(delay,.93,ratio);
  crush=strike*min(1.,1.-recover+.18*recoil);
  loss=(1.-.8*tread)*smoothstep(.055,.246,age)*(1.-smoothstep(.64+.15*gene.z,1.,ratio));
  spring=.16*sin(12.*recover)*recover*(1.-recover);
  hitDir=vec2(cos(hurt.z),sin(hurt.z));
 }
 // 花冠先收攏，再隨花托抽高逐瓣展開。踩踏時保留花冠。
 vec3 center=vec3(.069,h0,.019);
 ${i === 1 ? 'center=mix(vec3(.052,.49,.013),center,clamp((position.y-.49)/.42,0.,1.));' : ''}
 vec3 delta=position-center;
 float youth=${realm === 1 ? '1.' : 'smoothstep(.065,.275,gene.y)'};
 float open=(.32+.68*youth)*(.83+.17*gene.z)*(1.-loss);
 float flex=dot(delta.xz,gene.xz-.5)*.88;
 transformed.y+=head*(.013*gene.z-.006)*sin(47.*delta.x+21.*gene.x+gene.w*delta.z*116.)*organ.y;
 transformed.y+=head*(flex*open+length(delta.xz)*(.61*(1.-open)+.085*sin(8.*gene.w+flow*3.)));
 transformed.xz=mix(transformed.xz,center.xz+delta.xz*open,head);
 transformed=mix(transformed,center,head*smoothstep(.55,1.,loss));
 float width=(.55+.55*scaleY)*(.82+.32*gene.z)*(1.+.85*smoothstep(11.,24.,d));
 transformed.xz=turn(6.283185*gene.x)*transformed.xz*width;
  ${realm === 1 ? 'transformed.xz*=1.29;transformed.y=mix(.03+.071*position.y,.19+1.35*delta.y,head);scaleY=1.;' : ''}
 float h=max(0.,transformed.y)*scaleY;
 // 花株以根為錨點，側風與撞擊分別作用在彎曲的莖與花頭。
 vec2 windDir=vec2(.89,-.456);
 float whip=(pressure*(.105+.118*gene.z)+.042*breeze*sin(4.7*flow+gene.w*19.+w.x));
 vec2 lean=vec2((gene.z-.5)*.39,(gene.x-.5)*.33)+whip*windDir*(.31+.69*f);
 lean*=1.-.95*crush;
 vec2 fold=hitDir*(.79+.16*gene.y)*crush;
 vec2 offset=(lean+fold*(.65+.35*f))*h;
 vec2 slope=(vec2(mod(plot.w,256.),floor(plot.w/256.))-128.)/96.;
 transformed.y=transformed.y*scaleY*(1.-.39*dot(lean,lean)-crush*(.72+.11*gene.z)+spring);
 transformed.y-=dot(transformed.xz,lean*.78+fold*.33)*f;
 transformed.xz+=offset;
 transformed.y+=dot(slope,transformed.xz)*crush;
 transformed.y-=.014+smoothstep(20.,30.,d)*1.24;
 transformed+=plot.xyz;
 ${realm === 1 ? 'transformed.y+=.019+.018*sin(gardenTime*2.+plot.z*2.+plot.x*.81);transformed.xz+=vec2(.059,-.07)*sin(gardenTime*1.42+plot.x*.7);' : ''}
 ${
   shadow
     ? ''
     : `
 vec3 accent=mix(deepHue,paleHue,gene.w);
 vec3 pigment=mix(hue,accent,.96*abs(2.*gene.w-1.));
 float tissue=1.-step(.1,abs(organ.z-1.));
 vec3 foliage=vec3(.71+.51*gene.w,.78+.32*gene.z,.7+.34*gene.y);
 vColor.rgb*=mix(mix(foliage,vec3(1.),head),pigment/max(baseHue,vec3(.016)),tissue);
 vColor.rgb*=.91+.107*pressure*head;
 vColor.rgb=mix(vColor.rgb,vec3(.11,.082,.019),crush*.56);
 crown=vec2(f,pressure);
 `
 }
 `,
        );
    if (!shadow) {
      s.fragmentShader =
        'varying vec4 petal; varying vec2 crown;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
 float rim=pow(max(0.,1.-abs(normal.z)),2.);
 float closeUp=1.-smoothstep(1.8,5.,petal.w);
 float u=petal.x,v=petal.y;
 float tissue=1.-step(.1,abs(petal.z-1.));
 float line=(u*(.88+.12*v)+.027*sin(v*7.+u*11.))*${i === 2 ? '14.' : '25.'};
 float resolve=1.-smoothstep(.65,3.15,fwidth(line));
 if(tissue>.5){
  float stripe=pow(.5+.5*cos(line),6.);
  float side=pow(.5+.5*cos(line*2.33+v*13.),4.);
  float edges=smoothstep(.84,1.,v)+smoothstep(.85,1.,abs(u));
  outgoingLight*=.91+closeUp*resolve*(.047*sin(line)-.19*stripe-.073*side+.11*edges);
  outgoingLight+=diffuseColor.rgb*(${realm === 3 ? '1.08' : realm === 1 ? '.39' : '.147'}+.31*rim+.067*crown.y);
  outgoingLight+=vec3(.117,.081,.043)*closeUp*rim*rim;
  outgoingLight*=mix(vec3(${i === 3 ? '.54,.22,.09' : '.96,.81,.65'}),vec3(1.),smoothstep(.0,.55,v));
 }else if(petal.z<.2){
  float midrib=1.-smoothstep(.015,.102,abs(u));
  outgoingLight+=diffuseColor.rgb*(.15+.19*rim+.17*midrib*closeUp);
 }
 outgoingLight*=mix(.56,1.,smoothstep(.03,.71,crown.x));
 #include <opaque_fragment>`,
        );
    }
  };
  return m;
}
function tuft(i) {
  const pos = [],
    colors = [],
    idx = [],
    rng = random(239 + i);
  function pt(x, y, z, c, gain) {
    pos.push(x, y, z);
    colors.push(...new T.Color(c).multiplyScalar(gain).toArray());
    return pos.length / 3 - 1;
  }
  for (let j = 0; j < 12; j++) {
    const x = rng() * 1.51 - 0.74,
      z = rng() * 1.48 - 0.74,
      h = (i === 1 ? 0.72 : 0.49) + 0.22 * rng();
    const v = pt(x - 0.068, -0.08, z, 0x475a1b, 0.43);
    pt(x + 0.048, 0.05, z, 0x596f2a, 0.66);
    pt(x + 0.16, h, z + 0.08, 0x88903b, 1);
    idx.push(v, v + 1, v + 2);
    const w = 0.092 + rng() * 0.112,
      c = palette[i],
      y = h + (i === 1 ? 0.21 : 0.03);
    const k = pt(x, y, z, c, 0.71);
    for (let m = 0; m < 5; m++) {
      const a = (tau * m) / 5 + j;
      pt(
        x + w * sin(a),
        y + 0.054 * sin(m * 7 + j) + (i === 1 ? 0.19 * sin(a) : 0),
        z + w * cos(a),
        c,
        0.82 + 0.38 * rng(),
      );
      idx.push(k, k + 1 + m, k + 1 + ((m + 1) % 5));
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const masses = fields.map((_, i) => tuft(i));
const stems = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
stems.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, {
    gardenTime: clock,
    breeze,
    flow,
    soilMark: { value: soilMark },
    scuffOrigin: { value: scuffOrigin },
  });
  s.vertexShader =
    currentGLSL +
    `uniform sampler2D soilMark;uniform vec2 scuffOrigin;
 ` +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `
 #include <begin_vertex>
 vec2 w=instanceMatrix[3].xz;
 float d=length((modelMatrix*instanceMatrix[3]).xyz-cameraPosition);
 float cover=smoothstep(10.,21.,d)*(1.-smoothstep(41.,80.,d));
 vec2 uv=(vec2(w.x,-w.y)-scuffOrigin)/64.+.5;
 if(d<35.&&max(abs(uv.x-.5),abs(uv.y-.5))<.5)cover*=1.-texture2D(soilMark,uv).r;
 transformed.y=position.y*cover-.19*(1.-cover);
 transformed.xz+=cover*position.y*vec2(.21,-.107)*current(w+position.xz);
 `,
    );
};
const farLeaves = new T.PlaneGeometry(1, 1, 2, 2);
function landmark(i, parent) {
  const b = new Batch(),
    rng = random(42);
  if (i < 2) {
    // 潮間帶退至種植邊界以外，岩群按海蝕缺口聚集。
    const rock = strata(4, true),
      rand = random(347 + i);
    for (let n = 0; n < 36; n++) {
      const r = 1131 + 5 * n + rand() * 3,
        side = i ? -1 : 1;
      const length = 1 + 8 * sin(n * 0.813) ** 4;
      for (let k = 0; k < 13; k++) {
        const x = side * ((r - corner) / Math.tan(half) + length * rand());
        const d = rand() * 1.75 + 0.37;
        b.add(
          leaf,
          rock,
          k % 2 ? 0x635340 : 0x897458,
          x,
          -0.19 + rand() * 0.29,
          -r + rand() * 3,
          d,
          0.26 + d * 0.31,
          d * 1.44,
          rand() * 6,
          rand() * 0.3,
          rand() * 0.31,
        );
      }
    }
  }
  if (i !== 2 && i !== 4) {
    const rng = random(778 + i);
    for (let n = 0; n < 610; n++) {
      const r = 1143 + rng() * 23,
        x = trail(i, r) + (n % 2 ? 1 : -1) * ((i === 0 ? 0.77 : 0.39) + (rng() - 0.5) * 0.38),
        size = 0.012 + 0.054 * rng() ** 3;
      b.add(
        leaf,
        stone,
        n % 3 ? 0x907049 : 0xbb976a,
        x,
        soil(i, x, r) + 0.003,
        -r,
        size,
        size * 0.53,
        size * 0.79,
        rng() * 6,
      );
    }
  }
  if (i === 1 || i === 2) {
    const forest = random(303 + i);
    const root = strata(2, true),
      groves = [new Batch(), new Batch(), new Batch()];
    for (let j = 0; j < 9; j++) {
      const r = (i === 1 ? 1155 : 1225) + j * 4.7,
        x = i === 1 ? 6.2 + j * 3.5 + forest() * 3 : -93 - forest() * 5 - j * 3.4;
      const y = soil(i, x, r);
      const s = new Batch();
      const h = (i === 1 ? 14 : 8.5) + forest() * 10;
      crown(s, 0, 0, h);
      spreadRoots(s, root, 0, 0, 0, h * 0.021, j);
      for (let m = 0; m < 12; m++) {
        const a = m * 2.4,
          dx = sin(a) * 2.5,
          dz = cos(a) * 2.5;
        fern(s, dx, soil(i, x + dx, r - dz) - y, dz, 0.62 + forest() * 0.8, m + j);
      }
      for (let n = 0; n < 11; n++) {
        const a = n * 2.41;

        for (let k = 0; k < 4; k++)
          s.add(
            spray,
            green,
            0xa9ba76,
            forest() * 6 - 3,
            forest() * 0.89,
            forest() * 5 - 2,
            1.41,
            1.54,
            1.4,
            k,
            0.71,
            0.27 * sin(n),
          );
      }
      // 三株共享一組實例批次，遠樹的彎曲葉簇改用低細分網格。
      const batch = groves[Math.floor(j / 3)];
      for (const { geo, mat, items } of s.data.values()) {
        const geometry = geo === spray && j >= 3 ? farLeaves : geo;
        const key = geometry.id + '-' + mat.id;
        if (!batch.data.has(key)) batch.data.set(key, { geo: geometry, mat, items: [] });
        const target = batch.data.get(key).items;
        for (const item of items) {
          const e = item[0].elements;
          e[12] += x;
          e[13] += y;
          e[14] -= r;
          target.push(item);
        }
      }
    }
    for (const batch of groves) batch.finish(parent);
  }
  if (i === 2) {
    for (let k = -16; k <= 16; k++) {
      const r = 1225,
        x = 85 * sin(r * 0.009) + k * 0.38,
        y = 3.23 - 0.62 * (k / 16) ** 2;
      for (let m = -1; m <= 1; m++) {
        b.b(
          stone,
          [0x947d5a, 0xb0a183, 0x8d7860, 0xa1977b][(k + m + 20) % 4],
          x,
          y,
          -r + m * 0.766,
          0.373,
          0.23,
          0.754,
          0,
          0,
          -k * 0.013,
        );
      }
      for (const s of [-1, 1]) {
        b.b(stone, 0x716552, x, y - 0.22, -r + s * 0.98, 0.414, 0.29, 0.28, 0, 0, -k * 0.013);
        b.b(stone, 0x948164, x, y + 0.15, -r + s * 1.055, 0.365, 0.086, 0.193, 0, 0, -k * 0.013);
      }
    }
    for (let k = 0; k < 530; k++) {
      let r = 1217 + rng() * 48,
        x = 85 * sin(0.009 * r) + (k % 2 ? 1 : -1) * (2.65 + rng() * 1.66);
      b.add(
        leaf,
        stone,
        k % 4 ? 0x595947 : 0xb1a071,
        x,
        2.21,
        -r,
        0.13 + rng() * 0.34,
        rng() * 0.225,
        0.24,
        rng() * 6,
      );
    }
  }
  if (i === 4) {
    // 乾砌牆沿等高線鋪短石，層與層錯縫，頂面留苔斑。
    const rock = strata(4, true),
      blocks = [0xbc9968, 0x907249, 0x7b5e45, 0x9b8260];
    const shapes = blocks.map((_, j) => {
      const geo = new T.IcosahedronGeometry(1, 1),
        attr = geo.attributes.position;
      const face = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.49);
      for (let n = 0; n < attr.count; n++) {
        const x = attr.getX(n),
          y = attr.getY(n),
          z = attr.getZ(n);
        const f = 1 + 0.12 * sin(x * 7 + y * 11 + z * 4 + j);
        attr.setXYZ(n, face(x) * f, face(y) * f, face(z) * f);
      }
      geo.computeVertexNormals();
      return geo;
    });
    for (let h = 0; h < 5; h++) {
      let r = 1147.36 + (h % 2) * 0.24;
      while (r < 1180) {
        const len = 0.18 + 0.18 * rng(),
          x = 1.93 + (r - 1147.4) / 6 + 0.17 * sin(0.647 * (r - 1147.4)),
          y = soil(i, x, r) + 0.166 * h;
        b.add(
          shapes[Math.floor(rng() * 4)],
          rock,
          blocks[Math.floor(rng() * 4)],
          x + 0.04 * sin(9 * r),
          y,
          -r,
          0.26 + 0.051 * rng(),
          0.114,
          len + 0.045,
          -0.16,
          0.21 * rng() - 0.105,
          0.18 * rng() - 0.09,
        );
        if (rng() < 0.46) b.add(leaf, stone, 0x858042, x - 0.217, y + 0.058, -r, 0.063, 0.053, 0.13);
        r += len * 1.88;
      }
    }
  }
  b.finish(parent);
}

// 每株 32 位元組，位置與基因只在換地塊時傳輸，碰撞時間獨立更新。
export function layer(level, capacity) {
  const data = (type, norm = false) =>
    new T.InstancedBufferAttribute(new type(capacity * 4), 4, norm).setUsage(T.DynamicDrawUsage);
  const plot = data(Float32Array),
    gene = data(Uint8Array, true),
    hurt = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
      T.DynamicDrawUsage,
    );
  let geo, mesh;
  const batch = {
    plot,
    gene,
    hurt,
    n: 0,
    mount(parent, i, m, depth, water = false) {
      if (mesh) {
        parent.remove(mesh);
        geo.dispose();
      }
      const shape = flower(i, level);
      if (water) {
        const { position, organ, color } = shape.attributes;
        for (let j = 0; j < position.count; j++) {
          if (organ.getZ(j) > 0.1) continue;
          const x = position.getX(j),
            z = position.getZ(j);
          const t = organ.getX(j);
          position.setXYZ(j, x + z * t * 0.26, position.getY(j), z - x * t * 0.26);
          color.setXYZ(j, 0.018, 0.147 + 0.098 * organ.getY(j), 0.072);
        }
        shape.computeVertexNormals();
      }
      geo = new T.InstancedBufferGeometry();
      for (const [k, a] of Object.entries(shape.attributes)) geo.setAttribute(k, a);
      geo.setIndex(shape.index);
      geo.setAttribute('plot', plot);
      geo.setAttribute('gene', gene);
      geo.setAttribute('hurt', hurt);
      mesh = new T.Mesh(geo, m);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = level >= 2;
      mesh.customDepthMaterial = depth;
      parent.add(mesh);
    },
    commit(budget) {
      mesh.castShadow = level >= 2 && budget > 0.75;
      geo.instanceCount = this.n;
      for (const a of [plot, gene, hurt]) {
        a.clearUpdateRanges();
        if (this.n) a.addUpdateRange(0, this.n * a.itemSize);
        a.needsUpdate = true;
      }
    },
  };
  return batch;
}
export function setMark(b, j, v) {
  if (v) b.hurt.setXYZ(j, v.start, v.kind === 'step' ? -v.life : v.life, v.angle);
  else b.hurt.setXYZ(j, 0, 0, 0);
}
const spacing = 1.65;
// 鏡頭後方保留轉身和行走的餘量，俯瞰時不做水平視角裁剪。
export function windowOf(camera, i, offset = 0.5) {
  const a = camera.rotation.y + (i + offset) * step;
  const half = Math.atan(1 / camera.projectionMatrix.elements[0]);
  const wide = Math.abs(camera.rotation.x) + Math.atan(1 / camera.projectionMatrix.elements[5]) > 1.48;
  return {
    a,
    dx: -sin(a),
    dr: cos(a),
    angle: wide ? -1 : cos(Math.min(pi, half + 0.42 + Math.abs(camera.rotation.x) * 0.53)),
  };
}
export function culled(view, x, r, dist, guard) {
  return view.angle > -1 && x * view.dx + r * view.dr + guard < view.angle * Math.sqrt(dist);
}
function fringe(parent) {
  let mesh;
  const tmp = new T.Object3D(),
    color = new T.Color();
  return (i, x, r, budget, view) => {
    if (!mesh || mesh.geometry !== masses[i]) {
      if (mesh) {
        mesh.dispose();
        parent.remove(mesh);
      }
      mesh = new T.InstancedMesh(masses[i], stems, 8500);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    let n = 0;
    const a = Math.floor(x / spacing),
      d = Math.floor(r / spacing);
    const range = budget < 0.75 ? 66 : 84;
    for (let u = a - 52; u <= a + 52; u++)
      for (let v = d - 52; v <= d + 52; v++) {
        const bits = hash(u, v, i + 64),
          px = (u + (bits & 255) / 256) * spacing,
          pr = (v + ((bits >> 8) & 255) / 256) * spacing;
        const dist = (px - x) ** 2 + (pr - r) ** 2;
        if (
          dist < 100 ||
          dist > range * range ||
          culled(view, px - x, pr - r, dist, 8.2) ||
          margin(i, px, pr) < 0.64
        )
          continue;
        const mass = band(i, px, pr),
          chance = (bits >>> 24) / 256;
        if (chance > recipes[i].density * (0.79 + mass * 0.17) || n >= mesh.instanceMatrix.count)
          continue;
        const size = 1.04 + ((bits >>> 16) & 255) * 0.0015;
        tmp.position.set(px, soil(i, px, pr), -pr);
        tmp.rotation.set(0, bits * 0.002, 0);
        tmp.scale.set(size, (0.91 + 0.18 * mass + 0.16 * chance) * recipes[i].height, size);
        tmp.updateMatrix();
        mesh.setMatrixAt(n, tmp.matrix);
        mesh.setColorAt(n++, color.setRGB(0.94 + 0.21 * mass, 0.92 + 0.12 * mass, 0.92 - 0.16 * mass));
      }
    mesh.count = n;
    if (n)
      for (const a of [mesh.instanceMatrix, mesh.instanceColor]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * a.itemSize);
        a.needsUpdate = true;
      }
    return n;
  };
}
export function meadows(scene) {
  const root = group(scene),
    sites = new Map(),
    visible = new Map(),
    tiles = new Map();
  const layers = [layer(0, 14500), layer(1, 11200), layer(2, 2120), layer(3, 520)];
  const butterfly = nectar(root),
    sprayWind = currents(root),
    middle = fringe(root);
  let current = -1,
    anchorX = 0,
    anchorR = 0,
    quality = -1,
    lastScuff = -1,
    stamp = -1,
    scuffed = false;
  let oldX = Infinity,
    oldR = 0,
    swaths = 0,
    refresh = 0;
  const stats = {};
  const materialSets = new Map();
  function tile(i, u, v) {
    const id = u * 8192 + v;
    if (tiles.has(id)) return tiles.get(id);
    const cells = [];
    for (let a = u * 20; a < u * 20 + 20; a++)
      for (let d = v * 20; d < v * 20 + 20; d++) {
        const p = {};
        if (!sample(i, a, d, p)) continue;
        p.h = soil(i, p.x, p.r);
        cells.push(p);
      }
    if (tiles.size >= 240) tiles.delete(tiles.keys().next().value);
    tiles.set(id, cells);
    return cells;
  }
  function populate(i, x, r, budget, view) {
    refresh++;
    visible.clear();
    anchorX = x;
    anchorR = r;
    const a = Math.floor(x / (20 * pitch)),
      d = Math.floor(r / (20 * pitch)),
      limit = budget < 0.75 ? 23 : 30;
    for (const b of layers) b.n = 0;
    const radius = budget < 0.75 ? 6 : 7;
    for (let u = a - radius; u <= a + radius; u++)
      for (let v = d - radius; v <= d + radius; v++) {
        if ((u - a) ** 2 + (v - d) ** 2 > (radius + 1) ** 2) continue;
        const dx = (u + 0.5) * 20 * pitch - x,
          dr = (v + 0.5) * 20 * pitch - r;
        if (culled(view, dx, dr, dx * dx + dr * dr, 9.9)) continue;
        for (const p of tile(i, u, v)) {
          const ds = (p.x - x) ** 2 + (p.r - r) ** 2,
            n = p.gene,
            coin = ((n >>> 8) & 255) / 256;
          if (ds > limit * limit || culled(view, p.x - x, p.r - r, ds, 3.36)) continue;
          const l =
            ds < (2.5 + 3.25 * coin) * budget * budget
              ? 3
              : ds < (10 + 12 * coin) * budget * budget
                ? 2
                : ds < (80 + 85 * coin) * budget
                  ? 1
                  : 0;
          if (!l && ((n >>> 16) & 255) / 256 > budget * (0.15 + 0.79 * Math.max(0, 1 - ds / 445)))
            continue;
          const b = layers[l],
            j = b.n;
          if (j >= b.plot.count) continue;
          if (p.gradient === undefined) {
            const encode = (s) => Math.max(0, Math.min(255, 128 + Math.round(s * 96)));
            p.gradient = encode(soil(i, p.x + 1, p.r) - p.h) + 256 * encode(soil(i, p.x, p.r - 1) - p.h);
          }
          b.plot.setXYZW(j, p.x, p.h, -p.r, p.gradient);
          const g = b.gene.array,
            k = j * 4;
          g[k] = (n >>> 16) & 255;
          g[k + 1] = Math.max(0, Math.min(255, Math.round((p.size - 0.37) * 236)));
          g[k + 2] = n >>> 24;
          g[k + 3] = p.tone;
          setMark(b, j, patches[i].get(p.id));
          visible.set(p.id, j * 4 + l);
          b.n++;
        }
      }
    for (const b of layers) b.commit(budget);
    stats.individual = layers.reduce((n, b) => n + b.n, 0);
    stats.macro = layers[3].n;
    stats.near = layers[2].n + stats.macro;
    stats.cacheTiles = tiles.size;
    stats.uploadBytes = 32 * stats.individual;
    stats.rebuilds = refresh;
  }
  let cone;
  return Object.assign(
    (p, id, budget = 1, night = false, camera) => {
      const i = id === 'E01' ? 4 : fields.indexOf(id);
      root.visible = i !== -1;
      if (!root.visible) return;
      const [x, r] = locate(i, p);
      fieldEye.value.set(x, p.y, -r);
      if (i !== current) {
        if (!materialSets.has(i)) materialSets.set(i, [material(i), material(i, true)]);
        for (const b of layers) b.mount(root, i, ...materialSets.get(i));
        root.rotation.y = -(i + 0.5) * step;
        if (!sites.has(i)) {
          const g = group(root);
          landmark(i, g);
          sites.set(i, g);
        }
        for (const [k, g] of sites) g.visible = k === i;
        tiles.clear();
        current = i;
        quality = -1;
      }
      const view = windowOf(camera, i);
      const turned =
        quality < 0 || !cone || Math.abs(cone.a - view.a) > 0.31 || view.angle < cone.angle - 0.06;
      if (turned) cone = view;
      const rebuild =
        turned ||
        quality !== budget ||
        stamp !== revision ||
        Math.hypot(x - anchorX, r - anchorR) > 1.12;
      const dirty = slots[i];
      if (turned || quality !== budget || Math.hypot(x - oldX, r - oldR) > 6) {
        swaths = middle(i, x, r, budget, cone);
        oldX = x;
        oldR = r;
      }
      if (rebuild) populate(i, x, r, budget, cone);
      else if (dirty.size) {
        for (const b of layers) {
          b.low = Infinity;
          b.high = -1;
        }
        for (const k of dirty) {
          const ref = visible.get(k);
          if (ref === undefined) continue;
          const b = layers[ref % 4],
            j = ref >> 2;
          setMark(b, j, patches[i].get(k));
          b.low = Math.min(b.low, j);
          b.high = Math.max(b.high, j);
        }
        for (const b of layers)
          if (b.high >= 0) {
            b.hurt.addUpdateRange(b.low * 3, (b.high - b.low + 1) * 3);
            b.hurt.needsUpdate = true;
          }
      }
      if (rebuild || ((scuffed || patches[i].size) && clock.value - lastScuff > 0.13)) {
        scuff(i, anchorX, anchorR, patches[i], clock.value);
        lastScuff = clock.value;
        scuffed = patches[i].size > 0;
      }
      dirty.clear();
      stamp = revision;
      quality = budget;
      Object.assign(stats, sprayWind(i, x, p.y, r, budget, night), {
        swaths,
        budget,
        field: fields[i],
        butterfly: butterfly.update(i, x, p.y, r, night),
      });
    },
    {
      stats,
      invite() {
        return root.visible && stats.butterfly?.available ? butterfly.invite() : 0;
      },
      invalidate() {
        tiles.clear();
        quality = -1;
      },
    },
  );
}
