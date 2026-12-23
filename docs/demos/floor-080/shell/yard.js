// 第 80 層 測試小院（測試場景，不是樓層內容）。
// 照樓層模組介面寫：mount(host, services, context) → { focus, beforeUnmount, unmount, debug }。
// 用途是讓主程式有一個很輕、用 Canvas 2D 繪圖的場景，驗證連續換層和不同的繪圖方式。
// - 畫面更新：只用主程式的 frame 服務
// - 輸入：主程式派送動作識別碼，本場景只處理移動和互動
// - 清理：全部登記在 context.scope
// - 換層前收尾：停止接收移動，畫面淡成暗色

import { watchDevicePixelRatio } from './arena-quality.js';

const HALF = 5;                 // 院子是邊長 10 的正方形，原點在中央，y 向南
const RADIUS = 0.3;             // 玩家圓點半徑
const LIMIT = HALF - RADIUS;    // 圓心最遠到這裡，圓點才不會超出邊界
const SPEED = 4;                // 每秒移動距離
const ENTRANCE = { x: 0, y: 3.5 }; // 南側入口，玩家進場時站的位置
const EXIT = { x: 0, y: -4.2 };
const EXIT_RANGE = 1.5;
const FADE_MS = 300;            // 換層前淡出的長度上限

export async function mount(host, services, context) {
  const { signal, scope } = context;
  signal.throwIfAborted();
  try {
    const doc = host.ownerDocument;
    const win = doc.defaultView;

    const canvas = doc.createElement('canvas');
    canvas.tabIndex = 0; // 共用桌面輸入要畫布取得焦點才收鍵盤
    canvas.style.cssText = 'display:block;width:100%;height:100%;outline:none';
    scope.defer(() => canvas.remove());
    host.append(canvas);
    const g = canvas.getContext('2d');
    if (!g) throw new Error('這個瀏覽器無法使用 Canvas 2D');

    const pos = { ...ENTRANCE };
    const held = { 'move.forward': false, 'move.back': false, 'move.left': false, 'move.right': false };
    let width = 0, height = 0;
    let leaving = false;          // 主程式要換層了
    let shade = 0;                // 淡出用暗色的不透明度，0 到 1
    let fade = null;              // 進行中的淡出：{ elapsed, duration, resolve }
    const finishFade = () => { fade?.resolve(); fade = null; };
    scope.defer(finishFade);      // 淡到一半就被拆掉，收尾也要結束

    const draw = () => {
      const size = Math.min(width, height) * 0.8;
      const unit = size / (HALF * 2);
      const sx = (x) => width / 2 + x * unit;
      const sy = (y) => height / 2 + y * unit;

      g.fillStyle = '#1b2433';
      g.fillRect(0, 0, width, height);
      g.fillStyle = '#5d6b52';
      g.fillRect(sx(-HALF), sy(-HALF), size, size);
      g.strokeStyle = '#c9a86a';
      g.lineWidth = 3;
      g.strokeRect(sx(-HALF), sy(-HALF), size, size);

      // 出口標記
      g.fillStyle = '#7cd4ff';
      g.fillRect(sx(EXIT.x - 0.7), sy(EXIT.y - 0.25), 1.4 * unit, 0.5 * unit);

      // 玩家
      g.fillStyle = '#ffd27a';
      g.beginPath();
      g.arc(sx(pos.x), sy(pos.y), RADIUS * unit, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = '#e8eef5';
      g.font = '16px "Microsoft JhengHei",sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'bottom';
      g.fillText('測試小院（測試場景）', width / 2, sy(-HALF) - 8);

      if (shade > 0) {
        g.fillStyle = `rgba(10, 14, 22, ${shade})`;
        g.fillRect(0, 0, width, height);
      }
    };

    const resize = () => {
      width = host.clientWidth || win.innerWidth;
      height = host.clientHeight || win.innerHeight;
      const ratio = Math.min(win.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      g.setTransform(ratio, 0, 0, ratio, 0, 0); // 改畫布尺寸會重設變換，每次都要重套
      draw();
    };
    win.addEventListener('resize', resize);
    scope.defer(() => win.removeEventListener('resize', resize));
    // 裝置像素比自己變了（視窗大小沒變，例如拖到另一個螢幕）也要照新的倍率重畫
    scope.defer(watchDevicePixelRatio(win, () => win.devicePixelRatio, resize));
    resize();

    const nearExit = () => Math.hypot(pos.x - EXIT.x, pos.y - EXIT.y) <= EXIT_RANGE;

    // 放開或焦點轉移時一律清空，避免圓點自己一直走
    const unbindInput = services.input.bindCanvas(canvas, {
      floor: context.floor,
      getInteractTarget: () => (nearExit() ? 'exit' : undefined),
      dispatch(e) {
        if (e.id in held) {
          if (leaving) return 'rejected';
          if (e.phase === 'start') held[e.id] = true;
          else if (e.phase === 'stop' || e.phase === 'end') held[e.id] = false;
          return 'accepted';
        }
        if (e.id === 'world.interact') {
          if (!nearExit()) return 'rejected';
          return services.travel.request(80, 'arena') ? 'accepted' : 'rejected';
        }
        return 'unsupported';
      },
      reset() { for (const k in held) held[k] = false; },
    });
    scope.defer(unbindInput);

    scope.defer(services.frame.onFrame((dt) => {
      unbindInput.tick?.();
      if (fade) {
        fade.elapsed += dt;
        shade = Math.min(1, fade.elapsed / fade.duration);
      }
      const dx = (held['move.right'] ? 1 : 0) - (held['move.left'] ? 1 : 0);
      const dy = (held['move.back'] ? 1 : 0) - (held['move.forward'] ? 1 : 0);
      const length = Math.hypot(dx, dy);
      if (length) {
        const move = (SPEED * dt) / length; // 斜向不能比直走快
        pos.x = Math.max(-LIMIT, Math.min(LIMIT, pos.x + dx * move));
        pos.y = Math.max(-LIMIT, Math.min(LIMIT, pos.y + dy * move));
      }
      draw();
      if (shade >= 1) finishFade();
    }));

    signal.throwIfAborted();

    return {
      focus: () => canvas.focus({ preventScroll: true }),
      beforeUnmount({ deadlineMs } = {}) {
        leaving = true;
        for (const k in held) held[k] = false;
        const duration = Math.max(1, Math.min(deadlineMs ?? FADE_MS, FADE_MS)) / 1000;
        return new Promise((resolve) => { fade = { elapsed: 0, duration, resolve }; });
      },
      debug: () => ({ canvases: host.querySelectorAll('canvas').length, x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), leaving }),
      unmount: () => scope.close(),
    };
  } catch (err) {
    await scope.close(); // 建到一半失敗或被取消，自己收乾淨
    throw err;
  }
}
