// 改寫自 floor-001/env-model-loader.js（MIT），新增 basePath 參數、風化注入與 InstancedMesh 批次建置
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

let _sharedLoader = null;

// 道具貼圖載入時依畫質檔位在 CPU 縮小，之後才上傳 GPU。
// high 不變；medium 的 normal、粗糙度／金屬度（含 AO）縮到 512，baseColor 不變；low／off 三種都縮到 512。
// ?tdMatCompat=f4f 還原成全部維持原尺寸（逗號可接其他材質相容的還原開關）。
const TEX_CAP = 512;
const MAT_COMPAT = new Set((new URLSearchParams(location.search).get("tdMatCompat") ?? "").split(",").map((t) => t.trim()).filter(Boolean));
const TEX_ROLES = { map: "color", emissiveMap: "color", normalMap: "normal", roughnessMap: "rough", metalnessMap: "rough", aoMap: "rough" };

function texShrinkRoles(quality) {
  if (MAT_COMPAT.has("f4f") || quality === "high") return null;
  if (quality === "medium") return { color: false, normal: true, rough: true };
  return { color: true, normal: true, rough: true }; // low、off 和不認得的值都走最省的
}

// 每個 Source 只縮一次（GLTFLoader 會讓複製出來的貼圖共用 Source）。失敗就保留原圖，不讓道具消失
async function shrinkMaterialTextures(root, quality, slug) {
  const roles = texShrinkRoles(quality);
  if (!roles) return;
  const sources = new Map();
  root.traverse((node) => {
    if (!node.isMesh) return;
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!mat) continue;
      for (const [slot, role] of Object.entries(TEX_ROLES)) {
        const tex = mat[slot];
        if (!tex || !tex.image || !roles[role]) continue;
        const entry = sources.get(tex.source) ?? { textures: new Set(), role };
        entry.textures.add(tex);
        sources.set(tex.source, entry);
      }
    }
  });
  const log = [], t0 = performance.now();
  await Promise.all([...sources].map(async ([source, { textures, role }]) => {
    const img = source.data;
    const w = img?.width, h = img?.height;
    if (!w || !h || Math.max(w, h) <= TEX_CAP) return;
    const k = TEX_CAP / Math.max(w, h);
    const nw = Math.max(1, Math.round(w * k)), nh = Math.max(1, Math.round(h * k));
    try {
      const bmp = await createImageBitmap(img, { resizeWidth: nw, resizeHeight: nh, resizeQuality: "high", premultiplyAlpha: "none", colorSpaceConversion: "none", imageOrientation: "none" });
      source.data = bmp;
      source.needsUpdate = true;
      for (const t of textures) t.needsUpdate = true;
      img.close?.();
      log.push({ role, from: `${w}x${h}`, to: `${nw}x${nh}` });
    } catch (err) {
      console.warn(`[prop-loader] ${slug} 貼圖縮小失敗，保留原尺寸:`, err);
    }
  }));
  if (typeof window !== "undefined") (window.__td ??= {}).propTexLog = [...(window.__td.propTexLog ?? []), { slug, quality, ms: Math.round(performance.now() - t0), shrunk: log }];
}

function getLoader() {
  if (_sharedLoader) return _sharedLoader;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  _sharedLoader = loader;
  return loader;
}

function isEmissiveSubMesh(mat) {
  if (!mat) return false;
  const n = (mat.name || "").toLowerCase();
  if (/(glass|bulb|emit|flame|lantern_light|glow)/.test(n)) return true;
  return Boolean(mat.transparent && (mat.opacity ?? 1.0) < 0.9);
}

function toStandardPropMat(rawMat) {
  if (!rawMat) return new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.25 });
  if (!rawMat.isMeshPhysicalMaterial && (rawMat.transmission || 0) === 0) return rawMat;
  const m = new THREE.MeshStandardMaterial({
    name: rawMat.name,
    color: rawMat.color ? rawMat.color.clone() : new THREE.Color(0xffffff),
    map: rawMat.map || null,
    normalMap: rawMat.normalMap || null,
    normalScale: rawMat.normalScale ? rawMat.normalScale.clone() : new THREE.Vector2(1, 1),
    roughnessMap: rawMat.roughnessMap || null,
    metalnessMap: rawMat.metalnessMap || null,
    aoMap: rawMat.aoMap || null,
    aoMapIntensity: rawMat.aoMapIntensity ?? 1.0,
    roughness: rawMat.roughness ?? 0.75,
    metalness: rawMat.metalness ?? 0.25,
    emissive: rawMat.emissive ? rawMat.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: rawMat.emissiveMap || null,
    emissiveIntensity: rawMat.emissiveIntensity ?? 0.0,
  });
  return m;
}

/**
 * Creates a cached, basePath-configurable GLB prop loader for Floor 80.
 */
export function createPropLoader({
  basePath = "./models/props/",
  version = "td4j2",
  onMaterial = null,
  getQuality = () => "medium", // 載入當下的畫質檔位（off／low／medium／high）
} = {}) {
  const cache = new Map();

  function loadAsset(slug, { targetHeight = 1.0, sinkY = 0.02 } = {}) {
    const key = `${slug}::${targetHeight}::${sinkY}`;
    if (cache.has(key)) return cache.get(key);

    const loader = getLoader();
    const url = `${basePath}${slug}.glb?v=${version}`;
    const promise = new Promise((resolve) => {
      loader.load(
        url,
        async (gltf) => {
          const root = gltf.scene;
          await shrinkMaterialTextures(root, getQuality(), slug);
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const scale = (targetHeight && size.y > 0.001) ? (targetHeight / size.y) : 1.0;
          const normMat = new THREE.Matrix4().makeTranslation(
            -center.x * scale,
            -box.min.y * scale - sinkY,
            -center.z * scale
          ).multiply(new THREE.Matrix4().makeScale(scale, scale, scale));

          const parts = [];
          const seenMats = new Set();
          let outMinY = Infinity;
          let outMaxY = -Infinity;
          root.traverse((node) => {
            if (!node.isMesh || !node.geometry) return;
            const geom = node.geometry.clone();
            // 將 KHR_mesh_quantization（Int16/Int8）位置與法線轉為 Float32Array，防止 applyMatrix4 超過 1.0 m 時 Int16 溢位反轉
            for (const attrName of ["position", "normal"]) {
              const attr = geom.getAttribute(attrName);
              if (attr && !(attr.array instanceof Float32Array)) {
                const arr = new Float32Array(attr.count * attr.itemSize);
                for (let i = 0; i < attr.count; i++) {
                  arr[i * attr.itemSize] = attr.getX(i);
                  if (attr.itemSize >= 2) arr[i * attr.itemSize + 1] = attr.getY(i);
                  if (attr.itemSize >= 3) arr[i * attr.itemSize + 2] = attr.getZ(i);
                }
                geom.setAttribute(attrName, new THREE.BufferAttribute(arr, attr.itemSize));
              }
            }
            const m = new THREE.Matrix4().multiplyMatrices(normMat, node.matrixWorld);
            geom.applyMatrix4(m);
            geom.computeBoundingBox();
            geom.computeBoundingSphere();
            if (geom.boundingBox) {
              outMinY = Math.min(outMinY, geom.boundingBox.min.y);
              outMaxY = Math.max(outMaxY, geom.boundingBox.max.y);
            }

            const rawMat = Array.isArray(node.material) ? node.material[0] : node.material;
            let mat = rawMat;
            const emissive = isEmissiveSubMesh(rawMat);
            if (emissive) {
              mat = new THREE.MeshBasicMaterial({
                name: rawMat?.name || "prop_emissive",
                color: new THREE.Color(0xffd28a).multiplyScalar(2.4),
              });
              mat.userData.isPropEmissive = true;
            } else {
              mat = toStandardPropMat(rawMat);
              if (!seenMats.has(mat)) {
                seenMats.add(mat);
                if (onMaterial) onMaterial(mat, slug);
              }
            }
            parts.push({ geometry: geom, material: mat, isEmissive: emissive });
          });

          if (!(outMaxY > outMinY)) {
            console.warn(`[prop-loader] Invalid Y orientation for ${slug}: minY=${outMinY}, maxY=${outMaxY}`);
            resolve(null);
            return;
          }
          resolve({
            slug,
            parts,
            minY: outMinY,
            maxY: outMaxY,
            width: size.x * scale,
            height: size.y * scale,
            depth: size.z * scale,
          });
        },
        undefined,
        (err) => {
          console.warn(`[prop-loader] Failed to load ${url}:`, err);
          resolve(null);
        }
      );
    });

    cache.set(key, promise);
    return promise;
  }

  /**
   * Builds one InstancedMesh per sub-mesh of a loaded prop asset.
   */
  async function createInstancedProp(slug, transforms, {
    targetHeight = 1.0,
    sinkY = 0.02,
    castShadow = false,
    receiveShadow = true,
  } = {}) {
    if (!transforms || transforms.length === 0) return [];
    const asset = await loadAsset(slug, { targetHeight, sinkY });
    if (!asset || asset.parts.length === 0) return [];

    const dummy = new THREE.Object3D();
    const meshes = [];
    for (const part of asset.parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, transforms.length);
      im.name = `prop_${slug}`;
      im.castShadow = castShadow && !part.isEmissive;
      im.receiveShadow = receiveShadow && !part.isEmissive;
      for (let i = 0; i < transforms.length; i++) {
        const t = transforms[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
        const s = t.s || 1.0;
        dummy.scale.set(t.sx || s, t.sy || s, t.sz || s);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      meshes.push(im);
    }
    return meshes;
  }

  return { loadAsset, createInstancedProp };
}
