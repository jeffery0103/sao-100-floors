// Character space is [forward, right, up] in metres from the spot between the feet. Angles are degrees, time is in steps.
import { elbow } from './ik.js';

const add = (a,b,k = 1) => a.map((v,i) => v+b[i]*k);
const scale = (a,k) => a.map(v => v*k);
const dot = (a,b) => a.reduce((sum,v,i) => sum+v*b[i],0);
const unit = a => scale(a,1/Math.hypot(...a));
const clamp = (v,low,high) => Math.min(high,Math.max(low,v));

const flat = {read:v => [v].flat(), toward:(p,q) => add(q,p,-1), go:add};
const sphere = {
  read:unit,
  toward(p,q) {
    const side = add(q,p,-dot(p,q)), length = Math.hypot(...side);
    return scale(side,length < 1e-9 ? 0 : Math.atan2(length,dot(p,q))/length);
  },
  go(p,v,k = 1) {
    const angle = Math.hypot(...v)*k;
    return Math.abs(angle) < 1e-9 ? p : add(scale(p,Math.cos(angle)),unit(v),Math.sin(angle));
  }
};
const channels = {hand:flat,blade:sphere,twist:flat,lean:flat,hips:flat,right:flat,left:flat,step:flat};
// Only some skills use these: how far the left arm leaves its usual place (0 to 1), its hand and what it points, and the
// whole body turned about its own axis, tumbled forward, lifted, and moved around the target.
const extras = {off:flat,offHand:flat,offBlade:sphere,turn:flat,flip:flat,rise:flat,round:flat};
const kinds = {...channels,...extras};

// Speed through a key: the harmonic mean of both sides, so holds stay still and a swing does not overshoot.
function through(before,after) {
  const p = Math.hypot(...before), q = Math.hypot(...after);
  return p && q ? scale(add(before,after),2*p*q/(p+q)**2) : scale(before,0);
}
function track(keys,name) {
  const {read,toward} = kinds[name];
  const points = keys.filter(k => name in k).map(k => ({at:k.at,value:read(k[name])}));
  points.forEach((here,i) => {
    const before = points[i-1], after = points[i+1];
    here.speed = before && after ? through(scale(toward(here.value,before.value),-1/(here.at-before.at)),
      scale(toward(here.value,after.value),1/(after.at-here.at))) : scale(here.value,0);
  });
  return points;
}
function sample(move,name,t) {
  const {toward,go} = kinds[name], points = move.tracks[name];
  const i = Math.max(0,points.findLastIndex(p => p.at <= t)), a = points[i], b = points[i+1];
  if (!b) return a.value;
  const span = b.at-a.at, u = Math.max(0,t-a.at)/span;
  let curve = [a.value,go(a.value,a.speed,span/3),go(b.value,b.speed,-span/3),b.value];
  while (curve.length > 1) curve = curve.slice(1).map((q,j) => go(curve[j],toward(curve[j],q),u));
  return curve[0];
}

export const lengthOf = move => move.windup+move.active+move.recover;

// Every move starts from wherever the body is. The feet wait until four steps before the hit,
// so an attack that is not confirmed yet can lift the arm without taking a step.
export function begin(move,pose) {
  const {right,left} = pose;
  const keys = [{...pose,at:0,step:0},{at:move.windup-4,step:0,right,left},...move.path];
  for (const name in extras) {
    const first = move.path.find(k => name in k);
    const scalar = kinds[name] === flat && name !== 'offHand';
    // A whole turn is as good as none.
    if (name === 'turn' || name === 'flip') keys[0][name] = (pose[name] ?? 0)-360*Math.round((pose[name] ?? 0)/360);
    else if (first) keys[0][name] = scalar ? pose[name] ?? 0 : first[name];
    // What the pose brings along and the move does not use dies away.
    if (!first && scalar && keys[0][name]) keys.push({at:lengthOf(move),[name]:0});
  }
  return {...move,tracks:Object.fromEntries(Object.keys(kinds).filter(name => name in channels || keys.some(k => k[name])).map(name => [name,track(keys,name)]))};
}
// The feet of an attack leave from where the gait has put them at step t: [forward, up, right, pitch, toes out, bend].
// The data only says where the stepping foot goes. The rest comes from the hero's stance: a lifted foot points its toes
// up in front and down behind, and one that lands in front points ahead. The other foot comes down where it is.
export function refoot(move,t,feet,stance) {
  const tracks = {...move.tracks};
  for (const side of ['right','left']) {
    const [f,u,...how] = feet[side], [,,r,,toe] = stance[side];
    const wide = ([f,u]) => [f,u,r,f < -.2 ? Math.min(40,u*286) : -Math.min(20,u*286),f > .1 ? Math.min(toe,20) : toe,0];
    const keys = [{at:t,[side]:feet[side]},...move.path.filter(k => side in k && k.at > t).map(k => ({at:k.at,[side]:wide(k[side])}))];
    if (move.windup-4 > t) keys.splice(1,0,{at:move.windup-4,[side]:[f,0,...how]});
    tracks[side] = track(keys,side);
  }
  return {...move,tracks};
}
export function poseAt(move,t) {
  const at = clamp(t,0,lengthOf(move));
  const pose = {};
  for (const name in move.tracks) {
    const value = sample(move,name,at);
    pose[name] = value.length > 1 ? value : value[0];
  }
  return pose;
}
export function bladeAt(hero,move,t) {
  const at = clamp(t,0,lengthOf(move)), hilt = sample(move,'hand',at), blade = [hilt,add(hilt,sample(move,'blade',at),hero.bladeLength)];
  return move.tracks.turn || move.tracks.flip || move.tracks.rise ? blade.map(p => tumbled(poseAt(move,at),p)) : blade;
}
// The middle of the body, which it turns about.
export const middle = 1;
export function tumbled({turn = 0,flip = 0,rise = 0},[f,r,u]) {
  const a = turn*Math.PI/180, b = flip*Math.PI/180, h = u-middle, forward = f*Math.cos(b)+h*Math.sin(b);
  return [forward*Math.cos(a)+r*Math.sin(a),r*Math.cos(a)-forward*Math.sin(a),middle+rise+h*Math.cos(b)-f*Math.sin(b)];
}
// What a hit is made with, as two points: the sword in the right or the left hand, the left fist, a foot or the shoulders.
export function limbAt(hero,move,t,by = 'right') {
  if (by === 'right' || by === 'both') return bladeAt(hero,move,t);
  const pose = poseAt(move,t), points = {
    left:() => [pose.offHand,add(pose.offHand,pose.offBlade,hero.bladeLength)],
    fist:() => [add(pose.offHand,pose.offBlade,-.3),add(pose.offHand,pose.offBlade,.1)],
    kick:() => [[pose.hips[0],.1,.85+pose.hips[1]],[pose.right[0]+.1,.1,pose.right[1]+.06]],
    body:() => [onChest(hero,pose,[0,0,1]),onChest(hero,pose,[.5,pose.twist > 0 ? .3 : -.3,1.2])]
  }[by]();
  return points.map(p => tumbled(pose,p));
}

// A point fixed to the chest. Positive twist brings the right shoulder forward, positive lean bows.
export function onChest(hero,{twist,lean,hips},[f,r,u]) {
  const a = twist*Math.PI/180, b = lean*Math.PI/180, h = u-hero.waist;
  const forward = f*Math.cos(a)+r*Math.sin(a);
  return [hips[0]+forward*Math.cos(b)+h*Math.sin(b),r*Math.cos(a)-f*Math.sin(a),
    hero.waist+hips[1]+h*Math.cos(b)-forward*Math.sin(b)];
}
// The elbow hangs down and back with a low hand and comes forward as the hand goes over the head.
export function armAt(hero,pose) {
  const shoulder = onChest(hero,pose,hero.shoulder);
  const raised = (pose.hand[2]-shoulder[2])/(hero.upper+hero.lower), a = pose.twist*Math.PI/180;
  const f = .9*raised-.2, r = .5;
  const pole = [f*Math.cos(a)+r*Math.sin(a),r*Math.cos(a)-f*Math.sin(a),-.7];
  return {shoulder,...elbow(shoulder,pose.hand,hero.upper,hero.lower,pole)};
}
export function place([x,y,z],facing,[f,r,u]) {
  const c = Math.cos(facing), s = Math.sin(facing);
  return [x-c*f-s*r,y+u,z+s*f-c*r];
}
