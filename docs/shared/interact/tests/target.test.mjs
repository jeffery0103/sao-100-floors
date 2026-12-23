// node --test docs/shared/interact/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInteractTargets } from '../target.js';
import { createActionBridge } from '../../aincrad-hud/action-bridge.js';

// 門在 x=0、寶箱在 x=1.2，玩家沿 x 軸走。寶箱開過就不能再開。
function scene() {
  const used = [], chest = { opened: false };
  const at = x => [
    { id: 'door', distance: Math.abs(x - 0), prompt: '開門', use: () => used.push('door') },
    { id: 'chest', distance: Math.abs(x - 1.2), prompt: '打開寶箱', available: () => !chest.opened,
      use: () => { chest.opened = true; used.push('chest'); } },
  ];
  return { used, chest, at };
}

test('門和寶箱並排：提示哪個就啟動哪個', () => {
  const { used, at } = scene();
  const pick = createInteractTargets();
  for (const x of [-.5, .3, .55, .65, .9, 1.5]) {
    const shown = pick.update(at(x));
    assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire', target: pick.getInteractTarget() }), 'accepted');
    assert.equal(used.at(-1), shown.id);
    if (shown.id === 'chest') break;
  }
  assert.equal(used.at(-1), 'chest');
});

test('站在中間時提示不來回跳，另一個要明顯更近才換', () => {
  const { at } = scene();
  const pick = createInteractTargets({ margin: .5 });
  assert.equal(pick.update(at(.2)).id, 'door');
  for (const x of [.6, .58, .62, .7, .8]) assert.equal(pick.update(at(x)).id, 'door', `x=${x}`);
  assert.equal(pick.update(at(.9)).id, 'chest');
  for (const x of [.6, .5, .4]) assert.equal(pick.update(at(x)).id, 'chest', `x=${x}`);
  assert.equal(pick.update(at(.3)).id, 'door');
});

test('提示與執行對不上的目標會被拒絕', () => {
  const { used, at } = scene();
  const pick = createInteractTargets();
  pick.update(at(0));
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire', target: 'chest' }), 'rejected');
  assert.deepEqual(used, []);
});

test('連按不重複發獎', () => {
  const { used, at } = scene();
  const pick = createInteractTargets();
  pick.update(at(1.2));
  const results = [1, 2, 3].map(() => pick.dispatch({ id: 'world.interact', phase: 'fire', target: 'chest' }));
  assert.deepEqual(results, ['accepted', 'rejected', 'rejected']);
  // 下一幀寶箱已開，不再是目標，門太遠時沒有目標。
  assert.equal(pick.update(at(3.5)), null);
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire' }), 'rejected');
  assert.deepEqual(used, ['chest']);
});

test('輸入 ID 或對話開啟時按鍵不觸發場景，回到遊戲按一次只觸發一次', () => {
  const { used, at } = scene();
  let typing = true;
  const pick = createInteractTargets({ blocked: () => typing });
  assert.equal(pick.update(at(0)), null);
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire' }), 'rejected');
  assert.deepEqual(used, []);
  typing = false;
  pick.update(at(0));
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire', target: 'door' }), 'accepted');
  assert.deepEqual(used, ['door']);
});

test('鍵盤與觸控經 action-bridge 選到相同目標，走同一動作', () => {
  for (const source of ['key', 'touch']) {
    const { used, at } = scene();
    const pick = createInteractTargets(), results = [];
    const bridge = createActionBridge({ dispatch: e => { const r = pick.dispatch(e); results.push(r); return r; }, reset() {} });
    pick.update(at(1));
    const target = pick.getInteractTarget();
    if (source === 'key') {
      bridge.send({ type: 'keydown', code: 'KeyF', repeat: false, time: 0, target });
      bridge.send({ type: 'keyup', code: 'KeyF', time: 30 });
    } else {
      bridge.send({ type: 'touchstart', pointerId: 1, role: 'interact', target, time: 0 });
      bridge.send({ type: 'touchend', pointerId: 1, time: 30 });
    }
    assert.deepEqual(results, ['accepted'], source);
    assert.deepEqual(used, ['chest'], source);
  }
});

test('超出距離、不可用與 clear 時沒有目標，通知只在換目標時發出', () => {
  const pick = createInteractTargets({ range: 2 }), seen = [];
  pick.onChange(v => seen.push(v?.id ?? null));
  pick.update([{ id: 'far', distance: 3, prompt: '' }, { id: 'off', distance: 1, available: false }]);
  pick.update([{ id: 'lever', distance: 1, prompt: '拉下拉桿' }]);
  pick.update([{ id: 'lever', distance: 1.1, prompt: '拉下拉桿' }]);
  pick.clear();
  assert.deepEqual(seen, ['lever', null]);
  assert.equal(pick.dispatch({ id: 'move.forward', phase: 'start' }), 'unsupported');
});

test('省略、undefined、null 的 target 一律拒絕且不呼叫 use()', () => {
  const { used, at } = scene();
  const pick = createInteractTargets();
  pick.update(at(1));
  assert.equal(pick.current.id, 'chest');
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire' }), 'rejected');
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire', target: undefined }), 'rejected');
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire', target: null }), 'rejected');
  assert.deepEqual(used, []);
});

test('觸控按下時選中門，放開前換成寶箱或清除目標，舊事件不啟動任何物件', () => {
  for (const change of ['switch', 'clear']) {
    const { used, at } = scene();
    const pick = createInteractTargets();
    pick.update(at(0));
    const target = pick.getInteractTarget();
    assert.equal(target, 'door');
    if (change === 'switch') { pick.update(at(1.2)); assert.equal(pick.current.id, 'chest'); }
    else pick.clear();
    assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire', target }), 'rejected', change);
    assert.deepEqual(used, [], change);
  }
});

test('拒絕錯誤事件後同一輪仍可接受一次正確目標，重複觸發才被拒絕', () => {
  const { used, at } = scene();
  const pick = createInteractTargets();
  pick.update(at(0));
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire' }), 'rejected');
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire', target: 'chest' }), 'rejected');
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire', target: 'door' }), 'accepted');
  assert.equal(pick.dispatch({ id: 'world.interact', phase: 'fire', target: 'door' }), 'rejected');
  assert.deepEqual(used, ['door']);
});

test('同一物件的提示文字改變時也通知 onChange', () => {
  const pick = createInteractTargets(), seen = [];
  pick.onChange(v => seen.push(v && `${v.id}:${v.prompt}`));
  pick.update([{ id: 'door', distance: 1, prompt: '開門' }]);
  pick.update([{ id: 'door', distance: 1, prompt: '開門' }]);
  pick.update([{ id: 'door', distance: 1, prompt: '關門' }]);
  assert.deepEqual(seen, ['door:開門', 'door:關門']);
});

test('同一物件原地改提示：開門→關門→關門只通知兩次', () => {
  const pick = createInteractTargets(), seen = [];
  pick.onChange(v => seen.push(v?.prompt ?? null));
  const door = { id: 'door', distance: 0.5, prompt: '開門', use() {} };
  pick.update([door]);
  door.prompt = '關門';
  pick.update([door]);
  pick.update([door]);
  assert.deepEqual(seen, ['開門', '關門']);
});

test('距離為負數的候選一律忽略，不會搶走正常目標', () => {
  const pick = createInteractTargets({ range: 2 });
  pick.update([{ id: 'bad', distance: -1, prompt: '錯誤' }]);
  assert.equal(pick.current, null);
  pick.update([{ id: 'bad', distance: -0.5, prompt: '錯誤' }, { id: 'door', distance: 1, prompt: '開門' }]);
  assert.equal(pick.current?.id, 'door');
});
