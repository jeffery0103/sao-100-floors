import test from 'node:test';
import assert from 'node:assert/strict';
import { createMining } from '../mining.js';
import { createSmithing, smithingBonus } from '../smithing.js';
import { ORES, SMITH_RECIPES } from '../sample-data.js';
import { run } from './helpers.mjs';

const ore = ORES[1];
// 探紋：每 30 度敲一下直到找到裂縫
function survey(g) { for (let a = 0; a < 360 && g.phase === 'survey'; a += 30) g.choose({ tap: a }); }
// 等裂縫轉到頂端附近，蓄力到合適力道再放手
function strikeWell(g) {
  const [lo, hi] = g.state.powerBand; const want = (lo + hi) / 2;
  return run(g, (st, gg) => {
    const near = st.cracks.some((c) => c.found && Math.min(c.angle, 360 - c.angle) < st.tolerance * 0.4);
    if (!st.power && near && !gg.__h) { gg.press(); gg.__h = true; }
    if (gg.__h && st.power >= want - 0.02) { gg.release(); gg.__h = false; }
  }, 120);
}

test('採礦：敲擊聽聲找裂縫，對準裂縫用合適力道 → 成功、純度高', () => {
  const g = createMining({ ore, seed: 1 });
  survey(g);
  assert.equal(g.phase, 'strike'); assert.ok(g.events().some((e) => e.sound === 'ring'));
  const r = strikeWell(g);
  assert.equal(r.status, 'success'); assert.ok(r.purity >= 0.8, String(r.purity));
});

test('採礦：亂敲會崩角到碎裂；太用力降純度', () => {
  const g = createMining({ ore, seed: 2 });
  g.choose({ strike: true });
  const r = run(g, (st, gg) => { if (!gg.__h) { gg.press(); gg.__h = 1; } else { gg.release(); gg.__h = 0; } }, 60);
  assert.equal(r.status, 'fail'); assert.equal(r.reason, 'shattered');
  const h = createMining({ ore: { ...ore, cracks: 1, drift: 0 }, seed: 3 }); survey(h);
  h.__crack = 0;
  const hard = run(h, (st, gg) => {
    const c = st.cracks[0]; if (Math.min(c.angle, 360 - c.angle) > st.tolerance) { gg.choose({ tap: 0 }); return; }
    if (!gg.__h) { gg.press(); gg.__h = true; } else if (st.power >= 0.99) { gg.release(); gg.__h = false; }
  }, 60);
  assert.ok(h.events().some((e) => e.result === 'too-hard') || hard.status !== 'success' || hard.purity < 1);
});

test('採礦：同種子裂縫相同；難度改變容差', () => {
  assert.deepEqual(createMining({ ore, seed: 5 }).state, createMining({ ore, seed: 5 }).state);
  assert.ok(createMining({ ore, difficulty: 'easy' }).state.tolerance > createMining({ ore, difficulty: 'hard' }).state.tolerance);
});

const rec = SMITH_RECIPES[0];
function heatUp(g) {
  for (let t = 0; t < 20 && g.phase === 'heat'; t += 0.05) {
    const st = g.state;
    if (st.temp < st.work[0] + 40) { if (!st.holding) g.press(); } else { g.release(); g.choose({ pull: true }); }
    g.step(0.05);
  }
}
function forgeWell(g, { recipe = rec, quenchAt = (g.state.quenchBand[0] + g.state.quenchBand[1]) / 2, cold = false } = {}) {
  heatUp(g);
  for (const want of recipe.strikes) {
    if (!cold && g.state.temp < g.state.work[0]) { g.choose({ reheat: true }); heatUp(g); }
    if (cold) g.step(12);
    g.choose({ spot: want.spot }); g.press(); g.step(want.force === 'heavy' ? 0.5 : 0.1); g.release();
    if (g.done) return g.result();
  }
  run(g, (st, gg) => { if (st.temp <= quenchAt) gg.choose({ quench: true }); }, 30);
  return g.result();
}

test('鍛打：燒到火色、依部位與輕重敲、適溫淬火 → 高品質', () => {
  const r = forgeWell(createSmithing({ recipe: rec, seed: 1 }));
  assert.equal(r.status, 'success'); assert.equal(r.accuracy, 1); assert.ok(['good', 'perfect'].includes(r.quality));
  assert.equal(smithingBonus(r).durabilityMul >= 1.1, true);
  assert.equal(smithingBonus({ status: 'fail' }), null);
});

test('鍛打：冷敲會裂；敲錯部位或輕重降低準確度；淬火太早變形', () => {
  const cold = forgeWell(createSmithing({ recipe: SMITH_RECIPES[1], seed: 1 }), { recipe: SMITH_RECIPES[1], cold: true });
  assert.ok(cold.status === 'fail' ? cold.reason === 'cracked' : cold.score < 0.7);
  const g = createSmithing({ recipe: rec, seed: 1 });
  heatUp(g);
  for (let k = 0; k < rec.strikes.length; k += 1) { g.choose({ spot: g.state.spots.at(-1) }); g.press(); g.step(0.5); g.release(); }
  g.choose({ quench: true });
  const r = g.result();
  assert.ok(r.accuracy < 1); assert.ok(g.events().some((e) => e.type === 'quench' && e.result === 'warp'));
  assert.equal(createSmithing({ recipe: rec }).choose({ spot: 'x' }).reason, 'not-now');
});

test('鍛打：一直鼓風會燒壞', () => {
  const g = createSmithing({ recipe: rec, seed: 1 }); g.press(); g.step(30);
  assert.equal(g.result().reason, 'burnt');
});
