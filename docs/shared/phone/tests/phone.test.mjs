import test from 'node:test';
import assert from 'node:assert/strict';
import { watchOrientation } from '../orient.js';
import { stopZoom } from '../zoom.js';
import { unlockOnTap, playWhenSilent, pauseInBackground } from '../sound.js';

const wait = ms => new Promise(done => setTimeout(done,ms));

// iOS Safari: 'orientationchange' arrives while innerWidth still holds the portrait width,
// and the real size comes later without a 'resize' of its own.
test('a turn reported before the new size still ends in one resize with the new size', async () => {
  const win = Object.assign(new EventTarget(),{innerWidth:390,innerHeight:844}), root = {dataset:{}}, seen = [];
  win.addEventListener('resize',() => seen.push([win.innerWidth,win.innerHeight]));
  const stop = watchOrientation(win,root);
  assert.equal(root.dataset.orient,'portrait');
  win.dispatchEvent(new Event('orientationchange'));
  assert.deepEqual(seen,[]);
  Object.assign(win,{innerWidth:844,innerHeight:390});
  await wait(700);
  assert.deepEqual(seen,[[844,390]]);
  assert.equal(root.dataset.orient,'landscape');
  stop();
  Object.assign(win,{innerWidth:390,innerHeight:844});
  win.dispatchEvent(new Event('orientationchange'));
  win.dispatchEvent(new Event('resize'));
  await wait(700);
  assert.equal(seen.length,2,'only the resize sent by hand');
  assert.equal(root.dataset.orient,'landscape','no longer watched');
});

function page() {
  globalThis.MouseEvent ??= class extends Event { constructor(type,o) { super(type,o); Object.assign(this,{clientX:o.clientX,clientY:o.clientY}); } };
  const doc = new EventTarget(), clicks = [];
  let kind = 'button';
  const target = {
    closest:s => (kind === 'text' && s.includes('textarea')) || (kind === 'disabled' && s === ':disabled') ? target : null,
    dispatchEvent:e => { clicks.push([e.type,e.clientX,e.clientY]); }
  };
  const touch = (type,time,{x = 0,fingers = 1,cancel = false} = {}) => {
    const e = new Event(type,{cancelable:true}), at = [{clientX:x,clientY:5}];
    const touches = type === 'touchstart' ? Array(fingers).fill(at[0]) : [];
    for (const [k,value] of Object.entries({timeStamp:time,target,changedTouches:at,touches})) Object.defineProperty(e,k,{value});
    if (cancel) e.preventDefault();
    doc.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const tap = (time,{to = 0,...rest} = {}) => { touch('touchstart',time,rest); return touch('touchend',time+40,{...rest,x:to}); };
  return {doc,clicks,tap,as(next) { kind = next; }};
}

test('the second quick tap is kept from zooming and still clicks where the finger was', () => {
  const {doc,clicks,tap} = page();
  stopZoom(doc);
  assert.equal(tap(1000),false,'a single tap stays with the browser');
  assert.equal(tap(1200,{to:3}),true);
  assert.deepEqual(clicks,[['click',3,5]]);
  assert.equal(tap(1400),true);
  assert.equal(clicks.length,2,'every further tap counts');
  assert.equal(tap(3000),false,'a slow tap is a new one');
});

test('text fields keep their double tap; drags, two fingers, disabled buttons and cancelled taps give no click', () => {
  const {doc,clicks,tap,as} = page();
  stopZoom(doc);
  as('text'); tap(1000);
  assert.equal(tap(1200),false);
  as('disabled'); tap(3000);
  assert.equal(tap(3200),true);
  as('button');
  for (const [i,how] of [{to:80},{fingers:2},{cancel:true}].entries()) {
    tap(5000+i*2000);
    assert.equal(tap(5200+i*2000,how),true);
  }
  assert.equal(clicks.length,0);
});

test('pinch and dblclick are cancelled until it is undone', () => {
  const {doc,tap} = page(), undo = stopZoom(doc);
  const cancelled = type => { const e = new Event(type,{cancelable:true}); doc.dispatchEvent(e); return e.defaultPrevented; };
  const types = ['gesturestart','gesturechange','dblclick'];
  assert.deepEqual(types.map(cancelled),[true,true,true]);
  undo();
  assert.deepEqual(types.map(cancelled),[false,false,false]);
  tap(1000);
  assert.equal(tap(1200),false);
});

test('every tap, click and key asks for the sound, until it is undone', () => {
  const doc = new EventTarget(), types = ['touchend','click','keydown'];
  let calls = 0;
  const undo = unlockOnTap(() => { calls++; },doc), all = () => types.forEach(type => doc.dispatchEvent(new Event(type)));
  all(); all();
  assert.equal(calls,6);
  doc.dispatchEvent(new Event('pointerdown'));
  undo(); all();
  assert.equal(calls,6);
});

test('the silent switch is overruled only where the browser allows it', () => {
  const nav = {audioSession:{type:'auto'}};
  assert.equal(playWhenSilent(nav),true);
  assert.equal(nav.audioSession.type,'playback');
  assert.equal(playWhenSilent({}),false);
  assert.equal(playWhenSilent({audioSession:Object.freeze({type:'auto'})}),false);
});

test('the sound pauses in the background, goes on afterwards, and closes only when the page is left for good', () => {
  const doc = new EventTarget(), win = new EventTarget(), did = [];
  const undo = pauseInBackground({pause:() => did.push('pause'),resume:() => did.push('resume'),close:() => did.push('close')},{doc,win});
  const see = hidden => { doc.hidden = hidden; doc.dispatchEvent(new Event('visibilitychange')); };
  const leave = persisted => win.dispatchEvent(Object.assign(new Event('pagehide'),{persisted}));
  see(true); see(false); leave(true); leave(false);
  assert.deepEqual(did,['pause','resume','close']);
  undo(); see(true); leave(false);
  assert.equal(did.length,3);
});
