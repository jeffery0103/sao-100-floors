// Example tables from floor 24. Copy and change for your floor; numbers here are not tower-wide rules.
export const floor024Kinds = {
  poison: { name: '中毒', glyph: '毒', seconds: 12, every: 2, percent: .012, text: '每 2 秒損失少量 HP' },
  bleed: { name: '出血', glyph: '血', seconds: 8, every: 1, percent: .007, text: '每秒損失少量 HP，血止後解除' },
  slow: { name: '緩速', glyph: '緩', seconds: 6, pace: .6, text: '移動速度降為六成' },
  stun: { name: '暈眩', glyph: '暈', seconds: 1.5, lock: true, text: '短時間無法移動與出招' },
  paralyze: { name: '麻痺', glyph: '痺', seconds: 2.5, lock: true, pace: .5, text: '身體僵住，無法移動與出招，解除後仍稍慢' },
};
export const floor024Casts = {
  crab: { bleed: .35 }, wolf: { bleed: .4 }, slime: { poison: .5 }, goblin: { poison: .3, stun: .1 },
  perch: { slow: .3, paralyze: .12 }, guard: { stun: .2 },
};
export const floor024Buffs = {
  attack: { name: '強攻', glyph: '攻', text: '物理傷害提高' },
  guard: { name: '固守', glyph: '守', text: '受到的物理傷害降低' },
  pace: { name: '輕步', glyph: '步', text: '移動速度提高，緩速仍會生效', pace: true },
};
