// When Xi comes to the pier and when she goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextState, mainLineDone, meeting, spot, notices, hears } from '../docs/demos/floor-024/xi-evening.js';
import { progress, progress2 } from '../docs/demos/floor-024/quest.js';
import { createLand } from '../docs/demos/floor-024/land.js';
import { mapData } from '../docs/demos/floor-024/map-state.js';
import { keys } from '../docs/demos/floor-024/store.js';

const json = name => JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/'+name+'.json',import.meta.url)));
const at = (state,more = {}) => nextState(state,{done:true,hours:20,distance:10,...more});

test('Xi comes between 19:00 and 21:00 only', () => {
  const minutes = [...Array(1440).keys()].filter(m => at('away',{hours:m/60}) === 'loading');
  assert.deepEqual([minutes[0],minutes.at(-1),minutes.length],[19*60,20*60+59,120]);
  assert.equal(at('waiting',{hours:21}),'away','loaded too late');
});
test('Xi asks for the whole saved record of the quest', () => {
  const record = data => {
    const store = {getItem:key => data[key] ?? null,setItem() {}}, bells = progress(store), route = progress2(store);
    return mainLineDone({done:() => bells.done,done2:() => route.obtained});
  };
  const found = list => JSON.stringify({version:1,found:list});
  assert.equal(record({}),false);
  assert.equal(record({[keys.bells]:found(['logbook']),[keys.route]:'1'}),false);
  assert.equal(record({[keys.bells]:found(['logbook','buoy'])}),false);
  assert.equal(record({[keys.bells]:found(['logbook','buoy']),[keys.route]:'1'}),true);
  for (const state of ['away','loading','waiting']) assert.notEqual(at(state,{done:false}),'here');
  assert.equal(at('away',{done:false}),'away','no download');
});
test('Xi is loaded inside 80 m, dropped past 95 m and never steps onto the player', () => {
  assert.equal(at('away',{distance:81}),'away');
  assert.equal(at('away',{distance:79}),'loading');
  assert.equal(at('loading',{distance:90}),'loading');
  assert.equal(at('here',{distance:90}),'here');
  for (const state of ['loading','waiting','here','leaving']) assert.equal(at(state,{distance:96}),'away');
  assert.equal(at('waiting',{distance:.8}),'waiting');
  assert.equal(at('waiting',{distance:1.3}),'here');
});
test('Xi leaves at 21:00, but not in the middle of a talk', () => {
  assert.equal(at('here',{hours:20.99}),'here');
  assert.equal(at('here',{hours:21,talking:true}),'here');
  assert.equal(at('here',{hours:21}),'leaving');
  assert.equal(at('leaving',{hours:21}),'leaving');
});
test('Xi stands on the pier, blocks the way and can be reached', () => {
  const land = createLand(mapData(json('data'),json('shapes'))), [x,y] = spot.center;
  assert.equal(land.stand(x,y),.8);
  assert.equal(land.stand(x+1,y),.8);
  land.solids.push(spot);
  assert.equal(land.stand(x+.6,y),null);
  assert.equal(land.stand(x+1,y),.8);
  land.solids.pop();
  assert.equal(land.stand(x+.6,y),.8);
  assert.ok(notices(3.9) && !notices(4.1) && hears(2.5) && !hears(2.7));
});
test('Xi says four plain lines and the quest stays silent about her', () => {
  assert.equal(meeting.text.split('\n').length,4);
  for (const file of ['quest.js','map-state.js','map-view.js']) {
    assert.ok(!readFileSync(new URL('../docs/demos/floor-024/'+file,import.meta.url),'utf8').includes('汐'),file);
  }
});
