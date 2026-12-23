// SPDX-License-Identifier: MIT
// ai_assisted: true · human_curator: null · 只用合成設定與記憶體儲存，沒有 DOM。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {createSettings,moduleVersion,schemaVersion,specVersion} from '../settings.mjs';

import {defaults as table} from '../bindings.mjs';
const baseline=structuredClone(table);
const profile=(extra={})=>createSettings({table,player:'test1',...extra});
const key=(view,id,index=0)=>view.table.actions.find(a=>a.id===id).bindings[index].code;
const raw=(keys=['1','2','3'],slots=[0,1,2])=>JSON.stringify({keys,slots});
const replacements={codes:['Digit6','Digit7','Digit8']};
const old='f001.palette.v1';
const producer=moduleVersion;
test(producer+' with identical schema loads read-only until confirmation',()=>{
  const storage=memory();
  const prior=profile({storage});
  apply(prior,'move.forward','KeyN');
  const [name,value]=storage.writes[0];
  const text=JSON.stringify({...JSON.parse(value),moduleVersion:producer});
  storage.data.set(name,text);
  const next=profile({storage});
  assert.equal(key(next.snapshot(),'move.forward'),'KeyN');
  assert.equal(storage.data.get(name),text);
  assert.equal(storage.writes.length,1);
  next.restore();next.cancel();
  assert.equal(storage.data.get(name),text);
  next.restore();
  assert.equal(next.confirm().revision,2);
  assert.equal(JSON.parse(storage.data.get(name)).moduleVersion,moduleVersion);
  for(const diff of [{moduleVersion:'0.2.0-lab.2'},{schemaVersion:'1'},{specVersion:'1'}]){
    storage.data.set(name,JSON.stringify({...JSON.parse(text),...diff}));
    assert.equal(profile({storage}).snapshot().ok,false);
  }
});
test('Slot configuration rejects duplicates and collisions, preserves empty slots and never touches the shared palette',()=>{
  const storage=memory(),p=profile({storage,readLegacy:()=>{throw Error('unused');}});
  const original=storage.data.get(old);
  const set=(keys=['6','7','8'],slots=[2,null,0])=>p.configureSlots(keys,slots);
  assert.equal(set(['6','6','8']).error,'legacy.keys');
  assert.equal(set(undefined,[1,null,1]).error,'legacy.slots');
  assert.equal(set(['1','6','7']).error,'conflict');
  assert.equal(p.confirm().error,'no-preview');
  assert.ok(set().preview); p.cancel();
  assert.equal(storage.writes.length,0);
  assert.ok(set().ok);
  const stored=p.confirm();
  assert.ok(stored.ok);
  assert.deepEqual(profile({storage}).snapshot(),stored);
  assert.deepEqual(stored.slots.map(s=>[s.code,s.skill,s.aliases.at(-1)]),
    [['Digit6',2,'Numpad6'],['Digit7',null,'Numpad7'],['Digit8',0,'Numpad8']]);
  assert.equal(set(['N','7','8']).ok,true);
  assert.ok(p.confirm().ok);
  assert.equal(p.remap('move.forward','KeyN').error,'conflict');
  assert.equal(storage.data.get(old),original);
  assert.ok(!storage.gets.includes(old));
});
function memory(){
  const data=new Map([[old,raw()]]),gets=[],writes=[];
  return {
    data,gets,writes,
    getItem(k){gets.push(k);return data.get(k)??null;},
    setItem(k,v){writes.push([k,v]);data.set(k,v);}
  };
}
function previewOk(p,action='world.interact',code='KeyN',options){
  const preview=p.remap(action,code,options);
  assert.equal(preview.ok,true,preview.error);
  assert.ok(preview.preview);
  return preview;
}
function apply(p,...args){
  previewOk(p,...args);
  const res=p.confirm();
  assert.ok(res.ok,res.error);
  return res;
}

test('完整桌面鍵表。取消、放棄舊預覽及回傳值變動皆不改現況',()=>{
  const storage=memory(), prefs=profile({storage});
  const initial=prefs.snapshot();
  assert.equal(initial.source,'default');
  assert.equal(initial.revision,0);
  assert.deepEqual(initial.table,table);
  assert.equal(initial.table.actions.length,38);
  assert.equal(initial.table.extensions.length,4);
  const preview=previewOk(prefs);
  assert.equal(key(preview,'world.interact'),'KeyN');
  preview.table.actions.reverse();
  preview.table.extensions.length=0;
  assert.deepEqual(prefs.snapshot(),initial);
  assert.deepEqual(prefs.cancel(),initial);
  assert.equal(prefs.confirm().error,'no-preview');
  previewOk(prefs);
  assert.equal(prefs.remap('world.interact','KeyM').error,'conflict');
  assert.equal(prefs.confirm().error,'no-preview');
  assert.deepEqual(prefs.snapshot(),initial);
  assert.deepEqual(storage.writes,[]);
  assert.deepEqual(table,baseline);
});

test('改鍵 N、還原 F、F/M 交換及重開，儲存有效差異與三種版本',()=>{
  const storage=memory(), p=profile({storage});
  const preview=previewOk(p);
  preview.table.actions[0].bindings[0].code='KeyB';
  const n=p.confirm();
  assert.equal(n.source,'custom');
  assert.equal(key(n,'world.interact'),'KeyN');
  assert.equal(key(n,'move.forward'),'KeyW');
  assert.deepEqual(JSON.parse(storage.writes[0][1]),{specVersion,moduleVersion,schemaVersion,
    player:'test1',revision:1,bindings:[{id:'world.interact',index:0,code:'KeyN'}],slots:[]});
  assert.deepEqual(profile({storage}).snapshot(),n);
  assert.equal(apply(p,'world.interact','KeyF').source,'default');
  const conflict=p.remap('world.interact','KeyM');
  assert.equal(conflict.error,'conflict');
  assert.deepEqual(conflict.conflicts,[{code:'KeyM',requested:{id:'world.interact',index:0,code:'KeyM'},
    occupied:{id:'ui.map',index:0,code:'KeyM'}}]);
  const swapped=apply(p,'world.interact','KeyM',{swap:true});
  assert.equal(key(swapped,'ui.map'),'KeyF');
  assert.equal(key(swapped,'world.interact'),'KeyM');
  assert.deepEqual(profile({storage}).snapshot(),swapped);
  p.restore();
  assert.deepEqual(p.snapshot(),swapped);
  p.cancel();
  assert.equal(storage.writes.length,3);
  assert.deepEqual(p.restore().table,table);
  assert.equal(p.confirm().source,'default');
  assert.equal(profile({storage}).snapshot().revision,4);
});

test('保留 Esc、固定軸、焦點鍵、修飾鍵及方向選取。檢查停用動作和參數化組合',()=>{
  const storage=memory(), p=profile({storage});
  for(const [id,code,opts] of [
    ['world.interact','Escape',{swap:true}],['ui.back','KeyN'],['camera.look','KeyN'],
    ['camera.zoom','KeyN'],['ui.cursor','KeyN'],['move.sprint','KeyN'],['ui.wheel','KeyN'],
    ['world.interact','AltLeft+Digit1'],['world.interact','ArrowUp'],['move.forward','Ctrl+KeyQ'],
    ['unknown','KeyN'],['party.burst','Digit7'],['party.burst','AltLeft+Digit5'],
    ['party.burst','AltLeft+Digit1',{index:5}],['ui.map','KeyN',{swap:1}],['ui.map','KeyN',{index:'0'}]
  ]) assert.equal(p.remap(id,code,opts).ok,false,id+' '+code);
  assert.equal(storage.writes.length,0);
  const disabled=p.remap('world.interact','KeyO');
  assert.equal(disabled.conflicts[0].occupied.id,'ui.friends');
  assert.equal(p.remap('party.burst','AltLeft+Digit2').conflicts[0].occupied.slot,2);
  const result=apply(p,'party.burst','AltLeft+Digit2',{swap:true});
  assert.equal(key(result,'party.burst',1),'AltLeft+Digit1');
  assert.equal(key(result,'party.select',0),'Digit1');
  const saved=JSON.parse(storage.writes[0][1]);
  assert.deepEqual(saved.bindings.map(b=>b.slot),[1,2]);
  assert.deepEqual(profile({storage}).snapshot(),result);
  assert.equal(key(apply(p,'move.sprint','KeyN',{index:1}),'move.sprint',1),'KeyN');
});

test('舊版 23 鍵全數核對。17 個裸鍵衝突，空槽照查，Alt 組合不冒充裸鍵',()=>{
  const p=profile();
  const keys=[...'123456789ZXCVBNRTYUGHLP'], collisions=[], free=[];
  for(const k of keys){
    const choices=[k,...keys.filter(x=>x!==k).slice(0,2)];
    const v=p.previewLegacy(raw(choices,[null,1,2]));
    const conflict=v.conflicts.find(c=>c.requested.id==='skill.slot' && c.requested.slot===1);
    (conflict?collisions:free).push(k);
    assert.equal(v.slots[0].skill,null);
    assert.equal(v.slots[0].key,k);
    if(conflict) assert.notEqual(conflict.occupied.id,'party.burst');
  }
  assert.deepEqual(collisions,[...'12345ZXCVBRTYUGLP']);
  assert.deepEqual(free,[...'6789NH']);
});

test('三格預覽先解衝突，匯入只寫玩家副本，別名與技能順序重開後保留',()=>{
  const storage=memory(), p=profile({storage});
  const before=storage.data.get(old);
  const conflict=p.previewLegacy(before);
  assert.equal(conflict.error,'conflict');
  assert.equal(conflict.conflicts.length,3);
  assert.ok(conflict.conflicts.every(c=>c.occupied.id==='party.select'));
  assert.equal(p.confirm().error,'no-preview');
  const data=raw(['1','Z','C'],[2,null,0]);
  const preview=p.previewLegacy(data,replacements);
  assert.equal(preview.ok,true);
  assert.equal(preview.source,'legacy');
  assert.deepEqual(preview.slots.map(s=>s.skill),[2,null,0]);
  assert.deepEqual(preview.slots[0].aliases,['Digit6','Numpad6']);
  assert.equal(storage.writes.length,0);
  assert.equal(p.cancel().source,'default');
  p.previewLegacy(data,replacements);
  const active=p.confirm();
  assert.deepEqual(active.slots,preview.slots);
  assert.deepEqual(profile({storage}).snapshot(),active);
  assert.equal(storage.data.get(old),before);
  assert.ok(!storage.gets.includes(old));
  assert.equal(storage.writes.length,1);
  assert.equal(storage.writes[0][0].startsWith('sao.input.desktop.v1/'),true);
  assert.equal(p.remap('world.interact','Numpad7').conflicts[0].occupied.skill,null);
  const swapped=apply(p,'world.interact','Numpad7',{swap:true});
  assert.equal(key(swapped,'world.interact'),'Numpad7');
  assert.equal(swapped.slots[1].code,'KeyF');
  assert.deepEqual(swapped.slots[1].aliases,['KeyF']);
  assert.deepEqual(profile({storage}).snapshot(),swapped);
  p.restore();
  p.confirm();
  assert.equal(storage.data.get(old),before);
  assert.equal(profile({storage}).snapshot().slots.length,0);
});

test('舊槽中的 NumPad 別名也保留。取消後舊設定不變',()=>{
  const p=profile();
  apply(p,'world.interact','Numpad6');
  const v=p.previewLegacy(raw(),replacements);
  assert.equal(v.error,'conflict');
  assert.deepEqual(v.conflicts.map(c=>c.code),['Numpad6']);
  assert.equal(p.cancel().slots.length,0);
  assert.equal(p.previewLegacy(raw(),{codes:['Digit8','Numpad8','Digit9']}).error,'conflict');
});

test('舊資料驗證鍵名、技能、欄位及格式，舊檔改動後拒絕確認',()=>{
  const storage=memory();
  let simulated=raw();
  const p=profile({storage,readLegacy:()=>simulated});
  for(const input of [null,undefined,'','{','[]','{}','null',JSON.stringify({...JSON.parse(raw()),version:2}),
    raw(['1','2','3'],[0,0,1]),raw(['1','2','3'],[-1,0,1]),raw(['1','2','3'],['1',0,2]),
    raw(['A','2','3']),raw(['1','2']),raw(['1','1','2']),raw(['1','v','U'])]){
    assert.equal(p.previewLegacy(input,replacements).ok,false);
    assert.equal(p.confirm().error,'no-preview');
  }
  assert.match(p.previewLegacy(raw(['x','x','x'],[0,0,4])).error,/legacy.keys, legacy.slots/);
  for(const codes of [['KeyN'],[1,2,3],['KeyN','Escape','KeyH'],null]) {
    assert.equal(p.previewLegacy(raw(),{codes}).ok,false);
  }
  p.previewLegacy(simulated,replacements);
  simulated=raw(['6','7','8']);
  assert.equal(p.confirm().error,'legacy.stale');
  assert.deepEqual(p.snapshot().slots,[]);
  assert.equal(storage.writes.length,0);
});

test('玩家切換、訪客與不同身份誤讀保護。訪客不觸碰任何儲存',()=>{
  const storage=memory(), a=profile({storage}), b=profile({storage,player:'測試二'});
  apply(a);
  apply(b,'world.interact','KeyH');
  assert.equal(key(profile({storage}).snapshot(),'world.interact'),'KeyN');
  assert.equal(key(profile({storage,player:'測試二'}).snapshot(),'world.interact'),'KeyH');
  const guest=profile({player:null,storage:new Proxy({}, {get(){assert.fail('guest must not access storage');}})});
  const now=apply(guest);
  assert.equal(now.persistent,false);
  assert.equal(now.warning,'guest');
  assert.ok(now.ok);
  for(const player of ['',42,'  ',' user'])assert.equal(profile({storage,player}).snapshot().error,'player');
  assert.equal(storage.writes.length,2);
  storage.data.set(storage.writes[1][0],storage.writes[0][1]);
  assert.equal(profile({storage,player:'測試二'}).snapshot().error,'settings.player');
});

test('舊分頁不能覆蓋新資料或已刪除的版本，同步比對寫入可拒絕競爭',()=>{
  const storage=memory();
  const a=profile({storage}), b=profile({storage});
  previewOk(b);
  apply(a,'world.interact','KeyH');
  assert.equal(b.confirm().error,'storage.stale');
  assert.equal(storage.writes.length,1);
  const c=profile({storage});
  storage.data.delete(storage.writes[0][0]);
  previewOk(c);
  assert.equal(c.confirm().error,'storage.stale');
  const other=memory();
  other.compareAndSet=(k,prev,next)=>{
    assert.equal(prev,null);
    assert.equal(JSON.parse(next).revision,1);
    other.data.set(k,storage.writes[0][1]);
    return false;
  };
  const d=profile({storage:other});
  previewOk(d);
  assert.equal(d.confirm().error,'storage.stale');
  assert.equal(other.writes.length,0);
  assert.equal(key(profile({storage:other}).snapshot(),'world.interact'),'KeyH');
});

test('唯讀、無聲寫入失敗和拒讀時狀態明確，重開不宣稱保存成功',()=>{
  for(const fail of [true,false]){
    const storage=memory();
    const p=profile({storage});
    const initial=apply(p);
    storage.setItem=()=>{if(fail)throw Error('read only');};
    const view=apply(p,'world.interact','KeyH');
    assert.equal(view.warning,'session-only');
    assert.equal(view.persistent,false);
    assert.equal(key(view,'world.interact'),'KeyH');
    assert.deepEqual(profile({storage}).snapshot(),initial);
  }
  const disabled=profile({storage:{getItem(){throw Error('denied');}}});
  assert.equal(disabled.snapshot().source,'fallback');
  assert.equal(disabled.snapshot().error,'storage.read');
  assert.equal(disabled.remap('ui.map','KeyN').ok,false);
  assert.equal(disabled.confirm().ok,false);
});

test('版本不合、損毀與非法欄位一律停用新設定，不嘗試修寫',()=>{
  const storage=memory();
  apply(profile({storage}));
  const [name,json]=storage.writes[0];
  const valid=JSON.parse(json);
  const invalid=['{','null','[]','', ...[
    {player:'someone'}, {specVersion:'?'} ,{moduleVersion:'?'},{schemaVersion:'?'},{revision:0},{other:1},
    {bindings:[{id:'world.interact',code:'KeyM',index:0}]},
    {bindings:[{id:'party.select',slot:4,index:0,code:'KeyN'}]},
    {bindings:[{id:'world.interact',code:'KeyN',index:0,extra:1}]},
    {bindings:[null]}, {bindings:[...valid.bindings,...valid.bindings]},
    {bindings:[{id:'ui.back',code:'KeyN',index:0}]},
    {slots:[{id:'skill.slot'}]},
  ].map(changes=>JSON.stringify({...valid,...changes}))];
  for(const data of invalid){
    storage.data.set(name,data);
    const p=profile({storage});
    const result=p.snapshot();
    assert.equal(result.ok,false,data);
    assert.equal(result.source,'fallback');
    assert.equal(result.table,null);
    assert.equal(p.restore().ok,false);
    assert.equal(storage.data.get(name),data);
  }
  assert.equal(storage.writes.length,1);
});

test('鍵表結構、組合、重複與提示在入口先拒絕',()=>{
  for(const mutate of [
    t=>{t.specVersion='bad';}, t=>{t.actions[0].id=t.actions[1].id;},
    t=>{t.actions[0].bindings[0].code='KeyA';}, t=>{t.actions.pop();},
    t=>{t.actions[0].hint.en='';},t=>{t.extensions.pop();},
    t=>{t.actions.find(a=>a.id==='party.burst').bindings[0].code='KeyA';},
    t=>{t.extensions[0].via=t.extensions[1].via;},
    t=>{t.actions.find(a=>a.id==='ui.back').bindings[0].code='KeyN';}
  ]){
    const bad=structuredClone(table);
    mutate(bad);
    const storage=memory();
    const state=profile({table:bad,storage}).snapshot();
    assert.equal(state.ok,false);
    assert.equal(state.source,'fallback');
    assert.equal(state.table,null);
    assert.equal(storage.gets.length,0);
  }
});

test('明示無效選項時前一筆預覽不能意外生效',()=>{
  const p=profile();
  for(const options of [null,'swap',[],{invalid:true}]){
    previewOk(p);
    assert.equal(p.remap('world.interact','KeyH',options).error,'options');
    assert.equal(p.confirm().error,'no-preview');
    previewOk(p);
    assert.equal(p.previewLegacy(raw(),options).error,'options');
    assert.equal(p.confirm().error,'no-preview');
  }
  assert.deepEqual(p.snapshot().table,table);
});

test('與同版 001 原始讀檔器逐槽比對 23 個鍵及 34 組有效技能排列',()=>{
  const source=readFileSync(new URL('../../../demos/floor-001/palette.js',import.meta.url),'utf8');
  const stop=source.indexOf('function label(id)');
  assert.ok(stop>0);
  // 不啟動原頁，只載入原始鍵表、JSON 驗證及 readSlot。原始寫入即使被 try/catch 吞掉也會計次。
  const read=new Script(source.slice(0,stop).replace(/^export /mg,'')+'\n({readSlot,allowed,keys,slots})');
  function original(data){
    const gets=[], writes=[];
    const frame=read.runInNewContext({localStorage:{
      getItem(name){gets.push(name);return data;},
      setItem(...args){writes.push(args);}
    }});
    assert.deepEqual(gets,[old]);
    assert.deepEqual(writes,[]);
    return frame;
  }
  const p=profile(), allowed=[...original(null).allowed];
  assert.equal(allowed.length,23);
  function check(data){
    const oldTable=original(data);
    const preview=p.previewLegacy(data);
    assert.equal(preview.slots.length,3);
    assert.deepEqual(preview.slots.map(s=>s.key),[...oldTable.keys]);
    assert.deepEqual(preview.slots.map(s=>s.skill),[...oldTable.slots]);
    for(const row of preview.slots){
      for(const code of row.aliases) assert.equal(oldTable.readSlot(code),row.skill);
    }
    p.cancel();
  }
  for(const first of allowed)check(raw([first,...allowed.filter(key=>key!==first).slice(0,2)],[2,null,1]));
  let valid=0;
  const ids=[null,0,1,2];
  for(const a of ids)for(const b of ids)for(const c of ids){
    const slots=[a,b,c], assigned=slots.filter(id=>id!==null);
    const data=raw(['6','7','8'],slots);
    if(new Set(assigned).size===assigned.length){
      check(data);
      valid++;
    } else assert.equal(p.previewLegacy(data).error,'legacy.slots');
  }
  assert.equal(valid,34);
});

test('技能欄改選和互換保持技能位置，驗證存檔先拒絕跨格別名碰撞',()=>{
  const storage=memory(), p=profile({storage});
  assert.equal(p.previewLegacy(raw(),replacements).ok,true);
  p.confirm();
  const result=apply(p,'skill.slot','Digit7',{swap:true});
  assert.deepEqual(result.slots.map(b=>b.code),['Digit7','Digit6','Digit8']);
  assert.deepEqual(result.slots.map(b=>b.skill),[0,1,2]);
  assert.deepEqual(profile({storage}).snapshot(),result);
  const [name,json]=storage.writes.at(-1);
  for(const mutate of [
    d=>d.slots[1].code='Numpad7',
    d=>d.slots[1].code='KeyM',
    d=>d.slots[1].key='1',
    d=>d.slots[1].skill=2,
    d=>d.slots[1].slot=1,
    d=>d.slots[1].id='ability',
    d=>d.slots[1].aliases=['Digit5'],
  ]){
    const corrupted=JSON.parse(json);
    mutate(corrupted);
    storage.data.set(name,JSON.stringify(corrupted));
    assert.equal(profile({storage}).snapshot().source,'fallback');
  }
  assert.equal(storage.writes.length,2);
});

test('確認時讀不到舊檔或候選設定要停止，寫入後若有其他版本則不宣稱成功',()=>{
  const storage=memory();
  const unavailable=profile({storage,readLegacy(){throw Error('private');}});
  assert.ok(unavailable.previewLegacy(raw(),replacements).ok);
  assert.equal(unavailable.confirm().error,'legacy.read');
  const p=profile({storage});
  previewOk(p);
  const read=storage.getItem;
  storage.getItem=()=>{throw Error('denied');};
  assert.equal(p.confirm().error,'storage.read');
  assert.equal(storage.writes.length,0);
  storage.getItem=read;
  storage.setItem=name=>storage.data.set(name,'raced');
  previewOk(p);
  assert.equal(p.confirm().error,'storage.stale');
  assert.equal(p.snapshot().source,'default');
});
