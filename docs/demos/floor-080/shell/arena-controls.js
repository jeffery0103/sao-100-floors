// 戰鬥試驗場的輸入處理（純函式，不碰頁面和繪圖，可以單獨測試）。
// 收 RFC-0004 動作，記住按住的方向、衝刺和視角；攻擊、互動這些要用到場景的事交給傳進來的函式。

const LOOK_SPEED = 0.0025; // 每 CSS 像素轉幾弧度；滑鼠和觸控共用，手感才一致
const PITCH_LIMIT = 1.3;
const MOVES = ['move.forward', 'move.back', 'move.left', 'move.right'];

export function createArenaControls({
  onAttack,
  onInteract,
} = {}) {
  const held = { 'move.forward': false, 'move.back': false, 'move.left': false, 'move.right': false, 'move.sprint': false };
  let yaw = 0, pitch = 0;

  const delta = (n) => (Number.isFinite(n) ? n : 0);
  function look(dx, dy) {
    yaw -= delta(dx) * LOOK_SPEED;
    pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch - delta(dy) * LOOK_SPEED));
  }

  function dispatch(e) {
    const released = e.phase === 'stop' || e.phase === 'end';
    if (MOVES.includes(e.id)) {
      if (e.phase === 'start') held[e.id] = true;
      else if (released) held[e.id] = false;
      return 'accepted';
    }
    if (e.id === 'move.sprint') {
      // 鍵鼠和觸控送的是 tap（短按）、hold（長按成立）、stop（放開），沒有 start。
      // 短按是衝刺閃避，試驗場沒有閃避，所以不接。
      if (e.phase !== 'hold' && !released) return 'unsupported';
      held['move.sprint'] = !released;
      return 'accepted';
    }
    if (e.id === 'camera.look') {
      // 桌面的滑鼠一移動就會送這個動作，不管有沒有鎖鼠；沒鎖鼠時滑過畫面不該轉視角。
      // 主程式送來的每個動作都帶 source（'desktop' 或 'touch'）和 pointerLocked，
      // 只有觸控，或桌面滑鼠鎖在畫布上時才轉；沒有這兩個欄位的不轉。
      if (!(e.source === 'touch' || (e.source === 'desktop' && e.pointerLocked === true))) return 'rejected';
      look(e.dx, e.dy);
      return 'accepted';
    }
    if (e.id === 'combat.attack') {
      if (released) return 'accepted';
      return onAttack?.() ?? 'unsupported';
    }
    if (e.id === 'world.interact') return onInteract?.() ?? 'unsupported';
    return 'unsupported';
  }

  return {
    held,
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    look,
    dispatch,
    reset() { for (const id in held) held[id] = false; },
  };
}
