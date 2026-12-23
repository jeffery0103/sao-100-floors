// 走、跑、跳與碰撞。數值對齊已開放樓層，來源逐項註明；速度直接呼叫全服共用的 moveSpeed()。
// MIT. ai_assisted: true, human_reviewed: false
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { deriveStats, moveSpeed } from '../../../shared/stats/stats-core.js';

export const BODY = {
  height: 1.74, eye: 1.60, radius: .38,      // 第 47、80、90 層膠囊半徑 .38；第 90 層身高 1.74；眼高取第 5、80、90 層的 1.58–1.62
  step: .48,                                 // 第 90 層跨階高度
  catch: .20,                                // 騰空時腳尖還能踩上台緣的高度
  slope: .70,                                // 可站立的最小法線 y（約 45°，介於第 80 層 35° 與第 90 層 56°）
  jump: 6.8, gravity: 18.5,                  // 第 1 層起跳初速與重力，跳高 1.25 m
  accel: 18.5, airControl: .35,              // 第 90 層：地面加速 = 摩擦係數 × 18.5
  coyote: .10, buffer: .12,                  // 離地後與落地前仍接受跳躍的時間（秒）
  killY: -28,                                // 第 90 層墜落線
  limit: 847.2                               // 外緣護欄前
};
const DOWN = new THREE.Vector3(0, -1, 0);
const RING = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);

export class World {
  constructor(geometry) {
    this.parts = [];
    this.add(geometry);
    this.ray = new THREE.Ray();
    this.seg = new THREE.Line3();
    this.box = new THREE.Box3();
    this.a = new THREE.Vector3();
    this.b = new THREE.Vector3();
    this.d = new THREE.Vector3();
  }

  /** 加入碰撞面：場景本體，或進場後才載入的物件。 */
  add(geometry) { this.parts.push(new MeshBVH(geometry, { indirect: false })); }

  cast(origin, dir, far = Infinity) {
    this.ray.origin.copy(origin);
    this.ray.direction.copy(dir);
    let hit = null;
    for (const bvh of this.parts) hit = bvh.raycastFirst(this.ray, THREE.DoubleSide, 0, hit?.distance ?? far) ?? hit;
    return hit;
  }

  /** 由 top 往下 reach 公尺內的可站立高度；沒有則為 -Infinity。 */
  floor(x, top, z, reach) {
    let y = top, left = reach;
    for (let k = 0; k < 3 && left > 0; k++) {                      // 略過背面與過陡的面，繼續往下找
      const h = this.cast(this.a.set(x, y, z), DOWN, left);
      if (!h) return -Infinity;
      if (h.face.normal.y > BODY.slope) return h.point.y;
      y = h.point.y - .01;
      left -= h.distance + .01;
    }
    return -Infinity;
  }

  /** 軀幹膠囊推離牆面；foot 以下留給台階判定。回傳是否碰牆、是否頂到天花板。 */
  walls(p, height, vel, foot = BODY.step) {
    const r = BODY.radius, { seg, box, a, b, d } = this;
    let wall = false, ceil = false;
    for (let it = 0; it < 4; it++) {
      let hit = false;
      seg.start.set(p.x, p.y + foot + r, p.z);
      seg.end.set(p.x, p.y + Math.max(foot + r + .01, height - r), p.z);
      box.makeEmpty();
      box.expandByPoint(seg.start);
      box.expandByPoint(seg.end);
      box.min.addScalar(-r);
      box.max.addScalar(r);
      const probe = {
        intersectsBounds: (bb) => bb.intersectsBox(box),
        intersectsTriangle: (tri) => {
          const dist = tri.closestPointToSegment(seg, a, b);
          if (dist >= r - 1e-4) return false;
          d.subVectors(b, a);
          const h = Math.hypot(d.x, d.z);
          if (d.y < 0 && h < r * .5) {                             // 頭頂障礙
            ceil = true;
            if (vel && vel.y > 0) vel.y = 0;
            const push = r - dist;
            if (vel) { seg.start.y -= push; seg.end.y -= push; p.y -= push; hit = true; }
            return false;
          }
          let nx, nz, push;
          if (h > 1e-4) {
            nx = d.x / h; nz = d.z / h;
            push = Math.sqrt(Math.max(0, r * r - d.y * d.y)) - h;
          } else {                                                 // 軸線正好穿過三角形：沿面法線水平推出
            tri.getNormal(d);
            const l = Math.hypot(d.x, d.z);
            if (l < .2) return false;
            nx = d.x / l; nz = d.z / l; push = r;
          }
          if (push <= 1e-4) return false;
          hit = wall = true;
          p.x += nx * push; p.z += nz * push;
          seg.start.x += nx * push; seg.end.x += nx * push;
          seg.start.z += nz * push; seg.end.z += nz * push;
          if (vel) {
            const into = vel.x * nx + vel.z * nz;
            if (into < 0) { vel.x -= nx * into; vel.z -= nz * into; }
          }
          return false;
        }
      };
      for (const bvh of this.parts) bvh.shapecast(probe);
      if (!hit) break;
    }
    return { wall, ceil };
  }
}

export class Walker {
  constructor(world, rules) {
    this.world = world;
    const d = deriveStats({ level: 107, gear: [], statuses: [] }, rules);          // 本層建議等級下限，無裝備加成
    this.speed = { walk: moveSpeed('walk', d, rules), run: moveSpeed('run', d, rules), sprint: moveSpeed('sprint', d, rules) };
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.grounded = false;
    this.air = 0;
    this.jumpWant = 9;
    this.stuck = 0;
    this.wedge = 0;                                                // 騰空卻動彈不得的累計秒數
    this.moved = 0;
    this.stepRise = 0;                                             // 供鏡頭平滑：本幀被地面瞬間抬升的高度
    this.trail = [];
    this.trailT = 0;
    this.friction = .55;
    this.onLand = null;
    this.onJump = null;
  }

  place(x, y, z) {
    let g = this.world.floor(x, y + 2.2, z, 14);
    for (const [cx, cz] of RING) g = Math.max(g, this.world.floor(x + cx * BODY.radius, y + 2.2, z + cz * BODY.radius, 14));   // 落點剛好在石縫時，以腳邊的石面為準
    this.pos.set(x, Number.isFinite(g) ? g : y, z);
    this.vel.set(0, 0, 0);
    this.grounded = Number.isFinite(g);
    this.air = this.wedge = 0;
    this.jumpWant = 9;
    this.trail = [this.pos.clone()];
    this.stepRise = 0;
  }

  jump() { this.jumpWant = 0; }

  /** 最近 1.5 秒前站穩的位置，墜落後回到這裡。 */
  safePoint() { return this.trail[0] ?? this.pos; }

  ground(p, dx, dz, up, down) {
    const w = this.world, top = p.y + BODY.step + .02, reach = BODY.step + .02 + down;
    let best = w.floor(p.x, top, p.z, reach);
    if (best > p.y + up) best = -Infinity;
    const len = Math.hypot(dx, dz), r = BODY.radius + .04;
    for (const [cx, cz] of RING) {
      const h = w.floor(p.x + cx * r, top, p.z + cz * r, reach);
      if (h <= best) continue;
      const rise = h - p.y, lead = len > 1e-6 && (cx * dx + cz * dz) / len > .5;
      if (rise > up || (rise > .06 && !lead)) continue;            // 只有前進方向的台階才抬升，擦身而過不會被抬起
      if (rise < -.12 && best > -Infinity) continue;
      best = h;
    }
    return best;
  }

  /** wish：世界座標的單位方向 × 0..1；mode：walk | run | sprint */
  update(dt, wish, mode) {
    const v = this.vel, p = this.pos, target = this.speed[mode] ?? this.speed.run;
    const k = 1 - Math.exp(-BODY.accel * this.friction * (this.grounded ? 1 : BODY.airControl) * dt);
    v.x += (wish.x * target - v.x) * k;
    v.z += (wish.z * target - v.z) * k;
    this.jumpWant += dt;
    this.stepRise = 0;
    const sx = p.x, sy = p.y, sz = p.z;
    const n = Math.max(1, Math.ceil(dt / (1 / 90)), Math.ceil((v.length() + BODY.gravity * dt) * dt / (BODY.radius * .5)));
    for (let i = 0; i < n; i++) this.step(dt / n);
    this.moved = this.grounded ? Math.hypot(p.x - sx, p.z - sz) : 0;
    const rr = Math.hypot(p.x, p.z);
    if (rr > BODY.limit) { p.x *= BODY.limit / rr; p.z *= BODY.limit / rr; }
    this.trailT += dt;
    if (this.grounded && this.trailT > .25) {
      this.trailT = 0;
      if (this.trail.at(-1)?.distanceToSquared(p) > .04) this.trail.push(p.clone());
      if (this.trail.length > 6) this.trail.shift();
    }
    this.wedge = !this.grounded && Math.hypot(p.x - sx, p.y - sy, p.z - sz) < .004 ? this.wedge + dt : 0;
    return p.y < BODY.killY || this.wedge > 2.5;                   // 掉出地形，或卡住跳不出來
  }

  step(h) {
    const v = this.vel, p = this.pos, w = this.world;
    if (this.jumpWant < BODY.buffer && (this.grounded || this.air < BODY.coyote)) {
      v.y = BODY.jump;
      this.grounded = false;
      this.air = 9;
      this.jumpWant = 9;
      this.onJump?.();
    }
    const was = this.grounded, y0 = p.y;
    p.x += v.x * h;
    p.z += v.z * h;
    if (!was) {
      p.y += v.y * h - .5 * BODY.gravity * h * h;
      v.y -= BODY.gravity * h;
    }
    w.walls(p, BODY.height, v, was ? BODY.step : BODY.catch);       // 騰空時只留接住台緣的高度，身體不會穿過搆不到的檯面
    if (v.y <= 0) {
      const g = this.ground(p, v.x, v.z, was ? BODY.step + .01 : BODY.catch, was ? BODY.step : .02);
      if (g > -Infinity) {
        const impact = -v.y;
        if (was) this.stepRise += g - p.y;
        p.y = g;
        v.y = 0;
        this.grounded = true;
        this.air = 0;
        this.stuck = 0;
        if (!was) this.onLand?.(impact);
        return;
      }
    }
    this.grounded = false;
    this.air += h;
    // 卡在縫裡（騰空卻不再下降）時，允許再跳一次脫困
    this.stuck = Math.abs(p.y - y0) < .002 ? this.stuck + h : 0;
    if (this.stuck > .35) { v.y = 0; this.air = 0; this.stuck = 0; }
  }
}
