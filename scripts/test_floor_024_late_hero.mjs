// A hero enlisted after the skill system is built (Yuuki, a guest) still has a loadout, starters and a book page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { createSkillSystem } from '../docs/demos/floor-024/skill-system.js';

const box = (text = null) => ({text,getItem() { return this.text; },setItem(_,v) { this.text = v; }});

test('a hero who joins after the skill system can open the book, switch back and still fight', () => {
  const store = box(), system = createSkillSystem({heroes,store});
  heroes.late = {...heroes.kirito,id:'late'};
  try {
    const book = system.book(() => 1e9,() => 1);
    book.toggle('late');
    assert.equal(book.open,true);
    const view = book.view('late');
    assert.equal(view.slots.length,4);
    assert.ok(view.list.filter(s => s.worn).every(s => !s.locked),'starters are learned');
    assert.ok(system.mastery.has('late',heroes.late.skills[0].id));
    // Switching hero inside the book, as book.hero does.
    assert.ok(book.view('kirito'));
    book.toggle('late');
    assert.equal(book.open,false);
    assert.ok(system.rules('late'));
    // A reserve and a save that include the late hero.
    book.toggle('late');
    assert.equal(typeof book.keep('late'),'boolean');
    assert.doesNotThrow(() => JSON.parse(store.text ?? '{}'));
  } finally { delete heroes.late; }
});
