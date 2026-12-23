// ?fps=1 on-screen frame meter for phone testing. Returns null when the URL param is absent (zero cost).

// A gap longer than this (tab in background, loading) is a pause, not a frame.
export const PAUSE_MS = 1000;

export const fpsOn = (search, param = 'fps') => new URLSearchParams(search).get(param) === '1';

// Frame stats over a rolling window. times: [{t, ms}], newest last. Pauses are skipped.
export function frameStats(times, now) {
  times = times.filter(f => f.ms <= PAUSE_MS);
  const last1 = times.filter(f => now - f.t <= 1000), last10 = times.filter(f => now - f.t <= 10000);
  const fps = last1.length ? 1000 / (last1.reduce((s, f) => s + f.ms, 0) / last1.length) : 0;
  const sorted = last10.map(f => f.ms).sort((a, b) => b - a);
  const slow = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 100)));
  const low = sorted.length ? 1000 / (slow.reduce((s, v) => s + v, 0) / slow.length) : 0;
  return { fps, low, worst: sorted[0] ?? 0 };
}

export function formatStats(s, scale) {
  return `${s.fps.toFixed(0)} fps · 1% ${s.low.toFixed(0)} · max ${s.worst.toFixed(0)}ms${scale == null ? '' : ` · ×${scale.toFixed(2)}`}`;
}

function addStyle(doc) {
  if (doc.querySelector('link[data-fps-meter]')) return;
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./fps-meter.css', import.meta.url).href;
  link.dataset.fpsMeter = '';
  doc.head.append(link);
}

export function createFpsMeter({ param = 'fps', position = 'auto', getScale = () => null, parent, search } = {}) {
  const doc = globalThis.document;
  if (!doc || !fpsOn(search ?? globalThis.location?.search ?? '', param)) return null;
  addStyle(doc);
  const box = doc.createElement('button');
  box.className = 'fps-meter'; box.type = 'button'; box.title = '點一下重設';
  box.dataset.position = position;
  (parent ?? doc.body).append(box);
  let times = [], prev = 0, shown = 0;
  const reset = () => { times = []; prev = 0; shown = 0; box.textContent = '— fps'; };
  reset();
  box.addEventListener('click', reset);
  doc.addEventListener('visibilitychange', reset);
  globalThis.addEventListener?.('pageshow', reset);
  return {
    el: box,
    reset,
    tick(now) {
      if (prev && now - prev <= PAUSE_MS) times.push({ t: now, ms: now - prev });
      prev = now;
      if (times.length && now - times[0].t > 10000) times = times.filter(f => now - f.t <= 10000);
      if (now - shown < 500) return;
      shown = now;
      box.textContent = formatStats(frameStats(times, now), getScale());
    },
    dispose() {
      doc.removeEventListener('visibilitychange', reset);
      globalThis.removeEventListener?.('pageshow', reset);
      box.remove();
    }
  };
}
