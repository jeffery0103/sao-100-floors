// Which monsters are out at which hour (floors/floor-024/ecology.md, "早中晚出現的怪物"). No DOM and no Three.js here.
// The hour is the one of the game clock: morning 05–10, noon 10–17, night 17–05. Every ground holds six at most (limits.alive).
import { limits, revival } from './foe-data.js';

export const periodAt = hours => hours >= 5 && hours < 10 ? 'morning' : hours >= 10 && hours < 17 ? 'noon' : 'night';

// How many of each kind, from the places of the ground that are kept for it (wild-places.js). The gate guard never sleeps.
export const rosters = {
  'reed-shore':{morning:{crab:3,wolf:2},noon:{crab:3},night:{wolf:3,moth:2}},
  'sunken-town':{morning:{snail:3,goblin:2,guard:1},noon:{goblin:3,perch:2,guard:1},night:{slime:3,perch:1,snail:1,guard:1}},
  'mist-isles':{morning:{heron:3},noon:{heron:2},night:{slime:2}}
};
// The rare fish: one roll a day at the start of noon, in the reed shallows, gone for the day once beaten or fled.
export const rare = {kind:'goldperch',ground:'reed-shore',chance:.3};
// Sunning herons (noon) do not go for the player.
export const sunning = {'mist-isles':{noon:['heron']}};

// The places of a roster: the first of each kind in the order of `pool`, no more than a ground may hold.
export function pick(pool, counts, ground, period) {
  const used = {}, sun = sunning[ground]?.[period] ?? [];
  return Object.entries(counts).flatMap(([kind,count]) => pool.filter(p => p.kind === kind).slice(0,count))
    .slice(0,limits.alive).map(place => sun.includes(place.kind) ? {...place,passive:true} : place)
    .filter(place => (used[place.kind] = (used[place.kind] ?? 0)+1) > 0);
}

export const key = 'floor-024:combat';
const dayOf = date => `${date.getFullYear()}-${date.getMonth()+1}-${date.getDate()}`;

// `store` is the save (getItem/setItem). The day's roll sits in the combat record next to the fights, which keeps whatever else it holds.
export function createEcology({store = null, random = Math.random, date = () => new Date()} = {}) {
  let local = null;
  const read = () => {
    try { const data = JSON.parse(store?.getItem(key) ?? 'null'); if (data?.version === 1 || data === null) return data?.rare ?? null; } catch {}
    return local;
  };
  function write(rare) {
    local = rare;
    try {
      const data = JSON.parse(store?.getItem(key) ?? 'null') ?? {};
      if (data.version !== undefined && data.version !== 1) return;
      store?.setItem(key,JSON.stringify({...data,version:1,rare}));
    } catch {}
  }
  // Is the rare fish in the shallows now? Rolls once on the first look of each noon.
  function fish(hours) {
    if (periodAt(hours) !== 'noon') return false;
    const day = dayOf(date());
    let state = read();
    if (state?.day !== day) { state = {day,here:random() < rare.chance,spent:false}; write(state); }
    return state.here && !state.spent;
  }
  return {
    fish,
    // Beaten or fled: it does not come back today.
    spend() {
      const state = read();
      if (state && !state.spent) write({...state,spent:true});
    },
    // The places for this hour, from the pool of a ground, and the name of the period.
    places(pack, hours) {
      const period = periodAt(hours), counts = {...rosters[pack.id]?.[period]};
      if (pack.id === rare.ground && fish(hours)) counts[rare.kind] = 1;
      return {period,list:pack.pool ? pick(pack.pool,counts,pack.id,period) : pack.places};
    },
    away:revival.away
  };
}
