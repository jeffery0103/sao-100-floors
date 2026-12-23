// 天空隨血條變化（FR-9、sd D-8）：從本層設定衍生兩個變體，用 sky.setPreset 切換，不改塔鐘。
// 第三條血：她把線收進雙翼，天幕上的細線全滅，只剩極暗的夜空。
// 勝利：線墜下，晨光照進庭院。天幕改鎖在黎明，色調轉暖。
const clone = o => JSON.parse(JSON.stringify(o));

export function skyVariant(base, kind) {
  const p = clone(base);
  if (kind === 'base') return p;
  p.specials = { ...(p.specials || {}), aurora: null };
  if (kind === 'night') {
    p.id += '-bar3';
    p.stars = { brightness: 0.15, milkyWay: 0 };
    p.clouds = { ...p.clouds, coverage: 0.05 };
    p.atmosphere = { ...p.atmosphere, exposure: 0.7, gradient: { mix: 0.7, day: { zenith: '#020409', horizon: '#060b14' }, dusk: { zenith: '#020409', horizon: '#060b14' }, night: { zenith: '#010307', horizon: '#050a12' } } };
    p.fog = { ...p.fog, color: '#060c14' };
    return p;
  }
  if (kind === 'dawn') {
    p.id += '-dawn';
    p.time = { lock: 'dawn' };
    p.stars = { brightness: 0.5, milkyWay: 0.2 };
    p.atmosphere = { turbidity: 1.6, exposure: 1.1, tint: '#ffe6d6' };
    p.fog = { color: '#c9a99a', density: 0.0006, horizonHaze: 0.5 };
    p.clouds = { ...p.clouds, coverage: 0.2, color: '#f0c0b0' };
    return p;
  }
  throw new Error('不認得的天空變體：' + kind);
}
export const SKY_VARIANTS = ['base', 'night', 'dawn'];
