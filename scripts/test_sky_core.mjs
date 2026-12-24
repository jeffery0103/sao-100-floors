// Numeric regression tests for the shared sky core (docs/shared/sky/sky-core.js).
// No browser and no packages: run with `node scripts/test_sky_core.mjs` (Node 20.19+ or 22+).
//
// What is checked, and against what:
//   - sun and moon places against Meeus, Astronomical Algorithms (2nd ed.), examples 25.a and 47.a
//   - every eclipse in data/eclipses.json against NASA's own columns (magnitudes, phase durations)
//   - the eclipses the tower sees against NASA's JSEX local circumstances at 35°N 135°E (UTC+9),
//     scripts/fixtures/sky/jsex-35n135e-utc9.json ("Eclipse Predictions by Fred Espenak, NASA's GSFC")
//   - the planets (places, distances, phase angles, magnitudes, and az/el at 35°N 135°E) against
//     JPL Horizons, scripts/fixtures/sky/horizons-planets.json
//   - the floor stack, the wind (closed-form displacement vs. its derivative), the pole star,
//     meteor determinism and that presets never change the shared defaults
// Tolerances sit a little above what v0.3.0 reaches, so a real regression fails and rounding does not.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKY = path.join(ROOT, 'docs', 'shared', 'sky');
const core = await import(pathToFileURL(path.join(SKY, 'sky-core.js')).href);
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const ECLIPSES = readJson(path.join(SKY, 'data', 'eclipses.json'));
const DOMES = readJson(path.join(SKY, 'data', 'dome-heights.json'));
const JSEX = readJson(path.join(ROOT, 'scripts', 'fixtures', 'sky', 'jsex-35n135e-utc9.json'));
const HORIZONS = readJson(path.join(ROOT, 'scripts', 'fixtures', 'sky', 'horizons-planets.json'));
core.setEclipseTable(ECLIPSES);

const DELTA_T_1992_S = 59;   // TD − UT in 1992 (Meeus table 10.A), for the textbook examples given in TD
const angDiff = (a, b) => ((a - b + 540) % 360) - 180;
const stats = (xs) => {
  const s = xs.map(Math.abs).sort((p, q) => p - q);
  return { n: s.length, median: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1] };
};
/** First moment in [t0, t1] where pred flips from false to true (dir 1) or true to false (dir −1), to ~1 s. */
function crossing(pred, t0, t1, dir, step = 60e3) {
  let prev = pred(t0);
  for (let t = t0 + step; t <= t1; t += step) {
    const v = pred(t);
    if (v !== prev && (dir > 0 ? v : !v)) {
      let a = t - step, b = t;
      while (b - a > 1000) { const m = (a + b) / 2; if (pred(m) === v) b = m; else a = m; }
      return b;
    }
    prev = v;
  }
  return null;
}

describe('sun and moon', () => {
  test('sun matches Meeus example 25.a (1992-10-13 0h TD) within 0.02°', () => {
    const ms = Date.UTC(1992, 9, 13) - DELTA_T_1992_S * 1000;
    const s = core.sunState(ms);
    assert.ok(Math.abs(angDiff(core.sunEclipticLonDeg(ms), 199.90895)) < 0.02, `λ ${core.sunEclipticLonDeg(ms)}`);
    assert.ok(Math.abs(angDiff(s.raDeg, 198.38083)) < 0.02, `α ${s.raDeg}`);
    assert.ok(Math.abs(s.decDeg - -7.78507) < 0.02, `δ ${s.decDeg}`);
    assert.ok(Math.abs(s.distAu - 0.99766) < 0.0005, `R ${s.distAu}`);
  });
  test('moon matches Meeus example 47.a (1992-04-12 0h TD) within the stated ~0.3°', () => {
    const m = core.moonEcliptic(Date.UTC(1992, 3, 12) - DELTA_T_1992_S * 1000);
    assert.ok(Math.abs(angDiff(m.lonDeg, 133.162655)) < 0.3, `λ ${m.lonDeg}`);
    assert.ok(Math.abs(m.latDeg - -3.229126) < 0.3, `β ${m.latDeg}`);
    assert.ok(Math.abs(m.distKm - 368409.7) < 500, `Δ ${m.distKm}`);
  });
  test('moon parallax at the tower stays under 1.1°', () => {
    for (let k = 0; k < 400; k++) {
      const ms = Date.UTC(2026, 0, 1) + k * 0.73 * 86400e3;
      const m = core.moonState(ms);
      const geo = core.mul3(core.celestialMatrix(ms), m.geoEq);
      const d = core.angularDistanceDeg(geo, m.dir);
      assert.ok(d < 1.1, `parallax ${d}° at ${new Date(ms).toISOString()}`);
    }
  });
});

describe('atmospheric refraction', () => {
  const arcmin = (deg) => deg * 60;
  test('standard atmosphere scale: 0.985 at sea level, 0.293 at 11 km', () => {
    assert.ok(Math.abs(core.refractionScale(0) - (1013.25 / 1010) * (283 / 288.15)) < 1e-4);
    assert.ok(Math.abs(core.refractionScale(11000) - (226.32 / 1010) * (283 / 216.65)) < 2e-3);
    for (let h = 0; h < 40000; h += 500) assert.ok(core.refractionScale(h + 500) < core.refractionScale(h), `not falling at ${h} m`);
  });
  test('textbook values (Meeus ch. 16, 1010 hPa / 10 °C): 34.5′ at the apparent horizon, ~1′ at 45°, 0 at the zenith', () => {
    const k = core.refractionScale(0);
    assert.ok(Math.abs(arcmin(core.unrefractionDeg(0)) / k - 34.5) < 0.2, `horizon ${arcmin(core.unrefractionDeg(0)) / k}′`);
    assert.ok(Math.abs(arcmin(core.refractionDeg(45)) / k - 1.0) < 0.03, `45° ${arcmin(core.refractionDeg(45)) / k}′`);
    assert.ok(Math.abs(arcmin(core.unrefractionDeg(45)) / k - 1.0) < 0.03);
    assert.ok(arcmin(core.refractionDeg(90)) < 0.01);
    for (let h = -1; h < 89; h += 0.5) assert.ok(core.refractionDeg(h + 0.5) < core.refractionDeg(h), `not falling at ${h}°`);
  });
  test('Sæmundsson and Bennett invert each other within 0.1′ from the horizon up (0.2′ to −0.5°)', () => {
    for (let h = -0.5; h <= 89.5; h += 0.1) {
      const app = h + core.refractionDeg(h);
      const back = app - core.unrefractionDeg(app);
      const e = Math.abs(arcmin(back - h));
      assert.ok(e < (h >= 0 ? 0.1 : 0.2), `${h.toFixed(1)}°: ${e.toFixed(3)}′`);
    }
  });
  test('refractDir lifts the elevation and keeps the azimuth', () => {
    const d = core.azElToDir(123, 2);
    const r = core.dirToAzEl(core.refractDir(d, 3100));
    assert.ok(Math.abs(r.az - 123) < 1e-9);
    assert.ok(Math.abs(r.el - (2 + core.refractionDeg(2, 3100))) < 1e-9);
  });
  test('skyState: apparent sun and moon by default, true places kept, eclipse geometry unchanged', () => {
    const p = core.resolvePreset({ floor: 22 });
    const ms = Date.UTC(2026, 2, 3, 10, 40);   // lunar eclipse 2026-03-03, moon low in the east at the tower
    const on = core.skyState(ms, p), off = core.skyState(ms, p, { refraction: false });
    for (const b of ['sun', 'moon']) {
      const a = on.real[b], t = off.real[b];
      assert.ok(Math.abs(a.trueEl - t.el) < 1e-12 && Math.abs(a.az - t.az) < 1e-9);
      assert.ok(Math.abs(a.el - t.el - core.refractionDeg(t.el, p.edge.altitudeM)) < 1e-9, `${b} lift`);
      assert.equal(a.illumination, t.illumination);
    }
    assert.ok(off.real.sun.trueEl === undefined);
    assert.deepEqual(on.real.eclipse, off.real.eclipse);
  });
  test('the sun sets later: 2.5–3 min on Floor 1, less higher up', (t) => {
    const delay = (floor) => {
      const alt = core.resolvePreset({ floor }).edge.altitudeM;
      const t0 = Date.UTC(2026, 11, 16, 7, 30);   // 16:30 JST
      const setAt = (el) => crossing((ms) => el(ms) < 0, t0, t0 + 3600e3, 1, 5e3);
      return (setAt((ms) => core.apparentBody(core.sunState(ms), alt).el) - setAt((ms) => core.sunState(ms).el)) / 1000;
    };
    const d1 = delay(1), d100 = delay(100);
    t.diagnostic(`sunset delay: Floor 1 ${d1.toFixed(0)} s, Floor 100 ${d100.toFixed(0)} s`);
    assert.ok(d1 > 150 && d1 < 180, `Floor 1 ${d1} s`);
    assert.ok(d100 > 40 && d100 < d1, `Floor 100 ${d100} s`);
  });
});

describe('floor fog over the day', () => {
  const V = (m) => core.fogDensityForVisibility(m);
  const CURVE = [[0, V(40)], [6, V(15)], [12, V(300)], [18, V(15)], [21, V(25)]];   // the README example
  test('visibility ↔ FogExp2 density: exp(−(ρV)²) = 5%', () => {
    for (const m of [15, 40, 300, 5000]) {
      assert.ok(Math.abs(Math.exp(-((V(m) * m) ** 2)) - 0.05) < 1e-12);
      assert.ok(Math.abs(core.fogVisibilityM(V(m)) - m) < 1e-9);
    }
    assert.ok(Math.abs(V(15) - 0.1154) < 1e-4 && Math.abs(V(300) - 0.00577) < 1e-5);
    assert.equal(core.fogVisibilityM(0), Infinity);
  });
  test('the curve runs through its points, wraps round midnight and never overshoots', () => {
    for (const [h, d] of CURVE) assert.ok(Math.abs(core.fogCurveDensity(CURVE, h) - d) < 1e-12, `at ${h} h`);
    for (let h = 0; h < 24; h += 0.25) assert.ok(Math.abs(core.fogCurveDensity(CURVE, h) - core.fogCurveDensity(CURVE, h + 24)) < 1e-12);
    assert.ok(Math.abs(core.fogCurveDensity(CURVE, 23.999) - core.fogCurveDensity(CURVE, 0)) < 1e-4, 'jump at midnight');
    const pts = [...CURVE].sort((a, b) => a[0] - b[0]);
    pts.forEach(([h0, d0], i) => {
      const [h1raw, d1] = pts[(i + 1) % pts.length], h1 = h1raw <= h0 ? h1raw + 24 : h1raw;
      for (let h = h0; h <= h1; h += 0.05) {
        const d = core.fogCurveDensity(CURVE, h);
        assert.ok(d >= Math.min(d0, d1) * (1 - 1e-9) && d <= Math.max(d0, d1) * (1 + 1e-9), `${h.toFixed(2)} h: ${d}`);
      }
    });
    // order of the points does not matter; hour 24 is midnight
    assert.ok(Math.abs(core.fogCurveDensity([...CURVE].reverse(), 9) - core.fogCurveDensity(CURVE, 9)) < 1e-12);
    assert.ok(Math.abs(core.fogCurveDensity([[24, 0.1], [12, 0.01]], 0) - 0.1) < 1e-12);
  });
  test('fogDensityAt: the tower clock (JST) drives the curve; no curve keeps the static fog.density', () => {
    const p = core.resolvePreset({ floor: 9, fog: { densityCurve: CURVE } });
    assert.ok(Math.abs(core.fogDensityAt(p, Date.UTC(2026, 11, 16, 3, 0)) - V(300)) < 1e-12, 'noon JST = 03:00 UTC');
    assert.ok(Math.abs(core.fogDensityAt(p, Date.UTC(2026, 11, 16, 9, 0)) - V(15)) < 1e-12, '18:00 JST');
    const q = core.resolvePreset({ floor: 9, fog: { density: 0.002 } });
    assert.equal(core.fogDensityAt(q, Date.UTC(2026, 11, 16, 3, 0)), 0.002);
    assert.equal(core.fogDensityAt(core.resolvePreset({ floor: 9 }), 0), core.PRESET_DEFAULTS.fog.density);
    assert.equal(core.PRESET_DEFAULTS.fog.densityCurve, null);
  });
  test('fogDensityAt scale (setFogScale): the curve keeps its shape, only its strength changes', () => {
    const p = core.resolvePreset({ floor: 9, fog: { densityCurve: CURVE } });
    const at = (h, scale) => core.fogDensityAt(p, Date.UTC(2026, 11, 16, h - 9 + 24, 30), scale == null ? undefined : { scale });
    for (const k of [0.25, 0.5, 2]) {
      for (let h = 0; h < 24; h++) {
        assert.ok(Math.abs(at(h, k) / at(h) - k) < 1e-12, `${h} h × ${k}`);   // every hour by the same factor
      }
      // so the rise and fall keep their timing: the densest and clearest hours stay where they were
      const hrs = [...Array(24).keys()];
      const maxH = (f) => hrs.reduce((b, h) => (f(h) > f(b) ? h : b), 0);
      assert.equal(maxH((h) => at(h, k)), maxH((h) => at(h)));
    }
    assert.equal(at(6, 1), at(6), 'scale 1 is the preset');
    assert.equal(at(6, 0), 0, 'scale 0: no floor fog');
    assert.equal(at(6, 1e6), core.FOG_DENSITY_MAX, 'never past FOG_DENSITY_MAX');
    const q = core.resolvePreset({ floor: 9, fog: { density: 0.002 } });
    assert.ok(Math.abs(core.fogDensityAt(q, 0, { scale: 0.5 }) - 0.001) < 1e-15, 'a static fog.density scales too');
  });
  test('fogFade: smooth, even in log terms, exact at both ends', () => {
    assert.equal(core.fogFade(1, 0.25, 0, 10), 1);
    assert.equal(core.fogFade(1, 0.25, 10, 10), 0.25);
    assert.equal(core.fogFade(1, 0.25, 99, 10), 0.25);
    assert.equal(core.fogFade(1, 0.25, 0, 0), 0.25, 'no fade: at once');
    assert.ok(Math.abs(core.fogFade(1, 0.25, 5, 10) - 0.5) < 1e-12, 'half way = the geometric mean');
    let last = 1;
    for (let t = 0; t <= 10; t += 0.25) { const v = core.fogFade(1, 0.25, t, 10); assert.ok(v <= last + 1e-15, `${t} s`); last = v; }
    assert.equal(core.fogFade(0.5, 0, 10, 10), 0, 'fading out ends at exactly 0');
    assert.ok(core.fogFade(0.5, 0, 9.9, 10) < 1e-4, 'and is nearly there before');
    assert.ok(core.fogFade(0, 0.01, 0.1, 10) < 1e-5, 'fading in from 0 starts from (nearly) nothing');
  });
  test('validatePreset checks the curve', () => {
    assert.deepEqual(core.validatePreset({ floor: 9, fog: { densityCurve: CURVE } }), []);
    assert.deepEqual(core.validatePreset({ floor: 9, fog: { densityCurve: null } }), []);
    const bad = (c) => core.validatePreset({ floor: 9, fog: { densityCurve: c } });
    assert.ok(bad([[6, 0.1]]).length, 'one point');
    assert.ok(bad([[0, 0.1], [24, 0.2]]).length, '0 and 24 are the same hour');
    assert.ok(bad([[0, 0.1], [25, 0.2]]).length, 'hour past 24');
    assert.ok(bad([[0, 0.1], [12, 0.6]]).length, 'density past FOG_DENSITY_MAX');
    assert.ok(bad([[0, 0.1], [12]]).length, 'not a pair');
    assert.ok(bad('dawn').length, 'not an array');
    assert.deepEqual(core.validatePreset({ floor: 9, fog: { densityCurve: CURVE, heightM: 30 } }), []);
    assert.ok(core.validatePreset({ floor: 9, fog: { heightM: 0 } }).length, 'heightM below 1 m');
    assert.equal(core.PRESET_DEFAULTS.fog.heightM, null);
  });
});

describe('planets', () => {
  // places from JPL's approximate elements: their own stated error is up to ~10′ for Saturn
  const PLACE_ARCMIN = { mercury: 1.5, venus: 2.5, mars: 1.0, jupiter: 3.5, saturn: 9, uranus: 2.5, neptune: 1.5 };
  const MAG = { mars: 0.1, saturn: 0.01 };   // Mars: season / rotation terms left out; Saturn: its ring tilt follows the 8′ place

  test('geocentric places, distances, phase angles and magnitudes against JPL Horizons', () => {
    for (const h of HORIZONS.geocentric.rows) {
      const s = core.planetState(h.planet, Date.parse(h.utc));
      const at = `${h.planet} ${h.utc}`;
      const sep = core.angularDistanceDeg(s.eq, core.raDecToVec(h.raDeg, h.decDeg)) * 60;
      assert.ok(sep < PLACE_ARCMIN[h.planet], `${at}: ${sep.toFixed(2)}′ off`);
      assert.ok(Math.abs(s.distAu / h.distAu - 1) < 2e-3, `${at}: Δ ${s.distAu} vs ${h.distAu}`);
      assert.ok(Math.abs(s.sunDistAu / h.sunDistAu - 1) < 2e-3, `${at}: r ${s.sunDistAu} vs ${h.sunDistAu}`);
      assert.ok(Math.abs(s.phaseAngleDeg - h.phaseAngleDeg) < 0.05, `${at}: α ${s.phaseAngleDeg} vs ${h.phaseAngleDeg}`);
      assert.ok(Math.abs(s.mag - h.mag) < (MAG[h.planet] ?? 0.005), `${at}: V ${s.mag.toFixed(3)} vs ${h.mag}`);
    }
  });

  test('azimuth and elevation at 35°N 135°E against JPL Horizons', () => {
    for (const h of HORIZONS.topocentric.rows) {
      const s = core.planetState(h.planet, Date.parse(h.utc));
      const sep = core.angularDistanceDeg(s.dir, core.azElToDir(h.azDeg, h.elDeg)) * 60;
      assert.ok(sep < PLACE_ARCMIN[h.planet] + 0.5, `${h.planet} ${h.utc}: ${sep.toFixed(2)}′ off`);
    }
  });

  test('the planets go through the same celestial matrix as the sun, moon and stars', () => {
    const ms = Date.UTC(2026, 11, 16, 12);
    for (const s of core.planetsState(ms)) {
      const d = core.eqToWorld(ms, s.eq);
      assert.ok(Math.hypot(d[0] - s.dir[0], d[1] - s.dir[1], d[2] - s.dir[2]) < 1e-12, s.name);
    }
  });

  test('Saturn\'s rings: widest in October 2017, edge-on to Earth on 2025-03-23', () => {
    assert.ok(Math.abs(core.planetState('saturn', Date.UTC(2017, 9, 16)).ringTiltDeg) > 26.5);
    assert.ok(Math.abs(core.planetState('saturn', Date.UTC(2025, 2, 23)).ringTiltDeg) < 0.1);
  });

  test('Mercury and Venus stay near the sun', () => {
    let maxM = 0, maxV = 0;
    for (let ms = Date.UTC(2020, 0, 1); ms < Date.UTC(2032, 0, 1); ms += 2 * 86400000) {
      maxM = Math.max(maxM, core.planetState('mercury', ms).elongationDeg);
      maxV = Math.max(maxV, core.planetState('venus', ms).elongationDeg);
    }
    assert.ok(maxM > 26 && maxM < 28.5, `Mercury up to ${maxM}°`);
    assert.ok(maxV > 45.5 && maxV < 47.5, `Venus up to ${maxV}°`);
  });
});

describe('eclipse table (NASA 2001–2100)', () => {
  const all = core.eclipsesBetween(-Infinity, Infinity);
  const solar = all.filter((e) => e.kind === 'solar'), lunar = all.filter((e) => e.kind === 'lunar');

  test('has every catalogued eclipse, in time order, with the acknowledgment', () => {
    assert.equal(solar.length, 224);
    assert.equal(lunar.length, 228);
    for (let i = 1; i < all.length; i++) assert.ok(all[i].utMs >= all[i - 1].utMs);
    const info = core.eclipseTableInfo();
    assert.match(info.acknowledgment.solar, /Fred Espenak/);
    assert.match(info.acknowledgment.lunar, /Jean Meeus/);
  });

  test('lunar magnitudes and phase durations match NASA', (t) => {
    const dU = [], dP = [], dur = [];
    for (const e of lunar) {
      const st = (t) => core.eclipseState(core.sunState(t), core.moonState(t)).lunar;
      const g = st(e.utMs);
      dU.push(g.umbralMagnitude - e.umbralMag);
      dP.push(g.penumbralMagnitude - e.penumbralMag);
      const t0 = e.utMs - 4.5 * 3600e3, t1 = e.utMs + 4.5 * 3600e3;
      for (const [key, pred] of [['penumbralMin', (x) => x.penumbralMagnitude > 0], ['partialMin', (x) => x.umbralMagnitude > 0], ['totalMin', (x) => x.umbralMagnitude >= 1]]) {
        if (e[key] == null) continue;
        const p = (t) => pred(st(t));
        const a = crossing(p, t0, e.utMs, 1, 30e3), b = crossing(p, e.utMs, t1, -1, 30e3);
        if (a != null && b != null) dur.push((b - a) / 60e3 - e[key]);
      }
    }
    const u = stats(dU), p = stats(dP), d = stats(dur);
    t.diagnostic(`umbral Δ max ${u.max.toFixed(4)} · penumbral Δ max ${p.max.toFixed(4)} · duration Δ max ${d.max.toFixed(2)} min (n ${d.n})`);
    assert.ok(u.max < 0.002, `umbral magnitude Δ max ${u.max}`);
    assert.ok(p.max < 0.002, `penumbral magnitude Δ max ${p.max}`);
    assert.ok(d.n > 400, `durations checked ${d.n}`);
    assert.ok(d.max < 3, `phase duration Δ max ${d.max} min`);
  });

  test('solar magnitude at NASA\'s point of greatest eclipse matches', (t) => {
    const dM = [], dA = [];
    for (const e of solar) {
      const obs = { latDeg: e.greatestLatDeg, lonDeg: e.greatestLonDeg };
      const sun = core.sunState(e.utMs, obs), s = core.eclipseState(sun, core.moonState(e.utMs, null, obs)).solar;
      if (e.sunAltDeg >= 5) dM.push(s.magnitude - e.magnitude);
      dA.push(sun.el - e.sunAltDeg);
    }
    const m = stats(dM), a = stats(dA);
    t.diagnostic(`magnitude Δ median ${m.median.toFixed(4)} p95 ${m.p95.toFixed(4)} · sun altitude Δ p95 ${a.p95.toFixed(2)}°`);
    assert.ok(m.median < 0.003, `magnitude Δ median ${m.median}`);
    assert.ok(m.p95 < 0.03, `magnitude Δ p95 ${m.p95}`);
    // NASA lists whole-degree positions, so the sun's altitude there agrees to about a degree
    assert.ok(a.p95 < 1.5, `sun altitude Δ p95 ${a.p95}°`);
  });

  test('what the tower sees matches NASA JSEX at 35°N 135°E', (tc) => {
    const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
    const hms = /^\d\d:\d\d:\d\d$/;
    const toMs = (y, m, d, s) => { const [h, mi, se] = s.split(':').map(Number); return Date.UTC(y, m - 1, d, h, mi, se) - 9 * 3600e3; };
    const at = (t) => core.eclipseState(core.sunState(t), core.moonState(t))?.solar;
    const dT = [], dMag = [];
    for (const r of JSEX) {
      const [ys, mo, ds] = r[0].split('-'); const y = +ys, m = MON[mo], d = +ds;
      const noon = Date.UTC(y, m - 1, d, 12) - 9 * 3600e3;
      const e = solar.find((x) => Math.abs(x.utMs - noon) < 36 * 3600e3);
      assert.ok(e, `JSEX ${r[0]} not in the table`);
      const inside = (t) => { const x = at(t); return !!x && x.obscuration > 0; };
      const t0 = e.utMs - 4 * 3600e3, t1 = e.utMs + 4 * 3600e3;
      const start = crossing(inside, t0, t1, 1), end = start != null ? crossing(inside, start, t1, -1) : null;
      if (hms.test(r[2]) && start != null) dT.push((start - toMs(y, m, d, r[2])) / 1000);
      if (hms.test(r[9]) && end != null) dT.push((end - toMs(y, m, d, r[9])) / 1000);
      if (hms.test(r[5])) {
        let best = -1, tMax = null;
        for (let t = start; t <= end; t += 5000) { const x = at(t); if (x && x.magnitude > best) { best = x.magnitude; tMax = t; } }
        dT.push((tMax - toMs(y, m, d, r[5])) / 1000);
        dMag.push(best - Number(r[11]));
      }
    }
    const t = stats(dT), g = stats(dMag);
    tc.diagnostic(`contact Δ median ${t.median.toFixed(0)} s p95 ${t.p95.toFixed(0)} s max ${t.max.toFixed(0)} s (n ${t.n}) · magnitude Δ max ${g.max.toFixed(4)}`);
    assert.ok(t.median < 45, `contact time Δ median ${t.median} s`);
    assert.ok(t.p95 < 100, `contact time Δ p95 ${t.p95} s`);
    assert.ok(t.max < 240, `contact time Δ max ${t.max} s (grazing eclipses are the worst)`);
    assert.ok(g.max < 0.015, `magnitude Δ max ${g.max}`);
    const visible = solar.filter((e) => core.eclipseCircumstances(e).visible).length;
    assert.equal(visible, JSEX.length, 'eclipses the tower sees');
  });

  test('no total or annular solar eclipse at the tower in 2001–2100; deepest is 2035-09-02', () => {
    let deepest = null;
    for (const e of solar) {
      const c = core.eclipseCircumstances(e);
      if (!c.visible) continue;
      assert.equal(c.local, 'partial', `${e.date} is ${c.local} at the tower`);
      if (!deepest || c.obscuration > deepest.c.obscuration) deepest = { e, c };
    }
    assert.equal(deepest.e.date, '2035-09-02');
    assert.ok(deepest.c.obscuration > 0.9 && deepest.c.obscuration < 0.95, `obscuration ${deepest.c.obscuration}`);
  });

  test('nothing is eclipsed outside the catalogued windows', () => {
    const ms = Date.UTC(2026, 5, 1, 3);   // no eclipse within days
    assert.equal(core.moonState(ms).eclipse, null);
    const s = core.eclipseState(core.sunState(ms), core.moonState(ms));
    assert.ok(!s?.solar || s.solar.obscuration === 0);
    assert.ok(!s?.lunar || s.lunar.penumbralMagnitude <= 0);
  });
});

describe('floor stack', () => {
  const withStack = (o, fn) => { const keep = core.floorStack(); try { core.setFloorStack(o); fn(); } finally { core.setFloorStack(keep); } };

  test('data/dome-heights.json values are used as they are', () => {
    withStack({ ...core.FLOOR_STACK_DEFAULTS, domeHeightsM: DOMES.domeHeightsM }, () => {
      for (const [f, h] of Object.entries(DOMES.domeHeightsM)) assert.equal(core.domeHeightM(+f), h, `F${f}`);
    });
  });

  test('floor bases add up dome height + slab, and grow with the floor', () => {
    withStack({ ...core.FLOOR_STACK_DEFAULTS, domeHeightsM: DOMES.domeHeightsM }, () => {
      assert.equal(core.floorBaseM(1), 0);
      for (let f = 1; f < 100; f++) {
        const step = core.floorBaseM(f + 1) - core.floorBaseM(f);
        assert.ok(Math.abs(step - core.floorStepM(f)) < 1e-6, `F${f}`);
        assert.ok(step > 100, `F${f} step ${step}`);
      }
      assert.equal(core.floorStepM(80), core.domeHeightM(80) + core.FLOOR_STACK_DEFAULTS.slabThicknessM);
      assert.equal(core.floorAltitudeM(1), core.FLOOR_STACK_DEFAULTS.towerBaseAltitudeM);
    });
  });

  test('slab thickness moves every floor above by the same amount per floor', () => {
    withStack({ ...core.FLOOR_STACK_DEFAULTS, domeHeightsM: DOMES.domeHeightsM, slabThicknessM: 0 }, () => {
      const b0 = core.floorBaseM(80);
      core.setFloorStack({ slabThicknessM: 40 });
      assert.ok(Math.abs(core.floorBaseM(80) - b0 - 79 * 40) < 1e-6);
    });
  });

  test('atmosphere altitude keeps v0.2 values unless asked to follow the stack', () => {
    withStack({ ...core.FLOOR_STACK_DEFAULTS, domeHeightsM: DOMES.domeHeightsM }, () => {
      assert.equal(core.atmosphereAltitudeM(80), 1000 + 79 * 100);
      core.setFloorStack({ atmosphereFollowsStack: true });
      assert.equal(core.atmosphereAltitudeM(80), core.floorAltitudeM(80));
    });
  });

  test('edge regimes are ordered and the sea of clouds lies below Floor 1', () => {
    withStack({ ...core.FLOOR_STACK_DEFAULTS, domeHeightsM: DOMES.domeHeightsM }, () => {
      const order = { below: 0, inside: 1, above: 2 };
      let last = 0;
      for (let f = 1; f <= 100; f++) {
        const e = core.edgeView(f);
        assert.ok(order[e.regime] >= last, `F${f} ${e.regime}`);
        last = order[e.regime];
        assert.ok(e.lowSeaY < -core.floorBaseM(f), `F${f} sea`);
      }
    });
  });
});

describe('wind', () => {
  const layers = [core.WIND_LAYERS.deck, core.WIND_LAYERS.sea, { fromDeg: 120, speedMs: 6, seasonal: 0, drift: 0.3, seed: 180 }];
  test('displacement is the integral of the wind (derivative check)', () => {
    for (const layer of layers) {
      for (const ms of [Date.UTC(2023, 0, 1), Date.UTC(2026, 6, 15, 7), Date.UTC(2041, 10, 2, 23)]) {
        const h = 10e3, a = core.windDisplacementM(ms - h, layer), b = core.windDisplacementM(ms + h, layer);
        const v = core.windAt(ms, layer);
        assert.ok(Math.abs((b[0] - a[0]) / 20 - v.vx) < 1e-3, `vx ${layer.seed}`);
        assert.ok(Math.abs((b[1] - a[1]) / 20 - v.vz) < 1e-3, `vz ${layer.seed}`);
      }
    }
  });
  test('is a pure function of the tower clock', () => {
    const ms = Date.UTC(2030, 2, 4, 12, 34, 56);
    assert.deepEqual(core.windDisplacementM(ms, core.WIND_LAYERS.deck), core.windDisplacementM(ms, core.WIND_LAYERS.deck));
    assert.deepEqual(core.windDisplacementM(core.WIND_ORIGIN_MS, core.WIND_LAYERS.sea), [0, 0]);
  });
  test('the deck wind is a winter jet and a summer breeze', () => {
    const mean = (y, m) => { let s = 0; for (let d = 0; d < 28; d++) s += core.windAt(Date.UTC(y, m, d + 1, 6), core.WIND_LAYERS.deck).speedMs; return s / 28; };
    const winter = mean(2027, 0), summer = mean(2027, 6);
    assert.ok(winter > 50 && winter < 70, `January ${winter}`);
    assert.ok(summer > 20 && summer < 40, `July ${summer}`);
  });
});

describe('stars and presets', () => {
  const cat = core.parseStarFile(fs.readFileSync(path.join(SKY, 'data', 'bsc5.bin')).buffer.slice(0));
  core.setStarCatalog(cat);

  test('the pole star stands on the tower\'s celestial pole', () => {
    const tower = core.getStarCatalog({ mode: 'aincrad' });
    const i = core.starIndexByHr(tower, core.POLE_STAR.hr);
    assert.ok(i >= 0, 'pole star in the catalogue');
    const info = core.starInfo(tower, core.POLE_STAR.hr);
    const d = core.angularDistanceDeg(info.eq, [0, 0, 1]);
    assert.ok(d < 0.01, `pole star ${d}° from the pole`);
  });

  test('POLE_STAR resolves in a floor constellation', () => {
    const tower = core.getStarCatalog({ mode: 'aincrad' });
    const def = readJson(path.join(SKY, 'constellations', 'floor-080.sample.json'));
    const entry = (def.constellations || def).find((c) => c.ref === 'POLE_STAR');
    assert.ok(entry, 'sample has a POLE_STAR entry');
    const r = core.resolveConstellation(tower, entry);
    assert.ok(r.stars.length === 1, 'one star');
    assert.deepEqual(r.warnings || [], []);
  });

  test('meteors are the same for the same moment', () => {
    const a = core.meteorsBetween(Date.UTC(2026, 7, 12, 15), Date.UTC(2026, 7, 12, 16));
    const b = core.meteorsBetween(Date.UTC(2026, 7, 12, 15), Date.UTC(2026, 7, 12, 16));
    assert.deepEqual(a, b);
    assert.ok(a.length > 0, 'Perseids peak has meteors');
  });

  test('resolving a preset never changes the shared defaults', () => {
    const before = JSON.stringify(core.PRESET_DEFAULTS);
    core.resolvePreset({ floor: 80, clouds: { speed: 3 }, stars: { brightness: 2 } });
    core.resolvePreset({ floor: 12, dome: { heightM: 999 } });
    assert.equal(JSON.stringify(core.PRESET_DEFAULTS), before);
  });

  test('a dome with no look of its own shows the real sky (no seam at its edge)', () => {
    const real = (pr) => core.resolvePreset(pr).domeShowsReal;
    assert.equal(real({ floor: 21 }), true);
    assert.equal(real({ floor: 21, fog: { density: 0.001, densityCurve: [[6, 0.002], [12, 0.0005]] } }), true);   // floor fog is not a dome look
    assert.equal(real({ floor: 21, weather: { type: 'rain', intensity: 0.5 }, dome: { heightM: 300, edgeFeatherM: 100 } }), true);
    assert.equal(real({ floor: 21, time: { lock: 'dusk' } }), false);
    assert.equal(real({ floor: 21, time: { offsetHours: 2 } }), false);
    for (const [k, look] of Object.entries({ atmosphere: { tint: '#ffffff' }, clouds: { coverage: 0.5 }, stars: { brightness: 2 },
      sun: { scale: 2 }, moon: { glow: 2 } })) assert.equal(real({ floor: 21, [k]: look }), false, k);
    assert.equal(real({ floor: 21, fog: { horizonHaze: 0.2 } }), false);
    assert.equal(real({ floor: 21, fog: { color: '#808080' } }), false);
    assert.equal(real({ floor: 21, specials: { aurora: { color: '#80ffa0' } } }), false);
    assert.equal(real({ floor: 21, dome: { seams: 0.3 } }), false);
    assert.equal(real({ floor: 80, dome: { areas: [{ shape: 'disk', radiusM: 900, show: 'blocked' }] } }), false);   // no projection at all
    assert.equal(core.resolvePreset({ floor: 21 }).dome.lightingFrom, 'real');
    assert.equal(core.resolvePreset({ floor: 21, clouds: { coverage: 0.5 } }).dome.lightingFrom, 'dome');
    const r = core.resolvePreset({ floor: 21 });
    assert.equal(core.resolvePreset(r).domeShowsReal, true);   // resolving again keeps it
  });

  test('the dome edge also fades by angle (edgeFadeDeg, default 8, 0–30)', () => {
    assert.equal(core.resolvePreset({ floor: 94 }).dome.edgeFadeDeg, 8);
    assert.equal(core.resolvePreset({ floor: 94, dome: { edgeFadeDeg: 0 } }).dome.edgeFadeDeg, 0);
    const errs = (pr) => { const r = core.validatePreset(pr); return Array.isArray(r) ? r : r.errors || []; };
    assert.deepEqual(errs({ floor: 94, dome: { edgeFadeDeg: 12 } }), []);
    assert.ok(errs({ floor: 94, dome: { edgeFadeDeg: 31 } }).some((e) => e.includes('edgeFadeDeg')));
  });

  test('an incomplete or mistyped preset is reported, and resolving it uses only what it can', () => {
    const errs = (pr) => core.validatePreset(pr);
    const area = (a) => ({ floor: 94, dome: { areas: [{ show: 'projection', ...a }] } });
    // the shapes need their size (Codex round 2: a rect with no size passed and then threw)
    for (const [a, field] of [[{ shape: 'rect' }, 'size'], [{ shape: 'rect', size: [10] }, 'size'], [{ shape: 'rect', size: [10, 0] }, 'size'],
      [{ shape: 'disk' }, 'radiusM'], [{ shape: 'disk', radiusM: 0 }, 'radiusM'], [{ shape: 'disk', radiusM: '5' }, 'radiusM'],
      [{ shape: 'ring', outerM: 10 }, 'innerM'], [{ shape: 'ring', innerM: 50, outerM: 10 }, 'innerM'], [{ shape: 'disk', radiusM: 5, center: [0] }, 'center']]) {
      assert.ok(errs(area(a)).some((e) => e.includes(field)), JSON.stringify(a));
      assert.deepEqual(core.resolvePreset(area(a)).dome.areas, [], 'an area that cannot be drawn is left out: ' + JSON.stringify(a));
    }
    assert.deepEqual(errs(area({ shape: 'rect', size: [10, 20] })), []);
    assert.deepEqual(errs(area({ shape: 'ring', innerM: 0, outerM: 20 })), []);
    assert.ok(errs({ floor: 94, dome: { areas: [null] } }).length);
    // null is not "left out": a section or a value given as null is reported, and resolves to the default
    for (const [pr, field] of [[{ floor: 94, dome: null }, 'dome'], [{ floor: 94, atmosphere: null }, 'atmosphere'], [{ floor: 94, weather: 'snow' }, 'weather'],
      [{ floor: 94, dome: { edgeFadeDeg: null } }, 'edgeFadeDeg'], [{ floor: 94, clouds: { color: null } }, 'clouds.color'], [{ floor: 94, dome: { areas: null } }, 'areas']]) {
      assert.ok(errs(pr).some((e) => e.includes(field)), JSON.stringify(pr));
      const p = core.resolvePreset(pr);
      assert.equal(p.dome.edgeFadeDeg, 8); assert.equal(p.atmosphere.turbidity, 1); assert.equal(p.weather.type, 'clear'); assert.equal(p.clouds.color, '#ffffff');
      assert.equal(p.dome.areas.length, 1, 'the default disk');
    }
    // where the schema allows null, it is fine
    assert.deepEqual(errs({ floor: 94, fog: { color: null, heightM: null, densityCurve: null }, time: { lock: null }, specials: { aurora: null }, atmosphere: { gradient: null } }), []);
  });

  // Follow-up to v0.3 (area limits): sizes past 32-bit floats reached the shaders as Infinity
  test('dome area sizes and each centre coordinate are bounded at 1e7 m', () => {
    const LIMIT = 1e7;
    const items = readJson(path.join(SKY, 'sky-preset.schema.json')).properties.dome.properties.areas.items.properties;
    for (const k of ['radiusM', 'innerM', 'outerM']) assert.equal(items[k].maximum, LIMIT, `schema ${k}`);
    assert.equal(items.size.items.maximum, LIMIT, 'schema size');
    assert.deepEqual([items.center.items.minimum, items.center.items.maximum], [-LIMIT, LIMIT], 'schema center');
    const area = (a) => ({ floor: 60, dome: { areas: [{ show: 'projection', ...a }] } });
    // [area, reported field or null, kept after resolving]
    const cases = [
      [{ shape: 'disk', radiusM: 1e60 }, 'radiusM', false], [{ shape: 'disk', radiusM: LIMIT * 1.0000001 }, 'radiusM', false], [{ shape: 'disk', radiusM: LIMIT }, null, true],
      [{ shape: 'rect', size: [1e40, 10] }, 'size', false], [{ shape: 'rect', size: [10, LIMIT] }, null, true],
      [{ shape: 'ring', innerM: 0, outerM: 2e7 }, 'outerM', false], [{ shape: 'ring', innerM: 0, outerM: LIMIT }, null, true],
      [{ shape: 'disk', radiusM: 100, center: [1e45, 0] }, 'center', false], [{ shape: 'disk', radiusM: 100, center: [0, -2e7] }, 'center', false],
      [{ shape: 'disk', radiusM: 100, center: [LIMIT + 1, 0] }, 'center', false],
      [{ shape: 'disk', radiusM: 100, center: [0, -LIMIT - 1] }, 'center', false],
      [{ shape: 'disk', radiusM: 100, center: [-LIMIT, LIMIT] }, null, true],
      [{ shape: 'disk', radiusM: 100, center: [LIMIT, -LIMIT] }, null, true],
      [{ shape: 'disk', radiusM: 500000 }, null, true]   // Floor 5's crater disk
    ];
    for (const [a, field, kept] of cases) {
      const pr = area(a), errs = core.validatePreset(pr);
      if (field) assert.ok(errs.some((e) => e.startsWith(`dome.areas[0].${field}:`)), `${JSON.stringify(a)} is reported: ${errs.join('; ')}`);
      else assert.deepEqual(errs, [], JSON.stringify(a));
      const got = core.resolvePreset(pr).dome.areas;
      assert.equal(got.length, kept ? 1 : 0, `${JSON.stringify(a)} is ${kept ? 'kept' : 'left out'}`);
    }
    // A direct setPreset call uses the resolved disk even if validation reports fields the disk
    // does not use. The renderer only needs the resolved centre and radius for this shape.
    for (const unused of [{ size: 2 }, { size: {} }, { innerM: 'x' }]) {
      const pr = area({ shape: 'disk', radiusM: 2000, ...unused });
      const got = core.resolvePreset(pr).dome.areas;
      assert.equal(got.length, 1, JSON.stringify(unused));
      assert.equal(got[0].radiusM, 2000, JSON.stringify(unused));
    }
    // a rotation is an angle: any finite number is fine, and it reaches the renderer within one turn
    for (const r of [-30, 0, 45, 360, 725, -1e6, 1e60, -1e300]) {
      const pr = area({ shape: 'rect', size: [10, 20], rotationDeg: r });
      assert.deepEqual(core.validatePreset(pr), [], `rotationDeg ${r}`);
      const got = core.resolvePreset(pr).dome.areas[0].rotationDeg;
      assert.ok(Math.abs(got) <= 360 && Number.isFinite(Math.fround(got * Math.PI / 180)), `rotationDeg ${r} resolves to ${got}`);
      if (Math.abs(r) <= 360) assert.equal(got, r, 'kept as written within one turn');
      else if (Math.abs(r) < 1e15) assert.ok(Math.abs(Math.cos((got - r) * Math.PI / 180) - 1) < 1e-9, `${r}° and ${got}° are the same angle`);
    }
    // every number a shipped preset's areas hand to the shaders fits a 32-bit float
    const dir = path.join(SKY, 'presets');
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && n !== 'index.json')) {
      for (const a of core.resolvePreset(readJson(path.join(dir, f))).dome.areas) {
        const vs = [...a.center, a.radiusM, a.innerM, a.outerM, ...(a.size || []), a.rotationDeg].filter((v) => v !== undefined);
        assert.ok(vs.every((v) => Number.isFinite(Math.fround(v)) && Math.abs(v) <= LIMIT), `${f}: ${JSON.stringify(a)}`);
      }
    }
  });

  // Codex round 3: the schema's own types and ranges, field by field. Every number and colour outside
  // an array is found in sky-preset.schema.json itself, so a field added there and not to sky-core fails here.
  const SCHEMA = readJson(path.join(SKY, 'sky-preset.schema.json'));
  const HEX_PATTERN = '^#[0-9a-fA-F]{6}$';
  const schemaFields = () => {
    const deref = (o) => (o && o.$ref ? SCHEMA.$defs[o.$ref.split('/').pop()] : o);
    const numbers = [], colours = [];
    const walk = (node, at) => {
      node = deref(node);
      const alts = [node, ...(node.oneOf || []).map(deref)];
      const nullable = alts.some((a) => a.type === 'null');
      const num = alts.find((a) => a.type === 'number' || a.type === 'integer');
      if (num) { numbers.push({ at, lo: num.minimum, hi: num.maximum, nullable }); return; }
      if (alts.some((a) => a.pattern === HEX_PATTERN)) { colours.push({ at, nullable }); return; }
      for (const a of alts) if (a.type === 'object' && a.properties) for (const [k, v] of Object.entries(a.properties)) walk(v, at ? `${at}.${k}` : k);
    };
    walk(SCHEMA, '');
    return { numbers, colours };
  };
  const GRAD_DAY = { zenith: '#335577', horizon: '#aabbcc' };
  const presetWith = (at, v) => {
    if (at === 'floor') return { floor: v };
    const pr = { floor: 60 }, keys = at.split('.');
    let o = pr;
    for (const k of keys.slice(0, -1)) o = o[k] ??= {};
    o[keys.at(-1)] = v;
    if (at.startsWith('atmosphere.gradient.') && !at.startsWith('atmosphere.gradient.day.')) pr.atmosphere.gradient.day = { ...GRAD_DAY };
    return pr;
  };
  const valueAt = (p, at) => at.split('.').reduce((x, k) => (x == null ? undefined : x[k]), p);

  test('every number and colour in the schema: validatePreset agrees with it, resolvePreset hands on only usable values', () => {
    const { numbers, colours } = schemaFields();
    assert.ok(numbers.length >= 29 && colours.length >= 13, `${numbers.length} numbers, ${colours.length} colours found`);
    for (const { at, lo, hi, nullable } of numbers) {
      assert.ok(Number.isFinite(lo) && Number.isFinite(hi), `${at} has a range in the schema`);
      for (const v of [lo, hi, (lo + hi) / 2].map((x) => (at === 'floor' ? Math.round(x) : x))) {
        const pr = presetWith(at, v), before = JSON.stringify(pr);
        assert.deepEqual(core.validatePreset(pr), [], `${at} = ${v} is allowed`);
        assert.equal(valueAt(core.resolvePreset(pr), at), v, `${at} = ${v} is kept`);
        assert.equal(JSON.stringify(pr), before, 'resolving never changes the caller\'s preset');
      }
      if (nullable) assert.deepEqual(core.validatePreset(presetWith(at, null)), [], `${at} may be null`);
      const bad = ['bright', true, {}, [1], lo - 1, hi + 1, ...(nullable ? [] : [null])];
      for (const v of [...bad, NaN, Infinity, -Infinity, 1e308]) {
        const pr = presetWith(at, v), before = JSON.stringify(pr);
        if (bad.includes(v)) assert.ok(core.validatePreset(pr).some((e) => e.startsWith(at + ':')), `${at} = ${JSON.stringify(v)} is reported`);
        const got = valueAt(core.resolvePreset(pr), at);
        assert.ok(got === undefined || (got === null && nullable) || (Number.isFinite(got) && got >= lo && got <= hi) || (at === 'dome.heightM' && got > 0),
          `${at} = ${String(v)} resolves to ${got}`);
        assert.equal(JSON.stringify(pr), before, 'resolving never changes the caller\'s preset');
      }
    }
    for (const { at, nullable } of colours) {
      assert.deepEqual(core.validatePreset(presetWith(at, '#a1B2c3')), [], at);
      if (nullable) assert.deepEqual(core.validatePreset(presetWith(at, null)), [], `${at} may be null`);
      for (const v of ['blue', '#abc', 0xffffff, {}, ...(nullable ? [] : [null])]) {
        assert.ok(core.validatePreset(presetWith(at, v)).some((e) => e.startsWith(at + ':')), `${at} = ${JSON.stringify(v)} is reported`);
        const got = valueAt(core.resolvePreset(presetWith(at, v)), at);
        assert.ok(got === undefined || got === null || /^#[0-9a-fA-F]{6}$/.test(got), `${at} = ${JSON.stringify(v)} resolves to ${got}`);
      }
    }
    // a lock hour is one of the names, not anything an object happens to have
    assert.ok(core.validatePreset({ floor: 60, time: { lock: 'toString' } }).length);
    assert.equal(core.resolvePreset({ floor: 60, time: { lock: 'toString' } }).time.lock, null);
    assert.ok(Number.isFinite(core.domeMs(0, core.resolvePreset({ floor: 60, time: { lock: 'toString' } }))));
  });

  test('a gradient needs a colour set with a colour: without one it is reported, and resolves to no gradient', () => {
    const HEXRE = /^#[0-9a-fA-F]{6}$/;
    // [gradient, validates, sets kept after resolving]
    const cases = [[undefined, true, null], [null, true, null], [{ day: GRAD_DAY }, true, ['day']], [{ dusk: GRAD_DAY }, true, ['dusk']], [{ night: GRAD_DAY, mix: 0 }, true, ['night']],
      [{ day: GRAD_DAY, dusk: GRAD_DAY, night: GRAD_DAY }, true, ['day', 'dusk', 'night']], [{ day: { zenith: '#112233' } }, true, ['day']], [{ night: { horizon: '#112233' } }, true, ['night']],
      [{}, false, null], [{ mix: 0.4 }, false, null], [{ mix: 0 }, false, null], [{ day: 'red' }, false, null], ['sunset', false, null], [{ day: null, mix: 0.5 }, false, null],
      // Codex round 4: an empty set passed "at least one set" and was drawn white
      [{ day: {} }, false, null], [{ dusk: {} }, false, null], [{ night: {}, mix: 1 }, false, null], [{ day: GRAD_DAY, dusk: {} }, false, ['day']], [{ day: { zenith: 'blue' } }, false, null]];
    for (const [g, ok, kept] of cases) {
      const pr = { floor: 60, atmosphere: g === undefined ? {} : { gradient: g } }, before = JSON.stringify(pr);
      assert.equal(core.validatePreset(pr).length === 0, ok, JSON.stringify(g));
      const got = core.resolvePreset(pr).atmosphere.gradient;
      assert.deepEqual(got && ['day', 'dusk', 'night'].filter((k) => got[k]), kept, `${JSON.stringify(g)} resolves to ${JSON.stringify(got)}`);
      for (const k of kept || []) assert.ok(HEXRE.test(got[k].zenith) || HEXRE.test(got[k].horizon), `${k} has a colour`);
      assert.equal(JSON.stringify(pr), before, 'resolving never changes the caller\'s preset');
    }
  });

  test('fog curve points at the same moment are reported, and the fog is never NaN (Codex round 4)', () => {
    const DAY = Date.UTC(2026, 5, 20, 15);   // 2026-06-21 00:00 JST
    const clash = { sum: [[0.3, 0.003], [0.1 + 0.2, 0.003], [12, 0.001]], tiny: [[0, 0.003], [1e-16, 0.003], [12, 0.001]],
      wrap: [[0, 0.003], [23.999999999999996, 0.003], [12, 0.001]], six: [[6, 0.003], [6.000000000000001, 0.003], [12, 0.001]],
      chain: [[6, 0.003], [6 + 0.6 / 3600000, 0.002], [6 + 1.2 / 3600000, 0.001], [12, 0.001]], midnight24: [[0, 0.003], [24, 0.003], [12, 0.001]] };
    for (const [k, c] of Object.entries(clash)) {
      const pr = { floor: 60, fog: { densityCurve: c, heightM: 50 } };
      assert.ok(core.validatePreset(pr).some((e) => e.includes('same moment')), `${k} is reported`);
      const p = core.resolvePreset(pr);
      assert.equal(p.fog.densityCurve, null, `${k}: resolving drops the curve`);
      for (let i = 0; i < 96; i++) {
        assert.ok(Number.isFinite(core.fogCurveDensity(c, i / 4)), `${k}: the curve itself at ${i / 4} h`);
        assert.equal(core.fogDensityAt(p, DAY + i * 900000), core.PRESET_DEFAULTS.fog.density, `${k}: the default fog at ${i / 4} h`);
      }
    }
    // neighbours that are distinct moments are kept, and the curve still runs through every point
    for (const c of [[[6, 0.003], [6.0001, 0.002], [12, 0.001]], [[22, 0.002], [2, 0.004], [12, 0.001]], [[0, 0.003], [23.9999, 0.001], [12, 0.002]]]) {
      const pr = { floor: 60, fog: { densityCurve: c } };
      assert.deepEqual(core.validatePreset(pr), [], JSON.stringify(c));
      assert.equal(core.resolvePreset(pr).fog.densityCurve, c);
      for (const [h, d] of c) assert.ok(Math.abs(core.fogCurveDensity(c, h) - d) < 1e-12, `${JSON.stringify(c)} at ${h} h`);
      for (let i = 0; i < 96; i++) assert.ok(Number.isFinite(core.fogCurveDensity(c, i / 4)));
    }
  });

  // Follow-up to v0.3 (structure): the schema's field names, true/false, text and word fields. A small
  // JSON Schema check, enough for the keywords sky-preset.schema.json uses, gives the schema's own answer.
  const typeOfJson = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v);
  const SCHEMA_KEYWORDS = new Set(['$schema', '$id', '$ref', 'title', 'description', 'type', 'enum', 'const', 'minimum', 'maximum', 'exclusiveMinimum',
    'pattern', 'items', 'prefixItems', 'minItems', 'maxItems', 'required', 'properties', 'additionalProperties', 'allOf', 'anyOf', 'oneOf', 'if', 'then', '$defs']);
  const schemaOk = (v, n) => {   // n undefined: no rule (an absent items or then)
    if (n === true || n === undefined) return true;
    if (n === false) return false;
    for (const k of Object.keys(n)) assert.ok(SCHEMA_KEYWORDS.has(k), `the test's schema check does not know "${k}"`);
    if (n.$ref && !schemaOk(v, SCHEMA.$defs[n.$ref.split('/').pop()])) return false;
    const t = typeOfJson(v);
    if (n.type && ![].concat(n.type).some((x) => x === t || (x === 'number' && t === 'integer'))) return false;
    if (n.enum && !n.enum.includes(v)) return false;
    if ('const' in n && n.const !== v) return false;
    if (typeof v === 'number' && ((n.minimum !== undefined && v < n.minimum) || (n.maximum !== undefined && v > n.maximum)
      || (n.exclusiveMinimum !== undefined && v <= n.exclusiveMinimum))) return false;
    if (typeof v === 'string' && n.pattern && !new RegExp(n.pattern).test(v)) return false;
    if (t === 'array') {
      if ((n.minItems !== undefined && v.length < n.minItems) || (n.maxItems !== undefined && v.length > n.maxItems)) return false;
      const pre = n.prefixItems || [];
      for (let i = 0; i < v.length; i++) {
        if (!Object.hasOwn(v, i) || !schemaOk(v[i], i < pre.length ? pre[i] : n.items)) return false;
      }
    }
    if (t === 'object') {
      if (!(n.required || []).every((r) => Object.hasOwn(v, r))) return false;
      for (const [k, x] of Object.entries(v)) {
        if (n.properties && Object.hasOwn(n.properties, k)) { if (!schemaOk(x, n.properties[k])) return false; } else if (n.additionalProperties === false) return false;
      }
    }
    if (n.allOf && !n.allOf.every((x) => schemaOk(v, x))) return false;
    if (n.anyOf && !n.anyOf.some((x) => schemaOk(v, x))) return false;
    if (n.oneOf && n.oneOf.filter((x) => schemaOk(v, x)).length !== 1) return false;
    if (n.if && schemaOk(v, n.if) && !schemaOk(v, n.then)) return false;
    return true;
  };
  // a preset with every field of the schema in it, and one area of each shape
  const FULL_PRESET = () => ({
    $schema: '../sky-preset.schema.json', id: 'full', floor: 60, sample: true, name: { zh: '全部', en: 'All' }, notes: 'every field',
    time: { lock: 'noon', offsetHours: 1 },
    dome: { heightM: 300, edgeFeatherM: 100, edgeFadeDeg: 8, seams: 0.2, lightingFrom: 'dome', areas: [
      { shape: 'ring', show: 'projection', center: [0, 0], innerM: 10, outerM: 200, rotationDeg: 0 },
      { shape: 'disk', show: 'blocked', center: [5, 5], radiusM: 20 },
      { shape: 'rect', show: 'projection', center: [0, 50], size: [30, 40], rotationDeg: 15 }] },
    atmosphere: { turbidity: 2, rayleigh: 1, exposure: 1, tint: '#ffeedd', gradient: { mix: 0.5, day: { ...GRAD_DAY }, dusk: { zenith: '#223344' }, night: { horizon: '#010203' } } },
    fog: { color: '#cccccc', density: 0.001, densityCurve: [[0, 0.001], [12, 0.002]], heightM: 50, horizonHaze: 0.3 },
    clouds: { coverage: 0.5, density: 1, speed: 1, altitudeM: 2000, windDeg: 90, color: '#ffffff' },
    weather: { type: 'snow', intensity: 0.5 }, stars: { brightness: 1, milkyWay: 1 }, sun: { tint: '#ffffff', scale: 1, intensity: 1 },
    moon: { tint: '#ffffff', scale: 1, glow: 1, forcePhase: 0.5 },
    specials: { aurora: { intensity: 1, colorA: '#00ff88', colorB: '#8800ff', speed: 1, nightOnly: false } }, edge: { railing: false }
  });
  // every place the schema has a value, with the values it takes there (enum words, true/false, a colour, the range ends)
  const schemaPlaces = () => {
    const deref = (o) => (o && o.$ref ? { ...SCHEMA.$defs[o.$ref.split('/').pop()], ...o } : o);
    const out = [];
    const walk = (node, at) => {
      node = deref(node);
      const alts = [node, ...(node.oneOf || []).map(deref)], good = [];
      for (const a of alts) {
        if (a.enum) good.push(...a.enum);
        if (a.type === 'boolean') good.push(true, false);
        if (a.pattern) good.push('#a1b2c3');
        else if (a.type === 'string') good.push('text');
        if (a.type === 'number' || a.type === 'integer') good.push(...[a.minimum, a.maximum].filter((x) => x !== undefined));
      }
      if (at.length) out.push({ at, good, closed: alts.some((a) => a.additionalProperties === false) });
      for (const a of alts) {
        if (a.type === 'object' && a.properties) {
          if (!at.length || a.additionalProperties === false) out.push({ at, good: [], closed: a.additionalProperties === false, object: true });
          for (const [k, v] of Object.entries(a.properties)) walk(v, [...at, k]);
        }
        if (a.type === 'array' && at.at(-1) === 'areas') for (const i of [0, 1, 2]) walk(a.items, [...at, i]);
      }
    };
    walk(SCHEMA, []);
    return out;
  };
  const setAt = (o, at, v) => {
    if (!at.length) return v;
    let x = o;
    for (const k of at.slice(0, -1)) x = x[k];
    if (v === undefined) delete x[at.at(-1)]; else x[at.at(-1)] = v;
    return o;
  };
  // what validatePreset checks beyond the schema (the schema cannot say these): a ring's innerM below its outerM
  const BEYOND_SCHEMA = [/innerM, outerM: a ring needs 0 ≤ innerM < outerM/];

  test('an invalid dome shape is reported without looking up inherited names or coercing it', () => {
    const noCoercion = { toString() { assert.fail('a shape object must not be coerced'); } };
    for (const shape of ['constructor', 'toString', '__proto__', ['disk'], noCoercion]) {
      const pr = { floor: 60, dome: { areas: [{ shape, show: 'projection', radiusM: 10 }] } };
      assert.ok(core.validatePreset(pr).some((e) => e.startsWith('dome.areas[0].shape:')));
      assert.deepEqual(core.resolvePreset(pr).dome.areas, []);
    }
  });

  test('preset schema checks use explicit object fields', () => {
    assert.equal(schemaOk(Object.create({ floor: 60 }), SCHEMA), false, 'floor must be an own property');
    const pr = { floor: 60, clouds: { constructor: 1 } };
    assert.equal(schemaOk(pr, SCHEMA), false);
    assert.ok(core.validatePreset(pr).some((e) => e.startsWith('clouds.constructor:')));
  });

  test('holes in the dome area list or coordinate pairs are reported', () => {
    const disk = { shape: 'disk', show: 'projection', radiusM: 10 };
    const rect = { shape: 'rect', show: 'projection' };
    const areas = new Array(2);
    areas[1] = disk;
    const size = new Array(2);
    size[0] = 10;
    for (const [input, field, count] of [
      [new Array(1), 'dome.areas[0]:', 0],
      [areas, 'dome.areas[0]:', 1],
      [[{ ...rect, size }], 'dome.areas[0].size:', 0],
      [[{ ...disk, center: new Array(2) }], 'dome.areas[0].center:', 0],
      [[{ ...disk, size }], 'dome.areas[0].size:', 1]
    ]) {
      const pr = { floor: 60, dome: { areas: input } };
      assert.ok(core.validatePreset(pr).some((e) => e.startsWith(field)), field);
      assert.equal(schemaOk(pr, SCHEMA), false, field);
      assert.equal(core.resolvePreset(pr).dome.areas.length, count, field);
    }
  });

  test('holes in fog curves use the constant fog density', () => {
    const onePoint = new Array(2);
    onePoint[1] = [12, 0.001];
    for (const c of [new Array(2), onePoint, [new Array(2), [12, 0.001]]]) {
      const pr = { floor: 60, fog: { densityCurve: c, density: 0.002 } };
      assert.ok(core.validatePreset(pr).some((e) => e.startsWith('fog.densityCurve[0]')));
      assert.equal(schemaOk(pr, SCHEMA), false);
      const p = core.resolvePreset(pr);
      assert.equal(p.fog.densityCurve, null);
      assert.equal(core.fogDensityAt(p, 0), 0.002);
    }
  });

  test('clouds.style: sculpted unless a preset asks for the soft clouds, and no look of its own', () => {
    const style = (pr) => core.resolvePreset({ floor: 21, ...pr }).clouds.style;
    assert.equal(style({}), 'sculpted');
    assert.equal(style({ clouds: { coverage: 0.5 } }), 'sculpted');
    assert.equal(style({ clouds: { style: 'soft' } }), 'soft');
    for (const bad of ['Soft', '', null, 1, true, ['soft']]) {
      assert.ok(core.validatePreset({ floor: 21, clouds: { style: bad } }).some((e) => e.startsWith('clouds.style:')), JSON.stringify(bad));
      assert.equal(style({ clouds: { style: bad } }), 'sculpted', JSON.stringify(bad));
    }
    // going back to the soft clouds changes nothing else: the dome stays the real sky, and a look stays a look
    const soft = core.resolvePreset({ floor: 21, clouds: { style: 'soft' } });
    assert.equal(soft.domeShowsReal, true);
    assert.equal(soft.dome.lightingFrom, 'real');
    assert.equal(core.resolvePreset(soft).domeShowsReal, true);
    const own = core.resolvePreset({ floor: 21, clouds: { style: 'soft', coverage: 0.5 } });
    assert.equal(own.domeShowsReal, false);
    assert.equal(own.dome.lightingFrom, 'dome');
    for (const { clouds } of [soft, own]) assert.deepEqual({ ...clouds, style: 0, coverage: 0 }, { ...core.PRESET_DEFAULTS.clouds, style: 0, coverage: 0 });
  });

  test('unknown appearance fields leave the dome showing the real sky', () => {
    for (const key of ['atmosphere', 'clouds', 'stars', 'sun', 'moon']) {
      const pr = { floor: 60, [key]: { coverge: 0.8 } };
      assert.ok(core.validatePreset(pr).some((e) => e.startsWith(key + '.coverge:')));
      for (const look of [pr[key], {}, null]) {
        const p = core.resolvePreset({ ...pr, [key]: look });
        assert.equal(p.domeShowsReal, true, key);
        assert.equal(p.dome.lightingFrom, 'real', key);
        assert.equal(core.resolvePreset(p).domeShowsReal, true, key);
      }
    }
    const p = core.resolvePreset({ floor: 60, clouds: { coverge: 0.8, coverage: 0.5 } });
    assert.equal(p.clouds.coverage, 0.5);
    assert.equal(p.domeShowsReal, false);
    assert.equal(p.dome.lightingFrom, 'dome');
    assert.equal(core.resolvePreset(p).domeShowsReal, false);
  });

  test('the test\'s schema check takes every shipped preset and refuses what the schema refuses', () => {
    const dir = path.join(SKY, 'presets');
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && n !== 'index.json')) assert.ok(schemaOk(readJson(path.join(dir, f)), SCHEMA), f);
    assert.ok(schemaOk(FULL_PRESET(), SCHEMA), 'the full preset');
    for (const bad of [{}, { floor: 0 }, { floor: 1.5 }, { floor: 60, clouds: { coverge: 1 } }, { floor: 60, edge: { railing: 'false' } }, { floor: 60, time: { lock: ['noon'] } },
      { floor: 60, dome: { areas: [{ shape: 'disk', show: 'projection' }] } }, { floor: 60, atmosphere: { gradient: { day: {} } } }, { floor: 60, fog: { densityCurve: [[0, 0.1], [25, 0.1]] } }]) {
      assert.equal(schemaOk(bad, SCHEMA), false, JSON.stringify(bad));
    }
  });

  test('validatePreset gives the schema\'s answer for every field, every misspelt name and every kind of wrong value', () => {
    const places = schemaPlaces();
    assert.ok(places.length >= 90, `${places.length} places found`);
    const POOL = [undefined, null, true, false, 'false', 'noon', 'Dome', '#123456', 0, 0.5, 1, -1, 25, 1e7, [], ['noon'], [1, 2], {}, { zenith: '#123456' }];
    let cases = 0;
    const check = (pr, what) => {
      cases++;
      const want = schemaOk(pr, SCHEMA), before = JSON.stringify(pr);
      let errs;
      assert.doesNotThrow(() => { errs = core.validatePreset(pr); }, `${what}: validatePreset throws`);
      if (want) assert.ok(errs.every((e) => BEYOND_SCHEMA.some((re) => re.test(e))), `${what}: the schema takes it, validatePreset says ${errs.join('; ')}`);
      else assert.ok(errs.length > 0, `${what}: the schema refuses it, validatePreset passes it`);
      assert.doesNotThrow(() => core.resolvePreset(pr), `${what}: resolvePreset throws`);
      assert.equal(JSON.stringify(pr), before, `${what}: resolving never changes the caller's preset`);
    };
    for (const { at, good, closed, object } of places) {
      const name = at.join('.') || '(preset)';
      if (object) {
        // a name the schema does not know: reported where the schema closes the object, fine where it does not (name: { ja })
        for (const k of ['colour', 'coverge', '$comment']) {
          const pr = FULL_PRESET(), box = at.reduce((x, key) => x[key], pr);
          box[k] = 1;
          check(pr, `${name}.${k}`);
          if (closed) assert.ok(core.validatePreset(pr).some((e) => e.includes(k + ': not a preset field')), `${name}.${k} is named in the error`);
        }
        continue;
      }
      for (const v of [...new Set([...good, ...POOL])]) check(setAt(FULL_PRESET(), at, v), `${name} = ${JSON.stringify(v)}`);
      for (const v of good) assert.ok(schemaOk(setAt(FULL_PRESET(), at, v), SCHEMA) || at.includes('areas') || at.includes('densityCurve'), `${name} = ${JSON.stringify(v)} is a value the schema takes`);
    }
    assert.ok(cases > 1500, `${cases} cases`);
  });

  test('malformed preset structures are reported, and resolving them takes the defaults', () => {
    const errs = (pr) => core.validatePreset(pr);
    const cases = [
      [{ time: { lock: ['noon'] } }, 'time.lock', (p) => p.time.lock === null && p.domeShowsReal],
      [{ weather: { type: null } }, 'weather.type', (p) => p.weather.type === 'clear'],
      [{ weather: { type: 'hail' } }, 'weather.type', (p) => p.weather.type === 'clear'],
      [{ edge: { railing: 'false' } }, 'edge.railing', (p) => p.edge.railing === true],
      [{ specials: { aurora: { nightOnly: 'false', intensity: 2 } } }, 'specials.aurora.nightOnly', (p) => p.specials.aurora.nightOnly === undefined && p.specials.aurora.intensity === 2],
      [{ clouds: { coverge: 0.8 } }, 'clouds.coverge', (p) => p.clouds.coverage === 0.35],
      [{ cloud: { coverage: 0.8 } }, 'cloud', (p) => p.clouds.coverage === 0.35],
      [{ name: { zh: 5 } }, 'name.zh', (p) => p.name.zh === core.PRESET_DEFAULTS.name.zh],
      [{ dome: { lightingFrom: 'Dome' } }, 'dome.lightingFrom', (p) => p.dome.lightingFrom === 'real'],
      [{ dome: { lightingFrom: 'Dome' }, clouds: { coverage: 0.9 } }, 'dome.lightingFrom', (p) => p.dome.lightingFrom === 'dome'],
      [{ dome: { lightingFrom: null } }, 'dome.lightingFrom', (p) => p.dome.lightingFrom === 'real'],
      [{ dome: { areas: [{ shape: 'disk', show: 'projection', radiusM: 50, innerM: 'x' }] } }, 'dome.areas[0].innerM', (p) => p.dome.areas.length === 1]
    ];
    for (const [part, field, resolved] of cases) {
      const pr = { floor: 60, ...part }, before = JSON.stringify(pr);
      assert.ok(errs(pr).some((e) => e.startsWith(field + ':')), `${JSON.stringify(part)} is reported at ${field}: ${errs(pr).join('; ')}`);
      assert.ok(resolved(core.resolvePreset(pr)), `${JSON.stringify(part)} resolves to the default`);
      assert.equal(JSON.stringify(pr), before, 'resolving never changes the caller\'s preset');
    }
    // what the schema leaves open stays open: other languages in name, true/false written as such
    assert.deepEqual(errs({ floor: 60, name: { zh: '第 60 層', ja: '第60層' }, edge: { railing: false }, specials: { aurora: { nightOnly: false } } }), []);
    assert.equal(core.resolvePreset({ floor: 60, edge: { railing: false } }).edge.railing, false);
    assert.equal(core.resolvePreset({ floor: 60, time: { lock: 'noon' } }).time.lock, 'noon');
  });

  test('every shipped preset validates', () => {
    const dir = path.join(SKY, 'presets');
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && n !== 'index.json')) {
      const res = core.validatePreset(readJson(path.join(dir, f)));
      const errors = Array.isArray(res) ? res : res.errors || [];
      assert.deepEqual(errors, [], f);
    }
  });
});

describe('Christmas sleigh', () => {
  const H = 3600e3, from = core.jstToMs(2026, 12, 24), to = core.jstToMs(2026, 12, 27);
  test('flies from 12-24 00:00 to 12-26 24:00 JST, every year', () => {
    for (const y of [2026, 2027, 2028, 2040]) {
      const a = core.jstToMs(y, 12, 24), b = core.jstToMs(y, 12, 27);
      assert.deepEqual([a - 1, a, b - 1, b].map(core.isSleighDay), [false, true, true, false], String(y));
    }
    assert.equal(core.isSleighDay(core.jstToMs(2026, 6, 25)), false);
    assert.equal(core.isSleighDay(NaN), false);
  });

  test('every flight is whole, 20 to 40 s long, a minute or more from the next, and low in the sky', async () => {
    const { SLEIGH_SLOT_MS, sleighSlot, sleighAt } = await import(pathToFileURL(path.join(SKY, 'sky-sleigh.js')).href);
    assert.equal(from % SLEIGH_SLOT_MS, 0);
    assert.equal(to % SLEIGH_SLOT_MS, 0);
    let end = -Infinity, n = 0;
    for (let s = from; s < to; s += SLEIGH_SLOT_MS, n++) {
      const f = sleighSlot(s), last = f.startMs + f.durMs;
      assert.ok(f.startMs >= s && last <= s + SLEIGH_SLOT_MS, 'inside its slot');
      assert.ok(f.durMs >= 20e3 && f.durMs <= 40e3);
      assert.ok(f.startMs - end >= 60e3, 'a minute apart');
      for (const t of [0.001, 0.25, 0.5, 0.75, 0.999]) {
        const p = sleighAt(f.startMs + t * f.durMs);
        assert.ok(p.el > 8 && p.el < 21 && p.fade >= 0 && p.fade <= 1, JSON.stringify(p));
      }
      assert.equal(sleighAt(f.startMs - 1), null);
      assert.equal(sleighAt(last + 1), null);
      end = last;
    }
    assert.equal(n, 72 * H / SLEIGH_SLOT_MS);
    for (let t = to; t < to + H; t += 1000) assert.equal(sleighAt(t), null);
  });
});

describe('seasonal extras in the renderer', () => {
  const at = (h, min, s = 0) => core.jstToMs(2027, 1, 1) + ((h * 60 + min) * 60 + s) * 1000, START = at(0, -5), END = at(0, 11);
  // sky-render.js without a browser: a three.js with nothing but what it makes while loading, and an extra that only counts
  const renderer = (async () => {
    const three = 'data:text/javascript,export class Vector2 {} export class Color {}';
    const src = fs.readFileSync(path.join(SKY, 'sky-render.js'), 'utf8').replace("from 'three'", `from '${three}'`)
      .replace(/import\('\.\/(sky-fireworks[^']*)'\)/g, "globalThis.__loadExtra('$1')").replace(/(from|import\() ?'\.\//g, `$1 '${pathToFileURL(SKY).href}/`);
    assert.ok(src.includes("__loadExtra('sky-fireworks.js')"));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sky-test-')), file = path.join(dir, 'sky-render.mjs');
    try { fs.writeFileSync(file, src); return await import(pathToFileURL(file).href); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  })();
  /** A page: a sky with nothing in it but the extra; { set(ms) frame at that time, calm, seen: what was asked for, made, drawn, dropped }. */
  async function page(now) {
    const { AincradSky } = await renderer, seen = { asked: 0, made: 0, drawn: 0, dropped: 0 }, files = [], sky = Object.create(AincradSky.prototype), scene = new Set();
    const p = {
      sky, seen, files, now, calm: false, wait: null, settle: () => new Promise((r) => setTimeout(r, 0)),
      async set(ms) { p.now = ms; p.frame(); await p.settle(); },
      frame() { sky._comfort.reduceFlicker = p.calm; globalThis.__loadExtra = load; if (sky._seasonal.fireworks.on) sky._updateSeasonal('fireworks'); seen.drawn += [...scene].filter((m) => m.visible).length; }
    };
    const load = async (file) => {
      files.push(file); if (file !== 'sky-fireworks.js') return {};
      seen.asked++; await p.wait;
      return { createFireworks: () => { seen.made++; const mesh = { visible: false }; return { mesh, update() { if (p.broken) throw new Error('broken'); mesh.visible = true; }, hide() { mesh.visible = false; }, dispose() { seen.dropped++; scene.delete(mesh); } }; } };
    };
    Object.assign(sky, { _seasonal: { fireworks: {} }, _comfort: {}, _frozenElapsed: null, lateGroup: { add: (m) => scene.add(m) }, renderer: {} });
    sky.setFireworks(true, () => p.now);
    return p;
  }

  test('are asked for, made and drawn only inside their window, to the second', async () => {
    let p = await page(START - 1000);
    await p.set(START - 1000); assert.deepEqual(p.seen, { asked: 0, made: 0, drawn: 0, dropped: 0 });
    await p.set(START); await p.set(START + 16); assert.deepEqual(p.seen, { asked: 1, made: 1, drawn: 1, dropped: 0 }, 'at the very start');
    await p.set(END - 1); await p.set(END); await p.set(END + 16); assert.deepEqual(p.seen, { asked: 1, made: 1, drawn: 2, dropped: 1 }, 'gone at the very end');
    // reduced motion switched off just as it ends, or just as the clock is set back before the start
    for (const [before, after] of [[END - 1000, END], [START, START - 1], [END - 1000, at(24, 0)]]) {
      p = await page(before); p.calm = true;
      await p.set(before); p.calm = false; await p.set(after); await p.set(after);
      assert.deepEqual(p.seen, { asked: 0, made: 0, drawn: 0, dropped: 0 });
    }
    // made in the last second, not drawn yet
    p = await page(END - 1000); await p.set(END - 1000); await p.set(END);
    assert.deepEqual(p.seen, { asked: 1, made: 1, drawn: 0, dropped: 1 });
    // a clock set back, the same page asleep until the show, and the next year
    p = await page(at(0, 1)); await p.set(at(0, 1)); await p.set(at(0, 1) + 16); await p.set(START - 1); assert.deepEqual(p.seen, { asked: 1, made: 1, drawn: 1, dropped: 1 });
    await p.set(at(0, 5)); await p.set(at(0, 5) + 16); await p.set(at(9, 0)); assert.deepEqual(p.seen, { asked: 2, made: 2, drawn: 2, dropped: 2 });
    await p.set(core.jstToMs(2028, 1, 1)); assert.equal(p.seen.made, 3);
  });

  test('ask for all their files at one moment, so none is asked for after the end because another came late', async () => {
    const p = await page(END - 200), used = [...fs.readFileSync(path.join(SKY, 'sky-fireworks.js'), 'utf8').matchAll(/^import .* from '\.\/([^']+)'/gm)].map((m) => m[1]).filter((f) => f !== 'sky-core.js');
    let go; p.wait = new Promise((r) => { go = r; });
    p.now = END - 200; p.frame();
    assert.deepEqual([...p.files].sort(), ['sky-fireworks.js', ...used].sort(), 'before the first one has come');
    p.now = END + 200; go(); await p.settle(); p.frame();
    assert.equal(p.files.length, used.length + 1); assert.equal(p.seen.made, 0);
    delete globalThis.__loadExtra;
  });

  test('that end, or fail, while they load leave nothing behind and the sky goes on', async () => {
    const warn = console.warn, warned = [];
    console.warn = (...a) => warned.push(a);
    try {
      let go, p = await page(END - 1000);
      p.wait = new Promise((r) => { go = r; });
      await p.set(END - 1000); p.now = END; go(); await p.settle();
      assert.deepEqual(p.seen, { asked: 1, made: 0, drawn: 0, dropped: 0 }, 'over before it came');
      // compiling: over meanwhile; the driver fails later on; the clock fails
      const compiling = async (ready) => {
        const q = await page(END - 1000), mat = {};
        q.sky._compiledFor = [null];
        q.sky.renderer = { extensions: { has: () => true }, getRenderTarget: () => null, setRenderTarget() {}, compile: () => new Set([mat]), properties: { get: () => ({ programs: new Map([[0, { isReady: () => ready(q) }]]) }) } };
        await q.set(END - 1000);
        await Promise.race([q.sky._seasonal.fireworks.loading, new Promise((_, no) => setTimeout(no, 2000, new Error('still waiting')).unref())]);
        return q;
      };
      let looks = 0;
      p = await compiling((q) => { q.now = END; return true; });
      assert.deepEqual(p.seen, { asked: 1, made: 1, drawn: 0, dropped: 1 }); assert.equal(warned.length, 0);
      p = await compiling(() => { if (looks++) throw new Error('lost'); return false; });
      assert.deepEqual([p.seen, p.sky._seasonal.fireworks.on, warned.length], [{ asked: 1, made: 1, drawn: 0, dropped: 1 }, false, 1]);
      p = await compiling((q) => { q.sky._seasonal.fireworks.now = () => { throw new Error('no clock'); }; return true; });
      assert.deepEqual([p.seen, p.sky._seasonal.fireworks.on, warned.length], [{ asked: 1, made: 1, drawn: 0, dropped: 1 }, false, 2]);
      p.frame();
      assert.equal(warned.length, 2, 'once');
      p = await page(START); await p.set(START); p.frame(); p.broken = true; p.frame(); p.frame();      // fails while it is shown
      assert.deepEqual([p.seen.dropped, p.sky._seasonal.fireworks.shown, warned.length], [1, null, 3], 'and nothing of it is kept');
    } finally { console.warn = warn; delete globalThis.__loadExtra; }
  });

  test('are compiled for where the sky is drawn by now, not for where it was drawn while the floor loaded', async () => {
    const own = { lut: true };                                       // stands for any render target of a floor's
    for (const [drawnTo, loading, want] of [
      [{ screen: false, target: true }, [null], [own]],              // its post-processing came later
      [{ screen: true, target: false }, [{}], [null]],
      [{ screen: true, target: true }, [null], [null, own]],
      [{ screen: false, target: false }, [null], [null]],            // not drawn yet: the loading's guess
      [{ screen: false, target: false }, [{}], [own]]
    ]) {
      const p = await page(START), before = {}, seen = []; let target = before;
      Object.assign(p.sky, { _compiledFor: loading, _drawnTo: drawnTo, lutReal: own });
      p.sky.renderer = { extensions: { has: () => true }, getRenderTarget: () => target, setRenderTarget(t) { target = t; }, compile() { seen.push(target); return new Set(); } };
      await p.set(START); await p.sky._seasonal.fireworks.loading;
      assert.deepEqual([seen.length, ...seen.map((t, i) => t === want[i])], [want.length, ...want.map(() => true)], JSON.stringify([drawnTo, loading]));
      assert.equal(target, before, 'and the target of the floor is back');
      assert.equal(p.seen.made, 1);
    }
    delete globalThis.__loadExtra;
  });
});

describe('New Year fireworks', () => {
  const fw = () => import(pathToFileURL(path.join(SKY, 'sky-fireworks.js')).href);
  // the table may change: words are tested on a night of the test's own, without any one of its greetings and without words, on another night, and on all there are in the table
  const night = { id: 'new-year', day: () => [1, 1], words: (y) => [['HAPPY', 'NEW', 'YEAR', String(y)], [...'新年快樂']] }, bare = { ...night, words: undefined };
  const other = { id: 'other', day: (y) => ({ 2027: [3, 3] })[y] ?? null, words: () => [[...'快樂新年'], ['樂']] };
  const once = [2026, 2060, 2970].map((only) => ({ id: `in ${only} only`, day: (y) => (y === only ? [12, 29] : null), words: () => [['HAPPY']] })), never = { id: 'never', day: () => null, words: (y) => [[y.toString()]] };
  // the years a night has a date in: of the 33 to come, or, if it has none in them, of a thousand; its words are asked for in those only
  const datesOf = (s, from = 1970, n = 1000) => Array.from({ length: n }, (_, k) => from + k).filter((y) => s.day(y)), yearsOf = (s) => { const soon = datesOf(s, 2027, 33); return soon.length ? soon : datesOf(s); };
  const less = (s) => yearsOf(s).slice(0, 1).flatMap((y) => s.words?.(y) ?? []).map((_, k) => ({ ...s, words: (y) => s.words(y).filter((_g, i) => i !== k) }));
  const same = (s) => JSON.stringify([s.id, ...yearsOf(s).slice(0, 3).map((y) => [y, s.day(y), s.words?.(y) ?? []])]);
  const nights = [...new Map([night, ...less(night), bare, other, ...once, never, ...[...once, never].flatMap(less), ...core.FIREWORK_SHOWS, ...core.FIREWORK_SHOWS.flatMap(less)].map((s) => [same(s), s])).values()];      // each only once
  test('are loaded from 12-31 23:55 to 01-01 00:11 JST, every year', () => {
    for (const y of [2027, 2028, 2041]) {
      const a = core.jstToMs(y, 1, 1) - 300e3, b = core.jstToMs(y, 1, 1, 0, 11);
      assert.deepEqual([a - 1, a, b - 1, b].map(core.isFireworksTime), [false, true, true, false], String(y));
    }
    assert.equal(core.isFireworksTime(core.jstToMs(2027, 1, 2)), false);
    assert.equal(core.isFireworksTime(core.jstToMs(2027, 6, 1)), false);
    assert.equal(core.isFireworksTime(NaN), false);
  });

  test('there are at least 500 kinds, each its own shape or clearly its own colours', async () => {
    const { SHAPES, PALETTES, KINDS, starTable } = await fw();
    assert.equal(KINDS, SHAPES.length * PALETTES.length);
    assert.ok(KINDS >= 500, `${KINDS}`);
    assert.equal(new Set(SHAPES.map((s) => s.id)).size, SHAPES.length);
    // colours: any two sets differ clearly (CIELAB) in the first colour or in the second, also when one of them is turned round
    const lab = (c) => {
      const m = Math.max(...c), [r, g, b] = c.map((x) => x / m), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map(f);
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const far = (p, q) => Math.hypot(...lab(p).map((v, k) => v - lab(q)[k]));
    const plain = PALETTES.filter((p) => p[0] !== 'rainbow');       // the rainbow gives every star its own colour
    assert.equal(plain.length, PALETTES.length - 1);
    for (const [k, p] of plain.entries()) for (const q of plain.slice(k + 1)) {
      assert.ok(Math.max(far(p[1], q[1]), far(p[2], q[2])) >= 25, `${p[0]} / ${q[0]}`);
      assert.ok(Math.max(far(p[1], q[2]), far(p[2], q[1])) >= 25, `${p[0]} / ${q[0]}, turned round`);
    }
    // shapes: the tables are sound, and no two shapes have the same stars and the same flight
    const n = 60, t = starTable(n), row = n * 12, seen = new Set();
    assert.ok(t.every(Number.isFinite));
    SHAPES.forEach((s, k) => {
      const stars = t.subarray(k * row, (k + 1) * row), used = [];
      for (let i = 0; i < n; i++) if (stars[i * 12 + 8] > 0) used.push([...stars.subarray(i * 12, i * 12 + 8)]);
      assert.ok(used.length >= 16, `${s.id}: ${used.length} stars`);
      assert.ok(used.every((v) => Math.hypot(v[0], v[1], v[2]) + Math.hypot(v[4], v[5], v[6]) < 1.3), `${s.id} stays in its circle`);
      assert.ok(s.tails.length && s.ends.length && s.opens[0] === 0 && s.life[1] < 6, s.id);
      seen.add(JSON.stringify([used.map((v) => v.map((x) => +x.toFixed(2))), s.drag, s.fall, s.trail, s.wander, s.blink]));
      // when it flashes, from the stars themselves: every moment from which many of them are suddenly brighter
      const later = new Map();
      for (let i = 0; i < n; i++) if (stars[i * 12 + 8] > 0 && stars[i * 12 + 7] > 0 && stars[i * 12 + 10] < 1) { const at = +stars[i * 12 + 7].toFixed(3); later.set(at, (later.get(at) || 0) + 1); }
      assert.deepEqual(s.opens, [0, ...[...later].filter(([, many]) => many >= used.length / 10).map(([at]) => at).sort((a, b) => a - b)], `${s.id}: every flash is in the list the show is planned by`);
    });
    assert.equal(seen.size, SHAPES.length);
  });

  test('the show starts at midnight, brings every kind, ends inside its window, and never flashes more than three times a second', async () => {
    const { SHAPES, PALETTES, KINDS, SITES, SIDES, SLOTS, SHOW_S, wordsOf, showOf } = await fw();
    const kind = (s) => s.shape * PALETTES.length + s.palette, orders = new Set();
    for (const [y, tonight] of [...[2027, 2028, 2029, 2030, 2041].map((y) => [y, night]), ...nights.slice(1).flatMap((n) => yearsOf(n).filter((_, k) => [0, 2, 8].includes(k)).map((y) => [y, n]))]) {
      const show = showOf(y, tonight), words = wordsOf(y, tonight), ends = new Array(SLOTS).fill(-Infinity), b = [...show].sort((p, q) => p.burst - q.burst);
      assert.deepEqual(showOf(y, tonight), show, 'the same on every floor');
      if (tonight === night) orders.add(b.map(kind).join());
      assert.equal(new Set(show.map(kind)).size, KINDS, 'every kind in one night');
      assert.equal(show.filter((s) => s.burst === 0).length, words.length ? 0 : SITES, 'at midnight on every side');
      if (words.length) assert.equal(show.filter((s) => Math.abs(s.burst - words[words[0].of.length - 1].burst - 0.7) < 1e-6).length, SITES - SIDES, 'words first, then a shell between them on every side');
      const last = show.filter((s) => s.burst === SHOW_S - 3);
      assert.equal(last.length, SITES, 'and at the end');
      assert.ok(show.every((s) => last.includes(s) || s.radius < last[0].radius), 'where they are the largest');
      assert.ok(show.every((s) => s.burst >= 0 && s.burst <= SHOW_S && s.burst + s.life < 660));
      assert.ok(show.every((s) => s.el - s.radius > 5 && s.el < 48), 'clear of the horizon');
      for (const s of show) {                    // one shell at a time in each slot of the geometry
        assert.ok(s.slot >= 0 && s.slot < SLOTS && s.burst - s.lift >= ends[s.slot]);
        ends[s.slot] = s.burst + s.life;
      }
      const seen = new Map();
      let large = 0;
      for (const s of b) {
        assert.ok(s.burst - (seen.get(kind(s)) ?? -Infinity) > 60, 'the same kind not twice within a minute');
        seen.set(kind(s), s.burst);
        if (SHAPES[s.shape].big) {                          // beside words there is room for smaller ones only
          assert.ok(s.burst - large < (words.some((w) => large < w.burst + w.life && s.burst > w.burst) ? 14 : 8), `${y}: a large one every few seconds, ${large} to ${s.burst}`);
          large = s.burst;
        }
      }
      // flashes (a shell that opens twice counts twice, a character that opens on all sides in the same instant once) within the second after this one, up to 90 degrees to one side
      const f = [...words.flatMap((w) => Array.from({ length: SIDES }, (_, k) => ({ t: w.burst, az: k * 360 / SIDES, w }))), ...show.flatMap((s) => SHAPES[s.shape].opens.map((o) => ({ t: s.burst + o, az: s.az })))].sort((p, q) => p.t - q.t);
      for (let i = 0; i < f.length; i++) {
        const near = f.slice(i, i + 40).filter((s) => s.t < f[i].t + 1);
        for (const s of near) assert.ok(new Set(near.filter((o) => (((o.az - s.az) % 360) + 360) % 360 <= 90).map((o) => o.w || o)).size <= 3, `${y} at ${f[i].t.toFixed(1)} s`);
      }
    }
    assert.equal(orders.size, 5, 'another order every year');
  });

  test('one shell in ten is a drawing, never two in a row, and the last wave is full round ones', async () => {
    const { SHAPES, SHOW_S, showOf } = await fw(), drawn = (s) => !!SHAPES[s.shape].face, id = (s) => SHAPES[s.shape].id;
    assert.deepEqual(SHAPES.filter((s) => s.face).map((s) => s.id), ['heart', 'smile', 'star', 'butterfly', 'blossom', 'snowflake']);
    for (let y = 2027; y < 2047; y++) {
      const show = showOf(y, night), share = show.filter(drawn).length / show.length;
      assert.ok(share > 0.08 && share < 0.12, `${y}: ${(share * 100).toFixed(1)} %`);
      for (const [by, least] of [['launch', 1], ['burst', 7]]) {      // others between two drawings, as they rise and as they open
        const l = by === 'burst' ? [...show].sort((p, q) => p.burst - q.burst) : show, at = l.flatMap((s, i) => (drawn(s) ? [i] : []));
        assert.ok(at.slice(1).every((i, k) => i - at[k] - 1 >= least), `${y}, by ${by}`);
      }
      const last = show.filter((s) => s.burst >= SHOW_S - 15);
      assert.ok(last.length >= 24 && last.every((s) => ['peony', 'chrysanthemum', 'willow', 'crown'].includes(id(s)) && s.radius >= 16), `${y}: the last wave`);
      assert.ok(new Set(last.map(id)).size === 4);
    }
  });

  test('drawings and rings come out a little untidy, each in its own way, and never edge-on', async () => {
    const { SHAPES, KINDS, PALETTES, showOf, starTable } = await fw(), show = showOf(2027, night), D = 180 / Math.PI;
    const loose = SHAPES.filter((s) => s.loose).map((s) => s.id);
    assert.deepEqual(loose, ['saturn', 'ring', 'two rings', 'heart', 'smile', 'star', 'butterfly', 'blossom', 'snowflake']);
    assert.ok(SHAPES.every((s) => s.loose >= 0 && s.loose <= 1));
    const t = starTable(60);                     // the shader reads it as a negative scatter
    SHAPES.forEach((s, k) => { const v = t[k * 60 * 12 + 11]; assert.ok(s.loose ? Math.abs(v + s.loose) < 1e-6 : v > 0, s.id); });
    const poses = new Set(), drawings = show.filter((s) => SHAPES[s.shape].face);
    for (const s of drawings) {
      assert.ok(s.tilt * D >= 10 && s.tilt * D <= 32, 'tipped over, but nowhere near edge-on');
      assert.ok(Math.abs(s.roll) * D < 18, 'upright enough to be read');
      poses.add([s.tilt, s.axis, s.roll, s.lift].map((v) => v.toFixed(4)).join());
    }
    assert.equal(poses.size, drawings.length, 'no two alike');
    assert.equal(KINDS, SHAPES.length * PALETTES.length, 'and none of it counts as a kind');
  });

  test('greetings come at midnight and before the last wave, a shell for each character, with nothing in front of them', async () => {
    const { SIDES, SLOTS, LINE, SHOW_S, wordsOf, showOf } = await fw(), D = Math.PI / 180, around = (a) => Math.abs(((a % 90) + 135) % 90 - 45);
    for (const s of core.FIREWORK_SHOWS) for (const y of datesOf(s)) wordsOf(y, s, (g) => assert.fail(`"${s.id}" ${y}: "${g.join(' ')}" cannot be written: ${g.length > LINE ? `${g.length} shells, at the most ${LINE}` : 'a character has no picture, or no slot is free'}`));
    for (const tonight of nights) for (const y of yearsOf(tonight).filter((_, k) => [0, 1, 14].includes(k))) {
      const words = wordsOf(y, tonight), show = showOf(y, tonight), greetings = tonight.words?.(y) ?? [];
      assert.deepEqual(words.map((w) => w.text), [...greetings, ...greetings].flat(), 'all of it, twice');
      if (!words.length) continue;
      assert.equal(words[0].burst, 0, 'at midnight itself');
      const over = Math.max(...words.map((w) => w.burst + w.life));
      assert.ok(over <= SHOW_S - 15 && over > SHOW_S - 17, 'over just before the last wave');
      const ends = new Map();
      words.forEach((w, k) => {
        const before = words[k - 1], last = w.i === w.of.length - 1;
        if (w.i) assert.ok(w.burst - before.burst > 1 / 3 && w.burst - before.burst < 0.4, 'a quick string');
        if (w.i) assert.ok(w.burst + w.life - before.burst - before.life > 0.2 && Math.abs(w.life - before.life) > 0.1 && w.life >= 3.5 && w.life <= 4, 'each burns out by itself, the first one up first');
        else if (k) assert.ok(before.burst + before.life <= w.burst, 'the next greeting when this one is over');
        const first = words[k - w.i], together = first.burst + first.life - 1.3 - w.burst - 0.4;      // from the last one up until the first dots go out
        if (last) assert.ok(w.of.length > 4 || (together >= 0.8 && w.burst + w.life - first.burst < 5.1), `all of them together for ${together} s, over after five`);
        for (let side = 0; side < SIDES; side++) {               // one shell at a time in each slot of the geometry
          assert.ok(w.slot + side < SLOTS && w.burst - w.lift >= (ends.get(w.slot + side) ?? -Infinity));
          ends.set(w.slot + side, w.burst + w.life);
        }
        for (const s of show) if (s.burst <= w.burst + w.life && s.burst + s.life >= w.burst + 0.4) assert.ok(s.radius > 0 && around(s.az) - s.radius / Math.cos(s.el * D) > w.reach - 3, `${y}: ${s.az} at ${s.burst} s`);
      });
      for (const from of words.filter((w) => !w.i)) assert.ok(show.filter((s) => s.burst >= from.burst - 1 && s.burst < from.burst + from.life).length >= (tonight === night ? SIDES : 1), 'and fireworks beside them');      // a long greeting leaves room for fewer
    }
    for (const s of core.FIREWORK_SHOWS) for (const y of datesOf(s)) for (const g of s.words?.(y) ?? []) for (const n of g.filter((x) => /^\d+$/.test(x))) assert.equal(n, String(y), 'the year that begins');
  });

  test('words stand in one way for everybody, and an upright phone shows them whole', async () => {
    const { layoutOf, wordTable } = await fw(), { dotsOf, GLYPHS } = await import(pathToFileURL(path.join(SKY, 'sky-fireworks-words.js')).href);
    assert.equal(layoutOf.length, 1, 'nothing about the window or the device goes in');
    const phone = 9 / 19.5 * Math.tan(24 * Math.PI / 180) / 0.0148;                       // how far it sees to either side, in dots, on a floor with a narrow view (48 degrees)
    for (const parts of [[...'新年快樂'], ['HAPPY', 'NEW', 'YEAR', '2027'], ['HAPPY', 'NEW', 'YEAR', '2088']]) {
      const l = layoutOf(parts), latin = parts.length === 4 && parts[0] === 'HAPPY';
      assert.ok(l.half < 0.98 * phone && l.half > 0.9 * phone, `${parts}: ${l.half} of ${phone}`);
      const rows = [...new Set(l.at.map((p) => p[1]))];
      assert.equal(rows.length, latin ? 4 : 2);
      assert.deepEqual(rows, [...rows].sort((a, b) => b - a), 'read from the top');
      if (!latin) assert.ok(l.at[0][0] < l.at[1][0] && l.at[0][1] === l.at[1][1] && l.at[2][0] < l.at[3][0], 'two and two, from the left');
    }
    // the pictures are flat and hardly scattered; every character has one, and no two of them the same
    for (const [c, g] of Object.entries(GLYPHS)) assert.ok(g.every((r) => /^[#.]+$/.test(r) && r.length === g[0].length) && g.some((r) => r.includes('#')), c);
    assert.equal(new Set(Object.values(GLYPHS).map((g) => g.join('/'))).size, Object.keys(GLYPHS).length - 1, 'O and 0 look alike');
    const { data, n, rows } = wordTable(['HAPPY', '樂', '樂', '快']);
    assert.deepEqual([...rows], [['HAPPY', 0], ['樂', 1], ['快', 2]]);
    for (let i = 0; i < n * 3; i++) { const d = data.subarray(i * 12, i * 12 + 12); assert.ok(d[8] === 0 || (d[2] === 0 && d[7] === 0 && d[11] > 0 && d[11] < 0.03)); }
    // no two dots alike, sparks from the edges; a phone (no room for more) draws as many as the picture has, and hardly thins it
    for (const more of [0, 26]) for (const text of ['HAPPY', '樂', '新', '快']) {
      const t = wordTable([text], more), stars = Array.from({ length: t.n }, (_, i) => t.data.subarray(i * 12, i * 12 + 12)).filter((d) => d[8] > 0), sparks = stars.filter((d) => d[10] === 2), dots = stars.filter((d) => d[10] === 1), whole = dotsOf([text]).dots;
      assert.equal(stars.length, whole.length + more, text);
      assert.ok(sparks.length === more || (sparks.length >= 1 && sparks.length <= 4), `${text}: ${sparks.length} sparks`);
      assert.ok(new Set(dots.map((d) => d[8])).size > 0.95 * dots.length && new Set(dots.map((d) => d[9])).size > 0.95 * dots.length);
      const here = ([x, y]) => dots.some((d) => Math.hypot(d[0] * 20 - x, d[1] * 20 - y) < 0.01), gaps = whole.filter((d) => !here(d));
      assert.ok(gaps.length === whole.length - dots.length && gaps.every((d) => whole.every((e) => e === d || Math.hypot(e[0] - d[0], e[1] - d[1]) > 1.9 || here(e))), 'no gap wider than one dot');
      const has = (x, y) => whole.some((e) => e[0] === x && e[1] === y), line = ([x, y], a, b) => [-2, -1, 1, 2].every((k) => has(x + k * a, y + k * b));
      assert.ok(gaps.every((d) => line(d, 1, 0) || line(d, 0, 1)), 'and only in a long level or upright stroke');
    }
    assert.equal(dotsOf(['A B']).dots.length, dotsOf(['AB']).dots.length);
    assert.throws(() => dotsOf(['龍']), /no picture of "龍"/);
  });

  test('another night needs only a date and words', async () => {
    const { showOf, KINDS } = await fw(), two = [night, other], at = core.jstToMs(2027, 3, 3);
    assert.deepEqual(core.fireworksNear(at + 5000, two), { show: other, year: 2027, at });
    assert.equal(core.fireworksNear(core.jstToMs(2026, 12, 31, 23, 59), two).year, 2027);
    assert.equal(core.fireworksNear(at, [{ day: () => null }]), null);
    assert.equal(core.fireworksNear(NaN), null);
    const kinds = (l) => l.map((s) => `${s.shape}/${s.palette}`), a = kinds(showOf(2027, other));
    assert.ok(new Set(a).size === KINDS && a.join() !== kinds(showOf(2027, night)).join(), 'a show of its own');
  });

  /** Fireworks without a browser: { page(quality, options, camera) makes some, by default for the test's own night, drawn(them) is all the shader gets }. */
  async function stage() {
    const m = await fw(), { createFireworks } = m, v = (value) => ({ value });
    class Attribute { constructor(array, size) { this.array = array; this.size = size; } }
    class Geometry { attributes = {}; setAttribute(n, a) { this.attributes[n] = a; } setIndex(i) { this.index = i; } dispose() {} }
    class Texture { constructor(data) { this.image = { data }; } dispose() {} }
    class Material { constructor(o) { Object.assign(this, o); } dispose() {} }
    class Mesh { constructor(geometry, material) { Object.assign(this, { geometry, material }); } add(m) { this.child = m; } removeFromParent() {} }
    const THREE = { InstancedBufferGeometry: Geometry, BufferAttribute: Attribute, InstancedBufferAttribute: Attribute, DataTexture: Texture, ShaderMaterial: Material, Mesh };
    const screen = (aspect, fov) => ({ projectionMatrix: { elements: [1 / (aspect * Math.tan(fov * Math.PI / 360))] } });
    const page = (qualityName, options, camera = screen(16 / 9, 60)) => {
      const sky = {
        qualityName, preset: { floor: 1, hasProjection: true }, camera, meteorUniforms: { uViewport: v(null) }, _w: (d) => d,
        uniforms: { uPxScale: v(1), uCloudSigma: v(0), uFFogK: v(0), uFFogAbove: v(0) }
      };
      return Object.assign(createFireworks(THREE, sky, { nights: [night], ...options }), { sky });
    };
    const drawn = (f, mesh = f.mesh) => {        // all the shader is given; in a slot with no brightness it draws nothing, whatever is left there
      const { attributes: a, instanceCount } = mesh.geometry, u = mesh.material.uniforms, w = u.uShell.value;
      return { visible: mesh.visible, instanceCount, shells: [...w].map((x, i) => (w[i - i % 32 + 11] > 0 ? x : 0)), stars: [...u.uStars.value.image.data], star: [...a.aStar.array], rnd: [...a.aRnd.array] };
    };
    const lit = (mesh) => { const w = mesh.material.uniforms.uShell.value, l = []; if (mesh.visible) for (let i = 0; i < w.length; i += 32) if (w[i + 11] > 0) l.push({ row: Math.floor(w[i + 8]), age: w[i + 3] }); return l; };      // the shells that are up or on their way
    return { ...m, page, drawn, lit, screen };
  }

  test('everybody sees the same at the same moment, however long the page has been open', async () => {
    const { page, drawn, screen, SHAPES, SIDES, wordsOf } = await stage(), midnight = core.jstToMs(2027, 1, 1), wordsNow = wordsOf(2027, night);
    const early = page('high'), sky = page('high'), phone = page('mobile');
    for (const m of [early.mesh, early.mesh.child]) assert.ok(m.geometry.attributes.position, 'compiled before its first update: already with the positions it is drawn with');
    for (let t = -5; t <= 120; t += 0.25) early.update(midnight + t * 1000);
    let crowded = 0;
    for (const t of [1.5, 120.37, 300.2, 581, 598.4]) {
      for (const f of [early, sky, phone]) f.update(midnight + t * 1000);
      const a = drawn(early), b = drawn(phone);
      assert.deepEqual(drawn(sky), a, `${t} s`);
      assert.deepEqual(b.shells, a.shells, 'a phone has fewer stars, the same shells in the same places');
      assert.ok(a.shells.every(Number.isFinite) && a.instanceCount > 0 && b.instanceCount < a.instanceCount);
      crowded = Math.max(crowded, a.shells.filter((x, i) => i % 32 === 11 && x > 0).length);
      const words = drawn(early, early.mesh.child);
      assert.deepEqual(drawn(sky, sky.mesh.child), words, `${t} s, words`);
      assert.deepEqual(drawn(phone, phone.mesh.child).shells, words.shells, 'the words are in the same places on a phone');
      assert.equal(words.shells.filter((x, i) => i % 32 === 11 && x > 0).length, SIDES * wordsNow.filter((w) => t >= w.burst - w.lift && t <= w.burst + w.life).length, `${t} s`);
    }
    assert.ok(crowded >= 5);
    // a wide screen, a phone upright, on its side and turned in the middle of a greeting, a narrow window: the same picture on each, on every quality level
    const TIERS = ['high', 'medium', 'low', 'mobile', 'minimal'], turned = screen(9 / 19.5, 76);
    const views = [...TIERS.map((q) => page(q)), ...[[9 / 19.5, 60], [19.5 / 9, 60], [9 / 21, 40], [32 / 9, 75]].map((s) => page('mobile', undefined, screen(...s))), page('high', undefined, turned)];
    for (const t of [0.9, 2, 3.3, 4.4, 6.2, 7.3, 8.8, 9.9, 120.37, 577]) {
      if (t > 3) turned.projectionMatrix = screen(19.5 / 9, 60).projectionMatrix;
      for (const f of views) f.update(midnight + t * 1000);
      for (const f of views.slice(1)) for (const m of [(x) => x.mesh, (x) => x.mesh.child]) assert.deepEqual(drawn(f, m(f)).shells, drawn(views[0], m(views[0])).shells, `${t} s`);
    }
    // fewer stars make the same drawing: dot for dot where a phone has it, just as large and as bright, and gone at the same moment
    const parts = (f, mesh, rows) => { const d = drawn(f, mesh), n = d.stars.length / 12 / rows; return { ...d, n, per: d.star.findIndex((x, i) => i % 2 === 1 && x === 1) >> 1 }; };
    const rows = new Set(wordsNow.map((w) => w.text)).size, whole = parts(views[0], views[0].mesh.child, rows), few = parts(views[3], views[3].mesh.child, rows);
    const extra = whole.per - whole.n; let same = 0, sparks = 0;
    assert.ok(extra === 1 && few.per - few.n === extra && few.n < whole.n);
    for (let row = 0; row < rows; row++) for (let k = 0; k < few.n; k++) {
      const a = few.stars.slice((row * few.n + k) * 12, (row * few.n + k + 1) * 12), b = whole.stars.slice((row * whole.n + k) * 12, (row * whole.n + k + 1) * 12);
      if (a[10] === 1) { assert.deepEqual(a, b); same++; } else if (a[8] > 0) sparks++;
    }
    assert.ok(same > 20 * sparks);
    for (const slot of [0, 5]) for (let k = 0; k < few.per; k++) assert.deepEqual(few.rnd.slice((slot * few.per + k) * 4, (slot * few.per + k + 1) * 4), whole.rnd.slice((slot * whole.per + k) * 4, (slot * whole.per + k + 1) * 4));
    for (const id of ['dahlia', 'palm', 'spider', 'crossette', 'thousand', 'spinners']) {      // as many arms or small bursts on every level
      const S = SHAPES.find((x) => x.id === id), arms = views.slice(0, TIERS.length).map((f) => { const n = drawn(f).stars.length / 12 / SHAPES.length; return new Set(Array.from({ length: n }, (_, i) => S.make(i, n, () => 0.5)).filter((x) => x.size !== 0).map((x) => x.at.map((c) => c.toFixed(4)).join())).size; });
      assert.equal(new Set(arms).size, 1, `${id}: ${arms}`);
    }
  });

  test('every night in the table runs from end to end, whatever words it has', async () => {
    const { page, lit, SIDES, SHOW_S, wordsOf } = await stage();
    for (const tonight of nights) {
      const y = yearsOf(tonight)[0];
      if (!y) { assert.equal(core.fireworksNear(core.jstToMs(2027, 1, 1), [tonight]), null, `"${tonight.id}" never comes`); continue; }
      const at = core.jstToMs(y, ...tonight.day(y)), words = wordsOf(y, tonight), sky = page('mobile', { nights: [tonight] });
      let most = 0, wrote = 0;
      for (let t = -5; t < SHOW_S + 8; t += 0.5) {
        sky.update(at + t * 1000);
        if (!sky.mesh.visible) continue;
        const now = SIDES * words.filter((w) => t >= w.burst - w.lift && t <= w.burst + w.life).length;
        assert.equal(lit(sky.mesh.child).length, now, `"${tonight.id}" at ${t} s`);
        wrote += now; most = Math.max(most, lit(sky.mesh).length);
      }
      assert.ok(most >= 8 && wrote > 0 === words.length > 0, `"${tonight.id}": fireworks, and words only where there are some`);
      sky.dispose();
    }
  });

  // A character needs all its dots to be read, on a phone too: with words more dots glow at the fullest moment than without.
  // How many more is settled here for the two greetings above, level by level; others, longer or more of them, have to be
  // counted anew. A shell counts with all its dots until it is over, and more can glow only from the moment one goes up or
  // opens: so all those moments are looked at, none in between. The years are the next two and those that are the worst of
  // 2027 to 2059, which have 17, 26, 34, 43 and 77 % more.
  test('with these two greetings the fullest moment has only so many more dots than without, on every quality level', async () => {
    const { page, lit, wordsOf, showOf } = await stage();
    const fullest = (quality, y, n, plan = showOf) => {
      const f = page(quality, { nights: [n], plan }), at = core.jstToMs(y, 1, 1), layers = [[f.mesh, 2], [f.mesh.child, 1]]; let top = 0, dots;
      for (const t of [...plan(y, n), ...wordsOf(y, n)].flatMap((s) => [s.burst - s.lift, s.burst]).filter((t) => t > -3)) {
        f.update(at + t * 1000 + 0.01);
        dots ??= layers.map(([m, extra]) => { const d = m.material.uniforms.uStars.value.image.data, n = (m.geometry.attributes.aStar.array.findIndex((x, i) => i % 2 === 1 && x === 1) >> 1) - extra; return Array.from({ length: d.length / 12 / n }, (_, row) => { let c = 0; for (let i = 0; i < n; i++) if (d[(row * n + i) * 12 + 8] > 0) c++; return c; }); });
        top = Math.max(top, layers.reduce((sum, [m], k) => sum + (f.mesh.visible ? lit(m) : []).reduce((c, x) => c + (x.age < 0 ? 1 : dots[k][x.row]), 0), 0));
      }
      return top;
    };
    for (const [quality, more] of [['high', 0.2], ['medium', 0.3], ['low', 0.35], ['mobile', 0.45], ['minimal', 0.8]]) for (const y of [2027, 2028, 2030, 2046, 2052]) {
      const all = fullest(quality, y, night), without = fullest(quality, y, bare);
      assert.ok(all <= without * (1 + more), `${quality} ${y}: ${all} dots with words, ${without} without`);
    }
    // and the last minute is looked at like the rest: one shell early on and four of the same ten seconds before the end
    const one = showOf(2027, night).at(-1), early = { ...one, burst: 10, slot: 0 }, late = [0, 1, 2, 3].map((slot) => ({ ...one, burst: 590, slot }));
    const dots = fullest('high', 2027, bare, () => [early]);
    assert.ok(dots > 1); assert.equal(fullest('high', 2027, bare, () => [early, ...late]), 4 * dots, 'the last minute is the fullest');
  });

  test('a greeting that cannot be written is left out, named once, and all the rest goes on', async () => {
    const { page, lit, LINE, SHOW_S, wordsOf, showOf, KINDS } = await stage(), at = core.jstToMs(2027, 3, 3), warn = console.warn;
    const long = 'WISH YOU A VERY HAPPY NEW YEAR'.split(' '), good = ['HAPPY', 'YEAR'];
    assert.equal(LINE, 6); assert.ok(long.length > LINE);
    for (const bad of [long, [...'龍年']]) for (const greetings of [[bad], [bad, good], [good, bad]]) {
      const tonight = { id: 'other', day: () => [3, 3], words: () => greetings }, lost = [], kept = greetings.filter((g) => g !== bad), said = [];
      assert.deepEqual(wordsOf(2027, tonight, (g) => lost.push(g)).map((w) => w.text), [...kept, ...kept].flat());
      assert.deepEqual(lost, [bad]);
      assert.equal(new Set(showOf(2027, tonight).map((x) => `${x.shape}/${x.palette}`)).size, KINDS);
      console.warn = (...a) => said.push(a.join(' '));
      try {
        const sky = page('high', { nights: [tonight] }); let shown = 0;
        for (let t = 0; t < SHOW_S; t++) { sky.update(at + t * 1000); shown += lit(sky.mesh).length > 0; }
        assert.ok(shown > 590, `fireworks in ${shown} of 600 looks`);
      } finally { console.warn = warn; }
      assert.ok(said.length === 1 && said[0].includes('"other" 2027') && said[0].includes(bad.join(' ')), said.join());
    }
    const both = page('mobile', { nights: [{ id: 'other', day: () => [3, 3], words: () => [long, ['龍'], good] }] }), told = [];
    console.warn = (...a) => told.push(a.join(' '));
    try { for (const q of ['mobile', 'low', 'mobile']) { both.sky.qualityName = q; both.update(at + 1000); } } finally { console.warn = warn; }
    assert.deepEqual(told.map((x) => x.split('"')[3]), ['龍', long.join(' ')], 'each once, on another quality level too');
    const six = { id: 'other', day: () => [3, 3], words: () => [long.slice(0, LINE), long.slice(0, LINE)] };
    assert.equal(wordsOf(2027, six, () => assert.fail('six fit')).length, 4 * LINE, 'as many as fit, one greeting after the other');
  });
});

describe('documentation', () => {
  test('API.md lists every public name of sky-core.js and sky-render.js', () => {
    const api = fs.readFileSync(path.join(SKY, 'API.md'), 'utf8');
    const names = new Set();
    for (const f of ['sky-core.js', 'sky-render.js']) {
      const src = fs.readFileSync(path.join(SKY, f), 'utf8');
      for (const m of src.matchAll(/^export (?:async )?(?:function|const|class|let) ([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
      // public methods and getters of the exported classes (two-space indent, no leading underscore)
      for (const m of src.matchAll(/^  (?:get |set |async )?([a-zA-Z][\w$]*)\s*\([^)]*\)\s*\{/gm)) {
        if (!['constructor', 'if', 'for', 'while', 'switch'].includes(m[1])) names.add(m[1]);
      }
      for (const m of src.matchAll(/^  get ([a-zA-Z][\w$]*)\(\)/gm)) names.add(m[1]);
    }
    const missing = [...names].filter((n) => !new RegExp('`' + n.replace(/\$/g, '\\$') + '(?![\\w$])').test(api));
    assert.deepEqual(missing, [], 'add these to docs/shared/sky/API.md');
  });
});
