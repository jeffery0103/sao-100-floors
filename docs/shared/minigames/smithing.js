// 鍛打：鼓風加熱到對的火色 → 出爐依指示敲擊（部位 + 輕重）→ 冷了回爐 → 在對的溫度淬火。
// 成品品質可交給 S20 鍛造（docs/shared/forge）當作附加資訊。
import { createBase, expose, clamp } from './core.js';

/** 火色對照（°C 下限），畫面用來上色。 */
export const GLOW = [
  { name: '暗紅', t: 650, rgb: [120, 20, 10] }, { name: '櫻紅', t: 750, rgb: [190, 40, 20] },
  { name: '橙紅', t: 850, rgb: [230, 90, 20] }, { name: '亮橙', t: 950, rgb: [250, 150, 40] },
  { name: '橘黃', t: 1050, rgb: [255, 200, 70] }, { name: '亮黃', t: 1150, rgb: [255, 240, 150] },
];
export const glowOf = (t) => [...GLOW].reverse().find((g) => t >= g.t) || { name: '黑', t: 0, rgb: [50, 45, 45] };

/**
 * recipe: {id, name, item, glow:'橙紅', strikes:[{spot, force:'light'|'heavy'}], spots?:[部位], quench?:[lo,hi]}
 */
export function createSmithing(opts = {}) {
  const b = createBase('smithing', opts);
  const r = { glow: '橙紅', quench: [300, 420], strikes: [{ spot: 'body', force: 'heavy' }], ...(opts.recipe || {}) };
  const spots = r.spots || [...new Set(r.strikes.map((x) => x.spot))];
  const w = b.diff.widen;
  const g = GLOW.find((x) => x.name === r.glow) || GLOW[2];
  const work = [g.t - 60 * w, g.t + 100 * w];          // 可鍛溫度區
  const workMin = work[0] - 150;                       // 低於此溫度敲擊會裂
  const s = { temp: 25, holding: false, holdAt: 0, idx: 0, spot: spots[0], right: 0, wrong: 0, integrity: 1, reheats: 0, quench: 0 };
  b.setPhase('heat');

  const impl = {
    snapshot: () => ({
      recipe: { id: r.id, name: r.name, glow: r.glow }, temp: Math.round(s.temp), glow: glowOf(s.temp).name, glowRgb: glowOf(s.temp).rgb,
      work: work.map(Math.round), workMin: Math.round(workMin), quenchBand: r.quench, spots, spot: s.spot,
      next: b.phase === 'hammer' ? r.strikes[s.idx] || null : null, done: s.idx, total: r.strikes.length,
      integrity: +s.integrity.toFixed(3), holding: s.holding, charge: s.holding ? +Math.min(1, (b.time - s.holdAt) / 0.7).toFixed(2) : 0,
    }),
    press() { s.holding = true; s.holdAt = b.time; return { ok: true }; },
    release() {
      const held = b.time - s.holdAt; s.holding = false;
      if (b.phase !== 'hammer') return { ok: true };
      const force = held >= 0.35 ? 'heavy' : 'light';
      const want = r.strikes[s.idx];
      if (s.temp < workMin) { s.integrity -= 0.25; b.emit('crack', {}); }
      const ok = want.spot === s.spot && want.force === force;
      if (ok) s.right += 1; else s.wrong += 1;
      s.idx += 1; s.temp -= 25;
      b.emit('strike', { spot: s.spot, force, correct: ok });
      if (s.integrity <= 0) { b.finish('fail', { reason: 'cracked' }); return { ok: true }; }
      if (s.idx >= r.strikes.length) b.setPhase('quench');
      return { ok: true, correct: ok, force };
    },
    choose(c = {}) {
      if (c.pull && b.phase === 'heat') {
        if (s.temp < work[0] - 200) return { ok: false, reason: 'too-cold' };
        b.setPhase('hammer'); b.emit('pull', { temp: Math.round(s.temp) }); return { ok: true };
      }
      if (c.spot !== undefined && b.phase === 'hammer') { if (!spots.includes(c.spot)) return { ok: false, reason: 'bad-spot' }; s.spot = c.spot; return { ok: true }; }
      if (c.reheat && b.phase === 'hammer') { s.reheats += 1; b.setPhase('heat'); return { ok: true }; }
      if (c.quench && b.phase === 'quench') {
        const [lo, hi] = r.quench; const pad = (w - 1) * 60;
        const d = s.temp < lo - pad ? (lo - pad - s.temp) : s.temp > hi + pad ? (s.temp - hi - pad) : 0;
        s.quench = clamp(1 - d / 200);
        b.emit('quench', { temp: Math.round(s.temp), result: d === 0 ? 'clean' : s.temp > hi ? 'warp' : 'soft' });
        const acc = s.right / r.strikes.length;
        const score = 0.45 * acc + 0.3 * clamp(s.integrity - s.reheats * 0.04) + 0.25 * s.quench;
        return { ok: true, outcome: b.finish('success', { score, item: r.item, name: r.name, accuracy: +acc.toFixed(2), reheats: s.reheats }) };
      }
      return { ok: false, reason: 'not-now' };
    },
    step(dt) {
      if (b.phase === 'heat') s.temp += s.holding ? 260 * dt : 40 * dt * (s.temp < 600 ? 1 : 0);   // 按住鼓風
      else s.temp = Math.max(25, s.temp - (b.phase === 'quench' ? 90 : 60) * dt);
      if (b.phase === 'heat' && s.temp > work[1] + 250) { s.integrity -= 0.1 * dt * 10; if (s.integrity <= 0) b.finish('fail', { reason: 'burnt' }); }
    },
    auto: () => ({ item: r.item, name: r.name }),
    hints: () => ({ heat: [`按住鼓風，燒到「${r.glow}」再出爐`], hammer: ['點選部位，短按輕敲、長按重敲', '顏色變暗就回爐'], quench: [`冷到 ${r.quench[0]}–${r.quench[1]}°C 時淬火`] }[b.phase] || []),
  };
  return expose(b, impl);
}

/**
 * 接 S20：forge.craft 成功後，把鍛打品質記在樓層自己的資料上。
 * 回傳建議附加值（耐久倍率），是否採用由樓層決定。
 */
export function smithingBonus(outcome) {
  if (!outcome || !(outcome.status === 'success' || outcome.status === 'skipped')) return null;
  return { quality: outcome.quality, durabilityMul: { poor: 0.9, normal: 1, good: 1.1, perfect: 1.2 }[outcome.quality] ?? 1 };
}
