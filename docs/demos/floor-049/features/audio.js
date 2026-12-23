// Owner: audio. Plays floor 49's synth scores (floors/floor-049/music, sfx) and floor 1's shared footstep and slash samples.
// Silent until the player switches sound on: no AudioContext exists and nothing is fetched before that click.
import {createSynthPlayer, loadScore} from '../synthplayer.js';
import {phaseAt} from '../world-engine.js';
import {RAW} from '../world-data.js';
import {SWING} from '../scenes/sword.js';
import {BREATH, SPIDER_DESCENT} from '../cues.js';

export const SILENCE_S = 0.5;   // audio.md: after a lamp-snuffing weasel knocks the lantern over, music and ambience both cut dead
const FADE_S = 3, BOSS_FADE_S = 0.25, DARK_FADE_S = 0.4, STEP_GAP_S = 0.17;   // demo staging; audio.md gives no fade times
const BED_LEVEL = {'moths-on-lamp-glass': 3};   // that score renders at about a tenth of the other beds' loudness (RMS 0.015 vs 0.16), its author asked for a boost

const LIVE = RAW.replace('environment.yaml', ''), LOCAL = new URL('../../../../floors/floor-049/', import.meta.url).href;
const SCORES = {   // id -> path under floors/floor-049/
  duskway: 'music/02-duskway.json',
  'dawncaller-p1': 'music/04-dawncaller-p1.json', 'dawncaller-p2': 'music/04-dawncaller-p2.json',
  'dawncaller-p3': 'music/04-dawncaller-p3.json', 'dawncaller-p4': 'music/04-dawncaller-p4.json',
  ...Object.fromEntries(['column-metal-groan', 'moths-on-lamp-glass', 'closing-wind-hooks', 'crystal-grinder-whine', 'trade-open-bell', 'trade-close-bell'].map(id => [id, 'sfx/' + id + '.json']))
};
const CLOSING_WIND_MIN = 30;   // environment.yaml / audio.md: the closing wind blows in the first half hour after the close bell
// floor-001's CC BY-SA 4.0 library, referenced in place (never copied); credited in floors/floor-049/audio.md
const F1 = new URL('../../floor-001/audio/sfx/global/', import.meta.url).href;
const STEP_FILES = ['footstep-stone-01.ogg', 'footstep-stone-02.ogg', 'footstep-stone-03.ogg'], SLASH_FILE = 'combat-slash-steel.ogg';

const $ = id => document.getElementById(id);

async function loadFloorScore(path){
  const errs = [];
  for (const base of [LIVE, LOCAL]){
    try { return await loadScore(base + path); } catch (e) { errs.push(e.message); }
  }
  throw new Error(errs.join(' | '));
}

/** The weasel moment: everything cuts for SILENCE_S, then the spider's descent (if its effect loaded) follows. */
export function knock(player, descent){
  player.cut(SILENCE_S);
  if (descent) player.playEffect(descent, SILENCE_S);
}

/** Pure. Ambience beds for a scene: the lantern out leaves only breath; the weather follows the phase. `intoMin`: minutes into the phase. */
export function bedsFor(scene, phase, intoMin, lamp){
  if (scene === 'boss') return [];
  if (lamp === 'dark') return ['breath'];
  if (scene === 'white-lamp-hollow') return ['column-metal-groan', 'crystal-grinder-whine'];
  const beds = ['column-metal-groan'];
  if (phase === 'full_night' && lamp === 'coloured') beds.push('moths-on-lamp-glass');   // moths come to a lit coloured lamp only
  if (phase === 'long_dusk_second' && intoMin < CLOSING_WIND_MIN) beds.push('closing-wind-hooks');
  return beds;
}

/** Pure. The stems of `score` that should sound now, from its `states` table (null = all): dusk / noon / night by phase, lamp_off when the lantern is out. */
export function stemsFor(score, phase, lamp){
  const st = score && score.states, key = lamp === 'dark' ? 'lamp_off' : phase === 'direct_noon' ? 'noon' : phase === 'full_night' ? 'night' : 'dusk';
  return st && st[key] ? st[key].stems : null;
}

/** Pure. Which music piece the scene wants, or null. `boss` is G.state.ext.boss. */
export function pieceFor(scene, boss){
  if (scene === 'valley') return 'duskway';
  if (scene === 'boss' && boss && boss.mode === 'fight' && boss.f) return 'dawncaller-p' + (boss.f.ph + 1);
  return null;
}

export default {
  id: 'audio',
  install(G){
    if (typeof AudioContext === 'undefined'){ $('audio-ctl').hidden = true; return; }
    const btn = $('snd'), vol = $('vol');
    let player = null, assets = null, on = false, level = vol.value / 100, cur = {}, beds = {}, last = null, acc = 0, cool = 0, stepI = 0;
    const warn = e => console.warn('[audio]', e);

    function paint(){
      btn.dataset.i18n = on ? 'audio.snd.on' : 'audio.snd.off';
      btn.setAttribute('aria-pressed', String(on));
      vol.setAttribute('aria-label', G.t('audio.vol'));
      G.i18n.applyDom(btn.parentNode);
    }

    async function loadAssets(p){
      const names = [], jobs = [];
      for (const [k, path] of Object.entries(SCORES)){ names.push(k); jobs.push(loadFloorScore(path)); }
      STEP_FILES.forEach(f => { names.push(f); jobs.push(p.loadSample(F1 + f)); });
      names.push(SLASH_FILE); jobs.push(p.loadSample(F1 + SLASH_FILE));
      const done = await Promise.allSettled(jobs), got = {};
      let failed = 0;
      done.forEach((r, i) => { if (r.status === 'fulfilled') got[names[i]] = r.value; else { failed++; warn(r.reason); } });
      if (failed) G.setMsg('audio.msg.failed', {n: failed});
      got.breath = BREATH; got['spider-descent'] = SPIDER_DESCENT;
      return {score: got, step: STEP_FILES.map(f => got[f]).filter(Boolean), slash: got[SLASH_FILE]};
    }

    /** Make what is playing match the scene, phase and lantern. Cheap when nothing changed: it runs every tick. */
    function sync(){
      const s = G.state, boss = s.scene === 'boss', dark = s.player.lamp === 'dark' && !boss, ph = phaseAt(G.spec, s.clock.tMin);
      const piece = pieceFor(s.scene, s.ext.boss), score = piece && assets.score[piece], stems = stemsFor(score, ph.phase, s.player.lamp);
      if (piece !== cur.piece){
        cur.piece = piece; cur.stems = String(stems);
        if (score) player.playMusic(score, boss ? BOSS_FADE_S : FADE_S, stems); else player.stopMusic(FADE_S);
      } else if (String(stems) !== cur.stems){ cur.stems = String(stems); player.setStems(stems, dark || cur.dark ? DARK_FADE_S : FADE_S); }
      cur.dark = dark;
      const want = bedsFor(s.scene, ph.phase, ph.intoMin, s.player.lamp);
      for (const id of Object.keys(beds)) if (!want.includes(id)){ beds[id].stop(DARK_FADE_S); delete beds[id]; }
      for (const id of want) if (!beds[id] && assets.score[id]) beds[id] = player.playBed(assets.score[id], DARK_FADE_S, BED_LEVEL[id]);
      if (cur.phase && cur.phase !== ph.phase && !dark && !boss){   // the two bells mark the edges of high noon
        const bell = ph.phase === 'direct_noon' ? 'trade-open-bell' : cur.phase === 'direct_noon' && ph.phase === 'long_dusk_second' ? 'trade-close-bell' : null;
        if (bell && assets.score[bell]) player.playEffect(assets.score[bell]);
      }
      cur.phase = ph.phase;
    }

    function enable(){
      on = true; paint();
      if (!player){
        player = createSynthPlayer({onError: warn});
        loadAssets(player).then(a => { assets = a; if (on) sync(); }, warn);
      } else player.unlock();
      player.setVolume(level ** 2);
      if (assets) sync();
    }
    function disable(){
      on = false; paint(); cur = {};
      if (!player) return;
      player.stopMusic(0.2);
      for (const id of Object.keys(beds)){ beds[id].stop(0.2); delete beds[id]; }
      player.setVolume(0);
    }
    btn.onclick = () => (on ? disable() : enable());   // the click is the user gesture the AudioContext needs
    vol.oninput = () => { level = vol.value / 100; if (on) player.setVolume(level ** 2); };   // squared: slider travel feels even
    G.on('lang:change', paint);
    paint();

    G.on('tick', ({dtReal}) => {
      if (!on || !assets) return;
      sync();
      const s = G.state, p = s.scene === 'boss' ? s.ext.boss.f && s.ext.boss.f.p : {x: s.player.metres, y: s.player.z ?? 0};
      cool -= dtReal;
      if (!p){ last = null; return; }
      if (last) acc += Math.hypot(p.x - last.x, p.y - last.y);
      last = {x: p.x, y: p.y};
      if (acc >= G.spec.stepM && cool <= 0 && assets.step.length){
        acc = 0; cool = STEP_GAP_S;
        player.playSample(assets.step[stepI++ % assets.step.length], {gain: 0.5});
      }
    });
    G.on('sword:swing', () => { if (on && assets && assets.slash) player.playSample(assets.slash, {gain: 0.7, delayS: SWING.windup}); });
    G.on('lantern:knocked', () => { if (on && assets) knock(player, assets.score['spider-descent']); });
    document.addEventListener('visibilitychange', () => {   // a hidden tab's timers are throttled: stop the clock rather than let the loop run dry
      if (!player || !on) return;
      (document.hidden ? player.ctx.suspend() : player.ctx.resume()).catch(warn);
    });
  }
};
