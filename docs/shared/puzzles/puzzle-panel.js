// 解謎面板（可選）：以大按鈕呈現 puzzles.js 的四種遊戲。外觀用 CSS 變數調整，不含樓層資料。
// mountPuzzlePanel(parent, game, { onDone, labels }) → { el, refresh(), destroy() }

const CSS = `
.pz-panel{--pz-bg:rgba(10,16,28,.92);--pz-fg:#e8f1ff;--pz-accent:#f2b84b;--pz-on:#7fd3ff;--pz-tap:56px;
background:var(--pz-bg);color:var(--pz-fg);padding:12px;border-radius:10px;font:16px/1.4 sans-serif;max-width:420px}
.pz-panel button{min-width:var(--pz-tap);min-height:var(--pz-tap);margin:3px;font-size:20px;border-radius:8px;
border:2px solid var(--pz-accent);background:transparent;color:var(--pz-fg);touch-action:manipulation}
.pz-panel button.on{background:var(--pz-on);color:#000}
.pz-panel .pz-msg{min-height:1.4em;margin:6px 0}
.pz-panel .pz-bar{position:relative;height:24px;border:2px solid var(--pz-accent);margin:8px 0}
.pz-panel .pz-zone{position:absolute;top:0;bottom:0;background:var(--pz-on);opacity:.5}
.pz-panel .pz-ptr{position:absolute;top:-4px;bottom:-4px;width:4px;background:var(--pz-fg)}`;

export function mountPuzzlePanel(parent, game, { onDone, labels = {} } = {}) {
  const doc = parent.ownerDocument;
  if (!doc.getElementById('pz-style')) {
    const s = doc.createElement('style'); s.id = 'pz-style'; s.textContent = CSS; doc.head.appendChild(s);
  }
  const el = doc.createElement('div'); el.className = 'pz-panel';
  const msg = doc.createElement('div'); msg.className = 'pz-msg';
  const body = doc.createElement('div');
  const tools = doc.createElement('div');
  el.append(body, msg, tools); parent.appendChild(el);
  const btn = (text, fn, host = body) => { const b = doc.createElement('button'); b.textContent = text; b.onclick = fn; host.appendChild(b); return b; };
  let buf = '', raf = 0, note = '';
  const finish = () => { const r = game.result(); if (r.done && onDone) onDone(r, game); };
  const say = (t) => { msg.textContent = t; };
  // 回饋訊息（錯誤、✕、提示）存在 note，refresh() 重畫後接在狀態列後面，不會被覆寫。
  const act = (fn) => () => { note = fn() || ''; refresh(); finish(); };
  const hintText = (r) => {
    if (!r.ok) return r.reason;
    if (game.type === 'bulls-cows') return `第 ${r.pos + 1} 位是 ${r.digit}`;
    if (game.type === 'lights-out') return `試試第 ${r.y + 1} 列第 ${r.x + 1} 格`;
    if (game.type === 'sequence') return `下一個是 ${r.symbol}`;
    if (game.type === 'timing-bar') return `目標區 ${Math.round(r.from * 100)}%～${Math.round(r.to * 100)}%`;
    if (game.type === 'lockpick') return `角度約 ${r.angle}°，${r.from.toFixed(1)}～${r.to.toFixed(1)} 秒`;
    return '';
  };

  function refresh() {
    body.textContent = ''; tools.textContent = '';
    const st = game.state;
    const opts = game.opts;
    let line = '';
    if (game.type === 'bulls-cows') {
      line = `${buf.padEnd(opts.length, '_')}  ${st.history.map((h) => `${h.guess} ${h.a}A${h.b}B`).join(' / ')}`;
      for (const d of '1234567890') btn(d, () => { if (buf.length < st.secret.length) buf += d; note = ''; refresh(); });
      btn('⌫', () => { buf = buf.slice(0, -1); note = ''; refresh(); });
      btn(labels.ok || 'OK', act(() => { const r = game.input(buf); if (r.ok) { buf = ''; return ''; } return r.reason; }));
    } else if (game.type === 'lights-out') {
      for (let y = 0; y < st.size; y += 1) {
        for (let x = 0; x < st.size; x += 1) {
          const b = btn('', act(() => { game.input(x, y); }));
          if (st.grid[y * st.size + x]) b.classList.add('on');
        }
        body.appendChild(doc.createElement('br'));
      }
    } else if (game.type === 'sequence') {
      line = `${st.step} / ${st.seq.length}`;
      for (const s of opts.symbols) btn(s, act(() => { const r = game.input(s); return r.ok && !r.correct ? '✕' : ''; }));
    } else if (game.type === 'timing-bar') {
      const bar = doc.createElement('div'); bar.className = 'pz-bar';
      const zone = doc.createElement('div'); zone.className = 'pz-zone';
      const z = opts.zone;
      zone.style.left = `${(st.target - z) * 100}%`; zone.style.width = `${z * 200}%`;
      const ptr = doc.createElement('div'); ptr.className = 'pz-ptr';
      bar.append(zone, ptr); body.appendChild(bar);
      btn(labels.stop || '■', act(() => { const r = game.input(); return r.ok ? r.quality : r.reason; }));
      cancelAnimationFrame(raf);
      // 結束後停在最後一次按下的位置，不再跟著即時指針跑。
      const loop = () => {
        const playing = game.state.status === 'playing';
        const last = st.tries[st.tries.length - 1];
        ptr.style.left = `${(playing || !last ? game.pointer() : last.pos) * 100}%`;
        if (playing) raf = requestAnimationFrame(loop);
      };
      loop();
    }
    say([line, note].filter(Boolean).join('  '));
    if (game.canHint()) btn(labels.hint || '?', () => { note = hintText(game.hint()); refresh(); }, tools);
    if (game.canSkip()) btn(labels.skip || '»', act(() => { game.skip(); }), tools);
  }
  refresh();
  return { el, refresh, destroy() { cancelAnimationFrame(raf); el.remove(); } };
}
