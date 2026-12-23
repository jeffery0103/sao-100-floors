// 第 93 層 Demo 的主程式：建立畫面、共用天空、音訊、設定與 HUD，載入區域，跑主迴圈。
// 區域（zones/）只透過 ctx 使用這些共用的東西，不自己建立或釋放它們。
import * as THREE from 'three';
import { AincradSky, SKY_QUALITY, loadSkyData, loadPreset } from '../../shared/sky/sky-render.js';
import { AincradClock, validatePreset } from '../../shared/sky/sky-core.js';
import { enabled } from '../../shared/dynres/dynres.js';
import { createI18n, pickLang } from './ui/i18n.mjs';
import { createHud } from './ui/hud.mjs';
import { createInput } from './ui/input.mjs';
import { createSettings, loadPrefs, savePrefs } from './ui/settings.mjs';
import { createSound } from './audio/sound.mjs';
import { createFlash } from './fx/flash.mjs';
import { createPace } from './fx/pace.mjs';
import { skyVariant } from './sky/variants.mjs';
import { pickZone, load } from './zones/index.mjs';
import { CFG, summary } from './rules/combat.mjs';

const $ = s => document.querySelector(s);

export async function main() {
  const params = new URLSearchParams(location.search), dev = params.has('dev') && params.get('dev') !== '0';
  const prefs = loadPrefs();
  const i18n = createI18n(pickLang(location.search, prefs.lang)), t = i18n.t;
  const relabel = () => { i18n.apply(); document.title = t('page.title'); };
  relabel();

  /* ---------- 畫面 ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  // 動態解析度（S25）：戰鬥中連續幾格的平均太慢才降，順了再調回（fx/pace.mjs）；?dynres=0 關閉
  const sharp = () => Math.min(devicePixelRatio, 1.55);
  const dynres = createPace({ on: enabled(params.get('dynres')), apply: k => { renderer.setPixelRatio(sharp() * k); ctx.res = Math.min(ctx.res, k); } });
  renderer.setPixelRatio(sharp());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.tabIndex = -1;                                               // 關閉設定選單後把焦點還給畫布
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2('#101c2b', .016);
  const camera = new THREE.PerspectiveCamera(50, 1, .1, 4000);
  const resize = () => { renderer.setPixelRatio(sharp() * dynres.scale); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 66 : 50; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  /* ---------- 全塔共用天空（S04）：本層設定與血條變體 ---------- */
  // 天空（極光最貴）用一半的寬高畫再放大，星星與場景照原解析度；要在建立天空之前設定
  for (const q of Object.values(SKY_QUALITY)) q.skyScale = Math.min(q.skyScale ?? 1, .5);
  const SKY = {}, skyFog = { color: new THREE.Color('#101c2b'), density: 0 };
  let sky = null, clock = null, skyError = false;
  try {
    loadSkyData();                                                                 // 星表等資料：不等它，天空會自己淡入完整版
    const base = await loadPreset(new URL('./sky/floor-093.json', import.meta.url).href);
    for (const k of ['base', 'night', 'dawn']) { SKY[k] = skyVariant(base, k); const bad = validatePreset(SKY[k]); if (bad.length) throw new Error(`天空設定 ${k} 校驗失敗：${bad.join('；')}`); }
    sky = new AincradSky({ renderer, scene, camera, preset: SKY.base, reduceFlicker: prefs.reduceFlicker, sleigh: false });   // sleigh：不要聖誕雪橇，和極夜的氣氛不合
    clock = new AincradClock();
  } catch (e) { skyError = true; console.error('[floor-093] 天空無法載入', e); scene.background = new THREE.Color('#0b131f'); }
  const flash = createFlash(sky, prefs);

  /* ---------- 音訊（S09）：載入時合成，第一次按「開始」才出聲 ---------- */
  let soundError = null;
  const sound = await createSound({ volume: prefs.volume, muted: prefs.muted, onError: m => { soundError ??= m; console.warn('[floor-093] 音訊', m); } });

  /* ---------- 區域 ---------- */
  const hud = createHud({ t, camera });
  const ctx = { THREE, renderer, scene, camera, sky, sound, hud, t, prefs, flash, SKY, skyFog, dev, input: null, res: 1 };                                          // res：這一場用過的最低解析度倍率
  let zone = null;
  async function goto(id) {
    zone?.dispose(); zone = null;
    const createZone = await load(id);
    zone = createZone(ctx); zone.start(); zone.warm?.();
  }
  ctx.goto = goto;
  await goto(pickZone(location.search));
  if (sky) await sky.precompile().catch(() => {});

  /* ---------- 系統選單（S02）：Esc 開啟，戰鬥暫停；看按鍵、重新開始、改設定 ---------- */
  const apply = (key, live) => {
    if (key === 'volume') sound.setVolume(prefs.volume);
    if (key === 'muted') sound.setMuted(prefs.muted);
    if (key === 'reduceFlicker') sky?.setReduceFlicker(prefs.reduceFlicker);
    if (key === 'lang') { i18n.lang = prefs.lang; relabel(); hud.paint(); }
    if (!live) savePrefs(prefs, dev);
  };
  const settings = createSettings({ dialog: $('#settings'), t, prefs, apply, skills: CFG.skills, canResume: () => !!zone?.on, canRestart: () => $('#start').hidden, onRestart: () => begin(), onOpen: () => zone?.pause(), onClose: () => { if (settings.open || document.hidden) return; zone?.resume(); renderer.domElement.focus?.(); } });
  const mute = () => { prefs.muted = !prefs.muted; apply('muted'); hud.say(t(prefs.muted ? 'say.mute' : 'say.unmute'), '', .9); };

  /* ---------- 輸入（S08 桌面預設鍵位） ---------- */
  const startable = () => !zone?.on && $('#start').hidden === false || !$('#end').hidden;
  let begun = -1e9;                                                                 // 連按只重來一次：0.4 秒內的第二次不算
  const begin = () => { const now = performance.now(); if (settings.open || !zone || now - begun < 400) return; begun = now; zone.begin(); };
  ctx.input = createInput({
    canvas: renderer.domElement, skills: CFG.skills, active: () => !!zone?.on, menuOpen: () => settings.open,
    on: {
      press: (k, a) => zone?.input.press(k, a), release: k => zone?.input.release(k), steer: d => zone?.input.steer(d), move: (x, y) => zone?.input.move(x, y), run: v => zone?.input.run(v),
      mute, menu: () => settings.show(), start: () => { if (startable()) begin(); },
    },
  });
  $('#go').onclick = $('#again').onclick = begin;
  $('#openSettings').onclick = () => settings.show();
  $('#copy').onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(zone.report); b.textContent = t('result.copied'); } catch { b.textContent = t('result.copyFail'); } setTimeout(() => b.textContent = t('result.copy'), 1500); };
  const go = $('#go'); go.disabled = false; go.dataset.i18n = 'title.start'; go.textContent = t('title.start');
  if (skyError) hud.say(t('error.sky'), '', 6, true);
  else if (soundError) hud.say(t('error.music', { detail: soundError }), '', 6, true);

  /* ---------- 主迴圈 ---------- */
  let parts = {}, mark = 0;                                                         // 這一幀各段花的毫秒，給掉格紀錄用
  ctx.lap = k => { const n = performance.now(); parts[k] = (parts[k] || 0) + n - mark; mark = n; };
  function frame(dt, raw = dt) {
    parts = {}; mark = performance.now();
    zone?.update(dt, raw);
    if (sky) { sky.update(clock.tick(dt), dt); sky.applyLighting({ fog: skyFog }); }
    ctx.lap('sky'); renderer.render(scene, camera); ctx.lap('render');
  }
  const fighting = () => !!zone?.on && !zone.game.over && !settings.open && !document.hidden;
  const timer = new THREE.Timer(); timer.connect(document);
  let shown = 0, acc = [], lastT = 0, manual = false, cost = 0, live = false;      // live：上一幀結束時正在戰鬥，這段間隔才算進效能。cost：上一幀程式花的毫秒，用來分辨掉格是程式還是顯示卡
  renderer.setAnimationLoop(now => {
    timer.update(now); const raw = (now - lastT) / 1000; lastT = now;
    if (raw > 0 && raw < .5) acc.push(raw);
    if (now - shown > 500 && acc.length) { hud.fps(Math.round(acc.length / acc.reduce((a, b) => a + b, 0)) + ' FPS' + (prefs.muted ? '・' + t('say.mute') : '')); acc = []; shown = now; }
    if (manual) return;
    ctx.live = live && fighting();
    if (ctx.live && raw < .5) { dynres.sample(now, raw * 1000); if (raw > .025) zone.slow?.(raw * 1000, cost, parts); } else dynres.reset(now);
    const began = performance.now(); frame(Math.min(Math.max(timer.getDelta(), 0), .05), raw); cost = performance.now() - began; live = fighting();                    // dt 上限 0.05 秒（demo-rules）；第一幀可能是負的
  });
  // 離開畫面（切分頁、切到別的程式）：戰鬥中就打開系統選單，玩家回來按「繼續」才接著打。勝負已定時只暫停
  const leave = () => { if (zone?.on && !zone.game.over && !settings.open) settings.show(); };
  addEventListener('blur', leave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { leave(); zone?.pause(); } else if (!settings.open) zone?.resume(); });

  /* ---------- 檢查用入口（sd-api §6） ---------- */
  window.__demo = { renderer, scene, camera, setView: v => zone?.setView(v) };
  if (dev) window.__game = {
    get g() { return zone?.game; }, get zone() { return zone; }, sky, sound, prefs,
    force: m => zone.dev.force(m), setHp: (who, hp) => zone.dev.setHp(who, hp), jumpBar: n => zone.dev.jumpBar(n),
    begin, summary: () => summary(zone.game),
    // 以固定 dt 快轉：規則、區域、天空各走一步再畫一次。手動模式下主迴圈不再推進
    advance(sec, dt = 1 / 60) { manual = true; dt = Math.min(dt, .05); for (let i = Math.ceil(sec / dt); i > 0; i--) frame(dt); },
    resume() { manual = false; },
  };
}
