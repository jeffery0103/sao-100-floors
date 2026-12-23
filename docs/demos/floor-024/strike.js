// The attacks of one hero: which one is next, how far it has come, and the way back to the guard. No Three.js here.
import { late } from './combat-data.js';
import { begin, lengthOf, poseAt, refoot } from './moves.js';

const buffer = 9; // steps a click waits while no attack can begin
const smooth = k => { const v = Math.min(1,Math.max(0,k)); return v*v*(3-2*v); };
const other = {right:'left',left:'right'};
export const stepOf = move => move.path.findLast(k => 'step' in k).step;
// The turns the feet take in a move, as [first step, foot that moves]. A third value that is true frees both feet.
export const turnsOf = ({foot}) => Array.isArray(foot) ? foot : [[0,foot]];

export function createStrike({moves}) {
  let press = null, play = null, rest = null, next = 0, clock = 0;
  const follow = (path,pose,hold = false) => { rest = {move:begin({windup:4,active:0,recover:path.at(-1).at-4,path},pose),t:0,hold}; };
  return {
    get play() { return play; },
    get rest() { return rest; },
    get next() { return next; },
    // True when the click is taken. One click waits at a time.
    press(phase) {
      if (phase === 'cancel') {
        if (press && !press.confirmed) press = null;
      } else if (phase === 'stop') {
        if (press) Object.assign(press,{at:clock,confirmed:true});
      } else {
        if (press?.confirmed) return false;
        press = {at:clock,confirmed:phase === 'fire'};
      }
      return true;
    },
    forget() { press = null; },
    // Breaks the attack off. The sword returns to the guard from wherever it is.
    leave(shown) {
      if (!play) return;
      follow(play.raw.settle,shown);
      next = 0;
      play = null;
    },
    // Moves only the arm and the torso along `path`, and stays at its end with `hold`.
    follow,
    // Starts a skill from the pose on the screen. The loop goes on with the attack that begins where it ends.
    cast(raw, shown, feet, stance) {
      press = rest = null;
      play = {raw,move:refoot(begin(raw,shown),0,feet,stance),t:0,confirmed:true,struck:raw.hits.map(() => new Set())};
    },
    // Back to nothing, for another hero.
    reset() { press = play = rest = null; next = 0; },
    // Drops a click that waits, e.g. when a burst's cut-in takes over.
    forget() { press = null; },
    // Begins and confirms what has been clicked. shown() is the pose on the screen, feet and stance come from the gait.
    // Returns true in the step an attack is confirmed.
    begin(able, shown, feet, stance) {
      clock++;
      if (press?.confirmed && clock-press.at > buffer && !play && !able) press = null;
      if (press && !play && able) {
        play = {index:next,raw:moves[next],move:begin(moves[next],shown()),t:0,confirmed:false};
        rest = null;
      }
      if (!play || play.confirmed || !press?.confirmed) return false;
      press = null;
      play.confirmed = true;
      play.move = refoot(play.move,play.t,feet,stance);
      play.struck = play.raw.hits.map(() => new Set());
      return true;
    },
    // One step on. Returns the step the attack came from, or null when none is under way.
    advance() {
      if (rest && ++rest.t > late) next = 0;
      if (rest && !rest.hold && rest.t >= lengthOf(rest.move)) rest = null;
      if (!play) return null;
      const before = play.t;
      // Until the click is confirmed only the arm rises.
      play.t = Math.min(play.confirmed ? lengthOf(play.move) : play.move.windup-4,before+1);
      if (play.confirmed && play.t >= lengthOf(play.move)) play.over = true;
      return before;
    },
    // After the last step: the sword starts back, and the next click goes on with the loop.
    finish(pose) {
      next = play.raw.then ?? (play.index+1)%moves.length;
      follow(play.raw.settle,pose);
      play = null;
    }
  };
}

// Where the standing foot is during an attack, as [forward, up] of the body. It stays on its spot in the world. When the
// body goes less or farther than the attack plans, the foot makes up for it with a small step during the hit.
// When the feet take turns, each turn has its own small step.
export function standing(play, [forward, up], planned) {
  const {windup,active} = play.move, turns = turnsOf(play.raw), i = turns.findLastIndex(([at]) => at <= play.t);
  const from = i ? turns[i][0]+4 : windup-2, to = turns[i+1]?.[0] ?? (i ? from+8 : windup+active);
  const off = planned-forward, k = (play.t-from)/(to-from);
  if (Math.abs(off) < .06) return [forward,up];
  return [forward+off*smooth(k),up+.05*Math.sin(Math.PI*Math.min(1,Math.max(0,k)))];
}
export const standingSide = play => other[turnsOf(play.raw).findLast(([at]) => at <= play.t)[1]];
