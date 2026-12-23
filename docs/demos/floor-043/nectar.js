import { T, sin, cos } from './kit.js';
import { pitch, sample, hash, species, recipes } from './field-plan.js';
import { patches, clock, cooldown, pollinate } from './field-events.js';
import { soil } from './wild.js';

// 選一株盛開的花作為落點。相機、粉蝶和花田共用相同種子。
export function blossom(i, x, r, radius = 1.12) {
  const q = {},
    cx = Math.floor(x / pitch),
    cr = Math.floor(r / pitch),
    n = Math.ceil(radius / pitch);
  let best,
    score = -Infinity;
  for (let u = cx - n; u <= cx + n; u++)
    for (let v = cr - n; v <= cr + n; v++) {
      if (!sample(i, u, v, q)) continue;
      const distance = Math.hypot(x - q.x, r - q.r);
      if (distance > radius) continue;
      const fit = q.size - 0.13 * distance - (patches[i].has(q.id) ? 2 : 0);
      if (fit > score) {
        best = { ...q };
        score = fit;
      }
    }
  if (!best) return null;
  best.y = soil(i, best.x, best.r) + best.size * species[i][5];
  return best;
}
function wings() {
  const pos = [],
    rgb = [],
    face = [];
  function vertex(x, y, z, tint) {
    pos.push(x, y, z);
    rgb.push(...new T.Color(tint).toArray());
  }
  for (const side of [-1, 1]) {
    // 分離前後翅、深色翅脈和淺色邊斑。
    for (const rear of [false, true]) {
      const outline = rear
        ? [
            [0.02, 0],
            [0.71, -0.03],
            [0.88, 0.39],
            [0.57, 0.7],
            [0.19, 0.68],
            [0.015, 0.29],
          ]
        : [
            [0.015, 0.02],
            [0.21, -0.42],
            [0.94, -0.91],
            [1.12, -0.83],
            [1.08, -0.45],
            [0.86, -0.06],
            [0.38, 0.14],
          ];
      for (let j = 1; j < outline.length - 1; j++) {
        const l = pos.length / 3;
        const [x, z] = outline[j],
          [u, v] = outline[j + 1];
        vertex(side * 0.009, 0, 0, 0x3b2014);
        for (const [f, col] of [
          [0.41, 0xffa52c],
          [0.79, rear ? 0xffb63d : 0xffe274],
          [0.815, 0x56290b],
          [1, j % 2 ? 0x34251c : 0x9d6734],
        ]) {
          vertex(side * (x * 0.91 + u * 0.09) * f, 0.03 * f, (z * 0.9 + v * 0.1) * f, col);
          vertex(side * (u * 0.91 + x * 0.09) * f, 0.03 * f, (v * 0.9 + z * 0.1) * f, col);
        }
        face.push(l, l + 1, l + 2);
        for (let k = 1; k < 7; k += 2)
          face.push(l + k, l + k + 1, l + k + 2, l + k + 1, l + k + 3, l + k + 2);
      }
    }
    const p = pos.length / 3;
    vertex(0, 0, -0.42, 0x261b0e);
    vertex(side * 0.053, 0.04, -0.22, 0x62452d);
    vertex(0, 0, 0.54, 0x482a13);
    face.push(p, p + 1, p + 2);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geo.setIndex(face);
  const mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.fieldTime = clock;
    s.vertexShader =
      'uniform float fieldTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 float angle=.47+.72*sin(fieldTime*31.+sin(fieldTime*6.));
 transformed.x*=cos(angle);
 transformed.y+=abs(position.x)*sin(angle);
 `,
      );
  };
  const mesh = new T.Mesh(geo, mat);
  mesh.scale.setScalar(0.09);
  return mesh;
}
const starts = [
  [1.86, 1148.4],
  [-2.7, 1149],
  [-77, 1222],
  [3.2, 1148.6],
  [0.32, 1148.7],
];
export function nectar(parent) {
  const mesh = wings();
  parent.add(mesh);
  let last = '',
    spot = null,
    field = -1;
  function update(i, x, y, r, night) {
    const [a, b] = starts[i];
    const u = Math.round((x - a) / 32),
      v = Math.round((r - b) / 32);
    const key = [i, u, v, recipes[i].seed, recipes[i].density, recipes[i].height].join('/');
    if (key !== last) {
      const n = hash(u, v, i + 449),
        jitter = u || v ? 1 : 0;
      spot = blossom(
        i,
        a + u * 32 + jitter * ((n & 255) / 19 - 6),
        b + v * 32 + jitter * (((n >>> 8) & 255) / 19 - 6),
        2,
      );
      field = i;
      last = key;
    }
    const t = clock.value,
      wait = cooldown(i);
    const distance = spot ? Math.hypot(x - spot.x, y - spot.y, r - spot.r) : Infinity;
    mesh.visible = !night && distance < 11;
    if (mesh.visible) {
      const flee = wait > 56 ? Math.sin((60 - wait) * 0.7854) : 0;
      const orbit = 0.16 + 0.2 * (1 + sin(t * 1.72)) + flee * 0.98;
      mesh.position.set(
        spot.x + cos(t * 2.41) * orbit,
        spot.y + 0.16 + 0.33 * orbit + 0.093 * sin(t * 4.4) + flee * 0.94,
        -spot.r + sin(t * 1.78) * orbit,
      );
      mesh.rotation.set(0.17 * cos(t * 4.14), -t * 2.14, 0.22 * sin(t * 3.26));
      mesh.scale.setScalar(0.091 * (1 - T.MathUtils.smoothstep(distance, 8, 11)));
    }
    return {
      distance: mesh.visible ? +distance.toFixed(2) : null,
      available: mesh.visible && distance <= 6 && !wait,
      wait: Math.ceil(wait),
    };
  }
  return {
    update,
    invite() {
      return mesh.visible && spot ? pollinate(field, spot.x, spot.r) : 0;
    },
  };
}
