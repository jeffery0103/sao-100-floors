import assert from 'node:assert/strict';
import test from 'node:test';
import { openSave, SHARED, saveKey } from '../docs/demos/floor-024/save-adapter.js';
import * as local from '../docs/demos/floor-024/save.js';

const storage = (start = {}) => {
  const map = new Map(Object.entries(start));
  return {map,get length() { return map.size; },key:i => [...map.keys()][i] ?? null,getItem:k => map.get(k) ?? null,setItem:(k,v) => map.set(k,String(v)),removeItem:k => map.delete(k)};
};
// #386 定案的形狀：load() / patch(fn) / close()；守門失敗回 {ok:false,status:'rejected'}。
const fakeShared = ({status, reject} = {}) => {
  const box = {raw:null, opened:[], closed:0};
  box.open = opts => {
    box.opened.push(opts);
    return {
      async load() { return status ? {status, doc:null} : {status:box.raw ? 'ok' : 'empty', doc:box.raw ? JSON.parse(box.raw) : null}; },
      async patch(fn) {
        if (reject) return {ok:false, status:'rejected', reason:'not-own-floor'};
        const doc = box.raw ? JSON.parse(box.raw) : {schema_version:'1.1', key_items:[], world_flags:{}};
        fn({world:() => doc.floor024_world && structuredClone(doc.floor024_world), setWorld:o => { doc.floor024_world = structuredClone(o); }});
        doc.saved_at_iso = new Date().toISOString();
        box.raw = JSON.stringify(doc);
        return {ok:true, doc};
      },
      close() { box.closed++; }
    };
  };
  return box;
};

test('save-adapter: the switch is off by default and the floor save is used', async () => {
  assert.equal(SHARED, false);
  const s = storage();
  const save = await openSave({storage:s});
  assert.deepEqual([save.info().backend, save.info().fallback], ['local', '']);
  save.setItem('floor-024:bag', '[1]');
  assert.equal(JSON.parse(s.getItem(saveKey)).data['floor-024:bag'], '[1]');
  save.close();
});

test('save-adapter: switched on without the shared module falls back to the floor save', async () => {
  const s = storage();
  (await local.openSave({storage:s})).setItem('floor-024:flags', '{"v":1}');
  const save = await openSave({on:true, storage:s, load:async () => { throw new Error('missing'); }});
  assert.deepEqual([save.info().backend, save.info().fallback], ['local', '共用存檔模組尚未提供']);
  assert.equal(save.getItem('floor-024:flags'), '{"v":1}');
});

test('save-adapter: switched on uses the shared save, never reads the legacy key, moves floor data once and closes', async () => {
  const s = storage(), sh = fakeShared();
  (await local.openSave({storage:s})).setItem('floor-024:growth', '{"level":40}');
  const save = await openSave({on:true, storage:s, load:async () => ({openSave:sh.open})});
  assert.equal(save.info().backend, 'shared');
  assert.equal(sh.opened[0].legacy, null);
  assert.equal(save.info().moved, 1);
  assert.equal(save.getItem('floor-024:growth'), '{"level":40}');
  save.setItem('floor-024:bag', '[2]');
  assert.equal(await save.flush(), true);
  assert.equal(JSON.parse(sh.raw).floor024_world.kv['floor-024:bag'], '[2]');
  assert.throws(() => save.setItem('floor-003:x', '1'));
  save.close();
  assert.equal(sh.closed, 1);
  // 再開一次：不重搬，讀到共用裡的值
  const again = await openSave({on:true, storage:s, shared:sh.open});
  assert.equal(again.info().moved, 0);
  assert.equal(again.getItem('floor-024:bag'), '[2]');
});

test('save-adapter: a rejected write is reported, not thrown; memory-only storage falls back to the floor save', async () => {
  const s = storage(), sh = fakeShared({reject:true});
  const save = await openSave({on:true, storage:s, shared:sh.open});
  save.setItem('floor-024:bag', '[3]');
  assert.equal(await save.flush(), false);
  assert.match(save.info().error, /rejected/);
  const mem = await openSave({on:true, storage:s, shared:fakeShared({status:'memory'}).open});
  assert.equal(mem.info().backend, 'local');
  mem.setItem('floor-024:bag', '[4]');
  assert.equal(JSON.parse(s.getItem(saveKey)).data['floor-024:bag'], '[4]');
});
