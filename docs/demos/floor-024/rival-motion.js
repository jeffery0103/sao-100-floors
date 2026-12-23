// Moves Yue: gait, the loop of four attacks, two skills, guard, dodges and gestures. No Three.js and no DOM here.
import { createGait } from './gait.js';
import { begin, lengthOf, onChest, poseAt } from './moves.js';
import { createStrike } from './strike.js';
import { yue, gait as steps } from './rival-data.js';

const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
const mix = (a,b,k) => Array.isArray(a) ? a.map((v,i) => mix(v,b[i],k)) : a+(b-a)*k;
const smooth = (v,from = 0,to = 1) => { const k = clamp((v-from)/(to-from),0,1); return k*k*(3-2*k); };
const least = (a,b) => (a+b-Math.hypot(a-b,.02))/2;
const unit = v => v.map(x => x/Math.hypot(...v));
const rad = Math.PI/180, sides = ['right','left'];
const {leg,sole} = steps, long = leg.upper+leg.lower, outward = side => side === 'right' ? 1 : -1;
// A point on the ground, [forward, right], seen by somebody who has turned to the left by so many degrees.
const turned = ([f,r],by) => { const c = Math.cos(by*rad), s = Math.sin(by*rad); return [f*c-r*s,f*s+r*c]; };
const round = by => by-360*Math.round(by/360);

// What moves.js does not know follows its keys on the same curves, each in a move of its own.
const own = ['gap','slip','lift','wing','free','nod','sway','turn','aside','freeHand','freeCurl'];
function start(raw, pose) {
  const length = raw.length ?? lengthOf(raw), times = {windup:5,active:0,recover:length-5}, from = {...pose,right:[0],left:[0],turn:0}, parts = {};
  for (const name of own) {
    const keys = raw.path.filter(k => name in k).map(k => ({at:k.at,hand:k[name]}));
    // What a move does not mention goes to its place in the guard.
    if (!keys.length) keys.push({at:length*.5,hand:yue.ready[name]});
    const move = begin({...times,path:keys},{...from,hand:pose[name]});
    parts[name] = {...move,tracks:{hand:move.tracks.hand}};
  }
  return {length,main:begin({...times,path:raw.path.map(({turn,...k}) => k)},from),parts};
}
function at({main,parts}, t) {
  const pose = poseAt(main,t);
  for (const name of own) pose[name] = poseAt(parts[name],t).hand;
  return pose;
}

// Two ends of what strikes, in character space: the point, everything before the hands, the butt, or the whole spear.
export function spearAt({hand,blade,gap,slip}, by) {
  const on = k => hand.map((v,i) => v+blade[i]*(k-slip));
  return {point:() => [on(yue.tip-.45),on(yue.tip)],shaft:() => [on(slip+gap+.12),on(yue.tip)],butt:() => [on(slip-.1),on(yue.butt)],
    whole:() => [on(yue.butt),on(yue.tip)]}[by]();
}

// One foot of a move at step t, in the frame in which the move began: [forward, up, right, pitch, degrees to the left,
// bend]. gone(t) is how far the body has come, for a foot that flies along with it.
function footAt(side, plan, first, t, gone) {
  const done = plan.filter(s => s.side === side && s.from < t);
  if (!done.length) {
    // A foot caught in the air comes down where it is.
    const calm = 1-smooth(t,0,6);
    return [first[0],first[1]*calm,first[2],first[3]*calm,first[4],first[5]*calm];
  }
  // Where a step puts the foot. One that only turns keeps its ball on the spot.
  const put = ([f,r,h],{at:goal,face}) => {
    if (goal) return goal;
    const [f0,r0] = turned([sole.ball,0],-h), [f1,r1] = turned([sole.ball,0],-face);
    return [f+f0-f1,r+r0-r1,face];
  };
  const step = done.at(-1), before = done.slice(0,-1).reduce(put,[first[0],first[2],first[4]]);
  const s = Math.min(1,(t-step.from)/(step.to-step.from)), k = smooth(s,.06,.97);
  if (!step.at) {
    const h = mix(before[2],step.face,smooth(s)), [f,r] = put(before,{face:h}), pitch = 12*Math.sin(Math.PI*s);
    return [f,0,r,pitch,h,pitch];
  }
  const far = Math.hypot(step.at[0]-before[0],step.at[1]-before[1]), power = clamp(far/.6,.25,1), {toes = 0,wide = 0,fly} = step;
  let [f,r,h] = mix(before,step.at,k);
  if (fly) {
    const [from,now,to] = [step.from,Math.min(t,step.to),step.to].map(gone);
    [f,r] = [0,1].map(i => now[i]+mix(before[i]-from[i],step.at[i]-to[i],k));
  }
  const heel = 34*power*smooth(s,0,.26)*(1-smooth(s,.34,.8)), land = 10*power*smooth(s,.5,.86)*(1-smooth(s,.9,1));
  const pitch = heel+(toes ? toes*smooth(s,.4,1) : -land);
  return [f,(fly ?? .02+.055*power)*Math.sin(Math.PI*s)**1.4,r+wide*Math.sin(Math.PI*k),pitch,h,clamp(pitch,0,sole.bend)*(toes ? 1 : 1-smooth(s,.1,.5))];
}

// The shaft slides through the left hand as far as the arm can follow it.
function within(pose) {
  const [f,r,u] = yue.shoulder, [a,b,c] = onChest(yue,pose,[f,-r,u]), far = pose.hand.map((v,i) => v-[a,b+pose.hips[2],c][i]);
  const reach = .96*(yue.upper+yue.lower), along = far.reduce((sum,v,i) => sum+v*pose.blade[i],0);
  const most = Math.sqrt(Math.max(0,along*along-far.reduce((sum,v) => sum+v*v,0)+reach*reach))-along;
  return pose.gap < 0 ? pose : {...pose,gap:mix(least(pose.gap,most),pose.gap,smooth(pose.free))};
}

export function createMotion() {
  const gait = createGait(steps), strike = createStrike(yue), body = {x:0,y:0,z:0,yaw:0};
  let act = null, back = null, guard = 0, whole = 0, fast = 0, going = 0, age = 0, pose, flow = 0;
  // Where he faces. The body turns away from it inside a move and comes back to it.
  let aim = 0;

  function put(x, z, yaw, fighting = false) {
    Object.assign(body,{x,z,yaw});
    aim = yaw;
    strike.reset();
    act = back = null;
    guard = fighting ? 1 : 0;
    whole = fast = going = 0;
    gait.reset({...body,mode:fighting ? 'combat' : 'walk'});
    pose = standing();
  }
  // Walking, fencing steps and standing: the gait gives feet and hips, the spear follows the hips.
  function standing() {
    const base = gait.pose(), rest = resting(base), breath = Math.sin(age/60*2.1), slow = Math.sin(age/60*1.27), {hips:from} = rest;
    const alive = guard*(1-whole), bounce = .008*alive*(1-going)*(1+Math.sin(age/60*4.2));
    const hips = mix([base.hips[0],base.hips[1]-bounce],from,whole);
    // At ease his weight is on the right leg and the butt stays on the ground.
    const tied = Math.max(guard,going,whole), ease = (1-tied)*(1-going);
    const ride = [hips[0]-from[0],base.hips[2],hips[1]-from[1]+breath*.004].map(v => v*tied);
    const blade = unit(rest.blade.map((v,i) => v+[0,.012*slow,.01*breath][i]*alive));
    return within({...base,hips:[...hips,base.hips[2]+rest.sway+ease*(.026+.003*slow)],tilt:base.tilt+ease*3.5,lean:mix(base.lean,rest.lean,whole),
      twist:mix(base.twist+rest.twist+alive*breath*1.2,rest.twist,whole)-ease*5,nod:rest.nod-ease*2,blade,
      hand:rest.hand.map((v,i) => v+ride[i]),gap:rest.gap,slip:rest.slip,lift:rest.lift,wing:rest.wing,free:rest.free,freeHand:rest.freeHand,freeCurl:rest.freeCurl,turn:rest.turn,aside:0,sway:rest.sway,flow:base.flow});
  }
  // After a move: back to the guard or to the upright spear, whichever he needs by the time he gets there.
  function resting(base) {
    const there = still(base);
    if (!back) return there;
    const here = at(back.move,back.t), k = smooth(back.t,back.move.length*.5,back.move.length);
    return Object.fromEntries(Object.keys(there).map(name => [name,mix(here[name],there[name],k)]));
  }
  // The way his left arm hangs and swings from the shoulder, as a spot on the chest.
  function hang({swing,bend,out}) {
    const {shoulder:[f,r,u],upper} = yue, lower = .262, wide = Math.sin(out*rad), a = swing*rad, b = (swing+bend)*rad;
    return [f+upper*Math.sin(a)+lower*Math.sin(b),-(r+upper*wide+lower*wide*.4)+.07*Math.max(0,a),u-upper*Math.cos(a)*Math.cos(out*rad)-lower*Math.cos(b)];
  }
  function still(base) {
    const {carry,trail,ready} = yue, swing = base.arms.right.swing/90, lift = going*(1-fast), k = smooth(guard);
    const upright = {...carry,hand:carry.hand.map((v,i) => v+[swing*.14-.02*lift,0,.09*lift+Math.abs(swing)*.05][i]),blade:[-.1*lift+swing*.12,.02,1]};
    const along = {...trail,hand:trail.hand.map((v,i) => v+[swing*.16,0,Math.abs(swing)*.04][i]),blade:[trail.blade[0],trail.blade[1]-swing*.12,trail.blade[2]+swing*.06]};
    const freeHand = hang(base.arms.left);
    return Object.fromEntries(Object.keys(carry).map(name => [name,mix(name === 'freeHand' ? freeHand : mix(upright[name],along[name],fast),ready[name],k)]));
  }
  function perform(raw, name) {
    // A move that is broken off in the middle of a turn ends facing the same way.
    const left = round(pose.turn), {x,z} = body, {hips,yaw,tilt,bank,sway} = pose;
    aim = body.yaw-left*rad;
    const first = Object.fromEntries(sides.map(side => {
      const [f,u,r,pitch,toe,bend] = pose[side], [a,b] = turned([f,r+outward(side)*leg.rest],-left);
      return [side,[a,u,b,pitch,left-toe,bend]];
    }));
    act = {raw,name,move:start(raw,{...pose,turn:left,aside:0,hips:hips.slice(0,2)}),t:0,origin:{x,z,yaw:aim},first,loose:{r:hips[2]-sway,yaw,tilt,bank}};
    back = null;
    whole = 1;
  }
  function moving(dt, go) {
    const {raw,name,move,origin,first,loose} = act, before = at(move,act.t);
    act.t = Math.min(move.length,act.t+1);
    const now = at(move,act.t), c = Math.cos(origin.yaw), s = Math.sin(origin.yaw), ahead = now.step-before.step, right = now.aside-before.aside;
    body.yaw = origin.yaw+now.turn*rad;
    if (ahead || right) go(-c*ahead-s*right,s*ahead-c*right);
    flow = mix(flow,-ahead/dt*.07,.2);
    // Where he is, seen from the spot of the beginning. The feet stay on their marks even when a wall stops the body.
    const dx = body.x-origin.x, dz = body.z-origin.z, here = [-dx*c+dz*s,-dx*s-dz*c], left = 1-smooth(act.t,0,8), feet = {};
    const gone = t => { const {step,aside} = at(move,t); return [step,aside]; }, r = now.sway+loose.r*left;
    let high = now.hips[1];
    for (const side of sides) {
      const [f,u,w,pitch,h,bend] = footAt(side,raw.feet,first[side],act.t,gone), [a,b] = turned([f-here[0],w-here[1]],now.turn), out = outward(side);
      feet[side] = [a,u,b-out*leg.rest,pitch,round(now.turn-h),bend];
      // Hips no higher than the legs allow. A heel behind may lift, a foot ahead may not be missed.
      const on = a-now.hips[0], flat = Math.hypot(on,b-r-out*leg.hip[0]), reach = long*.985;
      high = least(high,u+sole.height+Math.sqrt(Math.max(.2,reach*reach-flat*flat))-leg.hip[1]+(on < 0 ? .06*smooth(-on,.12,.35) : 0));
    }
    const was = pose.hips[1];
    high = clamp(high,was-.05,was+.05);
    // Where the legs hold the hips down, the hands come along.
    const hand = now.hand.map((v,i) => i === 2 ? v+high-now.hips[1] : v);
    pose = within({...now,...feet,hand,hips:[now.hips[0],high,r],yaw:loose.yaw*left,tilt:loose.tilt*left,bank:loose.bank*left,flow,arms:gait.pose().arms});
    if (act.t === move.length && !raw.hold && !raw.stay) finish(raw,name,now);
  }
  // The move is over: the gait takes the feet, the spear goes back to its place.
  function finish({after = 'ready',settle}, name, now) {
    gait.adopt({...body},{right:pose.right,left:pose.left});
    act = null;
    guard = after === 'carry' ? 0 : 1;
    going = fast = 0;
    if (name === 'combo') strike.finish(now);
    const path = settle ?? [{...yue[after],at:18}];
    pose = {...pose,turn:round(now.turn),aside:0};
    back = {move:start({length:path.at(-1).at,path},{...pose,hips:pose.hips.slice(0,2)}),t:0};
  }
  put(0,0,0);
  return {
    body,put,gait,
    get pose() { return pose; },
    get act() { return act && {name:act.name,raw:act.raw,t:act.t,length:act.move.length,hits:act.raw.hits ?? [],index:strike.play?.index}; },
    // Puts one more attack of the loop in line.
    attack:() => strike.press('fire'),
    skill(name) { if (!act) perform(yue.skills[name],name); },
    dodge(way) { if (!act) perform(yue.dodges[way],'dodge'); },
    parry() { if (!act || act.name === 'block') perform(yue.parry,'parry'); },
    // Held up until block(false).
    block(on) {
      if (on && !act) perform(yue.block,'block');
      else if (!on && act?.name === 'block') finish(act.raw,'block',pose);
    },
    // hurt, stagger, kneel, win, greet: they break off whatever he is doing.
    play(name) { strike.reset(); perform(yue[name],name); },
    // One step of 1/60 s. go moves the body by dx, dz as far as the ground allows.
    step({vx = 0,vz = 0,yaw = aim,fighting = false,run = false} = {}, go = (dx,dz) => { body.x += dx; body.z += dz; }) {
      const dt = 1/60;
      age++;
      if (strike.begin(!act,() => ({...pose,hips:pose.hips.slice(0,2)}),gait.pose(),gait.stance())) perform(strike.play.raw,'combo');
      if (act) {
        if (act.name === 'combo') strike.advance();
        moving(dt,go);
        return;
      }
      strike.advance();
      if (back && ++back.t > back.move.length) back = null;
      guard = clamp(guard+(fighting ? 1 : -1)/26,0,1);
      whole = back ? 1-smooth(back.t,0,back.move.length) : 0;
      const {x,z} = body;
      aim = yaw;
      body.yaw = yaw+resting(gait.pose()).turn*rad;
      if (vx || vz) go(vx*dt,vz*dt);
      const speed = Math.hypot(body.x-x,body.z-z)/dt, soon = 1-Math.exp(-dt/.16);
      going = mix(going,smooth(speed,.1,.9),soon);
      fast = mix(fast,run ? smooth(speed,2.4,4) : 0,soon);
      gait.step({...body,vx:(body.x-x)/dt,vz:(body.z-z)/dt,mode:fighting ? 'combat' : run ? 'run' : 'walk',top:fighting ? 2.6 : run ? 5.4 : 1.6},dt);
      pose = standing();
      flow = pose.flow;
    }
  };
}
