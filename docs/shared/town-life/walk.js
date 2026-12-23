// Townspeople on the move: routes along streets, a walker who stops, glances at a stall, waves and steps aside for the player,
// and a crowd of background passers-by. Plain numbers in map metres (x east, y north), no DOM and no Three.js.

const lerp = (a, b, k) => a+(b-a)*k;
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));

// A route is a polyline `pts`; `loop` closes it, otherwise the walker turns round at the ends.
// `streets` is a list of {id, path:[[x,y],...]} (or an object with such a `streets` list).
// `round` (metres, default 2) rounds every corner into a curve, so nobody turns on the spot; 0 keeps the sharp polyline.
export function routeFrom(streets, spec, {round = 2} = {}) {
  const byId = Object.fromEntries((Array.isArray(streets) ? streets : streets?.streets ?? []).map(s => [s.id,s]));
  const pts = [];
  for (const p of spec.points ?? []) pts.push(p);
  for (const id of spec.streets ?? []) {
    const street = byId[id];
    if (!street) throw Error('unknown street '+id);
    for (const p of street.path) if (!pts.length || Math.hypot(p[0]-pts.at(-1)[0],p[1]-pts.at(-1)[1]) > .01) pts.push(p);
  }
  const legs = [0];
  const edges = spec.loop ? [...pts,pts[0]] : pts;
  for (let i=1;i<edges.length;i++) legs.push(legs[i-1]+Math.hypot(edges[i][0]-edges[i-1][0],edges[i][1]-edges[i-1][1]));
  const route = {id:spec.id ?? spec.streets?.join('+') ?? 'route',pts:edges,legs,length:legs.at(-1),loop:Boolean(spec.loop),limit:0,weight:spec.weight,dense:Boolean(spec.dense)};
  route.corners = corners(route,spec.round ?? round);
  return route;
}

// The corners of a route as quadratic curves: `r` metres before and after each bend, never more than half a leg.
function corners({pts,legs,loop}, round) {
  const found = [], n = pts.length;
  if (!(round > 0) || n < 3) return found;
  const leg = i => { const span = legs[i+1]-legs[i] || 1; return [(pts[i+1][0]-pts[i][0])/span,(pts[i+1][1]-pts[i][1])/span,span]; };
  for (let i=loop ? 0 : 1;i<n-1;i++) {
    const a = leg(i === 0 ? n-2 : i-1), b = leg(i), r = Math.min(round,a[2]/2,b[2]/2);
    const turn = Math.abs(wrap(Math.atan2(b[1],b[0])-Math.atan2(a[1],a[0])));
    if (r > .05 && turn > .05) found.push({s:legs[i],r,x:pts[i][0],y:pts[i][1],ix:a[0],iy:a[1],ox:b[0],oy:b[1],bend:Math.min(1,turn/1.6)});
  }
  return found;
}

// How far to either side of the line the ground stays free, `most` metres at the most. Walkers and the crowd keep inside it.
export function fit(route, free, most = 2) {
  let ok = 0;
  const p = {x:0,y:0,tx:1,ty:0,bend:0};
  for (let o=.2;o<=most+1e-9;o+=.2) {
    for (let s=0;s<=route.length;s+=.5) {
      sampleInto(route,s,p);
      if (!free(p.x-p.ty*o,p.y+p.tx*o) || !free(p.x+p.ty*o,p.y-p.tx*o)) return route.limit = Math.max(0,ok-.1);
    }
    ok = o;
  }
  return route.limit = Math.max(0,ok-.1);
}

// Where `s` metres along the route is, and which way the route runs there (`bend` is 0 on a straight, up to 1 in a sharp corner).
export function sample(route, s) {
  return sampleInto(route,s,{x:0,y:0,tx:1,ty:0,bend:0});
}

// The same, written into `out` so a walker allocates nothing per frame.
export function sampleInto(route, s, out) {
  const {pts,legs,length} = route;
  s = Math.min(Math.max(s,0),length);
  let i = 1;
  while (i < legs.length-1 && legs[i] < s) i++;
  const a = pts[i-1], b = pts[i], span = legs[i]-legs[i-1] || 1, k = (s-legs[i-1])/span;
  out.x = lerp(a[0],b[0],k); out.y = lerp(a[1],b[1],k); out.tx = (b[0]-a[0])/span; out.ty = (b[1]-a[1])/span; out.bend = 0;
  for (const c of route.corners ?? []) {
    let d = s-c.s;
    if (route.loop && Math.abs(d) > length/2) d -= Math.sign(d)*length;
    if (Math.abs(d) >= c.r) continue;
    const t = (d+c.r)/(2*c.r), u = 1-t;
    const x0 = c.x-c.ix*c.r, y0 = c.y-c.iy*c.r, x2 = c.x+c.ox*c.r, y2 = c.y+c.oy*c.r;
    out.x = u*u*x0+2*u*t*c.x+t*t*x2; out.y = u*u*y0+2*u*t*c.y+t*t*y2;
    const dx = u*c.ix+t*c.ox, dy = u*c.iy+t*c.oy, l = Math.hypot(dx,dy) || 1;
    out.tx = dx/l; out.ty = dy/l; out.bend = c.bend*(1-Math.abs(d)/c.r);
    break;
  }
  return out;
}

// Places along the route worth a glance: a stall, a cart, crates or nets within `reach` metres of it.
// `look` maps a kind to its own pause, e.g. {bench:{time:8,chance:.3}, tree:{time:6,when:() => festive}}; `chance` is how often
// a walker passing by takes the stop (1: always), `when()` whether the stop is there at all just now.
export function stopsFor(route, furniture, {kinds = ['cart','crates','nets','barrels'],reach = 5,gap = 9,look = {}} = {}) {
  const found = [];
  for (const item of furniture) {
    if (!kinds.includes(item.kind)) continue;
    let best = null;
    for (let s=0;s<=route.length;s+=1) {
      const p = sample(route,s), d = Math.hypot(p.x-item.center[0],p.y-item.center[1]);
      if (d <= reach && (!best || d < best.d)) best = {d,s};
    }
    if (best) found.push({s:best.s,face:item.center,clip:'Idle',time:3.5,chance:1,kind:item.kind,...look[item.kind]});
  }
  found.sort((a,b) => a.s-b.s);
  const kept = [];
  for (const stop of found) if (!kept.length || stop.s-kept.at(-1).s >= gap) kept.push(stop);
  return kept;
}

// The share of the town that is out and about: most by day, a few in the evening, only the odd night owl after that.
export function crowdShare(hours) {
  if (hours >= 8 && hours < 17) return 1;
  if ((hours >= 6 && hours < 8) || (hours >= 17 && hours < 20)) return .6;
  if (hours >= 20 && hours < 22) return .3;
  return .1;
}

const side = (tx, ty, dx, dy) => tx*dy-ty*dx;
const clamp = (v, a, b) => Math.min(b,Math.max(a,v));
const TAU = Math.PI*2;

// Turns `yaw` towards `aim`: quick to start, gentle at the end, never faster than `most` radians a second.
export function ease(yaw, aim, dt, most = 3.5) {
  const turn = wrap(aim-yaw);
  return wrap(yaw+clamp(turn*Math.min(1,dt*5),-dt*most,dt*most));
}

// How someone at (m.x, m.y) going along (tx, ty) makes room for the people in `lists` (each an array of {x, y}, `fade` below .03
// is out of sight and ignored) closer than `room` metres: `side` is the sideways step he wants (+ to his left), `slow` (0..1)
// how much of his pace he keeps for whoever is right in front of him. `skip` is a companion he walks with on purpose.
export function crowding(m, tx, ty, lists, room, out, skip = null) {
  out.side = 0; out.slow = 1;
  for (let l=0;l<lists.length;l++) {
    const list = lists[l];
    if (list) for (let i=0;i<list.length;i++) shove(m,list[i],tx,ty,room,out,skip);
  }
  return out;
}

function shove(m, o, tx, ty, room, out, skip) {
  if (!o || o === m || o === skip || o.leader === m || (o.fade !== undefined && o.fade < .03)) return;
  const dx = o.x-m.x, dy = o.y-m.y;
  if (dx > room || dx < -room || dy > room || dy < -room) return;
  const d = Math.hypot(dx,dy);
  if (d >= room) return;
  const ahead = dx*tx+dy*ty, across = side(tx,ty,dx,dy), k = 1-d/room;
  // Someone on his left sends him right and the other way round; dead ahead both keep right, so they pass.
  out.side -= (across > .05 ? 1 : across < -.05 ? -1 : (ahead > 0 ? 1 : -1))*k*.9;
  if (ahead > 0 && Math.abs(across) < .55) out.slow = Math.min(out.slow,clamp((d-.5)/Math.max(.1,room-.5),0,1));
}

// The crowd's own members, sorted west to east once a frame (nearly sorted already, so the insertion sort is cheap): each one
// only looks at the few within `room` along x instead of at everybody.
function sweep(order, m, tx, ty, room, out, skip) {
  for (let i=m.slot-1;i>=0 && m.x-order[i].x < room;i--) shove(m,order[i],tx,ty,room,out,skip);
  for (let i=m.slot+1;i<order.length && order[i].x-m.x < room;i++) shove(m,order[i],tx,ty,room,out,skip);
}

// A named townsperson. Besides the route he follows a gentle meander of his own (`meander` metres to either side), keeps a
// pace that drifts (`vary`), slows in corners, now and then hurries (`brisk`: chances a second), and turns his body smoothly.
// At a stop he looks the stall over and glances about (`glance` radians). `room` is the space he keeps from other people.
// All of it is drawn from `rng`, so a seeded rng gives the same walk every time.
export function createWalker(route, {
  speed = 1.1,start = 0,lane = .6,stops = [],rng = Math.random,rank = 0,meander = .35,vary = .15,brisk = .03,glance = .6,room = 1.2
} = {}) {
  const ph = rng()*TAU, ph2 = rng()*TAU, f1 = .16+rng()*.1, f2 = .41+rng()*.15, beat = .13+rng()*.1;
  const w = {
    route,rank,x:0,y:0,yaw:0,clip:'Walk',rate:1,mode:'walk',s:start % (route.length || 1),dir:1,off:0,lane:clamp(lane,-route.limit,route.limit),
    timer:0,pause:8+rng()*14,done:new Set(),stopped:0,present:true,fade:1,v:speed,hurry:0,clock:rng()*20,cool:0,rest:0,jam:0,heading:0,look:null
  };
  const at = {x:0,y:0,tx:1,ty:0,bend:0}, near = {side:0,slow:1}, lists = [null,null];
  const wave = s => meander*(Math.sin(s*f1+ph)*.65+Math.sin(s*f2+ph2)*.35);
  const place = () => {
    sampleInto(route,w.s,at);
    const t = w.dir;
    w.x = at.x-at.ty*t*w.off; w.y = at.y+at.tx*t*w.off;
  };
  w.off = clamp(w.lane+wave(w.s),-route.limit,route.limit);
  place();
  w.yaw = w.heading = Math.atan2(at.tx*w.dir,-at.ty*w.dir); // the scene is (x, -y) and a model faces +z: yaw = atan2(dx,dz)

  // `player` is [x,y] in map metres or null; `free(x,y)` says whether a spot may be stood on; `others` lists people to keep clear
  // of (anything with x, y in map metres: other walkers, the crowd).
  w.update = (dt, player, free = () => true, others = null) => {
    const limit = route.limit, t = w.dir;
    w.clock += dt; w.cool = Math.max(0,w.cool-dt);
    sampleInto(route,w.s,at);
    const tx = at.tx*t, ty = at.ty*t;
    lists[0] = others;
    crowding(w,tx,ty,lists,room,near);
    let want = w.lane+wave(w.s)+near.side, close = false, blocking = false;
    if (player) {
      const dx = player[0]-w.x, dy = player[1]-w.y, d = Math.hypot(dx,dy);
      close = d < 6;
      if (d < 3.6) {
        // Steps to the side away from the player; waits if he is right in the way.
        const sgn = Math.sign(side(tx,ty,dx,dy)) || 1;
        want = -sgn*limit;
        blocking = d < 1.5 && dx*tx+dy*ty > -.2;
      }
    }
    w.off = lerp(w.off,clamp(want,-limit,limit),Math.min(1,dt*2.5));
    w.timer = Math.max(0,w.timer-dt);
    if (w.mode === 'stop' && w.timer <= 0) { w.mode = 'walk'; w.clip = 'Walk'; w.look = null; }
    if (w.mode === 'walk' && blocking) { w.mode = 'yield'; w.clip = 'Idle'; }
    else if (w.mode === 'yield' && !blocking) { w.mode = 'walk'; w.clip = 'Walk'; }

    const bx = w.x, by = w.y;
    if (w.mode === 'walk') {
      w.pause -= dt;
      w.hurry = Math.max(0,w.hurry-dt);
      if (w.hurry <= 0 && brisk > 0 && rng() < brisk*dt) w.hurry = 4+rng()*5;
      // The next stop ahead: he slows down as he comes up to it.
      let stop = null, gap = Infinity;
      for (const st of stops) {
        if (w.done.has(st)) continue;
        const d = (st.s-w.s)*w.dir;
        if (d >= -1e-6 && d < gap) { gap = d; stop = st; }
      }
      const target = speed*(1+vary*Math.sin(w.clock*beat+ph))*(1-.45*at.bend)*(w.hurry > 0 ? 1.3 : 1)*near.slow*(gap < 1 ? Math.max(.6,gap) : 1);
      w.v += clamp(target-w.v,-dt*1.6,dt*.9);
      const next = w.s+w.dir*w.v*dt;
      const reached = stop && (w.dir > 0 ? next >= stop.s : next <= stop.s);
      if (reached && (stop.when && !stop.when() || (stop.chance ?? 1) < 1 && rng() > stop.chance)) {
        w.done.add(stop); w.s = next; // not today: he walks on by
      } else if (reached) {
        w.done.add(stop); w.mode = 'stop'; w.clip = stop.clip; w.timer = stop.time; w.look = stop.face; w.rest = w.yaw;
        w.s = stop.s; w.v *= .3;
      } else if (w.pause <= 0) {
        w.pause = 14+rng()*18; w.mode = 'stop'; w.timer = 3+rng()*2; w.rest = w.yaw;
        // He greets a player who is near, otherwise chats with whoever is at hand.
        w.clip = close && player ? 'Wave' : 'Talk'; w.look = close ? player : null;
      } else {
        w.s = next;
        if (w.s >= route.length || w.s <= 0) {
          w.done.clear();
          if (route.loop) w.s = (w.s+route.length) % route.length;
          else { w.dir = -w.dir; w.s = clamp(w.s,0,route.length); w.mode = 'stop'; w.clip = 'Idle'; w.timer = 2.5; w.look = null; w.rest = w.yaw; w.v = 0; }
        }
      }
      // Wedged between people on a lane too narrow to pass: after a moment he turns back.
      if (near.slow < .05) { w.jam += dt; if (w.jam > 2.5) { w.dir = -w.dir; w.jam = 0; w.done.clear(); } } else w.jam = 0;
      place();
      if (!free(w.x,w.y)) { // something new is in the way (a tree, a mast): wait a moment, then turn back
        w.x = bx; w.y = by; w.s = w.dir > 0 ? w.s-w.v*dt : w.s+w.v*dt; w.v = 0;
        w.stopped += dt; w.mode = 'yield'; w.clip = 'Idle';
        if (w.stopped > 2) { w.dir = -w.dir; w.stopped = 0; w.done.clear(); w.mode = 'walk'; w.clip = 'Walk'; }
      } else w.stopped = 0;
    } else {
      w.v = 0;
      place(); // the side step still moves him
      if (!free(w.x,w.y)) { w.x = bx; w.y = by; }
    }
    const mx = w.x-bx, my = w.y-by;
    w.heading = mx*mx+my*my > 1e-8 ? Math.atan2(mx,-my) : Math.atan2(at.tx*w.dir,-at.ty*w.dir);
    let aim = w.heading;
    if (w.mode === 'stop') {
      const look = w.look, lx = look ? look.x ?? look[0] : 0, ly = look ? look.y ?? look[1] : 0;
      // He looks at what he stopped for, and lets his eyes wander a little (more when he stopped for nothing in particular).
      aim = (look ? Math.atan2(lx-w.x,-(ly-w.y)) : w.rest)+glance*Math.sin(w.clock*.9+ph)*(look ? .35 : 1);
    } else if (w.mode !== 'walk') aim = w.yaw;
    w.yaw = ease(w.yaw,aim,dt);
    w.rate = w.mode === 'walk' ? Math.max(.3,w.v)/1.2 : 1;
    return w;
  };
  return w;
}

// Two walkers who meet stop for a word, facing each other. Call once a frame after their updates. Each pair meets at most once
// in `cool` seconds; `chance` of the meetings turn into a chat of `time` seconds.
export function chat(walkers, rng = Math.random, {reach = 2.2,chance = .6,time = [3,6],cool = 30} = {}) {
  for (let i=0;i<walkers.length;i++) for (let j=i+1;j<walkers.length;j++) {
    const a = walkers[i], b = walkers[j];
    if (a.mode !== 'walk' || b.mode !== 'walk' || a.cool > 0 || b.cool > 0) continue;
    if (Math.abs(a.x-b.x) > reach || Math.abs(a.y-b.y) > reach || Math.hypot(a.x-b.x,a.y-b.y) > reach) continue;
    a.cool = b.cool = cool;
    if (rng() >= chance) continue;
    const span = time[0]+rng()*(time[1]-time[0]);
    for (const [p,q] of [[a,b],[b,a]]) { p.mode = 'stop'; p.clip = 'Talk'; p.timer = span; p.look = q; p.rest = p.yaw; p.v = 0; }
  }
}

// The background passers-by. They meander, drift in pace, slow in corners and keep out of each other's (and the player's) way.
// `pairs` of them walk two by two; a child (`m.kid`, set by the caller) of a pair runs little loops round the grown-up.
// Only those within `focus` metres of the player bother to make room (nobody sees the rest). `routes` are weighted by length.
export function createCrowd(routes, count, {rng = Math.random,kinds = 4,share = crowdShare,pairs = .2,meander = .45,vary = .12,room = 1,focus = 60} = {}) {
  const total = routes.reduce((n,r) => n+(r.weight ?? r.length),0);
  const members = [];
  for (let i=0;i<count;i++) {
    let pick = rng()*total, route = routes[0];
    for (const r of routes) { pick -= r.weight ?? r.length; if (pick <= 0) { route = r; break; } }
    const m = {
      route,s:rng()*route.length,dir:rng() < .5 ? 1 : -1,speed:.95+rng()*.55,off:(rng()*2-1)*route.limit,
      kind:i % kinds,rank:(i+.5)/count,fade:1,phase:rng(),tint:rng(),x:0,y:0,yaw:0,
      lane:0,v:0,pace:0,jam:0,leader:null,side:1,kid:false,seen:true,slot:i,
      ph:rng()*TAU,ph2:rng()*TAU,f1:.15+rng()*.1,f2:.4+rng()*.15,beat:.1+rng()*.1,amp:meander*(.5+rng())
    };
    m.lane = m.off; m.v = m.speed;
    const prev = members.at(-1);
    if (prev && !prev.leader && pairs > 0 && rng() < pairs) {
      m.leader = prev; m.route = prev.route; m.s = prev.s; m.dir = prev.dir; m.speed = prev.speed; m.side = prev.lane > 0 ? -1 : 1;
    }
    members.push(m);
  }
  const at = {x:0,y:0,tx:1,ty:0,bend:0}, near = {side:0,slow:1}, lists = [null,null], self = [null], order = members.slice();
  let clock = 0;
  const place = m => {
    sampleInto(m.route,m.s,at);
    const t = m.dir;
    m.x = at.x-at.ty*t*m.off; m.y = at.y+at.tx*t*m.off;
  };
  const wave = m => m.amp*(Math.sin(m.s*m.f1+m.ph)*.65+Math.sin(m.s*m.f2+m.ph2)*.35);
  const turnBack = m => {
    if (m.route.loop) m.s = (m.s+m.route.length) % m.route.length;
    else { m.dir = -m.dir; m.s = clamp(m.s,0,m.route.length); }
  };
  for (const m of members) {
    if (m.leader) m.off = clamp(m.leader.off+m.side*.7,-m.route.limit,m.route.limit);
    place(m);
    m.yaw = Math.atan2(at.tx*m.dir,-at.ty*m.dir);
  }
  const spots = [];
  for (const r of routes) for (let s=0;s<=r.length;s+=r.dense ? 2 : 5) { const p = sample(r,s); spots.push({route:r,s,x:p.x,y:p.y}); }

  // Where a follower wants to be: beside his companion, behind him where the street is too narrow, a child running loops.
  function follow(m, dt) {
    const L = m.leader, r = L.route, limit = r.limit;
    if (m.route !== L.route || Math.abs(m.s-L.s) > 6) { m.route = r; m.s = L.s; m.off = L.off; }
    m.dir = L.dir;
    let s = L.s, off = L.off+m.side*.7;
    if (m.kid) {
      s += L.dir*(.5+1.1*Math.sin(clock*1.3+m.ph));
      off = L.off+m.side*(.55+.45*Math.cos(clock*1.3+m.ph))+.25*Math.sin(clock*3.1+m.ph2);
    } else if (Math.abs(off) > limit) { s -= L.dir*.9; off = L.off; }
    // He too makes room for others (not for his companion): a step aside, or he drops back behind him.
    if (L.seen) {
      sampleInto(r,L.s,at);
      crowding(m,at.tx*L.dir,at.ty*L.dir,lists,room,near,L);
      sweep(order,m,at.tx*L.dir,at.ty*L.dir,room,near,L);
      off += near.side; s -= L.dir*(1-near.slow)*1.2;
    }
    s = clamp(s,0,r.length);
    if (r.loop && Math.abs(s-m.s) > r.length/2) m.s = s;
    m.s = lerp(m.s,s,Math.min(1,dt*3));
    m.off = lerp(m.off,clamp(off,-limit,limit),Math.min(1,dt*3));
  }

  return {
    members,
    // A walker far from the player is put on a route near him, so the crowd is where it is seen. A follower goes with his companion.
    recycle(m, px, py, near, far, heading = null) {
      if (m.leader) return false;
      const ring = spots.filter(c => { const d = Math.hypot(c.x-px,c.y-py); return d > near && d < far; });
      const ahead = heading ? ring.filter(c => ((c.x-px)*heading.x+(c.y-py)*heading.y)/Math.hypot(c.x-px,c.y-py) > .6) : ring;
      // Few spots in view (a canal, a wall) would pile the crowd up; then every route around him is used.
      const here = ahead.length >= 12 ? ahead : ring;
      if (!here.length) return false;
      // Of a few random spots the emptiest one is taken, so people do not queue up on one stretch.
      let c = null, least = Infinity;
      for (let k=0;k<6;k++) {
        const t = here[Math.floor(rng()*here.length)];
        const crowded = members.reduce((n,o) => n+(o !== m && Math.hypot(o.x-t.x,o.y-t.y) < 7 ? 1 : 0),0);
        if (crowded < least) { least = crowded; c = t; }
      }
      if (least >= 3) return false;
      m.route = c.route; m.s = clamp(c.s+(rng()-.5)*6,0,c.route.length); m.dir = rng() < .5 ? 1 : -1;
      m.lane = m.off = (rng()*2-1)*c.route.limit;
      place(m);
      m.yaw = Math.atan2(at.tx*m.dir,-at.ty*m.dir);
      for (const o of members) if (o.leader === m) { o.route = m.route; o.s = m.s; o.dir = m.dir; o.off = clamp(m.off+o.side*.7,-m.route.limit,m.route.limit); place(o); o.yaw = m.yaw; }
      return true;
    },
    // `player` is {x, y} in map metres (or null) and `others` a list of other people (the named walkers) to keep clear of.
    update(dt, hours, player = null, others = null) {
      const out = share(hours);
      clock += dt;
      self[0] = player; lists[0] = player ? self : null; lists[1] = others;
      for (let i=1;i<order.length;i++) { const o = order[i]; let j = i-1; while (j >= 0 && order[j].x > o.x) { order[j+1] = order[j]; j--; } order[j+1] = o; }
      for (let i=0;i<order.length;i++) order[i].slot = i;
      for (let pass=0;pass<2;pass++) for (const m of members) {
        // Leaders first, then the followers who go by them.
        if ((pass === 0) === Boolean(m.leader)) continue;
        const bx = m.x, by = m.y;
        if (m.leader) follow(m,dt);
        else {
          sampleInto(m.route,m.s,at);
          const t = m.dir, tx = at.tx*t, ty = at.ty*t, seen = m.fade >= .03 && (!player || (m.x-player.x)**2+(m.y-player.y)**2 < focus*focus);
          m.seen = seen;
          if (seen) { crowding(m,tx,ty,lists,room,near); sweep(order,m,tx,ty,room,near,null); } else { near.side = 0; near.slow = 1; }
          const target = m.speed*(1+vary*Math.sin(clock*m.beat+m.ph))*(1-.45*at.bend)*near.slow;
          m.v += clamp(target-m.v,-dt*1.6,dt*.9);
          m.s += m.dir*m.v*dt;
          if (m.s >= m.route.length || m.s <= 0) turnBack(m);
          const limit = m.route.limit;
          m.off = lerp(m.off,clamp(m.lane+wave(m)+near.side,-limit,limit),Math.min(1,dt*2));
          if (near.slow < .05) { m.jam += dt; if (m.jam > 2) { m.dir = -m.dir; m.jam = 0; } } else m.jam = 0;
        }
        place(m);
        const mx = m.x-bx, my = m.y-by, moved = Math.hypot(mx,my);
        m.pace = lerp(m.pace,moved/Math.max(dt,1e-3),Math.min(1,dt*4));
        if (moved > 1e-4 && moved < 2) m.yaw = ease(m.yaw,Math.atan2(mx,-my),dt,5);
        m.fade = lerp(m.fade,m.rank <= out ? 1 : 0,Math.min(1,dt*1.5));
      }
    }
  };
}
