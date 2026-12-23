import assert from 'node:assert/strict';
import test from 'node:test';
import { openSave, useSharedSave, connectSharedSave, sharedSaveOn, saveKey } from '../docs/demos/floor-024/save-386.js';
import * as local from '../docs/demos/floor-024/save.js';

const storage = (start = {}) => {
  const map = new Map(Object.entries(start));
  return {map,get length() { return map.size; },key:i => [...map.keys()][i] ?? null,getItem:k => map.get(k) ?? null,setItem:(k,v) => map.set(k,String(v)),removeItem:k => map.delete(k)};
};
// 照 #386 參考實作的形狀做的共用存檔替身：一份文件，load() / patch(fn)，writer 只開放本層的 world。
const fakeShared = (start = null, {status} = {}) => {
  const box = {raw:start === null ? null : JSON.stringify(start), opened:[]};
  box.open = opts => {
    box.opened.push(opts);
    return {
      async load() {
        if (status) return {status,doc:status === 'readonly' ? JSON.parse(box.raw) : null};
        return {status:box.raw ? 'ok' : 'empty',doc:box.raw ? JSON.parse(box.raw) : null};
      },
      async patch(fn) {
        if (status) return {ok:false,status};
        const doc = box.raw ? JSON.parse(box.raw) : {schema_version:'1.0',key_items:[],world_flags:{},inventory:{items:[]}};
        fn({world:() => doc.floor024_world && structuredClone(doc.floor024_world),setWorld:o => { doc.floor024_world = structuredClone(o); }});
        doc.saved_at_iso = new Date().toISOString();
        box.raw = JSON.stringify(doc);
        return {ok:true,doc};
      }
    };
  };
  box.doc = () => JSON.parse(box.raw);
  return box;
};
const reset = () => { useSharedSave(false); connectSharedSave(null); };

test('save-386: off or shared missing falls back to the floor save', async () => {
  reset();
  const s = storage();
  let save = await openSave({storage:s});
  assert.equal(save.info().backend,'local');
  save.setItem('floor-024:bag','[1]');
  assert.equal(JSON.parse(s.getItem(saveKey)).data['floor-024:bag'],'[1]');
  useSharedSave(true);
  assert.equal(sharedSaveOn(),false);
  save = await openSave({storage:s});
  assert.deepEqual([save.info().backend,save.info().fallback],['local','共用存檔未接上']);
  assert.equal(save.getItem('floor-024:bag'),'[1]');
  await assert.rejects(() => openSave({floor:3}));
  reset();
});

test('save-386: toggle on/off switches backend; on migrates floor data once and keeps the local copy', async () => {
  reset();
  const s = storage(), sh = fakeShared();
  (await local.openSave({storage:s})).setItem('floor-024:flags','{"v":1}');
  connectSharedSave(sh.open);
  assert.equal((await openSave({storage:s})).info().backend,'local');
  useSharedSave(true);
  assert.equal(sharedSaveOn(),true);
  const save = await openSave({storage:s});
  assert.equal(save.info().backend,'shared');
  assert.equal(save.info().moved,1);
  assert.equal(save.getItem('floor-024:flags'),'{"v":1}');
  assert.equal(sh.doc().floor024_world.migrated,true);
  assert.equal(sh.opened[0].legacy,null,'stale legacy snapshot is kept out by default');
  assert.ok(s.getItem(saveKey),'local save kept');
  assert.equal((await openSave({storage:s})).info().moved,0);
  useSharedSave(false);
  assert.equal((await openSave({storage:s})).info().backend,'local');
  reset();
});

test('save-386: bag and flags round-trip through the shared doc', async () => {
  reset();
  const sh = fakeShared();
  const save = await openSave({storage:storage(),shared:sh.open});
  save.setItem('floor-024:bag','{"items":[["reed",3]]}');
  save.setItem('floor-024:flags','{"version":1,"flags":["a"]}');
  save.removeItem('floor-024:nothing');
  assert.equal(await save.flush(),true);
  assert.throws(() => save.setItem('floor-025:bag','x'));
  const again = await openSave({storage:storage(),shared:sh.open});
  assert.equal(again.getItem('floor-024:bag'),'{"items":[["reed",3]]}');
  assert.equal(again.getItem('floor-024:flags'),'{"version":1,"flags":["a"]}');
  const text = again.exportText();
  assert.equal(local.problem(JSON.parse(text)),'');
  again.reset();
  await again.flush();
  assert.equal(again.getItem('floor-024:bag'),null);
  assert.deepEqual(again.importText(text),{ok:true});
  await again.flush();
  assert.equal((await openSave({storage:storage(),shared:sh.open})).getItem('floor-024:bag'),'{"items":[["reed",3]]}');
  assert.equal(again.importText('{bad').ok,false);
});

test('save-386: read-only, corrupt and shrunken key_items cases never write', async () => {
  const doc = {schema_version:'2.0',key_items:[],world_flags:{},floor024_world:{kv:{'floor-024:bag':'x'},migrated:true}};
  const ro = fakeShared(doc,{status:'readonly'});
  const save = await openSave({storage:storage(),shared:ro.open});
  assert.equal(save.info().readOnly,true);
  assert.equal(save.getItem('floor-024:bag'),'x');
  assert.throws(() => save.setItem('floor-024:bag','y'));
  assert.equal(ro.doc().floor024_world.kv['floor-024:bag'],'x');

  const bad = fakeShared(null,{status:'unusable'});
  const fb = await openSave({storage:storage(),shared:bad.open});
  assert.deepEqual([fb.info().backend,fb.info().fallback],['local','共用存檔毀損']);
  const thrown = await openSave({storage:storage(),shared:() => { throw new Error('no idb'); }});
  assert.equal(thrown.info().backend,'local');

  const ok = fakeShared({schema_version:'1.0',key_items:[{item_id:'k',qty:1}],world_flags:{},floor024_world:{kv:{},migrated:true}});
  const shrunk = await openSave({storage:storage(),shared:ok.open,seen:{keyItems:2}});
  assert.equal(shrunk.info().readOnly,true);
  assert.throws(() => shrunk.setItem('floor-024:bag','z'));
  assert.match((await openSave({storage:storage(),shared:ok.open,legacy:storage()})).info().warning,/legacy/);
});

test('save-386: other floors, flags, key items and inventory in the shared doc stay untouched', async () => {
  const start = {schema_version:'1.0',key_items:[{item_id:'f80_key',qty:1}],world_flags:{flag_f080_x:true},inventory:{items:[{item_id:'sword',qty:1}]},floor080_world:{a:1},floor024_world:{other:5}};
  const sh = fakeShared(start);
  const s = storage({'floor-025:save':'keep'});
  const save = await openSave({storage:s,shared:sh.open});
  save.setItem('floor-024:map','m');
  await save.flush();
  const doc = sh.doc();
  for (const k of ['key_items','world_flags','inventory','floor080_world']) assert.deepEqual(doc[k],start[k],k);
  assert.equal(doc.floor024_world.other,5);
  assert.equal(doc.floor024_world.kv['floor-024:map'],'m');
  assert.equal(s.getItem('floor-025:save'),'keep');
});
