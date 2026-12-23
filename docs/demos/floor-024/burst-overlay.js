// The screen side of a burst (see burst-cinema.js): black bars and the called name during the cut-in, then speed lines,
// a vignette and flashes in the skill's light while it plays. Plain DOM over the canvas, under the HUD, so it adds no draw call;
// it is hidden (display:none) whenever there is nothing to show.
const css = `
#burst-cinema{position:fixed;inset:0;pointer-events:none;z-index:0;display:none;overflow:hidden;--c:#5ab8ff}
#burst-cinema .bar{position:absolute;left:0;right:0;height:13vh;background:#000;transition:transform .18s ease-out}
#burst-cinema .bar.top{top:0;transform:translateY(-100%)}#burst-cinema .bar.bottom{bottom:0;transform:translateY(100%)}
#burst-cinema.cut .bar{transform:none}
#burst-cinema .lines{position:absolute;inset:-25%;opacity:0;
  background:repeating-conic-gradient(from 0deg at 50% 50%,transparent 0deg 3.2deg,color-mix(in srgb,var(--c) 55%,#fff) 3.4deg 3.8deg,transparent 4deg 7deg);
  -webkit-mask:radial-gradient(circle at 50% 50%,transparent 0 24%,#000 62%);mask:radial-gradient(circle at 50% 50%,transparent 0 24%,#000 62%)}
#burst-cinema.cut .lines,#burst-cinema.burst .lines{opacity:.5;animation:burst-spin .45s linear infinite}
#burst-cinema.burst .lines{opacity:.28}
#burst-cinema .vignette{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,color-mix(in srgb,var(--c) 35%,#000) 100%)}
#burst-cinema.cut .vignette,#burst-cinema.burst .vignette{opacity:.8}
#burst-cinema .flash{position:absolute;inset:0;background:radial-gradient(circle,#fff 0,var(--c) 55%,transparent 100%);opacity:0;mix-blend-mode:screen}
#burst-cinema .name{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;opacity:0;
  font-family:"Noto Serif TC","Songti TC","PMingLiU",serif;color:#fff}
#burst-cinema .name b{display:block;font-size:clamp(34px,10vw,104px);font-weight:900;letter-spacing:.12em;font-style:italic;
  text-shadow:0 0 .12em var(--c),0 0 .4em var(--c),.05em .05em 0 #000,-.02em -.02em 0 #000;-webkit-text-stroke:1px rgba(0,0,0,.6)}
#burst-cinema .name i{display:block;font-size:clamp(13px,3.2vw,30px);font-style:normal;letter-spacing:.3em;margin-top:.4em;
  color:color-mix(in srgb,var(--c) 40%,#fff);text-shadow:0 0 .5em var(--c),0 1px 2px #000}
#burst-cinema.cut .name{opacity:1}
#burst-cinema .slash{position:absolute;left:-10%;right:-10%;top:50%;height:clamp(70px,22vw,220px);transform:translateY(-50%) skewY(-4deg);opacity:0;
  background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--c) 45%,transparent) 20%,color-mix(in srgb,var(--c) 45%,transparent) 80%,transparent)}
#burst-cinema.cut .slash{opacity:.9}
@keyframes burst-spin{to{transform:rotate(7deg)}}
#burst-cinema.calm .lines{animation:none}
`;

export function createBurstOverlay(doc = document) {
  const style = doc.createElement('style');
  style.textContent = css;
  doc.head.append(style);
  const root = doc.createElement('div');
  root.id = 'burst-cinema';
  root.setAttribute('aria-hidden','true');
  root.innerHTML = '<div class="lines"></div><div class="vignette"></div><div class="slash"></div><div class="name"><b></b><i></i></div><div class="flash"></div><div class="bar top"></div><div class="bar bottom"></div>';
  // First in the body, like the skill tint: over the canvas, under every positioned piece of the HUD, so the HUD keeps its
  // brightness and its buttons stay live during a burst.
  doc.body.prepend(root);
  const [name,reading] = root.querySelectorAll('.name b, .name i'), flash = root.querySelector('.flash'), slash = root.querySelector('.slash');
  let shown = '';
  return {
    // view is fight.cinema, or null to hide everything.
    render(view) {
      const phase = view?.phase ?? '';
      if (phase !== shown) {
        shown = phase;
        root.style.display = phase ? 'block' : 'none';
        root.className = phase ? phase+(view.calm ? ' calm' : '') : '';
      }
      if (!view) return;
      root.style.setProperty('--c',view.color);
      if (phase === 'cut') {
        if (name.textContent !== view.name) { name.textContent = view.name; reading.textContent = view.reading; }
        // The name slides in from the right and settles, then holds.
        const s = view.share, enter = Math.min(1,s/.25), out = Math.max(0,(s-.88)/.12);
        name.parentElement.style.transform = `translate(${view.calm ? 0 : (1-enter)**3*40}%,-50%) scale(${1+(1-enter)*.4})`;
        name.parentElement.style.opacity = String(enter*(1-out));
        slash.style.transform = `translateY(-50%) skewY(-4deg) scaleX(${enter})`;
        flash.style.opacity = view.calm ? '0' : String(Math.max(0,1-s/.12)*.7+out*.9);
      } else flash.style.opacity = String(view.flash*view.peak);
    }
  };
}
