// Story switches of this floor, by the names of floors/floor-024/main-story.md. No DOM and no Three.js here.
// A switch is on when it was written to the store, when the URL lists it (?flag=a,b), or in review mode, where all are on.
import { keys } from './store.js';

export const flags = {channelOpen:'flag_f024_channel_open',bellbackDefeated:'flag_f024_bellback_defeated',sluiceRulerDone:'flag_f024_sluice_ruler_done'};
const known = Object.values(flags);

export function readFlags(store, {review = false, listed = ''} = {}) {
  const on = new Set(String(listed ?? '').split(',').filter(name => known.includes(name)));
  if (review) known.forEach(name => on.add(name));
  try {
    const data = JSON.parse(store?.getItem(keys.flags) ?? 'null');
    if (data?.version === 1 && Array.isArray(data.flags)) data.flags.filter(name => known.includes(name)).forEach(name => on.add(name));
  } catch { /* An unreadable record counts as no switches. */ }
  return on;
}

// For the quest that flips a switch. Returns false when the record could not be kept.
export function setFlag(store, name) {
  if (!known.includes(name)) return false;
  try {
    const data = JSON.parse(store.getItem(keys.flags) ?? 'null');
    if (data !== null && (data?.version !== 1 || !Array.isArray(data.flags))) return false;
    store.setItem(keys.flags,JSON.stringify({version:1,flags:[...new Set([...(data?.flags ?? []),name])]}));
    return true;
  } catch { return false; }
}
