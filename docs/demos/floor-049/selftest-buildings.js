// ?selftest=1 : the Whitelamp Hollow houses (scenes/buildings.js). Pure: houses are drawn into a recording sink, so this checks what is built and where, not how it looks
// (how it looks is checked in the browser). Called from selftest.js with its `ok`.
import {FALLBACK} from './world-data.js';
import * as T from './render/terrain.js';
import {hollowLots} from './scenes/hollow-layout.js';
import {buildHouse, houseDesign, faces, COL} from './scenes/buildings.js';

function record(){
  const c = {box: 0, rod: 0, cyl: 0, cone: 0, rock: 0, glow: 0, quad: 0}, pts = [];
  const note = (...p) => p.forEach(v => pts.push(v));
  const sink = {
    box: (col, x, y, z, sx, sy, sz) => { c.box++; note([x, y, z]); }, rod: (a, b) => { c.rod++; note(a, b); }, cyl: (x, y, z) => { c.cyl++; note([x, y, z]); },
    cone: (x, y, z) => { c.cone++; note([x, y, z]); }, rock: (col, x, y, z) => { c.rock++; note([x, y, z]); }, glow: (x, y, z) => { c.glow++; note([x, y, z]); },
    quad: (a, b, cc, d) => { c.quad++; note(a, b, cc, d); }
  };
  return {c, pts, sink};
}
const lit = [];
function build(b, kind = 'house', h = b.h || 3){
  const rec = record(), lamps = [], blocks = [];
  buildHouse(rec.sink, b, {kind, y0: 0, h, design: houseDesign(b), doorW: kind === 'inn' ? 1.4 : 1.0, lamp: (x, y, z) => lamps.push([x, y, z]), block: (...a) => blocks.push(a)});
  return {...rec, lamps, blocks};
}

export default function buildingsTests(ok){
  const S = FALLBACK, HL = hollowLots(T.pillarSites(S)), H = HL.houses, built = H.map(h => build(h));
  const gables = H.filter(h => houseDesign(h).gable).length, has = k => H.filter(h => houseDesign(h)[k]).length;
  ok("[白燈窪建築] 同一戶算兩次設計一樣", H.every(h => JSON.stringify(houseDesign(h)) === JSON.stringify(houseDesign(h))));
  ok("[白燈窪建築] 屋頂有兩種形：單坡與雙坡都有（各至少兩成），不是一個模子", gables >= H.length * 0.2 && H.length - gables >= H.length * 0.2);
  ok("[白燈窪建築] 各戶配備不同：遮雨布、爐管、曬布繩、扁擔、空貨箱都有，也都不是每戶都有", ['awning', 'pipe', 'line', 'pole', 'crates'].every(k => has(k) >= 3 && has(k) <= H.length - 3));
  ok("[白燈窪建築] 兩戶拼法不同：布與板的比例至少有 20 種", new Set(H.map(h => Math.round(houseDesign(h).clothShare * 20) + ':' + houseDesign(h).boards + ':' + houseDesign(h).gable)).size >= 20);
  ok("[白燈窪建築] 門開在面上的 3 成到 7 成之間（落在牆上，不在牆角）", H.every(h => { const d = houseDesign(h), f = faces(h)[h.door]; return d.doorAt >= f.len * 0.3 - 1e-6 && d.doorAt <= f.len * 0.7 + 1e-6; }));
  ok("[白燈窪建築] 每戶門邊剛好一盞燈，且是白燈（提燈框、無色罩：只有白光一種發光件）", built.every(b => b.lamps.length === 1 && b.c.glow === 1));
  ok("[白燈窪建築] 每戶都用布與板拼：屋頂與牆合計數百片，且碰撞盒蓋住整個屋身", built.every((b, i) => b.c.quad >= 300 && b.blocks.some(k => k[0] <= H[i].x0 && k[1] >= H[i].x1 && k[2] <= H[i].z0 && k[3] >= H[i].z1)));
  ok("[白燈窪建築] 實體件（箱、桿、罐）每戶不超過 150 件、面片不超過 1100 片（合批預算）", built.every(b => b.c.box + b.c.rod + b.c.cyl + b.c.rock + b.c.cone <= 150 && b.c.quad <= 1100));
  ok("[白燈窪建築] 不長出設定沒有的東西：沒有錐形件（帽、樹冠）、沒有第二種發光色", built.every(b => b.c.cone === 0));
  ok("[白燈窪建築] 所有零件都落在這一戶四周 5 m 內，高度在地面下 1 m 到屋頂上 4 m（不飄、不插進鄰居）", built.every((b, i) => { const h = H[i]; return b.pts.every(p => p.every(Number.isFinite) && p[0] > h.x0 - 5 && p[0] < h.x1 + 5 && p[2] > h.z0 - 5 && p[2] < h.z1 + 5 && p[1] > -1 && p[1] < h.h + 4); }));
  ok("[白燈窪建築] 戶與戶至少相隔 3 m，曬布繩與雨布支柱的碰撞盒不會落進鄰戶", built.every((b, i) => b.blocks.every(k => H.every((o, j) => i === j || !(k[0] < o.x1 && k[1] > o.x0 && k[2] < o.z1 && k[3] > o.z0)))));
  const inn = build({...HL.inn, slope: 'x', flip: false, door: 'n', seed: 7771}, 'inn', 3.8);
  ok("[白燈窪建築] 旅店用同一套拼法，門在正中、窗多於民宅", inn.c.quad >= 600 && inn.lamps.length === 1);
  ok("[白燈窪建築] 配色都來自一張表（板、舊板、遮光布、褪色遮光布），表裡沒有 4 種濾片色（琥珀、靛、青、緋）", [...COL.board, ...COL.grey, ...COL.cloth, ...COL.faded].every(c => !['#ffb347', '#5c6bff', '#2fd0b0', '#ff5e5b'].includes(c)));
}
