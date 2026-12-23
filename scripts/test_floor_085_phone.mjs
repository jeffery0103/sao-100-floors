// 第 85 層手機：走路步態與點兩下不放大。node scripts/test_floor_085_phone.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { gaits, createGait } from '../docs/demos/floor-024/gait.js';
import * as kirito from '../docs/demos/floor-024/kirito.js';
import * as asuna from '../docs/demos/floor-024/asuna.js';
import * as yuuki from '../docs/demos/floor-024/yuuki.js';
import { PACE, createPace, gaitMode, topOf, longRun, stepLength } from '../docs/demos/floor-085/pace.js';
import { stopZoom } from '../docs/demos/floor-085/phone.js';
import { FOE_STATS } from '../docs/demos/floor-085/combat.js';

yuuki.enlist(heroes, gaits); kirito.refit(gaits); asuna.refit(gaits);

// 直線走 6 秒，回傳每秒步數、每步公尺數，以及著地的腳滑了多少
function walk(g, speed) {
  const w = createGait(g), dt = 1 / 60, mode = gaitMode(speed), top = topOf(mode);
  let x = 0, steps = 0, slide = 0, before = {};
  const at = () => ({ x, y: 0, z: 0, yaw: 0, vx: -speed, vz: 0, mode, top });
  w.reset(at());
  for (let i = 0; i < 360; i++) {
    x -= speed * dt; w.step(at(), dt);
    const now = w.planted();
    for (const s of ['left', 'right']) {
      if (i > 120 && now[s] && !before[s]) steps++;
      if (now[s] && before[s]) slide = Math.max(slide, Math.hypot(now[s][0] - before[s][0], now[s][1] - before[s][1]));
    }
    before = now;
  }
  return { rate: steps / 4, slide };
}
test('三位主角走與跑：每秒步數像真人，著地的腳不滑，腳步聲的步長與步態一致', () => {
  for (const id of ['kirito', 'asuna', 'yuuki']) {
    const g = longRun(gaits[id]);
    for (const [speed, low, high] of [[PACE.walk / 2, 1.8, 3], [PACE.walk, 2.8, 3.8], [PACE.boss, 3, 4.3], [PACE.run, 3.3, 4.5]]) {
      const { rate, slide } = walk(g, speed);
      assert.ok(rate >= low && rate <= high, `${id} ${speed} m/s：每秒 ${rate} 步`);
      assert.ok(slide < 1e-6);
      assert.ok(Math.abs(speed / rate - stepLength(g, speed)) < 0.2 * stepLength(g, speed), `${id} ${speed} 步長`);
    }
  }
});
test('搖桿半推是走、推到底是跑，邊界不會來回跳；Boss 戰維持原本的速度', () => {
  const p = createPace(), half = p.speed({ move: 0.5, stick: 0.5 });
  assert.ok(half > 1 && half < PACE.walk);
  assert.equal(p.speed({ move: 0.9, stick: 0.9 }), PACE.walk);
  assert.equal(p.speed({ move: 1, stick: 1 }), PACE.run);
  assert.equal(p.speed({ move: 0.88, stick: 0.88 }), PACE.run);
  assert.equal(p.speed({ move: 0.8, stick: 0.8 }) <= PACE.walk, true);
  assert.equal(p.speed({ move: 1 }), PACE.walk); assert.equal(p.speed({ move: 1, held: true }), PACE.run);
  assert.equal(p.speed({ move: 1, stick: 1, boss: true }), 7); assert.equal(p.speed({ move: 0.5, stick: 0.5, boss: true }), 3.5);
});
test('奔跑甩得開野外魔物', () => { for (const f of Object.values(FOE_STATS)) assert.ok(PACE.run > f.chase * 1.2 * 2); });

test('點兩下：第二下不觸發瀏覽器放大，按鈕仍收到點擊；文字欄位、捲動與單點照舊', () => {
  globalThis.MouseEvent ??= class extends Event { constructor(t, o) { super(t, o); } };
  const doc = new EventTarget(); stopZoom(doc);
  let clicks = 0, field = false;
  doc.addEventListener('click', () => clicks++);
  const target = { closest: () => (field ? {} : null), dispatchEvent: () => { clicks++; } };
  const touch = (type, time, x = 0) => {
    const e = new Event(type, { cancelable: true }), t = [{ clientX: x, clientY: 0 }];
    for (const [k, v] of Object.entries({ timeStamp: time, target, changedTouches: t, touches: type === 'touchstart' ? t : [] })) Object.defineProperty(e, k, { value: v });
    doc.dispatchEvent(e); return e.defaultPrevented;
  };
  const tap = (time, to = 0) => { touch('touchstart', time); return touch('touchend', time + 40, to); };
  assert.equal(tap(1000), false, '單點照舊');
  assert.equal(tap(1200), true); assert.equal(clicks, 1, '第二下補送點擊');
  assert.equal(tap(1400), true); assert.equal(clicks, 2, '連點每下都算');
  assert.equal(tap(3000), false);
  assert.equal(tap(3200, 80), true); assert.equal(clicks, 2, '捲動不當成點擊');
  field = true; tap(5000); assert.equal(tap(5200), false, '文字欄位不攔');
  for (const t of ['gesturestart', 'gesturechange', 'dblclick']) { const e = new Event(t, { cancelable: true }); doc.dispatchEvent(e); assert.ok(e.defaultPrevented, t); }
});
