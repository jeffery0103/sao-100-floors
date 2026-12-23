// SPDX-License-Identifier: MIT
// ai_assisted: true · human_reviewed: false
import {createSettings} from './settings.mjs';

const owners = new WeakSet();
const horizontal = new Set(['move.forward','move.left','move.back','move.right']);
// Bridge key names identify logical sources, independent of player remaps.
const sharedCodes = new Map(Object.entries({
  'move.forward':'KeyW','move.left':'KeyA','move.back':'KeyS','move.right':'KeyD',
  'world.interact':'KeyF','move.jump':'Space'
}));
const outcomes = new Set(['accepted','rejected','unsupported']);

// The caller owns scene readiness, visible hints, hit windows and resource costs.
export function mountDesktop({
  canvas, adapter, active, snapshot = createSettings().snapshot(),
  bridge, getInteractTarget = () => undefined, canUse, isGameFocus = () => false,
  scheme = bridge?.scheme ?? 'a', charged = [], floor, present, onError, now = () => performance.now()
}) {
  const doc = canvas.ownerDocument, win = doc.defaultView;
  if (owners.has(doc)) throw Error('Desktop input already mounted');
  if (!snapshot?.ok || snapshot.preview || !['a','b'].includes(scheme))
    throw Error('Invalid settings or sprint scheme');
  for (const fn of [active, adapter?.dispatch, adapter?.reset, present, onError])
    if (typeof fn !== 'function') throw TypeError('Missing desktop hook');

  if (bridge && (scheme !== bridge.scheme || !bridge.send || !bridge.onDispatch))
    throw TypeError('Use the same action bridge and sprint scheme as the HUD');

  const bindings = new Map(), sectors = new Map();
  for (const {id,mode,bindings:keys} of snapshot.table.actions)
    for (const {code,slot} of keys) bindings.set(code,{id,mode,slot});
  for (const {id,slot,skill,aliases} of snapshot.slots)
    for (const code of aliases) bindings.set(code,{id,slot,skill});
  for (const {via,id} of snapshot.table.extensions) sectors.set(via,id);

  const down = new Map(), pending = new Map(), physical = new Set();
  let wheel = false, cursor = false, selection = null, x = 0, y = 0;
  let pace = false, disposed = false, locked = doc.pointerLockElement === canvas;
  const listeners = new AbortController();
  const editing = el => el?.isContentEditable || ['INPUT','TEXTAREA','SELECT'].includes(el?.tagName) ||
    el?.closest?.('[aria-modal="true"],dialog[open]');
  // A non-focusable HUD surface can leave activeElement on body. Only keep
  // keyboard ownership after a pointer hit on an explicitly allowed surface.
  let hudSurface = null;
  function gameFocus(el) {
    if (!el || editing(el)) return false;
    if (el === doc.body) return doc.pointerLockElement === canvas ||
      !!(hudSurface?.isConnected && !editing(hudSurface) && isGameFocus(hudSurface));
    return el === canvas || isGameFocus(el);
  }
  const ready = () => !disposed && !doc.hidden && doc.hasFocus() &&
    gameFocus(doc.activeElement) && active();
  const render = () => present({wheel, cursor, selection, x, y});
  let timer, unsubscribe;
  function cancelTimer() {
    win.clearTimeout?.(timer);
    timer = undefined;
  }
  function clearLocal() {
    cancelTimer();
    hudSurface = null;
    down.clear(); pending.clear(); physical.clear();
    wheel = cursor = pace = false;
    selection = null; x = y = 0;
    render();
  }
  function reset(reason) {
    if (bridge) bridge.send({type:'reset',reason,time:now()});
    else { try { clearLocal(); } finally { adapter.reset(reason); } }
  }
  function dispose(reason = 'dispose') {
    if (disposed) return;
    disposed = true;
    listeners.abort();
    owners.delete(doc);
    try { reset(reason); } finally { unsubscribe?.(); }
  }
  function guard(fn) {
    return (...args) => {
      if (disposed) return;
      try { return fn(...args); }
      catch (error) {
        try { dispose('fault'); } finally { onError(error); }
      }
    };
  }
  function listen(target,type,fn,capture=false) {
    target.addEventListener(type,guard(fn),{signal:listeners.signal,passive:false,capture});
  }
  function send({id,slot,skill},phase = 'fire',extra = {}) {
    if (!ready() || (id === 'ui.coop' && floor !== 100)) return false;
    const result = adapter.dispatch({id,phase,time:now(),slot,skill,...extra});
    if (!outcomes.has(result)) throw Error('Invalid result for '+id);
    return result === 'accepted';
  }
  function check() {
    if (ready()) return true;
    if (physical.size || down.size || pending.size || wheel || cursor) reset('inactive');
    return false;
  }
  // DOM timestamps and performance.now() share the page time origin.
  function stamp(e) {
    const t = now();
    return Number.isFinite(e.timeStamp) && e.timeStamp >= 0 && e.timeStamp <= t ? e.timeStamp : t;
  }
  function eligible(p,phase,time) {
    return canUse ? canUse({id:p.id,phase,time,pressedAt:p.start}) === true : p.id !== 'item.gadget';
  }
  function mature(p,time) {
    const heldMs = time-p.start;
    if (p.long || heldMs < p.limit) return;
    p.long = true;
    if (p.shared) bridge.send({type:'tick',time});
    else if (p.hold && eligible(p,'hold',time)) p.accepted = send(p,'hold',{heldMs});
  }
  function advance() {
    if (!check()) return;
    const time = now();
    for (const p of pending.values()) mature(p,time);
  }
  // Independent of rAF. Yield to queued keyup/mouseup before committing a hold.
  function schedule() {
    cancelTimer();
    if (!win.setTimeout) return;
    const due = Math.min(...[...pending.values()].filter(p=>!p.long).map(p=>p.start+p.limit));
    if (!Number.isFinite(due)) return;
    const drain = guard(()=>{
      timer = undefined;
      if (win.navigator?.scheduling?.isInputPending?.()) {
        timer = win.setTimeout(drain,8);
        return;
      }
      advance();
      schedule();
    });
    timer = win.setTimeout(guard(()=>{ timer = win.setTimeout(drain,0); }),Math.max(0,due-now()));
  }
  function tick() {
    if (!check()) return;
    if (!win.setTimeout) advance();
  }
  // Cancel uncommitted input before entering a UI mode. Keep movement live.
  function interrupt(keepVertical) {
    for (const [code,b] of down) {
      if (horizontal.has(b.id) || keepVertical && ['move.jump','move.drop'].includes(b.id)) continue;
      down.delete(code);
      if (b.shared) bridge.send({type:'cancel',code:b.shared,time:now()});
      else if (b.started) send(b,'stop',{cancelled:true});
    }
    for (const p of pending.values()) if (p.accepted) send(p,'stop',{cancelled:true});
    pending.clear(); cancelTimer();
    pace = false;
  }
  function closeWheel(confirm) {
    const id = selection;
    wheel = false; selection = null; x = y = 0;
    down.delete('Tab');
    render();
    if (confirm && id) send({id});
  }
  function press(e,code) {
    if (!check() || e.defaultPrevented) return;
    const target = e.composedPath?.()[0] ?? e.target;
    if (editing(target)) return reset('control');
    if (e.isComposing || e.keyCode === 229) return reset('composition');
    if (doc.activeElement !== canvas && ['Space','Enter','NumpadEnter','Tab'].includes(code) &&
        (doc.activeElement?.matches?.('button,a[href],[role="button"]') ||
         ['BUTTON','A'].includes(doc.activeElement?.tagName))) {
      pace = false;
      return;
    }
    if (e.repeat || physical.has(code)) {
      if (physical.has(code) && !e.ctrlKey && !e.altKey && !e.metaKey &&
          (code === 'Space' || (code === 'Tab' && !e.shiftKey))) e.preventDefault();
      return;
    }
    if (code === 'Tab' && e.shiftKey) return reset('navigation');
    if (code === 'ControlLeft') {
      pace = !wheel && !cursor && !e.metaKey && !e.altKey && !e.shiftKey &&
        [...physical].every(k=>horizontal.has(down.get(k)?.id));
      physical.add(code);
      if (!pace) reset('shortcut');
      return;
    }
    physical.add(code);
    pace = false;
    if (e.metaKey || e.ctrlKey || physical.has('ControlLeft') || physical.has('AltRight') || e.getModifierState?.('AltGraph') ||
        code === 'AltRight' || (e.altKey && !cursor && code !== 'AltLeft')) return;
    if (code === 'Escape' && (locked || doc.pointerLockElement === canvas)) return; // browser owns pointer unlock
    if (cursor && code === 'Escape') { e.preventDefault(); reset('cursor'); return; }
    if (wheel && code === 'Escape') { e.preventDefault(); closeWheel(false); return; }
    if (wheel && sectors.has(code)) {
      e.preventDefault(); selection = sectors.get(code); x = y = 0; render(); return;
    }
    if ((wheel || cursor) && code === 'Space') e.preventDefault();
    if (cursor && !/^Digit[1-4]$/.test(code)) return;
    const b = bindings.get(cursor ? 'AltLeft+'+code : code);
    if (!b || (wheel && !horizontal.has(b.id))) return;
    if (e.shiftKey && ['F1','F2'].includes(code)) return;
    e.preventDefault();
    const {id,mode} = b;
    if (id === 'ui.wheel' || id === 'ui.cursor') {
      interrupt(id === 'ui.cursor');
      if (!check()) return;
      wheel = id === 'ui.wheel'; cursor = !wheel;
      selection = null; x = y = 0;
      down.set(code,b); render(); return;
    }
    const time = stamp(e);
    const targetId = id === 'world.interact' ? getInteractTarget() : undefined;
    const shared = bridge && (id === 'move.sprint'
      ? (code === 'ShiftLeft' ? 'ShiftLeft' : 'Mouse2') : sharedCodes.get(id));
    if (shared) {
      down.set(code,{...b,shared});
      bridge.send({type:'keydown',code:shared,target:targetId,time});
      if (id === 'move.sprint' && down.has(code) && !pending.has(id)) {
        pending.set(id,{id,shared,start:time,limit:bridge.holdMs});
        schedule();
      }
    } else if (mode === 'tap-hold') {
      down.set(code,b);
      if (pending.has(id)) return;
      const sprint = id === 'move.sprint';
      const p = {...b,start:time,limit:sprint?180:350,sent:sprint && scheme === 'b'};
      p.tap = eligible(p,'tap',time);
      p.hold = eligible(p,'hold',time);
      pending.set(id,p);
      schedule();
      if (p.sent && p.tap) send(b,'tap');
    } else if (mode === 'hold' || id === 'move.jump' || id === 'move.drop' ||
               (mode === 'context' && charged.includes(id))) {
      const item = {...b,started:false};
      down.set(code,item);
      item.started = send(b,'start');
    } else {
      if (id === 'ui.back') reset('escape');
      send(b,'fire',id === 'world.interact' ? {target:targetId} : {});
    }
    check();
  }
  function release(e,code) {
    physical.delete(code);
    if (!check()) return;
    const cancelled = (code.startsWith('Mouse') && !locked && e.target !== canvas && e.target !== win) ||
      e.metaKey || e.isComposing || e.getModifierState?.('AltGraph') || (e.ctrlKey && !horizontal.has(down.get(code)?.id));
    if (code === 'ControlLeft') {
      const toggle = pace && !cancelled;
      pace = false;
      if (toggle) send({id:'move.pace'});
      return;
    }
    const b = down.get(code);
    if (!b) return;
    down.delete(code);
    if (b.id === 'ui.wheel') return closeWheel(!cancelled && !e.shiftKey);
    if (b.id === 'ui.cursor') { cursor = false; render(); return; }
    const time = stamp(e);
    if (b.shared) {
      bridge.send({type:cancelled?'cancel':'keyup',code:b.shared,time});
      if (b.id === 'move.sprint' && ![...down.values()].some(other=>other.id===b.id)) {
        pending.delete(b.id); schedule();
      }
      return;
    }
    if (b.started) send(b,'stop',{cancelled});
    if (!pending.has(b.id) || [...down.values()].some(other=>other.id===b.id)) return;
    const p = pending.get(b.id);
    if (!p) return;
    if (!cancelled) mature(p,time);
    if (!pending.delete(b.id)) return;
    schedule();
    if (p.accepted) send(p,'stop',{cancelled});
    else if (!p.long && !p.sent && !cancelled && p.tap && eligible(p,'tap',time)) send(p,'tap');
  }
  // Capture even if HUD controls stop bubbling. Do not consume their events.
  for (const type of ['mousemove','mousedown','wheel','pointermove','pointerdown'])
    listen(win,type,()=>{ pace=false; },true);
  listen(win,'keydown',e=>press(e,e.code));
  listen(win,'keyup',e=>release(e,e.code));
  listen(canvas,'mousedown',e=>press(e,'Mouse'+e.button));
  listen(win,'mouseup',e=>release(e,'Mouse'+e.button));
  listen(canvas,'contextmenu',e=>{ if (check() && !e.ctrlKey && !e.metaKey && !cursor) e.preventDefault(); });
  listen(canvas,'mousemove',e=>{
    if (!check()) return;
    pace = false;
    if (e.ctrlKey || e.metaKey || (e.altKey && !cursor)) return;
    const dx = e.movementX, dy = e.movementY;
    if (cursor || wheel) {
      x += dx; y += dy;
      if (wheel) selection = Math.hypot(x,y)<12 ? null : sectors.get(Math.abs(x)>Math.abs(y)
        ? (x>0?'ArrowRight':'ArrowLeft') : (y>0?'ArrowDown':'ArrowUp'));
      render();
    } else send({id:'camera.look'},'fire',{dx,dy});
  });
  listen(canvas,'mouseleave',()=>{
    if (!locked && (wheel || [...physical].some(k=>k.startsWith('Mouse')))) reset('leave');
  });
  listen(canvas,'wheel',e=>{
    pace = false;
    if (!check() || e.ctrlKey || e.metaKey || e.altKey || cursor || wheel) return;
    if (send({id:'camera.zoom'},'fire',{delta:e.deltaY,unit:e.deltaMode})) e.preventDefault();
  });
  listen(doc,'pointerlockchange',()=>{
    const next = doc.pointerLockElement === canvas;
    if (locked && !next) reset('unlock');
    locked = next;
  });
  listen(doc,'pointerdown',e=>{
    const el = e.composedPath?.()[0] ?? e.target;
    hudSurface = el && el !== doc.body && el !== canvas && !editing(el) && isGameFocus(el) ? el : null;
  },true);
  listen(doc,'focusin',()=>{
    if (doc.activeElement !== doc.body) hudSurface = null;
    check();
  },true);
  listen(doc,'focusout',e=>{
    if (e.relatedTarget) {
      if (!gameFocus(e.relatedTarget) && (physical.size || down.size)) reset('focus');
    } else queueMicrotask(guard(check));
  },true);
  listen(win,'blur',()=>reset('blur'));
  listen(win,'pagehide',()=>reset('pagehide'));
  listen(win,'compositionstart',()=>reset('composition'));
  listen(canvas,'pointercancel',()=>reset('pointercancel'));
  listen(doc,'visibilitychange',()=>{ if (doc.hidden) reset('hidden'); });
  unsubscribe = bridge?.onDispatch(e=>{ if (e.type === 'reset') clearLocal(); });
  owners.add(doc);
  return {tick:guard(tick),reset:guard(reset),dispose};
}
