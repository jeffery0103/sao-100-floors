// Round marks the map draws besides places and stones: [{center,label,color}] in map metres. No DOM and no Three.js here.
import { flags } from './flags.js';
import { spots } from './story-data.js';
import { stores, inn } from './shop-data.js';
import { shops as workshops } from './gear-data.js';
import { herbalist } from './herb-data.js';
import { givers } from './board-data.js';
import { ruler } from './ruler-data.js';
import { pets } from './pet-data.js';

export const stairsColor = '#ffb347';

// The stairs up to floor 25 show once the guardian is down (the same switch that lifts the gate).
export function stairsMark(has) {
  return has(flags.bellbackDefeated) ? [{center:spots.stairs.center,label:'25',color:stairsColor}] : [];
}

// Shops, the inn, the board and the people with errands or services, read from the data of each system.
// `offers(key)` says whether a quest giver has a quest open now; such a mark shows "!" instead of its glyph.

export const legend = [
  {kind:'shop',label:'店',color:'#f2c585',text:'商店與工坊'},
  {kind:'inn',label:'宿',color:'#9ec9ff',text:'客棧'},
  {kind:'board',label:'板',color:'#ffe08a',text:'任務板'},
  {kind:'npc',label:'人',color:'#c9b2ff',text:'重要人物'},
  {kind:'quest',label:'!',color:'#ffb347',text:'有委託可接'},
  {kind:'fish',label:'釣',color:'#6fd0ff',text:'釣點'},
  {kind:'ore',label:'礦',color:'#d9b27c',text:'礦脈'}
];
const look = Object.fromEntries(legend.map(l => [l.kind,l]));
const mark = (key, kind, center, name, quest = false) => ({key,kind,center,name,service:true,label:quest ? '!' : look[kind].label,color:quest ? look.quest.color : look[kind].color});

// `life`: the fishing spots and veins of life.js (empty while the shared minigames are off).
export function serviceMarks(offers = () => false, life = []) {
  const out = [
    ...Object.entries(stores).map(([id,s]) => mark('shop:'+id,'shop',s.center,s.name)),
    ...Object.entries(workshops).map(([id,s]) => mark('shop:'+id,'shop',s.center,s.name)),
    mark('shop:herbalist','shop',herbalist.cart.at,herbalist.name+'的藥攤',offers('herbalist')),
    mark('inn','inn',inn.center,inn.name),
    mark('board','board',spots.board.center,'任務板',offers('board')),
    mark('npc:clerk','npc',givers.clerk.center,givers.clerk.name),
    mark('npc:scribe','npc',givers.scribe.center,givers.scribe.name),
    mark('npc:yue','npc',spots.duel.center,'岳'),
    mark('npc:ruler','npc',ruler.center,ruler.name,offers('ruler'))
  ];
  // The owners of lost pets: one mark per person, "!" while their errand is open.
  for (const [id,p] of Object.entries(pets)) out.push(mark('pet:'+id,'npc',p.at,givers[p.giver]?.name ?? p.giver,offers('pet:'+id)));
  for (const m of life) out.push(mark(m.key,m.kind,m.center,m.name));
  return out;
}
