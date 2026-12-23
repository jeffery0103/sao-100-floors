import { cafeX, marketX, plazaHalfWidth, groveX, onQuay } from './plaza.js'
import { lighthouseGround, causeway, northGround, southGround } from './scenery.js'
import { districtGround, districtBlocked } from './districts.js'
import { landmarks } from './places.js'

// Where a visitor or a cat can stand, how high the ground is and which place it
// belongs to. The outer districts arrive later, so outer() returns the current ones.
export function createGround({hallBays, hallPosts, hallRows, stallRows, quayBeds, quayLamps}, outer) {
  const blocks = [
    [4.01, 4.85, 9, 9.95],
    [-4.63, -3.67, 8.99, 9.98],
    [19.12, 20.08, 8.95, 10],
    [-39, -28.9, 7.42, 8.65],
    [cafeX(-22), cafeX(-8), -11, -7.01],
    [-4.8, 4.8, -10, -5.3],
    [marketX(8.65), marketX(25.35), stallRows[0] - 0.97, stallRows[0] + 1.07],
    [marketX(8.65), marketX(25.35), -9.7, stallRows[1] + 1.07],
    [marketX(26.19), marketX(27.11), 1.74, 2.66],
    [cafeX(-21), cafeX(-17), -0.91, 1.65],
    [cafeX(-15), cafeX(-11), -0.91, 1.65],
  ]
  for (let x of [-21.15, -17.05, -12.95, -8.85].map(cafeX)) blocks.push([x - 0.72, x + 0.72, -3.72, -2.28])
  for (let x of [-22, -8.3].map(cafeX)) {
    // Leave a gap between the pots and trees, plus the main walk to the south.
    blocks.push([x - 0.68, x + 0.68, 1.65, 2.99], [x - 0.68, x + 0.68, 3.92, 5.22])
  }
  for (let x of quayBeds) blocks.push([x - 1.3, x + 1.3, 9.25, 10])
  for (let x of [-23, -7, 6, 24]) blocks.push([x - 1.25, x + 1.25, 7.63, 8.93])
  for (let x of hallBays) for (let z of hallRows) blocks.push([x - 1.65, x + 1.65, z - 0.78, z + 0.78])
  for (let x of hallPosts) blocks.push([x - 0.29, x + 0.29, 2.85, 3.57])
  blocks.push([cafeX(-10.61), cafeX(-9.18), 0.35, 1.22])
  for (let s of [-1, 1]) {
    const x = s * groveX
    blocks.push([x - 1.15, x + 1.15, -7.48, -5.78], [s * 4.5 - 0.63, s * 4.5 + 0.63, -7.28, -5.22])
  }
  blocks.push([-1.6, 1.6, -48, -47.04])
  for (let x of [-21.3, -8.65].map(cafeX)) blocks.push([x - 0.4, x + 0.4, -8.98, -5.93])
  for (let x of [-22, -17, -11, -8].map(cafeX)) blocks.push([x - 0.61, x + 0.61, -2.59, -1.41])
  for (let x of quayLamps) blocks.push([x - 0.31, x + 0.31, 9.19, 10])
  blocks.push(
    [4.65, 6.78, 21.94, 23.99],
    [-5.88, -3.82, 24.886, 26.8],
    [-1.94, -0.64, 18.04, 19.36],
    [0.63, 1.94, 14.65, 15.94],
    [-6.79, -3.17, 21.98, 23.86],
    [-6.79, -5.4, 23.8, 24.8],
    [4.42, 6.85, 24.84, 26.8],
  )
  function free(x, z) {
    if (lighthouseGround(x,z) !== null) return true
    if (outer().free(x, z)) return true
    const deck = (Math.abs(x) < 1.52 && z >= 9.3 && z < 26.24) || (Math.abs(x) < 6.26 && z > 22.49 && z < 26.24)
    return (
      (onQuay(x, z) || deck || northGround(x, z) !== null || southGround(x, z) !== null ||
        causeway(x, z).inside || districtGround(x, z) !== null) &&
      !blocks.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) &&
      !districtBlocked(x, z)
    )
  }
  // Walking height: the bridge deck, then the district paving, else the square at sea level.
  function surfaceY(x, z) {
    const reef = lighthouseGround(x,z)
    if (reef !== null) return reef
    const bridge = causeway(x, z)
    if (bridge.inside) return bridge.y
    return northGround(x, z) ?? southGround(x, z) ?? districtGround(x, z)?.y ?? outer().height(x, z)
  }
  // Terrace edges and parapets: refuse a step that would climb or drop more than a stair riser.
  const passable = (x, z, y) => free(x, z) && Math.abs(surfaceY(x, z) - y) < 0.45
  function zoneAt(x, z) {
    if (lighthouseGround(x,z) !== null) return 7
    if (outer().free(x, z)) {
      if (x > 164 && x < 191 && z > -96 && z < -64) return 4
      return -1
    }
    const district = districtGround(x, z)
    if (district && !onQuay(x, z)) return district.zone
    if (causeway(x, z).inside && x > 27.2) return -1
    if (z > 9.32) return 0
    return x < -plazaHalfWidth ? 1 : x > plazaHalfWidth ? 2 : 0
  }
  // Which numbered landmark the visitor has reached, or -1 between them.
  function landmarkAt(x, z) {
    const zone = zoneAt(x, z)
    if (zone === 0 || zone === 4 || zone === 7) return zone
    return landmarks.findIndex(([u, v], i) => i !== 0 && i !== 4 && i !== 7 && Math.hypot(x - u, z - v) < 14)
  }
  return {free, surfaceY, passable, zoneAt, landmarkAt}
}
