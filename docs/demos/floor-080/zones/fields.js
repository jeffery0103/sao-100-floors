import { arcWall, box, circle, flatAt } from "./collision-shapes.js?v=f1a";
// 六大野外區 F1～F6。矩形表是原本 runtime.fieldZones 的內建 fallback（啟動後由 map.yaml 覆寫），原樣搬來。
import { ctx } from "../core/ctx.js?v=f1a";

export const FIELD_FALLBACK = [
    { x: 520,  y: -480, sx: 380, sy: 320, subId: "floor-080-se-rigging-yard",     name: "風力配重吊索場（F1）" },
    { x: 540,  y: 440,  sx: 360, sy: 340, subId: "floor-080-ne-starsteel-quarry", name: "斜樑星鐵露天採場（F2）" },
    { x: -560, y: 470,  sx: 380, sy: 320, subId: "floor-080-nw-louver-forest",    name: "防風冷卻百葉林（F3）" },
    { x: -540, y: -460, sx: 340, sy: 280, subId: "floor-080-sw-retired-truss",    name: "舊檢修桁架廢區（F4）" },
    { x: 0,    y: 300,  sx: 260, sy: 180, subId: "floor-080-spine-plaza",         name: "主軸迎風廣場（F5）" },
    { x: 580,  y: 0,    sx: 360, sy: 300, subId: "floor-080-caravan-deck",        name: "商隊緩衝裝卸坪（F6）" },
];

// 第 79 層登階塔（中心 (−750, −480)、半徑 16 m）在 F4 方框外，子區仍算 F4
const TOWER = { x: -750, y: -480, r: 16, subId: "floor-080-sw-retired-truss" };
const find = (mx, my) => {
  const list = ctx.runtime.fieldZones || [];
  return list.find((fz) => Math.abs(mx - fz.x) <= fz.sx / 2 && Math.abs(my - fz.y) <= fz.sy / 2)
    || (Math.hypot(mx - TOWER.x, my - TOWER.y) <= TOWER.r ? list.find((fz) => fz.subId === TOWER.subId) : undefined);
};

export default {
  id: "fields",
  subZoneId: null, // 六個子區各有自己的 subId
  priority: 90,
  contains(mx, my, mz) { return Boolean(find(mx, my)); },
  info(mx, my) { const fz = find(mx, my); return { id: fz.subId, label: `${fz.subId}（${fz.name}）` }; },
  build() {},
  lod: { props: [25, 60, 90], interior: 90 },
  audio: { lowpassHz: 18000, atten: 1.0, layers: {} },
  warm: null,
  shots: {},

  colliders(rt) {
    const groups = Object.fromEntries(rt.fieldZones.map(field => [field.subId, field]));
    const result = [];
    const addAt = (f, label, dx, dy, w, d, bottom, top, yaw = 0) => {
      result.push(box(label, f.x + dx, -(f.y + dy), w, d, bottom, top, -yaw));
    };
    const rig = groups["floor-080-se-rigging-yard"];
    if (rig) {
      for (const x of [-110, 110]) for (const y of [-80, 80]) addAt(rig, "吊索場吊臂架", x, y, 10, 10, 0.35, 27.5);
      for (const [x,y,w,d,h] of [[-55,-20,38,16,8],[50,-35,42,18,9],[0,55,56,20,8],[-85,45,32,16,7]]) {
        addAt(rig, "吊索場貨櫃", x, y, w, d, 0.35, 0.35 + h);
      }
    }
    const quarry = groups["floor-080-ne-starsteel-quarry"];
    if (quarry) {
      for (const [x,y,a] of [[-120,-90,0.25],[-60,-110,-0.15],[90,-85,0.4],[110,95,-0.35]]) {
        addAt(quarry, "採場斜樑", x, y, 44, 9, 0.5, 7.5, a);
      }
      addAt(quarry, "採場中層立面", 25, 20, 260, 230, 0.5, 3.65);
      addAt(quarry, "採場上層立面", 45, 35, 150, 130, 4, 7.65);
    }
    const forest = groups["floor-080-nw-louver-forest"];
    if (forest) {
      for (let x = -3; x <= 3; x++) for (let y = -2; y <= 2; y++) {
        if ((x + y) % 2 === 0) addAt(forest, "百葉塔", x * 48, y * 54, 16, 6, 0.35, 14.35 + (Math.abs(x * 3 + y * 5) % 4) * 2.5, 0.22);
      }
    }
    const salvage = groups["floor-080-sw-retired-truss"];
    if (salvage) {
      for (const [x,y,h] of [[-110,-70,14],[-40,-40,10],[35,-80,16],[95,-20,12],[-90,55,11],[10,60,18],[90,70,9]]) {
        addAt(salvage, "廢桁架斷柱", x, y, 12, 12, 0.3, h);
      }
    }
    const plaza = groups["floor-080-spine-plaza"] ?? groups["floor-080-north-central-spine-plaza"];
    if (plaza) {
      for (const x of [-122, 122]) addAt(plaza, "主軸廣場擋牆", x, 0, 6, 160, 1, 9);
      // 鋼台只在側邊擋住低處玩家。中央四段坡與西側坡保留開口。
      for (const [halfWidth, south, north, base, name] of [
        [130, -90, 90, 0, "迎風廣場外鋼台立面"],
        [85, -40, 70, 1, "迎風廣場內鋼台立面"],
      ]) {
        for (const y of [south, north]) {
          for (const side of [-1, 1]) {
            addAt(plaza, name, side * (halfWidth + 4) / 2, y, halfWidth - 4, 0.4, base, base + 0.65);
          }
        }
        addAt(plaza, name, halfWidth, (south + north) / 2, 0.4, north - south, base, base + 0.65);
        const west = base === 0 ? [[south, 3], [17, north]] : [[south, north]];
        for (const [from, to] of west) {
          addAt(plaza, name, -halfWidth, (from + to) / 2, 0.4, to - from, base, base + 0.65);
        }
      }
    }
    const dock = groups["floor-080-mid-east-caravan-deck"] ?? groups["floor-080-caravan-deck"];
    if (dock) for (const y of [-70,70]) addAt(dock, "裝卸坪棚架", -30, y, 160, 48, 0.35, 9);
    for (const y of [130,190,250,310]) result.push(box("西側防風擋板", -168, -y, 14, 1.8, 0, 3.5, -0.25));
    const stair = rt.arrivalStair ?? { x: -750, y: -520, r: 14, floorZ: 1.2 };
    const angle = -68.7 * Math.PI / 180, half = 2.5 / (stair.r - 0.5);
    result.push(...arcWall("登階塔外牆", stair.x, -stair.y, stair.r - 0.5, angle + half, angle - half + 2 * Math.PI, 23, 1, 0, 4.4));
    result.push(circle("登階塔井口護欄", stair.x, -stair.y, 4.3, stair.floorZ - 0.35, stair.floorZ + 1.1));
    return result;
  },
  walkable: [{ mesh: "field_districts_v03", name: "野外鋼台與聯絡坡",
    includes: (a, b, c) => flatAt(a, b, c, 0.18, 0.3, 0.35, 0.5, 1, 1.2, 2, 4, 8)
      || (Math.min(a.y, b.y, c.y) >= -0.01 && Math.max(a.y, b.y, c.y) <= 6.02
        && Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y) > 0.15) }],
};
