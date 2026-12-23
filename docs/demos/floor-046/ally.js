// 第 46 層｜盾衛隊友：共用庫 npc_kob_shield_guard.glb（相對路徑引用，不複製檔案）＋ 共用載入器的 11 骨步態。
// 模型本身沒有盾，這裡用木板條在程式裡組一面樸素木盾。
// 分工：盾衛只負責吸引與格擋，不對贔屓造成傷害；Phase 2 只聽玩家喊的燈籠，不會自己猜。
import * as THREE from 'three';
import { loadModelFromUrl } from '../../shared/models/rig-loader.js';
import { PLATFORM, COURT, pondSdf, pushOutOfPond, pushOutOfRects } from './config.js';

export const ALLY_MODEL_URL = '../../shared/models/npcs/npc_kob_shield_guard.glb';
const R = 0.4, POND_M = 0.35;                         // 身體半徑、離池岸的餘裕
const DASH = 18, EVADE = 12, RUN = 7.6, WALK = 2.6;   // m/s；DASH 只用在聽到喊位後衝向燈籠
const HOME = new THREE.Vector3(0, 0, -24.2);          // Phase 2 待命點：平台中央靠池側，到兩端燈籠一樣遠
const FALL_SEC = 6, FALL_HP = 60, REGEN = 2;          // 倒下 6 秒後以 60% HP 站起來；沒有威脅時每秒回 2%
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const lerpAngle = (a, b, t) => a + (((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * t;

// 盾衛在燈籠前的站位：燈籠與池岸之間（離燈籠柱心 1.3 m）
export const guardSpot = (l) => l.pos.clone().addScaledVector(l.normal, -1.3).setY(0);

function buildShield() { // 五片直木板沿弧面排開、兩道橫木與鐵皮窄箍；高 1.25 m、寬約 0.8 m，+Z 為盾面
  const g = new THREE.Group(); g.name = 'ally-wood-shield';
  const tl = new THREE.TextureLoader();
  const map = (k, srgb) => { const t = tl.load(`./textures/door_wood_${k}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.3, 1.1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const wood = new THREE.MeshStandardMaterial({ map: map('diff', true), normalMap: map('nor'), roughnessMap: map('rough'), roughness: 1, metalness: 0, color: 0xd9c3a2 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x5b5a56, roughness: 0.55, metalness: 0.75 });
  const arc = 1.0, hs = [1.13, 1.22, 1.25, 1.22, 1.13], at = (i) => { const a = (i - 2) * 0.158 / arc; return [Math.sin(a) * arc, (Math.cos(a) - 1) * arc, a]; };
  const add = (geo, mat, i, y, dz) => { const [x, z, a] = at(i); const m = new THREE.Mesh(geo, mat); m.position.set(x + Math.sin(a) * dz, y, z + Math.cos(a) * dz); m.rotation.y = a; m.castShadow = m.receiveShadow = true; g.add(m); };
  const strap = new THREE.BoxGeometry(0.162, 0.05, 0.012), batten = new THREE.BoxGeometry(0.162, 0.08, 0.03);
  hs.forEach((h, i) => {
    add(new THREE.BoxGeometry(0.154, h, 0.036), wood, i, 0, 0);
    for (const y of [-0.4, 0.4]) { add(strap, iron, i, y, 0.022); add(batten, wood, i, y, -0.032); }
  });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 10), wood); grip.position.set(0, 0, -0.075); g.add(grip);
  return g;
}

export async function createAlly({ scene, world, player, boss }) {
  const rig = await loadModelFromUrl(ALLY_MODEL_URL, { targetHeight: 1.8, role: 'npc_male' });
  if (!rig || !rig.bones) throw new Error('共用盾衛模型載入失敗：' + ALLY_MODEL_URL);
  const group = new THREE.Group(); group.name = 'ally'; const body = new THREE.Group(); body.add(rig.group); group.add(body); scene.add(group);
  const shield = buildShield(); body.add(shield);

  const A = {
    group, body, shield, pos: V(1.8, 0, 39.4), yaw: Math.PI, hp: 100, maxHp: 100, guard: false, guardK: 0, dead: false, fallen: 0, stun: 0, down: 0, side: 'out',
    knock: V(), speed: 0, hitT: 0, order: -1, orderBites: 0, onPlat: false, lastResult: '', blocks: 0,
    forward() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); },
    get busy() { return this.fallen > 0 || this.stun > 0 || this.down > 0; },
    // 玩家喊位。只收 Phase 2；倒地時喊不動
    call(i) { if (this.fallen > 0 || this.stun > 0) return false; this.order = i; this.orderBites = boss.p2.bites; return true; },
    holdsLantern(i) { // 站定在第 i 座燈籠前、盾已舉起、面向池
      if (this.busy || this.order !== i || this.guardK < 0.6) return false;
      const l = world.lanterns[i]; if (flat(this.pos, guardSpot(l)) > 0.9) return false;
      const to = V(l.water.x - this.pos.x, 0, l.water.z - this.pos.z).normalize(); return this.forward().dot(to) > 0.5;
    },
    takeHit({ dmg, block = null, src, knock = 0, down = 0 }) {
      if (this.fallen > 0 || this.stun > 0) return 'dodged';
      const to = V(src.x - this.pos.x, 0, src.z - this.pos.z).normalize(), away = to.clone().negate();
      const ok = block !== null && this.guardK > 0.5 && this.down <= 0 && this.forward().dot(to) > 0.3;
      if (ok) { this.hp -= block; this.blocks++; this.hitT = 0.3; this.knock.copy(away).multiplyScalar(knock ? Math.min(knock, 3) : 0.15); this.lastResult = 'blocked'; }
      else { this.hp -= dmg; this.hitT = 0.45; this.knock.copy(away).multiplyScalar(knock); this.down = Math.max(this.down, down); this.lastResult = 'hit'; }
      if (this.hp <= 0) { this.hp = 0; this.fallen = FALL_SEC; this.order = -1; }
      return this.lastResult;
    },
    place(x, z) { this.pos.set(x, 0, z); this.side = 'in'; this.onPlat = true; this.order = -1; this.knock.set(0, 0, 0); route = null; },
  };

  // ---------- 找路：固定節點＋直線可通行檢查（池、燈籠、殿、孤石、水渠、南牆大門） ----------
  const rects = [...world.courtRects, world.hallRect];
  function open(x, z, m) {
    if (pondSdf(x, z) < R + POND_M - 0.05) return false;
    if (Math.abs(z - COURT.zS) < 0.9 + m && Math.abs(x) > 1.9) return false;
    for (const c of world.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + m) return false;
    for (const c of world.extraColliders) if (Math.hypot(x - c.x, z - c.z) < c.r + m) return false;
    for (const r of rects) if (x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m) return false;
    return true;
  }
  function clear(a, b) {
    const L = flat(a, b), n = Math.ceil(L / 0.3);
    for (let i = 0; i <= n; i++) { const s = (i / Math.max(n, 1)) * L; if (s < 0.5 || L - s < 0.5) continue; const k = i / n; if (!open(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, R + 0.02)) return false; }
    return true;
  }
  const nodes = [[0, 29], [0, 23.7], [-9, 23.5], [-18, 23.2], [9.5, 23.5], [18.5, 23.5], [0, -24.2], [0, -29]];
  for (const s of [-1, 1]) nodes.push([s * 24.2, 21.5], [s * 24.4, 5], [s * 22.95, -4], [s * 22.95, -20.7], [s * 18, -24.2], [s * 27, -24], [s * 21, -30], [s * 10, -29], [s * 17, -36]);
  for (let i = 1; i < 5; i++) { const x = world.lanterns[i].pos.x; for (const s of [-1, 1]) nodes.push([x + s * 2.2, -24.2], [x + s * 2.0, -20.95]); }
  const N = nodes.map(([x, z]) => V(x, 0, z)); let links = null, linkKey = -1;
  function buildLinks() { linkKey = world.extraColliders.length; links = N.map((a, i) => N.map((b, j) => (i !== j && clear(a, b) ? flat(a, b) : 0))); }
  let route = null, routeGoal = V(), routeT = 0;
  function findRoute(goal) {
    if (clear(A.pos, goal)) return [goal.clone()];
    if (linkKey !== world.extraColliders.length) buildLinks();
    const n = N.length, D = N.map((p) => (clear(A.pos, p) ? flat(A.pos, p) : Infinity)), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
    for (;;) { let u = -1; for (let i = 0; i < n; i++) if (!done[i] && D[i] < Infinity && (u < 0 || D[i] < D[u])) u = i; if (u < 0) break; done[u] = true; for (let j = 0; j < n; j++) if (links[u][j] && D[u] + links[u][j] < D[j]) { D[j] = D[u] + links[u][j]; prev[j] = u; } }
    let best = -1, bd = Infinity; for (let i = 0; i < n; i++) if (D[i] + flat(N[i], goal) < bd && clear(N[i], goal)) { bd = D[i] + flat(N[i], goal); best = i; }
    if (best < 0) return [goal.clone()];
    const out = [goal.clone()]; for (let i = best; i >= 0; i = prev[i]) out.unshift(N[i].clone()); return out;
  }
  function moveTo(goal, vmax, dt) { // 回傳剩餘直線距離
    routeT -= dt; if (!route || routeT <= 0 || flat(routeGoal, goal) > 0.6) { route = findRoute(goal); routeGoal.copy(goal); routeT = 0.35; }
    while (route.length > 1 && flat(A.pos, route[0]) < 0.45) route.shift();
    const last = route.length === 1, d = flat(A.pos, route[0]); if (last && d < 0.08) { A.speed = 0; return d; }
    A.speed += (vmax - A.speed) * Math.min(1, dt * 14); let v = A.speed; if (last) v = Math.min(v, Math.max(1.2, d * 12));
    const st = Math.min(v * dt, d); A.pos.x += ((route[0].x - A.pos.x) / Math.max(d, 1e-4)) * st; A.pos.z += ((route[0].z - A.pos.z) / Math.max(d, 1e-4)) * st;
    A.face = Math.atan2(route[0].x - A.pos.x, route[0].z - A.pos.z); A.moved = v; return flat(A.pos, goal);
  }

  function collide(ctx) {
    const p = A.pos;
    const circle = (c, r) => { const ox = p.x - c.x, oz = p.z - c.z, d = Math.hypot(ox, oz), m = r + R; if (d < m) { const k = m / Math.max(d, 1e-4); p.x = c.x + (d < 1e-4 ? m : ox * k); p.z = c.z + oz * k; } };
    for (let it = 0; it < 2; it++) {
      for (const c of boss.colliders()) circle(c, c.r);
      for (const c of world.extraColliders) circle(c, c.r);
      if (!A.guard && !player.up) circle(player.pos, 0.35);                              // 跟玩家互讓；舉盾時站穩不讓位（改由玩家繞開）
      if (A.onPlat) {
        p.x = THREE.MathUtils.clamp(p.x, -PLATFORM.halfW + R, PLATFORM.halfW - R); p.z = THREE.MathUtils.clamp(p.z, PLATFORM.zNorth + R, PLATFORM.zSouth - R);
        const h = world.hallRect;
        if (p.x > h.x0 - R && p.x < h.x1 + R && p.z > h.z0 - R && p.z < h.z1 + R) { const dl = p.x - (h.x0 - R), dr = (h.x1 + R) - p.x, db = (h.z1 + R) - p.z, m = Math.min(dl, dr, db); if (m === dl) p.x = h.x0 - R; else if (m === dr) p.x = h.x1 + R; else p.z = h.z1 + R; }
        pushOutOfRects(p, world.galleryRects, R);
      } else ctx.courtClamp(p, R, A);
      for (const c of world.circles) circle(c, c.r);
      pushOutOfPond(p, POND_M + R);
    }
    if (!A.onPlat && A.side === 'in' && p.z < PLATFORM.zSouth - 0.5 && Math.abs(p.x) < PLATFORM.halfW - 0.5) A.onPlat = true;
  }

  // ---------- 判斷該站哪裡 ----------
  const okSpot = (q) => Math.abs(q.x) < 28 && q.z > -51 && q.z < 4 && pondSdf(q.x, q.z) > 2.8 && open(q.x, q.z, R + 0.1);
  function escape(c, r) { // 離開以 c 為中心、半徑 r 的危險圈：挑最近的安全點
    let best = null, bd = Infinity; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, q = V(c.x + Math.sin(a) * r, 0, c.z + Math.cos(a) * r); const d = flat(q, A.pos); if (d < bd && okSpot(q)) { bd = d; best = q; } } return best;
  }
  function sidestep(w) { // 離開衝撞路線：往目前偏的那一側讓開
    const d = boss.dir(), b = boss.root.position, n = V(-d.z, 0, d.x), rx = A.pos.x - b.x, rz = A.pos.z - b.z, al = rx * d.x + rz * d.z, la = rx * n.x + rz * n.z;
    for (const s of [Math.sign(la) || 1, -(Math.sign(la) || 1)]) { const q = V(b.x + d.x * al + n.x * s * w, 0, b.z + d.z * al + n.z * s * w); if (okSpot(q)) return q; } return null;
  }
  const front = V(); let frontT = 0;
  function frontSpot(dt) { // 贔屓正面 7.6 m；盡量站在殿側，把牠引離池邊（離池太近，仰翻窗口只剩 2 秒）
    frontT -= dt; const b = boss.root.position; if (frontT > 0 && flat(front, b) > 6.5 && flat(front, b) < 9.5) return front;
    frontT = 0.8; const cand = []; const base = Math.atan2(A.pos.x - b.x, A.pos.z - b.z);
    for (let i = -6; i <= 6; i++) { const a = base + i * 0.26, q = V(b.x + Math.sin(a) * 7.6, 0, b.z + Math.cos(a) * 7.6); if (okSpot(q)) cand.push([Math.abs(i) * 0.5 + (q.z + 33) * 0.25, q]); }
    cand.sort((p, q) => p[0] - q[0]); front.copy(cand.length ? cand[0][1] : A.pos); return front;
  }

  let anim = 0, phase = 0, time = 0;
  A.update = function (dt, ctx) {
    time += dt; this.moved = 0; this.face = null; this.hitT = Math.max(0, this.hitT - dt); this.down = Math.max(0, this.down - dt);
    const ph = boss.phase, cur = boss.cur, threat = !!cur && (cur.stage === 'tele' || cur.stage === 'act'), b = boss.root.position;
    let guard = false, look = null;
    if (this.fallen > 0) { this.fallen -= dt; if (this.fallen <= 0) { this.fallen = 0; this.hp = FALL_HP; } }
    else if (this.stun > 0) this.stun = Math.max(0, this.stun - dt);
    else if (this.down <= 0) {
      if (!threat || ph === 2) this.hp = Math.min(this.maxHp, this.hp + REGEN * dt);
      const leavingPond = (ph === 2 && boss.pending === 3), entering = ph === 1 && boss.pending === 2;
      if (this.order >= 0 && (ph !== 2 || leavingPond || (boss.p2.bites > this.orderBites && !boss.p2.lead))) this.order = -1;   // 這一口結束，喊位作廢
      if (ctx.stage !== 'arena' || !this.onPlat) { // 開場：跟著玩家推門進院、繞池上平台
        const back = player.forward(), g = V(player.pos.x - back.x * 1.7 + back.z * 1.1, 0, player.pos.z - back.z * 1.7 - back.x * 1.1);
        const crossing = this.side !== ctx.playerSide; const goal = crossing ? V(0, 0, ctx.playerSide === 'in' ? 22.6 : 29) : ctx.stage === 'arena' ? V(player.pos.x, 0, Math.min(player.pos.z, 3)) : g;
        const far = flat(this.pos, goal); if ((far > 0.9 || this.speed > 0.5) && far > 0.25 && !(crossing && !world.court.door.isOpen)) moveTo(goal, far > 9 ? EVADE : player.moving || far > 3 ? RUN : WALK, dt); else this.speed = 0;
        if (!this.moved) look = V(0, 0, 20);
      } else if (ph === 0 || entering || leavingPond) { // 贔屓上岸或回池：讓開石坡與走道，舉盾戒備
        const g = V(9.5, 0, -30.5); if (flat(this.pos, g) > 0.4) moveTo(g, RUN, dt); else this.speed = 0; look = b; guard = !this.moved;
      } else if (ph === 2) {
        const l = this.order >= 0 ? world.lanterns[this.order] : null, g = l ? guardSpot(l) : HOME, d = flat(this.pos, g);
        if (d > 0.1) moveTo(g, l ? DASH : RUN, dt); else this.speed = 0;
        look = l ? l.water : V(0, 0, 0); guard = !!l && d < 1.2; if (guard) this.face = null;
      } else if (boss.dead) this.speed = 0;
      else { // Phase 1／3：守正面
        const name = threat ? cur.name || '' : ''; let g = null, v = RUN;
        if (name === '踏地' && cur.stage === 'tele' && cur.t > 0.2) { const dd = boss.dir(), c = V(b.x + dd.x * 8.5, 0, b.z + dd.z * 8.5); if (flat(this.pos, c) < 8.5) { g = escape(c, 9); v = EVADE; } }   // 震波擋不住，退出 8 m
        else if ((name === '殘碑衝撞' || /第 [23] 撲/.test(name)) && cur.stage === 'tele' && cur.t > 0.2) { const q = sidestep(5.6); if (q && flat(this.pos, q) > 0.4) { g = q; v = EVADE; } }                  // 首撲正面接，之後側移
        else if (!threat && !boss.window) { const f = frontSpot(dt); if (flat(this.pos, f) > 0.9 || this.speed > 1) { g = f; if (flat(this.pos, f) > 12) v = EVADE; } }
        if (g) moveTo(g, v, dt); else this.speed = 0;
        look = b; guard = threat ? !g : !this.moved && flat(this.pos, b) < 14;
      }
    }
    this.guard = guard; this.guardK += ((guard ? 1 : 0) - this.guardK) * Math.min(1, dt * 14);
    const want = this.moved && this.face !== null ? this.face : look ? Math.atan2(look.x - this.pos.x, look.z - this.pos.z) : this.yaw;
    if (!this.busy) this.yaw = lerpAngle(this.yaw, want, 1 - Math.exp(-14 * dt));
    if (this.knock.lengthSq() > 1e-4) { const k = Math.min(1, dt * 7); this.pos.addScaledVector(this.knock, k); this.knock.multiplyScalar(1 - k); }
    collide(ctx);

    // ---------- 姿勢 ----------
    group.position.copy(this.pos); body.rotation.y = this.yaw;
    const v = this.moved, tgtAnim = v > 0.3 ? (v > 4 ? 1 : 0.42) : 0; anim += (tgtAnim - anim) * Math.min(1, dt * 12);
    if (v > 0.3) phase += dt * Math.min(24, v > 4 ? 6 + v * 1.0 : 2 + v * 1.8);
    rig.updatePose({ speed: anim, walkPhase: phase, time, combatReady: false });
    const B = rig.bones, k = this.guardK, hit = Math.min(1, this.hitT / 0.3), mix = (o, x, y, z, w) => { o.rotation.x += (x - o.rotation.x) * w; o.rotation.y += (y - o.rotation.y) * w; o.rotation.z += (z - o.rotation.z) * w; };
    const lift = Math.max(k, 0.35);                                        // 不舉盾時也把盾提在身側
    mix(B.leftArm, -0.8 * k - 0.25 * (1 - k), -0.5 * k, -0.4 * k - 0.18 * (1 - k), lift); mix(B.leftForeArm, -0.4 * k - 1.05 * (1 - k), 0, -0.3 * k, lift);
    mix(B.rightArm, -0.6, 0.5, 0.4, k); mix(B.rightForeArm, -0.4, 0, 0, k);                                                    // 右手撐在盾後
    B.spine.rotation.x += 0.16 * k - 0.30 * hit; mix(B.leftUpperLeg, -0.42, 0, -0.06, k * (1 - anim)); mix(B.leftLowerLeg, 0.45, 0, 0, k * (1 - anim)); mix(B.rightUpperLeg, 0.32, 0, 0.08, k * (1 - anim)); mix(B.rightLowerLeg, 0.25, 0, 0, k * (1 - anim));
    B.hips.position.y -= 0.06 * k * (1 - anim);
    const lying = this.fallen > 0 || this.down > 0 || this.stun > 0; rig.group.rotation.x += ((lying ? -1.35 : 0) - rig.group.rotation.x) * Math.min(1, dt * 9); rig.group.position.y = -rig.group.rotation.x * 0.18; rig.group.position.z = -0.16 * hit * k;
    // 盾：位置跟左手，朝向由身體決定（舉盾＝正面朝前；平時＝掛在左側朝外）
    body.updateMatrixWorld(true); const hand = body.worldToLocal(rig.leftHandBone.getWorldPosition(V()));
    const carry = hand.clone().add(V(0.10, 0.02, 0.02)), up = V(0.03, 1.0, Math.max(hand.z + 0.10, 0.5) - 0.12 * hit);
    shield.position.lerpVectors(carry, up, lying ? 0 : k); shield.rotation.set(lying ? -1.3 : -0.08 * k, (1 - k) * 1.35, 0); if (lying) shield.position.y = 0.12;
    rig.group.traverse((o) => { if (o.isMesh && o.material.emissive) o.material.emissive.setRGB(this.lastResult === 'hit' ? this.hitT * 0.8 : 0, 0, 0); });
  };
  A.collider = () => ({ x: A.pos.x, z: A.pos.z, r: 0.35 });
  A.dispose = () => { scene.remove(group); group.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const m of o.material ? [].concat(o.material) : []) { for (const q of Object.keys(m)) if (m[q] && m[q].isTexture) m[q].dispose(); m.dispose(); } }); };
  A.HOME = HOME; A.guardSpot = guardSpot; buildLinks();
  A.update(0, { stage: 'outside', playerSide: 'out', courtClamp() {} });
  return A;
}
