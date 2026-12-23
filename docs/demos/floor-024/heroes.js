import { keys } from './store.js';
import { lightPeople } from './people-light.js';
import { createExpression } from '../../shared/avatar/expression.js';
import { heroes as fighters } from './combat-data.js';
import { gaits } from './gait.js';
import { enlist, loadYuuki } from './yuuki.js';
import { refit, loadKirito } from './kirito.js';
import * as asuna from './asuna.js';

// Kirito and Asuna are the party; Yuuki stands by as a guest. A guest is not remembered, so the saved hero stays as it is.
const heroes = [
  {id:'kirito', name:'桐人', yaw:-Math.PI/2, load:loadKirito},
  {id:'asuna', name:'亞絲娜', yaw:-Math.PI/2, load:asuna.loadAsuna},
  {id:'yuuki', name:'有紀', yaw:-Math.PI/2, guest:true, load:loadYuuki}
];
const key = keys.hero;
export function storedHero(storage) {
  try { return heroes.find(h => h.id === storage().getItem(key)) || heroes[0]; }
  catch { return heroes[0]; }
}
export async function loadSelection(entry) {
  const model = await entry.load();
  if (!model?.group || !model.updatePose) throw new Error('角色模型或步態無法載入');
  return model;
}
// Takes a figure out of the scene with everything it holds on the graphics card.
export function release(model) {
  model.group.removeFromParent();
  const resources = new Set();
  model.group.traverse(n => {
    if (n.geometry) resources.add(n.geometry);
    if (n.skeleton) resources.add(n.skeleton);
    for (const m of [n.material].flat().filter(Boolean)) {
      resources.add(m);
      for (const v of Object.values(m)) if (v?.isTexture) resources.add(v);
    }
  });
  resources.forEach(r => r.dispose());
}
// Puts the figures' numbers into the shared tables once, when the party is built.
let fitted = false;
export async function createHeroes(player, store) {
  if (!fitted) { fitted = true; enlist(fighters,gaits); refit(gaits); asuna.refit(gaits); }
  let message = '';
  const cache = new Map();
  let current, busy = false, disposed = false;
  const face = createExpression();
  // Downloads a hero once and keeps it; the first caller's download is shared by the rest.
  const loading = new Map();
  function fetchModel(entry) {
    if (cache.has(entry)) return Promise.resolve(cache.get(entry));
    if (!loading.has(entry)) loading.set(entry,loadSelection(entry).then(model => {
      if (disposed) { release(model); return null; }
      model.group.rotation.y = entry.yaw;
      model.group.traverse(n => { if (n.isMesh) n.castShadow = n.receiveShadow = true; });
      lightPeople(model.group);
      model.finish?.();
      cache.set(entry,model);
      return model;
    }).finally(() => loading.delete(entry)));
    return loading.get(entry);
  }
  async function select(entry) {
    if (busy || disposed) return;
    busy = true;
    try {
      const model = await fetchModel(entry);
      if (!model) return;
      if (current) cache.get(current).group.removeFromParent();
      player.add(model.group);
      current = entry;
      message = '';
      try { if (!entry.guest) store.setItem(key,entry.id); } catch {}
    } catch (error) {
      message = entry.name+'載入失敗｜'+error.message;
      if (!current) throw error;
    } finally { busy = false; }
  }
  const saved = storedHero(() => store);
  await select(heroes[0]);
  if (saved !== current) await select(saved);
  return {
    get message() { return message; },
    // Every downloaded hero, including the one standing by.
    models:() => Object.fromEntries([...cache].map(([entry,model]) => [entry.id,model])),
    party:() => heroes.map((h,i) => ({slot:i+1,id:h.id,name:h.name,active:h === current})),
    // A hero that is not playing (for the group photo): loaded and kept, but not put on the player.
    load:id => { const entry = heroes.find(h => h.id === id); return entry ? fetchModel(entry) : Promise.reject(new Error('沒有這位角色 '+id)); },
    // The model now on the player.
    get activeId() { return current?.id; },
    select(slot) {
      const entry = heroes[slot-1];
      if (!entry || entry === current || busy) return false;
      select(entry);
    },
    // hurt() for a hit and smile(seconds) for good news; a model without the shapes ignores them.
    face,
    updatePose:pose => cache.get(current).updatePose({...pose,expression:face.weights(pose.time ?? 0)}),
    dispose() {
      disposed = true;
      cache.forEach(release);
      cache.clear();
    }
  };
}
