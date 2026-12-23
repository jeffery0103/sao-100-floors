// 鍵盤與滑鼠（接入索引 S08：桌面預設鍵位）。讀 event.code，開著中文輸入法也能按。
// 只把按鍵翻成動作，交給 on 的處理函式；不讀規則內部。
const MOVE = { KeyW: 'fwd', KeyA: 'left', KeyS: 'back', KeyD: 'right' };
const GAME_KEYS = new Set(['Space', 'KeyJ', 'KeyK', 'KeyQ', 'Digit1', 'Digit2', 'Digit3', 'Digit4']);

// on: { press(key, arg), release(key), steer(dir), move(x, y), run(on), mute(), menu(), start() }
// active(): 戰鬥中才是 true；menuOpen(): 系統選單開著時停用遊戲按鍵
export function createInput({ canvas, skills, on, active, menuOpen }) {
  const held = new Map(); let order = 0;
  const dirNow = () => [...held].sort((x, y) => y[1] - x[1])[0]?.[0] || 'back';   // 同時按兩個方向時，用最後按下的那個
  const sync = () => on.move((held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), (held.has('fwd') ? 1 : 0) - (held.has('back') ? 1 : 0));
  const SKILL = Object.fromEntries(Object.entries(skills).map(([id, k]) => ['Digit' + k.key, id]));
  const act = (k, arg) => { if (active()) on.press(k, k === 'dodge' ? dirNow() : arg); };
  const typing = e => e.target.closest?.('input, select, textarea, dialog');
  const down = e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape' && !e.repeat) { if (!menuOpen()) { e.preventDefault(); on.menu(); } return; }
    if (menuOpen() || typing(e)) return;
    if (e.code === 'Enter' && !active() && !e.target.closest?.('button')) { e.preventDefault(); return on.start(); }
    if (e.code === 'KeyM' && !e.repeat) return on.mute();
    if (!active()) return;
    if (MOVE[e.code] || GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    const d = MOVE[e.code];
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') return on.run?.(true);
    if (d) { held.set(d, ++order); on.steer(d); sync(); }
    else if (e.code === 'Space') act('dodge'); else if (e.code === 'KeyJ') act('attack'); else if (e.code === 'KeyK') act('guard');
    else if (e.code === 'KeyQ') act('switch'); else if (SKILL[e.code]) act('skill', SKILL[e.code]);
  };
  const up = e => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') on.run?.(false); const d = MOVE[e.code]; if (d) { held.delete(d); sync(); } if (e.code === 'KeyK') on.release('guard'); };
  const letGo = () => { held.clear(); sync(); on.run?.(false); on.release('guard'); };
  const mdown = e => { if (!active() || menuOpen()) return; e.preventDefault(); if (e.button === 0) act('attack'); if (e.button === 2) act('guard'); };
  const mup = e => { if (e.button === 2) on.release('guard'); };
  const ctx = e => { if (!e.target.closest?.('.sheet, dialog')) e.preventDefault(); };
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', letGo); canvas.addEventListener('mousedown', mdown); addEventListener('mouseup', mup); addEventListener('contextmenu', ctx);
  return {
    reset: letGo,
    dispose() {
      removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', letGo);
      document.removeEventListener('visibilitychange', letGo); canvas.removeEventListener('mousedown', mdown); removeEventListener('mouseup', mup); removeEventListener('contextmenu', ctx);
    },
  };
}
