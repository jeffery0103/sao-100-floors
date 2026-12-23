// Floor 049 core: shared state, scene registry, main loop, HUD shell. See CONTRACT.md.
// Features never import this file: they receive the game object G in install(G).
import {loadSpec} from './world-data.js';
import {phaseAt, tempAt, stoneAt} from './world-engine.js';
import {walkEnd} from './render/terrain.js';
import * as I18N from './i18n.js';
import FEATURES from './features/manifest.js';
import {createApp3D} from './app3d.js';
import {loadDeps} from './deps3d.js';
import {mountTouch} from './touch3d.js';
import {mountMinimap} from './minimap.js';
import {mountMenu} from './menu.js';
import {launchLinkStartLogin} from '../../shared/link-start-login.js';

const listeners = {}, scenes = {}, flagDefaults = {};
let booted = false;
const $ = id => document.getElementById(id);

// ---- Save (CONTRACT.md "Save"): one core-owned key, written at key moments, never per frame. ----
export const SAVE_KEY = 'f049_save', SAVE_VERSION = 1;
const TRANSIENT_EXT = new Set(['boss', 'dialogue', 'hollow']);   // fight / open dialogue / place: always start fresh
const ENUMS = {quest: {stage: ['none', 'active', 'verified', 'done'], mode: [null, 'seal', 'publish', 'both']}};
const num = v => typeof v === 'number' && Number.isFinite(v);

/** The plain object that goes into localStorage. `scene` is the last non-boss scene. */
export function snapshot(s, scene){
  const ext = {};
  for (const [k, v] of Object.entries(s.ext)) if (!TRANSIENT_EXT.has(k)) ext[k] = {...v};
  return {v: SAVE_VERSION, scene, lamp: s.player.lamp, metres: s.player.metres, z: s.player.z, tMin: s.clock.tMin, flags: {...s.flags}, ext};
}

/** Apply a saved string onto a freshly reset `s`. Returns the scene id to enter, or null (nothing applied: bad or old save). */
export function restore(s, raw, {sceneIds, maxMetres}){
  let d;
  try { d = JSON.parse(raw); } catch (e) { return null; }
  if (!d || typeof d !== 'object' || d.v !== SAVE_VERSION || !num(d.metres) || !num(d.tMin)) return null;
  for (const [k, v] of Object.entries(d.flags || {})) if (k in s.flags && typeof v === typeof s.flags[k]) s.flags[k] = v;
  for (const [k, slice] of Object.entries(d.ext || {})){
    if (!s.ext[k] || TRANSIENT_EXT.has(k) || !slice || typeof slice !== 'object') continue;
    for (const f of Object.keys(s.ext[k])){
      const v = slice[f], en = ENUMS[k] && ENUMS[k][f];
      if (en ? en.includes(v) : typeof v === typeof s.ext[k][f]) s.ext[k][f] = v;
    }
  }
  if (['coloured', 'white', 'dark'].includes(d.lamp)) s.player.lamp = d.lamp;
  s.player.metres = Math.min(Math.max(d.metres, 0), maxMetres);
  if (num(d.z)) s.player.z = d.z;   // older saves have no z: it stays null, walk3d puts the player on the road
  s.clock.tMin = Math.max(d.tMin, 0);
  return d.scene !== 'boss' && sceneIds.includes(d.scene) ? d.scene : 'valley';
}

const store = {
  read(){ try { return localStorage.getItem(SAVE_KEY); } catch (e) { return null; } },
  write(o){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(o)); } catch (e) { /* storage blocked: progress lasts for this page only */ } },
  clear(){ try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* nothing to clear */ } }
};
let safeScene = 'valley', saveQueued = false;
function save(){
  saveQueued = false;
  if (booted && G.state && G.state.scene) store.write(snapshot(G.state, safeScene));
}
function saveSoon(){ if (!saveQueued){ saveQueued = true; queueMicrotask(() => setTimeout(save)); } }   // after the feature handlers of the same event ran

let app3d = null;           // set in boot(); never created at import time (selftest imports this file)

export const G = {
  spec: null,                 // parsed environment.yaml (or FALLBACK)
  source: {kind:'loading'},   // where spec came from
  state: null,                // shared mutable state, see CONTRACT.md for who may write what
  frame: {dtReal:0, dtSim:0, phase:null},
  size: {w:0, h:0},
  t: I18N.t, i18n: I18N,

  on(ev, fn){ (listeners[ev] ||= []).push(fn); },
  emit(ev, data){ (listeners[ev] || []).forEach(f => f(data)); },

  /** 3D side of a scene (see CONTRACT.md): same id as the logic scene registered with registerScene. */
  registerScene3D: def => app3d && app3d.registerScene3D(def),
  registerScene(sc){
    if (!sc.id || scenes[sc.id]) throw new Error('scene id missing or duplicated: ' + sc.id);
    scenes[sc.id] = sc;
  },
  sceneIds: () => Object.keys(scenes),
  setScene(id, params){
    if (!booted) throw new Error('setScene is not available during install(); call it from an event or a scene hook');
    const next = scenes[id];
    if (!next) throw new Error('unknown scene: ' + id);
    const prev = scenes[G.state.scene];
    if (prev && prev.leave) prev.leave(G);
    G.state.scene = id;
    if (id !== 'boss') safeScene = id;
    document.body.dataset.scene = id;
    document.querySelectorAll('[data-scene]').forEach(el => el.classList.toggle('hidden', el.dataset.scene !== id));
    if (next.enter) next.enter(G, params);
    if (app3d) app3d.setScene3D(id, params);
    G.emit('scene:change', {from: prev && prev.id, to: id});
  },

  getFlag: name => G.state.flags[name],
  setFlag(name, value = true){
    if (!(name in G.state.flags)) throw new Error('unregistered flag: ' + name);
    if (G.state.flags[name] === value) return;
    G.state.flags[name] = value;
    G.emit('flag:set', {name, value});
  },

  setLamp(lamp){ G.state.player.lamp = lamp; G.emit('lamp:change', lamp); },
  setClock(tMin){ G.state.clock.tMin = tMin; },
  /** The one message line. Pass a string key (+ params) so it follows the language switch; null clears. */
  setMsg(key, params){ G.state.msg = key ? {key, params} : null; },

  /** Extra HUD panel in the right column. scene: show only in that scene. Returns the div. */
  panel(id, scene){
    const el = document.createElement('div');
    el.className = 'panel'; el.id = 'panel-' + id;
    if (scene) el.dataset.scene = scene;
    if (scene && scene !== G.state.scene) el.classList.add('hidden');
    $('side').appendChild(el);
    return el;
  },
  /** Full-screen overlay (dialogue box, boss defeat overlay ...). Starts hidden. */
  mountOverlay(id, el){
    el.id = id; el.classList.add('overlay', 'hidden');
    $('overlay-root').appendChild(el);
    I18N.applyDom(el);
    return el;
  },
  showOverlay: id => $(id).classList.remove('hidden'),
  hideOverlay: id => $(id).classList.add('hidden'),

  reset(){
    const speed = 60;
    G.state = {
      scene: G.state ? G.state.scene : null,
      clock: {tMin:0, speed},
      player: {lamp:'coloured', metres:0, z:null, moving:false, glare:0, lost:0},
      flags: {...flagDefaults},
      msg: null,
      ext: {}
    };
    G.emit('reset');
    if (booted) store.clear();    // restart = new game; only the language (f049_lang) survives
  }
};

function hud(p){
  const s = G.state, t = I18N.t;
  const pk = 'core.phase.' + p.phase;
  $('phase').textContent = I18N.has(pk) ? t(pk) : p.name;
  $('clock').textContent = t('core.hud.clock', {n: p.intoMin.toFixed(0), total: p.min});
  $('temp').textContent = tempAt(G.spec, s.clock.tMin).toFixed(1) + '°C';
  $('vis').textContent = p.vis + ' m';
  $('lamp').innerHTML = `<span class="lamp-${{coloured:'amber', white:'white', dark:'dark'}[s.player.lamp]}">${t('core.lamp.' + s.player.lamp)}</span>`;
  const src = G.source.kind === 'live' ? t('core.src.live')
    : G.source.kind === 'fallback' ? t('core.src.fallback', {err: G.source.err}) : t('core.src.loading');
  $('src').textContent = t('core.hud.src', {src});
  // Position is core state, shown in every scene; the boss arena is not on the valley path, so it shows a dash there.
  $('pos').textContent = s.scene === 'boss' ? '—' : t('core.hud.posValue', {stone: stoneAt(G.spec, s.player.metres), m: s.player.metres.toFixed(0), steps: Math.round(s.player.metres / G.spec.stepM)});
  $('msg').textContent = s.msg ? t(s.msg.key, s.msg.params) : '';
}

/** One logic step (clock, scene update, HUD, 'tick'). Called by app3d's loop; drawing is app3d's job. */
G.tick = function(dtReal){
  const sc = scenes[G.state.scene], s = G.state;
  const dtSim = dtReal * s.clock.speed;
  if (!sc.pauseClock) s.clock.tMin += dtSim / 60;
  const phase = phaseAt(G.spec, s.clock.tMin);
  G.frame = {dtReal, dtSim, phase};
  if (sc.update) sc.update(G, G.frame);
  hud(phase);
  if (sc.hud) sc.hud(G, G.frame);
  G.emit('tick', G.frame);
};

let introOn = false;   // the LINK START login is on screen: its ID field must not drive the game (Space, digits, F ...)
addEventListener('keydown', e => {
  if (introOn) return;
  G.emit('key', e);
  const sc = scenes[G.state.scene];
  if (sc && sc.key) sc.key(G, e);
});

/** The shared LINK START login in front of the world. The game underneath is inert until it ends; it is started below, after the world is ready, so the 60x clock does not run while the player types an ID. */
function startLogin(){
  const shell = ['stage', 'ui', 'overlay-root', 'sao-seo-backlink'].map($);
  introOn = true; shell.forEach(el => { el.inert = true; });
  return launchLinkStartLogin({floorNumber: 49, floorTitle: I18N.t('core.login.title'), allowCustomId: true, muted: true})
    .finally(() => { introOn = false; shell.forEach(el => { el.inert = false; }); });
}

async function boot(){
  I18N.initLangToggle();
  I18N.applyDom();
  const q = new URLSearchParams(location.search);
  const login = q.get('linkstart') === '0' || q.has('debug') ? null : startLogin();   // same switch-off as floor 80: automation and debug skip it
  const {spec, source} = await loadSpec();
  G.spec = spec; G.source = source;
  G.size = {w: 0, h: 0};
  try {
    const THREE = await import('three');
    app3d = createApp3D(G, THREE, await loadDeps(THREE));
  } catch (e) {   // no WebGL, or the three.js CDN is unreachable: say so instead of a blank page
    console.error(e);
    $('nogl').classList.remove('hidden');
    return;
  }
  G.app3d = app3d;                // exposed for inspection (scene, camera, renderer)
  const ids = new Set();
  for (const f of FEATURES){
    if (ids.has(f.id)) throw new Error('duplicate feature id: ' + f.id);
    ids.add(f.id);
    for (const k of Object.keys(f.flags || {})){
      if (k in flagDefaults) throw new Error('duplicate flag: ' + k);
      flagDefaults[k] = f.flags[k];
    }
  }
  G.reset();                      // state exists (scene null) before any install(), so panel/setFlag/setMsg are safe there
  for (const f of FEATURES) f.install(G);
  I18N.onChange(l => G.emit('lang:change', l));
  G.reset();                      // wipes whatever install() set: install registers, it does not play
  const raw = store.read();
  const sc = raw && restore(G.state, raw, {sceneIds: Object.keys(scenes), maxMetres: walkEnd(G.spec)});
  if (raw && !sc) store.clear();  // unreadable or old-format save: start a new game quietly
  booted = true;
  G.setScene(sc || 'valley');
  for (const ev of ['flag:set', 'scene:change', 'lamp:change', 'quest:accept', 'quest:verify', 'quest:turnin']) G.on(ev, saveSoon);
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  mountTouch(G);
  mountMinimap(G, app3d.cam);
  mountMenu(G);
  if (login) await login;
  app3d.start();
}
if (!new URLSearchParams(location.search).get('selftest')) boot();   // selftest imports this file for snapshot/restore only
