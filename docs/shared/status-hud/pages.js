// Two menu pages every floor has: the bag (tabs, sort, list, detail, quick slots) and the quest log. They return a node
// for any panel, such as the body of docs/shared/aincrad-ui/menu.js. Events go out through `send`:
// menu.tab, menu.sort, menu.select, menu.use, menu.drop, menu.slot.

export const PAGE_LABELS = {tabs:'分類',sort:'排序',use:'使用',dropOne:'丟棄 1 個',dropAll:'全部丟棄',confirm:'確定：',
  actions:'操作',setQuick:'設為快捷',quick:'快捷欄（拖曳或點選後設定）',quickPrefix:'　快捷 ',grip:'拖到快捷欄',
  objective:'目前目標',none:'（目前沒有）'};

export function createMenuPages({send, icon = () => null, document: doc = globalThis.document, labels = {}} = {}) {
  const L = {...PAGE_LABELS,...labels};
  const make = (tag, label, props = {}) => Object.assign(doc.createElement(tag),{textContent:label,...props});
  const button = (label, action, props = {}) => make('button',label,{type:'button',onclick:action,...props});
  const group = (label, ...nodes) => { const box = make('div','',{role:'group'}); box.setAttribute('aria-label',label); box.append(...nodes); return box; };
  const stamp = (node, id) => { const mark = id && icon(id); if (mark) node.prepend(mark); };
  const slot = (number, item) => send({id:'menu.slot',slot:number,item});
  let drag = null;
  // Dragging the handle of a consumable onto a quick slot; a plain tap on a slot with the piece selected does the same.
  function grab(handle, id) {
    handle.onpointerdown = e => {
      drag = {id,over:null};
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    };
    handle.onpointermove = e => {
      if (!drag) return;
      const hit = doc.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]');
      if (hit !== drag.over) { drag.over?.classList.remove('over'); hit?.classList.add('over'); drag.over = hit ?? null; }
    };
    const end = e => {
      if (!drag) return;
      const {over} = drag;
      over?.classList.remove('over');
      if (e.type === 'pointerup' && over) slot(Number(over.dataset.slot),drag.id);
      drag = null;
    };
    handle.onpointerup = handle.onpointercancel = end;
  }
  function bag({tabs,sorts,list,selected,slots,empty,sort,tab}) {
    const box = make('div','',{className:'mbag'});
    const tabRow = group(L.tabs,...tabs.map(t => button(t.name+' '+t.count,() => send({id:'menu.tab',tab:t.id}),{className:'mtab'})));
    tabs.forEach((t,i) => { tabRow.children[i].dataset.tab = t.id; tabRow.children[i].setAttribute('aria-pressed',String(t.id === tab)); });
    const sortRow = group(L.sort,make('span',L.sort),...sorts.map(s => button(s.name,() => send({id:'menu.sort',sort:s.id}),{className:'msort'})));
    sorts.forEach((s,i) => sortRow.children[i+1].setAttribute('aria-pressed',String(s.id === sort)));
    const rows = make('div','',{className:'mlist'});
    if (!list.length) rows.append(make('p',empty));
    for (const item of list) {
      const row = make('div','',{className:'mitem'});
      const pick = button('',() => send({id:'menu.select',item:item.id}),{className:'mpick'});
      pick.dataset.item = item.id;
      pick.setAttribute('aria-pressed',String(item.id === selected?.id));
      pick.append(make('span',item.name),make('i','×'+item.count+(item.slot ? L.quickPrefix+item.slot : '')));
      stamp(pick,item.id);
      if (item.drag) { const grip = make('span','⠿',{className:'grip',title:L.grip}); grab(grip,item.id); row.append(grip); }
      row.append(pick);
      rows.append(row);
    }
    const detail = make('div','',{className:'mdetail'});
    if (selected) {
      const facts = make('dl');
      for (const [k,v] of selected.facts ?? []) facts.append(make('dt',k),make('dd',v));
      const head = make('h3',selected.name+(selected.count > 1 || selected.use || selected.drop ? ' ×'+selected.count : ''));
      stamp(head,selected.id);
      detail.append(head,make('p',selected.text),facts);
      const acts = group(L.actions);
      if (selected.use) acts.append(button(L.use,() => send({id:'menu.use',item:selected.id}),{id:'menuUse'}));
      if (selected.drop) {
        acts.append(button(selected.confirm ? L.confirm+selected.confirm : L.dropOne,() => send({id:'menu.drop',item:selected.id}),{id:'menuDrop'}));
        if (selected.count > 1) acts.append(button(L.dropAll,() => send({id:'menu.drop',item:selected.id,all:true}),{id:'menuDropAll'}));
      }
      if (acts.children.length) detail.append(acts);
      if (selected.slotable) detail.append(group(L.setQuick,...slots.map(s => button(String(s.n),() => slot(s.n,selected.id),{className:'mset'}))));
    }
    const quick = group(L.quick,...slots.map(s => {
      const chip = button('',() => selected?.slotable && slot(s.n,selected.id),{className:'mslot'});
      chip.dataset.slot = s.n;
      chip.append(make('b',s.n+' · '+s.key),make('span',s.name+' ×'+s.count));
      stamp(chip,s.id);
      return chip;
    }));
    quick.className = 'mquick';
    box.append(tabRow,sortRow,rows,detail,quick);
    return box;
  }
  function log({objective,sections}) {
    const box = make('div','',{className:'mlog'});
    if (objective) box.append(make('h3',L.objective),make('p',objective));
    for (const s of sections) {
      box.append(make('h3',s.title));
      if (!s.rows.length) box.append(make('p',L.none,{className:'dim'}));
      for (const r of s.rows) {
        const row = make('div','',{className:'mentry'});
        row.append(make('b',r.title+(r.mark ? '　['+r.mark+']' : '')),make('p',r.text));
        box.append(row);
      }
    }
    return box;
  }
  return {bag,log};
}
