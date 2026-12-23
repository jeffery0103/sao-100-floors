/**
 * 第 90 層《蒼穹迴廊》— Phase 2 城鎮環境路人與巡邏守衛自動漫步模組（零劇情綁定・一鍵開關）
 *
 * 設計重點：
 * 1. 100% 複用主倉共用角色模型（../../shared/models/npcs/*.glb）與自動綁骨器（../../shared/models/rig-loader.js），
 *    對 docs/demos/floor-090/ 增加 0 KB 二進位體積！
 * 2. 絕不綁死任何未定案 NPC 名字或任務對白，純粹為三大廣場、主幹道與白鋼鑄鐘坊注入真實生活與巡邏生氣。
 * 3. 每幀透過 collisionWorld.sampleFloorY / getTerrainHeight 貼合石板斜坡與階梯，絕不浮空或陷入積雪。
 * 4. 內建 165m 視距剔除、0 新增 PointLight、支援 [P] 熱鍵或按鈕即時開關（localStorage 記憶於 f090.ambient.life.v1），
 *    並提供完整 dispose() 卸載接口（相容未來全塔主程式殼層）。
 */

import * as THREE from 'three';
import { loadModelFromUrl } from '../../shared/models/rig-loader.js';
import { mapToWorld } from '../config/world-data.js';
import { getTerrainHeight } from '../engine/terrain-collision.js';

const STORAGE_KEY = 'f090.ambient.life.v1';
const CULL_DIST_SQ = 165.0 * 165.0;
const SHARED_NPC_DIR = '../../shared/models/npcs/';

/**
 * 7 條沿守燈廊真實廣場與主街鋪設的環境巡邏／漫步路線（座標採 map.yaml 平面 X/Y，自動經 mapToWorld 轉為 Three.js X/Z）
 */
const AMBIENT_ROUTES = [
  {
    id: 'south-plaza-sentry',
    file: 'npc_town_gate_guard.glb',
    heightM: 1.78,
    speedMps: 1.25,
    pauseSec: 2.8,
    waypointsMap: [
      [-14, -676], [14, -676], [18, -696], [-18, -696]
    ]
  },
  {
    id: 'overlook-colonnade-watcher',
    file: 'npc_intel_ranger.glb',
    heightM: 1.72,
    speedMps: 1.15,
    pauseSec: 4.0,
    waypointsMap: [
      [-24, -762], [0, -770], [24, -762], [0, -756]
    ]
  },
  {
    id: 'west-market-browser',
    file: 'npc_potion_crystal_merchant.glb',
    heightM: 1.68,
    speedMps: 1.10,
    pauseSec: 3.5,
    waypointsMap: [
      [-176, -572], [-204, -576], [-200, -596], [-174, -590]
    ]
  },
  {
    id: 'starfire-avenue-stroller',
    file: 'npc_assault_light_knight.glb',
    heightM: 1.76,
    speedMps: 1.38,
    pauseSec: 2.2,
    waypointsMap: [
      [18, -654], [48, -622], [44, -584], [14, -618]
    ]
  },
  {
    id: 'foundry-forecourt-artisan',
    file: 'npc_female_blacksmith_classic.glb',
    heightM: 1.67,
    speedMps: 1.08,
    pauseSec: 4.2,
    waypointsMap: [
      [144, -534], [156, -546], [142, -552], [134, -540]
    ]
  },
  {
    id: 'north-oath-plaza-patrol-a',
    file: 'npc_kob_shield_guard.glb',
    heightM: 1.82,
    speedMps: 1.32,
    pauseSec: 2.6,
    waypointsMap: [
      [-22, -372], [-18, -334], [18, -334], [22, -372]
    ]
  },
  {
    id: 'conclave-to-clocktower-envoy',
    file: 'npc_town_gate_guard.glb',
    heightM: 1.77,
    speedMps: 1.30,
    pauseSec: 3.0,
    waypointsMap: [
      [-6, -512], [6, -478], [-4, -454], [-12, -486]
    ]
  }
];

function shortestAngleDelta(fromRad, toRad) {
  let d = (toRad - fromRad) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createTownAmbientLife(worldRoot, collisionWorld, { defaultEnabled = true, bindHotkeyP = true } = {}) {
  let enabled = defaultEnabled;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === '0') enabled = false;
    else if (raw === '1') enabled = true;
  } catch {}

  const group = new THREE.Group();
  group.name = 'f090_town_ambient_life';
  group.visible = enabled;
  worldRoot.add(group);

  const agents = [];
  const modelProtoCache = new Map();
  let disposed = false;
  let spawned = false;

  function sampleGroundY(wx, wz, hintY) {
    if (collisionWorld?.sampleFloorY) {
      const y = collisionWorld.sampleFloorY(wx, wz, hintY + 3.8);
      if (Number.isFinite(y)) return y;
    }
    return getTerrainHeight(wx, wz);
  }

  async function ensureSpawned() {
    if (spawned || disposed) return;
    spawned = true;

    for (let i = 0; i < AMBIENT_ROUTES.length; i++) {
      const spec = AMBIENT_ROUTES[i];
      const pts = spec.waypointsMap.map(([mx, my]) => {
        const w = mapToWorld(mx, my, 0);
        const gy = getTerrainHeight(w.x, w.z);
        return new THREE.Vector3(w.x, gy, w.z);
      });

      const url = `${SHARED_NPC_DIR}${spec.file}`;
      const loaded = await loadModelFromUrl(url, {
        targetHeight: spec.heightM,
        role: 'npc',
        enableAutoRig: true
      });
      if (!loaded?.group || disposed) continue;
      modelProtoCache.set(spec.id, loaded);

      const start = pts[0];
      const initY = sampleGroundY(start.x, start.z, start.y);
      loaded.group.position.set(start.x, initY, start.z);
      group.add(loaded.group);

      let mixer = null;
      let walkAction = null;
      let idleAction = null;
      if (!loaded.updatePose && Array.isArray(loaded.animations) && loaded.animations.length > 0) {
        mixer = new THREE.AnimationMixer(loaded.model || loaded.group);
        const walkClip = loaded.animations.find((c) => /walk|run/i.test(c.name)) || loaded.animations[0];
        const idleClip = loaded.animations.find((c) => /idle|stand/i.test(c.name)) || walkClip;
        walkAction = mixer.clipAction(walkClip).play();
        idleAction = idleClip !== walkClip ? mixer.clipAction(idleClip).play() : null;
      }

      agents.push({
        spec,
        root: loaded.group,
        updatePose: loaded.updatePose,
        mixer,
        walkAction,
        idleAction,
        waypoints: pts,
        targetIdx: 1 % pts.length,
        pauseTimer: (i * 0.73) % spec.pauseSec,
        walkPhase: i * 1.37,
        yaw: 0,
        curSpeed: 0
      });
    }
  }

  if (enabled) {
    ensureSpawned();
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    group.visible = enabled;
    try {
      localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
    } catch {}
    if (enabled && !spawned) {
      ensureSpawned();
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function onKeyDown(e) {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'KeyP' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      toggle();
    }
  }

  if (bindHotkeyP && typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown);
  }

  function update(dt, elapsed, cameraPos) {
    if (!enabled || disposed || agents.length === 0) return;

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const pos = a.root.position;

      if (cameraPos) {
        const dxCam = cameraPos.x - pos.x;
        const dyCam = cameraPos.y - pos.y;
        const dzCam = cameraPos.z - pos.z;
        const visible = dxCam * dxCam + dyCam * dyCam + dzCam * dzCam <= CULL_DIST_SQ;
        a.root.visible = visible;
        if (!visible) continue;
      }

      let desiredSpeed = 0;
      let turnBank = 0;

      if (a.pauseTimer > 0) {
        a.pauseTimer -= dt;
      } else {
        const goal = a.waypoints[a.targetIdx];
        const dx = goal.x - pos.x;
        const dz = goal.z - pos.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.65) {
          a.targetIdx = (a.targetIdx + 1) % a.waypoints.length;
          a.pauseTimer = a.spec.pauseSec;
        } else {
          desiredSpeed = a.spec.speedMps;
          const targetYaw = Math.atan2(dx, dz);
          const deltaYaw = shortestAngleDelta(a.yaw, targetYaw);
          const maxTurn = 3.2 * dt;
          const appliedTurn = THREE.MathUtils.clamp(deltaYaw, -maxTurn, maxTurn);
          a.yaw += appliedTurn;
          turnBank = THREE.MathUtils.clamp(deltaYaw, -0.6, 0.6);

          const step = Math.min(dist, desiredSpeed * dt);
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
          const groundY = sampleGroundY(pos.x, pos.z, pos.y);
          pos.y += (groundY - pos.y) * Math.min(1.0, dt * 10.0);
        }
      }

      a.curSpeed += (desiredSpeed - a.curSpeed) * Math.min(1.0, dt * 8.0);
      a.walkPhase += a.curSpeed * dt * 3.4;
      a.root.rotation.y = a.yaw;

      if (a.updatePose) {
        a.updatePose({
          speed: a.curSpeed,
          time: elapsed,
          walkPhase: a.walkPhase,
          turnBank
        });
      } else if (a.mixer) {
        if (a.walkAction && a.idleAction) {
          const w = THREE.MathUtils.smoothstep(a.curSpeed, 0.05, 0.65);
          a.walkAction.setEffectiveWeight(w);
          a.idleAction.setEffectiveWeight(1.0 - w);
        }
        a.mixer.update(dt);
      }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (bindHotkeyP && typeof window !== 'undefined') {
      window.removeEventListener('keydown', onKeyDown);
    }
    for (const a of agents) {
      if (a.mixer) a.mixer.stopAllAction();
      a.root.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose?.();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m?.dispose?.();
        }
      });
    }
    agents.length = 0;
    modelProtoCache.clear();
    worldRoot.remove(group);
  }

  return {
    update,
    setEnabled,
    toggle,
    isEnabled: () => enabled,
    dispose
  };
}
