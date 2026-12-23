// Sound on phones. These only say when to start, pause and close; the floor owns its AudioContext or <audio> elements.

/**
 * iOS starts sound only inside touchend, click or keydown, not in the pointerdown most game buttons use.
 * `run` is called on every one of them, because a phone call or another app can stop the sound again later.
 * Returns a function that stops listening.
 */
export function unlockOnTap(run, doc = document) {
  const types = ['touchend','click','keydown'], call = () => { run(); };
  for (const type of types) doc.addEventListener(type,call,{capture:true,passive:true});
  return () => { for (const type of types) doc.removeEventListener(type,call,{capture:true}); };
}

/** Keeps the sound on when the ringer switch of an iPhone is silent. Returns whether the browser took it. */
export function playWhenSilent(nav = globalThis.navigator) {
  if (!nav?.audioSession) return false;
  try { nav.audioSession.type = 'playback'; return true; } catch { return false; /* older Safari */ }
}

/**
 * Pauses in the background and goes on when the page is seen again. `close` runs when the page is left for good.
 * Returns a function that stops listening.
 */
export function pauseInBackground({pause, resume, close}, {doc = document, win = globalThis} = {}) {
  const seen = () => { if (doc.hidden) pause?.(); else resume?.(); };
  const left = e => { if (!e.persisted) close?.(); };
  doc.addEventListener('visibilitychange',seen);
  win.addEventListener('pagehide',left);
  return () => { doc.removeEventListener('visibilitychange',seen); win.removeEventListener('pagehide',left); };
}
