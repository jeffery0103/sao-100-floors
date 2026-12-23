// 舊水閘控制台的 1A2B 密碼鎖（四位不重複數字，十次機會，五次後可提示，八次後可跳過）。
// 進度存在 floor-024:lock。目前沒有接進主線：文件的控制台是「導板→攔木柵」，沒有密碼，故由主線負責人決定接在哪一步。
import { createBullsCows, loadPuzzle } from '../../shared/puzzles/puzzles.js';

const rules = {length:4,unique:true,maxTries:10,hintAfter:5,skipAfter:8};

// The side quest of the ruler (quests/sluice-lock.md) uses it too, with `key`, a fixed `secret` and `rules` without a limit of tries, hints or skips.
export function createSluiceLock({store, rng = Math.random, key = 'floor-024:lock', secret = null, rules: own = rules} = {}) {
  let game = null;
  try {
    const saved = JSON.parse(store?.getItem?.(key) ?? 'null');
    if (saved) {
      const loaded = loadPuzzle(saved,{rng});
      if (loaded?.type === 'bulls-cows') game = loaded;
    }
  } catch { /* a damaged record starts a new lock */ }
  const fresh = () => { const g = createBullsCows({...own,rng}); if (secret) g.state.secret = secret; return g; };
  game ??= fresh();
  const keep = () => store?.setItem?.(key,JSON.stringify(game.toJSON()));
  return {
    get game() { return game; },
    guess(text) { const r = game.input(text); keep(); return r; },
    hint() { const r = game.hint(); keep(); return r; },
    skip() { const r = game.skip(); keep(); return r; },
    // A finished lock that was not solved can be reset by whoever calls this (a new day, the lever).
    reset() { game = fresh(); keep(); return this; },
    get open() { return game.result().status === 'solved' || game.result().status === 'skipped'; }
  };
}
