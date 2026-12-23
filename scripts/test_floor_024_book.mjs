import test from 'node:test';
import assert from 'node:assert/strict';
import { heroes, skillRules, slots } from '../docs/demos/floor-024/combat-data.js';
import { createLoadout } from '../docs/demos/floor-024/loadout.js';
import { createSkills } from '../docs/demos/floor-024/skills.js';
import { createBook, reachOf, refusal } from '../docs/demos/floor-024/skill-book.js';
import { notes, sources } from '../docs/demos/floor-024/skill-notes.js';

const box = (text = null) => ({text,getItem() { return this.text; },setItem(_,v) { this.text = v; }});
const ids = kit => kit.map(s => s.id), first = hero => ids(heroes[hero].skills.slice(0,4));
// A second skill in each slot, for as long as a hero has none.
const spare = {...heroes.kirito.skills[1],id:'spare'};
notes.spare = notes.vertical_arc;
const withSpare = run => { heroes.kirito.skills.push(spare); try { run(); } finally { heroes.kirito.skills.splice(heroes.kirito.skills.indexOf(spare),1); } };

test('every skill has an id of its own, a slot, and a place in the book', () => {
  for (const hero of Object.values(heroes)) {
    assert.equal(new Set(ids(hero.skills)).size,hero.skills.length);
    for (const {id,slot,name} of hero.skills) {
      assert.ok(slots.includes(slot) && name,id);
      const [original,source,text] = notes[id];
      assert.ok(original && sources[source] && text.endsWith('。'),id);
    }
  }
});
test('each hero keeps a choice for each slot, also after a reload', () => withSpare(() => {
  const store = box(), loadout = createLoadout(() => store);
  assert.deepEqual([ids(loadout.kit('kirito')),ids(loadout.kit('asuna'))],[first('kirito'),first('asuna')]);
  assert.equal(loadout.equip('kirito','spare'),spare);
  assert.equal(loadout.equip('kirito','spare'),null);
  assert.equal(loadout.equip('asuna','spare'),null);
  const again = createLoadout(() => store);
  assert.deepEqual(ids(again.kit('kirito')),first('kirito').with(1,'spare'));
  assert.deepEqual(ids(again.kit('asuna')),first('asuna'));
}));
test('a broken record, an unknown skill or one of another slot falls back to the first four', () => {
  const bad = ['{oops','null','3','[]','{"version":2,"kirito":{"main":"slant"}}','{"version":1,"kirito":null}','{"version":1,"kirito":{"main":"nobody","dash":"vertical_arc","guard":7}}','{"version":1,"asuna":{"dash":"sonic_leap"}}'];
  for (const text of bad) for (const hero of ['kirito','asuna']) assert.deepEqual(ids(createLoadout(() => box(text)).kit(hero)),first(hero),text);
  const closed = createLoadout(() => { throw Error('no storage'); });
  assert.deepEqual(ids(closed.kit('asuna')),first('asuna'));
});
test('a new skill starts by cooling down and leaves the energy as it was', () => {
  const skills = createSkills(heroes.kirito,{has:() => true}), [,main] = skills.kit;
  skills.gain(40);
  skills.equip(main);
  assert.match(skills.ask(1),/冷卻/);
  assert.deepEqual([skills.view()[1].left,skills.energy],[1,40]);
  for (let i = 0; i < skillRules.cooldown[1]; i++) skills.step();
  assert.equal(skills.ask(1),'');
});
test('nothing changes for eight seconds after a blow, nor in a match', () => {
  assert.match(refusal(0),/8 秒/);
  assert.match(refusal(479),/1 秒/);
  assert.equal(refusal(480),'');
  assert.match(refusal(Infinity,'決鬥'),/決鬥中/);
  assert.match(refusal(Infinity,'Boss 戰'),/Boss/);
});
test('the book shows one slot at a time, plays what is chosen and puts it on only when allowed', () => withSpare(() => {
  let why = '中', worn = null;
  const loadout = createLoadout(() => box()), book = createBook({heroes,loadout,blocked:() => why,equip:s => { worn = s; }});
  assert.deepEqual([book.view('kirito'),book.demo('kirito')],[null,null]);
  book.toggle('kirito');
  assert.equal(book.view('kirito').skill.id,'sonic_leap');
  book.slot('kirito','main');
  const {list} = book.view('kirito');
  assert.ok(list.every(({id}) => heroes.kirito.skills.find(s => s.id === id).slot === 'main'));
  assert.deepEqual(list.filter(s => s.worn).map(s => s.id),['vertical_arc']);
  const before = book.demo('kirito').turn;
  book.pick('kirito','spare');
  assert.ok(book.demo('kirito').skill === spare && book.demo('kirito').turn > before && !book.demo('kirito').asked);
  book.again();
  assert.ok(book.demo('kirito').asked);
  assert.equal(book.equip('kirito'),false);
  assert.deepEqual([worn,book.view('kirito').blocked],[null,'中']);
  why = '';
  book.equip('kirito');
  assert.equal(worn,spare);
  assert.ok(book.view('kirito').skill.worn);
  assert.equal(book.pick('kirito','linear'),false);
  assert.equal(book.slot('kirito','hat'),false);
  // The other hero shows the same slot.
  assert.deepEqual([book.view('asuna').slot,book.view('asuna').skill.id],['main','linear']);
  assert.ok(book.close() && !book.close());
}));
test('the reach in the book is how far the point gets', () => {
  const [leap,main] = heroes.kirito.skills;
  assert.ok(reachOf(heroes.kirito,leap) > leap.dash+1 && reachOf(heroes.kirito,main) < 3);
});
