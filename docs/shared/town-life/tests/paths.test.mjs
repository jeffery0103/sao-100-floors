import test from 'node:test';
import assert from 'node:assert/strict';
import { chat, createCrowd, createWalker, fit, routeFrom, sample } from '../walk.js';

const seeded = (s = 1) => () => { s = (s*16807) % 2147483647; return (s-1)/2147483646; };
// An L-shaped street 6 m wide: east along y = 0, then north along x = 30. Everything else is wall.
const streets = [{id:'ell',path:[[-30,0],[30,0],[30,40]]},{id:'wide',path:[[-40,0],[40,0]]}];
const free = (x, y) => (Math.abs(y) < 3 && x > -32 && x < 33) || (Math.abs(x-30) < 3 && y > -3 && y < 42);
const wide = (x, y) => Math.abs(y) < 4 && Math.abs(x) < 42;
const spread = a => Math.max(...a)-Math.min(...a);

test('corners are rounded: the heading turns a little at a time and the curve stays on free ground', () => {
  const sharp = routeFrom(streets,{streets:['ell']},{round:0}), round = routeFrom(streets,{streets:['ell']});
  assert.equal(sharp.corners.length,0);
  assert.equal(round.corners.length,1);
  assert.equal(round.length,sharp.length);
  fit(round,free);
  let most = 0, last = null;
  for (let s=0;s<=round.length;s+=.25) {
    const p = sample(round,s), h = Math.atan2(p.ty,p.tx);
    assert.ok(free(p.x,p.y),`off the street at ${s}`);
    if (last !== null) most = Math.max(most,Math.abs(Math.atan2(Math.sin(h-last),Math.cos(h-last))));
    last = h;
  }
  // A right angle over 4 m of curve: about 0.2 rad per quarter metre, never the whole 1.57 at once.
  assert.ok(most < .25,`${most}`);
  const corner = sample(round,60);
  assert.ok(corner.bend > .8 && Math.hypot(corner.x-30,corner.y) > .3,'the curve cuts inside the corner');
});

test('a walker meanders, varies his pace, eases his turns and never steps on a blocked cell', () => {
  const route = routeFrom(streets,{streets:['ell']});
  fit(route,free);
  // A barrel in the middle of the street: the walker gets round it or turns back, but never stands in it.
  const blocked = (x, y) => Math.hypot(x-10,y) < .5;
  const ok = (x, y) => free(x,y) && !blocked(x,y);
  const w = createWalker(route,{speed:1.1,lane:0,rng:seeded(7)});
  const offs = [], pace = [];
  let yaw = w.yaw, jump = 0;
  for (let t=0;t<200;t+=.05) {
    w.update(.05,null,ok);
    assert.ok(ok(w.x,w.y),`blocked at ${t}`);
    if (w.mode === 'walk') { offs.push(w.off); pace.push(w.v); }
    jump = Math.max(jump,Math.abs(Math.atan2(Math.sin(w.yaw-yaw),Math.cos(w.yaw-yaw))));
    yaw = w.yaw;
  }
  assert.ok(spread(offs) > .3,`the line wanders ${spread(offs)}`);
  assert.ok(spread(pace) > .25,`the pace varies ${spread(pace)}`);
  assert.ok(jump <= .05*3.5+1e-9,`turns at most 3.5 rad/s, got ${jump/.05}`);
  // The meander can be switched off: then he keeps his lane.
  const plain = createWalker(route,{speed:1.1,lane:0,meander:0,vary:0,brisk:0,rng:seeded(7)});
  const flat = [];
  for (let t=0;t<30;t+=.1) { plain.update(.1,null,free); flat.push(plain.off); }
  assert.ok(spread(flat) < 1e-6);
});

test('the same seed walks the same way', () => {
  const route = routeFrom(streets,{streets:['ell']});
  fit(route,free);
  const run = () => { const w = createWalker(route,{rng:seeded(11)}), out = []; for (let t=0;t<60;t+=.1) { w.update(.1,null,free); out.push(w.x.toFixed(4),w.y.toFixed(4)); } return out.join(); };
  assert.equal(run(),run());
});

test('walkers coming head-on pass each other, and two who meet may stop to talk face to face', () => {
  const route = routeFrom(streets,{streets:['wide']});
  fit(route,wide);
  const a = createWalker(route,{speed:1.2,start:10,lane:0,meander:0,rng:seeded(2)});
  const b = createWalker(route,{speed:1.2,start:60,lane:0,meander:0,rng:seeded(3)});
  b.dir = -1;
  let least = Infinity;
  for (let t=0;t<40;t+=.05) {
    a.update(.05,null,wide,[b]); b.update(.05,null,wide,[a]);
    least = Math.min(least,Math.hypot(a.x-b.x,a.y-b.y));
  }
  assert.ok(least > .55,`they came within ${least} m`);
  assert.ok(a.s > 40 && b.s < 30,'both went on their way');
  // Chat: two walkers side by side always stop when chance is 1, and face each other.
  const c = createWalker(route,{start:20,lane:-.4,rng:seeded(4)}), d = createWalker(route,{start:20.5,lane:.4,rng:seeded(5)});
  c.update(.1,null,wide); d.update(.1,null,wide);
  chat([c,d],seeded(1),{chance:1});
  assert.deepEqual([c.mode,c.clip,d.mode,d.clip],['stop','Talk','stop','Talk']);
  for (let t=0;t<2;t+=.05) { c.update(.05,null,wide); d.update(.05,null,wide); }
  const face = Math.atan2(d.x-c.x,-(d.y-c.y));
  assert.ok(Math.abs(Math.atan2(Math.sin(c.yaw-face),Math.cos(c.yaw-face))) < .5,'c looks at d');
});

test('the crowd keeps apart and clear of the player, walks in pairs, and a child runs loops round his companion', () => {
  const route = routeFrom(streets,{streets:['wide']});
  fit(route,wide);
  const crowd = createCrowd([route],24,{rng:seeded(9),pairs:.3});
  const pairs = crowd.members.filter(m => m.leader);
  assert.ok(pairs.length >= 3,`${pairs.length} pairs`);
  pairs[0].kid = true;
  const player = {x:0,y:0};
  let close = 0, checks = 0, playerClose = 0, steps = 0;
  const kidGap = [];
  for (let t=0;t<120;t+=.05) {
    crowd.update(.05,12,player);
    if (t < 10) continue;
    steps++;
    const ms = crowd.members;
    for (let i=0;i<ms.length;i++) {
      if (Math.hypot(ms[i].x-player.x,ms[i].y-player.y) < .45) playerClose++;
      for (let j=i+1;j<ms.length;j++) {
        if (ms[j].leader === ms[i] || ms[i].leader === ms[j]) continue;
        checks++;
        if (Math.hypot(ms[i].x-ms[j].x,ms[i].y-ms[j].y) < .35) close++;
      }
    }
    for (const m of ms) assert.ok(wide(m.x,m.y),'on the street');
    const k = pairs[0];
    kidGap.push(Math.hypot(k.x-k.leader.x,k.y-k.leader.y));
  }
  assert.ok(close/checks < 2e-4,`${close} overlaps in ${checks}`);
  assert.ok(playerClose/steps < .05,`${playerClose} touches of the player`);
  // Grown-ups of a pair walk side by side; the child stays within a few metres but keeps changing distance.
  const p = pairs[1];
  assert.ok(Math.hypot(p.x-p.leader.x,p.y-p.leader.y) < 1.5);
  assert.ok(Math.max(...kidGap) < 3 && spread(kidGap) > .8,`child gap ${Math.min(...kidGap)}..${Math.max(...kidGap)}`);
  assert.ok(pairs[0].pace > 0);
});
