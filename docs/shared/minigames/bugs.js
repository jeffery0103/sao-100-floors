// 捕蟲：放輕腳步靠近（按住前進，蟲在動時容易驚動）→ 看準停歇或落點 → 點位置揮網。
// 停著時網到翅膀完整；飛行中網到可能受損。
import { createBase, expose, clamp } from './core.js';

/** bug: {id, name, item, hops: 停下前連跳/飛幾段, rest: 停留秒數, speed, wary 0–1, perches?, look?: 'blue'|'orange'|'dragonfly'|'moth', scene?: 'grass'|'trunk'|'flowers'}（look／scene 只給面板用） */
export function createBugCatching(opts = {}) {
  const b = createBase('bugs', opts);
  const bug = { hops: 1, rest: 1.6, speed: 0.5, wary: 0.5, ...(opts.bug || { id: 'bug', name: '昆蟲', item: 'bug' }) };
  const w = b.diff.widen;
  const radius = 0.09 * w;                                  // 網框半徑（場地 0–1 座標）
  const perches = bug.perches || Array.from({ length: 5 }, () => ({ x: 0.15 + b.rng() * 0.7, y: 0.2 + b.rng() * 0.6 }));
  const s = { dist: 1, alert: 0, holding: false, flees: 0, swings: 0,
    pos: { ...perches[0] }, from: { ...perches[0] }, to: { ...perches[0] }, mode: 'rest', left: bug.rest, t: 0, hopsLeft: 0, cur: 0 };
  b.setPhase('approach');

  function newLeg() {
    s.from = { ...s.pos }; let k = Math.floor(b.rng() * perches.length); if (k === s.cur) k = (k + 1) % perches.length; s.cur = k;
    s.to = { ...perches[k] }; s.t = 0; s.mode = 'move';
  }
  function moveBug(dt) {
    if (s.mode === 'rest') {
      s.left -= dt;
      if (s.left <= 0) { s.hopsLeft = bug.hops; newLeg(); b.emit('bug-move', {}); }
    } else {
      const d = Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) || 0.01;
      s.t = clamp(s.t + dt * bug.speed / d / Math.max(0.6, w));
      s.pos = { x: s.from.x + (s.to.x - s.from.x) * s.t, y: s.from.y + (s.to.y - s.from.y) * s.t - Math.sin(Math.PI * s.t) * 0.12 };
      if (s.t >= 1) {
        s.hopsLeft -= 1;
        if (s.hopsLeft > 0) newLeg(); else { s.mode = 'rest'; s.left = bug.rest * (0.8 + b.rng() * 0.5) * w; b.emit('bug-land', {}); }
      }
    }
  }
  function flee() {
    s.flees += 1; s.alert = 0; s.dist = Math.max(s.dist, 0.6); b.emit('flee', { flees: s.flees });
    if (s.flees >= 3) b.finish('fail', { reason: 'fled' }); else { b.setPhase('approach'); s.hopsLeft = 2; newLeg(); }
  }

  const impl = {
    snapshot: () => ({
      bug: { id: bug.id, name: bug.name, look: bug.look || null, scene: bug.scene || null }, distance: +s.dist.toFixed(3), alert: +s.alert.toFixed(3), resting: s.mode === 'rest',
      pos: { x: +s.pos.x.toFixed(3), y: +s.pos.y.toFixed(3) }, radius, flees: s.flees, swings: s.swings, holding: s.holding,
    }),
    press() { s.holding = true; return { ok: true }; },
    release() { s.holding = false; return { ok: true }; },
    choose(c = {}) {
      if (b.phase !== 'swing' || c.x === undefined) return { ok: false, reason: 'not-now' };
      s.swings += 1;
      const hit = Math.hypot(c.x - s.pos.x, c.y - s.pos.y) <= radius;
      b.emit('swing', { hit });
      if (hit) {
        const gentle = s.mode === 'rest' ? 1 : 0.55;
        const score = 0.6 * gentle + 0.25 * (1 - s.alert) + 0.15 * clamp(1 - (s.swings - 1) * 0.3);
        b.finish('success', { score, item: bug.item, name: bug.name, intact: s.mode === 'rest' });
        return { ok: true, hit };
      }
      s.alert += 0.35 * bug.wary / w + 0.1;
      if (s.alert >= 1) flee();
      return { ok: true, hit };
    },
    step(dt) {
      moveBug(dt);
      if (b.phase === 'approach') {
        if (s.holding) {
          s.dist = Math.max(0, s.dist - dt * 0.3);
          s.alert += dt * bug.wary * (s.mode === 'rest' ? 0.25 : 0.9) / w;  // 蟲在動時更容易發現你
        } else s.alert = Math.max(0, s.alert - dt * 0.3);
        if (s.alert >= 1) { flee(); return; }
        if (s.dist <= 0.25) { b.setPhase('swing'); b.emit('in-reach', {}); }
      } else if (b.phase === 'swing') {
        s.alert = Math.max(0, s.alert - dt * 0.05);
        s.holding = false;
      }
    },
    auto: () => ({ item: bug.item, name: bug.name }),
    hints: () => ({ approach: ['按住慢慢靠近，蟲停下時再走'], swing: ['點蟲的位置揮網，停著時最好'] }[b.phase] || []),
  };
  return expose(b, impl);
}
