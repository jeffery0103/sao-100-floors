// The shared touch interface (docs/shared/aincrad-hud, issue #355) in front of our own pages. Its files are only loaded here.
// What fits and what does not: floors/floor-024/system-modules.md.
import { createHud, createPages } from './hud.js';

const folder = '../../shared/aincrad-hud/';
const raised = 1; // seconds a guard from the wheel stays up, because the wheel cannot be held

async function load() {
  const [{createTouchHud},{createActionBridge}] = await Promise.all(['hud.js','action-bridge.js'].map(file => import(folder+file)));
  await new Promise((done,fail) => document.head.append(Object.assign(document.createElement('link'),
    {rel:'stylesheet',href:folder+'hud.css',onload:done,onerror:() => fail(Error('hud.css'))})));
  return {createTouchHud,createActionBridge};
}

// Takes the actions of the shared bridge and passes them on in the words of actions.js.
export function translate(send, fighting) {
  let guard = 0;
  return {
    dispatch(event) {
      const {id,phase} = event;
      if (id === 'ui.wheel') return 'accepted';
      if (id === 'combat.parry') { guard = raised; return send({id,phase:'start'}); }
      if (id !== 'move.sprint' || phase === 'stop') return send(event);
      // Tapped it dodges, held it runs. In a fight nobody runs, and a second press would dodge again.
      if (phase === 'tap') return send({id,phase:'fire'});
      return fighting() ? 'unsupported' : send({id,phase:'start'});
    },
    tick(dt) { if (guard && !(guard = Math.max(0,guard-dt))) send({id:'combat.parry',phase:'stop'}); },
    reset() { guard = 0; }
  };
}

export async function createSharedHud(canvas, parts = load) {
  let shared;
  try { shared = await parts(); }
  catch (error) {
    console.warn('aincrad-hud',error);
    const own = createHud(canvas), note = '共用介面沒有載入，改用本層的介面';
    return {...own,render:next => own.render({...next,message:[note,next.message].filter(Boolean).join('\n')})};
  }
  document.documentElement.dataset.hud = 'shared';
  document.querySelector('meta[name=viewport]').content = 'width=device-width,initial-scale=1,user-scalable=no,viewport-fit=cover';
  let target, fighting = false, storage = null;
  try { storage = localStorage; } catch {}
  const words = translate(event => target?.dispatch(event) ?? 'rejected',() => fighting);
  const bridge = shared.createActionBridge({dispatch:words.dispatch,reset(reason) { words.reset(); target?.reset(reason); }});
  const touch = shared.createTouchHud({bridge,storage});
  const pages = createPages(canvas,() => bridge.send({type:'reset',reason:'panel'}));
  // A part is only built again when it has changed, because that replaces its buttons.
  const shown = {};
  function show(part, value, draw) {
    const next = JSON.stringify(value);
    if (shown[part] === next) return;
    shown[part] = next;
    draw(value);
  }
  return {
    ...pages,
    connect(next) { target = next; pages.connect(next); },
    tick(dt) { pages.tick(dt); words.tick(dt); },
    setMinimap:touch.setMinimap,
    // The group photo buttons place themselves (fixed, see index.html); P reaches it through the actions.
    setPhoto(desk, phone) { document.body.append(desk,phone); },
    render(next) {
      const state = pages.render(next), list = state.combat?.ready && state.combat.skills || [];
      fighting = Boolean(state.combat?.ready);
      // Two buttons and the wheel for four skills. Seconds and energy stand in the second line of a label.
      const skill = (slot, more) => list.filter(s => s.slot === slot).map(({name,left,seconds,locked,full}) =>
        ({...more,label:[name,locked ? '未學' : left ? seconds+' 秒' : full < 1 ? Math.floor(full*100)+'%' : '']}))[0];
      show('skills',[skill('main',{id:'main'}),skill('burst',{id:'burst'})],touch.setSkills);
      show('wheel',[skill('guard',{dir:'up',id:'combat.parry'}),skill('dash',{dir:'right',id:'combat.dash'}),
        {dir:'left',id:'ui.map',label:['地圖','']},{dir:'down',id:'ui.character',label:['技能書','']}].filter(Boolean),touch.setWheel);
      show('prompt',state.prompt ?? null,prompt => {
        touch.clearInteract();
        if (prompt) touch.registerInteract({id:prompt.target,label:[prompt.label,''],icon:'hand'});
      });
      show('party',state.party,party => touch.setParty(party.map(({slot,id,name,active}) => ({slot,id,label:[name,''],active}))));
      show('minimap',state.minimap !== false,touch.showMinimap);
      // The floor has no hit points yet, so the bar stays away until state.hp = {now,max} comes.
      show('hp',state.hp ?? null,hp => {
        touch.el.classList.toggle('no-hp',!hp);
        if (hp) touch.setHp(hp.now,hp.max);
      });
    }
  };
}
