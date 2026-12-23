// The Mist Isles (mist.glb, mist_low.glb): a willow isle with three small isles on wooden bridges and a pier with three bell buoys.
// Where people walk comes from shapes.json ("mist-isles", the bridges in spurs); this file only draws the models and holds the lake fog
// and the bell. The model is lowered so that its bridge deck stands at the walking level of the map.
const load = 400, release = 450, near = {laptop:100,phone:70}, deck = 2.5, walk = .85;
export const lower = walk-deck;
// The bells of the buoys, in metres from the centre of the isles (+x east, +z south), as the model has them.
// The fourth floats beside the turn of the long bridge from the duel island, on the right of a walker coming in.
export const buoys = [[-13,22],[0,26],[13,22],[-49,13]];
// How much the fog may cover the willow at most: its crown stays a silhouette above the isles.
export const willowFog = .6;
// Extra fog over the lake around the isles; the bridge decks keep a view of a few dozen metres.
export const fogPeak = .011, fogFrom = 80, fogTo = 220;

const smooth = (a,b,v) => { const t = Math.min(1,Math.max(0,(v-a)/(b-a))); return t*t*(3-2*t); };
export const fogAt = distance => fogPeak*(1-smooth(fogFrom,fogTo,distance));

// Metres from the player (scene x, z) to the nearest buoy, and the loudness of its bell (0 beyond 90 m).
export function nearestBuoy(centre, x, z) {
  const [cx,cy] = centre;
  let best = Infinity;
  for (const [bx,bz] of buoys) best = Math.min(best,Math.hypot(x-cx-bx,z+cy-bz));
  return {distance:best,gain:best < 90 ? Math.pow(1-best/90,1.5) : 0};
}

export function placeMist(scene, centre) {
  let state = 'away', waiting = null, shown = null, kept = false, rung = -9;
  async function fetchModels() {
    const [T,{getSmartGltfLoader}] = await Promise.all([import('three'),import('../floor-001/glb-rig-loader.js')]);
    const loader = getSmartGltfLoader();
    const [full,low] = await Promise.all(['./mist.glb','./mist_low.glb'].map(url => loader.loadAsync(url)));
    const group = new T.Group();
    group.name = 'mist-isles';
    group.position.set(centre[0],lower,-centre[1]);
    for (const [model,part] of [[full.scene,'full'],[low.scene,'low']]) {
      // The buoys float on the water itself, not on the lowered deck.
      model.traverse(o => { if (/^Buoy/.test(o.name)) o.position.y -= lower; if (o.isMesh) o.receiveShadow = true; });
      model.name = part;
      // A copy of the first buoy rides at the bend of the long bridge.
      const first = model.getObjectByName('Buoy_A');
      if (first) {
        const bend = first.clone();
        bend.name = 'Buoy_Bend';
        bend.position.set(buoys[3][0],first.position.y,buoys[3][1]);
        first.parent.add(bend);
      }
      model.getObjectByName('Willow')?.traverse(o => {
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>',
            T.ShaderChunk.fog_fragment.replace('fogColor, fogFactor','fogColor, min(fogFactor, '+willowFog.toFixed(2)+')'));
        };
        o.material.customProgramCacheKey = () => 'willow-fog';
      });
      group.add(model);
    }
    scene.add(group);
    shown = {group,full:full.scene,low:low.scene,models:[full.scene,low.scene]};
    state = 'here';
  }
  function prepare() {
    if (state === 'here') return Promise.resolve();
    if (state !== 'loading') {
      state = 'loading';
      waiting = fetchModels().catch(error => { state = 'failed'; throw error; });
    }
    return waiting;
  }
  function leave() {
    scene.remove(shown.group);
    const resources = new Set();
    for (const model of shown.models) model.traverse(o => {
      if (!o.isMesh) return;
      resources.add(o.geometry).add(o.material);
      for (const value of Object.values(o.material)) if (value?.isTexture) resources.add(value);
    });
    for (const r of resources) r.dispose();
    shown = null;
    state = 'away';
  }
  function update(player, quality) {
    const away = Math.hypot(player.x-centre[0],player.z+centre[1]);
    if (state === 'away' && away < load) prepare().catch(error => console.error('霧隱群島載入失敗',error));
    if (away < load) kept = false;
    if (state !== 'here') return;
    if (away > release && !kept) { leave(); return; }
    const close = away < near[quality === 'laptop' ? 'laptop' : 'phone']+30;
    shown.full.visible = close;
    shown.low.visible = !close;
  }
  update.prepare = place => {
    if (place !== 'mist-isles') return null;
    kept = true;
    return prepare();
  };
  // Rings the nearest buoy every few seconds while the player is within earshot. `play(gain)` makes the sound.
  update.bell = (player, time, play) => {
    const {gain} = nearestBuoy(centre,player.x,player.z);
    if (gain <= 0 || time-rung < 7) return;
    rung = time;
    play(gain);
  };
  update.fog = player => fogAt(Math.hypot(player.x-centre[0],player.z+centre[1]));
  return update;
}
