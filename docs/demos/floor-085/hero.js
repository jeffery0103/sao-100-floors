// 第 85 層玩家角色：沿用第 24 層已審過的英雄模型（hero_*.glb，手機用 _low）與它的步態、姿勢程式。
// 碰撞仍是 fight.js／world.js 的膠囊判定，這裡只換畫面上的模型。模型載入失敗時回傳 null，world.js 保留舊的簡化人形。
import * as T from '../floor-041/three.module.min.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { heroes as fighters } from '../floor-024/combat-data.js';
import { gaits, createGait } from '../floor-024/gait.js';
import { gaitMode, topOf, longRun, stepLength } from './pace.js';
import { createPoser } from '../floor-024/poses.js';
import { begin, lengthOf, poseAt } from '../floor-024/moves.js';
import * as kirito from '../floor-024/kirito.js';
import * as asuna from '../floor-024/asuna.js';
import * as yuuki from '../floor-024/yuuki.js';
import { paintExpression } from '../../shared/avatar/expression.js';

const DIR = '../floor-024/';
// 第 24 層的隊伍：桐人、亞絲娜、有紀，預設桐人。手機用本層的 _phone（各約 6k 面，表情留在獨立臉部網格；武器也用減半的 _phone）
const PH = './models/';
const ROSTER = [
  { id: 'kirito', name: '桐人', mod: kirito, letter: 'K', arms: 'arms.glb', phone: PH + 'hero_kirito_phone.glb', phoneArms: PH + 'arms_phone.glb' },
  { id: 'asuna', name: '亞絲娜', mod: asuna, letter: 'A', arms: 'arms.glb', phone: PH + 'hero_asuna_phone.glb', phoneArms: PH + 'arms_phone.glb' },
  { id: 'yuuki', name: '有紀', mod: yuuki, letter: 'Y', arms: 'arms_yuuki.glb', phone: PH + 'hero_yuuki_phone.glb', phoneArms: PH + 'arms_yuuki_phone.glb' }
];
// 第 85 層的兩個劍技鍵（combat.js 的 arc／leap，數值不變）各角色對應第 24 層招式資料裡的劍技：動作與顯示名稱跟著換。
// 第 24 層沒有有紀專屬的招式組（她沿用桐人的單手劍動作），這裡從單手劍招式另選兩招，與桐人區隔。
// 第 24 層有紀專屬技能（燕返迴旋、菫花四連等）合併到 main 後改接
const SKILLS = {
  kirito: { arc: { move: 'horizontal_arc', name: '水平迴旋' }, leap: { move: 'sonic_leap', name: '音速衝擊' } },
  asuna: { arc: { move: 'parallel_sting', name: '平行刺' }, leap: { move: 'shooting_star', name: '流星' } },
  yuuki: { arc: { move: 'snake_bite', name: '蛇咬' }, leap: { move: 'rage_spike', name: '憤怒刺擊' } }
};
export const skillName = (hero, kind) => SKILLS[hero]?.[kind]?.name;
export const roster = () => ROSTER.map((r, i) => ({ slot: i + 1, id: r.id, name: r.name }));
let fitted = false;
function fit() {
  if (fitted) return; fitted = true;
  yuuki.enlist(fighters, gaits); kirito.refit(gaits); asuna.refit(gaits);
}

async function loadOne(entry, low) {
  const loader = getSmartGltfLoader();
  const [{ scene: model }, { scene: kit }] = await Promise.all([
    loader.loadAsync(low && entry.phone ? entry.phone : `${DIR}hero_${entry.id}${low ? '_low' : ''}.glb`), loader.loadAsync(low && entry.phoneArms ? entry.phoneArms : DIR + entry.arms)]);
  const group = new T.Group();
  let face;
  model.traverse((n) => { if (n.isSkinnedMesh) { n.frustumCulled = false; n.castShadow = !low; if (n.morphTargetDictionary) face = n; } });
  group.add(model);
  const spec = fighters[entry.id];
  const body = { group, model, rig: { ...entry.mod.rig, knee: new T.Vector3(1, 0, 0) }, face, hasSkin: true,
    updatePose({ time = 0 }) { if (face && time > blink + 0.16) blink = time + 2.4 + 2.8 * Math.random(); if (face) paintExpression(face, { blink: Math.sin(Math.PI * T.MathUtils.clamp((time - blink) / 0.16, 0, 1)) }); } };
  let blink = 2;
  // 座標換算：第 24 層的模型面向 +X、隊伍容器再轉 -90°；第 85 層玩家正面是 -Z
  group.rotation.y = -Math.PI;
  const holder = new T.Group(); holder.add(group);
  const poser = createPoser(body, spec, gaits[entry.id]);
  const part = (name) => { const src = kit.getObjectByName(name + entry.letter); if (!src) return null; const m = new T.Mesh(src.geometry, src.material); m.castShadow = !low; return m; };
  const sword = part('Sword_'), scabbard = part('Scabbard_');
  if (scabbard) poser.sheath.add(scabbard);
  if (sword) poser.grip.add(sword);
  return { entry, holder, group, body, spec, poser, sword, scabbard, gait: createGait(longRun(gaits[entry.id])), ready: begin(spec.draw, { ...spec.ready, twist: 0, lean: 0, hand: [0.1, 0.27, 0.92], blade: [0.2, 0.1, -1] }) };
}

// player：第 85 層的玩家 Group（world.js 設定位置與 rotation.y = -yaw）
export async function createHero(player, { low = false, prefer = 'kirito' } = {}) {
  fit();
  const cache = new Map();
  let cur = null, last = null, move = null, moveT = 0, spin = 0, combo = 0, want = null;
  const listeners = new Set();
  const fetch = (entry) => { let p = cache.get(entry.id); if (!p) { p = loadOne(entry, low); cache.set(entry.id, p); p.catch(() => cache.delete(entry.id)); } return p; };
  // 切換：新角色載入完成前畫面維持原角色；連按時只換到最後選的那位。位置與朝向在 player 上，血量在 fight.pc，都不受影響。
  async function use(id) {
    const entry = ROSTER.find((r) => r.id === id) || ROSTER[0];
    want = entry.id;
    const h = await fetch(entry);
    if (want !== entry.id || cur === h) return cur;
    if (cur) cur.holder.removeFromParent();
    player.add(h.holder); cur = h; last = null; move = null; combo = 0;
    h.gait.reset({ ...bodyOf(), mode: 'walk' });
    for (const f of listeners) f(entry.id);
    return h;
  }
  // 第 24 層 gait 的方位：前方 = (-cos yaw, +sin yaw)；換算成第 85 層玩家的 rotation.y
  const bodyOf = () => ({ x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.rotation.y - Math.PI / 2 });
  await use(prefer);
  // 其餘角色在背景預先載入（不加進場景，不佔繪製次數），切換時不必等下載
  setTimeout(() => { for (const r of ROSTER) fetch(r).catch((e) => console.warn('hero preload', r.id, e)); }, 1500);
  return {
    get id() { return cur.entry.id; },
    get name() { return cur.entry.name; },
    // 合照（group-photo-floor.js）：目前主角與其他角色的模型、姿勢程式與劍
    get current() { return cur; },
    loaded: (id) => fetch(ROSTER.find((r) => r.id === id) || ROSTER[0]),
    onChange: (f) => listeners.add(f),
    skillName: (kind) => skillName(cur.entry.id, kind),
    party: () => ROSTER.map((r, i) => ({ slot: i + 1, id: r.id, name: r.name, active: r.id === cur.entry.id })),
    select: (slot) => { const r = ROSTER[slot - 1]; return r ? use(r.id) : Promise.resolve(cur); },
    cycle() { const i = ROSTER.findIndex((r) => r.id === (want || cur.entry.id)); return use(ROSTER[(i + 1) % ROSTER.length].id); },
    // 攻擊：沿用第 24 層招式資料的一般連段（依序 1→2→3）；劍技換成該角色對應的第 24 層劍技動作
    attack(kind) {
      const moves = cur.spec.moves, sk = SKILLS[cur.entry.id]?.[kind];
      const m = (sk && cur.spec.skills.find((x) => x.id === sk.move && x.path)) || (kind ? moves[moves.length - 1] : moves[combo++ % Math.min(3, moves.length)]);
      move = begin(m, cur.spec.ready); moveT = 0;
    },
    stepLength: (speed) => stepLength(longRun(gaits[cur.entry.id]), speed),
    dodge() { spin = 0.35; move = null; },
    // 每幀：dt 秒；走或跑看實際速度（pace.js）；fighting 是否接戰中（拔劍架勢）
    update(dt, { time = 0, fighting = false } = {}) {
      if (!cur || dt <= 0) return;
      const b = bodyOf();
      const from = last || b, vx = (b.x - from.x) / dt, vz = (b.z - from.z) / dt; last = b;
      const mode = spin > 0 ? 'dodge' : fighting || move ? 'combat' : gaitMode(Math.hypot(vx, vz));
      // 一幀移動太多時步態會當成瞬移而重來（手機幀率低時腿會停住），所以拆成小段；真的傳送才整段重來
      const gone = Math.hypot(b.x - from.x, b.z - from.z), n = gone < 3 ? Math.ceil(gone / 0.25) || 1 : 1;
      for (let i = 1; i <= n; i++) { const k = i / n - 1; cur.gait.step({ ...b, x: b.x + (b.x - from.x) * k, y: b.y + (b.y - from.y) * k, z: b.z + (b.z - from.z) * k, vx, vz, mode, top: topOf(mode) }, dt / n); }
      const stance = cur.gait.pose();
      let sword = null, arms = 0;
      if (move) {
        moveT += dt * 60; sword = poseAt(move, moveT); arms = 1;
        if (moveT >= lengthOf(move)) move = null;
      } else if (fighting) { sword = poseAt(cur.ready, 999); arms = 1; }
      if (spin > 0) spin = Math.max(0, spin - dt);
      cur.poser.tumble(sword && (sword.turn || sword.flip || sword.rise) ? sword : { turn: 0, flip: 0, rise: 0 });
      const s = sword || { hand: [0.1, 0.27, 0.92], blade: [0.2, 0.1, -1], twist: 0, lean: 0, hips: stance.hips };
      cur.poser.apply({ ...stance, hand: s.hand, blade: s.blade, twist: sword ? s.twist : stance.twist, lean: sword ? s.lean : stance.lean,
        hips: sword ? [s.hips?.[0] ?? stance.hips[0], s.hips?.[1] ?? stance.hips[1], stance.hips[2]] : stance.hips }, arms, dt, !move);
      cur.body.updatePose({ time });
    }
  };
}
