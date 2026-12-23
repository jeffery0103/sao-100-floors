import { limb, spreadRoots, fern } from './understory.js';
import {
  T,
  pi,
  tau,
  cos,
  sin,
  group,
  mesh,
  Batch,
  random,
  iron,
  metal,
  matte,
  round,
  leaf,
  ball,
  post,
} from './kit.js';
import { bronze, brass } from './artisan.js';
import { step, gate, R } from './layout.js';
import { noise } from './sky.js';
import { crown, green, spray, barkMap } from './grove.js';

// 石層由世界座標取樣，陡坡不依賴展平 UV。
export function strata(i, instanced = false) {
  const m = new T.MeshStandardMaterial({
    vertexColors: !instanced,
    roughness: i === 0 ? 0.48 : 0.93,
    metalness: i === 0 ? 0.4 : 0,
    side: T.DoubleSide,
  });
  if (i === 2 && instanced) {
    m.bumpMap = barkMap;
    m.bumpScale = 0.23;
  }
  m.customProgramCacheKey = () => 'strata' + i + instanced;
  m.onBeforeCompile = (s) => {
    if (i === 2 && instanced) {
      s.uniforms.grain = { value: barkMap };
      s.fragmentShader = 'uniform sampler2D grain;\n' + s.fragmentShader;
    }
    s.vertexShader =
      'varying vec3 strataPos;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 vec4 rockCoord=vec4(position,1.);
 #ifdef USE_INSTANCING
 rockCoord=instanceMatrix*rockCoord;
 #endif
 strataPos=rockCoord.xyz;`,
      );
    s.fragmentShader =
      'varying vec3 strataPos;\n' +
      noise +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>
 vec2 axis=strataPos.xz+strataPos.y*vec2(.39,1.8);
 float depthLayer=strataPos.y+strataPos.x*.087+strataPos.z*.033+fbm(axis*.039)*3.2;
 float bedding=sin(depthLayer*1.36+fbm(axis*.16)*1.2);
 axis+=vec2(.116,.086)*bedding;
 ${instanced && i === 2 ? 'axis=vec2(3.2*strataPos.x+1.62*strataPos.z,.67*strataPos.y);' : ''}

 float flake=fbm(axis*.29+vec2(fbm(axis*.027),fbm(axis.yx*.12))*1.03);
 float vein=fbm(axis*2.7+flake*1.21);
 float grit=noise(axis*14.);
 float fault=abs(fract(.19*strataPos.y+flake*2.49+vein*.34)-.5);
 float cliff=smoothstep(.43,.89,flake+.28*vein);
 diffuseColor.rgb*=.83+.10*bedding;
 ${
   i === 0 || i === 4
     ? `float drain=fbm(vec2(strataPos.x*.43+strataPos.z*.31+flake*.8,strataPos.y*.086));
 float joint=smoothstep(.39,.487,abs(fract(.38*depthLayer+.086*vein)-.5))*(1.-smoothstep(.31,1.,fwidth(depthLayer)));
 float rubble=noise(axis*4.8+grit*.15);
 diffuseColor.rgb*=mix(vec3(.59,.46,.39),vec3(1.19,1.12,1.07),smoothstep(.19,.79,drain))*(1.-.43*joint);
 diffuseColor.rgb+=vec3(.18,.13,.086)*smoothstep(.54,.82,abs(normalize(cross(dFdx(strataPos),dFdy(strataPos))).y))*rubble;
 `
     : ''
 }
 ${i === 4 ? 'diffuseColor.rgb*=.78+.32*smoothstep(-.19,.47,sin(strataPos.y*1.26+vein));' : ''}
 diffuseColor.rgb*=(.22+.68*cliff+.3*vein+.23*grit)*(.55+.57*smoothstep(.01,.116,fault));
 ${i === 0 ? 'diffuseColor.rgb+=vec3(.63,.32,.018)*pow(vein,4.)+vec3(.127,.062,.012)*cliff*cliff;' : i === 2 ? (instanced ? 'float knot=texture2D(grain,vBumpMapUv*vec2(4.,2.6)).r;float moss=smoothstep(.44,.69,flake*.69+grit*.17+vein*.19);diffuseColor.rgb*=mix(vec3(.52,.47,.39),vec3(.45,1.03,.22),moss)*(.35+2.09*knot);float furrow=fbm(axis*vec2(1.91,.41)+.47*flake);diffuseColor.rgb*=.51+.74*smoothstep(.31,.63,furrow);' : 'diffuseColor.rgb*=vec3(.56,.57,.47)*(.5+.65*grit+vein*.33);') : 'diffuseColor.rgb*=vec3(.96,.74,.57);'}
 `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 #include <normal_fragment_maps>
 normal=normalize(normal+vec3(dFdx(vein),dFdy(vein),0.)*.94);`,
        );
  };
  return m;
}
export function copperRim(g) {
  const b = new Batch();
  for (let k = -92; k <= 6; k++) {
    const a = 4.5 * step + (k * 2.54) / R;
    const p = (x, y, r) => [r * sin(a) + cos(a) * x, y, -r * cos(a) + sin(a) * x];
    for (let y of [0.23, 0.96, 2.04]) {
      b.add(round, bronze, 0x996b46, ...p(1.27, y, R), 0.075, 2.59, 0.075, -a, 0, pi / 2);
      b.add(round, bronze, brass, ...p(0, y, R), 0.161, 0.143, 0.161);
    }
    b.add(round, bronze, 0x83533e, ...p(0, 1.07, R), 0.099, 2.21, 0.099);
    b.add(ball, bronze, brass, ...p(0, 2.22, R), 0.162, 0.099, 0.162);
    b.b(bronze, 0x9f7855, ...p(1.27, -0.3, R + 0.99), 2.58, 0.64, 0.21, -a);
    for (let l = 0; l < 5; l++)
      b.add(ball, metal, iron, ...p(0.24 + 0.5 * l, -0.24, R + 1.113), 0.067, 0.064, 0.058);
    if (k % 4 === 0) {
      b.beam(metal, 0x493c31, p(0, -0.5, R + 1.4), p(0, -46, R + 1.4), 0.62);
      for (let y of [-1, -11, -21, -31]) {
        b.beam(bronze, 0x9c6441, p(0, y, R + 1.27), p(10.16, y - 10, R + 1.27), 0.39);
        b.beam(metal, iron, p(0, y - 10, R + 1.27), p(10.16, y, R + 1.27), 0.37);
        b.beam(bronze, 0x865839, p(0, y, R + 1.27), p(10.16, y, R + 1.27), 0.42);
      }
    }
  }
  b.finish(g, false);
}
export function ancient(g, height) {
  const rng = random(93),
    b = new Batch();
  const bark = strata(2, true),
    bough = new T.CylinderGeometry(0.54, 1, 1, 19, 13);
  const pos = bough.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const angle = Math.atan2(pos.getX(k), pos.getZ(k)),
      h = pos.getY(k);
    const f =
      1 + 0.094 * sin(7 * angle + 1.8 * h) + 0.07 * cos(3 * angle - 2 * h) + 0.44 * Math.pow(0.5 - h, 5);
    pos.setXYZ(k, pos.getX(k) * f, pos.getY(k), pos.getZ(k) * f);
  }
  bough.computeVertexNormals();
  const blade = new T.SphereGeometry(1, 6, 4);
  const vine = new T.SphereGeometry(1, 6, 4);
  for (let j = 0; j < 41; j++) {
    const r = 952 + rng() * 39,
      x = 32 * sin(0.012 * (r - gate)) - 8 - rng() * 4,
      y = height(2, false, x, r) + 12 + rng() * 6;
    const sag = 3 + rng() * 7,
      dx = 14 + rng() * 9,
      dz = rng() * 8 - 4;
    let last = [x, y, -r];
    for (let k = 1; k <= 29; k++) {
      const t = k / 29,
        px = x + dx * t,
        py = y - sag * 4 * t * (1 - t) + sin(t * 19) * 0.24,
        pz = -r + dz * t + 0.45 * sin(t * 8);
      limb(b, bark, 0x554025, last, [px, py, pz], 0.061);
      last = [px, py, pz];
      if (k % 3 === 1) b.add(spray, green, 0x8caa5e, px, py - 0.21, pz, 1.29, 1.38, 0.92, j, 0.41);
      if (k % 7 === 2)
        for (let d = 1; d <= 11; d++) {
          const off = 0.063 * sin(0.64 * d + j);
          b.add(vine, matte, 0x55521c, px + off, py - 0.21 * d, pz, 0.027, 0.165, 0.028);
          b.add(
            blade,
            matte,
            d % 2 ? 0x668623 : 0x42732b,
            px + off + 0.087 * (d % 2 ? 1 : -1),
            py - 0.21 * d,
            pz,
            0.073,
            0.173,
            0.026,
            j,
            0.5,
            d % 2 ? 1 : -1,
          );
        }
    }
  }
  for (let j = 0; j < 21; j++) {
    const r = 945 + (j >> 1) * 5 + rng() * 3;
    const x = (j % 2 ? 1 : -1) * (j === 1 ? 6 : 8 + rng() * 12) + 32 * sin(0.012 * (r - gate));
    const y = height(2, false, x, r) - 1.4;
    const h = 22 + rng() * 28;
    b.add(bough, bark, 0x825733, x, y + h * 0.46, -r, 2.48, h, 2.8, rng(), 0.077, rng() * 0.18 - 0.09);
    spreadRoots(b, bark, x, y + 1.33, -r, 1.1, j);
    for (let k = 0; k < 13; k++) {
      const a = (k * tau) / 13;
      b.add(
        spray,
        green,
        0xcdd394,
        x + cos(a) * 4.33,
        y + 10 + rng() * 5,
        -r + sin(a) * 4.33,
        6.8,
        4.67,
        4,
        a,
        0.83,
      );
    }
    if (j < 10) {
      const tree = group(g, 0, 0, y + 0.8, 0),
        canopy = new Batch();
      crown(canopy, x, -r, 14 + rng() * 7);
      canopy.finish(tree);
    }
  }
  for (let j = 0; j < 37; j++) {
    const r = 975 + rng() * 27,
      x = 32 * sin(0.012 * (r - gate)) + rng() * 36 - 18,
      y = height(2, false, x, r);
    b.add(
      bough,
      bark,
      0x71492e,
      x,
      y + 8.41,
      -r,
      0.54 + rng(),
      21,
      0.96,
      j,
      0.061 * cos(j),
      0.13 * sin(j),
    );
    for (let k = 0; k < 11; k++)
      b.add(
        spray,
        green,
        0x92a469,
        x + rng() * 4 - 2,
        y + rng() * 3,
        -r + 3 * rng(),
        3.5,
        3.2,
        2.47,
        k,
        0.51 * sin(j),
        0.33 * cos(k),
      );
  }
  for (let j = 0; j < 1600; j++) {
    const r = 948 + rng() * 30,
      x = 32 * sin(0.012 * (r - gate)) + (rng() - 0.5) * 11,
      y = height(2, false, x, r);
    const margin = Math.abs(x - 32 * sin(0.012 * (r - gate)));
    const l = 0.18 + rng() * 0.91;
    if (margin > 2.16 && j < 700)
      b.add(
        spray,
        green,
        j % 2 ? 0xb5d081 : 0x809a54,
        x,
        y + 0.26 * l,
        -r,
        1.28 * l,
        1.28 * l,
        l,
        rng() * 6,
        0.46,
        rng() - 0.5,
      );
    else
      b.add(
        blade,
        matte,
        [0x4e371c, 0x9e7532, 0x3b3916][j % 3],
        x,
        y + 0.046,
        -r,
        0.035 + l * 0.05,
        0.018,
        0.072 + l * 0.09,
        j,
        0.12,
        j * 0.1,
      );
  }
  for (let j = 0; j < 410; j++) {
    const r = 944 + rng() * 34,
      x = 32 * sin(0.012 * (r - gate)) + (j % 2 ? 1 : -1) * (1.72 + rng() * 9),
      y = height(2, false, x, r);
    const h = 0.29 + rng() * 0.97;
    fern(b, x, y, -r, h * 1.18, j);
  }
  b.finish(g);
}
