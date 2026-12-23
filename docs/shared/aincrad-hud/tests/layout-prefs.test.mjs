// node --test "docs/shared/aincrad-hud/tests/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY, CONTROLS, LIMITS, emptyPrefs, sanitize, loadPrefs, savePrefs,
  getOverride, setOverride, setStyleOverride, hasPositionOverride, resetPrefs,
  placeWithin, orientationOf, partyColumn, partyJumpShift, placePrompt,
} from '../layout-prefs.js';

// 最小的 localStorage 替身。
function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem:k => (m.has(k) ? m.get(k) : null),
    setItem:(k, v) => m.set(k, String(v)),
    removeItem:k => m.delete(k),
    dump:() => Object.fromEntries(m),
  };
}

test('鍵名固定、跟樓層存檔分開', () => {
  assert.equal(STORAGE_KEY, 'aincrad-hud.layout.v1');
  assert.ok(!STORAGE_KEY.startsWith('sao_'));
});

test('方向判斷：高大於寬是直向，正方形算橫向', () => {
  assert.equal(orientationOf(411, 830), 'portrait');
  assert.equal(orientationOf(941, 415), 'landscape');
  assert.equal(orientationOf(500, 500), 'landscape');
});

test('沒有存過或沒有 localStorage：回傳空的預設', () => {
  assert.deepEqual(loadPrefs(memoryStorage()), emptyPrefs());
  assert.deepEqual(loadPrefs(null), emptyPrefs());
  assert.deepEqual(loadPrefs(undefined), emptyPrefs());
});

test('壞掉的資料不丟例外：JSON 錯誤、版本不符、型別錯誤都回預設', () => {
  for (const bad of ['{', '"x"', '[]', JSON.stringify({ v:2, portrait:{ attack:{ dx:5 } } }), JSON.stringify({ v:1, portrait:'x' })]) {
    assert.deepEqual(loadPrefs(memoryStorage({ [STORAGE_KEY]:bad })), emptyPrefs(), bad);
  }
  const throwing = { getItem() { throw new Error('denied'); } };
  assert.deepEqual(loadPrefs(throwing), emptyPrefs());
});

test('sanitize：未知項目丟掉、數值夾在範圍內、預設值不存', () => {
  const out = sanitize({ v:1, landscape:{
    attack:{ dx:10.6, dy:-3, scale:9, opacity:0 },
    hacker:{ dx:1 },
    jump:{ dx:0, dy:0, scale:1, opacity:1 },
    dodge:{ dx:'1', dy:NaN, scale:Infinity },
  } });
  assert.deepEqual(out.landscape.attack, { dx:11, dy:-3, scale:LIMITS.scale[1], opacity:LIMITS.opacity[0] });
  assert.equal(out.landscape.hacker, undefined);
  assert.equal(out.landscape.jump, undefined);
  assert.equal(out.landscape.dodge, undefined);   // 全部回到預設
  assert.deepEqual(out.portrait, {});
});

test('直向、橫向各存一份，互不影響', () => {
  let p = emptyPrefs();
  p = setOverride(p, 'landscape', 'attack', { dx:40 });
  assert.deepEqual(getOverride(p, 'landscape', 'attack'), { dx:40, dy:0, scale:1, opacity:1 });
  assert.deepEqual(getOverride(p, 'portrait', 'attack'), { dx:0, dy:0, scale:1, opacity:1 });
});

test('setOverride 不改原本物件；未知項目或方向被忽略', () => {
  const p = emptyPrefs();
  const q = setOverride(p, 'portrait', 'jump', { scale:1.2 });
  assert.deepEqual(p, emptyPrefs());
  assert.equal(q.portrait.jump.scale, 1.2);
  assert.deepEqual(setOverride(q, 'portrait', 'nope', { dx:1 }), q);
  assert.deepEqual(setOverride(q, 'sideways', 'jump', { dx:1 }), q);
});

test('resetPrefs：單一項目或整個方向', () => {
  let p = setOverride(emptyPrefs(), 'portrait', 'jump', { dx:5 });
  p = setOverride(p, 'portrait', 'menu', { dy:5 });
  p = setOverride(p, 'landscape', 'menu', { dy:7 });
  const one = resetPrefs(p, 'portrait', 'jump');
  assert.deepEqual(Object.keys(one.portrait), ['menu']);
  const all = resetPrefs(p, 'portrait');
  assert.deepEqual(all.portrait, {});
  assert.equal(all.landscape.menu.dy, 7);
});

test('save／load 來回一致；全部預設時刪掉鍵', () => {
  const s = memoryStorage();
  const p = setOverride(emptyPrefs(), 'landscape', 'minimap', { scale:1.3, opacity:.6, dx:-20 });
  assert.equal(savePrefs(p, s), true);
  assert.deepEqual(loadPrefs(s), p);
  assert.equal(savePrefs(resetPrefs(p, 'landscape'), s), true);
  assert.deepEqual(s.dump(), {});
});

test('save 失敗（空間滿）回 false、不丟例外', () => {
  const full = { setItem() { throw new Error('QuotaExceededError'); }, removeItem() {} };
  assert.equal(savePrefs(setOverride(emptyPrefs(), 'portrait', 'jump', { dx:1 }), full), false);
});

test('placeWithin：加上位移後夾在可用範圍內', () => {
  const box = { left:0, top:0, right:400, bottom:800 };
  assert.deepEqual(placeWithin([100, 100], { dx:20, dy:-10 }, 30, box), [120, 90]);
  assert.deepEqual(placeWithin([100, 100], { dx:-500, dy:5000 }, 30, box), [30, 770]);
  // 寬度比項目還小時那一軸置中，不會算出 NaN 或反向；高度還夠的那一軸照常夾住
  assert.deepEqual(placeWithin([10, 10], { dx:0, dy:0 }, 300, box), [200, 300]);
});

test('每個可自訂項目都有中英名稱', async () => {
  const { CONTROL_NAMES } = await import('../layout-prefs.js');
  for (const id of CONTROLS) assert.equal(CONTROL_NAMES[id].length, 2, id);
});

test('新錨點可以存進 v1 版面，原版面逐項維持原錨點', () => {
  const old = { v:1, landscape:{ menu:{ dx:8, dy:-2, scale:1, opacity:.8 } }, portrait:{} };
  const s = memoryStorage({ [STORAGE_KEY]:JSON.stringify(old) });
  const next = setOverride(loadPrefs(s), 'portrait', 'minimap', { anchor:'safe-area' });
  assert.equal(savePrefs(next, s), true);
  const loaded = loadPrefs(s);
  assert.deepEqual(loaded.landscape, old.landscape);
  assert.equal(loaded.portrait.minimap.anchor, 'safe-area');
  assert.equal(getOverride(loaded, 'landscape', 'menu').anchor, undefined);
  assert.equal(getOverride(resetPrefs(loaded, 'portrait', 'minimap'), 'portrait', 'minimap').anchor, undefined);
});

test('首次只改樣式的項目重整後仍使用自動定位，恢復樣式也能清除紀錄', () => {
  const ids = ['menu', 'minimap', 'party', 'jump'];
  const s = memoryStorage();
  let prefs = emptyPrefs();
  for (const id of ids) {
    prefs = setStyleOverride(prefs, 'landscape', id, 'opacity', .8);
    prefs = setStyleOverride(prefs, 'landscape', id, 'scale', 1.1);
  }
  savePrefs(prefs, s);
  prefs = loadPrefs(s);
  for (const id of ids) {
    assert.deepEqual(getOverride(prefs, 'landscape', id), { dx:0, dy:0, opacity:.8, scale:1.1, anchor:'auto' });
    assert.equal(hasPositionOverride(prefs, 'landscape', id), false);
    prefs = setStyleOverride(prefs, 'landscape', id, 'scale', 1);
    prefs = setStyleOverride(prefs, 'landscape', id, 'opacity', 1);
  }
  savePrefs(prefs, s);
  assert.equal(s.getItem(STORAGE_KEY), null);
});

test('舊 v1 位置與新手動位置都可續調樣式，保留各自的錨點', () => {
  const old = sanitize({ v:1, landscape:{ menu:{ opacity:.85 }, party:{ dx:-10 }, jump:{ dx:4, dy:8 } } });
  let prefs = old;
  for (const id of ['menu', 'party', 'jump']) {
    prefs = setStyleOverride(prefs, 'landscape', id, 'opacity', .8);
    assert.equal(hasPositionOverride(prefs, 'landscape', id), true);
    assert.equal(getOverride(prefs, 'landscape', id).anchor, undefined);
    assert.equal(getOverride(prefs, 'landscape', id).dx, old.landscape[id].dx);
    assert.equal(getOverride(prefs, 'landscape', id).dy, old.landscape[id].dy);
  }
  prefs = setStyleOverride(prefs, 'portrait', 'party', 'opacity', .8);
  prefs = setOverride(prefs, 'portrait', 'party', { anchor:'safe-area', dx:-10 });
  prefs = setStyleOverride(prefs, 'portrait', 'party', 'opacity', .7);
  assert.equal(hasPositionOverride(prefs, 'portrait', 'party'), true);
  assert.deepEqual(getOverride(prefs, 'portrait', 'party'), { dx:-10, dy:0, scale:1, opacity:.7, anchor:'safe-area' });
});

test('手動隊伍仍能讓自動跳躍鍵避讓，擋住其他按鍵時保持原位', () => {
  const jump = { left:727.61, top:173.65, right:783.61, bottom:244.65 };
  const box = { left:42, top:13, right:810, bottom:370 };
  const party = { left:740, top:21, right:791, bottom:286 };
  const wheel = { left:619.19, top:133.61, right:671.19, bottom:185.61 };
  const attack = { left:621.44, top:248.12, right:699.44, bottom:326.12 };
  const dodge = { left:732, top:288, right:794, bottom:365 };
  assert.ok(Math.abs(partyJumpShift(jump, party, box, [wheel, attack, dodge]) + 47.61) < .001);
  assert.equal(partyJumpShift(jump, party, box, [wheel, { ...attack, top:210 }, dodge]), 0);
  assert.equal(partyJumpShift(jump, { ...party, bottom:165 }, box, [wheel, attack, dodge]), 0);
});

test('五位隊友在安全區內直排，與右下動作鍵相遇時向左讓位', () => {
  const box = { left:46, top:10, right:798, bottom:365 };
  const thumb = { left:706, top:204, right:789, bottom:264 };
  const clear = partyColumn(5, 48, box, []);
  const shifted = partyColumn(5, 48, box, [thumb]);
  assert.deepEqual(clear, { x:762, y:42, size:48, gap:8 });
  assert.equal(shifted.x, 676);
  assert.equal(shifted.y, clear.y);
  assert.ok(shifted.y + 4 * (shifted.size + shifted.gap) + shifted.size / 2 + 3 <= box.bottom);
});

test('特別矮的可用區域同樣能容納整欄隊友', () => {
  const box = { left:2, top:2, right:598, bottom:228 };
  const col = partyColumn(5, 48, box, []);
  assert.ok(col.size > 40 && col.size < 48);
  assert.ok(col.y + 4 * (col.size + col.gap) + col.size / 2 + 3 <= box.bottom);
});

test('短橫向保留 48 px 右欄，先收間距、必要時才移未自訂的跳躍鍵', () => {
  const box = { left:42, top:13, right:810, bottom:370 };
  const attack = { left:621.44, top:248.12, right:699.44, bottom:326.12 };
  const wheel = { left:619.19, top:133.61, right:671.19, bottom:185.61 };
  const dodge = { left:732, top:288, right:794, bottom:365 };
  const jump = { left:727.61, top:173.65, right:783.61, bottom:244.65 };
  const obstacles = [attack, wheel, dodge];
  const five = partyColumn(5, 48, box, obstacles, jump);
  assert.deepEqual([five.x, five.y, five.size, five.gap], [774, 45, 48, 5.5]);
  assert.ok(Math.abs(five.jumpShift + 37.61) < .001);
  assert.ok(jump.left + five.jumpShift > wheel.right);
  assert.ok(jump.bottom < attack.top);
  const three = partyColumn(3, 48, box, obstacles, jump);
  assert.equal(three.x, five.x);
  assert.equal(three.jumpShift, undefined);
  assert.ok(three.gap < 8);
  const savedJump = partyColumn(5, 48, box, [...obstacles, jump]);
  assert.equal(savedJump.jumpShift, undefined);
  assert.ok(savedJump.x < five.x);
});

test('角色右側的兩顆互動按鈕向上避開技能鍵，維持原本的水平位置', () => {
  const box = { left:8, top:8, right:836, bottom:382 };
  const skill = { left:555.02, top:207.44, right:609.02, bottom:276.44 };
  const party = { left:782, top:10, right:833, bottom:173 };
  const near = placePrompt(474, 132.3, 128, 102, box, [skill, party]);
  assert.equal(near[0], 474);
  assert.ok(Math.abs(near[1] + 102 + 6 - skill.top) < .001);
});

test('互動提示無法上下避開碰撞時，改用同一高度的側邊空位', () => {
  const box = { left:8, top:8, right:380, bottom:150 };
  const controls = [{ left:200, right:260, top:12, bottom:145 }];
  assert.deepEqual(placePrompt(170, 21, 104, 66, box, controls), [90, 21]);
});
