// Yue as an opponent: what he does and when the duel is over. No Three.js here, only the motions of rival-motion.js.
// Positions are scene metres; he faces the way the motion calls forward, (-cos yaw, sin yaw).
import { createMotion, spearAt } from './rival-motion.js';
import { place } from './moves.js';

const rate = 1/60, near = .85;
// first: ends in a draw (he or the player is down to the share `end`, or the time is up). again: one of them wins.
export const duels = {
  first:{health:3600,draw:{rival:.5,player:.4},limit:75,pause:[50,110]},
  // The rematch is meant to be won, but not for free: more health, quicker pauses, longer combos, 1.5 times the damage, and he wins at 30% of the player's health.
  again:{health:5400,yield:{player:.3},pause:[16,46],hit:1.5,chain:3}
};
const aftermath = 150; // steps between the last blow and the end of the piece

export function createDuel({mode = 'first', ring, random = Math.random, stand = () => 0} = {}) {
  const rules = duels[mode], motion = createMotion(), {body} = motion, struck = {set:new Set(),key:''};
  const duel = {
    mode,hit:rules.hit ?? 1,health:rules.health,most:rules.health,result:null,over:false,time:0,hits:0,
    wait:70,poise:0,combo:0,chain:0,left:0,
    ends:[[0,0,0],[0,0,0]],before:[[0,0,0],[0,0,0]]
  };
  let player = {x:0,y:0,z:0,share:1,down:false}, free = false, fall = 0;
  // Start: opposite the player, on the far side of the ring's middle.
  function put(x, z) {
    const dx = ring.x-x, dz = ring.z-z, length = Math.hypot(dx,dz) || 1, rx = ring.x+dx/length*ring.r*.45, rz = ring.z+dz/length*ring.r*.45;
    motion.put(rx,rz,facing(x,z,rx,rz),true);
    body.y = stand(rx,rz);
    sweep();
    duel.before = duel.ends.map(p => [...p]);
  }
  const facing = (x, z, fx = body.x, fz = body.z) => Math.atan2(z-fz,-(x-fx));
  // Never leaves the ring and never stands inside the player.
  function go(dx, dz) {
    let x = body.x+dx, z = body.z+dz;
    const out = Math.hypot(x-ring.x,z-ring.z);
    if (out > ring.r) { x = ring.x+(x-ring.x)/out*ring.r; z = ring.z+(z-ring.z)/out*ring.r; }
    const was = Math.hypot(body.x-player.x,body.z-player.z), now = Math.hypot(x-player.x,z-player.z);
    if (now < near && now < was) {
      const k = Math.max(0,(now-near)/(was-now || 1));
      x = body.x+dx*Math.max(0,Math.min(1,1+k));
      z = body.z+dz*Math.max(0,Math.min(1,1+k));
      if (Math.hypot(x-player.x,z-player.z) < near-.05) return;
    }
    body.x = x;
    body.z = z;
    body.y = stand(x,z);
  }
  const striking = () => {
    const act = motion.act;
    return act?.hits.findIndex(([from,to]) => act.t >= from-1 && act.t <= to+1) ?? -1;
  };
  function sweep() {
    const {pose,act} = motion;
    duel.before = duel.ends;
    duel.ends = spearAt(pose,act?.raw.by ?? 'whole').map(p => place([body.x,body.y,body.z],body.yaw,p));
  }
  function choose(far) {
    const roll = random();
    if (far > 4.4) return roll < .5 ? 'lunge' : 'close';
    if (far > 1.9) return roll < .5 ? 'combo' : roll < .75 ? 'lunge' : roll < .9 ? 'close' : 'side';
    return roll < .45 ? 'combo' : roll < .75 ? 'whirl' : 'back';
  }
  function pick(far) {
    const want = choose(far);
    if (want === 'combo') { duel.chain = (rules.chain ?? 2)+Math.floor(random()*2); motion.attack(); }
    else if (want === 'lunge' || want === 'whirl') motion.skill(want);
    else if (want === 'back') motion.dodge('back');
    else if (want === 'side') motion.dodge(random() < .5 ? 'left' : 'right');
    if (want === 'close') duel.left = 40;
    return want;
  }
  function judge() {
    if (duel.result) return;
    const {draw,yield:give} = rules;
    if (mode === 'first') {
      if (duel.health <= duel.most*draw.rival || player.share <= draw.player || duel.time >= rules.limit) duel.result = 'draw';
    } else if (duel.health <= 0) duel.result = 'win';
    else if (player.share <= give.player || player.down) duel.result = 'lose';
    if (!duel.result) return;
    fall = aftermath;
    duel.chain = 0;
    if (duel.result === 'win') motion.play('kneel');
    else if (duel.result === 'lose') motion.play('win');
    else motion.play('greet');
  }
  // One step of 1/60 s. `state` is the player: {x,y,z,share,down}.
  duel.step = state => {
    player = state;
    duel.time += rate;
    if (fall) {
      motion.step({fighting:false},go);
      sweep();
      if (--fall === 0) duel.over = true;
      return;
    }
    judge();
    const dx = player.x-body.x, dz = player.z-body.z, far = Math.hypot(dx,dz) || 1, current = motion.act;
    duel.poise = Math.max(0,duel.poise-3);
    let vx = 0, vz = 0;
    if (!current) {
      if (duel.left > 0) { duel.left--; } else if (duel.wait > 0) duel.wait--;
      const speed = far > 3 || duel.left > 0 && far > 1.9 ? 2.4 : far < 1.5 ? -1.4 : 0, strafe = (duel.wait%90 < 45 ? 1 : -1)*.8;
      vx = dx/far*speed-dz/far*strafe;
      vz = dz/far*speed+dx/far*strafe;
      if (!duel.result && duel.wait <= 0 && duel.left <= 0) {
        duel.last = pick(far);
        duel.wait = rules.pause[0]+Math.floor(random()*(rules.pause[1]-rules.pause[0]));
      }
    } else if (duel.chain > 0 && current.name === 'combo' && current.t > (current.hits[0]?.[1] ?? 0)) {
      motion.attack();
      duel.chain--;
    }
    motion.step({vx,vz,yaw:facing(player.x,player.z),fighting:true},go);
    sweep();
    const now = motion.act, hit = striking();
    if (!now || hit < 0) struck.key = '';
    else {
      const key = now.name+(now.index ?? '')+':'+hit;
      if (key !== struck.key) { struck.key = key; struck.set = new Set(); }
    }
  };
  // What the player's sword did to him. The blow stands in his guard of a move for a moment, but a heavy run of them staggers him.
  duel.hurt = value => {
    if (duel.result) return;
    duel.health = Math.max(0,duel.health-value);
    duel.hits++;
    duel.poise += value;
    if (duel.poise >= 1500 && !duel.result) {
      duel.poise = 0;
      duel.chain = 0;
      motion.play(duel.health < duel.most*.4 ? 'stagger' : 'hurt');
      duel.wait = 40;
    }
  };
  duel.parried = () => {
    if (duel.result) return;
    duel.chain = 0;
    motion.play('stagger');
    duel.wait = 45;
  };
  // The blade of the striker: [hilt, tip] at share k of the step.
  duel.blade = k => duel.ends.map((p,i) => p.map((v,j) => duel.before[i][j]+(v-duel.before[i][j])*k));
  Object.defineProperties(duel,{
    motion:{value:motion},
    striking:{get() { return !duel.result && striking() >= 0; }},
    index:{get() { return Math.max(0,striking()); }},
    struck:{get() { return struck.set; }},
    share:{get() { return duel.health/duel.most; }}
  });
  duel.put = put;
  return duel;
}
