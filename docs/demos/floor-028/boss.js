// 第 028 層守層 Boss「黑岩狼王・朔牙」【本計畫原創】（floors/floor-028/boss.md）：三階段「群與獨」的逆轉——
// Phase 1 頭狼指揮（王座台上嚎叫、四欄輪流放狼、王座踏擊）、Phase 2 圍獵（獵物標記、追獵撲擊、鏈甲橫甩、撕咬、群狼圍獵）、
// Phase 3 孤狼（鏈甲碎裂、裂陣突進、孤狼迴旋、嗅跡追獵）；屋頂灌雨（洗掉嗅跡、轉移標記、濕地失衡窗口）、落單判定、主線分支旗標。
// 單人試玩：你＋5 名攻略隊友（坦克 2、輸出 2、支援 1）組成 6 人小隊。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from 'three';
import { createWolfBody } from './wolf-body.js';
import { dressAlly, recolorAlly } from './ally-gear.js';
import { HALL, PENS, ENTRY, THRONE, hallCollide, buildHall, polar } from './boss-hall.js';
import { loadSmartGlb, getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { USE_TRIPO, wolfModelFactory } from './tripo-models.js';

// 朔牙的 3D 模型：Tripo 產生的網格，在 Blender 用腳本綁上四足骨架（22 根骨頭、自動權重），壓成 1K WebP＋Meshopt 放在 ./models/。
// 不帶動畫片段：wolf-body.js 每幀照程序化狼王的步態與招式姿勢算出骨頭變換（見 wolf-rig.js），所以每一招的時間點與預警都不變。
// ?bossmodel=legacy（或 procedural）改回原本的程序化狼王；模型載入失敗時也自動退回。
const KING_MODEL_URL = './models/boss-sakuga-rigged.glb';
const KING_MODEL_FIT = { scale: 0.225, dz: -0.33 };      // 骨架匯出時放大了 10 倍；縮回後肩高約 0.98，頸部對到 z≈0.42
const KING_MODEL_TIPS = {                                // 模型四個腳掌著地點（Blender 骨架的腳掌末端，已換到狼身座標）
  LH: [-0.27, 0.011, -0.69], LF: [-0.4725, 0.011, 0.4238], RH: [0.3825, 0.011, -0.7575], RF: [0.2925, 0.011, 0.3225]
};
// 步態用的腳位（順序同 wolf-body.js legs：左後、左前、右後、右前）：模型原本站成斜跨步，走起來改成左右對稱
const KING_MODEL_FEET = [[-0.25, -0.72], [-0.3, 0.38], [0.25, -0.72], [0.3, 0.38]];
async function loadKingModel() {
  const gltf = await getSmartGltfLoader().loadAsync(KING_MODEL_URL);
  const root = new THREE.Group();
  root.scale.setScalar(KING_MODEL_FIT.scale);
  root.position.z = KING_MODEL_FIT.dz;
  root.add(gltf.scene);
  let skinned = null;
  gltf.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    skinned = o;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;   // 骨頭會把網格帶出原本的包圍球
  });
  if (!skinned) throw new Error('模型裡沒有蒙皮網格');
  const material = skinned.material;
  material.side = THREE.FrontSide;
  if (!material.emissive) material.emissive = new THREE.Color(0);
  return { root, material, restTips: KING_MODEL_TIPS, feet: KING_MODEL_FEET };
}
const USE_KING_MODEL = USE_TRIPO && !['legacy', 'procedural'].includes(new URLSearchParams(location.search).get('bossmodel'));   // ?models=legacy 也一起改回
import { DESIGN, bleedScent } from './scent-rules.js';

// ---------------- 數值：照 boss.md ----------------
export const BOSS_DESIGN = Object.freeze({
  bars: 3, raidHp: 480000, raidSize: 36,            // §3 寫 6 條血、總 HP 480,000；試玩回饋（SAO 的 Boss 血條不會那麼多）改成 3 條，見 BOSS_CHOSEN.hp
  p2At: 2 / 3, p3At: 1 / 3,                          // 第一階段：第 3 條、第二階段：第 2 條、第三階段：最後 1 條
  penEveryS: 40, waveSize: 4, penWarnS: 2,           // §2：第一階段每 40 秒輪開一欄、4 隻血狼（Lv.42）；開欄前 2 秒鐵鍊聲＋火盆
  loneM: 6, loneS: 3, loneDelayS: 1.0, loneDmg: 2410, // 落單：離最近隊友 > 6 m 持續 3 秒 → 紅色爪痕圈＋低吼 1.0 秒 → 集中撲咬合計 30%
  rainEveryS: 120, rainEveryP3S: 90, rainWarnS: 3, rainS: 20, wetMove: 0.9, // 屋頂灌雨；中央濕地閃避位移 −10%
  howlTransS: 2.0,                                   // 進入最後 1 條血：全場長嚎 2.0 秒
  summon: { tele: 1.0, stagger: 3.0, earlier: 5 },   // 召集嚎叫：仰頭 1.0 秒；下一波提前 5 秒；之後硬直約 3 秒（Switch 窗口）
  stomp: { tele: 0.9, dmg: 2089 },                   // 王座踏擊：前肢抬起 0.9 秒；扇形 26%＋擊退
  wolfBite: { tele: 0.8, dmg: 643 },                 // 血狼撲咬：伏低 0.8 秒；8%
  mark: { tele: 1.0 },                               // 獵物標記：低吼 1.0 秒
  pounce: { tele: 1.0, dmg: 2731, slide: 2.0 },      // 追獵撲擊：伏低 1.0 秒、直線爪痕；34%；撲空後滑行約 2 秒
  sweep: { tele: 1.3, dmg: 1928, r: 3.5 },           // 鏈甲橫甩：設計檔轉身 0.9 秒、退出 5 m；試玩回饋（範圍太大太快、走路躲不掉）→ 前搖 1.3 秒、身體邊緣外 3.5 m；近身 360°、24%＋擊退
  maul: { tele: 0.8, dmg: 2249 },                    // 撕咬：張口 0.8 秒、嘴邊紅光；單體 28%
  hunt: { tele: 1.2, wolves: 4 },                    // 群狼圍獵：長嚎 1.2 秒、兩欄同開（設計檔 6 隻；試玩回饋小狼只穿插，減為 4 隻）
  leap: { tele: 1.0, r: 4.5, dmg: 2249, air: 0.8, window: 1.6 }, // 躍擊（本原型新增）：伏低 1.0 秒、落點紅圈 4.5 m、28%＋擊退；落地硬直 1.6 秒
  fstomp: { tele: 1.2, r: 5.5, half: 40, dmg: 1767 }, // 前爪踏擊（王座踏擊移到場上）：試玩回饋 7 m／±50°／0.8 秒 → 5.5 m／±40°／1.2 秒；22%＋擊退
  p2Window: 2.5,                                     // 灌雨結束：踩進濕地失衡約 2.5 秒
  charge: { tele: 1.2, count: 2, gap: 1.5, w: 4, base: 1767, per: 0.06, cap: 3213 }, // 裂陣突進
  spin: { tele: 1.3, r: 3.5, dmg: 2410 },            // 孤狼迴旋：設計檔甩尾 0.9 秒、半徑 7 m（從中心量，側面等於身體外 5.5 m）；試玩回饋 → 前搖 1.3 秒、身體邊緣外 3.5 m；30%
  scentHunt: { tele: 1.4, dmg: 1300, r: 2.5, lockAt: 0.5 }, // 嗅跡追獵：設計檔嗅地 1.0 秒、32%（2,571）；試玩回饋（沒預警的指定攻擊）→ 一開始就點名＋目標腳下紅圈 2.5 m（判定前 0.5 秒鎖定位置）、前搖 1.4 秒、約 16%（1,300）
  p3Window: 2.5,                                     // 突進撞牆失衡約 2.5 秒
  length: 9, shoulder: 4,                            // §1：體長約 9 m、肩高約 4 m
  expPool: 1620000, colPool: 216000, laExp: 0.15
});
// ---------------- 數值：本原型自選（設計檔沒寫；「數值來源」面板逐條列出） ----------------
export const BOSS_CHOSEN = Object.freeze({
  party: 6,                                  // 你＋5 名隊友
  hp: 60000,                                 // 試玩回饋：3 條血、每條 20,000（依人數比例原為 80,000；曾試 45,000、90,000）
  scale: 4.1,                                // 狼模型放大 4.1 倍 ≈ 肩高 4 m、含尾體長 9 m
  armorMult: 0.6, windowMult: 1.5, p3Mult: 1.0, p3WindowMult: 1.8, // 鏈甲減傷／Switch 窗口暴露部位加傷／第三階段防禦歸零、頸側斬擊加成
  summonEveryS: 30, firstSummonS: 10, p1Wave: 3,          // 第一階段：朔牙在場上跑，每 30 秒召集嚎叫一次、放一欄 3 隻小狼（只穿插，不是主菜）
  leapCd: [9, 8, 7], fstompCd: 5, circleCd: 16, circleSpeed: 10, maxWolves: 5,
  stompFanR: 10, stompHalfDeg: 55, stompCd: 6, knockM: 5,
  walkSpeed: 3.2, p3Speed: 5.6, pounceSpeed: 16, chargeSpeed: 19,
  maulRange: 3.4, huntCd: 32, pounceCd: 9, sweepCd: 8, spinCd: 7, scentHuntCd: 9,
  wolfHp: 900, wolfSpeed: 5.6, wolfBiteRange: 2.1, wolfBiteCd: [1.6, 2.2],
  allyHp: { tank: 11000, dps: 8033, heal: 8033 }, allyDmg: { tank: 170, dps: 280, heal: 60 }, allyAtkCd: 1.0,   // 試玩回饋：隊友要看得出在輸出
  healPct: 0.07, healEveryS: 2.5, allyDownS: 20, allyReturnHp: 0.6, allyMissChance: 0.12, allyReact: [0.25, 0.55],
  outsideWindowAtk: 0.85                      // 隊友在窗口外出手頻率略低（窗口外貪輸出＝自己當獵物）
});
const D = BOSS_DESIGN, C = BOSS_CHOSEN;
const FLAGS = {
  none: { name: '標準（未走主線分支）' },
  closed_hunt: { name: '封原輪獵', wave: 3, note: '第一階段每波 4 → 3 隻；灌雨只有標準 3 秒雙提示' },
  shared_hours: { name: '分時共用', bell: 5, note: '灌雨前額外 5 秒遠方鐘聲（共 8 秒）' },
  released_leader: { name: '放生頭狼', skipPen: 'S', charges: 3, note: '四座狼欄只開三座（南欄空置）；裂陣突進每輪 3 次' }
};
export const BOSS_FLAGS = FLAGS;
// 5 名原創隊友：模型都是第 1 層共用模型（相對路徑載入、不複製），外掛裝備在 ally-gear.js；名字與造型皆為原創
const ALLIES = [
  { name: '貝恩', role: 'tank', model: 'npc_blacksmith.glb', rigRole: 'npc_blacksmith', h: 1.84, tint: 0x9fb0c4, weapon: 'weapon_straight_sword.glb',
    gear: { shield: 'kite', shieldColors: { face: 0x34465c, trim: 0x8c6a34, emblem: 0xd8d2c4 }, pauldrons: 'heavy', cuirass: true } },
  { name: '歐拉', role: 'tank', model: 'npc_blacksmith.glb', rigRole: 'npc_blacksmith', h: 1.8, tint: 0xc4b498, weapon: 'weapon_straight_sword.glb',
    gear: { shield: 'round', shieldColors: { face: 0x6a3a22, trim: 0x8c6a34 }, pauldrons: 'heavy', plate: 0x4a4640, pelt: true, cuirass: true } },
  { name: '達格', role: 'dps', model: 'player_swordsman.glb', rigRole: 'player', h: 1.76, tint: 0xffffff, recolor: { color: 0x9a5442, mix: 0.8, gamma: 0.55 }, weapon: 'weapon_nodachi.glb',
    gear: { hood: 0x6a2a22, pauldrons: 'right' } },
  { name: '莉絲', role: 'dps', model: 'player_swordsman.glb', rigRole: 'player', h: 1.7, tint: 0xffffff, recolor: { color: 0x86aab0, mix: 0.9, gamma: 0.42 }, weapon: 'weapon_straight_sword.glb',
    gear: { scarf: 0xd6c08c, pauldrons: 'light', plate: 0x5a6470 } },
  { name: '妮雅', role: 'heal', model: 'ally_rapier_fencer.glb', rigRole: 'ally', h: 1.66, tint: 0xffffff, recolor: { color: 0x7d8f6a, mix: 0.92, gamma: 1.1 }, weapon: 'weapon_rapier.glb',
    gear: { sash: 0x6b5634, hood: 0x3e5a44 } }
];
const ROLE_ZH = { tank: '坦克', dps: '輸出', heal: '支援', player: '你' };

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rr = (a, b) => a + Math.random() * (b - a);
/** 點到線段距離（2D）。 */
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return [Math.hypot(px - ax - dx * t, pz - az - dz * t), ax + dx * t, az + dz * t];
}

// ---------------- 地面預警（扇形、直線爪痕、圓、膠囊、落單爪痕圈） ----------------
const DECAL_FS = `
uniform float uKind; uniform float uProg; uniform float uTime; uniform float uHalf; uniform float uSeg; uniform vec3 uCol; uniform float uAlpha;
varying vec2 vUv;
float h1(float x) { return fract(sin(x * 91.7) * 4375.85); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float a = 0.0;
  if (uKind < 0.5) {                        // 圓
    float r = length(p); if (r > 1.0) discard;
    a = 0.16 + 0.75 * smoothstep(0.93, 0.985, r) + 0.22 * step(r, uProg) + 0.08 * step(0.5, fract(r * 9.0 - uTime * 1.5));
  } else if (uKind < 1.5) {                 // 扇形：原點在下緣中央
    vec2 q = vec2(p.x, vUv.y);
    float r = length(q), th = atan(q.x, q.y);
    if (r > 1.0 || abs(th) > uHalf) discard;
    float crack = 1.0 - smoothstep(0.0, 0.025, abs(fract(th * 5.0 + sin(r * 17.0) * 0.12) - 0.5));
    a = 0.14 + 0.7 * max(smoothstep(0.94, 0.99, r), smoothstep(uHalf - 0.05, uHalf, abs(th))) + 0.35 * crack * step(r, uProg) + 0.18 * step(r, uProg);
  } else if (uKind < 2.5) {                 // 直線爪痕：v 往前
    float v = vUv.y, claw = 0.0;
    for (int i = 0; i < 4; i++) {
      float x0 = -0.6 + float(i) * 0.4 + 0.05 * sin(v * 9.0 + float(i));
      float w = 0.075 * (1.0 - pow(abs(v * 2.0 - 1.0), 3.0));
      claw = max(claw, 1.0 - smoothstep(w * 0.6, w, abs(p.x - x0)));
    }
    float side = smoothstep(0.9, 0.98, abs(p.x));
    a = 0.12 + 0.55 * claw * (0.45 + 0.55 * step(v, uProg)) + 0.6 * side + 0.15 * step(v, uProg);
  } else if (uKind < 3.5) {                 // 落單：紅色爪痕圈
    float r = length(p); if (r > 1.0) discard;
    float ring = smoothstep(0.72, 0.8, r) * (1.0 - smoothstep(0.92, 1.0, r));
    float th = atan(p.y, p.x) + uTime * 0.8;
    float claw = step(0.55, fract(th * 3.0 / 6.2832 * 4.0)) * smoothstep(0.35, 0.7, r) * (1.0 - smoothstep(0.7, 0.75, r));
    a = ring * 0.9 + claw * 0.6 + 0.12;
  } else {                                  // 膠囊（鏈甲橫甩：身體周圍一圈）
    vec2 q = vec2(p.x, clamp(p.y, -uSeg, uSeg));
    float r = length(p - vec2(0.0, clamp(p.y, -uSeg, uSeg))) / (1.0 - uSeg);
    if (r > 1.0) discard;
    a = 0.16 + 0.75 * smoothstep(0.93, 0.985, r) + 0.22 * step(r, uProg);
  }
  gl_FragColor = vec4(uCol, clamp(a, 0.0, 1.0) * uAlpha);
}`;
function makeDecals(scene, uTime) {
  const pool = [];
  function get() {
    let d = pool.find((o) => !o.live);
    if (!d) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uKind: { value: 0 }, uProg: { value: 0 }, uTime, uHalf: { value: 1 }, uSeg: { value: 0 }, uCol: { value: new THREE.Color() }, uAlpha: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: DECAL_FS, transparent: true, depthWrite: false, toneMapped: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
      mesh.renderOrder = 2; mesh.frustumCulled = false; scene.add(mesh);
      d = { mesh, mat, live: false };
      pool.push(d);
    }
    d.live = true; d.mesh.visible = true;
    return d;
  }
  const geoFor = (d, w, l, anchorBack) => {
    d.mesh.geometry.dispose();
    const g = new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2);
    if (anchorBack) g.translate(0, 0, l / 2);
    g.rotateY(0); d.mesh.geometry = g;
  };
  const color = (k) => k === 'white' ? 0xf4f4f0 : k === 'amber' ? 0xffb040 : 0xff3020;
  return {
    circle(x, y, z, r, col = 'red') { const d = get(); geoFor(d, 2 * r, 2 * r); d.mesh.position.set(x, y + 0.05, z); d.mesh.rotation.y = 0; Object.assign(d.mat.uniforms.uKind, { value: 0 }); d.mat.uniforms.uCol.value.set(color(col)); d.mat.uniforms.uProg.value = 0; d.mat.uniforms.uAlpha.value = 1; return d; },
    fan(x, y, z, heading, r, half) { const d = get(); geoFor(d, 2 * r, r, true); d.mesh.position.set(x, y + 0.05, z); d.mesh.rotation.y = heading; d.mat.uniforms.uKind.value = 1; d.mat.uniforms.uHalf.value = half; d.mat.uniforms.uCol.value.set(color('red')); d.mat.uniforms.uProg.value = 0; d.mat.uniforms.uAlpha.value = 1; return d; },
    line(x, y, z, heading, w, l) { const d = get(); geoFor(d, w, l, true); d.mesh.position.set(x, y + 0.05, z); d.mesh.rotation.y = heading; d.mat.uniforms.uKind.value = 2; d.mat.uniforms.uCol.value.set(color('red')); d.mat.uniforms.uProg.value = 0; d.mat.uniforms.uAlpha.value = 1; return d; },
    lone(x, y, z) { const d = get(); geoFor(d, 3.2, 3.2); d.mesh.position.set(x, y + 0.05, z); d.mesh.rotation.y = 0; d.mat.uniforms.uKind.value = 3; d.mat.uniforms.uCol.value.set(color('red')); d.mat.uniforms.uAlpha.value = 1; return d; },
    capsule(x, y, z, heading, halfLen, r) { const d = get(); const L = 2 * (halfLen + r); geoFor(d, 2 * r, L); d.mesh.position.set(x, y + 0.05, z); d.mesh.rotation.y = heading; d.mat.uniforms.uKind.value = 4; d.mat.uniforms.uSeg.value = halfLen / (halfLen + r); d.mat.uniforms.uCol.value.set(color('red')); d.mat.uniforms.uProg.value = 0; d.mat.uniforms.uAlpha.value = 1; return d; },
    free(d) { if (d) { d.live = false; d.mesh.visible = false; } },
    clear() { pool.forEach((d) => { d.live = false; d.mesh.visible = false; }); }
  };
}
// 獵物標記：頭頂白色爪印（canvas 貼圖的 sprite）
function clawSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.shadowColor = 'rgba(255,255,255,0.9)'; x.shadowBlur = 10; x.strokeStyle = '#ffffff'; x.lineCap = 'round';
  for (let i = 0; i < 3; i++) { x.lineWidth = 9 - Math.abs(i - 1) * 2; x.beginPath(); x.moveTo(30 + i * 26, 18 + Math.abs(i - 1) * 8); x.quadraticCurveTo(46 + i * 22, 64, 34 + i * 26, 110 - Math.abs(i - 1) * 8); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false }));
  s.scale.set(0.8, 0.8, 1); s.renderOrder = 5; s.visible = false;
  return s;
}

/**
 * opts: { fx, heightAt, uTime, camera, player():{x,z,hp,maxHp,scent,name,active}, hurtPlayer(dmg,{kbx,kbz,label}), setPlayerScent(v),
 *         sfx:{howl,growl,chain,thud,clang,wind,bells,snarl,fanfare}, toast(text,kind), onEnd(result) }
 */
export function createBossFight(scene, opts) {
  const { fx, heightAt, uTime, camera, sfx } = opts;
  let built = false, hall = null, decals = null, king = null, preySprite = null, debris = null;
  const wolves = [];
  const allies = [];
  const B = { active: false };      // 戰鬥狀態（start() 重設）
  const el = (id) => document.getElementById(id);

  // ---------------- 建造（第一次進大廳時） ----------------
  async function prepare(onProgress = () => {}) {
    if (built) return;
    onProgress('建造狼王的大廳…');
    await new Promise((r) => setTimeout(r, 30));
    hall = buildHall(scene, { uTime });
    decals = makeDecals(scene, uTime);
    onProgress('雕塑黑岩狼王・朔牙…');
    await new Promise((r) => setTimeout(r, 30));
    let model = null;
    if (USE_KING_MODEL) {
      onProgress('載入朔牙模型…');
      model = await loadKingModel().catch((e) => { console.warn('[f028] 朔牙模型載入失敗，改用程序化狼王', e); return null; });
    }
    const body = createWolfBody({ king: true, seed: 7, model });
    body.group.scale.setScalar(C.scale);
    scene.add(body.group);
    king = { mesh: body, x: THRONE.x, z: THRONE.z, heading: 0, speedNow: 0, gait: 0, lie: 1, sniff: 0, howl: 0, fall: 0, flash: 0,
      biteWind: 0, biteWindMax: 0.8, kbx: 0, kbz: 0, state: 'rest', leader: false, air: 0, pose: { crouch: 0, rear: 0, pitch: 0, roll: 0, neck: 0, head: 0, jaw: 0, lock: 0, tail: 0, tailSwing: 0 } };
    preySprite = clawSprite(); scene.add(preySprite);
    // 欄中血狼（同一套模型，Lv.42）：Tripo 血狼模型（tripo-models.js），載入失敗就用程序化的狼
    let bloodModel = null;
    if (USE_TRIPO) bloodModel = await wolfModelFactory('blood').catch((e) => { console.warn('[f028] 血狼模型載入失敗，改用程序化的狼', e); return null; });
    for (let i = 0; i < 10; i++) {
      const mesh = createWolfBody({ seed: 40 + i, model: bloodModel ? bloodModel() : null });
      mesh.group.visible = false; scene.add(mesh.group);
      wolves.push({ mesh, name: '血狼', level: DESIGN.wolfLevel, leader: false, active: false, dead: true, hp: C.wolfHp, maxHp: C.wolfHp,
        x: 0, z: 0, heading: 0, speedNow: 0, gait: 0, lie: 0, sniff: 0, howl: 0, fall: 0, flash: 0, stagger: 0, biteWind: 0, biteWindMax: D.wolfBite.tele,
        biteCd: 0, kbx: 0, kbz: 0, state: 'hunt', lastHit: -99, target: null, exitTo: null, home: null, forced: 0 });
    }
    // 鏈甲碎片（第三階段轉場時四散、落地留著）
    {
      const g = new THREE.BoxGeometry(0.55, 0.09, 0.4);
      const m = new THREE.MeshStandardMaterial({ color: 0x2e3135, roughness: 0.45, metalness: 0.85 });
      const mesh = new THREE.InstancedMesh(g, m, 46); mesh.castShadow = true; mesh.count = 0; mesh.frustumCulled = false; scene.add(mesh);
      debris = { mesh, parts: [] };
    }
    onProgress('召集攻略隊…');
    for (const a of ALLIES) {
      const res = await loadSmartGlb(a.model, { targetHeight: a.h, role: a.rigRole });
      const ally = { ...a, rig: res, group: new THREE.Group(), x: 0, z: 0, heading: 0, speed: 0, walkPhase: Math.random() * 6, hp: 0, maxHp: C.allyHp[a.role],
        scent: 0, lostAcc: 0, combatT: 99, atk: null, atkCd: 0, down: false, downT: 0, evade: null, slot: null, healT: 0, tag: null, isAlly: true, kbx: 0, kbz: 0 };
      if (res) {
        res.group.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; const mats = Array.isArray(n.material) ? n.material : [n.material]; mats.forEach((m) => { if (m && m.color) m.color.multiply(Array.isArray(a.tint) ? new THREE.Color().setRGB(...a.tint) : new THREE.Color(a.tint)); }); } });
        if (a.recolor) recolorAlly(res, a.recolor);
        dressAlly(res, a.h, a.gear);
        ally.group.add(res.group);
        const w = await loadSmartGlb(a.weapon, { targetHeight: a.weapon.includes('nodachi') ? 1.5 : a.weapon.includes('rapier') ? 1.1 : 1.18, role: 'weapon_sword' });
        if (w && res.rightHandBone) {
          const hand = new THREE.Group(); hand.position.set(0.01, -0.02, 0.02); hand.rotation.set(Math.PI * 0.44, 0, 0.1);
          res.rightHandBone.add(hand); w.group.position.set(0, -0.14, 0); hand.add(w.group);
        }
      }
      ally.group.visible = false; scene.add(ally.group);
      const tag = document.createElement('div'); tag.className = 'atag ' + a.role; tag.innerHTML = `<span>${a.name}<i>${ROLE_ZH[a.role]}</i></span><div><b></b></div>`;
      tag.style.display = 'none'; el('fxLayer').appendChild(tag); ally.tag = { el: tag, fill: tag.querySelector('b') };
      allies.push(ally);
    }
    built = true;
    setVisible(false);
  }
  function setVisible(on) {
    if (!built) return;
    hall.root.visible = on; king.mesh.group.visible = on; preySprite.visible = false; debris.mesh.visible = on;
    for (const a of allies) { a.group.visible = on && !a.down; a.tag.el.style.display = 'none'; }
    if (!on) { wolves.forEach((w) => { w.mesh.group.visible = false; }); decals.clear(); }
  }

  // ---------------- 開打 ----------------
  function start(flagKey = 'none') {
    victory.hide();
    const flag = FLAGS[flagKey] || FLAGS.none;
    Object.assign(B, {
      active: true, flagKey, flag, t: 0, phase: 0, hp: C.hp, maxHp: C.hp, act: null, window: 0, windowKind: '', invuln: true,
      penOrder: PENS.filter((p) => p.id !== flag.skipPen).map((p) => p.id), penIdx: 0, penT: C.firstWaveS, penOpen: {}, penWarn: null,
      summonT: C.firstSummonS, stompCd: 3, rainT: D.rainEveryS, rainPhase: 'clear', rainLeft: 0, rainAmt: 0, darken: 0, chainShake: 0, bellDone: false,
      prey: null, preyPending: false, lone: 0, loneDecal: null, loneFire: 0, cds: { pounce: 4, sweep: 2, maul: 1, hunt: 18, spin: 2, scentHunt: 5, leap: 6, fstomp: 3, circle: 12 },
      actGap: 1.5, chargeRound: 0, dmgBy: {}, lastHitter: null, door: 0, entry: 0, endT: 0, result: null, armor: true, kills: 0,
      intro: { howls: 0 }, calls: [], tankIdx: 0, nextActT: 0, p2T: 0, p3T: 0
    });
    Object.assign(king, { x: THRONE.x, z: THRONE.z, heading: 0, lie: 1, howl: 0, fall: 0, sniff: 0, air: 0, speedNow: 0, flash: 0, biteWind: 0, kbx: 0, kbz: 0, state: 'rest' });
    resetPose();
    king.mesh.armor && (king.mesh.armor.visible = true);
    debris.parts.length = 0; debris.mesh.count = 0;
    for (const w of wolves) { w.active = false; w.dead = true; w.mesh.group.visible = false; }
    allies.forEach((a, i) => {
      const [x, z] = polar(ENTRY.a + (i - 2) * 0.07, HALL.r - 5.5 - (i % 2) * 1.6);
      Object.assign(a, { x, z, heading: Math.atan2(HALL.x - x, HALL.z - z), hp: a.maxHp, scent: 0, lostAcc: 0, combatT: 99, atk: null, atkCd: 1, down: false, downT: 0, evade: null, speed: 0, kbx: 0, kbz: 0 });
    });
    setVisible(true);
    decals.clear();
    for (const g of hall.gates) g.lift = g.entry ? 1 : 0;
    call('攻略隊進入狼王的大廳', 'info', 3);
  }
  function resetPose() { Object.assign(king.pose, { crouch: 0, rear: 0, pitch: 0, roll: 0, neck: 0, head: 0, jaw: 0, lock: 0, tail: 0, tailSwing: 0 }); }
  function exit() { B.active = false; setVisible(false); hideHud(); }

  // ---------------- 情報員喊話（畫面中央的大字）與 HUD ----------------
  function call(text, kind = 'warn', dur = 2.4) {
    const c = el('bossCall'); c.textContent = text; c.className = 'show ' + kind; B.callT = dur;
  }
  function hideHud() { el('bossHud').hidden = true; el('raid').hidden = true; el('bossCall').className = ''; for (const a of allies) a.tag.el.style.display = 'none'; plate.el.style.display = 'none'; victory.hide(); }

  // ---------------- 朔牙頭上的名牌：名字＋三條血（面向鏡頭、跟著頭部骨頭） ----------------
  const plate = (() => {
    const e = document.createElement('div'); e.className = 'bplate'; e.style.display = 'none';
    e.innerHTML = '<div class="nm"><b>黑岩狼王・朔牙</b><i>Sakuga, the Blackrock Wolf King</i></div><div class="bars">'
      + Array.from({ length: BOSS_DESIGN.bars }, () => '<div class="seg"><s></s><b></b></div>').join('') + '</div>';
    el('fxLayer').appendChild(e);
    // 每條血兩層：b＝目前血量、s＝剛扣掉的部分（淡紅，延遲追上）
    return { el: e, segs: [...e.querySelectorAll('.seg')].map((s) => ({ fill: s.querySelector('b'), lag: s.querySelector('s'), lagV: 1 })) };
  })();
  const plateP = new THREE.Vector3();
  function updatePlate(dt) {
    const e = plate.el;
    if (!B.active || B.phase >= 4 || B.phase < 1 && king.lie > 0.5 || !king.mesh.group.visible) { e.style.display = 'none'; return; }
    king.mesh.headWorld(plateP); plateP.y += 2.2;
    const dist = camera.position.distanceTo(plateP);
    plateP.project(camera);
    if (plateP.z > 1 || plateP.z < -1 || Math.abs(plateP.x) > 1.2 || Math.abs(plateP.y) > 1.2) { e.style.display = 'none'; return; }
    e.style.display = '';
    const sc = THREE.MathUtils.clamp(14 / dist, 0.55, 1.15);
    // 名牌底邊不高過畫面上方的 Boss 血條（狼王很近、鏡頭很低時頭會出畫面上緣）
    const hudBottom = el('bossHud').getBoundingClientRect().bottom + 70 * sc;
    const sy = Math.max(hudBottom, (-plateP.y * 0.5 + 0.5) * innerHeight);
    e.style.transform = `translate(${(plateP.x * 0.5 + 0.5) * innerWidth}px,${sy}px) translate(-50%,-100%) scale(${sc.toFixed(3)})`;
    // 第 1 條＝最上面＝最先扣（第一階段），扣完換下一條
    const per = B.maxHp / BOSS_DESIGN.bars;
    plate.segs.forEach((g, i) => {
      const v = THREE.MathUtils.clamp((B.hp - (BOSS_DESIGN.bars - 1 - i) * per) / per, 0, 1);
      g.lagV = v > g.lagV ? v : Math.max(v, g.lagV - dt * 0.35);
      g.fill.style.width = (v * 100).toFixed(1) + '%'; g.lag.style.width = (g.lagV * 100).toFixed(1) + '%';
      g.fill.className = v < 0.25 ? 'low' : v < 0.5 ? 'mid' : '';
    });
    e.classList.toggle('hit', king.flash > 0.3);
  }

  // ---------------- 討伐成功的大字：Congratulations!! ----------------
  const victory = (() => {
    const e = document.createElement('div'); e.id = 'victory';
    e.innerHTML = '<div class="vt">Congratulations!!</div><div class="vl"></div><div class="vs">黑岩狼王・朔牙　討伐成功</div><div class="vp"></div>';
    document.body.appendChild(e);
    let timer = 0;
    return {
      show() {
        const sp = e.querySelector('.vp'); sp.innerHTML = '';
        for (let i = 0; i < 46; i++) {           // 金色光點：從字的周圍往上飄
          const p = document.createElement('i');
          p.style.left = (6 + Math.random() * 88).toFixed(1) + '%'; p.style.top = (20 + Math.random() * 60).toFixed(1) + '%';
          p.style.animationDelay = (Math.random() * 1.6).toFixed(2) + 's'; p.style.animationDuration = (1.6 + Math.random() * 1.8).toFixed(2) + 's';
          const s = 3 + Math.random() * 5; p.style.width = p.style.height = s.toFixed(1) + 'px';
          sp.appendChild(p);
        }
        e.className = 'show'; clearTimeout(timer);
        timer = setTimeout(() => { e.className = 'out'; timer = setTimeout(() => { e.className = ''; }, 900); }, 5200);
      },
      hide() { clearTimeout(timer); e.className = ''; }
    };
  })();

  // ---------------- 小隊成員（玩家代理＋隊友） ----------------
  const P = { isPlayer: true, name: '你', role: 'player', x: 0, z: 0, hp: 1, maxHp: 1, scent: 0, down: false };
  const members = () => [...(P.down ? [] : [P]), ...allies.filter((a) => !a.down)];
  const allMembers = () => [P, ...allies];
  function syncPlayer() {
    const p = opts.player();
    Object.assign(P, { x: p.x, z: p.z, hp: p.hp, maxHp: p.maxHp, scent: p.scent, down: !p.active || p.hp <= 0, name: p.name || '你' });
  }
  /** 對成員造成傷害（含擊退）。 */
  function hit(m, dmg, label, kbFrom = null, kbM = 0) {
    if (m.down) return;
    let kbx = 0, kbz = 0;
    if (kbFrom && kbM > 0) { const dx = m.x - kbFrom.x, dz = m.z - kbFrom.z, d = Math.hypot(dx, dz) || 1; kbx = dx / d * kbM * 3; kbz = dz / d * kbM * 3; }
    if (m.isPlayer) { opts.hurtPlayer(dmg, { kbx, kbz, label }); return; }
    m.hp = Math.max(0, m.hp - dmg); m.combatT = 0; m.kbx += kbx; m.kbz += kbz;
    const r = bleedScent(m.lostAcc, dmg / m.maxHp); m.lostAcc = r.acc; m.scent = Math.min(100, m.scent + r.scentGain);
    fx.number(m.x, heightAt(m.x, m.z) + 2.0, m.z, String(dmg), 'ally');
    if (m.hp <= 0) {
      m.down = true; m.downT = C.allyDownS; m.atk = null; m.evade = null;
      fx.burst(m.x, heightAt(m.x, m.z) + 1, m.z, 30, { color: '#9fe6ff', speed: 2, life: 0.9, size: 0.9, up: 2 });
      m.group.visible = false;
      call(`${m.name}（${ROLE_ZH[m.role]}）倒下——撤到入口，${C.allyDownS} 秒後回來`, 'danger', 2.6);
      if (B.prey === m) B.prey = null;
    }
  }

  // ---------------- 狼王：身體形狀與受擊 ----------------
  const fwd = () => [Math.sin(king.heading), Math.cos(king.heading)];
  /** 身體中心線（尾根→頭）與半徑。 */
  function capsule() {
    const [fx_, fz] = fwd(), s = C.scale;
    return { ax: king.x - fx_ * 0.55 * s, az: king.z - fz * 0.55 * s, bx: king.x + fx_ * 1.05 * s, bz: king.z + fz * 1.05 * s, r: 0.36 * s };
  }
  const headPt = () => { const [a, b] = fwd(); return { x: king.x + a * 1.12 * C.scale, z: king.z + b * 1.12 * C.scale }; };
  function capDist(x, z) { const c = capsule(); const [d, px, pz] = segDist(x, z, c.ax, c.az, c.bx, c.bz); return { d: d - c.r, px, pz }; }
  const kingTarget = { isBoss: true, name: '黑岩狼王・朔牙', get x() { return king.x; }, get z() { return king.z; } };
  function bossMult() {
    if (B.invuln || B.phase === 0) return 0;
    if (B.phase === 3) return B.window > 0 ? C.p3WindowMult : C.p3Mult;
    return B.window > 0 ? C.windowMult : C.armorMult;
  }
  function damageBoss(amount, who, at) {
    const mult = bossMult();
    if (mult <= 0 || B.phase >= 4 || B.result) return 0;      // 已結算（撤退或勝利）後不再扣血
    const dealt = Math.round(amount * mult);
    B.hp = Math.max(0, B.hp - dealt);
    B.dmgBy[who] = (B.dmgBy[who] || 0) + dealt;
    B.lastHitter = who;
    king.flash = who === 'player' ? 0.8 : Math.max(king.flash, 0.22);   // 隊友的連續命中只給淡淡的閃光
    return dealt;
  }

  // ---------------- 給 main.js：軟鎖定目標、扇形判定、傷害 ----------------
  function targets() {
    if (!B.active) return [];
    const out = wolves.filter((w) => w.active && !w.dead);
    const c = capDist(P.x, P.z);
    out.push({ x: c.px, z: c.pz, boss: true });
    return out;
  }
  function inArc(px, pz, heading, range, arcDeg) {
    const out = [];
    if (!B.active) return out;
    const fx_ = Math.sin(heading), fz = Math.cos(heading), half = arcDeg * Math.PI / 360;
    const inA = (dx, dz, d) => d < 0.9 || Math.acos(clamp((dx * fx_ + dz * fz) / d, -1, 1)) <= half;
    for (const w of wolves) {
      if (!w.active || w.dead) continue;
      const dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz);
      if (d <= range + 0.3 && inA(dx, dz, d)) out.push(w);
    }
    const c = capDist(px, pz);
    if (c.d <= range + 0.2) { const dx = c.px - px, dz = c.pz - pz; if (inA(dx, dz, Math.hypot(dx, dz) || 0.01)) out.push(kingTarget); }
    return out;
  }
  /** main.js 打中東西時呼叫。回傳 'kill' | 'hit' | null；實際傷害寫進 t.lastDealt。 */
  function damage(t, amount, fromX, fromZ, { push = 0, knockdown = false, now = 0, who = 'player', windowExt = 0 } = {}) {
    if (t === kingTarget) {
      const dealt = damageBoss(amount, who);
      // 逆鬃「勾住不放」：持逆鬃者在 Switch 窗口內命中，窗口延長一次（floors/floor-028/items/item-f028-counter-mane.md）
      if (windowExt > 0 && dealt > 0 && B.window > 0 && !B.winExt) { B.window += windowExt; B.winExt = true; }
      t.lastDealt = dealt; t.window = B.window > 0;
      const c = capDist(fromX, fromZ); t.hx = c.px; t.hz = c.pz;
      return dealt > 0 ? 'hit' : 'immune';
    }
    if (!t.active || t.dead) return null;
    t.hp = Math.max(0, t.hp - amount); t.flash = 1; t.lastHit = now; t.lastDealt = amount;
    const dx = t.x - fromX, dz = t.z - fromZ, d = Math.hypot(dx, dz) || 1;
    t.kbx += dx / d * push * 3; t.kbz += dz / d * push * 3; t.biteWind = 0;
    if (knockdown) t.stagger = 2.0;
    if (t.hp <= 0) { t.dead = true; t.active = false; t.mesh.group.visible = false; B.kills++; return 'kill'; }
    return 'hit';
  }

  // ---------------- 欄中血狼 ----------------
  function spawnWolves(penId, n, target = null) {
    const pen = PENS.find((p) => p.id === penId);
    let k = 0;
    for (const w of wolves) {
      if (k >= n) break;
      if (w.active) continue;
      const a = pen.a + (k - (n - 1) / 2) * 0.05;
      const [x, z] = polar(a, HALL.r + 2.6 + (k % 2) * 1.2);
      Object.assign(w, { active: true, dead: false, hp: C.wolfHp, x, z, heading: pen.a + Math.PI, speedNow: 0, lie: 0, fall: 0, stagger: 0, biteWind: 0, biteCd: rr(0.6, 1.4),
        kbx: 0, kbz: 0, flash: 0, exitTo: pen.out, home: pen, target, forced: 0, lastHit: -99, retreat: false, howl: 0, tankBy: null, wait: 1.1 + k * 0.12 });
      w.mesh.group.visible = true;
      k++;
    }
  }
  function openPen(penId, holdS = 5) {
    B.penOpen[penId] = { open: true, t: holdS, flare: 1, winch: 1 };
  }
  function updateWolves(dt, t) {
    const ms = members();
    let biters = 0;
    for (const w of wolves) if (w.active && w.biteWind > 0) biters++;
    for (const w of wolves) {
      if (!w.active) continue;
      w.biteCd = Math.max(0, w.biteCd - dt);
      w.fall += ((w.stagger > 0 ? 1 : 0) - w.fall) * Math.min(1, dt * (w.stagger > 0 ? 10 : 4));
      let tx = w.x, tz = w.z, want = 0, face = null;
      if (w.wait > 0) { w.wait -= dt; w.lie = 0; }
      else if (w.stagger > 0) w.stagger -= dt;
      else if (w.retreat) {                                    // 第三階段：全部退回欄內
        const [ix, iz] = w.home.door; tx = ix; tz = iz; want = 7.5;
        if (Math.hypot(ix - w.x, iz - w.z) < 1.6) { w.active = false; w.dead = true; w.mesh.group.visible = false; continue; }
      } else if (w.exitTo) {                                    // 先出欄
        [tx, tz] = w.exitTo; want = 6;
        if (Math.hypot(tx - w.x, tz - w.z) < 1.5) w.exitTo = null;
      } else {
        if (!w.target || w.target.down || (!w.forced && Math.random() < dt * 0.15)) {
          let best = null, bd = 1e9;
          for (const m of ms) { const d = dist(m, w) + (m.role === 'tank' ? -3 : 0); if (d < bd) { bd = d; best = m; } }
          w.target = best;
        }
        const m = w.target;
        if (m) {
          const d = dist(m, w);
          const ra = w.ringA ?? (w.ringA = Math.random() * 6.28);
          tx = m.x + Math.cos(ra + t * 0.15) * 1.6; tz = m.z + Math.sin(ra + t * 0.15) * 1.6;
          want = w.forced > 0 ? 9 : d < 2.6 ? 1.6 : C.wolfSpeed;
          face = m;
          if (d < C.wolfBiteRange && w.biteCd <= 0 && w.biteWind <= 0 && (biters < 3 || w.forced > 0)) { w.biteWind = w.forced > 0 ? 0.45 : D.wolfBite.tele; w.biteWindMax = w.biteWind; biters++; }
        }
      }
      if (w.biteWind > 0) {
        w.biteWind -= dt; want = 0;
        if (w.biteWind <= 0) {
          w.biteWind = 0; w.biteCd = rr(...C.wolfBiteCd);
          const m = w.target;
          if (m && !m.down && dist(m, w) < C.wolfBiteRange + 0.5) {
            hit(m, w.forced > 0 ? w.forcedDmg : D.wolfBite.dmg, '血狼撲咬');
            if (w.forced > 0) { w.forced = 0; }
          }
        }
      }
      const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
      if (w.stagger <= 0) {
        const tgt = face && (w.biteWind > 0 || dist(face, w) < 2.8) ? Math.atan2(face.x - w.x, face.z - w.z) : d > 0.3 ? Math.atan2(dx, dz) : w.heading;
        w.heading += ang(tgt - w.heading) * Math.min(1, dt * 7);
      }
      if (w.stagger <= 0 && d > 0.3 && want > 0) {
        w.speedNow += (Math.min(want, d * 2) - w.speedNow) * Math.min(1, dt * 3);
        const mv = Math.atan2(dx, dz); w.x += Math.sin(mv) * w.speedNow * dt; w.z += Math.cos(mv) * w.speedNow * dt;
      } else w.speedNow *= 1 - Math.min(1, dt * 4);
      w.x += w.kbx * dt; w.z += w.kbz * dt; const fr = Math.max(0, 1 - dt * 6); w.kbx *= fr; w.kbz *= fr;
      if (!w.exitTo && !w.retreat) [w.x, w.z] = hallCollide(w.x, w.z, 0.6);
      w.state = 'hunt';
      w.mesh.eyeMat.emissiveIntensity = 3.2;
    }
    // 互相推開＋不穿過狼王
    const act = wolves.filter((w) => w.active);
    for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
      const a = act[i], b = act[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 1.3) { const k = (1.3 - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
    }
    for (const w of act) pushOutOfKing(w, 0.6);
    const pctx = { dt, heightAt, camera };
    for (const w of act) {
      w.mesh.group.position.set(w.x, heightAt(w.x, w.z), w.z);
      w.mesh.group.rotation.set(0, w.heading, 0);
      w.mesh.update(w, dt, t, pctx);
      if (w.flash > 0) w.flash = Math.max(0, w.flash - dt * 4);
      if (w.howl > 0) w.howl = Math.max(0, w.howl - dt);
    }
  }
  function pushOutOfKing(o, r) {
    if (king.air > 0.2) return;
    const c = capsule(), [d, px, pz] = segDist(o.x, o.z, c.ax, c.az, c.bx, c.bz), min = c.r + r;
    if (d < min && d > 1e-4) { o.x = px + (o.x - px) / d * min; o.z = pz + (o.z - pz) / d * min; }
  }

  // ---------------- 隊友 AI ----------------
  function allyGoal(a, ms) {
    const head = headPt(), c = capsule(), [hx, hz] = fwd();
    const tanks = allies.filter((x) => x.role === 'tank' && !x.down);
    const mainTank = tanks[B.tankIdx % Math.max(1, tanks.length)];
    const side = a.name.charCodeAt(0) % 2 ? 1 : -1;
    // 第三階段：散開成一圈，每人相隔 4 m 以上
    if (B.phase === 3) {
      // 圍在朔牙 8.5 m 外（迴旋 7 m 之外）；撞牆失衡或牠沒在出招時，輸出與坦克上前打一兩下
      const i = allies.indexOf(a), base = Math.atan2(HALL.x - king.x, HALL.z - king.z);
      const aa = base + (i - 2) * 0.75 + (B.spreadSeed || 0);
      const poke = a.role !== 'heal' && (B.window > 0 || (!B.act && (B.nextCharge || 0) > 1.2));
      if (!poke) {
        let x = king.x + Math.sin(aa) * 8.5, z = king.z + Math.cos(aa) * 8.5;
        const rx = x - HALL.x, rz = z - HALL.z, r = Math.hypot(rx, rz), lim = HALL.r - 2;
        if (r > lim) { x = HALL.x + rx / r * lim; z = HALL.z + rz / r * lim; }
        return { x, z, engage: false };
      }
      { const sx = -hz * side, sz = hx * side; return { x: king.x + sx * 3.2 + hx * (a.role === 'tank' ? 2.5 : -0.5), z: king.z + sz * 3.2 + hz * (a.role === 'tank' ? 2.5 : -0.5), engage: true }; }
    }
    // 群狼圍獵：全隊向獵物靠攏組成圓陣
    if (B.huntRally > 0 && B.prey) {
      const i = allies.indexOf(a);
      return { x: B.prey.x + Math.cos(i * 1.25) * 2.2, z: B.prey.z + Math.sin(i * 1.25) * 2.2, engage: false, wolves: true };
    }
    // 第一階段：副坦克去接放出來的小狼，其餘跟第二階段一樣圍著朔牙打（牠在場上跑，不再站台）
    if (B.phase <= 1 && a.role === 'tank' && a !== mainTank) {
      const w = wolves.find((o) => o.active && !o.exitTo && (!o.tankBy || o.tankBy === a));
      if (w) { w.tankBy = a; return { x: w.x - Math.sin(w.heading) * 1.4, z: w.z - Math.cos(w.heading) * 1.4, engage: false, wolves: true }; }
    }
    // 第二階段：主坦克在嘴前接撕咬、副坦克在旁輪替；輸出在兩側；支援在後方
    if (a.role === 'tank') {
      if (a === mainTank) return { x: head.x + hx * 1.6, z: head.z + hz * 1.6, engage: true, front: true };
      return { x: head.x + hx * 2.5 - hz * 3.2, z: head.z + hz * 2.5 + hx * 3.2, engage: false, wolves: true };
    }
    if (a.role === 'dps') {
      const mid = { x: (c.ax + c.bx) / 2, z: (c.az + c.bz) / 2 };
      const off = c.r + (B.window > 0 ? 1.4 : 2.2);
      return { x: mid.x - hz * side * off, z: mid.z + hx * side * off, engage: true };
    }
    return { x: head.x + hx * 9 + hz * 3, z: head.z + hz * 9 - hx * 3, engage: false };
  }
  function updateAllies(dt, t) {
    const ms = members();
    for (const a of allies) {
      if (a.down) {
        a.downT -= dt;
        if (a.downT <= 0 && B.phase < 4) {
          a.down = false; a.hp = Math.round(a.maxHp * C.allyReturnHp); a.scent = 0; a.lostAcc = 0;
          [a.x, a.z] = ENTRY.inside; a.group.visible = true;
          call(`${a.name} 回到戰線`, 'info', 1.6);
        }
        continue;
      }
      a.combatT += dt;
      a.atkCd = Math.max(0, a.atkCd - dt);
      // 嗅跡：戰鬥中 +3/s、灌雨中歸零（失血 +10 在 hit()）
      if (B.rainPhase === 'rain') a.scent = 0;
      else if (a.combatT < 5) a.scent = Math.min(100, a.scent + DESIGN.combatPerS * dt * (a.role === 'heal' ? 0.5 : 1));
      else a.scent = Math.max(0, a.scent - dt);
      // 目標位置：閃避中優先
      let goal;
      if (a.evade) {
        a.evade.delay -= dt;
        if (a.evade.delay <= 0) goal = { x: a.evade.x, z: a.evade.z, engage: false, run: true };
        a.evade.t -= dt; if (a.evade.t <= 0) a.evade = null;
      }
      if (!goal) goal = allyGoal(a, ms);
      // 移動
      const dx = goal.x - a.x, dz = goal.z - a.z, d = Math.hypot(dx, dz);
      const wet = B.rainPhase === 'rain' && Math.hypot(a.x - HALL.x, a.z - HALL.z) < HALL.wetR ? D.wetMove : 1;
      const want = d > 0.35 ? Math.min(goal.run ? 6.4 : d > 4 ? 5.6 : 3.2, d * 3) * wet * (a.atk ? 0.3 : 1) : 0;
      a.speed += (want - a.speed) * Math.min(1, dt * 6);
      if (d > 0.35) { a.x += dx / d * a.speed * dt; a.z += dz / d * a.speed * dt; }
      a.x += a.kbx * dt; a.z += a.kbz * dt; const fr = Math.max(0, 1 - dt * 6); a.kbx *= fr; a.kbz *= fr;
      pushOutOfKing(a, 0.5);
      [a.x, a.z] = hallCollide(a.x, a.z, 0.45);
      // 攻擊：最近的血狼（2.4 m 內）或狼王（身體 2.2 m 內、要 engage）
      let tgt = null, face = null;
      if (C.allyDmg[a.role] > 0) {
        let bd = 2.4;
        for (const w of wolves) { if (!w.active || w.dead || w.exitTo) continue; const dd = dist(w, a); if (dd < bd) { bd = dd; tgt = w; } }
        if (!tgt && goal.engage && B.phase >= 1 && B.phase <= 3 && !B.invuln) { const c = capDist(a.x, a.z); if (c.d < 2.3) { tgt = kingTarget; face = { x: c.px, z: c.pz }; } }
      }
      if (tgt && !face) face = tgt;
      const rate = tgt === kingTarget && B.window <= 0 && B.phase !== 3 ? C.outsideWindowAtk : 1;
      if (tgt && a.atkCd <= 0 && !a.atk && Math.random() < rate + 0.02) { a.atk = { t: 0, tgt, done: false }; a.atkCd = C.allyAtkCd * rr(0.85, 1.15); }
      if (a.atk) {
        a.atk.t += dt;
        if (!a.atk.done && a.atk.t > 0.19) {
          a.atk.done = true;
          const g = a.atk.tgt;
          const dmg = Math.round(C.allyDmg[a.role] * rr(0.85, 1.2));
          if (g === kingTarget) { const dealt = damageBoss(dmg, a.name); if (dealt > 0) { const c = capDist(a.x, a.z); fx.burst(c.px, heightAt(c.px, c.pz) + 1.6, c.pz, 5, { color: '#cfe9ff', speed: 2, life: 0.35, size: 0.5, up: 1 }); } a.combatT = 0; }
          else if (g.active && !g.dead) { const res = damage(g, dmg, a.x, a.z, { push: 2, who: a.name }); a.combatT = 0; if (res === 'kill') fx.shatter(g.x, heightAt(g.x, g.z), g.z, false); }
          fx.slash({ x: a.x, y: heightAt(a.x, a.z) + 1.1, z: a.z, heading: a.heading, roll: 20 - Math.random() * 40, arcDeg: 100, range: 2.3, dur: 0.32, tint: a.role === 'tank' ? '#a8c8ff' : '#ffd6a8' });
        }
        if (a.atk.t > 0.42) a.atk = null;
      }
      // 支援：每 2.5 秒補 HP 比例最低的人
      if (a.role === 'heal') {
        a.healT -= dt;
        if (a.healT <= 0) {
          a.healT = C.healEveryS;
          let low = null, lr = 0.92;
          for (const m of ms) { const r = m.hp / m.maxHp; if (r < lr && dist(m, a) < 18) { lr = r; low = m; } }
          if (low) {
            const amt = Math.round(low.maxHp * C.healPct);
            if (low.isPlayer) opts.healPlayer(amt); else { low.hp = Math.min(low.maxHp, low.hp + amt); fx.number(low.x, heightAt(low.x, low.z) + 2.1, low.z, '+' + amt, 'heal'); }
            fx.burst(low.x, heightAt(low.x, low.z) + 1.0, low.z, 8, { color: '#9dffb0', speed: 1, life: 0.7, size: 0.6, up: 2.2 });
          }
        }
      }
      // 面向
      const ft = face ? Math.atan2(face.x - a.x, face.z - a.z) : d > 0.4 ? Math.atan2(dx, dz) : Math.atan2(king.x - a.x, king.z - a.z);
      a.heading += ang(ft - a.heading) * Math.min(1, dt * 9);
      // 擺姿勢
      a.walkPhase += dt * a.speed * 2.05;
      a.group.position.set(a.x, heightAt(a.x, a.z), a.z);
      a.group.rotation.y = a.heading;
      if (a.rig?.updatePose) a.rig.updatePose({ speed: Math.min(1, a.speed / 6.4), walkPhase: a.walkPhase, time: t + allies.indexOf(a), combatReady: true, turnBank: 0,
        attackType: a.atk ? 'attack' : 'none', attackProg: a.atk ? Math.min(1, a.atk.t / 0.42) : 0 });
    }
    // 互相推開（含玩家）
    const all = members();
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j]; if (a.isPlayer && b.isPlayer) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.85) { const k = (0.85 - d) / d * 0.5; if (!a.isPlayer) { a.x -= dx * k; a.z -= dz * k; } if (!b.isPlayer) { b.x += dx * k; b.z += dz * k; } }
    }
  }
  /** 隊友看到預警後閃避（有反應時間，少數人會失誤）。zone(x,z) → 回傳要逃去的位置或 null。 */
  function alliesEvade(zone, miss = C.allyMissChance) {
    for (const a of allies) {
      if (a.down) continue;
      const out = zone(a.x, a.z, a);
      if (!out) continue;
      if (Math.random() < miss) continue;
      a.evade = { x: out[0], z: out[1], delay: rr(...C.allyReact), t: 2.2 };
      a.atk = null;
    }
  }

  // ---------------- 狼王的招式 ----------------
  function startAct(name, tele, data = {}) {
    B.act = { name, t: 0, tele, phase: 'tele', ...data };
  }
  function prey() {
    if (B.prey && !B.prey.down) return B.prey;
    return null;
  }
  function highestScent() {
    let best = null, bs = -1;
    for (const m of members()) { const s = m.scent + (m.isPlayer ? 0.01 : 0); if (s > bs) { bs = s; best = m; } }
    return best;
  }
  function densest() {
    let best = null, bn = -1;
    for (const m of members()) {
      let n = 0; for (const o of members()) if (o !== m && dist(o, m) < 4) n++;
      if (n > bn || (n === bn && m.isPlayer)) { bn = n; best = m; }
    }
    return best;
  }
  function wallPoint(x, z, hx, hz, stopR) {
    // 從 (x,z) 沿 (hx,hz) 到半徑 stopR 的圓
    const ox = x - HALL.x, oz = z - HALL.z, b = ox * hx + oz * hz, c = ox * ox + oz * oz - stopR * stopR;
    const t = -b + Math.sqrt(Math.max(0, b * b - c));
    return t;
  }
  const faceTo = (tx, tz, dt, k = 4) => { king.heading += ang(Math.atan2(tx - king.x, tz - king.z) - king.heading) * Math.min(1, dt * k); };

  function updateKing(dt, t) {
    const pose = king.pose;
    // 姿勢參數每幀往 0 收（招式再設回去）
    for (const k of ['crouch', 'rear', 'pitch', 'roll', 'neck', 'head', 'jaw', 'tail', 'tailSwing']) pose[k] *= 1 - Math.min(1, dt * 5);
    pose.lock = 0;
    king.sniff *= 1 - Math.min(1, dt * 3);
    if (king.howl > 0) king.howl = Math.max(0, king.howl - dt);
    let move = null;                      // { x, z, speed }
    if (B.window <= 0) B.winExt = false;
    if (B.window > 0) { B.window -= dt; king.fall = Math.max(king.fall, 0.22); }
    else king.fall += (0 - king.fall) * Math.min(1, dt * 3);
    const A = B.act;
    const target = prey() || members().find((m) => m.role === 'tank') || P;

    if (B.phase === 0) introKing(dt, t);
    else if (B.phase === 1) {
      // ---- 第一階段：頭狼指揮——在場上追著坦克跑，每 30 秒召集嚎叫放一欄小狼 ----
      for (const k in B.cds) B.cds[k] -= dt;
      B.summonT -= dt;
      if (!A) move = mobileAI(dt, target, 1);
      else actP2(A, dt);
      if (B.hp <= B.maxHp * D.p2At && (!B.act || B.act.phase !== 'tele')) toPhase2();
    } else if (B.phase === 1.5) {
      // ---- 走下王座台（往前一躍） ----
      const L = B.leap; L.t += dt;
      const u = clamp(L.t / 1.0, 0, 1);
      if (L.t < 0.5) { pose.crouch = L.t / 0.5; }
      else {
        const v = clamp((L.t - 0.5) / 0.9, 0, 1);
        king.x = lerp(L.x0, L.x1, v); king.z = lerp(L.z0, L.z1, v);
        king.air = Math.sin(Math.PI * v) * 2.2 + (1 - v) * 0.0;
        pose.rear = 0.3 * Math.sin(Math.PI * v);
        if (v >= 1 && !L.landed) { L.landed = true; king.air = 0; sfx.thud(1); opts.shake(0.6); fx.burst(king.x, HALL.y + 0.2, king.z, 50, { color: '#9a8e80', speed: 7, life: 1, size: 1.4, up: 1.2 }); }
      }
      void u;
      if (L.t > 1.9) {
        if (L.next === 1) { B.phase = 1; B.invuln = false; B.summonT = C.firstSummonS; B.nextActT = 0.8; }
        else { B.phase = 2; B.invuln = false; B.p2T = 0; startMark(); }
      }
    } else if (B.phase === 2) {
      B.p2T += dt;
      for (const k in B.cds) B.cds[k] -= dt;
      if (!A) move = mobileAI(dt, prey() || target, 2);
      else actP2(A, dt);
      if (B.hp <= B.maxHp * D.p3At && !B.act) toPhase3();
    } else if (B.phase === 2.5) {
      // ---- 轉場：全場長嚎 2.0 秒、鏈甲碎裂、狼群退回欄內 ----
      const Tr = B.trans; Tr.t += dt;
      pose.rear = 0.35; pose.neck = -0.5; king.howl = 1.6;
      if (!Tr.broke && Tr.t > 1.2) {
        Tr.broke = true; B.armor = false; if (king.mesh.armor) king.mesh.armor.visible = false;
        breakArmor(); sfx.clang(1); sfx.thud(0.8); opts.shake(0.7);
      }
      if (Tr.t >= D.howlTransS + 0.4) { B.phase = 3; B.invuln = false; B.p3T = 0; B.cds.spin = 3; B.cds.scentHunt = 6; B.nextCharge = 1.5; call('散！——牠只剩一頭狼，專撞人最多的地方', 'danger', 3.2); }
    } else if (B.phase === 3) {
      B.p3T += dt;
      for (const k in B.cds) B.cds[k] -= dt;
      if (!A) {
        B.nextCharge -= dt;
        const p = highestScent() || P;
        faceTo(p.x, p.z, dt, 3);
        const near = members().filter((m) => capDist(m.x, m.z).d < D.spin.r - 0.5);
        if (B.window <= 0) {
          if (B.nextCharge <= 0) { B.chargeRound = (B.flag.charges || D.charge.count); startCharge(); }
          else if (near.length >= 2 && B.cds.spin <= 0) startSpin();
          else if (B.cds.scentHunt <= 0) startScentHunt();
          else if (near.length >= 1 && B.cds.spin <= 0) startSpin();
          else if (B.cds.leap <= 0 && dist(p, king) > 6) startLeap(p, 2);
          else if (dist(p, king) > 9) move = { x: p.x, z: p.z, speed: C.p3Speed * 0.6 };
        }
      } else actP3(A, dt);
      if (B.hp <= 0) { if (B.act?.decal) decals.free(B.act.decal); B.act = null; toDeath(); }
    } else if (B.phase === 4) deathKing(dt, t);
    // 灌雨
    if (B.phase >= 1 && B.phase < 4) rainCycle(dt);
    // 移動
    if (move) {
      const dx = move.x - king.x, dz = move.z - king.z, d = Math.hypot(dx, dz);
      const sp = Math.min(move.speed, d);
      king.speedNow += (sp - king.speedNow) * Math.min(1, dt * 2.5);
    } else if (!(B.act && (B.act.phase === 'dash' || B.act.phase === 'slide'))) king.speedNow *= 1 - Math.min(1, dt * 3);
    if (!(B.act && (B.act.phase === 'dash' || B.act.phase === 'slide')) && B.phase !== 1.5) {
      const [hx, hz] = fwd();
      king.x += hx * king.speedNow * dt; king.z += hz * king.speedNow * dt;
    }
    if (B.phase >= 1 && B.phase !== 1.5) { const lim = HALL.r - 4.2, rx = king.x - HALL.x, rz = king.z - HALL.z, r = Math.hypot(rx, rz); if (r > lim) { king.x = HALL.x + rx / r * lim; king.z = HALL.z + rz / r * lim; } }
    // 王座台（第二階段後不再上台）
    if (B.phase >= 1 && B.phase !== 1.5 && !(B.act && B.act.name === 'leap' && B.act.phase === 'air') && king.z < HALL.z - 12 && Math.abs(king.x - HALL.x) < 11) king.z = HALL.z - 12;
    // 把成員推出身體
    for (const m of allies) if (!m.down) pushOutOfKing(m, 0.5);
    // 眼神：鎖定時瞳孔收成一線
    const look = prey() || target;
    if (look) {
      const rel = ang(Math.atan2(look.x - king.x, look.z - king.z) - king.heading);
      king.lookAt = clamp(rel, -0.7, 0.7);
    }
    if (B.act && B.act.phase === 'tele') pose.lock = 1;
    // 套到模型
    king.mesh.group.position.set(king.x, heightAt(king.x, king.z) + king.air * 1, king.z);
    king.mesh.group.rotation.set(0, king.heading, 0);
    king.state = B.phase >= 1 ? 'hunt' : 'rest';
    king.mesh.update(king, dt, t, { dt, heightAt, camera, lookAt: king.lookAt });
    king.mesh.eyeMat.emissiveIntensity = B.act && B.act.phase === 'tele' ? 2.6 : 1.1;
    if (king.flash > 0) king.flash = Math.max(0, king.flash - dt * 5);
  }

  function introKing(dt, t) {
    const I = B.intro; const pose = king.pose;
    if (B.t > 1.0 && !I.gate) { I.gate = true; B.entry = 1; sfx.clang(0.9); call('入口鐵柵落下', 'info', 1.6); }
    const howls = [1.8, 3.0, 4.2];
    if (I.howls < 3 && B.t > howls[I.howls]) { I.howls++; for (let k = 0; k < 4; k++) sfx.howl(1.4, 1.15 + k * 0.08, 0.05, k * 0.12); for (const p of PENS) B.penOpen[p.id] = { flare: 0.7 }; }
    if (B.t > 5) king.lie = Math.max(0, king.lie - dt * 0.8);
    if (B.t > 6.2 && B.t < 8.2) { king.speedNow = 1.0; } else king.speedNow *= 0.9;
    if (B.t > 6.2 && B.t < 8.2) { const [hx, hz] = fwd(); king.x += hx * 1.0 * dt * 0.7; king.z += hz * 1.0 * dt * 0.7; }
    if (B.t > 8.0 && !I.rattle) { I.rattle = true; sfx.chain(1.0, 0.6); call('鏈甲震響——戰鬥開始', 'warn', 1.8); }
    if (B.t > 8.2) { pose.neck = -0.25; pose.head = -0.15; }
    if (B.t > 9.0) {                                         // 從王座台躍下，第一階段就在場上跑
      king.z = Math.min(king.z, THRONE.z + 1.4);
      B.phase = 1.5; B.invuln = true;
      B.leap = { t: 0, x0: king.x, z0: king.z, x1: HALL.x, z1: HALL.z - 7, landed: false, next: 1 };
      call('朔牙躍下王座台——牠不會站著讓你砍', 'danger', 2.4);
    }
  }
  function penCycle(dt) {
    B.penT -= dt;
    const id = B.penOrder[B.penIdx % B.penOrder.length];
    if (B.penT <= D.penWarnS && !B.penWarn) {
      B.penWarn = id; B.penOpen[id] = { ...(B.penOpen[id] || {}), flare: 1, winch: 1 };
      sfx.chain(D.penWarnS, 0.35); call(`${PENS.find((p) => p.id === id).name}的火盆亮了——2 秒後放狼`, 'warn', 2);
    }
    if (B.penT <= 0) {
      openPen(id, 5); spawnWolves(id, B.flag.wave || D.waveSize);
      B.penIdx++; B.penT = D.penEveryS; B.penWarn = null;
    }
  }
  function toPhase2() {
    if (B.act?.decal) decals.free(B.act.decal);
    B.act = null; B.window = 0; B.phase = 1.5; B.invuln = true;
    B.leap = { t: 0, x0: king.x, z0: king.z, x1: HALL.x, z1: HALL.z, landed: false, next: 2 };
    king.heading = Math.atan2(HALL.x - king.x, HALL.z - king.z);
    sfx.howl(1.4, 0.75, 0.15);
    call('第二階段：圍獵——朔牙躍到中央長嚎，嗅跡最高的人會被盯上', 'danger', 3.2);
  }
  // ---------------- 場上的狼王：第一、二階段共用的出招選擇 ----------------
  function mobileAI(dt, p, phase) {
    let move = null;
    B.nextActT -= dt;
    const tank = allies.filter((x) => x.role === 'tank' && !x.down)[B.tankIdx % 2] || p;
    const tgt = dist(p, king) > 14 ? p : tank;
    const hd = headPt(), dd = Math.hypot(tgt.x - hd.x, tgt.z - hd.z);
    if (dd > 2.2) move = { x: tgt.x, z: tgt.z, speed: dd > 8 ? C.walkSpeed * 2.2 : C.walkSpeed };   // 遠了就小跑追上去
    faceTo(tgt.x, tgt.z, dt, 2.4);
    if (B.window > 0 || B.nextActT > 0) return move;
    const near = members().filter((m) => capDist(m.x, m.z).d < D.sweep.r - 0.5);
    const front = members().filter((m) => Math.hypot(m.x - hd.x, m.z - hd.z) < C.maulRange);
    const fanIn = members().filter((m) => inFrontFan(m));
    const far = members().filter((m) => dist(m, king) > 8);
    if (phase === 1 && B.summonT <= 0) startSummon();
    else if (phase === 2 && B.cds.hunt <= 0 && B.p2T > 15 && p) startHunt(p);
    else if (near.length >= 2 && B.cds.sweep <= 0) startSweep();
    else if (B.cds.circle <= 0 && Math.random() < 0.5) startCircle();
    else if (front.length && B.cds.maul <= 0) startMaul(front.sort((a, b) => (a.role === 'tank' ? -1 : 1) - (b.role === 'tank' ? -1 : 1))[0]);
    else if (fanIn.length >= 2 && B.cds.fstomp <= 0) startFrontStomp();
    else if (far.length && B.cds.leap <= 0) startLeap(far[Math.floor(Math.random() * far.length)], phase - 1);
    else if (p && B.cds.pounce <= 0 && dist(p, king) > 7) startPounce(p);
    else if (near.length >= 1 && B.cds.sweep <= 0) startSweep();
    else if (fanIn.length && B.cds.fstomp <= 0) startFrontStomp();
    B.nextActT = rr(0.5, 1.0);
    return move;
  }
  function inFrontFan(m) {
    const h = headPt(), dx = m.x - h.x, dz = m.z - h.z, r = Math.hypot(dx, dz);
    if (r > D.fstomp.r) return false;
    return Math.abs(ang(Math.atan2(dx, dz) - king.heading)) < D.fstomp.half * Math.PI / 180;
  }
  function startSummon() {
    B.summonT = C.summonEveryS;
    const id = B.penOrder[B.penIdx % B.penOrder.length]; B.penIdx++;
    startAct('summon', D.summon.tele, { pen: id });
    B.penOpen[id] = { ...(B.penOpen[id] || {}), flare: 1, winch: 1 };
    sfx.chain(1.0, 0.5); call(`召集嚎叫——${PENS.find((q) => q.id === id).name}要開了！嚎完牠會硬直 3 秒`, 'warn', 2.2);
  }
  function startLeap(p, tier = 0) {
    B.cds.leap = C.leapCd[Math.min(2, tier)];
    let x = p.x, z = p.z;
    const rx = x - HALL.x, rz = z - HALL.z, r = Math.hypot(rx, rz), lim = HALL.r - 5.5;
    if (r > lim) { x = HALL.x + rx / r * lim; z = HALL.z + rz / r * lim; }
    if (z < HALL.z - 12 && Math.abs(x - HALL.x) < 11) z = HALL.z - 12;
    startAct('leap', D.leap.tele, { x0: king.x, z0: king.z, x1: x, z1: z, decal: decals.circle(x, HALL.y, z, D.leap.r) });
    sfx.growl(0.8);
    call(`躍擊——${p.isPlayer ? '你' : p.name}腳下的紅圈，快離開！`, 'danger', 1.4);
    alliesEvade((ax, az) => { const dx = ax - x, dz = az - z, d = Math.hypot(dx, dz) || 1; return d < D.leap.r + 0.6 ? [x + dx / d * (D.leap.r + 2.2), z + dz / d * (D.leap.r + 2.2)] : null; });
  }
  function startFrontStomp() {
    B.cds.fstomp = C.fstompCd;
    const h = headPt();
    startAct('fstomp', D.fstomp.tele, { decal: decals.fan(h.x, HALL.y, h.z, king.heading, D.fstomp.r, D.fstomp.half * Math.PI / 180) });
    sfx.growl(0.7); call('前爪踏擊——離開牠正前方！', 'danger', 1.2);
    const [hx, hz] = fwd();
    alliesEvade((x, z, a) => inFrontFan(a) ? [x - hz * 5 * (((x - king.x) * -hz + (z - king.z) * hx) >= 0 ? -1 : 1), z + hx * 5 * (((x - king.x) * -hz + (z - king.z) * hx) >= 0 ? -1 : 1)] : null);
  }
  function startCircle() {
    B.cds.circle = C.circleCd;
    const a0 = Math.atan2(king.x - HALL.x, king.z - HALL.z), a1 = a0 + (Math.random() < 0.5 ? 1 : -1) * rr(1.4, 2.2);
    const R = HALL.r - 8;
    let wx = HALL.x + Math.sin(a1) * R, wz = HALL.z + Math.cos(a1) * R;
    if (wz < HALL.z - 12 && Math.abs(wx - HALL.x) < 11) wz = HALL.z - 12;
    startAct('circle', 0, { wx, wz, aMid: (a0 + a1) / 2 });
    sfx.wind(0.8); call('朔牙繞場疾奔——牠要換角度撲過來', 'warn', 1.4);
  }
  function startMark() {
    const m = highestScent();
    B.prey = m; B.preyPending = false;
    startAct('mark', D.mark.tele, { who: m });
    sfx.growl(1.0);
  }
  function startHunt(p) {
    B.cds.hunt = C.huntCd;
    startAct('hunt', D.hunt.tele, { who: p });
    king.howl = 1.6; sfx.howl(1.5, 0.85, 0.15);
    const free = B.penOrder.filter(Boolean);
    const pick = free.sort(() => Math.random() - 0.5).slice(0, 2);
    for (const id of pick) B.penOpen[id] = { ...(B.penOpen[id] || {}), flare: 1, winch: 1 };
    B.huntPens = pick;
    call(`群狼圍獵！兩欄同開——全隊向${p.isPlayer ? '你' : p.name}靠攏組圓陣`, 'danger', 2.6);
  }
  function startSweep() {
    B.cds.sweep = C.sweepCd;
    const c = capsule();
    const mid = { x: (c.ax + c.bx) / 2, z: (c.az + c.bz) / 2 }, half = Math.hypot(c.bx - c.ax, c.bz - c.az) / 2;
    startAct('sweep', D.sweep.tele, { decal: decals.capsule(mid.x, HALL.y, mid.z, king.heading, half, c.r + D.sweep.r) });
    sfx.chain(D.sweep.tele, 0.7);
    call('鏈甲橫甩——近戰退開 4 m！', 'danger', 1.3);
    alliesEvade((x, z) => { const cd = capDist(x, z); if (cd.d > D.sweep.r + 0.2) return null; const dx = x - cd.px, dz = z - cd.pz, d = Math.hypot(dx, dz) || 1; return [cd.px + dx / d * (D.sweep.r + 2), cd.pz + dz / d * (D.sweep.r + 2)]; });
  }
  function startMaul(m) {
    B.cds.maul = 2.5;
    startAct('maul', D.maul.tele, { who: m });
    sfx.snarl(D.maul.tele);
  }
  function startPounce(p) {
    B.cds.pounce = C.pounceCd;
    const dx = p.x - king.x, dz = p.z - king.z, d = Math.hypot(dx, dz) || 1, hx = dx / d, hz = dz / d;
    king.heading = Math.atan2(hx, hz);
    const len = Math.min(d + 3, wallPoint(king.x, king.z, hx, hz, HALL.r - 4.4));
    const h = headPt();
    startAct('pounce', D.pounce.tele, { hx, hz, len, x0: king.x, z0: king.z, decal: decals.line(h.x, HALL.y, h.z, king.heading, 3.2, Math.max(2, len - 1.1 * C.scale + 3)) });
    sfx.growl(1.0);
    call(`追獵撲擊——${p.isPlayer ? '你' : p.name}側閃，不要後退！`, 'danger', 1.6);
    alliesEvade((x, z) => {
      const [d2] = segDist(x, z, king.x, king.z, king.x + hx * (len + 5), king.z + hz * (len + 5));
      if (d2 > 2.6) return null;
      const side = Math.sign((x - king.x) * -hz + (z - king.z) * hx) || 1;
      return [x - hz * side * 4.2, z + hx * side * 4.2];
    });
  }
  function actP2(A, dt) {
    const pose = king.pose;
    A.t += dt;
    if (A.name === 'summon') {
      if (A.phase === 'tele') { pose.rear = 0.25; pose.neck = -0.3; pose.head = -0.2; if (A.t >= A.tele) {
        A.phase = 'howl'; A.t = 0; king.howl = 1.6; sfx.howl(1.6, 0.8, 0.16);
        const n = Math.min(B.flag.wave ? B.flag.wave - 1 : C.p1Wave, Math.max(0, C.maxWolves - wolves.filter((w) => w.active).length));
        openPen(A.pen, 5); if (n > 0) spawnWolves(A.pen, n);
      } }
      else if (A.phase === 'howl') { pose.rear = 0.2; pose.neck = -0.5; if (A.t >= 1.3) { A.phase = 'stagger'; A.t = 0; B.window = D.summon.stagger; B.windowKind = '頭部與前胸暴露'; call('Switch！硬直 3 秒——集火頭與前胸', 'ok', 2.2); } }
      else if (A.phase === 'stagger') { pose.crouch = 0.6; pose.neck = 0.5; pose.head = 0.25; if (A.t >= D.summon.stagger) B.act = null; }
      return;
    }
    if (A.name === 'leap') {
      if (A.phase === 'tele') {
        pose.crouch = Math.min(1, A.t / A.tele); faceTo(A.x1, A.z1, dt, 8); A.decal.mat.uniforms.uProg.value = A.t / A.tele;
        if (A.t >= A.tele) { A.phase = 'air'; A.t = 0; sfx.wind(0.6); }
      } else if (A.phase === 'air') {
        const v = clamp(A.t / D.leap.air, 0, 1), e = v * v * (3 - 2 * v);
        king.x = lerp(A.x0, A.x1, e); king.z = lerp(A.z0, A.z1, e); king.speedNow = 0;
        king.air = Math.sin(Math.PI * v) * 4.2; pose.rear = 0.35 * Math.sin(Math.PI * v) - 0.2 * v; pose.jaw = 0.4;
        A.decal.mat.uniforms.uProg.value = 1;
        if (v >= 1) {
          A.phase = 'land'; A.t = 0; king.air = 0; decals.free(A.decal);
          for (const m of members()) if (Math.hypot(m.x - A.x1, m.z - A.z1) < D.leap.r) hit(m, D.leap.dmg, '躍擊', { x: A.x1, z: A.z1 }, 4);
          sfx.thud(1); opts.shake(0.6);
          fx.burst(A.x1, HALL.y + 0.2, A.z1, 46, { color: '#9a8e80', speed: 7, life: 1, size: 1.4, up: 1.4 });
          B.window = D.leap.window; B.windowKind = '落地硬直・前腳與頸側暴露';
        }
      } else { pose.crouch = 0.5 * (1 - A.t / D.leap.window); king.fall = Math.max(king.fall, 0.25); if (A.t >= D.leap.window) B.act = null; }
      return;
    }
    if (A.name === 'fstomp') {
      if (A.phase === 'tele') { pose.rear = Math.min(1, A.t / A.tele); A.decal.mat.uniforms.uProg.value = A.t / A.tele; if (A.t >= A.tele) {
        A.phase = 'slam'; A.t = 0; decals.free(A.decal);
        const h = headPt();
        for (const m of members()) if (inFrontFan(m)) hit(m, D.fstomp.dmg, '前爪踏擊', h, C.knockM);
        sfx.thud(0.9); opts.shake(0.45);
        fx.burst(h.x, HALL.y + 0.3, h.z, 36, { color: '#a89a88', speed: 6, life: 0.9, size: 1.3, up: 1.5 });
      } }
      else { pose.crouch = 0.3 * (1 - A.t / 0.6); if (A.t > 0.6) B.act = null; }
      return;
    }
    if (A.name === 'circle') {
      // 沿外圈繞半圈：phase 'dash' 讓一般前進邏輯停手，這裡自己移動
      if (A.phase === 'tele') A.phase = 'dash';
      const mx = HALL.x + Math.sin(A.aMid) * (HALL.r - 8), mz = HALL.z + Math.cos(A.aMid) * (HALL.r - 8);
      const tx = A.t < 0.9 && !A.mid ? mx : A.wx, tz = A.t < 0.9 && !A.mid ? mz : A.wz;
      if (Math.hypot(king.x - mx, king.z - mz) < 3) A.mid = true;
      faceTo(tx, tz, dt, 6);
      const [hx, hz] = fwd();
      king.speedNow = C.circleSpeed; king.x += hx * C.circleSpeed * dt; king.z += hz * C.circleSpeed * dt;
      pose.crouch = 0.15; pose.tailSwing = 0.4;
      if (Math.hypot(king.x - A.wx, king.z - A.wz) < 2.5 || A.t > 3.2) { B.act = null; B.cds.pounce = 0; B.nextActT = 0; king.speedNow = 4; }
      return;
    }
    if (A.name === 'mark') {
      pose.crouch = 0.2; pose.neck = 0.15;
      if (A.t >= A.tele && A.phase === 'tele') {
        A.phase = 'done'; B.prey = A.who;
        call(`獵物標記：${A.who.isPlayer ? '你' : A.who.name}（頭頂白色爪印）`, A.who.isPlayer ? 'danger' : 'warn', 2.2);
        B.act = null;
      }
    } else if (A.name === 'hunt') {
      if (A.phase === 'tele') { pose.rear = 0.2; pose.neck = -0.4; if (A.t >= A.tele) {
        A.phase = 'done'; B.act = null; B.huntRally = 8;
        for (const id of B.huntPens) { openPen(id, 5); spawnWolves(id, Math.min(D.hunt.wolves / 2, Math.max(0, C.maxWolves - wolves.filter((w) => w.active).length)), A.who); }
      } }
    } else if (A.name === 'sweep') {
      if (A.phase === 'tele') { pose.crouch = 0.25; pose.roll = 0.12 * Math.sin(A.t * 14); A.decal.mat.uniforms.uProg.value = A.t / A.tele; if (A.t >= A.tele) {
        A.phase = 'swing'; A.t = 0; decals.free(A.decal);
        for (const m of members()) if (capDist(m.x, m.z).d < D.sweep.r) hit(m, D.sweep.dmg, '鏈甲橫甩', king, C.knockM);
        sfx.clang(0.6); sfx.wind(0.6); opts.shake(0.35);
      } }
      else { king.heading += dt * 9; pose.tailSwing = 1; if (A.t > 0.7) B.act = null; }
    } else if (A.name === 'maul') {
      const m = A.who;
      faceTo(m.x, m.z, dt, 6);
      if (A.phase === 'tele') { pose.jaw = 0.55 * Math.min(1, A.t / A.tele); pose.neck = 0.1; king.biteWind = Math.max(0.01, A.tele - A.t); king.biteWindMax = A.tele;
        if (A.t >= A.tele) {
          A.phase = 'bite'; A.t = 0; king.biteWind = 0;
          const h = headPt();
          const victims = members().filter((o) => Math.hypot(o.x - h.x, o.z - h.z) < C.maulRange + 0.4).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
          if (victims[0]) { hit(victims[0], D.maul.dmg, '撕咬'); if (victims[0].role === 'tank') B.tankIdx++; }
          sfx.snarl(0.3);
        } }
      else if (A.t > 0.5) B.act = null;
    } else if (A.name === 'pounce') {
      if (A.phase === 'tele') { pose.crouch = Math.min(1, A.t / A.tele); A.decal.mat.uniforms.uProg.value = A.t / A.tele; if (A.t >= A.tele) { A.phase = 'dash'; A.t = 0; A.done = 0; A.hitSet = new Set(); decals.free(A.decal); sfx.wind(0.5); } }
      else if (A.phase === 'dash') {
        const step = C.pounceSpeed * dt; A.done += step;
        king.x += A.hx * step; king.z += A.hz * step; king.air = Math.sin(Math.PI * clamp(A.done / A.len, 0, 1)) * 1.4;
        pose.rear = -0.2; pose.jaw = 0.4;
        const h = headPt();
        for (const m of members()) if (!A.hitSet.has(m) && (Math.hypot(m.x - h.x, m.z - h.z) < 2.0 || capDist(m.x, m.z).d < 0.6)) { A.hitSet.add(m); hit(m, D.pounce.dmg, '追獵撲擊', king, 3); }
        if (A.done >= A.len) { A.phase = 'slide'; A.t = 0; king.air = 0; king.speedNow = 6; sfx.thud(0.6); fx.burst(king.x, HALL.y + 0.2, king.z, 26, { color: '#9a8e80', speed: 4, life: 0.8, size: 1.1, up: 0.8 }); }
      } else if (A.phase === 'slide') {
        const v = Math.max(0, 6 * (1 - A.t / D.pounce.slide));
        king.x += A.hx * v * dt; king.z += A.hz * v * dt; king.speedNow = v; pose.crouch = 0.3; pose.roll = 0.08;
        if (A.t > D.pounce.slide) B.act = null;
      }
    }
  }
  function toPhase3() {
    B.phase = 2.5; B.invuln = true; B.window = 0; B.prey = null; B.huntRally = 0;
    B.trans = { t: 0, broke: false };
    sfx.howl(2.4, 0.7, 0.22);
    call('全場長嚎——鏈甲碎了！準備散開！', 'danger', 2.4);
    for (const w of wolves) if (w.active) { w.retreat = true; w.exitTo = null; w.forced = 0; }
    for (const p of PENS) B.penOpen[p.id] = { open: true, t: 3.6, flare: 1 };
    B.rainT = Math.min(B.rainT, D.rainEveryP3S);
  }
  function breakArmor() {
    const c = capsule();
    for (let i = 0; i < 46; i++) {
      const u = Math.random(); const x = lerp(c.ax, c.bx, 0.45 + u * 0.55) + rr(-1, 1), z = lerp(c.az, c.bz, 0.45 + u * 0.55) + rr(-1, 1);
      debris.parts.push({ x, y: 2.8 + Math.random() * 1.4, z, vx: rr(-6, 6), vy: rr(3, 8), vz: rr(-6, 6), rx: rr(0, 6), ry: rr(0, 6), sp: rr(-8, 8), rest: false });
    }
    fx.burst(king.x, 3, king.z, 60, { color: '#c8d4e0', speed: 7, life: 1.1, size: 1.2, up: 3 });
  }
  function updateDebris(dt) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(1, 1, 1), v = V(0, 0, 0);
    let n = 0;
    for (const p of debris.parts) {
      if (!p.rest) {
        p.vy -= 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.sp * dt; p.ry += p.sp * 0.6 * dt;
        const g = heightAt(p.x, p.z) + 0.05;
        if (p.y < g) { p.y = g; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; p.sp *= 0.4; if (Math.abs(p.vy) < 0.8) { p.rest = true; p.rx = Math.round(p.rx / Math.PI) * Math.PI; } }
        [p.x, p.z] = hallCollide(p.x, p.z, 0.3);
      }
      m4.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rx, p.ry, 0)), sc);
      debris.mesh.setMatrixAt(n++, m4);
    }
    debris.mesh.count = n; debris.mesh.instanceMatrix.needsUpdate = true;
  }
  function startCharge() {
    const m = densest() || P;
    const dx = m.x - king.x, dz = m.z - king.z, d = Math.hypot(dx, dz) || 1, hx = dx / d, hz = dz / d;
    king.heading = Math.atan2(hx, hz);
    const len = wallPoint(king.x, king.z, hx, hz, HALL.r - 4.6);
    const h = headPt();
    startAct('charge', D.charge.tele, { hx, hz, len, decal: decals.line(h.x, HALL.y, h.z, king.heading, D.charge.w, Math.max(3, len + 1)) });
    sfx.growl(D.charge.tele + 0.2);
    call(B.chargeRound === (B.flag.charges || D.charge.count) ? '裂陣突進！散開、橫向閃避，別和隊友閃同一側' : '第二次突進——再閃！', 'danger', 1.4);
    alliesEvade((x, z, a) => {
      const [d2] = segDist(x, z, king.x, king.z, king.x + hx * (len + 6), king.z + hz * (len + 6));
      if (d2 > D.charge.w / 2 + 1.4) return null;
      const side = ((x - king.x) * -hz + (z - king.z) * hx) >= 0 ? 1 : -1;
      const s = allies.indexOf(a) % 2 ? side : -side;               // 一半往另一側：不要閃到同一邊
      return [x - hz * s * 4.5, z + hx * s * 4.5];
    }, 0.08);
  }
  function startSpin() {
    B.cds.spin = C.spinCd;
    const c = capsule();
    const mid = { x: (c.ax + c.bx) / 2, z: (c.az + c.bz) / 2 }, half = Math.hypot(c.bx - c.ax, c.bz - c.az) / 2;
    startAct('spin', D.spin.tele, { decal: decals.capsule(mid.x, HALL.y, mid.z, king.heading, half, c.r + D.spin.r) });
    sfx.wind(1.2);
    call('孤狼迴旋——退開 4 m！', 'danger', 1.2);
    alliesEvade((x, z) => { const cd = capDist(x, z); if (cd.d > D.spin.r + 0.2) return null; const dx = x - cd.px, dz = z - cd.pz, d = Math.hypot(dx, dz) || 1; return [cd.px + dx / d * (D.spin.r + 2), cd.pz + dz / d * (D.spin.r + 2)]; });
  }
  function startScentHunt() {
    const who = highestScent();
    if (!who) return;
    B.cds.scentHunt = C.scentHuntCd;
    startAct('scent', D.scentHunt.tele, { who, lx: who.x, lz: who.z, decal: decals.circle(who.x, HALL.y, who.z, D.scentHunt.r) });
    sfx.growl(0.9);
    call(`嗅跡追獵——鎖定${who.isPlayer ? '你' : who.name}（嗅跡最高）：離開紅圈或閃避！`, 'danger', 1.6);
    // 被點名的隊友：鎖定前往外走
    alliesEvade((x, z, a) => { if (a !== who) return null; const d = dist(a, king) || 1; return [x + (x - king.x) / d * 4.5, z + (z - king.z) / d * 4.5]; });
  }
  function actP3(A, dt) {
    if (['leap', 'pounce', 'maul', 'fstomp', 'circle', 'sweep'].includes(A.name)) return actP2(A, dt);
    const pose = king.pose;
    A.t += dt;
    if (A.name === 'charge') {
      if (A.phase === 'tele') { pose.crouch = Math.min(1, A.t / A.tele); A.decal.mat.uniforms.uProg.value = A.t / A.tele; if (A.t >= A.tele) {
        A.phase = 'dash'; A.t = 0; A.done = 0; decals.free(A.decal); sfx.wind(0.6);
        // 路徑上有幾個人：每多 1 人 +6%，上限 40%
        const ex = king.x + A.hx * (A.len + 4.5), ez = king.z + A.hz * (A.len + 4.5);
        A.victims = members().filter((m) => segDist(m.x, m.z, king.x, king.z, ex, ez)[0] < D.charge.w / 2 + 0.3);
        A.dmg = Math.min(D.charge.cap, Math.round(D.charge.base + DESIGN.playerHp * D.charge.per * Math.max(0, A.victims.length - 1)));
        A.hitSet = new Set();
      } }
      else if (A.phase === 'dash') {
        const step = C.chargeSpeed * dt; A.done += step;
        king.x += A.hx * step; king.z += A.hz * step; king.speedNow = C.chargeSpeed;
        pose.crouch = 0.25; pose.jaw = 0.3;
        for (const m of A.victims) if (!A.hitSet.has(m) && capDist(m.x, m.z).d < 1.2) { A.hitSet.add(m); hit(m, A.dmg, A.victims.length > 1 ? `裂陣突進（路徑上 ${A.victims.length} 人）` : '裂陣突進', king, 4); }
        if (A.done >= A.len) {
          B.chargeRound--;
          sfx.thud(1); opts.shake(B.chargeRound <= 0 ? 0.8 : 0.4);
          fx.burst(headPt().x, 2, headPt().z, 40, { color: '#a89a88', speed: 6, life: 0.9, size: 1.3, up: 2 });
          if (B.chargeRound <= 0) {                 // 最後一次撞上外牆：失衡 2.5 秒
            A.phase = 'stagger'; A.t = 0; B.window = D.p3Window; B.windowKind = '頸側（鏈甲碎裂處）暴露・斬擊加成';
            call('撞牆失衡 2.5 秒！從不同方向進場，打 1–2 下就散', 'ok', 2.4);
            B.spreadSeed = rr(-0.6, 0.6);
          } else { A.phase = 'gap'; A.t = 0; }
        }
      } else if (A.phase === 'gap') {
        king.speedNow *= 0.8;
        const m = densest() || P; faceTo(m.x, m.z, dt, 6);
        if (A.t >= D.charge.gap - D.charge.tele + 0.3) { B.act = null; startCharge(); }
      } else if (A.phase === 'stagger') {
        king.speedNow = 0; pose.crouch = 0.4; pose.neck = 0.4; king.fall = Math.max(king.fall, 0.35);
        if (A.t >= D.p3Window) { B.act = null; B.nextCharge = rr(8, 11); }
      }
    } else if (A.name === 'spin') {
      if (A.phase === 'tele') { pose.tailSwing = 1; pose.crouch = 0.2; A.decal.mat.uniforms.uProg.value = A.t / A.tele; if (A.t >= A.tele) {
        A.phase = 'spin'; A.t = 0; decals.free(A.decal);
        for (const m of members()) if (capDist(m.x, m.z).d < D.spin.r) hit(m, D.spin.dmg, '孤狼迴旋', king, 3);
        sfx.wind(0.5); opts.shake(0.3);
      } }
      else { king.heading += dt * 12; pose.tailSwing = 1; if (A.t > 0.55) B.act = null; }
    } else if (A.name === 'scent') {
      if (A.phase === 'tele') {
        king.sniff = 1; pose.neck = 0.4;
        // 紅圈跟著被點名的人，判定前 lockAt 秒鎖在原地（之後走出去或閃避就躲得掉）
        if (A.t < A.tele - D.scentHunt.lockAt && A.who && !A.who.down) { A.lx = A.who.x; A.lz = A.who.z; }
        A.decal.mesh.position.set(A.lx, HALL.y + 0.05, A.lz);
        A.decal.mat.uniforms.uProg.value = Math.min(1, A.t / A.tele);
        faceTo(A.lx, A.lz, dt, 3);
        if (A.t >= A.tele) {
          A.phase = 'dash'; A.t = 0;
          const d = Math.hypot(A.lx - king.x, A.lz - king.z) || 1;
          A.hx = (A.lx - king.x) / d; A.hz = (A.lz - king.z) / d; A.len = Math.max(0, d - 1.12 * C.scale); king.heading = Math.atan2(A.hx, A.hz);
          sfx.snarl(0.5);
        }
      } else if (A.phase === 'dash') {
        const step = Math.min(A.len, C.chargeSpeed * 0.7 * dt); A.len -= step;
        king.x += A.hx * step; king.z += A.hz * step; pose.jaw = 0.6;
        if (A.len <= 0.01 || A.t > 1.2) {
          A.phase = 'bite'; A.t = 0;
          const h = headPt();
          decals.free(A.decal);
          for (const m of members()) if (!m.down && Math.hypot(m.x - A.lx, m.z - A.lz) < D.scentHunt.r) hit(m, D.scentHunt.dmg, '嗅跡追獵');
        }
      } else if (A.t > 0.5) B.act = null;
    }
  }
  function toDeath() {
    B.phase = 4; B.invuln = true; B.window = 0; decals.clear(); B.prey = null;
    B.death = { t: 0, x0: king.x, z0: king.z };
    for (const w of wolves) if (w.active) { w.retreat = true; w.exitTo = null; w.forced = 0; }
    for (const p of PENS) B.penOpen[p.id] = { open: true, t: 3.6, flare: 0.5 };
    const la = B.lastHitter === 'player' ? '你' : B.lastHitter;
    call(`朔牙倒下——最後一擊：${la}`, 'ok', 3.5);
    B.death.cheer = false;
  }
  function deathKing(dt, t) {
    const Dd = B.death; Dd.t += dt;
    if (!Dd.cheer && Dd.t > 0.5) {               // 討伐成功：大字、金色光點、號角（之後照原本的倒地與長嚎，再出結算）
      Dd.cheer = true; victory.show(); sfx.fanfare?.();
      const hp = king.mesh.headWorld(plateP);
      fx.burst(hp.x, hp.y, hp.z, 90, { color: '#ffe6a0', speed: 9, life: 1.8, size: 1.1, up: 2.4 });
    }
    const tx = HALL.x, tz = HALL.z - 11.5;
    const d = Math.hypot(tx - king.x, tz - king.z);
    if (Dd.t < 3.5 && d > 0.6) { faceTo(tx, tz, dt, 3); king.speedNow = 1.4; const [hx, hz] = fwd(); king.x += hx * 1.4 * dt; king.z += hz * 1.4 * dt; }
    else { king.speedNow *= 0.9; king.heading += ang(Math.PI - king.heading) * Math.min(1, dt * 2); king.lie = Math.min(1, king.lie + dt * 0.8); }
    if (Dd.t > 4.5 && !Dd.howl) { Dd.howl = true; king.howl = 2.6; sfx.howl(3.0, 0.65, 0.2); }
    if (Dd.t > 4.5 && Dd.t < 7.5) king.pose.neck = -0.6 * Math.min(1, (Dd.t - 4.5) * 2);
    if (Dd.t > 7.6 && !Dd.answer) { Dd.answer = true; for (let k = 0; k < 6; k++) sfx.howl(2.2, 1.1 + k * 0.07, 0.04, 0.2 + k * 0.25); for (const p of PENS) B.penOpen[p.id] = { flare: 0.6 }; }
    if (Dd.t > 10.5) B.door = 1;
    if (Dd.t > 13 && !B.result) finish(true);
  }
  function finish(won) {
    const total = Object.values(B.dmgBy).reduce((a, b) => a + b, 0) || 1;
    const mine = (B.dmgBy.player || 0) / total;
    const pool = C.party / D.raidSize;
    const la = won && B.lastHitter === 'player';
    const exp = Math.round(D.expPool * pool * mine * (la ? 1 + D.laExp : 1)), col = Math.round(D.colPool * pool * mine);
    const roll = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    B.result = { won, time: B.t, mine, la, laName: B.lastHitter === 'player' ? '你' : B.lastHitter, exp, col, kills: B.kills,
      drops: [['黑岩重鐵', roll(4, 6)], ['狼王利齒', roll(2, 3)], ['朔牙的黑鬃', roll(1, 2)], ['針葉硬木', roll(2, 4)], ['黑岩鋼鏈甲碎片', 1]],
      bars: Math.ceil(B.hp / (B.maxHp / D.bars)), flag: B.flag.name };
    opts.onEnd(B.result);
  }
  function playerDown() {
    if (!B.active || B.result) return;
    B.phase = Math.max(B.phase, 0);
    finish(false);
  }

  // ---------------- 灌雨循環 ----------------
  function rainCycle(dt) {
    const every = B.phase >= 3 ? D.rainEveryP3S : D.rainEveryS;
    const bell = B.flag.bell || 0;
    if (B.rainPhase === 'clear') {
      B.rainT -= dt;
      if (bell && !B.bellDone && B.rainT <= D.rainWarnS + bell) { B.bellDone = true; sfx.bells(); call('遠方鐘聲——8 秒後屋頂灌雨', 'storm', 2.2); }
      if (B.rainT <= D.rainWarnS) { B.rainPhase = 'warn'; sfx.chain(D.rainWarnS, 0.8); call('屋頂鐵鍊震響——3 秒後灌雨！', 'storm', 2.2); }
    } else if (B.rainPhase === 'warn') {
      B.rainT -= dt; B.chainShake = 1; B.darken = Math.min(1, B.darken + dt / D.rainWarnS);
      if (B.rainT <= 0) {
        B.rainPhase = 'rain'; B.rainLeft = D.rainS; B.chainShake = 0;
        opts.setPlayerScent(0); for (const a of allies) a.scent = 0;
        if (B.phase === 2) B.prey = null;
        call('灌雨！全員嗅跡歸零' + (B.phase === 2 ? '、獵物標記轉移到雨後第一個累積最多的人' : ''), 'storm', 2.6);
      }
    } else if (B.rainPhase === 'rain') {
      B.rainLeft -= dt; B.darken = Math.max(0, B.darken - dt);
      if (B.rainLeft <= 0) {
        B.rainPhase = 'clear'; B.rainT = every; B.bellDone = false;
        if (B.phase === 2 && !B.act) {          // 標記消失而停頓、踩進濕地失衡 2.5 秒
          B.window = D.p2Window; B.windowKind = '前腳與頸側暴露';
          call('雨停——朔牙失衡 2.5 秒！坦克換手、輸出集火', 'ok', 2.4);
          B.preyPending = true; B.preyAt = D.p2Window + 0.3;
        }
      }
    }
    B.rainAmt += ((B.rainPhase === 'rain' ? 1 : 0) - B.rainAmt) * Math.min(1, dt * 1.5);
    if (B.preyPending && B.phase === 2) { B.preyAt -= dt; if (B.preyAt <= 0 && !B.act) startMark(); }
  }

  // ---------------- 落單判定（第一、二階段） ----------------
  function loneCheck(dt) {
    if (!(B.phase === 1 || B.phase === 2) || P.down) { B.lone = 0; if (B.loneDecal) { decals.free(B.loneDecal); B.loneDecal = null; } return; }
    let nd = 1e9; for (const a of allies) if (!a.down) nd = Math.min(nd, dist(a, P));
    if (B.loneFire > 0) {
      B.loneFire -= dt;
      if (B.loneDecal) B.loneDecal.mesh.position.set(P.x, heightAt(P.x, P.z) + 0.05, P.z);
      if (B.loneFire <= 0) {
        decals.free(B.loneDecal); B.loneDecal = null;
        if (nd > D.loneM) {
          const ws = wolves.filter((w) => w.active && !w.exitTo && !w.retreat).slice(0, 4);
          ws.forEach((w) => { w.target = P; w.forced = 1; w.forcedDmg = Math.round(D.loneDmg / ws.length); w.biteCd = 0; });
          if (ws.length) call('落單撲殺！', 'danger', 1.4); else call('落單——這次附近沒有血狼', 'warn', 1.4);
        } else call('回到隊友身邊，解除', 'ok', 1.2);
        B.lone = 0;
      }
      return;
    }
    if (nd > D.loneM) {
      B.lone += dt;
      if (B.lone >= D.loneS) {
        B.loneFire = D.loneDelayS; B.loneDecal = decals.lone(P.x, heightAt(P.x, P.z), P.z);
        for (const w of wolves) if (w.active) w.howl = 0.6;
        sfx.growl(1.0); call('落單！離隊友超過 6 m——回到 6 m 內', 'danger', 1.6);
      }
    } else B.lone = 0;
  }

  // ---------------- 每幀 ----------------
  const proj = new THREE.Vector3();
  function update(dt, t) {
    if (!B.active) {                                   // 開戰前（Boss 頁說明卡）：大廳已顯示時，讓狼王趴在王座台上呼吸
      if (built && hall.root.visible) { king.mesh.update(king, dt, t, { dt, heightAt, camera, lookAt: 0 }); hall.update(t, dt, { rain: 0, chainShake: 0, dark: 0, pens: {}, door: 0, entry: 0 }); }
      return;
    }
    B.t += dt;
    syncPlayer();
    if (!B.result) {
      updateKing(dt, t);
      loneCheck(dt);
      if (B.huntRally > 0) B.huntRally -= dt;
    } else {
      king.mesh.update(king, dt, t, { dt, heightAt, camera, lookAt: 0 });
    }
    updateWolves(dt, t);
    updateAllies(dt, t);
    updateDebris(dt);
    // 狼欄
    const pens = {};
    for (const p of PENS) {
      const s = B.penOpen[p.id];
      if (s) {
        if (s.t != null) { s.t -= dt; if (s.t <= 0) s.open = false; }
        s.flare = Math.max(0, (s.flare || 0) - dt * 0.5);
        s.winch = Math.max(0, (s.winch || 0) - dt * 0.4);
      }
      pens[p.id] = s || {};
    }
    if (B.penWarn && B.penOpen[B.penWarn]) B.penOpen[B.penWarn].flare = 1;
    hall.update(t, dt, { rain: B.rainAmt, chainShake: B.rainPhase === 'warn' ? 1 : 0, dark: B.darken, pens, door: B.door, entry: B.entry });
    // 獵物標記：頭頂白色爪印
    const pr = prey();
    preySprite.visible = !!pr && (B.phase === 2);
    if (pr) preySprite.position.set(pr.x, heightAt(pr.x, pr.z) + 2.35 + Math.sin(t * 4) * 0.05, pr.z);
    hud(t);
    updatePlate(dt);
    if (B.callT > 0) { B.callT -= dt; if (B.callT <= 0) el('bossCall').className = ''; }
  }

  // ---------------- HUD ----------------
  let hudBuilt = false;
  function hud(t) {
    const hb = el('bossHud'), raid = el('raid');
    if (!hudBuilt) {
      hudBuilt = true;
      el('bPips').innerHTML = Array.from({ length: D.bars }, () => '<i></i>').join('');
      raid.innerHTML = allMembers().map((m, i) => `<div class="rm ${m.role}" data-i="${i}"><span class="n">${m.isPlayer ? '你' : m.name}<em>${ROLE_ZH[m.role]}</em></span><span class="s"></span><div class="hb"><b></b></div></div>`).join('');
    }
    hb.hidden = false; raid.hidden = false;
    const per = B.maxHp / D.bars, bars = Math.ceil(B.hp / per), cur = B.hp - (bars - 1) * per;
    el('bFill').style.width = (B.hp <= 0 ? 0 : cur / per * 100).toFixed(1) + '%';
    el('bNum').textContent = `${Math.ceil(B.hp).toLocaleString()} / ${B.maxHp.toLocaleString()}`;
    [...el('bPips').children].forEach((p, i) => p.classList.toggle('on', i < bars));
    const ph = B.phase < 1 ? '登場' : B.phase < 2 ? '第一階段・頭狼指揮' : B.phase < 3 ? (B.phase === 1.5 ? '轉場' : '第二階段・圍獵') : B.phase < 4 ? (B.phase === 2.5 ? '轉場・長嚎' : '第三階段・孤狼') : '最後的嚎叫';
    el('bPhase').textContent = ph;
    const rain = B.rainPhase === 'rain' ? `灌雨中・${Math.ceil(B.rainLeft)} 秒` : B.rainPhase === 'warn' ? '屋頂鐵鍊震響！' : `下次灌雨 ${Math.ceil(Math.max(0, B.rainT))} 秒`;
    el('bRain').textContent = rain; el('bRain').className = B.rainPhase === 'clear' ? '' : 'storm';
    el('bWin').textContent = B.window > 0 ? `Switch 窗口 ${B.window.toFixed(1)} 秒・${B.windowKind}` : B.phase === 1 ? `下一波放狼 ${Math.ceil(Math.max(0, B.summonT))} 秒` : B.phase === 2 ? (prey() ? `獵物：${prey().isPlayer ? '你' : prey().name}` : '獵物：—') : '';
    el('bWin').className = B.window > 0 ? 'ok' : '';
    el('bMult').textContent = bossMult() > 0 ? `受傷倍率 ×${bossMult()}` : '無法造成傷害';
    // 小隊
    const rows = raid.children, list = allMembers();
    for (let i = 0; i < list.length; i++) {
      const m = list[i], r = rows[i];
      r.querySelector('b').style.width = (m.down ? 0 : Math.min(100, m.hp / m.maxHp * 100)).toFixed(1) + '%';
      r.querySelector('.s').textContent = m.down && !m.isPlayer ? `撤退 ${Math.ceil(m.downT)}s` : `嗅跡 ${Math.round(m.scent)}` + (prey() === m ? ' ◆獵物' : '');
      r.classList.toggle('prey', prey() === m); r.classList.toggle('down', !!m.down);
    }
    // 隊友頭上的名牌
    for (const a of allies) {
      const tag = a.tag;
      if (a.down) { tag.el.style.display = 'none'; continue; }
      proj.set(a.x, heightAt(a.x, a.z) + 2.05, a.z).project(camera);
      if (proj.z > 1 || proj.z < -1) { tag.el.style.display = 'none'; continue; }
      tag.el.style.display = '';
      tag.el.style.transform = `translate(${(proj.x * 0.5 + 0.5) * innerWidth}px,${(-proj.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%)`;
      tag.fill.style.width = (a.hp / a.maxHp * 100).toFixed(0) + '%';
    }
  }

  return {
    prepare, start, exit, update, targets, inArc, damage, playerDown,
    /** Boss 頁開戰前先把大廳與趴著的狼王顯示出來（隊友與血狼等開戰才出場）。 */
    preview() { if (!built) return; setVisible(true); for (const a of allies) a.group.visible = false; },
    // 預先編譯血狼、隊友、碎片的著色器（含陰影）：暫時全部顯示，交給 compile 回呼後恢復——避免第一波開欄時卡一下
    warmup(compile) {
      if (!built) return;
      const was = [...wolves.map((w) => w.mesh.group.visible), ...allies.map((a) => a.group.visible), debris.mesh.count];
      wolves.forEach((w) => { w.mesh.group.visible = true; }); allies.forEach((a) => { a.group.visible = true; }); debris.mesh.count = 1;
      compile();
      wolves.forEach((w, i) => { w.mesh.group.visible = was[i]; }); allies.forEach((a, i) => { a.group.visible = was[wolves.length + i]; }); debris.mesh.count = was.at(-1);
    },
    get active() { return B.active; }, get state() { return B; }, get wolves() { return wolves; }, get king() { return king; },
    get rainAmt() { return B.active ? B.rainAmt : 0; }, get raining() { return B.active && B.rainPhase === 'rain'; }, get allies() { return allies; },
    get built() { return built; }, hallRoot: () => hall && hall.root
  };
}
