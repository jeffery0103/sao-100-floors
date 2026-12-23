// 團長戰的規則。不碰畫面，可以用 Node 直接測試。
// 座標：場地中心是原點，x 向東、z 向南（北方是 -z）。角度 f 的方向是 (sin f, cos f)。
import { CFG, SAFE, SHADE } from './config.mjs';
import { say } from './events.mjs';
export { CFG, DIRS, SAFE, SHADE, HOW } from './config.mjs';
export { SKILLS } from './skills.mjs';
/* ---------- 小工具 ---------- */
const { sin, cos, atan2, hypot, min, max, abs, PI } = Math;
const rad = d => d * PI / 180;
const wrap = a => atan2(sin(a), cos(a));
export const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
const toward = (a, b) => atan2(b.x - a.x, b.z - a.z);
const go = (a, f, d) => { a.x += sin(f) * d; a.z += cos(f) * d; };
const turn = (a, f, step) => { const d = wrap(f - a.f); a.f = wrap(a.f + max(-step, min(step, d))); };
export const PILLARS = Array.from({ length: CFG.arena.pillars }, (_, i) => { const a = (i + .5) / CFG.arena.pillars * PI * 2; return { x: sin(a) * CFG.arena.pillarR, z: cos(a) * CFG.arena.pillarR }; });

/* ---------- 開新的一場 ---------- */
export function newGame(rnd = Math.random) {
  const actor = o => ({ f: 0, t: 0, hp: 100, max: 100, sleeps: 0, sleepT: 0, rootHp: 0, rootMax: 0, safe: 0, knock: null, ...o });
  const g = {
    rnd, time: 0, over: null, events: [], input: { x: 0, y: 0, guard: false, run: false }, buf: null, switchT: 0, cooldown: 0, path: [], pathN: 0,
    player: actor({ who: 'player', x: 0, z: 2, f: PI, state: 'free', hp: CFG.player.hp, max: CFG.player.hp, combo: 0, comboT: 0, dodge: null, rest: 0, guardAt: -9, guardEnd: -9, skill: null, hitN: 0, landed: 0, fresh: false, busy: 9 }),
    ally: actor({ who: 'ally', x: 4.5, z: 0, f: PI, state: 'free', hp: CFG.ally.hp, max: CFG.ally.hp, tank: false, tankT: 0, swing: 0, plan: null, side: 1 }),
    boss: { x: 0, z: -6, f: 0, bar: 0, hp: CFG.boss.hp[0], max: CFG.boss.hp[0], state: 'intro', t: 0, dur: CFG.boss.intro, move: null, next: 'refuse', last: null, repeat: 0, gap: 0, dark: 0,
      target: 'player', petal: null, slab: 0, lastK: -1, queue: [], chain: 0, veil: null, echo: null, ring: null, rings: [], teleAt: 0, teleId: 0, locked: false, rootHp: 0, rootMax: 0, rootT: 0, bored: 0, from: null, goal: null, opening: false, ringStop: false },
    stats: { moves: Object.fromEntries(Object.keys(CFG.moves).map(k => [k, { n: 0, avoid: 0, dodge: 0, guard: 0, parry: 0, hit: 0 }])),
      petals: [], timing: [], combos: 0, skills: Object.fromEntries(Object.keys(CFG.skills).map(k => [k, { n: 0, hit: 0, dealt: 0 }])), caught: { skill: 0, attack: 0, dodge: 0, guard: 0, free: 0 }, switches: 0, sleeps: 0, rescues: 0, binds: 0, unbinds: 0, swept: 0, lastHit: null, dealt: { player: 0, ally: 0, switched: 0 } },
  };
  return g;
}
const held = a => a.state === 'sleep' || a.state === 'bound', awake = a => !held(a) && a.state !== 'gone';   // held：要靠隊友斬斷樹根
export const asleep = g => [g.player, g.ally].filter(a => a.state === 'sleep' || a.state === 'gone').length;
const boost = g => 1 + CFG.sleep.power * asleep(g);
const target = g => g[g.boss.target];
export const pivot = b => b.veil || b;                                             // 玩家繞著誰移動、鏡頭看著誰。光熄滅時停在她原本的位置，才不會洩漏她去了哪裡
export const alone = g => !awake(g.ally) || dist(g.player, g.ally) > CFG.switch.range;
export const rootAt = b => ({ x: b.x - sin(b.f) * CFG.root.back, z: b.z - cos(b.f) * CFG.root.back });
const FIXED = ['intro', 'pause', 'root'];                                          // 開場、換血條、主根浮起：她停在原地，不能 Switch，否則會打斷倒數
export const canSwitch = g => !g.over && !FIXED.includes(g.boss.state) && awake(g.player) && !g.ally.tank && g.cooldown <= 0 && !alone(g) && (g.switchT > 0 || g.boss.state === 'dim' || skillDone(g.player));
export const skillDone = p => p.state === 'skill' && p.landed > 0 && p.hitN === CFG.skills[p.skill].hits.length;   // 劍技打完的硬直：規範寫明這時喊 Switch

/* ---------- 玩家輸入 ---------- */
export function press(g, key, dir) {
  if (g.over) return;
  if (key === 'switch') return doSwitch(g);
  const p = g.player;
  if (key === 'guard') {
    g.input.guard = true;
    const h = g.stats.lastHit, by = h ? g.time - h.at : 9;                          // 被打中後才按：記下慢了多少
    if (by < .4 && CFG.moves[h.move].parried && !h.late) { h.late = by; g.stats.timing.push({ move: h.move, by }); say(g, 'late', { by }); }
  }
  if (held(p)) return;                                                              // 被纏住或睡著時不收招式，免得醒來才放出
  if (key === 'dodge' && p.state === 'dodge' && p.t < CFG.dodge.redirect) return;
  g.buf = { key, dir, t: CFG.player.buffer };
}
export function release(g, key) { if (key === 'guard') g.input.guard = false; }
export function steer(g, dir) {                                                     // 閃避剛開始時改方向
  const p = g.player;
  if (g.buf?.key === 'dodge') g.buf.dir = dir;                                      // 閃避還在排隊（同一幀，或等攻擊起手結束）
  else if (p.state === 'dodge' && p.t < CFG.dodge.redirect && p.dodge) p.dodge.dir = dir;
}
function doSwitch(g) {
  const { ally: a, boss: b } = g;
  if (a.tank && awake(g.player)) { if (a.tankT > 0) { a.tankT = 0; say(g, 'switchBack'); } return; }
  if (!canSwitch(g)) return;
  Object.assign(a, { tank: true, tankT: CFG.switch.hold, dashing: true });
  g.switchT = 0; g.stats.switches++;
  b.target = 'ally'; b.bored = 0; b.queue = []; b.chain = 0;
  const m = CFG.moves[b.move], left = b.state === 'stagger' ? b.dur - b.t : b.state === 'strike' && b.parried ? m.parried : 0, going = b.state === 'strike' && !b.parried && m.dim;   // 剛彈反就換人：該有的破綻照給。會轉暗的招讓它出完，照常接光環轉暗
  b.ringStop = true; for (const r of b.rings) if (ringLive(r)) { r.off = true; r.t = 0; }                                                                // 花眠之擁被打斷：沒收網的圈全部取消
  if (b.state !== 'dim' && !going) set(b, 'stagger', max(CFG.switch.stun, left));
  say(g, 'switch');
}

/* ---------- 玩家 ---------- */
function start(g, p, key, dir) {
  if (key === 'attack') {
    p.combo = p.comboT > 0 ? (p.combo + 1) % CFG.attack.combo.length : 0;
    Object.assign(p, { state: 'attack', t: 0, hitDone: false, busy: 0 });
    say(g, 'swing', { combo: p.combo });
  } else if (key === 'dodge') {
    Object.assign(p, { state: 'dodge', t: 0, dodge: { dir: dir || 'back', at: g.time } });
    say(g, 'dodge');
  } else if (key === 'skill') {
    Object.assign(p, { state: 'skill', t: 0, skill: dir, hitN: 0, landed: 0, busy: 0 }); g.stats.skills[dir].n++;
    say(g, 'skill', { id: dir });
  } else if (key === 'guard') {
    Object.assign(p, { state: 'guard', t: 0, fresh: g.time - p.guardEnd > CFG.guard.rearm, guardAt: g.time });
  }
}
export const parryWindow = k => CFG.moves[k].parry ?? CFG.guard.parry;
const ready = (p, key) => p.state === 'free' ? key !== 'dodge' || p.rest <= 0
  : p.state === 'guard' ? key === 'attack' || key === 'skill' || (key === 'dodge' && p.rest <= 0)
  : p.state === 'attack' ? key === 'attack' ? p.t >= CFG.attack.combo[p.combo].t : p.hitDone : false;

function stepPlayer(g, dt) {
  const p = g.player, b = g.boss, C = CFG.player;
  p.t += dt; p.safe = max(0, p.safe - dt); p.rest = max(0, p.rest - dt); p.comboT = max(0, p.comboT - dt); p.busy += dt;
  if (held(p)) return;
  if (g.ally.tank && awake(g.ally)) p.hp = min(p.max, p.hp + dt * (p.busy > .8 ? CFG.switch.heal : CFG.switch.healBusy));
  push(p, dt);
  if (p.state === 'stun' && p.t >= C.stun) p.state = 'free';
  if (p.state === 'dodge' && p.t >= CFG.dodge.t) { p.state = 'free'; p.rest = CFG.dodge.rest; }
  if (p.state === 'skill' && p.t >= CFG.skills[p.skill].t) { p.state = 'free'; say(g, 'skillEnd'); }
  if (p.state === 'guard' && !g.input.guard && p.t >= CFG.guard.hold) { p.state = 'free'; p.guardEnd = g.time; }
  if (p.state === 'attack' && p.t >= CFG.attack.combo[p.combo].t && g.buf?.key !== 'attack') { p.state = 'free'; p.comboT = .25; }
  if (g.buf) {
    if (ready(p, g.buf.key)) { if (p.state === 'attack') p.comboT = .25; if (p.state === 'guard') p.guardEnd = g.time; start(g, p, g.buf.key, g.buf.dir); g.buf = null; }
    else if ((g.buf.t -= dt) <= 0) g.buf = null;
  }
  if (p.state === 'free' && g.input.guard && !g.buf) start(g, p, 'guard');

  // 以團長為圓心移動：左右是繞圈，前後是遠近
  const o = pivot(b); let r = max(dist(p, o), .01), a = toward(o, p), { x, y } = g.input; const n = hypot(x, y); if (n > 1) { x /= n; y /= n; }
  const k = p.state === 'free' ? 1 : p.state === 'guard' ? C.guardMove : p.state === 'attack' ? C.attackMove : 0;
  const fast = g.input.run && p.state === 'free' ? C.run : 1;
  a += x * C.side * fast * k * dt / max(r, 1); r -= y * (y > 0 ? C.fwd * fast : C.back) * k * dt;
  if (p.state === 'dodge') {
    const v = CFG.dodge.dist / CFG.dodge.t * 1.5 * (1 - p.t / CFG.dodge.t * .67), d = p.dodge.dir;
    if (d === 'left' || d === 'right') a += (d === 'right' ? 1 : -1) * v * dt / max(r, 1); else r += (d === 'fwd' ? -1 : 1) * v * dt;
  }
  const nest = held(g.ally) && dist(p, g.ally) < CFG.attack.rootRange, still = nest || b.state === 'root';   // 在斬樹根時不往前衝
  if (p.state === 'skill') {
    const k = CFG.skills[p.skill], next = k.hits[p.hitN];
    if (next && !still) {
      if (k.leap) { if (p.t > k.from) r = min(r, max(1.7, r - k.leap / (next[0] - k.from) * dt)); }
      else if (r < CFG.attack.lungeFrom) r = min(r, max(1.6, r - k.step / (next[0] - (k.hits[p.hitN - 1]?.[0] ?? 0)) * dt));
    }
    if (next && p.t >= next[0]) { p.hitN++; p.x = o.x + sin(a) * r; p.z = o.z + cos(a) * r; say(g, 'skillHit', { id: p.skill, n: p.hitN, last: p.hitN === k.hits.length }); if (swing(g, p, next[1] * NORMAL, p.skill)) p.landed++; }
  }
  if (p.state === 'attack') {
    const c = CFG.attack.combo[p.combo];
    if (!p.hitDone && !still && r > 1.6 && r < CFG.attack.lungeFrom) r = max(1.6, r - CFG.attack.lunge * dt / c.hit);
    if (!p.hitDone && p.t >= c.hit) { p.hitDone = true; swing(g, p, c.dmg); }
  }
  if (b.state === 'strike' && b.move === 'dash') {                                  // 她正從身邊衝過：照原本的方向移動，左右才不會突然相反
    const v = p.state === 'dodge' ? CFG.dodge.dist / CFG.dodge.t : 0, d = p.dodge?.dir, sx = x * C.side * fast * k + (v ? { left: -v, right: v }[d] || 0 : 0), sy = -y * C.back * k + (v ? { back: v, fwd: -v }[d] || 0 : 0);
    p.x += (cos(b.f) * sx + sin(b.f) * sy) * dt; p.z += (-sin(b.f) * sx + cos(b.f) * sy) * dt; p.f = toward(p, b); return bounds(p);
  }
  r = max(CFG.player.near, r);
  p.x = o.x + sin(a) * r; p.z = o.z + cos(a) * r; p.f = wrap(a + PI);
  bounds(p);
}
function push(a, dt) {
  if (!a.knock) return;
  const k = a.knock, d = min(k.left, k.v * dt); go(a, k.f, d); k.left -= d; if (k.left <= .001) a.knock = null;
}
const shove = (g, a, d) => { a.knock = { f: toward(g.boss, a), left: d, v: max(6, d * 4) }; };
function bounds(a) {
  const r = hypot(a.x, a.z), R = CFG.arena.r; if (r > R) { a.x *= R / r; a.z *= R / r; }
  for (const q of PILLARS) { const d = dist(a, q), s = CFG.arena.pillarSize; if (d < s && d > .001) { a.x = q.x + (a.x - q.x) * s / d; a.z = q.z + (a.z - q.z) * s / d; } }
}

/* ---------- 出劍打中什麼 ---------- */
export function strength(g, a) {
  const b = g.boss, A = CFG.attack, side = abs(wrap(toward(b, a) - b.f)) > rad(A.flankAngle);
  let m = A.front;
  if (side) m = A.flank;
  if (b.state === 'recover' || b.state === 'strike') m = max(m, A.recover);
  if (b.state === 'dim' || b.state === 'stagger') m = max(m, A.open);
  if (a.who === 'player' && g.ally.tank && awake(g.ally) && side) m = max(m, A.switched);
  return m;
}
const NORMAL = CFG.attack.combo.reduce((s, c) => s + c.dmg, 0) / CFG.attack.combo.length;
/* ---------- 櫻之路：每次揮劍留下的花瓣軌跡 ---------- */
export function along(t, q) {                                                       // 點到軌跡的最短距離
  let best = 1e9; for (let i = 1; i < t.pts.length; i++) { const a = t.pts[i - 1], b = t.pts[i], x = b.x - a.x, z = b.z - a.z, k = max(0, min(1, ((q.x - a.x) * x + (q.z - a.z) * z) / (x * x + z * z || 1))); best = min(best, hypot(q.x - a.x - x * k, q.z - a.z - z * k)); } return best;
}
export const onPath = g => g.path.some(t => along(t, g.boss) < CFG.path.width);
function trail(g, step) {                                                           // 往前踏就沿著腳步，原地揮就沿著劍尖的弧
  const b = g.boss, flat = step < 1, n = 8, pts = Array.from({ length: n }, (_, i) => { const v = i / (n - 1);
    if (flat) { const a = b.f + (v - .5) * 2.3; return { x: b.x + sin(a) * 2.8, z: b.z + cos(a) * 2.8 }; }
    const d = (step + 1.4) * v, o = sin(v * PI) * .35; return { x: b.from.x + sin(b.f) * d + cos(b.f) * o, z: b.from.z + cos(b.f) * d - sin(b.f) * o }; });
  if (g.path.length >= CFG.path.max) g.path.shift();
  const id = g.pathN++, used = new Set(g.path.map(t => t.slot)); let slot = id % CFG.path.max; while (used.has(slot)) slot = (slot + 1) % CFG.path.max;   // slot：畫面用的格子，還留著的軌跡不會共用
  const t = { id, slot, pts }; g.path.push(t); say(g, 'trail', t);
}
function sweep(g, a) {
  const C = CFG.path, q = { x: a.x + sin(a.f) * C.ahead, z: a.z + cos(a.f) * C.ahead };
  g.path = g.path.filter(t => { if (along(t, q) > C.sweep) return true; g.stats.swept++; say(g, 'sweep', { id: t.id, slot: t.slot, x: q.x, z: q.z }); return false; });
}
function swing(g, a, dmg, skill = null) {
  if (a.who === 'player') sweep(g, a);
  const b = g.boss, mate = a.who === 'player' ? g.ally : g.player;
  if (held(mate) && dist(a, mate) <= CFG.attack.rootRange) {
    mate.rootHp -= dmg; say(g, 'cut', { x: mate.x, z: mate.z, dmg });
    if (mate.rootHp <= 0) wake(g, mate);
    return true;
  }
  if (b.state === 'root') {
    const q = rootAt(b);
    if (dist(a, q) <= CFG.attack.rootRange) { b.rootHp -= dmg; say(g, 'cut', { x: q.x, z: q.z, dmg, main: true }); if (b.rootHp <= 0) { if (b.bar < 2) nextBar(g); else end(g, 'win'); } return true; }
    return false;
  }
  if (b.echo && a.who === 'player') {                                               // 分身挨一下就散開
    const c = b.echo.filter(c => !c.dead && dist(a, c) <= CFG.attack.range && dist(a, c) < dist(a, b)).sort((p, q) => dist(a, p) - dist(a, q))[0];
    if (c && b.t > CFG.moves.echo.fan) { c.dead = true; say(g, 'scatter', { x: c.x, z: c.z }); return true; }
  }
  if (dist(a, b) > CFG.attack.range) return false;
  if (b.state === 'intro' || b.state === 'pause' || b.locked) { say(g, 'sealed', { x: b.x, z: b.z }); return false; }
  const m = strength(g, a), d = dmg * m;
  b.hp -= d; g.stats.dealt[a.who] += d; if (m === CFG.attack.switched) g.stats.dealt.switched += d;
  if (skill) { g.stats.skills[skill].hit++; g.stats.skills[skill].dealt += d; }
  say(g, 'damage', { skill, who: a.who, x: b.x, z: b.z, dmg: d, kind: m < 1 ? 'block' : m > 1 ? 'strong' : 'normal' });
  if (b.hp <= 0) seal(g);
  return true;
}
// 血條打空（boss.md §4）：鎖在 1，主根浮起，她停下 12 秒。斬斷主根才進下一條血；斬斷第三條就贏
function seal(g) { const b = g.boss; b.queue = []; b.chain = 0; b.veil = b.echo = null; b.hp = 1; b.locked = true; b.rootHp = 0; expose(g); }
// 主根斬斷後進下一條血；已經是最後一條就鎖血。?dev=1 的 jumpBar 也走這裡，會跳過前兩條的主根
export function nextBar(g) {
  const b = g.boss; if (b.bar > 1) { seal(g); return false; }
  b.queue = []; b.chain = 0; b.locked = false; b.rootHp = b.rootT = 0; b.bar++; b.hp = b.max = CFG.boss.hp[b.bar]; b.dark = 0; b.veil = b.echo = null; b.next = b.bar === 1 ? 'petal' : 'shadow'; b.then = b.bar === 2 ? 'embrace' : null; b.opening = b.bar === 2; set(b, 'pause', CFG.boss.pause[b.bar]); say(g, 'bar', { bar: b.bar }); return true;
}
function expose(g) { const b = g.boss; b.dark = 0; if (b.rootHp <= 0) b.rootHp = b.rootMax = CFG.root.hp[b.bar]; set(b, 'root', CFG.root.time); say(g, 'root'); }

/* ---------- 花眠與救援 ---------- */
function fall(g, a) {
  a.hp = 1; a.sleeps++; a.state = 'sleep'; a.t = 0; a.knock = null; a.sleepT = CFG.sleep.time;
  a.rootHp = a.rootMax = CFG.sleep.rootHp * (1 + CFG.sleep.grow * (a.sleeps - 1));
  if (a.who === 'player') { g.stats.sleeps++; g.buf = null; g.switchT = 0; }
  else { a.tank = false; g.cooldown = CFG.switch.cooldown; }
  g.boss.queue = []; g.boss.chain = 0;
  say(g, 'sleep', { who: a.who });
  if (!awake(g.player) && !awake(g.ally)) return end(g, 'lose');
  if (a.who === 'player') { g.ally.tank = true; g.ally.tankT = 99; g.boss.target = 'ally'; } else g.boss.target = 'player';
}
function bind(g, a) {                                                               // 花眠之擁：隊友 6 秒內斬斷細根，逾時直接睡著
  Object.assign(a, { state: 'bound', t: 0, knock: null, bindT: CFG.bind.time, rootHp: CFG.bind.rootHp, rootMax: CFG.bind.rootHp });
  g.boss.queue = []; g.boss.chain = 0; g.stats.binds++;
  if (a.who === 'player') { g.buf = null; g.switchT = 0; g.ally.tank = true; g.ally.tankT = 99; g.boss.target = 'ally'; } else { a.tank = false; g.boss.target = 'player'; }
  say(g, 'bind', { who: a.who });
}
function wake(g, a) {
  if (a.state === 'bound') { Object.assign(a, { state: 'free', t: 0, safe: CFG.bind.safe }); g.stats.unbinds++; if (a.who === 'player') g.ally.tankT = CFG.bind.cover; return say(g, 'unbind', { who: a.who }); }
  Object.assign(a, { state: 'free', t: 0, hp: CFG.sleep.wakeHp, safe: CFG.sleep.safe }); g.stats.rescues++;
  if (a.who === 'player') g.ally.tankT = CFG.sleep.cover;
  say(g, 'wake', { who: a.who });
}
function end(g, result) { if (g.over) return; g.over = result; g.boss.state = result === 'win' ? 'freed' : 'still'; g.boss.t = 0; say(g, result); }

/* ---------- 隊友 ---------- */
function stepAlly(g, dt) {
  const a = g.ally, b = g.boss, p = g.player, C = CFG.ally;
  a.t += dt; a.safe = max(0, a.safe - dt); a.swing = max(0, a.swing - dt);
  if (a.state === 'gone') return;
  if (a.state === 'sleep') { if ((a.sleepT -= dt) <= 0) { a.state = 'gone'; say(g, 'gone', { who: 'ally' }); } return; }
  if (a.state === 'bound') return;
  if (a.tank) {
    a.tankT -= dt;
    if (a.tankT <= 0 && awake(p) && b.state !== 'tele' && b.state !== 'strike') { a.tank = false; g.cooldown = CFG.switch.cooldown; b.target = 'player'; say(g, 'tankEnd'); }
  } else a.hp = min(a.max, a.hp + C.regen * dt);
  push(a, dt);
  if (a.state === 'stun') { if (a.t >= CFG.player.stun) a.state = 'free'; return bounds(a); }

  const threat = (b.state === 'tele' || b.state === 'strike') && b.target === 'ally', opening = b.state === 'dim' || b.state === 'stagger';
  if (threat && a.planFor !== b.teleId) {                                           // 前兆一開始就決定怎麼應對
    const w = C.plan[b.move] || {}; let r = g.rnd(); a.planFor = b.teleId; a.plan = 'hit';
    for (const k in w) { if (r < w[k]) { a.plan = k; break; } r -= w[k]; }
  }
  const ring = b.rings.find(r => ringLive(r) && r.t > .35 && dist(a, r) < CFG.moves.embrace.reach + .6);
  if (ring && !(b.move === 'embrace' && b.state === 'tele' && threat && a.plan === 'hit')) {   // 跑出根紋
    const f = toward(ring, a); go(a, f, C.speed * 1.3 * dt); a.f = f; return bounds(a);
  }
  let aim = b, want = null, reach = 2.2;
  const ang = toward(b, a);
  if (held(p)) { aim = p; want = p; reach = 1.5; }
  else if (b.state === 'root') { aim = want = rootAt(b); reach = 1.5; }
  else if (a.tank || opening) want = b;
  else { const pa = toward(b, p) + a.side * C.side; want = { x: b.x + sin(pa) * C.hover, z: b.z + cos(pa) * C.hover }; reach = .3;
    if (hypot(want.x, want.z) > CFG.arena.r - 2) a.side *= -1; }

  if (threat && a.plan === 'dodge' && b.t > .55 * b.dur) { const d = C.speed * 1.4 * dt; a.x += cos(b.f) * d * a.side; a.z -= sin(b.f) * d * a.side; a.f = toward(a, b); }
  else if (threat && b.t > .6 * b.dur) a.f = toward(a, b);                          // 站定格擋
  else {
    const d = dist(a, want); a.f = toward(a, aim === want || !want ? aim : b);
    if (d > reach) {
      const v = a.dashing || p.state === 'bound' ? C.dash : C.speed, f = toward(a, want); let nx = { x: a.x, z: a.z }; go(nx, f, min(d - reach, v * dt));
      if (dist(nx, b) < 1.9 && want !== b) { const s = wrap(toward(b, want) - ang) > 0 ? 1 : -1; nx = { x: b.x + sin(ang + s * v * dt / 1.9) * 1.95, z: b.z + cos(ang + s * v * dt / 1.9) * 1.95 }; }   // 繞過團長
      a.x = nx.x; a.z = nx.z;
    } else a.dashing = false;
    if (a.swing <= 0 && d <= reach + .3 && want !== null && (aim !== b || a.tank || opening)) { a.swing = C.every; say(g, 'allySwing'); swing(g, a, C.dmg); }
  }
  bounds(a);
}

/* ---------- 團長 ---------- */
function set(b, state, dur) { b.state = state; b.t = 0; b.dur = dur; }
// 這一招現在能不能出。單招、連招、固定招式都要過這一關
function usable(g, k) {
  const b = g.boss;
  if (k === b.forced) return true;                                                  // 檢查用的強制出招：保留到真的出招
  if (k === 'embrace') return awake(g.player) && awake(g.ally) && !b.locked;        // 有人倒下時不用，否則沒人能斬細根
  if (['petal', 'shadow', 'echo'].includes(k)) return b.target !== 'ally' || (k === 'shadow' && b.opening);   // 花瓣的縫只開給玩家看。第三條血開場的無光之影例外（FR-5）
  return true;
}
function choose(g) {
  const b = g.boss, w = { ...CFG.boss.pick[b.bar] };
  for (const k in w) if (!usable(g, k)) delete w[k];
  if (b.last && (b.last !== 'petal' || b.repeat >= 2)) delete w[b.last];
  let r = g.rnd() * Object.values(w).reduce((x, y) => x + y, 0);
  for (const k in w) if ((r -= w[k]) <= 0) return k;
  return 'refuse';
}
function rest(g, chained) {
  const b = g.boss, [lo, hi] = CFG.boss.gap[b.bar]; b.gap = chained ? 0 : lo + g.rnd() * (hi - lo) + ([g.player, g.ally].some(a => a.state === 'bound') ? CFG.bind.wait : 0);
  set(b, 'move', 0); b.next = chained ? b.queue.shift() : b.next || plan(g); if (chained) b.chain++;
}
function plan(g) {                                                                  // 決定下一招，或一整段連招
  const b = g.boss, list = CFG.boss.combos[b.bar].filter(c => c.every(k => usable(g, k)));
  if (g.forceNext) { const k = g.forceNext; g.forceNext = null; b.forced = k; b.queue = []; b.chain = 0; return k; }   // 只有 ?dev=1 的檢查會設，用過就清掉
  if (b.then && usable(g, b.then)) { const k = b.then; b.then = null; b.queue = []; b.chain = 0; return k; }   // 第三條血：無光之影之後一定出一次花眠之擁
  if (b.target === 'player' && list.length && g.rnd() < CFG.boss.combo[b.bar]) { const c = list[Math.floor(g.rnd() * list.length)]; b.queue = c.slice(1); b.chain = 1; g.stats.combos++; return c[0]; }
  b.queue = []; b.chain = 0; return choose(g);
}
function telegraph(g) {
  const b = g.boss, k = b.next; b.repeat = b.last === k ? b.repeat + 1 : 1; b.last = b.move = k; b.next = b.forced = null; b.opening = false; b.teleAt = g.time; b.teleId++;
  set(b, 'tele', CFG.moves[k].tele);
  if (k === 'petal') {
    let d; do d = Math.floor(g.rnd() * 4); while (d === b.lastK && g.rnd() < .7); b.lastK = d;
    const base = [g.rnd() < .5 ? 0 : PI, -PI / 2, -PI / 4, -PI * 3 / 4][d];
    b.petal = { k: d, ang: base + rad((g.rnd() - .5) * 12), cx: (g.rnd() - .5) * .5, cy: 1.35 + (g.rnd() - .5) * .3 };
  }
  if (k === 'embrace') { b.rings = []; b.ringStop = false; b.ring = plant(g); }
  if (k === 'echo') {                                                               // 位置以出招那一刻的目標為準，本體隨機站其中一格
    const p = target(g), m = CFG.moves.echo, f = toward(p, b), s = m.slots[b.bar].map(a => ({ x: p.x + sin(f + rad(a)) * m.out, z: p.z + cos(f + rad(a)) * m.out, f: b.f, a, dead: false })), i = Math.floor(g.rnd() * s.length);
    b.veil = { x: b.x, z: b.z, side: 0 }; b.goal = s.splice(i, 1)[0]; b.echo = s; for (const c of [b.goal, ...s]) bounds(c); say(g, 'echo', { n: s.length });
  }
  if (k === 'shadow') {
    const p = target(g), side = [1, -1, 0][Math.floor(g.rnd() * 3)];
    b.veil = { x: b.x, z: b.z, d: max(2, dist(b, p)), side, off: rad(side * CFG.moves.shadow.side + (g.rnd() - .5) * 14), feint: rad(side ? -side * 20 : g.rnd() < .5 ? 42 : -42), n: 0 };
  }
  if (k === 'roots') {                                                              // 八塊扇形石板分內外兩圈，交錯隆起。目標腳下那一塊一定會隆起
    const t = target(g); b.slab = toward(b, t) - PI / 8 + (g.rnd() - .5) * .3 + (dist(b, t) < CFG.moves.roots.ring ? 0 : PI / 4);
  }
  say(g, 'tele', { move: k, chain: b.chain });
}
function stalk(g) {                                                                 // 無光之影：先往反方向虛晃，再繞到位。每一步都亮起腳下的花瓣
  const b = g.boss, q = b.veil, p = target(g), m = CFG.moves.shadow, k = min(1, b.t / m.dark), s = k * k * (3 - 2 * k);
  const f = toward(p, q) + q.off * s + q.feint * sin(PI * min(1, k * 1.15)) * (1 - s * .6), r = q.d + (m.near - q.d) * s;
  if (k < 1) { b.x = p.x + sin(f) * r; b.z = p.z + cos(f) * r; bounds(b); }
  b.f = toward(b, p);
  if (q.n < m.steps && k >= (q.n + .6) / m.steps) { q.n++; say(g, 'step', { x: b.x, z: b.z, n: q.n, last: q.n === m.steps }); }
}
function fan(g) {                                                                   // 花影齊斬：從她原本的位置散開
  const b = g.boss, m = CFG.moves.echo, k = min(1, b.t / m.fan), s = k * k * (3 - 2 * k), p = target(g);
  b.x = b.veil.x + (b.goal.x - b.veil.x) * s; b.z = b.veil.z + (b.goal.z - b.veil.z) * s; if (b.t < m.lock) { b.f = toward(b, p); for (const c of b.echo) c.f = toward(c, p); }
}
export function raised(b, a) {
  const d = dist(a, b), m = CFG.moves.roots; if (d > m.reach) return false;
  const n = Math.floor((((toward(b, a) - b.slab) / (PI / 4)) % 8 + 8) % 8); return (n + (d < m.ring ? 0 : 1)) % 2 === 0;
}
/* ---------- 花眠之擁的根紋 ---------- */
function plant(g) { const p = target(g), r = { i: g.boss.rings.length, x: p.x, z: p.z, t: 0, done: false, off: false }; g.boss.rings.push(r); say(g, 'ring', { x: r.x, z: r.z, i: r.i }); return r; }
export const ringLive = r => !r.done && !r.off;                                     // 還在亮、還沒收網
function uproot(g) { const b = g.boss, casting = b.state === 'tele' && b.move === 'embrace'; for (const r of b.rings) if (ringLive(r) && !(casting && !r.i)) {   // 前兆還在走時，第一圈照樣會收網
    r.off = true; r.t = 0; } }
function burst(g, r) { r.done = true; r.t = 0; say(g, 'burst', { x: r.x, z: r.z, i: r.i }); }
function stepRings(g, dt) {                                                         // 第一圈由 strike 收網，這裡管後面幾圈
  const b = g.boss, m = CFG.moves.embrace, first = b.rings[0]; if (!first) return;
  for (const r of b.rings) r.t += dt;
  if (b.locked || ['pause', 'root', 'freed'].includes(b.state) || !awake(g.player) || !awake(g.ally)) return uproot(g);
  b.ringT = b.rings.length === 1 && !first.done ? first.t : b.ringT + dt;
  if (!first.off && !b.ringStop && b.rings.length < m.rings && b.ringT >= m.gap * (b.rings.length === 1 ? 1 : b.rings.length)) plant(g);
  for (const r of b.rings) {
    if (!r.i || !ringLive(r) || r.t < m.tele) continue;
    burst(g, r); const p = g.player, hit = dist(p, r) <= m.reach, s = g.stats.moves.embrace; s.n++;   // 隊友會自己跑開
    if (!hit || p.safe > 0) { s[hit ? 'dodge' : 'avoid']++; if (hit) say(g, 'evade', { move: 'embrace' }); continue; }
    s.hit++; const was = p.state, dmg = m.dmg * CFG.boss.power[b.bar] * boost(g); g.stats.caught[was] = (g.stats.caught[was] || 0) + 1; p.hp -= dmg; p.state = 'stun'; p.t = 0;
    const info = { was, lead: null, at: g.time, who: 'player', x: p.x, z: p.z, move: 'embrace', dmg, dir: null }; g.stats.lastHit = info; g.buf = null; say(g, 'hit', info);
    if (p.hp <= 0) fall(g, p); else bind(g, p);
    return uproot(g);
  }
}
export function inside(g, a, tgt = target(g)) {                                     // 這一擊掃不掃得到
  const b = g.boss, k = b.move, m = CFG.moves[k], d = dist(a, b), off = wrap(toward(b, a) - b.f);
  if (k === 'refuse') return d <= m.reach && abs(off) <= rad(m.half);
  if (k === 'roots') return raised(b, a);
  if (k === 'embrace') return dist(a, b.ring) <= m.reach;
  if (k === 'wing' || k === 'dash') return d * cos(off) > -.3 && d * cos(off) <= m.reach && abs(d * sin(off)) <= m.width;
  if (a !== tgt) return false;
  if (k === 'salute' || k === 'shadow' || k === 'echo') return d <= m.reach;
  return d <= (b.petal.k === 0 ? m.reach : m.chase);
}
function reply(g, p) {                                                              // 玩家怎麼應對
  const b = g.boss, k = b.move, D = CFG.dodge;
  if (p.safe > 0) return 'dodge';
  if (k === 'embrace') return 'hit';
  if (k === 'petal') { if (p.dodge && p.dodge.at >= b.teleAt && SAFE[b.petal.k].includes(p.dodge.dir)) return 'dodge'; }   // 前兆期間往對的方向閃，就離開了斬線
  else if (k === 'shadow') { if (p.dodge && p.dodge.at >= b.teleAt + CFG.moves.shadow.dark * .55 && SHADE[b.veil.side].includes(p.dodge.dir)) return 'dodge'; }
  else if (p.state === 'dodge' && p.t >= D.from && p.t <= D.to) return 'dodge';
  if (p.state === 'guard' && k !== 'wing') return CFG.moves[k].parried && p.fresh && (k !== 'echo' || dist(p, b) <= CFG.moves.echo.close) && g.time - p.guardAt <= parryWindow(k) ? 'parry' : 'guard';
  return 'hit';
}
function strike(g) {
  const b = g.boss, k = b.move, m = CFG.moves[k], tgt = target(g), p0 = g.player, one = k === 'embrace'; let parried = false, caught = false;
  for (const a of one && tgt === g.ally ? [g.ally, g.player] : [g.player, g.ally]) {      // 花眠之擁一次只纏一個人，原本的目標優先：兩人都被纏住就沒人能救
    if (!awake(a)) continue;
    const me = a.who === 'player', hit = inside(g, a, tgt);                                // tgt 先記下來：玩家倒下時目標會換人
    let r = !hit ? 'avoid' : me ? reply(g, a) : a.safe > 0 ? 'dodge' : k === 'embrace' ? (a === tgt && a.plan === 'hit' ? 'hit' : 'dodge') : a !== tgt ? 'guard' : a.plan || 'guard';
    if (one && caught && r === 'hit') r = 'dodge'; if (one && r === 'hit') caught = true;
    if (me && (hit || a === tgt)) {
      const s = g.stats.moves[k]; s.n++; s[r]++;
      if (k === 'petal') { const d = a.dodge && a.dodge.at >= b.teleAt ? a.dodge : null; g.stats.petals.push({ k: b.petal.k, dir: d?.dir || null, rt: d ? d.at - b.teleAt : null, r }); }
    }
    if (r === 'avoid' || r === 'dodge') { if (me && hit) say(g, 'evade', { move: k }); continue; }
    const lone = me ? alone(g) : false, dmg = (m.dmg + (k === 'echo' ? m.each * b.echo.filter(c => !c.dead).length : 0)) * CFG.boss.power[b.bar] * boost(g), far = k === 'echo' && dist(a, b) > m.close;
    const lead = me && (p0.state === 'guard' || p0.guardAt >= b.teleAt) ? g.time - p0.guardAt : null;             // 比落下早了幾秒按格擋
    if (lead !== null && m.parried) g.stats.timing.push({ move: k, by: -lead, r });
    if (r === 'parry') {
      parried = parried || a === tgt; shove(g, a, CFG.guard.parryKnock * (lone ? CFG.guard.lone : 1));
      if (me) g.switchT = CFG.switch.window;
      say(g, 'parry', { who: a.who, x: a.x, z: a.z, move: k, lone }); continue;
    }
    const real = dmg * (r === 'guard' ? (k === 'wing' ? .3 : m.guard) : 1);
    a.hp -= real;
    if (r === 'guard') {
      shove(g, a, CFG.guard.knock * (lone ? CFG.guard.lone : 1)); if (me && a.hp > 0) g.switchT = CFG.switch.window;
      say(g, 'guard', { who: a.who, x: a.x, z: a.z, move: k, dmg: real, lone, lead: m.parried ? lead : null, fresh: g.player.fresh, far });
    } else {
      const was = a.state; if (me) g.stats.caught[was] = (g.stats.caught[was] || 0) + 1;
      shove(g, a, m.knock); a.state = 'stun'; a.t = 0;
      const info = { was, lead: m.parried ? lead : null, at: g.time, who: a.who, x: a.x, z: a.z, move: k, dmg: real, k: b.petal?.k, dir: a.dodge && a.dodge.at >= b.teleAt ? a.dodge.dir : null, side: b.veil?.side };
      if (me) { g.stats.lastHit = info; g.buf = null; } say(g, 'hit', info);
    }
    if (a.hp <= 0) fall(g, a); else if (k === 'embrace') bind(g, a);
  }
  // 往前踏：橫斬停在原距離，其餘追到目標面前
  const d = dist(b, tgt), step = k === 'wing' || k === 'refuse' || k === 'roots' || k === 'embrace' ? 0 : k === 'dash' ? min(m.reach, d + m.past) : k === 'petal' && b.petal.k === 0 ? max(0, min(1, d - 3.4)) : max(0, min(5, d - CFG.boss.near));
  b.from = { x: b.x, z: b.z }; b.goal = { x: b.x + sin(b.f) * step, z: b.z + cos(b.f) * step };
  if (g.over) return;
  if (k === 'embrace') burst(g, b.ring);
  bounds(b.goal); set(b, 'strike', k === 'dash' ? .28 : .2); b.parried = parried; say(g, 'strike', { move: k, echo: k === 'echo' ? b.echo.map(c => ({ ...c })) : null });   // echo：出劍當下的分身。同一次 step 裡血條可能接著被打空，b.echo 就清掉了
  if (CFG.path.by.includes(k)) trail(g, step);
}
function stepBoss(g, dt) {
  const b = g.boss, B = CFG.boss, C = CFG.moves[b.move]; b.t += dt; b.dark = max(0, b.dark - dt); if (b.veil && b.state !== 'tele' && b.state !== 'strike') b.veil = b.echo = null;
  if (b.locked && b.state !== 'root') { b.rootT -= dt; if (b.rootT <= 0 && (b.state === 'move' || b.state === 'recover')) expose(g); }
  if (b.next && !usable(g, b.next)) { b.queue = []; b.chain = 0; b.next = choose(g); }   // 選好之後換了目標，或有人倒下：重選
  const t = target(g), f = toward(b, t), d = dist(b, t);
  switch (b.state) {
    case 'intro': case 'pause': turn(b, f, B.turn * dt); if (b.t >= b.dur) rest(g); break;
    case 'move': {
      turn(b, f, B.turn * dt); b.gap -= dt;
      const m = CFG.moves[b.next], stop = m.start - .6, linked = b.chain > 1, v = ((d > B.glideFrom || linked) && b.bar > 0 ? B.glide : B.speed) * boost(g) * (onPath(g) ? CFG.path.speed : 1);
      if (d > stop) go(b, f, min(d - stop, v * dt));
      let held = false;
      if (b.bar === 0) { const L = B.leash, r = dist(b, L); if (r > L.r) { b.x = L.x + (b.x - L.x) * L.r / r; b.z = L.z + (b.z - L.z) * L.r / r; held = true; } }
      bounds(b);
      const d2 = dist(b, t);
      if (b.gap <= 0 && d2 <= m.start && abs(wrap(f - b.f)) < .4) { b.bored = 0; telegraph(g); }
      else if (linked && b.t > 1.2) { b.queue = []; b.chain = 0; b.next = null; set(b, 'recover', B.after); }   // 追不上，連招就斷了
      else if (held || d2 > 9) {                                                    // 追不到玩家時改找隊友
        b.bored += dt;
        if (b.bored > B.bored && b.target === 'player' && awake(g.ally)) { b.bored = 0; b.target = 'ally'; g.ally.tank = true; g.ally.tankT = CFG.switch.hold; if (!usable(g, b.next) || !(b.opening || b.forced)) b.next = choose(g); say(g, 'bored'); }
      }
      break;
    }
    case 'tele': if (b.move === 'shadow') stalk(g); else if (b.move === 'echo') fan(g); else if (b.t < C.lock) turn(b, f, B.turn * dt); if (b.t >= b.dur) strike(g); break;
    case 'strike': {
      const k = min(1, b.t / (b.move === 'dash' ? .24 : .1)); b.x = b.from.x + (b.goal.x - b.from.x) * k; b.z = b.from.z + (b.goal.z - b.from.z) * k;
      if (b.t < b.dur) break;
      if (b.parried) { b.queue = []; b.chain = 0; set(b, 'stagger', C.parried); say(g, 'stagger', { long: C.parried > 2 }); }
      else if (b.queue.length && b.target === 'player') set(b, 'link', B.link);
      else if (C.dim) { b.chain = 0; set(b, 'dim', B.dim); b.dark = B.dim; say(g, 'dim'); }
      else { set(b, 'recover', b.chain > 1 ? B.after : C.recover); b.chain = 0; b.queue = []; }
      break;
    }
    case 'link': turn(b, f, B.turn * dt); if (b.t >= b.dur) { if (b.queue.length) rest(g, true); else rest(g); } break;
    case 'recover': case 'stagger': case 'dim': if (b.state === 'dim' && b.move === 'dash') turn(b, f, 14 * dt);                // 衝過去後立刻轉身：她從不背對敵人
      if (b.t >= b.dur) rest(g); break;
    case 'root': if (b.t >= b.dur) { b.rootT = CFG.root.again; say(g, 'rootGone'); rest(g); } break;
  }
}

/* ---------- 每一步 ---------- */
export function step(g, dt) {
  for (let left = dt; left > 1e-9 && !g.over;) {
    const h = min(left, 1 / 60); left -= h; g.time += h;
    g.switchT = max(0, g.switchT - h); g.cooldown = max(0, g.cooldown - h);
    stepPlayer(g, h); if (g.over) break;                                            // 先算玩家：最後一刻才按的格擋也要算
    stepBoss(g, h); if (g.over) break;
    stepRings(g, h); if (g.over) break;
    stepAlly(g, h); if (g.over) break;
    const p = g.player; if (p.state === 'sleep' && (p.sleepT -= h) <= 0) { p.state = 'gone'; end(g, 'lose'); }
    for (const a of [g.player, g.ally]) if (a.state === 'bound' && (a.bindT -= h) <= 0) { fall(g, a); if (g.over) break; }
  }
  if (g.over) g.boss.t += dt;
}

/* ---------- 一場的統計 ---------- */
export function summary(g) {
  const P = g.stats.petals, rts = P.filter(x => x.r === 'dodge' && x.rt !== null).map(x => x.rt).sort((a, b) => a - b), m = rts.length >> 1;
  return { result: g.over, time: g.time, petals: P.length, petalOk: P.filter(x => x.r === 'dodge' || x.r === 'avoid').length,
    petalWrong: P.filter(x => x.dir && x.r !== 'dodge' && x.r !== 'avoid').length, petalNone: P.filter(x => !x.dir && x.r !== 'avoid').length,
    rt: rts.length ? (rts.length % 2 ? rts[m] : (rts[m - 1] + rts[m]) / 2) : null,
    timing: g.stats.timing, skills: g.stats.skills, caught: g.stats.caught, combos: g.stats.combos, switches: g.stats.switches, sleeps: g.stats.sleeps, rescues: g.stats.rescues, binds: g.stats.binds, unbinds: g.stats.unbinds, path: g.path.length, swept: g.stats.swept, moves: g.stats.moves, dealt: g.stats.dealt, bar: g.boss.bar };
}
