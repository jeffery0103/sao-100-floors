// 環境細節：高度圖、地面細節貼圖、隨風擺動的草、深淺與泡沫水面、轉移門漩渦。
// 都是在既有材質上插入著色器片段，保留 three.js 的光影與霧。
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const tex = (n, srgb) => { const t = loader.load(new URL(`./assets/${n}.webp`, import.meta.url).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
let marks; const noise = () => (marks ||= tex('marks')); // G 色版為可拼接雜訊

/** 把地面網格的高度烘成貼圖。R 高度、G 草的密度遮罩 */
export function heightMap(geo, seg, size, mask = () => 1) {
  const n = seg + 1, p = geo.attributes.position, d = new Uint16Array(n * n * 4), h = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < n * n; i++) { d[i * 4] = h(p.getY(i)); d[i * 4 + 1] = h(mask(p.getX(i), p.getZ(i))); d[i * 4 + 3] = h(1); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { t, glsl: `vec4 landAt(vec2 w){ return texture2D(uLand, (w / ${size.toFixed(1)} + .5) * ${(seg / n).toFixed(6)} + ${(.5 / n).toFixed(6)}); }` };
}
const WORLD_V = q => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz;'); };

/** 地面：兩種尺度交錯取樣避免看出重複，近水處變暗變亮面 */
export function groundMaterial({ scale = .22, tint = 1, wet = false, bump = 1, rough = .92 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough }), d = tex('ground', true), n = tex('ground-nor');
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, { uD: { value: d }, uN: { value: n }, uNoise: { value: noise() } }); WORLD_V(q);
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform sampler2D uD, uN, uNoise; float gMix, gWet; vec2 gA, gB;`)
      .replace('#include <color_fragment>', `
      gA = vWp.xz * ${scale.toFixed(3)}; gB = mat2(.8, -.6, .6, .8) * vWp.xz * ${(scale * .61).toFixed(3)} + .37; float big = texture2D(uNoise, vWp.xz * .012).g; gMix = smoothstep(.42, .6, big);
      vec3 dd = mix(texture2D(uD, gA).rgb, texture2D(uD, gB).rgb, gMix); float far = smoothstep(18., 70., length(vWp - cameraPosition));
      dd = mix(dd, dd * (.7 + .6 * texture2D(uNoise, vWp.xz * .05).g), .8); gWet = ${wet ? 'smoothstep(.34, -.05, vWp.y + (big - .5) * .5)' : '0.'};
      diffuseColor.rgb = dd * mix(vec3(1.), vColor * ${(2.4 * tint).toFixed(2)}, ${wet ? '.62' : '.5'}); diffuseColor.rgb *= 1. - gWet * .5;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .28, gWet);')
      .replace('#include <normal_fragment_maps>', `vec2 gn = mix(texture2D(uN, gA).xy, (texture2D(uN, gB).xy - .5) * mat2(.8, -.6, .6, .8) + .5, gMix) * 2. - 1.; gn *= ${bump.toFixed(2)} * (1. - gWet * .45) * (1. - .7 * smoothstep(14., 60., length(vWp - cameraPosition)));
      normal = normalize(normal + (viewMatrix * vec4(gn.x, 0., gn.y, 0.)).xyz);`);
  }; return m;
}

/** 草：以鏡頭為中心循環鋪設，高度與疏密查高度圖。一次繪製 */
export function createGrass(scene, land, { size = 38, count = { high: 13000, medium: 8500, low: 2600 }, color = [0x33491d, 0x97a848], dry = 0xa58f4a, height = [.28, .75], range = [.02, 9], clump = [.4, .62], width = .034 } = {}) {
  const B = 7, pos = [], uv = [], ix = [], rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return v - Math.floor(v); };
  for (let b = 0; b < B; b++) { const a = b / B * 6.283 + rnd(b, 1), r = .05 + rnd(b, 2) * .15, h = .6 + rnd(b, 3) * .5, l = .15 + rnd(b, 4) * .35, o = pos.length / 3; for (let s = 0; s <= 3; s++) { const t = s / 3, w = (1 - t * t) * .5; for (const k of s < 3 ? [-1, 1] : [0]) { pos.push(Math.cos(a) * (r + l * t * t) - Math.sin(a) * k * w * .07, h * t, Math.sin(a) * (r + l * t * t) + Math.cos(a) * k * w * .07); uv.push(rnd(b, 5), t); } } for (const [x, y, z] of [[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4], [4, 5, 6]]) ix.push(o + x, o + y, o + z); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix);
  const N = count.high, I = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) I[i] = Math.random(); g.setAttribute('aI', new THREE.InstancedBufferAttribute(I, 4)); g.instanceCount = count.medium;
  const U = { uLand: { value: land.t }, uNoise: { value: noise() }, uT: { value: 0 }, uC: { value: new THREE.Vector2() }, uWind: { value: .4 }, uP: { value: new THREE.Vector3() } }, m = new THREE.MeshStandardMaterial({ roughness: .78, side: THREE.DoubleSide }), col = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, U); q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aI; uniform sampler2D uLand, uNoise; uniform float uT, uWind; uniform vec2 uC; uniform vec3 uP; varying vec3 vG; ${land.glsl}`)
      .replace('#include <begin_vertex>', `const float L = ${size.toFixed(1)}; vec2 w = uC + mod(aI.xy * L - uC + L * .5, L) - L * .5; vec4 ld = landAt(w); float d = length(w - uC) / (L * .5), t = uv.y;
      float n = texture2D(uNoise, w * .021).g, n2 = texture2D(uNoise, w * .09).g, k = smoothstep(${clump[0].toFixed(2)}, ${clump[1].toFixed(2)}, n + (aI.z - .5) * .16) * step(aI.w, ld.g) * smoothstep(1., .72, d) * smoothstep(${range[0].toFixed(2)}, ${(range[0] + .14).toFixed(2)}, ld.r) * step(ld.r, ${range[1].toFixed(2)});
      float hh = mix(${height[0].toFixed(2)}, ${height[1].toFixed(2)}, aI.z * .6 + n2 * .6) * k, a = aI.w * 6.283; mat2 rot = mat2(cos(a), sin(a), -sin(a), cos(a)); vec3 transformed = vec3(0.);
      vec2 b = rot * position.xz; vec2 gust = vec2(sin(uT * 1.7 + w.x * .35 + w.y * .2), cos(uT * 1.3 + w.y * .4)) * .06 + (texture2D(uNoise, w * .03 - uT * vec2(.05, .03)).g - .5) * vec2(1.1, .8) * uWind;
      vec2 away = w - uP.xz; float push = smoothstep(1.1, .15, length(away)) * step(abs(uP.y - ld.r), 1.2);
      transformed.xz = w + b * (.55 + hh) * step(.02, k) * ${(width / .034).toFixed(2)} + (gust * hh + normalize(away + .001) * push * .55 * hh) * t * t * 1.4; transformed.y = ld.r - .03 + position.y * hh * (1. - push * .5);
      vG = mix(${col(color[0])}, mix(${col(color[1])}, ${col(dry)}, smoothstep(.45, .85, uv.x * .5 + n2 * .6)), t * t * .5 + t * .5) * (.45 + .55 * t) * (.8 + aI.z * .4);`);
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', 'diffuseColor.rgb = vG;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  return { mesh, setQuality(q) { g.instanceCount = count[q]; }, update(t, cam, player, wind) { U.uT.value = t; U.uWind.value = wind; U.uC.value.set(cam.x, cam.z); if (player) U.uP.value.copy(player); } };
}

/** 水面：依水深由透到濃，岸邊泡沫與浮萍，下雨時有雨點漣漪 */
export function waterMaterial(land, ripple, { deep = 0x0d1f19, shallow = 0x4a5a3a, scum = 0x55702a } = {}) {
  const U = { uLand: { value: land.t }, uNoise: { value: noise() }, uRip: { value: ripple }, uT: { value: 0 }, uRain: { value: 0 }, uDeep: { value: new THREE.Color(deep) }, uShal: { value: new THREE.Color(shallow) }, uScum: { value: new THREE.Color(scum) } };
  const m = new THREE.MeshStandardMaterial({ roughness: .09, metalness: 0, transparent: true, envMapIntensity: .62 }); m.userData.u = U;
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, U); WORLD_V(q); q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform sampler2D uLand, uNoise, uRip; uniform float uT, uRain; uniform vec3 uDeep, uShal, uScum; float wFoam, wScum, wDep; ${land.glsl}
      vec2 rn(vec2 u){ return texture2D(uRip, u).xy * 2. - 1.; }
      vec2 drops(vec2 p, float s){ vec2 c = floor(p), f = fract(p) - .5; float h = fract(sin(dot(c, vec2(127.1, 311.7)) + s) * 43758.5), k = fract(uT * .9 + h); vec2 o = f - (vec2(fract(h * 7.3), fract(h * 13.7)) - .5) * .4; float d = length(o), r = k * .42; return o / (d + .01) * sin((d - r) * 46.) * exp(-pow(abs(d - r) * 14., 2.)) * (1. - k); }`)
      .replace('#include <color_fragment>', `
      vec2 w = vWp.xz; wDep = max(0., -landAt(w).r); float n1 = texture2D(uNoise, w * .035 + uT * .004).g, n2 = texture2D(uNoise, w * .17 - uT * .008).g, n3 = texture2D(uNoise, w * .62 + uT * vec2(.012, -.009)).g;
      float shore = wDep + (n2 - .5) * .13; wFoam = smoothstep(.13, .015, shore) * smoothstep(.42, .62, n3 + .16 * sin(uT * .9 + n1 * 14.)); wFoam = max(wFoam, smoothstep(.022, 0., abs(shore - .19 - .025 * sin(uT * .8 + n1 * 20.))) * smoothstep(.48, .64, n3) * .4);
      wScum = smoothstep(.57, .72, n1 + (n2 - .5) * .3) * smoothstep(.4, .52, n3 + (n1 - .5) * .7) * (.55 + .45 * smoothstep(.35, .5, texture2D(uNoise, w * 3.1).g)) * smoothstep(2.9, 1.2, wDep) * smoothstep(.02, .2, wDep);
      vec3 wc = mix(uShal, uDeep, 1. - exp(-wDep * 1.35)); float wa = mix(.34, .95, 1. - exp(-wDep * 1.9)); wc = mix(wc, uScum * (.55 + n3 * .8), wScum * .92); wc = mix(wc, vec3(.8, .86, .78), wFoam * .8);
      diffuseColor = vec4(wc, max(max(wa, wScum), wFoam * .9) * smoothstep(0., .04, wDep));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .85, max(wScum, wFoam));')
      .replace('#include <normal_fragment_maps>', `float wd = length(vWp - cameraPosition), wf = 1. / (1. + wd * .035);
      vec2 wn = rn(vWp.xz * .021 + uT * vec2(.009, .006)) * .6 + rn(vWp.zx * .058 - uT * vec2(.013, .009)) * .4 + rn(vWp.xz * .13 + uT * vec2(-.019, .023)) * .18; wn *= (.085 + uRain * .12) * wf; if (uRain > .01) wn += (drops(vWp.xz * 1.6, 1.) + drops(vWp.xz * 2.7 + 5., 7.)) * .5 * uRain * smoothstep(26., 6., wd); wn *= 1. - wScum * .7;
      normal = normalize((viewMatrix * vec4(wn.x, 1., wn.y, 0.)).xyz);`);
  }; return m;
}

/** 灰階表面貼圖（木板、樹皮、茅草、鏽鐵），顏色交給頂點色，同一張兼作凹凸 */
export function surface(name, { gain = 1.25, bump = 2.2, ...o } = {}) { const t = tex(name); return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: bump, color: new THREE.Color(gain, gain, gain), vertexColors: true, roughness: .86, ...o }); }

/** 轉移門：向中心收束的漩渦，邊緣破碎發亮 */
export function portalMesh(r, color = 0x59b8ff) {
  const u = { uN: { value: noise() }, uT: { value: 0 }, uC: { value: new THREE.Color(color) } };
  const m = new THREE.Mesh(new THREE.CircleGeometry(r * 1.12, 64), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`varying vec2 p; uniform sampler2D uN; uniform float uT; uniform vec3 uC;
    void main(){ float d = length(p) * 1.12, a = atan(p.y, p.x) / 6.28318; float tw = a * 2. + (1. - d) * 1.1 - uT * .05, l = log(d + .06) * .42 + uT * .06; float n = texture2D(uN, vec2(tw, l)).g, f = texture2D(uN, vec2(tw * 2. + .3, l * 2.1 + n * .35)).g;
    float s = smoothstep(.38, .72, n * .6 + f * .5), rim = d + (f - .5) * .22, e = exp(-pow(abs(rim - .95) / .07, 2.)), core = exp(-d * d * 7.); float al = clamp((.3 + s * .6) * smoothstep(1.02, .9, rim) + e, 0., 1.) * smoothstep(1.12, 1.06, d);
    vec3 c = uC * (.12 + s * .75) + mix(uC, vec3(1.), .5) * (e * 1.1 + core * .55 + smoothstep(.75, 1., s) * .35); gl_FragColor = vec4(c, al);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` })); m.renderOrder = 4; m.userData.tick = t => { u.uT.value = t; }; return m;
}
