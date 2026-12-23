// Music through the shared crossfader (S09), effects from floor 24's combat recordings and synth descriptions, zone beds and footsteps.
// ai_assisted: true, human_reviewed: false. Nobody has judged the mix by ear yet.
import { BgmCrossfader } from '../../../../shared/audio/bgm-player.js';
import { bankOf, play as strike } from '../../../floor-024/combat-sfx.js';
import { createSfx, voice } from '../../../floor-024/sfx.js';

const F1 = new URL('../../../floor-001/audio/', import.meta.url).href, F85 = new URL('../../../floor-085/audio/', import.meta.url).href, SFX = new URL('../../../floor-024/sfx/', import.meta.url);
export const TRACKS = { town: F85 + 'niedelat-town.ogg', plaza: F1 + 'bgm-teleport-plaza.ogg', plains: F1 + 'floor-001-emerald-plains.ogg', forest: F85 + 'forest.ogg', lake: F85 + 'lantern-lake-night.ogg', cave: F85 + 'stone-cave.ogg', combat: F1 + 'floor-001-field-combat.ogg', requiem: F1 + 'bgm-requiem.ogg' };
const VOLUME = { town: .42, plaza: .34, plains: .4, forest: .42, lake: .4, cave: .42, combat: .44, requiem: .34 };
const UI = ['level-up', 'xp-gain', 'drop', 'pickup-common', 'pickup-rare', 'quest-accept', 'quest-complete', 'quest-page', 'dialogue-start', 'dialogue-type', 'col-credit', ...['wood', 'stone', 'mud', 'water'].flatMap(m => [1, 2, 3].map(n => `footstep-${m}-${n}`)), 'amb-lake-wave', 'amb-reeds', 'amb-sunken-drips', 'amb-plaza-crowd', 'amb-distant-bell'];
const STRIKES = /^(hit-(flesh|armor|wood)|crit|whiff|hurt|parry|block|kill|swing-|thrust|skill-charge|burst-)/;
// Which music and which bed belong to a zone.
const MUSIC = { 'kamdet-plaza': 'town', 'mirror-lake': 'lake', 'woodland-way': 'forest', 'sunken-colonnade': 'forest', 'colonnade-stair': 'cave', 'colonnade-hall': 'cave', 'labyrinth-entrance': 'cave', 'labyrinth-passage': 'cave', 'labyrinth-hall': 'cave', 'labyrinth-refuge': 'cave', 'floor-encounter': 'cave' };
const BED = { 'kamdet-plaza': 'amb-plaza-crowd', 'mirror-lake': 'amb-lake-wave', meadow: 'amb-reeds', hillway: 'amb-reeds', 'retreat-camp': 'amb-reeds', 'colonnade-hall': 'amb-sunken-drips', 'colonnade-stair': 'amb-sunken-drips', 'labyrinth-hall': 'amb-sunken-drips', 'labyrinth-refuge': 'amb-sunken-drips' };

export function createSound({ music = .7, sfx = .8, muted = false } = {}) {
  const bgm = new BgmCrossfader({ tracks: TRACKS, baseVolumes: VOLUME }); let ctx = null, out = null, line = null, fx = null, level = sfx, mute = muted, zone = null, fight = 0, override = null, walk = 0, bed = { id: null, bus: null, next: 0 }; bgm.setMasterVolume(music); bgm.setMuted(muted);
  async function unlock() { bgm.unlock(); if (ctx) { ctx.resume?.(); return; } const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!AC) return; ctx = new AC(); out = ctx.createGain(); out.gain.value = mute ? 0 : level; out.connect(ctx.destination); // Floor 24's players write to context.destination, so they get a context whose destination is our volume knob.
    line = new Proxy(ctx, { get(t, k) { if (k === 'destination') return out; const v = Reflect.get(t, k, t); return typeof v === 'function' ? v.bind(t) : v; } }); bankOf(ctx, u => { const n = String(u).split('/').pop(); return STRIKES.test(n) ? fetch(u) : Promise.reject(Error('unused')); }); const specs = {}; await Promise.all(UI.map(async n => { try { const r = await fetch(new URL(n + '.json', SFX)); if (r.ok) specs[n] = await r.json(); } catch { /* that sound stays silent */ } })); fx = createSfx(() => line, specs); }
  const vol = () => { if (out) out.gain.setTargetAtTime(mute ? 0 : level, ctx.currentTime, .05); };
  function choose() { bgm.play(override ?? (fight > 0 ? 'combat' : MUSIC[zone] ?? 'plains'), fight > 0 ? { fadeInMs: 900, fadeOutMs: 900 } : { fadeInMs: 2200, fadeOutMs: 1800 }); }
  return {
    unlock, get ready() { return !!fx; }, get track() { return bgm.activeId; },
    play(id, o = {}) { if (ctx && !mute) strike(ctx, id, { ...o, out }); }, ui(id, o) { if (!mute) fx?.play(id, o); },
    set({ music: m, sfx: s, muted: q }) { if (m !== undefined) bgm.setMasterVolume(m); if (s !== undefined) level = s; if (q !== undefined) { mute = q; bgm.setMuted(q); } vol(); },
    zone(id) { if (zone === id) return; zone = id; if (ctx) choose(); }, begin() { choose(); }, song(id) { if (override !== id) { override = id; choose(); } },
    fighting(on, dt) { const was = fight > 0; fight = on ? 5 : Math.max(0, fight - dt); if (was !== fight > 0 && ctx) choose(); },
    // moved: metres walked this frame. Stride grows with speed.
    step(moved, speed, on, wade) { if (!fx || speed < .5) return; walk += moved; const len = speed > 4.5 ? 1.45 : .82; if (walk < len) return; walk = 0; const m = wade > .12 ? 'water' : on === 'solid' ? 'stone' : on === 'paved' ? 'stone' : 'mud'; this.ui(`footstep-${m}-${1 + Math.floor(Math.random() * 3)}`, { gain: speed > 4.5 ? .9 : .6, pitch: .94 + Math.random() * .12 }); },
    update(place, night) { if (!fx || mute) return; const want = night && place === 'kamdet-plaza' ? 'amb-distant-bell' : BED[place] ?? null, t = ctx.currentTime; if (want !== bed.id) { if (bed.bus) { const b = bed.bus; b.gain.setTargetAtTime(0, t, 1); setTimeout(() => b.disconnect(), 5000); } bed = { id: want, bus: null, next: t }; if (want) { bed.bus = ctx.createGain(); bed.bus.gain.value = 0; bed.bus.connect(out); bed.bus.gain.setTargetAtTime(fx.specs[want] ? (fx.specs[want].recommendedGain ?? .3) / (fx.specs[want].gain || 1) : 0, t, 1.2); } } const s = fx.specs[bed.id]; if (s && t > bed.next - .3) { voice(line, s, Math.max(t, bed.next), bed.bus, fx.noise()); bed.next = Math.max(t, bed.next) + s.duration - 1; } },
    hide(h) { if (!ctx) return; h ? ctx.suspend() : ctx.resume(); }, dispose() { bgm.destroy(); ctx?.close(); },
  };
}
