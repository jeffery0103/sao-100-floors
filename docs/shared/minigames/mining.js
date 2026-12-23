// 採礦：敲擊探紋（聽聲找裂縫）→ 礦石轉動時對準裂縫、用合適力道下鎬 → 礦塊脫落。
// 打偏或太用力會崩角，降低純度。
import { createBase, expose, clamp } from './core.js';

const angDiff = (a, b) => { const d = Math.abs(((a - b) % 360 + 540) % 360 - 180); return d; };

/** ore: {id, name, item, hardness 0–1, cracks 1–4, drift 度/秒, hits 需要幾次好擊} */
export function createMining(opts = {}) {
  const b = createBase('mining', opts);
  const ore = { hardness: 0.5, cracks: 2, drift: 30, hits: 3, ...(opts.ore || { id: 'ore', name: '礦石', item: 'ore' }) };
  const w = b.diff.widen;
  const tol = 14 * w;                       // 鎬尖對準裂縫的容差（度）
  const cracks = Array.from({ length: ore.cracks }, () => ({ angle: Math.floor(b.rng() * 360), found: false }));
  const s = { rot: 0, dir: 1, holding: false, power: 0, chargeAt: 0, purity: 1, good: 0, strikes: 0, taps: 0, turnIn: 2 };
  b.setPhase('survey');
  const at = (c) => (c.angle + s.rot) % 360;   // 裂縫目前位置；鎬固定在 0 度（正上方）

  const impl = {
    snapshot: () => ({
      ore: { id: ore.id, name: ore.name, hardness: ore.hardness }, rotation: +s.rot.toFixed(1),
      cracks: cracks.map((c) => ({ found: c.found, angle: c.found ? +at(c).toFixed(1) : null })),
      power: +s.power.toFixed(3), powerBand: [+(ore.hardness - 0.12 * w).toFixed(3), +(ore.hardness + 0.15 * w).toFixed(3)],
      purity: +s.purity.toFixed(3), progress: +(s.good / ore.hits).toFixed(3), strikes: s.strikes, tolerance: tol,
    }),
    choose(c = {}) {
      // 探紋：輕敲礦面某角度，靠近裂縫會「清脆」並標出裂縫
      if (c.tap !== undefined && (b.phase === 'survey' || b.phase === 'strike')) {
        s.taps += 1;
        const near = cracks.map((k) => ({ k, d: angDiff(at(k), c.tap) })).sort((x, y) => x.d - y.d)[0];
        const ring = near.d <= 40 * w;
        if (ring) near.k.found = true;
        b.emit('tap', { sound: ring ? 'ring' : 'thud' });
        if (ring && b.phase === 'survey') b.setPhase('strike');
        return { ok: true, sound: ring ? 'ring' : 'thud' };
      }
      if (c.strike && b.phase === 'survey') { b.setPhase('strike'); return { ok: true }; }
      return { ok: false, reason: 'not-now' };
    },
    press() {
      if (b.phase === 'survey') b.setPhase('strike');
      s.holding = true; s.chargeAt = b.time; s.power = 0; return { ok: true };
    },
    release() {
      if (!s.holding) return { ok: true };
      s.holding = false; s.strikes += 1;
      const hit = cracks.find((k) => angDiff(at(k), 0) <= tol);
      const [lo, hi] = [ore.hardness - 0.12 * w, ore.hardness + 0.15 * w];
      let res;
      if (!hit) { s.purity -= 0.12; res = 'off'; }
      else if (s.power > hi) { s.purity -= 0.15; s.good += 1; res = 'too-hard'; hit.found = true; }
      else if (s.power < lo) { res = 'too-soft'; hit.found = true; }
      else { s.good += 1; res = 'clean'; hit.found = true; }
      b.emit('strike', { result: res, power: +s.power.toFixed(2) });
      s.power = 0;
      if (s.purity <= 0.05) { b.emit('shatter', {}); return { ok: true, result: res, outcome: b.finish('fail', { reason: 'shattered' }) }; }
      if (s.good >= ore.hits) {
        const eff = clamp(ore.hits / s.strikes);
        b.emit('break-free', {});
        b.finish('success', { score: 0.7 * s.purity + 0.3 * eff, item: ore.item, name: ore.name, purity: +s.purity.toFixed(2) });
      }
      return { ok: true, result: res };
    },
    step(dt) {
      // 礦石在台上緩慢轉動，偶爾反轉（裂縫跟著移動）
      s.turnIn -= dt;
      if (s.turnIn <= 0) { s.dir = b.rng() < 0.5 ? -1 : 1; s.turnIn = 1.5 + b.rng() * 2; }
      s.rot = (s.rot + s.dir * ore.drift * dt / Math.max(0.6, w) + 360) % 360;
      if (s.holding) { const t = ((b.time - s.chargeAt) % 2) ; s.power = t <= 1 ? t : 2 - t; }
    },
    auto: () => ({ item: ore.item, name: ore.name }),
    hints: () => ({ survey: ['點礦石邊緣敲擊，清脆聲代表裂縫'], strike: ['裂縫轉到頂端時放手下鎬', '力道停在綠區'] }[b.phase] || []),
  };
  return expose(b, impl);
}
