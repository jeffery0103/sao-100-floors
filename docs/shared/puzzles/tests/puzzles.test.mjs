import test from 'node:test';
import assert from 'node:assert/strict';
import { createBullsCows, createLightsOut, createSequence, createTimingBar, createPuzzle, loadPuzzle, qualityOf } from '../puzzles.js';

const seeded = (s = 1) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

test('1A2B 計分、勝利與次數用盡', () => {
  const g = createBullsCows({ length: 4, maxTries: 3, rng: seeded(7) });
  const sec = g.state.secret;
  assert.equal(new Set(sec).size, 4);
  const rev = [...sec].reverse().join('');
  const rr = g.input(rev);
  assert.equal(rr.a + rr.b, 4);
  const r = g.input(sec);
  assert.equal(r.a, 4); assert.equal(r.solved, true);
  assert.equal(g.input(sec).reason, 'finished');
  const h = createBullsCows({ length: 3, maxTries: 2, rng: seeded(3) });
  const wrong = [...'0123456789'].filter((d) => !h.state.secret.includes(d)).slice(0, 3).join('');
  assert.deepEqual([h.input(wrong).a, h.input(wrong).left], [0, 0]);
  assert.equal(h.result().status, 'failed');
});

test('1A2B 非法輸入不丟錯', () => {
  const g = createBullsCows({ length: 4, rng: seeded(2) });
  assert.equal(g.input('12').reason, 'bad_guess');
  assert.equal(g.input('12a4').reason, 'bad_guess');
  assert.equal(g.input('1123').reason, 'repeat_digit');
  assert.equal(createBullsCows({ length: 7 }).reason, 'bad_length');
  const d = createBullsCows({ length: 4, unique: false, rng: seeded(9) });
  assert.equal(d.input('1123').ok, true);
});

test('燈陣保證可解，照解答按完即解開', () => {
  const g = createLightsOut({ size: 4, rng: seeded(5) });
  assert.ok(!g.solved());
  const sol = [...g.state.solution];
  let last;
  sol.forEach((v, i) => { if (v) last = g.input(i % 4, Math.floor(i / 4)); });
  assert.equal(last.solved, true);
  assert.equal(g.result().status, 'solved');
  assert.equal(createLightsOut({ size: 3 }).input(5, 0).reason, 'bad_cell');
});

test('順序記憶：步驟進度、錯誤重來、失敗上限', () => {
  const g = createSequence({ length: 3, symbols: ['A', 'B'], maxFails: 2, rng: seeded(4) });
  const seq = g.show();
  assert.deepEqual(g.input(seq[0]), { ok: true, correct: true, step: 1, total: 3, solved: false });
  const wrong = seq[1] === 'A' ? 'B' : 'A';
  assert.equal(g.input(wrong).step, 0);
  assert.equal(g.input('Z').reason, 'bad_symbol');
  for (const s of seq) g.input(s);
  assert.equal(g.result().status, 'solved');
  const f = createSequence({ length: 2, symbols: ['A', 'B'], maxFails: 1, rng: seeded(4) });
  f.input(f.show()[0] === 'A' ? 'B' : 'A');
  assert.equal(f.result().status, 'failed');
});

test('時機條：距離轉品質', () => {
  let t = 0;
  const mk = () => createTimingBar({ speed: 1, zone: 0.1, target: 0.5, attempts: 2, now: () => t });
  const g = mk(); t = 250;
  assert.equal(g.input().quality, 'perfect');
  t = 0; const h = mk(); t = 50; // 指標 0.1
  const r = h.input(); assert.equal(r.quality, 'poor'); assert.equal(h.result().status, 'playing');
  t = 230; assert.equal(h.input().quality, 'good'); assert.equal(h.quality(), 'good');
  assert.deepEqual([0, 0.05, 0.1, 0.2].map((d) => qualityOf(d, 0.1)), ['perfect', 'good', 'normal', 'poor']);
  assert.equal(createTimingBar({ zone: 0.6 }).reason, 'bad_options');
});

test('提示與跳過政策：失敗 N 次後開放，費用只回報', () => {
  const g = createSequence({ length: 2, symbols: ['A', 'B'], maxFails: 0, hintAfter: 1, skipAfter: 2, skipCost: { col: 50 }, rng: seeded(8) });
  assert.equal(g.hint().reason, 'hint_locked');
  assert.equal(g.skip().reason, 'skip_locked');
  const bad = g.show()[0] === 'A' ? 'B' : 'A';
  g.input(bad);
  assert.equal(g.hint().symbol, g.show()[0]);
  g.input(bad);
  assert.deepEqual(g.skip(), { ok: true, cost: { col: 50 } });
  assert.deepEqual(g.result(), { done: true, status: 'skipped', fails: 2, skipped: true });
});

test('存檔與讀檔、版本檢查', () => {
  const g = createPuzzle('bulls-cows', { length: 4, rng: seeded(11) });
  g.input('0123');
  const data = JSON.parse(JSON.stringify(g.toJSON()));
  const h = loadPuzzle(data, { rng: seeded(99) });
  assert.equal(h.state.secret, g.state.secret);
  assert.equal(h.state.history.length, 1);
  assert.equal(loadPuzzle({ ...data, v: 99 }).reason, 'bad_version');
  assert.equal(createPuzzle('nope').reason, 'unknown_type');
  const lo = createLightsOut({ size: 3, rng: seeded(6) });
  const lo2 = loadPuzzle(lo.toJSON());
  assert.deepEqual(lo2.state.grid, lo.state.grid);
  lo2.input(0, 0);
  assert.notDeepEqual(lo2.state.grid, lo.state.grid);
  assert.equal(lo.load({ v: 1, type: 'sequence' }).reason, 'bad_type');
});

test('時機條：時鐘回撥時指針仍在 0~1', () => {
  let t = 10000;
  const g = createTimingBar({ speed: 0.7, now: () => t, rng: seeded(4) });
  for (const back of [1, 333, 1234, 9999]) {
    const p = g.pointer(10000 - back);
    assert.ok(p >= 0 && p <= 1, `pointer ${p}`);
  }
});

test('load() 缺少或錯誤的 state 不丟錯', () => {
  const g = createSequence({ rng: seeded(5) });
  for (const st of [undefined, null, 3, 'x', []]) {
    assert.equal(g.load({ v: 1, type: 'sequence', state: st }).reason, 'bad_state');
  }
  assert.equal(loadPuzzle({ v: 1, type: 'sequence', opts: {} }).reason, 'bad_state');
});

test('燈陣提示：solution 全 0 時回報 no_hint', () => {
  const g = createLightsOut({ size: 3, hintAfter: 1, rng: seeded(6) });
  g.state.fails = 1;
  g.state.solution = g.state.solution.map(() => 0);
  assert.equal(g.hint().reason, 'no_hint');
});

test('opts 為唯讀且不含 rng', () => {
  const g = createSequence({ symbols: ['X', 'Y'], rng: seeded(1) });
  assert.deepEqual(g.opts.symbols, ['X', 'Y']);
  assert.equal(g.opts.rng, undefined);
  assert.ok(Object.isFrozen(g.opts));
});
