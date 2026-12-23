// 團長戰的所有數值，都是試作值。來源：floors/floor-093/boss.md，以及本機試做通過的調整。
// 長度是公尺，時間是秒。name、how 是中文備援；畫面上的文字以 i18n 為準。
import { SKILLS } from './skills.mjs';

export const CFG = {
  // run：按住 Shift 時，往前與左右的速度乘上這個倍數。後退、格擋、攻擊中不加速
  player: { hp: 100, fwd: 5, side: 4.4, back: 3.6, run: 1.5, guardMove: .4, attackMove: .25, near: 1.2, stun: .4, buffer: .22 },
  attack: {
    range: 2.7, rootRange: 2.5, lungeFrom: 3.8, lunge: .9,
    combo: [{ t: .36, hit: .15, dmg: 10 }, { t: .36, hit: .15, dmg: 10 }, { t: .58, hit: .24, dmg: 18 }],
    front: .35,        // 正面沒有破綻時，會被雙翼擋掉大半
    flank: 1, recover: 1, open: 1.5, switched: 1.6, flankAngle: 60,
  },
  skills: SKILLS,
  dodge: { t: .42, from: .02, to: .34, dist: 3.2, rest: .14, redirect: .1 },   // redirect：先按空白鍵、方向慢了一點，仍算新方向
  guard: { parry: .25, cue: .15, hold: .35, rearm: .35, knock: 1.5, parryKnock: .4, lone: 2 },        // cue：提示在落下前幾秒到位，落在彈反時段中間。hold：點一下也會舉劍這麼久。rearm：放開後太快再按，只算一般格擋
  switch: { window: 1.4, range: 10, hold: 5, cooldown: 8, stun: .9, heal: 8, healBusy: 2 },
  sleep: { time: 20, rootHp: 50, grow: .6, wakeHp: 45, safe: 1.5, cover: 3, power: .03 },   // grow：同一人每多睡一次，樹根就更難斬
  bind: { time: 6, rootHp: 24, safe: 1, cover: 1.5, wait: 2 },                       // 花眠之擁：被細根纏住，逾時直接睡著。wait：有人被纏住時，她多等這麼久才出下一招
  ally: {
    hp: 100, speed: 4.8, dash: 10, dmg: 7, every: .7, regen: 2.5, hover: 5.6, side: 1.9,
    plan: { refuse: { parry: .15, guard: .7 }, wing: { dodge: .75 }, salute: { parry: .45, guard: .35 }, dash: { dodge: .75 }, roots: { dodge: .8 }, embrace: { dodge: .8 } },   // 其餘機率是被打中
  },
  boss: {
    hp: [2000, 2800, 2800], speed: 4.4, glide: 9.5, glideFrom: 6.5, turn: 7, intro: 2.4, pause: [0, 2, 3.2], dim: 2.5, near: 1.7,
    leash: { x: 0, z: -10, r: 18 }, bored: 5,                                   // 第一條血時，她離不開樹下 18 m
    gap: [[.7, 1.2], [.5, 1], [.3, .8]], link: .3, after: 1.7, power: [1, 1.2, 1.35],
    pick: [{ refuse: 4, wing: 3, salute: 3 }, { refuse: 2, wing: 2, salute: 2, petal: 4, dash: 3, roots: 3, echo: 3 }, { refuse: 2, wing: 1, salute: 2, petal: 4, dash: 3, roots: 3, echo: 3, shadow: 4, embrace: 3 }],
    // 連招：每招前兆照舊，中間沒有破綻，打完破綻較長。翼壓與掠翼突刺後光環一定轉暗，所以只放在最後
    combo: [.25, .4, .55], combos: [
      [['refuse', 'salute'], ['refuse', 'wing'], ['salute', 'refuse']],
      [['refuse', 'petal'], ['petal', 'dash'], ['roots', 'petal'], ['petal', 'wing'], ['petal', 'echo']],
      [['refuse', 'petal', 'dash'], ['petal', 'petal'], ['roots', 'salute', 'petal'], ['petal', 'roots', 'dash'], ['petal', 'refuse', 'wing'], ['refuse', 'shadow'], ['shadow', 'petal'], ['echo', 'dash'], ['embrace', 'dash']],
    ],
  },
  root: { time: 12, again: 20, hp: [240, 300, 360], back: 1.6 },                       // hp：前兩條是後來長進來的，沒咬進鋼骨，比較好斬（boss.md §4）
  path: { max: 36, speed: 1.3, width: .9, ahead: .8, sweep: 1.9, by: ['refuse', 'salute', 'petal', 'dash', 'echo', 'shadow'] },   // 櫻之路：揮劍才留下軌跡，翼壓、根潮、花眠之擁不算
  arena: { r: 33, pillars: 12, pillarR: 30, pillarSize: .9 },
  moves: {
    refuse: { name: '拒步', tele: 1.2, lock: .8, start: 3.2, reach: 4.2, half: 100, dmg: 26, guard: .2, knock: 1.4, recover: 1, parried: 1.3,
      how: '退到劍痕外，或格擋後 Switch' },
    wing: { name: '翼壓', tele: 1, lock: .5, start: 4.2, reach: 7.5, width: 1.4, dmg: 20, guard: 1, knock: 6, recover: 0, dim: true,
      how: '往旁邊移開，格擋擋不住' },
    salute: { name: '舉劍致意', parry: .28, tele: 1.5, lock: 1.5, start: 3.4, reach: 6, dmg: 48, guard: .5, knock: 2.2, recover: 1, parried: 3.5,
      how: '亮圈縮到光環上的那一刻按格擋，彈反才能完全擋下' },
    petal: { name: '落櫻斬', tele: .9, lock: .9, start: 4.6, reach: 5, chase: 11, dmg: 34, guard: .5, knock: 1.6, recover: 1,
      how: '往縫下方空的那一側閃' },
    dash: { name: '掠翼突刺', tele: 1.1, lock: .75, start: 7, reach: 13, width: 1.1, past: 4.5, dmg: 32, guard: .5, knock: 3, recover: 0, dim: true,
      how: '往旁邊閃開，她衝過去後用音速衝擊追上' },
    roots: { name: '根潮', tele: 1.3, lock: 0, start: 6, reach: 10, ring: 4.5, dmg: 28, guard: .6, knock: 1.5, recover: 1.1,
      how: '站到沒有隆起的石板上' },
    // 她和分身在目標正面散開成扇形，同時出劍。傷害是本體 dmg 加上每個還站著的分身 each。離本體 close 以內才彈反得到
    echo: { name: '花影齊斬', tele: 1.3, lock: .95, start: 5.2, reach: 8, fan: .32, out: 3.6, slots: [[], [-58, 0, 58], [-66, -22, 22, 66]], close: 2.9, dmg: 20, each: 10, guard: .5, knock: 2, recover: 1.1, parried: 2.6,
      how: '有光環的才是她，靠過去彈反；來不及就格擋' },
    // 光全滅 dark 秒，她繞到目標的左、右或正前方；光亮起後才出劍。從不繞到背後
    shadow: { name: '無光之影', tele: 1.7, dark: 1, steps: 5, near: 3.1, side: 68, lock: 9, start: 7, reach: 7.5, dmg: 32, guard: .5, knock: 2, recover: 1.1, parried: 2.2,
      how: '看花瓣往哪一側亮過去，往另一側閃' },
    // 根紋以目標腳下為圓心，由外向內亮。亮完時樹根竄出，還在圈內就被纏住，格擋與無敵時間都沒用
    // 一次 rings 圈，每隔 gap 秒在目標當下的位置再放一圈，每圈都有完整的 tele。最後一圈在她收招前結束；有人被纏住，剩下的圈就取消
    embrace: { name: '花眠之擁', tele: 1.5, rings: 3, gap: .7, lock: 0, start: 8, reach: 3.2, dmg: 6, guard: 1, knock: 0, recover: 1.4,
      how: '亮完之前跑出根紋' },
  },
};
export const DIRS = ['橫斬', '直劈', '左上右下', '右上左下'];
export const SAFE = [['back'], ['left', 'right'], ['left'], ['right']];
export const SHADE = { '1': ['right'], '-1': ['left'], '0': ['left', 'right'] };           // 無光之影：她在左邊現身就往右閃
export const HOW = ['往後退', '往左或往右', '往左', '往右'];
