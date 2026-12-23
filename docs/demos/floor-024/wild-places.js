// Which monsters live in the two grounds and where each may go, from the plans of the grounds. No DOM and no Three.js here.
import { distanceToLine, inside } from './map-state.js';
import { field as reed, wilds as shore } from './reed-ground.js';
import { field as sunken, wilds as town } from './sunken-plan.js';
import { field as chamber } from './chamber-plan.js';

const beyond = 2.5; // metres past its ground at which a monster still goes for the player

// `refuge` holds wherever the player stands above `over`, so water that runs below the boards is not safe.
function pack({props:[{center}],id,stand,roam:quick = stand}, {refuge:rings,over = -Infinity,areas,extras = []}, ground = areas) {
  const within = (x, y) => rings.some(ring => inside([x,y],ring));
  const make = ({kind,roam,spawns,stroll,swim,shallow,patrol}) => {
    const edge = [...roam,roam[0]], reaches = (x, z) => inside([x,-z],roam) && !within(x,-z);
    return spawns.map(([x,y,yaw,level]) => ({
      kind, yaw, level, stroll, at:[x,-y], inside:reaches, patrol:patrol?.map(([px,py]) => [px,-py]),
      hunts:swim && !shallow ? (px,pz,height) => height < over && reaches(px,pz) : (px,pz) => inside([px,-pz],roam) || distanceToLine([px,-pz],edge) < beyond,
      // They never leave this ground, so it is asked straight away and not the whole map.
      stand:swim ? (px,pz) => swim(px,-pz) : (px,pz,from) => quick(px,-pz,from)
    }));
  };
  const places = ground.flatMap(make);
  return {
    id, stone:center,
    refuge:(x, z, height) => height > over && within(x,-z),
    places,
    // Every place any hour may use (ecology.js); `places` is the ground as it was before the hours.
    pool:[...places,...extras.flatMap(make)]
  };
}
export const packs = [pack(reed,shore),pack(sunken,town)];

const disc = ([x,y], r) => Array.from({length:12},(_,i) => [x+r*Math.cos(i*Math.PI/6),y+r*Math.sin(i*Math.PI/6)]);
const middle = poly => poly.reduce((sum,[x,y]) => [sum[0]+x/poly.length,sum[1]+y/poly.length],[0,0]);
// The Mist Isles have no plan of their own: they stand where the land of the map says, with the herons on the three small isles.
export function mistPack(land) {
  const isle = land.islands.find(i => i.id === 'mist-isles'), small = land.stops.filter(s => s.surface === 'mist');
  if (!isle || !small.length) return null;
  const level = isle.level, at = poly => { const [x,y] = middle(poly); return [x,y,0,level]; };
  const spot = (x, y) => [x,y,0,level];
  return pack({props:[{center:isle.stone}],id:isle.id,stand:(x, y, from = level) => land.stand(x,y,from)},{
    refuge:[disc(isle.stone,2.5)],
    areas:[
      ...small.map(stop => ({kind:'heron',stroll:3,roam:stop.polygon,spawns:[at(stop.polygon)]})),
      {kind:'slime',stroll:2.5,roam:isle.outline,spawns:[spot(1856,948),spot(1845,951)]}
    ]
  });
}
// The floor guardian is brought from its travel stone as well, by boss-group.js.
export const guardian = {id:chamber.id,stone:chamber.props[0].center};
