// 第 028 層「狼之原」機制原型：血狼／血狼首領的程序化四足模型、狼群循跡 AI 與戰鬥反應。
// AI-assisted（Claude），human_curator: @clktease。
// 模型（wolf-body.js）是距離場取出的一整塊平滑身體＋鬃毛、厚尾、耳殼與發光眼，腳掌踩在地形上，不用球體／膠囊冒充。
import { createWolfBody } from './wolf-body.js';
import { USE_TRIPO, wolfModelFactory } from './tripo-models.js';
import { DESIGN, CHOSEN, scentLevel, shouldStartTracking, windFromVector } from './scent-rules.js';

/** 建一隻狼：平滑身體、頭、耳、尾與動作都在 wolf-body.js。model：Tripo 模型（tripo-models.js），沒有就用程序化身體。 */
export function createWolfMesh({ leader = false, seed = 0, model = null } = {}) {
  return createWolfBody({ leader, seed, model });
}

/**
 * 狼群管理。packs 來自 CHOSEN.packs；每群預建 6 隻（4 隻常駐 + 2 隻只在雨停出巢潮 +50% 時出巢）。
 */
export function createPacks(scene, { heightAt }) {
  const rand = (() => { let a = 20281; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const packs = CHOSEN.packs.map((cfg) => {
    const total = Math.round(cfg.wolves * DESIGN.postStormCountMult); // 4 → 6
    const wolves = [];
    for (let i = 0; i < total; i++) {
      const isLeader = cfg.leader && i === 0;
      const bodySeed = wolves.length + cfg.den[0];
      const mesh = createWolfMesh({ leader: isLeader, seed: bodySeed });
      const a = rand() * Math.PI * 2, r = 2 + rand() * 5;
      const maxHp = isLeader ? CHOSEN.leaderHp : CHOSEN.wolfHp;
      const w = {
        mesh, bodySeed, leader: isLeader, extra: i >= cfg.wolves, seed: rand() * 10,
        x: cfg.den[0] + Math.cos(a) * r, z: cfg.den[1] + Math.sin(a) * r,
        heading: rand() * 6.28, speedNow: 0, gait: rand() * 6, lie: 1, sniff: 0, howl: 0,
        slot: i - (total - 1) / 2, ringA: (i / total) * Math.PI * 2, state: 'rest', wanderT: rand() * 8, wx: 0, wz: 0,
        active: i < cfg.wolves, hp: maxHp, maxHp, dead: false, respawnT: 0, name: isLeader ? '血狼首領' : '血狼',
        level: isLeader ? DESIGN.leaderLevel : DESIGN.wolfLevel,
        kbx: 0, kbz: 0, stagger: 0, fall: 0, biteCd: 0, biteWind: 0, flash: 0, lastHit: -99
      };
      w.wx = w.x; w.wz = w.z;
      mesh.group.visible = w.active;
      scene.add(mesh.group);
      wolves.push(w);
    }
    return { ...cfg, wolves, mode: 'rest', lowTimer: 0, searchA: 0, aggro: 0, calmT: 0 };
  });
  // Tripo 模型（血狼、血狼首領）：先用程序化的狼開場，模型載入完再逐隻換掉身體（位置、可見與狀態都在 w 上，不受影響）
  if (USE_TRIPO) {
    Promise.all([wolfModelFactory('blood'), wolfModelFactory('alpha')]).then(([blood, alpha]) => {
      for (const pack of packs) for (const w of pack.wolves) {
        const old = w.mesh;
        const mesh = createWolfMesh({ leader: w.leader, seed: w.bodySeed, model: (w.leader ? alpha : blood)() });
        mesh.group.position.copy(old.group.position); mesh.group.rotation.copy(old.group.rotation);
        mesh.group.visible = old.group.visible;
        scene.remove(old.group); scene.add(mesh.group);
        w.mesh = mesh;
      }
    }).catch((e) => console.warn('[f028] 狼的模型載入失敗，沿用程序化的狼', e));
  }
  let packsHuntAnnounced = false;
  const alive = (w) => w.active && !w.dead;

  function centroid(pack) {
    let x = 0, z = 0, n = 0;
    for (const w of pack.wolves) if (alive(w)) { x += w.x; z += w.z; n++; }
    return n ? [x / n, z / n] : pack.den;
  }

  /** 對一隻狼造成傷害並給擊退衝量。回傳 'kill' | 'hit' | null。 */
  function damage(w, amount, fromX, fromZ, { push = 0, knockdown = false, now = 0 } = {}) {
    if (!alive(w)) return null;
    w.hp = Math.max(0, w.hp - amount);
    w.flash = 1; w.lastHit = now;
    const dx = w.x - fromX, dz = w.z - fromZ, d = Math.hypot(dx, dz) || 1;
    const mass = w.leader ? 1.8 : 1;
    w.kbx += dx / d * push * 3 / mass; w.kbz += dz / d * push * 3 / mass; // 摩擦 6/s 下，位移 ≈ push/2 m
    w.biteWind = 0;
    if (knockdown) w.stagger = CHOSEN.knockdownS / (w.leader ? 1.5 : 1);
    const pack = packs.find((p) => p.wolves.includes(w));
    if (pack) {
      pack.aggro = 1;
      if (pack.mode !== 'track' && pack.mode !== 'hunt') { pack.mode = 'track'; pack.lowTimer = 0; }
    }
    if (w.hp <= 0) {
      w.dead = true; w.mesh.group.visible = false;
      w.respawnT = w.leader ? DESIGN.leaderRespawnS : DESIGN.wolfRespawnS;
      return 'kill';
    }
    return 'hit';
  }

  /** 找出在 (px,pz) 朝 heading 的扇形範圍內、還活著的狼。 */
  function inArc(px, pz, heading, range, arcDeg) {
    const out = [];
    const fx = Math.sin(heading), fz = Math.cos(heading), half = (arcDeg * Math.PI) / 360;
    for (const p of packs) for (const w of p.wolves) {
      if (!alive(w)) continue;
      const dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz);
      if (d > range + (w.leader ? 0.6 : 0.3)) continue;
      if (d < 0.9 || Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d))) <= half) out.push(w);
    }
    return out;
  }

  /**
   * ctx: { dt, t, player:[x,z], scent, wind, trail:[{x,z,t}], stormPhase, surge, playerActive }
   * 回傳事件陣列：{type:'track'|'hunt'|'lost'|'surge'|'surge-spot'|'bite'|'respawn', pack, wolf, dmg}
   */
  function update(ctx) {
    const events = [];
    const level = scentLevel(ctx.scent);
    const [px, pz] = ctx.player;
    const sightM = ctx.sightM ?? CHOSEN.wolfSightM;   // 夜裡會縮短（main.js 依塔鐘與月光傳入）
    const [fx, fz] = windFromVector(ctx.wind);

    // --- 重生（README §5：血狼 180 秒、首領 600 秒，回到巢穴） ---
    for (const p of packs) for (const w of p.wolves) {
      if (!w.dead) continue;
      w.respawnT -= ctx.dt;
      if (w.respawnT <= 0) {
        Object.assign(w, { dead: false, hp: w.maxHp, x: p.den[0] + Math.cos(w.seed) * 3, z: p.den[1] + Math.sin(w.seed) * 3,
          lie: 1, kbx: 0, kbz: 0, stagger: 0, fall: 0, biteWind: 0 });
        w.mesh.group.visible = w.active;
        events.push({ type: 'respawn', pack: p, wolf: w });
      }
    }

    // --- 狼群層級的狀態切換 ---
    for (const pack of packs) {
      if (!pack.wolves.some(alive)) { pack.mode = 'rest'; continue; }
      const c = centroid(pack);
      const chasing = pack.mode === 'track' || pack.mode === 'hunt';
      pack.calmT = Math.max(0, pack.calmT - ctx.dt);
      if (!ctx.playerActive) { if (chasing) pack.mode = 'return'; pack.aggro = 0; continue; }
      // 試玩回饋（2026-12）：城牆外一段安全距離內狼群不追；追丟或被甩回城後，這群狼要休息一陣子才會再循跡
      if (ctx.safe) {
        if (chasing || pack.mode === 'surge') { pack.mode = 'return'; pack.calmT = CHOSEN.packCalmS; if (chasing) events.push({ type: 'safe', pack }); }
        pack.aggro = 0; pack.lowTimer = 0; continue;
      }
      if (pack.aggro > 0) pack.aggro = Math.max(0, pack.aggro - ctx.dt / CHOSEN.aggroS);
      if (!chasing && (pack.calmT <= 0 || pack.aggro > 0) && shouldStartTracking(ctx.scent, ctx.player, c, ctx.wind)) {
        pack.mode = level === 2 ? 'hunt' : 'track'; pack.lowTimer = 0;
        events.push({ type: 'track', pack });
        pack.wolves.forEach((w) => { if (alive(w)) w.howl = w.leader ? 1.6 : 0; });
      } else if (chasing) {
        if (ctx.scent < DESIGN.trackThreshold && pack.aggro <= 0) {
          pack.lowTimer += ctx.dt;
          if (pack.lowTimer >= DESIGN.loseTrackS) { pack.mode = 'return'; pack.lowTimer = 0; pack.calmT = CHOSEN.packCalmS; events.push({ type: 'lost', pack }); }
        } else {
          pack.lowTimer = 0;
          if (level === 2 && pack.mode === 'track') pack.mode = 'hunt';
          if (level < 2 && pack.mode === 'hunt') pack.mode = 'track';
        }
      } else if (ctx.surge && pack.mode !== 'surge' && pack.calmT <= 0 && Math.hypot(px - pack.den[0], pz - pack.den[1]) <= CHOSEN.surgeRangeM) {
        pack.mode = 'surge'; events.push({ type: 'surge', pack });   // 出巢潮只找巢附近（surgeRangeM 內）的人
      } else if (pack.mode === 'surge' && (!ctx.surge || Math.hypot(px - pack.den[0], pz - pack.den[1]) > CHOSEN.surgeRangeM + 30)) {
        pack.mode = 'return';
      }
      // 雨停出巢潮：+50% 的兩隻出巢
      pack.wolves.forEach((w) => {
        if (!w.extra || w.dead) return;
        if (ctx.surge && !w.active) { w.active = true; w.mesh.group.visible = true; w.x = pack.den[0]; w.z = pack.den[1]; w.lie = 0; }
      });
      // 出巢潮：近距離目視直接轉為獵殺
      if (pack.mode === 'surge') {
        for (const w of pack.wolves) {
          if (alive(w) && Math.hypot(px - w.x, pz - w.z) < CHOSEN.surgeSightM) {
            pack.mode = 'hunt'; pack.lowTimer = 0; events.push({ type: 'surge-spot', pack }); break;
          }
        }
      }
    }
    // 70 檔：首領召集嚎叫，200 m 內的狼群合流
    const anyChasing = packs.some((p) => p.mode === 'track' || p.mode === 'hunt');
    if (ctx.playerActive && level === 2 && anyChasing) {
      let merged = false;
      for (const pack of packs) {
        if (!pack.wolves.some(alive)) continue;
        const c = centroid(pack);
        if (pack.mode !== 'hunt' && Math.hypot(px - c[0], pz - c[1]) <= DESIGN.huntRangeM) { pack.mode = 'hunt'; pack.lowTimer = 0; merged = true; }
      }
      if (!packsHuntAnnounced) {
        packsHuntAnnounced = true; events.push({ type: 'hunt', merged });
        packs.forEach((p) => p.wolves.forEach((w) => { if (w.leader && alive(w)) w.howl = 1.6; }));
      }
    }
    if (level < 2) packsHuntAnnounced = false;

    // --- 每隻狼的移動與撲咬（同時撲咬的狼數有上限，其餘在外圈繞） ---
    let biters = 0;
    for (const p of packs) for (const w of p.wolves) if (alive(w) && w.biteWind > 0) biters++;
    const newest = ctx.trail.length ? ctx.trail[ctx.trail.length - 1] : null;
    for (const pack of packs) {
      const chasing = pack.mode === 'track' || pack.mode === 'hunt';
      for (const w of pack.wolves) {
        if (!alive(w)) continue;
        let tx = w.x, tz = w.z, want = 0, sniff = 0;
        const dP = Math.hypot(px - w.x, pz - w.z);
        w.biteCd = Math.max(0, w.biteCd - ctx.dt);
        w.fall += ((w.stagger > 0 ? 1 : 0) - w.fall) * Math.min(1, ctx.dt * (w.stagger > 0 ? 10 : 4));
        if (w.stagger > 0) {                               // 擊倒：倒地不動
          w.stagger -= ctx.dt;
        } else if (chasing) {
          const spd = pack.mode === 'hunt' ? CHOSEN.wolfHuntSpeed : CHOSEN.wolfTrackSpeed;
          if (dP < sightM) {                    // 近距離目視：散開成一圈圍住玩家
            const ra = w.ringA + ctx.t * 0.12;
            tx = px + Math.cos(ra) * 1.5; tz = pz + Math.sin(ra) * 1.5; want = dP < 2.4 ? 1.6 : spd;
            // 撲咬：前搖 0.35 秒，結束時還在範圍內才咬中
            if (ctx.playerActive && dP < CHOSEN.biteRangeM && w.biteCd <= 0 && w.biteWind <= 0 && biters < CHOSEN.maxBiters) {
              w.biteWind = CHOSEN.biteWindupS; biters++;
            }
          } else if (newest) {                             // 循著最新的嗅跡點；先繞到下風側再收攏（包抄）
            const perpX = -fz, perpZ = fx;
            const flank = Math.hypot(newest.x - w.x, newest.z - w.z) > 16 ? 10 : 1.5;
            tx = newest.x - fx * flank + perpX * w.slot * (flank > 2 ? 5 : 1.2);
            tz = newest.z - fz * flank + perpZ * w.slot * (flank > 2 ? 5 : 1.2);
            want = spd;
            if (Math.hypot(newest.x - w.x, newest.z - w.z) < 4) { // 嗅跡斷在這裡：繞圈嗅聞
              pack.searchA += ctx.dt * 0.6;
              tx = newest.x + Math.cos(pack.searchA + w.slot) * 6; tz = newest.z + Math.sin(pack.searchA + w.slot) * 6;
              want = 1.8; sniff = 1;
            }
          } else if (pack.aggro > 0) {                     // 被攻擊卻沒有嗅跡：直接朝玩家去
            tx = px; tz = pz; want = spd;
          } else { sniff = 1; want = 1.2; tx = w.x + Math.cos(ctx.t + w.seed) * 3; tz = w.z + Math.sin(ctx.t + w.seed) * 3; }
          if (want > 3 && dP > sightM) sniff = 0.55;
          w.lie = Math.max(0, w.lie - ctx.dt * 2.5);
        } else if (pack.mode === 'surge') {
          w.wanderT -= ctx.dt;
          if (w.wanderT <= 0) {                            // 往玩家所在區域巡獵（不知道確切位置）
            const a = Math.random() * 6.28, r = 20 + Math.random() * 30;
            w.wx = px + Math.cos(a) * r; w.wz = pz + Math.sin(a) * r; w.wanderT = 4 + Math.random() * 4;
          }
          tx = w.wx; tz = w.wz; want = 2.8; sniff = 0.4;
          w.lie = Math.max(0, w.lie - ctx.dt * 2.5);
        } else if (pack.mode === 'return') {
          tx = pack.den[0] + Math.cos(w.seed) * 4; tz = pack.den[1] + Math.sin(w.seed) * 4; want = 2.6;
          if (pack.wolves.every((o) => !alive(o) || Math.hypot(o.x - pack.den[0], o.z - pack.den[1]) < 9)) {
            pack.mode = 'rest';
            pack.wolves.forEach((o) => { if (o.extra && !ctx.surge) { o.active = false; o.mesh.group.visible = false; } });
          }
        } else {                                           // rest：趴著，偶爾起來在巢附近走動
          w.wanderT -= ctx.dt;
          if (w.wanderT <= 0) {
            const a = Math.random() * 6.28, r = 2 + Math.random() * 7;
            w.wx = pack.den[0] + Math.cos(a) * r; w.wz = pack.den[1] + Math.sin(a) * r; w.wanderT = 7 + Math.random() * 10;
          }
          const dW = Math.hypot(w.wx - w.x, w.wz - w.z);
          if (dW > 0.6 && w.wanderT > 4) { tx = w.wx; tz = w.wz; want = CHOSEN.wolfWanderSpeed; w.lie = Math.max(0, w.lie - ctx.dt * 1.5); }
          else w.lie = Math.min(1, w.lie + ctx.dt * 0.7);
          sniff = 0.2;
        }
        // 撲咬前搖：停下、面向玩家，結束時判定
        if (w.biteWind > 0) {
          w.biteWind -= ctx.dt;
          want = 0;
          if (w.biteWind <= 0) {
            w.biteWind = 0;
            const [a, b] = CHOSEN.biteCooldownS; w.biteCd = a + Math.random() * (b - a);
            if (ctx.playerActive && Math.hypot(px - w.x, pz - w.z) < CHOSEN.biteRangeM + 0.4) {
              events.push({ type: 'bite', pack, wolf: w, dmg: w.leader ? CHOSEN.leaderBite : CHOSEN.wolfBite });
            }
          }
        }
        // 轉向與前進
        const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
        const face = w.stagger <= 0 && (w.biteWind > 0 || (chasing && dP < 2.6));
        if (w.stagger <= 0 && ((d > 0.3 && want > 0 && w.lie < 0.5) || face)) {
          const target = face ? Math.atan2(px - w.x, pz - w.z) : Math.atan2(dx, dz);
          let diff = target - w.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          w.heading += diff * Math.min(1, ctx.dt * (want > 3 || face ? 7 : 3));
        }
        if (w.stagger <= 0 && d > 0.3 && want > 0 && w.lie < 0.5) {
          const mv = Math.atan2(dx, dz);                   // 圍圈時可側移，不一定沿面向前進
          w.speedNow += (Math.min(want, d * 2) - w.speedNow) * Math.min(1, ctx.dt * 3);
          w.x += Math.sin(mv) * w.speedNow * ctx.dt;
          w.z += Math.cos(mv) * w.speedNow * ctx.dt;
        } else {
          w.speedNow += (0 - w.speedNow) * Math.min(1, ctx.dt * 4);
        }
        // 擊退：受擊衝量，摩擦衰減
        w.x += w.kbx * ctx.dt; w.z += w.kbz * ctx.dt;
        const fr = Math.max(0, 1 - ctx.dt * 6); w.kbx *= fr; w.kbz *= fr;
        w.sniff += (sniff - w.sniff) * Math.min(1, ctx.dt * 3);
        w.state = pack.mode;
        // 眼睛：循跡時發亮
        w.mesh.eyeMat.emissiveIntensity = chasing || pack.mode === 'surge' ? 3.2 : 0.4;
      }
    }
    // 狼與狼之間互相推開
    const all = packs.flatMap((p) => p.wolves.filter(alive));
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 1.3) { const k = (1.3 - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
    }
    // 狼不與玩家重疊
    if (ctx.playerActive) for (const w of all) {
      const dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz), minD = w.leader ? 1.25 : 1.0;
      if (d > 0.001 && d < minD) { w.x = px + dx / d * minD; w.z = pz + dz / d * minD; }
    }
    // 黑岩關是安全圈：狼不越過城門外的緩坡
    for (const w of all) if (w.z > 126) w.z = 126;
    // 套到模型上：根節點在地面，坡度與腳掌落點由 wolf-body 逐腳貼地
    const pctx = { dt: ctx.dt, heightAt, camera: ctx.camera };
    for (const w of all) {
      w.mesh.group.position.set(w.x, heightAt(w.x, w.z), w.z);
      w.mesh.group.rotation.set(0, w.heading, 0);
      w.mesh.update(w, ctx.dt, ctx.t, pctx);
      if (w.howl > 0) w.howl = Math.max(0, w.howl - ctx.dt);
      if (w.flash > 0) w.flash = Math.max(0, w.flash - ctx.dt * 4);
    }
    return events;
  }

  function resetAll() {
    for (const pack of packs) {
      pack.mode = 'rest'; pack.lowTimer = 0; pack.aggro = 0;
      pack.wolves.forEach((w, i) => {
        const a = i / pack.wolves.length * 6.28;
        Object.assign(w, { x: pack.den[0] + Math.cos(a) * 4, z: pack.den[1] + Math.sin(a) * 4, lie: 1, speedNow: 0,
          hp: w.maxHp, dead: false, respawnT: 0, kbx: 0, kbz: 0, stagger: 0, fall: 0, biteWind: 0, biteCd: 0, flash: 0 });
        if (w.extra) w.active = false;
        w.mesh.group.visible = w.active;
      });
    }
    packsHuntAnnounced = false;
  }

  return { packs, update, resetAll, centroid, damage, inArc, alive };
}
