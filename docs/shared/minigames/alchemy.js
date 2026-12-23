// 煉金調製：研磨 → 依序投料 → 控火 → 依方向攪拌、看顏色 → 在對的顏色出鍋。
// 偏差會降品質，或做出失敗品、變種成品。
import { createBase, expose, clamp, lerp } from './core.js';

const GRIND_RATE = 0.45; // 按住研磨每秒細度增量（未衰減前）

/**
 * recipe: {id, name, item, order:[材料ID], grind?:{材料ID: 0–1 目標細度}, temp:[lo,hi] °C,
 *          stir:{dir:'cw'|'ccw', turns}, color:[r,g,b], base?:[r,g,b], failure?:{item,name},
 *          variants?:[{id, when:'hot'|'cold'|'reverse'|'over', item, name}]}
 * opts.names: 材料 ID → 顯示名稱（物件 {id:name} 或函式 id => name），提示與面板用；缺名時顯示 ID。
 */
export function createBrew(opts = {}) {
  const b = createBase('alchemy', opts);
  const r = { id: 'brew', name: '藥劑', item: 'brew', order: ['herb'], temp: [40, 50], color: [200, 160, 60], grind: {}, base: [90, 110, 90], stir: { dir: 'cw', turns: 3 }, variants: [], ...(opts.recipe || {}) };
  const w = b.diff.widen;
  const ambient = opts.ambient ?? 20;
  const pad = (w - 1) * 2;                                // 難度放寬溫度帶
  const band = [r.temp[0] - Math.max(0, pad), r.temp[1] + Math.max(0, pad)];
  const s = {
    gi: 0, ground: r.order.map(() => 0), added: [], orderErr: 0, temp: ambient, holding: false,
    stirs: { cw: 0, ccw: 0 }, mix: 0, inBand: 0, above: 0, below: 0, brewTime: 0, bubbles: 0,
  };
  const target = (id) => r.grind[id] ?? 0.6;
  const nameOf = (id) => (typeof opts.names === 'function' ? opts.names(id) : opts.names?.[id]) || id;
  b.setPhase('grind');

  const color = () => {
    const t = clamp(s.mix, 0, 1);
    let c = r.base.map((v, i) => lerp(v, r.color[i], t));
    if (s.mix > 1) c = c.map((v) => lerp(v, 70, clamp((s.mix - 1) * 2))); // 攪過頭變混濁
    return c.map(Math.round);
  };
  const colorMatch = () => clamp(1 - Math.abs(s.mix - 1) * 2.2);

  function decant() {
    const grindAcc = 1 - r.order.reduce((a, id, i) => a + Math.abs(s.ground[i] - target(id)), 0) / r.order.length;
    const bandFrac = s.brewTime ? s.inBand / s.brewTime : 0;
    const cm = colorMatch();
    const missing = r.order.length - s.added.length;
    if (missing > 0 || s.orderErr >= 2 || cm < 0.15 || (s.inBand + s.above) / s.brewTime < 0.25) {
      b.emit('ruined', {});
      return b.finish('fail', { reason: missing > 0 ? 'missing' : s.orderErr >= 2 ? 'order' : cm < 0.15 ? 'color' : 'heat', item: r.failure?.item || null, name: r.failure?.name || null, color: color() });
    }
    const conds = {
      hot: s.above / s.brewTime > 0.3, cold: s.below / s.brewTime > 0.4,
      reverse: s.stirs.cw + s.stirs.ccw > 0 && s.stirs[r.stir.dir] === 0, over: s.mix > 1.08 && cm >= 0.6,
    };
    const variant = r.variants.find((v) => conds[v.when]) || null;
    const score = 0.35 * bandFrac + 0.35 * cm + 0.2 * clamp(grindAcc) + 0.1 * (s.orderErr ? 0 : 1);
    b.emit('decant', { color: color(), variant: variant?.id || null });
    return b.finish('success', { score, item: variant?.item || r.item, name: variant?.name || r.name, variant, color: color(), orderErrors: s.orderErr });
  }

  const impl = {
    snapshot: () => ({
      recipe: { id: r.id, name: r.name, order: r.order.slice(), orderNames: r.order.map(nameOf), temp: r.temp.slice(), stir: { ...r.stir } },
      grinding: b.phase === 'grind' ? { id: r.order[s.gi], fineness: +s.ground[s.gi].toFixed(2), target: target(r.order[s.gi]) } : null,
      ground: s.ground.map((x) => +x.toFixed(2)), added: s.added.slice(), temp: +s.temp.toFixed(1), band,
      stirs: { ...s.stirs }, mix: +s.mix.toFixed(3), color: color(), bubbles: +s.bubbles.toFixed(2), holding: s.holding,
    }),
    press() {
      // 只記錄按下；研磨與加火都在 step() 依按住時間推進，點一下不會前進
      s.holding = true;
      return { ok: true };
    },
    release() { s.holding = false; return { ok: true }; },
    choose(c = {}) {
      if (b.phase === 'grind' && c.next) {
        s.gi += 1; if (s.gi >= r.order.length) b.setPhase('brew');
        return { ok: true };
      }
      if (b.phase !== 'brew') return { ok: false, reason: 'not-now' };
      if (c.add !== undefined) {
        if (!r.order.includes(c.add) || s.added.includes(c.add)) return { ok: false, reason: 'bad-ingredient' };
        const right = r.order[s.added.length] === c.add;
        if (!right) s.orderErr += 1;
        s.added.push(c.add); s.temp -= 3;
        b.emit('add', { id: c.add, inOrder: right });
        return { ok: true, inOrder: right };
      }
      if (c.stir) {
        if (s.added.length < r.order.length) return { ok: false, reason: 'not-all-added' };
        s.stirs[c.stir] = (s.stirs[c.stir] || 0) + 1;
        const inB = s.temp >= band[0] && s.temp <= band[1];
        // 方向對、溫度對才往目標色推進；方向錯推得慢；過熱仍會反應（可能成變種），太冷幾乎不變
        const step = (c.stir === r.stir.dir ? 1 : 0.6) * (inB ? 1 : s.temp > band[1] ? 0.85 : 0.25) / r.stir.turns;
        s.mix += step;
        b.emit('stir', { dir: c.stir, color: color() });
        return { ok: true, mix: +s.mix.toFixed(3) };
      }
      if (c.decant) return { ok: true, outcome: decant() };
      return { ok: false, reason: 'not-now' };
    },
    step(dt) {
      if (b.phase === 'grind') {
        if (!s.holding) return;
        // 按住才研磨：細度隨時間增加，越細越難再磨
        const g = s.ground[s.gi]; s.ground[s.gi] = clamp(g + GRIND_RATE * dt * (1 - g * 0.5));
        s.grindTick = (s.grindTick || 0) + dt;
        if (s.grindTick >= 0.25) { s.grindTick = 0; b.emit('grind', { id: r.order[s.gi], fineness: +s.ground[s.gi].toFixed(2) }); }
        return;
      }
      if (b.phase !== 'brew') return;
      s.brewTime += dt;
      s.temp += s.holding ? 9 * dt : -(s.temp - ambient) * 0.06 * dt;
      if (s.temp >= band[0] && s.temp <= band[1]) s.inBand += dt; else if (s.temp > band[1]) s.above += dt; else s.below += dt;
      s.bubbles = clamp((s.temp - band[0] + 6) / 14);
      if (s.temp > band[1] + 25) { b.emit('boil-over', {}); b.finish('fail', { reason: 'boil-over', item: r.failure?.item || null, name: r.failure?.name || null }); }
    },
    auto: () => ({ item: r.item, name: r.name, color: r.color }),
    hints: () => ({ grind: [`按住研磨${nameOf(r.order[s.gi])}，細度到目標刻度就換下一樣`], brew: [`依序投入：${r.order.map(nameOf).join(' → ')}`, `${r.temp[0]}–${r.temp[1]}°C，${r.stir.dir === 'cw' ? '順時針' : '逆時針'} ${r.stir.turns} 圈`, '顏色到目標就出鍋'] }[b.phase] || []),
  };
  return expose(b, impl);
}
