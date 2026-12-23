import * as T from '../floor-041/three.module.min.js';
import { createProceduralTextures } from './textures.js';
import { createGlassTidePipeline } from './lighting.js';
import { buildGlassTideCitadel } from './citadel.js';
import { createMirrorLake } from './lake.js';
import { createFloor058NPCs, createPlayerAvatar } from './npcs.js';
import { createFloor058Audio } from './audio.js';

export function startFloor058() {
  const $ = (s) => document.querySelector(s);
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 540);

  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    $('#err').textContent = '無法啟動 WebGL 2，請開啟瀏覽器硬體加速後重新載入。';
    throw e;
  }
  document.body.prepend(renderer.domElement);

  const resize = () => {
    cam.aspect = innerWidth / innerHeight;
    cam.fov = cam.aspect < 1 ? 76 : 62;
    cam.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.55, devicePixelRatio, 2000 / innerWidth));
    renderer.setSize(innerWidth, innerHeight);
  };
  resize();
  window.addEventListener('resize', resize);

  // 3072x3072 static PCFSoftShadowMap (manual update only on time/tide change)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const hemi = new T.HemisphereLight(0xdcecff, 0xa8acb2, 1.05);
  const sun = new T.DirectionalLight(0xf6f9ff, 2.75);
  sun.position.set(-34, 48, 32);
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, near: 1, far: 160 });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.0002;
  scene.add(hemi, sun);
  scene.fog = new T.FogExp2(0xb8cfe5, 0.0042);
  scene.background = new T.Color(0xaec8e4);

  const textures = createProceduralTextures(T);

  // InstancedMesh batch collector
  const cube = new T.BoxGeometry();
  const sphere = new T.SphereGeometry(1, 12, 9);
  const cylinder = new T.CylinderGeometry(1, 1, 1, 16);
  const batches = new Map();
  const dummy = new T.Object3D();

  function pushInstance(g, c, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(rx, ry, rz);
    dummy.updateMatrix();
    if (!batches.has(g)) batches.set(g, []);
    batches.get(g).push([dummy.matrix.clone(), new T.Color(c)]);
  }
  const box = (...a) => pushInstance(cube, ...a);
  const ball = (...a) => pushInstance(sphere, ...a);
  const cyl = (x, y, z, rad, h, c) => pushInstance(cylinder, c, x, y, z, rad, h, rad);

  const twilight = { value: 0.0 };
  const citadel = buildGlassTideCitadel({ T, scene, box, cyl, ball, twilight, textures });

  // Finalize InstancedMesh batches with computeBoundingSphere()
  const batchMat = new T.MeshStandardMaterial({
    normalMap: textures.stoneNormal,
    roughnessMap: textures.stoneRoughness,
    roughness: 0.78,
    metalness: 0.08,
  });
  for (const [geo, list] of batches.entries()) {
    const inst = new T.InstancedMesh(geo, batchMat, list.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach(([mat, col], idx) => {
      inst.setMatrixAt(idx, mat);
      inst.setColorAt(idx, col);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  }

  const lake = createMirrorLake(T, scene, renderer, cam, textures.noiseField);
  const npcs = createFloor058NPCs(T, scene);
  const playerAvatar = createPlayerAvatar(T, scene);
  const audio = createFloor058Audio();
  const pipeline = createGlassTidePipeline(T, renderer, cam, twilight);

  // Hero spawn: eye-height (1.58m above Y=1.2m terrace) in North Tide Temple safe-zone forecourt
  const playerPos = new T.Vector3(0, 2.78, -10.5);
  const velocity = new T.Vector3();
  let yaw = 0;
  let pitch = -0.02;
  let tideMode = 'ebb';
  let tokenObtained = false;
  let beamLocked = false;
  let valveCalibrated = false;

  function updateUnlockHUD() {
    const s1 = tokenObtained ? '✓' : '待';
    const s2 = beamLocked ? '✓' : '待';
    const s3 = valveCalibrated ? '✓' : '待';
    const done = tokenObtained && beamLocked && valveCalibrated;
    $('#status-unlock').textContent = done
      ? '沉沒鏡廳已解鎖：南側水下石階顯露！'
      : `解鎖進度：1.拍賣信物[${s1}] · 2.燈塔鎖心[${s2}] · 3.鐘樓退潮[${s3}]`;
  }

  function toggleValveCalibration() {
    valveCalibrated = !valveCalibrated;
    $('#btn-valve').classList.toggle('active', valveCalibrated);
    $('#status-valve').textContent = valveCalibrated ? '鐘樓閥門：已校準 (D大調純五度)' : '鐘樓閥門：失調';
    audio.setState({ calibrated: valveCalibrated, flood: tideMode === 'flood' });
    audio.playCalibrateChime();
    if (tideMode === 'flood') {
      $('#status-tide').textContent = `漲潮濃霧 (${valveCalibrated ? '1.1' : '2.0'}m)`;
    }
    updateUnlockHUD();
  }

  let thirdPerson = false;
  // Input & camera drag
  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'KeyV') {
      thirdPerson = !thirdPerson;
      playerAvatar.setVisible(thirdPerson);
    }
    if (e.code === 'KeyE') {
      const distToken = Math.hypot(playerPos.x - citadel.tokenPos.x, playerPos.z - citadel.tokenPos.z);
      const distLight = Math.hypot(playerPos.x - citadel.lighthousePos.x, playerPos.z - citadel.lighthousePos.z);
      const distValve = Math.hypot(playerPos.x - citadel.valvePos.x, playerPos.z - citadel.valvePos.z);
      if (distToken < 3.5 && !tokenObtained) {
        tokenObtained = true;
        audio.playCalibrateChime();
        updateUnlockHUD();
        return;
      }
      if (distLight < 3.5 && tokenObtained && !beamLocked) {
        beamLocked = true;
        audio.playCalibrateChime();
        updateUnlockHUD();
        return;
      }
      if (distValve < 3.5) {
        toggleValveCalibration();
        return;
      }
      const target = npcs.findNearest(playerPos);
      if (target) {
        $('#dlg-name').textContent = target.name;
        $('#dlg-text').textContent = target.dialog;
        $('#hud-dialog').classList.add('show');
      }
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });
  window.addEventListener('pointerup', () => (dragging = false));
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    yaw -= (e.clientX - lastX) * 0.004;
    pitch = Math.max(-0.85, Math.min(0.85, pitch - (e.clientY - lastY) * 0.004));
    lastX = e.clientX;
    lastY = e.clientY;
  });

  // HUD controls
  document.querySelectorAll('[data-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-time]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const mode = btn.dataset.time;
      if (mode === 'noon') {
        twilight.value = 0.0;
        sun.color.setHex(0xf6f9ff);
        sun.intensity = 2.75;
        sun.position.set(-34, 48, 32);
        scene.background.setHex(0xaec8e4);
        scene.fog.color.setHex(0xb8cfe5);
        $('#status-time').textContent = '正午 6400K';
      } else if (mode === 'dusk') {
        twilight.value = 0.65;
        sun.color.setHex(0xffb478);
        sun.intensity = 1.9;
        sun.position.set(-55, 16, 25);
        scene.background.setHex(0x6d5a6e);
        scene.fog.color.setHex(0x886c74);
        $('#status-time').textContent = '黃昏 3200K';
      } else {
        twilight.value = 1.0;
        sun.color.setHex(0x7fa2c9);
        sun.intensity = 0.65;
        sun.position.set(28, 36, -24);
        scene.background.setHex(0x141b26);
        scene.fog.color.setHex(0x1a2433);
        $('#status-time').textContent = '星夜';
      }
      renderer.shadowMap.needsUpdate = true;
    });
  });

  document.querySelectorAll('[data-tide]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-tide]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      tideMode = btn.dataset.tide;
      audio.setState({ calibrated: valveCalibrated, flood: tideMode === 'flood' });
      const mistH = valveCalibrated ? 1.1 : 2.0;
      $('#status-tide').textContent =
        tideMode === 'ebb' ? '退潮無霧 (0.20m)' : `漲潮濃霧 (${mistH.toFixed(1)}m)`;
      renderer.shadowMap.needsUpdate = true;
    });
  });

  $('#btn-valve').addEventListener('click', toggleValveCalibration);

  $('#btn-audio').addEventListener('click', () => {
    const on = audio.toggle();
    $('#btn-audio').classList.toggle('active', on);
    $('#btn-audio').textContent = on ? '空間聲景：開啟' : '開啟空間聲景';
  });

  let prev = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - prev) / 1000);
    const t = now / 1000;
    prev = now;

    // Movement with 0.40m wet-stone slide inertia during flood tide
    const forward = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const move = new T.Vector3();
    if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(forward);
    if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(forward);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);
    if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);

    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 9.2 : 5.4;
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(speed);
      velocity.lerp(move, tideMode === 'flood' ? 0.14 : 0.35);
    } else {
      const damping = tideMode === 'flood' ? 0.88 : 0.72;
      velocity.multiplyScalar(damping);
      if ($('#hud-dialog').classList.contains('show') && !npcs.findNearest(playerPos)) {
        $('#hud-dialog').classList.remove('show');
      }
    }
    playerPos.addScaledVector(velocity, dt);
    citadel.resolveCollision(playerPos, 0.48);

    // Smooth step-climbing ground height
    const targetY = citadel.getFloorHeight(playerPos.x, playerPos.z) + 1.58;
    playerPos.y += (targetY - playerPos.y) * Math.min(1, dt * 12);

    // Camera positioning with Third-Person Spring-Arm Anti-Clipping
    if (thirdPerson) {
      const camOffset = new T.Vector3(Math.sin(yaw) * 3.8 * Math.cos(pitch), 0.7 - Math.sin(pitch) * 2.2, Math.cos(yaw) * 3.8 * Math.cos(pitch));
      const desiredCam = playerPos.clone().add(camOffset);
      desiredCam.y = Math.max(citadel.getFloorHeight(desiredCam.x, desiredCam.z) + 0.45, desiredCam.y);
      citadel.resolveCollision(desiredCam, 0.35);
      cam.position.copy(desiredCam);
      cam.lookAt(playerPos.x, playerPos.y + 0.1, playerPos.z);
    } else {
      cam.position.copy(playerPos);
      cam.rotation.order = 'YXZ';
      cam.rotation.y = yaw;
      cam.rotation.x = pitch;
    }

    const speedMag = velocity.length();
    playerAvatar.update(t, playerPos, yaw, speedMag);

    const distToken = Math.hypot(playerPos.x - citadel.tokenPos.x, playerPos.z - citadel.tokenPos.z);
    const distLight = Math.hypot(playerPos.x - citadel.lighthousePos.x, playerPos.z - citadel.lighthousePos.z);
    const distValve = Math.hypot(playerPos.x - citadel.valvePos.x, playerPos.z - citadel.valvePos.z);
    const nearNpc = npcs.findNearest(playerPos);
    if (distToken < 3.5 && !tokenObtained) {
      $('#interact-prompt').textContent = '按 [E] 取得《潮汐調律信物》（步驟 1）';
      $('#interact-prompt').classList.add('show');
    } else if (distLight < 3.5 && !beamLocked) {
      $('#interact-prompt').textContent = tokenObtained
        ? '按 [E] 轉動燈塔光束鎖定湖心（步驟 2）'
        : '需先於拍賣行取得《潮汐調律信物》';
      $('#interact-prompt').classList.add('show');
    } else if (distValve < 3.5) {
      $('#interact-prompt').textContent = '按 [E] 操作鐘樓排水閥門退潮降霧（步驟 3）';
      $('#interact-prompt').classList.add('show');
    } else if (nearNpc) {
      $('#interact-prompt').textContent = `按 [E] 與 ${nearNpc.name} 對話`;
      $('#interact-prompt').classList.add('show');
    } else {
      $('#interact-prompt').classList.remove('show');
    }

    citadel.update(t, dt, { tokenObtained, beamLocked, calibrated: valveCalibrated, dusk: twilight.value });
    npcs.update(t, playerPos);
    audio.updateSpatial(dt, playerPos, speedMag);

    const unlocked = tokenObtained && beamLocked && valveCalibrated;
    const tideLevel = unlocked ? -0.35 : (tideMode === 'flood' ? 1.55 : 0.25);
    const mistHeight = valveCalibrated ? 1.1 : 2.0;
    lake.update(dt, tideLevel, mistHeight, twilight.value);
    lake.renderReflections(scene, cam);
    pipeline.render(scene, cam);
  }
  requestAnimationFrame(animate);
}
