import { T, pi, tau, sin, cos, random, canvas, Batch, metal, ball, round, mesh } from './kit.js';

// 以相同的可平鋪噪聲生成色澤、凹凸和粗糙度。圖紋由向量路徑繪製。
const rng = random(4301),
  N = 1024;
function sheet(n) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return c.getContext('2d', { willReadFrequently: true });
}
const grain = sheet(N);
grain.fillStyle = '#888';
grain.fillRect(0, 0, N, N);
for (let k = 4; k <= N; k *= 2) {
  const s = sheet(k),
    img = s.createImageData(k, k);
  for (let j = 0; j < img.data.length; j += 4) {
    const u = rng() * 255;
    img.data.set([u, u, u, 255], j);
  }
  s.putImageData(img, 0, 0);
  grain.globalAlpha = k < 16 ? 0.48 : k < 256 ? 0.26 : 0.205;
  grain.drawImage(s.canvas, 0, 0, N, N);
}
const data = grain.getImageData(0, 0, N, N).data;
function tex(c, srgb = false) {
  const t = new T.CanvasTexture(c.canvas);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  return t;
}
export function paint(type, scale, rough = 0.78, metalness = 0.02, options = {}) {
  const c = sheet(N),
    relief = sheet(N),
    r = sheet(N);
  c.fillStyle = '#5d493a';
  c.fillRect(0, 0, N, N);
  relief.fillStyle = '#151515';
  relief.fillRect(0, 0, N, N);
  const { nx = 1, ny = 1, draw, stagger = true } = options;
  const w = N / nx,
    h = N / ny;
  for (let j = 0; j < ny; j++) {
    const shift = stagger && j % 2 ? 0.5 : 0;
    for (let i = 0; i < nx + shift; i++) {
      const x = (i - shift) * w,
        y = j * h,
        a = rng();
      if (nx === 1) {
        c.fillStyle = '#e6e3df';
        c.fillRect(0, 0, N, N);
        relief.fillStyle = '#999';
        relief.fillRect(0, 0, N, N);
        break;
      }
      for (const layer of [c, relief]) {
        layer.shadowBlur = 4;
        layer.shadowColor = '#23160c';
        layer.fillStyle =
          layer === c ? 'hsl(' + (23 + 12 * a) + ' 24% ' + (71 + a * 23) + '%)' : '#bcbcbc';
        layer.beginPath();
        layer.roundRect(x + 1.6, y + 1.6, w - 2.5, h - 2.5, 2 + 3 * a);
        layer.fill();
        layer.shadowBlur = 0;
        layer.lineWidth = 2;
        layer.strokeStyle = '#fff7';
        layer.beginPath();
        layer.moveTo(x + 3, y + h - 6);
        layer.lineTo(x + 3, y + 4);
        layer.lineTo(x + w - 4, y + 4);
        layer.stroke();
        layer.fillStyle = '#2d1b0d4f';
        layer.fillRect(x + 4, y + h - 4, w - 7, 2);
      }
    }
  }
  if (draw) draw(c, relief);
  // 花磚鋪好後，按石縫磨去邊角，紋飾不跨越凹槽。
  if (type === 'marquetry' || type === 'paving') {
    const wear = random(482);
    for (let j = 0; j < ny; j++)
      for (let i = -1; i < nx + 1; i++) {
        const x = w * (i - (stagger && j % 2 ? 0.5 : 0)),
          y = h * j;
        c.fillStyle = wear() > 0.48 ? '#fff3dd1e' : '#573a2219';
        c.fillRect(x + 1.4, y + 1.4, w - 2.8, h - 2.8);
        c.beginPath();
        c.moveTo(x + w, y);
        c.lineTo(x, y);
        c.lineTo(x, y + h);
        c.strokeStyle = '#3c291dce';
        c.lineWidth = 1.33 + wear() * 0.96;
        c.stroke();
        // 從磚縫向內延伸的崩角與分叉裂縫，同步寫入高度圖。
        if (wear() < 0.38) {
          const split = new Path2D();
          let u = x + wear() * w,
            v = y;
          const dx = wear() * 6 - 3;
          split.moveTo(u, v);
          for (let m = 0; m < 11; m++) {
            u += dx + wear() * 8 - 4;
            v += 1.3 + wear() * 3.61;
            split.lineTo(u, v);
            if (m === 4) {
              split.lineTo(u - 6, v + 4);
              split.lineTo(u - 11, v + 13);
              split.moveTo(u, v);
            }
          }
          for (const layer of [c, relief]) {
            layer.lineWidth = 1.06;
            layer.strokeStyle = layer === c ? '#402012a3' : '#242424be';
            layer.stroke(split);
          }
        }
        for (let k = 0; k < 62; k++) {
          const u = k % 2 ? wear() * w : 0,
            v = k % 2 ? 0 : wear() * h;
          let r = 0.33 + wear() ** 3 * 2.35;
          for (const layer of [c, relief]) {
            layer.fillStyle = layer === c ? '#55341b60' : '#2227';
            layer.beginPath();
            layer.ellipse(x + u, y + v, r, r * 0.68, k, 0, tau);
            layer.fill();
          }
        }
      }
  }
  const alb = c.getImageData(0, 0, N, N),
    bump = relief.getImageData(0, 0, N, N),
    roughMap = r.createImageData(N, N);
  const patina = type === 'bronze' || type === 'verdigris' || type === 'forge',
    pitted = type === 'quay' || type === 'masonry' || type === 'salt';
  for (let k = 0; k < N * N; k++) {
    const j = 4 * k,
      f = data[j] - 127,
      u = k % N,
      v = k >> 10;
    const n = data[(((u * 3) % N) + N * ((v * 3) % N)) * 4] - 127;
    const pores = (rng() - 0.5) * (pitted ? 46 : 30),
      chip = pitted && n > 42 && rng() < 0.32 ? 72 : 0;
    const d =
      f * (patina ? 2.11 : type === 'paving' ? 2.22 : type === 'marquetry' ? 1.74 : 1.25) +
      pores +
      n * 0.39 -
      chip;
    const stain = patina ? Math.min(1, Math.max(0, (-f - 0.47 * n - 6) / 38)) : 0;
    for (let q = 0; q < 3; q++) {
      const color = alb.data[j + q];
      alb.data[j + q] = (color + d) * (1 - stain) + stain * [69, 151, 138][q];
      bump.data[j + q] += d * 0.49 + pores * 0.25;
      roughMap.data[j + q] = 202 + f * 0.65 + pores;
    }
    roughMap.data[j + 3] = 255;
  }
  c.putImageData(alb, 0, 0);
  relief.putImageData(bump, 0, 0);
  r.putImageData(roughMap, 0, 0);
  const mat = new T.MeshStandardMaterial({
    map: tex(c, true),
    bumpMap: tex(relief),
    roughnessMap: tex(r),
    metalness,
    roughness: rough,
    bumpScale: options.depth ?? 0.058,
  });
  if (scale) {
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        '#include <uv_vertex>',
        `
   #include <uv_vertex>
   vec3 p=position;
   vec3 n=normal;
   #ifdef USE_INSTANCING
     p=(instanceMatrix*vec4(p,1.)).xyz;
     n=mat3(instanceMatrix)*n;
   #endif
   vec2 uvM=abs(n.y)>max(abs(n.x),abs(n.z))?p.xz:abs(n.x)>abs(n.z)?p.zy:p.xy;
   vMapUv=vBumpMapUv=vRoughnessMapUv=uvM/${scale.toFixed(3)}+${type === 'marquetry' ? 'vec2(.5,.24)' : 'vec2(0.)'};`,
      );
      if (['masonry', 'quay', 'bronze', 'verdigris', 'hallTravertine'].includes(type)) {
        // 腰線以下的濺水、立面淋痕及氧化斑依世界位置生成，避免每棟重複。
        s.vertexShader =
          'varying vec3 agedPosition;\n' +
          s.vertexShader.replace('vec2 uvM=', 'agedPosition=(modelMatrix*vec4(p,1.)).xyz;vec2 uvM=');
        s.fragmentShader =
          'varying vec3 agedPosition;\n' +
          s.fragmentShader.replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        {vec3 wallP=agedPosition;
        float alt=wallP.y>330.?wallP.y-339.:wallP.y;
        vec2 wallDrip=vec2(dot(wallP.xz,vec2(.726,.467)),alt);
        float stain=texture2D(bumpMap,wallDrip*vec2(.074,.009)).r;
        float damp=texture2D(bumpMap,wallP.xz*.027+wallDrip*.006).r;
        float salts=texture2D(bumpMap,wallDrip*vec2(.518,.15)).r;
        float leak=smoothstep(.33,.66,stain)*(.38+.62*salts);
        float splash=1.-smoothstep(.21,1.44,alt+.72*(damp-.5));
        vec3 patina=${type === 'bronze' || type === 'verdigris' ? 'vec3(.17,.43,.34)' : 'vec3(.285,.237,.142)'};
        float mask=clamp(.32*leak+splash*(.25+.44*damp)+.17*smoothstep(.53,.74,salts),0.,.72);
        diffuseColor.rgb*=mix(vec3(1.12,1.075,1.03),patina,mask);
        diffuseColor.rgb+=.055*smoothstep(.53,.69,salts)*splash;
        // 細裂紋與溶蝕沿接縫沉積。依螢幕覆蓋率衰減，避免遠景閃爍。
        vec2 faceUV=vMapUv*vec2(${nx || 1}.0,${ny || 1}.0);
        faceUV.x+=.5*mod(floor(faceUV.y),2.);
        vec2 jointUV=abs(fract(faceUV)-.5);
        float rim=smoothstep(.413,.49,max(jointUV.x,jointUV.y));
        float grain=texture2D(bumpMap,wallDrip*vec2(.9,.67)+damp*.13).r;
        float run=texture2D(bumpMap,wallDrip*vec2(.31,.014)+damp*.019).r;
        float range=1.-smoothstep(22.,93.,distance(wallP,cameraPosition));
        float chip=smoothstep(.32,.69,grain*.51+salts*.37+stain*.27);
        float streak=smoothstep(.42,.65,run)*(.58+.42*chip);
        ${
          type === 'bronze' || type === 'verdigris'
            ? `
        float copper=smoothstep(.35,.78,leak*.48+streak*.52+grain*.16);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041,.153,.121)*(.46+salts),range*copper*.7);
        diffuseColor.rgb+=vec3(.15,.068,.019)*range*smoothstep(.61,.78,grain);`
            : `
        float rotted=rim*(1.-chip)*.46+streak*.27;
        float algae=smoothstep(.47,.83,chip*.37+stain*.58+run*.18)*splash;
        diffuseColor.rgb*=1.-range*rotted;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.064,.083,.019)*(.68+grain),algae*range*.76);
        diffuseColor.rgb+=vec3(.082,.063,.041)*rim*chip*range;`
        }
        }
        `,
          );
      }
      if (type === 'paving' || type === 'marquetry') {
        // 依鋪石實際分格調整顏色與粗糙度，投影不足一像素的接縫退至平均值。
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        vec2 course=vec2(vMapUv.x,1.-vMapUv.y)*vec2(${nx}.0,${ny}.0);
        vec2 footprint=max(fwidth(course),vec2(.00001));
        course.x+=.5*mod(floor(course.y),2.);
        vec2 tileId=floor(course);
        float seed=fract(52.982*fract(dot(tileId,vec2(.06711056,.00583715))));
        float grey=fract(114.58*fract(dot(tileId,vec2(.014132,.04942))));
        float closeRange=1.-smoothstep(.26,1.15,footprint.y);
        vec2 seamDist=.5-abs(fract(course)-.5);
        vec2 facet=1.-smoothstep(vec2(.004),.034+footprint,seamDist);
        float joint=max(facet.x,facet.y);
        float wear=texture2D(bumpMap,vMapUv*.367+vec2(.73,.252)).r;
        float intensity=${type === 'paving' ? '1.0' : '.38'};
        vec3 tint=mix(vec3(.84,.86,.91),vec3(1.12,1.01,.91),grey);
        diffuseColor.rgb*=mix(vec3(1.),tint*(.77+.57*seed)*(1.-.318*joint),closeRange*intensity);
        diffuseColor.rgb*=mix(.84,1.13,wear);
        `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+closeRange*(.26*joint-.092*grey),.41,1.);
        `,
          );
      }
    };
    mat.customProgramCacheKey = () => type + scale;
  }
  return mat;
}
function scroll(c, b) {
  for (const g of [c, b]) {
    g.save();
    g.translate(512, 512);
    const ink = (path, fill, line = 3) => {
      const p = new Path2D(path);
      g.fillStyle = g === c ? fill : '#acacac';
      g.fill(p);
      g.lineWidth = line;
      g.strokeStyle = g === c ? '#71452a' : '#656565';
      g.stroke(p);
    };
    g.globalAlpha = g === c ? 0.81 : 0.54;
    for (let j = 0; j < 4; j++) {
      g.rotate(pi / 2);
      for (const s of [-1, 1]) {
        g.save();
        g.scale(s, 1);
        ink(
          'M0 -55 C4 -199 87 -263 144 -260 C280 -252 213 -134 181 -164 C143 -194 235 -202 183 -233 C106 -279 23 -175 0 -55',
          '#c39546',
        );
        ink('M6 -80 Q100 -291 150 -216 Q85 -224 6 -80', '#78824b');
        ink('M12 -87 C80 -180 135 -180 159 -132 C93 -166 64 -97 12 -87', '#758446');
        ink('M19 -61 Q120 -132 147 -67 Q88 -96 19 -61', '#a4a265');
        ink('M190 -269 Q254 -314 349 -342 Q297 -270 190 -269', '#887e42');
        ink(
          'M35 -141 C32 -290 182 -336 277 -276 C330 -233 278 -129 240 -157 C209 -189 225 -218 246 -210 C261 -203 253 -178 267 -185 C308 -211 311 -274 237 -282 C122 -312 59 -209 35 -141',
          '#b98e40',
          2,
        );
        ink('M105 -100 Q187 -142 235 -61 Q157 -55 105 -100', '#817645', 2);
        ink('M276 -272 Q347 -283 373 -218 Q310 -227 276 -272', '#a25336', 2);
        ink('M85 -109 Q118 -153 140 -145 Q104 -114 85 -109', '#bf813b', 2);
        ink('M2 -267 Q37 -353 168 -351 Q72 -333 2 -267', '#b87640');
        g.restore();
      }
      g.save();
      g.translate(0, -408);
      for (let q = 0; q < 5; q++) {
        g.rotate(tau / 5);
        ink('M0 -8 Q-27 -38 0 -89 Q27 -38 0 -8', '#808544', 2);
        ink('M0 -14 Q-10 -50 0 -84 Q8 -44 0 -14', '#9e8849', 1);
      }
      g.restore();
      g.save();
      g.translate(351, -350);
      flower(0.56);
      g.restore();
    }
    flower(0.94);
    function flower(k) {
      g.scale(k, k);
      for (let j = 0; j < 8; j++) {
        g.rotate(pi / 4);
        ink('M0 0 Q-63 -54 0 -133 Q63 -54 0 0', '#a94832');
        ink('M0 0 C-90 -95 -13 -118 0 -93 C13 -118 90 -95 0 0', '#ffd6ac');
        ink('M0 0 Q-21 -33 0 -63 Q21 -33 0 0', '#d99c72', 2);
      }
      for (let j = 0; j < 9; j++) {
        g.rotate(tau / 9);
        g.beginPath();
        g.arc(0, -16, 7, 0, tau);
        g.fillStyle = '#efb644';
        g.fill();
        g.stroke();
      }
    }
    g.restore();
  }
}
export const limestone = paint('masonry', 5.2, 0.94, 0.015, { nx: 7, ny: 13, depth: 0.105 });
export const pavement = paint('paving', 7.42, 0.84, 0.03, { nx: 9, ny: 12, depth: 0.144 });
export const intarsia = paint('marquetry', 6.15, 0.73, 0.057, {
  nx: 9,
  ny: 13,
  draw: scroll,
  depth: 0.074,
});
export const bronze = paint('bronze', 6.8, 0.48, 0.82, { depth: 0.047 });
export const azur = paint('verdigris', 3.5, 0.53, 0.62, { depth: 0.044 });
export const quay = paint('quay', 19, 0.45, 0.13, { nx: 8, ny: 12, depth: 0.25 });
export const disk = new T.CylinderGeometry(1, 1, 1, 128);
export const sphere = new T.SphereGeometry(1, 16, 10);
export const hoop = new T.TorusGeometry(1, 0.025, 8, 64);
export const brass = 0xecaf62,
  teal = 0x51afa1,
  ebony = 0x473127;
export function pipe(parent, path, r, color, mat = metal, segments = 42) {
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
  const material = mat.clone();
  material.color.set(color);
  material.onBeforeCompile = mat.onBeforeCompile;
  material.customProgramCacheKey = mat.customProgramCacheKey;
  const m = mesh(parent, new T.TubeGeometry(curve, segments, r, 9, false), material);
  m.castShadow = true;
  return m;
}
export function shade(parent, x, y, z, w, d, strength = 0.6) {
  const tex = canvas(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#29150b');
    g.addColorStop(0.65, '#281408aa');
    g.addColorStop(1, '#21100800');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const m = mesh(
    parent,
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: strength, depthWrite: false }),
    x,
    y,
    z,
  );
  m.rotation.x = -pi / 2;
  return m;
}
