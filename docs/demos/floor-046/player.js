// 第 46 層｜玩家：共用黑衣劍士模型（floor-001 player_swordsman.glb，相對路徑引用＋共用載入器的 GPU 11 骨步態，不複製檔案）＋ 第三人稱移動、閃避、攻擊、招架
import * as THREE from 'three';
import { loadModelFromUrl } from '../../shared/models/rig-loader.js';
import { PLATFORM, pushOutOfPond, pushOutOfRects } from './config.js';

export const PLAYER_MODEL_URL = '../floor-001/models/player_swordsman.glb';
export const SWORD_MODEL_URL = '../floor-001/models/weapon_straight_sword.glb';
const SWORD_LEN = 1.0;
const SPEED = 6.4, GUARD_SPEED = 2.6, DODGE_DIST = 5.6, DODGE_T = 0.45, DODGE_CD = 0.85, ATK_T = 0.42, ATK_HIT_T = 0.16, ATK_RANGE = 3.4;

export async function createPlayer({ scene }) {
  // 共用模型接不上就直接丟錯，不靜默降級（CONTRIBUTING 紅線 3）
  const rig = await loadModelFromUrl(PLAYER_MODEL_URL, { targetHeight: 1.74, role: 'player' });
  if (!rig) throw new Error('共用玩家模型載入失敗：' + PLAYER_MODEL_URL);
  const group = new THREE.Group(); group.name = 'player';
  const body = new THREE.Group(); body.add(rig.group); group.add(body);
  scene.add(group);

  // 手持：劍＝共用庫 floor-001 單手直劍 weapon_straight_sword.glb（相對路徑引用，不複製）。全長約 1.0 m，握把中心對齊右手骨。
  const sword = new THREE.Group(); sword.name = 'player-sword';
  const wRes = await loadModelFromUrl(SWORD_MODEL_URL, { targetHeight: SWORD_LEN, role: 'weapon_sword' });
  if (!wRes) throw new Error('共用武器模型載入失敗：' + SWORD_MODEL_URL);
  wRes.group.position.set(0, -0.12, 0); sword.add(wRes.group);
  if (rig.rightHandBone) { rig.rightHandBone.add(sword); sword.position.set(0.01, -0.02, 0.02); sword.rotation.set(Math.PI * 0.44, 0, 0.10); }
  else { sword.position.set(0.35, 0.95, 0.15); body.add(sword); }
  sword.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  // 招架：不持盾（桐人單手劍），右鍵／K 按住時橫劍於身前。劍的世界朝向每幀由身體座標系決定，位置仍跟右手骨。
  const GUARD_POSE = { arm: [-1.0, 0, 0.2], fore: [-0.75, 0, 0.3] };   // 招架時右上臂／前臂
  const PARRY_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI * 0.4));   // 劍身橫過胸前，劍尖朝左上
  const swordRest = sword.quaternion.clone();
  const _bq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _hq = new THREE.Quaternion();
  // 劍氣弧（攻擊時一閃）
  const slashMat = new THREE.MeshBasicMaterial({ color: 0xe6e2d6, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const slash = new THREE.Mesh(new THREE.RingGeometry(1.0, 2.4, 24, 1, -0.9, 1.8), slashMat); slash.rotation.x = -Math.PI / 2; slash.position.y = 1.1; group.add(slash);

  const P = {
    group, pos: new THREE.Vector3(0, 0, -26), yaw: 0, hp: 100, maxHp: 100, guard: false, dead: false,
    attackT: 0, attackHit: false, dodgeT: 0, dodgeCd: 0, dodgeDir: new THREE.Vector3(), down: 0, knock: new THREE.Vector3(),
    stun: 0, hitFlash: 0, walkT: 0, walkPhase: 0, animSpd: 0, animTime: 0, moving: false, lastResult: '', respawn: 0, up: false, hasNativeSkin: rig.hasSkin, nativeHand: !!rig.rightHandBone, tri: 0,
    forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); },
    invuln() { return this.dodgeT > 0.08 && this.dodgeT < DODGE_T - 0.06; },
    get busy() { return this.down > 0 || this.stun > 0 || this.dead; },
    attackReady() { return this.attackT <= 0 && !this.busy && this.dodgeT <= 0 && !this.guard; },
    tryAttack() { if (!this.attackReady()) return false; this.attackT = ATK_T; this.attackHit = false; return true; },
    tryDodge(dir) {
      if (this.busy || this.dodgeCd > 0 || this.dodgeT > 0) return false;
      this.dodgeT = DODGE_T; this.dodgeCd = DODGE_CD; this.dodgeDir.copy(dir.lengthSq() > 0.01 ? dir.clone().normalize() : this.forward()); this.attackT = 0; this.dodgeNew = true; return true;
    },
    // 受擊：src = 攻擊來源位置；回傳 'dodged' | 'blocked' | 'hit'
    takeHit({ dmg, block = null, src, knock = 0, down = 0 }) {
      if (this.dead || this.respawn > 0) return 'dodged';
      if (this.invuln()) return 'dodged';
      const to = new THREE.Vector3().subVectors(src, this.pos).setY(0); const dist = to.length(); to.normalize();
      const guarded = this.guard && !this.busy && this.forward().dot(to) > 0.38;
      const away = to.clone().multiplyScalar(-1);
      if (guarded) {
        this.hp -= block ?? dmg * 0.3; this.knock.copy(away).multiplyScalar(Math.min(knock, 3) + 0.5); this.hitFlash = 0.15; this.lastResult = 'blocked';
      } else {
        this.hp -= dmg; this.knock.copy(away).multiplyScalar(knock); this.down = Math.max(this.down, down); this.hitFlash = 0.35; this.attackT = 0; this.lastResult = 'hit';
      }
      void dist; if (this.hp <= 0) { this.hp = 0; this.dead = true; this.respawn = 3.2; }
      return this.lastResult;
    },
    reset(x = 0, z = -26) { this.pos.set(x, 0, z); this.up = false; this.hp = this.maxHp; this.dead = false; this.down = 0; this.stun = 0; this.respawn = 0; this.knock.set(0, 0, 0); this.attackT = 0; this.dodgeT = 0; },
  };

  // 碰撞：池、平台邊界、燈籠、殿、贔屓（由呼叫端提供）
  function collide(world, extra) {
    const p = P.pos; const R = 0.45;
    if (world.clamp) world.clamp(p, R);                                    // 開戰前（院門外、推門、進院）由 main.js 提供的走動範圍
    else {
      p.x = THREE.MathUtils.clamp(p.x, -PLATFORM.halfW + R, PLATFORM.halfW - R);
      p.z = THREE.MathUtils.clamp(p.z, PLATFORM.zNorth + R, PLATFORM.zSouth - R);
    }
    pushOutOfRects(p, world.galleryRects, R);
    pushOutOfPond(p, 0.7 + R);
    for (const c of world.circles) { const ox = p.x - c.x, oz = p.z - c.z, d = Math.hypot(ox, oz), m = c.r + R; if (d < m) { const k = m / Math.max(d, 1e-4); p.x = c.x + ox * k; p.z = c.z + oz * k; } }
    const h = world.hallRect;
    if (p.x > h.x0 - R && p.x < h.x1 + R && p.z > h.z0 - R && p.z < h.z1 + R) {
      const dl = p.x - (h.x0 - R), dr = (h.x1 + R) - p.x, db = (h.z1 + R) - p.z, dt = p.z - (h.z0 - R), m = Math.min(dl, dr, db, dt);
      if (m === dl) p.x = h.x0 - R; else if (m === dr) p.x = h.x1 + R; else if (m === db) p.z = h.z1 + R; else p.z = h.z0 - R;
    }
    for (const c of extra) { const ox = p.x - c.x, oz = p.z - c.z, d = Math.hypot(ox, oz), m = c.r + R; if (d < m) { const k = m / Math.max(d, 1e-4); p.x = c.x + ox * k; p.z = c.z + oz * k; } }
  }

  // 疾步姿勢（共用載入器沒有閃避動作）：壓低重心跨一大步，劍手拖在身後；側閃往移動方向傾，後閃收身
  const _foot = new THREE.Vector3(), SHIN = 0.25 * 1.74;
  function dashPose(k) {
    const B = rig.bones; if (!B) return;
    const e = THREE.MathUtils.smoothstep(k, 0, 0.16) * (1 - THREE.MathUtils.smoothstep(k, 0.55, 1)), f = P.forward();
    const lz = f.dot(P.dodgeDir), lx = f.z * P.dodgeDir.x - f.x * P.dodgeDir.z, fw = Math.max(0, lz), bk = Math.max(0, -lz), sd = Math.abs(lx);   // lx > 0：往身體左側（局部 +x）
    const mix = (b, x, y, z) => { b.rotation.x += (x - b.rotation.x) * e; b.rotation.y += (y - b.rotation.y) * e; b.rotation.z += (z - b.rotation.z) * e; };
    mix(B.spine, 0.62 * fw + 0.34 * sd + 0.30 * bk, -0.28 * fw, -0.22 * lx); mix(B.head, -0.48 * fw - 0.22 * sd - 0.2 * bk, 0.18 * fw, 0.14 * lx);
    const out = 0.62 * sd;                                                 // 側閃：兩腿沿移動方向張開
    mix(B.leftUpperLeg, -1.18 * fw - 0.62 * sd + 0.42 * bk, 0, -0.05 + (lx > 0 ? out : out * 0.55)); mix(B.leftLowerLeg, 1.12 * fw + 0.95 * sd + 0.55 * bk, 0, 0);
    mix(B.rightUpperLeg, 0.72 * fw - 0.62 * sd - 0.80 * bk, 0, 0.05 - (lx < 0 ? out : out * 0.55)); mix(B.rightLowerLeg, 0.42 * fw + 0.95 * sd + 1.05 * bk, 0, 0);
    mix(B.rightArm, 0.78 * fw + 0.25 * sd - 0.35 * bk, 0.1, 0.42); mix(B.rightForeArm, -0.28, 0, -0.06);
    mix(B.leftArm, -0.72 * fw - 0.3 * sd - 0.6 * bk, 0, -0.38); mix(B.leftForeArm, -1.15, 0, 0.05);
    rig.group.rotation.set(0.10 * (fw - bk) * e, 0, -0.20 * lx * e);
    // 腳底貼地：算出較低那隻腳，整個人往下放到剛好踩在地上
    body.updateMatrixWorld(true); let low = Infinity;
    for (const b of [B.leftLowerLeg, B.rightLowerLeg]) low = Math.min(low, _foot.set(0, -SHIN, 0).applyMatrix4(b.matrixWorld).y);
    rig.group.position.y -= (low - group.position.y) * e;
  }

  const tmp = new THREE.Vector3(), from = new THREE.Vector3();
  // input: { mx, mz }（右/前 為正）, camYaw, guard
  P.update = function (dt, input, world, extraColliders) {
    this.dodgeCd = Math.max(0, this.dodgeCd - dt); this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.attackT = Math.max(0, this.attackT - dt); this.stun = Math.max(0, this.stun - dt);
    if (this.dead) { this.respawn -= dt; if (this.respawn <= 0) { this.reset(); return 'respawn'; } }
    this.down = Math.max(0, this.down - dt);
    this.guard = input.guard && !this.dead && this.down <= 0 && this.dodgeT <= 0 && this.stun <= 0;
    const fwd = tmp.set(-Math.sin(input.camYaw), 0, -Math.cos(input.camYaw)); const right = new THREE.Vector3(Math.cos(input.camYaw), 0, -Math.sin(input.camYaw));
    const wish = new THREE.Vector3().addScaledVector(fwd, input.mz).addScaledVector(right, input.mx);
    this.moving = false; from.copy(this.pos);
    if (this.dodgeT > 0) {
      if (this.dodgeNew) { this.dodgeNew = false; world.fx.dust(this.pos.x, this.pos.y + 0.05, this.pos.z, 5); }
      // 疾步：蹬地時最快、收步時放慢，總距離仍是 DODGE_DIST；往後閃時保持面向前方
      const at = (t) => { const k = 1 - Math.max(0, t) / DODGE_T; return DODGE_DIST * (1.7 * k - 0.7 * k * k); }, d = at(this.dodgeT - dt) - at(this.dodgeT); this.dodgeT -= dt; this.pos.addScaledVector(this.dodgeDir, d);
      if (this.forward().dot(this.dodgeDir) > -0.35) this.yaw = lerpAngle(this.yaw, Math.atan2(this.dodgeDir.x, this.dodgeDir.z), 1 - Math.exp(-22 * dt));
      if (this.dodgeT <= 0) this.dodgeT = 0;
    } else if (!this.busy) {
      if (this.guard) { this.yaw = Math.atan2(-fwd.x, -fwd.z) + Math.PI; this.yaw = Math.atan2(-Math.sin(input.camYaw), -Math.cos(input.camYaw)); }
      if (wish.lengthSq() > 0.01) {
        wish.normalize(); const sp = this.guard ? GUARD_SPEED : (this.attackT > 0 ? SPEED * 0.45 : SPEED * (input.sprint ? 1.2 : 1));
        this.pos.addScaledVector(wish, sp * dt); this.moving = true; this.walkT += dt * (this.guard ? 5 : 9);
        if (!this.guard && this.attackT <= 0) { const target = Math.atan2(wish.x, wish.z); this.yaw = lerpAngle(this.yaw, target, 1 - Math.exp(-16 * dt)); }
      }
    }
    if (this.knock.lengthSq() > 1e-4) { const k = Math.min(1, dt * 7); this.pos.addScaledVector(this.knock, k); this.knock.multiplyScalar(1 - k); }
    // 高處走道（石階、爬山廊、亭子）自己管邊界；平地走原本的碰撞
    if (!this.up && world.upper.enters(from, this.pos)) this.up = true;
    if (this.up) this.up = world.upper.move(from, this.pos);
    if (this.up) { const y = world.upper.heightAt(this.pos.x, this.pos.z); this.pos.y += (y - this.pos.y) * (1 - Math.exp(-18 * dt)); }
    else { this.pos.y = 0; collide(world, extraColliders); }

    // 視覺：共用載入器的 11 骨步態（待機／走／跑）＋ 簡單攻擊、招架姿勢
    group.position.copy(this.pos); body.rotation.set(0, this.yaw, 0); body.position.set(0, 0, 0);
    rig.group.position.set(0, 0, 0); rig.group.rotation.set(0, 0, 0);
    const spdTarget = this.moving ? (this.guard ? 0.32 : (input.sprint ? 1 : 0.7)) : 0;
    this.animSpd += (spdTarget - this.animSpd) * Math.min(1, dt * 10);
    if (this.moving) this.walkPhase += dt * (this.guard ? 5.2 : (input.sprint ? 11.5 : 9.6));
    this.animTime += dt;
    if (rig.updatePose) {
      const atk = this.attackT > 0 && !this.guard;
      rig.updatePose({ speed: this.animSpd, walkPhase: this.walkPhase, time: this.animTime, combatReady: true, attackType: atk ? 'attack' : 'none', attackProg: atk ? 1 - this.attackT / ATK_T : 0 });
      const B = rig.bones;
      if (this.guard && B) { const gp = P.GUARD_POSE; B.rightArm.rotation.set(...gp.arm); B.rightForeArm.rotation.set(...gp.fore); B.spine.rotation.x += 0.08; }
    } else {
      const bob = this.moving ? Math.abs(Math.sin(this.walkT)) * 0.06 : Math.sin(performance.now() / 900) * 0.01;
      rig.group.position.y = bob; rig.group.rotation.x = this.moving ? 0.09 : 0;
      if (!rig.rightHandBone) { const k = this.attackT > 0 ? 1 - this.attackT / ATK_T : 0; sword.rotation.set(0.4 - k * 2.2, 0, -0.2); sword.position.set(0.35, 0.95, 0.2 + k * 0.4); }
    }
    if (this.dodgeT > 0) dashPose(1 - this.dodgeT / DODGE_T);
    if (this.down > 0 || this.dead) { rig.group.rotation.x = -1.35; rig.group.position.y = 0.25; }
    // 招架時橫劍：世界朝向 = 身體朝向 × 翻滾／倒地旋轉 × 橫劍姿勢，再換算回右手骨座標
    if (rig.rightHandBone) {
      if (this.guard) {
        group.updateMatrixWorld(true);
        body.getWorldQuaternion(_bq); _rq.setFromEuler(rig.group.rotation); rig.rightHandBone.getWorldQuaternion(_hq);
        sword.quaternion.copy(_hq.invert().multiply(_bq).multiply(_rq).multiply(PARRY_Q));
      } else sword.quaternion.copy(swordRest);
    }
    // 劍氣
    if (this.attackT > 0) { const k = 1 - this.attackT / ATK_T; slash.position.set(Math.sin(this.yaw) * 0.6, 1.1, Math.cos(this.yaw) * 0.6); slash.rotation.set(-Math.PI / 2, 0, -this.yaw + Math.PI / 2 - (k * 1.6 - 0.8)); slashMat.opacity = 0.55 * Math.sin(k * Math.PI); } else slashMat.opacity = 0;
    // 受擊閃白
    rig.group.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setRGB(this.hitFlash * 1.2, this.hitFlash * 0.4, this.hitFlash * 0.3); });
    // 攻擊判定時機
    if (this.attackT > 0 && !this.attackHit && ATK_T - this.attackT >= ATK_HIT_T) { this.attackHit = true; return 'swing'; }
    return this.dead ? 'dead' : '';
  };
  P.ATK_RANGE = ATK_RANGE;
  P.GUARD_POSE = GUARD_POSE;
  P.dispose = function () {
    scene.remove(group);
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { for (const k of Object.keys(m)) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
  };
  return P;
}

function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; }
