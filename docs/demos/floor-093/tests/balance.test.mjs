// 難度：新手有輸有贏，一般人多半贏。模擬很慢，獨立成檔讓 node --test 平行執行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { PEOPLE, person, wins } from './bots.mjs';

test('難度：新手有輸有贏，一般人多半贏，一場約 3–5 分鐘；不用 Switch 明顯較難', t => {
  const r = Object.fromEntries(Object.entries(PEOPLE).map(([k, o]) => [k, [wins(x => person(o, x)), wins(x => person({ ...o, sw: false }, x))]]));
  for (const k in r) t.diagnostic(`${k}：勝率 ${Math.round(r[k][0].rate * 100)}%、${Math.round(r[k][0].time)} 秒；不用 Switch ${Math.round(r[k][1].rate * 100)}%、${Math.round(r[k][1].time)} 秒`);
  assert.ok(r.novice[0].rate > .1 && r.novice[0].rate < .8);   // 層主前一版四場贏一場，比新手模擬（43%）低，所以上限放寬
  // 以下四條原本寫在上一行的註解後面，從來沒執行過（2026-12-21 發現並拆開）。60 場的誤差約 5 個百分點
  assert.ok(r.normal[0].rate > .7, '一般人勝率 ' + r.normal[0].rate);
  assert.ok(r.normal[0].time > 170 && r.normal[0].time < 300, '一般人獲勝時間 ' + r.normal[0].time);
  assert.ok(r.normal[1].rate < r.normal[0].rate - .1 && r.normal[1].time > r.normal[0].time + 30, '一般人不用 Switch ' + JSON.stringify(r.normal[1]));
  assert.ok(r.novice[1].rate < r.novice[0].rate - .15, '新手不用 Switch ' + JSON.stringify(r.novice[1]));
});
