// The test field: ?foes=crab,wolf puts those monsters into the training yard in place of the dummies. A name may come again.
// Nothing of this is loaded without that parameter.
import * as T from 'three';
import { foes as kinds, limits } from './foe-data.js';
import { createGroup } from './foe-group.js';

// Map points, the first ones deepest in the yard, all out of sight from the stone.
const spots = [[112,36],[115,38],[109.2,37],[115.5,33.2],[109.5,32.2],[112,39.5]], pool = {center:[112,33.5],radius:5.4};
const again = {after:600,away:3};

// What the yard keeps when the dummies are put away.
export const cleared = objects => objects.filter(o => !o.kind.endsWith('dummy'));

export async function createArena({scene, names, yard, ground}) {
  const list = names.split(',').map(n => n.trim()).filter(n => kinds[n]).slice(0,limits.alive);
  const wet = (x,z) => Math.hypot(x-pool.center[0],z+pool.center[1]) < pool.radius;
  let dry = 0;
  const places = list.map(kind => {
    const water = kinds[kind].water, [x,y] = water ? pool.center : spots[dry++];
    return {kind,at:[x,-y],level:yard.level,yaw:0,...water ? {inside:wet} : {}};
  });
  const group = await createGroup({scene,places,ground,again}), basin = places.some(p => p.inside) ? makePool(scene,yard.level) : null;
  const {dispose} = group;
  group.dispose = () => { dispose(); basin?.dispose(); };
  return group;
}

// Shallow water for the perch. The paving lies under it, so only what is above the surface shows.
function makePool(scene, level) {
  const {center:[x,y],radius} = pool, group = new T.Group();
  const water = new T.Mesh(new T.CircleGeometry(radius,40).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x2f8794,roughness:.12,metalness:.1,transparent:true,opacity:.82}));
  const rim = new T.Mesh(new T.RingGeometry(radius,radius+.22,40).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0xb9b3a2,roughness:.9}));
  water.position.y = .012;
  rim.position.y = .02;
  water.receiveShadow = rim.receiveShadow = true;
  group.position.set(x,level,-y);
  group.add(water,rim);
  scene.add(group);
  return {dispose() { scene.remove(group); for (const m of [water,rim]) { m.geometry.dispose(); m.material.dispose(); } }};
}
