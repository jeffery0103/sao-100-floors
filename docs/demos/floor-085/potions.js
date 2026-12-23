// 藥水（原創）：持續回復、兩種共用 30 秒冷卻；用不了時不扣、不進冷卻。
export const POTIONS = {
  dew: { id: 'f085_vendor_dew', name: '晨露回復藥', pct: 0.2, dur: 12 },
  amber: { id: 'f085_vendor_amber', name: '琥色濃縮藥', pct: 0.35, dur: 16 },
};
export const POTION_CD = 30;
const BLOCK = { dead: '倒下時不能使用藥水', talking: '對話中不能使用藥水', minigame: '採集中不能使用藥水' };

/** pc: {hp, dead}；maxHp 取 PLAYER.hp；ctx(): {talking, minigame} */
export function createPotions({ bag, pc, maxHp, ctx = () => ({}) }) {
  let cd = 0, hot = null; // hot: {left, rate, carry}
  const api = {
    get cooldown() { return cd; }, get active() { return !!hot; },
    /** 可否使用；回傳 {ok, reason, msg} */
    check(kind) {
      const p = POTIONS[kind], c = ctx();
      if (!p) return { ok: false, reason: 'unknown', msg: '' };
      if (pc.dead) return { ok: false, reason: 'dead', msg: BLOCK.dead };
      if (c.talking) return { ok: false, reason: 'talking', msg: BLOCK.talking };
      if (c.minigame) return { ok: false, reason: 'minigame', msg: BLOCK.minigame };
      if (bag.count(p.id) < 1) return { ok: false, reason: 'none', msg: `背包裡沒有${p.name}` };
      if (cd > 0) return { ok: false, reason: 'cooldown', msg: `藥水還在冷卻（${Math.ceil(cd)} 秒）` };
      if (pc.hp >= maxHp) return { ok: false, reason: 'full', msg: `HP 已滿，不需要使用${p.name}` };
      return { ok: true };
    },
    use(kind) {
      const c = api.check(kind); if (!c.ok) return c;
      const p = POTIONS[kind];
      if (!bag.remove(p.id, 1)) return { ok: false, reason: 'none', msg: `背包裡沒有${p.name}` };
      cd = POTION_CD; hot = { left: p.dur, rate: (maxHp * p.pct) / p.dur, carry: 0 };
      return { ok: true, kind, msg: `使用${p.name}，開始回復` };
    },
    /** 手機「藥」鍵：先晨露，沒有改琥色；兩種都沒有回 null */
    pick() { return bag.count(POTIONS.dew.id) > 0 ? 'dew' : bag.count(POTIONS.amber.id) > 0 ? 'amber' : null; },
    update(dt) {
      cd = Math.max(0, cd - dt);
      if (!hot) return;
      if (pc.dead) { hot = null; return; }
      const t = Math.min(dt, hot.left); hot.left -= t;
      hot.carry += hot.rate * t; const n = Math.floor(hot.carry); hot.carry -= n;
      pc.hp = Math.min(maxHp, pc.hp + n);
      if (hot.left <= 1e-9) { if (hot.carry > 0.5) pc.hp = Math.min(maxHp, pc.hp + 1); hot = null; }
    },
    stop() { hot = null; },
  };
  return api;
}
