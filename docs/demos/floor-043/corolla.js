import { T, pi, sin, cos, tau } from './kit.js';
import { species } from './field-plan.js';

// 共享四級網格。局部參數記錄每一瓣的左右、根尖和器官，供脈紋與開合共用。
export function flower(i, level) {
  const pos = [],
    rgb = [],
    face = [],
    parts = [],
    c = new T.Color(),
    n = () => pos.length / 3;
  const [, hue, , , count, h] = species[i],
    macro = level === 3,
    near = level >= 2;
  function v(x, y, z, tone, gain = 1, u = 0, w = 0, part = 0) {
    pos.push(x, y, z);
    rgb.push(...c.set(tone).multiplyScalar(gain).toArray());
    parts.push(u, w, part);
  }
  function strip(start, rows, cols) {
    for (let j = 0; j < rows; j++)
      for (let k = 0; k < cols; k++) {
        const l = start + j * (cols + 1) + k;
        face.push(l, l + cols + 1, l + 1, l + 1, l + cols + 1, l + cols + 2);
      }
  }
  function ribbon(a, x, y, z, len, width, lift, part, rows, cols, tone) {
    const start = n(),
      petal = part === 1,
      leaf = !part;
    const s = sin(a),
      b = cos(a);
    for (let j = 0; j <= rows; j++) {
      const f = j / rows;
      const span =
        rows === 1
          ? j
            ? 0.79
            : 0.19
          : Math.pow(
              Math.max(0.012, sin(f * pi * (leaf ? 1 : i === 2 ? 0.83 : i === 1 ? 0.81 : 0.805))),
              leaf ? 0.85 : 0.68,
            );
      for (let k = 0; k <= cols; k++) {
        const u = (2 * k) / cols - 1,
          edge = u * u;
        const notch =
          petal && i === 4
            ? 0.082 * Math.exp(-18 * edge)
            : petal && i === 2
              ? 0.051 * Math.exp(-16 * edge)
              : 0;
        const tip =
          1 - (edge * (leaf ? 0.05 : i === 2 ? 0.075 : 0.148) + notch) * f + 0.032 * sin(u * 7 + a) * f;
        const radial = len * f * tip * (i === 3 && petal ? 0.7 + 0.3 * f : 1);
        const pleat = leaf
          ? 0.24 * edge
          : 0.23 * edge + 0.064 * sin(11 * u + 2 * f + a) * f + 0.041 * sin(26 * u + a) * f * f;
        const up = leaf ? lift * sin(f * 2.13) : lift * (i === 3 ? f ** 0.94 : f ** 1.5) * tip;
        const w = width * span;
        v(
          x + radial * s + w * u * b,
          y + up + w * pleat,
          z + radial * b - w * u * s,
          tone,
          leaf ? 0.47 + f * 0.56 - edge * 0.116 : 0.62 + 0.49 * f - 0.1 * edge + 0.068 * sin(a * 7),
          u,
          f,
          part,
        );
      }
    }
    strip(start, rows, cols);
  }
  // 花莖分節，最上端與花托、葉柄相接。
  const nodes = macro ? 5 : near ? 3 : 1;
  const cx = (t) => 0.069 * t + 0.032 * sin(pi * t),
    cz = (t) => 0.019 * t - 0.018 * sin(t * pi);
  if (level) {
    for (let j = 0; j <= nodes; j++) {
      const t = j / nodes,
        w = 0.0069 - 0.003 * t;
      for (let k = 0; k < 3; k++) {
        const a = (tau * k) / 3,
          l = n(),
          next = k === 2 ? l - 2 : l + 1;
        v(
          cx(t) + sin(a) * w,
          h * t - 0.046 * (1 - t),
          cz(t) + cos(a) * w,
          0x84a339,
          0.52 + t * 0.46,
          0,
          t,
          0.5,
        );
        if (j) face.push(l - 3, next - 3, l, next - 3, next, l);
      }
    }
  }
  for (let k = 0; k < (macro ? 9 : near ? 7 : level ? 5 : 2); k++) {
    const t = k * (near ? 0.083 : 0.124),
      a = 2.4 * k + 0.77 * i;
    ribbon(
      a,
      cx(t),
      h * t - 0.035 * (1 - t),
      cz(t),
      0.13 + 0.074 * sin(a * 3) ** 2,
      [0.021, 0.016, 0.034, 0.019, 0.026][i] * (0.85 + 0.4 * cos(k) ** 2),
      0.217 - 0.18 * t,
      0,
      macro ? 4 : near ? 2 : 1,
      near ? 2 : 1,
      k % 3 ? 0x749337 : 0xa1ac47,
    );
  }
  // 混生禾草和金色結穗。
  if (level)
    for (let k = 0; k < (macro ? 7 : near ? 5 : 2); k++) {
      const a = k * 2.39 + i * 0.73,
        y = 0.21 + 0.21 * cos(a * 2.4) ** 2;
      ribbon(
        a + 0.26,
        0.082 * sin(a),
        -0.032,
        0.082 * cos(a),
        0.14,
        0.009,
        y,
        0,
        near ? 3 : 1,
        1,
        i >= 3 && k % 2 ? 0xb09549 : 0x8d9b37,
      );
    }
  if (i === 1) {
    // 穗花沿莖螺旋生長，開放的下層有側唇，頂端保留小花苞。
    const buds = macro ? 28 : near ? 21 : level ? 14 : 8;
    for (let j = 0; j < buds; j++) {
      const t = j / buds,
        f = 0.54 + 0.46 * t,
        a = j * 2.39996,
        w = 1 - 0.64 * t;
      const x = cx(f) - 0.004 * sin(a),
        y = h * f,
        z = cz(f) - 0.004 * cos(a);
      ribbon(
        a,
        x,
        y,
        z,
        0.069 * w,
        0.036 * w,
        0.049 - 0.013 * t,
        1,
        macro ? 3 : near ? 2 : 1,
        macro ? 3 : near ? 2 : 1,
        hue,
      );
      if (near && j % 3 !== 2)
        ribbon(a - 0.43, x, y + 0.005, z, 0.059 * w, 0.028 * w, 0.025, 1, macro ? 2 : 1, 2, hue);
      if (macro) {
        ribbon(a + 0.71, x, y, z, 0.058 * w, 0.024 * w, 0.047, 1, 2, 2, hue);
        ribbon(a + 0.3, x, y, z, 0.05 * w, 0.016 * w, 0.033, 2, 2, 1, 0xfceac8);
      }
    }
  } else {
    const petals = level ? count : 5;
    for (let j = 0; j < petals; j++) {
      const a = (tau * j) / petals + 0.059 * sin(7 * j);
      const len = [0.113, 0, 0.094, 0.12, 0.105][i] * (1 + 0.097 * sin(j * 41));
      const width = [0.083, 0, 0.022, 0.071, 0.049][i];
      const lift = [0.041, 0, 0.026, 0.084, 0.043][i] + 0.017 * sin(j * 16.6);
      ribbon(
        a,
        0.069,
        h,
        0.019,
        len * 0.956,
        level ? width * 0.975 : 0.075,
        lift,
        1,
        macro ? 5 : near ? 3 : 1,
        macro ? (i === 2 ? 4 : 8) : near ? (i === 2 ? 2 : 3) : 1,
        hue,
      );
      if (macro && j % 2 === 0)
        ribbon(a + 0.51, 0.069, h - 0.007, 0.019, 0.047, 0.014, -0.022, 0, 2, 2, 0x88973f);
    }
    if (level) {
      const dark = i === 3,
        N = macro ? 14 : near ? 9 : 5;
      const start = n(),
        radius = dark ? 0.034 : i === 2 ? 0.025 : 0.017;
      v(0.069, h + 0.021, 0.019, dark ? 0x4c2915 : 0xffb421, 1, 0, 0, 2);
      for (let j = 0; j < N; j++) {
        const a = (j * tau) / N;
        v(
          0.069 + radius * sin(a),
          h + 0.007,
          0.019 + radius * cos(a),
          dark ? 0x341609 : 0xec8610,
          0.91,
          0,
          1,
          2,
        );
        face.push(start, start + 1 + j, start + 1 + ((j + 1) % N));
      }
      if (near)
        for (let j = 0; j < (macro ? (dark ? 27 : i === 2 ? 23 : 12) : 6); j++) {
          const a = j * 2.39996,
            r = dark ? 0.024 + 0.008 * cos(j * 8) : 0.01 + 0.012 * sin(j * 2) ** 2;
          const x = 0.069 + r * sin(a),
            z = 0.019 + r * cos(a),
            y = h + (i === 0 ? 0.046 : i === 2 ? 0.02 : 0.032) + 0.009 * sin(j * 6.87);
          const tint = dark ? 0x74360e : 0xffe196,
            l = n();
          v(0.069 + r * 0.37 * sin(a), h + 0.007, 0.019 + r * 0.37 * cos(a), tint, 0.87, 0, 0, 2);
          v(x - 0.0018, y, z, tint, 1.17, 0, 1, 2);
          v(x + 0.0018, y, z + 0.001, tint, 1.29, 0, 1, 2);
          face.push(l, l + 1, l + 2);
          if (macro) {
            const w = i === 2 ? 0.005 : 0.0036;
            for (let k = 0; k < 4; k++) {
              const b = k * pi * 0.5;
              v(
                x + w * sin(b),
                y,
                z + w * cos(b),
                dark ? 0xe8a333 : 0xffc32b,
                0.74 + 0.28 * sin(b),
                0,
                1,
                2,
              );
            }
            v(x, y + w * 1.5, z, dark ? 0xf2a348 : 0xffeb98, 1.16, 0, 1, 2);
            for (let k = 0; k < 4; k++) face.push(l + 3 + k, l + 3 + ((k + 1) % 4), l + 7);
          }
        }
    }
  }
  const geo = new T.BufferGeometry();
  for (const [name, data] of [
    ['position', pos],
    ['color', rgb],
    ['organ', parts],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, 3));
  geo.setIndex(face);
  geo.computeVertexNormals();
  return geo;
}
