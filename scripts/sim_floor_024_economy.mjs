// 第 24 層經濟與練功模擬（暫定）：固定種子，7 天收支，加上 Lv.38→45 所需遊玩時間。只讀 docs/demos/floor-024 的資料檔，不改任何東西。
// 用法：node scripts/sim_floor_024_economy.mjs [--days 7] [--minutes 40] [--dps 260] [--seed 24] [--json]
// 結果寫進 floors/floor-024/system-design.md「經濟模擬（暫定）」。
//
// ── 假設（全部是估計值，改這裡重跑即可） ──────────────────────────────────────────
// 1. 每天 40 分鐘。順序：補藥 → 任務板 → 採草藥 →（Boss）→ 刷怪到時間用完 → 賣素材與草藥 → 修裝備 → 住旅店。
// 2. 有效 DPS 260；擊殺秒數 = health / DPS，兩隻之間 12 秒。Lv.<41 在蘆葦淺灘（3 蟹 3 狼），之後在沉沒舊城。
// 3. 任務板：每天 perDay 張、同類型最多 1 張；需要尚未開通地點（needs）的不抽。範本只有首次完成給獎勵。
//    耗時：巡路 240、對話 120、搜尋 150、抽籤 150、收集 40、採集 180 秒，擊敗另計怪物時間。
// 4. 受傷：每 5 隻喝 1 瓶回復藥水（鏽閘衛算 3 隻），Boss 6 瓶；出門前補到 6 瓶（兩店庫存）。錢不夠就少買，少的部分算「缺藥」。
// 5. 裝備磨損（gear.js）：武器每命中 1 點（每下約 300 傷害），防具每 5 隻怪被打中 3 下，飾品每 5 下 1 點；修理單價 repairRate。
// 6. 採草藥：每天採 白縫葉、杓心蓮 各 2 株（刷怪順路），中午賣給葛芸（45% 價，額度 herbalist.budget）。
// 7. 賣素材：兩家店各自每日額度 budget，按 sells 由貴到便宜賣；收集委託要的先留。
// 8. Boss：Lv.≥42 那天或最後一天首殺（不模擬失敗），只首殺給 Col。
// 9. 初始 Col 取 wallet.js 的 startCol（新玩家起始值）。住宿每晚 inn.price，錢不夠就不住。
import { startCol } from '../docs/demos/floor-024/wallet.js';
import { start, expToNext, killExp, bossExp } from '../docs/demos/floor-024/growth-data.js';
import { roll, bossFirst, rollBoss } from '../docs/demos/floor-024/drops-data.js';
import { consumables, stores, inn, budget, sells } from '../docs/demos/floor-024/shop-data.js';
import { perDay, exp as boardExp, templates } from '../docs/demos/floor-024/board-data.js';
import { herbs, herbalist, buyPrice } from '../docs/demos/floor-024/herb-data.js';
import { repairRate } from '../docs/demos/floor-024/gear-data.js';
import { foes } from '../docs/demos/floor-024/foe-data.js';

const arg = (name, fallback) => { const i = process.argv.indexOf('--'+name); return i > 0 ? Number(process.argv[i+1]) : fallback; };
const json = process.argv.includes('--json');
export const A = {days:arg('days',7), minutes:arg('minutes',40), dps:arg('dps',260), seed:arg('seed',24), bossTry:42,
  gap:12, travel:60, potionEvery:5, bossPotions:6, keep:6, bossSeconds:480, hitDamage:300, armorHits:3, herbPicks:2,
  card:{patrol:240,talk:120,search:150,pick:150,collect:40,gather:180,defeat:0}};

const reed = ['crab','crab','crab','wolf','wolf','wolf'];
const sunken = ['slime','slime','goblin','goblin','guard','perch'];
const foe = id => { const f = foes[id]; if (!f) throw Error('foe-data 沒有 '+id); return f; };
const killSeconds = id => foe(id).health/A.dps+A.gap;

// 一次模擬。until45 為 true 時不限天數，跑到 Lv.45 為止（只看練功時間）。
export function simulate({days = A.days, minutes = A.minutes, seed = A.seed, until45 = false} = {}) {
  let s = seed >>> 0;
  const random = () => { s = (s*1664525+1013904223) >>> 0; return s/2**32; };
  const pick = list => list[Math.floor(random()*list.length)];
  const p = {level:start, exp:0, col:startCol, bag:{}, potions:0, done:new Set(), kills:0, seconds:0, boss:null, short:0};
  const add = (id, n = 1) => { p.bag[id] = (p.bag[id]||0)+n; };
  const reached = {};
  const gain = (n, day) => {
    p.exp += n;
    while (p.exp >= expToNext(p.level)) { p.exp -= expToNext(p.level); p.level++; reached[p.level] ??= {day, minutes:Math.round(p.seconds/60), kills:p.kills}; }
  };
  const pool = Object.entries(templates).filter(([,t]) => !t.needs);
  const byType = {};
  for (const [id,t] of pool) (byType[t.type] ??= []).push(id);
  const rows = [];
  for (let day = 1; until45 ? p.level < 45 && day < 60 : day <= days; day++) {
    const log = {day, startLevel:p.level, board:0, sold:0, herbs:0, boss:0, potions:0, inn:0, repair:0, exp:0, kills:0, cards:[], short:0};
    let left = minutes*60, hits = 0, taken = 0;
    const spend = t => { left -= t; p.seconds += t; };
    const kill = id => {
      const e = killExp(p.level, {level:foe(id).level, kind:id === 'guard' ? 'guard' : 'normal'});
      gain(e, day); log.exp += e; p.kills++; log.kills++;
      for (const d of roll(id, true, random)) add(d.id);
      p.potions -= (id === 'guard' ? 3 : 1)/A.potionEvery;
      hits += Math.ceil(foe(id).health/A.hitDamage); taken += A.armorHits/A.potionEvery*(id === 'guard' ? 3 : 1);
      spend(killSeconds(id));
    };
    // 補藥：先買兩店的 potion。
    const price = consumables.potion.price, stock = (stores.merchant.stock.potion||0)+(stores.grocer.stock.potion||0);
    const want = Math.max(0, Math.ceil(A.keep-p.potions)), n = Math.min(stock, want, Math.floor(p.col/price));
    p.potions += n; p.col -= n*price; log.potions = n*price; log.short = want-n;
    // 任務板
    const types = Object.keys(byType), cards = [];
    while (cards.length < Math.min(perDay, types.length)) { const type = pick(types); if (!cards.some(c => templates[c].type === type)) cards.push(pick(byType[type])); }
    for (const id of cards) {
      const t = templates[id];
      if (t.type === 'collect' && t.params?.item && sells[t.params.item[0]]) {
        const item = t.params.item[0], need = t.params.count[0];
        if ((p.bag[item]||0) < need) { log.cards.push(id+'(缺貨)'); continue; }
        p.bag[item] -= need;
      }
      if (t.type === 'defeat') for (let i = 0; i < t.params.count[0]; i++) kill(t.params.kind[0]);
      spend(A.card[t.type] ?? 150);
      if (p.done.has(id)) { log.cards.push(id+'(已領)'); continue; }
      p.done.add(id); p.col += t.reward.col; log.board += t.reward.col; add(t.reward.item, t.reward.n); gain(boardExp, day); log.exp += boardExp; log.cards.push(id);
    }
    // Boss 首殺
    if (!until45 && !p.boss && (p.level >= A.bossTry || day === days)) {
      spend(A.bossSeconds);
      const e = bossExp(p.level, 0, true); gain(e, day); log.exp += e;
      p.col += bossFirst.col; log.boss = bossFirst.col;
      for (const d of rollBoss(0, 1, random)) add(d.id);
      p.potions -= A.bossPotions; p.boss = {day, level:p.level};
    }
    // 刷怪
    spend(2*A.travel);
    let i = 0;
    while (left > 0) kill((p.level < 41 ? reed : sunken)[i++ % 6]);
    // 草藥：中午賣給葛芸
    let room = herbalist.budget;
    for (const id of ['herb-white-seam','herb-ladle-lily']) for (let k = 0; k < A.herbPicks; k++) {
      const v = buyPrice(id, 12); if (v <= room) { room -= v; p.col += v; log.herbs += v; }
    }
    // 賣素材：兩家店各自的額度
    const keep = {shell:4, scale:3, fur:3, saw:2};
    for (const shop of Object.keys(stores)) {
      let r = budget;
      for (const [id,price] of Object.entries(sells).sort((a,b) => b[1]-a[1]))
        while (price > 0 && r >= price && (p.bag[id]||0) > (keep[id]||0)) { p.bag[id]--; r -= price; p.col += price; log.sold += price; }
    }
    // 修理：武器、防具、飾品
    const repair = Math.ceil(hits*repairRate.weapon+taken*repairRate.armor+hits/5*repairRate.trinket);
    const paid = Math.min(repair, p.col); p.col -= paid; log.repair = paid; log.short += repair > paid ? 1 : 0;
    if (p.col >= inn.price) { p.col -= inn.price; log.inn = inn.price; } else log.inn = 0;
    p.potions = Math.max(0, p.potions);
    log.endLevel = p.level; log.col = p.col;
    log.in = log.board+log.sold+log.herbs+log.boss; log.out = log.potions+log.repair+log.inn;
    log.unsold = Object.entries(p.bag).filter(([id]) => sells[id]).reduce((m,[id,c]) => m+c*sells[id],0);
    rows.push(log);
  }
  return {rows, reached, boss:p.boss, final:{level:p.level, exp:p.exp, col:p.col, kills:p.kills, minutes:Math.round(p.seconds/60)}};
}

// 漏洞檢查：買得到又賣得回去、收比賣貴、可無限重領的獎勵、每日收購上限。
export function exploits() {
  const out = [];
  for (const [id,c] of Object.entries(consumables)) if (sells[id] !== undefined && sells[id] >= c.price) out.push(`買賣差：${c.name} 買 ${c.price} 賣 ${sells[id]}`);
  for (const [id,h] of Object.entries(herbs)) { const most = Math.max(buyPrice(id,7), buyPrice(id,12)); if (most >= h.sell) out.push(`草藥買賣差：${h.name} 收 ${most} 賣 ${h.sell}`); }
  const cap = budget*Object.keys(stores).length+herbalist.budget;
  // 一小時無上限刷怪的素材價值（沉沒舊城），對照每天收購上限
  let v = 0, t = 0, s = 7;
  const random = () => { s = (s*1664525+1013904223) >>> 0; return s/2**32; };
  for (let i = 0; t < 3600; i++) { const id = sunken[i % 6]; t += killSeconds(id); for (const d of roll(id, true, random)) v += sells[d.id] || 0; }
  return {list:out, dailyCap:cap, farmHour:v};
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g,'/')}` || process.argv[1]?.endsWith('sim_floor_024_economy.mjs')) {
  const week = simulate(), lv = simulate({until45:true}), ex = exploits();
  const lv45 = lv.reached[45];
  if (json) { console.log(JSON.stringify({assumptions:A, week, lv45, levels:lv.reached, exploits:ex}, null, 1)); process.exit(0); }
  console.log(`第 24 層經濟模擬（暫定）  ${A.days} 天 × ${A.minutes} 分鐘，DPS ${A.dps}，種子 ${A.seed}`);
  console.log('天 | 等級 | 收入 任務/素材/草藥/Boss | 支出 藥/修理/住宿 | 結餘 | 擊殺 | 未賣素材值 | 缺');
  for (const r of week.rows) console.log(`${r.day} | ${r.startLevel}→${r.endLevel} | ${r.in} = ${r.board}/${r.sold}/${r.herbs}/${r.boss} | ${r.out} = ${r.potions}/${r.repair}/${r.inn} | ${r.col} | ${r.kills} | ${r.unsold} | ${r.short ? '藥 '+r.short : ''}${r.inn ? '' : ' 未住宿'}`);
  console.log(`\n每日收購上限 ${ex.dailyCap} Col；無上限刷怪一小時的素材值 ${ex.farmHour} Col`);
  console.log(ex.list.length ? '漏洞：\n  '+ex.list.join('\n  ') : '沒有買低賣高的循環');
  console.log('\n練功（每天 '+A.minutes+' 分鐘，不打 Boss，跑到 Lv.45）：');
  for (const [l,v] of Object.entries(lv.reached)) console.log(`  Lv.${l}: 累計 ${v.minutes} 分鐘，${v.kills} 隻`);
  console.log(lv45 ? `Lv.38→45：${(lv45.minutes/60).toFixed(1)} 小時` : '未到 Lv.45');
}
