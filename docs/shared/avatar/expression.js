// Face expressions on morph targets: blink, a short hurt for a hit, a smile for good news. No Three.js: works on any mesh with
// morphTargetDictionary / morphTargetInfluences. The shared hero models carry Blink and Smile (docs/shared/avatar/catalog.json);
// Hurt is used when the model has it. Other names can be passed in `names`.
export const EXPRESSION_NAMES = {blink:'Blink', hurt:'Hurt', smile:'Smile'};
export const EXPRESSION_TIMING = {hurt:.4, smile:1.6, rise:.08, blink:.16, gap:[2,5]};

// `time` passed to weights() is any clock in seconds (the floor's frame time); a request waits for the next weights() call to
// start, so it lines up with the frame it shows in. `rng` drives the blink interval.
export function createExpression({timing = {}, rng = Math.random} = {}) {
  const t = {...EXPRESSION_TIMING,...timing};
  let hurtAt = null, smileAt = null, smileLong = t.smile, blinkAt = null;
  const wave = (time, start, length) => {
    if (start === null) return 0;
    const d = time-start;
    if (d < 0 || d > length) return 0;
    return Math.min(1,d/t.rise,(length-d)/(length*.4));
  };
  const nextBlink = time => time+t.gap[0]+(t.gap[1]-t.gap[0])*rng();
  return {
    hurt() { hurtAt = -1; },
    smile(seconds = t.smile) { smileAt = -1; smileLong = seconds; },
    // Weights at `time`: a hit shows over a smile, and a blink gives way to both (in paintExpression).
    weights(time) {
      if (hurtAt === -1) hurtAt = time;
      if (smileAt === -1) smileAt = time;
      if (blinkAt === null) blinkAt = nextBlink(time);
      if (time > blinkAt+t.blink) blinkAt = nextBlink(time);
      const k = Math.min(1,Math.max(0,(time-blinkAt)/t.blink));
      const hurt = wave(time,hurtAt,t.hurt), smile = wave(time,smileAt,smileLong)*(1-hurt);
      return {blink:Math.sin(Math.PI*k),hurt,smile};
    },
    get pending() { return hurtAt === -1 || smileAt === -1; }
  };
}

// Writes the weights into one face mesh or a list of them. Shapes the model lacks are skipped.
export function paintExpression(faces, {blink = 0, hurt = 0, smile = 0} = {}, names = EXPRESSION_NAMES) {
  const n = {...EXPRESSION_NAMES,...names};
  for (const face of [faces].flat()) {
    const dict = face?.morphTargetDictionary, open = face?.morphTargetInfluences;
    if (!dict || !open) continue;
    if (dict[n.hurt] !== undefined) open[dict[n.hurt]] = hurt;
    if (dict[n.smile] !== undefined) open[dict[n.smile]] = smile;
    if (dict[n.blink] !== undefined) open[dict[n.blink]] = blink*(1-Math.max(hurt,smile));
  }
}

// The meshes under `root` that carry at least one of the named shapes.
export function findFaces(root, names = EXPRESSION_NAMES) {
  const wanted = Object.values({...EXPRESSION_NAMES,...names}), found = [];
  root.traverse(o => { if (o.morphTargetDictionary && wanted.some(k => o.morphTargetDictionary[k] !== undefined)) found.push(o); });
  return found;
}
