// 換層流程：掛載、卸載和目前場景的狀態。
// 不直接碰網頁的全域物件，需要的東西都由 deps 傳入，才能在沒有瀏覽器的環境裡測試。

import { errorText } from './services/save.js';

const BEFORE_UNMOUNT_MS = 500; // 舊場景收尾最多等這麼久
// 寫安全點超過這麼久還沒回來，就告訴玩家（不中止：寫入已經開始，不能回頭）。建立控制器時可以用 commitSlowMs 換掉
export const COMMIT_SLOW_MS = 10000;
const COMMIT_SLOW_TEXT = '進度保存得比平常久。可以再等一下，或重新載入頁面';
const LEAVING_TEXT = '正在重新載入…';
const LEAVE_FAILED_TEXT = '重新載入沒有成功，請再試一次';
const MENU_FAILED_TEXT = '選單現在開不了，請再試一次';
// 樓層回傳的物件上，選用的幾項和它們該有的型別
const OPTIONAL_MEMBERS = [['beforeUnmount', 'function'], ['focus', 'function'], ['debug', 'function'], ['kind', 'string']];

// 讀樓層給的物件上的一個屬性，只讀這一次：屬性可以是 getter，每次讀到的可以不同，讀的時候也可以丟錯
// typeof 的結果換成玩家和樓主看得懂的中文
const TYPE_NAMES = { function: '函式', number: '數字', string: '字串', boolean: '布林值', symbol: '符號', bigint: '大整數', undefined: 'undefined' };
const typeName = (value) => (value === null ? 'null' : TYPE_NAMES[typeof value] ?? typeof value);

// 把網址的樓層和場景換成目的地，其他參數和 # 後面的部分照留。
// 回傳 { href, same }：same 表示換過之後的網址和現在的完全一樣（這時直接重新整理就好）
export function destinationUrl(currentHref, floor, scene) {
  const url = new URL(currentHref);
  url.searchParams.set('floor', String(floor));
  url.searchParams.set('scene', String(scene));
  return { href: url.href, same: url.href === new URL(currentHref).href };
}

// 「重新載入」怎麼做：現在的網址已經是目的地（或沒有目的地）就直接重新整理，不然用目的地的網址取代目前這一筆
export function reloadPlan(currentHref, target) {
  if (!target) return { kind: 'reload' };
  const next = destinationUrl(currentHref, target.floor, target.scene);
  return next.same ? { kind: 'reload' } : { kind: 'replace', href: next.href };
}

function readProp(object, name) {
  try { return { value: object[name] }; } catch (error) { return { failed: true, error }; }
}

// 包成「只會真的執行一次」的函式，呼叫時 this 是樓層原本的物件；再叫幾次都回同一份結果
function callOnce(fn, self, onError) {
  let done;
  return () => (done ??= (async () => {
    try { await fn.call(self); } catch (err) { onError(err); }
  })());
}

// 接手之後樓層沒有辦法再變動主程式手上的這一份：函式照原樣轉呼叫，this 是樓層原本的物件
const bound = (fn, self) => (...args) => fn.apply(self, args);

// 把換層入口收到的參數變成能放進紀錄的短文字：轉不成字串的（沒有原型的物件、Symbol、toString 會丟錯）
// 用固定的占位文字，太長的截短
const ARG_TEXT_MAX = 40;
function argText(value) {
  try {
    const text = typeof value === 'symbol' ? value.toString() : String(value);
    return text.length > ARG_TEXT_MAX ? `${text.slice(0, ARG_TEXT_MAX)}…` : text;
  } catch {
    return '（無法顯示）';
  }
}

export function createTravelController(deps) {
  const { host, ui, input, save, frame, settings, session, log, registry, legacyUrlFor, createScope, env } = deps;
  const { checkFloorEntry, availableServices } = deps; // 沒給檢查函式就不檢查
  const commitSlowMs = deps.commitSlowMs ?? COMMIT_SLOW_MS;
  // 計時器可以換掉（測試用假的）；預設的不拖住 Node 的程序結束
  const setTimer = deps.setTimer ?? ((fn, ms) => { const id = setTimeout(fn, ms); id?.unref?.(); return id; });
  const clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id));
  const { FLOORS, resolveDestination } = registry;

  let lastUnmount = null;
  let current = null;      // { floor, scene, instance, scope, abort, saveGrant }
  let lastGood = null;     // 最後一次提交成功的目的地
  let pending = null;      // 還沒提交的場景：掛載中，或掛載好在等提交
  let cleanup = Promise.resolve(); // 進行中的拆除工作，新的請求掛載前先等它們完成
  let lastTravel = null;
  let lastTravelSeq = 0;
  let travelSeq = 0;
  // 按了「重新載入」之後：{ floor, scene }（前往的目的地）。這一頁正在離開，不會回頭：
  // 不再接受換層、排隊的請求失效、已經開始的寫入照常收尾但不交出操作權
  let reloading = null;
  // 按下的當下通知：排隊等寫入結果的請求不必等寫入回來，先到的那個就讓它以 false 結束
  let signalLeaving = () => {};
  const leavingSignal = new Promise((resolve) => { signalLeaving = resolve; });
  let runningSeq = 0;      // 還沒結束的最新一次換層，0 代表沒有
  let stopWaiting = null;  // 正在等舊場景收尾時，用來提早結束等待
  const warned = new Set(); // 記過的描述檔提醒，整個頁面同一層同一句只記一次
  const slowWatches = new Set(); // 還在等寫安全點的監看，主程式關閉時一起清掉

  // 被取代的請求可能比較新的請求晚結束，不能蓋掉較新的結果
  function record(seq, result) {
    if (reloading && result.status !== 'leaving') return; // 離開中，紀錄停在 leaving
    if (seq < lastTravelSeq) return;
    lastTravelSeq = seq;
    lastTravel = result;
  }

  // 還沒走到換層就被擋下（例如啟動時），一樣記進 lastTravel
  function noteRejected(to, status, reason) {
    record(travelSeq, reason === undefined ? { to, status } : { to, status, reason });
  }

  // 描述檔能用但有要提醒樓主的地方：不影響換層
  function warnDescriptor(floor, check) {
    const lines = [...(check.warnings ?? []), ...(check.missingOptional ?? []).map((name) => `選用服務「${name}」主程式沒有提供。`)];
    for (const text of lines) {
      const key = `${floor}:${text}`;
      if (warned.has(key)) continue;
      warned.add(key);
      log.warn(`[shell] ${floor}F 描述檔：${text}`);
    }
  }

  // 只記「做完了沒」，不留結果，舊場景的東西才回收得掉
  const track = (work) => { cleanup = Promise.all([cleanup, work]).then(() => {}); };

  async function unmountInstance(instance) {
    try { await instance?.unmount?.(); } catch (err) { log.warn('[shell] 卸載出錯', err); }
  }

  // 拆掉一個場景（目前場景，或還沒提交的場景；掛載中的還沒有 instance）
  // 自己和較新的請求都可能來拆同一個場景，只拆一次
  // 順序固定：撤存檔授權 → 送取消訊號 → 卸載 → 關 scope。取消訊號的監聽器裡再寫檔，拿到的已經是撤銷
  // abortReason 是取消訊號要帶的原因；沒給就用 reason 說明的中止
  function dismantle(target, reason, abortReason) {
    if (!target.closing) {
      target.closing = (async () => {
        target.saveGrant.revoke();
        target.abort.abort(abortReason ?? new DOMException(reason, 'AbortError'));
        await unmountInstance(target.instance);
        return target.scope.close();
      })();
      track(target.closing);
    }
    return target.closing;
  }

  async function unmountCurrent(reason) {
    if (!current) return;
    const c = current;
    current = null;
    const t0 = env.now();
    const errors = await dismantle(c, reason);
    try { lastUnmount = { from: `${c.floor}/${c.scene}`, ...(c.instance?.debug?.() ?? {}) }; } catch { lastUnmount = { from: `${c.floor}/${c.scene}` }; }
    log.info(`[shell] 已卸載 ${c.floor}F/${c.scene}（${(env.now() - t0).toFixed(0)} ms，清理錯誤 ${errors.length}）`);
  }

  // 讓舊場景在被拆掉前收尾（例如淡出聲音）。做完、逾時或有較新的請求，就往下走
  async function farewell(instance) {
    const stopped = new Promise((resolve) => { stopWaiting = resolve; });
    const work = (async () => instance.beforeUnmount({ deadlineMs: BEFORE_UNMOUNT_MS }))()
      .catch((err) => log.warn('[shell] 換層前收尾出錯', err));
    await Promise.race([work, stopped, env.sleep(BEFORE_UNMOUNT_MS)]);
    stopWaiting = null;
  }

  // 從錯誤畫面回到還在的場景
  function returnToCurrent() {
    ui.clearError();
    ui.hideSplash();
    input.setOwner('scene', 'travel-rejected');
    try { current?.instance?.focus?.(); } catch (err) { log.warn('[shell] 交出焦點出錯', err); }
  }

  // 顯示錯誤畫面。先收選單，再把操作收回來（放開滑鼠鎖定、收起觸控介面、擋住場景和嵌入舊頁的按鍵），
  // 不然錯誤畫面蓋著的時候，鍵盤和滑鼠還在操作後面的場景
  function showError(text, actions, { force = false } = {}) {
    if (reloading && !force) return; // 正在重新載入的畫面不能被別的錯誤畫面蓋掉
    ui.closeMenu?.();
    input.setOwner('travel', 'error');
    ui.error(text, actions);
  }

  // 前往重新載入的目的地。環境丟錯時畫面改成「沒有成功」，「再試一次」還在；前往發出去了但頁面一直沒換，畫面也一直在
  function goReload() {
    let text = LEAVING_TEXT;
    try { env.reload?.({ floor: reloading.floor, scene: reloading.scene }); } catch (err) {
      log.warn('[shell] 重新載入沒有成功', err);
      text = LEAVE_FAILED_TEXT;
    }
    try { showError(text, [['再試一次', goReload]], { force: true }); } catch (err) { log.warn('[shell] 顯示重新載入的畫面出錯', err); }
  }

  // 按下「重新載入」：先讓這一頁進入離開的狀態（之後不回頭），再前往。只有第一次按有用，之後靠「再試一次」
  // 前往之前先把網址換成目的地：玩家之後用瀏覽器自己的重新整理（包括先按停止再重新整理），載入的也是目的地，
  // 不會用舊場景進場、把剛存好的安全點蓋掉。網址換不成只記一筆警告，照常前往
  function startLeaving(dest) {
    if (reloading) return;
    reloading = { floor: dest.floor, scene: dest.scene };
    record(travelSeq, { to: `${dest.floor}/${dest.scene}`, status: 'leaving' });
    try { env.setUrl(dest.floor, dest.scene); } catch (err) { log.warn('[shell] 更新網址出錯', err); }
    signalLeaving();
    goReload();
  }

  // 寫安全點開始後計時：超過 commitSlowMs 還沒回來，蓋上一句話和「重新載入」的按鈕。
  // 回傳停止函式：寫入回來了（不管成功失敗）、或換層結束時呼叫，計時器清掉，出現過的那句話也收掉
  function watchSlowCommit(attempt, dest, splashText) {
    const watch = { timer: null, shown: false };
    attempt.slow = watch;
    slowWatches.add(watch);
    watch.timer = setTimer(() => {
      watch.timer = null;
      watch.shown = true;
      // 提示收掉之後（寫入回來了）舊的按鈕不能再讓這一頁離開
      const press = () => { if (watch.shown && attempt.slow === watch) startLeaving(dest); };
      try { showError(COMMIT_SLOW_TEXT, [['重新載入', press]]); } catch (err) { log.warn('[shell] 顯示寫入太久的提示出錯', err); }
    }, commitSlowMs);
    return () => {
      if (watch.timer !== null) { clearTimer(watch.timer); watch.timer = null; }
      slowWatches.delete(watch);
      if (!watch.shown) return;
      watch.shown = false;
      attempt.slow = null;
      if (reloading) return; // 正在重新載入：畫面留著
      try { ui.clearError(); ui.splash(splashText); } catch (err) { log.warn('[shell] 收掉寫入太久的提示出錯', err); }
    };
  }

  // 描述檔檢查沒過：場景和網址都不動，只蓋上錯誤畫面
  function showRejected(floor, message) {
    const actions = [['開原本的單層網址', () => env.openUrl(legacyUrlFor(floor))]];
    // 錯誤畫面蓋住整個頁面，場景還在的話要能收掉它
    // 換層進行中的舊場景正要被拆掉，不能把操作交回去
    if (current && !runningSeq) actions.unshift(['返回目前場景', returnToCurrent, { back: true }]);
    showError(message, actions);
  }

  // 失敗收尾：拆掉這次的半成品，能回退就回退，不能就顯示有按鈕的錯誤畫面。
  // 永遠回 false，不丟錯；收尾本身出錯時至少把序號和紀錄收乾淨
  async function failTravel({ dest, to, seq, attempt, failure, error, done, fallback, origin }) {
    try {
      if (attempt) {
        // 已經正式進場（current 指著它）之後才出錯：拆掉的就是目前場景，current 不能還指著它
        if (current === attempt) current = null;
        // 掛載失敗時取消訊號帶原本的錯誤；撤權、送訊號、卸載的順序都在 dismantle 裡
        const original = attempt.instance === undefined || attempt.invalid;
        await dismantle(attempt, seq === travelSeq ? failure : 'superseded', original ? error : undefined);
        if (pending === attempt) pending = null;
        attempt.settle?.(); // 在等這次結果的請求可以往下走了
      }
      if (seq !== travelSeq) { done('superseded'); return false; } // 被更新的請求取代，不顯示錯誤
      if (reloading) {
        // 正在重新載入：清理照做（上面已經做了），但不回退、不交出操作權、不換掉畫面
        try { log.error(`[shell] ${failure === 'commit-failed' ? '提交' : '掛載'} ${dest.floor}F/${dest.scene} 失敗（這一頁正在重新載入）`, error); } catch { /* 記錄壞了也不能卡住 */ }
        done(failure, { reason: errorText(error) });
        return false;
      }
      // 記錄函式自己出錯（例如把轉不成字串的錯誤接成文字）不能擋住後面的回退和錯誤畫面
      try { log.error(`[shell] ${failure === 'commit-failed' ? '提交' : '掛載'} ${dest.floor}F/${dest.scene} 失敗`, error); } catch { /* 記錄壞了也不能卡住 */ }
      const reason = errorText(error);
      done(failure, { reason });
      if (fallback && lastGood && (lastGood.floor !== dest.floor || lastGood.scene !== dest.scene)) {
        ui.toast('載入失敗，回到上一個安全點');
        await travel(lastGood.floor, lastGood.scene, { fallback: false, report: false, origin: { floor: dest.floor, scene: dest.scene, reason } });
        return false;
      }
      // 連回退也失敗：說明兩件事都失敗，按鈕指向玩家原本要去的地方
      if (origin) {
        const what = failure === 'commit-failed' ? '提交' : '掛載';
        const actions = [
          ['重試', () => travel(origin.floor, origin.scene)],
          ['開原本的單層網址', () => env.openUrl(legacyUrlFor(origin.floor))],
        ];
        if (origin.floor !== dest.floor || origin.scene !== dest.scene) actions.push(['回到上一個場景', () => travel(dest.floor, dest.scene)]);
        showError(`載入失敗（${origin.floor}F/${origin.scene}）：${origin.reason}。回到上一個場景（${dest.floor}F/${dest.scene}）的${what}也失敗：${reason}`, actions);
        return false;
      }
      // 有些訊息自己就以「載入失敗」開頭，不再重複加
      showError(/^(子頁)?載入失敗/.test(reason) ? reason : `載入失敗：${reason}`, [
        ['重試', () => travel(dest.floor, dest.scene)],
        ['開原本的單層網址', () => env.openUrl(legacyUrlFor(dest.floor))],
      ]);
      return false;
    } catch (unexpected) {
      try { log.error(`[shell] 換層 ${to} 的失敗收尾也出錯`, unexpected); } catch { /* 記錄壞了也不能卡住 */ }
      attempt?.settle?.();
      if (runningSeq === seq) runningSeq = 0;
      try { done(failure, { reason: errorText(error) }); } catch { /* 同上 */ }
      return false;
    }
  }

  // 換層順序（RFC-0011 §2.4）：核對 → 停輸入 → 舊場景收尾（beforeUnmount）→ 卸載並等清理 → 掛載（準備中）
  // → 提交安全點 → 成功才改網址並顯示。舊頁回報 view-only 時不提交，照常進場
  // 寫安全點是不能回頭的點：場景一開始寫，就一定要正式進場；這時來了新請求，新請求等它的結果，不拆它
  // 回傳值只代表這次要求的目的地有沒有進得去；回到上一個場景不算成功
  async function travel(floorN, sceneId, { fallback = true, report = true, origin = null } = {}) {
    // 這一頁正在離開：不排隊、不掛載、不寫入
    if (reloading) {
      if (report) record(travelSeq, { to: `${argText(floorN)}/${sceneId == null ? '' : argText(sceneId)}`, status: 'leaving' });
      return false;
    }
    const dest = resolveDestination(floorN, sceneId);
    if (!dest) {
      // 沒登錄只提示：不佔序號，進行中的換層照常完成
      ui.toast('這個目的地還沒登錄');
      if (report) record(travelSeq, { to: `${argText(floorN)}/${sceneId == null ? '' : argText(sceneId)}`, status: 'unknown-destination' });
      return false;
    }
    const to = `${dest.floor}/${dest.scene}`;
    const def = FLOORS[dest.floor];
    let shared;
    if (checkFloorEntry) {
      const check = checkFloorEntry(def, { available: availableServices });
      if (!check.ok) {
        // 和沒登錄一樣不佔序號
        log.error(`[shell] ${to} 描述檔檢查沒過：${check.detail}`);
        if (report) record(travelSeq, { to, status: check.code, reason: check.detail });
        showRejected(dest.floor, check.message);
        return false;
      }
      shared = check.shared;
      warnDescriptor(dest.floor, check);
    }
    const seq = ++travelSeq;
    stopWaiting?.(); // 前一個請求如果還在等舊場景收尾，不用等了
    const overlapping = runningSeq !== 0;
    runningSeq = seq;
    const done = (status, extra) => {
      if (runningSeq === seq) runningSeq = 0;
      if (report) record(seq, { to, status, ...extra });
      return status === 'ok';
    };
    const sceneDef = def.scenes[dest.scene];
    const t0 = env.now();
    const ctx = { attempt: null };

    // 佔了序號之後，不管中間哪裡丟出預期外的錯誤，都走失敗收尾：有紀錄、序號歸零、能回退就回退
    try {
      return await enter();
    } catch (unexpected) {
      return await failTravel({ dest, to, seq, attempt: ctx.attempt, failure: 'mount-failed', error: unexpected, done, fallback, origin });
    } finally {
      ctx.attempt?.settle?.();
    }

    async function enter() {
      input.setOwner('travel');
      ui.closeMenu?.(); // 選單開著時換層，不能蓋在新場景上
      // 前一個請求正在寫安全點、而且「寫太久」的提示在畫面上：留著它，等那邊寫完自己收
      if (!(pending?.committing && pending.slow?.shown)) ui.clearError();
      if (pending) {
        const target = pending;
        if (target.committing) {
          // 它已經開始寫安全點：一定要讓它正式進場，這裡等它的結果，不拆它
          await Promise.race([target.settled, leavingSignal]);
          if (seq !== travelSeq) return done('superseded');
          if (reloading) return done('leaving'); // 等的時候按了「重新載入」：排隊的請求失效
        } else {
          // 還沒提交的請求：馬上中止並拆掉。不等它的掛載回傳，模組不理 signal 也不會卡住這裡
          dismantle(target, 'superseded');
          pending = null;
        }
      }
      // 連按時不讓舊場景收尾，直接拆
      const leaving = !overlapping && typeof current?.instance?.beforeUnmount === 'function' ? current.instance : null;
      if (leaving) {
        ui.hideSplash(); // 啟動畫面不透明，等收尾完再蓋，場景的淡出才看得到
        await farewell(leaving);
        if (seq !== travelSeq) return done('superseded');
      }
      ui.splash(`前往 ${dest.floor}F ${sceneDef.title}…`);
      await unmountCurrent('travel');
      await cleanup;
      if (seq !== travelSeq) return done('superseded'); // 已經有更新的請求

      const abort = new AbortController();
      const scope = createScope(`${dest.floor}F/${dest.scene}`, log);
      const saveGrant = save.forMount(dest);
      scope.defer(() => saveGrant.revoke());
      // 一建好就登記：後面任何一步出錯，失敗收尾都找得到它、收得乾淨
      const attempt = { ...dest, instance: undefined, scope, abort, saveGrant, committing: false };
      attempt.settled = new Promise((resolve) => { attempt.settle = resolve; });
      ctx.attempt = attempt;
      const slot = env.createSlot();
      host.append(slot);
      scope.defer(() => slot.remove());

      // 交給樓層的服務都綁在這一次掛載上：被取代、卸載或掛載失敗（signal 中止或 scope 關閉）之後就失效
      const live = () => !abort.signal.aborted && !scope.closed;
      const stale = new Set();
      const warnOnce = (key, text) => {
        if (stale.has(key)) return;
        stale.add(key);
        log.warn(`[shell] ${to} ${text}`);
      };
      // 解除函式交給這一次的 scope，樓層自己再呼叫也只會解除一次
      const own = (off) => {
        let done = false;
        const once = () => { if (done) return; done = true; off(); };
        scope.defer(once);
        return once;
      };
      const idle = () => {};
      // 轉移只接受已登錄的目的地；離場後這份介面失效。受理之後晚一點才真的換層，
      // 到的時候這一次掛載已經失效（掛載失敗、被取代、已卸載）就不換，免得把回到上一個場景的玩家又送走
      const travelApi = {
        request: (f, s) => {
          if (!live() || reloading || !resolveDestination(f, s)) return false; // 離開期間不受理，也不排計時器
          setTimeout(() => {
            if (!live()) { warnOnce('travel.request', 'travel.request 排好的換層到的時候這一次掛載已經失效，已忽略'); return; }
            if (reloading) return; // 按下「重新載入」之後才到的舊排程：不碰 lastTravel，也不前往別處
            travel(f, s);
          });
          return true;
        },
      };
      // 觸控介面有沒有建好（它要先下載共用模組，所以晚一步才有）：樓層用它決定版面，不要自己去查畫面上的元素。
      // 失效之後一律是 false、訂閱不做事；輸入服務沒有這一項（舊的或測試用的）也當成沒有
      const sceneTouchHud = {
        get present() { return live() && input.touchHud?.present === true; },
        onChange(fn) {
          if (!live() || typeof fn !== 'function' || typeof input.touchHud?.onChange !== 'function') return idle;
          const off = input.touchHud.onChange(fn);
          return typeof off === 'function' ? own(off) : idle;
        },
      };
      // 輸入只交出兩個綁定函式、唯讀的 owner 和觸控介面狀態；主程式自己用的（setOwner、escLog 等）不交出去
      const sceneInput = {
        bindCanvas(...args) {
          if (!live()) {
            warnOnce('bindCanvas', '離場之後才呼叫輸入服務的 bindCanvas，已忽略');
            return Object.assign(idle, { tick: idle });
          }
          const release = input.bindCanvas(...args);
          return Object.assign(own(release), { tick: (...a) => release.tick?.(...a) });
        },
        attachDocument(...args) {
          if (!live()) {
            warnOnce('attachDocument', '離場之後才呼叫輸入服務的 attachDocument，已忽略');
            return idle;
          }
          return own(input.attachDocument(...args));
        },
        get owner() { return input.owner; },
        touchHud: sceneTouchHud,
      };
      const sceneFrame = { onFrame: (fn) => (live() ? own(frame.onFrame(fn)) : idle) };
      // 設定只能讀和訂閱，不能改
      const sceneSettings = {
        get: (key) => settings.get(key),
        onChange: (fn) => (live() ? own(settings.onChange(fn)) : idle),
      };
      // 選單開關的通知：和 frame.onFrame、settings.onChange 一樣綁在這一次掛載上。
      // 失效之後（取消訊號已發出或已卸載）不訂閱；解除函式用 own() 包成只生效一次、並交給 scope，
      // 樓層忘了解除也會在卸載時清掉；訂閱者出錯只記警告
      const onMenuChange = (fn) => {
        if (!live() || typeof fn !== 'function' || typeof ui.onMenuChange !== 'function') return idle;
        return own(ui.onMenuChange((e) => {
          try { fn(e); } catch (err) { log.warn('[shell] 選單開關的訂閱者出錯', err); }
        }));
      };
      let mounting = true; // mount() 還沒完成
      const sceneUi = {
        toast: (text) => { if (live()) ui.toast(text); },
        // 過場畫面只在掛載期間可以蓋：進場之後樓層沒有辦法把它收掉
        splash: (t) => {
          if (seq !== travelSeq || !live()) return;
          if (!mounting) { warnOnce('splash', '掛載完成之後才呼叫 ui.splash，已忽略'); return; }
          ui.splash(t);
        },
        get menuOpen() { return !!ui.menuOpen; },
        onMenuChange,
      };
      // 玩家名稱只讀：樓層讀得到最新的，寫了沒有作用（嚴格模式下會丟錯），不能影響下一個場景
      const sceneSession = Object.freeze(Object.defineProperties({}, Object.fromEntries(
        Object.keys(session ?? {}).map((key) => [key, { get: () => session[key], enumerable: true }]),
      )));
      const services = { input: sceneInput, frame: sceneFrame, ui: sceneUi, save: saveGrant.api, settings: sceneSettings, session: sceneSession, travel: travelApi };
      const context = { signal: abort.signal, scope, floor: dest.floor, scene: dest.scene, safePoint: sceneDef.safe_point, log, shared };
      pending = attempt;
      let failure = 'mount-failed';
      let error;
      try {
        const mod = await sceneDef.load();
        abort.signal.throwIfAborted();
        if (typeof mod?.mount !== 'function') throw new Error('這個場景的模組沒有 mount 函式');
        let instance;
        try { instance = await mod.mount(slot, services, context); } finally { mounting = false; }
        // 接手：只在這一刻讀樓層回傳的物件，每個屬性只讀一次，讀成主程式自己的一份普通物件。
        // 往後主程式只用這一份，不再碰樓層手上的原物件（它的屬性可以是 getter，每次讀到的可以不同或丟錯）
        const mine = {};
        let problem = null;
        if (typeof instance === 'function') {
          // 回傳函式仍然算掛載失敗；但它身上可能有 unmount，場景掛的東西要拿得掉：讀一次，讀到函式就記下來
          problem = `mount 要回傳有 unmount() 的物件，但這次回傳的是${typeName(instance)}`;
          const got = readProp(instance, 'unmount');
          if (!got.failed && typeof got.value === 'function') {
            mine.unmount = callOnce(got.value, instance, (err) => log.warn('[shell] 卸載出錯', err));
            attempt.instance = mine;
          }
        } else if (typeof instance !== 'object' || instance === null) {
          problem = `mount 要回傳有 unmount() 的物件，但這次回傳的是${typeName(instance)}`;
        } else {
          // 先讀 unmount，讀到就馬上記下來：之後不管哪一步失敗，都卸載得到它
          const got = readProp(instance, 'unmount');
          if (got.failed) problem = `mount 回傳的物件讀 unmount 時出錯：${errorText(got.error)}`;
          else if (typeof got.value !== 'function') problem = 'mount 回傳的物件少了 unmount 函式';
          else {
            mine.unmount = callOnce(got.value, instance, (err) => log.warn('[shell] 卸載出錯', err));
            attempt.instance = mine;
          }
        }
        if (attempt.closing) {
          // 掛載途中已經被拆掉：晚回傳的場景仍要卸載，而且不能提交
          if (mine.unmount) {
            const late = unmountInstance(mine);
            track(late);
            await late;
          }
          throw new DOMException('superseded', 'AbortError');
        }
        if (problem) {
          // 不合格的回傳值當成掛載失敗：不提交、不進場。有 unmount 的交給失敗收尾，
          // 和其他失敗路徑一樣先撤權、送出取消訊號，再卸載一次
          attempt.invalid = true;
          throw new Error(problem);
        }
        const state = readProp(instance, 'status');
        if (state.failed) {
          attempt.invalid = true;
          throw new Error(`mount 回傳的物件讀 status 時出錯：${errorText(state.error)}`);
        }
        if (state.value !== undefined && state.value !== 'ready' && state.value !== 'view-only') {
          attempt.invalid = true;
          throw new Error(`mount 回傳的 status 只能是 ready、view-only 或不寫，這次是 ${errorText(state.value)}`);
        }
        // 選用的四項：讀不到就當成沒有提供，照常進場
        for (const [name, kind] of OPTIONAL_MEMBERS) {
          const read = readProp(instance, name);
          if (read.failed) {
            try { log.warn(`[shell] ${to} 場景回傳的 ${name} 讀取出錯，當成沒有提供：${errorText(read.error)}`); } catch { /* 記錄壞了也不能卡住 */ }
          } else if (kind === 'function' && typeof read.value === 'function') mine[name] = bound(read.value, instance);
          else if (kind === 'string' && typeof read.value === 'string') mine[name] = read.value;
        }
        // 讀屬性的時候樓層可以做任何事，包括叫下一趟換層：已經被拆掉的不能提交（卸載在拆它的人手上，只會做一次）
        if (attempt.closing || seq !== travelSeq) throw new DOMException('superseded', 'AbortError');

        // 嵌入的舊頁還沒確認載入完成：照常進場，但安全點不前進
        const viewOnly = state.value === 'view-only';
        if (!viewOnly) {
          attempt.committing = true; // 從這裡開始不能回頭：新的請求等這次的結果，不拆它
          const stopWatching = watchSlowCommit(attempt, dest, `前往 ${dest.floor}F ${sceneDef.title}…`);
          let committed;
          try { committed = await save.commitTravel(dest.floor, dest.scene, sceneDef.safe_point); } finally { stopWatching(); }
          if (!committed.ok) {
            if (seq !== travelSeq) throw new DOMException('superseded', 'AbortError'); // 沒寫進去，不算進過場
            failure = 'commit-failed';
            throw new Error(committed.reason);
          }
        }
        // 寫成功之後新的請求正在等：這個場景正式成為目前場景，但操作、焦點和過場畫面留給接手的那個
        const handOver = seq !== travelSeq;

        pending = null;
        current = attempt;
        if (!viewOnly) lastGood = dest;
        // 場景已經是目前場景；網址或標題改不了只記下來，不拆場景
        try { env.setUrl(dest.floor, dest.scene); } catch (err) { log.warn('[shell] 更新網址出錯', err); }
        try { env.setTitle(`${def.title}｜${sceneDef.title}（主程式雛形）`); } catch (err) { log.warn('[shell] 更新標題出錯', err); }
        const ms = env.now() - t0;
        log.timings.push({ to, ms: Math.round(ms) });
        log.info(`[shell] 進入 ${dest.floor}F/${dest.scene}（${ms.toFixed(0)} ms）`);
        // 正在重新載入：場景照常記成目前場景，但操作權、焦點和畫面都不動
        if (!handOver && !reloading) {
          try { ui.hideSplash(); } catch (err) { log.warn('[shell] 收起過場畫面出錯', err); }
          try { input.setOwner('scene', 'enter'); } catch (err) { log.warn('[shell] 交出操作出錯', err); }
          // 到這裡已經進場；交出焦點出錯只記下來，不拆場景
          try { mine.focus?.(); } catch (err) { log.warn('[shell] 交出焦點出錯', err); }
          if (viewOnly) ui.toast('這一頁還沒確認載入完成，進度先不記錄');
        }
        const result = done('ok', viewOnly ? { viewOnly: true } : undefined);
        attempt.settle(); // 在等這次結果的請求可以接手了
        return result;
      } catch (err) {
        error = err;
      }
      return failTravel({ dest, to, seq, attempt, failure, error, done, fallback, origin });
    }
  }

  return {
    travel,
    noteRejected,
    unmountCurrent,
    get current() { return current; },
    get lastGood() { return lastGood; },
    get lastTravel() { return lastTravel; },
    get lastUnmount() { return lastUnmount; },
    // 主程式關閉時呼叫：還沒觸發的計時器清掉
    dispose() {
      for (const watch of slowWatches) { if (watch.timer !== null) { clearTimer(watch.timer); watch.timer = null; } }
      slowWatches.clear();
    },
  };
}

// 主程式對外的幾個入口：開選單、除錯用的換層和讀狀態。
// 不碰網頁的全域物件，需要的東西由參數傳入，才測得到。
// buildMenuState 組出選單要的內容；log 要有 error 和 warn
export function createShellEntries({ controller, input, ui, buildMenuState, log }) {
  // 把焦點交給目前的場景；場景的 focus() 丟錯時由呼叫的人接住
  const focusScene = () => controller.current?.instance?.focus?.();

  // 先組好選單要的內容，再把操作權交給選單，最後才開。
  // 任何一步丟錯：記錯誤，操作權和焦點還給場景，玩家可以再按一次，不會卡在選單的操作權上
  function openMenu() {
    if (input.owner !== 'scene') return;
    let state;
    // 用滑鼠點選單鈕時，焦點已經移到按鈕上：任何一步失敗，焦點都要還給場景，不然之後的按鍵場景收不到
    const giveFocusBack = () => {
      try { focusScene(); } catch (inner) { log.warn('[shell] 交出焦點出錯', inner); }
    };
    // 玩家按了選單卻什麼都沒發生，要讓他知道可以再試；提示自己出錯也不能讓 openMenu 丟錯
    const tell = () => {
      try { ui.toast(MENU_FAILED_TEXT); } catch (inner) { log.warn('[shell] 顯示選單開不了的提示出錯', inner); }
    };
    try {
      state = buildMenuState();
    } catch (err) {
      log.error('[shell] 組選單的內容出錯，選單沒有開', err);
      giveFocusBack(); // 操作權還沒交出去，不用動
      tell();
      return;
    }
    try {
      input.setOwner('menu');
      ui.openMenu(state);
    } catch (err) {
      log.error('[shell] 開選單出錯，操作權還給場景', err);
      try { ui.closeMenu?.(); } catch { /* 選單沒開成，關不掉也不影響交還 */ }
      try { input.setOwner('scene', 'menu-failed'); } catch (inner) { log.error('[shell] 交還操作權出錯', inner); }
      giveFocusBack();
      tell();
    }
  }

  return {
    openMenu,
    focusScene,
    // 除錯入口只轉交樓層和場景兩個參數，多傳的忽略（換層的選項不開放給外面）
    travel: (floor, scene) => controller.travel(floor, scene),
    debug() {
      try { return controller.current?.instance?.debug?.() ?? null; } catch (err) { log.warn('[shell] 讀場景的除錯資料出錯', err); return null; }
    },
  };
}
