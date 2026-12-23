// 戰鬥試驗場：選單開著時降低繪製（草案）。只用 Node 內建測試，不開瀏覽器。
// 場景引用的 3D 函式庫換成只夠掛載的假物件；這裡數的是畫了幾次、邏輯跑了幾次，實際畫面要在瀏覽器看。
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
export class PerspectiveCamera extends Obj { updateProjectionMatrix() {} }
export class HemisphereLight extends Obj {}
export class DirectionalLight extends Obj {}
export class Mesh extends Obj {}
export class CircleGeometry extends Obj {}
export class TorusGeometry extends Obj {}
export class CylinderGeometry extends Obj {}
export class MeshStandardMaterial extends Obj {}
export class WebGLRenderer {
  constructor() { this.info = { memory: {} }; this.domElement = { style: {}, clientWidth: 800, clientHeight: 600, addEventListener() {}, removeEventListener() {}, remove() {} }; }
  setPixelRatio() {} setSize() {} render() { globalThis.__renders = (globalThis.__renders ?? 0) + 1; } dispose() {} forceContextLoss() {}
}`;
const stubUrl = `data:text/javascript,${encodeURIComponent(STUB)}`;
register(`data:text/javascript,${encodeURIComponent(`
  export function resolve(specifier, context, next) {
    return specifier === 'three' ? { url: ${JSON.stringify(stubUrl)}, shortCircuit: true } : next(specifier, context);
  }`)}`);


const RULES = JSON.parse(readFileSync(new URL('../../../../shared/stats/stats-rules.json', import.meta.url), 'utf8'));

// ui：選填；沒給 onMenuChange 就是舊的主程式
async function mountArena({ menuOpen = false, withNotify = true } = {}) {
  const events = { addEventListener() {}, removeEventListener() {} };
  Object.assign(globalThis, {
    document: {
      ...events,
      pointerLockElement: null,
      createElement: () => ({ style: {}, innerHTML: '', remove() {} }),
      querySelector: () => null,
    },
    window: events,
    location: { search: '' },
    devicePixelRatio: 1,
    innerWidth: 800,
    innerHeight: 600,
    fetch: async () => ({ ok: true, json: async () => RULES }),
    __renders: 0,
  });
  const { mount } = await import('../arena.js');
  const { createScope } = await import('../../../../shared/shell/scope.js');
  const state = { step: null, ticks: 0, subs: new Set(), menuOpen };
  const ui = { toast() {} };
  if (withNotify) {
    Object.defineProperty(ui, 'menuOpen', { get: () => state.menuOpen });
    ui.onMenuChange = (fn) => { state.subs.add(fn); return () => state.subs.delete(fn); };
  }
  const scope = createScope('test');
  const instance = await mount(
    { append() {}, clientWidth: 800, clientHeight: 600 },
    {
      input: { owner: 'scene', bindCanvas: () => Object.assign(() => {}, { tick() { state.ticks += 1; } }) },
      frame: { onFrame: (fn) => { state.step = fn; return () => {}; } },
      ui,
      travel: { request: () => true },
    },
    { signal: new AbortController().signal, scope, floor: 80, log: { info() {}, warn() {} } },
  );
  const setMenu = (open) => { state.menuOpen = open; for (const fn of [...state.subs]) fn({ open }); };
  const frames = (n) => { for (let i = 0; i < n; i += 1) state.step(0.016); };
  return { state, instance, scope, setMenu, frames, renders: () => globalThis.__renders };
}

test('選單關著：每幀都畫，邏輯每幀都跑', async () => {
  const a = await mountArena();
  const r0 = a.renders(), t0 = a.state.ticks;
  a.frames(8);
  assert.equal(a.renders() - r0, 8);
  assert.equal(a.state.ticks - t0, 8);
  assert.equal(a.instance.debug().menuSkippedFrames, 0);
});

test('選單開著：每 4 幀只畫 1 幀，邏輯每幀都跑', async () => {
  const a = await mountArena();
  a.setMenu(true);
  const r0 = a.renders(), t0 = a.state.ticks;
  a.frames(8);
  assert.equal(a.renders() - r0, 2);
  assert.equal(a.state.ticks - t0, 8);
  assert.equal(a.instance.debug().menuSkippedFrames, 6);
});

test('選單關掉後馬上回到每幀都畫，跳過的幀數不歸零', async () => {
  const a = await mountArena();
  a.setMenu(true);
  a.frames(8);
  a.setMenu(false);
  const r0 = a.renders();
  a.frames(5);
  assert.equal(a.renders() - r0, 5);
  assert.equal(a.instance.debug().menuSkippedFrames, 6);
});

test('再開一次選單：重新從畫一幀開始數', async () => {
  const a = await mountArena();
  a.setMenu(true);
  a.frames(2);
  a.setMenu(false);
  a.frames(3);
  a.setMenu(true);
  const r0 = a.renders();
  a.frames(4);
  assert.equal(a.renders() - r0, 1);
});

test('掛載當下選單就開著：掛好後同樣每 4 幀畫 1 幀', async () => {
  const a = await mountArena({ menuOpen: true });
  const r0 = a.renders();
  a.frames(8);
  assert.equal(a.renders() - r0, 2);
  assert.equal(a.instance.debug().menuSkippedFrames, 6);
});

test('舊的主程式（ui 沒有 onMenuChange）：每幀都畫，不出錯', async () => {
  const a = await mountArena({ withNotify: false });
  const r0 = a.renders();
  assert.doesNotThrow(() => a.frames(8));
  assert.equal(a.renders() - r0, 8);
  assert.equal(a.instance.debug().menuSkippedFrames, 0);
});

test('卸載後不再訂閱選單通知', async () => {
  const a = await mountArena();
  assert.equal(a.state.subs.size, 1);
  await a.instance.unmount();
  assert.equal(a.state.subs.size, 0);
});
