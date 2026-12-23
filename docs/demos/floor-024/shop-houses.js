// Shop houses that have a model of their own (a city.json building whose type names a `model`). The town draws the other houses
// from town.glb, so these are left out of that batch and come from <model>.glb near and <model>_low.glb far.
import * as T from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { dropDecks } from './texture-budget.js';

const nearRange = {laptop:62,phone:30};

export async function placeShopHouses(scene, city) {
  const loader = getSmartGltfLoader();
  const houses = [];
  for (const b of city.buildings) {
    const type = city.types[b.type];
    if (!type.model) continue;
    const [near,far] = await Promise.all([loader.loadAsync(`./${type.model}.glb`),loader.loadAsync(`./${type.model}_low.glb`)]);
    const group = new T.Group();
    group.position.set(b.center[0],b.level,-b.center[1]);
    group.rotation.y = (b.rot ?? 0)*Math.PI/180;
    // The deck over the water belongs only where the back of the house stands on water.
    const models = [near.scene,far.scene];
    for (const model of models) {
      if (!type.deck) dropDecks(model);
      group.add(model);
    }
    houses.push({group,near:near.scene,far:far.scene,x:b.center[0],z:-b.center[1],close:null});
    scene.add(group);
  }
  return {houses,update(p,quality) {
    const range = nearRange[quality === 'laptop' ? 'laptop' : 'phone'];
    for (const h of houses) {
      const close = Math.hypot(h.x-p.x,h.z-p.z) < range+(h.close ? 4 : 0);
      if (close === h.close) continue;
      h.close = close;
      h.near.visible = close;
      h.far.visible = !close;
    }
  }};
}
