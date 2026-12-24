/**
 * How the places of Floor 31 hang together. The list itself is `links` in blockout.json; these functions only read it.
 * A link joins two map markers and works both ways. kind: walk (open air), door (a room behind a fade), tunnel.
 * `lock` holds only on the way from -> to, so nobody is ever shut in: { anyOf: [{ karmaMax } | { flag }], hint_zh, hint_en }.
 * `built: false` marks a passage that has no model yet; `room` names the room of a tunnel (interiors.js).
 * No DOM and no three.js here: the page, the tests and a later walking player share this file.
 */

/** Every way out of a place: [{ link, to }]. */
export function linksFrom(links, id) {
  return links.flatMap((link) => (link.from === id ? [{ link, to: link.to }] : link.to === id ? [{ link, to: link.from }] : []));
}

/** The door that leads into a place, or null. */
export const doorInto = (links, id) => links.find((link) => link.to === id && link.kind === 'door') ?? null;

/** state: { visitor, karma, flags: Set }. A visitor is only looking at the scene, so locks do not hold. Returns open, locked or planned. */
export function linkStatus(link, to, { visitor = false, karma = 0, flags = new Set() } = {}) {
  if (link.built === false) return 'planned';
  if (!link.lock || visitor || to !== link.to) return 'open';
  return link.lock.anyOf.some((c) => ('flag' in c ? flags.has(c.flag) : karma <= c.karmaMax)) ? 'open' : 'locked';
}

/** Ids of all places that can be reached from `start` in this state. */
export function reachable(links, start, state) {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    for (const { link, to } of linksFrom(links, queue.pop())) {
      if (seen.has(to) || linkStatus(link, to, state) !== 'open') continue;
      seen.add(to); queue.push(to);
    }
  }
  return seen;
}

/**
 * The iron storeroom under the slum is no place on the map, so its rule is here (quest-f031-sq-ironworks.md): the old grate is for those who
 * have won Zhou Yi over; from the market side its door is open. The way on into the market keeps the market's own lock, so the
 * storeroom never lets anybody round it. `from`: the room one comes from, or undefined outdoors.
 */
export const STORE_GRATE = { flag: 'flag_f031_sq_rival_mentored',
  hint_zh: '格柵從底下扣著。也許有替黑市跑過腿的人知道怎麼開。', hint_en: 'The grate is hooked from below. Somebody who ran errands for the black market may know the trick.' };
export const storeOpen = ({ visitor = false, flags = new Set() } = {}, from) => visitor || from === 'black-market' || flags.has(STORE_GRATE.flag);

/** Story flags the arena trial has earned (README of the floor, act 1). */
export const trialFlags = (outcome) => new Set(outcome ? [`flag_f031_trial_${outcome}_win`] : []);
