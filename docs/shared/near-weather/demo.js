import * as THREE from 'three';
import { AincradSky, loadSkyData, detectQuality } from '../sky/sky-render.js';
import { jstToMs, validatePreset } from '../sky/sky-core.js';
import { createNearWeather } from './near-weather.mjs';
import { createSkySource } from './sky-source.mjs';
import { createWinterScene, groundAt } from './demo-scene.js';

const { clamp, lerp } = THREE.MathUtils;
const find = (selector) => document.querySelector(selector);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const canvas = find('#world');
const root = document.documentElement;
const panel = find('#weather-panel');
const narrow = matchMedia('(max-width: 680px), (pointer: coarse)');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
const qualityLevels = ['high', 'medium', 'low', 'mobile', 'minimal'];
const times = { day: 12, dusk: 16 + 50 / 60, night: 21 };
const midnight = jstToMs(2026, 12, 25);
const start = { x: -2.8, z: 18.3, yaw: -0.104, pitch: 0.075 };
const viewpoints = {
  trail: start,
  cabin: { x: -1.21, z: -1.14, yaw: -0.275, pitch: 0.21 },
  lookout: { x: 12.9, z: -17.7, yaw: 0.38, pitch: 0.105 },
};
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

// Physical conditions are independent of the sky's clear preset so rain and snow only render once.
const skyPreset = {
  id: 'pineglow',
  floor: 1,
  name: { zh: '松徑冬光', en: 'Pineglow' },
  atmosphere: {
    turbidity: 1.65,
    tint: '#edf4ff',
    exposure: 0.93,
    gradient: {
      mix: 0.27,
      day: { zenith: '#7b9fbf', horizon: '#dbe3de' },
      dusk: { zenith: '#433f62', horizon: '#da9e8d' },
      night: { zenith: '#132440', horizon: '#414a64' },
    },
  },
  clouds: { coverage: 0.48, density: 0.85, speed: 0.32, altitudeM: 1080, windDeg: 300, color: '#e4edf4' },
  fog: {
    densityCurve: [[0, 0.0047], [12, 0.0047], [16 + 50 / 60, 0.0049], [21, 0.0046]],
    horizonHaze: 0.59,
  },
  stars: { brightness: 0.66, milkyWay: 0.52 },
  weather: { type: 'clear', intensity: 0 },
};
const rainSkyPreset = {
  ...skyPreset,
  id: 'pineglow-rain',
  clouds: { ...skyPreset.clouds, coverage: 0.8, density: 1.08 },
  stars: { brightness: 0.06, milkyWay: 0.04 },
  weather: { type: 'clear', intensity: 0 },
};

const dictionary = {
  zh: {
    test: '近景天氣試驗', title: '松徑冬光', controls: '控制面板', weather: '天氣',
    clear: '晴', snow: '雪', rain: '雨', fog: '霧', intensity: '強度', windSpeed: '風速', windDeg: '風向（來向）',
    time: '時刻', day: '白天', dusk: '黃昏', night: '夜晚', camera: '鏡頭', first: '第一人稱', third: '第三人稱',
    teleport: '瞬移', trail: '松徑', cabin: '木屋前', lookout: '山景', quality: '畫質',
    high: '最高', medium: '中等', low: '低', mobile: '行動', minimal: '最低', droplets: '第一人稱大雨水珠',
    reduce: '減少動態', pause: '暫停', resume: '繼續', hide: '隱藏介面', show: '顯示介面',
    keyboard: 'WASD 移動 · 拖曳環顧 · H 隱藏介面', touch: '方向鍵移動 · 拖曳環顧', reset: '回到起點',
    loading: '載入松徑冬光…', failed: '無法啟動 3D 場景。請確認 WebGL 2 可用，然後重新整理。',
    context: '3D 畫面暫時中斷，正在等待恢復。', turn: '轉身 180°', world: '冬季森林與木屋',
    move: '移動', forward: '向前', left: '向左', back: '向後', right: '向右',
  },
  en: {
    test: 'Near-camera weather', title: 'Pineglow', controls: 'Controls', weather: 'Weather',
    clear: 'Clear', snow: 'Snow', rain: 'Rain', fog: 'Fog', intensity: 'Intensity', windSpeed: 'Wind speed', windDeg: 'Wind from',
    time: 'Time', day: 'Day', dusk: 'Dusk', night: 'Night', camera: 'Camera', first: 'First person', third: 'Third person',
    teleport: 'Jump to', trail: 'Trail', cabin: 'Cabin', lookout: 'Lookout', quality: 'Quality',
    high: 'High', medium: 'Medium', low: 'Low', mobile: 'Mobile', minimal: 'Minimal', droplets: 'Heavy-rain lens droplets',
    reduce: 'Reduce motion', pause: 'Pause', resume: 'Resume', hide: 'Hide UI', show: 'Show UI',
    keyboard: 'WASD to move · Drag to look · H to hide UI', touch: 'Arrows to move · Drag to look', reset: 'Reset view',
    loading: 'Loading Pineglow…', failed: 'The 3D scene could not start. Check WebGL 2 support, then reload.',
    context: 'The 3D view was interrupted and is waiting to recover.', turn: 'Turn 180°', world: 'Winter forest and cabin',
    move: 'Move', forward: 'Forward', left: 'Left', back: 'Back', right: 'Right',
  },
};

function numberParam(name, fallback, min, max) {
  const value = params.get(name);
  const number = value?.trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? clamp(number, min, max) : fallback;
}

function hourParam() {
  const value = params.get('hour');
  if (Object.hasOwn(times, value)) return times[value];
  const clock = value?.match(/^(\d{1,2}):(\d{2})$/);
  if (clock && Number(clock[1]) < 24 && Number(clock[2]) < 60) {
    return Number(clock[1]) + Number(clock[2]) / 60;
  }
  return numberParam('hour', times.dusk, 0, 23 + 59 / 60);
}

const state = {
  type: ['snow', 'rain', 'fog', 'clear'].includes(params.get('type')) ? params.get('type') : 'snow',
  hour: hourParam(),
  intensity: numberParam('intensity', 0.85, 0, 1),
  windSpeed: numberParam('windSpeed', 2.5, 0, 16),
  windDeg: numberParam('windDeg', 300, 0, 359),
  quality: qualityLevels.includes(params.get('quality')) ? params.get('quality') : null,
  view: params.get('view') === 'third' ? 'third' : 'first',
  droplets: params.get('droplets') === '1',
  reduceMotion: params.has('reduceMotion') ? params.get('reduceMotion') === '1' : motion.matches,
  paused: params.get('paused') === '1',
  clean: params.get('clean') === '1',
  lang: params.get('lang') === 'en' || (!params.has('lang') && !navigator.language.startsWith('zh')) ? 'en' : 'zh',
};

function paintUI() {
  const words = dictionary[state.lang];
  root.lang = state.lang === 'zh' ? 'zh-Hant' : 'en';
  root.dataset.clean = String(state.clean);
  document.title = state.lang === 'zh' ? '松徑冬光 · 近景天氣試驗' : 'Pineglow · Near-camera weather';
  for (const node of all('[data-t]')) node.textContent = words[node.dataset.t];
  for (const button of all('[data-weather]')) button.setAttribute('aria-pressed', String(state.type === button.dataset.weather));
  for (const button of all('[data-time]')) button.setAttribute('aria-pressed', String(Math.abs(state.hour - times[button.dataset.time]) < 1 / 120));
  for (const button of all('[data-view]')) button.setAttribute('aria-pressed', String(state.view === button.dataset.view));
  const digits = (n) => String(n).padStart(2, '0');
  const minutes = Math.floor(state.hour * 60 + 0.05);
  const clock = find('#clock-readout');
  clock.textContent = clock.dateTime = digits(Math.floor(minutes / 60)) + ':' + digits(minutes % 60);
  find('#weather-status').textContent = words[state.type];
  find('#intensity').value = state.intensity;
  find('#intensity-value').value = Math.round(state.intensity * 100) + '%';
  find('#wind-speed').value = state.windSpeed;
  find('#wind-speed-value').value = state.windSpeed.toFixed(1) + ' m/s';
  find('#wind-deg').value = state.windDeg;
  find('#wind-deg-value').value = Math.round(state.windDeg) + '°';
  find('#quality').value = state.quality ?? 'medium';
  find('#droplets').checked = state.droplets;
  find('#reduce-motion').checked = state.reduceMotion;
  find('#pause').textContent = words[state.paused ? 'resume' : 'pause'];
  find('#pause').setAttribute('aria-pressed', String(state.paused));
  find('#show-ui').hidden = !state.clean;
  const lang = find('#language');
  lang.textContent = state.lang === 'zh' ? 'EN' : '中文';
  lang.lang = state.lang === 'zh' ? 'en' : 'zh-Hant';
  lang.setAttribute('aria-label', state.lang === 'zh' ? 'Switch to English' : '切換至繁體中文');
  canvas.setAttribute('aria-label', words.world);
  find('#turn-around').setAttribute('aria-label', words.turn);
  find('#touch-move').setAttribute('aria-label', words.move);
  ['forward', 'left', 'back', 'right'].forEach((label, i) => all('[data-move]')[i].setAttribute('aria-label', words[label]));
}

function setPanel(open) {
  panel.hidden = !open;
  find('#toggle-panel').setAttribute('aria-expanded', String(open));
}

function showProblem(key) {
  const error = find('#error');
  error.hidden = !key;
  error.textContent = key ? dictionary[state.lang][key] : '';
}

function mount() {
  const controller = new AbortController();
  const { signal } = controller;
  const on = (target, event, listener) => target.addEventListener(event, listener, { signal });
  let renderer, sceneKit, sky, near, frame;
  let previousTime = 0;
  let pointer = null;
  let skyDirty = true;
  let ready = false;
  let boomScale = 1;
  let motionFollowsSystem = !params.has('reduceMotion');
  const heading = { ...start };
  const keys = new Set();
  const fingerKeys = new Map();
  const localDisposers = [];

  function dispose() {
    if (signal.aborted) return;
    controller.abort();
    cancelAnimationFrame(frame);
    near?.dispose();
    sky?.dispose();
    sceneKit?.dispose();
    renderer?.dispose();
    for (const release of localDisposers) release();
    delete root.dataset.ready;
  }

  async function launch() {
    const presetErrors = [...validatePreset(skyPreset), ...validatePreset(rainSkyPreset)];
    if (presetErrors.length) throw new Error(presetErrors.join('; '));
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    state.quality ??= narrow.matches ? 'mobile' : detectQuality(renderer);
    const camera = new THREE.PerspectiveCamera(49, 1, 0.05, 760);
    const look = new THREE.Vector3();
    const target = new THREE.Vector3();
    const { scene, sun, hemi, traveler, pose, light, canWalk } = sceneKit = createWinterScene();
    const observer = new ResizeObserver(() => resize());
    let warmed = false;
    let contextLost = false;
    let rainSkyActive = false;
    localDisposers.push(() => observer.disconnect());

    function resize() {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const caps = { high: 1.55, medium: 1.35, low: 1.2, mobile: 1.05, minimal: 0.85 };
      const cap = Math.min(caps[state.quality], narrow.matches ? 1.25 : Infinity);
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = clamp(49 + Math.max(0, 1.20 - camera.aspect) * 40, 49, 82);
      camera.updateProjectionMatrix();
    }

    function updateShadows() {
      const enabled = state.quality === 'high' || state.quality === 'medium';
      renderer.shadowMap.enabled = enabled;
      sun.castShadow = enabled;
    }

    resize();
    updateShadows();
    const data = loadSkyData();
    sky = new AincradSky({ renderer, scene, camera, preset: skyPreset, quality: state.quality, reduceFlicker: state.reduceMotion });
    const sampleSky = createSkySource(sky);
    const weather = {};
    const sampleWeather = () => {
      const sample = sampleSky();
      weather.type = state.type;
      weather.intensity = state.intensity;
      weather.windSpeed = state.windSpeed;
      weather.windDeg = state.windDeg;
      weather.hour = sample.hour;
      weather.brightness = sample.brightness;
      weather.quality = sample.quality;
      return weather;
    };
    near = createNearWeather({ renderer, scene, camera, source: sampleWeather, firstPerson: state.view === 'first', droplets: state.droplets, reduceMotion: state.reduceMotion });
    sun.target.position.set(0, 0, -6);

    function updateSceneWeather() {
      const wantsRainSky = state.type === 'rain' && state.intensity > 0;
      if (wantsRainSky !== rainSkyActive) {
        sky.setPreset(wantsRainSky ? rainSkyPreset : skyPreset);
        rainSkyActive = wantsRainSky;
      }
      const basedOn = { fog: 2.6, rain: 0.32, snow: 0.13, clear: 0 };
      sky.setFogScale(1 + basedOn[state.type] * state.intensity);
      sky.setReduceFlicker(state.reduceMotion);
      near.setOptions({ firstPerson: state.view === 'first', droplets: state.droplets, reduceMotion: state.reduceMotion });
    }

    function change(partial) {
      const oldQuality = state.quality;
      Object.assign(state, partial);
      if (oldQuality !== state.quality) {
        updateShadows();
        resize();
        sky.setQuality(state.quality);
      }
      skyDirty = true;
      paintUI();
    }

    function clearInput() {
      keys.clear();
      fingerKeys.clear();
      pointer = null;
    }

    function jump(location) {
      Object.assign(heading, location);
      boomScale = 1;
      clearInput();
      canvas.focus({ preventScroll: true });
    }

    function clean(show) {
      change({ clean: show });
      canvas.blur();
      clearInput();
    }

    function attachControls() {
      const click = (selector, handler) => on(find(selector), 'click', handler);
      const editorSelector = 'input, select, option, textarea, [contenteditable]';
      for (const button of all('[data-weather]')) on(button, 'click', () => change({ type: button.dataset.weather }));
      for (const button of all('[data-time]')) on(button, 'click', () => change({ hour: times[button.dataset.time] }));
      for (const button of all('[data-view]')) on(button, 'click', () => change({ view: button.dataset.view }));
      for (const [key, location] of Object.entries(viewpoints)) click('#teleport-' + key, () => jump(location));
      for (const [id, key] of [['intensity', 'intensity'], ['wind-speed', 'windSpeed'], ['wind-deg', 'windDeg']]) {
        on(find('#' + id), 'input', ({ currentTarget }) => change({ [key]: Number(currentTarget.value) }));
      }
      on(find('#quality'), 'change', ({ currentTarget }) => change({ quality: currentTarget.value }));
      on(find('#droplets'), 'change', ({ currentTarget }) => change({ droplets: currentTarget.checked }));
      on(find('#reduce-motion'), 'change', ({ currentTarget }) => {
        motionFollowsSystem = false;
        change({ reduceMotion: currentTarget.checked });
      });
      on(motion, 'change', ({ matches }) => {
        if (motionFollowsSystem) change({ reduceMotion: matches });
      });
      click('#toggle-panel', () => {
        setPanel(panel.hidden);
        clearInput();
      });
      click('#language', () => change({ lang: state.lang === 'zh' ? 'en' : 'zh' }));
      click('#turn-around', () => { heading.yaw += Math.PI; });
      click('#reset-view', () => jump(start));
      click('#pause', () => change({ paused: !state.paused }));
      click('#hide-ui', () => clean(true));
      click('#show-ui', () => clean(false));
      on(window, 'keydown', (event) => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const target = event.target instanceof Element ? event.target : null;
        const editor = target?.closest(editorSelector);
        const focusedButton = target?.closest('button');
        if (editor && event.code !== 'Escape') return;
        if (focusedButton && (movementKeys.has(event.code) || event.code === 'Space')) return;
        if (movementKeys.has(event.code)) {
          if (event.repeat && !keys.has(event.code)) return;
          event.preventDefault();
          keys.add(event.code);
          return;
        }
        if (event.repeat) return;
        switch (event.code) {
          case 'KeyH': clean(!state.clean); break;
          case 'KeyV': change({ view: state.view === 'first' ? 'third' : 'first' }); break;
          case 'KeyR': heading.yaw += Math.PI; break;
          case 'Home': event.preventDefault(); jump(start); break;
          case 'Space': event.preventDefault(); change({ paused: !state.paused }); break;
          case 'Escape':
            if (state.clean) clean(false);
            else {
              setPanel(false);
              clearInput();
              canvas.focus({ preventScroll: true });
            }
            break;
        }
      });
      on(window, 'keyup', (event) => keys.delete(event.code));
      on(window, 'blur', clearInput);
      on(document, 'visibilitychange', () => { previousTime = 0; clearInput(); });
      on(document, 'focusin', ({ target }) => {
        if (target instanceof Element && target.closest(editorSelector + ', button')) keys.clear();
      });
      on(narrow, 'change', () => { clearInput(); resize(); });

      on(canvas, 'pointerdown', (event) => {
        if (pointer || event.button !== 0) return;
        canvas.focus({ preventScroll: true });
        canvas.setPointerCapture(event.pointerId);
        pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0 };
      });
      on(canvas, 'pointermove', (event) => {
        if (pointer?.id !== event.pointerId) return;
        const dx = event.clientX - pointer.x;
        const dy = event.clientY - pointer.y;
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.travel += Math.abs(dx) + Math.abs(dy);
        heading.yaw -= dx * 0.0045;
        heading.pitch = clamp(heading.pitch + dy * 0.0038, -1.15, 1.13);
      });
      on(canvas, 'pointerup', (event) => {
        if (pointer?.id !== event.pointerId) return;
        if (state.clean && pointer.travel < 5) clean(false);
        pointer = null;
      });
      on(canvas, 'pointercancel', (event) => {
        if (pointer?.id === event.pointerId) pointer = null;
      });
      on(canvas, 'lostpointercapture', (event) => {
        if (pointer?.id === event.pointerId) pointer = null;
      });
      for (const button of all('[data-move]')) {
        on(button, 'pointerdown', (event) => {
          event.preventDefault();
          button.setPointerCapture(event.pointerId);
          fingerKeys.set(event.pointerId, button.dataset.move);
        });
        for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
          on(button, event, ({ pointerId }) => fingerKeys.delete(pointerId));
        }
        on(button, 'click', (event) => {
          if (event.detail !== 0) return;
          keys.add(button.dataset.move);
          updateCamera(0.11);
          keys.delete(button.dataset.move);
        });
      }
      observer.observe(canvas);
    }

    function updateCamera(dt) {
      const held = (code) => {
        if (keys.has(code)) return true;
        for (const finger of fingerKeys.values()) if (finger === code) return true;
        return false;
      };
      const yaw = Number(held('ArrowLeft')) - Number(held('ArrowRight'));
      const pitch = Number(held('ArrowUp')) - Number(held('ArrowDown'));
      heading.yaw += yaw * dt * 1.77;
      heading.pitch = clamp(heading.pitch + pitch * dt * 1.21, -1.15, 1.13);
      const ahead = Number(held('KeyW')) - Number(held('KeyS'));
      const side = Number(held('KeyD')) - Number(held('KeyA'));
      const amount = Math.hypot(ahead, side);
      const sx = Math.sin(heading.yaw);
      const cz = Math.cos(heading.yaw);
      let moved = false;
      if (amount > 0) {
        const meters = 4.1 * dt / amount;
        const dx = (side * cz - ahead * sx) * meters;
        const dz = (-side * sx - ahead * cz) * meters;
        if (canWalk(heading.x + dx, heading.z)) { heading.x += dx; moved = dx !== 0; }
        if (canWalk(heading.x, heading.z + dz)) { heading.z += dz; moved ||= dz !== 0; }
      }
      const y = groundAt(heading.x, heading.z);
      traveler.position.set(heading.x, y, heading.z);
      traveler.rotation.y = heading.yaw;
      const third = state.view === 'third';
      let camX = heading.x;
      let camZ = heading.z;
      let elevation = 1.69;
      let tilt = heading.pitch;
      if (third) {
        const distance = 5.4;
        const offset = camera.aspect < 0.72 ? 0.93 : 1.17;
        const backX = sx * distance + cz * offset;
        const backZ = cz * distance - sx * offset;
        let safeScale = 0;
        // Check the full boom, since a clear endpoint can still be behind a wall.
        for (let i = 1; i <= 16; i++) {
          const fraction = i / 16;
          const x = heading.x + backX * fraction;
          const z = heading.z + backZ * fraction;
          if (!canWalk(x, z, 0.26)) break;
          safeScale = fraction;
        }
        const recovery = state.reduceMotion ? 1 : Math.min(1, dt * 8);
        boomScale = Math.min(safeScale, lerp(boomScale, safeScale, recovery));
        const room = THREE.MathUtils.smoothstep(boomScale, 0.12, 0.65);
        camX += backX * boomScale;
        camZ += backZ * boomScale;
        elevation = lerp(1.69, 2.54, room);
        tilt = clamp(heading.pitch - 0.145 * room, -1.22, 1.13);
      }
      traveler.visible = third && boomScale >= 0.21;
      pose(state.paused ? 0 : dt, moved && !state.paused, state.reduceMotion);
      look.set(-sx * Math.cos(tilt), Math.sin(tilt), -cz * Math.cos(tilt));
      camera.position.set(camX, Math.max(y, groundAt(camX, camZ)) + elevation, camZ);
      camera.lookAt(target.copy(camera.position).add(look));
      camera.updateMatrixWorld();
    }

    function draw(timestamp) {
      const dt = previousTime ? Math.min(0.05, Math.max(0, (timestamp - previousTime) / 1000)) : 0;
      previousTime = timestamp;
      updateCamera(dt);
      if (skyDirty) updateSceneWeather();
      const animationStep = state.paused ? 0 : dt;
      sky.update(midnight + Math.round(state.hour * 3_600_000), animationStep);
      sky.applyLighting({ sun, hemi, fog: scene.fog, scene, distance: 49 });
      const daylight = 1 - sky.lighting.night;
      light(daylight);
      near.update(animationStep);
      renderer.render(scene, camera);
      skyDirty = false;
      if (!ready) {
        ready = true;
        root.dataset.ready = 'true';
        find('#loading').hidden = true;
      }
      frame = requestAnimationFrame(draw);
    }

    on(canvas, 'webglcontextlost', (event) => {
      event.preventDefault();
      contextLost = true;
      cancelAnimationFrame(frame);
      ready = false;
      delete root.dataset.ready;
      showProblem('context');
      clearInput();
    });
    on(canvas, 'webglcontextrestored', () => {
      contextLost = false;
      showProblem();
      previousTime = 0;
      if (warmed) frame = requestAnimationFrame(draw);
    });
    setPanel(!narrow.matches);
    attachControls();
    paintUI();
    updateCamera(0);
    sky.setEnvironment(false);
    updateSceneWeather();
    sky.update(midnight + Math.round(state.hour * 3_600_000), 0);
    await data;
    if (signal.aborted) return;
    await sky.precompile();
    if (signal.aborted) return;
    warmed = true;
    if (!contextLost) frame = requestAnimationFrame(draw);
  }

  showProblem();
  find('#loading').hidden = false;
  paintUI();
  launch().catch((error) => {
    if (signal.aborted) return;
    dispose();
    find('#loading').hidden = true;
    showProblem('failed');
    console.error(error);
  });
  return { dispose };
}

let demo = mount();
window.addEventListener('pagehide', () => demo.dispose());
window.addEventListener('pageshow', ({ persisted }) => { if (persisted) demo = mount(); });
