// The drill dummy as rules: it waits, draws its arm back, swings it across the front and goes back. No Three.js here.
import { dummies } from './combat-data.js';
import { near } from './mover.js';

const {range,wait,windup,swing,recover,staggered,turn,shoulder,length,arm} = dummies.drill;
const unit = v => v.map(x => x/Math.hypot(...v));
// Between two directions, at an even speed.
function turned(a, b, k) {
  const p = unit(a), q = unit(b), angle = Math.acos(Math.min(1,Math.max(-1,p.reduce((s,v,i) => s+v*q[i],0))));
  return angle < 1e-6 ? q : p.map((v,i) => (v*Math.sin((1-k)*angle)+q[i]*Math.sin(k*angle))/Math.sin(angle));
}
const ease = k => k*k*(3-2*k);
const spans = {wait,windup,swing,recover,staggered};
const after = {wait:'windup',windup:'swing',swing:'recover',recover:'wait',staggered:'wait'};

// foot is [x, y, z], facing the angle of the model about y: 0 looks along +z.
export function createDrill(foot, facing) {
  let phase = 'wait', t = 0, yaw = facing, from = arm.rest, slowed = 0;
  // Direction of the arm as [its right, up, forward], t steps into the phase.
  function pointed(at) {
    if (phase === 'wait') return turned(from,arm.rest,ease(Math.min(1,at/20)));
    if (phase === 'windup') return turned(arm.rest,arm.back,ease(Math.min(1,at/(windup*.6))));
    if (phase === 'swing') return at < swing/2 ? turned(arm.back,arm.front,at*2/swing) : turned(arm.front,arm.end,at*2/swing-1);
    if (phase === 'recover') return turned(arm.end,arm.rest,ease(at/recover));
    return turned(from,arm.thrown,1-(1-Math.min(1,at/10))**2);
  }
  const place = ([r,u,f],[x,y,z]) => [x-r*Math.cos(yaw)+f*Math.sin(yaw),y+u,z+r*Math.sin(yaw)+f*Math.cos(yaw)];
  // The wooden sword as [pivot, tip] in the world.
  function blade(at = t) {
    const pivot = place(shoulder,foot);
    return [pivot,place(pointed(at).map(v => v*length),pivot)];
  }
  function enter(next) {
    from = pointed(t);
    phase = next;
    t = 0;
  }
  return {
    blade,
    // The same within the last step, at share k of it.
    swept:k => blade(t-1+k),
    get phase() { return phase; },
    get t() { return t; },
    get yaw() { return yaw; },
    // How far the warning has come, 0 to 1. It stays up until the swing is over.
    get warning() { return phase === 'windup' ? Math.min(1,t/10) : phase === 'swing' ? 1 : phase === 'recover' ? Math.max(0,1-t/10) : 0; },
    // Two glints count the blow in: as the arm goes up, and just before it comes.
    get glint() { return phase === 'windup' && (t === 4 || t === windup-10); },
    get weak() { return phase === 'staggered'; },
    // One step. Returns true while the arm can hit.
    step(target) {
      // Held back, it moves in every second step only.
      if (slowed && --slowed%2) return phase === 'swing';
      const dx = target[0]-foot[0], dz = target[1]-foot[2], watched = Math.hypot(dx,dz) < range;
      if (phase === 'wait' && !watched) { t = Math.min(t+1,20); return false; }
      if (phase === 'wait' || phase === 'windup' && t < windup/2) {
        yaw += Math.min(turn/60,Math.max(-turn/60,near(Math.atan2(dx,dz),yaw)));
      }
      if (t >= spans[phase]) enter(after[phase]);
      t++;
      return phase === 'swing';
    },
    // The swing has been parried.
    stagger() { enter('staggered'); },
    slow(steps) { slowed = steps; }
  };
}
