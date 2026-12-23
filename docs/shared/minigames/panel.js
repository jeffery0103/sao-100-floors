// 小遊戲面板（可選）：canvas 畫面 + 大按鈕，單手可玩。
// 按住畫面（或空白鍵）= 按住；需要點位置的階段（找草藥、敲礦、揮網）改為點擊。
// mountMinigamePanel(parent, game, {onDone, onEvent, art, insetTop, reducedMotion, colorBlind, labels}) → {el, destroy()}
// art: 圖檔資料夾 URL（例如 new URL('./assets/', import.meta.url)），省略時只畫向量圖形。
// 釣魚、採藥、煉金、採礦的擬真畫面在 scenes.js。
import { createScenes } from './scenes.js';

const CSS = `
.mg-panel{--mg-bg:rgba(10,16,28,.94);--mg-fg:#eef4ff;--mg-accent:#f2b84b;--mg-ok:#3d9df2;--mg-bad:#f28c28;--mg-tap:52px;
background:var(--mg-bg);color:var(--mg-fg);padding:10px;border-radius:12px;font:15px/1.4 system-ui,sans-serif;max-width:var(--mg-max,960px);width:100%;box-sizing:border-box;user-select:none}
.mg-panel canvas{width:100%;aspect-ratio:16/9;display:block;border-radius:8px;touch-action:none;background:#16222e}
.mg-panel .mg-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.mg-panel button{min-width:var(--mg-tap);min-height:var(--mg-tap);padding:0 12px;font-size:16px;border-radius:10px;
border:2px solid var(--mg-accent);background:transparent;color:var(--mg-fg);touch-action:manipulation}
.mg-panel button.mg-hold{flex:1;background:rgba(242,184,75,.15);touch-action:none;-webkit-touch-callout:none;-webkit-user-select:none}
.mg-panel button.mg-hold.on{background:var(--mg-accent);color:#000}
.mg-panel .mg-msg{min-height:2.8em;margin-top:6px}
@media (prefers-reduced-motion: reduce){.mg-panel *{transition:none!important}}`;

const BG = { fishing: 'fishing', mining: 'mining', smithing: 'forging', cooking: 'cooking', herbs: 'herbalism', alchemy: 'alchemy', woodcutting: 'woodcutting' };
const PROPS = ['bobber', 'fish-shadow', 'pickaxe', 'mortar'];
// 色盲友善：藍＝安全、橙＝危險，並同時用斜線紋與文字標示
const OK = '#3d9df2', BAD = '#f28c28', FG = '#eef4ff', DIM = 'rgba(238,244,255,.35)';
const PHASE = { cast: '拋竿', wait: '等待', bite: '咬鉤！', fight: '拉扯', find: '辨認', clear: '撥土', tool: '選工具', extract: '取出',
  grind: '研磨', brew: '熬煮', survey: '探紋', strike: '下鎬', heat: '加熱', hammer: '鍛打', quench: '淬火', approach: '靠近', swing: '揮網',
  chop: '切塊', read: '看傾向', notch: '砍缺口', back: '鋸背面', fall: '倒下', add: '加料', flip: '翻面', cover: '加蓋', serve: '起鍋', done: '完成', ready: '準備' };
const QUALITY = { poor: '粗糙', normal: '普通', good: '良好', perfect: '完美' };

/**
 * 圖檔設定：art 可為資料夾 URL，或 {base, background, props:{名稱: URL}}。
 * background 取代本遊戲背景；props 以道具名（如 'mortar'、'cooking/pot'、'bugs/net-ready'）取代單張圖。未指定的沿用 base 內預設圖。
 */
export function resolveArt(art, type) {
  const cfg = art && typeof art === 'object' && !(art instanceof URL) ? art : { base: art };
  const base = cfg.base ? String(cfg.base).replace(/\/?$/, '/') : null;
  const over = { ...(cfg.props || {}) };
  if (cfg.background && BG[type]) over[BG[type]] = cfg.background;
  if (cfg.background && type === 'bugs') for (const k of ['bugs/grass', 'bugs/trunk', 'bugs/flowers']) over[k] ??= cfg.background;
  const url = (name) => (over[name] ? String(over[name]) : base ? `${base}${name}.webp` : null);
  return { base, url, overridden: (name) => name in over };
}

/** 上方保留區：insetTop（畫布座標，0–120）時把整個畫面等比縮小、置中下移，讓樓層標題不壓到畫面文字。 */
export function insetTransform(W, H, top = 0) {
  const t = Math.max(0, Math.min(120, +top || 0)); const s = (H - t) / H;
  return { s, x: (W - W * s) / 2, y: t };
}

export function mountMinigamePanel(parent, game, o = {}) {
  const doc = parent.ownerDocument; const win = doc.defaultView;
  if (!doc.getElementById('mg-style')) { const st = doc.createElement('style'); st.id = 'mg-style'; st.textContent = CSS; doc.head.appendChild(st); }
  const reduced = o.reducedMotion ?? win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const el = doc.createElement('div'); el.className = 'mg-panel';
  const cv = doc.createElement('canvas'); cv.width = 640; cv.height = 360;
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', game.type);
  const msg = doc.createElement('div'); msg.className = 'mg-msg'; msg.setAttribute('aria-live', 'polite');
  const acts = doc.createElement('div'); acts.className = 'mg-row';
  const holdRow = doc.createElement('div'); holdRow.className = 'mg-row';
  el.append(cv, msg, acts, holdRow); parent.appendChild(el);
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;

  // 圖檔（可選）
  const img = {};
  const art = resolveArt(o.art, game.type); const artBase = art.base;
  const icon = (id) => { // 資料圖示 assets/icons/<id>.webp，載入失敗就不畫
    if (!artBase || o.icons === false || !id || id in img) return img[id] || null;
    img[id] = null; const im = new win.Image(); im.onload = () => { img[id] = im; }; im.src = `${artBase}icons/${id}.webp`; return null;
  };
  const asset = (path) => { // 子資料夾圖檔（assets/<path>.webp），給 scenes.js 用
    if (path in img) return img[path] || null;
    img[path] = null; const src = art.url(path); if (!src) return null;
    const im = new win.Image(); im.onload = () => { img[path] = im; }; im.src = src; return null;
  };
  const byUrl = (url) => { // 資料自帶的圖檔 URL（例如 herb.art）
    if (!url) return null; if (url in img) return img[url] || null;
    img[url] = null; const im = new win.Image(); im.onload = () => { img[url] = im; }; im.src = url; return null;
  };
  for (const n of [BG[game.type], ...PROPS].filter(Boolean)) asset(n);

  let note = '', shake = 0, raf = 0, last = win.performance.now(), actKey = '';
  let scene = null;
  const unsub = game.on('*', (e) => {
    o.onEvent?.(e);
    scene?.onEvent(e);
    const say = { nibble: '浮標輕點……', bite: '大幅下沉！', spooked: '太早了，魚跑了', miss: '錯過了', snap: '線斷了', escape: '魚跑掉了', hook: '上鉤！',
      'wrong-plant': `認錯了${e.difference ? `：${e.difference}` : ''}`, snap_herb: '', scuff: '刮到根了', 'branch-free': '一段根鬆開了', tool: e.correct ? '工具正確' : '工具不合適',
      tap: e.sound === 'ring' ? '清脆——有裂縫' : '悶聲', strike: e.result ? { clean: '漂亮的一擊', off: '打偏，崩了一角', 'too-hard': '太用力了', 'too-soft': '力道不夠' }[e.result] : (e.correct ? '好！' : '不對'),
      crack: '金屬太冷，裂了', add: e.inOrder === false ? '順序錯了' : '', flee: '被發現，飛走了', 'in-reach': '進入網的範圍', 'bug-land': '停下了', late: '慢了一步', 'tension-warn': '張力過高！' }[e.type];
    if (e.type === 'snap' && game.type === 'herbs') note = '根斷了';
    else if (say !== undefined && say !== '') note = say;
    if (!reduced && ['bite', 'snap', 'strike', 'crack', 'flee', 'thud'].includes(e.type)) shake = 0.25;
    if (e.type === 'success' || e.type === 'fail') { renderActions(true); o.onDone?.(game.result(), game); }
  });

  const btn = (text, fn, host = acts) => { const b = doc.createElement('button'); b.textContent = text; b.onclick = () => { fn(); renderActions(true); }; host.appendChild(b); return b; };
  const hold = doc.createElement('button'); hold.className = 'mg-hold'; hold.textContent = o.labels?.hold || '按住';
  holdRow.appendChild(hold);
  btn(o.labels?.skip || '自動完成', () => game.autoComplete('normal'), holdRow).className = 'mg-skip';
  const down = (e) => { e.preventDefault(); if (!game.done) { game.press(); hold.classList.add('on'); } };
  const up = (e) => { e?.preventDefault?.(); if (!game.done && game.state.holding !== false) game.release(); hold.classList.remove('on'); };
  hold.addEventListener('pointerdown', down); hold.addEventListener('pointerup', up); hold.addEventListener('pointercancel', up); hold.addEventListener('pointerleave', up);
  hold.addEventListener('contextmenu', (e) => e.preventDefault()); // 手機長按不跳選單
  hold.addEventListener('click', (e) => e.preventDefault()); // 按鈕的 click（含 Enter/空白）不當作一次按壓
  // 鍵盤：Space／Enter 按下＝按住、放開＝放開；Enter 在其他按鈕上時保留原本的點擊
  const onKey = (e) => {
    if (e.code !== 'Space' && e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
    if (e.code !== 'Space' && e.target?.tagName === 'BUTTON' && e.target !== hold) return;
    if (e.repeat) { e.preventDefault(); return; }
    if (e.type === 'keydown') down(e); else up(e);
  };
  const onBlur = () => up();
  win.addEventListener('keydown', onKey); win.addEventListener('keyup', onKey); win.addEventListener('blur', onBlur);

  // 畫面點擊：某些階段為選位置，其餘當作按住
  const tapMode = () => (game.type === 'herbs' && (game.phase === 'find' || game.phase === 'extract'))
    || (game.type === 'mining' && game.phase === 'survey') || (game.type === 'bugs' && game.phase === 'swing');
  const toLocal = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  cv.addEventListener('pointerdown', (e) => {
    const p = toLocal(e);
    if (!tapMode()) return down(e);
    e.preventDefault();
    const st = game.state;
    if (game.type === 'herbs' && game.phase === 'find') {
      const best = st.plants.map((pl) => ({ pl, d: Math.hypot(pl.x - p.x, pl.y - p.y) })).sort((a, b) => a.d - b.d)[0];
      // 觸控沒有滑過，第一下先撥開草叢，同一株再點一下才採
      scene.pointer.touch = e.pointerType !== 'mouse';
      if (best && best.d < 0.12) {
        if (scene.pointer.touch && scene.pointer.tap !== best.pl.i) { scene.pointer.tap = best.pl.i; scene.onEvent({ type: 'part' }); }
        else { scene.pointer.tap = best.pl.i; game.choose({ plant: best.pl.i }); }
      }
    } else if (game.type === 'herbs') {
      game.choose({ angle: Math.atan2(p.x - 0.5, (0.55 - p.y) * H / W) * 180 / Math.PI }); game.press(); hold.classList.add('on');
    } else if (game.type === 'mining') {
      const tap = (Math.atan2(p.x - 0.5, -(p.y - 0.5 - 14 / H) * H / W) * 180 / Math.PI + 360) % 360;
      scene.pointer.tapAngle = tap; game.choose({ tap });
    } else { scene.pointer.netX = p.x; scene.pointer.netY = p.y; scene.onEvent({ type: 'net' }); game.choose({ x: p.x, y: p.y }); }
    renderActions(true);
  });
  cv.addEventListener('pointermove', (e) => {
    const p = toLocal(e); scene.pointer.x = p.x; scene.pointer.y = p.y;
    if (game.type === 'herbs' && game.phase === 'extract' && e.buttons) game.choose({ angle: Math.atan2(p.x - 0.5, (0.55 - p.y) * H / W) * 180 / Math.PI });
  });
  cv.addEventListener('pointerleave', () => { scene.pointer.x = -1; scene.pointer.y = -1; });
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  function actionsFor(st) {
    const L = [];
    if (game.done) return L;
    if (game.type === 'herbs' && game.phase === 'tool') for (const [k, t] of [['dig', '挖根'], ['cut', '剪莖'], ['pinch', '摘花']]) L.push([t, () => game.choose({ tool: k })]);
    if (game.type === 'alchemy') {
      if (game.phase === 'grind') L.push(['下一樣', () => game.choose({ next: true })]);
      if (game.phase === 'brew') {
        for (const id of st.recipe.order) if (!st.added.includes(id)) L.push([`投入 ${o.names?.[id] || id}`, () => game.choose({ add: id })]);
        if (st.added.length === st.recipe.order.length) L.push(['↻ 順時針', () => game.choose({ stir: 'cw' })], ['↺ 逆時針', () => game.choose({ stir: 'ccw' })]);
        L.push(['出鍋', () => game.choose({ decant: true })]);
      }
    }
    if (game.type === 'smithing') {
      if (game.phase === 'heat') L.push(['出爐', () => game.choose({ pull: true })]);
      if (game.phase === 'hammer') { for (const sp of st.spots) L.push([(sp === st.spot ? '● ' : '') + sp, () => game.choose({ spot: sp })]); L.push(['回爐', () => game.choose({ reheat: true })]); }
      if (game.phase === 'quench') L.push(['淬火', () => game.choose({ quench: true })]);
    }
    if (game.type === 'cooking' && st.step && ['add', 'flip', 'cover', 'serve'].includes(st.step.do)) {
      const t = { add: `加入${st.step.item || ''}`, flip: '翻面', cover: '加蓋', serve: '起鍋' }[st.step.do];
      L.push([t, () => game.choose({ [st.step.do]: st.step.do === 'add' ? (st.step.item || true) : true })]);
    }
    if (game.type === 'woodcutting') {
      if (game.phase === 'read') L.push(['← 倒向左', () => game.choose({ side: -1 })], ['倒向右 →', () => game.choose({ side: 1 })]);
      if (game.phase === 'notch') L.push(['缺口完成', () => game.choose({ next: true })]);
      if (game.phase === 'fall') L.push(['退開！', () => game.choose({ retreat: true })]);
    }
    if (game.type === 'mining' && game.phase === 'survey') L.push(['直接下鎬', () => game.choose({ strike: true })]);
    return L;
  }
  function renderActions(force) {
    const st = game.state; const L = actionsFor(st);
    const key = game.phase + '|' + L.map((x) => x[0]).join(',');
    if (!force && key === actKey) return; actKey = key;
    acts.textContent = '';
    for (const [t, fn] of L) btn(t, fn);
    hold.disabled = game.done; hold.textContent = holdLabel();
  }
  const holdLabel = () => ({ fishing: { ready: '按住蓄力', cast: '放開拋出', wait: '揚竿', bite: '揚竿！', fight: '按住收線' }[game.phase],
    herbs: { clear: '按住撥土', extract: '按住施力' }[game.phase], alchemy: { grind: '按住研磨', brew: '按住加火' }[game.phase], mining: '按住舉鎬，放開下鎬',
    smithing: { heat: '按住鼓風', hammer: '短按輕敲／長按重敲' }[game.phase], cooking: game.phase === 'chop' ? '切' : '按住加火', bugs: '按住靠近', woodcutting: { notch: '按住舉斧，放開砍', back: '按住鋸，放手停' }[game.phase] }[game.type] || '按住');

  // ---------- 繪圖 ----------
  let ui = 1; // 直式手機畫面窄，放大文字與條
  const bar = (x, y, w, h, v, zone, label, danger) => {
    h *= ui;
    ctx.strokeStyle = FG; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    if (zone) { ctx.fillStyle = OK; ctx.globalAlpha = 0.45; ctx.fillRect(x + w * zone[0], y, w * (zone[1] - zone[0]), h); ctx.globalAlpha = 1; }
    if (danger !== undefined) { // 危險區畫斜線
      ctx.save(); ctx.beginPath(); ctx.rect(x + w * danger, y, w * (1 - danger), h); ctx.clip(); ctx.strokeStyle = BAD;
      for (let k = -h; k < w; k += 8) { ctx.beginPath(); ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); ctx.stroke(); } ctx.restore();
    }
    ctx.fillStyle = FG; ctx.fillRect(x + w * Math.min(1, Math.max(0, v)) - 2, y - 4, 4, h + 8);
    if (label) { ctx.font = `${Math.round(14 * ui)}px system-ui`; ctx.fillText(label, x, y - 6, Math.max(w, W - x - 8)); }
  };
  const text = (t, x, y, size = 16, c = FG) => { ctx.fillStyle = c; ctx.font = `${Math.round(size * ui)}px system-ui`; ctx.fillText(t, x, y, Math.max(40, W - x - 8)); };
  const prop = (n, x, y, s) => { if (img[n]) ctx.drawImage(img[n], x - s / 2, y - s / 2, s, s); return !!img[n]; };
  scene = createScenes({ ctx, W, H, img, icon, asset, byUrl, reduced, o, game, bar, text, prop });

  const draw = {
    woodcutting(st) {
      ctx.fillStyle = '#3b5a2e'; ctx.fillRect(0, H * 0.82, W, H * 0.18);
      const ang = st.fall ? st.fall.dir * Math.min(90, st.fall.t * st.fall.t * 30) : st.sway;
      const bx = W / 2, by = H * 0.82, a = ang * Math.PI / 180;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(a);
      ctx.fillStyle = '#7a5532'; ctx.fillRect(-14, -170, 28, 170);
      ctx.fillStyle = '#2f6b3a'; ctx.beginPath(); ctx.moveTo(0, -270); ctx.lineTo(-70, -120); ctx.lineTo(70, -120); ctx.fill();
      if (st.side) { ctx.fillStyle = '#e9d3a8'; ctx.beginPath(); ctx.moveTo(st.side * 14, -40); ctx.lineTo(st.side * (14 - 28 * st.notch), -30); ctx.lineTo(st.side * 14, -20); ctx.fill();
        if (st.back > 0) { ctx.strokeStyle = '#e9d3a8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-st.side * 14, -34); ctx.lineTo(-st.side * (14 - 28 * st.back), -34); ctx.stroke(); } }
      ctx.restore();
      text(`傾向 ${st.lean > 0 ? '右' : '左'} ${Math.abs(st.lean)}°`, 30, 40);
      if (game.phase === 'notch') { bar(30, 60, 220, 14, st.power, st.powerBand, '力道', st.powerBand[1]); bar(30, 100, 220, 12, st.notch / 0.6, st.notchBand.map((x) => x / 0.6), '缺口深度', st.notchBand[1] / 0.6); }
      if (game.phase === 'back') bar(30, 60, 220, 14, 1 - st.hinge, [0.8, 0.95], `鉸鏈剩 ${Math.round(st.hinge * 100)}%`, 0.95);
    },
  };

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (cv.clientWidth) ui = Math.min(1.7, Math.max(1, 560 / cv.clientWidth));
    game.step(dt);
    const st = game.state;
    ctx.save();
    const ins = insetTransform(W, H, o.insetTop); if (ins.y) { ctx.fillStyle = '#0a101c'; ctx.fillRect(0, 0, W, H); ctx.translate(ins.x, ins.y); ctx.scale(ins.s, ins.s); }
    if (shake > 0) { shake -= dt; ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6); }
    ctx.clearRect(0, 0, W, H);
    if (img[BG[game.type]]) { ctx.globalAlpha = scene.has(game.type) ? 1 : 0.55; ctx.drawImage(img[BG[game.type]], 0, 0, W, H); ctx.globalAlpha = 1; }
    if (!scene.has(game.type) || scene.draw(st, dt) === false) draw[game.type]?.(st);
    const res = game.result();
    if (res.status === 'success' || res.status === 'skipped') { const ic = icon(res.item); if (ic) { ctx.fillStyle = 'rgba(4,10,20,.6)'; ctx.beginPath(); ctx.arc(W - 64, 64, 54, 0, 7); ctx.fill(); ctx.drawImage(ic, W - 112, 16, 96, 96); } } // 成品圖示放右上，不擋場景
    text(PHASE[game.phase] || game.phase, W - 120, H - 16, 20, game.phase === 'bite' ? BAD : FG);
    // A large result banner over the picture once the game ends, so success and failure read at a glance.
    if (res.status === 'success' || res.status === 'skipped' || res.status === 'fail') {
      const good = res.status !== 'fail', big = Math.round(Math.min(W, H) / 7);
      ctx.fillStyle = 'rgba(4,10,20,.55)'; ctx.fillRect(0, H / 2 - big, W, big * 2);
      ctx.font = `bold ${big}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, big / 10); ctx.strokeStyle = 'rgba(0,0,0,.8)';
      const label = good ? '成功！' : '失敗';
      ctx.strokeText(label, W / 2, H / 2); ctx.fillStyle = good ? '#ffd76a' : '#ff7a6a'; ctx.fillText(label, W / 2, H / 2);
      ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
    const r = game.result();
    const hint = game.hints()[0] || '';
    msg.textContent = r.status === 'playing' ? [note, hint].filter(Boolean).join('　／　')
      : `${r.status === 'success' || r.status === 'skipped' ? '成功' : '失敗'}　${r.name || ''}${r.size ? ` ${r.size}cm` : ''}${r.quality ? `　品質：${QUALITY[r.quality]}` : ''}${r.reason ? `（${r.reason}）` : ''}`;
    renderActions(false);
    raf = win.requestAnimationFrame(frame);
  }
  renderActions(true);
  raf = win.requestAnimationFrame(frame);
  return { el, destroy() { win.cancelAnimationFrame(raf); unsub(); win.removeEventListener('keydown', onKey); win.removeEventListener('keyup', onKey); win.removeEventListener('blur', onBlur); el.remove(); } };
}
