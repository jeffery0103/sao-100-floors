// 「重新載入」要前往的網址：目前網址把樓層和場景換成這次換層的目的地，其他參數照留。不開瀏覽器。
// 執行：node --test docs/shared/shell/tests/reload-url.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as travelModule from '../travel.js';

const OPTS = { timeout: 5000 };
const make = (...args) => travelModule.destinationUrl(...args);

test('樓層和場景被換成目的地，其他參數照留', OPTS, () => {
  const r = make('http://localhost/shell/index.html?floor=80&scene=yard&dev=1', 80, 'arena');
  const url = new URL(r.href);
  assert.equal(url.searchParams.get('floor'), '80');
  assert.equal(url.searchParams.get('scene'), 'arena');
  assert.equal(url.searchParams.get('dev'), '1');
  assert.equal(r.same, false);
});

test('換到別的樓層：樓層參數也換掉', OPTS, () => {
  const r = make('http://localhost/shell/index.html?floor=80&scene=yard', 81, 'town');
  const url = new URL(r.href);
  assert.equal(url.searchParams.get('floor'), '81');
  assert.equal(url.searchParams.get('scene'), 'town');
});

test('原本沒有樓層和場景參數：補上', OPTS, () => {
  const r = make('http://localhost/shell/index.html?linkstart=0', 80, 'arena');
  const url = new URL(r.href);
  assert.equal(url.searchParams.get('floor'), '80');
  assert.equal(url.searchParams.get('scene'), 'arena');
  assert.equal(url.searchParams.get('linkstart'), '0');
});

test('網址、路徑和 # 後面的部分不動', OPTS, () => {
  const r = make('http://localhost:8080/docs/shared/shell/index.html?floor=80&scene=yard#top', 80, 'arena');
  const url = new URL(r.href);
  assert.equal(url.origin, 'http://localhost:8080');
  assert.equal(url.pathname, '/docs/shared/shell/index.html');
  assert.equal(url.hash, '#top');
});

test('目的地和現在的網址相同：回報「相同」', OPTS, () => {
  const r = make('http://localhost/shell/index.html?floor=80&scene=arena&dev=1', 80, 'arena');
  assert.equal(r.same, true);
});

test('樓層寫成 080：換過之後的網址和現在的字串不同，不算相同', OPTS, () => {
  assert.equal(make('http://localhost/shell/index.html?scene=arena&floor=080', 80, 'arena').same, false);
});

// ── 「重新載入」的做法：網址已經是目的地就直接重新整理，不是才用取代 ──

const plan = (...args) => travelModule.reloadPlan(...args);

test('現在的網址已經是目的地：直接重新整理', OPTS, () => {
  assert.deepEqual(plan('http://localhost/shell/index.html?floor=80&scene=arena&dev=1', { floor: 80, scene: 'arena' }), { kind: 'reload' });
});

test('現在的網址不是目的地：用目的地的網址取代，其他參數照留', OPTS, () => {
  const r = plan('http://localhost/shell/index.html?floor=80&scene=yard&dev=1#top', { floor: 80, scene: 'arena' });
  assert.equal(r.kind, 'replace');
  const url = new URL(r.href);
  assert.equal(url.searchParams.get('scene'), 'arena');
  assert.equal(url.searchParams.get('dev'), '1');
  assert.equal(url.hash, '#top');
});

test('沒有目的地：直接重新整理', OPTS, () => {
  assert.deepEqual(plan('http://localhost/shell/index.html?floor=80&scene=yard'), { kind: 'reload' });
});

test('先把網址換成目的地，之後的「重新載入」就是重新整理（瀏覽器自己的重新整理載入的也是目的地）', OPTS, () => {
  const before = 'http://localhost/shell/index.html?floor=80&scene=yard&dev=1&dev=2&linkstart=0#top';
  const after = make(before, 80, 'arena').href;
  const url = new URL(after);
  assert.deepEqual(url.searchParams.getAll('dev'), ['1', '2'], '重複的參數照留');
  assert.equal(url.searchParams.get('linkstart'), '0');
  assert.equal(url.hash, '#top');
  assert.equal(url.searchParams.get('scene'), 'arena');
  assert.deepEqual(plan(after, { floor: 80, scene: 'arena' }), { kind: 'reload' });
  assert.equal(plan(before, { floor: 80, scene: 'arena' }).kind, 'replace');
});

test('shell.js：換網址和重新載入都用同一份算法（不另外拼網址）', OPTS, async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../shell.js', import.meta.url), 'utf8');
  const setUrl = source.slice(source.indexOf('setUrl(floor, scene)'), source.indexOf('setTitle(text)'));
  assert.ok(setUrl.includes('destinationUrl(location.href'), 'setUrl 沒有用 destinationUrl');
  assert.equal(setUrl.includes('searchParams.set'), false, 'setUrl 不該自己拼網址');
  const reload = source.slice(source.indexOf('reload(target)'), source.indexOf('now: () => performance.now()'));
  assert.ok(reload.includes('reloadPlan(location.href'), 'reload 沒有用 reloadPlan');
  assert.ok(reload.includes('location.replace') && reload.includes('location.reload()'));
});
