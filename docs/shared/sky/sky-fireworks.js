/**
 * SAO 100 Floors — Aincrad Shared Sky · New Year fireworks（共用天空：跨年煙火）
 *
 * Ten minutes of fireworks all round the far sky, from the tower's midnight (UTC+9) on New Year's Day,
 * every year. sky-render.js imports this file only from five minutes before, so at any other time nothing
 * here is downloaded, allocated or drawn.
 *
 * It follows the real time (Date.now), not the floor's tower clock. The whole show is worked out from the
 * year alone, so every floor sees the same burst in the same direction at the same moment. Everything is
 * drawn at infinity on the far plane: the floor's terrain and buildings stay in front of it. No light is
 * cast on the floor, no image, model or sound is loaded.
 *
 * A kind of firework is a shape (SHAPES) in a set of colours (PALETTES): every pair is one kind, and each year
 * shows them all in another order. Size, tail and ending are drawn by lot on top and are not counted as kinds.
 * A shape is a table of stars: where each one flies, where it splits and which of the colours it has. The
 * tables go into one small texture, so a new shape needs no new shader.
 *
 * Twice in the show the sky writes the greetings of the night (FIREWORK_SHOWS in sky-core.js): at midnight and just
 * before the last wave, a shell for each character, the same on four sides, so that one is in front of whoever looks up.
 */

import { FIREWORK_SHOWS, fireworksNear, mulberry32 } from './sky-core.js';
import { dotsOf } from './sky-fireworks-words.js';

const D2R = Math.PI / 180, TAU = Math.PI * 2;
export const SHOW_S = 600;
export const SITES = 8;            // directions the shells rise in, evenly round the horizon
export const SLOTS = 26;           // shells in the sky at one time, rising ones included

// ---------------------------------------------------------------------------------------------- colours
// linear light, over 1 so the brightest part stays bright after tone mapping
const RED = [2.6, 0.2, 0.12], ORANGE = [2.6, 0.75, 0.1], GOLD = [2.3, 1.2, 0.32], GREEN = [0.25, 2.1, 0.42], CYAN = [0.15, 1.7, 2.1],
  BLUE = [0.2, 0.5, 3.0], VIOLET = [1.35, 0.3, 2.7], PINK = [2.6, 0.5, 1.25], SILVER = [1.8, 1.8, 1.9];

/**
 * [name, first colour, second, third]. The second is the heart or the other half where the shape has one;
 * where it has none the stars change to it half way. No set is another one turned round: on a shape of two
 * halves they would look the same.
 */
export const PALETTES = [
  ['gold', GOLD, GOLD, SILVER], ['silver', SILVER, SILVER, GOLD], ['red', RED, RED, GOLD], ['green', GREEN, GREEN, SILVER],
  ['blue', BLUE, BLUE, SILVER], ['violet', VIOLET, VIOLET, GOLD],
  ['red to gold', RED, GOLD, GREEN], ['red to blue', RED, BLUE, SILVER], ['gold to blue', GOLD, BLUE, RED], ['green to violet', GREEN, VIOLET, GOLD],
  ['blue to pink', BLUE, PINK, SILVER], ['violet to cyan', VIOLET, CYAN, GOLD], ['pink to cyan', PINK, CYAN, GOLD], ['cyan to orange', CYAN, ORANGE, PINK],
  ['silver to red', SILVER, RED, BLUE], ['silver to blue', SILVER, BLUE, VIOLET], ['orange to green', ORANGE, GREEN, SILVER],
  ['rainbow', RED, GREEN, BLUE]
];

// ---------------------------------------------------------------------------------------------- shapes
export const TAIL = { DOT: 0, THIN: 1, GOLD: 2, GLITTER: 3 };
export const END = { FADE: 0, TWINKLE: 1, CRACKLE: 2, SWEEP: 3, HOLD: 4 };      // HOLD: words, bright until their dots go out one by one
const { DOT, THIN, GOLD: EMBER, GLITTER } = TAIL, { FADE, TWINKLE, CRACKLE, SWEEP } = END;

/** Point i of n, evenly over a ball's surface. */
const ball = (i, n) => { const y = 1 - 2 * (i + 0.5) / n, h = i * 2.39996, q = Math.sqrt(1 - y * y); return [q * Math.cos(h), y, q * Math.sin(h)]; };
const mul = (v, k) => v.map((x) => x * k);
const polar = (h, r = 1) => [Math.cos(h) * r, Math.sin(h) * r, 0];
/** n points at even steps along a curve f(0…1), so a drawn outline has no gaps. */
function along(f, i, n) {
  const N = 400, p = f.path || (f.path = Array.from({ length: N + 1 }, (_, k) => f(k / N)));
  if (!f.len) { f.len = [0]; for (let k = 1; k <= N; k++) f.len[k] = f.len[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); }
  const want = f.len[N] * (i + 0.5) / n; let k = f.len.findIndex((l) => l >= want);
  if (k < 1) k = 1;
  const u = (want - f.len[k - 1]) / (f.len[k] - f.len[k - 1] || 1);
  return [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * u, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * u, 0];
}
const lines = (pts) => { const f = (u) => { const k = Math.min(Math.floor(u * (pts.length - 1)), pts.length - 2), q = u * (pts.length - 1) - k; return [0, 1].map((j) => pts[k][j] + (pts[k + 1][j] - pts[k][j]) * q); }; return f; };
const heart = (u) => { const t = u * TAU; return [Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.12]; };
const wings = (u) => { const up = u < 0.6, p = up ? u / 0.6 : (u - 0.6) / 0.4; return polar((up ? 42 + (p - 0.5) * 78 : -46 + (p - 0.5) * 70) * D2R, (up ? 1.12 : 0.78) * Math.sin(Math.PI * p) ** 0.6); };
const star5 = lines(Array.from({ length: 11 }, (_, k) => polar(Math.PI / 2 + k * TAU / 10, k % 2 ? 0.42 : 1.05)));
const blossom = (u) => { const h = u * TAU, p = (u * 5) % 1; return polar(Math.PI / 2 + h + Math.PI / 5, 0.36 + 0.68 * Math.sin(Math.PI * p) ** 0.6 - 0.2 * Math.max(0, 1 - Math.abs(p - 0.5) * 9)); };
const smile = (u) => polar(Math.PI * (1.18 + 0.64 * u), 0.62);

/**
 * make(i, n, r): star i of n, r() random. A slower device draws fewer stars, of the same picture: how many arms, rings or
 * small bursts there are must not depend on n. Returns { at, code, to, t2, size, tail, pre }:
 *   at    direction and speed (1: the shell's radius), z towards the viewer    to, t2  a second flight from t2 seconds on
 *   code  0 the first colour, 1 the second, 2 the third                         pre     brightness before t2
 *   size  of its light (0: not used)                                            tail    longer or shorter than the shell's
 * Shell: drag (1/s), fall (radii/s²), trail (s), life (s), r (radius, degrees), tails and ends it may have,
 * opens (s, when it flashes; a later moment when all its stars brighten at once is one more), wander [size, speed,
 * second speed, turn], tilt (degrees), big (may open the show and end it), blink (when it may start to twinkle, as a part of its life), light (dimmer where its stars lie close
 * together), trunk (a thick tail under it), face (a drawing: upright, more or less), loose (0…1, how untidy it
 * comes out: bent, its stars a little off, not equally bright and not all out at once).
 */
export const SHAPES = [
  // round ones
  { id: 'peony', make: (i, n) => ({ at: ball(i, n) }), drag: 2.6, fall: 0.11, trail: 0.2, life: [2.3, 2.8], tails: [DOT], ends: [FADE, TWINKLE, CRACKLE, SWEEP] },
  { id: 'chrysanthemum', make: (i, n) => ({ at: ball(i, n) }), drag: 2.3, fall: 0.11, trail: 0.75, life: [2.8, 3.4], tails: [THIN, EMBER, GLITTER], ends: [FADE, TWINKLE, CRACKLE] },
  { id: 'dahlia', make: (i, n) => ({ at: mul(ball(i % 20, 20), 1.12), size: i < 20 ? 2.7 : 0 }), drag: 1.8, fall: 0.1, trail: 0.42, life: [2.4, 2.9], tails: [THIN], ends: [FADE, CRACKLE] },
  { id: 'willow', big: true, make: (i, n, r) => ({ at: mul(ball(i, n), 0.72 + 0.3 * r()) }), drag: 1.7, fall: 0.18, trail: 1.3, life: [4.4, 5.4], tails: [EMBER, THIN], ends: [TWINKLE, FADE] },
  { id: 'crown', big: true, make: (i, n, r) => ({ at: mul(ball(i, n), 0.94 + 0.08 * r()), size: 0.9 }), drag: 3.0, fall: 0.3, trail: 1.0, life: [4.2, 5.0], tails: [GLITTER], ends: [TWINKLE, CRACKLE] },
  { id: 'palm', big: true, make: (i, n, r) => { const k = i % 11, h = (k * 20 - 10) * D2R, q = k % 2 ? 0.8 : 1.02; return { at: [Math.cos(h) * q + 0.05 * (r() - 0.5), Math.sin(h) * q + 0.05 * (r() - 0.5), 0], size: 1.5, tail: 0.5 + 0.8 * r() }; },
    drag: 1.7, fall: 0.3, trail: 1.0, life: [3.4, 4.0], tails: [EMBER, THIN], ends: [FADE, CRACKLE], trunk: 1, light: 0.6 },
  { id: 'spider', make: (i, n) => ({ at: ball(i % 34, 34), size: i < 34 ? 0.9 : 0 }), drag: 5.0, fall: 0.03, trail: 1.0, life: [1.6, 2.0], tails: [THIN, EMBER], ends: [FADE] },
  { id: 'half', make: (i, n) => { const at = ball(i, n); return { at, code: at[0] > 0 ? 1 : 0 }; }, drag: 2.4, fall: 0.11, trail: 0.45, life: [2.5, 3.0], tails: [DOT, THIN], ends: [FADE, TWINKLE] },
  // one inside another
  { id: 'pistil', make: (i, n) => { const o = Math.round(n * 0.66); return i < o ? { at: ball(i, o) } : { at: mul(ball(i - o, n - o), 0.44), code: 1, tail: 0.4 }; }, drag: 2.4, fall: 0.1, trail: 0.55, life: [2.7, 3.2], tails: [THIN, EMBER], ends: [FADE, TWINKLE] },
  { id: 'three hearts', make: (i, n) => { const a = Math.round(n * 0.52), b = Math.round(n * 0.82); return i < a ? { at: ball(i, a) } : i < b ? { at: mul(ball(i - a, b - a), 0.64), code: 1 } : { at: mul(ball(i - b, n - b), 0.3), code: 2 }; },
    drag: 2.5, fall: 0.09, trail: 0.6, life: [2.7, 3.2], tails: [EMBER, DOT], ends: [FADE, SWEEP] },
  { id: 'saturn', make: (i, n) => { const o = Math.round(n * 0.58); return i < o ? { at: mul(ball(i, o), 0.56) } : { at: [Math.cos((i - o) * TAU / (n - o)) * 1.15, 0, Math.sin((i - o) * TAU / (n - o)) * 1.15], code: 1 }; },
    drag: 2.7, fall: 0.07, trail: 0.2, life: [2.6, 3.0], tails: [DOT], ends: [FADE, TWINKLE], tilt: [16, 30], loose: 0.6 },
  // rings
  { id: 'ring', make: (i, n) => ({ at: [Math.cos(i * TAU / n), 0, Math.sin(i * TAU / n)] }), drag: 2.8, fall: 0.07, trail: 0.3, life: [2.3, 2.7], tails: [DOT, THIN], ends: [FADE, CRACKLE, SWEEP], tilt: [38, 75], loose: 0.6 },
  { id: 'two rings', make: (i, n) => { const m = n >> 1, h = i * TAU / m, a = i < m ? 0.72 : -0.72; return { at: [Math.cos(h) * Math.cos(a), Math.cos(h) * Math.sin(a), Math.sin(h)], code: i < m ? 0 : 1 }; },
    drag: 2.8, fall: 0.07, trail: 0.3, life: [2.4, 2.8], tails: [DOT, THIN], ends: [FADE, SWEEP], tilt: [22, 34], loose: 0.6 },
  { id: 'spiral', make: (i, n) => { const k = i % 3, q = (Math.floor(i / 3) + 0.5) / Math.ceil(n / 3); return { at: polar(k * TAU / 3 + q * 4.2, 0.12 + 0.93 * q), code: 1 - q, tail: 0.6 }; },
    drag: 2.5, fall: 0.05, trail: 0.3, life: [2.8, 3.2], tails: [DOT, THIN], ends: [FADE, TWINKLE], tilt: [0, 32], wander: [0, 0, 0, 0.55] },
  // opening twice
  { id: 'crossette', make: (i, n) => { const m = 14, g = i % m, k = Math.floor(i / m), at = mul(ball(g, m), 0.68); return { at, to: polar(g * 1.7 + k * TAU / 4, 0.36), t2: 0.8, size: k < 4 ? 1.5 : 0, pre: 0.3 }; },
    drag: 2.0, fall: 0.09, trail: 0.4, life: [2.2, 2.6], tails: [THIN, EMBER], ends: [FADE, CRACKLE], opens: [0, 0.8] },
  { id: 'thousand', make: (i, n) => { const m = 8, g = i % m; return { at: mul(ball(g, m), 0.5 + 0.35 * ((g * 5) % m) / m), to: mul(ball(Math.floor(i / m), Math.ceil(n / m)), 0.36), t2: 0.65, code: g % 3, pre: 0, size: 1.5 }; },
    drag: 2.6, fall: 0.08, trail: 0.42, life: [2.5, 2.9], tails: [THIN, EMBER], ends: [FADE, CRACKLE], opens: [0, 0.65] },
  { id: 'double break', make: (i, n) => { const o = Math.round(n * 0.38); return i < o ? { at: mul(ball(i, o), 0.5), code: 1 } : { at: [0, 0, 0], to: ball(i - o, n - o), t2: 0.95, pre: 0 }; },
    drag: 2.5, fall: 0.09, trail: 0.45, life: [3.2, 3.7], tails: [THIN, GLITTER], ends: [FADE, TWINKLE], opens: [0, 0.95] },
  // moving by themselves
  { id: 'bees', make: (i, n, r) => ({ at: mul(ball(i, n), 0.3 + 0.55 * r()), size: i % 2 ? 1.1 : 0 }), drag: 2.4, fall: 0.06, trail: 0.34, life: [2.6, 3.2], tails: [THIN, GLITTER], ends: [FADE, CRACKLE], wander: [0.17, 7.5, 1.4, 0] },
  { id: 'fish', make: (i, n, r) => { const h = r() * TAU; return { at: mul(ball(i, n), 0.26), to: polar(h, 0.45 + 0.4 * r()), t2: 0.5, size: i % 2 ? 1.2 : 0, pre: 0.5 }; },
    drag: 1.5, fall: 0.05, trail: 0.3, life: [2.4, 2.9], tails: [THIN, GLITTER], ends: [FADE, TWINKLE], opens: [0, 0.5], wander: [0.045, 11, 1.2, 0] },
  { id: 'spinners', make: (i, n) => ({ at: mul(ball(i % 18, 18), 0.8), size: i < 18 ? 1.7 : 0 }), drag: 1.9, fall: 0.07, trail: 0.4, life: [2.8, 3.4], tails: [GLITTER, THIN], ends: [FADE, TWINKLE], wander: [0.12, 9.5, 1, 0] },
  { id: 'falling leaves', make: (i, n, r) => ({ at: mul(ball(i, n), 0.35 + 0.55 * r()), size: i % 3 ? 1.6 : 0, code: i % 3 - 1 }), drag: 3.6, fall: 0.16, trail: 0.2, life: [5.0, 5.8], tails: [DOT], ends: [FADE, TWINKLE], wander: [0.09, 2.3, 0.6, 0] },
  { id: 'horsetail', big: true, make: (i, n, r) => ({ at: [(r() - 0.5) * 1.7, 0.15 + 0.5 * r(), 0], size: 0.85, tail: 0.7 + 0.5 * r() }), drag: 1.6, fall: 0.46, trail: 1.3, life: [3.6, 4.2], tails: [GLITTER, EMBER], ends: [TWINKLE, FADE], light: 0.45 },
  { id: 'strobe', make: (i, n, r) => ({ at: mul(ball(i, n), 0.3 + 0.72 * r()), size: 1.3 }), drag: 3.2, fall: 0.05, trail: 0.2, life: [3.6, 4.4], tails: [DOT], ends: [TWINKLE], blink: 0.02 },
  { id: 'kaleidoscope', make: (i, n, r) => { const m = 9, c = ball(i % m, m), s = ball(Math.floor(i / m), Math.ceil(n / m)); return { at: c.map((x, j) => x * 0.86 + s[j] * 0.2 * (0.6 + 0.6 * r())), code: (i % m) % 2 }; },
    drag: 2.5, fall: 0.09, trail: 0.5, life: [2.5, 3.0], tails: [THIN, EMBER], ends: [FADE, CRACKLE] },
  // drawings
  { id: 'heart', face: true, make: (i, n) => { const o = Math.round(n * 0.68); return i < o ? { at: along(heart, i, o) } : { at: mul(along(heart, i - o, n - o), 0.5), code: 1 }; } },
  { id: 'smile', face: true, make: (i, n) => { const o = Math.round(n * 0.56), m = Math.round(n * 0.8); return i < o ? { at: polar(i * TAU / o) } : i < m ? { at: along(smile, i - o, m - o), code: 1 } : { at: [((i - m) % 2 ? 0.36 : -0.36) + 0.07 * Math.cos(i * 1.9), 0.3 + 0.1 * Math.sin(i * 1.9), 0], code: 1 }; } },
  { id: 'star', face: true, make: (i, n) => { const o = Math.round(n * 0.74); return i < o ? { at: along(star5, i, o) } : { at: mul(along(star5, i - o, n - o), 0.42), code: 1 }; } },
  { id: 'butterfly', face: true, loose: 0.7, make: (i, n) => { const o = Math.round(n * 0.58) & ~1, p = Math.round(n * 0.84) & ~1, m = i % 2 ? 1 : -1, wing = (k, of, z) => { const v = along(wings, k >> 1, of / 2); return [v[0] * m * z, v[1] * z, 0]; };
    if (i < p) return i < o ? { at: wing(i, o, 1) } : { at: wing(i - o, p - o, 0.56), code: 1 };                // a wing in the wing
    const u = (i - p) / (n - p); return { at: u < 0.55 ? [0, -0.42 + 1.2 * u, 0] : [m * (u - 0.55) * 0.6, 0.26 + (u - 0.55) * 1.0, 0], code: 1 }; } },
  { id: 'blossom', face: true, make: (i, n) => { const o = Math.round(n * 0.78); return i < o ? { at: along(blossom, i, o) } : { at: polar(Math.PI / 2 + (i % 5) * TAU / 5, 0.1 + 0.24 * ((i - o) / (n - o))), code: 1 }; } },
  { id: 'snowflake', face: true, loose: 0.5, make: (i, n) => { const m = Math.floor(n / 6), k = i % 6, q = Math.floor(i / 6) / m, h = Math.PI / 2 + k * TAU / 6, c = polar(h); if (i >= m * 6) return { at: c, size: 0 };
    if (q < 0.5) return { at: mul(c, 0.08 + q * 1.9) };
    const u = (q - 0.5) * 4, far = u >= 1 ? 1 : 0, w = (u % 1) * 2 - 1, d = polar(h + Math.sign(w) * 1.05, Math.abs(w) * (far ? 0.3 : 0.24)); return { at: [0, 1, 2].map((j) => c[j] * (far ? 0.7 : 0.4) + d[j]), code: 1 }; } }
].map((s) => ({
  r: s.big ? [13, 17.5] : s.face ? [9, 13] : [7, 13.5], opens: [0], tilt: [0, 0], wander: [0, 0, 0, 0], blink: 0.45, trunk: 0, light: 1, loose: 0,
  ...(s.face ? { drag: 2.9, fall: 0.05, trail: 0.2, life: [2.9, 3.3], tails: [DOT], ends: [FADE, TWINKLE, CRACKLE], tilt: [10, 32], loose: 1 } : {}),
  one: Array.from({ length: 60 }, (_, i) => s.make(i, 60, () => 0.5).code || 0).every((c) => c === 0),     // has no second colour of its own
  ...s
}));

const which = (f) => SHAPES.map((s, k) => k).filter((k) => f(SHAPES[k]));
const PLAIN = which((s) => !s.big && !s.face), LARGE = which((s) => s.big), DRAWN = which((s) => s.face),
  LAST = which((s) => ['peony', 'chrysanthemum', 'willow', 'crown'].includes(s.id));       // full round ones for the last wave
/** How many kinds there are: every shape in every set of colours. */
export const KINDS = SHAPES.length * PALETTES.length;

// ----------------------------------------------------------------------------------------------- words
export const SIDES = SITES / 2;    // every second site shows the words
export const LINE = Math.floor(SLOTS / SIDES);      // shells of one greeting at the most: all of them are in the sky together, on every side
// Seconds from one character to the next (a quick string of shells, as close as three flashes a second allow), how long each
// burns at least, how long it takes to come up and its dots to go out one by one, from one greeting to the next, to rise.
const BEAT = 0.35, BURN = 3.6, IN = 0.4, OUT = 1.3, GAP = 0.6, RISE = 1.6;
const DOT_STEP = 0.0148, UNIT = 20;                  // from dot to dot as a tangent (0.85 degrees); dots to one radius of such a shell
const REACH = 13.5;                                  // how far words go to either side, in dots: 11.3 degrees, what an upright phone shows whole where the view is narrow (48 degrees)
const LETTERS = { drag: 3.6, fall: 0, trail: 0.42, wander: [0, 0, 0, 0], blink: 0, trunk: 0, light: 1 };
/** Where the words stand: azimuth of the first side and elevation of their middle, degrees. The whole show turns with them. */
const PLACE = { az: 0, el: 27 };
/** Floors that see them better elsewhere, by floor number; null: no room for them in that floor's sky. */
const PLACES = {};
export const placeOf = (floor) => (floor in PLACES ? PLACES[floor] : PLACE);

/** What a character or a word looks like: its dots, half its size in dots, and whether it is one of the low Latin ones. */
const pictures = new Map();
function pictureOf(text) {
  if (!pictures.has(text)) { const p = dotsOf([text]); pictures.set(text, { ...p, low: p.h < 5 }); }
  return pictures.get(text);
}
const hasPicture = (text) => { try { return !!pictureOf(text); } catch { return false; } };

/**
 * Where the parts of a greeting stand: { at: [x, y] of each in dots, half: how far they reach to either side, k: scale }.
 * Words go one under the other, characters in two rows, as large as REACH allows. There is one sky for everybody, so
 * neither the window nor the device has a say in it: in a narrower view one turns the head.
 */
export function layoutOf(parts) {
  const set = parts.map(pictureOf), low = set.every((p) => p.low), two = Math.ceil(set.length / 2), at = [];
  const rows = (low ? set.map((p) => [p]) : [set.slice(0, two), set.slice(two)]).filter((row) => row.length);
  const wide = (row) => row.reduce((s, p) => s + 2 * p.w + 3, -3), high = (row) => Math.max(...row.map((p) => 2 * p.h)), half = Math.max(...rows.map(wide)) / 2, k = Math.min(1, REACH / half);
  let top = rows.reduce((s, row) => s + high(row) + 3, -3) / 2;
  for (const row of rows) { let x = -wide(row) / 2; for (const p of row) { at.push([(x + p.w) * k, (top - high(row) / 2) * k]); x += 2 * p.w + 3; } top -= high(row) + 3; }
  return { at, half: half * k, k };
}

/**
 * The shells that write, in the order they open, each to be fired on every side: { burst, life, lift, text, slot,
 * of: its greeting, i: which part of it, at and k: its place and scale (layoutOf), reach: how far the greeting goes to
 * either side, degrees }. Each is a shell of its own and
 * burns no longer than other fireworks do, give or take a little: the first one up is the first one out, and for about a
 * second four of them stand together. A greeting that cannot be written, with a character that has no picture or more
 * shells than there are slots for (LINE), is left out, and `leftOut` is told which; the others and the fireworks go on.
 */
export function wordsOf(year, show = FIREWORK_SHOWS[0], leftOut) {
  const greetings = (show.words?.(year) ?? []).filter((g) => g.length);
  for (const g of greetings) if (!g.every(hasPicture)) leftOut?.(g);
  return lineUp(year, greetings.filter((g) => g.every(hasPicture)), leftOut);
}
function lineUp(year, greetings, leftOut) {
  const out = [], freeAt = [];
  let over;
  const r = mulberry32(year * 31 + 7), lives = greetings.map((g) => { const x = r(); return g.map((_, i) => BURN + 0.3 * ((x + 0.618 * i) % 1)); });      // no two neighbours alike
  const lasts = (n) => Math.max(...lives[n].map((life, i) => i * BEAT + life)), all = greetings.reduce((s, _, n) => s + lasts(n) + GAP, 0);
  for (const from of greetings.length ? [0, SHOW_S - 15 - all] : []) {
    let start = from;
    greetings.forEach((of, n) => {
      const l = layoutOf(of), reach = Math.atan(l.half * DOT_STEP) / D2R / Math.cos(PLACE.el * D2R);
      of.forEach((text, i) => {
        const burst = start + i * BEAT, life = lives[n][i], lift = RISE;
        let g = freeAt.findIndex((t) => t <= burst - lift); if (g < 0) g = freeAt.length;
        if ((g + 1) * SIDES > SLOTS) over ??= n;
        freeAt[g] = burst + life + 0.1;
        out.push({ burst, life, lift, text, slot: g * SIDES, of, i, at: l.at[i], k: l.k, reach });
      });
      start += lasts(n) + GAP;
    });
  }
  if (over === undefined) return out;
  leftOut?.(greetings[over]);
  return lineUp(year, greetings.filter((_, n) => n !== over), leftOut);
}

/**
 * The pictures of the given texts as rows of a star table: { data, n (stars in a row), rows: text → row }. No two dots
 * are equally large, bright or exactly in place, and from the lower edges sparks fall. They are `more` stars in every
 * row; without any, a few dots from the middle of a level or upright stroke give up their place, so the count stays
 * the same (a slanted or a short one has too few dots to miss any, and a character of many strokes gives fewer).
 * All other dots are the same ones with and without `more`.
 */
export function wordTable(texts, more = 0) {
  const set = [...new Set(texts)], n = Math.max(1, ...set.map((t) => pictureOf(t).dots.length)) + more, data = new Float32Array(n * 3 * Math.max(set.length, 1) * 4);
  set.forEach((t, row) => {
    const { dots, low } = pictureOf(t), r = mulberry32(dots.length * 977 + 5), q = mulberry32(dots.length * 977 + 6), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), spare = new Set();
    if (!more) for (const [, d] of dots.map((d) => [q(), d]).sort((a, b) => a[0] - b[0])) {
      const l = dots.filter((e) => e !== d && far(e, d) < 1.9), inner = l.length === 2 && l.every((e) => far(e, d) < 1.2 && dots.some((o) => far(o, [2 * e[0] - d[0], 2 * e[1] - d[1]]) < 0.4)) && Math.hypot(l[0][0] + l[1][0] - 2 * d[0], l[0][1] + l[1][1] - 2 * d[1]) < 0.5;
      if (inner && spare.size < (dots.length > 74 ? 2 : 4) && [...spare].every((e) => far(e, d) > 4)) spare.add(d);
    }
    const edge = dots.filter(([x, y]) => !dots.some(([a, b]) => Math.abs(a - x) < 0.8 && y - b > 0.2 && y - b < 1.7));
    let i = 0;
    const put = (x, y, size, light, kind) => data.set([x / UNIT, y / UNIT, 0, 0, 0, 0, 0, 0, size * 24 / UNIT, light, kind, 0.38 / UNIT], (row * n + i++) * 12);
    const spark = () => { const [x, y] = edge[Math.floor(q() * edge.length)]; put(x, y - 0.4, 0.5 + 0.35 * q(), 1, 2); };
    for (const d of dots) { const size = low ? 0.7 + 0.56 * r() ** 1.4 : 0.78 + 0.42 * r(), light = 0.6 + 0.75 * r(); if (spare.has(d)) spark(); else put(d[0], d[1], size, light, 1); }
    for (let k = more; k > 0; k--) spark();
  });
  return { data, n, rows: new Map(set.map((t, row) => [t, row])) };
}
/** Words in gold, a number in pink; characters open red and turn gold one after the other. */
const inkOf = (text) => (!pictureOf(text).low ? { one: true, colA: RED, colB: GOLD } : { one: false, colA: /^\d+$/.test(text) ? PINK : GOLD, colB: GOLD });

/** Shell w of the words on side k, as a shell for put(). */
function placed(w, k, el) {
  const [x, y] = w.at.map((v) => v * DOT_STEP), c = Math.cos(el * D2R), s = Math.sin(el * D2R);
  // on a flat board that faces the viewer, `el` high; every character turned so the line stays straight on it
  const d = [x, s + y * c, -c + y * s], n = Math.hypot(...d), flat = Math.hypot(d[0], d[2]);
  return {
    az: k * 360 / SIDES + Math.atan2(d[0], -d[2]) / D2R, el: Math.asin(d[1] / n) / D2R, roll: Math.atan2(-d[0] * d[1] / (flat * n), -d[2] / flat),
    slot: w.slot + k, lift: w.lift, life: w.life,
    axis: 0, tilt: 0, lean: 0, rainbow: 0, tail: DOT, end: END.HOLD, colC: SILVER
  };
}

// ------------------------------------------------------------------------------------------------ show

/** One shell of a show; `r` settles all that is not given. */
export function shellOf({ shape, palette, burst, az, big = 0 }, r) {
  const S = SHAPES[shape], P = PALETTES[palette], mix = ([a, b], x = r()) => a + (b - a) * x, pick = (l) => l[Math.floor(r() * l.length) % l.length];
  const size = Math.max(big, r()), radius = big > 1 ? 20 : big ? Math.max(S.r[1], 16) : mix(S.r, size);
  return {
    shape, palette, burst, az, radius, el: Math.max(radius + 7, mix([20, 32], 0.65 * size + 0.35 * r())), lift: mix([1.6, 2.3]), life: mix(S.life),
    tail: pick(S.tails), end: pick(S.ends), roll: S.face ? 0.6 * (r() - 0.5) : TAU * (S.fall > 0.2 ? 0 : S.tilt[1] ? 0.5 * (r() - 0.5) / Math.PI : r()), tilt: mix(S.tilt) * D2R,
    axis: S.face ? TAU * r() : 0,                            // a drawing tips over any way, a ring towards the viewer
    lean: 0.12 * (r() - 0.5), colA: P[1], colB: P[2], colC: P[3], rainbow: P[0] === 'rainbow' ? 1 : 0
  };
}

/**
 * All kinds of the given shapes, in an order that brings every shape once before any comes again. The show goes
 * round and round it, so the same kind is back only after all the others.
 */
function deck(shapes, r) {
  const shuffled = (n) => { const a = Array.from({ length: n }, (_, k) => k); for (let k = n - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  const cols = shapes.map(() => shuffled(PALETTES.length)), out = [];
  for (let round = 0; round < PALETTES.length; round++) {
    const o = shuffled(shapes.length);
    if (out.length && shapes[o[0]] === out[out.length - 1].shape) o.push(o.shift());
    for (const k of o) out.push({ shape: shapes[k], palette: cols[k][round] });
  }
  return out;
}

/**
 * The show of one year: every shell in the order it is launched, times in seconds after midnight, azimuths from the
 * first side with words. While words stand, only the sites between them go on, and they wait until all of a greeting is up.
 */
export function showOf(year, night = FIREWORK_SHOWS[0]) {
  const r = mulberry32(year * 7919 + SITES + 104729 * FIREWORK_SHOWS.findIndex((s) => s.id === night.id)), wave = SHOW_S - 15, wanted = [], words = wordsOf(year, night), opening = words.length ? (words[0].of.length - 1) * BEAT + 0.7 : 0;
  for (let site = 0; site < SITES; site++) {
    const add = (burst, big) => {
      const beside = words.some((w) => burst > w.burst - 6 && burst < w.burst + w.life);
      wanted.push({ burst, big, az: (site + (beside ? 0.08 : 0.5) * (r() - 0.5)) * 360 / SITES });
    };
    add(opening, 1);                                          // midnight itself: every direction at once; after the words where there are some
    for (let t = opening + 1.6 + 1.8 * r(); t < SHOW_S - 16;) {
      add(t, 0);
      // quick in the first and the last minute, with breaths in between
      t += (2.1 + 1.5 * r()) * (t < 60 || t > SHOW_S - 70 ? 0.8 : 1 + 0.5 * Math.abs((t / 74) % 2 - 1));
    }
    // the last wave: big ones by turns, a breath, then the largest of the night on every side
    for (let t = wave + (site % 2) * 1.3; t < SHOW_S - 7; t += 2.6) add(t, 1);
    add(SHOW_S - 3, 2);
  }
  wanted.sort((p, q) => p.burst - q.burst);

  const decks = [PLAIN, LARGE, DRAWN, LAST].map((l) => ({ kinds: deck(l, r), at: 0 })), seen = new Map();
  const freeAt = new Array(SLOTS).fill(-1e9), flashes = [], show = [];
  let others = 4 + Math.floor(5 * r()), small = 0;           // shells until the next drawing (one in ten is one), and since the last large one
  // each character is a flash on every side, all four in the same instant: seen together they are one
  const lit = words.flatMap((w) => Array.from({ length: SIDES }, (_, k) => ({ t: w.burst, az: k * 360 / SIDES, w }))), count = (l) => new Set(l.map((f) => f.w || f)).size;
  // the radius that leaves the words clear, however they are laid out (side by side they reach furthest)
  const room = (burst, until, az) => Math.min(Infinity, ...words.filter((w) => burst <= w.burst + w.life && until >= w.burst + IN)
    .map((w) => (Math.abs(turnTo(az, Math.round(az * SIDES / 360) * 360 / SIDES)) - w.reach + 1) * 0.86));
  // at most three flashes within any second and any 90 degrees; `near` holds all that could share such a window
  const calm = (more) => {
    while (flashes.length && flashes[0].t < more[0].t - 4) flashes.shift();
    const near = [...[...flashes, ...lit.filter((f) => Math.abs(f.t - more[0].t) < 4)].filter((f) => Math.abs(turnTo(f.az, more[0].az)) <= 90), ...more];
    return count(near) <= 3 || near.every((f) => {
      const second = near.filter((x) => x.t >= f.t && x.t < f.t + 1);
      return count(second) <= 3 || second.every((g) => count(second.filter((x) => { const a = turnTo(x.az, g.az); return a >= 0 && a <= 90; })) <= 3);
    });
  };
  wanted.forEach((w) => {
    const most = room(w.burst, w.burst + 6, w.az), big = most < 16 ? 0 : w.big;      // beside words: small enough to fit
    const fits = (S) => S.r[0] <= most && (most === Infinity || S.opens.length < 2);      // and only one flash each: the words are flashes too
    const d = decks[w.burst >= wave ? 3 : big ? 1 : others <= 0 ? 2 : small >= 4 && LARGE.some((k) => fits(SHAPES[k])) ? 1 : 0], id = (k) => k.shape * PALETTES.length + k.palette;
    let n = d.at, kind;
    do kind = d.kinds[n++ % d.kinds.length]; while ((w.burst - seen.get(id(kind)) < 66 || !fits(SHAPES[kind.shape])) && n < d.at + d.kinds.length);   // not one just seen
    if (!fits(SHAPES[kind.shape])) return;                                      // words here
    const s = shellOf({ ...w, ...kind, big }, r);
    s.radius = Math.min(s.radius, most);
    const from = s.burst - s.lift, slot = freeAt.findIndex((t) => t <= from), more = SHAPES[s.shape].opens.map((t) => ({ t: s.burst + t, az: s.az }));
    if (slot < 0 || s.radius > room(s.burst, s.burst + s.life, s.az) || !calm(more)) return;                     // no room: this one is left out and its kind comes next
    s.slot = slot; freeAt[slot] = s.burst + s.life + 0.1;
    const L = d.kinds.length, next = d.at++ % L;                          // one that was passed over takes this one's place further on
    d.kinds[(n - 1) % L] = d.kinds[next]; d.kinds[next] = kind;
    flashes.push(...more); show.push(s); seen.set(id(kind), s.burst);
    others = SHAPES[s.shape].face ? 7 + Math.floor(5 * r()) : others - 1;
    small = SHAPES[s.shape].big ? 0 : small + 1;
  });
  return show.sort((p, q) => p.burst - p.lift - q.burst + q.lift);
}
/** Degrees from b to a, −180…180. */
const turnTo = (a, b) => ((a - b) % 360 + 540) % 360 - 180;

// ---------------------------------------------------------------------------------------------- drawing
const PER = 8;     // vec4s of one shell in uShell
const VERT = /* glsl */ `
attribute vec2 aStar;    // which star of the shape (-1 the rising shell, -2 the glow), which shell
attribute vec4 aRnd;
uniform highp sampler2D uStars;       // a row for each shape, three texels for each star
uniform vec4 uShell[${SLOTS * PER}];
uniform vec2 uViewport;
uniform float uPxScale;
varying vec4 vQ;         // across, along; what is drawn: 0 a streak, 1 a round dot, 2 the glow, 3 a glitter tail; when this bit of the tail was left
varying vec3 vCol;

vec4 S, L, W, T0, T1, T2;
vec2 d1, d2; vec4 rnd; float phase;

vec2 spin(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec2 flat2(vec3 v, float tilt, float axis) {              // tipped over about a line across it, then rolled
  vec2 q = spin(v.xy, -axis);
  return spin(vec2(q.x, q.y * cos(tilt) + v.z * sin(tilt)), axis + L.y);
}

// where the star is s seconds after the burst, in shell radii
vec2 path(float s) {
  float k = S.z, e = 1.0 - exp(-k * s), u = max(s - T1.w, 0.0);
  vec2 q = d1 * (T1.w > 0.0 ? 1.0 - exp(-k * min(s, T1.w)) : e) + d2 * (1.0 - exp(-k * 1.25 * u));
  q = spin(q, W.w * s);
  float f = W.y * (0.75 + 0.5 * rnd.x);
  q += W.x * smoothstep(0.0, 0.5, u) * vec2(sin(f * s + phase), sin(f * W.z * s + phase + 1.5708 + (W.z - 1.0) * rnd.w * 20.0));
  return q - vec2(0.0, S.w * (s - e / k));
}
vec3 hue(float h) { return pow(clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0), vec3(1.6)) * 2.4 + vec3(0.12); }

void main() {
  int o = int(aStar.y + 0.5) * ${PER};
  vec4 D = uShell[o], E = uShell[o + 4], cA = uShell[o + 5], cB = uShell[o + 6], cC = uShell[o + 7];
  S = uShell[o + 1]; L = uShell[o + 2]; W = uShell[o + 3];
  float trunk = step(3.5, E.z), rainbow = step(1.5, E.z - 4.0 * trunk), change = E.z - 4.0 * trunk - 2.0 * rainbow, blink = fract(L.x) * 2.0;
  // D towards it, w seconds since the burst (negative: still rising)     S radius (tangent), life, drag, fall
  // L row + half of when it starts to blink, roll, trail, brightness (0: nothing here)     W wander
  // E tail, end, colour change (+2: rainbow, +4: trunk), which way it tips over     w of the colours: seconds of the rise, sideways lean, tilt
  float t = D.w, R = S.x, life = S.y * (0.84 + 0.16 * aRnd.x), along = uv.y;      // along: 0 head … 1 the trail's end
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vQ = vec4(uv.x, along, 0.0, 0.0); vCol = vec3(0.0);
  if (L.w <= 0.0) return;
  vec3 right = normalize(cross(D.xyz, vec3(0.0, 1.0, 0.0))), up = cross(right, D.xyz);
  mat4 M = projectionMatrix * mat4(mat3(viewMatrix));
  float pxPerRad = projectionMatrix[1][1] * uViewport.y;

  if (aStar.x < -1.5) {                                  // a soft glow over the whole burst
    if (t < 0.0 || t > life) return;
    vQ = vec4(uv.x, along * 2.0 - 1.0, 2.0, 0.0);
    vec2 q = vQ.xy * R * 1.5;
    gl_Position = M * vec4((D.xyz + right * q.x + up * q.y) * 100.0, 1.0);
    gl_Position.z = gl_Position.w;
    vCol = mix(rainbow > 0.5 ? vec3(1.2) : cA.rgb, vec3(1.0), 0.35) * L.w * smoothstep(0.0, 0.1, t) * (0.05 * exp(-t * 3.0) + 0.014 * (1.0 - smoothstep(0.3, 0.9, t / life)));
    return;
  }

  vec2 p[2]; float bright, w; vec3 col;
  if (aStar.x < 0.0) {                                   // the shell on its way up, slowing as it climbs
    float rise = cA.w;
    if (t > 0.12 + trunk * 1.3) return;
    for (int i = 0; i < 2; i++) {
      float q = clamp(-(t - (along + float(i) * 0.05) * (0.55 + trunk * 1.2)) / rise, 0.0, 1.0);
      p[i] = vec2(cB.w * q, -D.y / max(length(D.xz), 0.05) * q * q);
    }
    bright = (0.55 + 0.6 * trunk) * pow(1.0 - along, 2.0 - trunk) * smoothstep(-rise, -rise + 0.3, t) * (1.0 - smoothstep(-0.25, 0.1 + trunk * 1.3, t));
    col = vec3(2.0, 1.15, 0.5); w = 0.0011 + 0.0022 * trunk;
  } else {
    int c = int(aStar.x + 0.5) * 3, row = int(L.x);
    T0 = texelFetch(uStars, ivec2(c, row), 0); T1 = texelFetch(uStars, ivec2(c + 1, row), 0); T2 = texelFetch(uStars, ivec2(c + 2, row), 0);
    float loose = max(-T2.w, 0.0);                       // a drawing: every shell of it untidy in its own way (its rise is its seed)
    vec4 own = fract(cA.w * vec4(37.13, 91.71, 53.37, 71.93));
    rnd = loose > 0.0 ? fract(aRnd + own) : aRnd;
    bool sweep = E.y > 2.5 && E.y < 3.5, hold = E.y > 3.5;
    life = hold ? S.y : S.y * (0.84 + 0.16 * rnd.x - 0.16 * loose * rnd.w);
    if (t < 0.0 || t > life || T2.x <= 0.0) return;
    phase = rnd.z * 40.0;
    vec3 off = (rnd.xyz - 0.5) * (loose > 0.0 ? 0.075 * loose : T2.w);           // no two of the same kind star for star alike
    off += loose * 0.085 * sin(T0.yxy * vec3(2.6, 2.2, 2.4) + own.xyz * 6.2832);   // bent
    d1 = flat2(T0.xyz + (T1.w > 0.0 ? vec3(0.0) : off), cC.w, E.w); d2 = flat2(T1.xyz + (T1.w > 0.0 ? off : vec3(0.0)), cC.w, E.w);
    bool spark = hold && T2.z > 1.5;                                             // words: a dot, or a spark that keeps falling off an edge
    float x = t / life, turn = atan(d1.y + d2.y * 0.001, d1.x + d2.x * 0.001) / 6.2832 + 0.5, tail = spark ? 1.0 : E.x, trail = hold ? L.z : L.z * T2.y;
    float burst = E.y > 1.5 && E.y < 2.5 ? 0.5 + 0.42 * rnd.y : 1.0;            // crackling: when this one goes out with a pop
    bool pops = x > burst, round_ = tail < 0.5 || pops;
    if (round_) along = 0.0;
    float lag = along * trail, left = max(t - lag, 0.0);
    float dims = min(0.8 / life, 0.25), gone = sweep ? 0.42 + 0.4 * turn : hold ? 1.0 - dims - (1.0 - blink - dims) * rnd.w : 0.55;      // sweep: out one after another round the burst; words: from blink on, each dot in its own time
    float again = 1.1 + 0.8 * rnd.y, fell = mod(t + rnd.x * again, again);       // how often a spark comes, and how long this one has been falling
    for (int i = 0; i < 2; i++) {
      float s = max(t - lag - float(i) * 0.05 * trail, 0.0), u = spark ? max(fell - t + s, 0.0) : max(s - gone * life, 0.0);
      p[i] = path(s);
      if (hold) p[i] += vec2((rnd.z - 0.5) * (spark ? 0.22 : 0.1) * u, -(spark ? 0.17 : 0.14) * u * u);      // the dots sink a little as they go out
      p[i] *= R;
    }

    float code = T0.w + change * (hold ? smoothstep(0.1, 0.2, x) : smoothstep(0.42, 0.6, x));
    col = rainbow > 0.5 ? hue(turn + change * 0.3 * x) : code < 1.0 ? mix(cA.rgb, cB.rgb, code) : mix(cB.rgb, cC.rgb, min(code - 1.0, 1.0));
    if (tail > 1.5 && tail < 2.5) col = mix(col, vec3(1.15, 0.42, 0.1), smoothstep(0.08, 0.4, along) * 0.85);        // embers left behind
    float born = t - T1.w;                                                       // since it opened, or opened again
    col = mix(col, vec3(1.9), 0.45 * exp(-max(born, 0.0) * 7.0) * (1.0 - along));                                    // white-hot at first

    bright = smoothstep(0.0, hold ? 0.4 : 0.12, t) * (1.0 - smoothstep(gone, sweep ? gone + 0.14 : hold ? gone + dims : 1.0, x)) * (1.15 + 0.9 * exp(-max(born, 0.0) * 3.0));
    bright *= tail < 0.5 ? 1.1 : pow(1.0 - along, tail > 1.5 ? 1.25 : 1.7);
    if (T1.w > 0.0 && left < T1.w) bright *= T2.z;
    bright *= 1.0 + loose * (0.15 - 0.6 * rnd.y);
    if (spark) {
      float c = fell / again;
      bright *= smoothstep(0.5, 0.9, t) * smoothstep(0.0, 0.1, c) * (1.0 - c) * 1.5;
      col = mix(col, vec3(2.0, 0.75, 0.16), 0.45 + 0.5 * c);
    } else if (hold) bright *= T2.y * (0.88 + 0.16 * sin(t * (5.0 + 6.0 * rnd.x) + phase));      // each as bright as it is, and never quite still
    if (E.y > 0.5 && E.y < 1.5) bright *= mix(1.0, 0.55 + 0.45 * sin(t * (13.0 + 8.0 * rnd.x) + phase), smoothstep(blink, blink + 0.2, x));
    w = max(R * 0.0095, 0.0014) * T2.x * (1.0 - 0.5 * along);
    if (tail < 0.5) { vQ.z = 1.0; w *= 2.2; }
    else if (tail > 2.5) { vQ.z = 3.0; vQ.w = left + rnd.z * 50.0; w *= 1.0 + 1.2 * along; }
    if (pops) {
      float pop = (x - burst) * life;
      if (pop > 0.13) return;
      vQ.z = 1.0; w = max(R * 0.019, 0.0026); col = mix(col, vec3(1.9, 1.6, 1.1), 0.6); bright = 1.3 * (1.0 - pop / 0.13);
    }
  }
  vec4 c0 = M * vec4((D.xyz + right * p[0].x + up * p[0].y) * 100.0, 1.0);
  vec4 c1 = M * vec4((D.xyz + right * p[1].x + up * p[1].y) * 100.0, 1.0);
  if (c0.w <= 0.0 || c1.w <= 0.0) return;
  vec2 s0 = c0.xy / c0.w * uViewport, s1 = c1.xy / c1.w * uViewport, dir = s0 - s1;
  float len = length(dir), want = w * pxPerRad, half_ = max(want, 1.35 * uPxScale);
  dir = len > 1e-3 ? dir / len : vec2(0.0, 1.0);
  if (vQ.z == 1.0) { vQ.y = uv.y * 2.0 - 1.0; s0 += vQ.xy * half_ * 1.3; }
  else s0 += vec2(-dir.y, dir.x) * uv.x * half_ + dir * half_ * (along < 0.01 ? 1.0 : 0.0);
  gl_Position = vec4(s0 / uViewport * c0.w, c0.w, c0.w);
  vCol = col * bright * L.w * min(1.0, 0.35 + 0.65 * want / half_);        // thinner than a pixel: dimmer, not wider
}
`;
const FRAG = /* glsl */ `
varying vec4 vQ;
varying vec3 vCol;
void main() {
  float k = exp(-vQ.x * vQ.x * 3.5);
  if (vQ.z > 2.5) {                                       // sparks that stay where the star left them
    vec2 c = vec2(floor(vQ.w * 46.0), floor(vQ.x * 1.5 + 0.5));
    k *= 0.22 + 2.2 * step(0.62, fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5)) * smoothstep(0.0, 0.15, vQ.y) + 0.8 * (1.0 - smoothstep(0.0, 0.15, vQ.y));
  } else if (vQ.z > 1.5) k = max(exp(-dot(vQ.xy, vQ.xy) * 4.0) - 0.0183, 0.0);
  else if (vQ.z > 0.5) k = max(exp(-dot(vQ.xy, vQ.xy) * 3.2) - 0.0408, 0.0) * 1.05;
  gl_FragColor = vec4(vCol * k, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const STARS = { high: 144, medium: 120, low: 84, mobile: 76, minimal: 56 }, SPARKS = { high: 26, medium: 20 }, SEG = 6;

/** The star table of every shape: n stars wide (three texels each), one row for each shape. */
export function starTable(n) {
  const data = new Float32Array(n * 3 * SHAPES.length * 4);
  SHAPES.forEach((S, row) => {
    const r = mulberry32(row * 131 + 7);
    for (let i = 0; i < n; i++) {
      const { at, code = 0, to = [0, 0, 0], t2 = 0, size = 1, tail = 1, pre = 1 } = S.make(i, n, r);
      data.set([...at, code, ...to, t2, size, tail, pre, S.loose ? -S.loose : S.tilt[1] ? 0.025 : 0.07], (row * n + i) * 12);
    }
  });
  return data;
}

/**
 * The fireworks for one AincradSky (called by sky-render.js; THREE is the floor's own three.js).
 * Returns { mesh, update(ms), hide(), dispose() }. `plan` (year, night → shells) and `nights` are for tests.
 */
export function createFireworks(THREE, sky, { plan = showOf, nights = FIREWORK_SHOWS } = {}) {
  const shared = { uViewport: sky.meteorUniforms.uViewport, uPxScale: sky.uniforms.uPxScale };

  /** One draw call: `slots` shells of up to n stars, each with the shell on its way up (and a glow round it). */
  function layer(name, order) {
    const shells = new Float32Array(SLOTS * PER * 4), uniforms = { ...shared, uStars: { value: null }, uShell: { value: shells } };
    const mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial({
      name: 'AincradFireworks', uniforms, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide
    }));
    mesh.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));   // the shader is built before there are stars, and three.js builds another one for a mesh without positions
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = order;        // over the stars, under everything of the floor's
    mesh.raycast = () => {};
    let per = 0;
    return {
      mesh, shells,
      build(data, n, rows, slots, extra) {
        const geo = new THREE.InstancedBufferGeometry(), uv = [], idx = [], count = slots * (per = n + extra);
        for (let i = 0; i <= SEG; i++) { uv.push(-1, i / SEG, 1, i / SEG); if (i < SEG) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
        // every position is 0: a pass that draws the scene with a material of its own (depth, normals) gets nothing
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
        geo.setIndex(idx);
        const star = new Float32Array(count * 2), rnd = new Float32Array(count * 4);
        for (let slot = 0, i = 0; slot < slots; slot++) {      // the glow and the rising shell first: so star k of a slot is the same one however many there are
          const r = mulberry32(20270101 + slot * 7919);
          for (let k = -extra; k < n; k++, i++) { star.set([k, slot], i * 2); rnd.set([r(), r(), r(), r()], i * 4); }
        }
        geo.setAttribute('aStar', new THREE.InstancedBufferAttribute(star, 2));
        geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 4));
        mesh.geometry.dispose(); mesh.geometry = geo;
        uniforms.uStars.value?.dispose();
        const tex = uniforms.uStars.value = new THREE.DataTexture(data, n * 3, rows, THREE.RGBAFormat, THREE.FloatType);
        tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
      },
      clear() { for (let k = 0; k < SLOTS; k++) shells[(k * PER + 2) * 4 + 3] = 0; },
      /** Shell f of shape S into its slot, `age` seconds after it opened; `half` its radius as a tangent. */
      put(f, S, age, half, light, place) {
        const c = Math.cos(f.el * D2R), az = (f.az + place.az) * D2R, d = sky._w([c * Math.sin(az), Math.sin(f.el * D2R), -c * Math.cos(az)]), u = sky.uniforms;
        const fog = u.uFFogK.value > 0 ? Math.exp(-((u.uFFogK.value * u.uFFogAbove.value / Math.max(d[1], 1e-3)) ** 2)) : 1;      // the floor's fog layer
        shells.set([
          d[0], d[1], d[2], age, half, f.life, S.drag, S.fall,
          f.shape + S.blink / 2, f.roll, S.trail, light * fog * S.light, ...S.wander, f.tail, f.end, (S.one ? 1 : 0) + 2 * f.rainbow + 4 * S.trunk, f.axis,
          ...f.colA, f.lift, ...f.colB, f.lean, ...f.colC, f.tilt
        ], f.slot * PER * 4);
      },
      use(slots) { mesh.geometry.instanceCount = Math.max(slots, 1) * per; },
      dispose() { mesh.geometry.dispose(); mesh.material.dispose(); uniforms.uStars.value?.dispose(); }
    };
  }
  const sparks = layer('AincradFireworks', -78), letters = layer('AincradFireworksWords', -77), mesh = sparks.mesh;
  mesh.add(letters.mesh);
  mesh.visible = false;
  let tier, floor, midnight = null, show = [], words = [], rows = null, place = PLACE, drawn = false;
  const told = new Set();      // each greeting that is not written is named once, however often the words are laid out again
  mesh.onBeforeRender = () => { drawn = true; };   // drawn once with nothing in it, minutes ahead: what a first draw still has to prepare is not left for midnight

  function update(ms) {
    const near = fireworksNear(ms, nights);
    if (!near) { mesh.visible = false; return; }
    const { at, year, show: night } = near, t = (ms - at) / 1000;
    mesh.visible = !drawn || (t > -3 && t < SHOW_S + 6);
    if (!mesh.visible) return;
    if (tier !== sky.qualityName) { tier = sky.qualityName; const n = STARS[tier] || STARS.low; sparks.build(starTable(n), n, SHAPES.length, SLOTS, 2); midnight = null; }
    if (at !== midnight || floor !== sky.preset.floor) {
      midnight = at; floor = sky.preset.floor;
      const here = placeOf(floor), tonight = here ? night : { ...night, words: undefined };
      place = here || PLACE; show = plan(year, tonight);
      words = wordsOf(year, tonight, (g) => {
        const why = `[sky] fireworks "${night.id}" ${year}: "${g.join(' ')}" is not written: a character without a picture, or more than ${LINE} shells`;
        if (!told.has(why)) { told.add(why); console.warn(why); }
      });
      const table = wordTable(words.map((w) => w.text), SPARKS[tier]);
      rows = table.rows;
      letters.build(table.data, table.n, rows.size || 1, Math.max(SIDES, ...words.map((w) => w.slot + SIDES)), 1);
    }
    const dim = sky.preset.hasProjection ? 1 : Math.exp(-3000 * sky.uniforms.uCloudSigma.value);   // inside the cloud layer
    sparks.clear(); letters.clear();
    let used = 0, written = 0;
    for (const f of show) {
      const age = t - f.burst;
      if (age < -f.lift) break;
      if (age > f.life) continue;
      sparks.put(f, SHAPES[f.shape], age, Math.tan(f.radius * D2R), dim, place);
      used = Math.max(used, f.slot + 1);
    }
    for (const w of words) {
      const age = t - w.burst;
      if (age < -w.lift || age > w.life) continue;
      const ink = inkOf(w.text);
      for (let k = 0; k < SIDES; k++) {
        const f = { ...placed(w, k, place.el), ...ink, shape: rows.get(w.text) };
        if (age <= f.life) letters.put(f, { ...LETTERS, one: ink.one, blink: 1 - OUT / f.life }, age, UNIT * DOT_STEP * w.k, dim, place);
      }
      written = Math.max(written, w.slot + SIDES);
    }
    letters.mesh.visible = written > 0 || !drawn;
    mesh.visible = used > 0 || letters.mesh.visible;
    sparks.use(used); letters.use(written);
  }

  return { mesh, update, hide() { mesh.visible = false; }, dispose() { mesh.removeFromParent(); sparks.dispose(); letters.dispose(); } };
}
