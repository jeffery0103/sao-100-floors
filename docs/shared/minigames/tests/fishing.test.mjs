import test from 'node:test';
import assert from 'node:assert/strict';
import { createFishing, eligibleFish, SAMPLE_FISH } from '../fishing.js';
import { FISH } from '../sample-data.js';
import { run } from './helpers.mjs';

const castAndWait = (g, hold = 0.9) => { g.press(); g.step(hold); g.release(); };
const skilled = (st, g) => {
  if (st.phase === 'bite') g.press();
  if (st.phase !== 'fight') return;
  if (!st.holding && st.tension < 0.65 * st.maxTension) g.press();
  else if (st.holding && st.tension > 0.8 * st.maxTension) g.release();
};

test('拋竿：蓄力往返，弧線預覽，放手才拋出', () => {
  const g = createFishing({ seed: 1, zone: 'lake' });
  g.press(); g.step(0.6);
  const st = g.state;
  assert.equal(st.phase, 'cast'); assert.ok(st.power > 0.4 && st.power < 0.6); assert.equal(st.arc.length, 9);
  g.step(1.2); assert.ok(g.state.power < 0.6, '超過頂點會回落');
  g.release(); assert.equal(g.phase, 'wait'); assert.ok(g.state.distance > 1);
});

test('熟練收放可釣上魚，回傳魚種、尺寸、稀有度、品質', () => {
  for (let seed = 1; seed <= 15; seed += 1) {
    const g = createFishing({ seed, zone: 'lake', hour: 22, species: FISH, weather: 'fog' });
    castAndWait(g);
    const r = run(g, skilled, 200);
    assert.equal(r.status, 'success', `seed ${seed}: ${r.reason}`);
    assert.ok(r.species && r.size > 0 && r.rarity && ['poor', 'normal', 'good', 'perfect'].includes(r.quality));
  }
});

test('一直按住收線：張力爆表斷線', () => {
  const g = createFishing({ seed: 3, zone: 'lake', hour: 22, line: { strength: 0.7 } });
  castAndWait(g);
  const r = run(g, (st, gg) => { if (st.phase === 'bite') gg.press(); }, 200);
  assert.equal(r.status, 'fail'); assert.equal(r.reason, 'snap');
  assert.ok(g.events().some((e) => e.type === 'snap'));
});

test('完全不收線：魚脫鉤或拉光線', () => {
  const g = createFishing({ seed: 4, zone: 'lake' });
  castAndWait(g);
  const r = run(g, (st, gg) => { if (st.phase === 'bite') { gg.press(); gg.release(); } }, 200);
  assert.equal(r.status, 'fail'); assert.ok(['slack', 'line-out'].includes(r.reason));
});

test('假咬：試咬時揚竿會嚇跑魚，三次失敗', () => {
  const g = createFishing({ seed: 5, species: [{ ...SAMPLE_FISH[0], nibbles: [3, 3], wait: [6, 6] }] });
  castAndWait(g);
  let spooks = 0;
  run(g, (st, gg) => { if (st.phase === 'wait' && st.bobber >= 0.3) { gg.press(); gg.release(); spooks += 1; } }, 80);
  assert.ok(g.events().some((e) => e.type === 'nibble'));
  assert.equal(g.result().reason, 'spooked'); assert.equal(spooks, 3);
});

test('咬鉤沒反應三次 = missed；咬鉤窗依難度放寬', () => {
  const g = createFishing({ seed: 6 });
  castAndWait(g);
  assert.equal(run(g, () => {}, 200).reason, 'missed');
  const win = (d) => { const x = createFishing({ seed: 6, difficulty: d }); castAndWait(x); run(x, () => {}, 60); return x.events().find((e) => e.type === 'bite').window; };
  assert.ok(win('easy') > win('hard'));
});

test('依時段、天氣、地點、距離篩魚', () => {
  const night = eligibleFish(SAMPLE_FISH, { zone: 'deep', hour: 23, distance: 15 }).map((f) => f.id);
  assert.ok(night.includes('lantern-pike'));
  assert.ok(!eligibleFish(SAMPLE_FISH, { zone: 'deep', hour: 12, distance: 15 }).some((f) => f.id === 'lantern-pike'));
  assert.ok(!eligibleFish(SAMPLE_FISH, { zone: 'deep', hour: 23, distance: 5 }).some((f) => f.id === 'lantern-pike'));
  const g = createFishing({ seed: 1, zone: 'nowhere' }); castAndWait(g);
  assert.equal(run(g, () => {}, 30).reason, 'no-fish');
});

test('同種子結果相同；好釣竿張力上限較高', () => {
  const play = (o) => { const g = createFishing({ seed: 9, zone: 'lake', ...o }); castAndWait(g); return run(g, skilled, 200); };
  assert.deepEqual(play({}), play({}));
  const g = createFishing({ seed: 1, line: { strength: 1.4 } }); assert.equal(g.state.maxTension, 1.4);
});

test('自動完成與結束後輸入', () => {
  const g = createFishing({ seed: 2, zone: 'lake' });
  const r = g.autoComplete('good');
  assert.equal(r.outcome.status, 'skipped'); assert.equal(r.outcome.quality, 'good'); assert.ok(r.outcome.species);
  assert.equal(g.press().reason, 'finished'); assert.equal(g.autoComplete().ok, false);
});
