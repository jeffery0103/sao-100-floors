import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLand } from '../docs/demos/floor-024/land.js';
import { createCity } from '../docs/demos/floor-024/city-map.js';
import { mapData } from '../docs/demos/floor-024/map-state.js';
import { readFlags, flags } from '../docs/demos/floor-024/flags.js';
import { createStory, createDirector } from '../docs/demos/floor-024/story.js';
import { talkStory } from '../docs/demos/floor-024/story-talk.js';
import { scenes, spots, items, hints } from '../docs/demos/floor-024/story-data.js';
import { createTravel } from '../docs/demos/floor-024/travel.js';
import { createActions } from '../docs/demos/floor-024/actions.js';
import { candidates } from '../docs/demos/floor-024/folk-talk.js';
import { field as reedShore } from '../docs/demos/floor-024/reed-ground.js';
import { field as chamber } from '../docs/demos/floor-024/chamber-plan.js';

const read = name => JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/'+name+'.json',import.meta.url)));
const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
const text = path => readFileSync(new URL('../docs/demos/floor-024/'+path,import.meta.url),'utf8');

test('every scene leads somewhere that exists and every choice names a scene', () => {
  for (const [id,scene] of Object.entries(scenes)) {
    assert.ok(scene.steps?.length,id);
    if (scene.then) assert.ok(scenes[scene.then],id+' then');
    for (const step of scene.steps) for (const c of step.choices ?? []) assert.ok(scenes[c.to],id+' → '+c.to);
    for (const e of scene.effects ?? []) if (e.item) assert.ok(items[e.item]);
  }
});

test('the record keeps beats and keepsakes, survives a reload, and leaves a strange record alone', () => {
  const store = memory(), a = createStory(store);
  a.mark('duel1');
  assert.equal(a.take('ticket','A → B'),true);
  assert.equal(a.take('ticket','again'),false);
  const b = createStory(store);
  assert.equal(b.has('duel1'),true);
  assert.equal(b.journal()[0].detail,'A → B');
  b.resume({arrive:[0,2377],level:3,yaw:0});
  assert.deepEqual(createStory(store).takeResume().arrive,[0,2377]);
  assert.equal(createStory(store).takeResume(),null);
  const odd = memory();
  odd.setItem('floor-024:story','{"version":9}');
  const c = createStory(odd);
  c.mark('x');
  assert.equal(odd.getItem('floor-024:story'),'{"version":9}');
  assert.ok(c.warning);
});

test('a scene shows continue and skip; skipping keeps the results of the whole piece', () => {
  const store = memory(), story = createStory(store), done = [];
  const director = createDirector({story,apply:e => { done.push(e); }});
  director.play('duel-open');
  const first = director.view();
  assert.equal(first.skip,true);
  assert.ok(first.choices.length >= 2 || first.next);
  director.skip();
  assert.equal(director.playing,false);
  assert.equal(director.view(),null);
  assert.equal(story.has('duel1'),true,'the first duel counts even when skipped');
  const walk = createDirector({story:createStory(memory())});
  walk.play('duel-open');
  for (let i=0;i<20 && walk.view() && !walk.view().choices.length;i++) walk.advance();
  assert.ok(walk.view().choices.length,'it stops at the choice');
  assert.equal(walk.advance(),false,'a choice is not passed by continuing');
  assert.equal(walk.choose('nowhere'),false);
});

test('the console scene sets the canal switch and keeps the record, even when skipped, and asks for no reload', () => {
  const store = memory(), story = createStory(store), done = [];
  const director = createDirector({story,apply:e => { done.push(e); }});
  director.play('console-guide');
  director.skip();
  assert.ok(done.some(e => e.flag === flags.channelOpen));
  assert.ok(!done.some(e => e.reload));
  assert.equal(story.has('canal'),true);
  assert.ok(story.journal().some(i => i.id === 'canal'));
});

test('the wrong order at the console loops back instead of opening the canal', () => {
  const story = createStory(memory()), done = [];
  const director = createDirector({story,apply:e => { done.push(e); }});
  director.play('console-guide');
  let guard = 0;
  while (director.view() && !director.view().choices.length && guard++ < 20) director.advance();
  const wrong = director.view().choices.find(c => !scenes['console-guide'].steps.some(s => s.choices?.find(k => k.to === c.to && k.ok)));
  assert.ok(wrong);
  director.choose(wrong.to);
  assert.equal(done.some(e => e.flag),false);
});

function stage({at = [0,0],trip = {reasons:[]},clues = {},beaten = false} = {}) {
  const store = memory(), player = {x:at[0],z:-at[1]}, rides = [], log = {flagged:[],route:0};
  let paused = false;
  const quest = {target:() => null,inspect:() => 'inner',close:() => false,paused:() => paused,update:() => trip,view:() => ({prompt:null,dialog:null}),
    clues:() => ({logbook:false,buoy:false,route:false,...clues}),grantRoute:() => { log.route++; },done:() => false,done2:() => false};
  const talk = talkStory({player,store,ride:id => rides.push(id),flagged:name => { log.flagged.push(name); },idle:() => true,stone:() => false,beaten:() => beaten},quest);
  return {talk,player,store,rides,log,move:(x,y) => { player.x = x; player.z = -y; }};
}

test('standing at a story spot makes it the current target, and a far point leaves the quest in charge', () => {
  const s = stage({at:spots.board.center});
  assert.equal(s.talk.target(),'story-board');
  assert.equal(s.talk.view().prompt.label,spots.board.label);
  s.move(100,100);
  assert.equal(s.talk.target(),null);
  assert.equal(s.talk.inspect(),'inner');
});

test('the ferry sails when open, and a halted day shows the reason and does not sail', () => {
  const open = stage({at:spots['ferry-harbor'].center});
  open.talk.update(.1);
  open.talk.inspect();
  open.talk.skip();
  assert.deepEqual(open.rides,['duel-island']);
  assert.ok(open.talk.story.journal().some(i => i.id === 'ticket' && i.detail.includes('晨曦漁港')));
  const halt = stage({at:spots['ferry-harbor'].center,trip:{reasons:['湖霧'],time:'09:30'}});
  halt.talk.update(.1);
  halt.talk.inspect();
  assert.match(halt.talk.view().dialog.note,/湖霧/);
  halt.talk.skip();
  assert.deepEqual(halt.rides,[]);
  const back = stage({at:spots['ferry-isle'].center});
  back.talk.update(.1);
  back.talk.inspect();
  back.talk.skip();
  assert.deepEqual(back.rides,['dawn-harbor']);
});

test('the console opens only with both harbour clues and the route map, and tells the game at once', () => {
  const lacking = stage({at:spots.console.center,clues:{logbook:true}});
  lacking.talk.inspect();
  assert.match(lacking.talk.view().dialog.note,/浮標/);
  lacking.talk.skip();
  assert.equal(readFlags(lacking.store).has(flags.channelOpen),false);
  const full = stage({at:spots.console.center,clues:{logbook:true,buoy:true,route:true}});
  full.talk.inspect();
  full.talk.skip();
  assert.equal(readFlags(full.store).has(flags.channelOpen),true,'it lives in the store, not only in review');
  assert.deepEqual(full.log.flagged,[flags.channelOpen]);
  assert.equal(full.talk.story.takeResume(),null,'no reload and nothing to resume');
});

test('the first duel is told once; the rematch follows it', () => {
  const s = stage({at:spots.duel.center});
  s.talk.inspect();
  s.talk.skip();
  assert.equal(s.talk.story.has('duel1'),true);
  s.talk.inspect();
  assert.equal(s.talk.view().dialog.text,scenes['duel-again'].steps[0].text);
});

test('beating the guardian sets its switch and the epilogue plays once back at the harbour', () => {
  const s = stage({at:[100,100]});
  s.talk.won();
  s.talk.skip();
  assert.equal(readFlags(s.store).has(flags.bellbackDefeated),true);
  assert.equal(s.talk.story.has('victory'),true);
  s.move(-425,3);
  s.talk.update(.1);
  assert.equal(s.talk.paused(),true);
  s.talk.skip();
  assert.equal(s.talk.story.has('epilogue'),true);
  assert.ok(s.talk.story.journal().some(i => i.id === 'roster'));
  s.talk.update(.1);
  assert.equal(s.talk.paused(),false,'the epilogue does not repeat');
  const old = stage({at:[100,100],beaten:true});
  old.talk.update(.1);
  assert.equal(readFlags(old.store).has(flags.bellbackDefeated),true,'a win from before counts');
});

test('Esc ends a story scene with its results, and passes on to the quest otherwise', () => {
  const s = stage({at:spots.duel.center});
  assert.equal(s.talk.close(),false);
  s.talk.inspect();
  assert.equal(s.talk.paused(),true);
  s.talk.close();
  assert.equal(s.talk.paused(),false);
  assert.equal(s.talk.story.has('duel1'),true);
});

test('tutorial hints show once each, in order, and a reload does not show them again', () => {
  const s = stage({at:[0,0]});
  s.talk.update(.1);
  assert.match(s.talk.hint(),/WASD/);
  s.talk.update(30);
  assert.equal(s.talk.hint(),'');
  s.talk.update(.1);
  assert.doesNotMatch(s.talk.hint(),/WASD/);
  const again = talkStory({player:s.player,store:s.store,ride() {},idle:() => true,stone:() => false},
    {target:() => null,update:() => ({reasons:[]}),view:() => ({}),paused:() => false,clues:() => ({})});
  again.update(.1);
  assert.doesNotMatch(again.hint(),/WASD/);
  for (const hint of Object.values(hints)) assert.ok(hint.tip);
});

test('the dialogue buttons go through the actions table and work while a scene holds the game', () => {
  const calls = [], handlers = {};
  for (const id of ['story.next','story.skip','story.choose']) handlers[id] = e => { calls.push([id,e.to]); };
  const actions = createActions(handlers,() => true,() => {},0);
  for (const id of ['story.next','story.skip']) assert.equal(actions.dispatch({id}),'accepted',id);
  assert.equal(actions.dispatch({id:'story.choose',to:'duel-fight'}),'accepted');
  assert.deepEqual(calls.at(-1),['story.choose','duel-fight']);
});

test('the dialog has a skip button the HUD fills in for touch and the keyboard', () => {
  const html = text('index.html'), hud = text('hud.js');
  assert.match(html,/id="clueSkip"/);
  assert.match(hud,/story\.skip/);
  assert.match(hud,/close',\(\) => \{ if \(state\.dialog\) send\(\{id:'ui\.back'\}\)/,'Esc ends the box through ui.back');
});

test('the ferry boards a stone that is open even before it was walked to, and refuses when busy', () => {
  const places = [{id:'a',stone:[0,0],arrive:[0,0],open:true,name:'A'},{id:'b',stone:[500,0],arrive:[500,0],open:true,name:'B'},{id:'c',stone:[9,9],arrive:[9,9],open:false,name:'C'}];
  let busy = '';
  const travel = createTravel({map:{places,yards:[],level:() => 'seen',review:false},at:() => [0,0],move() {},busy:() => busy});
  assert.equal(travel.board('c'),'這條航線尚未開放');
  busy = 'duel';
  assert.ok(travel.board('b'));
  busy = '';
  assert.equal(travel.board('b'),'');
  assert.equal(travel.moving,true);
  assert.equal(travel.board('a'),'正在傳送');
});

test('the story spots sit on ground a walker can reach', () => {
  const city = createCity(read('city')), data = mapData(read('data'),read('shapes'),new Set([flags.channelOpen]));
  const land = createLand(data,city,[reedShore,chamber]);
  for (const [id,{center:[x,y]}] of Object.entries(spots)) {
    const ground = city.surface(x,y) !== null || [.8,3,1.5,5.2,6.8].some(level => land.stand(x,y,level) !== null);
    assert.ok(ground,id+' at '+x+', '+y);
  }
});

test('the hall leg of the side canal waits for the switch, and the switch works while the page stays open', () => {
  const on = new Set(), live = createLand(mapData(read('data'),read('shapes'),on),createCity(read('city')),[reedShore,chamber]);
  const leg = live.grades.find(g => g.id === 'old-sluice--bellback-arena'), desk = live.grades.find(g => g.id === 'reed-shore--old-sluice');
  assert.ok(desk.open);
  assert.equal(Boolean(leg?.open),false);
  const poly = leg.polygon, x = poly.reduce((s,q) => s+q[0],0)/poly.length, y = poly.reduce((s,q) => s+q[1],0)/poly.length;
  assert.equal(live.on(x,y),false,'the closed leg cannot be walked');
  on.add(flags.channelOpen);
  assert.equal(leg.open,true);
  assert.equal(live.on(x,y),true,'the same land lets the player on once the flag is set');
});

test('folk lines for the beaten guardian take effect once its switch is on', () => {
  const on = new Set([flags.channelOpen,flags.bellbackDefeated]);
  assert.ok(candidates('child',{hours:14,weather:'clear',on}).some(l => l.flag === flags.bellbackDefeated));
});

test('the flight up to the 25th floor is sealed until the guardian is down, then shows the opened stair', () => {
  const sealed = stage({at:spots.stairs.center});
  sealed.talk.update(.1);
  assert.equal(sealed.talk.target(),'story-stairs');
  sealed.talk.inspect();
  assert.match(sealed.talk.view().dialog.note,/擊敗撞鐘背甲/);
  sealed.talk.skip();
  assert.equal(sealed.talk.story.has('stairs'),false);
  const open = stage({at:spots.stairs.center});
  open.talk.update(.1);
  open.talk.won();
  open.talk.skip();
  open.talk.inspect();
  assert.match(open.talk.view().dialog.note,/第 25 層的階梯已開放/);
  open.talk.skip();
  assert.equal(open.talk.story.has('stairs'),true);
  const inside = (spots.stairs.center[1]-2990);
  assert.ok(inside > 24 && inside < 36 && Math.abs(spots.stairs.center[0]) < 12,'on the north platform of the chamber');
});

test('beside the logbook the current target is the logbook, not the fishing-kit desk next to it', async () => {
  const { nearby } = await import('../docs/demos/floor-024/quest.js');
  const { kitDesk } = await import('../docs/demos/floor-024/life.js');
  const player = {x:-430.6,z:-0.6}, idle = {opened:false,spots:() => []};
  const life = {opened:false,spots:() => [{name:'life:kit',center:kitDesk.center,reach:kitDesk.reach,label:'釣具'}],use:() => 'kit'};
  const quest = {target:() => nearby(player,{table:{center:[999,999]},recorder:{center:[999,999]}}),inspect:() => 'logbook',close:() => false,paused:() => false,
    update:() => ({reasons:[]}),view:() => ({prompt:{target:'logbook',label:'翻閱航簿'},dialog:null}),clues:() => ({})};
  const talk = talkStory({player,store:memory(),ride() {},idle:() => true,stone:() => false,extras:[idle,idle,idle,life]},quest);
  assert.equal(talk.target(),'logbook');
  assert.equal(talk.inspect(),'logbook');
  assert.equal(talk.view().prompt.label,'翻閱航簿');
  player.x = kitDesk.center[0]; player.z = -kitDesk.center[1];
  assert.equal(quest.target(),null,'at the kit desk the logbook is out of reach');
  assert.equal(talk.target(),'story-life:kit');
});

test('the logbook and the fishing-kit desk have reaches that do not overlap', async () => {
  const { nearby } = await import('../docs/demos/floor-024/quest.js');
  const { kitDesk } = await import('../docs/demos/floor-024/life.js');
  const far = {table:{center:[999,999]},recorder:{center:[999,999]}};
  for (let x = -437; x <= -423; x += .1) for (let z = -7; z <= 7; z += .1) {
    const desk = Math.hypot(x-kitDesk.center[0],-z-kitDesk.center[1]) <= kitDesk.reach;
    assert.ok(!(desk && nearby({x,z},far) === 'logbook'),`both reachable at ${x.toFixed(1)},${z.toFixed(1)}`);
  }
  assert.ok(kitDesk.center[0] < -432.6,'west of the stall body (x -432.6 to -427.4), not inside it');
});
