// ?selftest=1 : the shoulder props' placement rules (scenes/props.js propSites). Called from selftest.js with its `ok`; how they look is checked in the browser.
import {FALLBACK} from './world-data.js';
import * as T from './render/terrain.js';
import {propSites} from './scenes/props.js';
import {roadsideSites, ROAD_HALF} from './scenes/roadside.js';
import {groundSites} from './scenes/groundwork.js';

export default function propsTests(ok){
  const S = FALLBACK, P = propSites(T, S), road = roadsideSites(T, S), rocks = groundSites(T, S).rocks, E = T.walkEnd(S), bays = T.laybySites(S), pil = T.pillarSites(S), stones = T.stoneSites(S);
  const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
  const placed = [...P.loads, ...P.crates], all = [...placed, ...P.jars];
  ok("[道具] 同一份設定算兩次結果一樣", JSON.stringify(P) === JSON.stringify(propSites(T, S)));
  ok("[道具] 每根里程石上擱一盞提燈，刻緣 1～4 道；白燈沒有刻緣", P.lamps.length === S.stones && P.lamps.every(l => l.col < 0 ? l.notches === 0 : l.notches >= 1 && l.notches <= 4) && P.lamps.some(l => l.col < 0));
  ok("[道具] 擔子、貨箱、誘蛾罐都有，且都在路南肩上、走得到的路段內", P.loads.length >= 8 && P.crates.length >= 6 && P.jars.length >= 8 && all.every(s => s.x > 30 && s.x < E - 30 && s.z > T.roadZ(s.x) + ROAD_HALF));
  ok("[道具] 無燈挑夫的擔子（沒有提燈）在白燈窪路口，有燈的在沿路", P.loads.filter(l => !l.lit).length === 3 && P.loads.filter(l => !l.lit).every(l => Math.abs(l.x - 1400) < 40) && P.loads.filter(l => l.lit).every(l => Math.abs(l.x - 1400) > 40));
  ok("[道具] 不壓 roadside 的燈攤、神龕、貨堆、路燈，彼此也不疊", placed.every((s, i) => road.rects.every(r => !hit(s.rect, r)) && placed.every((o, j) => i === j || !hit(s.rect, o.rect))));
  ok("[道具] 不落在碎石上、不近里程石與避讓台", all.every(s => rocks.every(q => Math.hypot(q.x - s.x, q.z - s.z) > q.radius) && stones.every(m => Math.abs(m.x - s.x) > 7) && bays.every(b => Math.abs(b.x - s.x) > b.length / 2 + 8)));
  ok("[道具] 誘蛾罐不放在巨柱柱腳下（item-moth-lure-jar：罐子不往柱子底下放）", P.jars.every(j => pil.every(p => Math.hypot(p.x - j.x, p.z - j.z) > p.radius + 14)));
  ok("[道具] 碰撞盒只給擔子和貨箱", P.rects.length === placed.length);
}
