// AI-assisted regression with real floor geometry and an isolated store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMapState, mapData } from './map-state.js';
import { keys } from './store.js';

const read = name => JSON.parse(readFileSync(new URL('./world/'+name+'.json',import.meta.url)));
const data = mapData(read('data'), read('shapes'));
const harbor = data.places.find(p => p.id === 'dawn-harbor').arrive;
function box(raw = null) {
  return {raw,writes:0,
    getItem(key) { assert.equal(key,keys.map); return this.raw; },
    setItem(key,value) { assert.equal(key,keys.map); this.raw = value; this.writes++; }
  };
}
function explore(map) {
  map.update(harbor,.016);
  map.chart(['bellback-arena']);
  assert.equal(map.level('dawn-harbor'),'walked');
}

for (const raw of ['{broken','{"version":999,"future":1}','{"version":1,"places":["bad"],"charts":[],"routes":[]}']) {
  test('preserve '+raw, () => {
    const store = box(raw), map = createMapState(data,() => store);
    explore(map);
    assert.equal(store.writes,0);
    assert.equal(store.raw,raw);
    assert.ok(map.warning);
  });
}
test('no overwrite after read failure even when storage recovers', () => {
  const store = box();
  let blocked = true;
  const map = createMapState(data,() => { if (blocked) throw Error(); return store; });
  blocked = false;
  explore(map);
  assert.equal(store.writes,0);
  assert.ok(map.warning);
});
test('review never touches storage', () => {
  let calls = 0;
  explore(createMapState(data,() => { calls++; return box(); },true));
  assert.equal(calls,0);
});
test('newer record in another tab wins', () => {
  const store = box(), map = createMapState(data,() => store);
  store.raw = '{"version":2}';
  explore(map);
  assert.equal(store.writes,0);
  assert.ok(map.warning);
});
test('normal visits and chart updates survive reopening', () => {
  const store = box();
  explore(createMapState(data,() => store));
  const reopened = createMapState(data,() => store);
  assert.equal(reopened.level('dawn-harbor'),'walked');
  assert.equal(reopened.level('bellback-arena'),'chart');
  assert.equal(reopened.warning,'');
});
test('memory fallback tells the player that the map will not persist', () => {
  const store = {...box(),memoryOnly:true};
  const map = createMapState(data,() => store);
  explore(map);
  assert.ok(map.warning);
});
