// AI-assisted local regression. Run with node --test progress.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { settleBossClear } from './boss-settlement.js';

function storage() {
  const data = new Map();
  return {getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value)};
}

test('dev world and boss share a tab snapshot without changing normal progress', async t => {
  for (const key of ['localStorage', 'sessionStorage', 'location']) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
    Object.defineProperty(globalThis, key, {value:storage(), configurable:true, writable:true});
  }
  const seed = JSON.stringify({player:{level:42,col:1234},world_flags:{foreign:true}});
  localStorage.setItem('sao_save_state', seed);
  location.search = '?lang=en&dev=1';
  const world = await import('./world-data.js');
  const progress = await import('./progress.js');
  assert.equal(progress.readProgress(), seed);
  const state = world.loadPersistedState();
  state.weaponId = 'rapier';
  world.persistState(state);
  assert.equal(world.loadPersistedState().weaponId, 'rapier');
  assert.equal(progress.floorQuery('en'), '?lang=en&dev=1');
  assert.equal(progress.floorQuery('zh'), '?dev=1');
  const boss = await import('./progress.js?boss');
  const save = JSON.parse(boss.readProgress());
  save.world_flags.flag_f015_boss_cleared = true;
  boss.writeProgress(save);
  assert.equal(world.loadPersistedState().world_flags.flag_f015_boss_cleared, true);
  assert.equal(localStorage.getItem(world.SAVE_KEY), seed);
  sessionStorage.setItem = () => { throw Error('quota'); };
  world.persistState(state);
  assert.equal(localStorage.getItem(world.SAVE_KEY), seed);
  location.search = '?dev=0';
  const normal = await import('./progress.js?normal');
  assert.equal(normal.readProgress(), seed);
  assert.equal(normal.floorQuery('zh'), '');
  assert.equal(normal.floorQuery('en'), '?lang=en');
  normal.writeProgress({ordinary:true});
  assert.deepEqual(JSON.parse(localStorage.getItem(world.SAVE_KEY)), {ordinary:true});
});

const arena = {handle:null, hp:640, hpMax:1200, crystals:3, now:new Date(0)};
const veteran = () => ({
  schema_version:'1.0',
  player:{handle:'TEST',level:30,exp:777,hp:5000,hp_max:5279,col:9999,cursor_color:'Orange',guild_id:'g1'},
  progression:{current_floor:14,unlocked_floors:[1,14,15],cleared_bosses:[14],last_attack_bonuses:['item-f014-x'],extra:1},
  inventory:{equipped:{main_hand:'item-f014-sword'},items:[{item_id:'item-f014-ore',qty:3}],crystals:{healing:7}},
  world_flags:{flag_f014_x:true},
  floor014_world:{keep:true}
});

test('boss clear keeps the shared player, inventory and other floors untouched', () => {
  const before = veteran();
  const after = settleBossClear(before, arena);
  assert.deepEqual(before, veteran());
  assert.deepEqual(after.player, before.player);
  assert.deepEqual(after.inventory, before.inventory);
  assert.deepEqual(after.floor014_world, {keep:true});
  assert.deepEqual(after.progression, {
    current_floor:15, unlocked_floors:[1,14,15,16], cleared_bosses:[14,15],
    last_attack_bonuses:['item-f014-x','item-f015-tide-cleaver-falchion'], extra:1
  });
  assert.deepEqual(after.world_flags, {flag_f014_x:true, flag_f015_sluice_gate_balanced:true, flag_f015_boss_cleared:true});
});

test('settling the boss twice grants nothing twice', () => {
  const once = settleBossClear(veteran(), arena);
  assert.deepEqual(settleBossClear(once, arena), once);
});

test('a new player gets a schema-complete save from the arena', () => {
  const save = settleBossClear({}, arena);
  assert.deepEqual(save.player, {handle:'KIRITO',level:28,exp:0,hp:640,hp_max:1200,col:2800,cursor_color:'Green'});
  assert.deepEqual(save.progression.unlocked_floors, [1,15,16]);
  assert.deepEqual(save.progression.cleared_bosses, [15]);
  assert.equal(save.inventory.crystals.healing, 3);
});

test('boss clear repairs partial players and refuses saves it cannot read', () => {
  assert.equal(settleBossClear({player:{hp_max:5279}}, arena).player.hp, 5279);
  assert.equal(settleBossClear({player:{hp:9000,hp_max:5279}}, arena).player.hp, 5279);
  assert.equal(settleBossClear({player:{cursor_color:'Blue'}}, arena).player.cursor_color, 'Green');
  for (const bad of [null, [], 'x', 3]) assert.throws(() => settleBossClear(bad, arena), TypeError);
});
