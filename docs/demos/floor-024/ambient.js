// The beds of each zone (sfx/amb-*.json): fade in over 3–4 s and out over 4–6 s, at 70% in rain. A description is a few seconds long and is
// laid end to end for as long as its zone holds. No DOM and no Three.js here.
export const beds = {
  'amb-lake-wave':{zones:['dawn-harbor','duel-island','mist-isles',null]},
  'amb-harbor-rope':{zones:['dawn-harbor','pontoon-market']},
  'amb-reeds':{zones:['reed-shore']},
  'amb-sunken-drips':{zones:['sunken-town']},
  'amb-sluice-flow':{zones:['old-sluice','bellback-arena']},
  'amb-plaza-crowd':{zones:['panareze'],hours:[6,22]},
  'amb-distant-bell':{zones:['dawn-harbor','duel-island','mist-isles']}
};
const fadeIn = 3.5, fadeOut = 5, wet = .7, overlap = 1; // seconds, and the share kept in rain

// Which beds are wanted: zone id (null outside every place) and hour.
export function wanted(zone, hours) {
  return Object.entries(beds).filter(([,{zones,hours: span}]) => zones.includes(zone) && (!span || hours >= span[0] && hours < span[1])).map(([id]) => id);
}

// `voice(context, spec, when, destination, buffer)` plays one description (sfx.js). `noise()` is its shared buffer.
export function createAmbient({line, specs, voice, noise}) {
  const live = new Map();
  let rain = false;
  function level(id) { const spec = specs[id]; return spec.recommendedGain*(rain ? wet : 1)/spec.gain; }
  return {
    get playing() { return [...live].filter(([,b]) => b.target > 0).map(([id]) => id); },
    // Call it every frame.
    update({zone,hours,weather}) {
      const context = line();
      if (!context) return;
      rain = weather === 'light_rain';
      const want = new Set(wanted(zone,hours).filter(id => specs[id])), t = context.currentTime;
      for (const id of want) {
        if (!live.has(id)) {
          const bus = context.createGain();
          bus.gain.value = 0;
          bus.connect(context.destination);
          live.set(id,{bus,next:t,target:0,since:t});
        }
      }
      for (const [id,bed] of live) {
        const on = want.has(id), target = on ? level(id) : 0;
        if (on) bed.since = t;
        if (target !== bed.target) {
          bed.target = target;
          bed.bus.gain.setTargetAtTime(target,t,(on ? fadeIn : fadeOut)/3);
        }
        if (on && t >= bed.next-.3) {
          voice(context,specs[id],Math.max(t,bed.next),bed.bus,noise());
          bed.next = Math.max(t,bed.next)+specs[id].duration-overlap;
        }
        // A bed that has faded out is let go, and starts afresh when its zone returns.
        if (!on && t > bed.since+fadeOut*2) { bed.bus.disconnect(); live.delete(id); }
      }
    }
  };
}
