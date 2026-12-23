// 貼圖陣列：把共用 PBR 貼圖與本層自製遮罩在 GPU 上合成兩個 2D 陣列（顏色＋粗糙度、法線），整個場景共用一個材質。
// MIT. ai_assisted: true, human_reviewed: false
import * as THREE from 'three';

const PBR = '../floor-001/textures/pbr/';                        // 共用貼圖以相對路徑引用，不複製檔案
export const LAYER = { cobble: 0, castle_stone: 1, plaster: 2, roof: 3, oak_wood: 4, steel: 5, strata: 6, petal: 7, detail: 8 };
const SHARED = ['cobble', 'castle_stone', 'plaster', 'roof', 'oak_wood'];
const OWN = ['steel', 'strata', 'petal', 'detail'];

const quad = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
  uniforms, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
});

export function loadTexture(loader, url, { srgb = false, mip = true } = {}) {
  return loader.loadAsync(url).then((t) => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.generateMipmaps = mip;
    t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    return t;
  });
}

export async function buildArrays(renderer, loader, size, onFile = () => {}) {
  const names = [...SHARED, ...OWN], n = names.length;
  const make = (format) => {
    const rt = new THREE.WebGLArrayRenderTarget(size, size, n, {
      format, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping
    });
    rt.texture.colorSpace = THREE.NoColorSpace;
    rt.texture.anisotropy = Math.min(size > 512 ? 8 : 2, renderer.capabilities.getMaxAnisotropy());
    return rt;
  };
  const color = make(THREE.RGBAFormat), normal = make(THREE.RGFormat);
  const files = names.map((k, i) => i < SHARED.length
    ? [`${PBR}${k}_diff.webp`, `${PBR}${k}_nor.webp`, `${PBR}${k}_rough.webp`]
    : [`./tex/${k}.webp`, `./tex/${k}-n.webp`]);
  const tex = await Promise.all(files.map((f) => Promise.all(f.map((u) => loadTexture(loader, u, { mip: false }).then((t) => { onFile(); return t; })))));

  const mat = quad('uniform sampler2D a, b; uniform float k; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(a, vUv).rgb, mix(1., texture2D(b, vUv).g, k)); }',
    { a: { value: null }, b: { value: null }, k: { value: 0 } });
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const keep = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  // 逐層繪製；mip 只在最後一層後產生一次
  for (const [rt, pick] of [[color, 0], [normal, 1]]) {
    rt.texture.generateMipmaps = false;
    for (let i = 0; i < n; i++) {
      if (i === n - 1) rt.texture.generateMipmaps = true;
      mat.uniforms.a.value = tex[i][pick];
      mat.uniforms.b.value = tex[i][2] ?? tex[i][0];
      mat.uniforms.k.value = pick === 0 && tex[i][2] ? 1 : 0;
      renderer.setRenderTarget(rt, i);
      renderer.render(scene, cam);
    }
  }
  renderer.setRenderTarget(null);
  renderer.toneMapping = keep;
  tex.flat().forEach((t) => t.dispose());
  mesh.geometry.dispose();
  mat.dispose();
  return { color, normal, dispose() { color.dispose(); normal.dispose(); } };
}
