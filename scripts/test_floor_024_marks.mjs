import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceMarks, legend } from '../docs/demos/floor-024/map-marks.js';
import { stores, inn } from '../docs/demos/floor-024/shop-data.js';
import { shops as workshops } from '../docs/demos/floor-024/gear-data.js';
import { herbalist } from '../docs/demos/floor-024/herb-data.js';
import { pets } from '../docs/demos/floor-024/pet-data.js';

const marks = serviceMarks();
const at = center => marks.filter(m => m.center[0] === center[0] && m.center[1] === center[1]);

test('every shop, workshop and the herbalist has a shop mark at its counter', () => {
  for (const s of [...Object.values(stores),...Object.values(workshops)]) assert.equal(at(s.center).filter(m => m.kind === 'shop').length,1,s.name);
  assert.ok(at(herbalist.cart.at).some(m => m.kind === 'shop'));
});

test('the inn, the board and the people with errands are marked, and each glyph is in the legend', () => {
  assert.equal(at(inn.center)[0]?.label,'宿');
  assert.ok(marks.some(m => m.kind === 'board' && m.label === '板'));
  for (const name of ['澄','禾恩','岳','橋匠芮']) assert.ok(marks.some(m => m.name === name),name);
  for (const p of Object.values(pets)) assert.ok(at(p.at).length,p.title);
  for (const m of marks) assert.ok(legend.some(l => l.label === m.label && l.color === m.color),m.key);
  assert.ok(marks.every(m => m.service && m.label.length === 1));
});

test('a giver with an open quest shows "!"', () => {
  const lit = serviceMarks(key => key === 'board' || key === 'pet:tuanzi');
  assert.equal(lit.find(m => m.key === 'board').label,'!');
  assert.equal(lit.find(m => m.key === 'pet:tuanzi').label,'!');
  assert.equal(lit.find(m => m.key === 'inn').label,'宿');
});
