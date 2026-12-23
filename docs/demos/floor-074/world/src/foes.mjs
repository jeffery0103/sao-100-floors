// The monsters of floor 74 that floors/floor-074/README.md section 4 records: Lizardman Lord and Demonic Servant.
// One skeleton (tools/foes.mjs), poses written as bone rotations, and an AI that announces every blow at least 0.8 s ahead.
// ai_assisted: true, human_reviewed: false
import * as THREE from 'three';
import { halve } from './people.mjs';
import { getSmartGltfLoader } from '../../../../shared/models/rig-loader.js';
import { url } from './assets.mjs';
import { G, NOISE } from './kit.mjs';

const R = Math.PI / 180, clamp = THREE.MathUtils.clamp, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Numbers: level, EXP and Col of the Lizardman Lord are canon (README). Everything else is this project's own and awaits review.
export const KINDS = {
  lizardman: { file: 'lizardman.glb', zh: '蜥蜴人領主', en: 'Lizardman Lord', level: 82, hp: 34000, exp: 8120, col: 1000, radius: .48, height: 2.05, walk: 1.5, run: 4.6, reach: 2.5, sight: 15, body: 'flesh', weak: 1, resist: {}, learns: true },
  servant: { file: 'servant.glb', zh: '惡魔僕從', en: 'Demonic Servant', level: 83, hp: 42000, exp: 7600, col: 900, radius: .46, height: 2.2, walk: 1.2, run: 3.6, reach: 3.0, sight: 13, body: 'armor', weak: 1, resist: { cut: .6, thrust: .45, blunt: 1.6 } },
};
// t: seconds of [announce, strike, recover]; arc in degrees; dmg as a share of the player's full HP
const BLOWS = {
  lizardman: [{ id: 'slash', t: [.85, .22, .75], reach: 2.5, arc: 130, dmg: .085, pose: 'cutA' }, { id: 'back', t: [.8, .22, .8], reach: 2.5, arc: 140, dmg: .085, pose: 'cutB' }, { id: 'fell-crescent', zh: '劍技・Fell Crescent', en: 'Fell Crescent', t: [1.15, .34, 1.35], reach: 3.1, arc: 200, dmg: .16, pose: 'crescent', lunge: 2.4, far: true, glow: 0xff7a3c }],
  servant: [{ id: 'chop', t: [1.0, .24, 1.0], reach: 3.0, arc: 80, dmg: .12, pose: 'chop' }, { id: 'sweep', t: [.95, .28, .95], reach: 3.1, arc: 160, dmg: .10, pose: 'cutA' }, { id: 'vertical-square', zh: '劍技・Vertical Square', en: 'Vertical Square', t: [1.25, .3, .0], reach: 3.1, arc: 90, dmg: .075, pose: 'chop', chain: 3, end: 1.6, far: true, lunge: 1.6, glow: 0x4aa8ff }],
};
// Poses in degrees: bone: [x, y, z]. +x bows forward, +y turns to its left, +z tips to its left. Mirrored bones carry L and R.
const STAND = { spine: [6, 0, 0], chest: [4, 14, 0], neck: [-4, -10, 0], armR: [-22, -8, 14], foreR: [-48, 0, 0], handR: [18, 0, 0], armL: [-34, 18, -16], foreL: [-62, 22, 0], thighL: [-20, 0, 3], calfL: [30, 0, 0], footL: [-10, 0, 0], thighR: [6, 0, -4], calfR: [22, 0, 0], footR: [-26, 0, 0], tail1: [6, 0, 0] };
const POSES = {
  stand: STAND,
  relax: { spine: [3, 0, 0], armR: [-6, 0, 4], foreR: [-22, 0, 0], handR: [52, 0, 0], armL: [-10, 0, -4], foreL: [-30, 0, 0], thighL: [-6, 0, 2], calfL: [12, 0, 0], footL: [-6, 0, 0], thighR: [-2, 0, -2], calfR: [12, 0, 0], footR: [-10, 0, 0] },
  cutA: { ...STAND, chest: [0, -46, 0], spine: [2, -22, 0], neck: [0, 44, 0], armR: [-70, -58, 60], foreR: [-58, 0, 0], handR: [-18, 0, 0] }, cutA2: { ...STAND, chest: [12, 52, 0], spine: [12, 24, 0], neck: [0, -50, 0], armR: [-66, 46, -8], foreR: [-14, 0, 0], handR: [6, 0, 0], thighL: [-38, 0, 3], calfL: [36, 0, 0], thighR: [22, 0, -4] },
  cutB: { ...STAND, chest: [4, 58, 0], spine: [4, 26, 0], neck: [0, -56, 0], armR: [-78, 62, -20], foreR: [-66, 0, 0], handR: [0, 0, 0] }, cutB2: { ...STAND, chest: [8, -40, 0], spine: [8, -18, 0], neck: [0, 38, 0], armR: [-72, -62, 44], foreR: [-10, 0, 0], handR: [0, 0, 0] },
  chop: { ...STAND, chest: [-16, -14, 0], spine: [-10, -8, 0], neck: [12, 14, 0], armR: [-168, -6, 14], foreR: [-62, 0, 0], handR: [-18, 0, 0], armL: [-60, 20, -20] }, chop2: { ...STAND, chest: [30, 12, 0], spine: [24, 6, 0], neck: [-26, -10, 0], armR: [-58, 8, 0], foreR: [-8, 0, 0], handR: [16, 0, 0], thighL: [-46, 0, 3], calfL: [44, 0, 0], thighR: [26, 0, -4] },
  crescent: { ...STAND, hips: [0, -30, 0], chest: [6, -58, 0], spine: [8, -28, 0], neck: [0, 78, 0], armR: [-58, -76, 66], foreR: [-40, 0, 0], handR: [-10, 0, 0], thighL: [-36, 0, 3], calfL: [52, 0, 0], thighR: [-10, 0, -4], calfR: [50, 0, 0] }, crescent2: { ...STAND, hips: [0, 40, 0], chest: [10, 66, 0], spine: [10, 34, 0], neck: [0, -70, 0], armR: [-80, 56, -10], foreR: [-6, 0, 0], handR: [4, 0, 0], thighL: [-44, 0, 3], calfL: [40, 0, 0], thighR: [30, 0, -4] },
  guard: { ...STAND, chest: [10, -26, 0], spine: [10, -12, 0], neck: [-6, 30, 0], armL: [-74, 44, -8], foreL: [-54, 44, 0], armR: [-10, -30, 24], thighL: [-34, 0, 3], calfL: [48, 0, 0], thighR: [0, 0, -4], calfR: [40, 0, 0] },
  hurt: { ...STAND, chest: [-20, 20, 6], spine: [-12, 8, 0], neck: [16, -10, 8], armR: [6, -20, 40], armL: [-10, 10, -44] },
  open: { ...STAND, chest: [22, 0, 8], spine: [20, 0, 0], neck: [24, 0, 0], armR: [-20, 0, 22], foreR: [-14, 0, 0], armL: [-16, 0, -24], foreL: [-16, 0, 0], thighL: [-52, 0, 4], calfL: [84, 0, 0], thighR: [-6, 0, -4], calfR: [74, 0, 0] },
  roar: { ...STAND, chest: [-14, 0, 0], spine: [-10, 0, 0], neck: [-22, 0, 0], jaw: [26, 0, 0], armR: [-30, -30, 48], armL: [-30, 30, -48] },
  fall: { hips: [-84, 0, 10], spine: [-4, 0, 0], neck: [-14, 0, 0], armR: [-30, 0, 60], foreR: [-20, 0, 0], armL: [-20, 0, -62], thighL: [-10, 0, 8], calfL: [20, 0, 0], thighR: [4, 0, -10], calfR: [34, 0, 0] },
};
function foeMaterial(src, kind) { // metal, bone, leather, glow and a scale pattern from the bind position, so no texture is needed
  const m = new THREE.MeshStandardMaterial({ map: halve(src.map) ?? null, normalMap: src.normalMap ?? null, vertexColors: true, roughness: .78, metalness: 0, side: THREE.DoubleSide }); const u = { uFlash: { value: 0 }, uGlow: { value: new THREE.Color(0, 0, 0) }, uGone: { value: 0 }, uAura: { value: kind === 'servant' ? 1 : 0 }, uTime: G.uTime };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _kind; varying float vKind; varying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind=_kind; vBind=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vKind; varying vec3 vBind; uniform float uFlash,uGone,uAura,uTime; uniform vec3 uGlow;\n${NOISE}\nfloat kd;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        kd=floor(vKind+.5); float dis=vn(vBind.xy*9.+vBind.z*7.)*.6+vn(vBind.yz*23.)*.4; if(dis<uGone) discard;
        if(kd==0.){ vec2 q=vec2(atan(vBind.x,vBind.z)*5.2,vBind.y*30.); q.x+=mod(floor(q.y),2.)*.5; vec2 c=fract(q)-.5; float d=length(c*vec2(1.,.82)); diffuseColor.rgb*=mix(1.16,.58,smoothstep(.22,.56,d)); }
        if(kd==5.) diffuseColor.rgb*=.86+.22*vn(vBind.xy*90.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kd==2.?.42:kd==3.?.55:kd==0.?.62:.88;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kd==2.?.72:0.;')
      .replace('#include <emissivemap_fragment>', /* glsl */`if(kd==4.) totalEmissiveRadiance+=diffuseColor.rgb*3.2; float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.6); totalEmissiveRadiance+=uGlow*(rim*1.6+(kd==2.?.55:.06))+vec3(.12,.34,.75)*uAura*rim*(.55+.25*sin(uTime*2.+vBind.y*4.))+vec3(1.,.93,.82)*uFlash*.55; totalEmissiveRadiance+=vec3(.45,.8,1.)*smoothstep(.10,.0,dis-uGone)*step(.001,uGone)*2.2;`); }; m.customProgramCacheKey = () => 'f074-foe' + (src.map ? 't' : ''); return { m, u };
}
const files = new Map();
function template(kind) { if (!files.has(kind)) files.set(kind, fetch(url('models/' + KINDS[kind].file)).then(r => { if (!r.ok) throw Error(`${KINDS[kind].file} ${r.status}`); return r.arrayBuffer(); })); return files.get(kind); }
const shared = {}; // textures of the first copy serve the rest
let serial = 0;
class Foe {
  constructor(kind, at, root, bones, mats, opts) { Object.assign(this, { kind, K: KINDS[kind], id: `${kind}-${++serial}`, home: { x: at.x, z: at.z, y: at.y, yaw: at.yaw ?? 0 }, root, bones, mats, opts }); this.p = { x: at.x, y: at.y, z: at.z }; this.yaw = this.home.yaw; this.max = this.K.hp; this.pose = {}; for (const n in bones) this.pose[n] = [0, 0, 0]; this.reset(); }
  reset() { Object.assign(this, { hp: this.max, state: 'idle', t: 0, blow: null, chain: 0, v: 0, step: 0, hurt: 0, wait: 1, level: 0, seen: [], weak: 0, stagger: 0, gone: 0, dead: false, roam: null, struck: false, side: 0 }); Object.assign(this.p, { x: this.home.x, y: this.home.y, z: this.home.z }); this.yaw = this.home.yaw; this.root.visible = false; this.root.position.set(this.p.x, this.p.y, this.p.z); this.root.rotation.y = this.yaw; }
  get radius() { return this.K.radius; } get alive() { return !this.dead; } get active() { return this.alive && this.state !== 'idle' && this.state !== 'home'; }
  name(en) { return en ? this.K.en : this.K.zh; }
  go(s) { this.state = s; this.t = 0; }
}
/**
 * spots: [{ kind, x, y, z, yaw, tag }]; ctx: { phy, player() -> {x,y,z,alive,safe}, hit(foe, blow), event(name, foe, info), rng }
 */
export async function createFoes(scene, spots, ctx) {
  const list = [], group = new THREE.Group(); group.name = 'foes'; scene.add(group); const loader = getSmartGltfLoader(), rnd = ctx.rng ?? Math.random;
  for (const s of spots) { const g = await new Promise(async (ok, no) => loader.parse((await template(s.kind)).slice(0), '', ok, no)); const root = new THREE.Group(), bones = {}, mats = []; g.scene.traverse(n => { if (n.isBone) { bones[n.name] = n; n.userData.rest = n.quaternion.clone(); n.userData.y = n.position.y; } if (n.isSkinnedMesh) { n.frustumCulled = false; n.receiveShadow = true; const key = s.kind + (n.material.map ? 'map' : ''), src = shared[key] ??= n.material, { m, u } = foeMaterial(src, s.kind); n.material = m; mats.push(u); } }); root.add(g.scene); group.add(root); const f = new Foe(s.kind, s, root, bones, mats, s); list.push(f); }
  const e = new THREE.Euler(), q = new THREE.Quaternion(), D = { x: 0, z: 0 };
  const ease = t => t * t * (3 - 2 * t);
  function shape(f, dt, now) { // blends the pose towards what the state asks for, then adds steps, breath and tail
    let a = POSES.relax, rate = 7; const b = f.blow, moving = f.v; if (f.active) a = POSES.stand; if (f.state === 'windup') { a = POSES[b.pose]; rate = 6.5; } else if (f.state === 'strike') { a = POSES[b.pose + '2']; rate = 26; } else if (f.state === 'recover') { a = f.t < .35 ? POSES[b.pose + '2'] : POSES.stand; rate = 6; } else if (f.state === 'guard') { a = POSES.guard; rate = 12; } else if (f.state === 'roar') a = POSES.roar; else if (f.state === 'open') { a = POSES.open; rate = 9; } if (f.hurt > 0 && f.state !== 'strike') { a = POSES.hurt; rate = 20; } if (f.dead) { a = POSES.fall; rate = 5; }
    f.step += moving * dt * (f.kind === 'servant' ? 2.5 : 2.9); const go = clamp(moving / 1.5, 0, 1), big = clamp(moving / 4, .55, 1.15), S = Math.sin(f.step), C = Math.cos(f.step), breath = Math.sin(now * 1.9 + f.home.x);
    for (const n in f.bones) { const w = a[n] ?? [0, 0, 0], o = f.pose[n]; for (let i = 0; i < 3; i++) o[i] = damp(o[i], w[i], rate, dt); let [x, y, z] = o; if (go > 0 && !f.dead) { const leg = n.endsWith('L') ? S : -S, bend = n.endsWith('L') ? C : -C; if (n.startsWith('thigh')) x = x * (1 - go * .6) - leg * 30 * big * go; else if (n.startsWith('calf')) x = x * (1 - go * .5) + Math.max(0, bend) * 46 * big * go; else if (n.startsWith('foot')) x = x * (1 - go) + leg * 14 * go; else if (n === 'spine') y += S * 6 * go; else if (n === 'chest') y -= S * 5 * go; } if (n === 'chest') x += breath * 1.4; if (n === 'neck') x -= breath * 1.1; if (n.startsWith('tail')) { const k = +n[4]; y += Math.sin(now * 1.7 - k * .8 + f.home.z) * (5 + 6 * go) * k * .55; x += Math.sin(now * 1.1 - k) * 2; } f.bones[n].quaternion.copy(q.setFromEuler(e.set(x * R, y * R, z * R, 'YXZ'))); }
    const hips = f.bones.hips; hips.position.y = damp(hips.position.y, hips.userData.y - (f.dead ? hips.userData.y * .80 : f.state === 'open' ? .30 : f.state === 'guard' ? .12 : f.active ? .07 : .015) + Math.abs(S) * .035 * go, 9, dt);
  }
  function turn(f, yaw, rate, dt) { const d = wrap(yaw - f.yaw); f.yaw += clamp(d, -rate * dt, rate * dt); return Math.abs(d); }
  function walk(f, dir, speed, dt) { f.v = damp(f.v, speed, 8, dt); const o = { x: f.p.x, z: f.p.z }; f.p.x += Math.sin(dir) * f.v * dt; f.p.z += Math.cos(dir) * f.v * dt; settle(f, o); }
  function settle(f, o) { ctx.phy.resolve(f.p, f.radius); for (const g of list) if (g !== f && g.alive) { const dx = f.p.x - g.p.x, dz = f.p.z - g.p.z, d = Math.hypot(dx, dz), m = f.radius + g.radius + .1; if (d < m && d > 1e-4 && Math.abs(f.p.y - g.p.y) < 2) { f.p.x += dx / d * (m - d); f.p.z += dz / d * (m - d); } } const [h] = ctx.phy.ground(f.p.x, f.p.y, f.p.z, f.p.y + .7); if (h > f.p.y - 1.1) f.p.y = h; else { f.p.x = o.x; f.p.z = o.z; } }
  const front = (f, P) => wrap(Math.atan2(P.x - f.p.x, P.z - f.p.z) - f.yaw);
  function choose(f, d) { const all = BLOWS[f.kind], near = all.filter(b => d < b.reach - .25 || b.far && d < b.reach + b.lunge - .3); if (!near.length) return null; return near[Math.floor(rnd() * near.length)]; }
  function think(f, dt, P) {
    f.t += dt; f.wait -= dt; f.hurt = Math.max(0, f.hurt - dt); if (f.weak > 0) { f.weak -= dt; if (f.weak <= 0) ctx.event('weak-end', f); } const dx = P.x - f.p.x, dz = P.z - f.p.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz), level = Math.abs(P.y - f.p.y) < 3.2, far = Math.hypot(f.p.x - f.home.x, f.p.z - f.home.z), leash = f.opts.leash ?? 26; f.dist = d; const canSee = P.alive && !P.safe && level;
    if (f.state !== 'idle' && f.state !== 'home' && (!canSee || far > leash || d > leash)) { f.go('home'); f.blow = null; ctx.event('lost', f); }
    switch (f.state) {
      case 'idle': { f.v = damp(f.v, 0, 8, dt); if (canSee && d < f.K.sight && (d < 5 || Math.abs(front(f, P)) < 1.4)) { f.go('roar'); ctx.event('notice', f); break; } if (f.wait < 0) { f.roam = f.roam ? null : { a: rnd() * 6.28, r: 1.5 + rnd() * (f.opts.roam ?? 4) }; f.wait = 2.5 + rnd() * 4; } if (f.roam) { const tx = f.home.x + Math.sin(f.roam.a) * f.roam.r - f.p.x, tz = f.home.z + Math.cos(f.roam.a) * f.roam.r - f.p.z; if (Math.hypot(tx, tz) > .4) { const a = Math.atan2(tx, tz); turn(f, a, 2.4, dt); walk(f, f.yaw, f.K.walk, dt); } else f.roam = null; } break; }
      case 'roar': turn(f, toP, 5, dt); f.v = damp(f.v, 0, 8, dt); if (f.t > .8) f.go('chase'); break;
      case 'home': { const a = Math.atan2(f.home.x - f.p.x, f.home.z - f.p.z); turn(f, a, 6, dt); walk(f, f.yaw, f.K.run * .8, dt); f.hp = Math.min(f.max, f.hp + f.max * .12 * dt); if (far < 1 || f.t > 14) { if (f.t > 14) { f.p.x = f.home.x; f.p.z = f.home.z; f.p.y = f.home.y; } f.hp = f.max; f.seen = []; f.level = 0; f.go('idle'); } break; }
      case 'chase': { turn(f, toP, 5.5, dt); if (f.wait < 0) { const b = choose(f, d); if (b && Math.abs(front(f, P)) < .7) { f.blow = b; f.chain = b.chain ?? 0; f.go('windup'); ctx.event('windup', f, b); break; } } const want = f.K.reach - .75; if (d > want) walk(f, f.yaw, d > 5 ? f.K.run : f.K.run * .62, dt); else { f.side ||= rnd() < .5 ? 1 : -1; if (d < want - .7) walk(f, f.yaw + Math.PI, f.K.walk, dt); else walk(f, toP + f.side * Math.PI / 2, f.K.walk * .55, dt); if (rnd() < dt * .4) f.side *= -1; } break; }
      case 'windup': { const [a] = f.blow.t; f.v = damp(f.v, 0, 9, dt); if (f.t < a * .72) turn(f, toP, f.blow.far ? 3.4 : 2.6, dt); if (f.t > a * (f.chain < (f.blow.chain ?? 0) ? .55 : 1)) { f.go('strike'); f.struck = false; ctx.event('strike', f, f.blow); } break; }
      case 'strike': { const [, s] = f.blow.t; if (f.blow.lunge) { const o = { x: f.p.x, z: f.p.z }; if (d > 1.35) { f.p.x += Math.sin(f.yaw) * f.blow.lunge / s * dt; f.p.z += Math.cos(f.yaw) * f.blow.lunge / s * dt; settle(f, o); } } if (!f.struck && f.t > s * .3 && level && P.alive && d < f.blow.reach + .35 && Math.abs(front(f, P)) < f.blow.arc * R / 2) { f.struck = true; ctx.hit(f, f.blow); } if (f.t > s) { if (f.chain > 0) { f.chain--; f.go('windup'); ctx.event('windup', f, f.blow); } else f.go('recover'); } break; }
      case 'recover': f.v = damp(f.v, 0, 8, dt); if (f.t > (f.blow.end ?? f.blow.t[2])) { f.blow = null; f.wait = .5 + rnd() * .9; f.go('chase'); } break;
      case 'guard': turn(f, toP, 7, dt); f.v = damp(f.v, 0, 9, dt); if (f.t > .8) { f.wait = .1; f.go('chase'); } break;
      case 'evade': walk(f, toP + f.side * Math.PI / 2, 6.6, dt); turn(f, toP, 9, dt); if (f.t > .32) { f.wait = .05; f.go('chase'); } break;
      case 'open': f.v = damp(f.v, 0, 8, dt); if (f.t > 2.6) f.go('chase'); break;
    }
  }
  const api = {
    list, group, blows: BLOWS, kinds: KINDS,
    /** A swing at a foe: `how` is cut, thrust or blunt; `tag` names the move, which the Lizardman Lord learns. Returns what happened. */
    strike(f, { dmg, how, tag, heavy, chance = rnd() }) {
      if (!f.alive) return null; if (f.state === 'idle' || f.state === 'home') { f.go('chase'); f.wait = .6; ctx.event('notice', f); }
      let out = 'hit', k = f.K.resist[how] ?? 1; if (f.weak > 0) k *= 2;
      if (f.K.learns && tag && f.lastSerial !== tag.serial) { f.lastSerial = tag.serial; const same = f.seen.at(-1) === tag.id; f.seen.push(tag.id); if (same) f.level = Math.min(2, f.level + 1); else { const was = f.level; f.level = 0; if (was === 2 || new Set(f.seen.slice(-3)).size === 3 && f.seen.length >= 3) { if (f.weak <= 0) { f.weak = 4; f.blow = null; f.go('open'); ctx.event('weak', f); } f.seen = [tag.id]; } } if (same) ctx.event('learn', f, f.level); f.reply = f.weak > 0 ? 'hit' : f.level === 1 ? 'guard' : f.level === 2 ? 'evade' : 'hit'; }
      if (f.K.learns && f.weak <= 0 && f.reply === 'guard' && f.state !== 'strike') { out = 'guard'; k *= .2; f.blow = null; f.go('guard'); } else if (f.K.learns && f.weak <= 0 && f.reply === 'evade' && f.state !== 'strike') { f.side = rnd() < .5 ? 1 : -1; f.blow = null; if (f.state !== 'evade') f.go('evade'); ctx.event('evade', f); return { out: 'evade', dmg: 0 }; }
      const n = Math.max(1, Math.round(dmg * k)); f.hp -= n; if (out === 'hit') { f.hurt = heavy ? .28 : .12; f.stagger += heavy ? 2 : 1; if (heavy && f.stagger >= 6 && f.state !== 'strike') { f.stagger = 0; f.blow = null; f.go('open'); f.t = 1.4; } }
      if (f.opts.yields && f.hp <= f.max * f.opts.yields && !f.yielded) { f.yielded = true; f.hp = Math.max(f.hp, f.max * f.opts.yields * .5); ctx.event('yield', f); }
      if (f.hp <= 0) { f.hp = 0; f.dead = true; f.go('dead'); f.blow = null; f.again = 38; ctx.event('down', f); } return { out: f.dead ? 'kill' : out, dmg: n, weak: f.weak > 0, k };
    },
    push(f, dir, m) { const o = { x: f.p.x, z: f.p.z }; f.p.x += Math.sin(dir) * m; f.p.z += Math.cos(dir) * m; settle(f, o); },
    calm() { for (const f of list) if (f.active) { f.blow = null; f.go('home'); } },
    dismiss(f) { f.dead = true; f.go('dead'); f.t = 9; f.again = 60; f.root.visible = false; },
    update(dt, now, shown) { const P = ctx.player(); for (const f of list) { const d = Math.hypot(P.x - f.p.x, P.z - f.p.z), near = d < 70 && Math.abs(P.y - f.p.y) < 30; f.root.visible = near && f.gone < 1 && shown !== false; if (f.dead) { f.t += dt; f.again -= dt; if (f.t > 1.1) f.gone = clamp((f.t - 1.1) / .9, 0, 1); if (f.again <= 0 && d > 18) { f.reset(); f.gone = 0; f.yielded = false; } } else if (near) think(f, dt, P); else if (f.active) { f.go('home'); continue; } if (!near) continue; shape(f, dt, now); f.root.position.set(f.p.x, f.p.y, f.p.z); f.root.rotation.y = f.yaw; const w = f.state === 'windup' ? clamp(f.t / f.blow.t[0], 0, 1) : f.state === 'strike' ? 1 : 0; for (const u of f.mats) { u.uFlash.value = f.hurt > 0 ? clamp(f.hurt * 6, 0, .6) : 0; u.uGone.value = f.gone; const g = f.weak > 0 ? [1.1, .75, .1] : null, c = f.blow?.glow; if (g) u.uGlow.value.setRGB(...g).multiplyScalar(.6 + .4 * Math.sin(now * 9)); else if (w) u.uGlow.value.set(c ?? 0xffb060).multiplyScalar(w * (c ? 1.3 : .35)); else u.uGlow.value.setRGB(0, 0, 0); } } },
    dispose() { group.removeFromParent(); },
  }; return api;
}
