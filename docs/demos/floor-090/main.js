/**
 * 第 90 層《蒼穹迴廊（Floor 090: Celestial Corridor）》— 3D 實機大世界主啟動器
 *
 * Milestone 1：霜雪冷鋼世界空間三平面 PBR ＆ HDRI 環境反射 × 硬表面冷白鋼巨鐘精雕 × 正南外懸 45m 白大理石燈火觀景長廊
 *
 * 嚴格複用共用模組（零複製）：
 * - ../../shared/link-start-login.js（五感校準潛行開場）
 * - ../floor-001/aincrad-lighting.js（4× MSAA Depth-Aware Contact AO + Quarter-Res Bloom + Filmic）
 * - ../floor-001/textures/pbr/（CC0 1K WebP PBR 貼圖套組與 HDRI）
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { launchLinkStartLogin } from '../../shared/link-start-login.js';
import { createAincradCinemaPipeline } from '../floor-001/aincrad-lighting.js?v=2';
import { FLOOR_META } from './config/world-data.js';
import { createAssetSlotRegistry } from './engine/asset-slots.js';
import { createFloor090PbrMaterials, setupSharedHdriEnvironment } from './engine/pbr-materials.js';
import { setNativeGlbEmissiveMultiplier, spawnGlbClones, updateGlbDistanceCulling, updateGlbShaderTime, waitForAllGlbColliders } from './engine/glb-batch-spawner.js';
import { buildTerrainAndSlabGroup, createBVHCollisionWorld, sampleSurfaceType, setTerrainSculpts } from './engine/terrain-collision.js';
import { createAtmosphereSystem } from './engine/atmosphere.js';
import { createFloor090WinterAudio } from './engine/winter-audio.js';
import { createFloor090BgmPlayer } from './engine/bgm-player.js';
import { buildCeilingAndMegaclock } from './world/ceiling-megaclock.js';
import { buildTownAndCorridors } from './world/town-and-corridors.js';
import { buildHeroSouthOverlook } from './world/hero-south-overlook.js';
import { buildLower89StarlightAbyss } from './world/lower-89-abyss.js';
import { buildOutskirtsAndBoss } from './world/outskirts-and-boss.js';
import { createPlayerAndCameraController } from './gameplay/player-controller.js';
import { createFloor090Hud } from './ui/hud.js';
import { createTownAmbientLife } from './gameplay/town-ambient-life.js';
import { createFloor090LandmarkInspector } from './gameplay/landmark-inspect.js';

async function initFloor090World() {
  // 載入可選純資料微調檔 config/scene-overrides.json（零編輯器耦合，缺檔或空檔時直接略過）
  let sceneOverrides = null;
  try {
    const resp = await fetch('./config/scene-overrides.json', { cache: 'no-store' });
    if (resp.ok) {
      sceneOverrides = await resp.json();
      if (Array.isArray(sceneOverrides?.terrainSculpts) && sceneOverrides.terrainSculpts.length > 0) {
        setTerrainSculpts(sceneOverrides.terrainSculpts);
      }
    }
  } catch {}

  const canvas = document.getElementById('world-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance'
  });

  // 嚴格遵守引擎手冊高分屏頻寬護欄（上限 1.55）
  function applyQualityTier(tier) {
    const cap = tier === 'smooth' ? 1.0 : tier === 'detail' ? 1.55 : 1.35;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = tier !== 'smooth';
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 關閉 autoReset 以便跨多通後處理統計整幀真實 3D Draw Calls 與三角面數
  renderer.info.autoReset = false;
  applyQualityTier('auto');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    54,
    window.innerWidth / window.innerHeight,
    0.25,
    4600
  );

  // 接入共用 4× MSAA Contact AO + Quarter-Res Bloom + Filmic 管線（注意正確簽章）
  let cinemaPipeline = createAincradCinemaPipeline(renderer, camera);
  let useCinemaPipeline = Boolean(cinemaPipeline);

  // 1. 建立可單鍵匯出為 .glb 的純淨世界結構根節點 WorldRoot
  const worldRoot = new THREE.Group();
  worldRoot.name = 'Floor090_CelestialCorridor_WorldRoot';
  scene.add(worldRoot);

  const pbrMats = createFloor090PbrMaterials();
  setupSharedHdriEnvironment(scene, renderer);
  const slotRegistry = createAssetSlotRegistry(pbrMats);

  // 2. 建立平流層天穹、翻湧雲海與向外凸 4 層次萬家燈海
  const atmosphere = createAtmosphereSystem(scene, renderer);

  // 3. 建立全區 PBR 巨構／地標與三級「門口 -> 小路 -> 支巷 -> 主幹道」拓撲，再一次性烘焙進 Ø1,550m 高懸崖地形遮罩！
  const megaclock = buildCeilingAndMegaclock(worldRoot, slotRegistry);
  const town = buildTownAndCorridors(worldRoot, slotRegistry);
  const southOverlook = buildHeroSouthOverlook(worldRoot, slotRegistry);
  const lower89Abyss = buildLower89StarlightAbyss(worldRoot, { scene });
  const outskirts = buildOutskirtsAndBoss(worldRoot, slotRegistry);

  const { group: terrainGroup, topMesh: terrainTopMesh } = buildTerrainAndSlabGroup([
    ...town.roadPaintData,
    ...outskirts.roadPaintData
  ]);
  worldRoot.add(terrainGroup);

  // 套用 config/scene-overrides.json 中的地標位置／朝向／縮放微調與手動放置資產（於烘焙 BVH 之前執行，確保碰撞同步！）
  if (sceneOverrides?.landmarkOverrides) {
    const slotMap = slotRegistry.getSlotGroups();
    for (const [slotId, ov] of Object.entries(sceneOverrides.landmarkOverrides)) {
      const grp = slotMap.get(slotId);
      if (!grp || !ov) continue;
      if (Array.isArray(ov.pos) && ov.pos.length === 3) {
        grp.position.set(ov.pos[0], ov.pos[1], ov.pos[2]);
      }
      if (typeof ov.rotY === 'number') grp.rotation.y = ov.rotY;
      if (typeof ov.scale === 'number' && ov.scale > 0.05) grp.scale.setScalar(ov.scale);
      grp.updateMatrixWorld(true);
    }
  }
  if (Array.isArray(sceneOverrides?.placedAssets) && sceneOverrides.placedAssets.length > 0) {
    const placedGroup = new THREE.Group();
    placedGroup.name = 'f090_custom_placed_assets';
    worldRoot.add(placedGroup);
    for (const item of sceneOverrides.placedAssets) {
      if (!item?.url || !Array.isArray(item.pos)) continue;
      spawnGlbClones(
        placedGroup,
        item.url,
        [{ x: item.pos[0], y: item.pos[1], z: item.pos[2], rotY: item.rotY || 0, scale: item.scale || 1.0 }],
        {
          targetHeight: item.targetHeight || null,
          sinkY: item.sinkY ?? 0.35,
          frostStrength: item.frostStrength ?? 0.16,
          castShadow: false
        }
      );
    }
  }

  const pendingGpuTextures = [];
  const queuedGpuTexSet = new Set();
  function queueAllSceneTexturesForPreupload() {
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'];
    worldRoot.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        for (const k of texKeys) {
          const t = m[k];
          if (t && t.isTexture && !queuedGpuTexSet.has(t)) {
            queuedGpuTexSet.add(t);
            pendingGpuTextures.push(t);
          }
        }
      }
    });
  }

  // 4. 先同步烘焙地形與結構橋樑進入 MeshBVH（零阻塞秒開），待全城 24 棟貼身純幾何 *_col.glb 與實體道具網格載入後自動重建完整 WYSIWYG BVH！
  const collisionWorld = createBVHCollisionWorld();
  const bvhStats = collisionWorld.rebuildBVH(scene, [
    terrainTopMesh,
    ...slotRegistry.getColliderMeshes()
  ]);
  let bvhFullReady = false;
  waitForAllGlbColliders()
    .then((glbCols) => {
      if (!Array.isArray(glbCols) || glbCols.length === 0) {
        bvhFullReady = true;
        return;
      }
      worldRoot.updateMatrixWorld(true);
      const nextStats = collisionWorld.rebuildBVH(scene, [
        terrainTopMesh,
        ...slotRegistry.getColliderMeshes(),
        ...glbCols
      ]);
      Object.assign(bvhStats, nextStats);
      bvhFullReady = true;
      if (typeof controller !== 'undefined' && controller?.snapPlayerAboveFloor) {
        controller.snapPlayerAboveFloor();
      }
      // 360° 全城 Shader 預編譯＋分幀 2K 貼圖靜默預上傳（徹底根治第一次轉視角凍結 5 秒！）
      setTimeout(() => {
        try {
          queueAllSceneTexturesForPreupload();
          const prevVis = [];
          worldRoot.traverse((o) => {
            if ((o.isMesh || o.isInstancedMesh) && !o.visible && o.material?.visible !== false && o.material?.colorWrite !== false) {
              prevVis.push(o);
              o.visible = true;
            }
          });
          renderer.compile(scene, camera);
          for (let i = 0; i < prevVis.length; i++) prevVis[i].visible = false;
        } catch {}
      }, 150);
      if (window.__f090Debug) {
        window.__f090Debug.bvhFullReady = true;
        window.__f090Debug.bvhTriangles = bvhStats.triangleCount;
      }
    })
    .catch((err) => {
      console.warn('[F090] Async GLB collider BVH rebuild failed:', err);
      bvhFullReady = true;
    });

  // 4B. 靜態幾何同材質合批（於 BVH 烘焙後執行，零碰撞/動畫風險）：
  //   1) 將全城數百個零散隱形陰影代理（colorWrite=false, depthWrite=false, castShadow=true）合併為 1 個 Draw Call；
  //   2) 將指定 100% 靜態巨構／城外 proxy 群組內的同材質低面幾何按群組合批，大幅壓低 Draw Calls！
  (function batchStaticSceneMeshes(root) {
    root.updateMatrixWorld(true);
    const ANIM_RE = /pendulum|gear|gondola|wheel|crystal|plaque|flame|orb|lantern|smoke|particle|wind|cloud|sky/i;
    const STATIC_SCOPE_RE = /^(f090_gorge_suspension_bridge|f091_complete_circular_slab_deck|f090_stepped_lower_floors_bastion|f090_250deg_curved_viaduct_and_west_gatehouse|proxy_(meteoric-iron-quarry|starlight-blade-cairn|resonance-gate-\d|gorge-cable-waystation|recruitment-board-wall|pulley-shaft-east|last-camp-before-blade|boss-hundred-blade-pilgrim|north-apothecary-gate|fallen-clockgear-northeast|windbreak-arch-camp|shattered-astrolabe-west|sky-winch-supply-depot|crystal-seam-west))$/;
    const hasAnimatedAncestor = (obj) => {
      let cur = obj;
      while (cur && cur !== root) {
        if (cur.name && (ANIM_RE.test(cur.name) || cur.name.startsWith('clone:') || cur.name.startsWith('inst:') || cur.name.startsWith('lod_'))) return true;
        if (cur.userData && cur.userData._f090Asset) return true;
        cur = cur.parent;
      }
      return false;
    };
    const findStaticScope = (obj) => {
      let cur = obj.parent;
      while (cur && cur !== root) {
        if (cur.name && STATIC_SCOPE_RE.test(cur.name)) return cur;
        cur = cur.parent;
      }
      return null;
    };
    const normalizeGeo = (mesh, invScopeMat) => {
      const src = mesh.geometry;
      if (!src || !src.attributes?.position) return null;
      const g = src.index ? src.toNonIndexed() : src.clone();
      const m = new THREE.Matrix4().multiplyMatrices(invScopeMat, mesh.matrixWorld);
      g.applyMatrix4(m);
      // 保留統一核心屬性以確保 mergeGeometries 穩定成功
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      for (const k of Object.keys(g.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      }
      g.morphAttributes = {};
      g.groups = [];
      return g;
    };

    const groups = new Map();
    const candidates = [];
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
      if (!o.visible || Array.isArray(o.material) || !o.material) return;
      // 確保所有祖先都可見（不誤合併原本被隱藏的碰撞殼）
      let p = o.parent;
      while (p && p !== root) { if (!p.visible) return; p = p.parent; }
      if (hasAnimatedAncestor(o)) return;

      const isShadowProxy = o.material.colorWrite === false && o.material.depthWrite === false && o.castShadow === true;
      const scope = isShadowProxy ? root : findStaticScope(o);
      if (!scope) return;
      candidates.push({ mesh: o, scope, isShadowProxy });
    });

    for (const c of candidates) {
      const mat = c.mesh.material;
      const key = `${c.scope.uuid}::${c.isShadowProxy ? 'SP' : 'ST'}::${mat.uuid}::${c.mesh.castShadow ? 1 : 0}::${c.mesh.receiveShadow ? 1 : 0}`;
      let arr = groups.get(key);
      if (!arr) { arr = { scope: c.scope, mat, castShadow: c.mesh.castShadow, receiveShadow: c.mesh.receiveShadow, isShadowProxy: c.isShadowProxy, meshes: [] }; groups.set(key, arr); }
      arr.meshes.push(c.mesh);
    }

    for (const grp of groups.values()) {
      if (grp.meshes.length < 2) continue;
      try {
        const invScope = new THREE.Matrix4().copy(grp.scope.matrixWorld).invert();
        const geos = [];
        for (const m of grp.meshes) {
          const ng = normalizeGeo(m, invScope);
          if (ng) geos.push(ng);
        }
        if (geos.length < 2) { for (const g of geos) g.dispose(); continue; }
        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        if (!merged) continue;
        const mergedMesh = new THREE.Mesh(merged, grp.mat);
        mergedMesh.name = `batched_${grp.isShadowProxy ? 'shadow_proxy' : grp.scope.name}_${grp.meshes.length}`;
        mergedMesh.castShadow = grp.castShadow;
        mergedMesh.receiveShadow = grp.receiveShadow;
        mergedMesh.matrixAutoUpdate = false;
        mergedMesh.updateMatrix();
        grp.scope.add(mergedMesh);
        for (const m of grp.meshes) m.visible = false;
      } catch {}
    }
  })(worldRoot);

  // 5. 建立 46 骨真人比例主角控制器、本地 224 檔冬日空間音場（含 38Hz 巨擺心跳）與 SAO 光學 HUD
  const audioState = { muted: false, ambientVol: 0.8 };
  const winterAudio = createFloor090WinterAudio(audioState);
  const bgmPlayer = createFloor090BgmPlayer(audioState);
  const controller = createPlayerAndCameraController(scene, camera, canvas, collisionWorld, {
    onFootstep: (surface, isSprint) => winterAudio.triggerFootstep(surface, isSprint)
  });
  window.addEventListener('pagehide', () => {
    winterAudio.dispose();
    bgmPlayer.dispose();
  });

  const hud = createFloor090Hud({
    renderer,
    controller,
    atmosphere,
    slotRegistry,
    worldRoot,
    cinemaPipeline,
    audioState,
    onQualityChange: (q) => {
      applyQualityTier(q);
      useCinemaPipeline = Boolean(cinemaPipeline) && q !== 'smooth';
    }
  });

  applyQualityTier(hud.prefs.quality);
  useCinemaPipeline = Boolean(cinemaPipeline) && hud.prefs.quality !== 'smooth';
  atmosphere.setTimePhase(atmosphere.getCurrentPhase().id, cinemaPipeline);

  // Phase 2.1：零二進位增量活城巡邏住民（按 P 開關）與 20 處五模式去公式化現場檢視（行近按 E）
  const ambientLife = createTownAmbientLife(worldRoot, collisionWorld, { defaultEnabled: true, bindHotkeyP: true });
  const landmarkInspector = createFloor090LandmarkInspector();

  window.addEventListener(
    'resize',
    () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    },
    { passive: true }
  );

  // 6. 啟動 LINK START 原著五感校準潛行開場（支援 ?skipLogin=1 開發期秒開重整）
  const urlParams = new URLSearchParams(window.location.search);
  const skipLogin = urlParams.get('skipLogin') === '1' || hud.prefs.skip;

  if (urlParams.get('nolabels') === '1') {
    slotRegistry.setLabelsVisible(false);
  } else if (urlParams.get('labels') === '1') {
    slotRegistry.setLabelsVisible(true);
  }
  if (urlParams.get('wire') === '1') {
    slotRegistry.setWireframeVisible(true);
  }
  const urlPhase = urlParams.get('phase');
  if (urlPhase) {
    atmosphere.setTimePhase(urlPhase, cinemaPipeline);
  }
  let lastSyncedPhaseId = atmosphere.getCurrentPhase()?.id || 'evening';
  winterAudio.setTimePreset(lastSyncedPhaseId);

  const urlCam = urlParams.get('cam');
  const urlTarget = urlParams.get('target');
  if (urlCam && urlTarget) {
    const pos = urlCam.split(',').map(Number);
    const target = urlTarget.split(',').map(Number);
    const fov = Number(urlParams.get('fov')) || 54;
    if (pos.length === 3 && target.length === 3 && pos.every(Number.isFinite) && target.every(Number.isFinite)) {
      controller.applyConceptView({ id: 'url-inspect', label: '巡檢', titleZh: '空間結構巡檢視角', pos, target, fov });
    }
  }

  try {
    const savedId = localStorage.getItem('sao.linkstart.playerId');
    if (savedId) document.getElementById('hud-player-id').textContent = savedId.toUpperCase();
  } catch {}

  if (!skipLogin) {
    launchLinkStartLogin({
      floorNumber: 90,
      floorTitle: '蒼穹迴廊 · CELESTIAL CORRIDOR',
      floorSubtitle: FLOOR_META.subtitleZh,
      allowCustomId: true,
      onComplete: (info) => {
        winterAudio.unlock();
        bgmPlayer.unlock();
        if (info?.playerId) {
          document.getElementById('hud-player-id').textContent = String(info.playerId).toUpperCase();
        }
        hud.vfx.showSaoToast('WELCOME TO FLOOR 090 // 蒼穹迴廊');
      }
    });
  }

  window.__f090Debug = { scene, renderer, camera, cinemaPipeline, collisionWorld, controller, winterAudio, ambientLife, landmarkInspector, bvhStats, bvhFullReady, bvhTriangles: bvhStats.triangleCount };

  if (urlParams.get('profile') === '1') {
    setTimeout(() => {
      const normalCalls = renderer.info.render.calls;
      const normalTris = renderer.info.render.triangles;
      const prevShadow = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = false;
      renderer.info.reset();
      renderer.render(scene, camera);
      const rawNoShadowCalls = renderer.info.render.calls;
      const rawNoShadowTris = renderer.info.render.triangles;
      renderer.shadowMap.enabled = true;
      renderer.info.reset();
      renderer.render(scene, camera);
      const rawWithShadowCalls = renderer.info.render.calls;
      const rawWithShadowTris = renderer.info.render.triangles;
      renderer.shadowMap.enabled = prevShadow;

      const labelOf = (obj) => {
        let cur = obj;
        while (cur) {
          if (cur.userData && cur.userData._f090Asset) return (obj.isInstancedMesh ? 'inst:' : 'clone:') + cur.userData._f090Asset.split('/').pop();
          if (cur.name && (cur.name.startsWith('inst:') || cur.name.startsWith('clone:') || cur.name.startsWith('lod_'))) return cur.name;
          cur = cur.parent;
        }
        return 'raw:' + (obj.name || obj.parent?.name || obj.geometry?.type || 'unnamed');
      };

      const counts = new Map();
      const trisMap = new Map();
      const instTotalMap = new Map();
      const orig = [];
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const prev = o.onBeforeRender;
        orig.push([o, prev]);
        o.onBeforeRender = function(r, s, c, g) {
          const k = labelOf(o);
          counts.set(k, (counts.get(k) || 0) + 1);
          const idx = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
          const mult = o.isInstancedMesh ? o.count : 1;
          trisMap.set(k, (trisMap.get(k) || 0) + Math.round(idx * mult));
          instTotalMap.set(k, (instTotalMap.get(k) || 0) + mult);
          if (prev) prev.apply(this, arguments);
        };
      });
      renderer.shadowMap.enabled = false;
      renderer.info.reset();
      renderer.render(scene, camera);
      for (const [o, prev] of orig) o.onBeforeRender = prev;
      renderer.shadowMap.enabled = prevShadow;

      const castMap = new Map();
      let totalCast = 0;
      scene.traverse((o) => {
        if (!o.isMesh || !o.castShadow) return;
        let p = o;
        while (p) { if (!p.visible) return; p = p.parent; }
        if (o.isInstancedMesh && o.count === 0) return;
        totalCast++;
        const k = labelOf(o);
        castMap.set(k, (castMap.get(k) || 0) + 1);
      });

      const lines = [
        `NORMAL: calls=${normalCalls} tris=${normalTris}`,
        `RAW_NO_SHADOW: calls=${rawNoShadowCalls} tris=${rawNoShadowTris}`,
        `RAW_WITH_SHADOW: calls=${rawWithShadowCalls} tris=${rawWithShadowTris}`,
        `SHADOW_DELTA=${rawWithShadowCalls - rawNoShadowCalls} | CINEMA_DELTA=${normalCalls - rawWithShadowCalls} | TOTAL_CAST_SHADOW_MESHES=${totalCast}`,
        `--- TOP MAIN DRAW CALLS ---`,
        ...[...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${String(v).padStart(4)} calls | ${String(instTotalMap.get(k)).padStart(4)} inst | ${String(Math.round((trisMap.get(k)||0)/1000)).padStart(5)}k tris | ${k}`),
        `--- TOP TRIS ---`,
        ...[...trisMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `${String(Math.round(v/1000)).padStart(6)}k tris | ${String(counts.get(k)).padStart(3)} calls | ${k}`),
        `--- TOP CAST SHADOW ---`,
        ...[...castMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => `${String(v).padStart(4)} meshes | ${k}`)
      ];
      const pre = document.createElement('pre');
      pre.id = 'f090-profile-dump';
      pre.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.92);color:#7fffd4;font:11px/1.3 monospace;padding:12px;overflow:auto;white-space:pre;';
      pre.textContent = lines.join('\n');
      document.body.appendChild(pre);
    }, 7000);
  }

  if (urlParams.get('verify') === '1') {
    const runVerify = () => {
      if (!bvhFullReady) {
        setTimeout(runVerify, 250);
        return;
      }
      // Probe A: 西門城門洞從高架橋端(-250,576.5) -> 門洞(-240,575) -> 內平台(-230,573.5) 防掉落測試
      const gateSamples = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const x = -250 + 20 * t;
        const z = 576.5 - 3.0 * t;
        const y = collisionWorld.sampleFloorY(x, z, 20.0);
        gateSamples.push(`(${x.toFixed(1)},${z.toFixed(1)})=>Y=${y.toFixed(2)}`);
      }
      // Probe B: 西門貼牆北樓梯 & 南馬車緩坡中心線連續性測試（從平台向下逐段貼地追蹤，避免誤射中上方 15m 外城牆頂！）
      const gateYaw = -Math.atan2(14.0, 96.0);
      const toGateWorld = (lx, lz) => [
        -240.0 + lx * Math.cos(gateYaw) + lz * Math.sin(gateYaw),
        575.0 - lx * Math.sin(gateYaw) + lz * Math.cos(gateYaw)
      ];
      const northStairSamples = [];
      let prevNY = 15.2;
      for (const lz of [-8, -14, -20, -26, -32, -36]) {
        const [wx, wz] = toGateWorld(9.4, lz);
        const y = collisionWorld.sampleFloorY(wx, wz, prevNY + 0.8);
        prevNY = y;
        northStairSamples.push(`lz=${lz}=>Y=${y.toFixed(2)}`);
      }
      const southRampSamples = [];
      let prevSY = 15.2;
      for (const lz of [8, 16, 24, 32, 40, 46]) {
        const [wx, wz] = toGateWorld(9.4, lz);
        const y = collisionWorld.sampleFloorY(wx, wz, prevSY + 0.8);
        prevSY = y;
        southRampSamples.push(`lz=${lz}=>Y=${y.toFixed(2)}`);
      }
      // Probe C: 轉移門廣場東南弧形花壇實體阻擋測試（中心在 (0,686) + 22m @ ang=0.70 => (16.83, 700.17)）
      const pStart = new THREE.Vector3(12.5, collisionWorld.sampleFloorY(12.5, 696.6, 12.0) + 0.05, 696.6);
      const pGoal = new THREE.Vector3(16.83, pStart.y, 700.17);
      const pPos = pStart.clone();
      const pVel = new THREE.Vector3();
      const pDir = new THREE.Vector3(pGoal.x - pStart.x, 0, pGoal.z - pStart.z).normalize();
      for (let f = 0; f < 55; f++) {
        pVel.x = pDir.x * 5.2;
        pVel.z = pDir.z * 5.2;
        collisionWorld.movePlayerCapsule(pPos, pVel, 0.016);
      }
      const distToPlanterCenter = Math.hypot(pPos.x - pGoal.x, pPos.z - pGoal.z);
      // Probe D: 公會總部 (0, 445) 正前方地面高度無浮空驗證
      const hallSamples = [];
      for (const hz of [468, 464, 460, 456, 452]) {
        const y = collisionWorld.sampleFloorY(0, hz, 12.0);
        hallSamples.push(`z=${hz}=>Y=${y.toFixed(2)}`);
      }
      // Probe E: 圖 3 民居 (-159.5, 639.3) 嚴格實體阻擋驗證（從外側直衝屋內，確認 0 穿牆！）
      const hStart = new THREE.Vector3(-152.0, collisionWorld.sampleFloorY(-152.0, 639.3, 18.0) + 0.05, 639.3);
      const hPos = hStart.clone();
      const hVel = new THREE.Vector3();
      for (let f = 0; f < 65; f++) {
        hVel.x = -5.4;
        hVel.z = 0;
        collisionWorld.movePlayerCapsule(hPos, hVel, 0.016);
      }
      const distFromHouseCore = Math.hypot(hPos.x - (-159.5), hPos.z - 639.3);
      const report = [
        `BVH_READY=true | BVH_TRIS=${bvhStats.triangleCount} | CAM_BVH_TRIS=${bvhStats.cameraTriangleCount ?? bvhStats.triangleCount} | CALLS=${renderer.info.render.calls} | TRIS=${renderer.info.render.triangles}`,
        `SURFACE_CHECK: overlook=${sampleSurfaceType(0, 800)} | plaza=${sampleSurfaceType(0, 686)} | outskirts=${sampleSurfaceType(-390, 110)}`,
        `PROBE_A_WEST_GATE_ROAD: ${gateSamples.join(' | ')}`,
        `PROBE_B_NORTH_STAIRS: ${northStairSamples.join(' | ')}`,
        `PROBE_B_SOUTH_RAMP: ${southRampSamples.join(' | ')}`,
        `PROBE_C_PLANTER_BLOCK: end=(${pPos.x.toFixed(2)},${pPos.y.toFixed(2)},${pPos.z.toFixed(2)}) distToCenter=${distToPlanterCenter.toFixed(2)}m (blocked=${distToPlanterCenter > 0.75})`,
        `PROBE_D_CONCLAVE_FRONT: ${hallSamples.join(' | ')}`,
        `PROBE_E_HOUSE_SOLID: end=(${hPos.x.toFixed(2)},${hPos.y.toFixed(2)},${hPos.z.toFixed(2)}) distToInterior=${distFromHouseCore.toFixed(2)}m (blocked=${distFromHouseCore > 2.0})`
      ].join('\n');
      const pre = document.createElement('pre');
      pre.id = 'f090-verify-dump';
      pre.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:99999;background:rgba(8,14,26,0.92);color:#98ffdc;font:11px/1.35 monospace;padding:10px 12px;border:1px solid #3c6;max-width:96vw;white-space:pre-wrap;';
      pre.textContent = report;
      document.body.appendChild(pre);
    };
    setTimeout(runVerify, 1200);
  }

  // 7. 主渲染迴圈（嚴守 dt <= 0.05s 硬上限防切分頁物理穿模！）
  let lastTime = performance.now();
  let elapsed = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const rawDt = (now - lastTime) * 0.001;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.0005), 0.05);
    elapsed += dt;

    const playerState = controller.update(dt, elapsed);
    ambientLife.update(dt, elapsed, camera.position);
    landmarkInspector.update(playerState);
    const clockState = megaclock.update(elapsed, () => winterAudio.triggerPendulumBeat());
    southOverlook.update(elapsed);
    outskirts.update(elapsed);
    const curPhase = atmosphere.getCurrentPhase();
    if (curPhase?.id && curPhase.id !== lastSyncedPhaseId) {
      lastSyncedPhaseId = curPhase.id;
      winterAudio.setTimePreset(curPhase.id);
    }
    const townGlowLevel = curPhase?.lanternGlow ?? 1.0;
    if (town.update) town.update(elapsed, townGlowLevel, camera.position);
    lower89Abyss.update(elapsed, townGlowLevel, camera);
    updateGlbShaderTime(elapsed);
    updateGlbDistanceCulling(camera.position);
    winterAudio.update(dt, camera, playerState.zone, {
      focusPos: playerState?.focusPos || null,
      clockState
    });
    bgmPlayer.update(dt);
    // 驅動所有真實暖窗、街燈燈芯與火盆炭火進入 Aincrad Cinema Pipeline HDR Selective Bloom 黃金起輝區（零額外 Pass，溫柔電影暖暈！）
    setNativeGlbEmissiveMultiplier(0.42 + townGlowLevel * 1.48);
    atmosphere.update(dt, elapsed, playerState.focusPos, playerState.zone.windFactor);

    // 後臺分幀預上傳全城 360° 尚未進 VRAM 的 2K 貼圖（每幀僅傳 2 張，避免首轉視角一次性同步上傳卡頓數秒！）
    if (pendingGpuTextures.length > 0) {
      let uploaded = 0;
      while (pendingGpuTextures.length > 0 && uploaded < 2) {
        const tex = pendingGpuTextures.shift();
        if (tex && tex.image) {
          try { renderer.initTexture(tex); } catch {}
          uploaded++;
        }
      }
    }

    renderer.info.reset();
    if (useCinemaPipeline && cinemaPipeline) {
      cinemaPipeline.render(scene);
    } else {
      renderer.render(scene, camera);
    }

    hud.update(dt, playerState, clockState, bvhStats);
  }

  requestAnimationFrame(animate);
}

initFloor090World();
