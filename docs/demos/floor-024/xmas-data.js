// Where the city decorations of the year-end event stand (floors/floor-024/events/winter-night.md, "全城裝飾"). No DOM and no Three.js here.
// Map metres: x east, y north; the scene's z is -y. The yaw of a piece turns its +Z side, which is the side that is seen.
import { local, deckHeight } from './city-map.js';

const rad = Math.PI/180;
// Pieces at one time; `near` is the triangle count of the full model and `low` the one that the phone draws.
export const caps = {
  wreath:{phone:12,laptop:24,low:140,near:239},
  ribbon:{phone:10,laptop:20,low:220,near:322},
  candle:{phone:24,laptop:48,low:78,near:138},
  icicle:{phone:16,laptop:32,low:40,near:132},
  snowman:{phone:4,laptop:6,low:424,near:986},
  gifts:{phone:6,laptop:10,low:182,near:376}
};
// Triangles that the spec leaves for each group on the phone and on the laptop.
export const quota = {
  wreath:[150,250],ribbon:[240,400],candle:[80,150],icicle:[80,150],snowman:[600,1200],gifts:[200,400]
};
export const fir = {center:[16,12],solid:1.3,height:8.11,radius:2.55,hook:[-2.1,.85,0]};
// Points that nothing of the event may stand on or hide: gate, board, the main-story talk spots and the three clients.
export const clear = [[0,4.5],[3.7,3.1],[-10,8],[-16.5,-18.5],[-16,17],[-12.4,17],[-19.6,17],[-16,13.4]];
const away = 3.6;
// The arcade keeps its door and windows behind a colonnade this deep.
const arcade = 2.7;
const overhang = .45;
const doorTypes = ['house-arcade','house-narrow','house-wide'];

const ring = (cx, cy, r, a) => [cx+r*Math.cos(a*rad),cy+r*Math.sin(a*rad)];
const far = ([x,y], list = clear) => list.every(([cx,cy]) => Math.hypot(x-cx,y-cy) >= away);
const dist = ([ax,ay],[bx,by]) => Math.hypot(ax-bx,ay-by);

export function placements(data, ground, {phone = true} = {}) {
  const standable = ([x,y]) => ground.stand(x,y,ground.surface(x,y) ?? 0) !== null;
  const pick = key => caps[key][phone ? 'phone' : 'laptop'];
  const types = data.types, out = {};
  const level = ([x,y]) => ground.surface(x,y) ?? .8;

  // Trees: the fir's three gift piles, then the foot of a stall and the shed.
  const gifts = [[-30,0],[55,0],[150,0]].map(([a]) => ring(fir.center[0],fir.center[1],2.7,a)).filter(p => standable(p));
  const extra = [[-107.4,39],[-83.6,39],[22.4,9]].filter(p => standable(p) && far(p));
  out.gifts = [...gifts,...extra].slice(0,pick('gifts')).map(p => ({at:p,y:level(p),yaw:Math.atan2(fir.center[0]-p[0],-(fir.center[1]-p[1]))}));

  const edges = [[24.2,-3],[-24.6,1.5],[-99,36],[-8.5,-24.5],[22,-22],[-27,-20]];
  out.snowman = edges.filter(p => standable(p) && far(p)).slice(0,pick('snowman'))
    .map(p => ({at:p,y:level(p),yaw:Math.atan2(-p[0],p[1]) }));

  const doors = data.buildings.filter(b => doorTypes.includes(b.type)).map(b => {
    const t = types[b.type], depth = t.depth/2-(b.type === 'house-arcade' ? arcade : 0);
    const at = local(b,t.door.x,-depth), front = local(b,t.door.x,-t.depth/2-1.2);
    return {b,t,at,front};
  }).filter(d => standable(d.front));
  const plaza = [0,0], market = [-95,38];
  const rank = (list, to) => list.map(d => ({d,k:dist(d.b.center,to)})).sort((a,b) => a.k-b.k).map(e => e.d);
  const byMarket = rank(doors,market), byPlaza = rank(doors,plaza), wreaths = [], used = new Set();
  for (let i = 0; wreaths.length < pick('wreath') && i < doors.length*2; i++) {
    const d = (i%2 ? byPlaza : byMarket)[Math.floor(i/2)];
    if (d && !used.has(d.b.id)) { used.add(d.b.id); wreaths.push(d); }
  }
  out.wreath = wreaths.map(({b,t,at}) => ({at,y:level(at)+Math.min(t.door.h,2.6)*.78,yaw:b.rot*rad,building:b.id}));

  const arcades = rank(data.buildings.filter(b => b.type === 'house-arcade').map(b => ({b,front:local(b,0,-types[b.type].depth/2-1.2)})).filter(d => standable(d.front)),plaza);
  const candles = [];
  for (const {b} of arcades) {
    const t = types[b.type];
    for (const side of [-1,1]) {
      const at = local(b,side*3,-t.depth/2+arcade-.15);
      if (candles.length < pick('candle')) candles.push({at,y:level(at)+.92,yaw:b.rot*rad,building:b.id});
    }
  }
  out.candle = candles;

  // Ice on the eaves of the streets of the west bank, away from the doors.
  // The roofs overhang the walls by `overhang` (city.js): a gable-side house has its eave along the front, a gable-front house along both sides.
  const west = data.buildings.filter(b => b.center[0] < -100 && ['house-narrow','house-wide'].includes(b.type));
  const eaves = [], line = (b, t) => t.depth/2+overhang;
  const sites = [];
  for (const {b} of rank(west.map(b => ({b})),[-123,0])) {
    const t = types[b.type];
    if (t.roof === 'gable-side') for (const x of [-3.2,3.2]) sites.push({b,t,at:local(b,x,-line(b,t)-.05),turn:0});
    else for (const s of [-1,1]) sites.push({b,t,at:local(b,s*(t.width/2+overhang+.05),-t.depth/2+.6),turn:Math.PI/2});
  }
  // Wide houses first, so the short phone list sits on the street front.
  for (const e of [...sites.filter(s => s.turn === 0),...sites.filter(s => s.turn)]) {
    if (eaves.length < pick('icicle') && far(e.at)) eaves.push({at:e.at,y:level(e.at)+e.t.eave-.05,yaw:e.b.rot*rad+e.turn,building:e.b.id});
  }
  out.icicle = eaves;

  // Ribbons on the outer sides of the rails of the north-east bridge and the plaza pontoon, bays two metres long.
  const bridges = data.bridges.filter(b => ['bridge-northeast','bridge-plaza-pontoon'].includes(b.id));
  const lists = bridges.flatMap(br => [-1,1].map(side => {
    const list = [], bays = Math.floor(br.length/2);
    for (let i = 0; i < bays; i++) {
      const s = (i+.5)*br.length/bays, nx = -br.uy*side, ny = br.ux*side, off = br.width/2+.05;
      const at = [br.path[0][0]+br.ux*s+nx*off,br.path[0][1]+br.uy*s+ny*off];
      list.push({at,y:deckHeight(br,s)+1.02,yaw:Math.atan2(nx,-ny),bridge:br.id});
    }
    return list;
  }));
  const ribbons = [];
  for (let i = 0; ribbons.length < pick('ribbon') && lists.some(l => i < l.length); i++) {
    for (const l of lists) if (i < l.length && ribbons.length < pick('ribbon')) ribbons.push(l[i]);
  }
  out.ribbon = ribbons;
  return out;
}

// Triangles of a group on the phone (all low models) against the spec's quota.
export const triangles = (counts, phone = true) => Object.fromEntries(Object.entries(counts).map(([k,n]) => [k,n*(phone ? caps[k].low : caps[k].near)]));
export { far as clearOf };
