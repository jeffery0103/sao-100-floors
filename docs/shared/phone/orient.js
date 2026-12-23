// iOS Safari turns the phone before it has the new size: 'resize' and 'orientationchange' can come
// while innerWidth still holds the old width, and sometimes no later 'resize' comes at all.
// So on any sign of turning we measure again over the next frames, and when the size has really
// changed we send one more 'resize', which the renderer and the touch interface both follow.
// Returns a function that stops watching.
export function watchOrientation(win = window, root = document.documentElement) {
  let w = 0, h = 0, timers = [];
  const mark = () => { root.dataset.orient = win.innerHeight > win.innerWidth ? 'portrait' : 'landscape'; };
  function check() {
    mark();
    if (win.innerWidth === w && win.innerHeight === h) return;
    w = win.innerWidth; h = win.innerHeight;
    win.dispatchEvent(new Event('resize'));
  }
  function soon() {
    mark();
    timers.forEach(clearTimeout);
    timers = [0,60,150,300,600].map(ms => setTimeout(check,ms));
  }
  w = win.innerWidth; h = win.innerHeight; mark();
  const media = win.matchMedia?.('(orientation: landscape)');
  media?.addEventListener?.('change',soon);
  win.visualViewport?.addEventListener('resize',soon);
  win.addEventListener('orientationchange',soon);
  win.screen?.orientation?.addEventListener?.('change',soon);
  const sized = () => { if (win.innerWidth !== w || win.innerHeight !== h) soon(); };
  win.addEventListener('resize',sized);
  return () => { timers.forEach(clearTimeout); media?.removeEventListener?.('change',soon);
    win.visualViewport?.removeEventListener('resize',soon); win.removeEventListener('orientationchange',soon);
    win.removeEventListener('resize',sized);
    win.screen?.orientation?.removeEventListener?.('change',soon); };
}
