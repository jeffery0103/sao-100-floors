// 測試小院（Canvas 2D 測試場景）。只用 Node 內建測試，不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createScope } from '../../../../shared/shell/scope.js';
import { FLOORS, resolveDestination } from '../../../../shared/shell/registry.js';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const load = () => import('../yard.js');

// ---- 假物件 ----
function fakeContext2d() {
  const calls = [];
  const target = { calls };
  return new Proxy(target, {
    get(obj, key) {
      if (key in obj) return obj[key];
      return (...args) => { calls.push([key, ...args]); };
    },
    set(obj, key, value) { obj[key] = value; return true; },
  });
}

function fakeDom({ width = 800, height = 600, media = false } = {}) {
  const listeners = new Map();
  const win = {
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: 1,
    addEventListener(type, fn) { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    count: (type) => listeners.get(type)?.size ?? 0,
    emit(type) { for (const fn of [...(listeners.get(type) ?? [])]) fn({ type }); },
  };
  if (media) {
    // 和瀏覽器一樣：查詢只對建立當下的倍率有效，倍率離開它時才通知
    win.queries = [];
    win.activeMedia = () => win.queries.reduce((n, q) => n + q.listeners.size, 0);
    win.matchMedia = (text) => {
      const q = {
        media: text,
        listeners: new Set(),
        addEventListener(type, fn) { if (type === 'change') q.listeners.add(fn); },
        removeEventListener(type, fn) { if (type === 'change') q.listeners.delete(fn); },
      };
      win.queries.push(q);
      return q;
    };
    win.setDevicePixelRatio = (next) => {
      win.devicePixelRatio = next;
      for (const q of win.queries) {
        if (q.media === `(resolution: ${next}dppx)`) continue;
        for (const fn of [...q.listeners]) fn({ matches: false, media: q.media });
      }
    };
  }
  const doc = {
    defaultView: win,
    createElement(tag) {
      const ctx = fakeContext2d();
      return {
        tagName: tag.toUpperCase(),
        style: {},
        width: 300,
        height: 150,
        ctx,
        parent: null,
        focused: false,
        getContext: (kind) => (kind === '2d' ? ctx : null),
        focus() { this.focused = true; },
        remove() {
          if (!this.parent) return;
          this.parent.children.splice(this.parent.children.indexOf(this), 1);
          this.parent = null;
        },
      };
    },
  };
  const host = {
    ownerDocument: doc,
    clientWidth: width,
    clientHeight: height,
    children: [],
    append(el) { el.parent = this; this.children.push(el); },
    querySelectorAll(tag) { return this.children.filter((c) => c.tagName === tag.toUpperCase()); },
  };
  return { win, doc, host };
}

function fakeServices({ onBind } = {}) {
  const state = { frameSubs: new Set(), bound: null, unbound: 0, travels: [] };
  const services = {
    input: {
      owner: 'scene',
      bindCanvas(canvas, opts) {
        state.bound = { canvas, ...opts };
        onBind?.();
        return () => { state.unbound++; };
      },
    },
    frame: {
      onFrame(fn) { state.frameSubs.add(fn); return () => state.frameSubs.delete(fn); },
    },
    travel: { request: (floor, scene) => { state.travels.push([floor, scene]); return true; } },
    ui: { toast() {}, splash() {} },
  };
  return { services, state };
}

function makeContext(abort = new AbortController()) {
  return {
    signal: abort.signal,
    scope: createScope('test', { warn() {} }),
    floor: 80,
    scene: 'yard',
    safePoint: 'yard-gate',
    log: { info() {}, warn() {}, error() {} },
  };
}

async function mountYard(options) {
  const { mount } = await load();
  const dom = fakeDom(options);
  const { services, state } = fakeServices();
  const context = makeContext();
  const instance = await mount(dom.host, services, context);
  const act = (id, phase) => state.bound.dispatch({ id, phase, time: 0 });
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 0.05) for (const fn of [...state.frameSubs]) fn(0.05, 0);
  };
  return { ...dom, services, state, context, instance, act, run };
}

// ---- 掛載與卸載 ----
test('掛載後有一個畫布、有訂閱畫面更新、有接上輸入', async () => {
  const y = await mountYard();
  assert.equal(y.host.children.length, 1);
  assert.equal(y.host.children[0].tagName, 'CANVAS');
  assert.equal(y.state.frameSubs.size, 1);
  assert.equal(y.state.bound.canvas, y.host.children[0]);
  assert.equal(y.state.bound.floor, 80);
  assert.equal(y.win.count('resize'), 1);
  assert.equal(y.instance.debug().canvases, 1);
  const texts = y.host.children[0].ctx.calls.filter(([n]) => n === 'fillText').map(([, s]) => s);
  assert.ok(texts.includes('測試小院（測試場景）'));
});

test('focus 把焦點交給畫布，畫布可以聚焦', async () => {
  const y = await mountYard();
  const canvas = y.host.children[0];
  assert.equal(canvas.tabIndex, 0);
  y.instance.focus();
  assert.equal(canvas.focused, true);
});

test('卸載後畫布、畫面更新、輸入、視窗監聽都移除；重複卸載不出錯', async () => {
  const y = await mountYard();
  await y.instance.unmount();
  await y.instance.unmount();
  assert.equal(y.host.children.length, 0);
  assert.equal(y.state.frameSubs.size, 0);
  assert.equal(y.state.unbound, 1);
  assert.equal(y.win.count('resize'), 0);
  assert.equal(y.instance.debug().canvases, 0);
});

test('掛載前就已取消：丟錯，什麼都沒建', async () => {
  const { mount } = await load();
  const { host, win } = fakeDom();
  const { services, state } = fakeServices();
  const abort = new AbortController();
  abort.abort(new DOMException('取消', 'AbortError'));
  await assert.rejects(mount(host, services, makeContext(abort)), { name: 'AbortError' });
  assert.equal(host.children.length, 0);
  assert.equal(state.frameSubs.size, 0);
  assert.equal(state.bound, null);
  assert.equal(win.count('resize'), 0);
});

test('掛載到一半被取消：丟錯，不留下任何東西', async () => {
  const { mount } = await load();
  const { host, win } = fakeDom();
  const abort = new AbortController();
  const { services, state } = fakeServices({ onBind: () => abort.abort(new DOMException('取消', 'AbortError')) });
  await assert.rejects(mount(host, services, makeContext(abort)), { name: 'AbortError' });
  assert.equal(host.children.length, 0);
  assert.equal(state.frameSubs.size, 0);
  assert.equal(state.unbound, 1);
  assert.equal(win.count('resize'), 0);
});

test('視窗改變大小時畫布跟著 host', async () => {
  const y = await mountYard({ width: 800, height: 600 });
  const canvas = y.host.children[0];
  assert.deepEqual([canvas.width, canvas.height], [800, 600]);
  y.host.clientWidth = 1024;
  y.host.clientHeight = 500;
  y.win.emit('resize');
  assert.deepEqual([canvas.width, canvas.height], [1024, 500]);
});

// ---- 移動 ----
for (const [id, axis, sign] of [
  ['move.forward', 'y', -1], ['move.back', 'y', 1], ['move.left', 'x', -1], ['move.right', 'x', 1],
]) {
  test(`${id} 走很久，圓點停在邊界內`, async () => {
    const y = await mountYard();
    const from = y.instance.debug();
    assert.equal(y.act(id, 'start'), 'accepted');
    y.run(10);
    const edge = y.instance.debug();
    y.run(10);
    assert.deepEqual(y.instance.debug(), edge);
    assert.ok((edge[axis] - from[axis]) * sign > 0, '方向正確');

    // 用畫出來的圖核對：圓點整顆在方形邊界裡
    const calls = y.host.children[0].ctx.calls;
    const [, bx, by, bw, bh] = calls.findLast(([n]) => n === 'strokeRect');
    const [, cx, cy, r] = calls.findLast(([n]) => n === 'arc');
    const eps = 1e-6;
    assert.ok(cx - r >= bx - eps && cx + r <= bx + bw + eps, '左右在界內');
    assert.ok(cy - r >= by - eps && cy + r <= by + bh + eps, '上下在界內');
  });
}

test('放開按鍵或輸入清空後停止移動', async () => {
  const y = await mountYard();
  y.act('move.left', 'start');
  y.run(0.2);
  assert.equal(y.act('move.left', 'stop'), 'accepted');
  const stopped = y.instance.debug();
  y.run(0.5);
  assert.deepEqual(y.instance.debug(), stopped);

  y.act('move.right', 'start');
  y.state.bound.reset('blur');
  y.run(0.5);
  assert.deepEqual(y.instance.debug(), stopped);
});

// ---- 出口與其他動作 ----
test('在出口旁邊互動會換到戰鬥試驗場', async () => {
  const y = await mountYard();
  y.act('move.forward', 'start');
  y.run(10);
  y.act('move.forward', 'stop');
  assert.ok(y.state.bound.getInteractTarget());
  assert.equal(y.act('world.interact', 'fire'), 'accepted');
  assert.deepEqual(y.state.travels, [[80, 'arena']]);
});

test('離出口很遠時互動不換層', async () => {
  const y = await mountYard();
  assert.equal(y.state.bound.getInteractTarget(), undefined);
  assert.equal(y.act('world.interact', 'fire'), 'rejected');
  assert.deepEqual(y.state.travels, []);
});

test('換層沒被受理時互動回 rejected', async () => {
  const y = await mountYard();
  y.services.travel.request = () => false;
  y.act('move.forward', 'start');
  y.run(10);
  assert.equal(y.act('world.interact', 'fire'), 'rejected');
});

test('其他動作回 unsupported', async () => {
  const y = await mountYard();
  for (const id of ['combat.attack', 'combat.skill', 'move.jump', 'move.sprint', 'camera.look']) {
    assert.equal(y.act(id, 'fire'), 'unsupported', id);
  }
});

// ---- 限制與登錄 ----
test('不引用 3D 函式庫，也不自己開畫面更新迴圈', () => {
  const src = readFileSync(new URL('../yard.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /three/i);
  assert.doesNotMatch(src, /requestAnimationFrame/);
});

test('登錄表認得第 80 層的測試小院', async () => {
  assert.deepEqual(resolveDestination(80, 'yard'), { floor: 80, scene: 'yard' });
  const scene = FLOORS[80].scenes.yard;
  assert.equal(scene.title, '測試小院（測試場景）');
  assert.equal(scene.safe_point, 'yard-gate');
  const mod = await scene.load();
  assert.equal(typeof mod.mount, 'function');
});

// ---- 換層前的收尾 ----
const settle = () => new Promise((r) => setImmediate(r));

async function leaving(options = { deadlineMs: 500 }) {
  const y = await mountYard();
  let done = false;
  const step = (dt) => { for (const fn of [...y.state.frameSubs]) fn(dt, 0); };
  const promise = y.instance.beforeUnmount(options);
  promise.then(() => { done = true; });
  const ctx = y.host.children[0].ctx;
  // 最後一次畫的暗色透明度；沒畫就是 0
  const shade = () => Number(/^rgba\(.*,\s*([\d.]+)\)$/.exec(ctx.fillStyle)?.[1] ?? 0);
  return { ...y, step, promise, ctx, shade, isDone: async () => { await settle(); return done; } };
}

test('beforeUnmount 清掉按住的方向，之後不再接收移動', async () => {
  const y = await mountYard();
  y.act('move.left', 'start');
  y.run(0.2);
  y.instance.beforeUnmount({ deadlineMs: 500 });
  const stopped = y.instance.debug();
  y.run(0.2);
  assert.equal(y.act('move.right', 'start'), 'rejected');
  y.run(0.2);
  assert.equal(y.instance.debug().x, stopped.x);
  assert.equal(y.instance.debug().y, stopped.y);
});

test('畫面淡成暗色，300 毫秒完成', async () => {
  const y = await leaving();
  y.step(0.1);
  const first = y.shade();
  y.step(0.1);
  assert.ok(first > 0 && y.shade() > first && y.shade() < 1, `${first} → ${y.shade()}`);
  assert.equal(await y.isDone(), false);
  y.step(0.1);
  assert.equal(y.shade(), 1);
  assert.deepEqual(y.ctx.calls.findLast(([n]) => n === 'fillRect'), ['fillRect', 0, 0, 800, 600]);
  assert.equal(await y.isDone(), true);
});

test('deadlineMs 比 300 小就用它', async () => {
  const y = await leaving({ deadlineMs: 100 });
  y.step(0.05);
  assert.equal(await y.isDone(), false);
  y.step(0.05);
  assert.equal(await y.isDone(), true);
});

test('時間只算主程式的畫面更新：沒有幀就不完成，也不用 setTimeout', async () => {
  const y = await leaving();
  await new Promise((r) => setTimeout(r, 350));
  assert.equal(await y.isDone(), false);
  const src = readFileSync(new URL('../yard.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /setTimeout/);
});

test('淡到一半就卸載：收尾照樣完成', async () => {
  const y = await leaving();
  y.step(0.1);
  await y.instance.unmount();
  assert.equal(await y.isDone(), true);
});

test('debug 回報有沒有呼叫過 beforeUnmount', async () => {
  const y = await mountYard();
  assert.equal(y.instance.debug().leaving, false);
  y.instance.beforeUnmount({ deadlineMs: 500 });
  assert.equal(y.instance.debug().leaving, true);
});

// ---- 裝置像素比自己變了（視窗大小沒變）：畫布要照新的倍率重畫 ----
test('裝置像素比 2 → 1、視窗大小沒變：畫布像素跟著變，變換矩陣重套', async () => {
  const y = await mountYard({ media: true });
  y.win.setDevicePixelRatio(2);
  y.win.emit('resize');
  const canvas = y.host.children[0];
  assert.deepEqual([canvas.width, canvas.height], [1600, 1200]);
  y.win.setDevicePixelRatio(1);
  assert.deepEqual([canvas.width, canvas.height], [800, 600]);
  assert.ok(canvas.ctx.calls.some(([n, ...a]) => n === 'setTransform' && a.join() === '1,0,0,1,0,0'));
  await y.instance.unmount();
});

test('裝置像素比 1 → 3：上限仍是 2；每次通知後只有一條查詢在聽', async () => {
  const y = await mountYard({ media: true });
  const canvas = y.host.children[0];
  assert.equal(y.win.activeMedia(), 1);
  y.win.setDevicePixelRatio(3);
  assert.deepEqual([canvas.width, canvas.height], [1600, 1200]);
  y.win.setDevicePixelRatio(1.5);
  assert.deepEqual([canvas.width, canvas.height], [1200, 900]);
  assert.equal(y.win.activeMedia(), 1);
  assert.equal(y.win.queries.at(-1).media, '(resolution: 1.5dppx)');
  await y.instance.unmount();
});

test('卸載後：裝置像素比的監聽移掉，再觸發不再改畫布', async () => {
  const y = await mountYard({ media: true });
  const canvas = y.host.children[0];
  await y.instance.unmount();
  assert.equal(y.win.activeMedia(), 0);
  const [w, h] = [canvas.width, canvas.height];
  y.win.setDevicePixelRatio(2);
  assert.deepEqual([canvas.width, canvas.height], [w, h]);
});

test('瀏覽器沒有 matchMedia：照常掛載，視窗大小改變仍會重畫', async () => {
  const y = await mountYard();
  assert.equal(typeof y.win.matchMedia, 'undefined');
  y.host.clientWidth = 500;
  y.win.emit('resize');
  assert.equal(y.host.children[0].width, 500);
  await y.instance.unmount();
});
