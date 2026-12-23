// The cut-in before a burst and the full-screen light while it plays. Counts steps of 1/60 s only: no DOM and no Three.js here.
// A burst first freezes the fight (foes and dummies wait), the camera comes close to the hero's face and the name is called;
// then the camera snaps back and the skill plays, with a flash on every blow and a larger one on the last.
import { notes } from './skill-notes.js';
import { has as signedHere } from './skill-fx-data.js';
import { has as signedYuuki } from './yuuki-fx-data.js';

const has = id => signedHere(id) || signedYuuki(id);

// Steps of the cut-in (with reduced motion a short one), how much longer the hit-stop of a burst blow is,
// and how long a flash lasts after a blow and after the last one.
export const cinema = {length:72,calm:30,stop:1.6,flash:10,final:30};
// The skills with a signature light (skill-fx-data.js) draw their own climax, so their last flash is short and faint
// enough to leave the star, the octave ring and Yuuki's cross of beads in sight: 6 steps (100 ms) at .35 at most. Other bursts keep the big one.
export const softFinal = {length:6,peak:.35};
// How strong a flash is at its start: the last of a burst, a signed burst's last, any other blow.
const peakOf = (last, soft) => last ? soft ? softFinal.peak : 1 : .45;

export function createCinema({calm = false} = {}) {
  let cut = null, play = null, flash = null;
  return {
    get cutting() { return Boolean(cut); },
    // A burst begins: its cut-in starts. color is the CSS colour of its light.
    start(skill, color) {
      cut = {skill,color,age:0,length:calm ? cinema.calm : cinema.length};
      play = null;
      flash = null;
    },
    // One step. Returns the skill once its cut-in is over, to be cast now.
    step() {
      if (flash && ++flash.age >= flash.length) flash = null;
      if (!cut) return null;
      if (++cut.age < cut.length) return null;
      const {skill,color} = cut;
      cut = null;
      play = {skill,color};
      return skill;
    },
    // A blow of the burst landed; the last one gives the big flash.
    hit(last) {
      if (!play) return;
      const soft = last && has(play.skill.id);
      flash = {age:0,length:last ? soft ? softFinal.length : cinema.final : cinema.flash,last,peak:peakOf(last,soft),color:play.color};
      if (last) play = null;
    },
    // The burst is over (or broken off).
    end() { play = null; },
    stop:value => calm ? value : Math.round(value*cinema.stop),
    clear() { cut = play = flash = null; },
    // What the overlay shows. share runs 0 to 1 over the cut-in; flash runs 1 to 0 and peak is its full strength.
    view() {
      if (cut) {
        const [reading] = notes[cut.skill.id] ?? [];
        return {phase:'cut',name:cut.skill.name,reading:reading && reading !== '—' ? reading : '',color:cut.color,share:cut.age/cut.length,calm};
      }
      if (play || flash) return {phase:'burst',color:(flash ?? play).color,flash:flash && !calm ? 1-flash.age/flash.length : 0,peak:flash?.peak ?? 0,last:Boolean(flash?.last),calm};
      return null;
    }
  };
}
