// SPDX-License-Identifier: MIT
// ai_assisted: true · human_reviewed: false
import {defaults} from './bindings.mjs';
export const specVersion = 'RFC-0004-v0.8';
export const moduleVersion = '1.0.0';
export const schemaVersion = '1.0.0';
const versions = {specVersion, moduleVersion, schemaVersion};
export const oldKeys = '123456789ZXCVBNRTYUGHLP';
const ordinary = /^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9]|Space|Mouse[012])$/;
const chord = /^AltLeft\+Digit[1-4]$/;
const fixed = new Set(['MouseMove','Wheel','Escape','ControlLeft','AltLeft','ShiftLeft','Tab','Enter','F1','F2']);
const copy = value => JSON.parse(JSON.stringify(value));
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonempty = v => typeof v === 'string' && v.trim().length > 0;
const fields = (record,names) => object(record) && Object.keys(record).length===names.length &&
  names.every(name=>Object.hasOwn(record,name));
function requireThat(condition,message) { if (!condition) throw new Error(message); }

function checkTable(t) {
  requireThat(t?.specVersion===specVersion && t.status==='draft','specVersion/status');
  requireThat(Array.isArray(t.actions) && t.actions.length===38 &&
    Array.isArray(t.extensions) && t.extensions.length===4,'actions/extensions');
  const ids=new Set(), keys=new Set(), directions=new Set();
  for(const [kind,list] of [['actions',t.actions],['extensions',t.extensions]]){
    for(const [i,a] of list.entries()){
      const path=kind+'['+i+']';
      requireThat(nonempty(a?.id) && !ids.has(a.id) && a.id!=='skill.slot',path+'.id');
      ids.add(a.id);
      requireThat(nonempty(a.hint?.['zh-TW']) && nonempty(a.hint?.en),path+'.hint');
      if(kind==='extensions'){
        requireThat(a.test==='wheel/'+a.id && /^Arrow(Left|Right|Up|Down)$/.test(a.via) &&
          !directions.has(a.via) && !a.bindings,path+'.via');
        directions.add(a.via);
        continue;
      }
      requireThat(a.test==='binding/'+a.id && ['hold','press','context','release','axis','tap-hold','chord'].includes(a.mode),path+'.mode');
      requireThat(a.remappable===(a.id!=='ui.back' && a.mode!=='axis'),path+'.remappable');
      const requires=a.id==='ui.coop'?'floor100':['ui.chat','ui.friends'].includes(a.id)?'onlineOnlyOn100':'supported';
      requireThat(a.requires===requires,path+'.requires');
      const count=a.id==='move.sprint'?2:['party.select','party.burst'].includes(a.id)?4:1;
      requireThat(Array.isArray(a.bindings) && a.bindings.length===count,path+'.bindings');
      for(const [index,b] of a.bindings.entries()){
        const at=path+'.bindings['+index+']';
        const slot=a.id==='party.guest'?5:a.id.startsWith('party.')?index+1:undefined;
        requireThat(fields(b,slot===undefined?['code']:['code','slot']) && b.slot===slot,at+'.slot');
        const valid=a.mode==='chord'?chord.test(b.code):ordinary.test(b.code)||fixed.has(b.code);
        requireThat(nonempty(b.code) && valid && !keys.has(b.code),at+'.code');
        keys.add(b.code);
      }
    }
  }
  for(const [id,code] of [['ui.back','Escape'],['camera.look','MouseMove'],['camera.zoom','Wheel'],
    ['ui.wheel','Tab'],['ui.cursor','AltLeft'],['move.pace','ControlLeft'],['move.sprint','ShiftLeft']]){
    requireThat(t.actions.some(a=>a.id===id&&a.bindings.some(b=>b.code===code)),id+'.code');
  }
  requireThat(keys.size===45,'bindings.length');
}

// 只有匯入舊技能欄時，數字列和數字鍵盤才共用一格。新角色切換預設不含別名。
function aliases(code){
  const digit=/^(?:Numpad|Digit)([0-9])$/.exec(code);
  return digit ? ['Digit'+digit[1],'Numpad'+digit[1]] : [code];
}
function legacy(raw,codes){
  requireThat(typeof raw==='string','legacy.raw');
  let palette;
  try { palette=JSON.parse(raw); } catch { throw new Error('legacy.json'); }
  requireThat(fields(palette,['keys','slots']),'legacy.format');
  const {keys,slots}=palette;
  const errors=[];
  if(!Array.isArray(keys) || keys.length!==3 || new Set(keys).size!==3 ||
     keys.some(k=>typeof k!=='string' || k.length!==1 || !oldKeys.includes(k))) errors.push('legacy.keys');
  if(!Array.isArray(slots) || slots.length!==3 || slots.some(n=>n!==null && ![0,1,2].includes(n)) ||
     new Set(slots.filter(n=>n!==null)).size!==slots.filter(n=>n!==null).length) errors.push('legacy.slots');
  requireThat(!errors.length,errors.join(', '));
  if(codes!==undefined) requireThat(Array.isArray(codes) && codes.length===3,'legacy.codes');
  return keys.map((key,index)=>{
    const code=codes===undefined ? (/[1-9]/.test(key)?'Digit':'Key')+key : codes[index];
    requireThat(nonempty(code) && ordinary.test(code),'legacy.codes['+index+']');
    return {id:'skill.slot',slot:index+1,skill:slots[index],key,code,aliases:aliases(code)};
  });
}

function controls(state){
  const out=[];
  for(const {id,bindings} of state.table.actions){
    bindings.forEach((b,index)=>out.push({id,index,...b}));
  }
  state.slots.forEach((b,index)=>out.push({...b,index}));
  return out;
}
const codesOf = b=>b.aliases ?? [b.code];
const same = (a,b)=>a.id===b.id && a.index===b.index;
function overlaps(state,requested){
  const entries=controls(state);
  // 將本次要求改鍵的欄位排到最後，方便 UI 一致列出請求方與原占用方。
  if(requested) entries.sort((a,b)=>Number(same(a,requested))-Number(same(b,requested)));
  const index=new Map(), conflicts=[];
  for(const row of entries){
    for(const code of codesOf(row)){
      if(index.has(code)) conflicts.push({code,requested:row,occupied:index.get(code)});
      else index.set(code,row);
    }
  }
  return conflicts;
}
function assign(state,id,index,code){
  requireThat(Number.isInteger(index) && index>=0,'index');
  requireThat(nonempty(code),'code');
  if(id==='skill.slot'){
    requireThat(index<state.slots.length && ordinary.test(code),'skill.slot.code');
    Object.assign(state.slots[index],{code,aliases:aliases(code)});
    return;
  }
  const action=state.table.actions.find(a=>a.id===id);
  requireThat(action && index<action.bindings.length,'id/index');
  const binding=action.bindings[index];
  if(binding.code===code)return;
  requireThat(action.remappable && !fixed.has(binding.code),'reserved');
  requireThat(action.mode==='chord'?chord.test(code):ordinary.test(code),'code');
  binding.code=code;
}

// 僅持久化綁定差異與舊欄位副本，版本、槽位和鍵碼分別核對，提示與其他行為一律由預設表提供。
function changes(base,table){
  const out=[];
  table.actions.forEach((a,i)=>a.bindings.forEach((b,index)=>{
    if(base.actions[i].bindings[index].code!==b.code) out.push({id:a.id,index,...b});
  }));
  return out;
}
function encode(base,state,player){
  const slots=state.slots.map(({id,slot,skill,key,code})=>({id,slot,skill,key,code}));
  return JSON.stringify({...versions,player,revision:state.revision,bindings:changes(base,state.table),slots});
}
function decode(raw,base,player){
  let doc;
  try { doc=JSON.parse(raw); } catch { throw new Error('settings.json'); }
  requireThat(fields(doc,[...Object.keys(versions),'player','revision','bindings','slots']),'settings.format');
  for(const [name,value] of Object.entries(versions)){
    requireThat(doc[name]===value,name);
  }
  requireThat(doc.player===player,'settings.player');
  requireThat(Number.isSafeInteger(doc.revision) && doc.revision>0,'settings.revision');
  requireThat(Array.isArray(doc.bindings) && doc.bindings.length<=45,'settings.bindings');
  requireThat(Array.isArray(doc.slots) && [0,3].includes(doc.slots.length),'settings.slots');
  const state={table:copy(base),slots:[],revision:doc.revision};
  const seen=new Set();
  for(const b of doc.bindings){
    const action=base.actions.find(a=>a.id===b?.id);
    const initial=action?.bindings[b?.index];
    requireThat(initial && fields(b,initial.slot===undefined?['id','index','code']:['id','index','code','slot']) &&
      b.slot===initial.slot && b.code!==initial.code,'settings.binding');
    requireThat(!seen.has(initial),'settings.duplicate');
    seen.add(initial);
    assign(state,b.id,b.index,b.code);
  }
  if(doc.slots.length){
    for(const [i,b] of doc.slots.entries()) requireThat(fields(b,['id','slot','skill','key','code']) &&
      b.id==='skill.slot' && b.slot===i+1,'settings.slot');
    state.slots=legacy(JSON.stringify({keys:doc.slots.map(b=>b.key),slots:doc.slots.map(b=>b.skill)}),
      doc.slots.map(b=>b.code));
  }
  requireThat(!overlaps(state).length,'settings.collision');
  return state;
}

export function createSettings({table=defaults,player=null,storage,readLegacy}={}){
  let base,active,pending,raw=null,failure=null,warning=null,key=null;
  try {
    checkTable(table);
    base=copy(table);
    requireThat(player===null || (nonempty(player) && player===player.trim() && player.length<=128),'player');
    requireThat(readLegacy===undefined || typeof readLegacy==='function','readLegacy');
    if(player!==null && storage!=null){
      key='sao.input.desktop.v1/'+encodeURIComponent(player);
      try { raw=storage.getItem(key); } catch { throw new Error('storage.read'); }
      requireThat(raw===null || typeof raw==='string','storage.read');
    } else warning=player===null?'guest':'session-only';
    active=raw===null?{table:copy(base),slots:[],revision:0}:decode(raw,base,player);
  } catch(error){ failure=error.message; }

  function result(state,error=null,conflicts=[],preview=false){
    const source=!state?'fallback':state.slots.length?'legacy':changes(base,state.table).length?'custom':'default';
    return copy({...versions,ok:!error,source,table:state?.table??null,slots:state?.slots??[],
      revision:state?.revision??0,persistent:!warning && !failure && key!==null,
      warning,error,conflicts,preview});
  }
  function snapshot(){ return result(active,failure); }
  function cancel(){ pending=null; return snapshot(); }
  function stage(operation,legacyRaw){
    pending=null;
    if(failure)return snapshot();
    const draft=copy(active);
    try{
      const requested=operation(draft);
      const conflicts=overlaps(draft,requested);
      if(conflicts.length)return result(draft,'conflict',conflicts,true);
      pending={draft,legacyRaw};
      return result(draft,null,[],true);
    }catch(error){ return result(active,error.message,[],true); }
  }
  function remap(id,code,options={}){
    return stage(state=>{
      requireThat(object(options) && Object.keys(options).every(k=>['index','swap'].includes(k)),'options');
      const {index=0,swap=false}=options;
      requireThat(typeof swap==='boolean','swap');
      const entries=controls(state), requested=entries.find(e=>same(e,{id,index}));
      requireThat(requested,'id/index');
      assign(state,id,index,code);
      if(swap){
        const other=entries.find(e=>!same(e,requested) && codesOf(e).includes(code));
        if(other)assign(state,other.id,other.index,requested.code);
      }
      return requested;
    });
  }
  function previewLegacy(value,options={}){
    return stage(state=>{
      requireThat(object(options) && Object.keys(options).every(k=>k==='codes'),'options');
      state.slots=legacy(value,options.codes);
    },value);
  }
  function configureSlots(keys,slots){
    return stage(state=>{
      // This is an explicit local edit, so there is no imported file to re-read.
      state.slots=legacy(JSON.stringify({keys,slots}));
    });
  }
  function restore(){
    return stage(state=>{state.table=copy(base);state.slots=[];});
  }
  function confirm(){
    if(failure)return snapshot();
    if(!pending)return result(active,'no-preview');
    const {draft,legacyRaw}=pending;
    pending=null;
    if(legacyRaw!==undefined && readLegacy){
      try { if(readLegacy()!==legacyRaw)return result(active,'legacy.stale'); }
      catch { return result(active,'legacy.read'); }
    }
    if(!Number.isSafeInteger(draft.revision+1))return result(active,'settings.revision');
    draft.revision++;
    if(key!==null){
      const next=encode(base,draft,player);
      let current;
      try { current=storage.getItem(key); } catch { return result(active,'storage.read'); }
      if(current!==raw)return result(active,'storage.stale');
      try{
        if(typeof storage.compareAndSet==='function'){
          const changed=storage.compareAndSet(key,raw,next);
          if(changed!==true)return result(active,'storage.stale');
        } else storage.setItem(key,next);
      }catch{
        warning='session-only';
        active=draft;
        return snapshot();
      }
      try { current=storage.getItem(key); } catch { return result(active,'storage.read'); }
      if(current!==next){
        if(current!==raw)return result(active,'storage.stale');
        warning='session-only';
      } else {
        raw=next;
        warning=null;
      }
    }
    active=draft;
    return snapshot();
  }
  return {snapshot,remap,previewLegacy,configureSlots,restore,confirm,cancel};
}
