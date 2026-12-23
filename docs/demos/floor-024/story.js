// What the main line has done, kept in the browser, and the player of its scenes. No DOM and no Three.js here.
// The record only grows: beats seen, keepsakes taken, and where to stand after a page reload.
import { keys } from './store.js';
import { items as itemData, scenes as sceneData } from './story-data.js';

export function createStory(store) {
  let data = {version:1,beats:[],items:[],resume:null}, locked = false, warning = '';
  try {
    const raw = store?.getItem(keys.story) ?? null;
    if (raw !== null) {
      const read = JSON.parse(raw);
      if (read?.version === 1 && Array.isArray(read.beats) && Array.isArray(read.items)) data = {...data,...read};
      else { locked = true; warning = '劇情紀錄版本不明，已保留原資料'; }
    }
  } catch { locked = true; warning = '劇情紀錄無法讀取，已保留原資料'; }
  function save() {
    if (locked) return;
    try { store.setItem(keys.story,JSON.stringify(data)); } catch { warning = '本次劇情進度未保存'; }
  }
  return {
    get warning() { return warning; },
    has:beat => data.beats.includes(beat),
    mark(beat) { if (!data.beats.includes(beat)) { data.beats.push(beat); save(); } },
    // Returns true the first time. `detail` is kept with the keepsake.
    take(id, detail = '') {
      if (!itemData[id] || data.items.some(i => i.id === id)) return false;
      data.items.push({id,detail});
      save();
      return true;
    },
    journal:() => data.items.map(({id,detail}) => ({id,...itemData[id],detail})),
    resume(at) { data.resume = at; save(); },
    // Where to stand after a reload, once.
    takeResume() {
      const at = data.resume;
      if (!at) return null;
      data.resume = null;
      save();
      return at;
    }
  };
}

// Plays scenes. `apply` does what an effect says outside the record: set a flag, give the map, ride, reload.
export function createDirector({story, apply = () => {}, scenes = sceneData}) {
  let scene = null, id = null, index = 0, reward = null, skipped = false, skipping = false;
  const queued = [];
  function begin(next) {
    scene = typeof next === 'string' ? scenes[next] : next;
    id = typeof next === 'string' ? next : Object.keys(scenes).find(name => scenes[name] === next) ?? null;
    index = 0;
    skipped = false;
  }
  // Effects are safe to run twice: beats and keepsakes are taken once, flags only get switched on.
  function finish() {
    const gained = [];
    for (const effect of scene.effects ?? []) {
      if ('beat' in effect) story.mark(effect.beat);
      else if ('item' in effect) { if (story.take(effect.item,apply(effect) ?? '')) gained.push(effect.item); }
      else apply(effect,skipping);
    }
    return gained;
  }
  function leave(gained, quiet) {
    const next = scene.then;
    if (next) { begin(next); return; }
    scene = null;
    id = null;
    reward = !quiet && gained.length ? gained : null;
  }
  const step = () => scene?.steps[index];
  return {
    get playing() { return Boolean(scene || reward); },
    // The name of the scene on now, or null for a reward or a scene given as data.
    get scene() { return id; },
    play(next) { reward = null; begin(next); },
    queue(next) { queued.push(next); },
    // The scene waiting to start, once nothing else is open.
    start() { if (!this.playing && queued.length) this.play(queued.shift()); },
    view() {
      if (reward) {
        const {title,text} = itemData[reward[0]];
        return {title:'獲得：'+title,text,note:'已收進任務紀錄，隨時可重讀。',chart:false,skip:false,next:'收下',choices:[]};
      }
      const now = step();
      if (!now) return null;
      const last = index === scene.steps.length-1;
      return {title:now.who || '　',mood:now.mood,text:now.text,note:[now.note,scene.steps.length > 1 ? (index+1)+'/'+scene.steps.length : ''].filter(Boolean).join('\n'),
        chart:false,skip:true,next:now.choices ? '' : last ? '結束' : '繼續',choices:now.choices?.map(({label,to}) => ({label,to})) ?? []};
    },
    advance() {
      if (reward) { reward = null; return true; }
      const now = step();
      if (!now || now.choices) return false;
      if (index < scene.steps.length-1) { index++; return true; }
      leave(finish(),false);
      return true;
    },
    choose(to) {
      const now = step();
      if (!now?.choices?.some(c => c.to === to)) return false;
      // The scene being left keeps its own effects, so the choice leads on to the next one.
      leave(finish(),true);
      begin(to);
      return true;
    },
    // Ends the whole piece and keeps the results: the effects of every scene on the way, taking the choices marked `ok`.
    skip() {
      if (reward) { reward = null; return true; }
      if (!scene) return false;
      const gained = [];
      skipping = true;
      for (let guard = 0; scene && guard < 20; guard++) {
        gained.push(...finish());
        const pick = scene.steps.find(s => s.choices)?.choices.find(c => c.ok);
        const next = pick?.to ?? scene.skipTo ?? scene.then;
        if (!next) break;
        begin(next);
      }
      skipping = false;
      scene = null;
      id = null;
      reward = null;
      return true;
    }
  };
}
