// iPhone 的轉向與點兩下放大。在登入畫面之前就啟動，載入中轉手機也跟得上。
import { watchOrientation } from '../floor-024/orient.js';

// 這些欄位點兩下是選字或移動游標，不攔
const TEXT = 'input:not([type=button]):not([type=range]):not([type=checkbox]),textarea,select,[contenteditable]';

/** iOS 不理會 user-scalable=no：攔下雙指縮放，並把 350 毫秒內的第二下改成頁面自己送出的 click，按鈕照樣有反應但不會放大 */
export function stopZoom(doc = document) {
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  for (const type of ['gesturestart', 'gesturechange', 'dblclick']) doc.addEventListener(type, stop, { passive: false });
  let last = -1e9, start = null;
  const at = (e) => { const p = e.changedTouches?.[0]; return p ? { x: p.clientX, y: p.clientY } : null; };
  doc.addEventListener('touchstart', (e) => { start = e.touches?.length > 1 ? null : at(e); }, { passive: true });
  doc.addEventListener('touchend', (e) => {
    const again = e.timeStamp - last < 350, p = at(e); last = e.timeStamp;
    if (!again || !e.cancelable || e.target.closest?.(TEXT)) return;
    const wasStopped = e.defaultPrevented; e.preventDefault();
    // 拖曳、捲動、多指或已被別處攔下的點擊，原本就不會有 click
    if (wasStopped || !start || !p || Math.hypot(p.x - start.x, p.y - start.y) > 10) return;
    e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y }));
  }, { passive: false });
}

export function startPhone() { stopZoom(); watchOrientation(); }
