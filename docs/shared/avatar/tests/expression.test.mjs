import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createExpression, paintExpression, findFaces, EXPRESSION_NAMES, EXPRESSION_TIMING } from '../expression.js';

const face = () => ({morphTargetDictionary:{Blink:0,Hurt:1,Smile:2},morphTargetInfluences:[0,0,0]});
const never = () => 0;

test('a hit shows Hurt from the next frame for 0.4 s and then lets go', () => {
  const e = createExpression({rng:never,timing:{gap:[100,100]}});
  assert.deepEqual(e.weights(1),{blink:0,hurt:0,smile:0});
  e.hurt();
  assert.ok(e.pending);
  assert.equal(e.weights(5).hurt,0);
  assert.ok(e.weights(5.1).hurt > .9);
  assert.ok(e.weights(5+EXPRESSION_TIMING.hurt-.05).hurt < 1);
  assert.equal(e.weights(5+EXPRESSION_TIMING.hurt+.01).hurt,0);
});

test('a smile lasts its seconds, and a hit shows over it', () => {
  const e = createExpression({rng:never});
  e.smile(2); e.weights(10);
  assert.ok(e.weights(10.5).smile > .9);
  assert.equal(e.weights(12.1).smile,0);
  e.smile(2); e.weights(20); e.hurt(); e.weights(20.2);
  const w = e.weights(20.4);
  assert.ok(w.hurt > .9 && w.smile < .1);
});

test('the eyes blink every few seconds and close fully half way', () => {
  const e = createExpression({rng:never,timing:{gap:[3,3]}});
  e.weights(0);
  assert.equal(e.weights(2.9).blink,0);
  assert.ok(e.weights(3.08).blink > .99);
  assert.equal(e.weights(3.2).blink,0);
});

test('paint writes the shapes, lets Blink give way and skips missing or renamed ones', () => {
  const f = face();
  paintExpression(f,{blink:1});
  assert.deepEqual(f.morphTargetInfluences,[1,0,0]);
  paintExpression([f,null],{blink:1,smile:1});
  assert.deepEqual(f.morphTargetInfluences,[0,0,1]);
  paintExpression(f,{blink:.5,hurt:.5});
  assert.deepEqual(f.morphTargetInfluences,[.25,.5,0]);
  const own = {morphTargetDictionary:{eyes_closed:0,grin:1},morphTargetInfluences:[0,0]};
  paintExpression(own,{blink:1,hurt:1,smile:.5},{blink:'eyes_closed',smile:'grin'});
  assert.deepEqual(own.morphTargetInfluences,[0,.5]);
});

test('findFaces picks the meshes with expression shapes', () => {
  const head = face(), hair = {morphTargetDictionary:{Wind:0}}, body = {};
  const root = {traverse(fn) { for (const o of [root,head,hair,body]) fn(o); }};
  assert.deepEqual(findFaces(root),[head]);
  assert.deepEqual(findFaces(root,{blink:'Wind'}),[head,hair]);
});

test('the default names match the expressions listed for the shared hero models', () => {
  const catalog = JSON.parse(readFileSync(new URL('../catalog.json',import.meta.url)));
  const listed = new Set(catalog.assets.flatMap(a => a.expressions ?? []));
  assert.ok(listed.has(EXPRESSION_NAMES.blink) && listed.has(EXPRESSION_NAMES.smile));
});
