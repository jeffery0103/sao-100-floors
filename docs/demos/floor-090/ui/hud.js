/**
 * 第 90 層《蒼穹迴廊》— SAO 光學 HUD、共用系統選單接入與 00–08 九景概念圖半透明疊影驗收器
 *
 * 直接複用倉庫共用引擎（零複製）：
 * - ../../../shared/aincrad-ui/menu.js（原生 <dialog> SAO 系統選單）
 * - ../../../sao-vfx.js（雙菱形安全區游標、點擊多邊形碎裂、橫向光束系統橫幅）
 */

import {
  createMenu,
  quality as qualityDefs,
  settingsPanel,
  syncSettings,
  paintVolume
} from '../../../shared/aincrad-ui/menu.js?v=1';
import { initSaoVfx } from '../../../sao-vfx.js';
import {
  CONCEPT_CAMERA_VIEWS,
  FLOOR_META,
  TELEPORT_POINTS,
  TIME_PHASES,
  worldToMap
} from '../config/world-data.js';

export function createFloor090Hud({
  renderer,
  controller,
  atmosphere,
  slotRegistry,
  worldRoot,
  cinemaPipeline,
  audioState,
  onQualityChange
}) {
  const vfx = initSaoVfx();
  const $ = (id) => document.getElementById(id);

  // 1. 玩家設定持久化與共用 aincrad-ui <dialog> 系統選單
  const STORAGE_KEY = 'f090.celestial.prefs.v1';
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {}

  const prefs = {
    quality: Object.hasOwn(qualityDefs, saved.quality) ? saved.quality : 'auto',
    radar: saved.radar !== false,
    muted: saved.muted === true,
    skip: saved.skip === true,
    show: saved.show === true,
    quiet: saved.quiet === true,
    effects: Number.isFinite(saved.effects) ? saved.effects : 75,
    ambient: Number.isFinite(saved.ambient) ? saved.ambient : 80
  };

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }

  audioState.muted = prefs.muted;
  audioState.ambientVol = prefs.ambient / 100;

  const dialog = $('window');
  const tabs = {
    map: ['傳送', 'TELEPORT'],
    views: ['九景校準', 'SIGHTLINES'],
    architecture: ['白模規格', 'BLOCKOUT'],
    settings: ['設定', 'SYSTEM']
  };
  const menu = createMenu(dialog, tabs, 'FLOOR 090 // CELESTIAL CORRIDOR');
  let activeTab = 'map';

  function renderMenuTab(tabId) {
    activeTab = tabId;
    if (tabId === 'settings') {
      menu.render({
        id: 'settings',
        info: '68.2 kPa 平流層環境與畫質／38 Hz 巨鐘心跳音訊控制',
        html: settingsPanel(prefs)
      });
      syncSettings(dialog, prefs);
      return;
    }

    if (tabId === 'map') {
      const btns = TELEPORT_POINTS.map(
        (tp, idx) =>
          `<button type="button" class="f090-menu-btn" data-tp-index="${idx}">
             <span class="f090-menu-tag">0${idx + 1}</span>
             <span>${tp.nameZh}</span>
           </button>`
      ).join('');
      menu.render({
        id: 'map',
        info: '瞬移 1.74m 主角至各區域錨點，以 1.58m 真人眼高走查空間比例與碰撞',
        html: `<div class="f090-menu-grid">${btns}</div>`
      });
      return;
    }

    if (tabId === 'views') {
      const cards = CONCEPT_CAMERA_VIEWS.map(
        (v, idx) =>
          `<button type="button" class="f090-menu-btn" data-view-index="${idx}">
             <span class="f090-menu-tag">KEY ${v.key}</span>
             <span>${v.titleZh}</span>
           </button>`
      ).join('');
      menu.render({
        id: 'views',
        info: '一鍵鎖定 views.md 定稿概念圖機位（切換後可按 O 開啟原稿半透明疊影比對）',
        html: `<div class="f090-menu-grid">${cards}</div>`
      });
      return;
    }

    menu.render({
      id: 'architecture',
      info: 'Milestone 0：全層 1:1 語義白模 + MeshBVH 立體碰撞 + .glb 熱插拔槽位底座',
      html: `
        <div class="f090-spec-box">
          <p><strong>座標與比例契約：</strong>1.0 Unit = 1.0 Meter（全盤 Ø1,550m，厚 35m 岩鐵底盤，東谷 -10m 封底，頭頂 Y=214m 第 91 層承重天花板與多層偏心冷白鋼巨鐘）。</p>
          <p><strong>Tripo / Blender .glb 熱插拔：</strong>全場地標均透過 <code>AssetSlot</code> 底面中心原點註冊，後續填入 <code>glbUrl</code> 即可自動貼地等比縮放替換並編入 BVH 碰撞樹。</p>
          <div class="f090-spec-actions">
            <button type="button" class="f090-menu-btn" data-action="export-glb">
              <span class="f090-menu-tag">GLB</span>
              <span>匯出全層 1:1 地形與白模 (.glb) 供 Blender / UE5 使用</span>
            </button>
          </div>
        </div>
      `
    });
  }

  function openSystemMenu(tabId = activeTab) {
    renderMenuTab(tabId);
    if (!dialog.open) dialog.showModal();
  }

  dialog.addEventListener('click', async (e) => {
    const tpBtn = e.target.closest('[data-tp-index]');
    if (tpBtn) {
      const tp = TELEPORT_POINTS[Number(tpBtn.dataset.tpIndex)];
      if (tp) {
        controller.teleportTo(tp);
        dialog.close();
        vfx.showSaoToast(`已傳送至：${tp.nameZh}`);
      }
      return;
    }

    const viewBtn = e.target.closest('[data-view-index]');
    if (viewBtn) {
      const v = CONCEPT_CAMERA_VIEWS[Number(viewBtn.dataset.viewIndex)];
      if (v) {
        selectConceptView(v);
        dialog.close();
      }
      return;
    }

    const actEl = e.target.closest('[data-action]');
    if (!actEl) return;
    const act = actEl.dataset.action;

    if (act === 'close') {
      dialog.close();
    } else if (act.startsWith('tab-')) {
      renderMenuTab(act.slice(4));
    } else if (act.startsWith('quality-')) {
      const q = act.slice(8);
      if (Object.hasOwn(qualityDefs, q)) {
        prefs.quality = q;
        savePrefs();
        syncSettings(dialog, prefs);
        onQualityChange?.(q);
      }
    } else if (act.startsWith('toggle-')) {
      const k = act.slice(7);
      if (typeof prefs[k] === 'boolean') {
        prefs[k] = !prefs[k];
        audioState.muted = prefs.muted;
        savePrefs();
        syncSettings(dialog, prefs);
      }
    } else if (act === 'export-glb') {
      vfx.showSaoToast('正在打包全層 1:1 地形與白模 .glb...');
      try {
        await slotRegistry.exportWorldBlockoutGlb(worldRoot);
        vfx.showSaoToast('已匯出 floor-090-celestial-corridor-blockout.glb');
      } catch (err) {
        console.error(err);
        vfx.showSaoToast('匯出失敗，請查看 Console', true);
      }
    }
  });

  dialog.addEventListener('input', (e) => {
    if (e.target.matches('input[type="range"]')) {
      paintVolume(e.target);
      const k = e.target.dataset.volume;
      if (k === 'effects' || k === 'ambient') {
        prefs[k] = Number(e.target.value);
        audioState.ambientVol = prefs.ambient / 100;
      }
    }
  });
  dialog.addEventListener('change', savePrefs);

  // 2. 頂部九景機位快捷列、白模檢視開關與「原稿概念圖半透明疊影比對器」
  const viewBarEl = $('f090-view-bar');
  const overlayWrap = $('f090-ref-overlay');
  const overlayImg = $('f090-ref-img');
  const overlayTitle = $('f090-ref-title');
  const opacitySlider = $('f090-ref-opacity');
  const wipeSlider = $('f090-ref-wipe');

  let overlayEnabled = false;
  let currentRefView = CONCEPT_CAMERA_VIEWS[0];

  function syncOverlayImage() {
    if (!overlayEnabled) {
      overlayWrap.classList.add('hidden');
      return;
    }
    overlayWrap.classList.remove('hidden');
    overlayTitle.textContent = `原稿疊影比對｜${currentRefView.titleZh}`;
    if (overlayImg.dataset.loadedSrc !== currentRefView.refImage) {
      overlayImg.dataset.loadedSrc = currentRefView.refImage;
      overlayImg.src = currentRefView.refImage;
    }
    overlayImg.style.opacity = String(Number(opacitySlider.value) / 100);
    overlayImg.style.clipPath = `inset(0 ${100 - Number(wipeSlider.value)}% 0 0)`;
  }

  overlayImg.addEventListener('error', () => {
    if (overlayEnabled) {
      overlayTitle.textContent = '提示：請自倉庫根目錄啟動 HTTP Server 以載入 floors/floor-090/assets/ 原稿疊圖';
    }
  });

  opacitySlider.addEventListener('input', syncOverlayImage);
  wipeSlider.addEventListener('input', syncOverlayImage);

  function selectConceptView(v) {
    currentRefView = v;
    controller.applyConceptView(v);
    if (v.recommendedPhase) {
      atmosphere.setTimePhase(v.recommendedPhase, cinemaPipeline);
      updatePhaseButtons(v.recommendedPhase);
    }
    document.querySelectorAll('[data-cam-key]').forEach((b) => {
      b.classList.toggle('active', b.dataset.camKey === v.key);
    });
    if (overlayEnabled) syncOverlayImage();
    vfx.showSaoToast(v.titleZh);
  }

  // 動態生成 00–08 九景按鈕
  viewBarEl.innerHTML = CONCEPT_CAMERA_VIEWS.map(
    (v) =>
      `<button type="button" class="f090-chip" data-cam-key="${v.key}" title="${v.titleZh}">
         <span class="k">${v.key}</span>${v.label.slice(3)}
       </button>`
  ).join('');

  viewBarEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cam-key]');
    if (!btn) return;
    const v = CONCEPT_CAMERA_VIEWS.find((item) => item.key === btn.dataset.camKey);
    if (v) selectConceptView(v);
  });

  // 工具與三視角模式按鈕綁定
  const btnModeExplore = $('btn-mode-explore');
  const btnModeFly = $('btn-mode-fly');
  const btnFlySpeed = $('btn-fly-speed');
  const btnModeOrbit = $('btn-mode-orbit');
  const hintEl = $('f090-controls-hint');
  const btnWire = $('btn-toggle-wire');
  const btnLabels = $('btn-toggle-labels');
  btnWire.classList.toggle('active', slotRegistry.isWireframeVisible());
  btnLabels.classList.toggle('active', slotRegistry.isLabelsVisible());
  const btnOverlay = $('btn-toggle-overlay');
  const btnMenu = $('btn-open-menu');
  const btnDiag = $('btn-toggle-diag');
  const diagPanel = $('f090-diag-panel');

  // ?dev=1 時預設展開 F3 工程診斷面板
  const urlParams = new URLSearchParams(window.location.search);
  let diagVisible = urlParams.get('dev') === '1';
  diagPanel.classList.toggle('hidden', !diagVisible);
  btnDiag.classList.toggle('active', diagVisible);

  function refreshModeButtons() {
    const m = controller.getMode();
    btnModeExplore.classList.toggle('active', m === 'explore');
    btnModeFly.classList.toggle('active', m === 'freefly');
    btnModeOrbit.classList.toggle('active', m === 'orbit');
    btnFlySpeed.classList.toggle('hidden', m !== 'freefly');
    btnFlySpeed.textContent = `${controller.getFlyBaseSpeed()} m/s`;

    if (m !== 'cinematic') {
      document.querySelectorAll('[data-cam-key]').forEach((b) => b.classList.remove('active'));
    }

    if (m === 'freefly') {
      hintEl.textContent =
        `[高速自由飛行] WASD 前後左右 · E/Space 上升 · Q/C 下降 · Shift 2.6× 極速 (Alt 3.5×) · 滾輪即時調速 (${controller.getFlyBaseSpeed()} m/s) · 拖曳轉向`;
    } else if (m === 'orbit') {
      hintEl.textContent =
        '[全島自由觀察] 左鍵 360° 環繞 · 右鍵 / WASD 高速平移 · Q/E 調焦點高度 · 滾輪極速縮放 (8m–2200m) · 雙擊任意建築或地形直接飛吸定位';
    } else if (m === 'cinematic') {
      hintEl.textContent =
        '[定稿概念機位] 按 O 開啟原稿半透明疊影比對 · 拖曳或按 WASD 立即切入高速飛行微調 · [F] 飛行 · [G] 自由觀察';
    } else {
      hintEl.textContent =
        '[主角漫步 1.74m] WASD 移動 · Shift 奔跑 · Space 跳躍 · 拖曳環視 · [F] 高速飛行巡島 · [G] 全島 360° 自由觀察 · [0–9] 九景機位';
    }
  }

  btnModeExplore.addEventListener('click', () => {
    controller.setMode('explore');
    refreshModeButtons();
    vfx.showSaoToast('切換至：主角漫步模式（1.74m 真人比例尺）');
  });

  btnModeFly.addEventListener('click', () => {
    controller.setMode('freefly');
    refreshModeButtons();
    vfx.showSaoToast(`進入高速自由飛行（${controller.getFlyBaseSpeed()} m/s · Shift 2.6× 極速 · 滾輪無級調速）`);
  });

  btnFlySpeed.addEventListener('click', () => {
    const spd = controller.cycleFlySpeed();
    refreshModeButtons();
    vfx.showSaoToast(`飛行巡航速度切換：${spd} m/s`);
  });

  btnModeOrbit.addEventListener('click', () => {
    if (controller.getMode() === 'orbit') {
      controller.focusWholeIslandOrbit();
      vfx.showSaoToast('自由觀察：已重置聚焦至全島 1.55 km 宏觀中心');
    } else {
      controller.setMode('orbit');
      vfx.showSaoToast('進入全島自由觀察（左鍵 360° 環繞 · 右鍵平移 · 滾輪縮放 · 雙擊定位）');
    }
    refreshModeButtons();
  });

  function toggleWire() {
    const next = !slotRegistry.isWireframeVisible();
    slotRegistry.setWireframeVisible(next);
    btnWire.classList.toggle('active', next);
  }
  btnWire.addEventListener('click', toggleWire);

  function toggleLabels() {
    const next = !slotRegistry.isLabelsVisible();
    slotRegistry.setLabelsVisible(next);
    btnLabels.classList.toggle('active', next);
  }
  btnLabels.addEventListener('click', toggleLabels);

  function toggleOverlay() {
    overlayEnabled = !overlayEnabled;
    btnOverlay.classList.toggle('active', overlayEnabled);
    const activeV = controller.getActiveConceptView();
    if (activeV) currentRefView = activeV;
    syncOverlayImage();
  }
  btnOverlay.addEventListener('click', toggleOverlay);
  $('btn-close-overlay').addEventListener('click', () => {
    overlayEnabled = false;
    btnOverlay.classList.remove('active');
    syncOverlayImage();
  });

  btnMenu.addEventListener('click', () => openSystemMenu('map'));

  function toggleDiag() {
    diagVisible = !diagVisible;
    diagPanel.classList.toggle('hidden', !diagVisible);
    btnDiag.classList.toggle('active', diagVisible);
  }
  btnDiag.addEventListener('click', toggleDiag);

  // 四時段光影按鈕
  function updatePhaseButtons(activeId) {
    document.querySelectorAll('[data-phase]').forEach((b) => {
      b.classList.toggle('active', b.dataset.phase === activeId);
    });
  }
  document.querySelectorAll('[data-phase]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = atmosphere.setTimePhase(btn.dataset.phase, cinemaPipeline);
      updatePhaseButtons(p.id);
      vfx.showSaoToast(`天色切換：${p.nameZh}`);
    });
  });

  // 全域快捷鍵：F 高速飛行、G 自由觀察、V 循環視角、B 框線、L 名牌、O 疊影、M 選單、F3 診斷、0–9 九景機位
  window.addEventListener('keydown', (e) => {
    if (dialog.open || e.target?.tagName === 'INPUT') return;

    if (e.code === 'KeyF') {
      controller.setMode('freefly');
      refreshModeButtons();
      vfx.showSaoToast(`高速自由飛行（${controller.getFlyBaseSpeed()} m/s · Shift 極速 · 滾輪調速）`);
    } else if (e.code === 'KeyG') {
      if (controller.getMode() === 'orbit') {
        controller.focusWholeIslandOrbit();
        vfx.showSaoToast('自由觀察：已聚焦全島中心');
      } else {
        controller.setMode('orbit');
        vfx.showSaoToast('全島 360° 自由觀察（左鍵旋轉 · 右鍵平移 · 雙擊任意點定位）');
      }
      refreshModeButtons();
    } else if (e.code === 'KeyV') {
      controller.cycleMode();
      refreshModeButtons();
    } else if (e.code === 'KeyB') {
      toggleWire();
    } else if (e.code === 'KeyL') {
      toggleLabels();
    } else if (e.code === 'KeyO') {
      toggleOverlay();
    } else if (e.code === 'KeyM') {
      openSystemMenu('map');
    } else if (e.code === 'F3') {
      e.preventDefault();
      toggleDiag();
    } else if (/^Digit[0-9]$/.test(e.code)) {
      const digit = e.code.slice(5);
      const v = CONCEPT_CAMERA_VIEWS.find((item) => item.key === digit);
      if (v) {
        selectConceptView(v);
        refreshModeButtons();
      }
    }
  });

  // 支援 URL ?view=01 直達指定機位
  const initViewParam = urlParams.get('view');
  if (initViewParam) {
    const found = CONCEPT_CAMERA_VIEWS.find(
      (v) => v.key === initViewParam || v.id.startsWith(initViewParam)
    );
    if (found) selectConceptView(found);
  }

  // 3. 低頻更新 HUD 狀態列與 F3 診斷數據（避免 60Hz DOM 重排！）
  const zoneNameEl = $('hud-zone-name');
  const climateEl = $('hud-climate-readout');
  const beatDotEl = $('hud-pendulum-dot');
  const diagTextEl = $('f090-diag-text');

  let lastZoneId = '';
  let uiAccum = 0;
  let frameCounter = 0;
  let fpsValue = 60;

  function update(dt, state, clockState, bvhStats) {
    frameCounter++;
    uiAccum += dt;

    // 12s 巨擺心跳指示燈呼吸閃動
    const pulse = Math.exp(-Math.pow((clockState.phaseProgress - 0.5) * 7.5, 2));
    beatDotEl.style.transform = `scale(${(0.88 + pulse * 0.52).toFixed(2)})`;
    beatDotEl.style.opacity = (0.45 + pulse * 0.55).toFixed(2);

    if (uiAccum < 0.25) return;
    fpsValue = Math.round(frameCounter / uiAccum);
    frameCounter = 0;
    uiAccum = 0;

    refreshModeButtons();

    const z = state.zone;
    if (z.id !== lastZoneId) {
      if (lastZoneId) {
        vfx.showSaoToast(`${z.nameZh}${z.safeZone ? ' [安全圈]' : z.antiCrystal ? ' [反轉移封門區]' : ''}`, !!z.antiCrystal);
      }
      lastZoneId = z.id;
      zoneNameEl.textContent = z.nameZh;
    }

    const phase = atmosphere.getCurrentPhase();
    const localTemp = (phase.tempC + (z.tempOffsetC || 0)).toFixed(1);
    const windSpeed = (14.5 * (z.windFactor || 0.8)).toFixed(1);
    climateEl.textContent = `${FLOOR_META.pressureKpa} kPa · ${localTemp}°C · 風速 ${windSpeed} m/s · 摩擦 ${(z.friction || 0.7).toFixed(2)}`;

    if (diagVisible) {
      const p = state.mode === 'explore' ? state.playerPos : state.cameraPos;
      const mp = worldToMap(p.x, p.y, p.z);
      const info = renderer.info.render;
      const modeLine =
        state.mode === 'freefly'
          ? `\nMode: FREEFLY (${state.flyBaseSpeed} m/s, Shift ${Math.round(state.flyBaseSpeed * 2.6)} m/s) | Cam: [${state.cameraPos.x.toFixed(1)}, ${state.cameraPos.y.toFixed(1)}, ${state.cameraPos.z.toFixed(1)}]`
          : state.mode === 'orbit'
            ? `\nMode: ORBIT (Radius: ${state.orbitRadius}m) | Focus: [${state.focusPos.x.toFixed(1)}, ${state.focusPos.y.toFixed(1)}, ${state.focusPos.z.toFixed(1)}]`
            : state.mode === 'cinematic'
              ? `\nCamera Pos: [${state.cameraPos.x.toFixed(1)}, ${state.cameraPos.y.toFixed(1)}, ${state.cameraPos.z.toFixed(1)}]`
              : '';
      diagTextEl.textContent =
        `FPS: ${fpsValue} | Draw Calls: ${info.calls} | Tris: ${(info.triangles / 1000).toFixed(1)}k | BVH: ${(bvhStats.triangleCount / 1000).toFixed(1)}k tris\n` +
        `Three XYZ : (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}) | Walked: ${state.totalDistanceWalkedM.toFixed(0)} m\n` +
        `map.yaml  : x=${mp.x.toFixed(1)}, y=${mp.y.toFixed(1)}, floor_z=${mp.floor_z.toFixed(1)}${modeLine}`;
    }
  }

  return {
    prefs,
    vfx,
    openSystemMenu,
    selectConceptView,
    update
  };
}
