// The signature light of the sword skills, from the approved sheets (fx-skills/*.png): when each piece starts, in steps of 1/60 s
// counted from the cast, keyed by skill id. No Three.js here, so node can test it; skill-fx.js draws what this plans.
// Every skill: the blade glows from the cast to its first blow (startup), then release at the start of each hit window,
// impact at its middle (where the hit marks of strike-fx.js also fall) and linger when the last window closes.

// Colours: light, white core, deep edge, and the second light (gold for Asuna).
export const palettes = {
  kirito:{light:'#5ab8ff',core:'#ffffff',deep:'#2a3a8f',second:'#9fd6ff'},
  asuna:{light:'#ff9fc0',core:'#ffffff',deep:'#d0407a',second:'#ffe7a0'}
};

// Per skill: the palette, the parts it is made of and a full-screen tint, if any.
// tint: at which blow ('last' only), colour, strongest alpha, seconds, speed lines. Reduced motion has no tint at all.
export const signatures = {
  sonic_leap:{hero:'kirito',dash:'chevron',release:'crescent',impact:'shock',linger:.4},
  vertical_arc:{hero:'kirito',release:'crescent',impact:'slit',beam:1,linger:.45},
  horizontal_square:{hero:'kirito',release:'square',impact:'corner',linger:.5},
  howling_octave:{hero:'kirito',release:'blade',impact:'octave',linger:.6,
    tint:{color:'#1a2a8f',alpha:.42,seconds:.2,lines:true}},
  shooting_star:{hero:'asuna',dash:'comet',release:'comet',impact:'burst',linger:.45},
  linear:{hero:'asuna',release:'needle',impact:'rings',linger:.3,
    // Not a white screen: a short, half-clear flash with the three rings.
    tint:{color:'#fff4f8',alpha:.42,seconds:.06,lines:false}},
  star_splash:{hero:'asuna',release:'thrust',impact:'constellation',linger:.6,
    tint:{color:'#ffd98a',alpha:.24,seconds:.16,lines:false}}
};

// How much of each a quality level draws: sparkles thrown out at the end, sparkles along a dash.
export const budgets = {laptop:{scatter:26,trail:1},desktop:{scatter:26,trail:1},phone:{scatter:10,trail:2},low:{scatter:6,trail:3}};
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
  // The glow builds up over the whole windup, at least from the cast.
  for (let at = 0; at < first; at++) cues.push({at,cue:'glow',i:0,n,charge:(at+1)/first});
  if (sig.dash) for (let at = raw.windup; at < first+3; at++) cues.push({at,cue:'dash',i:0,n,start:at === raw.windup});
  windows.forEach(([start,end],i) => {
    cues.push({at:start,cue:'release',i,n});
    cues.push({at:Math.floor((start+end)/2),cue:'impact',i,n,last:i === n-1});
  });
  cues.push({at:windows[n-1][1],cue:'linger',i:n-1,n});
  cues.sort((a,b) => a.at-b.at);
  plans.set(raw,cues);
  return cues;
}

// Calls see(cue) for every cue at this step. Returns how many there were.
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

// The tint a cue starts: only on the last impact, never with reduced motion.
export function tintFor(id, cue, calm) {
  const tint = signatures[id]?.tint;
  if (!tint || calm || cue.cue !== 'impact' || !cue.last) return null;
  return tint;
}

// Strength of a tint `age` seconds after it began: a quick rise, then gone by tint.seconds.
export function tintAt(tint, age) {
  if (!tint || age < 0 || age >= tint.seconds) return 0;
  const k = age/tint.seconds;
  return tint.alpha*Math.min(1,k*6)*(1-k)*(1-k)/((1-1/6)*(1-1/6));
}
