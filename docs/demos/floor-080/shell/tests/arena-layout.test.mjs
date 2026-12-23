// 戰鬥試驗場說明框：有觸控 HUD 時縮小、移開，桌面維持原樣。只用 Node 內建測試，不開瀏覽器。
// 場景引用的 3D 函式庫換成只夠掛載的假物件；這裡驗的是框的內容和樣式，實際畫面位置要在瀏覽器看。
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
  setPixelRatio() {} setSize() {} render() {} dispose() {} forceContextLoss() {}
}`;
const stubUrl = `data:text/javascript,${encodeURIComponent(STUB)}`;
register(`data:text/javascript,${encodeURIComponent(`
  export function resolve(specifier, context, next) {
    return specifier === 'three' ? { url: ${JSON.stringify(stubUrl)}, shortCircuit: true } : next(specifier, context);
  }`)}`);

const RULES = JSON.parse(readFileSync(new URL('../../../../shared/stats/stats-rules.json', import.meta.url), 'utf8'));
const KEYBOARD_HINTS = ['點畫面', 'WASD', '左鍵', 'F 在'];

async function mountArena({ touchHud = 'service' } = {}) {
  const page = { hud: false, box: null, subs: new Set(), selectors: [], offs: 0 };
  // 主程式交給樓層的觸控介面狀態；touchHud: 'none' 表示輸入服務沒有這一項（舊的主程式）
  const service = {
    get present() { return page.hud; },
    onChange(fn) { page.subs.add(fn); return () => { page.offs++; page.subs.delete(fn); }; },
  };
  page.notify = () => { for (const fn of [...page.subs]) fn({ present: page.hud }); };
  const events = { addEventListener() {}, removeEventListener() {} };
  Object.assign(globalThis, {
    document: {
      ...events,
      pointerLockElement: null,
      createElement: () => (page.box = { style: {}, innerHTML: '', remove() {} }),
      // 樓層不能再靠畫面上的元素猜有沒有觸控介面：這裡一律查不到，並記下查了什麼
      querySelector: (selector) => { page.selectors.push(selector); return null; },
    },
    window: events,
    location: { search: '' },
    devicePixelRatio: 1,
    innerWidth: 800,
    innerHeight: 600,
    fetch: async () => ({ ok: true, json: async () => RULES }),
  });
  const { mount } = await import('../arena.js');
  const { createScope } = await import('../../../../shared/shell/scope.js');
  let step = null;
  const scopeUsed = createScope('test');
  await mount(
    { append() {}, clientWidth: 800, clientHeight: 600 },
    {
      input: { owner: 'scene', bindCanvas: () => Object.assign(() => {}, { tick() {} }), ...(touchHud === 'service' ? { touchHud: service } : {}) },
      frame: { onFrame: (fn) => { step = fn; return () => {}; } },
      ui: { toast() {} },
      travel: { request: () => true },
    },
    { signal: new AbortController().signal, scope: scopeUsed, floor: 80, log: { info() {}, warn() {} } },
  );
  const repaint = () => step(0.2); // 超過重畫間隔
  return { page, repaint, scope: scopeUsed };
}

const assertDesktop = (box) => {
  for (const hint of KEYBOARD_HINTS) assert.ok(box.innerHTML.includes(hint), `桌面要有「${hint}」`);
  assert.match(box.style.cssText, /left:12px;bottom:12px;/);
  assert.match(box.style.cssText, /min-width:220px/);
  assert.doesNotMatch(box.style.cssText, /box-sizing/);
};

const assertTouch = (box) => {
  for (const hint of KEYBOARD_HINTS) assert.ok(!box.innerHTML.includes(hint), `觸控時不該有「${hint}」`);
  for (const kept of ['戰鬥試驗場（測試場景）', 'SP ', '命中 0']) assert.ok(box.innerHTML.includes(kept), `要留著「${kept}」`);
  assert.match(box.style.cssText, /top:calc\(env\(safe-area-inset-top/);
  assert.match(box.style.cssText, /right:calc\(env\(safe-area-inset-right/);
  assert.doesNotMatch(box.style.cssText, /bottom:|min-width:220px/);
  // 寬度上限要含左右內距，直向窄畫面才不會壓到 HUD 的血條
  assert.match(box.style.cssText, /box-sizing:border-box/);
};

test('沒有觸控 HUD：說明框和原本一樣', async () => {
  const { page } = await mountArena();
  assertDesktop(page.box);
});

test('掛載時就有觸控 HUD：只留名稱、SP、命中，移到右上角', async () => {
  const { page, repaint } = await mountArena();
  page.hud = true;
  repaint();
  assertTouch(page.box);
});

test('HUD 是載入完才出現的：出現和消失時說明框跟著換', async () => {
  const { page, repaint } = await mountArena();
  const original = page.box.style.cssText;
  page.hud = true;
  repaint();
  assertTouch(page.box);
  page.hud = false;
  repaint();
  assertDesktop(page.box);
  assert.equal(page.box.style.cssText, original);
});

test('觸控介面晚一步建好：不用等下一次重畫，通知一到說明框就搬到右上角', async () => {
  const { page } = await mountArena();
  assertDesktop(page.box);
  page.hud = true;
  page.notify();
  assertTouch(page.box);
  page.hud = false;
  page.notify();
  assertDesktop(page.box);
});

test('輸入服務沒有 touchHud（舊的主程式）：當成沒有觸控介面，不出錯', async () => {
  const { page, repaint } = await mountArena({ touchHud: 'none' });
  assertDesktop(page.box);
  assert.doesNotThrow(repaint);
  assertDesktop(page.box);
});

test('不再查畫面上的元素：沒有 querySelector 查 th- 開頭的名稱', async () => {
  const { page, repaint } = await mountArena();
  page.hud = true;
  repaint();
  assert.deepEqual(page.selectors.filter((s) => /th-/.test(s)), []);
});

test('卸載時訂閱解除', async () => {
  const { page, scope } = await mountArena();
  assert.equal(page.subs.size, 1);
  await scope.close();
  assert.equal(page.subs.size, 0);
  assert.equal(page.offs, 1);
});

test('整個戰鬥試驗場的程式碼裡不再有 .th-root 或 th- 開頭的類別名稱', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../', import.meta.url);
  const files = readdirSync(dir).filter((f) => /\.(js|mjs|html|css)$/.test(f));
  assert.ok(files.includes('arena.js') && files.includes('arena-controls.js'));
  for (const f of files) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(text, /th-root|['".\s]th-[a-z]/, `${f} 還有共用觸控介面的內部名稱`);
  }
});
