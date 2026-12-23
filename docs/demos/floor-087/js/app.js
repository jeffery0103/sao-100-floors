// 第 87 層第一人稱展示：啟動、主迴圈與鏡頭。
// MIT. ai_assisted: true, human_reviewed: false
import * as THREE from 'three';
import { createDynres } from '../../../shared/dynres/dynres.js';
import { createFpsMeter } from '../../../shared/fps-meter/fps-meter.js';
import { createInteractTargets } from '../../../shared/interact/target.js';
import { launchLinkStartLogin } from '../../../shared/link-start-login.js';
import { createWorld, TIERS } from './world.js';
import { installToneMapping, Post } from './post.js';
import { BODY, World, Walker } from './physics.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createFolk, loadBoard, loadGate } from './folk.js';
import { BLOB } from './blob.js';
import { createUi, loadPrefs } from './ui.js';
import { PLACES, THINGS, VIEWS, ZONES, zoneAt } from './places.js';

const params = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = loadPrefs(params);
const life = new AbortController(), { signal } = life;
const canvas = document.getElementById('view');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const calm = () => still.matches || prefs.quiet;

let playing = false, framed = null, qa = false, busy = false, third = false, avatar = null, yaw = 0, pitch = 0;
let lines = null, falling = false, seen = false;

const ui = createUi({
  prefs, coarse, signal,
  onPlace: (p) => goTo(p),
  onView: (v) => frameView(v),
  onChange: (k, v) => {
    if (k === 'third') return setThird(v);
    if (k === 'lang') { talkLine(); if (framed) ui.zone(framed.name); return undefined; }
    if (k === 'quality') { const u = new URL(location.href); u.searchParams.delete('quality'); location.replace(u); return undefined; }
    if (k === 'fov') resize();
    if (k === 'quiet') document.body.classList.toggle('still', calm());
    if (k === 'sfx' || k === 'music') audio.setVolumes({ sfx: prefs.sfx / 100, music: prefs.music / 100 });
    if (k === 'mute') audio.setMuted(prefs.mute);
    return undefined;
  },
  onOpen: () => { input?.clear(); if (document.pointerLockElement) document.exitPointerLock(); ui.resume(false); },
  onClose: () => { canvas.focus({ preventScroll: true }); dynres.reset(performance.now()); if (framed) viewButton(); else if (playing) relock(); }
});
document.body.classList.toggle('still', calm());
const audio = createAudio();
audio.setVolumes({ sfx: prefs.sfx / 100, music: prefs.music / 100 });
audio.setMuted(prefs.mute);

function pickTier() {
  const q = params.get('quality') ?? prefs.quality;
  if (q in TIERS) return q;
  if (coarse) return 'low';
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), x = gl?.getExtension('WEBGL_debug_renderer_info');
  if (!gl) return 'low';
  const name = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (/swiftshader|llvmpipe|basic render/i.test(name)) return 'low';
  if (/hd graphics/i.test(name)) return 'low';                       // Intel HD／UHD 內顯
  return /intel|iris|radeon\(tm\) graphics|vega \d|adreno|mali|powervr/i.test(name) && !/arc/i.test(name) ? 'medium' : 'high';
}

let renderer;
const tier = pickTier(), cfg = TIERS[tier];
try {
  // 低畫質不經後製，直接用畫布的多重取樣去鋸齒（手機晶片成本低）
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !cfg.post, powerPreference: 'high-performance', stencil: false, alpha: false });
} catch { ui.error('fail'); throw new Error('WebGL2 unavailable'); }
renderer.toneMapping = installToneMapping();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(prefs.fov, 1, .15, 3200);
camera.rotation.order = 'YXZ';
scene.add(camera);
const post = cfg.post ? new Post(renderer, { msaa: cfg.msaa }) : null;
if (!post) BLOB.strength = .72;
const dynres = createDynres({ on: params.get('dynres') !== '0', apply: () => rescale() });
const meter = createFpsMeter({ getScale: () => dynres.on ? dynres.scale : null });

/** 只換解析度，不動視野角度：疾跑時自動降解析度才不會讓畫面突然縮放。 */
function rescale() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.25 : cfg.dpr) * dynres.scale);
  renderer.setSize(w, h, false);
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  post?.setSize(s.x, s.y);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  rescale();
  camera.aspect = w / h;
  const vfov = framed ? 2 * Math.atan(Math.tan(framed.hfov * Math.PI / 360) / Math.max(camera.aspect, .8)) * 180 / Math.PI : prefs.fov;
  camera.fov = framed ? vfov : clamp(camera.aspect < 1 ? vfov * 1.12 : vfov, 40, 100);
  if (framed?.shift) camera.setViewOffset(w, h, 0, -framed.shift * w, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize, { signal });
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); playing = false; renderer.setAnimationLoop(null); if (document.pointerLockElement) document.exitPointerLock(); audio?.dispose(); ui.error('lost'); }, { signal });

const touch = coarse ? { base: document.getElementById('stick'), nub: document.querySelector('#stick i') } : null;
document.getElementById('touch').hidden = !coarse;
const enabled = () => playing && !framed && !ui.modal;
const input = createInput({
  canvas, touch, enabled, signal,
  onLook(dx, dy, kind) {
    const k = (kind === 'touch' ? .0046 : .0021) * prefs.look / 100;
    yaw -= dx * k;
    pitch = clamp(pitch - dy * k * (prefs.invert ? -1 : 1), -1.5, 1.5);
  },
  onAction: act,
  onLockChange(on) { if (!coarse && playing && !framed && !ui.modal) ui.resume(!on); if (on) ui.resume(false); }
});
document.getElementById('resume').addEventListener('click', () => { if (framed) return leaveView(); ui.resume(false); canvas.focus({ preventScroll: true }); relock(); return undefined; }, { signal });
document.getElementById('use').addEventListener('click', () => act('interact'), { signal });
document.getElementById('talk').addEventListener('click', () => act('interact'), { signal });
const tap = (id, fn) => document.getElementById(id).addEventListener('pointerdown', (e) => { e.preventDefault(); if (enabled()) fn(e.currentTarget); }, { signal });
tap('t-jump', () => act('jump'));
tap('t-run', (b) => b.setAttribute('aria-pressed', String(input.toggleSprint())));

/** 重新鎖定滑鼠；瀏覽器拒絕時（剛按過 Esc 約一秒內）顯示「點擊畫面繼續」。 */
function relock() {
  if (coarse) return;
  input.lock();
  setTimeout(() => { if (playing && !framed && !ui.modal && !document.pointerLockElement) ui.resume(true); }, 400);
}
const viewButton = () => { if (!qa) ui.resume(true, playing ? 'leaveView' : 'enter'); };

const picks = createInteractTargets({ range: 3, margin: .6, blocked: () => !enabled() });
let world, body, walker, folk, board, last = 0, eye = BODY.eye, lift = 0, dip = 0, dipV = 0, bob = 0, stride = 0, wind = 6, gust = 0, zone = null, clock = 0;
const fwd = new THREE.Vector3(), wish = new THREE.Vector3(), lookAt = new THREE.Vector3();

function act(a) {
  if (a === 'places' || a === 'settings') { ui.open(a); return; }
  if (!enabled()) return;
  if (a === 'jump') walker.jump();
  if (a === 'view') setThird(!third);
  if (a === 'respawn') teleport(walker.safePoint(), yaw);
  if (a === 'interact') {
    if (lines) { nextLine(); return; }
    const id = picks.getInteractTarget();
    if (id) picks.dispatch({ id: 'world.interact', target: id });
  }
}
function speak(o, id) { lines = { o, i: 0, at: walker.pos.clone() }; talkLine(); if (id) folk?.talk(id); }
function talkLine() { if (lines) ui.talk(ui.L(lines.o.name), ui.L(lines.o.text)[lines.i]); }
function nextLine() { if (++lines.i < ui.L(lines.o.text).length) talkLine(); else { lines = null; ui.talk(''); } }

async function setThird(v) {
  if (busy || v === third) return;
  if (v && !avatar) {
    busy = true;
    if (!lines) ui.note('avatarLoading', 60000);
    let failed = false;
    try { const m = await import('./avatar.js'); avatar = await m.createAvatar(scene, body, tier === 'high'); }
    catch (e) { console.warn('third person unavailable', e); failed = true; }
    busy = false;
    if (!lines) { if (failed) ui.note('avatar'); else ui.talk(''); }
    if (!avatar) return;
  }
  third = v;
  if (avatar) { avatar.show(v); avatar.reset(yaw); world.shadow(); }
  camera.rotation.order = 'YXZ';
  ui.third(v);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function teleport(at, y, p = 0) {
  if (falling) return;
  falling = true;
  ui.fade(true);
  await wait(calm() ? 60 : 300);
  const [ax, ay, az] = Array.isArray(at) ? at : [at.x, at.y, at.z];
  walker.place(ax, ay, az);
  yaw = y; pitch = p; lift = dip = dipV = 0;
  lines = null; ui.talk('');
  avatar?.reset(yaw);
  forward();
  world.refresh(walker.pos, fwd);
  dynres.reset(performance.now());
  ui.fade(false);
  falling = false;
}
function goTo(p) { if (framed) leaveView(); teleport(p.at, p.yaw, p.pitch); }
function frameView(v) {
  framed = v;
  lines = null; ui.talk('');
  walker?.vel.set(0, 0, 0);
  document.body.classList.add('framed');
  if (document.pointerLockElement) document.exitPointerLock();
  camera.position.set(...v.pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(...v.target);
  resize();
  camera.getWorldDirection(fwd);
  world.refresh(camera.position, fwd);
  zone = null;
  ui.zone(v.name);
  viewButton();
}
function leaveView() {
  framed = null;
  document.body.classList.remove('framed');
  ui.resume(false);
  resize();
  forward();
  world.refresh(walker.pos, fwd);
  canvas.focus({ preventScroll: true });
  if (!playing) { audio.start().catch((e) => console.warn('audio', e)); play(); }      // 由 ?view= 連結直接進來的訪客，從這裡開始走
  relock();
}
addEventListener('keydown', (e) => {
  if (!framed || qa || ui.modal || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (['Escape', 'KeyE', 'Space', 'KeyW'].includes(e.code)) { e.preventDefault(); leaveView(); }
  if (e.code === 'KeyM') ui.open('places');
  if (e.code === 'KeyP') ui.open('settings');
}, { signal });
const forward = () => fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));

function simulate(dt) {
  const inp = input.read(dt), s = Math.sin(yaw), c = Math.cos(yaw);
  wish.set(-s * inp.y + c * inp.x, 0, -c * inp.y - s * inp.x);
  walker.friction = zone?.friction ?? .55;
  const fell = walker.update(dt, wish, inp.mode);
  if (fell && !falling) teleport(walker.safePoint(), yaw);
  const speed = Math.hypot(walker.vel.x, walker.vel.z);
  // 腳步：步幅隨速度拉長
  if (walker.grounded && speed > .6) {
    stride += walker.moved;
    const len = speed < 2.6 ? .78 : speed < 5.4 ? 1.30 : 1.65;
    bob += walker.moved / len * Math.PI;
    if (stride > len) { stride = 0; audio.step(zone?.surface ?? 'stone', inp.mode, (zone?.shelter ?? 0) > .5); }
  }
  // 鏡頭：台階抬升平滑、落地下沉、行走晃動
  lift = clamp(lift - walker.stepRise, -.6, .6) * Math.exp(-dt * 13);
  dipV += (-dip * 190 - dipV * 22) * dt;
  dip += dipV * dt;
  const sway = prefs.bob && !calm() && walker.grounded ? clamp(speed / 6.5, 0, 1) * .030 : 0;
  forward();
  if (third && avatar) avatar.update(dt, walker, yaw, pitch, camera);
  else {
    camera.position.set(walker.pos.x + c * Math.cos(bob * .5) * sway * .5, walker.pos.y + eye + lift + dip + Math.abs(Math.sin(bob * .5)) * sway - sway * .5, walker.pos.z - s * Math.cos(bob * .5) * sway * .5);
    camera.rotation.set(pitch, yaw, 0);
  }
  const want = clamp((camera.aspect < 1 ? prefs.fov * 1.12 : prefs.fov) + (speed > 5.2 && !calm() ? 5 : 0), 40, 100);
  if (Math.abs(camera.fov - want) > .02) { camera.fov += (want - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }

  const z = ZONES[zoneAt(walker.pos.x, walker.pos.y, walker.pos.z)];
  if (z !== zone) { zone = z; ui.zone(z); audio.music(z.music); }
  if (lines && lines.at.distanceToSquared(walker.pos) > 30) { lines = null; ui.talk(''); }
  picks.update([
    ...THINGS.filter((o) => !o.needs || board).map((o) => ({ id: o.id, distance: lookAt.set(...o.at).sub(walker.pos).setY(0).length(), range: o.range, prompt: o.id, use: () => speak(o) })),
    ...(folk?.list ?? []).filter((n) => n.text).map((n) => ({ id: n.id, distance: n.o.position.distanceTo(walker.pos), range: 2.6, prompt: n.id, use: () => speak(n, n.id) }))
  ].filter((o) => o.distance <= o.range));
  const cur = lines ? null : picks.current, o = cur && (THINGS.find((x) => x.id === cur.id) ?? folk.list.find((x) => x.id === cur.id));
  ui.prompt(o ? { verb: cur.id, name: '', verbs: o.act ?? { zh: '交談', en: 'Talk to' }, names: o.name } : null);
}

function frame(now) {
  meter?.tick(now);
  const raw = last ? now - last : 16;
  last = now;
  if (document.hidden) return;
  const dt = Math.min(raw / 1000, .05);
  if (playing) dynres.sample(now, raw);
  clock += dt;
  gust += (Math.sin(clock * .37) * .5 + Math.sin(clock * .91 + 1.7) * .3 + Math.sin(clock * 2.3) * .2 - gust) * Math.min(1, dt * 2);
  wind = 6.5 + 2.5 * gust;                                          // environment.yaml：4–9 m/s
  if (playing && !framed && !ui.modal && !falling) simulate(dt);
  const at = framed || qa || !walker ? camera.position : walker.pos;
  if (framed || qa) camera.getWorldDirection(fwd);
  folk?.update(dt, at);
  board?.update(at);
  world.update(calm() ? dt * .35 : dt, at, fwd, wind / 6.5, third && playing && !framed && tier === 'high');
  audio.wind(wind, zone?.shelter ?? 0, zone?.edge ?? .5);
  draw();
}
function draw() {
  renderer.info.reset();
  if (post) post.render(scene, camera); else renderer.render(scene, camera);
}
function start() { last = 0; renderer.setAnimationLoop(frame); }

async function enter() {
  audio.start().catch((e) => console.warn('audio', e));
  let login = !calm() && !params.has('nologin');
  try { if (sessionStorage.getItem('floor-087:login')) login = false; sessionStorage.setItem('floor-087:login', '1'); } catch { /* 無法記錄時照常播放 */ }
  if (login) {
    await launchLinkStartLogin({ floorNumber: 87, floorTitle: ui.L({ zh: '銀蝕大地與摺鋼聖殿', en: 'Silver Erosion & The Folded Sanctum' }), floorSubtitle: ui.L({ zh: '第 87 層・場景展示（機制原型）', en: 'Floor 87 · Scene showcase (Prototype)' }), muted: prefs.mute });
  }
  ui.hideStart();
  start();
  play();
  setTimeout(() => { canvas.focus({ preventScroll: true }); if (!document.pointerLockElement) relock(); }, login ? 460 : 0);
}
function play() {
  if (playing) return;
  playing = true;
  dynres.reset(performance.now());
  setTimeout(() => ui.keysOff(), 16000);
  if (!seen) { seen = true; loadLate(); }
}
async function loadLate() {
  // 進場後才下載的共用模型：轉移門、鎮民與佈告欄；失敗不影響場景本身
  try { await loadGate(scene, world.info.gate); world.refresh(walker.pos, fwd); } catch (e) { console.warn('teleport gate', e); }
  const fine = !coarse && tier !== 'low';                           // 佈告欄與鐵匠面數高，手機與低畫質不下載
  folk = createFolk(scene, body, coarse, fine);
  try { await folk.load(); } catch (e) { console.warn('townsfolk', e); }
  if (!fine) return;
  const b = THINGS.find((o) => o.id === 'board');
  try { board = await loadBoard(scene, body, b.at, b.ry); world.refresh(walker.pos, fwd); } catch (e) { console.warn('quest board', e); }
}

try {
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2');
  const rules = fetch('../../shared/stats/stats-rules.json').then((r) => { if (!r.ok) throw new Error(`stats-rules ${r.status}`); return r.json(); });
  ui.progress(0);
  world = await createWorld({ renderer, scene, camera, tier, mobile: coarse, onProgress: (p) => ui.progress(p * .92) });
  body = new World(world.colliderGeometry);
  walker = new Walker(body, await rules);
  walker.onJump = () => audio.jump(zone?.surface ?? 'stone');
  walker.onLand = (v) => { if (v > 1.8) { audio.land(zone?.surface ?? 'stone', v); if (!calm()) dipV -= Math.min(2.6, v * .22); } };
  const at = PLACES.find((p) => p.id === params.get('at')) ?? PLACES[0];
  walker.place(...at.at);
  yaw = at.yaw; pitch = at.pitch;
  resize();
  forward();
  camera.position.copy(walker.pos).y += eye;
  camera.rotation.set(pitch, yaw, 0);
  world.refresh(walker.pos, fwd);
  await renderer.compileAsync(scene, camera);
  draw();
  ui.progress(1);                                                  // 開始畫面期間只畫這一格：畫布隱藏時瀏覽器不會等顯示卡，持續繪圖會塞爆內顯
  ui.ready(enter);
  // 供 scripts/demo_acceptance.py 固定視角截圖；進入此模式後鏡頭不再跟隨玩家
  window.__demo = {
    renderer, scene, camera, tier, walker, world,
    setView(v) {
      qa = true; playing = false;
      start();
      document.getElementById('start').hidden = true;
      document.body.classList.remove('loading');
      document.body.classList.add('framed');
      camera.position.set(...v.camera.position);
      if (v.camera.fov) camera.fov = v.camera.fov;
      camera.lookAt(...v.camera.target);
      camera.updateProjectionMatrix();
      camera.getWorldDirection(fwd);
      world.refresh(camera.position, fwd);
    },
  };
  const view = VIEWS.find((v) => v.id === params.get('view'));
  if (view) { ui.hideStart(); start(); frameView(view); }
} catch (e) {
  console.error(e);
  ui.error('fail');
}

addEventListener('pagehide', (e) => {
  if (e.persisted) return;
  renderer.setAnimationLoop(null);
  life.abort();
  meter?.dispose();
  folk?.dispose();
  avatar?.dispose();
  audio.dispose();
  post?.dispose();
  world?.dispose();
  renderer.dispose();
}, { signal });
document.addEventListener('visibilitychange', () => { audio.suspend(document.hidden); last = 0; dynres.reset(performance.now()); }, { signal });
