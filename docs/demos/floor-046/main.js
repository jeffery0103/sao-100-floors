// 第 46 層｜無字殿前・倒影戰（Boss 戰切片）入口
// 渲染：WebGLRenderer（TECH_STACK 手冊流派一），Three.js r187；純單機、無網路同步、不寫任何存檔。
// 網址參數：?flags=schedule,forced,sketch（世界旗標模擬）、?phase=2|3（偵錯：從該階段開始）、?boss=<glb>（換 Boss 模型）、?debug=1（開偵錯掛鉤＋HUD 偵錯數字）、?shot=1（只開掛鉤、不顯示偵錯數字，供驗收截圖）
import * as THREE from 'three';
import { resolveFlags, PAV, POND, P2, HP_P1_END, HP_P2_END, COURT, GATE, START, PLATFORM } from './config.js';
import { buildWorld } from './world.js';
import { createPlayer } from './player.js';
import { loadBossModel, BOSS_MODEL } from './boss-model.js';
import { createBoss } from './boss.js';
import { createAlly } from './ally.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.get('debug') === '1';
const HOOKS = DEBUG || params.get('shot') === '1';   // 截圖用：有掛鉤、沒有偵錯數字
const startPhase = Math.min(3, Math.max(1, +(params.get('phase') || 1)));
const flags = resolveFlags(location.search);
const $ = (id) => document.getElementById(id);

// ---------- 渲染器 ----------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const coarse = matchMedia('(pointer: coarse)').matches;
const PR = Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.55);
renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; // r187 已移除 PCFSoftShadowMap
renderer.setClearColor(0xc9d3cf, 1.0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1200);
scene.add(camera);

// ---------- 載入 ----------
const world = await buildWorld({ scene, renderer, camera, flags });
const bossRig = await loadBossModel(params.get('boss') || BOSS_MODEL.url);
const player = await createPlayer({ scene });
let msgT = 0;
function say(text, sec = 3) { const m = $('msg'); m.textContent = text; m.hidden = false; msgT = sec; }
const boss = createBoss({ scene, world, rig: bossRig, flags, player, say, startPhase });
const ally = await createAlly({ scene, world, player, boss }); boss.ally = ally;   // 盾衛隊友
if (startPhase === 1) player.reset(START.x, START.z); else { player.reset(0, -30); ally.place(3, -28); }

// ---------- 狀態 ----------
const S = {
  started: false, paused: false, view: 'walk', pav: flags.pavilions[0], camYaw: 0, camPitch: -0.22, obsYaw: 0, obsPitch: -0.5, aim: -1, callT: 0, callText: '', cursor: null,
  keys: new Set(), guardMouse: false, free: null, over: false,
  // 開場流程：outside（院門外）→ 推門 → inside（進院，大門在身後闔上，贔屓爬上岸）→ arena（走上殿前平台，之後照舊用平台邊界）
  stage: startPhase === 1 ? 'outside' : 'arena', side: startPhase === 1 ? 'out' : 'in',
};
// ---------- 院門外與院內的走動範圍（開戰前）；進到平台後 world.clamp = null，回到 player.js 原本的平台邊界 ----------
const WS = COURT.zS, GD = 0.9;                                           // 門樓深 1.6 m，前後各 0.8 m（再留 0.1）
const clampNum = THREE.MathUtils.clamp;
function courtClamp(p, R, who = S) {                                       // who.side：玩家（S）與盾衛各自記在門內或門外
  const door = world.court.door, open = door.isOpen;
  const doorCol = open && Math.abs(p.x - GATE.x) <= GATE.halfW - 0.3 - R, band = Math.abs(p.z - WS) < GD + R;
  if (band && doorCol) p.x = clampNum(p.x, GATE.x - GATE.halfW + 0.3 + R, GATE.x + GATE.halfW - 0.3 - R);
  if (who.side === 'out') {
    p.x = clampNum(p.x, -11.5, 11.5); p.z = Math.min(p.z, 44 - R);
    if (p.z < WS + GD + R) { if (!doorCol) p.z = WS + GD + R; else if (p.z < WS - GD) who.side = 'in'; }
  } else {
    p.x = clampNum(p.x, -COURT.x + 0.45 + R, COURT.x - 0.45 - R); p.z = Math.max(p.z, COURT.zN + 0.45 + R);
    if (p.z > WS - GD - R) { if (!doorCol) p.z = WS - GD - R; else if (p.z > WS + GD) who.side = 'out'; }
    for (const r of world.courtRects) {
      if (p.x > r.x0 - R && p.x < r.x1 + R && p.z > r.z0 - R && p.z < r.z1 + R) {
        const dl = p.x - (r.x0 - R), dr = (r.x1 + R) - p.x, db = (r.z1 + R) - p.z, dt = p.z - (r.z0 - R), m = Math.min(dl, dr, db, dt);
        if (m === dl) p.x = r.x0 - R; else if (m === dr) p.x = r.x1 + R; else if (m === db) p.z = r.z1 + R; else p.z = r.z0 - R;
      }
    }
  }
}
function enterArena() { S.stage = 'arena'; S.side = 'in'; world.clamp = null; world.court.door.set(0); if (!ally.onPlat) ally.place(3, -28); }
if (S.stage === 'outside') world.clamp = courtClamp; else world.court.door.set(0);
const nearDoor = () => S.stage === 'outside' && world.court.door.target === 0 && Math.hypot(player.pos.x - GATE.x, player.pos.z - (WS + GD)) < GATE.reach;
function tryInteract() {
  if (!S.started || S.over || !nearDoor()) return false;
  world.court.door.open(); say('你用肩頂住門板——素木大門緩緩向院內推開', 2.6); return true;
}
const keys = S.keys;
function obsLookYaw(p) { const dx = POND.x - p.eye.x, dz = POND.z - p.eye.z; return Math.atan2(-dx, -dz); }
S.obsYaw = obsLookYaw(world.pavilions[S.pav]);

// ---------- HUD ----------
$('flagline').textContent = `世界旗標：${flags.label || '未抉擇（預設）'}｜可用亭 ${flags.pavilions.map((i) => PAV[i].name).join('、')}｜前排前搖 ${flags.frontTelegraph.toFixed(1)} s｜漣漪遮蔽 ${flags.rippleBlind.toFixed(1)} s${flags.shallow ? '｜池水淺（碑頂偶爾露出）' : ''}`;
$('status').textContent = bossRig.missing.length ? `模型缺選配節點：${bossRig.missing.join('、')}` : '';
const hud = { fill: $('bossfill'), phase: $('phase'), cur: $('curmove'), curbar: $('curbar'), hp: $('phpfill'), hptxt: $('phptxt'), hint: $('hint'), msg: $('msg'), win: $('window'), call: $('callout'), obs: $('obsbar'), ret: $('reticle'), ally: $('ahpfill'), allytxt: $('ahptxt'), veil: $('veil'), frame: $('frame'), end: $('end'), dbg: $('dbg') };
const lastText = new Map();
function setText(el, t) { if (lastText.get(el) !== t) { el.textContent = t; lastText.set(el, t); } }

// ---------- 輸入 ----------
const typing = (e) => { const t = e.target; return !!t && t !== document.body && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)); };
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyK', 'Space']);
// 開場鏡頭：院門外石板路上，看南牆正中緊閉的素木大門；牆頭露出牆外竹梢，身後是水園大池柳岸
const INTRO = { p: [6.5, 2.2, 42.5], t: [0, 5.6, 26], fov: 52 };
S.free = INTRO;
function start() { if (S.started) return; S.started = true; S.free = null; $('overlay').hidden = true; canvas.focus(); lock(); }
function lock() {
  if (!canvas.requestPointerLock || document.pointerLockElement === canvas) return;
  const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { drag = true; });
}
function toggleObs() {
  if (!S.started || S.over) return;
  if (S.view === 'obs') { S.view = 'walk'; return; }
  S.view = 'obs'; S.obsYaw = obsLookYaw(world.pavilions[S.pav]); S.obsPitch = -0.5;
}
function switchPav() {
  const ids = Object.keys(world.pavilions); if (ids.length < 2) { say('這個世界狀態下只有照影亭可用（通往待晴亭的爬山廊塌了）', 2.2); return; }
  S.pav = ids[(ids.indexOf(S.pav) + 1) % ids.length]; S.obsYaw = obsLookYaw(world.pavilions[S.pav]); S.obsPitch = -0.5;
}
// ---------- 喊位：亭上視角裡瞄準一座燈籠（準星或游標最接近的那座），左鍵喊；1–6 為備用鍵 ----------
const ORD = ['一', '二', '三', '四', '五', '六'];
const standPav = () => (player.up ? world.upper.pavAt(player.pos.x, player.pos.z) : null);   // 人真的站在哪座亭裡
const watchPav = () => (S.view === 'obs' ? S.pav : standPav());              // 目前從哪座亭往下看（V 視角或親自站上去）
const canCall = () => S.started && !S.over && watchPav() && boss.phase === 2 && boss.pending !== 3;
const _ray = new THREE.Vector3(), _to = new THREE.Vector3();
function aimedLantern() {
  camera.updateMatrixWorld();
  if (document.pointerLockElement === canvas || !S.cursor) _ray.set(0, 0, -1).transformDirection(camera.matrixWorld);
  else _ray.set((S.cursor.x / innerWidth) * 2 - 1, 1 - (S.cursor.y / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
  let best = -1, bd = Math.cos(THREE.MathUtils.degToRad(7));                // 7° 內最近的一座
  world.lanterns.forEach((l, i) => { const c = _to.set(l.pos.x, 1.0, l.pos.z).sub(camera.position).normalize().dot(_ray); if (c > bd) { bd = c; best = i; } });
  return best;
}
function callLantern(i) {
  if (!canCall() || i < 0) return false;
  if (!ally.call(i)) { say('盾衛還沒站起來，這一口接不了', 1.8); return false; }
  S.callText = `「第${ORD[i]}座燈籠！」`; S.callT = 2.2; return true;
}
function onKeyDown(e) {
  if (typing(e) || e.isComposing) return;
  if (!S.started && (e.code === 'Enter' || e.code === 'Space')) { start(); e.preventDefault(); return; }
  if (GAME_KEYS.has(e.code)) { keys.add(e.code); e.preventDefault(); }
  if (e.repeat) return;
  switch (e.code) {
    case 'KeyJ': tryAttack(); break;
    case 'KeyE': tryInteract(); break;
    case 'Space': player.tryDodge(moveDir()); break;
    case 'KeyV': toggleObs(); break;
    case 'KeyQ': if (S.view === 'obs') switchPav(); break;
    case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5': case 'Digit6': callLantern(+e.code.slice(5) - 1); break;
    case 'KeyH': $('help').hidden = !$('help').hidden; break;
    case 'KeyR': location.reload(); break;
  }
}
const onKeyUp = (e) => keys.delete(e.code);
let drag = false;
function look(dx, dy) {
  if (S.view === 'obs') { S.obsYaw -= dx * 0.0022; S.obsPitch = THREE.MathUtils.clamp(S.obsPitch - dy * 0.0022, -1.25, 0.45); }
  else { S.camYaw -= dx * 0.0024; S.camPitch = THREE.MathUtils.clamp(S.camPitch - dy * 0.0024, -1.1, 0.7); }
}
const onMouseMove = (e) => { S.cursor = { x: e.clientX, y: e.clientY }; if (document.pointerLockElement === canvas) look(e.movementX, e.movementY); else if (drag && e.buttons & 1) look(e.movementX, e.movementY); };
const onPointerDown = (e) => {
  if (!S.started) return;
  S.cursor = { x: e.clientX, y: e.clientY };
  if (e.button === 0 && canCall()) callLantern(aimedLantern());             // 先用按下當時的準星／游標判斷，再去鎖定滑鼠
  if (document.pointerLockElement !== canvas) { lock(); if (e.button === 0) drag = true; }
  if (e.button === 0 && tryInteract()) return;
  if (e.button === 0 && !canCall()) tryAttack(); if (e.button === 2) S.guardMouse = true;
};
const onPointerUp = (e) => { if (e.button === 2) S.guardMouse = false; };
const releaseAll = () => { keys.clear(); S.guardMouse = false; drag = false; };
const onCtx = (e) => e.preventDefault();
const onResize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); world.pond.resize(); };
addEventListener('keydown', onKeyDown); addEventListener('keyup', onKeyUp); addEventListener('blur', releaseAll);
addEventListener('mousemove', onMouseMove); canvas.addEventListener('pointerdown', onPointerDown); addEventListener('pointerup', onPointerUp);
canvas.addEventListener('contextmenu', onCtx); addEventListener('resize', onResize);
$('btn-start').addEventListener('click', start);
document.querySelectorAll('#flagbtns button').forEach((b) => { // 測試開關：切世界旗標（重新載入）
  const cur = params.get('flags') || ''; if (b.dataset.flags === cur) b.style.outline = '2px solid #e6e2d6';
  b.addEventListener('click', () => { const q = new URLSearchParams(location.search); if (b.dataset.flags) q.set('flags', b.dataset.flags); else q.delete('flags'); location.search = q.toString(); });
}); $('btn-help-close').addEventListener('click', () => { $('help').hidden = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

function moveDir() {
  const mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const mz = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const fwd = new THREE.Vector3(-Math.sin(S.camYaw), 0, -Math.cos(S.camYaw)), right = new THREE.Vector3(Math.cos(S.camYaw), 0, -Math.sin(S.camYaw));
  return new THREE.Vector3().addScaledVector(fwd, mz).addScaledVector(right, mx);
}
function tryAttack() {
  if (!S.started || S.view === 'obs' || S.over) return;
  if (!player.tryAttack()) return;
  player.yaw = Math.atan2(-Math.sin(S.camYaw), -Math.cos(S.camYaw));         // 一律朝鏡頭正前方揮，由玩家自己瞄準，不自動轉向贔屓
}

// ---------- 鏡頭 ----------
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3();
function updateCamera(dt) {
  if (S.free) { camera.position.set(...S.free.p); camera.lookAt(...S.free.t); camera.fov = S.free.fov || 60; camera.updateProjectionMatrix(); return; }
  if (S.view === 'obs') {
    const p = world.pavilions[S.pav], cp = Math.cos(S.obsPitch);
    camera.position.copy(p.eye); camera.lookAt(p.eye.x - Math.sin(S.obsYaw) * cp, p.eye.y + Math.sin(S.obsPitch), p.eye.z - Math.cos(S.obsYaw) * cp);
    if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); } return;
  }
  const cp = Math.cos(S.camPitch), look = new THREE.Vector3(-Math.sin(S.camYaw) * cp, Math.sin(S.camPitch), -Math.cos(S.camYaw) * cp);
  const pav = standPav(), high = player.up && player.pos.y > 0.9;            // 廊內與亭內空間窄：鏡頭拉近；在亭裡再往右肩偏，準星不被人擋住
  camTarget.set(player.pos.x, player.pos.y + 1.55, player.pos.z); if (pav) camTarget.add(new THREE.Vector3(Math.cos(S.camYaw) * 0.75, 0.25, -Math.sin(S.camYaw) * 0.75));
  let dist = pav ? 2.4 : high ? 3 : 7.5; const wallX = COURT.x - 0.45, ex = camTarget.x - look.x * dist;
  if (high && !pav && Math.abs(ex) > wallX) dist *= Math.max(0.2, (wallX - Math.abs(camTarget.x)) / Math.max(Math.abs(ex) - Math.abs(camTarget.x), 1e-3));   // 不穿出院牆
  camPos.copy(camTarget).addScaledVector(look, -dist); camPos.y = Math.max(camPos.y, player.pos.y + 0.5);
  camera.position.lerp(camPos, 1 - Math.exp(-14 * dt)); camera.lookAt(camTarget);
  if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
}

// ---------- 主迴圈 ----------
const timer = new THREE.Timer(); timer.connect(document);
let clock = 0, hitFlashT = 0, deadShown = false;
function frame(ts) {
  timer.update(ts);
  const dt = Math.min(timer.getDelta(), 0.05);
  if (!S.started || S.paused) { updateCamera(dt); world.pond.renderPasses(scene); renderer.render(scene, camera); return; }
  const blindK = simStep(dt);
  updateCamera(dt);
  world.pond.renderPasses(scene);
  renderer.render(scene, camera);
  updateHud(dt, blindK);
}

// 一個模擬步（不含渲染）；偵錯快轉也走這裡
function simStep(dt) {
  clock += dt; world.pond.uniforms.uTime.value = clock; world.telegraph.update(clock);
  // 玩家
  const obsMode = S.view === 'obs';
  const mv = obsMode ? new THREE.Vector3() : moveDir();
  const input = { mx: 0, mz: 0, camYaw: S.camYaw, guard: !obsMode && (keys.has('KeyK') || S.guardMouse), sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') };
  { const fwd = new THREE.Vector3(-Math.sin(S.camYaw), 0, -Math.cos(S.camYaw)), right = new THREE.Vector3(Math.cos(S.camYaw), 0, -Math.sin(S.camYaw)); input.mz = mv.dot(fwd); input.mx = mv.dot(right); }
  const ev = player.update(dt, input, world, [...boss.colliders(), ...world.extraColliders, ...(ally.guard ? [ally.collider()] : [])]);
  if (ev === 'respawn') say('重整旗鼓——回到平台', 2);
  world.court.update(dt);
  ally.update(dt, { stage: S.stage, playerSide: S.side, courtClamp });
  if (S.stage === 'outside' && S.side === 'in' && player.pos.z < WS - GD - 1.2 && ally.side === 'in' && ally.pos.z < WS - GD - 1.2) {     // 兩人都進門（最後一人進門）：大門在身後闔上，Boss 才開始登場
    S.stage = 'inside'; world.court.door.close();
  }
  if (S.stage === 'inside' && player.pos.z < PLATFORM.zSouth - 0.5 && Math.abs(player.pos.x) < PLATFORM.halfW - 0.5) { S.stage = 'arena'; world.clamp = null; }
  if (ev === 'swing') {
    const r = boss.hit();
    if (r && r.window) { hitFlashT = 0.25; world.fx.debris(boss.root.position.x, 3, boss.root.position.z, 4, 0xd8d4c8); }
  }
  if (S.stage === 'inside' || S.stage === 'arena') boss.update(dt);
  world.pond.trackWake(boss.swimState(), dt);
  world.fx.update(dt, renderer.domElement.height);
  // 水面訊號
  const p2 = boss.p2;
  const wp = watchPav(), blindObs = wp ? p2.blind[wp] || 0 : 0, blindK = wp && p2.blindDur ? Math.min(1, blindObs / Math.max(0.01, p2.blindDur)) : 0;
  world.pond.uniforms.uCover.value = THREE.MathUtils.damp(world.pond.uniforms.uCover.value, blindObs > 0 ? 0.92 : 0, 6, dt);
  // 觀測者要自己看黑影往哪座燈籠游，再喊給盾衛；畫面只標出「準星瞄到的」與「已喊的」燈籠，不透露答案
  void p2; S.callT = Math.max(0, S.callT - dt); S.aim = canCall() ? aimedLantern() : -1;
  for (const l of world.lanterns) { const i = l.n - 1, o = ally.order === i ? 0.5 : S.aim === i ? 0.28 : 0; l.ringMat.opacity = THREE.MathUtils.damp(l.ringMat.opacity, o, 14, dt); }
  return blindK;
}

function updateHud(dt, blindK) {
  hud.fill.style.width = `${Math.max(0, boss.hp)}%`;
  const ph = boss.phase;
  setText(hud.phase, S.stage === 'outside' ? '無字殿院・院門外' : ph === 0 ? '登場中' : ph === 1 ? 'Phase 1／3：負碑重壓' : ph === 2 ? 'Phase 2／3：入池・倒影' : boss.dead ? '討伐成功' : 'Phase 3／3：碑裂卸甲');
  if (boss.cur && boss.cur.name) {
    const c = boss.cur, label = c.stage === 'tele' ? '前搖' : c.stage === 'act' ? '出招' : c.stage === 'rec' ? '破綻' : '';
    setText(hud.cur, `${c.name}　${label}`); hud.curbar.style.width = `${Math.min(100, (c.t / Math.max(c.dur, 0.01)) * 100)}%`; hud.curbar.style.background = c.stage === 'rec' ? '#8fb3ac' : '#b8473a';
  } else { setText(hud.cur, ''); hud.curbar.style.width = '0'; }
  hud.hp.style.width = `${player.hp}%`; setText(hud.hptxt, `${Math.ceil(player.hp)}${player.stun > 0 ? '（爬回平台中）' : ''}`);
  if (boss.window) { hud.win.hidden = false; setText(hud.win, `Switch 窗口：${boss.window.label}　${boss.window.t.toFixed(1)} s`); } else hud.win.hidden = true;
  if (S.callT > 0) { hud.call.hidden = false; setText(hud.call, S.callText); } else hud.call.hidden = true;
  hud.ret.hidden = !(canCall() && document.pointerLockElement === canvas);
  hud.ally.style.width = `${ally.hp}%`; setText(hud.allytxt, `${Math.ceil(ally.hp)}${ally.fallen > 0 ? `（倒地，${Math.ceil(ally.fallen)} 秒後站起）` : ally.stun > 0 ? '（爬回平台中）' : ''}`);
  if (S.view === 'obs') {
    hud.obs.hidden = false; setText(hud.obs, `${PAV[S.pav].name}（高 ${PAV[S.pav].h} m）觀測視角${Object.keys(world.pavilions).length > 1 ? '　Q 換亭' : ''}　V 回平台${boss.p2.blind[S.pav] > 0 ? '　【漣漪遮蔽，看不清】' : ''}`);
  } else hud.obs.hidden = true;
  hud.veil.style.opacity = String(Math.min(1, blindK) * 0.7); hud.frame.style.opacity = S.view === 'obs' ? '1' : '0';
  let hint = '';
  if (S.stage === 'outside') hint = nearDoor() ? '按 E（或點擊）推開大門' : world.court.door.target ? '大門向院內開了——走進院子' : '院牆南面正中是 Boss 大門：走到門前';
  else if (S.stage === 'inside' && ph === 0) hint = '大門在身後闔上。繞過方池，走上殿前平台，盾衛會跟著你。';
  else if (S.view === 'obs') hint = ph === 2 ? (boss.window ? '盾衛把牠拖上岸了！按 V 回平台，上前攻擊。' : ally.order >= 0 ? '盾衛趕過去了。看錯可以改喊；按 V 回平台，先往那座燈籠跑，等牠上岸就 Switch。' : '往下看水裡的黑影：頭轉向哪座燈籠，就瞄準那座按左鍵（或按 1–6，由西到東）喊給盾衛。') : '亭上視角主要在 Phase 2 使用。';
  else if (standPav()) hint = ph === 2 ? (boss.window ? '盾衛把牠拖上岸了！從爬山廊下去攻擊。' : '你站在亭上：看水裡黑影的頭轉向哪座燈籠，準星對準那座按左鍵（或按 1–6）喊給盾衛。') : '你站在亭上，贔屓搆不到你，你也打不到牠。Phase 2 可以在這裡看水下黑影喊位。';
  else if (player.up && world.upper.westEnd(player.pos.x, player.pos.z)) hint = '往待晴亭的爬山廊塌了，走不過去。東側的照影亭可以上去。';
  else if (ph === 1) hint = '盾衛在正面吸引並舉盾；你從側面打。他擋下立身前撲後腹甲朝天，那是主要輸出窗口。';
  else if (ph === 2) hint = (boss.window ? 'Switch！衝上去打腹甲與頸側。' : ally.order >= 0 ? '往喊的那座燈籠跑，等盾衛擋下、牠被拖上岸再打。' : '平台上只看得到倒影。按 V 上觀測亭看水下黑影，喊燈籠給盾衛。你的橫劍只能減傷，拖不動牠。');
  else if (ph === 3) hint = '前搖只有 0.8 秒。盾衛接第一撲後會側移；把牠引向殘碑，撞上會卡住 3 秒。';
  setText(hud.hint, hint);
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) hud.msg.hidden = true; }
  if (boss.dead && !S.over) { S.over = true; hud.end.hidden = false; hud.end.innerHTML = '討伐成功：無字碑・贔屓<br><small>Boss 戰切片到此結束。按 R 重來。</small>'; }
  if (DEBUG) setText(hud.dbg, `phase ${ph} hp ${boss.hp.toFixed(1)} c ${boss.p2.c.toFixed(1)} tgt ${boss.p2.target + 1} ${bossRig.triangles} tris`);
}

renderer.setAnimationLoop(frame);

// ---------- 偵錯掛鉤（?debug=1）：只供截圖與自動驗收，遊戲邏輯不依賴它 ----------
// sim(sec, until)：以固定 1/30 s 快轉模擬（不渲染）；until(boss, S) 為真時提早停。回傳實際快轉秒數。
function sim(sec, until) {
  if (!S.started) start();
  const dt = 1 / 30; let t = 0, bk = 0;
  while (t < sec) {
    if (S.dbgFace) S.camYaw = Math.atan2(-(S.dbgFace.x - player.pos.x), -(S.dbgFace.z - player.pos.z));
    bk = simStep(dt); t += dt;
    if (until && until(boss, S)) break;
  }
  updateCamera(1); updateHud(dt, bk); return +t.toFixed(2);
}
const look2 = (p, x, y, z) => { S.obsYaw = Math.atan2(-(x - p.eye.x), -(z - p.eye.z)); S.obsPitch = Math.atan2(y - p.eye.y, Math.hypot(x - p.eye.x, z - p.eye.z)); };
function toPhase(n) { // 用正常的轉場流程推進到第 n 階段（扣血觸發，不是硬切）
  if (S.stage !== 'arena') { enterArena(); player.reset(0, -26); }
  S.view = 'walk'; if (boss.phase === 0) sim(20, (b) => b.phase === 1);
  if (n >= 2 && boss.phase === 1) { boss.hp = HP_P1_END + 0.5; boss.damage(1); sim(40, (b) => b.phase === 2); }
  if (n >= 3 && boss.phase === 2) { boss.hp = HP_P2_END + 0.5; boss.damage(1); sim(40, (b) => b.phase === 3); }
}
// jump(name)：跳到關鍵瞬間並擺好鏡頭。opening / rear / reflection / tower / dragged / stele_break
function jump(name) {
  S.paused = false; S.free = null; S.view = 'walk'; S.dbgFace = null; keys.delete('KeyK'); let t = 0;
  if (name === 'opening') {
    start(); sim(0.04); S.free = INTRO;   // 玩家按開始前看到的畫面（院門外，大門緊閉）
  } else if (name === 'rear') {
    toPhase(1); player.reset(0, -26); boss.root.position.set(0, 0, -36); boss.yaw = 0;
    ally.place(0, -29); boss.force = 'rear';
    const bf = () => { S.dbgFace = { x: boss.root.position.x, z: boss.root.position.z }; };
    bf(); t = sim(25, (b) => { bf(); return b.cur && b.cur.name === '立身前撲'; });
    { const d = boss.dir(), p = boss.root.position; player.reset(p.x + d.x * 5 + d.z * 8, p.z + d.z * 5 - d.x * 8); }
    t += sim(5, (b) => { bf(); return b.window && b.window.kind === 'belly'; });
    sim(0.4); keys.delete('KeyK'); S.dbgFace = null;
    const p = boss.root.position; S.free = { p: [p.x + 19, 4.5, p.z + 9], t: [p.x, 2.6, p.z + 1.5], fov: 50 };
  } else if (name === 'reflection' || name === 'tower') {
    toPhase(2); if (boss.forceTarget < 0 && !boss.p2.lead) boss.forceTarget = 2;
    const l = world.lanterns[3], tg = new THREE.Vector3(-l.dir.z, 0, l.dir.x); player.reset(l.stand.x + tg.x * 2.6, l.stand.z + tg.z * 2.6); S.dbgFace = { x: POND.x, z: POND.z };
    t = sim(30, (b) => b.p2.lead && b.p2.leadT > 2.2 && !b.p2.blind.east);
    if (name === 'reflection') { S.dbgFace = null; const pp = player.pos, d = l.dir; S.free = { p: [pp.x + d.x * 4.5 + tg.x * 3.5, 2.3, pp.z + d.z * 4.5 + tg.z * 3.5], t: [POND.x - d.x * 4, -0.5, POND.z - d.z * 4], fov: 58 }; }
    else { S.view = 'obs'; S.pav = 'east'; const bp = boss.root.position; look2(world.pavilions.east, bp.x, bp.y + 3.5, bp.z); }
  } else if (name === 'dragged') {
    toPhase(2); const i = 2, l = world.lanterns[i]; if (!boss.p2.lead) boss.forceTarget = i;
    const tgt = boss.p2.lead ? world.lanterns[boss.p2.target] : l;
    player.reset(tgt.stand.x + 5, tgt.stand.z - 4); ally.call(tgt.n - 1);
    t = sim(45, (b) => b.window && b.window.kind === 'belly+neck');
    sim(0.8); keys.delete('KeyK'); S.dbgFace = null;
    const p = boss.root.position, d = tgt.dir; S.free = { p: [p.x + d.x * 15 - d.z * 15, 7.5, p.z + d.z * 15 + d.x * 15], t: [p.x + d.x * 2, 0.5, p.z + d.z * 2], fov: 50 };
  } else if (name === 'stele_break') {
    toPhase(3); player.reset(0, -15);
    t = sim(10, (b) => b.events.includes('act:碑裂')); sim(0.55);
    const p = boss.root.position; S.free = { p: [p.x - 17, 6.5, p.z - 7], t: [p.x, 4, p.z + 1], fov: 55 };
  } else throw new Error('unknown jump ' + name);
  S.paused = true; msgT = 0; hud.msg.hidden = true; updateCamera(1); updateHud(0, 0); return { name, simSec: t, phase: boss.phase, window: boss.window && boss.window.kind, target: boss.p2.target + 1, bossPos: boss.root.position.toArray().map((v) => +v.toFixed(1)), playerHp: player.hp, events: boss.events.slice(-6) };
}
if (HOOKS) {
  window.__demo = {
    THREE, scene, camera, renderer, world, boss, player, ally, S, flags, callLantern, aimedLantern, bossRig,
    start, free(p, t, fov) { S.free = p ? { p, t, fov } : null; },
    setPlayer(x, z, yaw) { player.pos.set(x, 0, z); player.up = false; if (yaw !== undefined) player.yaw = yaw; },
    setHp(h) { boss.hp = h; }, say, toggleObs, input(k, down) { down ? keys.add(k) : keys.delete(k); },
    sim, jump, interact: tryInteract, enterArena, nearDoor, resume() { S.paused = false; S.free = null; }, face(x, z) { S.dbgFace = x === null ? null : { x, z }; },
    info() { return { phase: boss.phase, hp: boss.hp, cur: boss.cur, window: boss.window, p2: { ...boss.p2 }, playerHp: player.hp, tri: bossRig.triangles, missing: bossRig.missing, events: boss.events.slice(-12), pos: boss.root.position.toArray(), frags: boss.frags.length }; },
  };
}

function dispose() {
  renderer.setAnimationLoop(null);
  removeEventListener('keydown', onKeyDown); removeEventListener('keyup', onKeyUp); removeEventListener('blur', releaseAll);
  removeEventListener('mousemove', onMouseMove); removeEventListener('pointerup', onPointerUp); removeEventListener('resize', onResize);
  canvas.removeEventListener('pointerdown', onPointerDown); canvas.removeEventListener('contextmenu', onCtx);
  boss.dispose(); player.dispose(); ally.dispose(); world.dispose(); timer.dispose(); scene.environment = null; renderer.dispose();
}
addEventListener('pagehide', dispose, { once: true });
