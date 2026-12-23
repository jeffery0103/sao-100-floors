// 第 24 層平衡模擬（暫定）：典型玩家 7 天，每天約 40 分鐘。只讀 docs/demos/floor-024 的資料檔，不改任何東西。
// 用法：node scripts/sim_floor_024_balance.mjs [--days 7] [--minutes 40] [--dps 260] [--seed 24] [--json]
// 結果寫進 floors/floor-024/system-design.md「平衡模擬（暫定）」。
//
// ── 假設（全部是估計值，改這裡重跑即可） ──────────────────────────────────────────
// 1. 每天 40 分鐘 = 2,400 秒，順序：補藥 → 任務板 3 張 →（Boss）→ 刷怪到時間用完 → 賣素材 → 住旅店（錢不夠就不住）。
// 2. 有效 DPS 260：普攻約 300／下、每 19–20 步一下（約 900/s），扣掉看預兆、閃避、走位後取約 3 成。
//    擊殺秒數 = 怪物 health / DPS；兩隻之間找怪與撿掉落 12 秒。
// 3. 刷怪地點：Lv.<41 在蘆葦淺灘（3 蟹 3 狼），Lv.41 起到沉沒舊城（2 潮凝、2 拾閘族、1 鏽閘衛、1 裂帆鱸）。
//    依現行重生規則（60 秒且離開 20 m），一輪清完 6 隻後一定等得到重生，不會缺怪。
//    往返野外：路石傳送加走路，單程 60 秒，每天一趟。
// 4. 任務板：巡路 240 秒、對話 120 秒、搜尋 150 秒、收集 40 秒（背包有貨才交）、擊敗 0 秒（併入刷怪，但要先走到蘆葦淺灘）。
//    每天依 board-data 的 perDay 張；同類型最多 1 張；範本只有首次完成給 Col、素材與 exp。
//    抽取用固定種子模擬「每天的日期種子」。
// 5. 受傷：平均每 5 隻怪喝 1 瓶回復藥水（鏽閘衛算 3 隻），Boss 戰喝 6 瓶。每天出門前把藥補到 6 瓶（先買便宜的 potion，兩店庫存合計 10）。
// 6. 每天收工住一晚旅店（inn.price）。不買結晶。初始 Col 0（wallet.js 預設）；沒錢買藥時仍照平均值扣藥（視為硬撐），結果偏樂觀。
// 7. 賣素材：收集委託需要的先留著，其餘依 sells 價由高到低賣，受每日 budget 上限。
// 8. Boss：Lv.≥ bossTry（預設 42）的那天，或第 7 天，花 8 分鐘挑戰並首殺（不模擬失敗）。
// 9. 最後一擊一律是玩家（單人）。
import { startCol } from '../docs/demos/floor-024/wallet.js';
import { start, expToNext, killExp, bossExp } from '../docs/demos/floor-024/growth-data.js';
import { table, roll, bossFirst, rollBoss } from '../docs/demos/floor-024/drops-data.js';
import { consumables, stores, inn, budget, sells } from '../docs/demos/floor-024/shop-data.js';
import { perDay, exp as boardExp, templates } from '../docs/demos/floor-024/board-data.js';
import { foes } from '../docs/demos/floor-024/foe-data.js';

const arg = (name, fallback) => { const i = process.argv.indexOf('--'+name); return i > 0 ? Number(process.argv[i+1]) : fallback; };
const days = arg('days',7), minutes = arg('minutes',40), dps = arg('dps',260), seed = arg('seed',24), bossTry = arg('boss',42);
const json = process.argv.includes('--json');
const A = {gap:12, travel:60, potionEvery:5, bossPotions:6, keep:6, bossSeconds:480,
  card:{patrol:240,talk:120,search:150,collect:40,defeat:0,pick:150,gather:300}};
// 未列的委託類型以 120 秒計，避免累計時間變成 NaN。
const cardSeconds = type => A.card[type] ?? 120;

let s = seed >>> 0;
const random = () => { s = (s*1664525+1013904223) >>> 0; return s/2**32; };
const pick = list => list[Math.floor(random()*list.length)];

const reed = ['crab','crab','crab','wolf','wolf','wolf'];
const sunken = ['slime','slime','goblin','goblin','guard','perch'];
const kindOf = id => ({crab:'crab',perch:'perch',wolf:'wolf',slime:'slime',goblin:'goblin',guard:'guard'})[id];
const foe = id => { const f = foes[id]; if (!f) throw Error('foe-data 沒有 '+id); return f; };

const player = {level:start, exp:0, col:startCol, bag:{}, potions:0, done:new Set(), kills:0, seconds:0, boss:null};
const add = (id, n = 1) => { player.bag[id] = (player.bag[id]||0)+n; };
const gain = n => {
  player.exp += n;
  while (player.exp >= expToNext(player.level)) { player.exp -= expToNext(player.level); player.level++; }
};
const reached = {}; // level → {day, minutes, kills}
const mark = day => { for (let l = start+1; l <= player.level; l++) reached[l] ??= {day, minutes:Math.round(player.seconds/60), kills:player.kills}; };

function buyPotions(log) {
  const price = consumables.potion.price, stock = (stores.merchant.stock.potion||0)+(stores.grocer.stock.potion||0);
  const n = Math.min(stock, Math.max(0, A.keep-player.potions), Math.max(0, Math.floor(player.col/price)));
  player.potions += n; player.col -= n*price; log.out += n*price; log.potions += n;
}

function drawCards() {
  const byType = {};
  for (const [id,t] of Object.entries(templates)) (byType[t.type] ??= []).push(id);
  const types = Object.keys(byType), cards = [];
  while (cards.length < Math.min(perDay, types.length)) {
    const type = pick(types);
    if (!cards.some(c => templates[c].type === type)) cards.push(pick(byType[type]));
  }
  return cards;
}

function kill(id, log, day) {
  const f = foe(id), kind = kindOf(id);
  const e = killExp(player.level, {level:f.level, kind: id === 'guard' ? 'guard' : 'normal'});
  gain(e); log.exp += e; player.kills++; log.kills++;
  for (const d of roll(kind, true, random)) add(d.id);
  player.potions -= (id === 'guard' ? 3 : 1)/A.potionEvery; // 平均值
  mark(day);
}

const rows = [];
for (let day = 1; day <= days; day++) {
  const log = {day, startLevel:player.level, in:0, out:0, sold:0, boardCol:0, potions:0, exp:0, kills:0, cards:[], boss:false};
  let left = minutes*60;
  buyPotions(log);

  for (const id of drawCards()) {
    const t = templates[id];
    if (t.type === 'collect') {
      const item = t.params.item[0], need = t.params.count[0];
      if ((player.bag[item]||0) < need) { log.cards.push(id+'(缺貨)'); continue; }
      player.bag[item] -= need;
    }
    if (t.type === 'defeat') { const k = t.params.kind[0]; for (let i = 0; i < t.params.count[0]; i++) { left -= foe(k).health/dps+A.gap; player.seconds += foe(k).health/dps+A.gap; kill(k,log,day); } }
    left -= cardSeconds(t.type); player.seconds += cardSeconds(t.type);
    if (!player.done.has(id)) {
      player.done.add(id); player.col += t.reward.col; log.in += t.reward.col; log.boardCol += t.reward.col;
      add(t.reward.item, t.reward.n); gain(boardExp); log.exp += boardExp; mark(day);
      log.cards.push(id);
    } else log.cards.push(id+'(已領)');
  }

  if (!player.boss && (player.level >= bossTry || day === days)) {
    left -= A.bossSeconds; player.seconds += A.bossSeconds;
    const e = bossExp(player.level, 0, true); gain(e); log.exp += e;
    player.col += bossFirst.col; log.in += bossFirst.col; log.boss = true;
    for (const d of rollBoss(0, 1, random)) add(d.id);
    player.potions -= A.bossPotions;
    player.boss = {day, level:player.level, kills:player.kills}; mark(day);
  }

  left -= 2*A.travel; player.seconds += 2*A.travel;
  let i = 0;
  while (left > 0) {
    const ring = player.level < 41 ? reed : sunken, id = ring[i++ % ring.length], t = foe(id).health/dps+A.gap;
    left -= t; player.seconds += t; kill(id, log, day);
  }

  // 賣素材：留下收集委託要的（最多 4 個），其餘由貴到便宜賣到額度用完。
  const keep = {shell:4, scale:3};
  let room = budget;
  for (const [id,price] of Object.entries(sells).sort((a,b) => b[1]-a[1])) {
    while (room >= price && price > 0 && (player.bag[id]||0) > (keep[id]||0)) { player.bag[id]--; room -= price; player.col += price; log.in += price; log.sold += price; }
  }
  player.potions = Math.max(0, player.potions);
  if (player.col >= inn.price) { player.col -= inn.price; log.out += inn.price; log.inn = true; } else log.inn = false; // 收工後住一晚，錢不夠就露宿（不回血）
  log.endLevel = player.level; log.col = player.col; log.unsold = Object.entries(player.bag).filter(([id]) => sells[id]).reduce((n,[id,c]) => n+c*sells[id],0);
  rows.push(log);
}

const lv45 = reached[45] ?? null;
const result = {assumptions:{days, minutes, dps, seed, bossTry, ...A}, rows, reached, lv45, boss:player.boss, final:{level:player.level, exp:player.exp, col:player.col, kills:player.kills}};
if (json) { console.log(JSON.stringify(result,null,1)); process.exit(0); }

console.log(`第 24 層平衡模擬（暫定）  ${days} 天 × ${minutes} 分鐘，DPS ${dps}，種子 ${seed}`);
console.log('天 | 等級       | 收入 (任務/賣/其他) | 支出 (住宿+藥) | 結餘 Col | 擊殺 | 獲得經驗 | 未賣素材值 | 任務');
for (const r of rows) console.log(`${r.day}  | ${r.startLevel}→${r.endLevel}${r.boss?' Boss':''} | ${r.in} (${r.boardCol}/${r.sold}/${r.in-r.boardCol-r.sold}) | ${r.out} (藥 ${r.potions}${r.inn?'':'，未住宿'}) | ${r.col} | ${r.kills} | ${r.exp} | ${r.unsold} | ${r.cards.join(', ')}`);
console.log('\n升級時點（第幾天、累計遊玩分鐘、累計擊殺）：');
for (const [l,v] of Object.entries(reached)) console.log(`  Lv.${l}: 第 ${v.day} 天，${v.minutes} 分鐘，${v.kills} 隻`);
console.log(lv45 ? `Lv.38→45：${lv45.minutes} 分鐘、${lv45.kills} 隻` : `${days} 天內未到 Lv.45（最終 Lv.${player.level}，經驗 ${player.exp}/${expToNext(player.level)}）`);
console.log(player.boss ? `Boss 首殺：第 ${player.boss.day} 天，Lv.${player.boss.level}` : 'Boss 未擊殺');
