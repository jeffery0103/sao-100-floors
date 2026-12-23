// 生活技能小遊戲共用核心：亂數、品質分級、事件、難度與無障礙選項。
// 純 ES module，不依賴 DOM 或 three.js。時間一律以 step(dt秒) 推進，測試可完全重現。

export const MINIGAMES_VERSION = 1;
export const GRADES = ['poor', 'normal', 'good', 'perfect'];

/** 可重現亂數（mulberry32）。回傳 0 ≤ x < 1。 */
export function seededRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/** 0–1 分數轉品質。與 S18 時機條、S17 配方品質同一組字串。 */
export function gradeOf(score) {
  if (score >= 0.9) return 'perfect';
  if (score >= 0.7) return 'good';
  if (score >= 0.4) return 'normal';
  return 'poor';
}

/** 依權重抽一筆。items: [{weight}]；全為 0 時回傳 null。 */
export function pickWeighted(items, rng, weightOf = (x) => x.weight ?? 1) {
  const total = items.reduce((s, x) => s + Math.max(0, weightOf(x)), 0);
  if (!(total > 0)) return null;
  let r = rng() * total;
  for (const x of items) { r -= Math.max(0, weightOf(x)); if (r < 0) return x; }
  return items[items.length - 1];
}

/**
 * 難度：easy / normal / hard 或 0–1 數字。assist 再放寬一級。
 * 回傳 {level, widen}：widen 乘在判定窗與容差上，>1 代表更寬鬆。
 */
export function difficultyOf({ difficulty = 'normal', assist = false } = {}) {
  const named = { easy: 0.25, normal: 0.5, hard: 0.8 };
  let level = typeof difficulty === 'number' ? clamp(difficulty) : (named[difficulty] ?? 0.5);
  if (assist) level = Math.max(0, level - 0.3);
  return { level, widen: lerp(1.6, 0.7, level) };
}

/**
 * 所有小遊戲共用的外殼：事件、階段、結束、自動完成。
 * 子模組呼叫 base.emit / base.setPhase / base.finish。
 */
export function createBase(type, opts = {}) {
  const listeners = {};
  const diff = difficultyOf(opts);
  const base = {
    type,
    rng: typeof opts.rng === 'function' ? opts.rng : seededRng(opts.seed ?? 1),
    diff,
    phase: 'ready',
    time: 0,
    done: false,
    outcome: null,
    log: [],
    on(evt, fn) { (listeners[evt] ||= []).push(fn); return () => { listeners[evt] = listeners[evt].filter((f) => f !== fn); }; },
    emit(evt, data = {}) {
      const e = { type: evt, game: type, phase: base.phase, t: +base.time.toFixed(3), ...data };
      base.log.push(e);
      for (const f of listeners[evt] || []) f(e);
      for (const f of listeners['*'] || []) f(e);
      return e;
    },
    setPhase(p, data) { if (base.phase === p) return; const from = base.phase; base.phase = p; base.emit('phase', { from, to: p, ...data }); },
    finish(status, data = {}) {
      if (base.done) return base.outcome;
      base.done = true;
      const score = clamp(data.score ?? 0);
      base.outcome = { status, score: +score.toFixed(3), quality: status === 'success' || status === 'skipped' ? (data.quality || gradeOf(score)) : null, ...data };
      base.outcome.score = +score.toFixed(3);
      base.setPhase('done');
      base.emit(status === 'success' || status === 'skipped' ? 'success' : 'fail', { outcome: base.outcome });
      return base.outcome;
    },
  };
  return base;
}

/** 組出對外 API：子模組提供 snapshot、step、press、release、choose、auto。 */
export function expose(base, impl) {
  const guard = (fn) => (...a) => (base.done ? { ok: false, reason: 'finished' } : (fn ? fn(...a) : { ok: false, reason: 'unsupported' }));
  return {
    type: base.type,
    get phase() { return base.phase; },
    get done() { return base.done; },
    get state() { return { phase: base.phase, time: +base.time.toFixed(3), ...impl.snapshot() }; },
    on: base.on,
    events: () => base.log.slice(),
    step(dt) {
      if (base.done || !(dt > 0)) return this.state;
      const n = Math.ceil(dt / 0.05); // 大步拆成 50ms 小步，保證判定穩定
      for (let i = 0; i < n && !base.done; i += 1) { const d = dt / n; base.time += d; impl.step(d); }
      return this.state;
    },
    press: guard(impl.press),
    release: guard(impl.release),
    choose: guard(impl.choose),
    /** 無障礙或測試用：直接以指定品質完成，status 為 skipped。 */
    autoComplete(quality = 'normal') {
      if (base.done) return { ok: false, reason: 'finished' };
      const score = { poor: 0.3, normal: 0.55, good: 0.8, perfect: 0.95 }[quality] ?? 0.55;
      return { ok: true, outcome: base.finish('skipped', { score, quality, ...(impl.auto ? impl.auto(quality) : {}) }) };
    },
    /** 放棄：不給成品。 */
    abort() { if (base.done) return { ok: false, reason: 'finished' }; return { ok: true, outcome: base.finish('aborted', { reason: 'abort' }) }; },
    result() { return base.outcome ? { ...base.outcome } : { status: 'playing' }; },
    hints: impl.hints || (() => []),
  };
}

/**
 * 接到 S17 背包：成品以「物品ID@品質」分開堆疊（可用 itemIdFor 自訂）。
 * outcome 失敗、放棄時不給。回傳 {ok, item, amount}。
 */
export const itemIdFor = (item, quality) => (quality && quality !== 'normal' ? `${item}@${quality}` : item);
export function grantToInventory(inventory, outcome, { item, amount = 1, proficiency, kind = 'gather', xp = 1, idFor = itemIdFor } = {}) {
  if (!outcome || !(outcome.status === 'success' || outcome.status === 'skipped')) return { ok: false, reason: 'no-result' };
  const id = idFor(outcome.item || item, outcome.quality);
  const n = outcome.amount ?? amount;
  if (!inventory.add(id, n)) return { ok: false, reason: 'bad-amount' };
  proficiency?.add(kind, xp);
  return { ok: true, item: id, amount: n, quality: outcome.quality };
}

/**
 * 接到 S17 配方：小遊戲成功後才 craft，品質用小遊戲結果取代配方預設。
 * 失敗時不扣材料（由樓層決定是否另扣）。
 */
export function craftWithOutcome(recipes, recipeDefs, id, outcome) {
  if (!outcome || !(outcome.status === 'success' || outcome.status === 'skipped')) return { ok: false, reason: 'no-result' };
  const def = recipeDefs.find((r) => r.id === id);
  if (!def) return { ok: false, reason: 'unknown' };
  const prev = def.quality;
  const prevOut = def.output;
  def.quality = () => outcome.quality;
  if (outcome.variant?.item) def.output = { ...def.output, item: outcome.variant.item };
  try { return { ...recipes.craft(id), variant: outcome.variant?.id || null }; } finally { def.quality = prev; def.output = prevOut; }
}
