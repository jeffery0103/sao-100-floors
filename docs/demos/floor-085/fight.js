// 第 85 層戰鬥：玩家連擊／劍技／閃避／格擋、野外魔物追擊與預兆攻擊、三頭漩渦 Boss 戰與結算。
// 規則與數值在 combat.js（純邏輯），這裡負責畫面、動作與輸入。
import * as T from '../floor-041/three.module.min.js';
import { PlayerCombat, PLAYER, STATUS, FOE_STATS, foeDamageMul, dealDamage, Trihead, TRIHEAD, angDiff , FOE_BODY, foeExp, bossExp } from './combat.js';
import { NODES, heightAt, walkable , WATER_LEVEL } from './data.js';

const IMPACT = 0.5; // 攻擊動作片段中的命中點比例
const BITE_CLIP = { L: 'BiteLeft', M: 'Bite', R: 'BiteRight' };
const HEAD_COL = { L: '#ff5a3a', M: '#ffb02e', R: '#4fb6ff' };
const hall = NODES.find((n) => n.id === 'hall');
const $ = (id) => document.getElementById(id);
const dirTo = (ax, ay, bx, by) => Math.atan2(bx - ax, by - ay); // 與玩家 yaw 同慣例

function ring(r0, r1, color) {
  const m = new T.Mesh(new T.RingGeometry(r0, r1, 40), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, side: T.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4;
  return m;
}
function disc(color) {
  const m = new T.Mesh(new T.CircleGeometry(1, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2;
  return m;
}

export class Fight {
  constructor({ scene, camera, foes, boss, player, state, hud, music, quest, lowSpec, tryMove, onRespawn, onBossDefeated }) {
    Object.assign(this, { scene, camera, foes, boss, player, state, hud, music, quest, lowSpec, tryMove, onRespawn, onBossDefeated });
    this.pc = new PlayerCombat();
    this.tri = new Trihead();
    this.swing = null; this.dash = null; this.spin = 0; this.deadT = 0;
    this.kills = 0; this.parries = 0; this.exp = 0;
    this.pivot = player.userData.pivot; this.rig = player.userData.rig;
    // 魔物戰鬥欄位
    for (const f of foes.list) {
      const s = FOE_STATS[f.kind];
      Object.assign(f, { hp: s.hp, max: s.hp, st: 'idle', tt: 0, cd: 0, hitT: 0 });
      if (f.acts.Death) f.acts.Death.clampWhenFinished = true;
    }
    // 預兆圈
    this.foeRings = [];
    for (let i = 0; i < 6; i++) { const g = new T.Group(), a = ring(0.92, 1, '#ff4030'), b = disc('#ff4030'); g.add(a, b); a.visible = b.visible = true; g.visible = false; scene.add(g); this.foeRings.push({ g, b, used: null }); }
    this.biteRings = {};
    for (const k of ['L', 'M', 'R']) { const g = new T.Group(), a = ring(0.92, 1, HEAD_COL[k]), b = disc(HEAD_COL[k]); a.visible = b.visible = true; g.add(a, b); g.visible = false; scene.add(g); this.biteRings[k] = { g, b }; }
    const hh = heightAt(hall.x, hall.y);
    this.waveG = new T.Group();
    this.waveWater = new T.Mesh(new T.CircleGeometry(27.5, 48), new T.MeshBasicMaterial({ color: '#3aa8d8', transparent: true, opacity: 0, depthWrite: false }));
    this.waveWater.rotation.x = -Math.PI / 2;
    this.waveRings = [0, 1, 2].map(() => { const r = ring(0.97, 1, '#bff2ff'); r.visible = true; return r; });
    this.safeRing = ring(28, 32, '#9dff9a'); this.safeRing.visible = true;
    this.waveG.add(this.waveWater, ...this.waveRings, this.safeRing);
    this.waveG.position.set(hall.x, hh + 1.0, -hall.y); this.waveG.visible = false; scene.add(this.waveG);
    // 孢子煙
    this.puffs = [];
    for (let i = 0; i < 3; i++) { const m = new T.Mesh(new T.SphereGeometry(1, 10, 6), new T.MeshBasicMaterial({ color: '#c890ff', transparent: true, opacity: 0, depthWrite: false })); m.visible = false; scene.add(m); this.puffs.push({ m, t: 9 }); }
    // 碎片
    this.shardN = 180;
    this.shards = new T.InstancedMesh(new T.TetrahedronGeometry(0.35), new T.MeshBasicMaterial({ color: '#c8f4ff', transparent: true, opacity: 0.9 }), this.shardN);
    this.shards.visible = false; this.shards.frustumCulled = false; scene.add(this.shards);
    this.shardV = [];
    this.ui();
  }

  // ── UI ──
  ui() {
    this.el = {
      hp: $('hpfill'), hpT: $('hptext'), sp: $('spfill'), st: $('pstatus'), boss: $('bossbar'), bHp: $('bhpfill'), bBars: $('bbars'), bHeads: $('bheads'), bSeal: $('bseal'),
      foe: $('foebar'), dmg: $('dmg'), tags: $('headtags'), dead: $('deadview'), result: $('result'), cds: { arc: $('cd-arc'), leap: $('cd-leap') },
    };
    this.pops = [];
    for (let i = 0; i < 14; i++) { const d = document.createElement('div'); d.className = 'pop'; this.el.dmg.appendChild(d); this.pops.push({ d, t: 9, p: new T.Vector3() }); }
    this.tagEls = {};
    for (const k of ['L', 'M', 'R']) { const d = document.createElement('div'); d.className = 'htag'; d.style.borderColor = HEAD_COL[k]; this.el.tags.appendChild(d); this.tagEls[k] = d; }
    $('result-close').onclick = () => this.el.result.classList.remove('on');
  }
  pop(text, wp, cls = '') {
    const p = this.pops.find((q) => q.t > 0.9) || this.pops[0];
    p.t = 0; p.p.copy(wp); p.d.textContent = text; p.d.className = `pop on ${cls}`;
  }
  screen(v, out) {
    const p = v.clone().project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * innerWidth; out.y = (-p.y * 0.5 + 0.5) * innerHeight; out.ok = p.z < 1;
    return out;
  }

  // ── 輸入 ──
  get ph() { return this.player.position.y; }
  softLock() {
    const { x, y } = this.state;
    let best = null, bd = 6;
    for (const f of this.foes.list) { if (f.st === 'dead' || !f.g.visible) continue; const d = Math.hypot(f.x - x, f.y - y); if (d < bd) { bd = d; best = f; } }
    if (this.tri.engaged && !this.tri.dead && Math.hypot(hall.x - x, hall.y - y) < this.boss.radius + 6) return dirTo(x, y, hall.x, hall.y);
    return best ? dirTo(x, y, best.x, best.y) : null;
  }
  attack() {
    const s = this.pc.attack(); if (!s) return false;
    const a = this.softLock(); if (a !== null) this.state.yaw = a;
    this.swing = { t: 0, dur: s.dur, kind: 'combo', step: s.step, reach: s.reach, all: false, hits: [{ at: s.dur * 0.45, mult: s.hits[0] }] };
    return true;
  }
  skill(id) {
    const s = this.pc.skill(id); if (!s) { if (this.pc.canAct()) this.hud.flash(this.pc.cd[id] > 0 ? '劍技冷卻中' : 'SP 不足'); return false; }
    const a = this.softLock(); if (a !== null) this.state.yaw = a;
    this.swing = { t: 0, dur: s.dur, kind: id, reach: s.reach, all: !!s.all, hits: s.hits.map((m, i) => ({ at: s.dur * (0.35 + 0.4 * i / Math.max(1, s.hits.length)), mult: m })) };
    if (s.dash) this.dash = { a: this.state.yaw, v: s.dash / 0.22, t: 0.22 };
    this.pop(s.name, this.player.position.clone().setY(this.ph + 2.6), 'skill');
    return true;
  }
  dodge(moveAngle) {
    const d = this.pc.dodge(); if (!d) return false;
    this.swing = null;
    this.dash = { a: moveAngle ?? this.state.yaw + Math.PI, v: d.dist / d.dur, t: d.dur };
    this.spin = 0.35;
    return true;
  }
  guard(on) { this.pc.guard(on); }
  get busy() { return this.pc.busy > 0 || this.pc.dead || !!this.pc.status.stun; }
  moveMul() { return this.pc.dead || this.pc.status.stun || this.dash ? 0 : this.pc.busy > 0 ? 0.25 : this.pc.speedMul(); }

  // ── 命中 ──
  resolveSwing(mult, reach, all) {
    const { x, y, yaw } = this.state, wp = new T.Vector3();
    let any = false;
    for (const f of this.foes.list) {
      if (f.st === 'dead' || !f.g.visible) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d > reach + FOE_BODY[f.kind].r || (!all && angDiff(yaw, dirTo(x, y, f.x, f.y)) > PLAYER.frontArc)) continue;
      const facing = Math.PI - f.g.rotation.y;
      const rel = angDiff(facing, dirTo(f.x, f.y, x, y));
      const m = foeDamageMul(f.kind, rel, f.st === 'windup');
      const dmg = Math.max(1, Math.round(dealDamage(PLAYER.atk, mult, (Math.random() - 0.5) * 0.16) * m));
      f.hp -= dmg; any = true; this.lastFoe = f; this.lastFoeT = 3;
      wp.set(f.x, this.ph + 2.2, -f.y);
      this.pop(m < 1 ? `${dmg} 格擋` : m > 1 ? `${dmg}!` : `${dmg}`, wp, m < 1 ? 'block' : m > 1 ? 'crit' : '');
      this.feedback(f, x, y, m);
      if (f.hp <= 0) this.killFoe(f);
      else { this.aggro(f); if (FOE_STATS[f.kind].stagger && m >= 1) { f.st = 'hit'; f.tt = 0.45; this.ringFor(f, false); this.foes.play(f, 'Hit', 0.08); } }
    }
    const t = this.tri;
    if (t.engaged && !t.dead && Math.hypot(hall.x - x, hall.y - y) < this.boss.radius + reach) {
      let part = 'body', bd = Infinity;
      for (const k of ['L', 'M', 'R']) {
        if (t.exposed[k] <= 0 || t.heads[k].broken) continue;
        this.boss.headWorld(k, wp); const d = Math.hypot(wp.x - x, -wp.z - y);
        if (d < bd) { bd = d; part = k; }
      }
      const r = t.damage(dealDamage(PLAYER.atk, mult, (Math.random() - 0.5) * 0.16), part, 'slash');
      any = true;
      if (part !== 'body') this.boss.headWorld(part, wp); else wp.set(hall.x, this.ph + 4, -hall.y);
      this.pop(part === 'body' ? `${r.dealt}` : `${TRIHEAD.name[part]} ${r.dealt}`, wp, part === 'body' ? '' : 'crit');
      this.bossResult(r); this.bossFlash = 0.12; // R26：Boss 命中白閃
    }
    if (any) { this.pc.gainSp(); this.sfx?.play('hit'); }
  }
  // R26 打擊感：命中時魔物停頓（hit-stop）、白閃、擊退；樹人身重只退一點，被格擋時不退
  feedback(f, px, py, m) {
    f.hs = m > 1 ? 0.1 : 0.07;
    if (!f.flashMats) { f.flashMats = []; f.g.traverse((o) => { if (o.isMesh && o.material && 'emissive' in o.material) { const mt = o.material = o.material.clone(); mt.userData.flash = { value: 0 }; // 材質有 emissiveMap，改 emissive 色看不出來；在光照後直接加白
      mt.onBeforeCompile = (sh) => { sh.uniforms.uFlash = mt.userData.flash; sh.fragmentShader = 'uniform float uFlash;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0), uFlash);\n#include <opaque_fragment>'); };
      mt.customProgramCacheKey = () => 'foe-flash-r26'; f.flashMats.push(mt); } }); }
    f.flash = 0.14;
    const kb = m < 1 ? 0 : f.kind === 'treefolk' ? 0.12 : (f.kind === 'crab' || f.kind === 'freshcrab') ? 0 : m > 1 ? 0.6 : 0.38, d = Math.hypot(f.x - px, f.y - py) || 1;
    const nx = f.x + (f.x - px) / d * kb, ny = f.y + (f.y - py) / d * kb;
    if (kb && !f.trough && !this.foes.collider.blocked(nx, ny, 0.8) && walkable(nx, ny)) { f.x = nx; f.y = ny; } // 槽裡的蟹不擊出槽
  }
  aggro(f) { if (f.st === 'idle' || f.st === 'return') { f.st = 'chase'; } }
  killFoe(f) {
    f.st = 'dead'; f.tt = 0; f.hp = 0; this.kills++; const gain = foeExp(f.kind); this.exp += gain;
    this.ringFor(f, false);
    this.foes.play(f, 'Death', 0.1);
    this.hud.flash(`擊倒 ${FOE_STATS[f.kind].name}　EXP +${gain.toLocaleString()}`);
    this.onDrop?.(f.kind, f.x, f.y); this.quest.unlock?.('monsters', f.kind);
  }
  ringFor(f, on) {
    let r = this.foeRings.find((q) => q.used === f);
    if (!on) { if (r) { r.used = null; r.g.visible = false; } return; }
    if (!r) r = this.foeRings.find((q) => !q.used); if (!r) return null;
    r.used = f; r.g.visible = true;
    return r;
  }
  hitPlayer(o, srcX, srcY, label) {
    const r = this.pc.incoming({ ...o, facingDiff: angDiff(this.state.yaw, dirTo(this.state.x, this.state.y, srcX, srcY)) });
    const wp = this.player.position.clone().setY(this.ph + 2.3);
    if (r.dodged) this.pop('迴避', wp, 'ok');
    else if (r.parried) { this.parries++; this.pop('彈開！', wp, 'ok'); }
    else if (r.guarded) this.pop(`格擋 ${r.dmg}`, wp, 'block');
    else if (r.dmg) { this.pop(`-${r.dmg}`, wp, 'hurt'); if (r.status) this.hud.flash(`${label}：${STATUS[r.status].name}`); }
    return r;
  }

  // ── 魔物 AI ──
  updateFoes(dt) {
    const { x: px, y: py } = this.state, cam = this.camera.position, near = this.lowSpec ? 45 : 130;
    const wp = new T.Vector3();
    for (const f of this.foes.list) {
      const S = FOE_STATS[f.kind];
      if (f.flash > 0 || f.flashOn) { f.flashOn = f.flash > 0; f.flash = Math.max(0, f.flash - dt); const e = (f.flash / 0.14) * 0.6; for (const mt of f.flashMats) mt.userData.flash.value = e; }
      if (f.hs > 0 && f.st !== 'dead') { f.hs -= dt; continue; } // hit-stop：這幾十毫秒不動也不計時
      const dp = Math.hypot(px - f.x, py - f.y), dh = Math.hypot(f.x - f.hx, f.y - f.hy);
      if (f.st === 'dead') {
        f.tt += dt;
        if (f.tt > 2.4) f.g.visible = false; else { f.g.visible = true; f.mixer.update(dt); }
        if (f.tt > 20 && Math.hypot(px - f.hx, py - f.hy) > 60) { f.st = 'idle'; f.hp = f.max; f.x = f.hx; f.y = f.hy; f.cur = null; this.foes.play(f, 'Idle'); f.wait = 2; }
        continue;
      }
      const vis = Math.hypot(f.x - cam.x, -f.y - cam.z) < near;
      f.g.visible = vis;
      if (!vis && f.st === 'idle') continue;
      const dead = this.pc.dead;
      f.cd = Math.max(0, f.cd - dt);
      const face = () => { f.yaw = Math.atan2(px - f.x, -(py - f.y)); };
      if (f.st === 'idle') {
        if (!dead && dp < S.aggro && dh < 30) { f.st = 'chase'; }
        else this.wander(f, dt);
      } else if (f.st === 'chase') {
        if (dead || dp > S.aggro * 2.4 || dh > 36) { f.st = 'return'; }
        else if (dp < S.reach * 0.85 && f.cd <= 0) {
          f.st = 'windup'; f.tt = S.tele; face();
          const a = f.acts.Attack, dur = a.getClip().duration;
          this.foes.play(f, 'Attack', 0.1); a.timeScale = (dur * IMPACT) / S.tele;
          const r = this.ringFor(f, true); if (r) { r.g.scale.setScalar(S.reach); r.g.position.set(f.x, heightAt(f.x, f.y) + 0.15, -f.y); }
        } else {
          face();
          let vx = px - f.x, vy = py - f.y; const L = Math.hypot(vx, vy) || 1; vx /= L; vy /= L;
          if (f.kind === 'crab' || f.kind === 'freshcrab') { const side = (f.hx > 0 ? 1 : -1) * 0.9; const tx = -vy * side, ty = vx * side; vx = vx * 0.6 + tx; vy = vy * 0.6 + ty; const L2 = Math.hypot(vx, vy); vx /= L2; vy /= L2; }
          if (dp > S.reach * 0.7) this.step(f, vx, vy, S.chase, dt); else this.foes.play(f, 'Idle');
        }
      } else if (f.st === 'windup') {
        f.tt -= dt;
        const r = this.foeRings.find((q) => q.used === f);
        if (r) { const k = 1 - f.tt / S.tele; r.b.scale.setScalar(Math.max(0.01, k)); }
        if (f.tt <= 0) {
          this.ringFor(f, false);
          f.acts.Attack.timeScale = 1;
          const hit = S.aoe ? dp < S.reach : dp < S.reach + 0.4 && angDiff(Math.PI - f.yaw, dirTo(f.x, f.y, px, py)) < 1.1;
          if (S.aoe) this.puff(f);
          if (hit && !dead) {
            const res = this.hitPlayer({ dmg: S.atk, status: S.status ? S.status[0] : null, parryable: !S.aoe }, f.x, f.y, S.name);
            if (S.status && res.dmg && !res.guarded) for (const s of S.status) this.pc.status[s] = Math.max(this.pc.status[s] || 0, STATUS[s].dur);
            if (res.parried) { f.st = 'hit'; f.tt = 1.0; this.foes.play(f, 'Hit', 0.08); f.cd = S.cd; continue; }
          }
          f.st = 'recover'; f.tt = 0.7; f.cd = S.cd;
        }
      } else if (f.st === 'recover' || f.st === 'hit') {
        f.tt -= dt;
        if (f.tt <= 0) { f.st = 'chase'; this.foes.play(f, 'Idle'); }
      } else if (f.st === 'return') {
        const dx = f.hx - f.x, dy = f.hy - f.y, L = Math.hypot(dx, dy);
        f.hp = Math.min(f.max, f.hp + f.max * 0.2 * dt);
        if (L < 1) { f.st = 'idle'; f.wait = 1; }
        else { f.yaw = Math.atan2(dx, -dy); this.step(f, dx / L, dy / L, S.chase * 1.2, dt, true); }
        if (!dead && dp < S.aggro * 0.6 && dh < 20) f.st = 'chase';
      }
      let dyaw = f.yaw - f.g.rotation.y; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      f.g.rotation.y += dyaw * Math.min(1, dt * 6);
      f.g.position.set(f.x, f.trough ? heightAt(f.x, f.y) - 0.1 : Math.max(heightAt(f.x, f.y), WATER_LEVEL - 0.6), -f.y); // 淺灘涉水：不沉到湖底
      f.mixer.update(dt);
    }
    // 魔物血條（最近攻擊的目標）
    this.lastFoeT = (this.lastFoeT || 0) - dt;
    const lf = this.lastFoe;
    if (lf && this.lastFoeT > 0 && lf.st !== 'dead' && lf.g.visible) {
      wp.set(lf.x, heightAt(lf.x, lf.y) + FOE_BODY[lf.kind].top, -lf.y);
      const s = this.screen(wp, {});
      this.el.foe.style.display = s.ok ? 'block' : 'none';
      this.el.foe.style.transform = `translate(${s.x - 50}px, ${s.y}px)`;
      this.el.foe.firstElementChild.style.width = `${(lf.hp / lf.max) * 100}%`;
      this.el.foe.dataset.name = FOE_STATS[lf.kind].name;
    } else this.el.foe.style.display = 'none';
  }
  step(f, vx, vy, sp, dt, free = false) {
    const nx = f.x + vx * sp * dt, ny = f.y + vy * sp * dt;
    if (free || f.trough || (!this.foes.collider.blocked(nx, ny, 0.8) && walkable(nx, ny))) { f.x = nx; f.y = ny; }
    this.foes.play(f, 'Walk');
  }
  wander(f, dt) {
    if (f.wait > 0) { f.wait -= dt; this.foes.play(f, 'Idle'); if (f.wait <= 0) this.foes.pick(f); return; }
    const dx = f.tx - f.x, dy = f.ty - f.y, L = Math.hypot(dx, dy);
    if (L < 0.3) { f.wait = 2 + Math.random() * 4; return; }
    const sp = f.speed * 1.4, nx = f.x + (dx / L) * sp * dt, ny = f.y + (dy / L) * sp * dt;
    if (!f.trough && (this.foes.collider.blocked(nx, ny, 0.8) || !walkable(nx, ny))) f.wait = 1;
    else { f.x = nx; f.y = ny; }
    f.yaw = Math.atan2(dx, -dy);
    this.foes.play(f, 'Walk');
  }
  puff(f) {
    const p = this.puffs.find((q) => q.t > 1) || this.puffs[0];
    p.t = 0; p.m.position.set(f.x, heightAt(f.x, f.y) + 1, -f.y); p.m.visible = true;
  }

  // ── Boss ──
  get defeated() { return this.quest.flag('flag_f085_trihead_defeated'); }
  engage() {
    this.tri.reset(); this.tri.engaged = true; this.boss.quiet = true;
    this.hud.flash('三頭漩渦　The Maelstrom Of Trihead');
    this.boss.play('Roar', 0.2); this.boss.roars++;
    this.lines?.reset(); this.lines?.group('opening'); this.lines?.fire('combat_start');
  }
  disengage() {
    this.tri.reset(); this.boss.quiet = false;
    for (const k of ['L', 'M', 'R']) if (this.boss.hidden[k]) this.boss.setHead(k, true);
    this.bite = null; this.waveG.visible = false;
    for (const k in this.biteRings) this.biteRings[k].g.visible = false;
    this.boss.play('Idle', 0.3);
  }
  bossResult(r) {
    const L = this.lines, bars = this.tri.barsLeft?.();
    if (L && bars !== undefined && !r.death) {
      if (bars <= 6) { L.fire('six_bars'); L.fire('sweep_hint'); }
      if (bars <= 3) L.fire('three_bars');
      if (r.broke && ['L', 'M', 'R'].every((k) => this.tri.heads[k].broken)) L.fire('all_heads_down');
    }
    if (r.waveCancelled) L?.fire('charge_broken');
    if (r.death) L?.fire('body_zero');
    if (r.broke) {
      this.boss.setHead(r.broke, false);
      if (this.bite?.head === r.broke) { this.biteRings[r.broke].g.visible = false; this.bite = null; this.boss.play('Idle', 0.2); }
      this.hud.flash(r.broke === 'R' ? '右頭破壞！環廳捲浪封印中' : `${TRIHEAD.name[r.broke]}破壞！`);
    }
    if (r.waveCancelled) { this.waveG.visible = false; this.boss.play('Idle', 0.2); this.hud.flash('右頭破壞，捲浪中斷，水沿槽退去'); }
    if (r.tier !== undefined) this.hud.flash(['', '水蛇加快了節奏', '三頭狂亂！每輪都會蓄力'][r.tier]);
    if (r.death) this.bossDeath();
  }
  bossEvent(e) {
    const wp = new T.Vector3();
    if (e.type === 'telegraph') {
      const a = this.boss.acts[BITE_CLIP[e.head]];
      this.boss.play(BITE_CLIP[e.head], 0.15, (a.getClip().duration * IMPACT) / e.tele);
      this.bite = { head: e.head, act: a };
      this.lines?.fire('first_windup'); if (e.head === 'L') this.lines?.fire('left_hiss');
      const rg = this.biteRings[e.head]; rg.g.visible = true; rg.g.scale.setScalar(3.5);
      rg.g.position.set(e.target.x, heightAt(e.target.x, e.target.y) + 0.9, -e.target.y); rg.t = 0; rg.tele = e.tele;
    } else if (e.type === 'impact') {
      this.biteRings[e.head].g.visible = false;
      if (this.bite?.head === e.head) this.bite.act.paused = true;
      if (!this.pc.dead && Math.hypot(this.state.x - e.target.x, this.state.y - e.target.y) < 3.5) {
        const r = this.hitPlayer({ dmg: TRIHEAD.dmg[e.head], status: TRIHEAD.status[e.head] }, hall.x, hall.y, TRIHEAD.name[e.head]);
        if (r.parried) { this.lines?.fire('parry'); this.tri.parry(e.head); this.hud.flash(`彈開${TRIHEAD.name[e.head]}！趁低垂攻擊`); }
      }
    } else if (e.type === 'waveCharge') {
      this.boss.play('Wave', 0.2, (6 * 0.55) / TRIHEAD.waveCharge);
      this.waveG.visible = true; this.waveT = 0;
      this.lines?.fire('right_charge'); this.lines?.fire('sweep_escape');
      this.hud.flash('環廳捲浪蓄力！退到外圈高階，或破壞右頭');
    } else if (e.type === 'wave') {
      this.waveG.visible = false;
      if (Math.hypot(this.state.x - hall.x, this.state.y - hall.y) < 27.5) this.hitPlayer({ dmg: TRIHEAD.waveDmg, guardable: false, parryable: false }, hall.x, hall.y, '環廳捲浪');
      else this.pop('躲過捲浪', this.player.position.clone().setY(this.ph + 2.3), 'ok');
    } else if (e.type === 'regrowWarn') {
      this.boss.neck[e.head].getWorldPosition(wp); this.lines?.fire('neck_bubbles');
    } else if (e.type === 'regrow') {
      this.boss.setHead(e.head, true);
      this.hud.flash(`${TRIHEAD.name[e.head]}重生${e.head === 'R' ? '，捲浪封印解除' : ''}`);
    }
  }
  bossDeath() {
    this.bite = null; this.waveG.visible = false;
    for (const k in this.biteRings) this.biteRings[k].g.visible = false;
    this.boss.dead = true;
    this.boss.play('Death', 0.2);
    this.deathT = 0;
    this.hud.flash('三頭漩渦　擊破');
  }
  startShards() {
    const b = new T.Box3().setFromObject(this.boss.g), m = new T.Matrix4(), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3());
    this.shardV = [];
    for (let i = 0; i < this.shardN; i++) {
      const p = new T.Vector3(c.x + (Math.random() - 0.5) * s.x * 0.8, b.min.y + Math.random() * s.y, c.z + (Math.random() - 0.5) * s.z * 0.8);
      const v = new T.Vector3(p.x - c.x, 2 + Math.random() * 4, p.z - c.z).normalize().multiplyScalar(4 + Math.random() * 6);
      this.shardV.push({ p, v, r: new T.Euler(Math.random() * 6, Math.random() * 6, 0) });
      m.makeTranslation(p.x, p.y, p.z); this.shards.setMatrixAt(i, m);
    }
    this.shards.visible = true; this.shards.material.opacity = 0.9; this.shardT = 0;
    this.boss.g.userData.gone = true;
    this.boss.col.off = true;
  }
  showResult() {
    const first = this.quest.bossDefeated(); this.quest.unlock?.('monsters', 'boss');
    this.onBossDefeated?.(first);
    const exp = bossExp() + this.exp; this.exp = exp;
    const got = first ? (this.onBossDrop?.() || []) : [];
    this.lines?.fire('exit_open'); this.lines?.fire('map_closeup');
    $('result-body').innerHTML = `<p>獲得經驗值　<b>${exp.toLocaleString()}</b></p><p>獲得 Col　<b>8,500</b></p>
      <p>掉落：${got.length ? got.map((d) => `${d.name} ×${d.n}`).join('、') : '（已領取）'}</p><p>Last Attack Bonus：待定</p>
      <p class="sub">彈開 ${this.parries} 次・擊倒野外魔物 ${this.kills} 隻。上行出口已開放（圓廳北側）。</p>`;
    this.el.result.classList.add('on');
  }
  // 讀檔時已擊敗：Boss 不再出現
  setDefeated() { this.boss.g.userData.gone = true; this.boss.dead = true; this.boss.col.off = true; }

  // ── 主更新 ──
  update(dt, t) {
    const pc = this.pc, st = this.state;
    pc.tick(dt);
    if (pc.guarding) { const a = this.tri.engaged ? dirTo(st.x, st.y, hall.x, hall.y) : this.softLock(); if (a !== null) st.yaw = a; }
    // 揮劍
    const sw = this.swing;
    if (sw) {
      sw.t += dt;
      for (const h of sw.hits) if (!h.done && sw.t >= h.at) { h.done = true; this.resolveSwing(h.mult, sw.reach, sw.all); }
      const k = Math.min(1, sw.t / sw.dur);
      if (sw.kind === 'arc') { this.rig.rotation.y = -k * Math.PI * 2; this.pivot.rotation.set(0, 0, -1.4); }
      else { const dir = sw.step === 2 ? -1 : 1; this.pivot.rotation.set(-1.8 + k * 3.2, 0, dir * (0.6 - k * 1.2)); }
      if (sw.t >= sw.dur) { this.swing = null; this.rig.rotation.y = 0; }
    } else if (pc.guarding) this.pivot.rotation.set(-1.2, 0, 1.4);
    else this.pivot.rotation.set(0.2, 0, 0.3);
    // 衝刺／閃避
    if (this.dash) {
      const d = this.dash, s = Math.min(dt, d.t);
      this.tryMove(st.x + Math.sin(d.a) * d.v * s, st.y + Math.cos(d.a) * d.v * s);
      d.t -= dt; if (d.t <= 0) this.dash = null;
    }
    if (this.spin > 0) { this.spin -= dt; this.rig.rotation.x = (1 - this.spin / 0.35) * Math.PI * 2; if (this.spin <= 0) this.rig.rotation.x = 0; }
    this.updateFoes(dt);
    // Boss 接戰
    const dh = Math.hypot(st.x - hall.x, st.y - hall.y);
    if (!this.tri.engaged && !this.boss.dead && !this.defeated && !pc.dead && dh < 30) this.engage();
    if (this.tri.engaged && !this.tri.dead && dh > 62) this.disengage();
    if (this.tri.engaged && !this.tri.dead) for (const e of this.tri.update(dt, () => this.biteTarget())) this.bossEvent(e);
    if (this.bite && this.bite.act.paused && this.tri.exposed[this.bite.head] <= 0) { this.bite.act.paused = false; this.bite = null; }
    if (this.bossFlash > 0 || this.bossFlashOn) { this.bossFlashOn = this.bossFlash > 0; this.bossFlash = Math.max(0, this.bossFlash - dt);
      if (!this.bossMats) { this.bossMats = []; this.boss.g.traverse((o) => { const mt = o.isMesh && o.material; if (mt && 'emissive' in mt && !this.bossMats.includes(mt)) { mt.userData.flash = { value: 0 }; const prev = mt.onBeforeCompile;
        mt.onBeforeCompile = (sh, r) => { prev?.call(mt, sh, r); sh.uniforms.uFlash = mt.userData.flash; sh.fragmentShader = 'uniform float uFlash;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0), uFlash);\n#include <opaque_fragment>'); };
        const k0 = mt.customProgramCacheKey?.bind(mt); mt.customProgramCacheKey = () => (k0 ? k0() : '') + 'boss-flash-r26'; mt.needsUpdate = true; this.bossMats.push(mt); } }); }
      for (const mt of this.bossMats) mt.userData.flash.value = (this.bossFlash / 0.12) * 0.35; }
    for (const k in this.biteRings) { const r = this.biteRings[k]; if (r.g.visible) { r.t += dt; r.b.scale.setScalar(Math.min(1, r.t / r.tele)); } }
    if (this.waveG.visible) {
      this.waveT += dt; const k = Math.min(1, this.waveT / TRIHEAD.waveCharge);
      this.waveWater.material.opacity = 0.15 + k * 0.35;
      this.waveRings.forEach((r, i) => { const s = 27.5 * (1 - ((k * 2 + i / 3) % 1)); r.scale.setScalar(Math.max(0.5, s)); });
      this.safeRing.material.opacity = 0.35 + Math.sin(t * 8) * 0.2;
    }
    // 擊破演出
    if (this.boss.dead && this.deathT !== undefined && !this.defeatedShown) {
      this.deathT += dt;
      if (this.deathT > 2.4 && !this.shards.visible && !this.boss.g.userData.gone) this.startShards();
      if (this.deathT > 5) { this.defeatedShown = true; this.showResult(); }
    }
    if (this.shards.visible) {
      this.shardT += dt; const m = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3();
      const k = Math.max(0, 1 - this.shardT / 2.6);
      this.shardV.forEach((s, i) => { s.v.y -= 2 * dt; s.p.addScaledVector(s.v, dt); s.r.x += dt * 3; m.compose(s.p, q.setFromEuler(s.r), sc.setScalar(k + 0.05)); this.shards.setMatrixAt(i, m); });
      this.shards.instanceMatrix.needsUpdate = true; this.shards.material.opacity = k * 0.9;
      if (k <= 0) this.shards.visible = false;
    }
    for (const p of this.puffs) if (p.t < 1) { p.t += dt; p.m.scale.setScalar(0.5 + p.t * 3.5); p.m.material.opacity = 0.5 * (1 - p.t); if (p.t >= 1) p.m.visible = false; }
    // 玩家死亡與重生
    if (pc.dead) {
      if (this.deadT === 0) { this.el.dead.classList.add('on'); this.swing = null; this.dash = null; pc.guard(false); if (this.tri.engaged && !this.tri.dead) this.disengage(); }
      this.deadT += dt;
      if (this.deadT > 2.6) { this.deadT = 0; pc.reset(); this.el.dead.classList.remove('on'); this.onRespawn?.(); for (const f of this.foes.list) if (f.st !== 'dead' && f.st !== 'idle') { f.st = 'return'; this.ringFor(f, false); } }
    }
    if (this.tri.engaged && !this.tri.dead) this.music?.play(this.tri.tier() >= 1 ? 'boss2' : 'boss1');
    this.paint(dt);
  }
  biteTarget() {
    const { x, y } = this.state; let dx = x - hall.x, dy = y - hall.y; const L = Math.hypot(dx, dy) || 1, m = Math.min(L, 18);
    return { x: hall.x + (dx / L) * m, y: hall.y + (dy / L) * m };
  }
  paint(dt) {
    const pc = this.pc, e = this.el;
    e.hp.style.width = `${(pc.hp / PLAYER.hp) * 100}%`;
    e.hp.style.background = pc.hp / PLAYER.hp < 0.3 ? '#e0443a' : pc.hp / PLAYER.hp < 0.6 ? '#e8c440' : '#5bd06a';
    e.hpT.textContent = `${Math.ceil(pc.hp)} / ${PLAYER.hp}`;
    e.sp.style.width = `${(pc.sp / PLAYER.sp) * 100}%`;
    const sts = Object.keys(pc.status).map((k) => `${STATUS[k].name} ${pc.status[k].toFixed(0)}`);
    if (pc.guarding) sts.unshift('格擋中');
    const sTxt = sts.join('・'); if (e.st.textContent !== sTxt) e.st.textContent = sTxt;
    for (const k of ['arc', 'leap']) if (e.cds[k]) e.cds[k].textContent = pc.cd[k] > 0 ? pc.cd[k].toFixed(1) : '';
    // Boss 血條
    const tri = this.tri, on = tri.engaged && !tri.dead;
    e.boss.classList.toggle('on', on || (this.boss.dead && !this.defeatedShown));
    if (on || this.boss.dead) {
      const bars = tri.barsLeft(), cur = (tri.hp - (bars - 1) * tri.barSize) / tri.barSize;
      e.bHp.style.width = `${Math.max(0, cur) * 100}%`;
      e.bBars.textContent = `×${bars}`;
      e.bHeads.innerHTML = ['R', 'M', 'L'].map((k) => {
        const h = tri.heads[k];
        return `<span style="border-color:${HEAD_COL[k]}" class="${h.broken ? 'broken' : ''}">${TRIHEAD.name[k]} ${h.broken ? `重生 ${Math.ceil(h.t)}s` : `${Math.ceil((h.hp / tri.headMax) * 100)}%`}</span>`;
      }).join('');
      e.bSeal.textContent = tri.sealed ? '右頭破壞中：全身攻擊封印' : tri.act?.type === 'wave' ? '蓄力中！破壞右頭可中斷' : '';
    }
    // 頭部標籤：破綻中顯示部位名；重生前三秒在頸根冒泡
    const wp = new T.Vector3(), s = {};
    for (const k of ['L', 'M', 'R']) {
      const d = this.tagEls[k]; let txt = '';
      if (on && tri.exposed[k] > 0 && !tri.heads[k].broken) { this.boss.headWorld(k, wp); txt = `▼ ${TRIHEAD.name[k]}`; }
      else if (on && tri.heads[k].broken && tri.heads[k].t <= 3) { this.boss.neck[k].getWorldPosition(wp); wp.y += 2; txt = `◎ ${TRIHEAD.name[k]} ${Math.ceil(tri.heads[k].t)}`; }
      else if (on && this.bite?.head === k && !this.bite.act.paused) { this.boss.headWorld(k, wp); txt = `! ${TRIHEAD.name[k]}`; }
      if (txt) this.screen(wp, s);
      d.style.display = txt && s.ok ? 'block' : 'none';
      if (txt) { d.textContent = txt; d.style.transform = `translate(${s.x - 30}px, ${s.y - 30}px)`; }
    }
    // 傷害數字
    for (const p of this.pops) {
      if (p.t > 0.9) continue;
      p.t += dt;
      wp.copy(p.p); wp.y += p.t * 1.5; this.screen(wp, s);
      p.d.style.transform = `translate(${s.x}px, ${s.y}px)`;
      p.d.style.opacity = s.ok ? String(1 - p.t / 0.9) : '0';
      if (p.t > 0.9) p.d.className = 'pop';
    }
  }
}
