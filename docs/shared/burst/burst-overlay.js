// Screen side of a burst (see burst-cinema.js). This module touches the DOM: it adds one <style> and one <div>
// over the canvas (no draw calls), hidden with display:none whenever there is nothing to show.
// Black bars and the called name during the cut-in, then speed lines, a vignette and flashes while it plays.

const cssFor = (id, { zIndex, bar, font, color }) => `
#${id}{position:fixed;inset:0;pointer-events:none;z-index:${zIndex};display:none;overflow:hidden;--c:${color}}
#${id} .bar{position:absolute;left:0;right:0;height:${bar};background:#000;transition:transform .18s ease-out}
#${id} .bar.top{top:0;transform:translateY(-100%)}#${id} .bar.bottom{bottom:0;transform:translateY(100%)}
#${id}.cut .bar{transform:none}
#${id} .lines{position:absolute;inset:-25%;opacity:0;
  background:repeating-conic-gradient(from 0deg at 50% 50%,transparent 0deg 3.2deg,color-mix(in srgb,var(--c) 55%,#fff) 3.4deg 3.8deg,transparent 4deg 7deg);
  -webkit-mask:radial-gradient(circle at 50% 50%,transparent 0 24%,#000 62%);mask:radial-gradient(circle at 50% 50%,transparent 0 24%,#000 62%)}
#${id}.cut .lines,#${id}.burst .lines{opacity:.5;animation:${id}-spin .45s linear infinite}
#${id}.burst .lines{opacity:.28}
#${id} .vignette{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,color-mix(in srgb,var(--c) 35%,#000) 100%)}
#${id}.cut .vignette,#${id}.burst .vignette{opacity:.8}
#${id} .flash{position:absolute;inset:0;background:radial-gradient(circle,#fff 0,var(--c) 55%,transparent 100%);opacity:0;mix-blend-mode:screen}
#${id} .name{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;opacity:0;font-family:${font};color:#fff}
#${id} .name b{display:block;font-size:clamp(34px,10vw,104px);font-weight:900;letter-spacing:.12em;font-style:italic;
  text-shadow:0 0 .12em var(--c),0 0 .4em var(--c),.05em .05em 0 #000,-.02em -.02em 0 #000;-webkit-text-stroke:1px rgba(0,0,0,.6)}
#${id} .name i{display:block;font-size:clamp(13px,3.2vw,30px);font-style:normal;letter-spacing:.3em;margin-top:.4em;
  color:color-mix(in srgb,var(--c) 40%,#fff);text-shadow:0 0 .5em var(--c),0 1px 2px #000}
#${id}.cut .name{opacity:1}
#${id} .slash{position:absolute;left:-10%;right:-10%;top:50%;height:clamp(70px,22vw,220px);transform:translateY(-50%) skewY(-4deg);opacity:0;
  background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--c) 45%,transparent) 20%,color-mix(in srgb,var(--c) 45%,transparent) 80%,transparent)}
#${id}.cut .slash{opacity:.9}
@keyframes ${id}-spin{to{transform:rotate(7deg)}}
#${id}.calm .lines{animation:none}
#${id}.calm .bar{transition:none}
@media (prefers-reduced-motion: reduce){#${id} .lines{animation:none}#${id} .bar{transition:none}}
`;

export const OVERLAY_DEFAULTS = Object.freeze({
  id: 'burst-cinema', zIndex: 40, bar: '13vh', color: '#5ab8ff',
  font: '"Noto Serif TC","Songti TC","PMingLiU",serif',
});

// doc: document; container: element to append to (default doc.body). Other options: see OVERLAY_DEFAULTS.
export function createBurstOverlay({ doc = globalThis.document, container, ...options } = {}) {
  const cfg = { ...OVERLAY_DEFAULTS, ...options };
  const el = (tag, cls) => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  const style = el('style');
  style.textContent = cssFor(cfg.id, cfg);
  doc.head.append(style);
  const root = el('div');
  root.id = cfg.id;
  root.setAttribute('aria-hidden', 'true');
  const box = el('div', 'name'), name = el('b'), reading = el('i'), flash = el('div', 'flash'), slash = el('div', 'slash');
  box.append(name, reading);
  root.append(el('div', 'lines'), el('div', 'vignette'), slash, box, flash, el('div', 'bar top'), el('div', 'bar bottom'));
  (container ?? doc.body).append(root);
  let shown = '';
  return {
    root,
    // view: cinema.view(), or null to hide everything (e.g. while paused).
    render(view) {
      const phase = view?.phase ?? '', cls = phase ? phase + (view.calm ? ' calm' : '') : '';
      if (cls !== shown) {
        shown = cls;
        root.style.display = phase ? 'block' : 'none';
        root.className = cls;
      }
      if (!view) return;
      root.style.setProperty('--c', view.color ?? cfg.color);
      if (phase === 'cut') {
        if (name.textContent !== view.name) { name.textContent = view.name; reading.textContent = view.reading; }
        // The name slides in from the right and settles, then holds; no slide or flash with reduced motion.
        const s = view.share, enter = view.calm ? 1 : Math.min(1, s / .25), out = Math.max(0, (s - .88) / .12);
        box.style.transform = `translate(${view.calm ? 0 : (1 - enter) ** 3 * 40}%,-50%) scale(${view.calm ? 1 : 1 + (1 - enter) * .4})`;
        box.style.opacity = String(enter * (1 - out));
        slash.style.transform = `translateY(-50%) skewY(-4deg) scaleX(${enter})`;
        flash.style.opacity = view.calm ? '0' : String(Math.max(0, 1 - s / .12) * .7 + out * .9);
      } else flash.style.opacity = String(view.flash * (view.last ? 1 : .45));
    },
    destroy() { root.remove(); style.remove(); },
  };
}
