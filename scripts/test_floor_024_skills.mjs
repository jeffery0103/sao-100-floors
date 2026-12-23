import test from 'node:test';
import assert from 'node:assert/strict';
import { dummies, heroes, skillRules, slots } from '../docs/demos/floor-024/combat-data.js';
import { createSkills } from '../docs/demos/floor-024/skills.js';
import { createLearned } from '../docs/demos/floor-024/learned.js';
import { createCombo } from '../docs/demos/floor-024/combo.js';
import { createDrill } from '../docs/demos/floor-024/drill.js';

const all = {has:() => true}, {full,rate,hit} = skillRules.energy;
const [Q,E,R,T] = [0,1,2,3];
const run = (skills,steps) => { for (let i = 0; i < steps; i++) skills.step(); };

// Damage over a time with every hit landing, and the step at which T was first full. `rotate` uses the skills as they come.
function fight(hero, steps, rotate, kit) {
  const skills = createSkills(hero,all,kit), combo = createCombo();
  let total = 0, next = 0, move = null, t = 0, stop = 0, ready = null;
  for (let i = 0; i < steps; i++) {
    skills.step();
    if (stop) { stop--; continue; }
    combo.step();
    if (rotate) for (const s of [Q,E,T]) skills.ask(s);
    const over = !move || t >= move.windup+move.active+(move.fixed ? move.recover : 0), skill = over && rotate ? skills.take() : null;
    if (skill) { move = skill; t = 0; }
    else if (!move || t >= move.windup+move.active+move.recover) {
      if (move) next = move.then ?? (hero.moves.indexOf(move)+1)%4;
      move = hero.moves[next];
      t = 0;
    }
    move.hits.forEach(([from],n) => {
      if (t !== from) return;
      total += move.damage[n]*combo.hit();
      stop += [move.stop].flat()[n] ?? [move.stop].flat()[0];
      if (!move.fixed) skills.gain(move.name ? hit : move.damage[n]*rate);
    });
    t++;
    if (skills.energy === full) ready ??= i/60;
  }
  return {total,ready};
}

test('each hero has a leap, a main skill, a guard and one that needs energy', t => {
  for (const hero of Object.values(heroes)) {
    assert.deepEqual(hero.skills.slice(0,4).map(s => s.slot),slots);
    const [leap,main,guard,burst] = hero.skills;
    assert.ok(leap.dash && guard.guard && burst.fixed);
    for (const s of [leap,main]) assert.ok(s.recover <= 15 && !s.fixed,s.name);
    assert.equal(burst.recover,36);
    assert.deepEqual([leap,main,burst].map(s => s.damage.length),[leap,main,burst].map(s => s.hits.length));
  }
  assert.deepEqual(['kirito','asuna'].map(id => [heroes[id].skills[Q].dash,heroes[id].skills[T].hits.length]),[[5,8],[6,8]]);
  const start = m => m.windup;
  assert.ok(heroes.asuna.skills.slice(0,4).every((s,i) => s.guard || i === E || start(s) >= start(heroes.asuna.skills[E])));
});
test('a skill cools down, a press just before its end waits for it, an earlier one is refused', () => {
  const skills = createSkills(heroes.kirito,all);
  assert.equal(skills.take(),null);
  assert.equal(skills.ask(E),'');
  assert.equal(skills.take().name,'垂直弧斬');
  run(skills,skillRules.cooldown[E]-skillRules.wait-1);
  assert.match(skills.ask(E),/冷卻/);
  run(skills,1);
  assert.equal(skills.ask(E),'');
  run(skills,skillRules.wait-1);
  assert.equal(skills.take(),null);
  run(skills,1);
  assert.ok(skills.take());
  assert.equal(skills.view()[E].seconds,4);
  // A press nobody can use is forgotten.
  skills.ask(Q);
  run(skills,skillRules.wait+1);
  assert.equal(skills.take(),null);
});
test('cooldowns last the same at 30, 60 and 144 pictures a second', () => {
  for (const slot of [Q,E]) {
    const seconds = [30,60,144].map(fps => {
      const skills = createSkills(heroes.kirito,all);
      skills.ask(slot);
      skills.take();
      let frames = 0, owed = 0;
      while (skills.view()[slot].left) for (frames++, owed += 60/fps; owed >= 1-1e-9; owed--) skills.step();
      return frames/fps;
    });
    for (const s of seconds) assert.ok(Math.abs(s-skillRules.cooldown[slot]/60) <= 1/30,`${slots[slot]} ${seconds}`);
  }
});
test('the strongest skill needs full energy and empties it', () => {
  const skills = createSkills(heroes.asuna,all);
  assert.match(skills.ask(T),/能量/);
  skills.gain(full-1);
  assert.match(skills.ask(T),/能量/);
  skills.gain(5);
  assert.deepEqual([skills.energy,skills.view()[T].full],[full,1]);
  assert.equal(skills.ask(T),'');
  assert.equal(skills.take().name,'星屑飛濺');
  assert.equal(skills.energy,0);
});
test('attacks alone fill the energy in 20 to 25 seconds', t => {
  for (const hero of Object.values(heroes)) {
    const {ready} = fight(hero,60*30,false);
    t.diagnostic(`${hero.id}: ${ready.toFixed(1)} s`);
    assert.ok(ready >= 20 && ready <= 25,`${hero.id} ${ready}`);
  }
});
test('both heroes deal about the same damage in a minute', t => {
  for (const rotate of [false,true]) {
    const [k,a] = ['kirito','asuna'].map(id => fight(heroes[id],3600,rotate).total);
    t.diagnostic(`${rotate ? 'with' : 'without'} skills: ${Math.round(k)} and ${Math.round(a)}, ${((a/k-1)*100).toFixed(1)}%`);
    assert.ok(Math.abs(a/k-1) <= .05);
  }
});
test('whatever else is worn, changing one skill is worth less than a tenth over a minute (an eighth for the main skill)', t => {
  for (const hero of Object.values(heroes)) {
    const [dash,main,guard,burst] = slots.map(slot => hero.skills.filter(s => s.slot === slot)), most = [0,0,0];
    const total = dash.map(d => main.map(m => burst.map(b => fight(hero,3600,true,[d,m,guard[0],b]).total)));
    const compare = (slot,totals) => { most[slot] = Math.max(most[slot],Math.max(...totals)/Math.min(...totals)-1); };
    for (const [m] of main.entries()) for (const [b] of burst.entries()) compare(0,dash.map((_,d) => total[d][m][b]));
    for (const [d] of dash.entries()) for (const [b] of burst.entries()) compare(1,main.map((_,m) => total[d][m][b]));
    for (const [d] of dash.entries()) for (const [m] of main.entries()) compare(2,total[d][m]);
    t.diagnostic(`${hero.id}: ${dash.length*main.length*burst.length} choices, leap ${(most[0]*100).toFixed(1)}%, main ${(most[1]*100).toFixed(1)}%, burst ${(most[2]*100).toFixed(1)}%`);
    // The floor owner set Vertical Arc at 600+950 and Horizontal Square at 480+480+520+900, which alone sit about 11% apart over a
    // minute, so the main slot may differ by an eighth; the others keep to a tenth.
    assert.ok(most[0] <= .1 && most[1] <= .12 && most[2] <= .1,`${hero.id} ${most}`);
  }
});
test('the guard parries at first and then lets a part through, differently for each hero', () => {
  const seen = {};
  for (const [id,hero] of Object.entries(heroes)) {
    const {parry,factor} = hero.skills[R], skills = createSkills(hero,all);
    assert.equal(skills.meet(0).kind,'hit');
    skills.ask(R);
    assert.ok(skills.raise() && !skills.raise());
    for (let i = 0; i < parry; i++) { assert.equal(skills.meet(0).kind,'parry',`${id} ${i}`); skills.step(); }
    assert.deepEqual(skills.meet(0),{kind:'guard',factor});
    assert.deepEqual([69,-69,71,180].map(a => skills.meet(a).kind),['guard','guard','hit','hit']);
    // Let go: it comes down, and the second until the next one counts from there.
    skills.release();
    assert.ok(skills.step());
    assert.equal(skills.meet(0).kind,'hit');
    assert.match(skills.ask(R),/冷卻/);
    run(skills,60-skillRules.wait);
    assert.equal(skills.ask(R),'');
    assert.ok(!skills.raise());
    run(skills,skillRules.wait);
    assert.ok(skills.raise());
    // A tap still covers the whole time to parry.
    skills.release();
    let up = 0;
    while (skills.guard) { skills.step(); up++; }
    assert.equal(up,parry);
    seen[id] = {parry,factor};
  }
  assert.ok(seen.asuna.parry > seen.kirito.parry && seen.asuna.factor > seen.kirito.factor);
});
test('what has not been learned only answers with a note', () => {
  const skills = createSkills(heroes.kirito,{has:slot => slot === 'dash'});
  assert.equal(skills.ask(Q),'');
  for (const i of [E,R,T]) assert.match(skills.ask(i),/還沒學會/);
  assert.ok(!skills.raise());
  assert.deepEqual(skills.view().map(s => s.locked),[false,true,true,true]);
});
test('learned skills are kept, and a broken or missing record opens everything', () => {
  const box = text => ({text,getItem() { return this.text; },setItem(_,v) { this.text = v; }});
  const open = l => slots.filter(l.has);
  for (const bad of [null,'{oops','{"version":2}','{"version":1}','{"version":1,"learned":["fly"]}','3']) {
    assert.deepEqual(open(createLearned(() => box(bad))),slots,bad);
  }
  assert.deepEqual(open(createLearned(() => { throw Error(); })),slots);
  const store = box(null), learned = createLearned(() => store);
  learned.set(['dash']);
  assert.deepEqual([open(learned),open(createLearned(() => store))],[['dash'],['dash']]);
  const shut = createLearned(() => ({getItem:() => null,setItem() { throw Error(); }}));
  shut.set(['main']);
  assert.deepEqual(open(shut),['main']);
});
test('the drill dummy keeps its times, warns before it strikes and rests while nobody is near', () => {
  const {wait,windup,swing,recover,staggered,range} = dummies.drill, drill = createDrill([0,0,0],0), log = [];
  for (let i = 0; i < 200; i++) drill.step([0,range+1]);
  assert.equal(drill.phase,'wait');
  for (let i = 0, last; i < 2*(wait+windup+swing+recover)+40; i++) {
    drill.step([0,1.5]);
    if (drill.phase !== last) log.push([last = drill.phase,i]);
  }
  assert.deepEqual(log.map(l => l[0]).slice(0,6),['wait','windup','swing','recover','wait','windup']);
  assert.deepEqual([1,2,3,4].map(i => log[i+1][1]-log[i][1]),[windup,swing,recover,wait]);
  while (drill.phase !== 'windup') drill.step([0,1.5]);
  let glints = 0, high = 0;
  while (drill.phase === 'windup') { if (drill.glint) glints++; high = Math.max(high,drill.blade()[1][1]); drill.step([0,1.5]); }
  assert.ok(glints === 2 && high > 2 && drill.warning === 1);
  drill.stagger();
  let held = 0;
  while (drill.weak) { drill.step([0,1.5]); held++; }
  assert.equal(held,staggered+1);
});
test('the drill dummy turns to the hero before the blow and crosses the place in front of it', () => {
  for (const [x,z] of [[0,1.6],[1.6,0],[0,-1.6],[-1.2,1]]) {
    const drill = createDrill([0,0,0],0);
    while (drill.phase !== 'swing') drill.step([x,z]);
    let least = 9, yaw = drill.yaw;
    do {
      for (let k = 0; k <= 1; k += .1) {
        const [a,b] = drill.swept(k);
        for (let s = 0; s <= 1; s += .05) least = Math.min(least,Math.hypot(a[0]+(b[0]-a[0])*s-x,a[2]+(b[2]-a[2])*s-z));
      }
    } while (drill.step([0,-9]));
    assert.equal(drill.yaw,yaw,'it does not follow a hero who steps aside');
    assert.ok(least < .3,`${x},${z}: ${least}`);
  }
});
