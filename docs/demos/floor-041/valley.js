// The three mineral basins in the north-east of the planning map.
// [x, z, radius, turn of the terraces about the centre]
export const pools = [
  [172, -88, 5],
  [184, -80, 4],
  [174, -70, 3.6, -Math.PI / 4],
]
export const ridgeHeight = z => 15.2 + 0.2 * (-z - 48)
export const millSite = [122, ridgeHeight(-75), -75, Math.PI / 2]
export const fallsSite = [154, -178, 11]
export const springView = [177, -83, .79, -.26]
const clamp = x => Math.min(1, Math.max(0, x))

// Ease each apron into the hillside. Shape the lip above the lake, keeping
// the road crossing upstream on the shelf and the lower shore at lake level.
// The lakeside road crosses the steepest bank. Cut a level shelf for it, or
// the paving would tilt towards the railway.
const shelf = [120, -96, 156, -97.6]
export function valleyHeight(x, z, y) {
  const [ax, az, bx, bz] = shelf, length = Math.hypot(bx - ax, bz - az)
  const along = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / length
  const off = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / length
  const level = hillside(x, z, y)
  if (off > 7 || along < -6 || along > length + 6) return level
  const t = clamp(along / length), a = clamp((7 - off) / 3.8), b = clamp((6 - Math.max(-along, along - length)) / 6)
  const u = ax + (bx - ax) * t, v = az + (bz - az) * t
  const w = a * a * (3 - 2 * a) * b * b * (3 - 2 * b)
  return level + (hillside(u, v, ridgeHeight(v)) - level) * w
}
function hillside(x, z, y) {
  if (z < -91) {
    // Mirror Lake is level. Blend back into the ridge beyond both banks
    // and into the descending mill stream past the southern outlet.
    const bank = clamp(Math.min((x - 82) / 32, (230 - x) / 34))
    const lake = clamp((z + 177) / 4) * clamp((-91 - z) / 21)
    y += (40.4 - y) * lake * bank
    const [cx, cz, height] = fallsSite
    const side = Math.max(0, Math.abs(x - cx) - 7)
    const width = Math.min(16, 1.5 + side * 0.67)
    // The brook comes down from the hills beyond the map, so the shelf runs on north.
    const rise = clamp((cz + width - z) / width)
    y += height * rise * clamp(1 - side / 25)
  }
  if (Math.abs(x - 122) < 13 && Math.abs(z + 75) < 13) {
    const distance = Math.max(Math.abs(x - 122), Math.abs(z + 75))
    y += (millSite[1] - y) * clamp((12 - distance) / 5)
  }
  return y
}

// Apply these pads last, after the railway cut. The whole rim, not only
// the centre of the water, needs to be clear of the neighbouring slope.
export function poolHeight(x,z,y) {
  if (x<159 || x>198 || z<-102 || z>-57) return y
  let sum=0,weight=0,blend=0
  for(const [cx,cz,r] of pools) {
    const edge=Math.hypot(x-cx,z-cz)-r
    if(edge > 6)continue
    if(edge <= 1.45)return ridgeHeight(cz)
    const a=(6-edge)/4.55
    const t=a*a*(3-2*a)
    const w=t/(edge-1.45)
    sum+=w*ridgeHeight(cz)
    weight+=w
    blend=Math.max(blend,t)
  }
  return weight ? y+(sum/weight-y)*blend : y
}

function terraces(u, w, r, turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn)
  return Math.abs(c * u - s * w) < 1.55 && Math.abs(s * u + c * w + r + 0.72) < 0.55
}
export function valleyBlocked(x, z) {
  if (x > 114.5 && x < 125.5 && z > -78.8 && z < -67.2) return true
  if (x > 122 && x < 125 && z > -84.8 && z <= -78.8) return true
  if (z < -170 && z > -180.4 && Math.abs(x - fallsSite[0]) < 16) return true
  return x > 165 && x < 190 && z > -95 && z < -64 &&
    pools.some(([a, b, r, turn]) => (x - a) ** 2 + (z - b) ** 2 < (r + 0.28) ** 2 ||
      (Math.abs(x - a) < 1.05 && Math.abs(z - b - r - 0.79) < 0.36) ||
      terraces(x - a, z - b, r, turn) ||
      (Math.abs(Math.abs(x - a) - r - 0.75) < 0.25 && Math.abs(z - b + 0.7) < 0.25))
}
