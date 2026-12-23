// Owner: hollow builder. Pure layout for the two places of scene "white-lamp-hollow" (no THREE, no DOM).
// Whitelamp Hollow sits between the four pillar feet; the ridge town (Myujen) is one street along the south ridge crest.
// Sizes that floors/floor-049 states in prose but environment.yaml does not carry live here, each with its source.
export const LAYOUT = {
  households: 60,           // README "白燈窪": 約六十戶
  townLen: 1300,            // README "邁延": 鎮區沿脊延伸約 1.3 km
  ribs: 12,                 // README / environment.yaml: 穹頂市集由十二根鉚接鋼肋撐起染色玻璃天頂
  terraces: 19,             // README "邁延梯丘": 十九級梯田
  ceilingAboveRidge: 360,   // environment.yaml sky_dome_ceiling_height_m (measured from the ridge line)
  trigger: 4,               // m: walking this close to an NPC opens the dialogue
  rearm: 7.5                // m: walk this far away before the same NPC can open it again
};

export function rng(seed){
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rect = (x0, x1, z0, z1) => ({x0, x1, z0, z1});
const hit = (a, b, m = 0) => a.x0 - m < b.x1 && a.x1 + m > b.x0 && a.z0 - m < b.z1 && a.z1 + m > b.z0;

/** Whitelamp Hollow: LAYOUT.households patched-roof houses between the pillar feet, plus the gate, the inn and Oren's depot. */
export function hollowLots(pillars, seed = 4905){
  const r = rng(seed), rad = pillars[0].radius;
  const xs = pillars.map(p => p.x), zs = pillars.map(p => p.z);
  const hx0 = Math.min(...xs), hx1 = Math.max(...xs), hz0 = Math.min(...zs), hz1 = Math.max(...zs), xc = (hx0 + hx1) / 2;
  const depot = rect(xc + 10, xc + 36, hz0 + 14, hz0 + 28), inn = rect(xc - 48, xc - 20, hz0 + 36, hz0 + 56);
  const lane = rect(xc - 9, xc + 9, hz0 - 20, hz0 + 70);                        // gate lane and the open ground in front of the depot
  const keep = [depot, inn, lane];
  const houses = [];
  for (let n = 0; n < 60000 && houses.length < LAYOUT.households; n++){
    const w = 5.5 + r() * 3.5, d = 4.5 + r() * 2.5, x0 = hx0 + 6 + r() * (hx1 - hx0 - 12 - w), z0 = hz0 + 2 + r() * (hz1 - hz0 - 4 - d);
    const b = rect(x0, x0 + w, z0, z0 + d);
    if (pillars.some(p => Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1)) < rad + 5)) continue;
    if (keep.some(k => hit(b, k, 3)) || houses.some(h => hit(b, h, 3.2))) continue;
    // the door faces the open ground in the middle of the village
    const dx = xc - (b.x0 + b.x1) / 2, dz = hz0 + 40 - (b.z0 + b.z1) / 2;
    houses.push({...b, h: 2.5 + r() * 0.7, slope: r() < 0.5 ? 'x' : 'z', flip: r() < 0.5, door: Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'e' : 'w') : (dz > 0 ? 's' : 'n'), seed: (r() * 1e9) | 0});
  }
  return {xc, hx0, hx1, hz0, hz1, depot, inn, houses, gate: {x: xc, z: hz0 - 10}};
}

/** The ridge street (all numbers are world metres; z grows to the south, the valley is to the north). */
export function ridgeLots(xc, seed = 4906){
  const r = rng(seed), X0 = xc - LAYOUT.townLen / 2, X1 = xc + LAYOUT.townLen / 2;
  // rail: the balcony run is cantilevered 16 m past the cliff rim (setting: steel railings, "外掛桁架" hung trusses) so a person at the rail sees the valley floor below, not only the wall
  const Z = {rail: 596, edge: 612, front: 654, street0: 656, street1: 670, southFront: 672, deckEnd: 735};
  const dome = {x: xc, z: 702, R: 28};
  const reserved = {
    register: rect(xc - 100, xc - 80, 642, 654),
    tea: rect(xc + 100, xc + 128, 614, 634),
    inn: rect(xc + 150, xc + 176, 630, 654),
    oil: rect(xc + 180, xc + 204, 672, 694),
    gateMouth: rect(X0 - 4, X0 + 34, 596, 656),     // README: "一出門就能看見整條谷": nothing stands between the transfer gate and the rail
    teaYard: rect(xc + 96, xc + 132, 634, 656)      // the way from the street to the teahouse stays open
  };
  const plaza = rect(xc - 156, xc + 156, 672, 722);
  const row = (z, southSide) => {
    const out = [];
    for (let x = X0 + 14; x < X1 - 30;){
      const w = 8 + r() * 6, d = 9 + r() * 4, b = southSide ? rect(x, x + w, Z.southFront, Z.southFront + d) : rect(x, x + w, Z.front - d, Z.front);
      const block = southSide ? [plaza, reserved.oil] : [reserved.register, reserved.tea, reserved.inn, reserved.teaYard, reserved.gateMouth];
      if (block.some(k => hit(b, k, 2))) x += 3;
      else { out.push({...b, h: 4.5 + r() * 3, door: southSide ? 'n' : 's', seed: (r() * 1e9) | 0}); x += w + 2 + r() * 3; }
    }
    return out;
  };
  const stalls = [];
  for (let z = 676; z <= 708; z += 8) for (let x = xc - 150; x <= xc + 150; x += 7) if (Math.abs(x - xc) >= 36) stalls.push({x, z, seed: (r() * 1e9) | 0});
  return {X0, X1, Z, xc, dome, reserved, houses: [...row(0, false), ...row(0, true)], stalls};
}
