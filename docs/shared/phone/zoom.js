// iOS Safari ignores user-scalable=no. This cancels the pinch, and turns the second of two quick taps into a click sent
// by the page itself, so every button still answers but the page never zooms. pointerdown and touch events are left alone.

// In these a double tap selects a word or moves the caret, so it stays with the browser.
const TEXT = 'input:not([type=button]):not([type=submit]):not([type=range]):not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable]';
const QUICK = 350, DRAG = 10;

/** Stops pinch and double-tap zoom on the whole page. Returns a function that undoes it. */
export function stopZoom(doc = document) {
  const undo = [];
  const on = (type, run, passive) => {
    doc.addEventListener(type,run,{passive});
    undo.push(() => doc.removeEventListener(type,run));
  };
  const stop = e => { if (e.cancelable) e.preventDefault(); };
  for (const type of ['gesturestart','gesturechange','dblclick']) on(type,stop,false);
  let last = -Infinity, start = null;
  const at = e => { const p = e.changedTouches?.[0]; return p ? {x:p.clientX,y:p.clientY} : null; };
  on('touchstart',e => { start = e.touches?.length > 1 ? null : at(e); },true);
  on('touchend',e => {
    const again = e.timeStamp-last < QUICK, end = at(e), {target} = e;
    last = e.timeStamp;
    if (!again || !e.cancelable || target.closest?.(TEXT)) return;
    const handled = e.defaultPrevented;
    e.preventDefault();
    // A drag, a scroll, a second finger, a disabled button or a tap somebody else has cancelled would give no click either.
    if (handled || !start || !end || Math.hypot(end.x-start.x,end.y-start.y) > DRAG || target.closest?.(':disabled')) return;
    target.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,composed:true,clientX:end.x,clientY:end.y}));
  },false);
  return () => undo.splice(0).forEach(run => run());
}
