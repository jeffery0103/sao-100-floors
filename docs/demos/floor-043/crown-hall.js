import {
  T,
  pi,
  tau,
  sin,
  cos,
  group,
  mesh,
  Batch,
  emblem,
  metal,
  matte,
  iron,
  round,
  ball,
  ring,
  random,
} from './kit.js';
import { paint, disk, bronze, brass, limestone, azur, pipe } from './artisan.js';
import { step, tower } from './layout.js';
import { floor } from './flight.js';
import { makeShell } from './hatch-shell.js';

export const phases = [
  ['圓廳', 'Hall'],
  ['Ⅰ 赤銅', 'Ⅰ Copper'],
  ['Ⅱ 霜銀', 'Ⅱ Silver'],
  ['Ⅲ 雙翼', 'Ⅲ Twin wings'],
  ['黑蛋', 'Black egg'],
  ['黑白蛋', 'Two-tone egg'],
];
const palette = [0xffc43b, 0x35bffc, 0x73da61, 0xff491e, 0xd48756];
const ink = 0x3b2821,
  stone = 0xf3d4ae;
function arch(b, x, y, z, r, h, fill, color, depth) {
  b.b(fill, color, x, y + h / 2, z, 2 * r, h, depth);
  b.add(round, fill, color, x, y + h, z, r, depth, r, 0, pi / 2);
  for (let s of [-1, 1]) b.b(limestone, stone, x + (r + 0.23) * s, y + h / 2, z + 0.15, 0.46, h, 0.64);
  for (let k = 0; k < 19; k++) {
    let a = (pi * (k + 0.5)) / 19;
    b.b(
      limestone,
      k === 9 ? 0xffe3b9 : 0xdaba94,
      x + cos(a) * (r + 0.24),
      y + h + sin(a) * (r + 0.24),
      z + 0.15,
      0.505,
      ((r + 0.28) * pi) / 19,
      0.73,
      0,
      0,
      a,
    );
  }
}
function shaft(root, x, z, y, width) {
  const mat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `varying vec2 p; void main(){p=uv;float s=1.-uv.y;vec3 q=vec3(s*17.,-s*13.,s*4.5)+(uv.x-.5)*vec3(1.7,1.,1.)*(1.+s*2.6);gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}`,
    fragmentShader: `varying vec2 p;void main(){float f=pow(max(0.,sin(3.14159*p.x)),2.)*smoothstep(.02,.74,p.y)*(.92+.067*sin(p.x*74.)+.027*cos(p.x*133.));gl_FragColor=vec4(1.,.678,.345,f*.47);}`,
  });
  const o = mesh(root, new T.PlaneGeometry(width, 1), mat, x, y, z);
  o.frustumCulled = false;
  return mat;
}
function doors(root) {
  const g = group(root, 0, 0, 0, -23.47),
    b = new Batch();
  const shape = new T.Shape();
  shape.moveTo(-6.65, 0);
  shape.lineTo(-4.18, 0);
  shape.lineTo(-4.18, 8.5);
  shape.absarc(0, 8.5, 4.18, pi, 0, true);
  shape.lineTo(4.18, 0);
  shape.lineTo(6.65, 0);
  shape.lineTo(6.65, 22);
  shape.lineTo(-6.65, 22);
  shape.closePath();
  b.add(
    new T.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }),
    limestone,
    stone,
    0,
    0,
    -1,
    1,
    1,
    1,
  );
  for (let s of [-1, 1]) {
    b.b(limestone, stone, 4.54 * s, 4.25, 0.1, 0.71, 8.5, 0.89);
    b.b(bronze, brass, 4.22 * s, 4.25, 0.56, 0.09, 8.5, 0.123);
    b.b(limestone, 0x846645, s * 4.62, 5, -7, 0.91, 12, 14);
  }
  for (let j = 0; j < 35; j++) {
    const a = (pi * (j + 0.5)) / 35;
    b.b(
      limestone,
      j % 3 ? 0xe5c6a5 : 0xffddad,
      4.61 * cos(a),
      8.5 + 4.61 * sin(a),
      0.14,
      1.02,
      0.43,
      1,
      0,
      0,
      a,
    );
    b.b(bronze, brass, 4.21 * cos(a), 8.5 + 4.21 * sin(a), 0.56, 0.099, 0.39, 0.129, 0, 0, a);
  }
  b.b(matte, 0x181310, 0, 9, -14, 15, 18, 0.86);
  for (let j = 0; j < 41; j++) {
    const ang = Math.max(0, j - 13) * 0.046;
    let x = 4.6 * (1 - cos(ang)),
      z = -0.15 - 0.34 * j;
    b.b(limestone, j % 2 ? 0x907353 : 0xb4997d, x, 0.213 * j - 0.115, z, 8.36, 0.23, 0.51, -ang * 0.37);
    b.b(metal, iron, x, 0.213 * j - 0.037, z + 0.247, 8.16, 0.069, 0.066, -ang * 0.37);
  }
  b.finish(g);
  const leaves = [];
  for (let s of [-1, 1]) {
    const hinge = group(g, 0, s * 4.17, 0, 0.04);
    leaves.push(hinge);
    for (let k = 0; k < 17; k++) {
      const dx = (k + 0.5) * 0.245,
        h = 8.5 + Math.sqrt(4.18 ** 2 - (4.17 - dx) ** 2);
      b.b(bronze, k % 2 ? 0x754525 : 0x875430, -s * dx, h * 0.5, 0, 0.251, h, 0.48);
      if (k % 2 === 0)
        for (let j = 0; j < 8; j++)
          b.add(ball, metal, brass, -s * dx, 0.63 + j, 0.26, 0.041, 0.042, 0.024);
    }
    for (let y of [0.49, 2.13, 4.94, 7.71, 9.44]) {
      b.b(metal, iron, -2.31 * s, y, 0.296, 3.56, 0.154, 0.11);
      b.add(round, bronze, brass, -0.19 * s, y, 0.32, 0.203, 0.68, 0.195);
      for (let k = 1; k <= 6; k++)
        b.add(ball, bronze, brass, -s * k * 0.601, y, 0.374, 0.056, 0.056, 0.037);
    }
    b.b(bronze, brass, -4.089 * s, 6.23, 0.26, 0.133, 12.42, 0.078);
    b.finish(hinge);
  }
  const glow = new T.PointLight(0xffcc80, 31, 17);
  glow.position.set(-1, 6, -5);
  g.add(glow);
  return (open) => {
    leaves.forEach((o, i) => (o.rotation.y = (i ? 1 : -1) * (open ? 1.833 : 0)));
    glow.visible = open;
  };
}
// 48 米圓廳。五條槽各自終止於母版紋章，未連成星形。
export function crownHall(scene) {
  const axis = group(scene, -step),
    root = group(axis, 0, 0, floor, -tower);
  const b = new Batch(),
    rand = random(43097);
  const marble = paint('hallTravertine', 9.2, 0.33, 0.14, { nx: 7, ny: 8, depth: 0.042 });
  const shine = marble.onBeforeCompile;
  const mood = { value: 0 };
  marble.onBeforeCompile = (s) => {
    shine(s);
    s.uniforms.stage = mood;
    s.fragmentShader =
      'uniform float stage;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec2 p=vMapUv*9.2;
    float veins=texture2D(map,vMapUv*.28).r;
    float gleam=pow(.5+.5*cos((p.y+.29*p.x+1.4*veins)*1.15),12.);
    float spill=smoothstep(16.,23.,length(p));
    float ribs=.5+.5*cos(atan(p.x,p.y)*20.);
    outgoingLight+=vec3(1.,.62,.25)*gleam*max(0.,.42-p.x*.04)*(.14+veins*.59);
    outgoingLight*=1.-.3*spill;
    if(stage>.5){
      vec3 warm=vec3(1.,.143,.019),cool=vec3(.19,.56,1.);
      vec3 hue=stage>2.5?mix(warm,cool,smoothstep(-2.,2.,p.x)):stage>1.5?cool:warm;
      outgoingLight=mix(outgoingLight,outgoingLight*hue*1.47,.44);
      outgoingLight+=hue*(.09+.62*ribs)*spill*.77;
    }
    #include <opaque_fragment>`,
      );
  };
  const lamp = new T.MeshBasicMaterial({ color: new T.Color(3.5, 2.7, 1.6) });
  const lines = palette.map(
    (c) =>
      new T.MeshStandardMaterial({ color: 0xb47b42, emissive: c, metalness: 0.68, roughness: 0.43 }),
  );
  const crests = [],
    rays = [];
  b.add(disk, marble, 0xecd3bc, 0, -0.49, 0, 24, 0.98, 24);
  const circle = (r, y, size, material, color) =>
    b.add(new T.TorusGeometry(r, size, 7, 156), material, color, 0, y, 0, 1, 1, 1, 0, pi / 2);
  // 細碎石鑲邊、氧化鉚頭和交錯晶粒。保持五槽各自終止。
  for (let k = 0; k < 312; k++) {
    const a = ((k + 0.5) * tau) / 312;
    b.b(
      k % 6 === 0 ? bronze : limestone,
      k % 6 === 0 ? 0xaa7d43 : k % 2 ? 0xb29171 : 0x99816b,
      21.46 * sin(a),
      0.011,
      -21.46 * cos(a),
      0.41,
      0.034,
      1.36,
      -a,
    );
    if (k % 2 === 0)
      b.add(ball, bronze, 0xb88952, 21.46 * sin(a), 0.037, -21.46 * cos(a), 0.054, 0.038, 0.054);
  }
  for (let r of [1.27, 1.48, 20.54, 20.73, 22.24, 23.6]) circle(r, 0.018, 0.035, bronze, brass);
  for (let i = 0; i < 5; i++) {
    const a = step * i,
      x = sin(a),
      z = -cos(a),
      r = 17.65;
    b.b(bronze, ink, x * 8.16, 0.014, z * 8.16, 0.64, 0.033, 16.18, -a);
    b.b(lines[i], 0xffd29b, x * 8.24, 0.038, z * 8.24, 0.38, 0.032, 15.47, -a);
    for (let j = 0; j < 98; j++)
      b.b(
        bronze,
        0x906036,
        x * (1.4 + j * 0.144),
        0.056,
        z * (1.4 + j * 0.144),
        0.356,
        0.031,
        0.031,
        -a,
      );
    for (let sign of [-1, 1])
      b.b(
        bronze,
        brass,
        x * 8.16 + sign * 0.307 * cos(a),
        0.06,
        z * 8.16 + sign * 0.307 * sin(a),
        0.062,
        0.069,
        16.22,
        -a,
      );
    for (let k = 0; k < 3; k++)
      b.add(
        disk,
        bronze,
        k % 2 ? ink : brass,
        x * r,
        0.046 + k * 0.032,
        z * r,
        2.66 - k * 0.126,
        0.074,
        2.66 - k * 0.126,
      );
    const crest = emblem(root, i, x * r, 0.188, z * r, 1.842, true, true);
    crest.emissiveMap = crest.map;
    crest.emissive.set(0xffffff);
    crests.push(crest);
    for (let j = 0; j < 32; j++)
      b.add(
        ball,
        metal,
        brass,
        x * r + 2.47 * sin((tau * j) / 32),
        0.155,
        z * r + 2.47 * cos((tau * j) / 32),
        0.054,
        0.04,
        0.054,
      );
  }
  for (let j = 0; j < 3; j++)
    b.add(
      disk,
      bronze,
      j === 1 ? ink : brass,
      0,
      0.064 + j * 0.036,
      0,
      1.31 - j * 0.106,
      0.064,
      1.31 - j * 0.106,
    );
  for (let j = 0; j < 40; j++) {
    const a = (tau * j) / 40;
    b.b(bronze, 0x65402a, 0.8 * sin(a), 0.174, 0.8 * cos(a), 0.029, 0.027, 0.61, a);
  }
  b.finish(root, false);
  const openDoor = doors(root);
  const lights = [];
  const accent = [0, 1].map(
    () => new T.MeshStandardMaterial({ color: 0xac7c51, metalness: 0.65, roughness: 0.32 }),
  );
  const cutaway = group(root);
  for (let j = -12; j <= 13; j++) {
    const a = (j * pi) / 13;
    if (!j) continue;
    const g = group(Math.abs(j) > 10 ? cutaway : root, -a, 23.86 * sin(a), 0, -23.86 * cos(a));
    const m = accent[+(j > 0)];
    b.b(limestone, 0xd6b895, 0, 11, -0.64, 6.12, 22, 1.24);
    for (let k = 0; k < 10; k++) {
      const x = (k - 4.5) * 0.56;
      b.b(limestone, k % 3 ? 0xccb297 : 0xbba086, x, 0.86, 0.165, 0.534, 1.05, 0.266);
      b.b(bronze, brass, x, 1.33, 0.315, 0.476, 0.052, 0.059);
    }
    for (let y of [0.37, 1.48, 13.84, 15.41, 18.26, 20]) {
      b.b(limestone, 0xbba185, 0, y, 0.14, 6.11, 0.286, 0.49);
      b.b(bronze, brass, 0, y + 0.175, 0.38, 6.02, 0.069, 0.1);
    }
    if (Math.abs(j) > 1) arch(b, 0, 4.12, 0.082, 0.64, 5.54, lamp, 0xfff6db, 0.18);
    const x = 2.868;
    b.add(round, limestone, 0xc7a480, x, 9.4, 0.26, 0.506, 18.8, 0.506);
    b.add(round, metal, 0x544135, x, 9.4, 0.66, 0.199, 18.8, 0.205);
    for (let y of [0.47, 1.64, 2.22, 7.51, 13.64, 14.81, 17.24]) {
      b.add(round, bronze, brass, x, y, 0.29, 0.651, 0.208, 0.651);
      if (y === 1.64 || y === 13.64)
        for (let k = -4; k <= 4; k++)
          b.add(
            ball,
            bronze,
            brass,
            x + 0.52 * sin(k * 0.34),
            y + 0.47,
            0.29 + 0.52 * cos(k * 0.34),
            0.091,
            0.275,
            0.12,
            0,
            0,
            0.42 * sin(k),
          );
      b.add(round, m, 0xffe5bd, x, y + 0.195, 0.29, 0.616, 0.21, 0.616);
      for (let k = -3; k <= 3; k++)
        b.add(
          ball,
          bronze,
          brass,
          x + 0.652 * sin(k * 0.48),
          y + 0.193,
          0.29 + 0.652 * cos(k * 0.48),
          0.065,
          0.065,
          0.065,
        );
    }
    b.finish(g, false);
    if (j <= -2 && j >= -7) rays.push(shaft(root, 22.6 * sin(a), -22.6 * cos(a), 9.74, 1));
  }
  b.add(disk, limestone, 0x604c36, 0, 20.7, 0, 25, 0.85, 25);
  for (let k = 0; k < 26; k++) {
    const a = (tau * k) / 26;
    b.b(metal, iron, 12 * sin(a), 20.06, 12 * cos(a), 0.29, 0.55, 24, a);
  }
  b.finish(root, false);
  for (let j = 0; j < 10; j++) {
    const a = ((j + 0.5) * tau) / 10,
      l = new T.PointLight(0xffbf75, 37, 18, 1.82);
    l.position.set(sin(a) * 20, 4, -cos(a) * 20);
    root.add(l);
    lights.push(l);
  }
  // 外圈相位構件不侵入五條銅槽。左右羽片分組，第三階段使用兩套金屬色。
  const fans = group(root),
    rows = [];
  const foil = [0, 1].map(
    () => new T.MeshStandardMaterial({ metalness: 0.54, roughness: 0.29, side: T.DoubleSide }),
  );
  const wing = new T.Shape();
  wing.moveTo(0, 0);
  wing.bezierCurveTo(-1.3, 3, -1.06, 5.54, 0, 9.8);
  wing.bezierCurveTo(0.33, 5, 1.33, 2.34, 0, 0);
  const blade = new T.ExtrudeGeometry(wing, {
    depth: 0.18,
    bevelThickness: 0.061,
    bevelSize: 0.046,
    bevelSegments: 2,
    curveSegments: 12,
  });
  // 鉤形翼骨與羽形翼列共享固定座，切換時不改變地面位置。
  const claw = new T.Shape();
  claw.moveTo(-0.35, 0);
  claw.bezierCurveTo(-1.31, 3.53, -2.22, 6.14, -0.58, 10.56);
  claw.bezierCurveTo(-0.35, 8.8, 0.02, 8.16, 0.53, 7.3);
  claw.lineTo(0.16, 7.42);
  claw.lineTo(0.99, 5.33);
  claw.lineTo(0.37, 5.84);
  claw.lineTo(0.97, 3.86);
  claw.lineTo(0.48, 4.27);
  claw.bezierCurveTo(1.07, 3.34, 0.71, 1.2, 0.28, 0);
  claw.closePath();
  const talon = new T.ExtrudeGeometry(claw, {
    depth: 0.29,
    bevelThickness: 0.081,
    bevelSize: 0.047,
    curveSegments: 12,
  });
  const spine = new T.CylinderGeometry(0.022, 0.069, 1, 6);
  for (let s of [-1, 1])
    for (let j = 0; j < 4; j++) {
      const a = s * (0.387 + 0.483 * j),
        g = group(fans, -a, 22.04 * sin(a), 0.22, -22.04 * cos(a));
      const crimson = group(g),
        pearl = group(g);
      rows.push({ crimson, pearl, s, j });
      for (let k = -2; k <= 2; k++) {
        const angle = -k * 0.22;
        const h = (1.1 - Math.abs(k) * 0.205) * (j % 2 ? 0.92 : 1.1);
        b.add(talon, foil[+(s > 0)], 0xffffff, k * 0.39, 0.61, -0.24, 1.01, h, 1, 0, -0.008, angle);
        b.add(
          spine,
          accent[+(s > 0)],
          0xffc382,
          k * 0.39 - sin(angle) * h * 3.98,
          0.61 + cos(angle) * h * 3.98,
          0.236,
          0.97,
          8 * h,
          1,
          0,
          -0.008,
          angle,
        );
        const x = k * 0.39 - sin(angle) * h * 6.08,
          y = 0.61 + cos(angle) * h * 6.08;
        b.add(ball, accent[+(s > 0)], 0xff5424, x, y, 0.26, 0.137, 0.44, 0.114, 0, 0, angle);
      }
      b.finish(crimson);
      for (let k = -3; k <= 3; k++) {
        const z = 0.068 * (3 - Math.abs(k)),
          height = 1.32 - Math.abs(k) * 0.189;
        b.add(blade, foil[+(s > 0)], 0xffffff, k * 0.16, 0, z, 0.76, height, 1, 0, -0.066, -k * 0.119);
        b.beam(
          accent[+(s > 0)],
          brass,
          [k * 0.16, 0.2, z + 0.34],
          [k * 0.16 + sin(k * 0.119) * height * 8.96, cos(k * 0.119) * height * 8.96, z + 0.84],
          0.078,
        );
      }
      b.finish(pearl);
      for (let k = -1; k <= 1; k++) {
        b.add(
          new T.TorusGeometry(1.54 + Math.abs(k) * 0.17, 0.032, 6, 48),
          bronze,
          brass,
          0,
          1.5,
          0.48,
          1,
          1,
          1,
          0,
          0,
          k * 0.24,
        );
      }
      for (let k = 0; k < 10; k++) {
        const angle = (k * tau) / 10;
        b.add(
          ball,
          bronze,
          brass,
          1.56 * cos(angle),
          1.5 + 1.56 * sin(angle),
          0.53,
          0.091,
          0.091,
          0.091,
        );
      }
      b.add(round, bronze, brass, 0, 0.57, 0, 1.12, 1.2, 1.12);
      b.finish(g);
    }
  let shell;
  return (active, phase, open, p, egg) => {
    axis.visible = active;
    if (!active) return;
    cutaway.visible = p.x * sin(step) - p.z * cos(step) > tower - 21;
    openDoor(open);
    if (egg) shell ??= makeShell(root);
    if (shell) shell(egg);
    mood.value = phase;
    for (const { crimson, pearl, s, j } of rows) {
      crimson.visible = phase === 1 || (phase === 3 && s < 0);
      pearl.visible = !crimson.visible;
      pearl.scale.set(1.12, j % 2 ? 0.78 : 1, 1);
      pearl.rotation.z = s * 0.074;
    }
    fans.visible = phase > 0;
    for (let k = 0; k < 2; k++) {
      const hot = phase === 1 || (phase >= 3 && !k);
      foil[k].color.set(hot ? 0x381523 : 0xddeafa);
      foil[k].emissive.set(hot ? 0x7f1008 : 0x74bdfc);
      foil[k].emissiveIntensity = hot ? 0.24 : 0.38;
      accent[k].emissive.set(hot ? 0xff4409 : 0x9fe7ff);
      accent[k].emissiveIntensity = phase ? 1.28 : 0;
    }
    lamp.color.set(phase === 1 ? 0xff6835 : phase > 1 ? 0xc9e6ff : 0xffddaa).multiplyScalar(3.47);
    for (let [i, l] of lights.entries()) {
      l.color.set(phase === 0 ? 0xffc47b : phase === 1 || (phase >= 3 && i >= 5) ? 0xff4816 : 0x7acfff);
      l.intensity = phase ? 139 : 41;
    }
    crests.forEach((m, i) => {
      m.emissiveIntensity = phase === 3 ? 0.065 : phase ? 0.4 : 0.09;
      lines[i].emissiveIntensity = phase === 3 ? 0 : phase ? 0.34 : 0;
    });
  };
}
