// 沼澤鱷、鱷魚侍衛、濕地蛙兵與鱷魚王琦利克。部位由 assets/bake-creatures.py 雕塑，動作由姿勢函式每幀計算。+Z 是正前方。
import * as THREE from 'three';
import { loadParts, sculptMat, spineMesh, eyePair, limb, disposeCreature } from './sculpted.js';

const G = await loadParts(new URL('./assets/creatures.glb', import.meta.url).href);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .05, ...o });
const S = new THREE.SphereGeometry(1, 18, 12), C = new THREE.CylinderGeometry(.75, 1, 1, 9); S.userData.shared = C.userData.shared = true;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp;
function part(parent, geo, mat, p, s, r = [0, 0, 0]) { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.scale.set(...s); m.rotation.set(...r); m.castShadow = true; parent.add(m); return m; }
function put(parent, name, mat, p = [0, 0, 0], s = 1, r = [0, 0, 0]) { return part(parent, G[name], mat, p, [s, s, s], r); }
function bone(parent, name, mat, len, r = 1) { const m = put(parent, name, mat); m.scale.set(r, 1, r); m.userData.len = len; return m; }
const share = m => { m.userData.shared = true; return m; };
const HIDE = [0xffffff, 0xf4e2c4, 0xd2e6d2].map(tint => share(sculptMat({ micro: 'scale', bump: .016, rep: 1.5, wet: .0, tint }))), KING = share(sculptMat({ micro: 'scale', bump: .016, rep: 1.3, wet: .06 })), KLEG = share(sculptMat({ micro: 'scale', bump: .016, rep: 1.3, wet: .06, tint: 0x9db59a })), FROG = [0xffffff, 0xf6e0a8, 0xbfe0c8].map(tint => share(sculptMat({ bump: .006, rep: 3, wet: .12, tint }))), GEAR = share(sculptMat({ bump: .006, rep: 2.2, metal: .5 })), GOLD = share(sculptMat({ bump: .005, rep: 3, metal: .6 })), CLOTH = share(sculptMat({ bump: .004, rep: 5, side: THREE.DoubleSide })), IRON = share(std(0x6d5a4a, { metalness: .5, roughness: .5 }));
const GULLET = share(std(0x6a2f2b, { roughness: .4 }));
const LINK = new THREE.TorusGeometry(.062, .019, 7, 14).scale(1, 1.45, 1); LINK.userData.shared = true;

/** 鱷魚頭：關節在原點，吻部朝 +Z，長度約 1.6 */
function crocHead(mat, kind) {
  const g = new THREE.Group(), king = kind === 'king', upper = put(g, kind + '_upper', mat), jaw = put(g, kind + '_jaw', mat);
  upper.add(eyePair([-1, 1].map(k => [[k * .278, .275, .243], .066, [k * .88, .12, .5]]), king ? { iris: '#ffb01e', rim: '#a02c06', glow: 1.5 } : { glow: .55 }));
  part(g, S, GULLET, [0, .0, .08], [.31, .17, .27]);
  if (king) put(upper, 'king_gold', GOLD, [0, .315, -.03], 1, [-.02, 0, .03]);
  return { group: g, set(open) { jaw.rotation.x = open * .72; upper.rotation.x = -open * .36; } };
}

/** 四足鱷魚。king=true 是守層 Boss */
function quadruped({ king = false } = {}) {
  const g = new THREE.Group(), N = 30, kind = king ? 'king' : 'croc', pick = Math.random() * 3 | 0, mat = king ? KING : HIDE[pick], leg = king ? KLEG : HIDE[pick], { mesh, P, S: spine } = spineMesh(G[kind + '_body'], { micro: 'scale', bump: .016, rep: king ? 1.3 : 1.5, wet: king ? .06 : 0, tint: mat.color }); g.add(mesh);
  const head = crocHead(mat, kind); g.add(head.group);
  const legs = []; for (const k of [-1, 1]) for (const f of [1, 0]) { const r = (king ? 1.12 : 1) * (f ? .92 : 1.08), m = [bone(g, 'leg_a', leg, .52, r), bone(g, 'leg_b', leg, .42, r)], foot = put(g, 'claw_foot', leg, [0, 0, 0], king ? 1.15 : 1); legs.push({ k, f, m, foot }); }
  let chain = null, hang = null; if (king) { // 半截鐵鍊：繞頸一圈，斷端垂下
    chain = new THREE.InstancedMesh(LINK, IRON, 30); hang = new THREE.InstancedMesh(LINK, IRON, 8); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), one = v3(1, 1, 1);
    for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; Q.setFromAxisAngle(v3(0, 0, 1), Math.atan2(Math.cos(a) * .37, -Math.sin(a) * .47) - Math.PI / 2).multiply(T.setFromAxisAngle(v3(0, 1, 0), i % 2 ? 1.35 : .2)); chain.setMatrixAt(i, M.compose(v3(Math.cos(a) * .47, Math.sin(a) * .37, Math.cos(a * 2) * .03), Q, one)); }
    for (let i = 0; i < 8; i++) hang.setMatrixAt(i, M.compose(v3(0, -i * .13, 0), Q.setFromAxisAngle(v3(0, 1, 0), i % 2 * 1.5), i === 7 ? v3(1.15, .8, 1.3) : one));
    hang.position.set(.36, -.26, 0); chain.add(hang); chain.castShadow = hang.castShadow = true; chain.frustumCulled = hang.frustumCulled = false; g.add(chain); }
  let walk = 0; const scale = king ? 2.55 : 1.15, L = 5.4 / N; spine.set(1.5, L, 0, 0); g.scale.setScalar(scale);
  const state = { mode: '', coil: 0, bite: 0, tail: 0, side: 1, stun: 0, roll: 0 }, hip = v3(), foot = v3(), kn = v3();
  return { group: g, state, height: king ? 3.4 : 1.4, scale, dispose: () => disposeCreature(g),
    pose(t, { tell = 0, strike = 0, dead = 0, speed = 0, swim = 0, dt = 1 / 60, coil = 0, tail = 0, bite = 0, stun = 0, side = 1, roll = 0 } = {}) {
      const open = Math.max(tell * .85, bite > 0 ? Math.max(0, 1 - bite * 2.6) : 0, stun * .4 * (1 + Math.sin(t * 7)) / 2, dead * .3, king ? .07 + Math.sin(t * 1.7) * .035 : 0) * (strike > .55 ? .1 : 1), rear = Math.max(tell, coil * (tail ? 0 : 1)) * .5; walk += speed * dt * (king ? 3.4 : 7);
      const lift = swim ? 0 : .02 + Math.min(1, speed) * .05, sway = .05 + Math.min(1, speed) * (swim ? .2 : .11); let x = 0, z = 1.5, y = 0, a = Math.sin(walk) * sway * .5; const curl = (tail > 0 ? lerp(-.13, .25, tail) : -coil * .13 * (state.mode === 'tail' ? 1 : 0)) * side;
      a += (tail > 0 ? lerp(.25, -.35, tail) : coil * .25 * (state.mode === 'tail' ? 1 : 0)) * side;
      for (let i = 0; i <= N; i++) { const k = i / N; if (i) { a += Math.sin(walk - k * 5.5 + .8) * sway * (.25 + k * 1.1) * .32 + (k > .36 ? curl * (1.15 - k * .5) : 0) + Math.sin(t * 1.3 - k * 4) * .006; x -= Math.sin(a) * L; z -= Math.cos(a) * L; } y = lift + (k < .4 ? (1 - k / .4) * rear * .55 : 0) - (k > .45 && !swim ? (k - .45) * .55 * (1 - Math.abs(curl) * 3) : 0) + (k > .5 ? Math.max(0, coil) * (state.mode === 'tail' ? (k - .5) * .9 : 0) : 0); P[i].set(x, y, z, a); }
      const ox = P[7].x, spin = dead * Math.PI * .92 + roll * Math.PI * 2; for (const p of P) p.x -= ox; spine.z = spin; spine.w = Math.sin(t * 1.7) * .012;
      const h0 = P[0]; head.group.position.set(h0.x, h0.y + .53 + rear * .12, h0.z - .05 + strike * .35 + (bite > 0 ? Math.sin(Math.min(1, bite * 1.4) * Math.PI) * .75 : 0)); head.group.rotation.set(-rear * .55 + (bite > .2 ? .18 : 0) + stun * .25, h0.w * .5 + Math.sin(t * .8) * .06 * (1 - tell) + stun * Math.sin(t * 5) * .2, spin, 'YXZ'); head.set(open);
      if (chain) { const c = P[2]; chain.position.set(c.x, c.y + .5, c.z); chain.rotation.set(-rear * .3, c.w, spin, 'YXZ'); hang.rotation.set(Math.sin(t * 1.9) * .12 + rear * .4, 0, -c.w - Math.sin(walk) * .3 * Math.min(1, speed)); }
      for (const l of legs) { const b = P[l.f ? 5 : 12], ph = walk + (l.k > 0 ? 0 : Math.PI) + (l.f ? 0 : Math.PI), sw = Math.sin(ph) * Math.min(1, speed) * .3, up = Math.max(0, Math.cos(ph)) * Math.min(1, speed) * .16; hip.set(b.x + l.k * .42, b.y + .46, b.z); foot.set(b.x + l.k * (.82 + (swim ? .1 : 0)), swim ? .22 : up, b.z + (l.f ? .2 : -.02) + sw - (swim ? .35 : 0)); kn.set(b.x + l.k * .86, (hip.y + foot.y) / 2 + .16, b.z - (l.f ? .12 : -.14) + sw * .5); if (dead) { foot.y = lerp(foot.y, 1.05, dead); kn.y = lerp(kn.y, .95, dead); }
        l.foot.position.copy(foot); l.foot.rotation.set(up * 1.6 + (swim ? .9 : 0), l.k * .35, 0); foot.y += .13; limb(l.m[0], hip, kn); limb(l.m[1], kn, foot); }
    } };
}
export const createCroc = () => quadruped();
export const createQilike = () => quadruped({ king: true });

/** 鱷魚侍衛：直立、鐵胸甲、長戟與木盾 */
export function createGuard() {
  const g = new THREE.Group(), body = new THREE.Group(), hide = HIDE[Math.random() * 3 | 0]; g.add(body); put(body, 'g_torso', hide); put(body, 'g_armor', GEAR); const cloth = put(body, 'g_cloth', CLOTH);
  const tail = new THREE.Group(); tail.position.set(0, .95, -.22); body.add(tail); put(tail, 'g_tail', hide); const head = crocHead(hide, 'croc'); head.group.scale.setScalar(.82); body.add(head.group);
  const legs = [-1, 1].map(k => ({ k, m: [bone(g, 'g_thigh', hide, .6), bone(g, 'g_shin', hide, .55)], f: put(g, 'claw_foot', hide, [0, 0, 0], .95) })), arms = [-1, 1].map(() => [bone(body, 'g_arm', hide, .42), bone(body, 'g_fore', hide, .42)]);
  const hal = new THREE.Group(); body.add(hal); put(hal, 'g_halberd', GEAR); put(hal, 'fist', hide, [0, 0, 0], 1.25, [Math.PI / 2, 0, 0]); const sh = new THREE.Group(); body.add(sh); put(sh, 'g_shield', GEAR); let walk = 0; const hip = v3(), f = v3(), kn = v3(), s = v3(), e = v3(), h = v3();
  g.scale.setScalar(1.12);
  return { group: g, height: 2.9, dispose: () => disposeCreature(g), pose(t, { tell = 0, strike = 0, dead = 0, speed = 0, dt = 1 / 60 } = {}) {
    walk += speed * dt * 8; const bob = Math.abs(Math.sin(walk)) * .05 * speed; body.position.set(0, bob - dead * .72, 0); body.rotation.set(-tell * .16 + strike * .3 + dead * -1.35, -tell * .5 + strike * .5, 0); tail.rotation.y = Math.sin(t * 1.8) * .22 - strike * .5; cloth.rotation.x = Math.sin(walk) * .05 * speed; head.group.position.set(0, 2.28, .16); head.group.rotation.set(.12 + tell * .1, tell * .4 - strike * .4 + Math.sin(t * .7) * .12, 0); head.set(Math.max(tell * .5, strike * .7, .08 + Math.sin(t * 1.4) * .04));
    legs.forEach(l => { const ph = walk + (l.k > 0 ? 0 : Math.PI), up = Math.max(0, Math.cos(ph)) * .16 * speed; hip.set(l.k * .22, .98 - dead * .6, 0); f.set(l.k * .27, up, Math.sin(ph) * .36 * speed + dead * .7); l.f.position.set(f.x, f.y, f.z + .02); l.f.rotation.set(up, l.k * .18, 0); f.y += .16; kn.set(l.k * .3, (hip.y + f.y) / 2 + .04, (hip.z + f.z) / 2 + .2); limb(l.m[0], hip, kn); limb(l.m[1], kn, f); });
    const hy = 1.42 + tell * .7 - strike * .5, hz = .42 - tell * .3 + strike * .65; hal.position.set(.56, hy, hz); hal.rotation.set(-1.05 + tell * -.45 + strike * 1.35, strike * .35, 0); sh.position.set(-.58, 1.48, .5 - strike * .3); sh.rotation.set(0, -.35, 0);
    arms.forEach((a, i) => { const k = i ? 1 : -1; if (i) h.set(.56, hy, hz); else h.set(-.56, 1.46, .4 - strike * .3); s.set(k * .5, 1.95, 0); e.copy(s).lerp(h, .5); e.x += k * .14; e.y -= .12; e.z -= .12; limb(a[0], s, e); limb(a[1], e, h); });
  } };
}

/** 濕地蛙兵：蹲伏跳躍，手持魚叉與荷葉盾 */
export function createFrog() {
  const g = new THREE.Group(), body = new THREE.Group(), sk = FROG[Math.random() * 3 | 0]; g.add(body); put(body, 'f_body', sk); const throat = part(body, S, std(0xb5aa7c, { roughness: .35 }), [0, .91, .3], [.24, .16, .2]);
  body.add(eyePair([-1, 1].map(k => [[k * .272, 1.315, .25], .104, [k * .6, .08, .9]]), { iris: '#e8a92c', rim: '#6a3c0c', flat: true, glow: .25 }));
  const legs = [-1, 1].map(k => ({ k, m: [bone(g, 'f_thigh', sk, .5), bone(g, 'f_shin', sk, .55)], f: put(g, 'f_foot', sk) })), arms = [-1, 1].map(() => [bone(body, 'f_arm', sk, .3), bone(body, 'f_fore', sk, .3)]);
  const fork = new THREE.Group(); body.add(fork); put(fork, 'f_trident', GEAR); put(fork, 'f_fist', sk, [0, 0, 0], .95, [Math.PI / 2, 0, 0]); const pad = put(body, 'f_pad', CLOTH), hip = v3(), f = v3(), kn = v3(), s = v3(), m = v3(), h = v3(), e = v3(); let walk = 0; g.scale.setScalar(1.2);
  return { group: g, height: 1.9, dispose: () => disposeCreature(g), pose(t, { tell = 0, strike = 0, dead = 0, speed = 0, dt = 1 / 60 } = {}) {
    walk += speed * dt * 7; const hop = Math.abs(Math.sin(walk)) * .4 * speed + Math.sin(Math.min(1, strike) * Math.PI / 2) * .55, crouch = tell * .26; body.position.set(0, hop - crouch - dead * .4, 0); body.rotation.set(-tell * .2 + strike * .4, 0, dead * 2.8); throat.scale.setScalar(.21 + Math.max(0, Math.sin(t * 5)) * .035 + tell * .09);
    legs.forEach(l => { hip.set(l.k * .3, .55 + hop - crouch, -.1); f.set(l.k * .48, .02 + hop * .7, .12 - hop * .8); kn.set(l.k * (.68 - hop * .3), .62 + hop * .55 - crouch * .3, .3 - hop * .7); l.f.position.copy(f); l.f.rotation.set(hop, l.k * .4, 0); f.y += .1; limb(l.m[0], hip, kn); limb(l.m[1], kn, f); });
    h.set(.5, .86 + tell * .28, .28 - tell * .35 + strike * .75); fork.position.copy(h); fork.rotation.set(-.5 + tell * .35 + strike * .55, 0, 0); pad.position.set(-.5, .8, .5); pad.rotation.set(-.15, -.35, 0);
    arms.forEach((a, i) => { const k = i ? 1 : -1; if (i) e.copy(h); else e.set(-.48, .8, .42); s.set(k * .36, .88, .1); m.copy(s).lerp(e, .5); m.x += k * .12; m.y -= .1; m.z -= .04; limb(a[0], s, m); limb(a[1], m, e); });
  } };
}

/** 鎮民：斗笠、蓑衣色長外套、圍巾 */
export function createTownsfolk({ coat, hat, scarf, short }) {
  const g = new THREE.Group(), cm = std(coat, { roughness: .9, metalness: 0 }), skin = std(0xc9966f, { roughness: .7, metalness: 0 }), sm = std(scarf, { roughness: .9, metalness: 0 }), dk = std(0x2a2620, { roughness: .8 }), straw = std(hat, { roughness: 1, side: THREE.DoubleSide }), L = p => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), 18);
  for (const k of [-1, 1]) { part(g, C, dk, [k * .12, .42, 0], [.095, .84, .095], [Math.PI, 0, 0]); part(g, S, dk, [k * .12, .07, .06], [.09, .08, .17]); }
  const torso = new THREE.Group(); g.add(torso); part(torso, L([[.33, .52], [.27, .8], [.2, .98], [.23, 1.2], [.25, 1.36], [.16, 1.48], [.07, 1.52]]), cm, [0, 0, 0], [1, 1, .74]); part(torso, L([[.205, .95], [.217, .98], [.217, 1.04], [.205, 1.07]]), sm, [0, 0, 0], [1.05, 1, .8]);
  const arms = [-1, 1].map(k => { const a = new THREE.Group(); a.position.set(k * .26, 1.38, 0); part(a, S, cm, [0, 0, 0], [.1, .1, .1]); part(a, C, cm, [k * .03, -.17, 0], [.085, .36, .085], [Math.PI, 0, k * .1]); part(a, C, cm, [k * .05, -.44, .05], [.075, .32, .075], [Math.PI - .3, 0, 0]); part(a, S, skin, [k * .05, -.62, .1], [.06, .08, .06]); torso.add(a); return a; });
  part(torso, L([[.34, 1.16], [.3, 1.3], [.2, 1.46], [.1, 1.53]]), std(0x8a8148, { roughness: 1, side: THREE.DoubleSide }), [0, 0, 0], [1, 1, .82]); part(torso, new THREE.TorusGeometry(.11, .05, 8, 16), sm, [0, 1.52, .01], [1.1, 1, 1.2], [1.4, 0, 0]);
  const head = new THREE.Group(); head.position.y = 1.68; torso.add(head); part(head, S, skin, [0, 0, 0], [.118, .15, .13]); part(head, S, skin, [0, -.02, .13], [.022, .035, .03]); for (const k of [-1, 1]) part(head, S, dk, [k * .045, .015, .118], [.016, .016, .012]); part(head, S, dk, [0, .03, -.035], [.128, .145, .12]); part(head, L([[.4, .03], [.3, .1], [.16, .2], [.02, .3], [0, .3]]), straw, [0, 0, 0], [1, 1, 1]);
  if (short) { g.scale.set(1.12, .86, 1.12); part(head, S, std(0x6e5236, { roughness: 1 }), [0, -.13, .07], [.1, .13, .08]); }
  return { group: g, pose(t, talk) { torso.position.y = Math.sin(t * 1.5) * .008; head.rotation.y = Math.sin(t * .4) * .25 * (1 - talk); arms[1].rotation.x = -.1 - talk * (.75 + Math.sin(t * 4) * .15); arms[0].rotation.x = Math.sin(t * .9) * .04; } };
}
