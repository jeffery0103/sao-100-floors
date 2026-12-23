import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stairsMark } from '../docs/demos/floor-024/map-marks.js';
import { flags } from '../docs/demos/floor-024/flags.js';
import { spots } from '../docs/demos/floor-024/story-data.js';

const shapes = JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/shapes.json',import.meta.url),'utf8'));

test('the stairs to floor 25 are marked on the map only once the guardian is down', () => {
  assert.deepEqual(stairsMark(() => false),[]);
  const [mark,...rest] = stairsMark(name => name === flags.bellbackDefeated);
  assert.equal(rest.length,0);
  assert.deepEqual(mark.center,spots.stairs.center);
});

test('the old sluice stone stands on the causeway at its own height', () => {
  const place = shapes.places['old-sluice'], [stone] = place.props.filter(p => p.kind === 'travel-stone');
  assert.deepEqual(stone.center,place.stone);
  assert.equal(stone.level,place.level);
  const road = shapes.routes['reed-shore--old-sluice'];
  assert.ok(road.rise.includes(place.level));
});
