// Owner: the Dawncaller boss builder. Scene "boss" (four phases) + the defeat overlay (floor-001 boss.html convention).
// All fight numbers come from floors/floor-049/boss.md (YAML frontmatter), read at runtime; BOSS_FALLBACK_DOC is only the offline snapshot.
// Glare numbers come from environment.yaml via G.spec; this file only applies the boss's own multiplier on top.
import {YAML_CDN, RAW} from '../world-data.js';
import {glareStep} from '../world-engine.js';
import {makeBossScene3D} from '../scenes/boss3d.js';
import {pad} from '../walk3d.js';   // the touch stick (read only)

export const PANE_FLAG = 'flag_f049_fourth_mast_locked';   // owned (declared) by the quest feature; only read here
export const MV = {sweep: '折光掃線', drop: '配重墜擊', dust: '塵鏡拂掃', wash: '洗色', noon: '正照'};
const BOSS_RAW = RAW.replace('environment.yaml', 'boss.md');
const BOSS_LOCAL = new URL('../../../../floors/floor-049/boss.md', import.meta.url).href;

/* ---------- data: frontmatter -> normalised fight table ---------- */

/** Text between the first and the second line that is exactly `---` (never split('---'): comment lines may contain it). */
export function extractFrontmatter(text){
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  const isSep = l => l.trimEnd() === '---';
  const a = lines.findIndex(isSep);
  const b = a < 0 ? -1 : lines.findIndex((l, i) => i > a && isSep(l));
  if (a < 0 || b < 0) throw new Error('boss.md: no frontmatter');
  return lines.slice(a + 1, b).join('\n');
}

const need = (v, what) => {
  if (typeof v !== 'number' || !isFinite(v)) throw new Error('boss.md: ' + what + ' missing');
  return v;
};

export function parseBossDoc(doc){
  if (!doc || !Array.isArray(doc.phases) || doc.phases.length !== 4) throw new Error('boss.md: no machine-readable phases');
  const phases = doc.phases.map((p, i) => {
    const moves = {};
    for (const m of p.moves || []){
      const o = {tele: need(m.telegraph_sec, m.name_zh + '.telegraph_sec')};
      if ('impact_diameter_m' in m) o.dia = need(m.impact_diameter_m, m.name_zh + '.impact_diameter_m');
      if (m.with_pane_four_locked) o.locked = {
        tele: need(m.with_pane_four_locked.telegraph_sec, m.name_zh + '.locked.telegraph_sec'),
        dia: need(m.with_pane_four_locked.impact_diameter_m, m.name_zh + '.locked.impact_diameter_m')};
      if ('wash_in_sec' in m) o.washIn = need(m.wash_in_sec, m.name_zh + '.wash_in_sec');
      moves[m.name_zh] = o;
    }
    const w = p.switch_window || {}, lc = p.light_cycle;
    return {
      id: need(p.id, 'phase id'), hp: [need(p.hp_pct && p.hp_pct[0], 'hp_pct') / 100, need(p.hp_pct && p.hp_pct[1], 'hp_pct') / 100],
      bars: [need(p.bars && p.bars[0], 'bars'), need(p.bars && p.bars[p.bars.length - 1], 'bars')], moves,
      win: {dur: need(w.duration_sec, 'switch_window.duration_sec'), period: typeof w.period_sec === 'number' ? w.period_sec : null},
      cycle: lc ? {lit: need(lc.lit_sec, 'lit_sec'), dark: need(lc.dark_sec, 'dark_sec'), period: need(lc.period_sec, 'period_sec'),
        gain: need(lc.lit_glare_gain_multiplier, 'lit_glare_gain_multiplier')} : null
    };
  });
  const B = {
    nameZh: doc.name_zh, nameEn: doc.name_en, barsTotal: need(doc.hp_bars, 'hp_bars'), glareRef: doc.glare_ref,
    lag: need(doc.mirror_shadow && doc.mirror_shadow.lag_after_ratchet_sec, 'mirror_shadow.lag_after_ratchet_sec'),
    slack: need(doc.switch_window_default && doc.switch_window_default.slack_sec, 'switch_window_default.slack_sec'),
    arena: {w: need(doc.arena && doc.arena.width_m, 'arena.width_m'), d: need(doc.arena && doc.arena.depth_m, 'arena.depth_m'),
      drop: need(doc.arena && doc.arena.open_edge_drop_m, 'arena.open_edge_drop_m')},
    phases
  };
  for (const name of Object.values(MV)) if (!phases.some(p => p.moves[name])) throw new Error('boss.md: move ' + name + ' missing');
  return B;
}

/** Telegraph seconds and impact diameter of a move; the fourth-pillar lock swaps in the file's with_pane_four_locked values. */
export function moveParams(B, id, locked){
  for (const p of B.phases){
    const m = p.moves[MV[id]];
    if (m){ const l = locked && m.locked; return {tele: l ? m.locked.tele : m.tele, dia: l ? m.locked.dia : m.dia, washIn: m.washIn}; }
  }
  throw new Error('unknown move ' + id);
}

/** Phase index for a boss HP fraction (transitions sit exactly on bar boundaries; hp == boundary already belongs to the next phase). */
export function phaseAtHp(B, hp){
  const i = B.phases.findIndex(p => hp > p.hp[1]);
  return i < 0 ? B.phases.length - 1 : i;
}

/** Offline snapshot of the frontmatter (machine fields only). A selftest compares it with the live boss.md when reachable. */
export const BOSS_FALLBACK_DOC = {
  name_zh: '曦喚者', name_en: 'The Dawncaller', hp_bars: 7, glare_ref: 'environment.yaml#gameplay_modifiers.glare_blindness',
  arena: {width_m: 52, depth_m: 34, open_edge_drop_m: 480},
  mirror_shadow: {lag_after_ratchet_sec: 2},
  switch_window_default: {slack_sec: 3},
  phases: [
    {id: 1, bars: [7, 6], hp_pct: [100, 71.4], switch_window: {duration_sec: 3},
      moves: [{name_zh: '折光掃線', telegraph_sec: 1.4}, {name_zh: '配重墜擊', telegraph_sec: 0.9}, {name_zh: '塵鏡拂掃', telegraph_sec: 1.1}]},
    {id: 2, bars: [5, 4], hp_pct: [71.4, 42.9], switch_window: {duration_sec: 2.5},
      moves: [{name_zh: '洗色', telegraph_sec: 0.8, wash_in_sec: 2}]},
    {id: 3, bars: [3, 2], hp_pct: [42.9, 14.3], switch_window: {duration_sec: 4},
      moves: [{name_zh: '正照', telegraph_sec: 1.8, impact_diameter_m: 4, with_pane_four_locked: {telegraph_sec: 2.3, impact_diameter_m: 2.6}}]},
    {id: 4, bars: [1], hp_pct: [14.3, 0], switch_window: {duration_sec: 3, period_sec: 18},
      moves: [], light_cycle: {lit_sec: 9, dark_sec: 9, period_sec: 18, lit_glare_gain_multiplier: 2}}
  ]
};

const BOSS = {B: parseBossDoc(BOSS_FALLBACK_DOC), kind: 'loading', err: ''};
const dataReady = () => BOSS.kind !== 'loading';

async function loadBoss(){
  let yaml;
  try{ yaml = (await import(YAML_CDN)).default; }
  catch(e){ return {kind: 'fallback', err: 'js-yaml: ' + e.message}; }
  const errs = [];
  for (const [kind, url] of [['live', BOSS_RAW], ['local', BOSS_LOCAL]]){
    try{
      const res = await fetch(url, {cache: 'no-store'});
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return {kind, B: parseBossDoc(yaml.load(extractFrontmatter(await res.text())))};
    }catch(e){ errs.push(kind + ' ' + e.message); }
  }
  return {kind: 'fallback', err: errs.join('; ').slice(0, 90)};
}

/* ---------- demo constants (design interpretation, not in boss.md) ---------- */
const TOWER = {x: 9, y: 17, r: 3}, RANGE = 7.5, SPEED = 6.5, ATK_CD = 0.25, CHIP = 0.05;
const NEED = [4, 4, 3, 3];                 // full output windows each phase is sized for (hp span / NEED = one perfect window)
const GAP = [1.8, 1.6, 1.5, 1.2], RECOVER = 0.35, WASH_HOLD = 3.5, GLIDE = 1.6, TRANS = 2.6;
const SEQ = [['sweep', 'dust', 'drop'], ['sweep', 'drop', 'wash', 'dust'], ['dust', 'sweep', 'drop', 'noon'], ['sweep', 'noon', 'dust', 'drop', 'wash']];
const LOCK_AT = {sweep: 0.5, dust: 0.4, drop: 0, noon: 0.65, wash: 1};   // fraction of the telegraph after which the aim freezes
const DMG = {sweep: 20, drop: 30, dust: 20, noon: 55}, TRAP_DMG = 85, DROP_R = 3.4, PHP = 100, CRYSTAL_HEAL = 40;
const SIG_PERIOD = 14, SIG_SHOW = 2.6, SIGS = [{at: 3.5, kind: 'swap'}, {at: 8.5, kind: 'retreat'}, {at: 11.5, kind: 'pulse'}];
const SHADOW_SETS = [[[19, 7], [26, 27], [35, 17]], [[24, 12], [18, 25], [38, 8]], [[30, 6], [21, 18], [33, 28]]];
const FOURTH_SHADOW = {x: 14, y: 5.5, r: 2.6}, BACK_SHADOW = {x: 3.8, y: 17, r: 3};
const ZCOL = {sweep: '255,170,60', drop: '255,70,60', dust: '90,200,255', noon: '255,236,160'};
const LEAF = ['#ffb44a', '#6a6cff', '#3fd2c0', '#ff4a5a'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmtT = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

/* ---------- sound: procedural WebAudio, no assets ---------- */
let ac = null, muted = false;
function blip(at, freq, dur, type, vol){
  try{
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + at;
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }catch(e){ /* no audio device: the chain readout in the HUD carries the same information */ }
}
function sound(id, tele){
  if (muted) return;
  if (id === 'sweep') for (let i = 0; i < tele / 0.12; i++) blip(i * 0.12, 150 + (i % 2) * 40, 0.05, 'square', 0.04);
  if (id === 'drop') for (let i = 0; i < 4; i++) blip(i * 0.15, 120, 0.06, 'square', 0.05);
  if (id === 'dust') blip(0, 1900, tele * 0.9, 'sawtooth', 0.025);
  if (id === 'wash') blip(0, 900, 0.07, 'square', 0.06);
  if (id === 'noon') for (const k of [0.15, 0.35, 0.55, 0.75]) blip(k * tele, 95, 0.12, 'square', 0.07);
  if (id === 'lock') blip(0, 70, 0.18, 'square', 0.08);
  if (id === 'slack') blip(0, 330, 0.12, 'triangle', 0.05);
}

/* ---------- geometry & rules ---------- */
function inZone(f, m, p){
  if (m.id === 'sweep'){
    const dx = p.x - TOWER.x, dy = p.y - TOWER.y, c = Math.cos(m.a), s = Math.sin(m.a);
    return dx * c + dy * s > 0 && Math.abs(-dx * s + dy * c) <= 1.6;
  }
  if (m.id === 'dust') return p.x > TOWER.x + 2.8 && Math.abs(p.y - m.y) <= 3.8 && !f.crouch;
  return Math.hypot(p.x - m.x, p.y - m.y) <= m.r;   // drop, noon
}
function inShadow(f, p){
  const spots = [BACK_SHADOW];
  if (f.ph === 2) spots.push(FOURTH_SHADOW);                         // phase 3: no natural shadows, only tower back + fixed 4th pillar
  else for (const s of f.shadow) spots.push(s);
  return spots.some(s => Math.hypot(p.x - s.x, p.y - s.y) <= s.r);
}
const curSig = f => {
  if (f.lamp !== 'coloured') return null;
  if (f.ph === 0) return f.realSig > 0 ? {kind: 'strike', real: true} : null;
  const c = f.sigClock % SIG_PERIOD, s = SIGS.find(x => c >= x.at && c < x.at + SIG_SHOW);
  const key = s && Math.floor(f.sigClock / SIG_PERIOD) + s.kind;
  return s && key !== f.sigSpent ? {kind: s.kind, real: false, key} : null;
};

/* ---------- fight ---------- */
function newFight(G, e){
  const B = e.B = BOSS.B, locked = paneLocked(G, e);
  G.setLamp(G.state.player.lamp === 'dark' ? 'dark' : 'coloured');
  e.f = {
    B, locked, t: 0, ph: 0, hp: 1, php: PHP, crystals: 4, p: {x: 22, y: 17}, crouch: false, iframes: 0, rooted: 0, noAtk: 0, atkCd: 0,
    glare: 0, move: null, gap: 2.6, seqI: 0, win: null, washLeft: 0, washAge: 0, trans: TRANS, lag: 0, glide: 0, setI: 0, lit: true, cycT: 0,
    sigClock: 0, sigSpent: '', realSig: 0, obeyed: 0, lampMark: -99, darkT: 0, lamp: G.state.player.lamp, flash: 0, fx: [], call: null, say: null, sound: null,
    shadow: SHADOW_SETS[0].map(([x, y]) => ({x, y, fx: x, fy: y, tx: x, ty: y, r: 3.2}))
  };
  e.mode = 'fight';
  G.hideOverlay('defeat-overlay'); G.hideOverlay('victory-overlay');
}
function paneLocked(G, e){ return e.override === null ? !!G.getFlag(PANE_FLAG) : e.override; }

const sayKey = (f, key, params) => { f.say = {key, params, left: 5}; };
const callKey = (f, key, params) => { if (f.lamp === 'dark' || f.ph === 0) f.call = {key, params, left: 3}; };

function openWindow(f, kind, dur){
  f.win = {kind, dur, left: dur};
  f.sound = {key: 'boss.snd.slack', left: 1.2};
  sound('slack');
  if (kind === 'cycle') callKey(f, 'boss.call.cycle'); else if (kind === 'wash') callKey(f, 'boss.call.washEnd'); else callKey(f, 'boss.call.win', {s: dur});
  if (f.ph === 0 && f.lamp === 'coloured') f.realSig = 2;
}

function startMove(f, id, trap){
  const P = moveParams(f.B, id, f.locked);
  const m = {id, t: 0, tele: trap ? 0.9 : P.tele, r: id === 'drop' ? DROP_R : (P.dia || 0) / 2, lockAt: trap ? 0 : LOCK_AT[id] * P.tele,
    locked: false, x: f.p.x, y: f.p.y, a: 0, trap: !!trap, fired: false, after: 0, hold: false};
  aim(f, m);
  f.move = m; f.lag = f.B.lag; f.setI = (f.setI + 1) % SHADOW_SETS.length;
  f.sound = {key: 'boss.snd.' + id, left: Math.max(1, m.tele)};
  callKey(f, 'boss.call.ratchet', {move: '{move:' + id + '}'});
  sound(id, m.tele);
}
function aim(f, m){
  if (m.locked) return;
  m.x = f.p.x; m.y = f.p.y; m.a = Math.atan2(f.p.y - TOWER.y, f.p.x - TOWER.x);
}

function hurt(G, e, f, dmg, cause){
  if (f.trans > 0 || (f.iframes > 0 && cause !== 'lamp')) return;
  f.php -= dmg; f.iframes = 0.5; f.flash = 0.35; f.lastCause = cause;
  sayKey(f, 'boss.say.hit', {move: '{move:' + (cause === 'lamp' ? 'drop' : cause) + '}', n: dmg});
  if (f.php <= 0) die(G, e, f, cause);
}
function die(G, e, f, cause){
  if (cause !== 'fall' && f.obeyed && f.t - f.lampMark < 12) cause = 'lamp';
  e.mode = 'dead'; e.dead = {cause, t: f.t, ph: f.ph, hp: f.hp, obeyed: f.obeyed};
  renderDefeat(G); G.showOverlay('defeat-overlay');
}

function fire(G, e, f, m){
  m.fired = true;
  f.fx.push({kind: 'zone', m: {...m}, life: 0.4});
  if (m.id === 'wash'){ f.washLeft = WASH_HOLD; f.washAge = 0; m.hold = true; return; }
  if (inZone(f, m, f.p)){
    hurt(G, e, f, m.trap ? TRAP_DMG : DMG[m.id], m.trap ? 'lamp' : m.id);
    if (m.id === 'dust' && e.mode === 'fight'){
      f.p.x += 14;
      if (f.p.x > f.B.arena.w){ sayKey(f, 'boss.say.fall'); die(G, e, f, 'fall'); }
    }
  }
  m.after = m.id === 'noon' ? 0.6 : RECOVER;
  if (m.id === 'drop' && f.ph === 0 && !m.trap) openWindow(f, 'drop', f.B.phases[0].win.dur);
}

function nextPhase(G, e, f){
  if (f.ph === 3){
    e.mode = 'won'; e.won = {t: f.t, dark: f.darkT / f.t > 0.5};
    renderVictory(G); G.showOverlay('victory-overlay');
    document.getElementById('victory-overlay').focus();   // the dialog itself, not a button: a held Space (attack) must not press one
    return;
  }
  f.ph++; f.trans = TRANS; f.move = null; f.win = null; f.washLeft = 0; f.sigClock = 0; f.cycT = 0; f.lit = true; f.gap = GAP[f.ph]; f.seqI = 0; f.realSig = 0;
  f.fx.length = 0;
}

function attack(G, e, f){
  if (f.trans > 0 || f.atkCd > 0 || f.crouch || f.rooted > 0 || f.noAtk > 0) return;
  if (Math.hypot(f.p.x - TOWER.x, f.p.y - TOWER.y) > RANGE){ if (!f.say || f.say.key !== 'boss.say.range') sayKey(f, 'boss.say.range', {r: RANGE}); return; }
  f.atkCd = ATK_CD;
  const ph = f.B.phases[f.ph], open = !!f.win;
  const per = (ph.hp[0] - ph.hp[1]) / (NEED[f.ph] * Math.floor(ph.win.dur / ATK_CD));
  let dmg = open ? per : per * CHIP;
  if (open && f.ph >= 1 && f.lamp === 'coloured') dmg *= 0.5;   // false lamp signals pull half the party off the window
  f.hp = Math.max(ph.hp[1], f.hp - dmg);
  f.fx.push({kind: 'hit', x: TOWER.x + (Math.random() - 0.5) * 3, y: TOWER.y + (Math.random() - 0.5) * 3, life: 0.25, big: open});
  if (f.hp <= ph.hp[1] + 1e-9) nextPhase(G, e, f);
}

function obey(G, e, f){
  const s = curSig(f);
  if (!s || s.real || (s.kind !== 'swap' && s.kind !== 'retreat')) return;
  f.sigSpent = s.key; f.obeyed++; f.lampMark = f.t;
  if (s.kind === 'swap'){
    f.p.x = TOWER.x + 5.5; f.p.y = TOWER.y; f.rooted = 1; f.move = null; startMove(f, 'drop', true); sayKey(f, 'boss.say.swap');
  } else { f.p.x = 1.5; f.p.y = TOWER.y; f.noAtk = 5; sayKey(f, 'boss.say.retreat'); }
}

function step(G, e, f, dt){
  const B = f.B, ph = B.phases[f.ph], keys = e.keys;
  f.t += dt; f.lamp = G.state.player.lamp;
  if (f.lamp === 'dark') f.darkT += dt;
  for (const k of ['iframes', 'rooted', 'noAtk', 'atkCd', 'flash', 'realSig', 'trans']) f[k] = Math.max(0, f[k] - dt);
  for (const k of ['say', 'call', 'sound']) if (f[k] && (f[k].left -= dt) <= 0) f[k] = null;
  f.fx = f.fx.filter(x => (x.life -= dt) > 0);

  // player
  f.crouch = !!(keys.ShiftLeft || keys.ShiftRight);
  // third person: W/S go along the facing, A/D across it. heading is the camera's (radians from world +x toward +z; world x is westward, z southward);
  // arena ax = width - x, ay = z + depth/2, hence the signs.
  // the touch stick (pad.f forward, pad.s right, analog) adds to the keys; a key is full strength, the stick's push sets the speed
  const fw = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + pad.f, st = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + pad.s, hd = e.heading || 0;
  const dx = -(fw * Math.cos(hd) - st * Math.sin(hd)), dy = fw * Math.sin(hd) + st * Math.cos(hd);
  if ((dx || dy) && f.rooted <= 0){
    const n = Math.hypot(dx, dy), sp = SPEED * (f.crouch ? 0.45 : 1) * Math.min(1, n);
    f.p.x = clamp(f.p.x + dx / n * sp * dt, 0.4, B.arena.w - 0.4); f.p.y = clamp(f.p.y + dy / n * sp * dt, 0.4, B.arena.d - 0.4);
  }
  if (keys.Space || keys.KeyJ) attack(G, e, f);
  if (e.mode !== 'fight') return;

  // glare: only while the mirrors are lit; boss multiplier (phase 4) divides the base seconds-per-stack from environment.yaml
  const lit = f.ph === 3 ? f.lit : true, mult = f.ph === 3 && ph.cycle ? ph.cycle.gain : 1;
  const gs = mult === 1 ? G.spec : {...G.spec, glare: {...G.spec.glare, gainSec: G.spec.glare.gainSec / mult}};
  f.glare = glareStep(gs, f.glare, dt, lit, inShadow(f, f.p), null);

  // shadows: start gliding only `lag` seconds after the ratchet began
  if (f.lag > 0 && (f.lag -= dt) <= 0){
    f.glide = GLIDE;
    f.shadow.forEach((s, i) => { s.fx = s.x; s.fy = s.y; s.tx = SHADOW_SETS[f.setI][i][0]; s.ty = SHADOW_SETS[f.setI][i][1]; });
  }
  if (f.glide > 0){
    f.glide -= dt; const u = 1 - Math.max(0, f.glide) / GLIDE;
    f.shadow.forEach(s => { s.x = s.fx + (s.tx - s.fx) * u; s.y = s.fy + (s.ty - s.fy) * u; });
  }

  // the cliff's own shutter loop (phase 2 onwards): runs on its own clock, independent of the fight
  if (f.ph >= 1) f.sigClock += dt;
  if (f.trans > 0) return;

  if (f.ph === 3){
    const was = f.lit; f.cycT += dt; f.lit = (f.cycT % ph.cycle.period) < ph.cycle.lit;
    if (was && !f.lit) openWindow(f, 'cycle', ph.win.dur);
  }
  if (f.win && (f.win.left -= dt) <= 0){ f.win = null; f.gap = GAP[f.ph]; }
  if (f.washLeft > 0){ f.washLeft -= dt; f.washAge += dt; }

  const m = f.move;
  if (!m){
    if (!f.win && (f.gap -= dt) <= 0){
      const seq = SEQ[f.ph]; startMove(f, seq[f.seqI++ % seq.length]);
    }
    return;
  }
  m.t += dt;
  if (!m.locked){
    if (m.t >= m.lockAt){
      m.locked = true;
      if (m.id !== 'wash' && m.lockAt > 0){ f.sound = {key: 'boss.snd.lock', left: 1}; sound('lock'); callKey(f, 'boss.call.lock'); }
    } else aim(f, m);
  }
  if (!m.fired && m.t >= m.tele) fire(G, e, f, m);
  if (e.mode !== 'fight') return;
  if (m.hold){
    f.sound = {key: 'boss.snd.washHold', left: 0.3};
    if (f.washLeft <= 0){ f.move = null; f.gap = GAP[f.ph]; if (f.ph === 1) openWindow(f, 'wash', ph.win.dur); }
  } else if (m.fired && (m.after -= dt) <= 0){
    f.move = null; f.gap = GAP[f.ph];
    if (m.id === 'noon' && f.ph === 2) openWindow(f, 'noon', ph.win.dur);
  }
}

/* ---------- what the 3D half shows of the cliff's shutter signals ---------- */
function leafOn(f, i){
  const s = curSigVisual(f), u = Math.floor(f.t * 4);
  if (s === 'swap') return [1, 1, 0, 1, 1, 1, 0, 0][(u + i) % 8] === 1;
  if (s === 'retreat') return true;
  if (s === 'pulse') return (i + u) % 4 === 0;
  return false;
}
const curSigVisual = f => {
  if (f.ph < 1) return null;
  const c = f.sigClock % SIG_PERIOD, s = SIGS.find(x => c >= x.at && c < x.at + SIG_SHOW);
  return s ? s.kind : null;
};

/* ---------- overlays ---------- */
const CSS = `<style>
.f49o{background:rgba(8,0,2,.88)}
.f49o .card{max-width:620px;margin:0 16px;padding:28px 32px;border:1px solid #7a1520;border-radius:10px;background:#12060a;box-shadow:0 0 60px rgba(200,20,40,.35);text-align:center}
.f49o .eyebrow{font:12px ui-monospace,monospace;letter-spacing:.2em;color:#fb7185}
.f49o h2{margin:6px 0 12px;font-size:44px;letter-spacing:.08em;color:#ef4444;text-shadow:0 0 18px rgba(239,68,68,.6)}
.f49o.win .card{border-color:#9a8f4a;background:#100e06;box-shadow:0 0 60px rgba(255,220,120,.25)}
.f49o.win .eyebrow{color:#e6c870}.f49o.win h2{color:#ffe9a8;text-shadow:0 0 18px rgba(255,220,120,.5);font-size:36px}
.f49o p{margin:8px 0;line-height:1.7;font-size:14px;color:#e8d8d4}.f49o .core{color:#ffd9a0}.f49o .st{font-size:12px;color:#a89;}
.f49o .act{margin:0 0 10px;font-size:30px;font-weight:bold;line-height:1.3;color:#ffd27a}.f49o details{margin:8px 0;text-align:left}.f49o summary{cursor:pointer;color:#a89;font-size:12px;text-align:center}
.f49o .row{margin-top:18px;display:flex;gap:12px;justify-content:center}
.f49o button{padding:9px 18px;font-size:14px;border-radius:6px;border:1px solid #7a1520;background:#2a0a10;color:#ffe;cursor:pointer}
.f49o button.pri{background:#8a1a28}
/* victory: the fight's own 3D (white spiral light, halo rings) shows through; the clear time and lamp sit in the white bar under the headline. White and amber, as the menu */
.f49o.win{background:none;align-items:safe flex-start;padding-top:9vh;box-sizing:border-box}
.f49o.win .card{max-width:760px;width:100%;padding:0;border:0;background:none;box-shadow:none}
.f49o.win .eyebrow{color:#fff;text-shadow:0 1px 6px #000,0 0 3px #000}
.f49o .hl{margin:4px 0 0;font:900 clamp(32px,8vw,84px)/1.1 ui-monospace,"Segoe UI",monospace;letter-spacing:.04em;color:#fff;-webkit-text-stroke:.14em #000;paint-order:stroke fill;text-shadow:0 0 28px rgba(255,255,255,.75)}
.f49o .vbar{margin:10px auto 0;padding:10px 20px;max-width:620px;background:rgba(255,255,255,.95);border:2px solid #1a1208;border-top:3px solid #ffae52;color:#1a1208}
.f49o.win h2{margin:0 0 4px;font-size:20px;letter-spacing:.06em;color:#1a1208;text-shadow:none}
.f49o.win .vbar p{color:#2a2118;margin:4px 0}.f49o p:empty{display:none}
.f49o.win .row{margin-top:14px}
body:has(#victory-overlay:not(.hidden)) :is(#side,#ui,#menubtn,#touch,#msg,#combat,#bplate){display:none!important}   /* the fight's HUD gets out of the picture; Restart and the language buttons are back with the next fight */
.f49o.win button{border:2px solid #1a1208;background:#fff;color:#1a1208}.f49o.win button.pri{background:#ffae52}
</style>`;
function mkOverlay(cls, parts){
  const el = document.createElement('div');
  el.className = 'f49o ' + cls;
  el.innerHTML = CSS + `<div class="card"><div class="eyebrow" data-i18n="${parts.eyebrow}"></div>` + (parts.headline ? `<div class="hl" id="victory-hl" data-i18n="${parts.headline}"></div><div class="vbar">` : '') + `<h2 data-i18n="${parts.title}"></h2>` +
    (parts.act ? `<p class="act"></p>` : '') + `<p class="d1"></p>` +
    (parts.act ? `<details class="why"><summary data-i18n="boss.defeat.why"></summary><p class="core d2"></p></details>` : `<p class="core d2"></p>`) + `<p class="st d3"></p>` + (parts.headline ? '</div>' : '') + `<div class="row"><button class="b1" data-i18n="${parts.back}"></button><button class="b2 pri" data-i18n="${parts.again}"></button></div></div>`;
  return el;
}
function renderDefeat(G){
  const e = G.state.ext.boss, el = document.getElementById('defeat-overlay'), d = e && e.dead, t = G.t;
  if (!el || !d) return;
  const cause = ['lamp', 'fall', 'noon', 'drop', 'sweep', 'dust'].includes(d.cause) ? d.cause : 'drop';
  el.querySelector('.act').textContent = t('boss.defeat.do.' + cause);
  el.querySelector('.d1').textContent = t('boss.defeat.cause.' + cause) + (d.obeyed && cause !== 'lamp' ? ' ' + t('boss.defeat.obeyed', {n: d.obeyed}) : '');
  el.querySelector('.d2').textContent = t('boss.defeat.core');
  el.querySelector('.d3').textContent = t('boss.defeat.stats', {t: fmtT(d.t), n: d.ph + 1, pct: (d.hp * 100).toFixed(1)});
}
function renderVictory(G){
  const e = G.state.ext.boss, el = document.getElementById('victory-overlay'), w = e && e.won;
  if (!el || !w) return;
  el.querySelector('.d1').textContent = G.t('boss.victory.desc', {t: fmtT(w.t), lamp: G.t(w.dark ? 'boss.victory.lamp.dark' : 'boss.victory.lamp.coloured')});
  el.querySelector('.d2').textContent = ''; el.querySelector('.d3').textContent = '';
}

/* ---------- HUD ---------- */
const HUD = `<style>
#panel-boss{font-size:12.5px}:is(#panel-boss,#bplate) .s{color:#9a9388;font-size:11.5px}:is(#panel-boss,#bplate) .bb-bars{display:flex;gap:3px;margin:4px 0}
:is(#panel-boss,#bplate) .bb-bars i{flex:1;height:12px;background:#241f1a;border-radius:3px;overflow:hidden;position:relative}:is(#panel-boss,#bplate) .bb-bars i b{position:absolute;inset:0;right:auto;background:#d6584a}
:is(#panel-boss,#bplate) .bb-bars i.cur{outline:1px solid #ffd27a}:is(#panel-boss,#bplate) .big{font-size:15px;font-weight:bold}
#panel-boss .chain{padding:4px 8px;margin:4px 0;border-left:3px solid #8a7a5a;background:rgba(255,255,255,.04)}
#panel-boss .chain.on{border-color:#ffb36b;color:#ffd9a0}:is(#panel-boss,#bplate) .win{color:#9dffb8;font-weight:bold}
#panel-boss table{border-collapse:collapse;margin:4px 0}#panel-boss td,#panel-boss th{border:1px solid #4a3f30;padding:2px 10px;text-align:center}
#panel-boss td.on,#panel-boss th.on{background:#5a3a14;color:#fff;font-weight:bold}
/* wide layout: the fight card comes first and is never capped, so the call / hit / signal / lamp rows are on screen without scrolling; the info cards follow */
@media (min-width:701px){body[data-scene="boss"] #panel-boss{order:-1;max-height:none;overflow:visible}body[data-scene="boss"] #side #hud{position:static}}
</style>
<div id="bb-prep">
 <div class="big" data-i18n="boss.prep.title"></div>
 <div class="big" id="bb-pstate" style="margin:4px 0"></div><div class="s" id="bb-pfrom"></div><div class="s" id="bb-pseason" style="color:#ffb36b"></div>
 <div class="s" data-i18n="boss.prep.table" style="margin-top:6px"></div>
 <table><tr><th></th><th id="bb-thopen" data-i18n="boss.prep.col.open"></th><th id="bb-thlock" data-i18n="boss.prep.col.locked"></th></tr>
 <tr><td data-i18n="boss.prep.row.dia"></td><td id="bb-d0"></td><td id="bb-d1"></td></tr><tr><td data-i18n="boss.prep.row.tele"></td><td id="bb-t0"></td><td id="bb-t1"></td></tr></table>
 <div class="s" id="bb-arena"></div>
 <div id="bb-dbg" class="hidden" style="margin-top:8px"><span data-i18n="boss.prep.debug"></span> <button id="bb-dauto" data-i18n="boss.prep.dbg.auto"></button><button id="bb-dlock" data-i18n="boss.prep.dbg.lock"></button><button id="bb-dopen" data-i18n="boss.prep.dbg.open"></button></div>
 <div style="margin-top:8px"><button id="bb-start" class="active" data-i18n="boss.prep.start"></button><button id="bb-back" data-i18n="boss.prep.back"></button></div>
</div>
<div id="bb-fight" class="hidden">
 <div class="big" id="bb-phase"></div><div class="bb-bars" id="bb-bars"></div><div class="s" id="bb-bartxt"></div>
 <div id="bb-hpt" style="margin-top:4px"></div><div class="bar"><div class="fill" id="bb-hpf" style="background:#d6584a"></div></div>
 <div id="bb-glrow"><span id="bb-gl"></span> <span class="s" id="bb-glh"></span></div><div class="bar" id="bb-glbar"><div class="fill" id="bb-glf" style="background:linear-gradient(90deg,#ffe9a8,#ffc14d,#ff7a2e,#ff3b2e)"></div></div>
 <div class="s" data-i18n="boss.chain.title"></div><div class="chain" id="bb-chain"></div><div class="s" id="bb-shadow"></div>
 <div style="margin-top:4px"><span class="s" data-i18n="boss.win.label"></span> <span id="bb-win"></span></div><div class="s" id="bb-winrule"></div><div class="s" id="bb-noon"></div>
 <div style="margin-top:6px"><span class="s" data-i18n="boss.sig.title"></span> <b id="bb-sig"></b> <span class="s" id="bb-from"></span></div>
 <div id="bb-call" style="color:#9fd4e6;min-height:1.3em"></div><div id="bb-say" style="color:#ffb36b;min-height:1.3em"></div>
 <div class="s"><span data-i18n="boss.hud.lamp"></span> <b id="bb-lamp"></b> <button id="bb-lampbtn">L</button> <span id="bb-mult"></span> · <span id="bb-time"></span></div>
</div>
<div class="s" id="bb-ctl" style="margin-top:6px" data-i18n="boss.ctl"></div><div class="s" id="bb-src"></div>`;

const ENTRY = `<div class="big" style="font-weight:bold" data-i18n="boss.entry.title"></div><div class="s" style="margin:4px 0" data-i18n="boss.entry.desc"></div><button id="bb-enter" class="active" data-i18n="boss.entry.btn"></button>`;

export default {
  id: 'boss',
  flags: {},   // PANE_FLAG is declared by the quest feature; this feature only reads it
  install(G){
    const q = new URLSearchParams(location.search);
    const set = (n, k, v) => { if (n[k] !== String(v)) n[k] = String(v); };
    let el = null, built = false;
    const fresh = () => ({mode: 'prep', B: BOSS.B, override: {locked: true, open: false}[q.get('pane')] ?? null, keys: {}, f: null, dead: null, won: null});
    const enter = () => G.setScene('boss', {from: G.state.scene});
    const leaveTo = () => { G.setScene(G.sceneIds().includes('white-lamp-hollow') ? 'white-lamp-hollow' : 'valley', {from: 'boss'}); };

    loadBoss().then(r => { BOSS.kind = r.kind; BOSS.err = r.err || ''; if (r.B) BOSS.B = r.B; const e = G.state && G.state.ext.boss; if (e && e.mode === 'prep') e.B = BOSS.B; });

    const dead = mkOverlay('', {act: true, eyebrow: 'boss.defeat.eyebrow', title: 'boss.defeat.title', back: 'boss.defeat.back', again: 'boss.defeat.retry'});
    const won = mkOverlay('win', {headline: 'boss.victory.headline', eyebrow: 'boss.victory.eyebrow', title: 'boss.victory.title', back: 'boss.victory.back', again: 'boss.victory.again'});
    G.mountOverlay('defeat-overlay', dead); G.mountOverlay('victory-overlay', won);
    won.querySelector('.d1').id = 'victory-d1';
    won.setAttribute('role', 'dialog'); won.setAttribute('aria-modal', 'true'); won.setAttribute('aria-labelledby', 'victory-hl'); won.setAttribute('aria-describedby', 'victory-d1'); won.tabIndex = -1;
    const retry = () => { const e = G.state.ext.boss; e.keys = {}; newFight(G, e); };
    for (const o of [dead, won]){ o.querySelector('.b1').onclick = leaveTo; o.querySelector('.b2').onclick = retry; }

    G.registerScene({
      id: 'boss', pauseClock: true,
      enter(G){
        const e = G.state.ext.boss; e.mode = 'prep'; e.B = BOSS.B; e.keys = {}; e.f = null;
        G.hideOverlay('defeat-overlay'); G.hideOverlay('victory-overlay'); G.setMsg(null);
      },
      leave(G){ G.hideOverlay('defeat-overlay'); G.hideOverlay('victory-overlay'); const e = G.state.ext.boss; if (e) e.keys = {}; },
      update(G, fr){
        const e = G.state.ext.boss;
        if (e.mode === 'fight') step(G, e, e.f, Math.min(fr.dtReal, 0.05));
      },
      hud(G){
        const e = G.state.ext.boss, f = e.f, t = G.t, B = e.B, prep = e.mode === 'prep';
        el.querySelector('#bb-prep').classList.toggle('hidden', !prep); el.querySelector('#bb-fight').classList.toggle('hidden', prep); document.getElementById('bplate').classList.toggle('hidden', prep);
        const $ = id => document.getElementById(id);   // the status block's rows were moved out of the panel into #bplate, ids stay unique
        set($('bb-src'), 'textContent', t('boss.src.' + BOSS.kind, {err: BOSS.err}));
        if (prep){
          const lk = paneLocked(G, e), o = moveParams(B, 'noon', false), l = moveParams(B, 'noon', true);
          set($('bb-pstate'), 'textContent', t('boss.prep.state', {state: t((lk ? 'boss.prep.locked' : 'boss.prep.open') + (e.override === null ? '' : 'Forced'))}));   // the label only says "Test Pane done" when the quest flag is what locked it
          set($('bb-pfrom'), 'textContent', t(e.override === null ? 'boss.prep.from.flag' : 'boss.prep.from.debug') + ' ' + PANE_FLAG + '=' + !!G.getFlag(PANE_FLAG));
          set($('bb-pseason'), 'textContent', lk && e.override === null && G.getFlag('flag_f049_aim_data_published') ? t('boss.prep.season') : '');
          set($('bb-d0'), 'textContent', o.dia); set($('bb-d1'), 'textContent', l.dia); set($('bb-t0'), 'textContent', o.tele); set($('bb-t1'), 'textContent', l.tele);
          $('bb-thopen').classList.toggle('on', !lk); $('bb-thlock').classList.toggle('on', lk);
          for (const [id, on] of [['bb-d0', !lk], ['bb-t0', !lk], ['bb-d1', lk], ['bb-t1', lk]]) $(id).classList.toggle('on', on);
          set($('bb-arena'), 'textContent', t('boss.prep.arena', {w: B.arena.w, d: B.arena.d, drop: B.arena.drop, r: RANGE}));
          for (const [id, v] of [['bb-dauto', null], ['bb-dlock', true], ['bb-dopen', false]]) $(id).classList.toggle('active', e.override === v);
          $('bb-start').disabled = !dataReady();   // the fight reads its numbers from boss.md: no start on the snapshot while the file is still loading
          return;
        }
        const ph = B.phases[f.ph], bars = $('bb-bars');
        if (!bars.children.length) for (let i = 0; i < B.barsTotal; i++) bars.insertAdjacentHTML('beforeend', '<i><b></b></i>');
        const perBar = 1 / B.barsTotal, curBar = clamp(Math.ceil(f.hp / perBar - 1e-9), 1, B.barsTotal);
        [...bars.children].forEach((c, i) => {   // left = bar 7 ... right = bar 1
          const n = B.barsTotal - i, fill = clamp((f.hp - (n - 1) * perBar) / perBar, 0, 1);
          c.firstChild.style.width = fill * 100 + '%'; c.classList.toggle('cur', n === curBar);
        });
        set($('bb-phase'), 'textContent', t('boss.hud.phase', {n: f.ph + 1, name: t('boss.phase.' + (f.ph + 1))}));
        set($('bb-bartxt'), 'textContent', (G.i18n.getLang() === 'zh' ? B.nameZh : B.nameEn) + '　' + t('boss.hud.bars', {n: curBar, total: B.barsTotal, pct: (f.hp * 100).toFixed(1)}));
        set($('bb-hpt'), 'textContent', t('boss.hud.hp', {hp: Math.max(0, Math.ceil(f.php)), max: PHP, n: f.crystals}));
        $('bb-hpf').style.width = clamp(f.php / PHP * 100, 0, 100) + '%';
        const gl = Math.floor(f.glare + 1e-9);
        set($('bb-gl'), 'textContent', t('boss.hud.glare', {n: f.glare.toFixed(1), max: G.spec.glare.max}));
        set($('bb-glh'), 'textContent', gl >= 4 ? t('boss.glare.l4') : gl >= 3 ? t('boss.glare.l3') : '');
        $('bb-glf').style.width = f.glare / G.spec.glare.max * 100 + '%';
        const snd = f.win ? {key: 'boss.snd.slack'} : f.sound;
        set($('bb-chain'), 'textContent', t(snd ? snd.key : 'boss.snd.idle'));
        $('bb-chain').classList.toggle('on', !!snd);
        set($('bb-shadow'), 'textContent', f.lag > 0 ? t('boss.shadow.lag', {s: Math.ceil(f.lag)}) : f.glide > 0 ? t('boss.shadow.moving') : t('boss.shadow.idle'));
        set($('bb-win'), 'textContent', f.win ? t('boss.win.open', {s: f.win.left.toFixed(1)}) : t('boss.win.none'));
        $('bb-win').className = f.win ? 'win' : 's';
        set($('bb-winrule'), 'textContent', t('boss.win.p' + (f.ph + 1), {sec: ph.win.dur, period: ph.win.period}));
        const n = moveParams(B, 'noon', f.locked);
        set($('bb-noon'), 'textContent', t('boss.hud.noon', {dia: n.dia, tele: n.tele, pane: t(f.locked ? 'boss.pane.locked' : 'boss.pane.open')}));
        const sg = curSig(f);
        set($('bb-sig'), 'textContent', f.lamp === 'dark' ? t('boss.sig.dark') : sg ? t('boss.sig.' + sg.kind) : t('boss.sig.none'));
        set($('bb-from'), 'textContent', sg ? t(sg.real ? 'boss.sig.fromTeam' : 'boss.sig.fromCliff') : '');
        const fill = c => c && t(c.key, {...c.params, move: c.params && String(c.params.move).startsWith('{move:') ? t('boss.move.' + c.params.move.slice(6, -1)) : undefined});
        set($('bb-call'), 'textContent', f.call ? fill(f.call) : '');
        set($('bb-say'), 'textContent', f.say ? fill(f.say) : '');
        set($('bb-lamp'), 'textContent', t('boss.lamp.' + f.lamp));
        set($('bb-mult'), 'textContent', t('boss.hud.mult', {m: f.ph >= 1 && f.lamp === 'coloured' ? 0.5 : 1}));
        set($('bb-time'), 'textContent', t('boss.hud.time', {t: fmtT(f.t)}));
      },
      key(G, e){
        const b = G.state.ext.boss;
        if (/^(Space|Arrow|Enter)/.test(e.code) && e.target === document.body) e.preventDefault();
        if (e.code === 'KeyM') muted = !muted;
        if (e.code === 'KeyL' || e.key === '1' || e.key === '3'){
          const lamp = e.key === '1' ? 'coloured' : e.key === '3' ? 'dark' : G.state.player.lamp === 'dark' ? 'coloured' : 'dark';
          G.setLamp(lamp);
        }
        if (b.mode === 'prep' && e.code === 'Enter' && dataReady()){ document.activeElement.blur(); newFight(G, b); }
        if (b.mode === 'dead' && e.code === 'Enter') retry();
        if (b.mode === 'fight'){
          b.keys[e.code] = true;
          if (e.code === 'KeyQ' || e.code === 'KeyE') obey(G, b, b.f);   // E: the touch layer's Interact button
          if (e.code === 'KeyR'){
            const f = b.f;
            if (f.crystals > 0 && f.php < PHP){ f.crystals--; f.php = Math.min(PHP, f.php + CRYSTAL_HEAL); sayKey(f, 'boss.say.crystal', {n: CRYSTAL_HEAL}); }
            else if (f.crystals <= 0) sayKey(f, 'boss.say.noCrystal');
          }
        }
      }
    });

    G.registerScene3D(makeBossScene3D({MV, TOWER, RANGE, BACK_SHADOW, FOURTH_SHADOW, SHADOW_SETS, ZCOL, LEAF, moveParams, paneLocked, inShadow, leafOn, clamp}));

    // the bottom-right combat corner (#combat, laid out in index.html) holds the boss actions on every device while the boss scene is active; the touch layer's Interact and Go/Stop step aside
    const top = document.getElementById('c-top'), low = document.getElementById('c-low');
    if (top && low){
      const GLYPH = {
        attack: '<path d="M6 18L18 6M15 5h4v4M8 13l3 3M5 19l2-2"/>',
        crouch: '<path d="M7 9l5 5 5-5M7 15h10"/>',
        signal: '<circle cx="12" cy="12" r="2"/><path d="M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10"/>',
        crystal: '<path d="M12 3l6 7-6 11-6-11zM6 10h12"/>'
      };
      const mk = (row, id, key, hold, label) => {
        const b = document.createElement('button'); b.id = 'tb-' + id; b.dataset.scene = 'boss'; b.className = 'cb hidden' + (id === 'attack' ? ' big' : ''); b.setAttribute('aria-keyshortcuts', label);
        b.innerHTML = '<span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + GLYPH[id] + '</svg>' + (id === 'crystal' ? '<span class="bd"></span>' : '') + '</span><span class="key" aria-hidden="true">' + label.toUpperCase() + '</span>';
        const ev = type => dispatchEvent(new KeyboardEvent(type, {code: key, key: key.replace('Key', '').toLowerCase()}));
        if (hold){   // held like the key: Space = attack, Shift = crouch; the key itself is the keyboard route, so the button stays out of the tab order
          b.tabIndex = -1;
          const set = on => { const e = G.state.ext.boss; if (e){ if (on) e.keys[key] = true; else delete e.keys[key]; } b.classList.toggle('active', on); };
          b.addEventListener('pointerdown', ev2 => { ev2.preventDefault(); try{ b.setPointerCapture(ev2.pointerId); }catch(err){ /* capture is only so a slid finger still releases the button */ } set(true); });
          for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => set(false));
        } else b.addEventListener('click', e => { ev('keydown'); if (e.detail) b.blur(); });   // a mouse click must not leave focus here, or Space would press this button
        row.append(b); return b;
      };
      mk(top, 'attack', 'Space', true, 'Space'); mk(low, 'signal', 'KeyQ', false, 'Q'); const cry = mk(low, 'crystal', 'KeyR', false, 'R'); mk(low, 'crouch', 'ShiftLeft', true, 'Shift');
      // accessible names follow the language; the crystal's count is the real one (4 per fight)
      const names = () => { for (const id of Object.keys(GLYPH)) document.getElementById('tb-' + id).setAttribute('aria-label', G.t('boss.touch.' + id)); };
      G.on('lang:change', names); names();
      const bd = cry.querySelector('.bd');
      G.on('tick', () => {
        const e = G.state.ext.boss; if (G.state.scene !== 'boss' || !e) return;
        const n = String(e.f ? e.f.crystals : 4); if (bd.textContent !== n){ bd.textContent = n; cry.setAttribute('aria-label', G.t('boss.touch.crystal') + ' ' + n); }
      });
      G.on('lang:change', () => cry.setAttribute('aria-label', G.t('boss.touch.crystal') + ' ' + bd.textContent));
      const sync = () => { for (const id of ['t-act', 't-go']){ const b = document.getElementById(id); if (b) b.style.display = G.state.scene === 'boss' ? 'none' : ''; } };
      G.on('scene:change', sync); G.on('reset', sync);
    }
    addEventListener('keyup', ev => { const e = G.state && G.state.ext.boss; if (e) delete e.keys[ev.code]; });
    addEventListener('blur', () => { const e = G.state && G.state.ext.boss; if (e) e.keys = {}; });

    // G.state does not exist yet during install(), and G.panel() reads it: build the panels on the first 'reset' (right after install).
    G.on('reset', () => {
      G.state.ext.boss = fresh();
      if (!built){
        built = true;
        el = G.panel('boss', 'boss'); el.innerHTML = HUD; G.i18n.applyDom(el);
        const entry = G.panel('boss-entry', 'valley'); entry.innerHTML = ENTRY; G.i18n.applyDom(entry);
        const $ = id => el.querySelector('#' + id);
        // top-left status in the fight: nameplate, HP, glare and the party multiplier. The panel's own rows are moved here, not copied, so they keep reading from the same source
        const plate = document.createElement('div'); plate.id = 'bplate'; plate.dataset.scene = 'boss'; plate.className = 'hidden';
        plate.innerHTML = '<div class="pl-name"><i aria-hidden="true"></i><span data-i18n="core.plate.name"></span></div>';
        // What is needed mid-fight stays on screen and is moved here (phase, boss bars, HP, glare, output window, lamp signal, the call and the say lines); the rest (chain, mirror shadows, rules, lamp, controls) waits in the menu drawer.
        const winRow = $('bb-win').parentNode, sigRow = $('bb-sig').parentNode;
        winRow.style.marginTop = sigRow.style.marginTop = '2px';
        for (const id of ['bb-call', 'bb-say']) $(id).style.minHeight = '0';
        plate.append($('bb-phase'), $('bb-bars'), $('bb-bartxt'), $('bb-hpt'), $('bb-hpf').parentNode, $('bb-glrow'), $('bb-glbar'), $('bb-mult'), winRow, sigRow, $('bb-call'), $('bb-say'));
        document.getElementById('view').append(plate); G.i18n.applyDom(plate);
        entry.querySelector('#bb-enter').onclick = ev => { ev.target.blur(); enter(); };
        $('bb-start').onclick = ev => { ev.target.blur(); newFight(G, G.state.ext.boss); };
        $('bb-back').onclick = ev => { ev.target.blur(); G.setScene('valley', {from: 'boss'}); };
        for (const [id, v] of [['bb-dauto', null], ['bb-dlock', true], ['bb-dopen', false]]) $(id).onclick = ev => { ev.target.blur(); G.state.ext.boss.override = v; };
        $('bb-lampbtn').onclick = ev => { ev.target.blur(); G.setLamp(G.state.player.lamp === 'dark' ? 'coloured' : 'dark'); };
        if (q.has('boss')) setTimeout(enter, 0);   // ?boss=1[&pane=locked|open]: jump straight in (demo entry)
        if (q.has('debug')){ $('bb-dbg').classList.remove('hidden'); window.__f049G = G; }   // debug only (?debug=1): the lock override buttons and the game object for bots/console; ?pane= stays a plain URL parameter
      }
    });
    G.on('valley:tower', enter);   // the road's end: walking up to the pass tower is the way in (the panel button is the shortcut)
    G.on('lang:change', () => { const e = G.state && G.state.ext.boss; if (!e) return; if (e.dead) renderDefeat(G); if (e.won) renderVictory(G); });
  }
};
