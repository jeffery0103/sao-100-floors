// The skills of this floor in one piece: what is learned, what each hero carries, the rules of a fight and the book.
import { createBook, refusal } from './skill-book.js';
import { createLearned } from './learned.js';
import { createLoadout } from './loadout.js';
import { createMastery } from './mastery.js';
import { createSkills } from './skills.js';

export function createSkillSystem({heroes, store}) {
  const learned = createLearned(() => store), loadout = createLoadout(() => store), mastery = createMastery({heroes,store:() => store}), all = {};
  // One set of rules for each hero, which goes on cooling down while the other one plays.
  const rules = hero => all[hero] ??= createSkills(heroes[hero],learned,loadout.kit(hero));
  return {
    rules,
    mastery,
    // since() gives the steps after the last blow, room() the reserve slots the level has.
    book:(since, room) => createBook({heroes,loadout,mastery,room,blocked:() => refusal(since()),equip:(skill,hero) => rules(hero).equip(skill)})
  };
}
