// Which skill each hero carries in each slot, kept in the browser. A record that cannot be read, or a skill nobody
// knows, falls back to the one the hero starts with. No DOM here.
// So does a skill that went to another hero: Asuna's Mother's Rosario is Yuuki's now, and an Asuna who carried it
// carries Star Splash again, with it gone from her reserve (test_floor_024_yuuki_skills.mjs).
import { heroes, slots } from './combat-data.js';
import { keys } from './store.js';

const key = keys.loadout;

export function createLoadout(storage) {
  const fits = (hero, slot, id) => heroes[hero].skills.find(s => s.id === id && s.slot === slot);
  let saved = {};
  try {
    const data = JSON.parse(storage().getItem(key));
    if (data?.version === 1) saved = data;
  } catch {}
  // The reserve: skills carried in the extra slots, in the order they were put there.
  // Built on first use: a hero may join the tables after the loadout (Yuuki is enlisted when the party is built).
  const stash = {}, kits = {};
  const reserved = hero => stash[hero] ??= (Array.isArray(saved.reserve?.[hero]) ? saved.reserve[hero] : [])
    .filter((id, i, all) => heroes[hero].skills.some(s => s.id === id) && all.indexOf(id) === i);
  const kitOf = hero => kits[hero] ??= slots.map((slot,i) => fits(hero,slot,saved[hero]?.[slot]) ?? heroes[hero].skills[i]);
  function save() {
    for (const hero of Object.keys(heroes)) { kitOf(hero); reserved(hero); }
    const record = Object.fromEntries(Object.entries(kits).map(([id,kit]) => [id,Object.fromEntries(kit.map(s => [s.slot,s.id]))]));
    try { storage().setItem(key,JSON.stringify({version:1,...record,reserve:stash})); } catch {}
  }
  return {
    kit:kitOf,
    // The skills in reserve that `room` slots can hold.
    reserve:(hero, room = Infinity) => reserved(hero).slice(0,room).map(id => heroes[hero].skills.find(s => s.id === id)),
    // Puts a skill in reserve or takes it out again. A worn skill and a full reserve are refused. Returns true when something changed.
    keep(hero, id, room) {
      const skill = heroes[hero].skills.find(s => s.id === id);
      if (!skill) return false;
      reserved(hero);
      if (stash[hero].includes(id)) stash[hero] = stash[hero].filter(s => s !== id);
      else if (kitOf(hero).includes(skill) || stash[hero].slice(0,room).length >= room) return false;
      else stash[hero] = [...stash[hero].slice(0,room),id];
      save();
      return true;
    },
    // Returns the skill that is now in its slot, or nothing when this hero does not have it.
    equip(hero, id) {
      const skill = heroes[hero].skills.find(s => s.id === id), i = slots.indexOf(skill?.slot);
      if (!skill || kitOf(hero)[i] === skill) return null;
      reserved(hero);
      kits[hero] = kits[hero].with(i,skill);
      stash[hero] = stash[hero].filter(s => s !== id);
      save();
      return skill;
    }
  };
}
