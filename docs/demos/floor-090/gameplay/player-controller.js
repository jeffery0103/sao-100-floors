/**
 * 第 90 層《蒼穹迴廊》— 四模態無縫鏡頭與角色控制器
 *
 * 支援四種巡檢與體驗視角：
 * 1. explore   （主角漫步）：1.74m 46 骨動捕主角 + 胸骨佩劍 + BVH 碰撞 + Spring-Arm 防穿牆鏡頭
 * 2. freefly   （高速自由飛行 [F]）：預設 110 m/s、Shift 320 m/s、滾輪即時無級調速 (25~520 m/s)、平滑慣性飛行
 * 3. orbit     （全島自由觀察 [G]）：左鍵 360° 環繞、右鍵/WASD 高速平移、滾輪對數無級縮放 (8m~2200m)、Q/E 調焦點高度、雙擊指哪看哪
 * 4. cinematic （00–08 九景概念圖鎖定機位）：按 WASD 自動切入高速飛行，拖曳可環視
 */

import * as THREE from 'three';
import { loadTownPlayer } from '../../floor-001/town-player.js?v=1';
import { loadSmartGlb } from '../../floor-001/glb-rig-loader.js?v=17';
import { METRICS, TELEPORT_POINTS } from '../config/world-data.js';
import { getTerrainHeight, querySubZone, sampleSurfaceType } from '../engine/terrain-collision.js';

export function createPlayerAndCameraController(scene, camera, domElement, collisionWorld, { onFootstep = null } = {}) {
  const spawn = TELEPORT_POINTS[0]; // 轉移門星環大廣場 (0, 0, +685)
  let initFloorY = collisionWorld.sampleFloorY ? collisionWorld.sampleFloorY(spawn.x, spawn.z, 65) : getTerrainHeight(spawn.x, spawn.z);
  // 轉移門四層圓弧石壇 GLB 非同步載入前，先將出生點安全預置於羅盤頂面高度 (+1.62m)，徹底杜絕開局卡進石壇內部！
  if (Math.hypot(spawn.x, spawn.z - 686.0) < 10.5 && initFloorY < 3.0) {
    initFloorY += 1.62;
  }
  const playerPos = new THREE.Vector3(spawn.x, initFloorY + 0.14, spawn.z);
  const playerVel = new THREE.Vector3();
  let playerYaw = spawn.yaw;
  let prevYaw = spawn.yaw;
  let walkPhase = 0;
  let onGround = true;
  let totalDistanceWalkedM = 0;

  // 角色根節點（.glb 載入完成前以 1.74m 比例尺佔位，完成後無縫替換）
  const avatarAnchor = new THREE.Group();
  avatarAnchor.name = 'f090_player_anchor';
  avatarAnchor.position.copy(playerPos);
  scene.add(avatarAnchor);

  const scaleProxyGeo = new THREE.CapsuleGeometry(0.28, 1.18, 6, 12);
  scaleProxyGeo.translate(0, 0.87, 0);
  const scaleProxy = new THREE.Mesh(
    scaleProxyGeo,
    new THREE.MeshStandardMaterial({ color: 0x2b3342, roughness: 0.6 })
  );
  avatarAnchor.add(scaleProxy);

  let riggedPlayer = null;
  (async () => {
    try {
      const loaded = await loadTownPlayer();
      if (!loaded?.group) return;
      riggedPlayer = loaded;
      avatarAnchor.remove(scaleProxy);
      scaleProxyGeo.dispose();
      avatarAnchor.add(loaded.group);

      if (loaded.backSocket) {
        const sword = await loadSmartGlb('weapon_straight_sword.glb', {
          targetHeight: 1.18,
          role: 'weapon_sword',
          enableAutoRig: false
        });
        if (sword?.group) {
          sword.group.position.set(0.06, -0.04, -0.09);
          sword.group.rotation.set(0.22, 0.12, -2.48);
          loaded.backSocket.add(sword.group);
        }
      }
    } catch (err) {
      console.warn('[F090 Player] Kept 1.74m scale proxy:', err);
    }
  })();

  // 四態鏡頭：'explore' | 'freefly' | 'orbit' | 'cinematic'
  let mode = 'explore';

  // --- explore 狀態 ---
  let camYaw = Math.PI;
  let camPitch = 0.16;
  let camDist = 5.4;

  // --- freefly 高速自由飛行狀態 ---
  const flyPos = new THREE.Vector3(0, 68, 760);
  const flyVel = new THREE.Vector3();
  let flyYaw = Math.PI;
  let flyPitch = -0.14;
  let flyBaseSpeed = 120.0; // 預設即為高速巡檢 120 m/s（滾輪可無級調 25~520 m/s，Shift 瞬間 ×2.6 極速！）

  // --- orbit 全島自由觀察（沙盤環繞）狀態 ---
  const orbitTarget = new THREE.Vector3(0, 28, 220);
  const orbitTargetGoal = new THREE.Vector3(0, 28, 220);
  let orbitAzimuth = 0.0;      // 0 = 在焦點正南方 (+Z) 望向北方 (-Z)
  let orbitPolar = 1.18;       // 與 +Y 夾角（0.08 正頂俯視 ~ 2.75 仰望頭頂巨鐘與底盤）
  let orbitRadius = 860.0;
  let orbitRadiusGoal = 860.0;

  // --- cinematic 機位狀態 ---
  const cineTarget = new THREE.Vector3();
  let activeConceptView = null;

  // 輸入事件追蹤
  const keys = new Set();
  let dragging = false;
  let dragButton = 0; // 0=左鍵, 1=中鍵, 2=右鍵
  let lastPointerX = 0;
  let lastPointerY = 0;

  function isUiTyping(e) {
    const tag = e.target?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  window.addEventListener('keydown', (e) => {
    if (isUiTyping(e)) return;
    keys.add(e.code);

    if (e.code === 'Space' && mode === 'explore' && onGround) {
      playerVel.y = 7.8;
      onGround = false;
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    dragging = false;
  });

  domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    dragging = true;
    dragButton = e.button;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    domElement.setPointerCapture?.(e.pointerId);
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    const sens = 0.0044;
    if (mode === 'explore') {
      camYaw -= dx * sens;
      camPitch = THREE.MathUtils.clamp(camPitch - dy * sens, -0.78, 1.15);
    } else if (mode === 'orbit') {
      const isPan = dragButton === 2 || dragButton === 1 || e.shiftKey;
      if (isPan) {
        // 依距離自適應高速平移焦點：近看精細、遠看秒掃全島
        const panScale = Math.max(0.08, orbitRadius * 0.00145);
        const right = new THREE.Vector3(Math.cos(orbitAzimuth), 0, -Math.sin(orbitAzimuth));
        const forward = new THREE.Vector3(-Math.sin(orbitAzimuth), 0, -Math.cos(orbitAzimuth));
        orbitTargetGoal.addScaledVector(right, -dx * panScale);
        orbitTargetGoal.addScaledVector(forward, dy * panScale);
      } else {
        orbitAzimuth -= dx * sens * 1.15;
        orbitPolar = THREE.MathUtils.clamp(orbitPolar - dy * sens * 1.15, 0.06, 2.85);
      }
    } else {
      if (mode === 'cinematic') {
        syncFlyFromCamera();
        mode = 'freefly';
        activeConceptView = null;
      }
      if (dragButton === 1) {
        // 中鍵側移/升降
        const lookDir = getFlyLookDir();
        const right = new THREE.Vector3(-lookDir.z, 0, lookDir.x).normalize();
        const panStep = flyBaseSpeed * 0.012;
        flyPos.addScaledVector(right, -dx * panStep);
        flyPos.y += dy * panStep;
      } else {
        flyYaw -= dx * sens;
        flyPitch = THREE.MathUtils.clamp(flyPitch - dy * sens, -1.48, 1.48);
      }
    }
  });

  window.addEventListener('pointerup', (e) => {
    dragging = false;
    domElement.releasePointerCapture?.(e.pointerId);
  });

  domElement.addEventListener('contextmenu', (e) => e.preventDefault());

  // 雙擊畫面任意處：在「自由觀察」模式下直接以射線定位焦點飛移過去（指哪看哪！）
  const _raycaster = new THREE.Raycaster();
  const _ndc = new THREE.Vector2();
  domElement.addEventListener('dblclick', (e) => {
    if (mode !== 'orbit') return;
    const rect = domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, camera);

    const hitPos = collisionWorld.raycastWorld?.(_raycaster.ray);
    if (hitPos) {
      orbitTargetGoal.copy(hitPos);
      orbitRadiusGoal = THREE.MathUtils.clamp(orbitRadiusGoal * 0.55, 24, 320);
    }
  });

  domElement.addEventListener(
    'wheel',
    (e) => {
      if (mode === 'explore') {
        camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.0055, 2.0, 22.0);
      } else if (mode === 'orbit') {
        // 對數比例無級極速縮放：近可達 8m 看建築細節，遠可達 2200m 一覽全盤與四層萬家燈海
        const zoomFactor = Math.exp(e.deltaY * 0.0014);
        orbitRadiusGoal = THREE.MathUtils.clamp(orbitRadiusGoal * zoomFactor, 8.0, 2200.0);
      } else if (mode === 'freefly') {
        // 飛行模式下滾輪直接調節基礎飛行速度（25 m/s ~ 520 m/s），高速巡島極度順手！
        const speedFactor = Math.exp(-e.deltaY * 0.0012);
        flyBaseSpeed = THREE.MathUtils.clamp(flyBaseSpeed * speedFactor, 25.0, 520.0);
      }
    },
    { passive: true }
  );

  function getFlyLookDir() {
    return new THREE.Vector3(
      Math.sin(flyYaw) * Math.cos(flyPitch),
      Math.sin(flyPitch),
      Math.cos(flyYaw) * Math.cos(flyPitch)
    ).normalize();
  }

  function syncFlyFromCamera() {
    flyPos.copy(camera.position);
    flyVel.set(0, 0, 0);
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    flyYaw = Math.atan2(dir.x, dir.z);
    flyPitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.99, 0.99));
  }

  function syncOrbitFromCurrentView() {
    // 若是從主角漫步切換，以主角前方或全島山城為起點拉高展開；若從飛行切換，以視線前方為焦點
    if (mode === 'explore') {
      orbitTarget.set(playerPos.x, playerPos.y + 12, playerPos.z - 60);
      orbitTargetGoal.copy(orbitTarget);
      orbitAzimuth = 0.0;
      orbitPolar = 1.08;
      orbitRadius = 380.0;
      orbitRadiusGoal = 380.0;
    } else if (mode === 'cinematic') {
      orbitTarget.copy(cineTarget);
      orbitTargetGoal.copy(cineTarget);
      const offset = camera.position.clone().sub(orbitTarget);
      orbitRadius = THREE.MathUtils.clamp(offset.length(), 20, 2000);
      orbitRadiusGoal = orbitRadius;
      orbitAzimuth = Math.atan2(offset.x, offset.z);
      orbitPolar = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(offset.y / orbitRadius, -0.99, 0.99)), 0.08, 2.8);
    } else {
      const dir = getFlyLookDir();
      const focusDist = THREE.MathUtils.clamp(Math.abs(flyPos.y) * 2.2 + 120, 80, 720);
      orbitTarget.copy(flyPos).addScaledVector(dir, focusDist);
      orbitTarget.y = THREE.MathUtils.clamp(orbitTarget.y, -20, 220);
      orbitTargetGoal.copy(orbitTarget);
      const offset = flyPos.clone().sub(orbitTarget);
      orbitRadius = THREE.MathUtils.clamp(offset.length(), 25, 2000);
      orbitRadiusGoal = orbitRadius;
      orbitAzimuth = Math.atan2(offset.x, offset.z);
      orbitPolar = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(offset.y / orbitRadius, -0.99, 0.99)), 0.08, 2.8);
    }
  }

  function setMode(nextMode) {
    if (nextMode === mode) return mode;

    if (nextMode === 'freefly') {
      syncFlyFromCamera();
      // 若剛從主角頭頂低處切起飛，順勢微抬高度 12m 方便立刻起飛巡視
      if (mode === 'explore') {
        flyPos.y += 12.0;
      }
      camera.fov = 60;
      camera.updateProjectionMatrix();
      activeConceptView = null;
    } else if (nextMode === 'orbit') {
      syncOrbitFromCurrentView();
      camera.fov = 52;
      camera.updateProjectionMatrix();
      activeConceptView = null;
    } else if (nextMode === 'explore') {
      camera.fov = 54;
      camera.updateProjectionMatrix();
      activeConceptView = null;
    }

    mode = nextMode;
    return mode;
  }

  /** [V] 鍵依序循環三種巡檢視角：主角漫步 -> 高速自由飛行 -> 全島自由觀察 */
  function cycleMode() {
    if (mode === 'explore') return setMode('freefly');
    if (mode === 'freefly') return setMode('orbit');
    return setMode('explore');
  }

  /** 快速切換飛行速度檔位（80 精細巡航 / 160 高速巡島 / 360 音速橫貫） */
  function cycleFlySpeed() {
    if (flyBaseSpeed < 110) flyBaseSpeed = 160;
    else if (flyBaseSpeed < 240) flyBaseSpeed = 360;
    else flyBaseSpeed = 75;
    return flyBaseSpeed;
  }

  /** 重置自由觀察焦點至整座第 90 層圓盤宏觀中心 */
  function focusWholeIslandOrbit() {
    mode = 'orbit';
    activeConceptView = null;
    orbitTargetGoal.set(0, 35, 110);
    orbitRadiusGoal = 1120.0;
    orbitAzimuth = 0.0;
    orbitPolar = 1.24;
    camera.fov = 52;
    camera.updateProjectionMatrix();
  }

  function applyConceptView(viewSpec) {
    activeConceptView = viewSpec;
    mode = 'cinematic';
    camera.position.set(...viewSpec.pos);
    cineTarget.set(...viewSpec.target);
    camera.fov = viewSpec.fov || 52;
    camera.updateProjectionMatrix();
    camera.lookAt(cineTarget);
    syncFlyFromCamera();
  }

  function teleportTo(tp) {
    const floorY = collisionWorld.sampleFloorY(tp.x, tp.z, 65);
    playerPos.set(tp.x, floorY + 0.12, tp.z);
    playerVel.set(0, 0, 0);
    playerYaw = tp.yaw ?? Math.PI;
    camYaw = playerYaw;
    camPitch = 0.12;
    avatarAnchor.position.copy(playerPos);
    avatarAnchor.rotation.y = playerYaw;
    setMode('explore');
  }

  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _pivot = new THREE.Vector3();
  const _idealCam = new THREE.Vector3();
  const _wishVel = new THREE.Vector3();

  function update(dt, elapsed) {
    const moveFwd =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const moveSide =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const moveUp =
      (keys.has('KeyE') || keys.has('Space') ? 1 : 0) -
      (keys.has('KeyQ') || keys.has('KeyC') ? 1 : 0);
    const isSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const isUltraFast = keys.has('AltLeft') || keys.has('AltRight');

    const zone = querySubZone(playerPos.x, playerPos.z);

    if (mode === 'explore') {
      _fwd.set(Math.sin(camYaw), 0, Math.cos(camYaw)).normalize();
      _right.set(-_fwd.z, 0, _fwd.x);

      const inputLen = Math.hypot(moveFwd, moveSide);
      const maxSpeed = isUltraFast ? 24.0 : isSprint ? 10.2 : 4.8;
      const targetVx = inputLen > 0.01 ? ((_fwd.x * moveFwd + _right.x * moveSide) / inputLen) * maxSpeed : 0;
      const targetVz = inputLen > 0.01 ? ((_fwd.z * moveFwd + _right.z * moveSide) / inputLen) * maxSpeed : 0;

      const accel = (zone.friction || 0.72) * 18.5;
      const lerpFactor = Math.min(1, accel * dt);
      playerVel.x += (targetVx - playerVel.x) * lerpFactor;
      playerVel.z += (targetVz - playerVel.z) * lerpFactor;

      const prevX = playerPos.x;
      const prevZ = playerPos.z;
      const colRes = collisionWorld.movePlayerCapsule(playerPos, playerVel, dt);
      onGround = colRes.onGround;

      const stepDist = Math.hypot(playerPos.x - prevX, playerPos.z - prevZ);
      totalDistanceWalkedM += stepDist;

      const horizSpeed = Math.hypot(playerVel.x, playerVel.z);
      if (horizSpeed > 0.18) {
        const targetYaw = Math.atan2(playerVel.x, playerVel.z);
        let diff = targetYaw - playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerYaw += diff * Math.min(1, 14.0 * dt);
        const prevStepBucket = Math.floor(walkPhase / Math.PI);
        walkPhase += stepDist * 2.35;
        const nextStepBucket = Math.floor(walkPhase / Math.PI);
        if (onGround && onFootstep && nextStepBucket > prevStepBucket) {
          onFootstep(sampleSurfaceType(playerPos.x, playerPos.z), isSprint);
        }
      }

      let turnDelta = playerYaw - prevYaw;
      while (turnDelta > Math.PI) turnDelta -= Math.PI * 2;
      while (turnDelta < -Math.PI) turnDelta += Math.PI * 2;
      const turnBank = THREE.MathUtils.clamp((turnDelta / Math.max(dt, 0.001)) * 0.15, -1, 1);
      prevYaw = playerYaw;

      avatarAnchor.position.copy(playerPos);
      avatarAnchor.rotation.y = playerYaw;

      if (riggedPlayer?.updatePose) {
        riggedPlayer.updatePose({
          speed: horizSpeed / 5.2,
          time: elapsed,
          walkPhase,
          turnBank
        });
      }

      _pivot.set(playerPos.x, playerPos.y + METRICS.eyeHeightM, playerPos.z);
      const cosP = Math.cos(camPitch);
      _idealCam.set(
        _pivot.x - Math.sin(camYaw) * cosP * camDist,
        _pivot.y + Math.sin(-camPitch) * camDist + 0.35,
        _pivot.z - Math.cos(camYaw) * cosP * camDist
      );
      const safeCam = collisionWorld.resolveCameraOcclusion(_pivot, _idealCam, 0.85);
      camera.position.lerp(safeCam, Math.min(1, 22 * dt));
      camera.lookAt(_pivot.x, _pivot.y + 0.15, _pivot.z);
    } else if (mode === 'orbit') {
      // 全島自由觀察（360° 沙盤環繞 + WASD/QE 高速焦點移動 + 平滑阻尼）
      const panSpeed = Math.max(60, orbitRadius * 0.55) * (isSprint ? 2.4 : 1.0);
      if (moveFwd !== 0 || moveSide !== 0 || moveUp !== 0) {
        const forward = new THREE.Vector3(-Math.sin(orbitAzimuth), 0, -Math.cos(orbitAzimuth));
        const right = new THREE.Vector3(Math.cos(orbitAzimuth), 0, -Math.sin(orbitAzimuth));
        orbitTargetGoal.addScaledVector(forward, moveFwd * panSpeed * dt);
        orbitTargetGoal.addScaledVector(right, moveSide * panSpeed * dt);
        orbitTargetGoal.y = THREE.MathUtils.clamp(orbitTargetGoal.y + moveUp * panSpeed * 0.65 * dt, -350, 320);
      }

      const damp = Math.min(1, 11.5 * dt);
      orbitTarget.lerp(orbitTargetGoal, damp);
      orbitRadius += (orbitRadiusGoal - orbitRadius) * damp;

      const sinP = Math.sin(orbitPolar);
      camera.position.set(
        orbitTarget.x + Math.sin(orbitAzimuth) * sinP * orbitRadius,
        orbitTarget.y + Math.cos(orbitPolar) * orbitRadius,
        orbitTarget.z + Math.cos(orbitAzimuth) * sinP * orbitRadius
      );
      camera.lookAt(orbitTarget);

      if (riggedPlayer?.updatePose) {
        riggedPlayer.updatePose({ speed: 0, time: elapsed, walkPhase: 0, turnBank: 0 });
      }
    } else {
      // cinematic 鎖定機位按移動鍵自動無縫切入高速自由飛行！
      if (mode === 'cinematic' && (moveFwd !== 0 || moveSide !== 0 || moveUp !== 0)) {
        syncFlyFromCamera();
        mode = 'freefly';
        activeConceptView = null;
      }

      if (mode === 'freefly') {
        const boost = isUltraFast ? 3.5 : isSprint ? 2.6 : 1.0;
        const speed = flyBaseSpeed * boost;
        const lookDir = getFlyLookDir();
        const sideDir = new THREE.Vector3(-lookDir.z, 0, lookDir.x).normalize();

        _wishVel.set(0, 0, 0);
        _wishVel.addScaledVector(lookDir, moveFwd);
        _wishVel.addScaledVector(sideDir, moveSide);
        _wishVel.y += moveUp * 0.85;
        if (_wishVel.lengthSq() > 1e-4) {
          _wishVel.normalize().multiplyScalar(speed);
        }

        // 絲滑慣性加速與收煞（高速飛行不突兀抖動）
        flyVel.lerp(_wishVel, Math.min(1, 10.5 * dt));
        flyPos.addScaledVector(flyVel, dt);

        // 城盤內（r < 735m）防穿地護欄：低頭按 W 直衝時貼地滑行不穿入地底
        if (Math.hypot(flyPos.x, flyPos.z) < 735) {
          const minFlyY = getTerrainHeight(flyPos.x, flyPos.z) + 1.2;
          if (flyPos.y < minFlyY) {
            flyPos.y = minFlyY;
            if (flyVel.y < 0) flyVel.y = 0;
          }
        }

        camera.position.copy(flyPos);
        camera.lookAt(flyPos.x + lookDir.x * 20, flyPos.y + lookDir.y * 20, flyPos.z + lookDir.z * 20);
      }

      if (riggedPlayer?.updatePose) {
        riggedPlayer.updatePose({ speed: 0, time: elapsed, walkPhase: 0, turnBank: 0 });
      }
    }

    const focusPos = mode === 'explore' ? playerPos : mode === 'orbit' ? orbitTarget : camera.position;
    const activeZone = querySubZone(focusPos.x, focusPos.z);

    return {
      mode,
      playerPos,
      cameraPos: camera.position,
      focusPos,
      zone: activeZone,
      totalDistanceWalkedM,
      activeConceptView,
      flySpeedCurrent: Math.round(flyBaseSpeed * (isSprint ? 2.6 : 1.0)),
      flyBaseSpeed: Math.round(flyBaseSpeed),
      orbitRadius: Math.round(orbitRadius)
    };
  }

  /** 當非同步 GLB 碰撞殼載入並重建全城 BVH 後，自動確保角色安全站於最新地表／石壇頂面之上，絕不被新載入模型罩住卡死！ */
  function snapPlayerAboveFloor() {
    if (!collisionWorld?.sampleFloorY) return;
    const topY = collisionWorld.sampleFloorY(playerPos.x, playerPos.z, playerPos.y + 4.5);
    if (Number.isFinite(topY) && topY > playerPos.y + 0.05 && topY <= playerPos.y + 4.4) {
      playerPos.y = topY + 0.08;
      playerVel.y = 0;
      onGround = true;
      avatarAnchor.position.copy(playerPos);
    }
  }

  return {
    update,
    setMode,
    cycleMode,
    cycleFlySpeed,
    focusWholeIslandOrbit,
    toggleFreeFly: cycleMode,
    applyConceptView,
    teleportTo,
    snapPlayerAboveFloor,
    getMode: () => mode,
    getFlyBaseSpeed: () => Math.round(flyBaseSpeed),
    getPlayerPos: () => playerPos,
    getActiveConceptView: () => activeConceptView
  };
}
