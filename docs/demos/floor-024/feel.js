// How a blow feels: the hit-stop it holds, the shake of the camera and the buzz of the phone. No DOM and no Three.js here:
// the vibrate call and the clock are handed in, so node can test it. Nothing is allocated per frame.

// Hit-stop in steps of 1/60 s: a plain hit at least 3 (50 ms), a heavy blow, a weak spot or the last blow of a skill at least 6 (100 ms).
export const stops = {hit:3,strong:6,most:7};
export function hitStop({base = 0, heavy = false, crit = false, last = false, skill = false, miss = false} = {}) {
  if (miss) return 0;
  const floor = heavy || crit || (last && skill) ? stops.strong : stops.hit;
  return Math.min(stops.most,Math.max(floor,base | 0));
}

// Trauma each event adds (0 to 1); the shake grows with its square, so small blows stay small.
export const trauma = {hit:.18,heavy:.34,crit:.4,guard:.22,hurt:.55,slam:.6,burst:.7};
// At full trauma: metres of sway, radians of roll; trauma lost per second.
export const shakeLimits = {move:.09,roll:.022,decay:1.5};

// Smooth noise from a few sines at unrelated rates, -1 to 1.
const wave = (t, seed) => (Math.sin(t*23.1+seed)*.5+Math.sin(t*37.7+seed*1.7)*.3+Math.sin(t*61.3+seed*2.9)*.2);

export function createShake(limits = shakeLimits) {
  let amount = 0, time = 0, enabled = true;
  const out = {x:0,y:0,z:0,roll:0};
  return {
    out,
    get trauma() { return amount; },
    set enabled(on) { enabled = Boolean(on); if (!enabled) amount = 0; },
    get enabled() { return enabled; },
    add(value) { if (enabled) amount = Math.min(1,amount+value); },
    // Advances the shake; `hold` (a close-up) keeps it still without losing it.
    step(dt, hold = false) {
      time += dt;
      amount = Math.max(0,amount-limits.decay*dt);
      const k = hold || !enabled ? 0 : amount*amount;
      if (!k) { out.x = out.y = out.z = out.roll = 0; return out; }
      out.x = wave(time,1)*limits.move*k;
      out.y = wave(time,4)*limits.move*k*.7;
      out.z = wave(time,7)*limits.move*k*.5;
      out.roll = wave(time,10)*limits.roll*k;
      return out;
    },
    clear() { amount = 0; out.x = out.y = out.z = out.roll = 0; }
  };
}

// Phone buzz. Durations in ms; patterns for a burst. A light hit waits `gap` ms after any buzz, a strong one `strongGap`.
export const pulses = {hit:18,crit:45,hurt:55,slam:60,burst:[30,40,70]};
export const buzzGaps = {gap:110,strongGap:60};
export function createBuzz({vibrate = null, now = () => Date.now(), gaps = buzzGaps} = {}) {
  let last = -Infinity, enabled = true;
  const strong = kind => kind !== 'hit';
  return {
    set enabled(on) { enabled = Boolean(on); },
    get enabled() { return enabled; },
    // Returns whether the phone was asked to buzz.
    pulse(kind) {
      const pattern = pulses[kind];
      if (!enabled || !vibrate || pattern === undefined) return false;
      const t = now();
      if (t-last < (strong(kind) ? gaps.strongGap : gaps.gap)) return false;
      last = t;
      try { vibrate(pattern); } catch { return false; }
      return true;
    }
  };
}

// The FOV punch of a weak spot or heavy blow: degrees narrower, given back at `back` per second.
export function createPunch({most = 2.5, back = 18} = {}) {
  let now = 0, enabled = true;
  return {
    set enabled(on) { enabled = Boolean(on); if (!enabled) now = 0; },
    add(deg) { if (enabled) now = Math.min(most,now+deg); },
    step(dt) { now = Math.max(0,now-back*dt); return now; },
    get value() { return now; }
  };
}

// The one the game uses: blows call it, main.js moves the camera with it and switches it by the settings.
export function createFeel({vibrate = null, now} = {}) {
  const shake = createShake(), buzz = createBuzz({vibrate,now}), punch = createPunch();
  return {
    shake, buzz, punch,
    // Our blow landed. heavy: a heavy move; crit: a weak spot; last: the last blow of a skill; burst: the last blow of a burst.
    landed({heavy = false, crit = false, last = false, burst = false} = {}) {
      shake.add(burst ? trauma.burst : crit ? trauma.crit : heavy ? trauma.heavy : trauma.hit);
      if (crit || heavy || burst) punch.add(burst ? 2.5 : 1.5);
      buzz.pulse(burst ? 'burst' : crit || heavy || last ? 'crit' : 'hit');
    },
    hurt() { shake.add(trauma.hurt); buzz.pulse('hurt'); },
    guarded() { shake.add(trauma.guard); buzz.pulse('hit'); },
    slam() { shake.add(trauma.slam); buzz.pulse('slam'); }
  };
}

const phone = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' ? pattern => navigator.vibrate(pattern) : null;
// Shared by fight.js, boss-group.js and main.js.
export const feel = createFeel({vibrate:phone});
