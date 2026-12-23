// 第 46 層｜無字碑・贔屓：三階段狀態機（數字照 floors/floor-046/boss.md v0.4）
// 用 generator 寫時間軸：每個 yield 等下一幀；b.dt 是這一幀的 dt（上限 0.05）。
import * as THREE from 'three';
import { POND, PLATFORM, HALL, GALLERY, MOVES, P2, MIN_TELEGRAPH, HP_P1_END, HP_P2_END, lanternDir, pondSdf } from './config.js';

export const RAMP = { z0: -20, z1: -10, depth: 6.5, halfW: 7 };          // 殿前池北岸入水石坡（贔屓出入池的路）
export function rampY(z) { return z <= RAMP.z0 ? 0 : z >= RAMP.z1 ? -RAMP.depth : -RAMP.depth * (z - RAMP.z0) / (RAMP.z1 - RAMP.z0); }

// 縮頭：脖子往殼裡收 4.5 m、略往下壓，整顆頭收進背甲前緣的頸口（bixi v8）；頭另縮 5%，四周留縫不穿殼
export const TUCK = { pull: 4.5, pitch: 0.08, shrink: 0.05 };
const BITE_STOP = 11.2;                              // 盾衛擋咬時，贔屓中心離盾衛的水平距離（頭剛好頂在盾面）
const Y_LURK = -11.4, Y_APPROACH = -10.2;            // 贔屓在池底的根部 y（碑頂約低於水面 2 m 以上）
const HP_PCT = { windowBelly: 1.25, windowNeck: 1.0, windowFoot: 0.95, windowHead: 1.05, windowAll: 1.2, chip: 0.12 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (k) => k * k * (3 - 2 * k);
const angDiff = (a, b) => ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

export function createBoss({ scene, world, rig, flags, player, say, startPhase = 1 }) {
  const root = rig.root; scene.add(root);
  const fxp = world.fx, tele = world.telegraph, U = world.pond.uniforms;
  const B = {
    rig, root, hp: 100, phase: 0, yaw: Math.PI, dt: 0, time: 0, window: null, cur: null, int: false, dead: false, killed: false,
    pending: 0, ripples: 0, frags: [], flash: 0, lastMove: '', missing: rig.missing, events: [],
    p2: { c: 0, target: -1, lead: false, bulge: 0, blind: { east: 0, west: 0 }, bites: 0, blocked: 0, shown: false },
    ally: null, tgt: player,                                              // 盾衛隊友（main.js 掛上）；tgt = 這一招盯上的人
    force: null, forceTarget: -1, colliderOn: false, stats: { windows: 0, hits: 0 },
  };
  // 姿勢：目標值與目前值（每幀阻尼逼近）
  // B+ 起手姿勢另加：lift（身體升降，負＝伏低）、roll（側傾）、tail（尾巴左右甩）、twist（整身反向扭轉，甩尾旋身的蓄力）
  const T = { pitch: 0, neckPull: 0, neckYaw: 0, neckPitch: 0, foreL: 0, foreR: 0, hind: 0, steleX: 0, steleZ: 0, jaw: 0, walk: 0, shake: 0, lift: 0, roll: 0, tail: 0, twist: 0 };
  const C = { ...T };
  const rate = { pitch: 9, neckPull: 7, neckYaw: 8, neckPitch: 8, foreL: 14, foreR: 14, hind: 10, steleX: 7, steleZ: 7, jaw: 12, walk: 6, shake: 20, lift: 9, roll: 9, tail: 10, twist: 8 };
  const R0 = rig.rest;
  root.position.set(0, Y_LURK, -3); root.rotation.set(0, B.yaw, 0);

  const dir = () => V(Math.sin(B.yaw), 0, Math.cos(B.yaw));
  const P = () => root.position;
  const center2 = () => ({ x: root.position.x, z: root.position.z });
  const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const headPos = () => { rig.head.updateWorldMatrix(true, false); return rig.head.getWorldPosition(V()); };
  const steleTop = () => { const o = rig.steleBase || rig.body; o.updateWorldMatrix(true, false); return o.getWorldPosition(V()).add(V(0, 5.5, 0)); };
  // 前方有爬山廊或殿階時自動縮頭：回傳至少要縮多少公尺（頭尖離身體中心約 10.2 m）
  const tuckRoom = () => {
    if (P().y < -1) return 0; const d = dir(), p = P(); let D = 99;
    if (Math.abs(d.x) > 0.05) { const k = (Math.sign(d.x) * (GALLERY.x - GALLERY.half) - p.x) / d.x; if (k > 0 && p.z + d.z * k < GALLERY.zTop) D = Math.min(D, k); }
    if (d.z < -0.05) { for (const [z, hall] of [[HALL.steps, true], [GALLERY.zLeg + GALLERY.half, false]]) { const k = (z - p.z) / d.z; if (k > 0 && (Math.abs(p.x + d.x * k) < HALL.halfW) === hall) D = Math.min(D, k); } }
    return clamp(10.6 - D, 0, TUCK.pull);
  };
  const inBounds = (x, z) => Math.abs(x) <= 23 && z >= -30.5 && z <= 3.5 && pondSdf(x, z) >= 5;
  const maxLen = (p, d, len) => { for (let s = 0; s <= len; s += 0.5) if (!inBounds(p.x + d.x * s, p.z + d.z * s)) return Math.max(s - 0.5, 4); return len; };
  const rel = (pl) => { const d = dir(), n = V(-d.z, 0, d.x), r = V(pl.x - P().x, 0, pl.z - P().z); return { al: r.dot(d), la: r.dot(n), d: r.length() }; };
  const poseReset = () => { Object.assign(T, { pitch: 0, neckPull: 0, neckYaw: 0, neckPitch: 0, foreL: 0, foreR: 0, hind: 0, steleX: 0, steleZ: 0, jaw: 0, shake: 0, lift: 0, roll: 0, tail: 0, twist: 0 }); };
  // ---------------- 目標與命中（玩家＋盾衛） ----------------
  const foes = () => (B.ally ? [player, B.ally] : [player]);
  const HIGH = 2.2, high = (f) => f.pos.y > HIGH;                           // 站在爬山廊高處或亭上：贔屓搆不到，玩家的劍也搆不到牠
  const up = (f) => !f.dead && !high(f) && !(f.stun > 0) && !(f.fallen > 0);
  function aim(kind) { // 每一招開始前決定盯誰：Phase 1 多半盯著正面的盾衛，立身前撲一定朝他；Phase 3 兩人差不多
    const a = B.ally; if (!a || !up(a)) return (B.tgt = player); if (!up(player)) return (B.tgt = a);
    return (B.tgt = kind === 'rear' || Math.random() < (B.phase === 3 ? 0.55 : 0.75) ? a : player);
  }
  const aimNearest = () => { const c = foes().filter(up); if (c.length) B.tgt = c.reduce((m, f) => (dist2(f.pos, P()) < dist2(m.pos, P()) ? f : m)); };
  // 對範圍內每個人各判定一次；skip（Set）用來避免同一招重複打到同一人。有人正面擋下就回傳 'blocked'
  function strike(inside, spec, src, extra = {}, skip = null) {
    let out = null;
    for (const f of foes()) {
      if (high(f) || (skip && skip.has(f)) || !inside(f)) continue; if (skip) skip.add(f);
      const res = f.takeHit({ dmg: spec.dmg, block: spec.block ?? null, src, knock: spec.knock ?? 0, down: 0, ...extra });
      if (res === 'blocked') out = 'blocked'; else out = out || res;
    }
    return out;
  }
  const note = (t) => { B.events.push(t); if (B.events.length > 40) B.events.shift(); };

  function openWindow(kind, sec, dmg, label) { B.window = { kind, t: sec, dur: sec, dmg, label }; B.stats.windows++; note(`window:${kind}:${sec}`); }
  function closeWindow() { B.window = null; }
  function setCur(name, stage, dur) { B.cur = { name, stage, dur, t: 0 }; }

  // ---------------- 時間軸工具 ----------------
  function* wait(sec) { let t = 0; while (t < sec) { if (B.int) return; t += B.dt; yield; } }
  function* span(dur, fn) { let t = 0; for (;;) { if (B.int) return; t += B.dt; const k = Math.min(1, t / Math.max(dur, 1e-4)); if (B.cur) B.cur.t = t; fn(k, B.dt); if (k >= 1) return; yield; } }
  function turnTo(tx, tz, rateRad, dt) { const want = Math.atan2(tx - P().x, tz - P().z); B.yaw += clamp(angDiff(B.yaw, want), -rateRad * dt, rateRad * dt); }
  const speedMul = () => (B.phase === 3 ? 1.55 : 1);

  function* walkTo(pred, maxT = 6, speed = 3.6) { // 邊轉邊走，直到 pred() 為真
    let t = 0;
    while (!pred() && t < maxT && !B.int) {
      t += B.dt; turnTo(B.tgt.pos.x, B.tgt.pos.z, 0.85 * speedMul(), B.dt);
      const d = dir(), s = speed * speedMul(), nx = P().x + d.x * s * B.dt, nz = P().z + d.z * s * B.dt;
      if (inBounds(nx, nz) || !inBounds(P().x, P().z)) { P().x = nx; P().z = nz; }
      T.walk = 1; yield;
    }
    T.walk = 0;
  }

  // ---------------- 傷害與弱點 ----------------
  B.hit = function (kind) { // 玩家揮劍；回傳 {dmg, zone}
    if (B.dead || B.phase === 0 || high(player)) return null;
    const a = player.pos, fw = player.forward();
    const reach = player.ATK_RANGE;
    const zones = {
      belly: () => { const c = P(); return Math.hypot(a.x - c.x, a.z - c.z) <= 5.2 + reach; },
      body: () => { const c = P(); return Math.hypot(a.x - c.x, a.z - c.z) <= 5.2 + reach; },
      neck: () => { const h = headPos(); return Math.hypot(a.x - h.x, a.z - h.z) <= reach + 2.2; },
      head: () => { const h = headPos(); return Math.hypot(a.x - h.x, a.z - h.z) <= reach + 2.2; },
      foot: () => { const f = V(P().x + dir().x * 8, 0, P().z + dir().z * 8); return Math.hypot(a.x - f.x, a.z - f.z) <= reach + 2.6; },
    };
    const facing = (px, pz) => { const to = V(px - a.x, 0, pz - a.z).normalize(); return fw.dot(to) > 0.15; };
    const w = B.window;
    if (w) {
      const kinds = w.kind === 'all' ? ['belly', 'neck', 'head', 'foot'] : w.kind === 'belly+neck' ? ['belly', 'neck'] : [w.kind];
      for (const k of kinds) {
        const tp = k === 'belly' ? P() : k === 'foot' ? V(P().x + dir().x * 8, 0, P().z + dir().z * 8) : headPos();
        if (zones[k]() && facing(tp.x, tp.z)) { B.damage(w.dmg); return { dmg: w.dmg, zone: k, window: true }; }
      }
    }
    if (B.phase !== 2 && B.colliderOn && zones.body() && facing(P().x, P().z)) { B.damage(HP_PCT.chip); return { dmg: HP_PCT.chip, zone: 'shell', window: false }; }
    return { dmg: 0, zone: 'miss', window: false };
  };
  B.damage = function (d) {
    const floor = B.phase === 1 ? HP_P1_END : B.phase === 2 ? HP_P2_END : 0;
    B.hp = Math.max(floor, B.hp - d); B.flash = 1; B.stats.hits++;
    if (B.phase === 1 && B.hp <= HP_P1_END) { B.pending = 2; B.int = true; closeWindow(); }
    else if (B.phase === 2 && B.hp <= HP_P2_END) { B.pending = 3; B.int = true; closeWindow(); }
    else if (B.phase === 3 && B.hp <= 0) { B.killed = true; B.int = true; closeWindow(); }
  };

  // ---------------- 通用：衝撞（負碑衝撞 / 殘碑衝撞） ----------------
  function* chargeMove(spec, rubble) {
    const tl = Math.max(spec.tele, MIN_TELEGRAPH);
    setCur(spec.name, 'tele', tl);
    let locked = false, d0 = dir(), len = spec.laneL, halfW = spec.laneW / 2;
    yield* span(tl, (k, dt) => {
      if (!locked) { turnTo(B.tgt.pos.x, B.tgt.pos.z, 2.2 * speedMul(), dt); if (k > 0.55) locked = true; }
      d0 = dir(); len = maxLen(P(), d0, spec.laneL);
      // 伏低頂碑：身體壓低、頭縮進殼口往下、後肢刨地；負碑版碑身往前傾（頂碑），殘碑版沒有碑、改成頭往前探低
      const e = ease(k);
      T.lift = -0.5 * e; T.pitch = 0.05 * e; T.hind = Math.sin(B.time * 22) * 0.45 * k; T.tail = Math.sin(B.time * 9) * 0.25 * k;
      if (rubble) { T.neckPull = -0.6 * e; T.neckPitch = 0.12 * e; T.jaw = 0.12 * e; T.foreL = T.foreR = 0.35 * e; }
      else { T.neckPull = TUCK.pull * e; T.neckPitch = TUCK.pitch * e; T.steleX = 0.3 * e; T.foreL = T.foreR = 0.25 * e; }
      tele.lane(P().x, P().z, d0.x, d0.z, halfW, len, k);
    });
    if (B.int) { tele.clear(); return; }
    tele.clear(); setCur(spec.name, 'act', len / (rubble ? 40 : 21)); note(`act:${spec.name}`);
    const struck = new Set(); let stuck = null; const dur = len / (rubble ? 40 : 21);
    const start = P().clone();
    yield* span(dur, (k) => {
      if (stuck) return;
      P().x = start.x + d0.x * len * k; P().z = start.z + d0.z * len * k; T.walk = 0; T.pitch = 0.16; T.neckPull = rubble ? 0.8 : TUCK.pull; T.neckPitch = rubble ? T.neckPitch : TUCK.pitch; T.hind = Math.sin(B.time * 30) * 0.25; T.lift = -0.2; T.steleX = rubble ? 0 : 0.18;
      strike((f) => { const r = rel(f.pos); return r.al > -5.5 && r.al < 7.5 && Math.abs(r.la) < halfW + 0.8; }, { dmg: spec.dmg, block: spec.block, knock: 3 }, P(), { down: 1.5 }, struck);
      if (rubble) for (const f of B.frags) {
        if (f.gone) continue; const fx_ = f.mesh.position, fr = V(fx_.x - P().x, 0, fx_.z - P().z), al = fr.dot(d0), la = fr.dot(V(-d0.z, 0, d0.x));
        if (al > 3 && al < 10.5 && Math.abs(la) < halfW + 1.4) { stuck = f; break; }
      }
    });
    if (B.int) return;
    if (stuck) {
      stuck.hits++; fxp.debris(stuck.mesh.position.x, 1.2, stuck.mesh.position.z, 26);
      if (stuck.hits >= 2) { shatterFrag(stuck); }
      T.pitch = 0.2; T.neckPull = 1.2; setCur(spec.name, 'rec', spec.stuck);
      openWindow('head', spec.stuck, HP_PCT.windowHead, '頭卡進碎石');
      yield* wait(spec.stuck); closeWindow();
    } else {
      T.pitch = 0.12; T.neckPull = 0; T.neckPitch = 0; setCur(spec.name, 'rec', rubble ? 1.5 : 2.5);
      if (!rubble) { openWindow('neck', 2.5, HP_PCT.windowNeck, '側腹與頸側露出'); yield* wait(2.5); closeWindow(); }
      else yield* wait(1.4);
    }
  }

  function shatterFrag(f) {
    f.gone = true; f.mesh.visible = false; world.extraColliders.splice(world.extraColliders.indexOf(f.col), 1);
    fxp.debris(f.mesh.position.x, 1.4, f.mesh.position.z, 46); fxp.dust(f.mesh.position.x, 0.4, f.mesh.position.z, 16); note('frag-shatter');
  }

  // ---------------- Phase 1 招式 ----------------
  function* stomp() {
    const S = MOVES.stomp, tl = Math.max(S.tele, MIN_TELEGRAPH), side = Math.random() < 0.5 ? 'foreL' : 'foreR';
    setCur(S.name, 'tele', tl); let target = null, dd = 0;
    yield* span(tl, (k, dt) => {
      if (k < 0.6) turnTo(B.tgt.pos.x, B.tgt.pos.z, 1.2, dt);
      const d = dir(); target = V(P().x + d.x * 8.5, 0, P().z + d.z * 8.5);
      // 抬爪：一隻前肢高舉、身體往另一側傾、抬起前半身，頭轉向抬腳那側
      { const e = ease(k), sg = side === 'foreL' ? 1 : -1; T[side] = -1.3 * e; T.roll = 0.13 * sg * e; T.lift = 0.3 * e; T.pitch = -0.1 * e; T.neckYaw = 0.25 * sg * e; T.neckPitch = -0.2 * e; T.steleX = 0.14 * k; T.neckPull = 0.6 * k; }
      dd += dt; if (dd > 0.07) { dd = 0; const s = steleTop(); fxp.drip(s.x, s.y, s.z); }
      tele.circle(target.x, target.z, S.radius, k);
    });
    if (B.int) { tele.clear(); return; }
    tele.clear(); setCur(S.name, 'act', 0.2); T[side] = 0.15; T.roll = 0; T.lift = -0.15; T.pitch = 0.06; note('act:踏地');
    yield* wait(0.18); if (B.int) return;
    fxp.dust(target.x, 0.2, target.z, 26); fxp.debris(target.x, 0.4, target.z, 14);
    strike((f) => dist2(f.pos, target) <= S.radius, { dmg: S.dmg }, target, { down: 1.5, knock: 2 });
    T[side] = 0; T.steleX = 0.02; T.lift = 0; T.pitch = 0; T.neckYaw = 0; T.neckPitch = 0; setCur(S.name, 'rec', 1.5);
    openWindow('foot', 1.5, HP_PCT.windowFoot, '前肢陷進地坪縫'); yield* wait(1.5); closeWindow();
  }

  function* rearUp() {
    const S = MOVES.rear, tl = Math.max(S.tele, MIN_TELEGRAPH); setCur(S.name, 'tele', tl);
    let d0 = dir();
    yield* span(tl, (k, dt) => {
      if (k < 0.5) turnTo(B.tgt.pos.x, B.tgt.pos.z, 1.3, dt); d0 = dir();
      T.pitch = -1.05 * ease(k); T.steleX = -0.22 * k; T.neckPull = -0.6 * k; T.neckPitch = -0.5 * k; T.foreL = T.foreR = -0.75 * k; T.jaw = 0.3 * k; T.tail = 0; T.lift = 0.1 * k;   // 立身：前半身抬起、雙前肢高舉張開、張口
      T.shake = k > 0.6 ? 1 : 0; tele.fan(P().x, P().z, d0.x, d0.z, S.radius, THREE.MathUtils.degToRad(S.fanDeg / 2), k);
      if (k > 0.35 && Math.random() < 0.15) { const s = steleTop(); fxp.debris(s.x, s.y - 3, s.z, 1, 0x9c9a92); }
    });
    if (B.int) { tele.clear(); return; }
    setCur(S.name, 'act', 0.45); note('act:立身前撲'); T.shake = 0;
    const start = P().clone(); let blocked = false, evald = false;
    yield* span(0.45, (k) => {
      T.pitch = lerp(-1.05, 0.1, ease(k)); T.steleX = lerp(-0.22, 0.08, k); T.neckPull = 0; T.neckPitch = 0.2 * k; T.foreL = T.foreR = 0.4 * k;
      const nx = start.x + d0.x * 4 * ease(k), nz = start.z + d0.z * 4 * ease(k); if (inBounds(nx, nz)) { P().x = nx; P().z = nz; }
      if (k > 0.62 && !evald) {
        evald = true;
        fxp.dust(P().x + d0.x * 6, 0.3, P().z + d0.z * 6, 30);
        blocked = strike((f) => { const r = rel(f.pos); return r.al > -1 && r.d <= S.radius && Math.abs(Math.atan2(r.la, r.al)) <= THREE.MathUtils.degToRad(S.fanDeg / 2); },
          { dmg: S.dmg, block: S.block, knock: 3 }, P(), { down: 2 }) === 'blocked';
      }
    });
    tele.clear(); if (B.int) return;
    if (blocked) {
      const nearPond = pondSdf(P().x, P().z) < 10.5, win = nearPond ? 2 : S.windowBelly;
      setCur(S.name, 'rec', win + 0.8); say(nearPond ? '擋下了！但離池太近，腹甲只露 2 秒' : '擋下撲擊！腹甲朝天 4 秒——Switch！', 2.4);
      yield* span(0.5, (k) => { T.pitch = lerp(0.1, -2.0, ease(k)); T.steleX = -0.1; T.neckPull = -0.3; T.neckPitch = -0.7 * k; T.foreL = T.foreR = -0.9 * k; });
      if (B.int) return;
      openWindow('belly', win, HP_PCT.windowBelly, '腹甲朝天'); fxp.dust(P().x, 0.3, P().z, 24);
      let t = 0; while (t < win && !B.int) { t += B.dt; T.hind = Math.sin(B.time * 7) * 0.5; if (B.cur) B.cur.t = t; yield; }
      closeWindow(); if (B.int) return;
      yield* span(0.9, (k) => { T.pitch = lerp(-2.0, 0, ease(k)); T.neckPitch = 0; T.foreL = T.foreR = 0; T.hind = 0; });
    } else {
      setCur(S.name, 'rec', 1.8); openWindow('belly', S.windowMiss, HP_PCT.windowBelly, '撲空，腹甲短暫露出'); yield* wait(S.windowMiss); closeWindow();
      yield* span(0.7, (k) => { T.pitch = lerp(0.1, 0, k); T.foreL = T.foreR = 0; T.neckPitch = 0; });
    }
  }

  function* sweepMove() {
    const S = MOVES.sweep, tl = Math.max(S.tele, MIN_TELEGRAPH), side = Math.random() < 0.5 ? 1 : -1; setCur(S.name, 'tele', tl);
    let d0 = dir();
    yield* span(tl, (k, dt) => {
      if (k < 0.4) turnTo(B.tgt.pos.x, B.tgt.pos.z, 1.2, dt); d0 = dir();
      // 轉身橫甩：頭回望肩後、碑往同側傾、尾巴先甩到反側蓄力、身體壓低側傾
      { const e = ease(k); T.neckYaw = 1.2 * side * e; T.steleZ = 0.32 * side * e; T.neckPull = 0.5 * k; T.tail = -0.9 * side * e; T.roll = 0.12 * side * e; T.lift = -0.25 * e; T.foreL = side > 0 ? -0.35 * e : 0.2 * e; T.foreR = side > 0 ? 0.2 * e : -0.35 * e; }
      tele.fan(P().x, P().z, -d0.x, -d0.z, S.radius, Math.PI / 2, k);
    });
    if (B.int) { tele.clear(); return; }
    setCur(S.name, 'act', 0.55); note('act:碑尾橫掃'); let ev = false; const y0 = B.yaw;
    yield* span(0.55, (k) => {
      B.yaw = y0 + side * 1.7 * ease(k); T.steleZ = lerp(0.32 * side, -0.35 * side, ease(k)); T.neckYaw = lerp(1.2 * side, 0.1, k); T.tail = lerp(-0.9 * side, 0.7 * side, ease(k)); T.roll = lerp(0.12 * side, -0.08 * side, k);
      if (k > 0.45 && !ev) { ev = true; strike((f) => { const r = rel(f.pos); return r.al < 0.5 && r.d <= S.radius; }, { dmg: S.dmg, block: S.block, knock: S.knock }, P(), { down: 0.8 }); fxp.dust(P().x - d0.x * 7, 0.3, P().z - d0.z * 7, 22); }
    });
    tele.clear(); if (B.int) return;
    setCur(S.name, 'rec', 2); openWindow('neck', 2, HP_PCT.windowNeck, '碑身慣性拉住牠，頸側朝向掃擊起點'); yield* wait(2); closeWindow();
    T.steleZ = 0; T.neckYaw = 0; T.tail = 0; T.roll = 0; T.lift = 0; T.foreL = T.foreR = 0;
  }

  // ---------------- Phase 3 招式 ----------------
  function* crack() {
    const S = MOVES.crack; setCur(S.name, 'tele', S.tele); say('石碑出現裂紋——瓷器開片般的脆響！退出 10 m 或招架', 2.2);
    yield* span(S.tele, (k) => {
      T.shake = 1; T.steleZ = Math.sin(B.time * 40) * 0.03 * k; T.pitch = 0.05 * k;
      // 縮頭伏甲：頭頸整段縮回殼口、四肢往外撐地、身體壓到最低——碑在背上發抖
      { const e = ease(k); T.neckPull = TUCK.pull * e; T.neckPitch = TUCK.pitch * e; T.lift = -0.55 * e; T.foreL = T.foreR = 0.5 * e; T.hind = 0.3 * e; T.tail = 0; }
      tele.circle(P().x, P().z, S.radius, k);
      rig.mats.forEach((m) => { if (m.emissive) m.userData.crack = k; });
      if (Math.random() < 0.3) { const s = steleTop(); fxp.debris(s.x, s.y - 2, s.z, 2, 0xcfcac0); }
    });
    if (B.int) { tele.clear(); return; }
    tele.clear(); T.shake = 0; setCur(S.name, 'act', 0.3); note('act:碑裂');
    splitStele(); fxp.debris(P().x, 7, P().z, 80, 0xd4d0c6);
    strike((f) => dist2(f.pos, P()) <= S.radius, { dmg: S.dmg, block: S.block, knock: 2 }, P(), { down: 0.6 });
    T.pitch = 0.18; T.neckPull = 0; T.neckPitch = 0.3; T.foreL = T.foreR = 0.3; T.lift = -0.2;
    setCur(S.name, 'rec', S.window); openWindow('all', S.window, HP_PCT.windowAll, '重心突變失衡，全身暴露'); say('碑裂！贔屓全身暴露 3 秒——集火！', 2.2);
    yield* wait(S.window); closeWindow(); poseReset(); rig.mats.forEach((m) => { m.userData.crack = 0; });
  }

  function splitStele() {
    const slots = [[-14, -34], [14, -34], [-15, -24], [15, -24]];
    scene.updateMatrixWorld(true);
    rig.frags.forEach((f, i) => {
      const s = slots[i % slots.length]; scene.attach(f);
      const mesh = f; const g = 14, Tm = 1.25 + i * 0.08;
      const v = V((s[0] - mesh.position.x) / Tm, 0, (s[1] - mesh.position.z) / Tm); v.y = (0.3 - mesh.position.y) / Tm + 0.5 * g * Tm;
      const col = { x: s[0], z: s[1], r: 1.5 };
      const rec = { mesh, v, spin: V((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6), flying: true, t: 0, T: Tm, g, hits: 0, gone: false, target: s, col };
      B.frags.push(rec);
    });
  }
  function updateFrags(dt) {
    for (const f of B.frags) {
      if (!f.flying || f.gone) continue;
      f.t += dt; f.v.y -= f.g * dt; f.mesh.position.addScaledVector(f.v, dt);
      f.mesh.rotation.x += f.spin.x * dt; f.mesh.rotation.y += f.spin.y * dt; f.mesh.rotation.z += f.spin.z * dt;
      if (f.t >= f.T) {
        f.flying = false; f.mesh.position.x = f.target[0]; f.mesh.position.z = f.target[1];
        f.mesh.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * 6.28, (Math.random() - 0.5) * 0.25); f.mesh.scale.setScalar(1.35);
        f.mesh.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(f.mesh); f.mesh.position.y -= bb.min.y;
        world.extraColliders.push(f.col); fxp.dust(f.target[0], 0.3, f.target[1], 22); fxp.debris(f.target[0], 0.6, f.target[1], 18);
        for (const w of foes()) if (Math.hypot(w.pos.x - f.target[0], w.pos.z - f.target[1]) < 2.2) w.knock.add(V(w.pos.x - f.target[0], 0, w.pos.z - f.target[1]).normalize().multiplyScalar(2.5));
      }
    }
  }

  function* tripleLunge() {
    const S = MOVES.triple; let blockedByRubble = false;
    for (let i = 0; i < 3 && !blockedByRubble; i++) {
      setCur(`${S.name}（第 ${i + 1} 撲）`, 'tele', MIN_TELEGRAPH);
      let d0 = dir(); if (i > 0) aimNearest();                            // 二、三撲改朝最近的人
      yield* span(Math.max(S.tele, MIN_TELEGRAPH), (k, dt) => {
        if (k < 0.7) turnTo(B.tgt.pos.x, B.tgt.pos.z, 3.2, dt); d0 = dir();
        // 卸甲三連撲：伏低、頭頸往前探、張口、雙前肢往後收（蓄力彈出）、尾巴上翹
        { const e = ease(k); T.lift = -0.5 * e; T.pitch = 0.04 * e; T.neckPull = -0.8 * e; T.neckPitch = 0.1 * e; T.jaw = 0.35 * e; T.foreL = T.foreR = 0.5 * e; T.hind = 0.3 * k; T.tail = Math.sin(B.time * 14) * 0.2 * k; }
        tele.lane(P().x, P().z, d0.x, d0.z, 2.6, maxLen(P(), d0, S.len), k);
      });
      if (B.int) { tele.clear(); return; }
      tele.clear(); setCur(`${S.name}（第 ${i + 1} 撲）`, 'act', 0.34);
      const len = maxLen(P(), d0, S.len), start = P().clone(), struck = new Set();
      yield* span(0.34, (k) => {
        P().x = start.x + d0.x * len * ease(k); P().z = start.z + d0.z * len * ease(k); T.neckPull = lerp(-0.7, -1.4, k); T.pitch = 0.18; T.jaw = 0.5 * (1 - k); T.lift = lerp(-0.55, 0, k); T.foreL = T.foreR = lerp(0.5, -0.4, k);
        strike((f) => { const r = rel(f.pos); return r.al > -4.5 && r.al < 8 && Math.abs(r.la) < 3.6; }, { dmg: S.dmg, block: S.block, knock: 1.5 }, P(), { down: i === 2 ? 1.5 : 0 }, struck);
        for (const f of B.frags) if (!f.gone && !f.flying) {
          const fr = V(f.mesh.position.x - P().x, 0, f.mesh.position.z - P().z); if (fr.dot(d0) > 3 && fr.dot(d0) < 9.5 && Math.abs(fr.dot(V(-d0.z, 0, d0.x))) < 3) { blockedByRubble = true; }
        }
      });
      T.jaw = 0; T.neckPull = 0; T.lift = 0; T.foreL = T.foreR = 0; T.neckPitch = 0; if (B.int) return;
      yield* wait(0.1);
      if (blockedByRubble) { say('撲擊被殘碑擋下——直接喘息', 1.6); fxp.debris(P().x + d0.x * 8, 1, P().z + d0.z * 8, 20); }
    }
    T.pitch = 0.08; setCur(S.name, 'rec', S.rest);
    openWindow('neck', S.rest, HP_PCT.windowNeck, '三連撲後喘息，頸側朝上'); yield* wait(S.rest); closeWindow();
  }

  function* spinMove() {
    const S = MOVES.spin, tl = Math.max(S.tele, MIN_TELEGRAPH); setCur(S.name, 'tele', tl);
    yield* span(tl, (k) => { const e = ease(k);   // 甩尾旋身：整身先往反方向扭（蓄力）、四肢撐高、尾巴甩到一側、頭縮回
      T.pitch = -0.08 * e; T.lift = 0.3 * e; T.twist = -0.45 * e; T.tail = 1.0 * e; T.roll = -0.1 * e; T.neckPull = 1.5 * k; T.neckYaw = -0.4 * e; T.foreL = T.foreR = -0.3 * e; T.steleZ = 0.2 * k; T.hind = 0.2; tele.circle(P().x, P().z, S.radius, k); if (k > 0.5 && Math.random() < 0.2) fxp.dust(P().x + (Math.random() - 0.5) * 9, 0.2, P().z + (Math.random() - 0.5) * 9, 1); });
    if (B.int) { tele.clear(); return; }
    tele.clear(); setCur(S.name, 'act', 0.8); note('act:甩尾旋身'); const y0 = B.yaw; let ev = false;
    yield* span(0.8, (k) => {
      B.yaw = y0 + Math.PI * 2 * ease(k); T.steleZ = 0.25; T.neckYaw = 0.5; T.twist = 0; T.tail = -0.6; T.lift = 0; T.roll = 0.08;
      if (k > 0.25 && !ev) { ev = true; strike((f) => dist2(f.pos, P()) <= S.radius, { dmg: S.dmg, block: S.block, knock: S.knock }, P(), { down: 0.8 }); fxp.dust(P().x, 0.3, P().z, 36); }
    });
    if (B.int) return;
    setCur(S.name, 'rec', S.dizzy); openWindow('head', S.dizzy, HP_PCT.windowHead, '旋後頭暈，頭部側面露出');
    yield* span(S.dizzy, (k) => { T.neckYaw = Math.sin(k * 14) * 0.5; T.steleZ = 0; T.pitch = 0.12; }); closeWindow(); poseReset();
  }

  // ---------------- 階段轉場 ----------------
  function* pathMove(points, speed, afterEach) { // points: [{x,y,z,pitch}] 沿折線移動
    for (const p of points) {
      const from = P().clone(), dist = Math.hypot(p.x - from.x, p.z - from.z, (p.y ?? from.y) - from.y) || 1, dur = dist / speed;
      const yaw0 = B.yaw, yawT = Math.atan2(p.x - from.x, p.z - from.z);
      yield* span(dur, (k) => {
        const e = k;
        P().x = lerp(from.x, p.x, e); P().z = lerp(from.z, p.z, e);
        P().y = p.rampY ? rampY(P().z) : lerp(from.y, p.y ?? from.y, ease(k));
        if (Math.hypot(p.x - from.x, p.z - from.z) > 0.5) B.yaw = yaw0 + angDiff(yaw0, yawT) * Math.min(1, k * 4);
        T.pitch = p.pitch ?? 0; T.walk = 1; if (afterEach) afterEach(k);
      });
      T.walk = 0;
    }
  }
  let splashed = false;
  const splashCheck = () => { const y = P().y; if (!splashed && y > -4.6 && y < -3.4) { splashed = true; fxp.splash(P().x, P().z, 70, 9); } if (y < -6) splashed = false; };

  function* intro() { // 登場：從池底沿石坡爬上岸，池水順背甲與碑身流下
    B.phase = 0; B.colliderOn = false; setCur('登場', 'act', 9);
    P().set(0, Y_LURK, -3); B.yaw = Math.PI; poseReset(); say('院門在身後闔上，池水翻湧——贔屓從殿前大池爬上岸', 3.4);
    yield* wait(1.6);
    yield* pathMove([{ x: 0, y: Y_LURK, z: -7.5, pitch: -0.05 }, { x: 0, z: -10.5, y: -6.5, pitch: -0.45 }], 6, splashCheck);
    yield* pathMove([{ x: 0, z: -20, y: 0, rampY: true, pitch: -0.5 }], 3.2, (k) => { splashCheck(); const s = steleTop(); if (Math.random() < 0.5) fxp.drip(s.x, s.y - 1, s.z); });
    yield* pathMove([{ x: 0, z: -29, y: 0, pitch: 0 }], 3.2);
    B.yaw = Math.PI; for (let k = 0; k < 1; k += B.dt / 1.2) { turnTo(B.tgt.pos.x, B.tgt.pos.z, 1.0, B.dt); yield; }
  }

  function* dive(toPhase) { // 回池：走到坡頂 → 下坡 → 下潛
    B.colliderOn = false; closeWindow(); poseReset();
    const here = P();
    yield* pathMove([{ x: 0, z: -27, y: 0 }], 5);
    yield* pathMove([{ x: 0, z: -20, y: 0, pitch: 0.2 }], 4.5);
    yield* pathMove([{ x: 0, z: -10.5, y: -6.5, rampY: true, pitch: 0.5 }], 4, splashCheck);
    yield* pathMove([{ x: 0, z: -6, y: Y_LURK, pitch: 0.1 }], 4, splashCheck);
    void here; void toPhase; poseReset(); T.pitch = 0;
  }

  function* surfaceToPlatform() { // Phase 2 → 3：浮上、爬坡、登岸
    B.colliderOn = false; closeWindow(); poseReset();
    const cx = P().x, cz = P().z;
    yield* pathMove([{ x: 0, y: Y_LURK, z: -6.5, pitch: 0 }], 7);
    yield* pathMove([{ x: 0, z: -10.5, y: -6.5, pitch: -0.45 }], 5, splashCheck);
    yield* pathMove([{ x: 0, z: -20, y: 0, rampY: true, pitch: -0.5 }], 3.4, splashCheck);
    yield* pathMove([{ x: 0, z: -28, y: 0, pitch: 0 }], 4);
    void cx; void cz; U.uRipple.value = 0;
  }

  // ---------------- Phase 1 / 3 主迴圈 ----------------
  function pickMove1() {
    if (B.force) { const f = B.force; B.force = null; return f; } // 偵錯：指定下一招
    const r = rel(B.tgt.pos), ang = Math.abs(Math.atan2(r.la, r.al)), d = r.d, opts = [];
    if (d > 11) opts.push(['charge', 4]);
    if (d < 15 && ang < 1.3) opts.push(['stomp', 2.5]);
    if (d < 17 && ang < 0.9) opts.push(['rear', 3.5]);
    if (ang > 1.3 && d < 14) opts.push(['sweep', 4]);
    if (!opts.length) opts.push(['charge', 1], ['rear', 1]);
    const bag = opts.filter(([n]) => n !== B.lastMove); const pool = bag.length ? bag : opts;
    let s = pool.reduce((a, [, w]) => a + w, 0) * Math.random();
    for (const [n, w] of pool) { s -= w; if (s <= 0) return n; }
    return pool[0][0];
  }
  function* phase1() {
    B.phase = 1; B.colliderOn = true; B.int = false; say('Phase 1：負碑重壓——看地上條紋影被切斷的方向', 2.8);
    while (B.hp > HP_P1_END && !B.int) {
      aim(); yield* walkTo(() => rel(B.tgt.pos).d < 11, 4);
      if (B.int) break;
      const pick = pickMove1(); B.lastMove = pick; poseReset(); if (pick === 'rear') aim('rear');
      if (pick === 'charge') yield* chargeMove(MOVES.charge, false); else if (pick === 'stomp') yield* stomp(); else if (pick === 'rear') yield* rearUp(); else yield* sweepMove();
      poseReset(); setCur('', 'idle', 0); yield* wait(0.5);
    }
    B.int = false; closeWindow(); tele.clear(); poseReset();
  }
  function* phase3() {
    B.phase = 3; B.colliderOn = true; B.int = false; B.pending = 0;
    yield* crack(); B.lastMove = 'crack';
    while (!B.killed) {
      aim(); yield* walkTo(() => rel(B.tgt.pos).d < 12, 3, 5);
      if (B.killed) break;
      const opts = ['triple', 'spin', 'rubble'].filter((n) => n !== B.lastMove); const pick = B.force && opts.concat(B.lastMove).includes(B.force) ? B.force : opts[Math.floor(Math.random() * opts.length)]; B.force = null; B.lastMove = pick; poseReset();
      if (pick === 'triple') yield* tripleLunge(); else if (pick === 'spin') yield* spinMove(); else yield* chargeMove(MOVES.rubble, true);
      poseReset(); setCur('', 'idle', 0); yield* wait(0.35);
    }
    B.int = false; closeWindow(); tele.clear();
  }

  // ---------------- Phase 2：入池・倒影 ----------------
  const p2 = B.p2;
  function lurkPos(a) { return V(POND.x + Math.cos(a) * 6, Y_LURK + (flags.shallow ? 1.5 + Math.sin(B.time * 0.5) * 0.9 : 0), POND.z + Math.sin(a) * 6); }
  // 游向：身體轉向實際的位移方向（頭在前），轉身速率有上限；看得出牠往哪裡游，靠的就是頭朝向與身後的尾跡一致
  function swimHeading(prev, dt, rate) {
    const vx = P().x - prev.x, vz = P().z - prev.z, sp = Math.hypot(vx, vz) / Math.max(dt, 1e-4);
    B.swimSpeed = sp;
    if (sp > 0.15) B.yaw += clamp(angDiff(B.yaw, Math.atan2(vx, vz)), -rate * dt, rate * dt);
  }
  function* phase2() {
    B.phase = 2; B.colliderOn = false; B.int = false; U.uBulge.value.set(0, 0, 0, 2.4); closeWindow(); poseReset();
    say('Phase 2：入池・倒影——平台上只看得到倒影。切到照影亭（V）看水下的影子', 3.4);
    let a = 0, tide = false, tgt = -1, lastTarget = -1, approachFrom = P().clone();
    const I = P2.surfacing_interval_sec, L = P2.observer_lead_sec, F = flags.frontTelegraph;
    p2.c = 10; // 第一輪少等 8 秒；之後每輪嚴格 18 秒
    while (!B.int) {
      const dt = B.dt; p2.c += dt; a += dt * 0.32; const c = p2.c;
      const prev = P().clone();
      for (const k of ['east', 'west']) p2.blind[k] = Math.max(0, p2.blind[k] - dt);
      U.uRipple.value = Math.max(0, U.uRipple.value - dt / (flags.rippleBlind + 2));
      // 池面訊號：前排唯一看得到的水包（frontline_telegraph_sec）
      const bulgeOn = tgt >= 0 && c >= I - F && c < I; const bh = bulgeOn ? 0.75 * ((c - (I - F)) / F) : 0;
      p2.bulge = bh; U.uBulge.value.set(tgt >= 0 ? world.lanterns[tgt].water.x : 0, tgt >= 0 ? world.lanterns[tgt].water.z : 0, bh, 2.4);
      if (bulgeOn) { setCur('水包鼓起', 'tele', F); B.cur.t = c - (I - F); }
      // 選目標：浮出前 observer_lead_sec 秒
      if (tgt < 0 && c >= I - L) {
        if (B.forceTarget >= 0) { tgt = B.forceTarget; B.forceTarget = -1; } else do { tgt = Math.floor(Math.random() * 6); } while (tgt === lastTarget);
        lastTarget = tgt; p2.target = tgt; p2.lead = true; approachFrom = P().clone(); p2.leadT = 0; note(`approach:${tgt + 1}`);
      }
      if (tgt >= 0 && c < I) {
        p2.leadT += dt; const k = clamp((c - (I - L)) / L, 0, 1), d = world.lanterns[tgt].dir, rch = world.lanterns[tgt].reach;
        const goal = V(POND.x + d.x * (rch - 11.5), Y_APPROACH, POND.z + d.z * (rch - 11.5)); const e = ease(k);
        P().set(lerp(approachFrom.x, goal.x, e), lerp(approachFrom.y, goal.y, e), lerp(approachFrom.z, goal.z, e));
        swimHeading(prev, dt, 3.2); T.pitch = -0.05 * k; T.walk = 0.5; T.hind = Math.sin(B.time * 3) * 0.4; T.foreL = T.foreR = Math.sin(B.time * 3 + 1) * 0.35;
        T.neckPull = -0.9 * e; T.neckPitch = -0.25 * e; T.jaw = k > 0.7 ? 0.3 * (k - 0.7) / 0.3 : 0;   // 撲咬前：頭頸往前伸長、仰向水面，最後張口
      } else if (tgt < 0) { // 潛行繞圈
        P().lerp(lurkPos(a), 1 - Math.exp(-3 * dt)); swimHeading(prev, dt, 2.2); T.pitch = 0; T.neckPull = 0; T.neckPitch = 0; T.jaw = 0; T.walk = 0.5; T.hind = Math.sin(B.time * 2) * 0.35; T.foreL = T.foreR = Math.sin(B.time * 2 + 1) * 0.3;
      }
      // 潛流拍岸：兩次撲咬的中段（約第 9 秒）
      if (!tide && tgt < 0 && c >= 9 && c < 9.2) { tide = true; yield* tideMove(); tide = false; if (B.int) break; yield; continue; }
      // 浮出
      if (tgt >= 0 && c >= I) {
        yield* surfaceBite(tgt); if (B.int) break;
        p2.c = 0; tgt = -1; p2.lead = false; p2.target = -1; U.uBulge.value.z = 0; yield; continue;
      }
      yield;
    }
    B.int = false; closeWindow(); U.uBulge.value.z = 0; U.uDraw.value = 0; p2.lead = false;
  }

  function* tideMove() {
    const S = MOVES.tide; setCur(S.name, 'tele', S.tele); say('水面退下了——退開池邊 2 m！', 1.6);
    yield* span(Math.max(S.tele, MIN_TELEGRAPH), (k, dt) => { p2.c += dt; U.uDraw.value = 0.95 * ease(k);
      { const e = ease(k); T.walk = 0; T.lift = -0.4 * e; T.foreL = T.foreR = -0.9 * e; T.hind = -0.5 * e; T.neckPull = 1.2 * e; T.tail = 0; }   // 潛流：四肢張開往前划、身體貼底蓄力（從觀測亭看得出四肢大張）
      const a = B.time * 0.9, prev = P().clone(); P().lerp(V(POND.x + Math.cos(a) * 11, Y_APPROACH, POND.z + Math.sin(a) * 11), 0.04); swimHeading(prev, dt, 2.5); });
    if (B.int) { U.uDraw.value = 0; return; }
    setCur(S.name, 'act', 0.5); note('act:潛流拍岸'); T.foreL = T.foreR = 0.7; T.hind = 0.5; T.lift = 0;
    strike((f) => pondSdf(f.pos.x, f.pos.z) <= S.edge + 0.6, { dmg: S.dmg, block: null, knock: S.push }, V(POND.x, 0, POND.z));
    fxp.splash(POND.x + Math.sin(B.time) * 12, POND.z - 16, 30, 5);
    yield* span(0.5, (k, dt) => { p2.c += dt; U.uDraw.value = lerp(0.95, -0.35, ease(Math.min(1, k * 1.6))); });
    yield* span(0.6, (k, dt) => { p2.c += dt; U.uDraw.value = lerp(-0.35, 0, k); });
    U.uDraw.value = 0; poseReset(); setCur('', 'idle', 0);
  }

  function* surfaceBite(idx) {
    const l = world.lanterns[idx], d = l.dir, rch = l.reach, tang = V(-d.z, 0, d.x);
    setCur(MOVES.bite.name, 'act', 0.6); B.yaw = Math.atan2(d.x, d.z);
    // 判定：只有盾衛站定在這座燈籠前、面向池舉盾，才擋得下並把牠拖上岸。站在燈籠 3.4 m 內的其他人照未擋下處理；玩家橫劍只減傷。
    const src = V(l.water.x, 0, l.water.z), ally = B.ally, blocked = !!ally && ally.holdsLantern(idx);
    const from = P().clone(), shore = V(POND.x + d.x * (rch - 8.8) + tang.x * 2.4, -2.1, POND.z + d.z * (rch - 8.8) + tang.z * 2.4);
    if (blocked) shore.set(ally.pos.x - d.x * BITE_STOP, -3.4, ally.pos.z - d.z * BITE_STOP);     // 咬在盾面上：頭停在盾前
    p2.bites++; U.uRippleCenter.value.set(l.water.x, l.water.z); U.uRipple.value = 1;
    const side = world.pavilionSideFor(idx); p2.blind[side] = flags.rippleBlind; p2.blindDur = flags.rippleBlind;
    fxp.splash(l.water.x, l.water.z, 70, 10, undefined, 0.6, 0.55);   // 撲咬水花：顆粒小一點、半透明，招架擋咬時看得到龜頭（只改外觀，不改判定）
    const spec = { dmg: MOVES.bite.dmg, block: MOVES.bite.block, src, knock: 1, down: 0 }; let near = blocked;
    if (blocked) ally.takeHit({ ...spec, knock: 0 });
    else for (const f of foes().filter((q) => !high(q))) {
      if (Math.hypot(f.pos.x - l.stand.x, f.pos.z - l.stand.z) >= 3.4) continue; near = true;
      const res = f.takeHit(spec);
      if (res === 'blocked') { if (f === player) say('橫劍卸掉了力道，但拖不動牠——要靠盾衛的盾', 2.6); }
      else if (res === 'hit') {
        say(f === player ? '被咬住拖進水裡——推回平台中央，爬回需 4 秒' : '盾衛來不及舉盾，被拖進水裡——4 秒後爬回', 2.6);
        f.pos.set(f === player ? 0 : 2, 0, -27); f.stun = 4; f.knock.set(0, 0, 0);
      }
    }
    p2.last = { lantern: idx + 1, dragged: blocked, near }; note(`bite:${idx + 1}:${blocked ? 'dragged' : 'not-dragged'}`);
    yield* span(0.55, (k) => { const e = ease(k); P().set(lerp(from.x, shore.x, e), lerp(from.y, blocked ? shore.y : -3.6, e), lerp(from.z, shore.z, e)); T.pitch = lerp(0, blocked ? -0.3 : -0.25, e); T.neckPitch = blocked ? 0.35 * e : T.neckPitch; T.jaw = near && !blocked ? 0.7 : blocked ? 0.35 : 0.2; T.neckPull = -1.3 * e; });
    if (B.int) return;
    if (blocked) {
      p2.blocked++; B.colliderOn = true; setCur('被拖上岸', 'rec', P2.switch_window_sec); say('盾衛擋下了！贔屓被拖上岸，腹甲與頸側露出 6 秒——Switch！上前攻擊', 2.6);
      { // 拖上岸：前半身被拉上池緣石岸，後半身還在水裡
        const s0 = P().clone(), dr = V(POND.x + d.x * (rch - 4.2) - tang.x * 2.7, -1.0, POND.z + d.z * (rch - 4.2) - tang.z * 2.7);   // 往側邊讓開盾衛與燈籠
        yield* span(0.6, (k) => { const e = ease(k); P().set(lerp(s0.x, dr.x, e), lerp(s0.y, dr.y, e), lerp(s0.z, dr.z, e)); T.pitch = -0.32; T.neckPull = lerp(-1.3, 0, e); T.neckPitch = lerp(0.35, 0.75, e); T.jaw = 0.1; T.foreL = T.foreR = -0.6 * e; });
        fxp.splash(P().x + d.x * 3, P().z + d.z * 3, 50, 6); if (B.int) return;
      }
      openWindow('belly+neck', P2.switch_window_sec, 1.1, '腹甲與頸側同時可打');
      let t = 0; while (t < P2.switch_window_sec && !B.int) { t += B.dt; if (B.cur) B.cur.t = t; T.hind = Math.sin(B.time * 5) * 0.4; T.neckPitch = 0.75 + Math.sin(B.time * 3) * 0.04; yield; }
      closeWindow(); B.colliderOn = false; if (B.int) return;
    } else {
      yield* wait(near ? 0.8 : 0.5); if (B.int) return;
    }
    // 潛回
    const back = P().clone(); poseReset();
    yield* span(2.2, (k) => { P().set(lerp(back.x, POND.x + d.x * (rch - 12), ease(k)), lerp(back.y, Y_APPROACH, ease(k)), lerp(back.z, POND.z + d.z * (rch - 12), ease(k))); T.pitch = 0.25 * (1 - k); T.walk = 1; }); setCur('', 'idle', 0);
    U.uBulge.value.z = 0;
  }

  // ---------------- 死亡 ----------------
  function* defeat() {
    B.dead = true; B.colliderOn = false; tele.clear(); closeWindow(); setCur('討伐成功', 'act', 4);
    say('討伐成功——贔屓卸下了背了幾百年的重量', 5); poseReset();
    yield* span(2.5, (k) => { T.pitch = 0.2 * k; T.neckPull = 1.4 * k; T.neckPitch = 0.5 * k; T.foreL = T.foreR = 0.3 * k; T.jaw = 0.2 * k; });
    note('defeated'); while (true) yield;
  }

  // ---------------- 主時間軸 ----------------
  function* main() {
    if (startPhase <= 1) { yield* intro(); yield* phase1(); yield* dive(); }
    if (startPhase <= 2) { yield* phase2(); yield* surfaceToPlatform(); }
    yield* phase3();
    yield* defeat();
  }
  const co = main();

  // 偵錯：直接從 Phase 2 / 3 開始
  if (startPhase === 2) { B.hp = HP_P1_END; B.phase = 2; P().set(0, Y_LURK, -3); }
  if (startPhase === 3) { B.hp = HP_P2_END; B.phase = 3; P().set(0, 0, -29); B.yaw = Math.PI; }

  const tmpE = new THREE.Euler();
  B.update = function (dt, extra) {
    B.dt = dt; B.time += dt; B.flash = Math.max(0, B.flash - dt * 3.2);
    if (B.window) { B.window.t -= dt; if (B.window.t <= 0) B.window = null; }
    if (B.cur && B.cur.stage !== 'idle') { /* 時間由 span 推進 */ }
    co.next();
    updateFrags(dt);
    // 姿勢阻尼與套用
    for (const k of Object.keys(T)) C[k] = damp(C[k], T[k], rate[k] ?? 8, dt);
    const sw = Math.sin(B.time * 4.2) * 0.38 * C.walk;
    B.stroke = Math.sin(B.time * 4.2) * C.walk;                               // 前肢划水相位（給池水的漩渦用）
    rig.body.rotation.x = R0.body.r.x + C.pitch + (C.shake ? Math.sin(B.time * 70) * 0.012 : 0);
    rig.body.rotation.z = R0.body.r.z + C.roll; rig.body.rotation.y = R0.body.r.y + C.twist;
    rig.body.position.y = R0.body.p.y + Math.abs(Math.sin(B.time * 4.2)) * 0.12 * C.walk + C.lift;
    if (rig.tail) rig.tail.rotation.y = R0.tail.r.y + C.tail;
    { const want = tuckRoom(); B.room = (B.room || 0) + (want - (B.room || 0)) * Math.min(1, B.dt * 8); C.neckPull = Math.max(C.neckPull, B.room); }   // 縮頭讓開建築
    rig.neck.position.z = R0.neck.p.z - C.neckPull; rig.neck.rotation.set(R0.neck.r.x + C.neckPitch, R0.neck.r.y + C.neckYaw, 0);
    rig.head.scale.setScalar(1 - TUCK.shrink * clamp((C.neckPull - 2.5) / 1.5, 0, 1));
    if (rig.jaw) rig.jaw.rotation.x = R0.jaw.r.x + C.jaw;
    if (rig.foreL) rig.foreL.rotation.x = R0.foreL.r.x + C.foreL + sw; if (rig.foreR) rig.foreR.rotation.x = R0.foreR.r.x + C.foreR - sw;
    // 伏低時前肢肩關節往上收（手肘外翻），掌面留在地上，不會插進地坪
    if (rig.foreL) rig.foreL.position.y = R0.foreL.p.y - C.lift * 0.9; if (rig.foreR) rig.foreR.position.y = R0.foreR.p.y - C.lift * 0.9;
    if (rig.hindL) rig.hindL.rotation.x = R0.hindL.r.x + C.hind - sw; if (rig.hindR) rig.hindR.rotation.x = R0.hindR.r.x + C.hind + sw;
    if (rig.stele) { rig.stele.rotation.x = R0.stele.r.x + C.steleX; rig.stele.rotation.z = R0.stele.r.z + C.steleZ + (C.shake ? Math.sin(B.time * 55) * 0.02 : 0); }
    root.rotation.y = B.yaw; void tmpE;
    // 受擊閃光與裂紋
    rig.mats.forEach((m) => { if (m.emissive) { const cr = m.userData.crack || 0; m.emissive.setRGB(B.flash * 0.45 + cr * 0.12 * (0.5 + 0.5 * Math.sin(B.time * 30)), B.flash * 0.4 + cr * 0.1, B.flash * 0.3 + cr * 0.08); } });
    if (B.cur) { if (B.cur.stage === 'idle') B.cur = null; }
    // 看起來在水面下的碑頂：偶爾露出水面（淺水旗標）已由 lurk y 處理
    return B;
  };
  B.colliders = () => {
    if (!B.colliderOn) return [];
    const h = headPos(); return [{ x: P().x, z: P().z, r: 4.2 }, { x: h.x, z: h.z, r: 1.3 }, ];
  };
  B.dispose = () => {
    scene.remove(root);
    for (const f of B.frags) scene.remove(f.mesh);
    root.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { for (const k of Object.keys(m)) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
    for (const f of B.frags) f.mesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  };
  B.headPos = headPos; B.steleTop = steleTop; B.dir = dir;
  // 前肢掌位（世界座標）：肩關節往外、往前、往下各推一段，約是掌面划水的位置
  const footPos = (leg, side) => { if (!leg) return null; leg.updateWorldMatrix(true, false); return leg.localToWorld(V(side * 0.9, -1.2, 0.6)); };
  B.swimState = () => ({ pos: P(), yaw: B.yaw, speed: B.swimSpeed || 0, head: headPos(), stele: steleTop(), stroke: B.stroke || 0,
    footL: footPos(rig.foreL, 1), footR: footPos(rig.foreR, -1) });
  return B;
}
