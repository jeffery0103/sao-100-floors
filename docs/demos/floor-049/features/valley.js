// Owner: core. The valley walk: scene "valley" (stone 1 -> 8, 180-minute light cycle, lantern, truss spiders).
import {glareStep, spiderGrabs, shadowBand, stoneAt, totalMetres} from '../world-engine.js';
import {inHollow} from './hollow.js';
import {SPIDER_EVERY_S} from '../world-data.js';
import {walkEnd} from '../render/terrain.js';
import {makeValleyScene3D} from '../scenes/valley3d.js';
import {spawnSpider, stepSpider} from '../scenes/sword.js';

const $ = id => document.getElementById(id);
let inShadow = false;

export const SAFE_M = 30;       // the east-end start: no spiders, no glare, nothing to hurry for (a stage choice: the setting gives no start-area size)
export const HINT_S = 7;        // seconds a hint stays up
/** Pure. Which one-time hint is due, or null. Order = priority. `flags` are the hint flags already spent. */
export function pickHint({metres, lamp, phaseId, total, warn, inBand, flags}){
  const safe = metres < SAFE_M, due = [
    ['core.hint.tower', metres >= warn],
    ['core.hint.end', metres >= total],
    ['core.hint.noon', phaseId === 'direct_noon' && !safe],
    ['core.hint.dark', lamp === 'dark' && !safe],
    ['core.hint.hollow', inBand],
    ['core.hint.leave', !safe],
    ['core.hint.safe', safe]];
  const hit = due.find(([k, on]) => on && !flags[HINT_FLAG[k]]);
  return hit ? hit[0] : null;
}
export const HINT_FLAG = {'core.hint.safe': 'flag_f049_hint_safe', 'core.hint.leave': 'flag_f049_hint_leave', 'core.hint.dark': 'flag_f049_hint_dark',
  'core.hint.noon': 'flag_f049_hint_noon', 'core.hint.hollow': 'flag_f049_hint_hollow', 'core.hint.end': 'flag_f049_hint_end', 'core.hint.tower': 'flag_f049_hint_tower'};
/** Where the tower warning shows, and the distance back to walk before the tower can trigger again: halfway from the last stone to the tower. */
export const towerWarnM = spec => (totalMetres(spec) + walkEnd(spec)) / 2;

export const valley = {
  id: 'valley',

  update(G, {dtSim, phase: p}){
    const {spec, state: s} = G, pl = s.player, ext = s.ext.valley, total = totalMetres(spec), warn = towerWarnM(spec), end = walkEnd(spec);
    const [bandFrom, bandTo] = shadowBand(spec);
    const safe = pl.metres < SAFE_M, dtReal = dtSim / (s.clock.speed || 1);
    inShadow = (pl.metres >= bandFrom && pl.metres <= bandTo) || safe;   // the start area clears glare like a pillar's shadow
    pl.glare = glareStep(spec, pl.glare, dtSim, p.phase === 'direct_noon', inShadow, null);
    // walking itself (WASD, collision, speed) is walk3d.js; this scene only reacts to where the player is

    // the 4 s judgement now sends a real spider crawling in from the edge of what you can sense; it grabs only if it reaches you
    ext.spiderClock += dtSim;
    const hunted = !safe && spiderGrabs(p.phase, pl.metres, pl.lamp, pl.moving, spec);
    if (ext.spiderClock >= SPIDER_EVERY_S){
      ext.spiderClock = 0;
      if (hunted && !ext.spider) ext.spider = spawnSpider(pl.metres, pl.z ?? 0, ext.heading, spec.night.detectM + 2, ext.spawns++);
    }
    const sp = ext.spider;
    if (sp){
      if (sp.dead > 0 && !sp.counted){ sp.counted = true; ext.kills++; G.setMsg('core.msg.spiderSlain', {n: ext.kills}); }
      const r = stepSpider(sp, pl.metres, pl.z ?? 0, hunted, Math.min(dtReal, 0.1));
      if (r === 'gone') ext.spider = null;
      else if (r === 'grab'){
        const back = Math.max(0, (stoneAt(spec, pl.metres) - 1) * spec.stoneGapM);
        pl.metres = back; pl.moving = false; pl.lost++; ext.spider = null;
        G.setMsg('core.msg.spider', {stone: stoneAt(spec, back)});
      }
    }

    // one-time hints, one at a time, each only when its moment comes
    if (ext.hint){
      ext.hint.left -= dtReal;
      if (ext.hint.left <= 0 || (ext.hint.key === 'core.hint.safe' && !safe)) ext.hint = null;
    }
    if (!ext.hint){
      const key = pickHint({metres: pl.metres, lamp: pl.lamp, phaseId: p.phase, total, warn, inBand: inHollow(spec, pl.metres), flags: s.flags});
      if (key){ G.setFlag(HINT_FLAG[key]); ext.hint = {key, left: HINT_S}; }
    }

    if (pl.metres >= total){
      pl.moving = false;
      G.setMsg(pl.lamp === 'coloured' ? (pl.lost ? 'core.msg.arriveColouredLost' : 'core.msg.arriveColouredClean')
        : pl.lamp === 'white' ? 'core.msg.arriveWhite' : 'core.msg.arriveDark', {n: pl.lost});
      if (!G.getFlag('flag_f049_valley_crossed')){
        G.setFlag('flag_f049_valley_crossed', true);
        G.emit('valley:arrived', {lamp: pl.lamp, lost: pl.lost});
      }
    }
    if (p.phase === 'direct_noon' && pl.glare >= spec.glare.max && pl.metres < total && !(s.msg && s.msg.key === 'core.msg.glare'))
      G.setMsg('core.msg.glare', {max: spec.glare.max});

    // reaching the tower starts the boss fight (features/boss.js listens); it re-arms only after you walk back past the warning point
    if (pl.metres < warn) ext.towerHeld = false;
    else if (!ext.towerHeld && pl.metres >= end){ ext.towerHeld = true; pl.moving = false; G.emit('valley:tower'); }
  },

  hud(G){
    const {spec, state: s} = G, pl = s.player, t = G.t, total = totalMetres(spec);
    $('glabel').textContent = t('core.hud.glare', {max: spec.glare.max});
    $('gnum').textContent = t('core.hud.glareValue', {n: pl.glare.toFixed(1)});
    $('gfill').style.width = (pl.glare / spec.glare.max * 100) + '%';
    const counted = Math.min(pl.metres, total);   // the counted road ends at stone 8; the tower stretch past it is not part of the count
    $('pnum').textContent = counted.toFixed(0) + ' / ' + total + ' m';
    $('pfill').style.width = (counted / total * 100) + '%';
    $('state').textContent = t(pl.moving ? 'core.hud.moving' : 'core.hud.idle');
    document.querySelectorAll('[data-lamp]').forEach(b => { const on = b.dataset.lamp === pl.lamp; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    document.querySelectorAll('[data-sp]').forEach(b => b.classList.toggle('active', +b.dataset.sp === s.clock.speed));
  },

  key(G, e){
    const pl = G.state.player;
    if (e.key === ' '){ e.preventDefault(); pl.moving = !pl.moving; }
    if (e.key === '1') G.setLamp('coloured');
    if (e.key === '2') G.setLamp('white');
    if (e.key === '3') G.setLamp('dark');
  }
};

export default {
  id: 'valley',
  flags: {flag_f049_valley_crossed: false, ...Object.fromEntries(Object.values(HINT_FLAG).map(f => [f, false]))},
  install(G){
    G.registerScene(valley);
    G.registerScene3D(makeValleyScene3D());
    G.on('reset', () => { G.state.ext.valley = {spiderClock: 0, spider: null, spawns: 0, kills: 0, heading: 0, hint: null, towerHeld: true}; });   // towerHeld starts true: a save made at the tower must not fight on load; walking short of the warning point clears it
    document.querySelectorAll('[data-lamp]').forEach(b => b.onclick = () => G.setLamp(b.dataset.lamp));
    document.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { G.state.clock.speed = +b.dataset.sp; });
    document.querySelectorAll('[data-start]').forEach(b => b.onclick = () => {
      G.setClock(+b.dataset.start); G.state.player.glare = 0; G.setMsg(null);
    });
    $('move').onclick = () => { G.state.player.moving = !G.state.player.moving; };
    $('reset').onclick = () => { G.reset(); G.setScene('valley'); };
  }
};
