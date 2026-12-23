// Touch controls: a stick (walk, rim = run), one-finger look (camera3d.js), and lamp / sword / interact / Go-Stop buttons.
// Shown only on touch screens (or with ?touch=1 for testing on a desktop). Everything goes through existing channels:
// the walker's `pad`, G.setLamp, synthetic 'e' / 'f' keydowns (what the keyboard sends), and the toolbar's Go/Stop button.
import {pad} from './walk3d.js';

const $ = id => document.getElementById(id);
const LAMPS = ['coloured', 'white', 'dark'];

export function mountTouch(G){
  if (!matchMedia('(pointer: coarse)').matches && !new URLSearchParams(location.search).has('touch')) return;
  $('touch').classList.remove('hidden');
  document.body.classList.add('touch');   // the lantern slots step aside: the touch layer has its own lantern button
  const stick = $('stick'), knob = $('knob');
  let id = null;
  const set = (cx, cy, x, y) => {
    const r = stick.getBoundingClientRect().width / 2, k = r * 0.7;
    let dx = x - cx, dy = y - cy; const m = Math.hypot(dx, dy);
    if (m > k){ dx *= k / m; dy *= k / m; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const sx = dx / k, sy = dy / k, mag = Math.hypot(sx, sy), dead = mag < 0.12;
    pad.s = dead ? 0 : sx; pad.f = dead ? 0 : -sy; pad.run = mag > 0.92;
  };
  const centre = () => { const b = stick.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
  stick.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; stick.setPointerCapture(id); set(...centre(), e.clientX, e.clientY); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === id) set(...centre(), e.clientX, e.clientY); });
  const end = e => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; pad.f = pad.s = 0; pad.run = false; };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);

  const lampBtn = $('t-lamp'), show = () => { lampBtn.textContent = G.t('core.lamp.' + G.state.player.lamp); };
  lampBtn.onclick = () => G.setLamp(LAMPS[(LAMPS.indexOf(G.state.player.lamp) + 1) % 3]);
  $('t-sw').onclick = () => dispatchEvent(new KeyboardEvent('keydown', {key: 'f', code: 'KeyF'}));   // valley3d.js swings on KeyF
  const sw = () => { $('t-sw').style.display = G.state.scene === 'valley' ? '' : 'none'; };   // the sword is a valley tool
  G.on('scene:change', sw); sw();
  $('t-act').onclick = () => dispatchEvent(new KeyboardEvent('keydown', {key: 'e', code: 'KeyE'}));
  $('t-go').onclick = () => $('move').click();
  G.on('lamp:change', show); G.on('lang:change', show); G.on('reset', show); show();
}
