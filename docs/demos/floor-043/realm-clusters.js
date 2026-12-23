import { T, cos, sin, leaf, ball, matte, metal, wood } from './kit.js';
import { hash, key } from './field-plan.js';
import { worlds, planting, region, local } from './realm-plan.js';
import { clock } from './field-events.js';
import { realmFloor } from './wild.js';
import { tower } from './layout.js';

// 山谷和海域沿途的可破壞物不依賴固定機位。每格最多一個穩定錨點。
const width = 7.8;
const searchRadius = 6;
const capacity = (2 * searchRadius + 1) ** 2 * 5;
const life = [41, 27, 48, 33, 44];
function anchor(i, u, v) {
  const n = hash(u, v, planting[i].seed + 381);
  if (n >>> 24 < [93, 167, 121, 95, 85][i]) return;
  const x = (u + 0.16 + (0.68 * (n & 255)) / 255) * width,
    r = (v + 0.16 + (0.68 * ((n >>> 8) & 255)) / 255) * width;
  if (!region(i, x, r, 2)) return;
  const z = tower - r;
  if (Math.abs(x) < 27 && Math.abs(z - (i === 1 ? 127 : 0)) < 24) return;
  return { id: key(u, v), x, r, n };
}
const needles = new T.CylinderGeometry(0.11, 0.32, 1, 5);
const branch = new T.CylinderGeometry(0.8, 1, 1, 7);
const scale = [1.31, 0.87, 1.08, 0.84, 1.23];
function nearby(i, x, r, visit) {
  const u = Math.floor(x / width),
    v = Math.floor(r / width);
  for (let a = u - searchRadius; a <= u + searchRadius; a++)
    for (let b = v - searchRadius; b <= v + searchRadius; b++) {
      const p = anchor(i, a, b);
      if (p && (x - p.x) ** 2 + (r - p.r) ** 2 < 39 ** 2) visit(p);
    }
}
export function clusterStream(parent) {
  const wounds = worlds.map(() => new Map()),
    dummy = new T.Object3D(),
    c = new T.Color();
  const pieces = new Map(),
    visible = [];
  let last = -1,
    lastX,
    lastR,
    seed,
    dirty = true,
    next = 0;
  function hit(i, h) {
    const [x, r] = local(i, h),
      [tx, tr] = local(i, { x: h.toX ?? h.x, z: h.toZ ?? h.z });
    const dx = tx - x,
      dr = tr - r,
      length = dx * dx + dr * dr,
      marks = wounds[i];
    let total = 0;
    nearby(i, (x + tx) / 2, (r + tr) / 2, (p) => {
      const t = Math.min(1, Math.max(0, ((p.x - x) * dx + (p.r - r) * dr) / Math.max(0.001, length)));
      if (
        Math.hypot(p.x - x - dx * t, p.r - r - dr * t) > h.radius + scale[i] ||
        marks.get(p.id) > clock.value
      )
        return;
      if (marks.size >= 960) marks.delete(marks.keys().next().value);
      marks.set(p.id, clock.value + life[i]);
      dirty = true;
      total++;
    });
    return total;
  }
  function draw(i, x, r, reset) {
    const changed =
      i !== last || seed !== planting[i].seed || Math.hypot(lastX - x, lastR - r) > 4 || reset;
    if (changed) {
      visible.length = 0;
      nearby(i, x, r, (p) => {
        p.y = realmFloor(i, p.x, p.r);
        visible.push(p);
      });
      seed = planting[i].seed;
      last = i;
      lastX = x;
      lastR = r;
    }
    const marks = wounds[i],
      now = clock.value;
    if (!changed && !dirty && now < next) return visible.length;
    dirty = false;
    next = Infinity;
    for (const [k, end] of marks) {
      if (end <= now) marks.delete(k);
      else next = Math.min(next, end - 4);
    }
    for (const mesh of pieces.values()) mesh.count = 0;
    function add(geo, mat, color, x, y, z, sx, sy, sz, a, b = 0, f = 0) {
      const id = geo.id + '-' + mat.id;
      if (!pieces.has(id)) {
        const mesh = new T.InstancedMesh(geo, mat, capacity);
        // 建構時 count 預設為容量。首次建立批次時也必須從零開始寫入。
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        parent.add(mesh);
        pieces.set(id, mesh);
      }
      const mesh = pieces.get(id),
        k = mesh.count++;
      dummy.position.set(x, y, z);
      dummy.rotation.set(b, a, f, 'YXZ');
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
      mesh.setColorAt(k, c.set(color));
    }
    for (const p of visible) {
      const { id, x, r, y, n } = p,
        remaining = (marks.get(id) ?? 0) - now;
      const age = life[i] - remaining;
      const f =
        remaining > 0
          ? T.MathUtils.smoothstep(age, 0, 0.51) * T.MathUtils.smoothstep(remaining, 0, 4)
          : 0;
      if (remaining > 0 && (age < 0.52 || remaining < 4)) dirty = true;
      const a = (n & 255) * 0.061,
        size = 0.69 + (0.73 * ((n >>> 16) & 255)) / 255;
      for (let j = 0; j < 3 + (n % 3); j++) {
        const b = a + j * 2.394,
          w = size * (0.55 + 0.39 * cos(b * 4) ** 2),
          d = (0.39 + f * 0.78) * w,
          px = x + d * sin(b),
          pz = -r + d * cos(b);
        const h = w * (1 - f * 0.91),
          py = y + 0.76 * sin(Math.PI * f);
        if (i === 0) add(needles, metal, 0xffc146, px, py + 0.85 * h, pz, w, h * 2, w, b, 0.23 + f);
        if (i === 1)
          add(
            branch,
            wood,
            0x866643,
            px,
            py + 0.047,
            pz,
            0.064 * w,
            1.45 * w,
            0.064 * w,
            a + j * 0.21 + f * j,
            1.56,
          );
        if (i === 2) {
          add(
            branch,
            wood,
            0x604527,
            px,
            py + 0.88 * h,
            pz,
            0.065 * w,
            h * 1.99,
            0.065 * w,
            b,
            0.19 + f,
          );
          add(
            ball,
            matte,
            j % 2 ? 0x517b31 : 0x8da344,
            px,
            py + 1.94 * h,
            pz,
            w * 0.38,
            h * 0.68,
            w * 0.43,
            b,
            0.41 + f,
          );
        }
        if (i === 3)
          add(leaf, matte, 0x39272a, px, py + 0.54 * h, pz, w * 0.61, h * 0.93, w * 0.54, b, 0.37 + f);
        if (i === 4)
          add(
            ball,
            matte,
            j % 2 ? 0x995332 : 0xd2915d,
            px,
            py + 0.22 * h,
            pz,
            1.12 * w,
            0.48 * h,
            0.73 * w,
            b,
            0.32 + f,
          );
      }
    }
    for (const m of pieces.values()) {
      m.visible = m.count > 0;
      if (m.visible)
        for (const attr of [m.instanceMatrix, m.instanceColor]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, m.count * attr.itemSize);
          attr.needsUpdate = true;
        }
    }
    return visible.length;
  }
  return {
    draw,
    hit,
    reset(i) {
      wounds[i].clear();
      dirty = true;
    },
    broken(i) {
      return wounds[i].size;
    },
  };
}
