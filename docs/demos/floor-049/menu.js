// Valley HUD in floor 1's shape: a nameplate and glare gauge under the menu button, one round menu button, a lantern button that opens the three lantern states in a panel.
// The menu button opens the side column as a drawer in every scene (the valley's numbers and quests, the Hollow's talk / leave buttons, the boss fight's rows the status block does not carry); it is closed by default.
// The boss prep card is the one thing that opens it by itself (Begin lives there). The button's aria-expanded always reports whether the column is really on screen.
const $ = id => document.getElementById(id);

export function mountMenu(G){
  const btn = $('menubtn'), side = $('side'), ui = $('ui'), meter = $('pl-meter'), lampbtn = $('lampbtn'), lampwrap = $('lampwrap'), panel = $('lamppanel'), body = document.body;
  const isOpen = () => body.classList.contains('menu-open');
  const openLamp = on => { lampwrap.classList.toggle('open', on); lampbtn.setAttribute('aria-expanded', String(on)); };
  const prepOpen = () => { const p = document.getElementById('bb-prep'); return G.state.scene === 'boss' && !!p && !p.classList.contains('hidden'); };
  /** The one place that decides whether the column is on screen, and tells the button the truth. */
  const sync = () => {
    const shown = isOpen() || prepOpen();
    body.classList.toggle('side-shown', shown);
    if (btn.getAttribute('aria-expanded') !== String(shown)) btn.setAttribute('aria-expanded', String(shown));
  };
  const open = on => { if (on) openLamp(false); body.classList.toggle('menu-open', on); sync(); };
  btn.onclick = () => open(!isOpen());
  // a mouse click must not leave focus here, or Space (Go / Stop) would press the button again
  lampbtn.onclick = () => openLamp(!lampwrap.classList.contains('open'));
  for (const b of panel.children) b.addEventListener('click', () => { openLamp(false); lampbtn.focus(); });
  // the sword button sends the same key the keyboard does (valley3d.js swings on KeyF)
  const sword = $('c-sw');
  sword.addEventListener('click', () => dispatchEvent(new KeyboardEvent('keydown', {key: 'f', code: 'KeyF'})));
  for (const b of [btn, lampbtn, sword]) b.addEventListener('click', e => { if (e.detail) b.blur(); });

  // reset / sound / language sit in the drawer
  side.prepend(ui);
  G.on('scene:change', () => { openLamp(false); open(false); }); open(false);
  let talking = false;
  G.on('dialogue:opened', () => { talking = true; open(false); });   // a conversation gets the screen; the drawer would sit on its card
  G.on('dialogue:closed', () => { talking = false; });

  G.on('key', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === 'm' || e.key === 'M') && G.state.scene !== 'boss' && !talking) open(!isOpen());   // in the fight M is mute (boss.js)
    else if (e.key === 'Escape' && lampwrap.classList.contains('open')){ openLamp(false); lampbtn.focus(); }
    else if (e.key === 'Escape' && isOpen()){ open(false); btn.focus(); }
  });

  const names = () => {
    btn.setAttribute('aria-label', G.t('core.menu.aria'));
    meter.setAttribute('aria-label', G.t('core.plate.glare'));
    lampbtn.setAttribute('aria-label', G.t('core.hud.lamp'));
    sword.setAttribute('aria-label', G.t('core.touch.sword'));
    panel.setAttribute('aria-label', G.t('core.hud.lamp'));
  };
  G.on('lang:change', names); names();
  meter.setAttribute('aria-valuemax', String(G.spec.glare.max));

  G.on('tick', ({phase}) => {
    sync();
    if (G.state.scene !== 'valley') return;
    const g = G.state.player.glare, max = G.spec.glare.max, n = Math.floor(g), pk = 'core.phase.' + phase.phase;
    lampbtn.dataset.state = G.state.player.lamp;
    $('pl-fill').style.width = (g / max * 100) + '%';
    $('pl-num').textContent = n + ' / ' + max;
    $('pl-phase').textContent = G.i18n.has(pk) ? G.t(pk) : phase.name;
    if (meter.getAttribute('aria-valuenow') !== String(n)){
      meter.setAttribute('aria-valuenow', String(n)); meter.setAttribute('aria-valuetext', n + ' / ' + max);
    }
  });
}
