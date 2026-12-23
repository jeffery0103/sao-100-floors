// 鍵盤、滑鼠（指標鎖定，失敗時改拖曳）、觸控搖桿與手把。
// 登入畫面、對話框、輸入法與輸入欄期間不接收移動鍵；失焦或開選單時清空按住的鍵。
// MIT. ai_assisted: true, human_reviewed: false
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const typing = (el) => el instanceof Element && !!el.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"]');

export function createInput({ canvas, touch, enabled, signal, onLook, onAction, onLockChange }) {
  const held = new Set(), out = { x: 0, y: 0, mode: 'run' };
  const on = (t, e, f, o = {}) => t.addEventListener(e, f, { signal, ...o });
  let sprintTap = false, locked = false, drag = null, stick = null, look = null, padJump = false, padUse = false;
  const home = () => { if (touch) { touch.nub.style.transform = touch.base.style.left = touch.base.style.top = ''; touch.base.classList.remove('on'); } };   // 放開後回到預設位置，轉向時不會留在畫面外
  const clear = () => { held.clear(); stick = look = drag = null; home(); };
  const ok = (e) => enabled() && !e.isComposing && !typing(document.activeElement) && !e.composedPath().some(typing) && !document.querySelector('.sao-ls-overlay');

  on(window, 'keydown', (e) => {
    if (!ok(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const button = document.activeElement?.closest?.('button,a');
    if (button && (e.code === 'Space' || e.code === 'Enter')) return;
    if (e.code in MOVE || e.code === 'Space') e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'Space') onAction('jump');
      if (e.code === 'KeyE' || e.code === 'KeyF') onAction('interact');
      if (e.code === 'KeyM') onAction('places');
      if (e.code === 'KeyV') onAction('view');
      if (e.code === 'KeyR') onAction('respawn');
      if (e.code === 'KeyP') onAction('settings');
      if (e.code === 'Escape' && !locked) { e.preventDefault(); onAction('settings'); }      // 否則同一下 Esc 會把剛開的對話框關掉
    }
    held.add(e.code);
  });
  on(window, 'keyup', (e) => held.delete(e.code));
  on(window, 'blur', clear);
  on(document, 'visibilitychange', () => { if (document.hidden) clear(); });

  // ---- 滑鼠
  on(document, 'pointerlockchange', () => { locked = document.pointerLockElement === canvas; if (!locked) clear(); onLockChange(locked); });
  on(document, 'mousemove', (e) => {
    if (!locked || !enabled()) return;
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;             // 部分瀏覽器在鎖定瞬間會送出巨大位移
    onLook(e.movementX, e.movementY, 'mouse');
  });
  on(canvas, 'pointerdown', (e) => {
    if (!enabled()) return;
    canvas.focus({ preventScroll: true });
    if (e.pointerType === 'mouse') {
      if (!locked) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); if (e.button === 0) lock(); }
      return;
    }
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    if (e.clientX < innerWidth * .45 && !stick) {
      stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      if (touch) { touch.base.style.left = `${e.clientX}px`; touch.base.style.top = `${e.clientY}px`; touch.base.classList.add('on'); }
    } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  on(canvas, 'pointermove', (e) => {
    if (drag?.id === e.pointerId && !locked) { onLook(e.clientX - drag.x, e.clientY - drag.y, 'mouse'); drag.x = e.clientX; drag.y = e.clientY; }
    if (look?.id === e.pointerId) { onLook(e.clientX - look.x, e.clientY - look.y, 'touch'); look.x = e.clientX; look.y = e.clientY; }
    if (stick?.id === e.pointerId) {
      const dx = e.clientX - stick.x, dy = e.clientY - stick.y, l = Math.hypot(dx, dy), k = Math.min(1, 56 / Math.max(l, 1e-3));
      stick.dx = dx * k / 56; stick.dy = dy * k / 56;
      if (touch) touch.nub.style.transform = `translate(${dx * k}px,${dy * k}px)`;
    }
  });
  const end = (e) => {
    if (drag?.id === e.pointerId) drag = null;
    if (look?.id === e.pointerId) look = null;
    if (stick?.id === e.pointerId) { stick = null; home(); }
  };
  on(canvas, 'pointerup', end);
  on(canvas, 'pointercancel', end);
  on(canvas, 'contextmenu', (e) => e.preventDefault());

  function lock() {
    if (matchMedia('(pointer: coarse)').matches || !canvas.requestPointerLock) return;
    try { const p = canvas.requestPointerLock(); p?.catch?.(() => {}); } catch { /* 嵌入頁可能禁止鎖定，拖曳仍可轉動視角 */ }
  }

  function pad(dt) {
    const g = navigator.getGamepads?.().find?.((x) => x?.connected && x.mapping === 'standard');      // 非標準裝置的軸位置不明，可能一直偏到底
    if (!g || !enabled()) return null;
    const dz = (x) => Math.abs(x) < .16 ? 0 : (x - Math.sign(x) * .16) / .84;
    const rx = dz(g.axes[2] ?? 0), ry = dz(g.axes[3] ?? 0);
    if (rx || ry) onLook(rx * dt * 900, ry * dt * 700, 'pad');
    const j = !!g.buttons[0]?.pressed, u = !!g.buttons[2]?.pressed;
    if (j && !padJump) onAction('jump');
    if (u && !padUse) onAction('interact');
    padJump = j; padUse = u;
    return { x: dz(g.axes[0] ?? 0), y: -dz(g.axes[1] ?? 0), sprint: !!(g.buttons[10]?.pressed || g.buttons[6]?.pressed) };
  }

  return {
    lock, clear,
    get locked() { return locked; },
    get sprintToggle() { return sprintTap; },
    toggleSprint() { sprintTap = !sprintTap; return sprintTap; },
    /** 回傳 x（右）、y（前）與速度模式 */
    read(dt) {
      out.x = out.y = 0;
      out.mode = 'run';
      if (!enabled()) return out;
      for (const k of held) if (MOVE[k]) { out.x += MOVE[k][0]; out.y += MOVE[k][1]; }
      let sprint = held.has('ShiftLeft') || held.has('ShiftRight');
      if (stick) { out.x += stick.dx; out.y -= stick.dy; }
      const g = pad(dt);
      if (g) { out.x += g.x; out.y += g.y; sprint ||= g.sprint; }
      const l = Math.hypot(out.x, out.y);
      if (l > 1) { out.x /= l; out.y /= l; }
      if (l < .05) { out.x = out.y = 0; }
      if (stick && l >= .05 && l < .5) { out.mode = 'walk'; out.x *= Math.min(1, l * 2) / l; out.y *= Math.min(1, l * 2) / l; }      // 輕推搖桿＝慢走
      if (held.has('KeyQ') || held.has('KeyC')) out.mode = 'walk';
      else if ((sprint || (sprintTap && stick)) && l > .5) out.mode = 'sprint';
      return out;
    }
  };
}
