// Which skills the player has learned, shared by both heroes and kept in the browser. Without a record, or with one that
// cannot be read, every skill is open. No DOM here.
import { slots } from './combat-data.js';
import { keys } from './store.js';

const key = keys.learned;

export function createLearned(storage) {
  let known = slots;
  try {
    const data = JSON.parse(storage().getItem(key));
    if (data?.version === 1 && data.learned.every(s => slots.includes(s))) known = data.learned;
  } catch {}
  return {
    has:slot => known.includes(slot),
    set(list) {
      known = list;
      try { storage().setItem(key,JSON.stringify({version:1,learned:known})); } catch {}
    }
  };
}
