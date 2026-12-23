const standards = {
  residentialDoor: { height: 2.3, width: 1.3 },
  labyrinthCorridorMin: 3.6, railHeight: 1.1, stepHeight: 0.18, stepDepth: 0.28,
  passageMin: 1.2, roomClearHeightMin: 2.2, ladderRungSpacing: 0.30, climbableStepMax: 0.35, uphillSlopeMax: 35,
};

export function scaleAudit(runtime, hall, player) {
  const z = runtime.zones, gear = z.gearwork;
  const measurements = [];
  const record = (name, dimension, actual, expected, rule = "exact") => {
    const meets = rule === "min" ? actual >= expected : rule === "max" ? actual <= expected : Math.abs(actual-expected) < 0.001;
    measurements.push({ name, dimension, actual, expected, rule, meets });
  };
  record("星穹懸橋", "走道寬", z.catwalk.w, standards.passageMin, "min");
  record("外殼桁架棧道", "走道寬", z.walkway.w, standards.passageMin, "min");
  record("餘燼亭南門內門", "走道寬", hall.southDoor.innerW, standards.passageMin, "min");
  record("餘燼亭西門", "走道寬", hall.westDoor.w, standards.passageMin, "min");
  record("餘燼亭東北門開口", "走道寬", hall.neDoor.openW, standards.passageMin, "min");
  record("餘燼亭南門玄關", "淨高", hall.southDoor.innerH, standards.roomClearHeightMin, "min");
  record("餘燼亭西門", "淨高", hall.westDoor.h, standards.roomClearHeightMin, "min");
  record("餘燼亭東北門", "淨高", hall.neDoor.h, standards.roomClearHeightMin, "min");
  for (const level of gear.labyrinth ?? []) {
    if (Number.isFinite(level.corridor_width_m)) record("風道 " + level.level, "走廊寬", level.corridor_width_m, standards.labyrinthCorridorMin, "min");
  }
  if (gear.spiral) record("風道螺旋坡道", "走道寬", gear.spiral.width_m, standards.passageMin, "min");
  record("破雲甲板至樓梯井的連橋", "走道寬", 4, standards.passageMin, "min");
  record("星穹懸橋", "欄杆高", 1.1, standards.railHeight);
  record("主底板防風護欄", "欄杆高", 1.3, standards.railHeight);
  record("第 79 層登階塔井口", "欄杆高", 1.1, standards.railHeight);
  record("鉚釘盲區維修梯", "橫桿間距", 2, standards.ladderRungSpacing);
  record("蓄水堰相鄰冰臺", "高低差", 1, standards.climbableStepMax, "max");
  record("星鐵採場中層臺緣", "高低差", 3.5, standards.climbableStepMax, "max");
  record("星鐵採場上層臺緣", "高低差", 4, standards.climbableStepMax, "max");
  record("玩家目前步行眼高", "眼高", player.eyeHeight, player.targetEye);
  return { standards, measurements, deviations: measurements.filter(m => !m.meets),
    pending: ["主城民宅灰盒未建門洞", "第 81 層樓梯井灰盒未建梯級", "風道內部跨層梯級尚未建模"] };
}
