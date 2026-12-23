import test from 'node:test';
import assert from 'node:assert/strict';
import { seededRng, gradeOf, difficultyOf, pickWeighted, grantToInventory, itemIdFor, createMinigame, MINIGAMES } from '../index.js';
import { createInventory, createProficiency } from '../../life-skills/life-skills.js';

test('亂數可重現、品質分級、難度', () => {
  const a = seededRng(5), b = seededRng(5); assert.equal(a(), b());
  assert.deepEqual([0.1, 0.5, 0.75, 0.95].map(gradeOf), ['poor', 'normal', 'good', 'perfect']);
  assert.ok(difficultyOf({ difficulty: 'easy' }).widen > difficultyOf({ difficulty: 'hard' }).widen);
  assert.ok(difficultyOf({ assist: true }).widen > difficultyOf({}).widen);
  assert.equal(pickWeighted([{ weight: 0 }], seededRng(1)), null);
});

test('每種小遊戲：自動完成、放棄、事件、結束後拒絕輸入', () => {
  for (const type of Object.keys(MINIGAMES)) {
    const g = createMinigame(type, { seed: 1 });
    const seen = []; g.on('*', (e) => seen.push(e.type));
    const r = g.autoComplete('perfect');
    assert.equal(r.outcome.status, 'skipped', type); assert.equal(r.outcome.quality, 'perfect');
    assert.ok(seen.includes('success'));
    assert.equal(g.press().reason, 'finished');
    const h = createMinigame(type, { seed: 1 }); assert.equal(h.abort().outcome.status, 'aborted');
    assert.equal(grantToInventory(createInventory(), h.result()).ok, false);
  }
  assert.equal(createMinigame('nope'), null);
});

test('接 S17 背包：品質分開堆疊，加熟練度', () => {
  const inv = createInventory(), prof = createProficiency();
  const g = createMinigame('mining', { ore: { id: 'o', name: 'o', item: 'ore_x' } });
  const r = grantToInventory(inv, g.autoComplete('good').outcome, { proficiency: prof, kind: 'mining' });
  assert.equal(r.item, 'ore_x@good'); assert.equal(inv.count('ore_x@good'), 1); assert.equal(prof.xp('mining'), 1);
  assert.equal(itemIdFor('a', 'normal'), 'a');
});

test('step 大步拆小步，結果與小步相同', () => {
  const a = createMinigame('bugs', { seed: 3 }), b = createMinigame('bugs', { seed: 3 });
  a.step(1); for (let i = 0; i < 20; i += 1) b.step(0.05);
  assert.deepEqual(a.state.pos, b.state.pos);
});

test('音效對照表的每個 id 都有 sfx JSON，且通過 synth 檢查', async () => {
  const { SFX_MAP } = await import('../sfx.js');
  const { check } = await import('../../audio/synth/synth.mjs');
  const fs = await import('node:fs');
  const ids = new Set();
  const sample = { result: 'off', force: 'heavy', tool: 'dig', step: { do: 'heat' } };
  for (const m of Object.values(SFX_MAP)) for (const v of Object.values(m)) { const id = typeof v === 'function' ? v(sample) : v; if (id) ids.add(id); }
  for (const id of ids) {
    const data = JSON.parse(fs.readFileSync(new URL(`../sfx/${id}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(check(data), [], id);
  }
});
