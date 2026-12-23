// 最小的樓層模組範例：一塊 2D 畫布，玩家用方向動作移動一個方塊。
// 只用主程式已經實作的介面，用一般的 <canvas> 和 2D 繪圖，不用 3D。

// mount(host, services, context)：主程式掛載場景時呼叫。回傳 instance。
export async function mount(host, services, context) {
  // 先取出要用的服務和上下文。被取消就直接結束，還沒建任何東西。
  const { input, frame, save, travel, ui } = services;
  const { signal, scope, floor } = context;
  signal.throwIfAborted();

  // 建畫布。tabIndex 讓它可以聚焦，主程式交回操作時才能取得焦點。
  const canvas = document.createElement('canvas');
  canvas.tabIndex = 0;
  canvas.style.cssText = 'display:block;width:100%;height:100%;outline:none';
  host.append(canvas);
  scope.defer(() => canvas.remove());   // 卸載時移除，登記在 scope 裡

  // 畫布尺寸跟著容器。視窗大小改變時重算。
  const ctx = canvas.getContext('2d');
  const fit = () => {
    canvas.width = host.clientWidth || innerWidth;
    canvas.height = host.clientHeight || innerHeight;
  };
  fit();
  scope.listen(window, 'resize', fit);  // scope.listen 會在卸載時自動移除監聽

  // 玩家狀態。方塊位置和按住的方向，由輸入動作更新。
  const pos = { x: 200, y: 200 };
  const held = { forward: false, back: false, left: false, right: false };
  const MOVES = new Map([
    ['move.forward', 'forward'],
    ['move.back', 'back'],
    ['move.left', 'left'],
    ['move.right', 'right'],
  ]);
  const DOOR = { x: 80, y: 80, floor: 80, scene: 'town' };   // 示意：換成你自己登錄過的目的地
  const near = () => Math.hypot(pos.x - DOOR.x, pos.y - DOOR.y) < 40;

  // 綁定輸入。主程式把動作送進 dispatch，回傳 accepted、rejected 或 unsupported。
  const unbind = input.bindCanvas(canvas, {
    floor,
    getInteractTarget: () => (near() ? 'door' : undefined),   // 目前可互動的目標 ID
    dispatch(e) {
      const dir = MOVES.get(e.id);
      if (dir) {
        held[dir] = e.phase === 'start';   // 按下設為 true，放開（stop）設為 false
        return 'accepted';
      }
      if (e.id === 'world.interact') {
        if (!near()) return 'rejected';
        const enter = () => travel.request(DOOR.floor, DOOR.scene);
        // save 是選用服務，沒有它時直接換層，回傳換層是否受理。
        if (!save) return enter() ? 'accepted' : 'rejected';
        // 有 save 時先寫旗標，寫入成功才換層。寫入的結果是 Promise，這次動作先回 accepted。
        save.request('flag.set', { name: 'door_used', value: true })
          .then((r) => {
            // revoked 是這個場景已經卸載了，不是寫入失敗：什麼都不做，也不換層
            if (r.status === 'revoked') return;
            if (!r.ok) { ui.toast('進度沒有寫入'); return; }
            enter();
          });
        return 'accepted';
      }
      return 'unsupported';   // 這個範例不處理的動作
    },
    reset() {
      // 焦點轉移或清空輸入時，放開所有方向，免得方塊一直走。
      for (const k in held) held[k] = false;
    },
  });
  scope.defer(unbind);

  // 每一幀更新並畫出來。主程式的 frame 服務負責呼叫，不自己開迴圈。
  const SPEED = 180;   // 像素每秒
  const step = (dt) => {
    unbind.tick();     // 按住與長按的判定靠 tick()，每一幀呼叫一次
    const dx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    const dy = (held.back ? 1 : 0) - (held.forward ? 1 : 0);
    pos.x = Math.min(canvas.width - 20, Math.max(20, pos.x + dx * SPEED * dt));
    pos.y = Math.min(canvas.height - 20, Math.max(20, pos.y + dy * SPEED * dt));

    ctx.fillStyle = '#1b2433';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#7cd4ff';        // 門
    ctx.fillRect(DOOR.x - 20, DOOR.y - 20, 40, 40);
    ctx.fillStyle = '#ffd27a';        // 玩家
    ctx.fillRect(pos.x - 15, pos.y - 15, 30, 30);
  };
  scope.defer(frame.onFrame(step));   // onFrame 回傳解除函式，交給 scope

  return {
    // 主程式把操作交回場景時呼叫
    focus: () => canvas.focus({ preventScroll: true }),

    // 換層前的收尾。主程式在卸載之前呼叫，最多等 deadlineMs 毫秒。
    // deadlineMs 是收尾的時限（毫秒）；這個範例很快就做完，不用它。
    beforeUnmount: async () => {
      for (const k in held) held[k] = false;
    },

    // 卸載：依登記的相反順序清理所有東西
    unmount: () => scope.close(),
  };
}
