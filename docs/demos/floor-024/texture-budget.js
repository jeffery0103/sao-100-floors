// Keeps texture memory inside the 180 MB budget: every glb except the heroes, the Boss and the town
// kit is shrunk to 512 px as it loads, so a 1024 px set (about 16 MB) costs 4 MB.
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';

const FULL = /(^|\/)(hero_|arms|town|boss|weapon_)/;
export const LIMIT = 512;
// Hand-sized harbor props (rail knots, the fish basket) only ever fill a few dozen pixels, so 256 px is plenty.
const SMALL = /(^|\/)(bridge-knot|fish-basket)/;
export const SMALL_LIMIT = 256;

export function wanted(url) {
  return !FULL.test(String(url));
}

export async function shrink(root, max = LIMIT) {
  const sources = new Map();
  // Relief (normal and bump) maps only shade small surface detail, so they get half the colour map's size.
  const relief = new Set(['normalMap', 'bumpMap']);
  root.traverse(o => {
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const [key, t] of Object.entries(m)) {
        const size = t?.isTexture && t.image && Math.max(t.image.width, t.image.height);
        const cap = relief.has(key) ? max / 2 : max;
        if (size && typeof createImageBitmap === 'function') sources.set(t.source, {size, cap: Math.max(cap, sources.get(t.source)?.cap ?? 0)});
      }
    }
  });
  await Promise.all([...sources].filter(([, {size, cap}]) => size > cap).map(async ([source, {size, cap}]) => {
    const image = source.data, scale = cap / size;
    const small = await createImageBitmap(image, {
      resizeWidth: Math.round(image.width * scale), resizeHeight: Math.round(image.height * scale),
      resizeQuality: 'high', colorSpaceConversion: 'none'
    });
    source.data = small;
    source.needsUpdate = true;
    image.close?.();
  }));
}

let patched = false;
export function limitTextures() {
  const loader = getSmartGltfLoader();
  if (patched) return loader;
  patched = true;
  const load = loader.loadAsync.bind(loader);
  loader.loadAsync = async (url, ...rest) => {
    const gltf = await load(url, ...rest);
    if (wanted(url)) await shrink(gltf.scene, SMALL.test(String(url)) ? SMALL_LIMIT : LIMIT);
    return gltf;
  };
  return loader;
}

// A deck that is not used is taken out, so its textures are neither counted nor uploaded.
export function dropDecks(model) {
  const decks = [];
  model.traverse(o => { if (/_Deck(_Low)?$/.test(o.name)) decks.push(o); });
  for (const o of decks) o.removeFromParent();
}
