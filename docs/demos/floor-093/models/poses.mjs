// 團長在戰鬥中的姿勢。輸入戰鬥規則的團長狀態，回傳 [姿勢, 靠近的速率]。檢視頁和戰鬥試做共用。
// 座標以她腳下為原點，+z 是正前方，+x 是她的左手邊。dx、dy、dz 是劍尖的方向。
import { pose } from './captain.mjs';
const { sin, cos, PI, min, max } = Math, clamp = x => min(1, max(0, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

const WIDE = { lfx: .3, lfz: .22, lfa: .5, rfx: -.28, rfz: -.22, rfa: -.5 };
export function idle(bar) { return bar ? pose({ open: .62, raise: .05 }) : pose({ open: 0 }); }

export function captainPose(b) {
  const k = b.dur ? clamp(b.t / b.dur) : 0, left = b.dur - b.t, open = b.bar ? .62 : 0, base = { open, raise: b.bar ? .05 : 0 };
  switch (b.state) {
    case 'tele': switch (b.move) {
      case 'refuse': {                                                                // 劍尖貼著地面畫弧，畫完那一刻橫掃
        if (left < .13) return [pose({ ...base, ...WIDE, hy: -.12, lean: .3, twist: -.75, rx: -.5, ry: 1.12, rz: .22, dx: -.9, dy: .04, dz: .35, lx: .42, ly: 1, lz: -.1 }), 30];
        const f = -1.25 + 2.5 * smooth(b.t / (b.dur * .8)), low = smooth(b.t / .25);
        return [pose({ ...base, ...WIDE, hy: -.24 * low, lean: .5 * low, twist: f * .45, side: -f * .12, nod: .35, rx: -.1 + sin(f) * .36, ry: .68, rz: .22 + cos(f) * .24, dx: sin(f) * .88, dy: -.52, dz: cos(f) * .88, lx: .46 - f * .1, ly: 1.02, lz: -.2 }), 14];
      }
      case 'wing': return [pose({ ...base, open: .5 + .4 * smooth(k * 3), wrap: 1.5 * smooth(k * 1.15), raise: -.05, lean: -.12 + .3 * k, hy: -.06, lx: .3, ly: 1.05, lz: .22, nod: .25 }), 12];   // 雙翼向前合攏
      case 'salute':                                                                  // 直立舉劍；落下前舉過頭，判定那一刻劈到底
        if (left < .13) return [pose({ ...base, hy: -.16, lean: .42, rx: -.06, ry: 1.02, rz: .46, dx: .02, dy: -.3, dz: 1, lfx: .14, lfz: .34, rfz: -.28, lx: .34, ly: .95, lz: -.1 }), 30];
        if (left < .4) return [pose({ ...base, open: open * .5, lean: -.2, rx: -.1, ry: 1.78, rz: .06, dx: .04, dy: .8, dz: -.6, re: -.3, lx: .3, ly: 1, lz: .16, lfz: .12 }), 22];
        return [pose({ ...base, open: open * .5, lean: -.03, nod: .16, rx: -.05, ry: 1.2, rz: .29, dx: .02, dy: 1, dz: .06, re: .2, lfx: .08, lfz: 0, rfx: -.08, rfz: .02, lx: .23, ly: .79, lz: .02 }), 10];
      case 'dash': {                                                                  // 壓低身體，雙翼往後掠
        const q = smooth(k * 2.2); return [pose({ ...base, open: .55, wrap: -1.05 * q, raise: .3 * q, hy: -.3 * q, lean: .78 * q, twist: -.22 * q, nod: -.05, rx: -.38, ry: .86, rz: -.12, dx: .12, dy: -.02, dz: 1, lfx: .16, lfz: .42, lfa: .1, rfx: -.2, rfz: -.46, rfa: -.5, lx: .36, ly: .78, lz: .34 }), 13];
      }
      case 'roots': return [pose({ ...base, open: .5, raise: .12 * k, hy: -.1, lean: .26, nod: .4, rx: -.04, ry: 1.06 - .1 * smooth(k * 4), rz: .34, dx: .02, dy: -1, dz: .06, lx: .05, ly: .97, lz: .34, le: .1, lfx: .2, rfx: -.2, lfz: -.02, rfz: -.1 }), 12];                                     // 雙手把劍插進石板
      case 'embrace': { const q = smooth(k * 1.25);                                   // 花眠之擁：雙臂與雙翼張開，再慢慢往內收
        return [pose({ ...base, open: 1, raise: .3 - .25 * q, hy: -.02, lean: -.12 + .22 * q, nod: -.15 + .4 * q, rx: -.62 + .3 * q, ry: 1.2 - .1 * q, rz: .08 + .22 * q, dx: -.75 + .5 * q, dy: -.5, dz: .4, lx: .62 - .34 * q, ly: 1.22 - .06 * q, lz: .08 + .26 * q, lfz: .1, rfz: -.1 }), 10]; }
      case 'echo':                                                                    // 花影齊斬：本體與分身同一個動作，慢慢把劍舉到頭側
        if (left < .13) return [pose({ ...base, open: .9, hy: -.18, lean: .42, twist: .5, rx: .08, ry: .96, rz: .48, dx: .55, dy: -.4, dz: .7, lfx: .14, lfz: .36, rfz: -.3, lx: .42, ly: 1, lz: -.2 }), 34];
        { const q = smooth((b.t - .25) / .5); return [pose({ ...base, open: .75, raise: .2 * q, hy: -.1, lean: .04, twist: -.45 * q, rx: -.4, ry: 1.1 + .5 * q, rz: .12, dx: -.15, dy: .45 + .5 * q, dz: .7 - .85 * q, lx: .3 + .1 * q, ly: 1.15, lz: .36, lfx: .16, lfz: .26, rfx: -.18, rfz: -.22 }), 14]; }
      case 'shadow':                                                                  // 無光之影：黑暗中貼地疾走；光亮起時劍已舉在肩後
        if (left < .12) return [pose({ ...base, open: .9, hy: -.16, lean: .4, twist: .6, rx: .16, ry: .98, rz: .46, dx: .8, dy: -.35, dz: .5, lfx: .16, lfz: .34, rfz: -.28, lx: .44, ly: 1, lz: -.2 }), 34];
        return [left > .66 ? pose({ ...base, open: .3, hy: -.22, lean: .55, rx: -.42, ry: .9, rz: -.1, dx: -.3, dy: -.2, dz: -1, lfz: .3 * sin(b.t * 14), rfz: -.3 * sin(b.t * 14) }) : pose({ ...base, open: 1, raise: .3, hy: -.12, lean: .02, twist: -.7, rx: -.46, ry: 1.5, rz: -.06, dx: -.55, dy: .75, dz: -.35, lfx: .18, lfz: .26, rfx: -.2, rfz: -.26, lx: .46, ly: 1.2, lz: .26 }), 18];
      default: return [idle(b.bar), 10];                                              // 落櫻斬：完全不動，不能洩漏方向
    }
    case 'strike': switch (b.move) {
      case 'refuse': return [pose({ ...base, ...WIDE, hy: -.12, lean: .3, twist: -.85, rx: -.52, ry: 1.12, rz: .14, dx: -.95, dy: .06, dz: .1, lx: .42, ly: 1, lz: -.1 }), 40];
      case 'wing': return [pose({ ...base, open: 1, wrap: -.45, raise: .2, lean: .35, hy: -.1, lfz: .3, rfz: -.25, lx: .5, ly: 1.1, lz: .1 }), 34];
      case 'dash': return [pose({ ...base, open: .45, wrap: -1.2, raise: .25, hy: -.18, lean: .8, twist: .35, nod: -.1, rx: -.12, ry: 1.16, rz: .52, dx: .02, dy: 0, dz: 1, lfx: .12, lfz: .5, lfa: .1, rfx: -.12, rfz: -.5, lx: .4, ly: 1, lz: -.36 }), 45];
      case 'roots': return [pose({ ...base, open: .95, raise: .3, hy: -.26, lean: .48, nod: .5, rx: -.04, ry: .8, rz: .36, dx: .02, dy: -1, dz: .06, lx: .05, ly: .86, lz: .36, lfx: .24, rfx: -.24, rfz: -.16 }), 34];
      case 'petal': { const a = b.petal?.ang ?? 0, x = cos(a), y = sin(a); return [pose({ ...base, open: .9, hy: -.14, lean: .34, twist: -x * .7, side: 0, rx: -.18 + x * .3, ry: 1.1 + y * .3, rz: .4, dx: x * .85, dy: y * .85 - .05, dz: .5, lfx: .16, lfz: .34, rfz: -.3, lx: .44, ly: 1.2, lz: -.2 }), 40]; }
      case 'embrace': return [pose({ ...base, open: .3, raise: -.05, lean: .24, nod: .55, rx: -.2, ry: 1.14, rz: .36, dx: -.1, dy: -1, dz: .12, lx: .08, ly: 1.2, lz: .36, lfz: .06, rfz: -.06 }), 22];
      case 'echo': return [pose({ ...base, open: .9, hy: -.2, lean: .44, twist: .7, rx: .18, ry: .86, rz: .44, dx: .8, dy: -.5, dz: .35, lfx: .14, lfz: .38, rfz: -.3, lx: .42, ly: 1, lz: -.24 }), 40];
      case 'shadow': return [pose({ ...base, open: .9, hy: -.16, lean: .4, twist: .7, rx: .2, ry: .9, rz: .42, dx: .85, dy: -.45, dz: .25, lfx: .16, lfz: .36, rfz: -.28, lx: .44, ly: 1, lz: -.24 }), 40];
      default: return [pose({ ...base, hy: -.16, lean: .42, rx: -.06, ry: 1.02, rz: .46, dx: .02, dy: -.3, dz: 1, lfx: .14, lfz: .34, rfz: -.28, lx: .34, ly: .95, lz: -.1 }), 40];
    }
    case 'link': return [pose({ ...base, open: min(1, open + .35), raise: .25, lean: -.04, rx: -.42, ry: 1.16, rz: .16, dx: -.35, dy: .62, dz: .7, lfz: .16, rfz: -.14, lx: .38, ly: 1, lz: .1 }), 16];              // 連招中間：劍不放下，雙翼揚起
    case 'recover': return [b.dur > 1.2 ? pose({ ...base, open: open * .35, hy: -.2, lean: .5, nod: .55, rx: -.2, ry: .9, rz: .38, dx: 0, dy: -1, dz: .12, lfx: .2, lfz: .16, rfx: -.22, rfz: -.2, lx: .26, ly: .72, lz: .3 }) : pose({ ...base, hy: -.06, lean: .2, nod: .25, rx: -.34, ry: .84, rz: .22, dx: -.3, dy: -.7, dz: .6, lfz: .14, rfz: -.1 }), 8];
    case 'dim': return [pose({ open: .1, hy: -.1, lean: .36, nod: .6, rx: -.3, ry: .78, rz: .16, dx: -.12, dy: -.95, dz: .3, lfz: .12, rfz: -.1, lx: .24, ly: .74, lz: .14 }), 7];                                  // 光環轉暗：翼下垂，頭低下去
    case 'stagger': return [pose({ ...base, open: .75, raise: .1, lean: -.36, side: -.15, nod: -.2, rx: -.62, ry: 1.36, rz: -.04, dx: -.55, dy: .55, dz: -.5, lfx: .14, lfz: .22, rfx: -.2, rfz: -.3, lx: .5, ly: 1.2, lz: .2 }), 14];
    case 'root': return [pose({ ...base, open: .3, raise: -.1, hy: -.46, hz: .02, lean: .5, nod: .5, rx: -.16, ry: .74, rz: .42, dx: 0, dy: -1, dz: .1, lfx: .14, lfz: .26, lfa: .1, rfx: -.13, rfz: -.34, lx: .2, ly: .56, lz: .34 }), 6];       // 單膝跪下，主根浮起
    case 'freed': case 'still': return [pose({ open: 0, hy: -.46, lean: .42, nod: .7, rx: -.2, ry: .72, rz: .4, dx: 0, dy: -1, dz: .1, lfx: .14, lfz: .26, rfx: -.13, rfz: -.34, lx: .22, ly: .5, lz: .3 }), 4];
    case 'pause': return [pose({ open: 1, raise: .35, lean: -.14, side: .06, nod: -.12, rx: -.46, ry: .86, rz: .14, dx: -.5, dy: -.7, dz: .4, lx: .44, ly: 1.82, lz: .16, le: -.2, lfx: .18, rfx: -.18 }), 4];              // 舉起左手，把光收進雙翼
  }
  return [idle(b.bar), 8];
}

/* ---------- 玩家與隊友 ---------- */
const STAND = { hy: -.05, lean: .1, rx: -.27, ry: .98, rz: .3, dx: -.1, dy: .42, dz: 1, lx: .3, ly: .95, lz: .18, lfx: .13, lfz: .17, rfx: -.15, rfz: -.15, rfa: -.5 };
const GUARD = { ...STAND, hy: -.12, lean: .12, rx: -.2, ry: 1.2, rz: .4, dx: .9, dy: .42, dz: .05, lx: .2, ly: 1.33, lz: .42, le: .1 };
const at = (a, b, k) => { const o = {}; for (const n in a) o[n] = a[n] + ((b[n] ?? a[n]) - a[n]) * k; return o; };
const R = { ...STAND, hy: -.08, lean: .16, twist: -.6, rx: -.52, ry: 1.16, rz: .1, dx: -.75, dy: .2, dz: -.4 }, L = { ...STAND, hy: -.1, lean: .2, twist: .6, rx: .22, ry: 1.08, rz: .38, dx: .95, dy: -.05, dz: .4 };      // 劍在右側、劍在左側
const UP = { ...STAND, lean: -.1, rx: -.16, ry: 1.76, rz: -.02, dx: .02, dy: .7, dz: -.75, re: -.3 }, DOWN = { ...STAND, hy: -.16, lean: .42, rx: -.06, ry: .86, rz: .46, dx: .02, dy: -.4, dz: 1, lfz: .32, rfz: -.26 };
const SKILL = {
  slant: [{ ...R, rx: .16, ry: 1.5, rz: .12, dx: .5, dy: .75, dz: -.4, twist: .45 }, { ...R, rx: -.46, ry: .82, rz: .3, dx: -.8, dy: -.5, dz: .5, hy: -.16, lean: .34 }],                                                                          // 左上到右下
  sonic_leap: [{ ...UP, hy: -.3, lean: .4, ry: 1.5, rx: -.36, rz: -.16 }, { ...DOWN, hy: -.1, lean: .52, lfz: .4, rfz: -.42, twist: .3 }],
  vertical_arc: [UP, DOWN, { ...UP, lean: -.16, ry: 1.7, rz: .22, dy: 1, dz: -.1 }],
  horizontal_square: [{ ...R, hy: -.2, twist: -.95 }, L, R, L, { ...R, hy: -.14, rx: -.5, rz: .24, dz: .3 }],
};
// a 是玩家或隊友，b 是團長，CFG 是戰鬥數值
export function fighterPose(a, b, CFG) {
  if (a.state === 'sleep' || a.state === 'gone') return [pose({ hy: -.52, lean: .75, nod: .7, rx: -.24, ry: .34, rz: .36, dx: -.3, dy: -.35, dz: 1, lx: .2, ly: .36, lz: .34, lfz: .22, rfz: -.3, rfx: -.12 }), 5];
  if (a.state === 'bound') { const w = Math.sin(a.t * 11) * .05 * (1 - smooth((a.t - 3) / 3)); return [pose({ ...STAND, hy: -.16 - .02 * a.t, lean: .22 + w, twist: w * 2, nod: .25 + .06 * a.t, rx: -.2, ry: .92, rz: .16, dx: -.1, dy: -1, dz: .2, lx: .2, ly: .95, lz: .14, lfz: .08, rfz: -.1 }), 14]; }   // 被細根纏住，掙扎越來越慢
  if (a.state === 'stun') return [pose({ ...STAND, lean: -.42, nod: -.3, rx: -.55, ry: 1.2, rz: -.05, dx: -.7, dy: .6, dz: -.2, lx: .5, ly: 1.25, lz: .1, lfz: .3, rfz: -.28 }), 26];
  if (a.who === 'player') {
    if (a.state === 'skill') {
      const K = CFG.skills[a.skill], h = K.hits, P = SKILL[a.skill], t = a.t; if (t < h[0][0] - .09) return [pose(P[0]), 20];
      let i = 0; while (i < h.length && t > h[i][0] + .07) i++; return i === h.length ? [pose({ ...STAND, hy: -.24, lean: .4, nod: .3, twist: .2, rx: -.32, ry: .74, rz: .3, dx: -.25, dy: -.6, dz: .8, lx: .34, ly: .72, lz: .24, lfz: .3, rfz: -.3 }), 7] : [pose(P[i + 1]), 34];                            // 最後是收招硬直
    }
    if (a.state === 'guard') return [pose(GUARD), 34];
    if (a.state === 'dodge') { const s = { left: 1, right: -1 }[a.dodge.dir] || 0, k = sin(clamp(a.t / CFG.dodge.t) * PI); return [pose({ ...STAND, hy: -.36 * k, lean: s ? .34 : a.dodge.dir === 'fwd' ? .7 : -.2, side: s * -.75 * k, rx: -.36, ry: .84, rz: .12, dy: -.1, dz: -.6, dx: -.5 }), 30]; }
    if (a.state === 'attack') { const o = smooth(a.t / CFG.attack.combo[a.combo].hit), [p, q] = [[R, L], [L, R], [UP, DOWN]][a.combo]; return [pose(at(p, q, o * o)), 34]; }
  } else {
    if ((b.state === 'tele' || b.state === 'strike') && b.target === 'ally' && a.plan !== 'dodge' && b.t > .3) return [pose(GUARD), 20];
    if (a.swing > CFG.ally.every - .2) return [pose(L), 34]; if (a.swing > 0 && a.swing < .18) return [pose(R), 20];
  }
  return [pose(STAND), 12];
}
