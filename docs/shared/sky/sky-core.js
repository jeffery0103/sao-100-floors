/**
 * SAO 100 Floors — Aincrad Shared Sky · Global Core（全塔共用天空：共用底座）
 *
 * Pure logic. No three.js, no DOM (fetch is only used by loadStarCatalog).
 * Everything a floor needs to agree with every other floor lives here:
 *   - the tower clock: real time, Japan Standard Time, real seasons (RFC #305)
 *   - the sun and moon from real low-precision ephemerides (real moon phase)
 *   - the star catalog: the real Yale Bright Star Catalogue, turned by one fixed
 *     rotation + mirror so the sky is real data but not Earth's sky
 *   - constellations by catalog ID (positions shared, names left to each floor)
 *   - meteor showers (shared tower-wide events)
 *   - solar and lunar eclipses from NASA's published tables (data/eclipses.json), seen
 *     from the tower's place on Earth
 *   - the floor stack (floor height = dome height + slab thickness) and the edge model
 *     (what lies outside every rim)
 *   - preset defaults, merge and validation (mirrors sky-preset.schema.json)
 *
 * ── Coordinate convention (shared with every floor) ──────────────────────────
 *   map +y = north, azimuth clockwise from north (0° N, 90° E, 180° S, 270° W).
 *   three.js world: +X = east, +Y = up, −Z = north.   dir = [cosEl·sinAz, sinEl, −cosEl·cosAz]
 *   Floor origin: centre of the floor, y = 0 at the nominal ground level.
 *   Equatorial unit vectors: x → RA 0h, y → RA 6h, z → north celestial pole.
 *
 * No magic: everything is either the real sky (seen past the rim) or the artificial
 * sky dome the system projects on the underside of the floor above.
 */

export const SKY_CORE_VERSION = '0.3.0';

// ─── Constants ────────────────────────────────────────────────────────────────
/** The tower stands at this notional place on Earth (RFC #305: about 35°; 135°E = the JST meridian). */
export const OBSERVER = Object.freeze({ latDeg: 35.0, lonDeg: 135.0, tzHours: 9 });
/** 2022-11-06 13:00 JST — the day the tower opened. Day 1 of the Aincrad calendar. */
export const AINCRAD_LAUNCH_MS = Date.UTC(2022, 10, 6, 4, 0, 0);
export const SUN_ANGULAR_RADIUS_DEG = 0.27;    // typical; sunState()/moonState() give the real value
export const MOON_ANGULAR_RADIUS_DEG = 0.26;
export const EARTH_RADIUS_KM = 6378.137;
export const MOON_RADIUS_KM = 0.2725076 * EARTH_RADIUS_KM;   // k of NASA's eclipse canons
export const AU_KM = 149597870.7;
const SUN_SEMIDIAMETER_1AU = 959.63 / 206264.806;            // rad
const SUN_PARALLAX_1AU = 8.794 / 206264.806;                  // rad
const DAY_MS = 86400000;
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const TAU = Math.PI * 2;
const frac = (x) => x - Math.floor(x);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mod360 = (x) => ((x % 360) + 360) % 360;

// ─── Random numbers (never Math.random: every floor must get the same sky) ────
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Stateless integer hash → [0, 1). Same input, same output, on every machine. */
export function hash01(a, b = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function gaussian(rng) {
  const u = Math.max(1e-12, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * rng());
}

// ─── Vectors ──────────────────────────────────────────────────────────────────
export function azElToDir(azDeg, elDeg) {
  const az = azDeg * D2R, el = elDeg * D2R;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)];
}
export function dirToAzEl(d) {
  const el = Math.asin(clamp(d[1], -1, 1)) * R2D;
  let az = Math.atan2(d[0], -d[2]) * R2D;
  if (az < 0) az += 360;
  return { az, el };
}
export function raDecToVec(raDeg, decDeg) {
  const ra = raDeg * D2R, dec = decDeg * D2R, c = Math.cos(dec);
  return [c * Math.cos(ra), c * Math.sin(ra), Math.sin(dec)];
}
export function vecToRaDec(v) {
  return { raDeg: mod360(Math.atan2(v[1], v[0]) * R2D), decDeg: Math.asin(clamp(v[2], -1, 1)) * R2D };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
/** Column-major 3×3 (three.js Matrix3 layout) times vector. */
export function mul3(m, v) {
  return [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2]
  ];
}
function matFromRows(r0, r1, r2) { return [r0[0], r1[0], r2[0], r0[1], r1[1], r2[1], r0[2], r1[2], r2[2]]; }
function matMul(a, b) { // column-major a·b
  const o = new Array(9);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
  return o;
}
export function angularDistanceDeg(a, b) { return Math.acos(clamp(dot(norm(a), norm(b)), -1, 1)) * R2D; }

// ─── The tower clock: real time, JST ──────────────────────────────────────────
export function julianDay(ms) { return ms / DAY_MS + 2440587.5; }
const daysJ2000 = (ms) => julianDay(ms) - 2451545.0;

/** Calendar parts of a moment in JST, plus the Aincrad day count. */
export function describeTime(ms) {
  const j = new Date(ms + OBSERVER.tzHours * 3600000);
  const hh = j.getUTCHours(), mm = j.getUTCMinutes(), ss = j.getUTCSeconds();
  const startOfYear = Date.UTC(j.getUTCFullYear(), 0, 1);
  const moon = moonPhaseAt(ms);
  return {
    ms,
    year: j.getUTCFullYear(), month: j.getUTCMonth() + 1, day: j.getUTCDate(),
    hh, mm, ss,
    hours: hh + mm / 60 + ss / 3600,
    tod: (hh + mm / 60 + ss / 3600) / 24,                    // 0 = JST midnight
    dayOfYear: Math.floor((j.getTime() - startOfYear) / DAY_MS) + 1,
    aincradDay: Math.floor((ms - AINCRAD_LAUNCH_MS) / DAY_MS) + 1,
    iso: `${j.getUTCFullYear()}-${String(j.getUTCMonth() + 1).padStart(2, '0')}-${String(j.getUTCDate()).padStart(2, '0')} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} JST`,
    moonPhase: moon.phase,                                   // 0 new · 0.25 first quarter · 0.5 full
    moonIllumination: moon.illumination
  };
}

/** ms of a JST wall-clock moment. */
export function jstToMs(year, month, day, hour = 0, minute = 0) {
  return Date.UTC(year, month - 1, day, hour, minute) - OBSERVER.tzHours * 3600000;
}
/** ms of JST midnight starting the day that contains `ms`. */
export function jstMidnight(ms) {
  const off = OBSERVER.tzHours * 3600000;
  return Math.floor((ms + off) / DAY_MS) * DAY_MS - off;
}
/** 12-24 00:00 to 12-26 24:00 JST, every year: the days the Christmas sleigh flies (sky-sleigh.js). */
export function isSleighDay(ms) {
  const j = new Date(ms + OBSERVER.tzHours * 3600000);
  return j.getUTCMonth() === 11 && j.getUTCDate() >= 24 && j.getUTCDate() <= 26;
}
/**
 * The nights with fireworks (sky-fireworks.js). `day(year)`: [month, day] whose midnight (JST) opens the show, null
 * for a year without one. `words(year)`: the greetings it writes, one after another; each a list of what one shell
 * writes, a character or a short word, at most six of them (LINE in sky-fireworks.js), and no greeting has to be there.
 * Another night needs no more than a line here; every character of it needs a picture in sky-fireworks-words.js. A
 * greeting that has more shells or a character without a picture is not written, and the test says which one it is.
 */
export const FIREWORK_SHOWS = [
  { id: 'new-year', day: () => [1, 1], words: (year) => [['HAPPY', 'NEW', 'YEAR', String(year)], ['新', '年', '快', '樂']] }
];
/** The show whose midnight is nearest to `ms`: { show, year, at }, `at` that midnight in ms. It looks through the calendar year of `ms` (JST), the one before and the one after; null if no show has a date in them. */
export function fireworksNear(ms, shows = FIREWORK_SHOWS) {
  const y = new Date(ms + OBSERVER.tzHours * 3600000).getUTCFullYear();
  let best = null;
  for (const show of shows) for (const year of [y - 1, y, y + 1]) {
    const d = show.day(year), at = d ? jstToMs(year, ...d) : NaN;
    if (!Number.isNaN(at - ms) && (!best || Math.abs(at - ms) < Math.abs(best.at - ms))) best = { show, year, at };
  }
  return best;
}
/** From five minutes before a show (to load it) to eleven minutes after it began: for the New Year, 12-31 23:55 to 01-01 00:11 JST. */
export function isFireworksTime(ms) {
  const n = fireworksNear(ms);
  return !!n && ms >= n.at - 300000 && ms < n.at + 660000;
}

/**
 * The one clock of the tower. By default it IS real time (every floor agrees without
 * talking to each other). Demos and dev tools may preview a moment or speed it up.
 */
export class AincradClock {
  constructor({ nowMs = Date.now } = {}) {
    this._nowMs = nowMs;
    this.speed = 1;          // preview speed multiplier
    this.following = true;   // true = real time
    this.ms = nowMs();
  }
  tick(dtSec) {
    if (this.following) this.ms = this._nowMs();
    else this.ms += dtSec * 1000 * this.speed;
    return this.ms;
  }
  sync() { this.following = true; this.speed = 1; return this.tick(0); }
  setMs(ms) { this.following = false; this.ms = ms; }
  /** Keep the JST date, set the JST hour (0–24). */
  setHours(h) { this.following = false; this.ms = jstMidnight(this.ms) + clamp(h, 0, 24) * 3600000; }
  setDate(year, month, day) { const h = describeTime(this.ms).hours; this.setMs(jstToMs(year, month, day) + h * 3600000); }
  setSpeed(mult) { this.following = false; this.speed = mult; }
  get time() { return describeTime(this.ms); }
}

// ─── Sun and moon (real, low precision: ~0.01° sun, ~0.3° moon) ───────────────
export function obliquityDeg(ms) { return 23.439 - 0.0000004 * daysJ2000(ms); }
function eclipticToEq(lonDeg, latDeg, epsDeg) {
  const l = lonDeg * D2R, b = latDeg * D2R, e = epsDeg * D2R;
  const x = Math.cos(b) * Math.cos(l), y = Math.cos(b) * Math.sin(l), z = Math.sin(b);
  return [x, y * Math.cos(e) - z * Math.sin(e), y * Math.sin(e) + z * Math.cos(e)];
}
export function sunEclipticLonDeg(ms) {
  const n = daysJ2000(ms);
  const L = 280.460 + 0.9856474 * n;
  const g = (357.528 + 0.9856003 * n) * D2R;
  return mod360(L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g));
}
/** Earth–sun distance, AU. */
export function sunDistanceAu(ms) {
  const g = (357.528 + 0.9856003 * daysJ2000(ms)) * D2R;
  return 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
}
/** Moon ecliptic longitude/latitude/distance: main terms of the lunar theory (Meeus ch. 47, truncated). */
export function moonEcliptic(ms) {
  const n = daysJ2000(ms);
  const Lp = 218.316 + 13.176396 * n;
  const Mp = (134.963 + 13.064993 * n) * D2R;
  const M = (357.529 + 0.98560028 * n) * D2R;
  const D = (297.850 + 12.190749 * n) * D2R;
  const F = (93.272 + 13.229350 * n) * D2R;
  const lon = Lp + 6.289 * Math.sin(Mp) + 1.274 * Math.sin(2 * D - Mp) + 0.658 * Math.sin(2 * D)
    + 0.214 * Math.sin(2 * Mp) - 0.186 * Math.sin(M) - 0.114 * Math.sin(2 * F);
  const lat = 5.128 * Math.sin(F) + 0.281 * Math.sin(Mp + F) + 0.278 * Math.sin(Mp - F);
  const distKm = 385000.56 - 20905.355 * Math.cos(Mp) - 3699.111 * Math.cos(2 * D - Mp) - 2955.968 * Math.cos(2 * D)
    - 569.925 * Math.cos(2 * Mp) + 48.888 * Math.cos(M) - 3.149 * Math.cos(2 * F) + 246.158 * Math.cos(2 * D - 2 * Mp)
    - 152.138 * Math.cos(2 * D - M - Mp) - 170.733 * Math.cos(2 * D + Mp) - 204.586 * Math.cos(2 * D - M)
    - 129.620 * Math.cos(Mp - M) + 108.743 * Math.cos(D) + 104.755 * Math.cos(Mp + M);
  return { lonDeg: mod360(lon), latDeg: lat, distKm };
}
export function moonPhaseAt(ms) {
  const elong = mod360(moonEcliptic(ms).lonDeg - sunEclipticLonDeg(ms));
  return { phase: elong / 360, illumination: 0.5 * (1 - Math.cos(elong * D2R)) };
}
/** Greenwich mean sidereal time, degrees. */
export function gmstDeg(ms) { return mod360(280.46061837 + 360.98564736629 * daysJ2000(ms)); }
export function lstDeg(ms, lonDeg = OBSERVER.lonDeg) { return mod360(gmstDeg(ms) + lonDeg); }

/**
 * Matrix (column-major 3×3) taking an equatorial unit vector to a three.js world
 * direction at the tower, for moment `ms`. Sun, moon and stars all go through it.
 */
export function celestialMatrix(ms, latDeg = OBSERVER.latDeg, lonDeg = OBSERVER.lonDeg) {
  const lst = lstDeg(ms, lonDeg) * D2R;
  const cL = Math.cos(lst), sL = Math.sin(lst);
  const p = latDeg * D2R, cp = Math.cos(p), sp = Math.sin(p);
  // rows: X(east) = [-sL, cL, 0], Y(up) = [cp·cL, cp·sL, sp], Z(south) = [sp·cL, sp·sL, -cp]
  return [-sL, cp * cL, sp * cL, cL, cp * sL, sp * sL, 0, sp, -cp];
}
export function eqToWorld(ms, eq) { return mul3(celestialMatrix(ms), eq); }
/** The tower-equatorial direction that stands at azimuth/elevation (degrees) at moment `ms` (inverse of eqToWorld). */
export function altAzToEq(azDeg, elDeg, ms) {
  const C = celestialMatrix(ms), d = azElToDir(azDeg, elDeg);
  return [C[0] * d[0] + C[1] * d[1] + C[2] * d[2], C[3] * d[0] + C[4] * d[1] + C[5] * d[2], C[6] * d[0] + C[7] * d[1] + C[8] * d[2]];
}

function sunGeoEq(ms) { return eclipticToEq(sunEclipticLonDeg(ms), 0, obliquityDeg(ms)); }
export function sunState(ms, observer = OBSERVER) {
  const eq = sunGeoEq(ms);
  const dir = mul3(celestialMatrix(ms, observer.latDeg, observer.lonDeg), eq);
  const distAu = sunDistanceAu(ms);
  return { eq, dir, ...dirToAzEl(dir), ...vecToRaDec(eq), distAu, radiusRad: SUN_SEMIDIAMETER_1AU / distAu };
}
/** The observer's position from Earth's centre (equatorial of date, Earth radii; IAU 1976 flattening). */
export function observerGeocentric(ms, observer = OBSERVER) {
  const u = Math.atan(0.99664719 * Math.tan(observer.latDeg * D2R));
  const lst = lstDeg(ms, observer.lonDeg) * D2R;
  return [Math.cos(u) * Math.cos(lst), Math.cos(u) * Math.sin(lst), 0.99664719 * Math.sin(u)];
}
/**
 * Moon state, topocentric (as seen from the tower, parallax up to ~1°). `forcePhase`
 * (0..1, dome only) puts the moon at that elongation from the sun (keeping its real
 * latitude), so the lit side stays physically right. Near an eclipse in the NASA table
 * the moon's place relative to the sun / Earth's shadow follows the table (see eclipses).
 */
export function moonState(ms, forcePhase = null, observer = OBSERVER) {
  const m = moonEcliptic(ms);
  let lon = m.lonDeg, phase;
  if (forcePhase != null) { lon = sunEclipticLonDeg(ms) + 360 * frac(forcePhase); phase = frac(forcePhase); }
  else phase = moonPhaseAt(ms).phase;
  let geoEq = eclipticToEq(lon, m.latDeg, obliquityDeg(ms));
  let eclipse = null;
  if (forcePhase == null) ({ eq: geoEq, eclipse } = eclipseCorrectedMoon(ms, geoEq));
  const O = observerGeocentric(ms, observer), k = m.distKm / EARTH_RADIUS_KM;
  const t = [geoEq[0] * k - O[0], geoEq[1] * k - O[1], geoEq[2] * k - O[2]];
  const topoDistKm = Math.hypot(t[0], t[1], t[2]) * EARTH_RADIUS_KM;
  const eq = norm(t);
  const dir = mul3(celestialMatrix(ms, observer.latDeg, observer.lonDeg), eq);
  return {
    eq, dir, ...dirToAzEl(dir), phase, illumination: 0.5 * (1 - Math.cos(TAU * phase)),
    geoEq, distKm: m.distKm, topoDistKm, radiusRad: Math.asin(MOON_RADIUS_KM / topoDistKm), eclipse
  };
}

// ─── Planets (v0.3) ───────────────────────────────────────────────────────────
/*
 * Where: Keplerian elements and their rates from JPL's "Approximate Positions of the Planets"
 * (E. M. Standish, table 1: J2000 ecliptic and equinox, fitted to 1800–2050; JPL gives errors up to
 * ~1′ for the inner planets and ~10′ for Jupiter and Saturn). Seen from Earth (the Earth–Moon
 * barycentre of the same table), allowing for light time, then turned to the equinox of date
 * (general precession in longitude) like the sun and moon. Like the sun and moon they are the real
 * ones — not SKY_TRANSFORM, so Venus never strays more than 47° from the sun — and they go through
 * the same celestialMatrix as the sun, moon and stars, so the tower's latitude, north, setNorth and
 * every floor's turn hold for them too. The stars behind them are Aincrad's own.
 * How bright: Mallama & Hilton (2018), "Computing apparent planetary magnitudes for The
 * Astronomical Almanac", Astronomy and Computing 25, 10–24:
 * V = 5·log10(r·Δ) + V(1, α), with the phase angle α, Saturn's rings by how far they are tilted
 * toward Earth and the sun, and Uranus by the latitudes it shows Earth and the sun. Left out:
 * Mars's small terms for its season and the side it turns to us. Checked against JPL Horizons in
 * scripts/test_sky_core.mjs: places within 1–3′ (Saturn 8′), magnitudes within 0.002 (Mars 0.07).
 */
// a (AU), e, I, L, ϖ (long. of perihelion), Ω (deg) at J2000, then their rates per Julian century
const PLANET_ELEMENTS = {
  mercury: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593,
    0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  venus: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255,
    0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0,
    0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
  mars: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891,
    0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909,
    -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448,
    -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503,
    -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574,
    0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]
};
/** The planets the sky draws, from the sun outward. */
export const PLANETS = Object.freeze(['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
/**
 * Fixed facts per planet: equatorial radius (km, IAU 2015), the pole of the ring plane / equator
 * (J2000 RA, Dec, IAU 2015) where the magnitude needs it, the oblateness for planetographic latitude,
 * and a typical B−V colour index (mean values commonly quoted from photometry).
 */
export const PLANET_FACTS = Object.freeze({
  mercury: { zh: '水星', radiusKm: 2440.53, bv: 0.93 },
  venus: { zh: '金星', radiusKm: 6051.8, bv: 0.82 },
  mars: { zh: '火星', radiusKm: 3396.19, bv: 1.36 },
  jupiter: { zh: '木星', radiusKm: 71492, bv: 0.83 },
  saturn: { zh: '土星', radiusKm: 60268, bv: 1.04, pole: [40.589, 83.537], flattening: 0.09796 },
  uranus: { zh: '天王星', radiusKm: 25559, bv: 0.56, pole: [257.311, -15.175], flattening: 0.0229 },
  neptune: { zh: '海王星', radiusKm: 24764, bv: 0.41 }
});
const LIGHT_DAYS_PER_AU = 499.004784 / 86400;
const OBLIQUITY_J2000 = 23.43928;

/** Heliocentric position (AU, J2000 ecliptic) of a planet, or 'earth' (the Earth–Moon barycentre). */
export function planetHeliocentric(name, ms) {
  const el = PLANET_ELEMENTS[name];
  if (!el) throw new Error(`unknown planet "${name}"`);
  const T = daysJ2000(ms) / 36525;
  const [a, e, I, L, w, O] = [0, 1, 2, 3, 4, 5].map((k) => el[k] + el[k + 6] * T);
  const M = (mod360(L - w + 180) - 180) * D2R;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const om = (w - O) * D2R, Om = O * D2R, i = I * D2R;
  const co = Math.cos(om), so = Math.sin(om), cO = Math.cos(Om), sO = Math.sin(Om), ci = Math.cos(i), si = Math.sin(i);
  return [
    (co * cO - so * sO * ci) * xp + (-so * cO - co * sO * ci) * yp,
    (co * sO + so * cO * ci) * xp + (-so * sO + co * cO * ci) * yp,
    so * si * xp + co * si * yp
  ];
}

const eclJ2000ToEq = (v) => {
  const e = OBLIQUITY_J2000 * D2R, c = Math.cos(e), s = Math.sin(e);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
};
// the latitude (deg) a planet with this pole shows toward `fromPlanet` (vector away from the planet)
function subLatitudeDeg(pole, fromPlanet, flattening = 0) {
  const p = raDecToVec(pole[0], pole[1]);
  const c = Math.asin(clamp(dot(p, norm(fromPlanet)), -1, 1));         // planetocentric
  return Math.atan(Math.tan(c) / ((1 - flattening) * (1 - flattening))) * R2D;   // planetographic
}

/**
 * Visual magnitude V(1, α) at 1 AU from the sun and from Earth (Mallama & Hilton 2018).
 * `o.ringDeg` (Saturn): the rings' tilt toward Earth and the sun; `o.subLatDeg` (Uranus): the mean
 * of the |latitudes| it shows Earth and the sun. Outside the angles seen from Earth the formulas
 * are held at their last valid value.
 */
export function planetAbsMagnitude(name, alphaDeg, o = {}) {
  const a = Math.max(0, alphaDeg);
  switch (name) {
    case 'mercury': {
      const x = clamp(a, 2, 170);
      return -0.613 + x * (6.3280e-2 + x * (-1.6336e-3 + x * (3.3644e-5 + x * (-3.4265e-7 + x * (1.6893e-9 + x * -3.0334e-12)))));
    }
    case 'venus': {
      const x = Math.min(a, 179);
      return x <= 163.7
        ? -4.384 + x * (-1.044e-3 + x * (3.687e-4 + x * (-2.814e-6 + x * 8.938e-9)))
        : 236.05828 + x * (-2.81914 + x * 8.39034e-3);
    }
    case 'mars':
      return a <= 50 ? -1.601 + a * (2.267e-2 - 1.302e-4 * a) : -0.367 + a * (-0.02573 + 3.445e-4 * a);
    case 'jupiter':
      return -9.395 + a * (-3.7e-4 + 6.16e-4 * a);   // α ≤ 12° from Earth
    case 'saturn': {
      const sb = Math.sin(clamp(o.ringDeg ?? 0, 0, 27) * D2R), x = Math.min(a, 6.5);
      return -8.914 - 1.825 * sb + 0.026 * x - 0.378 * sb * Math.exp(-2.25 * x);
    }
    // Uranus and Neptune: from Earth (α ≤ 3.1° / 1.9°) no phase effect; their phase terms are for spacecraft
    case 'uranus':
      return -7.110 - 8.4e-4 * (o.subLatDeg ?? 0);
    case 'neptune':
      return -7.00;   // since 2000 (it brightened from 1980 to 2000)
    default: throw new Error(`unknown planet "${name}"`);
  }
}

/**
 * One planet as seen from the tower (geocentric; a planet's parallax is under 0.01°).
 * `eq` / `dir` / `az` / `el` like sunState (true places: apparentBody adds refraction),
 * `distAu` (Δ, from Earth), `sunDistAu` (r), `phaseAngleDeg` (sun–planet–Earth), `illumination`
 * (lit share of the disc), `elongationDeg` (from the sun), `mag` (V), `diameterArcsec`,
 * and for Saturn `ringTiltDeg` (toward Earth, signed).
 */
export function planetState(name, ms, observer = OBSERVER) {
  if (!PLANET_FACTS[name]) throw new Error(`unknown planet "${name}"`);
  const earth = planetHeliocentric('earth', ms);
  let tau = 0, P, g;
  for (let k = 0; k < 3; k++) {                                          // light time
    P = planetHeliocentric(name, ms - tau * DAY_MS);
    g = [P[0] - earth[0], P[1] - earth[1], P[2] - earth[2]];
    tau = Math.hypot(g[0], g[1], g[2]) * LIGHT_DAYS_PER_AU;
  }
  const delta = Math.hypot(g[0], g[1], g[2]), r = Math.hypot(P[0], P[1], P[2]);
  const alpha = Math.acos(clamp(dot(P, g) / (r * delta), -1, 1)) * R2D;
  // to the equinox of date: general precession in longitude (IAU 2006, p_A), turning about the ecliptic pole
  const T = daysJ2000(ms) / 36525, pa = (5028.796195 * T + 1.1054348 * T * T) / 3600 * D2R;
  const gd = [g[0] * Math.cos(pa) - g[1] * Math.sin(pa), g[0] * Math.sin(pa) + g[1] * Math.cos(pa), g[2]];
  const e = obliquityDeg(ms) * D2R;
  const eq = norm([gd[0], gd[1] * Math.cos(e) - gd[2] * Math.sin(e), gd[1] * Math.sin(e) + gd[2] * Math.cos(e)]);
  const dir = mul3(celestialMatrix(ms, observer.latDeg, observer.lonDeg), eq);
  const f = PLANET_FACTS[name], extra = {};
  let ringTiltDeg = null;
  if (f.pole) {
    const toEarth = eclJ2000ToEq([-g[0], -g[1], -g[2]]), toSun = eclJ2000ToEq([-P[0], -P[1], -P[2]]);
    const bE = subLatitudeDeg(f.pole, toEarth, name === 'saturn' ? 0 : f.flattening);
    const bS = subLatitudeDeg(f.pole, toSun, name === 'saturn' ? 0 : f.flattening);
    if (name === 'saturn') {
      ringTiltDeg = bE;
      // the lit face of the rings is the one turned to the sun: seen from the other side they are dark
      extra.ringDeg = bE * bS > 0 ? Math.sqrt(bE * bS) : 0;
    } else extra.subLatDeg = (Math.abs(bE) + Math.abs(bS)) / 2;
  }
  const mag = 5 * Math.log10(r * delta) + planetAbsMagnitude(name, alpha, extra);
  const sun = sunGeoEq(ms);
  return {
    name, zh: f.zh, eq, dir, ...dirToAzEl(dir), ...vecToRaDec(eq),
    distAu: delta, sunDistAu: r, phaseAngleDeg: alpha, illumination: (1 + Math.cos(alpha * D2R)) / 2,
    elongationDeg: angularDistanceDeg(eq, sun), mag,
    diameterArcsec: 2 * f.radiusKm / (delta * AU_KM) * 206264.806, ringTiltDeg
  };
}
/** All of PLANETS at moment `ms`. */
export function planetsState(ms, observer = OBSERVER) { return PLANETS.map((n) => planetState(n, ms, observer)); }

// ─── Atmospheric refraction (v0.3) ───────────────────────────────────────────
/*
 * Air bends light toward the vertical, so the sun, moon and stars stand a little higher than their
 * true (geometric) places: ~34′ (0.57°) on the horizon, ~10′ at 5°, ~1′ at 45°, nothing at the
 * zenith. The sun therefore rises a few minutes earlier and sets as much later, and a disc on the
 * horizon looks squashed: its lower edge is lifted ~5′ more than its upper edge.
 *   true → apparent, Sæmundsson (1986):  R = 1.02 / tan(h + 10.3 / (h + 5.11))  arcmin, h in degrees
 *   apparent → true, Bennett (1982):     R = 1 / tan(h₀ + 7.31 / (h₀ + 4.4))   arcmin
 *   both × (P / 1010 hPa) · (283 K / T)  (Meeus, Astronomical Algorithms, 2nd ed., ch. 16)
 * P and T come from the standard atmosphere (ICAO / ISA) at the altitude the sky is drawn for
 * (atmosphereAltitudeM), so a higher floor sees less of it. The formulas are for the horizon of an
 * observer near the ground: below −1° (only an elevated observer can see there) the correction is
 * held at its −1° value. Eclipse geometry (eclipseState) stays geometric; only what is drawn and
 * the floor light are refracted.
 */
/** Refraction scale (P / 1010 hPa) · (283 K / T) of the standard atmosphere at `altitudeM` (1 ≈ sea level, 10 °C). */
export function refractionScale(altitudeM = 0) {
  const h = clamp(altitudeM, 0, 50000);
  let T, P;
  if (h <= 11000) { T = 288.15 - 0.0065 * h; P = 1013.25 * Math.pow(T / 288.15, 5.25588); }
  else { T = 216.65; P = 226.32 * Math.exp(-(h - 11000) / 6341.6); }   // lower stratosphere, isothermal
  return (P / 1010) * (283 / T);
}
/** Refraction (degrees) of a body at true elevation `elDeg` (Sæmundsson): apparent = true + this. */
export function refractionDeg(elDeg, altitudeM = 0) {
  const h = Math.max(elDeg, -1);
  return Math.max(0, 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * D2R)) / 60 * refractionScale(altitudeM);
}
/** Refraction (degrees) to take off an apparent elevation (Bennett): true = apparent − this. */
export function unrefractionDeg(apparentElDeg, altitudeM = 0) {
  const h = Math.max(apparentElDeg, -1);
  return Math.max(0, 1 / Math.tan((h + 7.31 / (h + 4.4)) * D2R)) / 60 * refractionScale(altitudeM);
}
/** A world direction lifted by refraction (true → apparent); azimuth unchanged. */
export function refractDir(dir, altitudeM = 0) {
  const { az, el } = dirToAzEl(dir);
  return azElToDir(az, el + refractionDeg(el, altitudeM));
}
/**
 * A sun or moon state (sunState / moonState) as it is seen: dir, az and el refracted; the true values
 * kept in trueDir and trueEl. Everything else (eq, radius, phase, eclipse) is unchanged.
 */
export function apparentBody(body, altitudeM = 0) {
  const dir = refractDir(body.dir, altitudeM);
  return { ...body, dir, ...dirToAzEl(dir), trueDir: body.dir, trueEl: body.el };
}

// ─── Eclipses: NASA's published tables, seen from the tower ──────────────────
/*
 * data/eclipses.json holds NASA's Five Millennium Catalogs of solar and lunar eclipses for
 * 2001–2100 (Fred Espenak, NASA GSFC; see CREDITS.md): global data only — when greatest
 * eclipse happens (TD), gamma (how far the moon passes from the sun–moon axis / Earth's
 * shadow axis, in Earth radii) and magnitudes. The low-precision moon above is ~0.3° off,
 * too much for an eclipse, so within ±ECLIPSE_WINDOW_H of a catalogued eclipse the moon's
 * geocentric place relative to the sun (solar) or to Earth's shadow (lunar) is replaced by
 * the table's track: closest approach gamma at the table's instant, moving at the moon's
 * real relative speed. Parallax then gives what the tower itself sees (a solar eclipse is
 * local: partial, annular, total or nothing). Outside the windows nothing is ever eclipsed,
 * so no eclipse appears that NASA does not list.
 */
export const ECLIPSE_WINDOW_H = Object.freeze([4, 6]);   // table track in full / faded out by (hours from greatest eclipse)
const DANJON_K = 1.01008;   // Earth's shadow enlarged by 1/85 (Danjon, as in NASA's lunar canon) × 0.99834 for flattening
export const UMBRA_BRIGHTNESS = 0.04;   // look of the totally eclipsed moon relative to full (a dim copper disc)
const ECL = { solar: [], lunar: [], acknowledgment: null, source: null };

/** Install the eclipse table (the JSON of data/eclipses.json). */
export function setEclipseTable(json) {
  const parse = (sec, kind) => (sec?.rows || []).map((r) => {
    const o = { kind };
    sec.fields.forEach((f, i) => { o[f] = r[i]; });
    const [y, mo, d] = o.date.split('-').map(Number);
    const [hh, mm, ss] = o.tdGreatest.split(':').map(Number);
    o.utMs = Date.UTC(y, mo - 1, d, hh, mm, ss) - o.deltaT_s * 1000;   // UT = TD − ΔT
    return o;
  }).sort((a, b) => a.utMs - b.utMs);
  ECL.solar = parse(json.solar, 'solar');
  ECL.lunar = parse(json.lunar, 'lunar');
  ECL.acknowledgment = json.acknowledgment || null;
  ECL.source = json.source || null;
  return ECL;
}
export async function loadEclipseTable(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`eclipse table ${url}: HTTP ${res.status}`);
  return setEclipseTable(await res.json());
}
export function eclipseTableInfo() {
  const all = [...ECL.solar, ...ECL.lunar];
  return { solar: ECL.solar.length, lunar: ECL.lunar.length, acknowledgment: ECL.acknowledgment, source: ECL.source,
    fromMs: all.length ? Math.min(...all.map((e) => e.utMs)) : null, toMs: all.length ? Math.max(...all.map((e) => e.utMs)) : null };
}
function nearestIn(list, ms) {
  let lo = 0, hi = list.length - 1;
  if (hi < 0) return null;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].utMs < ms) lo = mid + 1; else hi = mid; }
  const a = list[lo], b = list[lo - 1];
  return b && Math.abs(b.utMs - ms) < Math.abs(a.utMs - ms) ? b : a;
}
/** Catalogued eclipses with greatest eclipse in [fromMs, toMs]; kind 'solar' | 'lunar' | 'both'. */
export function eclipsesBetween(fromMs, toMs, kind = 'both') {
  const pick = kind === 'both' ? [...ECL.solar, ...ECL.lunar] : ECL[kind] || [];
  return pick.filter((e) => e.utMs >= fromMs && e.utMs <= toMs).sort((a, b) => a.utMs - b.utMs);
}
/**
 * The next catalogued eclipse whose greatest eclipse is at or after `ms`.
 * visible: the tower sees some of it · atMax: the sun/moon is up at greatest eclipse
 * umbral: skip penumbral-only lunar eclipses (hard to notice)
 */
export function nextEclipse(ms, { kind = 'both', visible = false, atMax = false, umbral = false } = {}) {
  for (const e of eclipsesBetween(ms, Infinity, kind)) {
    if (umbral && e.kind === 'lunar' && e.type[0] === 'N') continue;
    if (!visible && !atMax) return e;
    const c = eclipseCircumstances(e);
    if (visible && !c.visible) continue;
    if (atMax && !(c.altDeg > 0)) continue;
    return e;
  }
  return null;
}

function tangentBasis(c) {
  const e = norm(cross([0, 0, 1], c));
  return { c, e, n: cross(c, e) };
}
function toPlane(b, v) { const k = dot(v, b.c); return [dot(v, b.e) / k, dot(v, b.n) / k]; }
function fromPlane(b, x, y) { return norm([b.c[0] + x * b.e[0] + y * b.n[0], b.c[1] + x * b.e[1] + y * b.n[1], b.c[2] + x * b.e[2] + y * b.n[2]]); }
function eclipseCentre(ms, kind) { const s = sunGeoEq(ms); return kind === 'solar' ? s : [-s[0], -s[1], -s[2]]; }
function rawMoonGeoEq(ms) { const m = moonEcliptic(ms); return eclipticToEq(m.lonDeg, m.latDeg, obliquityDeg(ms)); }

/** The table's track (geocentric, radians in the plane tangent to the sun or the shadow axis). */
function eclipseTrack(e) {
  if (e._track) return e._track;
  const h = 600000;
  const rel = (t) => toPlane(tangentBasis(eclipseCentre(t, e.kind)), rawMoonGeoEq(t));
  const a = rel(e.utMs - h), b = rel(e.utMs + h);
  const v = [(b[0] - a[0]) / (2 * h), (b[1] - a[1]) / (2 * h)];
  const speed = Math.hypot(v[0], v[1]);
  const u = [v[0] / speed, v[1] / speed];
  const side = u[0] >= 0 ? [-u[1], u[0]] : [u[1], -u[0]];          // the normal on the north side
  const dist = moonEcliptic(e.utMs).distKm;
  const g = e.kind === 'solar'
    ? e.gamma * EARTH_RADIUS_KM * (1 / dist - 1 / (sunDistanceAu(e.utMs) * AU_KM))   // axis offset at Earth → sun–moon separation
    : e.gamma * EARTH_RADIUS_KM / dist;                                              // moon's offset from the shadow axis
  e._track = { u, side: side[1] >= 0 ? side : [-side[0], -side[1]], speed, g };
  return e._track;
}
function eclipseCorrectedMoon(ms, geoEq) {
  for (const kind of ['solar', 'lunar']) {
    const e = nearestIn(ECL[kind], ms);
    if (!e) continue;
    const dh = Math.abs(ms - e.utMs) / 3600000;
    if (dh >= ECLIPSE_WINDOW_H[1]) continue;
    const w = dh <= ECLIPSE_WINDOW_H[0] ? 1 : 1 - smoothstep01((dh - ECLIPSE_WINDOW_H[0]) / (ECLIPSE_WINDOW_H[1] - ECLIPSE_WINDOW_H[0]));
    const tr = eclipseTrack(e), b = tangentBasis(eclipseCentre(ms, kind));
    const m = toPlane(b, geoEq), s = tr.speed * (ms - e.utMs);
    const tx = tr.g * tr.side[0] + s * tr.u[0], ty = tr.g * tr.side[1] + s * tr.u[1];
    return { eq: fromPlane(b, m[0] + w * (tx - m[0]), m[1] + w * (ty - m[1])), eclipse: { entry: e, weight: w } };
  }
  return { eq: geoEq, eclipse: null };
}
function smoothstep01(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
/** Area of the overlap of two discs (radii r1, r2, centres d apart). */
function discOverlap(r1, r2, d) {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
  const a = Math.acos(clamp((d * d + r1 * r1 - r2 * r2) / (2 * d * r1), -1, 1));
  const b = Math.acos(clamp((d * d + r2 * r2 - r1 * r1) / (2 * d * r2), -1, 1));
  return r1 * r1 * (a - Math.sin(2 * a) / 2) + r2 * r2 * (b - Math.sin(2 * b) / 2);
}
/** Brightness of a point on the moon at angular distance d from the shadow axis (1 = uneclipsed). */
export function lunarShadowBrightness(d, umbraRad, penumbraRad) {
  if (d >= penumbraRad) return 1;
  if (d > umbraRad) {   // share of the sun's disc still visible from there (Earth's limb ≈ straight edge)
    const h = 2 * (d - umbraRad) / (penumbraRad - umbraRad) - 1;
    const seen = (Math.acos(-h) + h * Math.sqrt(Math.max(0, 1 - h * h))) / Math.PI;
    return seen + UMBRA_BRIGHTNESS * (1 - seen);   // plus the light Earth's atmosphere bends in
  }
  return UMBRA_BRIGHTNESS * (0.2 + 0.8 * (d / umbraRad) ** 2);
}

/**
 * What the observer sees of an eclipse at one moment, from sun/moon states of the same
 * moment and place (sunState/moonState). Returns null when no catalogued eclipse is near.
 *   solar: { magnitude, obscuration, sunVisible (0..1 of the disc's light), local: 'partial'|'annular'|'total'|'none' }
 *   lunar: { shadowEq (apparent centre of Earth's shadow), umbraRad, penumbraRad (apparent),
 *            umbralMagnitude, penumbralMagnitude, moonBrightness (0..1, disc average), phase }
 */
export function eclipseState(sun, moon) {
  const ecl = moon.eclipse;
  if (!ecl) return null;
  const e = ecl.entry, w = ecl.weight;
  if (e.kind === 'solar') {
    const rs = sun.radiusRad, rm = moon.radiusRad;
    const sep = Math.acos(clamp(dot(sun.eq, moon.eq), -1, 1));
    const cover = discOverlap(rs, rm, sep) / (Math.PI * rs * rs);
    let local = 'none';
    if (cover > 0) local = sep <= rm - rs ? 'total' : sep <= rs - rm ? 'annular' : 'partial';
    // fraction of the sun's diameter covered; for a central (total/annular) view, the ratio of diameters
    const magnitude = local === 'total' || local === 'annular' ? rm / rs : Math.max(0, (rs + rm - sep) / (2 * rs));
    const sunVisible = 1 - cover * w;
    return { kind: 'solar', entry: e, weight: w, solar: { magnitude, obscuration: cover, sunVisible, local, sepRad: sep } };
  }
  // lunar: everything on the moon is geocentric geometry; the observer only sees it shifted/scaled by parallax
  const k = moon.distKm / moon.topoDistKm;
  const piM = Math.asin(EARTH_RADIUS_KM / moon.distKm);
  const s = SUN_SEMIDIAMETER_1AU / sun.distAu, piS = SUN_PARALLAX_1AU / sun.distAu;
  const umbra = DANJON_K * piM + piS - s, pen = DANJON_K * piM + piS + s;
  const rm0 = Math.asin(MOON_RADIUS_KM / moon.distKm);
  const axis = [-sun.eq[0], -sun.eq[1], -sun.eq[2]];
  const bGeo = tangentBasis(moon.geoEq);
  const off = toPlane(bGeo, axis);                                  // shadow centre relative to the moon's centre
  const d0 = Math.hypot(off[0], off[1]);
  const shadowEq = fromPlane(tangentBasis(moon.eq), off[0] * k, off[1] * k);
  let sum = 0, n = 0;                                               // disc-average brightness, for light and glow
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const x = i / 3.5, y = j / 3.5;
    if (x * x + y * y > 1) continue;
    sum += lunarShadowBrightness(Math.hypot(x * rm0 - off[0], y * rm0 - off[1]), umbra, pen); n++;
  }
  const moonBrightness = 1 - w * (1 - sum / n);
  const um = (umbra + rm0 - d0) / (2 * rm0), pm = (pen + rm0 - d0) / (2 * rm0);
  const phase = um >= 1 ? 'total' : um > 0 ? 'partial' : pm > 0 ? 'penumbral' : 'none';
  return {
    kind: 'lunar', entry: e, weight: w,
    lunar: { shadowEq, umbraRad: umbra * k, penumbraRad: pen * k, umbralMagnitude: um, penumbralMagnitude: pm, moonBrightness, phase }
  };
}

/**
 * Contacts and greatest eclipse of a catalogued eclipse as the tower (or `observer`) sees it,
 * found by stepping the same geometry the sky draws. Times are UT epoch ms.
 *   { visible, start, max, end, totalStart, totalEnd, magnitude, local/phase, sunAltDeg|moonAltDeg at max }
 */
export function eclipseCircumstances(e, observer = OBSERVER) {
  const key = `${observer.latDeg},${observer.lonDeg}`;
  e._circ = e._circ || {};
  if (e._circ[key]) return e._circ[key];
  const at = (t) => { const sun = sunState(t, observer), moon = moonState(t, null, observer); return { t, sun, moon, ecl: eclipseState(sun, moon) }; };
  const span = 4 * 3600000, step = 60000;
  let start = null, end = null, max = null, best = -1, totalStart = null, totalEnd = null, prevIn = false, prevTot = false;
  for (let t = e.utMs - span; t <= e.utMs + span; t += step) {
    const s = at(t);
    const x = s.ecl?.[e.kind];
    if (!x) continue;
    const mag = e.kind === 'solar' ? x.magnitude : Math.max(x.umbralMagnitude, x.penumbralMagnitude - 1);
    const inside = e.kind === 'solar' ? x.obscuration > 0 : x.penumbralMagnitude > 0;
    const tot = e.kind === 'solar' ? x.local === 'total' || x.local === 'annular' : x.umbralMagnitude >= 1;
    if (inside && !prevIn) start = t;
    if (!inside && prevIn) end = t;
    if (tot && !prevTot) totalStart = t;
    if (!tot && prevTot) totalEnd = t;
    prevIn = inside; prevTot = tot;
    if (inside && mag > best) { best = mag; max = s; }
  }
  const out = { visible: false, start, end, totalStart, totalEnd, max: max ? max.t : null };
  if (max) {
    const body = e.kind === 'solar' ? max.sun : max.moon;
    const above = (t) => (e.kind === 'solar' ? sunState(t, observer) : moonState(t, null, observer)).el > -0.3;
    out.altDeg = body.el;
    out.visible = above(max.t) || (start != null && above(start)) || (end != null && above(end));
    if (e.kind === 'solar') { out.magnitude = max.ecl.solar.magnitude; out.obscuration = max.ecl.solar.obscuration; out.local = max.ecl.solar.local; }
    else { out.umbralMagnitude = max.ecl.lunar.umbralMagnitude; out.penumbralMagnitude = max.ecl.lunar.penumbralMagnitude; out.phase = max.ecl.lunar.phase; }
  }
  e._circ[key] = out;
  return out;
}

// ─── The star field: real catalogue, turned into "another world's sky" ────────
/**
 * Fixed tower-wide transform of the real catalogue (rotation + mirror), chosen so that:
 *   1. a bright, deep-red real star sits on the north celestial pole — Floor 80's 紅玉星
 *      (its constellation draft). Chosen: HR 6134 (Antares, V 0.96, B−V 1.83). It never moves; from the
 *      tower it stands due north at 35° elevation.
 *   2. a real four-star asterism with an empty interior culminates due south at about
 *      31° at 21:00 JST on the tower's anniversary (11-06) — Floor 80's 空白名板.
 *      Chosen: HR 8781, 8775, 15, 39 (the Great Square). Its transformed declination is
 *      −24°, i.e. 31° high at culmination from 35° N.
 *   3. a mirror, so familiar asterisms come out reversed and in unfamiliar places.
 *      With Antares at the pole, Earth's Orion lands near the hidden south pole.
 * Anchor coordinates are J2000 (BSC5); precession is ignored (≈0.36° since 2000).
 */
/**
 * The tower's pole star. Its NAME is shared tower-wide: no floor renames it or puts it into its
 * own constellation under another name (legends may mention it, by this name). Every other star
 * and constellation is named freely by each floor. The name is original to this project, echoing
 * the canon Floor 100 "Ruby Palace" (紅玉宮; fandom 〈Ruby Palace〉, citing light novel vol. 1
 * ch. 22, 24); the maintainer approved it in RFC #305 (issuecomment-7774665990, 2026-12-16).
 */
export const POLE_STAR = Object.freeze({
  hr: 6134,
  name: Object.freeze({ zh: '紅玉星', en: 'the Ruby Star' }),
  provisional: false
});

export const SKY_TRANSFORM_SPEC = Object.freeze({
  poleStar: { hr: POLE_STAR.hr, raDeg: 247.3519, decDeg: -26.4320 },
  referenceAsterism: [
    { hr: 8781, raDeg: 346.1902, decDeg: 15.2053 },
    { hr: 8775, raDeg: 345.9436, decDeg: 28.0828 },
    { hr: 15, raDeg: 2.0969, decDeg: 29.0905 },
    { hr: 39, raDeg: 3.3090, decDeg: 15.1836 }
  ],
  referenceCulmination: { month: 11, day: 6, hour: 21, minute: 0, year: 2022 },
  mirror: true
});

function buildSkyTransform(spec) {
  const p = raDecToVec(spec.poleStar.raDeg, spec.poleStar.decDeg);
  const e1 = norm(cross([0, 0, 1], p));
  const e2 = cross(p, e1);
  const A = matFromRows(e1, e2, p);                         // pole star → +z
  const M = spec.mirror ? [1, 0, 0, 0, -1, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const MA = matMul(M, A);
  let c = [0, 0, 0];
  for (const s of spec.referenceAsterism) { const v = raDecToVec(s.raDeg, s.decDeg); c = [c[0] + v[0], c[1] + v[1], c[2] + v[2]]; }
  const cm = mul3(MA, norm(c));
  const rc = spec.referenceCulmination;
  const target = lstDeg(jstToMs(rc.year, rc.month, rc.day, rc.hour, rc.minute)) * D2R; // RA on the meridian then
  const th = target - Math.atan2(cm[1], cm[0]);
  const R = [Math.cos(th), Math.sin(th), 0, -Math.sin(th), Math.cos(th), 0, 0, 0, 1];
  return matMul(R, MA);
}
/** Real J2000 equatorial → tower equatorial. Apply to stars, the Milky Way frame and asterisms. */
export const SKY_TRANSFORM = Object.freeze(buildSkyTransform(SKY_TRANSFORM_SPEC));
export const IDENTITY3 = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);
/** 'aincrad' (default) or 'earth' (the untouched real sky, for comparison). */
export function skyTransformFor(mode = 'aincrad') { return mode === 'earth' ? IDENTITY3 : SKY_TRANSFORM; }

/** Real galactic north pole and centre (J2000), before the transform. */
export const GALACTIC_POLE = { raDeg: 192.859, decDeg: 27.128 };
export const GALACTIC_CENTER = { raDeg: 266.405, decDeg: -28.936 };

/** B−V colour index → black-body temperature (Ballesteros 2012). */
export function bvToKelvin(bv) { return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)); }
/** Kelvin → linear RGB (Tanner Helland fit, then sRGB → linear), max channel = 1. */
export function kelvinToLinearRGB(k) {
  const t = k / 100;
  let r, g, b;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
  const lin = (c) => { const x = clamp(c, 0, 255) / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const out = [lin(r), lin(g), lin(b)];
  const m = Math.max(...out);
  return out.map((c) => c / m);
}
/** Linear HDR brightness of a star of magnitude m (m 6.5 → 0.05, m 0 → 4.5). */
export function starLuminance(m) { return 0.05 * Math.pow(10, -0.3 * (m - 6.5)); }
/** Point size in px at 720p (never below 1.6 px: faint stars dim, they don't shrink). */
export function starSizePx(m) { return clamp(1.6 + 0.55 * (4.5 - m), 1.6, 4.8); }

/**
 * Binary star file (docs/shared/sky/data/bsc5.bin), little-endian:
 *   'BSC1' · uint32 count · count × { uint16 HR · uint16 RA·65536/360 · int16 Dec·32767/90 ·
 *                                     int16 V·100 · int16 (B−V)·1000 (−32768 = unknown) }
 * Real, untransformed J2000 data. See CREDITS.md.
 */
export function parseStarFile(buffer) {
  const dv = new DataView(buffer);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'BSC1') throw new Error(`star file: bad magic "${magic}"`);
  const n = dv.getUint32(4, true);
  const hr = new Uint16Array(n), ra = new Float32Array(n), dec = new Float32Array(n), mag = new Float32Array(n), bv = new Float32Array(n);
  for (let i = 0, o = 8; i < n; i++, o += 10) {
    hr[i] = dv.getUint16(o, true);
    ra[i] = (dv.getUint16(o + 2, true) * 360) / 65536;
    dec[i] = (dv.getInt16(o + 4, true) * 90) / 32767;
    mag[i] = dv.getInt16(o + 6, true) / 100;
    const b = dv.getInt16(o + 8, true);
    bv[i] = b === -32768 ? NaN : b / 1000;
  }
  return { source: 'BSC5', count: n, hr, ra, dec, mag, bv };
}

let rawCatalog = null;
/** Load the real catalogue once (browser or Node 18+). Falls back to null on failure. */
export async function loadStarCatalog(url) {
  if (rawCatalog) return rawCatalog;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    rawCatalog = parseStarFile(await res.arrayBuffer());
  } catch (e) {
    if (typeof console !== 'undefined') console.warn('[sky] star catalogue unavailable, using the procedural fallback:', e.message);
    rawCatalog = null;
  }
  return rawCatalog;
}
export function setStarCatalog(raw) { rawCatalog = raw; }
/** True once the real catalogue is loaded (until then getStarCatalog() gives the procedural stand-in). */
export function hasStarCatalog() { return !!rawCatalog; }

/** Deterministic stand-in with real-sky statistics, used only if the data file is missing. */
export function proceduralCatalog({ seed = 0xa1c2ad00, count = 4000 } = {}) {
  const rng = mulberry32(seed);
  const hr = new Uint16Array(count), ra = new Float32Array(count), dec = new Float32Array(count), mag = new Float32Array(count), bv = new Float32Array(count);
  const a = Math.pow(10, -0.5), b = Math.pow(10, 3.25);
  for (let i = 0; i < count; i++) {
    hr[i] = 0;
    ra[i] = 360 * rng();
    dec[i] = Math.asin(2 * rng() - 1) * R2D;
    mag[i] = 2 * Math.log10(a + rng() * (b - a));
    bv[i] = clamp(0.62 + 0.38 * gaussian(rng), -0.3, 1.85);
  }
  return { source: 'procedural', count, hr, ra, dec, mag, bv };
}

const catalogCache = new Map();
/**
 * The tower star catalogue, ready to draw: positions are TOWER equatorial unit vectors
 * (transform applied) — rotate them with celestialMatrix(ms) like the sun and moon.
 * @param {{mode?: 'aincrad'|'earth'}} o
 */
export function getStarCatalog({ mode = 'aincrad' } = {}) {
  const raw = rawCatalog || proceduralCatalog();
  const key = `${raw.source}:${raw.count}:${mode}`;
  if (catalogCache.has(key)) return catalogCache.get(key);
  const T = skyTransformFor(mode);
  const n = raw.count;
  const pos = new Float32Array(n * 3), rgb = new Float32Array(n * 3), twinkle = new Float32Array(n * 2);
  const byHr = new Map();
  for (let i = 0; i < n; i++) {
    const v = mul3(T, raDecToVec(raw.ra[i], raw.dec[i]));
    pos.set(v, i * 3);
    const b = Number.isNaN(raw.bv[i]) ? 0.6 : raw.bv[i];
    const col = kelvinToLinearRGB(bvToKelvin(clamp(b, -0.4, 2.0)));
    const sat = raw.mag[i] < 2.5 ? 0.7 : 0.35;             // the eye sees little colour in faint stars
    for (let k = 0; k < 3; k++) rgb[i * 3 + k] = 1 + (col[k] - 1) * sat;
    twinkle[i * 2] = 2.0 + 3.5 * hash01(i, 1);
    twinkle[i * 2 + 1] = TAU * hash01(i, 2);
    if (raw.hr[i]) byHr.set(raw.hr[i], i);
  }
  const cat = { source: raw.source, mode, count: n, total: n, pos, mag: raw.mag, bv: raw.bv, hr: raw.hr, rgb, twinkle, byHr, transform: T };
  catalogCache.set(key, cat);
  return cat;
}

/** Index of a star by Bright Star (HR) number, or −1. */
export function starIndexByHr(cat, hr) { return cat.byHr.has(hr) ? cat.byHr.get(hr) : -1; }

/** Everything about one catalogue star at a moment: tower RA/Dec, az/el, magnitude, colour. */
export function starInfo(cat, hr, ms = null) {
  const i = starIndexByHr(cat, hr);
  if (i < 0) return null;
  const eq = [cat.pos[i * 3], cat.pos[i * 3 + 1], cat.pos[i * 3 + 2]];
  const out = { hr, index: i, mag: cat.mag[i], bv: cat.bv[i], eq, ...vecToRaDec(eq) };
  if (ms != null) Object.assign(out, dirToAzEl(eqToWorld(ms, eq)));
  return out;
}

/** Stars within `radiusDeg` of a tower-equatorial direction, brightest first. For picking constellation stars. */
export function starsNear(cat, eq, radiusDeg, maxMag = 4.5) {
  const c = Math.cos(radiusDeg * D2R), out = [];
  for (let i = 0; i < cat.count; i++) {
    if (cat.mag[i] > maxMag) continue;
    const d = cat.pos[i * 3] * eq[0] + cat.pos[i * 3 + 1] * eq[1] + cat.pos[i * 3 + 2] * eq[2];
    if (d >= c) out.push({ hr: cat.hr[i], index: i, mag: cat.mag[i], bv: cat.bv[i], distDeg: Math.acos(clamp(d, -1, 1)) * R2D });
  }
  return out.sort((a, b) => a.mag - b.mag);
}

/**
 * A constellation = shared positions (real catalogue stars, by HR number) + a floor's own
 * names, lines and lore. The sky only needs the HR numbers and the lines.
 *   { id, floor, name: {zh, en}, stars: [{ hr, name }], lines: [[0,1], …] }
 * Returns the definition with resolved indices and tower-equatorial positions, or the
 * list of HR numbers it could not find.
 */
export function resolveConstellation(cat, def) {
  const missing = [], warnings = [];
  const isPole = def.ref === 'POLE_STAR';
  const stars = def.stars.map((s0) => {
    let s = s0;
    if (s.ref === 'POLE_STAR') s = { ...s, hr: POLE_STAR.hr, name: POLE_STAR.name.zh };
    else if (s.hr === POLE_STAR.hr) {
      // the pole star keeps its shared name everywhere
      if (s.name && s.name !== POLE_STAR.name.zh) warnings.push(`HR ${POLE_STAR.hr} is the tower's pole star (${POLE_STAR.name.zh}); its name is shared, "${s.name}" is not allowed`);
      s = { ...s, name: POLE_STAR.name.zh };
    }
    const info = starInfo(cat, s.hr);
    if (!info) missing.push(s.hr);
    return { ...s, ...(info || {}) };
  });
  const name = isPole ? POLE_STAR.name : def.name;
  if (isPole && def.name && (def.name.zh !== POLE_STAR.name.zh)) warnings.push(`a POLE_STAR entry takes the shared name ${POLE_STAR.name.zh}`);
  return { ...def, name, stars, missing, warnings, ok: missing.length === 0 && warnings.length === 0 };
}
/** az/el of every star of a resolved constellation at moment `ms`. */
export function constellationAltAz(con, ms) {
  const C = celestialMatrix(ms);
  return con.stars.map((s) => (s.eq ? { name: s.name, hr: s.hr, ...dirToAzEl(mul3(C, s.eq)) } : null));
}
/** Next upper culmination (due south crossing) of a tower-equatorial direction after `ms`. */
export function nextCulminationMs(eq, ms) {
  const ra = vecToRaDec(eq).raDeg;
  const ha = mod360(lstDeg(ms) - ra);                     // hour angle now, degrees west
  return ms + ((360 - ha) % 360) / 360.98564736629 * DAY_MS;
}

/** Simple statistics of the catalogue (counts per magnitude; nearest-neighbour ratio). */
export function starStats(cat = getStarCatalog(), maxMag = 99) {
  const idx = [];
  for (let i = 0; i < cat.count; i++) if (cat.mag[i] <= maxMag) idx.push(i);
  const P = cat.pos;
  let sumNN = 0;
  for (const i of idx) {
    let best = -2;
    for (const j of idx) {
      if (j === i) continue;
      const d = P[i * 3] * P[j * 3] + P[i * 3 + 1] * P[j * 3 + 1] + P[i * 3 + 2] * P[j * 3 + 2];
      if (d > best) best = d;
    }
    sumNN += Math.acos(clamp(best, -1, 1));
  }
  const n = idx.length;
  const perMagnitude = {};
  for (const i of idx) { const m = Math.floor(cat.mag[i]); perMagnitude[m] = (perMagnitude[m] || 0) + 1; }
  return { source: cat.source, n, clarkEvansR: +(sumNN / n / (0.5 / Math.sqrt(n / (4 * Math.PI)))).toFixed(4), perMagnitude };
}

// ─── Meteor showers (shared tower-wide events) ────────────────────────────────
/**
 * Annual showers (IMO working list, rounded). Radiants are real-sky J2000 directions in
 * the Earth frame (they come from Earth's orbit, not from the stars), so they are NOT
 * turned with the star field. Peak = solar longitude, so the dates follow the real year.
 */
export const METEOR_SHOWERS = Object.freeze([
  { id: 'QUA', zh: '一月流星雨', peakSolLon: 283.15, widthDeg: 0.6, zhr: 110, raDeg: 230, decDeg: 49, speed: 41 },
  { id: 'LYR', zh: '四月流星雨', peakSolLon: 32.32, widthDeg: 1.0, zhr: 18, raDeg: 271, decDeg: 34, speed: 49 },
  { id: 'ETA', zh: '五月流星雨', peakSolLon: 45.5, widthDeg: 5.0, zhr: 50, raDeg: 338, decDeg: -1, speed: 66 },
  { id: 'PER', zh: '八月流星雨', peakSolLon: 140.0, widthDeg: 2.5, zhr: 100, raDeg: 48, decDeg: 58, speed: 59 },
  { id: 'ORI', zh: '十月流星雨', peakSolLon: 208.0, widthDeg: 3.0, zhr: 20, raDeg: 95, decDeg: 16, speed: 66 },
  { id: 'LEO', zh: '十一月流星雨', peakSolLon: 235.27, widthDeg: 1.0, zhr: 15, raDeg: 152, decDeg: 22, speed: 71 },
  { id: 'GEM', zh: '十二月流星雨', peakSolLon: 262.2, widthDeg: 1.2, zhr: 150, raDeg: 112, decDeg: 33, speed: 35 },
  { id: 'URS', zh: '冬至流星雨', peakSolLon: 270.7, widthDeg: 0.8, zhr: 10, raDeg: 217, decDeg: 76, speed: 33 }
]);
export const SPORADIC_RATE_PER_HOUR = 6;

/** Active showers and their hourly rate at `ms` (Gaussian in solar longitude around the peak). */
export function meteorActivity(ms) {
  const sl = sunEclipticLonDeg(ms);
  const active = [];
  for (const s of METEOR_SHOWERS) {
    let d = Math.abs(sl - s.peakSolLon); if (d > 180) d = 360 - d;
    const rate = s.zhr * Math.exp(-0.5 * (d / s.widthDeg) ** 2);
    if (rate > 0.5) active.push({ ...s, rate });
  }
  return active;
}

/**
 * Meteors whose flight overlaps [ms0, ms1]. Deterministic: every floor computes the same
 * meteors at the same moment, without talking to anything. `rateScale` is for previews only.
 * Each meteor: { id, shower, startMs, durationMs, from (equatorial), to (equatorial), mag }.
 */
export function meteorsBetween(ms0, ms1, { rateScale = 1 } = {}) {
  const SLOT = 1000;
  const active = meteorActivity(ms0);
  const sources = [{ id: 'SPO', rate: SPORADIC_RATE_PER_HOUR }, ...active];
  const out = [];
  for (let slot = Math.floor((ms0 - 2500) / SLOT); slot <= Math.floor(ms1 / SLOT); slot++) {
    sources.forEach((src, k) => {
      // visible rate ≈ ZHR × 0.5 for a typical sky (radiant height, limiting magnitude);
      // up to 8 meteors per one-second slot per source
      const p = Math.min(1, (src.rate * 0.5 * rateScale) / 3600 / 8);
      for (let e = 0; e < 8; e++) {
      if (hash01(slot * 8 + e, 101 + k) >= p) continue;
      const r = (j) => hash01((slot * 8 + e) * 31 + k, j);
      const startMs = slot * SLOT + r(1) * SLOT;
      const durationMs = 250 + r(2) * 900;
      if (startMs + durationMs < ms0 || startMs > ms1) continue;
      let radiant;
      if (src.id === 'SPO') radiant = raDecToVec(360 * r(3), Math.asin(2 * r(4) - 1) * R2D);
      else radiant = raDecToVec(src.raDeg, src.decDeg);
      // start 10°–70° from the radiant, fly away from it 4°–22°
      const a1 = (10 + 60 * r(5)) * D2R, len = (4 + 18 * r(6)) * D2R, az = TAU * r(7);
      const t1 = norm(cross(Math.abs(radiant[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], radiant));
      const t2 = cross(radiant, t1);
      const dirAt = (ang) => norm([
        radiant[0] * Math.cos(ang) + (t1[0] * Math.cos(az) + t2[0] * Math.sin(az)) * Math.sin(ang),
        radiant[1] * Math.cos(ang) + (t1[1] * Math.cos(az) + t2[1] * Math.sin(az)) * Math.sin(ang),
        radiant[2] * Math.cos(ang) + (t1[2] * Math.cos(az) + t2[2] * Math.sin(az)) * Math.sin(ang)
      ]);
      out.push({ id: `${slot}:${k}:${e}`, shower: src.id, startMs, durationMs, from: dirAt(a1), to: dirAt(a1 + len), mag: -1.5 + 5 * Math.pow(r(8), 0.6) });
      }
    });
  }
  return out;
}

// ─── Atmosphere (JS twin of the GLSL in sky-render.js, used for light & fog colour) ─
export const ATMOSPHERE = {
  earthRadius: 6360e3, atmosphereRadius: 6420e3,
  rayleigh: [5.802e-6, 13.558e-6, 33.1e-6], rayleighScale: 8000,
  mie: 3.996e-6, mieExtinction: 4.4e-6, mieScale: 1200, mieG: 0.76,
  ozone: [0.650e-6, 1.881e-6, 0.085e-6], sunIntensity: 20
};
function raySphere(ro, rd, r) {
  const b = dot(ro, rd), c = dot(ro, ro) - r * r, h = b * b - c;
  if (h < 0) return [-1, -1];
  const s = Math.sqrt(h);
  return [-b - s, -b + s];
}
export function sunTransmittance(sunDir, { altitude = 2000, turbidity = 1, rayleigh = 1, steps = 16 } = {}) {
  const A = ATMOSPHERE, ro = [0, A.earthRadius + altitude, 0];
  if (raySphere(ro, sunDir, A.earthRadius)[0] > 0) return [0, 0, 0];
  const ds = raySphere(ro, sunDir, A.atmosphereRadius)[1] / steps;
  let odR = 0, odM = 0, odO = 0;
  for (let i = 0; i < steps; i++) {
    const s = (i + 0.5) * ds, p = [ro[0] + sunDir[0] * s, ro[1] + sunDir[1] * s, ro[2] + sunDir[2] * s];
    const h = Math.hypot(...p) - A.earthRadius;
    odR += Math.exp(-h / A.rayleighScale) * ds; odM += Math.exp(-h / A.mieScale) * ds; odO += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds;
  }
  return [0, 1, 2].map((k) => Math.exp(-(A.rayleigh[k] * rayleigh * odR + A.mieExtinction * turbidity * odM + A.ozone[k] * odO)));
}
export function skyRadiance(viewDir, sunDir, { altitude = 2000, turbidity = 1, rayleigh = 1, steps = 12, lightSteps = 6 } = {}) {
  const A = ATMOSPHERE, ro = [0, A.earthRadius + altitude, 0], rd = viewDir;
  let tMax = raySphere(ro, rd, A.atmosphereRadius)[1];
  const g = raySphere(ro, rd, A.earthRadius);
  if (g[0] > 0) tMax = g[0];
  const ds = tMax / steps, mu = dot(rd, sunDir), gg = A.mieG;
  const phR = (3 / (16 * Math.PI)) * (1 + mu * mu);
  const phM = (3 / (8 * Math.PI)) * ((1 - gg * gg) * (1 + mu * mu)) / ((2 + gg * gg) * Math.pow(1 + gg * gg - 2 * gg * mu, 1.5));
  let odR = 0, odM = 0, odO = 0;
  const sumR = [0, 0, 0], sumM = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const s = (i + 0.5) * ds, p = [ro[0] + rd[0] * s, ro[1] + rd[1] * s, ro[2] + rd[2] * s];
    const h = Math.hypot(...p) - A.earthRadius;
    const hr = Math.exp(-h / A.rayleighScale) * ds, hm = Math.exp(-h / A.mieScale) * ds;
    odR += hr; odM += hm; odO += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds;
    if (raySphere(p, sunDir, A.earthRadius)[0] > 0) continue;
    const dl = raySphere(p, sunDir, A.atmosphereRadius)[1] / lightSteps;
    let lR = 0, lM = 0, lO = 0;
    for (let j = 0; j < lightSteps; j++) {
      const sl = (j + 0.5) * dl, q = [p[0] + sunDir[0] * sl, p[1] + sunDir[1] * sl, p[2] + sunDir[2] * sl];
      const hl = Math.hypot(...q) - A.earthRadius;
      lR += Math.exp(-hl / A.rayleighScale) * dl; lM += Math.exp(-hl / A.mieScale) * dl; lO += Math.max(0, 1 - Math.abs(hl - 25000) / 15000) * dl;
    }
    for (let k = 0; k < 3; k++) {
      const att = Math.exp(-(A.rayleigh[k] * rayleigh * (odR + lR) + A.mieExtinction * turbidity * (odM + lM) + A.ozone[k] * (odO + lO)));
      sumR[k] += hr * att; sumM[k] += hm * att;
    }
  }
  return [0, 1, 2].map((k) => A.sunIntensity * (sumR[k] * A.rayleigh[k] * rayleigh * phR + sumM[k] * A.mie * turbidity * phM));
}

// ─── Tower geometry (only what the sky needs) ─────────────────────────────────
/** Strata Bible Acts (diameter in km at the first/last floor of each Act). */
export const ACTS = [
  { act: 'I', from: 1, to: 10, dFrom: 10.0, dTo: 9.1 }, { act: 'II', from: 11, to: 20, dFrom: 9.0, dTo: 8.1 },
  { act: 'III', from: 21, to: 30, dFrom: 8.0, dTo: 7.1 }, { act: 'IV', from: 31, to: 40, dFrom: 7.0, dTo: 6.1 },
  { act: 'V', from: 41, to: 50, dFrom: 6.0, dTo: 5.1 }, { act: 'VI', from: 51, to: 60, dFrom: 5.0, dTo: 4.1 },
  { act: 'VII', from: 61, to: 75, dFrom: 4.0, dTo: 2.6 }, { act: 'VIII', from: 76, to: 85, dFrom: 2.5, dTo: 1.8 },
  { act: 'IX', from: 86, to: 95, dFrom: 1.75, dTo: 1.3 }, { act: 'X', from: 96, to: 100, dFrom: 1.25, dTo: 1.0 }
];
export function actOf(floor) { const f = clamp(Math.round(floor), 1, 100); return ACTS.find((a) => f >= a.from && f <= a.to); }
/** Nominal floor radius (m), used only for the default dome area. Floors may declare their own. */
export function floorRadiusM(floor) {
  if (floor > 100 || floor < 1) return 0;
  const a = actOf(floor), t = a.to === a.from ? 0 : (floor - a.from) / (a.to - a.from);
  return ((a.dFrom + (a.dTo - a.dFrom) * t) * 1000) / 2;
}
/**
 * The floor stack (v0.3, RFC #305): floor height = that floor's dome height + one slab
 * thickness, so the shared cloud layers sit where each floor's own numbers put them.
 *   - dome heights: every floor's environment.yaml sky_dome_ceiling_height_m, gathered into
 *     data/dome-heights.json by scripts/build_sky_dome_heights.py (floors without a value
 *     are interpolated between their nearest neighbours that have one);
 *   - slab thickness: undecided tower-wide. Default 25 m, provisional, taken from Floor 80's
 *     draft (floors/floor-080/map.yaml slab_bottom_z_m −25). Change it with setFloorStack().
 * The original novels are not followed here: a secondary source (pixiv 百科, probably citing
 * light novel vol. 2 〈朝露的少女〉, not checked against the book) puts the outer pillars at
 * about 100 m, which the floors' 120–420 m domes do not match.
 */
export const FLOOR_STACK_DEFAULTS = Object.freeze({
  slabThicknessM: 25,            // provisional (Floor 80 draft); configurable
  fallbackDomeHeightM: 380,      // only if no floor in the table has a value
  towerBaseAltitudeM: 1000,      // Floor 1's ground above sea level
  seaBelowFloor1M: 1570,         // the cloud sea under Floor 1, below Floor 1's ground
  // The atmosphere is still drawn for v0.2's altitudes (1000 m + 100 m per floor) so no floor's
  // sky changes look. Under the stack Floor 80 stands ~30.5 km up and its zenith is ~15× darker;
  // whether the atmosphere should follow the stack is an open question (#305). true = follow it.
  atmosphereFollowsStack: false,
  atmosphereStepM: 100
});
let STACK = { ...FLOOR_STACK_DEFAULTS, domeHeightsM: null, source: null };
let stackBases = null;
/**
 * Configure the stack: { slabThicknessM, domeHeightsM: {floor: m} | array[100], towerBaseAltitudeM, ... }.
 * Presets resolved before the change keep their old edge heights: call sky.setPreset() again.
 */
export function setFloorStack(o = {}) {
  STACK = { ...STACK, ...o };
  stackBases = null;
  return floorStack();
}
export function floorStack() { return { ...STACK }; }
/** True once every floor's dome height is loaded (loadFloorHeights / setFloorStack). */
export function hasFloorHeights() { return STACK.domeHeightsM != null; }
/** Load data/dome-heights.json (call once; without it every floor uses fallbackDomeHeightM). */
export async function loadFloorHeights(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`dome heights ${url}: HTTP ${res.status}`);
  const json = await res.json();
  return setFloorStack({ domeHeightsM: json.domeHeightsM, source: json.source || null });
}
function tableDomeHeight(f) {
  const t = STACK.domeHeightsM;
  if (!t) return null;
  const v = Array.isArray(t) ? t[f - 1] : t[f] ?? t[String(f)];
  return typeof v === 'number' && v > 0 ? v : null;
}
/** The dome height (m) of a floor: its own value, else interpolated between the nearest floors that have one. */
export function domeHeightM(floor) {
  const f = clamp(Math.round(floor), 1, 100);
  const own = tableDomeHeight(f);
  if (own != null) return own;
  let lo = null, hi = null;
  for (let k = f - 1; k >= 1 && lo == null; k--) if (tableDomeHeight(k) != null) lo = k;
  for (let k = f + 1; k <= 100 && hi == null; k++) if (tableDomeHeight(k) != null) hi = k;
  if (lo != null && hi != null) return tableDomeHeight(lo) + (tableDomeHeight(hi) - tableDomeHeight(lo)) * (f - lo) / (hi - lo);
  if (lo != null) return tableDomeHeight(lo);
  if (hi != null) return tableDomeHeight(hi);
  return STACK.fallbackDomeHeightM;
}
/** Floor-to-floor height (m) from floor f's ground to floor f+1's ground. */
export function floorStepM(floor) { return domeHeightM(floor) + STACK.slabThicknessM; }
/** Height (m) of floor `floor`'s ground above Floor 1's ground. Fractional floors lie inside floor ⌊floor⌋'s span. */
export function floorBaseM(floor) {
  if (!stackBases) {
    stackBases = [0, 0];
    for (let f = 1; f <= 100; f++) stackBases[f + 1] = stackBases[f] + floorStepM(f);
  }
  const x = clamp(floor, 1, 101), f = Math.min(100, Math.floor(x));
  return stackBases[f] + (x - f) * floorStepM(f);
}
/** Altitude above sea level of a floor's ground under the stack. */
export function floorAltitudeM(floor) { return STACK.towerBaseAltitudeM + floorBaseM(floor); }
/** Altitude the atmosphere (sky colour, sunlight) is computed for; see atmosphereFollowsStack. */
export function atmosphereAltitudeM(floor) {
  return STACK.atmosphereFollowsStack ? floorAltitudeM(floor) : STACK.towerBaseAltitudeM + (clamp(floor, 1, 100) - 1) * STACK.atmosphereStepM;
}
/**
 * The main cloud layer around the tower (v0.3), after upstream lore/STRATA_BIBLE.md, table
 * "艾恩葛朗特十幕垂直總表" (not the original novels):
 *   Act V   F041–F050 (line 28): 暖陽花海、溫泉霧氣、黃金暮色 — still under the cloud;
 *   Act VI  F051–F060 (line 29): 高空冷風、鉛灰雲層 — the leaden layer begins (base ~F50/51);
 *   Act VII F061–F075 (line 30): 高空低壓、凜冽風雪 — deep inside it;
 *   Act VIII F076–F085 (line 31): 衝出雲層頂端！極致通透蒼穹 — its top lies between F75 and F76;
 *   Act IX  F086–F095 (line 32): 幾乎直視星海與平流層深藍 — far above it.
 * One thick layer, base between F50 and F51, top between F75 and F76, heights from the floor
 * stack. Broken: ~35% of it is gaps, so from the low floors it is a high cloud layer with blue
 * sky and sunshine between (Act I 溫帶晴朗); column optical depth ~30 where it is solid; inside
 * it visibility drops from ~1.5 km near its edges to ~250 m in its core. Not in the original
 * novels. (Below it all lies the sea of clouds under Floor 1, which is canon: see edgeView.)
 */
export const CLOUD_LAYER = Object.freeze({
  baseFloor: 50.5,            // Strata Act VI (F051–F060) 鉛灰雲層
  topFloor: 75.5,             // Strata Act VIII (F076–F085) 衝出雲層頂端
  tau: 30,                    // column optical depth where the layer is solid
  gapShare: 0.35,             // share of the layer that is gaps (sky, sun and stars show through)
  edgeVisibilityM: 1500,      // inside, near the base or top
  coreVisibilityM: 250        // inside, deep in the layer
});
export const HIGH_DECK_BETWEEN = CLOUD_LAYER.topFloor;   // v0.2 name of the layer top
/**
 * The edge view of a floor: the main cloud layer (base, top, where the floor is relative to
 * it) and the sunlit sea of clouds under Floor 1 (canon: Aincrad floats above a sea of clouds and,
 * at the end of light novel vol. 1, sinks into it — secondary sources, not checked against the
 * book; also the tower picture on the upstream home page). All heights relative to the floor's ground.
 *   regime: 'below' (F1–50: an overcast ceiling overhead), 'inside' (F51–75: fog at the rim),
 *           'above' (F76+: a sea of cloud below the rim, clear sky)
 */
export function edgeView(floor) {
  const base = floorBaseM(floor);
  const layerBaseY = floorBaseM(CLOUD_LAYER.baseFloor) - base, layerTopY = floorBaseM(CLOUD_LAYER.topFloor) - base;
  const regime = layerBaseY > 0 ? 'below' : layerTopY > 0 ? 'inside' : 'above';
  return {
    layerBaseY, layerTopY, regime,
    highDeckY: layerTopY,                     // v0.2 name
    depthInLayerM: regime === 'inside' ? Math.min(-layerBaseY, layerTopY) : 0,
    aboveLayerM: Math.max(0, -layerTopY),
    lowSeaY: -STACK.seaBelowFloor1M - base,
    aboveHighDeck: regime === 'above',
    altitudeM: atmosphereAltitudeM(floor),   // what the atmosphere is drawn for
    floorAltitudeM: floorAltitudeM(floor)    // where the floor stands in the stack
  };
}
/** Visibility (m) inside the main cloud layer at `depthM` from its nearest edge (before gaps). */
export function cloudVisibilityM(depthM) {
  const t = clamp(depthM / 2000, 0, 1);
  return CLOUD_LAYER.edgeVisibilityM + (CLOUD_LAYER.coreVisibilityM - CLOUD_LAYER.edgeVisibilityM) * t * t * (3 - 2 * t);
}

// ─── Wind: cloud motion from the tower clock (v0.3) ──────────────────────────
/*
 * Clouds drift with the wind, and the wind is a pure function of the tower clock: every floor
 * sees the same clouds at the same moment, a time-lapse (AincradClock.setSpeed) speeds them up,
 * a jump moves them, and a screenshot of a moment is reproducible. The displacement since a fixed
 * origin (Aincrad's launch) is ∫ wind dt in closed form: a steady wind, an annual cycle (the
 * jet stream is strongest in winter) and a few slow deterministic wobbles (hours to days), so
 * direction and speed wander without any state.
 *   Typical Earth winds: low and middle cloud ~5–15 m/s; cirrus in the upper troposphere rides
 *   the jet-stream westerlies, ~30–60 m/s at the core, strongest in winter (over Japan the winter
 *   jet often passes 70 m/s) (Wallace & Hobbs 2006, Atmospheric Science, 2nd ed., ch. 7).
 * Directions are meteorological: fromDeg = where the wind blows FROM (270 = a westerly).
 */
export const WIND_ORIGIN_MS = AINCRAD_LAUNCH_MS;
export const WIND_LAYERS = Object.freeze({
  deck: Object.freeze({ fromDeg: 265, speedMs: 45, seasonal: 0.35, drift: 0.25, seed: 11 }),   // shared cirrostratus deck (Floors 75/76)
  sea: Object.freeze({ fromDeg: 310, speedMs: 8, seasonal: 0.15, drift: 0.35, seed: 23 }),     // stratocumulus sea under Floor 1
  floorBaseMs: 8                                                                               // a floor's own projection clouds: clouds.speed × 8 m/s
});
const YEAR_S = 365.2422 * 86400;
const SEASON_PEAK_MS = Date.UTC(2023, 0, 25);   // the annual cycle peaks in late January
const windTermCache = new Map();
function windTerms(seed) {
  if (windTermCache.has(seed)) return windTermCache.get(seed);
  const rng = mulberry32(0x77100 + seed);
  // three wobbles, periods ~5–9 h, ~16–28 h, ~2–4 days; amplitudes share the layer's drift
  const t = [[5, 9, 0.30], [16, 28, 0.40], [48, 96, 0.30]].map(([a, b, share]) => ({
    w: TAU / (3600 * (a + (b - a) * rng())), share,
    ax: 0.5 + rng(), az: 0.5 + rng(), px: TAU * rng(), pz: TAU * rng()
  }));
  windTermCache.set(seed, t);
  return t;
}
function windBase(layer) {
  const a = (layer.fromDeg + 180) * D2R;              // blowing toward
  return [layer.speedMs * Math.sin(a), -layer.speedMs * Math.cos(a)];   // world x (east), z (south)
}
/** Wind of a layer at moment `ms`: { fromDeg, speedMs, vx, vz } (m/s, world x east / z south). */
export function windAt(ms, layer) {
  const t = (ms - WIND_ORIGIN_MS) / 1000, [bx, bz] = windBase(layer);
  const season = 1 + (layer.seasonal || 0) * Math.cos(TAU * (ms - SEASON_PEAK_MS) / 1000 / YEAR_S);
  let vx = bx * season, vz = bz * season;
  for (const k of windTerms(layer.seed || 0)) {
    const amp = layer.speedMs * (layer.drift || 0) * k.share;
    vx += amp * k.ax * Math.cos(k.w * t + k.px);
    vz += amp * k.az * Math.cos(k.w * t + k.pz);
  }
  const speedMs = Math.hypot(vx, vz);
  return { vx, vz, speedMs, fromDeg: mod360(Math.atan2(vx, -vz) * R2D + 180) };
}
/** How far a layer's air has moved since WIND_ORIGIN_MS, [x, z] metres (closed form, double precision). */
export function windDisplacementM(ms, layer) {
  const t = (ms - WIND_ORIGIN_MS) / 1000, [bx, bz] = windBase(layer);
  const W = TAU / YEAR_S, ph = W * (WIND_ORIGIN_MS - SEASON_PEAK_MS) / 1000;
  const s = (layer.seasonal || 0) * (Math.sin(W * t + ph) - Math.sin(ph)) / W;
  let x = bx * (t + s), z = bz * (t + s);
  for (const k of windTerms(layer.seed || 0)) {
    const amp = layer.speedMs * (layer.drift || 0) * k.share;
    x += amp * k.ax * (Math.sin(k.w * t + k.px) - Math.sin(k.px)) / k.w;
    z += amp * k.az * (Math.sin(k.w * t + k.pz) - Math.sin(k.pz)) / k.w;
  }
  return [x, z];
}
/** The wind layer of a floor's own projection clouds (preset clouds.speed × 8 m/s from clouds.windDeg). */
export function floorWindLayer(preset) {
  const p = preset.act ? preset : resolvePreset(preset);
  return { fromDeg: p.clouds.windDeg, speedMs: WIND_LAYERS.floorBaseMs * p.clouds.speed, seasonal: 0, drift: 0.3, seed: 100 + p.floor };
}

// ─── Floor presets ────────────────────────────────────────────────────────────
export const PRESET_DEFAULTS = Object.freeze({
  id: 'default',
  floor: 1,
  name: { zh: '預設天幕', en: 'Default dome' },
  time: { lock: null, offsetHours: 0 },
  dome: {
    heightM: null,           // null → the floor's own dome height (data/dome-heights.json, i.e. environment.yaml)
    areas: null,             // null → one projection disk the size of the floor above (none on F100, which has no floor above)
    edgeFeatherM: 250,       // the projection's edge on the dome plane: it fades to the open sky over this width
    edgeFadeDeg: 8,          // and, while it shows the rim's moment, also fades in over this angle seen from the viewer
    seams: 0,                // projector panel seams (a look, e.g. Act VI 天穹人工光盤)
    lightingFrom: null       // 'dome' | 'real' | null (→ dome if any projection area)
  },
  atmosphere: { turbidity: 1.0, rayleigh: 1.0, exposure: 1.0, tint: '#ffffff', gradient: null },
  fog: { color: null, density: 0.00035, densityCurve: null, heightM: null, horizonHaze: 0.35 },
  clouds: { coverage: 0.35, density: 0.8, speed: 1.0, altitudeM: 1800, windDeg: 70, color: '#ffffff', style: 'sculpted' },   // speed × 8 m/s; windDeg = wind FROM
  weather: { type: 'clear', intensity: 0 },
  stars: { brightness: 1.0, milkyWay: 1.0 },
  sun: { tint: '#ffffff', scale: 1.0, intensity: 1.0 },
  moon: { tint: '#ffffff', scale: 1.0, glow: 1.0, forcePhase: null },
  specials: { aurora: null },
  edge: { railing: true }
});

// Preset fields that give a floor's projection a look of its own. Without any of them (and with no
// locked or shifted hour) the projection is the real sky above, so dome and open sky are one sky.
const DOME_LOOK_KEYS = ['atmosphere', 'clouds', 'stars', 'sun', 'moon'];
/** True when a raw preset asks its projection to differ from the real sky (clouds.style only says how both are drawn). */
function ownDomeLook(preset) {
  if (typeof preset.domeShowsReal === 'boolean') return !preset.domeShowsReal;   // already resolved
  const t = preset.time || {}, f = preset.fog || {}, d = preset.dome || {};
  const { fields } = presetFieldRules();
  return t.lock != null || (t.offsetHours || 0) !== 0
    || DOME_LOOK_KEYS.some((k) => isObj(preset[k]) && Object.keys(preset[k]).some((field) => fields[k].includes(field) && field !== 'style'))
    || preset.specials?.aurora != null || f.color != null || f.horizonHaze != null || (d.seams || 0) > 0;
}

/** Dome lock hours (JST). */
export const LOCK_HOURS = { midnight: 0, dawn: 6.0, morning: 9, noon: 12, afternoon: 15, dusk: 17.5, night: 21 };

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
function cloneDeep(v) {
  if (Array.isArray(v)) return v.map(cloneDeep);
  if (!isObj(v)) return v;
  const o = {};
  for (const k of Object.keys(v)) o[k] = cloneDeep(v[k]);
  return o;
}
/** Merge `over` onto a deep copy of `base` (base is never modified). */
export function deepMerge(base, over) {
  if (!isObj(over)) return over === undefined ? cloneDeep(base) : over;
  const out = cloneDeep(base);
  for (const k of Object.keys(over)) {
    if (k.startsWith('$')) continue;
    out[k] = isObj(base?.[k]) && isObj(over[k]) ? deepMerge(base[k], over[k]) : over[k];
  }
  return out;
}

/**
 * Fill defaults into a floor preset.
 * Dome areas live on the plane y = dome.heightM, in the floor's own map coordinates
 * ([x, z] with −z = north). Later areas paint over earlier ones:
 *   { shape: 'disk', center: [x, z], radiusM, show: 'projection' | 'blocked' }
 *   { shape: 'ring', center, innerM, outerM, show }
 *   { shape: 'rect', center, size: [w, d], rotationDeg, show }
 * 'projection' = the floor's artificial dome shows there; 'blocked' = physical structure
 * (drawn by the floor, not by the sky). Anywhere else = the open, real sky.
 * The open sky is the tower's: with no 'projection' area (only 'blocked', or []), time, atmosphere,
 * clouds, stars, sun, moon, specials, fog colour/haze and weather particles have no effect; only
 * dome.areas/heightM, fog.density, weather's extra fog density and edge still apply (p.hasProjection).
 * A projection with no look of its own (no time.lock/offsetHours, atmosphere, clouds, stars, sun,
 * moon, specials.aurora, fog.color, fog.horizonHaze or dome.seams) shows the real sky above it:
 * p.domeShowsReal, and the floor is lit by that real sky unless dome.lightingFrom says otherwise.
 * Star twinkle is a player display setting (AincradSky.setTwinkle / setReduceFlicker), not a preset.
 */
export function resolvePreset(preset = {}) {
  const raw = usablePart(PRESET_DEFAULTS, preset);
  const p = deepMerge(PRESET_DEFAULTS, raw);
  keepUsableValues(p);
  const act = actOf(p.floor);
  p.act = act.act;
  if (p.dome.areas == null) {
    // Floor 100 has no floor above to project onto, so it gets no default dome. What its sky
    // really is (open sky, a glass vault…) is for Floor 100's co-creation to decide via dome.areas.
    p.dome.areas = p.floor < 100 ? [{ shape: 'disk', center: [0, 0], radiusM: floorRadiusM(p.floor + 1), show: 'projection' }] : [];
  }
  if (p.dome.heightM == null) p.dome.heightM = Math.round(domeHeightM(p.floor));
  p.dome.areas = (Array.isArray(p.dome.areas) ? p.dome.areas : []).filter((a) => areaErrors(a).length === 0)
    .map((a) => ({ center: [0, 0], rotationDeg: 0, ...a }))
    // one turn is enough: 1e60° would reach the shaders as Infinity radians (the same angle within ±360°)
    .map((a) => (Math.abs(a.rotationDeg) > 360 ? { ...a, rotationDeg: a.rotationDeg % 360 } : a));
  const anyProjection = p.dome.areas.some((a) => a.show === 'projection');
  // a lock that resolved to none (an unknown name, a list) gives the dome no look of its own
  const look = raw.time?.lock != null && p.time.lock == null ? { ...raw, time: { ...raw.time, lock: null } } : raw;
  p.domeShowsReal = anyProjection && !ownDomeLook(look);
  if (p.dome.lightingFrom == null) p.dome.lightingFrom = anyProjection && !p.domeShowsReal ? 'dome' : 'real';
  p.hasProjection = anyProjection;
  p.edge = { ...p.edge, ...edgeView(p.floor) };
  return p;
}

/*
 * What resolvePreset takes from a raw preset. A section that is not an object (null, a string…) and a
 * null where the default is a value fall back to the default, and an area without a usable size is
 * left out, so a bad file never reaches the shaders half-read. validatePreset reports each of them.
 */
function usablePart(base, over) {
  if (!isObj(over)) return over;
  const out = {};
  for (const k of Object.keys(over)) {
    const b = base?.[k], v = over[k];
    if (isObj(b) && !isObj(v)) continue;
    if (v === null && b != null) continue;
    out[k] = isObj(b) ? usablePart(b, v) : v;
  }
  return out;
}
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);   // 'toString' is not a lock hour
const isPair = (v) => Array.isArray(v) && v.length === 2 && hasOwn(v, 0) && hasOwn(v, 1);
/** A lock hour's name; an array or object is not one, even when it reads as one ("" + ['noon'] = 'noon'). */
const isLockName = (v) => typeof v === 'string' && hasOwn(LOCK_HOURS, v);
/** The value at a dotted path; undefined when a section on the way is not an object. */
function pathGet(o, path) { return path.split('.').reduce((x, k) => (isObj(x) ? x[k] : undefined), o); }
const GRADIENT_SETS = ['day', 'dusk', 'night'];
/*
 * Every number a preset holds outside an array, with the JSON schema's range ([path, min, max,
 * null allowed]), and every colour ([path, null allowed]). validatePreset reports a value of the
 * wrong type, a null the schema does not allow and a number out of range. resolvePreset (and so
 * setPreset) takes the default for a value that is not a finite number or not #rrggbb, and brings a
 * number back into its range, so the renderer only ever gets finite numbers. test_sky_core.mjs
 * checks both lists against sky-preset.schema.json. (Built on first use: FOG_DENSITY_MAX is below.)
 * The rest of the schema's structure is listed here too: the field names each object allows (the
 * schema's additionalProperties: false; '' is the preset itself, 'dome.areas[]' each dome area), the
 * fields that are true/false, the text fields and the fields with a fixed set of words. validatePreset
 * reports a field name the schema does not know (a typo used to be ignored without a word) and a value
 * of the wrong kind, such as "false" in quotes; resolvePreset takes the default for such a value.
 */
let presetRules = null;
function presetFieldRules() {
  if (!presetRules) presetRules = {
    numbers: [
      ['time.offsetHours', -12, 12],
      ['dome.heightM', 20, 2000], ['dome.edgeFeatherM', 0, 5000], ['dome.edgeFadeDeg', 0, 30], ['dome.seams', 0, 1],
      ['atmosphere.turbidity', 0.2, 10], ['atmosphere.rayleigh', 0.1, 4], ['atmosphere.exposure', 0.1, 4], ['atmosphere.gradient.mix', 0, 1],
      ['fog.density', 0, FOG_DENSITY_MAX], ['fog.heightM', 1, 5000, true], ['fog.horizonHaze', 0, 1],
      ['clouds.coverage', 0, 1], ['clouds.density', 0, 2], ['clouds.speed', 0, 20], ['clouds.altitudeM', 200, 20000], ['clouds.windDeg', 0, 360],
      ['weather.intensity', 0, 1],
      ['stars.brightness', 0, 4], ['stars.milkyWay', 0, 4],
      ['sun.scale', 0.2, 6], ['sun.intensity', 0, 4],
      ['moon.scale', 0.2, 6], ['moon.glow', 0, 6], ['moon.forcePhase', 0, 1, true],
      ['specials.aurora.intensity', 0, 3], ['specials.aurora.speed', 0, 10]
    ],
    colours: [
      ['atmosphere.tint'], ['fog.color', true], ['clouds.color'], ['sun.tint'], ['moon.tint'],
      ['specials.aurora.colorA'], ['specials.aurora.colorB'],
      ...GRADIENT_SETS.flatMap((k) => [[`atmosphere.gradient.${k}.zenith`], [`atmosphere.gradient.${k}.horizon`]])
    ],
    fields: {
      '': ['$schema', 'id', 'floor', 'sample', 'name', 'notes', ...PRESET_SECTIONS],
      time: ['lock', 'offsetHours'],
      dome: ['heightM', 'areas', 'edgeFeatherM', 'edgeFadeDeg', 'seams', 'lightingFrom'],
      'dome.areas[]': ['shape', 'show', 'center', 'radiusM', 'innerM', 'outerM', 'size', 'rotationDeg'],
      atmosphere: ['turbidity', 'rayleigh', 'exposure', 'tint', 'gradient'],
      'atmosphere.gradient': ['mix', ...GRADIENT_SETS],
      ...Object.fromEntries(GRADIENT_SETS.map((k) => [`atmosphere.gradient.${k}`, ['zenith', 'horizon']])),
      fog: ['color', 'density', 'densityCurve', 'heightM', 'horizonHaze'],
      clouds: ['coverage', 'density', 'speed', 'altitudeM', 'windDeg', 'color', 'style'],
      weather: ['type', 'intensity'],
      stars: ['brightness', 'milkyWay'],
      sun: ['tint', 'scale', 'intensity'],
      moon: ['tint', 'scale', 'glow', 'forcePhase'],
      specials: ['aurora'],
      'specials.aurora': ['intensity', 'colorA', 'colorB', 'speed', 'nightOnly'],
      edge: ['railing']
    },
    flags: ['sample', 'edge.railing', 'specials.aurora.nightOnly'],
    texts: ['$schema', 'id', 'notes', 'name.zh', 'name.en'],
    choices: [['weather.type', ['clear', 'rain', 'snow', 'fog']], ['clouds.style', ['sculpted', 'soft']], ['dome.lightingFrom', ['dome', 'real']]]
  };
  return presetRules;
}
function numberError(path, v, lo, hi, nullable = false) {
  if (v === undefined || (v === null && nullable)) return null;
  if (!finite(v)) return `${path}: must be a number${v === null ? ' (leave it out for the default)' : ''}`;
  return v < lo || v > hi ? `${path}: ${v} outside [${lo}, ${hi}]` : null;
}
/*
 * fog.densityCurve hours on the tower clock's 24-hour circle. The duplicate check and the curve itself
 * both use curveHour(): with two different sums, 0.3 and 0.30000000000000004 (0.1 + 0.2) were two
 * hours to the check and one to the curve, whose 0-hour-wide segment then gave NaN fog all day. Two
 * hours less than one millisecond of tower time apart (the clock's own step) are the same moment;
 * neighbours further apart (6 and 6.0001 h, 0.36 s) are kept as written.
 */
const CURVE_SAME_MOMENT_H = 1 / 3600000;
function curveHour(h) {
  const x = Number(h) % 24, y = x < 0 ? x + 24 : x;
  return y >= 24 ? 0 : y;
}
/** Points of a curve at the same moment: [earlier index, later index] pairs, the wrap at 24 h included. */
function curveClashes(c) {
  const pts = c.map((pt, i) => [curveHour(pt[0]), i]).filter(([h]) => Number.isFinite(h)).sort((a, b) => a[0] - b[0]);
  const out = [], pair = (a, b) => out.push([Math.min(a[1], b[1]), Math.max(a[1], b[1])]);
  for (let k = 1; k < pts.length; k++) if (pts[k][0] - pts[k - 1][0] < CURVE_SAME_MOMENT_H) pair(pts[k - 1], pts[k]);
  const last = pts[pts.length - 1];
  if (pts.length > 1 && pts[0][0] + 24 - last[0] < CURVE_SAME_MOMENT_H) pair(last, pts[0]);
  return out;
}
function fogCurveErrors(c) {
  if (!Array.isArray(c) || c.length < 2 || c.length > 24) return ['fog.densityCurve: 2–24 points [hour, density] (one value: use fog.density)'];
  const errs = [];
  for (let i = 0; i < c.length; i++) {
    const pt = hasOwn(c, i) ? c[i] : undefined;
    if (!isPair(pt)) { errs.push(`fog.densityCurve[${i}]: [hour, density]`); continue; }
    for (const e of [numberError(`fog.densityCurve[${i}] hour`, pt[0] ?? null, 0, 24), numberError(`fog.densityCurve[${i}] density`, pt[1] ?? null, 0, FOG_DENSITY_MAX)]) if (e) errs.push(e);
  }
  if (errs.length) return errs;
  for (const [i, j] of curveClashes(c)) errs.push(`fog.densityCurve[${j}]: hour ${c[j][0]} is the same moment as point ${i} (hour ${c[i][0]}): points must be at least 1 ms of tower time apart, and 24 is 0`);
  return errs;
}
/*
 * resolvePreset's guard, on the merged copy: whatever the caller passed, the renderer gets a floor
 * 1–100, finite numbers in range, #rrggbb colours, a known lock hour, a fog curve it can read, and
 * a gradient with at least one colour set (one without any is off). Defaults stand in for the rest.
 */
function keepUsableValues(p) {
  p.floor = finite(p.floor) ? Math.min(Math.max(Math.round(p.floor), 1), 100) : PRESET_DEFAULTS.floor;
  const lock = p.time.lock;
  if (typeof lock === 'number') p.time.lock = finite(lock) ? Math.min(Math.max(lock, 0), 24) : null;
  else if (lock != null && !isLockName(lock)) p.time.lock = null;
  if (p.fog.densityCurve != null && fogCurveErrors(p.fog.densityCurve).length) p.fog.densityCurve = null;
  // the gradient and aurora are still the caller's own objects (their defaults are null): copy them first
  const g = isObj(p.atmosphere.gradient) ? { ...p.atmosphere.gradient } : null;
  if (g) for (const k of GRADIENT_SETS) if (k in g) { if (isObj(g[k])) g[k] = { ...g[k] }; else delete g[k]; }
  p.atmosphere.gradient = g && GRADIENT_SETS.some((k) => g[k]) ? g : null;
  p.specials.aurora = isObj(p.specials.aurora) ? { ...p.specials.aurora } : null;
  const at = (path) => { const keys = path.split('.'), key = keys.pop(); return [pathGet(p, keys.join('.')), key]; };
  const fallback = (box, key, path) => { const d = pathGet(PRESET_DEFAULTS, path); if (d === undefined) delete box[key]; else box[key] = d; };
  const { numbers, colours, flags, texts, choices } = presetFieldRules();
  for (const [path, lo, hi, nullable] of numbers) {
    const [box, key] = at(path);
    if (!isObj(box) || box[key] === undefined || (box[key] === null && nullable)) continue;
    if (finite(box[key])) box[key] = Math.min(Math.max(box[key], lo), hi); else fallback(box, key, path);
  }
  for (const [path, nullable] of colours) {
    const [box, key] = at(path);
    if (!isObj(box) || box[key] === undefined || (box[key] === null && nullable) || isHex(box[key])) continue;
    fallback(box, key, path);
  }
  const keep = (path, ok) => { const [box, key] = at(path); if (isObj(box) && box[key] !== undefined && !ok(box[key])) fallback(box, key, path); };
  for (const path of flags) keep(path, (v) => typeof v === 'boolean');
  for (const path of texts) keep(path, (v) => typeof v === 'string');
  for (const [path, words] of choices) keep(path, (v) => words.includes(v) || (v === null && pathGet(PRESET_DEFAULTS, path) === null));
  // a colour set without a colour is left out (it used to be drawn white); none left: no gradient
  const gr = p.atmosphere.gradient;
  if (gr) {
    for (const k of GRADIENT_SETS) if (gr[k] && !isHex(gr[k].zenith) && !isHex(gr[k].horizon)) delete gr[k];
    if (!GRADIENT_SETS.some((k) => gr[k])) p.atmosphere.gradient = null;
  }
}
/*
 * A dome area's centre x and z each range from −10 000 to +10 000 km relative to the floor's
 * centre. Each width, depth and radius can be up to 10 000 km. These bounds are far past any
 * floor (Floor 5's crater disk is 500 km) and well inside 32-bit floats: past about 3.4e38 a
 * size reached the shaders as Infinity. An area outside these bounds is reported and left out.
 */
const AREA_MAX_M = 1e7;
/** What is wrong with one dome area (empty when it can be drawn). */
function areaErrors(a) {
  if (!isObj(a)) return ['must be an object'];
  const e = [];
  if (!['disk', 'ring', 'rect'].includes(a.shape)) e.push('shape: disk | ring | rect');
  if (!['projection', 'blocked'].includes(a.show)) e.push('show: projection | blocked');
  if (a.shape === 'disk' && !(finite(a.radiusM) && a.radiusM > 0)) e.push('radiusM: a disk needs a radius over 0');
  if (a.shape === 'ring' && !(finite(a.innerM) && a.innerM >= 0 && finite(a.outerM) && a.outerM > a.innerM)) e.push('innerM, outerM: a ring needs 0 ≤ innerM < outerM');
  if (a.shape === 'rect' && !(isPair(a.size) && a.size.every((v) => finite(v) && v > 0))) e.push('size: a rect needs [width, depth], both over 0');
  if (a.center !== undefined && !(isPair(a.center) && a.center.every(finite))) e.push('center: [x, z]');
  if (a.rotationDeg !== undefined && !finite(a.rotationDeg)) e.push('rotationDeg: must be a number');
  for (const [k, vs] of [['radiusM', [a.radiusM]], ['innerM', [a.innerM]], ['outerM', [a.outerM]], ['size', a.size], ['center', a.center]]) {
    if (Array.isArray(vs) && vs.some((v) => finite(v) && Math.abs(v) > AREA_MAX_M)) {
      const limit = `${AREA_MAX_M} m (10 000 km)`;
      e.push(k === 'center' ? `center: x and z must each be within ±${limit} of the floor's centre` : `${k}: absolute value must be at most ${limit}`);
    }
  }
  return e;
}
/*
 * The schema's checks on an area's fields whatever its shape (a disk's innerM, a ring's size…). The
 * renderer ignores the sizes a shape does not use, so resolvePreset keeps the area; validatePreset
 * reports them, as the schema does.
 */
function areaFieldErrors(a) {
  if (!isObj(a)) return [];
  const sizes = { disk: ['radiusM'], ring: ['innerM', 'outerM'], rect: ['size'] };
  const own = typeof a.shape === 'string' && hasOwn(sizes, a.shape) ? sizes[a.shape] : [];   // areaErrors checks these
  const e = [];
  for (const k of ['radiusM', 'innerM', 'outerM']) if (!own.includes(k) && a[k] !== undefined && !(finite(a[k]) && a[k] >= 0)) e.push(`${k}: a number 0 or over`);
  if (!own.includes('size') && a.size !== undefined && !(isPair(a.size) && a.size.every((v) => finite(v) && v >= 0))) e.push('size: [width, depth], numbers 0 or over');
  return e;
}
const PRESET_SECTIONS = ['name', 'time', 'dome', 'atmosphere', 'fog', 'clouds', 'weather', 'stars', 'sun', 'moon', 'specials', 'edge'];

/**
 * Validation mirroring the JSON schema. Returns a list of human-readable errors (empty when the
 * preset can be used as written). A field left out takes its default; null only where the schema
 * allows it (time.lock, fog.color, fog.heightM, moon.forcePhase, and atmosphere.gradient /
 * specials.aurora, which null turns off).
 */
export function validatePreset(preset) {
  if (!isObj(preset)) return ['preset must be an object'];
  const errs = [];
  if (!Number.isInteger(preset.floor) || preset.floor < 1 || preset.floor > 100) errs.push('floor: required integer 1..100');
  for (const k of PRESET_SECTIONS) if (k in preset && !isObj(preset[k])) errs.push(`${k}: must be an object (leave it out for the defaults)`);
  for (const k of ['atmosphere.gradient', 'specials.aurora']) {
    const v = pathGet(preset, k);
    if (v != null && !isObj(v)) errs.push(`${k}: must be an object or null`);
  }
  const g = pathGet(preset, 'atmosphere.gradient');
  if (isObj(g)) {
    for (const k of GRADIENT_SETS) {
      if (g[k] === undefined) continue;
      if (!isObj(g[k])) errs.push(`atmosphere.gradient.${k}: must be an object { zenith, horizon }`);
      else if (g[k].zenith === undefined && g[k].horizon === undefined) errs.push(`atmosphere.gradient.${k}: needs zenith or horizon (one colour is used for both)`);
    }
    if (!GRADIENT_SETS.some((k) => isObj(g[k]))) errs.push('atmosphere.gradient: needs at least one of day, dusk, night (null turns the gradient off)');
  }
  const lock = pathGet(preset, 'time.lock');
  if (typeof lock === 'number') { const e = numberError('time.lock', lock, 0, 24); if (e) errs.push(e); }
  else if (typeof lock === 'string' && !isLockName(lock)) errs.push(`time.lock: unknown "${lock}" (${Object.keys(LOCK_HOURS).join(', ')} or an hour 0–24)`);
  else if (lock != null && typeof lock !== 'string') errs.push('time.lock: a name such as "noon", an hour 0–24, or null (not a list or object)');
  const { numbers, colours, fields, flags, texts, choices } = presetFieldRules();
  for (const [at, names] of Object.entries(fields)) {
    const boxes = at === '' ? [['', preset]] : at === 'dome.areas[]'
      ? (Array.isArray(preset.dome?.areas) ? Array.from(preset.dome.areas, (a, i) => [`dome.areas[${i}].`, a]) : [])   // Array.from: a list with holes too
      : [[`${at}.`, pathGet(preset, at)]];
    for (const [prefix, box] of boxes) {
      if (isObj(box)) for (const k of Object.keys(box)) if (!names.includes(k)) errs.push(`${prefix}${k}: not a preset field (see sky-preset.schema.json; a misspelt name is ignored)`);
    }
  }
  for (const path of flags) { const v = pathGet(preset, path); if (v !== undefined && typeof v !== 'boolean') errs.push(`${path}: true or false${typeof v === 'string' ? ' (without quotes)' : ''}`); }
  for (const path of texts) { const v = pathGet(preset, path); if (v !== undefined && typeof v !== 'string') errs.push(`${path}: must be text`); }
  for (const [path, words] of choices) { const v = pathGet(preset, path); if (v !== undefined && !words.includes(v)) errs.push(`${path}: ${words.join(' | ')}${v === null ? ' (leave it out for the default)' : ''}`); }
  for (const [path, lo, hi, nullable] of numbers) { const e = numberError(path, pathGet(preset, path), lo, hi, nullable); if (e) errs.push(e); }
  for (const [path, nullable] of colours) {
    const v = pathGet(preset, path);
    if (v !== undefined && !(v === null && nullable) && !isHex(v)) errs.push(`${path}: must be #rrggbb`);
  }
  const d = isObj(preset.dome) ? preset.dome : {};
  if (d.areas !== undefined) {
    if (!Array.isArray(d.areas)) errs.push('dome.areas: must be an array (leave it out for one disk the size of the floor above)');
    else {
      if (d.areas.length > 8) errs.push('dome.areas: at most 8');
      for (let i = 0; i < d.areas.length; i++) {
        const a = hasOwn(d.areas, i) ? d.areas[i] : undefined;
        const prefix = `dome.areas[${i}]${isObj(a) ? '.' : ': '}`;
        for (const e of [...areaErrors(a), ...areaFieldErrors(a)]) errs.push(prefix + e);
      }
    }
  }
  const curve = pathGet(preset, 'fog.densityCurve');
  if (curve != null) errs.push(...fogCurveErrors(curve));
  return errs;
}

// ─── Floor fog over the day (v0.3) ───────────────────────────────────────────
/*
 * fog.density is the floor's fog: a three.js FogExp2 density for the floor's own geometry, which
 * fades as 1 − exp(−(density·d)²) with distance d. fog.densityCurve, when set, replaces it with a
 * density that follows the tower clock: [hour, density] points (JST, 0–24, at least 2), joined by a
 * smooth curve that wraps round midnight. The curve runs through every point and never overshoots
 * them (monotone cubic, PCHIP), and is drawn in log(density), so visibility changes evenly. The
 * hours are the tower clock's, not a locked or shifted dome's. Weather fog adds on top; a floor can
 * take over for a story or weather event with sky.setFogOverride() (sky-render.js), or keep the
 * curve's shape and scale its strength with sky.setFogScale().
 * fog.heightM (default null) makes the floor fog a layer that deep above the ground: the sky, stars and
 * meteors are then veiled by the fog on the slant path up through it. Without it the floor fog only
 * reaches the floor's own geometry (as in v0.2) and the sky stays clear however thick the fog.
 * Visibility here is where an object's contrast falls to 5% (the meteorological convention):
 * exp(−(density·V)²) = 0.05, so density = √(ln 20) / V ≈ 1.731 / V.
 */
export const FOG_DENSITY_MAX = 0.5;   // visibility ≈ 3.5 m
const FOG_LOG_FLOOR = 1e-6;           // density 0 is drawn as this in log space (visibility ~1700 km)
/** FogExp2 density at which an object `visibilityM` away keeps `contrast` (default 5%) of its contrast. */
export function fogDensityForVisibility(visibilityM, contrast = 0.05) {
  return Math.sqrt(Math.log(1 / contrast)) / Math.max(visibilityM, 1e-3);
}
/** Visibility (m) of a FogExp2 density: the distance where `contrast` (default 5%) is left. */
export function fogVisibilityM(density, contrast = 0.05) {
  return density > 0 ? Math.sqrt(Math.log(1 / contrast)) / density : Infinity;
}
/** Density of a fog.densityCurve at `hours` (JST, any real number; wraps every 24 h). */
export function fogCurveDensity(curve, hours) {
  const pts = curve.map(([h, d]) => [curveHour(h), Math.log(Math.max(Number(d), FOG_LOG_FLOOR))])
    .filter(([h, y]) => Number.isFinite(h) && Number.isFinite(y)).sort((a, b) => a[0] - b[0]);
  // points at the same moment (validatePreset reports them) count once, so no segment is 0 h wide
  for (let i = pts.length - 1; i > 0; i--) if (pts[i][0] - pts[i - 1][0] < CURVE_SAME_MOMENT_H) pts.splice(i, 1);
  while (pts.length > 1 && pts[0][0] + 24 - pts[pts.length - 1][0] < CURVE_SAME_MOMENT_H) pts.pop();
  const n = pts.length;
  if (n === 0) return null;
  if (n === 1) return Math.exp(pts[0][1]);
  // two points either side from the neighbouring days, so every segment has its neighbours
  const E = [[pts[n - 2][0] - 24, pts[n - 2][1]], [pts[n - 1][0] - 24, pts[n - 1][1]], ...pts, [pts[0][0] + 24, pts[0][1]], [pts[1][0] + 24, pts[1][1]]];
  const x = curveHour(hours);
  let k = 1;
  while (E[k + 1][0] <= x) k++;
  const tangent = (i) => {   // PCHIP (Fritsch & Butland 1984): weighted harmonic mean of the secants, 0 at a turn
    const h0 = E[i][0] - E[i - 1][0], h1 = E[i + 1][0] - E[i][0];
    if (!(h0 > 0 && h1 > 0)) return 0;
    const d0 = (E[i][1] - E[i - 1][1]) / h0, d1 = (E[i + 1][1] - E[i][1]) / h1;
    if (d0 * d1 <= 0) return 0;
    const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    return (w1 + w2) / (w1 / d0 + w2 / d1);
  };
  const [x0, y0] = E[k], [x1, y1] = E[k + 1], h = x1 - x0;
  if (!(h > 0)) return Math.exp(y0);
  const t = (x - x0) / h;
  const m0 = tangent(k), m1 = tangent(k + 1);
  const t2 = t * t, t3 = t2 * t;
  const y = (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1;
  return Math.exp(y);
}
/**
 * The floor's own fog density at tower moment `ms` (before weather and overrides): the curve, else
 * fog.density, times `scale` (sky.setFogScale(): the curve keeps its shape, its strength scales;
 * at most FOG_DENSITY_MAX).
 */
export function fogDensityAt(preset, ms, { scale = 1 } = {}) {
  const f = preset.fog || {};
  const d = Array.isArray(f.densityCurve) && f.densityCurve.length
    ? fogCurveDensity(f.densityCurve, ((ms / 3600000 + 9) % 24 + 24) % 24)
    : f.density ?? PRESET_DEFAULTS.fog.density;
  return scale === 1 ? d : Math.min(d * Math.max(Number(scale) || 0, 0), FOG_DENSITY_MAX);
}
/**
 * A fog fade (sky.setFogOverride(), sky.setFogScale()): the value `t` seconds into a fade from
 * `from` to `to` over `fadeS` seconds. Smoothstep in log(value), so visibility changes evenly; a 0
 * at either end is reached exactly at the end (FOG_LOG_FLOOR stands in for it during the fade).
 */
export function fogFade(from, to, t, fadeS) {
  if (!(fadeS > 0) || t >= fadeS) return to;
  const x = Math.min(Math.max(t / fadeS, 0), 1), k = x * x * (3 - 2 * x);
  const lg = (v) => Math.log(Math.max(v, FOG_LOG_FLOOR));
  return Math.exp(lg(from) + (lg(to) - lg(from)) * k);
}

/** Moment shown by a floor's dome (a locked dome pins the JST hour of the current day). */
export function domeMs(ms, preset) {
  const lock = preset?.time?.lock;
  const off = (preset?.time?.offsetHours || 0) * 3600000;
  if (lock == null) return ms + off;
  const h = typeof lock === 'number' ? lock : LOCK_HOURS[lock];
  return jstMidnight(ms) + h * 3600000 + off;
}

/**
 * Everything a floor needs for one moment, in plain numbers.
 * `real` = the one sky of the tower; `dome` = the same sky as this floor's projection
 * shows it (identical unless the floor locks or shifts its hour); `lit` lights the floor.
 * Each has `eclipse` (eclipseState(), null unless a catalogued eclipse is near).
 * With `refraction` (default) the sun and moon are where they are seen: dir, az and el lifted by
 * atmospheric refraction for the floor's atmosphere altitude (apparentBody; the true values stay
 * in trueDir / trueEl). The eclipse geometry is computed from the true places first.
 */
export function skyState(ms, preset, { refraction = true } = {}) {
  const p = preset.act ? preset : resolvePreset(preset);
  const dms = domeMs(ms, p);
  const real = { time: describeTime(ms), sun: sunState(ms), moon: moonState(ms), celestial: celestialMatrix(ms) };
  real.eclipse = eclipseState(real.sun, real.moon);
  const sameMoment = dms === ms && p.moon.forcePhase == null;
  const dome = sameMoment ? real : { time: describeTime(dms), sun: sunState(dms), moon: moonState(dms, p.moon.forcePhase), celestial: celestialMatrix(dms) };
  if (!sameMoment) dome.eclipse = eclipseState(dome.sun, dome.moon);
  if (refraction) {
    const alt = p.edge.altitudeM;
    for (const s of sameMoment ? [real] : [real, dome]) { s.sun = apparentBody(s.sun, alt); s.moon = apparentBody(s.moon, alt); }
  }
  const lit = p.dome.lightingFrom === 'dome' && p.hasProjection ? dome : real;
  return { preset: p, real, dome, lit, sameMoment, meteors: meteorActivity(ms) };
}
