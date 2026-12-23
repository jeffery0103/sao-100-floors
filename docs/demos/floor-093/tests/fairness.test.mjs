// world-rules §4 不變式 6、7：致命攻擊前兆至少 0.8 秒、每條血都有 Switch 窗口（NFR-13、NFR-14，TC-12、TC-13）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG, newGame, step, canSwitch } from '../rules/combat.mjs';
import { seeded, person, PEOPLE } from './bots.mjs';

const MIN_TELE = .8;
// 打一場，逐幀交給 each(g)；種子 100–159 和平衡測試相同
function run(seed, who, each) {
  const g = newGame(seeded(seed)), bot = person(PEOPLE[who], seeded(seed + 7777));
  while (!g.over && g.time < 600) { bot(g, 1 / 60); step(g, 1 / 60); each(g); g.events.length = 0; }
  return g;
}

test('設定表：每一招的前兆都至少 0.8 秒', () => {
  for (const [k, m] of Object.entries(CFG.moves)) assert.ok(m.tele >= MIN_TELE, `${k} 前兆 ${m.tele} 秒`);
});

test('實際打 60 場：每次從前兆到出劍都至少 0.8 秒，連招、Switch 後、花眠中都一樣', t => {
  let n = 0, low = 9;
  for (let s = 100; s < 160; s++) {
    let at = null, prev = null;
    run(s, 'normal', g => {
      const st = g.boss.state;
      if (st === 'tele' && prev !== 'tele') at = g.time;
      if (st === 'strike' && prev === 'tele') { const d = g.time - at; n++; low = Math.min(low, d); assert.ok(d >= MIN_TELE - 1e-6, `種子 ${s} ${g.boss.move} 只有 ${d.toFixed(3)} 秒`); }
      prev = st;
    });
  }
  t.diagnostic(`量了 ${n} 次出劍，最短前兆 ${low.toFixed(2)} 秒`);
  assert.ok(n > 1000, '出劍次數太少：' + n);
});

test('每條血都出現過 Switch 窗口；每條血的出招池都有能打開窗口的招', t => {
  const seen = [0, 0, 0];
  for (let s = 100; s < 160; s++) run(s, 'skilled', g => { if (canSwitch(g)) seen[g.boss.bar]++; });
  t.diagnostic(`可以 Switch 的幀數，第一到第三條血：${seen.join('、')}`);
  for (const k of [0, 1, 2]) assert.ok(seen[k] > 0, `第 ${k + 1} 條血沒有 Switch 窗口`);
  // 格擋成功會打開窗口；每條血至少要有一招可以格擋（不是只能閃）
  for (const [k, pool] of CFG.boss.pick.entries()) assert.ok(Object.keys(pool).some(m => CFG.moves[m].guard < 1), `第 ${k + 1} 條血沒有可格擋的招`);
});
