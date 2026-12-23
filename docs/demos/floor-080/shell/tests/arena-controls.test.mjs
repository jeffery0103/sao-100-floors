// 戰鬥試驗場的輸入處理。只用 Node 內建測試，不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const load = () => import('../arena-controls.js');

const DESKTOP_FREE = { source: 'desktop', pointerLocked: false };
const DESKTOP_LOCKED = { source: 'desktop', pointerLocked: true };
const TOUCH = { source: 'touch', pointerLocked: false };

async function setup(extra = {}) {
  const { createArenaControls } = await load();
  const calls = { attack: 0, interact: 0 };
  const probe = { attackResult: 'accepted', interactResult: 'accepted' };
  const controls = createArenaControls({
    onAttack: () => { calls.attack++; return probe.attackResult; },
    onInteract: () => { calls.interact++; return probe.interactResult; },
    ...extra,
  });
  const act = (id, phase = 'fire', more = {}) => controls.dispatch({ id, phase, time: 0, ...more });
  const view = () => ({ yaw: controls.yaw, pitch: controls.pitch });
  return { controls, calls, probe, act, view };
}

// ---- 移動和衝刺 ----
test('四個方向的 start、stop（end 也當放開）', async () => {
  const t = await setup();
  for (const id of ['move.forward', 'move.back', 'move.left', 'move.right']) {
    assert.equal(t.act(id, 'start'), 'accepted');
    assert.equal(t.controls.held[id], true, id);
    assert.equal(t.act(id, 'stop'), 'accepted');
    assert.equal(t.controls.held[id], false, id);
    t.act(id, 'start');
    t.act(id, 'end');
    assert.equal(t.controls.held[id], false, id);
  }
});

test('move.sprint：hold 開始衝刺，stop 停止', async () => {
  const t = await setup();
  assert.equal(t.act('move.sprint', 'hold'), 'accepted');
  assert.equal(t.controls.held['move.sprint'], true);
  assert.equal(t.act('move.sprint', 'stop'), 'accepted');
  assert.equal(t.controls.held['move.sprint'], false);
});

test('move.sprint：只有 start 不會衝刺（原本的行為是錯的）', async () => {
  const t = await setup();
  assert.equal(t.act('move.sprint', 'start'), 'unsupported');
  assert.equal(t.controls.held['move.sprint'], false);
});

test('move.sprint：tap 是短按，試驗場沒有閃避，回 unsupported', async () => {
  const t = await setup();
  assert.equal(t.act('move.sprint', 'tap'), 'unsupported');
  assert.equal(t.controls.held['move.sprint'], false);
  // 觸控預設是按下先送 tap、久按再送 hold：tap 不能擋掉後面的 hold
  assert.equal(t.act('move.sprint', 'hold'), 'accepted');
  assert.equal(t.controls.held['move.sprint'], true);
});

// ---- 視角 ----
test('look 和 camera.look 用同一個比例，dx 為正往右轉', async () => {
  const byMouse = await setup();
  byMouse.controls.look(100, 40);
  const byTouch = await setup();
  assert.equal(byTouch.act('camera.look', 'fire', { dx: 100, dy: 40, ...TOUCH }), 'accepted');
  assert.deepEqual(byTouch.view(), byMouse.view());
  assert.ok(Math.abs(byTouch.controls.yaw - -0.25) < 1e-9, '往右轉時 yaw 變小');
  assert.ok(Math.abs(byTouch.controls.pitch - -0.1) < 1e-9, '往下拖時看向下方');
});

test('上下角度有上下限', async () => {
  const t = await setup();
  t.act('camera.look', 'fire', { dx: 0, dy: -100000, ...TOUCH });
  assert.equal(t.controls.pitch, 1.3);
  t.act('camera.look', 'fire', { dx: 0, dy: 100000, ...TOUCH });
  assert.equal(t.controls.pitch, -1.3);
});

test('dx、dy 是 0 或不是數字時不改視角', async () => {
  const t = await setup();
  for (const more of [{ dx: 0, dy: 0 }, {}, { dx: NaN, dy: undefined }, { dx: '5', dy: null }, { dx: Infinity, dy: -Infinity }]) {
    t.act('camera.look', 'fire', { ...more, ...TOUCH });
    assert.deepEqual(t.view(), { yaw: 0, pitch: 0 }, JSON.stringify(more));
  }
});

test('camera.look：桌面沒鎖鼠時不轉（滑鼠滑過畫面不能轉視角）', async () => {
  const t = await setup();
  assert.equal(t.act('camera.look', 'fire', { dx: 50, dy: 50, ...DESKTOP_FREE }), 'rejected');
  assert.deepEqual(t.view(), { yaw: 0, pitch: 0 });
});

test('camera.look：桌面鎖鼠時轉，dx 為正往右轉', async () => {
  const t = await setup();
  assert.equal(t.act('camera.look', 'fire', { dx: 100, dy: 40, ...DESKTOP_LOCKED }), 'accepted');
  assert.ok(t.controls.yaw < 0);
  assert.ok(t.controls.pitch < 0);
});

test('camera.look：觸控一律轉，不管桌面有沒有鎖鼠', async () => {
  const t = await setup();
  assert.equal(t.act('camera.look', 'fire', { dx: 100, dy: 0, ...TOUCH }), 'accepted');
  assert.ok(t.controls.yaw < 0);
});

test('camera.look：沒有 source 的動作（不是主程式送來的）不轉', async () => {
  const t = await setup();
  assert.equal(t.act('camera.look', 'fire', { dx: 50, dy: 50 }), 'rejected');
  assert.equal(t.act('camera.look', 'fire', { dx: 50, dy: 50, pointerLocked: true }), 'rejected');
  assert.deepEqual(t.view(), { yaw: 0, pitch: 0 });
});

test('camera.look：每次事件各看自己的欄位，不記前一次', async () => {
  const t = await setup();
  assert.equal(t.act('camera.look', 'fire', { dx: 40, dy: 0, ...DESKTOP_FREE }), 'rejected');
  assert.equal(t.act('camera.look', 'fire', { dx: 40, dy: 0, ...DESKTOP_LOCKED }), 'accepted');
  const turned = t.controls.yaw;
  assert.equal(t.act('camera.look', 'fire', { dx: 40, dy: 0, ...DESKTOP_FREE }), 'rejected');
  assert.equal(t.controls.yaw, turned);
});

// ---- reset、攻擊、互動、其他 ----
test('reset 清掉方向和衝刺，視角不變', async () => {
  const t = await setup();
  t.act('move.forward', 'start');
  t.act('move.sprint', 'hold');
  t.controls.look(30, 10);
  const before = t.view();
  t.controls.reset();
  assert.ok(Object.values(t.controls.held).every((v) => v === false));
  assert.deepEqual(t.view(), before);
});

test('攻擊和互動呼叫傳進來的函式，回傳值照函式的結果', async () => {
  const t = await setup();
  assert.equal(t.act('combat.attack'), 'accepted');
  t.probe.attackResult = 'rejected';
  assert.equal(t.act('combat.attack'), 'rejected');
  assert.equal(t.calls.attack, 2);
  assert.equal(t.act('combat.attack', 'stop'), 'accepted');
  assert.equal(t.calls.attack, 2, '放開不再攻擊一次');
  assert.equal(t.act('world.interact'), 'accepted');
  t.probe.interactResult = 'rejected';
  assert.equal(t.act('world.interact'), 'rejected');
  assert.equal(t.calls.interact, 2);
});

test('不認得的動作回 unsupported', async () => {
  const t = await setup();
  for (const id of ['move.jump', 'combat.skill', 'ui.wheel', 'toString', '__proto__']) {
    assert.equal(t.act(id, 'start'), 'unsupported', id);
  }
});

// ---- 限制和頁面規則 ----
test('arena-controls.js 不引用任何東西', () => {
  const src = readFileSync(new URL('../arena-controls.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /import/);
  assert.doesNotMatch(src, /three/i);
});

test('arena.js 用這個模組，不再自己累加視角', () => {
  const src = readFileSync(new URL('../arena.js', import.meta.url), 'utf8');
  assert.match(src, /createArenaControls/);
  assert.doesNotMatch(src, /\byaw\s*-=/);
});

test('視角只靠 camera.look 的 source 和 pointerLocked 判斷：控制模組不查畫面，場景不把「有沒有觸控介面」傳給它', () => {
  const controls = readFileSync(new URL('../arena-controls.js', import.meta.url), 'utf8');
  assert.doesNotMatch(controls, /th-root|querySelector|document|hasTouchHud|isPointerLocked/);
  const src = readFileSync(new URL('../arena.js', import.meta.url), 'utf8');
  const call = src.slice(src.indexOf('createArenaControls({'), src.indexOf('});', src.indexOf('createArenaControls({')));
  assert.doesNotMatch(call, /hasTouchHud|isPointerLocked/);
});

test('鎖鼠時的視角只由 camera.look 轉，場景不再另外聽 mousemove（不然會轉兩次）', () => {
  const src = readFileSync(new URL('../arena.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /['"]mousemove['"]/);
  assert.doesNotMatch(src, /movementX/);
});

test('有觸控 HUD 時隱藏主程式的選單鈕', () => {
  const html = readFileSync(new URL('../../../../shared/shell/index.html', import.meta.url), 'utf8');
  const style = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  assert.match(style, /:has\(\.th-root\)\s+\.shell-menu-btn\s*\{\s*display:\s*none;?\s*\}/);
});
