// node floors/floor-031/tools/store-guards.test.mjs : Zhou Yi's quest and the guards of the iron storeroom
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createIronQuest, IRON_NOTES, ironFlags, MENTORED } from '../../../docs/demos/floor-031/quests/iron-quest.js';
import { COVER, guardAt, ROOM, ROUNDS, sees, SHADE, STACKS } from '../../../docs/demos/floor-031/quests/store-guards.js';

const doc = readFileSync(new URL('../quests/quest-f031-sq-ironworks.md', import.meta.url), 'utf8');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const upTo = (quest, ...steps) => steps.map((step) => { assert.ok(quest.label(step), step); return quest.use(step); }).at(-1);
const CLUES = { neighbour: [1], lock: [0, 1], manifest: [0, 1, 2] };
const toTruth = (quest, clue = 'lock') => upTo(quest, 'zhou', 'rubble', clue, ...(clue === 'neighbour' ? ['shelf'] : []), 'desk');

t('flags and karma are those of the quest document', () => {
  for (const [stage, karma] of [['reported', '+10'], ['avenged', '-5']]) { assert.ok(doc.includes(ironFlags(stage)[0])); assert.ok(doc.includes(`善惡值 ${karma}`)); }
  assert.ok(doc.includes(MENTORED)); assert.deepEqual(ironFlags('truth'), []);
});
t('each clue leads to the ledger, with its own watch', () => {
  for (const [clue, guards] of Object.entries(CLUES)) {
    const quest = createIronQuest(); upTo(quest, 'zhou', 'rubble', clue); assert.deepEqual(quest.guards, guards); assert.equal(quest.stage, 'infiltrate');
    assert.equal(!!quest.label('shelf'), clue === 'neighbour'); for (const other of Object.keys(CLUES)) assert.equal(quest.label(other), null);
  }
});
t('one of two endings, never both', () => {
  for (const [step, stage, karma, other] of [['officer', 'reported', 10, 'burn'], ['burn', 'avenged', -5, 'officer']]) for (const clue of Object.keys(CLUES)) {
    const quest = createIronQuest(); toTruth(quest, clue); assert.equal(quest.use(step).karma, karma); assert.equal(quest.stage, stage); assert.deepEqual(quest.guards, []);
    if (other === 'burn') assert.equal(quest.label('burn'), null); else assert.equal(quest.use('officer').karma, 0);
    assert.equal(quest.use('officer').karma, 0); assert.equal(quest.stage, stage);
  }
});
t('clues only after the ring; an outlaw cannot file the case; every stage has a note', () => {
  const quest = createIronQuest(); upTo(quest, 'zhou'); for (const clue of Object.keys(CLUES)) assert.equal(quest.label(clue), null);
  let karma = -50; const outlaw = createIronQuest({ karma: () => karma }); toTruth(outlaw); outlaw.use('officer'); assert.equal(outlaw.stage, 'truth'); karma = -49; outlaw.use('officer'); assert.equal(outlaw.stage, 'reported');
  for (const id of ['available', 'investigate', 'infiltrate', 'truth', 'reported', 'avenged']) assert.equal(IRON_NOTES[id].length, 3);
});
t('locks on: Zhou Yi only opens up to those who won him over', () => {
  let friend = false; const quest = createIronQuest({ locked: () => true, mentored: () => friend }); quest.use('zhou'); assert.equal(quest.stage, 'available'); friend = true; quest.use('zhou'); assert.equal(quest.stage, 'investigate');
});

// ---------- the watch ----------
// what stands on the floor, as in iron-store.js; a player needs 0.3 m round them
const SOLID = [...STACKS, COVER[2], COVER[3], { x0: -4.5, x1: -3.2, z0: -1.4, z1: 5.7 }, { x0: 3, x1: 4.5, z0: 1.6, z1: 3.7 }, { x0: 0.6, x1: 3.1, z0: -7.5, z1: -4.95 }, { x0: 3, x1: 4.5, z0: -7.5, z1: -2.9 }, { x0: -4.5, x1: -3.1, z0: -6.1, z1: -4.4 }, { x0: -4.5, x1: -1, z0: -7.5, z1: -6.9 }];
const R = 0.3; const free = (x, z) => Math.abs(x) < ROOM.half - R && Math.abs(z) < ROOM.end - R && !SOLID.some((s) => x > s.x0 - R && x < s.x1 + R && z > s.z0 - R && z < s.z1 + R);
t('guards walk through nothing and nobody is seen at the foot of the shaft or through a stack', () => {
  for (let g = 0; g < ROUNDS.length; g++) for (let s = 0; s < 60; s += 0.1) {
    const at = guardAt(g, s); assert.ok(free(at.x, at.z), `guard ${g} at ${at.x}, ${at.z}`);
    const next = guardAt(g, s + 0.1); assert.ok(Math.hypot(next.x - at.x, next.z - at.z) < 0.2);
    for (let x = -4; x <= 4; x += 0.5) assert.ok(!sees(at, { x, z: SHADE + 0.05 }));
  }
  assert.ok(!sees({ x: 0, z: 2.7, yaw: Math.PI }, { x: 0, z: -0.5 })); assert.ok(sees({ x: 0, z: 2.7, yaw: 0 }, { x: 0, z: 4.2 }));
});
t('whenever one starts, there is a way to the ledger and back unseen, walking (4 m/s), past any watch', () => {
  const CELL = 0.2; const STEP = 0.05; const W = 45; const H = 75; const key = (x, z) => Math.round((z + ROOM.end) / CELL) * W + Math.round((x + ROOM.half) / CELL);
  const spot = (k) => ({ x: (k % W) * CELL - ROOM.half, z: Math.floor(k / W) * CELL - ROOM.end }); const open = Array.from({ length: W * H }, (_, k) => { const { x, z } = spot(k); return free(x, z); });
  const go = (guards, from, done, begin) => {
    let here = new Set([from]);
    for (let s = begin; s < begin + 45; s += STEP) {
      const watch = guards.map((g) => guardAt(g, s + STEP)); const next = new Set(); const seen = new Map();
      for (const k of here) for (const m of [k, k + 1, k - 1, k + W, k - W]) {
        if (!open[m] || next.has(m)) continue; if (!seen.has(m)) { const p = spot(m); seen.set(m, watch.some((w) => sees(w, p))); } if (seen.get(m)) continue;
        if (done(spot(m))) return s - begin; next.add(m);
      }
      here = next; if (!here.size) return null;
    }
    return null;
  };
  for (const guards of Object.values(CLUES)) { let worst = 0;
    for (const begin of [0, 4, 9, 15, 22]) {
      const there = go(guards, key(0, 5), ({ x, z }) => Math.hypot(x + 2.6, z + 5.3) < 0.9, begin); assert.ok(there !== null, `in, ${guards}, ${begin}`);
      const back = go(guards, key(-2.5, -5.3), ({ z }) => z > SHADE + 0.1, begin + there); assert.ok(back !== null, `out, ${guards}, ${begin}`); worst = Math.max(worst, there + back);
    }
    console.log(`     guards ${guards}: at most ${worst.toFixed(0)} s`); }
});
console.log(`${n} tests passed`);
