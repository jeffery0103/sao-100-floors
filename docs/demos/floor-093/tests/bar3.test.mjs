// 第三條血的出招順序與花眠之擁保底（FR-5，TC-7、TC-8）。300 場模擬較慢，獨立成檔讓 node --test 平行執行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG, newGame, step, nextBar } from '../rules/combat.mjs';
import { seeded, person, PEOPLE } from './bots.mjs';

// 從開場直接跳到第三條血：和打空兩條血走同一段程式
function atBar3(seed, who = 'normal') {
  const g = newGame(seeded(seed)), bot = person(PEOPLE[who], seeded(seed + 7777));
  nextBar(g); nextBar(g); g.events.length = 0;
  return { g, bot };
}
// 依序記下她出的招（每次進入前兆算一次）
function casts(g, bot, n, sec = 120, each) {
  const out = []; let last = g.boss.teleId;
  for (let i = 0; i < sec * 60 && !g.over && out.length < n; i++) {
    each?.(g); bot(g, 1 / 60); step(g, 1 / 60); g.events.length = 0;
    if (g.boss.state === 'tele' && g.boss.teleId !== last) { last = g.boss.teleId; out.push({ move: g.boss.move, target: g.boss.target, dur: g.boss.dur, held: ['sleep', 'bound'].includes(g.ally.state) || ['sleep', 'bound'].includes(g.player.state) }); }
  }
  return out;
}

test('第三條血：先出無光之影，下一招一定是花眠之擁，前兆不縮短', () => {
  for (let s = 1; s <= 20; s++) {
    const { g, bot } = atBar3(s), c = casts(g, bot, 2);
    assert.equal(c.length, 2, 'seed ' + s);
    assert.deepEqual(c.map(x => x.move), ['shadow', 'embrace'], 'seed ' + s);
    assert.equal(c[1].dur, CFG.moves.embrace.tele, 'seed ' + s);
  }
});

test('第三條血：她盯著隊友時，花眠之擁也照樣先出', () => {
  let n = 0;
  for (let s = 1; s <= 40 && n < 5; s++) {
    const { g, bot } = atBar3(s), c = casts(g, bot, 2, 120, g => { if (g.boss.state !== 'tele') g.boss.target = 'ally'; });
    if (c.length < 2 || c[1].target !== 'ally') continue;
    n++; assert.equal(c[1].move, 'embrace', 'seed ' + s);
  }
  assert.ok(n >= 3, '目標是隊友的情境太少：' + n);
});

test('第三條血：有人花眠時先不出，兩人都醒來後的下一招就是花眠之擁', () => {
  let n = 0;
  for (let s = 1; s <= 20; s++) {
    const { g, bot } = atBar3(s);
    Object.assign(g.ally, { state: 'sleep', t: 0, sleepT: CFG.sleep.time, hp: 1 });   // 隊友睡著，玩家要去救
    const c = casts(g, bot, 8), woke = c.findIndex(x => !x.held), i = c.findIndex(x => x.move === 'embrace');
    assert.ok(!c.some(x => x.move === 'embrace' && x.held), 'seed ' + s + ' 有人睡著時不該出');
    if (woke < 0) continue;
    n++;
    assert.ok(i >= woke && i <= woke + 1, `seed ${s}：醒來在第 ${woke} 招，花眠之擁在第 ${i} 招`);
  }
  assert.ok(n >= 10, '醒來後出花眠之擁的場太少：' + n);
});

test('300 場模擬：第三條血都至少出一次花眠之擁', t => {
  let none = 0, ended = 0;
  for (let s = 1; s <= 300; s++) {
    const who = ['novice', 'normal', 'skilled'][s % 3], { g, bot } = atBar3(s, who), c = casts(g, bot, 99, 300);
    if (!c.length) { ended++; continue; }
    if (!c.some(x => x.move === 'embrace')) none++;
  }
  t.diagnostic(`沒出花眠之擁 ${none} 場；還沒出招就結束 ${ended} 場`);
  assert.equal(none, 0); assert.equal(ended, 0);
});
