import test from 'node:test';
import assert from 'node:assert/strict';
import { keptAt, easeStrength, createSeeThrough, markThin, DEFAULTS } from '../see-through.js';

const cam = { x: 0, y: 1, z: 0 }, hero = { x: 0, y: 1, z: -6 };

test('point on the sight line is removed, far to the side stays', () => {
  assert.equal(keptAt(cam, hero, { x: 0, y: 1, z: -3 }), 0);
  assert.equal(keptAt(cam, hero, { x: 3, y: 1, z: -3 }), 1);
});

test('things behind the hero or behind the camera stay', () => {
  assert.equal(keptAt(cam, hero, { x: 0, y: 1, z: -8 }), 1);
  assert.equal(keptAt(cam, hero, { x: 0.2, y: 1, z: 4 }), 1);
});

test('anything right in front of the camera is gone', () => {
  assert.equal(keptAt(cam, hero, { x: 0.8, y: 1, z: 0.2 }), 0);
});

test('tube widens toward the hero', () => {
  const near = keptAt(cam, hero, { x: 0.45, y: 1, z: -2 }), far = keptAt(cam, hero, { x: 0.45, y: 1, z: -5 });
  assert.ok(far < near);
});

test('strength scales the effect', () => {
  assert.equal(keptAt(cam, hero, { x: 0, y: 1, z: -3 }, DEFAULTS, 0), 1);
  assert.equal(keptAt(cam, hero, { x: 0, y: 1, z: -3 }, DEFAULTS, 0.5), 0.5);
});

test('strength eases in and out with dt', () => {
  let s = 0;
  s = easeStrength(s, true, 0.075); assert.ok(Math.abs(s - 0.5) < 1e-9);
  s = easeStrength(s, true, 1); assert.equal(s, 1);
  s = easeStrength(s, false, DEFAULTS.fadeOut / 2); assert.ok(Math.abs(s - 0.5) < 1e-9);
  s = easeStrength(s, false, 5); assert.equal(s, 0);
});

test('patch injects shader chunks, keeps previous hook, and update reuses the uniform', () => {
  const st = createSeeThrough();
  let called = 0;
  const mat = { onBeforeCompile: () => { called++; }, customProgramCacheKey: () => 'base' };
  st.patch(mat, true);
  const shader = { uniforms: {}, vertexShader: 'a\n#include <fog_vertex>\n', fragmentShader: 'b\n#include <clipping_planes_fragment>\n' };
  mat.onBeforeCompile(shader, null);
  assert.equal(called, 1);
  assert.match(shader.vertexShader, /attribute float thin/);
  assert.match(shader.fragmentShader, /discard/);
  assert.match(mat.customProgramCacheKey(), /true base$/);
  const v = st.uniforms.sightHero.value;
  st.update({ x: 2, y: 0, z: 3 }, 0.016);
  assert.equal(st.uniforms.sightHero.value, v);
  assert.deepEqual(v, { x: 2, y: 1, z: 3 });
  assert.equal(shader.uniforms.sightHero, st.uniforms.sightHero);
});

test('markThin fills the attribute', () => {
  let got;
  class BA { constructor(a, n) { this.array = a; this.itemSize = n; } }
  markThin({ attributes: { position: { count: 3 } }, setAttribute: (k, a) => { got = [k, a]; } }, true, BA);
  assert.equal(got[0], 'thin');
  assert.deepEqual([...got[1].array], [1, 1, 1]);
});

test('dither threshold never drops fully kept pixels and always drops fully gone ones', () => {
  const st = createSeeThrough();
  const mat = { needsUpdate: false };
  st.patch(mat);
  const shader = { uniforms: {}, vertexShader: '#include <fog_vertex>', fragmentShader: '#include <clipping_planes_fragment>' };
  mat.onBeforeCompile(shader);
  const m = shader.fragmentShader.match(/if \(kept < (.+)\) discard;/);
  assert.ok(m, 'discard line present');
  const expr = m[1].replace(/fract\(52\.9829\*fract\(dot\(gl_FragCoord\.xy,vec2\(\.06711,\.00584\)\)\)\)/, 'h');
  const threshold = new Function('h', `return ${expr};`);
  for (const h of [0, 0.5, 0.9999]) {
    assert.ok(!(1 < threshold(h)), `kept=1 must survive at hash ${h}`);
    assert.ok(0 < threshold(h), `kept=0 must drop at hash ${h}`);
  }
});
