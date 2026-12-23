// Player status effects: harmful ailments (damage over time, slow, lock) and helpful boosts.
// Pure ES module: no DOM, no three.js. Which effects exist, their numbers and names come from the floor.
//
// kinds[id]  = { seconds, every?, percent?, pace?, lock?, name?, glyph?, text? }
//   every/percent: every `every` seconds lose `percent` of max HP (at least 1).
//   pace: movement multiplier while active. lock: cannot move or act (stun-like).
// buffs[id]  = { name?, glyph?, text?, pace? }  — pace: true makes the boost size add to pace.
// casts[src] = { [kindId]: chance }             — what a landed blow from `src` may start.

export const DEFAULT_GRACE = 4;

// vitals: { now, max, hurt(n) }. roll() -> 0..1. immune() -> true blocks lock effects.
// grace: seconds after a lock ends in which no lock can start. spareLastPoint: ticks never take the last HP.
export function createStatus({
  vitals, kinds = {}, buffs = {}, casts = {}, grace = DEFAULT_GRACE,
  roll = Math.random, immune = () => false, spareLastPoint = true,
}) {
  if (!vitals) throw new Error('createStatus: vitals is required');
  const active = new Map(), boosts = new Map();
  let free = 0;
  const locked = () => [...active.keys()].some(id => kinds[id].lock);
  function apply(id) {
    const kind = kinds[id];
    if (!kind || vitals.now <= 0) return false;
    if (kind.lock && (immune() || free > 0 || locked())) return false;
    const had = active.get(id);
    active.set(id, { left: kind.seconds, clock: had?.clock ?? 0 });
    return true;
  }
  return {
    apply,
    // A landed blow from a source listed in `casts`; returns the ids that started.
    afflict(source) {
      return Object.entries(casts[source] ?? {}).filter(([id, chance]) => roll() < chance && apply(id)).map(([id]) => id);
    },
    has: id => active.has(id),
    ailing: ids => ids.some(id => active.has(id)),
    // Same boost never stacks: a larger one keeps running, an equal or larger one restarts the timer.
    boost(id, pct, seconds) {
      const had = boosts.get(id);
      if (!buffs[id] || vitals.now <= 0 || (had && had.pct > pct)) return false;
      boosts.set(id, { pct, left: seconds, total: seconds });
      return true;
    },
    held: id => boosts.has(id),
    power: id => boosts.get(id)?.pct ?? 0,
    get pace() {
      let s = 1;
      for (const id of active.keys()) s *= kinds[id].pace ?? 1;
      for (const [id, b] of boosts) if (buffs[id].pace) s *= 1 + b.pct;
      return s;
    },
    get stunned() { return locked(); },
    clear(ids = [...active.keys()]) { for (const id of ids) active.delete(id); },
    // Advance by game seconds: wear off timers and apply damage ticks. Everything clears when HP is 0.
    step(dt) {
      if (vitals.now <= 0) { active.clear(); boosts.clear(); free = 0; return; }
      free = Math.max(0, free - dt);
      for (const [id, b] of [...boosts]) if ((b.left -= dt) <= 0) boosts.delete(id);
      for (const [id, s] of [...active]) {
        const kind = kinds[id];
        s.left -= dt;
        if (kind.every) {
          s.clock += dt;
          while (s.clock >= kind.every) {
            s.clock -= kind.every;
            const room = spareLastPoint ? vitals.now - 1 : vitals.now;
            if (room > 0) vitals.hurt(Math.min(room, Math.max(1, Math.round(vitals.max * kind.percent))));
          }
        }
        if (s.left <= 0) { active.delete(id); if (kind.lock) free = grace; }
      }
    },
    // HUD-ready list: ailments first, then boosts (good: true). share = remaining fraction.
    view() {
      return [...active].map(([id, s]) => ({ id, name: kinds[id].name, glyph: kinds[id].glyph, left: Math.ceil(s.left), share: Math.max(0, s.left / kinds[id].seconds), text: kinds[id].text }))
        .concat([...boosts].map(([id, b]) => ({ id, name: buffs[id].name, glyph: buffs[id].glyph, left: Math.ceil(b.left), share: Math.max(0, b.left / b.total), text: buffs[id].text, good: true })));
    },
  };
}
