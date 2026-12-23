// Talking to the townspeople: which line they say, and the interaction that joins the current-target mechanism of the quest.
// No DOM and no Three.js here; the dialogue box is the one the HUD already draws for `view().dialog`.
import { folk, shown } from './folk-places.js';
import { folkLines, bands, stages } from './folk-lines.js';
import { flags as known } from './flags.js';

const reach = 2.4; // metres from the middle of the person
const switches = new Set(Object.values(known));
const bandOf = hours => Object.keys(bands).find(k => hours >= bands[k][0] && hours < bands[k][1]) ?? null;
const idOf = person => person.file.match(/folk_(\w+)\.glb/)[1];

// The lines worth saying now, best first: the story, then what suits both weather and hour, then one of them, then the news.
// A line of a switch that is not defined yet (not in flags.js) is skipped.
export function candidates(id, {hours, weather, on = new Set()}) {
  const {lines} = folkLines[id], band = bandOf(hours);
  const story = lines.filter(l => l.flag && switches.has(l.flag) && on.has(l.flag))
    .sort((a,b) => stages.indexOf(b.flag)-stages.indexOf(a.flag))[0];
  const fit = l => (l.time ? Number(l.time === band) : 0)+(l.weather ? Number(l.weather === weather) : 0);
  const mood = lines.filter(l => !l.flag && !l.info && fit(l) > 0);
  const best = Math.max(0,...mood.map(fit));
  const weatherTime = mood.filter(l => fit(l) === best);
  const info = lines.find(l => l.info);
  return [story,...weatherTime,info].filter(Boolean);
}

// The line for the n-th time this person is spoken to.
export const lineFor = (id, state, count = 0) => {
  const list = candidates(id,state);
  return list[count % list.length];
};

// `teach(id)` -> true when this person can repeat a minigame lesson now (the fisher, with the shared minigames), and does it on 'teach'.
export function talkToFolk({player, clock, flagsOn = () => new Set(), talked, teach}, quest) {
  let weather = 'clear', open = null, current = null;
  const counts = {};
  const near = () => {
    const hours = clock.time.hours;
    let best = null, gap = reach;
    for (const person of folk) {
      const d = Math.hypot(player.x-person.center[0],-player.z-person.center[1]);
      if (d < gap && shown(d,hours,person.always)) { best = person; gap = d; }
    }
    return best;
  };
  const target = () => quest.target() ?? (open ? current : (current = near() && 'folk-'+idOf(near())));
  return {
    ...quest,target,
    update(dt) { const trip = quest.update(dt); weather = trip?.weather ?? weather; return trip; },
    inspect() {
      if (quest.target() || !target()) return quest.inspect();
      if (open) return false;
      const id = target().slice(5), {name,item} = folkLines[id];
      talked?.(id);
      const {text} = lineFor(id,{hours:clock.time.hours,weather,on:flagsOn()},counts[id] = (counts[id] ?? -1)+1);
      open = {title:name,text:'「'+text.replace(/^「|」$/g,'')+'」',note:item ? '物品（'+item.kind+'）：'+item.text : '',chart:false,...(teach?.(id) ? {choices:[{label:'請教釣魚',to:'teach'}],skip:true,next:''} : {}),who:id};
    },
    choose(to) {
      if (!open) return quest.choose(to);
      if (to === 'teach' && teach?.(open.who)) { const who = open.who; open = null; return teach(who,true); }
      return false;
    },
    close() {
      if (!open) return quest.close();
      open = null;
    },
    paused:() => Boolean(open) || quest.paused(),
    view() {
      const view = quest.view(), id = target()?.startsWith('folk-') ? target().slice(5) : null;
      return {...view,prompt:view.prompt ?? (id ? {target:'folk',label:'和'+folkLines[id].name+'說話'} : null),dialog:open ?? view.dialog};
    }
  };
}
