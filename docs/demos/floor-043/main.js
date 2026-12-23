import { town, index as addresses, townView, uses, wards, shops as parcels } from './town-plan.js';
let address = null,
  angleMode = 'street';
function visit(id, view = 'street') {
  const q = addresses.get(id);
  if (!q || !['street', 'back', 'roof'].includes(view)) return false;
  if (q.type === 0 && q.store >= 0 && view === 'street') {
    inspect(q.store);
    return true;
  }
  go('M02', -1, q, view);
  return true;
}
import { biomes, habitatIds, state, habitats } from './habitats.js';
import { retail, shopLots, streets, shopCamera, closestShop } from './districts.js';
import { clock, weather, tick, gust } from './field-events.js';
import { locate } from './field-plan.js';
import { flow } from './petal-drift.js';
import { realmScenes, floorAt as footing } from './realm.js';
import { worlds } from './realm-plan.js';
import { performanceMeter, screenBudget } from './viewer-performance.js';
import { meadows, fields } from './bloom.js';
import { phases, crownHall } from './crown-hall.js';
import { eggDuration, shellState, stages } from './hatch.js';
import { floor as hallFloor } from './flight.js';
import { duskStreet } from './evening.js';
import { waterfront } from './harbor.js';
import { overhead } from './spire.js';
import { openWater } from './horizon.js';
import { wheelCourt } from './yard.js';
import { studio } from './studio.js';
import { T, pi, cos, sin } from './kit.js';
import { step, point, center, tower } from './layout.js';
import { climate, time } from './sky.js';
import { buildTower } from './tower.js';
import { buildCity } from './city.js';
import { wild } from './wild.js';
import { views } from './views.js';
import { blossom } from './nectar.js';
let macro = null;
function closely() {
  const i = fields.indexOf(current.id);
  if (i < 0) return false;
  if (macro) {
    camera.position.copy(macro.eye);
    camera.rotation.copy(macro.angles);
    camera.zoom = macro.zoom;
    pivot.copy(macro.pivot);
    macro = null;
  } else {
    const [x, r] = locate(i, camera.position);
    const q = blossom(i, x, r + 1.3, 2.35);
    if (!q) return false;
    macro = {
      eye: camera.position.clone(),
      angles: camera.rotation.clone(),
      zoom: camera.zoom,
      pivot: pivot.clone(),
    };
    const a = (i + 0.5) * step;
    pivot.fromArray(point(a, q.r, q.x + 0.095, q.y + (i === 1 ? -0.16 : 0.018)));
    camera.position.fromArray(point(a, q.r - 0.59, q.x + 0.058, q.y + (i === 1 ? 0.19 : 0.415)));
    camera.lookAt(pivot);
    camera.zoom = i === 1 ? 2.02 : 2.98;
  }
  camera.updateProjectionMatrix();
  modes();
  dirty = true;
  return true;
}
let shop = -1;
function inspect(n) {
  if (!Number.isInteger(n)) return;
  const idx = ((n % shopLots.length) + shopLots.length) % shopLots.length;
  go('M02', idx);
}
let quality = 'auto',
  budget = innerWidth < 790 ? 0.67 : 1;
const isGarden = (id) => worlds.includes(id) || fields.includes(id);
function advance(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 90) return false;
  flow.value += seconds * weather(clock.value + seconds * 0.5);
  tick(seconds);
  time.value += seconds;
  dirty = true;
  return true;
}
let phase = 0,
  hall,
  elapsedEgg = 0,
  previewEgg = false;
const inEgg = () => current.id === 'T02' && eggDuration(phase) > 0;
function toggleEgg() {
  previewEgg = !previewEgg;
  last = 0;
  dirty = true;
  modes();
}
function advanceEgg(dt) {
  if (!inEgg() || !previewEgg) return;
  elapsedEgg = Math.min(eggDuration(phase), elapsedEgg + dt);
  const state = shellState(phase, elapsedEgg);
  if (!state.remaining) {
    showPhase(state.next);
    return;
  }
  dirty = true;
}
function showEggTime() {
  const node = by('eggClock');
  if (!node) return;
  const t = Math.ceil(eggDuration(phase) - elapsedEgg);
  const label = t + (en ? ' s' : ' 秒');
  if (node.textContent !== label) node.textContent = label;
}
const topView = (id) => id === 'T02' || id === 'T03';
function modes() {
  const id = current.id,
    bar = by('modes');
  bar.replaceChildren();
  const option = ([zh, eng], active, fn) => {
    const btn = document.createElement('button');
    btn.textContent = en ? eng : zh;
    btn.setAttribute('aria-pressed', active);
    btn.onclick = () => {
      fn();
      if (!panel.open) canvas.focus();
    };
    bar.append(btn);
  };
  const index = habitatIds.indexOf(id);
  if (index >= 0) {
    const picker = document.createElement('select');
    picker.setAttribute('aria-label', en ? 'Realms' : '五境');
    for (const [i, row] of biomes.entries())
      picker.add(new Option(row[+en], worlds[i], false, i === index));
    picker.onchange = () => go(picker.value);
    bar.append(picker);
    option([motion ? '暫停 P' : '播放 P', motion ? 'Pause P' : 'Play P'], !motion, () => {
      motion = !motion;
      dirty = true;
      modes();
    });
    option(['花海', 'Meadow'], false, () => go(['F07', 'F01', 'F09', 'F08', 'F06'][index]));
    option(['五行地圖', 'Atlas'], false, () => go('M01'));
  } else if (id === 'M01') {
    biomes.forEach(([zh, eng], i) =>
      option([zh[0] + '境', eng.split(' ')[0]], false, () => go(habitatIds[i])),
    );
  } else if (['F02', 'M03', 'F03', 'F04', 'F05'].includes(id)) {
    option(['瀏覽五行世界', 'Explore realm'], false, () =>
      go(habitatIds[['F02', 'M03', 'F03', 'F04', 'F05'].indexOf(id)]),
    );
  }
  if (topView(id)) {
    for (const i of stages) option(phases[i], id === 'T02' && i === phase, () => showPhase(i));
    option(['上行門', 'Ascent'], id === 'T03', () => go('T03'));
    if (inEgg()) {
      const label = previewEgg
        ? ['暫停 P', 'Pause P']
        : elapsedEgg
          ? ['繼續 P', 'Resume P']
          : ['預覽孵化 P', 'Hatch P'];
      option(label, previewEgg, toggleEgg);
      const timer = document.createElement('span');
      timer.id = 'eggClock';
      bar.append(timer);
      showEggTime();
      if (elapsedEgg > 0 && !previewEgg)
        option(['重看', 'Restart'], false, () => {
          elapsedEgg = 0;
          toggleEgg();
        });
    }
  }
  if (fields.includes(id)) {
    option(['五行世界', 'Realms'], false, () => go(worlds[[1, 4, 0, 3, 2][fields.indexOf(id)]]));
    const colors = document.createElement('select');
    colors.setAttribute('aria-label', en ? 'Meadow' : '花海');
    for (const v of fields) {
      const item = views.find((q) => q.id === v);
      colors.add(new Option(name(item), v, false, id === v));
    }
    colors.onchange = () => go(colors.value);
    bar.append(colors);
    option(['陣風 G', 'Gust G'], false, () => {
      gust();
      if (!motion) advance(2.3);
      dirty = true;
    });
    option([motion ? '暫停 P' : '播放 P', motion ? 'Pause P' : 'Play P'], !motion, () => {
      motion = !motion;
      dirty = true;
      modes();
    });
    option(macro ? ['返回 N', 'Back N'] : ['賞花 N', 'Close-up N'], !!macro, closely);
  }
  if (id === 'M02') {
    option(['地籍與樹木', 'Town index'], !!address, () => directory());
    if (address) {
      option(['‹', '‹'], false, () => adjacent(-1));
      option(['正面', 'Front'], angleMode === 'street', () => visit(address.id));
      if (address.rear) option(['配套', 'Yard'], false, () => visit(address.rear));
      option(
        address.type === 4 ? ['另一側', 'Other side'] : ['背巷', 'Rear'],
        angleMode === 'back',
        () => visit(address.id, 'back'),
      );
      option(address.type === 4 ? ['樹冠', 'Canopy'] : ['屋頂', 'Above'], angleMode === 'roof', () =>
        visit(address.id, 'roof'),
      );
      const supplier = parcels.find((s) => s.rear === address.id);
      if (supplier || address.owner)
        option(['前店', 'Shop'], false, () => visit(supplier?.id ?? address.owner));
      option(['›', '›'], false, () => adjacent(1));
      option(['俯瞰', 'City'], false, () => go('M02'));
    } else {
      const menu = document.createElement('select');
      menu.setAttribute('aria-label', en ? 'Shop directory' : '店鋪名錄');
      menu.add(new Option(en ? 'All shops' : '全部店鋪', '-1'));
      for (const [n, q] of shopLots.entries()) {
        menu.add(new Option(n + 1 + ' · ' + streets[q.i][+en] + ' / ' + q.title[+en], String(n)));
      }
      menu.value = String(shop);
      menu.onchange = () => {
        if (menu.value === '-1') go('M02');
        else inspect(Number(menu.value));
        canvas.focus();
      };
      bar.append(menu);
      if (shop >= 0) option(['‹', '‹'], false, () => inspect(shop - 1));
      streets.forEach(([zh, english], i) =>
        option([zh + '街', english], shopLots[shop]?.i === i, () =>
          inspect(shopLots.findIndex((q) => q.i === i && q.j >= 10)),
        ),
      );
      if (shop >= 0) {
        const q = parcels.find((v) => v.store === shop);
        option(['後門', 'Rear'], false, () => visit(q.id, 'back'));
        if (q.rear) option(['後街', 'Yard'], false, () => visit(q.rear));
        option(['›', '›'], false, () => inspect(shop + 1));
        option(['俯瞰', 'City'], false, () => go('M02'));
      }
    }
  }
  bar.hidden = !bar.childElementCount;
}
function showPhase(i) {
  const reset = current.id !== 'T02' || !!eggDuration(i) !== inEgg();
  phase = i;
  elapsedEgg = 0;
  previewEgg = false;
  if (reset) go('T02');
  else wording();
}
const canvas = document.querySelector('canvas');
const $ = (s) => document.querySelector(s),
  by = (id) => document.getElementById(id);
if (!canvas.getContext('webgl2', { alpha: true, antialias: true })) {
  by('loading').textContent = '需要啟用 WebGL 2 · Please enable WebGL 2';
  throw Error('WebGL 2 unavailable');
}
const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.info.autoReset = false;
const meter = performanceMeter(renderer);
window.floor43 = Object.freeze({
  get performance() {
    return meter.read();
  },
});
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(52, innerWidth / innerHeight, 0.22, 18000);
const shops = retail(scene);
const flowers = meadows(scene),
  landforms = habitats(scene);
const realms = realmScenes(scene, landforms);
const light = climate(scene, renderer);
const finish = studio(renderer, scene);
const spire = buildTower(scene);
const background = new T.Group();
scene.add(background);
let city;
const landscape = wild(scene);
const yard = wheelCourt(scene),
  harbor = waterfront(scene),
  deck = overhead(scene),
  ocean = openWater(scene);
let eveningAvenue,
  compressed = true;
const third = ['S05', 'S06', 'T01'];
const sites = ['C02', 'S02', 'S04'];

const text = {
  title: ['星芒花海與孤塔', 'Starbloom Fields and the Lone Tower'],
  home: ['全層地圖', 'Floor atlas'],
  sun: ['切換日暮', 'Day / dusk'],
  names: ['地圖標記', 'Map labels'],
  lens: ['切換構圖與實距（L）', 'Toggle compressed / true distance (L)'],
  help: ['操作說明', 'Controls'],
  plus: ['放大', 'Zoom in'],
  minus: ['縮小', 'Zoom out'],
  reset: ['重設視角', 'Reset view'],
  close: ['關閉', 'Close'],
  next: ['下一機位', 'Next view'],
  back: ['上一機位', 'Previous view'],
  pick: ['選擇機位', 'Choose view'],
  map: ['直徑 5.80 km　／　11 區', '5.80 km　/　11 zones'],
  inspect: ['自由鏡頭　·　拖曳環視', 'Free camera　·　Drag to look'],
  instructions: [
    '地圖環境瀏覽　·　不讀寫遊戲進度\n選擇下方地名切換機位。五梭城可查門牌、商店、後巷及樹木。\n\n拖曳環視，滾輪或雙指縮放。全景可右鍵拖移。WASD 移動，Q / E 升降，Shift 加速。\n花海按 N 近看花朵、G 看陣風。P 暫停或播放環境動畫。\n方向鍵左右切換機位，R 重設鏡頭，H 隱藏介面，暮色望塔街按 L 切換實距。\n\n塔頂圓廳可選黑蛋與黑白蛋，按 P 預覽孵化或暫停。\n自由鏡頭沒有碰撞限制。',
    'Environment viewer · No game saves\nChoose a view below. Open the city to inspect shops, back lanes and trees.\n\nDrag to look, pinch or scroll to zoom. Right-drag to pan the atlas. Move with WASD, Q / E for height, Shift for speed.\nIn a meadow use N for a close-up and G for wind. P pauses or resumes motion.\nArrows change views. R resets, H hides controls, L switches distance at dusk on Tower Avenue.\n\nIn the Crown Hall select an egg and press P to preview or pause hatching.\nFree camera without collision.',
  ],
};
let en = new URLSearchParams(location.search).get('lang') === 'en',
  current = views[0],
  atlas = true,
  evening = false,
  labels = true,
  dirty = true;
const t = (k) => text[k][+en],
  name = (v) => (en ? v.name_en : v.name_zh);
const panel = by('panel'),
  pins = [],
  keys = new Set(),
  pointers = new Map(),
  pivot = new T.Vector3();
const marker = (id, a, r, color) => {
  const el = document.createElement('button'),
    v = views.find((s) => s.id === id);
  el.style.setProperty('--t', color);
  by('pins').append(el);
  el.onclick = () => go(v.id);
  pins.push([el, v, new T.Vector3(...point(a, r))]);
};
marker('M02', 0, 0, '#ffe2a1');
['F02', 'M03', 'F03', 'F04', 'F05'].forEach((id, i) =>
  marker(
    id,
    step * i,
    i === 1 ? 1935 : 1710,
    ['#ffce55', '#73d9ff', '#99db71', '#ff7c41', '#f4b783'][i],
  ),
);
['F01', 'F06', 'F07', 'F08', 'F09'].forEach((id, i) =>
  marker(id, step * (i + 0.5), 2180, ['#a5cfff', '#c8a3ff', '#fff9df', '#ffbc77', '#ffa5bc'][i]),
);
function wording() {
  modes();
  document.documentElement.lang = en ? 'en' : 'zh-Hant';
  document.title = '043 · ' + t('title') + (en ? ' · Environment viewer' : ' · 地圖瀏覽');
  by('kind').textContent = en ? 'MAP VIEWER' : '地圖瀏覽';
  $('h1').textContent = t('title');
  by('lang').textContent = en ? '繁' : 'EN';
  for (const el of document.querySelectorAll('[data-i]')) {
    el.title = t(el.dataset.i);
    el.setAttribute('aria-label', el.title);
  }
  for (const [el, v] of pins)
    el.textContent = v.id === 'M03' ? (en ? 'Mirror Sea' : '水 · 鏡堤') : name(v);
  $('#pick b').textContent = current.id;
  $('#pick span').textContent = name(current);
  if (shop >= 0)
    $('#pick span').textContent =
      shopLots[shop].title[+en] + '  ' + (shop + 1) + ' / ' + shopLots.length;
  if (address) $('#pick span').textContent = address.id + ' · ' + address.name + ' · ' + address.form;
  by('pick').title = t('pick');
  by('info').textContent = atlas ? t('map') : t('inspect');
  if (inEgg())
    by('info').textContent = en ? 'Shell study · P to play or pause' : '孵化預覽 · P 播放或暫停';
  if (sites.includes(current.id))
    by('info').textContent = en ? '4 YARD　5 QUAY　6 SPIRE' : '4 製輪院　5 水門　6 暮塔';
  if (['C01', 'S01', 'S03'].includes(current.id))
    by('info').textContent = en ? '1 PLAZA　2 AVENUE　3 GATE' : '1 廣場　2 望塔街　3 五紋銅門';
  if (third.includes(current.id))
    by('info').textContent = en ? '7 GATE　8 DUSK　9 STAIRS' : '7 開門　8 暮街　9 雙梯';
  if (fields.includes(current.id))
    by('info').textContent = en ? 'N · Close-up　G · Gust' : 'N · 賞花　G · 陣風';
  by('lens').hidden = current.id !== 'S06';
  by('lens').setAttribute('aria-pressed', compressed);
  if (current.id === 'S06')
    by('info').textContent = compressed
      ? en
        ? 'L · COMPRESSED VIEW'
        : 'L · 參考圖構圖'
      : en
        ? 'L · TRUE DISTANCE'
        : 'L · 實際距離';
  by('pins').hidden = !labels || current.id !== 'M01';
  by('names').hidden = current.id !== 'M01';
  by('names').setAttribute('aria-pressed', labels);
  by('sun').setAttribute('aria-pressed', evening);
  dirty = true;
}
function closeView() {
  return (
    /^[FEW]/.test(current.id) ||
    address ||
    shop >= 0 ||
    topView(current.id) ||
    third.includes(current.id) ||
    sites.includes(current.id) ||
    ['C01', 'S01', 'S03', 'S05'].includes(current.id)
  );
}
function resize() {
  const a = innerWidth / innerHeight;
  const ratio = screenBudget(innerWidth, innerHeight, devicePixelRatio, quality, budget);
  if (
    renderer.getPixelRatio() !== ratio ||
    canvas.width !== Math.floor(innerWidth * ratio) ||
    canvas.height !== Math.floor(innerHeight * ratio)
  )
    renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
  camera.aspect = a;
  camera.fov =
    (2 *
      Math.atan(
        Math.tan(((address ? (angleMode === 'roof' ? 56 : 81) : current.fov) * pi) / 360) /
          Math.min(
            1,
            atlas ? a * 1.12 : Math.max(0.65, ['S04', 'T01'].includes(current.id) ? a / 0.8 : a),
          ),
      ) *
      180) /
    pi;
  camera.clearViewOffset();
  if (current.id === 'S02' || current.id === 'S04') {
    const offset =
      (current.id === 'S02' ? 0.142 : -0.282) *
      Math.min(1, Math.tan((current.fov * pi) / 360) / Math.tan((camera.fov * pi) / 360));
    camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * offset, innerWidth, innerHeight);
  }
  if (['S03', 'S05'].includes(current.id)) {
    const offset = (0.5 * (6.74 / 81)) / Math.tan((camera.fov * pi) / 360);
    camera.setViewOffset(innerWidth, innerHeight, 0, -innerHeight * offset, innerWidth, innerHeight);
  }
  camera.updateProjectionMatrix();
  dirty = true;
}
function release() {
  keys.clear();
  pointers.clear();
}
function go(id, storeIndex = -1, site = null, angle = 'street') {
  macro = null;
  previewEgg = false;
  elapsedEgg = 0;
  townShadow = null;
  pressure = 0;
  last = 0;
  address = site;
  angleMode = angle;
  shop = storeIndex;
  const v = views.find((s) => s.id === id) || views[0];
  current = v;
  id = v.id;
  if (id === 'S06') compressed = true;
  document.body.classList.toggle('atlas', id === 'M01');
  atlas = id.startsWith('M') && shop < 0 && !site;
  evening = v.dusk;
  release();
  const view = site ? townView(site, angle) : shop >= 0 ? shopCamera(shop) : v;
  camera.position.fromArray(view.eye);
  pivot.fromArray(view.target);
  if (inEgg()) {
    camera.position.fromArray(point(step, tower - 10.6, 0, hallFloor + 4.18));
    pivot.fromArray(point(step, tower, 0, hallFloor + 2.48));
  }
  camera.rotation.order = 'YXZ';
  camera.lookAt(pivot);
  camera.near = atlas ? 5 : address || shop >= 0 ? 0.32 : 0.16;
  camera.zoom = 1;
  spire.open(+(id === 'S05' || id === 'T01'));
  spire.upper(+(id === 'T03'));
  light.set(evening, atlas);
  canvas.focus({ preventScroll: true });
  wording();
  resize();
}
const projected = new T.Vector3();
let lastGardenShadow = -1;
let townShadow = null;
const shadowPosition = new T.Vector3();
function render(waterOnly) {
  renderer.info.reset();
  const p = camera.position;
  const zone = habitatIds.indexOf(current.id);
  landforms(p, zone);
  const inside = Math.hypot(p.x - center[0], p.z - center[2]) < 65;
  spire.spray.visible = current.id === 'S03' || current.id === 'S05';
  spire.roof.visible = !atlas && p.y < 380 && !['C01', 'S03', 'S05'].includes(current.id);
  spire.stair.visible = inside || current.id === 'S05' || current.id === 'T01';
  spire.hall.visible = inside || current.id === 'S05';
  light.dome.visible = current.id !== 'M01';
  light.focus(p, address || shop >= 0 ? 'shop' : current.id);
  yard.visible = current.id === 'C02';
  harbor.visible = current.id === 'S02';
  deck.visible = harbor.visible || current.id === 'S04';
  spire.distant(deck.visible);
  if (current.id === 'S06') eveningAvenue ??= duskStreet(scene);
  if (eveningAvenue) eveningAvenue(current.id === 'S06', evening, p);
  spire.showInterior(current.id);
  ocean(current.id);
  if (sites.includes(current.id) || ['T01', 'S06'].includes(current.id)) spire.roof.visible = false;
  const top = topView(current.id);
  spire.root.visible = !top;
  if (top) {
    hall ??= crownHall(scene);
    spire.roof.visible = false;
  }
  if (hall) {
    const egg = inEgg() ? shellState(phase, elapsedEgg) : null;
    if (egg) showEggTime();
    hall(
      top,
      current.id === 'T02' ? (egg ? (egg.dual ? 3 : 1) : phase) : 0,
      current.id === 'T03',
      p,
      egg,
    );
  }
  shops(shop);
  const inField = fields.includes(current.id);
  background.visible =
    (!inField && zone < 0) ||
    Math.hypot(p.x, p.z) < 1100 ||
    p.y > 80 ||
    p.x * sin(camera.rotation.y) + p.z * cos(camera.rotation.y) > 0;
  if (background.visible) {
    city ??= buildCity(background);
    city(p, atlas, address ? 'town' : shop >= 0 ? 'shop' : current.id, compressed);
  }
  flowers(p, current.id, budget, evening, camera);
  realms.update(zone, p, budget, camera);
  if (address || shop >= 0 || /^[FEW]/.test(current.id)) spire.roof.visible = false;
  // 從廣場向外看，視錐止於市區霧層內，天空同步縮入遠裁面。
  const localPlaza = current.id === 'C01' && p.length() < 126;
  const localTown = !!address || shop >= 0;
  const far = localTown ? 1280 : localPlaza ? 820 : 18000;
  if (camera.far !== far) {
    camera.far = far;
    camera.updateProjectionMatrix();
  }
  light.dome.scale.setScalar(localTown ? 0.096 : localPlaza ? 0.06 : 1);

  renderer.shadowMap.enabled = !atlas;
  camera.updateMatrixWorld();
  landscape(p, atlas, current.id, camera);
  scene.userData.lightRegion = address
    ? address.id + angleMode + Number(evening)
    : shop >= 0
      ? 'lot' + shop
      : zone >= 0
        ? 'field' + zone + '-' + Math.round(state[zone].power * 2) + '-' + state[zone].revision
        : '';
  scene.userData.townInspection = !!address;
  scene.userData.flowerFocus = macro ? camera.position.distanceTo(pivot) : 0;
  scene.userData.meadowEco = (inField || zone >= 0) && budget < 0.75;
  if ((inField || zone >= 0) && clock.value - lastGardenShadow > (budget < 0.75 ? 0.4 : 0.18)) {
    lastGardenShadow = clock.value;
    waterOnly = false;
  }
  // 城內原地環視與縮放時，太陽和投影物都未移動。倒影仍需跟著鏡頭。
  const staticTown = localTown || ['C01', 'C02', 'S01'].includes(current.id);
  const shadowKey = staticTown
    ? [current.id, evening, shop, address?.id, background.visible].join('/')
    : null;
  scene.userData.stillTown = staticTown && townShadow === shadowKey && shadowPosition.equals(p);
  townShadow = shadowKey;
  shadowPosition.copy(p);
  finish(scene, camera, closeView(), address || shop >= 0 ? 'shop' : current.id, waterOnly);
  meter.record(current.id, quality, budget, scene.userData.mainStats);
  by('coord').textContent =
    'E ' + Math.round(p.x) + '　N ' + Math.round(-p.z) + '　↥ ' + Math.round(p.y) + ' m';
  $('#compass svg').style.transform = 'rotate(' + camera.rotation.y + 'rad)';
  if (current.id === 'M01' && labels)
    for (const [el, v, pos] of pins) {
      const q = projected.copy(pos).project(camera);
      el.hidden =
        !labels || current.id !== 'M01' || Math.abs(q.x) > 0.94 || Math.abs(q.y) > 0.87 || q.z > 1;
      el.style.left = (q.x + 1) * 50 + '%';
      el.style.top = (1 - q.y) * 50 + '%';
    }
  dirty = false;
}
function change(n) {
  go(views[(views.indexOf(current) + n + views.length) % views.length].id);
}
function zoom(f) {
  camera.zoom = T.MathUtils.clamp(camera.zoom * f, 0.68, atlas ? 12 : 5);
  camera.updateProjectionMatrix();
  dirty = true;
}
function show(help) {
  release();
  $('h2').textContent = t(help ? 'help' : 'pick');
  const list = $('section');
  list.replaceChildren();
  if (help) {
    const p = document.createElement('p');
    p.textContent = t('instructions');
    const label = document.createElement('label');
    label.textContent = en ? 'Graphics　' : '畫質　';
    const qualityList = document.createElement('select');
    for (const [key, zh, english] of [
      ['auto', '自動', 'Auto'],
      ['high', '高畫質', 'High'],
      ['eco', '節能', 'Eco'],
    ])
      qualityList.add(new Option(en ? english : zh, key, false, quality === key));
    qualityList.onchange = () => {
      quality = qualityList.value;
      budget = quality === 'eco' || (quality === 'auto' && innerWidth < 790) ? 0.67 : 1;
      pressure = 0;
      resize();
    };
    label.append(qualityList);
    list.append(label);
    list.append(p);
  } else
    for (const v of views) {
      const btn = document.createElement('button'),
        num = document.createElement('b');
      num.textContent = v.id;
      btn.append(num, name(v));
      if (v === current) btn.className = 'current';
      btn.onclick = () => {
        panel.close();
        go(v.id);
      };
      list.append(btn);
    }
  canvas.focus();
  panel.showModal();
}
const actions = {
  lens: () => {
    compressed = !compressed;
    wording();
  },
  help: () => show(true),
  pick: () => show(false),
  close: () => panel.close(),
  lang: () => {
    en = !en;
    wording();
  },
  names: () => {
    labels = !labels;
    wording();
  },
  sun: () => {
    evening = !evening;
    light.set(evening, atlas);
    wording();
  },
  home: () => go('M01'),
  reset: () => go(current.id, shop, address, angleMode),
  next: () => change(1),
  back: () => change(-1),
  plus: () => zoom(1.28),
  minus: () => zoom(1 / 1.28),
};
for (const [id, fn] of Object.entries(actions))
  by(id).onclick = () => {
    fn();
    if (!panel.open) canvas.focus();
  };
panel.addEventListener('cancel', (e) => {
  e.preventDefault();
  panel.close();
  canvas.focus();
});
panel.addEventListener('close', () => canvas.focus());
panel.addEventListener('click', (e) => {
  if (e.target === panel) panel.close();
});
function pan(dx, dz, dy = 0) {
  if (current.id === 'S06' && compressed) {
    compressed = false;
    wording();
  }
  const a = camera.rotation.y,
    delta = new T.Vector3(dx * cos(a) + dz * sin(a), dy, -dx * sin(a) + dz * cos(a));
  const y = footing(current.id, camera.position);
  if (y !== null && !dy) {
    const next = footing(current.id, camera.position.clone().add(delta));
    if (next !== null && camera.position.y - y < 3.25) delta.y = next - y;
  }
  camera.position.add(delta);
  pivot.add(delta);
  if (shop >= 0) {
    const next = closestShop(shop, camera.position);
    if (next !== shop) {
      shop = next;
      wording();
    }
  }
  dirty = true;
}
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(-0.001 * e.deltaY));
};
canvas.onpointerdown = (e) => {
  canvas.focus();
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
};
canvas.onpointerup =
  canvas.onpointercancel =
  canvas.onlostpointercapture =
    (e) => pointers.delete(e.pointerId);
canvas.onpointermove = (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  pointers.set(e.pointerId, e);
  if (pointers.size > 1) {
    const other = [...pointers.values()].find((o) => o !== e),
      dist = (q) => Math.max(2, Math.hypot(q.clientX - other.clientX, q.clientY - other.clientY));
    zoom(dist(e) / dist(prev));
    return;
  }
  const dx = e.clientX - prev.clientX,
    dy = e.clientY - prev.clientY;
  if (atlas) {
    if (e.buttons === 2) {
      const f = camera.position.distanceTo(pivot) / innerHeight / camera.zoom;
      pan(-dx * f, -dy * f);
    } else {
      const sph = new T.Spherical().setFromVector3(camera.position.clone().sub(pivot));
      sph.theta -= dx * 0.006;
      sph.phi = T.MathUtils.clamp(sph.phi - dy * 0.005, 0.0001, 1.48);
      camera.position.setFromSpherical(sph).add(pivot);
      camera.lookAt(pivot);
    }
  } else {
    camera.rotation.y -= (dx * 0.004) / camera.zoom;
    camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - (dy * 0.004) / camera.zoom, -1.565, 1.565);
  }
  dirty = true;
};
canvas.onkeydown = (e) => {
  if (
    panel.open ||
    e.isComposing ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    document.activeElement !== canvas
  )
    return;
  const k = e.key.toLowerCase();
  if (['w', 's', 'a', 'd', 'q', 'e', 'shift'].includes(k)) {
    keys.add(k);
    return;
  }
  if (e.repeat) return;
  if (['1', '2', '3'].includes(k)) go(['C01', 'S01', 'S03'][Number(k) - 1]);
  if (['7', '8', '9'].includes(k)) go(third[Number(k) - 7]);
  if (['4', '5', '6'].includes(k)) go(sites[Number(k) - 4]);
  if (k === 'arrowright') change(1);
  if (k === 'arrowleft') change(-1);
  if (fields.includes(current.id)) {
    if (k === 'n') closely();
    if (k === 'g') {
      gust();
      dirty = true;
      if (!motion) advance(2.3);
    }
  }
  if (k === 'p' && inEgg()) toggleEgg();
  if (k === 'r') go(current.id, shop, address, angleMode);
  if (
    k === 'p' &&
    ['S02', 'S04', 'S03', 'S05', 'F04', 'F05', 'E01', ...worlds, ...fields].includes(current.id)
  ) {
    motion = !motion;
    dirty = true;
  }
  if (k === 'p' && isGarden(current.id)) {
    modes();
  }
  if (k === 'l' && current.id === 'S06') actions.lens();
  if (k === 'h') document.body.classList.toggle('clean');
};
canvas.onkeyup = (e) => keys.delete(e.key.toLowerCase());
canvas.onblur = release;
window.addEventListener('blur', release);
document.addEventListener('visibilitychange', () => {
  release();
  last = 0;
  pressure = 0;
});
window.addEventListener('resize', resize);
let pressure = 0;
let last = 0,
  lastWave = 0,
  motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame(now) {
  const frameDt = last ? Math.max(0, (now - last) / 1000) : 0,
    dt = Math.min(0.05, frameDt);
  last = now;
  if (panel.open || document.hidden) {
    last = 0;
    requestAnimationFrame(frame);
    return;
  }
  advanceEgg(Math.min(0.35, frameDt));
  if (keys.size) {
    const speed =
        (atlas
          ? 830
          : address || shop >= 0
            ? 4.3
            : fields.includes(current.id)
              ? 2.6
              : worlds.includes(current.id)
                ? 4.5
                : 18) *
        dt *
        (keys.has('shift') ? 5 : 1),
      down = (k) => (keys.has(k) ? speed : 0);
    pan(down('d') - down('a'), down('s') - down('w'), down('e') - down('q'));
  }
  const coast = ['S02', 'S04', 'S03', 'S05', 'F04', 'E01', ...worlds, ...fields].includes(current.id);
  if (
    isGarden(current.id) &&
    frameDt > 0 &&
    quality === 'auto' &&
    motion &&
    !document.hidden &&
    !panel.open
  ) {
    const slow = frameDt > 0.034,
      fast = frameDt < 0.019;
    pressure = slow ? Math.max(0, pressure) + 1 : fast ? Math.min(0, pressure) - 1 : 0;
    if (budget === 1 && pressure >= 27) {
      budget = 0.67;
      pressure = 0;
      resize();
    } else if (budget < 1 && innerWidth >= 790 && pressure < -285) {
      budget = 1;
      pressure = 0;
      resize();
    }
  }
  const playing = coast && motion && !document.hidden && !panel.open;
  if (playing) time.value += dt;
  if (motion && !document.hidden && !panel.open) {
    const elapsed = Math.min(0.35, frameDt);
    flow.value += weather() * elapsed;
    tick(elapsed);
  }
  if (dirty || (playing && now - lastWave >= (isGarden(current.id) ? 1000 / 60 : 40))) {
    lastWave = now;
    render(!dirty);
  }
  requestAnimationFrame(frame);
}
window.addEventListener('hashchange', () => go(location.hash.slice(1) || 'M01'));
window.addEventListener('floor43-props-ready', () => {
  townShadow = null;
  dirty = true;
});
const args = new URLSearchParams(location.search);
if (args.get('quality') === 'high') {
  quality = 'high';
  budget = 1;
}
if (args.get('quality') === 'eco') {
  budget = 0.67;
  quality = 'eco';
}
const entryField = fields.indexOf(location.hash.slice(1));
const phaseIndex = Number(args.get('phase'));
if (Number.isInteger(phaseIndex) && phaseIndex >= 0 && phaseIndex < phases.length) phase = phaseIndex;
const storeNumber = Number(args.get('shop'));
const located = args.has('lot') && visit(args.get('lot'), args.get('view') || 'street');
if (!located) {
  if (Number.isInteger(storeNumber) && storeNumber >= 1 && storeNumber <= shopLots.length)
    inspect(storeNumber - 1);
  else go(location.hash.slice(1) || 'F01');
}
if (entryField >= 0 && args.get('macro') === '1') closely();
by('loading').hidden = true;
requestAnimationFrame(frame);
function adjacent(d) {
  const set = town.filter((q) => q.type === address.type && q.i === address.i);
  visit(set[(set.indexOf(address) + d + set.length) % set.length].id, angleMode);
}
function directory() {
  release();
  const list = $('section');
  list.replaceChildren();
  $('h2').textContent = en ? 'Town index' : '五梭城地籍與樹木';
  const row = document.createElement('div');
  row.className = 'filters';
  const selects = [wards, uses].map((items, j) => {
    const node = document.createElement('select');
    node.setAttribute('aria-label', en ? (j ? 'Use' : 'Ward') : j ? '用途' : '街區');
    node.add(new Option(en ? (j ? 'All uses' : 'All wards') : j ? '全部用途' : '五街', ''));
    items.forEach((item, i) => node.add(new Option(item, '' + i)));
    row.append(node);
    return node;
  });
  const input = document.createElement('input');
  input.placeholder = en ? 'Address, species or use' : '門牌、樹種或用途';
  input.type = 'search';
  const total = document.createElement('span');
  row.append(input, total);
  list.append(row);
  const draw = () => {
    while (list.lastChild !== row) list.lastChild.remove();
    const [i, type] = selects.map((el) => el.value);
    const result = town.filter(
      (q) =>
        (i === '' || q.i === +i) &&
        (type === '' || q.type === +type) &&
        (q.id + q.name + q.form).includes(input.value.trim().toUpperCase()),
    );
    total.textContent = result.length + (en ? ' results' : ' 筆');
    let start = 0;
    const more = document.createElement('button');
    more.textContent = en ? 'More ↓' : '更多 ↓';
    function page() {
      more.remove();
      for (const q of result.slice(start, start + 54)) {
        const btn = document.createElement('button');
        btn.textContent = q.id + ' · ' + q.name + '  ' + q.form;
        btn.onclick = () => {
          panel.close();
          visit(q.id);
        };
        list.append(btn);
      }
      start += 54;
      if (start < result.length) list.append(more);
    }
    more.onclick = page;
    page();
  };
  input.oninput = draw;
  for (const node of selects) node.onchange = draw;
  draw();
  panel.showModal();
  input.focus();
}
