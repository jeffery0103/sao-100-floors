/**
 * The movement of the drawbridge before the citadel gate: no DOM, no three.js, so that it can be tested in node.
 * It starts lowered. While it is not lowered, nobody walks on it (`bridgeZone`).
 */
export const LIFT_SECONDS = 7;
const UPRIGHT = (85 * Math.PI) / 180;   // it leans a little towards the lake when raised

/** `slope`: how far the lowered leaf falls away from the hinge, in radians. */
export function createLift(slope = 0, seconds = LIFT_SECONDS) {
  let share = 0; let goal = 0;           // 0 = lowered, 1 = raised
  return {
    get state() { return share === goal ? (goal ? 'up' : 'down') : goal ? 'raising' : 'lowering'; },
    get passable() { return share === 0 && goal === 0; },
    get share() { return share; },
    /** Angle about the hinge, from the lowered position. Slow at both ends. */
    get angle() { return (UPRIGHT + slope) * share * share * (3 - 2 * share); },
    /** Start to raise (true) or lower (false); returns false when it is there already or on its way. */
    send(up) { if (goal === (up ? 1 : 0)) return false; goal = up ? 1 : 0; return true; },
    /** Returns true while it moves. */
    update(dt) {
      if (share === goal) return false;
      const step = dt / seconds; share = goal > share ? Math.min(goal, share + step) : Math.max(goal, share - step);
      return true;
    },
  };
}

/** The part of the road that is missing while the leaf is up, and the wall the upright leaf makes for the camera. */
export function bridgeZone({ to: [, , hinge], drawbridge: { from: tip } }) {
  return { x0: -4.8, x1: 4.8, z0: hinge - 1.6, z1: tip + 0.3, wall: [hinge - 0.35, hinge + 0.45] };
}

/** What the winch or the bell offers. `end`: 'castle' or 'town'. */
export function bridgeLabel(end, state) {
  if (state !== 'up' && state !== 'down') return null;
  const up = state === 'up';
  return end === 'castle'
    ? { zh: up ? '轉動絞盤：放下吊橋' : '轉動絞盤：升起吊橋', en: up ? 'Turn the winch: lower the drawbridge' : 'Turn the winch: raise the drawbridge' }
    : { zh: up ? '敲鐘：請衛兵放下吊橋' : '敲鐘：請衛兵升起吊橋', en: up ? 'Ring the bell: ask for the bridge' : 'Ring the bell: have the bridge raised' };
}

/** With the locks of the floor on, the guards do not lower the bridge for an outlaw (README of the floor: karma -50 and below). */
export const bellAnswered = ({ locked, karma, state }) => !(locked && state === 'up' && karma <= -50);
