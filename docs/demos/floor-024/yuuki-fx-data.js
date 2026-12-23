// Yuuki's signature light, from the approved sheets fx-skills/yuuki_*.png: when each piece starts, in steps of 1/60 s from the
// cast, keyed by skill id. No Three.js here, so node can test it; yuuki-fx.js draws what this plans. The same shape as
// skill-fx-data.js (Kirito and Asuna), so the two can be merged: glow until the first blow, release at the start of each hit
// window, impact at its middle, linger when the last one closes.

// Violet, pale violet, white core and the deep indigo edge of yuuki-skills/design.md.
export const palette = {light:'#b48cff',second:'#e6d6ff',core:'#ffffff',deep:'#3a1f7a'};

// tint: on the last impact only, never with reduced motion; at most 35% (design.md: no white screen).
export const signatures = {
  swallow_turn:{dash:'fork',impact:'fan',linger:.4},
  violet_quartet:{release:'zigzag',impact:'zigzag',linger:.5},
  sky_flip:{windup:'round',impact:'wings',linger:.5,tint:{color:'#7a4cff',alpha:.3,seconds:.18}},
  // No tint of its own: the burst's cut-in already flashes at its last blow.
  mothers_rosario:{impact:'rosary',linger:.8},
  // The counter after a parry: a flash where the blow was turned aside, then a half-moon of the backhand.
  whirl_counter:{glow:false,release:'turnaside',impact:'swipe',linger:.3}
};

// Sparkles thrown out by a quality level: feathers of the fan, shards of the zigzag, petals of the last thrust.
export const budgets = {laptop:{scatter:18},desktop:{scatter:18},phone:{scatter:8},low:{scatter:5}};
export const budgetOf = level => budgets[level] ?? budgets.phone;

export const has = id => Object.hasOwn(signatures,id);

const plans = new Map();
// The cues of a skill, sorted by step: {at, cue, i, n}. Kept per skill object, so nothing is made while it plays.
export function plan(raw) {
  if (!raw || !has(raw.id)) return null;
  let cues = plans.get(raw);
  if (cues) return cues;
  const sig = signatures[raw.id], windows = raw.hits, n = windows.length, first = windows[0][0];
  cues = [];
  if (sig.glow !== false) for (let at = 0; at < first; at++) cues.push({at,cue:'glow',i:0,n,charge:(at+1)/first});
  if (sig.dash) for (let at = raw.windup; at < first+3; at++) cues.push({at,cue:'dash',i:0,n,start:at === raw.windup});
  // The wheel: the point is followed from leaving the ground to the blow.
  if (sig.windup) for (let at = raw.windup-6; at <= first; at++) cues.push({at,cue:'round',i:0,n,start:at === raw.windup-6});
  windows.forEach(([start,end],i) => {
    cues.push({at:start,cue:'release',i,n});
    cues.push({at:Math.floor((start+end)/2),cue:'impact',i,n,last:i === n-1});
  });
  cues.push({at:windows[n-1][1],cue:'linger',i:n-1,n});
  cues.sort((a,b) => a.at-b.at);
  plans.set(raw,cues);
  return cues;
}

export function cuesAt(raw, step, see) {
  const cues = plan(raw);
  if (!cues) return 0;
  let count = 0;
  for (const c of cues) {
    if (c.at > step) break;
    if (c.at === step) { see(c); count++; }
  }
  return count;
}

export function tintFor(id, cue, calm) {
  const tint = signatures[id]?.tint;
  return !tint || calm || cue.cue !== 'impact' || !cue.last ? null : tint;
}
export function tintAt(tint, age) {
  if (!tint || age < 0 || age >= tint.seconds) return 0;
  const k = age/tint.seconds;
  return Math.min(.35,tint.alpha*Math.min(1,k*6)*(1-k)*(1-k)/((5/6)*(5/6)));
}
