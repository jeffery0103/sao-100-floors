// 料理：依食譜步驟進行——備料切塊、控火（指針維持在火力區）、看熟度加料／翻面、熟了起鍋。
import { createBase, expose, clamp } from './core.js';

export const HEAT_BANDS = { low: [0.15, 0.4], mid: [0.4, 0.65], high: [0.65, 0.9] };

/**
 * dish: {id, name, item, steps:[...], vessel?:'pan'|'pot'}（vessel 只給面板用；省略時有加蓋步驟就用鍋）
 *  {do:'chop', count}                        連點切塊，節奏越平均越好
 *  {do:'heat', band:'low'|'mid'|'high', secs} 按住加火、放開減火，在區內累計秒數
 *  {do:'add', item, at:0–1}                   熟度到 at 附近時加入（choose({add:item})）
 *  {do:'flip', at}                            翻面（choose({flip:true})）
 *  {do:'cover', at}                           加蓋（choose({cover:true})）
 *  {do:'serve', at}                           起鍋（choose({serve:true})）
 */
export function createCooking(opts = {}) {
  const b = createBase('cooking', opts);
  const dish = { steps: [{ do: 'heat', band: 'mid', secs: 4 }, { do: 'serve', at: 1 }], ...(opts.dish || {}) };
  const w = b.diff.widen;
  const win = 0.12 * w;                         // 時機容差（熟度）
  const s = { i: 0, heat: 0, holding: false, done: 0, burn: 0, inBand: 0, chops: [], scores: [] };
  const step = () => dish.steps[s.i];
  const enter = () => { const st = step(); if (st) { b.setPhase(st.do); b.emit('step', { index: s.i, step: { ...st } }); } };
  const next = (score) => { s.scores.push(clamp(score)); s.i += 1; s.inBand = 0; if (s.i >= dish.steps.length) finish(); else enter(); };
  function finish() {
    const avg = s.scores.reduce((a, x) => a + x, 0) / Math.max(1, s.scores.length);
    b.finish('success', { score: avg * (1 - s.burn * 0.6), item: dish.item, name: dish.name, doneness: +s.done.toFixed(2), burnt: +s.burn.toFixed(2) });
  }
  // 目前火力區：沿用最近一個 heat 步驟
  const bandNow = () => { for (let k = Math.min(s.i, dish.steps.length - 1); k >= 0; k -= 1) { const st = dish.steps[k]; if (st?.do === 'heat') return HEAT_BANDS[st.band] || HEAT_BANDS.mid; } return HEAT_BANDS.mid; };
  const timing = (at) => clamp(1 - Math.abs(s.done - at) / (win * 2.5));

  const impl = {
    snapshot: () => {
      const st = step();
      return { dish: { id: dish.id, name: dish.name, vessel: dish.vessel || null }, plan: dish.steps.map((x) => x.do), step: st ? { index: s.i, ...st } : null, steps: dish.steps.length,
        heat: +s.heat.toFixed(3), band: bandNow(), doneness: +s.done.toFixed(3), burn: +s.burn.toFixed(3),
        inBand: +s.inBand.toFixed(2), chops: s.chops.length, holding: s.holding, window: win };
    },
    press() {
      s.holding = true;
      if (b.phase === 'chop') {
        s.chops.push(b.time); b.emit('chop', { n: s.chops.length });
        if (s.chops.length >= (step().count || 4)) {
          const gaps = s.chops.slice(1).map((t, k) => t - s.chops[k]);
          const mean = gaps.reduce((a, x) => a + x, 0) / Math.max(1, gaps.length);
          const dev = gaps.reduce((a, x) => a + Math.abs(x - mean), 0) / Math.max(1, gaps.length);
          s.chops = []; s.holding = false;
          next(1 - (dev / Math.max(0.05, mean)) * 1.2 / b.diff.widen);
        }
      }
      return { ok: true };
    },
    release() { s.holding = false; return { ok: true }; },
    choose(c = {}) {
      const st = step();
      if (!st || !['add', 'flip', 'cover', 'serve'].includes(st.do) || c[st.do] === undefined) return { ok: false, reason: 'not-now' };
      if (st.do === 'add' && st.item && c.add !== st.item) return { ok: false, reason: 'wrong-item' };
      const sc = timing(st.at ?? 0.5);
      b.emit(st.do, { timing: +sc.toFixed(2) });
      if (st.do === 'flip') s.done = Math.min(s.done, 0.6 + (s.done - 0.6) * 0.5);
      next(sc);
      return { ok: true, timing: +sc.toFixed(2) };
    },
    step(dt) {
      const st = step();
      if (!st || b.phase === 'chop') return;
      s.heat = clamp(s.heat + (s.holding ? 0.45 : -0.3) * dt);
      const [lo, hi] = bandNow();
      const pad = (w - 1) * 0.05;
      s.done = Math.min(1.5, s.done + s.heat * dt * 0.12);
      if (s.heat > hi + 0.1 + pad) { s.burn = clamp(s.burn + dt * 0.08); if (s.burn >= 1) { b.finish('fail', { reason: 'burnt' }); return; } }
      if (st.do === 'heat') {
        if (s.heat >= lo - pad && s.heat <= hi + pad) s.inBand += dt;
        if (s.inBand >= (st.secs || 3)) next(1 - s.burn);
      } else if (s.done > (st.at ?? 0.5) + win * 3) {
        b.emit('late', { step: st.do });
        if (st.do === 'serve') { b.finish('fail', { reason: 'overcooked' }); return; }
        next(0.1);
      }
    },
    auto: () => ({ item: dish.item, name: dish.name }),
    hints: () => ({ chop: ['等速連點切塊'], heat: ['按住加火，讓指針停在火力區'], add: ['熟度到標記時加料'], flip: ['熟度到標記時翻面'], cover: ['熟度到標記時加蓋'], serve: ['熟度到標記時起鍋'] }[b.phase] || []),
  };
  enter();
  return expose(b, impl);
}
