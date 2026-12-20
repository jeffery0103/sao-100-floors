// 把原本的單層頁面當成「可嵌入的舊頁」掛進主程式（RFC-0011 §3.2 第二種入口）。
// 不改那一層的任何檔案：用同源 iframe 開它原本的網址，只加它已經支援的網址參數
// （例如略過登入）。卸載就是移除 iframe，瀏覽器會整頁回收它的渲染環境、計時器與監聽。
//
// 限制（照實寫在設計文件）：同源子頁仍碰得到同源儲存，這不是安全邊界；
// 子頁自己的畫面更新迴圈和輸入處理照舊，主程式只在外層攔截系統鍵。

const READY_TIMEOUT_MS = 90_000;

// readyWhen(win)：可選，用子頁現有的畫面狀態判斷「首幀就緒」（例如它自己的載入畫面收起）。
// 沒給就以 iframe 的 load 事件為準。逾時不算失敗，只記錄後照常顯示，子頁有自己的載入畫面。
export function createLegacyFrameModule({ url, params = {}, forward = [], title = '', readyWhen = null, progress = null }) {
  return {
    kind: 'legacy-frame',
    async mount(host, services, context) {
      const { signal, scope } = context;
      signal.throwIfAborted();
      const src = new URL(url, location.href); // 呼叫端給絕對網址；相對網址以主程式頁為準
      for (const [k, v] of Object.entries(params)) src.searchParams.set(k, v);
      // 僅轉送白名單內的網址參數給子頁
      const pageParams = new URLSearchParams(location.search);
      for (const k of forward) {
        if (pageParams.has(k)) src.searchParams.set(k, pageParams.get(k));
      }

      const frame = document.createElement('iframe');
      frame.className = 'shell-frame';
      frame.title = title;
      frame.allow = 'fullscreen; autoplay; gamepad';
      frame.src = src.href;
      scope.defer(() => {
        // 先停掉子頁的聲音和鎖鼠再拆，避免移除後殘留
        try { frame.contentDocument?.exitPointerLock?.(); } catch {}
        frame.src = 'about:blank';
        frame.remove();
      });
      host.appendChild(frame);

      await new Promise((resolve, reject) => {
        const onLoad = () => resolve();
        const onAbort = () => reject(signal.reason);
        frame.addEventListener('load', onLoad, { once: true });
        signal.addEventListener('abort', onAbort, { once: true });
        scope.defer(() => { frame.removeEventListener('load', onLoad); signal.removeEventListener('abort', onAbort); });
      });
      signal.throwIfAborted();

      // 同源才接得到子頁的視窗；接不到就當成獨立頁，只提供進出框架
      let win = null;
      try { win = frame.contentWindow; void win.document; } catch { win = null; }
      if (win) scope.defer(services.input.attachDocument(win, { frame }));

      if (win && readyWhen) {
        const t0 = performance.now();
        while (!readyWhen(win)) {
          if (performance.now() - t0 > READY_TIMEOUT_MS) { context.log.warn(`[shell] ${title} 等首幀逾時，先顯示`); break; }
          const text = progress?.(win);
          if (text) services.ui.splash?.(text);
          await new Promise((r) => setTimeout(r, 150));
          signal.throwIfAborted();
        }
      }

      return {
        focus: () => frame.focus(),
        unmount: () => scope.close(),
      };
    },
  };
}
