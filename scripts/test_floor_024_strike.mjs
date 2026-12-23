import test from 'node:test';
import assert from 'node:assert/strict';
import { heroes, late } from '../docs/demos/floor-024/combat-data.js';
import { lengthOf, poseAt } from '../docs/demos/floor-024/moves.js';
import { createStrike, standing } from '../docs/demos/floor-024/strike.js';
import { createCombo } from '../docs/demos/floor-024/combo.js';

const stance = {right:[0,0,0,0,10,0],left:[0,0,0,0,10,0]};
// Runs an attack loop the way fight.js does: click(step) tells whether the button goes down in that step.
function run(hero, click, count, able = () => true, see = () => {}) {
  const strike = createStrike(hero), order = [];
  const shown = () => strike.rest ? poseAt(strike.rest.move,strike.rest.t) : hero.ready;
  for (let i = 0; i < count; i++) {
    if (click(i)) strike.press('fire');
    if (strike.begin(able(i),shown,stance,stance)) order.push([i,strike.play.index+1]);
    strike.advance();
    if (strike.play?.over) strike.finish(poseAt(strike.play.move,strike.play.t));
    see(i,strike);
  }
  return order;
}
const names = order => order.map(o => o[1]);

test('twelve quick clicks go round three times without a gap, and a thirteenth starts round four', () => {
  for (const hero of Object.values(heroes)) {
    const order = run(hero,() => true,330);
    assert.deepEqual(names(order).slice(0,13),[1,2,3,4,1,2,3,4,1,2,3,4,1]);
    order.slice(1,12).forEach(([at],n) => assert.equal(at-order[n][0],lengthOf(hero.moves[n%4])));
  }
});
test('an early click waits for the end of the attack, a late one begins again at the first', () => {
  for (const hero of Object.values(heroes)) {
    const end = lengthOf(hero.moves[0]);
    for (const [at,want] of [[3,2],[end-1,2],[end+late-1,2],[end+late+2,1],[end+60,1]]) {
      const order = run(hero,i => i === 0 || i === at,160);
      assert.deepEqual(names(order),[1,want],`click at ${at}`);
    }
    assert.equal(run(hero,i => i === 0 || i === 3,160)[1][0],end);
  }
});
test('clicks at 30, 60 and 144 pictures a second give the same attacks and the same count', () => {
  const play = fps => {
    const combo = createCombo(), {kirito} = heroes, at = new Set(Array.from({length:12},(_,n) => Math.ceil(n*.4*fps)/fps));
    const clicks = [...at].map(t => Math.round(t*60)), factors = [];
    run(kirito,i => clicks.includes(i),900,undefined,(i,strike) => {
      combo.step();
      if (strike.play?.confirmed && strike.play.t === strike.play.raw.windup+1) factors.push(combo.hit());
    });
    return [factors,combo.count];
  };
  const want = play(60);
  assert.equal(want[0].length,12);
  assert.deepEqual(want[0].slice(8),[1,1.05,1.05,1.05]);
  assert.equal(want[1],0);
  for (const fps of [30,144]) assert.deepEqual(play(fps),want);
});
test('a click is dropped after a moment where nobody can attack, and a raised arm can be lowered', () => {
  assert.deepEqual(run(heroes.asuna,i => i === 0,60,i => i > 20),[]);
  assert.deepEqual(names(run(heroes.asuna,i => i === 0,60,i => i > 5)),[1]);
  const strike = createStrike(heroes.kirito);
  strike.press('start');
  strike.begin(true,() => heroes.kirito.ready,stance,stance);
  for (let i = 0; i < 20; i++) strike.advance();
  assert.ok(!strike.play.confirmed && strike.play.t === heroes.kirito.moves[0].windup-4);
  strike.press('cancel');
  strike.leave(poseAt(strike.play.move,strike.play.t));
  assert.ok(!strike.play && strike.rest && strike.next === 0);
});
test('the standing foot stays, and makes up for a short or a long way with a lifted step', () => {
  const play = t => ({t,raw:{foot:'right'},move:{windup:7,active:6}});
  assert.deepEqual(standing(play(9),[-.2,0],-.22),[-.2,0]);
  const path = Array.from({length:20},(_,t) => standing(play(t),[.3,0],-.05));
  assert.deepEqual([path[0],path.at(-1).map(v => Math.round(v*1e6)/1e6+0)],[[.3,0],[-.05,0]]);
  path.slice(1).forEach(([f,u],i) => assert.ok(f === path[i][0] || Math.max(u,path[i][1]) > .005,`slides at ${i+1}`));
});
