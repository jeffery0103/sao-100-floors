export const rules = {window:90, every:10, gain:.05, most:.25};

export function createCombo() {
  let count = 0, remaining = 0, best = 0;
  return {
    hit() {
      remaining = rules.window;
      best = Math.max(best, ++count);
      return 1 + Math.min(rules.most, Math.floor(count / rules.every) * rules.gain);
    },
    step() { if (remaining && !--remaining) count = 0; },
    reset() { count = remaining = 0; },
    get count() { return count; },
    get left() { return remaining / rules.window; },
    get best() { return best; }
  };
}
