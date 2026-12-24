// node floors/floor-031/tools/drain-quest.test.mjs : the quest that opens the tunnel from the black market to the sanctum
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDrainQuest, questFlags, QUEST_NOTES } from '../../../docs/demos/floor-031/quests/drain-quest.js';

const doc = readFileSync(new URL('../quests/quest-blackmarket-smuggle-tunnel.md', import.meta.url), 'utf8');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const upTo = (quest, ...steps) => steps.map((step) => quest.use(step)).at(-1);

t('flags and karma are those of the quest document', () => {
  for (const [stage, karma] of [['breached', '-25'], ['leaked', '+10']]) { assert.ok(doc.includes(questFlags(stage)[0])); assert.ok(doc.includes(`善惡值 ${karma}`)); }
  assert.deepEqual(questFlags('opened'), []);
});
t('messenger, wheel, then one of two endings; never both', () => {
  for (const [step, stage, karma, other] of [['gears', 'breached', -25, 'cell'], ['cell', 'leaked', 10, 'gears']]) {
    const quest = createDrainQuest(); upTo(quest, 'messenger', 'wheel'); assert.equal(quest.stage, 'opened'); assert.ok(quest.open);
    assert.equal(quest.use(step).karma, karma); assert.equal(quest.stage, stage);
    if (other === 'gears') assert.equal(quest.label('gears'), null); else assert.equal(quest.use('cell').karma, 0);
    assert.equal(quest.stage, stage); assert.ok(QUEST_NOTES[stage]);
  }
});
t('looking into the cell before the sluice is open changes nothing', () => {
  const quest = createDrainQuest(); upTo(quest, 'cell', 'messenger', 'cell'); assert.equal(quest.stage, 'infiltrate'); assert.equal(quest.label('gears'), null);
});
t('locks on: the wheel needs the quest, the quest needs a friend of the market', () => {
  let friend = false; const quest = createDrainQuest({ locked: () => true, mayTake: () => friend });
  upTo(quest, 'messenger', 'wheel'); assert.equal(quest.stage, 'available'); assert.ok(!quest.open);
  friend = true; upTo(quest, 'messenger', 'wheel'); assert.ok(quest.open);
});
t('locks off: anyone can raise the sluice, and the quest can still be done afterwards', () => {
  const quest = createDrainQuest(); quest.use('wheel'); assert.ok(quest.open); assert.equal(quest.stage, 'available'); assert.equal(quest.label('wheel'), null);
  quest.use('messenger'); assert.ok(quest.label('wheel')); quest.use('wheel'); assert.equal(quest.stage, 'opened');
});
t('from the citadel one can always get through, but that does not open the way for good', () => {
  const quest = createDrainQuest({ locked: () => true, mayTake: () => false }); assert.ok(quest.label('chain')); assert.ok(quest.use('chain').passing); assert.ok(!quest.open);
});
console.log(`${n} tests passed`);
