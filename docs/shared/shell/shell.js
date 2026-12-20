// 全塔主程式雛形（RFC-0011 第 1 階段）。
// 進塔只登入一次；換層時主程式留著，只卸載舊場景、掛上新場景。
// 網址：?floor=N&scene=S（只收已登錄的識別碼）、?linkstart=0（略過登入）、?esc=menu-once（Esc 試驗規則）。

import { launchLinkStartLogin } from '../link-start-login.js';
import { createScope } from './scope.js';
import { FLOORS, resolveDestination, listDestinations } from './registry.js';
import { createInputService } from './services/input.js';
import { createFrameService } from './services/frame.js';
import { createSettings } from './services/settings.js';
import { createSaveService } from './services/save.js';
import { createShellUi } from './ui.js';

const log = {
  info: (...a) => console.info(...a),
  warn: (...a) => console.warn(...a),
  error: (...a) => console.error(...a),
  timings: [],
};

const qs = new URLSearchParams(location.search);
const host = document.getElementById('scene-host');
const ui = createShellUi({ root: document.getElementById('shell-ui') });
const settings = createSettings();
if (qs.get('esc') === 'menu-once' || qs.get('esc') === 'rfc0004') settings.set('escMode', qs.get('esc'));
const frame = createFrameService({ log });
const save = createSaveService({ log }); // 展示直達：隔離的暫時進度，不動正式存檔
const session = { playerId: null };
// 轉移門清單只在雛形的開發旗標下出現；正式版照 RFC 用遊戲內的傳送門
const devTravel = qs.get('dev') === '1';
let lastUnmount = null;

let current = null;      // { floor, scene, instance, scope, abort, saveGrant }
let lastGood = null;     // 最後一次掛載成功的目的地
let travelSeq = 0;

const input = createInputService({
  log,
  escMode: settings.get('escMode'),
  onSystemMenu: (why) => (why === 'back' ? closeMenu() : openMenu(why)),
});
settings.onChange((k, v) => { if (k === 'escMode') input.setEscMode(v); });

function legacyUrlFor(floor) {
  return new URL(`../../demos/floor-${String(floor).padStart(3, '0')}/index.html`, import.meta.url).href;
}

function menuState() {
  const where = current ? `${current.floor}F ${FLOORS[current.floor].scenes[current.scene].title}` : '（尚未進場）';
  return {
    where,
    escMode: input.escMode,
    destinations: !devTravel ? [] : listDestinations().map((d) => ({ ...d, current: current && d.floor === current.floor && d.scene === current.scene })),
    legacyUrl: legacyUrlFor(current?.floor ?? 80),
    saveNote: save.persistent ? '' : '試玩進度：只存在這個分頁，不動正式存檔',
  };
}

function openMenu() {
  if (input.owner !== 'scene') return;
  input.setOwner('menu');
  ui.openMenu(menuState());
}

function closeMenu() {
  if (!ui.menuOpen) return;
  ui.closeMenu();
  input.setOwner('scene', 'menu-close');
  current?.instance?.focus?.();
  ui.toast('點一下畫面就能繼續操作');
}

ui.setHandlers({
  onMenu: openMenu,
  onResume: closeMenu,
  onTravel: (d) => { ui.closeMenu(); travel(d.floor, d.scene); },
  onEscMode: (m) => { settings.set('escMode', m); ui.openMenu(menuState()); },
});

async function unmountCurrent(reason) {
  if (!current) return;
  const c = current;
  current = null;
  c.saveGrant.revoke();
  c.abort.abort(new DOMException(reason, 'AbortError'));
  const t0 = performance.now();
  try { await c.instance?.unmount?.(); } catch (err) { log.warn('[shell] 卸載出錯', err); }
  const errors = await c.scope.close();
  try { lastUnmount = { from: `${c.floor}/${c.scene}`, ...(c.instance?.debug?.() ?? {}) }; } catch { lastUnmount = { from: `${c.floor}/${c.scene}` }; }
  log.info(`[shell] 已卸載 ${c.floor}F/${c.scene}（${(performance.now() - t0).toFixed(0)} ms，清理錯誤 ${errors.length}）`);
}

// 換層順序（RFC-0011 §2.4）：核對 → 停輸入 → 卸載並等清理 → 掛載 → 成功才提交網址並顯示
async function travel(floorN, sceneId, { fallback = true } = {}) {
  const seq = ++travelSeq;
  const dest = resolveDestination(floorN, sceneId);
  if (!dest) { ui.toast('這個目的地還沒登錄'); return false; }
  const def = FLOORS[dest.floor];
  const sceneDef = def.scenes[dest.scene];
  const t0 = performance.now();

  input.setOwner('travel');
  ui.clearError();
  ui.splash(`前往 ${dest.floor}F ${sceneDef.title}…`);
  await unmountCurrent('travel');
  if (seq !== travelSeq) return false; // 已經有更新的請求

  const abort = new AbortController();
  const scope = createScope(`${dest.floor}F/${dest.scene}`, log);
  const saveGrant = save.forMount(dest);
  scope.defer(() => saveGrant.revoke());
  const slot = document.createElement('div');
  slot.className = 'scene-slot';
  host.append(slot);
  scope.defer(() => slot.remove());

  // 轉移只接受已登錄的目的地；離場後這份介面失效
  let travelLive = true;
  scope.defer(() => { travelLive = false; });
  const travelApi = { request: (f, s) => (travelLive && resolveDestination(f, s) ? (setTimeout(() => travel(f, s)), true) : false) };
  const services = { input, frame, ui: { toast: ui.toast, splash: (t) => { if (seq === travelSeq) ui.splash(t); } }, save: saveGrant.api, settings, session, travel: travelApi };
  const context = { signal: abort.signal, scope, floor: dest.floor, scene: dest.scene, safePoint: sceneDef.safe_point, log };
  try {
    const mod = await sceneDef.load();
    abort.signal.throwIfAborted();
    if (seq !== travelSeq) throw new DOMException('superseded', 'AbortError');
    const instance = await mod.mount(slot, services, context);
    if (seq !== travelSeq || abort.signal.aborted) {
      await instance?.unmount?.();
      throw new DOMException('superseded', 'AbortError');
    }
    current = { ...dest, instance, scope, abort, saveGrant };
    lastGood = dest;
    await save.commitTravel(dest.floor, dest.scene);
    const url = new URL(location.href);
    url.searchParams.set('floor', dest.floor);
    url.searchParams.set('scene', dest.scene);
    history.replaceState(null, '', url);
    document.title = `${def.title}｜${sceneDef.title}（主程式雛形）`;
    const ms = performance.now() - t0;
    log.timings.push({ to: `${dest.floor}/${dest.scene}`, ms: Math.round(ms) });
    log.info(`[shell] 進入 ${dest.floor}F/${dest.scene}（${ms.toFixed(0)} ms）`);
    ui.hideSplash();
    input.setOwner('scene', 'enter');
    instance?.focus?.();
    return true;
  } catch (err) {
    abort.abort(err);
    await scope.close();
    if (seq !== travelSeq) return false; // 被更新的請求取代，不顯示錯誤
    log.error(`[shell] 掛載 ${dest.floor}F/${dest.scene} 失敗`, err);
    if (fallback && lastGood && (lastGood.floor !== dest.floor || lastGood.scene !== dest.scene)) {
      ui.toast('載入失敗，回到上一個安全點');
      return travel(lastGood.floor, lastGood.scene, { fallback: false });
    }
    ui.error(`載入失敗：${err?.message ?? err}`, [
      ['重試', () => travel(dest.floor, dest.scene)],
      ['開原本的單層網址', () => location.assign(legacyUrlFor(dest.floor))],
    ]);
    return false;
  }
}

async function boot() {
  const want = resolveDestination(qs.get('floor') ?? '80', qs.get('scene'));
  if (!want) {
    const n = Number.parseInt(qs.get('floor'), 10);
    ui.error(`第 ${Number.isFinite(n) ? n : '?'} 層還沒接入主程式，請用原本的單層網址。`, Number.isFinite(n) && n >= 1 && n <= 100
      ? [['開原本的單層網址', () => location.assign(legacyUrlFor(n))]] : []);
    return;
  }
  if (qs.get('linkstart') !== '0') {
    ui.hideSplash();
    const r = await launchLinkStartLogin({ floorNumber: want.floor, floorTitle: FLOORS[want.floor].title.replace(/^第 \d+ 層：/, ''), allowCustomId: true, muted: false });
    session.playerId = r.playerId;
  }
  await travel(want.floor, want.scene);
}

// 讓自動測試與量測讀得到狀態（不含個資與存檔內容）
window.__shell = {
  travel,
  get current() { return current && { floor: current.floor, scene: current.scene }; },
  get owner() { return input.owner; },
  get frameSubs() { return frame.size; },
  get timings() { return log.timings.slice(); },
  get lastUnmount() { return lastUnmount; },
  debug: () => current?.instance?.debug?.() ?? null,
  openMenu, closeMenu,
};

boot();
