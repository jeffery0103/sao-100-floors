// Moves Xi: gait, the loop of four attacks, the eleven waves, being struck and the bow. No Three.js and no DOM here.
import { createGait } from './gait.js';
import { begin, lengthOf, poseAt } from './moves.js';
import { createStrike } from './strike.js';
import { xi, gait as steps } from './xi-data.js';

const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
const mix = (a,b,k) => Array.isArray(a) ? a.map((v,i) => mix(v,b[i],k)) : a+(b-a)*k;
const smooth = (v,from = 0,to = 1) => { const k = clamp((v-from)/(to-from),0,1); return k*k*(3-2*k); };
const least = (a,b) => (a+b-Math.hypot(a-b,.02))/2;
const unit = v => v.map(x => x/Math.hypot(...v));
const sides = ['right','left'];
const {leg,sole} = steps, long = leg.upper+leg.lower, outward = side => side === 'right' ? 1 : -1;

// moves.js knows the sword hand only. Her free hand and head follow their keys on the same curves in a move of their own.
const second = path => path.filter(k => 'off' in k || 'nod' in k).map(k =>
  ({at:k.at,...('off' in k && {hand:k.off}),...('nod' in k && {twist:k.nod})}));
function start(raw, pose) {
  const times = raw.length ? {windup:5,active:0,recover:raw.length-5} : raw, from = {...pose,right:[0],left:[0]};
  // An attack that says nothing about the free hand brings it to its place in the guard.
  const path = raw.path.concat(raw.path.some(k => 'off' in k) ? [] : {at:lengthOf(times)*.4,off:xi.ready.off,nod:0}).sort((a,b) => a.at-b.at);
  return {length:lengthOf(times),main:begin({...times,path},from),
    side:begin({...times,path:second(path)},{...from,hand:pose.off,twist:pose.nod})};
}
function at({main,side}, t) {
  const pose = poseAt(main,t), {hand:off,twist:nod} = poseAt(side,t);
  return {...pose,off,nod};
}

// One foot of a move at step t, in the frame in which the move began: [forward, up, right, pitch, toes out, bend].
export function footAt(side, plan, first, t) {
  const own = plan.filter(s => s.side === side && s.from < t), step = own.at(-1);
  const from = own.length > 1 ? own.at(-2).at : [first[0],first[2],first[4]*outward(side)];
  if (!step) {
    // A foot caught in the air comes down where it is.
    const calm = 1-smooth(t,0,6);
    return [from[0],first[1]*calm,from[1],first[3]*calm,first[4],first[5]*calm];
  }
  const s = Math.min(1,(t-step.from)/(step.to-step.from)), far = Math.hypot(step.at[0]-from[0],step.at[1]-from[1]);
  const [f,r,toe] = mix(from,step.at,smooth(s,.06,.97)), power = clamp(far/.6,.25,1);
  const pitch = 34*power*smooth(s,0,.26)*(1-smooth(s,.34,.8))-10*power*smooth(s,.5,.86)*(1-smooth(s,.9,1));
  return [f,(.02+.055*power)*Math.sin(Math.PI*s)**1.4,r,pitch,toe*outward(side),clamp(pitch,0,sole.bend)*(1-smooth(s,.1,.5))];
}

export function createMotion() {
  const gait = createGait(steps), strike = createStrike(xi);
  const body = {x:0,y:0,z:0,yaw:0};
  let act = null, back = null, guard = 0, whole = 0, age = 0, pose, flow = 0;

  function put(x, z, yaw, fighting = false) {
    Object.assign(body,{x,z,yaw});
    strike.reset();
    act = back = null;
    guard = fighting ? 1 : 0;
    whole = 0;
    gait.reset({...body,mode:fighting ? 'combat' : 'walk'});
    pose = standing();
  }
  // The way her arm hangs and swings from the shoulder, as a spot on the chest.
  function hang({swing,bend,out}, side) {
    const rad = Math.PI/180, {shoulder:[f,r,u],upper,fore:lower} = xi, wide = Math.sin(out*rad), a = swing*rad, b = (swing+bend)*rad;
    return [f+upper*Math.sin(a)+lower*Math.sin(b),side*(r+upper*wide+lower*wide*.6),u-upper*Math.cos(a)*Math.cos(out*rad)-lower*Math.cos(b)];
  }
  // Walking, fencing steps and standing: the gait gives feet and hips, the sword follows the hips.
  function standing() {
    const base = gait.pose(), rest = resting(base), breath = Math.sin(age/60*2.1);
    const hips = mix([base.hips[0],base.hips[1]],rest.hips,whole), lean = mix(base.lean,rest.lean,whole);
    const from = rest.hips;
    return {...base,hips:[...hips,base.hips[2]],lean,twist:mix(base.twist+rest.twist*(1-whole),rest.twist,whole),nod:rest.nod,blade:unit(rest.blade),
      hand:rest.hand.map((v,i) => v+[hips[0]-from[0],base.hips[2],hips[1]-from[1]+breath*.004][i]),off:rest.off,
      flow:base.flow};
  }
  // After a move: back to the guard or to the hanging sword, whichever she needs by the time she gets there.
  function resting(base) {
    if (!back) return still(base);
    const here = at(back.move,back.t), there = still(base), k = smooth(back.t,back.move.length*.5,back.move.length);
    return Object.fromEntries(Object.keys(there).map(name => [name,mix(here[name],there[name],k)]));
  }
  function still(base) {
    const {carry,ready} = xi, free = base.arms.left, sword = base.arms.right.swing/90;
    const hand = carry.hand.map((v,i) => v+[sword*.22,0,Math.abs(sword)*.04][i]);
    const blade = [carry.blade[0],carry.blade[1],carry.blade[2]+sword*.2];
    const low = {...carry,hand,blade,off:hang(free,-1)}, k = smooth(guard);
    return Object.fromEntries(Object.keys(carry).map(name => [name,mix(low[name],ready[name],k)]));
  }
  function perform(raw, name, after) {
    const {x,z,yaw} = body, first = Object.fromEntries(sides.map(s => [s,pose[s].map((v,i) => i === 2 ? v+outward(s)*leg.rest : v)]));
    const {hips,yaw:turn,tilt,bank} = pose;
    act = {raw,name,after,move:start(raw,{...pose,hips:[hips[0],hips[1]]}),t:0,origin:{x,z,yaw},first,loose:{r:hips[2],turn,tilt,bank}};
    back = null;
    whole = 1;
  }
  function moving(dt, go) {
    const {raw,move,origin,first,loose} = act, before = at(move,act.t).step;
    act.t = Math.min(move.length,act.t+1);
    const now = at(move,act.t), gain = now.step-before;
    if (gain) go(-Math.cos(body.yaw)*gain,Math.sin(body.yaw)*gain);
    flow = mix(flow,-gain/dt*.07,.2);
    // Where the move's first spot lies from here. The feet stay on their marks even when a wall stops the body.
    const dx = origin.x-body.x, dz = origin.z-body.z, c = Math.cos(origin.yaw), s = Math.sin(origin.yaw);
    const off = [-dx*c+dz*s,-dx*s-dz*c], feet = {}, left = 1-smooth(act.t,0,8);
    let high = now.hips[1];
    const r = loose.r*left;
    for (const side of sides) {
      const [f,u,w,...how] = footAt(side,raw.feet,first[side],act.t), out = outward(side);
      feet[side] = [f+off[0],u,w+off[1]-out*leg.rest,...how];
      // Hips no higher than the legs allow. A heel behind may lift, a foot ahead may not be missed.
      const ahead = feet[side][0]-now.hips[0], flat = Math.hypot(ahead,w+off[1]-r-out*leg.hip[0]), reach = long*.985;
      high = least(high,u+sole.height+Math.sqrt(Math.max(.2,reach*reach-flat*flat))-leg.hip[1]+(ahead < 0 ? .05*smooth(-ahead,.12,.3) : 0));
    }
    pose = {...now,...feet,hips:[now.hips[0],high,r],yaw:loose.turn*left,tilt:loose.tilt*left,bank:loose.bank*left,flow,arms:gait.pose().arms};
    if (act.t < move.length) return;
    gait.adopt({...body},feet);
    const {name,after} = act;
    act = null;
    guard = after === 'carry' ? 0 : 1;
    if (name === 'combo') {
      strike.finish(now);
      back = {move:start({windup:4,active:0,recover:22,path:raw.settle},{...now,hips:pose.hips.slice(0,2),step:0}),t:0};
    } else back = {move:start({length:18,path:[{...xi[after],at:18}]},{...now,hips:pose.hips.slice(0,2),step:0}),t:0};
  }
  put(0,0,0);
  return {
    body,put,gait,
    get pose() { return pose; },
    get act() { return act && {name:act.name,t:act.t,length:act.move.length,hits:act.raw.hits ?? [],wave:act.raw.hits?.findLastIndex(([from]) => act.t >= from) ?? -1,index:strike.play?.index}; },
    // Puts one more attack of the loop in line.
    attack:() => strike.press('fire'),
    tide:() => { if (!act) perform(xi.tide,'tide',xi.tide.after); },
    // A hit breaks off whatever she is doing.
    hurt() { strike.reset(); perform(xi.hurt,'hurt',xi.hurt.after); },
    bow() { strike.reset(); perform(xi.bow,'bow',xi.bow.after); },
    // One step of 1/60 s. go moves the body by dx, dz as far as the ground allows.
    step({vx = 0,vz = 0,yaw = body.yaw,fighting = false} = {}, go = (dx,dz) => { body.x += dx; body.z += dz; }) {
      const dt = 1/60;
      age++;
      if (strike.begin(!act,() => ({...pose,hips:pose.hips.slice(0,2)}),gait.pose(),gait.stance())) perform(strike.play.raw,'combo','ready');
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
      body.yaw = yaw;
      if (vx || vz) go(vx*dt,vz*dt);
      gait.step({...body,vx:(body.x-x)/dt,vz:(body.z-z)/dt,mode:fighting ? 'combat' : 'walk',top:fighting ? 1.9 : 1.45},dt);
      pose = standing();
      flow = pose.flow;
    }
  };
}
