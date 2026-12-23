import assert from 'node:assert/strict';
import test from 'node:test';
import { createExpression, paintExpression, EXPRESSION_TIMING } from '../docs/shared/avatar/expression.js';
const hurtFor = EXPRESSION_TIMING.hurt;
const paint = (f, blink, w = {}) => paintExpression(f,{...w,blink});
import { createProgress } from '../docs/demos/floor-024/progress.js';

const face = () => ({morphTargetDictionary:{Blink:0,Hurt:1,Smile:2},morphTargetInfluences:[0,0,0]});

test('a hit shows Hurt for 0.4 s from the next frame and then lets go', () => {
  const e = createExpression();
  const w0 = e.weights(1);
  assert.deepEqual({hurt:w0.hurt,smile:w0.smile},{hurt:0,smile:0});
  e.hurt();
  assert.ok(e.pending);
  assert.equal(e.weights(5).hurt,0);
  assert.ok(e.weights(5.1).hurt > .9);
  assert.ok(e.weights(5+hurtFor-.05).hurt < 1);
  assert.equal(e.weights(5+hurtFor+.01).hurt,0);
});

test('a smile lasts its seconds, and a hit shows over it', () => {
  const e = createExpression();
  e.smile(2);
  e.weights(10);
  assert.ok(e.weights(10.5).smile > .9);
  assert.equal(e.weights(12.1).smile,0);
  e.smile(2);
  e.weights(20);
  e.hurt();
  const w = e.weights(20.2) && e.weights(20.4);
  assert.ok(w.hurt > .9 && w.smile < .1);
});

test('paint writes the three shapes and lets Blink give way', () => {
  const f = face();
  paint(f,1,{hurt:0,smile:0});
  assert.deepEqual(f.morphTargetInfluences,[1,0,0]);
  paint(f,1,{hurt:0,smile:1});
  assert.deepEqual(f.morphTargetInfluences,[0,0,1]);
  paint(f,.5,{hurt:.5,smile:0});
  assert.deepEqual(f.morphTargetInfluences,[.25,.5,0]);
  paint({morphTargetDictionary:{Blink:0},morphTargetInfluences:[0]},1);
  paint(f,.2);
  assert.deepEqual(f.morphTargetInfluences,[.2,0,0]);
});

test('a level-up and a finished commission make the hero smile', () => {
  let smiles = 0;
  const growth = {level:38,hp:100,add:() => ({gained:5,levels:[39],hp:[100,110]}),worth:() => 1};
  const p = createProgress({growth,vitals:{grow() {}},bag:{},loot:{},sfx:{play() {}},wallet:{add:() => true},cheer:() => smiles++});
  p.reward({exp:10,col:5});
  assert.ok(smiles >= 2);
});
