// 招式互相打斷時的規則：花眠之擁、Switch、排隊中的輸入、花瓣軌跡
import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG, newGame, nextBar, step, press, steer, canSwitch, ringLive, rootAt } from '../rules/combat.mjs';
import { seeded, person, PEOPLE } from './bots.mjs';
import { pickZone } from '../zones/index.mjs';
import { pickLang } from '../ui/i18n.mjs';
import { cleanPrefs, DEFAULT_PREFS } from '../ui/settings.mjs';
import { createFlash } from '../fx/flash.mjs';

const H = 1 / 60, has = (g, type) => g.events.some(e => e.type === type);
const run = (g, sec, each) => { for (let i = Math.round(sec / H); i > 0 && !g.over; i--) { each?.(g); step(g, H); } return g; };
// 團長在原點，用指定的招式攻擊 target，停在前兆剛開始
function cast(move, { bar = 2, seed = 1, target = 'player', player = {}, ally = {} } = {}) {
  const g = newGame(seeded(seed)), b = g.boss; while (b.bar < bar) nextBar(g);
  b.then = null; b.opening = false; Object.assign(b, { x: 0, z: 0, state: 'move', t: 0, gap: 0, target, next: move });
  Object.assign(g.player, { x: 0, z: 2.4 }, player); Object.assign(g.ally, { x: 2, z: 1 }, ally); b.f = Math.atan2(g[target].x, g[target].z);
  for (let i = 0; i < 400 && b.state !== 'tele'; i++) step(g, H);
  assert.equal(b.move, move); g.events.length = 0; return g;
}

test('花眠之擁：兩人站在同一圈也只纏住一個，原本的目標優先', () => {
  let ally = 0;
  for (let s = 1; s <= 60; s++) {
    const g = cast('embrace', { seed: s, target: 'ally', ally: { x: 0, z: 2.2, tank: true, tankT: 99 }, player: { x: 1, z: 2.2 } });
    run(g, 5, g => { assert.ok(!(g.player.state === 'bound' && g.ally.state === 'bound'), 'seed ' + s); if (g.ally.state === 'bound') g.seen = true; });
    if (g.seen) ally++;
  }
  assert.ok(ally >= 5, '隊友被纏住的情境太少：' + ally);
});
test('花眠之擁：隊友睡著或沉入根壁時，連招與單招都不會抽到', () => {
  for (const state of ['sleep', 'gone']) {
    let n = 0, last = -1;
    for (let s = 1; s <= 30; s++) run(cast('refuse', { seed: s }), 40, g => {
      Object.assign(g.ally, { state, t: 0, sleepT: 20, rootHp: 9999, rootMax: 9999 }); g.player.safe = 9; g.player.hp = 100; g.boss.hp = 2000;
      if (g.boss.state === 'tele' && g.boss.teleId !== last) { last = g.boss.teleId; n++; assert.notEqual(g.boss.move, 'embrace', `${state} seed ${s}`); }
    });
    assert.ok(n > 200, '出招太少：' + n);
  }
});
test('花眠之擁：已經選好、出招前隊友倒下，就改選別招', () => {
  const g = cast('refuse'), b = g.boss; Object.assign(b, { state: 'move', t: 0, gap: .1, next: 'embrace' }); Object.assign(g.ally, { state: 'gone', t: 0 });
  step(g, H); assert.notEqual(b.next, 'embrace'); assert.notEqual(b.move, 'embrace');
});
test('花眠之擁：前兆中或後兩圈還沒收時 Switch，剩下的圈全部取消', () => {
  for (const at of [.3, 1.7]) {
    const g = cast('embrace', { player: { safe: 99 } }); run(g, at, g => { g.player.safe = 99; }); g.switchT = 1; press(g, 'switch'); assert.equal(g.boss.target, 'ally');
    const n = g.boss.rings.length, first = g.boss.rings[0]; assert.ok(!g.boss.rings.some(ringLive), '在 ' + at); run(g, .8); if (g.boss.rings[0] === first) assert.equal(g.boss.rings.length, n, '不再放新的圈');
  }
});
test('Switch：開場、換血條、主根浮起時不能用，倒數照走', () => {
  const g = cast('refuse', { bar: 1 }), b = g.boss; g.switchT = 1;
  for (const s of ['intro', 'pause', 'root']) { b.state = s; assert.equal(canSwitch(g), false, s); press(g, 'switch'); assert.equal(b.state, s); }
  Object.assign(b, { locked: true, rootHp: 9999, rootMax: 9999, state: 'root', t: 11, dur: 12, f: 0 }); const q = rootAt(b); Object.assign(g.player, { x: q.x, z: q.z - 1, state: 'free' });
  press(g, 'skill', 'slant'); let cut = false; run(g, .8, g => { press(g, 'switch'); cut ||= has(g, 'cut'); }); assert.ok(cut, '要真的斬到主根'); assert.equal(b.state, 'root'); assert.ok(b.t > 11.7);
});
test('Switch：彈反或格擋後馬上按，破綻和晚一點按一樣長', () => {
  const open = (move, left, wait) => {
    const g = cast(move, { bar: move === 'salute' ? 0 : 1 }), b = g.boss; while (b.state === 'tele' && b.dur - b.t > left) step(g, H);
    press(g, 'guard'); while (b.state === 'tele') step(g, H); run(g, wait); press(g, 'switch'); assert.equal(g.stats.switches, 1, move);
    let t = wait; for (let i = 0; i < 400 && ['strike', 'stagger', 'dim'].includes(b.state); i++) { step(g, H); t += H; } return t;
  };
  assert.ok(open('salute', .1, 0) >= CFG.moves.salute.parried - .05); assert.ok(Math.abs(open('salute', .1, 0) - open('salute', .1, .25)) < .3);
  assert.ok(open('dash', .5, 0) >= CFG.boss.dim - .05);
});
test('Switch：格擋掠翼突刺後馬上按，突刺照樣做完並接光環轉暗', () => {
  const g = cast('dash', { bar: 1 }), b = g.boss; while (b.state === 'tele' && b.dur - b.t > .5) step(g, H);
  press(g, 'guard'); while (b.state === 'tele') step(g, H); const goal = { ...b.goal }; press(g, 'switch'); assert.equal(g.stats.switches, 1); assert.equal(b.target, 'ally');
  run(g, .5); assert.ok(has(g, 'dim'), '要有轉暗事件'); assert.equal(b.state, 'dim'); assert.ok(Math.hypot(b.x - goal.x, b.z - goal.z) < .05, '要衝到終點');
});
test('第三條血的開場：追不到玩家改找隊友時，仍先出無光之影，再出一次花眠之擁', () => {
  let bored = 0;
  for (let s = 1; s <= 20; s++) {
    const g = newGame(seeded(s)), b = g.boss, seen = []; nextBar(g); nextBar(g); Object.assign(b, { x: 0, z: -31, dur: .1 }); Object.assign(g.ally, { x: 0, z: 29, tank: false }); let last = b.teleId;
    for (let i = 0; i < 60 / H && seen.length < 2 && !g.over; i++) {
      if (!seen.length) { Object.assign(g.player, { x: 0, z: 31, safe: 9 }); if (!g.boredSeen) Object.assign(b, { x: 0, z: -31 }); }
      g.player.hp = g.ally.hp = 100; step(g, H); if (has(g, 'bored')) g.boredSeen = true; g.events.length = 0; if (b.teleId !== last) { last = b.teleId; seen.push(b.move); }
    }
    if (g.boredSeen) bored++; assert.deepEqual(seen, ['shadow', 'embrace'], 'seed ' + s);
  }
  assert.equal(bored, 20, '要真的換過目標');
});
test('檢查用的強制出招：目標是隊友時也照指定的招出，只用一次', () => {
  for (const k of ['petal', 'shadow', 'echo']) {
    const g = cast('refuse'), b = g.boss; Object.assign(b, { state: 'recover', t: 0, dur: .01, next: null, target: 'ally' }); Object.assign(g.ally, { tank: true, tankT: 99 }); g.forceNext = k; const id = b.teleId;
    run(g, 6, g => { if (b.teleId === id + 1 && b.state === 'tele') g.first ??= b.move; }); assert.equal(g.first, k); assert.equal(g.forceNext, null); assert.notEqual(b.forced, k);
  }
});
test('Switch：之前選好的花影齊斬與無光之影不會改打隊友；第三條血開場的無光之影照出', () => {
  let n = 0, opening = 0;
  for (let s = 1; s <= 40; s++) {
    const g = newGame(seeded(s)), bot = person(PEOPLE.skilled, seeded(s + 7777)), b = g.boss; let last = -1, first = true; nextBar(g);
    while (!g.over && g.time < 240) { bot(g, H); step(g, H); g.events.length = 0; if (b.state !== 'tele' || b.teleId === last) continue; last = b.teleId;
      const open = b.bar === 2 && first; if (b.bar === 2) first = false; if (open) { opening++; assert.equal(b.move, 'shadow', 'seed ' + s); }
      if (b.target === 'ally') { n++; if (!open) assert.ok(!['petal', 'shadow', 'echo'].includes(b.move), `seed ${s} 用 ${b.move} 打隊友`); } }
  }
  assert.ok(n > 40 && opening > 20, `${n}／${opening}`);
});
test('花影齊斬：出劍的同一次 step 裡血條被打空，事件仍帶著分身', () => {
  const g = cast('echo', { bar: 1 }), b = g.boss; b.hp = 1; g.player.safe = 99;
  while (b.dur - b.t > CFG.attack.combo[0].hit + .004) { step(g, H); Object.assign(g.player, { x: b.x - 1.6, z: b.z }); }
  press(g, 'attack'); let e = null; for (let i = 0; i < 20 && !e; i++) { g.events.length = 0; step(g, 1 / 30); e = g.events.find(e => e.type === 'strike'); }
  assert.equal(b.echo, null, '要重現血條同時打空'); assert.equal(e.echo.length, 2);
});
test('被纏住或睡著時按的招式，醒來後不會自己放出', () => {
  for (const state of ['bound', 'sleep']) {
    const g = cast('refuse'); Object.assign(g.player, { state, t: 0, bindT: 6, sleepT: 20, rootHp: 99, rootMax: 99 }); for (const k of ['skill', 'attack', 'dodge']) { press(g, k, k === 'skill' ? 'slant' : 'back'); assert.equal(g.buf, null, state + k); }
    g.events.length = 0; g.player.state = 'free'; run(g, .5); assert.ok(!['swing', 'skill', 'dodge'].some(e => has(g, e)), state + '：醒來後自己出招');
  }
});
test('閃避還在排隊時補方向也算：同一幀，或攻擊起手中', () => {
  for (const busy of [false, true]) {
    const g = cast('petal', { bar: 1 }); if (busy) { press(g, 'attack'); step(g, H); }
    press(g, 'dodge', 'back'); if (busy) step(g, .05); steer(g, 'right'); for (let i = 0; i < 30 && g.player.state !== 'dodge'; i++) step(g, H); assert.equal(g.player.dodge?.dir, 'right', '攻擊中 ' + busy);
  }
});
test('花瓣軌跡：留著的軌跡各有自己的格子，掃散中間的也不會共用', () => {
  const g = cast('refuse', { bar: 1 }), M = CFG.path.max; let most = 0, swept = 0;
  for (let i = 0; i < 40000 && g.pathN < M * 2.5; i++) { g.player.safe = 99; g.player.hp = 100; g.boss.hp = 2000; step(g, H); if (i % 900 === 0 && g.path.length > 6) { const t = g.path[5], q = t.pts[t.pts.length >> 1]; g.events.length = 0; Object.assign(g.player, { x: q.x, z: q.z, state: 'free' }); g.boss.state === 'move' && press(g, 'attack'); run(g, .3); for (const e of g.events) if (e.type === 'sweep') { swept++; assert.ok(!g.path.some(x => x.id === e.id)); if (e.id === t.id) assert.equal(e.slot, t.slot); } } const s = g.path.map(t => t.slot); most = Math.max(most, s.length); assert.equal(new Set(s).size, s.length); assert.ok(s.every(x => x >= 0 && x < M)); }
  assert.ok(g.pathN >= M * 2 && most > M / 2 && swept > 3, `${g.pathN}／${most}／${swept}`);
});
test('奇怪的網址參數與壞掉的偏好都退回預設', () => {
  assert.equal(pickZone('?zone=constructor'), 'court'); assert.equal(pickLang('?lang=constructor'), 'zh-Hant');
  assert.deepEqual(cleanPrefs(null), DEFAULT_PREFS); assert.deepEqual(cleanPrefs({ volume: '"><b>', muted: 1, density: 'x', lang: 'toString', extra: 1 }), DEFAULT_PREFS); assert.equal(cleanPrefs({ volume: 900 }).volume, 100); assert.equal(cleanPrefs({ reduceFlicker: false }).reduceFlicker, false);
});
test('減少閃爍：天空載入失敗時照玩家的設定', () => {
  assert.equal(createFlash(null, { reduceFlicker: true }).calm, true); assert.equal(createFlash(null, { reduceFlicker: false }).calm, false); assert.equal(createFlash({ comfort: { reduceFlicker: false } }, { reduceFlicker: true }).calm, false);
});
