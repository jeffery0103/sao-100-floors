// 打擊手感：頓幀、相機震動（trauma）、FOV 收縮、手機震動節流。
// 純 ES 模組：不碰 DOM、不匯入 three.js。震動函式、時鐘與減少動態設定都由樓層傳入，每幀不配置新物件。

// 頓幀以 1/60 秒為單位：一般命中至少 3（50 ms），重擊、弱點或技能最後一擊至少 6（100 ms），上限 7。
export const STOPS = Object.freeze({hit:3, strong:6, most:7});
export function hitStop({base = 0, heavy = false, crit = false, last = false, skill = false, miss = false} = {}, stops = STOPS) {
  if (miss) return 0;
  const floor = heavy || crit || (last && skill) ? stops.strong : stops.hit;
  return Math.min(stops.most, Math.max(floor, base | 0));
}

// 滿 trauma 時的位移（公尺）、滾轉（弧度）與每秒衰減量。實際幅度是 trauma 的平方。
export const SHAKE_LIMITS = Object.freeze({move:.09, roll:.022, decay:1.5});

const wave = (t, seed) => Math.sin(t*23.1+seed)*.5 + Math.sin(t*37.7+seed*1.7)*.3 + Math.sin(t*61.3+seed*2.9)*.2;

export function createShake(limits = SHAKE_LIMITS) {
  let amount = 0, time = 0, enabled = true;
  const out = {x:0, y:0, z:0, roll:0};
  return {
    out,
    get trauma() { return amount; },
    set enabled(on) { enabled = Boolean(on); if (!enabled) amount = 0; },
    get enabled() { return enabled; },
    add(value) { if (enabled) amount = Math.min(1, amount + value); },
    // hold 為真（特寫、選單）時保持靜止但不清掉 trauma。回傳同一個 out 物件。
    step(dt, hold = false) {
      time += dt;
      amount = Math.max(0, amount - limits.decay*dt);
      const k = hold || !enabled ? 0 : amount*amount;
      if (!k) { out.x = out.y = out.z = out.roll = 0; return out; }
      out.x = wave(time, 1)*limits.move*k;
      out.y = wave(time, 4)*limits.move*k*.7;
      out.z = wave(time, 7)*limits.move*k*.5;
      out.roll = wave(time, 10)*limits.roll*k;
      return out;
    },
    clear() { amount = 0; out.x = out.y = out.z = out.roll = 0; }
  };
}

// 震動長度（ms）或模式陣列；輕擊距上次震動需隔 gap，其他種類隔 strongGap。
export const PULSES = Object.freeze({hit:18, crit:45, hurt:55, slam:60, burst:Object.freeze([30, 40, 70])});
export const BUZZ_GAPS = Object.freeze({gap:110, strongGap:60});
export function createBuzz({vibrate = null, now = () => Date.now(), gaps = BUZZ_GAPS, pulses = PULSES, light = 'hit'} = {}) {
  let last = -Infinity, enabled = true;
  return {
    set enabled(on) { enabled = Boolean(on); },
    get enabled() { return enabled; },
    // 回傳是否真的要求裝置震動。
    pulse(kind) {
      const pattern = pulses[kind];
      if (!enabled || !vibrate || pattern === undefined) return false;
      const t = now();
      if (t - last < (kind === light ? gaps.gap : gaps.strongGap)) return false;
      last = t;
      try { vibrate(pattern); } catch { return false; }
      return true;
    }
  };
}

// FOV 收縮（度），每秒回復 back 度，最多 most 度。
export function createPunch({most = 2.5, back = 18} = {}) {
  let value = 0, enabled = true;
  return {
    set enabled(on) { enabled = Boolean(on); if (!enabled) value = 0; },
    get enabled() { return enabled; },
    add(deg) { if (enabled) value = Math.min(most, value + deg); },
    step(dt) { value = Math.max(0, value - back*dt); return value; },
    get value() { return value; }
  };
}

// 事件強度表：trauma（0–1）、punch（度）、buzz（PULSES 的鍵）。樓層可傳自己的表覆寫或增加事件。
export const EVENTS = Object.freeze({
  hit:   Object.freeze({trauma:.18, punch:0,   buzz:'hit'}),
  heavy: Object.freeze({trauma:.34, punch:1.5, buzz:'crit'}),
  crit:  Object.freeze({trauma:.4,  punch:1.5, buzz:'crit'}),
  last:  Object.freeze({trauma:.18, punch:0,   buzz:'crit'}),
  burst: Object.freeze({trauma:.7,  punch:2.5, buzz:'burst'}),
  guard: Object.freeze({trauma:.22, punch:0,   buzz:'hit'}),
  hurt:  Object.freeze({trauma:.55, punch:0,   buzz:'hurt'}),
  slam:  Object.freeze({trauma:.6,  punch:0,   buzz:'slam'})
});

// 一般瀏覽器的震動轉接；node 或不支援時為 null。
export function browserVibrate(nav = typeof navigator === 'undefined' ? null : navigator) {
  return nav && typeof nav.vibrate === 'function' ? pattern => nav.vibrate(pattern) : null;
}

export function createFeel({vibrate = null, now, reducedMotion = false, events = EVENTS, limits = SHAKE_LIMITS, gaps = BUZZ_GAPS, pulses = PULSES, punch: punchOpts} = {}) {
  const shake = createShake(limits), buzz = createBuzz({vibrate, now, gaps, pulses}), punch = createPunch(punchOpts);
  const table = events === EVENTS ? EVENTS : {...EVENTS, ...events};
  let motion = true, reduced = Boolean(reducedMotion);
  const sync = () => { shake.enabled = punch.enabled = motion && !reduced; };
  sync();
  const view = {x:0, y:0, z:0, roll:0, fov:0};
  const feel = {
    shake, buzz, punch, events: table,
    // 依名稱觸發；未知事件回傳 false。
    emit(name) {
      const e = table[name];
      if (!e) return false;
      if (e.trauma) shake.add(e.trauma);
      if (e.punch) punch.add(e.punch);
      if (e.buzz) buzz.pulse(e.buzz);
      return true;
    },
    // 我方命中：依強度選事件。
    landed({heavy = false, crit = false, last = false, burst = false} = {}) {
      return feel.emit(burst ? 'burst' : crit ? 'crit' : heavy ? 'heavy' : last ? 'last' : 'hit');
    },
    // 設定開關：motion 管震動與 FOV，buzz 管手機震動。
    setOptions({motion: m, buzz: b} = {}) {
      if (m !== undefined) { motion = Boolean(m); sync(); }
      if (b !== undefined) buzz.enabled = b;
    },
    setReducedMotion(on) { reduced = Boolean(on); sync(); },
    get reducedMotion() { return reduced; },
    // 每幀呼叫一次，回傳同一個物件：位移、滾轉與 FOV 要減去的度數，由樓層套到相機。
    step(dt, hold = false) {
      const s = shake.step(dt, hold), f = punch.step(dt);
      view.x = s.x; view.y = s.y; view.z = s.z; view.roll = s.roll; view.fov = hold ? 0 : f;
      return view;
    },
    clear() { shake.clear(); punch.step(1e9); view.x = view.y = view.z = view.roll = view.fov = 0; }
  };
  return feel;
}
