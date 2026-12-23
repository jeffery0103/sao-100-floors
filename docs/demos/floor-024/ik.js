export const turnAngle = p => Math.PI * (1 - p * p * (3 - 2 * p));

// The hand line pays out while the board turns. Values are metres below the axle.
export const gripDrop = p => .43 + .23 * p * p * (3 - 2 * p);

// Two bones from a to b. The joint bends towards the pole direction.
export function elbow(a, b, upper, lower, pole) {
  const d = b.map((v, i) => v - a[i]);
  const length = Math.hypot(...d);
  const reach = Math.min(length, (upper + lower) * .999);
  const axis = d.map(v => v / length);
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const off = Math.sqrt(Math.max(0, upper * upper - along * along));
  const dot = pole.reduce((sum, v, i) => sum + v * axis[i], 0);
  const side = pole.map((v, i) => v - axis[i] * dot);
  const scale = off / Math.hypot(...side);
  return {
    joint: a.map((v, i) => v + axis[i] * along + side[i] * scale),
    end: a.map((v, i) => v + axis[i] * reach),
    reached: length <= upper + lower
  };
}
