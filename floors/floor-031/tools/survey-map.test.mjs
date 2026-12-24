// node floors/floor-031/tools/survey-map.test.mjs : the places written on the 2D map stand where the game has them
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createGround, unpackGround } from '../../../docs/demos/floor-031/walk-ground.js';

const demo = new URL('../../../docs/demos/floor-031/', import.meta.url);
const read = (name) => readFileSync(new URL(name, demo), 'utf8');
const map = read('map.html'); const mud = read('assets/materials/mud-ground.js'); const data = JSON.parse(read('blockout.json'));
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const places = new Map([...map.matchAll(/\{ id: '([a-z-]+)', at: \[(-?[\d.]+), (-?[\d.]+)\]/g)].map(([, id, x, z]) => [id, [+x, +z]]));

t('thirteen wayside places, none with the id of a contract marker', () => {
  assert.equal(places.size, 13);
  for (const { id } of data.map.markers) assert.ok(!places.has(id), id);
});
t('yards, camp and fields stand where mud-ground.js has them', () => {
  const spot = (pattern) => { const m = mud.match(pattern); assert.ok(m, String(pattern)); return [+m[1], +m[2]]; };
  const yard = (name) => spot(new RegExp(`${name}: \\{ x: (-?[\\d.]+), z: (-?[\\d.]+)`));
  for (const [id, at] of [['caravan-yard', yard('caravan')], ['charcoal-kilns', yard('kilns')], ['quarry-yard', yard('quarry')], ['edge-lookout', yard('lookout')], ['woodcutters-camp', spot(/CAMP = \{ x: (-?[\d.]+), z: (-?[\d.]+)/)],
    ['hay-field', spot(/kind: 'hay', at: \[(-?[\d.]+), (-?[\d.]+)\]/)], ['crop-field', spot(/kind: 'crops', at: \[(-?[\d.]+), (-?[\d.]+)\]/)]]) {
    const [x, z] = places.get(id); assert.ok(Math.hypot(x - at[0], z - at[1]) <= 1, `${id}: ${x}, ${z} and ${at}`);
  }
});
t('one can walk to within 9 m of every wayside place', () => {
  const zipped = gunzipSync(readFileSync(new URL('walk-ground.bin', demo)));
  const ground = createGround(unpackGround(zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength)));
  for (const [id, [x, z]] of places) assert.ok(ground.near(x, z, 0, 9), id);
});
t('the picture is there, and within 500 KB', () => assert.ok(statSync(new URL('floor-031-survey.webp', demo)).size <= 500 * 1024));
console.log(`${n} tests passed`);
