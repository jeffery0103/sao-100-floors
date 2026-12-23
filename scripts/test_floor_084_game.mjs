import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';

const repo = process.cwd();
const prefix = '/docs/demos/floor-084/';
const dest = resolve(process.env.FLOOR084_QA_DIR ?? tmpdir(), 'floor084-qa');
const known = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json',
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    const routed = path.startsWith(prefix + 'deps/') ?
      'node_modules/' + path.slice((prefix + 'deps/').length) : path.replace(/^\//, '');
    const target = resolve(repo, routed.endsWith('/') ? routed + 'index.html' : routed);
    if (!target.startsWith(repo + sep)) throw new Error('Outside QA server root');
    let file = await readFile(target);
    if (path === prefix || path === prefix + 'index.html') {
      const base = prefix + 'deps/';
      file = file.toString().replaceAll('https://cdn.jsdelivr.net/npm/three@0.187.0/', base + 'three/')
        .replaceAll('https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.21.0/', base + '@dimforge/rapier3d-compat/');
    }
    res.writeHead(200, { 'Content-Type': known[extname(target)] || 'application/octet-stream' }).end(file);
  } catch {
    res.writeHead(404).end();
  }
});
await mkdir(dest, { recursive: true });
await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
const base = `http://127.0.0.1:${server.address().port}${prefix}`;
const gpu = process.argv.includes('--gpu');
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--enable-webgpu-developer-features',
    '--ignore-gpu-blocklist', '--disable-background-networking', '--disable-component-update'],
});
const errors = [];
const messages = [];
const context = await browser.newContext({ viewport: { width: 1100, height: 660 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('console', line => {
  const msg = line.text();
  if (line.type() === 'error') errors.push('console: ' + msg.slice(0, 600));
  if (line.type() === 'warning') messages.push(msg.slice(0, 500));
});
page.on('pageerror', error => { errors.push(error.stack ?? error.message); });
page.on('response', response => {
  if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`);
});
const tel = () => page.evaluate(() => window.__QA_RIG__?.getTelemetry());
const at = (x, z = 0, yaw = 0, pitch = .32) => page.evaluate(([a,b,c,d]) => window.__QA_RIG__.cameraAt(a,b,c,d), [x,z,yaw,pitch]);
const frames = async count => {
  const target = (await tel()).frames + count;
  await page.waitForFunction(n => window.__QA_RIG__.getTelemetry().frames >= n, target, { timeout: 30000 });
};
const press = async k => { await page.keyboard.press(k); await frames(3); };

try {
  await page.goto(base + '?qa&quality=' + (gpu ? 'webgpu' : 'compat') +
    (process.argv.includes('--preview') ? '' : '&software-test'));
  await page.waitForFunction(() => document.querySelector('#start').disabled === false ||
    document.querySelector('#boot-status').dataset.error !== undefined, undefined, { timeout: 60000 });
  const status = await page.locator('#boot-status').textContent();
  console.log('boot:', status, await tel());
  assert.equal(await page.locator('#start').isEnabled(), true);
  await page.waitForTimeout(1100);
  await page.screenshot({ path: resolve(dest, gpu ? 'cover-webgpu.png' : 'cover-compat.png') });
  await page.locator('#start').click();
  await page.locator('.sao-ls-skip').click({ timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => window.__QA_RIG__?.getTelemetry().mode === 'play' ||
    document.querySelector('#boot-status').dataset.error !== undefined, undefined, { timeout: 60000 });
  let t = await tel();
  assert.equal(t.mode, 'play');
  assert.equal(t.hasEnvironmentIBL, true);
  await page.waitForTimeout(500);
  await page.screenshot({ path: resolve(dest, gpu ? 'town-webgpu.png' : 'town-compat.png') });
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__QA_RIG__.getTelemetry().x > 15.9, undefined, { timeout: 12000 });
  await page.keyboard.up('w');
  t = await tel();
  console.log('movement:', t);
  assert.ok(t.x > 15.4, 'W advances the player along the camera heading');
  const feet = await page.evaluate(() => window.__QA_RIG__.auditGroundingRayCasts());
  console.log('grounding:', feet);
  assert.deepEqual(feet, []);
  assert.deepEqual(errors, []);
  await at(24, 1, -.18, .54);
  await frames(9);
  await page.screenshot({ path: resolve(dest, gpu ? 'ground-webgpu.png' : 'ground-compat.png') });
  await page.keyboard.press('Tab');
  await page.locator('#ring-menu').waitFor();
  await page.screenshot({ path: resolve(dest, gpu ? 'menu-webgpu.png' : 'menu-compat.png') });
  await page.locator('#menu-resume').click();
  if (!process.argv.includes('--preview')) {
    await at(135, 0);
    await page.keyboard.down('w');
    await frames(14);
    await page.keyboard.up('w');
    assert.ok((await tel()).x < 137, 'locked observatory gate stops motion');
    await at(42, -3);
    await press('e');
    assert.equal((await tel()).story, 1);
    await at(32, -9);
    await press('e');
    assert.match(await page.textContent('#toast'), /觀測記錄 1／3/);
    await at(80, 0);
    await page.waitForFunction(() => document.querySelector('#location')?.textContent?.includes('格擋抗側風'));
    assert.equal(await page.locator('#prompt').isVisible(), false);
    await page.screenshot({ path: resolve(dest, gpu ? 'wind-bridge-webgpu.png' : 'wind-bridge-compat.png') });
    await at(104, 5);
    await press('e');
    assert.match(await page.textContent('#toast'), /觀測記錄 2／3/);
    await at(116, -1);
    await frames(3);
    assert.match(await page.textContent('#hint-text'), /校準子午巨鏡/);
    assert.match(await page.textContent('#objective'), /校準子午巨鏡/);
    await press('e');
    assert.equal((await tel()).story, 2);
    await at(136, -5);
    await press('e');
    assert.equal((await tel()).records, 7);
    assert.match(await page.textContent('#toast'), /星圖借據完成/);
    assert.equal(await page.textContent('#col'), '210');
    await press('e');
    assert.equal(await page.textContent('#col'), '210');
    await at(150, -16);
    await press('e');
    assert.equal((await tel()).shortcut, true);
    await at(171, 0);
    await press('e');
    assert.equal((await tel()).story, 2);
    assert.match(await page.textContent('#toast'), /吊籠/);
    await at(157, -6);
    await press('e');
    assert.equal((await tel()).story, 3);
    await at(171, 0);
    await press('e');
    assert.equal((await tel()).story, 3);
    assert.match(await page.textContent('#toast'), /失控監工/);
    console.log('Story interactions and shortcut passed');
    await at(174, 3.9, 0);
    for (let i = 0; i < 10 && (await tel()).kills === 0; i++) {
      await page.keyboard.press('k'); await frames(22);
    }
    assert.ok((await tel()).kills > 0, 'the patrol must be defeated by normal attacks');
    assert.match(await page.textContent('#objective'), /拉下配重井制動柄/);
    await at(171, 0);
    await press('e');
    assert.equal((await tel()).story, 4);
    await at(208, 0);
    await page.waitForFunction(() => window.__QA_RIG__.getTelemetry().bossActive);
    await frames(8);
    await page.screenshot({ path: resolve(dest, gpu ? 'boss-webgpu.png' : 'boss-compat.png') });
    console.log('Boss fight started');
    let logged = -1;
    const phases = new Set();
    for (let i = 0; i < 60 && !(await tel()).cleared; i++) {
      const current = await tel();
      phases.add(current.phase);
      if (logged !== current.phase) {
        logged = current.phase;
        console.log('Phase', current.phase + 1, 'boss hp', current.bossHp, 'player hp', current.hp);
      }
      if (current.hp < 67 && current.hpFlasks > 0) await page.keyboard.press('r');
      if (current.tell?.startsWith('破綻')) await page.keyboard.press('q');
      await page.keyboard.press('k');
      await frames(18);
      assert.notEqual((await tel()).mode, 'down');
    }
    assert.equal((await tel()).cleared, true);
    assert.deepEqual([...phases], [0, 1, 2, 3, 4], 'five phases must be reachable in order');
    await at(239, 0);
    await press('e');
    await page.waitForFunction(() => window.__QA_RIG__.getTelemetry().mode === 'win');
    assert.equal((await tel()).completed, true);
    await page.screenshot({ path: resolve(dest, gpu ? 'clear-webgpu.png' : 'clear-compat.png') });
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 35000 });
    await page.locator('#continue').waitFor({ timeout: 55000 });
    await page.waitForFunction(() => window.__QA_RIG__?.getTelemetry().completed === true, undefined, { timeout: 25000 });
    assert.equal((await tel()).completed, true);
    console.log('offline resume verified:', await tel());
  }
  assert.deepEqual(errors, []);
} catch (error) {
  await page.screenshot({ path: resolve(dest, gpu ? 'error-webgpu.png' : 'error-compat.png') }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  console.log('browser errors:', errors.slice(0, 15));
  console.log('browser warnings:', [...new Set(messages)].slice(0, 15));
  await browser.close();
  server.close();
}
