// 伐木：看樹的傾向 → 在倒向那側砍出缺口 → 從背面鋸到留下適當的鉸鏈 → 看倒向、及時退開。
import { createBase, expose, clamp } from './core.js';

/** tree: {id, name, item, lean: -30–30 度（負＝向左）, hardness 0–1, target?: -1|1 指定要倒的方向} */
export function createWoodcutting(opts = {}) {
  const b = createBase('woodcutting', opts);
  const tree = { lean: 12, hardness: 0.5, ...(opts.tree || { id: 'tree', name: '樹', item: 'log' }) };
  const w = b.diff.widen;
  const target = tree.target ?? (tree.lean < 0 ? -1 : 1);
  const s = { side: 0, notch: 0, notchHits: 0, holding: false, chargeAt: 0, power: 0, back: 0, sway: 0, fallT: 0, fallDir: 0, retreat: null };
  const band = [tree.hardness - 0.15 * w, tree.hardness + 0.15 * w];
  const notchOk = [0.25 - 0.04 * w, 0.4 + 0.04 * w];
  const hinge = () => clamp(1 - s.notch - s.back);
  b.setPhase('read');

  function fell(early) {
    // 倒向：缺口方向的牽引 + 鉸鏈導向 + 樹本身的傾向
    const nq = s.notch >= notchOk[0] && s.notch <= notchOk[1] ? 1 : 0.4;
    const hq = early ? 0 : 1 - Math.abs(hinge() - 0.1) * 5;
    const bias = s.side * (nq * 1.2 + clamp(hq)) + Math.sign(tree.lean) * Math.abs(tree.lean) / 30 * 1.1;
    s.fallDir = bias >= 0 ? 1 : -1;
    s.quality = { nq, hq: clamp(hq) };
    b.setPhase('fall'); b.emit('creak', { dir: s.fallDir, early });
  }

  const impl = {
    snapshot: () => ({
      tree: { id: tree.id, name: tree.name }, lean: tree.lean, sway: +s.sway.toFixed(2), side: s.side, target,
      notch: +s.notch.toFixed(3), notchBand: notchOk.map((x) => +x.toFixed(3)), back: +s.back.toFixed(3), hinge: +hinge().toFixed(3),
      power: +s.power.toFixed(3), powerBand: band.map((x) => +x.toFixed(3)), holding: s.holding,
      fall: b.phase === 'fall' || b.done ? { dir: s.fallDir, t: +s.fallT.toFixed(2) } : null,
    }),
    choose(c = {}) {
      if (b.phase === 'read' && (c.side === -1 || c.side === 1)) { s.side = c.side; b.emit('mark', { side: c.side }); b.setPhase('notch'); return { ok: true }; }
      if (b.phase === 'notch' && c.next) { if (s.notch < 0.1) return { ok: false, reason: 'no-notch' }; b.setPhase('back'); return { ok: true }; }
      if (b.phase === 'fall' && c.retreat) { if (s.retreat === null) { s.retreat = s.fallT; b.emit('retreat', {}); } return { ok: true }; }
      return { ok: false, reason: 'not-now' };
    },
    press() {
      s.holding = true; s.chargeAt = b.time;
      return { ok: true };
    },
    release() {
      if (!s.holding) return { ok: true };
      s.holding = false;
      if (b.phase === 'notch') {
        // 一斧：力道在綠區切得深又乾淨，太輕只刮皮，太重卡斧
        const p = s.power; let res;
        if (p < band[0]) { s.notch += 0.02; res = 'shallow'; } else if (p > band[1]) { s.notch += 0.05; res = 'stuck'; } else { s.notch += 0.09; res = 'clean'; }
        s.notchHits += 1; s.power = 0;
        b.emit('chop', { result: res, notch: +s.notch.toFixed(2) });
        if (s.notch > 0.6) fell(true);
        return { ok: true, result: res };
      }
      if (b.phase === 'back' && hinge() < 0.2) fell(false);   // 停鋸，樹靠鉸鏈倒下
      return { ok: true };
    },
    step(dt) {
      s.sway = Math.sin(b.time * 1.3) * 2 + tree.lean * 0.3;
      if (b.phase === 'notch' && s.holding) { const t = (b.time - s.chargeAt) % 2; s.power = t <= 1 ? t : 2 - t; }
      if (b.phase === 'back' && s.holding) {
        s.back += dt * 0.12 * (1.2 - tree.hardness);
        if (hinge() <= 0.02) { b.emit('barber-chair', {}); s.holding = false; fell(true); }
      }
      if (b.phase === 'fall') {
        s.fallT += dt;
        if (s.fallT >= 2) {
          const safe = s.retreat !== null && s.retreat <= 1.2 ? 1 : 0.4;
          b.emit('thud', { dir: s.fallDir });
          if (s.fallDir !== target) b.finish('fail', { reason: 'wrong-fall', dir: s.fallDir });
          else b.finish('success', { score: 0.4 * s.quality.nq + 0.35 * s.quality.hq + 0.25 * safe, item: tree.item, name: tree.name, dir: s.fallDir, retreated: s.retreat !== null });
        }
      }
    },
    auto: () => ({ item: tree.item, name: tree.name }),
    hints: () => ({ read: ['看樹幹傾向，點選要倒的那側'], notch: ['長按舉斧、放手砍下，缺口約三分之一深再換背面'], back: ['按住鋸背面，鉸鏈剩一成左右就放手'], fall: ['樹開始倒，快退開'] }[b.phase] || []),
  };
  return expose(b, impl);
}
