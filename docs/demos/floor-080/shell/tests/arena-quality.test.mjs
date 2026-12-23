// 戰鬥試驗場照「畫質」設定調整繪圖解析度。只用 Node 內建測試，不開瀏覽器。
// 場景引用的 3D 函式庫換成只記錄呼叫的假物件；實際畫面清不清楚要在瀏覽器看。
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const STUB = `
export class Vector3 {
  set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  clone() { return new Vector3(this.x, this.y, this.z); }
  copy(v) { return this.set(v.x, v.y, v.z); }
  setY(y) { this.y = y; return this; }
  lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; }
  toArray() { return [this.x, this.y, this.z]; }
}
class Obj { constructor() { this.position = new Vector3(); this.rotation = { set() {} }; this.userData = {}; } add() {} dispose() {} }
export class Scene extends Obj {}
export class Color {}
export class Fog {}
export class PerspectiveCamera extends Obj { constructor(fov, aspect) { super(); this.aspect = aspect; this.projected = 0; (globalThis.__cameras ??= []).push(this); } updateProjectionMatrix() { this.projected++; } }
export class HemisphereLight extends Obj {}
export class DirectionalLight extends Obj {}
export class Mesh extends Obj {}
export class CircleGeometry extends Obj {}
export class TorusGeometry extends Obj {}
export class CylinderGeometry extends Obj {}
export class MeshStandardMaterial extends Obj {}
export class WebGLRenderer {
  constructor() {
    this.info = { memory: {} };
    this.ratios = [];
    this.sizes = [];
    this.disposed = 0;
    this.domElement = { style: {}, clientWidth: 800, clientHeight: 600, addEventListener() {}, removeEventListener() {}, remove() {} };
    (globalThis.__renderers ??= []).push(this);
  }
  setPixelRatio(v) { this.ratios.push(v); }
  setSize(w, h) { this.sizes.push([w, h]); }
  render() {}
  dispose() { this.disposed++; }
  forceContextLoss() {}
}`;
const stubUrl = `data:text/javascript,${encodeURIComponent(STUB)}`;
register(`data:text/javascript,${encodeURIComponent(`
  export function resolve(specifier, context, next) {
    return specifier === 'three' ? { url: ${JSON.stringify(stubUrl)}, shortCircuit: true } : next(specifier, context);
  }`)}`);

const RULES = JSON.parse(readFileSync(new URL('../../../../shared/stats/stats-rules.json', import.meta.url), 'utf8'));
const load = () => import('../arena-quality.js');

// ---- 純函式：畫質和裝置像素比 → 要用的像素比 ----
test('三檔 × 裝置像素比 1、1.25、2、3', async () => {
  const { pixelRatioFor } = await load();
  const table = {
    auto: [1, 1.25, 2, 2],
    detail: [1, 1.25, 2, 3],
    smooth: [1, 1, 1, 1],
  };
  for (const [quality, expected] of Object.entries(table)) {
    assert.deepEqual([1, 1.25, 2, 3].map((d) => pixelRatioFor(quality, d)), expected, quality);
  }
});

test('不認得的值、undefined、不是字串：當成 auto', async () => {
  const { pixelRatioFor } = await load();
  for (const bad of [undefined, null, '', 'ultra', 'AUTO', 3, {}, [], 'toString', '__proto__']) {
    assert.equal(pixelRatioFor(bad, 3), 2, String(bad));
    assert.equal(pixelRatioFor(bad, 1.25), 1.25, String(bad));
  }
});

test('smooth 在像素比不到 1 的裝置不放大；其他檔也不放大', async () => {
  const { pixelRatioFor } = await load();
  for (const quality of ['auto', 'detail', 'smooth']) assert.equal(pixelRatioFor(quality, 0.75), 0.75, quality);
});

test('裝置像素比不是正的有限數字：當成 1', async () => {
  const { pixelRatioFor } = await load();
  for (const bad of [undefined, null, 0, -2, Number.NaN, Infinity, '2']) {
    for (const quality of ['auto', 'detail', 'smooth']) assert.equal(pixelRatioFor(quality, bad), 1, `${quality} ${String(bad)}`);
  }
});

test('三檔的上限寫在匯出的表裡：auto 2、detail 3、smooth 1', async () => {
  const { PIXEL_RATIO_CAP } = await load();
  assert.deepEqual({ ...PIXEL_RATIO_CAP }, { auto: 2, detail: 3, smooth: 1 });
  assert.ok(Object.isFrozen(PIXEL_RATIO_CAP));
});

// ---- 掛載：照設定套用，改了馬上生效 ----
function fakeSettings(initial = {}) {
  const s = {
    values: { quality: 'auto', ...initial }, subs: new Set(), offs: 0,
    get(key) { return s.values[key]; },
    onChange(fn) { s.subs.add(fn); return () => { s.offs++; s.subs.delete(fn); }; },
    set(key, value) { s.values[key] = value; for (const fn of [...s.subs]) fn(key, value); },
  };
  return s;
}

async function mountArena({ settings, dpr = 2 } = {}) {
  globalThis.__renderers = [];
  const events = { addEventListener() {}, removeEventListener() {} };
  Object.assign(globalThis, {
    document: { ...events, pointerLockElement: null, createElement: () => ({ style: {}, innerHTML: '', remove() {} }), querySelector: () => null },
    window: events,
    location: { search: '' },
    devicePixelRatio: dpr,
    innerWidth: 800,
    innerHeight: 600,
    fetch: async () => ({ ok: true, json: async () => RULES }),
  });
  const { mount } = await import('../arena.js');
  const { createScope } = await import('../../../../shared/shell/scope.js');
  const scope = createScope('test');
  const services = {
    input: { owner: 'scene', bindCanvas: () => Object.assign(() => {}, { tick() {} }) },
    frame: { onFrame: () => () => {} },
    ui: { toast() {} },
    travel: { request: () => true },
    ...(settings === undefined ? {} : { settings }),
  };
  const instance = await mount(
    { append() {}, clientWidth: 800, clientHeight: 600 },
    services,
    { signal: new AbortController().signal, scope, floor: 80, log: { info() {}, warn() {} } },
  );
  const renderer = globalThis.__renderers.at(-1);
  return { instance, scope, renderer, last: () => renderer.ratios.at(-1) };
}

test('掛載時照目前的設定套用像素比', async () => {
  const cases = [['auto', 3, 2], ['detail', 3, 3], ['smooth', 2, 1], ['detail', 2, 2], ['auto', 1, 1]];
  for (const [quality, dpr, expected] of cases) {
    const m = await mountArena({ settings: fakeSettings({ quality }), dpr });
    assert.equal(m.last(), expected, `${quality} @${dpr}`);
    await m.scope.close();
  }
});

test('設定改變：馬上套用新的像素比，並且重算畫布大小', async () => {
  const settings = fakeSettings({ quality: 'auto' });
  const m = await mountArena({ settings, dpr: 3 });
  assert.equal(m.last(), 2);
  const sizes = m.renderer.sizes.length;
  settings.set('quality', 'detail');
  assert.equal(m.last(), 3);
  assert.ok(m.renderer.sizes.length > sizes, '像素比一變，大小要重算');
  assert.deepEqual(m.renderer.sizes.at(-1), [800, 600]);
  settings.set('quality', 'smooth');
  assert.equal(m.last(), 1);
  settings.set('quality', 'ultra');
  assert.equal(m.last(), 2, '不認得的值當成 auto');
  await m.scope.close();
});

test('改的是別的鍵：不重設像素比、不重算大小', async () => {
  const settings = fakeSettings();
  const m = await mountArena({ settings, dpr: 2 });
  const ratios = m.renderer.ratios.length;
  const sizes = m.renderer.sizes.length;
  settings.set('reduceMotion', true);
  settings.set('audioMuted', true);
  assert.equal(m.renderer.ratios.length, ratios);
  assert.equal(m.renderer.sizes.length, sizes);
  await m.scope.close();
});

test('沒有 services.settings（選用的服務）：不出錯，用 auto', async () => {
  const m = await mountArena({ dpr: 3 });
  assert.equal(m.last(), 2);
  assert.equal(m.instance.debug().pixelRatio, 2);
  await m.scope.close();
});

test('settings 沒有 onChange，或 get 丟錯：不出錯，當成 auto', async () => {
  const noSubscribe = await mountArena({ settings: { get: () => 'detail' }, dpr: 3 });
  assert.equal(noSubscribe.last(), 3);
  await noSubscribe.scope.close();
  const broken = await mountArena({ settings: { get() { throw new Error('壞了'); }, onChange: () => () => {} }, dpr: 3 });
  assert.equal(broken.last(), 2);
  await broken.scope.close();
});

test('卸載後設定再變：解除訂閱有被呼叫，不會再去動已經釋放的繪圖物件', async () => {
  const settings = fakeSettings();
  const m = await mountArena({ settings, dpr: 3 });
  assert.equal(settings.subs.size, 1);
  await m.scope.close();
  assert.equal(settings.subs.size, 0);
  assert.equal(settings.offs, 1);
  assert.equal(m.renderer.disposed, 1);
  const ratios = m.renderer.ratios.length;
  const sizes = m.renderer.sizes.length;
  settings.set('quality', 'smooth');
  assert.equal(m.renderer.ratios.length, ratios);
  assert.equal(m.renderer.sizes.length, sizes);
});

test('debug() 有目前用的像素比，設定改了跟著變', async () => {
  const settings = fakeSettings();
  const m = await mountArena({ settings, dpr: 3 });
  assert.equal(m.instance.debug().pixelRatio, 2);
  settings.set('quality', 'detail');
  assert.equal(m.instance.debug().pixelRatio, 3);
  settings.set('quality', 'smooth');
  assert.equal(m.instance.debug().pixelRatio, 1);
  await m.scope.close();
});

// ---- 登錄表 ----
test('登錄表：只有戰鬥試驗場註明用到畫質；城鎮和測試小院沒有', async () => {
  const { FLOORS } = await import('../../../../shared/shell/registry.js');
  assert.deepEqual(FLOORS[80].scenes.arena.uses_settings, ['quality']);
  assert.equal('uses_settings' in FLOORS[80].scenes.town, false);
  assert.equal('uses_settings' in FLOORS[80].scenes.yard, false);
});

test('登錄表：每一層現在都檢查得過', async () => {
  const { FLOORS } = await import('../../../../shared/shell/registry.js');
  const { checkFloorEntry } = await import('../../../../shared/shell/descriptor.js');
  const available = ['input', 'frame', 'ui', 'save', 'settings', 'session', 'travel'];
  for (const [floor, entry] of Object.entries(FLOORS)) {
    const result = checkFloorEntry(entry, { available });
    assert.equal(result.ok, true, `${floor}：${result.detail ?? ''}`);
  }
});

// ---- 畫布大小與像素比：畫質、視窗大小、裝置像素比三種變化走同一條重算 ----
test('canvasPlan：照畫質和裝置像素比算像素比，大小原樣帶出', async () => {
  const { canvasPlan } = await load();
  assert.deepEqual(canvasPlan('detail', 2.5, 730, 465), { pixelRatio: 2.5, width: 730, height: 465 });
  assert.deepEqual(canvasPlan('auto', 2.5, 730, 465), { pixelRatio: 2, width: 730, height: 465 });
  assert.deepEqual(canvasPlan('smooth', 3, 800, 600), { pixelRatio: 1, width: 800, height: 600 });
  assert.deepEqual(canvasPlan('ultra', 1, 800, 600), { pixelRatio: 1, width: 800, height: 600 });
  assert.deepEqual(canvasPlan('detail', undefined, 800, 600), { pixelRatio: 1, width: 800, height: 600 });
});

test('canvasChanges：還沒設過就都要設；像素比和大小分開比', async () => {
  const { canvasChanges } = await load();
  const a = { pixelRatio: 2, width: 800, height: 600 };
  assert.deepEqual(canvasChanges(null, a), { pixelRatio: true, size: true });
  assert.deepEqual(canvasChanges(a, { ...a }), { pixelRatio: false, size: false });
  assert.deepEqual(canvasChanges(a, { ...a, pixelRatio: 1 }), { pixelRatio: true, size: false });
  assert.deepEqual(canvasChanges(a, { ...a, width: 730 }), { pixelRatio: false, size: true });
  assert.deepEqual(canvasChanges(a, { ...a, height: 465 }), { pixelRatio: false, size: true });
  assert.deepEqual(canvasChanges(a, { pixelRatio: 1, width: 730, height: 465 }), { pixelRatio: true, size: true });
});

function fakeWindow() {
  const listeners = new Map();
  const queries = [];
  const win = {
    queries,
    addEventListener(type, fn) { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    count: (type) => listeners.get(type)?.size ?? 0,
    emit(type) { for (const fn of [...(listeners.get(type) ?? [])]) fn({ type }); },
    activeMedia: () => queries.reduce((n, q) => n + q.listeners.size, 0),
    matchMedia(text) {
      const q = {
        media: text,
        listeners: new Set(),
        addEventListener(type, fn) { if (type === 'change') q.listeners.add(fn); },
        removeEventListener(type, fn) { if (type === 'change') q.listeners.delete(fn); },
      };
      queries.push(q);
      return q;
    },
    // 裝置像素比變了：和瀏覽器一樣，只有「條件不再成立」的查詢會通知
    setDevicePixelRatio(next) {
      globalThis.devicePixelRatio = next;
      for (const q of queries) {
        if (q.media === `(resolution: ${next}dppx)`) continue;
        for (const fn of [...q.listeners]) fn({ matches: false, media: q.media });
      }
    },
  };
  return win;
}

async function mountLive({ quality = 'auto', dpr = 2, width = 800, height = 600, media = true, settings = fakeSettings({ quality }) } = {}) {
  globalThis.__renderers = [];
  globalThis.__cameras = [];
  const win = fakeWindow();
  if (media === false) delete win.matchMedia;
  if (media === 'throws') win.matchMedia = () => { throw new Error('不支援'); };
  if (media === 'null') win.matchMedia = () => null;
  Object.assign(globalThis, {
    document: { addEventListener() {}, removeEventListener() {}, pointerLockElement: null, createElement: () => ({ style: {}, innerHTML: '', remove() {} }), querySelector: () => null },
    window: win,
    location: { search: '' },
    devicePixelRatio: dpr,
    innerWidth: width,
    innerHeight: height,
    fetch: async () => ({ ok: true, json: async () => RULES }),
  });
  const { mount } = await import('../arena.js');
  const { createScope } = await import('../../../../shared/shell/scope.js');
  const scope = createScope('test');
  const host = { append() {}, clientWidth: width, clientHeight: height };
  const instance = await mount(
    host,
    {
      input: { owner: 'scene', bindCanvas: () => Object.assign(() => {}, { tick() {} }) },
      frame: { onFrame: () => () => {} },
      ui: { toast() {} },
      travel: { request: () => true },
      settings,
    },
    { signal: new AbortController().signal, scope, floor: 80, log: { info() {}, warn() {} } },
  );
  const renderer = globalThis.__renderers.at(-1);
  const camera = globalThis.__cameras.at(-1);
  const calls = () => renderer.ratios.length + renderer.sizes.length;
  return { instance, scope, renderer, camera, win, host, settings, calls, ratio: () => renderer.ratios.at(-1), size: () => renderer.sizes.at(-1) };
}

test('高轉低：精細，裝置 2.5 → 1，視窗也變小：像素比、大小、相機長寬比都跟上', async () => {
  const m = await mountLive({ quality: 'detail', dpr: 2.5 });
  assert.equal(m.ratio(), 2.5);
  m.host.clientWidth = 730;
  m.host.clientHeight = 465;
  m.win.setDevicePixelRatio(1);
  m.win.emit('resize');
  assert.equal(m.ratio(), 1);
  assert.equal(m.instance.debug().pixelRatio, 1);
  assert.deepEqual(m.size(), [730, 465]);
  assert.equal(m.camera.aspect, 730 / 465);
  await m.scope.close();
});

test('高轉低：只有視窗大小事件、沒有裝置像素比通知（舊路徑）也會讀到新的裝置像素比', async () => {
  const m = await mountLive({ quality: 'detail', dpr: 2.5, media: false });
  globalThis.devicePixelRatio = 1;
  m.host.clientWidth = 730;
  m.host.clientHeight = 465;
  m.win.emit('resize');
  assert.equal(m.ratio(), 1);
  assert.equal(m.instance.debug().pixelRatio, 1);
  await m.scope.close();
});

test('低轉高：裝置 1 → 2.5，自動：1 變 2', async () => {
  const m = await mountLive({ quality: 'auto', dpr: 1 });
  assert.equal(m.ratio(), 1);
  m.win.setDevicePixelRatio(2.5);
  assert.equal(m.ratio(), 2);
  assert.equal(m.instance.debug().pixelRatio, 2);
  await m.scope.close();
});

test('低轉高：流暢維持 1，而且不去動 renderer', async () => {
  const m = await mountLive({ quality: 'smooth', dpr: 1 });
  const before = m.calls();
  m.win.setDevicePixelRatio(2.5);
  assert.equal(m.ratio(), 1);
  assert.equal(m.calls(), before);
  await m.scope.close();
});

test('視窗大小不變、只有裝置倍率變：會重算像素比，大小不變', async () => {
  const m = await mountLive({ quality: 'detail', dpr: 2.5 });
  assert.equal(m.win.count('resize'), 1);
  m.win.setDevicePixelRatio(1.5);
  assert.equal(m.ratio(), 1.5);
  assert.deepEqual(m.size(), [800, 600]);
  assert.equal(m.camera.aspect, 800 / 600);
  await m.scope.close();
});

test('什麼都沒變時呼叫：不去設 renderer、不重算投影', async () => {
  const m = await mountLive({ quality: 'auto', dpr: 2 });
  const before = m.calls();
  const projected = m.camera.projected;
  m.win.emit('resize');
  m.win.emit('resize');
  m.settings.set('quality', 'auto');
  m.win.setDevicePixelRatio(3); // 自動檔上限 2，算出來還是 2
  assert.equal(m.calls(), before);
  assert.equal(m.camera.projected, projected);
  await m.scope.close();
});

test('像素比不變、只有大小變：只重設大小，不重設像素比', async () => {
  const m = await mountLive({ quality: 'auto', dpr: 2 });
  const ratios = m.renderer.ratios.length;
  m.host.clientWidth = 640;
  m.host.clientHeight = 480;
  m.win.emit('resize');
  assert.equal(m.renderer.ratios.length, ratios);
  assert.deepEqual(m.size(), [640, 480]);
  assert.equal(m.camera.aspect, 640 / 480);
  await m.scope.close();
});

test('先換裝置、再換畫質：用的是現在的裝置像素比', async () => {
  const m = await mountLive({ quality: 'smooth', dpr: 2.5 });
  m.win.setDevicePixelRatio(1);
  m.settings.set('quality', 'detail');
  assert.equal(m.ratio(), 1);
  m.win.setDevicePixelRatio(2);
  assert.equal(m.ratio(), 2);
  await m.scope.close();
});

test('每次通知後用新的值重新監聽：任何時候只有一條查詢在聽，而且查的是現在的倍率', async () => {
  const m = await mountLive({ quality: 'detail', dpr: 2.5 });
  assert.equal(m.win.activeMedia(), 1);
  assert.equal(m.win.queries.at(-1).media, '(resolution: 2.5dppx)');
  for (const next of [1, 2, 1.25, 3]) {
    m.win.setDevicePixelRatio(next);
    assert.equal(m.win.activeMedia(), 1, `倍率 ${next}`);
    assert.equal(m.win.queries.at(-1).media, `(resolution: ${next}dppx)`);
    assert.equal(m.ratio(), next);
  }
  await m.scope.close();
});

test('卸載後：監聽全移掉，再觸發也不再重算', async () => {
  const m = await mountLive({ quality: 'detail', dpr: 2.5 });
  await m.scope.close();
  assert.equal(m.win.activeMedia(), 0);
  assert.equal(m.win.count('resize'), 0);
  const before = m.calls();
  m.win.setDevicePixelRatio(1);
  m.host.clientWidth = 100;
  m.win.emit('resize');
  m.settings.set('quality', 'smooth');
  assert.equal(m.calls(), before);
  assert.equal(m.win.activeMedia(), 0);
  assert.equal(m.renderer.disposed, 1);
});

test('卸載時正好有一條查詢通知：不再重算，也不留下新的監聽', async () => {
  const m = await mountLive({ quality: 'detail', dpr: 2.5 });
  const stale = m.win.queries.at(-1);
  const handlers = [...stale.listeners];
  await m.scope.close();
  const before = m.calls();
  globalThis.devicePixelRatio = 1;
  for (const fn of handlers) fn({ matches: false });
  assert.equal(m.calls(), before);
  assert.equal(m.win.activeMedia(), 0);
});

test('瀏覽器沒有 matchMedia、或它丟錯、或回 null：不出錯，視窗大小照常重算', async () => {
  for (const media of [false, 'throws', 'null']) {
    const m = await mountLive({ quality: 'detail', dpr: 2, media });
    m.host.clientWidth = 700;
    m.win.emit('resize');
    assert.deepEqual(m.size(), [700, 600], String(media));
    await m.scope.close();
  }
});

// ---- 監聽裝置像素比（也給小院用）：不碰全域，傳進視窗物件 ----
test('watchDevicePixelRatio：通知一次就換新的查詢；停止後全部移掉，重複停止不出錯', async () => {
  const { watchDevicePixelRatio } = await load();
  const win = fakeWindow();
  globalThis.devicePixelRatio = 2;
  let fired = 0;
  const stop = watchDevicePixelRatio(win, () => globalThis.devicePixelRatio, () => { fired++; });
  assert.equal(win.activeMedia(), 1);
  win.setDevicePixelRatio(1);
  assert.equal(fired, 1);
  assert.equal(win.activeMedia(), 1);
  stop();
  stop();
  assert.equal(win.activeMedia(), 0);
  win.setDevicePixelRatio(3);
  assert.equal(fired, 1);
});

test('watchDevicePixelRatio：沒有 matchMedia 就略過；倍率不是正數也不掛；舊式 addListener 也能用', async () => {
  const { watchDevicePixelRatio } = await load();
  assert.equal(typeof watchDevicePixelRatio({}, () => 2, () => {}), 'function');
  assert.equal(typeof watchDevicePixelRatio(undefined, () => 2, () => {}), 'function');
  const win = fakeWindow();
  watchDevicePixelRatio(win, () => 0, () => {});
  watchDevicePixelRatio(win, () => Number.NaN, () => {});
  assert.equal(win.queries.length, 0);
  const legacy = new Set();
  const old = { matchMedia: () => ({ addListener: (fn) => legacy.add(fn), removeListener: (fn) => legacy.delete(fn) }) };
  let fired = 0;
  const stop = watchDevicePixelRatio(old, () => 2, () => { fired++; });
  assert.equal(legacy.size, 1);
  [...legacy][0]();
  assert.equal(fired, 1);
  assert.equal(legacy.size, 1);
  stop();
  assert.equal(legacy.size, 0);
});

test('watchDevicePixelRatio：onChange 丟錯也會接著監聽下一次', async () => {
  const { watchDevicePixelRatio } = await load();
  const win = fakeWindow();
  globalThis.devicePixelRatio = 2;
  const stop = watchDevicePixelRatio(win, () => globalThis.devicePixelRatio, () => { throw new Error('壞了'); });
  assert.throws(() => win.setDevicePixelRatio(1), /壞了/);
  assert.equal(win.activeMedia(), 1);
  stop();
});
