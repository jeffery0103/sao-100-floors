// The hero's side of a fight, from the recorded takes of combat-sfx.js: swings and thrusts by hero, blows by what they land
// on, critical rings, parries, guards, being struck, a swing into air, and the cut-in and last blow of a burst.
import { material, play } from './combat-sfx.js';

const girls = {asuna:1.04,yuuki:1.06};

export function createStrikeSound(line) {
  const sound = (id, options) => { const ctx = line(); return ctx ? play(ctx,id,options) : null; };
  return {
    swing(look, heavy, thrust) { sound(thrust ? 'thrust' : 'swing-'+(look in girls ? look : 'kirito')+(heavy ? '-heavy' : '')); },
    // A blade lands on `kind` (a foe's kind, or nothing for a training dummy). The guardian sounds by itself.
    hit(heavy, kind, crit) {
      const of = material(kind);
      if (!of) return;
      sound('hit-'+of+(heavy ? '-heavy' : ''));
      if (crit) sound('crit');
    },
    parry() { sound('parry'); },
    block() { sound('block'); },
    hurt() { sound('hurt'); },
    whiff() { sound('whiff'); },
    // A sword skill that takes its time before the first blow.
    charge(look) { sound('skill-charge',{rate:girls[look] ?? 1}); },
    // The cut-in before a burst, and its last blow.
    shout(look) { sound('burst-cut',{rate:girls[look] ?? 1}); },
    boom() { sound('burst-finish'); }
  };
}
