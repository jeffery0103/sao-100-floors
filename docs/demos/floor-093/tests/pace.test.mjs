// 動態解析度：忽快忽慢維持 100%，真的太重才降，順了調回
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPace } from '../fx/pace.mjs';
import { seeded } from './bots.mjs';

// cost(scale, 秒, 亂數) 回傳這一格的毫秒；回傳倍率的歷程與平均 FPS
function play(sec, cost, on = true, seed = 7) {
  const rnd = seeded(seed), log = []; let scale = 1, t = 0, n = 0, sum = 0; const p = createPace({ on, now: 0, apply: k => { scale = k; log.push([t / 1000, k]); } });
  while (t < sec * 1000) { const ms = cost(scale, t / 1000, rnd); t += ms; n++; if (t > 20000) sum += ms; else n = 0; p.sample(t, ms); }
  return { scale, log, low: Math.min(1, ...log.map(x => x[1])), fps: n / sum * 1000, p };
}
const vsync = ms => Math.max(16.7, ms);

const jitter = p => (k, t, r) => r() < p ? 33.4 : 16.7;
test('忽快忽慢（每秒約 3 到 5 格掉到 33 ms）：5 分鐘都維持 100%', () => { for (const p of [.05, .1]) for (let s = 1; s <= 4; s++) assert.equal(play(300, jitter(p), true, s).low, 1, `${p} seed ${s}`); });
test('降過之後，還有零星掉格也調得回來', () => { const j = jitter(.05); assert.equal(play(200, (k, t, r) => t < 20 ? 40 : j(k, t, r)).scale, 1); });
test('穩定的 60 與 120 FPS 都不降', () => { for (const ms of [16.7, 8.3]) assert.equal(play(60, () => ms).low, 1); });
test('全解析度要 26 ms（約 38 FPS）：會降，但不會一路降到底', t => {
  const r = play(300, k => vsync(4 + 22 * k * k)); assert.ok(r.low < 1 && r.low >= .8, '最低 ' + r.low); assert.ok(r.fps > 45, 'FPS ' + r.fps); t.diagnostic(`最低倍率 ${r.low}、平均 ${r.fps.toFixed(0)} FPS、改了 ${r.log.length} 次`);
});
test('一次只降一級；負擔消失後調回 100%', () => {
  const r = play(150, (k, t) => t < 20 ? 40 : 16.7); let was = 1; for (const [, k] of r.log) { assert.ok(Math.abs(k - was) < .101); was = k; } assert.equal(r.low, .6); assert.equal(r.scale, 1);
});
test('關閉時不動；reset 之後不拿舊的格子來算', () => {
  assert.equal(play(30, () => 40, false).log.length, 0);
  let n = 0; const p = createPace({ now: 0, apply: () => n++ }); for (let i = 0; i < 80; i++) p.sample(i * 40, 40); p.reset(3200); for (let i = 1; i < 400; i++) p.sample(3200 + i * 16.7, 16.7); assert.equal(n, 0);
});
