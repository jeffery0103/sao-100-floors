import { Batch, T, random, sin, cos, mesh } from './kit.js';
import { tower } from './layout.js';
import { noise, time, vertexShader } from './sky.js';

// 水滴在三角區的參數網格內追蹤。下坡攜砂，坡度減緩後把沉積分給四個鄰點。
export function runoff(pos, rgb, nx, ny, gold) {
  const row = nx + 1,
    n = row * (ny + 1),
    rng = random(gold ? 427 : 621);
  const h = new Float32Array(n),
    mask = new Float32Array(n),
    water = new Float32Array(n);
  const smooth = T.MathUtils.smoothstep;
  for (let k = 0; k < n; k++) {
    h[k] = pos[3 * k + 1];
    const x = pos[3 * k],
      z = pos[3 * k + 2];
    mask[k] =
      smooth(Math.min(k % row, nx - (k % row), k / row, ny - k / row), 2, 10) *
      smooth(Math.hypot(x, z + tower), 56, 112);
  }
  function sample(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j,
      k = i + row * j;
    const u = h[k],
      v = h[k + 1],
      s = h[k + row],
      t = h[k + row + 1];
    return {
      k,
      a,
      b,
      level: (u * (1 - a) + v * a) * (1 - b) + (s * (1 - a) + t * a) * b,
      gx: (v - u) * (1 - b) + (t - s) * b,
      gy: (s - u) * (1 - a) + (t - v) * a,
    };
  }
  function store({ k, a, b }, d) {
    h[k] += d * (1 - a) * (1 - b);
    h[k + 1] += d * a * (1 - b);
    h[k + row] += d * (1 - a) * b;
    h[k + row + 1] += d * a * b;
  }
  for (let j = 0; j < n * 0.46; j++) {
    let x = 3 + rng() * (nx - 6),
      z = 3 + rng() * (ny - 6),
      cell = sample(x, z),
      dx = 0,
      dz = 0,
      v = 1,
      w = 1,
      silt = 0;
    for (let t = 0; t < 34; t++) {
      const { k, gx, gy, level } = cell;
      if (mask[k] === 0) break;
      const scale = Math.max(0.32, 1 - z / ny);
      dx = 0.4 * dx - (0.6 * gx) / scale;
      dz = 0.4 * dz - 0.6 * gy;
      const l = Math.hypot(dx, dz);
      if (l < 0.0001) break;
      dx /= l;
      dz /= l;
      x += dx;
      z += dz;
      if (x < 2 || x >= nx - 2 || z < 2 || z >= ny - 2) break;
      const next = sample(x, z),
        drop = level - next.level,
        cap = Math.min(9, Math.max(0.02, drop) * v * w * 0.38);
      if (drop < 0 || silt > cap) {
        const amount = (drop < 0 ? Math.min(-drop, silt) : 0.39 * (silt - cap)) * mask[k];
        store(cell, amount);
        silt -= amount;
      } else {
        const amount = Math.min(drop, (cap - silt) * (gold ? 0.19 : 0.28), 0.85) * mask[k];
        h[k] -= amount * 0.52;
        for (const d of [-1, 1, -row, row]) h[k + d] -= amount * 0.12;
        silt += amount;
      }
      water[k] += w;
      v = Math.sqrt(Math.max(0.02, Math.min(36, v * v + drop * 0.63)));
      w *= 0.958;
      cell = next;
    }
  }
  for (let k = 0; k < n; k++) {
    if (!mask[k]) continue;
    const delta = h[k] - pos[k * 3 + 1],
      f = mask[k];
    const stain = f * (Math.min(0.33, Math.log1p(water[k]) * 0.083) + 0.09 * Math.tanh(-delta));
    pos[k * 3 + 1] += f * delta;
    rgb[k * 3] *= 1 - stain;
    rgb[k * 3 + 1] *= 1 - stain * 1.14;
    rgb[k * 3 + 2] *= 1 - stain * 0.53;
  }
}
// 迎風面多層沙幕，遠層比近層高。俯視時淡出以露出地貌。
export function sandFront(g) {
  for (let k = 0; k < 4; k++) {
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { time, layer: { value: k } },
      vertexShader: `varying vec2 coord;\n` + vertexShader.replace('world=', 'coord=uv;world='),
      fragmentShader: `varying vec2 coord;varying vec3 world;uniform float time,layer;
 ${noise}
 void main(){
 vec2 uv=coord;uv.x+=layer*.42-time*.002;
 vec2 st=uv*vec2(11.,3.3);
 float fold=fbm(st+vec2(0.,time*.038));
 float billow=fbm(st*2.5+fold*2.7-vec2(time*.048,0.));
 float depth=fbm(st*5.3+billow*3.5);
 float rise=.22+.46*fold+.27*billow+.14*depth+coord.x*.12;
 float rim=smoothstep(rise-.29,rise+.03,uv.y);
 float k=mix(.24,.9,smoothstep(.28,.84,billow+.2*depth))+.27*rim;
 vec3 c=mix(vec3(.115,.049,.021),vec3(1.,.55,.24),k);
 c=mix(c,vec3(.81,.52,.33),.52*(1.-smoothstep(.14,.52,uv.y)));
 float edge=smoothstep(.0,.17,min(coord.x,1.-coord.x));
 gl_FragColor=vec4(c,(1.-rim)*edge*(.45+.13*layer)*(1.-smoothstep(151.,530.,cameraPosition.y))*smoothstep(9.,135.,length(cameraPosition-world)));
 }`,
    });
    const curtain = mesh(
      g,
      new T.PlaneGeometry(1490, 164 + k * 87),
      mat,
      65,
      47 + k * 42,
      -1333 - k * 132,
    );
    curtain.rotation.y = -0.18;
  }
}
// 鳴汽谷近岸，沿玄武岩台地的一處斷面落下。熔流速度與紋理依沿程距離計算。
export function basaltFall(g, mat) {
  const b = new Batch(),
    rng = random(473),
    column = new T.CylinderGeometry(0.84, 1, 1, 7, 5);
  const basalt = column.attributes.position;
  for (let i = 0; i < basalt.count; i++) {
    const y = basalt.getY(i),
      x = basalt.getX(i),
      z = basalt.getZ(i);
    const scale = 1 + 0.07 * cos(x * 7 + z * 3 + 12 * y);
    basalt.setXYZ(i, x * scale + 0.17 * y, y + 0.047 * x + 0.036 * z, z * scale);
  }
  column.computeVertexNormals();
  for (let k = 0; k < 105; k++) {
    const x = -49 + rng() * 52,
      r = 1067 + rng() * 24;
    const crest = 14 + 1.6 * sin(0.28 * x) + 0.12 * (r - 1067) - Math.max(0, x + 11) * 0.73;
    const h = crest + 2 + rng() * 2.1;
    b.add(
      column,
      mat,
      k % 3 ? 0x3f3130 : 0x625047,
      x,
      h * 0.5 - 3,
      -r,
      1.63 + rng() * 2.83,
      h,
      2 + rng() * 2.67,
      k,
      0.04 * cos(k),
      0.09 * sin(k),
    );
  }
  for (let k = 0; k < 155; k++) {
    const x = -31 + rng() * 42,
      r = 1045 + rng() * 34,
      s = 0.46 + rng() ** 2 * 2.1;
    if (Math.abs(x + 11) < 5.2 && r > 1053) continue;
    b.add(
      column,
      mat,
      0x433535,
      x,
      1.34,
      -r,
      s,
      0.9 + s * 0.73,
      s * 0.91,
      k,
      0.35 * rng(),
      0.28 * cos(k),
    );
  }
  b.finish(g);
  const geo = new T.PlaneGeometry(1, 1, 55, 78),
    p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const t = 0.5 - p.getY(k),
      u = p.getX(k) * 2;
    const spread = 1.24 - 0.45 * sin(t * 3.08) + 1.77 * Math.max(0, t - 0.81);
    const x = -11 + u * 4.41 * spread + 2.63 * t + 0.22 * sin(u * 5.3 + 4 * t);
    const y =
      17.6 -
      16.6 * T.MathUtils.smoothstep(t, 0.19, 0.89) +
      0.39 * sin(13 * u + 3 * t) +
      0.131 * sin(37 * u);
    const r =
      1078 -
      (17 * Math.min(t, 0.35)) / 0.35 -
      4 * t -
      9 * T.MathUtils.smoothstep(t, 0.77, 1) +
      0.27 * cos(16 * u);
    p.setXYZ(k, x, y, -r);
  }
  geo.computeVertexNormals();
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { time },
    vertexShader: `
 varying vec2 flow;
 void main(){flow=vec2(uv.x,1.-uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 flow;uniform float time;
 ${noise}
 void main(){
 float t=flow.y;
 vec2 uv=vec2(flow.x*10.,t*3.7-time*.68);
 float drag=fbm(uv*vec2(.85,.61));
 float pulse=fbm(uv*vec2(2.72,1.63)+.86*drag);
 float crust=fbm(uv*vec2(7.6,4.)+.88*pulse);
 float edge=abs(flow.x-.5)*2.;
 float heat=.49*drag+.38*pulse+.22*crust+.12*sin(3.14*t)-.53*smoothstep(.54,1.04,edge)+.16*exp(-abs(t-.8)*14.);
 vec3 glow=mix(vec3(.046,.021,.019),vec3(1.29,.065,.002),smoothstep(.18,.42,heat));
 glow=mix(glow,vec3(2.17,.54,.015),smoothstep(.41,.73,heat));
 glow+=vec3(.86,.62,.122)*smoothstep(.62,.88,heat);
 gl_FragColor=vec4(glow,1.);
 }`,
  });
  const surface = mesh(g, geo, material);
  surface.userData.thermal = true;
}
