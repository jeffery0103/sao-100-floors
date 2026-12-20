// 第 80 層 戰鬥試驗場（測試場景，不是樓層內容）。
// 照 RFC-0011 §2.3 的樓層模組介面寫：mount(host, services, context) → { focus, unmount }。
// 用途是驗證主程式的掛載、卸載、輸入路由與畫面更新迴圈；之後第 21／94 層有可玩頁再換成正式戰鬥場景。
// - 畫面更新：只用主程式的 frame 服務，不自己開 rAF
// - 輸入：主程式用共用桌面輸入模組派送 RFC-0004 動作識別碼；視角由本場景自己處理滑鼠位移
// - 體力：共用數值模組 stats-core
// - 卸載：所有幾何、材質、渲染器都登記在 scope，離場後 renderer.info 歸零

import * as THREE from 'three';
import { deriveStats, spend, staminaTick } from '../../../shared/stats/stats-core.js';

const RULES_URL = new URL('../../../shared/stats/stats-rules.json', import.meta.url);
const GATE = new THREE.Vector3(0, 0, 9);

export async function mount(host, services, context) {
  const { signal, scope, log } = context;
  signal.throwIfAborted();

  // 先抓資料；被取消就直接結束，還沒建任何資源
  const rules = await fetch(RULES_URL, { signal }).then((r) => {
    if (!r.ok) throw new Error(`數值規則載入失敗（${r.status}）`);
    return r.json();
  });
  signal.throwIfAborted();

  // ---- 建場景（之後的每項資源都先登記清理，建到一半失敗也收得乾淨） ----
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  scope.defer(() => { renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(host.clientWidth || innerWidth, host.clientHeight || innerHeight);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.style.cssText = 'display:block;width:100%;height:100%;outline:none';
  host.append(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fb4d8);
  scene.fog = new THREE.Fog(0x8fb4d8, 18, 60);
  const camera = new THREE.PerspectiveCamera(70, canvas.clientWidth / canvas.clientHeight, 0.1, 200);
  const owned = []; // 幾何與材質
  const track = (o) => { owned.push(o); return o; };
  scope.defer(() => { for (const o of owned) o.dispose(); owned.length = 0; });

  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x4a3b2c, 1.1));
  const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
  sun.position.set(6, 12, 4);
  scene.add(sun);

  const ground = new THREE.Mesh(track(new THREE.CircleGeometry(16, 48)), track(new THREE.MeshStandardMaterial({ color: 0x6b6f74, roughness: 0.95 })));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const rim = new THREE.Mesh(track(new THREE.TorusGeometry(16, 0.25, 8, 64)), track(new THREE.MeshStandardMaterial({ color: 0x8a6a3a })));
  rim.rotation.x = Math.PI / 2;
  scene.add(rim);
  const gate = new THREE.Mesh(track(new THREE.TorusGeometry(1.3, 0.12, 8, 32)), track(new THREE.MeshStandardMaterial({ color: 0x7cd4ff, emissive: 0x2a6f99 })));
  gate.position.copy(GATE).setY(1.4);
  scene.add(gate);

  const dummyGeo = track(new THREE.CylinderGeometry(0.35, 0.45, 1.7, 16));
  const dummyMat = track(new THREE.MeshStandardMaterial({ color: 0xb08850, roughness: 0.8 }));
  const hitMat = track(new THREE.MeshStandardMaterial({ color: 0xff6a4a, emissive: 0x551100 }));
  const dummies = [[-3, -5], [0, -6], [3, -5]].map(([x, z]) => {
    const m = new THREE.Mesh(dummyGeo, dummyMat);
    m.position.set(x, 0.85, z);
    m.userData = { hp: 100, flash: 0 };
    scene.add(m);
    return m;
  });
  signal.throwIfAborted();

  // ---- 玩家狀態 ----
  const derived = deriveStats({ level: 1 }, rules);
  let sta = { sp: derived.sp_max, delay: 0, exhausted: false, exhausted_t: 0 };
  const pos = new THREE.Vector3(0, 1.6, 6);
  let yaw = 0, pitch = 0;
  const held = { 'move.forward': false, 'move.back': false, 'move.left': false, 'move.right': false, 'move.sprint': false };
  let hits = 0;

  // ---- 狀態列（本場景的 HUD，掛在場景自己的容器裡，卸載時一起移除） ----
  const hud = document.createElement('div');
  hud.style.cssText = 'position:absolute;left:12px;bottom:12px;padding:8px 12px;border-radius:8px;background:rgba(14,20,30,.82);color:#e8eef5;font:13px/1.6 "Microsoft JhengHei",sans-serif;pointer-events:none;min-width:220px';
  host.append(hud);
  scope.defer(() => hud.remove());
  const paint = () => {
    const pct = Math.round((sta.sp / derived.sp_max) * 100);
    hud.innerHTML = `<b style="color:#ffd27a">戰鬥試驗場（測試場景）</b><br>`
      + `SP ${Math.round(sta.sp)} / ${derived.sp_max}${sta.exhausted ? '（力竭）' : ''}`
      + `<div style="height:6px;background:#253447;border-radius:3px;margin:3px 0"><div style="height:100%;width:${pct}%;background:#4cc38a;border-radius:3px"></div></div>`
      + `命中 ${hits}　點畫面鎖定視角・WASD 移動・左鍵攻擊・F 在藍色門前回城`;
  };

  const tryAttack = () => {
    const r = spend(sta, 'attack', derived, rules);
    if (!r.ok) { services.ui.toast('體力不足'); return 'rejected'; }
    sta = r.state;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    let best = null, bestD = 2.6;
    for (const d of dummies) {
      const to = d.position.clone().setY(pos.y).sub(pos);
      const dist = to.length();
      if (dist < bestD && to.normalize().dot(fwd) > 0.6) { best = d; bestD = dist; }
    }
    if (best) { best.userData.flash = 0.18; hits++; }
    return 'accepted';
  };

  const nearGate = () => pos.distanceTo(GATE.clone().setY(pos.y)) < 2.2;

  // ---- 輸入：主程式派送動作；放開或焦點轉移時一律清空 ----
  const unbindInput = services.input.bindCanvas(canvas, {
    floor: context.floor,
    getInteractTarget: () => (nearGate() ? 'gate' : undefined),
    dispatch(e) {
      if (e.id in held) {
        if (e.phase === 'start') held[e.id] = true;
        else if (e.phase === 'stop' || e.phase === 'end') held[e.id] = false;
        return 'accepted';
      }
      if (e.id === 'combat.attack') return e.phase === 'stop' || e.phase === 'end' ? 'accepted' : tryAttack();
      if (e.id === 'world.interact') {
        if (!nearGate()) return 'rejected';
        services.travel.request(80, 'town');
        return 'accepted';
      }
      return 'unsupported';
    },
    reset() { for (const k in held) held[k] = false; },
  });
  scope.defer(unbindInput);

  // 視角：鎖鼠時用滑鼠位移；點畫面才請求鎖鼠（瀏覽器只在玩家操作時允許）
  scope.listen(canvas, 'click', () => {
    if (services.input.owner !== 'scene') return;
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => services.ui.toast('無法鎖定滑鼠，可用一般指標操作'));
  });
  scope.listen(document, 'mousemove', (e) => {
    if (document.pointerLockElement !== canvas || services.input.owner !== 'scene') return;
    yaw -= e.movementX * 0.0025;
    pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0025));
  });
  scope.defer(() => { if (document.pointerLockElement === canvas) document.exitPointerLock(); });

  const onResize = () => {
    const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  scope.listen(window, 'resize', onResize);

  // ---- 每幀：預設登記到主程式的 frame 服務；網址有 loop=own 時改用自有 rAF ----
  const ownLoop = new URLSearchParams(location.search).get('loop') === 'own';
  const v = new THREE.Vector3();
  let hudT = 0;
  const step = (dt) => {
    unbindInput.tick?.();
    const sprinting = held['move.sprint'] && (held['move.forward'] || held['move.back'] || held['move.left'] || held['move.right']);
    try { sta = staminaTick(sta, dt, { sprinting, in_combat: true }, derived, rules); } catch (err) { log.warn('[arena] 體力計算失敗', err); }
    v.set((held['move.right'] ? 1 : 0) - (held['move.left'] ? 1 : 0), 0, (held['move.back'] ? 1 : 0) - (held['move.forward'] ? 1 : 0));
    if (v.lengthSq()) {
      v.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiplyScalar((sta.sprinting ? 6.5 : 3.6) * dt);
      pos.add(v);
      const r = Math.hypot(pos.x, pos.z);
      if (r > 15.2) { pos.x *= 15.2 / r; pos.z *= 15.2 / r; }
    }
    for (const d of dummies) {
      d.userData.flash = Math.max(0, d.userData.flash - dt);
      d.material = d.userData.flash > 0 ? hitMat : dummyMat;
    }
    gate.rotation.y += dt * 0.8;
    camera.position.copy(pos);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    renderer.render(scene, camera);
    hudT -= dt;
    if (hudT <= 0) { paint(); hudT = 0.1; }
  };
  if (ownLoop) {
    let raf = 0;
    let last = 0;
    let stopped = false;
    const tick = (t) => {
      if (stopped) return;
      const dt = last ? Math.min((t - last) / 1000, 0.1) : 0;
      last = t;
      step(dt);
      if (!stopped) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    scope.defer(() => {
      stopped = true;
      cancelAnimationFrame(raf);
    });
  } else {
    scope.defer(services.frame.onFrame(step));
  }

  // 首幀就緒才回傳
  onResize();
  step(0);
  signal.throwIfAborted();
  log.info('[arena] 掛載完成', { ...renderer.info.memory });

  return {
    focus: () => canvas.focus({ preventScroll: true }),
    debug: () => ({ loop: ownLoop ? 'own' : 'shell', memory: { ...renderer.info.memory }, programs: renderer.info.programs?.length ?? 0, sp: sta.sp, hits, pos: pos.toArray().map((n) => +n.toFixed(2)), held: { ...held } }),
    unmount: () => scope.close(),
  };
}
