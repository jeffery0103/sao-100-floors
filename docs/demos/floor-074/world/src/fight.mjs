// The player's side of a fight: health, stamina, sword skills, blows given and taken. Numbers come from the shared rules (S16),
// timing and damage of every skill from floor 24's hero data, feel, trails, cut-ins and hit marks from the shared modules.
// ai_assisted: true, human_reviewed: false
import * as THREE from 'three';
import { deriveStats, hpMax, spend, explainAction, staminaTick } from '../../../../shared/stats/stats-core.js';
import { createFeel, hitStop, browserVibrate } from '../../../../shared/feel/feel.js';
import { createSwordTrail } from '../../../../shared/sword-trail/sword-trail.js';
import { createCinema, prefersReducedMotion } from '../../../../shared/burst/burst-cinema.js';
import { createBurstOverlay } from '../../../../shared/burst/burst-overlay.js';
import { createSkillFx } from '../../../floor-024/skill-fx.js';
import { looks } from '../../../floor-024/strike-fx.js';
import { segmentGap } from '../../../floor-024/hit.js';
import { each, skillOf, skillsOf } from './hero.mjs';
import { json } from './assets.mjs';

export const POTION = 'item_f074_recovery_potion', BASE_HP = 7230;        // the HP floor 24's damage numbers were written for
const COOL = { main: 4, dash: 6 }, ENERGY = { hit: 3, parry: 15, hurt: 4, full: 100 }, PARRY = 11, ARC = 1.25;
const DEFAULTS = { kirito: { main: 'horizontal_square', dash: 'sonic_leap', burst: 'howling_octave' }, asuna: { main: 'linear', dash: 'shooting_star', burst: 'star_splash' }, yuuki: {} };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export async function createFight({ scene, camera, hero, player, foes, dummies, sound, phone, calm = prefersReducedMotion(), level = 84, on = () => {} }) {
  const rules = await json('../../../shared/stats/stats-rules.json'), feel = createFeel({ vibrate: browserVibrate(), reducedMotion: calm });
  // Where the figure of a skill is drawn: chest height, in front of the hero, no further than the nearest foe.
  const ahead = () => { const p = player.p, near = Math.min(1.5, ...[...foes.list, ...dummies.list].filter(f => f.alive).map(f => Math.max(.6, Math.hypot(f.p.x - p.x, f.p.z - p.z) - f.radius))); return new THREE.Vector3(p.x - Math.sin(hero.face) * near, p.y + 1.15, p.z - Math.cos(hero.face) * near); };
  const trail = createSwordTrail({ THREE, scene, camera, colors: { ...looks, yuuki: { color: '#b48cff', inner: .35 } }, level: phone ? 'phone' : 'full' }), skillFx = createSkillFx(scene, { calm, quality: () => phone ? 'phone' : 'laptop' }), cinema = createCinema({ calm }), overlay = createBurstOverlay({ container: document.body, zIndex: 20 });
  const S = { level, hp: 0, max: 0, sp: null, d: null, energy: 0, cd: { main: 0, dash: 0 }, potion: 0, combo: 0, comboT: 0, dead: false, deadT: 0, title: null, numbers: [], picks: structuredClone(DEFAULTS), hits: 0, shield: 0, regen: 0 };
  let struck = new Set(), lastT = 0, serial = -1, seq = 0, stepped = -1;
  function setLevel(n) { const share = S.max ? S.hp / S.max : 1; S.level = n; S.max = hpMax(n); S.hp = Math.round(S.max * share); S.d = deriveStats({ level: n }, rules); S.sp ??= { sp: S.d.sp_max, delay: 0, exhausted: false, exhausted_t: 0 }; } setLevel(level);
  const pick = slot => { const id = hero.id, list = skillsOf(id, slot); return list.find(s => s.id === S.picks[id]?.[slot]) ?? list[0]; };
  const look = () => hero.id === 'yuuki' ? 'yuuki' : hero.act.raw?.light && looks[hero.act.raw.light] ? hero.act.raw.light : hero.id;
  const pay = (a, ctx) => { const r = spend(S.sp, a, S.d, rules, ctx); if (r.ok) S.sp = r.state; else on('tired', explainAction(S.sp, a, S.d, rules, ctx).reason); return r.ok; };
  const targets = () => [...foes.list.filter(f => f.alive && Math.abs(f.p.y - player.p.y) < 3), ...dummies.list];
  // Turns towards the nearest enemy roughly in front, so a blow lands where the player means it.
  function aim(range, dir) { const p = player.p; let best = null, bd = range; for (const f of targets()) { const dx = f.p.x - p.x, dz = f.p.z - p.z, d = Math.hypot(dx, dz) - f.radius, a = Math.atan2(-dx, -dz), off = Math.abs(wrap(a - dir)); if (off > 1.5 && d > 1.6) continue; const s = d + off * 1.1; if (s < bd) { bd = s; best = a; } } hero.face = best ?? dir; return best !== null; }
  function number(at, value, heavy) { S.numbers.push({ id: ++seq, value, heavy, at: at.clone().add(new THREE.Vector3((Math.random() - .5) * .5, .3 + Math.random() * .3, 0)), age: 0 }); if (S.numbers.length > 14) S.numbers.shift(); }
  // A step or a dash stops in front of whoever stands in its way, at sword's length, and does not run through.
  const room = go => { if (go <= 0) return go; const p = player.p, fx = -Math.sin(hero.face), fz = -Math.cos(hero.face), leap = !!hero.act.raw?.dash; for (const f of targets()) { const dx = f.p.x - p.x, dz = f.p.z - p.z, ahead = dx * fx + dz * fz; if (ahead > 0 && Math.abs(dx * fz - dz * fx) < f.radius + .45) go = Math.min(go, Math.max(0, ahead - f.radius - (leap ? .95 : .6))); } return go; };
  const api = {
    S, pick, cinema, feel, setLevel, aim,
    names: () => ({ main: pick('main')?.name, dash: pick('dash')?.name, burst: pick('burst')?.name }),
    choose(slot, id) { (S.picks[hero.id] ??= {})[slot] = id; },
    attack(dir) { if (S.dead || cinema.cutting) return false; if (explainAction(S.sp, 'attack', S.d, rules).ok === false) { pay('attack'); return false; } const was = hero.act.serial, r = hero.attack(); if (!r) return false; if (hero.act.serial !== was) { aim(4.2, dir); pay('attack'); } return true; },
    skill(slot, dir) {
      if (S.dead || cinema.cutting) return false; const raw = pick(slot); if (!raw) return false;
      if (slot === 'burst') { if (S.energy < ENERGY.full) { on('energy'); return false; } if (hero.act.move && hero.act.raw?.fixed) return false; S.energy = 0; aim(7, dir); hero.act.move = null; hero.rouse(); cinema.start(raw, looks[look()]?.color ?? '#5ab8ff'); sound.play('burst-cut'); on('cast', raw); return true; }
      if (S.cd[slot] > 0) return false; if (explainAction(S.sp, 'skill', S.d, rules, { hits: raw.hits.length }).ok === false) { pay('skill', { hits: raw.hits.length }); return false; } if (!hero.cast(raw)) return false; aim(slot === 'dash' ? (raw.dash ?? 5) + 3 : 5, dir); pay('skill', { hits: raw.hits.length }); S.cd[slot] = COOL[slot]; show(raw); sound.play('skill-charge', { gain: .7 }); on('cast', raw); return true;
    },
    dodge(dir) { if (S.dead || cinema.cutting) return false; if (!explainAction(S.sp, 'dodge', S.d, rules).ok) { pay('dodge'); return false; } if (!hero.dodge(dir)) return false; pay('dodge'); sound.play('whiff', { gain: .7 }); return true; },
    guard(v) { if (S.dead) return; hero.guard(v); },
    drink(count) { if (S.dead || S.potion > 0 || count < 1 || S.hp >= S.max) return false; S.potion = 12; S.regen = S.max * .4; sound.ui('pickup-common'); return true; },
    // A monster's blow reaches the player.
    take(foe, blow) {
      if (S.dead || player.safe) return 'none'; const a = hero.act, from = Math.atan2(-(foe.p.x - player.p.x), -(foe.p.z - player.p.z)); if (a.safe > 0) { on('dodged', foe); return 'dodge'; } if (S.shield > 0 || cinema.cutting) return 'none'; let dmg = S.max * blow.dmg * (.92 + Math.random() * .16);
      if (a.guard > 0 && Math.abs(wrap(from - hero.face)) < ARC) { if (a.guard <= PARRY) { S.energy = Math.min(100, S.energy + ENERGY.parry); sound.play('parry'); feel.emit('guard'); foe.blow = null; foe.go('open'); foe.t = .9; trail.mark(mid(foe), [0, 1, 0], true, 'pale'); on('parry', foe); return 'parry'; } const r = spend(S.sp, 'guard', S.d, rules, { raw_damage: dmg }); S.sp = r.state ?? S.sp; dmg *= .3; sound.play('block'); feel.emit('guard'); S.hp -= dmg; if (r.guard_break) { hero.guard(false); hero.flinch(); on('guard-break'); } }
      else { S.hp -= dmg; S.shield = .5; hero.flinch(); hero.mood = { hurt: 1 }; setTimeout(() => { hero.mood = null; }, 380); sound.play('hurt'); feel.emit('hurt'); S.combo = 0; S.energy = Math.min(100, S.energy + ENERGY.hurt); on('hurt', foe); }
      S.hp = Math.max(0, Math.round(S.hp)); if (!S.hp) { S.dead = true; S.deadT = 0; hero.calm(); hero.flinch(); foes.calm(); on('dead', foe); } return 'hit';
    },
    revive() { S.dead = false; S.hp = S.max; S.shield = 2; S.energy = Math.min(S.energy, 50); hero.calm(); },
    // Runs the current move: returns the forward motion the body wants this frame.
    update(dt, dir) {
      S.shield = Math.max(0, S.shield - dt); S.potion = Math.max(0, S.potion - dt); for (const k in S.cd) S.cd[k] = Math.max(0, S.cd[k] - dt); if (S.comboT > 0 && (S.comboT -= dt) <= 0) S.combo = 0; if (S.title && (S.title.age += dt / 1.3) >= 1) S.title = null; for (const n of S.numbers) n.age += dt / .9; S.numbers = S.numbers.filter(n => n.age < 1); if (S.regen > 0 && !S.dead) { const q = Math.min(S.regen, S.max * .1 * dt); S.regen -= q; S.hp = Math.min(S.max, S.hp + q); } const inFight = foes.list.some(f => f.active); if (!inFight && !S.dead) S.hp = Math.min(S.max, S.hp + S.max * .02 * dt);
      S.sp = staminaTick(S.sp, dt, { sprinting: !!player.sprinting, guarding: hero.act.guard > 0, in_combat: inFight, climbing: false }, S.d, rules); if (S.dead) { S.deadT += dt; return 0; }
      if (cinema.cutting || cinema.view()) for (let n = Math.max(1, Math.round(dt * 60)); n--;) { const raw = cinema.step(); if (raw) { hero.act.move = null; hero.cast(raw); aim(6, hero.face); show(raw); } } if (cinema.cutting) return 0;
      const go = room(hero.tick(dt)), a = hero.act; if (!a.move || a.kind === 'flinch') { trail.end(0); trail.end(1); if (a.kind === 'idle') cinema.end(); return go; } if (a.serial !== serial) { serial = a.serial; struck = new Set(); lastT = 0; stepped = -1; }
      const W = hero.windows(), raw = a.raw, t = a.t, first = W[0]?.[0] ?? 0, end = W.at(-1)?.[1] ?? 0; hero.root.updateMatrixWorld(); let drawing = false;
      W.forEach(([s, e], i) => { if (t < s - 2 || lastT > e + 1) return; const thrust = !!each(raw.thrust, i), heavy = !!each(raw.heavy, i) || raw.stop >= 6; const [hilt, tip] = hero.limb(THREE.MathUtils.clamp(t, s - 2, e + 1), i); if (!thrust && !drawing) { trail.sample(hilt, tip, look(), { hand: 0 }); drawing = true; } if (lastT < s && t >= s) { sound.play(thrust ? 'thrust' : `swing-${hero.id}${heavy ? '-heavy' : ''}`); if (thrust) trail.thrust(hilt, tip, look(), heavy); }
        if (t < s || lastT > e) return; const key = f => i + ':' + f.id; for (const f of targets()) { if (struck.has(key(f))) continue; let got = null; const area = each(raw.area, i); if (area) { if (Math.hypot(f.p.x - tip[0], f.p.z - tip[2]) < area + f.radius) got = mid(f).toArray(); } const cap = [[f.p.x, f.p.y + .3, f.p.z], [f.p.x, f.p.y + f.K.height - .25, f.p.z]]; for (let k = 0; k < 3 && !got; k++) { const [h, q] = hero.limb(THREE.MathUtils.clamp(lastT + (t - lastT) * (k + 1) / 3, s, e), i); let far = q; if (raw.beam && thrust) far = q.map((v, j) => v + (v - h[j]) * raw.beam / hero.spec.bladeLength); const g = segmentGap(h, far, ...cap); if (g.gap < f.radius + .42) got = g.point; } if (!got) continue; struck.add(key(f)); land(f, raw, i, W.length, new THREE.Vector3(...got), hilt, tip, thrust, heavy); } });
      if (!drawing) trail.end(0); if (skillFx.has(raw.id)) for (let k = Math.max(stepped + 1, Math.floor(t) - 4); k <= Math.floor(t); k++) skillFx.step(raw, k, () => { const j = Math.max(0, W.findIndex(w => k < w[1])), [h, q] = hero.limb(k, j); return { yaw: hero.face - Math.PI / 2, dash: raw.dash ?? 0, end, lastImpact: Math.floor((W.at(-1)[0] + end) / 2), hilt: new THREE.Vector3(...h), tip: new THREE.Vector3(...q), at: hero.root.position.clone(), target: ahead() }; }); stepped = Math.floor(t); lastT = t; return go;
    },
    draw(dt, held) { trail.update(dt); skillFx.update(dt, camera, dt); overlay.render(cinema.view()); return feel.step(dt, held || cinema.cutting); },
    screen(list, w = camera) { const v = new THREE.Vector3(); return list.map(o => { v.copy(o.at).project(w); return { ...o, x: v.x * .5 + .5, y: -v.y * .5 + .5, seen: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 }; }).filter(o => o.seen); },
    clear() { trail.clear(); skillFx.clear(); S.numbers = []; cinema.clear(); overlay.render(null); }, dispose() { trail.dispose(); overlay.destroy(); },
  };
  const mid = f => new THREE.Vector3(f.p.x, f.p.y + f.K.height * .58, f.p.z);
  function show(raw) { S.title = { name: raw.name, x: .5, y: .3, age: 0 }; }
  function land(f, raw, i, n, at, hilt, tip, thrust, heavy) {
    const last = i === n - 1, by = each(raw.by, i), how = by === 'fist' || by === 'kick' || by === 'body' ? 'blunt' : thrust ? 'thrust' : 'cut', crit = Math.random() < .1, base = each(raw.damage, i) * S.max / BASE_HP * (crit ? 1.5 : 1) * (.93 + Math.random() * .14), burst = raw.slot === 'burst'; const r = f.dummy ? dummies.strike(f, base) : foes.strike(f, { dmg: base, how, heavy, tag: { id: raw.id ?? 'attack', serial: hero.act.serial } }); if (!r) return; const along = [tip[0] - hilt[0], tip[1] - hilt[1], tip[2] - hilt[2]];
    if (r.out === 'evade') { sound.play('whiff'); on('evade', f); return; } if (r.out === 'guard') { sound.play('block'); trail.mark(at, along, false, 'pale'); number(at, r.dmg, false); hero.stop(4); on('guarded', f); return; }
    S.combo++; S.comboT = 2.6; S.energy = Math.min(100, S.energy + (burst ? 0 : ENERGY.hit)); trail.mark(at, along, heavy, look()); number(at, r.dmg, heavy || crit || r.weak); const mat = f.dummy ? 'wood' : f.K.body; sound.play(`hit-${mat}${heavy ? '-heavy' : ''}`); if (crit) sound.play('crit'); if (burst && last) sound.play('burst-finish'); hero.stop(cinema.stop(hitStop({ base: each(raw.stop, i) ?? 3, heavy, crit, last, skill: !!raw.slot }))); feel.landed({ heavy, crit, last, burst }); if (burst) cinema.hit(last); if (!f.dummy && heavy && r.out !== 'kill') foes.push(f, hero.face + Math.PI, .25); if (r.out === 'kill') sound.play('kill'); on('landed', f, { ...r, raw, how });
  }
  return api;
}
