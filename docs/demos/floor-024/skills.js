// The rules around the four skills a hero carries: cooldowns, energy, the press that waits and the guard. No Three.js here.
import { skillRules, slots } from './combat-data.js';

const {cooldown,wait,energy:charge,arc} = skillRules, guarding = slots.indexOf('guard'), burst = slots.indexOf('burst');

export function createSkills(hero, learned, kit = hero.skills.slice(0,slots.length)) {
  const cooling = slots.map(() => 0);
  let loan = null, energy = 0, asked = null, wanted = false, guard = null;
  const filled = i => i !== burst || energy >= charge.full;
  function lower() {
    guard = null;
    cooling[guarding] = cooldown[guarding];
  }
  return {
    get energy() { return energy; },
    get guard() { return guard; },
    get kit() { return kit; },
    // Another skill in its slot, which starts by cooling down. The energy stays.
    equip(skill) {
      if (loan) { kit = kit.with(slots.indexOf(loan.skill.slot),loan.worn); loan = null; }
      const i = slots.indexOf(skill.slot);
      kit = kit.with(i,skill);
      cooling[i] = cooldown[i];
      asked = null;
    },
    // A skill on loan for a trial (null gives it back): it stands in its slot without being worn.
    lend(skill) {
      if (loan) { kit = kit.with(slots.indexOf(loan.skill.slot),loan.worn); loan = null; }
      if (!skill) return;
      const i = slots.indexOf(skill.slot);
      loan = {skill,worn:kit[i]};
      kit = kit.with(i,skill);
      cooling[i] = 0;
      asked = null;
    },
    get loan() { return loan?.skill ?? null; },
    // Takes the press of a skill, which then waits a moment for its turn. Only the newest one waits.
    // Returns what to tell the player when it cannot come.
    ask(i) {
      if (!learned.has(slots[i])) return '還沒學會'+kit[i].name;
      if (!filled(i)) return '能量還沒集滿';
      if (cooling[i] > wait) return kit[i].name+'還在冷卻';
      if (i === guarding) wanted = true;
      else asked = {i,left:wait};
      return '';
    },
    // The skill whose turn it is, which counts as used from now on.
    take() {
      if (!asked || cooling[asked.i] || !filled(asked.i)) return null;
      const {i} = asked;
      asked = null;
      cooling[i] = cooldown[i];
      if (i === burst) energy = 0;
      return kit[i];
    },
    forget() { asked = null; },
    // The guard goes up when it was asked for, and stays at least as long as it can parry.
    raise() {
      if (!wanted || guard || cooling[guarding]) return false;
      guard = {age:0};
      return true;
    },
    release() { wanted = false; },
    lower() { if (guard) lower(); },
    // What a blow from this many degrees off the front meets.
    meet(angle) {
      if (!guard || Math.abs(angle) > arc) return {kind:'hit',factor:1};
      const {parry,factor} = kit[guarding];
      return guard.age < parry ? {kind:'parry',factor:0} : {kind:'guard',factor};
    },
    gain(amount) { energy = Math.min(charge.full,energy+amount); },
    // One step of 1/60 s. Returns true when the guard has just come down.
    step() {
      cooling.forEach((left,i) => { if (left) cooling[i]--; });
      if (asked && --asked.left < 0) asked = null;
      if (!guard || ++guard.age < kit[guarding].parry || wanted) return false;
      lower();
      return true;
    },
    view:() => slots.map((slot,i) => ({slot,name:kit[i].name,locked:!learned.has(slot),left:cooldown[i] ? cooling[i]/cooldown[i] : 0,
      seconds:Math.ceil(cooling[i]/60),...(i === burst ? {full:energy/charge.full} : {})}))
  };
}
