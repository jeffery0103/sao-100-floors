import { worlds, local, region, spacing, plant } from './realm-plan.js';
import { fields, pitch, locate, inside, sample, hash } from './field-plan.js';
// 時間為地圖時鐘秒。腳印、斬擊與衝擊共用同一個稀疏傷痕表。
export const durations = { step: 6, slash: 18, stomp: 24, blast: 35 };
export const clock = { value: 0 },
  wind = { value: 1 },
  surge = { value: -100 };
const areas = [...fields, ...worlds];
export const patches = areas.map(() => new Map());
export const slots = areas.map(() => new Set());
export const showers = [];
export let revision = 0;
const limit = 18000;
let sweep = 0,
  seq = 0;
export function clearField(i) {
  patches[i].clear();
  slots[i].clear();
  for (let n = showers.length - 1; n >= 0; n--) if (showers[n].i === i) showers.splice(n, 1);
  revision++;
}
export function restore() {
  fields.forEach((_, i) => clearField(i));
}
export function tick(dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  clock.value += dt;
  if (clock.value < sweep) return;
  sweep = clock.value + 0.24;
  for (let i = 0; i < areas.length; i++)
    for (const [k, v] of patches[i])
      if (v.end <= clock.value) {
        patches[i].delete(k);
        if (slots[i].size < limit) slots[i].add(k);
      }
}
export function gust() {
  surge.value = clock.value;
}
export function weather(t = clock.value) {
  const a = t - surge.value;
  return (
    wind.value *
    (0.78 +
      0.28 * Math.sin(0.84 * t) +
      0.35 * Math.sin(0.31 * t) ** 4 +
      (a >= 0 && a < 6 ? 2.18 * Math.sin((Math.PI * a) / 6) : 0))
  );
}
export function trample(h = {}) {
  return strike({ ...h, kind: h?.actor === 'monster' ? 'stomp' : 'step' });
}
export function strike(h = {}) {
  return affect(h, -1);
}
export function strikeWorld(w, h) {
  if (!Number.isInteger(w) || !worlds[w]) return 0;
  return affect(h, w);
}
function affect(h, w) {
  if (!h || typeof h !== 'object') return 0;
  const {
    kind = 'slash',
    actor = 'player',
    x,
    z,
    toX = x,
    toZ = z,
    radius = kind === 'step'
      ? 0.42
      : kind === 'slash'
        ? 0.77
        : kind === 'stomp'
          ? 1.24
          : actor === 'boss'
            ? 5
            : 3.2,
  } = h;
  if (
    typeof kind !== 'string' ||
    !Object.hasOwn(durations, kind) ||
    ![x, z, toX, toZ, radius].every(Number.isFinite) ||
    radius <= 0 ||
    radius > 12 ||
    Math.hypot(toX - x, toZ - z) > 40
  )
    return 0;
  let hits = 0;
  const now = clock.value;
  for (let i = w < 0 ? 0 : w + 5; i < (w < 0 ? 5 : w + 6); i++) {
    const coord = w < 0 ? locate : local,
      index = w < 0 ? i : w;
    const [a, d] = coord(index, h),
      [b, e] = coord(index, { x: toX, z: toZ });
    if (
      w < 0
        ? !inside(a, d) && !inside(b, e) && !inside((a + b) * 0.5, (d + e) * 0.5)
        : !region(w, a, d, -radius) &&
          !region(w, b, e, -radius) &&
          !region(w, (a + b) / 2, (d + e) / 2, -radius)
    )
      continue;
    const grid = w < 0 ? pitch : spacing;
    const dx = b - a,
      dr = e - d,
      L2 = dx * dx + dr * dr;
    const set = patches[i],
      changed = slots[i],
      pt = {},
      seeds = [];
    let count = 0;
    const roll = ++seq,
      cap = kind === 'step' ? 7 : kind === 'stomp' ? 22 : kind === 'slash' ? 94 : 186;
    for (
      let u = Math.floor((Math.min(a, b) - radius) / grid);
      u <= Math.floor((Math.max(a, b) + radius) / grid);
      u++
    ) {
      for (
        let v = Math.floor((Math.min(d, e) - radius) / grid);
        v <= Math.floor((Math.max(d, e) + radius) / grid);
        v++
      ) {
        if (!(w < 0 ? sample : plant)(index, u, v, pt)) continue;
        const t = L2 ? Math.max(0, Math.min(1, ((pt.x - a) * dx + (pt.r - d) * dr) / L2)) : 0;
        const rx = pt.x - a - dx * t,
          rz = pt.r - d - dr * t,
          dist = Math.hypot(rx, rz);
        if (dist > radius) continue;
        const old = set.get(pt.id),
          life = durations[kind] * (0.88 + (0.12 * ((pt.gene >>> 16) & 255)) / 255);
        const delay = L2 ? (t * Math.sqrt(L2)) / 25 : dist / (kind === 'blast' ? 12 : 24);
        const repeat = old && old.end > now + old.life * 0.26;
        const start = repeat ? now - 0.21 : now + delay,
          end = start + life;
        if (old && old.end > now && ((now - old.start < 0.38 && old.life >= life) || old.end >= end))
          continue;
        const angle = Math.atan2(-rz, rx) + ((pt.gene % 67) - 33) * 0.008;
        const mark = {
          x: pt.x,
          r: pt.r,
          start,
          end,
          life,
          angle,
          kind,
          delay: 0.35 + (0.18 * pt.tone) / 255 - (kind === 'step' ? 0.12 : 0),
        };
        if (set.size >= limit && !old) {
          const first = set.keys().next().value;
          set.delete(first);
          if (changed.size < limit) changed.add(first);
        }
        if (old) set.delete(pt.id);
        set.set(pt.id, mark);
        if (changed.size < limit) changed.add(pt.id);
        else {
          revision++;
          changed.clear();
        }
        if (repeat) continue;
        hits++;
        count++;
        const n = count <= cap ? count - 1 : hash(u, v, roll) % count;
        if (n < cap) seeds[n] = { i, x: pt.x, r: pt.r, start, angle, kind, seed: pt.gene ^ roll };
      }
    }
    if (seeds.length) showers.push(...seeds);
    if (showers.length > 640) showers.splice(0, showers.length - 640);
  }
  return hits;
}
export function condition(i) {
  const now = clock.value,
    summary = { id: areas[i], damaged: 0, sprouting: 0, remaining: 0 };
  for (const v of patches[i].values()) {
    if (v.end <= now) continue;
    summary.damaged++;
    if (now >= v.start + v.life * v.delay) summary.sprouting++;
    summary.remaining = Math.max(summary.remaining, v.end - now);
  }
  return summary;
}
// 引蝶只改變受損植株餘下的時間，不清空傷痕，也不重新觸發飛瓣。
const rest = fields.map(() => 0);
export function cooldown(i) {
  return Math.max(0, rest[i] - clock.value);
}
export function pollinate(i, x, r) {
  if (
    !Number.isInteger(i) ||
    !patches[i] ||
    cooldown(i) > 0 ||
    !Number.isFinite(x) ||
    !Number.isFinite(r)
  )
    return 0;
  const now = clock.value;
  let count = 0;
  for (const [k, v] of patches[i]) {
    if (v.end <= now || v.pollinated || (x - v.x) ** 2 + (r - v.r) ** 2 > 81) continue;
    const age = Math.max(0, now - v.start);
    // 保持已完成的生長比例，最初的折彎動作仍可播完。
    const factor = 0.5;
    if (age > 0) v.start = now - age * factor;
    v.life *= factor;
    v.end = v.start + v.life;
    v.pollinated = true;
    slots[i].add(k);
    count++;
  }
  if (count) rest[i] = now + 60;
  return count;
}
