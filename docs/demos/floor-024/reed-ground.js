// The reed shore in map metres: where it can be walked, how high the ground is, where everything stands and where monsters
// live. No DOM and no Three.js here. reed.js draws exactly what this file says.
import { inside, distanceToLine } from './map-state.js';
import { margin } from './city-map.js';

export const deckLevel = .8, mudLevel = .2;
// Two arms, as [x0, y0, x1, y1]. The west arm carries the travel stone and the steps.
export const arms = [[-14,1458.6,14,1463],[-2.2,1449,2.2,1474]];
// Six stones from the deck at `top` down to the mud at `foot`.
export const steps = {top:-14,foot:-16.52,y0:1459.2,y1:1462.4,count:6};

// The land as a whole, clockwise from the south side of the steps: x, y and how far it reaches beyond that line.
const land = [[-14.4,1458.8,.5],[-16.2,1455.6,.5],[-17.6,1451.6,.6],[-21,1447.8,.9],[-25,1445,2.5],[-30.5,1444,3.4],[-36,1445.2,3.6],
  [-40,1449,3.6],[-42.2,1454.5,3.6],[-42,1460,3.6],[-42.6,1465.5,3.4],[-41.4,1471,3.4],[-38.6,1475.4,3.2],[-34.6,1477.9,2.4],
  [-31,1477.4,.8],[-28.2,1475.4,.5],[-25.4,1472.6,.5],[-22.4,1469.2,.5],[-19.2,1466.2,.5],[-16.4,1463.9,.5],[-14.4,1462.8,.5]];
// The trodden mud in the same order. The third value says how wide the reed behind the edge is: below one it is open shore.
// Three spits of reed reach into it, with a bay behind each.
const rim = [[-14.4,1458.8,.5],[-16.2,1455.6,.5],[-17.6,1451.6,.6],[-20.4,1447.7,.9],[-23.3,1445.6,2.2],
  [-24.2,1447.0,3],[-24.7,1450.3,3],[-27.2,1450.1,3],[-27.9,1446.2,3],[-29.2,1443.7,3],[-32.4,1443.0,3],[-35.8,1444.5,3.4],[-38.0,1446.6,3.5],
  [-40.6,1449.6,3.4],[-42.2,1453.4,3.4],[-40.8,1456.0,3.4],[-37.2,1456.6,3.2],[-36.8,1458.2,3.2],[-40.4,1459.0,3.2],
  [-43.0,1460.6,2.8],[-43.6,1463.4,2.6],[-42.2,1466.0,3.2],[-39.8,1467.0,3.4],[-35.8,1466.6,3],[-35.2,1468.2,3],[-38.8,1469.8,3.4],
  [-41.0,1472.0,3.2],[-38.9,1475.5,3],[-34.7,1477.9,2.4],[-31,1477.4,.8],[-28.2,1475.4,.5],[-25.4,1472.6,.5],[-22.4,1469.2,.5],[-19.2,1466.2,.5],[-16.4,1463.9,.5],[-14.4,1462.8,.5]];

// Corner cutting, twice. A third value is carried along.
function round(ring) {
  for (let k=0;k<2;k++) ring = ring.flatMap((a,i) => {
    const b = ring[(i+1)%ring.length];
    return [.25,.75].map(t => a.map((v,j) => v+(b[j]-v)*t));
  });
  return ring;
}
const smooth = round(rim), whole = round(land);
export const mud = smooth.map(([x,y]) => [x,y]);
export const bank = whole.map(([x,y,out],i) => {
  const a = whole[(i+whole.length-1)%whole.length], b = whole[(i+1)%whole.length], l = Math.hypot(b[0]-a[0],b[1]-a[1]);
  return [x-(b[1]-a[1])/l*out,y+(b[0]-a[0])/l*out];
});
const closed = ring => [...ring,ring[0]], mudLine = closed(mud), bankLine = closed(bank);
// Where the land ends behind the reed, and 5 m of shallows around it.
export const box = [-52,1435,-8,1486];

const fract = v => v-Math.floor(v);
export const random = (i,salt = 0) => fract(Math.sin(i*127.1+salt*311.7)*43758.5453);
const cell = (i,j) => fract(Math.sin(i*127.1+j*311.7)*43758.5453);
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = fract(x), v = fract(y), a = u*u*(3-2*u), b = v*v*(3-2*v);
  return (cell(i,j)*(1-a)+cell(i+1,j)*a)*(1-b)+(cell(i,j+1)*(1-a)+cell(i+1,j+1)*a)*b;
}
const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
const ease = (v,low,high) => { const t = clamp((v-low)/(high-low),0,1); return t*t*(3-2*t); };

// Metres from a point to a thing.
function gap([px,py], {center:[x,y],length = 0,radius,rot = 0}) {
  const half = Math.max(0,length/2-radius), ux = Math.cos(rot*Math.PI/180)*half, uy = Math.sin(rot*Math.PI/180)*half;
  return (length ? distanceToLine([px,py],[[x-ux,y-uy],[x+ux,y+uy]]) : Math.hypot(px-x,py-y))-radius;
}
// Standing water on the mud: x, y, radius.
export const puddles = [[-21.6,1463.2,.9],[-21.8,1457.9,.8],[-26.6,1467.8,.95],[-25.3,1452.4,.75],[-30.6,1463.4,.7],
  [-34.2,1452.2,1.0],[-33.6,1466.4,.8],[-31.8,1470.2,.55],[-41.4,1462.6,.7],[-29.4,1446.4,.7]];
// Metres to the edge of the nearest puddle, above zero inside it.
export function pool(x, y) {
  let best = -9;
  for (const [px,py,r] of puddles) best = Math.max(best,r-Math.hypot((x-px)*.82,y-py));
  return best+.75*(noise(x*1.1+9,y*1.1)-.5);
}
// Metres to the waterline, above zero on land.
export const shore = (x,y) => (inside([x,y],bank) ? 1 : -1)*distanceToLine([x,y],bankLine);
// The wreck lies with its broken end in a hollow of the mud and its bow in the water.
export const boat = {center:[-17.5,1465.9],rot:43,length:3.5,radius:.86,level:.02,roll:.07,pitch:-.015};
// Height of the ground, also below the lake.
export function terrain(x, y) {
  return rough(x,y)-.16*ease(-gap([x,y],boat),.1,.5);
}
function rough(x, y) {
  const d = shore(x,y)+.5*(noise(x*.8,y*.8)-.5);
  if (d < 0) return Math.max(-1.1,.13*d-.012*d*d*Math.sign(-d));
  const t = Math.min(1,d/2.4), open = ease(d,.8,3)*(1-ease(5-Math.hypot(x-steps.foot,y-1460.8),0,3));
  return mudLevel*(t*(2-t)*.35+.65*t*t*(3-2*t))+open*(.085*(noise(x*.42,y*.42)-.5)+.035*(noise(x*1.3+5,y*1.3)-.5))-.03*ease(pool(x,y),-.2,.4);
}

const onDeck = (x,y) => arms.some(([x0,y0,x1,y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
const onSteps = (x,y) => x >= steps.foot && x <= steps.top && y >= steps.y0 && y <= steps.y1;
// Height of the walking surface, or null over water and in the reed. `soil` gives the height of the mud.
export function surface(x, y, soil = terrain) {
  if (onDeck(x,y)) return deckLevel;
  if (onSteps(x,y)) return mudLevel+(deckLevel-mudLevel)*(x-steps.foot)/(steps.top-steps.foot);
  return inside([x,y],mud) ? soil(x,y) : null;
}
const flat = () => mudLevel;

// Things that cannot be walked through: place, turn from +x counter-clockwise in degrees, radius. Those with `length` are
// solid along it.
const stone = {kind:'travel-stone',center:[-6.5,1461.5],rot:135,radius:.5,range:120};
export const nests = [
  {id:'north',center:[-30.4,1472.3],rot:245,radius:.78},
  {id:'west',center:[-39.2,1462.2],rot:5,radius:.78},
  {id:'south',center:[-31.6,1447.4],rot:80,radius:.78}
];
export const posts = [[-13.72,1462.72],[-2.0,1473.7],[2.0,1449.3],[13.7,1458.9]].map(center => ({center,radius:.2}));
// Storm lanterns hang on the first two posts. `rot` is where the arm points, `flame` is x, y and height of the light.
const lanternLevel = 2.1;
export const lanterns = [230,255].map((rot,i) => {
  const [x,y] = posts[i].center, a = rot*Math.PI/180;
  return {rot,flame:[x+.48*Math.cos(a),y+.48*Math.sin(a),lanternLevel-.24]};
});
export const drifts = [
  {center:[-33.1,1474.7],rot:216,length:4.6,radius:.42,size:1},
  {center:[-21.4,1449.6],rot:152,length:3.0,radius:.32,size:.68}
];
export const rocks = [
  ...[[-14.5,1463.1,.9,0],[-15.2,1463.3,.75,1],[-16.0,1463.0,.62,0],[-16.9,1462.75,.5,1],[-14.7,1458.5,.85,0],[-15.6,1458.6,.6,1],[-16.6,1458.9,.5,0],[-17.2,1463.1,.42,1],
    [-20.6,1467.6,.7,0],[-21.4,1468.2,.45,1],[-17.1,1454.0,.75,0],[-25.8,1473.6,.5,0],[-26.4,1474.1,.36,1],[-18.2,1450.6,.6,1]]
    .map(([x,y,size,kind],i) => ({kind:'Rock_'+'AB'[kind],center:[x,y],rot:i*77,size,radius:.40*size}))
];
export const solids = [stone,...nests,...posts,...drifts,...rocks,boat];
export const clearance = (x,y) => solids.reduce((best,s) => Math.min(best,gap([x,y],s)),Infinity);

const round8 = [...Array(8).keys()].map(i => [margin*Math.cos(i*Math.PI/4),margin*Math.sin(i*Math.PI/4)]);
const edges = [...arms.map(([x0,y0,x1,y1]) => closed([[x0,y0],[x1,y0],[x1,y1],[x0,y1]])),mudLine]
  .flatMap(line => line.slice(1).map((b,i) => [line[i],b]));

// Quarter-metre squares of open mud, where only the height is left to ask for. Found out once, for the monsters ask often.
const open = new Map();
function roomy(x, y) {
  const i = Math.floor(x*4), j = Math.floor(y*4), key = i*16384+j;
  if (!open.has(key)) {
    const p = [(i+.5)/4,(j+.5)/4], far = margin+.18;
    open.set(key,inside(p,mud) && clearance(...p) > far && edges.every(e => distanceToLine(p,e) > far) && p[0] < steps.foot-far);
  }
  return open.get(key);
}

// Height of the mud between points a quarter of a metre apart, within a few millimetres of terrain().
const heights = new Map();
function corner(i, j) {
  const key = i*16384+j;
  let h = heights.get(key);
  if (h === undefined) heights.set(key,h = terrain(i/4,j/4));
  return h;
}
function level(x, y) {
  const i = Math.floor(x*4), j = Math.floor(y*4), s = x*4-i, t = y*4-j;
  return (corner(i,j)*(1-s)+corner(i+1,j)*s)*(1-t)+(corner(i,j+1)*(1-s)+corner(i+1,j+1)*s)*t;
}

// Height when there is ground all round a walker who comes from height `from`, otherwise null.
function standOn(x, y, from, soil) {
  if (roomy(x,y)) { const h = soil(x,y); return Math.abs(h-from) > .35 ? null : h; }
  const h = surface(x,y,soil);
  if (h === null || Math.abs(h-from) > .35 || clearance(x,y) < margin) return null;
  for (const [dx,dy] of round8) {
    // The mud is level to a few centimetres, so its exact height does not matter here.
    const edge = surface(x+dx,y+dy,flat);
    if (edge === null || Math.abs(edge-h) > .35) return null;
  }
  return h;
}

// What land.js asks of a ground with heights of its own.
export const field = {
  id:'reed-shore', props:[stone],
  on:(x,y) => x > -47 && x < 15 && surface(x,y,flat) !== null,
  stand:(x, y, from) => standOn(x,y,from,terrain),
  // The same for the monsters, who ask far more often and may stand a few millimetres off.
  roam:(x, y, from) => standOn(x,y,from,level),
  along(x, y) {
    let best = Infinity, side;
    for (const e of edges) {
      const d = distanceToLine([x,y],e);
      if (d < best) { best = d; side = e; }
    }
    const [a,b] = side, l = Math.hypot(b[0]-a[0],b[1]-a[1]);
    return [(b[0]-a[0])/l,(b[1]-a[1])/l];
  }
};

// For the fights. `refuge` is where no monster may stand: the deck, the steps and the ground at their foot.
// Each area has its `roam` polygon, `home` and `spawns` as [x, y, yaw], yaw as in foes.js: 0 looks to map south, half pi to the east.
const facing = (from,to) => Math.atan2(to[0]-from[0],from[1]-to[1]);
const around = ([x,y],r) => [...Array(16).keys()].map(i => [x+r*Math.cos(i*Math.PI/8),y+r*Math.sin(i*Math.PI/8)])
  .map(([px,py]) => {
    // As far as a crab gets on this line before the reed, the water or the steps.
    let reached = [x,y];
    for (let k=.05;k<=1;k+=.05) {
      const p = [x+(px-x)*k,y+(py-y)*k];
      if (!inside(p,mud) || distanceToLine(p,mudLine) < .9 || p[0] > -19.6) break;
      reached = p;
    }
    return reached;
  });
export const middle = [-27.6,1460];
const way = ({center:[x,y]},r) => { const l = Math.hypot(middle[0]-x,middle[1]-y); return [x+(middle[0]-x)/l*r,y+(middle[1]-y)/l*r]; };
const wolfRoam = [[-19.8,1463.6],[-19.8,1456.4],[-22.2,1449.8],[-25.9,1451.8],[-29.2,1448.6],[-35.4,1447.4],[-38.4,1449.6],[-40.4,1453.4],[-36.0,1455.0],[-35.8,1459.6],[-40.6,1461.2],[-40.8,1464.2],[-34.6,1465.4],[-34.0,1469.0],[-38.6,1471.6],[-34.4,1473.2],[-29,1470],[-24,1468.2]];
export const wilds = {
  id:'reed-shore',
  refuge:[[[-19,1457.2],[-14,1457.2],[-14,1458.6],[-2.2,1458.6],[-2.2,1449],[2.2,1449],[2.2,1458.6],[14,1458.6],[14,1463],[2.2,1463],[2.2,1474],[-2.2,1474],[-2.2,1463],[-14,1463],[-14,1464.4],[-19,1464.4]]],
  open:{center:middle,radius:8},
  areas:[
    ...nests.map(n => { const p = way(n,1.7); return {id:'nest-'+n.id,kind:'crab',home:n.center,roam:around(n.center,8),stroll:2.6,spawns:[[...p,facing(p,middle),terrain(...p)]]}; }),
    {id:'pack',kind:'wolf',home:[-36.5,1453.5],stroll:5,patrol:[[-30,1453],[-26,1458],[-25,1464],[-29.5,1467.5]],roam:wolfRoam,
      spawns:[[-36.8,1454.6],[-34.4,1450.6],[-38.2,1452.2]].map(p => [...p,facing(p,middle),terrain(...p)])}
  ],
  // Only for the hours of ecology.js: the moths over the wolf ground, and the rare fish out in the open water south of the shore.
  extras:[
    {id:'moths',kind:'moth',stroll:4,roam:wolfRoam,spawns:[[-31,1460],[-28,1451],[-33,1462],[-30.5,1456],[-27,1456],[-34,1457]].map(p => [...p,facing(p,middle),terrain(...p)])},
    {id:'gold',kind:'goldperch',stroll:3,shallow:true,swim:(x, y) => shore(x,y) < -1.2 && y < 1440 ? 0 : null,roam:[[-38,1428],[-22,1428],[-22,1440],[-38,1440]],spawns:[[-30,1434,0,0]]}
  ]
};

// ---------- plants ----------

const routes = [[[0,100],[0,1460]],[[0,1460],[0,2380]],[[0,1460],[1040,1850]],[[0,1460],[400,700]]];
// Reed in open water, as x, y, half length, half width, turn: one thick stand south of the steps, some near the deck, the rest far out.
const beds = [[-11.2,1451.6,5.4,3.0,-.9],[-20.6,1443.4,4.6,2.0,-.45],[-9.4,1468.4,1.5,.9,.4],[6.4,1468.8,3.0,1.6,.5],[8.6,1453.4,2.6,1.5,-.3],[-19.6,1480.8,3.4,1.3,.5],[-29.5,1484,3.5,1.6,-.1]];
const distant = [[34,1448,13,2.2,.25],[27,1489,10,2,-.2],[-14,1404,16,2.4,.08],[-52,1418,16,3,.3],[52,1412,15,2.6,-.3],[-78,1452,4,18,.1],[-70,1500,13,3,.5],[-22,1512,14,2.4,-.15],[66,1508,17,2.6,.2],[-36,1382,18,3,-.1],[96,1462,9,2.6,.5],[-112,1478,6,16,.2],[26,1372,14,2.4,.3]];

// Metres from a point outside the mud to its edge, and how wide the reed is there.
function edgeAt(x, y) {
  let best = Infinity, out = 0;
  smooth.forEach((a,i) => {
    const b = smooth[(i+1)%smooth.length], d = distanceToLine([x,y],[a,b]);
    if (d < best) { best = d; out = Math.max(a[2],b[2]); }
  });
  return [best,out];
}

// Every group of reed: x, y, height, turn, size, model and how far out it is. `far` groups never need their detailed model.
export function reeds() {
  const found = [];
  let n = 0;
  function put(x, y, high, far = false, size = 1) {
    n++;
    found.push({x,y,level:far ? -.35 : Math.max(-.45,terrain(x,y)-.03),turn:6.283*random(n,1),size:size*(.92+.22*random(n,2)),high:high*(.88+.24*random(n,3)),model:Math.floor(3*random(n,4)),tone:random(n,5),far});
  }
  // The belt from the edge of the mud into the water: low and thin in front, with gaps and crowns of different height behind.
  const pace = .71;
  for (let i=0;i<54;i++) for (let j=0;j<68;j++) {
    const id = i*89+j, x = -50+(i+.85*random(id,11))*pace, y = 1437+(j+.85*random(id,12))*pace;
    if (inside([x,y],mud) || shore(x,y) < -1.5+1.6*(noise(x*.5,y*.5)-.3) || clearance(x,y) < .1) continue;
    const [d,out] = edgeAt(x,y), crown = noise(x*.55+3,y*.55), clump = noise(x*.75,y*.75+20);
    if (out < 1.3 || d < .6) continue;
    if (random(id,13) > (.70+.30*ease(d,.3,1.1))*(d > 1.6 ? ease(clump,.10,.40) : 1)) continue;
    put(x,y,(.60+.34*ease(d,.2,2.4)+.44*(crown-.35))*(out < 2.5 ? .85 : 1));
  }
  // A loose low row in front follows the edge, so that no spit ends bare.
  let next = 0, walked = 0;
  smooth.forEach(([ax,ay,out],i) => {
    const [bx,by] = smooth[(i+1)%smooth.length], l = Math.hypot(bx-ax,by-ay);
    for (;next<walked+l;next+=.75+.45*random(i,14)) {
      const t = next-walked, d = .28+.30*random(i+next,15), x = ax+(bx-ax)/l*t-(by-ay)/l*d, y = ay+(by-ay)/l*t+(bx-ax)/l*d;
      if (out > 1.3 && clearance(x,y) > .1) put(x,y,.50+.36*noise(x*.9,y*.9));
    }
    walked += l;
  });
  const bed = ([cx,cy,long,wide,turn],pace,far) => {
    const c = Math.cos(turn), s = Math.sin(turn), reach = Math.max(long,wide);
    for (let i=-reach;i<=reach;i+=pace) for (let j=-reach;j<=reach;j+=pace) {
      const id = Math.round(i*31+j*57+cx*7+cy), u = i+pace*.8*(random(id,21)-.5), v = j+pace*.8*(random(id,22)-.5);
      const r = (u/long)**2+(v/wide)**2;
      if (r > 1-.5*(noise(u*.7+cx,v*.7)-.35)) continue;
      const x = cx+u*c-v*s, y = cy+u*s+v*c;
      if (arms.some(([x0,y0,x1,y1]) => x > x0-.8 && x < x1+.8 && y > y0-.8 && y < y1+.8) || inside([x,y],mud) || onSteps(x,y)) continue;
      if (far && routes.some(line => distanceToLine([x,y],line) < 9)) continue;
      put(x,y,far ? .8 : .78+.42*(1-r),far,far ? 1.75 : 1);
    }
  };
  for (const b of beds) bed(b,.70,false);
  for (const b of distant) bed(b,1.56,true);
  return found;
}

// Where people have walked through the soft mud, from x, y to x, y.
export const tracks = [[-16.9,1460.6,-27.4,1460.2],[-26.2,1461.2,-29.7,1470.2],[-26.4,1458.8,-31.0,1449.4],[-28.4,1460.9,-37.6,1462.4],[-20.6,1456.2,-34.2,1455.0],[-19.6,1462.6,-28.6,1469.0]];

// Small stones lie in loose groups. They are too low to be in anybody's way.
export function pebbles() {
  const found = [];
  for (let k=0;k<46;k++) {
    const cx = -42+26*random(k,81), cy = 1445+31*random(k,82);
    for (let i=0;i<2+4*random(k,83);i++) {
      const id = k*9+i, a = 6.283*random(id,84), r = .15+.9*random(id,85)**2, x = cx+r*Math.cos(a), y = cy+r*Math.sin(a);
      if (inside([x,y],mud) && !onSteps(x,y) && clearance(x,y) > .1) found.push({x,y,turn:6.283*random(id,86),size:.10+.24*random(id,87)**2.5});
    }
  }
  return found;
}

// Grass, straw on the ground and fallen reed: kind, place, turn, size.
export function litter() {
  const found = [], free = (x,y,r) => inside([x,y],mud) && clearance(x,y) > r && !onSteps(x,y);
  let n = 0;
  const put = (kind,x,y,size) => { n++; found.push({kind,x,y,turn:6.283*random(n,31),size:size*(.8+.45*random(n,32)),tone:random(n,33)}); };
  smooth.forEach(([ax,ay,out],i) => {
    const [bx,by] = smooth[(i+1)%smooth.length], l = Math.hypot(bx-ax,by-ay), nx = -(by-ay)/l, ny = (bx-ax)/l, wild = out > 1.3;
    // Grass hides the feet of the reed and thins out towards the open mud.
    for (let k=0;k<Math.round(l/(wild ? .20 : .6));k++) {
      const s = random(i*61+k,41)*l, d = wild ? .75-1.7*random(i*61+k,42)**1.8 : -.5+1.1*random(i*61+k,42), x = ax+(bx-ax)/l*s+nx*d, y = ay+(by-ay)/l*s+ny*d;
      if (clearance(x,y) < .05 || onSteps(x,y) || x > -14.6) continue;
      put(k%3 === 0 ? 'Tuft_B' : 'Tuft_A',x,y,wild ? (.75+1.0*random(i*61+k,45)**2)*(d > 0 ? 1.25 : .8) : .7);
    }
    for (let k=0;k<Math.round(l/(wild ? .42 : 1.0));k++) {
      const s = random(i*67+k,43)*l, d = (wild ? .5 : .2)-2.3*random(i*67+k,44)**1.5, x = ax+(bx-ax)/l*s+nx*d, y = ay+(by-ay)/l*s+ny*d;
      if (!onSteps(x,y) && x < -15) put(k%2 ? 'Straw_B' : 'Straw_A',x,y,.95);
    }
  });
  // Loose on the open mud, thinner in the trodden middle.
  for (let k=0;k<420;k++) {
    const x = -43+29*random(k,51), y = 1443+35*random(k,52), near = ease(Math.hypot(x-middle[0],y-middle[1]),3,13);
    if (!free(x,y,.1) || pool(x,y) > -.1 || random(k,53) > .30+.17*near) continue;
    put(k%4 === 0 && near > .25 && pool(x,y) < -.2 ? 'Tuft_A' : k%2 ? 'Straw_B' : 'Straw_A',x,y,k%4 ? .85 : .62);
  }
  for (const {center:[x,y]} of nests) for (let k=0;k<7;k++) {
    const a = k*.9+random(k,61), r = .9+.5*random(k,62);
    put(k%2 ? 'Straw_B' : 'Straw_A',x+r*Math.cos(a),y+r*Math.sin(a),.8);
    if (k%2) put('Fallen',x+.85*Math.cos(a),y+.85*Math.sin(a),.42);
  }
  for (const [x,y,size] of [[-19.6,1464.2,.8],[-38.9,1472.6,1],[-36.4,1457.4,1.0],[-34.6,1445.6,.95],[-25.9,1450.6,.95],[-34.9,1467.4,1.0],[-17.8,1456.6,.75],[-28.6,1474.0,.8],[-41.6,1465.0,.9]]) put('Fallen',x,y,size);
  return found;
}

// ---------- the deck ----------

// Solid models of reed.glb: kind, map place, height, turn in degrees, and where needed size, pitch (nose up) and roll in radians.
export function pieces() {
  const found = [], put = (kind,x,y,level,rot = 0,more = {}) => found.push({kind,x,y,level,rot,...more});
  let n = 0;
  // Boards lie across the arms. The middle square belongs to the long arm.
  const row = (from,to,at,turn) => {
    const count = Math.round((to-from)/.27);
    for (let i=0;i<count;i++) {
      n++;
      const s = from+(i+.5)*(to-from)/count;
      put('Board_'+'ABCDEF'[Math.floor(6*random(n,71))],...at(s),deckLevel-.004-.012*random(n,72),turn+(random(n,73) < .5 ? 180 : 0)+.8*(random(n,74)-.5));
    }
  };
  row(-14,14,s => [s,1460.8],90);
  row(1449,1458.6,s => [0,s],0);
  row(1463,1474,s => [0,s],0);
  // Stringers under both sides, then cross beams that show their ends, then piles.
  const line = (from,to,at,turn) => { for (let s=from+1.5;s<to;s+=3) for (const side of [-1.9,0,1.9]) put('Beam',...at(Math.min(s,to-1.5),side),.64,turn); };
  line(-14,14,(s,side) => [s,1460.8+side],0);
  line(1449,1458.6,(s,side) => [side,s],90);
  line(1463,1474,(s,side) => [side,s],90);
  const bent = (x,y,turn,brace) => {
    const c = Math.cos(turn*Math.PI/180), s = Math.sin(turn*Math.PI/180);
    put('Beam',x,y,.44,turn,{size:[1.56,1,1]});
    for (const side of [-1.95,1.95]) {
      n++;
      // Pressed together, so that the weed still shows just over the water.
      put('Post',x+c*side,y+s*side,-1.02,360*random(n,75),{size:[1,1,.4]});
    }
    if (brace) put('Beam',x+c*1.1,y+s*1.1,-.02,turn,{size:[.5,.72,.72],pitch:.72});
  };
  for (const x of [-13.5,-10.4,-7.3,-4.3,4.3,7.4,10.5,13.5]) bent(x,1460.8,90,Math.abs(x) > 8);
  for (const y of [1449.5,1452.4,1455.4,1466.4,1469.8,1473.5]) bent(0,y,0,y < 1450 || y > 1473);
  posts.forEach(({center:[x,y]},i) => {
    put('Post',x,y,-1.7,90*i);
    if (i < 2) put('Rope',x,y,1.7,[325,300][i]);
    if (lanterns[i]) put('Iron',x+.18*Math.cos(lanterns[i].rot*Math.PI/180),y+.18*Math.sin(lanterns[i].rot*Math.PI/180),lanternLevel,lanterns[i].rot);
  });
  put('Steps',steps.top,(steps.y0+steps.y1)/2,mudLevel,180);
  for (const {center:[x,y],rot} of nests) put('Nest',x,y,terrain(x,y)-.06,rot+90);
  for (const {center:[x,y],rot,size} of drifts) put('Driftwood',x,y,terrain(x,y)-.06,rot,{size:[size,size,size]});
  for (const {kind,center:[x,y],rot,size} of rocks) put(kind,x,y,Math.max(-.1,terrain(x,y))+.02,rot,{size:[size,size,size]});
  const {center:[bx,by],rot,level,roll,pitch} = boat, lie = {rot,level,roll,pitch}, half = 1.75*Math.cos(lie.rot*Math.PI/180), side = 1.75*Math.sin(lie.rot*Math.PI/180);
  for (const kind of ['Boat','Bilge']) found.push({kind,x:bx-half,y:by-side,...lie});
  return found;
}
