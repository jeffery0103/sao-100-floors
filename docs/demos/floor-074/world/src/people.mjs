// Townspeople: the four written characters of this floor, gate guards and a few talkers, plus the walking crowd (S28).
// Models are floor 24's, loaded by relative path after the world is up. ai_assisted: true, human_reviewed: false
import * as THREE from 'three';
import { getSmartGltfLoader } from '../../../../shared/models/rig-loader.js';
import { routeFrom, fit, createTownCrowd } from '../../../../shared/town-life/index.js';

// Half-size copy of a texture: a face on screen never fills more than about 500 pixels here, and a quarter of the memory does.
export function halve(tex, most = 512) { const i = tex?.image; if (!i || i.width <= most || typeof document === 'undefined') return tex; const c = document.createElement('canvas'); c.width = most; c.height = Math.round(i.height * most / i.width); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); tex.image = c; tex.needsUpdate = true; i.close?.(); return tex; }
const DIR = new URL('../../../floor-024/', import.meta.url).href, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// yaw: the way they face, 0 = +z. mark: shown on the map. Characters come from floors/floor-074/npcs/.
export const FOLK = [
  { id: 'maren', file: 'folk_matron', zh: '瑪蓮・陶瓦', en: 'Maren Tova', role: ['旅店與補給街經營者', 'Innkeeper and quartermaster'], at: [-658.3, 855.4], yaw: .7, mark: 'npc' },
  { id: 'bruno', file: 'npc_daiheng', zh: '布魯諾・重鉚', en: 'Bruno Heavy-Rivet', role: ['鍛造師', 'Smith'], at: [-656.1, 872.2], yaw: 1.4, mark: 'npc' },
  { id: 'ian', file: 'folk_merchant', zh: '伊恩・測繩', en: 'Ian Surveyline', role: ['測繪與退路情報', 'Surveyor'], at: [-642.6, 847.6], yaw: -1.0, mark: 'npc' },
  { id: 'sera', file: 'folk_ferry', zh: '賽拉・名冊', en: 'Sera Ledger', role: ['軍隊後勤紀錄員', 'Army record keeper'], at: [-647.4, 803.4], yaw: 2.6, mark: 'npc' },
  { id: 'squad', file: 'folk_fisher', zh: '低階小隊長', en: 'Rookie Squad Leader', role: ['在退路營輪值的玩家', 'A player on watch at the camp'], at: [205.5, -529.5], yaw: .6, mark: 'npc' },
  { id: 'guard-s1', file: 'folk_guard', zh: '城門衛兵', en: 'Gate Guard', at: [-654.6, 882.6], yaw: 0, lines: [['出城以後就不是安全區了。看見提燈的石柱，順著走就回得來。', 'Past this gate you are out of the safe area. Follow the lantern posts and they bring you home.'], ['迷宮在東北邊，走大道三十分鐘。體力留一半在回程。', 'The labyrinth is north-east, half an hour by the road. Keep half your stamina for the way back.']] },
  { id: 'guard-s2', file: 'folk_guard', zh: '城門衛兵', en: 'Gate Guard', at: [-645.4, 882.6], yaw: 0, lines: [['城外的木樁可以練劍。別對著城牆砍，牆不會還手，隊長會。', 'The posts outside are for practice. Leave the wall alone: it will not hit back, but the captain will.']] },
  { id: 'flower', file: 'folk_flower', zh: '賣花的姑娘', en: 'Flower Seller', at: [-641.4, 818.6], yaw: -.6, lines: [['籃子裡是草甸的藍花。瑪蓮拿它染退路旗，風一吹，遠遠就看得見。', 'Blue flowers from the meadow. Maren dyes the retreat flags with them; you can see them from far off.']] },
  { id: 'elder', file: 'folk_elder_man', zh: '老陶匠', en: 'Old Potter', at: [-661.6, 797.4], yaw: 1.2, lines: [['這裡的瓦都是我們自己燒的。風大的日子，整座城會跟著響。', 'Every tile here was fired in town. On a windy day the whole place hums.']] },
  { id: 'porter', file: 'folk_porter', zh: '搬運工', en: 'Porter', at: [-656.8, 835.4], yaw: 1.0, lines: [['補給車今天跑了兩趟退路營。再多人不登記，箱子可不會自己回來。', 'Two supply runs to the retreat camp today. If nobody signs the board, the crates will not walk back by themselves.']] },
];
const OUTFITS = [['E8DEC6', '4A5568'], ['D8C7A3', '6B4A35'], ['CFC9BC', '5B3A3A'], ['E3D5B8', '3F5A4A'], ['D9CDB4', '7A5A2E']], HAIR = ['1E1814', '4A2F1E', '7A5230', '8C8478', '2B2320', 'A9763E', '5A3A2A'];

export function createPeople(scene, { phy, world, phone, low, hour }) {
  const view = new THREE.Frustum(), M4 = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 1.5); const list = [], group = new THREE.Group(), loader = getSmartGltfLoader(); group.name = 'people'; scene.add(group); let crowd = null, stopped = false;
  const floor = (x, z, y) => { const [h] = phy.ground(x, y ?? 0, z, (y ?? phy.hf.at(x, z)) + 1.4); return h > -1e3 ? h : phy.hf.at(x, z); };
  const spot = (o, x, z) => { const p = { x, y: floor(x, z), z }; phy.resolve(p, .34); p.y = floor(p.x, p.z, p.y); Object.assign(o.p, p); o.root.position.set(p.x, p.y, p.z); };
  async function load() {
    await Promise.all(FOLK.map(async f => { const g = await loader.loadAsync(`${DIR}${f.file}${low || !f.mark ? '_low' : ''}.glb`); if (stopped) return; const o = { ...f, root: g.scene, p: { x: 0, y: 0, z: 0 }, mixer: new THREE.AnimationMixer(g.scene), act: {}, talk: 0, blend: 0, home: f.yaw }; for (const n of ['Idle', 'Talk', 'Walk', 'Wave']) { const c = g.animations.find(a => a.name === n); if (c) o.act[n] = o.mixer.clipAction(c); } o.act.Idle?.play(); o.mixer.setTime(Math.random() * 3); g.scene.traverse(n => { if (n.isMesh) { n.frustumCulled = false; n.receiveShadow = true; halve(n.material.map, f.mark ? 512 : 256); } }); g.scene.rotation.y = f.yaw; g.scene.visible = false; spot(o, ...f.at); group.add(g.scene); list.push(o); }));
    if (stopped) return; const [ox, oz] = world.townOrigin, routes = world.streets.map(s => routeFrom([], { points: s.pts.map(([u, v]) => [ox + u, -(oz + v)]), weight: s.w > 5 ? 3 : 1 })); const low1 = (x, z) => { const h = phy.hf.at(x, z), y = floor(x, z); return y - h < .4 ? y : h; }; const free = (x, y) => { const p = { x, y: phy.hf.at(x, -y), z: -y }; if (floor(x, -y) - p.y > .4) return false; phy.resolve(p, .34); return Math.hypot(p.x - x, p.z + y) < .02; }; for (const r of routes) fit(r, free);
    const kinds = ['crowd_f1', 'crowd_m1', 'crowd_f2', 'crowd_m2'].map(n => ({ name: n, url: `${DIR}${n}.glb` })); crowd = createTownCrowd({ scene: group, routes, models: { laptop: kinds, phone: kinds.slice(0, 2) }, load: u => loader.loadAsync(u), ground: low1, quality: () => phone ? 'phone' : 'laptop', caps: { laptop: low ? 14 : 18, phone: 8 }, pool: 70, outfits: OUTFITS, hair: HAIR });
  }
  return {
    list, group, load, get crowd() { return crowd; }, get: id => list.find(o => o.id === id), floor,
    // Sends a character to another place, as when Sera waits at the camp.
    move(id, x, z, yaw) { const o = list.find(q => q.id === id); if (o && Math.hypot(o.p.x - x, o.p.z - z) > 1) { spot(o, x, z); o.home = yaw; } },
    talk(id, s = 5) { const o = list.find(q => q.id === id); if (o) o.talk = s; },
    update(dt, p, camera) { if (camera) { camera.updateMatrixWorld(); view.setFromProjectionMatrix(M4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); } const town = Math.hypot(p.x + 650, p.z - 790) < 230; for (const o of list) { const dx = p.x - o.p.x, dz = p.z - o.p.z, d = Math.hypot(dx, dz); ball.center.set(o.p.x, o.p.y + .9, o.p.z); o.root.visible = d < (low ? 40 : 55) && Math.abs(p.y - o.p.y) < 25 && (!camera || d < 4 || view.intersectsSphere(ball)); if (!o.root.visible) continue; o.talk = Math.max(0, o.talk - dt); const want = d < 3.6 || o.talk > 0 ? Math.atan2(dx, dz) : o.home; o.root.rotation.y += wrap(want - o.root.rotation.y) * Math.min(1, dt * 4); const k = o.talk > 0 ? 1 : 0; o.blend += (k - o.blend) * Math.min(1, dt * 6); if (o.act.Talk) { if (k && !o.act.Talk.isRunning()) o.act.Talk.play(); o.act.Talk.setEffectiveWeight(o.blend); o.act.Idle?.setEffectiveWeight(1 - o.blend); } o.mixer.update(d < 30 ? dt : dt * .5); } if (crowd) { crowd.update(p, town ? hour() : 99, dt); } },
    dispose() { stopped = true; crowd?.dispose(); group.removeFromParent(); },
  };
}

// Straw-wrapped posts outside the south gate: something to swing at that does not swing back.
export function createDummies(scene, phy, spots) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: .9 }), straw = new THREE.MeshStandardMaterial({ color: 0xb89a5a, roughness: 1 }), rope = new THREE.MeshStandardMaterial({ color: 0x5d4329, roughness: 1 }), post = new THREE.CylinderGeometry(.085, .1, 2.1, 8).translate(0, 1.05, 0), arm = new THREE.CylinderGeometry(.05, .055, 1.25, 6).rotateZ(Math.PI / 2).translate(0, 1.42, 0), body = new THREE.CylinderGeometry(.24, .2, .82, 12, 3).translate(0, 1.18, 0), head = new THREE.SphereGeometry(.16, 12, 9).translate(0, 1.88, 0), band = new THREE.TorusGeometry(.232, .022, 5, 16).rotateX(Math.PI / 2);
  { const p = body.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .07 * Math.sin(i * 12.9); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } body.computeVertexNormals(); }
  const list = spots.map(([x, z], i) => { const root = new THREE.Group(), y = phy.ground(x, 99, z, phy.hf.at(x, z) + 1)[0]; for (const [g, m] of [[post, wood], [arm, wood], [body, straw], [head, straw]]) { const q = new THREE.Mesh(g, m); q.receiveShadow = true; root.add(q); } for (const h of [.9, 1.2, 1.46]) { const b = new THREE.Mesh(band, rope); b.position.y = h; root.add(b); } root.position.set(x, y, z); root.rotation.y = i * .7; scene.add(root); return { id: 'dummy-' + i, dummy: true, alive: true, root, p: { x, y, z }, radius: .3, K: { height: 2, body: 'wood' }, sway: 0, v: 0, total: 0 }; });
  return { list, strike(o, dmg) { o.v += 3.4; o.total += dmg; return { out: 'hit', dmg: Math.round(dmg), weak: false, k: 1 }; }, update(dt, p) { for (const o of list) { o.root.visible = Math.hypot(p.x - o.p.x, p.z - o.p.z) < 70; o.v += (-o.sway * 90 - o.v * 5) * dt; o.sway += o.v * dt; o.root.rotation.x = o.sway * .12; } }, push(o) { return o; } };
}
