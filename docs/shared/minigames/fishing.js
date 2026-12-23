// 釣魚 v2：拋竿 → 等待（假咬）→ 咬鉤 → 拉扯（張力）→ 上岸。單鍵：按住 = 蓄力／收線，放開 = 拋出／放線。
import { createBase, expose, clamp, pickWeighted } from './core.js';

export const RARITY_WEIGHT = { common: 60, uncommon: 25, rare: 10, legendary: 3 };

/** 魚的動作：pull 為拉力（0–1），speed 為游走速度（公尺/秒）。 */
export const FISH_MODES = {
  rest: { pull: 0.12, speed: 0.2 },
  swim: { pull: 0.4, speed: 0.9 },
  dart: { pull: 0.95, speed: 2.6 },
  run: { pull: 0.75, speed: 1.8 },
};

/** 範例魚種（原創，樓層請改用自己的資料）。 */
export const SAMPLE_FISH = [
  { id: 'reed-perch', name: '蘆葦鱸', item: 'fish_reed_perch', rarity: 'common', zones: ['shore', 'lake'], size: [14, 28], strength: 0.6, wait: [2, 5], nibbles: [0, 2], biteWindow: 0.8, pattern: ['swim', 'rest', 'swim', 'dart'] },
  { id: 'mist-carp', name: '霧鯉', item: 'fish_mist_carp', rarity: 'uncommon', zones: ['lake'], size: [30, 55], strength: 0.9, wait: [4, 8], nibbles: [1, 3], biteWindow: 0.6, pattern: ['rest', 'run', 'rest', 'swim'], weather: ['fog', 'rain'] },
  { id: 'silver-eel', name: '銀鰻', item: 'fish_silver_eel', rarity: 'rare', zones: ['lake', 'deep'], size: [50, 90], strength: 1.1, wait: [5, 10], nibbles: [2, 4], biteWindow: 0.45, pattern: ['dart', 'rest', 'dart', 'run'], hours: [19, 5], minCast: 10 },
  { id: 'dawn-bream', name: '晨鯛', item: 'fish_dawn_bream', rarity: 'uncommon', zones: ['shore', 'sea'], size: [20, 40], strength: 0.8, wait: [3, 6], nibbles: [1, 2], biteWindow: 0.6, pattern: ['swim', 'run', 'rest'], hours: [4, 9] },
  { id: 'lantern-pike', name: '燈眼梭魚', item: 'fish_lantern_pike', rarity: 'legendary', zones: ['deep'], size: [80, 140], strength: 1.4, wait: [8, 14], nibbles: [3, 5], biteWindow: 0.35, pattern: ['run', 'dart', 'rest', 'run', 'dart'], hours: [21, 3], minCast: 14 },
];

const inHours = (h, hrs) => !hrs || (hrs[0] <= hrs[1] ? h >= hrs[0] && h < hrs[1] : h >= hrs[0] || h < hrs[1]);

/** 依地點、時段、天氣、拋竿距離篩出可上鉤的魚。 */
export function eligibleFish(species, { zone, hour = 12, weather = 'clear', distance = 10 } = {}) {
  return species.filter((f) => (!f.zones || !zone || f.zones.includes(zone))
    && inHours(hour, f.hours) && (!f.weather || f.weather.includes(weather))
    && distance >= (f.minCast ?? 0));
}

export function createFishing(opts = {}) {
  const b = createBase('fishing', opts);
  const species = opts.species || SAMPLE_FISH;
  const rod = { reel: 1, control: 1, ...(opts.rod || {}) };
  const line = { strength: 1, length: 30, ...(opts.line || {}) };
  const maxCast = opts.maxCast ?? 20;
  const chargeTime = opts.chargeTime ?? 1.2;
  const w = b.diff.widen;

  const s = {
    holding: false, power: 0, distance: 0, fish: null, size: 0,
    biteAt: 0, nibbles: [], nibbleOn: false, bobber: 0, biteLeft: 0, hookAcc: 0,
    spooks: 0, misses: 0, tension: 0, stamina: 1, mode: 'rest', modeLeft: 0, patIdx: 0,
    slack: 0, over: 0, chargeAt: 0, strain: 0, fightTime: 0, waited: 0,
  };
  const maxTension = 1 * line.strength;

  function arc(power) {
    const d = power * maxCast; const pts = [];
    for (let i = 0; i <= 8; i += 1) { const t = i / 8; pts.push({ x: +(d * t).toFixed(2), y: +(4 * power * t * (1 - t) * 3).toFixed(2) }); }
    return pts;
  }

  function schedule() {
    const f = s.fish; const [a, c] = f ? f.wait : [4, 8];
    s.biteAt = s.waited + a + b.rng() * (c - a);
    const [n0, n1] = f ? f.nibbles : [0, 0];
    const n = Math.round(n0 + b.rng() * (n1 - n0));
    s.nibbles = Array.from({ length: n }, () => s.waited + 0.5 + b.rng() * Math.max(0.2, s.biteAt - s.waited - 1)).sort((x, y) => x - y);
  }

  function chooseFish() {
    const list = eligibleFish(species, { zone: opts.zone, hour: opts.hour ?? 12, weather: opts.weather ?? 'clear', distance: s.distance });
    const f = pickWeighted(list, b.rng, (x) => (RARITY_WEIGHT[x.rarity] ?? 10) * (x.weight ?? 1) * (x.rarity !== 'common' && opts.bait ? 1.5 : 1));
    s.fish = f;
    if (f) s.size = +(f.size[0] + b.rng() * (f.size[1] - f.size[0])).toFixed(1);
  }

  function nextMode() {
    const pat = s.fish.pattern || ['swim', 'rest'];
    s.mode = pat[s.patIdx % pat.length]; s.patIdx += 1;
    const base = { rest: 1.6, swim: 1.4, dart: 0.6, run: 1.8 }[s.mode] ?? 1;
    s.modeLeft = base * (0.7 + b.rng() * 0.6);
    b.emit('fish-mode', { mode: s.mode });
  }

  const impl = {
    snapshot: () => ({
      holding: s.holding, power: +s.power.toFixed(3), aimDistance: +(s.power * maxCast).toFixed(2), arc: b.phase === 'cast' ? arc(s.power) : null,
      distance: +s.distance.toFixed(2), bobber: +s.bobber.toFixed(3), biting: b.phase === 'bite',
      tension: +s.tension.toFixed(3), maxTension, stamina: +s.stamina.toFixed(3), mode: b.phase === 'fight' ? s.mode : null,
      slack: +s.slack.toFixed(2), spooks: s.spooks, misses: s.misses,
      fish: b.phase === 'fight' || b.done ? s.fish && { id: s.fish.id, name: s.fish.name } : null,
    }),
    press() {
      s.holding = true;
      if (b.phase === 'ready') { b.setPhase('cast'); s.power = 0; s.chargeAt = b.time; return { ok: true }; }
      if (b.phase === 'wait') {
        // 提早揚竿：嚇跑魚，重新等待
        s.spooks += 1; b.emit('spooked', { onNibble: s.nibbleOn });
        if (s.spooks >= 3) b.finish('fail', { reason: 'spooked' }); else schedule();
        return { ok: true, early: true };
      }
      if (b.phase === 'bite') {
        s.hookAcc = clamp(s.biteLeft / (s.fish.biteWindow * w));
        b.emit('hook', { accuracy: +s.hookAcc.toFixed(2) });
        b.setPhase('fight'); s.tension = 0.3; nextMode();
        return { ok: true, hooked: true };
      }
      return { ok: true };
    },
    release() {
      s.holding = false;
      if (b.phase === 'cast') {
        s.distance = Math.max(1, s.power * maxCast);
        b.emit('cast', { distance: +s.distance.toFixed(2), power: +s.power.toFixed(2) });
        chooseFish(); b.setPhase('wait'); s.waited = 0; schedule();
        b.emit('splash', { distance: +s.distance.toFixed(2) });
      }
      return { ok: true };
    },
    step(dt) {
      if (b.phase === 'cast' && s.holding) {
        // 蓄力往返：按太久會回落，需要抓時機放手
        const t = ((b.time - s.chargeAt) % (chargeTime * 2)) / chargeTime;
        s.power = t <= 1 ? t : 2 - t;
      } else if (b.phase === 'wait') {
        s.waited += dt;
        if (!s.fish) { if (s.waited > (opts.emptyWait ?? 12)) b.finish('fail', { reason: 'no-fish' }); s.bobber = 0; return; }
        s.nibbleOn = false;
        for (const n of s.nibbles) if (s.waited >= n && s.waited < n + 0.3) s.nibbleOn = true;
        const fired = s.nibbles.filter((n) => s.waited - dt < n && s.waited >= n);
        for (let i = 0; i < fired.length; i += 1) b.emit('nibble', {});
        s.bobber = s.nibbleOn ? 0.3 : 0.05 * Math.sin(s.waited * 3);
        if (s.waited >= s.biteAt) { s.biteLeft = s.fish.biteWindow * w; b.setPhase('bite'); b.emit('bite', { window: +s.biteLeft.toFixed(2) }); }
      } else if (b.phase === 'bite') {
        s.bobber = 1; s.biteLeft -= dt;
        if (s.biteLeft <= 0) {
          s.misses += 1; b.emit('miss', {});
          if (s.misses >= 3) b.finish('fail', { reason: 'missed' }); else { b.setPhase('wait'); schedule(); }
        }
      } else if (b.phase === 'fight') {
        s.fightTime += dt;
        s.modeLeft -= dt; if (s.modeLeft <= 0) nextMode();
        const m = FISH_MODES[s.mode] || FISH_MODES.swim;
        const sizeF = 0.8 + 0.4 * clamp((s.size - s.fish.size[0]) / Math.max(1, s.fish.size[1] - s.fish.size[0]));
        const pull = m.pull * s.fish.strength * sizeF * (0.35 + 0.65 * s.stamina) / rod.control / (0.85 + 0.15 * w);
        const target = s.holding ? 0.35 + pull * 1.3 : pull * 0.3;
        s.tension += (target - s.tension) * Math.min(1, dt * 5);
        if (s.holding && Math.floor((b.time - dt) * 2) !== Math.floor(b.time * 2)) b.emit('reel', {});
        if (s.holding) s.distance -= 1.1 * rod.reel * clamp(1 - pull * 0.8, 0.1, 1) * dt;
        else s.distance += m.speed * s.fish.strength * (0.3 + 0.7 * s.stamina) * dt * 0.8;
        s.stamina = clamp(s.stamina - (s.tension * 0.09 + (s.holding ? 0.02 : 0)) * dt / s.fish.strength + (s.holding ? 0 : 0.015 * dt));
        if (s.tension > maxTension * 0.85) s.strain += dt;
        if (s.tension > maxTension) { s.over += dt; if (s.over > 0.12 * w) { b.emit('snap', {}); b.finish('fail', { reason: 'snap' }); return; } } else s.over = Math.max(0, s.over - dt);
        if (s.tension > maxTension * 0.8 && Math.floor((b.time - dt) * 4) !== Math.floor(b.time * 4)) b.emit('tension-warn', { tension: +s.tension.toFixed(2) });
        if (s.tension < 0.1 && s.mode !== 'rest') s.slack += dt; else s.slack = Math.max(0, s.slack - dt * 2);
        if (s.slack > 2.2 * w) { b.emit('escape', { why: 'slack' }); b.finish('fail', { reason: 'slack' }); return; }
        if (s.distance > line.length) { b.emit('escape', { why: 'line-out' }); b.finish('fail', { reason: 'line-out' }); return; }
        if (s.distance <= 0.5) {
          const score = 0.45 + 0.25 * s.hookAcc + 0.3 * clamp(1 - s.strain / Math.max(1, s.fightTime));
          b.emit('land', {});
          b.finish('success', { score, ...catchInfo() });
        }
      }
    },
    auto() { if (!s.fish) { s.distance = maxCast / 2; chooseFish(); } return s.fish ? catchInfo() : { reason: 'no-fish' }; },
    hints: () => ({ cast: ['按住蓄力，放手拋出'], wait: ['小抖動是試咬，等大幅下沉'], bite: ['現在按下揚竿'], fight: ['張力偏紅時放手，魚休息時收線'] }[b.phase] || []),
  };
  function catchInfo() {
    return { species: s.fish.id, name: s.fish.name, item: s.fish.item, rarity: s.fish.rarity, size: s.size };
  }
  return expose(b, impl);
}
