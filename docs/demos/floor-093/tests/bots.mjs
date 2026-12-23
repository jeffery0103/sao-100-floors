// 模擬玩家：調難度與自動檢查用。「一般人」會反應慢、會看錯、會按太早。
import { CFG, SAFE, SHADE, raised, pivot, press, release, steer, canSwitch, newGame, step, dist, rootAt, ringLive } from '../rules/combat.mjs';

export function seeded(seed) { let s = seed * 48271 % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

// react 反應時間、spread 快慢的落差、wrong 看錯花瓣方向的機率、parry 想彈反的機率、misuse 劍技亂用的機率、judge 看錯破綻長度的程度、skill 會不會用劍技、sw 會不會用 Switch
export const PEOPLE = {
  novice: { react: .72, spread: .14, wrong: .25, parry: .3, aim: .1, greed: .35, misuse: .3, judge: .6, skill: true, sw: true },
  normal: { react: .6, spread: .1, wrong: .1, parry: .55, aim: .07, greed: .15, misuse: .12, judge: .35, skill: true, sw: true },
  skilled: { react: .5, spread: .07, wrong: .04, parry: .8, aim: .045, greed: .05, misuse: .03, judge: .12, skill: true, sw: true },
};
export function person(o, rnd) {
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73;                    // 近似常態分布，標準差約 1
  let seen = -1, plan = null, held = 0, side = 1; const slow = new WeakSet(), met = new WeakSet();
  return (g, dt) => {
    const p = g.player, b = g.boss, i = g.input, d = dist(p, b); i.x = i.y = 0;
    if (held > 0 && (held -= dt) <= 0) release(g, 'guard');
    if (p.state === 'sleep' || p.state === 'bound') return;
    if (b.state === 'tele' && b.teleId !== seen) {
      seen = b.teleId; plan = null;
      if (b.target === 'player') {
        const T = CFG.moves[b.move].tele, late = T - Math.max(-.05, .12 + gauss() * o.aim), see = o.react + gauss() * o.spread, r = rnd();
        if (b.move === 'petal') { const ok = SAFE[b.petal.k]; let dir = ok[Math.floor(rnd() * ok.length)]; if (rnd() < o.wrong) dir = ['left', 'right', 'back'].find(x => !ok.includes(x)); plan = { do: 'dodge', at: see, dir }; }
        else if (b.move === 'echo') plan = r < o.parry * .8 ? { do: 'seek', at: see, guard: late, hold: .3, lost: rnd() < o.wrong } : r < .75 ? { do: 'guard', at: see, hold: T - see + .2 } : { do: 'dodge', at: Math.max(see, T - .2 + gauss() * .1), dir: 'left' };
        else if (b.move === 'shadow') { const ok = SHADE[b.veil.side]; let dir = ok[Math.floor(rnd() * ok.length)]; if (rnd() < o.wrong) dir = ['left', 'right', 'back'].find(x => !ok.includes(x)); plan = r < o.parry * .5 ? { do: 'guard', at: late, hold: .3 } : { do: 'dodge', at: CFG.moves.shadow.dark * .85 + see * .65, dir }; }   // 最後兩步時才看得出她往哪邊去
        else if (b.move === 'embrace') plan = { do: 'flee', at: rnd() < o.wrong ? 9 : see };
        else if (b.move === 'roots') plan = { do: 'slab', at: see, slow: rnd() < o.wrong };
        else if (b.move === 'wing' || b.move === 'dash') plan = { do: 'dodge', at: Math.max(see, T - .3 + gauss() * .1), dir: rnd() < .5 ? 'left' : 'right' };
        else if (r < o.parry) plan = { do: 'guard', at: Math.max(see, late), hold: .3 };
        else if (b.move === 'salute') plan = { do: 'dodge', at: Math.max(see, T - .18 + gauss() * .08), dir: 'left' };
        else plan = rnd() < .5 ? { do: 'guard', at: see, hold: T - see + .2 } : { do: 'back', at: see };
        plan.greed = rnd() < o.greed;                                               // 貪刀：前兆開始後還多砍一下
      } else if (b.move !== 'salute' && rnd() > o.wrong) plan = { do: 'back', at: o.react };
    }
    const late = b.rings.find(r => r.i && ringLive(r) && dist(p, r) < CFG.moves.embrace.reach + .3);   // 花眠之擁的後面幾圈：看到就跑，偶爾沒注意到
    if (late && !met.has(late)) { met.add(late); if (rnd() < o.wrong) slow.add(late); }
    if (late && late.t > o.react && !slow.has(late)) { const a = dist(p, late) < .3 ? Math.PI : wrap(ang(late, p) - ang(p, pivot(b))); i.x = -Math.sin(a); i.y = Math.cos(a); return; }
    if (b.state === 'tele' && plan) {
      if (b.t < plan.at) { if (plan.greed && p.state === 'free' && d < 2.8) press(g, 'attack'); return; }
      if (plan.do === 'back') { i.y = -1; return; }
      if (plan.do === 'flee') { i.y = -1; if (p.state === 'free' && !plan.done) { plan.done = true; press(g, 'dodge', 'back'); } return; }   // 往後滾一下再跑
      if (plan.do === 'seek') {                                                     // 找到有光環的本體，靠過去彈反
        const q = plan.lost ? b.echo?.[0] || b : b, a = wrap(ang(p, q) - ang(p, pivot(b))); if (dist(p, q) > 2.2) { i.x = -Math.sin(a); i.y = Math.cos(a); }
        if (b.t >= plan.guard && !plan.done) { plan.done = true; press(g, 'guard'); held = plan.hold; } return;
      }
      if (plan.do === 'slab') {                                                     // 走到最近一塊沒有隆起的石板
        if (plan.slow || !raised(b, p)) return;
        const a = ang(b, p), at = s => { for (let q = .1; q < .9; q += .1) if (!raised(b, { x: b.x + Math.sin(a + s * q) * d, z: b.z + Math.cos(a + s * q) * d })) return q; return 9; };
        plan.side ??= at(1) < at(-1) ? 1 : -1; i.x = plan.side; return;
      }
      if (!plan.done) { plan.done = true; press(g, plan.do, plan.dir); if (plan.do === 'guard') held = plan.hold; }
      return;
    }
    if (o.sw && canSwitch(g) && rnd() < dt * 5) press(g, 'switch');
    // 走位：救人 > 主根 > 換人時繞到側面 > 有破綻就打
    const walk = (q, near) => { const u = ang(p, b), v = ang(p, q), a = wrap(v - u); if (dist(p, q) > near) { i.x = -Math.sin(a); i.y = Math.cos(a); return false; } return true; };
    // 依破綻剩多久挑劍技，用錯時就隨便挑一招
    const hit = (room = 0) => {
      if (p.state !== 'free' && p.state !== 'attack') return;
      if (!o.skill || (p.state === 'attack' && !p.hitDone)) return press(g, 'attack');
      if (p.state === 'attack' && room < .6) return press(g, 'attack');
      room = Math.max(room, .3) * (1 + gauss() * o.judge);
      const ids = Object.keys(CFG.skills), id = rnd() < o.misuse ? ids[Math.floor(rnd() * ids.length)] : room > 1.35 ? 'horizontal_square' : room > .7 ? 'vertical_arc' : room > .35 ? 'slant' : null;
      id ? press(g, 'skill', id) : press(g, 'attack');
    };
    if (g.ally.state === 'sleep' || g.ally.state === 'bound') { if (walk(g.ally, 2)) hit(b.state === 'tele' ? 0 : .5); return; }
    if (b.state === 'root') { const q = rootAt(b); if (dist(p, q) < 2.2) hit(b.dur - b.t); else { const off = wrap(ang(b, p) - b.f); if (Math.abs(off) > .1) side = Math.sign(off); i.x = side; i.y = d > 1.8 ? .6 : 0; } return; }
    const open = ['recover', 'stagger', 'dim', 'strike'].includes(b.state);
    if (g.ally.tank && p.hp < 45) { i.y = d < 6 ? -1 : 0; return; }                   // 換人後先回復
    if (g.ally.tank) { const off = wrap(ang(b, p) - b.f); if (Math.abs(off) < 1.2) i.x = Math.sign(off) || 1; if (d > 2.4) i.y = 1; else hit(b.state === 'tele' ? b.move === 'salute' ? 1.6 : 0 : g.ally.tankT); return; }
    if (open) { const room = b.state === 'strike' ? 1 : b.dur - b.t + .9; if (o.skill && d > 3.6 && d < 6.5 && room > .8 && p.state === 'free') return press(g, 'skill', 'sonic_leap'); if (d > 2.6) i.y = 1; if (d < 3.4) hit(room); return; }
    i.y = d > 3 ? 1 : d < 2.2 ? -.6 : 0;
  };
}
// 只靠一招的玩法，都不該輕鬆獲勝
export const LAZY = {
  retreat: () => g => { g.input.x = 0; g.input.y = -1; },
  turtle: () => g => { g.input.x = g.input.y = 0; if (!g.input.guard) press(g, 'guard'); },
  mash: () => g => { g.input.x = 0; g.input.y = 1; press(g, 'attack'); },
  roll: () => g => { g.input.x = g.input.y = 0; press(g, 'dodge', 'left'); },
  square: () => g => { g.input.x = 0; g.input.y = 1; press(g, 'skill', 'horizontal_square'); },
  slant: () => g => { g.input.x = 0; g.input.y = 1; press(g, 'skill', 'slant'); },
  leap: () => g => { g.input.x = 0; g.input.y = 1; press(g, 'skill', 'sonic_leap'); },
  rollHit: () => { let n = 0; return g => { g.input.y = 1; if (g.player.state === 'free') press(g, n++ % 3 ? 'attack' : 'dodge', 'left'); }; },
};
export function play(makeBot, seed, limit = 900) {
  const g = newGame(seeded(seed)), bot = makeBot(seeded(seed + 7777));
  while (!g.over && g.time < limit) { bot(g, 1 / 60); step(g, 1 / 60); g.events.length = 0; }
  return g;
}

// 用固定的 60 個種子打 60 場，回傳勝率與平均獲勝時間。慢的平衡測試共用
export const N = 60, wins = (bot, limit) => { const r = Array.from({ length: N }, (_, i) => play(bot, i + 100, limit)); return { rate: r.filter(g => g.over === 'win').length / N, time: r.filter(g => g.over === 'win').reduce((a, g, _, x) => a + g.time / x.length, 0) }; };
