// 區域表（sd-api §2）。座標換算：樓層 README 的 (x, y) 向北為正，場景是 x 向東、z 向南，所以是 (x, -y)。
// 批次 1 只有眠櫻庭；櫻並木道與城內在之後的批次加入。
export const ZONES = {
  court: { kind: 'boss', origin: { x: 0, z: -480 }, load: () => import('./court.mjs') },
};
export const DEFAULT_ZONE = 'court';
export const pickZone = (search = '') => { const z = new URLSearchParams(search).get('zone'); return z && Object.hasOwn(ZONES, z) ? z : DEFAULT_ZONE; };
export async function load(id) { return (await ZONES[id].load()).createZone; }
