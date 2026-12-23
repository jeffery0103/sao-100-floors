// 面板的擬真場景（釣魚、採藥、煉金、採礦、鍛打、料理、捕蟲、伐木）：只負責畫面與粒子，不改規則。
// panel.js 內部使用；畫面座標固定 640×360。所有動態都以 reduced（減少動態）收斂成靜態。

import { GLOW } from './smithing.js';

const OK = '#3d9df2', BAD = '#f28c28', FG = '#eef4ff';
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;

export function createScenes({ ctx, W, H, img, icon, asset, byUrl = () => null, reduced, o, game, bar, text, prop }) {
  let T = 0;
  const fx = [];
  const add = (p) => { if (!reduced || p.keep) fx.push({ vx: 0, vy: 0, g: 0, r: 3, c: FG, kind: 'dot', ...p, max: p.life }); };
  const burst = (x, y, n, c, sp = 120, kind = 'dot', g = 300, life = 0.6) => {
    for (let i = 0; i < n; i += 1) { const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.6); add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.5, g, life: life * (0.6 + Math.random() * 0.6), c, kind, r: 1.5 + Math.random() * 2.5 }); }
  };
  const ring = (x, y, r0, c = 'rgba(255,255,255,.7)', life = 1.2, flat = 0.32) => add({ x, y, r: r0, grow: 40, life, c, kind: 'ring', flat });
  const pointer = { x: -1, y: -1, tap: null };
  const nameOf = (id) => o.names?.[id] || id;
  const hud = (h = 112) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(4,10,20,.62)'); g.addColorStop(1, 'rgba(4,10,20,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, h); };

  // ---------- 釣魚 ----------
  const F = { cast: null, lat: 0, side: 1, snapped: false, landed: false, ringIn: 0, wakeIn: 0, float: null, shown: 0 };
  const water = (d, lat = 0) => { const k = clamp(d / 22); return { x: 250 + k * 330 + lat * (1 - k * 0.45), y: 305 - k * 180, s: 1 - k * 0.5 }; };
  const BUTT = { x: 36, y: 352 };
  const rodTip = (phi) => ({ x: BUTT.x + Math.sin(phi) * 200, y: BUTT.y - Math.cos(phi) * 200 });

  function drawBank() {
    ctx.save();
    const g = ctx.createLinearGradient(0, 240, 0, H); g.addColorStop(0, '#3f5d2c'); g.addColorStop(1, '#2a2416');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 262); ctx.quadraticCurveTo(70, 238, 140, 280); ctx.quadraticCurveTo(190, 312, 236, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6f9a45'; ctx.lineWidth = 2;
    for (let i = 0; i < 16; i += 1) { const x = 6 + i * 12, y = 262 + Math.abs(Math.sin(i * 1.7)) * 26 + (i > 10 ? (i - 10) * 6 : 0); const sw = reduced ? 0 : Math.sin(T * 1.6 + i) * 3; ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.quadraticCurveTo(x + 2, y - 6, x + 4 + sw, y - 16 - (i % 3) * 5); ctx.stroke(); }
    ctx.restore();
  }
  function drawRod(phi, bend, toward) {
    const tip0 = rodTip(phi);
    const tip = { x: tip0.x + toward.x * bend * 55, y: tip0.y + toward.y * bend * 55 + bend * 25 };
    const mid = { x: lerp(BUTT.x, tip0.x, 0.55), y: lerp(BUTT.y, tip0.y, 0.55) };
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(BUTT.x, BUTT.y); ctx.lineTo(lerp(BUTT.x, tip0.x, 0.25), lerp(BUTT.y, tip0.y, 0.25)); ctx.stroke();
    ctx.strokeStyle = '#c99a5b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(BUTT.x, BUTT.y); ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y); ctx.stroke();
    ctx.fillStyle = '#d8d8d8'; ctx.beginPath(); ctx.arc(lerp(BUTT.x, tip0.x, 0.2) + 6, lerp(BUTT.y, tip0.y, 0.2), 6, 0, 7); ctx.fill(); // 捲線器
    ctx.restore();
    return tip;
  }
  function drawLine(a, b, sag, t, jitter) {
    ctx.save();
    ctx.strokeStyle = t > 0.85 ? BAD : t > 0.55 ? OK : 'rgba(238,244,255,.85)'; ctx.lineWidth = 1.2 + t * 2;
    if (t > 0.85) ctx.setLineDash([10, 3]); // 危險時線改虛線，色盲也看得出
    const jx = jitter ? (Math.random() - 0.5) * 3 : 0;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + jx, Math.max(a.y, b.y) + sag, b.x, b.y); ctx.stroke(); ctx.restore();
  }
  function drawFloat(x, y, s, sink) {
    const sz = 34 * s;
    ctx.save();
    ctx.beginPath(); ctx.rect(x - sz, y - sz * 2, sz * 2, sz * 2 + 2); ctx.clip(); // 水面以下不畫
    const yy = y - sz * 0.35 + sink * sz * 0.7;
    if (!prop('bobber', x, yy, sz)) { ctx.fillStyle = '#e0453a'; ctx.beginPath(); ctx.arc(x, yy, sz * 0.25, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, yy, sz * 0.25, 0, Math.PI); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y + 1, sz * 0.32, sz * 0.1, 0, 0, 7); ctx.stroke();
  }
  function fishing(st, dt) {
    const ph = game.phase;
    drawBank();
    const t = st.maxTension ? st.tension / st.maxTension : 0;
    // 魚往側邊拉：依動作決定偏移，猛衝與逃竄會換邊
    const latGoal = ph === 'fight' ? F.side * ({ rest: 15, swim: 55, run: 110, dart: 150 }[st.mode] ?? 40) + (reduced ? 0 : Math.sin(T * 1.3) * 18) : 0;
    F.lat += (latGoal - F.lat) * clamp(dt * (st.mode === 'dart' ? 3 : 1.2));
    let phi = 0.5, bend = 0;
    if (ph === 'cast') phi = 0.5 - st.power * 1.25;
    else if (ph !== 'ready') phi = 0.95;
    const fp = water(st.distance, F.lat);
    let floatPos = { x: fp.x, y: fp.y, s: fp.s };
    if (ph === 'fight') bend = clamp(t * 1.1);
    const toward = (() => { const tip = rodTip(phi); const dx = fp.x - tip.x, dy = fp.y - tip.y, L = Math.hypot(dx, dy) || 1; return { x: dx / L, y: dy / L }; })();
    // 拋出動畫
    if (F.cast) {
      F.cast.t += dt; const k = clamp(F.cast.t / F.cast.dur);
      const a = F.cast.from, b = water(F.cast.d);
      floatPos = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) - Math.sin(k * Math.PI) * 120, s: lerp(1, b.s, k) };
      if (k >= 1) { F.cast = null; ring(b.x, b.y, 4, 'rgba(255,255,255,.85)', 1.3); ring(b.x, b.y, 2, 'rgba(255,255,255,.6)', 1.8); burst(b.x, b.y, 10, 'rgba(220,240,255,.9)', 90); }
    }
    const tip = drawRod(phi, bend, toward);
    if (ph === 'cast' && st.arc) { // 預覽弧線與落點
      const land = water(st.aimDistance);
      ctx.save(); ctx.strokeStyle = 'rgba(238,244,255,.55)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i <= 16; i += 1) { const k = i / 16; const x = lerp(tip.x, land.x, k), y = lerp(tip.y, land.y, k) - Math.sin(k * Math.PI) * 120 * Math.max(0.3, st.power); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = OK; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(land.x, land.y, 18 * land.s, 6 * land.s, 0, 0, 7); ctx.stroke(); ctx.restore();
    }
    const inWater = ph !== 'ready' && ph !== 'cast' && !F.cast && !F.landed;
    if (ph === 'fight' || (game.done && F.shown)) { // 水下魚影，朝拉的方向
      const dir = Math.atan2(4, F.side * (st.mode === 'rest' ? 0.3 : 1));
      if (!F.landed && !F.snapped) {
        ctx.save(); ctx.globalAlpha = 0.55; ctx.translate(fp.x + F.side * 10, fp.y + 16 * fp.s); ctx.rotate(dir - Math.PI / 2);
        if (!prop('fish-shadow', 0, 0, 90 * fp.s)) { ctx.fillStyle = '#0b2232'; ctx.beginPath(); ctx.ellipse(0, 0, 34 * fp.s, 12 * fp.s, 0, 0, 7); ctx.fill(); }
        ctx.restore();
      }
      F.shown = 1;
    }
    if (F.snapped) { // 斷線：線從竿尖垂下，浮標漂走
      ctx.strokeStyle = 'rgba(238,244,255,.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.quadraticCurveTo(tip.x + 30, tip.y + 60, tip.x + 10 + Math.sin(T * 2) * 6, tip.y + 110); ctx.stroke();
      drawFloat(fp.x + 30 + T * 2 % 40, fp.y, fp.s, 0);
    } else if (ph !== 'ready' && ph !== 'cast') {
      let sink = 0;
      if (inWater) {
        if (ph === 'bite') sink = 1;
        else if (ph === 'wait') sink = clamp(st.bobber * 2.5) * 0.6 + (reduced ? 0 : Math.sin(T * 2.3) * 0.08);
        else if (ph === 'fight') sink = 0.5 + t * 0.5;
        F.ringIn -= dt;
        if (F.ringIn <= 0 && ph === 'wait') { ring(fp.x, fp.y, 6 * fp.s, 'rgba(255,255,255,.45)', 1.6); F.ringIn = 1.8; }
        if (ph === 'fight') {
          F.wakeIn -= dt;
          if (F.wakeIn <= 0 && (st.mode === 'dart' || st.mode === 'run')) { burst(fp.x + F.side * 14, fp.y, 4, 'rgba(225,245,255,.9)', 70, 'dot', 260, 0.45); ring(fp.x, fp.y, 6, 'rgba(255,255,255,.5)', 0.8); F.wakeIn = 0.18; }
          else if (F.wakeIn <= 0) { ring(fp.x, fp.y, 5, 'rgba(255,255,255,.35)', 0.9); F.wakeIn = 0.6; }
        }
      }
      const sag = ph === 'fight' ? (1 - t) * 40 : F.cast ? 0 : 26;
      drawLine(tip, floatPos, sag, ph === 'fight' ? t : 0, ph === 'fight' && t > 0.8 && !reduced);
      if (!F.landed) drawFloat(floatPos.x, floatPos.y, floatPos.s, sink);
      if (ph === 'bite') text('！', floatPos.x - 6, floatPos.y - 34, 30, BAD);
    }
    hud(ph === 'fight' ? 120 : 76);
    if (ph === 'ready') text('按住蓄力，放手拋竿', 40, 52, 18);
    if (ph === 'cast') bar(40, 40, 240, 16, st.power, null, `拋竿距離 ${st.aimDistance.toFixed(1)} m`);
    if (ph === 'wait' || ph === 'bite') text(`浮標距離 ${st.distance.toFixed(1)} m`, 40, 40, 15);
    if (ph === 'fight') {
      bar(40, 40, 300, 18, st.tension / (st.maxTension * 1.15), [0.2, 0.74], `線張力 ${Math.round(t * 100)}%${t > 0.85 ? '　危險！放線' : ''}`, 0.74);
      bar(40, 92, 300, 10, st.stamina, null, `魚的體力 ${Math.round(st.stamina * 100)}%`);
      text(`${st.distance.toFixed(1)} m　${{ rest: '魚在休息 → 收線', swim: '游動中', dart: `猛衝向${F.side > 0 ? '右' : '左'}！`, run: `往${F.side > 0 ? '右' : '左'}逃竄` }[st.mode] || ''}`, 360, 54, 16, st.mode === 'dart' ? BAD : FG);
    }
  }

  // ---------- 採藥 ----------
  const Hb = { part: [], wrong: {}, clods: 0, base: { x: W / 2, y: H * 0.55 } };
  function grassTuft(X, Y, part, seed, n = 9) {
    ctx.save(); ctx.lineCap = 'round';
    for (let k = 0; k < n; k += 1) {
      const off = (k - (n - 1) / 2) * 7, h = 38 + ((seed * 31 + k * 17) % 18), side = off === 0 ? 1 : Math.sign(off);
      const sway = reduced ? 0 : Math.sin(T * 1.8 + seed + k) * 3;
      const lean = side * part * 30 + off * 0.3 + sway;
      ctx.strokeStyle = k % 2 ? '#5f8f3a' : '#7bab4a'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(X + off, Y + 26); ctx.quadraticCurveTo(X + off + lean * 0.4, Y + 26 - h * 0.6, X + off + lean + side * part * 12, Y + 26 - h); ctx.stroke();
    }
    ctx.restore();
  }
  function leafGlyph(X, Y, variant, k0 = 1) { // 田間向量葉形：0 正確（橫鉤）、1 相似（斜勾）、2 雜草
    ctx.strokeStyle = variant === 2 ? '#7a9' : '#9d6'; ctx.lineWidth = 3 * k0;
    for (let k = -2; k <= 2; k += 1) { ctx.beginPath(); ctx.moveTo(X, Y + 20 * k0); const tx = X + k * 9 * k0, ty = Y + (-18 + Math.abs(k) * 3) * k0; ctx.lineTo(tx, ty); if (variant === 0) ctx.lineTo(tx + 7 * k0, ty); else if (variant === 1) ctx.lineTo(tx + 3 * k0, ty + 7 * k0); ctx.stroke(); }
  }
  // 正確株與相似株的圖：兩張都有才在田間用圖，否則兩者都畫向量葉形（只有一張圖會洩漏答案）
  const herbPics = (h) => {
    const a = icon(h.id) || byUrl(h.art), b = icon(`${h.id}_lookalike`) || byUrl(h.lookalikeArt);
    return a && b ? [a, b] : null;
  };
  function herbs(st, dt) {
    const ph = game.phase;
    const pics = st.plants ? herbPics(st.herb) : null;
    if (st.plants) {
      st.plants.forEach((p, i) => {
        const X = p.x * W, Y = p.y * H;
        const near = pointer.x >= 0 ? clamp(1 - Math.hypot(pointer.x - p.x, (pointer.y - p.y) * H / W) / 0.09) : 0;
        Hb.part[i] = lerp(Hb.part[i] || 0, Math.max(near, pointer.tap === i ? 1 : 0), clamp(dt * 8));
        const part = Hb.part[i];
        const ic = p.variant === 2 || !pics ? null : pics[p.variant];
        ctx.fillStyle = 'rgba(40,25,10,.35)'; ctx.beginPath(); ctx.ellipse(X, Y + 26, 30, 8, 0, 0, 7); ctx.fill();
        if (ic) ctx.drawImage(ic, X - 32, Y - 40, 64, 64);
        else { // 雜草或無圖：向量葉形
          leafGlyph(X, Y, p.variant);
        }
        grassTuft(X, Y, part, i * 7 + 3, 9);
        if (Hb.wrong[i]) { ctx.strokeStyle = BAD; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(X - 14, Y - 26); ctx.lineTo(X + 14, Y + 2); ctx.moveTo(X + 14, Y - 26); ctx.lineTo(X - 14, Y + 2); ctx.stroke(); }
      });
      // 圖鑑卡：對照葉形
      hud(60); text(pointer.touch ? '點一下撥開草叢，同一株再點一下採下' : '撥開草叢，找出和圖鑑相同的葉形', 92, 30, 16);
      const cx = 6, cy = 44; ctx.fillStyle = 'rgba(244,233,200,.92)'; ctx.fillRect(cx, cy, 74, 98); ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 2; ctx.strokeRect(cx, cy, 74, 98);
      // 卡片永遠和田間正確株一致：田間用圖就放同一張圖；田間畫向量就畫同一個葉形，有插圖時另放小圖
      const art = icon(st.herb.id) || byUrl(st.herb.art);
      if (pics) ctx.drawImage(pics[0], cx + 7, cy + 18, 60, 60);
      else if (art) { ctx.drawImage(art, cx + 20, cy + 17, 34, 34); leafGlyph(cx + 37, cy + 68, 0, 0.55); }
      else leafGlyph(cx + 37, cy + 56, 0, 0.9);
      text('圖鑑', cx + 5, cy + 15, 12, '#4a3518'); text(st.herb.name.slice(0, 5), cx + 5, cy + 92, 13, '#2a1d0c');
    } else {
      const B = Hb.base;
      if (ph === 'clear' || ph === 'tool') {
        const X = W / 2, Y = H * 0.5;
        ctx.fillStyle = 'rgba(40,25,10,.4)'; ctx.beginPath(); ctx.ellipse(X, Y + 40, 120, 34, 0, 0, 7); ctx.fill();
        // 根頭（土撥開後露出）
        ctx.fillStyle = '#d9c39a'; ctx.beginPath(); ctx.ellipse(X, Y + 36, 22, 12, 0, 0, 7); ctx.fill();
        for (let k = 0; k < Math.round(st.scuff * 10 || 0); k += 1) { ctx.strokeStyle = BAD; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X - 14 + k * 3, Y + 30); ctx.lineTo(X - 10 + k * 3, Y + 42); ctx.stroke(); }
        // 覆土，隨撥土變薄
        ctx.fillStyle = `rgba(104,70,40,${0.15 + 0.85 * st.soil})`; ctx.beginPath(); ctx.ellipse(X, Y + 36, 40 + 70 * st.soil, 16 + 20 * st.soil, 0, 0, 7); ctx.fill();
        const ic = (icon(st.herb.id) || byUrl(st.herb.art)); if (ic) ctx.drawImage(ic, X - 60, Y - 110, 120, 120); else grassTuft(X, Y - 20, 0, 1, 5);
        if (st.holding && ph === 'clear' && st.soil > 0) { Hb.clods -= dt; if (Hb.clods <= 0) { burst(X + (Math.random() - 0.5) * 60, Y + 36, 3, '#7a5230', 140, 'chip', 500, 0.7); Hb.clods = 0.06; } }
        hud(70);
        if (ph === 'clear') bar(40, 40, 260, 14, 1 - st.soil, [0.9, 1], `撥土 ${Math.round((1 - st.soil) * 100)}%　土清乾淨就放手`, 1);
        else text('根頭露出來了，選擇適合的工具', 40, 44, 17);
      } else {
        // 側面剖面：土層裡的根
        const g = ctx.createLinearGradient(0, B.y, 0, H); g.addColorStop(0, '#6b4628'); g.addColorStop(1, '#2f1e10');
        ctx.fillStyle = g; ctx.fillRect(0, B.y, W, H - B.y);
        ctx.fillStyle = '#4f7a2e'; ctx.fillRect(0, B.y - 6, W, 8);
        for (let k = 0; k < 18; k += 1) { ctx.fillStyle = 'rgba(160,140,120,.5)'; ctx.beginPath(); ctx.ellipse((k * 97) % W, B.y + 30 + (k * 53) % (H - B.y - 30), 5, 3, 0, 0, 7); ctx.fill(); }
        const ic = (icon(st.herb.id) || byUrl(st.herb.art)); if (ic) ctx.drawImage(ic, B.x - 50, B.y - 98, 100, 100);
        st.branches.forEach((br, i) => {
          const a = br.angle * Math.PI / 180, L = 120 + i * 18; const dx = -Math.sin(a), dy = Math.cos(a);
          const cur = st.branch && i === st.branch.index;
          const strain = cur ? clamp((st.pressure - (st.band[1] - 0.12)) / 0.12) : 0;
          const wig = cur && !reduced ? Math.sin(T * 40) * strain * 3 : 0;
          const end = { x: B.x + dx * L, y: B.y + dy * L };
          // 已鬆開的部分：周圍土變暗（空隙）
          if (br.progress > 0 && !br.snapped) { ctx.strokeStyle = 'rgba(20,10,4,.55)'; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(B.x + dx * L * br.progress, B.y + dy * L * br.progress); ctx.stroke(); }
          ctx.lineCap = 'round';
          if (br.snapped) {
            ctx.strokeStyle = '#d9c39a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(B.x + dx * L * 0.45, B.y + dy * L * 0.45); ctx.stroke();
            ctx.strokeStyle = 'rgba(217,195,154,.55)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(B.x + dx * L * 0.55, B.y + dy * L * 0.55); ctx.lineTo(end.x, end.y); ctx.stroke();
            ctx.strokeStyle = BAD; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(B.x + dx * L * 0.5 - 6, B.y + dy * L * 0.5 - 6); ctx.lineTo(B.x + dx * L * 0.5 + 6, B.y + dy * L * 0.5 + 6); ctx.stroke();
          } else {
            for (let s = 0; s < 3; s += 1) { // 由粗到細的主根
              const k0 = s / 3, k1 = (s + 1) / 3; ctx.strokeStyle = k1 <= br.progress + 0.01 ? '#f3e2bb' : '#cdb183'; ctx.lineWidth = 8 - s * 2.4;
              ctx.beginPath(); ctx.moveTo(B.x + dx * L * k0 + wig, B.y + dy * L * k0); ctx.lineTo(B.x + dx * L * k1 - wig, B.y + dy * L * k1); ctx.stroke();
            }
            ctx.strokeStyle = '#b89a6a'; ctx.lineWidth = 1.5; // 鬚根
            for (let s = 1; s <= 3; s += 1) { const px = B.x + dx * L * s / 4, py = B.y + dy * L * s / 4; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dy * 14 * (s % 2 ? 1 : -1), py - dx * 14 * (s % 2 ? 1 : -1) + 6); ctx.stroke(); }
            if (cur) { ctx.strokeStyle = strain > 0.3 ? BAD : FG; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(end.x, end.y, 10, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
          }
        });
        if (ph === 'extract' && st.branch) {
          const br = st.branches[st.branch.index]; const mis = Math.abs(st.pullAngle - br.angle);
          const a = st.pullAngle * Math.PI / 180, len = 50 + st.pressure * 90; const aligned = mis <= 20;
          ctx.strokeStyle = aligned ? OK : BAD; ctx.lineWidth = 5; ctx.lineCap = 'round';
          const ex = B.x + Math.sin(a) * len, ey = B.y - Math.cos(a) * len;
          ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.beginPath(); ctx.arc(ex, ey, 9, 0, 7); ctx.fillStyle = aligned ? OK : BAD; ctx.fill();
          text(aligned ? '順著根向' : '方向偏了，拖曳對準', ex + 12, ey, 14, aligned ? OK : BAD);
        }
        hud(80);
        if (ph === 'extract') bar(40, 40, 260, 18, st.pressure, st.band, `施力　根 ${st.branch ? st.branch.index + 1 : '-'} / ${st.branches.length}　完整 ${Math.round(st.intact * 100)}%`, st.band[1]);
      }
    }
    text(`${st.herb.name}　${st.herb.feature || ''}`, 20, H - 16, 15);
  }

  // ---------- 煉金 ----------
  const A = { pestle: 0, pestleGoal: 0, color: null, stir: 0, stirGoal: 0, drops: [], bubbleIn: 0 };
  function cauldron(X, Y, c, st) {
    // 火
    const heat = clamp((st.temp - 15) / 70);
    for (let k = 0; k < 7; k += 1) {
      const fl = reduced ? 1 : 0.75 + Math.random() * 0.5; const h = (14 + heat * 46 + (st.holding ? 14 : 0)) * fl;
      const x = X - 60 + k * 20; ctx.fillStyle = `rgba(255,${120 + k * 12},40,.85)`; ctx.beginPath(); ctx.moveTo(x - 9, Y + 92); ctx.quadraticCurveTo(x, Y + 92 - h * 1.3, x + 9, Y + 92); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,150,.8)'; ctx.beginPath(); ctx.moveTo(x - 4, Y + 92); ctx.quadraticCurveTo(x, Y + 92 - h * 0.7, x + 4, Y + 92); ctx.fill();
    }
    ctx.fillStyle = '#2a1a12'; ctx.fillRect(X - 80, Y + 90, 160, 10);
    // 鍋身
    const g = ctx.createLinearGradient(X - 120, 0, X + 120, 0); g.addColorStop(0, '#1d1d22'); g.addColorStop(0.45, '#4a4a55'); g.addColorStop(1, '#16161a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(X - 118, Y - 10); ctx.bezierCurveTo(X - 125, Y + 95, X + 125, Y + 95, X + 118, Y - 10); ctx.closePath(); ctx.fill();
    // 液面
    ctx.fillStyle = rgb(c); ctx.beginPath(); ctx.ellipse(X, Y - 10, 108, 30, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.ellipse(X, Y - 10, 108, 30, 0, 0, 7); ctx.clip();
    ctx.strokeStyle = rgb(c.map((v) => Math.min(255, v + 60)), 0.7); ctx.lineWidth = 3;
    for (let k = 0; k < 3; k += 1) { const r = 25 + k * 26; const a0 = A.stir * (1 + k * 0.2) + k * 2; ctx.beginPath(); ctx.ellipse(X, Y - 10, r, r * 0.28, 0, a0, a0 + 1.8); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = '#5a5a66'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(X, Y - 10, 114, 32, 0, 0, 7); ctx.stroke();
    // 攪拌棒
    const sx = X + Math.cos(A.stir) * 60, sy = Y - 10 + Math.sin(A.stir) * 16;
    ctx.strokeStyle = '#a77a4a'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 30, sy - 110); ctx.stroke();
    // 冒泡
    A.bubbleIn -= 1 / 60;
    if (A.bubbleIn <= 0 && st.bubbles > 0.05) { add({ x: X + (Math.random() - 0.5) * 170, y: Y - 10 + (Math.random() - 0.5) * 30, vy: -20, life: 0.6, c: rgb(c.map((v) => Math.min(255, v + 80)), 0.9), kind: 'bubble', r: 3 + st.bubbles * 5 }); A.bubbleIn = 0.35 / (0.3 + st.bubbles); }
    if (st.temp > st.band[1] + 8) { ctx.fillStyle = rgb([240, 230, 210], 0.6); for (let k = 0; k < 6; k += 1) { ctx.beginPath(); ctx.arc(X - 90 + k * 36, Y - 34 + Math.sin(T * 5 + k) * 3, 14, 0, 7); ctx.fill(); } }
  }
  function alchemy(st, dt) {
    const tgt = o.targetColor || null;
    hud(118);
    if (st.grinding) {
      A.pestle = lerp(A.pestle, A.pestleGoal, clamp(dt * 10));
      const X = W / 2, Y = H * 0.62, f = st.grinding.fineness;
      const jolt = reduced ? 0 : Math.sin((A.pestleGoal - A.pestle) * 6) * (A.pestleGoal - A.pestle) * 4; // 每研一下缽身晃動
      const hasArt = prop('mortar', X + jolt, Y, 230);
      if (!hasArt) { ctx.fillStyle = '#7a7a72'; ctx.beginPath(); ctx.ellipse(X, Y, 110, 60, 0, 0, Math.PI); ctx.fill(); }
      const ic = icon(st.grinding.id);
      ctx.fillStyle = 'rgba(190,200,140,.9)'; ctx.beginPath(); ctx.ellipse(X, Y - 18, 24 + f * 50, 6 + f * 12, 0, 0, 7); ctx.fill(); // 粉堆
      if (ic) { const s = 80 * (1 - f * 0.7); ctx.globalAlpha = 1 - f * 0.6; ctx.drawImage(ic, X - s / 2, Y - 30 - s / 2, s, s); ctx.globalAlpha = 1; }
      // 沒有缽的圖時才畫向量杵（圖裡已有杵）
      const a = A.pestle;
      if (!hasArt) { const px = X + Math.cos(a) * 34, py = Y - 22 + Math.sin(a) * 10;
      ctx.strokeStyle = '#8b8b84'; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 70, py - 110); ctx.stroke();
      ctx.strokeStyle = '#a9a9a1'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(px + 6, py - 8); ctx.lineTo(px + 66, py - 104); ctx.stroke();
      }
      bar(40, 40, 260, 16, f, [st.grinding.target - 0.08, st.grinding.target + 0.08], `研磨 ${nameOf(st.grinding.id)}　細度 ${Math.round(f * 100)}%（目標 ${Math.round(st.grinding.target * 100)}%）`);
    } else {
      const c = st.color; A.color = A.color ? A.color.map((v, i) => lerp(v, c[i], clamp(dt * 2.5))) : c.slice();
      A.stir = lerp(A.stir, A.stirGoal, clamp(dt * 4)); if (!reduced) A.stirGoal += (A.stirGoal > A.stir ? 0.004 : -0.004);
      const X = W / 2, Y = H * 0.6;
      cauldron(X, Y, A.color, st);
      for (const d of A.drops) { d.t += dt; const k = clamp(d.t / 0.5); const ic = icon(d.id); const y = lerp(130, Y - 14, k * k); if (ic && k < 1) ctx.drawImage(ic, X - 20 + d.dx, y - 20, 40, 40); if (k >= 1 && !d.splashed) { d.splashed = true; burst(X + d.dx, Y - 14, 12, rgb(A.color), 120); ring(X + d.dx, Y - 12, 6, rgb(A.color.map((v) => Math.min(255, v + 60))), 0.7); } }
      while (A.drops.length && A.drops[0].t > 1) A.drops.shift();
      // 溫度計
      const tx = W - 46, ty = 130, th = 170, lo = 10, hi = 90, f = (v) => clamp((v - lo) / (hi - lo));
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(tx - 10, ty - 6, 20, th + 12);
      ctx.fillStyle = rgb([61, 157, 242], 0.5); ctx.fillRect(tx - 8, ty + th * (1 - f(st.band[1])), 16, th * (f(st.band[1]) - f(st.band[0])));
      ctx.fillStyle = st.temp > st.band[1] ? BAD : '#e85a4f'; ctx.fillRect(tx - 3, ty + th * (1 - f(st.temp)), 6, th * f(st.temp));
      ctx.beginPath(); ctx.arc(tx, ty + th + 8, 9, 0, 7); ctx.fill();
      text(`${st.temp.toFixed(0)}°C`, tx - 22, ty - 12, 14);
      // 投料順序
      const names = st.recipe.orderNames || st.recipe.order.map(nameOf);
      st.recipe.order.forEach((id, i) => {
        const x = 30 + i * 70, y = 14; const done = st.added.includes(id); const ic = icon(id);
        ctx.globalAlpha = done ? 0.4 : 1; if (ic) ctx.drawImage(ic, x, y, 44, 44); else { ctx.fillStyle = '#556'; ctx.fillRect(x, y, 44, 44); }
        ctx.globalAlpha = 1; text(`${i + 1}`, x - 2, y + 12, 13, '#f2b84b'); text(names[i].slice(0, 4), x, y + 60, 12);
        if (done) text('✓', x + 28, y + 40, 20, OK);
      });
      // 顏色對照
      const sx = 30, sy = 92;
      ctx.fillStyle = rgb(A.color); ctx.fillRect(sx, sy, 46, 26); text('現在', sx, sy + 42, 12);
      if (tgt) {
        ctx.fillStyle = rgb(tgt); ctx.fillRect(sx + 56, sy, 46, 26); text('目標色', sx + 56, sy + 42, 12);
        const d = Math.hypot(...tgt.map((v, i) => v - st.color[i])); const near = clamp(1 - d / 160);
        bar(sx + 116, sy + 8, 120, 10, near, [0.85, 1], `接近 ${Math.round(near * 100)}%`);
      }
      text(`攪拌 ↻${st.stirs.cw} ↺${st.stirs.ccw}　目標 ${st.recipe.stir.dir === 'cw' ? '↻' : '↺'}${st.recipe.stir.turns}`, 30, 160, 14);
    }
  }

  // ---------- 採礦 ----------
  const M = { chips: [], raise: 0, swing: 0, split: 0, R: 110 };
  const rockR = (th) => M.R * (1 + 0.08 * Math.sin(3 * th + 1) + 0.05 * Math.sin(7 * th + 2) + 0.03 * Math.sin(13 * th));
  const crackPts = (deg, seed, R) => { const a = (deg - 90) * Math.PI / 180; const pts = []; for (let k = 0; k <= 6; k += 1) { const r = lerp(R * 1.02, R * 0.3, k / 6); const j = k && k < 6 ? Math.sin(seed * 9.1 + k * 2.3) * 0.12 : 0; pts.push([Math.cos(a + j) * r, Math.sin(a + j) * r]); } return pts; };
  function mining(st, dt) {
    const cx = W / 2, cy = H / 2 + 14, rot = st.rotation * Math.PI / 180;
    M.raise = lerp(M.raise, st.power, clamp(dt * 12)); M.swing = Math.max(0, M.swing - dt * 5);
    const split = game.result().status === 'success' ? (M.split = Math.min(1, M.split + dt * 2)) : 0;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, cy + M.R + 6, M.R * 1.1, 16, 0, 0, 7); ctx.fill();
    for (const half of split ? [-1, 1] : [0]) {
      ctx.save(); ctx.translate(cx + half * split * 30, cy + split * 6); ctx.rotate(rot + half * split * 0.15);
      if (half) { ctx.beginPath(); ctx.rect(half < 0 ? -200 : 0, -200, 200, 400); ctx.clip(); }
      ctx.beginPath(); for (let k = 0; k <= 48; k += 1) { const th = k / 48 * Math.PI * 2, r = rockR(th); k ? ctx.lineTo(Math.cos(th) * r, Math.sin(th) * r) : ctx.moveTo(r, 0); } ctx.closePath();
      const g = ctx.createRadialGradient(-30, -40, 10, 0, 0, M.R * 1.1); g.addColorStop(0, '#8d8f99'); g.addColorStop(0.6, '#5d606c'); g.addColorStop(1, '#3a3c46');
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#2a2b33'; ctx.lineWidth = 3; ctx.stroke();
      for (let k = 0; k < 14; k += 1) { const th = k * 2.39, r = M.R * (0.2 + (k * 0.37 % 0.7)); ctx.fillStyle = k % 3 ? 'rgba(210,150,90,.7)' : 'rgba(120,230,220,.7)'; ctx.beginPath(); ctx.arc(Math.cos(th) * r, Math.sin(th) * r, 2 + k % 3, 0, 7); ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; for (let k = 0; k < 5; k += 1) { ctx.beginPath(); ctx.moveTo(Math.cos(k * 1.3) * 30, Math.sin(k * 1.3) * 30); ctx.lineTo(Math.cos(k * 1.3 + 0.4) * M.R * 0.9, Math.sin(k * 1.3 + 0.4) * M.R * 0.9); ctx.stroke(); }
      for (const ch of M.chips) { const r = rockR(ch.a); ctx.fillStyle = '#25262d'; ctx.beginPath(); ctx.moveTo(Math.cos(ch.a - 0.12) * r, Math.sin(ch.a - 0.12) * r); ctx.lineTo(Math.cos(ch.a) * r * 0.82, Math.sin(ch.a) * r * 0.82); ctx.lineTo(Math.cos(ch.a + 0.12) * r, Math.sin(ch.a + 0.12) * r); ctx.fill(); }
      ctx.restore();
    }
    // 已探出的礦脈裂縫（螢幕角度）
    st.cracks.forEach((c, i) => {
      if (!c.found || split) return;
      const pts = crackPts(c.angle, i + 1, M.R);
      const aligned = Math.abs(((c.angle % 360) + 540) % 360 - 180) >= 180 - st.tolerance;
      ctx.save(); ctx.translate(cx, cy); ctx.lineJoin = 'round';
      ctx.strokeStyle = aligned ? 'rgba(61,157,242,.45)' : 'rgba(120,230,220,.3)'; ctx.lineWidth = 12 + st.progress * 8; ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 2 + st.progress * 5; ctx.stroke();
      ctx.strokeStyle = aligned ? OK : '#7fe6dc'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    });
    const onSeam = st.cracks.some((c) => c.found && Math.abs(((c.angle % 360) + 540) % 360 - 180) >= 180 - st.tolerance);
    // 下鎬點
    const topY = cy - rockR(-Math.PI / 2 - rot) - 4;
    ctx.fillStyle = onSeam ? OK : FG; ctx.beginPath(); ctx.moveTo(cx - 10, topY - 18); ctx.lineTo(cx + 10, topY - 18); ctx.lineTo(cx, topY); ctx.fill();
    if (onSeam && !game.done) text('對準裂縫', cx + 16, topY - 6, 15, OK);
    // 鎬：舉高 = 力道
    if (!split) {
      const ang = -0.35 - M.raise * 1.1 + M.swing * 1.2; const pv = { x: cx + 120, y: topY - 20 };
      ctx.save(); ctx.translate(pv.x, pv.y); ctx.rotate(ang);
      if (!prop('pickaxe', -60, -10, 110)) { ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-100, 0); ctx.stroke(); }
      ctx.restore();
    }
    hud(70); bar(40, 40, 240, 14, st.power, st.powerBand, `力道（硬度 ${Math.round(st.ore.hardness * 100)}）`, st.powerBand[1]);
    text(`純度 ${Math.round(st.purity * 100)}%　進度 ${Math.round(st.progress * 100)}%`, 320, 52, 16);
    if (game.phase === 'survey') text('點岩石邊緣輕敲，清脆聲 = 裂縫', 20, H - 16, 15);
  }

  // ---------- 共用：子資料夾圖 ----------
  const pic = (path, x, y, w, { rot = 0, alpha = 1, flip = false, sy = 1 } = {}) => {
    const im = asset?.(path); if (!im) return false;
    const h = w * im.height / im.width;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(flip ? -1 : 1, sy);
    ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore(); return true;
  };
  const bg = (path) => { const im = asset?.(path); if (im) ctx.drawImage(im, 0, 0, W, H); return !!im; };

  // ---------- 鍛打 ----------
  const FIRE = [0, 650, 750, 850, 950, 1050, 1150];
  const BILLET = [[0, 'billet-dark'], [800, 'billet-red'], [1000, 'billet-hot']];
  const S = { swing: 0, spark: 0, sparkAt: null, cracks: [], quench: null, warm: 0 };
  function billet(x, y, w, temp, rot = 0) {
    let i = 0; while (i < BILLET.length - 1 && temp >= BILLET[i + 1][0]) i += 1;
    ctx.save();
    if (temp < 650) ctx.filter = `brightness(${(0.45 + 0.55 * temp / 650).toFixed(2)}) saturate(${(0.2 + 0.8 * temp / 650).toFixed(2)})`;
    const ok = pic(`smithing/${BILLET[i][1]}`, x, y, w, { rot });
    const nx = BILLET[i + 1]; // 接近下一階時淡入，降溫時跟著淡出（變暗）
    if (nx) { const a = clamp((temp - (nx[0] - 120)) / 120); if (a > 0) pic(`smithing/${nx[1]}`, x, y, w, { rot, alpha: a }); }
    ctx.restore();
    if (!ok) { ctx.fillStyle = rgb(glowRgb(temp)); ctx.fillRect(x - w / 2, y - w * 0.12, w, w * 0.24); }
  }
  const glowRgb = (t) => { const g = [...GLOW].reverse().find((x) => t >= x.t); return g ? g.rgb : [60, 55, 55]; };
  function glowScale(st) { // 六色火色溫標
    const x0 = 30, y0 = 18, sw = 62;
    GLOW.forEach((g, i) => {
      ctx.fillStyle = rgb(g.rgb); ctx.fillRect(x0 + i * sw, y0, sw - 4, 16);
      if (g.name === st.recipe.glow) { ctx.strokeStyle = FG; ctx.lineWidth = 3; ctx.strokeRect(x0 + i * sw - 2, y0 - 2, sw, 20); }
      text(g.name, x0 + i * sw + 4, y0 + 34, 12);
    });
    const k = clamp((st.temp - 600) / 650); ctx.fillStyle = FG; ctx.beginPath(); ctx.moveTo(x0 + k * sw * 6, y0 + 18); ctx.lineTo(x0 + k * sw * 6 - 7, y0 + 30); ctx.lineTo(x0 + k * sw * 6 + 7, y0 + 30); ctx.fill();
    text(`${st.temp}°C　${st.glow}`, x0 + sw * 6 + 10, y0 + 15, 16, st.glow === st.recipe.glow ? OK : FG);
  }
  function smithing(st, dt) {
    const ph = game.phase, X = W / 2;
    S.swing = Math.max(0, S.swing - dt * 5); S.spark = Math.max(0, S.spark - dt * 4);
    const fire = (x, y, w, t) => { const f = FIRE.filter((v) => t >= v).pop(); const pulse = st.holding && ph === 'heat' && !reduced ? 1 + Math.sin(T * 20) * 0.03 : 1; pic(`smithing/fire-${String(f).padStart(3, '0')}`, x, y, w * pulse); };
    hud(96); glowScale(st);
    if (ph === 'heat') {
      fire(X, H * 0.66, 280, st.temp);
      billet(X, H * 0.55, 180, st.temp);
      pic('smithing/tongs', X + 150, H * 0.5, 160, { rot: -0.9 });
      if (st.holding && !reduced && Math.random() < 0.5) add({ x: X + (Math.random() - 0.5) * 160, y: H * 0.6, vx: (Math.random() - 0.5) * 30, vy: -80 - Math.random() * 80, life: 0.8, c: '#ffb347', r: 1.5 });
      text(st.glow === st.recipe.glow ? '火色到了，出爐！' : `按住鼓風，燒到「${st.recipe.glow}」`, 30, 82, 16, st.glow === st.recipe.glow ? OK : FG);
    } else if (ph === 'hammer' || (game.done && !S.quench)) {
      fire(80, H * 0.76, 130, Math.max(650, st.temp));
      pic('smithing/anvil', X, H * 0.72, 320);
      const by = H * 0.53; billet(X - 10, by, 190, st.temp);
      for (const c of S.cracks) { ctx.strokeStyle = BAD; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(c - 4, by - 10); ctx.lineTo(c + 3, by); ctx.lineTo(c - 2, by + 10); ctx.stroke(); }
      const sx = (sp) => X - 10 + (st.spots.length > 1 ? (st.spots.indexOf(sp) / (st.spots.length - 1) - 0.5) * 140 : 0);
      st.spots.forEach((sp) => { const want = st.next?.spot === sp; ctx.strokeStyle = want ? OK : 'rgba(238,244,255,.5)'; ctx.lineWidth = want ? 3 : 1.5; ctx.setLineDash(want ? [] : [4, 4]); ctx.beginPath(); ctx.arc(sx(sp), by, 16, 0, 7); ctx.stroke(); ctx.setLineDash([]); text(sp + (sp === st.spot ? ' ●' : ''), sx(sp) - 18, by + 40, 13, sp === st.spot ? OK : FG); });
      // 錘子：按住舉高，放開揮下
      const hx = sx(st.spot) + 40, lift = st.charge * 90 * (1 - S.swing);
      pic('smithing/hammer', hx, by - 55 - lift * 0.6, 110, { rot: -0.2 - st.charge * 0.7 * (1 - S.swing) + S.swing * 0.4 });
      if (S.spark > 0 && S.sparkAt !== null) pic('smithing/sparks', S.sparkAt, by - 10, 110 * (1.2 - S.spark * 0.2), { alpha: S.spark });
      if (st.temp < st.work[0]) text('鐵坯變暗了 → 回爐', 30, 82, 16, BAD);
      else if (st.next) text(`下一擊：${st.next.spot}・${st.next.force === 'heavy' ? '重（長按）' : '輕（短按）'}　${st.done + 1}/${st.total}`, 30, 82, 16);
    } else {
      pic('smithing/trough', X, H * 0.74, 340);
      if (S.quench) {
        S.quench.t += dt; const q = S.quench.t;
        if (q < 0.35) billet(X, lerp(H * 0.45, H * 0.68, q / 0.35), 170, st.temp);
        pic('smithing/steam', X, H * 0.55 - q * 50, 150 + q * 60, { alpha: clamp(1.4 - q * 0.6) });
        if (q < 1.2 && Math.random() < 0.4) ring(X + (Math.random() - 0.5) * 160, H * 0.68, 4, 'rgba(255,255,255,.6)', 0.6);
      } else {
        billet(X, H * 0.45 + (reduced ? 0 : Math.sin(T * 2) * 2), 170, st.temp);
        pic('smithing/tongs', X + 130, H * 0.4, 160, { rot: -0.9 });
        const inQ = st.temp >= st.quenchBand[0] && st.temp <= st.quenchBand[1];
        text(`淬火區 ${st.quenchBand[0]}–${st.quenchBand[1]}°C${inQ ? '　現在入水！' : ''}`, 30, 82, 16, inQ ? OK : FG);
      }
    }
  }

  // ---------- 料理 ----------
  const C = { knife: 0, toss: 0, tossIn: 0, lidOn: false, lid: 0, drop: null, plate: 0 };
  function cooking(st, dt) {
    const plan = st.plan || [], pot = st.dish.vessel ? st.dish.vessel === 'pot' : plan.includes('cover'), X = W / 2, ph = game.phase;
    C.knife = Math.max(0, C.knife - dt * 6); C.toss = Math.max(0, C.toss - dt * 1.8);
    const res = game.result(); const plated = res.status === 'success' || res.status === 'skipped';
    hud(110);
    if (ph === 'chop') {
      pic('cooking/board', X, H * 0.66, 360);
      const k = st.chops / (st.step.count || 4);
      const food = k < 0.34 ? 'chop-whole' : k < 0.99 ? 'chop-half' : 'chop-done';
      pic(`cooking/${food}`, X - 30, H * 0.6, 170);
      pic('cooking/knife', X + 110, H * 0.5 + (C.knife > 0 ? 30 : -10), 150, { rot: C.knife > 0 ? 0.1 : -0.35 });
      text(`切塊 ${st.chops}/${st.step.count || 4}　等速連點`, 30, 40, 16);
    } else {
      if (plated) C.plate = Math.min(1, C.plate + dt * 1.6);
      const vx = X - C.plate * 150, va = 1 - C.plate * 0.6;
      // 火：大小依火力，三檔圖
      const heat = st.heat;
      if (heat > 0.03 && !plated) { const f = heat < 0.4 ? 'heat-low' : heat < 0.65 ? 'heat-mid' : 'heat-high'; const fl = reduced ? 1 : 1 + Math.sin(T * 17) * 0.05; pic(`cooking/${f}`, vx, H * 0.9 - heat * 18, (60 + heat * 100) * fl); }
      // 翻炒：按住大火時偶爾小翻
      if (!pot && st.holding && heat > 0.5 && !reduced) { C.tossIn -= dt; if (C.tossIn <= 0) { C.toss = Math.max(C.toss, 0.5); C.tossIn = 1.1; } }
      const has = C.added || st.doneness > 0.05;
      if (pot) {
        const lidY = H * 0.4 - (1 - C.lid) * 60;
        C.lid = C.lidOn ? Math.min(1, C.lid + dt * 3) : 0;
        pic(`cooking/${has ? 'pot-stew' : 'pot'}`, vx, H * 0.55, 230, { alpha: va });
        if (C.lidOn) { const jig = heat > 0.4 && !reduced ? Math.sin(T * 30) * heat * 2 : 0; pic('cooking/lid', vx + jig, lidY, 205, { alpha: va }); if (heat > 0.35 && Math.random() < heat * 0.3) add({ x: vx + 110, y: lidY + 6, vx: 20, vy: -40, life: 1.2, c: 'rgba(240,240,240,.5)', r: 6 + Math.random() * 6 }); }
        else if (heat > 0.3 && Math.random() < heat * 0.4) add({ x: vx + (Math.random() - 0.5) * 160, y: H * 0.52, vy: -15, life: 0.5, c: 'rgba(255,240,200,.8)', kind: 'bubble', r: 3 });
      } else {
        const t = C.toss, up = Math.sin(t * Math.PI) * 40;
        pic(`cooking/${t > 0 ? 'pan-flip' : has ? 'pan-fry' : 'pan'}`, vx, H * 0.56 - up, 300, { rot: -t * 0.25, alpha: va });
        if (heat > 0.4 && has && Math.random() < 0.3) add({ x: vx + (Math.random() - 0.5) * 140, y: H * 0.55, vx: (Math.random() - 0.5) * 60, vy: -90, g: 200, life: 0.4, c: '#ffe2a8', r: 1.5 });
      }
      if (C.drop) { C.drop.t += dt; const k = clamp(C.drop.t / 0.45); pic('cooking/chop-done', vx, lerp(H * 0.2, H * 0.55, k * k), 110, { alpha: 1 - k * 0.5 }); if (k >= 1) { burst(vx, H * 0.55, 10, '#ffcf8a', 120); C.drop = null; } }
      if (st.burn > 0.05 && !plated) add({ x: vx + (Math.random() - 0.5) * 120, y: H * 0.5, vx: 10, vy: -50, life: 1.4, c: `rgba(50,45,40,${0.3 + st.burn * 0.5})`, r: 8 });
      if (plated) { // 擺盤
        const px = lerp(W + 120, X + 90, C.plate);
        pic(`cooking/${pot ? 'soup' : 'plate'}`, px, H * 0.62, 250);
        if (Math.random() < 0.15) add({ x: px + (Math.random() - 0.5) * 60, y: H * 0.5, vx: 4, vy: -30, life: 1.5, c: 'rgba(255,255,255,.35)', r: 7 });
      }
      bar(40, 40, 260, 16, st.heat, st.band, '火力', st.band[1] + 0.1);
      const at = st.step?.at; bar(40, 88, 260, 12, st.doneness / 1.2, at !== undefined ? [(at - st.window) / 1.2, (at + st.window) / 1.2] : null, `熟度 ${Math.round(st.doneness * 100)}%`, 1 / 1.2);
      if (st.step) text(`步驟 ${st.step.index + 1}/${st.steps}：${{ heat: '控火', add: '加料', flip: '翻面', cover: '加蓋', serve: '起鍋' }[st.step.do] || ''}${st.step.do === 'heat' ? `（${{ low: '小火', mid: '中火', high: '大火' }[st.step.band]} ${st.inBand.toFixed(1)}/${st.step.secs}s）` : ''}`, 320, 54, 16);
    }
  }

  // ---------- 捕蟲 ----------
  const LOOKS = ['blue', 'orange', 'dragonfly', 'moth'];
  const HOME = { flowers: [[0.18, 0.7], [0.82, 0.74], [0.6, 0.86]], grass: [[0.15, 0.78], [0.86, 0.7], [0.5, 0.9]], trunk: [[0.12, 0.42], [0.2, 0.72], [0.85, 0.8]] };
  const B = { others: null, last: null, face: 1, net: null };
  const hashId = (id) => [...String(id)].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  function bugs(st, dt) {
    const look = st.bug.look || LOOKS[hashId(st.bug.id) % 4];
    const place = st.bug.scene || { blue: 'flowers', orange: 'flowers', dragonfly: 'grass', moth: 'trunk' }[look];
    bg(`bugs/${place}`);
    if (!B.others) B.others = LOOKS.filter((l) => l !== look).map((l, i) => ({ look: l, home: HOME[place][i], x: HOME[place][i][0], y: HOME[place][i][1], mode: 'rest', t: 0, vx: 0, vy: 0 }));
    const startle = st.alert > 0.55;
    for (const b of B.others) { // 其他三隻：停著，被驚動就飛走，過一陣子回來
      if (b.mode === 'rest' && startle) { b.mode = 'fly'; b.vx = (b.x < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.2); b.vy = -0.35 - Math.random() * 0.2; b.t = 0; }
      if (b.mode === 'fly') { b.x += b.vx * dt; b.y += b.vy * dt; b.t += dt; if (b.y < -0.2 || b.x < -0.2 || b.x > 1.2) { b.mode = 'gone'; b.t = 0; } }
      if (b.mode === 'gone') { b.t += dt; if (b.t > 4 && !startle) { b.mode = 'back'; b.x = b.home[0] + (b.home[0] < 0.5 ? -0.4 : 0.4); b.y = -0.1; } }
      if (b.mode === 'back') { b.x = lerp(b.x, b.home[0], clamp(dt * 1.5)); b.y = lerp(b.y, b.home[1], clamp(dt * 1.5)); if (Math.hypot(b.x - b.home[0], b.y - b.home[1]) < 0.01) b.mode = 'rest'; }
      if (b.mode !== 'gone') {
        const fly = b.mode !== 'rest';
        const flap = fly && !reduced ? 0.6 + 0.4 * Math.abs(Math.sin(T * 28 + b.home[0] * 9)) : 1;
        pic(`bugs/${b.look}-${fly ? 'fly' : 'rest'}`, b.x * W, b.y * H, 52, { sy: flap, flip: b.vx < 0 });
      }
    }
    // 目標蟲
    const X = st.pos.x * W, Y = st.pos.y * H;
    if (B.last) { const dx = st.pos.x - B.last.x; if (Math.abs(dx) > 0.0005) B.face = dx > 0 ? 1 : -1; }
    B.last = { ...st.pos };
    const res = game.result();
    const caught = res.status === 'success';
    if (!caught) {
      const flap = !st.resting && !reduced ? 0.55 + 0.45 * Math.abs(Math.sin(T * 30)) : 1;
      if (!pic(`bugs/${look}-${st.resting ? 'rest' : 'fly'}`, X, Y, st.resting ? 70 : 76, { sy: flap, flip: B.face < 0 })) { ctx.fillStyle = BAD; ctx.beginPath(); ctx.arc(X, Y, 10, 0, 7); ctx.fill(); }
      if (st.alert > 0.6) text('！', X - 6, Y - 40, 26, BAD);
    }
    if (game.phase === 'swing' && !game.done) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, st.radius * W, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    // 網：靠近時變大；點擊播放三格揮網
    if (B.net) {
      B.net.t += dt; const t = B.net.t, nx = B.net.x * W, ny = B.net.y * H;
      const frame = t < 0.08 ? 'net-ready' : t < 0.18 ? 'net-swing' : 'net-down';
      pic(`bugs/${frame}`, nx + (frame === 'net-down' ? 30 : 60), ny + (frame === 'net-down' ? 10 : 50), frame === 'net-down' ? 150 : 170);
      if (t > 0.9 && !caught) B.net = null;
    } else if (!caught) {
      const k = 1 - st.distance;
      pic('bugs/net-ready', lerp(W - 50, W - 120, k), lerp(H - 30, H - 100, k), 110 + k * 70);
    }
    hud(64);
    bar(40, 30, 200, 12, 1 - st.distance, [0.75, 1], '距離');
    bar(300, 30, 200, 12, st.alert, null, st.alert > 0.6 ? '警覺　快停下！' : '警覺', 0.7);
    text(`${st.bug.name}${st.resting ? '　停著' : '　移動中'}`, 20, H - 16, 15, st.resting ? OK : FG);
  }

  // ---------- 伐木 ----------
  // 樹圖為 960×540 整張疊圖，根部在 (480,443)，切口高度約 y=400；EDGE 為切口高度的樹幹左右緣。
  const EDGE = { tree_01: [476, 505], tree_02: [453, 476], tree_03: [455, 511], tree_04: [476, 495] };
  const ART_LEAN = { tree_01: 14, tree_02: -20, tree_03: 4, tree_04: -8 }; // 圖中樹幹的實際傾角
  const ART_TOP = { tree_01: 67, tree_02: 87, tree_03: 57, tree_04: 58 };     // 樹冠頂 y
  // 放大樹：以根為中心最多 1.6 倍，但樹冠不超出畫面；根往倒向的反側移，倒下時整棵留在畫面內
  const woodView = (st) => { const id = st.tree.id, s = Math.min(1.6, (Wd.rootY - 10) / (443 - (ART_TOP[id] ?? 60))); return { s, rx: 480 - (st.target || 1) * 190 }; };
  const woodPt = (st, x, y) => { const v = woodView(st), k = W / 960; return { x: ((x - 480) * v.s + v.rx) * k, y: ((y - 443) * v.s + Wd.rootY) * k }; };
  const Wd = { axe: 0, dust: false, fallen: false, creak: 0, rootY: 470 };
  function woodcutting(st, dt) {
    const id = st.tree.id, base = asset?.(`woodcutting/${id}`);
    if (!base) return false;                       // 沒圖的樹由 panel 畫向量版
    const k = W / 960, CUT = 400, ROOT = { x: 480, y: 443 };
    const [L, R] = EDGE[id] || [466, 494], wid = R - L, ph = game.phase;
    const side = st.side || 0, mine = side === st.target; // 疊圖畫在目標側；選另一側時改畫向量切口
    Wd.axe = Math.max(0, Wd.axe - dt * 5); Wd.creak = Math.max(0, Wd.creak - dt);
    const fallT = st.fall ? st.fall.t : 0, dir = st.fall ? st.fall.dir : 0;
    ctx.save(); ctx.scale(k, k);
    const view = woodView(st); ctx.translate(view.rx, Wd.rootY); ctx.scale(view.s, view.s); ctx.translate(-480, -443);
    const sway = reduced ? 0 : (st.sway - st.lean * 0.3) * 0.6;
    const tilt = ph === 'back' && st.hinge < 0.3 ? side * (0.3 - st.hinge) * 10 : 0; // 鉸鏈變薄，樹開始往缺口側點頭
    // 倒下：切口以上的同一張樹圖繞鉸鏈轉到貼地（含圖本身傾角），樹樁與切口留在原地
    const lean0 = ART_LEAN[id] ?? st.lean;
    const fallA = dir ? (dir * 95 - lean0) * Math.min(1, (fallT / 2) ** 2) : 0;
    const hingeX = side > 0 ? R - wid * st.notch : L + wid * st.notch;
    const drawTree = (extra) => {
      const ang = (sway + tilt + fallA) * Math.PI / 180;
      // 切口以下（樹樁）不動
      ctx.save(); ctx.beginPath(); ctx.rect(0, CUT + 2, 960, 540); ctx.clip(); ctx.drawImage(base, 0, 0, 960, 540); ctx.restore();
      // 切口以上繞鉸鏈轉
      ctx.save();
      const px = side ? hingeX : ROOT.x; ctx.translate(px, CUT); ctx.rotate(ang); ctx.translate(-px, -CUT);
      ctx.beginPath(); ctx.rect(0, -400, 960, CUT + 402); ctx.clip(); // 在樹的座標系裁切，轉動後整棵上半部都在
      ctx.drawImage(base, 0, 0, 960, 540); extra?.(); ctx.restore();
    };
    const cuts = () => {
      if (!side) return;
      // 缺口：從倒向側往內加深
      const nd = wid * st.notch, ne = side > 0 ? R : L;
      const ov = asset(`woodcutting/${id}_notch`);
      if (mine && ov) { ctx.save(); ctx.beginPath(); ctx.rect(side > 0 ? ne - nd - 1 : ne - 20, CUT - 25, nd + 21, 60); ctx.clip(); ctx.drawImage(ov, 0, 0, 960, 540); ctx.restore(); }
      else if (nd > 0.5) { ctx.fillStyle = '#e9cf9a'; ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ne, CUT - nd * 0.8); ctx.lineTo(ne - side * nd, CUT); ctx.lineTo(ne, CUT + 4); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      // 背面鋸口
      if (st.back > 0) {
        const bd = wid * st.back, be = side > 0 ? L : R, sv = asset(`woodcutting/${id}_saw`);
        if (mine && sv) { ctx.save(); ctx.beginPath(); ctx.rect(side > 0 ? be - 20 : be - bd, CUT - 20, bd + 20, 40); ctx.clip(); ctx.drawImage(sv, 0, 0, 960, 540); ctx.restore(); }
        ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(be, CUT - 6); ctx.lineTo(be + side * bd, CUT - 6); ctx.stroke();
        if (st.back > 0.12) { ctx.fillStyle = '#f2c94c'; ctx.strokeStyle = '#7a5a10'; ctx.beginPath(); ctx.moveTo(be - side * 14, CUT - 11); ctx.lineTo(be + side * 6, CUT - 6); ctx.lineTo(be - side * 14, CUT - 1); ctx.closePath(); ctx.fill(); ctx.stroke(); } // 楔子
      }
      // 鉸鏈（缺口尖到鋸口之間）：藍＝剛好，橙＝太薄或太厚
      if (ph === 'back' || ph === 'notch') {
        const a = side > 0 ? L + wid * st.back : R - wid * st.back, ok = st.hinge >= 0.05 && st.hinge <= 0.22;
        ctx.strokeStyle = ph === 'back' ? (ok ? OK : BAD) : 'rgba(238,244,255,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(Math.min(a, hingeX), CUT + 8); ctx.lineTo(Math.max(a, hingeX), CUT + 8); ctx.stroke();
      }
    };
    drawTree();
    cuts(); // 切口與樹樁不動
    // 讀傾向：鉛垂線對照樹幹軸線
    if (ph === 'read' || ph === 'notch') {
      ctx.setLineDash([8, 8]); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ROOT.x, ROOT.y); ctx.lineTo(ROOT.x, 90); ctx.stroke(); ctx.setLineDash([]);
      const la = st.lean * Math.PI / 180; ctx.strokeStyle = BAD; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ROOT.x, ROOT.y); ctx.lineTo(ROOT.x + Math.sin(la) * 340, ROOT.y - Math.cos(la) * 340); ctx.stroke();
    }
    // 斧與鋸
    if (ph === 'notch' && side) {
      const raise = st.power * (1 - Wd.axe);
      const ax = asset('woodcutting/axe'); if (ax) { ctx.save(); ctx.translate((side > 0 ? R : L) + side * 70, CUT - 30 - raise * 70); ctx.scale(side > 0 ? -1 : 1, 1); ctx.rotate(-0.6 + raise * 0.9 - Wd.axe * 0.5); ctx.drawImage(ax, -75, -75, 150, 150); ctx.restore(); }
    }
    if (ph === 'back' && side) {
      const sw = asset('woodcutting/handsaw'), off = st.holding && !reduced ? Math.sin(T * 14) * 18 : 0;
      if (sw) { ctx.save(); ctx.translate((side > 0 ? L : R) - side * 80 + off, CUT - 6); ctx.scale(side > 0 ? 1 : -1, 1); ctx.drawImage(sw, -80, -80, 160, 160); ctx.restore(); }
      if (st.holding && Math.random() < 0.6) add({ ...woodPt(st, (side > 0 ? L : R) + side * wid * st.back, CUT - 4), vx: (Math.random() - 0.5) * 30, vy: 10, g: 300, life: 0.6, c: '#e9cf9a', r: 1.5 });
    }
    ctx.restore();
    if (Wd.creak > 0 && !Wd.fallen) text('嘎吱……', W / 2 + 40, 120, 22, BAD);
    hud(118);
    const L1 = `傾向 ${st.lean > 0 ? '右' : st.lean < 0 ? '左' : '直'} ${Math.abs(st.lean)}°　要倒向 ${st.target > 0 ? '右' : '左'}`;
    text(L1, 30, 34, 16);
    if (ph === 'notch') { bar(30, 62, 220, 14, st.power, st.powerBand, '力道', st.powerBand[1]); bar(300, 62, 220, 12, st.notch / 0.6, st.notchBand.map((x) => x / 0.6), `缺口深度 ${Math.round(st.notch * 100)}%`, st.notchBand[1] / 0.6); }
    if (ph === 'back') bar(30, 62, 260, 14, 1 - st.hinge, [0.78, 0.95], `鉸鏈剩 ${Math.round(st.hinge * 100)}%　藍色時放手`, 0.95);
    if (ph === 'fall') text(`往${dir > 0 ? '右' : '左'}倒！快退開`, 30, 70, 20, BAD);
    return true;
  }

  function onEvent(e) {
    const st = game.state;
    if (game.type === 'smithing') {
      if (e.type === 'strike') { S.swing = 1; S.spark = 1; const sp = st.spots; S.sparkAt = W / 2 - 10 + (sp.length > 1 ? (sp.indexOf(e.spot) / (sp.length - 1) - 0.5) * 140 : 0); burst(S.sparkAt, H * 0.53, e.force === 'heavy' ? 22 : 10, '#ffd27a', e.force === 'heavy' ? 240 : 150, 'spark', 300, 0.5); }
      if (e.type === 'crack') S.cracks.push(W / 2 - 10 + (Math.random() - 0.5) * 120);
      if (e.type === 'quench') { S.quench = { t: 0 }; burst(W / 2, H * 0.68, 16, 'rgba(200,230,255,.9)', 140); }
    }
    if (game.type === 'cooking') {
      if (e.type === 'chop') { C.knife = 1; burst(W / 2 - 30, H * 0.62, 4, '#f08a3c', 90, 'chip', 300, 0.4); }
      if (e.type === 'add') { C.added = true; C.drop = { t: 0 }; }
      if (e.type === 'flip') C.toss = 1;
      if (e.type === 'cover') C.lidOn = true;
    }
    if (game.type === 'woodcutting') {
      const k = W / 960;
      if (e.type === 'chop') { Wd.axe = 1; const st2 = st, ed = EDGE[st2.tree.id] || [466, 494]; const p = woodPt(st2, st2.side > 0 ? ed[1] : ed[0], 400); burst(p.x, p.y, e.result === 'clean' ? 10 : 4, '#e9cf9a', 140, 'chip', 400, 0.6); }
      if (e.type === 'creak') Wd.creak = 1.4;
      if (e.type === 'thud') { Wd.fallen = true; const r0 = woodPt(st, 480, 443); for (let i = 0; i < 8; i += 1) burst(r0.x + e.dir * (40 + i * 40), r0.y, 5, 'rgba(170,150,110,.75)', 70, 'dot', -15, 1.4); }
    }
    if (game.type === 'bugs') {
      if (e.type === 'net') B.net = { t: 0, x: pointer.netX, y: pointer.netY };
      if (e.type === 'flee' && B.others) for (const b of B.others) if (b.mode === 'rest') { b.mode = 'fly'; b.vx = (b.x < 0.5 ? -0.4 : 0.4); b.vy = -0.5; }
    }
    if (game.type === 'fishing') {
      if (e.type === 'cast') { const ph = 0.95; F.cast = { t: 0, dur: reduced ? 0.01 : 0.55, from: rodTip(ph), d: e.distance }; }
      if (e.type === 'nibble') { const p = water(st.distance); ring(p.x, p.y, 4, 'rgba(255,255,255,.7)', 0.7); }
      if (e.type === 'bite') { const p = water(st.distance); ring(p.x, p.y, 4, 'rgba(255,255,255,.9)', 1); ring(p.x, p.y, 10, 'rgba(255,255,255,.6)', 1.4); burst(p.x, p.y, 8, 'rgba(220,240,255,.9)', 80); }
      if (e.type === 'hook') { const p = water(st.distance); burst(p.x, p.y, 16, 'rgba(220,240,255,.95)', 140); }
      if (e.type === 'fish-mode' && (e.mode === 'dart' || e.mode === 'run')) F.side = -F.side;
      if (e.type === 'snap') F.snapped = true;
      if (e.type === 'land') { F.landed = true; burst(water(0.5).x, water(0.5).y, 20, 'rgba(220,240,255,.95)', 160); }
    }
    if (game.type === 'herbs') {
      if (e.type === 'wrong-plant' && pointer.tap !== null) Hb.wrong[pointer.tap] = true;
      if (e.type === 'found' && pointer.tap !== null) { const p = st.plants?.[pointer.tap]; if (p) ring(p.x * W, p.y * H, 10, OK, 0.8, 1); }
      if (e.type === 'snap') { burst(Hb.base.x, Hb.base.y + 60, 14, '#e9d3a8', 160, 'chip'); }
      if (e.type === 'branch-free') burst(Hb.base.x, Hb.base.y, 10, '#7a5230', 150, 'chip', 500);
      if (e.type === 'scuff') burst(W / 2, H * 0.5 + 36, 4, BAD, 60);
    }
    if (game.type === 'alchemy') {
      if (e.type === 'grind') { A.pestleGoal += 1.4; burst(W / 2, H * 0.62 - 20, 6, 'rgba(210,215,170,.9)', 60, 'dot', 120, 0.5); }
      if (e.type === 'add') A.drops.push({ id: e.id, t: 0, dx: (Math.random() - 0.5) * 60 });
      if (e.type === 'stir') A.stirGoal += (e.dir === 'cw' ? 1 : -1) * Math.PI * 2;
      if (e.type === 'boil-over') burst(W / 2, H * 0.6 - 20, 30, 'rgba(240,230,210,.9)', 200);
      if (e.type === 'decant') { const c = st.color; for (let k = 0; k < 3; k += 1) ring(W / 2, H * 0.6 - 10, 20 + k * 20, rgb(c.map((v) => Math.min(255, v + 80))), 1 + k * 0.3); burst(W / 2, H * 0.6 - 10, 24, rgb(c.map((v) => Math.min(255, v + 90))), 180, 'spark', 60, 1); }
    }
    if (game.type === 'mining') {
      const cx = W / 2, cy = H / 2 + 14;
      if (e.type === 'tap' && pointer.tapAngle !== undefined) {
        const a = (pointer.tapAngle - 90) * Math.PI / 180, x = cx + Math.cos(a) * M.R, y = cy + Math.sin(a) * M.R;
        if (e.sound === 'ring') { burst(x, y, 12, '#bff6ff', 160, 'spark', 0, 0.4); ring(x, y, 6, '#bff6ff', 0.6, 1); }
        else burst(x, y, 8, 'rgba(150,130,110,.8)', 50, 'dot', -20, 0.8);
      }
      if (e.type === 'strike') {
        M.swing = 1; const y = cy - M.R;
        if (e.result === 'clean') burst(cx, y, 18, '#ffd27a', 220, 'spark', 200, 0.5);
        else if (e.result === 'too-soft') burst(cx, y, 6, 'rgba(150,130,110,.8)', 60);
        else { M.chips.push({ a: (-90 - st.rotation) * Math.PI / 180 + (Math.random() - 0.5) * 0.3 }); burst(cx, y, 10, '#5d606c', 200, 'chip', 600, 0.9); }
      }
      if (e.type === 'break-free') burst(cx, cy, 30, '#ffd27a', 240, 'spark', 200, 0.8);
      if (e.type === 'shatter') burst(cx, cy, 40, '#5d606c', 260, 'chip', 600, 1);
    }
  }

  function drawFx(dt) {
    for (let i = fx.length - 1; i >= 0; i -= 1) {
      const p = fx[i]; p.life -= dt; if (p.life <= 0) { fx.splice(i, 1); continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const a = clamp(p.life / p.max);
      ctx.save(); ctx.globalAlpha = a;
      if (p.kind === 'ring') { p.r += p.grow * dt; ctx.strokeStyle = p.c; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * p.flat, 0, 0, 7); ctx.stroke(); }
      else if (p.kind === 'chip') { ctx.fillStyle = p.c; ctx.translate(p.x, p.y); ctx.rotate(p.life * 9); ctx.fillRect(-p.r, -p.r * 0.7, p.r * 2, p.r * 1.4); }
      else if (p.kind === 'spark') { ctx.strokeStyle = p.c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke(); }
      else if (p.kind === 'bubble') { ctx.strokeStyle = p.c; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.3 - a * 0.3), 0, 7); ctx.stroke(); }
      else { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }

  const draw = { fishing, herbs, alchemy, mining, smithing, cooking, bugs, woodcutting };
  return {
    has: (type) => type in draw,
    draw(st, dt) { T += dt; const r = draw[game.type](st, dt); drawFx(dt); return r; },
    onEvent,
    pointer,
  };
}
