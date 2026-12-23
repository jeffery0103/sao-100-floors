// The two workshops of the plaza quay: the modeled shops (smithy.glb, tailor.glb with their _low twins) and the keepers at the counter.
// Where each stands comes from gear-data.js; the models' own extras say where the keeper stands.
import * as T from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { loadNpc, lodFile } from './npcs.js';
import { dropDecks } from './texture-budget.js';

const nearRange = {laptop:62,phone:30}, keeperRange = {laptop:90,phone:45};
const keepers = {smithy:'./npc_daiheng.glb',tailor:'./npc_qianxu.glb'};

/** `shops` is gear-data.js's table; `height(x, z)` the ground; `deck(id)` says whether the back of the shop stands on water. */
export async function placeGearShops(scene, shops, {height, deck = () => false}) {
  const loader = getSmartGltfLoader(), placed = [];
  for (const [id,shop] of Object.entries(shops)) {
    const [near,far] = await Promise.all([loader.loadAsync(`./${id}.glb`),loader.loadAsync(`./${id}_low.glb`)]);
    const [x,y] = shop.model.at, ground = height(x,-y) ?? .8, group = new T.Group();
    group.position.set(x,ground,-y);
    for (const model of [near.scene,far.scene]) {
      if (!deck(id)) dropDecks(model);
      group.add(model);
    }
    scene.add(group);
    // The extras of the near model hold the place of the keeper in Blender metres: x, and y = map y.
    const [sx,sy] = near.scene.getObjectByName(id === 'smithy' ? 'Smithy' : 'Tailor')?.userData[id]?.stand ?? shop.model.stand;
    placed.push({id,x,z:-y,near:near.scene,far:far.scene,keeper:null,at:[x+sx,ground,-(y+sy)],close:null});
  }
  return {
    placed,
    update(p, quality, dt, talking) {
      const q = quality === 'laptop' ? 'laptop' : 'phone';
      for (const s of placed) {
        const d = Math.hypot(s.x-p.x,s.z-p.z), close = d < nearRange[q]+(s.close ? 4 : 0);
        if (close !== s.close) { s.close = close; s.near.visible = close; s.far.visible = !close; }
        const seen = d < keeperRange[q]+(s.keeper?.model.visible ? 4 : 0);
        // The keeper's textures are only loaded once the quay is near.
        if (seen && !s.keeper && !s.loading) {
          s.loading = true;
          loadNpc(lodFile(keepers[s.id],q),s.at,0).then(keeper => { s.keeper = keeper; scene.add(keeper.model); });
        }
        if (!s.keeper) continue;
        s.keeper.model.visible = seen;
        if (seen) s.keeper.update(dt,talking(s.id));
      }
    }
  };
}
