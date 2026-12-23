// 採藥：辨認 → 撥土 → 選工具 → 順著根向施力取出。品質 = 根完整度 + 新鮮度 + 處理方式。
import { createBase, expose, clamp } from './core.js';

/** 每種採法的施力參數：lo–hi 為有效施力範圍，need 為每段所需秒數。 */
export const HERB_METHODS = {
  dig: { label: '挖根', lo: 0.35, hi: 0.7, need: 1.2, rate: 0.55 },
  cut: { label: '剪莖', lo: 0.25, hi: 0.6, need: 0.8, rate: 0.7 },
  pinch: { label: '摘花', lo: 0.15, hi: 0.38, need: 0.5, rate: 0.6 },
};

const inHours = (h, hrs) => !hrs || (hrs[0] <= hrs[1] ? h >= hrs[0] && h < hrs[1] : h >= hrs[0] || h < hrs[1]);

/**
 * herb: {id, name, item, method:'dig'|'cut'|'pinch', branches?, bestHours?, feature?, lookalike?, difference?, art?, lookalikeArt?}
 * art / lookalikeArt：圖鑑卡與田間用的圖檔 URL（可選）；沒給就畫與田間相同的向量葉形
 * opts: {field: 植株數, decoys: 混入幾株相似種, hour}
 */
export function createHerbGathering(opts = {}) {
  const b = createBase('herbs', opts);
  const herb = { method: 'dig', branches: 3, ...(opts.herb || { id: 'herb', name: '草藥', item: 'herb' }) };
  const m = HERB_METHODS[herb.method] || HERB_METHODS.dig;
  const w = b.diff.widen;
  const n = opts.field ?? 7;
  const decoys = Math.min(n - 1, opts.decoys ?? 3);

  // 田裡的植株：一株正確，數株相似種，其餘雜草。variant 0 正確、1 相似、2 雜草（給畫面用）
  const slots = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) { const j = Math.floor(b.rng() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  const plants = slots.map((slot, k) => ({
    i: k, x: +(0.1 + 0.8 * ((slot % 4) + 0.5) / 4 + (b.rng() - 0.5) * 0.06).toFixed(3),
    y: +(0.25 + 0.5 * Math.floor(slot / 4) / Math.max(1, Math.ceil(n / 4) - 1 || 1) + (b.rng() - 0.5) * 0.06).toFixed(3),
    variant: k === 0 ? 0 : k <= decoys ? 1 : 2,
  }));
  const branchCount = herb.method === 'dig' ? Math.max(1, herb.branches) : 1;
  const branches = Array.from({ length: branchCount }, () => ({ angle: Math.round((b.rng() - 0.5) * 80), progress: 0, snapped: false }));

  const s = { wrong: 0, soil: 1, scuff: 0, holding: false, tool: null, toolOk: true, pressure: 0, pull: 0, cur: 0, intact: 1, over: 0 };
  const fresh = () => clamp((inHours(opts.hour ?? 12, herb.bestHours) ? 1 : 0.75) - s.wrong * 0.12 - Math.max(0, b.time - 45) * 0.005);

  b.setPhase('find');
  const finishOk = () => {
    const handling = s.toolOk ? 1 - s.scuff : 0.3;
    const score = 0.5 * s.intact + 0.3 * fresh() + 0.2 * clamp(handling);
    b.emit('harvest', { intact: +s.intact.toFixed(2) });
    b.finish('success', { score, item: herb.item, name: herb.name, intact: +s.intact.toFixed(2), freshness: +fresh().toFixed(2), toolOk: s.toolOk });
  };

  const impl = {
    snapshot: () => ({
      herb: { id: herb.id, name: herb.name, feature: herb.feature, method: herb.method, art: herb.art || null, lookalikeArt: herb.lookalikeArt || null },
      plants: b.phase === 'find' ? plants.map((p) => ({ ...p })) : null,
      soil: +s.soil.toFixed(3), scuff: +s.scuff.toFixed(3), tool: s.tool, holding: s.holding, pressure: +s.pressure.toFixed(3), band: [m.lo, +(m.hi + (w - 1) * 0.12).toFixed(3)],
      pullAngle: s.pull, branch: b.phase === 'extract' ? { index: s.cur, of: branches.length, ...branches[s.cur] } : null,
      branches: branches.map((x) => ({ ...x, progress: +x.progress.toFixed(2) })), intact: +s.intact.toFixed(3), wrong: s.wrong, freshness: +fresh().toFixed(3),
    }),
    choose(c = {}) {
      if (b.phase === 'find' && c.plant !== undefined) {
        const p = plants[c.plant];
        if (!p) return { ok: false, reason: 'bad-plant' };
        if (p.variant === 0) { b.emit('found', {}); b.setPhase('clear'); return { ok: true, correct: true }; }
        s.wrong += 1; b.emit('wrong-plant', { lookalike: p.variant === 1, difference: herb.difference || null });
        if (s.wrong >= 4) b.finish('fail', { reason: 'trampled' });
        return { ok: true, correct: false, difference: herb.difference || null };
      }
      if (b.phase === 'tool' && c.tool) {
        if (!HERB_METHODS[c.tool]) return { ok: false, reason: 'bad-tool' };
        s.tool = c.tool; s.toolOk = c.tool === herb.method;
        b.emit('tool', { tool: c.tool, correct: s.toolOk });
        if (!s.toolOk) { s.intact *= herb.method === 'dig' ? 0.5 : 0.75; }
        b.setPhase('extract');
        return { ok: true, correct: s.toolOk };
      }
      if (b.phase === 'extract' && c.angle !== undefined) { s.pull = clamp(Math.round(c.angle), -90, 90); return { ok: true }; }
      return { ok: false, reason: 'not-now' };
    },
    press() { s.holding = true; return { ok: true }; },
    release() {
      s.holding = false;
      if (b.phase === 'clear' && s.soil <= 0.1) { b.emit('cleared', {}); b.setPhase('tool'); }
      return { ok: true };
    },
    step(dt) {
      if (b.phase === 'clear') {
        if (s.holding) {
          if (s.soil > 0) s.soil = Math.max(0, s.soil - dt * 0.6);
          else { s.scuff = clamp(s.scuff + dt * 0.25 / w); if (Math.floor((b.time - dt) * 2) !== Math.floor(b.time * 2)) b.emit('scuff', {}); }
        }
      } else if (b.phase === 'extract') {
        const br = branches[s.cur];
        const mis = Math.abs(s.pull - br.angle) / 90;           // 偏離根向越多，越容易斷
        const hi = m.hi + (w - 1) * 0.12 - mis * 0.25;
        s.pressure = s.holding ? s.pressure + m.rate * dt : Math.max(0, s.pressure - dt * 0.9);
        if (s.pressure >= m.lo && s.pressure <= hi) br.progress = clamp(br.progress + dt / m.need);
        if (s.pressure > hi) {
          s.over += dt;
          if (s.over > 0.1) {
            br.snapped = true; s.intact = clamp(s.intact - 1 / branches.length * (herb.method === 'dig' ? 1 : 0.6));
            b.emit('snap', { branch: s.cur }); s.pressure = 0; s.over = 0; s.holding = false;
            s.cur += 1;
          }
        } else s.over = 0;
        if (s.cur < branches.length && br.progress >= 1) { b.emit('branch-free', { branch: s.cur }); s.cur += 1; s.pressure *= 0.4; }
        if (s.cur >= branches.length) { if (s.intact <= 0.01) b.finish('fail', { reason: 'snapped' }); else finishOk(); }
      }
    },
    auto: () => ({ item: herb.item, name: herb.name }),
    hints: () => ({ find: [`特徵：${herb.feature || '對照圖鑑'}`], clear: ['按住撥土，土清乾淨就放手'], tool: [`這種要${m.label}`], extract: ['施力停在綠區，拖曳對準根的方向'] }[b.phase] || []),
  };
  return expose(b, impl);
}
