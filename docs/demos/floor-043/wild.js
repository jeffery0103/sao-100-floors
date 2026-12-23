import { terrainVisibility } from './terrain-visibility.js';
import { limb, fern } from './understory.js';
import { runoff, sandFront, basaltFall } from './landscape.js';
import { spray, green } from './grove.js';
import { biomes } from './habitats.js';
import { tower } from './layout.js';
import { ancient, copperRim, strata } from './frontier.js';
import {
  T,
  pi,
  tau,
  sin,
  cos,
  random,
  canvas,
  mesh,
  group,
  Batch,
  post,
  round,
  leaf,
  ball,
  cone,
  matte,
  metal,
  wood,
  iron,
  lit,
} from './kit.js';
import { R, gate, corner, half, span, step, streets, point } from './layout.js';
import { noise, vertexShader, time } from './sky.js';
export const tones = [0x81acf9, 0xb89adf, 0xfff9de, 0xffa25b, 0xeb95aa];
const colors = [0xffb534, 0x1d85ae, 0x56612a, 0xef4514, 0xc47142];
function fb(x, z) {
  return (
    0.5 +
    0.205 * sin(x * 0.021 + cos(z * 0.019) * 2) +
    0.155 * cos(z * 0.041 + x * 0.023) +
    0.09 * sin(x * 0.077 - z * 0.05) +
    0.039 * sin(z * 0.214 + x * 0.247) +
    0.019 * sin(x * 0.28 + z * 0.12 + cos(x * 0.04) * 3)
  );
}
export function height(i, field, x, r) {
  if (field) {
    const edge = Math.min(r - corner - Math.abs(x) * Math.tan(half), R - Math.hypot(r, x));
    const roll =
      4.1 * sin(r * 0.033 + x * 0.021 + i) +
      2.6 * sin(0.053 * x - 0.032 * r) +
      2.7 * cos(0.027 * r + 0.034 * x);
    const bank = Math.abs(x - 85 * sin(0.009 * r));
    const mask = Math.min(1, Math.max(0, edge / 40));
    const lip = Math.min(
      1,
      Math.max(0, edge) / (30 + 9 * sin(0.031 * r + 0.037 * x) + 4 * cos(0.064 * r)),
    );
    const hill =
      (14 +
        roll * 0.63 +
        6.4 * cos(0.035 * (r - 1137) + x * 0.006) +
        1.8 * sin(x * 0.024) +
        0.62 * sin(x * 0.06 + 0.12 * r)) *
      (i === 0 || i === 1 || i === 3
        ? T.MathUtils.smoothstep(edge, 0, 26 + 2 * sin(x * 0.14 + r * 0.2))
        : lip * lip * (3 - 2 * lip));
    return i === 2
      ? mask *
          (1.6 +
            Math.min(1, Math.max(0, bank - 2.7) / 2) * 1.1 +
            Math.min(1, Math.max(0, bank - 7) / 90) * (12 + roll))
      : hill *
          (i === 0 || i === 1
            ? 1 - 0.67 * T.MathUtils.smoothstep((i ? -x : x) + 0.42 * (r - 1146), -6, 49)
            : 1);
  }
  const edge = Math.min(r - gate, ((R - r) * span) / (R - gate) - Math.abs(x));
  const mask = Math.max(0, Math.min(1, edge / 100));
  const n = fb(x, r);
  const run = x + 44 * sin(r * 0.009) + 11 * sin(r * 0.029);
  const crest = Math.abs(sin(0.022 * run + 0.39 * sin(r * 0.037) + 0.12 * sin(0.137 * x + 0.19 * r)));
  const ridge = 1 - Math.pow(crest, 0.61);
  const basin = Math.max(
    0,
    Math.min(
      1,
      (Math.max(Math.abs(x + 9 * sin((r - tower) * 0.039)) * 0.91, Math.abs(r - tower) * 0.75) -
        34 -
        7 * sin(x * 0.052 + r * 0.11)) /
        74,
    ),
  );
  const terrain = (base) => T.MathUtils.lerp(biomes[i][4], base, basin * basin * (3 - 2 * basin));
  if (i === 0)
    return terrain(
      mask *
        (19 + 177 * Math.pow(Math.max(n, 0), 1.56) + 68 * ridge + 17 * sin(0.025 * r + 0.016 * run)) *
        (0.245 + 0.755 * T.MathUtils.smoothstep(Math.abs(run), 21, 199)),
    );
  if (i === 4)
    return terrain(
      mask *
        (15 +
          Math.floor(
            (fb(x * 0.24, r * 0.16) + 0.13 * sin(0.044 * r + 0.012 * x + 0.73 * sin(0.04 * x))) * 8,
          ) *
            7.7 +
          5 * n +
          3 * ridge +
          2 * sin(r * 0.064 + x * 0.034)),
    );
  if (i === 2) return terrain(mask * (10 + 8 * fb(x * 0.41, r * 0.37)));
  return terrain(mask * (4 * n + 8 * Math.min(1, Math.max(0, (x - 28 + sin(0.074 * r) * 8) * 0.24))));
}
// 反解放射網格座標，按地表三角形插值，讓莖根貼地。
const surfaces = [],
  peaks = [];
export function soil(i, x, r) {
  const u = r - corner,
    c = R * R - corner * corner;
  const t = (Math.sqrt(R * R * u * u + c * x * x) + u * corner) / c;
  const k = (0.5 + Math.atan2(x, u + t * corner) / (2 * half)) * 228,
    j = t * 228;
  if (!surfaces[i] || k < 0 || k >= 228 || j < 0 || j >= 228) return height(i, true, x, r);
  const n = Math.floor(k) + 229 * Math.floor(j),
    y = surfaces[i].attributes.position;
  const a = k % 1,
    b = j % 1;
  if (a + b <= 1) return y.getY(n) * (1 - a - b) + a * y.getY(n + 1) + b * y.getY(n + 229);
  return y.getY(n + 230) * (a + b - 1) + (1 - b) * y.getY(n + 1) + (1 - a) * y.getY(n + 229);
}
import { flow, breeze, currentGLSL } from './field-wind.js';
import { fields, tracks } from './field-plan.js';
export { trail } from './field-plan.js';
// 踩踏蒙版只覆蓋鏡頭附近，地表與植株共享同一組地圖座標。
const pixels = new Uint8Array(512 * 512);
const damageMap = new T.DataTexture(pixels, 512, 512, T.RedFormat);
damageMap.minFilter = damageMap.magFilter = T.LinearFilter;
damageMap.needsUpdate = true;
const patchOrigin = new T.Vector2(),
  fieldID = { value: -1 };
export { damageMap as soilMark, patchOrigin as scuffOrigin };
export function scuff(i, x, r, fallen, now = 0) {
  pixels.fill(0);
  patchOrigin.set(x, r);
  damageMap.needsUpdate = true;
  if (!fallen.size) {
    fieldID.value = -1;
    return;
  }
  fieldID.value = i;
  for (const cell of fallen.values()) {
    const weight =
      T.MathUtils.smoothstep(now - cell.start, 0, 0.24) *
      (1 - T.MathUtils.smoothstep((now - cell.start) / cell.life, cell.delay, 0.97));
    if (weight <= 0) continue;
    const u = 256 + Math.round((cell.x - x) * 8),
      v = 256 + Math.round((cell.r - r) * 8);
    if (u < 3 || u > 508 || v < 3 || v > 508) continue;
    for (let y = -2; y <= 2; y++)
      for (let k = -2; k <= 2; k++) {
        const id = (v + y) * 512 + u + k;
        pixels[id] = Math.max(pixels[id], weight * (255 - 46 * (y * y + k * k)));
      }
  }
  damageMap.needsUpdate = true;
}
function meadow(i) {
  const rand = random(i + 134),
    tone = '#' + tones[i].toString(16);
  const map = canvas(512, (c, n) => {
    c.fillStyle = '#647239';
    c.fillRect(0, 0, n, n);
    for (let k = 0; k < 8500; k++) {
      const x = rand() * n,
        y = rand() * n,
        w = 2 + rand() * 5;
      c.fillStyle = rand() < 0.22 ? '#aab660' : tone;
      c.globalAlpha = 0.42 + rand() * 0.58;
      c.beginPath();
      c.arc(x, y, w, 0, tau);
      c.fill();
      c.fillStyle = '#fff3bd';
      c.fillRect(x - 1, y - 1, 2, 2);
    }
  });
  const mat = new T.MeshStandardMaterial({ map, vertexColors: true, side: T.DoubleSide });
  mat.customProgramCacheKey = () => 'wild' + i;
  mat.onBeforeCompile = (s) => {
    s.uniforms.cloudWind = time;
    Object.assign(s.uniforms, { flow, breeze });
    s.uniforms.soilMark = { value: damageMap };
    s.uniforms.scuffOrigin = { value: patchOrigin };
    s.uniforms.scuffZone = fieldID;
    s.vertexShader =
      'varying vec3 vEarth;\n' +
      s.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvEarth=(modelMatrix*vec4(position,1.)).xyz;',
      );
    s.fragmentShader =
      currentGLSL +
      'uniform float cloudWind;uniform sampler2D soilMark;uniform vec2 scuffOrigin;uniform float scuffZone;varying vec3 vEarth;\n' +
      s.fragmentShader.replace('#include <common>', '#include <common>\\n' + noise).replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 soil=vMapUv*32.;
      vec2 warp=vec2(noise(soil*.12),noise(soil*.17+44.));
      diffuseColor*=texture2D(map,vMapUv*1.52+warp*.035).rgba*1.46;
      float a=fbm(vMapUv*.77+warp*.13);
      float b=noise(vMapUv*8.);
      diffuseColor.rgb*=.55+.68*a+.25*b;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.20,.046),.42*smoothstep(.52,.76,a));
      float track=abs(soil.x-${tracks[i].toFixed(1).replace('-', '(-') + (tracks[i] < 0 ? ')' : '')}-2.2-2.45*sin((soil.y-1146.)*.138)-4.35*sin((soil.y-1146.)*.041));
      float d=${i === 0 ? 'abs(track-.77)' : i === 2 || i === 4 ? '30.' : 'track'};
      float sand=1.-smoothstep(${i === 0 ? '.12,.33' : '.42,.86'},d+warp.y*.2-.1);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.29,.14)*(.42+noise(soil*17.)*.69+.4*b),sand);
      float distanceToGround=length(cameraPosition-vEarth);
      // 葉叢下方是泥土、草屑和細礫。花色底圖只在中遠景顯現。
      float soilNear=1.-smoothstep(5.,22.,distanceToGround);
      if(soilNear>0.){
       float humus=noise(soil*4.73+warp*.46);
       float strawGrass=noise(soil*vec2(39.,15.)+humus*1.25);
       float stones=noise(soil*26.+strawGrass*.16);
       vec3 dirt=mix(vec3(.057,.035,.012),vec3(.102,.143,.023),humus*.8+strawGrass*.29);
       dirt=mix(dirt,vec3(.38,.218,.097)*(.44+stones*.95+.21*humus),sand);
       dirt+=vec3(.096,.079,.055)*smoothstep(.73,.89,stones);
       diffuseColor.rgb=mix(diffuseColor.rgb,dirt*(.58+.67*strawGrass),soilNear);
      }
      float distant=smoothstep(520.,1490.,cameraPosition.y);
      float band=fbm(soil*vec2(.029,.057)+warp*.24);
      vec3 bloom=vec3(${new T.Color(tones[i]).toArray().join(',')});
      float petals=noise(soil*3.4+warp*2.3);
      float filaments=noise(soil*vec2(.29,.73)+warp*1.41);
 float tuft=clamp(band*1.35-.24+(petals-.5)*.74+.34*(filaments-.5),.04,.86);
      vec3 mass=mix(vec3(.155,.19,.027),bloom,tuft)*(.49+.41*noise(soil*.69+warp)+.33*b);
      diffuseColor.rgb=mix(diffuseColor.rgb,mass,smoothstep(10.,38.,distanceToGround)*(1.-sand*.92));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.156,.169,.049),vec3(${new T.Color(tones[i]).toArray().join(',')}),smoothstep(.14,.67,band))*(.49+.57*b),distant);
      float shade=noise(soil*vec2(.011,.036)+warp*.28+vec2(-.063,.012)*cloudWind);
      float sweep=current(vec2(soil.x,-soil.y));
      diffuseColor.rgb*=1.+.083*sweep*smoothstep(11.,53.,distanceToGround);
 diffuseColor.rgb*=mix(.43,1.06,smoothstep(1.,26.,distanceToGround))*(.71+.49*shade);
 diffuseColor.rgb+=vec3(.106,.097,.04)*smoothstep(.69,.89,petals)*smoothstep(25.,64.,distanceToGround);
      vec2 markUV=(soil-scuffOrigin)/64.+.5;
      if(scuffZone==${i}.0 && max(abs(markUV.x-.5),abs(markUV.y-.5))<.5){
        float weight=smoothstep(.11,.81,texture2D(soilMark,markUV).r);
        float fleck=noise(soil*90.)*.49+noise(soil*26.)*.29;
        float straw=noise(soil*vec2(114.,12.)+warp*8.);
        vec3 crushed=mix(vec3(.064,.042,.011),vec3(.169,.157,.033),straw)*(.48+fleck);
        float scatter=noise(soil*13.+warp*2.6);
        crushed=mix(crushed,bloom*(.58+.37*fleck),smoothstep(.82,.94,scatter)*smoothstep(.39,.64,fleck));
        diffuseColor.rgb=mix(diffuseColor.rgb,crushed,weight);
      }

    `,
      );
  };
  return mat;
}
function lava() {
  return new T.ShaderMaterial({
    uniforms: { time },
    vertexShader,
    side: T.DoubleSide,
    fragmentShader: `
    varying vec3 world;uniform float time;
    ${noise}
    void main(){
      vec2 p=world.xz;
      float a=fbm(p*.025+time*.012);
      vec2 drift=p*.103+vec2(3.*a,time*.07);
      float n=fbm(drift+fbm(drift*1.77+time*.048));
      float cracks=fbm(p*1.7+n*8.);
      float crust=abs(n-.47)+.094*cracks+.039*fbm(drift*2.48-n*3.);
      vec3 c=mix(vec3(1.,.91,.32),vec3(1.,.23,.018),smoothstep(.02,.085,crust));
      c=mix(c,vec3(.014,.009,.008)+vec3(.072,.039,.036)*cracks,smoothstep(.067,.129,crust));
      c*=.73+.58*cracks;
      c+=vec3(1.35,.236,.015)*smoothstep(.62,.82,cracks+.085*sin(p.x));
      // 在冷凝的黑曜岩脊上生成火境花帶。
 float xx=dot(p,vec2(${cos(step * 3)},${sin(step * 3)}));
 float zz=${tower}-dot(p,vec2(${sin(step * 3)},${-cos(step * 3)}));
 float channel=abs(xx-.28*zz-3.1*sin(zz*.36));
 float crustMask=1.-smoothstep(2.35,3.68,channel-.52*cos(zz*.94)+.42*(cracks-.5));
 vec3 ridge=vec3(.034,.022,.028)*(.58+.89*cracks+.53*noise(p*11.));
 ridge+=vec3(.53,.033,.003)*(1.-smoothstep(.002,.018,abs(n-.48)));
 float vein=abs(sin(.092*xx+.036*zz+sin(.052*zz)+.41*cos(.18*xx-.27*zz)));
 crustMask=max(crustMask,smoothstep(32.,34.,length(vec2(xx,zz)))*(1.-smoothstep(.23,.36,vein)));
 c=mix(c,ridge,crustMask);
 c=mix(c,vec3(.178,.060,.032),smoothstep(65.,660.,distance(world,cameraPosition))*.81);
      c=mix(c,mix(vec3(.28,.075,.025),vec3(1.,.38,.03),smoothstep(.26,.7,a)),smoothstep(450.,1600.,cameraPosition.y)*.88);gl_FragColor=vec4(c*mix(vec3(1.),vec3(1.35,.62,.37),1.-smoothstep(50.,450.,cameraPosition.y)),1.);
    }`,
  });
}
// 花田從城角展向圓弧，星角從城邊收至星尖。共享邊高歸零。
// 在原地形網格按匯流量切出沖溝，限制坡面碎屑高度。保留分區接縫及中心平地。
function erode(pos, nx, ny, rock) {
  const stride = nx + 1,
    order = [],
    flow = new Float32Array(pos.length / 3).fill(1);
  for (let j = 2; j < ny - 3; j++)
    for (let k = 2; k < nx - 1; k++) {
      const v = j * stride + k;
      if (Math.hypot(pos[3 * v], pos[3 * v + 2] + tower) > 60) order.push(v);
    }
  const offsets = [-1, 1, stride, -stride, stride + 1, stride - 1, 1 - stride, -stride - 1];
  const y = (k) => pos[3 * k + 1];
  for (let t = 0; t < 3; t++) {
    const delta = new Float32Array(flow.length);
    flow.fill(1);
    order.sort((a, b) => y(b) - y(a));
    for (const v of order) {
      let slope = 0,
        best = v;
      for (const off of offsets) {
        const w = v + off,
          drop = (y(v) - y(w)) / (Math.abs(off) === 1 || Math.abs(off) === stride ? 1 : 1.41);
        if (drop > slope) {
          slope = drop;
          best = w;
        }
      }
      if (best === v) continue;
      flow[best] += flow[v] * 0.91;
      const cut = Math.min(slope * 0.28, Math.log(1 + flow[v]) * (rock ? 1.26 : 1.04));
      const talus = Math.max(0, slope - (rock ? 7 : 3)) * 0.19;
      delta[v] -= cut + talus;
      delta[best] += 0.19 * cut + 0.77 * talus;
    }
    for (const v of order) pos[v * 3 + 1] = Math.max(0.12, y(v) + delta[v]);
  }
}
const rockX = 324,
  rockY = 398;
// 遠景仍共用原有位置、法線、材質與所有邊界頂點，只精簡內部三角形。
function distantIndex(nx, ny) {
  const idx = [],
    stride = nx + 1;
  for (let y = 0; y < ny; y += 2)
    for (let x = 0; x < nx; x += 2) {
      const a = y * stride + x,
        b = a + 2 * stride;
      if (x > 0 && y > 0 && x < nx - 2 && y < ny - 2) idx.push(a, a + 2, b, b, a + 2, b + 2);
      else {
        const loop = [a];
        if (!y) loop.push(a + 1);
        loop.push(a + 2);
        if (x === nx - 2) loop.push(a + 2 + stride);
        loop.push(b + 2);
        if (y === ny - 2) loop.push(b + 1);
        loop.push(b);
        if (!x) loop.push(a + stride);
        for (let k = 0; k < loop.length; k++)
          idx.push(a + stride + 1, loop[k], loop[(k + 1) % loop.length]);
      }
    }
  return new T.Uint32BufferAttribute(idx, 1);
}
function ground(parent, i, field) {
  const geo = new T.BufferGeometry(),
    pos = [],
    rgb = [],
    uv = [],
    idx = [];
  const nx = field ? 228 : rockX,
    ny = field ? 228 : rockY;
  const c = new T.Color();
  for (let j = 0; j <= ny; j++)
    for (let k = 0; k <= nx; k++) {
      const u = (2 * k) / nx - 1,
        t = j / ny;
      const r = field ? corner + (R * cos(u * half) - corner) * t : gate + (R - gate) * t;
      let x = field ? R * sin(u * half) * t : span * u * (1 - t);
      if (!field && (i === 0 || i === 4) && k > 0 && k < nx && j > 0 && j < ny) {
        x +=
          ((0.241 * sin(k * 182.23 + j * 79.8) + 0.108 * sin(k * 0.49 + j * 0.97)) *
            span *
            2 *
            (1 - t)) /
          nx;
      }
      const y = height(i, field, x, r);
      pos.push(x, y, -r);
      uv.push(x / 32, r / 32);
      const f = 0.53 + 0.64 * fb(x * 0.38, r * 0.42) + 0.11 * sin(x * 0.029 + r * 0.067);
      c.set(field ? 0xffffff : colors[i]).multiplyScalar(f);
      if (field && i === 2 && Math.abs(x - 85 * sin(r * 0.009)) < 4) c.set(0x808275);
      if (!field && i === 2 && Math.abs(x - 32 * sin((r - gate) * 0.012)) < 10) c.set(0x806034);
      rgb.push(c.r, c.g, c.b);
      if (j < ny && k < nx) {
        const a = j * (nx + 1) + k,
          b = a + nx + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  if (!field && (i === 0 || i === 4)) {
    erode(pos, nx, ny, i === 0);
    runoff(pos, rgb, nx, ny, i === 0);
  }
  for (const [key, data, n] of [
    ['position', pos, 3],
    ['uv', uv, 2],
    ['color', rgb, 3],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(data, n));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = field ? meadow(i) : i === 3 ? lava() : strata(i);
  const groundMesh = mesh(parent, geo, mat);
  groundMesh.userData.full = geo.index;
  groundMesh.userData.thermal = !field && i === 3;
  if (field) surfaces[i] = geo;
  else peaks[i] = geo;
  if (field && i === 2) {
    const points = [],
      indices = [];
    for (let j = 0; j <= 350; j++) {
      const d = 1160 + j * 4.25,
        mid = 85 * sin(d * 0.009);
      for (let k of [-1, 1]) points.push(mid + k * (6.6 + 0.3 * sin(d * 0.06)), 2.25, -d);
      const p = j * 2;
      if (j) indices.push(p - 2, p - 1, p, p, p - 1, p + 1);
    }
    const bed = new T.BufferGeometry();
    bed.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    bed.setIndex(indices);
    bed.computeVertexNormals();
    mesh(
      parent,
      bed,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { time },
        vertexShader,
        fragmentShader: `
 varying vec3 world;uniform float time;
 ${noise}
 void main(){
 vec2 u=world.xz;
 float a=fbm(u*2.+vec2(time*.3,0.));
 float r=fbm(u*vec2(11.,23.)+a*5.+time*.38);
 vec3 c=mix(vec3(.053,.123,.104),vec3(.36,.45,.47),a*a+.19*r);
 float gravel=noise(u*23.+r*.45);
 vec3 pebbles=mix(vec3(.064,.047,.03),vec3(.41,.32,.19),smoothstep(.23,.89,gravel));
 c=mix(pebbles,c,.34+.41*a);
 c+=vec3(.63,.69,.75)*smoothstep(.68,.83,r+.048*a);
 gl_FragColor=vec4(c,1.);
 }`,
      }),
    );
  }
}
function forest(g) {
  const treeBark = strata(2, true),
    rand = random(90),
    b = new Batch();
  for (let j = 0; j < 1020; j++) {
    const r = gate + 48 + rand() * 1780,
      x = (rand() * 2 - 1) * ((span * (R - r)) / (R - gate) - 36);
    if (Math.abs(x - 32 * sin((r - gate) * 0.012)) < 22) continue;
    if (Math.hypot(x, r - tower) < 52) continue;
    const y = height(2, false, x, r),
      h = 47 + rand() * 80;
    b.add(post, treeBark, 0x865438, x, y + h * 0.45, -r, 6, h + 18, 6);
    for (let j = 0; j < 4; j++) {
      const a = (j * pi) / 2 + rand();
      limb(b, treeBark, 0x6f5533, [x, y + 16, -r], [x + sin(a) * 14, y - 2, -r + cos(a) * 14], 3.82);
      b.add(
        leaf,
        matte,
        [0x486926, 0x77983e, 0x245430, 0x385f2b][j],
        x + sin(a) * 17,
        y + h - 0.085 * h * j,
        -r + cos(a) * 17,
        23 + 12 * rand(),
        19 + 12 * rand(),
        29,
        rand() * pi,
      );
    }
    for (let k = 0; k < 4; k++)
      b.add(spray, green, 0xbeca96, x + rand() * 24 - 12, y + 2, -r + rand() * 22 - 11, 7, 6, 5, k, 0.3);
  }
  for (let j = 0; j < 1550; j++) {
    const x = rand() * 200 - 100,
      r = 925 + rand() * 320,
      y = height(2, false, x, r);
    if (Math.abs(x - 32 * sin((r - gate) * 0.012)) < 8) continue;
    if (j < 290) fern(b, x, y, -r, 1.5 + rand(), j);
    else b.add(spray, green, 0xbbcc85, x, y + 0.26, -r, 2, 1.7, 1.5, j, 0.61);
  }
  b.finish(g);
}
// 按侵蝕後的實際三角面反算高度，橫向擾動的格子也能貼地。
export function realmFloor(i, x, r) {
  if (i === 1) return -2;
  if (r <= gate || r >= R - 0.02 || Math.abs(x) >= ((R - r) * span) / (R - gate) || !peaks[i])
    return height(i, false, x, r);
  const v = ((r - gate) * rockY) / (R - gate),
    row = Math.floor(v),
    stride = rockX + 1;
  const plane = peaks[i].attributes.position;
  const point = (j, k) => j * stride + k;
  const b = v - row;
  const along = (k) => plane.getX(point(row, k)) * (1 - b) + plane.getX(point(row + 1, k)) * b;
  let k = Math.max(
    0,
    Math.min(rockX - 1, Math.floor(rockX * 0.5 * (1 + (x * (R - gate)) / (span * (R - r))))),
  );
  while (k && along(k) > x) k--;
  while (k < rockX - 1 && along(k + 1) < x) k++;
  const n = point(row, k),
    m = n + stride;
  const d = x - plane.getX(n + 1) * (1 - b) - plane.getX(m) * b;
  if (d < 0)
    return (
      (1 - b) * plane.getY(n + 1) +
      b * plane.getY(m) +
      (d * (plane.getY(n + 1) - plane.getY(n))) / (plane.getX(n + 1) - plane.getX(n))
    );
  return (
    (1 - b) * plane.getY(n + 1) +
    b * plane.getY(m) +
    (d * (plane.getY(m + 1) - plane.getY(m))) / Math.max(0.00001, plane.getX(m + 1) - plane.getX(m))
  );
}
function rockBase(i, x, r) {
  const j = ((r - gate) * rockY) / (R - gate),
    k = rockX * 0.5 * (1 + (x * (R - gate)) / (span * (R - r)));
  const n = Math.floor(j) * (rockX + 1) + Math.floor(k),
    y = peaks[i].attributes.position,
    a = k % 1,
    b = j % 1;
  return a + b < 1
    ? (1 - a - b) * y.getY(n) + a * y.getY(n + 1) + b * y.getY(n + rockX + 1)
    : (a + b - 1) * y.getY(n + rockX + 2) + (1 - a) * y.getY(n + rockX + 1) + (1 - b) * y.getY(n + 1);
}
function details(g, i) {
  const b = new Batch(),
    rock = strata(i, true),
    rand = random(777 + i);
  const flame = new T.PlaneGeometry(1, 1);
  const plume =
    i === 3
      ? new T.ShaderMaterial({
          side: T.DoubleSide,
          transparent: true,
          depthWrite: false,
          uniforms: { time },
          vertexShader: `varying vec2 coord;varying vec2 seed;
    void main(){
      coord=uv;seed=instanceMatrix[3].xz;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
          fragmentShader: `varying vec2 coord;varying vec2 seed;uniform float time;
    ${noise}
    void main(){
      float y=coord.y;
      vec2 p=vec2(coord.x,y-time*.7)+seed;
      float warp=fbm(p*vec2(3.,4.));
      float q=abs(coord.x-.5+(warp-.41)*.68*y);
      float tongues=fbm(p*vec2(8.,3.)+vec2(warp*1.8,-time*.61));
      float heat=(1.-y)*.41-q+.59*(tongues-.48)-.21*y*y;
      if(heat<.02||coord.y>.97)discard;
      vec3 c=mix(vec3(1.,.086,.002),vec3(1.64,.75,.073),smoothstep(.0,.44,heat));
      float fade=smoothstep(.01,.216,heat)*smoothstep(.01,.17,y)*(1.-smoothstep(.49,.91,y));
      gl_FragColor=vec4(c,fade);
    }`,
        })
      : null;
  const rockForm = new T.DodecahedronGeometry(1, 1);
  const attr = rockForm.attributes.position;
  for (let n = 0; n < attr.count; n++) {
    const x = attr.getX(n),
      y = attr.getY(n),
      z = attr.getZ(n),
      f = 1 + 0.134 * sin(x * 9 + z * 15 + y * 12) + 0.085 * cos(x * 28 - z * 37);
    attr.setXYZ(n, x * f, (y * 0.78 + 0.081 * sin(z * 14)) * f, z * f);
  }
  rockForm.computeVertexNormals();
  for (let j = 0; j < 1150; j++) {
    const r = gate + 32 + rand() * 1860,
      x = (rand() * 2 - 1) * (((R - r) * span) / (R - gate) - 14);
    if (Math.hypot(x, r - tower) < 42) continue;
    const y = rockBase(i, x, r),
      h = 3 + rand() ** 3 * 25;
    if (i === 3) {
      if (Math.hypot(x - 14, r - 1040) < 32) continue;
      for (let k = 0; k < 2; k++)
        b.add(flame, plume, 0xffffff, x, y + h * 0.32, -r, h * 0.85, h * 0.85, 1, (k * pi) / 2 + 1);
    } else {
      b.add(
        rockForm,
        rock,
        i === 0 ? 0xffc84a : 0xc4834c,
        x,
        y - h * 0.53,
        -r,
        h * 0.89,
        h,
        h * 0.74,
        rand(),
        rand(),
        rand(),
      );
    }
  }
  b.finish(g, false);
  if (i === 4) sandFront(g);
}
function rim(scene) {
  const b = new Batch(),
    n = 720,
    w = (tau * R) / n;
  const side = new T.CylinderGeometry(R, R, 65, n, 1, true);
  const hull = new T.MeshStandardMaterial({ color: 0x554744, side: T.DoubleSide });
  mesh(scene, side, hull, 0, -34.5, 0);
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n;
    b.b(metal, iron, ...point(a, R, 0, -1.6), w + 0.1, 3.2, 2, -a);
    b.b(metal, 0x946442, ...point(a, R, 0, 2), w + 0.1, 0.27, 0.35, -a);
    b.b(metal, iron, ...point(a, R, 0, 0.95), w + 0.1, 0.22, 0.31, -a);
    for (let j = -2; j <= 2; j++)
      b.add(post, metal, iron, ...point(a, R, (j * w) / 5, 1), 0.19, 2.5, 0.19);
    b.b(metal, 0x705545, ...point(a, R, 0, -31), 1.6, 64, 2, -a);
    b.b(metal, 0x986b48, ...point(a, R, 0, -28), 1.35, 59, 2, -a, 0, (i % 2 ? 1 : -1) * 0.45);
  }
  b.finish(scene, false);
}
export function wild(scene) {
  const zones = [],
    terrain = [];
  const clip = terrainVisibility();
  let focus = -2;
  for (const [i, a] of streets.entries()) {
    const f = group(scene, -a - half);
    ground(f, i, true);
    terrain.push([f.children[0], i, true]);
    if (i === 1) continue;
    const g = group(scene, -a);
    ground(g, i, false);
    terrain.push([g.children[0], i, false]);
    const props = group(g);
    if (i === 2) forest(props);
    else details(props, i);
    zones.push([props, a]);
  }
  rim(scene);
  copperRim(scene);
  let oldGrowth, fall;
  // 兩岸用垂直側面封水線，水域不加陸地或跨海道路。
  const b = new Batch(),
    sea = group(scene, -step);
  for (const s of [-1, 1])
    b.b(
      matte,
      0x625647,
      (s * span) / 2,
      -1.1,
      -(gate + R) / 2,
      0.5,
      2.2,
      Math.hypot(span, R - gate),
      (s * pi) / 10,
    );
  b.finish(sea, false);

  return (p, atlas, id, camera) => {
    const w = /^W0[1-5]$/.test(id) ? Number(id[2]) - 1 : -1;
    const field = w >= 0 ? 5 + w : fields.indexOf(id);
    const replace = focus !== field;
    if (replace) {
      focus = field;
      for (const [o, k, meadow] of terrain) {
        const near =
          w >= 0 ? !meadow && w === k : field < 0 || k === field || (!meadow && k === (field + 1) % 5);
        if (!near) o.userData.proxy ??= distantIndex(meadow ? 228 : rockX, meadow ? 228 : rockY);
        o.userData.source = near ? o.userData.full : o.userData.proxy;
      }
    }
    clip(terrain,camera,replace);
    if (id === 'F04' && !fall) {
      fall = group(scene, -step * 3);
      basaltFall(fall, strata(3, true));
    }
    if (fall) fall.visible = id === 'F04';
    if (id === 'F03' && !oldGrowth) {
      oldGrowth = group(scene, -step * 2);
      ancient(oldGrowth, height);
    }
    if (oldGrowth) oldGrowth.visible = id === 'F03';
    for (const [g, a] of zones)
      g.visible =
        w >= 0
          ? Math.abs(a - w * step) < 0.01
          : atlas || ((id !== 'C02' || a !== step * 2) && p.x * sin(a) - p.z * cos(a) > -150);
  };
}
