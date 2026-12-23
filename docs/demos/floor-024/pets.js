// Lost pets: the four commissions of floors/floor-024/quests/lost-pets.md. Talk to the one who lost it, follow the clues in order, come near slowly (running frightens it
// once) or use a lure, then walk it home; it follows and hands itself in. Afterwards it stays by the door and can be petted.
// The dialogue is the box the board and the shops use. No DOM and no Three.js here.
import { keys } from './store.js';
import { pets, ids, reach, lureReach, scare, chase } from './pet-data.js';
import { items as known } from './drops-data.js';

const names = id => known[id]?.[0] ?? id;
const night = h => h >= 17 || h < 5;
const wait = {night:'這件事要等天黑才好找，晚一點再來。',rain:'這件事要等下雨天才好找，等雨來了再說。'};
export const follow = {gap:2.2,walk:3.2,run:6.5}; // metres behind the player, speeds in m/s

// `ctx`: store, bag, wallet, sfx, say(text), hours(), rainy(), busy(). Positions of the player are scene metres.
export function createPets(ctx) {
  const {store,bag,wallet,sfx} = ctx;
  let saved = {}, screen = null, locked = false, warning = '', last = null, speed = 0, petted = {};
  const run = {}; // runtime positions of a pet in map metres: {x,y,mode}
  try {
    const raw = store?.getItem(keys.pets) ?? null;
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (data?.version !== 1 || typeof data.pets !== 'object') throw Error();
      for (const id of ids) if (data.pets[id]) saved[id] = data.pets[id];
    }
  } catch { locked = true; warning = '寵物委託紀錄無法讀取，已保留原資料'; }
  const save = () => {
    if (locked) return;
    try { store?.setItem(keys.pets,JSON.stringify({version:1,pets:saved})); } catch { warning = '本次尋找進度未保存'; }
  };
  const s = id => saved[id] ??= {state:'idle',clue:0,hide:0,fled:false};
  const state = id => saved[id]?.state ?? 'idle';
  const say = text => ctx.say?.(text);
  const fits = id => pets[id].when === 'any' || (pets[id].when === 'night' ? night(ctx.hours()) : Boolean(ctx.rainy?.()));
  const clues = id => state(id) === 'active' ? s(id).clue : 0;
  const ready = id => state(id) === 'active' && s(id).clue >= pets[id].clues.length;
  const hideAt = id => pets[id].hides[s(id).hide % pets[id].hides.length];
  const found = id => { s(id).state = 'found'; run[id] = {x:hideAt(id)[0],y:hideAt(id)[1],mode:'idle'}; save(); sfx?.play('quest-page'); };
  const page = (id, text, choices) => ({title:pets[id].title,text,note:'',chart:false,skip:true,next:'',choices});
  const leave = {label:'離開',to:'leave'};

  function askPage(id) {
    const p = pets[id], st = state(id);
    if (st === 'idle') {
      if (!fits(id)) return page(id,'「'+p.ask+'」\n\n'+wait[p.when],[leave]);
      return page(id,'「'+p.ask+'」\n\n報酬：'+p.reward+' Col（暫定）',[{label:'接下委託',to:'accept'},leave]);
    }
    const left = p.clues.length-s(id).clue;
    return page(id,'「'+p.ask+'」\n\n'+(left > 0 ? '線索 '+s(id).clue+'/'+p.clues.length+'，順著線索找。' : '線索都找到了，牠就在附近。慢慢靠近，奔跑會嚇到牠；也可以帶'+names(p.lure)+'。'),[leave]);
  }
  function choose(to) {
    if (screen === null) return false;
    if (to === 'leave') { screen = null; return true; }
    if (to === 'accept' && screen.page === 'ask' && state(screen.id) === 'idle' && fits(screen.id)) {
      const id = screen.id;
      Object.assign(s(id),{state:'active',clue:0,hide:0,fled:false}); save(); sfx?.play('quest-accept');
      screen = null; say('接下委託：'+pets[id].title);
      return true;
    }
    return false;
  }
  function open(name) {
    const [, verb, id] = name.split(':');
    if (!pets[id] || screen !== null || ctx.busy?.()) return false;
    if (verb === 'ask') { if (!['idle','active'].includes(state(id))) return false; screen = {page:'ask',id}; sfx?.play('quest-page'); return true; }
    if (verb === 'clue') {
      if (!(state(id) === 'active' && s(id).clue < pets[id].clues.length)) return false;
      const text = pets[id].clues[s(id).clue].text;
      s(id).clue += 1; save(); sfx?.play('quest-page');
      screen = {page:'text',id,text:text+(ready(id) ? '\n\n線索都找到了，附近就有牠。' : '')};
      return true;
    }
    if (verb === 'lure') {
      if (!ready(id) || !bag.count(pets[id].lure)) return false;
      bag.remove(pets[id].lure,1); found(id); say('用'+names(pets[id].lure)+'把牠引出來了，牠跟在你身後');
      return true;
    }
    if (verb === 'catch') {
      if (!ready(id)) return false;
      found(id); say('牠讓你抱起來了，牠跟在你身後，帶回給委託人');
      return true;
    }
    if (verb === 'pet') {
      if (state(id) !== 'done') return false;
      petted[id] = 2.5; sfx?.play('pickup-common'); say(pets[id].species === 'cat' ? '摸了摸牠，牠坐下喵了一聲' : '摸了摸牠，牠坐下汪了一聲');
      return true;
    }
    return false;
  }

  function deliver(id) {
    const st = s(id);
    st.state = 'done'; save();
    wallet.add(pets[id].reward); sfx?.play('quest-complete');
    run[id] = {x:pets[id].home[0],y:pets[id].home[1],mode:'idle'};
    say('「'+pets[id].done+'」　委託完成，得 '+pets[id].reward+' Col');
  }

  return {
    get opened() { return screen !== null; },
    get warning() { return warning; },
    ids,
    state,
    clues,
    get message() {
      const id = ids.find(i => state(i) === 'active' || state(i) === 'found');
      if (!id) return '';
      return state(id) === 'found' ? '委託：把牠帶回委託人身邊' : '委託：'+pets[id].title+(ready(id) ? '（牠就在附近）' : '（線索 '+s(id).clue+'/'+pets[id].clues.length+'）');
    },
    spots() {
      const out = [];
      for (const id of ids) {
        const p = pets[id], st = state(id);
        if (st === 'idle' || st === 'active') out.push({name:'pet:ask:'+id,center:p.at,reach:2.2,label:st === 'idle' ? '和失主交談' : '詢問尋找的進度'});
        if (st === 'active' && s(id).clue < p.clues.length) out.push({name:'pet:clue:'+id,center:p.clues[s(id).clue].at,reach:2,label:'查看線索'});
        if (ready(id)) {
          out.push({name:'pet:catch:'+id,center:hideAt(id),reach,label:'慢慢靠近，抱起牠'});
          if (bag.count(p.lure)) out.push({name:'pet:lure:'+id,center:hideAt(id),reach:lureReach,label:'用'+names(p.lure)+'引牠出來'});
        }
        if (st === 'done' && run[id]) out.push({name:'pet:pet:'+id,center:[run[id].x,run[id].y],reach:1.8,label:'摸摸牠'});
      }
      return out;
    },
    use:open,
    // Pets to draw: [{id,file,x,y,mode:'idle'|'walk'|'run'|'sit',yaw}] in map metres.
    visible() {
      const out = [];
      for (const id of ids) {
        const st = state(id), r = run[id];
        if (st === 'active' && ready(id)) out.push({id,file:pets[id].file,x:hideAt(id)[0],y:hideAt(id)[1],mode:'idle',yaw:r?.yaw ?? 0});
        else if ((st === 'found' || st === 'done') && r) out.push({id,file:pets[id].file,x:r.x,y:r.y,mode:petted[id] > 0 ? 'sit' : r.mode,yaw:r.yaw ?? 0});
        else if (st === 'done') out.push({id,file:pets[id].file,x:pets[id].home[0],y:pets[id].home[1],mode:'idle',yaw:0});
      }
      return out;
    },
    // `player`: scene position.
    update(dt, player, paused = false) {
      if (last && dt > 0) speed += (Math.hypot(player.x-last.x,player.z-last.z)/dt-speed)*Math.min(1,dt*8);
      last = {x:player.x,z:player.z};
      if (paused) return;
      const px = player.x, py = -player.z;
      for (const id of ids) {
        const st = state(id);
        if (petted[id] > 0) petted[id] -= dt;
        if (ready(id) && !s(id).fled) {
          const [hx,hy] = hideAt(id), d = Math.hypot(px-hx,py-hy);
          if (d < chase && speed > scare && d > reach*.5) { s(id).fled = true; s(id).hide = (s(id).hide+1)%pets[id].hides.length; save(); say('牠被你嚇了一跳，跑去附近另一個藏身處了'); }
        }
        if (st === 'found') {
          const r = run[id] ??= {x:px-follow.gap,y:py,mode:'idle'}, d = Math.hypot(px-r.x,py-r.y);
          if (Math.hypot(pets[id].at[0]-r.x,pets[id].at[1]-r.y) < 3) { deliver(id); continue; }
          const v = speed > 3.6 ? follow.run : follow.walk;
          if (d > follow.gap) {
            const step = Math.min(d-follow.gap,v*dt);
            r.x += (px-r.x)/d*step; r.y += (py-r.y)/d*step; r.yaw = Math.atan2(-(py-r.y),px-r.x); r.mode = v === follow.run ? 'run' : 'walk';
          } else r.mode = 'idle';
        }
      }
    },
    view() { return screen === null ? null : screen.page === 'ask' ? askPage(screen.id) : page(screen.id,screen.text,[leave]); },
    advance() { return false; },
    choose,
    skip() { screen = null; return true; },
    flush: save
  };
}
