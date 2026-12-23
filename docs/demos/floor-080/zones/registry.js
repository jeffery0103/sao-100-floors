// 區域登錄表。detectSubZone 依 priority 由小到大逐一詢問各區；zoneProbe 是驗收用的對照表。
import { ctx } from "../core/ctx.js?v=f1a";
import hullRivetBlindspot from "./hull-rivet-blindspot.js?v=f1a";
import starvaultCatwalk from "./starvault-catwalk.js?v=f1a";
import heliosOutpost, { EMBERS_TOWN } from "./helios-outpost.js?v=f1a";
import gearworkCore, { EMBERS_DECK } from "./gearwork-wind-tunnel-core.js?v=f1a";
import froststeelCistern from "./froststeel-cistern.js?v=f1a";
import serviceShaft from "./f079-service-shaft.js?v=f1a";
import centralPillars from "./central-load-pillars.js?v=f1a";
import outerWalkway from "./outer-truss-walkway.js?v=f1a";
import fields from "./fields.js?v=f1a";
import mainSlab from "./main-slab.js?v=f1a";
import { EMBERS_SPILL } from "./helios-outpost/ember-hall.js?v=f1a";

export const ZONES = [hullRivetBlindspot, starvaultCatwalk, heliosOutpost, gearworkCore, froststeelCistern, serviceShaft,
  centralPillars, outerWalkway, fields, mainSlab].sort((a, b) => a.priority - b.priority);

export const EMBER_LISTS = { town: EMBERS_TOWN, deck: EMBERS_DECK, spill: EMBERS_SPILL };

// 各區登錄的擋人形狀和可以走的面。zone.colliders／zone.walkable 可以是陣列，也可以是 (runtime) => 陣列
export function collectColliders() {
  return ZONES.flatMap((z) => (typeof z.colliders === "function" ? z.colliders(ctx.runtime) : z.colliders || []));
}
export function collectWalkables() {
  return ZONES.flatMap((z) => (typeof z.walkable === "function" ? z.walkable(ctx.runtime) : z.walkable || []));
}

export function collectRoutes() {
  return Object.assign({}, ...ZONES.map(zone => zone.routes));
}

export function detectSubZone(mx, my, mz) {
  for (const zone of ZONES) {
    if (zone.contains(mx, my, mz)) return zone.info(mx, my, mz);
  }
  return null;
}

// 每一區中心 1 點、每條邊界內外各 1 點（高度：盲區用井底與頂緣，其餘 1 m）
export function zoneProbe() {
  const rt = ctx.runtime, z = rt.zones, pts = [];
  const add = (name, x, y, mz = 1.0) => pts.push({ name, x: +x.toFixed(3), y: +y.toFixed(3), z: mz });
  const rect = (n, cx, cy, hx, hy, mz = 1.0) => {
    add(n + ":c", cx, cy, mz);
    for (const s of [-1, 1]) { for (const d of [-0.5, 0.5]) { add(`${n}:x${s}${d}`, cx + s * (hx + d), cy, mz); add(`${n}:y${s}${d}`, cx, cy + s * (hy + d), mz); } }
  };
  const disc = (n, cx, cy, r) => {
    add(n + ":c", cx, cy);
    for (const a of [0, 1.7, 3.4, 5.1]) for (const d of [-0.5, 0.5]) add(`${n}:r${a}${d}`, cx + (r + d) * Math.cos(a), cy + (r + d) * Math.sin(a));
  };
  const bl = z.blindspot;
  rect("blindspot", bl.x, bl.y, bl.sx / 2 + 1.5, bl.sy / 2 + 1, bl.floorZ);
  for (const d of [-0.5, 0.5]) add("blindspot:z" + d, bl.x, bl.y, bl.topZ + 2 + d);
  const cw = z.catwalk;
  rect("catwalk", 0, (cw.yStart + cw.yEnd - 5) / 2, cw.w, (cw.yStart - (cw.yEnd - 5)) / 2);
  disc("helios", z.helios.x, z.helios.y, z.helios.r);
  disc("gearwork", z.gearwork.x, z.gearwork.y, z.gearwork.r + 20);
  rect("cistern", z.cistern.x, z.cistern.y, z.cistern.sx / 2, z.cistern.sy / 2);
  disc("shaft", z.shaft.x, z.shaft.y, z.shaft.r + 5);
  disc("pillars", z.pillars.x, z.pillars.y, z.pillars.r + 10);
  const w = z.walkway, half = (w.arcLen / 2.0) / w.arcR + 0.02;
  add("walkway:c", w.arcR, 0);
  for (const d of [-0.5, 0.5]) {
    add("walkway:ri" + d, w.arcR - w.w - d, 0); add("walkway:ro" + d, w.arcR + w.w + d, 0);
    for (const s of [-1, 1]) add(`walkway:a${s}${d}`, w.arcR * Math.cos(s * (half + d / w.arcR)), w.arcR * Math.sin(s * (half + d / w.arcR)));
  }
  for (const fz of rt.fieldZones || []) rect(fz.subId.replace("floor-080-", ""), fz.x, fz.y, fz.sx / 2, fz.sy / 2);
  for (const d of [-0.5, 0.5]) add("rim" + d, (rt.rimRadius + d) * Math.cos(2.0), (rt.rimRadius + d) * Math.sin(2.0));
  add("f079-stairwell:c", -750, -480, 1.2); // 登階塔中心
  return pts.map((p) => ({ ...p, id: detectSubZone(p.x, p.y, p.z).id }));
}
