// A pack goes round the player from both sides. `mates` are the others of its kind that are in the fight, in the order of the crowd.
// The hand of a wolf is kept opposite to the first mate before it that goes round the same way, so two wolves pincer and never follow each other.
export function flankHand(hand, mates) {
  const same = mates.some(mate => mate.hand === hand);
  return same && mates.length ? -hand : hand;
}
// Whether a pack pincers: at least one mate on each hand (with a lone wolf it is trivially true).
export const pincers = foes => foes.length < 2 || (foes.some(f => f.hand > 0) && foes.some(f => f.hand < 0));
