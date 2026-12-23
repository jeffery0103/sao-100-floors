// The behaviour of the frost-sail crab (winter-data.js `crab`). No DOM and no Three.js here.
// It has no attack. Near the player it spreads its sail for two seconds, then slides with the wind; in the lee of the reed screen it loses the wind
// and stops for three seconds, which is when the waste line can be cut. Walking away resets it, so a retreat can be tried again.
import { crab as spec } from './winter-data.js';

export function createCrab(options = spec) {
  const s = {...spec,...options};
  let state = 'idle', t = 0, pos = [...s.home], gone = false;
  const far = p => Math.hypot(p[0]-pos[0],p[1]-pos[1]);
  const reset = () => { state = 'idle'; t = 0; pos = [...s.home]; };
  return {
    get state() { return state; },
    get pos() { return pos; },
    get gone() { return gone; },
    // 1 with the sail up, 0 when it hangs.
    get sail() { return state === 'spread' || state === 'sidle' ? 1 : 0; },
    get cuttable() { return !gone && state === 'stopped'; },
    // Whether the waste line is within the player's hand now.
    reach:p => !gone && state === 'stopped' && far(p) <= s.cut,
    // The line is cut: the horn lies there and the crab is done for the season.
    cut(p) {
      if (gone || state !== 'stopped' || far(p) > s.cut) return false;
      gone = true;
      state = 'gone';
      return true;
    },
    // This season's horn is already in hand: the crab stays away.
    retire() { gone = true; state = 'gone'; },
    // A blow has woken the foe: the fight leads it now and this only follows where it stands. When it calms down it walks back.
    fight(at) { if (gone) return; state = 'fight'; pos = [...at]; },
    calm() { if (state === 'fight') { state = 'back'; t = 0; } },
    update(dt, p) {
      if (gone || state === 'fight') return;
      const d = far(p);
      if (state !== 'idle' && state !== 'back' && d > s.hide) { reset(); return; }
      if (state === 'idle') { if (d <= s.warn) { state = 'spread'; t = 0; } return; }
      t += dt;
      if (state === 'spread' && t >= s.spread) { state = 'sidle'; t = 0; return; }
      if (state === 'sidle') {
        pos = [pos[0]+s.wind[0]*s.speed*dt,pos[1]+s.wind[1]*s.speed*dt];
        if (Math.hypot(s.lee[0]-pos[0],s.lee[1]-pos[1]) <= s.leeRadius || t > 20) { state = 'stopped'; t = 0; }
        return;
      }
      if (state === 'stopped' && t >= s.stop) { state = 'back'; t = 0; return; }
      if (state === 'back') {
        const dx = s.home[0]-pos[0], dy = s.home[1]-pos[1], l = Math.hypot(dx,dy), step = s.speed*1.5*dt;
        if (l <= step) reset();
        else pos = [pos[0]+dx/l*step,pos[1]+dy/l*step];
      }
    }
  };
}

const clips = {idle:'idle',spread:'threat',sidle:'side',stopped:'idle',back:'walk'};

// Leads the foe of the frost crab (foe-data.js) while it is not fighting: the machine above decides where it stands and what it does,
// the foe gives it a body that can be struck. `p` is the player in map metres (x, y); the foe lives in scene metres (x, -y).
export function lead(crab, foe, p, dt) {
  if (!foe.alive) { crab.retire(); return; }
  if (crab.gone) {
    // Cut or already given: it leaves the scene without a fight and does not come back.
    Object.assign(foe,{state:'dead',gone:true,health:0,capsules:[]});
    foe.reset = () => {};
    return;
  }
  if (foe.fighting) { crab.fight([foe.x,-foe.z]); return; }
  crab.calm();
  crab.update(dt,p);
  const [x,y] = crab.pos;
  // It keeps its face to the player and slides to the side.
  foe.yaw = Math.atan2(p[0]-x,y-p[1]);
  foe.x = x;
  foe.z = -y;
  const clip = clips[crab.state];
  if (clip && foe.clip !== clip && (crab.state !== 'idle' && crab.state !== 'stopped' || foe.clip === 'threat' || foe.clip === 'side' || foe.clip === 'walk')) foe.play(clip,.25);
  foe.speed = crab.state === 'sidle' || crab.state === 'back' ? 1 : 0;
}
