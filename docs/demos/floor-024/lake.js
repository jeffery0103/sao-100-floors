// Long swells from the west and shorter ripples reflected by the quay.
export function height(x, z, t, wind = 6) {
  const fade = Math.max(0,Math.min(1,(16-Math.max(Math.abs(x+430),Math.abs(z-8)))/4));
  return fade * (.4 + .1*wind) * (
    .067 * Math.sin(.65*(x+z) - 1.85*t)
    + .032 * Math.sin(-.38*x + 1.64*z - 2.35*t));
}

export function pose(x, z, t, wind, yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const bow = height(x+1.65*c,z-1.65*s,t,wind);
  const stern = height(x-1.65*c,z+1.65*s,t,wind);
  const port = height(x-.62*s,z-.62*c,t,wind);
  const starboard = height(x+.62*s,z+.62*c,t,wind);
  return {
    y: (bow+stern+port+starboard)/4,
    pitch: Math.atan2(bow-stern,3.3),
    roll: Math.atan2(port-starboard,1.24)
  };
}

// Point and heading `s` metres along the sailing line, in scene axes.
function along(path, s) {
  const point = s => {
    for (let i=1;i<path.length;i++) {
      const [a,b] = [path[i-1],path[i]], length = Math.hypot(b[0]-a[0],b[1]-a[1]);
      if (s <= length || i === path.length-1) {
        const t = Math.max(0,Math.min(1,s/length));
        return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
      }
      s -= length;
    }
  };
  const [x,y] = point(s), [bx,by] = point(s-12), [cx,cy] = point(s+12);
  return {x,z:-y,yaw:Math.atan2(cy-by,cx-bx)};
}

// One scheduled round trip. Resolve from the departure slot, never frame count.
// The boat leaves the harbour when the slot starts and the island half a slot later, and waits in between.
export function ferryAt(ms, trip, {ferry:{interval_game_minutes,crossing_game_minutes,path}}) {
  const minute = (ms - trip.slot*interval_game_minutes*60000) / 60000;
  const total = path.reduce((sum,p,i) => i ? sum+Math.hypot(p[0]-path[i-1][0],p[1]-path[i-1][1]) : 0,0);
  const at = (u, turn, status) => {
    const spot = along(path,total*u);
    return {...spot,yaw:spot.yaw+turn,status};
  };
  if (trip.reasons.length) return at(0,0,'停航');
  // Speed up and slow down over the first and last 5% of the time.
  const ease = .05, distance = u => u < ease ? u*u/(2*ease*(1-ease))
    : u > 1-ease ? 1-distance(1-u) : (u-ease/2)/(1-ease);
  const half = interval_game_minutes/2, turned = since => Math.PI*Math.min(1,since/1.2);
  if (minute < crossing_game_minutes) return at(distance(minute/crossing_game_minutes),0,'去程');
  if (minute < half) return at(1,turned(minute-crossing_game_minutes),'靠島');
  const back = minute-half;
  if (back < crossing_game_minutes) return at(1-distance(back/crossing_game_minutes),Math.PI,'回程');
  return at(0,Math.PI+turned(back-crossing_game_minutes),'返港');
}

// The boat of the player's own crossing: `u` of the line from the harbour (0 to 1), or the same line back. The yaw turns half a circle on the way back, as the scheduled boat does.
export function sailPose(u, back, {ferry:{path}}) {
  const total = path.reduce((sum,p,i) => i ? sum+Math.hypot(p[0]-path[i-1][0],p[1]-path[i-1][1]) : 0,0);
  const spot = along(path,total*(back ? 1-u : u));
  return {...spot,yaw:spot.yaw+(back ? Math.PI : 0)};
}
