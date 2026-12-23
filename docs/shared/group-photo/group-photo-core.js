// Group photo: layout, timing, framing and watermark text. Pure: no three.js, no DOM, so node can test it.
// Angles: a heading h faces (sin h, 0, cos h) in world space (three.js: +Z turned about Y by h). Ground positions are [x, z].

export const PHOTO_DEFAULTS = {
  side: .9,          // companions stand this far to the left and right of the leader
  back: .4,          // and this far behind
  inward: 20,        // degrees each companion turns in towards the leader
  enter: 1.5,        // seconds a companion walks in from outside the picture
  fade: .4,          // seconds of fading in when the model came late or the way in is blocked
  offstage: 3.2,     // metres outside the picture where a walk in starts
  settle: .3,        // seconds between the left, middle and right taking a pose
  push: .8,          // seconds of the camera pushing in
  hold: .35,         // seconds the finished pose is held before the picture
  halfFov: 35, fullFov: 45,
  tallFov: 50,       // a tall (phone) half shot: wider, so the camera stands nearer and the faces come out larger
  tallSide: .5,      // in a tall picture the companions stand closer in
  tallBack: .5,      // and a little further behind, so their shoulders tuck behind the leader's
  chest: 1.25,       // height of the chests above the feet, for the half-length shot
  landmarkReach: 30, // a landmark this near is turned behind the party and put in the full shot
};

const rad = Math.PI/180;
const fwd = h => [Math.sin(h),Math.cos(h)];
// The actor's own right hand. A party facing the camera has it on the picture's left.
const right = h => [-Math.cos(h),Math.sin(h)];
export const headingTo = (from, to) => Math.atan2(to[0]-from[0],to[1]-from[1]);

// Where the leader and the companions stand. The party faces `heading` (towards the camera).
// free(x, z) says whether a spot is open; a blocked spot moves outwards in steps, and when the side has no room the
// three stand in one line, one behind the other, leader first.
export function placeParty({at, heading, count = 3, free = () => true, side = PHOTO_DEFAULTS.side, back = PHOTO_DEFAULTS.back,
  inward = PHOTO_DEFAULTS.inward}) {
  const [fx,fz] = fwd(heading), [rx,rz] = right(heading);
  const leader = {slot:'center',x:at[0],z:at[1],heading};
  if (count < 2) return {layout:'solo',spots:[leader]};
  const spot = (s, out) => ({x:at[0]+s*rx*out-fx*back,z:at[1]+s*rz*out-fz*back});
  const sides = [];
  for (const [slot,s] of [['left',1],['right',-1]]) {
    let found = null;
    for (let out = side; out <= side+.9 && !found; out += .15) { const p = spot(s,out); if (free(p.x,p.z)) found = p; }
    if (!found) break;
    // Seen from the camera the left companion is on the picture's left; turning in means towards the leader.
    sides.push({slot,...found,heading:heading+s*inward*rad});
  }
  if (sides.length === 2) return {layout:'trio',spots:[sides[0],leader,sides[1]]};
  const line = [leader];
  for (let i = 1; i < count; i++) line.push({slot:i === 1 ? 'left' : 'right',x:at[0]-fx*.85*i+rx*.25*(i%2 ? 1 : -1),z:at[1]-fz*.85*i+rz*.25*(i%2 ? 1 : -1),heading});
  if (!line.slice(1).every(p => free(p.x,p.z))) return {layout:'solo',spots:[leader]};
  return {layout:'line',spots:[line[1],line[0],line[2]].filter(Boolean)};
}

// Layout numbers for a picture of this shape: tall pictures stand the party closer.
export const layoutFor = (aspect, d = PHOTO_DEFAULTS) => aspect < 1 ? {side:d.tallSide,back:d.tallBack,inward:d.inward} : {side:d.side,back:d.back,inward:d.inward};

// Where a companion starts its walk: outside the picture on its own side.
export function entryPoint(spot, heading, offstage = PHOTO_DEFAULTS.offstage) {
  const s = spot.slot === 'left' ? 1 : -1, [rx,rz] = right(heading);
  return {x:spot.x+s*rx*offstage,z:spot.z+s*rz*offstage};
}

// The nearest landmark within reach, or null. landmarks: [{name, at:[x,z], height}].
export function nearestLandmark(at, landmarks = [], reach = PHOTO_DEFAULTS.landmarkReach) {
  let best = null, gap = reach;
  for (const mark of landmarks) {
    const d = Math.hypot(mark.at[0]-at[0],mark.at[1]-at[1]);
    if (d < gap && d > 1) { gap = d; best = mark; }
  }
  return best;
}

// Which way the party faces: away from a nearby landmark (so it stands behind them), else the leader's own heading.
export const partyHeading = (at, heading, landmark) => landmark ? headingTo(landmark.at,at) : heading;

// Camera for one picture. framing 'half': chests of all three, FOV 35. 'full': whole bodies with the landmark on a third.
// ground: feet height. aspect: width/height of the picture. raise: metres a pose reaches above the heads (raised swords),
// which the half shot takes in by looking higher and standing back.
export function frameShot({spots, ground = 0, heading, framing = 'half', aspect = 16/9, landmark = null, raise = 0, d = PHOTO_DEFAULTS}) {
  const cx = spots.reduce((s,p) => s+p.x,0)/spots.length, cz = spots.reduce((s,p) => s+p.z,0)/spots.length;
  const span = Math.max(.8,...spots.map(p => Math.hypot(p.x-cx,p.z-cz)))+.55;
  const [fx,fz] = fwd(heading), [rx,rz] = right(heading);
  const fov = framing === 'full' ? d.fullFov : d.halfFov, half = Math.tan(fov*rad/2);
  if (framing === 'half' && aspect < 1) {
    // A tall (phone) picture keeps a square from its middle (crop, width over height): the three faces fill its width, the chests
    // its lower edge. The camera stands at eye height, so the faces look straight into it.
    const fit = span-.37, h = Math.tan(d.tallFov*rad/2), dist = fit/(h*aspect)+.2;
    return {fov:d.tallFov,crop:1,pos:[cx+fx*dist,ground+1.55,cz+fz*dist],look:[cx,ground+1.8+raise*.3,cz]};
  }
  if (framing === 'half') {
    // Width of the trio and a head-and-chest height of about 1.2 m both fit.
    const dist = Math.max(span/(half*aspect),(.62+raise/2)/half)+.4, y = ground+d.chest+.18+raise/2;
    return {fov,pos:[cx+fx*dist,y+.15,cz+fz*dist],look:[cx,y-.02,cz]};
  }
  // Whole bodies (about 2 m with headroom) fill two thirds of the height; with a landmark the camera stands back for it.
  const dist = Math.max(1.6/half,span*1.5/(half*aspect))+(landmark ? 2.6 : .8), y = ground+1.05;
  let shift = 0;
  if (landmark) {
    // Turn the camera so that the party sits on one third and the landmark on the other.
    const lx = landmark.at[0]-cx, lz = landmark.at[1]-cz, across = lx*rx+lz*rz;
    shift = (across >= 0 ? -1 : 1)*span*.55;
  }
  // In a tall picture the party stands on the lower third, under the landmark.
  const tall = aspect < 1 ? 1.4 : 0;
  const pos = [cx+fx*dist+rx*shift*.6,y+.55+tall*.3,cz+fz*dist+rz*shift*.6];
  const look = [cx-rx*shift,y+(landmark ? .75 : 0)+tall,cz-rz*shift];
  return {fov,pos,look};
}

// "SAO 100 Floors · 第 24 層 帕納雷澤 · 2026-12-24". date: a Date, a string, or false for none.
export function watermarkText({title = 'SAO 100 Floors', floor = '', date = true} = {}, now = new Date()) {
  const day = date === true ? now : date;
  const stamp = day instanceof Date ? `${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}` : day || '';
  return [title,floor,stamp].filter(Boolean).join(' · ');
}

// The checks before a picture, in order. canShoot() returns true or the reason; budget() returns true, 'solo' or a reason.
export function readiness({busy = false, canShoot = () => true, budget = () => true} = {}) {
  if (busy) return {ok:false,reason:'正在拍照'};
  const can = canShoot();
  if (can !== true) return {ok:false,reason:can || '現在無法合照'};
  const room = budget();
  if (room === true) return {ok:true,solo:false};
  if (room === 'solo') return {ok:true,solo:true,note:'此處只能單人合照'};
  return {ok:false,reason:room || '現在無法合照'};
}

// The order of a picture, as phases with lengths. Each update returns the phase and its progress (0..1).
// enter -> pose -> push -> hold -> shoot -> preview; next() goes back to pose with the next set; close() leaves.
export function createTimeline({poses, d = PHOTO_DEFAULTS, fade = false} = {}) {
  if (!poses?.length) throw new Error('group photo needs at least one pose');
  const length = {enter:fade ? d.fade : d.enter,pose:d.settle*3+.25,push:d.push,hold:d.hold,shoot:0,leave:fade ? d.fade : .6};
  const after = {enter:'pose',pose:'push',push:'hold',hold:'shoot'};
  let phase = 'idle', t = 0, index = 0, shots = 0;
  const api = {
    get phase() { return phase; },
    get progress() { return length[phase] ? Math.min(1,t/length[phase]) : 1; },
    get pose() { return poses[index%poses.length]; },
    get index() { return index%poses.length; },
    get shots() { return shots; },
    get busy() { return phase !== 'idle'; },
    start() { if (phase !== 'idle') return false; phase = 'enter'; t = 0; return true; },
    // Seconds since the slot started its pose (left first, then middle, then right), or -1 before its turn.
    since(slot) { if (phase !== 'pose' && phase !== 'push' && phase !== 'hold' && phase !== 'shoot' && phase !== 'preview') return -1;
      if (phase !== 'pose') return Infinity;
      const s = t-{left:0,center:d.settle,right:d.settle*2}[slot]; return s < 0 ? -1 : s; },
    update(dt) {
      if (phase === 'idle' || phase === 'preview') return phase;
      if (phase === 'shoot') return phase;
      t += dt;
      if (phase === 'leave' && t >= length.leave) { phase = 'idle'; t = 0; return 'done'; }
      if (after[phase] && t >= length[phase]) { phase = after[phase]; t = 0; }
      return phase;
    },
    // The picture is taken: show it.
    shot() { if (phase !== 'shoot') return false; shots++; phase = 'preview'; t = 0; return true; },
    // Again with the next pose, or the same pose with `same` (a different framing).
    next(same = false) { if (phase !== 'preview') return false; if (!same) index++; phase = same ? 'push' : 'pose'; t = 0; return true; },
    close() { if (phase === 'idle' || phase === 'leave') return false; phase = 'leave'; t = 0; return true; },
  };
  return api;
}
