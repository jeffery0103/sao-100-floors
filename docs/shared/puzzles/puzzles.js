// 共用解謎小遊戲：1A2B、燈陣、順序記憶、時機條、撬鎖。純 ES module，不依賴 three.js 或 DOM。
// 亂數 rng()（回傳 0~1）與時間 now()（毫秒）由呼叫端注入；失敗回傳 { ok:false, reason }，不丟錯。
// 存檔用 toJSON()／loadPuzzle()；跳過費用只回報給呼叫端，模組不扣款。

export const VERSION = 1;
const fail = (reason) => ({ ok: false, reason });
const int = (rng, n) => Math.floor(rng() * n);

/** 失敗計數與提示／跳過政策。hintAfter、skipAfter 為失敗次數門檻，0 表示不開放。 */
function policy({ hintAfter = 0, skipAfter = 0, skipCost = null } = {}) {
  return { hintAfter, skipAfter, skipCost };
}

function base(type, opts, state, extra) {
  const p = policy(opts);
  const g = {
    type,
    state,
    /** 唯讀設定（不含 rng、now），畫面可直接讀取，不必呼叫 toJSON()。 */
    opts: Object.freeze({ ...opts, rng: undefined, now: undefined }),
    result() {
      return { done: state.status !== 'playing', status: state.status, fails: state.fails, skipped: state.status === 'skipped' };
    },
    canHint: () => p.hintAfter > 0 && state.fails >= p.hintAfter && state.status === 'playing',
    canSkip: () => p.skipAfter > 0 && state.fails >= p.skipAfter && state.status === 'playing',
    skip() {
      if (!g.canSkip()) return fail('skip_locked');
      state.status = 'skipped';
      return { ok: true, cost: p.skipCost };
    },
    toJSON: () => ({ v: VERSION, type, opts: { ...opts, rng: undefined, now: undefined }, state: JSON.parse(JSON.stringify(state)) }),
    load(data) {
      if (!data || data.v !== VERSION) return fail('bad_version');
      if (data.type !== type) return fail('bad_type');
      const st = data.state;
      if (!st || typeof st !== 'object' || Array.isArray(st)) return fail('bad_state');
      Object.assign(state, JSON.parse(JSON.stringify(data.state)));
      return { ok: true };
    },
    ...extra,
  };
  return g;
}

/** 1A2B（Bulls and Cows）。length 3~6，unique 預設 true，maxTries 0 表示不限。 */
export function createBullsCows(opts = {}) {
  const { length = 4, unique = true, maxTries = 10, rng = Math.random } = opts;
  if (!(length >= 3 && length <= 6)) return fail('bad_length');
  const digits = [];
  const pool = [...'0123456789'];
  while (digits.length < length) {
    if (unique) digits.push(pool.splice(int(rng, pool.length), 1)[0]);
    else digits.push(String(int(rng, 10)));
  }
  const state = { secret: digits.join(''), history: [], fails: 0, status: 'playing' };
  const score = (guess) => {
    let a = 0, b = 0;
    for (let i = 0; i < length; i += 1) {
      if (guess[i] === state.secret[i]) a += 1;
    }
    const cnt = {};
    for (const c of state.secret) cnt[c] = (cnt[c] || 0) + 1;
    let common = 0;
    for (const c of guess) if (cnt[c] > 0) { cnt[c] -= 1; common += 1; }
    b = common - a;
    return { a, b };
  };
  const g = base('bulls-cows', { length, unique, maxTries, hintAfter: opts.hintAfter, skipAfter: opts.skipAfter, skipCost: opts.skipCost }, state, {
    input(guess) {
      if (state.status !== 'playing') return fail('finished');
      guess = String(guess ?? '');
      if (guess.length !== length || !/^\d+$/.test(guess)) return fail('bad_guess');
      if (unique && new Set(guess).size !== length) return fail('repeat_digit');
      const r = score(guess);
      state.history.push({ guess, ...r });
      if (r.a === length) state.status = 'solved';
      else {
        state.fails += 1;
        if (maxTries > 0 && state.history.length >= maxTries) state.status = 'failed';
      }
      return { ok: true, ...r, solved: state.status === 'solved', left: maxTries > 0 ? maxTries - state.history.length : null };
    },
    /** 提示：公開一位正確數字與位置（依序，不重複公開）。 */
    hint() {
      if (!g.canHint()) return fail('hint_locked');
      state.hints = (state.hints || 0);
      if (state.hints >= length - 1) return fail('no_more_hints');
      const pos = state.hints;
      state.hints += 1;
      return { ok: true, pos, digit: state.secret[pos] };
    },
  });
  return g;
}

/** 燈陣（Lights Out）：按一格切換自己與上下左右。以隨機按壓生成，保證可解。 */
export function createLightsOut(opts = {}) {
  const { size = 4, presses = 0, maxMoves = 0, rng = Math.random } = opts;
  if (!(size >= 2 && size <= 8)) return fail('bad_size');
  const grid = new Array(size * size).fill(0);
  const toggle = (i) => {
    const x = i % size, y = Math.floor(i / size);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < size && ny < size) grid[ny * size + nx] ^= 1;
    }
  };
  const solution = new Array(size * size).fill(0);
  const n = presses || size + 2;
  for (let k = 0; k < n; k += 1) { const i = int(rng, size * size); toggle(i); solution[i] ^= 1; }
  if (grid.every((v) => !v)) { toggle(0); solution[0] ^= 1; }
  const state = { size, grid, solution, moves: 0, fails: 0, status: 'playing' };
  const g = base('lights-out', { size, presses: n, maxMoves, hintAfter: opts.hintAfter, skipAfter: opts.skipAfter, skipCost: opts.skipCost }, state, {
    input(x, y) {
      if (state.status !== 'playing') return fail('finished');
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= size || y >= size) return fail('bad_cell');
      const i = y * size + x;
      // toggle 作用在 state.grid（load 後陣列會被替換）
      const gr = state.grid;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < size && ny < size) gr[ny * size + nx] ^= 1;
      }
      state.solution[i] ^= 1;
      state.moves += 1;
      const solved = gr.every((v) => !v);
      if (solved) state.status = 'solved';
      else if (maxMoves > 0 && state.moves >= maxMoves) { state.fails += 1; state.status = 'failed'; }
      return { ok: true, solved };
    },
    /** 失敗後重來：回到原盤面不可得時，改為重新計數步數。 */
    retry() {
      if (state.status !== 'failed') return fail('not_failed');
      state.moves = 0; state.status = 'playing';
      return { ok: true };
    },
    hint() {
      if (!g.canHint()) return fail('hint_locked');
      const i = Array.isArray(state.solution) ? state.solution.indexOf(1) : -1;
      if (i < 0) return fail('no_hint');
      return { ok: true, x: i % size, y: Math.floor(i / size) };
    },
    solved: () => state.grid.every((v) => !v),
  });
  return g;
}

/** 順序記憶：依序輸入 symbols 中的符號。錯一步算一次失敗，從頭再輸入。 */
export function createSequence(opts = {}) {
  const { length = 5, symbols = ['A', 'B', 'C', 'D'], maxFails = 3, rng = Math.random } = opts;
  if (!(length >= 1) || !Array.isArray(symbols) || symbols.length < 2) return fail('bad_options');
  const seq = Array.from({ length }, () => symbols[int(rng, symbols.length)]);
  const state = { seq, step: 0, fails: 0, status: 'playing' };
  const g = base('sequence', { length, symbols, maxFails, hintAfter: opts.hintAfter, skipAfter: opts.skipAfter, skipCost: opts.skipCost }, state, {
    show: () => [...state.seq],
    input(sym) {
      if (state.status !== 'playing') return fail('finished');
      if (!symbols.includes(sym)) return fail('bad_symbol');
      if (sym !== state.seq[state.step]) {
        state.fails += 1; state.step = 0;
        if (maxFails > 0 && state.fails >= maxFails) state.status = 'failed';
        return { ok: true, correct: false, step: 0, total: length };
      }
      state.step += 1;
      if (state.step === length) state.status = 'solved';
      return { ok: true, correct: true, step: state.step, total: length, solved: state.status === 'solved' };
    },
    hint() {
      if (!g.canHint()) return fail('hint_locked');
      return { ok: true, step: state.step, symbol: state.seq[state.step] };
    },
  });
  return g;
}

/** 品質分級，可直接給生活技能配方的 quality 使用。 */
export function qualityOf(distance, zone) {
  if (distance <= zone * 0.15) return 'perfect';
  if (distance <= zone * 0.5) return 'good';
  if (distance <= zone) return 'normal';
  return 'poor';
}

/** 時機條：指標在 0~1 間來回，speed 為每秒來回趟數（0→1→0 算一趟），zone 為目標半寬。 */
export function createTimingBar(opts = {}) {
  const { speed = 0.8, zone = 0.1, target = null, attempts = 1, rng = Math.random, now = () => Date.now() } = opts;
  if (!(speed > 0) || !(zone > 0 && zone < 0.5)) return fail('bad_options');
  const state = { target: target ?? zone + rng() * (1 - 2 * zone), startedAt: now(), tries: [], fails: 0, status: 'playing' };
  const pointer = (t = now()) => {
    const raw = (((t - state.startedAt) / 1000) * speed) % 1;
    const phase = ((raw % 1) + 1) % 1;
    return phase < 0.5 ? phase * 2 : 2 - phase * 2;
  };
  const g = base('timing-bar', { speed, zone, attempts, hintAfter: opts.hintAfter, skipAfter: opts.skipAfter, skipCost: opts.skipCost }, state, {
    pointer,
    /** 重新開始計時（例如面板打開時）。 */
    start() { state.startedAt = now(); return { ok: true }; },
    input() {
      if (state.status !== 'playing') return fail('finished');
      const pos = pointer();
      const distance = Math.abs(pos - state.target);
      const quality = qualityOf(distance, zone);
      const score = Math.max(0, Math.round(100 * (1 - distance / zone)));
      state.tries.push({ pos, quality, score });
      if (quality === 'poor') {
        state.fails += 1;
        if (state.tries.length >= attempts) state.status = 'failed';
      } else state.status = 'solved';
      return { ok: true, pos, distance, quality, score, solved: state.status === 'solved' };
    },
    /** 提示：顯示目標區（由畫面決定如何標示）。 */
    hint() {
      if (!g.canHint()) return fail('hint_locked');
      return { ok: true, from: state.target - zone, to: state.target + zone };
    },
    quality: () => { const ok = state.tries.find((t) => t.quality !== 'poor'); return ok ? ok.quality : 'poor'; },
  });
  return g;
}

/** 寶箱撬鎖等級表：段數、角度容差（±度）、每輪可按下的時間窗（秒）。 */
export const LOCK_TIERS = {
  1: { stages: 1, tolerance: 25, window: 1.2 },
  2: { stages: 2, tolerance: 16, window: 0.9 },
  3: { stages: 3, tolerance: 10, window: 0.6 },
  4: { stages: 4, tolerance: 6, window: 0.4 },
};
const angleDiff = (a, b) => ((a - b + 540) % 360) - 180;

/**
 * 撬鎖：轉盤角度對準刻槽，且節拍條（cycle 秒一輪）在時間窗內按下才算過一段。
 * 失敗只回報 wear:1（扣撬鎖工具 1 點由呼叫端處理），已過段數保留，永不鎖死。
 * unlockWithTool() 表示使用開鎖工具直接開啟；工具扣除同樣由呼叫端處理。
 */
export function createLockpick(opts = {}) {
  const { tier = 1, cycle = 3, rng = Math.random, now = () => Date.now() } = opts;
  const t = LOCK_TIERS[tier];
  if (!t || !(cycle > t.window)) return fail('bad_tier');
  const mk = () => ({ angle: Math.floor(rng() * 360), at: rng() * (cycle - t.window) });
  const state = { tier, slots: Array.from({ length: t.stages }, mk), stage: 0, startedAt: now(), tries: 0, fails: 0, status: 'playing', openedBy: null };
  const beat = (ms = now()) => (((ms - state.startedAt) / 1000) % cycle + cycle) % cycle;
  const g = base('lockpick', { tier, cycle }, state, {
    tier: t,
    beat,
    start() { state.startedAt = now(); return { ok: true }; },
    /** angle：0~360 度；timing：節拍條位置（秒，0~cycle），省略時以 now() 計算。 */
    attempt(angle, timing) {
      if (state.status !== 'playing') return fail('finished');
      if (!Number.isFinite(angle)) return fail('bad_angle');
      if (timing !== undefined && !(Number.isFinite(timing) && timing >= 0 && timing <= cycle)) return fail('bad_timing');
      const tm = timing ?? beat();
      const slot = state.slots[state.stage];
      const off = angleDiff(angle, slot.angle);
      const okAngle = Math.abs(off) <= t.tolerance;
      const okTime = tm >= slot.at && tm <= slot.at + t.window;
      state.tries += 1;
      if (!(okAngle && okTime)) {
        state.fails += 1;
        const why = [];
        if (!okAngle) why.push(off < 0 ? 'left' : 'right');
        if (!okTime) why.push(tm < slot.at ? 'early' : 'late');
        return { ok: true, result: 'miss', wear: 1, why, stage: state.stage, stages: t.stages };
      }
      state.stage += 1;
      if (state.stage < t.stages) return { ok: true, result: 'pass', wear: 0, stage: state.stage, stages: t.stages };
      state.status = 'solved'; state.openedBy = 'pick';
      return { ok: true, result: 'open', wear: 0, stage: state.stage, stages: t.stages };
    },
    /** 使用開鎖工具直接開啟，與等級、剩餘段數無關。已開啟回 finished，呼叫端不應再扣工具。 */
    unlockWithTool() {
      if (state.status !== 'playing') return fail('finished');
      state.status = 'solved'; state.openedBy = 'tool';
      return { ok: true, result: 'open', wear: 0, tool: 1 };
    },
    /** 提示：目前段刻槽角度與時間窗。 */
    hint() {
      if (!g.canHint()) return fail('hint_locked');
      const s = state.slots[state.stage];
      return { ok: true, angle: s.angle, from: s.at, to: s.at + t.window };
    },
  });
  return g;
}

const MAKERS = { 'bulls-cows': createBullsCows, 'lights-out': createLightsOut, sequence: createSequence, 'timing-bar': createTimingBar, lockpick: createLockpick };

/** 依類型建立：create('bulls-cows', opts)。 */
export function createPuzzle(type, opts = {}) {
  const make = MAKERS[type];
  return make ? make(opts) : fail('unknown_type');
}

/** 由 toJSON() 的資料還原；rng、now 需重新注入。 */
export function loadPuzzle(data, inject = {}) {
  if (!data || data.v !== VERSION) return fail('bad_version');
  const g = createPuzzle(data.type, { ...data.opts, ...inject });
  if (g.ok === false) return g;
  const r = g.load(data);
  return r.ok ? g : r;
}
