// 戰鬥 HUD（FR-12，sd-api §3 轉接層）。沿用試做的版面與更新方式：值沒變就不碰 DOM。
// 共用 HUD 上線後替換這個檔。目前直接讀規則實例 g 的狀態（試做的寫法），沒有另做快照。
import * as C from '../rules/combat.mjs';
const { CFG } = C, { min, max, ceil } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const $ = s => document.querySelector(s);
const put = (el, k, v) => { el._c ??= {}; if (el._c[k] === v) return false; el._c[k] = v; return true; };
const scaleX = (el, k) => { const t = `scaleX(${clamp(k).toFixed(3)})`; if (put(el, 't', t)) el.style.transform = t; };
const text = (el, t) => { if (put(el, 's', t)) el.textContent = t; };
const tint = (el, c) => { if (put(el, 'c', c)) el.style.setProperty('--c', c); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function createHud({ t, camera }) {
  const H = Object.fromEntries(Object.entries({ hud: '#hud', boss: '#boss', hp: '#boss .bar i', p: '#pBar', pi: '#pBar i', a: '#aBar', ai: '#aBar i', ps: '#pState', as: '#aState', sw: '#sw', swi: '#sw .bar i',
    mark: '#mark', marks: '#mark span', marki: '#mark i', sk: '#skills', msg: '#msg', hurt: '#hurt', nums: '#nums', fps: '#fps', start: '#start', end: '#end' }).map(([k, q]) => [k, $(q)]));
  const PIPS = [...document.querySelectorAll('#boss .pips b')];
  const nums = Array.from({ length: 12 }, () => { const s = document.createElement('div'); s.className = 'hud num'; H.nums.append(s); return { s, t: 9, x: 0, y: 0, z: 0 }; });
  let numI = 0, msgT = 0, hurt = 0, SK = [];
  const v = { x: 0, y: 0, z: 0 }, V = new camera.position.constructor();
  const project = (x, y, z) => { V.set(x, y, z).project(camera); return { x: (V.x * .5 + .5) * innerWidth, y: (-V.y * .5 + .5) * innerHeight, behind: V.z > 1 }; };

  // 說明頁的招式表與劍技表、HUD 的劍技列：切換語言時重畫
  function paint() {
    const star = id => { const bar = CFG.boss.pick.findIndex(pool => id in pool); return bar > 0 ? (t('dir.0') === '橫斬' ? '＊' : '*').repeat(bar) : ''; };
    const rows = ['refuse', 'wing', 'salute', 'petal', 'dash', 'roots', 'echo', 'path', 'embrace', 'shadow'];
    $('#moveRows').innerHTML = rows.map(k => `<tr><th>${esc(t('move.' + k))}${k === 'path' ? '' : star(k)}</th><td>${esc(t('tell.' + k))}</td><td>${esc(t('how.' + k))}</td></tr>`).join('');
    const ks = Object.entries(CFG.skills);
    $('#skillRows').innerHTML = [0, 2].map(i => `<tr><th>${i ? '' : esc(t('help.skills'))}</th>${ks.slice(i, i + 2).map(([id, k]) => `<td><kbd>${k.key}</kbd> ${esc(t('skill.' + id))}：${esc(t('skillNote.' + id))}</td>`).join('')}</tr>`).join('');
    H.sk.innerHTML = ks.map(([id, k]) => `<div><i></i><span><kbd>${k.key}</kbd> ${esc(t('skill.' + id))}</span></div>`).join('');
    SK = ks.map(([id, k], i) => ({ id, k, e: H.sk.children[i], bar: H.sk.children[i].firstElementChild }));
    for (const el of [H.ps, H.as, H.marks]) el._c = {};
  }
  paint();

  return {
    paint,
    say(a, b = '', time = 2.4, bad = false) { H.msg.querySelector('strong').textContent = a; H.msg.querySelector('span').textContent = b; H.msg.className = 'hud' + (bad ? ' bad' : ''); msgT = time; },
    num(label, x, y, z, color, big) { const n = nums[numI++ % nums.length]; n.s.textContent = label; n.s.style.color = color; n.s.style.fontSize = big ? '24px' : '16px'; n.t = 0; n.x = x + (Math.random() - .5) * .6; n.y = y; n.z = z; },
    hurt() { hurt = 1; },
    fps(s) { text(H.fps, s); },
    play(on) { H.hud.hidden = !on; document.body.classList.toggle('play', on); if (on) { H.start.hidden = H.end.hidden = true; document.activeElement?.blur?.(); } },
    reset() { for (const n of nums) { n.t = 9; n.s.style.opacity = 0; } msgT = 0; H.msg.classList.add('off'); hurt = 0; },
    // 每幀：g 是規則實例，on 表示戰鬥進行中
    update(dt, g, on) {
      const b = g.boss, p = g.player, a = g.ally;
      H.sk.style.visibility = g.over ? 'hidden' : '';
      PIPS.forEach((e, i) => e.classList.toggle('off', i < b.bar || g.over === 'win')); scaleX(H.hp, g.over === 'win' ? 0 : b.locked ? 1 : b.hp / b.max); H.boss.classList.toggle('sealed', b.locked);
      const c = h => h >= .5 ? '#8fdc5a' : h >= .2 ? '#f5c02e' : '#ee4438';   // 門檻照 CORE_MECHANICS_SPEC §2：50%、20%
      scaleX(H.pi, p.hp / p.max); scaleX(H.ai, a.hp / a.max); tint(H.p, c(p.hp / p.max)); tint(H.a, c(a.hp / a.max));
      text(H.ps, p.state === 'bound' ? t('hud.bound') : p.state === 'sleep' ? t('hud.asleep') : `${ceil(p.hp)} / ${p.max}`);
      text(H.as, a.state === 'gone' ? t('hud.gone') : a.state === 'sleep' ? t('hud.asleep') : a.state === 'bound' ? t('hud.bound') : a.tank ? t('hud.tank') : C.alone(g) ? t('hud.far') : g.cooldown > 0 ? t('hud.cool', { s: ceil(g.cooldown) }) : t('hud.ready'));
      for (const { id, k, e, bar } of SK) { const use = p.state === 'skill' && p.skill === id, last = k.hits.at(-1)[0]; e.classList.toggle('on', use); e.classList.toggle('lock', use && p.t > last); scaleX(bar, !use ? 0 : p.t > last ? 1 - (p.t - last) / (k.t - last) : p.t / last); }   // 藍色是出招，紅色是硬直
      const can = C.canSwitch(g) && on; H.sw.classList.toggle('off', !can); if (can) scaleX(H.swi, max(g.switchT / CFG.switch.window, b.state === 'dim' ? 1 - b.t / b.dur : 0, C.skillDone(p) ? 1 - p.t / CFG.skills[p.skill].t : 0));
      // 要斬的樹根：離開畫面時貼在邊緣
      const who = g.over ? null : b.state === 'root' ? { ...C.rootAt(b), hp: b.rootHp / b.rootMax, t: b.dur - b.t, s: 'hud.cutRoot' } : a.state === 'bound' ? { x: a.x, z: a.z, hp: a.rootHp / a.rootMax, t: a.bindT, s: 'hud.cutVine' } : p.state === 'bound' ? { x: p.x, z: p.z, hp: p.rootHp / p.rootMax, t: p.bindT, s: 'hud.saveMe' } : a.state === 'sleep' ? { x: a.x, z: a.z, hp: a.rootHp / a.rootMax, t: a.sleepT, s: 'hud.saveAlly' } : p.state === 'sleep' ? { x: p.x, z: p.z, hp: p.rootHp / p.rootMax, t: p.sleepT, s: 'hud.saveMe' } : null;
      H.mark.hidden = !who;
      if (who) { const q = project(who.x, 1.5, who.z); let { x, y } = q; if (q.behind) { x = innerWidth - x; y = innerHeight; } text(H.marks, t('hud.secs', { what: t(who.s), s: ceil(who.t) })); scaleX(H.marki, who.hp); H.mark.style.transform = `translate(${clamp(x, 80, innerWidth - 80).toFixed(1)}px, ${clamp(y, 110, innerHeight - 110).toFixed(1)}px) translate(-50%, -100%)`; }
      for (const n of nums) { if (n.t > .8) continue; n.t += dt; const q = project(n.x, n.y + n.t * .7, n.z); n.s.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) translate(-50%, -50%)`; n.s.style.opacity = q.behind ? 0 : clamp(2.4 - n.t * 3); }
      msgT -= dt; if (msgT <= 0) H.msg.classList.add('off');
      hurt = max(0, hurt - dt * 1.8); const h = (hurt * .6).toFixed(2); if (put(H.hurt, 'o', h)) H.hurt.style.opacity = h;
    },
    // 結果頁：r 是 summary(g)，extra 是 { line, rows }
    result({ title, line, rows }) {
      H.end.querySelector('h2').textContent = title; H.end.querySelector('p').textContent = line;
      H.end.querySelector('tbody').innerHTML = rows.map(r => `<tr><th>${esc(r[0])}</th>${r.slice(1).map(x => `<td>${x}</td>`).join('')}</tr>`).join('');
      H.end.hidden = false; H.hud.hidden = true; document.body.classList.remove('play');
    },
  };
}
