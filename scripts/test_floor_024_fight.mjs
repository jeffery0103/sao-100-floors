import test from 'node:test';
import assert from 'node:assert/strict';
import { heroes, yard } from '../docs/demos/floor-024/combat-data.js';
import { armAt, begin, lengthOf, poseAt } from '../docs/demos/floor-024/moves.js';

const far = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));

test('drawing the sword stays within arm reach and ends in the ready pose', () => {
  for (const hero of Object.values(heroes)) {
    const move = begin(hero.draw,{...hero.ready,hand:[.1,.27,.92],blade:[.2,.1,-1]}), end = lengthOf(move);
    for (let t = 0; t <= end; t += .5) {
      const pose = poseAt(move,t), reach = far(armAt(hero,pose).shoulder,pose.hand)/(hero.upper+hero.lower);
      assert.ok(reach < .99,`${hero.id} @${t}: ${reach}`);
    }
    assert.ok(far(poseAt(move,end).hand,hero.ready.hand) < 1e-9 && hero.draw.take < end);
  }
});
test('the yard leaves room around its centre', () => assert.deepEqual([yard.center,yard.size],[[112,34],[12,10]]));
